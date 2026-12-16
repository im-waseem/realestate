import Link from "next/link";
import styles from "./ai-studio.module.css";

export function AiStudioSubnav({
  active,
  canManageAgents,
}: {
  active:
    | "overview"
    | "agents"
    | "builder"
    | "skills"
    | "knowledge"
    | "memory"
    | "routines"
    | "approvals"
    | "conversations"
    | "usage"
    | "settings";
  canManageAgents: boolean;
}) {
  const links = [
    { id: "overview" as const, label: "Overview", href: "/dashboard/ai" },
    { id: "agents" as const, label: "Agents", href: "/dashboard/ai/agents" },
    ...(canManageAgents
      ? [{ id: "builder" as const, label: "Agent Builder", href: "/dashboard/ai/agents/new" }]
      : []),
    { id: "skills" as const, label: "Skills", href: "/dashboard/ai/skills" },
    { id: "knowledge" as const, label: "Knowledge", href: "/dashboard/ai/knowledge" },
    { id: "memory" as const, label: "Memory", href: "/dashboard/ai/memory" },
    { id: "routines" as const, label: "Routines", href: "/dashboard/ai/routines" },
    { id: "approvals" as const, label: "Approvals", href: "/dashboard/ai/approvals" },
    { id: "conversations" as const, label: "Conversations", href: "/dashboard/ai/conversations" },
    { id: "usage" as const, label: "Usage & Credits", href: "/dashboard/ai/usage" },
    { id: "settings" as const, label: "Settings", href: "/dashboard/ai/settings" },
  ];

  return (
    <nav className={styles.subnav} aria-label="AI Studio navigation">
      {links.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className={`${styles.subnavLink} ${active === item.id ? styles.subnavLinkActive : ""}`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
