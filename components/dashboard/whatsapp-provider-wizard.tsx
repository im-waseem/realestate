"use client";

import { useState } from "react";
import type { ProviderSetupFieldKey, WhatsAppProviderCatalogEntry } from "@/lib/whatsapp/providers/types";
import type { WhatsAppConnectionSafe, WhatsAppProviderId } from "@/lib/whatsapp/types";
import styles from "./whatsapp-integration.module.css";

function buildInitialFieldValues(
  editingConnection?: WhatsAppConnectionSafe | null,
): Record<ProviderSetupFieldKey, string> {
  const cfg = (editingConnection?.provider_config || {}) as Record<string, unknown>;
  return {
    displayPhoneNumber: editingConnection?.display_phone_number || "",
    connectionLabel: editingConnection?.connection_label || "",
    apiBaseUrl: typeof cfg.apiBaseUrl === "string" ? cfg.apiBaseUrl : "",
    providerAccountId: editingConnection?.provider_account_id || "",
    apiKey: "",
    apiSecret: "",
    webhookSecret: "",
  };
}

export function WhatsAppProviderWizard({
  selectedProvider,
  providerCatalog,
  canManage,
  editingConnection,
  onSelectProvider,
  onConnected,
  onClose,
}: {
  selectedProvider: WhatsAppProviderId;
  providerCatalog: WhatsAppProviderCatalogEntry[];
  canManage: boolean;
  editingConnection?: WhatsAppConnectionSafe | null;
  onSelectProvider: (id: WhatsAppProviderId) => void;
  onConnected: (payload: {
    connections: WhatsAppConnectionSafe[];
    webhookUrl: string;
    connection: WhatsAppConnectionSafe;
  }) => void;
  onClose: () => void;
}) {
  const entry =
    providerCatalog.find((p) => p.id === selectedProvider) ||
    providerCatalog.find((p) => p.id === "interakt") ||
    providerCatalog[0];

  const [fields, setFields] = useState<Record<ProviderSetupFieldKey, string>>(() =>
    buildInitialFieldValues(editingConnection),
  );
  const [makePrimary, setMakePrimary] = useState(Boolean(editingConnection?.is_primary));

  const [busy, setBusy] = useState<"test" | "connect" | null>(null);
  const [testBanner, setTestBanner] = useState<{ ok: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connectedWebhookUrl, setConnectedWebhookUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isSupported = entry?.supportTier === "supported";
  const isEditing = Boolean(editingConnection && editingConnection.provider === entry?.id);

  function resetTransient(clearSecrets = false) {
    setTestBanner(null);
    setError(null);
    setConnectedWebhookUrl(null);
    setCopiedUrl(false);
    if (clearSecrets) {
      setFields((prev) => ({
        ...prev,
        apiKey: "",
        apiSecret: "",
        webhookSecret: "",
      }));
    }
  }

  function hasRequiredInputs(): boolean {
    if (!entry) return false;
    return entry.setupFields.every((spec) => !spec.required || fields[spec.key].trim().length > 0);
  }

  async function runTestConnection() {
    if (!isSupported || !entry) return;
    setError(null);
    setTestBanner(null);
    setBusy("test");
    try {
      const res = await fetch("/api/integrations/whatsapp/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_credentials",
          provider: entry.id,
          apiKey: fields.apiKey,
          apiSecret: fields.apiSecret,
          apiBaseUrl: fields.apiBaseUrl,
          webhookSecret: fields.webhookSecret,
          providerAccountId: fields.providerAccountId,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        testResult?: { ok: boolean; message: string };
      };
      if (!res.ok) {
        throw new Error(json.error || "Unable to verify credentials.");
      }
      setTestBanner(json.testResult || { ok: true, message: "Credentials verified." });
    } catch (err) {
      setTestBanner({
        ok: false,
        message: err instanceof Error ? err.message : "Unable to verify provider credentials.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleConnect() {
    if (!isSupported || !canManage || !entry) return;
    setError(null);
    setBusy("connect");
    try {
      const res = await fetch("/api/integrations/whatsapp/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect",
          provider: entry.id,
          reconnectConnectionId: isEditing ? editingConnection?.id : undefined,
          connectionLabel: fields.connectionLabel,
          displayPhoneNumber: fields.displayPhoneNumber,
          apiKey: fields.apiKey,
          apiSecret: fields.apiSecret,
          apiBaseUrl: fields.apiBaseUrl,
          webhookSecret: fields.webhookSecret,
          providerAccountId: fields.providerAccountId,
          makePrimary,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        connection?: WhatsAppConnectionSafe;
        connections?: WhatsAppConnectionSafe[];
        webhookUrl?: string;
      };
      if (!res.ok || !json.connections || !json.connection) {
        throw new Error(json.error || "Unable to save provider connection.");
      }

      setConnectedWebhookUrl(json.webhookUrl || null);
      setFields((prev) => ({ ...prev, apiKey: "", apiSecret: "", webhookSecret: "" }));
      onConnected({
        connections: json.connections,
        webhookUrl: json.webhookUrl || "",
        connection: json.connection,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect provider.");
    } finally {
      setBusy(null);
    }
  }

  if (!entry) return null;

  return (
    <section className={`panel ${styles.wizardCard}`} aria-label={`Connect ${entry.name}`}>
      <div className={styles.connectionTop}>
        <div>
          <p className="kicker">
            {isEditing ? "UPDATE CREDENTIALS" : "STEP-BY-STEP PROVIDER SETUP"} · {entry.name.toUpperCase()}
          </p>
          <h2 style={{ margin: "4px 0 4px" }}>
            {isEditing ? `Update ${entry.name} API keys` : `Connect ${entry.name}`}
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            {entry.tagline}
          </p>
        </div>
        <div className={styles.heroActions}>
          <a
            href={entry.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="btn small workspace-secondary"
          >
            Official Docs ↗
          </a>
          <button type="button" className="btn small workspace-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {!isEditing && (
        <div className={styles.providerPills} role="tablist" aria-label="Choose WhatsApp provider">
          {providerCatalog
            .filter((p) => p.id !== "meta_cloud")
            .map((item) => {
              const active = item.id === entry.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`${styles.providerChoice} ${active ? styles.providerChoiceActive : ""}`}
                  onClick={() => {
                    onSelectProvider(item.id);
                    resetTransient(true);
                  }}
                >
                  <span>{item.name}</span>
                </button>
              );
            })}
        </div>
      )}

      {entry.setupSteps.length > 0 && (
        <ol className={styles.stepList} aria-label={`How to connect ${entry.name} in 3 steps`}>
          {entry.setupSteps.map((step, index) => (
            <li className={styles.stepItem} key={step.title}>
              <span className={styles.stepNumber} aria-hidden="true">
                {index + 1}
              </span>
              <div className={styles.stepContent}>
                <strong>{step.title}</strong>
                <p>{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className={styles.capList} aria-label={`${entry.name} capabilities`}>
        <span className={`${styles.pill} ${entry.capabilities.textMessaging ? styles.pillSuccess : styles.pillWarn}`}>
          24h Text: {entry.capabilities.textMessaging ? "Yes" : "Campaign Only"}
        </span>
        <span className={`${styles.pill} ${entry.capabilities.templateMessaging ? styles.pillSuccess : styles.pill}`}>
          Templates: {entry.capabilities.templateMessaging ? "Yes" : "No"}
        </span>
        <span className={`${styles.pill} ${entry.capabilities.inboundWebhooks ? styles.pillSuccess : styles.pill}`}>
          Inbox Sync: {entry.capabilities.inboundWebhooks ? "Yes" : "No"}
        </span>
        <span className={`${styles.pill} ${entry.capabilities.templateSync ? styles.pillSuccess : styles.pillWarn}`}>
          Templates: {entry.capabilities.templateSync ? "Auto Sync" : "Manual Entry"}
        </span>
      </div>

      {!isSupported ? (
        <div className={styles.bannerInfo} role="status">
          <strong>{entry.name} is not enabled yet</strong>
        </div>
      ) : (
        <>
          {error && (
            <div className={styles.bannerError} role="alert">
              <span>{error}</span>
            </div>
          )}

          {testBanner && (
            <div className={testBanner.ok ? styles.webhookBox : styles.bannerError} role="status">
              <strong>{testBanner.ok ? "Connection check passed" : "Connection check failed"}</strong>
              <p style={{ margin: 0 }}>{testBanner.message}</p>
            </div>
          )}

          {connectedWebhookUrl && (
            <div className={styles.webhookBox} role="status">
              <strong>{entry.name} connected — complete webhook registration in {entry.name}</strong>
              <p style={{ margin: 0 }}>
                Paste this URL in <strong>{entry.name} Webhooks</strong> and subscribe to{" "}
                <code>{entry.webhookEventsLabel}</code>:
              </p>
              <code style={{ wordBreak: "break-all", fontSize: "0.84rem" }}>{connectedWebhookUrl}</code>
              {entry.webhookAuthMode === "hmac_or_shared_secret" && (
                <small>
                  Send your Webhook Secret via header <code>x-webhook-secret</code> or append{" "}
                  <code>?secret=YOUR_SECRET</code> to the URL.
                </small>
              )}
              <div>
                <button
                  type="button"
                  className="btn small workspace-secondary"
                  onClick={() => {
                    void navigator.clipboard.writeText(connectedWebhookUrl).then(() => setCopiedUrl(true));
                  }}
                >
                  {copiedUrl ? "Copied webhook URL" : "Copy webhook URL"}
                </button>
              </div>
            </div>
          )}

          <div className={styles.formGrid}>
            {entry.setupFields.map((spec) => {
              const inputId = `wa-provider-${entry.id}-${spec.key}`;
              return (
                <div className={styles.field} key={spec.key}>
                  <label htmlFor={inputId}>
                    {spec.label}
                    {spec.required ? " *" : ""}
                  </label>
                  <input
                    id={inputId}
                    type={spec.secret ? "password" : spec.key === "apiBaseUrl" ? "url" : "text"}
                    autoComplete={spec.secret ? "new-password" : "off"}
                    placeholder={spec.placeholder}
                    value={fields[spec.key]}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFields((prev) => ({ ...prev, [spec.key]: val }));
                    }}
                    disabled={!canManage || Boolean(busy)}
                  />
                  <small className="muted">{spec.helpText}</small>
                </div>
              );
            })}

            <div className={styles.field} style={{ alignSelf: "end" }}>
              <label style={{ display: "flex", gap: "8px", alignItems: "center", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={makePrimary}
                  onChange={(e) => setMakePrimary(e.target.checked)}
                  disabled={!canManage || Boolean(busy)}
                />
                <span>Make this my agency&apos;s primary WhatsApp number</span>
              </label>
            </div>
          </div>

          <div className={styles.wizardFooterActions}>
            <button
              type="button"
              className="btn workspace-secondary"
              disabled={!canManage || Boolean(busy) || fields.apiKey.trim().length < 10}
              onClick={() => void runTestConnection()}
            >
              {busy === "test"
                ? "Checking…"
                : entry.capabilities.connectionTest
                  ? "Test connection"
                  : "Validate credentials"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={!canManage || Boolean(busy) || !hasRequiredInputs()}
              onClick={() => void handleConnect()}
            >
              {busy === "connect"
                ? "Saving…"
                : isEditing
                  ? `Save updated ${entry.name} keys`
                  : `Confirm & connect ${entry.name}`}
            </button>
          </div>

          {entry.unsupportedNotes.length > 0 && (
            <div className={styles.bannerWarn}>
              <strong>Important limits on {entry.name}</strong>
              <ul style={{ margin: "4px 0 0", paddingLeft: "18px" }}>
                {entry.unsupportedNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {testBanner && !testBanner.ok && entry.troubleshootingSteps.length > 0 && (
            <div className={styles.securityBox}>
              <h3>Troubleshooting {entry.name}</h3>
              <ul>
                {entry.troubleshootingSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
