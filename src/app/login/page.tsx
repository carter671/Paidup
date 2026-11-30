import { AuthFrame } from "@/components/auth-frame";
import { LoginForm } from "@/components/auth-forms";
import { googleAuthEnabled } from "@/lib/auth";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const params = await searchParams;
  return (
    <AuthFrame title="Sign in" lede="Pick up the invoices, the chase, and the books.">
      <LoginForm next={params.next || "/dashboard"} google={googleAuthEnabled} />
    </AuthFrame>
  );
}
