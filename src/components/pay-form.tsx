"use client";

import { useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Button } from "@/components/ui";
import { money } from "@/lib/format";
import { createPayIntent, recordTestPayment } from "@/server/actions";
import { preferAch, processingFeeNote } from "@/lib/collections";

export function PayForm({
  token,
  balanceCents,
  suggestedCents,
  publishableKey,
  canCharge,
  demoPay,
  business,
  email,
  phone,
}: {
  token: string;
  balanceCents: number;
  suggestedCents: number;
  publishableKey: string | null;
  canCharge: boolean;
  demoPay: boolean;
  business: string;
  email: string;
  phone: string | null;
}) {
  const [method, setMethod] = useState<"CARD" | "ACH">(preferAch(balanceCents) ? "ACH" : "CARD");
  const [amount, setAmount] = useState(formatAmount(suggestedCents / 100));
  const [secret, setSecret] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const cents = Math.round(Number(amount.replace(/,/g, "")) * 100);
  const ready = canCharge && Boolean(publishableKey);

  if (secret && publishableKey) {
    return (
      <Elements stripe={loadStripe(publishableKey)} options={{ clientSecret: secret }}>
        <Confirm label={`Pay ${money(cents)}`} />
      </Elements>
    );
  }

  if (!ready && !demoPay) {
    return (
      <div className="space-y-2 text-[15px]">
        <p>Online payment isn't set up yet. Contact {business}{phone ? ` at ${phone}` : ""}{email ? ` or ${email}` : ""}.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <label className="block text-[14px]">
        Amount
        <span className="relative mt-2 block">
          <span className="num pointer-events-none absolute inset-y-0 left-3 flex items-center text-[15px] text-mute" aria-hidden="true">$</span>
          <input
            className="num h-11 w-full rounded-[10px] border border-cream-300 bg-white pr-3 pl-7 text-[15px] outline-none focus:border-ink"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value.replace(/[^0-9.,]/g, ""))}
            onBlur={() => {
              const value = Number(amount.replace(/,/g, ""));
              if (Number.isFinite(value)) setAmount(formatAmount(value));
            }}
          />
        </span>
      </label>
      <p className="text-[13px] text-mute">Balance {money(balanceCents)}. You can pay part of it.</p>
      <p className="text-[13px] text-secondary">{processingFeeNote(balanceCents)}</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Payment method">
        {(["CARD", "ACH"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setMethod(option)}
            className={`h-11 rounded-[10px] border text-[14px] ${method === option ? "border-green-700 bg-green-50 text-green-800" : "border-cream-300 bg-white"}`}
          >
            {option === "CARD" ? "Card" : "Bank account"}
          </button>
        ))}
      </div>
      {notice ? <p className="text-[14px] text-secondary">{notice}</p> : null}
      <Button
        type="button"
        className="w-full"
        onClick={async () => {
          setNotice(null);
          if (ready) {
            const result = await createPayIntent(token, cents);
            if ("error" in result && result.error) setNotice("Online payment isn't set up yet. Contact " + business + ".");
            else if ("clientSecret" in result && result.clientSecret) setSecret(result.clientSecret);
            return;
          }
          await recordTestPayment(token, cents, method);
        }}
      >
        Pay {money(Number.isFinite(cents) ? cents : 0)}
      </Button>
    </div>
  );
}

function Confirm({ label }: { label: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!stripe || !elements) return;
        const result = await stripe.confirmPayment({ elements, confirmParams: { return_url: window.location.href } });
        if (result.error) setError(result.error.message || "The payment didn't go through.");
      }}
    >
      <PaymentElement />
      {error ? <p className="text-[14px] text-secondary">{error}</p> : null}
      <Button type="submit" className="w-full">{label}</Button>
    </form>
  );
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}
