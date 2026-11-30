export type PaidSpan = { issuedOn: Date; paidOn: Date };

export function averageDaysToPaid(rows: PaidSpan[]): number | null {
  if (rows.length === 0) return null;
  const total = rows.reduce((sum, row) => {
    const days = Math.max(0, (row.paidOn.getTime() - row.issuedOn.getTime()) / 86_400_000);
    return sum + days;
  }, 0);
  return Math.round(total / rows.length);
}

export type GuaranteeView = {
  day: number;
  phase: "baseline" | "compare" | "done";
  baselineDays: number | null;
  baselineSource: "import" | "first30" | null;
  recentDays: number | null;
  targetDays: number | null;
  /** True only after day 60, when both averages exist and the recent average is at most half the baseline. */
  met: boolean | null;
  onPace: boolean | null;
};

function inWindow(issued: Date, start: Date, fromDay: number, toDay: number): boolean {
  const day = (issued.getTime() - start.getTime()) / 86_400_000;
  return day >= fromDay && day < toDay;
}

/**
 * Baseline is imported history when any paid invoices predate the launch.
 * Otherwise it is invoices issued in days 0–30.
 * The comparison is invoices issued in days 31–60.
 * "2× faster" means the comparison average is at most half the baseline.
 */
export function guaranteeSnapshot(input: {
  launchedAt: Date;
  today: Date;
  imported: PaidSpan[];
  own: PaidSpan[];
}): GuaranteeView {
  const day = Math.max(0, Math.floor((input.today.getTime() - input.launchedAt.getTime()) / 86_400_000));
  const phase = day < 31 ? "baseline" : day < 61 ? "compare" : "done";
  const importedAverage = averageDaysToPaid(input.imported);
  const first30 = averageDaysToPaid(input.own.filter((row) => inWindow(row.issuedOn, input.launchedAt, 0, 31)));
  const baselineDays = importedAverage ?? first30;
  const baselineSource = importedAverage != null ? "import" : first30 != null ? "first30" : null;
  const recentDays = averageDaysToPaid(input.own.filter((row) => inWindow(row.issuedOn, input.launchedAt, 31, 61)));
  const targetDays = baselineDays == null ? null : Math.round(baselineDays / 2);
  const comparable = baselineDays != null && recentDays != null && targetDays != null;
  const met = phase === "done" && comparable ? recentDays <= targetDays : null;
  const onPace = comparable ? recentDays <= targetDays : null;
  return { day, phase, baselineDays, baselineSource, recentDays, targetDays, met, onPace };
}
