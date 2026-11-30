import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { invoiceSnapshot } from "@/lib/invoice-math";

export async function GET() {
  const { workspace } = await requireWorkspace();
  const invoices = await prisma.invoice.findMany({
    where: { workspaceId: workspace.id },
    include: { lines: true, payments: true, client: true },
  });
  const header = "number,client,status,total,balance,tax";
  const rows = invoices.map((invoice) => {
    const snap = invoiceSnapshot(invoice);
    return [invoice.number, invoice.client.name, snap.status, snap.totals.totalCents / 100, snap.balanceCents / 100, snap.totals.taxCents / 100].join(",");
  });
  return new Response([header, ...rows].join("\n"), {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${workspace.slug}-ar.csv"`,
    },
  });
}
