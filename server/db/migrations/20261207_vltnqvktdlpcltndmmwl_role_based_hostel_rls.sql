-- =============================================================================
-- LPUQuick Production PostgreSQL Role-Based & Hostel-Isolated RLS Hardening
-- Target Project: vltnqvktdlpcltndmmwl
--
-- Non-Destructive Guarantee:
--   - Zero rows deleted, truncated, or reset across any existing table.
--   - Preserves Express service_role backend behavior and Realtime Broadcast.
--   - Enforces fail-closed RBAC (OWNER, ADMIN, STORE_MANAGER, COOK, CUSTOMER)
--     with strict hostel isolation, column-level secret/cost protection,
--     BEFORE DML tamper guards, empty search_path SECURITY DEFINER helpers,
--     and locked pg_default_acl.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Private Security Schema & Canonical RBAC Assignment Tables
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS auth_user_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_auth_user_id_unique
    ON public.users (auth_user_id)
    WHERE auth_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.user_role_assignments (
    user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (
        role IN (
            'OWNER',
            'ADMIN',
            'STORE_MANAGER',
            'INVENTORY_MANAGER',
            'COOK',
            'FOOD_DEPARTMENT',
            'DELIVERY_PERSON',
            'CUSTOMER'
        )
    ),
    granted_by text REFERENCES public.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.user_hostel_assignments (
    user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    hostel_id text NOT NULL REFERENCES public.hostels(id) ON DELETE CASCADE,
    granted_by text REFERENCES public.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (user_id, hostel_id)
);

-- Performance indexes for RLS initPlans & FK coverage (non-duplicate)
CREATE INDEX IF NOT EXISTS idx_user_role_assignments_user_role
    ON public.user_role_assignments (user_id, role);
CREATE INDEX IF NOT EXISTS idx_user_role_assignments_granted_by
    ON public.user_role_assignments (granted_by)
    WHERE granted_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_hostel_assignments_user_hostel
    ON public.user_hostel_assignments (user_id, hostel_id);
CREATE INDEX IF NOT EXISTS idx_user_hostel_assignments_hostel_id
    ON public.user_hostel_assignments (hostel_id);
CREATE INDEX IF NOT EXISTS idx_user_hostel_assignments_granted_by
    ON public.user_hostel_assignments (granted_by)
    WHERE granted_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cart_items_product_id
    ON public.cart_items (product_id);

-- ---------------------------------------------------------------------------
-- 2. Private Normalization & Safe JSON Helpers (Empty search_path)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.safe_jsonb(p_raw text)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $function$
DECLARE
    v_trimmed text;
BEGIN
    IF p_raw IS NULL THEN
        RETURN '{}'::jsonb;
    END IF;
    v_trimmed := pg_catalog.btrim(p_raw);
    IF pg_catalog.left(v_trimmed, 1) NOT IN ('{', '[') THEN
        RETURN '{}'::jsonb;
    END IF;
    RETURN v_trimmed::jsonb;
EXCEPTION WHEN OTHERS THEN
    RETURN '{}'::jsonb;
END;
$function$;

CREATE OR REPLACE FUNCTION private.normalize_hostel_id(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $function$
DECLARE
    v_clean text;
BEGIN
    IF p_raw IS NULL THEN
        RETURN NULL;
    END IF;
    v_clean := pg_catalog.upper(pg_catalog.btrim(pg_catalog.regexp_replace(p_raw, '[\[\]]', '', 'g')));
    IF v_clean = '' THEN
        RETURN NULL;
    END IF;
    IF v_clean ~ '^(BH|GH)[ _-]*([0-9]+)$' THEN
        RETURN pg_catalog.regexp_replace(v_clean, '^(BH|GH)[ _-]*([0-9]+)$', '\1-\2');
    END IF;
    RETURN v_clean;
END;
$function$;

CREATE OR REPLACE FUNCTION private.map_legacy_role(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $function$
DECLARE
    v_norm text;
BEGIN
    IF p_raw IS NULL THEN
        RETURN NULL;
    END IF;
    v_norm := pg_catalog.lower(pg_catalog.btrim(p_raw));
    RETURN CASE v_norm
        WHEN 'owner' THEN 'OWNER'
        WHEN 'admin' THEN 'ADMIN'
        WHEN 'super_admin' THEN 'ADMIN'
        WHEN 'store_manager' THEN 'STORE_MANAGER'
        WHEN 'inventory_manager' THEN 'INVENTORY_MANAGER'
        WHEN 'cook' THEN 'COOK'
        WHEN 'food_department' THEN 'FOOD_DEPARTMENT'
        WHEN 'delivery_person' THEN 'DELIVERY_PERSON'
        WHEN 'student' THEN 'CUSTOMER'
        WHEN 'customer' THEN 'CUSTOMER'
        ELSE NULL
    END;
END;
$function$;

CREATE OR REPLACE FUNCTION private.extract_hostel_from_availability_id(p_id text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $function$
DECLARE
    v_suffix text;
BEGIN
    IF p_id IS NULL THEN
        RETURN NULL;
    END IF;
    IF p_id LIKE 'inventory_GROUP%' OR p_id = 'store_main' THEN
        RETURN NULL;
    END IF;
    IF p_id LIKE 'inventory_%' THEN
        v_suffix := pg_catalog.substr(p_id, 11);
        RETURN private.normalize_hostel_id(v_suffix);
    END IF;
    IF p_id LIKE 'store_%' THEN
        v_suffix := pg_catalog.substr(p_id, 7);
        RETURN private.normalize_hostel_id(v_suffix);
    END IF;
    RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.availability_key_tier(p_id text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $function$
BEGIN
    IF p_id IS NULL THEN
        RETURN 'INTERNAL_SECURITY';
    END IF;
    IF p_id IN (
        'financial_security',
        'financial_security_epoch',
        'admin_session_revocation_epoch',
        'blocked_ips_registry'
    ) THEN
        RETURN 'INTERNAL_SECURITY';
    END IF;
    IF p_id IN ('banners_data', 'catalog_version', 'order_mode_settings', 'store_main') THEN
        RETURN 'STOREFRONT_PUBLIC_READ';
    END IF;
    IF p_id IN (
        'partner_investments',
        'partner_payments',
        'partner_registry',
        'admin_notifications_registry',
        'broadcast_campaigns_registry',
        'hostel_groups_registry',
        'food_department_config',
        'food_orders_registry',
        'order_notes_registry',
        'delivery_pricing_config',
        'cook_availability_registry',
        'rider_availability_registry',
        'global_checkout_settings',
        'hostels_registry'
    ) OR p_id LIKE 'inventory_GROUP%' THEN
        RETURN 'OWNER_ONLY_PRIVATE';
    END IF;
    IF p_id LIKE 'inventory_%' OR p_id LIKE 'store_%' THEN
        RETURN 'HOSTEL_INVENTORY_OR_STORE';
    END IF;
    RETURN 'OWNER_ONLY_PRIVATE';
END;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Trusted Actor Identity & Authorization Functions (Never trust user_metadata)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.current_actor_id()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_role text;
    v_claims jsonb;
    v_jwt_role text;
    v_sub text;
    v_actor_id text;
BEGIN
    v_role := pg_catalog.current_setting('role', true);
    IF v_role IN ('anon', 'PUBLIC') THEN
        RETURN NULL;
    END IF;

    v_claims := private.safe_jsonb(pg_catalog.current_setting('request.jwt.claims', true));
    v_jwt_role := coalesce(
        nullif(pg_catalog.current_setting('request.jwt.claim.role', true), ''),
        v_claims ->> 'role',
        ''
    );

    IF v_jwt_role = 'anon' THEN
        RETURN NULL;
    END IF;

    -- Require an authenticated JWT context when invoked under authenticated/authenticator roles
    IF v_role = 'authenticated' AND v_jwt_role <> 'authenticated' THEN
        RETURN NULL;
    END IF;

    v_sub := pg_catalog.btrim(
        coalesce(
            nullif(pg_catalog.current_setting('request.jwt.claim.sub', true), ''),
            v_claims ->> 'sub',
            ''
        )
    );

    IF v_sub = '' THEN
        RETURN NULL;
    END IF;

    IF v_sub ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        SELECT u.id
        INTO v_actor_id
        FROM public.users u
        WHERE (u.auth_user_id = v_sub::uuid OR u.id = v_sub)
          AND pg_catalog.upper(coalesce(u.account_status, 'ACTIVE')) = 'ACTIVE'
          AND NOT EXISTS (
              SELECT 1
              FROM public.blacklisted_users bu
              WHERE bu.user_id = u.id
                AND pg_catalog.upper(coalesce(bu.status, '')) = 'BLOCKED'
          )
        LIMIT 1;
    ELSE
        SELECT u.id
        INTO v_actor_id
        FROM public.users u
        WHERE u.id = v_sub
          AND pg_catalog.upper(coalesce(u.account_status, 'ACTIVE')) = 'ACTIVE'
          AND NOT EXISTS (
              SELECT 1
              FROM public.blacklisted_users bu
              WHERE bu.user_id = u.id
                AND pg_catalog.upper(coalesce(bu.status, '')) = 'BLOCKED'
          )
        LIMIT 1;
    END IF;

    RETURN v_actor_id;
END;
$function$;

CREATE OR REPLACE FUNCTION private.app_is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    WITH actor AS (
        SELECT private.current_actor_id() AS id
    )
    SELECT EXISTS (
        SELECT 1
        FROM actor a
        JOIN public.users u ON u.id = a.id
        WHERE u.is_owner = true
    ) OR EXISTS (
        SELECT 1
        FROM actor a
        JOIN public.user_role_assignments ura ON ura.user_id = a.id
        WHERE ura.role = 'OWNER'
    );
$function$;

CREATE OR REPLACE FUNCTION private.app_has_role(p_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_role_assignments ura
        WHERE ura.user_id = private.current_actor_id()
          AND ura.role = pg_catalog.upper(coalesce(p_role, ''))
    );
$function$;

CREATE OR REPLACE FUNCTION private.app_has_any_role(p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_role_assignments ura
        WHERE ura.user_id = private.current_actor_id()
          AND ura.role = ANY (p_roles)
    );
$function$;

CREATE OR REPLACE FUNCTION private.app_can_access_hostel(p_hostel_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor_id text;
    v_target_hostel text;
BEGIN
    v_actor_id := private.current_actor_id();
    IF v_actor_id IS NULL THEN
        RETURN false;
    END IF;

    IF private.app_is_owner() THEN
        RETURN true;
    END IF;

    v_target_hostel := private.normalize_hostel_id(p_hostel_id);
    IF v_target_hostel IS NULL THEN
        RETURN false;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.user_role_assignments ura
        WHERE ura.user_id = v_actor_id
          AND ura.role IN (
              'ADMIN',
              'STORE_MANAGER',
              'INVENTORY_MANAGER',
              'COOK',
              'FOOD_DEPARTMENT',
              'DELIVERY_PERSON'
          )
    ) THEN
        RETURN false;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.user_hostel_assignments uha
        WHERE uha.user_id = v_actor_id
          AND private.normalize_hostel_id(uha.hostel_id) = v_target_hostel
    );
END;
$function$;

CREATE OR REPLACE FUNCTION private.app_hostels_all_accessible(p_hostels jsonb)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF p_hostels IS NULL OR pg_catalog.jsonb_typeof(p_hostels) <> 'array' OR pg_catalog.jsonb_array_length(p_hostels) = 0 THEN
        RETURN true;
    END IF;
    IF private.app_is_owner() THEN
        RETURN true;
    END IF;
    RETURN NOT EXISTS (
        SELECT 1
        FROM pg_catalog.jsonb_array_elements_text(p_hostels) AS elem
        WHERE NOT private.app_can_access_hostel(elem)
    );
END;
$function$;

CREATE OR REPLACE FUNCTION private.app_hostels_any_accessible(p_hostels jsonb)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF p_hostels IS NULL OR pg_catalog.jsonb_typeof(p_hostels) <> 'array' OR pg_catalog.jsonb_array_length(p_hostels) = 0 THEN
        RETURN false;
    END IF;
    IF private.app_is_owner() THEN
        RETURN true;
    END IF;
    RETURN EXISTS (
        SELECT 1
        FROM pg_catalog.jsonb_array_elements_text(p_hostels) AS elem
        WHERE private.app_can_access_hostel(elem)
    );
END;
$function$;

-- ---------------------------------------------------------------------------
-- 4. Non-Destructive Backfill from Existing users / dob / hostels
-- ---------------------------------------------------------------------------
-- Sets normalized columns on public.users (never modifies dob, password_hash,
-- name, email, phone, or deletes any user/order/product row).
DO $$
DECLARE
    v_user record;
    v_meta jsonb;
    v_roles_arr text[];
    v_hostels_arr text[];
    v_raw_role text;
    v_mapped text;
    v_raw_hostel text;
    v_norm_hostel text;
    v_matched_hostel text;
BEGIN
    FOR v_user IN
        SELECT id, role, dob, roles, assigned_hostels, is_owner
        FROM public.users
    LOOP
        v_meta := private.safe_jsonb(v_user.dob);
        v_roles_arr := ARRAY[]::text[];
        v_hostels_arr := ARRAY[]::text[];

        IF v_user.is_owner = true THEN
            v_roles_arr := pg_catalog.array_append(v_roles_arr, 'OWNER');
        END IF;

        IF pg_catalog.jsonb_typeof(v_user.roles) = 'array' THEN
            FOR v_raw_role IN SELECT pg_catalog.jsonb_array_elements_text(v_user.roles) LOOP
                v_mapped := private.map_legacy_role(v_raw_role);
                IF v_mapped IS NOT NULL AND NOT (v_mapped = ANY (v_roles_arr)) THEN
                    v_roles_arr := pg_catalog.array_append(v_roles_arr, v_mapped);
                END IF;
            END LOOP;
        END IF;

        IF pg_catalog.jsonb_typeof(v_meta -> 'roles') = 'array' THEN
            FOR v_raw_role IN SELECT pg_catalog.jsonb_array_elements_text(v_meta -> 'roles') LOOP
                v_mapped := private.map_legacy_role(v_raw_role);
                IF v_mapped IS NOT NULL AND NOT (v_mapped = ANY (v_roles_arr)) THEN
                    v_roles_arr := pg_catalog.array_append(v_roles_arr, v_mapped);
                END IF;
            END LOOP;
        END IF;

        -- Only fall back to legacy coarse users.role when no granular role exists
        IF coalesce(pg_catalog.array_length(v_roles_arr, 1), 0) = 0 THEN
            v_mapped := coalesce(private.map_legacy_role(v_user.role), 'CUSTOMER');
            v_roles_arr := pg_catalog.array_append(v_roles_arr, v_mapped);
        END IF;

        -- Extract staff hostel assignments ONLY from assigned_hostels / assigned_hostel_id / manager_user_id
        IF pg_catalog.jsonb_typeof(v_user.assigned_hostels) = 'array' THEN
            FOR v_raw_hostel IN SELECT pg_catalog.jsonb_array_elements_text(v_user.assigned_hostels) LOOP
                v_norm_hostel := private.normalize_hostel_id(v_raw_hostel);
                IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                    v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
                END IF;
            END LOOP;
        END IF;

        IF pg_catalog.jsonb_typeof(v_meta -> 'assigned_hostels') = 'array' THEN
            FOR v_raw_hostel IN SELECT pg_catalog.jsonb_array_elements_text(v_meta -> 'assigned_hostels') LOOP
                v_norm_hostel := private.normalize_hostel_id(v_raw_hostel);
                IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                    v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
                END IF;
            END LOOP;
        END IF;

        IF nullif(pg_catalog.btrim(coalesce(v_meta ->> 'assigned_hostel_id', '')), '') IS NOT NULL THEN
            v_norm_hostel := private.normalize_hostel_id(v_meta ->> 'assigned_hostel_id');
            IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
            END IF;
        END IF;

        FOR v_raw_hostel IN SELECT h.id FROM public.hostels h WHERE h.manager_user_id = v_user.id LOOP
            IF NOT ('STORE_MANAGER' = ANY (v_roles_arr)) THEN
                v_roles_arr := pg_catalog.array_append(v_roles_arr, 'STORE_MANAGER');
            END IF;
            v_norm_hostel := private.normalize_hostel_id(v_raw_hostel);
            IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
            END IF;
        END LOOP;

        -- Sync normalized users.is_owner, users.roles, users.assigned_hostels
        UPDATE public.users u
        SET is_owner = ('OWNER' = ANY (v_roles_arr)),
            roles = pg_catalog.to_jsonb(v_roles_arr),
            assigned_hostels = pg_catalog.to_jsonb(v_hostels_arr)
        WHERE u.id = v_user.id;

        FOREACH v_mapped IN ARRAY v_roles_arr LOOP
            INSERT INTO public.user_role_assignments (user_id, role)
            VALUES (v_user.id, v_mapped)
            ON CONFLICT (user_id, role) DO NOTHING;
        END LOOP;

        FOREACH v_norm_hostel IN ARRAY v_hostels_arr LOOP
            SELECT h.id
            INTO v_matched_hostel
            FROM public.hostels h
            WHERE private.normalize_hostel_id(h.id) = v_norm_hostel
            ORDER BY CASE WHEN h.id ~ '^(BH|GH)-[0-9]+$' THEN 0 ELSE 1 END, h.id
            LIMIT 1;

            IF v_matched_hostel IS NOT NULL THEN
                INSERT INTO public.user_hostel_assignments (user_id, hostel_id)
                VALUES (v_user.id, v_matched_hostel)
                ON CONFLICT (user_id, hostel_id) DO NOTHING;
            END IF;
        END LOOP;
    END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 5. Sync & Mutation-Guard Trigger Functions (Empty search_path)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.guard_users_sensitive_mutations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    v_is_trusted_service boolean;
    v_is_owner boolean;
BEGIN
    v_is_trusted_service := (
        CURRENT_USER IN ('postgres', 'service_role', 'supabase_admin')
        OR pg_catalog.current_setting('role', true) IN ('postgres', 'service_role')
    );
    IF v_is_trusted_service THEN
        RETURN NEW;
    END IF;

    v_is_owner := private.app_is_owner();
    IF v_is_owner THEN
        RETURN NEW;
    END IF;

    -- Non-owners cannot insert arbitrary user records or modify protected RBAC/account fields
    IF TG_OP = 'INSERT' THEN
        RAISE EXCEPTION 'Direct user creation requires OWNER or backend authorization'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.roles IS DISTINCT FROM OLD.roles
       OR NEW.assigned_hostels IS DISTINCT FROM OLD.assigned_hostels
       OR NEW.is_owner IS DISTINCT FROM OLD.is_owner
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.blocked_at IS DISTINCT FROM OLD.blocked_at
       OR NEW.blocked_by IS DISTINCT FROM OLD.blocked_by
       OR NEW.block_reason IS DISTINCT FROM OLD.block_reason
       OR NEW.password_hash IS DISTINCT FROM OLD.password_hash
       OR NEW.dob IS DISTINCT FROM OLD.dob
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION 'Insufficient privileges to modify role, hostel assignments, status, or credentials'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.sync_user_rbac_after_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_meta jsonb;
    v_roles_arr text[] := ARRAY[]::text[];
    v_hostels_arr text[] := ARRAY[]::text[];
    v_raw_role text;
    v_mapped text;
    v_raw_hostel text;
    v_norm_hostel text;
    v_matched_hostel text;
BEGIN
    IF pg_catalog.pg_trigger_depth() > 1 THEN
        RETURN NULL;
    END IF;

    IF TG_OP = 'UPDATE'
       AND NEW.role IS NOT DISTINCT FROM OLD.role
       AND NEW.is_owner IS NOT DISTINCT FROM OLD.is_owner
       AND NEW.roles IS NOT DISTINCT FROM OLD.roles
       AND NEW.assigned_hostels IS NOT DISTINCT FROM OLD.assigned_hostels
       AND NEW.dob IS NOT DISTINCT FROM OLD.dob
    THEN
        RETURN NULL;
    END IF;

    v_meta := private.safe_jsonb(NEW.dob);

    IF NEW.is_owner = true THEN
        v_roles_arr := pg_catalog.array_append(v_roles_arr, 'OWNER');
    END IF;

    IF TG_OP = 'UPDATE'
       AND NEW.dob IS DISTINCT FROM OLD.dob
       AND NEW.roles IS NOT DISTINCT FROM OLD.roles
    THEN
        IF pg_catalog.jsonb_typeof(v_meta -> 'roles') = 'array' THEN
            FOR v_raw_role IN SELECT pg_catalog.jsonb_array_elements_text(v_meta -> 'roles') LOOP
                v_mapped := private.map_legacy_role(v_raw_role);
                IF v_mapped IS NOT NULL AND NOT (v_mapped = ANY (v_roles_arr)) THEN
                    v_roles_arr := pg_catalog.array_append(v_roles_arr, v_mapped);
                END IF;
            END LOOP;
        END IF;
    ELSE
        IF pg_catalog.jsonb_typeof(NEW.roles) = 'array' THEN
            FOR v_raw_role IN SELECT pg_catalog.jsonb_array_elements_text(NEW.roles) LOOP
                v_mapped := private.map_legacy_role(v_raw_role);
                IF v_mapped IS NOT NULL AND NOT (v_mapped = ANY (v_roles_arr)) THEN
                    v_roles_arr := pg_catalog.array_append(v_roles_arr, v_mapped);
                END IF;
            END LOOP;
        END IF;

        IF pg_catalog.jsonb_typeof(v_meta -> 'roles') = 'array' THEN
            FOR v_raw_role IN SELECT pg_catalog.jsonb_array_elements_text(v_meta -> 'roles') LOOP
                v_mapped := private.map_legacy_role(v_raw_role);
                IF v_mapped IS NOT NULL AND NOT (v_mapped = ANY (v_roles_arr)) THEN
                    v_roles_arr := pg_catalog.array_append(v_roles_arr, v_mapped);
                END IF;
            END LOOP;
        END IF;
    END IF;

    IF coalesce(pg_catalog.array_length(v_roles_arr, 1), 0) = 0 THEN
        v_mapped := coalesce(private.map_legacy_role(NEW.role), 'CUSTOMER');
        v_roles_arr := pg_catalog.array_append(v_roles_arr, v_mapped);
    END IF;

    DELETE FROM public.user_role_assignments
    WHERE user_id = NEW.id
      AND NOT (role = ANY (v_roles_arr));

    FOREACH v_mapped IN ARRAY v_roles_arr LOOP
        INSERT INTO public.user_role_assignments (user_id, role)
        VALUES (NEW.id, v_mapped)
        ON CONFLICT (user_id, role) DO NOTHING;
    END LOOP;

    IF TG_OP = 'UPDATE'
       AND NEW.dob IS DISTINCT FROM OLD.dob
       AND NEW.assigned_hostels IS NOT DISTINCT FROM OLD.assigned_hostels
    THEN
        IF pg_catalog.jsonb_typeof(v_meta -> 'assigned_hostels') = 'array' THEN
            FOR v_raw_hostel IN SELECT pg_catalog.jsonb_array_elements_text(v_meta -> 'assigned_hostels') LOOP
                v_norm_hostel := private.normalize_hostel_id(v_raw_hostel);
                IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                    v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
                END IF;
            END LOOP;
        END IF;

        IF nullif(pg_catalog.btrim(coalesce(v_meta ->> 'assigned_hostel_id', '')), '') IS NOT NULL THEN
            v_norm_hostel := private.normalize_hostel_id(v_meta ->> 'assigned_hostel_id');
            IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
            END IF;
        END IF;
    ELSE
        IF pg_catalog.jsonb_typeof(NEW.assigned_hostels) = 'array' THEN
            FOR v_raw_hostel IN SELECT pg_catalog.jsonb_array_elements_text(NEW.assigned_hostels) LOOP
                v_norm_hostel := private.normalize_hostel_id(v_raw_hostel);
                IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                    v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
                END IF;
            END LOOP;
        END IF;

        IF pg_catalog.jsonb_typeof(v_meta -> 'assigned_hostels') = 'array' THEN
            FOR v_raw_hostel IN SELECT pg_catalog.jsonb_array_elements_text(v_meta -> 'assigned_hostels') LOOP
                v_norm_hostel := private.normalize_hostel_id(v_raw_hostel);
                IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                    v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
                END IF;
            END LOOP;
        END IF;

        IF nullif(pg_catalog.btrim(coalesce(v_meta ->> 'assigned_hostel_id', '')), '') IS NOT NULL THEN
            v_norm_hostel := private.normalize_hostel_id(v_meta ->> 'assigned_hostel_id');
            IF v_norm_hostel IS NOT NULL AND NOT (v_norm_hostel = ANY (v_hostels_arr)) THEN
                v_hostels_arr := pg_catalog.array_append(v_hostels_arr, v_norm_hostel);
            END IF;
        END IF;
    END IF;

    DELETE FROM public.user_hostel_assignments uha
    WHERE uha.user_id = NEW.id
      AND NOT (private.normalize_hostel_id(uha.hostel_id) = ANY (v_hostels_arr))
      AND NOT EXISTS (
          SELECT 1 FROM public.hostels h
          WHERE h.id = uha.hostel_id AND h.manager_user_id = NEW.id
      );

    FOREACH v_norm_hostel IN ARRAY v_hostels_arr LOOP
        SELECT h.id
        INTO v_matched_hostel
        FROM public.hostels h
        WHERE private.normalize_hostel_id(h.id) = v_norm_hostel
        ORDER BY CASE WHEN h.id ~ '^(BH|GH)-[0-9]+$' THEN 0 ELSE 1 END, h.id
        LIMIT 1;

        IF v_matched_hostel IS NOT NULL THEN
            INSERT INTO public.user_hostel_assignments (user_id, hostel_id)
            VALUES (NEW.id, v_matched_hostel)
            ON CONFLICT (user_id, hostel_id) DO NOTHING;
        END IF;
    END LOOP;

    RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.sync_hostel_manager_rbac()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF NEW.manager_user_id IS NOT NULL THEN
        INSERT INTO public.user_role_assignments (user_id, role)
        VALUES (NEW.manager_user_id, 'STORE_MANAGER')
        ON CONFLICT (user_id, role) DO NOTHING;

        INSERT INTO public.user_hostel_assignments (user_id, hostel_id)
        VALUES (NEW.manager_user_id, NEW.id)
        ON CONFLICT (user_id, hostel_id) DO NOTHING;
    END IF;
    RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.guard_hostels_sensitive_mutations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF CURRENT_USER IN ('postgres', 'service_role', 'supabase_admin')
       OR pg_catalog.current_setting('role', true) IN ('postgres', 'service_role')
       OR private.app_is_owner()
    THEN
        RETURN NEW;
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.manager_user_id IS DISTINCT FROM OLD.manager_user_id
    THEN
        RAISE EXCEPTION 'Only OWNER may alter hostel identifiers or manager assignments'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.guard_products_sensitive_mutations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF CURRENT_USER IN ('postgres', 'service_role', 'supabase_admin')
       OR pg_catalog.current_setting('role', true) IN ('postgres', 'service_role')
       OR private.app_is_owner()
    THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.cost_price IS NOT NULL THEN
            RAISE EXCEPTION 'Only OWNER may set product internal cost_price'
                USING ERRCODE = '42501';
        END IF;
    ELSE
        IF NEW.cost_price IS DISTINCT FROM OLD.cost_price THEN
            RAISE EXCEPTION 'Only OWNER may view or modify product internal cost_price'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.guard_orders_sensitive_mutations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    v_is_trusted_service boolean;
    v_is_owner boolean;
    v_is_manager_or_admin boolean;
    v_is_cook boolean;
BEGIN
    v_is_trusted_service := (
        CURRENT_USER IN ('postgres', 'service_role', 'supabase_admin')
        OR pg_catalog.current_setting('role', true) IN ('postgres', 'service_role')
    );
    IF v_is_trusted_service THEN
        RETURN NEW;
    END IF;

    v_is_owner := private.app_is_owner();
    IF v_is_owner THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        -- Customers creating an order via client cannot forge paid state, refunds, cook assignment, or non-placed status
        IF pg_catalog.upper(coalesce(NEW.status, 'PLACED')) NOT IN ('PLACED', 'PENDING') THEN
            RAISE EXCEPTION 'Customers may only create orders in PLACED or PENDING status'
                USING ERRCODE = '42501';
        END IF;

        IF pg_catalog.upper(coalesce(NEW.payment_status, 'PENDING')) NOT IN ('PENDING', 'UNPAID') THEN
            RAISE EXCEPTION 'Customers cannot mark payments as successful or refunded'
                USING ERRCODE = '42501';
        END IF;

        IF coalesce(NEW.refund_amount, 0) <> 0 THEN
            RAISE EXCEPTION 'Customers cannot set refund_amount'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.cook_id IS NOT NULL
           OR pg_catalog.upper(coalesce(NEW.cook_acceptance_status, 'PENDING')) <> 'PENDING'
        THEN
            RAISE EXCEPTION 'Customers cannot assign cooks or bypass cook acceptance'
                USING ERRCODE = '42501';
        END IF;

        IF coalesce(NEW.subtotal, 0) <= 0
           OR coalesce(NEW.delivery_fee, 0) < 0
           OR coalesce(NEW.platform_fee, 0) < 0
           OR coalesce(NEW.tax, 0) < 0
           OR coalesce(NEW.total, 0) < coalesce(NEW.subtotal, 0)
        THEN
            RAISE EXCEPTION 'Invalid negative or zero-sum order pricing detected'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    -- UPDATE protections
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.hostel_id IS DISTINCT FROM OLD.hostel_id
       OR NEW.is_food_order IS DISTINCT FROM OLD.is_food_order
    THEN
        RAISE EXCEPTION 'Insufficient privileges to reassign order user, hostel, or order type'
            USING ERRCODE = '42501';
    END IF;

    -- Financial totals, payment statuses, and refunds are locked for non-OWNER client updates
    IF NEW.subtotal IS DISTINCT FROM OLD.subtotal
       OR NEW.delivery_fee IS DISTINCT FROM OLD.delivery_fee
       OR NEW.platform_fee IS DISTINCT FROM OLD.platform_fee
       OR NEW.tax IS DISTINCT FROM OLD.tax
       OR NEW.total IS DISTINCT FROM OLD.total
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
       OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
       OR NEW.refund_amount IS DISTINCT FROM OLD.refund_amount
    THEN
        RAISE EXCEPTION 'Only OWNER or authorized payment backend may modify order prices, payment_status, or refunds'
            USING ERRCODE = '42501';
    END IF;

    v_is_manager_or_admin := private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER']);
    IF v_is_manager_or_admin AND private.app_can_access_hostel(OLD.hostel_id) THEN
        RETURN NEW;
    END IF;

    v_is_cook := private.app_has_role('COOK');
    IF v_is_cook
       AND coalesce(OLD.is_food_order, false) = true
       AND OLD.cook_id = private.current_actor_id()
       AND private.app_can_access_hostel(OLD.hostel_id)
    THEN
        IF NEW.cook_id IS DISTINCT FROM OLD.cook_id
           OR NEW.customer_name IS DISTINCT FROM OLD.customer_name
           OR NEW.customer_phone IS DISTINCT FROM OLD.customer_phone
           OR NEW.customer_email IS DISTINCT FROM OLD.customer_email
           OR NEW.delivery_address IS DISTINCT FROM OLD.delivery_address
        THEN
            RAISE EXCEPTION 'Cook may not reassign cook_id or alter customer identity details'
                USING ERRCODE = '42501';
        END IF;

        IF pg_catalog.upper(coalesce(NEW.food_status, '')) IN ('PREPARING', 'COOKING', 'READY')
           AND pg_catalog.upper(coalesce(NEW.cook_acceptance_status, OLD.cook_acceptance_status, '')) <> 'ACCEPTED'
        THEN
            RAISE EXCEPTION 'Cook must accept order before advancing cooking status'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status
           AND pg_catalog.upper(coalesce(NEW.status, '')) IN ('DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED')
        THEN
            RAISE EXCEPTION 'Cook cannot finalize delivery or financial cancellation statuses'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    -- Customer self-update: only notes/cancellation of unaccepted/placed order
    IF OLD.user_id = private.current_actor_id() THEN
        IF NEW.cook_id IS DISTINCT FROM OLD.cook_id
           OR NEW.cook_name IS DISTINCT FROM OLD.cook_name
           OR NEW.cook_acceptance_status IS DISTINCT FROM OLD.cook_acceptance_status
           OR NEW.food_status IS DISTINCT FROM OLD.food_status
           OR NEW.prep_time_minutes IS DISTINCT FROM OLD.prep_time_minutes
           OR NEW.rider_name IS DISTINCT FROM OLD.rider_name
           OR NEW.rider_lat IS DISTINCT FROM OLD.rider_lat
           OR NEW.rider_lng IS DISTINCT FROM OLD.rider_lng
        THEN
            RAISE EXCEPTION 'Customer cannot alter cook, delivery, or fulfillment state'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status
           AND NOT (
               pg_catalog.upper(coalesce(OLD.status, '')) IN ('PLACED', 'PENDING')
               AND pg_catalog.upper(coalesce(NEW.status, '')) = 'CANCELLED'
           )
        THEN
            RAISE EXCEPTION 'Customer cannot advance order fulfillment status'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Unauthorized order mutation'
        USING ERRCODE = '42501';
END;
$function$;

CREATE OR REPLACE FUNCTION private.guard_order_items_pricing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    v_catalog_price numeric;
BEGIN
    IF CURRENT_USER IN ('postgres', 'service_role', 'supabase_admin')
       OR pg_catalog.current_setting('role', true) IN ('postgres', 'service_role')
       OR private.app_is_owner()
    THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'Only OWNER or backend may modify committed order items'
            USING ERRCODE = '42501';
    END IF;

    IF coalesce(NEW.quantity, 0) <= 0 OR NEW.product_id IS NULL THEN
        RAISE EXCEPTION 'Valid product_id and positive quantity required'
            USING ERRCODE = '42501';
    END IF;

    SELECT p.price
    INTO v_catalog_price
    FROM public.products p
    WHERE p.id = NEW.product_id;

    IF v_catalog_price IS NULL THEN
        RAISE EXCEPTION 'Referenced product does not exist'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.unit_price IS DISTINCT FROM v_catalog_price THEN
        RAISE EXCEPTION 'Order item unit_price must match authoritative catalog price'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.guard_app_availability_mutations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF CURRENT_USER IN ('postgres', 'service_role', 'supabase_admin')
       OR pg_catalog.current_setting('role', true) IN ('postgres', 'service_role')
       OR private.app_is_owner()
    THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.profit_locked IS DISTINCT FROM OLD.profit_locked THEN
        RAISE EXCEPTION 'Only OWNER may alter profit_locked state'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS "01_guard_users_sensitive_mutations" ON public.users;
CREATE TRIGGER "01_guard_users_sensitive_mutations"
    BEFORE INSERT OR UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION private.guard_users_sensitive_mutations();

DROP TRIGGER IF EXISTS "99_sync_users_rbac_tables" ON public.users;
CREATE TRIGGER "99_sync_users_rbac_tables"
    AFTER INSERT OR UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION private.sync_user_rbac_after_write();

DROP TRIGGER IF EXISTS "01_guard_hostels_sensitive_mutations" ON public.hostels;
CREATE TRIGGER "01_guard_hostels_sensitive_mutations"
    BEFORE UPDATE ON public.hostels
    FOR EACH ROW EXECUTE FUNCTION private.guard_hostels_sensitive_mutations();

DROP TRIGGER IF EXISTS "99_sync_hostel_manager_rbac" ON public.hostels;
CREATE TRIGGER "99_sync_hostel_manager_rbac"
    AFTER INSERT OR UPDATE OF manager_user_id ON public.hostels
    FOR EACH ROW EXECUTE FUNCTION private.sync_hostel_manager_rbac();

DROP TRIGGER IF EXISTS "01_guard_products_sensitive_mutations" ON public.products;
CREATE TRIGGER "01_guard_products_sensitive_mutations"
    BEFORE INSERT OR UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION private.guard_products_sensitive_mutations();

DROP TRIGGER IF EXISTS "01_guard_orders_sensitive_mutations" ON public.orders;
CREATE TRIGGER "01_guard_orders_sensitive_mutations"
    BEFORE INSERT OR UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION private.guard_orders_sensitive_mutations();

DROP TRIGGER IF EXISTS "01_guard_order_items_pricing" ON public.order_items;
CREATE TRIGGER "01_guard_order_items_pricing"
    BEFORE INSERT OR UPDATE ON public.order_items
    FOR EACH ROW EXECUTE FUNCTION private.guard_order_items_pricing();

DROP TRIGGER IF EXISTS "01_guard_app_availability_mutations" ON public.app_availability;
CREATE TRIGGER "01_guard_app_availability_mutations"
    BEFORE INSERT OR UPDATE ON public.app_availability
    FOR EACH ROW EXECUTE FUNCTION private.guard_app_availability_mutations();

-- ---------------------------------------------------------------------------
-- 6. Harden Existing & New Public Security Definer Functions (Empty search_path)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_and_increment_rate_limit(
    p_key text,
    p_window_seconds integer,
    p_max_hits integer,
    p_lock_seconds integer DEFAULT 0
)
RETURNS TABLE(
    allowed boolean,
    hits integer,
    retry_after_seconds integer,
    blocked_until timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_now timestamptz := pg_catalog.clock_timestamp();
    v_window interval := pg_catalog.make_interval(secs => greatest(1, coalesce(p_window_seconds, 60)));
    v_lock interval := pg_catalog.make_interval(secs => greatest(0, coalesce(p_lock_seconds, 0)));
    v_hits integer;
    v_window_start timestamptz;
    v_blocked timestamptz;
BEGIN
    IF nullif(pg_catalog.btrim(coalesce(p_key, '')), '') IS NULL THEN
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
            greatest(1, pg_catalog.ceil(EXTRACT(EPOCH FROM (v_blocked - v_now)))::integer),
            v_blocked;
        RETURN;
    END IF;

    IF v_hits > p_max_hits THEN
        RETURN QUERY SELECT
            FALSE,
            v_hits,
            greatest(1, pg_catalog.ceil(EXTRACT(EPOCH FROM ((v_window_start + v_window) - v_now)))::integer),
            v_blocked;
        RETURN;
    END IF;

    RETURN QUERY SELECT TRUE, v_hits, 0, v_blocked;
END;
$function$;

CREATE OR REPLACE FUNCTION private.get_owner_product_costs()
RETURNS TABLE(
    product_id text,
    hostel_id text,
    name text,
    price numeric,
    mrp numeric,
    cost_price numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_role text := pg_catalog.current_setting('role', true);
BEGIN
    IF NOT (
        v_role IN ('service_role', 'supabase_admin')
        OR (v_role IN ('none', 'postgres') AND SESSION_USER IN ('postgres', 'supabase_admin'))
        OR private.app_is_owner()
    ) THEN
        RAISE EXCEPTION 'Only OWNER may access internal product cost pricing'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT p.id, p.hostel_id, p.name, p.price, p.mrp, p.cost_price
    FROM public.products p
    ORDER BY p.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_rbac_profile()
RETURNS TABLE(
    actor_id text,
    is_owner boolean,
    roles text[],
    assigned_hostels text[]
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    v_actor text;
BEGIN
    v_actor := private.current_actor_id();
    IF v_actor IS NULL THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        v_actor,
        private.app_is_owner(),
        coalesce(
            (SELECT pg_catalog.array_agg(ura.role ORDER BY ura.role)
             FROM public.user_role_assignments ura
             WHERE ura.user_id = v_actor),
            ARRAY[]::text[]
        ),
        coalesce(
            (SELECT pg_catalog.array_agg(uha.hostel_id ORDER BY uha.hostel_id)
             FROM public.user_hostel_assignments uha
             WHERE uha.user_id = v_actor),
            ARRAY[]::text[]
        );
END;
$function$;

-- ---------------------------------------------------------------------------
-- 7. Least-Privilege Schema, Table, Column, Sequence & Function Grants
-- ---------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA private TO service_role;

-- Authenticated function execution (explicitly denied to PUBLIC & anon)
GRANT EXECUTE ON FUNCTION private.safe_jsonb(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.normalize_hostel_id(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.map_legacy_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.extract_hostel_from_availability_id(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.availability_key_tier(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_actor_id() TO authenticated;
GRANT EXECUTE ON FUNCTION private.app_is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION private.app_has_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.app_has_any_role(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.app_can_access_hostel(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.app_hostels_all_accessible(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION private.app_hostels_any_accessible(jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION private.get_owner_product_costs() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_rbac_profile() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(text, integer, integer, integer) TO service_role;

-- public.users: NEVER expose password_hash or dob (which contains MFA/recovery hashes) to authenticated!
GRANT SELECT (
    id, name, email, phone, role, account_status,
    blocked_at, blocked_by, block_reason, created_at,
    roles, assigned_hostels, is_owner, last_login_at, auth_user_id
) ON public.users TO authenticated;
GRANT UPDATE (
    name, phone, role, account_status,
    blocked_at, blocked_by, block_reason,
    roles, assigned_hostels, is_owner, last_login_at
) ON public.users TO authenticated;
GRANT DELETE ON public.users TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_role_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_hostel_assignments TO authenticated;

-- public.hostels: hide manager_user_id from non-owner authenticated clients
GRANT SELECT (id, name, status, created_at, updated_at) ON public.hostels TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.hostels TO authenticated;

-- public.products: revoke SELECT on cost_price from authenticated & anon!
-- Owners read costs exclusively through private.get_owner_product_costs().
GRANT SELECT (
    id, hostel_id, name, category, subcategory, price, mrp,
    unit, size, image_url, image_alt, tags, in_stock, bestseller,
    is_new, created_at, version, updated_at, prep_time_minutes, assigned_hostels
) ON public.products TO authenticated;
GRANT INSERT (
    id, hostel_id, name, category, subcategory, price, mrp, cost_price,
    unit, size, image_url, image_alt, tags, in_stock, bestseller,
    is_new, created_at, version, updated_at, prep_time_minutes, assigned_hostels
) ON public.products TO authenticated;
GRANT UPDATE (
    hostel_id, name, category, subcategory, price, mrp, cost_price,
    unit, size, image_url, image_alt, tags, in_stock, bestseller,
    is_new, version, updated_at, prep_time_minutes, assigned_hostels
) ON public.products TO authenticated;
GRANT DELETE ON public.products TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_availability TO authenticated;
GRANT SELECT, DELETE ON public.audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blacklisted_users TO authenticated;

-- Internal backend-only tables: ZERO grants for anon OR authenticated
-- (auth_otp_challenges, revoked_tokens, security_rate_limits)

-- ---------------------------------------------------------------------------
-- 8. Enable RLS & Replace Legacy Blanket Policies With Granular Per-Action RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_hostel_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hostels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blacklisted_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revoked_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_rate_limits ENABLE ROW LEVEL SECURITY;

-- Drop legacy blanket deny policies from 20261127 / 20261206
DO $$
DECLARE
    v_tbl text;
BEGIN
    FOREACH v_tbl IN ARRAY ARRAY[
        'users',
        'user_role_assignments',
        'user_hostel_assignments',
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
        EXECUTE pg_catalog.format('DROP POLICY IF EXISTS deny_direct_client_access ON public.%I;', v_tbl);
        EXECUTE pg_catalog.format('DROP POLICY IF EXISTS anon_deny_all ON public.%I;', v_tbl);
    END LOOP;
END
$$;

-- Mandatory RESTRICTIVE deny-all for anon across EVERY exposed table
DO $$
DECLARE
    v_tbl text;
BEGIN
    FOREACH v_tbl IN ARRAY ARRAY[
        'users',
        'user_role_assignments',
        'user_hostel_assignments',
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
        EXECUTE pg_catalog.format(
            'CREATE POLICY anon_deny_all ON public.%I AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);',
            v_tbl
        );
    END LOOP;
END
$$;

-- [Table 1] public.users
CREATE POLICY users_select_policy ON public.users
    FOR SELECT TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR id = (SELECT private.current_actor_id())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER']))
            AND (
                EXISTS (
                    SELECT 1
                    FROM public.user_hostel_assignments uha
                    WHERE uha.user_id = public.users.id
                      AND private.app_can_access_hostel(uha.hostel_id)
                )
                OR EXISTS (
                    SELECT 1
                    FROM public.orders o
                    WHERE o.user_id = public.users.id
                      AND private.app_can_access_hostel(o.hostel_id)
                )
            )
        )
    );

CREATE POLICY users_insert_policy ON public.users
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY users_update_policy ON public.users
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR id = (SELECT private.current_actor_id())
    )
    WITH CHECK (
        (SELECT private.app_is_owner())
        OR id = (SELECT private.current_actor_id())
    );

CREATE POLICY users_delete_policy ON public.users
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Table 2] public.user_role_assignments
CREATE POLICY user_roles_select_policy ON public.user_role_assignments
    FOR SELECT TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR user_id = (SELECT private.current_actor_id())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER']))
            AND EXISTS (
                SELECT 1
                FROM public.user_hostel_assignments uha
                WHERE uha.user_id = public.user_role_assignments.user_id
                  AND private.app_can_access_hostel(uha.hostel_id)
            )
        )
    );

CREATE POLICY user_roles_insert_policy ON public.user_role_assignments
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY user_roles_update_policy ON public.user_role_assignments
    FOR UPDATE TO authenticated
    USING ((SELECT private.app_is_owner()))
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY user_roles_delete_policy ON public.user_role_assignments
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Table 3] public.user_hostel_assignments
CREATE POLICY user_hostels_select_policy ON public.user_hostel_assignments
    FOR SELECT TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR user_id = (SELECT private.current_actor_id())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER']))
            AND private.app_can_access_hostel(hostel_id)
        )
    );

CREATE POLICY user_hostels_insert_policy ON public.user_hostel_assignments
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY user_hostels_update_policy ON public.user_hostel_assignments
    FOR UPDATE TO authenticated
    USING ((SELECT private.app_is_owner()))
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY user_hostels_delete_policy ON public.user_hostel_assignments
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Table 4] public.hostels
CREATE POLICY hostels_select_policy ON public.hostels
    FOR SELECT TO authenticated
    USING (
        (SELECT private.current_actor_id()) IS NOT NULL
        AND (
            (SELECT private.app_is_owner())
            OR private.app_can_access_hostel(id)
            OR (
                (SELECT private.app_has_role('CUSTOMER'))
                AND pg_catalog.upper(coalesce(status, '')) = 'ACTIVE'
            )
        )
    );

CREATE POLICY hostels_insert_policy ON public.hostels
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY hostels_update_policy ON public.hostels
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER']))
            AND private.app_can_access_hostel(id)
        )
    )
    WITH CHECK (
        (SELECT private.app_is_owner())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER']))
            AND private.app_can_access_hostel(id)
        )
    );

CREATE POLICY hostels_delete_policy ON public.hostels
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Table 5] public.products
CREATE POLICY products_select_policy ON public.products
    FOR SELECT TO authenticated
    USING (
        (SELECT private.current_actor_id()) IS NOT NULL
        AND (
            (SELECT private.app_is_owner())
            OR (SELECT private.app_has_role('CUSTOMER'))
            OR private.app_can_access_hostel(hostel_id)
            OR private.app_hostels_any_accessible(assigned_hostels)
        )
    );

CREATE POLICY products_insert_policy ON public.products
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.app_is_owner())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER', 'INVENTORY_MANAGER']))
            AND private.app_can_access_hostel(hostel_id)
            AND private.app_hostels_all_accessible(assigned_hostels)
        )
    );

CREATE POLICY products_update_policy ON public.products
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER', 'INVENTORY_MANAGER']))
            AND private.app_can_access_hostel(hostel_id)
            AND private.app_hostels_all_accessible(assigned_hostels)
        )
    )
    WITH CHECK (
        (SELECT private.app_is_owner())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER', 'INVENTORY_MANAGER']))
            AND private.app_can_access_hostel(hostel_id)
            AND private.app_hostels_all_accessible(assigned_hostels)
        )
    );

CREATE POLICY products_delete_policy ON public.products
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Table 6] public.cart_items
CREATE POLICY cart_items_select_policy ON public.cart_items
    FOR SELECT TO authenticated
    USING (
        user_id = (SELECT private.current_actor_id())
        OR (SELECT private.app_is_owner())
    );

CREATE POLICY cart_items_insert_policy ON public.cart_items
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = (SELECT private.current_actor_id())
        AND quantity > 0
    );

CREATE POLICY cart_items_update_policy ON public.cart_items
    FOR UPDATE TO authenticated
    USING (user_id = (SELECT private.current_actor_id()))
    WITH CHECK (
        user_id = (SELECT private.current_actor_id())
        AND quantity > 0
    );

CREATE POLICY cart_items_delete_policy ON public.cart_items
    FOR DELETE TO authenticated
    USING (
        user_id = (SELECT private.current_actor_id())
        OR (SELECT private.app_is_owner())
    );

-- [Table 7] public.orders
CREATE POLICY orders_select_policy ON public.orders
    FOR SELECT TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR user_id = (SELECT private.current_actor_id())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER', 'DELIVERY_PERSON']))
            AND private.app_can_access_hostel(hostel_id)
        )
        OR (
            (SELECT private.app_has_role('COOK'))
            AND coalesce(is_food_order, false) = true
            AND cook_id = (SELECT private.current_actor_id())
            AND private.app_can_access_hostel(hostel_id)
        )
    );

CREATE POLICY orders_insert_policy ON public.orders
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.app_is_owner())
        OR (
            (SELECT private.current_actor_id()) IS NOT NULL
            AND user_id = (SELECT private.current_actor_id())
        )
    );

CREATE POLICY orders_update_policy ON public.orders
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR user_id = (SELECT private.current_actor_id())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER']))
            AND private.app_can_access_hostel(hostel_id)
        )
        OR (
            (SELECT private.app_has_role('COOK'))
            AND coalesce(is_food_order, false) = true
            AND cook_id = (SELECT private.current_actor_id())
            AND private.app_can_access_hostel(hostel_id)
        )
    )
    WITH CHECK (
        (SELECT private.app_is_owner())
        OR user_id = (SELECT private.current_actor_id())
        OR (
            (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER']))
            AND private.app_can_access_hostel(hostel_id)
        )
        OR (
            (SELECT private.app_has_role('COOK'))
            AND coalesce(is_food_order, false) = true
            AND cook_id = (SELECT private.current_actor_id())
            AND private.app_can_access_hostel(hostel_id)
        )
    );

CREATE POLICY orders_delete_policy ON public.orders
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Table 8] public.order_items
-- Delegates ownership/hostel/cook scope safely via RLS-protected orders table lookup
CREATE POLICY order_items_select_policy ON public.order_items
    FOR SELECT TO authenticated
    USING (
        (SELECT private.app_is_owner())
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = public.order_items.order_id
        )
    );

CREATE POLICY order_items_insert_policy ON public.order_items
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.app_is_owner())
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = public.order_items.order_id
              AND o.user_id = (SELECT private.current_actor_id())
              AND pg_catalog.upper(coalesce(o.status, 'PLACED')) IN ('PLACED', 'PENDING')
        )
    );

CREATE POLICY order_items_update_policy ON public.order_items
    FOR UPDATE TO authenticated
    USING ((SELECT private.app_is_owner()))
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY order_items_delete_policy ON public.order_items
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Table 9] public.app_availability
CREATE POLICY app_availability_select_policy ON public.app_availability
    FOR SELECT TO authenticated
    USING (
        (SELECT private.current_actor_id()) IS NOT NULL
        AND private.availability_key_tier(id) <> 'INTERNAL_SECURITY'
        AND (
            private.availability_key_tier(id) = 'STOREFRONT_PUBLIC_READ'
            OR (SELECT private.app_is_owner())
            OR (
                private.availability_key_tier(id) = 'HOSTEL_INVENTORY_OR_STORE'
                AND (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER', 'INVENTORY_MANAGER']))
                AND private.app_can_access_hostel(private.extract_hostel_from_availability_id(id))
            )
        )
    );

CREATE POLICY app_availability_insert_policy ON public.app_availability
    FOR INSERT TO authenticated
    WITH CHECK (
        private.availability_key_tier(id) <> 'INTERNAL_SECURITY'
        AND (
            (SELECT private.app_is_owner())
            OR (
                private.availability_key_tier(id) = 'HOSTEL_INVENTORY_OR_STORE'
                AND (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER', 'INVENTORY_MANAGER']))
                AND private.app_can_access_hostel(private.extract_hostel_from_availability_id(id))
            )
        )
    );

CREATE POLICY app_availability_update_policy ON public.app_availability
    FOR UPDATE TO authenticated
    USING (
        private.availability_key_tier(id) <> 'INTERNAL_SECURITY'
        AND (
            (SELECT private.app_is_owner())
            OR (
                private.availability_key_tier(id) = 'HOSTEL_INVENTORY_OR_STORE'
                AND (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER', 'INVENTORY_MANAGER']))
                AND private.app_can_access_hostel(private.extract_hostel_from_availability_id(id))
            )
        )
    )
    WITH CHECK (
        private.availability_key_tier(id) <> 'INTERNAL_SECURITY'
        AND (
            (SELECT private.app_is_owner())
            OR (
                private.availability_key_tier(id) = 'HOSTEL_INVENTORY_OR_STORE'
                AND (SELECT private.app_has_any_role(ARRAY['ADMIN', 'STORE_MANAGER', 'INVENTORY_MANAGER']))
                AND private.app_can_access_hostel(private.extract_hostel_from_availability_id(id))
            )
        )
    );

CREATE POLICY app_availability_delete_policy ON public.app_availability
    FOR DELETE TO authenticated
    USING (
        private.availability_key_tier(id) <> 'INTERNAL_SECURITY'
        AND (SELECT private.app_is_owner())
    );

-- [Table 10] public.audit_logs (OWNER read/delete only; append-only via backend service_role)
CREATE POLICY audit_logs_select_policy ON public.audit_logs
    FOR SELECT TO authenticated
    USING ((SELECT private.app_is_owner()));

CREATE POLICY audit_logs_insert_policy ON public.audit_logs
    FOR INSERT TO authenticated
    WITH CHECK (false);

CREATE POLICY audit_logs_update_policy ON public.audit_logs
    FOR UPDATE TO authenticated
    USING (false)
    WITH CHECK (false);

CREATE POLICY audit_logs_delete_policy ON public.audit_logs
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Table 11] public.blacklisted_users (OWNER only)
CREATE POLICY blacklisted_users_select_policy ON public.blacklisted_users
    FOR SELECT TO authenticated
    USING ((SELECT private.app_is_owner()));

CREATE POLICY blacklisted_users_insert_policy ON public.blacklisted_users
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY blacklisted_users_update_policy ON public.blacklisted_users
    FOR UPDATE TO authenticated
    USING ((SELECT private.app_is_owner()))
    WITH CHECK ((SELECT private.app_is_owner()));

CREATE POLICY blacklisted_users_delete_policy ON public.blacklisted_users
    FOR DELETE TO authenticated
    USING ((SELECT private.app_is_owner()));

-- [Tables 12-14] Internal backend security tables (auth_otp_challenges, revoked_tokens, security_rate_limits)
DO $$
DECLARE
    v_tbl text;
BEGIN
    FOREACH v_tbl IN ARRAY ARRAY['auth_otp_challenges', 'revoked_tokens', 'security_rate_limits'] LOOP
        EXECUTE pg_catalog.format(
            'CREATE POLICY %I_auth_deny_select ON public.%I FOR SELECT TO authenticated USING (false);',
            v_tbl, v_tbl
        );
        EXECUTE pg_catalog.format(
            'CREATE POLICY %I_auth_deny_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (false);',
            v_tbl, v_tbl
        );
        EXECUTE pg_catalog.format(
            'CREATE POLICY %I_auth_deny_update ON public.%I FOR UPDATE TO authenticated USING (false) WITH CHECK (false);',
            v_tbl, v_tbl
        );
        EXECUTE pg_catalog.format(
            'CREATE POLICY %I_auth_deny_delete ON public.%I FOR DELETE TO authenticated USING (false);',
            v_tbl, v_tbl
        );
    END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 9. Default Privilege Lockdown (Prevent future tables/functions from leaking)
-- ---------------------------------------------------------------------------
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT ALL ON FUNCTIONS TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
    REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
    REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
    REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
    GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
    GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
    GRANT ALL ON FUNCTIONS TO service_role;

DO $$
BEGIN
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'Note: supabase_admin pg_default_acl requires superuser; run in Supabase SQL Editor if superuser lockdown needed.';
END
$$;

COMMIT;
