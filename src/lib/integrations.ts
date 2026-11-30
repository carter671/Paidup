import { CountryCode, Configuration, PlaidApi, PlaidEnvironments, Products } from "plaid";
import { prisma } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto-box";
import { appUrl } from "@/lib/email";
import { categorizeByRule } from "@/lib/categorize";
import { matchDeposit, type OpenInvoice } from "@/lib/matching";
import { parseAmountToCents } from "@/lib/csv-map";
import { recordPayment } from "@/lib/payments";

export type AccountingProviderId = "merge" | "qbo";

export interface AccountingProvider {
  id: AccountingProviderId;
  importAll(workspaceId: string, connectionId: string): Promise<{ clients: number; invoices: number; payments: number }>;
  pushPayment(workspaceId: string, connectionId: string, paymentId: string): Promise<void>;
}

export function plaidEnv(): "sandbox" | "development" | "production" {
  const value = (process.env.PLAID_ENV || "sandbox").toLowerCase();
  if (value === "production") {
    throw new Error("Plaid production is disabled in this build. Use PLAID_ENV=sandbox.");
  }
  return value === "development" ? "development" : "sandbox";
}

export function plaidConfigured(): boolean {
  return Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);
}

function plaidClient(): PlaidApi {
  if (!plaidConfigured()) throw new Error("Set PLAID_CLIENT_ID and PLAID_SECRET. Sandbox is the default.");
  const env = plaidEnv();
  return new PlaidApi(
    new Configuration({
      basePath: env === "development" ? PlaidEnvironments.development : PlaidEnvironments.sandbox,
      baseOptions: {
        headers: {
          "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID,
          "PLAID-SECRET": process.env.PLAID_SECRET,
        },
      },
    }),
  );
}

export async function createPlaidLinkToken(workspaceId: string, accessToken?: string) {
  const client = plaidClient();
  const response = await client.linkTokenCreate({
    user: { client_user_id: workspaceId },
    client_name: "PaidUp",
    language: "en",
    country_codes: [CountryCode.Us],
    webhook: `${appUrl()}/api/plaid/webhook`,
    ...(accessToken
      ? { access_token: accessToken }
      : { products: [Products.Transactions] }),
  });
  return response.data.link_token;
}

export async function exchangePlaidPublicToken(workspaceId: string, publicToken: string, institution?: string) {
  const client = plaidClient();
  const exchanged = await client.itemPublicTokenExchange({ public_token: publicToken });
  const access = exchanged.data.access_token;
  const itemId = exchanged.data.item_id;
  const connection = await prisma.integrationConnection.upsert({
    where: { workspaceId_provider_externalId: { workspaceId, provider: "plaid", externalId: itemId } },
    create: {
      workspaceId,
      provider: "plaid",
      externalId: itemId,
      accessTokenEnc: encryptSecret(access),
      label: institution || "Bank",
      status: "CONNECTED",
    },
    update: {
      accessTokenEnc: encryptSecret(access),
      label: institution || undefined,
      status: "CONNECTED",
      lastError: null,
    },
  });
  await syncPlaidConnection(connection.id);
  return connection;
}

async function openInvoices(workspaceId: string): Promise<OpenInvoice[]> {
  const invoices = await prisma.invoice.findMany({
    where: { workspaceId, status: { in: ["SENT", "VIEWED", "OVERDUE", "PARTIAL"] } },
    include: { client: true, lines: true, payments: true },
  });
  const { invoiceSnapshot } = await import("@/lib/invoice-math");
  return invoices.map((invoice) => {
    const snap = invoiceSnapshot(invoice);
    return {
      id: invoice.id,
      number: invoice.number,
      clientName: invoice.client.name,
      balanceCents: snap.balanceCents,
    };
  });
}

export async function syncPlaidConnection(connectionId: string) {
  const connection = await prisma.integrationConnection.findUnique({ where: { id: connectionId } });
  if (!connection?.accessTokenEnc || connection.status === "DISCONNECTED") return;
  const client = plaidClient();
  const access = decryptSecret(connection.accessTokenEnc);
  try {
    const balances = await client.accountsBalanceGet({ access_token: access });
    for (const account of balances.data.accounts) {
      await prisma.bankAccount.upsert({
        where: { workspaceId_externalId: { workspaceId: connection.workspaceId, externalId: account.account_id } },
        create: {
          workspaceId: connection.workspaceId,
          connectionId: connection.id,
          externalId: account.account_id,
          name: account.name,
          mask: account.mask,
          type: account.type,
          subtype: account.subtype,
          currentCents: account.balances.current != null ? Math.round(account.balances.current * 100) : null,
          availableCents: account.balances.available != null ? Math.round(account.balances.available * 100) : null,
          currency: (account.balances.iso_currency_code || "usd").toLowerCase(),
        },
        update: {
          connectionId: connection.id,
          name: account.name,
          mask: account.mask,
          currentCents: account.balances.current != null ? Math.round(account.balances.current * 100) : null,
          availableCents: account.balances.available != null ? Math.round(account.balances.available * 100) : null,
        },
      });
    }
    let cursor = connection.cursor || undefined;
    let hasMore = true;
    let added = 0;
    const invoices = await openInvoices(connection.workspaceId);
    while (hasMore) {
      const page = await client.transactionsSync({ access_token: access, cursor });
      for (const txn of page.data.added) {
        const amountCents = Math.round(-txn.amount * 100);
        const existing = await prisma.bankTransaction.findFirst({
          where: { workspaceId: connection.workspaceId, source: "plaid", externalId: txn.transaction_id },
        });
        if (existing) continue;
        const account = await prisma.bankAccount.findUnique({
          where: { workspaceId_externalId: { workspaceId: connection.workspaceId, externalId: txn.account_id } },
        });
        const guess = categorizeByRule(txn.name, amountCents);
        const ledger = await prisma.ledgerAccount.findUnique({
          where: { workspaceId_code: { workspaceId: connection.workspaceId, code: guess.code } },
        });
        const match = matchDeposit(txn.name, amountCents, invoices);
        const row = await prisma.bankTransaction.create({
          data: {
            workspaceId: connection.workspaceId,
            bankAccountId: account?.id,
            postedOn: new Date(`${txn.date}T00:00:00Z`),
            description: txn.name,
            amountCents,
            source: "plaid",
            externalId: txn.transaction_id,
            ledgerAccountId: ledger?.id,
            confidence: guess.confidence,
            status: guess.confidence >= 92 ? "CONFIRMED" : "UNREVIEWED",
            matchedInvoiceId: match?.invoiceId,
            matchConfidence: match?.confidence,
          },
        });
        if (match && match.confidence >= 95) {
          await recordPayment({
            invoiceId: match.invoiceId,
            amountCents,
            method: "ACH",
            note: `Matched from ${txn.name}`,
          }).catch(() => undefined);
        }
        added += row ? 1 : 0;
      }
      hasMore = page.data.has_more;
      cursor = page.data.next_cursor;
    }
    await prisma.integrationConnection.update({
      where: { id: connection.id },
      data: { cursor, lastSyncAt: new Date(), lastError: null, status: "CONNECTED" },
    });
    await prisma.syncLog.create({
      data: {
        workspaceId: connection.workspaceId,
        connectionId: connection.id,
        provider: "plaid",
        action: "transactions.sync",
        status: "ok",
        message: `Synced ${added} new transactions.`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Plaid sync failed";
    const needs = /ITEM_LOGIN_REQUIRED|PENDING_DISCONNECT/i.test(message);
    await prisma.integrationConnection.update({
      where: { id: connection.id },
      data: { lastError: message, status: needs ? "NEEDS_RECONNECT" : "ERROR" },
    });
    await prisma.syncLog.create({
      data: {
        workspaceId: connection.workspaceId,
        connectionId: connection.id,
        provider: "plaid",
        action: "transactions.sync",
        status: "error",
        message,
      },
    });
    throw error;
  }
}

export async function disconnectPlaid(connectionId: string) {
  const connection = await prisma.integrationConnection.findUnique({ where: { id: connectionId } });
  if (!connection?.accessTokenEnc) return;
  try {
    await plaidClient().itemRemove({ access_token: decryptSecret(connection.accessTokenEnc) });
  } catch {
    // Item may already be removed in the sandbox. Local disconnect still proceeds.
  }
  await prisma.integrationConnection.update({
    where: { id: connectionId },
    data: { status: "DISCONNECTED", accessTokenEnc: null, cursor: null },
  });
}

async function mergeHeaders(accountToken: string) {
  return {
    Authorization: `Bearer ${process.env.MERGE_API_KEY}`,
    "X-Account-Token": accountToken,
    "Content-Type": "application/json",
  };
}

export function mergeConfigured() {
  return Boolean(process.env.MERGE_API_KEY);
}

export async function createMergeLinkToken(input: { originId: string; org: string; email: string }) {
  if (!mergeConfigured()) throw new Error("Set MERGE_API_KEY to connect accounting software.");
  const response = await fetch("https://api.merge.dev/api/integrations/create-link-token", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.MERGE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      end_user_origin_id: input.originId,
      end_user_organization_name: input.org,
      end_user_email_address: input.email,
      categories: ["accounting"],
    }),
  });
  const payload = (await response.json()) as { link_token?: string; detail?: string };
  if (!response.ok || !payload.link_token) throw new Error(payload.detail || "Merge link token failed.");
  return payload.link_token;
}

export async function exchangeMergeToken(workspaceId: string, publicToken: string) {
  const response = await fetch(`https://api.merge.dev/api/integrations/account-token/${publicToken}`, {
    headers: { Authorization: `Bearer ${process.env.MERGE_API_KEY}` },
  });
  const payload = (await response.json()) as { account_token?: string; integration?: { name?: string }; detail?: string };
  if (!response.ok || !payload.account_token) throw new Error(payload.detail || "Merge token exchange failed.");
  const externalId = payload.integration?.name || "merge";
  return prisma.integrationConnection.upsert({
    where: { workspaceId_provider_externalId: { workspaceId, provider: "merge", externalId } },
    create: {
      workspaceId,
      provider: "merge",
      externalId,
      accessTokenEnc: encryptSecret(payload.account_token),
      label: payload.integration?.name || "Accounting",
      status: "CONNECTED",
    },
    update: {
      accessTokenEnc: encryptSecret(payload.account_token),
      status: "CONNECTED",
      lastError: null,
      label: payload.integration?.name || "Accounting",
    },
  });
}

async function mergeGet<T>(accountToken: string, path: string): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const url = new URL(`https://api.merge.dev/api/accounting/v1/${path}`);
    url.searchParams.set("page_size", "100");
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, { headers: await mergeHeaders(accountToken) });
    const payload = (await response.json()) as { results?: T[]; next?: string; detail?: string };
    if (!response.ok) throw new Error(payload.detail || `Merge ${path} failed`);
    rows.push(...(payload.results || []));
    if (!payload.next) break;
    cursor = payload.next;
  }
  return rows;
}

export const mergeProvider: AccountingProvider = {
  id: "merge",
  async importAll(workspaceId, connectionId) {
    const connection = await prisma.integrationConnection.findUnique({ where: { id: connectionId } });
    if (!connection?.accessTokenEnc) throw new Error("Accounting connection is missing.");
    const token = decryptSecret(connection.accessTokenEnc);
    const contacts = await mergeGet<{ id: string; name?: string; email_address?: string }>(token, "contacts");
    let clients = 0;
    for (const contact of contacts) {
      if (!contact.name) continue;
      const email = contact.email_address || `imported+${contact.id}@customers.paidup.example`;
      const existing = await prisma.client.findFirst({
        where: { workspaceId, externalSource: "merge", externalId: contact.id },
      });
      if (existing) continue;
      await prisma.client.create({
        data: { workspaceId, name: contact.name, email, externalSource: "merge", externalId: contact.id },
      });
      clients += 1;
    }
    const invoices = await mergeGet<{
      id: string;
      number?: string;
      total_amount?: number;
      issue_date?: string;
      due_date?: string;
      contact?: string;
      memo?: string;
    }>(token, "invoices");
    let invoiceCount = 0;
    for (const invoice of invoices) {
      const existing = await prisma.invoice.findFirst({
        where: { workspaceId, externalSource: "merge", externalId: invoice.id },
      });
      if (existing) continue;
      const client = invoice.contact
        ? await prisma.client.findFirst({ where: { workspaceId, externalSource: "merge", externalId: invoice.contact } })
        : null;
      if (!client) continue;
      const amount = Math.round(Math.abs(invoice.total_amount || 0) * 100);
      const number = invoice.number || `IMP-${invoice.id.slice(0, 6)}`;
      await prisma.invoice.create({
        data: {
          workspaceId,
          clientId: client.id,
          number,
          status: "SENT",
          issueDate: new Date(invoice.issue_date || Date.now()),
          dueDate: new Date(invoice.due_date || invoice.issue_date || Date.now()),
          publicToken: crypto.randomUUID().replace(/-/g, ""),
          sentAt: new Date(),
          externalSource: "merge",
          externalId: invoice.id,
          notes: invoice.memo,
          lines: { create: [{ description: invoice.memo || "Imported invoice", quantityHundredths: 100, unitAmountCents: amount }] },
        },
      });
      invoiceCount += 1;
    }
    await prisma.integrationConnection.update({
      where: { id: connectionId },
      data: { lastSyncAt: new Date(), lastError: null, status: "CONNECTED" },
    });
    await prisma.syncLog.create({
      data: {
        workspaceId,
        connectionId,
        provider: "merge",
        action: "import",
        status: "ok",
        message: `Imported ${clients} clients and ${invoiceCount} invoices.`,
      },
    });
    return { clients, invoices: invoiceCount, payments: 0 };
  },
  async pushPayment(workspaceId, connectionId, paymentId) {
    const connection = await prisma.integrationConnection.findUnique({ where: { id: connectionId } });
    const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { invoice: true } });
    if (!connection?.accessTokenEnc || !payment) return;
    const response = await fetch("https://api.merge.dev/api/accounting/v1/payments", {
      method: "POST",
      headers: await mergeHeaders(decryptSecret(connection.accessTokenEnc)),
      body: JSON.stringify({
        model: {
          transaction_date: payment.paidAt.toISOString(),
          total_amount: payment.amountCents / 100,
          currency: "USD",
          contact: payment.invoice.externalId,
          memo: `PaidUp ${payment.receiptNumber || payment.id}`,
        },
      }),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { detail?: string };
      throw new Error(payload.detail || "Merge rejected the payment.");
    }
  },
};

export function qboConfigured() {
  return Boolean(process.env.QBO_CLIENT_ID && process.env.QBO_CLIENT_SECRET);
}

export function qboAuthorizeUrl(state: string) {
  const params = new URLSearchParams({
    client_id: process.env.QBO_CLIENT_ID || "",
    response_type: "code",
    scope: "com.intuit.quickbooks.accounting",
    redirect_uri: process.env.QBO_REDIRECT_URI || `${appUrl()}/api/qbo/callback`,
    state,
  });
  return `https://appcenter.intuit.com/connect/oauth2?${params}`;
}

export async function exchangeQboCode(workspaceId: string, code: string, realmId: string) {
  const basic = Buffer.from(`${process.env.QBO_CLIENT_ID}:${process.env.QBO_CLIENT_SECRET}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: process.env.QBO_REDIRECT_URI || `${appUrl()}/api/qbo/callback`,
  });
  const response = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (!response.ok || !payload.access_token || !payload.refresh_token) {
    throw new Error(payload.error || "QuickBooks token exchange failed.");
  }
  return prisma.integrationConnection.upsert({
    where: { workspaceId_provider_externalId: { workspaceId, provider: "qbo", externalId: realmId } },
    create: {
      workspaceId,
      provider: "qbo",
      externalId: realmId,
      accessTokenEnc: encryptSecret(payload.access_token),
      refreshTokenEnc: encryptSecret(payload.refresh_token),
      label: "QuickBooks Online",
      status: "CONNECTED",
      metadata: { expiresAt: Date.now() + (payload.expires_in || 3600) * 1000 },
    },
    update: {
      accessTokenEnc: encryptSecret(payload.access_token),
      refreshTokenEnc: encryptSecret(payload.refresh_token),
      status: "CONNECTED",
      lastError: null,
      metadata: { expiresAt: Date.now() + (payload.expires_in || 3600) * 1000 },
    },
  });
}

async function qboAccess(connectionId: string) {
  const connection = await prisma.integrationConnection.findUnique({ where: { id: connectionId } });
  if (!connection?.accessTokenEnc || !connection.refreshTokenEnc) throw new Error("QuickBooks is not connected.");
  const meta = (connection.metadata || {}) as { expiresAt?: number };
  if (meta.expiresAt && meta.expiresAt > Date.now() + 60_000) {
    return { token: decryptSecret(connection.accessTokenEnc), realmId: connection.externalId, connection };
  }
  const basic = Buffer.from(`${process.env.QBO_CLIENT_ID}:${process.env.QBO_CLIENT_SECRET}`).toString("base64");
  const response = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: decryptSecret(connection.refreshTokenEnc),
    }),
  });
  const payload = (await response.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!response.ok || !payload.access_token) throw new Error("QuickBooks refresh failed.");
  await prisma.integrationConnection.update({
    where: { id: connection.id },
    data: {
      accessTokenEnc: encryptSecret(payload.access_token),
      refreshTokenEnc: encryptSecret(payload.refresh_token || decryptSecret(connection.refreshTokenEnc)),
      metadata: { expiresAt: Date.now() + (payload.expires_in || 3600) * 1000 },
    },
  });
  return { token: payload.access_token, realmId: connection.externalId, connection };
}

async function qboQuery<T>(token: string, realmId: string, query: string): Promise<T[]> {
  const base = process.env.QBO_BASE_URL || "https://sandbox-quickbooks.api.intuit.com";
  const url = `${base}/v3/company/${realmId}/query?query=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  const payload = (await response.json()) as { QueryResponse?: Record<string, T[]>; Fault?: { Error?: { Message?: string }[] } };
  if (!response.ok) throw new Error(payload.Fault?.Error?.[0]?.Message || "QuickBooks query failed.");
  const bucket = payload.QueryResponse || {};
  const first = Object.values(bucket).find((value) => Array.isArray(value));
  return (first as T[]) || [];
}

export const qboProvider: AccountingProvider = {
  id: "qbo",
  async importAll(workspaceId, connectionId) {
    const { token, realmId } = await qboAccess(connectionId);
    const customers = await qboQuery<{ Id: string; DisplayName: string; PrimaryEmailAddr?: { Address?: string } }>(
      token,
      realmId,
      "select * from Customer maxresults 200",
    );
    let clients = 0;
    for (const customer of customers) {
      const existing = await prisma.client.findFirst({
        where: { workspaceId, externalSource: "qbo", externalId: customer.Id },
      });
      if (existing) continue;
      await prisma.client.create({
        data: {
          workspaceId,
          name: customer.DisplayName,
          email: customer.PrimaryEmailAddr?.Address || `qbo+${customer.Id}@customers.paidup.example`,
          externalSource: "qbo",
          externalId: customer.Id,
        },
      });
      clients += 1;
    }
    const invoices = await qboQuery<{
      Id: string;
      DocNumber?: string;
      TotalAmt?: number;
      TxnDate?: string;
      DueDate?: string;
      CustomerRef?: { value: string };
      PrivateNote?: string;
    }>(token, realmId, "select * from Invoice maxresults 200");
    let invoiceCount = 0;
    for (const invoice of invoices) {
      const existing = await prisma.invoice.findFirst({
        where: { workspaceId, externalSource: "qbo", externalId: invoice.Id },
      });
      if (existing || !invoice.CustomerRef?.value) continue;
      const client = await prisma.client.findFirst({
        where: { workspaceId, externalSource: "qbo", externalId: invoice.CustomerRef.value },
      });
      if (!client) continue;
      await prisma.invoice.create({
        data: {
          workspaceId,
          clientId: client.id,
          number: invoice.DocNumber || `QBO-${invoice.Id}`,
          status: "SENT",
          issueDate: new Date(invoice.TxnDate || Date.now()),
          dueDate: new Date(invoice.DueDate || invoice.TxnDate || Date.now()),
          publicToken: crypto.randomUUID().replace(/-/g, ""),
          sentAt: new Date(),
          externalSource: "qbo",
          externalId: invoice.Id,
          notes: invoice.PrivateNote,
          lines: {
            create: [{
              description: "Imported from QuickBooks",
              quantityHundredths: 100,
              unitAmountCents: Math.round(Math.abs(invoice.TotalAmt || 0) * 100),
            }],
          },
        },
      });
      invoiceCount += 1;
    }
    const accounts = await qboQuery<{ Id: string; Name: string; AcctNum?: string; AccountType?: string }>(
      token,
      realmId,
      "select * from Account maxresults 200",
    );
    for (const account of accounts) {
      const code = account.AcctNum || `QB-${account.Id}`;
      const kind = account.AccountType || "";
      const type = /payable|liability|credit/i.test(kind)
        ? "LIABILITY"
        : /equity/i.test(kind)
          ? "EQUITY"
          : /income|revenue/i.test(kind)
            ? "INCOME"
            : /expense|cost/i.test(kind)
              ? "EXPENSE"
              : "ASSET";
      await prisma.ledgerAccount.upsert({
        where: { workspaceId_code: { workspaceId, code } },
        create: { workspaceId, code, name: account.Name, type },
        update: { name: account.Name },
      });
    }
    const items = await qboQuery<{ Id: string; Name: string; UnitPrice?: number }>(token, realmId, "select * from Item maxresults 200");
    let itemCount = 0;
    for (const item of items) {
      const existing = await prisma.catalogItem.findFirst({ where: { workspaceId, name: item.Name } });
      if (existing) continue;
      await prisma.catalogItem.create({
        data: { workspaceId, name: item.Name, unit: "each", unitAmountCents: Math.round((item.UnitPrice || 0) * 100), category: "Imported" },
      });
      itemCount += 1;
    }
    await prisma.integrationConnection.update({
      where: { id: connectionId },
      data: { lastSyncAt: new Date(), lastError: null, status: "CONNECTED" },
    });
    await prisma.syncLog.create({
      data: {
        workspaceId,
        connectionId,
        provider: "qbo",
        action: "import",
        status: "ok",
        message: `Imported ${clients} customers, ${invoiceCount} invoices, ${accounts.length} accounts, and ${itemCount} items from QuickBooks.`,
      },
    });
    return { clients, invoices: invoiceCount, payments: 0 };
  },
  async pushPayment(_workspaceId, connectionId, paymentId) {
    const { token, realmId } = await qboAccess(connectionId);
    const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { invoice: { include: { client: true } } } });
    if (!payment) return;
    const base = process.env.QBO_BASE_URL || "https://sandbox-quickbooks.api.intuit.com";
    const response = await fetch(`${base}/v3/company/${realmId}/payment`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        TotalAmt: payment.amountCents / 100,
        CustomerRef: { value: payment.invoice.client.externalId },
        PrivateNote: `PaidUp ${payment.receiptNumber || payment.id}`,
      }),
    });
    if (!response.ok) throw new Error("QuickBooks rejected the payment.");
  },
};

export async function importMappedRows(
  workspaceId: string,
  entity: "clients" | "invoices" | "payments" | "transactions",
  rows: Record<string, string>[],
) {
  let created = 0;
  if (entity === "clients") {
    for (const row of rows) {
      if (!row.name || !row.email) continue;
      await prisma.client.create({
        data: {
          workspaceId,
          name: row.name,
          email: row.email,
          phone: row.phone || null,
          contactName: row.contactName || null,
          address: row.address || null,
          paymentTermsDays: Number(row.paymentTermsDays || 14) || 14,
        },
      });
      created += 1;
    }
  }
  if (entity === "transactions") {
    for (const row of rows) {
      const amount = parseAmountToCents(row.amount || "");
      if (!row.date || !row.description || amount == null) continue;
      const guess = categorizeByRule(row.description, amount);
      const ledger = await prisma.ledgerAccount.findUnique({
        where: { workspaceId_code: { workspaceId, code: guess.code } },
      });
      await prisma.bankTransaction.create({
        data: {
          workspaceId,
          postedOn: new Date(row.date),
          description: row.description,
          amountCents: amount,
          source: "csv",
          ledgerAccountId: ledger?.id,
          confidence: guess.confidence,
          status: "UNREVIEWED",
        },
      });
      created += 1;
    }
  }
  if (entity === "payments") {
    for (const row of rows) {
      const amount = parseAmountToCents(row.amount || "");
      if (!row.invoiceNumber || amount == null || amount <= 0) continue;
      const invoice = await prisma.invoice.findFirst({ where: { workspaceId, number: row.invoiceNumber } });
      if (!invoice) continue;
      await recordPayment({
        invoiceId: invoice.id,
        amountCents: amount,
        method: "MANUAL",
        note: row.note || "Imported payment",
      });
      created += 1;
    }
  }
  if (entity === "invoices") {
    for (const row of rows) {
      const amount = parseAmountToCents(row.unitAmount || "");
      if (!row.clientName || amount == null) continue;
      let client = row.clientEmail
        ? await prisma.client.findFirst({ where: { workspaceId, email: row.clientEmail } })
        : await prisma.client.findFirst({ where: { workspaceId, name: row.clientName } });
      if (!client) {
        client = await prisma.client.create({
          data: {
            workspaceId,
            name: row.clientName,
            email: row.clientEmail || `imported+${created}@customers.paidup.example`,
          },
        });
      }
      const workspace = await prisma.workspace.update({
        where: { id: workspaceId },
        data: { nextInvoiceNumber: { increment: 1 } },
      });
      await prisma.invoice.create({
        data: {
          workspaceId,
          clientId: client.id,
          number: row.number || `INV-${workspace.nextInvoiceNumber}`,
          status: "DRAFT",
          issueDate: row.issueDate ? new Date(row.issueDate) : new Date(),
          dueDate: row.dueDate ? new Date(row.dueDate) : new Date(),
          publicToken: crypto.randomUUID().replace(/-/g, ""),
          lines: {
            create: [{
              description: row.description || "Imported line",
              quantityHundredths: Math.round(Number(row.quantity || 1) * 100),
              unitAmountCents: amount,
            }],
          },
        },
      });
      created += 1;
    }
  }
  await prisma.syncLog.create({
    data: {
      workspaceId,
      provider: "file",
      action: `import.${entity}`,
      status: "ok",
      message: `Imported ${created} ${entity}.`,
    },
  });
  return created;
}
