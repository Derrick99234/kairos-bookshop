"use client";

import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { AuthCard, AuthHeading, PasswordField, SubmitButton, Alert, BackToSignIn, PrimaryLink } from "@/components/auth/AuthUI";

function Expired() {
  return (
    <>
      <AuthHeading icon="link_off" tone="red" title="This link has expired" sub="Reset links last 1 hour. Request a new one and we'll email it right away." />
      <PrimaryLink href="/forgot-password">Request a new link</PrimaryLink>
      <BackToSignIn />
    </>
  );
}

function ResetPasswordForm() {
  const token = useSearchParams().get("token");
  const [error, setError] = useState("");
  const [state, setState] = useState<"form" | "done" | "expired">(token ? "form" : "expired");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const password = form.get("password") as string;
    if (password.length < 8) return setError("Your password needs at least 8 characters.");
    if (password !== form.get("confirmPassword")) return setError("The two passwords don't match.");

    setLoading(true);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (res.ok) return setState("done");
    if (typeof data.error === "string" && /expired|invalid/i.test(data.error)) return setState("expired");
    setError(data.error || "Something went wrong. Please try again.");
  }

  if (state === "expired") return <Expired />;
  if (state === "done") {
    return (
      <>
        <AuthHeading icon="check_circle" title="Password updated" sub="You can now sign in with your new password." />
        <PrimaryLink href="/signin">Sign in</PrimaryLink>
      </>
    );
  }

  return (
    <>
      <AuthHeading icon="password" title="Set a new password" sub="Choose a strong password you'll remember." />
      {error && <Alert tone="error">{error}</Alert>}
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <PasswordField label="New password" name="password" placeholder="New password" autoComplete="new-password" hint="At least 8 characters." minLength={8} required />
        <PasswordField label="Confirm password" name="confirmPassword" placeholder="Confirm password" autoComplete="new-password" required />
        <SubmitButton loading={loading} loadingText="Updating…">Update password</SubmitButton>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthCard>
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}
