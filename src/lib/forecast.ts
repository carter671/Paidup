export type ForecastInvoice = {
  balanceCents: number;
  dueDate: Date;
};

export type ForecastWeek = { label: string; cents: number };

export function cashForecast(invoices: ForecastInvoice[], now: Date): { overdue: ForecastWeek; weeks: ForecastWeek[]; totalCents: number } {
  const overdue: ForecastWeek = { label: "Overdue", cents: 0 };
  const weeks: ForecastWeek[] = [0, 1, 2, 3].map((index) => ({ label: `W${index + 1}`, cents: 0 }));
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (const invoice of invoices) {
    if (invoice.balanceCents <= 0) continue;
    const due = Date.UTC(invoice.dueDate.getUTCFullYear(), invoice.dueDate.getUTCMonth(), invoice.dueDate.getUTCDate());
    const dayOffset = Math.floor((due - start) / 86_400_000);
    if (dayOffset < 0) {
      overdue.cents += invoice.balanceCents;
      continue;
    }
    const weekIndex = Math.floor(dayOffset / 7);
    if (weekIndex > 3) continue;
    weeks[weekIndex].cents += invoice.balanceCents;
  }
  const totalCents = overdue.cents + weeks.reduce((sum, week) => sum + week.cents, 0);
  return { overdue, weeks, totalCents };
}
