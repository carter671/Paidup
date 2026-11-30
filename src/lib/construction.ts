/** Construction and rental billing. Amounts are integer cents. Percents are basis points (10000 = 100%). */

export function depositCents(totalCents: number, depositBps: number): number {
  if (totalCents <= 0 || depositBps <= 0) return 0;
  return Math.min(totalCents, Math.round((totalCents * depositBps) / 10_000));
}

export function balanceAfterDeposit(totalCents: number, depositPaidCents: number): number {
  return Math.max(0, totalCents - Math.max(0, depositPaidCents));
}

export type DrawResult = {
  completedCents: number;
  thisPeriodCents: number;
  retainageCents: number;
  dueCents: number;
};

export function drawOnLine(input: {
  scheduledCents: number;
  percentCompleteBps: number;
  previouslyBilledCents: number;
  retainageBps: number;
}): DrawResult {
  const percent = Math.min(10_000, Math.max(0, input.percentCompleteBps));
  const completedCents = Math.round((Math.max(0, input.scheduledCents) * percent) / 10_000);
  const thisPeriodCents = Math.max(0, completedCents - Math.max(0, input.previouslyBilledCents));
  const retainageCents = Math.round((thisPeriodCents * Math.max(0, input.retainageBps)) / 10_000);
  return {
    completedCents,
    thisPeriodCents,
    retainageCents,
    dueCents: thisPeriodCents - retainageCents,
  };
}

export function contractAfterChange(contractCents: number, changeCents: number): number {
  return contractCents + changeCents;
}

export function jobMargin(contractCents: number, actualCents: number): { marginCents: number; marginBps: number } {
  const marginCents = contractCents - actualCents;
  const marginBps = contractCents > 0 ? Math.round((marginCents / contractCents) * 10_000) : 0;
  return { marginCents, marginBps };
}

export type RentalCharge = {
  daysOut: number;
  extraDays: number;
  extraDayCents: number;
  overageTons: number;
  overageCents: number;
  totalCents: number;
};

export function rentalDays(dropOn: Date, pickupOn: Date): number {
  const ms = Date.UTC(pickupOn.getUTCFullYear(), pickupOn.getUTCMonth(), pickupOn.getUTCDate())
    - Date.UTC(dropOn.getUTCFullYear(), dropOn.getUTCMonth(), dropOn.getUTCDate());
  return Math.max(0, Math.round(ms / 86_400_000));
}

export function rentalCharge(input: {
  flatCents: number;
  includedDays: number;
  includedTonsHundredths: number;
  extraDayCents: number;
  overagePerTonCents: number;
  deliveryCents: number;
  otherFeesCents: number;
  dropOn: Date;
  pickupOn: Date;
  tonsHundredths: number;
}): RentalCharge {
  const daysOut = rentalDays(input.dropOn, input.pickupOn);
  const extraDays = Math.max(0, daysOut - input.includedDays);
  const extraDayFees = extraDays * Math.max(0, input.extraDayCents);
  const overTonsHundredths = Math.max(0, input.tonsHundredths - input.includedTonsHundredths);
  const overageCents = Math.round((overTonsHundredths * Math.max(0, input.overagePerTonCents)) / 100);
  return {
    daysOut,
    extraDays,
    extraDayCents: extraDayFees,
    overageTons: overTonsHundredths / 100,
    overageCents,
    totalCents: input.flatCents + input.deliveryCents + input.otherFeesCents + extraDayFees + overageCents,
  };
}
