import Link from "next/link";
import { Logo } from "@/components/logo";

export function AuthFrame({ title, lede, children }: { title: string; lede: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-cream-50 lg:grid-cols-[440px_1fr]">
      <aside className="flex flex-col overflow-hidden bg-ink pt-8 text-cream-50 lg:min-h-screen">
        <div className="px-8">
          <Link href="/" className="block w-fit"><Logo tone="cream" height={32} /></Link>
          <p className="mt-12 max-w-[340px] text-[20px] leading-[30px] font-semibold">Invoices, payments, and follow-ups for contractors who would rather be on the job.</p>
          <p className="mt-4 max-w-[340px] text-[14px] leading-5 text-cream-200">7-day free trial. The setup fee is added to your first invoice.</p>
        </div>
        {/* Wider than the panel on purpose: it bleeds off the right edge. */}
        <div className="mt-auto hidden pt-12 pb-12 pl-8 lg:block">
          <img
            src="/marketing/dashboard-crop.png"
            alt="PaidUp dashboard showing outstanding invoices and cash collected"
            className="w-[528px] max-w-none rounded-[10px] border border-white/10 shadow-[0_24px_48px_rgba(0,0,0,0.35),0_4px_12px_rgba(0,0,0,0.25)]"
          />
        </div>
      </aside>
      <main className="flex items-center px-6 py-16 lg:px-16">
        <div className="w-full max-w-[420px]">
          <h1 className="text-[32px] leading-[38px] font-bold">{title}</h1>
          <p className="mt-3 text-secondary">{lede}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
