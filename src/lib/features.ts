import type { BillingStatus } from "@prisma/client";
import { INCLUDED_WITH_PRO, type AddonId } from "@/lib/plans";

export type BillingSnapshot = {
  status: BillingStatus;
  trialEndsAt: Date | null;
  addons: string[];
  seatQty: number;
};

export function appAccess(billing: BillingSnapshot | null): boolean {
  if (!billing) return false;
  return billing.status === "ACTIVE" || billing.status === "PAST_DUE";
}

export function hasAddon(billing: BillingSnapshot | null, addon: AddonId): boolean {
  if (!billing || !appAccess(billing)) return false;
  if (INCLUDED_WITH_PRO.includes(addon)) return true;
  return billing.addons.includes(addon);
}

export function seatLimit(billing: BillingSnapshot | null): number {
  const base = 3;
  if (!billing) return base;
  if (!hasAddon(billing, "extra_seats")) return base;
  return base + Math.max(0, billing.seatQty);
}
