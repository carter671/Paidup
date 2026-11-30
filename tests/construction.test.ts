import { describe, expect, it } from "vitest";
import {
  balanceAfterDeposit,
  contractAfterChange,
  depositCents,
  drawOnLine,
  jobMargin,
  rentalCharge,
} from "@/lib/construction";
import { INDUSTRY_TEMPLATES } from "@/lib/templates";

describe("construction billing math", () => {
  it("holds retainage on the current draw only", () => {
    const draw = drawOnLine({
      scheduledCents: 100_000,
      percentCompleteBps: 4000,
      previouslyBilledCents: 20_000,
      retainageBps: 1000,
    });
    expect(draw.completedCents).toBe(40_000);
    expect(draw.thisPeriodCents).toBe(20_000);
    expect(draw.retainageCents).toBe(2_000);
    expect(draw.dueCents).toBe(18_000);
  });

  it("does not bill a line that has not moved", () => {
    const draw = drawOnLine({
      scheduledCents: 50_000,
      percentCompleteBps: 5000,
      previouslyBilledCents: 25_000,
      retainageBps: 1000,
    });
    expect(draw.thisPeriodCents).toBe(0);
    expect(draw.dueCents).toBe(0);
  });

  it("adds an approved change order to the contract", () => {
    expect(contractAfterChange(200_000, 15_000)).toBe(215_000);
    expect(contractAfterChange(200_000, -4_000)).toBe(196_000);
  });

  it("computes a deposit and the balance left", () => {
    expect(depositCents(80_000, 3000)).toBe(24_000);
    expect(balanceAfterDeposit(80_000, 24_000)).toBe(56_000);
  });

  it("reports job margin against the contract", () => {
    expect(jobMargin(100_000, 72_000)).toEqual({ marginCents: 28_000, marginBps: 2800 });
  });

  it("bills dumpster extra days and tons over the included weight", () => {
    const charge = rentalCharge({
      flatCents: 47_500,
      includedDays: 7,
      includedTonsHundredths: 200,
      extraDayCents: 1_500,
      overagePerTonCents: 8_500,
      deliveryCents: 0,
      otherFeesCents: 2_500,
      dropOn: new Date("2026-11-01T00:00:00Z"),
      pickupOn: new Date("2026-11-12T00:00:00Z"),
      tonsHundredths: 350,
    });
    expect(charge.daysOut).toBe(11);
    expect(charge.extraDays).toBe(4);
    expect(charge.extraDayCents).toBe(6_000);
    expect(charge.overageTons).toBe(1.5);
    expect(charge.overageCents).toBe(12_750);
    expect(charge.totalCents).toBe(47_500 + 6_000 + 12_750 + 2_500);
  });
});

describe("industry templates", () => {
  it("includes the trades Carter asked for, plus roll-off", () => {
    const ids = INDUSTRY_TEMPLATES.map((template) => template.id);
    for (const id of [
      "general-contractor",
      "remodeling",
      "roofing",
      "hvac",
      "plumbing",
      "electrical",
      "concrete",
      "painting",
      "landscaping",
      "flooring",
      "handyman",
      "home-builder",
      "service",
      "dumpster",
    ]) {
      expect(ids).toContain(id);
    }
    const dumpster = INDUSTRY_TEMPLATES.find((template) => template.id === "dumpster")!;
    const names = dumpster.catalog.map((line) => line.name).join(" ");
    expect(names).toContain("10-yard");
    expect(names).toContain("40-yard");
    expect(names).toContain("Overage");
    expect(names).toContain("Mattress");
    expect(dumpster.paymentTermsDays).toBe(0);
  });
});
