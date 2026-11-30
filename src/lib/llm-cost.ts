export type TokenRates = { inputPerMillion: number; outputPerMillion: number };

/** Documented estimates in USD per 1M tokens. Not a bill from xAI. */
export const MODEL_RATES: Record<string, TokenRates> = {
  "grok-4": { inputPerMillion: 3, outputPerMillion: 15 },
  "grok-4-fast": { inputPerMillion: 0.2, outputPerMillion: 0.5 },
  "grok-3": { inputPerMillion: 3, outputPerMillion: 15 },
  "grok-3-mini": { inputPerMillion: 0.3, outputPerMillion: 0.5 },
  "gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
};

const DEFAULT_RATES: TokenRates = { inputPerMillion: 3, outputPerMillion: 15 };

export function ratesFor(model: string): TokenRates {
  return MODEL_RATES[model] ?? DEFAULT_RATES;
}

export function estimateCostMicrousd(model: string, promptTokens: number, completionTokens: number): number {
  const rates = ratesFor(model);
  const usd =
    (Math.max(0, promptTokens) / 1_000_000) * rates.inputPerMillion +
    (Math.max(0, completionTokens) / 1_000_000) * rates.outputPerMillion;
  return Math.round(usd * 1_000_000);
}

export function withinAiBudget(input: {
  callsToday: number;
  tokensToday: number;
  callLimit: number;
  tokenLimit: number;
}): boolean {
  return input.callsToday < input.callLimit && input.tokensToday < input.tokenLimit;
}
