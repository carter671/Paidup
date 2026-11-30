import { prisma } from "@/lib/db";
import { hasAddon } from "@/lib/features";
import { requireWorkspace } from "@/lib/tenant";
import { InvoiceForm } from "@/components/invoice-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "New invoice" };

export default async function NewInvoicePage() {
  const { workspace, billing } = await requireWorkspace();
  const clients = await prisma.client.findMany({ where: { workspaceId: workspace.id, archived: false }, orderBy: { name: "asc" } });
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + workspace.paymentTermsDays * 86400000).toISOString().slice(0, 10);
  const snap = billing ? { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty } : null;
  return (
    <div>
      <PageHeader title="New invoice" lede="One client, the lines, then send." />
      <InvoiceForm
        plans={hasAddon(snap, "payment_plans")}
        clients={clients}
        initial={{
          id: "",
          clientId: clients[0]?.id || "",
          issueDate: today,
          dueDate: due,
          taxRate: String((workspace.defaultTaxBps / 100).toFixed(2)),
          discountType: "NONE",
          discountValue: "0",
          notes: "",
          lines: [{ description: "", quantity: "1", unitAmount: "" }],
          installmentCount: "1",
          lateFeeRate: "0",
        }}
      />
    </div>
  );
}
