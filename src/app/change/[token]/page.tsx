import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { Logo } from "@/components/logo";
import { approveChange } from "@/server/field-actions";

export const dynamic = "force-dynamic";

export default async function ChangePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ approved?: string }> }) {
  const { token } = await params;
  const query = await searchParams;
  const order = await prisma.changeOrder.findUnique({
    where: { publicToken: token },
    include: { job: { include: { client: true } }, workspace: true },
  });
  if (!order) notFound();
  const approved = order.status === "APPROVED" || query.approved;
  return (
    <main className="min-h-screen bg-cream-50">
      <div className="mx-auto max-w-[640px] px-6 py-12">
        <Logo height={32} />
        <p className="mt-8 text-[14px] text-secondary">{order.workspace.name}</p>
        <h1 className="mt-1 text-[32px] font-bold">{order.number}</h1>
        <p className="mt-2 text-[18px]">{order.title}</p>
        <p className="mt-4 text-secondary">{order.description}</p>
        <p className="num mt-6 text-[40px] font-semibold">{money(order.amountCents)}</p>
        <p className="text-[14px] text-mute">Job {order.job.number} · {order.job.client.name}</p>
        {approved ? <p className="mt-6">Approved{order.signedName ? ` by ${order.signedName}` : ""}. This amount is on the schedule of values.</p> : (
          <form action={async (formData) => { "use server"; await approveChange(token, formData); }} className="mt-6 space-y-3">
            <label className="block text-[14px]">Type your name to approve
              <input name="name" required className="mt-2 h-11 w-full rounded-[10px] border border-cream-300 px-3" />
            </label>
            <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">Approve change order</button>
          </form>
        )}
      </div>
    </main>
  );
}
