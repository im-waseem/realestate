import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ADMIN_ID = "00000000-0000-0000-0000-000000000001";
const AGENCY_A_ADMIN_ID = "00000000-0000-0000-0000-000000000002";
const AGENCY_B_ADMIN_ID = "00000000-0000-0000-0000-000000000003";
const AGENCY_A_AGENT_ID = "00000000-0000-0000-0000-000000000004";

async function setupMemoryDb() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE SCHEMA storage;
    CREATE TABLE auth.users(id uuid primary key, email text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
    CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid primary key, bucket_id text, name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  `);

  const readSql = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8").replace(/^\uFEFF/, "");

  await db.exec(readSql("sql/schema/postgres.sql"));
  await db.exec(readSql("sql/migrations/20261210_real_estate_guide_feature.sql"));
  await db.exec(readSql("sql/migrations/20270103_whatsapp_multi_tenant.sql"));
  await db.exec(readSql("sql/migrations/20270104_whatsapp_inbox_handoff.sql"));
  await db.exec(readSql("sql/migrations/20270105_whatsapp_hardening.sql"));
  await db.exec(readSql("sql/migrations/20270106_ai_platform_foundation.sql"));
  await db.exec(readSql("sql/migrations/20270107_ai_skills_gateway_audit.sql"));

  const memoryMigration = readSql("sql/migrations/20270108_ai_memory_rag.sql");
  // Verify idempotency
  await db.exec(memoryMigration);
  await db.exec(memoryMigration);

  await db.exec(`
    INSERT INTO auth.users (id, email) VALUES
      ('${ADMIN_ID}', 'demo.admin@example.com'),
      ('${AGENCY_A_ADMIN_ID}', 'agency1@example.com'),
      ('${AGENCY_B_ADMIN_ID}', 'agency2@example.com'),
      ('${AGENCY_A_AGENT_ID}', 'agent.a@agencya.test');
  `);

  await db.exec(readSql("sql/seeds/demo-data.postgres.sql"));

  await db.exec(`
    INSERT INTO public.profiles (id, name, email, role, agency_id, is_active)
    VALUES ('${AGENCY_A_AGENT_ID}', 'Agent A', 'agent.a@agencya.test', 'agent', 'demo-agency-1', TRUE);

    SET request.jwt.claim.sub = '${ADMIN_ID}';
    SET ROLE authenticated;
    UPDATE public.agencies SET status = 'approved', is_active = TRUE WHERE id IN ('demo-agency-1', 'demo-agency-2');
    UPDATE public.agencies
    SET features = jsonb_set(features, '{ai_agents}', 'true'::jsonb, TRUE)
    WHERE id IN ('demo-agency-1', 'demo-agency-2');
    RESET ROLE;
  `);

  return db;
}

async function asUser(db: PGlite, userId: string) {
  await db.exec(`RESET ROLE; SET request.jwt.claim.sub = '${userId}'; SET ROLE authenticated;`);
}

describe("Phase 4 — Persistent Memory & RAG RLS Isolation", () => {
  it("isolates ai_agency_memory and ai_customer_memory across agencies and enforces role & ownership triggers", async () => {
    const db = await setupMemoryDb();

    await db.exec(`
      INSERT INTO public.leads (id, agency_id, name, phone, source, intent, requirements)
      VALUES
        ('lead-a-1', 'demo-agency-1', 'Asha', '+919800000001', 'walk_in', 'buy', '3BHK'),
        ('lead-b-1', 'demo-agency-2', 'Babu', '+919800000002', 'walk_in', 'rent', '2BHK');

      INSERT INTO public.ai_agency_memory (agency_id, memory_type, title, content)
      VALUES
        ('demo-agency-1', 'faq', 'Agency A Visit Hours', 'Open 9am-7pm daily'),
        ('demo-agency-2', 'faq', 'Agency B Visit Hours', 'Open 10am-6pm weekdays');

      INSERT INTO public.ai_customer_memory (agency_id, customer_key, lead_id, memory_type, summary)
      VALUES
        ('demo-agency-1', 'lead:lead-a-1', 'lead-a-1', 'budget', 'Budget 1.5 Cr'),
        ('demo-agency-2', 'lead:lead-b-1', 'lead-b-1', 'budget', 'Budget 35k/mo');
    `);

    // Agency A admin reads only Agency A agency & customer memories
    await asUser(db, AGENCY_A_ADMIN_ID);
    const aKnowledge = await db.query<{ title: string }>("SELECT title FROM public.ai_agency_memory");
    expect(aKnowledge.rows.map((r) => r.title)).toEqual(["Agency A Visit Hours"]);
    const aCustomer = await db.query<{ customer_key: string }>("SELECT customer_key FROM public.ai_customer_memory");
    expect(aCustomer.rows.map((r) => r.customer_key)).toEqual(["lead:lead-a-1"]);

    // Agency A agent can read agency knowledge & update customer memory, but cannot mutate agency knowledge
    await asUser(db, AGENCY_A_AGENT_ID);
    expect((await db.query("SELECT id FROM public.ai_agency_memory")).rows).toHaveLength(1);
    await expect(
      db.query(
        "INSERT INTO public.ai_agency_memory (agency_id, memory_type, title, content) VALUES ('demo-agency-1', 'faq', 'Unauthorized', 'Nope')",
      ),
    ).rejects.toThrow(/row-level security/i);

    // Agency B admin cannot see Agency A memories
    await asUser(db, AGENCY_B_ADMIN_ID);
    const bKnowledge = await db.query<{ title: string }>("SELECT title FROM public.ai_agency_memory");
    expect(bKnowledge.rows.map((r) => r.title)).toEqual(["Agency B Visit Hours"]);
    const bCustomer = await db.query<{ customer_key: string }>("SELECT customer_key FROM public.ai_customer_memory");
    expect(bCustomer.rows.map((r) => r.customer_key)).toEqual(["lead:lead-b-1"]);

    // Cross-tenant trigger blocks mismatched lead_id under service_role
    await db.exec("RESET ROLE;");
    await expect(
      db.query(
        "INSERT INTO public.ai_customer_memory (agency_id, customer_key, lead_id, memory_type, summary) VALUES ('demo-agency-1', 'lead:lead-b-1', 'lead-b-1', 'budget', 'Leak')",
      ),
    ).rejects.toThrow(/does not belong to agency/i);
  }, 90_000);
});
