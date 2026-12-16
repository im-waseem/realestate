"use client";

import { useState } from "react";
import type {
  AiAgencyEntitlement,
  AiAgent,
  AiAuditEvent,
  AiCreditLedgerEntry,
  AiJobQueueItem,
  AiPlanTier,
  AiSkill,
  AiUsageEvent,
} from "@/lib/ai/types";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import styles from "./ai-studio.module.css";

export function AdminAiControlPlaneClient({
  initialSkills,
  initialEntitlements,
  initialTransactions,
  initialUsageEvents,
  initialFailedJobs,
  initialAgents,
  initialAuditEvents,
  agencies,
}: {
  initialSkills: AiSkill[];
  initialEntitlements: AiAgencyEntitlement[];
  initialTransactions: AiCreditLedgerEntry[];
  initialUsageEvents: AiUsageEvent[];
  initialFailedJobs: AiJobQueueItem[];
  initialAgents: AiAgent[];
  initialAuditEvents: AiAuditEvent[];
  agencies: Array<{ id: string; name: string }>;
}) {
  const [skills, setSkills] = useState<AiSkill[]>(initialSkills);
  const [entitlements, setEntitlements] = useState<AiAgencyEntitlement[]>(initialEntitlements);
  const [transactions, setTransactions] = useState<AiCreditLedgerEntry[]>(initialTransactions);

  const [agencyId, setAgencyId] = useState(agencies[0]?.id || "");
  const [creditsAmount, setCreditsAmount] = useState(1000);
  const [monthlyAllowance, setMonthlyAllowance] = useState(1000);
  const [planTier, setPlanTier] = useState<AiPlanTier>("starter");
  const [txType, setTxType] = useState<"monthly_grant" | "admin_topup" | "refund" | "adjustment">(
    "monthly_grant",
  );
  const [description, setDescription] = useState("Monthly AI allowance grant");
  const [enforceLimit, setEnforceLimit] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshOverview() {
    const res = await fetch("/api/admin/ai/metering", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as {
        skills?: AiSkill[];
        entitlements?: AiAgencyEntitlement[];
        creditTransactions?: AiCreditLedgerEntry[];
      };
      if (json.skills) setSkills(json.skills);
      if (json.entitlements) setEntitlements(json.entitlements);
      if (json.creditTransactions) setTransactions(json.creditTransactions);
    }
  }

  async function allocateCredits(e: React.FormEvent) {
    e.preventDefault();
    if (!agencyId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/ai/metering", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "allocate_credits",
          agencyId,
          creditsAmount: Number(creditsAmount),
          txType,
          description,
          planTier,
          monthlyCreditAllowance: Number(monthlyAllowance),
          enforceCreditLimit: enforceLimit,
          isActive,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to allocate credits.");
      setNotice("Updated agency AI entitlement & allocated credits.");
      await refreshOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update agency credits.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSkill(skill: AiSkill, patch: { isEnabled?: boolean; requiresApproval?: boolean }) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/ai/metering", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_skill",
          skillId: skill.id,
          ...patch,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to update skill governance.");
      setNotice(`Updated global skill "${skill.name}".`);
      await refreshOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update skill.");
    } finally {
      setBusy(false);
    }
  }

  const agencyNameMap = new Map(agencies.map((a) => [a.id, a.name]));

  return (
    <div className={styles.page}>
      {notice && (
        <p className="notice" style={{ margin: 0 }}>
          {notice}
        </p>
      )}
      {error && (
        <p className="notice" style={{ borderColor: "#dc2626", margin: 0 }}>
          {error}
        </p>
      )}

      <div className={styles.splitLayout}>
        <form onSubmit={(e) => void allocateCredits(e)} className={styles.panelCard}>
          <div>
            <p className="kicker" style={{ margin: 0 }}>
              ENTITLEMENTS &amp; CREDIT ALLOCATION (NON-BILLING)
            </p>
            <h2 style={{ margin: "4px 0 0", fontSize: "1.1rem" }}>
              Manage Agency AI Credits &amp; Tiers
            </h2>
          </div>

          <div className={styles.formGrid}>
            <label className={styles.field}>
              Agency
              <select value={agencyId} onChange={(e) => setAgencyId(e.target.value)} required>
                {agencies.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              Plan Tier
              <select
                value={planTier}
                onChange={(e) => setPlanTier(e.target.value as AiPlanTier)}
              >
                <option value="free_trial">Free Trial</option>
                <option value="starter">Starter</option>
                <option value="growth">Growth</option>
                <option value="enterprise">Enterprise</option>
                <option value="custom">Custom</option>
              </select>
            </label>

            <label className={styles.field}>
              Transaction Type
              <select
                value={txType}
                onChange={(e) =>
                  setTxType(
                    e.target.value as "monthly_grant" | "admin_topup" | "refund" | "adjustment",
                  )
                }
              >
                <option value="monthly_grant">Monthly Grant</option>
                <option value="admin_topup">Admin Top-up</option>
                <option value="refund">Refund</option>
                <option value="adjustment">Adjustment</option>
              </select>
            </label>

            <label className={styles.field}>
              Credits to Allocate
              <input
                type="number"
                min={0}
                step={1}
                value={creditsAmount}
                onChange={(e) => setCreditsAmount(Number(e.target.value))}
              />
            </label>

            <label className={styles.field}>
              Monthly Credit Allowance
              <input
                type="number"
                min={0}
                step={1}
                value={monthlyAllowance}
                onChange={(e) => setMonthlyAllowance(Number(e.target.value))}
              />
            </label>

            <label className={styles.field}>
              Note
              <input value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
          </div>

          <div className={styles.formGrid}>
            <label className={styles.toggleRow}>
              <span>Enforce Credit Limit</span>
              <input
                type="checkbox"
                checked={enforceLimit}
                onChange={(e) => setEnforceLimit(e.target.checked)}
              />
            </label>
            <label className={styles.toggleRow}>
              <span>Entitlement Active</span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
            </label>
          </div>

          <button type="submit" className="btn small" disabled={busy || !agencyId}>
            {busy ? "Saving..." : "Save Entitlement & Allocate Credits"}
          </button>
        </form>

        <section className={styles.panelCard}>
          <div>
            <p className="kicker" style={{ margin: 0 }}>
              GLOBAL SKILL REGISTRY ({skills.length})
            </p>
            <h2 style={{ margin: "4px 0 0", fontSize: "1.1rem" }}>Platform Skill Governance</h2>
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            {skills.map((skill) => (
              <div key={skill.id} className={styles.toggleRow}>
                <div>
                  <strong style={{ display: "block", fontSize: "0.9rem" }}>{skill.name}</strong>
                  <span className="muted" style={{ fontSize: "0.78rem" }}>
                    {skill.skill_key} · v{skill.version} · risk: {skill.risk_level}
                  </span>
                </div>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={busy}
                    onClick={() =>
                      void toggleSkill(skill, { requiresApproval: !skill.requires_approval })
                    }
                  >
                    {skill.requires_approval ? "Approval On" : "Auto-Exec"}
                  </button>
                  <button
                    type="button"
                    className="btn small"
                    disabled={busy}
                    onClick={() => void toggleSkill(skill, { isEnabled: !skill.is_enabled })}
                  >
                    {skill.is_enabled ? "Enabled" : "Disabled"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className={styles.panelCard}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
          Agency Entitlements ({entitlements.length})
        </h2>
        {entitlements.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No agency entitlements provisioned yet.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--db-border, #e5e7eb)" }}>
                  <th style={{ padding: "8px 6px" }}>Agency</th>
                  <th style={{ padding: "8px 6px" }}>Plan Tier</th>
                  <th style={{ padding: "8px 6px" }}>Balance</th>
                  <th style={{ padding: "8px 6px" }}>Monthly Allowance</th>
                  <th style={{ padding: "8px 6px" }}>Limit Mode</th>
                  <th style={{ padding: "8px 6px" }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {entitlements.map((e) => (
                  <tr key={e.agency_id} style={{ borderBottom: "1px solid var(--db-border, rgba(0,0,0,0.06))" }}>
                    <td style={{ padding: "8px 6px" }}>{agencyNameMap.get(e.agency_id) || e.agency_id}</td>
                    <td style={{ padding: "8px 6px" }}>{e.plan_tier}</td>
                    <td style={{ padding: "8px 6px" }}>{Number(e.credit_balance).toFixed(2)}</td>
                    <td style={{ padding: "8px 6px" }}>{Number(e.monthly_credit_allowance).toFixed(2)}</td>
                    <td style={{ padding: "8px 6px" }}>{e.enforce_credit_limit ? "Hard Cap" : "Soft"}</td>
                    <td style={{ padding: "8px 6px" }}>
                      <StatusBadge label={e.is_active ? "Active" : "Suspended"} tone={e.is_active ? "success" : "danger"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className={styles.splitLayout}>
        <section className={styles.panelCard}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
            Credit Transactions ({transactions.length})
          </h2>
          {transactions.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No credit transactions yet.
            </p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {transactions.slice(0, 12).map((tx) => (
                <div key={tx.id} className={styles.toggleRow}>
                  <div>
                    <strong style={{ fontSize: "0.86rem" }}>
                      {agencyNameMap.get(tx.agency_id) || tx.agency_id} · {tx.tx_type}
                    </strong>
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      {tx.description}
                    </div>
                  </div>
                  <StatusBadge
                    label={`${Number(tx.amount) >= 0 ? "+" : ""}${Number(tx.amount).toFixed(2)}`}
                    tone={Number(tx.amount) >= 0 ? "success" : "neutral"}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={styles.panelCard}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
            Usage Reporting ({initialUsageEvents.length})
          </h2>
          {initialUsageEvents.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No AI usage events recorded yet.
            </p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {initialUsageEvents.slice(0, 12).map((u) => (
                <div key={u.id} className={styles.toggleRow}>
                  <div>
                    <strong style={{ fontSize: "0.86rem" }}>
                      {agencyNameMap.get(u.agency_id) || u.agency_id} · {u.model_key}
                    </strong>
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      {u.channel} · {u.total_tokens} tokens · ${Number(u.estimated_cost_usd).toFixed(4)}
                    </div>
                  </div>
                  <StatusBadge label={`-${Number(u.credits_charged).toFixed(2)} cr`} tone="neutral" />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className={styles.splitLayout}>
        <section className={styles.panelCard}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
            Failed Background Jobs ({initialFailedJobs.length})
          </h2>
          {initialFailedJobs.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Zero failed or dead-letter AI jobs.
            </p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {initialFailedJobs.map((j) => (
                <div key={j.id} className={styles.toggleRow}>
                  <div>
                    <strong style={{ fontSize: "0.86rem" }}>
                      {j.job_type} ({j.status})
                    </strong>
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      {j.last_error || "Execution error"}
                    </div>
                  </div>
                  <StatusBadge label={`${j.attempts}/${j.max_attempts}`} tone="danger" />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={styles.panelCard}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
            Agent Activity ({initialAgents.length})
          </h2>
          {initialAgents.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No AI agents deployed yet.
            </p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {initialAgents.slice(0, 10).map((a) => (
                <div key={a.id} className={styles.toggleRow}>
                  <div>
                    <strong style={{ fontSize: "0.86rem" }}>{a.name}</strong>
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      {agencyNameMap.get(a.agency_id) || a.agency_id} · {a.personality}
                    </div>
                  </div>
                  <StatusBadge
                    label={a.status}
                    tone={a.status === "active" ? "success" : "warn"}
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className={styles.panelCard}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
          Platform Audit Events ({initialAuditEvents.length})
        </h2>
        {initialAuditEvents.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No platform audit events recorded yet.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--db-border, #e5e7eb)" }}>
                  <th style={{ padding: "8px 6px" }}>Event</th>
                  <th style={{ padding: "8px 6px" }}>Agency</th>
                  <th style={{ padding: "8px 6px" }}>Tool</th>
                  <th style={{ padding: "8px 6px" }}>Decision</th>
                  <th style={{ padding: "8px 6px" }}>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {initialAuditEvents.slice(0, 25).map((evt) => (
                  <tr
                    key={evt.id}
                    style={{ borderBottom: "1px solid var(--db-border, rgba(0,0,0,0.06))" }}
                  >
                    <td style={{ padding: "8px 6px" }}>{evt.event_type}</td>
                    <td style={{ padding: "8px 6px" }}>
                      {evt.agency_id ? agencyNameMap.get(evt.agency_id) || evt.agency_id : "Platform"}
                    </td>
                    <td style={{ padding: "8px 6px" }}>
                      <code>{evt.tool_name}</code>
                    </td>
                    <td style={{ padding: "8px 6px" }}>
                      <StatusBadge
                        label={evt.decision || "log"}
                        tone={
                          evt.decision === "allow"
                            ? "success"
                            : evt.decision === "deny" || evt.decision === "error"
                              ? "danger"
                              : "warn"
                        }
                      />
                    </td>
                    <td style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                      {new Date(evt.created_at).toLocaleString("en-IN")}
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
