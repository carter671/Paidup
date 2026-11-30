"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { applyMigrationBundle } from "@/lib/apply-migration";
import { sampleBundle } from "@/lib/migration";
import { qboConfigured, qboProvider } from "@/lib/integrations";
import { postJournal } from "@/lib/post-journal";
import { billJournalLines, invoiceJournalLines } from "@/lib/ledger";
import { sendSms } from "@/lib/sms";
import { appUrl } from "@/lib/email";
import { money } from "@/lib/format";
import { processingFeeNote } from "@/lib/collections";
import { runCollections } from "@/lib/collections-run";
import { invoiceSnapshot } from "@/lib/invoice-math";

export async function chooseBooksMode(mode: "standalone" | "alongside") {
  const { workspace } = await requireWorkspace();
  await prisma.workspace.update({
    where: { id: workspace.id },
    data: { booksMode: mode, onboarded: true },
  });
  redirect("/dashboard");
}

export async function importBooks(source: "quickbooks" | "xero") {
  const { workspace } = await requireWorkspace();
  if (source === "quickbooks") {
    const connection = await prisma.integrationConnection.findFirst({
      where: { workspaceId: workspace.id, provider: "qbo", status: "CONNECTED" },
    });
    if (connection && qboConfigured()) {
      await qboProvider.importAll(workspace.id, connection.id);
      if (workspace.booksMode === "alongside") {
        const payments = await prisma.payment.findMany({ where: { workspaceId: workspace.id, status: "SUCCEEDED" }, take: 20 });
        for (const payment of payments) {
          await qboProvider.pushPayment(workspace.id, connection.id, payment.id).catch(() => undefined);
        }
      }
      revalidatePath("/migrate");
      return;
    }
  }
  if (!workspace.demo && process.env.DEMO_MODE !== "true") return;
  await applyMigrationBundle(workspace.id, sampleBundle(source));
  revalidatePath("/migrate");
  revalidatePath("/books");
}

export async function queueCollections() {
  const { workspace } = await requireWorkspace();
  await runCollections(workspace.id);
  revalidatePath("/collections");
}

export async function approveCollection(touchId: string) {
  const { workspace } = await requireWorkspace();
  const touch = await prisma.collectionTouch.findFirst({
    where: { id: touchId, workspaceId: workspace.id, status: "DRAFT" },
    include: { invoice: { include: { client: true } } },
  });
  if (!touch) return;
  const payUrl = `${appUrl()}/pay/${touch.invoice.publicToken}`;
  if (touch.channel === "sms") {
    await sendSms({
      to: touch.invoice.client.phone || "",
      workspaceId: workspace.id,
      body: touch.body.includes(payUrl) ? touch.body : `${touch.body}\n${payUrl}`,
    });
  } else {
    const { sendEmail } = await import("@/lib/email");
    await sendEmail({
      to: touch.invoice.client.email,
      subject: touch.subject || `Invoice ${touch.invoice.number}`,
      text: touch.body,
      workspaceId: workspace.id,
    });
  }
  await prisma.collectionTouch.update({ where: { id: touch.id }, data: { status: "SENT", sentAt: new Date() } });
  await prisma.client.update({ where: { id: touch.clientId }, data: { collectionsArmed: true } });
  revalidatePath("/collections");
}

export async function promiseToPay(clientId: string, formData: FormData) {
  const { workspace } = await requireWorkspace();
  const when = String(formData.get("date") || "");
  const amount = Math.round(Number(formData.get("amount") || 0) * 100);
  await prisma.client.updateMany({
    where: { id: clientId, workspaceId: workspace.id },
    data: { promiseOn: when ? new Date(when) : null, promiseCents: amount > 0 ? amount : null },
  });
  revalidatePath("/collections");
}

export async function sendPayText(invoiceId: string) {
  const { workspace } = await requireWorkspace();
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, workspaceId: workspace.id },
    include: { client: true, lines: true, payments: true },
  });
  if (!invoice) return;
  const snap = invoiceSnapshot(invoice);
  const link = `${appUrl()}/pay/${invoice.publicToken}`;
  await sendSms({
    to: invoice.client.phone || "",
    workspaceId: workspace.id,
    body: `${workspace.name}: ${invoice.number} for ${money(snap.balanceCents)}. ${processingFeeNote(snap.balanceCents)} Pay: ${link}`,
  });
  revalidatePath(`/invoices/${invoice.id}`);
}

export async function saveJournal(formData: FormData) {
  const { workspace, role } = await requireWorkspace();
  if (role === "MEMBER") return;
  const debitCode = String(formData.get("debit") || "1000");
  const creditCode = String(formData.get("credit") || "4000");
  const amount = Math.round(Number(formData.get("amount") || 0) * 100);
  if (amount <= 0) return;
  await postJournal(workspace.id, {
    entryDate: new Date(String(formData.get("date") || new Date().toISOString())),
    memo: String(formData.get("memo") || "Adjusting entry"),
    source: "manual",
    lines: [
      { accountCode: debitCode, debitCents: amount, creditCents: 0 },
      { accountCode: creditCode, debitCents: 0, creditCents: amount },
    ],
  });
  revalidatePath("/books");
}

export async function saveMatchRule(formData: FormData) {
  const { workspace } = await requireWorkspace();
  const contains = String(formData.get("contains") || "").trim();
  const accountCode = String(formData.get("account") || "").trim();
  if (!contains || !accountCode) return;
  await prisma.matchRule.create({ data: { workspaceId: workspace.id, contains, accountCode } });
  revalidatePath("/books");
}

export async function reconcileTxn(txnId: string) {
  const { workspace } = await requireWorkspace();
  const txn = await prisma.bankTransaction.findFirst({ where: { id: txnId, workspaceId: workspace.id } });
  if (!txn || txn.reconciled) return;
  await prisma.bankTransaction.update({ where: { id: txn.id }, data: { reconciled: true, status: "CONFIRMED" } });
  revalidatePath("/books");
}

export async function lockBooks(formData: FormData) {
  const { workspace, role } = await requireWorkspace();
  if (role !== "OWNER" && role !== "ADMIN" && role !== "ACCOUNTANT") return;
  const through = String(formData.get("through") || "");
  if (!through) return;
  await prisma.workspace.update({ where: { id: workspace.id }, data: { booksLockedThrough: new Date(through) } });
  revalidatePath("/books");
}

export async function postRetainageJournals(jobId: string) {
  const { workspace } = await requireWorkspace();
  const job = await prisma.job.findFirst({
    where: { id: jobId, workspaceId: workspace.id },
    include: { invoices: { include: { lines: true, payments: true } }, bills: true },
  });
  if (!job) return;
  for (const invoice of job.invoices) {
    if (invoice.retainageHeldCents <= 0) continue;
    const existing = await prisma.journalEntry.findFirst({ where: { workspaceId: workspace.id, source: "invoice", sourceId: invoice.id } });
    if (existing) continue;
    const snap = invoiceSnapshot(invoice);
    await postJournal(workspace.id, {
      entryDate: invoice.issueDate,
      memo: `Invoice ${invoice.number}`,
      source: "invoice",
      sourceId: invoice.id,
      lines: invoiceJournalLines({ totalCents: snap.totals.totalCents + invoice.retainageHeldCents, taxCents: snap.totals.taxCents, retainageCents: invoice.retainageHeldCents }),
    }).catch(() => undefined);
  }
  for (const bill of job.bills) {
    if (bill.retainageHeldCents <= 0) continue;
    const existing = await prisma.journalEntry.findFirst({ where: { workspaceId: workspace.id, source: "bill", sourceId: bill.id } });
    if (existing) continue;
    await postJournal(workspace.id, {
      entryDate: bill.dueDate,
      memo: `Bill ${bill.number}`,
      source: "bill",
      sourceId: bill.id,
      lines: billJournalLines({ amountCents: bill.amountCents, retainageCents: bill.retainageHeldCents, jobId: job.id }),
    }).catch(() => undefined);
  }
  revalidatePath(`/jobs/${jobId}`);
}
