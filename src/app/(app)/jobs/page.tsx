import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money } from "@/lib/format";
import { jobMargin } from "@/lib/construction";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Jobs" };

export default async function JobsPage() {
  const { workspace } = await requireWorkspace();
  const jobs = await prisma.job.findMany({
    where: { workspaceId: workspace.id },
    include: { client: true, sovLines: true, expenses: true, bills: true, changeOrders: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div>
      <PageHeader title="Jobs" lede="Budget against what the job has actually cost." action={<Link href="/vendors" className="text-[14px] underline-offset-4 hover:underline">Vendor bills</Link>} />
      <div className="overflow-hidden rounded-[10px] border border-cream-200 bg-white">
        <table className="w-full text-left text-[14px]">
          <thead className="text-[12px] uppercase tracking-[0.06em] text-mute">
            <tr>
              <th className="px-4 py-3 font-medium">Job</th>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 text-right font-medium">Contract</th>
              <th className="px-4 py-3 text-right font-medium">Actual</th>
              <th className="px-4 py-3 text-right font-medium">Margin</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => {
              const contract = job.sovLines.reduce((sum, line) => sum + line.scheduledCents, 0);
              const actual = job.expenses.reduce((sum, expense) => sum + expense.amountCents, 0) + job.bills.reduce((sum, bill) => sum + bill.amountCents, 0);
              const margin = jobMargin(contract || job.budgetCents, actual);
              return (
                <tr key={job.id} className="border-t border-cream-200">
                  <td className="px-4 py-3"><Link href={`/jobs/${job.id}`}>{job.number}</Link><span className="block text-[13px] text-secondary">{job.name}</span></td>
                  <td className="px-4 py-3">{job.client.name}</td>
                  <td className="num px-4 py-3 text-right">{money(contract)}</td>
                  <td className="num px-4 py-3 text-right">{money(actual)}</td>
                  <td className="num px-4 py-3 text-right">{money(margin.marginCents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
