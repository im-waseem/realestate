"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AGENT_AVATAR_PRESETS,
  AGENT_LANGUAGE_OPTIONS,
  AGENT_PERSONALITY_PRESETS,
  DEFAULT_AGENT_MEMORY_CONFIG,
  type AiAgent,
  type AiAgentGrantedSkill,
  type AiAgentMemoryConfig,
  type AiConversationChannel,
  type AiModelWithProvider,
  type AiSkill,
} from "@/lib/ai/types";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import styles from "./ai-studio.module.css";

export function AgentBuilderClient({
  agent,
  models,
  skillsCatalog = [],
  initialGrantedSkills = [],
  canManageAgents,
}: {
  agent?: AiAgent;
  models: AiModelWithProvider[];
  skillsCatalog?: AiSkill[];
  initialGrantedSkills?: AiAgentGrantedSkill[];
  canManageAgents: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(agent?.name ?? "");
  const [avatar, setAvatar] = useState(agent?.avatar ?? "compass");
  const [personality, setPersonality] = useState(agent?.personality ?? "warm_professional");
  const [systemInstructions, setSystemInstructions] = useState(agent?.system_instructions ?? "");
  const [languagePreferences, setLanguagePreferences] = useState<string[]>(
    agent?.language_preferences?.length ? agent.language_preferences : ["en"],
  );
  const [modelId, setModelId] = useState<string>(agent?.model_id ?? "");
  const [channelScope, setChannelScope] = useState<AiConversationChannel[]>(
    agent?.channel_scope?.length ? agent.channel_scope : ["studio"],
  );
  const [memoryConfig, setMemoryConfig] = useState<AiAgentMemoryConfig>(
    agent?.memory_config ?? DEFAULT_AGENT_MEMORY_CONFIG,
  );
  const [temperature, setTemperature] = useState<number>(agent?.temperature ?? 0.4);
  const [maxTokens, setMaxTokens] = useState<number>(agent?.max_tokens ?? 1024);
  const [status, setStatus] = useState<"draft" | "active" | "paused">(
    agent?.status === "active" ? "active" : agent?.status === "draft" ? "draft" : "paused",
  );
  const [isDefaultWhatsapp, setIsDefaultWhatsapp] = useState<boolean>(
    agent?.is_default_whatsapp ?? false,
  );

  const [saving, setSaving] = useState(false);
  const [savingSkills, setSavingSkills] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [skillState, setSkillState] = useState<
    Record<string, { isEnabled: boolean; requireApprovalOverride: boolean | null }>
  >(() => {
    const initial: Record<string, { isEnabled: boolean; requireApprovalOverride: boolean | null }> = {};
    const grantedById = new Map(initialGrantedSkills.map((g) => [g.skill.id, g.grant]));
    for (const skill of skillsCatalog) {
      const grant = grantedById.get(skill.id);
      initial[skill.id] = {
        isEnabled: Boolean(grant?.is_enabled),
        requireApprovalOverride: grant?.require_approval_override ?? null,
      };
    }
    return initial;
  });

  // Live Studio test sandbox state (only when editing an existing agent)
  const [testConversationId, setTestConversationId] = useState<string | undefined>(undefined);
  const [testMessages, setTestMessages] = useState<Array<{ role: "user" | "assistant"; text: string; meta?: string }>>([]);
  const [testPrompt, setTestPrompt] = useState("");
  const [testing, setTesting] = useState(false);

  function toggleLanguage(code: string) {
    setLanguagePreferences((prev) => {
      if (prev.includes(code)) {
        return prev.length > 1 ? prev.filter((item) => item !== code) : prev;
      }
      return [...prev, code];
    });
  }

  function toggleChannel(channel: AiConversationChannel) {
    setChannelScope((prev) => {
      if (prev.includes(channel)) {
        return prev.length > 1 ? prev.filter((item) => item !== channel) : prev;
      }
      return [...prev, channel];
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageAgents) return;
    setSaving(true);
    setError(null);
    setNotice(null);

    const payload = {
      name,
      avatar,
      personality,
      systemInstructions,
      languagePreferences,
      modelId: modelId || null,
      channelScope,
      memoryConfig,
      temperature: Number(temperature),
      maxTokens: Number(maxTokens),
      status,
      isDefaultWhatsapp,
    };

    try {
      const endpoint = agent ? `/api/ai/agents/${encodeURIComponent(agent.id)}` : "/api/ai/agents";
      const method = agent ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { agent?: AiAgent; error?: string };
      if (!res.ok || !json.agent) {
        throw new Error(json.error || "Unable to save AI agent.");
      }

      if (!agent) {
        router.push(`/dashboard/ai/agents/${encodeURIComponent(json.agent.id)}`);
        router.refresh();
        return;
      }
      setNotice("Agent profile saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save AI agent.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSkills() {
    if (!agent || !canManageAgents) return;
    setSavingSkills(true);
    setError(null);
    setNotice(null);
    try {
      const grants = skillsCatalog.map((skill) => ({
        skillId: skill.id,
        isEnabled: skillState[skill.id]?.isEnabled ?? false,
        requireApprovalOverride: skillState[skill.id]?.requireApprovalOverride ?? null,
      }));
      const res = await fetch(`/api/ai/agents/${encodeURIComponent(agent.id)}/skills`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grants }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to update skill grants.");
      setNotice("Agent skill permissions updated.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update skill grants.");
    } finally {
      setSavingSkills(false);
    }
  }

  async function handleTestSend(e: React.FormEvent) {
    e.preventDefault();
    if (!agent || !testPrompt.trim()) return;
    const text = testPrompt.trim();
    setTesting(true);
    setError(null);
    setTestMessages((prev) => [...prev, { role: "user", text }]);
    setTestPrompt("");

    try {
      const res = await fetch("/api/ai/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: agent.id,
          conversationId: testConversationId,
          message: text,
          allowTestRun: canManageAgents,
        }),
      });
      const json = (await res.json()) as {
        conversation?: { id: string };
        replyText?: string;
        modelKey?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!res.ok || !json.replyText) {
        throw new Error(json.error || "Agent test failed.");
      }
      if (json.conversation?.id) setTestConversationId(json.conversation.id);
      setTestMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: json.replyText!,
          meta: `${json.modelKey || "model"} · ${json.latencyMs ?? 0}ms`,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent test failed.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className={agent ? styles.splitLayout : styles.page}>
      <form onSubmit={(e) => void handleSubmit(e)} className={styles.panelCard}>
        <div className={styles.agentCardHeader}>
          <div>
            <p className="kicker" style={{ margin: 0 }}>
              AGENT PROFILE &amp; RUNTIME CONFIGURATION
            </p>
            <h2 style={{ margin: "4px 0 0", fontSize: "1.2rem" }}>
              {agent ? `Configure ${agent.name}` : "Create New Agency Agent"}
            </h2>
          </div>
          <StatusBadge
            label={status}
            tone={status === "active" ? "success" : status === "paused" ? "warn" : "neutral"}
          />
        </div>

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

        <div className={styles.formGrid}>
          <label className={styles.field}>
            Agent Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bengaluru Sales Advisor"
              required
              minLength={2}
              maxLength={80}
              disabled={!canManageAgents}
            />
          </label>

          <label className={styles.field}>
            Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as "draft" | "active" | "paused")}
              disabled={!canManageAgents}
            >
              <option value="paused">Paused (inactive)</option>
              <option value="active">Active (ready)</option>
              <option value="draft">Draft</option>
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
                disabled={!canManageAgents}
                className={`${styles.avatarOption} ${avatar === preset.id ? styles.avatarOptionActive : ""}`}
                onClick={() => setAvatar(preset.id)}
              >
                <span aria-hidden="true">{preset.symbol}</span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.formGrid}>
          <label className={styles.field}>
            Personality Profile
            <select
              value={personality}
              onChange={(e) => setPersonality(e.target.value)}
              disabled={!canManageAgents}
            >
              {AGENT_PERSONALITY_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Approved Model
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              disabled={!canManageAgents}
            >
              <option value="">Platform default model</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name} ({m.provider?.display_name ?? "Provider"})
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className={styles.field}>
          System Instructions
          <textarea
            rows={5}
            value={systemInstructions}
            onChange={(e) => setSystemInstructions(e.target.value)}
            maxLength={8000}
            placeholder="Describe how the agent greets buyers, qualifies budgets and preferred localities, and escalates pricing/discounts to human advisors."
            disabled={!canManageAgents}
          />
        </label>

        <div className={styles.field}>
          <span>Language Preferences</span>
          <div className={styles.chipRow}>
            {AGENT_LANGUAGE_OPTIONS.map((lang) => {
              const selected = languagePreferences.includes(lang.code);
              return (
                <button
                  key={lang.code}
                  type="button"
                  disabled={!canManageAgents}
                  onClick={() => toggleLanguage(lang.code)}
                  className={`${styles.subnavLink} ${selected ? styles.subnavLinkActive : ""}`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.field}>
          <span>Channel Scope</span>
          <div className={styles.chipRow}>
            {(["studio", "whatsapp", "routine"] as const).map((channel) => {
              const selected = channelScope.includes(channel);
              return (
                <button
                  key={channel}
                  type="button"
                  disabled={!canManageAgents}
                  onClick={() => toggleChannel(channel)}
                  className={`${styles.subnavLink} ${selected ? styles.subnavLinkActive : ""}`}
                >
                  {channel[0]!.toUpperCase() + channel.slice(1)}
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.formGrid}>
          <label className={styles.field}>
            Temperature (0.0 – 2.0)
            <input
              type="number"
              min={0}
              max={2}
              step={0.1}
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              disabled={!canManageAgents}
            />
          </label>
          <label className={styles.field}>
            Max Response Tokens
            <input
              type="number"
              min={64}
              max={16384}
              step={64}
              value={maxTokens}
              onChange={(e) => setMaxTokens(Number(e.target.value))}
              disabled={!canManageAgents}
            />
          </label>
        </div>

        <div className={styles.field}>
          <span>Memory &amp; Privacy Controls</span>
          <label className={styles.toggleRow}>
            <span>Use Agency Knowledge &amp; FAQs</span>
            <input
              type="checkbox"
              checked={memoryConfig.agency_memory_enabled}
              disabled={!canManageAgents}
              onChange={(e) =>
                setMemoryConfig((prev) => ({ ...prev, agency_memory_enabled: e.target.checked }))
              }
            />
          </label>
          <label className={styles.toggleRow}>
            <span>Remember Customer Preferences &amp; Budget</span>
            <input
              type="checkbox"
              checked={memoryConfig.customer_memory_enabled}
              disabled={!canManageAgents}
              onChange={(e) =>
                setMemoryConfig((prev) => ({ ...prev, customer_memory_enabled: e.target.checked }))
              }
            />
          </label>
          <label className={styles.toggleRow}>
            <span>Retain Encrypted AI Conversation Transcripts</span>
            <input
              type="checkbox"
              checked={memoryConfig.transcript_retention_enabled}
              disabled={!canManageAgents}
              onChange={(e) =>
                setMemoryConfig((prev) => ({
                  ...prev,
                  transcript_retention_enabled: e.target.checked,
                }))
              }
            />
          </label>
          <label className={styles.toggleRow}>
            <span>Set as Default WhatsApp AI Agent</span>
            <input
              type="checkbox"
              checked={isDefaultWhatsapp}
              disabled={!canManageAgents}
              onChange={(e) => setIsDefaultWhatsapp(e.target.checked)}
            />
          </label>
        </div>

        <p className="muted" style={{ margin: 0, fontSize: "0.82rem" }}>
          Security boundary: NammaBhoomi AI agents have zero shell, SQL, filesystem, or browser tools.
          Only explicitly granted real estate skills below are exposed through the central Tool Gateway.
        </p>

        {canManageAgents && (
          <div className={styles.actions}>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Saving…" : agent ? "Save Agent Profile" : "Create Agent"}
            </button>
          </div>
        )}
      </form>

      {agent && (
        <div style={{ display: "grid", gap: 18 }}>
          {skillsCatalog.length > 0 && (
            <section className={styles.panelCard} aria-label="Granted Skills & Permissions">
              <div>
                <p className="kicker" style={{ margin: 0 }}>
                  TOOL GATEWAY PERMISSIONS
                </p>
                <h3 style={{ margin: "4px 0 0" }}>Granted Skills</h3>
                <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.84rem" }}>
                  Select which CRM skills this agent is permitted to invoke. High-risk actions require human approval by default.
                </p>
              </div>

              <div style={{ display: "grid", gap: 8 }}>
                {skillsCatalog.map((skill) => {
                  const st = skillState[skill.id] ?? { isEnabled: false, requireApprovalOverride: null };
                  const effectiveApproval =
                    st.requireApprovalOverride !== null ? st.requireApprovalOverride : skill.requires_approval;
                  return (
                    <div key={skill.id} className={styles.toggleRow}>
                      <div style={{ display: "grid", gap: 2 }}>
                        <strong>
                          {skill.name} <span className="muted">(v{skill.version})</span>
                        </strong>
                        <span className="muted" style={{ fontSize: "0.78rem" }}>
                          Risk: {skill.risk_level} · Perms: {skill.required_permissions.join(", ")}
                        </span>
                      </div>
                      <div className={styles.actions}>
                        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.78rem" }}>
                          <input
                            type="checkbox"
                            checked={effectiveApproval}
                            disabled={!canManageAgents || !st.isEnabled}
                            onChange={(e) =>
                              setSkillState((prev) => ({
                                ...prev,
                                [skill.id]: {
                                  isEnabled: st.isEnabled,
                                  requireApprovalOverride: e.target.checked,
                                },
                              }))
                            }
                          />
                          Approval
                        </label>
                        <input
                          type="checkbox"
                          aria-label={`Grant ${skill.name}`}
                          checked={st.isEnabled}
                          disabled={!canManageAgents}
                          onChange={(e) =>
                            setSkillState((prev) => ({
                              ...prev,
                              [skill.id]: {
                                isEnabled: e.target.checked,
                                requireApprovalOverride: st.requireApprovalOverride,
                              },
                            }))
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {canManageAgents && (
                <div className={styles.actions}>
                  <button
                    type="button"
                    className="btn small"
                    disabled={savingSkills}
                    onClick={() => void handleSaveSkills()}
                  >
                    {savingSkills ? "Saving Skills…" : "Save Skill Grants"}
                  </button>
                </div>
              )}
            </section>
          )}

          <section className={styles.panelCard} aria-label="Studio Test Sandbox">
          <div>
            <p className="kicker" style={{ margin: 0 }}>
              STUDIO SANDBOX
            </p>
            <h3 style={{ margin: "4px 0 0" }}>Test {agent.name}</h3>
            <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.84rem" }}>
              Runs against the native server-side runtime using your agency&apos;s configured instructions and approved model.
            </p>
          </div>

          <div className={styles.chatStream}>
            {testMessages.length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
                Send a sample buyer enquiry (e.g. &ldquo;Looking for a 3BHK in Indiranagar under 1.8 Cr&rdquo;) to test this agent.
              </p>
            ) : (
              testMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={msg.role === "user" ? styles.chatBubbleUser : styles.chatBubbleAssistant}
                >
                  <div>{msg.text}</div>
                  {msg.meta && <div className={styles.chatMeta}>{msg.meta}</div>}
                </div>
              ))
            )}
          </div>

          <form onSubmit={(e) => void handleTestSend(e)} style={{ display: "grid", gap: 10 }}>
            <label className={styles.field}>
              Test Message
              <textarea
                rows={3}
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder="Type a message to test the agent…"
                disabled={testing}
              />
            </label>
            <div className={styles.actions}>
              <button type="submit" className="btn small" disabled={testing || !testPrompt.trim()}>
                {testing ? "Thinking…" : "Send Test Message"}
              </button>
              {testConversationId && (
                <button
                  type="button"
                  className="btn small workspace-secondary"
                  onClick={() => {
                    setTestConversationId(undefined);
                    setTestMessages([]);
                  }}
                >
                  New Thread
                </button>
              )}
            </div>
          </form>
        </section>
        </div>
      )}
    </div>
  );
}
