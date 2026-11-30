/** Double-entry helpers. Amounts are integer cents. A journal posts only when debits equal credits. */

export type JournalDraftLine = {
  accountCode: string;
  debitCents: number;
  creditCents: number;
  jobId?: string | null;
};

export class UnbalancedJournalError extends Error {
  constructor(debits: number, credits: number) {
    super(`Journal is out of balance by ${debits - credits} cents.`);
    this.name = "UnbalancedJournalError";
  }
}

export function journalTotals(lines: Pick<JournalDraftLine, "debitCents" | "creditCents">[]) {
  const debitCents = lines.reduce((sum, line) => sum + Math.max(0, line.debitCents), 0);
  const creditCents = lines.reduce((sum, line) => sum + Math.max(0, line.creditCents), 0);
  return { debitCents, creditCents, balanced: debitCents === creditCents && debitCents > 0 };
}

export function assertBalanced(lines: Pick<JournalDraftLine, "debitCents" | "creditCents">[]) {
  const totals = journalTotals(lines);
  if (!totals.balanced) throw new UnbalancedJournalError(totals.debitCents, totals.creditCents);
  return totals;
}

export function periodIsLocked(entryDate: Date, lockedThrough: Date | null): boolean {
  if (!lockedThrough) return false;
  return entryDate.getTime() <= lockedThrough.getTime();
}

/** Progress invoice: net AR plus retainage receivable, credited to revenue and tax. */
export function invoiceJournalLines(input: { totalCents: number; taxCents: number; retainageCents: number }): JournalDraftLine[] {
  const total = Math.max(0, input.totalCents);
  const tax = Math.min(total, Math.max(0, input.taxCents));
  const retainage = Math.min(total - tax, Math.max(0, input.retainageCents));
  const revenue = total - tax;
  const netAr = total - retainage;
  const lines: JournalDraftLine[] = [];
  if (netAr > 0) lines.push({ accountCode: "1200", debitCents: netAr, creditCents: 0 });
  if (retainage > 0) lines.push({ accountCode: "1210", debitCents: retainage, creditCents: 0 });
  if (revenue > 0) lines.push({ accountCode: "4000", debitCents: 0, creditCents: revenue });
  if (tax > 0) lines.push({ accountCode: "2200", debitCents: 0, creditCents: tax });
  return lines;
}

export function paymentJournalLines(amountCents: number): JournalDraftLine[] {
  const amount = Math.max(0, amountCents);
  return [
    { accountCode: "1000", debitCents: amount, creditCents: 0 },
    { accountCode: "1200", debitCents: 0, creditCents: amount },
  ];
}

/** Vendor bill: job cost, with retainage payable held back from AP. */
export function billJournalLines(input: { amountCents: number; retainageCents: number; jobId?: string | null }): JournalDraftLine[] {
  const amount = Math.max(0, input.amountCents);
  const retainage = Math.min(amount, Math.max(0, input.retainageCents));
  const payable = amount - retainage;
  const lines: JournalDraftLine[] = [{ accountCode: "5000", debitCents: amount, creditCents: 0, jobId: input.jobId }];
  if (payable > 0) lines.push({ accountCode: "2000", debitCents: 0, creditCents: payable, jobId: input.jobId });
  if (retainage > 0) lines.push({ accountCode: "2100", debitCents: 0, creditCents: retainage, jobId: input.jobId });
  return lines;
}
