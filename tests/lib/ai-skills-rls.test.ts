import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ADMIN_ID = "00000000-0000-0000-0000-000000000001";
const AGENCY_A_ADMIN_ID = "00000000-0000-0000-0000-000000000002";
const AGENCY_B_ADMIN_ID = "00000000-0000-0000-0000-000000000003";
const AGENCY_A_AGENT_ID = "00000000-0000-0000-0000-000000000004";

async function setupSkillsDb() {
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

  const skillsMigration = readSql("sql/migrations/20270107_ai_skills_gateway_audit.sql");
  // Verify migration idempotency
  await db.exec(skillsMigration);
  await db.exec(skillsMigration);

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

describe("Phase 3 — AI Skills, Tool Executions & Audit RLS Isolation", () => {
  it("seeds all 10 initial real estate skills and restricts global skill mutations to super_admin", async () => {
    const db = await setupSkillsDb();

    const seeded = await db.query<{ skill_key: string; requires_approval: boolean }>(
      "SELECT skill_key, requires_approval FROM public.ai_skills ORDER BY skill_key",
    );
    expect(seeded.rows.map((r) => r.skill_key)).toEqual([
      "conversation_summarization",
      "customer_requirement_extraction",
      "enquiry_creation",
      "enquiry_updates",
      "follow_up_generation",
      "lead_priority_assessment",
      "lead_qualification",
      "property_matching",
      "property_search",
      "site_visit_requests",
    ]);
    expect(seeded.rows.find((r) => r.skill_key === "site_visit_requests")?.requires_approval).toBe(true);

    await asUser(db, AGENCY_A_ADMIN_ID);
    const agencySkills = await db.query<{ skill_key: string }>("SELECT skill_key FROM public.ai_skills");
    expect(agencySkills.rows).toHaveLength(10);

    await expect(
      db.query(
        "INSERT INTO public.ai_skills (skill_key, name, description) VALUES ('shell_exec', 'Shell', 'Bad skill')",
      ),
    ).rejects.toThrow(/row-level security/i);
  }, 90_000);

  it("isolates ai_agent_skills, ai_tool_executions, and ai_audit_events across agencies and enforces role & trigger guards", async () => {
    const db = await setupSkillsDb();
    const agentA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
    const agentB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
    const skillId = (
      await db.query<{ id: string }>("SELECT id FROM public.ai_skills WHERE skill_key = 'property_search'")
    ).rows[0]!.id;

    await db.exec(`
      INSERT INTO public.ai_agents (id, agency_id, name, status)
      VALUES
        ('${agentA}', 'demo-agency-1', 'Agency A Bot', 'active'),
        ('${agentB}', 'demo-agency-2', 'Agency B Bot', 'active');

      INSERT INTO public.ai_agent_skills (agency_id, agent_id, skill_id, is_enabled, granted_permissions)
      VALUES
        ('demo-agency-1', '${agentA}', '${skillId}', TRUE, ARRAY['properties:read']::text[]),
        ('demo-agency-2', '${agentB}', '${skillId}', TRUE, ARRAY['properties:read']::text[]);

      INSERT INTO public.ai_tool_executions (agency_id, agent_id, skill_key, idempotency_key, status)
      VALUES
        ('demo-agency-1', '${agentA}', 'property_search', 'idem-a-1', 'executed'),
        ('demo-agency-2', '${agentB}', 'property_search', 'idem-b-1', 'executed');

      INSERT INTO public.ai_audit_events (agency_id, agent_id, event_type, tool_name, decision)
      VALUES
        ('demo-agency-1', '${agentA}', 'tool.executed', 'property_search', 'allow'),
        ('demo-agency-2', '${agentB}', 'tool.executed', 'property_search', 'allow');
    `);

    // Agency A admin reads only Agency A grants, executions, and audit events
    await asUser(db, AGENCY_A_ADMIN_ID);
    expect((await db.query("SELECT id FROM public.ai_agent_skills")).rows).toHaveLength(1);
    expect((await db.query("SELECT id FROM public.ai_tool_executions")).rows).toHaveLength(1);
    expect((await db.query("SELECT id FROM public.ai_audit_events")).rows).toHaveLength(1);

    // Agency A agent can read grants/executions, but cannot grant skills or read admin audit log
    await asUser(db, AGENCY_A_AGENT_ID);
    expect((await db.query("SELECT id FROM public.ai_agent_skills")).rows).toHaveLength(1);
    expect((await db.query("SELECT id FROM public.ai_audit_events")).rows).toHaveLength(0);
    await expect(
      db.query(
        `INSERT INTO public.ai_agent_skills (agency_id, agent_id, skill_id, is_enabled)
         VALUES ('demo-agency-1', '${agentA}', '${skillId}', FALSE)`,
      ),
    ).rejects.toThrow();

    // Cross-tenant ownership trigger blocks mismatched agency_id even under service_role
    await db.exec("RESET ROLE;");
    await expect(
      db.query(
        `INSERT INTO public.ai_agent_skills (agency_id, agent_id, skill_id)
         VALUES ('demo-agency-2', '${agentA}', '${skillId}')`,
      ),
    ).rejects.toThrow(/does not belong to agency/i);
  }, 90_000);
});
