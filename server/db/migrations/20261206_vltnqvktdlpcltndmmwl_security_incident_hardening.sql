-- ============================================================================
-- LPUQuick Comprehensive Production Security & RLS Hardening Migration
-- Target Supabase Project: vltnqvktdlpcltndmmwl
-- Project URL: https://vltnqvktdlpcltndmmwl.supabase.co
-- Status: NON-DESTRUCTIVE & IDEMPOTENT. Preserves ALL users, orders & products.
-- Safe to run in Supabase SQL Editor or via MCP by authorized project owner.
-- ============================================================================

BEGIN;

GRANT USAGE ON SCHEMA public TO service_role;

-- 1. Persistent Rate-Limiting, OTP Challenge & Token Revocation Tables
CREATE TABLE IF NOT EXISTS public.security_rate_limits (
    rate_key TEXT PRIMARY KEY,
    hits INTEGER NOT NULL DEFAULT 1,
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    blocked_until TIMESTAMPTZ DEFAULT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.auth_otp_challenges (
    phone TEXT PRIMARY KEY,
    otp_hash TEXT NOT NULL,
    user_id TEXT DEFAULT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    locked_until TIMESTAMPTZ DEFAULT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.revoked_tokens (
    jti TEXT PRIMARY KEY,
    user_id TEXT DEFAULT NULL,
    token_type TEXT DEFAULT 'admin',
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure security & RBAC columns exist cleanly on users without mutating rows
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS roles JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS assigned_hostels JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS blocked_by TEXT DEFAULT NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS block_reason TEXT DEFAULT NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ DEFAULT NULL;

-- 2. Performance & Security Indexes (Idempotent)
CREATE INDEX IF NOT EXISTS idx_supabase_hostels_status ON public.hostels(status);
CREATE INDEX IF NOT EXISTS idx_supabase_products_hostel ON public.products(hostel_id);
CREATE INDEX IF NOT EXISTS idx_supabase_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_supabase_products_in_stock ON public.products(in_stock);
CREATE INDEX IF NOT EXISTS idx_supabase_cart_user ON public.cart_items(user_id);
CREATE INDEX IF NOT EXISTS idx_supabase_orders_user ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_supabase_orders_hostel ON public.orders(hostel_id);
CREATE INDEX IF NOT EXISTS idx_supabase_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_supabase_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_rate_limits_blocked_until ON public.security_rate_limits(blocked_until);
CREATE INDEX IF NOT EXISTS idx_auth_otp_challenges_expires_at ON public.auth_otp_challenges(expires_at);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires_at ON public.revoked_tokens(expires_at);

-- 3. Strict Privilege Revocation + AS RESTRICTIVE Row-Level Security Across ALL public tables
-- Completely blocks ALL direct PostgREST access (SELECT/INSERT/UPDATE/DELETE/TRUNCATE)
-- via anon & authenticated JWT keys while preserving full Express service_role access.
DO $$
DECLARE
    tbl_rec RECORD;
    pol_rec RECORD;
BEGIN
    FOR tbl_rec IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', tbl_rec.tablename);
        EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', tbl_rec.tablename);
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl_rec.tablename);

        -- Remove any accidental permissive policies on public tables
        FOR pol_rec IN
            SELECT policyname
            FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = tbl_rec.tablename
              AND policyname <> 'deny_direct_client_access'
        LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol_rec.policyname, tbl_rec.tablename);
        END LOOP;

        EXECUTE format('DROP POLICY IF EXISTS deny_direct_client_access ON public.%I', tbl_rec.tablename);
        EXECUTE format(
            'CREATE POLICY deny_direct_client_access ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
            tbl_rec.tablename
        );
    END LOOP;
END $$;

-- Ensure future tables in public schema cannot inherit anon/authenticated grants by default
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- 4. Remove sensitive tables from supabase_realtime WAL publication (keep Broadcast channel working)
DO $$
DECLARE
    pub_tbl TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH pub_tbl IN ARRAY ARRAY[
            'users', 'orders', 'order_items', 'cart_items',
            'blacklisted_users', 'audit_logs', 'app_availability',
            'hostels', 'products', 'security_rate_limits',
            'auth_otp_challenges', 'revoked_tokens',
            'payment_transactions', 'payment_refunds', 'payment_audit_logs'
        ]
        LOOP
            BEGIN
                EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', pub_tbl);
            EXCEPTION
                WHEN undefined_object OR undefined_table OR invalid_parameter_value THEN
                    NULL;
            END;
        END LOOP;
    END IF;
END $$;

-- 5. Lock Down Supabase Storage ('products' bucket & storage.objects)
UPDATE storage.buckets
SET
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id = 'products';

DO $$
BEGIN
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS deny_anon_auth_storage_insert ON storage.objects;
    CREATE POLICY deny_anon_auth_storage_insert
        ON storage.objects AS RESTRICTIVE FOR INSERT TO anon, authenticated
        WITH CHECK (false);

    DROP POLICY IF EXISTS deny_anon_auth_storage_update ON storage.objects;
    CREATE POLICY deny_anon_auth_storage_update
        ON storage.objects AS RESTRICTIVE FOR UPDATE TO anon, authenticated
        USING (false) WITH CHECK (false);

    DROP POLICY IF EXISTS deny_anon_auth_storage_delete ON storage.objects;
    CREATE POLICY deny_anon_auth_storage_delete
        ON storage.objects AS RESTRICTIVE FOR DELETE TO anon, authenticated
        USING (false);
EXCEPTION
    WHEN insufficient_privilege THEN
        NULL;
END $$;

-- 6. Atomic Rate-Limiting RPC Across Stateless Vercel Functions
CREATE OR REPLACE FUNCTION public.check_and_increment_rate_limit(
    p_key TEXT,
    p_window_seconds INTEGER,
    p_max_hits INTEGER,
    p_lock_seconds INTEGER DEFAULT 0
)
RETURNS TABLE(allowed BOOLEAN, hits INTEGER, retry_after_seconds INTEGER, blocked_until TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_now TIMESTAMPTZ := clock_timestamp();
    v_window INTERVAL := make_interval(secs => GREATEST(1, COALESCE(p_window_seconds, 60)));
    v_lock INTERVAL := make_interval(secs => GREATEST(0, COALESCE(p_lock_seconds, 0)));
    v_hits INTEGER;
    v_window_start TIMESTAMPTZ;
    v_blocked TIMESTAMPTZ;
BEGIN
    IF NULLIF(BTRIM(COALESCE(p_key, '')), '') IS NULL THEN
        RETURN QUERY SELECT FALSE, 0, 60, v_now + INTERVAL '60 seconds';
        RETURN;
    END IF;

    INSERT INTO public.security_rate_limits (rate_key, hits, window_started_at, blocked_until, updated_at)
    VALUES (
        p_key,
        1,
        v_now,
        CASE WHEN p_max_hits <= 1 AND p_lock_seconds > 0 THEN v_now + v_lock ELSE NULL END,
        v_now
    )
    ON CONFLICT (rate_key) DO UPDATE SET
        hits = CASE
            WHEN public.security_rate_limits.blocked_until IS NOT NULL AND public.security_rate_limits.blocked_until > v_now THEN public.security_rate_limits.hits
            WHEN public.security_rate_limits.window_started_at + v_window <= v_now THEN 1
            ELSE public.security_rate_limits.hits + 1
        END,
        window_started_at = CASE
            WHEN public.security_rate_limits.blocked_until IS NOT NULL AND public.security_rate_limits.blocked_until > v_now THEN public.security_rate_limits.window_started_at
            WHEN public.security_rate_limits.window_started_at + v_window <= v_now THEN v_now
            ELSE public.security_rate_limits.window_started_at
        END,
        blocked_until = CASE
            WHEN public.security_rate_limits.blocked_until IS NOT NULL AND public.security_rate_limits.blocked_until > v_now THEN public.security_rate_limits.blocked_until
            WHEN public.security_rate_limits.window_started_at + v_window <= v_now THEN
                CASE WHEN p_max_hits <= 1 AND p_lock_seconds > 0 THEN v_now + v_lock ELSE NULL END
            WHEN (public.security_rate_limits.hits + 1) >= p_max_hits AND p_lock_seconds > 0 THEN v_now + v_lock
            ELSE NULL
        END,
        updated_at = v_now
    RETURNING
        public.security_rate_limits.hits,
        public.security_rate_limits.window_started_at,
        public.security_rate_limits.blocked_until
    INTO v_hits, v_window_start, v_blocked;

    IF v_blocked IS NOT NULL AND v_blocked > v_now THEN
        RETURN QUERY SELECT
            FALSE,
            v_hits,
            GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_blocked - v_now)))::INTEGER),
            v_blocked;
        RETURN;
    END IF;

    IF v_hits > p_max_hits THEN
        RETURN QUERY SELECT
            FALSE,
            v_hits,
            GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_window_start + v_window) - v_now)))::INTEGER),
            v_blocked;
        RETURN;
    END IF;

    RETURN QUERY SELECT TRUE, v_hits, 0, v_blocked;
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_increment_rate_limit(TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(TEXT, INTEGER, INTEGER, INTEGER) TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- ============================================================================
-- Non-Destructive Verification Queries (Run separately to confirm enforcement):
-- 1) Check RLS & policy coverage on all public tables:
--    SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled, COUNT(p.policyname) AS policies
--    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
--    LEFT JOIN pg_policies p ON p.schemaname = 'public' AND p.tablename = c.relname
--    WHERE n.nspname = 'public' AND c.relkind = 'r'
--    GROUP BY c.relname, c.relrowsecurity ORDER BY c.relname;
--
-- 2) Check non-bcrypt password rows requiring rotation (counts only, zero PII/hashes):
--    SELECT role,
--           COUNT(*) FILTER (WHERE password_hash LIKE '$2%') AS bcrypt_count,
--           COUNT(*) FILTER (WHERE password_hash NOT LIKE '$2%' AND COALESCE(password_hash, '') NOT LIKE 'google_%' AND id NOT LIKE '__system%') AS legacy_unhashed_count
--    FROM public.users GROUP BY role;
-- ============================================================================
