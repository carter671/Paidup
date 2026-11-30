import type { BillingStatus } from "@prisma/client";
import type { AddonId } from "@/lib/plans";

export type BillingSnapshot = {
  status: BillingStatus;
  trialEndsAt: Date | null;
  addons: string[];
  seatQty: number;
};

export function trialIsOpen(billing: BillingSnapshot, now = new Date()): boolean {
  return billing.status === "TRIALING" && !!billing.trialEndsAt && billing.trialEndsAt.getTime() > now.getTime();
}

export function appAccess(billing: BillingSnapshot | null, now = new Date()): boolean {
  if (!billing) return false;
  if (trialIsOpen(billing, now)) return true;
  return billing.status === "ACTIVE" || billing.status === "PAST_DUE";
}

export function hasAddon(billing: BillingSnapshot | null, addon: AddonId, now = new Date()): boolean {
  if (!billing) return false;
  // White-label changes the pay page, so it stays opt-in even during the trial.
  if (addon !== "white_label" && trialIsOpen(billing, now)) return true;
  if (billing.status !== "ACTIVE" && billing.status !== "PAST_DUE" && !trialIsOpen(billing, now)) return false;
  return billing.addons.includes(addon);
}

export function seatLimit(billing: BillingSnapshot | null, now = new Date()): number {
  const base = 3;
  if (!billing) return base;
  if (!hasAddon(billing, "extra_seats", now)) return base;
  return base + Math.max(0, billing.seatQty);
}
