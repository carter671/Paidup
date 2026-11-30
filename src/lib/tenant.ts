import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { acceptInvite, createTrialWorkspace } from "@/lib/workspace";

const membershipInclude = {
  workspace: { include: { billing: true } },
} as const;

export async function requireWorkspace() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const jar = await cookies();
  const preferred = jar.get("paidup_workspace")?.value;
  let membership = preferred
    ? await prisma.membership.findUnique({
        where: { userId_workspaceId: { userId: session.user.id, workspaceId: preferred } },
        include: membershipInclude,
      })
    : null;
  if (!membership) {
    membership = await prisma.membership.findFirst({
      where: { userId: session.user.id },
      include: membershipInclude,
      orderBy: { createdAt: "asc" },
    });
  }
  if (!membership) {
    const inviteToken = jar.get("paidup_invite")?.value;
    if (inviteToken) {
      const accepted = await acceptInvite(inviteToken, session.user);
      if (accepted) {
        jar.delete("paidup_invite");
        membership = await prisma.membership.findUnique({
          where: { userId_workspaceId: { userId: session.user.id, workspaceId: accepted.workspaceId } },
          include: membershipInclude,
        });
      }
    }
  }
  if (!membership) {
    const created = await createTrialWorkspace(session.user);
    membership = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: session.user.id, workspaceId: created.id } },
      include: membershipInclude,
    });
  }
  if (!membership) redirect("/login");
  return {
    session,
    membership,
    workspace: membership.workspace,
    billing: membership.workspace.billing,
    role: membership.role,
  };
}

export function assertRole(role: Role, allowed: Role[]) {
  if (!allowed.includes(role)) {
    throw new Error("You don't have permission to do that.");
  }
}
