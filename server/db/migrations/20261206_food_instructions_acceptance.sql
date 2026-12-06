-- ============================================================================
-- LPUQuick Instant Food Enhancement Migration
-- Target Supabase Project: vltnqvktdlpcltndmmwl
-- Purpose:
--   1. Persist untruncated customer cooking & delivery instructions and
--      customer recommendations directly on public.orders for Instant Food.
--   2. Persist cook acceptance & rejection lifecycle metadata safely.
-- Status: NON-DESTRUCTIVE & IDEMPOTENT. Preserves ALL existing orders & rows.
-- ============================================================================

BEGIN;

-- 1. Special instructions, recommendations & Instant Food workflow columns
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS special_instructions TEXT DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS recommendations TEXT DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS is_food_order BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS food_status TEXT DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS prep_time_minutes INTEGER DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cook_id TEXT DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cook_name TEXT DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cook_acceptance_status TEXT DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cook_accepted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cook_assigned_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cooking_started_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS ready_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cook_rejected_by TEXT DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cook_rejection_reason TEXT DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cook_rejected_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS rejected_cooks JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status_history JSONB DEFAULT '[]'::jsonb;

-- 2. Helpful indexes for Cook Terminal & Admin Food Dashboard queries
CREATE INDEX IF NOT EXISTS idx_orders_is_food_order ON public.orders(is_food_order) WHERE is_food_order = TRUE;
CREATE INDEX IF NOT EXISTS idx_orders_food_cook_id ON public.orders(cook_id) WHERE cook_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_food_status ON public.orders(food_status) WHERE food_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_cook_acceptance ON public.orders(cook_acceptance_status) WHERE cook_acceptance_status IS NOT NULL;

COMMIT;
