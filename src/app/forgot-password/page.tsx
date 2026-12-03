"use client";

import { FormEvent, useState } from "react";
import { AuthCard, AuthHeading, Field, SubmitButton, Alert, BackToSignIn } from "@/components/auth/AuthUI";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function requestLink() {
    setError("");
    setLoading(true);
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Something went wrong. Please try again.");
      return false;
    }
    return true;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await requestLink()) setSent(true);
  }

  async function resend() {
    if (await requestLink()) setResent(true);
  }

  if (sent) {
    return (
      <AuthCard>
        <AuthHeading icon="mark_email_read" title="Check your email" sub={<>If an account exists for <b className="text-ink">{email}</b>, we&apos;ve sent a reset link. It expires in 1 hour.</>} />
        {resent && <Alert tone="success">We sent another link.</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        <p className="text-[14.5px] text-ink-muted">
          Didn&apos;t get it? Check your spam folder or{" "}
          <button type="button" onClick={resend} disabled={loading} className="font-semibold text-primary hover:text-[#25168a] disabled:opacity-60">{loading ? "sending…" : "resend the link"}</button>.
        </p>
        <BackToSignIn />
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <BackToSignIn />
      <AuthHeading icon="lock_reset" title="Forgot your password?" sub="Enter the email you signed up with and we'll send you a link to reset it." />
      {error && <Alert tone="error">{error}</Alert>}
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <Field label="Email address" name="email" type="email" placeholder="you@example.com" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <SubmitButton loading={loading} loadingText="Sending…">Send reset link</SubmitButton>
      </form>
    </AuthCard>
  );
}
