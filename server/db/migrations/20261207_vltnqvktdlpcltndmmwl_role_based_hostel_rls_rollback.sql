-- =============================================================================
-- REVERSIBLE ROLLBACK SCRIPT
-- Reverts 20261207_vltnqvktdlpcltndmmwl_role_based_hostel_rls.sql cleanly back
-- to the 20261206 deny_direct_client_access lockdown WITHOUT deleting user/order data.
-- =============================================================================

BEGIN;

-- Drop triggers first
DROP TRIGGER IF EXISTS "01_guard_users_sensitive_mutations" ON public.users;
DROP TRIGGER IF EXISTS "99_sync_users_rbac_tables" ON public.users;
DROP TRIGGER IF EXISTS "01_guard_hostels_sensitive_mutations" ON public.hostels;
DROP TRIGGER IF EXISTS "99_sync_hostel_manager_rbac" ON public.hostels;
DROP TRIGGER IF EXISTS "01_guard_products_sensitive_mutations" ON public.products;
DROP TRIGGER IF EXISTS "01_guard_orders_sensitive_mutations" ON public.orders;
DROP TRIGGER IF EXISTS "01_guard_order_items_pricing" ON public.order_items;
DROP TRIGGER IF EXISTS "01_guard_app_availability_mutations" ON public.app_availability;

-- Drop public & private RPC helpers added in 20261207
DROP FUNCTION IF EXISTS private.get_owner_product_costs();
DROP FUNCTION IF EXISTS public.get_owner_product_costs();
DROP FUNCTION IF EXISTS public.get_my_rbac_profile();

-- Drop granular per-table policies and restore 20261206 restrictive lockdown
DO $$
DECLARE
    v_tbl text;
    v_pol record;
BEGIN
    FOREACH v_tbl IN ARRAY ARRAY[
        'users',
        'hostels',
        'products',
        'cart_items',
        'orders',
        'order_items',
        'app_availability',
        'audit_logs',
        'blacklisted_users',
        'auth_otp_challenges',
        'revoked_tokens',
        'security_rate_limits'
    ] LOOP
        FOR v_pol IN
            SELECT policyname
            FROM pg_policies
            WHERE schemaname = 'public' AND tablename = v_tbl
        LOOP
            EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON public.%I;', v_pol.policyname, v_tbl);
        END LOOP;

        EXECUTE pg_catalog.format(
            'CREATE POLICY deny_direct_client_access ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);',
            v_tbl
        );
    END LOOP;
END
$$;

-- Re-revoke all direct client table grants on original 12 public tables
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(text, integer, integer, integer) TO service_role;

-- Drop normalized RBAC assignment tables & private schema (original dob metadata remains intact)
DROP TABLE IF EXISTS public.user_hostel_assignments;
DROP TABLE IF EXISTS public.user_role_assignments;
DROP INDEX IF EXISTS public.idx_users_auth_user_id_unique;
ALTER TABLE public.users DROP COLUMN IF EXISTS auth_user_id;

DROP SCHEMA IF EXISTS private CASCADE;

COMMIT;
