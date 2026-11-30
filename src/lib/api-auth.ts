import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export function hashApiKey(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateApiKey(): { token: string; prefix: string; hash: string } {
  const token = `pu_test_${randomBytes(24).toString("hex")}`;
  return { token, prefix: token.slice(0, 12), hash: hashApiKey(token) };
}

export async function authenticateApi(request: Request) {
  const header = request.headers.get("authorization") || "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token.startsWith("pu_test_")) return null;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = rateLimit(`api:${token.slice(0, 12)}:${ip}`, 120, 60_000);
  if (!limit.ok) return { error: "rate_limited" as const };
  const key = await prisma.apiKey.findUnique({ where: { hash: hashApiKey(token) } });
  if (!key || key.revokedAt) return null;
  await prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } });
  return { workspaceId: key.workspaceId, keyId: key.id };
}
