"use client";

import { useEffect, useState } from "react";
import { StatusPill } from "@/components/ui";

export function HeroInvoice() {
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setPaid(true);
      return;
    }
    const timer = window.setTimeout(() => setPaid(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="relative">
      <div className="rounded-[16px] border border-cream-200 bg-white p-6 shadow-[var(--shadow-card)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Invoice</p>
            <p className="mono mt-1 text-[14px]">INV-1048</p>
          </div>
          <StatusPill status={paid ? "PAID" : "DUE"} />
        </div>
        <p className="mt-6 text-[15px] text-secondary">Northfield Contracting</p>
        <p className="mt-1 text-[18px] leading-[26px] font-semibold">Kitchen rough-in, Maple Ridge</p>
        <div className="mt-6 flex items-end justify-between border-t border-cream-200 pt-4">
          <p className="text-[13px] text-mute">Due Nov 18</p>
          <p className="num text-[32px] leading-[38px] font-semibold">$4,280.00</p>
        </div>
      </div>
      <div
        className={`absolute -bottom-5 left-6 right-6 rounded-[10px] border border-cream-200 bg-cream-50 px-4 py-3 shadow-[var(--shadow-card)] transition-opacity ${paid ? "opacity-100" : "opacity-0"}`}
      >
        <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Notification</p>
        <p className="mt-1 text-[15px]">
          Payment received · <span className="num font-medium">$4,280.00</span>
        </p>
      </div>
    </div>
  );
}
