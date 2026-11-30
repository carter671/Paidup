import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { money, formatDate } from "@/lib/format";
import { PageHeader, StatusPill } from "@/components/ui";
import { approveCollection, promiseToPay, queueCollections } from "@/server/books-actions";

export const metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const { workspace } = await requireWorkspace();
  const [drafts, sent, clients] = await Promise.all([
    prisma.collectionTouch.findMany({ where: { workspaceId: workspace.id, status: "DRAFT" }, include: { invoice: { include: { client: true } } }, orderBy: { createdAt: "desc" } }),
    prisma.collectionTouch.findMany({ where: { workspaceId: workspace.id, status: "SENT" }, include: { invoice: { include: { client: true } } }, orderBy: { sentAt: "desc" }, take: 12 }),
    prisma.client.findMany({ where: { workspaceId: workspace.id, archived: false }, orderBy: { name: "asc" } }),
  ]);
  const armed = clients.filter((client) => client.collectionsArmed).length;
  return (
    <div>
      <PageHeader
        title="Collections"
        lede={armed === 0 ? "The first note for each customer waits for you. After you approve it, the rest goes out on its own." : `${armed} ${armed === 1 ? "customer is" : "customers are"} on autopilot. New customers still wait for a first approval.`}
        action={<form action={async () => { "use server"; await queueCollections(); }}><button className="h-11 rounded-[10px] border border-cream-300 bg-white px-4 text-[14px]" type="submit">Build the queue</button></form>}
      />
      <h2 className="text-[18px] font-semibold">Waiting for approval</h2>
      <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white">
        {drafts.map((touch) => (
          <li key={touch.id} className="px-4 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-medium">{touch.invoice.client.name} · {touch.invoice.number} · day {touch.day} {touch.channel}</p>
              <form action={async () => { "use server"; await approveCollection(touch.id); }}><button className="h-10 rounded-[10px] bg-green-600 px-4 text-[14px] text-white" type="submit">Approve and send</button></form>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[14px] text-secondary">{touch.body}</p>
          </li>
        ))}
        {drafts.length === 0 ? <li className="px-4 py-3 text-[14px] text-mute">Nothing is waiting.</li> : null}
      </ul>
      <h2 className="mt-8 text-[18px] font-semibold">Promise to pay</h2>
      <ul className="mt-3 space-y-3">
        {clients.filter((client) => client.promiseOn || client.collectionsArmed).map((client) => (
          <li key={client.id} className="rounded-[10px] border border-cream-200 bg-white p-4">
            <p className="font-medium">{client.name} {client.collectionsArmed ? <StatusPill status="SENT" /> : null}</p>
            <p className="mt-1 text-[14px] text-secondary">{client.promiseOn ? `Promised ${money(client.promiseCents || 0)} on ${formatDate(client.promiseOn)}. The sequence pauses until then.` : "No promise on file."}</p>
            <form action={async (formData) => { "use server"; await promiseToPay(client.id, formData); }} className="mt-3 flex flex-wrap gap-2">
              <input name="date" type="date" className="h-11 rounded-[10px] border border-cream-300 px-3" />
              <input name="amount" placeholder="Amount" className="num h-11 w-32 rounded-[10px] border border-cream-300 px-3" />
              <button className="h-11 rounded-[10px] border border-cream-300 px-4" type="submit">Save promise</button>
            </form>
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-[18px] font-semibold">Already sent</h2>
      <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white text-[14px]">
        {sent.map((touch) => (
          <li key={touch.id} className="flex justify-between px-4 py-3"><span>{touch.invoice.client.name} · {touch.channel} · day {touch.day}</span><span className="text-mute">{touch.sentAt ? formatDate(touch.sentAt) : ""}</span></li>
        ))}
        {sent.length === 0 ? <li className="px-4 py-3 text-mute">None yet.</li> : null}
      </ul>
    </div>
  );
}
