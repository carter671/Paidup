import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { money, formatDate } from "@/lib/format";
import { invoiceSnapshot } from "@/lib/invoice-math";
import type { Client, Invoice, InvoiceLine, Payment, Workspace } from "@prisma/client";

export async function renderInvoicePdf(
  workspace: Workspace,
  invoice: Invoice & { lines: InvoiceLine[]; payments: Payment[]; client: Client },
) {
  const snap = invoiceSnapshot(invoice);
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.11, 0.1, 0.09);
  const mute = rgb(0.42, 0.39, 0.35);
  const green = rgb(0.086, 0.639, 0.29);
  let y = 740;
  page.drawText(workspace.name, { x: 48, y, size: 18, font: bold, color: ink });
  page.drawText("INVOICE", { x: 430, y, size: 18, font: bold, color: green });
  y -= 22;
  page.drawText(invoice.number, { x: 430, y, size: 12, font: font, color: ink });
  y -= 28;
  page.drawText(`Bill to`, { x: 48, y, size: 9, font: bold, color: mute });
  page.drawText(`Issued ${formatDate(invoice.issueDate)}`, { x: 360, y, size: 10, font: font, color: mute });
  y -= 14;
  page.drawText(invoice.client.name, { x: 48, y, size: 12, font: bold, color: ink });
  page.drawText(`Due ${formatDate(invoice.dueDate)}`, { x: 360, y, size: 10, font: font, color: mute });
  y -= 14;
  page.drawText(invoice.client.email, { x: 48, y, size: 10, font: font, color: mute });
  y -= 36;
  page.drawText("Description", { x: 48, y, size: 9, font: bold, color: mute });
  page.drawText("Amount", { x: 500, y, size: 9, font: bold, color: mute });
  y -= 8;
  page.drawLine({ start: { x: 48, y }, end: { x: 564, y }, thickness: 1, color: rgb(0.9, 0.88, 0.83) });
  for (const line of invoice.lines) {
    y -= 22;
    const qty = (line.quantityHundredths / 100).toFixed(2);
    page.drawText(`${line.description}  × ${qty}`, { x: 48, y, size: 11, font: font, color: ink });
    const amount = money(Math.round((line.quantityHundredths * line.unitAmountCents) / 100));
    page.drawText(amount, { x: 500, y, size: 11, font: font, color: ink });
  }
  y -= 36;
  const rows: [string, string][] = [
    ["Subtotal", money(snap.totals.subtotalCents)],
    ["Discount", money(snap.totals.discountCents)],
    ["Tax", money(snap.totals.taxCents)],
    ["Total", money(snap.totals.totalCents)],
    ["Paid", money(snap.paidCents)],
    ["Balance", money(snap.balanceCents)],
  ];
  for (const [label, value] of rows) {
    page.drawText(label, { x: 380, y, size: 11, font: label === "Balance" ? bold : font, color: ink });
    page.drawText(value, { x: 480, y, size: 11, font: label === "Balance" ? bold : font, color: ink });
    y -= 16;
  }
  if (invoice.notes) {
    y -= 20;
    page.drawText(invoice.notes.slice(0, 180), { x: 48, y, size: 10, font: font, color: mute });
  }
  return doc.save();
}
