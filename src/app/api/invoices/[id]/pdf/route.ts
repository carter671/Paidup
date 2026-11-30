import { prisma } from "@/lib/db";
import { renderInvoicePdf } from "@/lib/pdf";
import { requireWorkspace } from "@/lib/tenant";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { workspace } = await requireWorkspace();
  const { id } = await context.params;
  const invoice = await prisma.invoice.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { lines: true, payments: true, client: true },
  });
  if (!invoice) return new Response("Not found", { status: 404 });
  const pdf = await renderInvoicePdf(workspace, invoice);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.number}.pdf"`,
    },
  });
}
