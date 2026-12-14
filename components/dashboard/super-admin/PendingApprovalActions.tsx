"use client";

import Link from "next/link";
import { useState } from "react";
import { decideAgencyApproval } from "@/app/actions";
import { SubmitButton } from "@/components/dashboard/submit-button";
import styles from "../shared/DashboardPrimitives.module.css";

export function PendingApprovalActions({
  agencyId,
  agencyName,
}: {
  agencyId: string;
  agencyName: string;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);

  return (
    <div className={styles.approvalActions}>
      <Link
        className={styles.secondaryActionBtn}
        style={{ minHeight: 34, padding: "0 13px", fontSize: 12 }}
        href="/dashboard/admin/agencies?status=pending"
      >
        Review
      </Link>

      <form action={decideAgencyApproval}>
        <input type="hidden" name="agency_id" value={agencyId} />
        <input type="hidden" name="decision" value="approve" />
        <input type="hidden" name="reason" value="" />
        <SubmitButton
          className="btn small"
          pendingLabel="Approving…"
        >
          Approve
        </SubmitButton>
      </form>

      {!rejectOpen ? (
        <button
          type="button"
          className="btn small danger-button"
          onClick={() => setRejectOpen(true)}
          aria-expanded={false}
        >
          Reject
        </button>
      ) : (
        <form action={decideAgencyApproval} className={styles.rejectForm}>
          <input type="hidden" name="agency_id" value={agencyId} />
          <input type="hidden" name="decision" value="reject" />
          <input
            name="reason"
            required
            maxLength={1000}
            aria-label={`Rejection reason for ${agencyName}`}
            placeholder="Reason for rejection…"
            className={styles.rejectInput}
            autoFocus
          />
          <SubmitButton className="btn small danger-button" pendingLabel="Rejecting…">
            Confirm reject
          </SubmitButton>
          <button
            type="button"
            className="btn small workspace-secondary"
            onClick={() => setRejectOpen(false)}
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}
