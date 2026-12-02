"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { login, startDemoSession } from "@/app/actions";
import { PasswordInput } from "@/components/password-input";
import { clearDemoSession, storeDemoSession } from "@/lib/data/browser-repository";

export function DemoAwareLoginForm({ nextPath, demoMode }: { nextPath: string; demoMode: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!demoMode) return;
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setMessage("");
    setPending(true);
    if (!storeDemoSession(Date.now() + 24 * 60 * 60 * 1000)) {
      setMessage("Browser storage is blocked. Enable site storage and try again.");
      setPending(false);
      return;
    }
    try {
      const result = await startDemoSession(values);
      if (!result.ok) {
        clearDemoSession();
        setMessage(result.message || "Unable to start the demo session.");
        setPending(false);
        return;
      }
    } catch {
      clearDemoSession();
      setMessage("Unable to start the demo session. Please try again.");
      setPending(false);
      return;
    }
    router.push("/dashboard?toast=login");
  }

  return <>
    <form action={login} onSubmit={handleSubmit} className="stack">
      <input type="hidden" name="next" value={nextPath} />
      <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label>Password
        {demoMode
          ? <input name="password" type="password" autoComplete="current-password" required maxLength={128} />
          : <PasswordInput name="password" autoComplete="current-password" required maxLength={128} showToggle={false} />}
      </label>
      {message && <p className="demo-auth-error" role="alert">{message}</p>}
      <button className="btn" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  </>;
}
