import { AuthFrame } from "@/components/auth-frame";
import { ForgotForm } from "@/components/auth-forms";

export const metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <AuthFrame title="Reset password" lede="We'll email a link. It expires in an hour.">
      <ForgotForm />
    </AuthFrame>
  );
}
