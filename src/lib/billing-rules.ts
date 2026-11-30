export function setupFeeDecision(input: {
  alreadyCharged: boolean;
  billingReason: string | null;
  invoiceAmountDue: number;
  setupFeeCents: number;
}): { addItem: boolean; amountCents: number } {
  if (input.alreadyCharged || input.setupFeeCents <= 0) {
    return { addItem: false, amountCents: 0 };
  }
  const trialStart = input.billingReason === "subscription_create" && input.invoiceAmountDue <= 0;
  if (trialStart || !input.billingReason) {
    return { addItem: false, amountCents: 0 };
  }
  const conversion =
    input.billingReason === "subscription_cycle" ||
    (input.billingReason === "subscription_create" && input.invoiceAmountDue > 0);
  if (!conversion) return { addItem: false, amountCents: 0 };
  return { addItem: true, amountCents: input.setupFeeCents };
}

export function trialEndsAt(start: Date, days: number): Date {
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + days);
  return end;
}
