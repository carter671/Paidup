import { cookies } from "next/headers";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { AuthFrame } from "@/components/auth-frame";
import { acceptInviteAction } from "@/server/actions";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await prisma.invite.findUnique({ where: { token }, include: { workspace: true } });
  if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
    return <AuthFrame title="Invite expired" lede="Ask the owner to send a new one."><Link href="/login">Sign in</Link></AuthFrame>;
  }
  const jar = await cookies();
  jar.set("paidup_invite", token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 14 });
  const session = await auth.api.getSession({ headers: await headers() });
  return (
    <AuthFrame title={`Join ${invite.workspace.name}`} lede={`You're invited as ${invite.role.toLowerCase()} at ${invite.email}.`}>
      {session ? (
        <form action={async () => { "use server"; await acceptInviteAction(token); }}>
          <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">Accept invite</button>
        </form>
      ) : (
        <div className="space-y-3">
          <Link href={`/signup`} className="inline-flex h-11 items-center rounded-[10px] bg-green-600 px-5 text-white">Create an account</Link>
          <Link href="/login" className="ml-3 text-[14px] underline-offset-4 hover:underline">I already have one</Link>
        </div>
      )}
    </AuthFrame>
  );
}
