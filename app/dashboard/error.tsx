"use client";

import Link from "next/link";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="workspace editor">
      <section className="panel stack">
        <p className="kicker">WORKSPACE ERROR</p>
        <h1>Unable to load your dashboard</h1>
        <p className="muted">
          {error.message || "Something went wrong while loading your agency workspace metrics. Please try again."}
        </p>
        <div className="property-page-actions">
          <button type="button" className="btn" onClick={reset}>
            Try again
          </button>
          <Link className="btn workspace-secondary" href="/">
            Return to home
          </Link>
        </div>
      </section>
    </main>
  );
}
