import { prisma } from "@/lib/db";
import { assertBalanced, periodIsLocked, type JournalDraftLine } from "@/lib/ledger";

export async function postJournal(
  workspaceId: string,
  input: { entryDate: Date; memo: string; source: string; sourceId?: string | null; lines: JournalDraftLine[] },
) {
  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
  if (!workspace) throw new Error("Workspace missing.");
  if (periodIsLocked(input.entryDate, workspace.booksLockedThrough)) {
    throw new Error("That date is in a locked period.");
  }
  assertBalanced(input.lines);
  const codes = [...new Set(input.lines.map((line) => line.accountCode))];
  const accounts = await prisma.ledgerAccount.findMany({ where: { workspaceId, code: { in: codes } } });
  const byCode = new Map(accounts.map((account) => [account.code, account]));
  for (const code of codes) {
    if (!byCode.has(code)) throw new Error(`Account ${code} is not on the chart.`);
  }
  const bumped = await prisma.workspace.update({
    where: { id: workspaceId },
    data: { nextJournalNumber: { increment: 1 } },
  });
  return prisma.journalEntry.create({
    data: {
      workspaceId,
      number: `JE-${bumped.nextJournalNumber}`,
      entryDate: input.entryDate,
      memo: input.memo,
      source: input.source,
      sourceId: input.sourceId || null,
      lines: {
        create: input.lines.map((line) => ({
          accountId: byCode.get(line.accountCode)!.id,
          debitCents: line.debitCents,
          creditCents: line.creditCents,
          jobId: line.jobId || null,
        })),
      },
    },
    include: { lines: true },
  });
}
