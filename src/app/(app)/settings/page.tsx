import Link from "next/link";
import { requireWorkspace } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { updateWorkspace } from "@/server/actions";

export const metadata = { title: "Settings" };

const links = [
  ["/settings/business", "Business type", "Price book, terms, and categories"],
  ["/migrate", "Import QuickBooks or Xero", "Customers, items, open invoices, and balances"],
  ["/books", "Books", "Journal, bank rec, and period lock"],
  ["/settings/account", "Account", "Name, email, password"],
  ["/settings/team", "Team", "Invites and roles"],
  ["/settings/reminders", "Reminders", "The overdue sequence"],
  ["/settings/payments", "Payouts", "Where client payments land"],
  ["/billing", "Billing", "Plan, launch fee, and the guarantee flag"],
  ["/checkout", "Start launch", "Monthly or annual checkout"],
  ["/integrations", "Integrations", "Bank, books, API"],
  ...(process.env.DEMO_MODE === "true" ? [["/settings/debug", "Setup", "Which connections are configured"] as [string, string, string]] : []),
];

export default async function SettingsPage() {
  const { workspace } = await requireWorkspace();
  return (
    <div>
      <PageHeader title="Settings" lede={workspace.name} />
      <ul className="mb-8 grid gap-3 md:grid-cols-2">
        {links.map(([href, title, detail]) => (
          <li key={href}><Link href={href} className="block rounded-[10px] border border-cream-200 bg-white p-4"><span className="font-medium">{title}</span><span className="mt-1 block text-[14px] text-secondary">{detail}</span></Link></li>
        ))}
      </ul>
      <form action={async (formData) => {
        "use server";
        await updateWorkspace({
          name: String(formData.get("name") || ""),
          email: String(formData.get("email") || ""),
          phone: String(formData.get("phone") || ""),
          address: String(formData.get("address") || ""),
          trade: String(formData.get("trade") || "contractor"),
          taxRate: String(formData.get("tax") || "0"),
          terms: String(formData.get("terms") || "14"),
        });
      }} className="grid max-w-[640px] gap-3">
        <input name="name" defaultValue={workspace.name} className="h-11 rounded-[6px] border border-cream-300 px-3" />
        <input name="email" defaultValue={workspace.email} className="h-11 rounded-[6px] border border-cream-300 px-3" />
        <input name="phone" defaultValue={workspace.phone || ""} placeholder="Phone" className="h-11 rounded-[6px] border border-cream-300 px-3" />
        <input name="address" defaultValue={workspace.address || ""} placeholder="Address" className="h-11 rounded-[6px] border border-cream-300 px-3" />
        <select name="trade" defaultValue={workspace.trade} className="select-chevron h-11 appearance-none rounded-[10px] border border-cream-300 bg-white pr-10 pl-3">
          <option value="contractor">Contractor</option>
          <option value="agency">Agency</option>
          <option value="bookkeeper">Bookkeeper</option>
        </select>
        <input name="tax" defaultValue={(workspace.defaultTaxBps / 100).toFixed(2)} className="num h-11 rounded-[6px] border border-cream-300 px-3" />
        <input name="terms" defaultValue={workspace.paymentTermsDays} className="num h-11 rounded-[6px] border border-cream-300 px-3" />
        <button className="h-11 w-fit rounded-[10px] bg-green-600 px-5 text-white" type="submit">Save workspace</button>
      </form>
    </div>
  );
}
