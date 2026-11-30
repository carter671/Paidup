import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { saveClient } from "@/server/actions";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  const { workspace } = await requireWorkspace();
  const clients = await prisma.client.findMany({ where: { workspaceId: workspace.id, archived: false }, orderBy: { name: "asc" }, include: { _count: { select: { invoices: true } } } });
  return (
    <div>
      <PageHeader title="Clients" lede="The people who owe you, and how long they usually take." />
      <form action={async (formData) => {
        "use server";
        await saveClient({
          name: String(formData.get("name") || ""),
          email: String(formData.get("email") || ""),
          phone: String(formData.get("phone") || ""),
          contactName: String(formData.get("contactName") || ""),
          address: "",
          paymentTermsDays: String(formData.get("terms") || "14"),
          notes: "",
        });
      }} className="mb-6 grid gap-3 rounded-[10px] border border-cream-200 bg-white p-4 md:grid-cols-5">
        <input name="name" placeholder="Business" className="h-11 rounded-[6px] border border-cream-300 px-3" required />
        <input name="email" type="email" placeholder="Email" className="h-11 rounded-[6px] border border-cream-300 px-3" required />
        <input name="contactName" placeholder="Contact" className="h-11 rounded-[6px] border border-cream-300 px-3" />
        <input name="terms" defaultValue="14" className="num h-11 rounded-[6px] border border-cream-300 px-3" />
        <button className="h-11 rounded-[10px] bg-green-600 text-white" type="submit">Add client</button>
      </form>
      <div className="overflow-hidden rounded-[10px] border border-cream-200 bg-white">
        <table className="w-full text-left text-[14px]">
          <tbody>
            {clients.map((client) => (
              <tr key={client.id} className="border-t border-cream-200">
                <td className="px-4 py-3 font-medium">{client.name}</td>
                <td className="px-4 py-3">{client.email}</td>
                <td className="num px-4 py-3">{client.paymentTermsDays} days</td>
                <td className="num px-4 py-3 text-right">{client._count.invoices}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
