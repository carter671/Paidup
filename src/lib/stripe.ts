import Stripe from "stripe";

export function stripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY || "";
  return key.startsWith("sk_test_");
}

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY || "";
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) {
    throw new Error("Live Stripe keys are refused. PaidUp only runs in Stripe test mode.");
  }
  if (!key.startsWith("sk_test_")) {
    throw new Error("Set STRIPE_SECRET_KEY to a Stripe test secret (sk_test_...).");
  }
  return new Stripe(key);
}

export function publishableKey(): string | null {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";
  if (!key.startsWith("pk_test_")) return null;
  return key;
}
