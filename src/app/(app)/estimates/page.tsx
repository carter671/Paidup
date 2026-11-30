import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money } from "@/lib/format";
import { PageHeader, StatusPill } from "@/components/ui";
import { createEstimate } from "@/server/field-actions";
import { invoiceTotals } from "@/lib/money";

export const metadata = { title: "Estimates" };

export default async function EstimatesPage() {
  const { workspace } = await requireWorkspace();
  const [estimates, clients, catalog] = await Promise.all([
    prisma.estimate.findMany({ where: { workspaceId: workspace.id }, include: { client: true, lines: true }, orderBy: { createdAt: "desc" } }),
    prisma.client.findMany({ where: { workspaceId: workspace.id, archived: false }, orderBy: { name: "asc" } }),
    prisma.catalogItem.findMany({ where: { workspaceId: workspace.id, active: true }, take: 8 }),
  ]);
  return (
    <div>
      <PageHeader title="Estimates" lede="Send a quote. When they sign, it becomes a job and, if you take a deposit, an invoice." />
      <form action={createEstimate} className="mb-8 grid gap-3 rounded-[10px] border border-cream-200 bg-white p-4 md:grid-cols-4">
        <select name="clientId" className="select-chevron h-11 appearance-none rounded-[10px] border border-cream-300 bg-white pr-10 pl-3" required>
          {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
        </select>
        <input name="description" placeholder="Scope" defaultValue={catalog[0]?.name} className="h-11 rounded-[10px] border border-cream-300 px-3" required />
        <input name="rate" placeholder="Rate" className="num h-11 rounded-[10px] border border-cream-300 px-3" required />
        <input name="unit" defaultValue={catalog[0]?.unit || "each"} className="h-11 rounded-[10px] border border-cream-300 px-3" />
        <input name="quantity" defaultValue="1" className="num h-11 rounded-[10px] border border-cream-300 px-3" />
        <button className="h-11 rounded-[10px] bg-green-600 px-4 text-white md:col-span-2" type="submit">Send estimate</button>
      </form>
      <div className="overflow-hidden rounded-[10px] border border-cream-200 bg-white">
        <table className="w-full text-left text-[14px]">
          <tbody>
            {estimates.map((estimate) => {
              const total = invoiceTotals({
                lines: estimate.lines.map((line) => ({ quantityHundredths: line.quantityHundredths, unitAmountCents: line.unitAmountCents })),
                taxRateBps: estimate.taxRateBps,
                discountType: "NONE",
                discountValue: 0,
              }).totalCents;
              return (
                <tr key={estimate.id} className="border-t border-cream-200">
                  <td className="px-4 py-3"><Link href={`/estimates/${estimate.id}`}>{estimate.number}</Link></td>
                  <td className="px-4 py-3">{estimate.client.name}</td>
                  <td className="num px-4 py-3 text-right">{money(total)}</td>
                  <td className="px-4 py-3 text-right"><StatusPill status={estimate.status} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
