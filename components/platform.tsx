import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { logout } from "@/app/actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { DEMO_MODE } from "@/lib/demo/config";

export async function PlatformHeader() {
  const user = await currentUser();
  let agencyName: string | undefined;
  if (user?.role !== "super_admin" && user?.agency_id) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("agencies").select("name").eq("id", user.agency_id).maybeSingle();
    agencyName = supabaseData(data, error, "Unable to load agency branding")?.name;
  }

  return (
    <header className="platform-header">
      <div className="platform-header-pill">
        <Link href="/" className="platform-brand">
          <BrandMark size={32} />
          <span>
            {agencyName || "NAMMA BOOMI"}
            <small>{agencyName ? "AGENCY WORKSPACE" : "REAL ESTATE MARKETPLACE"}</small>
          </span>
        </Link>
        <nav aria-label="Platform navigation">
          {DEMO_MODE ? (
            <>
              <Link href="/properties">Catalog</Link>
              <Link href="/guide">Property guide</Link>
              <Link href="/dashboard">Workspace</Link>
              <Link href="/register">For agencies</Link>
            </>
          ) : agencyName ? (
            <>
              <Link href="/dashboard">Workspace</Link>
              <Link href="/dashboard/properties">My properties</Link>
              <Link href="/properties">Catalog</Link>
              <Link href="/guide">Guide</Link>
            </>
          ) : (
            <>
              <Link href="/properties">Properties</Link>
              <Link href="/about">About</Link>
              <Link href="/guide">Guide</Link>
              <Link href="/safety">Safety</Link>
              <Link href="/contact">Contact</Link>
              {user && <Link href="/dashboard">Workspace</Link>}
            </>
          )}
        </nav>
        <div className="platform-header-actions">
          <ThemeToggle compact />
          {DEMO_MODE ? (
            <>
              <Link className="nb-header-text-link" href="/login">Demo sign in</Link>
              <Link className="btn small" href="/dashboard">Workspace <span aria-hidden="true">→</span></Link>
            </>
          ) : agencyName ? (
            <>
              <Link className="btn small" href="/dashboard/properties/new">+ Add property</Link>
              <form action={logout}><button className="quiet nb-signout-pill" type="submit">Sign out</button></form>
            </>
          ) : user ? (
            <>
              <Link className="btn small" href="/dashboard">Dashboard</Link>
              <form action={logout}><button className="quiet nb-signout-pill" type="submit">Sign out</button></form>
            </>
          ) : (
            <>
              <Link className="nb-header-text-link" href="/login">Sign in</Link>
              <Link className="btn small" href="/register">List Property <span aria-hidden="true">→</span></Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function Notice({ message }: { message?: string }) {
  return message ? <div role="status" className="notice">{message}</div> : null;
}

export function Money({ value }: { value: number }) {
  return <>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value)}</>;
}
