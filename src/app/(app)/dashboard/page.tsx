import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { dashboardFigures, morningBrief } from "@/lib/dashboard";
import { AGING_BUCKETS } from "@/lib/aging";
import { daysSalesOutstanding } from "@/lib/aging";
import { cashForecast } from "@/lib/forecast";
import { money, formatDate, sentence } from "@/lib/format";
import { Card, PageHeader, StatusPill } from "@/components/ui";
import { sendRemindersNow } from "@/server/actions";
import { guaranteeSnapshot } from "@/lib/guarantee";

export const metadata = { title: "Dashboard" };

const agingColor: Record<string, string> = {
  "0-30": "bg-green-600",
  "31-60": "bg-[#D97706]",
  "61-90": "bg-[#B45309]",
  "90+": "bg-[#B91C1C]",
};

export default async function DashboardPage() {
  const { workspace, billing } = await requireWorkspace();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const salesStart = new Date(now.getTime() - 90 * 86400000);
  const [invoices, payments, activities, accounts, openEstimates, activeJobs, unreconciled, collectionDrafts, armedClients] = await Promise.all([
    prisma.invoice.findMany({
      where: { workspaceId: workspace.id, status: { not: "VOID" } },
      include: { lines: true, payments: true, client: true },
    }),
    prisma.payment.findMany({ where: { workspaceId: workspace.id, status: "SUCCEEDED", paidAt: { gte: monthStart } } }),
    prisma.activity.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.bankAccount.findMany({ where: { workspaceId: workspace.id } }),
    prisma.estimate.count({ where: { workspaceId: workspace.id, status: { in: ["SENT", "VIEWED"] } } }),
    prisma.job.count({ where: { workspaceId: workspace.id, status: "ACTIVE" } }),
    prisma.bankTransaction.count({ where: { workspaceId: workspace.id, reconciled: false } }),
    prisma.collectionTouch.count({ where: { workspaceId: workspace.id, status: "DRAFT" } }),
    prisma.client.count({ where: { workspaceId: workspace.id, collectionsArmed: true } }),
  ]);
  const snaps = invoices.map((invoice) => ({ invoice, snap: invoiceSnapshot(invoice, now) }));
  const figures = dashboardFigures(
    snaps.map(({ invoice, snap }) => ({
      id: invoice.id,
      number: invoice.number,
      clientId: invoice.clientId,
      clientName: invoice.client.name,
      status: snap.status,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      paidAt: invoice.paidAt,
      balanceCents: snap.balanceCents,
      daysPastDue: snap.daysPastDue,
    })),
  );
  const collected = payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  const creditSales = snaps
    .filter((row) => row.invoice.issueDate >= salesStart && row.invoice.status !== "DRAFT")
    .reduce((sum, row) => sum + row.snap.totals.totalCents, 0);
  const dso = daysSalesOutstanding(figures.outstandingCents, creditSales, 90);
  const maxAging = Math.max(1, ...Object.values(figures.aging));
  const forecast = cashForecast(
    figures.open.map((row) => ({ balanceCents: row.balanceCents, dueDate: row.dueDate })),
    now,
  );
  const bars = [forecast.overdue, ...forecast.weeks];
  const maxForecast = Math.max(1, ...bars.map((bar) => bar.cents));
  const cash = accounts.reduce((sum, account) => sum + (account.currentCents || 0), 0);
  const listed = figures.open.reduce((sum, row) => sum + row.balanceCents, 0);
  const launchedAt = billing?.launchedAt ?? workspace.createdAt;
  const paidSpans = snaps.filter((row) => row.invoice.paidAt).map((row) => ({ issuedOn: row.invoice.issueDate, paidOn: row.invoice.paidAt!, external: row.invoice.externalSource }));
  const guarantee = guaranteeSnapshot({
    launchedAt,
    today: now,
    imported: paidSpans.filter((row) => row.external && row.issuedOn < launchedAt).map(({ issuedOn, paidOn }) => ({ issuedOn, paidOn })),
    own: paidSpans.filter((row) => row.issuedOn >= launchedAt).map(({ issuedOn, paidOn }) => ({ issuedOn, paidOn })),
  });

  return (
    <div>
      <PageHeader
        eyebrow={workspace.demo ? "Demo workspace" : "Today"}
        title="Dashboard"
        lede="Cash in, what's late, and who to call."
        action={
          <form action={async () => { "use server"; await sendRemindersNow(); }}>
            <button className="h-11 rounded-[10px] border border-cream-300 bg-white px-4 text-[14px]" type="submit">Send reminders now</button>
          </form>
        }
      />
      <div className="mb-6 grid gap-4 md:grid-cols-5">
        {[
          ["Coming in this week", money(figures.open.filter((row) => row.daysPastDue <= 0 && row.dueDate.getTime() < now.getTime() + 7 * 86400000).reduce((sum, row) => sum + row.balanceCents, 0))],
          ["Overdue", money(figures.overdueCents)],
          ["Days to get paid", String(dso)],
          ["Collections", collectionDrafts > 0 ? `${collectionDrafts} to approve` : armedClients > 0 ? "Running" : "Not started"],
          ["Books", unreconciled === 0 ? "Reconciled" : `${unreconciled} unreconciled`],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="num mt-1 text-[22px] font-semibold">{value}</p>
          </Card>
        ))}
      </div>
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] uppercase tracking-[0.06em] text-mute">60-day guarantee</p>
            <p className="mt-1 text-[18px] font-semibold">{guarantee.met == null ? (guarantee.onPace == null ? "Collecting the baseline" : guarantee.onPace ? "On pace for 2×" : "Behind the 2× pace") : guarantee.met ? "Met. No credit due." : "Missed. 3 free months can be applied."}</p>
          </div>
          <p className="text-[14px] text-secondary">Day {guarantee.day} of 60</p>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <p className="text-[14px]">Baseline <span className="num font-semibold">{guarantee.baselineDays == null ? "—" : `${guarantee.baselineDays} days`}</span> <span className="text-mute">{guarantee.baselineSource === "import" ? "from imported history" : guarantee.baselineSource === "first30" ? "from the first 30 days" : ""}</span></p>
          <p className="text-[14px]">Days 31–60 <span className="num font-semibold">{guarantee.recentDays == null ? "—" : `${guarantee.recentDays} days`}</span></p>
          <p className="text-[14px]">2× target <span className="num font-semibold">{guarantee.targetDays == null ? "—" : `${guarantee.targetDays} days`}</span></p>
        </div>
      </Card>
      <Card className="mb-6 p-6">
        <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Morning brief</p>
        <p className="mt-3 max-w-[720px] whitespace-pre-wrap text-[16px] leading-6">{morningBrief(workspace.name, figures)}</p>
      </Card>
      <div className="grid gap-4 md:grid-cols-4">
        {[
          ["Collected this month", money(collected)],
          ["Outstanding", money(figures.outstandingCents)],
          ["Overdue", money(figures.overdueCents)],
          ["Days to get paid", `${dso}`],
        ].map(([label, value]) => (
          <Card key={label} className="p-5">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="num mt-2 text-[32px] leading-[38px] font-semibold">{value}</p>
          </Card>
        ))}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card className="p-5"><p className="text-[13px] text-mute">Estimates waiting</p><p className="num mt-1 text-[28px] font-semibold">{openEstimates}</p></Card>
        <Card className="p-5"><p className="text-[13px] text-mute">Active jobs</p><p className="num mt-1 text-[28px] font-semibold">{activeJobs}</p></Card>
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
                  <span className="num">{money(figures.aging[bucket])}</span>
                </div>
                <div className="h-2 bg-cream-100">
                  <div className={`h-2 ${agingColor[bucket]}`} style={{ width: `${(figures.aging[bucket] / maxAging) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="text-[18px] font-semibold">30-day cash forecast</h2>
          <p className="mt-1 text-[13px] text-mute">{money(forecast.totalCents)} expected, with what's already late called out on its own.</p>
          <div className="mt-6 flex h-40 items-end gap-3">
            {bars.map((bar) => (
              <div key={bar.label} className="flex flex-1 flex-col items-center gap-2">
                <span className="num text-[12px] text-secondary">{money(bar.cents)}</span>
                <div
                  className={`w-full ${bar.label === "Overdue" ? "bg-[#B91C1C]" : "bg-green-600"}`}
                  style={{ height: `${Math.max(bar.cents > 0 ? 8 : 2, (bar.cents / maxForecast) * 96)}px` }}
                />
                <span className="text-[12px] text-mute">{bar.label}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="text-[18px] font-semibold">Open invoices</h2>
            <p className="num text-[13px] text-mute">{figures.openCount} · {money(listed)}</p>
          </div>
          <table className="w-full text-left text-[14px]">
            <thead className="text-[12px] uppercase tracking-[0.06em] text-mute">
              <tr>
                <th className="px-5 py-2 font-medium">Client</th>
                <th className="px-3 py-2 font-medium">Invoice</th>
                <th className="px-3 py-2 text-right font-medium">Due</th>
                <th className="px-3 py-2 text-right font-medium">Days late</th>
                <th className="px-3 py-2 text-right font-medium">Balance</th>
                <th className="px-5 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {figures.open.map((row) => (
                <tr key={row.id} className="border-t border-cream-200">
                  <td className="px-5 py-3"><Link href={`/invoices/${row.id}`}>{row.clientName}</Link></td>
                  <td className="mono px-3 py-3 text-[13px] whitespace-nowrap">{row.number}</td>
                  <td className="num px-3 py-3 text-right whitespace-nowrap">{formatDate(row.dueDate)}</td>
                  <td className="num px-3 py-3 text-right">{row.daysPastDue > 0 ? row.daysPastDue : "—"}</td>
                  <td className="num px-3 py-3 text-right font-medium">{money(row.balanceCents)}</td>
                  <td className="px-5 py-3"><StatusPill status={row.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-cream-200 px-5 py-3 text-right">
            <Link href="/invoices" className="text-[14px] underline-offset-4 hover:underline">View all</Link>
          </div>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[18px] font-semibold">Slowest payers</h2>
            <ul className="mt-3 space-y-2 text-[14px]">
              {figures.slowest.map((row) => (
                <li key={row.name} className="flex justify-between gap-4"><span>{row.name}</span><span className="num">{row.days} days</span></li>
              ))}
              {figures.slowest.length === 0 ? <li className="text-mute">No one is late.</li> : null}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="text-[18px] font-semibold">Recent activity</h2>
            <ul className="mt-3 space-y-3 text-[14px]">
              {activities.map((item) => (
                <li key={item.id}>
                  <p>{sentence(item.message)}</p>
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
