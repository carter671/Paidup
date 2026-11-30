import { prisma } from "@/lib/db";
import { renderInvoicePdf } from "@/lib/pdf";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const invoice = await prisma.invoice.findUnique({
    where: { publicToken: token },
    include: { lines: true, payments: true, client: true, workspace: true },
  });
  if (!invoice || invoice.status === "VOID") return new Response("Not found", { status: 404 });
  const pdf = await renderInvoicePdf(invoice.workspace, invoice);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.number}.pdf"`,
    },
  });
}
