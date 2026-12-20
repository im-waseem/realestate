"use client";

import Link from "next/link";
import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/dashboard/toaster";
import { WhatsAppProviderWizard } from "@/components/dashboard/whatsapp-provider-wizard";
import {
  buildEmbeddedSignupEventKey,
  buildSafeSignupDiagnostic,
  isTrustedMetaOrigin,
  LOGIN_CANCELLED_MESSAGE,
  MISSING_FINISH_EVENT_ERROR,
  MISSING_PHONE_ON_FINISH_ERROR,
  MISSING_WABA_ON_FINISH_ERROR,
  parseEmbeddedSignupMessage,
  type EmbeddedSignupDiagnosticPayload,
} from "@/lib/whatsapp/embedded-signup-events";
import type { WhatsAppAuditSummary, WhatsAppStatusResponse } from "@/lib/whatsapp/onboarding";
import { getWhatsAppProviderCatalogEntry, listWhatsAppProvidersCatalog } from "@/lib/whatsapp/providers/catalog";
import type { WhatsAppConnectionSafe, WhatsAppProviderId } from "@/lib/whatsapp/types";
import styles from "./whatsapp-integration.module.css";

declare global {
  interface Window {
    FB?: {
      init: (config: {
        appId: string;
        autoLogAppEvents: boolean;
        xfbml: boolean;
        version: string;
      }) => void;
      login: (
        callback: (response: {
          status?: string;
          authResponse?: { code?: string; userID?: string } | null;
        }) => void,
        options: Record<string, unknown>,
      ) => void;
    };
    fbAsyncInit?: () => void;
  }
}

type SignupSessionInfo = {
  wabaId: string;
  phoneNumberId: string;
  businessId: string;
  signupEvent: "FINISH" | "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" | "FINISH_ONLY_WABA";
};

function formatStatusLabel(value: string) {
  if (value === "connected") return "Connected";
  if (value === "pending") return "Connecting";
  if (value === "error" || value === "permission_revoked" || value === "token_expired") {
    return "Connection needs attention";
  }
  if (value === "disconnected") return "Disconnected";
  return value.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function statusTone(status: string) {
  if (status === "connected" || status === "green" || status === "verified") return styles.pillSuccess;
  if (status === "pending" || status === "yellow") return styles.pillWarn;
  if (status === "permission_revoked" || status === "token_expired" || status === "error" || status === "red") {
    return styles.pillDanger;
  }
  return styles.pill;
}

function auditLabel(eventType: string) {
  const map: Record<string, string> = {
    "whatsapp.onboarding_started": "Meta onboarding started",
    "whatsapp.reconnect_started": "Reconnect session started",
    "whatsapp.connected": "WhatsApp Business connected",
    "whatsapp.reconnected": "WhatsApp Business reconnected",
    "whatsapp.disconnected": "WhatsApp connection disconnected",
    "whatsapp.primary_changed": "Primary WhatsApp number updated",
    "whatsapp.provider_tested": "Provider connection health tested",
    "whatsapp.provider_webhook_rejected": "Rejected unverified provider webhook",
    "whatsapp.duplicate_ownership_blocked": "Duplicate WABA / phone claim blocked",
    "whatsapp.signup_diagnostic": "Meta signup diagnostic captured",
    "whatsapp.code_exchange_failed": "Meta OAuth code exchange failed",
    "whatsapp.ownership_verification_failed": "WABA / phone ownership check failed",
  };
  return map[eventType] || eventType;
}

export function WhatsAppIntegrationClient({
  initialStatus,
  agencyName,
}: {
  initialStatus: WhatsAppStatusResponse;
  agencyName: string;
}) {
  const toast = useToast();
  const [status, setStatus] = useState<WhatsAppStatusResponse>(initialStatus);
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkFailed, setSdkFailed] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);
  const [isInsecureHttp, setIsInsecureHttp] = useState(false);
  const [providerWizardOpen, setProviderWizardOpen] = useState(false);
  const [selectedProviderId, setSelectedProviderId] = useState<WhatsAppProviderId>("interakt");
  const [editingConnection, setEditingConnection] = useState<WhatsAppConnectionSafe | null>(null);
  const [guideProviderId, setGuideProviderId] = useState<WhatsAppProviderId>("meta_cloud");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [manualTemplateConnId, setManualTemplateConnId] = useState<string | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplLang, setTplLang] = useState("en");
  const [tplCategory, setTplCategory] = useState<"UTILITY" | "MARKETING" | "AUTHENTICATION">("UTILITY");
  const [tplBody, setTplBody] = useState("");
  const providerCatalog = listWhatsAppProvidersCatalog();

  const onboardingStateRef = useRef<string | null>(null);
  const authCodeRef = useRef<string | null>(null);
  const sessionInfoRef = useRef<SignupSessionInfo | null>(null);
  const finalizingRef = useRef(false);
  const missingInfoTimerRef = useRef<number | null>(null);
  const processedEventKeysRef = useRef<Set<string>>(new Set());

  const initFacebookSdk = useCallback(() => {
    if (!status.publicConfig.ready || !status.publicConfig.appId) return;
    if (typeof window === "undefined" || !window.FB) return;
    window.FB.init({
      appId: status.publicConfig.appId,
      autoLogAppEvents: true,
      xfbml: true,
      version: status.publicConfig.graphApiVersion,
    });
    setSdkReady(true);
    setSdkFailed(false);
  }, [status.publicConfig.appId, status.publicConfig.graphApiVersion, status.publicConfig.ready]);

  useEffect(() => {
    queueMicrotask(() => {
      setIsInsecureHttp(window.location.protocol !== "https:");
    });
    if (!status.publicConfig.ready) return;
    window.fbAsyncInit = () => {
      initFacebookSdk();
    };
    if (window.FB) {
      queueMicrotask(() => initFacebookSdk());
    }
  }, [initFacebookSdk, status.publicConfig.ready]);

  const clearPendingSignupState = useCallback(() => {
    if (missingInfoTimerRef.current !== null) {
      window.clearTimeout(missingInfoTimerRef.current);
      missingInfoTimerRef.current = null;
    }
    onboardingStateRef.current = null;
    authCodeRef.current = null;
    sessionInfoRef.current = null;
    finalizingRef.current = false;
    processedEventKeysRef.current.clear();
  }, []);

  const reportSignupDiagnostic = useCallback(
    async (onboardingState: string | null, diagnostic: EmbeddedSignupDiagnosticPayload) => {
      if (!onboardingState) return;
      try {
        await fetch("/api/integrations/whatsapp/diagnostic", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            onboardingState,
            ...diagnostic,
          }),
        });
      } catch {
        // Best-effort safe diagnostic logging; never block user-facing error display.
      }
    },
    [],
  );

  const refreshStatus = useCallback(
    async (liveMetaRefresh = false) => {
      setBusyAction(liveMetaRefresh ? "refresh" : "reload");
      try {
        const res = await fetch(
          `/api/integrations/whatsapp/status${liveMetaRefresh ? "?refresh=1" : ""}`,
          { method: "GET", cache: "no-store" },
        );
        const json = (await res.json()) as Partial<WhatsAppStatusResponse> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Unable to refresh WhatsApp status.");
        }
        setStatus((prev) => ({
          ...prev,
          ...(json as WhatsAppStatusResponse),
        }));
        if (liveMetaRefresh) {
          toast("WhatsApp readiness synced from Meta.", "success");
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to refresh WhatsApp status.";
        setErrorBanner(message);
        toast(message, "error");
      } finally {
        setBusyAction(null);
      }
    },
    [toast],
  );

  const submitCompletionToServer = useCallback(
    async ({
      onboardingState,
      code,
      sessionInfo,
    }: {
      onboardingState: string;
      code: string;
      sessionInfo?: SignupSessionInfo | null;
    }) => {
      if (finalizingRef.current) return;
      finalizingRef.current = true;
      if (missingInfoTimerRef.current !== null) {
        window.clearTimeout(missingInfoTimerRef.current);
        missingInfoTimerRef.current = null;
      }
      setBusyAction("completing");

      try {
        const res = await fetch("/api/integrations/whatsapp/complete-signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            onboardingState,
            code,
            wabaId: sessionInfo?.wabaId || "",
            phoneNumberId: sessionInfo?.phoneNumberId || "",
            businessId: sessionInfo?.businessId || "",
            signupEvent: sessionInfo?.signupEvent || "FINISH",
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          reconnected?: boolean;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Unable to complete Meta WhatsApp onboarding.");
        }

        clearPendingSignupState();
        await refreshStatus(false);
        toast(
          json.reconnected
            ? "WhatsApp Business connection refreshed."
            : "WhatsApp Business Account connected to NammaBhoomi.",
          "success",
        );
      } catch (err) {
        clearPendingSignupState();
        const message = err instanceof Error ? err.message : "Unable to complete Meta WhatsApp onboarding.";
        setErrorBanner(message);
        toast(message, "error");
      } finally {
        setBusyAction(null);
      }
    },
    [clearPendingSignupState, refreshStatus, toast],
  );

  const tryFinalizeSignup = useCallback(async () => {
    if (finalizingRef.current) return;
    const onboardingState = onboardingStateRef.current;
    const code = authCodeRef.current;
    const sessionInfo = sessionInfoRef.current;

    if (!onboardingState || !code) return;

    if (!sessionInfo) {
      if (missingInfoTimerRef.current === null) {
        missingInfoTimerRef.current = window.setTimeout(() => {
          missingInfoTimerRef.current = null;
          if (!finalizingRef.current && onboardingStateRef.current && authCodeRef.current && !sessionInfoRef.current) {
            const stateSnapshot = onboardingStateRef.current;
            void reportSignupDiagnostic(stateSnapshot, {
              eventType: "FB_LOGIN",
              eventName: "LOGIN_WITHOUT_FINISH",
              hasWabaId: false,
              hasPhoneNumberId: false,
              hasBusinessId: false,
            });
            clearPendingSignupState();
            setBusyAction(null);
            setErrorBanner(MISSING_FINISH_EVENT_ERROR);
          }
        }, 2500);
      }
      return;
    }

    if (!sessionInfo.wabaId) {
      clearPendingSignupState();
      setBusyAction(null);
      setErrorBanner(MISSING_WABA_ON_FINISH_ERROR);
      return;
    }

    if (!sessionInfo.phoneNumberId || sessionInfo.signupEvent === "FINISH_ONLY_WABA") {
      clearPendingSignupState();
      setBusyAction(null);
      setErrorBanner(MISSING_PHONE_ON_FINISH_ERROR);
      return;
    }

    await submitCompletionToServer({ onboardingState, code, sessionInfo });
  }, [clearPendingSignupState, reportSignupDiagnostic, submitCompletionToServer]);

  const tryFinalizeRef = useRef(tryFinalizeSignup);
  const reportDiagnosticRef = useRef(reportSignupDiagnostic);
  const clearPendingRef = useRef(clearPendingSignupState);
  useEffect(() => {
    tryFinalizeRef.current = tryFinalizeSignup;
    reportDiagnosticRef.current = reportSignupDiagnostic;
    clearPendingRef.current = clearPendingSignupState;
  }, [clearPendingSignupState, reportSignupDiagnostic, tryFinalizeSignup]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedMetaOrigin(event.origin)) return;

      const parsed = parseEmbeddedSignupMessage(event.data);
      if (!parsed) return;

      const onboardingState = onboardingStateRef.current;
      const eventKey = buildEmbeddedSignupEventKey(onboardingState || "no-session", parsed);
      if (processedEventKeysRef.current.has(eventKey)) {
        return;
      }
      processedEventKeysRef.current.add(eventKey);

      console.info("[WhatsApp Embedded Signup]", {
        eventType: parsed.type,
        eventName: parsed.event,
        hasWabaId: parsed.wabaId.length > 0,
        hasPhoneNumberId: parsed.phoneNumberId.length > 0,
      });

      if (
        parsed.event === "FINISH" ||
        parsed.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" ||
        parsed.event === "FINISH_ONLY_WABA"
      ) {
        if (missingInfoTimerRef.current !== null) {
          window.clearTimeout(missingInfoTimerRef.current);
          missingInfoTimerRef.current = null;
        }

        if (!parsed.wabaId || !parsed.phoneNumberId || parsed.event === "FINISH_ONLY_WABA") {
          void reportDiagnosticRef.current(onboardingState, buildSafeSignupDiagnostic(parsed));
        }

        if (!parsed.wabaId) {
          clearPendingRef.current();
          setBusyAction(null);
          setErrorBanner(MISSING_WABA_ON_FINISH_ERROR);
          return;
        }

        if (!parsed.phoneNumberId || parsed.event === "FINISH_ONLY_WABA") {
          clearPendingRef.current();
          setBusyAction(null);
          setErrorBanner(MISSING_PHONE_ON_FINISH_ERROR);
          return;
        }

        sessionInfoRef.current = {
          wabaId: parsed.wabaId,
          phoneNumberId: parsed.phoneNumberId,
          businessId: parsed.businessId,
          signupEvent: parsed.event,
        };
        void tryFinalizeRef.current();
      } else if (parsed.event === "CANCEL") {
        void reportDiagnosticRef.current(onboardingState, buildSafeSignupDiagnostic(parsed));
        clearPendingRef.current();
        setBusyAction(null);
        setErrorBanner(
          parsed.currentStep
            ? `Meta Embedded Signup was cancelled at step "${parsed.currentStep}".`
            : "Meta Embedded Signup was cancelled before completion.",
        );
      } else if (parsed.event === "ERROR") {
        void reportDiagnosticRef.current(onboardingState, buildSafeSignupDiagnostic(parsed));
        clearPendingRef.current();
        setBusyAction(null);
        setErrorBanner(parsed.errorMessage || "Meta Embedded Signup reported an error.");
      }
    };

    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      if (missingInfoTimerRef.current !== null) {
        window.clearTimeout(missingInfoTimerRef.current);
      }
    };
  }, []);

  const startMetaSignup = async (reconnectConnectionId?: string) => {
    setErrorBanner(null);
    if (!status.canManage) {
      setErrorBanner("Only agency administrators can connect or modify WhatsApp accounts.");
      return;
    }
    if (!status.publicConfig.ready) {
      setErrorBanner(
        "Server Meta configuration is incomplete. Set META_APP_ID, META_APP_SECRET, META_CONFIG_ID, META_WEBHOOK_VERIFY_TOKEN, and WHATSAPP_TOKEN_ENCRYPTION_KEY first.",
      );
      return;
    }
    if (typeof window !== "undefined" && window.location.protocol !== "https:") {
      const message =
        "Meta Embedded Signup (FB.login) requires HTTPS even on localhost. Start local dev with `npm run dev:https` and open https://localhost:3000/dashboard/settings/integrations/whatsapp (or use an HTTPS tunnel).";
      setErrorBanner(message);
      toast(message, "error");
      return;
    }
    if (sdkFailed || !sdkReady || !window.FB) {
      setErrorBanner(
        "Meta JavaScript SDK failed to load. Check browser ad/tracker blockers and allow https://connect.facebook.net.",
      );
      return;
    }

    clearPendingSignupState();
    setBusyAction(reconnectConnectionId ? `reconnect:${reconnectConnectionId}` : "connect");

    try {
      const res = await fetch("/api/integrations/whatsapp/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reconnectConnectionId ? { reconnectConnectionId } : {}),
      });
      const json = (await res.json()) as {
        onboardingState?: string;
        publicConfig?: { configId?: string };
        error?: string;
      };
      if (!res.ok || !json.onboardingState || !json.publicConfig?.configId) {
        throw new Error(json.error || "Unable to initiate Meta Embedded Signup.");
      }

      onboardingStateRef.current = json.onboardingState;

      window.FB.login(
        (response) => {
          const code = response?.authResponse?.code;
          if (!code) {
            const stateSnapshot = onboardingStateRef.current;
            const sessionSnapshot = sessionInfoRef.current;
            void reportDiagnosticRef.current(stateSnapshot, {
              eventType: "FB_LOGIN",
              eventName: "FB_LOGIN_CANCELLED",
              hasWabaId: Boolean(sessionSnapshot?.wabaId),
              hasPhoneNumberId: Boolean(sessionSnapshot?.phoneNumberId),
              hasBusinessId: Boolean(sessionSnapshot?.businessId),
            });
            clearPendingSignupState();
            setBusyAction(null);
            setErrorBanner(LOGIN_CANCELLED_MESSAGE);
            return;
          }
          authCodeRef.current = code;
          void tryFinalizeSignup();
        },
        {
          config_id: json.publicConfig.configId,
          response_type: "code",
          override_default_response_type: true,
          extras: {
            setup: {},
          },
        },
      );
    } catch (err) {
      clearPendingSignupState();
      setBusyAction(null);
      const message = err instanceof Error ? err.message : "Unable to start Meta Embedded Signup.";
      setErrorBanner(message);
      toast(message, "error");
    }
  };

  const handleDisconnect = async (connectionId: string) => {
    setErrorBanner(null);
    setBusyAction(`disconnect:${connectionId}`);
    try {
      const res = await fetch("/api/integrations/whatsapp/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionId }),
      });
      const json = (await res.json()) as {
        connections?: WhatsAppConnectionSafe[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Unable to disconnect WhatsApp account.");
      }
      setConfirmDisconnectId(null);
      await refreshStatus(false);
      toast("WhatsApp Business connection disconnected.", "info");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to disconnect WhatsApp account.";
      setErrorBanner(message);
      toast(message, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSetPrimary = async (connectionId: string) => {
    setErrorBanner(null);
    setBusyAction(`primary:${connectionId}`);
    try {
      const res = await fetch("/api/integrations/whatsapp/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionId }),
      });
      const json = (await res.json()) as {
        connections?: WhatsAppConnectionSafe[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Unable to set primary WhatsApp connection.");
      }
      await refreshStatus(false);
      toast("Primary WhatsApp number updated.", "success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to update primary number.";
      setErrorBanner(message);
      toast(message, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestSavedConnection = async (connectionId: string) => {
    setErrorBanner(null);
    setBusyAction(`test:${connectionId}`);
    try {
      const res = await fetch("/api/integrations/whatsapp/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_saved", connectionId }),
      });
      const json = (await res.json()) as {
        error?: string;
        testResult?: { ok: boolean; message: string };
        connections?: WhatsAppConnectionSafe[];
      };
      if (!res.ok) {
        throw new Error(json.error || "Unable to test connection health.");
      }
      if (json.connections) {
        setStatus((prev) => ({ ...prev, connections: json.connections! }));
      } else {
        await refreshStatus(false);
      }
      const ok = Boolean(json.testResult?.ok);
      toast(json.testResult?.message || (ok ? "Connection healthy." : "Connection needs attention."), ok ? "success" : "error");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to test connection health.";
      setErrorBanner(message);
      toast(message, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRenameConnection = async (connectionId: string) => {
    if (renameDraft.trim().length < 2) return;
    setErrorBanner(null);
    setBusyAction(`rename:${connectionId}`);
    try {
      const res = await fetch("/api/integrations/whatsapp/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rename", connectionId, connectionLabel: renameDraft.trim() }),
      });
      const json = (await res.json()) as {
        error?: string;
        connections?: WhatsAppConnectionSafe[];
      };
      if (!res.ok) {
        throw new Error(json.error || "Unable to rename connection.");
      }
      if (json.connections) {
        setStatus((prev) => ({ ...prev, connections: json.connections! }));
      }
      setRenamingId(null);
      toast("Connection name updated.", "success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to rename connection.";
      setErrorBanner(message);
      toast(message, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegisterManualTemplate = async (connectionId: string) => {
    setErrorBanner(null);
    setBusyAction(`template:${connectionId}`);
    try {
      const res = await fetch("/api/integrations/whatsapp/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register_manual_template",
          connectionId,
          templateName: tplName.trim(),
          language: tplLang.trim(),
          category: tplCategory,
          bodyText: tplBody.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Unable to register approved template.");
      }
      setManualTemplateConnId(null);
      setTplName("");
      setTplBody("");
      toast("Approved template registered for this WhatsApp provider.", "success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to register template.";
      setErrorBanner(message);
      toast(message, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const activeConnections = status.connections.filter((c) => c.connection_status !== "disconnected");
  const historicalConnections = status.connections.filter((c) => c.connection_status === "disconnected");

  return (
    <div className={styles.page}>
      {status.publicConfig.ready && (
        <Script
          src="https://connect.facebook.net/en_US/sdk.js"
          strategy="afterInteractive"
          crossOrigin="anonymous"
          onLoad={initFacebookSdk}
          onError={() => {
            setSdkFailed(true);
            setSdkReady(false);
          }}
        />
      )}

      <section className={`panel ${styles.hero}`}>
        <div>
          <p className="kicker">WHATSAPP BUSINESS CONNECTIONS</p>
          <h1 className={styles.heroTitle}>
            Connect your WhatsApp Business <em>account.</em>
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            {agencyName} · Connect your existing Indian WhatsApp provider or link directly through Meta.
          </p>
        </div>
        <div className={styles.heroActions}>
          <button
            type="button"
            className="btn small workspace-secondary"
            disabled={Boolean(busyAction) || status.migrationMissing || activeConnections.length === 0}
            onClick={() => void refreshStatus(true)}
          >
            {busyAction === "refresh" ? "Checking…" : "Refresh readiness"}
          </button>
          <Link href="/dashboard/ai/whatsapp" className="btn small workspace-secondary">
            AI Automation →
          </Link>
        </div>
      </section>

      <section className={styles.optionsGrid} aria-label="WhatsApp connection options">
        <article className={`panel ${styles.optionCard}`}>
          <div className={styles.optionCardBody}>
            <span className={`${styles.pill} ${styles.pillInfo}`}>Option 1 · Official Meta</span>
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Connect through Meta</h2>
            <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
              Use Meta Embedded Signup v4 to connect directly with automatic webhook &amp; template sync.
            </p>
          </div>
          <div className={styles.optionCardFooter}>
            {status.canManage ? (
              <button
                type="button"
                className="btn"
                disabled={
                  Boolean(busyAction) ||
                  status.migrationMissing ||
                  !status.publicConfig.ready ||
                  (!sdkReady && !sdkFailed)
                }
                onClick={() => void startMetaSignup()}
              >
                {busyAction === "connect" || busyAction === "completing" ? "Connecting…" : "Connect with Meta"}
              </button>
            ) : (
              <span className="muted">Admin only</span>
            )}
          </div>
        </article>

        <article className={`panel ${styles.optionCard} ${providerWizardOpen ? styles.optionCardActive : ""}`}>
          <div className={styles.optionCardBody}>
            <span className={`${styles.pill} ${styles.pillSuccess}`}>Option 2 · Existing BSP</span>
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Connect an existing provider</h2>
            <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
              Pick your current provider to open its guided API &amp; webhook setup:
            </p>
            <div className={styles.providerPills}>
              {providerCatalog
                .filter((p) => p.id !== "meta_cloud")
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`${styles.providerChoice} ${selectedProviderId === p.id ? styles.providerChoiceActive : ""}`}
                    onClick={() => {
                      setSelectedProviderId(p.id);
                      setGuideProviderId(p.id);
                      setEditingConnection(null);
                      setProviderWizardOpen(true);
                    }}
                  >
                    <span>{p.name}</span>
                  </button>
                ))}
            </div>
          </div>
          <div className={styles.optionCardFooter}>
            {status.canManage ? (
              <button
                type="button"
                className="btn"
                disabled={Boolean(busyAction) || status.migrationMissing}
                onClick={() => {
                  setEditingConnection(null);
                  setGuideProviderId(selectedProviderId);
                  setProviderWizardOpen(true);
                }}
              >
                Set up {getWhatsAppProviderCatalogEntry(selectedProviderId).name}
              </button>
            ) : (
              <span className="muted">Admin only</span>
            )}
          </div>
        </article>

        <article className={`panel ${styles.optionCard}`}>
          <div className={styles.optionCardBody}>
            <span className={styles.pill}>Option 3 · Guided Help</span>
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Need help connecting?</h2>
            <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
              Follow the 3-step guide below for any provider, or reach our onboarding team for live help linking your
              existing number without interrupting active chats.
            </p>
          </div>
          <div className={styles.optionCardFooter}>
            <Link href="/contact" className="btn workspace-secondary">
              Contact onboarding support
            </Link>
          </div>
        </article>
      </section>

      {providerWizardOpen && status.canManage && (
        <WhatsAppProviderWizard
          key={`${editingConnection?.id || "new"}:${selectedProviderId}`}
          selectedProvider={selectedProviderId}
          providerCatalog={providerCatalog}
          canManage={status.canManage}
          editingConnection={editingConnection}
          onSelectProvider={(id) => {
            setSelectedProviderId(id);
            setGuideProviderId(id);
          }}
          onConnected={({ connections, webhookUrl }) => {
            setStatus((prev) => ({ ...prev, connections }));
            setEditingConnection(null);
            toast(
              webhookUrl
                ? "Provider saved! Paste the Webhook URL below into your provider dashboard."
                : "WhatsApp provider connected cleanly.",
              "success",
            );
          }}
          onClose={() => {
            setEditingConnection(null);
            setProviderWizardOpen(false);
          }}
        />
      )}

      {status.migrationMissing && (
        <section className={styles.bannerWarn} role="status">
          <strong>Database migration pending</strong>
          <p>
            Run <code>sql/migrations/20270103_whatsapp_multi_tenant.sql</code> in Supabase SQL Editor as{" "}
            <code>postgres</code> before connecting Meta WhatsApp Business Accounts.
          </p>
        </section>
      )}

      {isInsecureHttp && (
        <section className={styles.bannerWarn} role="status">
          <strong>HTTPS required for Meta Embedded Signup</strong>
          <p>
            Meta&apos;s browser SDK blocks <code>FB.login</code> on plain <code>http://</code> pages. For local
            testing, run <code>npm run dev:https</code> and open{" "}
            <code>https://localhost:3000/dashboard/settings/integrations/whatsapp</code> (or test behind your HTTPS
            domain / tunnel).
          </p>
        </section>
      )}

      {!status.configStatus.embeddedSignupReady && (
        <section className={styles.bannerWarn} role="status">
          <strong>Meta Developer App environment variables incomplete</strong>
          <p>
            Configure <code>{status.configStatus.missingVars.join(", ")}</code> on the server to enable{" "}
            Connect with Meta (Graph API {status.configStatus.graphApiVersion}).
          </p>
        </section>
      )}

      {!status.canManage && (
        <section className={styles.bannerInfo} role="status">
          <strong>Read-only agency view</strong>
          <p>
            Only an <code>agency_admin</code> can connect, reconnect, or disconnect WhatsApp Business Accounts.
          </p>
        </section>
      )}

      {errorBanner && (
        <section className={styles.bannerError} role="alert">
          <span>{errorBanner}</span>
          <button type="button" className="btn small workspace-secondary" onClick={() => setErrorBanner(null)}>
            Dismiss
          </button>
        </section>
      )}

      <section aria-label="Agency WhatsApp connections" className={styles.connectionsGrid}>
        <div className="dashboard-section-heading">
          <div>
            <p className="kicker">CONNECTED NUMBERS</p>
            <h2>Active WhatsApp accounts ({activeConnections.length})</h2>
          </div>
          <p className="muted">
            All connected numbers share one unified Inbox, Contact Ledger, and AI Assistant.
          </p>
        </div>

        {activeConnections.length === 0 ? (
          <article className="panel" style={{ padding: "22px" }}>
            <p style={{ margin: "0 0 6px", fontWeight: 600 }}>No WhatsApp number connected yet</p>
            <p className="muted" style={{ margin: 0 }}>
              Choose <strong>Connect with Meta</strong> or pick your existing Indian BSP above to link your first
              business number for {agencyName}.
            </p>
          </article>
        ) : (
          activeConnections.map((conn) => {
            const isConfirming = confirmDisconnectId === conn.id;
            const providerMeta = getWhatsAppProviderCatalogEntry(conn.provider || "meta_cloud");
            const isMeta = (conn.provider || "meta_cloud") === "meta_cloud";
            const isBusyThis =
              busyAction === `disconnect:${conn.id}` ||
              busyAction === `reconnect:${conn.id}` ||
              busyAction === `primary:${conn.id}` ||
              busyAction === `test:${conn.id}` ||
              busyAction === `rename:${conn.id}` ||
              busyAction === `template:${conn.id}`;
            const providerWebhookUrl =
              !isMeta && conn.webhook_path_token && typeof window !== "undefined"
                ? `${window.location.origin}/api/webhooks/whatsapp/provider/${conn.provider}/${conn.webhook_path_token}`
                : null;

            return (
              <article className={`panel ${styles.connectionCard}`} key={conn.id}>
                <div className={styles.connectionTop}>
                  <div className={styles.connectionIdentity}>
                    <h3>
                      <span>{conn.connection_label || conn.display_phone_number || conn.phone_number_id}</span>
                      <span className={`${styles.pill} ${isMeta ? styles.pill : styles.pillSuccess}`}>
                        {providerMeta?.name || conn.provider}
                      </span>
                      {conn.is_primary && <span className={`${styles.pill} ${styles.pillInfo}`}>Primary</span>}
                    </h3>
                    <p className="muted" style={{ margin: 0 }}>
                      {conn.display_phone_number || conn.phone_number_id} ·{" "}
                      {conn.verified_name || "Display name pending"}
                      {conn.provider_account_id ? ` · Workspace ${conn.provider_account_id}` : ""}
                    </p>
                  </div>
                  <div className={styles.statusPills}>
                    <span className={`${styles.pill} ${statusTone(conn.connection_status)}`}>
                      {formatStatusLabel(conn.connection_status)}
                    </span>
                    <span className={`${styles.pill} ${statusTone(conn.phone_number_status)}`}>
                      Number: {formatStatusLabel(conn.phone_number_status || "unknown")}
                    </span>
                    <span className={`${styles.pill} ${statusTone(conn.quality_rating)}`}>
                      Quality: {formatStatusLabel(conn.quality_rating || "unknown")}
                    </span>
                    <span className={`${styles.pill} ${conn.webhook_subscribed ? styles.pillSuccess : styles.pillWarn}`}>
                      Webhook: {conn.webhook_subscribed ? "Active" : "Setup needed"}
                    </span>
                  </div>
                </div>

                {providerMeta && (
                  <div className={styles.capList} aria-label="Supported capabilities for this connection">
                    <span className={styles.pill}>
                      24h Replies: {providerMeta.capabilities.textMessaging ? "On" : "Off"}
                    </span>
                    <span className={styles.pill}>
                      Templates: {providerMeta.capabilities.templateMessaging ? "On" : "Off"}
                    </span>
                    <span className={styles.pill}>
                      Inbound Inbox: {providerMeta.capabilities.inboundWebhooks ? "On" : "Off"}
                    </span>
                    <span className={styles.pill}>
                      Template Sync: {providerMeta.capabilities.templateSync ? "Auto" : "Manual"}
                    </span>
                  </div>
                )}

                <div className={styles.metaGrid}>
                  <div className={styles.metaCell}>
                    <span>Number Identifier</span>
                    <strong>{conn.phone_number_id}</strong>
                  </div>
                  <div className={styles.metaCell}>
                    <span>Account Reference</span>
                    <strong>{conn.provider_account_id || conn.meta_business_id || conn.waba_id}</strong>
                  </div>
                  <div className={styles.metaCell}>
                    <span>Tier / Mode</span>
                    <strong>{conn.messaging_limit_tier || "Standard"}</strong>
                  </div>
                  <div className={styles.metaCell}>
                    <span>Last Verified</span>
                    <strong>
                      {conn.last_sync_at ? new Date(conn.last_sync_at).toLocaleString("en-IN") : "Not tested yet"}
                    </strong>
                  </div>
                </div>

                {providerWebhookUrl && (
                  <div className={styles.auditRow}>
                    <span>
                      <strong>{providerMeta?.name} Webhook URL:</strong>{" "}
                      <code style={{ wordBreak: "break-all" }}>{providerWebhookUrl}</code>
                    </span>
                    <button
                      type="button"
                      className="btn small workspace-secondary"
                      onClick={() => {
                        void navigator.clipboard.writeText(providerWebhookUrl);
                        toast("Webhook URL copied to clipboard.", "success");
                      }}
                    >
                      Copy URL
                    </button>
                  </div>
                )}

                {conn.last_error && (
                  <p className="muted" style={{ margin: 0, color: "var(--nb-danger-text)" }}>
                    Connection needs attention: {conn.last_error}
                  </p>
                )}

                {renamingId === conn.id && (
                  <div className={styles.auditRow}>
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      placeholder="New connection nickname"
                      style={{ flex: "1 1 220px", padding: "8px 10px" }}
                    />
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="btn small"
                        disabled={Boolean(busyAction) || renameDraft.trim().length < 2}
                        onClick={() => void handleRenameConnection(conn.id)}
                      >
                        Save name
                      </button>
                      <button
                        type="button"
                        className="btn small workspace-secondary"
                        onClick={() => setRenamingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {manualTemplateConnId === conn.id && (
                  <div className={styles.securityBox}>
                    <h3>Register approved {providerMeta?.name} template</h3>
                    <div className={styles.formGrid}>
                      <div className={styles.field}>
                        <label>Exact template code name</label>
                        <input
                          type="text"
                          placeholder="e.g. property_visit_reminder"
                          value={tplName}
                          onChange={(e) => setTplName(e.target.value)}
                        />
                      </div>
                      <div className={styles.field}>
                        <label>Language code</label>
                        <input
                          type="text"
                          placeholder="en"
                          value={tplLang}
                          onChange={(e) => setTplLang(e.target.value)}
                        />
                      </div>
                      <div className={styles.field}>
                        <label>Category</label>
                        <select
                          value={tplCategory}
                          onChange={(e) => setTplCategory(e.target.value as "UTILITY" | "MARKETING" | "AUTHENTICATION")}
                        >
                          <option value="UTILITY">Utility</option>
                          <option value="MARKETING">Marketing</option>
                          <option value="AUTHENTICATION">Authentication</option>
                        </select>
                      </div>
                    </div>
                    <div className={styles.field}>
                      <label>Template text summary</label>
                      <textarea
                        rows={2}
                        placeholder="Hi {{1}}, your site visit for {{2}} is scheduled..."
                        value={tplBody}
                        onChange={(e) => setTplBody(e.target.value)}
                      />
                    </div>
                    <div className={styles.heroActions}>
                      <button
                        type="button"
                        className="btn small"
                        disabled={Boolean(busyAction) || !tplName.trim() || !tplBody.trim()}
                        onClick={() => void handleRegisterManualTemplate(conn.id)}
                      >
                        Save approved template
                      </button>
                      <button
                        type="button"
                        className="btn small workspace-secondary"
                        onClick={() => setManualTemplateConnId(null)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}

                {status.canManage && (
                  <div className={styles.connectionActions}>
                    <div className={styles.actionGroupPrimary}>
                      <button
                        type="button"
                        className="btn small workspace-secondary"
                        disabled={Boolean(busyAction) || isBusyThis}
                        onClick={() => void handleTestSavedConnection(conn.id)}
                      >
                        {busyAction === `test:${conn.id}` ? "Testing…" : "Test connection"}
                      </button>
                      <button
                        type="button"
                        className="btn small workspace-secondary"
                        disabled={Boolean(busyAction) || isBusyThis}
                        onClick={() => {
                          setRenamingId(conn.id);
                          setRenameDraft(conn.connection_label || conn.display_phone_number || "");
                        }}
                      >
                        Rename
                      </button>
                      {!providerMeta?.capabilities.templateSync && (
                        <button
                          type="button"
                          className="btn small workspace-secondary"
                          disabled={Boolean(busyAction) || isBusyThis}
                          onClick={() =>
                            setManualTemplateConnId(manualTemplateConnId === conn.id ? null : conn.id)
                          }
                        >
                          + Template
                        </button>
                      )}
                      {!conn.is_primary && activeConnections.length > 1 && (
                        <button
                          type="button"
                          className="btn small workspace-secondary"
                          disabled={Boolean(busyAction) || isBusyThis}
                          onClick={() => void handleSetPrimary(conn.id)}
                        >
                          Set primary
                        </button>
                      )}
                      {isMeta ? (
                        <button
                          type="button"
                          className="btn small workspace-secondary"
                          disabled={Boolean(busyAction) || isBusyThis || !status.publicConfig.ready}
                          onClick={() => void startMetaSignup(conn.id)}
                        >
                          {busyAction === `reconnect:${conn.id}` ? "Reconnecting…" : "Reconnect"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn small workspace-secondary"
                          disabled={Boolean(busyAction) || isBusyThis}
                          onClick={() => {
                            setSelectedProviderId(conn.provider);
                            setGuideProviderId(conn.provider);
                            setEditingConnection(conn);
                            setProviderWizardOpen(true);
                          }}
                        >
                          Update keys
                        </button>
                      )}
                    </div>
                    <div className={styles.actionGroupDanger}>
                      <button
                        type="button"
                        className="btn small danger-button"
                        disabled={Boolean(busyAction) || isBusyThis}
                        onClick={() => setConfirmDisconnectId(isConfirming ? null : conn.id)}
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>
                )}

                {isConfirming && (
                  <div className={styles.confirmBox} role="alertdialog" aria-label="Confirm WhatsApp disconnection">
                    <div>
                      <strong>Disconnect {conn.display_phone_number || conn.phone_number_id}?</strong>
                      <p style={{ margin: "4px 0 0", fontSize: "0.88rem" }}>
                        This pauses queued campaigns for this number, revokes stored API tokens, unsubscribes WABA
                        webhooks, and preserves historical audit records. Other agencies are unaffected.
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="btn small workspace-secondary"
                        onClick={() => setConfirmDisconnectId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn small"
                        disabled={busyAction === `disconnect:${conn.id}`}
                        onClick={() => void handleDisconnect(conn.id)}
                      >
                        {busyAction === `disconnect:${conn.id}` ? "Disconnecting…" : "Confirm disconnect"}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}

        {historicalConnections.length > 0 && (
          <details className="panel" style={{ padding: "18px 22px" }}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>
              Previously disconnected accounts ({historicalConnections.length})
            </summary>
            <div style={{ display: "grid", gap: "10px", marginTop: "12px" }}>
              {historicalConnections.map((conn) => (
                <div className={styles.auditRow} key={conn.id}>
                  <span>
                    <strong>{conn.display_phone_number || conn.phone_number_id}</strong> · WABA {conn.waba_id}
                  </span>
                  <span className="muted">
                    Disconnected{" "}
                    {conn.disconnected_at ? new Date(conn.disconnected_at).toLocaleString("en-IN") : ""}
                  </span>
                </div>
              ))}
            </div>
          </details>
        )}
      </section>

      {(() => {
        const activeGuide = getWhatsAppProviderCatalogEntry(guideProviderId);
        return (
          <section className={`panel ${styles.setupCard}`} aria-label="Step-by-step connection guide">
            <div className={styles.guideHeader}>
              <div>
                <p className="kicker">OFFICIAL STEP-BY-STEP GUIDE</p>
                <h2 style={{ margin: "4px 0 0", fontSize: "1.2rem" }}>
                  How to connect {activeGuide.name}
                </h2>
              </div>
              <a
                href={activeGuide.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="btn small workspace-secondary"
              >
                Read {activeGuide.name} Docs ↗
              </a>
            </div>

            <div className={styles.providerPills} role="tablist" aria-label="Select provider instructions">
              {providerCatalog.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={item.id === guideProviderId}
                  className={`${styles.providerChoice} ${item.id === guideProviderId ? styles.providerChoiceActive : ""}`}
                  onClick={() => setGuideProviderId(item.id)}
                >
                  {item.name}
                </button>
              ))}
            </div>

            <ol className={styles.stepList}>
              {activeGuide.setupSteps.map((step, idx) => (
                <li className={styles.stepItem} key={step.title}>
                  <span className={styles.stepNumber} aria-hidden="true">
                    {idx + 1}
                  </span>
                  <div className={styles.stepContent}>
                    <strong>{step.title}</strong>
                    <p>{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
              <strong>Webhook events:</strong> <code>{activeGuide.webhookEventsLabel}</code>
            </p>
          </section>
        );
      })()}

      <section className={styles.setupGrid} aria-label="Security guarantees and recent activity">
        <article className={`panel ${styles.setupCard}`}>
          <p className="kicker">SECURITY &amp; ISOLATION</p>
          <h3>How your keys are protected</h3>
          <ul>
            <li>All API keys and webhook secrets are encrypted at rest via AES-256-GCM bound to your agency ID.</li>
            <li>Credentials never leave server route handlers or reach browser JavaScript.</li>
            <li>Each phone number can only belong to one active agency workspace at a time.</li>
            <li>Inbound webhooks reject unauthenticated or forged signatures and deduplicate replays.</li>
          </ul>
        </article>

        <article className={`panel ${styles.setupCard}`}>
          <p className="kicker">AUDIT TRAIL</p>
          <h3>Recent integration events</h3>
          {status.auditLogs.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Connection, key update, test, duplicate-claim block, and disconnect events appear here.
            </p>
          ) : (
            <div className={styles.auditList}>
              {status.auditLogs.map((entry: WhatsAppAuditSummary) => (
                <div className={styles.auditRow} key={entry.id}>
                  <span>{auditLabel(entry.event_type)}</span>
                  <span className="muted">{new Date(entry.created_at).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
