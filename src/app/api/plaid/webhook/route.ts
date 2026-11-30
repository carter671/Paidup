import { prisma } from "@/lib/db";
import { plaidConfigured, syncPlaidConnection } from "@/lib/integrations";

export async function POST(request: Request) {
  if (!plaidConfigured()) return Response.json({ error: "Plaid is not configured." }, { status: 503 });
  const body = (await request.json()) as { webhook_type?: string; webhook_code?: string; item_id?: string };
  const itemId = body.item_id;
  if (!itemId) return Response.json({ ok: true });
  const connection = await prisma.integrationConnection.findFirst({
    where: { provider: "plaid", externalId: itemId },
  });
  if (!connection) return Response.json({ ok: true });
  if (body.webhook_code === "ITEM_LOGIN_REQUIRED" || body.webhook_code === "PENDING_DISCONNECT") {
    await prisma.integrationConnection.update({
      where: { id: connection.id },
      data: { status: "NEEDS_RECONNECT", lastError: body.webhook_code },
    });
    return Response.json({ ok: true });
  }
  if (body.webhook_code === "SYNC_UPDATES_AVAILABLE" || body.webhook_type === "TRANSACTIONS") {
    await syncPlaidConnection(connection.id).catch(() => undefined);
  }
  return Response.json({ ok: true });
}
