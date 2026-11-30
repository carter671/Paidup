import { createHmac } from "node:crypto";
import { prisma } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto-box";

export const WEBHOOK_EVENTS = ["client.created", "invoice.sent", "invoice.paid", "payment.received"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export async function emitEvent(workspaceId: string, event: WebhookEvent, data: unknown) {
  const hooks = await prisma.outboundWebhook.findMany({
    where: { workspaceId, enabled: true },
  });
  await Promise.all(
    hooks
      .filter((hook) => hook.events.includes(event) || hook.events.includes("*"))
      .map(async (hook) => {
        const body = JSON.stringify({
          id: crypto.randomUUID(),
          type: event,
          created: new Date().toISOString(),
          data,
        });
        let status = "failed";
        let responseCode: number | null = null;
        let error: string | null = null;
        try {
          const secret = decryptSecret(hook.secretEnc);
          const signature = createHmac("sha256", secret).update(body).digest("hex");
          const response = await fetch(hook.url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-PaidUp-Event": event,
              "X-PaidUp-Signature": `sha256=${signature}`,
            },
            body,
            signal: AbortSignal.timeout(5000),
          });
          responseCode = response.status;
          status = response.ok ? "delivered" : "failed";
          if (!response.ok) error = `HTTP ${response.status}`;
        } catch (err) {
          error = err instanceof Error ? err.message : "Delivery failed";
        }
        await prisma.webhookDelivery.create({
          data: { webhookId: hook.id, event, status, responseCode, error },
        });
      }),
  );
}
