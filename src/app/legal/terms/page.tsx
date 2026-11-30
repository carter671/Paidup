import { SiteFooter, SiteHeader } from "@/components/site-footer";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <div className="bg-cream-50">
      <SiteHeader />
      <main className="mx-auto max-w-[720px] px-6 py-16">
        <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Draft, not legal advice</p>
        <h1 className="mt-2 text-[44px] leading-[50px] font-bold">Terms</h1>
        <div className="mt-6 space-y-4 text-[16px] leading-6 text-secondary">
          <p>PaidUp provides invoicing, payment collection, reminder emails, and light bookkeeping for a business workspace. This page is a placeholder for production counsel.</p>
          <p>PaidUp Pro is $297 per month, or 12 times that amount for a year with no extra discount. The $997 done-for-you launch is charged at signup on the monthly plan and waived on the annual plan. Extra seats and a white-label pay page are optional. The 60-day guarantee is a draft on the guarantee page and is not final until counsel reviews it.</p>
          <p>Client funds are processed by Stripe and paid out to the business's connected account. PaidUp does not hold those funds. This software build refuses live Stripe keys.</p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
