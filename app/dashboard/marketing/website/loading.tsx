import { SectionSkeleton } from "@/components/dashboard/shared/Skeleton";

export default function AgencyWebsiteLoading() {
  return (
    <div style={{ padding: "24px", display: "grid", gap: "18px" }} aria-busy="true">
      <SectionSkeleton />
    </div>
  );
}
