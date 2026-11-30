import { prisma } from "@/lib/db";
import { chartFor } from "@/lib/coa";
import { templateById } from "@/lib/templates";

export async function applyIndustryTemplate(workspaceId: string, templateId: string, options?: { onboarded?: boolean }) {
  const template = templateById(templateId);
  await prisma.catalogItem.deleteMany({ where: { workspaceId } });
  await prisma.workspace.update({
    where: { id: workspaceId },
    data: {
      templateId: template.id,
      trade: template.id,
      paymentTermsDays: template.paymentTermsDays,
      depositBps: template.depositBps,
      defaultTaxBps: template.taxBps,
      onboarded: options?.onboarded !== false,
    },
  });
  await prisma.reminderConfig.upsert({
    where: { workspaceId },
    create: {
      workspaceId,
      enabled: true,
      steps: template.reminderDays.map((day, index) => ({
        day,
        tone: (["friendly", "clear", "firm"] as const)[Math.min(index, 2)],
      })),
    },
    update: {
      steps: template.reminderDays.map((day, index) => ({
        day,
        tone: (["friendly", "clear", "firm"] as const)[Math.min(index, 2)],
      })),
    },
  });
  await prisma.catalogItem.createMany({
    data: template.catalog.map((line) => ({
      workspaceId,
      name: line.name,
      unit: line.unit,
      unitAmountCents: line.unitAmountCents,
      category: line.category,
    })),
  });
  for (const account of chartFor(template.id)) {
    await prisma.ledgerAccount.upsert({
      where: { workspaceId_code: { workspaceId, code: account.code } },
      create: { workspaceId, code: account.code, name: account.name, type: account.type },
      update: { name: account.name, type: account.type },
    });
  }
  for (const account of template.expenseMap) {
    await prisma.ledgerAccount.upsert({
      where: { workspaceId_code: { workspaceId, code: account.code } },
      create: { workspaceId, code: account.code, name: account.name, type: "EXPENSE" },
      update: { name: account.name },
    });
  }
  await prisma.activity.create({
    data: {
      workspaceId,
      type: "template.applied",
      message: `Business type set to ${template.name}.`,
    },
  });
  return template;
}
