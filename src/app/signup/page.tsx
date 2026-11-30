import { AuthFrame } from "@/components/auth-frame";
import { SignupForm } from "@/components/auth-forms";
import { googleAuthEnabled } from "@/lib/auth";

export const metadata = { title: "Start trial" };

export default function SignupPage() {
  return (
    <AuthFrame title="Start the 7-day trial" lede="Your workspace opens as soon as the account exists. Verify the email before you sign in.">
      <SignupForm google={googleAuthEnabled} />
    </AuthFrame>
  );
}
