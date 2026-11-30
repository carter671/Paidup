"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button, Field, Input } from "@/components/ui";

export function LoginForm({ next, google, demoMode = false }: { next: string; google: boolean; demoMode?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    const result = await authClient.signIn.email({
      email: String(formData.get("email") || ""),
      password: String(formData.get("password") || ""),
      callbackURL: next || "/dashboard",
    });
    setPending(false);
    if (result.error) {
      setError(result.error.message || "Could not sign in.");
      return;
    }
    router.push(next || "/dashboard");
    router.refresh();
  }

  async function magic(formData: FormData) {
    setPending(true);
    setError(null);
    const result = await authClient.signIn.magicLink({
      email: String(formData.get("email") || ""),
      callbackURL: next || "/dashboard",
    });
    setPending(false);
    if (result.error) setError(result.error.message || "Could not send the link.");
    else setNotice("Check your email for a sign-in link.");
  }

  return (
    <div className="space-y-8">
      <form action={onSubmit} className="space-y-4">
        <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password"><Input name="password" type="password" autoComplete="current-password" required /></Field>
        {error ? <p className="text-[14px] text-overdue">{error}</p> : null}
        {notice ? <p className="text-[14px] text-secondary">{notice}</p> : null}
        <Button type="submit" disabled={pending} className="w-full">{pending ? "Signing in…" : "Sign in"}</Button>
      </form>
      <div className="flex items-center justify-between text-[14px]">
        <Link href="/forgot-password" className="underline-offset-4 hover:underline">Forgot password</Link>
        <button type="button" className="underline-offset-4 hover:underline" onClick={() => {
          const form = document.querySelector("form");
          if (form) magic(new FormData(form));
        }}>Email me a link</button>
      </div>
      <GoogleButton google={google} next={next} />
      <p className="text-[14px] text-secondary">
        New here? <Link href="/signup" className="font-medium text-ink underline-offset-4 hover:underline">Start launch</Link>
      </p>
      {demoMode ? (
        <p className="border border-cream-200 bg-cream-50 px-3 py-3 text-[13px] text-secondary">
          Demo workspace, fictional: cole@northfield.example / Demo-paid1
        </p>
      ) : null}
    </div>
  );
}

export function SignupForm({ google }: { google: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    const password = String(formData.get("password") || "");
    if (password.length < 8) {
      setPending(false);
      setError("Use at least 8 characters.");
      return;
    }
    const result = await authClient.signUp.email({
      name: String(formData.get("name") || ""),
      email: String(formData.get("email") || ""),
      password,
      callbackURL: "/dashboard",
    });
    setPending(false);
    if (result.error) {
      setError(result.error.message || "Could not create the account.");
      return;
    }
    router.push("/check-email");
  }

  return (
    <div className="space-y-8">
      <form action={onSubmit} className="space-y-4">
        <Field label="Your name"><Input name="name" autoComplete="name" required /></Field>
        <Field label="Work email"><Input name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password"><Input name="password" type="password" autoComplete="new-password" required minLength={8} /></Field>
        {error ? <p className="text-[14px] text-overdue">{error}</p> : null}
        <Button type="submit" disabled={pending} className="w-full">{pending ? "Creating…" : "Create account"}</Button>
      </form>
      <p className="text-[13px] text-secondary">After you confirm the email, checkout is the monthly plan plus the launch fee, or the annual price with the launch fee waived.</p>
      <GoogleButton google={google} next="/dashboard" />
      <p className="text-[14px] text-secondary">
        Already have an account? <Link href="/login" className="font-medium text-ink underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" />
      <path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.6-1.9.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.9 10.7A5.4 5.4 0 0 1 3.6 9c0-.6.1-1.2.3-1.7V5H.9A9 9 0 0 0 0 9c0 1.5.4 2.8.9 4l3-2.3z" />
      <path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6C13.5.9 11.4 0 9 0A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z" />
    </svg>
  );
}

function GoogleButton({ google, next }: { google: boolean; next: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        onClick={async () => {
          if (!google) {
            setError("Google sign-in isn't available yet.");
            return;
          }
          await authClient.signIn.social({ provider: "google", callbackURL: next || "/dashboard" });
        }}
      >
        <GoogleMark />
        Continue with Google
      </Button>
      {error ? <p className="mt-2 text-[13px] text-secondary">{error}</p> : null}
    </div>
  );
}

export function ForgotForm() {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      action={async (formData) => {
        setError(null);
        const result = await authClient.requestPasswordReset({
          email: String(formData.get("email") || ""),
          redirectTo: "/reset-password",
        });
        if (result.error) setError(result.error.message || "Could not send the reset.");
        else setNotice("If that email is registered, a reset link is on its way.");
      }}
    >
      <Field label="Email"><Input name="email" type="email" required /></Field>
      {error ? <p className="text-[14px] text-overdue">{error}</p> : null}
      {notice ? <p className="text-[14px] text-secondary">{notice}</p> : null}
      <Button type="submit">Send reset link</Button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      action={async (formData) => {
        const result = await authClient.resetPassword({
          newPassword: String(formData.get("password") || ""),
          token,
        });
        if (result.error) setError(result.error.message || "Reset failed.");
        else router.push("/login");
      }}
    >
      <Field label="New password"><Input name="password" type="password" minLength={8} required /></Field>
      {error ? <p className="text-[14px] text-overdue">{error}</p> : null}
      <Button type="submit">Update password</Button>
    </form>
  );
}

export function AccountForm({ name, email }: { name: string; email: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <form
        className="space-y-4"
        action={async (formData) => {
          setError(null);
          const result = await authClient.updateUser({ name: String(formData.get("name") || "") });
          if (result.error) setError(result.error.message || "Could not update your name.");
          else setMessage("Name saved.");
        }}
      >
        <Field label="Name"><Input name="name" defaultValue={name} required /></Field>
        <Button type="submit">Save name</Button>
      </form>
      <form
        className="space-y-4"
        action={async (formData) => {
          setError(null);
          const result = await authClient.changeEmail({
            newEmail: String(formData.get("email") || ""),
            callbackURL: "/settings/account",
          });
          if (result.error) setError(result.error.message || "Could not change email.");
          else setMessage("Check the new inbox to confirm the address.");
        }}
      >
        <Field label="Email"><Input name="email" type="email" defaultValue={email} required /></Field>
        <Button type="submit" variant="secondary">Change email</Button>
      </form>
      <form
        className="space-y-4 lg:col-span-2"
        action={async (formData) => {
          setError(null);
          const result = await authClient.changePassword({
            currentPassword: String(formData.get("current") || ""),
            newPassword: String(formData.get("next") || ""),
            revokeOtherSessions: true,
          });
          if (result.error) setError(result.error.message || "Could not change password.");
          else setMessage("Password updated. Other sessions were signed out.");
        }}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Current password"><Input name="current" type="password" required /></Field>
          <Field label="New password"><Input name="next" type="password" minLength={8} required /></Field>
        </div>
        <Button type="submit" variant="secondary">Change password</Button>
      </form>
      {error ? <p className="text-[14px] text-overdue lg:col-span-2">{error}</p> : null}
      {message ? <p className="text-[14px] text-secondary lg:col-span-2">{message}</p> : null}
      <Button
        variant="tertiary"
        onClick={async () => {
          await authClient.signOut();
          window.location.href = "/";
        }}
      >
        Sign out
      </Button>
    </div>
  );
}
