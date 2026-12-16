import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const ADMIN_ID = "00000000-0000-0000-0000-000000000001";
const AGENCY_A_ADMIN_ID = "00000000-0000-0000-0000-000000000002";
const AGENCY_B_ADMIN_ID = "00000000-0000-0000-0000-000000000003";
const AGENCY_A_AGENT_ID = "00000000-0000-0000-0000-000000000004";

async function setupRoutinesDb() {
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
  await db.exec(readSql("sql/migrations/20270108_ai_memory_rag.sql"));
  await db.exec(readSql("sql/migrations/20270109_whatsapp_ai_integration.sql"));

  const migration = readSql("sql/migrations/20270110_ai_routines_approvals.sql");
  await db.exec(migration);
  await db.exec(migration);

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

describe("Phase 6 — Routines, Approvals & Job Queue RLS Isolation", () => {
  it("isolates routines and approval reviews across agencies and restricts approval review to agency_admin", async () => {
    const db = await setupRoutinesDb();

    const agentAId = "10000000-0000-4000-8000-000000000001";
    const agentBId = "20000000-0000-4000-8000-000000000002";
    const routineAId = "30000000-0000-4000-8000-000000000001";
    const approvalAId = "40000000-0000-4000-8000-000000000001";

    await db.exec(`
      INSERT INTO public.ai_agents (id, agency_id, name, status) VALUES
        ('${agentAId}', 'demo-agency-1', 'Agency A Concierge', 'active'),
        ('${agentBId}', 'demo-agency-2', 'Agency B Concierge', 'active');

      INSERT INTO public.ai_routines (id, agency_id, agent_id, routine_key, name, trigger_type, event_name)
      VALUES ('${routineAId}', 'demo-agency-1', '${agentAId}', 'new_enquiry_response', 'New Lead Reply', 'event', 'lead.created');

      INSERT INTO public.ai_approval_requests (id, agency_id, agent_id, skill_key, action_category, title, proposed_payload)
      VALUES ('${approvalAId}', 'demo-agency-1', '${agentAId}', 'site_visit_requests', 'booking_confirmation', 'Confirm Saturday Visit', '{"leadId":"lead-1"}');
    `);

    // Cross-tenant ownership trigger blocks linking Agency B routine run to Agency A routine
    await expect(
      db.exec(`
        INSERT INTO public.ai_routine_runs (agency_id, routine_id, trigger_source)
        VALUES ('demo-agency-2', '${routineAId}', 'manual');
      `),
    ).rejects.toThrow(/AI routine does not belong to agency demo-agency-2/);

    // Agency B admin cannot see Agency A routines or approvals
    await asUser(db, AGENCY_B_ADMIN_ID);
    const bRoutines = await db.query("SELECT id FROM public.ai_routines");
    expect(bRoutines.rows).toHaveLength(0);
    const bApprovals = await db.query("SELECT id FROM public.ai_approval_requests");
    expect(bApprovals.rows).toHaveLength(0);

    // Regular Agency A agent can read approval requests but cannot mutate status via RLS
    await asUser(db, AGENCY_A_AGENT_ID);
    const agentSeen = await db.query<{ id: string }>("SELECT id FROM public.ai_approval_requests");
    expect(agentSeen.rows).toHaveLength(1);
    await db.exec(`UPDATE public.ai_approval_requests SET status = 'approved' WHERE id = '${approvalAId}'`);
    await db.exec(`RESET ROLE;`);
    const stillPending = await db.query<{ status: string }>(
      `SELECT status FROM public.ai_approval_requests WHERE id = '${approvalAId}'`,
    );
    expect(stillPending.rows[0]?.status).toBe("pending");

    // Agency A admin CAN approve Agency A's approval request
    await asUser(db, AGENCY_A_ADMIN_ID);
    await db.exec(
      `UPDATE public.ai_approval_requests SET status = 'approved', reviewed_by = '${AGENCY_A_ADMIN_ID}' WHERE id = '${approvalAId}'`,
    );
    await db.exec(`RESET ROLE;`);
    const updated = await db.query<{ status: string }>(
      `SELECT status FROM public.ai_approval_requests WHERE id = '${approvalAId}'`,
    );
    expect(updated.rows[0]?.status).toBe("approved");
  }, 90_000);

  it("claims due ai_job_queue rows atomically and reclaims stale 5-minute locks via realty_claim_ai_jobs", async () => {
    const db = await setupRoutinesDb();

    const freshJobId = "50000000-0000-4000-8000-000000000001";
    const staleJobId = "50000000-0000-4000-8000-000000000002";

    await db.exec(`
      INSERT INTO public.ai_job_queue (id, agency_id, job_type, idempotency_key, status, attempts, max_attempts, locked_at, locked_by)
      VALUES
        ('${freshJobId}', 'demo-agency-1', 'run_routine', 'job:fresh', 'queued', 0, 5, NULL, ''),
        ('${staleJobId}', 'demo-agency-1', 'run_routine', 'job:stale', 'processing', 1, 5, CURRENT_TIMESTAMP - INTERVAL '10 minutes', 'crashed-worker');
    `);

    await db.exec("SET ROLE service_role;");
    const claimed = await db.query<{ id: string; attempts: number; locked_by: string }>(
      "SELECT id, attempts, locked_by FROM public.realty_claim_ai_jobs(10, 'worker-next')",
    );
    await db.exec("RESET ROLE;");

    expect(claimed.rows).toHaveLength(2);
    expect(claimed.rows.map((r) => r.id).sort()).toEqual([freshJobId, staleJobId].sort());
    expect(claimed.rows.every((r) => r.locked_by === "worker-next")).toBe(true);

    // Second immediate claim gets 0 rows because both are freshly locked
    await db.exec("SET ROLE service_role;");
    const secondClaim = await db.query("SELECT id FROM public.realty_claim_ai_jobs(10, 'worker-2')");
    await db.exec("RESET ROLE;");
    expect(secondClaim.rows).toHaveLength(0);
  }, 90_000);
});
