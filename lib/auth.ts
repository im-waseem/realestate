import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifySupabaseSessionClaims } from "@/lib/supabase/jwks";
import type { User } from "@/lib/db";
import { hasAgencyFeature, normalizeAgencyFeatures, type AgencyFeature } from "@/lib/features";
import { DEMO_MODE } from "@/lib/demo/config";

type JoinedAgency = {
  name?: string;
  status?: string;
  is_active?: boolean;
  features?: unknown;
  public_catalog_slug?: string | null;
};

type JoinedProfileRow = {
  id: string;
  name: string;
  email: string;
  role: User["role"];
  agency_id: string | null;
  is_active: boolean;
  agency?: JoinedAgency | JoinedAgency[] | null;
};

export const currentUser = cache(async function currentUser(): Promise<User | undefined> {
  if (DEMO_MODE) return undefined;
  const supabase = await createSupabaseServerClient();
  const { userId, error: authError } = await verifySupabaseSessionClaims(
    supabase.auth,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
  if (authError && authError.name !== "AuthSessionMissingError") {
    throw new Error(`Unable to verify the Supabase session: ${authError.message}`);
  }
  if (!userId) return undefined;

  const { data: rawProfile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id,name,email,role,agency_id,is_active,agency:agencies!profiles_agency_id_fkey(name,status,is_active,features,public_catalog_slug)",
    )
    .eq("id", userId)
    .maybeSingle();
  if (profileError) {
    if (/column profiles\.is_active does not exist/i.test(profileError.message)) {
      throw new Error("The database is missing profiles.is_active. Apply sql/migrations/20261125_agency_feature_flags.sql to the Supabase project configured for this app.");
    }
    throw new Error(`Unable to load the account profile: ${profileError.message}`);
  }
  const profile = rawProfile as JoinedProfileRow | null;
  if (!profile || !profile.is_active || !["super_admin", "agency_admin", "agent"].includes(profile.role)) return undefined;

  let agencyName: string | undefined;
  let agencySlugValue: string | undefined;
  let agencyStatus: string | undefined;
  let agencyIsActive = true;
  let features = normalizeAgencyFeatures(undefined);

  if (profile.agency_id) {
    const joinedAgency = Array.isArray(profile.agency) ? profile.agency[0] : profile.agency;
    let agency: JoinedAgency | null = joinedAgency ?? null;

    // Fallback when unit-test mocks return a flat profile row without embedded agencies.
    if (profile.agency === undefined) {
      const { data: fetchedAgency, error: agencyError } = await supabase
        .from("agencies")
        .select("name,status,is_active,features,public_catalog_slug")
        .eq("id", profile.agency_id)
        .maybeSingle();
      if (agencyError) {
        if (/column agencies\.features does not exist/i.test(agencyError.message)) {
          throw new Error("The database is missing agencies.features. Apply sql/migrations/20261125_agency_feature_flags.sql to the Supabase project configured for this app.");
        }
        throw new Error(`Unable to load agency settings: ${agencyError.message}`);
      }
      agency = fetchedAgency as JoinedAgency | null;
    }

    agencyName = agency?.name;
    agencySlugValue = typeof agency?.public_catalog_slug === "string" ? agency.public_catalog_slug : undefined;
    agencyStatus = agency?.status;
    agencyIsActive = agency?.is_active !== false;
    features = normalizeAgencyFeatures(agency?.features);
  }

  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    role: profile.role,
    agency_id: profile.agency_id,
    agency_name: agencyName,
    agency_slug: agencySlugValue,
    agency_status: agencyStatus,
    agency_is_active: agencyIsActive,
    features,
  };
});

export async function requireAgencyFeature(feature: AgencyFeature) {
  const user = await requireUser();
  if (!hasAgencyFeature(user, feature)) notFound();
  return user;
}

export async function requireUser() {
  if (DEMO_MODE) redirect("/dashboard");
  const user = await currentUser();
  if (!user) redirect("/no-access");
  if (user.role !== "super_admin" && (user.agency_status !== "approved" || user.agency_is_active === false)) {
    redirect("/dashboard");
  }
  return user;
}

export async function requireAgencyUser(nextPath = "/properties") {
  if (DEMO_MODE) redirect("/dashboard");
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (user.role !== "super_admin" && (user.agency_status !== "approved" || user.agency_is_active === false)) {
    redirect("/dashboard");
  }
  if ((user.role !== "agency_admin" && user.role !== "agent") || !user.agency_id) {
    redirect("/dashboard");
  }
  return user;
}
