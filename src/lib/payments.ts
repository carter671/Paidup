import type { PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/db";
import { applyPaymentAmount } from "@/lib/money";
import { emitEvent } from "@/lib/outbound";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { sendEmail, appUrl } from "@/lib/email";

export async function recordPayment(input: {
  invoiceId: string;
  amountCents: number;
  method: PaymentMethod;
  stripePaymentIntentId?: string;
  note?: string;
}) {
  if (input.stripePaymentIntentId) {
    const existing = await prisma.payment.findUnique({ where: { stripePaymentIntentId: input.stripePaymentIntentId } });
    if (existing) return existing;
  }
  const result = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: input.invoiceId },
      include: { lines: true, payments: true, client: true, workspace: true },
    });
    if (!invoice || invoice.status === "VOID") throw new Error("Invoice is not payable.");
    const snap = invoiceSnapshot(invoice);
    const applied = applyPaymentAmount(snap.totals.totalCents, snap.paidCents, input.amountCents);
    if (!applied.ok) throw new Error(applied.error);
    const count = await tx.payment.count({ where: { workspaceId: invoice.workspaceId } });
    const payment = await tx.payment.create({
      data: {
        workspaceId: invoice.workspaceId,
        invoiceId: invoice.id,
        amountCents: input.amountCents,
        method: input.method,
        status: "SUCCEEDED",
        stripePaymentIntentId: input.stripePaymentIntentId,
        receiptNumber: `RCP-${String(count + 1).padStart(4, "0")}`,
        note: input.note,
      },
    });
    const nextStatus = applied.status === "PAID" ? "PAID" : "PARTIAL";
    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: nextStatus,
        paidAt: nextStatus === "PAID" ? new Date() : null,
      },
    });
    await tx.activity.create({
      data: {
        workspaceId: invoice.workspaceId,
        type: "payment.received",
        message: `${invoice.client.name} paid ${input.method.toLowerCase()} on ${invoice.number}.`,
        entityType: "invoice",
        entityId: invoice.id,
      },
    });
    return { payment, invoice, balanceCents: applied.balanceCents, status: nextStatus };
  });

  const payUrl = `${appUrl()}/pay/${result.invoice.publicToken}`;
  await sendEmail({
    to: result.invoice.client.email,
    subject: `Receipt ${result.payment.receiptNumber} from ${result.invoice.workspace.name}`,
    text: `We received your payment on ${result.invoice.number}.\nReceipt: ${result.payment.receiptNumber}\nBalance remaining: ${(result.balanceCents / 100).toFixed(2)}\n${payUrl}`,
    workspaceId: result.invoice.workspaceId,
  }).catch(() => undefined);

  await emitEvent(result.invoice.workspaceId, "payment.received", {
    invoiceId: result.invoice.id,
    number: result.invoice.number,
    paymentId: result.payment.id,
    amountCents: result.payment.amountCents,
    status: result.status,
  });
  if (result.status === "PAID") {
    await emitEvent(result.invoice.workspaceId, "invoice.paid", {
      invoiceId: result.invoice.id,
      number: result.invoice.number,
    });
  }
  return result.payment;
}
