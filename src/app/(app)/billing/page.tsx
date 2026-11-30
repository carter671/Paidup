import { requireWorkspace } from "@/lib/tenant";
import { addonCatalog, planCatalog } from "@/lib/plans";
import { money, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { UpgradeForm } from "@/components/upgrade-form";
import { applyFreeMonths, openBillingPortal } from "@/server/actions";
import { stripeConfigured } from "@/lib/stripe";
import { guaranteeSnapshot } from "@/lib/guarantee";
import { prisma } from "@/lib/db";

export const metadata = { title: "Billing" };

const STATUS_LABEL: Record<string, string> = {
  TRIALING: "Not launched",
  ACTIVE: "Active",
  PAST_DUE: "Past due",
  CANCELED: "Canceled",
  UNPAID: "Unpaid",
  NONE: "Not launched",
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { workspace, billing, role } = await requireWorkspace();
  const params = await searchParams;
  const plan = planCatalog();
  const launchedAt = billing?.launchedAt ?? workspace.createdAt;
  const paid = await prisma.invoice.findMany({
    where: { workspaceId: workspace.id, status: "PAID", paidAt: { not: null } },
    select: { issueDate: true, paidAt: true, externalSource: true },
  });
  const guarantee = guaranteeSnapshot({
    launchedAt,
    today: new Date(),
    imported: paid.filter((row) => row.externalSource && row.issueDate < launchedAt && row.paidAt).map((row) => ({ issuedOn: row.issueDate, paidOn: row.paidAt! })),
    own: paid.filter((row) => row.issueDate >= launchedAt && row.paidAt).map((row) => ({ issuedOn: row.issueDate, paidOn: row.paidAt! })),
  });
  const missed = guarantee.met === false;
  return (
    <div>
      <PageHeader title="Billing" lede="PaidUp Pro. The launch fee is due with the first monthly invoice and waived on annual." />
      {params.status === "success" ? <p className="mb-4 text-[14px] text-green-800">Checkout came back. The plan updates when the payment settles.</p> : null}
      {params.status === "recorded" ? <p className="mb-4 text-[14px] text-green-800">Plan recorded. No card was charged.</p> : null}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Status</p>
          <p className="mt-1 text-[24px] font-semibold">{STATUS_LABEL[billing?.status || "NONE"]}</p>
          <p className="text-[13px] text-mute">{billing?.interval === "year" ? "Annual" : "Monthly"}</p>
        </div>
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Guarantee</p>
          <p className="mt-1 text-[24px] font-semibold">{guarantee.met == null ? "In progress" : guarantee.met ? "Met" : "Missed"}</p>
          <p className="text-[13px] text-mute">Day {guarantee.day} of 60</p>
        </div>
        <div className="rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[13px] text-mute">Launch fee</p>
          <p className="num mt-1 text-[24px] font-semibold">{money(billing?.setupFeeCents || plan.setupFeeCents)}</p>
          <p className="text-[13px] text-mute">{billing?.interval === "year" ? "Waived on annual" : billing?.setupFeeChargedAt ? `Charged ${formatDate(billing.setupFeeChargedAt)}` : "Due at launch"}</p>
        </div>
      </div>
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
      <form action={async () => { "use server"; await openBillingPortal(); }} className="mt-4">
        <button className="h-11 rounded-[10px] border border-cream-300 bg-white px-5 text-[14px]" type="submit">Manage billing</button>
      </form>
      {role === "OWNER" ? (
        <form action={async () => { "use server"; await applyFreeMonths(); }} className="mt-8 rounded-[10px] border border-cream-200 bg-white p-5">
          <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Internal</p>
          <p className="mt-2 text-[14px]">Apply 3 free months if the guarantee is missed. {billing?.freeMonthsAppliedAt ? `Flagged ${formatDate(billing.freeMonthsAppliedAt)}.` : missed ? "The 60-day window missed the target." : "The window is still open, or there is not enough paid history yet."}</p>
          <button className="mt-3 h-11 rounded-[10px] border border-cream-300 px-4 text-[14px]" type="submit" disabled={Boolean(billing?.freeMonthsApplied)}>Apply 3 free months</button>
        </form>
      ) : null}
    </div>
  );
}
