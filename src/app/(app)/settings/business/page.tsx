import { INDUSTRY_TEMPLATES, templateById } from "@/lib/templates";
import { chooseTemplate } from "@/server/field-actions";
import { requireWorkspace } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Business type" };

export default async function BusinessTypePage() {
  const { workspace } = await requireWorkspace();
  const current = templateById(workspace.templateId);
  return (
    <div>
      <PageHeader title="Business type" lede={`Current: ${workspace.templateId ? current.name : "Not chosen"}. Switching reloads the price book and default terms. Existing invoices stay.`} />
      <div className="grid gap-3 md:grid-cols-2">
        {INDUSTRY_TEMPLATES.map((template) => (
          <form key={template.id} action={async () => { "use server"; await chooseTemplate(template.id); }} className="rounded-[10px] border border-cream-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold">{template.name}</h2>
              {template.id === workspace.templateId ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-[12px] text-green-800">Current</span> : null}
            </div>
            <p className="mt-2 text-[14px] text-secondary">{template.blurb}</p>
            <button className="mt-4 h-10 rounded-[10px] border border-cream-300 px-3 text-[14px]" type="submit">Use {template.name}</button>
          </form>
        ))}
      </div>
    </div>
  );
}
