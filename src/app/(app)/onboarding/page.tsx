import { INDUSTRY_TEMPLATES } from "@/lib/templates";
import { chooseTemplate } from "@/server/field-actions";
import { requireWorkspace } from "@/lib/tenant";

export const metadata = { title: "Business type" };

export default async function OnboardingPage() {
  const { workspace } = await requireWorkspace();
  return (
    <div>
      <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Setup</p>
      <h1 className="mt-2 text-[32px] leading-[38px] font-bold">What kind of work is {workspace.name}?</h1>
      <p className="mt-3 max-w-[640px] text-secondary">We'll load a price book, payment terms, and the expense categories that match. You can change this later in Settings.</p>
      <div className="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {INDUSTRY_TEMPLATES.map((template) => (
          <form key={template.id} action={async () => { "use server"; await chooseTemplate(template.id, "onboarding"); }} className="rounded-[10px] border border-cream-200 bg-white p-4">
            <h2 className="text-[18px] font-semibold">{template.name}</h2>
            <p className="mt-2 text-[14px] text-secondary">{template.blurb}</p>
            <p className="mt-3 text-[13px] text-mute">{template.catalog.length} starter prices · {template.paymentTermsDays === 0 ? "Due on delivery" : `${template.paymentTermsDays} day terms`}</p>
            <button className="mt-4 h-11 rounded-[10px] bg-green-600 px-4 text-[14px] text-white" type="submit">Use this template</button>
          </form>
        ))}
      </div>
    </div>
  );
}
