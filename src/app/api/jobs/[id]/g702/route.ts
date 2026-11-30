import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money, formatDate } from "@/lib/format";
import { g702 } from "@/lib/wip";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { workspace } = await requireWorkspace();
  const { id } = await context.params;
  const job = await prisma.job.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { client: true, sovLines: { orderBy: { sort: "asc" } }, draws: { include: { lines: true }, orderBy: { number: "asc" } }, changeOrders: true },
  });
  if (!job) return new Response("Not found", { status: 404 });
  const original = job.sovLines.filter((line) => !line.code.startsWith("CO")).reduce((sum, line) => sum + line.scheduledCents, 0);
  const changes = job.changeOrders.filter((order) => order.status === "APPROVED").reduce((sum, order) => sum + order.amountCents, 0);
  const completed = job.sovLines.reduce((sum, line) => {
    const latest = [...job.draws].reverse().flatMap((draw) => draw.lines).find((item) => item.sovLineId === line.id);
    const percent = latest?.percentCompleteBps ?? 0;
    return sum + Math.round((line.scheduledCents * percent) / 10_000);
  }, 0);
  const retainage = Math.round((completed * job.retainageBps) / 10_000);
  const previous = job.draws.slice(0, -1).reduce((sum, draw) => {
    return sum + draw.lines.reduce((inner, line) => {
      const sov = job.sovLines.find((item) => item.id === line.sovLineId);
      if (!sov) return inner;
      const thisPeriod = Math.max(0, Math.round((sov.scheduledCents * line.percentCompleteBps) / 10_000) - line.previouslyBilledCents);
      return inner + thisPeriod - Math.round((thisPeriod * job.retainageBps) / 10_000);
    }, 0);
  }, 0);
  const sheet = g702({ originalCents: original, changeCents: changes, completedCents: completed, retainageCents: retainage, previousCertificatesCents: previous });
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.11, 0.1, 0.09);
  page.drawText("AIA G702 application for payment", { x: 48, y: 740, size: 16, font: bold, color: ink });
  page.drawText(`${workspace.name} · ${job.number} ${job.name}`, { x: 48, y: 716, size: 11, font, color: ink });
  page.drawText(`To: ${job.client.name}`, { x: 48, y: 700, size: 11, font, color: ink });
  const rows = [
    ["Original contract", money(original)],
    ["Change orders", money(changes)],
    ["Contract to date", money(sheet.contractToDateCents)],
    ["Total completed", money(sheet.completedCents)],
    ["Retainage", money(sheet.retainageCents)],
    ["Earned less retainage", money(sheet.earnedLessRetainageCents)],
    ["Less previous certificates", money(sheet.previousCertificatesCents)],
    ["Current payment due", money(sheet.currentDueCents)],
  ];
  rows.forEach(([label, value], index) => {
    const y = 660 - index * 22;
    page.drawText(label, { x: 48, y, size: 11, font, color: ink });
    page.drawText(value, { x: 360, y, size: 11, font: bold, color: ink });
  });
  page.drawText("G703 continuation", { x: 48, y: 450, size: 13, font: bold, color: ink });
  job.sovLines.forEach((line, index) => {
    const latest = [...job.draws].reverse().flatMap((draw) => draw.lines).find((item) => item.sovLineId === line.id);
    const text = `${line.code} ${line.description}  ${money(line.scheduledCents)}  ${((latest?.percentCompleteBps ?? 0) / 100).toFixed(0)}%`;
    page.drawText(text.slice(0, 90), { x: 48, y: 424 - index * 16, size: 10, font, color: ink });
  });
  page.drawText(`Period ${formatDate(new Date())}. Styled on AIA G702/G703. Not an AIA form.`, { x: 48, y: 48, size: 9, font, color: ink });
  const pdf = await doc.save();
  return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf" } });
}
