import { prisma } from "@/lib/db";
import { dueCollectionStep, stepKey, type CollectionStep } from "@/lib/collections";
import { DEFAULT_COLLECTION_STEPS } from "@/lib/collections";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { reminderFallback } from "@/lib/reminders";
import { money, formatDate } from "@/lib/format";
import { appUrl, sendEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";
import { complete } from "@/lib/llm";

export async function runCollections(workspaceId?: string) {
  const invoices = await prisma.invoice.findMany({
    where: {
      ...(workspaceId ? { workspaceId } : {}),
      status: { in: ["SENT", "VIEWED", "OVERDUE", "PARTIAL"] },
    },
    include: { lines: true, payments: true, client: true, collectionTouches: true, workspace: true },
  });
  let drafted = 0;
  let sent = 0;
  const today = new Date();
  for (const invoice of invoices) {
    const snap = invoiceSnapshot(invoice, today);
    const sentKeys = invoice.collectionTouches.filter((touch) => touch.status === "SENT").map((touch) => stepKey({ day: touch.day, channel: touch.channel as CollectionStep["channel"] }));
    const due = dueCollectionStep({
      daysOverdue: snap.daysPastDue,
      balanceCents: snap.balanceCents,
      status: snap.status,
      sentKeys,
      steps: DEFAULT_COLLECTION_STEPS,
      armed: invoice.client.collectionsArmed,
      promiseOn: invoice.client.promiseOn,
      today,
    });
    if (!due) continue;
    const already = invoice.collectionTouches.find((touch) => touch.day === due.step.day && touch.channel === due.step.channel);
    if (already) continue;
    const payUrl = `${appUrl()}/pay/${invoice.publicToken}`;
    const fallback = reminderFallback({
      tone: due.step.tone,
      business: invoice.workspace.name,
      client: invoice.client.name,
      number: invoice.number,
      amount: money(snap.balanceCents),
      due: formatDate(invoice.dueDate),
      payUrl,
    });
    const copy = await complete({
      workspaceId: invoice.workspaceId,
      task: "collection",
      system: "Write a short collections note for a contractor. Plain, specific, no threats. Include the pay link.",
      prompt: `${fallback.subject}\n${fallback.body}\nChannel: ${due.step.channel}. Customer type: ${invoice.client.partyType}.`,
      fallback: `${fallback.subject}\n${fallback.body}`,
    });
    const [subject, ...rest] = copy.text.split("\n");
    const body = rest.join("\n").trim() || fallback.body;
    if (due.mode === "draft") {
      await prisma.collectionTouch.create({
        data: {
          workspaceId: invoice.workspaceId,
          invoiceId: invoice.id,
          clientId: invoice.clientId,
          day: due.step.day,
          channel: due.step.channel,
          status: "DRAFT",
          subject: subject || fallback.subject,
          body,
        },
      });
      drafted += 1;
      continue;
    }
    if (due.step.channel === "sms") {
      await sendSms({
        to: invoice.client.phone || "",
        workspaceId: invoice.workspaceId,
        body: `${invoice.workspace.name}: ${invoice.number} for ${money(snap.balanceCents)} is open. Pay: ${payUrl}`,
      });
    } else {
      await sendEmail({
        to: invoice.client.email,
        subject: subject || fallback.subject,
        text: body,
        workspaceId: invoice.workspaceId,
      });
    }
    await prisma.collectionTouch.create({
      data: {
        workspaceId: invoice.workspaceId,
        invoiceId: invoice.id,
        clientId: invoice.clientId,
        day: due.step.day,
        channel: due.step.channel,
        status: "SENT",
        subject: subject || fallback.subject,
        body,
        sentAt: today,
      },
    });
    sent += 1;
  }
  return { drafted, sent };
}
