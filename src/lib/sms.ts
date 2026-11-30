import { prisma } from "@/lib/db";

export function smsConfigured(): boolean {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);
}

/** Twilio when the three env vars are set. Otherwise the message is logged and not sent. */
export async function sendSms(input: { to: string; body: string; workspaceId?: string }): Promise<{ status: "sent" | "noop"; id: string }> {
  let status: "sent" | "noop" = "noop";
  if (smsConfigured() && input.to) {
    const sid = process.env.TWILIO_ACCOUNT_SID!;
    const token = process.env.TWILIO_AUTH_TOKEN!;
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: input.to,
        From: process.env.TWILIO_FROM_NUMBER!,
        Body: input.body,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(detail.slice(0, 180) || "The text didn't send.");
    }
    status = "sent";
  }
  const log = await prisma.smsLog.create({
    data: { workspaceId: input.workspaceId, to: input.to || "missing", body: input.body, status },
  });
  return { status, id: log.id };
}
