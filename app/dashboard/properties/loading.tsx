import { PropertiesWorkspaceSkeleton } from "@/components/dashboard/properties-workspace";
import { DashboardShellSkeleton } from "@/components/dashboard/shared/DashboardShellSkeleton";

export default function PropertiesLoading() {
  return (
    <DashboardShellSkeleton label="Loading properties">
      <PropertiesWorkspaceSkeleton />
    </DashboardShellSkeleton>
  );
}
