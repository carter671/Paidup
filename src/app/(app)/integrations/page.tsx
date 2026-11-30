import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { hasAddon } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { MergeConnect, PlaidConnect } from "@/components/integrations-client";
import { disconnectAccounting, plaidDisconnect, revokeKey, saveWebhook, startQbo, syncAccounting } from "@/server/actions";
import { KeyButton } from "@/components/key-button";
import { mergeConfigured, plaidConfigured, qboConfigured } from "@/lib/integrations";

export const metadata = { title: "Integrations" };

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  const { workspace, billing, role } = await requireWorkspace();
  const params = await searchParams;
  const snap = billing ? { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty } : null;
  const [connections, logs, keys, hooks] = await Promise.all([
    prisma.integrationConnection.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" } }),
    prisma.syncLog.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.apiKey.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" } }),
    prisma.outboundWebhook.findMany({ where: { workspaceId: workspace.id }, include: { deliveries: { take: 3, orderBy: { createdAt: "desc" } } } }),
  ]);
  const accountingOn = hasAddon(snap, "qbo_sync");
  return (
    <div>
      <PageHeader title="Integrations" lede="Bank, books, files, and the tools that want to call PaidUp." />
      {params.error ? <p className="mb-4 text-[14px] text-overdue">The connection didn't finish. Check the sandbox keys and try again.</p> : null}
      {params.connected ? <p className="mb-4 text-[14px] text-green-800">Connected.</p> : null}
      <section className="grid gap-4 lg:grid-cols-3">
        <article className="rounded-[10px] border border-cream-200 bg-white p-5">
          <h2 className="text-[18px] font-semibold">Plaid</h2>
          <p className="mt-2 text-[14px] text-secondary">Sandbox by default. Link a bank, sync transactions, and read balances. Reconnect when the item needs a login.</p>
          <p className="mt-2 text-[13px] text-mute">{plaidConfigured() ? `Env: ${process.env.PLAID_ENV || "sandbox"}` : "Set PLAID_CLIENT_ID and PLAID_SECRET."}</p>
          <div className="mt-4"><PlaidConnect label="Connect a bank" /></div>
        </article>
        <article className="rounded-[10px] border border-cream-200 bg-white p-5">
          <h2 className="text-[18px] font-semibold">Accounting</h2>
          <p className="mt-2 text-[14px] text-secondary">One Merge connection covers QuickBooks Online, Xero, FreshBooks, Sage, Zoho Books, Wave, and the rest of Merge's accounting list. Direct QuickBooks Online is separate.</p>
          <p className="mt-2 text-[13px] text-mute">{accountingOn ? "Included on this workspace." : "Add the accounting sync add-on after the trial."}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {mergeConfigured() ? <MergeConnect /> : <p className="text-[13px] text-mute">Set MERGE_API_KEY.</p>}
            {qboConfigured() && role === "OWNER" ? (
              <form action={async () => { "use server"; await startQbo(); }}><button className="h-11 rounded-[10px] border border-cream-300 px-4" type="submit">QuickBooks Online</button></form>
            ) : <p className="text-[13px] text-mute">Set QBO_CLIENT_ID and QBO_CLIENT_SECRET for the direct adapter.</p>}
          </div>
        </article>
        <article className="rounded-[10px] border border-cream-200 bg-white p-5">
          <h2 className="text-[18px] font-semibold">Files and API</h2>
          <p className="mt-2 text-[14px] text-secondary">CSV and Excel mapping lives on Books. API keys and outbound webhooks are below. Keys are test-only (`pu_test_`).</p>
        </article>
      </section>

      <h2 className="mt-10 text-[18px] font-semibold">Connections</h2>
      <ul className="mt-3 divide-y divide-cream-200 border-y border-cream-200 bg-white">
        {connections.map((connection) => (
          <li key={connection.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[14px]">
            <div>
              <p className="font-medium">{connection.label || connection.provider} · {connection.provider}</p>
              <p className="text-[13px] text-mute">{connection.status.toLowerCase().replaceAll("_", " ")}{connection.lastSyncAt ? ` · synced ${formatDate(connection.lastSyncAt)}` : ""}{connection.lastError ? ` · ${connection.lastError}` : ""}</p>
            </div>
            <div className="flex gap-3">
              <form action={async () => { "use server"; await syncAccounting(connection.id); }}><button className="underline" type="submit">Sync</button></form>
              {connection.provider === "plaid" && connection.status === "NEEDS_RECONNECT" ? <PlaidConnect label="Reconnect" /> : null}
              <form action={async () => { "use server"; if (connection.provider === "plaid") await plaidDisconnect(connection.id); else await disconnectAccounting(connection.id); }}>
                <button className="underline" type="submit">Disconnect</button>
              </form>
            </div>
          </li>
        ))}
        {connections.length === 0 ? <li className="px-4 py-4 text-[14px] text-mute">Nothing connected yet.</li> : null}
      </ul>

      <h2 className="mt-10 text-[18px] font-semibold">Sync log</h2>
      <ul className="mt-3 space-y-2 text-[14px]">
        {logs.map((log) => (
          <li key={log.id} className="flex justify-between gap-4 border-b border-cream-200 py-2">
            <span>{log.provider} · {log.action} · {log.message}</span>
            <span className="text-mute">{log.status}</span>
          </li>
        ))}
      </ul>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section className="rounded-[10px] border border-cream-200 bg-white p-5">
          <h2 className="text-[18px] font-semibold">API keys</h2>
          <p className="mt-2 text-[14px] text-secondary">Authorization: Bearer pu_test_… · GET/POST /api/v1?resource=clients|invoices|payments</p>
          <KeyButton />
          <ul className="mt-4 space-y-2 text-[14px]">
            {keys.map((key) => (
              <li key={key.id} className="flex items-center justify-between">
                <span className="mono">{key.prefix}… · {key.name}{key.revokedAt ? " · revoked" : ""}</span>
                {!key.revokedAt ? <form action={async () => { "use server"; await revokeKey(key.id); }}><button className="underline" type="submit">Revoke</button></form> : null}
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-[10px] border border-cream-200 bg-white p-5">
          <h2 className="text-[18px] font-semibold">Outbound webhooks</h2>
          <p className="mt-2 text-[14px] text-secondary">Signed with X-PaidUp-Signature: sha256=… over the raw body.</p>
          <WebhookForm />
          <ul className="mt-4 space-y-3 text-[14px]">
            {hooks.map((hook) => (
              <li key={hook.id}>
                <p className="break-all">{hook.url}</p>
                <p className="text-[13px] text-mute">{hook.events.join(", ")} · last {hook.deliveries[0]?.status || "none"}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function WebhookForm() {
  return (
    <form className="mt-4 space-y-2" action={async (formData) => {
      "use server";
      const events = formData.getAll("event").map(String);
      await saveWebhook(String(formData.get("url") || ""), events.length ? events : ["invoice.paid"]);
    }}>
      <input name="url" type="url" required placeholder="https://example.com/hooks/paidup" className="h-11 w-full rounded-[6px] border border-cream-300 px-3" />
      <label className="mr-3 text-[13px]"><input type="checkbox" name="event" value="invoice.paid" defaultChecked /> invoice.paid</label>
      <label className="mr-3 text-[13px]"><input type="checkbox" name="event" value="invoice.sent" /> invoice.sent</label>
      <label className="text-[13px]"><input type="checkbox" name="event" value="payment.received" /> payment.received</label>
      <button className="mt-2 block h-11 rounded-[10px] border border-cream-300 px-4" type="submit">Add endpoint</button>
    </form>
  );
}
