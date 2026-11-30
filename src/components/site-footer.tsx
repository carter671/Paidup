import Link from "next/link";
import { Logo } from "@/components/logo";

export function SiteHeader() {
  return (
    <header className="border-b border-cream-200">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6">
        <Link href="/" aria-label="PaidUp home">
          <Logo height={32} />
        </Link>
        <nav className="hidden items-center gap-6 text-[14px] text-secondary md:flex">
          <a href="/#how">How it works</a>
          <a href="/pricing">Pricing</a>
          <a href="/#faq">FAQ</a>
          <Link href="/login">Sign in</Link>
        </nav>
        <Link href="/signup" className="inline-flex h-10 items-center rounded-[10px] bg-green-600 px-4 text-[14px] font-medium text-white hover:bg-green-700">
          Start launch
        </Link>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-cream-200">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-16 md:grid-cols-4">
        <div>
          <Logo height={28} />
          <p className="mt-4 max-w-[240px] text-[14px] leading-5 text-secondary">
            Invoices, payments, and follow-ups for people who work with their hands.
          </p>
        </div>
        <div>
          <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Product</p>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><a href="/#how">How it works</a></li>
            <li><Link href="/pricing">Pricing</Link></li>
            <li><Link href="/signup">Start launch</Link></li>
            <li><Link href="/guarantee">Guarantee</Link></li>
            <li><Link href="/done-for-you">Done-For-You</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Legal</p>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link href="/legal/terms">Terms</Link></li>
            <li><Link href="/legal/privacy">Privacy</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Contact</p>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link href="/contact">Write to us</Link></li>
            <li><a href="mailto:hello@paidup.example">hello@paidup.example</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-cream-200">
        <p className="mx-auto max-w-[1200px] px-6 py-4 text-[13px] text-mute">
          Invoices, payments, and follow-ups for service businesses.
        </p>
      </div>
    </footer>
  );
}
