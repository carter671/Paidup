import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { appUrl } from "@/lib/email";
import { formatDate, money } from "@/lib/format";
import { PageHeader, StatusPill } from "@/components/ui";
import { markPaid, sendInvoice } from "@/server/actions";
import { sendPayText } from "@/server/books-actions";
import { preferAch } from "@/lib/collections";

export default async function InvoiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { workspace } = await requireWorkspace();
  const { id } = await params;
  const invoice = await prisma.invoice.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { lines: true, payments: true, client: true, reminders: { orderBy: { createdAt: "desc" } } },
  });
  if (!invoice) notFound();
  const snap = invoiceSnapshot(invoice);
  const link = `${appUrl()}/pay/${invoice.publicToken}`;
  return (
    <div>
      <PageHeader
        eyebrow={invoice.number}
        title={invoice.client.name}
        lede={`Issued ${formatDate(invoice.issueDate)} · Due ${formatDate(invoice.dueDate)}`}
        action={<div className="flex items-center gap-3"><form action={async () => { "use server"; await sendPayText(invoice.id); }}><button className="h-11 rounded-[10px] border border-cream-300 bg-white px-4 text-[14px]" type="submit">Text a pay link</button></form><StatusPill status={snap.status} /></div>}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="rounded-[10px] border border-cream-200 bg-white">
          <table className="w-full text-[14px]">
            <tbody>
              {invoice.lines.map((line) => (
                <tr key={line.id} className="border-b border-cream-200">
                  <td className="px-4 py-3">{line.description}</td>
                  <td className="num px-4 py-3 text-right">{(line.quantityHundredths / 100).toFixed(2)} × {money(line.unitAmountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="space-y-2 px-4 py-4 text-[14px]">
            <div className="flex justify-between"><dt>Total</dt><dd className="num font-semibold">{money(snap.totals.totalCents)}</dd></div>
            <div className="flex justify-between"><dt>Paid</dt><dd className="num">{money(snap.paidCents)}</dd></div>
            <div className="flex justify-between"><dt>Balance</dt><dd className="num font-semibold">{money(snap.balanceCents)}</dd></div>
          </dl>
        </div>
        <aside className="space-y-3">
          <form action={async () => { "use server"; await sendInvoice(id); }}>
            <button className="h-11 w-full rounded-[10px] bg-green-600 text-white" type="submit">Send</button>
          </form>
          <a className="flex h-11 items-center justify-center rounded-[10px] border border-cream-300 bg-white" href={`/api/invoices/${id}/pdf`}>PDF</a>
          <a className="flex h-11 items-center justify-center rounded-[10px] border border-cream-300 bg-white" href={link}>Pay page</a>
          {snap.balanceCents > 0 ? (
            <form action={async () => { "use server"; await markPaid(id, "Check"); }}>
              <button className="h-11 w-full rounded-[10px] border border-cream-300 bg-white" type="submit">Mark paid</button>
            </form>
          ) : null}
          <p className="break-all text-[12px] text-mute">{link}</p>
          {preferAch(snap.balanceCents) ? <p className="mt-2 text-[13px] text-secondary">This invoice defaults to bank transfer.</p> : null}
        </aside>
      </div>
      <h2 className="mt-10 text-[18px] font-semibold">Payments</h2>
      <ul className="mt-3 space-y-2 text-[14px]">
        {invoice.payments.map((payment) => (
          <li key={payment.id} className="flex justify-between border-b border-cream-200 py-2">
            <span>{payment.method.toLowerCase()} · {payment.receiptNumber} · {payment.status.toLowerCase()}</span>
            <span className="num">{money(payment.amountCents)}</span>
          </li>
        ))}
        {invoice.payments.length === 0 ? <li className="text-mute">No payments yet.</li> : null}
      </ul>
      <h2 className="mt-8 text-[18px] font-semibold">Reminders</h2>
      <ul className="mt-3 space-y-3 text-[14px]">
        {invoice.reminders.map((touch) => (
          <li key={touch.id}><p className="font-medium">Day {touch.day} · {touch.status}</p><p className="text-secondary">{touch.subject}</p></li>
        ))}
      </ul>
    </div>
  );
}
