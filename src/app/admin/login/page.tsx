"use client";

import Link from "next/link";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { btnPrimary, Icon, input } from "@/components/admin/ui";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await signIn("credentials", { email, password, redirect: false });
      if (res?.error) { setError("That email and password don't match. Check them and try again, or reset your password."); return; }
      router.push("/admin");
    } catch {
      setError("Couldn't sign in. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-wrap bg-white text-ink">
      <aside className="relative overflow-hidden flex-[1_1_480px] min-w-0 bg-ink-deep text-white px-8 sm:px-14 py-10 sm:py-12 flex flex-col justify-between gap-12">
        <span className="flex flex-col leading-[0.86] font-display font-extrabold">
          <span className="text-rose text-[28px] italic tracking-[0.02em]">KAIROS</span>
          <span className="text-white text-sm tracking-[0.21em]">BOOKSHOP</span>
        </span>
        <div className="max-w-[460px]">
          <h1 className="font-display font-extrabold text-[36px] sm:text-[44px] leading-[1.05] tracking-[-0.02em]">Run the bookshop from one place.</h1>
          <ul className="mt-7 flex flex-col gap-3.5 text-[15.5px] text-[#e4e0ff]">
            <li className="flex gap-3 items-center"><Icon name="receipt_long" className="text-rose" />See new orders and ship printed copies</li>
            <li className="flex gap-3 items-center"><Icon name="menu_book" className="text-rose" />Add books, prices and PDFs</li>
            <li className="flex gap-3 items-center"><Icon name="mail" className="text-rose" />Answer customers and publish posts</li>
          </ul>
        </div>
        <p className="text-[13px] text-lilac">Admin area · Kairos Bookshop</p>
      </aside>

      <main className="flex-[1_1_480px] min-w-0 px-6 py-12 flex items-center justify-center">
        <form onSubmit={submit} className="w-full max-w-[400px] flex flex-col gap-[18px]">
          <div>
            <h2 className="font-display font-bold text-[30px] tracking-[-0.02em]">Sign in to admin</h2>
            <p className="mt-2 text-[15px] text-ink-muted">Use the email and password for your admin account.</p>
          </div>

          {error && (
            <div role="alert" className="flex gap-2.5 items-start px-3.5 py-3 rounded-[10px] bg-blush text-[#8f0f17] text-sm leading-snug">
              <Icon name="error" className="!text-[19px]" /><span>{error}</span>
            </div>
          )}

          <label className="flex flex-col gap-1.5 text-sm font-semibold">Email
            <input className={`${input} !h-[46px] !text-[15px]`} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-baseline">
              <label htmlFor="pw" className="text-sm font-semibold">Password</label>
              <Link href="/forgot-password" className="text-[13.5px] font-semibold text-primary hover:underline">Forgot password?</Link>
            </div>
            <div className="relative">
              <input id="pw" className={`${input} !h-[46px] !text-[15px] pr-12 ${error ? "!border-secondary" : ""}`} type={show ? "text" : "password"} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1 top-1 w-[38px] h-[38px] rounded-lg grid place-items-center text-ink-muted hover:text-ink">
                <Icon name={show ? "visibility_off" : "visibility"} />
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading} className={`${btnPrimary} !h-[46px] !text-[15px] w-full`}>{loading ? "Signing in…" : "Sign in"}</button>
          <p className="text-center text-sm"><Link href="/" className="font-semibold text-primary hover:underline">Back to the bookshop</Link></p>
        </form>
      </main>
    </div>
  );
}
