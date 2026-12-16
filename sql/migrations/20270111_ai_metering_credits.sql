-- =============================================================================
-- NammaBhoomi Native AI Agent Platform — Phase 7 Usage Metering & Credits
-- Additive multi-tenant schema for:
--   1. ai_agency_entitlements (plan tier, monthly allowance, live balance)
--   2. ai_credit_ledger (immutable credit grants/deductions + idempotency key)
--   3. ai_usage_events (per-turn token, latency, cost & credit telemetry)
--   4. Atomic FOR UPDATE RPCs: realty_deduct_ai_credits & realty_grant_ai_credits
-- Note: Live payment checkout/billing remains disabled until pricing is approved.
-- =============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. ai_agency_entitlements
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_agency_entitlements (
  agency_id TEXT PRIMARY KEY REFERENCES public.agencies(id) ON DELETE RESTRICT,
  plan_tier TEXT NOT NULL DEFAULT 'starter' CHECK (
    plan_tier IN ('free_trial', 'starter', 'growth', 'enterprise', 'custom')
  ),
  monthly_credit_allowance NUMERIC(14, 4) NOT NULL DEFAULT 1000
    CHECK (monthly_credit_allowance >= 0),
  credit_balance NUMERIC(14, 4) NOT NULL DEFAULT 1000
    CHECK (credit_balance >= 0),
  enforce_credit_limit BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_reset_at TIMESTAMPTZ,
  next_reset_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 500),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

DROP TRIGGER IF EXISTS ai_agency_entitlements_updated_at ON public.ai_agency_entitlements;
CREATE TRIGGER ai_agency_entitlements_updated_at
  BEFORE UPDATE ON public.ai_agency_entitlements
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.ai_agency_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_agency_entitlements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_agency_entitlements TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.ai_agency_entitlements TO authenticated;
GRANT ALL ON TABLE public.ai_agency_entitlements TO service_role;

DROP POLICY IF EXISTS ai_agency_entitlements_select ON public.ai_agency_entitlements;
CREATE POLICY ai_agency_entitlements_select ON public.ai_agency_entitlements
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS ai_agency_entitlements_write_super_admin ON public.ai_agency_entitlements;
CREATE POLICY ai_agency_entitlements_write_super_admin ON public.ai_agency_entitlements
  FOR ALL TO authenticated
  USING (public.realty_is_super_admin())
  WITH CHECK (public.realty_is_super_admin());

-- ---------------------------------------------------------------------------
-- 2. ai_credit_ledger
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  tx_type TEXT NOT NULL CHECK (
    tx_type IN ('monthly_grant', 'admin_topup', 'usage_deduction', 'refund', 'adjustment')
  ),
  amount NUMERIC(14, 4) NOT NULL,
  balance_after NUMERIC(14, 4) NOT NULL,
  reference_key TEXT NOT NULL DEFAULT '' CHECK (length(reference_key) <= 160),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 400),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_credit_ledger_agency_created_idx
  ON public.ai_credit_ledger (agency_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ai_credit_ledger_reference_uidx
  ON public.ai_credit_ledger (agency_id, reference_key)
  WHERE reference_key <> '';

ALTER TABLE public.ai_credit_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_credit_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_credit_ledger TO authenticated;
GRANT ALL ON TABLE public.ai_credit_ledger TO service_role;

DROP POLICY IF EXISTS ai_credit_ledger_select ON public.ai_credit_ledger;
CREATE POLICY ai_credit_ledger_select ON public.ai_credit_ledger
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 3. ai_usage_events
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  agent_id UUID REFERENCES public.ai_agents(id) ON DELETE SET NULL,
  conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  message_id UUID REFERENCES public.ai_messages(id) ON DELETE SET NULL,
  routine_run_id UUID REFERENCES public.ai_routine_runs(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'studio' CHECK (channel IN ('studio', 'whatsapp', 'routine')),
  model_key TEXT NOT NULL DEFAULT '' CHECK (length(model_key) <= 120),
  prompt_tokens INTEGER NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
  completion_tokens INTEGER NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
  total_tokens INTEGER NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  credits_charged NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (credits_charged >= 0),
  estimated_cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_usage_events_agency_created_idx
  ON public.ai_usage_events (agency_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ai_usage_events_agent_idx
  ON public.ai_usage_events (agent_id, created_at DESC)
  WHERE agent_id IS NOT NULL;

DROP TRIGGER IF EXISTS ai_usage_events_agency_guard ON public.ai_usage_events;
CREATE TRIGGER ai_usage_events_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_usage_events
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_usage_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_usage_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_usage_events TO authenticated;
GRANT ALL ON TABLE public.ai_usage_events TO service_role;

DROP POLICY IF EXISTS ai_usage_events_select ON public.ai_usage_events;
CREATE POLICY ai_usage_events_select ON public.ai_usage_events
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Atomic Credit Deduction & Allocation RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.realty_deduct_ai_credits(
  target_agency_id TEXT,
  credits_amount NUMERIC,
  reference_key TEXT DEFAULT '',
  description TEXT DEFAULT 'AI execution usage',
  event_metadata JSONB DEFAULT '{}'::jsonb
) RETURNS TABLE (
  allowed BOOLEAN,
  deducted BOOLEAN,
  balance_after NUMERIC,
  reason TEXT,
  idempotent_replay BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  norm_ref TEXT := left(btrim(COALESCE(reference_key, '')), 160);
  existing_balance NUMERIC;
  ent public.ai_agency_entitlements%ROWTYPE;
  next_balance NUMERIC;
BEGIN
  IF credits_amount IS NULL OR credits_amount < 0 THEN
    RETURN QUERY SELECT FALSE, FALSE, 0::NUMERIC, 'invalid_credit_amount'::TEXT, FALSE;
    RETURN;
  END IF;

  IF norm_ref <> '' THEN
    SELECT l.balance_after INTO existing_balance
    FROM public.ai_credit_ledger l
    WHERE l.agency_id = target_agency_id AND l.reference_key = norm_ref
    LIMIT 1;

    IF FOUND THEN
      RETURN QUERY SELECT TRUE, FALSE, existing_balance, 'ok'::TEXT, TRUE;
      RETURN;
    END IF;
  END IF;

  SELECT * INTO ent
  FROM public.ai_agency_entitlements
  WHERE agency_id = target_agency_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, FALSE, 0::NUMERIC, 'entitlement_not_configured'::TEXT, FALSE;
    RETURN;
  END IF;

  IF NOT ent.is_active THEN
    RETURN QUERY SELECT FALSE, FALSE, ent.credit_balance, 'entitlement_suspended'::TEXT, FALSE;
    RETURN;
  END IF;

  IF ent.enforce_credit_limit AND ent.credit_balance < credits_amount THEN
    RETURN QUERY SELECT FALSE, FALSE, ent.credit_balance, 'insufficient_credits'::TEXT, FALSE;
    RETURN;
  END IF;

  next_balance := GREATEST(ent.credit_balance - credits_amount, 0);

  UPDATE public.ai_agency_entitlements
  SET credit_balance = next_balance
  WHERE agency_id = target_agency_id;

  IF credits_amount > 0 THEN
    INSERT INTO public.ai_credit_ledger (
      agency_id,
      tx_type,
      amount,
      balance_after,
      reference_key,
      description,
      metadata
    ) VALUES (
      target_agency_id,
      'usage_deduction',
      -credits_amount,
      next_balance,
      norm_ref,
      left(COALESCE(NULLIF(btrim(description), ''), 'AI execution usage'), 400),
      COALESCE(event_metadata, '{}'::jsonb)
    );
  END IF;

  RETURN QUERY SELECT TRUE, (credits_amount > 0), next_balance, 'ok'::TEXT, FALSE;
END
$function$;

REVOKE ALL ON FUNCTION public.realty_deduct_ai_credits(TEXT, NUMERIC, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.realty_deduct_ai_credits(TEXT, NUMERIC, TEXT, TEXT, JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.realty_grant_ai_credits(
  target_agency_id TEXT,
  credits_amount NUMERIC,
  tx_type TEXT DEFAULT 'admin_topup',
  reference_key TEXT DEFAULT '',
  description TEXT DEFAULT 'Platform admin credit allocation',
  actor_user_id UUID DEFAULT NULL,
  next_allowance NUMERIC DEFAULT NULL,
  next_plan_tier TEXT DEFAULT NULL
) RETURNS TABLE (
  credit_balance NUMERIC,
  monthly_credit_allowance NUMERIC,
  plan_tier TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  norm_ref TEXT := left(btrim(COALESCE(reference_key, '')), 160);
  norm_tx TEXT := COALESCE(NULLIF(btrim(tx_type), ''), 'admin_topup');
  ent public.ai_agency_entitlements%ROWTYPE;
  next_bal NUMERIC;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.realty_is_super_admin() THEN
    RAISE EXCEPTION 'Only platform super admins may allocate agency AI credits';
  END IF;

  IF credits_amount IS NULL OR credits_amount < 0 THEN
    RAISE EXCEPTION 'Credit allocation must be zero or positive';
  END IF;

  IF norm_tx NOT IN ('monthly_grant', 'admin_topup', 'refund', 'adjustment') THEN
    RAISE EXCEPTION 'Invalid credit grant transaction type %', norm_tx;
  END IF;

  INSERT INTO public.ai_agency_entitlements (
    agency_id,
    plan_tier,
    monthly_credit_allowance,
    credit_balance,
    updated_by
  ) VALUES (
    target_agency_id,
    COALESCE(NULLIF(next_plan_tier, ''), 'starter'),
    COALESCE(next_allowance, 1000),
    0,
    actor_user_id
  )
  ON CONFLICT (agency_id) DO NOTHING;

  SELECT * INTO ent
  FROM public.ai_agency_entitlements
  WHERE agency_id = target_agency_id
  FOR UPDATE;

  IF norm_ref <> '' AND EXISTS (
    SELECT 1 FROM public.ai_credit_ledger l
    WHERE l.agency_id = target_agency_id AND l.reference_key = norm_ref
  ) THEN
    RETURN QUERY SELECT ent.credit_balance, ent.monthly_credit_allowance, ent.plan_tier;
    RETURN;
  END IF;

  next_bal := ent.credit_balance + credits_amount;

  UPDATE public.ai_agency_entitlements
  SET credit_balance = next_bal,
      monthly_credit_allowance = COALESCE(next_allowance, ent.monthly_credit_allowance),
      plan_tier = COALESCE(NULLIF(next_plan_tier, ''), ent.plan_tier),
      last_reset_at = CASE WHEN norm_tx = 'monthly_grant' THEN CURRENT_TIMESTAMP ELSE ent.last_reset_at END,
      updated_by = COALESCE(actor_user_id, ent.updated_by)
  WHERE agency_id = target_agency_id
  RETURNING * INTO ent;

  IF credits_amount > 0 THEN
    INSERT INTO public.ai_credit_ledger (
      agency_id,
      tx_type,
      amount,
      balance_after,
      reference_key,
      description,
      actor_id
    ) VALUES (
      target_agency_id,
      norm_tx,
      credits_amount,
      next_bal,
      norm_ref,
      left(COALESCE(NULLIF(btrim(description), ''), 'Platform admin credit allocation'), 400),
      actor_user_id
    );
  END IF;

  RETURN QUERY SELECT ent.credit_balance, ent.monthly_credit_allowance, ent.plan_tier;
END
$function$;

REVOKE ALL ON FUNCTION public.realty_grant_ai_credits(TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realty_grant_ai_credits(TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID, NUMERIC, TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
