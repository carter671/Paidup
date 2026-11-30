import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { summarizeAging, daysSalesOutstanding, AGING_BUCKETS } from "@/lib/aging";
import { cashForecast } from "@/lib/forecast";
import { money, formatDate } from "@/lib/format";
import { Card, PageHeader, StatusPill } from "@/components/ui";
import { runAgents } from "@/server/actions";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { workspace } = await requireWorkspace();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const salesStart = new Date(now.getTime() - 90 * 86400000);
  const [invoices, payments, activities, brief, accounts] = await Promise.all([
    prisma.invoice.findMany({
      where: { workspaceId: workspace.id, status: { not: "VOID" } },
      include: { lines: true, payments: true, client: true },
    }),
    prisma.payment.findMany({ where: { workspaceId: workspace.id, status: "SUCCEEDED", paidAt: { gte: monthStart } } }),
    prisma.activity.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.dailyBrief.findFirst({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" } }),
    prisma.bankAccount.findMany({ where: { workspaceId: workspace.id } }),
  ]);
  const snaps = invoices.map((invoice) => ({ invoice, snap: invoiceSnapshot(invoice, now) }));
  const open = snaps.filter((row) => row.snap.balanceCents > 0 && row.invoice.status !== "DRAFT");
  const outstanding = open.reduce((sum, row) => sum + row.snap.balanceCents, 0);
  const overdue = open.filter((row) => row.snap.daysPastDue > 0).reduce((sum, row) => sum + row.snap.balanceCents, 0);
  const collected = payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  const creditSales = snaps
    .filter((row) => row.invoice.issueDate >= salesStart && row.invoice.status !== "DRAFT")
    .reduce((sum, row) => sum + row.snap.totals.totalCents, 0);
  const dso = daysSalesOutstanding(outstanding, creditSales, 90);
  const aging = summarizeAging(open.map((row) => ({ balanceCents: row.snap.balanceCents, daysPastDue: row.snap.daysPastDue })));
  const maxAging = Math.max(1, ...Object.values(aging));
  const forecast = cashForecast(open.map((row) => ({ balanceCents: row.snap.balanceCents, dueDate: row.invoice.dueDate })), now);
  const maxForecast = Math.max(1, ...forecast.weeks.map((week) => week.cents));
  const cash = accounts.reduce((sum, account) => sum + (account.currentCents || 0), 0);
  const byClient = new Map<string, { name: string; days: number; count: number }>();
  for (const row of snaps.filter((item) => item.invoice.paidAt)) {
    const days = Math.max(0, Math.round((row.invoice.paidAt!.getTime() - row.invoice.issueDate.getTime()) / 86400000));
    const current = byClient.get(row.invoice.clientId) || { name: row.invoice.client.name, days: 0, count: 0 };
    current.days += days;
    current.count += 1;
    byClient.set(row.invoice.clientId, current);
  }
  const slow = [...byClient.values()].map((row) => ({ ...row, avg: Math.round(row.days / row.count) })).sort((a, b) => b.avg - a.avg).slice(0, 5);
  const briefText = (brief?.content as { text?: string } | null)?.text || "Run the morning brief to write today's note from the open invoices.";

  return (
    <div>
      <PageHeader
        eyebrow={workspace.demo ? "Demo workspace" : "Today"}
        title="Dashboard"
        lede="Cash in, what's late, and who to call."
        action={
          <form action={async () => { "use server"; await runAgents(); }}>
            <button className="h-11 rounded-[10px] border border-cream-300 bg-white px-4 text-[14px]" type="submit">Run agents</button>
          </form>
        }
      />
      <Card className="mb-6 p-6">
        <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Morning brief</p>
        <p className="mt-3 max-w-[720px] whitespace-pre-wrap text-[16px] leading-6">{briefText}</p>
      </Card>
      <div className="grid gap-4 md:grid-cols-4">
        {[
          ["Collected this month", money(collected)],
          ["Outstanding", money(outstanding)],
          ["Overdue", money(overdue)],
          ["Days to get paid", `${dso}`],
        ].map(([label, value]) => (
          <Card key={label} className="p-5">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="num mt-2 text-[32px] leading-[38px] font-semibold">{value}</p>
          </Card>
        ))}
      </div>
      {accounts.length > 0 ? (
        <p className="mt-4 text-[14px] text-secondary">Connected bank balances: <span className="num font-medium text-ink">{money(cash)}</span></p>
      ) : null}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-[18px] font-semibold">AR aging</h2>
          <ul className="mt-4 space-y-3">
            {AGING_BUCKETS.map((bucket) => (
              <li key={bucket}>
                <div className="mb-1 flex justify-between text-[13px]">
                  <span>{bucket} days</span>
                  <span className="num">{money(aging[bucket])}</span>
                </div>
                <div className="h-2 bg-cream-100">
                  <div className="h-2 bg-ink" style={{ width: `${(aging[bucket] / maxAging) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="text-[18px] font-semibold">30-day cash forecast</h2>
          <p className="mt-1 text-[13px] text-mute">Open balances by the week they're due. Overdue sits in week 1. {money(forecast.totalCents)} in view.</p>
          <div className="mt-6 flex h-32 items-end gap-3">
            {forecast.weeks.map((week) => (
              <div key={week.label} className="flex flex-1 flex-col items-center gap-2">
                <div className="w-full bg-green-600" style={{ height: `${Math.max(4, (week.cents / maxForecast) * 96)}px` }} />
                <span className="text-[12px] text-mute">{week.label.replace("Week ", "W")}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="text-[18px] font-semibold">Open invoices</h2>
            <Link href="/invoices" className="text-[14px] underline-offset-4 hover:underline">All invoices</Link>
          </div>
          <table className="w-full text-left text-[14px]">
            <tbody>
              {open.slice(0, 6).map((row) => (
                <tr key={row.invoice.id} className="border-t border-cream-200">
                  <td className="px-5 py-3">{row.invoice.client.name}</td>
                  <td className="mono px-3 py-3 text-[13px]">{row.invoice.number}</td>
                  <td className="num px-3 py-3 text-right">{money(row.snap.balanceCents)}</td>
                  <td className="px-5 py-3 text-right"><StatusPill status={row.snap.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[18px] font-semibold">Slowest payers</h2>
            <ul className="mt-3 space-y-2 text-[14px]">
              {slow.map((row) => (
                <li key={row.name} className="flex justify-between"><span>{row.name}</span><span className="num">{row.avg} days</span></li>
              ))}
              {slow.length === 0 ? <li className="text-mute">No paid invoices yet.</li> : null}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="text-[18px] font-semibold">Recent activity</h2>
            <ul className="mt-3 space-y-3 text-[14px]">
              {activities.map((item) => (
                <li key={item.id}>
                  <p>{item.message}</p>
                  <p className="text-[12px] text-mute">{formatDate(item.createdAt)}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
