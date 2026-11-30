import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { mergeConfigured, plaidConfigured, qboConfigured } from "@/lib/integrations";
import { stripeConfigured } from "@/lib/stripe";

export const metadata = { title: "Setup" };

export default async function DebugPage() {
  if (process.env.DEMO_MODE !== "true") notFound();
  const { role } = await requireWorkspace();
  if (role !== "OWNER") notFound();
  const rows = [
    ["Stripe", stripeConfigured(), "STRIPE_SECRET_KEY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_PRICE_*"],
    ["Plaid", plaidConfigured(), "PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENV=sandbox"],
    ["Merge", mergeConfigured(), "MERGE_API_KEY"],
    ["QuickBooks", qboConfigured(), "QBO_CLIENT_ID, QBO_CLIENT_SECRET"],
    ["Email", Boolean(process.env.RESEND_API_KEY), "RESEND_API_KEY"],
    ["AI", Boolean(process.env.XAI_API_KEY || process.env.OPENAI_API_KEY), "XAI_API_KEY or OPENAI_API_KEY"],
  ];
  return (
    <div>
      <PageHeader title="Setup" lede="Operator notes for this environment. Not shown to customers." />
      <ul className="divide-y divide-cream-200 border-y border-cream-200 bg-white">
        {rows.map(([name, on, vars]) => (
          <li key={String(name)} className="px-4 py-3 text-[14px]">
            <p className="font-medium">{name} · {on ? "configured" : "not configured"}</p>
            <p className="text-secondary">{vars}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
