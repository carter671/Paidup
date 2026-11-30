import { AuthFrame } from "@/components/auth-frame";
import { SignupForm } from "@/components/auth-forms";
import { googleAuthEnabled } from "@/lib/auth";

export const metadata = { title: "Start trial" };

export default function SignupPage() {
  return (
    <AuthFrame title="Start the 7-day trial" lede="Your workspace opens when the account is created. Confirm your email, then sign in.">
      <SignupForm google={googleAuthEnabled} />
    </AuthFrame>
  );
}
