import type { ReactNode } from "react";
import { logout } from "@/app/actions";
import type { User } from "@/lib/db";
import { AppShell } from "@/components/dashboard/AppShell";
import { getSuperAdminNavGroups } from "@/components/dashboard/navigation";

export { getSuperAdminNavGroups };

export function SuperAdminSubpageShell({
  user,
  title,
  currentPath,
  globalWhatsAppEnabled = true,
  children,
}: {
  user: Pick<User, "name" | "email" | "role">;
  title: string;
  currentPath: string;
  globalWhatsAppEnabled?: boolean;
  children: ReactNode;
}) {
  return (
    <AppShell
      allowedViews={[]}
      defaultView="overview"
      user={{ name: user.name, email: user.email, role: user.role }}
      navGroups={getSuperAdminNavGroups({
        onSubpage: true,
        globalWhatsAppEnabled,
      })}
      settingsHref="/dashboard/admin/loan-settings"
      currentPath={currentPath}
      onLogout={logout}
      staticTitle={title}
    >
      {children}
    </AppShell>
  );
}
