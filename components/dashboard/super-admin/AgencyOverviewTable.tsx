"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { StatusBadge } from "../shared/StatusBadge";
import { EmptyState } from "../shared/EmptyState";
import { formatShortDate } from "../shared/format";
import styles from "../shared/DashboardPrimitives.module.css";

export type AgencyOverviewRow = {
  id: string;
  name: string;
  status: string;
  is_active: boolean;
  rera_verified: boolean;
  property_count: number;
  created_at: string;
};

const PAGE_SIZE = 8;

export function AgencyOverviewTable({ agencies }: { agencies: AgencyOverviewRow[] }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return agencies.filter((agency) => {
      const matchesQuery = !needle || agency.name.toLowerCase().includes(needle);
      const matchesStatus = statusFilter === "all" || agency.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [agencies, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>Agency overview</h2>
          <p className={styles.cardSubtitle}>
            Status, verification, and inventory footprint across registered agencies.
          </p>
        </div>
        <a className={styles.cardLink} href="#agencies">
          Manage all agencies →
        </a>
      </div>

      <div className={styles.filterBar}>
        <input
          type="search"
          aria-label="Search agencies by name"
          placeholder="Search agency name…"
          className={styles.searchInput}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Filter agencies by status"
          className={styles.filterSelect}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="all">All statuses</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending</option>
          <option value="suspended">Suspended</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {rows.length > 0 ? (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Agency Name</th>
                  <th>Status</th>
                  <th>Verification Status</th>
                  <th>Properties</th>
                  <th>Registered</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((agency) => (
                  <tr key={agency.id}>
                    <td>
                      <div className={styles.primaryCell}>
                        <strong>{agency.name}</strong>
                        {!agency.is_active && agency.status === "approved" && (
                          <small>Workspace inactive</small>
                        )}
                      </div>
                    </td>
                    <td>
                      <StatusBadge label={agency.status} />
                    </td>
                    <td>
                      <StatusBadge
                        label={agency.rera_verified ? "Verified" : "Unverified"}
                        tone={agency.rera_verified ? "success" : "neutral"}
                      />
                    </td>
                    <td>{agency.property_count}</td>
                    <td>{formatShortDate(agency.created_at)}</td>
                    <td>
                      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        <a
                          className={styles.cardLink}
                          href={`/dashboard?openAgency=${encodeURIComponent(agency.id)}#agencies`}
                        >
                          Manage
                        </a>
                        <Link
                          className={styles.cardLink}
                          href={`/dashboard/admin/agencies?status=${encodeURIComponent(agency.status)}`}
                        >
                          Review
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.paginationRow}>
            <span>
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length} agencies
            </span>
            <div className={styles.paginationBtns}>
              <button
                type="button"
                className="btn small workspace-secondary"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn small workspace-secondary"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </>
      ) : (
        <EmptyState
          icon="agencies"
          title="No matching agencies"
          description={agencies.length ? "Try clearing your search or status filter." : "No agencies have registered yet."}
        />
      )}
    </article>
  );
}
