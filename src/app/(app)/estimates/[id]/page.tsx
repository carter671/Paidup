import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money, formatDate } from "@/lib/format";
import { invoiceTotals } from "@/lib/money";
import { depositCents } from "@/lib/construction";
import { PageHeader, StatusPill } from "@/components/ui";

export default async function EstimateDetail({ params }: { params: Promise<{ id: string }> }) {
  const { workspace } = await requireWorkspace();
  const { id } = await params;
  const estimate = await prisma.estimate.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { lines: true, client: true, job: true },
  });
  if (!estimate) notFound();
  const total = invoiceTotals({
    lines: estimate.lines.map((line) => ({ quantityHundredths: line.quantityHundredths, unitAmountCents: line.unitAmountCents })),
    taxRateBps: estimate.taxRateBps,
    discountType: "NONE",
    discountValue: 0,
  }).totalCents;
  const deposit = depositCents(total, estimate.depositBps);
  return (
    <div>
      <PageHeader eyebrow={estimate.number} title={estimate.client.name} lede={`Issued ${formatDate(estimate.issueDate)}. Good through ${formatDate(estimate.validUntil)}.`} action={<StatusPill status={estimate.status} />} />
      <div className="max-w-[720px] rounded-[10px] border border-cream-200 bg-white p-6">
        {estimate.lines.map((line) => (
          <div key={line.id} className="flex justify-between border-b border-cream-200 py-3 text-[15px]">
            <span>{line.description} · {(line.quantityHundredths / 100).toFixed(2)} {line.unit}</span>
            <span className="num">{money(Math.round((line.quantityHundredths * line.unitAmountCents) / 100))}</span>
          </div>
        ))}
        <div className="mt-4 flex justify-between text-[18px] font-semibold">
          <span>Total</span><span className="num">{money(total)}</span>
        </div>
        {deposit > 0 ? <p className="mt-2 text-[14px] text-secondary">Deposit to start: <span className="num">{money(deposit)}</span></p> : null}
        {estimate.signedName ? <p className="mt-4 text-[14px]">Signed by {estimate.signedName} on {formatDate(estimate.signedAt!)}.</p> : null}
        {estimate.notes ? <p className="mt-4 text-[14px] text-secondary">{estimate.notes}</p> : null}
        <p className="mt-4 text-[13px]"><Link href={`/estimate/${estimate.publicToken}`} className="underline-offset-4 hover:underline">Customer page</Link></p>
      </div>
    </div>
  );
}
