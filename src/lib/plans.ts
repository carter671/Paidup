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

function cents(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function planCatalog() {
  return {
    name: "PaidUp",
    monthlyCents: cents("PAIDUP_PLAN_CENTS", 19900),
    setupFeeCents: cents("PAIDUP_SETUP_FEE_CENTS", 49900),
    trialDays: cents("PAIDUP_TRIAL_DAYS", 7),
    seatsIncluded: 3,
    priceEnv: "STRIPE_PRICE_PLAN",
  };
}

export function addonCatalog(): Addon[] {
  return [
    {
      id: "extra_seats",
      name: "Extra seats",
      detail: "Teammates beyond the 3 included.",
      monthlyCents: cents("PAIDUP_PRICE_SEAT_CENTS", 2900),
      priceEnv: "STRIPE_PRICE_SEAT",
      unit: "seat / month",
    },
    {
      id: "bookkeeping_review",
      name: "Monthly bookkeeping review",
      detail: "A done-for-you pass over categories, matches, and exceptions.",
      monthlyCents: cents("PAIDUP_PRICE_BOOKKEEPING_CENTS", 14900),
      priceEnv: "STRIPE_PRICE_BOOKKEEPING",
    },
    {
      id: "qbo_sync",
      name: "Accounting sync",
      detail: "QuickBooks Online direct, plus Xero, FreshBooks, Sage, Zoho Books, Wave, and others through one connection.",
      monthlyCents: cents("PAIDUP_PRICE_QBO_CENTS", 3900),
      priceEnv: "STRIPE_PRICE_QBO",
    },
    {
      id: "payment_plans",
      name: "Payment plans and late fees",
      detail: "Split an invoice into installments and add a late fee when it stays open.",
      monthlyCents: cents("PAIDUP_PRICE_PAYMENT_PLANS_CENTS", 2900),
      priceEnv: "STRIPE_PRICE_PAYMENT_PLANS",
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
