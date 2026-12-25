import { KpiGridSkeleton, SectionSkeleton } from "@/components/dashboard/shared/Skeleton";

export default function AiStudioLoading() {
  return (
    <div style={{ padding: "24px", display: "grid", gap: "18px" }} aria-busy="true">
      <SectionSkeleton />
      <KpiGridSkeleton count={4} />
    </div>
  );
}
