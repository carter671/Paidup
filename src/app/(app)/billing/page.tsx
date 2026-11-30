import { requireWorkspace } from "@/lib/tenant";
import { addonCatalog, planCatalog } from "@/lib/plans";
import { money, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { UpgradeForm } from "@/components/upgrade-form";
import { openBillingPortal } from "@/server/actions";
import { stripeConfigured } from "@/lib/stripe";

export const metadata = { title: "Upgrade" };

const STATUS_LABEL: Record<string, string> = {
  TRIALING: "Free trial",
  ACTIVE: "Active",
  PAST_DUE: "Past due",
  CANCELED: "Canceled",
  UNPAID: "Unpaid",
  NONE: "Not started",
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { billing } = await requireWorkspace();
  const params = await searchParams;
  const plan = planCatalog();
  const addons = addonCatalog();
  return (
    <div>
      <PageHeader title="Upgrade" lede="The setup fee is added to your first invoice." />
      {params.status === "success" ? <p className="mb-4 text-[14px] text-green-800">Your plan is updating.</p> : null}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Status</p>
          <p className="mt-1 text-[24px] font-semibold">{STATUS_LABEL[billing?.status || "NONE"]}</p>
        </div>
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Trial ends</p>
          <p className="num mt-1 text-[24px] font-semibold">{billing?.trialEndsAt ? formatDate(billing.trialEndsAt) : "—"}</p>
        </div>
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Setup fee</p>
          <p className="num mt-1 text-[24px] font-semibold">{money(billing?.setupFeeCents || plan.setupFeeCents)}</p>
          <p className="text-[13px] text-mute">{billing?.setupFeeChargedAt ? "Billed" : "Added to your first invoice"}</p>
        </div>
      </div>
      <UpgradeForm
        planCents={plan.monthlyCents}
        trialDays={plan.trialDays}
        seatsIncluded={plan.seatsIncluded}
        addons={addons}
        initial={billing?.addons || []}
        initialSeats={billing?.seatQty || 0}
        stripeReady={stripeConfigured()}
      />
      <form action={async () => { "use server"; await openBillingPortal(); }} className="mt-4">
        <button className="h-11 rounded-[10px] border border-cream-300 bg-white px-5 text-[14px]" type="submit">Manage billing</button>
      </form>
    </div>
  );
}
