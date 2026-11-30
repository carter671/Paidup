export type ForecastInvoice = {
  balanceCents: number;
  dueDate: Date;
};

export type ForecastWeek = { label: string; cents: number };

export function cashForecast(invoices: ForecastInvoice[], now: Date): { weeks: ForecastWeek[]; totalCents: number } {
  const weeks: ForecastWeek[] = [0, 1, 2, 3].map((index) => ({ label: `Week ${index + 1}`, cents: 0 }));
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (const invoice of invoices) {
    if (invoice.balanceCents <= 0) continue;
    const due = Date.UTC(invoice.dueDate.getUTCFullYear(), invoice.dueDate.getUTCMonth(), invoice.dueDate.getUTCDate());
    const dayOffset = Math.floor((due - start) / 86_400_000);
    const weekIndex = dayOffset < 0 ? 0 : Math.floor(dayOffset / 7);
    if (weekIndex > 3) continue;
    weeks[weekIndex].cents += invoice.balanceCents;
  }
  return { weeks, totalCents: weeks.reduce((sum, week) => sum + week.cents, 0) };
}
