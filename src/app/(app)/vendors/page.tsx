import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { payBill, saveBill, saveVendor } from "@/server/field-actions";

export const metadata = { title: "Vendors" };

export default async function VendorsPage() {
  const { workspace } = await requireWorkspace();
  const [vendors, bills, jobs] = await Promise.all([
    prisma.vendor.findMany({ where: { workspaceId: workspace.id }, orderBy: { name: "asc" } }),
    prisma.vendorBill.findMany({ where: { workspaceId: workspace.id }, include: { vendor: true }, orderBy: { dueDate: "asc" } }),
    prisma.job.findMany({ where: { workspaceId: workspace.id }, select: { id: true, number: true, name: true } }),
  ]);
  return (
    <div>
      <PageHeader title="Vendors" lede="Bills you owe, and which subs need a 1099." />
      <form action={saveVendor} className="mb-4 grid gap-2 rounded-[10px] border border-cream-200 bg-white p-4 md:grid-cols-4">
        <input name="name" placeholder="Vendor" required className="h-11 rounded-[10px] border border-cream-300 px-3" />
        <input name="email" placeholder="Email" className="h-11 rounded-[10px] border border-cream-300 px-3" />
        <input name="last4" placeholder="Tax ID last 4" className="h-11 rounded-[10px] border border-cream-300 px-3" />
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="is1099" /> 1099</label>
        <button className="h-11 rounded-[10px] border border-cream-300" type="submit">Add vendor</button>
      </form>
      <form action={saveBill} className="mb-8 grid gap-2 rounded-[10px] border border-cream-200 bg-white p-4 md:grid-cols-4">
        <select name="vendorId" className="select-chevron h-11 appearance-none rounded-[10px] border border-cream-300 bg-white pr-8 pl-3" required>
          {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
        </select>
        <select name="jobId" className="select-chevron h-11 appearance-none rounded-[10px] border border-cream-300 bg-white pr-8 pl-3">
          <option value="">No job</option>
          {jobs.map((job) => <option key={job.id} value={job.id}>{job.number}</option>)}
        </select>
        <input name="amount" placeholder="Amount" required className="num h-11 rounded-[10px] border border-cream-300 px-3" />
        <input name="due" type="date" className="h-11 rounded-[10px] border border-cream-300 px-3" />
        <button className="h-11 rounded-[10px] bg-green-600 text-white" type="submit">Add bill</button>
      </form>
      <ul className="divide-y divide-cream-200 border-y border-cream-200 bg-white">
        {bills.map((bill) => (
          <li key={bill.id} className="flex justify-between px-4 py-3 text-[14px]">
            <span>{bill.vendor.name} · {bill.number} · due {formatDate(bill.dueDate)}{bill.vendor.is1099 ? " · 1099" : ""}</span>
            <span className="flex items-center gap-3">
              <span className="num">{money(bill.amountCents - bill.paidCents)}</span>
              {bill.status !== "PAID" ? (
                <form action={async () => { "use server"; await payBill(bill.id); }}>
                  <button className="h-9 rounded-[10px] border border-cream-300 px-3 text-[13px]" type="submit">Mark paid</button>
                </form>
              ) : <span className="text-mute">Paid</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
