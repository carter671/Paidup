import { requireWorkspace } from "@/lib/tenant";
import { addonCatalog, planCatalog } from "@/lib/plans";
import { money, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { openBillingPortal, startBillingCheckout } from "@/server/actions";
import { stripeConfigured } from "@/lib/stripe";

export const metadata = { title: "Upgrade" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { billing } = await requireWorkspace();
  const params = await searchParams;
  const plan = planCatalog();
  const addons = addonCatalog();
  return (
    <div>
      <PageHeader title="Upgrade" lede="The plan is $199 a month after a 7-day trial. The setup fee rides the first paid invoice." />
      {params.status === "success" ? <p className="mb-4 text-[14px] text-green-800">Stripe checkout returned. The webhook will update the subscription.</p> : null}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Status</p>
          <p className="mt-1 text-[24px] font-semibold">{billing?.status.toLowerCase().replaceAll("_", " ") || "none"}</p>
        </div>
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Trial ends</p>
          <p className="num mt-1 text-[24px] font-semibold">{billing?.trialEndsAt ? formatDate(billing.trialEndsAt) : "—"}</p>
        </div>
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Setup fee</p>
          <p className="num mt-1 text-[24px] font-semibold">{money(billing?.setupFeeCents || plan.setupFeeCents)}</p>
          <p className="text-[13px] text-mute">{billing?.setupFeeChargedAt ? "Charged" : "Not charged yet"}</p>
        </div>
      </div>
      <form action={async (formData) => { "use server"; await startBillingCheckout(formData); }} className="rounded-[10px] border border-cream-200 bg-white">
        <div className="flex items-end justify-between border-b border-cream-200 px-5 py-4">
          <div>
            <h2 className="text-[18px] font-semibold">PaidUp</h2>
            <p className="text-[14px] text-secondary">{money(plan.monthlyCents)} / month after {plan.trialDays} days. {plan.seatsIncluded} seats included.</p>
          </div>
          <p className="num text-[20px] font-semibold">{money(plan.monthlyCents)}</p>
        </div>
        <ul>
          {addons.map((addon) => (
            <li key={addon.id} className="flex items-start gap-3 border-b border-cream-200 px-5 py-4">
              <input type="checkbox" name="addon" value={addon.id} defaultChecked={billing?.addons.includes(addon.id)} className="mt-1" />
              <div className="flex-1">
                <p className="font-medium">{addon.name}</p>
                <p className="text-[14px] text-secondary">{addon.detail}</p>
              </div>
              <p className="num text-[14px]">{money(addon.monthlyCents)}</p>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <label className="text-[14px]">Extra seats <input name="seats" type="number" min={0} defaultValue={billing?.seatQty || 0} className="num ml-2 h-11 w-20 rounded-[6px] border border-cream-300 px-2" /></label>
          <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">
            {stripeConfigured() ? "Continue in Stripe test mode" : "Save add-ons locally"}
          </button>
        </div>
      </form>
      <form action={async () => { "use server"; await openBillingPortal(); }} className="mt-4">
        <button className="text-[14px] underline-offset-4 hover:underline" type="submit">Open the Stripe customer portal</button>
      </form>
      <p className="mt-4 max-w-[640px] text-[13px] text-mute">
        Checkout uses test price ids from the environment. Without keys, add-on toggles update this workspace only and do not charge a card. Live Stripe keys are refused.
      </p>
    </div>
  );
}
