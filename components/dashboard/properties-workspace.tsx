"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { deleteProperty, propertyStatus } from "@/app/actions";
import { useToast } from "@/components/dashboard/toaster";
import { PropertyDetailsDialog } from "@/components/property-details-dialog";
import { UiIcon } from "@/components/ui-icon";
import type { Property } from "@/lib/db";
import { propertyImages } from "@/lib/property-images";
import styles from "./properties-workspace.module.css";

export type AgencyPropertyRow = Property & { lead_count: number };

type DisplayStatus = "draft" | "under_review" | "active" | "rented" | "sold";

const PAGE_SIZE = 10;

export function resolveDisplayStatus(property: Pick<Property, "status" | "publicly_visible">): DisplayStatus {
  const s = String(property.status || "").toLowerCase();
  if (s === "sold") return "sold";
  if (s === "rented") return "rented";
  if (s === "published") {
    return property.publicly_visible === false ? "under_review" : "active";
  }
  if (s === "pending") return "under_review";
  return "draft";
}

function statusMeta(status: DisplayStatus): { label: string; className: string } {
  switch (status) {
    case "active":
      return { label: "Active", className: styles.statusActive };
    case "under_review":
      return { label: "Under review", className: styles.statusReview };
    case "rented":
      return { label: "Rented", className: styles.statusRented };
    case "sold":
      return { label: "Sold", className: styles.statusSold };
    default:
      return { label: "Draft", className: styles.statusDraft };
  }
}

function formatINR(value: number, intent: string): string {
  if (!Number.isFinite(value) || value <= 0) return "₹—";
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
  return intent === "rent" || intent === "lease" ? `${formatted}/mo` : formatted;
}

function formatShortDate(raw: string | undefined): string {
  if (!raw) return "—";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function computeCompleteness(p: Property): number {
  const imgs = propertyImages(p.images);
  const checks = [
    Boolean(p.title?.trim()),
    Number(p.price) > 0,
    Number(p.area) > 0,
    Boolean(p.locality?.trim() && p.city?.trim()),
    Boolean(p.address?.trim()),
    Boolean(p.description?.trim()),
    imgs.length > 0,
    Boolean(p.amenities?.trim()),
  ];
  const score = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  return score;
}

function shareMessage(property: Property, publicUrl: string | null): string {
  const parts = [
    `*${property.title}*`,
    `${property.type} · For ${property.intent}`,
    `Price: ${formatINR(property.price, property.intent)}`,
    `Location: ${[property.locality, property.city].filter(Boolean).join(", ")}`,
    `${property.beds > 0 ? `${property.beds} BHK · ` : ""}${property.area.toLocaleString("en-IN")} sq ft`,
    publicUrl ? `Details: ${publicUrl}` : "",
  ].filter(Boolean);
  return parts.join("\n");
}

export function PropertiesWorkspace({
  properties,
  agencySlug,
  agencyName,
  errorMessage,
}: {
  properties: AgencyPropertyRow[];
  agencySlug: string;
  agencyName: string;
  errorMessage?: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  const [scope, setScope] = useState<"all" | "public">("all");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | DisplayStatus>("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [page, setPage] = useState(1);
  const [desktopRailOpen, setDesktopRailOpen] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [previewProperty, setPreviewProperty] = useState<AgencyPropertyRow | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AgencyPropertyRow | null>(null);

  const activeFilterCount =
    (scope !== "all" ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0) +
    (typeFilter !== "all" ? 1 : 0) +
    (query.trim() ? 1 : 0);

  function resetAllFilters() {
    setScope("all");
    setStatusFilter("all");
    setTypeFilter("all");
    setQuery("");
    setPage(1);
  }

  function handleToggleFilters() {
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobileFiltersOpen((prev) => !prev);
      return;
    }
    setDesktopRailOpen((prev) => !prev);
  }

  useEffect(() => {
    if (!openMenuId) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(`[data-menu-root="${openMenuId}"]`)) {
        setOpenMenuId(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenuId(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenuId]);

  const counts = useMemo(() => {
    const map: Record<DisplayStatus, number> = {
      active: 0,
      under_review: 0,
      draft: 0,
      rented: 0,
      sold: 0,
    };
    const byType = new Map<string, number>();
    let publicCount = 0;

    for (const p of properties) {
      const ds = resolveDisplayStatus(p);
      map[ds] += 1;
      if (p.publicly_visible && p.status === "published") publicCount += 1;
      byType.set(p.type, (byType.get(p.type) || 0) + 1);
    }

    return {
      total: properties.length,
      publicCount,
      byStatus: map,
      types: Array.from(byType.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [properties]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return properties
      .filter((p) => {
        if (scope === "public" && !(p.status === "published" && p.publicly_visible)) {
          return false;
        }
        const ds = resolveDisplayStatus(p);
        if (statusFilter !== "all" && ds !== statusFilter) return false;
        if (typeFilter !== "all" && p.type !== typeFilter) return false;
        if (needle) {
          const hay = `${p.title} ${p.locality} ${p.city} ${p.type} ${p.id}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "price-high") return b.price - a.price;
        if (sortBy === "price-low") return a.price - b.price;
        if (sortBy === "enquiries") return (b.lead_count || 0) - (a.lead_count || 0);
        if (sortBy === "completeness") return computeCompleteness(b) - computeCompleteness(a);
        if (sortBy === "title") return a.title.localeCompare(b.title);
        return String(b.created_at || "").localeCompare(String(a.created_at || ""));
      });
  }, [properties, scope, statusFilter, typeFilter, query, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function getPublicUrl(property: AgencyPropertyRow): string | null {
    if (!agencySlug) return null;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/${encodeURIComponent(agencySlug)}/property/${encodeURIComponent(property.id)}`;
  }

  function handleStatusChange(id: string, nextValue: "draft" | "active" | "rented" | "sold") {
    setOpenMenuId(null);
    const form = new FormData();
    form.set("id", id);
    form.set("status", nextValue);
    startTransition(async () => {
      const result = await propertyStatus(form);
      if (!result) return;
      toast(result.message, result.ok ? "success" : "error");
      if (result.ok) router.refresh();
    });
  }

  function handleConfirmDelete() {
    if (!confirmDelete) return;
    if (confirmDelete.lead_count > 0) {
      toast("Resolve linked enquiries before deleting this property.", "error");
      setConfirmDelete(null);
      return;
    }
    const target = confirmDelete;
    setConfirmDelete(null);
    const form = new FormData();
    form.set("id", target.id);
    startTransition(async () => {
      const result = await deleteProperty(form);
      if (!result) return;
      toast(result.message, result.ok ? "success" : "error");
      if (result.ok) router.refresh();
    });
  }

  async function copyToClipboard(text: string, successMessage: string) {
    setOpenMenuId(null);
    try {
      await navigator.clipboard.writeText(text);
      toast(successMessage, "success");
    } catch {
      toast("Unable to copy to clipboard. Check browser permissions.", "error");
    }
  }

  function renderOverflowMenu(property: AgencyPropertyRow, openUpward = false) {
    const publicPath = `/${encodeURIComponent(agencySlug)}/property/${encodeURIComponent(property.id)}`;
    const publicUrl = getPublicUrl(property);
    const isPublished = property.status === "published" && property.publicly_visible;
    const waHref = `https://wa.me/?text=${encodeURIComponent(shareMessage(property, isPublished ? publicUrl : null))}`;

    return (
      <div
        className={`${styles.overflowMenu} ${openUpward ? styles.overflowMenuUp : ""}`}
        role="menu"
        aria-label={`Actions for ${property.title}`}
      >
        {isPublished && (
          <Link href={publicPath} target="_blank" className={styles.menuItem} role="menuitem" onClick={() => setOpenMenuId(null)}>
            <UiIcon name="externalLink" size={14} />
            <span>Open public page</span>
          </Link>
        )}

        {publicUrl && (
          <button
            type="button"
            className={styles.menuItem}
            role="menuitem"
            onClick={() => void copyToClipboard(publicUrl, "Public property link copied.")}
          >
            <UiIcon name="copy" size={14} />
            <span>Copy public link</span>
          </button>
        )}

        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.menuItem}
          role="menuitem"
          onClick={() => setOpenMenuId(null)}
        >
          <UiIcon name="whatsapp" size={15} />
          <span>Share on WhatsApp</span>
        </a>

        <button
          type="button"
          className={styles.menuItem}
          role="menuitem"
          onClick={() =>
            void copyToClipboard(
              shareMessage(property, isPublished ? publicUrl : null),
              "Property details copied (owner contact excluded).",
            )
          }
        >
          <UiIcon name="share" size={14} />
          <span>Copy listing details</span>
        </button>

        <div className={styles.menuDivider} />

        <button
          type="button"
          className={styles.menuItem}
          role="menuitem"
          disabled={pending}
          onClick={() => handleStatusChange(property.id, "active")}
        >
          <UiIcon name="check" size={14} />
          <span>Publish (Active)</span>
        </button>
        <button
          type="button"
          className={styles.menuItem}
          role="menuitem"
          disabled={pending}
          onClick={() => handleStatusChange(property.id, "draft")}
        >
          <UiIcon name="document" size={14} />
          <span>Move to Draft</span>
        </button>
        <button
          type="button"
          className={styles.menuItem}
          role="menuitem"
          disabled={pending}
          onClick={() => handleStatusChange(property.id, "rented")}
        >
          <UiIcon name="clock" size={14} />
          <span>Mark Rented</span>
        </button>
        <button
          type="button"
          className={styles.menuItem}
          role="menuitem"
          disabled={pending}
          onClick={() => handleStatusChange(property.id, "sold")}
        >
          <UiIcon name="shield" size={14} />
          <span>Mark Sold</span>
        </button>

        <div className={styles.menuDivider} />

        <button
          type="button"
          className={`${styles.menuItem} ${styles.menuDanger}`}
          role="menuitem"
          onClick={() => {
            setOpenMenuId(null);
            setConfirmDelete(property);
          }}
        >
          <UiIcon name="trash" size={14} />
          <span>Delete listing</span>
        </button>
      </div>
    );
  }

  return (
    <div className={styles.workspaceRoot}>
      {/* A. PAGE HEADER */}
      <header className={styles.pageHeader}>
        <div className={styles.topBreadcrumbRow}>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/dashboard">Agency</Link>
            <span aria-hidden="true">/</span>
            <span className={styles.breadcrumbCurrent}>Properties</span>
          </nav>

          <span className={styles.liveIndicator}>
            <span className={styles.liveDot} aria-hidden="true" />
            <span>
              {agencyName} · {counts.publicCount} live on storefront
            </span>
          </span>
        </div>

        <div className={styles.headerRow}>
          <div>
            <div className={styles.titleLine}>
              <h1 className={styles.title}>My Properties</h1>
              <span className={styles.totalBadge}>{counts.total} listings</span>
              <Link
                href="/dashboard/properties/new"
                className={styles.titleEditLink}
                title="Create new property listing"
                aria-label="Create new property listing"
              >
                <UiIcon name="edit" size={14} />
              </Link>
            </div>
            <p className={styles.subtitle}>Manage your agency listings in one place.</p>
          </div>

          <div className={styles.headerCtas}>
            <Link href="/dashboard/import?kind=properties" className={styles.importBtn}>
              <UiIcon name="upload" size={14} />
              <span>Import from Excel</span>
            </Link>
            <Link href="/dashboard/properties/new" className={styles.addBtn}>
              <UiIcon name="plus" size={14} />
              <span>Add Property</span>
            </Link>
          </div>
        </div>
      </header>

      {/* B. COMPACT FILTER & SEARCH TOOLBAR */}
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.searchControl}>
            <span className={styles.searchIcon}>
              <UiIcon name="search" size={14} />
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or locality…"
              aria-label="Search properties"
              className={styles.searchControlInput}
            />
          </div>

          <button
            type="button"
            className={`${styles.filterToggleBtn} ${
              desktopRailOpen || mobileFiltersOpen ? styles.filterToggleBtnActive : ""
            }`}
            aria-expanded={desktopRailOpen || mobileFiltersOpen}
            onClick={handleToggleFilters}
          >
            <UiIcon name="filter" size={13} />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className={styles.filterCountDot}>{activeFilterCount}</span>
            )}
          </button>

          <select
            aria-label="Filter by listing status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | DisplayStatus);
              setPage(1);
            }}
            className={styles.selectControl}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="under_review">Under review</option>
            <option value="draft">Draft</option>
            <option value="rented">Rented</option>
            <option value="sold">Sold</option>
          </select>

          <select
            aria-label="Filter by property type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className={styles.selectControl}
          >
            <option value="all">All types</option>
            {counts.types.map(([typeName]) => (
              <option key={typeName} value={typeName}>
                {typeName}
              </option>
            ))}
          </select>

          <button
            type="button"
            role="switch"
            aria-checked={scope === "public"}
            className={styles.toggleSwitchBtn}
            onClick={() => {
              setScope((prev) => (prev === "public" ? "all" : "public"));
              setPage(1);
            }}
          >
            <span>Public only</span>
            <span
              className={`${styles.toggleSwitchTrack} ${
                scope === "public" ? styles.toggleSwitchTrackOn : ""
              }`}
            >
              <span className={styles.toggleSwitchKnob} />
            </span>
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              className={styles.clearFiltersBtn}
              onClick={resetAllFilters}
            >
              Clear filters
            </button>
          )}
        </div>

        <div className={styles.toolbarRight}>
          <select
            aria-label="Sort properties"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className={styles.selectControl}
          >
            <option value="newest">Sort: Newest</option>
            <option value="price-high">Price: High → Low</option>
            <option value="price-low">Price: Low → High</option>
            <option value="enquiries">Most enquiries</option>
            <option value="completeness">Completeness</option>
            <option value="title">Title A–Z</option>
          </select>

          <div className={styles.viewToggleGroup} role="group" aria-label="View mode">
            <button
              type="button"
              title="List view"
              aria-label="Table list view"
              aria-pressed={viewMode === "list"}
              className={`${styles.viewToggleBtn} ${viewMode === "list" ? styles.viewToggleBtnActive : ""}`}
              onClick={() => setViewMode("list")}
            >
              <UiIcon name="list" size={14} />
            </button>
            <button
              type="button"
              title="Grid view"
              aria-label="Card grid view"
              aria-pressed={viewMode === "cards"}
              className={`${styles.viewToggleBtn} ${viewMode === "cards" ? styles.viewToggleBtnActive : ""}`}
              onClick={() => setViewMode("cards")}
            >
              <UiIcon name="grid" size={14} />
            </button>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className={styles.errorBanner} role="alert">
          <span>{errorMessage}</span>
        </div>
      )}

      {mobileFiltersOpen && (
        <div
          className={styles.filterDrawerBackdrop}
          aria-hidden="true"
          onClick={() => setMobileFiltersOpen(false)}
        />
      )}

      {/* C. COLLAPSIBLE FILTER RAIL + PROPERTY LISTING */}
      <div
        className={`${styles.bodyGrid} ${!desktopRailOpen ? styles.bodyGridCollapsed : ""}`}
      >
        {(desktopRailOpen || mobileFiltersOpen) && (
          <aside
            className={`${styles.filterRail} ${
              mobileFiltersOpen ? styles.filterRailDrawerOpen : ""
            }`}
            aria-label="Property status and category filters"
          >
            <div className={styles.filterDrawerHeader}>
              <strong style={{ fontSize: 14 }}>Filters</strong>
              <button
                type="button"
                className={styles.iconActionBtn}
                aria-label="Close filters"
                onClick={() => setMobileFiltersOpen(false)}
              >
                <UiIcon name="close" size={14} />
              </button>
            </div>

            <div className={styles.subGroup}>
              <p className={styles.subGroupLabel}>Listing Status</p>
              {(
                [
                  { key: "all", label: "All properties", count: counts.total },
                  { key: "active", label: "Active", count: counts.byStatus.active },
                  { key: "under_review", label: "Under review", count: counts.byStatus.under_review },
                  { key: "draft", label: "Drafts", count: counts.byStatus.draft },
                  { key: "rented", label: "Rented", count: counts.byStatus.rented },
                  { key: "sold", label: "Sold", count: counts.byStatus.sold },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`${styles.subFilterBtn} ${
                    statusFilter === item.key ? styles.subFilterBtnActive : ""
                  }`}
                  onClick={() => {
                    setStatusFilter(item.key);
                    setPage(1);
                    setMobileFiltersOpen(false);
                  }}
                >
                  <span>{item.label}</span>
                  <span className={styles.subCountBadge}>{item.count}</span>
                </button>
              ))}
            </div>

            {counts.types.length > 0 && (
              <div className={styles.subGroup}>
                <p className={styles.subGroupLabel}>Categories</p>
                <button
                  type="button"
                  className={`${styles.subFilterBtn} ${
                    typeFilter === "all" ? styles.subFilterBtnActive : ""
                  }`}
                  onClick={() => {
                    setTypeFilter("all");
                    setPage(1);
                    setMobileFiltersOpen(false);
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <span className={styles.catDot} />
                    <span>All categories</span>
                  </span>
                  <span className={styles.subCountBadge}>{counts.total}</span>
                </button>
                {counts.types.map(([typeName, typeCount]) => (
                  <button
                    key={typeName}
                    type="button"
                    className={`${styles.subFilterBtn} ${
                      typeFilter === typeName ? styles.subFilterBtnActive : ""
                    }`}
                    onClick={() => {
                      setTypeFilter(typeName);
                      setPage(1);
                      setMobileFiltersOpen(false);
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <span className={styles.catDot} />
                      <span>{typeName}</span>
                    </span>
                    <span className={styles.subCountBadge}>{typeCount}</span>
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}

        <section className={styles.contentColumn} aria-label="Property inventory list">
        {/* LIST TABLE OR CARD GRID */}
        {filtered.length === 0 ? (
          <div className={styles.tableCard}>
            <div className={styles.emptyState}>
              <UiIcon name="home" size={28} />
              <strong>
                {properties.length === 0 ? "No properties added yet" : "No properties match these filters"}
              </strong>
              <p className={styles.subtitle}>
                {properties.length === 0
                  ? "Add your first property listing or import an Excel spreadsheet to get started."
                  : "Try clearing a filter or searching by another locality or title."}
              </p>
              <div className={styles.headerCtas} style={{ marginTop: 6 }}>
                {properties.length > 0 && (
                  <button
                    type="button"
                    className={styles.importBtn}
                    onClick={resetAllFilters}
                  >
                    Clear filters
                  </button>
                )}
                <Link href="/dashboard/properties/new" className={styles.addBtn}>
                  <UiIcon name="plus" size={14} />
                  <span>Add Property</span>
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <>
            {viewMode === "list" && (
              <div className={`${styles.tableCard} ${styles.desktopTableOnly}`}>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Property</th>
                        <th>Status</th>
                        <th>Price</th>
                        <th className={styles.colEnquiries}>Enquiries</th>
                        <th>Visibility</th>
                        <th className={styles.colUpdated}>Last updated</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((property, index) => {
                        const ds = resolveDisplayStatus(property);
                        const sm = statusMeta(ds);
                        const thumb = propertyImages(property.images)[0];
                        const completeness = computeCompleteness(property);
                        const isPublic = property.status === "published" && property.publicly_visible;

                        return (
                          <tr key={property.id}>
                            <td>
                              <div className={styles.propCell}>
                                {thumb ? (
                                  <Image
                                    src={thumb}
                                    alt={property.title}
                                    width={44}
                                    height={44}
                                    className={styles.propThumb}
                                    unoptimized
                                  />
                                ) : (
                                  <span className={styles.propAvatar} aria-hidden="true">
                                    {property.title.trim().slice(0, 1).toUpperCase() || "P"}
                                  </span>
                                )}
                                <div className={styles.propMeta}>
                                  <button
                                    type="button"
                                    className={styles.propTitleBtn}
                                    onClick={() => setPreviewProperty(property)}
                                  >
                                    {property.title}
                                  </button>
                                  <span className={styles.propSub}>
                                    {[property.locality, property.city].filter(Boolean).join(", ")} ·{" "}
                                    {property.beds > 0 ? `${property.beds} BHK · ` : `${property.type} · `}
                                    {property.area.toLocaleString("en-IN")} sq ft
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td>
                              <span className={`${styles.statusPill} ${sm.className}`}>
                                <span className={styles.statusDot} aria-hidden="true" />
                                <span>{sm.label}</span>
                              </span>
                            </td>

                            <td>
                              <span className={styles.priceMain}>
                                {formatINR(property.price, property.intent)}
                              </span>
                              <span className={styles.priceSub}>For {property.intent}</span>
                            </td>

                            <td className={styles.colEnquiries}>
                              {property.lead_count > 0 ? (
                                <Link href="/dashboard#leads" className={styles.enquiryBadge}>
                                  <UiIcon name="leads" size={12} />
                                  <span>{property.lead_count}</span>
                                </Link>
                              ) : (
                                <span className={styles.enquiryBadgeZero}>0 enquiries</span>
                              )}
                            </td>

                            <td>
                              <div className={styles.visibilityCell}>
                                <span className={styles.visTop}>
                                  <UiIcon name="globe" size={13} />
                                  <span>{isPublic ? "Public site" : "Private"}</span>
                                </span>
                                <div className={styles.progressRow} title={`Listing completeness: ${completeness}%`}>
                                  <div className={styles.progressTrack}>
                                    <div
                                      className={completeness >= 75 ? styles.progressFillHigh : styles.progressFillMid}
                                      style={{ width: `${completeness}%` }}
                                    />
                                  </div>
                                  <span>{completeness}%</span>
                                </div>
                              </div>
                            </td>

                            <td className={styles.colUpdated}>
                              <span style={{ whiteSpace: "nowrap", color: "var(--pw-muted)", fontSize: 12 }}>
                                {formatShortDate(property.created_at)}
                              </span>
                            </td>

                            <td>
                              <div className={styles.actionsCell} data-menu-root={property.id}>
                                <button
                                  type="button"
                                  className={styles.iconActionBtn}
                                  title="Preview property"
                                  aria-label={`Preview ${property.title}`}
                                  onClick={() => setPreviewProperty(property)}
                                >
                                  <UiIcon name="eye" size={14} />
                                </button>
                                <Link
                                  href={`/dashboard/properties/${property.id}`}
                                  className={styles.iconActionBtn}
                                  title="Edit property"
                                  aria-label={`Edit ${property.title}`}
                                >
                                  <UiIcon name="edit" size={14} />
                                </Link>
                                <div className={styles.menuWrap}>
                                  <button
                                    type="button"
                                    className={styles.iconActionBtn}
                                    title="More actions"
                                    aria-label={`More actions for ${property.title}`}
                                    aria-expanded={openMenuId === property.id}
                                    onClick={() =>
                                      setOpenMenuId((prev) => (prev === property.id ? null : property.id))
                                    }
                                  >
                                    <UiIcon name="moreVertical" size={14} />
                                  </button>
                                  {openMenuId === property.id &&
                                    renderOverflowMenu(property, index >= Math.max(2, visibleRows.length - 2))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className={styles.paginationRow}>
                  <span>
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} properties
                  </span>
                  <div className={styles.pageBtns}>
                    <button
                      type="button"
                      className={styles.pageBtn}
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </button>
                    <span>
                      Page {safePage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      className={styles.pageBtn}
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* CARD GRID (Desktop Cards Toggle + Always Stacked Cards on Mobile < 820px) */}
            <div className={viewMode === "cards" ? styles.cardsGrid : styles.mobileCardsOnly}>
              {visibleRows.map((property) => {
                const ds = resolveDisplayStatus(property);
                const sm = statusMeta(ds);
                const thumb = propertyImages(property.images)[0];
                const completeness = computeCompleteness(property);
                const isPublic = property.status === "published" && property.publicly_visible;

                return (
                  <article key={property.id} className={styles.propCard}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                      <div className={styles.propCell} style={{ minWidth: 0 }}>
                        {thumb ? (
                          <Image
                            src={thumb}
                            alt={property.title}
                            width={42}
                            height={42}
                            className={styles.propThumb}
                            unoptimized
                          />
                        ) : (
                          <span className={styles.propAvatar}>
                            {property.title.trim().slice(0, 1).toUpperCase() || "P"}
                          </span>
                        )}
                        <div className={styles.propMeta}>
                          <button
                            type="button"
                            className={styles.propTitleBtn}
                            onClick={() => setPreviewProperty(property)}
                          >
                            {property.title}
                          </button>
                          <span className={styles.propSub}>
                            {[property.locality, property.city].filter(Boolean).join(", ")}
                          </span>
                        </div>
                      </div>
                      <span className={`${styles.statusPill} ${sm.className}`}>
                        <span className={styles.statusDot} />
                        <span>{sm.label}</span>
                      </span>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <div>
                        <span className={styles.priceMain}>{formatINR(property.price, property.intent)}</span>
                        <span className={styles.priceSub}>
                          {property.beds > 0 ? `${property.beds} BHK · ` : `${property.type} · `}
                          {property.area.toLocaleString("en-IN")} sq ft
                        </span>
                      </div>
                      <div className={styles.progressRow}>
                        <span>{isPublic ? "Public" : "Private"} · {completeness}%</span>
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--pw-border)", paddingTop: 10 }}>
                      {property.lead_count > 0 ? (
                        <Link href="/dashboard#leads" className={styles.enquiryBadge}>
                          <UiIcon name="leads" size={12} />
                          <span>{property.lead_count} enquiries</span>
                        </Link>
                      ) : (
                        <span className={styles.enquiryBadgeZero}>0 enquiries</span>
                      )}

                      <div className={styles.actionsCell} data-menu-root={property.id}>
                        <button
                          type="button"
                          className={styles.iconActionBtn}
                          aria-label={`Preview ${property.title}`}
                          onClick={() => setPreviewProperty(property)}
                        >
                          <UiIcon name="eye" size={14} />
                        </button>
                        <Link
                          href={`/dashboard/properties/${property.id}`}
                          className={styles.iconActionBtn}
                          aria-label={`Edit ${property.title}`}
                        >
                          <UiIcon name="edit" size={14} />
                        </Link>
                        <div className={styles.menuWrap}>
                          <button
                            type="button"
                            className={styles.iconActionBtn}
                            aria-label={`More actions for ${property.title}`}
                            aria-expanded={openMenuId === property.id}
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === property.id ? null : property.id))
                            }
                          >
                            <UiIcon name="moreVertical" size={14} />
                          </button>
                          {openMenuId === property.id && renderOverflowMenu(property)}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              <div className={styles.paginationRow} style={{ gridColumn: "1 / -1", borderTop: "1px solid var(--pw-border)" }}>
                <span>
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div className={styles.pageBtns}>
                  <button
                    type="button"
                    className={styles.pageBtn}
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className={styles.pageBtn}
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
      </div>

      {previewProperty && (
        <PropertyDetailsDialog
          property={previewProperty}
          onClose={() => setPreviewProperty(null)}
        />
      )}

      {confirmDelete && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-prop-title"
          onClick={() => setConfirmDelete(null)}
        >
          <div className={styles.modalDialog} onClick={(e) => e.stopPropagation()}>
            <h3 id="delete-prop-title" style={{ margin: 0 }}>
              Delete “{confirmDelete.title}”?
            </h3>
            <p className={styles.subtitle} style={{ margin: 0 }}>
              {confirmDelete.lead_count > 0
                ? `This property has ${confirmDelete.lead_count} linked enquiry record${confirmDelete.lead_count === 1 ? "" : "s"}. Reassign or resolve those enquiries before deleting.`
                : "This permanently removes the listing and its uploaded media links. This action cannot be undone."}
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.importBtn}
                onClick={() => setConfirmDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.dangerBtn}
                disabled={pending || confirmDelete.lead_count > 0}
                onClick={handleConfirmDelete}
              >
                {pending ? "Deleting…" : "Delete property"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PropertiesWorkspaceSkeleton() {
  return (
    <div className={styles.workspaceRoot} aria-busy="true" aria-label="Loading properties">
      <div className={styles.headerRow}>
        <div style={{ display: "grid", gap: 8 }}>
          <div className={styles.skeletonRow} style={{ width: 200, height: 28 }} />
          <div className={styles.skeletonRow} style={{ width: 260, height: 16 }} />
        </div>
        <div className={styles.headerCtas}>
          <div className={styles.skeletonRow} style={{ width: 140, height: 38 }} />
          <div className={styles.skeletonRow} style={{ width: 130, height: 38 }} />
        </div>
      </div>
      <div className={styles.skeletonRow} style={{ height: 56, borderRadius: 12 }} />
      <div className={styles.tableCard} style={{ padding: 14, display: "grid", gap: 10 }}>
        <div className={styles.skeletonRow} />
        <div className={styles.skeletonRow} />
        <div className={styles.skeletonRow} />
        <div className={styles.skeletonRow} />
      </div>
    </div>
  );
}
