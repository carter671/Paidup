import type { AccountType } from "@prisma/client";

export type ChartAccount = { code: string; name: string; type: AccountType };

export const BASE_CHART: ChartAccount[] = [
  { code: "1000", name: "Operating cash", type: "ASSET" },
  { code: "1200", name: "Accounts receivable", type: "ASSET" },
  { code: "1210", name: "Retainage receivable", type: "ASSET" },
  { code: "1300", name: "Costs in excess of billings", type: "ASSET" },
  { code: "2000", name: "Accounts payable", type: "LIABILITY" },
  { code: "2100", name: "Retainage payable", type: "LIABILITY" },
  { code: "2200", name: "Sales tax payable", type: "LIABILITY" },
  { code: "2300", name: "Billings in excess of costs", type: "LIABILITY" },
  { code: "3000", name: "Opening balance equity", type: "EQUITY" },
  { code: "4000", name: "Contract revenue", type: "INCOME" },
  { code: "5000", name: "Job costs", type: "EXPENSE" },
  { code: "5100", name: "Subcontractors", type: "EXPENSE" },
  { code: "5200", name: "Vehicle and fuel", type: "EXPENSE" },
  { code: "6100", name: "Overhead", type: "EXPENSE" },
];

const EXTRA: Record<string, ChartAccount[]> = {
  dumpster: [
    { code: "4100", name: "Container rental income", type: "INCOME" },
    { code: "4110", name: "Weight overage income", type: "INCOME" },
    { code: "5600", name: "Disposal and tipping", type: "EXPENSE" },
  ],
  roofing: [{ code: "5010", name: "Roofing materials", type: "EXPENSE" }],
  electrical: [{ code: "5010", name: "Wire and devices", type: "EXPENSE" }],
  plumbing: [{ code: "5010", name: "Pipe and fixtures", type: "EXPENSE" }],
  hvac: [{ code: "5010", name: "Equipment", type: "EXPENSE" }],
  concrete: [{ code: "5010", name: "Concrete and rebar", type: "EXPENSE" }],
  landscaping: [{ code: "5010", name: "Plants and mulch", type: "EXPENSE" }],
};

export function chartFor(templateId: string): ChartAccount[] {
  const extra = EXTRA[templateId] ?? [];
  const seen = new Set<string>();
  return [...BASE_CHART, ...extra].filter((account) => {
    if (seen.has(account.code)) return false;
    seen.add(account.code);
    return true;
  });
}
