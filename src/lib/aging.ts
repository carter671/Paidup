export type AgingBucket = "0-30" | "31-60" | "61-90" | "90+";

export const AGING_BUCKETS: AgingBucket[] = ["0-30", "31-60", "61-90", "90+"];

export function agingBucket(daysPastDue: number): AgingBucket {
  if (daysPastDue <= 30) return "0-30";
  if (daysPastDue <= 60) return "31-60";
  if (daysPastDue <= 90) return "61-90";
  return "90+";
}

export function summarizeAging(
  rows: { balanceCents: number; daysPastDue: number }[],
): Record<AgingBucket, number> {
  const totals: Record<AgingBucket, number> = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  for (const row of rows) {
    if (row.balanceCents <= 0) continue;
    totals[agingBucket(row.daysPastDue)] += row.balanceCents;
  }
  return totals;
}

export function daysSalesOutstanding(outstandingCents: number, creditSalesCents: number, periodDays: number): number {
  if (creditSalesCents <= 0 || periodDays <= 0) return 0;
  return Math.round((outstandingCents / creditSalesCents) * periodDays);
}
