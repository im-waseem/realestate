import Link from "next/link";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listGlobalAiSkills } from "@/lib/ai/skills/registry";

export const metadata: Metadata = {
  title: "AI Skills Registry | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiSkillsPage() {
  const { user } = await requireAiDashboardAccess();
  const canManageAgents = user.role === "agency_admin";
  const skills = await listGlobalAiSkills();

  return (
    <DashboardRouteShell user={user} title="AI Skills" currentPath="/dashboard/ai/skills" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">CONTROLLED SKILL REGISTRY</p>
              <h1 className={styles.title}>
                Real Estate <em>Skills.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Versioned, permission-governed CRM skills. Agents only receive skills explicitly granted in Agent Builder; unrestricted shell, SQL, filesystem, and browser tools are blocked.
              </p>
            </div>
            <div className={styles.actions}>
              <Link href="/dashboard/ai/agents" className="btn small">
                Configure Agent Grants →
              </Link>
            </div>
          </section>

          <AiStudioSubnav active="skills" canManageAgents={canManageAgents} />

          <div className={styles.cardsGrid}>
            {skills.map((skill) => {
              const inputProps = Object.keys(
                ((skill.input_schema as { properties?: Record<string, unknown> }).properties || {}),
              );
              return (
                <article key={skill.id} className={styles.agentCard}>
                  <div className={styles.agentCardHeader}>
                    <div>
                      <strong style={{ display: "block", fontSize: "1.02rem" }}>{skill.name}</strong>
                      <span className="muted" style={{ fontSize: "0.78rem" }}>
                        {skill.skill_key} · v{skill.version}
                      </span>
                    </div>
                    <StatusBadge
                      label={skill.risk_level}
                      tone={
                        skill.risk_level === "high"
                          ? "danger"
                          : skill.risk_level === "medium"
                            ? "warn"
                            : "success"
                      }
                    />
                  </div>

                  <p className="muted" style={{ margin: 0, fontSize: "0.86rem", lineHeight: 1.45 }}>
                    {skill.description}
                  </p>

                  <div className={styles.chipRow}>
                    {skill.requires_approval && (
                      <span className={`${styles.chip} ${styles.chipAccent}`}>Approval required</span>
                    )}
                    {skill.required_permissions.map((perm) => (
                      <span key={perm} className={styles.chip}>
                        {perm}
                      </span>
                    ))}
                  </div>

                  {inputProps.length > 0 && (
                    <p className="muted" style={{ margin: 0, fontSize: "0.78rem" }}>
                      Inputs: <code>{inputProps.join(", ")}</code>
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </main>
    </DashboardRouteShell>
  );
}
