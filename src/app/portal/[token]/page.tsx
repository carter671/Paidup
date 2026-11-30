import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { Logo } from "@/components/logo";
import { StatusPill } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const client = await prisma.client.findUnique({
    where: { portalToken: token },
    include: {
      workspace: true,
      invoices: { include: { lines: true, payments: true }, orderBy: { issueDate: "desc" } },
      estimates: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!client) notFound();
  const orders = await prisma.changeOrder.findMany({
    where: { workspaceId: client.workspaceId, job: { clientId: client.id } },
    orderBy: { createdAt: "desc" },
  });
  return (
    <main className="min-h-screen bg-cream-50">
      <div className="mx-auto max-w-[800px] px-6 py-12">
        <Logo height={32} />
        <p className="mt-8 text-[14px] text-secondary">{client.workspace.name}</p>
        <h1 className="mt-1 text-[32px] font-bold">{client.name}</h1>
        <p className="mt-2 text-secondary">Invoices, estimates, and change orders in one place.</p>
        <h2 className="mt-10 text-[18px] font-semibold">Invoices</h2>
        <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white">
          {client.invoices.map((invoice) => {
            const snap = invoiceSnapshot(invoice);
            return (
              <li key={invoice.id} className="flex items-center justify-between px-4 py-3 text-[14px]">
                <span className="mono">{invoice.number}</span>
                <span className="num">{money(snap.balanceCents)}</span>
                <StatusPill status={snap.status} audience="client" />
                {snap.balanceCents > 0 ? <Link href={`/pay/${invoice.publicToken}`} className="underline-offset-4 hover:underline">Pay</Link> : <span className="text-mute">Paid</span>}
              </li>
            );
          })}
        </ul>
        <h2 className="mt-8 text-[18px] font-semibold">Estimates</h2>
        <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white">
          {client.estimates.map((estimate) => (
            <li key={estimate.id} className="flex items-center justify-between px-4 py-3 text-[14px]">
              <span>{estimate.number}</span>
              <StatusPill status={estimate.status} />
              <Link href={`/estimate/${estimate.publicToken}`}>Review</Link>
            </li>
          ))}
        </ul>
        <h2 className="mt-8 text-[18px] font-semibold">Change orders</h2>
        <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white">
          {orders.map((order) => (
            <li key={order.id} className="flex items-center justify-between px-4 py-3 text-[14px]">
              <span>{order.number} · {order.title}</span>
              <span className="num">{money(order.amountCents)}</span>
              <Link href={`/change/${order.publicToken}`}>Review</Link>
            </li>
          ))}
          {orders.length === 0 ? <li className="px-4 py-3 text-[14px] text-mute">None waiting.</li> : null}
        </ul>
        <p className="mt-6 text-[13px] text-mute">Questions: {client.workspace.email}</p>
      </div>
    </main>
  );
}
