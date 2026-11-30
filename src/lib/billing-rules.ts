export type BillingInterval = "month" | "year";

/**
 * The launch fee is charged with the first monthly invoice.
 * Annual is 12 × the monthly price and the launch fee is waived.
 * A fee already on the checkout session must not be added again.
 */
export function setupFeeDecision(input: {
  alreadyCharged: boolean;
  billingReason: string | null;
  invoiceAmountDue: number;
  setupFeeCents: number;
  interval?: BillingInterval;
  includedOnCheckout?: boolean;
}): { addItem: boolean; amountCents: number } {
  if (input.alreadyCharged || input.setupFeeCents <= 0) return { addItem: false, amountCents: 0 };
  if (input.interval === "year" || input.includedOnCheckout) return { addItem: false, amountCents: 0 };
  if (input.billingReason !== "subscription_create") return { addItem: false, amountCents: 0 };
  if (input.invoiceAmountDue < 0) return { addItem: false, amountCents: 0 };
  return { addItem: true, amountCents: input.setupFeeCents };
}

export function checkoutQuote(input: {
  interval: BillingInterval;
  monthlyCents: number;
  setupFeeCents: number;
  alreadyCharged?: boolean;
  extraMonthlyCents?: number;
}): { planCents: number; launchCents: number; dueTodayCents: number; launchWaived: boolean } {
  const planCents = input.interval === "year" ? input.monthlyCents * 12 : input.monthlyCents;
  const extra = Math.max(0, input.extraMonthlyCents || 0) * (input.interval === "year" ? 12 : 1);
  const launchWaived = input.interval === "year" || Boolean(input.alreadyCharged);
  const launchCents = launchWaived ? 0 : Math.max(0, input.setupFeeCents);
  return { planCents, launchCents, dueTodayCents: planCents + extra + launchCents, launchWaived };
}
