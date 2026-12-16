"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import {
  ASSISTANT_CAPABILITIES,
  ASSISTANT_PERSONALITY_OPTIONS,
  buildSkillGrantPayload,
  composeSystemInstructions,
  deriveCapabilityToggles,
  parseWelcomeAndNotes,
  type BusinessCapabilityId,
} from "@/lib/ai/assistant-capabilities";
import {
  AGENT_AVATAR_PRESETS,
  AGENT_LANGUAGE_OPTIONS,
  DEFAULT_AGENT_MEMORY_CONFIG,
  getAvatarSymbol,
  type AiAgent,
  type AiAgentGrantedSkill,
  type AiSkill,
} from "@/lib/ai/types";
import type { WhatsAppConnectionSafe } from "@/lib/whatsapp/types";
import styles from "./ai-studio.module.css";

export function AssistantSettingsClient({
  agents,
  initialSelectedAgent,
  defaultModelId,
  skillsCatalog,
  grantedSkillsByAgentId,
  whatsappConnections,
  canManage,
}: {
  agents: AiAgent[];
  initialSelectedAgent: AiAgent | null;
  defaultModelId: string | null;
  skillsCatalog: AiSkill[];
  grantedSkillsByAgentId: Record<string, AiAgentGrantedSkill[]>;
  whatsappConnections: WhatsAppConnectionSafe[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [agentList, setAgentList] = useState<AiAgent[]>(agents);
  const [selectedId, setSelectedId] = useState<string>(initialSelectedAgent?.id || "new");

  const currentAgent = agentList.find((a) => a.id === selectedId) || null;
  const parsedInstructions = parseWelcomeAndNotes(currentAgent?.system_instructions || "");
  const initialGrants = currentAgent ? grantedSkillsByAgentId[currentAgent.id] || [] : [];

  const [name, setName] = useState(currentAgent?.name || "");
  const [avatar, setAvatar] = useState(currentAgent?.avatar || "compass");
  const [personality, setPersonality] = useState(
    currentAgent?.personality || "warm_professional",
  );
  const [welcomeMessage, setWelcomeMessage] = useState(
    parsedInstructions.welcomeMessage ||
      "Namaste! Welcome to our agency. Tell me the property type, preferred area, and budget you have in mind.",
  );
  const [businessNotes, setBusinessNotes] = useState(parsedInstructions.businessNotes);
  const [languages, setLanguages] = useState<string[]>(
    currentAgent?.language_preferences?.length ? currentAgent.language_preferences : ["en"],
  );
  const [capabilities, setCapabilities] = useState<Record<BusinessCapabilityId, boolean>>(() =>
    currentAgent
      ? deriveCapabilityToggles(initialGrants)
      : {
          answer_enquiries: true,
          find_properties: true,
          understand_requirements: true,
          save_preferences: true,
          create_enquiries: true,
          suggest_followups: true,
          request_site_visits: true,
        },
  );
  const [whatsappEnabled, setWhatsappEnabled] = useState(
    currentAgent?.channel_scope?.includes("whatsapp") ?? false,
  );
  const [defaultWhatsappAgentId, setDefaultWhatsappAgentId] = useState<string>(
    agentList.find((a) => a.is_default_whatsapp)?.id || currentAgent?.id || "",
  );
  const [customerMemoryEnabled, setCustomerMemoryEnabled] = useState(
    currentAgent?.memory_config?.customer_memory_enabled ?? true,
  );
  const [transcriptRetentionEnabled, setTranscriptRetentionEnabled] = useState(
    currentAgent?.memory_config?.transcript_retention_enabled ?? false,
  );

  const [testOpen, setTestOpen] = useState(false);
  const [testPrompt, setTestPrompt] = useState(
    "Hi, looking for a 3BHK apartment in Whitefield around 1.4 Cr.",
  );
  const [testConvId, setTestConvId] = useState<string | undefined>(undefined);
  const [testHistory, setTestHistory] = useState<
    Array<{ role: "user" | "assistant"; text: string }>
  >([]);

  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const connectedLine = whatsappConnections.find((c) => c.connection_status === "connected");

  function selectAssistant(targetId: string) {
    setSelectedId(targetId);
    setError(null);
    setNotice(null);
    setTestHistory([]);
    setTestConvId(undefined);

    if (targetId === "new") {
      setName("");
      setAvatar("compass");
      setPersonality("warm_professional");
      setWelcomeMessage(
        "Namaste! Tell me the locality, property type, and budget you are looking for.",
      );
      setBusinessNotes("");
      setLanguages(["en"]);
      setCapabilities({
        answer_enquiries: true,
        find_properties: true,
        understand_requirements: true,
        save_preferences: true,
        create_enquiries: true,
        suggest_followups: true,
        request_site_visits: true,
      });
      setWhatsappEnabled(false);
      setCustomerMemoryEnabled(true);
      setTranscriptRetentionEnabled(false);
      return;
    }

    const found = agentList.find((a) => a.id === targetId);
    if (!found) return;
    const parsed = parseWelcomeAndNotes(found.system_instructions);
    setName(found.name);
    setAvatar(found.avatar);
    setPersonality(found.personality);
    setWelcomeMessage(parsed.welcomeMessage);
    setBusinessNotes(parsed.businessNotes);
    setLanguages(found.language_preferences?.length ? found.language_preferences : ["en"]);
    setCapabilities(deriveCapabilityToggles(grantedSkillsByAgentId[found.id] || []));
    setWhatsappEnabled(found.channel_scope?.includes("whatsapp") ?? false);
    setCustomerMemoryEnabled(found.memory_config?.customer_memory_enabled ?? true);
    setTranscriptRetentionEnabled(found.memory_config?.transcript_retention_enabled ?? false);
  }

  function toggleLang(code: string) {
    if (!canManage) return;
    setLanguages((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code],
    );
  }

  async function saveAssistant(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const nextChannels = Array.from(
      new Set([
        "studio",
        "routine",
        ...(whatsappEnabled ? ["whatsapp"] : []),
      ]),
    );

    const payload = {
      name: name.trim(),
      avatar,
      personality,
      systemInstructions: composeSystemInstructions(welcomeMessage, businessNotes),
      languagePreferences: languages,
      modelId: currentAgent?.model_id ?? defaultModelId,
      channelScope: nextChannels,
      memoryConfig: {
        agency_memory_enabled: currentAgent?.memory_config?.agency_memory_enabled ?? true,
        customer_memory_enabled: customerMemoryEnabled,
        transcript_retention_enabled: transcriptRetentionEnabled,
        retention_days:
          currentAgent?.memory_config?.retention_days ??
          DEFAULT_AGENT_MEMORY_CONFIG.retention_days,
      },
      isDefaultWhatsapp:
        currentAgent && defaultWhatsappAgentId === currentAgent.id
          ? whatsappEnabled
          : currentAgent === null && whatsappEnabled,
    };

    try {
      let savedAgent: AiAgent;
      if (currentAgent) {
        const res = await fetch(`/api/ai/agents/${currentAgent.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as { agent?: AiAgent; error?: string };
        if (!res.ok || !json.agent) throw new Error(json.error || "Unable to save assistant.");
        savedAgent = json.agent;
      } else {
        const res = await fetch("/api/ai/agents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, status: "paused" }),
        });
        const json = (await res.json()) as { agent?: AiAgent; error?: string };
        if (!res.ok || !json.agent) throw new Error(json.error || "Unable to create assistant.");
        savedAgent = json.agent;
      }

      if (skillsCatalog.length > 0) {
        const grants = buildSkillGrantPayload(
          capabilities,
          skillsCatalog,
          grantedSkillsByAgentId[savedAgent.id] || [],
        );
        const skillRes = await fetch(`/api/ai/agents/${savedAgent.id}/skills`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ grants }),
        });
        if (!skillRes.ok) {
          const sj = (await skillRes.json()) as { error?: string };
          throw new Error(sj.error || "Saved assistant profile, but could not update capabilities.");
        }
      }

      if (
        whatsappEnabled &&
        defaultWhatsappAgentId &&
        defaultWhatsappAgentId !== savedAgent.id &&
        agentList.some((a) => a.id === defaultWhatsappAgentId)
      ) {
        await fetch(`/api/ai/agents/${defaultWhatsappAgentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isDefaultWhatsapp: true }),
        });
      }

      setAgentList((prev) => {
        const exists = prev.some((a) => a.id === savedAgent.id);
        return exists
          ? prev.map((a) => (a.id === savedAgent.id ? savedAgent : a))
          : [savedAgent, ...prev];
      });
      setSelectedId(savedAgent.id);
      if (whatsappEnabled && !defaultWhatsappAgentId) {
        setDefaultWhatsappAgentId(savedAgent.id);
      }
      setNotice("Assistant settings saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save assistant settings.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(targetStatus: "active" | "paused") {
    if (!currentAgent || !canManage) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/ai/agents/${currentAgent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus }),
      });
      const json = (await res.json()) as { agent?: AiAgent; error?: string };
      if (!res.ok || !json.agent) throw new Error(json.error || "Unable to update status.");
      setAgentList((prev) => prev.map((a) => (a.id === json.agent!.id ? json.agent! : a)));
      setNotice(
        targetStatus === "active"
          ? `"${json.agent.name}" is now active.`
          : `"${json.agent.name}" is paused.`,
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change status.");
    } finally {
      setBusy(false);
    }
  }

  async function runTestChat(e: React.FormEvent) {
    e.preventDefault();
    if (!currentAgent || !testPrompt.trim()) return;
    setTesting(true);
    setError(null);
    const question = testPrompt.trim();
    try {
      const res = await fetch("/api/ai/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: currentAgent.id,
          conversationId: testConvId,
          userMessage: question,
          allowTestRun: true,
        }),
      });
      const json = (await res.json()) as {
        replyText?: string;
        conversation?: { id: string };
        error?: string;
      };
      if (!res.ok || !json.replyText) {
        throw new Error(json.error || "Test conversation failed.");
      }
      if (json.conversation?.id) setTestConvId(json.conversation.id);
      setTestHistory((prev) => [
        ...prev,
        { role: "user", text: question },
        { role: "assistant", text: json.replyText! },
      ]);
      setTestPrompt("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to test assistant.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className={styles.page}>
      {!canManage && (
        <p className="notice" style={{ margin: 0 }}>
          View-only mode: Your agency administrator manages assistant settings. You can still test active assistants below.
        </p>
      )}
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

      <section className={styles.panelCard}>
        <div className={styles.agentCardHeader}>
          <div className={styles.actions}>
            {agentList.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => selectAssistant(a.id)}
                className={`btn small ${selectedId === a.id ? "" : "ghost"}`}
              >
                {getAvatarSymbol(a.avatar)} {a.name}
              </button>
            ))}
            {canManage && (
              <button
                type="button"
                onClick={() => selectAssistant("new")}
                className={`btn small ${selectedId === "new" ? "" : "ghost"}`}
              >
                + New Assistant
              </button>
            )}
          </div>

          <div className={styles.actions}>
            {currentAgent && (
              <StatusBadge
                label={currentAgent.status === "active" ? "Active" : "Paused"}
                tone={currentAgent.status === "active" ? "success" : "warn"}
              />
            )}
            <button
              type="button"
              className="btn ghost small"
              disabled={!currentAgent}
              onClick={() => setTestOpen((v) => !v)}
            >
              {testOpen ? "Hide Test Chat" : "Test Assistant"}
            </button>
            {canManage && currentAgent && (
              <button
                type="button"
                className="btn small"
                disabled={busy}
                onClick={() =>
                  void toggleStatus(currentAgent.status === "active" ? "paused" : "active")
                }
              >
                {currentAgent.status === "active" ? "Pause Assistant" : "Activate Assistant"}
              </button>
            )}
          </div>
        </div>
      </section>

      {testOpen && currentAgent && (
        <section className={styles.panelCard} aria-label="Test Assistant">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Test {currentAgent.name}</h2>
            <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.84rem" }}>
              Try a sample customer question before turning on customer-facing replies.
            </p>
          </div>
          {testHistory.length > 0 && (
            <div className={styles.chatStream}>
              {testHistory.map((m, i) => (
                <div
                  key={i}
                  className={m.role === "user" ? styles.chatBubbleUser : styles.chatBubbleAssistant}
                >
                  {m.text}
                </div>
              ))}
            </div>
          )}
          <form onSubmit={(e) => void runTestChat(e)} className={styles.actions}>
            <input
              style={{
                flex: "1 1 280px",
                padding: "10px 12px",
                borderRadius: 11,
                border: "1px solid var(--db-border-strong, var(--nb-border-strong))",
              }}
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              placeholder="Ask a customer question..."
            />
            <button type="submit" className="btn small" disabled={testing}>
              {testing ? "Thinking..." : "Send Test Message"}
            </button>
          </form>
        </section>
      )}

      <form onSubmit={(e) => void saveAssistant(e)} className={styles.page}>
        <section className={styles.panelCard}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Assistant Identity</h2>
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
                placeholder="e.g. Ananya Property Concierge"
              />
            </label>

            <label className={styles.field}>
              Personality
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
            <span>Avatar</span>
            <div className={styles.avatarGrid}>
              {AGENT_AVATAR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!canManage}
                  onClick={() => setAvatar(preset.id)}
                  className={`${styles.avatarOption} ${avatar === preset.id ? styles.avatarOptionActive : ""}`}
                >
                  <span>{preset.symbol}</span>
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <label className={styles.field}>
            Welcome message
            <textarea
              rows={2}
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              disabled={!canManage}
              placeholder="Warm greeting used when starting a conversation with a customer"
            />
          </label>

          <label className={styles.field}>
            Business guidelines (optional)
            <textarea
              rows={3}
              value={businessNotes}
              onChange={(e) => setBusinessNotes(e.target.value)}
              disabled={!canManage}
              placeholder="e.g. Always ask preferred locality and budget before scheduling a visit."
            />
          </label>
        </section>

        <section className={styles.panelCard}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Languages</h2>
          <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
            Choose the languages your customers speak. Your assistant replies in the matching language automatically.
          </p>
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
                  style={{ cursor: canManage ? "pointer" : "default", padding: "7px 14px" }}
                >
                  {selected ? "✓ " : ""}
                  {lang.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className={styles.panelCard}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>What Your Assistant Can Do</h2>
            <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.85rem" }}>
              Choose the tasks your assistant is allowed to perform for your team.
            </p>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {ASSISTANT_CAPABILITIES.map((cap) => (
              <label key={cap.id} className={styles.toggleRow}>
                <div>
                  <strong style={{ display: "block", fontSize: "0.94rem" }}>{cap.label}</strong>
                  <span className="muted" style={{ fontSize: "0.82rem" }}>
                    {cap.description}
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={capabilities[cap.id]}
                  onChange={(e) =>
                    setCapabilities((prev) => ({ ...prev, [cap.id]: e.target.checked }))
                  }
                />
              </label>
            ))}
          </div>
        </section>

        <section className={styles.panelCard}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>WhatsApp</h2>
          <div className={styles.toggleRow}>
            <div>
              <strong style={{ display: "block" }}>Connected WhatsApp Account</strong>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                {connectedLine
                  ? `${connectedLine.verified_name || "WhatsApp Line"} (${connectedLine.display_phone_number || connectedLine.phone_number_id})`
                  : "No WhatsApp Business number connected yet."}
              </span>
            </div>
            {connectedLine ? (
              <StatusBadge label="Connected" tone="success" />
            ) : (
              <Link href="/dashboard/settings/integrations/whatsapp" className="btn ghost small">
                Connect WhatsApp →
              </Link>
            )}
          </div>

          <label className={styles.toggleRow}>
            <div>
              <strong style={{ display: "block" }}>Enable automatic replies on WhatsApp</strong>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Respond instantly to inbound WhatsApp customer messages within Meta&apos;s 24-hour window.
              </span>
            </div>
            <input
              type="checkbox"
              disabled={!canManage}
              checked={whatsappEnabled}
              onChange={(e) => setWhatsappEnabled(e.target.checked)}
            />
          </label>

          {agentList.length > 0 && (
            <label className={styles.field}>
              Default WhatsApp assistant
              <select
                value={defaultWhatsappAgentId}
                onChange={(e) => setDefaultWhatsappAgentId(e.target.value)}
                disabled={!canManage || !whatsappEnabled}
              >
                <option value="">Select assistant</option>
                {agentList.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
            <strong>Human handoff protection:</strong> Whenever a customer asks for a person, advisor, manager, or callback, AI stops replying automatically and flags the thread for your team in WhatsApp Automation.
          </p>
        </section>

        <section className={styles.panelCard}>
          <div className={styles.agentCardHeader}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Privacy &amp; Data Handling</h2>
            <Link href="/dashboard/ai/advanced" className="btn ghost small">
              Advanced Settings →
            </Link>
          </div>

          <label className={styles.toggleRow}>
            <div>
              <strong style={{ display: "block" }}>Remember customer preferences</strong>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Saves helpful buyer context such as budget, preferred locations, and BHK requirement so your team does not have to ask twice.
              </span>
            </div>
            <input
              type="checkbox"
              disabled={!canManage}
              checked={customerMemoryEnabled}
              onChange={(e) => setCustomerMemoryEnabled(e.target.checked)}
            />
          </label>

          <label className={styles.toggleRow}>
            <div>
              <strong style={{ display: "block" }}>Keep conversation transcripts (optional)</strong>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Disabled by default for WhatsApp privacy. Only enable if your agency policy requires retaining full message text inside AI Studio history.
              </span>
            </div>
            <input
              type="checkbox"
              disabled={!canManage}
              checked={transcriptRetentionEnabled}
              onChange={(e) => setTranscriptRetentionEnabled(e.target.checked)}
            />
          </label>
        </section>

        {canManage && (
          <div className={styles.actions}>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? "Saving..." : currentAgent ? "Save Assistant Settings" : "Create Assistant"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
