import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-footer";
import { planCatalog } from "@/lib/plans";
import { moneyWhole } from "@/lib/format";
import { applyForDoneForYou } from "@/server/actions";

export const metadata = { title: "PaidUp Done-For-You" };

export default async function DoneForYouPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const plan = planCatalog();
  const params = await searchParams;
  return (
    <div className="bg-cream-50 text-ink">
      <SiteHeader />
      <main className="mx-auto max-w-[720px] px-6 py-16">
        <p className="text-[12px] uppercase tracking-[0.06em] text-mute">PaidUp Done-For-You</p>
        <h1 className="mt-2 text-[40px] leading-[46px] font-bold">We run collections and the books.</h1>
        <p className="mt-4 text-[18px] leading-7 text-secondary">{moneyWhole(plan.dfyMonthlyCents)} a month. This is a conversation, not a checkout. Tell us about the shop and we will follow up.</p>
        {params.sent ? (
          <p className="mt-8 rounded-[10px] border border-cream-200 bg-white p-5">Application saved. Nothing was emailed from this form.</p>
        ) : (
          <form action={applyForDoneForYou} className="mt-8 space-y-3 rounded-[10px] border border-cream-200 bg-white p-5">
            <input name="name" required placeholder="Your name" className="h-11 w-full rounded-[10px] border border-cream-300 px-3" />
            <input name="email" type="email" required placeholder="Email" className="h-11 w-full rounded-[10px] border border-cream-300 px-3" />
            <input name="company" required placeholder="Company" className="h-11 w-full rounded-[10px] border border-cream-300 px-3" />
            <input name="phone" placeholder="Phone" className="h-11 w-full rounded-[10px] border border-cream-300 px-3" />
            <textarea name="note" placeholder="What should we take off your plate?" className="min-h-28 w-full rounded-[10px] border border-cream-300 px-3 py-2" />
            <button className="h-12 rounded-[10px] bg-green-600 px-5 font-medium text-white" type="submit">Book a call</button>
          </form>
        )}
        <p className="mt-6 text-[14px]"><Link href="/pricing" className="underline-offset-4 hover:underline">Back to pricing</Link></p>
      </main>
      <SiteFooter />
    </div>
  );
}
