import { describe, expect, it } from "vitest";
import { assertBalanced, billJournalLines, invoiceJournalLines, paymentJournalLines, periodIsLocked, UnbalancedJournalError } from "../src/lib/ledger";
import { closeCanLock, monthEndChecklist, ruleFor, suggestReconciliation } from "../src/lib/reconcile";
import { dueCollectionStep, preferAch, stepKey } from "../src/lib/collections";
import { g702, jobWip } from "../src/lib/wip";
import { daysUntil, lienDeadline, lienRule } from "../src/lib/liens";
import { openingJournal, QUICKBOOKS_SAMPLE } from "../src/lib/migration";
import { chartFor } from "../src/lib/coa";

describe("ledger", () => {
  it("rejects a journal that does not balance", () => {
    expect(() => assertBalanced([{ debitCents: 100, creditCents: 0 }, { debitCents: 0, creditCents: 40 }])).toThrow(UnbalancedJournalError);
  });

  it("posts a progress invoice with retainage receivable", () => {
    const lines = invoiceJournalLines({ totalCents: 100000, taxCents: 0, retainageCents: 10000 });
    expect(assertBalanced(lines).debitCents).toBe(100000);
    expect(lines.find((line) => line.accountCode === "1210")?.debitCents).toBe(10000);
    expect(lines.find((line) => line.accountCode === "1200")?.debitCents).toBe(90000);
  });

  it("holds retainage payable back from a sub bill", () => {
    const lines = billJournalLines({ amountCents: 240000, retainageCents: 24000 });
    expect(assertBalanced(lines).creditCents).toBe(240000);
    expect(lines.find((line) => line.accountCode === "2100")?.creditCents).toBe(24000);
    expect(lines.find((line) => line.accountCode === "2000")?.creditCents).toBe(216000);
  });

  it("clears cash against receivable", () => {
    expect(assertBalanced(paymentJournalLines(5000)).debitCents).toBe(5000);
  });

  it("blocks a date inside a locked period", () => {
    expect(periodIsLocked(new Date("2026-10-15T00:00:00Z"), new Date("2026-10-31T00:00:00Z"))).toBe(true);
    expect(periodIsLocked(new Date("2026-11-01T00:00:00Z"), new Date("2026-10-31T00:00:00Z"))).toBe(false);
  });
});

describe("reconciliation", () => {
  const posted = new Date("2026-11-12T00:00:00Z");
  it("matches a deposit to a payment by amount and reference", () => {
    const suggestion = suggestReconciliation(
      { id: "b1", description: "ACH INV-1042 Maple", amountCents: 428000, postedOn: posted },
      [{ id: "p1", amountCents: 428000, paidAt: posted, reference: "INV-1042" }],
      [],
    );
    expect(suggestion).toEqual({ kind: "payment", paymentId: "p1" });
  });

  it("uses a contains rule when no payment matches", () => {
    expect(ruleFor("SHELL FUEL 4421", [{ contains: "shell", accountCode: "5200" }])?.accountCode).toBe("5200");
    const suggestion = suggestReconciliation(
      { id: "b2", description: "Shell fuel", amountCents: -6400, postedOn: posted },
      [],
      [{ contains: "shell", accountCode: "5200" }],
    );
    expect(suggestion).toEqual({ kind: "rule", accountCode: "5200" });
  });

  it("lets a month close only when the checklist is clear", () => {
    const open = monthEndChecklist({ unreconciled: 2, draftJournals: 0, openReview: 0 });
    expect(closeCanLock(open)).toBe(false);
    expect(closeCanLock(monthEndChecklist({ unreconciled: 0, draftJournals: 0, openReview: 0 }))).toBe(true);
  });
});

describe("collections scheduling", () => {
  const today = new Date("2026-11-30T00:00:00Z");
  const steps = [
    { day: 3, channel: "email" as const, tone: "friendly" as const },
    { day: 7, channel: "sms" as const, tone: "clear" as const },
  ];
  const base = { daysOverdue: 8, balanceCents: 10000, status: "OVERDUE", steps, promiseOn: null, today };

  it("queues the first send as a draft until the owner approves it", () => {
    const due = dueCollectionStep({ ...base, sentKeys: [], armed: false });
    expect(due?.mode).toBe("draft");
    expect(due?.step.day).toBe(3);
  });

  it("sends the next step on its own after the customer is armed", () => {
    const due = dueCollectionStep({ ...base, sentKeys: [stepKey(steps[0])], armed: true });
    expect(due).toEqual({ step: steps[1], mode: "send" });
  });

  it("pauses while a promise to pay is still in the future", () => {
    const due = dueCollectionStep({ ...base, sentKeys: [], armed: true, promiseOn: new Date("2026-12-04T00:00:00Z") });
    expect(due).toBeNull();
  });

  it("defaults bank transfer on a large invoice", () => {
    expect(preferAch(249_999)).toBe(false);
    expect(preferAch(250_000)).toBe(true);
  });
});

describe("job profitability and retainage certificate", () => {
  it("splits overbilling from underbilling", () => {
    const wip = jobWip({
      lines: [
        { scheduledCents: 180000, percentCompleteBps: 10000 },
        { scheduledCents: 420000, percentCompleteBps: 5000 },
      ],
      billedCents: 500000,
      costCents: 200000,
    });
    expect(wip.earnedCents).toBe(390000);
    expect(wip.overBilledCents).toBe(110000);
    expect(wip.underBilledCents).toBe(0);
    expect(wip.profitCents).toBe(190000);
  });

  it("computes the current G702 payment due after retainage", () => {
    const sheet = g702({
      originalCents: 1_000_000,
      changeCents: 50_000,
      completedCents: 400_000,
      retainageCents: 40_000,
      previousCertificatesCents: 180_000,
    });
    expect(sheet.contractToDateCents).toBe(1_050_000);
    expect(sheet.currentDueCents).toBe(180_000);
  });
});

describe("lien deadlines", () => {
  it("uses Ohio's 75-day commercial affidavit window", () => {
    const rule = lienRule("OH", "commercial");
    expect(rule?.citation).toContain("1311.06");
    const deadline = lienDeadline(rule!, new Date("2026-10-01T00:00:00Z"));
    expect(deadline?.toISOString().slice(0, 10)).toBe("2026-12-15");
    expect(daysUntil(deadline!, new Date("2026-12-01T00:00:00Z"))).toBe(14);
  });

  it("uses Texas's 15th-of-the-month commercial rule", () => {
    const rule = lienRule("TX", "commercial");
    const deadline = lienDeadline(rule!, new Date("2026-09-20T00:00:00Z"));
    expect(deadline?.toISOString().slice(0, 10)).toBe("2027-01-15");
  });
});

describe("migration and chart", () => {
  it("balances imported QuickBooks balances to equity", () => {
    const lines = openingJournal(QUICKBOOKS_SAMPLE.accounts);
    expect(assertBalanced(lines).debitCents).toBe(assertBalanced(lines).creditCents);
  });

  it("gives dumpster rental its own income accounts", () => {
    const codes = chartFor("dumpster").map((account) => account.code);
    expect(codes).toContain("1210");
    expect(codes).toContain("4100");
    expect(codes).toContain("4110");
  });
});
