import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { formatDate, money } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { LIEN_DISCLAIMER, LIEN_RULES, daysUntil, lienDeadline, lienRule } from "@/lib/liens";
import { invoiceSnapshot } from "@/lib/invoice-math";

export const metadata = { title: "Lien deadlines" };

export default async function LiensPage() {
  const { workspace } = await requireWorkspace();
  const today = new Date();
  const jobs = await prisma.job.findMany({
    where: { workspaceId: workspace.id },
    include: { client: true, invoices: { include: { lines: true, payments: true } } },
  });
  const rule = lienRule(workspace.projectState || "OH", "commercial");
  const rows = jobs.flatMap((job) => {
    const open = job.invoices
      .map((invoice) => invoiceSnapshot(invoice, today))
      .filter((snap) => snap.balanceCents > 0 && snap.status !== "DRAFT" && snap.status !== "VOID");
    if (!job.lastWorkOn || !rule || open.length === 0) return [];
    const deadline = lienDeadline(rule, job.lastWorkOn);
    if (!deadline) return [];
    return [{ job, deadline, days: daysUntil(deadline, today), balance: open.reduce((sum, snap) => sum + snap.balanceCents, 0) }];
  });
  return (
    <div>
      <PageHeader title="Lien deadlines" lede={`${workspace.projectState} commercial projects, tied to unpaid invoices. ${LIEN_DISCLAIMER}`} />
      <table className="w-full text-left text-[14px]">
        <thead className="text-[12px] uppercase tracking-[0.06em] text-mute">
          <tr><th className="py-2 font-medium">Job</th><th className="py-2 font-medium">Last work</th><th className="py-2 font-medium">Affidavit by</th><th className="py-2 text-right font-medium">Open</th><th className="py-2 text-right font-medium">Days</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.job.id} className="border-t border-cream-200">
              <td className="py-3">{row.job.number} {row.job.name}</td>
              <td className="py-3">{row.job.lastWorkOn ? formatDate(row.job.lastWorkOn) : ""}</td>
              <td className="py-3">{formatDate(row.deadline)}</td>
              <td className="num py-3 text-right">{money(row.balance)}</td>
              <td className={`num py-3 text-right ${row.days <= 21 ? "text-[#B91C1C]" : ""}`}>{row.days}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 ? <p className="mt-4 text-[14px] text-mute">No unpaid job has a last-work date yet.</p> : null}
      <h2 className="mt-10 text-[18px] font-semibold">Published starting points</h2>
      <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white text-[14px]">
        {LIEN_RULES.map((item) => (
          <li key={`${item.state}-${item.project}`} className="px-4 py-3">
            <p className="font-medium">{item.name} · {item.project}</p>
            <p className="text-secondary">{item.note}</p>
            <p className="text-[13px] text-mute">{item.citation}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
