import Link from "next/link";
import Image from "next/image";
import { AgencyProfileEditor } from "@/components/dashboard/agency-profile-editor";
import { SubmitButton } from "@/components/dashboard/submit-button";
import { SearchableCollection } from "@/components/dashboard/searchable-collection";
import { PropertyTable } from "@/components/dashboard/property-table";
import { AgencyInventorySelector } from "@/components/dashboard/agency-inventory-selector";
import { OverviewInsights } from "@/components/dashboard/overview-insights";
import { WorkspaceExcelExport } from "@/components/dashboard/workspace-excel-export";
import { AdminLoanSettingsPanel } from "@/components/dashboard/admin-loan-settings-panel";
import { AgencyPropertyList } from "@/components/dashboard/agency-property-list";
import { WorkspaceShell, WorkspaceSection, WorkspaceNavLink, SidebarCollapseButton } from "@/components/dashboard/workspace-shell";
import { AgencyOverviewRedesign } from "@/components/dashboard/agency-overview-redesign";
import {
  computeAgencyOverviewMetricsFallback,
  parseOverviewRange,
  type AgencyOverviewMetrics,
  type RecentOverviewActivity,
  type RecentOverviewEnquiry,
} from "@/lib/data/agency-overview";
import { UiIcon } from "@/components/ui-icon";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { currentUser } from "@/lib/auth";
import type { Lead, LoanLead, Property, ServiceProvider, User } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import { sevenDaysAgoIso } from "@/lib/dates";
import { addStaff, deleteAgency, deleteServiceProvider, logout, saveServiceProvider, setStaffActive, updateAgencyFeature, updateAgencyLoanProduct, updateStaff } from "@/app/actions";
import { Notice } from "@/components/platform";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EnquiriesTable } from "@/components/dashboard/enquiries-table";
import { AgencyLeadQr } from "@/components/dashboard/agency-lead-qr";
import { AgencyCatalogLink } from "@/components/dashboard/agency-catalog-link";
import { AgencyQrSecuritySettings } from "@/components/dashboard/agency-qr-security-settings";
import enquiryStyles from "@/components/dashboard/enquiry-item.module.css";
import { hasAgencyFeature, type AgencyFeature, type AgencyFeatures } from "@/lib/features";
import { getWhatsAppAccessSummary } from "@/lib/whatsapp/navigation";
import { isGlobalWhatsAppEnabled } from "@/lib/whatsapp/onboarding";
import { DashboardTools } from "@/components/tools/dashboard-tools";
import { HomeLoansBoard } from "@/components/dashboard/home-loans";
import { LOAN_PRODUCT_IMAGES, type LoanProductType } from "@/lib/loan-products";
import { AdminAnalyticsPanel } from "@/components/dashboard/admin-analytics";
import { OrderManagement } from "@/components/dashboard/order-management";
import { GuideWorkspace } from "@/components/guide/guide-workspace";
import { getGuideArticles } from "@/lib/real-estate-guide";
import { DemoWorkspace } from "@/app/demo/workspace";
import { ActionToast } from "@/components/dashboard/action-toast";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandMark } from "@/components/brand-mark";
import { DEMO_MODE } from "@/lib/demo/config";

type Agency = {
  id: string;
  name: string;
  public_catalog_slug: string;
  status: string;
  is_active: boolean;
  features: AgencyFeatures;
  logo_url: string;
  contact_name: string;
  contact_email: string;
  phone: string;
  whatsapp: string;
  website: string;
  registration_number: string;
  address: string;
  city: string;
  state: string;
  postal_code: string;
  service_areas: string;
  working_hours: string;
  description: string;
  card_title: string;
  card_tagline: string;
  card_color: string;
  card_accent: string;
  card_font: string;
  lat: number | null;
  lng: number | null;
  user_count: number;
  property_count: number;
  lead_count: number;
  open_lead_count: number;
  closed_lead_count: number;
  lost_lead_count: number;
  activity_count: number;
  enquiries?: DashboardLead[];
};
type DashboardProperty = Property & { agency_name?: string };
type DashboardLead = Lead & { agency_name?: string; property_title?: string; assignee_name?: string };
type DashboardServiceProvider = ServiceProvider & { agency_name?: string };
const ENQUIRIES_PER_PAGE = 10;
export const metadata: Metadata = { title: "Overview" };
const SERVICE_CATEGORIES = [
  "Plumber", "Electrician", "Painter", "Carpenter", "Mason / bricklayer", "Builder / construction contractor",
  "Civil engineer", "Structural engineer", "Architect", "Interior designer", "3D / space designer",
  "Property surveyor", "Property valuer / appraiser", "Property lawyer", "Property manager", "Home inspector",
  "Renovation contractor", "Demolition contractor", "Tile installer", "Flooring installer", "Roofer",
  "Waterproofing specialist", "Glazier", "Aluminium fabricator", "Welder / fabricator", "HVAC technician",
  "AC technician", "Lift / elevator technician", "Solar installer", "Appliance repair technician", "Cleaner",
  "Pest control", "Gardener", "Landscaper", "Locksmith", "Security / CCTV installer", "Mover / packer",
  "Borewell contractor", "Water tank service", "Drainage / septic service", "Other",
];

function ServiceProviderForm({
  agencies,
  provider,
  agencyId,
  superAdmin,
  lockAgency = false,
  compact = false,
}: {
  agencies: Agency[];
  provider?: ServiceProvider;
  agencyId?: string;
  superAdmin: boolean;
  lockAgency?: boolean;
  compact?: boolean;
}) {
  return (
    <form action={saveServiceProvider} className={`stack service-provider-form ${compact ? "is-compact" : ""}`}>
      {provider && <input type="hidden" name="id" value={provider.id} />}
      {lockAgency && agencyId ? <>
        <input type="hidden" name="agency_id" value={agencyId} />
        <p className="muted">Agency: {agencies.find((agency) => agency.id === agencyId)?.name || "Your agency"}</p>
      </> : superAdmin && (
        <label>Agency<select name="agency_id" defaultValue={provider?.agency_id || agencyId || ""} required>
          <option value="" disabled>Select an agency</option>
          {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name} · {agency.status}</option>)}
        </select></label>
      )}
      <div className="form-grid">
        <label>Provider name<input name="name" defaultValue={provider?.name || ""} required maxLength={100} placeholder="e.g. Ramesh Kumar" /></label>
        <label>Trade or service<select name="category" defaultValue={provider?.category || "Plumber"} required>
          {SERVICE_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
          {provider?.category && !SERVICE_CATEGORIES.includes(provider.category) && <option value={provider.category}>{provider.category} (current)</option>}
        </select></label>
        <label>Mobile number<input name="phone" type="tel" defaultValue={provider?.phone || ""} required maxLength={25} placeholder="+91 ..." /></label>
        <label>Email (optional)<input name="email" type="email" defaultValue={provider?.email || ""} maxLength={254} /></label>
        <label>Service area<input name="service_area" defaultValue={provider?.service_area || ""} required maxLength={200} placeholder="Locality or city" /></label>
        <label>Address (optional)<input name="address" defaultValue={provider?.address || ""} maxLength={500} /></label>
      </div>
      <label>Notes (optional)<textarea name="notes" defaultValue={provider?.notes || ""} maxLength={2000} placeholder="Services, working hours, or availability" /></label>
      <label className="service-provider-active"><input type="checkbox" name="is_active" defaultChecked={provider?.is_active ?? true} /> Available for referrals</label>
      <button type="submit" className={`btn ${compact ? "small" : ""}`}>{provider ? "Save contact" : "Add service provider"}</button>
    </form>
  );
}

function AgencyFeatureControl({ agency, feature, label }: { agency: Agency; feature: AgencyFeature; label: string }) {
  const enabled = agency.features[feature];
  return (
    <form action={updateAgencyFeature} className="agency-feature-control">
      <input type="hidden" name="agency_id" value={agency.id} />
      <input type="hidden" name="feature" value={feature} />
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      <span>{label}</span>
      <span className={`badge ${enabled ? "active" : "suspended"}`}>{enabled ? "Enabled" : "Disabled"}</span>
      <SubmitButton className="btn small workspace-secondary">{enabled ? "Disable" : "Enable"}</SubmitButton>
    </form>
  );
}

function AgencyLoanProductControl({ agencyId, product, enabled }: { agencyId: string; product: { id: string; label: string }; enabled: boolean }) {
  return <form action={updateAgencyLoanProduct} className="agency-feature-control">
    <input type="hidden" name="agency_id" value={agencyId} />
    <input type="hidden" name="loan_type" value={product.id} />
    <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
    <span className="agency-loan-product">{LOAN_PRODUCT_IMAGES[product.id] ? <Image src={LOAN_PRODUCT_IMAGES[product.id]} alt="" width={64} height={48} unoptimized /> : <span className="dashboard-sidebar-icon" aria-hidden="true">₹</span>}<span>{product.label}</span></span>
    <span className={`badge ${enabled ? "active" : "suspended"}`}>{enabled ? "Enabled" : "Disabled"}</span>
    <SubmitButton className="btn small workspace-secondary">{enabled ? "Disable" : "Enable"}</SubmitButton>
  </form>;
}

function Metric({ label, value, detail }: { label: string; value: number | string; detail: string }) {
  const normalizedLabel = label.toLowerCase();
  const icon = normalizedLabel.includes("enquir") ? "leads" : normalizedLabel.includes("team") ? "team" : normalizedLabel.includes("agenc") ? "agencies" : "properties";
  return (
    <article className="panel dashboard-metric">
      <p className="dashboard-metric-label"><span className="metric-icon"><SidebarIcon name={icon} /></span>{label}</p>
      <strong className="dashboard-metric-value">{value}</strong>
      <p className="dashboard-metric-detail">{detail}</p>
    </article>
  );
}

function AgencyDetails({
  agency,
  editable = false,
  superAdmin = false,
  primaryContact,
}: {
  agency: Agency;
  editable?: boolean;
  superAdmin?: boolean;
  primaryContact?: Pick<User, "name" | "email">;
}) {
  const hasLocation = agency.lat !== null && agency.lng !== null;
  const mapSrc = hasLocation
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${agency.lng! - 0.015}%2C${agency.lat! - 0.015}%2C${agency.lng! + 0.015}%2C${agency.lat! + 0.015}&layer=mapnik&marker=${agency.lat}%2C${agency.lng}`
    : undefined;

  return (
    <div className={`agency-details-card${editable ? " is-editable" : ""}`}>
      <div className="agency-details-copy">
        {agency.logo_url && <Image className="agency-logo-preview" src={agency.logo_url} alt={`${agency.name} logo`} width={72} height={72} unoptimized />}
        <h3>{agency.name}</h3>
        {primaryContact && <p><strong>Agency login</strong><span>{primaryContact.name} · {primaryContact.email}</span></p>}
        {agency.contact_name && <p><strong>Primary contact</strong><span>{agency.contact_name}</span></p>}
        {agency.contact_email && <p><strong>Business email</strong><a href={`mailto:${agency.contact_email}`}>{agency.contact_email}</a></p>}
        <p>
          <strong>Phone</strong>
          {agency.phone
            ? <a href={`tel:${agency.phone}`}>{agency.phone}</a>
            : <span>Phone not provided</span>}
        </p>
        {agency.whatsapp && <p><strong>WhatsApp</strong><a href={`https://wa.me/${agency.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{agency.whatsapp}</a></p>}
        {agency.website && <p><strong>Website</strong><a href={agency.website} target="_blank" rel="noreferrer">{agency.website}</a></p>}
        {agency.registration_number && <p><strong>Registration / RERA</strong><span>{agency.registration_number}</span></p>}
        <p><strong>Office address</strong><span>{[agency.address, agency.city, agency.state, agency.postal_code].filter(Boolean).join(", ") || "Address not provided"}</span></p>
        {agency.service_areas && <p><strong>Service areas</strong><span>{agency.service_areas}</span></p>}
        {agency.working_hours && <p><strong>Working hours</strong><span>{agency.working_hours}</span></p>}
        {agency.description && <p><strong>About the agency</strong><span>{agency.description}</span></p>}
        {hasLocation && (
          <a
            className="agency-map-link"
            href={`https://www.openstreetmap.org/?mlat=${agency.lat}&mlon=${agency.lng}#map=15/${agency.lat}/${agency.lng}`}
            target="_blank"
            rel="noreferrer"
          >
            Open location in map
          </a>
        )}
      </div>
      {!editable && (mapSrc ? (
        <iframe
          className="agency-dashboard-map"
          title={`${agency.name} office location`}
          src={mapSrc}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="agency-map-placeholder">
          <span>Map location not added</span>
          <small>Add latitude and longitude when registering to display an office map here.</small>
        </div>
      ))}
      {editable && <AgencyProfileEditor agency={agency} superAdmin={superAdmin} />}
    </div>
  );
}

function SidebarIcon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></>,
    agencies: <><path d="M3 21h18" /><path d="M5 21V7l7-4 7 4v14" /><path d="M9 21v-5h6v5M9 9h.01M15 9h.01" /></>,
    properties: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9M9 21v-7h6v7" /></>,
    leads: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 8v6m3-3h-6" /></>,
    loans: <><path d="M3 10h18" /><path d="M5 10v10h14V10M4 20h16" /><path d="M7 6h10M9 3h6" /><path d="M9 14h6" /></>,
    tools: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 11h2m4 0h2M8 15h2m4 0h2" /><path d="M10 19v-2h4v2" /></>,
    team: <><path d="M16 21v-2a4 4 0 0 0-3-3.87" /><path d="M8 21v-2a4 4 0 0 1 4-4h1" /><circle cx="9" cy="7" r="4" /><path d="M18 8a4 4 0 0 1 0 8" /></>,
    services: <><path d="m14.7 6.3 3 3" /><path d="M4 20 14.7 9.3" /><path d="M12.2 5.8a5 5 0 0 0 6 6L21 14.6 17.6 18l-2.8-2.8a5 5 0 0 0-6-6L6 6.4l3.4-3.4z" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.9z" transform="translate(-1 -1)" /></>,
    logout: <><path d="M10 4H4v16h6M14 8l4 4-4 4M8 12h10" /></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    customers: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
    reports: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 17v-3M12 17v-5M16 17v-2" /></>,
    help: <><circle cx="12" cy="12" r="9.5" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" /><circle cx="12" cy="17" r="0.5" fill="currentColor" /></>,
    orders: <><path d="M16 3l4 4-4 4" /><path d="M20 7H4" /><path d="M8 21l-4-4 4-4" /><path d="M4 17h16" /></>,
  };

  return (
    <svg aria-hidden="true" className="dashboard-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ toast?: string; message?: string; leadsPage?: string; enquiryStatus?: string; enquirySearch?: string; assignedTo?: string; propertyId?: string; openAgency?: string; openLoanAgency?: string; range?: string }> }) {
  const query = await searchParams;
  if (DEMO_MODE) return <><ActionToast event={query.toast} /><DemoWorkspace guideArticles={getGuideArticles()} /></>;
  const user = await currentUser();
  if (!user) redirect("/no-access");
  if (user.role !== "super_admin" && (user.agency_status !== "approved" || user.agency_is_active === false)) {
    const supabase = await createSupabaseServerClient();
    const { data: agency } = user.agency_id
      ? await supabase.from("agencies").select("name,rejection_reason").eq("id", user.agency_id).maybeSingle()
      : { data: null };
    const suspended = user.agency_status === "suspended";
    const rejected = user.agency_status === "rejected";
    const inactive = user.agency_is_active === false;
    return (
      <WorkspaceShell theme="agency" defaultView="overview" allowedViews={[]}>
        <ActionToast event={query.toast} />
        <aside className="dashboard-sidebar">
          <Link className="dashboard-sidebar-brand" href="/"><BrandMark size={40} /><span className="dashboard-sidebar-brandtext">{agency?.name || "NAMMABHOOMI"}<small>WORKSPACE</small></span></Link>
          <div className="dashboard-sidebar-account"><span className="dashboard-sidebar-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="dashboard-sidebar-account-copy"><strong>{user.name}</strong><small>Agency workspace</small></span></div>
          <p className="dashboard-sidebar-label">WORKSPACE</p>
          <nav aria-label="Dashboard sections" className="dashboard-sidebar-nav"><Link href="/dashboard" aria-current="page">Account status</Link></nav>
          <div className="dashboard-sidebar-bottom"><form action={logout}><button className="dashboard-sidebar-signout" type="submit"><SidebarIcon name="logout" /> Sign out</button></form></div>
        </aside>
        <main className="dashboard-main">
          <div className="workspace dashboard">
          <header className="workspace-topbar"><div><span className="workspace-status-dot" /> Agency workspace</div><div className="workspace-topbar-actions"><ThemeToggle compact /><form action={logout}><button className="dashboard-topbar-signout" type="submit">Sign out</button></form></div></header>
          <section className="dashboard-content">
            <div className="workspace-title"><div><p className="kicker">WORKSPACE ACCESS</p><h1>{suspended ? "Access suspended" : rejected ? "Application not approved" : inactive ? "Workspace inactive" : "Awaiting approval"}</h1><p className="muted">{suspended ? "Your agency workspace is suspended. Contact NammaBhoomi support for help restoring access." : rejected ? "Your agency registration was not approved. Contact NammaBhoomi support if you need more information." : inactive ? "Your agency workspace has been deactivated. Contact NammaBhoomi support to restore access." : "Your registration and RERA documents are waiting for review. Dashboard access will be available after approval."}</p>{rejected && agency?.rejection_reason && <p><strong>Reason:</strong> {agency.rejection_reason}</p>}</div></div>
          </section>
          </div>
        </main>
      </WorkspaceShell>
    );
  }
  const isSuperAdmin = user.role === "super_admin";
  const toolsEnabled = hasAgencyFeature(user, "tools");
  const homeLoansEnabled = hasAgencyFeature(user, "home_loans");
  const loansEnabled = hasAgencyFeature(user, "loans");
  const guideEnabled = hasAgencyFeature(user, "real_estate_guide");
  const globalWhatsAppEnabled = await isGlobalWhatsAppEnabled();
  const whatsappAccess = getWhatsAppAccessSummary({ user, globalEnabled: globalWhatsAppEnabled });
  const guideArticles = guideEnabled ? getGuideArticles() : [];
  const supabase = await createSupabaseServerClient();
  const parsedPage = Number(query.leadsPage);
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 1_000_000 ? parsedPage : 1;
  const enquiryStatuses = ["new", "contacted", "visit", "visit scheduled", "negotiating", "closed", "lost"];
  const enquiryStatus = enquiryStatuses.includes(query.enquiryStatus || "") ? query.enquiryStatus! : "";
  const enquirySearch = (query.enquirySearch || "").trim().slice(0, 100).replace(/[,%_*()]/g, " ").trim();
  const assignedTo = /^[0-9a-f-]{36}$/i.test(query.assignedTo || "") ? query.assignedTo! : "";
  const propertyId = /^[a-zA-Z0-9-]{1,100}$/.test(query.propertyId || "") ? query.propertyId! : "";
  const overviewRange = parseOverviewRange(query.range);
  const trendStart = new Date();
  trendStart.setDate(1);
  trendStart.setMonth(trendStart.getMonth() - 5);
  const trendStartDate = trendStart.toISOString().slice(0, 10);
  const sevenDaysAgo = sevenDaysAgoIso();
  const [propertyResult, leadResult, allLeadCountResult, summaryResult, staffResult, recentEnquiryResult, chartLeadResult, propertyDealsResult, overviewRpcResult, overviewRecentLeadsResult, agencyActivityResult] = await Promise.all([
    (() => {
      const propertiesQuery = supabase.from("properties").select("*").order("created_at", { ascending: false });
      return isSuperAdmin ? propertiesQuery : propertiesQuery.eq("agency_id", user.agency_id || "");
    })(),
    (() => {
      let leadsQuery = supabase.from("leads")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
      if (!isSuperAdmin) leadsQuery = leadsQuery.eq("agency_id", user.agency_id || "");
      if (enquiryStatus) leadsQuery = leadsQuery.eq("status", enquiryStatus);
      if (enquirySearch) leadsQuery = leadsQuery.ilike("name", `%${enquirySearch}%`);
      if (assignedTo) leadsQuery = leadsQuery.eq("assigned_to", assignedTo);
      if (propertyId) leadsQuery = leadsQuery.eq("property_id", propertyId);
      return leadsQuery.range((requestedPage - 1) * ENQUIRIES_PER_PAGE, requestedPage * ENQUIRIES_PER_PAGE - 1);
    })(),
    (() => {
      const countQuery = supabase.from("leads").select("id", { count: "exact", head: true });
      return isSuperAdmin ? countQuery : countQuery.eq("agency_id", user.agency_id || "");
    })(),
    supabase.rpc("realty_dashboard_summary", {}),
    (() => {
      const staffQuery = supabase.from("profiles").select("id,name,email,role,agency_id,is_active").neq("role", "super_admin").order("name");
      return isSuperAdmin ? staffQuery : staffQuery.eq("agency_id", user.agency_id || "");
    })(),
    (() => {
      const recentQuery = supabase.from("leads").select("id", { count: "exact", head: true }).gte("created_at", sevenDaysAgo);
      return isSuperAdmin ? recentQuery : recentQuery.eq("agency_id", user.agency_id || "");
    })(),
    (() => {
      let trendQuery = supabase.from("leads").select("created_at,status").order("created_at", { ascending: true });
      if (isSuperAdmin) trendQuery = trendQuery.gte("created_at", trendStartDate);
      if (!isSuperAdmin) trendQuery = trendQuery.eq("agency_id", user.agency_id || "");
      return trendQuery.range(0, 4999);
    })(),
    (() => {
      let dealsQuery = supabase.from("property_deals").select("*").order("deal_date", { ascending: false }).order("created_at", { ascending: false });
      if (!isSuperAdmin) dealsQuery = dealsQuery.eq("agency_id", user.agency_id || "");
      return dealsQuery;
    })(),
    !isSuperAdmin
      ? supabase.rpc("realty_agency_overview_metrics", { target_days: overviewRange.days })
      : Promise.resolve({ data: null, error: null }),
    !isSuperAdmin
      ? supabase
          .from("leads")
          .select("id,name,phone,email,source,status,requirements,property_id,assigned_to,created_at")
          .eq("agency_id", user.agency_id || "")
          .order("created_at", { ascending: false })
          .limit(6)
      : Promise.resolve({ data: [], error: null }),
    !isSuperAdmin
      ? supabase
          .from("activity")
          .select("id,actor,action,created_at")
          .eq("agency_id", user.agency_id || "")
          .order("created_at", { ascending: false })
          .limit(6)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const serviceProviderResult = toolsEnabled
    ? await (() => {
        const providersQuery = supabase.from("service_providers").select("*").order("category").order("name");
        return isSuperAdmin ? providersQuery : providersQuery.eq("agency_id", user.agency_id || "");
      })()
    : null;
  const rawProperties = supabaseData(propertyResult.data, propertyResult.error, "Unable to load properties");
  const rawLeads = supabaseData(leadResult.data, leadResult.error, "Unable to load enquiries");
  const rawServiceProviders: ServiceProvider[] = serviceProviderResult
    ? supabaseData(serviceProviderResult.data, serviceProviderResult.error, "Unable to load service providers. Apply sql/migrations/20261103_service_provider_directory.sql.")
    : [];
  const summary = supabaseData(summaryResult.data, summaryResult.error, "Unable to load dashboard summary. Apply sql/migrations/20261101_dashboard_summary.sql")?.[0];
  const trendLeads = supabaseData(chartLeadResult.data, chartLeadResult.error, "Unable to load overview enquiry chart");
  const rawPropertyDeals = supabaseData(propertyDealsResult.data, propertyDealsResult.error, "Unable to load order management. Apply sql/migrations/20261229_property_deal_management.sql");
  if (!summary || leadResult.count === null || allLeadCountResult.count === null) throw new Error("Unable to load dashboard counts.");
  if (recentEnquiryResult.error) throw new Error("Unable to load recent enquiry counts.");
  const recentEnquiryCount = recentEnquiryResult.count ?? 0;
  const filteredLeadCount = leadResult.count;
  const totalLeadCount = allLeadCountResult.count;
  const activeLeads = summary.open_leads;
  const totalLeadPages = Math.max(1, Math.ceil(filteredLeadCount / ENQUIRIES_PER_PAGE));
  if (requestedPage > totalLeadPages) {
    redirect(`/dashboard?leadsPage=${totalLeadPages}&enquiryStatus=${encodeURIComponent(enquiryStatus)}&enquirySearch=${encodeURIComponent(enquirySearch)}&assignedTo=${encodeURIComponent(assignedTo)}&propertyId=${encodeURIComponent(propertyId)}#leads`);
  }
  const staff: User[] = supabaseData(staffResult.data, staffResult.error, "Unable to load agency users");
  const agencyAdminsById = new Map<string, User>();
  for (const member of staff) {
    if (member.role === "agency_admin" && member.agency_id && !agencyAdminsById.has(member.agency_id)) {
      agencyAdminsById.set(member.agency_id, member);
    }
  }
  const staffById = new Map(staff.map((member) => [member.id, member.name]));
  const propertyTitleById = new Map(rawProperties.map((property) => [property.id, property.title]));
  let agencies: Agency[] = [];
  let agencyDetails: Agency | undefined;
  if (isSuperAdmin) {
    const agencyResult = await supabase.from("agencies").select("*").order("created_at", { ascending: false });
    const agencyRows = supabaseData(agencyResult.data, agencyResult.error, "Unable to load agencies");
    agencies = await Promise.all(agencyRows.map(async (agency) => {
      const [leadCount, openLeadCount, closedLeadCount, agencyLeadResult] = await Promise.all([
        supabase.from("leads").select("id", { count: "exact", head: true }).eq("agency_id", agency.id),
        supabase.from("leads").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).not("status", "in", "(closed,lost)"),
        supabase.from("leads").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).eq("status", "closed"),
        supabase.from("leads").select("*").eq("agency_id", agency.id).order("created_at", { ascending: false }).order("id", { ascending: false }),
      ]);
      if (leadCount.error || openLeadCount.error || closedLeadCount.error || agencyLeadResult.error) {
        throw new Error("Unable to load agency enquiry totals.");
      }
      const total = leadCount.count ?? 0;
      const open = openLeadCount.count ?? 0;
      const closed = closedLeadCount.count ?? 0;
      const enquiries: DashboardLead[] = supabaseData(agencyLeadResult.data, agencyLeadResult.error, "Unable to load agency enquiries").map((lead) => ({
        ...lead,
        agency_name: agency.name,
        property_title: lead.property_id ? propertyTitleById.get(lead.property_id) : undefined,
        assignee_name: lead.assigned_to ? staffById.get(lead.assigned_to) : undefined,
      }));
      return {
        ...agency,
        user_count: staff.filter((member) => member.agency_id === agency.id).length,
        property_count: rawProperties.filter((property) => property.agency_id === agency.id).length,
        lead_count: total,
        open_lead_count: open,
        closed_lead_count: closed,
        lost_lead_count: Math.max(0, total - open - closed),
        activity_count: 0,
        enquiries,
      };
    }));
  } else if (user.agency_id) {
    const { data, error } = await supabase.from("agencies").select("*").eq("id", user.agency_id).maybeSingle();
    const agency = supabaseData(data, error, "Unable to load your agency profile");
    agencyDetails = {
      ...agency,
      user_count: staff.filter((member) => member.agency_id === agency.id).length,
      property_count: 0,
      lead_count: totalLeadCount,
      open_lead_count: activeLeads,
      closed_lead_count: 0,
      lost_lead_count: 0,
      activity_count: 0,
    };
  }
  const agenciesById = new Map(agencies.map((agency) => [agency.id, agency.name]));
  const propertyDeals = rawPropertyDeals.map((deal) => ({ ...deal, agency_name: agenciesById.get(deal.agency_id) || agencyDetails?.name }));
  const dealAgencies = isSuperAdmin ? agencies.map((agency) => ({ id: agency.id, name: agency.name })) : agencyDetails ? [{ id: agencyDetails.id, name: agencyDetails.name }] : [];
  const dealProperties = rawProperties.map((property) => ({ ...property, agency_name: agenciesById.get(property.agency_id) || agencyDetails?.name }));
  const loanProductResult = isSuperAdmin
    ? await supabase.from("agency_loan_products").select("agency_id,loan_type,enabled")
    : null;
  const agencyLoanProducts = loanProductResult
    ? supabaseData(loanProductResult.data, loanProductResult.error, "Unable to load agency loan products. Apply sql/migrations/20261130_agency_loan_products.sql") as { agency_id: string; loan_type: LoanProductType; enabled: boolean }[]
    : [];
  const loanTypeResult = isSuperAdmin
    ? await supabase.from("loan_types").select("code,name,is_active").order("sort_order").order("name")
    : null;
  const loanCatalog = loanTypeResult
    ? supabaseData(loanTypeResult.data, loanTypeResult.error, "Unable to load loan types. Apply sql/migrations/20261202_loan_masters.sql")
      .filter((item) => item.is_active).map((item) => ({ id: item.code, label: item.name }))
    : [];
  const properties: DashboardProperty[] = rawProperties.map((property) => ({
    ...property,
    agency_name: agenciesById.get(property.agency_id) || agencyDetails?.name,
  }));
  const leads: DashboardLead[] = rawLeads.map((lead) => ({
    ...lead,
    agency_name: agenciesById.get(lead.agency_id) || agencyDetails?.name,
    property_title: lead.property_id ? propertyTitleById.get(lead.property_id) : undefined,
    assignee_name: lead.assigned_to ? staffById.get(lead.assigned_to) : undefined,
  }));
  const serviceProviders: DashboardServiceProvider[] = rawServiceProviders.map((provider) => ({
    ...provider,
    agency_name: agenciesById.get(provider.agency_id) || agencyDetails?.name,
  }));
  const serviceProviderGroups = isSuperAdmin
    ? [
        ...agencies.map((agency) => ({
          id: agency.id,
          name: agency.name,
          providers: serviceProviders.filter((provider) => provider.agency_id === agency.id),
        })),
        ...(serviceProviders.some((provider) => !agenciesById.has(provider.agency_id))
          ? [{ id: "unassigned", name: "Unassigned agency", providers: serviceProviders.filter((provider) => !agenciesById.has(provider.agency_id)) }]
          : []),
      ]
    : [{ id: user.agency_id || "", name: agencyDetails?.name || "Your agency", providers: serviceProviders }];
  const loanLeadResult = homeLoansEnabled
    ? await (() => {
        const loanQuery = supabase.from("loan_leads").select("*").order("created_at", { ascending: false });
        return isSuperAdmin ? loanQuery : loanQuery.eq("agency_id", user.agency_id || "");
      })()
    : null;
  const loanLeads = loanLeadResult
    ? supabaseData(loanLeadResult.data, loanLeadResult.error, "Unable to load home-loan leads") as LoanLead[]
    : [];
  const homeLoanRows = loanLeads.map((lead) => ({
    ...lead,
    agency_name: agenciesById.get(lead.agency_id) || agencyDetails?.name,
    property_title: lead.property_id ? propertyTitleById.get(lead.property_id) : undefined,
    assignee_name: lead.assigned_to ? staffById.get(lead.assigned_to) : undefined,
  }));
  const [loanUpdatesResult, supportInboxResult] = isSuperAdmin
    ? await Promise.all([
        supabase.from("activity")
          .select("id,agency_id,actor,action,created_at")
          .like("action", "Updated home-loan request:%")
          .order("created_at", { ascending: false })
          .limit(8),
        supabase.from("activity")
          .select("id,agency_id,actor,action,created_at")
          .or("action.like.[Support Contact]%,action.like.[Listing Report]%,action.like.[Privacy Request]%")
          .order("created_at", { ascending: false })
          .limit(12),
      ])
    : [null, null];
  const recentLoanUpdates = loanUpdatesResult
    ? supabaseData(loanUpdatesResult.data, loanUpdatesResult.error, "Unable to load recent loan updates")
    : [];
  const recentSupportItems = supportInboxResult
    ? supabaseData(supportInboxResult.data, supportInboxResult.error, "Unable to load support and trust reports")
    : [];
  const agencyName = agencyDetails?.name;
  const pendingProperties = summary.pending;
  const pendingAgencies = summary.pending_agencies;
  const newEnquiriesDetail = recentEnquiryCount === 0 ? "No new enquiries in the last seven days" : "Submitted in the last seven days";
  const currentMonth = new Date();
  const monthStart = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, "0")}-01`;
  const monthClosedDeals = propertyDeals.filter((deal) => deal.status === "closed" && deal.deal_date >= monthStart);
  const monthCommissionEarned = monthClosedDeals.reduce((total, deal) => total + Number(deal.commission_amount), 0);
  const monthCommissionPaid = monthClosedDeals.reduce((total, deal) => total + Number(deal.commission_paid), 0);
  const trendMonthKeys = Array.from({ length: 6 }, (_, index) => {
    const month = new Date(trendStart.getFullYear(), trendStart.getMonth() + index, 1);
    return { key: `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`, label: new Intl.DateTimeFormat("en-IN", { month: "short" }).format(month) };
  });
  const overviewMonths = trendMonthKeys.map(({ key, label }) => ({
    label,
    listings: rawProperties.filter((property) => property.created_at?.slice(0, 7) === key).length,
    enquiries: trendLeads.filter((lead) => lead.created_at?.slice(0, 7) === key).length,
    deals: propertyDeals.filter((deal) => deal.deal_date?.slice(0, 7) === key).length,
  }));
  const overviewPropertyStatuses = [
    { label: "Published", value: summary.published, color: "#648d67" },
    { label: "Pending review", value: summary.pending, color: "#c49b4d" },
    { label: "Sold", value: summary.sold, color: "#7381aa" },
    { label: "Rented", value: summary.rented, color: "#61a0a0" },
    { label: "Withdrawn", value: summary.withdrawn, color: "#9b8774" },
    { label: "Rejected", value: summary.rejected, color: "#bd776d" },
  ];
  const overviewEnquiryStatuses = [
    { label: "New", value: trendLeads.filter((lead) => lead.status === "new").length, color: "#648d67" },
    { label: "Contacted", value: trendLeads.filter((lead) => lead.status === "contacted").length, color: "#c49b4d" },
    { label: "Visit scheduled", value: trendLeads.filter((lead) => ["visit", "visit scheduled"].includes(lead.status)).length, color: "#7381aa" },
    { label: "Negotiating", value: trendLeads.filter((lead) => lead.status === "negotiating").length, color: "#61a0a0" },
    { label: "Closed", value: trendLeads.filter((lead) => lead.status === "closed").length, color: "#789477" },
    { label: "Lost", value: trendLeads.filter((lead) => lead.status === "lost").length, color: "#bd776d" },
  ];
  const overviewAgencies = isSuperAdmin
    ? [...agencies].sort((a, b) => (b.property_count + b.lead_count) - (a.property_count + a.lead_count)).slice(0, 8).map((agency) => ({ name: agency.name, listings: agency.property_count, enquiries: agency.lead_count }))
    : [];
  const navigation = isSuperAdmin
    ? [
        { label: "Overview", href: "#overview", icon: "overview" },
        { label: "Agencies", href: "#agencies", icon: "agencies" },
        { label: "Agency approvals", href: "/dashboard/admin/agencies", icon: "activity" },
        ...(guideEnabled ? [{ label: "Real estate guide", href: "#guide", icon: "activity" }] : []),
        { label: "Properties", href: "#inventory", icon: "properties", count: pendingProperties },
        { label: "Orders & commission", href: "#orders", icon: "orders" },
        ...(homeLoansEnabled ? [{ label: "Agency Loan Details", href: "#home-loans", icon: "loans" }] : []),
        { label: "Loans", href: "#loans", icon: "loans" },
        { label: "Loan settings", href: "#loan-settings", icon: "settings" },
        { label: "Analytics", href: "#analytics", icon: "activity" },
        { label: "Team", href: "#team", icon: "team" },
        ...(toolsEnabled ? [
          { label: "Tools", href: "#tools", icon: "tools" },
          { label: "Service providers", href: "#services", icon: "services" },
        ] : []),
      ]
    : [
        { label: "Overview", href: "#overview", icon: "overview" },
        { label: "Properties", href: "#inventory", icon: "properties" },
        { label: "Enquiries", href: "#leads", icon: "leads", count: activeLeads },
        { label: "Customers", href: "/dashboard/leads/new", icon: "customers" },
        { label: "Team", href: "#team", icon: "team" },
        { label: "Deals", href: "#orders", icon: "orders" },
        ...(toolsEnabled ? [{ label: "Service providers", href: "#services", icon: "services" }] : []),
        ...(homeLoansEnabled ? [{ label: "Loans", href: "#home-loans", icon: "loans" }] : loansEnabled ? [{ label: "Loans", href: "/dashboard/loans", icon: "loans" }] : []),
        ...(toolsEnabled ? [{ label: "Tools", href: "#tools", icon: "tools" }] : []),
        ...(guideEnabled ? [{ label: "Real estate guide", href: "#guide", icon: "activity" }] : []),
        { label: "Reports", href: "/api/dashboard/export", icon: "reports" },
        { label: "Settings", href: "#agency-details", icon: "settings" },
      ];

  const agencyOverviewMetrics: AgencyOverviewMetrics | null = !isSuperAdmin
    ? (() => {
        const rpcData = overviewRpcResult?.data as (AgencyOverviewMetrics & { authorized?: boolean }) | null;
        if (!overviewRpcResult?.error && rpcData && rpcData.authorized !== false && Array.isArray(rpcData.series)) {
          return rpcData;
        }
        return computeAgencyOverviewMetricsFallback({
          properties: rawProperties,
          leads: trendLeads,
          deals: rawPropertyDeals,
          teamCount: summary.team_count,
          serviceProvidersCount: rawServiceProviders.length,
          days: overviewRange.days,
        });
      })()
    : null;

  const agencyOverviewRecentEnquiries: RecentOverviewEnquiry[] = !isSuperAdmin
    ? (!overviewRecentLeadsResult.error && overviewRecentLeadsResult.data ? overviewRecentLeadsResult.data : rawLeads.slice(0, 6)).map((lead) => ({
        id: lead.id,
        name: lead.name,
        phone: lead.phone,
        email: lead.email || "",
        source: lead.source,
        status: lead.status,
        requirements: lead.requirements,
        property_title: lead.property_id ? propertyTitleById.get(lead.property_id) : undefined,
        assignee_name: lead.assigned_to ? staffById.get(lead.assigned_to) : undefined,
        created_at: lead.created_at,
      }))
    : [];

  const agencyOverviewRecentActivity: RecentOverviewActivity[] = !isSuperAdmin && !agencyActivityResult.error && agencyActivityResult.data
    ? agencyActivityResult.data
    : [];

  return (
    <WorkspaceShell theme={isSuperAdmin ? "platform" : "agency"} defaultView={isSuperAdmin ? "agencies" : "overview"} allowedViews={isSuperAdmin ? ["overview", "agencies", "inventory", "orders", "team", "loans", "loan-settings", "analytics", "guide", ...(homeLoansEnabled ? ["home-loans"] : []), ...(toolsEnabled ? ["tools", "services"] : [])] : ["overview", "agency-details", "inventory", "orders", "leads", ...(guideEnabled ? ["guide"] : []), ...(homeLoansEnabled ? ["home-loans"] : []), ...(toolsEnabled ? ["tools", "services"] : []), "team"]}>
      <ActionToast event={query.toast} />
      <aside className="dashboard-sidebar">
        <Link className="dashboard-sidebar-brand" href="/">
          <BrandMark size={40} />
          <span className="dashboard-sidebar-brandtext">{isSuperAdmin ? "NAMMABHOOMI" : agencyName || "AGENCY"}<small>WORKSPACE</small></span>
        </Link>

        <div className="dashboard-sidebar-account">
          <span className="dashboard-sidebar-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <span className="dashboard-sidebar-account-copy">
            <strong>{user.name}</strong>
            <small>{isSuperAdmin ? "Super admin" : agencyName || "Agency workspace"}</small>
          </span>
        </div>

        <p className="dashboard-sidebar-label">WORKSPACE</p>
        <nav aria-label="Dashboard sections" className="dashboard-sidebar-nav">
          {navigation.map((item) => (
            item.href.startsWith("/") ? (
              <Link href={item.href} key={`${item.label}-${item.href}`} title={item.label} prefetch={item.href.startsWith("/api/") ? false : undefined}>
                <SidebarIcon name={item.icon} />
                <span>{item.label}</span>
                {item.count ? <small>{item.count}</small> : null}
              </Link>
            ) : (
              <WorkspaceNavLink href={item.href} key={`${item.label}-${item.href}`} title={item.label}>
                <SidebarIcon name={item.icon} />
                <span>{item.label}</span>
                {item.count ? <small>{item.count}</small> : null}
              </WorkspaceNavLink>
            )
          ))}
        </nav>

        {whatsappAccess.navItems.length > 0 && (
          <>
            <p className="dashboard-sidebar-label">WHATSAPP</p>
            <nav aria-label="WhatsApp sections" className="dashboard-sidebar-nav">
              {whatsappAccess.navItems.map((item) => (
                <Link href={item.href} key={`${item.label}-${item.href}`} title={item.label}>
                  <SidebarIcon name={item.icon} />
                  <span>{item.label}</span>
                </Link>
              ))}
            </nav>
          </>
        )}

        <div className="dashboard-sidebar-bottom">
          <Link className="dashboard-sidebar-add" href="/dashboard/properties/new" title="Add property"><span>+</span><span>Add property</span></Link>
          <Link className="dashboard-sidebar-public" href="/faq" title="Help Center"><UiIcon name="help" size={16} /><span>Help Center</span></Link>
          <Link className="dashboard-sidebar-public" href="/" title="View public website"><UiIcon name="home" size={16} /><span>View public website</span></Link>
          <SidebarCollapseButton />
          <form action={logout}>
            <button className="dashboard-sidebar-signout" type="submit" title="Sign out">
              <SidebarIcon name="logout" /><span>Sign out</span>
            </button>
          </form>
        </div>
      </aside>
      <div className="dashboard-main">
        <main className={`workspace dashboard ${isSuperAdmin ? "platform-dashboard-page" : "agency-dashboard-page"}`}>
        <header className="workspace-topbar">
          <div><span className="workspace-status-dot" /> {isSuperAdmin ? "Platform control center" : "Agency workspace"}</div>
          <div className="workspace-topbar-actions">
            <ThemeToggle compact />
            <details className="dashboard-user-menu">
              <summary aria-label={`Account menu for ${user.name}`}>
                <span className="dashboard-user-avatar">{user.name.trim().slice(0, 1).toUpperCase()}</span>
                <span className="dashboard-user-copy"><strong>{user.name}</strong><small>{isSuperAdmin ? "Administrator" : agencyName || "Agency workspace"}</small></span>
                <span className="dashboard-user-chevron" aria-hidden="true">⌄</span>
              </summary>
              <div className="dashboard-user-menu-panel">
                <strong>{user.name}</strong><small>{user.email}</small>
                <form action={logout}><button className="dashboard-topbar-signout" type="submit">Sign out</button></form>
              </div>
            </details>
          </div>
        </header>
        <Notice message={query.message} />
        <WorkspaceSection id="overview">
        {!isSuperAdmin && agencyOverviewMetrics ? (
          <>
            <AgencyOverviewRedesign
              agencyName={agencyName || "Your agency"}
              rangeKey={overviewRange.key}
              rangeLabel={overviewRange.label}
              metrics={agencyOverviewMetrics}
              recentEnquiries={agencyOverviewRecentEnquiries}
              recentActivity={agencyOverviewRecentActivity}
            />
            {agencyDetails && <div style={{ marginTop: 20 }}><AgencyLeadQr agencyId={agencyDetails.id} agencyName={agencyDetails.name} publicSlug={agencyDetails.public_catalog_slug} /></div>}
          </>
        ) : (
        <>
        <section className={`dashboard-hero ${isSuperAdmin ? "dashboard-hero-admin" : "dashboard-hero-agency"}`}>
          <div className="dashboard-hero-copy">
            <p className="kicker">{isSuperAdmin ? "PLATFORM ADMINISTRATION" : "AGENCY WORKSPACE"}</p>
            <h1>
              {isSuperAdmin ? "Your platform, at a glance." : <>Welcome back, <em>{user.name}.</em></>}
            </h1>
            <p className="muted">
              {isSuperAdmin
                ? "Manage agency profiles, listings, enquiries, teams, and account access across the platform."
                : `${agencyName || "Your agency"} · Manage your listings, customer enquiries, and team in one place.`}
            </p>
          </div>
          <div className="hero-actions"><WorkspaceExcelExport />{!isSuperAdmin && <Link className="btn workspace-secondary" href="/dashboard/leads/new">+ Add enquiry</Link>}<Link className="btn" href="/dashboard/properties/new">+ Add property</Link></div>
        </section>



        <section aria-label="Dashboard summary" className="dashboard-metrics">
          <Metric label="Listings" value={summary.property_total} detail={summary.property_total ? `${summary.published} published · ${pendingProperties} pending` : "Add your first listing to get started"} />
          <Metric label="Active / sold" value={`${summary.published} / ${summary.sold}`} detail="Published listings and completed sales" />
          <Metric label="New enquiries (7d)" value={recentEnquiryCount} detail={newEnquiriesDetail} />
          <Metric label="Team" value={summary.team_count} detail={summary.team_count ? "People in your workspace" : "Invite your first teammate"} />
        </section>

        <OverviewInsights
          months={overviewMonths}
          propertyStatuses={overviewPropertyStatuses}
          enquiryStatuses={overviewEnquiryStatuses}
          agencies={overviewAgencies}
          totals={{ properties: summary.property_total, enquiries: totalLeadCount, orders: propertyDeals.length, providers: serviceProviders.length, loans: homeLoanRows.length, team: summary.team_count, agencies: isSuperAdmin ? agencies.length : 0 }}
        />

        <div className="workspace-overview-grid">
          <article className="panel workspace-priorities">
            <div className="workspace-card-heading"><div><p className="kicker">YOUR NEXT STEPS</p><h2>Needs your attention</h2></div><span className="workspace-round-icon"><SidebarIcon name="activity" /></span></div>
            {isSuperAdmin && <a className="workspace-task" href="#agencies"><span className="workspace-task-icon"><SidebarIcon name="agencies" /></span><span><strong>Agency approvals</strong><small>Review registrations and manage workspace access</small></span><b>{pendingAgencies}</b><span>→</span></a>}
            <a className="workspace-task" href="#inventory"><span className="workspace-task-icon"><SidebarIcon name="properties" /></span><span><strong>{isSuperAdmin ? "Listing review" : "Your property inventory"}</strong><small>{pendingProperties} pending · keep availability up to date</small></span><b>{summary.property_total}</b><span>→</span></a>
            {!isSuperAdmin && <a className="workspace-task" href="#leads"><span className="workspace-task-icon"><SidebarIcon name="leads" /></span><span><strong>Customer follow-ups</strong><small>Open conversations waiting for their next step</small></span><b>{activeLeads}</b><span>→</span></a>}
            <a className="workspace-task" href="#team"><span className="workspace-task-icon"><SidebarIcon name="team" /></span><span><strong>{isSuperAdmin ? "People & access" : "Your team"}</strong><small>{isSuperAdmin ? "Manage agency roles and accounts" : "Find your agents and manage team access"}</small></span><b>{summary.team_count}</b><span>→</span></a>
          </article>
          <article className="panel workspace-inventory-summary">
            <p className="kicker">INVENTORY SNAPSHOT</p><h2>A clearer view of your listings</h2>
            <div className="workspace-inventory-total"><strong>{summary.property_total}</strong><span>total properties</span></div>
            {[{ label: "Published", status: "published" }, { label: "Pending review", status: "pending" }, { label: "Sold", status: "sold" }, { label: "Rented", status: "rented" }, { label: "Withdrawn", status: "withdrawn" }, { label: "Rejected", status: "rejected" }].map(({ label, status }) => {
              const count = summary[status as "published" | "pending" | "sold" | "rented" | "withdrawn" | "rejected"];
              return <div className="workspace-progress" key={status}><div><span>{label}</span><strong>{count}</strong></div><progress aria-label={label} max={Math.max(summary.property_total, 1)} value={count} /></div>;
            })}
          </article>
        </div>
        <article className="panel order-overview-summary">
          <div><p className="kicker">THIS MONTH</p><h2>Property commission</h2><p className="muted">{monthClosedDeals.length} closed deal{monthClosedDeals.length === 1 ? "" : "s"} · {isSuperAdmin ? "across all agencies" : "for your agency"}</p></div>
          <div className="order-overview-totals"><span>Earned <strong>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(monthCommissionEarned)}</strong></span><span>Received <strong>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(monthCommissionPaid)}</strong></span></div>
          <a className="btn small workspace-secondary" href="#orders">View orders and reports</a>
        </article>
        {!isSuperAdmin && agencyDetails && <AgencyLeadQr agencyId={agencyDetails.id} agencyName={agencyDetails.name} publicSlug={agencyDetails.public_catalog_slug} />}
        <article className="panel workspace-get-started"><div><p className="kicker">{isSuperAdmin ? "BUILT FOR YOUR PLATFORM" : "MAKE YOUR NEXT MOVE"}</p><h2>{isSuperAdmin ? "Every workspace. One clear view." : "More time for clients. Less time searching."}</h2><p className="muted">{isSuperAdmin ? "Use the navigation to manage agencies, properties, customer enquiries and account access separately." : "Add a listing, record a customer enquiry, or update your business profile. Each task has its own space."}</p></div><div><Link className="btn" href="/dashboard/properties/new">+ Create listing</Link><Link className="btn workspace-secondary" href="/dashboard/leads/new">+ Add enquiry</Link></div></article>
        </>
        )}
        </WorkspaceSection>

        <WorkspaceSection id="orders" className="dashboard-section">
          <OrderManagement orders={propertyDeals} properties={dealProperties} agencies={dealAgencies} isAdmin={isSuperAdmin} agencyId={agencyDetails?.id || ""} />
        </WorkspaceSection>

        {isSuperAdmin && <WorkspaceSection id="analytics" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div><p className="kicker">SITE PERFORMANCE</p><h2>Analytics &amp; support inbox</h2></div>
            <p className="muted">Production page views alongside customer contact enquiries, listing reports, and privacy requests.</p>
          </div>
          <AdminAnalyticsPanel />
          <section className="panel dashboard-section" aria-label="Support, safety, and privacy inbox">
            <div className="dashboard-section-heading">
              <div><p className="kicker">TRUST &amp; SUPPORT LOG</p><h3>Contact enquiries, listing reports &amp; privacy requests</h3></div>
            </div>
            {recentSupportItems.length ? <div className="dashboard-list">{recentSupportItems.map((entry) => <article className="workspace-card" key={entry.id}><p><strong>{entry.action}</strong></p><p className="muted">{entry.actor} · {new Date(entry.created_at).toLocaleString("en-IN")}</p></article>)}</div> : <p className="muted">Submissions from Contact Us, Safety Center listing reports, and DPDP privacy requests appear here.</p>}
          </section>
        </WorkspaceSection>}

        {!isSuperAdmin && agencyDetails && (
          <WorkspaceSection id="agency-details" className="dashboard-section agency-profile-section">
            <div className="dashboard-section-heading">
              <div>
                <p className="kicker">YOUR BUSINESS PROFILE</p>
                <h2>Agency details</h2>
              </div>
              <div className="property-page-actions">
                <a className="btn small workspace-secondary" href="#services">Service providers</a>
                <span className={`badge ${agencyDetails.status}`}>{agencyDetails.status}</span>
              </div>
            </div>
            <AgencyDetails agency={agencyDetails} editable={user.role === "agency_admin"} primaryContact={agencyAdminsById.get(agencyDetails.id)} />
            <AgencyQrSecuritySettings agencyId={agencyDetails.id} />
            {whatsappAccess.canAccessHub && (
              <section className="panel agency-qr-security-card" aria-labelledby="agency-whatsapp-integration-title">
                <div>
                  <p className="kicker">INTEGRATIONS · META CLOUD API</p>
                  <h3 id="agency-whatsapp-integration-title">WhatsApp Business integration</h3>
                  <p className="muted">
                    Connect your agency&apos;s own WhatsApp Business Account via Meta Embedded Signup v4 and monitor connection readiness.
                  </p>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", flexWrap: "wrap" }}>
                  <Link className="btn small workspace-secondary" href="/dashboard/marketing/whatsapp">
                    Overview
                  </Link>
                  <Link className="btn small workspace-secondary" href="/dashboard/marketing/whatsapp/contacts">
                    Contacts &amp; consent
                  </Link>
                  <Link className="btn small workspace-secondary" href="/dashboard/marketing/whatsapp/templates">
                    Templates
                  </Link>
                  <Link className="btn small workspace-secondary" href="/dashboard/marketing/whatsapp/inbox">
                    Inbox
                  </Link>
                  {whatsappAccess.canManageIntegration && (
                    <Link className="btn small" href="/dashboard/settings/integrations/whatsapp">
                      Open WhatsApp settings
                    </Link>
                  )}
                </div>
              </section>
            )}
          </WorkspaceSection>
        )}

        {isSuperAdmin && (
          <WorkspaceSection id="agencies" className="dashboard-section">
            <div className="dashboard-section-heading">
              <div>
                <p className="kicker">AGENCY ADMINISTRATION</p>
                <h2>Manage agencies</h2>
              </div>
              <p className="muted">Edit profiles, control access, and manage each agency workspace and its data.</p>
            </div>
            {agencies.some((agency) => agency.status === "pending") && <section className="panel agency-approval-queue" aria-label="Pending agency approvals">
              <div><p className="kicker">REVIEW REQUIRED</p><h3>Agency approval queue</h3><p className="muted">New registrations stay locked until approved.</p></div>
              {agencies.filter((agency) => agency.status === "pending").map((agency) => <div className="agency-approval-item" key={agency.id}>
                <span><strong>{agency.name}</strong><small>{agency.contact_email || agency.phone || "Contact details not provided"}</small></span>
                <div className="agency-approval-actions"><Link className="btn small" href="/dashboard/admin/agencies">Review application</Link></div>
              </div>)}
            </section>}
            <div className="panel dashboard-list">
              <SearchableCollection label="Find an agency" items={agencies.map((agency) => ({ id: agency.id, search: `${agency.name} ${agency.phone} ${agency.status}`, content: (
                <details className="agency-row workspace-agency" key={agency.id} open={isSuperAdmin && query.openAgency === agency.id}><summary><span className="workspace-agency-avatar">{agency.name.slice(0, 1).toUpperCase()}</span><span><strong>{agency.name}</strong><small>{agency.user_count} people · {agency.property_count} properties · {agency.lead_count} enquiries ({agency.open_lead_count} open, {agency.closed_lead_count} closed, {agency.lost_lead_count} lost) · {agencyLoanProducts.filter((item) => item.agency_id === agency.id && item.enabled).length} loan types enabled</small></span><span className={`badge ${agency.status}`}>{agency.status}</span><span className="workspace-expand">Manage ↗</span></summary>
                  <div className="dashboard-agency-detail">
                    <AgencyCatalogLink agencyId={agency.id} agencyName={agency.name} status={agency.status} />
                    <AgencyDetails agency={agency} editable superAdmin primaryContact={agencyAdminsById.get(agency.id)} />
                      <section className="panel agency-feature-controls" aria-label={`${agency.name} feature access`}>
                        <h3>Feature access</h3>
                        <AgencyFeatureControl agency={agency} feature="home_loans" label="Home loans" />
                        <AgencyFeatureControl agency={agency} feature="tools" label="Tools (service providers)" />
                        <AgencyFeatureControl agency={agency} feature="real_estate_guide" label="Real estate guide link" />
                        <AgencyFeatureControl agency={agency} feature="whatsapp" label="WhatsApp Business integration" />
                      </section>
                    <details className="panel dashboard-agency-properties agency-inventory-dropdown">
                      <summary className="agency-inventory-summary" aria-label={`${agency.name} property inventory`}>
                        <span><small className="kicker">AGENCY INVENTORY</small><strong>{agency.name} properties</strong></span>
                        <span className="agency-inventory-count">{rawProperties.filter((property) => property.agency_id === agency.id).length} listings</span>
                        <span className="agency-inventory-chevron" aria-hidden="true">⌄</span>
                      </summary>
                      <div className="agency-inventory-body"><AgencyPropertyList properties={rawProperties.filter((property) => property.agency_id === agency.id)} /></div>
                    </details>
                    <section className="panel dashboard-agency-properties" aria-label={`${agency.name} service providers`}>
                      <div className="workspace-card-heading"><div><p className="kicker">SERVICE DIRECTORY</p><h3>{agency.name} service providers</h3></div></div>
                      {serviceProviders.filter((provider) => provider.agency_id === agency.id).length > 0 ? (
                        <ul>{serviceProviders.filter((provider) => provider.agency_id === agency.id).map((provider) => (
                          <li key={provider.id}>
                            <span><strong>{provider.name}</strong><small>{provider.category} · {provider.service_area}{provider.phone ? ` · ${provider.phone}` : ""}</small></span>
                            <span className={`badge ${provider.is_active ? "active" : "suspended"}`}>{provider.is_active ? "Available" : "Inactive"}</span>
                          </li>
                        ))}</ul>
                      ) : <p className="empty">This agency has no service providers yet.</p>}
                    </section>
                    <section className="panel dashboard-agency-properties dashboard-agency-enquiries" aria-label={`${agency.name} customer enquiries`}>
                      <div className="workspace-card-heading">
                        <div><p className="kicker">CUSTOMER RELATIONSHIPS</p><h3>{agency.name} enquiries</h3></div>
                        <Link className="btn small workspace-secondary" href={`/dashboard/leads/new?agency_id=${encodeURIComponent(agency.id)}`}>+ Add enquiry</Link>
                      </div>
                      {agency.enquiries?.length ? (
                        <EnquiriesTable
                          leads={agency.enquiries}
                          assignees={staff.filter((member) => member.agency_id === agency.id).map((member) => ({ id: member.id, name: member.name, agency_id: member.agency_id }))}
                          properties={rawProperties.filter((property) => property.agency_id === agency.id).map((property) => ({ id: property.id, agency_id: property.agency_id, status: property.status, title: property.title, intent: property.intent, price: property.price, beds: property.beds, area: property.area, locality: property.locality, city: property.city, security_deposit: property.security_deposit, maintenance_fee: property.maintenance_fee, available_from: property.available_from }))}
                          homeLoansEnabled={homeLoansEnabled}
                        />
                      ) : <p className="empty">This agency has no customer enquiries yet.</p>}
                    </section>
                    <div className="dashboard-row-end">
                      <span className={`badge ${agency.status}`}>{agency.status}</span>
                      <span className="muted">{agency.user_count} users · {agency.property_count} listings</span>
                      <Link className="btn small workspace-secondary" href="/dashboard/admin/agencies">Review access and RERA</Link>
                      <form action={deleteAgency}>
                        <input type="hidden" name="agency_id" value={agency.id} />
                        <ConfirmDeleteButton confirmMessage={`Permanently delete ${agency.name} and all its users, properties, enquiries, and activity? This cannot be undone.`}>
                          Delete agency and all data
                        </ConfirmDeleteButton>
                      </form>
                    </div>
                  </div>
                </details>
              ) }))} />
            </div>
          </WorkspaceSection>
        )}

        <WorkspaceSection id="inventory" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <p className="kicker">{isSuperAdmin ? "ALL AGENCY LISTINGS" : "YOUR INVENTORY"}</p>
              <h2>{isSuperAdmin ? "All agency properties" : "Property listings"}</h2>
            </div>
            <p className="muted">
              {isSuperAdmin
                ? "Create, edit, publish, change status, or delete any agency property."
                : "Manage your own sale, rent, and lease listings."}
            </p>
            <div className="property-page-actions">
              <Link className="btn small workspace-secondary" href="/dashboard/import?kind=properties">Import Excel</Link>
              {isSuperAdmin
                ? <Link className="btn small" href="/dashboard/properties/new">+ Add agency property</Link>
                : <Link className="btn small" href="/dashboard/properties">Open my property workspace →</Link>}
            </div>
          </div>
          {isSuperAdmin
            ? <AgencyInventorySelector agencies={agencies.map(({ id, name, status }) => ({ id, name, status }))} properties={properties} />
            : <PropertyTable properties={properties} />}
        </WorkspaceSection>

        {!isSuperAdmin && <WorkspaceSection id="leads" className="dashboard-section">
          <div className="dashboard-section-heading dashboard-section-heading-action">
            <div>
              <p className="kicker">CUSTOMER RELATIONSHIPS</p>
              <h2>Customer enquiries</h2>
            </div>
            <div className="property-page-actions">
              <Link className="btn small workspace-secondary" href="/dashboard/import?kind=leads">Import enquiries</Link>
              <Link className="btn small" href="/dashboard/leads/new">+ Add customer</Link>
            </div>
          </div>
          <form className="enquiry-filters" method="get" action="/dashboard#leads">
            <input type="hidden" name="leadsPage" value="1" />
            <label>Search name<input name="enquirySearch" defaultValue={enquirySearch} maxLength={100} placeholder="Customer name" /></label>
            <label>Status<select name="enquiryStatus" defaultValue={enquiryStatus}><option value="">All statuses</option>{enquiryStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            <label>Assignee<select name="assignedTo" defaultValue={assignedTo}><option value="">Anyone</option>{staff.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
            <label>Property<select name="propertyId" defaultValue={propertyId}><option value="">All properties</option>{rawProperties.map((property) => <option key={property.id} value={property.id}>{property.title}</option>)}</select></label>
            <button className="btn small">Apply filters</button>
          </form>
          {leads.length > 0 ? (
            <EnquiriesTable leads={leads} assignees={staff.map((member) => ({ id: member.id, name: member.name, agency_id: member.agency_id }))} properties={rawProperties.map((property) => ({ id: property.id, agency_id: property.agency_id, status: property.status, title: property.title, intent: property.intent, price: property.price, beds: property.beds, area: property.area, locality: property.locality, city: property.city, security_deposit: property.security_deposit, maintenance_fee: property.maintenance_fee, available_from: property.available_from }))} homeLoansEnabled={homeLoansEnabled} canShareRental />
          ) : (
            <div className="empty panel dashboard-empty-state">
              <span className="metric-icon"><SidebarIcon name="leads" /></span>
              <h3>{totalLeadCount ? "No enquiries match these filters" : "No enquiries yet"}</h3>
              <p>{totalLeadCount ? "Try a different filter." : "New customer enquiries will appear here when someone contacts your workspace."}</p>
              <Link className="btn workspace-secondary" href="/dashboard/leads/new">Add an enquiry</Link>
            </div>
          )}
          {filteredLeadCount > 0 && (
            <nav className={enquiryStyles.enquiryPagination} aria-label="Customer enquiry pages">
              <span className={enquiryStyles.enquiryPaginationSummary}>
                Showing {(requestedPage - 1) * ENQUIRIES_PER_PAGE + 1}–{Math.min(requestedPage * ENQUIRIES_PER_PAGE, filteredLeadCount)} of {filteredLeadCount}
              </span>
              <div className={enquiryStyles.enquiryPaginationControls}>
                {requestedPage > 1
                  ? <Link href={`/dashboard?leadsPage=${requestedPage - 1}&enquiryStatus=${encodeURIComponent(enquiryStatus)}&enquirySearch=${encodeURIComponent(enquirySearch)}&assignedTo=${encodeURIComponent(assignedTo)}&propertyId=${encodeURIComponent(propertyId)}#leads`}>← Previous</Link>
                  : <span aria-disabled="true">Previous</span>}
                <strong>{requestedPage} <span>/</span> {totalLeadPages}</strong>
                {requestedPage < totalLeadPages
                  ? <Link href={`/dashboard?leadsPage=${requestedPage + 1}&enquiryStatus=${encodeURIComponent(enquiryStatus)}&enquirySearch=${encodeURIComponent(enquirySearch)}&assignedTo=${encodeURIComponent(assignedTo)}&propertyId=${encodeURIComponent(propertyId)}#leads`}>Next →</Link>
                  : <span aria-disabled="true">Next</span>}
              </div>
            </nav>
          )}
        </WorkspaceSection>}

        {guideEnabled && <WorkspaceSection id="guide" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div><p className="kicker">KARNATAKA PROPERTY GUIDE</p><h2>Real estate guide</h2></div>
            <p className="muted">Browse the guide without leaving your agency dashboard.</p>
          </div>
          <GuideWorkspace articles={guideArticles} toolsEnabled={toolsEnabled} />
        </WorkspaceSection>}

        {homeLoansEnabled && <WorkspaceSection id="home-loans" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <p className="kicker">FINANCING WORKSPACE</p>
              <h2>{isSuperAdmin ? "Agency Loan Details" : "Loans pipeline"}</h2>
            </div>
            <p className="muted">{isSuperAdmin ? "Review and manage requests across every agency." : "Track each request and keep applications moving."}</p>
          </div>
          <HomeLoansBoard leads={homeLoanRows} assignees={staff.map((member) => ({ id: member.id, name: member.name, agency_id: member.agency_id }))} isAdmin={isSuperAdmin} />
        </WorkspaceSection>}

        {isSuperAdmin && <WorkspaceSection id="loans" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div><p className="kicker">AGENCY FINANCING ACCESS</p><h2>Loans by agency</h2></div>
            <p className="muted">Enable Personal, Business, Home, LAP, and Education loans separately for each agency. Saved applicant requests appear in platform admin review.</p>
          </div>
          <section className="panel dashboard-section" aria-label="Recent agency loan updates">
            <div className="dashboard-section-heading"><div><p className="kicker">AGENCY ACTIVITY</p><h3>Recent loan updates</h3></div><Link className="btn small workspace-secondary" href="/dashboard/admin/loans">View loan applications</Link></div>
            {recentLoanUpdates.length ? <div className="dashboard-list">{recentLoanUpdates.map((entry) => <article className="workspace-card" key={entry.id}><p><strong>{entry.action}</strong></p><p className="muted">{entry.agency_id ? agenciesById.get(entry.agency_id) || "Agency" : "Platform"} · {entry.actor} · {new Date(entry.created_at).toLocaleString("en-IN")}</p></article>)}</div> : <p className="muted">Agency loan changes will appear here.</p>}
          </section>
          <div className="stack">
            {agencies.map((agency) => (
              <section className="panel" key={agency.id} aria-label={`${agency.name} loan products`}>
                <div className="workspace-card-heading">
                  <div><p className="kicker">{agency.status.toUpperCase()} AGENCY · {agencyLoanProducts.filter((item) => item.agency_id === agency.id && item.enabled).length}/{loanCatalog.length} ACTIVE</p><h3>{agency.name}</h3></div>
                </div>
                <div className="agency-feature-controls">
                  {loanCatalog.map((product) => <AgencyLoanProductControl key={product.id} agencyId={agency.id} product={product} enabled={agencyLoanProducts.some((item) => item.agency_id === agency.id && item.loan_type === product.id && item.enabled)} />)}
                  {!loanCatalog.length && <p className="muted">Add an active loan type to configure agency access.</p>}
                </div>
              </section>
            ))}
            {!agencies.length && <p className="empty panel">No agencies are available to configure yet.</p>}
          </div>
        </WorkspaceSection>}

        {isSuperAdmin && <WorkspaceSection id="loan-settings" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div><p className="kicker">PLATFORM CONFIGURATION</p><h2>Loan settings</h2></div>
            <p className="muted">Configure loan types, lenders, and commission rules without leaving the dashboard.</p>
          </div>
          <AdminLoanSettingsPanel />
        </WorkspaceSection>}

        {toolsEnabled && <WorkspaceSection id="tools" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <p className="kicker">AGENCY TOOLKIT</p>
              <h2>Property finance tools</h2>
            </div>
            <p className="muted">Explore estimates for loans, ownership costs, returns and property areas. Results stay in this browser.</p>
          </div>
          <DashboardTools />
        </WorkspaceSection>}

        {toolsEnabled && <WorkspaceSection id="services" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <p className="kicker">LOCAL SERVICE DIRECTORY</p>
              <h2>Service providers</h2>
            </div>
              <p className="muted">Keep plumbers, electricians, painters, and any other trusted local service contacts together. These stay separate from customer enquiries.</p>
          </div>
          <div className="stack service-provider-groups">
            {serviceProviderGroups.map((group) => <details className="panel service-provider-agency-group" key={group.id}>
              <summary className="service-provider-agency-summary">
                <span><small className="kicker">AGENCY DIRECTORY</small><strong>{group.name}</strong></span>
                <span className="service-provider-agency-count">{group.providers.length} service {group.providers.length === 1 ? "provider" : "providers"}</span>
                <span className="service-provider-agency-chevron" aria-hidden="true">⌄</span>
              </summary>
              <div className="detail-columns service-provider-layout">
                <div className="dashboard-list service-provider-list">
                  <SearchableCollection
                    label={`Find a provider for ${group.name}`}
                    placeholder="Search name, trade, area, or phone"
                    items={group.providers.map((provider) => ({
                  id: provider.id,
                  search: `${provider.name} ${provider.category} ${provider.phone} ${provider.email} ${provider.service_area} ${provider.address} ${provider.notes} ${provider.agency_name || ""} ${provider.is_active ? "available" : "unavailable"}`,
                  content: (
                    <article className="service-provider-card" key={provider.id}>
                      <div className="service-provider-card-heading">
                        <div><span className="service-provider-category">{provider.category}</span><h3>{provider.name}</h3></div>
                        <span className={`service-provider-status ${provider.is_active ? "is-active" : "is-inactive"}`}>{provider.is_active ? "Available" : "Inactive"}</span>
                      </div>
                      {isSuperAdmin && <p className="service-provider-agency">{provider.agency_name || "Agency"}</p>}
                      <p className="service-provider-area"><strong>Service area</strong> {provider.service_area}</p>
                      {provider.address && <p className="service-provider-address"><strong>Address</strong> {provider.address}</p>}
                      {provider.notes && <p className="service-provider-notes">{provider.notes}</p>}
                      <div className="service-provider-actions"><a href={`tel:${provider.phone}`}>Call {provider.phone}</a>{provider.email && <a href={`mailto:${provider.email}`}>Email provider</a>}</div>
                      <details className="service-provider-edit"><summary>Edit contact</summary>
                        <ServiceProviderForm agencies={agencies} provider={provider} agencyId={provider.agency_id} superAdmin={isSuperAdmin} lockAgency={isSuperAdmin} compact />
                      </details>
                      <form action={deleteServiceProvider} className="service-provider-delete">
                        <input type="hidden" name="id" value={provider.id} />
                        <ConfirmDeleteButton confirmMessage={`Remove ${provider.name} from the service directory? This cannot be undone.`}>Remove contact</ConfirmDeleteButton>
                      </form>
                    </article>
                  ),
                }))}
                  />
                </div>
                <div className="service-provider-create">
                  <div><p className="kicker">ADD A LOCAL CONTACT</p><h4>New service provider</h4><p className="muted">Keep useful tradespeople easy to find for this agency.</p></div>
                  <ServiceProviderForm agencies={agencies} agencyId={group.id === "unassigned" ? undefined : group.id} superAdmin={isSuperAdmin} lockAgency={isSuperAdmin && group.id !== "unassigned"} />
                </div>
              </div>
            </details>)}
          </div>
        </WorkspaceSection>}

        <WorkspaceSection id="team" className="dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <p className="kicker">{isSuperAdmin ? "WORKSPACE ACCESS" : "PEOPLE"}</p>
              <h2>{isSuperAdmin ? "Agency users" : "Your team"}</h2>
            </div>
            <p className="muted">
              {isSuperAdmin ? "Edit, reassign, add, or remove people across agency accounts." : "Manage the agents in your agency."}
            </p>
          </div>
          <div className="detail-columns">
            <div className="panel dashboard-list">
              <SearchableCollection label="Find a team member" items={staff.map((member) => ({ id: member.id, search: `${member.name} ${member.email} ${member.role} ${agenciesById.get(member.agency_id || "") || ""}`, content: (
                <div className="agency-row" key={member.id}>
                  <div>
                    <strong>{member.name}</strong>
                    <small>{member.email}</small>
                  </div>
                  <div className="dashboard-row-end">
                    {isSuperAdmin && <small>{agencies.find((agency) => agency.id === member.agency_id)?.name}</small>}
                    <span className="badge">{member.role.replaceAll("_", " ")}</span>
                    <span className={`badge ${member.is_active ? "active" : "suspended"}`}>{member.is_active ? "Active" : "Deactivated"}</span>
                    {(isSuperAdmin || (user.role === "agency_admin" && member.role === "agent")) && <details className="workspace-member-edit"><summary>Edit account</summary><form action={updateStaff} className="team-member-edit">
                      <input type="hidden" name="id" value={member.id} />
                      {isSuperAdmin && (
                        <label>Agency<select name="agency_id" required defaultValue={member.agency_id || ""}>
                          <option value="" disabled>Select agency</option>
                          {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
                        </select></label>
                      )}
                      {!isSuperAdmin && <input type="hidden" name="agency_id" value={user.agency_id || ""} />}
                      <label>Name<input name="name" defaultValue={member.name} maxLength={100} required /></label>
                      <label>Email<input name="email" type="email" defaultValue={member.email} maxLength={254} required /></label>
                      {isSuperAdmin && <label>Role<select name="role" defaultValue={member.role === "agency_admin" ? "agency_admin" : "agent"}><option value="agent">Agent</option><option value="agency_admin">Agency admin</option></select></label>}
                      {!isSuperAdmin && <input type="hidden" name="role" value="agent" />}
                      <SubmitButton className="btn small">Save team member</SubmitButton>
                    </form></details>}
                    {(isSuperAdmin || (user.role === "agency_admin" && member.role === "agent")) && member.id !== user.id && <form action={setStaffActive}>
                      <input type="hidden" name="id" value={member.id} /><input type="hidden" name="is_active" value={member.is_active ? "false" : "true"} />
                      <SubmitButton className="btn small workspace-secondary">{member.is_active ? "Deactivate" : "Reactivate"}</SubmitButton>
                    </form>}
                  </div>
                </div>
              ) }))} />
            </div>
            {(user.role === "agency_admin" || isSuperAdmin) && (
              <form action={addStaff} className="panel stack dashboard-add-staff">
                <div>
                  <p className="kicker">{isSuperAdmin ? "WORKSPACE ACCESS" : "GROW YOUR TEAM"}</p>
                  <h3>{isSuperAdmin ? "Invite an agency user" : "Invite an agent"}</h3>
                </div>
                {isSuperAdmin && <label>Agency<select name="agency_id" required defaultValue=""><option value="" disabled>Select agency</option>{agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name} · {agency.status}</option>)}</select></label>}
                <label>Name<input name="name" required maxLength={100} /></label>
                <label>Email<input name="email" type="email" required /></label>
                {isSuperAdmin && <label>Role<select name="role" defaultValue="agent"><option value="agent">Agent</option><option value="agency_admin">Agency admin</option></select></label>}
                {!isSuperAdmin && <input type="hidden" name="role" value="agent" />}
                <SubmitButton className="btn" pendingLabel="Sending invite…">Send email invite</SubmitButton>
              </form>
            )}
          </div>
        </WorkspaceSection>

        </main>
      </div>
    </WorkspaceShell>
  );
}
