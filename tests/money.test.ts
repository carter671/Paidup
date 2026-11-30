import { describe, expect, it } from "vitest";
import { daysSalesOutstanding, agingBucket, summarizeAging } from "@/lib/aging";
import { setupFeeDecision } from "@/lib/billing-rules";
import { applyColumnMapping, parseAmountToCents } from "@/lib/csv-map";
import { dashboardFigures, morningBrief } from "@/lib/dashboard";
import { cashForecast } from "@/lib/forecast";
import { money } from "@/lib/format";
import { estimateCostMicrousd, withinAiBudget } from "@/lib/llm-cost";
import { matchDeposit } from "@/lib/matching";
import {
  applyPaymentAmount,
  invoiceTotals,
  lateFeeCents,
  lineAmountCents,
  nextInstallmentCents,
  resolveInvoiceStatus,
} from "@/lib/money";
import { rateLimit, resetRateLimits } from "@/lib/rate-limit";
import { nextReminder } from "@/lib/reminders";
import { encryptSecret, decryptSecret } from "@/lib/crypto-box";

describe("invoice totals", () => {
  it("prices a line from hundredths of a quantity", () => {
    expect(lineAmountCents(150, 8000)).toBe(12000);
  });

  it("applies a percent discount before tax", () => {
    const totals = invoiceTotals({
      lines: [
        { quantityHundredths: 200, unitAmountCents: 10000 },
        { quantityHundredths: 100, unitAmountCents: 5000 },
      ],
      taxRateBps: 825,
      discountType: "PERCENT",
      discountValue: 1000,
    });
    expect(totals.subtotalCents).toBe(25000);
    expect(totals.discountCents).toBe(2500);
    expect(totals.taxableCents).toBe(22500);
    expect(totals.taxCents).toBe(1856);
    expect(totals.totalCents).toBe(24356);
  });

  it("caps a fixed discount at the subtotal", () => {
    const totals = invoiceTotals({
      lines: [{ quantityHundredths: 100, unitAmountCents: 4000 }],
      taxRateBps: 0,
      discountType: "FIXED",
      discountValue: 99999,
    });
    expect(totals.discountCents).toBe(4000);
    expect(totals.totalCents).toBe(0);
  });
});

describe("partial payments", () => {
  it("keeps a balance and marks partial, then paid", () => {
    const first = applyPaymentAmount(10000, 0, 4000);
    expect(first).toMatchObject({ ok: true, status: "PARTIAL", balanceCents: 6000 });
    const second = applyPaymentAmount(10000, 4000, 6000);
    expect(second).toMatchObject({ ok: true, status: "PAID", balanceCents: 0 });
  });

  it("rejects a payment above the balance", () => {
    const result = applyPaymentAmount(5000, 1000, 4500);
    expect(result.ok).toBe(false);
  });

  it("resolves overdue ahead of viewed when nothing has been paid", () => {
    const status = resolveInvoiceStatus({
      totalCents: 5000,
      paidCents: 0,
      dueDate: new Date("2026-11-01T00:00:00Z"),
      now: new Date("2026-11-30T00:00:00Z"),
      viewed: true,
      draft: false,
      voided: false,
    });
    expect(status).toBe("OVERDUE");
  });

  it("computes the next installment and a late fee", () => {
    expect(nextInstallmentCents(10000, 0, 3)).toBe(3334);
    expect(nextInstallmentCents(10000, 9000, 3)).toBe(1000);
    expect(lateFeeCents(10000, 150)).toBe(150);
  });
});

describe("aging and DSO", () => {
  it("buckets days past due", () => {
    expect(agingBucket(0)).toBe("0-30");
    expect(agingBucket(30)).toBe("0-30");
    expect(agingBucket(31)).toBe("31-60");
    expect(agingBucket(90)).toBe("61-90");
    expect(agingBucket(91)).toBe("90+");
  });

  it("sums open balances into buckets", () => {
    const totals = summarizeAging([
      { balanceCents: 100, daysPastDue: 2 },
      { balanceCents: 50, daysPastDue: 45 },
      { balanceCents: 0, daysPastDue: 100 },
    ]);
    expect(totals["0-30"]).toBe(100);
    expect(totals["31-60"]).toBe(50);
    expect(totals["90+"]).toBe(0);
  });

  it("computes DSO from outstanding AR and credit sales", () => {
    expect(daysSalesOutstanding(30000, 90000, 90)).toBe(30);
    expect(daysSalesOutstanding(100, 0, 90)).toBe(0);
  });
});

describe("trial conversion setup fee", () => {
  it("does not add the fee to the $0 trial invoice", () => {
    expect(
      setupFeeDecision({
        alreadyCharged: false,
        billingReason: "subscription_create",
        invoiceAmountDue: 0,
        setupFeeCents: 49900,
      }),
    ).toEqual({ addItem: false, amountCents: 0 });
  });

  it("adds the fee on the first subscription cycle", () => {
    expect(
      setupFeeDecision({
        alreadyCharged: false,
        billingReason: "subscription_cycle",
        invoiceAmountDue: 19900,
        setupFeeCents: 49900,
      }),
    ).toEqual({ addItem: true, amountCents: 49900 });
  });

  it("does not add the fee twice", () => {
    expect(
      setupFeeDecision({
        alreadyCharged: true,
        billingReason: "subscription_cycle",
        invoiceAmountDue: 19900,
        setupFeeCents: 49900,
      }).addItem,
    ).toBe(false);
  });

  it("adds the fee when a subscription starts with no trial left", () => {
    expect(
      setupFeeDecision({
        alreadyCharged: false,
        billingReason: "subscription_create",
        invoiceAmountDue: 19900,
        setupFeeCents: 49900,
      }).addItem,
    ).toBe(true);
  });
});

describe("reminder scheduling", () => {
  const steps = [
    { day: 3, tone: "friendly" as const },
    { day: 7, tone: "clear" as const },
    { day: 14, tone: "firm" as const },
  ];

  it("sends the earliest due step and only one", () => {
    expect(
      nextReminder({ daysOverdue: 2, balanceCents: 100, status: "SENT", sentDays: [], steps, enabled: true }),
    ).toBeNull();
    expect(
      nextReminder({ daysOverdue: 20, balanceCents: 100, status: "OVERDUE", sentDays: [], steps, enabled: true })?.day,
    ).toBe(3);
    expect(
      nextReminder({ daysOverdue: 10, balanceCents: 100, status: "VIEWED", sentDays: [3], steps, enabled: true })?.day,
    ).toBe(7);
    expect(
      nextReminder({ daysOverdue: 15, balanceCents: 100, status: "PARTIAL", sentDays: [3, 7], steps, enabled: true })
        ?.day,
    ).toBe(14);
  });

  it("skips drafts, paid invoices, and disabled sequences", () => {
    expect(
      nextReminder({ daysOverdue: 10, balanceCents: 100, status: "DRAFT", sentDays: [], steps, enabled: true }),
    ).toBeNull();
    expect(
      nextReminder({ daysOverdue: 10, balanceCents: 0, status: "PAID", sentDays: [], steps, enabled: true }),
    ).toBeNull();
    expect(
      nextReminder({ daysOverdue: 10, balanceCents: 100, status: "SENT", sentDays: [], steps, enabled: false }),
    ).toBeNull();
  });
});

function row(
  clientId: string,
  clientName: string,
  number: string,
  status: string,
  balanceCents: number,
  daysPastDue: number,
): import("@/lib/dashboard").DashInvoice {
  return {
    id: number,
    number,
    clientId,
    clientName,
    status,
    issueDate: new Date("2026-08-01T00:00:00Z"),
    dueDate: new Date("2026-08-15T00:00:00Z"),
    paidAt: status === "PAID" ? new Date("2026-09-01T00:00:00Z") : null,
    balanceCents,
    daysPastDue,
  };
}

describe("forecast, imports, matching, limits", () => {
  it("keeps overdue out of the weekly bars and skips anything past 28 days", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    const forecast = cashForecast(
      [
        { balanceCents: 500, dueDate: new Date("2026-11-01T00:00:00Z") },
        { balanceCents: 700, dueDate: new Date("2026-12-10T00:00:00Z") },
        { balanceCents: 900, dueDate: new Date("2027-02-01T00:00:00Z") },
      ],
      now,
    );
    expect(forecast.overdue.cents).toBe(500);
    expect(forecast.weeks[0].cents).toBe(0);
    expect(forecast.weeks[1].cents).toBe(700);
    expect(forecast.totalCents).toBe(1200);
  });

  it("makes dashboard outstanding and overdue equal the open invoices", () => {
    const rows = [
      row("a", "Oakwood Dev Group", "INV-1038", "OVERDUE", 1_260_000, 106),
      row("a", "Oakwood Dev Group", "INV-1010", "OVERDUE", 450_000, 90),
      row("b", "Maple Ridge Homes", "INV-1042", "OVERDUE", 840_000, 26),
      row("c", "Harbor Roofing Co.", "INV-1047", "SENT", 520_000, 0),
      row("d", "Lakeview Plumbing", "INV-1052", "PARTIAL", 440_000, 6),
      row("b", "Maple Ridge Homes", "INV-1033", "PAID", 0, 0),
      row("e", "Draft Co", "INV-1099", "DRAFT", 100_000, 0),
    ];
    const figures = dashboardFigures(rows);
    const openSum = figures.open.reduce((sum, invoice) => sum + invoice.balanceCents, 0);
    const pastDueSum = figures.open.filter((invoice) => invoice.daysPastDue > 0).reduce((sum, invoice) => sum + invoice.balanceCents, 0);
    expect(figures.outstandingCents).toBe(openSum);
    expect(figures.overdueCents).toBe(pastDueSum);
    expect(figures.openCount).toBe(5);
    expect(figures.pastDueCount).toBe(4);
    expect(figures.outstandingCents).toBe(1_260_000 + 450_000 + 840_000 + 520_000 + 440_000);
    expect(Object.values(figures.aging).reduce((sum, cents) => sum + cents, 0)).toBe(figures.outstandingCents);
    expect(figures.slowest[0]).toEqual({ name: "Oakwood Dev Group", days: 106 });
    expect(morningBrief("Northfield Contracting", figures)).toContain(money(figures.outstandingCents));
    expect(morningBrief("Northfield Contracting", figures)).toContain("5 open invoices, 4 past due");
    expect(money(450_000)).toBe("$4,500.00");
  });

  it("maps spreadsheet columns and currency", () => {
    const mapped = applyColumnMapping([{ "Client": "Oakwood", "Email": "ap@oakwood.example" }], {
      name: "Client",
      email: "Email",
    });
    expect(mapped[0]).toEqual({ name: "Oakwood", email: "ap@oakwood.example" });
    expect(parseAmountToCents("($1,250.50)")).toBe(-125050);
  });

  it("matches a deposit that names the invoice", () => {
    const match = matchDeposit("ACH Maple Ridge INV-1042", 840000, [
      { id: "a", number: "INV-1042", clientName: "Maple Ridge Homes", balanceCents: 840000 },
      { id: "b", number: "INV-1047", clientName: "Harbor Roofing Co.", balanceCents: 840000 },
    ]);
    expect(match).toEqual({ invoiceId: "a", confidence: 99 });
  });

  it("rate limits a key inside the window", () => {
    resetRateLimits();
    expect(rateLimit("login:1", 2, 60_000, 1_000).ok).toBe(true);
    expect(rateLimit("login:1", 2, 60_000, 1_100).ok).toBe(true);
    expect(rateLimit("login:1", 2, 60_000, 1_200).ok).toBe(false);
  });

  it("estimates Grok cost and enforces the daily budget", () => {
    expect(estimateCostMicrousd("grok-4", 1_000_000, 0)).toBe(3_000_000);
    expect(withinAiBudget({ callsToday: 30, tokensToday: 10, callLimit: 30, tokenLimit: 80_000 })).toBe(false);
    expect(withinAiBudget({ callsToday: 2, tokensToday: 100, callLimit: 30, tokenLimit: 80_000 })).toBe(true);
  });

  it("round-trips encrypted provider tokens", () => {
    process.env.TOKEN_ENCRYPTION_KEY = "test-key";
    const sealed = encryptSecret("access-sandbox-token");
    expect(sealed).not.toContain("access-sandbox-token");
    expect(decryptSecret(sealed)).toBe("access-sandbox-token");
  });
});

describe("sentence", () => {
  it("adds one period, never two", async () => {
    const { sentence } = await import("../src/lib/format");
    expect(sentence("Sent INV-1047 to Harbor Roofing Co.")).toBe("Sent INV-1047 to Harbor Roofing Co.");
    expect(sentence("Sent INV-1047 to Harbor Roofing Co..")).toBe("Sent INV-1047 to Harbor Roofing Co.");
    expect(sentence("Sent INV-1058 to Lakeview Plumbing")).toBe("Sent INV-1058 to Lakeview Plumbing.");
  });
});
