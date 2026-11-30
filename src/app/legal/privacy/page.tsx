import { SiteFooter, SiteHeader } from "@/components/site-footer";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <div className="bg-cream-50">
      <SiteHeader />
      <main className="mx-auto max-w-[720px] px-6 py-16">
        <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Draft, not legal advice</p>
        <h1 className="mt-2 text-[44px] leading-[50px] font-bold">Privacy</h1>
        <div className="mt-6 space-y-4 text-[16px] leading-6 text-secondary">
          <p>PaidUp stores account details, client records, invoices, payments, bank transactions you import or sync, and logs of emails and AI usage. Bank and accounting tokens are encrypted at rest.</p>
          <p>AI requests use one PaidUp-owned key. Customer content needed to write a reminder, category, or brief is sent to that provider. Usage is logged per workspace.</p>
          <p>A production privacy policy, DPA, and subprocessors list still need counsel before this is offered to real businesses.</p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
