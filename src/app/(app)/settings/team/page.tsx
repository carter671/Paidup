import { prisma } from "@/lib/db";
import { requireWorkspace } from "@/lib/tenant";
import { seatLimit } from "@/lib/features";
import { PageHeader } from "@/components/ui";
import { inviteTeammate } from "@/server/actions";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const { workspace, billing } = await requireWorkspace();
  const snap = billing ? { status: billing.status, trialEndsAt: billing.trialEndsAt, addons: billing.addons, seatQty: billing.seatQty } : null;
  const [members, invites] = await Promise.all([
    prisma.membership.findMany({ where: { workspaceId: workspace.id }, include: { user: true } }),
    prisma.invite.findMany({ where: { workspaceId: workspace.id, acceptedAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <div>
      <PageHeader title="Team" lede={`${members.filter((member) => member.role !== "ACCOUNTANT").length} of ${seatLimit(snap)} seats used. Accountant seats are free.`} />
      <form action={async (formData) => {
        "use server";
        const picked = String(formData.get("role") || "MEMBER");
        const roleName = picked === "ADMIN" || picked === "ACCOUNTANT" ? picked : "MEMBER";
        await inviteTeammate(String(formData.get("email") || ""), roleName);
      }} className="mb-6 flex flex-wrap gap-2">
        <input name="email" type="email" required placeholder="Email" className="h-11 rounded-[6px] border border-cream-300 px-3" />
        <select name="role" className="select-chevron h-11 appearance-none rounded-[10px] border border-cream-300 bg-white pr-10 pl-3"><option value="MEMBER">Member</option><option value="ADMIN">Admin</option><option value="ACCOUNTANT">Accountant, free</option></select>
        <button className="h-11 rounded-[10px] bg-green-600 px-4 text-white" type="submit">Send invite</button>
      </form>
      <ul className="divide-y divide-cream-200 border-y border-cream-200 bg-white">
        {members.map((member) => (
          <li key={member.id} className="flex justify-between px-4 py-3 text-[14px]"><span>{member.user.name} · {member.user.email}</span><span>{member.role.toLowerCase()}</span></li>
        ))}
        {invites.map((invite) => (
          <li key={invite.id} className="flex justify-between px-4 py-3 text-[14px] text-secondary"><span>{invite.email}</span><span>invited · {invite.role.toLowerCase()}</span></li>
        ))}
      </ul>
    </div>
  );
}
