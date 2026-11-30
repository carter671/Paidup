import { describe, expect, it } from "vitest";
import { checkoutQuote, setupFeeDecision } from "@/lib/billing-rules";
import { guaranteeSnapshot } from "@/lib/guarantee";
import { planCatalog } from "@/lib/plans";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("launch fee", () => {
  it("charges the launch fee on a monthly start and not on a later invoice", () => {
    expect(setupFeeDecision({
      alreadyCharged: false,
      billingReason: "subscription_create",
      invoiceAmountDue: 29700,
      setupFeeCents: 99700,
      interval: "month",
    })).toEqual({ addItem: true, amountCents: 99700 });
    expect(setupFeeDecision({
      alreadyCharged: true,
      billingReason: "subscription_create",
      invoiceAmountDue: 29700,
      setupFeeCents: 99700,
      interval: "month",
    }).addItem).toBe(false);
    expect(setupFeeDecision({
      alreadyCharged: false,
      billingReason: "subscription_cycle",
      invoiceAmountDue: 29700,
      setupFeeCents: 99700,
      interval: "month",
    }).addItem).toBe(false);
  });

  it("waives the launch fee on annual and when checkout already included it", () => {
    expect(setupFeeDecision({
      alreadyCharged: false,
      billingReason: "subscription_create",
      invoiceAmountDue: 356400,
      setupFeeCents: 99700,
      interval: "year",
    }).addItem).toBe(false);
    expect(setupFeeDecision({
      alreadyCharged: false,
      billingReason: "subscription_create",
      invoiceAmountDue: 129400,
      setupFeeCents: 99700,
      interval: "month",
      includedOnCheckout: true,
    }).addItem).toBe(false);
  });

  it("quotes monthly as plan plus launch, and annual as 12 times the monthly price", () => {
    expect(checkoutQuote({ interval: "month", monthlyCents: 29700, setupFeeCents: 99700 })).toEqual({
      planCents: 29700,
      launchCents: 99700,
      dueTodayCents: 129400,
      launchWaived: false,
    });
    const annual = checkoutQuote({ interval: "year", monthlyCents: 29700, setupFeeCents: 99700 });
    expect(annual.planCents).toBe(29700 * 12);
    expect(annual.launchCents).toBe(0);
    expect(annual.launchWaived).toBe(true);
    expect(annual.dueTodayCents).toBe(29700 * 12);
  });
});

describe("60-day guarantee", () => {
  const launchedAt = day("2026-10-01");

  it("uses imported history as the baseline and marks 2x after day 60", () => {
    const view = guaranteeSnapshot({
      launchedAt,
      today: day("2026-12-05"),
      imported: [{ issuedOn: day("2026-06-01"), paidOn: day("2026-07-11") }],
      own: [
        { issuedOn: day("2026-10-10"), paidOn: day("2026-11-15") },
        { issuedOn: day("2026-11-05"), paidOn: day("2026-11-23") },
      ],
    });
    expect(view.baselineSource).toBe("import");
    expect(view.baselineDays).toBe(40);
    expect(view.targetDays).toBe(20);
    expect(view.recentDays).toBe(18);
    expect(view.phase).toBe("done");
    expect(view.met).toBe(true);
  });

  it("falls back to the first 30 days and misses when the second window is not half", () => {
    const view = guaranteeSnapshot({
      launchedAt,
      today: day("2026-12-05"),
      imported: [],
      own: [
        { issuedOn: day("2026-10-05"), paidOn: day("2026-11-14") },
        { issuedOn: day("2026-11-10"), paidOn: day("2026-12-10") },
      ],
    });
    expect(view.baselineSource).toBe("first30");
    expect(view.baselineDays).toBe(40);
    expect(view.recentDays).toBe(30);
    expect(view.met).toBe(false);
  });

  it("does not decide before both windows have a paid invoice", () => {
    const view = guaranteeSnapshot({
      launchedAt,
      today: day("2026-10-20"),
      imported: [],
      own: [],
    });
    expect(view.phase).toBe("baseline");
    expect(view.met).toBeNull();
    expect(view.baselineDays).toBeNull();
  });
});

describe("catalog defaults", () => {
  it("prices Pro at $297 and the launch at $997 when env is unset", () => {
    delete process.env.PAIDUP_PLAN_CENTS;
    delete process.env.PAIDUP_SETUP_FEE_CENTS;
    const plan = planCatalog();
    expect(plan.monthlyCents).toBe(29700);
    expect(plan.annualCents).toBe(29700 * 12);
    expect(plan.annualDiscountCents).toBe(0);
    expect(plan.setupFeeCents).toBe(99700);
  });
});
