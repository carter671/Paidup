"use client";

import { useMemo, useState } from "react";
import { money } from "@/lib/format";
import type { Addon } from "@/lib/plans";
import { startBillingCheckout } from "@/server/actions";

export function UpgradeForm({
  planCents,
  trialDays,
  seatsIncluded,
  addons,
  initial,
  initialSeats,
  stripeReady,
}: {
  planCents: number;
  trialDays: number;
  seatsIncluded: number;
  addons: Addon[];
  initial: string[];
  initialSeats: number;
  stripeReady: boolean;
}) {
  const [picked, setPicked] = useState(initial);
  const [seats, setSeats] = useState(initialSeats);
  const lines = useMemo(() => {
    return addons.map((addon) => {
      const on = picked.includes(addon.id);
      const qty = addon.id === "extra_seats" ? Math.max(0, seats) : 1;
      return { ...addon, on, qty, amount: on ? addon.monthlyCents * qty : 0 };
    });
  }, [addons, picked, seats]);
  const total = planCents + lines.reduce((sum, line) => sum + line.amount, 0);

  return (
    <form action={async (formData) => { await startBillingCheckout(formData); }} className="rounded-[10px] border border-cream-200 bg-white">
      <div className="flex items-end justify-between border-b border-cream-200 px-5 py-4">
        <div>
          <h2 className="text-[18px] font-semibold">PaidUp</h2>
          <p className="text-[14px] text-secondary">{money(planCents)} / month after {trialDays} days. {seatsIncluded} seats included.</p>
        </div>
        <p className="num text-[20px] font-semibold">{money(planCents)}</p>
      </div>
      <ul>
        {lines.map((addon) => (
          <li key={addon.id} className="flex items-center gap-3 border-b border-cream-200 px-5 py-4">
            <input
              type="checkbox"
              name="addon"
              value={addon.id}
              checked={addon.on}
              onChange={(event) => {
                setPicked(event.target.checked ? [...picked, addon.id] : picked.filter((id) => id !== addon.id));
              }}
              className="self-start mt-1"
            />
            <div className="flex-1">
              <p className="font-medium">{addon.name}</p>
              <p className="text-[14px] text-secondary">{addon.detail}</p>
            </div>
            {addon.id === "extra_seats" ? (
              <label className="flex items-center gap-2 text-[13px] text-secondary">
                <span className="sr-only">Number of extra seats</span>
                <input
                  name="seats"
                  type="number"
                  min={0}
                  value={seats}
                  disabled={!addon.on}
                  onChange={(event) => setSeats(Number(event.target.value || 0))}
                  className="num h-11 w-20 rounded-[10px] border border-cream-300 bg-white px-3 text-[15px] text-ink disabled:bg-cream-50 disabled:text-mute"
                />
                seats
              </label>
            ) : null}
            <p className={`num min-w-[150px] text-right text-[14px] ${addon.on ? "text-ink" : "text-mute"}`}>
              {addon.id === "extra_seats" && addon.on
                ? `${addon.qty} × ${money(addon.monthlyCents)} = ${money(addon.amount)}`
                : `${money(addon.monthlyCents)}${addon.unit ? ` / ${addon.unit.replace(" / month", "")}` : ""}`}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
        <p className="font-medium">Monthly total</p>
        <p className="num text-[20px] font-semibold">{money(total)}</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 px-5 py-4">
        <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">
          {stripeReady ? "Continue" : "Update plan"}
        </button>
      </div>
    </form>
  );
}
