import { PrismaClient } from "@prisma/client";
import { applyIndustryTemplate } from "../src/lib/apply-template";
import { invoiceClosedRental } from "../src/lib/rentals";
import { addDays } from "../src/lib/format";

export async function seedConstruction(prisma: PrismaClient, ownerId: string, northfieldId: string, mapleId: string) {
  for (const slug of ["pine-roofing", "harbor-rolloff"]) {
    const prior = await prisma.workspace.findUnique({ where: { slug } });
    if (prior) await prisma.workspace.delete({ where: { id: prior.id } });
  }
  await applyIndustryTemplate(northfieldId, "general-contractor");
  await prisma.client.update({ where: { id: mapleId }, data: { portalToken: "maple-ridge-portal" } });

  const estimate = await prisma.estimate.create({
    data: {
      workspaceId: northfieldId,
      clientId: mapleId,
      number: "EST-204",
      status: "SENT",
      publicToken: "est-maple-kitchen",
      issueDate: addDays(new Date(), -12),
      validUntil: addDays(new Date(), 18),
      depositBps: 1000,
      notes: "Kitchen remodel. Allowance for counters. Deposit starts demo.",
      lines: {
        create: [
          { description: "Demo and haul", quantityHundredths: 100, unit: "each", unitAmountCents: 180000, sort: 0 },
          { description: "Cabinet install", quantityHundredths: 100, unit: "each", unitAmountCents: 640000, sort: 1 },
        ],
      },
    },
  });

  const job = await prisma.job.create({
    data: {
      workspaceId: northfieldId,
      clientId: mapleId,
      number: "JOB-118",
      name: "Maple Ridge kitchen",
      jobType: "Remodel",
      status: "ACTIVE",
      budgetCents: 720000,
      retainageBps: 1000,
      sovLines: {
        create: [
          { code: "01", description: "Demo and haul", scheduledCents: 180000, sort: 0 },
          { code: "02", description: "Rough carpentry", scheduledCents: 420000, sort: 1 },
          { code: "03", description: "Cabinets and tops", scheduledCents: 640000, sort: 2 },
        ],
      },
    },
    include: { sovLines: true },
  });

  const demoLine = job.sovLines.find((line) => line.code === "01")!;
  const rough = job.sovLines.find((line) => line.code === "02")!;
  const invoice = await prisma.invoice.create({
    data: {
      workspaceId: northfieldId,
      clientId: mapleId,
      jobId: job.id,
      number: "INV-1062",
      status: "SENT",
      kind: "progress",
      issueDate: addDays(new Date(), -2),
      dueDate: addDays(new Date(), 13),
      publicToken: "inv1062progress",
      sentAt: addDays(new Date(), -2),
      notes: "Application for payment 1 on JOB-118. Retainage 10%.",
      lines: {
        create: [
          { description: "01 Demo and haul (100% complete, retainage held)", quantityHundredths: 100, unitAmountCents: 162000 },
          { description: "02 Rough carpentry (50% complete, retainage held)", quantityHundredths: 100, unitAmountCents: 189000 },
        ],
      },
    },
  });
  await prisma.draw.create({
    data: {
      jobId: job.id,
      number: 1,
      periodTo: addDays(new Date(), -2),
      invoiceId: invoice.id,
      lines: {
        create: [
          { sovLineId: demoLine.id, percentCompleteBps: 10000, previouslyBilledCents: 0 },
          { sovLineId: rough.id, percentCompleteBps: 5000, previouslyBilledCents: 0 },
        ],
      },
    },
  });

  await prisma.changeOrder.create({
    data: {
      workspaceId: northfieldId,
      jobId: job.id,
      number: "CO-1",
      title: "Move the pantry wall",
      description: "Shift the pantry 18 inches and reframe the header.",
      amountCents: 240000,
      status: "SENT",
      publicToken: "co-maple-pantry",
    },
  });

  await prisma.lienWaiver.create({
    data: {
      workspaceId: northfieldId,
      jobId: job.id,
      kind: "CONDITIONAL",
      scope: "PROGRESS",
      throughDate: addDays(new Date(), -2),
      amountCents: 351000,
      claimant: "Northfield Contracting",
      signedName: "Cole Brennan",
    },
  });

  await prisma.expense.create({
    data: {
      workspaceId: northfieldId,
      jobId: job.id,
      vendorName: "Home Depot",
      categoryCode: "5000",
      amountCents: 84250,
      memo: "Lumber for the kitchen",
      incurredOn: addDays(new Date(), -6),
    },
  });

  const vendor = await prisma.vendor.create({
    data: {
      workspaceId: northfieldId,
      name: "Ortiz Drywall",
      email: "ap@ortizdrywall.example",
      is1099: true,
      taxIdLast4: "4421",
      ytdPaidCents: 1860000,
    },
  });
  await prisma.vendorBill.create({
    data: {
      workspaceId: northfieldId,
      vendorId: vendor.id,
      jobId: job.id,
      number: "OD-331",
      amountCents: 240000,
      dueDate: addDays(new Date(), 10),
      memo: "Hang and finish, kitchen",
    },
  });

  void estimate;

  await seedOtherShops(prisma, ownerId);
}

async function seedOtherShops(prisma: PrismaClient, ownerId: string) {
  const now = new Date();
  const roofing = await prisma.workspace.create({
    data: {
      name: "Pine Roofing Co.",
      slug: "pine-roofing",
      email: "office@pineroofing.example",
      phone: "555-0190",
      demo: true,
      onboarded: true,
      members: { create: { userId: ownerId, role: "OWNER" } },
      billing: { create: { status: "ACTIVE", interval: "month", launchedAt: addDays(now, -20), setupFeeCents: 99700, setupFeeChargedAt: addDays(now, -20) } },
      clients: {
        create: { name: "Cedar Street Bungalow", email: "owner@cedarstreet.example", portalToken: "cedar-portal", paymentTermsDays: 10 },
      },
    },
    include: { clients: true },
  });
  await applyIndustryTemplate(roofing.id, "roofing");
  await prisma.estimate.create({
    data: {
      workspaceId: roofing.id,
      clientId: roofing.clients[0].id,
      number: "EST-12",
      status: "SENT",
      publicToken: "est-pine-roof",
      issueDate: now,
      validUntil: addDays(now, 21),
      depositBps: 4000,
      notes: "One layer tear-off. Extra layers are a change order.",
      lines: { create: [{ description: "Architectural shingle", quantityHundredths: 2800, unit: "square", unitAmountCents: 42500 }] },
    },
  });

  const roll = await prisma.workspace.create({
    data: {
      name: "Harbor Roll-Off",
      slug: "harbor-rolloff",
      email: "dispatch@harborrolloff.example",
      phone: "555-0177",
      demo: true,
      onboarded: true,
      members: { create: { userId: ownerId, role: "OWNER" } },
      billing: { create: { status: "ACTIVE", interval: "month", launchedAt: addDays(now, -20), setupFeeCents: 99700, setupFeeChargedAt: addDays(now, -20) } },
      clients: { create: { name: "Oak Street Remodel", email: "gc@oakstreet.example", paymentTermsDays: 0 } },
    },
    include: { clients: true },
  });
  await applyIndustryTemplate(roll.id, "dumpster");
  await prisma.workspace.update({ where: { id: roll.id }, data: { booksMode: "alongside", projectState: "OH" } });
  const client = roll.clients[0];
  const job = await prisma.job.create({
    data: {
      workspaceId: roll.id,
      clientId: client.id,
      number: "JOB-14",
      name: "20-yard at Oak Street",
      jobType: "Drop",
      budgetCents: 40000,
      retainageBps: 0,
    },
  });
  const rental = await prisma.rental.create({
    data: {
      workspaceId: roll.id,
      jobId: job.id,
      clientId: client.id,
      containerYards: 20,
      includedDays: 7,
      includedTonsHundredths: 200,
      extraDayCents: 1500,
      overagePerTonCents: 8500,
      flatCents: 47500,
      dropOn: addDays(now, -11),
      pickupOn: addDays(now, 0),
      tonsHundredths: 350,
      notes: "Scale ticket 3.5 tons. Four days past the included week.",
    },
  });
  await invoiceClosedRental(rental.id);
}
