import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { prisma } from "@/lib/db";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { formatDate, money } from "@/lib/format";
import { Logo } from "@/components/logo";
import { StatusPill } from "@/components/ui";
import { PayForm } from "@/components/pay-form";
import { publishableKey } from "@/lib/stripe";
import { hasAddon } from "@/lib/features";
import { nextInstallmentCents } from "@/lib/money";
import { recordPayment } from "@/lib/payments";
import { getStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ payment_intent?: string; redirect_status?: string }> }) {
  const { token } = await params;
  const query = await searchParams;
  const invoice = await prisma.invoice.findUnique({
    where: { publicToken: token },
    include: { lines: true, payments: true, client: true, workspace: { include: { billing: true } } },
  });
  if (!invoice || invoice.status === "VOID") notFound();
  if (query.redirect_status === "succeeded" && query.payment_intent) {
    try {
      const intent = await getStripe().paymentIntents.retrieve(query.payment_intent);
      if (intent.status === "succeeded" && intent.metadata.invoiceId === invoice.id) {
        const ach = intent.payment_method_types.includes("us_bank_account") && !intent.payment_method_types.includes("card");
        await recordPayment({
          invoiceId: invoice.id,
          amountCents: intent.amount_received || intent.amount,
          method: ach ? "ACH" : "CARD",
          stripePaymentIntentId: intent.id,
        });
      }
    } catch {
      // Webhook may have recorded it already, or Stripe isn't configured.
    }
  }
  if (invoice.status === "SENT") {
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "VIEWED", viewedAt: new Date() } });
    invoice.status = "VIEWED";
    invoice.viewedAt = new Date();
  }
  const fresh = await prisma.invoice.findUnique({
    where: { id: invoice.id },
    include: { lines: true, payments: true, client: true, workspace: { include: { billing: true } } },
  });
  if (!fresh) notFound();
  const snap = invoiceSnapshot(fresh);
  const billing = fresh.workspace.billing;
  const snapBill = billing ? { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty } : null;
  const whiteLabel = hasAddon(snapBill, "white_label");
  const suggested = nextInstallmentCents(snap.totals.totalCents, snap.paidCents, fresh.installmentCount);
  return (
    <main className="min-h-screen bg-cream-50">
      <div className="mx-auto max-w-[720px] px-6 py-12">
        <div className="flex items-center justify-between">
          {whiteLabel ? <p className="text-[20px] font-bold">{fresh.workspace.name}</p> : <Logo height={32} />}
          <StatusPill status={snap.status} audience="client" />
        </div>
        <p className="mt-10 text-[14px] text-secondary">{fresh.workspace.name}</p>
        <h1 className="mt-1 text-[32px] font-bold">{fresh.client.name}</h1>
        <p className="mono mt-2 text-[14px]">{fresh.number}</p>
        <p className="mt-3 text-[14px] text-secondary">
          {fresh.workspace.phone ? (
            <>
              <a href={`tel:${fresh.workspace.phone.replace(/[^0-9+]/g, "")}`} className="underline-offset-4 hover:text-ink hover:underline">{fresh.workspace.phone}</a>
              {" · "}
            </>
          ) : null}
          {fresh.workspace.email ? (
            <a href={`mailto:${fresh.workspace.email}`} className="underline-offset-4 hover:text-ink hover:underline">{fresh.workspace.email}</a>
          ) : null}
        </p>
        <a
          href={`/pay/${token}/pdf`}
          className="mt-4 inline-flex h-11 items-center gap-2 rounded-[10px] border border-cream-300 bg-white px-4 text-[15px] font-medium text-ink hover:bg-cream-50"
        >
          <Download size={18} aria-hidden="true" />
          Download PDF
        </a>
        <div className="mt-8 rounded-[16px] border border-cream-200 bg-white p-6">
          <ul className="divide-y divide-cream-200 text-[15px]">
            {fresh.lines.map((line) => (
              <li key={line.id} className="flex justify-between py-3">
                <span>{line.description}</span>
                <span className="num">{money(Math.round((line.quantityHundredths * line.unitAmountCents) / 100))}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-end justify-between">
            <p className="text-[13px] text-mute">Due {formatDate(fresh.dueDate)}</p>
            <p className="num text-[40px] leading-[44px] font-semibold">{money(snap.balanceCents)}</p>
          </div>
        </div>
        {snap.balanceCents > 0 ? (
          <div className="mt-6 rounded-[16px] border border-cream-200 bg-white p-6">
            <PayForm
              token={token}
              balanceCents={snap.balanceCents}
              suggestedCents={suggested}
              publishableKey={publishableKey()}
              canCharge={Boolean(fresh.workspace.chargesEnabled && fresh.workspace.stripeAccountId)}
              demoPay={process.env.DEMO_MODE === "true"}
              business={fresh.workspace.name}
              email={fresh.workspace.email}
              phone={fresh.workspace.phone}
            />
          </div>
        ) : (
          <p className="mt-6 text-[16px]">This invoice is paid. {fresh.payments[0]?.receiptNumber ? `Receipt ${fresh.payments[0].receiptNumber}.` : ""}</p>
        )}
        <p className="mt-8 text-[13px] text-mute">{whiteLabel ? "Secure payment." : "Secure payment powered by PaidUp."}</p>
      </div>
    </main>
  );
}
