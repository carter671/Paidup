import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money, formatDate } from "@/lib/format";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { workspace } = await requireWorkspace();
  const { id } = await context.params;
  const waiver = await prisma.lienWaiver.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { job: { include: { client: true } } },
  });
  if (!waiver) return new Response("Not found", { status: 404 });
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const title = `${waiver.kind === "CONDITIONAL" ? "Conditional" : "Unconditional"} ${waiver.scope === "PROGRESS" ? "progress" : "final"} waiver`;
  page.drawText(workspace.name, { x: 48, y: 740, size: 12, font, color: rgb(0.11, 0.1, 0.09) });
  page.drawText(title, { x: 48, y: 700, size: 18, font: bold, color: rgb(0.11, 0.1, 0.09) });
  const lines = [
    `Claimant: ${waiver.claimant}`,
    `Job: ${waiver.job.number} ${waiver.job.name}`,
    `Customer: ${waiver.job.client.name}`,
    `Through: ${formatDate(waiver.throughDate)}`,
    `Amount: ${money(waiver.amountCents)}`,
    waiver.kind === "CONDITIONAL"
      ? "This waiver is effective only when the amount above is paid."
      : "The claimant has been paid and waives lien rights through the date above.",
  ];
  lines.forEach((line, index) => {
    page.drawText(line, { x: 48, y: 650 - index * 28, size: 12, font, color: rgb(0.11, 0.1, 0.09) });
  });
  const pdf = await doc.save();
  return new Response(Buffer.from(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="waiver-${waiver.id}.pdf"` },
  });
}
