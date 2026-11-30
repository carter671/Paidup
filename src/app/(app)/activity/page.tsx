import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { formatDate, sentence } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Activity" };

export default async function ActivityPage() {
  const { workspace } = await requireWorkspace();
  const [activity, touches, usage] = await Promise.all([
    prisma.activity.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.reminderTouch.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 20, include: { invoice: true } }),
    prisma.aiUsage.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const spent = usage.reduce((sum, row) => sum + row.estimatedCostMicrousd, 0);
  return (
    <div>
      <PageHeader title="Activity" lede={`AI usage logged this list: about $${(spent / 1_000_000).toFixed(4)} estimated.`} />
      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="text-[18px] font-semibold">Workspace</h2>
          <ul className="mt-3 space-y-3 text-[14px]">
            {activity.map((item) => <li key={item.id}><p>{sentence(item.message)}</p><p className="text-[12px] text-mute">{formatDate(item.createdAt)}</p></li>)}
          </ul>
        </section>
        <section>
          <h2 className="text-[18px] font-semibold">Reminder log</h2>
          <ul className="mt-3 space-y-3 text-[14px]">
            {touches.map((touch) => <li key={touch.id}><p>{touch.invoice.number} · day {touch.day} · {touch.status}</p><p className="text-secondary">{touch.subject}</p></li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}
