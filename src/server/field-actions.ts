"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { applyIndustryTemplate } from "@/lib/apply-template";
import { randomToken } from "@/lib/ids";
import { depositCents, drawOnLine } from "@/lib/construction";
import { invoiceTotals } from "@/lib/money";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export async function chooseTemplate(templateId: string, next: "onboarding" | "dashboard" = "dashboard") {
  const { workspace } = await requireWorkspace();
  await applyIndustryTemplate(workspace.id, templateId, { onboarded: next === "dashboard" });
  revalidatePath("/settings");
  revalidatePath("/onboarding");
  redirect(next === "onboarding" ? "/onboarding/books" : "/dashboard");
}

export async function createEstimate(formData: FormData) {
  const { workspace } = await requireWorkspace();
  const clientId = String(formData.get("clientId") || "");
  const description = String(formData.get("description") || "Work as described");
  const quantity = Number(formData.get("quantity") || 1);
  const unit = String(formData.get("unit") || "each");
  const rate = Math.round(Number(formData.get("rate") || 0) * 100);
  if (!clientId || rate <= 0) return;
  const bumped = await prisma.workspace.update({
    where: { id: workspace.id },
    data: { nextEstimateNumber: { increment: 1 } },
  });
  const estimate = await prisma.estimate.create({
    data: {
      workspaceId: workspace.id,
      clientId,
      number: `EST-${bumped.nextEstimateNumber}`,
      status: "SENT",
      publicToken: randomToken(12),
      issueDate: new Date(),
      validUntil: new Date(Date.now() + 30 * 86400000),
      taxRateBps: workspace.defaultTaxBps,
      depositBps: workspace.depositBps,
      notes: String(formData.get("notes") || ""),
      lines: {
        create: [{
          description,
          quantityHundredths: Math.round(quantity * 100),
          unit,
          unitAmountCents: rate,
        }],
      },
    },
  });
  redirect(`/estimates/${estimate.id}`);
}

export async function acceptEstimate(token: string, formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  if (name.length < 2) return;
  const estimate = await prisma.estimate.findUnique({
    where: { publicToken: token },
    include: { lines: true, client: true, workspace: true },
  });
  if (!estimate || estimate.status === "CONVERTED" || estimate.status === "DECLINED") return;
  const totals = invoiceTotals({
    lines: estimate.lines.map((line) => ({ quantityHundredths: line.quantityHundredths, unitAmountCents: line.unitAmountCents })),
    taxRateBps: estimate.taxRateBps,
    discountType: "NONE",
    discountValue: 0,
  });
  const deposit = depositCents(totals.totalCents, estimate.depositBps);
  const jobNumber = await prisma.workspace.update({
    where: { id: estimate.workspaceId },
    data: { nextJobNumber: { increment: 1 }, nextInvoiceNumber: { increment: 1 } },
  });
  const job = await prisma.job.create({
    data: {
      workspaceId: estimate.workspaceId,
      clientId: estimate.clientId,
      estimateId: estimate.id,
      number: `JOB-${jobNumber.nextJobNumber}`,
      name: estimate.lines[0]?.description || estimate.number,
      jobType: estimate.workspace.templateId || "Project",
      budgetCents: Math.round(totals.totalCents * 0.7),
      retainageBps: estimate.workspace.templateId === "home-builder" || estimate.workspace.templateId === "general-contractor" ? 1000 : 0,
      sovLines: {
        create: estimate.lines.map((line, index) => ({
          code: String(index + 1).padStart(2, "0"),
          description: line.description,
          scheduledCents: Math.round((line.quantityHundredths * line.unitAmountCents) / 100),
          sort: index,
        })),
      },
    },
  });
  let invoiceId: string | undefined;
  if (deposit > 0) {
    const invoice = await prisma.invoice.create({
      data: {
        workspaceId: estimate.workspaceId,
        clientId: estimate.clientId,
        jobId: job.id,
        number: `INV-${jobNumber.nextInvoiceNumber}`,
        status: "SENT",
        kind: "deposit",
        issueDate: new Date(),
        dueDate: new Date(),
        publicToken: randomToken(12),
        sentAt: new Date(),
        notes: `Deposit on ${estimate.number}`,
        lines: { create: [{ description: `Deposit, ${estimate.number}`, quantityHundredths: 100, unitAmountCents: deposit }] },
      },
    });
    invoiceId = invoice.id;
  }
  await prisma.estimate.update({
    where: { id: estimate.id },
    data: { status: "CONVERTED", signedName: name, signedAt: new Date(), convertedInvoiceId: invoiceId },
  });
  redirect(`/estimate/${token}?accepted=1`);
}

export async function approveChange(token: string, formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  if (name.length < 2) return;
  const order = await prisma.changeOrder.findUnique({ where: { publicToken: token }, include: { job: true } });
  if (!order || order.status === "APPROVED") return;
  const count = await prisma.sovLine.count({ where: { jobId: order.jobId } });
  await prisma.sovLine.create({
    data: {
      jobId: order.jobId,
      code: `CO-${count + 1}`,
      description: order.title,
      scheduledCents: order.amountCents,
      sort: 100 + count,
    },
  });
  await prisma.changeOrder.update({
    where: { id: order.id },
    data: { status: "APPROVED", signedName: name, signedAt: new Date() },
  });
  redirect(`/change/${token}?approved=1`);
}

export async function createDraw(jobId: string, formData: FormData) {
  const { workspace } = await requireWorkspace();
  const job = await prisma.job.findFirst({
    where: { id: jobId, workspaceId: workspace.id },
    include: { sovLines: true, draws: { include: { lines: true } } },
  });
  if (!job) return;
  const lines = job.sovLines.map((sov) => {
    const previously = job.draws.flatMap((draw) => draw.lines).filter((line) => line.sovLineId === sov.id)
      .reduce((max, line) => Math.max(max, Math.round((sov.scheduledCents * line.percentCompleteBps) / 10_000)), 0);
    const percent = Math.round(Number(formData.get(`pct-${sov.id}`) || 0) * 100);
    const result = drawOnLine({
      scheduledCents: sov.scheduledCents,
      percentCompleteBps: percent,
      previouslyBilledCents: previously,
      retainageBps: job.retainageBps,
    });
    return { sov, percent, previously, result };
  }).filter((line) => line.result.dueCents > 0 || line.result.thisPeriodCents > 0);
  if (lines.length === 0) return;
  const bumped = await prisma.workspace.update({
    where: { id: workspace.id },
    data: { nextInvoiceNumber: { increment: 1 } },
  });
  const invoice = await prisma.invoice.create({
    data: {
      workspaceId: workspace.id,
      clientId: job.clientId,
      jobId: job.id,
      number: `INV-${bumped.nextInvoiceNumber}`,
      status: "SENT",
      kind: "progress",
      issueDate: new Date(),
      dueDate: new Date(Date.now() + workspace.paymentTermsDays * 86400000),
      publicToken: randomToken(12),
      sentAt: new Date(),
      notes: `Application for payment on ${job.number}. Retainage ${(job.retainageBps / 100).toFixed(0)}%.`,
      lines: {
        create: lines.map((line) => ({
          description: `${line.sov.code} ${line.sov.description} (${(line.percent / 100).toFixed(0)}% complete, retainage held ${ (line.result.retainageCents / 100).toFixed(2) })`,
          quantityHundredths: 100,
          unitAmountCents: line.result.dueCents,
        })),
      },
    },
  });
  await prisma.draw.create({
    data: {
      jobId: job.id,
      number: job.draws.length + 1,
      periodTo: new Date(),
      invoiceId: invoice.id,
      lines: {
        create: lines.map((line) => ({
          sovLineId: line.sov.id,
          percentCompleteBps: line.percent,
          previouslyBilledCents: line.previously,
        })),
      },
    },
  });
  redirect(`/invoices/${invoice.id}`);
}

export async function saveExpense(formData: FormData) {
  const { workspace } = await requireWorkspace();
  const jobId = String(formData.get("jobId") || "") || null;
  const amount = Math.round(Number(formData.get("amount") || 0) * 100);
  if (amount <= 0) return;
  let receiptPath: string | null = null;
  const file = formData.get("receipt");
  if (file instanceof File && file.size > 0 && file.size < 5_000_000) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const dir = path.join(process.cwd(), "public", "receipts");
    await mkdir(dir, { recursive: true });
    const name = `${randomToken(8)}-${file.name.replace(/[^a-zA-Z0-9.]+/g, "")}`;
    await writeFile(path.join(dir, name), bytes);
    receiptPath = `/receipts/${name}`;
  }
  await prisma.expense.create({
    data: {
      workspaceId: workspace.id,
      jobId,
      vendorName: String(formData.get("vendor") || "Vendor"),
      categoryCode: String(formData.get("category") || "5000"),
      amountCents: amount,
      memo: String(formData.get("memo") || ""),
      receiptPath,
      incurredOn: new Date(String(formData.get("date") || new Date().toISOString())),
    },
  });
  revalidatePath(jobId ? `/jobs/${jobId}` : "/jobs");
}

export async function saveVendor(formData: FormData) {
  const { workspace } = await requireWorkspace();
  await prisma.vendor.create({
    data: {
      workspaceId: workspace.id,
      name: String(formData.get("name") || ""),
      email: String(formData.get("email") || "") || null,
      is1099: formData.get("is1099") === "on",
      taxIdLast4: String(formData.get("last4") || "") || null,
    },
  });
  revalidatePath("/vendors");
}

export async function payBill(billId: string) {
  const { workspace } = await requireWorkspace();
  const bill = await prisma.vendorBill.findFirst({ where: { id: billId, workspaceId: workspace.id }, include: { vendor: true } });
  if (!bill || bill.status === "PAID") return;
  const due = bill.amountCents - bill.paidCents;
  await prisma.vendorBill.update({ where: { id: bill.id }, data: { status: "PAID", paidCents: bill.amountCents } });
  if (bill.vendor.is1099 && due > 0) {
    await prisma.vendor.update({ where: { id: bill.vendorId }, data: { ytdPaidCents: { increment: due } } });
  }
  revalidatePath("/vendors");
  revalidatePath("/reports");
}

export async function saveBill(formData: FormData) {
  const { workspace } = await requireWorkspace();
  const amount = Math.round(Number(formData.get("amount") || 0) * 100);
  const vendorId = String(formData.get("vendorId") || "");
  if (!vendorId || amount <= 0) return;
  await prisma.vendorBill.create({
    data: {
      workspaceId: workspace.id,
      vendorId,
      jobId: String(formData.get("jobId") || "") || null,
      number: String(formData.get("number") || `BILL-${Date.now().toString().slice(-4)}`),
      amountCents: amount,
      dueDate: new Date(String(formData.get("due") || new Date().toISOString())),
      memo: String(formData.get("memo") || ""),
    },
  });
  revalidatePath("/vendors");
}
