"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AGENT_PERSONALITY_PRESETS,
  getAvatarSymbol,
  type AiAgent,
  type AiModelWithProvider,
} from "@/lib/ai/types";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import styles from "./ai-studio.module.css";

export function AgentListClient({
  initialAgents,
  models,
  canManageAgents,
}: {
  initialAgents: AiAgent[];
  models: AiModelWithProvider[];
  canManageAgents: boolean;
}) {
  const [agents, setAgents] = useState<AiAgent[]>(initialAgents);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused" | "draft">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const modelMap = new Map(models.map((m) => [m.id, m]));

  const filtered = agents.filter((agent) => {
    if (statusFilter === "all") return agent.status !== "archived";
    return agent.status === statusFilter;
  });

  async function toggleStatus(agent: AiAgent) {
    if (!canManageAgents) return;
    const nextStatus = agent.status === "active" ? "paused" : "active";
    setBusyId(agent.id);
    setError(null);
    try {
      const res = await fetch(`/api/ai/agents/${encodeURIComponent(agent.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as { agent?: AiAgent; error?: string };
      if (!res.ok || !json.agent) {
        throw new Error(json.error || "Unable to update agent status.");
      }
      setAgents((prev) => prev.map((row) => (row.id === agent.id ? json.agent! : row)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update agent status.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.actions} style={{ justifyContent: "space-between" }}>
        <div className={styles.subnav} role="tablist" aria-label="Filter agents by status">
          {(["all", "active", "paused", "draft"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              className={`${styles.subnavLink} ${statusFilter === tab ? styles.subnavLinkActive : ""}`}
              onClick={() => setStatusFilter(tab)}
            >
              {tab[0]!.toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>
        {canManageAgents && (
          <Link href="/dashboard/ai/agents/new" className="btn small">
            + Create AI Agent
          </Link>
        )}
      </div>

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      {filtered.length === 0 ? (
        <section className={styles.panelCard}>
          <p className="muted" style={{ margin: 0 }}>
            No AI agents match this filter yet.
            {canManageAgents ? " Create your first agency AI agent in Agent Builder." : ""}
          </p>
        </section>
      ) : (
        <div className={styles.cardsGrid}>
          {filtered.map((agent) => {
            const model = agent.model_id ? modelMap.get(agent.model_id) : null;
            const personalityLabel =
              AGENT_PERSONALITY_PRESETS.find((p) => p.id === agent.personality)?.label ?? agent.personality;

            return (
              <article key={agent.id} className={styles.agentCard}>
                <div className={styles.agentCardHeader}>
                  <div className={styles.agentIdentity}>
                    <div className={styles.avatarBadge} aria-hidden="true">
                      {getAvatarSymbol(agent.avatar)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: "block", fontSize: "1.02rem" }}>{agent.name}</strong>
                      <span className="muted" style={{ fontSize: "0.82rem" }}>
                        {personalityLabel}
                      </span>
                    </div>
                  </div>
                  <StatusBadge
                    label={agent.status}
                    tone={agent.status === "active" ? "success" : agent.status === "paused" ? "warn" : "neutral"}
                  />
                </div>

                <p className="muted" style={{ margin: 0, fontSize: "0.86rem", lineHeight: 1.45 }}>
                  {agent.system_instructions
                    ? agent.system_instructions.slice(0, 140) + (agent.system_instructions.length > 140 ? "…" : "")
                    : "No custom instructions added yet."}
                </p>

                <div className={styles.chipRow}>
                  <span className={`${styles.chip} ${styles.chipAccent}`}>
                    {model ? model.display_name : "Platform default model"}
                  </span>
                  {agent.language_preferences.map((lang) => (
                    <span key={lang} className={styles.chip}>
                      {lang.toUpperCase()}
                    </span>
                  ))}
                  {agent.is_default_whatsapp && (
                    <span className={`${styles.chip} ${styles.chipAccent}`}>Default WhatsApp</span>
                  )}
                </div>

                <div className={styles.actions} style={{ justifyContent: "space-between", paddingTop: 4 }}>
                  <div className={styles.actions}>
                    <Link href={`/dashboard/ai/agents/${agent.id}`} className="btn small workspace-secondary">
                      {canManageAgents ? "Configure" : "View"}
                    </Link>
                    <Link
                      href={`/dashboard/ai/conversations?agentId=${encodeURIComponent(agent.id)}`}
                      className="btn small workspace-secondary"
                    >
                      Test Chat
                    </Link>
                  </div>

                  {canManageAgents && (
                    <button
                      type="button"
                      className="btn small"
                      disabled={busyId === agent.id}
                      onClick={() => void toggleStatus(agent)}
                    >
                      {busyId === agent.id
                        ? "Saving…"
                        : agent.status === "active"
                          ? "Pause"
                          : "Activate"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
