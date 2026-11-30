export type MatchRule = { contains: string; accountCode: string };

export type BankLine = { id: string; description: string; amountCents: number; postedOn: Date };

export type PaymentCandidate = { id: string; amountCents: number; paidAt: Date; reference: string };

export function ruleFor(description: string, rules: MatchRule[]): MatchRule | null {
  const text = description.toLowerCase();
  return rules.find((rule) => rule.contains.trim() && text.includes(rule.contains.trim().toLowerCase())) ?? null;
}

export function suggestReconciliation(
  line: BankLine,
  payments: PaymentCandidate[],
  rules: MatchRule[],
): { kind: "payment"; paymentId: string } | { kind: "rule"; accountCode: string } | { kind: "none" } {
  const text = line.description.toLowerCase();
  const payment = payments.find((item) => {
    const sameAmount = item.amountCents === Math.abs(line.amountCents);
    const days = Math.abs(item.paidAt.getTime() - line.postedOn.getTime()) / 86_400_000;
    const named = item.reference && text.includes(item.reference.toLowerCase());
    return sameAmount && (named || days <= 3);
  });
  if (payment) return { kind: "payment", paymentId: payment.id };
  const rule = ruleFor(line.description, rules);
  if (rule) return { kind: "rule", accountCode: rule.accountCode };
  return { kind: "none" };
}

export type CloseCheck = { id: string; label: string; done: boolean };

export function monthEndChecklist(input: { unreconciled: number; draftJournals: number; openReview: number }): CloseCheck[] {
  return [
    { id: "reconciled", label: "Every bank line this month is reconciled", done: input.unreconciled === 0 },
    { id: "journals", label: "No draft journal is waiting", done: input.draftJournals === 0 },
    { id: "review", label: "Categorizer review queue is clear", done: input.openReview === 0 },
  ];
}

export function closeCanLock(checks: CloseCheck[]): boolean {
  return checks.every((check) => check.done);
}
