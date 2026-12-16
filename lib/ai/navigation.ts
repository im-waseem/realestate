import type { User } from "@/lib/db";
import { hasAgencyFeature } from "@/lib/features";

export type AiNavItem = {
  label: string;
  href: string;
  icon: "overview" | "sparkles" | "plus" | "leads" | "settings" | "shield" | "document" | "customers" | "whatsapp";
};

export type AiNavigationUser = Pick<User, "role"> & {
  agency_id?: string | null;
  agency_status?: string;
  agency_is_active?: boolean;
  features?: User["features"];
};

export type AiAccessSummary = {
  canAccessStudio: boolean;
  canManageAgents: boolean;
  isSuperAdmin: boolean;
  navItems: AiNavItem[];
};

export function getAiAccessSummary({
  user,
  globalEnabled,
}: {
  user: AiNavigationUser;
  globalEnabled: boolean;
}): AiAccessSummary {
  if (user.role === "super_admin") {
    return {
      canAccessStudio: false,
      canManageAgents: false,
      isSuperAdmin: true,
      navItems: [
        {
          label: "AI Providers & Models",
          href: "/dashboard/admin/ai",
          icon: "sparkles",
        },
      ],
    };
  }

  const agencyAllowed =
    globalEnabled &&
    Boolean(user.agency_id) &&
    user.agency_status === "approved" &&
    user.agency_is_active !== false &&
    hasAgencyFeature({ role: user.role, features: user.features }, "ai_agents");

  if (!agencyAllowed) {
    return {
      canAccessStudio: false,
      canManageAgents: false,
      isSuperAdmin: false,
      navItems: [],
    };
  }

  const isAgencyAdmin = user.role === "agency_admin";
  const items: AiNavItem[] = [
    { label: "AI Overview", href: "/dashboard/ai", icon: "overview" },
    { label: "AI Assistant", href: "/dashboard/ai/assistant", icon: "sparkles" },
    { label: "WhatsApp Automation", href: "/dashboard/ai/whatsapp", icon: "whatsapp" },
    { label: "Follow-ups & Approvals", href: "/dashboard/ai/follow-ups", icon: "shield" },
  ];

  return {
    canAccessStudio: true,
    canManageAgents: isAgencyAdmin,
    isSuperAdmin: false,
    navItems: items,
  };
}
