import { requireWorkspace } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { connectStripe } from "@/server/actions";
import { stripeConfigured } from "@/lib/stripe";

export const metadata = { title: "Payouts" };

export default async function PaymentsSettingsPage({ searchParams }: { searchParams: Promise<{ connected?: string }> }) {
  const { workspace } = await requireWorkspace();
  const params = await searchParams;
  return (
    <div>
      <PageHeader title="Payouts" lede="Client payments go to your Stripe account through Connect Express. Test mode only." />
      {params.connected ? <p className="mb-4 text-[14px] text-green-800">Returned from Stripe. Charges turn on after the account is enabled.</p> : null}
      <dl className="max-w-[480px] space-y-2 text-[15px]">
        <div className="flex justify-between border-b border-cream-200 py-2"><dt>Account</dt><dd className="mono text-[13px]">{workspace.stripeAccountId || "Not connected"}</dd></div>
        <div className="flex justify-between border-b border-cream-200 py-2"><dt>Charges</dt><dd>{workspace.chargesEnabled ? "Enabled" : "Not yet"}</dd></div>
        <div className="flex justify-between border-b border-cream-200 py-2"><dt>Payouts</dt><dd>{workspace.payoutsEnabled ? "Enabled" : "Not yet"}</dd></div>
      </dl>
      <form action={async () => { "use server"; await connectStripe(); }} className="mt-6">
        <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit" disabled={!stripeConfigured()}>
          {workspace.stripeAccountId ? "Continue Connect onboarding" : "Connect Stripe"}
        </button>
      </form>
      {!stripeConfigured() ? <p className="mt-3 text-[14px] text-secondary">Set STRIPE_SECRET_KEY to an sk_test_ key. Live keys are refused.</p> : null}
    </div>
  );
}
