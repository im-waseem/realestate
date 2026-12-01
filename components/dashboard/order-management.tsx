"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { deletePropertyDeal, savePropertyDeal } from "@/app/actions";
import { useToast } from "@/components/dashboard/toaster";
import type { Property, PropertyDeal } from "@/lib/db";

type AgencyOption = { id: string; name: string };
type DealRow = PropertyDeal & { agency_name?: string };
type PropertyOption = Pick<Property, "id" | "agency_id" | "title" | "intent" | "status" | "price"> & { agency_name?: string };
type Period = "day" | "week" | "month";

const sources = [
  ["website", "Website"], ["walk_in", "Walk-in"], ["referral", "Referral"],
  ["social_media", "Social media"], ["agent", "Agent network"], ["other", "Other"],
] as const;
const sourceDetails: Record<string, string[]> = {
  website: ["Property website", "Google search", "Property portal", "Social media ad", "Other"],
  walk_in: ["Office walk-in", "Site visit", "Local enquiry", "Other"],
  referral: ["Customer referral", "Owner referral", "Partner referral", "Other"],
  social_media: ["Instagram", "Facebook", "WhatsApp", "YouTube", "Other"],
  agent: ["Internal agent", "External broker", "Channel partner", "Other"],
  other: ["Newspaper", "Hoarding", "Phone enquiry", "Other"],
};
const dealTypes = [["buy", "Buy"], ["sell", "Sell"], ["rent", "Rent"], ["lease", "Lease"]] as const;
const paymentMethods = [["cash", "Cash"], ["upi", "UPI"], ["cheque", "Cheque"], ["bank_transfer", "Bank transfer"], ["other", "Other"]] as const;
const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value || 0);
const dateInputValue = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

function OrderForm({
  order, properties, agencies, isAdmin, defaultAgencyId,
}: {
  order?: DealRow;
  properties: PropertyOption[];
  agencies: AgencyOption[];
  isAdmin: boolean;
  defaultAgencyId: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [agencyId, setAgencyId] = useState(order?.agency_id || defaultAgencyId);
  const [propertyId, setPropertyId] = useState(order?.property_id || "");
  const [source, setSource] = useState<PropertyDeal["source"]>(order?.source || "website");
  const detailOptions = sourceDetails[source] || sourceDetails.website;
  const [sourceDetail, setSourceDetail] = useState(order?.source_detail || detailOptions[0]);
  const [dealValue, setDealValue] = useState(String(order?.deal_value ?? 0));
  const [commissionPercent, setCommissionPercent] = useState(String(order?.commission_percent ?? (order?.deal_value ? Number(order.commission_amount) / Number(order.deal_value) * 100 : 0)));
  const calculatedCommission = Math.round((Number(dealValue || 0) * Number(commissionPercent || 0) / 100 + Number.EPSILON) * 100) / 100;
  const availableProperties = properties.filter((property) => property.agency_id === agencyId);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await savePropertyDeal(form);
      toast(result.message, result.ok ? "success" : "error");
      if (result.ok) router.refresh();
    });
  }
  return <form className="order-form" onSubmit={submit}>
    <input type="hidden" name="id" value={order?.id || ""} />
    {isAdmin ? <label>Agency<select name="agency_id" value={agencyId} onChange={(event) => { setAgencyId(event.target.value); setPropertyId(""); }} required><option value="">Select agency</option>{agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}</select></label>
      : <input type="hidden" name="agency_id" value={agencyId} />}
    <label>Property<select name="property_id" value={propertyId} onChange={(event) => { const selected = event.target.value; setPropertyId(selected); const property = availableProperties.find((item) => item.id === selected); if (property) setDealValue(String(property.price || 0)); }}><option value="">Manual deal (not linked to a listing)</option>{availableProperties.map((property) => <option key={property.id} value={property.id}>{property.title} · {property.status} · {money(Number(property.price))}</option>)}</select></label>
    <label>Property / deal name<input name="property_title" defaultValue={order?.property_title || ""} maxLength={180} required={!propertyId} placeholder="Required for a manual deal" /></label>
    <label>Customer name<input name="customer_name" defaultValue={order?.customer_name || ""} maxLength={120} /></label>
    <label>Deal type<select name="deal_type" defaultValue={order?.deal_type || "sell"}>{dealTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Source<select name="source" value={source} onChange={(event) => { const nextSource = event.target.value as PropertyDeal["source"]; setSource(nextSource); setSourceDetail((sourceDetails[nextSource] || sourceDetails.website)[0]); }}>{sources.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Source details<select name="source_detail" value={sourceDetail} onChange={(event) => setSourceDetail(event.target.value)}>{detailOptions.map((detail) => <option key={detail} value={detail}>{detail}</option>)}{sourceDetail && !detailOptions.includes(sourceDetail) && <option value={sourceDetail}>{sourceDetail}</option>}</select></label>
    <label>Deal date<input name="deal_date" type="date" defaultValue={order?.deal_date || dateInputValue()} required /></label>
    <label>Deal amount (INR)<input name="deal_value" type="number" min="0" max="1000000000000" step="0.01" value={dealValue} onChange={(event) => setDealValue(event.target.value)} required /></label>
    <label>Commission (%)<input name="commission_percent" type="number" min="0" max="100" step="0.01" value={commissionPercent} onChange={(event) => setCommissionPercent(event.target.value)} required /></label>
    <label>Commission amount (INR)<output className="order-calculated-amount">{money(calculatedCommission)}</output></label>
    <label>Commission received (INR)<input name="commission_paid" type="number" min="0" max="1000000000000" step="0.01" defaultValue={order?.commission_paid ?? 0} required /></label>
    <label>Payment method<select name="payment_method" defaultValue={order?.payment_method || "cash"}>{paymentMethods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Deal status<select name="status" defaultValue={order?.status || "closed"}><option value="open">In progress</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option></select></label>
    <div className="order-form-actions">{order && <button type="button" className="btn secondary small" onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}>Close</button>}<button className="btn small" disabled={pending}>{pending ? "Saving…" : order ? "Save deal" : "Record deal"}</button></div>
  </form>;
}

export function OrderManagement({ orders, properties, agencies, isAdmin, agencyId = "" }: {
  orders: DealRow[];
  properties: PropertyOption[];
  agencies: AgencyOption[];
  isAdmin: boolean;
  agencyId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [period, setPeriod] = useState<Period>("month");
  const [agencyFilter, setAgencyFilter] = useState("");
  const [pendingId, setPendingId] = useState("");
  const [pending, startTransition] = useTransition();
  const startDate = useMemo(() => {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (period === "week") start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    if (period === "month") start.setDate(1);
    return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  }, [period]);
  const scopedOrders = orders.filter((order) => !isAdmin || !agencyFilter || order.agency_id === agencyFilter);
  const periodOrders = scopedOrders.filter((order) => order.deal_date >= startDate && order.status !== "cancelled");
  const closedOrders = periodOrders.filter((order) => order.status === "closed");
  const commissionAmount = periodOrders.reduce((sum, order) => sum + Number(order.commission_amount), 0);
  const commissionEarned = closedOrders.reduce((sum, order) => sum + Number(order.commission_amount), 0);
  const commissionPaid = periodOrders.reduce((sum, order) => sum + Number(order.commission_paid), 0);
  const publishedCount = properties.filter((property) => property.status === "published" && (!isAdmin || !agencyFilter || property.agency_id === agencyFilter)).length;
  const sourceSummary = new Map<string, number>();
  for (const order of periodOrders) sourceSummary.set(order.source, (sourceSummary.get(order.source) || 0) + Number(order.commission_amount));
  const agencySummary = new Map<string, { name: string; deals: number; closed: number; amount: number; earned: number; paid: number }>();
  for (const agency of agencies) {
    if (agencyFilter && agency.id !== agencyFilter) continue;
    agencySummary.set(agency.id, { name: agency.name, deals: 0, closed: 0, amount: 0, earned: 0, paid: 0 });
  }
  for (const order of periodOrders) {
    const row = agencySummary.get(order.agency_id) || { name: order.agency_name || agencies.find((agency) => agency.id === order.agency_id)?.name || "Agency", deals: 0, closed: 0, amount: 0, earned: 0, paid: 0 };
    row.deals += 1;
    row.amount += Number(order.commission_amount);
    row.paid += Number(order.commission_paid);
    if (order.status === "closed") {
      row.closed += 1;
      row.earned += Number(order.commission_amount);
    }
    agencySummary.set(order.agency_id, row);
  }

  function remove(order: DealRow) {
    if (!window.confirm(`Delete the deal record for “${order.property_title}”? This removes its commission history.`)) return;
    const form = new FormData(); form.set("id", order.id);
    setPendingId(order.id);
    startTransition(async () => {
      const result = await deletePropertyDeal(form);
      toast(result.message, result.ok ? "success" : "error");
      setPendingId("");
      if (result.ok) router.refresh();
    });
  }

  return <div className="order-management">
    <div className="dashboard-section-heading">
      <div><p className="kicker">DEALS AND COMMISSION</p><h2>Order management</h2><p className="muted">Record completed deals and track commission amounts entered by your team. Published listing counts update automatically.</p></div>
      <div className="order-filters">
        <label>Reporting period<select value={period} onChange={(event) => setPeriod(event.target.value as Period)}><option value="day">Today</option><option value="week">This week</option><option value="month">This month</option></select></label>
        {isAdmin && <label>Agency<select value={agencyFilter} onChange={(event) => setAgencyFilter(event.target.value)}><option value="">All agencies</option>{agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}</select></label>}
      </div>
    </div>
    <div className="order-kpis">
      <article><small>Published listings</small><strong>{publishedCount}</strong><span>Live inventory for this selection</span></article>
      <article><small>Deals in period</small><strong>{periodOrders.length}</strong><span>{closedOrders.length} closed</span></article>
      <article><small>Commission amount</small><strong>{money(commissionAmount)}</strong><span>Includes deals in progress</span></article>
      <article><small>Commission earned</small><strong>{money(commissionEarned)}</strong><span>Closed deals only</span></article>
      <article><small>Commission received</small><strong>{money(commissionPaid)}</strong><span>{money(Math.max(0, commissionAmount - commissionPaid))} outstanding</span></article>
    </div>

    {isAdmin && <section className="panel order-agency-report"><div className="workspace-card-heading"><div><p className="kicker">AGENCY PERFORMANCE</p><h3>Commission by agency</h3></div><span className="muted">{new Set(periodOrders.filter((order) => Number(order.commission_paid) > 0).map((order) => order.agency_id)).size} of {agencySummary.size} agencies received commission in this period</span></div>
      {agencySummary.size ? <div className="table-wrap"><table><thead><tr><th>Agency</th><th>Deals</th><th>Closed deals</th><th>Commission amount</th><th>Commission earned</th><th>Commission received</th></tr></thead><tbody>{[...agencySummary.entries()].sort((a, b) => b[1].amount - a[1].amount || a[1].name.localeCompare(b[1].name)).map(([id, row]) => <tr key={id}><td><strong>{row.name}</strong></td><td>{row.deals}</td><td>{row.closed}</td><td>{money(row.amount)}</td><td>{money(row.earned)}</td><td>{money(row.paid)}</td></tr>)}</tbody></table></div> : <p className="empty">No agencies match this selection.</p>}
    </section>}

    <section className="panel order-source-report"><div className="workspace-card-heading"><div><p className="kicker">LEAD SOURCES</p><h3>Commission amount by source</h3></div></div>
      {sourceSummary.size ? <ul>{[...sourceSummary.entries()].sort((a, b) => b[1] - a[1]).map(([source, amount]) => <li key={source}><span>{sources.find(([value]) => value === source)?.[1] || source}</span><strong>{money(amount)}</strong></li>)}</ul> : <p className="empty">No commission amounts are recorded in this period.</p>}
    </section>

    <details className="panel order-add" open={orders.length === 0}><summary><strong>+ Record a deal</strong><small>For manually closed listings, select the property or enter its name.</small></summary>
      <OrderForm properties={properties} agencies={agencies} isAdmin={isAdmin} defaultAgencyId={agencyId} />
    </details>

    <section className="panel order-register"><div className="workspace-card-heading"><div><p className="kicker">FINAL DEAL REGISTER</p><h3>{isAdmin ? "All agency deals" : "Your agency deals"}</h3></div><span className="muted">{scopedOrders.length} {scopedOrders.length === 1 ? "record" : "records"}</span></div>
      {scopedOrders.length ? <div className="table-wrap"><table><thead><tr>{isAdmin && <th>Agency</th>}<th>Deal</th><th>Type / source</th><th>Date / status</th><th>Commission</th><th>Actions</th></tr></thead><tbody>{scopedOrders.map((order) => <tr key={order.id}>
        {isAdmin && <td>{order.agency_name || agencies.find((agency) => agency.id === order.agency_id)?.name || "Agency"}</td>}
        <td><strong>{order.property_title}</strong>{order.customer_name && <small>{order.customer_name}</small>}{order.source_detail && <small>{order.source_detail}</small>}</td>
        <td>{order.deal_type}<small>{sources.find(([value]) => value === order.source)?.[1] || order.source}</small></td>
        <td>{order.deal_date}<small><span className={`badge ${order.status}`}>{order.status}</span></small></td>
        <td>{money(order.commission_amount)}<small>{order.commission_percent}% · {money(order.commission_paid)} received via {paymentMethods.find(([value]) => value === order.payment_method)?.[1] || order.payment_method}</small></td>
        <td><div className="row-actions"><details><summary>Edit</summary><OrderForm order={order} properties={properties} agencies={agencies} isAdmin={isAdmin} defaultAgencyId={order.agency_id} /></details><button type="button" className="text-button" disabled={pending || pendingId === order.id} onClick={() => remove(order)}>{pendingId === order.id ? "Deleting…" : "Delete"}</button></div></td>
      </tr>)}</tbody></table></div> : <p className="empty">No deals yet. Add your first final listing to start tracking commissions.</p>}
    </section>
  </div>;
}
