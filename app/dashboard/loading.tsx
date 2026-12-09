export default function DashboardLoading() {
  return (
    <div className="dashboard-shell" aria-busy="true" aria-label="Loading dashboard">
      <aside className="dashboard-sidebar" aria-hidden="true">
        <div className="nb-skeleton" style={{ height: 42, borderRadius: 12, background: "var(--nb-band-surface)", marginBottom: 24 }} />
        <div style={{ display: "grid", gap: 10 }}>
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="nb-skeleton" style={{ height: 38, borderRadius: 10, background: "var(--nb-band-surface)" }} />
          ))}
        </div>
      </aside>
      <div className="dashboard-main">
        <main className="workspace dashboard">
          <div className="nb-skeleton" style={{ height: 64, borderRadius: 999, border: "1px solid var(--nb-border)", marginBottom: 24 }} />
          <div className="nb-skeleton" style={{ height: 76, borderRadius: 14, border: "1px solid var(--nb-border)", marginBottom: 20 }} />
          <div className="dashboard-metrics">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="panel nb-skeleton" style={{ height: 148 }} />
            ))}
          </div>
          <div className="workspace-overview-grid">
            <div className="panel nb-skeleton" style={{ height: 290 }} />
            <div className="panel nb-skeleton" style={{ height: 290 }} />
          </div>
          <div className="workspace-overview-grid">
            <div className="panel nb-skeleton" style={{ height: 260 }} />
            <div className="panel nb-skeleton" style={{ height: 260 }} />
          </div>
        </main>
      </div>
    </div>
  );
}
