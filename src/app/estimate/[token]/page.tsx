import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { money, formatDate } from "@/lib/format";
import { invoiceTotals } from "@/lib/money";
import { depositCents } from "@/lib/construction";
import { Logo } from "@/components/logo";
import { acceptEstimate } from "@/server/field-actions";

export const dynamic = "force-dynamic";

export default async function PublicEstimate({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ accepted?: string }> }) {
  const { token } = await params;
  const query = await searchParams;
  const estimate = await prisma.estimate.findUnique({
    where: { publicToken: token },
    include: { lines: true, client: true, workspace: true },
  });
  if (!estimate) notFound();
  if (estimate.status === "SENT") {
    await prisma.estimate.update({ where: { id: estimate.id }, data: { status: "VIEWED" } });
  }
  const total = invoiceTotals({
    lines: estimate.lines.map((line) => ({ quantityHundredths: line.quantityHundredths, unitAmountCents: line.unitAmountCents })),
    taxRateBps: estimate.taxRateBps,
    discountType: "NONE",
    discountValue: 0,
  }).totalCents;
  const deposit = depositCents(total, estimate.depositBps);
  const signed = estimate.signedName || query.accepted;
  return (
    <main className="min-h-screen bg-cream-50">
      <div className="mx-auto max-w-[720px] px-6 py-12">
        <Logo height={32} />
        <p className="mt-8 text-[14px] text-secondary">{estimate.workspace.name}</p>
        <h1 className="mt-1 text-[32px] font-bold">Estimate {estimate.number}</h1>
        <p className="mt-2 text-secondary">For {estimate.client.name}. Good through {formatDate(estimate.validUntil)}.</p>
        <div className="mt-8 rounded-[16px] border border-cream-200 bg-white p-6">
          {estimate.lines.map((line) => (
            <div key={line.id} className="flex justify-between border-b border-cream-200 py-3">
              <span>{line.description}</span>
              <span className="num">{money(Math.round((line.quantityHundredths * line.unitAmountCents) / 100))}</span>
            </div>
          ))}
          <p className="num mt-4 text-right text-[32px] font-semibold">{money(total)}</p>
          {deposit > 0 ? <p className="text-right text-[14px] text-secondary">Deposit due to schedule the work: {money(deposit)}</p> : null}
        </div>
        {estimate.notes ? <p className="mt-4 text-[15px] text-secondary">{estimate.notes}</p> : null}
        {signed ? (
          <p className="mt-6 text-[16px]">Accepted{estimate.signedName ? ` by ${estimate.signedName}` : ""}. We'll be in touch to schedule.</p>
        ) : (
          <form action={async (formData) => { "use server"; await acceptEstimate(token, formData); }} className="mt-6 space-y-3 rounded-[16px] border border-cream-200 bg-white p-6">
            <label className="block text-[14px]">Type your name to accept
              <input name="name" required className="mt-2 h-11 w-full rounded-[10px] border border-cream-300 px-3" />
            </label>
            <p className="text-[13px] text-mute">Accepting starts the job{deposit > 0 ? " and the deposit invoice" : ""}.</p>
            <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">Accept estimate</button>
          </form>
        )}
      </div>
    </main>
  );
}
