export type CategoryGuess = {
  code: string;
  name: string;
  confidence: number;
};

const RULES: { test: RegExp; code: string; name: string; confidence: number }[] = [
  { test: /home depot|lumber|lowes|material/i, code: "5000", name: "Materials", confidence: 92 },
  { test: /shell|fuel|chevron|exxon|diesel/i, code: "5200", name: "Vehicle and fuel", confidence: 90 },
  { test: /state farm|insurance|geico/i, code: "5400", name: "Insurance", confidence: 88 },
  { test: /adobe|google|intuit|software|paidup/i, code: "5500", name: "Office and software", confidence: 86 },
  { test: /stripe fee|bank fee|service charge/i, code: "5600", name: "Bank fees", confidence: 90 },
  { test: /subcontract|payroll|labor/i, code: "5100", name: "Subcontractors", confidence: 84 },
  { test: /deposit|payment|invoice|ach credit|transfer from/i, code: "4000", name: "Service income", confidence: 80 },
];

export function categorizeByRule(description: string, amountCents: number): CategoryGuess {
  for (const rule of RULES) {
    if (rule.test.test(description)) {
      if (rule.code === "4000" && amountCents < 0) continue;
      if (rule.code !== "4000" && amountCents > 0 && rule.code.startsWith("5")) continue;
      return { code: rule.code, name: rule.name, confidence: rule.confidence };
    }
  }
  if (amountCents > 0) return { code: "4000", name: "Service income", confidence: 45 };
  return { code: "5900", name: "Uncategorized expense", confidence: 35 };
}

export const DEFAULT_CHART = [
  { code: "1000", name: "Operating checking", type: "ASSET" as const },
  { code: "1200", name: "Accounts receivable", type: "ASSET" as const },
  { code: "4000", name: "Service income", type: "INCOME" as const },
  { code: "4100", name: "Materials reimbursement", type: "INCOME" as const },
  { code: "5000", name: "Materials", type: "EXPENSE" as const },
  { code: "5100", name: "Subcontractors", type: "EXPENSE" as const },
  { code: "5200", name: "Vehicle and fuel", type: "EXPENSE" as const },
  { code: "5300", name: "Tools and equipment", type: "EXPENSE" as const },
  { code: "5400", name: "Insurance", type: "EXPENSE" as const },
  { code: "5500", name: "Office and software", type: "EXPENSE" as const },
  { code: "5600", name: "Bank fees", type: "EXPENSE" as const },
  { code: "5900", name: "Uncategorized expense", type: "EXPENSE" as const },
];
