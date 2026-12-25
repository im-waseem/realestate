import { RecentEnquiriesSkeleton, SectionSkeleton } from "@/components/dashboard/shared/Skeleton";

export default function AdminAgenciesLoading() {
  return (
    <div style={{ padding: "24px", display: "grid", gap: "18px" }} aria-busy="true">
      <SectionSkeleton />
      <RecentEnquiriesSkeleton rows={5} />
    </div>
  );
}
