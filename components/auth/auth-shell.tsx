"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  completeAuthPasswordReset,
  sendAuthPasswordReset,
  signInFromAuthShell,
  register,
} from "@/app/actions";
import { FloatingInput } from "@/components/auth/floating-input";
import { GlassCard } from "@/components/auth/glass-card";
import { StatusMessage } from "@/components/auth/status-message";
import { PasswordInput } from "@/components/password-input";
import { DEMO_CREDENTIALS, DEMO_SESSION_COOKIE } from "@/lib/demo/config";
import { getDemoRole } from "@/lib/demo-auth";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  storeDemoPasswordResetRequest,
  storeDemoSession,
} from "@/lib/data/browser-repository";

type AuthView = "signin" | "request" | "forgot" | "reset" | "request-success" | "reset-success";
type RouteView = "signin" | "request" | "forgot" | "reset";
type ResetCredentials = { code: string; accessToken: string; refreshToken: string; type: string };
type FieldErrors = Record<string, string>;
type LoginStage = "loading" | "success" | null;

export type AuthShellProps = {
  initialView: RouteView;
  demoMode: boolean;
  nextPath?: string;
  initialMessage?: string;
  resetCredentials?: Partial<ResetCredentials>;
};

const viewPath: Record<RouteView, string> = {
  signin: "/login",
  request: "/register",
  forgot: "/forgot-password",
  reset: "/reset-password",
};

const neutralResetMessage = "If this email exists, we've sent a reset link.";

function FloatingPassword({
  label,
  name,
  autoComplete,
  id,
  value,
  error,
  onChange,
  onBlur,
}: {
  label: string;
  name: string;
  autoComplete: string;
  id: string;
  value?: string;
  error?: string;
  onChange?: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (event: React.FocusEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className={`auth-field-wrap${error ? " has-error" : ""}`}>
      <label className="auth-floating-field auth-floating-password">
        <PasswordInput
          id={id}
          name={name}
          autoComplete={autoComplete}
          required
          maxLength={128}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          error={error}
          showToggle
        />
        <span>{label}</span>
      </label>
      {error && <span className="auth-field-error" id={`${id}-error`}>{error}</span>}
    </div>
  );
}

function AuthButton({ children, loading, success, disabled }: {
  children: ReactNode;
  loading?: boolean;
  success?: boolean;
  disabled?: boolean;
}) {
  return (
    <button className={`auth-primary${success ? " is-success" : ""}`} type="submit" disabled={disabled || loading}>
      {loading
        ? <><span className="auth-spinner" aria-hidden="true" />Please wait</>
        : success
          ? <><span aria-hidden="true">✓</span>Done</>
          : children}
    </button>
  );
}

function LoginProgressDialog({ stage }: { stage: Exclude<LoginStage, null> }) {
  const isSuccess = stage === "success";
  return (
    <div className="auth-progress-backdrop">
      <section className="auth-progress-dialog" role="dialog" aria-modal="true" aria-live="polite" aria-labelledby="auth-progress-title">
        <div className={`auth-progress-art${isSuccess ? " is-success" : ""}`} aria-hidden="true">
          <svg viewBox="0 0 220 144" fill="none">
            <path className="auth-progress-sun" d="M171 25a15 15 0 1 0 0 30 15 15 0 0 0 0-30Z" />
            <path className="auth-progress-ground" d="M19 119h182" />
            <path className="auth-progress-building" d="M36 118V67l29-20 29 20v51M94 118V39l31-22 31 22v79M158 118V72l20-14 20 14v46" />
            <path className="auth-progress-windows" d="M49 78h9m23 0h9m-41 18h9m23 0h9m-1 22V84h17m11-25h9m15 0h9m-33 18h9m15 0h9m-33 18h9m15 0h9m7 12h9m15 0h9" />
            <path className="auth-progress-door" d="M111 118V94h14v24" />
            <circle className="auth-progress-check" cx="178" cy="39" r="21" />
            <path className="auth-progress-checkmark" d="m169 39 6 6 12-13" />
          </svg>
        </div>
        <span className="auth-progress-eyebrow">NAMMABHOOMI</span>
        <h2 id="auth-progress-title">{isSuccess ? "You’re signed in" : "Welcome back"}</h2>
        <p>{isSuccess ? "Your workspace is ready. Taking you to your dashboard…" : "Securely preparing your agency workspace…"}</p>
        {!isSuccess && <div className="auth-progress-track" aria-label="Signing in"><span /></div>}
        {isSuccess && <span className="auth-progress-success-label"><span aria-hidden="true">✓</span> Login successful</span>}
      </section>
    </div>
  );
}

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    password.length >= 12,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const score = checks.filter(Boolean).length;
  const label = score < 2 ? "Weak" : score < 4 ? "Fair" : "Strong";
  return (
    <div className="auth-strength" aria-live="polite">
      <div className="auth-strength-track" role="img" aria-label={`Password strength: ${label}`}>
        {checks.map((passed, index) => <span key={index} className={passed ? "is-filled" : ""} />)}
      </div>
      <span className="auth-strength-label">{password ? label : "Use 12+ characters"}</span>
      <ul className="auth-password-rules">
        <li className={checks[0] ? "is-met" : ""}>At least 12 characters</li>
        <li className={checks[1] ? "is-met" : ""}>Uppercase and lowercase letters</li>
        <li className={checks[2] ? "is-met" : ""}>At least one number</li>
        <li className={checks[3] ? "is-met" : ""}>At least one symbol</li>
      </ul>
    </div>
  );
}

function isEmail(value: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()); }

export function AuthShell({ initialView, demoMode, nextPath = "/dashboard", initialMessage = "", resetCredentials }: AuthShellProps) {
  const router = useRouter();
  const [view, setView] = useState<AuthView>(initialView);
  const [notice, setNotice] = useState(initialMessage);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [loginStage, setLoginStage] = useState<LoginStage>(null);
  const [shake, setShake] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [registrationPassword, setRegistrationPassword] = useState("");
  const [emailPrefill, setEmailPrefill] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [loginLockedUntil, setLoginLockedUntil] = useState(0);
  const [loginLockSeconds, setLoginLockSeconds] = useState(0);
  const [resetReady, setResetReady] = useState(initialView !== "reset" || Boolean(resetCredentials?.code || (resetCredentials?.accessToken && resetCredentials?.refreshToken)));
  const [credentials, setCredentials] = useState<ResetCredentials>({
    code: resetCredentials?.code || "",
    accessToken: resetCredentials?.accessToken || "",
    refreshToken: resetCredentials?.refreshToken || "",
    type: resetCredentials?.type || "",
  });
  const pendingRef = useRef(false);
  const firstViewRef = useRef(true);
  const loginFormRef = useRef<HTMLFormElement>(null);

  const normalizedView: RouteView = view === "request-success" ? "request" : view === "reset-success" ? "reset" : view;
  const modeCopy = {
    signin: { eyebrow: "YOUR REAL ESTATE WORKSPACE", heading: "Welcome back.", subheading: "Sign in to your agency workspace." },
    request: { eyebrow: "A BETTER WAY TO WORK", heading: "Make room to grow.", subheading: "Tell us about your agency. Our team will review your request." },
    forgot: { eyebrow: "ACCOUNT RECOVERY", heading: "Let’s get you back.", subheading: "We’ll send a secure link if there’s an account for that email." },
    reset: { eyebrow: "SECURE YOUR ACCOUNT", heading: "Choose a new password.", subheading: "Use a strong password you haven’t used before." },
  }[normalizedView];

  function setRoute(next: RouteView, replace = false) {
    setView(next);
    setError("");
    setFieldErrors({});
    setNotice("");
    setSuccess(false);
    const nextUrl = next === "signin" && nextPath !== "/dashboard"
      ? `${viewPath[next]}?next=${encodeURIComponent(nextPath)}`
      : viewPath[next];
    if (typeof window !== "undefined") {
      if (replace) window.history.replaceState(null, "", nextUrl);
      else window.history.pushState(null, "", nextUrl);
    }
  }

  useEffect(() => {
    const onPopState = () => {
      const route = window.location.pathname;
      const nextView = route === "/register" ? "request" : route === "/forgot-password" ? "forgot" : route === "/reset-password" ? "reset" : "signin";
      setView(nextView);
      setError("");
      setFieldErrors({});
      setNotice("");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (view !== "reset") return;
    const frame = window.requestAnimationFrame(() => {
      const query = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const discovered: ResetCredentials = {
        code: query.get("code") || "",
        accessToken: query.get("access_token") || hash.get("access_token") || "",
        refreshToken: query.get("refresh_token") || hash.get("refresh_token") || "",
        type: query.get("type") || hash.get("type") || "",
      };
      setCredentials((current) => ({
        code: current.code || discovered.code,
        accessToken: current.accessToken || discovered.accessToken,
        refreshToken: current.refreshToken || discovered.refreshToken,
        type: current.type || discovered.type,
      }));
      setResetReady(true);
      if (window.location.hash || query.has("code") || query.has("access_token") || query.has("refresh_token")) {
        window.history.replaceState(null, "", window.location.pathname);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [view]);

  useEffect(() => {
    if (!demoMode || !window.location.search.includes("demoSuccess")) return;
    const frame = window.requestAnimationFrame(() => {
      setView("request-success");
      window.history.replaceState(null, "", "/register");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [demoMode]);

  useEffect(() => {
    const updateCooldowns = () => {
      setResendSeconds(resendAt ? Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)) : 0);
      setLoginLockSeconds(loginLockedUntil ? Math.max(0, Math.ceil((loginLockedUntil - Date.now()) / 1000)) : 0);
    };
    updateCooldowns();
    const timer = window.setInterval(updateCooldowns, 250);
    return () => window.clearInterval(timer);
  }, [resendAt, loginLockedUntil]);

  useEffect(() => {
    if (firstViewRef.current) { firstViewRef.current = false; return; }
    const frame = window.requestAnimationFrame(() => {
      const heading = document.querySelector<HTMLElement>(".auth-card-content h2, .auth-card-content h3");
      heading?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [view]);

  function beginPending() {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setPending(true);
    return true;
  }

  function endPending() {
    pendingRef.current = false;
    setPending(false);
    setLoginStage(null);
  }

  function fail(message: string) {
    setError(message);
    setSuccess(false);
    setShake(true);
    window.setTimeout(() => setShake(false), 560);
  }

  function validateField(name: string, value: string, checked = false): string {
    const clean = value.trim();
    if (name === "email") return isEmail(clean) ? "" : "Enter a valid email address.";
    if (name === "password" && normalizedView === "signin") return value.length ? "" : "Enter your password.";
    if (name === "password" && normalizedView === "request") return value.length >= 12 ? "" : "Use at least 12 characters.";
    if (name === "password" && normalizedView === "reset") return value.length >= 12 ? "" : "Use at least 12 characters.";
    if (name === "confirm_password") return value === newPassword ? "" : "The passwords don’t match.";
    if (name === "name") return clean.length >= 2 ? "" : "Enter your full name.";
    if (name === "agency") return clean.length >= 2 ? "" : "Enter your agency name.";
    if (name === "phone") return /^[+\d ()-]{7,25}$/.test(clean) ? "" : "Enter a valid phone number.";
    if (name === "city") return clean.length >= 2 ? "" : "Enter your city.";
    if (name === "rera_agent_number") return /^[A-Za-z0-9/-]{1,100}$/.test(clean) ? "" : "Enter a valid RERA agent number.";
    if (name === "rera_state") return clean.length >= 2 ? "" : "Enter your RERA state.";
    if (name === "consent") return checked ? "" : "Please agree to the Terms & Conditions and acknowledge the Privacy Policy.";
    return "";
  }

  function updateFieldError(name: string, value: string, checked = false) {
    const message = validateField(name, value, checked);
    setFieldErrors((current) => {
      const next = { ...current };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
    return message;
  }

  function handleBlurCapture(event: React.FocusEvent<HTMLFormElement>) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (target.name) updateFieldError(target.name, target.value, target.type === "checkbox" ? target.checked : false);
  }

  function validateForm(form: HTMLFormElement, names: string[]) {
    const data = new FormData(form);
    const nextErrors: FieldErrors = {};
    for (const name of names) {
      const field = form.elements.namedItem(name);
      const input = field instanceof HTMLInputElement ? field : null;
      const value = String(data.get(name) || "");
      const message = validateField(name, value, input?.type === "checkbox" && input.checked);
      if (message) nextErrors[name] = message;
    }
    setFieldErrors(nextErrors);
    const firstError = names.find((name) => nextErrors[name]);
    if (firstError) {
      form.querySelector<HTMLElement>(`[name="${firstError}"]`)?.focus();
      return false;
    }
    return true;
  }

  function clearFieldError(name: string) {
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    if (loginLockSeconds > 0) {
      fail(`Too many sign-in attempts. Try again in ${loginLockSeconds} seconds or reset your password.`);
      return;
    }
    if (!validateForm(formElement, ["email", "password"]) || !beginPending()) return;
    setLoginStage("loading");
    setError("");
    const form = new FormData(formElement);
    setEmailPrefill(String(form.get("email") || ""));
    try {
      if (demoMode) {
        const email = String(form.get("email") || "").trim();
        const password = String(form.get("password") || "");
        const demoRole = getDemoRole(email, password);
        if (!demoRole) {
          const attempts = failedAttempts + 1;
          setFailedAttempts(attempts);
          if (attempts >= 5) setLoginLockedUntil(Date.now() + 60_000);
          endPending();
          fail(attempts >= 5 ? "Too many sign-in attempts. Please wait one minute before trying again." : "Email or password is incorrect.");
          return;
        }
        const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
        if (!storeDemoSession(expiresAt, demoRole)) {
          endPending();
          fail("Browser storage is blocked. Enable site storage and try again.");
          return;
        }
        const cookieExpiry = new Date(expiresAt).toUTCString();
        document.cookie = `${DEMO_SESSION_COOKIE}=${encodeURIComponent(`${demoRole}:demo`)}; expires=${cookieExpiry}; path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
        setFailedAttempts(0);
        setLoginLockedUntil(0);
        setSuccess(true);
        setLoginStage("success");
        window.setTimeout(() => { router.replace("/dashboard?toast=login"); router.refresh(); }, 900);
        return;
      }

      // The production server action applies a server-side email/IP rate limit before Supabase auth.
      const result = await signInFromAuthShell(form);
      if (!result.ok) {
        if (result.message === "Email or password is incorrect.") {
          const attempts = failedAttempts + 1;
          setFailedAttempts(attempts);
          if (attempts >= 5) setLoginLockedUntil(Date.now() + 60_000);
        }
        endPending();
        fail(failedAttempts + 1 >= 5 && result.message === "Email or password is incorrect."
          ? "Too many sign-in attempts. Please wait one minute before trying again."
          : result.message);
        return;
      }
      setFailedAttempts(0);
      setLoginLockedUntil(0);
      setSuccess(true);
      setLoginStage("success");
      window.setTimeout(() => { router.replace(result.redirectTo); router.refresh(); }, 900);
    } catch {
      setLoginStage(null);
      endPending();
      fail("We couldn’t sign you in right now. Please try again.");
    }
  }

  function fillDemoLogin(role: "agency_admin" | "super_admin") {
    const values = role === "super_admin" ? DEMO_CREDENTIALS.superAdmin : DEMO_CREDENTIALS.agencyAdmin;
    const form = loginFormRef.current;
    const emailInput = form?.elements.namedItem("email");
    const passwordInput = form?.elements.namedItem("password");
    if (emailInput instanceof HTMLInputElement) emailInput.value = values.email;
    if (passwordInput instanceof HTMLInputElement) passwordInput.value = values.password;
    setEmailPrefill(values.email);
    setFieldErrors({});
    setError("");
  }

  async function handleSendReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!validateForm(form, ["email"]) || !beginPending()) return;
    setError("");
    const emailValue = String(new FormData(form).get("email") || "").trim().toLowerCase();
    setEmailPrefill(emailValue);
    try {
      let message = neutralResetMessage;
      if (demoMode) {
        await new Promise((resolve) => window.setTimeout(resolve, 450));
        if (!storeDemoPasswordResetRequest(emailValue)) throw new Error("Browser storage is full or unavailable. Reset demo data and try again.");
      } else {
        const result = await sendAuthPasswordReset(emailValue);
        message = result.message;
      }
      endPending();
      setSuccess(true);
      setNotice(message);
      setResetSent(true);
      window.setTimeout(() => setSuccess(false), 1200);
      setResendAt(Date.now() + 60_000);
    } catch (sendError) {
      endPending();
      fail(sendError instanceof Error ? sendError.message : "We couldn’t send the request. Please try again.");
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (demoMode) {
      fail("Password reset is simulated by email in the browser-only demo.");
      return;
    }
    if (!validateForm(form, ["password", "confirm_password"]) || !beginPending()) return;
    setError("");
    try {
      const result = await completeAuthPasswordReset({ ...credentials, password: newPassword });
      endPending();
      if (!result.ok) { fail(result.message); return; }
      setSuccess(true);
      setNotice(result.message);
      setView("reset-success");
      window.setTimeout(() => {
        setRoute("signin", true);
        setNotice(result.message);
      }, 2200);
    } catch {
      endPending();
      fail("This reset link is invalid or expired. Request a new one.");
    }
  }

  const validResetLink = Boolean(credentials.code || (credentials.accessToken && credentials.refreshToken && (!credentials.type || credentials.type === "recovery")));

  return (
    <main className={`auth-scene${view === "signin" ? " auth-scene--signin" : view === "request" ? " auth-scene--request" : ""}`}>
      <div className="auth-background-glow auth-background-glow--one" aria-hidden="true" />
      <div className="auth-background-glow auth-background-glow--two" aria-hidden="true" />
      <div className="auth-background-glow auth-background-glow--three" aria-hidden="true" />
      <header className="auth-scene-header">
        <Link href="/" className="auth-brand" aria-label="NammaBhoomi home">
          <BrandMark size={32} />
          <span>NammaBhoomi<small>Agency OS</small></span>
        </Link>
        <div className="auth-header-actions">
          <span className="auth-secure-label"><span aria-hidden="true" /> Secure workspace access</span>
          <Link href="/" className="auth-back-link">← Home</Link>
          <ThemeToggle compact />
        </div>
      </header>
      <div className="auth-layout">
        <section className="auth-story">
          <span className="auth-story-pill">
            <span className="auth-story-dot" aria-hidden="true" />
            {modeCopy.eyebrow}
          </span>
          <h1>Your agency.<br />Your properties.<br /><em>Your workspace.</em></h1>
          <p>Manage private inventory, customer enquiries, agents, and your branded property storefront from one modern workspace.</p>
          <ul className="auth-story-highlights">
            <li><span className="auth-story-check" aria-hidden="true">✓</span>30-day free trial starts only after agency approval</li>
            <li><span className="auth-story-check" aria-hidden="true">✓</span>Private multi-tenant inventory &amp; enquiry CRM</li>
            <li><span className="auth-story-check" aria-hidden="true">✓</span>RERA-verified agency onboarding &amp; QR catalogue</li>
          </ul>
        </section>
        <GlassCard className={shake ? "is-shaking" : ""}>
          <div className="auth-card-topline">
            <span className="auth-card-kicker">{modeCopy.eyebrow}</span>
            {demoMode ? (
              <span className="auth-demo-badge">Demo mode</span>
            ) : (normalizedView === "signin" || normalizedView === "request") ? (
              <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={normalizedView === "signin"}
                  className={`auth-mode-tab${normalizedView === "signin" ? " is-active" : ""}`}
                  onClick={() => setRoute("signin")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={normalizedView === "request"}
                  className={`auth-mode-tab${normalizedView === "request" ? " is-active" : ""}`}
                  onClick={() => setRoute("request")}
                >
                  Register
                </button>
              </div>
            ) : null}
          </div>
          <div className="auth-card-content" key={view}>
            <div className="auth-view-heading"><h2 tabIndex={-1}>{modeCopy.heading}</h2><p>{modeCopy.subheading}</p></div>
            {error && <StatusMessage>{error}</StatusMessage>}
            {!error && notice && view !== "request-success" && view !== "reset-success" && <StatusMessage kind="info">{notice}</StatusMessage>}

            {view === "signin" && <>
              <form ref={loginFormRef} className="auth-form" noValidate onSubmit={handleSignIn} onBlurCapture={handleBlurCapture} onInputCapture={(event) => clearFieldError((event.target as HTMLInputElement).name)}>
                <input type="hidden" name="next" value={nextPath} />
                <FloatingInput id="auth-email" label="Email address" name="email" type="email" autoComplete="email" maxLength={254} inputMode="email" defaultValue={emailPrefill} error={fieldErrors.email} />
                <FloatingPassword label="Password" name="password" autoComplete="current-password" id="auth-login-password" error={fieldErrors.password} />
                {loginLockSeconds > 0 && <StatusMessage>Too many attempts. Try again in {loginLockSeconds} seconds.</StatusMessage>}
                <div className="auth-form-row"><label className="auth-check"><input type="checkbox" name="remember" defaultChecked /><span>Remember me</span></label><button className="auth-text-link" type="button" onClick={() => setRoute("forgot")}>Forgot password?</button></div>
                <AuthButton loading={pending} success={success} disabled={loginLockSeconds > 0}>Sign in <span aria-hidden="true">→</span></AuthButton>
                <p className="auth-switch-copy">New to NammaBhoomi? <button className="auth-text-link" type="button" onClick={() => setRoute("request")}>Request access</button></p>
              </form>
              {demoMode && <aside className="auth-demo-panel" aria-label="Demo access options">
                <div className="auth-demo-panel-heading"><span>Demo access</span><span className="auth-demo-badge">Local only</span></div>
                <p className="auth-demo-panel-note">Try either workspace. Changes stay in this browser and do not connect to Supabase.</p>
                <div className="auth-demo-accounts">
                  {([DEMO_CREDENTIALS.agencyAdmin, DEMO_CREDENTIALS.superAdmin] as const).map((account) => {
                    const role = account === DEMO_CREDENTIALS.superAdmin ? "super_admin" : "agency_admin";
                    return <div className="auth-demo-account" key={account.email}>
                      <div><strong>{account.label}</strong><small>{account.email}</small></div>
                      <button className="auth-demo-fill" type="button" onClick={() => fillDemoLogin(role)}>Fill demo login</button>
                    </div>;
                  })}
                </div>
              </aside>}
            </>}

            {view === "request" && (
              <form
                action={register}
                className="auth-form auth-form--request"
                noValidate
                onSubmit={(event) => {
                  if (!validateForm(event.currentTarget, ["name", "agency", "email", "phone", "password", "rera_agent_number", "rera_state", "consent"])) {
                    event.preventDefault();
                  }
                }}
                onBlurCapture={handleBlurCapture}
                onInputCapture={(event) => clearFieldError((event.target as HTMLInputElement).name)}
              >
                <div className="auth-form-grid">
                  <FloatingInput id="auth-name" label="Full name" name="name" autoComplete="name" maxLength={100} error={fieldErrors.name} />
                  <FloatingInput id="auth-agency" label="Agency name" name="agency" maxLength={150} error={fieldErrors.agency} />
                  <FloatingInput id="auth-request-email" label="Email address" name="email" type="email" autoComplete="email" maxLength={254} inputMode="email" error={fieldErrors.email} />
                  <FloatingInput id="auth-phone" label="Phone number" name="phone" type="tel" autoComplete="tel" maxLength={25} inputMode="tel" error={fieldErrors.phone} />
                  <FloatingInput id="auth-city" label="City" name="city" autoComplete="address-level2" maxLength={100} error={fieldErrors.city} />
                  <FloatingPassword label="Password" name="password" autoComplete="new-password" id="auth-reg-password" error={fieldErrors.password} onChange={(event) => setRegistrationPassword(event.target.value)} />
                  <PasswordStrength password={registrationPassword} />
                  <FloatingInput id="auth-rera-agent" label="RERA agent number" name="rera_agent_number" maxLength={100} error={fieldErrors.rera_agent_number} />
                  <FloatingInput id="auth-rera-state" label="RERA state" name="rera_state" maxLength={100} error={fieldErrors.rera_state} />
                  <label className="auth-floating-field auth-field-full auth-file-field" htmlFor="auth-certificate">
                    <input id="auth-certificate" name="rera_certificate" type="file" accept="application/pdf,.pdf,image/jpeg,.jpg,.jpeg" required />
                    <span>RERA certificate (PDF or JPG, up to 5 MB)</span>
                  </label>
                </div>
                <div className="auth-consent-wrap">
                  <label className="auth-check auth-consent"><input type="checkbox" name="consent" value="yes" aria-describedby={fieldErrors.consent ? "auth-consent-error" : undefined} aria-invalid={Boolean(fieldErrors.consent)} /><span>I agree to the <Link href="/terms-and-conditions" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", fontWeight: 600 }}>Terms &amp; Conditions</Link> and acknowledge the <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", fontWeight: 600 }}>Privacy Policy</Link>.</span></label>
                  {fieldErrors.consent && <span className="auth-field-error" id="auth-consent-error">{fieldErrors.consent}</span>}
                </div>
                <AuthButton loading={pending} success={success}>Register agency <span aria-hidden="true">→</span></AuthButton>
                <p className="auth-switch-copy">Already have an account? <button className="auth-text-link" type="button" onClick={() => setRoute("signin")}>Sign in</button></p>
              </form>
            )}

            {view === "request-success" && <div className="auth-success-state" role="status"><span className="auth-success-mark" aria-hidden="true">✓</span><h3 tabIndex={-1}>Request received.</h3><p>We’ll email you after approval.</p><button className="auth-secondary-link" type="button" onClick={() => setRoute("signin")}>Back to sign in <span aria-hidden="true">→</span></button></div>}

            {view === "forgot" && <form className="auth-form" noValidate onSubmit={handleSendReset} onBlurCapture={handleBlurCapture} onInputCapture={(event) => clearFieldError((event.target as HTMLInputElement).name)}>
              <FloatingInput id="auth-reset-email" label="Email address" name="email" type="email" autoComplete="email" maxLength={254} inputMode="email" defaultValue={emailPrefill} error={fieldErrors.email} />
              <AuthButton loading={pending} success={success} disabled={resendSeconds > 0}>{resetSent && resendSeconds > 0 ? `Resend link in ${resendSeconds}s` : resetSent ? "Resend reset link" : "Send reset link"} <span aria-hidden="true">→</span></AuthButton>
              <p className="auth-switch-copy">Remembered your password? <button className="auth-text-link" type="button" onClick={() => setRoute("signin")}>Back to sign in</button></p>
            </form>}

            {view === "reset" && (!resetReady
              ? <div className="auth-loading-state"><span className="auth-spinner" aria-hidden="true" />Checking your secure reset link…</div>
              : demoMode
                ? <div className="auth-success-state"><span className="auth-success-mark auth-success-mark--soft" aria-hidden="true">i</span><h3 tabIndex={-1}>Reset email simulated</h3><p>Demo mode doesn’t use email or Supabase. Use the demo login buttons instead.</p><button className="auth-secondary-link" type="button" onClick={() => setRoute("signin")}>Back to demo sign in <span aria-hidden="true">→</span></button></div>
                : !validResetLink
                  ? <div className="auth-success-state"><span className="auth-success-mark auth-success-mark--soft" aria-hidden="true">!</span><h3 tabIndex={-1}>Reset link unavailable</h3><p>This link is invalid or has expired. Request a new reset link to continue.</p><button className="auth-secondary-link" type="button" onClick={() => setRoute("forgot")}>Request a new link <span aria-hidden="true">→</span></button></div>
                  : <form className="auth-form" noValidate onSubmit={handleResetPassword} onBlurCapture={handleBlurCapture} onInputCapture={(event) => clearFieldError((event.target as HTMLInputElement).name)}>
                    <FloatingPassword label="New password" name="password" autoComplete="new-password" id="auth-new-password" value={newPassword} error={fieldErrors.password} onChange={(event) => setNewPassword(event.target.value)} />
                    <PasswordStrength password={newPassword} />
                    <FloatingPassword label="Confirm new password" name="confirm_password" autoComplete="new-password" id="auth-confirm-password" value={confirmPassword} error={fieldErrors.confirm_password} onChange={(event) => setConfirmPassword(event.target.value)} />
                    <AuthButton loading={pending} success={success}>Update password <span aria-hidden="true">→</span></AuthButton>
                    <p className="auth-switch-copy">Remembered it? <button className="auth-text-link" type="button" onClick={() => setRoute("signin")}>Sign in</button></p>
                  </form>)}

            {view === "reset-success" && <div className="auth-success-state" role="status"><span className="auth-success-mark" aria-hidden="true">✓</span><h3 tabIndex={-1}>Password updated</h3><p>{notice || "Your new password is ready. Redirecting you to sign in…"}</p><button className="auth-secondary-link" type="button" onClick={() => setRoute("signin", true)}>Go to sign in <span aria-hidden="true">→</span></button></div>}
          </div>
          <footer className="auth-card-footer"><span>NammaBhoomi</span><span>Private workspace · Secure sign in</span></footer>
        </GlassCard>
      </div>
      <div className="auth-scene-footer">© {new Date().getFullYear()} NammaBhoomi <span>·</span> Your agency, thoughtfully managed</div>
      {loginStage && <LoginProgressDialog stage={loginStage} />}
    </main>
  );
}
