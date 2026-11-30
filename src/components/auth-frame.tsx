import Link from "next/link";
import { Logo } from "@/components/logo";

export function AuthFrame({ title, lede, children }: { title: string; lede: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-cream-50 lg:grid-cols-[420px_1fr]">
      <aside className="flex flex-col justify-between bg-ink px-8 py-8 text-cream-50">
        <Link href="/"><Logo tone="cream" height={32} /></Link>
        <p className="max-w-[280px] text-[18px] leading-7">Invoices, payments and follow-ups for contractors who would rather be on the job.</p>
        <p className="text-[13px] text-cream-300">7-day trial. Setup fee on the first invoice, not today.</p>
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
