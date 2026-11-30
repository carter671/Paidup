import type { JournalDraftLine } from "@/lib/ledger";
import { assertBalanced } from "@/lib/ledger";

export type MigrationAccount = { code: string; name: string; type: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE"; balanceCents: number };
export type MigrationCustomer = { name: string; email: string; phone?: string };
export type MigrationItem = { name: string; unit: string; unitAmountCents: number };
export type MigrationInvoice = { number: string; customerName: string; totalCents: number; balanceCents: number; issuedOn: string; dueOn: string };

export type MigrationBundle = {
  source: "quickbooks" | "xero";
  company: string;
  sample: boolean;
  accounts: MigrationAccount[];
  customers: MigrationCustomer[];
  items: MigrationItem[];
  openInvoices: MigrationInvoice[];
};

/** Opening entry so imported balance-sheet accounts tie out to equity. */
export function openingJournal(accounts: MigrationAccount[]): JournalDraftLine[] {
  const lines: JournalDraftLine[] = [];
  for (const account of accounts) {
    if (account.balanceCents === 0) continue;
    if (account.type !== "ASSET" && account.type !== "LIABILITY" && account.type !== "EQUITY") continue;
    const debit = account.type === "ASSET" ? Math.max(0, account.balanceCents) : Math.max(0, -account.balanceCents);
    const credit = account.type === "ASSET" ? Math.max(0, -account.balanceCents) : Math.max(0, account.balanceCents);
    if (account.code === "3000") continue;
    lines.push({ accountCode: account.code, debitCents: debit, creditCents: credit });
  }
  const debits = lines.reduce((sum, line) => sum + line.debitCents, 0);
  const credits = lines.reduce((sum, line) => sum + line.creditCents, 0);
  const gap = debits - credits;
  if (gap > 0) lines.push({ accountCode: "3000", debitCents: 0, creditCents: gap });
  if (gap < 0) lines.push({ accountCode: "3000", debitCents: -gap, creditCents: 0 });
  if (lines.length > 0) assertBalanced(lines);
  return lines;
}

export const QUICKBOOKS_SAMPLE: MigrationBundle = {
  source: "quickbooks",
  company: "Northfield sample file",
  sample: true,
  accounts: [
    { code: "1000", name: "Operating cash", type: "ASSET", balanceCents: 1845000 },
    { code: "1200", name: "Accounts receivable", type: "ASSET", balanceCents: 640000 },
    { code: "2000", name: "Accounts payable", type: "LIABILITY", balanceCents: 210000 },
  ],
  customers: [
    { name: "Harbor Roofing Co.", email: "ap@harborroofing.example", phone: "555-0119" },
    { name: "Maple Ridge Homes", email: "ap@mapleridge.example", phone: "555-0104" },
  ],
  items: [
    { name: "Rough carpentry", unit: "hour", unitAmountCents: 8500 },
    { name: "Dumpster, 20 yard", unit: "each", unitAmountCents: 65000 },
  ],
  openInvoices: [
    { number: "QB-188", customerName: "Harbor Roofing Co.", totalCents: 640000, balanceCents: 640000, issuedOn: "2026-10-02", dueOn: "2026-10-16" },
  ],
};

export const XERO_SAMPLE: MigrationBundle = {
  source: "xero",
  company: "Pine sample file",
  sample: true,
  accounts: [
    { code: "1000", name: "Operating cash", type: "ASSET", balanceCents: 920000 },
    { code: "1200", name: "Accounts receivable", type: "ASSET", balanceCents: 310000 },
  ],
  customers: [{ name: "Cedar Street Bungalow", email: "owner@cedarstreet.example" }],
  items: [{ name: "Architectural shingle", unit: "square", unitAmountCents: 42500 }],
  openInvoices: [
    { number: "XR-14", customerName: "Cedar Street Bungalow", totalCents: 310000, balanceCents: 310000, issuedOn: "2026-11-01", dueOn: "2026-11-15" },
  ],
};

export function sampleBundle(source: "quickbooks" | "xero"): MigrationBundle {
  return source === "xero" ? XERO_SAMPLE : QUICKBOOKS_SAMPLE;
}
