import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { importBooks } from "@/server/books-actions";

export const metadata = { title: "Migration" };

export default async function MigratePage() {
  const { workspace } = await requireWorkspace();
  const logs = await prisma.syncLog.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 8 });
  const [clients, items, accounts, invoices] = await Promise.all([
    prisma.client.count({ where: { workspaceId: workspace.id } }),
    prisma.catalogItem.count({ where: { workspaceId: workspace.id } }),
    prisma.ledgerAccount.count({ where: { workspaceId: workspace.id } }),
    prisma.invoice.count({ where: { workspaceId: workspace.id, externalSource: { not: null } } }),
  ]);
  return (
    <div>
      <PageHeader title="Move the books in" lede={workspace.booksMode === "alongside" ? "Alongside QuickBooks. Payments push back when the connection is live." : "PaidUp is the ledger. Import once, then keep working here."} />
      <div className="mb-6 grid gap-4 md:grid-cols-4">
        {[["Customers", clients], ["Items", items], ["Accounts", accounts], ["Imported invoices", invoices]].map(([label, value]) => (
          <div key={String(label)} className="rounded-[10px] border border-cream-200 bg-white p-4">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="num mt-1 text-[28px] font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <form action={async () => { "use server"; await importBooks("quickbooks"); }}><button className="h-11 rounded-[10px] bg-green-600 px-4 text-white" type="submit">Import from QuickBooks</button></form>
        <form action={async () => { "use server"; await importBooks("xero"); }}><button className="h-11 rounded-[10px] border border-cream-300 px-4" type="submit">Import from Xero</button></form>
      </div>
      <p className="mt-4 max-w-[640px] text-[14px] text-secondary">A live QuickBooks connection pulls customers, items, open invoices, and the chart. Without one, a labeled sample file runs the same import so you can see the result. It is not your data.</p>
      <ul className="mt-6 divide-y divide-cream-200 border-y border-cream-200 bg-white text-[14px]">
        {logs.map((log) => <li key={log.id} className="px-4 py-3">{log.message}</li>)}
        {logs.length === 0 ? <li className="px-4 py-3 text-mute">No import yet.</li> : null}
      </ul>
    </div>
  );
}
