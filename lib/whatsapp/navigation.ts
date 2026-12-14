import type { User } from "@/lib/db";
import { hasAgencyFeature } from "@/lib/features";

export type WhatsAppNavIcon = "leads" | "customers" | "activity" | "settings";

export type WhatsAppNavItem = {
  label: string;
  href: string;
  icon: WhatsAppNavIcon;
  titles: string[];
};

export type WhatsAppNavigationUser = Pick<User, "role"> & {
  agency_id?: string | null;
  agency_status?: string;
  agency_is_active?: boolean;
  features?: User["features"];
};

export type WhatsAppAccessSummary = {
  canAccessHub: boolean;
  canAccessContacts: boolean;
  canAccessInbox: boolean;
  canAccessTemplates: boolean;
  canManageIntegration: boolean;
  isSuperAdmin: boolean;
  navItems: WhatsAppNavItem[];
};

/**
 * Single source of truth for WhatsApp sidebar navigation and role-scoped link visibility.
 * Matches server-side WhatsApp route & API authorization checks:
 * - platform_settings.whatsapp_enabled must be enabled for agency workspaces
 * - agency must exist (agency_id), be approved, and have is_active !== false
 * - agency features.whatsapp must be enabled
 * - agency_admin sees Overview, Contacts, Inbox, Templates, and Integrations
 * - agent sees Overview, Contacts, Inbox, and Templates only
 * - super_admin sees platform WhatsApp governance link
 */
export function getWhatsAppAccessSummary({
  user,
  globalEnabled,
}: {
  user: WhatsAppNavigationUser;
  globalEnabled: boolean;
}): WhatsAppAccessSummary {
  if (user.role === "super_admin") {
    return {
      canAccessHub: false,
      canAccessContacts: false,
      canAccessInbox: false,
      canAccessTemplates: false,
      canManageIntegration: false,
      isSuperAdmin: true,
      navItems: [
        {
          label: "WhatsApp access",
          href: "/dashboard/settings/integrations/whatsapp",
          icon: "settings",
          titles: ["WhatsApp integration", "WhatsApp access"],
        },
      ],
    };
  }

  const agencyAllowed =
    globalEnabled &&
    Boolean(user.agency_id) &&
    user.agency_status === "approved" &&
    user.agency_is_active !== false &&
    hasAgencyFeature({ role: user.role, features: user.features }, "whatsapp");

  if (!agencyAllowed) {
    return {
      canAccessHub: false,
      canAccessContacts: false,
      canAccessInbox: false,
      canAccessTemplates: false,
      canManageIntegration: false,
      isSuperAdmin: false,
      navItems: [],
    };
  }

  const isAgencyAdmin = user.role === "agency_admin";
  const isStaff = isAgencyAdmin || user.role === "agent";
  if (!isStaff) {
    return {
      canAccessHub: false,
      canAccessContacts: false,
      canAccessInbox: false,
      canAccessTemplates: false,
      canManageIntegration: false,
      isSuperAdmin: false,
      navItems: [],
    };
  }

  const navItems: WhatsAppNavItem[] = [
    {
      label: "WhatsApp overview",
      href: "/dashboard/marketing/whatsapp",
      icon: "leads",
      titles: ["WhatsApp marketing", "WhatsApp overview"],
    },
    {
      label: "Contacts",
      href: "/dashboard/marketing/whatsapp/contacts",
      icon: "customers",
      titles: ["WhatsApp contacts", "Contacts"],
    },
    {
      label: "Inbox",
      href: "/dashboard/marketing/whatsapp/inbox",
      icon: "leads",
      titles: ["WhatsApp inbox", "Inbox"],
    },
    {
      label: "Templates",
      href: "/dashboard/marketing/whatsapp/templates",
      icon: "activity",
      titles: ["WhatsApp templates", "Templates"],
    },
    ...(isAgencyAdmin
      ? [
          {
            label: "Integrations",
            href: "/dashboard/settings/integrations/whatsapp",
            icon: "settings" as const,
            titles: ["WhatsApp integration", "Integrations"],
          },
        ]
      : []),
  ];

  return {
    canAccessHub: true,
    canAccessContacts: true,
    canAccessInbox: true,
    canAccessTemplates: true,
    canManageIntegration: isAgencyAdmin,
    isSuperAdmin: false,
    navItems,
  };
}
