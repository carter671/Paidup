/**
 * Starting dates from published statutes. This is not legal advice.
 * Every screen that shows a date must say to verify it with counsel.
 */

export type LienRule = {
  state: string;
  name: string;
  project: "residential" | "commercial";
  preliminaryDays: number | null;
  lienDays: number | null;
  /** Texas uses the 15th day of a later month, not a flat day count. */
  texasMonthsAfterLastMonth: number | null;
  citation: string;
  note: string;
};

export const LIEN_RULES: LienRule[] = [
  {
    state: "OH",
    name: "Ohio",
    project: "residential",
    preliminaryDays: 21,
    lienDays: 60,
    texasMonthsAfterLastMonth: null,
    citation: "Ohio Rev. Code 1311.05, 1311.06(B)(1)",
    note: "Notice of furnishing is generally 21 days from first labor or materials. The affidavit is 60 days from last labor or materials on a one- or two-family dwelling.",
  },
  {
    state: "OH",
    name: "Ohio",
    project: "commercial",
    preliminaryDays: 21,
    lienDays: 75,
    texasMonthsAfterLastMonth: null,
    citation: "Ohio Rev. Code 1311.05, 1311.06(B)(3)",
    note: "On other private projects the affidavit is 75 days from the last labor or materials.",
  },
  {
    state: "FL",
    name: "Florida",
    project: "commercial",
    preliminaryDays: 45,
    lienDays: 90,
    texasMonthsAfterLastMonth: null,
    citation: "Fla. Stat. 713.06, 713.08",
    note: "Notice to owner is generally 45 days from first furnishing. A claim of lien is generally 90 days from final furnishing.",
  },
  {
    state: "FL",
    name: "Florida",
    project: "residential",
    preliminaryDays: 45,
    lienDays: 90,
    texasMonthsAfterLastMonth: null,
    citation: "Fla. Stat. 713.06, 713.08",
    note: "Same published windows are the usual starting point for residential work. Confirm the owner type.",
  },
  {
    state: "CA",
    name: "California",
    project: "commercial",
    preliminaryDays: 20,
    lienDays: 90,
    texasMonthsAfterLastMonth: null,
    citation: "Cal. Civ. Code 8204, 8412",
    note: "A preliminary notice is generally 20 days from first furnishing. A claim of lien is generally 90 days after completion.",
  },
  {
    state: "CA",
    name: "California",
    project: "residential",
    preliminaryDays: 20,
    lienDays: 90,
    texasMonthsAfterLastMonth: null,
    citation: "Cal. Civ. Code 8204, 8412",
    note: "Residential projects can have extra notice rules. Use 20 and 90 days only as the published starting point.",
  },
  {
    state: "NY",
    name: "New York",
    project: "commercial",
    preliminaryDays: null,
    lienDays: 240,
    texasMonthsAfterLastMonth: null,
    citation: "N.Y. Lien Law § 10",
    note: "A private-improvement lien is generally 8 months after last work. A single-family dwelling is generally 4 months.",
  },
  {
    state: "NY",
    name: "New York",
    project: "residential",
    preliminaryDays: null,
    lienDays: 120,
    texasMonthsAfterLastMonth: null,
    citation: "N.Y. Lien Law § 10",
    note: "Four months is the published window for a single-family dwelling.",
  },
  {
    state: "TX",
    name: "Texas",
    project: "residential",
    preliminaryDays: null,
    lienDays: null,
    texasMonthsAfterLastMonth: 3,
    citation: "Tex. Prop. Code 53.052",
    note: "Residential: generally the 15th day of the third month after the month of last work.",
  },
  {
    state: "TX",
    name: "Texas",
    project: "commercial",
    preliminaryDays: null,
    lienDays: null,
    texasMonthsAfterLastMonth: 4,
    citation: "Tex. Prop. Code 53.052",
    note: "Non-residential: generally the 15th day of the fourth month after the month of last work.",
  },
];

export const LIEN_DISCLAIMER = "Verify with counsel. These dates are a starting table from the cited statutes, not legal advice, and they do not cover every project type.";

export function lienRule(state: string, project: "residential" | "commercial"): LienRule | null {
  return LIEN_RULES.find((rule) => rule.state === state && rule.project === project) ?? null;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function lienDeadline(rule: LienRule, lastWorkOn: Date): Date | null {
  if (rule.texasMonthsAfterLastMonth != null) {
    const month = lastWorkOn.getUTCMonth() + rule.texasMonthsAfterLastMonth;
    return new Date(Date.UTC(lastWorkOn.getUTCFullYear(), month, 15));
  }
  if (rule.lienDays == null) return null;
  return addDays(lastWorkOn, rule.lienDays);
}

export function preliminaryDeadline(rule: LienRule, firstWorkOn: Date): Date | null {
  if (rule.preliminaryDays == null) return null;
  return addDays(firstWorkOn, rule.preliminaryDays);
}

export function daysUntil(deadline: Date, today: Date): number {
  return Math.ceil((deadline.getTime() - today.getTime()) / 86_400_000);
}
