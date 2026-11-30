import type { DiscountType, Invoice, InvoiceLine, Payment } from "@prisma/client";
import { daysPastDue, invoiceTotals, resolveInvoiceStatus } from "@/lib/money";

export function totalsFor(
  invoice: Pick<Invoice, "taxRateBps" | "discountType" | "discountValue"> & { lines: Pick<InvoiceLine, "quantityHundredths" | "unitAmountCents">[] },
) {
  return invoiceTotals({
    lines: invoice.lines,
    taxRateBps: invoice.taxRateBps,
    discountType: invoice.discountType as DiscountType,
    discountValue: invoice.discountValue,
  });
}

export function paidCents(payments: Pick<Payment, "amountCents" | "status">[]) {
  return payments.filter((payment) => payment.status === "SUCCEEDED").reduce((sum, payment) => sum + payment.amountCents, 0);
}

export function invoiceSnapshot(
  invoice: Invoice & { lines: InvoiceLine[]; payments: Payment[] },
  now = new Date(),
) {
  const totals = totalsFor(invoice);
  const paid = paidCents(invoice.payments);
  const balanceCents = Math.max(0, totals.totalCents - paid);
  const late = daysPastDue(invoice.dueDate, now);
  const status = resolveInvoiceStatus({
    totalCents: totals.totalCents,
    paidCents: paid,
    dueDate: invoice.dueDate,
    now,
    viewed: Boolean(invoice.viewedAt) || invoice.status === "VIEWED",
    draft: invoice.status === "DRAFT",
    voided: invoice.status === "VOID",
  });
  return { totals, paidCents: paid, balanceCents, daysPastDue: late, status };
}
