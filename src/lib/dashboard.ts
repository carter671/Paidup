import { money } from "@/lib/format";
import { summarizeAging, type AgingBucket } from "@/lib/aging";

export type DashInvoice = {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  status: string;
  issueDate: Date;
  dueDate: Date;
  paidAt: Date | null;
  balanceCents: number;
  daysPastDue: number;
};

export type DashboardFigures = {
  open: DashInvoice[];
  openCount: number;
  pastDueCount: number;
  outstandingCents: number;
  overdueCents: number;
  aging: Record<AgingBucket, number>;
  slowest: { name: string; days: number }[];
};

export function isOpenInvoice(row: DashInvoice): boolean {
  return row.balanceCents > 0 && row.status !== "DRAFT" && row.status !== "VOID" && row.status !== "PAID";
}

export function dashboardFigures(rows: DashInvoice[]): DashboardFigures {
  const open = rows.filter(isOpenInvoice);
  const pastDue = open.filter((row) => row.daysPastDue > 0);
  const outstandingCents = open.reduce((sum, row) => sum + row.balanceCents, 0);
  const overdueCents = pastDue.reduce((sum, row) => sum + row.balanceCents, 0);
  const aging = summarizeAging(open.map((row) => ({ balanceCents: row.balanceCents, daysPastDue: row.daysPastDue })));
  const byClient = new Map<string, { name: string; late: number; paidDays: number; paidCount: number }>();
  for (const row of rows) {
    const current = byClient.get(row.clientId) ?? { name: row.clientName, late: 0, paidDays: 0, paidCount: 0 };
    if (isOpenInvoice(row) && row.daysPastDue > 0) current.late = Math.max(current.late, row.daysPastDue);
    if (row.status === "PAID" && row.paidAt) {
      current.paidDays += Math.max(0, Math.round((row.paidAt.getTime() - row.issueDate.getTime()) / 86_400_000));
      current.paidCount += 1;
    }
    byClient.set(row.clientId, current);
  }
  const slowest = [...byClient.values()]
    .map((row) => ({
      name: row.name,
      days: row.late > 0 ? row.late : row.paidCount ? Math.round(row.paidDays / row.paidCount) : 0,
    }))
    .filter((row) => row.days > 0)
    .sort((a, b) => b.days - a.days)
    .slice(0, 5);
  return {
    open,
    openCount: open.length,
    pastDueCount: pastDue.length,
    outstandingCents,
    overdueCents,
    aging,
    slowest,
  };
}

export function morningBrief(business: string, figures: DashboardFigures): string {
  const oldest = [...figures.open].filter((row) => row.daysPastDue > 0).sort((a, b) => b.daysPastDue - a.daysPastDue)[0];
  return [
    `${business}: ${figures.openCount} open ${figures.openCount === 1 ? "invoice" : "invoices"}, ${figures.pastDueCount} past due. Outstanding ${money(figures.outstandingCents)}.`,
    oldest
      ? `Call ${oldest.clientName} about ${oldest.number} (${oldest.daysPastDue} days, ${money(oldest.balanceCents)}).`
      : "Nothing is past due.",
    "Reminders go out 3, 7, and 14 days past due.",
  ].join("\n");
}
