"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { DemoAgencyProfile, DemoEnquiry, DemoLoan, DemoOrder, DemoProperty, DemoServiceProvider, DemoTeamMember, DemoWorkspaceData } from "@/lib/demo/types";
import { clearDemoSession, createBrowserRepository, isDemoSessionValid } from "@/lib/data/browser-repository";
import { clearDemoWorkspaceStorage } from "@/lib/data/local-storage-adapter";
import { downloadExcelWorkbook } from "@/lib/browser-excel";
import { logout } from "@/app/actions";
import { GuideWorkspace } from "@/components/guide/guide-workspace";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandMark } from "@/components/brand-mark";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { AgencyOverviewRedesign } from "@/components/dashboard/agency-overview-redesign";
import {
  computeAgencyOverviewMetricsFallback,
  parseOverviewRange,
  type OverviewRangeKey,
  type RecentOverviewActivity,
  type RecentOverviewEnquiry,
} from "@/lib/data/agency-overview";
import type { GuideArticle } from "@/lib/real-estate-guide";
import styles from "./workspace.module.css";

type Tab = "overview" | "properties" | "orders" | "enquiries" | "loans" | "services" | "team" | "agency" | "guide";
type Editing = { kind: "property" | "order" | "enquiry" | "loan" | "service" | "team"; id: string } | null;
const defaultPhoto = "/images/interior.jpg";
const tabs: [Tab, UiIconName, string][] = [["overview", "overview", "Overview"], ["properties", "home", "Properties"], ["enquiries", "leads", "Enquiries"], ["team", "team", "Team"], ["orders", "orders", "Deals"], ["services", "services", "Service providers"], ["loans", "loans", "Loans"], ["guide", "guide", "Property guide"], ["agency", "settings", "Settings"]];
const VALID_TABS = new Set<Tab>(tabs.map(([key]) => key));

function id() { return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function money(value: number) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value || 0); }

async function compressedPhoto(file?: File): Promise<string> {
  if (!file) return "";
  if (file.size > 8 * 1024 * 1024) throw new Error("Choose an image under 8 MB.");
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use a JPEG, PNG, or WebP image.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image compression is unavailable in this browser.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const output = canvas.toDataURL("image/jpeg", 0.78);
  if (output.length > 800_000) throw new Error("This photo is too large for browser storage. Choose a smaller image.");
  return output;
}

export function DemoWorkspace({ guideArticles = [] }: { guideArticles?: GuideArticle[] }) {
  const [data, setData] = useState<DemoWorkspaceData | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [uploadedImage, setUploadedImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [overviewRange, setOverviewRange] = useState<OverviewRangeKey>("30d");
  const [collapsed, setCollapsed] = useState(false);
  const [demoActivityLog, setDemoActivityLog] = useState<RecentOverviewActivity[]>([]);
  const repository = useMemo(() => createBrowserRepository(), []);

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash.slice(1) as Tab;
      if (VALID_TABS.has(hash)) setTab(hash);
    };
    const frame = window.requestAnimationFrame(syncHash);
    window.addEventListener("hashchange", syncHash);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", syncHash);
    };
  }, []);

  useEffect(() => {
    void repository.loadWorkspace().then(setData).catch(() => setNotice("Browser storage is unavailable. Enable site storage to use the demo."));
  }, [repository]);

  useEffect(() => {
    const verifySession = () => {
      if (!isDemoSessionValid()) window.location.replace("/login?toast=logout");
    };
    const verifyOnRestore = (event: PageTransitionEvent) => { if (event.persisted) verifySession(); };
    verifySession();
    window.addEventListener("pageshow", verifyOnRestore);
    window.addEventListener("storage", verifySession);
    return () => {
      window.removeEventListener("pageshow", verifyOnRestore);
      window.removeEventListener("storage", verifySession);
    };
  }, []);

  async function save(next: DemoWorkspaceData, message = "Saved on this device for 24 hours.", activityAction?: string) {
    try {
      await repository.saveWorkspace(next);
      setData(next);
      setNotice(message);
      if (activityAction) {
        setDemoActivityLog((prev) => [{ id: id(), actor: next.agency.contact || next.agency.name, action: activityAction, created_at: new Date().toISOString() }, ...prev].slice(0, 10));
      }
    }
    catch { setNotice("Browser storage is full. Try a smaller photo or reset the demo data."); }
  }
  const expiresAt = data?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const timeout = window.setTimeout(() => {
      clearDemoWorkspaceStorage();
      window.location.reload();
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [expiresAt, repository]);
  async function resetDemo() {
    if (!clearDemoWorkspaceStorage()) { setNotice("Could not reset demo storage. Check this browser's storage settings."); return; }
    window.location.reload();
  }
  async function exportLocalWorkbook() {
    if (!data || exporting) return;
    setExporting(true);
    try {
      const properties = data.properties.map(({ image, ...property }) => ({ ...property, image: image.startsWith("data:") ? "Photo remains in this browser demo storage" : image }));
      const overview = [{ agency: data.agency.name, exported_at: new Date().toISOString(), properties: data.properties.length, enquiries: data.enquiries.length, orders: data.orders.length, loans: data.loans.length, service_providers: data.serviceProviders.length, team_members: data.team.length, storage: "This workbook was generated from browser-local demo data." }];
      await downloadExcelWorkbook(`nammabhoomi-demo-${new Date().toISOString().slice(0, 10)}.xlsx`, [
        { name: "Overview", rows: overview },
        { name: "Agency profile", rows: [data.agency] },
        { name: "Properties", rows: properties },
        { name: "Enquiries", rows: data.enquiries },
        { name: "Orders and deals", rows: data.orders },
        { name: "Loan requests", rows: data.loans },
        { name: "Service providers", rows: data.serviceProviders },
        { name: "Team", rows: data.team },
      ]);
      setNotice("Excel workbook downloaded from this browser's demo data. Nothing was sent to Supabase.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not export the browser demo workbook.");
    } finally { setExporting(false); }
  }
  function saveAgency(form: FormData) {
    if (!data) return;
    const agency: DemoAgencyProfile = { ...data.agency, name: String(form.get("name") || ""), contact: String(form.get("contact") || ""), email: String(form.get("email") || ""), phone: String(form.get("phone") || ""), whatsapp: String(form.get("whatsapp") || ""), website: String(form.get("website") || ""), address: String(form.get("address") || ""), city: String(form.get("city") || ""), about: String(form.get("about") || "") };
    void repository.agencyProfile.update(agency).then((saved) => save({ ...data, agency: saved })).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Could not save agency details in this browser."));
  }
  function saveProperty(form: FormData) {
    if (!data) return;
    const property: DemoProperty = { id: String(form.get("id") || id()), title: String(form.get("title") || ""), intent: String(form.get("intent") || "Sale") as DemoProperty["intent"], type: String(form.get("type") || "Apartment"), price: Number(form.get("price") || 0), beds: Number(form.get("beds") || 0), baths: Number(form.get("baths") || 0), sqft: Number(form.get("sqft") || 0), locality: String(form.get("locality") || ""), city: String(form.get("city") || "Bengaluru"), status: String(form.get("status") || "Active") as DemoProperty["status"], description: String(form.get("description") || ""), image: uploadedImage || String(form.get("existingImage") || defaultPhoto) };
    const exists = data.properties.some((row) => row.id === property.id);
    const operation = exists ? repository.properties.update(property.id, property) : repository.properties.create(property);
    void operation.then(() => save({ ...data, properties: exists ? data.properties.map((row) => row.id === property.id ? property : row) : [property, ...data.properties] }, exists ? "Property updated in this browser." : "Property created in this browser.", `${exists ? "Updated" : "Created"} property: ${property.title}`)).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Could not save the property in this browser."));
    setEditing(null); setUploadedImage("");
  }
  function saveEnquiry(form: FormData) {
    if (!data) return;
    const enquiry: DemoEnquiry = { id: String(form.get("id") || id()), name: String(form.get("name") || ""), phone: String(form.get("phone") || ""), email: String(form.get("email") || ""), property: String(form.get("property") || ""), requirements: String(form.get("requirements") || ""), status: String(form.get("status") || "New") as DemoEnquiry["status"] };
    const exists = data.enquiries.some((row) => row.id === enquiry.id);
    const operation = exists ? repository.enquiries.update(enquiry.id, enquiry) : repository.enquiries.create(enquiry);
    void operation.then(() => save({ ...data, enquiries: exists ? data.enquiries.map((row) => row.id === enquiry.id ? enquiry : row) : [enquiry, ...data.enquiries] }, exists ? "Enquiry updated in this browser." : "Enquiry created in this browser.", `${exists ? "Updated" : "New"} enquiry: ${enquiry.name}`)).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Could not save the enquiry in this browser."));
    setEditing(null);
  }
  function saveOrder(form: FormData) {
    if (!data) return;
    const order: DemoOrder = { id: String(form.get("id") || id()), property: String(form.get("property") || ""), customer: String(form.get("customer") || ""), dealType: String(form.get("dealType") || "Buy") as DemoOrder["dealType"], source: String(form.get("source") || "Website") as DemoOrder["source"], value: Number(form.get("value") || 0), commission: Number(form.get("commission") || 0), status: String(form.get("status") || "Open") as DemoOrder["status"], date: String(form.get("date") || new Date().toISOString().slice(0, 10)) };
    const exists = data.orders.some((row) => row.id === order.id);
    const operation = exists ? repository.orders.update(order.id, order) : repository.orders.create(order);
    void operation.then(() => save({ ...data, orders: exists ? data.orders.map((row) => row.id === order.id ? order : row) : [order, ...data.orders] }, exists ? "Order updated in this browser." : "Order created in this browser.", `${order.status === "Closed" ? "Closed" : "Updated"} ${order.dealType.toLowerCase()} deal: ${order.property}`)).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Could not save this order in this browser."));
    setEditing(null);
  }
  function saveLoan(form: FormData) {
    if (!data) return;
    const loan: DemoLoan = { id: String(form.get("id") || id()), customer: String(form.get("customer") || ""), property: String(form.get("property") || ""), loanType: String(form.get("loanType") || "Home loan"), amount: Number(form.get("amount") || 0), bank: String(form.get("bank") || ""), status: String(form.get("status") || "Draft") as DemoLoan["status"], notes: String(form.get("notes") || "") };
    const exists = data.loans.some((row) => row.id === loan.id);
    const operation = exists ? repository.loans.update(loan.id, loan) : repository.loans.create(loan);
    void operation.then(() => save({ ...data, loans: exists ? data.loans.map((row) => row.id === loan.id ? loan : row) : [loan, ...data.loans] }, exists ? "Loan request updated in this browser." : "Loan request created in this browser.")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Could not save this loan request in this browser."));
    setEditing(null);
  }
  function saveServiceProvider(form: FormData) {
    if (!data) return;
    const provider: DemoServiceProvider = { id: String(form.get("id") || id()), name: String(form.get("name") || ""), category: String(form.get("category") || "Other"), phone: String(form.get("phone") || ""), email: String(form.get("email") || ""), serviceArea: String(form.get("serviceArea") || ""), address: String(form.get("address") || ""), notes: String(form.get("notes") || ""), isActive: form.get("isActive") === "on" };
    const exists = data.serviceProviders.some((row) => row.id === provider.id);
    const operation = exists ? repository.serviceProviders.update(provider.id, provider) : repository.serviceProviders.create(provider);
    void operation.then(() => save({ ...data, serviceProviders: exists ? data.serviceProviders.map((row) => row.id === provider.id ? provider : row) : [provider, ...data.serviceProviders] }, exists ? "Service provider updated in this browser." : "Service provider added in this browser.")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Could not save this service provider in this browser."));
    setEditing(null);
  }
  function saveTeamMember(form: FormData) {
    if (!data) return;
    const member: DemoTeamMember = { id: String(form.get("id") || id()), name: String(form.get("name") || ""), email: String(form.get("email") || ""), phone: String(form.get("phone") || ""), role: String(form.get("role") || "Property agent") as DemoTeamMember["role"], status: String(form.get("status") || "Active") as DemoTeamMember["status"] };
    const exists = data.team.some((row) => row.id === member.id);
    const operation = exists ? repository.teamMembers.update(member.id, member) : repository.teamMembers.create(member);
    void operation.then(() => save({ ...data, team: exists ? data.team.map((row) => row.id === member.id ? member : row) : [member, ...data.team] }, exists ? "Team member updated in this browser." : "Team member added in this browser.")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Could not save the team member in this browser."));
    setEditing(null);
  }
  async function removeRecord(kind: "property" | "order" | "enquiry" | "loan" | "service" | "team", recordId: string, name: string) {
    if (!data || !confirm(`Delete ${name} from this demo?`)) return;
    const repo = kind === "property" ? repository.properties : kind === "order" ? repository.orders : kind === "enquiry" ? repository.enquiries : kind === "loan" ? repository.loans : kind === "service" ? repository.serviceProviders : repository.teamMembers;
    try {
      await repo.delete(recordId);
      const next = kind === "property" ? { ...data, properties: data.properties.filter((row) => row.id !== recordId) }
        : kind === "order" ? { ...data, orders: data.orders.filter((row) => row.id !== recordId) }
        : kind === "enquiry" ? { ...data, enquiries: data.enquiries.filter((row) => row.id !== recordId) }
        : kind === "loan" ? { ...data, loans: data.loans.filter((row) => row.id !== recordId) }
        : kind === "service" ? { ...data, serviceProviders: data.serviceProviders.filter((row) => row.id !== recordId) }
        : { ...data, team: data.team.filter((row) => row.id !== recordId) };
      setData(next); setNotice(`${name} deleted from this browser demo.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not delete this item from browser storage."); }
  }
  if (!data) return <main className={styles.loading}>Opening your private demo…</main>;

  const openEnquiries = data.enquiries.filter((enquiry) => !["Closed", "Lost"].includes(enquiry.status)).length;
  const seedAnchorMs = data.expiresAt - 24 * 60 * 60 * 1000;
  const rangeMeta = parseOverviewRange(overviewRange);
  const demoMetrics = computeAgencyOverviewMetricsFallback({
    properties: data.properties.map((property, index) => ({
      status: property.status === "Active" ? "published" : property.status === "Draft" ? "pending" : property.status.toLowerCase(),
      publicly_visible: property.status === "Active",
      created_at: new Date(seedAnchorMs - index * 2 * 86_400_000).toISOString(),
    })),
    leads: data.enquiries.map((enquiry, index) => ({
      status: enquiry.status.toLowerCase(),
      created_at: new Date(seedAnchorMs - index * 3 * 86_400_000).toISOString(),
    })),
    deals: data.orders.map((order) => {
      const commissionAmount = Math.round((order.value * order.commission) / 100);
      return {
        status: order.status.toLowerCase() as "open" | "closed" | "cancelled",
        deal_value: order.value,
        commission_amount: commissionAmount,
        commission_paid: order.status === "Closed" ? commissionAmount : 0,
        deal_date: order.date,
      };
    }),
    teamCount: data.team.length,
    serviceProvidersCount: data.serviceProviders.length,
    days: rangeMeta.days,
    now: new Date(seedAnchorMs),
  });
  const demoRecentEnquiries: RecentOverviewEnquiry[] = data.enquiries.slice(0, 6).map((enquiry, index) => ({
    id: enquiry.id,
    name: enquiry.name,
    phone: enquiry.phone,
    email: enquiry.email,
    source: index % 3 === 0 ? "website" : index % 3 === 1 ? "walk_in" : "referral",
    status: enquiry.status.toLowerCase(),
    requirements: enquiry.requirements,
    property_title: enquiry.property,
    assignee_name: data.team[index % Math.max(1, data.team.length)]?.name,
    created_at: new Date(seedAnchorMs - index * 3 * 86_400_000).toISOString(),
  }));
  const demoSeedActivity: RecentOverviewActivity[] = [
    ...data.orders.slice(0, 2).map((order, idx) => ({
      id: `seed-order-${order.id}`,
      actor: data.agency.contact,
      action: `${order.status === "Closed" ? "Closed" : "Updated"} ${order.dealType.toLowerCase()} deal: ${order.property}`,
      created_at: new Date(`${order.date}T10:00:00`).toISOString() || new Date(seedAnchorMs - idx * 86_400_000).toISOString(),
    })),
    ...data.enquiries.slice(0, 2).map((enquiry, idx) => ({
      id: `seed-enq-${enquiry.id}`,
      actor: data.team[idx % Math.max(1, data.team.length)]?.name || data.agency.contact,
      action: `Enquiry ${enquiry.status.toLowerCase()}: ${enquiry.name}`,
      created_at: new Date(seedAnchorMs - idx * 2 * 86_400_000).toISOString(),
    })),
    ...data.properties.slice(0, 2).map((property, idx) => ({
      id: `seed-prop-${property.id}`,
      actor: data.agency.contact,
      action: `${property.status === "Active" ? "Published" : "Added"} property: ${property.title}`,
      created_at: new Date(seedAnchorMs - (idx + 1) * 2 * 86_400_000).toISOString(),
    })),
  ];
  const recentDemoActivity = [...demoActivityLog, ...demoSeedActivity].slice(0, 6);

  return <main className={`${styles.page} ${collapsed ? styles.pageCollapsed : ""}`}>
    <header className={styles.header}><Link className={styles.brand} href="/"><BrandMark size={30} /><span>NAMMABHOOMI</span></Link><div className={styles.headerRight}><ThemeToggle compact /><span className={styles.localBadge}><i />Demo</span><form action={logout} onSubmit={clearDemoSession}><button className={styles.contact} type="submit">Sign out</button></form></div></header>
    <div className={styles.notice}><strong>Demo mode - changes are saved only in your browser.</strong><button className={styles.resetButton} onClick={resetDemo}>Reset demo data</button></div>
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.agency}><BrandMark size={38} tone="dark" /><div><strong>{data.agency.name}</strong><small>DEMO WORKSPACE</small></div></div>
        <nav className={styles.nav} aria-label="Demo workspace">
          {tabs.map(([key, icon, label]) => (
            <button key={key} className={tab === key ? styles.active : ""} title={label} onClick={() => { setTab(key); setEditing(null); }}>
              <span aria-hidden="true"><UiIcon name={icon} size={16} /></span>
              <span>{label}</span>
              {key === "enquiries" && openEnquiries > 0 ? <small>{openEnquiries}</small> : null}
            </button>
          ))}
          <button type="button" title="Customers" onClick={() => { setTab("enquiries"); setEditing({ kind: "enquiry", id: "new" }); }}>
            <span aria-hidden="true"><UiIcon name="customers" size={16} /></span>
            <span>Customers</span>
          </button>
          <button type="button" title="Reports (Excel)" disabled={exporting} onClick={() => void exportLocalWorkbook()}>
            <span aria-hidden="true"><UiIcon name="reports" size={16} /></span>
            <span>{exporting ? "Exporting…" : "Reports"}</span>
          </button>
        </nav>
        <div className={styles.sideBottom}>
          <Link className={styles.sideLink} href="/faq" title="Help Center"><UiIcon name="help" size={16} /><span>Help Center</span></Link>
          <Link className={styles.sideLink} href="/" title="View public website"><UiIcon name="home" size={16} /><span>Public site</span></Link>
          <button type="button" className={styles.sideLink} onClick={() => setCollapsed((c) => !c)} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
            <UiIcon name={collapsed ? "expand" : "collapse"} size={16} /><span>{collapsed ? "Expand" : "Collapse"}</span>
          </button>
        </div>
      </aside>
      <section className={styles.main}>
        {notice && <p className={styles.toast} role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss">×</button></p>}
        {tab === "overview" && (
          <AgencyOverviewRedesign
            agencyName={data.agency.name}
            rangeKey={overviewRange}
            rangeLabel={rangeMeta.label}
            metrics={demoMetrics}
            recentEnquiries={demoRecentEnquiries}
            recentActivity={recentDemoActivity}
            onRangeChange={setOverviewRange}
            onNavigateSection={(section) => {
              setEditing(null);
              if (section === "inventory") setTab("properties");
              else if (section === "leads") setTab("enquiries");
              else if (section === "orders") setTab("orders");
              else if (section === "team") setTab("team");
            }}
            onAddProperty={() => {
              setUploadedImage("");
              setTab("properties");
              setEditing({ kind: "property", id: "new" });
            }}
            onAddEnquiry={() => {
              setTab("enquiries");
              setEditing({ kind: "enquiry", id: "new" });
            }}
            onInspectEnquiry={(name) => {
              setTab("enquiries");
              const match = data.enquiries.find((item) => item.name === name);
              if (match) setEditing({ kind: "enquiry", id: match.id });
            }}
          />
        )}
        {tab === "agency" && <><div className={styles.pageTitle}><div><p className={styles.kicker}>YOUR BUSINESS DETAILS</p><h1>Agency profile</h1><p>Update your sample profile. Changes stay in this browser.</p></div></div><form className={styles.form} action={saveAgency}><div className={styles.formGrid}><label>Agency name<input name="name" required defaultValue={data.agency.name} /></label><label>Primary contact<input name="contact" defaultValue={data.agency.contact} /></label><label>Business email<input name="email" type="email" defaultValue={data.agency.email} /></label><label>Phone<input name="phone" defaultValue={data.agency.phone} /></label><label>WhatsApp<input name="whatsapp" defaultValue={data.agency.whatsapp} /></label><label>Website<input name="website" defaultValue={data.agency.website} /></label><label className={styles.full}>Office address<input name="address" defaultValue={data.agency.address} /></label><label className={styles.full}>City<input name="city" defaultValue={data.agency.city} /></label><label className={styles.full}>About your agency<textarea name="about" rows={4} defaultValue={data.agency.about} /></label></div><button className={styles.primary}>Save agency profile</button></form></>}
        {tab === "properties" && <><div className={styles.pageTitle}><div><p className={styles.kicker}>LISTINGS WORKSPACE</p><h1>Properties</h1><p>Add, edit, and delete sample listings and photos. All changes remain local.</p></div><button className={styles.primary} onClick={() => { setUploadedImage(""); setEditing({ kind: "property", id: "new" }); }}>＋ Add property</button></div>{editing?.kind === "property" && <PropertyForm key={editing.id} property={data.properties.find((row) => row.id === editing.id)} uploadedImage={uploadedImage} setUploadedImage={setUploadedImage} setBusy={setBusy} save={saveProperty} busy={busy} cancel={() => setEditing(null)} />}{data.properties.map((property) => <RecordRow key={property.id} image={property.image} title={property.title} detail={`${property.locality}, ${property.city} · ${property.beds} bed · ${property.sqft.toLocaleString()} sqft · ${property.status}`} value={money(property.price)} edit={() => { setUploadedImage(""); setEditing({ kind: "property", id: property.id }); }} remove={() => void removeRecord("property", property.id, property.title)} />)}</>}
        {tab === "orders" && <><div className={styles.pageTitle}><div><p className={styles.kicker}>PROPERTY DEALS</p><h1>Order management</h1><p>Track sample sales, rentals, leases, commissions, and payment status. Changes stay in this browser.</p></div><button className={styles.primary} onClick={() => setEditing({ kind: "order", id: "new" })}>＋ Add order</button></div>{editing?.kind === "order" && <OrderForm key={editing.id} order={data.orders.find((row) => row.id === editing.id)} properties={data.properties} save={saveOrder} cancel={() => setEditing(null)} />}{data.orders.map((order) => <RecordRow key={order.id} title={order.customer} detail={`${order.dealType} · ${order.property} · ${order.source} · ${order.status} · ${order.date}`} value={money(order.value)} edit={() => setEditing({ kind: "order", id: order.id })} remove={() => void removeRecord("order", order.id, order.customer)} />)}</>}
        {tab === "enquiries" && <><div className={styles.pageTitle}><div><p className={styles.kicker}>CUSTOMER INTEREST</p><h1>Enquiries</h1><p>Track demo customer enquiries and update their status.</p></div><button className={styles.primary} onClick={() => setEditing({ kind: "enquiry", id: "new" })}>＋ Add enquiry</button></div>{editing?.kind === "enquiry" && <EnquiryForm key={editing.id} enquiry={data.enquiries.find((row) => row.id === editing.id)} properties={data.properties} save={saveEnquiry} cancel={() => setEditing(null)} />}{data.enquiries.map((enquiry) => <RecordRow key={enquiry.id} title={enquiry.name} detail={`${enquiry.property} · ${enquiry.phone} · ${enquiry.status}`} value={enquiry.email} edit={() => setEditing({ kind: "enquiry", id: enquiry.id })} remove={() => void removeRecord("enquiry", enquiry.id, enquiry.name)} />)}</>}
        {tab === "loans" && <><div className={styles.pageTitle}><div><p className={styles.kicker}>FINANCING PIPELINE</p><h1>Loan requests</h1><p>Explore loan tracking with fictional records stored only in this browser.</p></div><button className={styles.primary} onClick={() => setEditing({ kind: "loan", id: "new" })}>＋ Add loan request</button></div>{editing?.kind === "loan" && <LoanForm key={editing.id} loan={data.loans.find((row) => row.id === editing.id)} properties={data.properties} save={saveLoan} cancel={() => setEditing(null)} />}{data.loans.map((loan) => <RecordRow key={loan.id} title={loan.customer} detail={`${loan.loanType} · ${loan.property} · ${loan.bank} · ${loan.status}`} value={money(loan.amount)} edit={() => setEditing({ kind: "loan", id: loan.id })} remove={() => void removeRecord("loan", loan.id, loan.customer)} />)}</>}
        {tab === "services" && <><div className={styles.pageTitle}><div><p className={styles.kicker}>LOCAL SERVICE DIRECTORY</p><h1>Service providers</h1><p>Manage sample tradespeople and service contacts. Nothing is sent to Supabase.</p></div><button className={styles.primary} onClick={() => setEditing({ kind: "service", id: "new" })}>＋ Add provider</button></div>{editing?.kind === "service" && <ServiceProviderForm key={editing.id} provider={data.serviceProviders.find((row) => row.id === editing.id)} save={saveServiceProvider} cancel={() => setEditing(null)} />}{data.serviceProviders.map((provider) => <RecordRow key={provider.id} title={provider.name} detail={`${provider.category} · ${provider.serviceArea} · ${provider.isActive ? "Available" : "Inactive"} · ${provider.phone}`} value={provider.email} edit={() => setEditing({ kind: "service", id: provider.id })} remove={() => void removeRecord("service", provider.id, provider.name)} />)}</>}
        {tab === "guide" && <><div className={styles.pageTitle}><div><p className={styles.kicker}>KARNATAKA PROPERTY GUIDE</p><h1>Real estate guide</h1><p>Browse plain-language property records, approvals, and checklists inside your workspace.</p></div><Link className={styles.secondary} href="/guide">Open full guide page →</Link></div><GuideWorkspace articles={guideArticles} /></>}
        {tab === "team" && <><div className={styles.pageTitle}><div><p className={styles.kicker}>PEOPLE</p><h1>Your team</h1><p>Explore agency team management with sample members stored locally.</p></div><button className={styles.primary} onClick={() => setEditing({ kind: "team", id: "new" })}>＋ Add team member</button></div>{editing?.kind === "team" && <TeamForm key={editing.id} member={data.team.find((row) => row.id === editing.id)} save={saveTeamMember} cancel={() => setEditing(null)} />}{data.team.map((member) => <RecordRow key={member.id} title={member.name} detail={`${member.role} · ${member.phone} · ${member.status}`} value={member.email} edit={() => setEditing({ kind: "team", id: member.id })} remove={() => void removeRecord("team", member.id, member.name)} />)}</>}
        <footer className={styles.footer}>Demo workspace · Stored in your browser · <Link href="/">NammaBhoomi</Link></footer>
      </section>
    </div>
  </main>;
}

function RecordRow({ image, title, detail, value, edit, remove }: { image?: string; title: string; detail: string; value: string; edit: () => void; remove: () => void }) {
  return <article className={styles.listItem}>{image ? <div className={styles.thumb} style={{ backgroundImage: `url("${image}")` }} /> : <div className={styles.initial}>{title.slice(0, 1)}</div>}<div className={styles.listCopy}><b>{title}</b><span>{detail}</span></div><strong>{value}</strong><button className={styles.secondary} onClick={edit}>Edit</button><button className={styles.danger} onClick={remove}>Delete</button></article>;
}

function PropertyForm({ property, setUploadedImage, setBusy, save, busy, cancel }: { property?: DemoProperty; uploadedImage: string; setUploadedImage: (value: string) => void; setBusy: (value: boolean) => void; save: (form: FormData) => void; busy: boolean; cancel: () => void }) {
  return <form className={styles.form} action={save}><input type="hidden" name="id" value={property?.id || ""} /><input type="hidden" name="existingImage" value={property?.image || defaultPhoto} /><div className={styles.formGrid}><label className={styles.full}>Property title<input name="title" required defaultValue={property?.title || ""} /></label><label>Listing type<select name="intent" defaultValue={property?.intent || "Sale"}><option>Sale</option><option>Rent</option><option>Lease</option></select></label><label>Property type<input name="type" defaultValue={property?.type || "Apartment"} /></label><label>Price (INR)<input name="price" type="number" min="0" required defaultValue={property?.price || ""} /></label><label>Bedrooms<input name="beds" type="number" min="0" defaultValue={property?.beds || 0} /></label><label>Bathrooms<input name="baths" type="number" min="0" defaultValue={property?.baths || 0} /></label><label>Area (sqft)<input name="sqft" type="number" min="0" defaultValue={property?.sqft || 0} /></label><label>Locality<input name="locality" required defaultValue={property?.locality || ""} /></label><label>City<input name="city" defaultValue={property?.city || "Bengaluru"} /></label><label>Status<select name="status" defaultValue={property?.status || "Active"}><option>Active</option><option>Draft</option><option>Sold</option><option>Rented</option></select></label><label className={styles.full}>Description<textarea name="description" rows={3} defaultValue={property?.description || ""} /></label><label className={styles.full}>Photo upload<input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (event) => { const file = event.currentTarget.files?.[0]; setBusy(true); try { setUploadedImage(await compressedPhoto(file)); } catch (error) { alert(error instanceof Error ? error.message : "Image upload failed."); } finally { setBusy(false); } }} /><small>Compressed locally for browser storage; no upload request is made.</small></label></div><div className={styles.formActions}><button className={styles.primary} disabled={busy}>{property ? "Save property" : "Create property"}</button><button type="button" className={styles.secondary} onClick={cancel}>Cancel</button></div></form>;
}

function EnquiryForm({ enquiry, properties, save, cancel }: { enquiry?: DemoEnquiry; properties: DemoProperty[]; save: (form: FormData) => void; cancel: () => void }) {
  return <form className={styles.form} action={save}><input type="hidden" name="id" value={enquiry?.id || ""} /><div className={styles.formGrid}><label>Name<input name="name" required defaultValue={enquiry?.name || ""} /></label><label>Phone<input name="phone" defaultValue={enquiry?.phone || ""} /></label><label>Email<input name="email" type="email" defaultValue={enquiry?.email || ""} /></label><label>Property<select name="property" defaultValue={enquiry?.property || ""}><option value="">Select a property</option>{properties.map((property) => <option key={property.id}>{property.title}</option>)}</select></label><label>Status<select name="status" defaultValue={enquiry?.status || "New"}>{["New", "Contacted", "Visit scheduled", "Negotiating", "Closed", "Lost"].map((status) => <option key={status}>{status}</option>)}</select></label><label className={styles.full}>Requirements<textarea name="requirements" rows={3} defaultValue={enquiry?.requirements || ""} /></label></div><div className={styles.formActions}><button className={styles.primary}>{enquiry ? "Save enquiry" : "Create enquiry"}</button><button type="button" className={styles.secondary} onClick={cancel}>Cancel</button></div></form>;
}

function OrderForm({ order, properties, save, cancel }: { order?: DemoOrder; properties: DemoProperty[]; save: (form: FormData) => void; cancel: () => void }) {
  return <form className={styles.form} action={save}>
    <input type="hidden" name="id" value={order?.id || ""} />
    <div className={styles.formGrid}>
      <label>Customer<input name="customer" required defaultValue={order?.customer || ""} /></label>
      <label>Property<select name="property" defaultValue={order?.property || ""} required><option value="">Choose a property</option>{properties.map((property) => <option key={property.id}>{property.title}</option>)}</select></label>
      <label>Deal type<select name="dealType" defaultValue={order?.dealType || "Buy"}>{["Buy", "Sell", "Rent", "Lease"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Lead source<select name="source" defaultValue={order?.source || "Website"}>{["Website", "Walk-in", "Referral", "Agent", "Other"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Deal value (INR)<input name="value" type="number" min="0" required defaultValue={order?.value || ""} /></label>
      <label>Commission (%)<input name="commission" type="number" min="0" max="100" step="0.1" defaultValue={order?.commission ?? 2} /></label>
      <label>Status<select name="status" defaultValue={order?.status || "Open"}>{["Open", "Closed", "Cancelled"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Deal date<input name="date" type="date" defaultValue={order?.date || new Date().toISOString().slice(0, 10)} /></label>
    </div>
    <div className={styles.formActions}><button className={styles.primary}>{order ? "Save order" : "Create order"}</button><button type="button" className={styles.secondary} onClick={cancel}>Cancel</button></div>
  </form>;
}

function LoanForm({ loan, properties, save, cancel }: { loan?: DemoLoan; properties: DemoProperty[]; save: (form: FormData) => void; cancel: () => void }) {
  return <form className={styles.form} action={save}>
    <input type="hidden" name="id" value={loan?.id || ""} />
    <div className={styles.formGrid}>
      <label>Applicant name<input name="customer" required defaultValue={loan?.customer || ""} /></label>
      <label>Property<select name="property" defaultValue={loan?.property || ""}><option value="">Not linked</option>{properties.map((property) => <option key={property.id}>{property.title}</option>)}</select></label>
      <label>Loan type<input name="loanType" required defaultValue={loan?.loanType || "Home loan"} /></label>
      <label>Loan amount (INR)<input name="amount" type="number" min="0" required defaultValue={loan?.amount || ""} /></label>
      <label>Preferred bank<input name="bank" defaultValue={loan?.bank || ""} /></label>
      <label>Status<select name="status" defaultValue={loan?.status || "Draft"}>{["Draft", "Under review", "Sanctioned", "Rejected"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className={styles.full}>Notes<textarea name="notes" rows={3} defaultValue={loan?.notes || ""} /></label>
    </div>
    <div className={styles.formActions}><button className={styles.primary}>{loan ? "Save loan request" : "Create loan request"}</button><button type="button" className={styles.secondary} onClick={cancel}>Cancel</button></div>
  </form>;
}

function ServiceProviderForm({ provider, save, cancel }: { provider?: DemoServiceProvider; save: (form: FormData) => void; cancel: () => void }) {
  return <form className={styles.form} action={save}>
    <input type="hidden" name="id" value={provider?.id || ""} />
    <div className={styles.formGrid}>
      <label>Provider name<input name="name" required defaultValue={provider?.name || ""} /></label>
      <label>Service type<input name="category" required defaultValue={provider?.category || ""} placeholder="Electrician, plumber…" /></label>
      <label>Phone<input name="phone" defaultValue={provider?.phone || ""} /></label>
      <label>Email<input name="email" type="email" defaultValue={provider?.email || ""} /></label>
      <label>Service area<input name="serviceArea" defaultValue={provider?.serviceArea || ""} /></label>
      <label>Address<input name="address" defaultValue={provider?.address || ""} /></label>
      <label className={styles.full}>Notes<textarea name="notes" rows={3} defaultValue={provider?.notes || ""} /></label>
      <label><span>Availability</span><select name="isActive" defaultValue={provider?.isActive === false ? "off" : "on"}><option value="on">Available</option><option value="off">Inactive</option></select></label>
    </div>
    <div className={styles.formActions}><button className={styles.primary}>{provider ? "Save provider" : "Add provider"}</button><button type="button" className={styles.secondary} onClick={cancel}>Cancel</button></div>
  </form>;
}

function TeamForm({ member, save, cancel }: { member?: DemoTeamMember; save: (form: FormData) => void; cancel: () => void }) {
  return <form className={styles.form} action={save}><input type="hidden" name="id" value={member?.id || ""} /><div className={styles.formGrid}><label>Name<input name="name" required defaultValue={member?.name || ""} /></label><label>Email<input name="email" type="email" required defaultValue={member?.email || ""} /></label><label>Phone<input name="phone" defaultValue={member?.phone || ""} /></label><label>Role<select name="role" defaultValue={member?.role || "Property agent"}><option>Agency admin</option><option>Property agent</option><option>Sales agent</option></select></label><label>Status<select name="status" defaultValue={member?.status || "Active"}><option>Active</option><option>Away</option></select></label></div><div className={styles.formActions}><button className={styles.primary}>{member ? "Save team member" : "Add team member"}</button><button type="button" className={styles.secondary} onClick={cancel}>Cancel</button></div></form>;
}
