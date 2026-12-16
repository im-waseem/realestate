"use client";

import { useState } from "react";
import { INITIAL_REAL_ESTATE_ROUTINES } from "@/lib/ai/routines/presets";
import type { AiAgent, AiRoutine, AiRoutineRun } from "@/lib/ai/types";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import styles from "./ai-studio.module.css";

const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "UTC",
] as const;

export function RoutinesClient({
  initialRoutines,
  initialRuns,
  agents,
  canManage,
}: {
  initialRoutines: AiRoutine[];
  initialRuns: AiRoutineRun[];
  agents: AiAgent[];
  canManage: boolean;
}) {
  const [routines, setRoutines] = useState<AiRoutine[]>(initialRoutines);
  const [runs, setRuns] = useState<AiRoutineRun[]>(initialRuns);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [presetKey, setPresetKey] = useState<string>(INITIAL_REAL_ESTATE_ROUTINES[0].routineKey);
  const [name, setName] = useState<string>(INITIAL_REAL_ESTATE_ROUTINES[0].name);
  const [description, setDescription] = useState<string>(INITIAL_REAL_ESTATE_ROUTINES[0].description);
  const [agentId, setAgentId] = useState<string>(agents[0]?.id || "");
  const [triggerType, setTriggerType] = useState<"event" | "scheduled" | "recurring">(
    INITIAL_REAL_ESTATE_ROUTINES[0].triggerType,
  );
  const [eventName, setEventName] = useState<string>(
    INITIAL_REAL_ESTATE_ROUTINES[0].eventName || "lead.created",
  );
  const [cronExpression, setCronExpression] = useState<string>("0 10 * * *");
  const [scheduledAt, setScheduledAt] = useState<string>("");
  const [timezone, setTimezone] = useState<string>("Asia/Kolkata");
  const [templateName, setTemplateName] = useState<string>(
    String(INITIAL_REAL_ESTATE_ROUTINES[0].defaultConfig.templateName || ""),
  );

  function applyPreset(key: string) {
    setPresetKey(key);
    const preset = INITIAL_REAL_ESTATE_ROUTINES.find((p) => p.routineKey === key);
    if (!preset) return;
    setName(preset.name);
    setDescription(preset.description);
    setTriggerType(preset.triggerType);
    setEventName(preset.eventName || "lead.created");
    if (preset.cronExpression) setCronExpression(preset.cronExpression);
    setTemplateName(String(preset.defaultConfig.templateName || ""));
  }

  async function refreshState() {
    const res = await fetch("/api/ai/routines", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { routines: AiRoutine[]; runs: AiRoutineRun[] };
      setRoutines(data.routines);
      setRuns(data.runs);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !agentId) return;
    setBusyId("create");
    setError(null);
    setNotice(null);

    const preset = INITIAL_REAL_ESTATE_ROUTINES.find((p) => p.routineKey === presetKey);
    const config = {
      ...(preset?.defaultConfig || {}),
      ...(templateName.trim() ? { templateName: templateName.trim() } : {}),
    };

    try {
      const res = await fetch("/api/ai/routines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          routineKey: presetKey,
          name,
          description,
          triggerType,
          eventName: triggerType === "event" ? eventName : preset?.eventName || null,
          cronExpression: triggerType === "recurring" ? cronExpression : null,
          scheduledAt:
            triggerType === "scheduled" && scheduledAt
              ? new Date(scheduledAt).toISOString()
              : null,
          timezone,
          config,
        }),
      });
      const json = (await res.json()) as { routine?: AiRoutine; error?: string };
      if (!res.ok) {
        setError(json.error || "Unable to create routine.");
      } else {
        setNotice(`Routine "${json.routine?.name || name}" created.`);
        await refreshState();
      }
    } catch {
      setError("Network error while creating routine.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleStatus(routine: AiRoutine) {
    setBusyId(routine.id);
    setError(null);
    const nextStatus = routine.status === "active" ? "paused" : "active";
    try {
      const res = await fetch(`/api/ai/routines/${routine.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) setError(json.error || "Unable to update routine.");
      else await refreshState();
    } finally {
      setBusyId(null);
    }
  }

  async function runNow(routine: AiRoutine) {
    setBusyId(`run:${routine.id}`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/ai/routines/${routine.id}`, { method: "POST" });
      const json = (await res.json()) as { outcome?: { summary?: string }; error?: string };
      if (!res.ok) {
        setError(json.error || "Unable to run routine.");
      } else {
        setNotice(json.outcome?.summary || `Executed "${routine.name}".`);
        await refreshState();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className={styles.page}>
      {error && (
        <p className="notice" style={{ borderColor: "#dc2626", margin: 0 }}>
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" style={{ margin: 0 }}>
          {notice}
        </p>
      )}

      {canManage && (
        <form onSubmit={handleCreate} className={styles.panelCard}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Schedule or Enable a Routine</h2>
            <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.85rem" }}>
              Outreach routines automatically respect WhatsApp opt-out, granted consent purposes, approved templates, and the 24-hour customer service window.
            </p>
          </div>

          <div className={styles.formGrid}>
            <label className={styles.field}>
              Real Estate Blueprint
              <select value={presetKey} onChange={(e) => applyPreset(e.target.value)}>
                {INITIAL_REAL_ESTATE_ROUTINES.map((p) => (
                  <option key={p.routineKey} value={p.routineKey}>
                    {p.name} ({p.triggerType})
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              Assigned AI Agent
              <select value={agentId} onChange={(e) => setAgentId(e.target.value)} required>
                {agents.length === 0 && <option value="">No agents available</option>}
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.status})
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              Routine Name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={120}
              />
            </label>

            <label className={styles.field}>
              Trigger Type
              <select
                value={triggerType}
                onChange={(e) =>
                  setTriggerType(e.target.value as "event" | "scheduled" | "recurring")
                }
              >
                <option value="event">Event-based</option>
                <option value="recurring">Recurring (Cron)</option>
                <option value="scheduled">One-shot Scheduled</option>
              </select>
            </label>

            {triggerType === "event" && (
              <label className={styles.field}>
                CRM / WhatsApp Event
                <select value={eventName} onChange={(e) => setEventName(e.target.value)}>
                  <option value="lead.created">lead.created (New Enquiry)</option>
                  <option value="whatsapp.after_hours">whatsapp.after_hours (After Hours)</option>
                  <option value="agent.notify">agent.notify (Staff Alert)</option>
                </select>
              </label>
            )}

            {triggerType === "recurring" && (
              <label className={styles.field}>
                Cron Expression (5-field)
                <input
                  value={cronExpression}
                  onChange={(e) => setCronExpression(e.target.value)}
                  placeholder="0 10 * * *"
                  required
                />
              </label>
            )}

            {triggerType === "scheduled" && (
              <label className={styles.field}>
                Scheduled Run Time
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  required
                />
              </label>
            )}

            <label className={styles.field}>
              Agency Timezone
              <select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              Approved WhatsApp Template (if outside 24h)
              <input
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="site_visit_reminder"
              />
            </label>
          </div>

          <label className={styles.field}>
            Description
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={600}
            />
          </label>

          <div className={styles.actions}>
            <button
              type="submit"
              className="btn small"
              disabled={busyId === "create" || agents.length === 0}
            >
              {busyId === "create" ? "Creating..." : "Create Routine"}
            </button>
          </div>
        </form>
      )}

      <section className={styles.panelCard}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Configured Routines ({routines.length})</h2>
        {routines.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No automation routines configured yet.
          </p>
        ) : (
          <div className={styles.cardsGrid}>
            {routines.map((routine) => {
              const agent = agents.find((a) => a.id === routine.agent_id);
              return (
                <article key={routine.id} className={styles.agentCard}>
                  <div className={styles.agentCardHeader}>
                    <div>
                      <strong style={{ display: "block" }}>{routine.name}</strong>
                      <span className="muted" style={{ fontSize: "0.78rem" }}>
                        {agent?.name || "Agent"} · {routine.trigger_type} · {routine.timezone}
                      </span>
                    </div>
                    <StatusBadge
                      label={routine.status}
                      tone={routine.status === "active" ? "success" : "warn"}
                    />
                  </div>
                  <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
                    {routine.description || "Automated workflow routine"}
                  </p>
                  <div className={styles.chipRow}>
                    {routine.event_name && <span className={styles.chip}>{routine.event_name}</span>}
                    {routine.cron_expression && (
                      <span className={`${styles.chip} ${styles.chipAccent}`}>
                        {routine.cron_expression}
                      </span>
                    )}
                    {routine.failure_count > 0 && (
                      <span className={styles.chip}>Failures: {routine.failure_count}</span>
                    )}
                  </div>
                  {canManage && (
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className="btn ghost small"
                        disabled={busyId === routine.id}
                        onClick={() => toggleStatus(routine)}
                      >
                        {routine.status === "active" ? "Pause" : "Resume"}
                      </button>
                      <button
                        type="button"
                        className="btn small"
                        disabled={busyId === `run:${routine.id}` || routine.status !== "active"}
                        onClick={() => runNow(routine)}
                      >
                        {busyId === `run:${routine.id}` ? "Running..." : "Run Now"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className={styles.panelCard}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Execution History ({runs.length})</h2>
        {runs.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No routine executions recorded yet.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--db-border, #e5e7eb)" }}>
                  <th style={{ padding: "8px 6px" }}>Status</th>
                  <th style={{ padding: "8px 6px" }}>Source</th>
                  <th style={{ padding: "8px 6px" }}>Attempt</th>
                  <th style={{ padding: "8px 6px" }}>Summary / Error</th>
                  <th style={{ padding: "8px 6px" }}>Created</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr
                    key={run.id}
                    style={{ borderBottom: "1px solid var(--db-border, rgba(0,0,0,0.06))" }}
                  >
                    <td style={{ padding: "8px 6px" }}>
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
                    </td>
                    <td style={{ padding: "8px 6px" }}>{run.trigger_source}</td>
                    <td style={{ padding: "8px 6px" }}>{run.attempt}</td>
                    <td style={{ padding: "8px 6px" }}>
                      {run.error_message || run.summary || "Queued"}
                    </td>
                    <td style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                      {new Date(run.created_at).toLocaleString("en-IN")}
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
