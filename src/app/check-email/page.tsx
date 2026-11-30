import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";

export const metadata = { title: "Check your email" };

export default function CheckEmailPage() {
  return (
    <AuthFrame title="Confirm your email" lede="We sent a verification link. The trial is already running. You can sign in after you confirm.">
      <div className="space-y-4 text-[15px]">
        <p>Open the message and confirm the address. Then you can sign in.</p>
        {process.env.DEMO_MODE === "true" ? <Link href="/dev/inbox" className="inline-flex h-11 items-center rounded-[10px] border border-cream-300 bg-white px-5">Open the mailbox</Link> : null}
      </div>
    </AuthFrame>
  );
}
