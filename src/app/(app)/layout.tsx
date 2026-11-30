import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { appAccess, trialIsOpen } from "@/lib/features";
import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { switchWorkspace } from "@/server/actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, workspace, billing, role } = await requireWorkspace();
  const path = (await headers()).get("x-pathname") || "";
  if (!workspace.onboarded && !path.startsWith("/onboarding")) redirect("/onboarding");
  const snap = billing
    ? { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty }
    : null;
  let banner: string | null = null;
  if (snap && trialIsOpen(snap) && snap.trialEndsAt) {
    const days = Math.max(0, Math.ceil((snap.trialEndsAt.getTime() - Date.now()) / 86400000));
    banner = `Trial: ${days} day${days === 1 ? "" : "s"} left. The setup fee is added to the first invoice, not charged today.`;
  } else if (snap && !appAccess(snap)) {
    banner = "The trial has ended. Upgrade to keep sending invoices.";
  } else if (snap?.status === "PAST_DUE") {
    banner = "The last PaidUp payment failed. Update the card in the billing portal.";
  }
  const memberships = await prisma.membership.findMany({
    where: { userId: session.user.id },
    include: { workspace: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
  return (
    <AppShell
      workspace={workspace.name}
      role={role}
      demo={workspace.demo}
      banner={banner}
      currentId={workspace.id}
      workspaces={memberships.map((item) => item.workspace)}
      switchTo={switchWorkspace}
    >
      {children}
    </AppShell>
  );
}
