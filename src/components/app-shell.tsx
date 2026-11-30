"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BookOpen, ClipboardList, CreditCard, FileText, HardHat, LayoutDashboard, LogOut, MessageSquare, PieChart, Plug, Scale, Settings, Users } from "lucide-react";
import { Logo } from "@/components/logo";
import { signOutAction } from "@/server/sign-out";
import { cn } from "@/lib/cn";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/estimates", label: "Estimates", icon: ClipboardList },
  { href: "/invoices", label: "Invoices", icon: FileText },
  { href: "/collections", label: "Collections", icon: MessageSquare },
  { href: "/liens", label: "Liens", icon: Scale },
  { href: "/jobs", label: "Jobs", icon: HardHat },
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/reports", label: "Reports", icon: PieChart },
  { href: "/books", label: "Books", icon: BookOpen },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/integrations", label: "Integrations", icon: Plug },
];

const account = [
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/billing", label: "Upgrade", icon: CreditCard },
];

export function AppShell({
  workspace,
  role,
  demo,
  banner,
  workspaces,
  currentId,
  switchTo,
  children,
}: {
  workspace: string;
  role: string;
  demo: boolean;
  banner?: string | null;
  workspaces: { id: string; name: string }[];
  currentId: string;
  switchTo: (workspaceId: string) => Promise<unknown>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="grid min-h-screen lg:grid-cols-[232px_1fr]">
        <aside className="flex flex-col border-b border-cream-200 bg-white lg:min-h-screen lg:border-r lg:border-b-0">
          <div className="flex h-16 items-center px-5">
            <Link href="/dashboard" aria-label="PaidUp"><Logo height={28} /></Link>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 lg:block lg:flex-1 lg:space-y-1">
            {links.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative flex items-center gap-2 rounded-[8px] px-3 py-2 text-[14px]",
                    active ? "bg-green-50 text-green-700" : "text-secondary hover:bg-cream-50 hover:text-ink",
                  )}
                >
                  {active ? <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-green-700" /> : null}
                  <Icon size={18} strokeWidth={1.5} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-4 space-y-1 border-t border-cream-200 px-3 py-4">
            {account.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative flex items-center gap-2 rounded-[8px] px-3 py-2 text-[14px]",
                    active ? "bg-green-50 text-green-700" : "text-secondary hover:bg-cream-50 hover:text-ink",
                  )}
                >
                  {active ? <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-green-700" /> : null}
                  <Icon size={18} strokeWidth={1.5} />
                  {item.label}
                </Link>
              );
            })}
            <form action={signOutAction}>
              <button className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[14px] text-secondary hover:bg-cream-50 hover:text-ink" type="submit">
                <LogOut size={18} strokeWidth={1.5} />
                Sign out
              </button>
            </form>
          </div>
        </aside>
        <div>
          <header className="flex h-16 items-center justify-between border-b border-cream-200 bg-white px-6">
            <div>
              {workspaces.length > 1 ? (
                <form action={async (formData) => { await switchTo(String(formData.get("workspaceId") || "")); }} className="flex items-center gap-2">
                  <select
                    name="workspaceId"
                    aria-label="Business"
                    defaultValue={currentId}
                    className="select-chevron h-9 max-w-[220px] appearance-none rounded-[8px] border border-cream-300 bg-white pr-8 pl-2 text-[14px] font-medium"
                  >
                    {workspaces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                  <button type="submit" className="h-9 rounded-[8px] border border-cream-300 px-3 text-[13px]">Switch</button>
                </form>
              ) : <p className="text-[14px] font-medium">{workspace}</p>}
              <p className="text-[12px] text-mute">{role.charAt(0) + role.slice(1).toLowerCase()}</p>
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
