import Link from "next/link";
import { forgotPassword } from "@/app/actions";
import { PlatformHeader, Notice } from "@/components/platform";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Forgot password",
  robots: { index: false, follow: false },
};

export default async function ForgotPassword({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const query = await searchParams;
  return (
    <>
      <PlatformHeader />
      <main className="auth-wrap">
        <div className="auth-intro">
          <p className="kicker">RESET YOUR PASSWORD</p>
          <h1>Forgot your password?<br /><em>No problem.</em></h1>
          <p>Enter your email and we will send you a reset link.</p>
        </div>
        <section className="panel auth-panel">
          <h2>Reset password</h2>
          <p className="muted">We will email you a link to create a new password.</p>
          <Notice message={query.message} />
          <form action={forgotPassword} className="stack">
            <label>
              Email<input name="email" type="email" autoComplete="email" required maxLength={254} />
            </label>
            <button className="btn">Send reset link →</button>
          </form>
          <p className="muted">
            Remember your password? <Link href="/login">Sign in →</Link>
          </p>
        </section>
      </main>
    </>
  );
}
