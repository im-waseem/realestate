-- Apply after 20261201_agencies_approval_rera_features.sql.
-- Restore the column-level privileges required by the authenticated platform
-- admin approval actions. Row access remains limited by agencies_update_workspace.
BEGIN;

GRANT SELECT ON TABLE public.agencies TO authenticated;
GRANT UPDATE (
  status,
  is_active,
  approved_by,
  approved_at,
  rejection_reason,
  rera_verified,
  rera_verified_by,
  rera_verified_at
) ON TABLE public.agencies TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
