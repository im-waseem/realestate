import Link from "next/link";
import { PlatformHeader, Notice } from "@/components/platform";
import { DemoAwareLoginForm } from "@/components/demo-aware-login-form";
import { ActionToast } from "@/components/dashboard/action-toast";
import { DEMO_MODE } from "@/lib/demo/config";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ message?: string; next?: string; toast?: string }> }) {
  const query = await searchParams;
  return (
    <>
      <PlatformHeader />
      <ActionToast event={query.toast} />
      <main className="auth-wrap">
        <div className="auth-intro">
          <p className="kicker">YOUR REAL ESTATE WORKSPACE</p>
          <h1>Good business.<br /><em>Better managed.</em></h1>
          <p>Properties, people, and every next step.<br />All in one place.</p>
        </div>
        <section className="panel auth-panel">
          <h2>Welcome back</h2>
          <p className="muted">Sign in to your agency or administrator account.</p>
          <Notice message={query.message} />
          <DemoAwareLoginForm nextPath={query.next || "/dashboard"} demoMode={DEMO_MODE} />
          <div className="auth-links">
            <div className="auth-register-prompt">
              <span>New to Waseem Realty?</span>
              <Link href="/register">Request an agency workspace <span aria-hidden="true">→</span></Link>
            </div>
            <Link className="auth-forgot-link" href="/forgot-password">Forgot password?</Link>
          </div>
        </section>
      </main>
    </>
  );
}
