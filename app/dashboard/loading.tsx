export default function DashboardLoading() {
  return (
    <div className="dashboard-shell" aria-busy="true" aria-label="Loading dashboard">
      <aside className="dashboard-sidebar" aria-hidden="true">
        <div style={{ height: 42, borderRadius: 12, background: "var(--nb-band-surface)", marginBottom: 24 }} />
        <div style={{ display: "grid", gap: 10 }}>
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} style={{ height: 38, borderRadius: 10, background: "var(--nb-band-surface)" }} />
          ))}
        </div>
      </aside>
      <div className="dashboard-main">
        <main className="workspace dashboard">
          <div style={{ height: 64, borderRadius: 999, background: "var(--nb-surface)", border: "1px solid var(--nb-border)", marginBottom: 24 }} />
          <div style={{ height: 76, borderRadius: 14, background: "var(--nb-surface)", border: "1px solid var(--nb-border)", marginBottom: 20 }} />
          <div className="dashboard-metrics">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="panel" style={{ height: 148 }} />
            ))}
          </div>
          <div className="workspace-overview-grid">
            <div className="panel" style={{ height: 290 }} />
            <div className="panel" style={{ height: 290 }} />
          </div>
          <div className="workspace-overview-grid">
            <div className="panel" style={{ height: 260 }} />
            <div className="panel" style={{ height: 260 }} />
          </div>
        </main>
      </div>
    </div>
  );
}
