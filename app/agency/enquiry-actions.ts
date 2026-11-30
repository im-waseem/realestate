"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function submitAgencyPropertyEnquiry(form: FormData) {
  const propertyId = String(form.get("property_id") || "").trim();
  const agencySlug = String(form.get("agency_slug") || "").trim();
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(propertyId) || !/^[a-z0-9-]{1,100}$/.test(agencySlug)) throw new Error("This property enquiry link is invalid.");
  const returnTo = `/${encodeURIComponent(agencySlug)}/property/${encodeURIComponent(propertyId)}`;
  if (String(form.get("website") || "").trim()) redirect(`${returnTo}?sent=1#enquiry`);
  const name = String(form.get("name") || "").trim();
  const phone = String(form.get("phone") || "").trim();
  const email = String(form.get("email") || "").trim();
  const message = String(form.get("message") || "").trim();
  const admin = createSupabaseAdminClient();
  const { error } = await admin.rpc("realty_submit_public_enquiry", {
    target_id: propertyId,
    customer_name: name,
    customer_phone: phone,
    customer_email: email,
    customer_message: message,
  });
  if (error) {
    const publicMessage = /Too many enquiries|no longer available|check your contact/i.test(error.message)
      ? error.message
      : "Unable to send your enquiry. Please check your details and try again.";
    redirect(`${returnTo}?message=${encodeURIComponent(publicMessage)}#enquiry`);
  }
  revalidatePath("/dashboard");
  redirect(`${returnTo}?sent=1#enquiry`);
}
