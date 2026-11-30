"use client";

import { useMemo, useState } from "react";
import { money, moneyWhole } from "@/lib/format";
import type { Addon } from "@/lib/plans";
import { startBillingCheckout } from "@/server/actions";

export function UpgradeForm({
  planCents,
  setupCents,
  setupName,
  seatsIncluded,
  addons,
  initial,
  initialSeats,
  initialInterval,
  launchCharged,
  stripeReady,
}: {
  planCents: number;
  setupCents: number;
  setupName: string;
  seatsIncluded: number;
  addons: Addon[];
  initial: string[];
  initialSeats: number;
  initialInterval: "month" | "year";
  launchCharged: boolean;
  stripeReady: boolean;
}) {
  const [interval, setInterval] = useState<"month" | "year">(initialInterval);
  const [picked, setPicked] = useState<string[]>(initial.filter((id) => id === "extra_seats" || id === "white_label"));
  const [seats, setSeats] = useState(initialSeats);
  const extra = useMemo(() => {
    return addons.reduce((sum, addon) => {
      if (!picked.includes(addon.id)) return sum;
      const qty = addon.id === "extra_seats" ? Math.max(1, seats) : 1;
      return sum + addon.monthlyCents * qty;
    }, 0);
  }, [addons, picked, seats]);
  const planDue = interval === "year" ? (planCents + extra) * 12 : planCents + extra;
  const launch = interval === "year" || launchCharged ? 0 : setupCents;
  const due = planDue + launch;

  return (
    <form action={async (formData) => { await startBillingCheckout(formData); }} className="rounded-[10px] border border-cream-200 bg-white">
      <input type="hidden" name="interval" value={interval} />
      <div className="border-b border-cream-200 px-5 py-4">
        <h2 className="text-[18px] font-semibold">PaidUp Pro</h2>
        <p className="text-[14px] text-secondary">{seatsIncluded} seats included. Accountant seats are free. Annual is 12 × {moneyWhole(planCents)}, with no extra discount.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {(["month", "year"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setInterval(option)}
              className={`rounded-[10px] border px-4 py-3 text-left ${interval === option ? "border-green-700 bg-green-50" : "border-cream-300 bg-white"}`}
            >
              <p className="font-medium">{option === "month" ? "Monthly" : "Annual"}</p>
              <p className="num mt-1 text-[20px] font-semibold">{option === "month" ? money(planCents) : money(planCents * 12)}</p>
              <p className="text-[13px] text-secondary">{option === "month" ? `${setupName} of ${money(setupCents)} due today` : "Launch fee waived"}</p>
            </button>
          ))}
        </div>
      </div>
      <ul>
        {addons.map((addon) => {
          const on = picked.includes(addon.id);
          return (
            <li key={addon.id} className="flex items-center gap-3 border-b border-cream-200 px-5 py-4">
              <input
                type="checkbox"
                name="addon"
                value={addon.id}
                checked={on}
                onChange={(event) => setPicked(event.target.checked ? [...picked, addon.id] : picked.filter((id) => id !== addon.id))}
              />
              <div className="flex-1">
                <p className="font-medium">{addon.name}</p>
                <p className="text-[14px] text-secondary">{addon.detail}</p>
              </div>
              {addon.id === "extra_seats" ? (
                <input name="seats" type="number" min={0} value={seats} disabled={!on} onChange={(event) => setSeats(Number(event.target.value || 0))} className="num h-11 w-20 rounded-[10px] border border-cream-300 px-3 disabled:bg-cream-50" />
              ) : null}
              <p className={`num text-[14px] ${on ? "" : "text-mute"}`}>{money(addon.monthlyCents)}/mo</p>
            </li>
          );
        })}
      </ul>
      <div className="space-y-2 border-b border-cream-200 px-5 py-4 text-[14px]">
        <div className="flex justify-between"><span>{interval === "year" ? "Annual plan" : "This month"}</span><span className="num">{money(planDue)}</span></div>
        <div className="flex justify-between"><span>{setupName}</span><span className="num">{interval === "year" ? "Waived" : launchCharged ? "Already charged" : money(setupCents)}</span></div>
        <div className="flex justify-between text-[18px] font-semibold"><span>Due today</span><span className="num">{money(due)}</span></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <p className="text-[13px] text-mute">{stripeReady ? "Card checkout opens next." : "This demo records the plan. No card is charged."}</p>
        <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">Start launch</button>
      </div>
    </form>
  );
}
