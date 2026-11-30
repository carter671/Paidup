import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { formatDate, money } from "@/lib/format";
import { PageHeader, StatusPill } from "@/components/ui";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { workspace } = await requireWorkspace();
  const params = await searchParams;
  const invoices = await prisma.invoice.findMany({
    where: { workspaceId: workspace.id },
    include: { lines: true, payments: true, client: true },
    orderBy: { createdAt: "desc" },
  });
  const rows = invoices.map((invoice) => ({ invoice, snap: invoiceSnapshot(invoice) }));
  const filtered = params.status ? rows.filter((row) => row.snap.status === params.status) : rows;
  const filters = ["DRAFT", "SENT", "VIEWED", "OVERDUE", "PARTIAL", "PAID"];
  return (
    <div>
      <PageHeader title="Invoices" lede="Draft, send, and collect without leaving the job file." action={<Link href="/invoices/new" className="inline-flex h-11 items-center rounded-[10px] bg-green-600 px-5 text-white">New invoice</Link>} />
      <div className="mb-4 flex flex-wrap gap-2 text-[14px]">
        <Link href="/invoices" className="rounded-full border border-cream-300 px-3 py-1">All</Link>
        {filters.map((status) => (
          <Link key={status} href={`/invoices?status=${status}`} className="rounded-full border border-cream-300 px-3 py-1">{status.slice(0, 1) + status.slice(1).toLowerCase()}</Link>
        ))}
      </div>
      <div className="overflow-hidden rounded-[10px] border border-cream-200 bg-white">
        <table className="w-full text-left text-[14px]">
          <thead className="text-[12px] uppercase tracking-[0.06em] text-mute">
            <tr>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 text-right font-medium">Balance</th>
              <th className="px-4 py-3 font-medium">Due</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.invoice.id} className="border-t border-cream-200">
                <td className="px-4 py-3"><Link href={`/invoices/${row.invoice.id}`}>{row.invoice.client.name}</Link></td>
                <td className="mono px-4 py-3">{row.invoice.number}</td>
                <td className="num px-4 py-3 text-right">{money(row.snap.balanceCents)}</td>
                <td className="num px-4 py-3">{formatDate(row.invoice.dueDate)}</td>
                <td className="px-4 py-3"><StatusPill status={row.snap.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
