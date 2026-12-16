import Link from "next/link";
import Image from "next/image";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import type { LoanLead, Property, ServiceProvider, User } from "@/lib/db";
import type { AgencyFeatures } from "@/lib/features";
import type { LoanProductType } from "@/lib/loan-products";
import { LOAN_PRODUCT_IMAGES } from "@/lib/loan-products";
import { getGuideArticles } from "@/lib/real-estate-guide";
import type { WhatsAppAccessSummary } from "@/lib/whatsapp/navigation";
import {
  addStaff,
  deleteAgency,
  deleteServiceProvider,
  saveServiceProvider,
  setStaffActive,
  updateAgencyFeature,
  updateAgencyLoanProduct,
  updateStaff,
} from "@/app/actions";
import { SubmitButton } from "@/components/dashboard/submit-button";
import { SearchableCollection } from "@/components/dashboard/searchable-collection";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { AgencyCatalogLink } from "@/components/dashboard/agency-catalog-link";
import { AdminAnalyticsPanel } from "@/components/dashboard/admin-analytics";
import { AdminLoanSettingsPanel } from "@/components/dashboard/admin-loan-settings-panel";
import { AgencyQrSecuritySettings } from "@/components/dashboard/agency-qr-security-settings";
import {
  LazyAgencyInventorySelector,
  LazyAgencyLeadQr,
  LazyAgencyProfileEditor,
  LazyDashboardTools,
  LazyEnquiriesTable,
  LazyGuideWorkspace,
  LazyHomeLoansBoard,
  LazyOrderManagement,
  LazyPropertyTable,
} from "@/components/dashboard/shared/LazyClients";
import { AgencyPropertyList } from "@/components/dashboard/agency-property-list";
import { UiIcon } from "@/components/ui-icon";
import enquiryStyles from "@/components/dashboard/enquiry-item.module.css";

const ENQUIRIES_PER_PAGE = 10;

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

type AgencySummaryRecord = {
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
};

function ServiceProviderForm({
  agencies,
  provider,
  agencyId,
  superAdmin,
  lockAgency = false,
  compact = false,
}: {
  agencies: { id: string; name: string; status: string }[];
  provider?: ServiceProvider;
  agencyId?: string;
  superAdmin: boolean;
  lockAgency?: boolean;
  compact?: boolean;
}) {
  return (
    <form action={saveServiceProvider} className={`stack service-provider-form ${compact ? "is-compact" : ""}`}>
      {provider && <input type="hidden" name="id" value={provider.id} />}
      {lockAgency && agencyId ? (
        <>
          <input type="hidden" name="agency_id" value={agencyId} />
          <p className="muted">Agency: {agencies.find((agency) => agency.id === agencyId)?.name || "Your agency"}</p>
        </>
      ) : superAdmin ? (
        <label>
          Agency
          <select name="agency_id" defaultValue={provider?.agency_id || agencyId || ""} required>
            <option value="" disabled>Select an agency</option>
            {agencies.map((agency) => (
              <option key={agency.id} value={agency.id}>{agency.name} · {agency.status}</option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="form-grid">
        <label>Provider name<input name="name" defaultValue={provider?.name || ""} required maxLength={100} placeholder="e.g. Ramesh Kumar" /></label>
        <label>
          Trade or service
          <select name="category" defaultValue={provider?.category || "Plumber"} required>
            {SERVICE_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            {provider?.category && !SERVICE_CATEGORIES.includes(provider.category) && (
              <option value={provider.category}>{provider.category} (current)</option>
            )}
          </select>
        </label>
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

function AgencyDetailsCard({
  agency,
  editable = false,
  superAdmin = false,
  primaryContact,
}: {
  agency: AgencySummaryRecord;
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
        <p><strong>Phone</strong>{agency.phone ? <a href={`tel:${agency.phone}`}>{agency.phone}</a> : <span>Phone not provided</span>}</p>
        {agency.whatsapp && <p><strong>WhatsApp</strong><a href={`https://wa.me/${agency.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{agency.whatsapp}</a></p>}
        {agency.website && <p><strong>Website</strong><a href={agency.website} target="_blank" rel="noreferrer">{agency.website}</a></p>}
        {agency.registration_number && <p><strong>Registration / RERA</strong><span>{agency.registration_number}</span></p>}
        <p><strong>Office address</strong><span>{[agency.address, agency.city, agency.state, agency.postal_code].filter(Boolean).join(", ") || "Address not provided"}</span></p>
        {agency.service_areas && <p><strong>Service areas</strong><span>{agency.service_areas}</span></p>}
        {agency.working_hours && <p><strong>Working hours</strong><span>{agency.working_hours}</span></p>}
        {agency.description && <p><strong>About the agency</strong><span>{agency.description}</span></p>}
        {hasLocation && (
          <a className="agency-map-link" href={`https://www.openstreetmap.org/?mlat=${agency.lat}&mlon=${agency.lng}#map=15/${agency.lat}/${agency.lng}`} target="_blank" rel="noreferrer">
            Open location in map
          </a>
        )}
      </div>
      {!editable && (mapSrc ? (
        <iframe className="agency-dashboard-map" title={`${agency.name} office location`} src={mapSrc} loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <div className="agency-map-placeholder">
          <span>Map location not added</span>
          <small>Add latitude and longitude when registering to display an office map here.</small>
        </div>
      ))}
      {editable && (
        <LazyAgencyProfileEditor
          agency={{ ...agency, user_count: 0, property_count: 0, lead_count: 0, activity_count: 0 }}
          superAdmin={superAdmin}
        />
      )}
    </div>
  );
}

export async function OrdersSection({ user }: { user: User }) {
  const isSuperAdmin = user.role === "super_admin";
  const supabase = await createSupabaseServerClient();

  const [dealsResult, propertiesResult, agenciesResult] = await Promise.all([
    (() => {
      let query = supabase.from("property_deals").select("*").order("deal_date", { ascending: false }).order("created_at", { ascending: false });
      if (!isSuperAdmin) query = query.eq("agency_id", user.agency_id || "");
      return query;
    })(),
    (() => {
      let query = supabase.from("properties").select("id,agency_id,title,intent,status,price").order("created_at", { ascending: false });
      if (!isSuperAdmin) query = query.eq("agency_id", user.agency_id || "");
      return query;
    })(),
    isSuperAdmin
      ? supabase.from("agencies").select("id,name").order("name")
      : user.agency_id
        ? supabase.from("agencies").select("id,name").eq("id", user.agency_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
  ]);

  const rawDeals = supabaseData(dealsResult.data, dealsResult.error, "Unable to load order management.");
  const rawProperties = supabaseData(propertiesResult.data, propertiesResult.error, "Unable to load properties.");
  const dealAgencies = isSuperAdmin
    ? supabaseData(agenciesResult.data as { id: string; name: string }[] | null, agenciesResult.error, "Unable to load agencies.")
    : agenciesResult.data
      ? [agenciesResult.data as { id: string; name: string }]
      : [];
  const agenciesById = new Map(dealAgencies.map((a) => [a.id, a.name]));

  const propertyDeals = rawDeals.map((deal) => ({ ...deal, agency_name: agenciesById.get(deal.agency_id) }));
  const dealProperties = rawProperties.map((property) => ({ ...property, agency_name: agenciesById.get(property.agency_id) }));

  return (
    <LazyOrderManagement
      orders={propertyDeals}
      properties={dealProperties}
      agencies={dealAgencies}
      isAdmin={isSuperAdmin}
      agencyId={user.agency_id || ""}
    />
  );
}

export async function InventorySection({ user }: { user: User }) {
  const isSuperAdmin = user.role === "super_admin";
  const supabase = await createSupabaseServerClient();

  const [propertiesResult, agenciesResult] = await Promise.all([
    (() => {
      const q = supabase.from("properties").select("*").order("created_at", { ascending: false });
      return isSuperAdmin ? q : q.eq("agency_id", user.agency_id || "");
    })(),
    isSuperAdmin
      ? supabase.from("agencies").select("id,name,status").order("name")
      : Promise.resolve({ data: [], error: null }),
  ]);

  const rawProperties = supabaseData(propertiesResult.data, propertiesResult.error, "Unable to load properties.");
  const agencies = isSuperAdmin
    ? supabaseData(agenciesResult.data, agenciesResult.error, "Unable to load agencies.")
    : [];
  const agenciesById = new Map(agencies.map((a) => [a.id, a.name]));
  const properties = rawProperties.map((p) => ({ ...p, agency_name: agenciesById.get(p.agency_id) }));

  return (
    <>
      <div className="dashboard-section-heading">
        <div>
          <p className="kicker">{isSuperAdmin ? "ALL AGENCY LISTINGS" : "YOUR INVENTORY"}</p>
          <h2>{isSuperAdmin ? "All agency properties" : "Property listings"}</h2>
        </div>
        <div className="property-page-actions">
          <Link className="btn small workspace-secondary" href="/dashboard/import?kind=properties">Import Excel</Link>
          {isSuperAdmin
            ? <Link className="btn small" href="/dashboard/properties/new">+ Add agency property</Link>
            : <Link className="btn small" href="/dashboard/properties">Open property workspace →</Link>}
        </div>
      </div>
      {isSuperAdmin
        ? <LazyAgencyInventorySelector agencies={agencies} properties={properties} />
        : <LazyPropertyTable properties={properties} />}
    </>
  );
}

export async function LeadsSection({
  user,
  query,
}: {
  user: User;
  query: {
    leadsPage?: string;
    enquiryStatus?: string;
    enquirySearch?: string;
    assignedTo?: string;
    propertyId?: string;
  };
}) {
  const agencyId = user.agency_id || "";
  const supabase = await createSupabaseServerClient();
  const homeLoansEnabled = user.features?.home_loans === true;

  const parsedPage = Number(query.leadsPage);
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 1_000_000 ? parsedPage : 1;
  const enquiryStatuses = ["new", "contacted", "visit", "visit scheduled", "negotiating", "closed", "lost"];
  const enquiryStatus = enquiryStatuses.includes(query.enquiryStatus || "") ? query.enquiryStatus! : "";
  const enquirySearch = (query.enquirySearch || "").trim().slice(0, 100).replace(/[,%_*()]/g, " ").trim();
  const assignedTo = /^[0-9a-f-]{36}$/i.test(query.assignedTo || "") ? query.assignedTo! : "";
  const propertyId = /^[a-zA-Z0-9-]{1,100}$/.test(query.propertyId || "") ? query.propertyId! : "";

  const [leadResult, allLeadCountResult, staffResult, propertiesResult] = await Promise.all([
    (() => {
      let q = supabase
        .from("leads")
        .select("*", { count: "exact" })
        .eq("agency_id", agencyId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      if (enquiryStatus) q = q.eq("status", enquiryStatus);
      if (enquirySearch) q = q.ilike("name", `%${enquirySearch}%`);
      if (assignedTo) q = q.eq("assigned_to", assignedTo);
      if (propertyId) q = q.eq("property_id", propertyId);
      return q.range((requestedPage - 1) * ENQUIRIES_PER_PAGE, requestedPage * ENQUIRIES_PER_PAGE - 1);
    })(),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("agency_id", agencyId),
    supabase.from("profiles").select("id,name,agency_id").eq("agency_id", agencyId).neq("role", "super_admin").order("name"),
    supabase.from("properties").select("id,agency_id,status,title,intent,price,beds,area,locality,city,security_deposit,maintenance_fee,available_from").eq("agency_id", agencyId).order("title"),
  ]);

  const rawLeads = supabaseData(leadResult.data, leadResult.error, "Unable to load enquiries.");
  const staff = supabaseData(staffResult.data, staffResult.error, "Unable to load team.");
  const properties = supabaseData(propertiesResult.data, propertiesResult.error, "Unable to load properties.");

  const filteredLeadCount = leadResult.count ?? 0;
  const totalLeadCount = allLeadCountResult.count ?? 0;
  const totalLeadPages = Math.max(1, Math.ceil(filteredLeadCount / ENQUIRIES_PER_PAGE));
  const safePage = Math.min(requestedPage, totalLeadPages);

  const staffById = new Map(staff.map((m) => [m.id, m.name]));
  const propertyTitleById = new Map(properties.map((p) => [p.id, p.title]));
  const leads = rawLeads.map((lead) => ({
    ...lead,
    property_title: lead.property_id ? propertyTitleById.get(lead.property_id) : undefined,
    assignee_name: lead.assigned_to ? staffById.get(lead.assigned_to) : undefined,
  }));

  return (
    <>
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
        <label>Property<select name="propertyId" defaultValue={propertyId}><option value="">All properties</option>{properties.map((property) => <option key={property.id} value={property.id}>{property.title}</option>)}</select></label>
        <button className="btn small">Apply filters</button>
      </form>
      {leads.length > 0 ? (
        <LazyEnquiriesTable
          leads={leads}
          assignees={staff}
          properties={properties}
          homeLoansEnabled={homeLoansEnabled}
          canShareRental
        />
      ) : (
        <div className="empty panel dashboard-empty-state">
          <span className="metric-icon"><UiIcon name="leads" size={18} /></span>
          <h3>{totalLeadCount ? "No enquiries match these filters" : "No enquiries yet"}</h3>
          <p>{totalLeadCount ? "Try a different filter." : "New customer enquiries will appear here when someone contacts your workspace."}</p>
          <Link className="btn workspace-secondary" href="/dashboard/leads/new">Add an enquiry</Link>
        </div>
      )}
      {filteredLeadCount > 0 && (
        <nav className={enquiryStyles.enquiryPagination} aria-label="Customer enquiry pages">
          <span className={enquiryStyles.enquiryPaginationSummary}>
            Showing {(safePage - 1) * ENQUIRIES_PER_PAGE + 1}–{Math.min(safePage * ENQUIRIES_PER_PAGE, filteredLeadCount)} of {filteredLeadCount}
          </span>
          <div className={enquiryStyles.enquiryPaginationControls}>
            {safePage > 1
              ? <Link href={`/dashboard?leadsPage=${safePage - 1}&enquiryStatus=${encodeURIComponent(enquiryStatus)}&enquirySearch=${encodeURIComponent(enquirySearch)}&assignedTo=${encodeURIComponent(assignedTo)}&propertyId=${encodeURIComponent(propertyId)}#leads`}>← Previous</Link>
              : <span aria-disabled="true">Previous</span>}
            <strong>{safePage} <span>/</span> {totalLeadPages}</strong>
            {safePage < totalLeadPages
              ? <Link href={`/dashboard?leadsPage=${safePage + 1}&enquiryStatus=${encodeURIComponent(enquiryStatus)}&enquirySearch=${encodeURIComponent(enquirySearch)}&assignedTo=${encodeURIComponent(assignedTo)}&propertyId=${encodeURIComponent(propertyId)}#leads`}>Next →</Link>
              : <span aria-disabled="true">Next</span>}
          </div>
        </nav>
      )}
    </>
  );
}

export async function AgencyDetailsSection({
  user,
  whatsappAccess,
}: {
  user: User;
  whatsappAccess: WhatsAppAccessSummary;
}) {
  if (!user.agency_id) return null;
  const supabase = await createSupabaseServerClient();

  const [agencyResult, adminContactResult] = await Promise.all([
    supabase.from("agencies").select("*").eq("id", user.agency_id).maybeSingle(),
    supabase.from("profiles").select("name,email").eq("agency_id", user.agency_id).eq("role", "agency_admin").limit(1).maybeSingle(),
  ]);

  const agency = supabaseData(agencyResult.data, agencyResult.error, "Unable to load agency profile.") as AgencySummaryRecord;

  return (
    <>
      <div className="dashboard-section-heading">
        <div>
          <p className="kicker">YOUR BUSINESS PROFILE</p>
          <h2>Agency details</h2>
        </div>
        <div className="property-page-actions">
          <a className="btn small workspace-secondary" href="#services">Service providers</a>
          <span className={`badge ${agency.status}`}>{agency.status}</span>
        </div>
      </div>

      <LazyAgencyLeadQr agencyId={agency.id} agencyName={agency.name} publicSlug={agency.public_catalog_slug} />

      <AgencyDetailsCard
        agency={agency}
        editable={user.role === "agency_admin"}
        primaryContact={adminContactResult.data ?? undefined}
      />

      {user.role === "agency_admin" && <AgencyQrSecuritySettings agencyId={agency.id} />}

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
            <Link className="btn small workspace-secondary" href="/dashboard/marketing/whatsapp">Overview</Link>
            <Link className="btn small workspace-secondary" href="/dashboard/marketing/whatsapp/contacts">Contacts &amp; consent</Link>
            <Link className="btn small workspace-secondary" href="/dashboard/marketing/whatsapp/templates">Templates</Link>
            <Link className="btn small workspace-secondary" href="/dashboard/marketing/whatsapp/inbox">Inbox</Link>
            {whatsappAccess.canManageIntegration && (
              <Link className="btn small" href="/dashboard/settings/integrations/whatsapp">Open WhatsApp settings</Link>
            )}
          </div>
        </section>
      )}
    </>
  );
}

export async function TeamSection({ user }: { user: User }) {
  const isSuperAdmin = user.role === "super_admin";
  const supabase = await createSupabaseServerClient();

  const [staffResult, agenciesResult] = await Promise.all([
    (() => {
      const q = supabase.from("profiles").select("id,name,email,role,agency_id,is_active").neq("role", "super_admin").order("name");
      return isSuperAdmin ? q : q.eq("agency_id", user.agency_id || "");
    })(),
    isSuperAdmin
      ? supabase.from("agencies").select("id,name,status").order("name")
      : Promise.resolve({ data: [], error: null }),
  ]);

  const staff = supabaseData(staffResult.data, staffResult.error, "Unable to load team members.");
  const agencies = isSuperAdmin
    ? supabaseData(agenciesResult.data, agenciesResult.error, "Unable to load agencies.")
    : [];
  const agenciesById = new Map(agencies.map((a) => [a.id, a.name]));

  return (
    <>
      <div className="dashboard-section-heading">
        <div>
          <p className="kicker">{isSuperAdmin ? "WORKSPACE ACCESS" : "PEOPLE"}</p>
          <h2>{isSuperAdmin ? "Agency users" : "Your team"}</h2>
        </div>
        <p className="muted">
          {isSuperAdmin ? "Edit, reassign, add, or remove people across agency accounts." : "View and manage the agents in your agency."}
        </p>
      </div>
      <div className="detail-columns">
        <div className="panel dashboard-list">
          <SearchableCollection
            label="Find a team member"
            items={staff.map((member) => ({
              id: member.id,
              search: `${member.name} ${member.email} ${member.role} ${agenciesById.get(member.agency_id || "") || ""}`,
              content: (
                <div className="agency-row" key={member.id}>
                  <div>
                    <strong>{member.name}</strong>
                    <small>{member.email}</small>
                  </div>
                  <div className="dashboard-row-end">
                    {isSuperAdmin && <small>{agenciesById.get(member.agency_id || "")}</small>}
                    <span className="badge">{member.role.replaceAll("_", " ")}</span>
                    <span className={`badge ${member.is_active ? "active" : "suspended"}`}>{member.is_active ? "Active" : "Deactivated"}</span>
                    {(isSuperAdmin || (user.role === "agency_admin" && member.role === "agent")) && (
                      <details className="workspace-member-edit">
                        <summary>Edit account</summary>
                        <form action={updateStaff} className="team-member-edit">
                          <input type="hidden" name="id" value={member.id} />
                          {isSuperAdmin ? (
                            <label>
                              Agency
                              <select name="agency_id" required defaultValue={member.agency_id || ""}>
                                <option value="" disabled>Select agency</option>
                                {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
                              </select>
                            </label>
                          ) : (
                            <input type="hidden" name="agency_id" value={user.agency_id || ""} />
                          )}
                          <label>Name<input name="name" defaultValue={member.name} maxLength={100} required /></label>
                          <label>Email<input name="email" type="email" defaultValue={member.email} maxLength={254} required /></label>
                          {isSuperAdmin ? (
                            <label>Role<select name="role" defaultValue={member.role === "agency_admin" ? "agency_admin" : "agent"}><option value="agent">Agent</option><option value="agency_admin">Agency admin</option></select></label>
                          ) : (
                            <input type="hidden" name="role" value="agent" />
                          )}
                          <SubmitButton className="btn small">Save team member</SubmitButton>
                        </form>
                      </details>
                    )}
                    {(isSuperAdmin || (user.role === "agency_admin" && member.role === "agent")) && member.id !== user.id && (
                      <form action={setStaffActive}>
                        <input type="hidden" name="id" value={member.id} />
                        <input type="hidden" name="is_active" value={member.is_active ? "false" : "true"} />
                        <SubmitButton className="btn small workspace-secondary">{member.is_active ? "Deactivate" : "Reactivate"}</SubmitButton>
                      </form>
                    )}
                  </div>
                </div>
              ),
            }))}
          />
        </div>
        {(user.role === "agency_admin" || isSuperAdmin) && (
          <form action={addStaff} className="panel stack dashboard-add-staff">
            <div>
              <p className="kicker">{isSuperAdmin ? "WORKSPACE ACCESS" : "GROW YOUR TEAM"}</p>
              <h3>{isSuperAdmin ? "Invite an agency user" : "Invite an agent"}</h3>
            </div>
            {isSuperAdmin && (
              <label>
                Agency
                <select name="agency_id" required defaultValue="">
                  <option value="" disabled>Select agency</option>
                  {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name} · {agency.status}</option>)}
                </select>
              </label>
            )}
            <label>Name<input name="name" required maxLength={100} /></label>
            <label>Email<input name="email" type="email" required /></label>
            {isSuperAdmin ? (
              <label>Role<select name="role" defaultValue="agent"><option value="agent">Agent</option><option value="agency_admin">Agency admin</option></select></label>
            ) : (
              <input type="hidden" name="role" value="agent" />
            )}
            <SubmitButton className="btn" pendingLabel="Sending invite…">Send email invite</SubmitButton>
          </form>
        )}
      </div>
    </>
  );
}

export async function AgenciesAdminSection({
  openAgencyId,
}: {
  openAgencyId?: string;
}) {
  const supabase = await createSupabaseServerClient();

  const [agenciesRes, staffRes, propertiesRes, leadsSummaryRes, openAgencyLeadsRes, loanProductsRes, providersRes] = await Promise.all([
    supabase.from("agencies").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id,name,email,role,agency_id,is_active").neq("role", "super_admin").order("name"),
    supabase.from("properties").select("id,agency_id,title,intent,price,beds,area,locality,city,status,security_deposit,maintenance_fee,available_from,created_at,images"),
    supabase.from("leads").select("agency_id,status").limit(10000),
    openAgencyId
      ? supabase.from("leads").select("*").eq("agency_id", openAgencyId).order("created_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("agency_loan_products").select("agency_id,loan_type,enabled"),
    supabase.from("service_providers").select("*").order("category").order("name"),
  ]);

  const agencies = supabaseData(agenciesRes.data, agenciesRes.error, "Unable to load agencies.") as AgencySummaryRecord[];
  const staff = supabaseData(staffRes.data, staffRes.error, "Unable to load agency users.");
  const properties = supabaseData(propertiesRes.data, propertiesRes.error, "Unable to load properties.") as Property[];
  const leadSummaryRows = supabaseData(leadsSummaryRes.data, leadsSummaryRes.error, "Unable to load lead summary.");
  const openAgencyLeads = supabaseData(openAgencyLeadsRes.data, openAgencyLeadsRes.error, "Unable to load agency enquiries.");
  const agencyLoanProducts = supabaseData(loanProductsRes.data, loanProductsRes.error, "Unable to load agency loan products.") as { agency_id: string; loan_type: LoanProductType; enabled: boolean }[];
  const providers = supabaseData(providersRes.data, providersRes.error, "Unable to load service providers.");

  const staffById = new Map(staff.map((m) => [m.id, m.name]));
  const propById = new Map(properties.map((p) => [p.id, p.title]));
  const agencyAdminsById = new Map<string, User>();
  for (const m of staff) {
    if (m.role === "agency_admin" && m.agency_id && !agencyAdminsById.has(m.agency_id)) {
      agencyAdminsById.set(m.agency_id, m as User);
    }
  }

  const leadStatsByAgency = new Map<string, { total: number; open: number; closed: number; lost: number }>();
  for (const row of leadSummaryRows) {
    const bucket = leadStatsByAgency.get(row.agency_id) ?? { total: 0, open: 0, closed: 0, lost: 0 };
    bucket.total += 1;
    if (row.status === "closed") bucket.closed += 1;
    else if (row.status === "lost") bucket.lost += 1;
    else bucket.open += 1;
    leadStatsByAgency.set(row.agency_id, bucket);
  }

  return (
    <>
      <div className="dashboard-section-heading">
        <div>
          <p className="kicker">AGENCY ADMINISTRATION</p>
          <h2>Manage agencies</h2>
        </div>
        <p className="muted">Edit profiles, control feature access, and inspect each agency workspace.</p>
      </div>

      <div className="panel dashboard-list">
        <SearchableCollection
          label="Find an agency"
          items={agencies.map((agency) => {
            const leadStats = leadStatsByAgency.get(agency.id) ?? { total: 0, open: 0, closed: 0, lost: 0 };
            const userCount = staff.filter((m) => m.agency_id === agency.id).length;
            const agencyProps = properties.filter((p) => p.agency_id === agency.id);
            const agencyProviders = providers.filter((p) => p.agency_id === agency.id);
            const enabledLoans = agencyLoanProducts.filter((item) => item.agency_id === agency.id && item.enabled).length;
            const isOpen = openAgencyId === agency.id;
            const enquiries = isOpen
              ? openAgencyLeads.map((lead) => ({
                  ...lead,
                  agency_name: agency.name,
                  property_title: lead.property_id ? propById.get(lead.property_id) : undefined,
                  assignee_name: lead.assigned_to ? staffById.get(lead.assigned_to) : undefined,
                }))
              : [];

            return {
              id: agency.id,
              search: `${agency.name} ${agency.phone} ${agency.status}`,
              content: (
                <details className="agency-row workspace-agency" key={agency.id} open={isOpen}>
                  <summary>
                    <span className="workspace-agency-avatar">{agency.name.slice(0, 1).toUpperCase()}</span>
                    <span>
                      <strong>{agency.name}</strong>
                      <small>
                        {userCount} people · {agencyProps.length} properties · {leadStats.total} enquiries ({leadStats.open} open, {leadStats.closed} closed, {leadStats.lost} lost) · {enabledLoans} loan types enabled
                      </small>
                    </span>
                    <span className={`badge ${agency.status}`}>{agency.status}</span>
                    <span className="workspace-expand">Manage ↗</span>
                  </summary>
                  <div className="dashboard-agency-detail">
                    <AgencyCatalogLink agencyId={agency.id} agencyName={agency.name} status={agency.status} />
                    <AgencyDetailsCard agency={agency} editable superAdmin primaryContact={agencyAdminsById.get(agency.id)} />

                    <section className="panel agency-feature-controls" aria-label={`${agency.name} feature access`}>
                      <h3>Feature access</h3>
                      {(["home_loans", "tools", "real_estate_guide", "whatsapp", "ai_agents"] as const).map((feature) => {
                        const enabled = agency.features[feature];
                        const labels = {
                          home_loans: "Home loans",
                          tools: "Tools (service providers)",
                          real_estate_guide: "Real estate guide link",
                          whatsapp: "WhatsApp Business integration",
                          ai_agents: "AI Agent Platform",
                        };
                        return (
                          <form action={updateAgencyFeature} className="agency-feature-control" key={feature}>
                            <input type="hidden" name="agency_id" value={agency.id} />
                            <input type="hidden" name="feature" value={feature} />
                            <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
                            <span>{labels[feature]}</span>
                            <span className={`badge ${enabled ? "active" : "suspended"}`}>{enabled ? "Enabled" : "Disabled"}</span>
                            <SubmitButton className="btn small workspace-secondary">{enabled ? "Disable" : "Enable"}</SubmitButton>
                          </form>
                        );
                      })}
                    </section>

                    <details className="panel dashboard-agency-properties agency-inventory-dropdown">
                      <summary className="agency-inventory-summary" aria-label={`${agency.name} property inventory`}>
                        <span><small className="kicker">AGENCY INVENTORY</small><strong>{agency.name} properties</strong></span>
                        <span className="agency-inventory-count">{agencyProps.length} listings</span>
                        <span className="agency-inventory-chevron" aria-hidden="true">⌄</span>
                      </summary>
                      <div className="agency-inventory-body"><AgencyPropertyList properties={agencyProps} /></div>
                    </details>

                    <section className="panel dashboard-agency-properties" aria-label={`${agency.name} service providers`}>
                      <div className="workspace-card-heading"><div><p className="kicker">SERVICE DIRECTORY</p><h3>{agency.name} service providers</h3></div></div>
                      {agencyProviders.length > 0 ? (
                        <ul>
                          {agencyProviders.map((provider) => (
                            <li key={provider.id}>
                              <span><strong>{provider.name}</strong><small>{provider.category} · {provider.service_area}{provider.phone ? ` · ${provider.phone}` : ""}</small></span>
                              <span className={`badge ${provider.is_active ? "active" : "suspended"}`}>{provider.is_active ? "Available" : "Inactive"}</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="empty">This agency has no service providers yet.</p>}
                    </section>

                    <section className="panel dashboard-agency-properties dashboard-agency-enquiries" aria-label={`${agency.name} customer enquiries`}>
                      <div className="workspace-card-heading">
                        <div><p className="kicker">CUSTOMER RELATIONSHIPS</p><h3>{agency.name} enquiries</h3></div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {!isOpen && leadStats.total > 0 && (
                            <Link className="btn small workspace-secondary" href={`/dashboard?openAgency=${encodeURIComponent(agency.id)}#agencies`}>
                              Load {leadStats.total} enquiries
                            </Link>
                          )}
                          <Link className="btn small workspace-secondary" href={`/dashboard/leads/new?agency_id=${encodeURIComponent(agency.id)}`}>+ Add enquiry</Link>
                        </div>
                      </div>
                      {isOpen && enquiries.length > 0 ? (
                        <LazyEnquiriesTable
                          leads={enquiries}
                          assignees={staff.filter((m) => m.agency_id === agency.id).map((m) => ({ id: m.id, name: m.name, agency_id: m.agency_id }))}
                          properties={agencyProps}
                          homeLoansEnabled
                        />
                      ) : isOpen ? (
                        <p className="empty">This agency has no customer enquiries yet.</p>
                      ) : (
                        <p className="muted">{leadStats.total} total enquiries ({leadStats.open} open). Click &ldquo;Load enquiries&rdquo; to inspect records.</p>
                      )}
                    </section>

                    <div className="dashboard-row-end">
                      <span className={`badge ${agency.status}`}>{agency.status}</span>
                      <span className="muted">{userCount} users · {agencyProps.length} listings</span>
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
              ),
            };
          })}
        />
      </div>
    </>
  );
}

export async function LoansAdminSection() {
  const supabase = await createSupabaseServerClient();
  const [agenciesRes, productsRes, typesRes, updatesRes] = await Promise.all([
    supabase.from("agencies").select("id,name,status").order("name"),
    supabase.from("agency_loan_products").select("agency_id,loan_type,enabled"),
    supabase.from("loan_types").select("code,name,is_active").order("sort_order").order("name"),
    supabase.from("activity").select("id,agency_id,actor,action,created_at").like("action", "Updated home-loan request:%").order("created_at", { ascending: false }).limit(8),
  ]);

  const agencies = supabaseData(agenciesRes.data, agenciesRes.error, "Unable to load agencies.");
  const agencyLoanProducts = supabaseData(productsRes.data, productsRes.error, "Unable to load agency loan products.") as { agency_id: string; loan_type: LoanProductType; enabled: boolean }[];
  const loanCatalog = supabaseData(typesRes.data, typesRes.error, "Unable to load loan types.").filter((i) => i.is_active).map((i) => ({ id: i.code, label: i.name }));
  const recentLoanUpdates = supabaseData(updatesRes.data, updatesRes.error, "Unable to load loan updates.");
  const agenciesById = new Map(agencies.map((a) => [a.id, a.name]));

  return (
    <>
      <div className="dashboard-section-heading">
        <div><p className="kicker">AGENCY FINANCING ACCESS</p><h2>Loans by agency</h2></div>
        <p className="muted">Enable Personal, Business, Home, LAP, and Education loans separately for each agency.</p>
      </div>
      <section className="panel dashboard-section" aria-label="Recent agency loan updates">
        <div className="dashboard-section-heading">
          <div><p className="kicker">AGENCY ACTIVITY</p><h3>Recent loan updates</h3></div>
          <Link className="btn small workspace-secondary" href="/dashboard/admin/loans">View loan applications</Link>
        </div>
        {recentLoanUpdates.length ? (
          <div className="dashboard-list">
            {recentLoanUpdates.map((entry) => (
              <article className="workspace-card" key={entry.id}>
                <p><strong>{entry.action}</strong></p>
                <p className="muted">{entry.agency_id ? agenciesById.get(entry.agency_id) || "Agency" : "Platform"} · {entry.actor} · {new Date(entry.created_at).toLocaleString("en-IN")}</p>
              </article>
            ))}
          </div>
        ) : <p className="muted">Agency loan changes will appear here.</p>}
      </section>
      <div className="stack">
        {agencies.map((agency) => (
          <section className="panel" key={agency.id} aria-label={`${agency.name} loan products`}>
            <div className="workspace-card-heading">
              <div><p className="kicker">{agency.status.toUpperCase()} AGENCY · {agencyLoanProducts.filter((item) => item.agency_id === agency.id && item.enabled).length}/{loanCatalog.length} ACTIVE</p><h3>{agency.name}</h3></div>
            </div>
            <div className="agency-feature-controls">
              {loanCatalog.map((product) => {
                const enabled = agencyLoanProducts.some((item) => item.agency_id === agency.id && item.loan_type === product.id && item.enabled);
                return (
                  <form action={updateAgencyLoanProduct} className="agency-feature-control" key={product.id}>
                    <input type="hidden" name="agency_id" value={agency.id} />
                    <input type="hidden" name="loan_type" value={product.id} />
                    <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
                    <span className="agency-loan-product">
                      {LOAN_PRODUCT_IMAGES[product.id] ? <Image src={LOAN_PRODUCT_IMAGES[product.id]} alt="" width={64} height={48} unoptimized /> : <span className="dashboard-sidebar-icon" aria-hidden="true">₹</span>}
                      <span>{product.label}</span>
                    </span>
                    <span className={`badge ${enabled ? "active" : "suspended"}`}>{enabled ? "Enabled" : "Disabled"}</span>
                    <SubmitButton className="btn small workspace-secondary">{enabled ? "Disable" : "Enable"}</SubmitButton>
                  </form>
                );
              })}
              {!loanCatalog.length && <p className="muted">Add an active loan type to configure agency access.</p>}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

export async function HomeLoansSection({ user }: { user: User }) {
  const isSuperAdmin = user.role === "super_admin";
  const supabase = await createSupabaseServerClient();

  const [loanLeadsRes, staffRes, propertiesRes, agenciesRes] = await Promise.all([
    (() => {
      const q = supabase.from("loan_leads").select("*").order("created_at", { ascending: false });
      return isSuperAdmin ? q : q.eq("agency_id", user.agency_id || "");
    })(),
    (() => {
      const q = supabase.from("profiles").select("id,name,agency_id").neq("role", "super_admin").order("name");
      return isSuperAdmin ? q : q.eq("agency_id", user.agency_id || "");
    })(),
    (() => {
      const q = supabase.from("properties").select("id,title");
      return isSuperAdmin ? q : q.eq("agency_id", user.agency_id || "");
    })(),
    isSuperAdmin ? supabase.from("agencies").select("id,name") : Promise.resolve({ data: [], error: null }),
  ]);

  const loanLeads = supabaseData(loanLeadsRes.data, loanLeadsRes.error, "Unable to load home-loan leads.") as LoanLead[];
  const staff = supabaseData(staffRes.data, staffRes.error, "Unable to load staff.");
  const properties = supabaseData(propertiesRes.data, propertiesRes.error, "Unable to load properties.");
  const agencies = isSuperAdmin ? supabaseData(agenciesRes.data, agenciesRes.error, "Unable to load agencies.") : [];

  const staffById = new Map(staff.map((m) => [m.id, m.name]));
  const propById = new Map(properties.map((p) => [p.id, p.title]));
  const agencyById = new Map(agencies.map((a) => [a.id, a.name]));

  const rows = loanLeads.map((lead) => ({
    ...lead,
    agency_name: agencyById.get(lead.agency_id),
    property_title: lead.property_id ? propById.get(lead.property_id) : undefined,
    assignee_name: lead.assigned_to ? staffById.get(lead.assigned_to) : undefined,
  }));

  return (
    <>
      <div className="dashboard-section-heading">
        <div>
          <p className="kicker">FINANCING WORKSPACE</p>
          <h2>{isSuperAdmin ? "Agency Loan Details" : "Loans pipeline"}</h2>
        </div>
        <p className="muted">{isSuperAdmin ? "Review and manage requests across every agency." : "Track each request and keep applications moving."}</p>
      </div>
      <LazyHomeLoansBoard leads={rows} assignees={staff} isAdmin={isSuperAdmin} />
    </>
  );
}

export async function ServicesSection({ user }: { user: User }) {
  const isSuperAdmin = user.role === "super_admin";
  const supabase = await createSupabaseServerClient();

  const [providersRes, agenciesRes] = await Promise.all([
    (() => {
      const q = supabase.from("service_providers").select("*").order("category").order("name");
      return isSuperAdmin ? q : q.eq("agency_id", user.agency_id || "");
    })(),
    isSuperAdmin
      ? supabase.from("agencies").select("id,name,status").order("name")
      : user.agency_id
        ? supabase.from("agencies").select("id,name,status").eq("id", user.agency_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
  ]);

  const rawProviders = supabaseData(providersRes.data, providersRes.error, "Unable to load service providers.");
  const agencies = isSuperAdmin
    ? supabaseData(agenciesRes.data as { id: string; name: string; status: string }[] | null, agenciesRes.error, "Unable to load agencies.")
    : agenciesRes.data
      ? [agenciesRes.data as { id: string; name: string; status: string }]
      : [];
  const agenciesById = new Map(agencies.map((a) => [a.id, a.name]));

  const providers = rawProviders.map((p) => ({ ...p, agency_name: agenciesById.get(p.agency_id) }));
  const groups = isSuperAdmin
    ? [
        ...agencies.map((agency) => ({
          id: agency.id,
          name: agency.name,
          providers: providers.filter((p) => p.agency_id === agency.id),
        })),
        ...(providers.some((p) => !agenciesById.has(p.agency_id))
          ? [{ id: "unassigned", name: "Unassigned agency", providers: providers.filter((p) => !agenciesById.has(p.agency_id)) }]
          : []),
      ]
    : [{ id: user.agency_id || "", name: agencies[0]?.name || "Your agency", providers }];

  return (
    <>
      <div className="dashboard-section-heading">
        <div><p className="kicker">LOCAL SERVICE DIRECTORY</p><h2>Service providers</h2></div>
        <p className="muted">Keep plumbers, electricians, painters, and trusted local contacts together.</p>
      </div>
      <div className="stack service-provider-groups">
        {groups.map((group) => (
          <details className="panel service-provider-agency-group" key={group.id} open={!isSuperAdmin}>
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
          </details>
        ))}
      </div>
    </>
  );
}

export async function AnalyticsAdminSection() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("activity")
    .select("id,agency_id,actor,action,created_at")
    .or("action.like.[Support Contact]%,action.like.[Listing Report]%,action.like.[Privacy Request]%")
    .order("created_at", { ascending: false })
    .limit(12);

  const recentSupportItems = supabaseData(data, error, "Unable to load support and trust reports.");

  return (
    <>
      <div className="dashboard-section-heading">
        <div><p className="kicker">SITE PERFORMANCE</p><h2>Analytics &amp; support inbox</h2></div>
        <p className="muted">Production page views alongside customer contact enquiries, listing reports, and privacy requests.</p>
      </div>
      <AdminAnalyticsPanel />
      <section className="panel dashboard-section" aria-label="Support, safety, and privacy inbox">
        <div className="dashboard-section-heading">
          <div><p className="kicker">TRUST &amp; SUPPORT LOG</p><h3>Contact enquiries, listing reports &amp; privacy requests</h3></div>
        </div>
        {recentSupportItems.length ? (
          <div className="dashboard-list">
            {recentSupportItems.map((entry) => (
              <article className="workspace-card" key={entry.id}>
                <p><strong>{entry.action}</strong></p>
                <p className="muted">{entry.actor} · {new Date(entry.created_at).toLocaleString("en-IN")}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="muted">Submissions from Contact Us, Safety Center listing reports, and DPDP privacy requests appear here.</p>
        )}
      </section>
    </>
  );
}

export function ToolsSection() {
  return (
    <>
      <div className="dashboard-section-heading">
        <div><p className="kicker">AGENCY TOOLKIT</p><h2>Property finance tools</h2></div>
        <p className="muted">Explore estimates for loans, ownership costs, returns and property areas. Results stay in this browser.</p>
      </div>
      <LazyDashboardTools />
    </>
  );
}

export function GuideSection({ toolsEnabled }: { toolsEnabled: boolean }) {
  const articles = getGuideArticles();
  return (
    <>
      <div className="dashboard-section-heading">
        <div><p className="kicker">KARNATAKA PROPERTY GUIDE</p><h2>Real estate guide</h2></div>
        <p className="muted">Browse the guide without leaving your agency dashboard.</p>
      </div>
      <LazyGuideWorkspace articles={articles} toolsEnabled={toolsEnabled} />
    </>
  );
}

export function LoanSettingsSection() {
  return (
    <>
      <div className="dashboard-section-heading">
        <div><p className="kicker">PLATFORM CONFIGURATION</p><h2>Loan settings</h2></div>
        <p className="muted">Configure loan types, lenders, and commission rules without leaving the dashboard.</p>
      </div>
      <AdminLoanSettingsPanel />
    </>
  );
}
