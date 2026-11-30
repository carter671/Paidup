import { requireWorkspace } from "@/lib/tenant";
import { chooseBooksMode, importBooks } from "@/server/books-actions";

export const metadata = { title: "Books setup" };

export default async function BooksSetupPage() {
  const { workspace } = await requireWorkspace();
  return (
    <div>
      <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Setup</p>
      <h1 className="mt-2 text-[32px] leading-[38px] font-bold">How should the books work?</h1>
      <p className="mt-3 max-w-[640px] text-secondary">PaidUp can be the ledger, or it can sit next to QuickBooks and keep payments in sync. You can import customers, items, open invoices, and balances either way.</p>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <form action={async () => { "use server"; await chooseBooksMode("standalone"); }} className="rounded-[10px] border border-cream-200 bg-white p-5">
          <h2 className="text-[18px] font-semibold">PaidUp keeps the books</h2>
          <p className="mt-2 text-[14px] text-secondary">Double-entry, bank rec, and the month-end close live here.</p>
          <button className="mt-4 h-11 rounded-[10px] bg-green-600 px-4 text-white" type="submit">Use PaidUp</button>
        </form>
        <form action={async () => { "use server"; await chooseBooksMode("alongside"); }} className="rounded-[10px] border border-cream-200 bg-white p-5">
          <h2 className="text-[18px] font-semibold">Alongside QuickBooks</h2>
          <p className="mt-2 text-[14px] text-secondary">Invoices and payments sync both ways once QuickBooks is connected. Your accountant can stay in QuickBooks.</p>
          <button className="mt-4 h-11 rounded-[10px] border border-cream-300 px-4" type="submit">Work alongside QuickBooks</button>
        </form>
      </div>
      <div className="mt-8 rounded-[10px] border border-cream-200 bg-white p-5">
        <h2 className="text-[18px] font-semibold">One-click import</h2>
        <p className="mt-2 max-w-[640px] text-[14px] text-secondary">
          {workspace.demo ? "This demo has no live QuickBooks login, so the import uses a labeled sample file: customers, items, open invoices, the chart, and opening balances." : "Connect QuickBooks under Integrations, then import. Without a connection, nothing is copied."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <form action={async () => { "use server"; await importBooks("quickbooks"); }}><button className="h-11 rounded-[10px] bg-green-600 px-4 text-white" type="submit">Import from QuickBooks</button></form>
          <form action={async () => { "use server"; await importBooks("xero"); }}><button className="h-11 rounded-[10px] border border-cream-300 px-4" type="submit">Import from Xero</button></form>
        </div>
      </div>
    </div>
  );
}
