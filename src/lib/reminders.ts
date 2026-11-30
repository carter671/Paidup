export type ReminderTone = "friendly" | "clear" | "firm";

export type ReminderStep = {
  day: number;
  tone: ReminderTone;
};

export const DEFAULT_REMINDER_STEPS: ReminderStep[] = [
  { day: 3, tone: "friendly" },
  { day: 7, tone: "clear" },
  { day: 14, tone: "firm" },
];

const OPEN = new Set(["SENT", "VIEWED", "OVERDUE", "PARTIAL"]);

export function nextReminder(input: {
  daysOverdue: number;
  balanceCents: number;
  status: string;
  sentDays: number[];
  steps: ReminderStep[];
  enabled: boolean;
}): ReminderStep | null {
  if (!input.enabled) return null;
  if (input.balanceCents <= 0) return null;
  if (!OPEN.has(input.status)) return null;
  const due = input.steps
    .filter((step) => input.daysOverdue >= step.day && !input.sentDays.includes(step.day))
    .sort((a, b) => a.day - b.day);
  return due[0] ?? null;
}

export function reminderFallback(input: {
  tone: ReminderTone;
  business: string;
  client: string;
  number: string;
  amount: string;
  due: string;
  payUrl: string;
}): { subject: string; body: string } {
  const subject =
    input.tone === "firm"
      ? `Invoice ${input.number} is past due`
      : input.tone === "clear"
        ? `Reminder: invoice ${input.number}`
        : `Quick note on invoice ${input.number}`;
  const lead =
    input.tone === "firm"
      ? `Invoice ${input.number} for ${input.amount} was due ${input.due} and is still open.`
      : input.tone === "clear"
        ? `Invoice ${input.number} for ${input.amount} was due ${input.due}.`
        : `Just a heads-up that invoice ${input.number} for ${input.amount} was due ${input.due}.`;
  const body = `Hi ${input.client},

${lead}
You can pay here: ${input.payUrl}

If it's already on the way, ignore this.
— ${input.business}`;
  return { subject, body };
}
