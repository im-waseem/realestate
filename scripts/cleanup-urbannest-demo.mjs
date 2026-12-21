import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const supplied = { ...process.env };
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
Object.assign(process.env, supplied);

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

function check(error, context) {
  if (error) throw new Error(`${context}: ${error.message}`);
}

export const DEMO_AGENCY_ID = "urbannest-realty-demo";

const supabaseUrl = required("NEXT_PUBLIC_SUPABASE_URL");
const serviceRoleKey = required("SUPABASE_SERVICE_ROLE_KEY");
const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export async function cleanupUrbanNestDemo() {
  console.log(`Cleaning up isolated demo tenant: ${DEMO_AGENCY_ID}...`);

  const tablesInOrder = [
    "ai_usage_events",
    "ai_credit_ledger",
    "ai_agency_entitlements",
    "ai_audit_events",
    "ai_tool_executions",
    "ai_job_queue",
    "ai_approval_requests",
    "ai_routine_runs",
    "ai_routines",
    "ai_customer_memory",
    "ai_agency_memory",
    "ai_messages",
    "ai_conversations",
    "ai_agent_skills",
    "ai_agents",
    "whatsapp_campaign_recipients",
    "whatsapp_campaigns",
    "whatsapp_messages",
    "whatsapp_webhook_events",
    "whatsapp_contact_consents",
    "whatsapp_contacts",
    "whatsapp_templates",
    "whatsapp_automation_rules",
    "whatsapp_connections",
    "property_deals",
    "service_providers",
    "leads",
    "properties",
    "activity",
  ];

  for (const table of tablesInOrder) {
    const { error } = await adminClient.from(table).delete().eq("agency_id", DEMO_AGENCY_ID);
    if (error && !/does not exist/i.test(error.message)) {
      throw new Error(`Failed deleting from ${table}: ${error.message}`);
    }
  }

  const { data: profiles, error: profileReadError } = await adminClient
    .from("profiles")
    .select("id,email")
    .eq("agency_id", DEMO_AGENCY_ID);
  check(profileReadError, "Read demo profiles");

  const { error: profileDeleteError } = await adminClient
    .from("profiles")
    .delete()
    .eq("agency_id", DEMO_AGENCY_ID);
  check(profileDeleteError, "Delete demo profiles");

  for (const profile of profiles || []) {
    const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(profile.id);
    if (authDeleteError && !/not found/i.test(authDeleteError.message)) {
      throw new Error(`Failed deleting auth user ${profile.email}: ${authDeleteError.message}`);
    }
  }

  const { error: agencyDeleteError } = await adminClient
    .from("agencies")
    .delete()
    .eq("id", DEMO_AGENCY_ID);
  check(agencyDeleteError, "Delete demo agency");

  console.log("UrbanNest Realty demo tenant cleaned up completely.");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  cleanupUrbanNestDemo().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
