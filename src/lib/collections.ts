export type CollectionChannel = "email" | "sms";
export type CollectionTone = "friendly" | "clear" | "firm";

export type CollectionStep = {
  day: number;
  channel: CollectionChannel;
  tone: CollectionTone;
};

export const DEFAULT_COLLECTION_STEPS: CollectionStep[] = [
  { day: 3, channel: "email", tone: "friendly" },
  { day: 7, channel: "sms", tone: "clear" },
  { day: 14, channel: "email", tone: "firm" },
  { day: 21, channel: "sms", tone: "firm" },
];

export const LARGE_INVOICE_CENTS = 250_000;

const OPEN = new Set(["SENT", "VIEWED", "OVERDUE", "PARTIAL"]);

export function stepKey(step: Pick<CollectionStep, "day" | "channel">): string {
  return `${step.day}:${step.channel}`;
}

/**
 * The first touch for a customer is a draft until the owner approves it.
 * After that customer is armed, later steps send on their own.
 * A promise-to-pay date in the future pauses the sequence.
 */
export function dueCollectionStep(input: {
  daysOverdue: number;
  balanceCents: number;
  status: string;
  sentKeys: string[];
  steps: CollectionStep[];
  armed: boolean;
  promiseOn: Date | null;
  today: Date;
}): { step: CollectionStep; mode: "draft" | "send" } | null {
  if (input.balanceCents <= 0) return null;
  if (!OPEN.has(input.status)) return null;
  if (input.promiseOn && input.promiseOn.getTime() > input.today.getTime()) return null;
  const next = input.steps
    .filter((step) => input.daysOverdue >= step.day && !input.sentKeys.includes(stepKey(step)))
    .sort((a, b) => a.day - b.day || a.channel.localeCompare(b.channel))[0];
  if (!next) return null;
  return { step: next, mode: input.armed ? "send" : "draft" };
}

export function preferAch(balanceCents: number): boolean {
  return balanceCents >= LARGE_INVOICE_CENTS;
}

/** Stripe's published US rates: cards 2.9% + $0.30, ACH 0.8% capped at $5. https://stripe.com/pricing */
export function processingFeeNote(balanceCents: number): string {
  const ach = preferAch(balanceCents)
    ? "Bank transfer is the default on invoices of $2,500 or more."
    : "Bank transfer is available.";
  return `${ach} Stripe's published rates are 0.8% for ACH, capped at $5, and 2.9% + $0.30 for cards. This page does not add a fee on top.`;
}
