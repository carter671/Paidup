import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-footer";

export const metadata = { title: "60-day guarantee" };

export default function GuaranteePage() {
  return (
    <div className="bg-cream-50 text-ink">
      <SiteHeader />
      <main className="mx-auto max-w-[720px] px-6 py-16">
        <p className="rounded-[10px] border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-[14px] text-[#92400E]">Draft for legal review. This is not a contract and it is not legal advice.</p>
        <h1 className="mt-8 text-[40px] leading-[46px] font-bold">Get paid 2× faster in 60 days, or your next 3 months are free.</h1>
        <div className="mt-8 space-y-4 text-[16px] leading-7 text-secondary">
          <p>We measure how many days invoices take to get paid.</p>
          <p>The baseline is the average from invoices you import from QuickBooks or Xero. If there is no imported history, the baseline is invoices you issue in the first 30 days.</p>
          <p>Days 31 through 60 are the comparison. Twice as fast means that average is at most half the baseline. A 40-day baseline means the comparison needs to be 20 days or less.</p>
          <p>If it is not, the next 3 months of PaidUp Pro are free. On an annual plan, that is a credit equal to 3 × the monthly price. We apply it from the billing page. It is an internal flag, not a button your customers can press.</p>
          <p>What we need from you: send the invoices through PaidUp, leave collections on, and keep pay links in the messages. Invoices with no paid date, and months collections were turned off, are not in the average.</p>
          <p>Counsel should review this before it is offered as a binding term.</p>
        </div>
        <Link href="/signup" className="mt-8 inline-flex h-12 items-center rounded-[10px] bg-green-600 px-5 font-medium text-white">Start launch</Link>
      </main>
      <SiteFooter />
    </div>
  );
}
