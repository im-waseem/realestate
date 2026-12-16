"use client";

import { useState } from "react";
import type { AiModelWithProvider, AiProviderKey, AiProviderSafe } from "@/lib/ai/types";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import styles from "./ai-studio.module.css";

export function AdminAiProvidersClient({
  initialGlobalEnabled,
  initialProviders,
  initialModels,
}: {
  initialGlobalEnabled: boolean;
  initialProviders: AiProviderSafe[];
  initialModels: AiModelWithProvider[];
}) {
  const [globalEnabled, setGlobalEnabled] = useState(initialGlobalEnabled);
  const [providers, setProviders] = useState<AiProviderSafe[]>(initialProviders);
  const [models, setModels] = useState<AiModelWithProvider[]>(initialModels);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Provider form
  const [providerKey, setProviderKey] = useState<AiProviderKey>("openai");
  const [displayName, setDisplayName] = useState("OpenAI");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [providerEnabled, setProviderEnabled] = useState(true);

  // Model form
  const [modelProviderId, setModelProviderId] = useState(initialProviders[0]?.id ?? "");
  const [modelKey, setModelKey] = useState("gpt-4o-mini");
  const [modelDisplayName, setModelDisplayName] = useState("GPT-4o Mini");
  const [creditsPer1k, setCreditsPer1k] = useState(1);
  const [inputCostPer1m, setInputCostPer1m] = useState(0.15);
  const [outputCostPer1m, setOutputCostPer1m] = useState(0.6);
  const [modelEnabled, setModelEnabled] = useState(true);
  const [modelDefault, setModelDefault] = useState(false);

  async function toggleGlobal(next: boolean) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/ai/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_global", enabled: next }),
      });
      const json = (await res.json()) as { globalEnabled?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to update global switch.");
      setGlobalEnabled(Boolean(json.globalEnabled));
      setNotice(`Global AI Platform ${json.globalEnabled ? "enabled" : "paused"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update global setting.");
    } finally {
      setBusy(false);
    }
  }

  async function saveProvider(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/ai/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_provider",
          providerKey,
          displayName,
          baseUrl,
          apiKey,
          isEnabled: providerEnabled,
        }),
      });
      const json = (await res.json()) as { provider?: AiProviderSafe; error?: string };
      if (!res.ok || !json.provider) throw new Error(json.error || "Unable to save provider.");
      setProviders((prev) => {
        const exists = prev.some((p) => p.id === json.provider!.id);
        return exists ? prev.map((p) => (p.id === json.provider!.id ? json.provider! : p)) : [...prev, json.provider!];
      });
      if (!modelProviderId) setModelProviderId(json.provider.id);
      setApiKey("");
      setNotice(`Saved provider ${json.provider.display_name} (API key encrypted server-side).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save provider.");
    } finally {
      setBusy(false);
    }
  }

  async function saveModel(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/ai/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_model",
          providerId: modelProviderId,
          modelKey,
          displayName: modelDisplayName,
          creditsPer1kTokens: Number(creditsPer1k),
          inputCostPer1m: Number(inputCostPer1m),
          outputCostPer1m: Number(outputCostPer1m),
          isEnabled: modelEnabled,
          isDefault: modelDefault,
        }),
      });
      const json = (await res.json()) as { model?: AiModelWithProvider; error?: string };
      if (!res.ok || !json.model) throw new Error(json.error || "Unable to save model.");
      const refreshRes = await fetch("/api/admin/ai/providers");
      if (refreshRes.ok) {
        const full = (await refreshRes.json()) as { models?: AiModelWithProvider[] };
        if (full.models) setModels(full.models);
      }
      setNotice(`Saved approved model ${json.model.display_name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save model.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <section className={styles.panelCard}>
        <div className={styles.agentCardHeader}>
          <div>
            <p className="kicker" style={{ margin: 0 }}>
              GLOBAL KILL SWITCH
            </p>
            <h2 style={{ margin: "4px 0 0", fontSize: "1.15rem" }}>NammaBhoomi AI Platform Availability</h2>
          </div>
          <div className={styles.actions}>
            <StatusBadge label={globalEnabled ? "Enabled" : "Paused"} tone={globalEnabled ? "success" : "danger"} />
            <button
              type="button"
              className="btn small"
              disabled={busy}
              onClick={() => void toggleGlobal(!globalEnabled)}
            >
              {globalEnabled ? "Pause Platform AI" : "Enable Platform AI"}
            </button>
          </div>
        </div>
      </section>

      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      <div className={styles.splitLayout}>
        <form onSubmit={(e) => void saveProvider(e)} className={styles.panelCard}>
          <p className="kicker" style={{ margin: 0 }}>
            AI PROVIDERS (SERVER-SIDE ENCRYPTED)
          </p>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Provider
              <select
                value={providerKey}
                onChange={(e) => {
                  const key = e.target.value as AiProviderKey;
                  setProviderKey(key);
                  setDisplayName(
                    key === "openai"
                      ? "OpenAI"
                      : key === "anthropic"
                        ? "Anthropic"
                        : key === "gemini"
                          ? "Google Gemini"
                          : "Custom OpenAI-Compatible",
                  );
                }}
              >
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai_compatible">OpenAI-Compatible HTTPS</option>
              </select>
            </label>
            <label className={styles.field}>
              Display Name
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            </label>
          </div>

          <label className={styles.field}>
            API Key (stored encrypted at rest; never returned to browsers)
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Leave blank to keep existing key when updating"
              autoComplete="off"
            />
          </label>

          {providerKey === "openai_compatible" && (
            <label className={styles.field}>
              HTTPS Base URL
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.example.com/v1"
                required
              />
            </label>
          )}

          <label className={styles.toggleRow}>
            <span>Enable Provider</span>
            <input
              type="checkbox"
              checked={providerEnabled}
              onChange={(e) => setProviderEnabled(e.target.checked)}
            />
          </label>

          <button type="submit" className="btn small" disabled={busy}>
            Save AI Provider
          </button>

          {providers.length > 0 && (
            <div style={{ display: "grid", gap: 8 }}>
              {providers.map((p) => (
                <div key={p.id} className={styles.toggleRow}>
                  <div>
                    <strong>{p.display_name}</strong>{" "}
                    <span className="muted">({p.provider_key} · {p.key_version})</span>
                  </div>
                  <StatusBadge label={p.is_enabled ? "Enabled" : "Disabled"} tone={p.is_enabled ? "success" : "neutral"} />
                </div>
              ))}
            </div>
          )}
        </form>

        <form onSubmit={(e) => void saveModel(e)} className={styles.panelCard}>
          <p className="kicker" style={{ margin: 0 }}>
            APPROVED MODELS
          </p>
          <label className={styles.field}>
            Provider
            <select value={modelProviderId} onChange={(e) => setModelProviderId(e.target.value)} required>
              <option value="">Select provider</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Model Key
              <input value={modelKey} onChange={(e) => setModelKey(e.target.value)} required />
            </label>
            <label className={styles.field}>
              Display Name
              <input value={modelDisplayName} onChange={(e) => setModelDisplayName(e.target.value)} required />
            </label>
          </div>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Credits per 1k tokens
              <input
                type="number"
                min={0}
                step={0.1}
                value={creditsPer1k}
                onChange={(e) => setCreditsPer1k(Number(e.target.value))}
              />
            </label>
            <label className={styles.field}>
              Input Cost (USD / 1M tokens)
              <input
                type="number"
                min={0}
                step={0.01}
                value={inputCostPer1m}
                onChange={(e) => setInputCostPer1m(Number(e.target.value))}
              />
            </label>
            <label className={styles.field}>
              Output Cost (USD / 1M tokens)
              <input
                type="number"
                min={0}
                step={0.01}
                value={outputCostPer1m}
                onChange={(e) => setOutputCostPer1m(Number(e.target.value))}
              />
            </label>
          </div>
          <label className={styles.toggleRow}>
            <span>Enabled for Agencies</span>
            <input type="checkbox" checked={modelEnabled} onChange={(e) => setModelEnabled(e.target.checked)} />
          </label>
          <label className={styles.toggleRow}>
            <span>Set as Platform Default Model</span>
            <input type="checkbox" checked={modelDefault} onChange={(e) => setModelDefault(e.target.checked)} />
          </label>

          <button type="submit" className="btn small" disabled={busy || !modelProviderId}>
            Save Model
          </button>

          {models.length > 0 && (
            <div style={{ display: "grid", gap: 8 }}>
              {models.map((m) => (
                <div key={m.id} className={styles.toggleRow}>
                  <div>
                    <strong>{m.display_name}</strong>{" "}
                    <span className="muted">
                      ({m.model_key} · {m.provider?.display_name || "Provider"})
                    </span>
                  </div>
                  <div className={styles.actions}>
                    {m.is_default && <span className={`${styles.chip} ${styles.chipAccent}`}>Default</span>}
                    <StatusBadge label={m.is_enabled ? "Enabled" : "Disabled"} tone={m.is_enabled ? "success" : "neutral"} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
