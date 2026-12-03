"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { AuthSplit, AuthHeading, Field, PasswordField, SubmitButton, GoogleButton, OrDivider, Alert, SwitchLine, safeCallback } from "@/components/auth/AuthUI";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const registered = searchParams.get("registered") === "true";
  const oauthError = searchParams.get("error");
  const callbackUrl = safeCallback(searchParams.get("callbackUrl"));
  const [error, setError] = useState(oauthError ? "We couldn't sign you in with Google. Please try again." : "");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const res = await signIn("credentials", {
      email: form.get("email") as string,
      password: form.get("password") as string,
      redirect: false,
    });
    if (res?.error) {
      setError("That email and password don't match. Try again or reset your password.");
      setLoading(false);
    } else {
      router.push(callbackUrl);
      router.refresh();
    }
  }

  const signupHref = callbackUrl === "/" ? "/signup" : `/signup?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <>
      <AuthHeading title="Welcome back" sub="Sign in to download your books and track your orders." />
      {registered && <Alert tone="success">Your account is ready. Sign in to continue.</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      <GoogleButton callbackUrl={callbackUrl} />
      <OrDivider />
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <Field label="Email address" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
        <PasswordField
          label="Password" name="password" placeholder="Enter your password" autoComplete="current-password" required
          aside={<Link href="/forgot-password" className="text-[13.5px] font-semibold text-primary hover:text-[#25168a]">Forgot password?</Link>}
        />
        <SubmitButton loading={loading} loadingText="Signing in…">Sign in</SubmitButton>
      </form>
      <SwitchLine text="New to Kairos?" href={signupHref} label="Create an account" />
    </>
  );
}

export default function SignInPage() {
  return (
    <AuthSplit quote="signin">
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <SignInForm />
      </Suspense>
    </AuthSplit>
  );
}
