import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { logout } from "@/app/actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import { BrandMark } from "@/components/brand-mark";
import { PagesDropdown, PlatformMobileMenu } from "@/components/nav-menus";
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

  const primaryLinks = DEMO_MODE
    ? [
        { href: "/properties", label: "Catalog" },
        { href: "/guide", label: "Property guide" },
        { href: "/dashboard", label: "Workspace" },
        { href: "/contact", label: "Contact" },
      ]
    : agencyName
      ? [
          { href: "/dashboard", label: "Workspace" },
          { href: "/dashboard/properties", label: "My properties" },
          { href: "/properties", label: "Catalog" },
          { href: "/guide", label: "Guide" },
        ]
      : [
          { href: "/properties", label: "Properties" },
          { href: "/features", label: "Agency Software" },
          { href: "/guide", label: "Guide" },
          { href: "/about", label: "About" },
          { href: "/contact", label: "Contact" },
          ...(user ? [{ href: "/dashboard", label: "Workspace" }] : []),
        ];

  const mobileCtaHref = DEMO_MODE
    ? "/dashboard"
    : agencyName
      ? "/dashboard/properties/new"
      : user
        ? "/dashboard"
        : "/register";

  const mobileCtaLabel = DEMO_MODE
    ? "Workspace"
    : agencyName
      ? "+ Add property"
      : user
        ? "Dashboard"
        : "List Property";

  const mobileSecondaryHref = DEMO_MODE
    ? "/login"
    : !agencyName && !user
      ? "/login"
      : undefined;

  const mobileSecondaryLabel = DEMO_MODE
    ? "Demo sign in"
    : !agencyName && !user
      ? "Sign in"
      : undefined;

  return (
    <header className="platform-header">
      <div className="platform-header-pill">
        <Link href="/" className="platform-brand">
          <BrandMark size={32} />
          <span>
            {agencyName || "NAMMABHOOMI"}
            <small>{agencyName ? "AGENCY WORKSPACE" : "REAL ESTATE MARKETPLACE"}</small>
          </span>
        </Link>

        <nav className="platform-desktop-nav" aria-label="Platform navigation">
          {primaryLinks.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
          <PagesDropdown />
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

          <PlatformMobileMenu
            primaryLinks={primaryLinks}
            ctaHref={mobileCtaHref}
            ctaLabel={mobileCtaLabel}
            secondaryHref={mobileSecondaryHref}
            secondaryLabel={mobileSecondaryLabel}
          />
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
