import Link from "next/link";
import { Logo } from "@/components/logo";

export function AuthFrame({ title, lede, children }: { title: string; lede: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-cream-50 lg:grid-cols-[440px_1fr]">
      <aside className="flex flex-col gap-8 bg-ink px-8 py-8 text-cream-50">
        <Link href="/" className="w-fit"><Logo tone="cream" height={32} /></Link>
        <div className="max-w-[320px]">
          <p className="text-[18px] leading-7">Invoices, payments, and follow-ups for contractors who would rather be on the job.</p>
          <img
            src="/marketing/dashboard-crop.png"
            alt="PaidUp dashboard showing outstanding invoices and cash collected"
            className="mt-6 w-full rounded-[10px] border border-white/10"
          />
          <p className="mt-6 text-[14px] leading-5 text-cream-200">7-day free trial. The setup fee is added to your first invoice.</p>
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
