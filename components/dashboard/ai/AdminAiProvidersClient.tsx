"use client";

import { useState } from "react";
import type { AiModelWithProvider, AiProviderKey, AiProviderSafe } from "@/lib/ai/types";
import type { DiscoveredProviderModel } from "@/lib/ai/providers/adapter";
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
  const [contextWindow, setContextWindow] = useState(128000);
  const [maxOutputTokens, setMaxOutputTokens] = useState(4096);
  const [creditsPer1k, setCreditsPer1k] = useState(1);
  const [inputCostPer1m, setInputCostPer1m] = useState(0.15);
  const [outputCostPer1m, setOutputCostPer1m] = useState(0.6);
  const [modelEnabled, setModelEnabled] = useState(true);
  const [modelDefault, setModelDefault] = useState(false);

  // Live catalog discovery state
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredProviderModel[]>([]);
  const [fetchedForProviderId, setFetchedForProviderId] = useState<string>("");
  const [modelSearch, setModelSearch] = useState("");
  const [fetchingModels, setFetchingModels] = useState(false);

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

  function applyDiscoveredModel(m: DiscoveredProviderModel) {
    setModelKey(m.modelKey);
    setModelDisplayName(m.displayName);
    if (m.contextWindow) setContextWindow(m.contextWindow);
    if (m.maxOutputTokens) setMaxOutputTokens(m.maxOutputTokens);
    if (m.inputCostPer1m !== undefined) setInputCostPer1m(m.inputCostPer1m);
    if (m.outputCostPer1m !== undefined) setOutputCostPer1m(m.outputCostPer1m);
  }

  async function fetchLiveModels(targetProviderId: string) {
    if (!targetProviderId) return;
    setFetchingModels(true);
    setError(null);
    setNotice(null);
    setModelProviderId(targetProviderId);
    try {
      const res = await fetch("/api/admin/ai/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_provider_models",
          providerId: targetProviderId,
        }),
      });
      const json = (await res.json()) as {
        discoveredModels?: DiscoveredProviderModel[];
        error?: string;
      };
      if (!res.ok || !json.discoveredModels) {
        throw new Error(json.error || "Unable to fetch models from provider.");
      }
      setDiscoveredModels(json.discoveredModels);
      setFetchedForProviderId(targetProviderId);
      setModelSearch("");
      if (json.discoveredModels.length > 0) {
        applyDiscoveredModel(json.discoveredModels[0]);
      }
      setNotice(`Fetched ${json.discoveredModels.length} live models from provider API.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to fetch models from provider.");
    } finally {
      setFetchingModels(false);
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
          contextWindow: Number(contextWindow),
          maxOutputTokens: Number(maxOutputTokens),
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
                          : key === "openrouter"
                            ? "OpenRouter"
                            : "Custom OpenAI-Compatible",
                  );
                  if (key === "openrouter") {
                    setBaseUrl((prev) => prev || "https://openrouter.ai/api/v1");
                  } else if (key !== "openai_compatible") {
                    setBaseUrl("");
                  }
                }}
              >
                <option value="openai">OpenAI</option>
                <option value="openrouter">OpenRouter</option>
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

          {(providerKey === "openai_compatible" || providerKey === "openrouter") && (
            <label className={styles.field}>
              HTTPS Base URL
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={
                  providerKey === "openrouter"
                    ? "https://openrouter.ai/api/v1"
                    : "https://api.example.com/v1"
                }
                required={providerKey === "openai_compatible"}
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
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className="btn ghost small"
                      disabled={fetchingModels || busy}
                      onClick={() => void fetchLiveModels(p.id)}
                    >
                      {fetchingModels && modelProviderId === p.id ? "Fetching..." : "Fetch Models"}
                    </button>
                    <StatusBadge label={p.is_enabled ? "Enabled" : "Disabled"} tone={p.is_enabled ? "success" : "neutral"} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </form>

        <form onSubmit={(e) => void saveModel(e)} className={styles.panelCard}>
          <p className="kicker" style={{ margin: 0 }}>
            APPROVED MODELS
          </p>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Provider
              <select
                value={modelProviderId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setModelProviderId(nextId);
                  if (nextId !== fetchedForProviderId) {
                    setDiscoveredModels([]);
                    setFetchedForProviderId("");
                  }
                }}
                required
              >
                <option value="">Select provider</option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.field} style={{ alignSelf: "end" }}>
              <button
                type="button"
                className="btn ghost small"
                disabled={fetchingModels || busy || !modelProviderId}
                onClick={() => void fetchLiveModels(modelProviderId)}
              >
                {fetchingModels ? "Fetching Live Models..." : "Fetch Models from Platform"}
              </button>
            </div>
          </div>

          {discoveredModels.length > 0 && (
            <div
              style={{
                display: "grid",
                gap: 10,
                padding: 12,
                borderRadius: 12,
                border: "1px solid var(--db-border, var(--nb-border))",
                background: "var(--db-surface-secondary, var(--nb-surface-muted))",
              }}
            >
              <label className={styles.field}>
                Filter Fetched Models ({discoveredModels.length} available)
                <input
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Type to search, e.g. gpt-4o, claude, gemini, llama..."
                />
              </label>
              <label className={styles.field}>
                Select Model to Pre-fill Form
                <select
                  value={modelKey}
                  onChange={(e) => {
                    const selected = discoveredModels.find((m) => m.modelKey === e.target.value);
                    if (selected) applyDiscoveredModel(selected);
                  }}
                >
                  {discoveredModels
                    .filter((m) => {
                      const q = modelSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        m.modelKey.toLowerCase().includes(q) ||
                        m.displayName.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 250)
                    .map((m) => (
                      <option key={m.modelKey} value={m.modelKey}>
                        {m.displayName} ({m.modelKey})
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )}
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
