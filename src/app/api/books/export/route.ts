import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";

export async function GET() {
  const { workspace, role } = await requireWorkspace();
  if (role === "MEMBER") return new Response("Accountants, owners, and admins can export.", { status: 403 });
  const lines = await prisma.journalLine.findMany({
    where: { entry: { workspaceId: workspace.id } },
    include: { entry: true, account: true },
    orderBy: { entry: { entryDate: "asc" } },
  });
  const header = "date,number,memo,account,debit,credit";
  const rows = lines.map((line) => [line.entry.entryDate.toISOString().slice(0, 10), line.entry.number, line.entry.memo.replaceAll(",", " "), line.account.code, line.debitCents / 100, line.creditCents / 100].join(","));
  return new Response([header, ...rows].join("\n"), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${workspace.slug}-journal.csv"` },
  });
}
