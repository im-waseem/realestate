import Link from "next/link";
import { resetPassword } from "@/app/actions";
import { PlatformHeader, Notice } from "@/components/platform";
import { PasswordInput } from "@/components/password-input";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
};

export default async function ResetPassword({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; access_token?: string; refresh_token?: string; type?: string }>;
}) {
  const query = await searchParams;
  const accessToken = query.access_token || "";
  const refreshToken = query.refresh_token || "";
  const type = query.type || "";

  const hasValidToken = type === "recovery" && accessToken && refreshToken;

  return (
    <>
      <PlatformHeader />
      <main className="auth-wrap">
        <div className="auth-intro">
          <p className="kicker">RESET YOUR PASSWORD</p>
          <h1>Create a new password<br /><em>Secure your account.</em></h1>
          <p>Enter a new password to regain access to your workspace.</p>
        </div>
        <section className="panel auth-panel">
          <h2>Reset password</h2>
          {!hasValidToken ? (
            <p className="muted error">
              Invalid or expired reset link. Please request a new one.
            </p>
          ) : (
            <>
              <Notice message={query.message} />
              <form action={resetPassword} className="stack">
                <input type="hidden" name="access_token" value={accessToken} />
                <input type="hidden" name="refresh_token" value={refreshToken} />
                <label>
                  New password
                  <PasswordInput name="password" autoComplete="new-password" required maxLength={128} />
                  <small>At least 12 characters.</small>
                </label>
                <button className="btn">Reset password →</button>
              </form>
              <p className="muted">
                Already have a password? <Link href="/login">Sign in →</Link>
              </p>
            </>
          )}
        </section>
      </main>
    </>
  );
}
