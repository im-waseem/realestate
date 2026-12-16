"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useToast } from "@/components/dashboard/toaster";
import type { InboxConversationSummary } from "@/lib/whatsapp/inbox";
import type { WhatsAppConnectionSafe, WhatsAppMessage } from "@/lib/whatsapp/types";
import styles from "./whatsapp-marketing.module.css";

type InboxDetailPayload = {
  contact: InboxConversationSummary["contact"];
  messages: WhatsAppMessage[];
  connections: WhatsAppConnectionSafe[];
  staff: Array<{ id: string; name: string; role: string }>;
  linkedLead: {
    id: string;
    name: string;
    status: string;
    requirements: string;
    assigned_to: string | null;
  } | null;
};

function formatLabel(raw: string) {
  return raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function handoffTone(status: string) {
  if (status === "needs_human") return styles.pillWarn;
  if (status === "assigned") return styles.pillInfo;
  if (status === "resolved") return styles.pillSuccess;
  return styles.pill;
}

function describePrivacyMetadata(msg: WhatsAppMessage): string {
  const meta = (msg.content_metadata || {}) as Record<string, unknown>;
  if (msg.message_type === "template") {
    return msg.template_name ? `Template: ${msg.template_name}` : "Outbound WhatsApp template";
  }
  if (meta.opt_out_detected) {
    return "Customer sent opt-out / STOP signal (chat body intentionally redacted)";
  }
  if (meta.has_media) {
    return `Media message (${String(meta.media_mime_type || msg.message_type)}) — attachment metadata only`;
  }
  const chars = typeof meta.char_count === "number" ? meta.char_count : 0;
  return `${formatLabel(msg.direction)} ${msg.message_type} (${chars} chars · content minimized for privacy)`;
}

export function WhatsAppInboxClient({
  initialConversations,
  initialConnections,
  initialStaff,
  initialNeedsHumanCount,
  initialDetail,
  currentUserId,
  isAgencyAdmin,
  agencyName,
}: {
  initialConversations: InboxConversationSummary[];
  initialConnections: WhatsAppConnectionSafe[];
  initialStaff: Array<{ id: string; name: string; role: string }>;
  initialNeedsHumanCount: number;
  initialDetail: InboxDetailPayload | null;
  currentUserId: string;
  isAgencyAdmin: boolean;
  agencyName: string;
}) {
  const toast = useToast();
  const [conversations, setConversations] = useState(initialConversations);
  const [connections] = useState(initialConnections);
  const [staff] = useState(initialStaff);
  const [needsHumanCount, setNeedsHumanCount] = useState(initialNeedsHumanCount);
  const [detail, setDetail] = useState<InboxDetailPayload | null>(initialDetail);

  const [connectionFilter, setConnectionFilter] = useState("");
  const [handoffFilter, setHandoffFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async (contactId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/marketing/whatsapp/inbox?contactId=${encodeURIComponent(contactId)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as InboxDetailPayload & { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to open conversation.");
      setDetail(json);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to load conversation.");
    } finally {
      setBusy(false);
    }
  }, []);

  const reloadList = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (connectionFilter) params.set("connectionId", connectionFilter);
      if (handoffFilter !== "all") params.set("handoffStatus", handoffFilter);
      if (assigneeFilter) params.set("assignedTo", assigneeFilter);
      if (searchFilter.trim()) params.set("search", searchFilter.trim());

      const res = await fetch(`/api/marketing/whatsapp/inbox?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        conversations?: InboxConversationSummary[];
        needsHumanCount?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Unable to load WhatsApp inbox.");
      const list = json.conversations || [];
      setConversations(list);
      setNeedsHumanCount(json.needsHumanCount ?? 0);
      if (detail?.contact.id) {
        const stillExists = list.find((c) => c.contact.id === detail.contact.id);
        if (stillExists) {
          await loadDetail(stillExists.contact.id);
        } else {
          setDetail(list[0] ? detail : null);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to load inbox.");
    } finally {
      setBusy(false);
    }
  }, [assigneeFilter, connectionFilter, detail, handoffFilter, loadDetail, searchFilter]);

  const handleHandoffUpdate = async (patch: {
    assignedTo?: string | null;
    handoffStatus?: "none" | "needs_human" | "assigned" | "resolved";
    createLeadIfMissing?: boolean;
    aiPaused?: boolean;
  }) => {
    if (!detail) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/marketing/whatsapp/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: detail.contact.id,
          ...patch,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to update conversation handoff.");
      await reloadList();
      await loadDetail(detail.contact.id);
      toast("Conversation handoff & assignment updated.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Handoff update failed.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const connMap = new Map(connections.map((c) => [c.id, c]));

  return (
    <div className={styles.page}>
      <section className={`panel ${styles.header}`}>
        <div>
          <p className="kicker">WHATSAPP WORKSPACE · PRIVACY-AWARE INBOX</p>
          <h1 className={styles.title}>
            Agency WhatsApp <em>inbox.</em>
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            {agencyName} · Review incoming webhook activity, link CRM enquiries, and assign teammates for human handoff.
          </p>
        </div>
        <div className={styles.actions}>
          <span className={`${styles.pill} ${needsHumanCount > 0 ? styles.pillWarn : styles.pillSuccess}`}>
            {needsHumanCount} awaiting human follow-up
          </span>
        </div>
      </section>

      <nav aria-label="WhatsApp Workspace Sections" className={styles.subnav}>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp">
          Overview
        </Link>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp/contacts">
          Contacts &amp; Consent
        </Link>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp/templates">
          Meta Templates
        </Link>
        <Link className={`${styles.subnavLink} ${styles.subnavLinkActive}`} href="/dashboard/marketing/whatsapp/inbox">
          Agency Inbox
        </Link>
        {isAgencyAdmin && (
          <Link className={styles.subnavLink} href="/dashboard/settings/integrations/whatsapp">
            Meta Connection Settings
          </Link>
        )}
      </nav>

      <div className={styles.bannerWarn}>
        <strong>Privacy-aware conversation storage active</strong>
        <p style={{ margin: "4px 0 0" }}>
          Customer message bodies and private media are intentionally not stored in NammaBhoomi databases. This inbox
          displays structured direction, character counts, media MIME indicators, opt-out signals, and CRM handoff status.
        </p>
      </div>

      {errorMsg && (
        <div className={styles.bannerError} role="alert">
          <span>{errorMsg}</span>
          <button type="button" className="btn small workspace-secondary" onClick={() => setErrorMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      <section className={`panel ${styles.filterPanel}`}>
        <div className={styles.filterGrid}>
          <label>
            Agency WhatsApp number
            <select value={connectionFilter} onChange={(e) => setConnectionFilter(e.target.value)}>
              <option value="">All agency numbers</option>
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.display_phone_number || c.phone_number_id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Handoff state
            <select value={handoffFilter} onChange={(e) => setHandoffFilter(e.target.value)}>
              <option value="all">All conversations</option>
              <option value="needs_human">Needs human follow-up</option>
              <option value="assigned">Assigned to agent</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>
          <label>
            Assigned teammate
            <select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)}>
              <option value="">Anyone</option>
              {staff.map((member) => (
                <option key={member.id} value={member.id}>{member.name}</option>
              ))}
            </select>
          </label>
          <label>
            Search contact / phone
            <input value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)} placeholder="Name or +91..." />
          </label>
          <button type="button" className="btn small" disabled={busy} onClick={() => void reloadList()}>
            Filter inbox
          </button>
        </div>
      </section>

      <div className={styles.splitLayout}>
        <section className="panel" style={{ overflow: "hidden" }}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Contact</th>
                  <th>Receiving Number</th>
                  <th>Latest Signal</th>
                  <th>Handoff / Assignee</th>
                </tr>
              </thead>
              <tbody>
                {conversations.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: "center", padding: "28px" }}>
                      No WhatsApp conversation events recorded yet for this agency.
                    </td>
                  </tr>
                ) : (
                  conversations.map((item) => (
                    <tr
                      key={item.contact.id}
                      className={styles.tableRowClickable}
                      onClick={() => void loadDetail(item.contact.id)}
                    >
                      <td>
                        <strong>{item.contact.name || item.contact.phone_number}</strong>
                        <div className="muted" style={{ fontSize: "0.82rem" }}>
                          {item.contact.phone_number}
                        </div>
                        {item.contact.opted_out && (
                          <span className={`${styles.pill} ${styles.pillDanger}`}>Opted Out</span>
                        )}
                      </td>
                      <td style={{ fontSize: "0.84rem" }}>
                        {item.connection?.display_phone_number || item.connection?.phone_number_id || "—"}
                      </td>
                      <td style={{ fontSize: "0.82rem" }}>
                        {item.latestMessage ? (
                          <>
                            <div>
                              {item.latestMessage.direction === "inbound" ? "Inbound reply" : "Outbound"} ·{" "}
                              {item.latestMessage.message_type}
                            </div>
                            <div className="muted">
                              {item.inboundCount} in / {item.outboundCount} out
                            </div>
                          </>
                        ) : (
                          <span className="muted">Handoff queued</span>
                        )}
                      </td>
                      <td>
                        <span className={`${styles.pill} ${handoffTone(item.contact.handoff_status || "none")}`}>
                          {formatLabel(item.contact.handoff_status || "none")}
                        </span>
                        <div className="muted" style={{ fontSize: "0.82rem", marginTop: "4px" }}>
                          {item.assigneeName || "Unassigned"}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className={`panel ${styles.drawerCard}`} aria-label="Conversation Details and Human Handoff">
          {!detail ? (
            <p className="muted" style={{ margin: 0 }}>
              Select a conversation to view webhook activity metadata, assign a teammate, and link a CRM enquiry.
            </p>
          ) : (
            <>
              <div>
                <p className="kicker">HUMAN HANDOFF &amp; CRM LINK</p>
                <h2 style={{ margin: "2px 0" }}>{detail.contact.name}</h2>
                <p className="muted" style={{ margin: 0 }}>
                  {detail.contact.phone_number} · {formatLabel(detail.contact.customer_type)}
                </p>
              </div>

              {detail.linkedLead ? (
                <div className={styles.messageItem}>
                  <strong>Linked CRM Enquiry ({formatLabel(detail.linkedLead.status)})</strong>
                  <span className="muted" style={{ fontSize: "0.84rem" }}>
                    {detail.linkedLead.requirements}
                  </span>
                  <Link className="btn small workspace-secondary" href="/dashboard#leads">
                    View in CRM Enquiries
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn small workspace-secondary"
                  disabled={busy}
                  onClick={() => void handleHandoffUpdate({ createLeadIfMissing: true })}
                >
                  Create &amp; link CRM enquiry
                </button>
              )}

              <div className={styles.stackSm}>
                <label>
                  Assign agency teammate
                  <select
                    disabled={busy}
                    value={detail.contact.assigned_to || ""}
                    onChange={(e) =>
                      void handleHandoffUpdate({
                        assignedTo: e.target.value || null,
                      })
                    }
                  >
                    <option value="">Unassigned</option>
                    {staff
                      .filter((member) => isAgencyAdmin || member.id === currentUserId || member.id === detail.contact.assigned_to)
                      .map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name} ({formatLabel(member.role)})
                        </option>
                      ))}
                  </select>
                </label>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {!detail.contact.assigned_to && (
                    <button
                      type="button"
                      className="btn small workspace-secondary"
                      disabled={busy}
                      onClick={() => void handleHandoffUpdate({ assignedTo: currentUserId, handoffStatus: "assigned" })}
                    >
                      Claim conversation
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn small"
                    disabled={busy}
                    onClick={() => void handleHandoffUpdate({ handoffStatus: "resolved", aiPaused: false })}
                  >
                    Mark human handoff resolved
                  </button>
                  <button
                    type="button"
                    className="btn small workspace-secondary"
                    disabled={busy}
                    onClick={() => void handleHandoffUpdate({ aiPaused: !detail.contact.ai_paused })}
                  >
                    {detail.contact.ai_paused ? "Resume AI Replies" : "Pause AI Replies"}
                  </button>
                </div>
              </div>

              <div className={styles.stackSm} style={{ borderTop: "1px solid var(--nb-border)", paddingTop: "12px" }}>
                <strong style={{ fontSize: "0.9rem" }}>Recent metadata timeline</strong>
                {detail.messages.length === 0 ? (
                  <p className="muted" style={{ margin: 0 }}>No message events recorded.</p>
                ) : (
                  detail.messages.map((msg) => {
                    const conn = connMap.get(msg.connection_id);
                    return (
                      <div key={msg.id} className={styles.messageItem}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                          <strong>{msg.direction === "inbound" ? "Customer → Agency" : "Agency → Customer"}</strong>
                          <span className={styles.pill}>{formatLabel(msg.delivery_status)}</span>
                        </div>
                        <div style={{ fontSize: "0.86rem" }}>{describePrivacyMetadata(msg)}</div>
                        <div className="muted" style={{ fontSize: "0.78rem" }}>
                          {conn?.display_phone_number || msg.connection_id} ·{" "}
                          {new Date(msg.received_at || msg.sent_at || msg.created_at).toLocaleString("en-IN")}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
