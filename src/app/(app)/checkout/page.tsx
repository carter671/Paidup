import { requireWorkspace } from "@/lib/tenant";
import { addonCatalog, planCatalog } from "@/lib/plans";
import { PageHeader } from "@/components/ui";
import { UpgradeForm } from "@/components/upgrade-form";
import { stripeConfigured } from "@/lib/stripe";

export const metadata = { title: "Start launch" };

export default async function CheckoutPage() {
  const { billing } = await requireWorkspace();
  const plan = planCatalog();
  return (
    <div>
      <PageHeader title="Start launch" lede="Monthly is the plan plus the done-for-you launch. Annual is 12 months, and the launch fee is waived." />
      <UpgradeForm
        planCents={plan.monthlyCents}
        setupCents={billing?.setupFeeCents || plan.setupFeeCents}
        setupName={plan.setupName}
        seatsIncluded={plan.seatsIncluded}
        addons={addonCatalog()}
        initial={billing?.addons || []}
        initialSeats={billing?.seatQty || 0}
        initialInterval={billing?.interval === "year" ? "year" : "month"}
        launchCharged={Boolean(billing?.setupFeeChargedAt)}
        stripeReady={stripeConfigured()}
      />
    </div>
  );
}
