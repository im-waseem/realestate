import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ADMIN_ID = "00000000-0000-0000-0000-000000000001";
const AGENCY_A_ADMIN_ID = "00000000-0000-0000-0000-000000000002";
const AGENCY_B_ADMIN_ID = "00000000-0000-0000-0000-000000000003";
const AGENCY_A_AGENT_ID = "00000000-0000-0000-0000-000000000004";

async function setupAiDb() {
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

  const aiMigration = readSql("sql/migrations/20270106_ai_platform_foundation.sql");
  // Apply twice to verify idempotency
  await db.exec(aiMigration);
  await db.exec(aiMigration);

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

describe("AI platform foundation SQL migration & RLS isolation", () => {
  it("blocks encrypted_api_key column reads even for super_admin while exposing safe provider/model metadata", async () => {
    const db = await setupAiDb();

    const providerId = "11111111-1111-4111-8111-111111111111";
    const modelId = "22222222-2222-4222-8222-222222222222";

    await db.exec(`
      INSERT INTO public.ai_providers (id, provider_key, display_name, encrypted_api_key, is_enabled)
      VALUES ('${providerId}', 'openai', 'OpenAI', 'v1:iv:tag:secret_cipher', TRUE);

      INSERT INTO public.ai_models (id, provider_id, model_key, display_name, is_enabled, is_default)
      VALUES ('${modelId}', '${providerId}', 'gpt-4o-mini', 'GPT-4o Mini', TRUE, TRUE);
    `);

    await asUser(db, ADMIN_ID);
    await expect(db.query("SELECT encrypted_api_key FROM public.ai_providers")).rejects.toThrow(/permission denied/i);

    const safeProviders = await db.query<{ id: string; provider_key: string; is_enabled: boolean }>(
      "SELECT id, provider_key, is_enabled FROM public.ai_providers",
    );
    expect(safeProviders.rows).toHaveLength(1);
    expect(safeProviders.rows[0]?.provider_key).toBe("openai");

    await asUser(db, AGENCY_A_ADMIN_ID);
    const agencyModels = await db.query<{ id: string; model_key: string }>(
      "SELECT id, model_key FROM public.ai_models",
    );
    expect(agencyModels.rows).toHaveLength(1);

    // Agency users cannot mutate or insert global ai_models
    const blockedUpdate = await db.query<{ id: string }>(
      "UPDATE public.ai_models SET is_enabled = FALSE WHERE id = $1 RETURNING id",
      [modelId],
    );
    expect(blockedUpdate.rows).toHaveLength(0);
    await expect(
      db.query(
        "INSERT INTO public.ai_models (provider_id, model_key, display_name, is_enabled) VALUES ($1, 'tamper', 'Tamper', TRUE)",
        [providerId],
      ),
    ).rejects.toThrow(/row-level security/i);
  }, 90_000);

  it("isolates ai_agents, ai_conversations, and ai_messages across agencies and enforces role & trigger guards", async () => {
    const db = await setupAiDb();

    const agentA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
    const agentB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
    const convA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";

    await db.exec(`
      INSERT INTO public.ai_agents (id, agency_id, name, status, is_default_whatsapp)
      VALUES
        ('${agentA}', 'demo-agency-1', 'Agency A Advisor', 'active', TRUE),
        ('${agentB}', 'demo-agency-2', 'Agency B Advisor', 'active', TRUE);

      INSERT INTO public.ai_conversations (id, agency_id, agent_id, channel, title)
      VALUES ('${convA}', 'demo-agency-1', '${agentA}', 'studio', 'Buyer Test');

      INSERT INTO public.ai_messages (agency_id, conversation_id, agent_id, role, content)
      VALUES ('demo-agency-1', '${convA}', '${agentA}', 'user', 'Looking for 3BHK in Indiranagar');
    `);

    // Agency A admin can read and write only Agency A agents
    await asUser(db, AGENCY_A_ADMIN_ID);
    const aAgents = await db.query<{ id: string }>("SELECT id FROM public.ai_agents");
    expect(aAgents.rows.map((r) => r.id)).toEqual([agentA]);

    const aMsgs = await db.query<{ content: string }>("SELECT content FROM public.ai_messages");
    expect(aMsgs.rows).toHaveLength(1);

    // Agency A agent (non-admin) can read agents and conversations, but cannot create/modify agents
    await asUser(db, AGENCY_A_AGENT_ID);
    const agentRead = await db.query<{ id: string }>("SELECT id FROM public.ai_agents");
    expect(agentRead.rows.map((r) => r.id)).toEqual([agentA]);
    await expect(
      db.query(
        "INSERT INTO public.ai_agents (agency_id, name, status) VALUES ('demo-agency-1', 'Unauthorized', 'active')",
      ),
    ).rejects.toThrow();

    // Agency B admin cannot see Agency A agents, conversations, or messages
    await asUser(db, AGENCY_B_ADMIN_ID);
    const bAgents = await db.query<{ id: string }>("SELECT id FROM public.ai_agents");
    expect(bAgents.rows.map((r) => r.id)).toEqual([agentB]);
    const bConvs = await db.query<{ id: string }>("SELECT id FROM public.ai_conversations");
    expect(bConvs.rows).toHaveLength(0);
    const bMsgs = await db.query<{ id: string }>("SELECT id FROM public.ai_messages");
    expect(bMsgs.rows).toHaveLength(0);

    // Cross-tenant ownership trigger blocks mismatched agency_id even under service_role/postgres
    await db.exec("RESET ROLE;");
    await expect(
      db.query(
        `INSERT INTO public.ai_conversations (agency_id, agent_id, channel) VALUES ('demo-agency-2', '${agentA}', 'studio')`,
      ),
    ).rejects.toThrow(/does not belong to agency/i);

    await expect(
      db.query(
        `INSERT INTO public.ai_messages (agency_id, conversation_id, agent_id, role, content)
         VALUES ('demo-agency-1', '${convA}', '${agentB}', 'user', 'Mismatch')`,
      ),
    ).rejects.toThrow(/does not belong to agency/i);
  }, 90_000);

  it("enforces global ai_platform_enabled kill switch and per-agency ai_agents feature flag", async () => {
    const db = await setupAiDb();

    const enabledInitial = await db.query<{ ok: boolean }>(
      "SELECT public.realty_ai_enabled('demo-agency-1') AS ok",
    );
    expect(enabledInitial.rows[0]?.ok).toBe(true);

    // Disable global AI platform
    await db.exec(`
      UPDATE public.platform_settings
      SET value = '{"enabled": false}'::jsonb
      WHERE key = 'ai_platform_enabled';
    `);

    const enabledWhenGlobalOff = await db.query<{ ok: boolean }>(
      "SELECT public.realty_ai_enabled('demo-agency-1') AS ok",
    );
    expect(enabledWhenGlobalOff.rows[0]?.ok).toBe(false);

    // Re-enable global, disable agency-2 feature flag
    await db.exec(`
      UPDATE public.platform_settings
      SET value = '{"enabled": true}'::jsonb
      WHERE key = 'ai_platform_enabled';

      UPDATE public.agencies
      SET features = jsonb_set(features, '{ai_agents}', 'false'::jsonb, TRUE)
      WHERE id = 'demo-agency-2';
    `);

    const agency2Enabled = await db.query<{ ok: boolean }>(
      "SELECT public.realty_ai_enabled('demo-agency-2') AS ok",
    );
    expect(agency2Enabled.rows[0]?.ok).toBe(false);
  }, 90_000);
});
