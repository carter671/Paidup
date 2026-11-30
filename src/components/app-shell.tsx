import Link from "next/link";
import { Logo } from "@/components/logo";
import { signOutAction } from "@/server/sign-out";

const links = [
  ["/dashboard", "Dashboard"],
  ["/invoices", "Invoices"],
  ["/clients", "Clients"],
  ["/books", "Books"],
  ["/activity", "Activity"],
  ["/integrations", "Integrations"],
];

export function AppShell({
  workspace,
  role,
  demo,
  banner,
  children,
}: {
  workspace: string;
  role: string;
  demo: boolean;
  banner?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="grid min-h-screen lg:grid-cols-[220px_1fr]">
        <aside className="border-b border-cream-200 bg-white lg:border-r lg:border-b-0">
          <div className="flex h-16 items-center px-5">
            <Link href="/dashboard" aria-label="PaidUp"><Logo height={28} /></Link>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-4 lg:block lg:space-y-1">
            {links.map(([href, label]) => (
              <Link key={href} href={href} className="block rounded-[6px] px-3 py-2 text-[14px] text-secondary hover:bg-cream-50 hover:text-ink">
                {label}
              </Link>
            ))}
          </nav>
          <div className="hidden px-3 pb-6 lg:block">
            <Link href="/settings" className="block rounded-[6px] px-3 py-2 text-[14px] text-secondary hover:bg-cream-50">Settings</Link>
            <Link href="/billing" className="block rounded-[6px] px-3 py-2 text-[14px] text-secondary hover:bg-cream-50">Upgrade</Link>
            <form action={signOutAction}>
              <button className="px-3 py-2 text-left text-[14px] text-secondary hover:text-ink" type="submit">Sign out</button>
            </form>
          </div>
        </aside>
        <div>
          <header className="flex h-16 items-center justify-between border-b border-cream-200 bg-white px-6">
            <div>
              <p className="text-[14px] font-medium">{workspace}</p>
              <p className="text-[12px] text-mute">{role.toLowerCase()}</p>
            </div>
            {demo ? <span className="rounded-full bg-cream-100 px-2 py-1 text-[12px] text-secondary">Demo data</span> : null}
          </header>
          {banner ? <p className="border-b border-due-bg bg-due-bg px-6 py-2 text-[14px] text-due">{banner}</p> : null}
          <div className="px-6 py-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
