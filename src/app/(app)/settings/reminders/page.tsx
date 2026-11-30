import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { saveReminderSteps } from "@/server/actions";
import { DEFAULT_REMINDER_STEPS, type ReminderStep } from "@/lib/reminders";

export const metadata = { title: "Reminders" };

export default async function RemindersPage() {
  const { workspace } = await requireWorkspace();
  const config = await prisma.reminderConfig.findUnique({ where: { workspaceId: workspace.id } });
  const steps = (config?.steps as ReminderStep[] | null) || DEFAULT_REMINDER_STEPS;
  return (
    <div>
      <PageHeader title="Reminders" lede="Days past due. One email per run, earliest step first, so a late job doesn't blast three notes at once." />
      <form action={async (formData) => {
        "use server";
        await saveReminderSteps(formData.get("enabled") === "on", String(formData.get("days") || "3,7,14"));
      }} className="max-w-[480px] space-y-4">
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="enabled" defaultChecked={config?.enabled ?? true} /> Send reminders</label>
        <input name="days" defaultValue={steps.map((step) => step.day).join(", ")} className="num h-11 w-full rounded-[6px] border border-cream-300 px-3" />
        <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">Save sequence</button>
      </form>
    </div>
  );
}
