import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money } from "@/lib/format";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { summarizeAging, AGING_BUCKETS } from "@/lib/aging";
import { jobMargin } from "@/lib/construction";
import { jobWip } from "@/lib/wip";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Reports" };

export default async function ReportsPage() {
  const { workspace } = await requireWorkspace();
  const [invoices, expenses, bills, jobs, payments] = await Promise.all([
    prisma.invoice.findMany({ where: { workspaceId: workspace.id, status: { not: "VOID" } }, include: { lines: true, payments: true, client: true } }),
    prisma.expense.findMany({ where: { workspaceId: workspace.id } }),
    prisma.vendorBill.findMany({ where: { workspaceId: workspace.id }, include: { vendor: true, job: true } }),
    prisma.job.findMany({ where: { workspaceId: workspace.id }, include: { sovLines: true, expenses: true, bills: true, changeOrders: true, client: true, draws: { include: { lines: true } }, invoices: { include: { lines: true, payments: true } } } }),
    prisma.payment.findMany({ where: { workspaceId: workspace.id, status: "SUCCEEDED" } }),
  ]);
  const snaps = invoices.map((invoice) => invoiceSnapshot(invoice));
  const tax = snaps.reduce((sum, snap) => sum + snap.totals.taxCents, 0);
  const collected = payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  const spent = expenses.reduce((sum, expense) => sum + expense.amountCents, 0) + bills.reduce((sum, bill) => sum + bill.paidCents, 0);
  const aging = summarizeAging(snaps.filter((snap) => snap.balanceCents > 0).map((snap) => ({ balanceCents: snap.balanceCents, daysPastDue: snap.daysPastDue })));
  const contractors = await prisma.vendor.findMany({ where: { workspaceId: workspace.id, is1099: true } });

  return (
    <div>
      <PageHeader title="Reports" lede="Profit, what's owed, tax, and which jobs made money." action={
        <a className="inline-flex h-11 items-center rounded-[10px] border border-cream-300 bg-white px-4 text-[14px]" href="/api/reports/export">Download CSV</a>
      } />
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["Collected", money(collected)],
          ["Cash out", money(spent)],
          ["Net cash", money(collected - spent)],
          ["Sales tax billed", money(tax)],
          ["Open AP", money(bills.filter((bill) => bill.status !== "PAID").reduce((sum, bill) => sum + (bill.amountCents - bill.paidCents), 0))],
          ["1099 vendors", String(contractors.length)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-[10px] border border-cream-200 bg-white p-4">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="num mt-1 text-[24px] font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <h2 className="mt-8 text-[18px] font-semibold">AR aging</h2>
      <ul className="mt-3 max-w-[480px] space-y-2 text-[14px]">
        {AGING_BUCKETS.map((bucket) => (
          <li key={bucket} className="flex justify-between"><span>{bucket}</span><span className="num">{money(aging[bucket])}</span></li>
        ))}
      </ul>
      <h2 className="mt-8 text-[18px] font-semibold">Job P&amp;L and WIP</h2>
      <table className="mt-3 w-full text-left text-[14px]">
        <thead className="text-[12px] uppercase tracking-[0.06em] text-mute"><tr><th className="py-2 text-left font-medium">Job</th><th className="py-2 text-right font-medium">Earned</th><th className="py-2 text-right font-medium">Overbilled</th><th className="py-2 text-right font-medium">Underbilled</th><th className="py-2 text-right font-medium">Margin</th></tr></thead>
        <tbody>
          {jobs.map((job) => {
            const contract = job.sovLines.reduce((sum, line) => sum + line.scheduledCents, 0);
            const actual = job.expenses.reduce((sum, expense) => sum + expense.amountCents, 0) + job.bills.reduce((sum, bill) => sum + bill.amountCents, 0);
            const margin = jobMargin(contract || job.budgetCents, actual);
            const wip = jobWip({
              lines: job.sovLines.map((line) => {
                const latest = [...job.draws].reverse().flatMap((draw) => draw.lines).find((item) => item.sovLineId === line.id);
                return { scheduledCents: line.scheduledCents, percentCompleteBps: latest?.percentCompleteBps ?? 0 };
              }),
              billedCents: job.invoices.reduce((sum, invoice) => sum + invoice.lines.reduce((inner, line) => inner + line.unitAmountCents, 0), 0),
              costCents: actual,
            });
            return (
              <tr key={job.id} className="border-t border-cream-200">
                <td className="py-2">{job.number} {job.name}</td>
                <td className="num py-2 text-right">{money(wip.earnedCents)}</td>
                <td className="num py-2 text-right">{money(wip.overBilledCents)}</td>
                <td className="num py-2 text-right">{money(wip.underBilledCents)}</td>
                <td className="num py-2 text-right">{money(margin.marginCents)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h2 className="mt-8 text-[18px] font-semibold">1099 contractors</h2>
      <ul className="mt-3 text-[14px]">
        {contractors.map((vendor) => <li key={vendor.id} className="flex justify-between border-b border-cream-200 py-2"><span>{vendor.name}</span><span className="num">{money(vendor.ytdPaidCents)}</span></li>)}
        {contractors.length === 0 ? <li className="text-mute">No 1099 vendors yet.</li> : null}
      </ul>
    </div>
  );
}
