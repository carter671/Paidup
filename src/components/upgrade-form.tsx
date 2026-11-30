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
          <li key={addon.id} className="flex items-start gap-3 border-b border-cream-200 px-5 py-4">
            <input
              type="checkbox"
              name="addon"
              value={addon.id}
              checked={addon.on}
              onChange={(event) => {
                setPicked(event.target.checked ? [...picked, addon.id] : picked.filter((id) => id !== addon.id));
              }}
              className="mt-1"
            />
            <div className="flex-1">
              <p className="font-medium">{addon.name}</p>
              <p className="text-[14px] text-secondary">{addon.detail}</p>
            </div>
            <p className="num text-[14px]">
              {addon.id === "extra_seats" && addon.on ? `${addon.qty} × ${money(addon.monthlyCents)} = ${money(addon.amount)}` : money(addon.on ? addon.monthlyCents : 0)}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
        <p className="font-medium">Monthly total</p>
        <p className="num text-[20px] font-semibold">{money(total)}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <label className="text-[14px]">
          Extra seats
          <input
            name="seats"
            type="number"
            min={0}
            value={seats}
            onChange={(event) => setSeats(Number(event.target.value || 0))}
            className="num ml-2 h-11 w-20 rounded-[10px] border border-cream-300 px-2"
          />
        </label>
        <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">
          {stripeReady ? "Continue" : "Update plan"}
        </button>
      </div>
    </form>
  );
}
