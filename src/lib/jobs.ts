import { prisma } from "@/lib/db";
import { categorizeByRule } from "@/lib/categorize";
import { sendEmail, appUrl } from "@/lib/email";
import { dashboardFigures, morningBrief } from "@/lib/dashboard";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { complete } from "@/lib/llm";
import { daysPastDue } from "@/lib/money";
import { nextReminder, reminderFallback, type ReminderStep } from "@/lib/reminders";
import { addMonths, sentence } from "@/lib/format";
import { randomToken } from "@/lib/ids";
import { mergeProvider, qboProvider, syncPlaidConnection } from "@/lib/integrations";
import { hasAddon, type BillingSnapshot } from "@/lib/features";
import { billClosedRentals } from "@/lib/rentals";
import { runCollections } from "@/lib/collections-run";

async function runNamed(name: string, fn: () => Promise<string>) {
  const run = await prisma.jobRun.create({ data: { name, status: "running" } });
  try {
    const detail = await fn();
    await prisma.jobRun.update({
      where: { id: run.id },
      data: { status: "ok", detail, finishedAt: new Date() },
    });
    return detail;
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Job failed";
    await prisma.jobRun.update({
      where: { id: run.id },
      data: { status: "error", detail, finishedAt: new Date() },
    });
    return detail;
  }
}

export async function runOverdueJob() {
  return runNamed("overdue", async () => {
    const invoices = await prisma.invoice.findMany({
      where: { status: { in: ["SENT", "VIEWED"] }, dueDate: { lt: new Date() } },
    });
    for (const invoice of invoices) {
      await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "OVERDUE" } });
    }
    return `Marked ${invoices.length} invoices overdue.`;
  });
}

export async function runReminderJob() {
  return runNamed("reminders", async () => {
    const invoices = await prisma.invoice.findMany({
      where: { status: { in: ["SENT", "VIEWED", "OVERDUE", "PARTIAL"] } },
      include: { lines: true, payments: true, client: true, workspace: true, reminders: true },
    });
    let sent = 0;
    for (const invoice of invoices) {
      const config = await prisma.reminderConfig.findUnique({ where: { workspaceId: invoice.workspaceId } });
      const steps = (config?.steps as ReminderStep[] | null) ?? [
        { day: 3, tone: "friendly" },
        { day: 7, tone: "clear" },
        { day: 14, tone: "firm" },
      ];
      const snap = invoiceSnapshot(invoice);
      const step = nextReminder({
        daysOverdue: snap.daysPastDue,
        balanceCents: snap.balanceCents,
        status: snap.status,
        sentDays: invoice.reminders.map((touch) => touch.day),
        steps,
        enabled: config?.enabled ?? true,
      });
      if (!step) continue;
      const payUrl = `${appUrl()}/pay/${invoice.publicToken}`;
      const fallback = reminderFallback({
        tone: step.tone,
        business: invoice.workspace.name,
        client: invoice.client.contactName || invoice.client.name,
        number: invoice.number,
        amount: (snap.balanceCents / 100).toFixed(2),
        due: invoice.dueDate.toISOString().slice(0, 10),
        payUrl,
      });
      const copy = await complete({
        workspaceId: invoice.workspaceId,
        task: "reminder",
        system: "Write a short, polite invoice reminder for a trades business. No emoji. No hype. Plain sentences. Return only the email body.",
        prompt: `Tone: ${step.tone}. Business: ${invoice.workspace.name}. Client: ${invoice.client.name}. Invoice ${invoice.number}. Balance $${(snap.balanceCents / 100).toFixed(2)}. Due ${invoice.dueDate.toISOString().slice(0, 10)}. Pay link: ${payUrl}.`,
        fallback: fallback.body,
      });
      const delivery = await sendEmail({
        to: invoice.client.email,
        subject: fallback.subject,
        text: copy.text,
        workspaceId: invoice.workspaceId,
      });
      await prisma.reminderTouch.create({
        data: {
          workspaceId: invoice.workspaceId,
          invoiceId: invoice.id,
          day: step.day,
          subject: fallback.subject,
          body: copy.text,
          status: delivery.stubbed ? "stubbed" : "sent",
          providerId: delivery.id,
        },
      });
      await prisma.activity.create({
        data: {
          workspaceId: invoice.workspaceId,
          type: "reminder.sent",
          message: sentence(`Day ${step.day} reminder on ${invoice.number} to ${invoice.client.name}`),
          entityType: "invoice",
          entityId: invoice.id,
        },
      });
      sent += 1;
    }
    return `Sent ${sent} reminders.`;
  });
}

export async function runCategorizeJob() {
  return runNamed("categorize", async () => {
    const txns = await prisma.bankTransaction.findMany({
      where: { status: "UNREVIEWED", ledgerAccountId: null },
      take: 100,
    });
    let updated = 0;
    for (const txn of txns) {
      const guess = categorizeByRule(txn.description, txn.amountCents);
      let code = guess.code;
      let confidence = guess.confidence;
      if (confidence < 85) {
        const accounts = await prisma.ledgerAccount.findMany({ where: { workspaceId: txn.workspaceId } });
        const list = accounts.map((account) => `${account.code} ${account.name}`).join("\n");
        const result = await complete({
          workspaceId: txn.workspaceId,
          task: "categorize",
          system: "Categorize one bank transaction. Reply with CODE|confidence only.",
          prompt: `Accounts:\n${list}\nTransaction: ${txn.description} amount_cents=${txn.amountCents}`,
          fallback: `${guess.code}|${guess.confidence}`,
        });
        const [parsedCode, parsedConfidence] = result.text.split("|");
        if (parsedCode && accounts.some((account) => account.code === parsedCode.trim())) {
          code = parsedCode.trim();
          confidence = Number(parsedConfidence) || guess.confidence;
        }
      }
      const ledger = await prisma.ledgerAccount.findUnique({
        where: { workspaceId_code: { workspaceId: txn.workspaceId, code } },
      });
      await prisma.bankTransaction.update({
        where: { id: txn.id },
        data: {
          ledgerAccountId: ledger?.id,
          confidence,
          status: confidence >= 92 ? "CONFIRMED" : "UNREVIEWED",
        },
      });
      updated += 1;
    }
    return `Categorized ${updated} transactions.`;
  });
}

export async function runBriefJob() {
  return runNamed("brief", async () => {
    const workspaces = await prisma.workspace.findMany({ select: { id: true, name: true } });
    for (const workspace of workspaces) {
      const invoices = await prisma.invoice.findMany({
        where: { workspaceId: workspace.id, status: { notIn: ["VOID", "DRAFT"] } },
        include: { client: true, lines: true, payments: true },
        orderBy: { dueDate: "asc" },
      });
      const figures = dashboardFigures(
        invoices.map((invoice) => {
          const snap = invoiceSnapshot(invoice);
          return {
            id: invoice.id,
            number: invoice.number,
            clientId: invoice.clientId,
            clientName: invoice.client.name,
            status: snap.status,
            issueDate: invoice.issueDate,
            dueDate: invoice.dueDate,
            paidAt: invoice.paidAt,
            balanceCents: snap.balanceCents,
            daysPastDue: snap.daysPastDue,
          };
        }),
      );
      const fallback = morningBrief(workspace.name, figures);
      const copy = await complete({
        workspaceId: workspace.id,
        task: "brief",
        system: "Write a four-line morning brief for a contractor. Specific names and amounts. No hype.",
        prompt: fallback,
        fallback,
      });
      await prisma.dailyBrief.create({
        data: {
          workspaceId: workspace.id,
          briefDate: new Date(),
          source: copy.source,
          content: { text: copy.text },
        },
      });
    }
    return `Wrote ${workspaces.length} briefs.`;
  });
}

export async function runRecurringJob() {
  return runNamed("recurring", async () => {
    const due = await prisma.recurringSchedule.findMany({
      where: { active: true, nextRunOn: { lte: new Date() } },
    });
    let created = 0;
    for (const schedule of due) {
      const template = schedule.templateJson as {
        lines: { description: string; quantityHundredths: number; unitAmountCents: number }[];
        taxRateBps?: number;
        discountType?: "NONE" | "PERCENT" | "FIXED";
        discountValue?: number;
        notes?: string;
        netDays?: number;
      };
      const workspace = await prisma.workspace.update({
        where: { id: schedule.workspaceId },
        data: { nextInvoiceNumber: { increment: 1 } },
      });
      const issue = new Date();
      const dueDate = new Date(issue);
      dueDate.setUTCDate(dueDate.getUTCDate() + (template.netDays ?? 14));
      await prisma.invoice.create({
        data: {
          workspaceId: schedule.workspaceId,
          clientId: schedule.clientId,
          number: `INV-${workspace.nextInvoiceNumber}`,
          status: schedule.autoSend ? "SENT" : "DRAFT",
          issueDate: issue,
          dueDate,
          taxRateBps: template.taxRateBps ?? 0,
          discountType: template.discountType ?? "NONE",
          discountValue: template.discountValue ?? 0,
          notes: template.notes,
          publicToken: randomToken(16),
          sentAt: schedule.autoSend ? new Date() : null,
          scheduleId: schedule.id,
          lines: { create: template.lines },
        },
      });
      const next = schedule.interval === "WEEKLY"
        ? new Date(schedule.nextRunOn.getTime() + 7 * 86400000)
        : schedule.interval === "QUARTERLY"
          ? addMonths(schedule.nextRunOn, 3)
          : addMonths(schedule.nextRunOn, schedule.intervalCount || 1);
      await prisma.recurringSchedule.update({ where: { id: schedule.id }, data: { nextRunOn: next } });
      created += 1;
    }
    return `Created ${created} recurring invoices.`;
  });
}

export async function runTrialExpiryJob() {
  return runNamed("trial-expiry", async () => {
    const expired = await prisma.workspaceBilling.findMany({
      where: { status: "TRIALING", trialEndsAt: { lt: new Date() }, stripeSubscriptionId: null },
    });
    for (const billing of expired) {
      await prisma.workspaceBilling.update({ where: { id: billing.id }, data: { status: "CANCELED" } });
    }
    return `Closed ${expired.length} expired trials.`;
  });
}

export async function runSyncJob() {
  return runNamed("sync", async () => {
    const connections = await prisma.integrationConnection.findMany({
      where: { status: { in: ["CONNECTED", "ERROR"] } },
      include: { workspace: { include: { billing: true } } },
    });
    let ok = 0;
    for (const connection of connections) {
      try {
        if (connection.provider === "plaid") {
          await syncPlaidConnection(connection.id);
          ok += 1;
          continue;
        }
        const billing = connection.workspace.billing;
        const snapshot: BillingSnapshot | null = billing
          ? { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty }
          : null;
        if (!hasAddon(snapshot, "qbo_sync")) continue;
        if (connection.provider === "merge") await mergeProvider.importAll(connection.workspaceId, connection.id);
        if (connection.provider === "qbo") await qboProvider.importAll(connection.workspaceId, connection.id);
        ok += 1;
      } catch (error) {
        await prisma.syncLog.create({
          data: {
            workspaceId: connection.workspaceId,
            connectionId: connection.id,
            provider: connection.provider,
            action: "sync",
            status: "error",
            message: error instanceof Error ? error.message : "Sync failed",
          },
        });
      }
    }
    return `Synced ${ok} connections.`;
  });
}

export async function runLateFeeJob() {
  return runNamed("late-fees", async () => {
    const invoices = await prisma.invoice.findMany({
      where: { lateFeeApplied: false, lateFeeBps: { gt: 0 }, status: { in: ["OVERDUE", "PARTIAL", "SENT", "VIEWED"] } },
      include: { lines: true, payments: true, workspace: { include: { billing: true } } },
    });
    let applied = 0;
    for (const invoice of invoices) {
      const billing = invoice.workspace.billing;
      const snapshot: BillingSnapshot | null = billing
        ? { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty }
        : null;
      if (!hasAddon(snapshot, "payment_plans")) continue;
      if (daysPastDue(invoice.dueDate, new Date()) < 14) continue;
      const snap = invoiceSnapshot(invoice);
      const { lateFeeCents } = await import("@/lib/money");
      const fee = lateFeeCents(snap.balanceCents, invoice.lateFeeBps);
      if (fee <= 0) continue;
      await prisma.invoiceLine.create({
        data: {
          invoiceId: invoice.id,
          description: "Late fee",
          quantityHundredths: 100,
          unitAmountCents: fee,
          sort: 99,
        },
      });
      await prisma.invoice.update({ where: { id: invoice.id }, data: { lateFeeApplied: true } });
      applied += 1;
    }
    return `Applied ${applied} late fees.`;
  });
}

export async function runRentalJob() {
  return runNamed("rentals", async () => {
    const billed = await billClosedRentals();
    return `Billed ${billed} closed rentals.`;
  });
}

export async function runCollectionsJob() {
  return runNamed("collections", async () => {
    const result = await runCollections();
    return `Collections drafted ${result.drafted} and sent ${result.sent}.`;
  });
}

export async function runAllJobs() {
  const results = [];
  for (const job of [runOverdueJob, runReminderJob, runCategorizeJob, runRecurringJob, runLateFeeJob, runSyncJob, runBriefJob, runTrialExpiryJob, runRentalJob, runCollectionsJob]) {
    results.push(await job());
  }
  return results;
}
