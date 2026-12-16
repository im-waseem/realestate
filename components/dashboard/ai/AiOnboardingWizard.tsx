"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { ASSISTANT_PERSONALITY_OPTIONS } from "@/lib/ai/assistant-capabilities";
import { AGENT_LANGUAGE_OPTIONS, type AiAgent } from "@/lib/ai/types";
import styles from "./ai-studio.module.css";

export function AiOnboardingWizard({
  initialAgent,
  defaultModelId,
  whatsappConnected,
  publishedPropertiesCount,
  hasConversationHistory,
  canManage,
}: {
  initialAgent: AiAgent | null;
  defaultModelId: string | null;
  whatsappConnected: boolean;
  publishedPropertiesCount: number;
  hasConversationHistory: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [agent, setAgent] = useState<AiAgent | null>(initialAgent);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(
    initialAgent ? (hasConversationHistory ? 3 : 2) : 1,
  );

  // Step 1 state
  const [name, setName] = useState(initialAgent?.name || "NammaBhoomi Assistant");
  const [personality, setPersonality] = useState(
    initialAgent?.personality || "warm_professional",
  );
  const [languages, setLanguages] = useState<string[]>(
    initialAgent?.language_preferences?.length ? initialAgent.language_preferences : ["en"],
  );

  // Step 2 state
  const [syncedKnowledge, setSyncedKnowledge] = useState(false);

  // Step 3 state
  const [samplePrompt, setSamplePrompt] = useState(
    "Hi, I am looking for a 3BHK flat around 1.5 Cr with covered car parking.",
  );
  const [testReply, setTestReply] = useState<string | null>(null);
  const [testedOk, setTestedOk] = useState(hasConversationHistory);
  const [confirmActivate, setConfirmActivate] = useState(false);
  const [enableWhatsappAfterConfirm, setEnableWhatsappAfterConfirm] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const step1Done = Boolean(agent);
  const step2Done = whatsappConnected || publishedPropertiesCount > 0 || syncedKnowledge;
  const step3Done = agent?.status === "active";
  const completedCount = [step1Done, step2Done, step3Done].filter(Boolean).length;
  const progressPct = Math.round((completedCount / 3) * 100);

  function toggleLang(code: string) {
    setLanguages((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code],
    );
  }

  async function saveStep1(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      if (agent) {
        const res = await fetch(`/api/ai/agents/${agent.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            personality,
            languagePreferences: languages,
          }),
        });
        const json = (await res.json()) as { agent?: AiAgent; error?: string };
        if (!res.ok || !json.agent) throw new Error(json.error || "Unable to update assistant.");
        setAgent(json.agent);
      } else {
        const res = await fetch("/api/ai/agents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            avatar: "sparkles",
            personality,
            systemInstructions:
              "Help prospective buyers and tenants politely with published agency properties, ask clear budget and location questions, and never invent property details or pricing.",
            languagePreferences: languages,
            modelId: defaultModelId,
            channelScope: ["studio"],
            status: "draft",
            isDefaultWhatsapp: false,
          }),
        });
        const json = (await res.json()) as { agent?: AiAgent; error?: string };
        if (!res.ok || !json.agent) throw new Error(json.error || "Unable to create assistant.");
        setAgent(json.agent);
      }
      setNotice("Assistant profile saved.");
      setActiveStep(2);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save assistant.");
    } finally {
      setBusy(false);
    }
  }

  async function syncBusinessKnowledge() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/ai/memory/agency", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_crm" }),
      });
      const json = (await res.json()) as { count?: number; error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to sync inventory.");
      setSyncedKnowledge(true);
      setNotice(
        `Synced ${json.count ?? publishedPropertiesCount} property & business details so your assistant can answer accurately.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sync listings.");
    } finally {
      setBusy(false);
    }
  }

  async function runSampleTest() {
    if (!agent) {
      setError("Complete Step 1 first to save your assistant.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/ai/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: agent.id,
          userMessage: samplePrompt.trim(),
          allowTestRun: true,
        }),
      });
      const json = (await res.json()) as { replyText?: string; error?: string };
      if (!res.ok || !json.replyText) {
        throw new Error(json.error || "Test conversation failed.");
      }
      setTestReply(json.replyText);
      setTestedOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run test reply.");
    } finally {
      setBusy(false);
    }
  }

  async function activateAssistant() {
    if (!agent || !confirmActivate || !canManage) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const nextChannels = enableWhatsappAfterConfirm
        ? Array.from(new Set([...(agent.channel_scope || ["studio"]), "whatsapp"]))
        : agent.channel_scope || ["studio"];
      const res = await fetch(`/api/ai/agents/${agent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "active",
          channelScope: nextChannels,
          isDefaultWhatsapp: enableWhatsappAfterConfirm ? true : agent.is_default_whatsapp,
        }),
      });
      const json = (await res.json()) as { agent?: AiAgent; error?: string };
      if (!res.ok || !json.agent) throw new Error(json.error || "Unable to activate assistant.");
      setAgent(json.agent);
      setNotice(
        enableWhatsappAfterConfirm
          ? "Your AI Assistant is now active for Studio & WhatsApp replies."
          : "Your AI Assistant is now active.",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Activation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.panelCard} aria-labelledby="ai-onboarding-heading">
      <div className={styles.agentCardHeader}>
        <div>
          <p className="kicker" style={{ margin: 0 }}>
            GUIDED SETUP
          </p>
          <h2 id="ai-onboarding-heading" style={{ margin: "4px 0 4px", fontSize: "1.18rem" }}>
            Get your assistant ready in 3 quick steps
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
            {completedCount} of 3 steps completed ({progressPct}%)
          </p>
        </div>
        <StatusBadge
          label={step3Done ? "Ready & Active" : `${progressPct}% Complete`}
          tone={step3Done ? "success" : "warn"}
        />
      </div>

      <div className={styles.progressTrack} role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
        <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
      </div>

      <div className={styles.stepGrid}>
        <button
          type="button"
          className={`${styles.stepCard} ${activeStep === 1 ? styles.stepCardActive : ""}`}
          onClick={() => setActiveStep(1)}
        >
          <div className={styles.agentCardHeader}>
            <strong>Step 1 — Set up your assistant</strong>
            <StatusBadge label={step1Done ? "Done" : "Start"} tone={step1Done ? "success" : "neutral"} />
          </div>
          <span className="muted" style={{ fontSize: "0.82rem" }}>
            Choose assistant name, languages, and tone.
          </span>
        </button>

        <button
          type="button"
          className={`${styles.stepCard} ${activeStep === 2 ? styles.stepCardActive : ""}`}
          onClick={() => setActiveStep(2)}
        >
          <div className={styles.agentCardHeader}>
            <strong>Step 2 — Connect your business</strong>
            <StatusBadge label={step2Done ? "Ready" : "Check"} tone={step2Done ? "success" : "warn"} />
          </div>
          <span className="muted" style={{ fontSize: "0.82rem" }}>
            Verify WhatsApp line & published properties.
          </span>
        </button>

        <button
          type="button"
          className={`${styles.stepCard} ${activeStep === 3 ? styles.stepCardActive : ""}`}
          onClick={() => setActiveStep(3)}
        >
          <div className={styles.agentCardHeader}>
            <strong>Step 3 — Test &amp; activate</strong>
            <StatusBadge
              label={step3Done ? "Active" : testedOk ? "Tested" : "Pending"}
              tone={step3Done ? "success" : "warn"}
            />
          </div>
          <span className="muted" style={{ fontSize: "0.82rem" }}>
            Try a sample customer question before going live.
          </span>
        </button>
      </div>

      {error && (
        <p className="notice" role="alert" style={{ borderColor: "#dc2626", margin: 0 }}>
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status" style={{ margin: 0 }}>
          {notice}
        </p>
      )}

      {activeStep === 1 && (
        <form onSubmit={(e) => void saveStep1(e)} style={{ display: "grid", gap: 14 }}>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Assistant name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={80}
                disabled={!canManage}
                placeholder="e.g. Ananya Realty Concierge"
              />
            </label>
            <label className={styles.field}>
              Personality style
              <select
                value={personality}
                onChange={(e) => setPersonality(e.target.value)}
                disabled={!canManage}
              >
                {ASSISTANT_PERSONALITY_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} — {p.description}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className={styles.field}>
            <span>Languages your customers speak</span>
            <div className={styles.chipRow}>
              {AGENT_LANGUAGE_OPTIONS.map((lang) => {
                const selected = languages.includes(lang.code);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    disabled={!canManage}
                    onClick={() => toggleLang(lang.code)}
                    className={`${styles.chip} ${selected ? styles.chipAccent : ""}`}
                    style={{ cursor: canManage ? "pointer" : "default" }}
                  >
                    {selected ? "✓ " : ""}
                    {lang.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.actions}>
            {canManage ? (
              <button type="submit" className="btn small" disabled={busy}>
                {busy ? "Saving..." : agent ? "Update & Continue →" : "Save Assistant & Continue →"}
              </button>
            ) : (
              <span className="muted">Ask your agency admin to complete initial assistant setup.</span>
            )}
          </div>
        </form>
      )}

      {activeStep === 2 && (
        <div style={{ display: "grid", gap: 14 }}>
          <div className={styles.formGrid}>
            <div className={styles.toggleRow}>
              <div>
                <strong style={{ display: "block" }}>WhatsApp Business Line</strong>
                <span className="muted" style={{ fontSize: "0.82rem" }}>
                  {whatsappConnected
                    ? "Connected and ready to pair with your assistant."
                    : "Not connected yet — connect WhatsApp when ready for auto-replies."}
                </span>
              </div>
              {whatsappConnected ? (
                <StatusBadge label="Connected" tone="success" />
              ) : (
                <Link href="/dashboard/settings/integrations/whatsapp" className="btn ghost small">
                  Connect →
                </Link>
              )}
            </div>

            <div className={styles.toggleRow}>
              <div>
                <strong style={{ display: "block" }}>
                  Published Properties ({publishedPropertiesCount})
                </strong>
                <span className="muted" style={{ fontSize: "0.82rem" }}>
                  AI only recommends active, published listings in your agency catalog—draft or private owner records are never shared.
                </span>
              </div>
              <StatusBadge
                label={publishedPropertiesCount > 0 ? "Available" : "No Listings"}
                tone={publishedPropertiesCount > 0 ? "success" : "warn"}
              />
            </div>
          </div>

          <div className={styles.actions}>
            {canManage && (
              <button
                type="button"
                className="btn ghost small"
                disabled={busy}
                onClick={() => void syncBusinessKnowledge()}
              >
                {busy ? "Syncing..." : "Sync Business & Properties"}
              </button>
            )}
            <button type="button" className="btn small" onClick={() => setActiveStep(3)}>
              Continue to Test &amp; Activate →
            </button>
          </div>
        </div>
      )}

      {activeStep === 3 && (
        <div style={{ display: "grid", gap: 14 }}>
          <label className={styles.field}>
            Example customer enquiry (try editing or test as-is)
            <input
              value={samplePrompt}
              onChange={(e) => setSamplePrompt(e.target.value)}
              placeholder="Hi, looking for a 3BHK flat..."
            />
          </label>

          <div className={styles.actions}>
            <button
              type="button"
              className="btn ghost small"
              disabled={busy || !agent}
              onClick={() => void runSampleTest()}
            >
              {busy ? "Testing..." : "Test Assistant Reply"}
            </button>
          </div>

          {testReply && (
            <div className={styles.chatStream} aria-label="Sample test preview">
              <div className={styles.chatBubbleUser}>{samplePrompt}</div>
              <div className={styles.chatBubbleAssistant}>{testReply}</div>
            </div>
          )}

          {canManage && agent && agent.status !== "active" && (
            <div style={{ display: "grid", gap: 10 }}>
              <label className={styles.toggleRow}>
                <span>I tested the assistant and confirm I want to activate it now</span>
                <input
                  type="checkbox"
                  checked={confirmActivate}
                  onChange={(e) => setConfirmActivate(e.target.checked)}
                />
              </label>

              {whatsappConnected && (
                <label className={styles.toggleRow}>
                  <span>Also enable automatic WhatsApp replies with this assistant</span>
                  <input
                    type="checkbox"
                    checked={enableWhatsappAfterConfirm}
                    onChange={(e) => setEnableWhatsappAfterConfirm(e.target.checked)}
                  />
                </label>
              )}

              <div className={styles.actions}>
                <button
                  type="button"
                  className="btn small"
                  disabled={busy || !confirmActivate}
                  onClick={() => void activateAssistant()}
                >
                  {busy ? "Activating..." : "Confirm & Activate Assistant"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
