import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { appAccess } from "@/lib/features";
import { planCatalog } from "@/lib/plans";
import { moneyWhole } from "@/lib/format";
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
  const plan = planCatalog();
  let banner: string | null = null;
  if (snap?.status === "PAST_DUE") {
    banner = "The last PaidUp payment failed. Update the card in the billing portal.";
  } else if (snap && !appAccess(snap)) {
    banner = `Launch isn't paid yet. Monthly is ${moneyWhole(plan.monthlyCents)} plus the ${moneyWhole(plan.setupFeeCents)} launch, or pay annually and the launch fee is waived.`;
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
