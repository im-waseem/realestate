"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import type { InboxConversationSummary } from "@/lib/whatsapp/inbox";
import type { WhatsAppConnectionSafe } from "@/lib/whatsapp/types";
import styles from "./ai-studio.module.css";

export function WhatsAppAutomationClient({
  initialConversations,
  connection,
  whatsappAgentName,
  whatsappAgentActive,
  canToggleAi,
}: {
  initialConversations: InboxConversationSummary[];
  connection: WhatsAppConnectionSafe | null;
  whatsappAgentName: string | null;
  whatsappAgentActive: boolean;
  canToggleAi: boolean;
}) {
  const [conversations, setConversations] = useState<InboxConversationSummary[]>(
    initialConversations,
  );
  const [filter, setFilter] = useState<"all" | "needs_human" | "paused">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handledCount = conversations.filter((c) => c.inboundCount > 0).length;
  const waitingForHumanCount = conversations.filter(
    (c) => c.contact.handoff_status === "needs_human",
  ).length;
  const pausedCount = conversations.filter((c) => Boolean(c.contact.ai_paused)).length;

  const visibleConversations = conversations.filter((c) => {
    if (filter === "needs_human") return c.contact.handoff_status === "needs_human";
    if (filter === "paused") return Boolean(c.contact.ai_paused);
    return true;
  });

  async function toggleContactAi(contactId: string, pause: boolean) {
    setBusyId(contactId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/marketing/whatsapp/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId,
          aiPaused: pause,
          ...(!pause ? { handoffStatus: "resolved" } : {}),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to update WhatsApp AI state.");

      setConversations((prev) =>
        prev.map((item) =>
          item.contact.id === contactId
            ? {
                ...item,
                contact: {
                  ...item.contact,
                  ai_paused: pause,
                  handoff_status: !pause ? "resolved" : item.contact.handoff_status,
                },
              }
            : item,
        ),
      );
      setNotice(pause ? "Paused AI auto-replies for this customer." : "Resumed AI auto-replies.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update conversation.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className={styles.page}>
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

      <section className={styles.statsGrid}>
        <article className={styles.statCard}>
          <span className={styles.statLabel}>WhatsApp Line</span>
          <strong style={{ fontSize: "1.12rem" }}>
            {connection?.connection_status === "connected" ? "Connected" : "Not Connected"}
          </strong>
          <span className="muted">
            {connection?.display_phone_number || "Connect in WhatsApp Integration"}
          </span>
        </article>

        <article className={styles.statCard}>
          <span className={styles.statLabel}>AI Auto-Replies</span>
          <strong style={{ fontSize: "1.12rem" }}>
            {whatsappAgentActive ? "Active" : "Paused / Off"}
          </strong>
          <span className="muted">
            {whatsappAgentName ? `Assistant: ${whatsappAgentName}` : "Assign in AI Assistant"}
          </span>
        </article>

        <article className={styles.statCard}>
          <span className={styles.statLabel}>Conversations Handled</span>
          <strong className={styles.statValue}>{handledCount}</strong>
          <span className="muted">Inbound customer WhatsApp threads</span>
        </article>

        <article className={styles.statCard}>
          <span className={styles.statLabel}>Waiting for Human</span>
          <strong className={styles.statValue}>{waitingForHumanCount}</strong>
          <span className="muted">{pausedCount} conversations paused</span>
        </article>
      </section>

      <section className={styles.panelCard}>
        <div className={styles.agentCardHeader}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.08rem" }}>
              24-Hour Messaging Window &amp; Approved Templates
            </h2>
            <p className="muted" style={{ margin: "6px 0 0", fontSize: "0.86rem", lineHeight: 1.55 }}>
              Meta allows free-form conversational AI replies only within <strong>24 hours</strong> of a customer&apos;s last inbound message. After 24 hours, automated follow-ups can only send Meta-approved message templates to customers who granted consent, and anyone replying <strong>STOP</strong> is blocked immediately.
            </p>
          </div>
          <div className={styles.actions}>
            <Link href="/dashboard/marketing/whatsapp/inbox" className="btn ghost small">
              Open Full Inbox →
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.panelCard}>
        <div className={styles.agentCardHeader}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Customer Conversations &amp; Handoff</h2>
          <div className={styles.tabBar} role="tablist" aria-label="Filter WhatsApp threads">
            <button
              type="button"
              className={`${styles.tabButton} ${filter === "all" ? styles.tabButtonActive : ""}`}
              onClick={() => setFilter("all")}
            >
              All ({conversations.length})
            </button>
            <button
              type="button"
              className={`${styles.tabButton} ${filter === "needs_human" ? styles.tabButtonActive : ""}`}
              onClick={() => setFilter("needs_human")}
            >
              Waiting for Human ({waitingForHumanCount})
            </button>
            <button
              type="button"
              className={`${styles.tabButton} ${filter === "paused" ? styles.tabButtonActive : ""}`}
              onClick={() => setFilter("paused")}
            >
              Paused ({pausedCount})
            </button>
          </div>
        </div>

        {visibleConversations.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No WhatsApp conversations match this filter.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {visibleConversations.map((item) => {
              const contact = item.contact;
              const isPaused = Boolean(contact.ai_paused);
              const needsHuman = contact.handoff_status === "needs_human";
              return (
                <div key={contact.id} className={styles.toggleRow}>
                  <div>
                    <strong style={{ display: "block", fontSize: "0.94rem" }}>
                      {contact.name || contact.phone_number}
                      {item.linkedLead ? ` · ${item.linkedLead.name} (${item.linkedLead.status})` : ""}
                    </strong>
                    <span className="muted" style={{ fontSize: "0.8rem" }}>
                      {contact.phone_number} · Inbound: {item.inboundCount} · Outbound: {item.outboundCount}
                      {contact.last_inbound_at
                        ? ` · Last message ${new Date(contact.last_inbound_at).toLocaleString("en-IN")}`
                        : ""}
                    </span>
                  </div>

                  <div className={styles.actions}>
                    {contact.opted_out && <StatusBadge label="Opted Out" tone="danger" />}
                    {needsHuman && <StatusBadge label="Needs Human" tone="warn" />}
                    <StatusBadge
                      label={isPaused ? "AI Paused" : "AI Ready"}
                      tone={isPaused ? "warn" : "success"}
                    />
                    {canToggleAi && !contact.opted_out && (
                      <button
                        type="button"
                        className="btn ghost small"
                        disabled={busyId === contact.id}
                        onClick={() => void toggleContactAi(contact.id, !isPaused)}
                      >
                        {isPaused ? "Resume AI" : "Pause AI"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
