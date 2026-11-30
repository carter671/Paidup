"use client";

import { useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Button } from "@/components/ui";
import { money } from "@/lib/format";
import { createPayIntent, recordTestPayment } from "@/server/actions";

export function PayForm({
  token,
  balanceCents,
  suggestedCents,
  publishableKey,
  canCharge,
}: {
  token: string;
  balanceCents: number;
  suggestedCents: number;
  publishableKey: string | null;
  canCharge: boolean;
}) {
  const [amount, setAmount] = useState((suggestedCents / 100).toFixed(2));
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cents = Math.round(Number(amount) * 100);

  if (secret && publishableKey) {
    return (
      <Elements stripe={loadStripe(publishableKey)} options={{ clientSecret: secret }}>
        <Confirm />
      </Elements>
    );
  }

  return (
    <div className="space-y-4">
      <label className="block text-[14px]">
        Amount
        <input className="num mt-2 h-11 w-full rounded-[6px] border border-cream-300 px-3" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </label>
      <p className="text-[13px] text-mute">Balance {money(balanceCents)}. Pay part of it if you need to.</p>
      {error ? <p className="text-[14px] text-overdue">{error}</p> : null}
      {canCharge && publishableKey ? (
        <Button
          type="button"
          onClick={async () => {
            const result = await createPayIntent(token, cents);
            if ("error" in result && result.error) setError(result.error);
            else if ("clientSecret" in result && result.clientSecret) setSecret(result.clientSecret);
          }}
        >
          Pay {money(cents)} by card or ACH
        </Button>
      ) : (
        <div className="space-y-3">
          <p className="text-[14px] text-secondary">Stripe Connect isn't ready for this business, so this records the payment in PaidUp and does not charge a card.</p>
          <div className="flex gap-2">
            <Button type="button" onClick={() => recordTestPayment(token, cents, "CARD")}>Record card</Button>
            <Button type="button" variant="secondary" onClick={() => recordTestPayment(token, cents, "ACH")}>Record ACH</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Confirm() {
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
        if (result.error) setError(result.error.message || "Payment failed.");
      }}
    >
      <PaymentElement />
      {error ? <p className="text-[14px] text-overdue">{error}</p> : null}
      <Button type="submit">Confirm payment</Button>
    </form>
  );
}
