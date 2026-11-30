import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export default async function WaiverPage({ params }: { params: Promise<{ id: string }> }) {
  const { workspace } = await requireWorkspace();
  const { id } = await params;
  const waiver = await prisma.lienWaiver.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { job: { include: { client: true } } },
  });
  if (!waiver) notFound();
  const conditional = waiver.kind === "CONDITIONAL";
  return (
    <div>
      <PageHeader title="Lien waiver" lede={`${waiver.kind === "CONDITIONAL" ? "Conditional" : "Unconditional"} ${waiver.scope === "PROGRESS" ? "progress" : "final"} waiver`} action={<a className="inline-flex h-11 items-center rounded-[10px] border border-cream-300 bg-white px-4" href={`/api/waivers/${waiver.id}/pdf`}>Download PDF</a>} />
      <article className="max-w-[720px] rounded-[10px] border border-cream-200 bg-white p-8">
        <p className="text-[12px] uppercase tracking-[0.06em] text-mute">{workspace.name}</p>
        <h2 className="mt-3 text-[24px] font-bold">{conditional ? "Conditional" : "Unconditional"} waiver and release</h2>
        <p className="mt-4 text-[15px] leading-6">
          {waiver.claimant} {conditional ? "waives lien rights on this job only when the payment below clears" : "has been paid and waives lien rights through the date below"}.
        </p>
        <dl className="mt-6 space-y-2 text-[15px]">
          <div className="flex justify-between border-b border-cream-200 py-2"><dt>Job</dt><dd>{waiver.job.number} · {waiver.job.name}</dd></div>
          <div className="flex justify-between border-b border-cream-200 py-2"><dt>Customer</dt><dd>{waiver.job.client.name}</dd></div>
          <div className="flex justify-between border-b border-cream-200 py-2"><dt>Through</dt><dd className="num">{formatDate(waiver.throughDate)}</dd></div>
          <div className="flex justify-between border-b border-cream-200 py-2"><dt>Amount</dt><dd className="num font-semibold">{money(waiver.amountCents)}</dd></div>
        </dl>
        <p className="mt-8 text-[14px] text-secondary">{waiver.signedName ? `Signed ${waiver.signedName}` : "Awaiting signature."}</p>
      </article>
    </div>
  );
}
