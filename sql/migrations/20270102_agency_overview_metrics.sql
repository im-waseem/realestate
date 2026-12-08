-- Agency-scoped overview dashboard aggregation RPC and supporting indexes.
-- Apply in Supabase SQL Editor as postgres after 20261229_property_deal_management.sql.
BEGIN;

CREATE INDEX IF NOT EXISTS leads_agency_created_status_idx
  ON public.leads (agency_id, created_at DESC, status);

CREATE INDEX IF NOT EXISTS property_deals_agency_status_date_idx
  ON public.property_deals (agency_id, status, deal_date DESC);

CREATE OR REPLACE FUNCTION public.realty_agency_overview_metrics(target_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  is_admin BOOLEAN;
  caller_role TEXT;
  resolved_agency_id TEXT;
  agency_active BOOLEAN := FALSE;
  days_clamped INTEGER;
  period_start DATE;
  period_end DATE := CURRENT_DATE;
  prev_start DATE;
  prev_end DATE;
  bucket_step TEXT := 'day';

  total_properties BIGINT := 0;
  published_properties BIGINT := 0;
  pending_properties BIGINT := 0;
  awaiting_publication BIGINT := 0;
  properties_in_period BIGINT := 0;
  properties_prev_period BIGINT := 0;
  published_in_period BIGINT := 0;

  total_enquiries BIGINT := 0;
  open_enquiries BIGINT := 0;
  enquiries_in_period BIGINT := 0;
  enquiries_prev_period BIGINT := 0;
  new_enquiries_followup BIGINT := 0;
  visit_scheduled_count BIGINT := 0;
  closed_enquiries_in_period BIGINT := 0;

  stage_new BIGINT := 0;
  stage_contacted BIGINT := 0;
  stage_visit_scheduled BIGINT := 0;
  stage_negotiating BIGINT := 0;
  stage_closed BIGINT := 0;
  stage_lost BIGINT := 0;

  active_deals BIGINT := 0;
  active_deals_value NUMERIC(15,2) := 0;
  deals_in_period BIGINT := 0;
  closed_deals_in_period BIGINT := 0;
  commission_received_total NUMERIC(15,2) := 0;
  commission_earned_total NUMERIC(15,2) := 0;
  commission_received_in_period NUMERIC(15,2) := 0;
  commission_earned_in_period NUMERIC(15,2) := 0;
  commission_pending_total NUMERIC(15,2) := 0;
  deals_awaiting_commission BIGINT := 0;

  team_count BIGINT := 0;
  service_providers_count BIGINT := 0;
  series JSONB := '[]'::jsonb;
BEGIN
  is_admin := COALESCE(public.realty_is_super_admin(), FALSE);
  caller_role := public.realty_current_role();
  resolved_agency_id := public.realty_current_agency_id();

  IF NOT is_admin THEN
    IF caller_role NOT IN ('agency_admin', 'agent') OR resolved_agency_id IS NULL THEN
      RETURN jsonb_build_object('authorized', FALSE);
    END IF;
    agency_active := COALESCE(public.realty_agency_is_active(resolved_agency_id), FALSE);
    IF NOT agency_active THEN
      RETURN jsonb_build_object('authorized', FALSE);
    END IF;
  END IF;

  IF target_days IS NULL OR target_days <= 0 THEN
    days_clamped := NULL;
    period_start := NULL;
    prev_start := NULL;
    prev_end := NULL;
    bucket_step := 'month';
  ELSE
    days_clamped := GREATEST(1, LEAST(target_days, 365));
    period_start := (period_end - (days_clamped - 1));
    prev_start := (period_start - days_clamped);
    prev_end := (period_start - 1);
    IF days_clamped > 45 THEN
      bucket_step := 'week';
    ELSE
      bucket_step := 'day';
    END IF;
  END IF;

  -- Properties aggregation
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE p.status = 'published'),
    COUNT(*) FILTER (WHERE p.status = 'pending'),
    COUNT(*) FILTER (WHERE p.status = 'pending' OR (p.status = 'published' AND COALESCE(p.publicly_visible, FALSE) = FALSE)),
    COUNT(*) FILTER (WHERE period_start IS NULL OR p.created_at::date BETWEEN period_start AND period_end),
    COUNT(*) FILTER (WHERE prev_start IS NOT NULL AND p.created_at::date BETWEEN prev_start AND prev_end),
    COUNT(*) FILTER (WHERE p.status = 'published' AND (period_start IS NULL OR p.created_at::date BETWEEN period_start AND period_end))
  INTO
    total_properties,
    published_properties,
    pending_properties,
    awaiting_publication,
    properties_in_period,
    properties_prev_period,
    published_in_period
  FROM public.properties AS p
  WHERE is_admin OR p.agency_id = resolved_agency_id;

  -- Enquiries / Leads aggregation (pipeline stages reflect current agency leads)
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE l.status NOT IN ('closed', 'lost')),
    COUNT(*) FILTER (WHERE period_start IS NULL OR l.created_at::date BETWEEN period_start AND period_end),
    COUNT(*) FILTER (WHERE prev_start IS NOT NULL AND l.created_at::date BETWEEN prev_start AND prev_end),
    COUNT(*) FILTER (WHERE l.status = 'new'),
    COUNT(*) FILTER (WHERE l.status IN ('visit', 'visit scheduled')),
    COUNT(*) FILTER (WHERE l.status = 'closed' AND (period_start IS NULL OR l.created_at::date BETWEEN period_start AND period_end)),
    COUNT(*) FILTER (WHERE l.status = 'new'),
    COUNT(*) FILTER (WHERE l.status = 'contacted'),
    COUNT(*) FILTER (WHERE l.status IN ('visit', 'visit scheduled')),
    COUNT(*) FILTER (WHERE l.status = 'negotiating'),
    COUNT(*) FILTER (WHERE l.status = 'closed'),
    COUNT(*) FILTER (WHERE l.status = 'lost')
  INTO
    total_enquiries,
    open_enquiries,
    enquiries_in_period,
    enquiries_prev_period,
    new_enquiries_followup,
    visit_scheduled_count,
    closed_enquiries_in_period,
    stage_new,
    stage_contacted,
    stage_visit_scheduled,
    stage_negotiating,
    stage_closed,
    stage_lost
  FROM public.leads AS l
  WHERE is_admin OR l.agency_id = resolved_agency_id;

  -- Deals & commission aggregation
  SELECT
    COUNT(*) FILTER (WHERE d.status = 'open'),
    COALESCE(SUM(d.deal_value) FILTER (WHERE d.status = 'open'), 0),
    COUNT(*) FILTER (WHERE d.status <> 'cancelled' AND (period_start IS NULL OR d.deal_date BETWEEN period_start AND period_end)),
    COUNT(*) FILTER (WHERE d.status = 'closed' AND (period_start IS NULL OR d.deal_date BETWEEN period_start AND period_end)),
    COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled'), 0),
    COALESCE(SUM(d.commission_amount) FILTER (WHERE d.status = 'closed'), 0),
    COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled' AND (period_start IS NULL OR d.deal_date BETWEEN period_start AND period_end)), 0),
    COALESCE(SUM(d.commission_amount) FILTER (WHERE d.status = 'closed' AND (period_start IS NULL OR d.deal_date BETWEEN period_start AND period_end)), 0),
    COALESCE(SUM(GREATEST(0, d.commission_amount - d.commission_paid)) FILTER (WHERE d.status <> 'cancelled'), 0),
    COUNT(*) FILTER (WHERE d.status <> 'cancelled' AND d.commission_amount > d.commission_paid)
  INTO
    active_deals,
    active_deals_value,
    deals_in_period,
    closed_deals_in_period,
    commission_received_total,
    commission_earned_total,
    commission_received_in_period,
    commission_earned_in_period,
    commission_pending_total,
    deals_awaiting_commission
  FROM public.property_deals AS d
  WHERE is_admin OR d.agency_id = resolved_agency_id;

  -- Team & service provider counts
  SELECT COUNT(*)
  INTO team_count
  FROM public.profiles AS u
  WHERE u.role <> 'super_admin'
    AND (is_admin OR u.agency_id = resolved_agency_id);

  SELECT COUNT(*)
  INTO service_providers_count
  FROM public.service_providers AS sp
  WHERE is_admin OR sp.agency_id = resolved_agency_id;

  -- Time-series buckets for trend chart and KPI sparklines
  IF bucket_step = 'day' THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'key', to_char(b.bucket_day, 'YYYY-MM-DD'),
        'label', to_char(b.bucket_day, 'Mon DD'),
        'enquiries', COALESCE(e.cnt, 0),
        'properties', COALESCE(p.cnt, 0),
        'deals', COALESCE(d.cnt, 0),
        'commission', COALESCE(d.paid, 0)
      ) ORDER BY b.bucket_day
    ), '[]'::jsonb)
    INTO series
    FROM generate_series(period_start, period_end, '1 day'::interval) AS b(bucket_day)
    LEFT JOIN (
      SELECT l.created_at::date AS dt, COUNT(*) AS cnt
      FROM public.leads AS l
      WHERE (is_admin OR l.agency_id = resolved_agency_id)
        AND l.created_at::date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS e ON e.dt = b.bucket_day::date
    LEFT JOIN (
      SELECT p.created_at::date AS dt, COUNT(*) AS cnt
      FROM public.properties AS p
      WHERE (is_admin OR p.agency_id = resolved_agency_id)
        AND p.created_at::date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS p ON p.dt = b.bucket_day::date
    LEFT JOIN (
      SELECT d.deal_date AS dt, COUNT(*) FILTER (WHERE d.status <> 'cancelled') AS cnt,
             COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled'), 0) AS paid
      FROM public.property_deals AS d
      WHERE (is_admin OR d.agency_id = resolved_agency_id)
        AND d.deal_date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS d ON d.dt = b.bucket_day::date;
  ELSIF bucket_step = 'week' THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'key', to_char(b.bucket_week, 'YYYY-MM-DD'),
        'label', to_char(b.bucket_week, 'Mon DD'),
        'enquiries', COALESCE(e.cnt, 0),
        'properties', COALESCE(p.cnt, 0),
        'deals', COALESCE(d.cnt, 0),
        'commission', COALESCE(d.paid, 0)
      ) ORDER BY b.bucket_week
    ), '[]'::jsonb)
    INTO series
    FROM generate_series(date_trunc('week', period_start)::date, date_trunc('week', period_end)::date, '7 days'::interval) AS b(bucket_week)
    LEFT JOIN (
      SELECT date_trunc('week', l.created_at)::date AS wk, COUNT(*) AS cnt
      FROM public.leads AS l
      WHERE (is_admin OR l.agency_id = resolved_agency_id)
        AND l.created_at::date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS e ON e.wk = b.bucket_week::date
    LEFT JOIN (
      SELECT date_trunc('week', p.created_at)::date AS wk, COUNT(*) AS cnt
      FROM public.properties AS p
      WHERE (is_admin OR p.agency_id = resolved_agency_id)
        AND p.created_at::date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS p ON p.wk = b.bucket_week::date
    LEFT JOIN (
      SELECT date_trunc('week', d.deal_date)::date AS wk, COUNT(*) FILTER (WHERE d.status <> 'cancelled') AS cnt,
             COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled'), 0) AS paid
      FROM public.property_deals AS d
      WHERE (is_admin OR d.agency_id = resolved_agency_id)
        AND d.deal_date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS d ON d.wk = b.bucket_week::date;
  ELSE
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'key', to_char(b.bucket_month, 'YYYY-MM'),
        'label', to_char(b.bucket_month, 'Mon YY'),
        'enquiries', COALESCE(e.cnt, 0),
        'properties', COALESCE(p.cnt, 0),
        'deals', COALESCE(d.cnt, 0),
        'commission', COALESCE(d.paid, 0)
      ) ORDER BY b.bucket_month
    ), '[]'::jsonb)
    INTO series
    FROM generate_series(date_trunc('month', period_end - interval '5 months')::date, date_trunc('month', period_end)::date, '1 month'::interval) AS b(bucket_month)
    LEFT JOIN (
      SELECT date_trunc('month', l.created_at)::date AS mo, COUNT(*) AS cnt
      FROM public.leads AS l
      WHERE (is_admin OR l.agency_id = resolved_agency_id)
        AND l.created_at::date >= date_trunc('month', period_end - interval '5 months')::date
      GROUP BY 1
    ) AS e ON e.mo = b.bucket_month::date
    LEFT JOIN (
      SELECT date_trunc('month', p.created_at)::date AS mo, COUNT(*) AS cnt
      FROM public.properties AS p
      WHERE (is_admin OR p.agency_id = resolved_agency_id)
        AND p.created_at::date >= date_trunc('month', period_end - interval '5 months')::date
      GROUP BY 1
    ) AS p ON p.mo = b.bucket_month::date
    LEFT JOIN (
      SELECT date_trunc('month', d.deal_date)::date AS mo, COUNT(*) FILTER (WHERE d.status <> 'cancelled') AS cnt,
             COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled'), 0) AS paid
      FROM public.property_deals AS d
      WHERE (is_admin OR d.agency_id = resolved_agency_id)
        AND d.deal_date >= date_trunc('month', period_end - interval '5 months')::date
      GROUP BY 1
    ) AS d ON d.mo = b.bucket_month::date;
  END IF;

  RETURN jsonb_build_object(
    'authorized', TRUE,
    'days', days_clamped,
    'bucket', bucket_step,
    'total_properties', total_properties,
    'published_properties', published_properties,
    'pending_properties', pending_properties,
    'awaiting_publication', awaiting_publication,
    'properties_in_period', properties_in_period,
    'properties_prev_period', properties_prev_period,
    'published_in_period', published_in_period,
    'total_enquiries', total_enquiries,
    'open_enquiries', open_enquiries,
    'enquiries_in_period', enquiries_in_period,
    'enquiries_prev_period', enquiries_prev_period,
    'new_enquiries_followup', new_enquiries_followup,
    'visit_scheduled_count', visit_scheduled_count,
    'closed_enquiries_in_period', closed_enquiries_in_period,
    'pipeline', jsonb_build_object(
      'new', stage_new,
      'contacted', stage_contacted,
      'visit_scheduled', stage_visit_scheduled,
      'negotiating', stage_negotiating,
      'closed', stage_closed,
      'lost', stage_lost
    ),
    'active_deals', active_deals,
    'active_deals_value', active_deals_value,
    'deals_in_period', deals_in_period,
    'closed_deals_in_period', closed_deals_in_period,
    'commission_received_total', commission_received_total,
    'commission_earned_total', commission_earned_total,
    'commission_received_in_period', commission_received_in_period,
    'commission_earned_in_period', commission_earned_in_period,
    'commission_pending_total', commission_pending_total,
    'deals_awaiting_commission', deals_awaiting_commission,
    'team_count', team_count,
    'service_providers_count', service_providers_count,
    'series', series
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.realty_agency_overview_metrics(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realty_agency_overview_metrics(INTEGER) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
