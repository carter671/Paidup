import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

const handler = toNextJsHandler(auth);

async function guarded(request: Request, method: "GET" | "POST") {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const path = new URL(request.url).pathname;
  const tight = /sign-in|sign-up|request-password-reset|magic-link|send-verification/.test(path);
  const decision = rateLimit(`auth:${ip}:${path}`, tight ? 8 : 40, 60_000);
  if (!decision.ok) {
    return Response.json({ error: "Too many attempts. Wait a minute and try again." }, { status: 429 });
  }
  return method === "GET" ? handler.GET(request) : handler.POST(request);
}

export function GET(request: Request) {
  return guarded(request, "GET");
}

export function POST(request: Request) {
  return guarded(request, "POST");
}
