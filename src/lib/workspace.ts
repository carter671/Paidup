import { prisma } from "@/lib/db";
import { DEFAULT_CHART } from "@/lib/categorize";
import { seatLimit, type BillingSnapshot } from "@/lib/features";
import { slugify } from "@/lib/format";
import { randomToken } from "@/lib/ids";
import { trialEndsAt } from "@/lib/billing-rules";
import { planCatalog } from "@/lib/plans";
import { DEFAULT_REMINDER_STEPS } from "@/lib/reminders";

export async function createTrialWorkspace(
  user: { id: string; email: string; name: string },
  businessName?: string,
) {
  const plan = planCatalog();
  const name = businessName?.trim() || `${user.name.split(" ")[0] || "My"} business`;
  let slug = slugify(name);
  const taken = await prisma.workspace.findUnique({ where: { slug } });
  if (taken) slug = `${slug}-${randomToken(2)}`;
  const workspace = await prisma.workspace.create({
    data: {
      name,
      slug,
      email: user.email,
      billing: {
        create: {
          status: "TRIALING",
          trialEndsAt: trialEndsAt(new Date(), plan.trialDays),
          setupFeeCents: plan.setupFeeCents,
        },
      },
      members: { create: { userId: user.id, role: "OWNER" } },
      reminderConfig: { create: { enabled: true, steps: DEFAULT_REMINDER_STEPS } },
      ledger: { create: DEFAULT_CHART.map((account) => ({ ...account })) },
      activities: {
        create: {
          type: "workspace.created",
          message: `${name} started a ${plan.trialDays}-day PaidUp trial.`,
        },
      },
    },
    include: { billing: true },
  });
  return workspace;
}

export async function acceptInvite(token: string, user: { id: string; email: string; name: string }) {
  const invite = await prisma.invite.findUnique({ where: { token }, include: { workspace: { include: { billing: true } } } });
  if (!invite || invite.acceptedAt || invite.expiresAt.getTime() < Date.now()) return null;
  if (invite.email.toLowerCase() !== user.email.toLowerCase()) return null;
  const existing = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: user.id, workspaceId: invite.workspaceId } },
  });
  if (existing) {
    await prisma.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
    return existing;
  }
  const members = await prisma.membership.count({ where: { workspaceId: invite.workspaceId } });
  const billing = invite.workspace.billing;
  const snapshot: BillingSnapshot | null = billing
    ? {
        status: billing.status,
        trialEndsAt: billing.trialEndsAt,
        addons: billing.addons,
        seatQty: billing.seatQty,
      }
    : null;
  if (members >= seatLimit(snapshot)) return null;
  const membership = await prisma.membership.create({
    data: { userId: user.id, workspaceId: invite.workspaceId, role: invite.role },
  });
  await prisma.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
  await prisma.activity.create({
    data: {
      workspaceId: invite.workspaceId,
      type: "team.joined",
      message: `${user.name} joined as ${invite.role.toLowerCase()}.`,
    },
  });
  return membership;
}
