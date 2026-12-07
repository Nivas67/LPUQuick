-- =============================================================================
-- LPUQuick PostgreSQL pgTAP Comprehensive RLS & Isolation Verification Suite
--
-- Runs ALL 70 assertions across 10 security test scenarios inside a clean
-- rollback-only transaction (ZERO persisted test rows; ZERO production deletes).
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT * FROM extensions.no_plan();

-- ---------------------------------------------------------------------------
-- 1. Synthetic Test Fixtures (Rolled back at end of transaction)
-- ---------------------------------------------------------------------------
INSERT INTO public.users (id, name, email, phone, password_hash, role, account_status, is_owner)
VALUES
    ('rls_t_owner',        'Test Owner',        'rls_owner@example.test',        '9900000001', '$2b$10$dummyhash', 'admin',   'ACTIVE', true),
    ('rls_t_admin_gh1',    'Test Admin GH1',    'rls_admin_gh1@example.test',    '9900000002', '$2b$10$dummyhash', 'admin',   'ACTIVE', false),
    ('rls_t_mgr_gh12',     'Test Mgr GH12',     'rls_mgr_gh12@example.test',     '9900000003', '$2b$10$dummyhash', 'admin',   'ACTIVE', false),
    ('rls_t_cook_gh1_a',   'Test Cook GH1 A',   'rls_cook_gh1_a@example.test',   '9900000004', '$2b$10$dummyhash', 'admin',   'ACTIVE', false),
    ('rls_t_cook_gh1_b',   'Test Cook GH1 B',   'rls_cook_gh1_b@example.test',   '9900000005', '$2b$10$dummyhash', 'admin',   'ACTIVE', false),
    ('rls_t_cust_1',       'Test Customer 1',   'rls_cust_1@example.test',       '9900000006', '$2b$10$dummyhash', 'student', 'ACTIVE', false),
    ('rls_t_cust_2',       'Test Customer 2',   'rls_cust_2@example.test',       '9900000007', '$2b$10$dummyhash', 'student', 'ACTIVE', false),
    ('rls_t_cust_blocked', 'Test Blocked Cust', 'rls_cust_blocked@example.test', '9900000008', '$2b$10$dummyhash', 'student', 'BLOCKED', false);

DELETE FROM public.user_role_assignments WHERE user_id LIKE 'rls_t_%';
INSERT INTO public.user_role_assignments (user_id, role) VALUES
    ('rls_t_owner',        'OWNER'),
    ('rls_t_admin_gh1',    'ADMIN'),
    ('rls_t_mgr_gh12',     'STORE_MANAGER'),
    ('rls_t_mgr_gh12',     'INVENTORY_MANAGER'),
    ('rls_t_cook_gh1_a',   'COOK'),
    ('rls_t_cook_gh1_b',   'COOK'),
    ('rls_t_cust_1',       'CUSTOMER'),
    ('rls_t_cust_2',       'CUSTOMER'),
    ('rls_t_cust_blocked', 'CUSTOMER');

DELETE FROM public.user_hostel_assignments WHERE user_id LIKE 'rls_t_%';
INSERT INTO public.user_hostel_assignments (user_id, hostel_id) VALUES
    ('rls_t_admin_gh1',  'GH-1'),
    ('rls_t_mgr_gh12',   'GH-1'),
    ('rls_t_mgr_gh12',   'GH-2'),
    ('rls_t_cook_gh1_a', 'GH-1'),
    ('rls_t_cook_gh1_b', 'GH-1');

INSERT INTO public.products (id, hostel_id, name, category, price, mrp, cost_price, in_stock, version, updated_at)
VALUES
    ('rls_t_prod_gh1',  'GH-1',  'Test Snack GH1',  'Snacks', 100, 110, 62, true, 1, now()),
    ('rls_t_prod_gh2',  'GH-2',  'Test Snack GH2',  'Snacks', 120, 130, 75, true, 1, now()),
    ('rls_t_prod_gh3',  'GH-3',  'Test Snack GH3',  'Snacks', 140, 150, 88, true, 1, now()),
    ('rls_t_prod_bh13', 'BH-13', 'Test Snack BH13', 'Snacks', 160, 170, 99, true, 1, now());

INSERT INTO public.cart_items (id, user_id, product_id, hostel_id, quantity)
VALUES
    ('rls_t_cart_c1', 'rls_t_cust_1', 'rls_t_prod_gh1',  'GH-1',  2),
    ('rls_t_cart_c2', 'rls_t_cust_2', 'rls_t_prod_bh13', 'BH-13', 1);

INSERT INTO public.orders (
    id, hostel_id, user_id, customer_name, customer_phone, status,
    subtotal, delivery_fee, platform_fee, tax, total, payment_method, payment_status,
    is_food_order, food_status, cook_id, cook_acceptance_status, refund_amount
) VALUES
    ('rls_t_ord_c1_gh1',  'GH-1',  'rls_t_cust_1', 'Test Customer 1', '9900000006', 'PLACED', 100, 10, 5, 0, 115, 'Cash', 'PENDING', false, null,                 null,               null,      0),
    ('rls_t_ord_c2_gh3',  'GH-3',  'rls_t_cust_2', 'Test Customer 2', '9900000007', 'PLACED', 140, 10, 5, 0, 155, 'Cash', 'PENDING', false, null,                 null,               null,      0),
    ('rls_t_ord_c2_bh13', 'BH-13', 'rls_t_cust_2', 'Test Customer 2', '9900000007', 'PLACED', 160, 10, 5, 0, 175, 'Cash', 'PENDING', false, null,                 null,               null,      0),
    ('rls_t_food_cook_a', 'GH-1',  'rls_t_cust_1', 'Test Customer 1', '9900000006', 'PLACED', 100, 10, 5, 0, 115, 'UPI',  'PAID',    true,  'PENDING_ACCEPTANCE', 'rls_t_cook_gh1_a', 'PENDING', 0),
    ('rls_t_food_cook_b', 'GH-1',  'rls_t_cust_2', 'Test Customer 2', '9900000007', 'PLACED', 100, 10, 5, 0, 115, 'UPI',  'PAID',    true,  'PENDING_ACCEPTANCE', 'rls_t_cook_gh1_b', 'PENDING', 0);

INSERT INTO public.order_items (id, order_id, product_id, quantity, unit_price) VALUES
    ('rls_t_oi_c1',    'rls_t_ord_c1_gh1',  'rls_t_prod_gh1', 1, 100),
    ('rls_t_oi_c2',    'rls_t_ord_c2_gh3',  'rls_t_prod_gh3', 1, 140),
    ('rls_t_oi_cooka', 'rls_t_food_cook_a', 'rls_t_prod_gh1', 1, 100);

INSERT INTO public.app_availability (id, is_locked, lock_type, message, profit_locked, created_by)
VALUES
    ('inventory_GH_1',      false, 'NONE', '{"test":"gh1"}',            false, 'rls_t_owner'),
    ('inventory_GH_3',      false, 'NONE', '{"test":"gh3"}',            false, 'rls_t_owner'),
    ('inventory_BH_13',     false, 'NONE', '{"test":"bh13"}',           false, 'rls_t_owner'),
    ('partner_investments', false, 'NONE', '{"test":"secret_partner"}', true,  'rls_t_owner')
ON CONFLICT (id) DO NOTHING;

-- 1. Anonymous (anon) Access Denied
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; SELECT id FROM public.users LIMIT 1; $q$, '42501', NULL, '1. [anon] SELECT public.users denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; SELECT id FROM public.orders LIMIT 1; $q$, '42501', NULL, '2. [anon] SELECT public.orders denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; SELECT id FROM public.products LIMIT 1; $q$, '42501', NULL, '3. [anon] SELECT public.products denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; SELECT id FROM public.app_availability LIMIT 1; $q$, '42501', NULL, '4. [anon] SELECT public.app_availability denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; SELECT id FROM public.audit_logs LIMIT 1; $q$, '42501', NULL, '5. [anon] SELECT public.audit_logs denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; SELECT phone FROM public.auth_otp_challenges LIMIT 1; $q$, '42501', NULL, '6. [anon] SELECT public.auth_otp_challenges denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; INSERT INTO public.orders (id, hostel_id, user_id, status, subtotal, delivery_fee, platform_fee, tax, total) VALUES ('rls_t_bad_anon', 'GH-1', 'rls_t_cust_1', 'PLACED', 100, 0, 0, 0, 100); $q$, '42501', NULL, '7. [anon] INSERT public.orders denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; UPDATE public.products SET price = 1 WHERE id = 'rls_t_prod_gh1'; $q$, '42501', NULL, '8. [anon] UPDATE public.products denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; DELETE FROM public.orders WHERE id = 'rls_t_ord_c1_gh1'; $q$, '42501', NULL, '9. [anon] DELETE public.orders denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE anon; SELECT * FROM private.get_owner_product_costs(); $q$, '42501', NULL, '10. [anon] EXECUTE private.get_owner_product_costs denied'); RESET ROLE;

-- 2 & 3. Authenticated Customer & Cross-Customer Isolation + JWT metadata spoof immunity
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', 'rls_t_cust_1', true);
SELECT set_config('request.jwt.claims', '{"sub":"rls_t_cust_1","role":"authenticated","user_metadata":{"role":"owner","is_owner":true,"assigned_hostels":["GH-1","GH-3","BH-13"]}}', true);

SELECT extensions.is(private.app_is_owner(), false, '11. [cust_1] spoofed JWT user_metadata.is_owner ignored');
SELECT extensions.is((SELECT count(*)::int FROM public.users WHERE id = 'rls_t_cust_1'), 1, '12. [cust_1] can SELECT own profile');
SELECT extensions.is((SELECT count(*)::int FROM public.users WHERE id = 'rls_t_cust_2'), 0, '13. [cust_1] CANNOT SELECT cust_2 profile');
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id LIKE 'rls_t_%'), 1, '14. [cust_1] sees ONLY own order');
SELECT extensions.is((SELECT count(*)::int FROM public.order_items WHERE order_id = 'rls_t_ord_c2_gh3'), 0, '15. [cust_1] CANNOT SELECT cust_2 order_items');
SELECT extensions.is((SELECT count(*)::int FROM public.cart_items WHERE id LIKE 'rls_t_%'), 1, '16. [cust_1] sees ONLY own cart item');
SELECT extensions.is((SELECT count(*)::int FROM public.audit_logs), 0, '17. [cust_1] CANNOT read audit_logs');
SELECT extensions.is((SELECT count(*)::int FROM public.blacklisted_users), 0, '18. [cust_1] CANNOT read blacklisted_users');
SELECT extensions.is((SELECT count(*)::int FROM public.app_availability WHERE id IN ('inventory_GH_1', 'partner_investments', 'financial_security')), 0, '19. [cust_1] CANNOT read inventory, partner investments, or internal security');

UPDATE public.cart_items SET quantity = 3 WHERE id = 'rls_t_cart_c1';
SELECT extensions.is((SELECT quantity FROM public.cart_items WHERE id = 'rls_t_cart_c1'), 3, '20. [cust_1] can UPDATE own cart_items');

INSERT INTO public.orders (id, hostel_id, user_id, status, subtotal, delivery_fee, platform_fee, tax, total, payment_status)
VALUES ('rls_t_valid_c1_ord', 'GH-1', 'rls_t_cust_1', 'PLACED', 100, 10, 0, 0, 110, 'PENDING');
INSERT INTO public.order_items (id, order_id, product_id, quantity, unit_price)
VALUES ('rls_t_valid_c1_oi', 'rls_t_valid_c1_ord', 'rls_t_prod_gh1', 1, 100);
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id = 'rls_t_valid_c1_ord'), 1, '21. [cust_1] legitimate PENDING order & catalog-priced order_item succeed');

UPDATE public.orders SET status = 'DELIVERED' WHERE id = 'rls_t_ord_c2_gh3';
DELETE FROM public.orders WHERE id = 'rls_t_ord_c1_gh1';
RESET ROLE;
SELECT extensions.is((SELECT status FROM public.orders WHERE id = 'rls_t_ord_c2_gh3'), 'PLACED', '22. [cust_1] cross-customer order UPDATE affects 0 rows');
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id = 'rls_t_ord_c1_gh1'), 1, '23. [cust_1] DELETE order deletes 0 rows');

SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); SELECT cost_price FROM public.products WHERE id='rls_t_prod_gh1'; $q$, '42501', NULL, '24. [cust_1] products.cost_price denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); SELECT password_hash FROM public.users WHERE id='rls_t_cust_1'; $q$, '42501', NULL, '25. [cust_1] users.password_hash denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); SELECT dob FROM public.users WHERE id='rls_t_cust_1'; $q$, '42501', NULL, '26. [cust_1] users.dob denied'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); SELECT manager_user_id FROM public.hostels LIMIT 1; $q$, '42501', NULL, '27. [cust_1] hostels.manager_user_id denied'); RESET ROLE;

-- 4. Customer Price & Payment Tampering
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); INSERT INTO public.orders (id, hostel_id, user_id, status, subtotal, delivery_fee, platform_fee, tax, total, payment_status) VALUES ('rls_t_bad_paid', 'GH-1', 'rls_t_cust_1', 'PLACED', 100, 0, 0, 0, 100, 'PAID'); $q$, '42501', NULL, '28. [cust_1] CANNOT create pre-PAID order'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); INSERT INTO public.orders (id, hostel_id, user_id, status, subtotal, delivery_fee, platform_fee, tax, total, payment_status) VALUES ('rls_t_bad_c2', 'GH-1', 'rls_t_cust_2', 'PLACED', 100, 0, 0, 0, 100, 'PENDING'); $q$, '42501', NULL, '29. [cust_1] CANNOT insert order for cust_2'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); UPDATE public.orders SET total = 1, subtotal = 1 WHERE id = 'rls_t_ord_c1_gh1'; $q$, '42501', NULL, '30. [cust_1] CANNOT tamper order prices/total'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); UPDATE public.orders SET payment_status = 'PAID' WHERE id = 'rls_t_ord_c1_gh1'; $q$, '42501', NULL, '31. [cust_1] CANNOT mark payment PAID'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cust_1',true); INSERT INTO public.order_items (id, order_id, product_id, quantity, unit_price) VALUES ('rls_t_bad_oi', 'rls_t_ord_c1_gh1', 'rls_t_prod_gh1', 1, 5); $q$, '42501', NULL, '32. [cust_1] CANNOT insert discounted order_item unit_price'); RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', 'rls_t_cust_blocked', true);
SELECT set_config('request.jwt.claims', '{"sub":"rls_t_cust_blocked","role":"authenticated"}', true);
SELECT extensions.is(private.current_actor_id(), NULL, '33. [blocked] BLOCKED account resolves to NULL actor_id');
SELECT extensions.is((SELECT count(*)::int FROM public.hostels), 0, '34. [blocked] sees 0 hostels');
RESET ROLE;

-- 5 & 6. Store Manager Unassigned Hostel & Inventory Isolation
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', 'rls_t_mgr_gh12', true);
SELECT set_config('request.jwt.claims', '{"sub":"rls_t_mgr_gh12","role":"authenticated"}', true);

SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id = 'rls_t_ord_c1_gh1'), 1, '35. [mgr_gh12] sees assigned GH-1 order');
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id IN ('rls_t_ord_c2_gh3', 'rls_t_ord_c2_bh13')), 0, '36. [mgr_gh12] CANNOT see unassigned GH-3 or BH-13 orders');
SELECT extensions.is((SELECT count(*)::int FROM public.products WHERE id IN ('rls_t_prod_gh1', 'rls_t_prod_gh2')), 2, '37. [mgr_gh12] sees assigned GH-1 & GH-2 products');
SELECT extensions.is((SELECT count(*)::int FROM public.products WHERE id IN ('rls_t_prod_gh3', 'rls_t_prod_bh13')), 0, '38. [mgr_gh12] CANNOT see unassigned GH-3 or BH-13 products');
SELECT extensions.is((SELECT count(*)::int FROM public.app_availability WHERE id = 'inventory_GH_1'), 1, '39. [mgr_gh12] can SELECT assigned inventory_GH_1');
SELECT extensions.is((SELECT count(*)::int FROM public.app_availability WHERE id IN ('inventory_GH_3', 'inventory_BH_13', 'partner_investments')), 0, '40. [mgr_gh12] CANNOT see unassigned GH-3/BH-13 inventory or partner investments');

UPDATE public.products SET in_stock = false WHERE id = 'rls_t_prod_gh1';
SELECT extensions.is((SELECT in_stock FROM public.products WHERE id = 'rls_t_prod_gh1'), false, '41. [mgr_gh12] can UPDATE stock in assigned GH-1');

UPDATE public.app_availability SET message = '{"test":"gh1_updated"}' WHERE id = 'inventory_GH_1';
SELECT extensions.is((SELECT message FROM public.app_availability WHERE id = 'inventory_GH_1'), '{"test":"gh1_updated"}', '42. [mgr_gh12] can UPDATE assigned inventory_GH_1');

DELETE FROM public.products WHERE id = 'rls_t_prod_gh1';
RESET ROLE;
SELECT extensions.is((SELECT count(*)::int FROM public.products WHERE id = 'rls_t_prod_gh1'), 1, '43. [mgr_gh12] DELETE product affects 0 rows');

SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_mgr_gh12',true); INSERT INTO public.products (id, hostel_id, name, category, price, in_stock, version, updated_at) VALUES ('rls_t_bad_prod_gh3', 'GH-3', 'Evil GH3', 'Snacks', 50, true, 1, now()); $q$, '42501', NULL, '44. [mgr_gh12] CANNOT INSERT product into unassigned GH-3'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_mgr_gh12',true); INSERT INTO public.products (id, hostel_id, name, category, price, in_stock, version, updated_at, assigned_hostels) VALUES ('rls_t_bad_prod_group', 'GH-1', 'Sneaky Multi', 'Snacks', 50, true, 1, now(), '["GH-1","BH-13"]'::jsonb); $q$, '42501', NULL, '45. [mgr_gh12] CANNOT inject unassigned BH-13 via products.assigned_hostels'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_mgr_gh12',true); UPDATE public.orders SET hostel_id = 'GH-3' WHERE id = 'rls_t_ord_c1_gh1'; $q$, '42501', NULL, '46. [mgr_gh12] CANNOT reassign GH-1 order to unassigned GH-3'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_mgr_gh12',true); INSERT INTO public.app_availability (id, is_locked, lock_type, message, profit_locked) VALUES ('inventory_GH_3', false, 'NONE', '{"hack":true}', false) ON CONFLICT (id) DO UPDATE SET message = '{"hack":true}'; $q$, '42501', NULL, '47. [mgr_gh12] CANNOT modify unassigned inventory_GH_3'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_mgr_gh12',true); SELECT * FROM private.get_owner_product_costs(); $q$, '42501', NULL, '48. [mgr_gh12] CANNOT access internal cost_price via RPC'); RESET ROLE;

-- 7. Cook Isolation & Acceptance Workflow Enforcement
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', 'rls_t_cook_gh1_a', true);
SELECT set_config('request.jwt.claims', '{"sub":"rls_t_cook_gh1_a","role":"authenticated"}', true);

SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id LIKE 'rls_t_%'), 1, '49. [cook_a] sees ONLY own 1 assigned food order');
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id = 'rls_t_food_cook_b'), 0, '50. [cook_a] CANNOT see cook_b order in same hostel');
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id = 'rls_t_ord_c1_gh1'), 0, '51. [cook_a] CANNOT see grocery orders');

UPDATE public.app_availability SET message = '{"x":1}' WHERE id = 'inventory_GH_1';
RESET ROLE;
SELECT extensions.is((SELECT message FROM public.app_availability WHERE id = 'inventory_GH_1'), '{"test":"gh1_updated"}', '52. [cook_a] UPDATE inventory_GH_1 affects 0 rows');

SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cook_gh1_a',true); UPDATE public.orders SET food_status = 'PREPARING' WHERE id = 'rls_t_food_cook_a'; $q$, '42501', NULL, '53. [cook_a] CANNOT advance to PREPARING before cook_acceptance_status = ACCEPTED'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cook_gh1_a',true); UPDATE public.orders SET payment_status = 'REFUNDED', refund_amount = 115 WHERE id = 'rls_t_food_cook_a'; $q$, '42501', NULL, '54. [cook_a] CANNOT modify payment_status or refund_amount'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cook_gh1_a',true); UPDATE public.orders SET status = 'DELIVERED' WHERE id = 'rls_t_food_cook_a'; $q$, '42501', NULL, '55. [cook_a] CANNOT finalize DELIVERED status'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_cook_gh1_a',true); UPDATE public.orders SET cook_id = 'rls_t_cook_gh1_b' WHERE id = 'rls_t_food_cook_a'; $q$, '42501', NULL, '56. [cook_a] CANNOT reassign cook_id'); RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', 'rls_t_cook_gh1_a', true);
SELECT set_config('request.jwt.claims', '{"sub":"rls_t_cook_gh1_a","role":"authenticated"}', true);
UPDATE public.orders SET cook_acceptance_status = 'ACCEPTED', food_status = 'PREPARING' WHERE id = 'rls_t_food_cook_a';
SELECT extensions.is((SELECT food_status FROM public.orders WHERE id = 'rls_t_food_cook_a'), 'PREPARING', '57. [cook_a] can accept & prepare own assigned food order');
RESET ROLE;

-- 8 & 9. Admin Hostel Escalation & Employee Self-Promotion Blocked
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', 'rls_t_admin_gh1', true);
SELECT set_config('request.jwt.claims', '{"sub":"rls_t_admin_gh1","role":"authenticated"}', true);

SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id IN ('rls_t_ord_c1_gh1', 'rls_t_food_cook_a')), 2, '58. [admin_gh1] sees assigned GH-1 orders');
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id IN ('rls_t_ord_c2_gh3', 'rls_t_ord_c2_bh13')), 0, '59. [admin_gh1] CANNOT access unassigned GH-3 or BH-13 orders');
SELECT extensions.is((SELECT count(*)::int FROM public.app_availability WHERE id IN ('inventory_GH_3', 'partner_investments')), 0, '60. [admin_gh1] CANNOT access unassigned inventory or partner investments');
RESET ROLE;

SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_mgr_gh12',true); UPDATE public.users SET is_owner = true WHERE id = 'rls_t_mgr_gh12'; $q$, '42501', NULL, '61. [mgr_gh12] CANNOT self-promote is_owner = true'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_admin_gh1',true); INSERT INTO public.user_role_assignments (user_id, role) VALUES ('rls_t_admin_gh1', 'OWNER'); $q$, '42501', NULL, '62. [admin_gh1] CANNOT self-grant OWNER role'); RESET ROLE;
SELECT extensions.throws_ok($q$ SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true); SELECT set_config('request.jwt.claim.sub','rls_t_admin_gh1',true); INSERT INTO public.user_hostel_assignments (user_id, hostel_id) VALUES ('rls_t_admin_gh1', 'GH-3'); $q$, '42501', NULL, '63. [admin_gh1] CANNOT self-assign unassigned hostel GH-3'); RESET ROLE;

-- 10. Authorized OWNER Operations & Security Boundaries
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', 'rls_t_owner', true);
SELECT set_config('request.jwt.claims', '{"sub":"rls_t_owner","role":"authenticated"}', true);

SELECT extensions.is(private.app_is_owner(), true, '64. [owner] recognized accurately via DB role');
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id LIKE 'rls_t_%'), 6, '65. [owner] accesses all synthetic orders across hostels');
SELECT extensions.is((SELECT count(*)::int FROM public.app_availability WHERE id IN ('inventory_GH_1', 'inventory_GH_3', 'inventory_BH_13', 'partner_investments')), 4, '66. [owner] accesses all hostel inventories & partner financials');
SELECT extensions.is((SELECT count(*)::int FROM public.app_availability WHERE id IN ('financial_security', 'admin_session_revocation_epoch', 'blocked_ips_registry')), 0, '67. [owner] internal security secrets stay service_role-only');
SELECT extensions.is((SELECT cost_price FROM private.get_owner_product_costs() WHERE product_id = 'rls_t_prod_gh3'), 88::numeric, '68. [owner] can view internal product cost_price via RPC');

INSERT INTO public.user_hostel_assignments (user_id, hostel_id, granted_by) VALUES ('rls_t_admin_gh1', 'GH-3', 'rls_t_owner');
SELECT extensions.is((SELECT count(*)::int FROM public.user_hostel_assignments WHERE user_id = 'rls_t_admin_gh1' AND hostel_id = 'GH-3'), 1, '69. [owner] can authorize & grant staff hostel assignments');

DELETE FROM public.order_items WHERE order_id = 'rls_t_ord_c1_gh1';
DELETE FROM public.orders WHERE id = 'rls_t_ord_c1_gh1';
SELECT extensions.is((SELECT count(*)::int FROM public.orders WHERE id = 'rls_t_ord_c1_gh1'), 0, '70. [owner] can DELETE authorized synthetic test order');
RESET ROLE;

SELECT * FROM extensions.finish();

ROLLBACK;
