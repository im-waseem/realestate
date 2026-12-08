import Link from "next/link";
import { logout } from "@/app/actions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Workspace access unavailable", robots: { index: false, follow: false } };

export default function NoAccess() {
  return (
    <main className="workspace empty">
      <p className="kicker">NAMMABHOOMI WORKSPACE</p>
      <h1>This account can’t access the workspace.</h1>
      <p className="muted">Your account may not have an active agency workspace. Contact the main admin for help.</p>
      <div style={{ display: "flex", justifyContent: "center", gap: 12, marginTop: 18, flexWrap: "wrap" }}>
        <Link className="btn workspace-secondary" href="/">Return to the homepage</Link>
        <form action={logout}><button className="btn" type="submit">Sign out</button></form>
      </div>
    </main>
  );
}
