"use client";

import { useState } from "react";
import type { AiApprovalRequest } from "@/lib/ai/types";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import styles from "./ai-studio.module.css";

export function ApprovalsClient({
  initialApprovals,
  canReview,
}: {
  initialApprovals: AiApprovalRequest[];
  canReview: boolean;
}) {
  const [approvals, setApprovals] = useState<AiApprovalRequest[]>(initialApprovals);
  const [draftPayloads, setDraftPayloads] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialApprovals.map((a) => [a.id, JSON.stringify(a.proposed_payload, null, 2)]),
    ),
  );
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/ai/approvals", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { approvals: AiApprovalRequest[] };
      setApprovals(data.approvals);
    }
  }

  async function submitDecision(
    approval: AiApprovalRequest,
    decision: "approve" | "modify_approve" | "reject",
  ) {
    setBusyId(approval.id);
    setError(null);

    let modifiedPayload: Record<string, unknown> | undefined;
    if (decision === "modify_approve") {
      try {
        modifiedPayload = JSON.parse(draftPayloads[approval.id] || "{}") as Record<
          string,
          unknown
        >;
      } catch {
        setError("Modified JSON payload is invalid.");
        setBusyId(null);
        return;
      }
    }

    try {
      const res = await fetch(`/api/ai/approvals/${approval.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          modifiedPayload,
          reviewNotes: notes[approval.id] || "",
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Unable to submit approval decision.");
      } else {
        await refresh();
      }
    } catch {
      setError("Network error while submitting decision.");
    } finally {
      setBusyId(null);
    }
  }

  const pending = approvals.filter((a) => a.status === "pending");
  const resolved = approvals.filter((a) => a.status !== "pending");

  return (
    <div className={styles.page}>
      {error && (
        <p className="notice" style={{ borderColor: "#dc2626", margin: 0 }}>
          {error}
        </p>
      )}

      <section className={styles.panelCard}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
          Pending Human Approvals ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            All high-risk AI actions, site visit confirmations, and sensitive messages have been reviewed.
          </p>
        ) : (
          <div className={styles.cardsGrid}>
            {pending.map((item) => (
              <article key={item.id} className={styles.agentCard}>
                <div className={styles.agentCardHeader}>
                  <div>
                    <strong style={{ display: "block" }}>{item.title}</strong>
                    <span className="muted" style={{ fontSize: "0.78rem" }}>
                      {item.skill_key} · {item.action_category}
                    </span>
                  </div>
                  <StatusBadge label="pending" tone="warn" />
                </div>

                {item.rationale && (
                  <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
                    {item.rationale}
                  </p>
                )}

                <label className={styles.field}>
                  Proposed Arguments (JSON)
                  <textarea
                    rows={5}
                    disabled={!canReview}
                    value={
                      draftPayloads[item.id] ?? JSON.stringify(item.proposed_payload, null, 2)
                    }
                    onChange={(e) =>
                      setDraftPayloads((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                  />
                </label>

                {canReview && (
                  <>
                    <label className={styles.field}>
                      Reviewer Notes
                      <input
                        value={notes[item.id] || ""}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Optional decision note"
                      />
                    </label>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className="btn small"
                        disabled={busyId === item.id}
                        onClick={() => submitDecision(item, "approve")}
                      >
                        Approve &amp; Execute
                      </button>
                      <button
                        type="button"
                        className="btn ghost small"
                        disabled={busyId === item.id}
                        onClick={() => submitDecision(item, "modify_approve")}
                      >
                        Modify &amp; Approve
                      </button>
                      <button
                        type="button"
                        className="btn ghost small"
                        disabled={busyId === item.id}
                        onClick={() => submitDecision(item, "reject")}
                      >
                        Reject
                      </button>
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={styles.panelCard}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Approval History ({resolved.length})</h2>
        {resolved.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No completed approval reviews yet.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--db-border, #e5e7eb)" }}>
                  <th style={{ padding: "8px 6px" }}>Action</th>
                  <th style={{ padding: "8px 6px" }}>Category</th>
                  <th style={{ padding: "8px 6px" }}>Decision</th>
                  <th style={{ padding: "8px 6px" }}>Notes</th>
                  <th style={{ padding: "8px 6px" }}>Reviewed</th>
                </tr>
              </thead>
              <tbody>
                {resolved.map((row) => (
                  <tr
                    key={row.id}
                    style={{ borderBottom: "1px solid var(--db-border, rgba(0,0,0,0.06))" }}
                  >
                    <td style={{ padding: "8px 6px" }}>{row.title}</td>
                    <td style={{ padding: "8px 6px" }}>{row.action_category}</td>
                    <td style={{ padding: "8px 6px" }}>
                      <StatusBadge
                        label={row.status}
                        tone={
                          row.status === "executed" || row.status === "approved"
                            ? "success"
                            : row.status === "rejected" || row.status === "failed"
                              ? "danger"
                              : "warn"
                        }
                      />
                    </td>
                    <td style={{ padding: "8px 6px" }}>{row.review_notes || "—"}</td>
                    <td style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                      {row.reviewed_at
                        ? new Date(row.reviewed_at).toLocaleString("en-IN")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
