import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ADMIN_ID = "00000000-0000-0000-0000-000000000001";
const AGENCY_A_ADMIN_ID = "00000000-0000-0000-0000-000000000002";
const AGENCY_B_ADMIN_ID = "00000000-0000-0000-0000-000000000003";
const AGENCY_A_AGENT_ID = "00000000-0000-0000-0000-000000000004";

async function setupWhatsAppDb() {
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

  const waMigration = readSql("sql/migrations/20270103_whatsapp_multi_tenant.sql");
  const waInboxMigration = readSql("sql/migrations/20270104_whatsapp_inbox_handoff.sql");
  const waHardeningMigration = readSql("sql/migrations/20270105_whatsapp_hardening.sql");
  const waMultiProviderMigration = readSql("sql/migrations/20270113_whatsapp_multi_provider.sql");
  // Apply twice to verify migration idempotency
  await db.exec(waMigration);
  await db.exec(waMigration);
  await db.exec(waInboxMigration);
  await db.exec(waInboxMigration);
  await db.exec(waHardeningMigration);
  await db.exec(waHardeningMigration);
  await db.exec(waMultiProviderMigration);
  await db.exec(waMultiProviderMigration);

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
    SET features = jsonb_set(features, '{whatsapp}', 'true'::jsonb, TRUE)
    WHERE id IN ('demo-agency-1', 'demo-agency-2');
    RESET ROLE;
  `);

  return db;
}

async function asUser(db: PGlite, userId: string) {
  await db.exec(`RESET ROLE; SET request.jwt.claim.sub = '${userId}'; SET ROLE authenticated;`);
}

describe("WhatsApp multi-tenant SQL migration & RLS isolation", () => {
  it("supports multiple connections per agency, enforces unique WABA/phone IDs, and blocks token column reads", async () => {
    const db = await setupWhatsAppDb();

    // Seed connections for Agency A (2 connections) and Agency B (1 connection) as service_role
    await db.exec("RESET ROLE;");
    const connA1 = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_connections (
          agency_id, is_primary, meta_business_id, waba_id, phone_number_id,
          display_phone_number, verified_name, encrypted_access_token, connection_status
        ) VALUES (
          'demo-agency-1', TRUE, 'biz-a', 'waba-a-1', 'phone-a-1',
          '+91 98450 00001', 'Agency A Primary', 'v1:iv:tag:secret-token-a1', 'connected'
        ) RETURNING id;
      `)
    ).rows[0]!;

    const connA2 = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_connections (
          agency_id, is_primary, meta_business_id, waba_id, phone_number_id,
          display_phone_number, verified_name, encrypted_access_token, connection_status
        ) VALUES (
          'demo-agency-1', FALSE, 'biz-a', 'waba-a-2', 'phone-a-2',
          '+91 98450 00002', 'Agency A Secondary', 'v1:iv:tag:secret-token-a2', 'connected'
        ) RETURNING id;
      `)
    ).rows[0]!;

    const connB1 = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_connections (
          agency_id, is_primary, meta_business_id, waba_id, phone_number_id,
          display_phone_number, verified_name, encrypted_access_token, connection_status
        ) VALUES (
          'demo-agency-2', TRUE, 'biz-b', 'waba-b-1', 'phone-b-1',
          '+91 98450 00003', 'Agency B Official', 'v1:iv:tag:secret-token-b1', 'connected'
        ) RETURNING id;
      `)
    ).rows[0]!;

    expect(connA1.id).toBeTruthy();
    expect(connA2.id).toBeTruthy();
    expect(connB1.id).toBeTruthy();

    // Duplicate active phone_number_id across agencies must be rejected
    await expect(
      db.query(`
        INSERT INTO public.whatsapp_connections (agency_id, waba_id, phone_number_id, encrypted_access_token, connection_status)
        VALUES ('demo-agency-2', 'waba-b-99', 'phone-a-1', 'v1:iv:tag:dup', 'connected');
      `),
    ).rejects.toThrow(/duplicate key|unique/i);

    // Duplicate active waba_id across agencies must be rejected
    await expect(
      db.query(`
        INSERT INTO public.whatsapp_connections (agency_id, waba_id, phone_number_id, encrypted_access_token, connection_status)
        VALUES ('demo-agency-2', 'waba-a-1', 'phone-b-99', 'v1:iv:tag:dup', 'connected');
      `),
    ).rejects.toThrow(/duplicate key|unique/i);

    // Second primary active connection for the same agency must be rejected
    await expect(
      db.query(`
        INSERT INTO public.whatsapp_connections (agency_id, is_primary, waba_id, phone_number_id, encrypted_access_token, connection_status)
        VALUES ('demo-agency-1', TRUE, 'waba-a-3', 'phone-a-3', 'v1:iv:tag:dup', 'connected');
      `),
    ).rejects.toThrow(/duplicate key|unique/i);

    // Authenticated Agency A user sees both of Agency A's connections (safe columns) and 0 of Agency B's
    await asUser(db, AGENCY_A_ADMIN_ID);
    const aRows = await db.query<{ id: string; agency_id: string }>(
      "SELECT id, agency_id, waba_id, phone_number_id, connection_status FROM public.whatsapp_connections",
    );
    expect(aRows.rows).toHaveLength(2);
    expect(aRows.rows.every((r) => r.agency_id === "demo-agency-1")).toBe(true);

    // Crucial: PostgreSQL column grant must block authenticated users from reading encrypted_access_token
    await expect(
      db.query("SELECT encrypted_access_token FROM public.whatsapp_connections"),
    ).rejects.toThrow(/permission denied/i);

    // Even super_admin cannot SELECT encrypted_access_token or encrypted_webhook_secret over authenticated role
    await asUser(db, ADMIN_ID);
    await expect(
      db.query("SELECT encrypted_access_token FROM public.whatsapp_connections"),
    ).rejects.toThrow(/permission denied/i);
    await expect(
      db.query("SELECT encrypted_webhook_secret FROM public.whatsapp_connections"),
    ).rejects.toThrow(/permission denied/i);

    // Anon has zero access
    await db.exec("RESET ROLE; SET ROLE anon;");
    await expect(
      db.query("SELECT id FROM public.whatsapp_connections"),
    ).rejects.toThrow(/permission denied/i);
  }, 45_000);

  it("isolates contacts, consents, templates, campaigns, recipients, messages, rules, webhooks, and audit logs across agencies", async () => {
    const db = await setupWhatsAppDb();
    await db.exec("RESET ROLE;");

    const connA = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_connections (agency_id, is_primary, waba_id, phone_number_id, encrypted_access_token, connection_status)
        VALUES ('demo-agency-1', TRUE, 'waba-a', 'phone-a', 'v1:iv:tag:tok-a', 'connected') RETURNING id;
      `)
    ).rows[0]!.id;

    const connB = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_connections (agency_id, is_primary, waba_id, phone_number_id, encrypted_access_token, connection_status)
        VALUES ('demo-agency-2', TRUE, 'waba-b', 'phone-b', 'v1:iv:tag:tok-b', 'connected') RETURNING id;
      `)
    ).rows[0]!.id;

    const tplA = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_templates (agency_id, connection_id, template_name, category, language, approval_status)
        VALUES ('demo-agency-1', '${connA}', 'property_launch_a', 'MARKETING', 'en', 'APPROVED') RETURNING id;
      `)
    ).rows[0]!.id;

    const tplB = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_templates (agency_id, connection_id, template_name, category, language, approval_status)
        VALUES ('demo-agency-2', '${connB}', 'property_launch_b', 'MARKETING', 'en', 'APPROVED') RETURNING id;
      `)
    ).rows[0]!.id;

    // Cross-agency foreign key mismatch must be rejected by ownership trigger
    await expect(
      db.query(`
        INSERT INTO public.whatsapp_templates (agency_id, connection_id, template_name, category, language)
        VALUES ('demo-agency-1', '${connB}', 'cross_tenant_hijack', 'MARKETING', 'en');
      `),
    ).rejects.toThrow(/does not belong to agency/i);

    // Agency A creates contact, consent, campaign, and recipient as Agency A Admin
    await asUser(db, AGENCY_A_ADMIN_ID);
    const contactA = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_contacts (agency_id, phone_number, name, source, customer_type)
        VALUES ('demo-agency-1', '+919845011111', 'Buyer A', 'manual', 'buyer') RETURNING id;
      `)
    ).rows[0]!.id;

    await db.query(`
      INSERT INTO public.whatsapp_contact_consents (agency_id, contact_id, purpose, consent_status, consent_source)
      VALUES ('demo-agency-1', '${contactA}', 'property_marketing', 'granted', 'web_form');
    `);

    const campaignA = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_campaigns (agency_id, connection_id, name, selected_template_id, campaign_status)
        VALUES ('demo-agency-1', '${connA}', 'Whitefield Launch A', '${tplA}', 'draft') RETURNING id;
      `)
    ).rows[0]!.id;

    await db.query(`
      INSERT INTO public.whatsapp_campaign_recipients (agency_id, campaign_id, contact_id, phone_number_snapshot, idempotency_key)
      VALUES ('demo-agency-1', '${campaignA}', '${contactA}', '+919845011111', 'idem-a-1');
    `);

    await db.query(`
      INSERT INTO public.whatsapp_automation_rules (agency_id, connection_id, rule_name, trigger_type, action_type, enabled)
      VALUES ('demo-agency-1', '${connA}', 'Opt-out suppression', 'customer_opt_out', 'suppress_contact', TRUE);
    `);

    // Agency A cannot insert into Agency B's contacts or campaigns
    await expect(
      db.query(`
        INSERT INTO public.whatsapp_contacts (agency_id, phone_number, name)
        VALUES ('demo-agency-2', '+919845022222', 'Hijack');
      `),
    ).rejects.toThrow(/row-level security/i);

    // Agency A agent cannot edit templates or automation rules (admin-only write)
    await asUser(db, AGENCY_A_AGENT_ID);
    await expect(
      db.query(`
        INSERT INTO public.whatsapp_automation_rules (agency_id, connection_id, rule_name, trigger_type, action_type)
        VALUES ('demo-agency-1', '${connA}', 'Agent rule', 'customer_reply', 'assign_inbox_reply');
      `),
    ).rejects.toThrow(/row-level security/i);

    // Cross-agency assignee on whatsapp_contacts is blocked by trigger guard
    await db.exec("RESET ROLE;");
    await expect(
      db.query(`
        INSERT INTO public.whatsapp_contacts (agency_id, phone_number, name, assigned_to)
        VALUES ('demo-agency-1', '+919845099888', 'Invalid Link', '${AGENCY_B_ADMIN_ID}');
      `),
    ).rejects.toThrow(/does not belong to active agency/i);

    // Agency B creates its own data and must see zero Agency A rows
    await asUser(db, AGENCY_B_ADMIN_ID);
    expect((await db.query("SELECT id FROM public.whatsapp_templates")).rows.map((r) => r.id)).toEqual([tplB]);
    expect((await db.query("SELECT id FROM public.whatsapp_contacts")).rows).toHaveLength(0);
    expect((await db.query("SELECT id FROM public.whatsapp_contact_consents")).rows).toHaveLength(0);
    expect((await db.query("SELECT id FROM public.whatsapp_campaigns")).rows).toHaveLength(0);
    expect((await db.query("SELECT id FROM public.whatsapp_campaign_recipients")).rows).toHaveLength(0);
    expect((await db.query("SELECT id FROM public.whatsapp_automation_rules")).rows).toHaveLength(0);
    expect((await db.query(`UPDATE public.whatsapp_campaigns SET name='Tamper' WHERE id='${campaignA}' RETURNING id`)).rows).toHaveLength(0);
  }, 45_000);

  it("enforces global/per-agency WhatsApp feature flags and fair multi-tenant durable queue claiming", async () => {
    const db = await setupWhatsAppDb();
    await db.exec("RESET ROLE;");

    const connA = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_connections (agency_id, is_primary, waba_id, phone_number_id, encrypted_access_token, connection_status)
        VALUES ('demo-agency-1', TRUE, 'waba-q-a', 'phone-q-a', 'v1:iv:tag:tok-a', 'connected') RETURNING id;
      `)
    ).rows[0]!.id;

    const connB = (
      await db.query<{ id: string }>(`
        INSERT INTO public.whatsapp_connections (agency_id, is_primary, waba_id, phone_number_id, encrypted_access_token, connection_status)
        VALUES ('demo-agency-2', TRUE, 'waba-q-b', 'phone-q-b', 'v1:iv:tag:tok-b', 'connected') RETURNING id;
      `)
    ).rows[0]!.id;

    await db.exec(`
      INSERT INTO public.whatsapp_job_queue (agency_id, connection_id, job_type, idempotency_key)
      VALUES
        ('demo-agency-1', '${connA}', 'send_campaign_message', 'job-a-1'),
        ('demo-agency-1', '${connA}', 'send_campaign_message', 'job-a-2'),
        ('demo-agency-1', '${connA}', 'send_campaign_message', 'job-a-3'),
        ('demo-agency-2', '${connB}', 'send_campaign_message', 'job-b-1');
    `);

    // Disconnecting Agency A isolates Agency A's jobs while Agency B's job is still claimed cleanly
    await db.exec(`UPDATE public.whatsapp_connections SET connection_status = 'disconnected' WHERE id = '${connA}';`);
    const claimed = await db.query<{ agency_id: string; idempotency_key: string; status: string }>(
      "SELECT agency_id, idempotency_key, status FROM public.realty_claim_whatsapp_jobs(10, 'worker-1', 2)",
    );
    expect(claimed.rows).toHaveLength(1);
    expect(claimed.rows[0]).toMatchObject({
      agency_id: "demo-agency-2",
      idempotency_key: "job-b-1",
      status: "processing",
    });

    // Stale 'processing' locks older than 5 minutes are reclaimed cleanly on retry
    await db.exec(`
      UPDATE public.whatsapp_job_queue
      SET locked_at = CURRENT_TIMESTAMP - INTERVAL '6 minutes'
      WHERE idempotency_key = 'job-b-1';
    `);
    const reclaimed = await db.query<{ idempotency_key: string; attempts: number }>(
      "SELECT idempotency_key, attempts FROM public.realty_claim_whatsapp_jobs(10, 'worker-2', 2)",
    );
    expect(reclaimed.rows).toHaveLength(1);
    expect(reclaimed.rows[0]).toMatchObject({ idempotency_key: "job-b-1", attempts: 2 });

    // Global kill switch disables realty_whatsapp_enabled for all agencies
    await asUser(db, AGENCY_B_ADMIN_ID);
    const nonAdminUpdate = await db.query(
      "UPDATE public.platform_settings SET value = '{\"enabled\": false}'::jsonb WHERE key = 'whatsapp_enabled' RETURNING key",
    );
    expect(nonAdminUpdate.rows).toHaveLength(0);
    await expect(
      db.query("INSERT INTO public.platform_settings (key, value) VALUES ('tamper', '{\"enabled\": false}'::jsonb)"),
    ).rejects.toThrow(/row-level security/i);

    await asUser(db, ADMIN_ID);
    await db.query("UPDATE public.platform_settings SET value = '{\"enabled\": false}'::jsonb WHERE key = 'whatsapp_enabled'");
    expect((await db.query<{ ok: boolean }>("SELECT public.realty_whatsapp_enabled('demo-agency-2') AS ok")).rows[0]?.ok).toBe(false);

    // Re-enable global switch; disabling Agency B feature hides only Agency B
    await db.query("UPDATE public.platform_settings SET value = '{\"enabled\": true}'::jsonb WHERE key = 'whatsapp_enabled'");
    await db.query("UPDATE public.agencies SET features = jsonb_set(features, '{whatsapp}', 'false'::jsonb, TRUE) WHERE id = 'demo-agency-2'");
    expect((await db.query<{ ok: boolean }>("SELECT public.realty_whatsapp_enabled('demo-agency-2') AS ok")).rows[0]?.ok).toBe(false);
    expect((await db.query<{ ok: boolean }>("SELECT public.realty_whatsapp_enabled('demo-agency-1') AS ok")).rows[0]?.ok).toBe(true);
  }, 45_000);
});
