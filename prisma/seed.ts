import { hashPassword } from "better-auth/crypto";
import { seedConstruction } from "./seed-construction";
import { PrismaClient } from "@prisma/client";
import { DEFAULT_CHART } from "../src/lib/categorize";
import { DEFAULT_REMINDER_STEPS } from "../src/lib/reminders";
import { addDays } from "../src/lib/format";

const prisma = new PrismaClient();

async function user(email: string, name: string, password: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await prisma.session.deleteMany({ where: { userId: existing.id } });
    await prisma.account.deleteMany({ where: { userId: existing.id } });
    await prisma.membership.deleteMany({ where: { userId: existing.id } });
    await prisma.user.delete({ where: { id: existing.id } });
  }
  const created = await prisma.user.create({
    data: { email, name, emailVerified: true },
  });
  await prisma.account.create({
    data: {
      userId: created.id,
      providerId: "credential",
      accountId: created.id,
      password: await hashPassword(password),
    },
  });
  return created;
}

async function main() {
  const slug = "northfield";
  const prior = await prisma.workspace.findUnique({ where: { slug } });
  if (prior) await prisma.workspace.delete({ where: { id: prior.id } });

  const cole = await user("cole@northfield.example", "Cole Brennan", "Demo-paid1");
  const alex = await user("alex@northfield.example", "Alex Rivera", "Demo-paid1");
  const now = new Date();
  const launchedAt = addDays(now, -50);

  const workspace = await prisma.workspace.create({
    data: {
      name: "Northfield Contracting",
      slug,
      trade: "contractor",
      email: "office@northfield.example",
      phone: "555-0148",
      address: "18 Mill Street, Northfield",
      demo: true,
      paymentTermsDays: 14,
      defaultTaxBps: 0,
      nextInvoiceNumber: 1060,
      billing: {
        create: {
          status: "ACTIVE",
          interval: "month",
          launchedAt,
          setupFeeCents: 99700,
          setupFeeChargedAt: launchedAt,
          addons: ["extra_seats"],
          seatQty: 2,
        },
      },
      members: {
        create: [
          { userId: cole.id, role: "OWNER" },
          { userId: alex.id, role: "MEMBER" },
        ],
      },
      reminderConfig: { create: { enabled: true, steps: DEFAULT_REMINDER_STEPS } },
      ledger: { create: DEFAULT_CHART },
    },
  });

  await prisma.invite.create({
    data: {
      email: "sam@northfield.example",
      workspaceId: workspace.id,
      role: "MEMBER",
      token: "demo-invite-northfield",
      senderId: cole.id,
      expiresAt: addDays(now, 10),
    },
  });

  const clientRows: [string, string, string, number][] = [
    ["Maple Ridge Homes", "ap@mapleridge.example", "Dana Whitfield", 30],
    ["Oakwood Dev Group", "ap@oakwood.example", "Chris Lang", 30],
    ["Harbor Roofing Co.", "payables@harborroofing.example", "Luis Ortega", 14],
    ["Brightline Dental", "office@brightline.example", "Priya Shah", 14],
    ["Summit Landscaping", "hello@summitland.example", "Evan Brooks", 14],
    ["Cedar & Pine Interiors", "studio@cedarandpine.example", "Nora Ellis", 21],
    ["Lakeview Plumbing", "jobs@lakeview.example", "Matt Keene", 14],
  ];
  const clients = await Promise.all(
    clientRows.map(([name, email, contactName, terms]) =>
      prisma.client.create({
        data: {
          workspaceId: workspace.id,
          name,
          email,
          contactName,
          paymentTermsDays: Number(terms),
          address: "Demo address",
          notes: "Fictional client. Demo data.",
        },
      }),
    ),
  );
  const byName = Object.fromEntries(clients.map((client) => [client.name, client]));

  async function invoice(input: {
    client: string;
    number: string;
    issuedDaysAgo: number;
    dueDaysFromIssue: number;
    amount: number;
    description: string;
    status?: "SENT" | "VIEWED" | "OVERDUE" | "PARTIAL" | "PAID" | "DRAFT";
    paid?: number;
    viewed?: boolean;
  }) {
    const issue = addDays(now, -input.issuedDaysAgo);
    const due = addDays(issue, input.dueDaysFromIssue);
    const created = await prisma.invoice.create({
      data: {
        workspaceId: workspace.id,
        clientId: byName[input.client].id,
        number: input.number,
        status: input.status || "SENT",
        issueDate: issue,
        dueDate: due,
        publicToken: input.number.toLowerCase().replace(/[^a-z0-9]/g, ""),
        sentAt: input.status === "DRAFT" ? null : issue,
        viewedAt: input.viewed ? addDays(issue, 1) : null,
        paidAt: input.status === "PAID" ? addDays(due, 2) : null,
        notes: "Demo invoice for Northfield Contracting. Not a real bill.",
        lines: {
          create: [{ description: input.description, quantityHundredths: 100, unitAmountCents: input.amount }],
        },
      },
    });
    if (input.paid && input.paid > 0) {
      await prisma.payment.create({
        data: {
          workspaceId: workspace.id,
          invoiceId: created.id,
          amountCents: input.paid,
          method: "ACH",
          status: "SUCCEEDED",
          receiptNumber: `RCP-${input.number.slice(-4)}`,
          paidAt: input.status === "PAID" ? addDays(due, 2) : addDays(now, -3),
          note: "Demo payment",
        },
      });
    }
    return created;
  }

  const overdueA = await invoice({
    client: "Maple Ridge Homes",
    number: "INV-1042",
    issuedDaysAgo: 40,
    dueDaysFromIssue: 14,
    amount: 840000,
    description: "Kitchen rough-in",
    status: "OVERDUE",
    viewed: true,
  });
  await invoice({
    client: "Harbor Roofing Co.",
    number: "INV-1047",
    issuedDaysAgo: 28,
    dueDaysFromIssue: 14,
    amount: 520000,
    description: "Tear-off and dry-in",
    status: "OVERDUE",
  });
  await invoice({
    client: "Brightline Dental",
    number: "INV-1051",
    issuedDaysAgo: 24,
    dueDaysFromIssue: 14,
    amount: 215000,
    description: "Operatory lighting",
    status: "OVERDUE",
    viewed: true,
  });
  await invoice({
    client: "Oakwood Dev Group",
    number: "INV-1038",
    issuedDaysAgo: 70,
    dueDaysFromIssue: 21,
    amount: 1260000,
    description: "Building pad and utilities",
    status: "OVERDUE",
  });
  await invoice({
    client: "Summit Landscaping",
    number: "INV-1055",
    issuedDaysAgo: 10,
    dueDaysFromIssue: 14,
    amount: 330000,
    description: "Irrigation sleeve",
    status: "SENT",
  });
  await invoice({
    client: "Cedar & Pine Interiors",
    number: "INV-1056",
    issuedDaysAgo: 6,
    dueDaysFromIssue: 21,
    amount: 475000,
    description: "Millwork blocking",
    status: "VIEWED",
    viewed: true,
  });
  await invoice({
    client: "Lakeview Plumbing",
    number: "INV-1058",
    issuedDaysAgo: 4,
    dueDaysFromIssue: 14,
    amount: 190000,
    description: "Water heater swap",
    status: "SENT",
  });
  await invoice({
    client: "Maple Ridge Homes",
    number: "INV-1033",
    issuedDaysAgo: 50,
    dueDaysFromIssue: 14,
    amount: 980000,
    description: "Framing package",
    status: "PAID",
    paid: 980000,
  });
  await invoice({
    client: "Brightline Dental",
    number: "INV-1029",
    issuedDaysAgo: 45,
    dueDaysFromIssue: 14,
    amount: 215000,
    description: "Cabinet install",
    status: "PAID",
    paid: 215000,
  });
  await invoice({
    client: "Summit Landscaping",
    number: "INV-1027",
    issuedDaysAgo: 36,
    dueDaysFromIssue: 14,
    amount: 330000,
    description: "Retaining wall",
    status: "PAID",
    paid: 330000,
  });
  await invoice({
    client: "Lakeview Plumbing",
    number: "INV-1052",
    issuedDaysAgo: 20,
    dueDaysFromIssue: 14,
    amount: 640000,
    description: "Boiler replacement",
    status: "PARTIAL",
    paid: 200000,
    viewed: true,
  });
  await invoice({
    client: "Oakwood Dev Group",
    number: "INV-1010",
    issuedDaysAgo: 120,
    dueDaysFromIssue: 14,
    amount: 450000,
    description: "Site trailer hookup",
    status: "OVERDUE",
  });

  await prisma.reminderTouch.create({
    data: {
      workspaceId: workspace.id,
      invoiceId: overdueA.id,
      day: 3,
      subject: "Quick note on invoice INV-1042",
      body: "Demo reminder already logged.",
      status: "stubbed",
    },
  });

  const materials = await prisma.ledgerAccount.findUnique({ where: { workspaceId_code: { workspaceId: workspace.id, code: "5000" } } });
  const fuel = await prisma.ledgerAccount.findUnique({ where: { workspaceId_code: { workspaceId: workspace.id, code: "5200" } } });
  const income = await prisma.ledgerAccount.findUnique({ where: { workspaceId_code: { workspaceId: workspace.id, code: "4000" } } });
  const txns = [
    ["Home Depot lumber", -84250, materials?.id, 92, "CONFIRMED"],
    ["Shell fuel", -6400, fuel?.id, 90, "CONFIRMED"],
    ["Deposit INV-1033 Maple Ridge", 980000, income?.id, 99, "CONFIRMED"],
    ["Unknown transfer", -22000, null, null, "UNREVIEWED"],
    ["City permit desk", -18000, null, null, "UNREVIEWED"],
  ] as const;
  for (const [description, amount, ledgerAccountId, confidence, status] of txns) {
    await prisma.bankTransaction.create({
      data: {
        workspaceId: workspace.id,
        postedOn: addDays(now, -5),
        description,
        amountCents: amount,
        source: "csv",
        ledgerAccountId: ledgerAccountId || null,
        confidence,
        status,
      },
    });
  }

  await prisma.dailyBrief.create({
    data: {
      workspaceId: workspace.id,
      briefDate: now,
      source: "fallback",
      content: {
        text: "Oakwood Dev Group is the call today: INV-1038 is well past due.\nMaple Ridge still owes INV-1042.\nSummit and Cedar & Pine are coming due this stretch.\nA day-3 reminder is already on the Maple Ridge invoice.",
      },
    },
  });

  await prisma.activity.createMany({
    data: [
      { workspaceId: workspace.id, type: "demo", message: "Demo workspace loaded for fictional Northfield Contracting." },
      { workspaceId: workspace.id, type: "invoice.sent", message: "Sent INV-1058 to Lakeview Plumbing." },
      { workspaceId: workspace.id, type: "payment.received", message: "Summit Landscaping paid INV-1027." },
    ],
  });

  await seedConstruction(prisma, cole.id, workspace.id, byName["Maple Ridge Homes"].id);

  await prisma.workspace.update({ where: { id: workspace.id }, data: { projectState: "OH", booksMode: "standalone" } });
  await prisma.job.updateMany({ where: { workspaceId: workspace.id, number: "JOB-118" }, data: { lastWorkOn: addDays(now, -60) } });
  await prisma.invoice.updateMany({ where: { workspaceId: workspace.id, number: "INV-1062" }, data: { retainageHeldCents: 39000 } });
  await prisma.vendorBill.updateMany({ where: { workspaceId: workspace.id, number: "OD-331" }, data: { retainageHeldCents: 24000 } });
  const late = await prisma.invoice.findFirst({ where: { workspaceId: workspace.id, number: "INV-1047" } });
  if (late) {
    await prisma.collectionTouch.create({
      data: {
        workspaceId: workspace.id,
        invoiceId: late.id,
        clientId: late.clientId,
        day: 3,
        channel: "email",
        status: "DRAFT",
        subject: "Invoice INV-1047 is past due",
        body: "Hi Harbor Roofing,\n\nINV-1047 is still open. The pay link is on the invoice. If a check is already out, tell us the date and we'll pause the sequence.",
      },
    });
  }
  await prisma.matchRule.create({ data: { workspaceId: workspace.id, contains: "shell", accountCode: "5200" } });
  const bank = await prisma.bankAccount.findFirst({ where: { workspaceId: workspace.id } });
  await prisma.bankTransaction.create({
    data: {
      workspaceId: workspace.id,
      bankAccountId: bank?.id,
      postedOn: addDays(now, -2),
      description: "Shell fuel",
      amountCents: -6400,
      source: "csv",
      status: "UNREVIEWED",
      reconciled: false,
    },
  });
  const cash = await prisma.ledgerAccount.findFirst({ where: { workspaceId: workspace.id, code: "1000" } });
  const equity = await prisma.ledgerAccount.findFirst({ where: { workspaceId: workspace.id, code: "3000" } });
  if (cash && equity) {
    await prisma.journalEntry.create({
      data: {
        workspaceId: workspace.id,
        number: "JE-1001",
        entryDate: now,
        memo: "Opening cash",
        source: "manual",
        lines: {
          create: [
            { accountId: cash.id, debitCents: 1845000, creditCents: 0 },
            { accountId: equity.id, debitCents: 0, creditCents: 1845000 },
          ],
        },
      },
    });
  }
  const harbor = byName["Harbor Roofing Co."];
  await prisma.invoice.create({
    data: {
      workspaceId: workspace.id,
      clientId: harbor.id,
      number: "IMP-40",
      status: "PAID",
      issueDate: addDays(launchedAt, -80),
      dueDate: addDays(launchedAt, -40),
      paidAt: addDays(launchedAt, -40),
      externalSource: "quickbooks",
      publicToken: "imp40baseline",
      lines: { create: [{ description: "Imported history", quantityHundredths: 100, unitAmountCents: 400000 }] },
      payments: { create: [{ workspaceId: workspace.id, amountCents: 400000, method: "MANUAL", status: "SUCCEEDED", paidAt: addDays(launchedAt, -40) }] },
    },
  });
  await prisma.invoice.create({
    data: {
      workspaceId: workspace.id,
      clientId: harbor.id,
      number: "INV-2060",
      status: "PAID",
      issueDate: addDays(launchedAt, 35),
      dueDate: addDays(launchedAt, 49),
      paidAt: addDays(launchedAt, 53),
      publicToken: "inv2060pace",
      lines: { create: [{ description: "Days 31 to 60", quantityHundredths: 100, unitAmountCents: 210000 }] },
      payments: { create: [{ workspaceId: workspace.id, amountCents: 210000, method: "ACH", status: "SUCCEEDED", paidAt: addDays(launchedAt, 53) }] },
    },
  });
  const morgan = await user("morgan@northfield.example", "Morgan Hale", "Demo-paid1");
  await prisma.membership.create({ data: { userId: morgan.id, workspaceId: workspace.id, role: "ACCOUNTANT" } });

  console.log("Seeded Northfield Contracting, Pine Roofing, and Harbor Roll-Off.");
  console.log("Owner cole@northfield.example / Demo-paid1");
  console.log("Member alex@northfield.example / Demo-paid1");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
