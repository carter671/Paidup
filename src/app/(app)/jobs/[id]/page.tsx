import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money, formatDate } from "@/lib/format";
import { drawOnLine, jobMargin, rentalCharge } from "@/lib/construction";
import { PageHeader, StatusPill } from "@/components/ui";
import { createDraw, saveExpense } from "@/server/field-actions";

export default async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const { workspace } = await requireWorkspace();
  const { id } = await params;
  const job = await prisma.job.findFirst({
    where: { id, workspaceId: workspace.id },
    include: {
      client: true,
      sovLines: { orderBy: { sort: "asc" } },
      draws: { include: { lines: true }, orderBy: { number: "asc" } },
      changeOrders: { orderBy: { createdAt: "desc" } },
      expenses: { orderBy: { incurredOn: "desc" } },
      bills: true,
      waivers: true,
      invoices: true,
      rentals: true,
    },
  });
  if (!job) notFound();
  const approvedChanges = job.changeOrders.filter((order) => order.status === "APPROVED").reduce((sum, order) => sum + order.amountCents, 0);
  const contract = job.sovLines.reduce((sum, line) => sum + line.scheduledCents, 0);
  const actual = job.expenses.reduce((sum, row) => sum + row.amountCents, 0) + job.bills.reduce((sum, row) => sum + row.amountCents, 0);
  const margin = jobMargin(contract, actual);
  const retainageHeld = job.draws.reduce((sum, draw) => {
    return sum + draw.lines.reduce((inner, line) => {
      const sov = job.sovLines.find((item) => item.id === line.sovLineId);
      if (!sov) return inner;
      return inner + drawOnLine({
        scheduledCents: sov.scheduledCents,
        percentCompleteBps: line.percentCompleteBps,
        previouslyBilledCents: line.previouslyBilledCents,
        retainageBps: job.retainageBps,
      }).retainageCents;
    }, 0);
  }, 0);

  return (
    <div>
      <PageHeader eyebrow={job.number} title={job.name} lede={`${job.client.name} · ${job.jobType} · retainage ${(job.retainageBps / 100).toFixed(0)}%`} />
      <div className="mb-6 grid gap-4 md:grid-cols-4">
        {[
          ["Contract", money(contract)],
          ["Budget", money(job.budgetCents)],
          ["Actual", money(actual)],
          ["Margin", money(margin.marginCents)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-[10px] border border-cream-200 bg-white p-4">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="num mt-1 text-[24px] font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <p className="mb-6 text-[14px] text-secondary">Retainage held on draws so far: <span className="num font-medium text-ink">{money(retainageHeld)}</span>. Approved changes: <span className="num">{money(approvedChanges)}</span>. <Link href={`/api/jobs/${job.id}/g702`} className="underline-offset-4 hover:underline">G702/G703 PDF</Link></p>

      <h2 className="text-[18px] font-semibold">Schedule of values</h2>
      <form action={async (formData) => { "use server"; await createDraw(job.id, formData); }} className="mt-3 overflow-hidden rounded-[10px] border border-cream-200 bg-white">
        <table className="w-full text-left text-[14px]">
          <thead className="text-[12px] uppercase tracking-[0.06em] text-mute">
            <tr>
              <th className="px-4 py-3 font-medium">Item</th>
              <th className="px-4 py-3 text-right font-medium">Scheduled</th>
              <th className="px-4 py-3 text-right font-medium">% complete</th>
            </tr>
          </thead>
          <tbody>
            {job.sovLines.map((line) => {
              const latest = [...job.draws].reverse().flatMap((draw) => draw.lines).find((item) => item.sovLineId === line.id);
              const percent = latest ? latest.percentCompleteBps / 100 : 0;
              return (
              <tr key={line.id} className="border-t border-cream-200">
                <td className="px-4 py-3">{line.code} {line.description}</td>
                <td className="num px-4 py-3 text-right">{money(line.scheduledCents)}</td>
                <td className="px-4 py-3 text-right"><input name={`pct-${line.id}`} defaultValue={percent} className="num h-10 w-20 rounded-[10px] border border-cream-300 px-2 text-right" /></td>
              </tr>
              );
            })}
          </tbody>
        </table>
        <div className="border-t border-cream-200 px-4 py-3">
          <button className="h-11 rounded-[10px] bg-green-600 px-4 text-white" type="submit">Create progress invoice</button>
        </div>
      </form>

      <h2 className="mt-8 text-[18px] font-semibold">Change orders</h2>
      <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white">
        {job.changeOrders.map((order) => (
          <li key={order.id} className="flex items-center justify-between px-4 py-3 text-[14px]">
            <span>{order.number} · {order.title}</span>
            <span className="flex items-center gap-3"><span className="num">{money(order.amountCents)}</span><StatusPill status={order.status} /></span>
          </li>
        ))}
        {job.changeOrders.length === 0 ? <li className="px-4 py-3 text-[14px] text-mute">None yet.</li> : null}
      </ul>
      {job.changeOrders[0] ? <p className="mt-2 text-[13px]"><Link href={`/change/${job.changeOrders[0].publicToken}`} className="underline-offset-4 hover:underline">Customer page</Link></p> : null}

      <h2 className="mt-8 text-[18px] font-semibold">Lien waivers</h2>
      <ul className="mt-3 space-y-2 text-[14px]">
        {job.waivers.map((waiver) => (
          <li key={waiver.id}><Link href={`/waivers/${waiver.id}`} className="underline-offset-4 hover:underline">{waiver.kind.toLowerCase()} {waiver.scope.toLowerCase()} through {formatDate(waiver.throughDate)} · {money(waiver.amountCents)}</Link></li>
        ))}
      </ul>

      <h2 className="mt-8 text-[18px] font-semibold">Expenses</h2>
      <form action={saveExpense} className="mt-3 grid gap-2 rounded-[10px] border border-cream-200 bg-white p-4 md:grid-cols-5">
        <input type="hidden" name="jobId" value={job.id} />
        <input name="vendor" placeholder="Vendor" className="h-11 rounded-[10px] border border-cream-300 px-3" required />
        <input name="amount" placeholder="Amount" className="num h-11 rounded-[10px] border border-cream-300 px-3" required />
        <input name="category" defaultValue="5000" className="h-11 rounded-[10px] border border-cream-300 px-3" />
        <input name="date" type="date" className="h-11 rounded-[10px] border border-cream-300 px-3" />
        <input name="receipt" type="file" accept="image/*,.pdf" className="text-[13px]" />
        <button className="h-11 rounded-[10px] border border-cream-300 px-4 md:col-span-2" type="submit">Add expense</button>
      </form>
      <ul className="mt-3 divide-y divide-cream-200">
        {job.expenses.map((expense) => (
          <li key={expense.id} className="flex justify-between py-2 text-[14px]">
            <span>{expense.vendorName}{expense.receiptPath ? " · receipt on file" : ""}</span>
            <span className="num">{money(expense.amountCents)}</span>
          </li>
        ))}
      </ul>
      {job.rentals.length > 0 ? (
        <>
          <h2 className="mt-8 text-[18px] font-semibold">Rentals</h2>
          <ul className="mt-3 text-[14px]">
            {job.rentals.map((rental) => {
              const pickup = rental.pickupOn ?? new Date();
              const charge = rentalCharge({
                flatCents: rental.flatCents,
                includedDays: rental.includedDays,
                includedTonsHundredths: rental.includedTonsHundredths,
                extraDayCents: rental.extraDayCents,
                overagePerTonCents: rental.overagePerTonCents,
                deliveryCents: rental.deliveryCents,
                otherFeesCents: 0,
                dropOn: rental.dropOn,
                pickupOn: pickup,
                tonsHundredths: rental.tonsHundredths,
              });
              return (
                <li key={rental.id} className="border-b border-cream-200 py-3">
                  <p>{rental.containerYards}-yard · dropped {formatDate(rental.dropOn)}{rental.pickupOn ? ` · picked up ${formatDate(rental.pickupOn)}` : " · still out"}</p>
                  <p className="num mt-1 text-secondary">{charge.extraDays} extra days · {charge.overageTons.toFixed(2)} tons over · {money(charge.totalCents)}</p>
                  {rental.invoiceId ? <Link href={`/invoices/${rental.invoiceId}`} className="mt-1 inline-block underline-offset-4 hover:underline">Weight ticket invoice</Link> : <p className="mt-1 text-mute">Bills automatically once the container is picked up.</p>}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}
