import Link from "next/link";
import { cn } from "@/lib/cn";

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "tertiary";
  size?: "md" | "hero";
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 text-[15px] font-medium transition-colors disabled:opacity-50",
        size === "hero" ? "h-12 px-5" : "h-11 px-5",
        variant === "primary" && "rounded-[10px] bg-green-600 text-white hover:bg-green-700",
        variant === "secondary" && "rounded-[10px] border border-cream-300 bg-white text-ink hover:bg-cream-50",
        variant === "tertiary" && "h-auto rounded-none bg-transparent px-0 text-ink underline-offset-4 hover:underline",
        className,
      )}
      {...props}
    />
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
}: {
  href: string;
  variant?: "primary" | "secondary" | "tertiary";
  size?: "md" | "hero";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center justify-center gap-2 text-[15px] font-medium transition-colors",
        size === "hero" ? "h-12 px-5" : "h-11 px-5",
        variant === "primary" && "rounded-[10px] bg-green-600 text-white hover:bg-green-700",
        variant === "secondary" && "rounded-[10px] border border-cream-300 bg-white text-ink hover:bg-cream-50",
        variant === "tertiary" && "h-auto px-0 text-ink underline-offset-4 hover:underline",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-[13px] font-medium text-secondary">{label}</span>
      {children}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-11 w-full rounded-[10px] border border-cream-300 bg-white px-3 text-[15px] text-ink outline-none placeholder:text-mute focus:border-ink",
        props.className,
      )}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-28 w-full rounded-[10px] border border-cream-300 bg-white px-3 py-2 text-[15px] text-ink outline-none focus:border-ink",
        props.className,
      )}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "select-chevron h-11 w-full appearance-none rounded-[10px] border border-cream-300 bg-white pr-10 pl-3 text-[15px] text-ink outline-none focus:border-ink",
        props.className,
      )}
    />
  );
}

const STATUS: Record<string, string> = {
  PAID: "bg-green-100 text-green-800",
  Paid: "bg-green-100 text-green-800",
  PARTIAL: "bg-due-bg text-due",
  OVERDUE: "bg-overdue-bg text-overdue",
  SENT: "bg-sent-bg text-sent",
  VIEWED: "bg-sent-bg text-sent",
  DRAFT: "bg-cream-100 text-secondary",
  DUE: "bg-due-bg text-due",
  VOID: "bg-cream-100 text-mute",
};

export function StatusPill({ status, audience = "app" }: { status: string; audience?: "app" | "client" }) {
  const pastDue = audience === "client" && status === "OVERDUE";
  const label = pastDue ? "Past due" : status.slice(0, 1) + status.slice(1).toLowerCase();
  const tone = pastDue ? STATUS.DUE : STATUS[status] || STATUS.DRAFT;
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[12px] font-medium leading-4", tone)}>
      {label}
    </span>
  );
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-[10px] border border-cream-200 bg-white shadow-[var(--shadow-card)]", className)}>
      {children}
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  lede,
  action,
}: {
  eyebrow?: string;
  title: string;
  lede?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? <p className="mb-2 text-[12px] uppercase tracking-[0.06em] text-mute">{eyebrow}</p> : null}
        <h1 className="text-[32px] leading-[38px] font-bold">{title}</h1>
        {lede ? <p className="mt-2 max-w-[640px] text-secondary">{lede}</p> : null}
      </div>
      {action}
    </div>
  );
}
