import { AuthFrame } from "@/components/auth-frame";
import { SignupForm } from "@/components/auth-forms";
import { googleAuthEnabled } from "@/lib/auth";

export const metadata = { title: "Start launch" };

export default function SignupPage() {
  return (
    <AuthFrame title="Start the launch" lede="Create the workspace, confirm your email, then choose monthly or annual.">
      <SignupForm google={googleAuthEnabled} />
    </AuthFrame>
  );
}
