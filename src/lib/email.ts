import { prisma } from "@/lib/db";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  workspaceId?: string;
};

export async function sendEmail(message: EmailMessage): Promise<{ id: string; stubbed: boolean }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    const row = await prisma.emailLog.create({
      data: {
        to: message.to,
        subject: message.subject,
        body: message.text,
        provider: "log",
        status: "stubbed",
        workspaceId: message.workspaceId,
      },
    });
    return { id: row.id, stubbed: true };
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || "PaidUp <billing@paidup.example>",
      to: [message.to],
      subject: message.subject,
      text: message.text,
    }),
  });
  const payload = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
  const row = await prisma.emailLog.create({
    data: {
      to: message.to,
      subject: message.subject,
      body: message.text,
      provider: "resend",
      status: response.ok ? "sent" : "failed",
      workspaceId: message.workspaceId,
    },
  });
  if (!response.ok) {
    throw new Error(payload.message || "Email provider rejected the message.");
  }
  return { id: payload.id || row.id, stubbed: false };
}

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}
