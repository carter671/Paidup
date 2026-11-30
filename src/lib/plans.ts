export type AddonId =
  | "extra_seats"
  | "bookkeeping_review"
  | "qbo_sync"
  | "payment_plans"
  | "white_label";

export type Addon = {
  id: AddonId;
  name: string;
  detail: string;
  monthlyCents: number;
  priceEnv: string;
  unit?: string;
};

/** Included with Pro. Not sold separately. */
export const INCLUDED_WITH_PRO: AddonId[] = ["qbo_sync", "payment_plans", "bookkeeping_review"];

function cents(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/** Empty or unset means "Carter has not set a value." Never invent one. */
export function optionalCents(name: string): number | null {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function planCatalog() {
  const monthlyCents = cents("PAIDUP_PLAN_CENTS", 29700);
  return {
    name: "PaidUp Pro",
    monthlyCents,
    // Annual is exactly 12 × the monthly price. No extra discount. The launch fee is waived instead.
    annualCents: monthlyCents * 12,
    annualDiscountCents: 0,
    setupFeeCents: cents("PAIDUP_SETUP_FEE_CENTS", 99700),
    setupName: "Done-for-you launch",
    dfyMonthlyCents: cents("PAIDUP_DFY_CENTS", 99700),
    seatsIncluded: 3,
    priceEnv: "STRIPE_PRICE_PLAN",
  };
}

export function scarcityCopy() {
  const cap = cents("PAIDUP_ONBOARDING_CAP", 10);
  const spotsLeft = optionalCents("PAIDUP_SPOTS_LEFT");
  return { cap, spotsLeft };
}

export type Bonus = { id: string; name: string; detail: string; valueCents: number | null };

export function bonusStack(): Bonus[] {
  return [
    { id: "template", name: "Trade template and price book", detail: "Loaded for your trade at launch.", valueCents: optionalCents("PAIDUP_BONUS_TEMPLATE_CENTS") },
    { id: "liens", name: "Lien deadline alerts", detail: "Tied to unpaid invoices. Verify dates with counsel.", valueCents: optionalCents("PAIDUP_BONUS_LIENS_CENTS") },
    { id: "accountant", name: "Free accountant seat", detail: "Their own login, journal entries, and an export.", valueCents: optionalCents("PAIDUP_BONUS_ACCOUNTANT_CENTS") },
    { id: "aia", name: "AIA pay app setup", detail: "Schedule of values and a G702/G703-style application.", valueCents: optionalCents("PAIDUP_BONUS_AIA_CENTS") },
    { id: "call", name: "First $10K collected onboarding call", detail: "A working session once the first $10,000 is collected.", valueCents: optionalCents("PAIDUP_BONUS_CALL_CENTS") },
  ];
}

export function addonCatalog(): Addon[] {
  return [
    {
      id: "extra_seats",
      name: "Extra seats",
      detail: "Teammates beyond the 3 included. Accountant seats stay free.",
      monthlyCents: cents("PAIDUP_PRICE_SEAT_CENTS", 2900),
      priceEnv: "STRIPE_PRICE_SEAT",
      unit: "seat / month",
    },
    {
      id: "white_label",
      name: "White-label pay page",
      detail: "Your name and color on the page your client pays. PaidUp stays off it.",
      monthlyCents: cents("PAIDUP_PRICE_WHITE_LABEL_CENTS", 4900),
      priceEnv: "STRIPE_PRICE_WHITE_LABEL",
    },
  ];
}

export function stripePriceId(envName: string): string | null {
  const value = process.env[envName];
  return value && value.startsWith("price_") ? value : null;
}
