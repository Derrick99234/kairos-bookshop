"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { AuthSplit, AuthHeading, Field, PasswordField, SubmitButton, GoogleButton, OrDivider, Alert, SwitchLine, safeCallback } from "@/components/auth/AuthUI";

function SignUpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = safeCallback(searchParams.get("callbackUrl"));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const firstName = form.get("firstName") as string;
    const lastName = form.get("lastName") as string;
    const password = form.get("password") as string;

    if (password.length < 8) return setError("Your password needs at least 8 characters.");
    if (password !== form.get("confirmPassword")) return setError("The two passwords don't match.");

    setLoading(true);
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `${firstName} ${lastName}`.trim(),
        email: form.get("email"),
        phone: form.get("phone"),
        password,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Something went wrong. Please try again.");
      setLoading(false);
      return;
    }
    const next = callbackUrl === "/" ? "" : `&callbackUrl=${encodeURIComponent(callbackUrl)}`;
    router.push(`/signin?registered=true${next}`);
  }

  const signinHref = callbackUrl === "/" ? "/signin" : `/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <>
      <AuthHeading title="Create your account" sub="Your softcopies are saved to your library, ready on any device." />
      {error && <Alert tone="error">{error}</Alert>}
      <GoogleButton callbackUrl={callbackUrl} />
      <OrDivider />
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" name="firstName" placeholder="John" autoComplete="given-name" required />
          <Field label="Last name" name="lastName" placeholder="Doe" autoComplete="family-name" required />
        </div>
        <Field label="Email address" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
        <Field label="Phone number" name="phone" type="tel" placeholder="+234 800 000 0000" autoComplete="tel" hint="Optional. For delivery updates on printed copies." />
        <PasswordField label="Password" name="password" placeholder="Create password" autoComplete="new-password" hint="At least 8 characters." minLength={8} required />
        <PasswordField label="Confirm password" name="confirmPassword" placeholder="Confirm password" autoComplete="new-password" required />
        <label className="flex gap-2.5 items-start text-[13.5px] text-ink-muted">
          <input name="terms" type="checkbox" required className="mt-[3px] w-4 h-4 accent-primary shrink-0" />
          <span>I agree to the <Link href="/terms-of-service" target="_blank" className="text-primary font-semibold">Terms of Service</Link> and <Link href="/privacy-policy" target="_blank" className="text-primary font-semibold">Privacy Policy</Link></span>
        </label>
        <SubmitButton loading={loading} loadingText="Creating account…">Create account</SubmitButton>
      </form>
      <SwitchLine text="Already have an account?" href={signinHref} label="Sign in" />
    </>
  );
}

export default function SignUpPage() {
  return (
    <AuthSplit quote="signup">
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <SignUpForm />
      </Suspense>
    </AuthSplit>
  );
}
