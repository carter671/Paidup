import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-footer";
import { HeroInvoice } from "@/components/hero-invoice";
import { addonCatalog, planCatalog } from "@/lib/plans";
import { money } from "@/lib/format";

const faqs = [
  {
    q: "When does the setup fee hit?",
    a: "Not up front. The 7-day trial starts when you create the workspace. The one-time setup fee is added to the first invoice after the trial converts, together with the $199 monthly plan.",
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
  const addons = addonCatalog();
  return (
    <div className="bg-cream-50 text-ink">
      <SiteHeader />
      <main>
        <section className="mx-auto grid max-w-[1200px] items-center gap-16 px-6 py-24 md:grid-cols-[1.1fr_0.9fr] md:py-32">
          <div>
            <h1 className="max-w-[640px] text-[44px] leading-[50px] font-extrabold md:text-[64px] md:leading-[68px]">
              Get paid without chasing it.
            </h1>
            <p className="mt-6 max-w-[560px] text-[18px] leading-[28px] text-secondary">
              Invoices, payments and follow-ups on autopilot for contractors and service businesses.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/signup" className="inline-flex h-12 items-center rounded-[10px] bg-green-600 px-5 text-[15px] font-medium text-white hover:bg-green-700">
                Start free trial
              </Link>
              <a href="#how" className="inline-flex h-12 items-center rounded-[10px] border border-cream-300 bg-white px-5 text-[15px] font-medium">
                See how it works
              </a>
            </div>
            <p className="mt-4 text-[13px] text-mute">{plan.trialDays} days free. Card collected only when you decide to continue.</p>
          </div>
          <HeroInvoice />
        </section>

        <section className="border-y border-cream-200">
          <p className="mx-auto max-w-[1200px] px-6 py-6 text-[15px] text-secondary">
            Built for plumbers, electricians, HVAC, landscapers, remodelers.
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
              Start free trial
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
  return (
    <section id="pricing" className="border-t border-cream-200 bg-white">
      <div className="mx-auto max-w-[1200px] px-6 py-24">
        <h2 className="text-[32px] leading-[38px] font-bold">Pricing</h2>
        <p className="mt-3 max-w-[640px] text-secondary">One plan. A trial. A setup fee that waits until the trial converts.</p>
        <div className="mt-10 overflow-hidden border border-cream-200">
          <table className="w-full text-left text-[15px]">
            <thead className="bg-cream-50 text-[12px] uppercase tracking-[0.06em] text-mute">
              <tr>
                <th className="px-4 py-3 font-medium"> </th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium">When it bills</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-cream-200">
                <td className="px-4 py-4 font-semibold">PaidUp</td>
                <td className="num px-4 py-4">{money(plan.monthlyCents)} / month</td>
                <td className="px-4 py-4 text-secondary">After the {plan.trialDays}-day trial</td>
              </tr>
              <tr className="border-t border-cream-200">
                <td className="px-4 py-4 font-semibold">Setup</td>
                <td className="num px-4 py-4">{money(plan.setupFeeCents)} once</td>
                <td className="px-4 py-4 text-secondary">On the first invoice, with the plan. Not up front.</td>
              </tr>
              <tr className="border-t border-cream-200">
                <td className="px-4 py-4 font-semibold">Trial</td>
                <td className="num px-4 py-4">{plan.trialDays} days</td>
                <td className="px-4 py-4 text-secondary">Starts when the workspace is created. Includes the add-ons so you can try them.</td>
              </tr>
              {addons.map((addon) => (
                <tr key={addon.id} className="border-t border-cream-200">
                  <td className="px-4 py-4">
                    <p className="font-medium">{addon.name}</p>
                    <p className="mt-1 text-[13px] text-secondary">{addon.detail}</p>
                  </td>
                  <td className="num px-4 py-4 align-top">{money(addon.monthlyCents)}{addon.unit ? ` / ${addon.unit}` : " / month"}</td>
                  <td className="px-4 py-4 align-top text-secondary">Optional. Stripe price ids are env-configured.</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[13px] text-mute">Included seats: {plan.seatsIncluded}. Amounts above are the defaults; override them with the PAIDUP_* env vars.</p>
      </div>
    </section>
  );
}
