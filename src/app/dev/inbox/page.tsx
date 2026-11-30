import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const messages = await prisma.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 40 });
  return (
    <main className="mx-auto max-w-[800px] px-6 py-12">
      <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Development only</p>
      <h1 className="mt-2 text-[32px] font-bold">Email log</h1>
      <p className="mt-2 text-secondary">Messages Resend would have sent. Links inside are live.</p>
      <div className="mt-8 space-y-4">
        {messages.map((message) => (
          <article key={message.id} className="border border-cream-200 bg-white p-4">
            <p className="text-[13px] text-mute">{message.to} · {message.status}</p>
            <h2 className="mt-1 font-semibold">{message.subject}</h2>
            <pre className="mt-3 whitespace-pre-wrap text-[14px] leading-6">{message.body}</pre>
          </article>
        ))}
        {messages.length === 0 ? <p>No messages yet.</p> : null}
      </div>
      <Link href="/login" className="mt-8 inline-block text-[14px] underline-offset-4 hover:underline">Back to sign in</Link>
    </main>
  );
}
