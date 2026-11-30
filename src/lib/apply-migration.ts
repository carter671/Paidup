import { prisma } from "@/lib/db";
import { chartFor } from "@/lib/coa";
import { openingJournal, type MigrationBundle } from "@/lib/migration";
import { postJournal } from "@/lib/post-journal";
import { randomToken } from "@/lib/ids";

export async function applyMigrationBundle(workspaceId: string, bundle: MigrationBundle) {
  for (const account of chartFor("general-contractor")) {
    await prisma.ledgerAccount.upsert({
      where: { workspaceId_code: { workspaceId, code: account.code } },
      create: { workspaceId, code: account.code, name: account.name, type: account.type },
      update: {},
    });
  }
  for (const account of bundle.accounts) {
    await prisma.ledgerAccount.upsert({
      where: { workspaceId_code: { workspaceId, code: account.code } },
      create: { workspaceId, code: account.code, name: account.name, type: account.type },
      update: { name: account.name, type: account.type },
    });
  }
  const lines = openingJournal(bundle.accounts);
  if (lines.length > 0) {
    await postJournal(workspaceId, {
      entryDate: new Date(),
      memo: `Opening balances from ${bundle.company}`,
      source: bundle.source,
      lines,
    });
  }
  const clients = new Map<string, string>();
  for (const customer of bundle.customers) {
    const existing = await prisma.client.findFirst({ where: { workspaceId, name: customer.name } });
    const client = existing
      ? existing
      : await prisma.client.create({
          data: {
            workspaceId,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            externalSource: bundle.source,
            portalToken: randomToken(10),
          },
        });
    clients.set(customer.name, client.id);
  }
  for (const item of bundle.items) {
    const existing = await prisma.catalogItem.findFirst({ where: { workspaceId, name: item.name } });
    if (!existing) {
      await prisma.catalogItem.create({
        data: { workspaceId, name: item.name, unit: item.unit, unitAmountCents: item.unitAmountCents, category: "Imported" },
      });
    }
  }
  let invoices = 0;
  for (const row of bundle.openInvoices) {
    const clientId = clients.get(row.customerName);
    if (!clientId) continue;
    const exists = await prisma.invoice.findFirst({ where: { workspaceId, number: row.number } });
    if (exists) continue;
    await prisma.invoice.create({
      data: {
        workspaceId,
        clientId,
        number: row.number,
        status: "SENT",
        issueDate: new Date(row.issuedOn),
        dueDate: new Date(row.dueOn),
        publicToken: randomToken(12),
        sentAt: new Date(row.issuedOn),
        externalSource: bundle.source,
        notes: bundle.sample ? "Imported from the sample file." : `Imported from ${bundle.source}.`,
        lines: { create: [{ description: "Open balance", quantityHundredths: 100, unitAmountCents: row.balanceCents }] },
      },
    });
    invoices += 1;
  }
  await prisma.syncLog.create({
    data: {
      workspaceId,
      provider: bundle.source,
      action: bundle.sample ? "sample-migration" : "migration",
      status: "ok",
      message: `${bundle.company}: ${bundle.customers.length} customers, ${bundle.items.length} items, ${invoices} open invoices, ${bundle.accounts.length} accounts.`,
    },
  });
  return { customers: bundle.customers.length, items: bundle.items.length, invoices, accounts: bundle.accounts.length, sample: bundle.sample };
}
