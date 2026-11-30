import { prisma } from "@/lib/db";
import { rentalCharge } from "@/lib/construction";
import { randomToken } from "@/lib/ids";

/** Close a rental that has a pickup date and write one invoice for the flat rate, extra days, and scale-ticket overage. */
export async function invoiceClosedRental(rentalId: string): Promise<string | null> {
  const rental = await prisma.rental.findUnique({ where: { id: rentalId }, include: { workspace: true } });
  if (!rental || rental.invoiceId || !rental.pickupOn) return null;
  const charge = rentalCharge({
    flatCents: rental.flatCents,
    includedDays: rental.includedDays,
    includedTonsHundredths: rental.includedTonsHundredths,
    extraDayCents: rental.extraDayCents,
    overagePerTonCents: rental.overagePerTonCents,
    deliveryCents: rental.deliveryCents,
    otherFeesCents: 0,
    dropOn: rental.dropOn,
    pickupOn: rental.pickupOn,
    tonsHundredths: rental.tonsHundredths,
  });
  const lines: { description: string; unitAmountCents: number; quantityHundredths: number }[] = [];
  if (rental.flatCents > 0) {
    lines.push({
      description: `${rental.containerYards}-yard container, ${rental.includedDays} days and ${(rental.includedTonsHundredths / 100).toFixed(1)} tons included`,
      quantityHundredths: 100,
      unitAmountCents: rental.flatCents,
    });
  }
  if (charge.extraDays > 0) {
    lines.push({
      description: `Extra days past the included rental (${charge.extraDays})`,
      quantityHundredths: charge.extraDays * 100,
      unitAmountCents: rental.extraDayCents,
    });
  }
  if (charge.overageCents > 0) {
    lines.push({
      description: `Weight over the included tons (${charge.overageTons.toFixed(2)} tons)`,
      quantityHundredths: Math.round(charge.overageTons * 100),
      unitAmountCents: rental.overagePerTonCents,
    });
  }
  if (rental.deliveryCents > 0) {
    lines.push({ description: "Delivery", quantityHundredths: 100, unitAmountCents: rental.deliveryCents });
  }
  if (lines.length === 0) return null;
  const bumped = await prisma.workspace.update({
    where: { id: rental.workspaceId },
    data: { nextInvoiceNumber: { increment: 1 } },
  });
  const due = new Date(rental.pickupOn);
  due.setUTCDate(due.getUTCDate() + rental.workspace.paymentTermsDays);
  const invoice = await prisma.invoice.create({
    data: {
      workspaceId: rental.workspaceId,
      clientId: rental.clientId,
      jobId: rental.jobId,
      number: `INV-${bumped.nextInvoiceNumber}`,
      status: "SENT",
      kind: "rental",
      issueDate: rental.pickupOn,
      dueDate: due,
      publicToken: randomToken(12),
      sentAt: new Date(),
      notes: rental.notes || "Flat rate plus extra days and tons over the included weight.",
      lines: { create: lines.map((line, sort) => ({ ...line, sort })) },
    },
  });
  await prisma.rental.update({ where: { id: rental.id }, data: { invoiceId: invoice.id } });
  return invoice.id;
}

export async function billClosedRentals(): Promise<number> {
  const open = await prisma.rental.findMany({ where: { invoiceId: null, pickupOn: { not: null } } });
  let billed = 0;
  for (const rental of open) {
    const id = await invoiceClosedRental(rental.id);
    if (id) billed += 1;
  }
  return billed;
}
