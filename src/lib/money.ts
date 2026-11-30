export type DiscountType = "NONE" | "PERCENT" | "FIXED";

export type LineInput = {
  quantityHundredths: number;
  unitAmountCents: number;
};

export type InvoiceTotals = {
  subtotalCents: number;
  discountCents: number;
  taxableCents: number;
  taxCents: number;
  totalCents: number;
};

export function lineAmountCents(quantityHundredths: number, unitAmountCents: number): number {
  return Math.round((quantityHundredths * unitAmountCents) / 100);
}

export function invoiceTotals(input: {
  lines: LineInput[];
  taxRateBps: number;
  discountType: DiscountType;
  discountValue: number;
}): InvoiceTotals {
  const subtotalCents = input.lines.reduce(
    (sum, line) => sum + lineAmountCents(line.quantityHundredths, line.unitAmountCents),
    0,
  );
  let discountCents = 0;
  if (input.discountType === "PERCENT") {
    discountCents = Math.round((subtotalCents * input.discountValue) / 10_000);
  } else if (input.discountType === "FIXED") {
    discountCents = Math.min(subtotalCents, Math.max(0, input.discountValue));
  }
  const taxableCents = Math.max(0, subtotalCents - discountCents);
  const taxCents = Math.round((taxableCents * Math.max(0, input.taxRateBps)) / 10_000);
  return {
    subtotalCents,
    discountCents,
    taxableCents,
    taxCents,
    totalCents: taxableCents + taxCents,
  };
}

export type PaymentApply =
  | { ok: true; paidCents: number; balanceCents: number; status: "PARTIAL" | "PAID" }
  | { ok: false; error: string; balanceCents: number };

export function applyPaymentAmount(totalCents: number, alreadyPaidCents: number, amountCents: number): PaymentApply {
  const balanceCents = Math.max(0, totalCents - alreadyPaidCents);
  if (amountCents <= 0) {
    return { ok: false, error: "Payment must be greater than zero.", balanceCents };
  }
  if (amountCents > balanceCents) {
    return { ok: false, error: "Payment is larger than the balance due.", balanceCents };
  }
  const paidCents = alreadyPaidCents + amountCents;
  const remaining = totalCents - paidCents;
  return {
    ok: true,
    paidCents,
    balanceCents: remaining,
    status: remaining === 0 ? "PAID" : "PARTIAL",
  };
}

export type InvoiceLifecycle = "DRAFT" | "SENT" | "VIEWED" | "OVERDUE" | "PARTIAL" | "PAID" | "VOID";

export function resolveInvoiceStatus(input: {
  totalCents: number;
  paidCents: number;
  dueDate: Date;
  now: Date;
  viewed: boolean;
  draft: boolean;
  voided: boolean;
}): InvoiceLifecycle {
  if (input.voided) return "VOID";
  if (input.draft && input.paidCents <= 0) return "DRAFT";
  if (input.totalCents > 0 && input.paidCents >= input.totalCents) return "PAID";
  if (input.paidCents > 0) return "PARTIAL";
  const overdue = startUtc(input.now).getTime() > startUtc(input.dueDate).getTime();
  if (overdue) return "OVERDUE";
  if (input.viewed) return "VIEWED";
  return "SENT";
}

export function daysPastDue(due: Date, now: Date): number {
  const ms = startUtc(now).getTime() - startUtc(due).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

export function lateFeeCents(balanceCents: number, lateFeeBps: number): number {
  if (balanceCents <= 0 || lateFeeBps <= 0) return 0;
  return Math.round((balanceCents * lateFeeBps) / 10_000);
}

export function nextInstallmentCents(totalCents: number, paidCents: number, count: number): number {
  const balance = Math.max(0, totalCents - paidCents);
  if (count <= 1) return balance;
  const each = Math.ceil(totalCents / count);
  return Math.min(each, balance);
}

function startUtc(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
