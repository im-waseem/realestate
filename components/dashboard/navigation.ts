import type { UiIconName } from "@/components/ui-icon";
import { getAiAccessSummary, type AiNavigationUser } from "@/lib/ai/navigation";
import { hasAgencyFeature, type AgencyFeatures } from "@/lib/features";
import { getWhatsAppAccessSummary, type WhatsAppNavigationUser } from "@/lib/whatsapp/navigation";

export type NavItem = {
  label: string;
  href: string;
  icon: UiIconName;
  badge?: number;
  matchPrefixes?: string[];
};

export type NavGroup = {
  label: string;
  items: NavItem[];
  collapsible?: boolean;
  dropdownLabel?: string;
  dropdownIcon?: UiIconName;
  defaultOpen?: boolean;
};

export type DashboardNavigationUser = {
  role: "super_admin" | "agency_admin" | "agent";
  agency_is_active?: boolean;
  features?: AgencyFeatures;
} & WhatsAppNavigationUser &
  AiNavigationUser;

function whatsappItemIcon(href: string): UiIconName {
  if (href.endsWith("/contacts")) return "customers";
  if (href.endsWith("/inbox")) return "leads";
  if (href.endsWith("/templates")) return "document";
  if (href.includes("/settings/")) return "settings";
  return "whatsapp";
}

function whatsappItemLabel(label: string): string {
  if (label === "WhatsApp overview") return "Overview";
  return label;
}

export function getSuperAdminNavGroups({
  onSubpage = false,
  toolsEnabled = true,
  guideEnabled = true,
  globalWhatsAppEnabled = false,
  globalAiEnabled = true,
}: {
  onSubpage?: boolean;
  toolsEnabled?: boolean;
  guideEnabled?: boolean;
  globalWhatsAppEnabled?: boolean;
  globalAiEnabled?: boolean;
} = {}): NavGroup[] {
  const dashHref = (hash: string) => (onSubpage ? `/dashboard${hash}` : hash);
  const whatsappAccess = getWhatsAppAccessSummary({
    user: { role: "super_admin" },
    globalEnabled: globalWhatsAppEnabled,
  });
  const aiAccess = getAiAccessSummary({
    user: { role: "super_admin" },
    globalEnabled: globalAiEnabled,
  });

  const groups: NavGroup[] = [
    {
      label: "Platform",
      items: [
        { label: "Overview", href: onSubpage ? "/dashboard" : "#overview", icon: "overview" },
        { label: "Agencies", href: dashHref("#agencies"), icon: "agencies" },
        {
          label: "Agency approvals",
          href: "/dashboard/admin/agencies",
          icon: "shield",
          matchPrefixes: ["/dashboard/admin/agencies"],
        },
        { label: "Properties", href: dashHref("#inventory"), icon: "home" },
        {
          label: "Add property",
          href: "/dashboard/properties/new",
          icon: "plus",
          matchPrefixes: ["/dashboard/properties"],
        },
        {
          label: "Add enquiry",
          href: "/dashboard/leads/new",
          icon: "leads",
          matchPrefixes: ["/dashboard/leads"],
        },
        { label: "Deals & commission", href: dashHref("#orders"), icon: "orders" },
        { label: "Analytics", href: dashHref("#analytics"), icon: "chart" },
      ],
    },
    {
      label: "Administration",
      items: [
        { label: "Team & access", href: dashHref("#team"), icon: "team" },
        {
          label: "Import data",
          href: "/dashboard/import",
          icon: "document",
          matchPrefixes: ["/dashboard/import"],
        },
        ...(toolsEnabled
          ? [
              {
                label: "Finance tools",
                href: "/dashboard/tools",
                icon: "tools" as const,
                matchPrefixes: ["/dashboard/tools"],
              },
              { label: "Service providers", href: dashHref("#services"), icon: "services" as const },
            ]
          : []),
        ...(guideEnabled ? [{ label: "Real estate guide", href: dashHref("#guide"), icon: "guide" as const }] : []),
      ],
    },
  ];

  if (whatsappAccess.navItems.length > 0) {
    groups.push({
      label: "WHATSAPP",
      collapsible: true,
      dropdownLabel: "WhatsApp",
      dropdownIcon: "whatsapp",
      items: whatsappAccess.navItems.map((item) => ({
        label: whatsappItemLabel(item.label),
        href: item.href,
        icon: whatsappItemIcon(item.href),
        matchPrefixes: [item.href],
      })),
    });
  }

  if (aiAccess.navItems.length > 0) {
    groups.push({
      label: "AI PLATFORM",
      collapsible: true,
      defaultOpen: true,
      dropdownLabel: "AI Platform",
      dropdownIcon: "sparkles",
      items: aiAccess.navItems.map((item) => ({
        label: item.label,
        href: item.href,
        icon: item.icon,
        matchPrefixes: [item.href],
      })),
    });
  }

  return groups;
}

export function getDashboardNavGroups({
  user,
  globalWhatsAppEnabled = false,
  globalAiEnabled = false,
  onSubpage = false,
}: {
  user: DashboardNavigationUser;
  globalWhatsAppEnabled?: boolean;
  globalAiEnabled?: boolean;
  onSubpage?: boolean;
}): NavGroup[] {
  const toolsEnabled = hasAgencyFeature(user, "tools");
  const guideEnabled = hasAgencyFeature(user, "real_estate_guide");

  if (user.role === "super_admin") {
    return getSuperAdminNavGroups({
      onSubpage,
      toolsEnabled,
      guideEnabled,
      globalWhatsAppEnabled,
      globalAiEnabled,
    });
  }

  const dashHref = (hash: string) => (onSubpage ? `/dashboard${hash}` : hash);
  const isAgent = user.role === "agent";
  const whatsappAccess = getWhatsAppAccessSummary({
    user,
    globalEnabled: globalWhatsAppEnabled,
  });
  const aiAccess = getAiAccessSummary({
    user,
    globalEnabled: globalAiEnabled,
  });

  const workspaceItems: NavItem[] = [
    { label: "Overview", href: onSubpage ? "/dashboard" : "#overview", icon: "overview" },
    {
      label: isAgent ? "My Properties" : "Properties",
      href: "/dashboard/properties",
      icon: "home",
      matchPrefixes: ["/dashboard/properties"],
    },
    { label: isAgent ? "My Enquiries" : "Enquiries", href: dashHref("#leads"), icon: "leads" },
    {
      label: isAgent ? "Add Enquiry" : "Add enquiry",
      href: "/dashboard/leads/new",
      icon: "customers",
      matchPrefixes: ["/dashboard/leads"],
    },
    { label: "Deals", href: dashHref("#orders"), icon: "orders" },
    { label: "Team", href: dashHref("#team"), icon: "team" },
  ];

  const toolItems: NavItem[] = [
    ...(toolsEnabled ? [{ label: "Service providers", href: dashHref("#services"), icon: "services" as const }] : []),
    ...(toolsEnabled
      ? [
          {
            label: "Finance tools",
            href: "/dashboard/tools",
            icon: "tools" as const,
            matchPrefixes: ["/dashboard/tools"],
          },
        ]
      : []),
    ...(guideEnabled ? [{ label: "Real estate guide", href: dashHref("#guide"), icon: "guide" as const }] : []),
    ...(!isAgent
      ? [
          {
            label: "Import data",
            href: "/dashboard/import",
            icon: "document" as const,
            matchPrefixes: ["/dashboard/import"],
          },
          { label: "Reports", href: "/api/dashboard/export", icon: "reports" as const },
        ]
      : []),
    {
      label: isAgent ? "Agency info" : "Settings",
      href: dashHref("#agency-details"),
      icon: "settings",
    },
  ];

  const groups: NavGroup[] = [
    { label: "Workspace", items: workspaceItems },
    {
      label: "Marketing",
      items: [
        {
          label: "Agency Website",
          href: "/dashboard/marketing/website",
          icon: "grid",
          matchPrefixes: ["/dashboard/marketing/website"],
        },
        {
          label: "QR Poster Designer",
          href: "/dashboard/marketing/qr-poster",
          icon: "photos",
          matchPrefixes: ["/dashboard/marketing/qr-poster"],
        },
      ],
    },
  ];

  if (toolItems.length > 0) {
    groups.push({ label: "Tools & Settings", items: toolItems });
  }

  if (whatsappAccess.navItems.length > 0) {
    groups.push({
      label: "WHATSAPP",
      collapsible: true,
      dropdownLabel: "WhatsApp",
      dropdownIcon: "whatsapp",
      items: whatsappAccess.navItems.map((item) => ({
        label: whatsappItemLabel(item.label),
        href: item.href,
        icon: whatsappItemIcon(item.href),
        matchPrefixes: [item.href],
      })),
    });
  }

  if (aiAccess.navItems.length > 0) {
    groups.push({
      label: "AI STUDIO",
      collapsible: true,
      defaultOpen: true,
      dropdownLabel: "AI Studio",
      dropdownIcon: "sparkles",
      items: aiAccess.navItems.map((item) => ({
        label: item.label,
        href: item.href,
        icon: item.icon,
        matchPrefixes: item.href === "/dashboard/ai" ? ["/dashboard/ai"] : [item.href],
      })),
    });
  }

  return groups;
}
