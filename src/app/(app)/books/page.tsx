import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { hasAddon } from "@/lib/features";
import { money, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { confirmCategory } from "@/server/actions";
import { ImportPanel } from "@/components/import-panel";
import { complete } from "@/lib/llm";

export const metadata = { title: "Books" };

export default async function BooksPage() {
  const { workspace, billing } = await requireWorkspace();
  const snap = billing ? { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty } : null;
  const [txns, accounts] = await Promise.all([
    prisma.bankTransaction.findMany({ where: { workspaceId: workspace.id }, include: { ledgerAccount: true }, orderBy: { postedOn: "desc" }, take: 40 }),
    prisma.ledgerAccount.findMany({ where: { workspaceId: workspace.id }, orderBy: { code: "asc" } }),
  ]);
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  const monthTxns = txns.filter((txn) => txn.postedOn >= monthStart && txn.status === "CONFIRMED");
  const income = monthTxns.filter((txn) => txn.amountCents > 0).reduce((sum, txn) => sum + txn.amountCents, 0);
  const expense = monthTxns.filter((txn) => txn.amountCents < 0).reduce((sum, txn) => sum + txn.amountCents, 0);
  let review: string | null = null;
  if (hasAddon(snap, "bookkeeping_review")) {
    const fallback = `Income ${money(income)}. Expenses ${money(Math.abs(expense))}. Net ${money(income + expense)}. ${txns.filter((txn) => txn.status === "UNREVIEWED").length} lines still need a look.`;
    const copy = await complete({
      workspaceId: workspace.id,
      task: "review",
      system: "Write three plain sentences reviewing a contractor's month. No hype.",
      prompt: fallback,
      fallback,
    });
    review = copy.text;
  }
  return (
    <div>
      <PageHeader title="Books" lede="Cash in and cash out for this month, plus anything the categorizer isn't sure about." />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {[["Income", income], ["Expenses", Math.abs(expense)], ["Net", income + expense]].map(([label, value]) => (
          <div key={String(label)} className="rounded-[10px] border border-cream-200 bg-white p-4">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="num mt-1 text-[28px] font-semibold">{money(Number(value))}</p>
          </div>
        ))}
      </div>
      {review ? <div className="mb-6 rounded-[10px] border border-cream-200 bg-white p-5"><p className="text-[12px] uppercase tracking-[0.06em] text-mute">Monthly review</p><p className="mt-2 whitespace-pre-wrap">{review}</p></div> : null}
      <ImportPanel />
      <h2 className="mt-8 text-[18px] font-semibold">Review queue</h2>
      <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white">
        {txns.map((txn) => (
          <li key={txn.id} className="grid items-center gap-3 px-4 py-3 md:grid-cols-[120px_1fr_120px_180px]">
            <span className="num text-[13px] text-mute">{formatDate(txn.postedOn)}</span>
            <span>{txn.description}</span>
            <span className="num text-right">{money(txn.amountCents)}</span>
            <form action={async (formData) => { "use server"; await confirmCategory(txn.id, String(formData.get("code"))); }} className="flex gap-2">
              <select name="code" defaultValue={txn.ledgerAccount?.code || ""} className="select-chevron h-9 flex-1 appearance-none rounded-[10px] border border-cream-300 bg-white pr-9 pl-2 text-[13px]">
                {accounts.map((account) => <option key={account.id} value={account.code}>{account.code} {account.name}</option>)}
              </select>
              <button className="text-[13px] underline" type="submit">Confirm</button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
