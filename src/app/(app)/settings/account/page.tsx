import { requireWorkspace } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { AccountForm } from "@/components/auth-forms";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const { session } = await requireWorkspace();
  return (
    <div>
      <PageHeader title="Account" lede="Your name, email, and password. Signing out ends this session." />
      <AccountForm name={session.user.name} email={session.user.email} />
    </div>
  );
}
