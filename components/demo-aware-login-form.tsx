"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { login, startDemoSession } from "@/app/actions";
import { PasswordInput } from "@/components/password-input";
import { DEMO_CREDENTIALS } from "@/lib/demo/config";
import { clearDemoSession, storeDemoSession } from "@/lib/data/browser-repository";
import { isDemoCredentials } from "@/lib/demo-auth";

export function DemoAwareLoginForm({ nextPath, demoMode }: { nextPath: string; demoMode: boolean }) {
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!demoMode) return;
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = String(values.get("email") || "");
    const password = String(values.get("password") || "");
    setMessage("");
    if (!isDemoCredentials(email, password)) {
      setMessage("Demo email or password is incorrect.");
      return;
    }
    setPending(true);
    if (!storeDemoSession(Date.now() + 24 * 60 * 60 * 1000)) {
      setMessage("Browser storage is blocked. Enable site storage and try again.");
      setPending(false);
      return;
    }
    const result = await startDemoSession(values);
    if (!result.ok) {
      clearDemoSession();
      setMessage(result.message || "Unable to start the demo session.");
      setPending(false);
      return;
    }
    router.push("/dashboard?toast=login");
  }

  function fillDemoLogin() {
    if (emailRef.current) emailRef.current.value = DEMO_CREDENTIALS.email;
    if (passwordRef.current) passwordRef.current.value = DEMO_CREDENTIALS.password;
    setMessage("");
  }

  return <>
    <form action={login} onSubmit={handleSubmit} className="stack">
      <input type="hidden" name="next" value={nextPath} />
      <label>Email<input ref={emailRef} name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label>Password
        {demoMode
          ? <input ref={passwordRef} name="password" type="password" autoComplete="current-password" required maxLength={128} />
          : <PasswordInput name="password" autoComplete="current-password" required maxLength={128} />}
      </label>
      {message && <p className="demo-auth-error" role="alert">{message}</p>}
      <button className="btn" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
    {demoMode && <aside className="demo-access-box" aria-label="Demo access">
      <div><strong>Demo access</strong><p>Email: <code>{DEMO_CREDENTIALS.email}</code><br />Password: <code>{DEMO_CREDENTIALS.password}</code></p></div>
      <button type="button" className="btn small workspace-secondary" onClick={fillDemoLogin}>Fill demo login</button>
      <small>Demo data stays in this browser. No Supabase connection is used.</small>
    </aside>}
  </>;
}
