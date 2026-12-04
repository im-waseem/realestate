import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { DemoEnquiry, DemoProperty, DemoTeamMember } from "@/lib/demo/types";
import type { RealtyRepository } from "./contracts";

type DbClient = SupabaseClient<Database>;

function mapProperty(row: Record<string, unknown>): DemoProperty {
  let image = "/images/interior.jpg";
  try { image = JSON.parse(String(row.images || "[]"))[0] || image; } catch { /* Keep the local fallback photo. */ }
  return {
    id: String(row.id), title: String(row.title || ""), intent: String(row.intent || "sale") as DemoProperty["intent"],
    type: String(row.type || "Apartment"), price: Number(row.price || 0), beds: Number(row.beds || 0), baths: Number(row.baths || 0),
    sqft: Number(row.area || 0), locality: String(row.locality || ""), city: String(row.city || ""),
    status: String(row.status || "Draft") as DemoProperty["status"], description: String(row.description || ""), image,
  };
}

function dbProperty(value: Partial<DemoProperty>, agencyId: string) {
  return {
    ...(value.title !== undefined && { title: value.title }),
    ...(value.intent !== undefined && { intent: value.intent.toLowerCase() }),
    ...(value.type !== undefined && { type: value.type }),
    ...(value.price !== undefined && { price: value.price }),
    ...(value.beds !== undefined && { beds: value.beds }),
    ...(value.baths !== undefined && { baths: value.baths }),
    ...(value.sqft !== undefined && { area: value.sqft }),
    ...(value.locality !== undefined && { locality: value.locality }),
    ...(value.city !== undefined && { city: value.city }),
    ...(value.status !== undefined && { status: value.status.toLowerCase() }),
    ...(value.description !== undefined && { description: value.description }),
    ...(value.image !== undefined && { images: JSON.stringify([value.image]) }),
    agency_id: agencyId,
  };
}

export function createSqlAdapter(client: DbClient, agencyId: string): RealtyRepository {
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    throw new Error("The SQL repository is disabled while NEXT_PUBLIC_DEMO_MODE=true.");
  }

  const properties: RealtyRepository["properties"] = {
    async list() {
      const { data, error } = await client.from("properties").select("*").eq("agency_id", agencyId).order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map((row) => mapProperty(row as unknown as Record<string, unknown>));
    },
    async create(value) {
      const row = dbProperty(value as Partial<DemoProperty>, agencyId);
      const { data, error } = await client.from("properties").insert({
        ...row,
        title: String(row.title || "Demo property"), intent: String(row.intent || "sale"), type: String(row.type || "Apartment"),
        price: Number(row.price || 1), beds: Number(row.beds || 0), baths: Number(row.baths || 0), area: Number(row.area || 1),
        locality: String(row.locality || "Bengaluru"), city: String(row.city || "Bengaluru"), address: String(row.locality || "Bengaluru"),
        lat: 12.9716, lng: 77.5946, description: String(row.description || ""), amenities: "", owner_name: "", owner_phone: "", owner_email: "",
        images: String(row.images || "[]"), status: String(row.status || "draft"),
      }).select("*").single();
      if (error) throw error;
      return mapProperty(data as unknown as Record<string, unknown>);
    },
    async update(id, value) {
      const { data, error } = await client.from("properties").update(dbProperty(value, agencyId)).eq("id", id).eq("agency_id", agencyId).select("*").maybeSingle();
      if (error) throw error;
      return data ? mapProperty(data as unknown as Record<string, unknown>) : undefined;
    },
    async delete(id) {
      const { error } = await client.from("properties").delete().eq("id", id).eq("agency_id", agencyId);
      if (error) throw error;
    },
  };

  return {
    async loadWorkspace() {
      const [propertyRows, agency, team, enquiries] = await Promise.all([
        properties.list(), this.agencyProfile.get(), this.teamMembers.list(), this.enquiries.list(),
      ]);
      return { version: 1, expiresAt: Number.MAX_SAFE_INTEGER, agency, properties: propertyRows, team, enquiries, orders: [], loans: [], serviceProviders: [] };
    },
    async saveWorkspace() { throw new Error("Saving a full workspace snapshot is supported only in demo mode."); },
    properties,
    agencyProfile: {
      async get() {
        const { data, error } = await client.from("agencies").select("id,name,contact_name,contact_email,phone,whatsapp,website,address,city,description").eq("id", agencyId).maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("Agency profile not found.");
        return { id: data.id, name: data.name, contact: data.contact_name || "", email: data.contact_email || "", phone: data.phone || "", whatsapp: data.whatsapp || "", website: data.website || "", address: data.address || "", city: data.city || "", about: data.description || "" };
      },
      async update(value) {
        const patch = { ...(value.name !== undefined && { name: value.name }), ...(value.contact !== undefined && { contact_name: value.contact }), ...(value.email !== undefined && { contact_email: value.email }), ...(value.phone !== undefined && { phone: value.phone }), ...(value.whatsapp !== undefined && { whatsapp: value.whatsapp }), ...(value.website !== undefined && { website: value.website }), ...(value.address !== undefined && { address: value.address }), ...(value.city !== undefined && { city: value.city }), ...(value.about !== undefined && { description: value.about }) };
        const { error } = await client.from("agencies").update(patch).eq("id", agencyId);
        if (error) throw error;
        return { ...(await this.get()), ...value };
      },
    },
    teamMembers: {
      async list() {
        const { data, error } = await client.from("profiles").select("id,name,email,role,is_active").eq("agency_id", agencyId).order("name");
        if (error) throw error;
        return (data || []).map((row) => ({ id: row.id, name: row.name, email: row.email, phone: "", role: row.role === "agency_admin" ? "Agency admin" : "Property agent", status: row.is_active ? "Active" : "Away" })) as DemoTeamMember[];
      },
      async create() { throw new Error("Team accounts must be created through the agency invitation workflow."); },
      async update(id, value) {
        const patch = { ...(value.name !== undefined && { name: value.name }), ...(value.email !== undefined && { email: value.email }), ...(value.status !== undefined && { is_active: value.status === "Active" }) };
        const { data, error } = await client.from("profiles").update(patch).eq("id", id).eq("agency_id", agencyId).select("id,name,email,role,is_active").maybeSingle();
        if (error) throw error;
        return data ? { id: data.id, name: data.name, email: data.email, phone: "", role: data.role === "agency_admin" ? "Agency admin" : "Property agent", status: data.is_active ? "Active" : "Away" } as DemoTeamMember : undefined;
      },
      async delete(id) {
        const { error } = await client.from("profiles").delete().eq("id", id).eq("agency_id", agencyId);
        if (error) throw error;
      },
    },
    enquiries: {
      async list() {
        const { data, error } = await client.from("leads").select("id,name,phone,email,requirements,status,property_id").eq("agency_id", agencyId).order("created_at", { ascending: false });
        if (error) throw error;
        return (data || []).map((row) => ({ id: row.id, name: row.name, phone: row.phone, email: row.email || "", property: row.property_id || "", requirements: row.requirements, status: row.status as DemoEnquiry["status"] }));
      },
      async create(value) {
        const { data, error } = await client.from("leads").insert({ agency_id: agencyId, name: value.name, phone: value.phone, email: value.email, requirements: value.requirements, status: value.status.toLowerCase(), source: "other", intent: "buy", client_address: "", notes: "", property_id: null }).select("id,name,phone,email,requirements,status,property_id").single();
        if (error) throw error;
        return { id: data.id, name: data.name, phone: data.phone, email: data.email || "", property: data.property_id || "", requirements: data.requirements, status: data.status as DemoEnquiry["status"] };
      },
      async update(id, value) {
        const patch = { ...(value.name !== undefined && { name: value.name }), ...(value.phone !== undefined && { phone: value.phone }), ...(value.email !== undefined && { email: value.email }), ...(value.requirements !== undefined && { requirements: value.requirements }), ...(value.status !== undefined && { status: value.status.toLowerCase() }) };
        const { data, error } = await client.from("leads").update(patch).eq("id", id).eq("agency_id", agencyId).select("id,name,phone,email,requirements,status,property_id").maybeSingle();
        if (error) throw error;
        return data ? { id: data.id, name: data.name, phone: data.phone, email: data.email || "", property: data.property_id || "", requirements: data.requirements, status: data.status as DemoEnquiry["status"] } : undefined;
      },
      async delete(id) {
        const { error } = await client.from("leads").delete().eq("id", id).eq("agency_id", agencyId);
        if (error) throw error;
      },
    },
  };
}
