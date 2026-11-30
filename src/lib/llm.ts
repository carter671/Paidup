import { prisma } from "@/lib/db";
import { estimateCostMicrousd, withinAiBudget } from "@/lib/llm-cost";

export type LlmProviderName = "xai" | "openai";

type ChatResult = {
  text: string;
  promptTokens: number;
  completionTokens: number;
  model: string;
  provider: LlmProviderName;
};

function providerConfig(): { provider: LlmProviderName; apiKey: string; baseUrl: string; model: string } | null {
  const requested = (process.env.LLM_PROVIDER || "xai").toLowerCase();
  if (requested === "openai") {
    const apiKey = process.env.OPENAI_API_KEY || "";
    if (!apiKey) return null;
    return {
      provider: "openai",
      apiKey,
      baseUrl: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }
  const apiKey = process.env.XAI_API_KEY || "";
  if (!apiKey) return null;
  return {
    provider: "xai",
    apiKey,
    baseUrl: (process.env.XAI_BASE_URL || "https://api.x.ai/v1").replace(/\/$/, ""),
    model: process.env.XAI_MODEL || "grok-4",
  };
}

export function llmLimits() {
  return {
    callLimit: Number(process.env.AI_DAILY_CALL_LIMIT || 30),
    tokenLimit: Number(process.env.AI_DAILY_TOKEN_LIMIT || 80_000),
  };
}

async function usageToday(workspaceId: string) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const rows = await prisma.aiUsage.findMany({
    where: { workspaceId, createdAt: { gte: start }, fallback: false },
    select: { totalTokens: true },
  });
  return {
    callsToday: rows.length,
    tokensToday: rows.reduce((sum, row) => sum + row.totalTokens, 0),
  };
}

async function logUsage(input: {
  workspaceId: string;
  provider: string;
  model: string;
  task: string;
  promptTokens: number;
  completionTokens: number;
  fallback: boolean;
}) {
  await prisma.aiUsage.create({
    data: {
      workspaceId: input.workspaceId,
      provider: input.provider,
      model: input.model,
      task: input.task,
      promptTokens: input.promptTokens,
      completionTokens: input.completionTokens,
      totalTokens: input.promptTokens + input.completionTokens,
      estimatedCostMicrousd: input.fallback
        ? 0
        : estimateCostMicrousd(input.model, input.promptTokens, input.completionTokens),
      fallback: input.fallback,
    },
  });
}

async function chat(system: string, prompt: string): Promise<ChatResult> {
  const config = providerConfig();
  if (!config) throw new Error("No LLM key configured.");
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.3,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
    }),
  });
  const payload = (await response.json()) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  if (!response.ok) {
    throw new Error(payload.error?.message || `LLM request failed (${response.status}).`);
  }
  const text = payload.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("LLM returned an empty completion.");
  return {
    text,
    promptTokens: payload.usage?.prompt_tokens ?? 0,
    completionTokens: payload.usage?.completion_tokens ?? 0,
    model: config.model,
    provider: config.provider,
  };
}

export async function complete(input: {
  workspaceId: string;
  task: string;
  system: string;
  prompt: string;
  fallback: string;
}): Promise<{ text: string; source: "llm" | "fallback" }> {
  const config = providerConfig();
  const limits = llmLimits();
  if (!config) {
    await logUsage({
      workspaceId: input.workspaceId,
      provider: "fallback",
      model: "deterministic",
      task: input.task,
      promptTokens: 0,
      completionTokens: 0,
      fallback: true,
    });
    return { text: input.fallback, source: "fallback" };
  }
  const used = await usageToday(input.workspaceId);
  if (!withinAiBudget({ ...used, ...limits })) {
    await logUsage({
      workspaceId: input.workspaceId,
      provider: config.provider,
      model: config.model,
      task: input.task,
      promptTokens: 0,
      completionTokens: 0,
      fallback: true,
    });
    return { text: input.fallback, source: "fallback" };
  }
  try {
    const result = await chat(input.system, input.prompt);
    await logUsage({
      workspaceId: input.workspaceId,
      provider: result.provider,
      model: result.model,
      task: input.task,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      fallback: false,
    });
    return { text: result.text, source: "llm" };
  } catch {
    await logUsage({
      workspaceId: input.workspaceId,
      provider: config.provider,
      model: config.model,
      task: input.task,
      promptTokens: 0,
      completionTokens: 0,
      fallback: true,
    });
    return { text: input.fallback, source: "fallback" };
  }
}
