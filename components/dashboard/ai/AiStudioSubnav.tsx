import Link from "next/link";
import styles from "./ai-studio.module.css";

export type AiStudioSection =
  | "overview"
  | "assistant"
  | "whatsapp"
  | "follow-ups"
  | "advanced"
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

export function AiStudioSubnav({
  active,
}: {
  active: AiStudioSection;
  canManageAgents?: boolean;
}) {
  const isAdvancedSubpage =
    active === "advanced" ||
    active === "agents" ||
    active === "builder" ||
    active === "skills" ||
    active === "knowledge" ||
    active === "memory" ||
    active === "routines" ||
    active === "approvals" ||
    active === "conversations" ||
    active === "usage" ||
    active === "settings";

  const links = [
    { id: "overview" as const, label: "AI Overview", href: "/dashboard/ai", isActive: active === "overview" },
    { id: "assistant" as const, label: "AI Assistant", href: "/dashboard/ai/assistant", isActive: active === "assistant" },
    { id: "whatsapp" as const, label: "WhatsApp Automation", href: "/dashboard/ai/whatsapp", isActive: active === "whatsapp" },
    { id: "follow-ups" as const, label: "Follow-ups & Approvals", href: "/dashboard/ai/follow-ups", isActive: active === "follow-ups" },
    { id: "advanced" as const, label: "Advanced Settings", href: "/dashboard/ai/advanced", isActive: isAdvancedSubpage },
  ];

  return (
    <nav className={styles.subnav} aria-label="AI Studio navigation">
      {links.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className={`${styles.subnavLink} ${item.isActive ? styles.subnavLinkActive : ""}`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
