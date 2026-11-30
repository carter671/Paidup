import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-footer";
import { HeroInvoice } from "@/components/hero-invoice";
import { addonCatalog, bonusStack, planCatalog, scarcityCopy } from "@/lib/plans";
import { moneyWhole } from "@/lib/format";

const faqs = [
  {
    q: "When is the launch fee charged?",
    a: "On the monthly plan, the done-for-you launch is charged at signup with the first month. On the annual plan it is waived. Annual is 12 times the monthly price, with no extra discount.",
  },
  {
    q: "Where does my client's money go?",
    a: "To your own Stripe account. PaidUp uses Stripe Connect Express. Card and ACH are collected on the invoice pay page and transferred to you. This build only accepts Stripe test keys.",
  },
  {
    q: "What does the reminder sequence do?",
    a: "By default it emails on day 3, day 7, and day 14 past due, with a pay link. You can change the days. Every touch is logged. If no AI key is set, the copy is a fixed polite template.",
  },
  {
    q: "Which books can I connect?",
    a: "Plaid sandbox for the bank. A direct QuickBooks Online sandbox adapter, plus a Merge accounting connection that covers QuickBooks Online, Xero, FreshBooks, Sage, Zoho Books, Wave, and the other tools Merge supports. CSV and Excel import is always there.",
  },
  {
    q: "Do my clients need an AI account?",
    a: "No. PaidUp holds one server-side key. Usage is logged per workspace and capped so a busy day can't run the bill up.",
  },
];

export function MarketingHome() {
  const plan = planCatalog();
  const scarcity = scarcityCopy();
  const bonuses = bonusStack();
  return (
    <div className="bg-cream-50 text-ink">
      <SiteHeader />
      <main>
        <section className="mx-auto grid max-w-[1200px] items-center gap-16 px-6 py-24 md:grid-cols-[1.1fr_0.9fr] md:py-32">
          <div>
            <h1 className="max-w-[640px] text-[44px] leading-[50px] font-extrabold md:text-[64px] md:leading-[68px]">
              Get paid faster and keep clean books — built for contractors.
            </h1>
            <ul className="mt-6 max-w-[560px] space-y-3 text-[18px] leading-[28px] text-secondary">
              <li>Draws, retainage, change orders, and lien waivers are built in, not bolted on.</li>
              <li>PaidUp chases late invoices by text and email, so you don&apos;t have to.</li>
              <li>Your books stay reconciled and ready for your accountant, whether you use them in PaidUp or alongside QuickBooks.</li>
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/signup" className="inline-flex h-12 items-center rounded-[10px] bg-green-600 px-5 text-[15px] font-medium text-white hover:bg-green-700">
                Start launch
              </Link>
              <a href="#offer" className="inline-flex h-12 items-center rounded-[10px] border border-cream-300 bg-white px-5 text-[15px] font-medium">
                See the offer
              </a>
            </div>
            <p className="mt-4 text-[13px] text-mute">Get paid 2× faster in 60 days, or your next 3 months are free. <Link href="/guarantee" className="underline-offset-4 hover:underline">Read the draft terms.</Link></p>
          </div>
          <HeroInvoice />
        </section>

        <section id="offer" className="border-y border-cream-200 bg-white">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-20 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="text-[12px] uppercase tracking-[0.06em] text-mute">PaidUp Pro</p>
              <p className="num mt-3 text-[44px] leading-[50px] font-bold">{moneyWhole(plan.monthlyCents)}<span className="text-[18px] font-semibold text-secondary">/mo</span></p>
              <p className="mt-3 text-[16px] text-secondary">Or {moneyWhole(plan.annualCents)} a year. That is 12 × {moneyWhole(plan.monthlyCents)}, with no extra discount. The {moneyWhole(plan.setupFeeCents)} {plan.setupName.toLowerCase()} is waived on annual and charged at signup on monthly.</p>
              <p className="mt-4 text-[15px]">Onboarding {scarcity.cap} contractors a month.{scarcity.spotsLeft == null ? "" : ` ${scarcity.spotsLeft} spots left this month.`}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/signup" className="inline-flex h-12 items-center rounded-[10px] bg-green-600 px-5 font-medium text-white">Start launch</Link>
                <Link href="/pricing" className="inline-flex h-12 items-center rounded-[10px] border border-cream-300 px-5">Full pricing</Link>
              </div>
            </div>
            <div>
              <h2 className="text-[24px] font-bold">Included at launch</h2>
              <ul className="mt-4 divide-y divide-cream-200 border-y border-cream-200">
                {bonuses.map((bonus) => (
                  <li key={bonus.id} className="flex items-start justify-between gap-6 py-3">
                    <div>
                      <p className="font-medium">{bonus.name}</p>
                      <p className="text-[14px] text-secondary">{bonus.detail}</p>
                    </div>
                    {bonus.valueCents != null ? <p className="num text-[14px]">{moneyWhole(bonus.valueCents)} value</p> : null}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[13px] text-mute">Dollar values show only after they are set. Nothing on this list is a made-up price.</p>
            </div>
          </div>
        </section>
        <section className="border-y border-cream-200">
          <p className="mx-auto max-w-[1200px] px-6 py-6 text-[15px] text-secondary">
            Built for subcontractors, small GCs, remodelers, and dumpster roll-off.
          </p>
        </section>

        <section className="mx-auto grid max-w-[1200px] gap-12 px-6 py-24 md:grid-cols-[0.9fr_1.1fr] md:py-32">
          <div>
            <h2 className="text-[32px] leading-[38px] font-bold">Stop chasing checks.</h2>
            <p className="mt-4 max-w-[520px] text-[18px] leading-[28px] text-secondary">
              PaidUp sends the invoice, follows up, and logs the payment. You stay on the job instead of rewriting the same text on a Sunday night.
            </p>
            <figure className="mt-8">
              <img src="/photos/electrician.jpg" alt="Electrician in a hard hat working inside an open panel" className="aspect-[4/3] w-full rounded-[10px] object-cover" />
              <figcaption className="mt-2 text-[12px] text-mute">Electrician on a service call. Photograph via Unsplash.</figcaption>
            </figure>
          </div>
          <div className="border border-cream-200 bg-white">
            <div className="grid grid-cols-2 border-b border-cream-200 text-[12px] uppercase tracking-[0.06em] text-mute">
              <p className="px-5 py-3">Before</p>
              <p className="border-l border-cream-200 px-5 py-3">With PaidUp</p>
            </div>
            {[
              ["Texting “just checking in” for the third time", "A day-3 note goes out with the pay link"],
              ["A shoebox of who owes what", "Aging, overdue, and days to get paid on one screen"],
              ["Marking a check in a notebook", "Card or ACH lands, the invoice closes, the receipt sends"],
              ["Sunday night sorting the bank export", "Transactions come in categorized, with a review queue"],
            ].map(([before, after]) => (
              <div key={before} className="grid grid-cols-2 border-b border-cream-200 last:border-b-0">
                <p className="px-5 py-4 text-[15px] text-secondary">{before}</p>
                <p className="border-l border-cream-200 px-5 py-4 text-[15px]">{after}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="border-t border-cream-200">
          <div className="mx-auto max-w-[1200px] px-6 py-24 md:py-32">
            <h2 className="text-[32px] leading-[38px] font-bold">Three steps. Then it runs.</h2>
            <ol className="mt-12 divide-y divide-cream-200 border-y border-cream-200">
              {[
                ["01", "Send", "Write the invoice once. Your client gets a link, not a PDF buried in a thread."],
                ["02", "Get paid", "They pay the balance, or part of it, by card or ACH. You can also mark a check paid."],
                ["03", "Autopilot follows up", "If it sits, the sequence writes again. You see every touch."],
              ].map(([n, title, copy]) => (
                <li key={n} className="grid gap-3 py-8 md:grid-cols-[80px_180px_1fr] md:items-baseline">
                  <span className="mono text-[14px] text-mute">{n}</span>
                  <h3 className="text-[24px] leading-[30px] font-bold">{title}</h3>
                  <p className="max-w-[560px] text-secondary">{copy}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-ink text-cream-50">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-24 md:grid-cols-[0.8fr_1.2fr] md:py-32">
            <div>
              <p className="text-[12px] uppercase tracking-[0.06em] text-cream-300">Accounts receivable</p>
              <h2 className="mt-3 text-[32px] leading-[38px] font-bold text-white">The chase, on a schedule.</h2>
              <p className="mt-4 max-w-[420px] text-[16px] leading-6 text-cream-200">
                Default reminders at 3, 7, and 14 days overdue. Polite, specific, and always with the pay link. Change the days if your trade collects slower.
              </p>
            </div>
            <ol className="space-y-0 border-l border-white/20">
              {[
                ["Invoice sent", "Branded page. One link. No login for your client."],
                ["Day 3", "A short heads-up. No pressure."],
                ["Day 7", "Amount, due date, and the pay link again."],
                ["Day 14", "Direct, still polite. You can add a late fee if that add-on is on."],
              ].map(([title, detail]) => (
                <li key={title} className="py-4 pl-6">
                  <p className="font-semibold text-white">{title}</p>
                  <p className="mt-1 text-[15px] text-cream-200">{detail}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] px-6 py-24 md:py-32">
          <h2 className="text-[32px] leading-[38px] font-bold">What you actually get</h2>
          <div className="mt-10 grid border border-cream-200 bg-white md:grid-cols-2">
            {[
              ["Invoices that know the job", "Line items, tax, discounts, due dates, recurring bills, and a PDF."],
              ["Payments in the invoice", "Partial payments, manual checks, receipts, and Stripe webhooks."],
              ["A desk you can read", "Collected, outstanding, overdue, days sales outstanding, aging, and a 30-day forecast."],
              ["Books, lightly", "Bank sync, categories with a confidence score, and a monthly P&L."],
              ["A crew, not a shared login", "Owner and teammate roles. Invites by email. Seats you can add."],
              ["Other tools, on purpose", "Plaid, QuickBooks and the rest of the accounting list, CSV, a REST API, and outbound webhooks."],
            ].map(([title, copy]) => (
              <div key={title} className="border-b border-cream-200 p-6 md:odd:border-r">
                <h3 className="text-[18px] leading-[26px] font-semibold">{title}</h3>
                <p className="mt-2 text-[15px] text-secondary">{copy}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-cream-200">
          <div className="mx-auto max-w-[1200px] px-6 py-24">
            <h2 className="text-[32px] leading-[38px] font-bold">Dumpster and roll-off</h2>
            <p className="mt-4 max-w-[640px] text-[18px] leading-[28px] text-secondary">
              A 10, 15, 20, 30, or 40-yard can is a flat rate for a set number of days and tons. Extra days and the scale ticket bill themselves when the can is picked up. Tires and mattresses are their own fees. Payment is due on delivery.
            </p>
          </div>
        </section>
        <section className="border-t border-cream-200 bg-white">
          <div className="mx-auto max-w-[1200px] px-6 py-24">
            <h2 className="text-[32px] leading-[38px] font-bold">Next to QuickBooks</h2>
            <p className="mt-4 max-w-[720px] text-secondary">Published prices, checked November 30, 2026. PaidUp stays one plan. Nothing here is a guess about a vendor that does not publish a price.</p>
            <div className="mt-8 overflow-hidden border border-cream-200">
              <div className="grid grid-cols-2 text-[12px] uppercase tracking-[0.06em] text-mute">
                <p className="px-5 py-3">QuickBooks Online</p>
                <p className="border-l border-cream-200 px-5 py-3">PaidUp</p>
              </div>
              {[
                ["Simple Start $38, Essentials $85, Plus $140, Advanced $340 a month. Intuit's pricing page.", `${moneyWhole(plan.monthlyCents)} a month, or 12 × that for the year. The launch fee is charged on monthly and waived on annual.`],
                ["AIA-style progress invoices, WIP, and change orders are on Advanced at $340. Intuit's Advanced page for subcontractors.", "Draws, retainage, change orders, and lien waivers are in the plan."],
                ["Retainage, a schedule of values, and G702/G703 are listed as beta in Intuit Enterprise Suite.", "G702/G703-style output and retainage receivable and payable are in the plan."],
                ["Invoice card 2.99%, ACH 1%. QuickBooks Payments rates page.", "Pay links default to bank transfer at $2,500 and up. Stripe's published ACH rate is 0.8% capped at $5."],
                ["Collections are basic reminders.", "Email and text sequences. You approve the first send, then it runs."],
              ].map(([left, right]) => (
                <div key={left} className="grid grid-cols-2 border-t border-cream-200">
                  <p className="px-5 py-4 text-[15px] text-secondary">{left}</p>
                  <p className="border-l border-cream-200 px-5 py-4 text-[15px]">{right}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[13px] text-mute">Sources: quickbooks.intuit.com/pricing, the August 2026 Intuit price-change note, QuickBooks Payments rates, and stripe.com/pricing.</p>
          </div>
        </section>
        <PricingBlock />

        <section id="faq" className="border-t border-cream-200">
          <div className="mx-auto max-w-[1200px] px-6 py-24">
            <h2 className="text-[32px] leading-[38px] font-bold">Questions</h2>
            <div className="mt-8 max-w-[720px] divide-y divide-cream-200 border-y border-cream-200">
              {faqs.map((item) => (
                <details key={item.q} className="group py-4">
                  <summary className="cursor-pointer list-none text-[18px] leading-[26px] font-semibold">{item.q}</summary>
                  <p className="mt-3 text-secondary">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-cream-200">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-end justify-between gap-6 px-6 py-20">
            <h2 className="max-w-[640px] text-[32px] leading-[38px] font-bold">Open the books. Send the invoice today.</h2>
            <Link href="/signup" className="inline-flex h-12 items-center rounded-[10px] bg-green-600 px-5 font-medium text-white hover:bg-green-700">
              Start launch
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

export function PricingBlock() {
  const plan = planCatalog();
  const addons = addonCatalog();
  const scarcity = scarcityCopy();
  const bonuses = bonusStack();
  return (
    <section id="pricing" className="border-t border-cream-200 bg-white">
      <div className="mx-auto max-w-[1200px] px-6 py-24">
        <h2 className="text-[32px] leading-[38px] font-bold">Pricing</h2>
        <p className="mt-3 max-w-[640px] text-secondary">Onboarding {scarcity.cap} contractors a month.{scarcity.spotsLeft == null ? "" : ` ${scarcity.spotsLeft} spots left this month.`}</p>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="rounded-[16px] border border-cream-200 p-6">
            <p className="text-[14px] text-secondary">PaidUp Pro, monthly</p>
            <p className="num mt-2 text-[44px] leading-[50px] font-bold">{moneyWhole(plan.monthlyCents)}<span className="text-[18px] font-semibold text-secondary">/mo</span></p>
            <p className="mt-3 text-[15px] text-secondary">{moneyWhole(plan.setupFeeCents)} {plan.setupName.toLowerCase()} charged at signup.</p>
            <Link href="/signup" className="mt-6 flex h-11 w-full items-center justify-center rounded-[10px] bg-green-600 px-5 text-[15px] font-medium text-white">Start launch</Link>
          </div>
          <div className="rounded-[16px] border border-cream-200 p-6">
            <p className="text-[14px] text-secondary">PaidUp Pro, annual</p>
            <p className="num mt-2 text-[44px] leading-[50px] font-bold">{moneyWhole(plan.annualCents)}<span className="text-[18px] font-semibold text-secondary">/yr</span></p>
            <p className="mt-3 text-[15px] text-secondary">12 × {moneyWhole(plan.monthlyCents)}. No extra discount. Launch fee waived.</p>
            <Link href="/signup" className="mt-6 flex h-11 w-full items-center justify-center rounded-[10px] border border-cream-300 px-5 text-[15px] font-medium">Start launch, annual</Link>
          </div>
        </div>
        <h3 className="mt-10 text-[18px] font-semibold">Included</h3>
        <ul className="mt-4 divide-y divide-cream-200 border-y border-cream-200">
          {bonuses.map((bonus) => (
            <li key={bonus.id} className="flex items-start justify-between gap-6 py-4">
              <div>
                <p className="font-medium">{bonus.name}</p>
                <p className="mt-1 text-[14px] text-secondary">{bonus.detail}</p>
              </div>
              {bonus.valueCents != null ? <p className="num">{moneyWhole(bonus.valueCents)} value</p> : null}
            </li>
          ))}
        </ul>
        <h3 className="mt-10 text-[18px] font-semibold">Still optional</h3>
        <ul className="mt-4 divide-y divide-cream-200 border-y border-cream-200">
          {addons.map((addon) => (
            <li key={addon.id} className="flex items-start justify-between gap-6 py-4">
              <div>
                <p className="font-medium">{addon.name}</p>
                <p className="mt-1 text-[14px] text-secondary">{addon.detail}</p>
              </div>
              <p className="num">{moneyWhole(addon.monthlyCents)}/mo</p>
            </li>
          ))}
        </ul>
        <div className="mt-10 rounded-[16px] border border-cream-200 p-6">
          <p className="text-[14px] text-secondary">PaidUp Done-For-You</p>
          <p className="num mt-2 text-[36px] font-bold">{moneyWhole(plan.dfyMonthlyCents)}<span className="text-[18px] font-semibold text-secondary">/mo</span></p>
          <p className="mt-3 max-w-[560px] text-[15px] text-secondary">We run collections and the books. Apply, and we book the call. This is not a self-serve checkout.</p>
          <Link href="/done-for-you" className="mt-6 inline-flex h-11 items-center rounded-[10px] border border-cream-300 px-5">Book a call</Link>
        </div>
      </div>
    </section>
  );
}
