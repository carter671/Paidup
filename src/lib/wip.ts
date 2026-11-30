export type SovProgress = { scheduledCents: number; percentCompleteBps: number };

export type JobWip = {
  contractCents: number;
  earnedCents: number;
  billedCents: number;
  costCents: number;
  overBilledCents: number;
  underBilledCents: number;
  profitCents: number;
};

export function jobWip(input: { lines: SovProgress[]; billedCents: number; costCents: number }): JobWip {
  const contractCents = input.lines.reduce((sum, line) => sum + Math.max(0, line.scheduledCents), 0);
  const earnedCents = input.lines.reduce((sum, line) => {
    const percent = Math.min(10_000, Math.max(0, line.percentCompleteBps));
    return sum + Math.round((Math.max(0, line.scheduledCents) * percent) / 10_000);
  }, 0);
  const billedCents = Math.max(0, input.billedCents);
  const costCents = Math.max(0, input.costCents);
  return {
    contractCents,
    earnedCents,
    billedCents,
    costCents,
    overBilledCents: Math.max(0, billedCents - earnedCents),
    underBilledCents: Math.max(0, earnedCents - billedCents),
    profitCents: earnedCents - costCents,
  };
}

export type G702 = {
  contractToDateCents: number;
  completedCents: number;
  retainageCents: number;
  earnedLessRetainageCents: number;
  previousCertificatesCents: number;
  currentDueCents: number;
};

export function g702(input: {
  originalCents: number;
  changeCents: number;
  completedCents: number;
  retainageCents: number;
  previousCertificatesCents: number;
}): G702 {
  const contractToDateCents = input.originalCents + input.changeCents;
  const retainageCents = Math.max(0, input.retainageCents);
  const earnedLessRetainageCents = input.completedCents - retainageCents;
  return {
    contractToDateCents,
    completedCents: input.completedCents,
    retainageCents,
    earnedLessRetainageCents,
    previousCertificatesCents: input.previousCertificatesCents,
    currentDueCents: earnedLessRetainageCents - input.previousCertificatesCents,
  };
}
