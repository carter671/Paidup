"use server";

import { cookies } from "next/headers";
import { sentence } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { assertRole, requireWorkspace } from "@/lib/tenant";
import { randomToken } from "@/lib/ids";
import { invoiceTotals, type DiscountType } from "@/lib/money";
import { sendEmail, appUrl } from "@/lib/email";
import { emitEvent } from "@/lib/outbound";
import { recordPayment } from "@/lib/payments";
import { appAccess, hasAddon, seatLimit, type BillingSnapshot } from "@/lib/features";
import { addonCatalog, planCatalog } from "@/lib/plans";
import { checkoutQuote } from "@/lib/billing-rules";
import type Stripe from "stripe";
import { getStripe, stripeConfigured } from "@/lib/stripe";
import { encryptSecret } from "@/lib/crypto-box";
import { generateApiKey } from "@/lib/api-auth";
import { runAllJobs } from "@/lib/jobs";
import {
  createMergeLinkToken,
  createPlaidLinkToken,
  disconnectPlaid,
  exchangeMergeToken,
  exchangePlaidPublicToken,
  importMappedRows,
  mergeProvider,
  qboAuthorizeUrl,
  qboProvider,
  syncPlaidConnection,
} from "@/lib/integrations";
import { DEFAULT_REMINDER_STEPS, type ReminderStep } from "@/lib/reminders";
import { acceptInvite } from "@/lib/workspace";

function snapshot(billing: { status: BillingSnapshot["status"]; trialEndsAt: Date | null; addons: string[]; seatQty: number } | null): BillingSnapshot | null {
  if (!billing) return null;
  return { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty };
}

function parseLines(raw: string) {
  const lines = JSON.parse(raw) as { description: string; quantity: number; unitAmount: number }[];
  return lines
    .filter((line) => line.description.trim() && line.quantity > 0)
    .map((line, index) => ({
      description: line.description.trim(),
      quantityHundredths: Math.round(Number(line.quantity) * 100),
      unitAmountCents: Math.round(Number(line.unitAmount) * 100),
      sort: index,
    }));
}

export async function saveInvoice(input: {
  id?: string;
  clientId: string;
  issueDate: string;
  dueDate: string;
  taxRate: string;
  discountType: DiscountType;
  discountValue: string;
  notes: string;
  linesJson: string;
  installmentCount: string;
  lateFeeRate: string;
  send: boolean;
  recurring: string;
}) {
  const { workspace, billing, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN", "MEMBER"]);
  if (!appAccess(snapshot(billing))) return { error: "Finish launch checkout before sending invoices." };
  const lines = parseLines(input.linesJson);
  if (!input.clientId || lines.length === 0) return { error: "Add a client and at least one line." };
  const plans = hasAddon(snapshot(billing), "payment_plans");
  const data = {
    clientId: input.clientId,
    issueDate: new Date(input.issueDate),
    dueDate: new Date(input.dueDate),
    taxRateBps: Math.round(Number(input.taxRate || 0) * 100),
    discountType: input.discountType,
    discountValue:
      input.discountType === "PERCENT"
        ? Math.round(Number(input.discountValue || 0) * 100)
        : Math.round(Number(input.discountValue || 0) * 100),
    notes: input.notes || null,
    installmentCount: plans ? Math.max(1, Number(input.installmentCount || 1)) : 1,
    lateFeeBps: plans ? Math.round(Number(input.lateFeeRate || 0) * 100) : 0,
  };
  const totals = invoiceTotals({
    lines,
    taxRateBps: data.taxRateBps,
    discountType: data.discountType,
    discountValue: data.discountValue,
  });
  if (totals.totalCents < 0) return { error: "Total can't be negative." };

  let invoiceId = input.id || undefined;
  if (invoiceId) {
    const existing = await prisma.invoice.findFirst({ where: { id: invoiceId, workspaceId: workspace.id } });
    if (!existing || existing.status === "PAID" || existing.status === "VOID") return { error: "That invoice can't be edited." };
    await prisma.invoiceLine.deleteMany({ where: { invoiceId } });
    await prisma.invoice.update({
      where: { id: invoiceId },
      data: { ...data, lines: { create: lines } },
    });
  } else {
    const bumped = await prisma.workspace.update({
      where: { id: workspace.id },
      data: { nextInvoiceNumber: { increment: 1 } },
    });
    const created = await prisma.invoice.create({
      data: {
        workspaceId: workspace.id,
        number: `INV-${bumped.nextInvoiceNumber}`,
        status: "DRAFT",
        publicToken: randomToken(16),
        ...data,
        lines: { create: lines },
      },
    });
    invoiceId = created.id;
  }

  if (input.recurring && input.recurring !== "NONE") {
    await prisma.recurringSchedule.create({
      data: {
        workspaceId: workspace.id,
        clientId: input.clientId,
        interval: input.recurring,
        nextRunOn: data.dueDate,
        templateJson: {
          lines,
          taxRateBps: data.taxRateBps,
          discountType: data.discountType,
          discountValue: data.discountValue,
          notes: data.notes,
          netDays: 14,
        },
      },
    });
  }

  if (input.send) {
    await sendInvoice(invoiceId);
  }
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  return { id: invoiceId };
}

export async function sendInvoice(id: string) {
  const { workspace } = await requireWorkspace();
  const invoice = await prisma.invoice.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { client: true, lines: true, payments: true },
  });
  if (!invoice) return { error: "Invoice not found." };
  await prisma.invoice.update({
    where: { id },
    data: { status: invoice.status === "DRAFT" ? "SENT" : invoice.status, sentAt: invoice.sentAt ?? new Date() },
  });
  const link = `${appUrl()}/pay/${invoice.publicToken}`;
  await sendEmail({
    to: invoice.client.email,
    subject: `Invoice ${invoice.number} from ${workspace.name}`,
    text: `${workspace.name} sent invoice ${invoice.number}.\nPay here: ${link}`,
    workspaceId: workspace.id,
  });
  await prisma.activity.create({
    data: {
      workspaceId: workspace.id,
      type: "invoice.sent",
      message: sentence(`Sent ${invoice.number} to ${invoice.client.name}`),
      entityType: "invoice",
      entityId: invoice.id,
    },
  });
  await emitEvent(workspace.id, "invoice.sent", { id: invoice.id, number: invoice.number, payUrl: link });
  revalidatePath(`/invoices/${id}`);
  return { ok: true, link };
}

export async function markPaid(id: string, note: string) {
  const { workspace } = await requireWorkspace();
  const invoice = await prisma.invoice.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { lines: true, payments: true },
  });
  if (!invoice) return { error: "Invoice not found." };
  const { invoiceSnapshot } = await import("@/lib/invoice-math");
  const snap = invoiceSnapshot(invoice);
  if (snap.balanceCents <= 0) return { error: "Nothing is due." };
  await recordPayment({ invoiceId: id, amountCents: snap.balanceCents, method: "MANUAL", note: note || "Marked paid" });
  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${id}`);
  return { ok: true };
}

export async function saveClient(input: {
  id?: string;
  name: string;
  email: string;
  phone: string;
  contactName: string;
  address: string;
  paymentTermsDays: string;
  notes: string;
}) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN", "MEMBER"]);
  if (!input.name.trim() || !input.email.trim()) return { error: "Name and email are required." };
  const data = {
    name: input.name.trim(),
    email: input.email.trim(),
    phone: input.phone || null,
    contactName: input.contactName || null,
    address: input.address || null,
    paymentTermsDays: Number(input.paymentTermsDays || 14),
    notes: input.notes || null,
  };
  if (input.id) {
    await prisma.client.updateMany({ where: { id: input.id, workspaceId: workspace.id }, data });
  } else {
    const client = await prisma.client.create({ data: { workspaceId: workspace.id, ...data } });
    await emitEvent(workspace.id, "client.created", { id: client.id, name: client.name });
  }
  revalidatePath("/clients");
  return { ok: true };
}

export async function archiveClient(id: string) {
  const { workspace } = await requireWorkspace();
  await prisma.client.updateMany({ where: { id, workspaceId: workspace.id }, data: { archived: true } });
  revalidatePath("/clients");
}

export async function createPayIntent(token: string, amountCents: number) {
  const invoice = await prisma.invoice.findUnique({ where: { publicToken: token }, include: { workspace: true, lines: true, payments: true } });
  if (!invoice) return { error: "Invoice not found." };
  if (!invoice.workspace.stripeAccountId || !invoice.workspace.chargesEnabled) {
    return { error: "This business hasn't finished Stripe Connect, so card payments aren't live yet." };
  }
  if (!stripeConfigured()) return { error: "Stripe test keys are not configured." };
  const { invoiceSnapshot } = await import("@/lib/invoice-math");
  const snap = invoiceSnapshot(invoice);
  const applied = (await import("@/lib/money")).applyPaymentAmount(snap.totals.totalCents, snap.paidCents, amountCents);
  if (!applied.ok) return { error: applied.error };
  const stripe = getStripe();
  try {
    const intent = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: "usd",
      payment_method_types: ["card", "us_bank_account"],
      transfer_data: { destination: invoice.workspace.stripeAccountId },
      metadata: { invoiceId: invoice.id, workspaceId: invoice.workspaceId },
    });
    return { clientSecret: intent.client_secret };
  } catch {
    const intent = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: "usd",
      payment_method_types: ["card"],
      transfer_data: { destination: invoice.workspace.stripeAccountId },
      metadata: { invoiceId: invoice.id, workspaceId: invoice.workspaceId },
    });
    return { clientSecret: intent.client_secret, cardOnly: true };
  }
}

export async function recordTestPayment(token: string, amountCents: number, method: "CARD" | "ACH") {
  const invoice = await prisma.invoice.findUnique({ where: { publicToken: token } });
  if (!invoice) return { error: "Invoice not found." };
  await recordPayment({
    invoiceId: invoice.id,
    amountCents,
    method,
    note: "Recorded without Stripe. Connect a test account to charge cards.",
  });
  revalidatePath("/dashboard");
  redirect(`/pay/${token}?paid=1`);
}

export async function saveReminderSteps(enabled: boolean, days: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  const steps: ReminderStep[] = days
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((day) => day > 0)
    .map((day, index) => ({
      day,
      tone: (["friendly", "clear", "firm"][Math.min(index, 2)] || "clear") as ReminderStep["tone"],
    }));
  await prisma.reminderConfig.upsert({
    where: { workspaceId: workspace.id },
    create: { workspaceId: workspace.id, enabled, steps: steps.length ? steps : DEFAULT_REMINDER_STEPS },
    update: { enabled, steps: steps.length ? steps : DEFAULT_REMINDER_STEPS },
  });
  revalidatePath("/settings/reminders");
  return { ok: true };
}

export async function inviteTeammate(email: string, roleName: "ADMIN" | "MEMBER" | "ACCOUNTANT") {
  const { workspace, billing, role, session } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  if (roleName !== "ACCOUNTANT") {
    const members = await prisma.membership.count({ where: { workspaceId: workspace.id, role: { not: "ACCOUNTANT" } } });
    const pending = await prisma.invite.count({
      where: { workspaceId: workspace.id, acceptedAt: null, expiresAt: { gt: new Date() }, role: { not: "ACCOUNTANT" } },
    });
    if (members + pending >= seatLimit(snapshot(billing))) {
      return { error: "Seat limit reached. Add the extra seats add-on." };
    }
  }
  const token = randomToken(16);
  const expiresAt = new Date(Date.now() + 14 * 86400000);
  await prisma.invite.create({
    data: { email: email.toLowerCase(), workspaceId: workspace.id, role: roleName, token, senderId: session.user.id, expiresAt },
  });
  const link = `${appUrl()}/invite/${token}`;
  await sendEmail({
    to: email,
    subject: `Join ${workspace.name} on PaidUp`,
    text: `${session.user.name} invited you as ${roleName.toLowerCase()}.\n${link}`,
    workspaceId: workspace.id,
  });
  revalidatePath("/settings/team");
  return { ok: true, link };
}

export async function acceptInviteAction(token: string) {
  const { session } = await requireWorkspace();
  const membership = await acceptInvite(token, session.user);
  if (!membership) return { error: "That invite is expired, used, or for a different email." };
  const jar = await cookies();
  jar.set("paidup_workspace", membership.workspaceId, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/dashboard");
}

export async function switchWorkspace(workspaceId: string) {
  const { session } = await requireWorkspace();
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.user.id, workspaceId } },
  });
  if (!membership) return { error: "You aren't a member of that workspace." };
  const jar = await cookies();
  jar.set("paidup_workspace", workspaceId, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/dashboard");
}

export async function updateWorkspace(input: { name: string; email: string; phone: string; address: string; trade: string; taxRate: string; terms: string }) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  await prisma.workspace.update({
    where: { id: workspace.id },
    data: {
      name: input.name,
      email: input.email,
      phone: input.phone,
      address: input.address,
      trade: input.trade,
      defaultTaxBps: Math.round(Number(input.taxRate || 0) * 100),
      paymentTermsDays: Number(input.terms || 14),
    },
  });
  revalidatePath("/settings");
  return { ok: true };
}

export async function connectStripe() {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER"]);
  if (!stripeConfigured()) return { error: "Add a Stripe test secret key before connecting payouts." };
  const stripe = getStripe();
  const accountId =
    workspace.stripeAccountId ||
    (
      await stripe.accounts.create({
        type: "express",
        country: "US",
        email: workspace.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
      })
    ).id;
  if (!workspace.stripeAccountId) {
    await prisma.workspace.update({ where: { id: workspace.id }, data: { stripeAccountId: accountId } });
  }
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    refresh_url: `${appUrl()}/settings/payments`,
    return_url: `${appUrl()}/settings/payments?connected=1`,
  });
  redirect(link.url);
}

export async function startBillingCheckout(formData: FormData) {
  const { workspace, billing, role, session } = await requireWorkspace();
  assertRole(role, ["OWNER"]);
  const plan = planCatalog();
  const interval = formData.get("interval") === "year" ? "year" : "month";
  const selected = formData.getAll("addon").map(String).filter((id) => id === "extra_seats" || id === "white_label") as string[];
  const seats = Number(formData.get("seats") || 0);
  const quote = checkoutQuote({
    interval,
    monthlyCents: plan.monthlyCents + addonCatalog().filter((addon) => selected.includes(addon.id)).reduce((sum, addon) => sum + addon.monthlyCents * (addon.id === "extra_seats" ? Math.max(1, seats) : 1), 0),
    setupFeeCents: billing?.setupFeeCents ?? plan.setupFeeCents,
    alreadyCharged: Boolean(billing?.setupFeeChargedAt),
  });
  if (!stripeConfigured()) {
    if (process.env.DEMO_MODE === "true") {
      await prisma.workspaceBilling.update({
        where: { workspaceId: workspace.id },
        data: {
          status: "ACTIVE",
          interval,
          addons: selected,
          seatQty: seats,
          launchedAt: billing?.launchedAt ?? new Date(),
          setupFeeChargedAt: quote.launchWaived ? billing?.setupFeeChargedAt : new Date(),
        },
      });
      redirect("/billing?status=recorded");
    }
    return { error: "Card billing isn't set up yet. No charge was made." };
  }
  const stripe = getStripe();
  let customerId = billing?.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: session.user.email,
      name: workspace.name,
      metadata: { workspaceId: workspace.id },
    });
    customerId = customer.id;
    await prisma.workspaceBilling.update({ where: { workspaceId: workspace.id }, data: { stripeCustomerId: customerId } });
  }
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    {
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: quote.planCents,
        recurring: { interval },
        product_data: { name: interval === "year" ? "PaidUp Pro, annual" : "PaidUp Pro" },
      },
    },
  ];
  if (quote.launchCents > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: quote.launchCents,
        product_data: { name: plan.setupName },
      },
    });
  }
  const checkout = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: lineItems,
    success_url: `${appUrl()}/billing?status=success`,
    cancel_url: `${appUrl()}/checkout?status=cancel`,
    metadata: { workspaceId: workspace.id },
    subscription_data: {
      metadata: {
        workspaceId: workspace.id,
        interval,
        setupFeeCents: String(billing?.setupFeeCents ?? plan.setupFeeCents),
        setupFeeCharged: quote.launchCents > 0 || billing?.setupFeeChargedAt ? "true" : "false",
        includedOnCheckout: quote.launchCents > 0 ? "true" : "false",
        addons: selected.join(","),
        seatQty: String(selected.includes("extra_seats") ? seats : 0),
      },
    },
  });
  if (!checkout.url) return { error: "Checkout did not open." };
  redirect(checkout.url);
}

export async function applyFreeMonths() {
  const { workspace, billing, role } = await requireWorkspace();
  assertRole(role, ["OWNER"]);
  if (!billing) return;
  await prisma.workspaceBilling.update({
    where: { workspaceId: workspace.id },
    data: { freeMonthsApplied: true, freeMonthsAppliedAt: new Date() },
  });
  await prisma.activity.create({
    data: {
      workspaceId: workspace.id,
      type: "billing.guarantee",
      message: "Internal flag: the next 3 months of PaidUp Pro are free under the 60-day guarantee.",
    },
  });
  revalidatePath("/billing");
  revalidatePath("/dashboard");
}

export async function applyForDoneForYou(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const company = String(formData.get("company") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const note = String(formData.get("note") || "").trim();
  if (!name || !email || !company) return;
  await prisma.salesLead.create({
    data: { kind: "done-for-you", name, email, company, phone: phone || null, note: note || null },
  });
  redirect("/done-for-you?sent=1");
}

export async function openBillingPortal() {
  const { billing, role } = await requireWorkspace();
  assertRole(role, ["OWNER"]);
  if (!billing?.stripeCustomerId || !stripeConfigured()) return { error: "No Stripe customer yet." };
  const portal = await getStripe().billingPortal.sessions.create({
    customer: billing.stripeCustomerId,
    return_url: `${appUrl()}/billing`,
  });
  redirect(portal.url);
}

export async function runAgents() {
  const { role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  const results = await runAllJobs();
  revalidatePath("/dashboard");
  revalidatePath("/activity");
  return { results };
}

export async function sendRemindersNow() {
  const { role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN", "MEMBER"]);
  const { runReminderJob } = await import("@/lib/jobs");
  await runReminderJob();
  revalidatePath("/dashboard");
  revalidatePath("/activity");
}

export async function confirmCategory(id: string, code: string) {
  const { workspace } = await requireWorkspace();
  const ledger = await prisma.ledgerAccount.findUnique({ where: { workspaceId_code: { workspaceId: workspace.id, code } } });
  await prisma.bankTransaction.updateMany({
    where: { id, workspaceId: workspace.id },
    data: { ledgerAccountId: ledger?.id, status: "CONFIRMED", confidence: 100 },
  });
  revalidatePath("/books");
}

export async function importFile(entity: "clients" | "invoices" | "payments" | "transactions", mappingJson: string, rowsJson: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN", "MEMBER"]);
  const mapping = JSON.parse(mappingJson) as Record<string, string>;
  const rows = JSON.parse(rowsJson) as Record<string, string>[];
  const { applyColumnMapping } = await import("@/lib/csv-map");
  const created = await importMappedRows(workspace.id, entity, applyColumnMapping(rows, mapping));
  revalidatePath("/books");
  revalidatePath("/clients");
  revalidatePath("/invoices");
  return { created };
}

export async function plaidLinkToken(reconnectId?: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  let access: string | undefined;
  if (reconnectId) {
    const connection = await prisma.integrationConnection.findFirst({
      where: { id: reconnectId, workspaceId: workspace.id, provider: "plaid" },
    });
    if (connection?.accessTokenEnc) {
      const { decryptSecret } = await import("@/lib/crypto-box");
      access = decryptSecret(connection.accessTokenEnc);
    }
  }
  const linkToken = await createPlaidLinkToken(workspace.id, access);
  return { linkToken };
}

export async function plaidExchange(publicToken: string, institution?: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  await exchangePlaidPublicToken(workspace.id, publicToken, institution);
  revalidatePath("/integrations");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function plaidDisconnect(id: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  const connection = await prisma.integrationConnection.findFirst({ where: { id, workspaceId: workspace.id, provider: "plaid" } });
  if (connection) await disconnectPlaid(connection.id);
  revalidatePath("/integrations");
}

export async function plaidSync(id: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  const connection = await prisma.integrationConnection.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!connection) return { error: "Connection not found." };
  await syncPlaidConnection(connection.id);
  revalidatePath("/integrations");
  revalidatePath("/books");
  return { ok: true };
}

export async function mergeLink() {
  const { workspace, role, session, billing } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  if (!hasAddon(snapshot(billing), "qbo_sync")) return { error: "Accounting sync is included with PaidUp Pro." };
  const linkToken = await createMergeLinkToken({
    originId: workspace.id,
    org: workspace.name,
    email: session.user.email,
  });
  return { linkToken };
}

export async function mergeExchange(publicToken: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  const connection = await exchangeMergeToken(workspace.id, publicToken);
  await mergeProvider.importAll(workspace.id, connection.id);
  revalidatePath("/integrations");
  return { ok: true };
}

export async function startQbo() {
  const { workspace, role, billing } = await requireWorkspace();
  assertRole(role, ["OWNER"]);
  if (!hasAddon(snapshot(billing), "qbo_sync")) return { error: "Accounting sync is included with PaidUp Pro." };
  const state = randomToken(12);
  const jar = await cookies();
  jar.set("paidup_qbo_state", state, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  jar.set("paidup_workspace", workspace.id, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect(qboAuthorizeUrl(state));
}

export async function syncAccounting(id: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  const connection = await prisma.integrationConnection.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!connection) return { error: "Not found." };
  if (connection.provider === "merge") await mergeProvider.importAll(workspace.id, connection.id);
  if (connection.provider === "qbo") await qboProvider.importAll(workspace.id, connection.id);
  if (connection.provider === "plaid") await syncPlaidConnection(connection.id);
  revalidatePath("/integrations");
  return { ok: true };
}

export async function disconnectAccounting(id: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  await prisma.integrationConnection.updateMany({
    where: { id, workspaceId: workspace.id },
    data: { status: "DISCONNECTED", accessTokenEnc: null, refreshTokenEnc: null },
  });
  revalidatePath("/integrations");
}

export async function createKey(name: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  const generated = generateApiKey();
  await prisma.apiKey.create({
    data: { workspaceId: workspace.id, name: name || "API key", prefix: generated.prefix, hash: generated.hash },
  });
  revalidatePath("/integrations");
  return { token: generated.token };
}

export async function revokeKey(id: string) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  await prisma.apiKey.updateMany({ where: { id, workspaceId: workspace.id }, data: { revokedAt: new Date() } });
  revalidatePath("/integrations");
}

export async function saveWebhook(url: string, events: string[]) {
  const { workspace, role } = await requireWorkspace();
  assertRole(role, ["OWNER", "ADMIN"]);
  const secret = randomToken(16);
  await prisma.outboundWebhook.create({
    data: { workspaceId: workspace.id, url, events, secretEnc: encryptSecret(secret) },
  });
  revalidatePath("/integrations");
  return { secret };
}

export async function contactMessage(name: string, email: string, message: string) {
  if (!email || !message) return { error: "Email and a message are required." };
  await sendEmail({
    to: process.env.CONTACT_INBOX || "hello@paidup.example",
    subject: `PaidUp contact from ${name || email}`,
    text: `${name} <${email}>\n\n${message}`,
  });
  return { ok: true };
}
