"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { INITIAL_REAL_ESTATE_ROUTINES, type RoutinePreset } from "@/lib/ai/routines/presets";
import type { AiAgent, AiApprovalRequest, AiRoutine, AiRoutineRun } from "@/lib/ai/types";
import styles from "./ai-studio.module.css";

const CATEGORY_LABELS: Record<AiApprovalRequest["action_category"], string> = {
  booking_confirmation: "Booking / Site Visit Request",
  discount: "Discount Request",
  commercial_commitment: "Commercial Commitment",
  sensitive_message: "Sensitive Message",
  crm_record_change: "CRM Record Update",
};

export function FollowUpsApprovalsClient({
  initialTab,
  initialRoutines,
  initialRuns,
  initialApprovals,
  defaultAgentId,
  agents,
  canManage,
}: {
  initialTab: "follow-ups" | "approvals";
  initialRoutines: AiRoutine[];
  initialRuns: AiRoutineRun[];
  initialApprovals: AiApprovalRequest[];
  defaultAgentId: string | null;
  agents: AiAgent[];
  canManage: boolean;
}) {
  const [tab, setTab] = useState<"follow-ups" | "approvals">(initialTab);
  const [routines, setRoutines] = useState<AiRoutine[]>(initialRoutines);
  const [runs, setRuns] = useState<AiRoutineRun[]>(initialRuns);
  const [approvals, setApprovals] = useState<AiApprovalRequest[]>(initialApprovals);
  const [draftPayloads, setDraftPayloads] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialApprovals.map((a) => [a.id, JSON.stringify(a.proposed_payload, null, 2)]),
    ),
  );
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pendingApprovals = approvals.filter((a) => a.status === "pending");
  const resolvedApprovals = approvals.filter((a) => a.status !== "pending");

  async function refreshRoutines() {
    const res = await fetch("/api/ai/routines", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { routines: AiRoutine[]; runs: AiRoutineRun[] };
      setRoutines(data.routines);
      setRuns(data.runs);
    }
  }

  async function refreshApprovals() {
    const res = await fetch("/api/ai/approvals", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { approvals: AiApprovalRequest[] };
      setApprovals(data.approvals);
    }
  }

  async function enablePreset(preset: RoutinePreset) {
    if (!canManage || !defaultAgentId) return;
    setBusyId(`create:${preset.routineKey}`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/ai/routines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: defaultAgentId,
          routineKey: preset.routineKey,
          name: preset.name,
          description: preset.description,
          triggerType: preset.triggerType,
          eventName: preset.eventName,
          cronExpression: preset.cronExpression,
          timezone: "Asia/Kolkata",
          status: "active",
          config: preset.defaultConfig,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to enable follow-up.");
      setNotice(`Enabled "${preset.name}".`);
      await refreshRoutines();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enable follow-up.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleRoutine(routine: AiRoutine) {
    if (!canManage) return;
    setBusyId(routine.id);
    setError(null);
    setNotice(null);
    const nextStatus = routine.status === "active" ? "paused" : "active";
    try {
      const res = await fetch(`/api/ai/routines/${routine.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to update follow-up status.");
      setNotice(nextStatus === "active" ? `Enabled "${routine.name}".` : `Paused "${routine.name}".`);
      await refreshRoutines();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update follow-up.");
    } finally {
      setBusyId(null);
    }
  }

  async function runRoutineNow(routine: AiRoutine) {
    if (!canManage) return;
    setBusyId(`run:${routine.id}`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/ai/routines/${routine.id}`, { method: "POST" });
      const json = (await res.json()) as { outcome?: { summary?: string }; error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to run follow-up.");
      setNotice(json.outcome?.summary || `Ran "${routine.name}".`);
      await refreshRoutines();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run follow-up.");
    } finally {
      setBusyId(null);
    }
  }

  async function submitApprovalDecision(
    approval: AiApprovalRequest,
    decision: "approve" | "modify_approve" | "reject",
  ) {
    if (!canManage) return;
    setBusyId(approval.id);
    setError(null);
    setNotice(null);

    let modifiedPayload: Record<string, unknown> | undefined;
    if (decision === "modify_approve") {
      try {
        modifiedPayload = JSON.parse(draftPayloads[approval.id] || "{}") as Record<
          string,
          unknown
        >;
      } catch {
        setError("Edited details must be valid JSON.");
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
      if (!res.ok) throw new Error(json.error || "Unable to process approval decision.");
      setNotice(
        decision === "reject"
          ? `Rejected "${approval.title}".`
          : `Approved "${approval.title}".`,
      );
      await refreshApprovals();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit approval decision.");
    } finally {
      setBusyId(null);
    }
  }

  const matchedRoutineByKey = new Map(
    routines.filter((r) => r.routine_key).map((r) => [r.routine_key, r]),
  );

  return (
    <div className={styles.page}>
      <div className={styles.tabBar} role="tablist" aria-label="Follow-ups and Approvals">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "follow-ups"}
          className={`${styles.tabButton} ${tab === "follow-ups" ? styles.tabButtonActive : ""}`}
          onClick={() => setTab("follow-ups")}
        >
          Follow-ups ({routines.filter((r) => r.status === "active").length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "approvals"}
          className={`${styles.tabButton} ${tab === "approvals" ? styles.tabButtonActive : ""}`}
          onClick={() => setTab("approvals")}
        >
          Needs Your Approval ({pendingApprovals.length})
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

      {tab === "follow-ups" && (
        <div className={styles.page}>
          <section className={styles.panelCard}>
            <div>
              <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Automated Customer Follow-ups</h2>
              <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.85rem" }}>
                Turn on automated check-ins and reminders. All customer WhatsApp messages respect consent and opt-outs.
              </p>
            </div>

            <div className={styles.cardsGrid}>
              {INITIAL_REAL_ESTATE_ROUTINES.map((preset) => {
                const activeRoutine = matchedRoutineByKey.get(preset.routineKey);
                const isActive = activeRoutine?.status === "active";
                const agentName = activeRoutine
                  ? agents.find((a) => a.id === activeRoutine.agent_id)?.name || "Assistant"
                  : null;

                return (
                  <article key={preset.routineKey} className={styles.agentCard}>
                    <div className={styles.agentCardHeader}>
                      <div>
                        <strong style={{ display: "block" }}>{preset.name}</strong>
                        <span className="muted" style={{ fontSize: "0.78rem" }}>
                          {preset.triggerType === "recurring"
                            ? "Daily schedule (IST)"
                            : "Automatic trigger"}
                          {agentName ? ` · ${agentName}` : ""}
                        </span>
                      </div>
                      <StatusBadge
                        label={activeRoutine ? (isActive ? "On" : "Paused") : "Off"}
                        tone={isActive ? "success" : "neutral"}
                      />
                    </div>

                    <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
                      {preset.description}
                    </p>

                    {canManage && (
                      <div className={styles.actions}>
                        {!activeRoutine ? (
                          <button
                            type="button"
                            className="btn small"
                            disabled={!defaultAgentId || busyId === `create:${preset.routineKey}`}
                            onClick={() => void enablePreset(preset)}
                          >
                            {busyId === `create:${preset.routineKey}` ? "Enabling..." : "Enable"}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn ghost small"
                              disabled={busyId === activeRoutine.id}
                              onClick={() => void toggleRoutine(activeRoutine)}
                            >
                              {isActive ? "Pause" : "Resume"}
                            </button>
                            <button
                              type="button"
                              className="btn small"
                              disabled={!isActive || busyId === `run:${activeRoutine.id}`}
                              onClick={() => void runRoutineNow(activeRoutine)}
                            >
                              {busyId === `run:${activeRoutine.id}` ? "Running..." : "Run Now"}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {runs.length > 0 && (
            <section className={styles.panelCard}>
              <h2 style={{ margin: 0, fontSize: "1.08rem" }}>Recent Follow-up Activity</h2>
              <div style={{ display: "grid", gap: 8 }}>
                {runs.slice(0, 10).map((run) => (
                  <div key={run.id} className={styles.toggleRow}>
                    <div>
                      <strong style={{ fontSize: "0.88rem" }}>
                        {run.summary || run.error_message || "Follow-up task"}
                      </strong>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>
                        {new Date(run.created_at).toLocaleString("en-IN")}
                      </div>
                    </div>
                    <StatusBadge
                      label={run.status}
                      tone={
                        run.status === "completed"
                          ? "success"
                          : run.status === "failed"
                            ? "danger"
                            : "warn"
                      }
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === "approvals" && (
        <div className={styles.page}>
          {!canManage && (
            <p className="notice" style={{ margin: 0 }}>
              Only your agency administrator can approve or reject sensitive AI actions.
            </p>
          )}

          <section className={styles.panelCard}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
              Needs Your Approval ({pendingApprovals.length})
            </h2>
            {pendingApprovals.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                Nothing is waiting for approval right now. Site visit requests, commercial commitments, discounts, and sensitive actions appear here before they happen.
              </p>
            ) : (
              <div className={styles.cardsGrid}>
                {pendingApprovals.map((item) => (
                  <article key={item.id} className={styles.agentCard}>
                    <div className={styles.agentCardHeader}>
                      <div>
                        <strong style={{ display: "block" }}>{item.title}</strong>
                        <span className="muted" style={{ fontSize: "0.78rem" }}>
                          {CATEGORY_LABELS[item.action_category] || item.action_category}
                        </span>
                      </div>
                      <StatusBadge label="Needs Approval" tone="warn" />
                    </div>

                    {item.rationale && (
                      <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
                        {item.rationale}
                      </p>
                    )}

                    <label className={styles.field}>
                      Proposed Details
                      <textarea
                        rows={4}
                        disabled={!canManage}
                        value={
                          draftPayloads[item.id] ??
                          JSON.stringify(item.proposed_payload, null, 2)
                        }
                        onChange={(e) =>
                          setDraftPayloads((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                      />
                    </label>

                    {canManage && (
                      <>
                        <label className={styles.field}>
                          Reviewer Note (optional)
                          <input
                            value={notes[item.id] || ""}
                            onChange={(e) =>
                              setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Note for team audit log"
                          />
                        </label>
                        <div className={styles.actions}>
                          <button
                            type="button"
                            className="btn small"
                            disabled={busyId === item.id}
                            onClick={() => void submitApprovalDecision(item, "approve")}
                          >
                            Approve &amp; Execute
                          </button>
                          <button
                            type="button"
                            className="btn ghost small"
                            disabled={busyId === item.id}
                            onClick={() => void submitApprovalDecision(item, "modify_approve")}
                          >
                            Modify &amp; Approve
                          </button>
                          <button
                            type="button"
                            className="btn ghost small"
                            disabled={busyId === item.id}
                            onClick={() => void submitApprovalDecision(item, "reject")}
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

          {resolvedApprovals.length > 0 && (
            <section className={styles.panelCard}>
              <h2 style={{ margin: 0, fontSize: "1.08rem" }}>
                Past Decisions ({resolvedApprovals.length})
              </h2>
              <div style={{ display: "grid", gap: 8 }}>
                {resolvedApprovals.slice(0, 15).map((row) => (
                  <div key={row.id} className={styles.toggleRow}>
                    <div>
                      <strong style={{ fontSize: "0.9rem" }}>{row.title}</strong>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>
                        {CATEGORY_LABELS[row.action_category]}
                        {row.review_notes ? ` · "${row.review_notes}"` : ""}
                      </div>
                    </div>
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
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
