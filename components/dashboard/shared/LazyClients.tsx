"use client";

import dynamic from "next/dynamic";
import { ChartSkeleton, RecentEnquiriesSkeleton, SectionSkeleton } from "./Skeleton";

export const LazyOrderManagement = dynamic(
  () => import("@/components/dashboard/order-management").then((mod) => mod.OrderManagement),
  { loading: () => <SectionSkeleton /> },
);

export const LazyGuideWorkspace = dynamic(
  () => import("@/components/guide/guide-workspace").then((mod) => mod.GuideWorkspace),
  { loading: () => <SectionSkeleton /> },
);

export const LazyDashboardTools = dynamic(
  () => import("@/components/tools/dashboard-tools").then((mod) => mod.DashboardTools),
  { loading: () => <ChartSkeleton height={280} /> },
);

export const LazyHomeLoansBoard = dynamic(
  () => import("@/components/dashboard/home-loans").then((mod) => mod.HomeLoansBoard),
  { loading: () => <RecentEnquiriesSkeleton rows={5} /> },
);

export const LazyAgencyLeadQr = dynamic(
  () => import("@/components/dashboard/agency-lead-qr").then((mod) => mod.AgencyLeadQr),
  { loading: () => <ChartSkeleton height={180} />, ssr: false },
);

export const LazyPropertyTable = dynamic(
  () => import("@/components/dashboard/property-table").then((mod) => mod.PropertyTable),
  { loading: () => <RecentEnquiriesSkeleton rows={6} /> },
);

export const LazyEnquiriesTable = dynamic(
  () => import("@/components/dashboard/enquiries-table").then((mod) => mod.EnquiriesTable),
  { loading: () => <RecentEnquiriesSkeleton rows={6} /> },
);

export const LazyAgencyInventorySelector = dynamic(
  () => import("@/components/dashboard/agency-inventory-selector").then((mod) => mod.AgencyInventorySelector),
  { loading: () => <RecentEnquiriesSkeleton rows={6} /> },
);

export const LazyAgencyProfileEditor = dynamic(
  () => import("@/components/dashboard/agency-profile-editor").then((mod) => mod.AgencyProfileEditor),
  { loading: () => <SectionSkeleton /> },
);
