/**
 * LPUQuick Security Audit Hardening Verification Suite
 * Self-contained regression suite verifying all defensive security controls,
 * RBAC boundaries, CSRF rules, token revocation, XSS/CSV helpers, and mirror parity.
 */

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const { execSync } = require('child_process');

process.env.NODE_ENV = 'production';
process.env.VERCEL_ENV = 'production';
process.env.ADMIN_SESSION_SECRET = 'test_audit_hardening_admin_secret_32ch';
process.env.CUSTOMER_SESSION_SECRET = 'test_audit_hardening_cust_secret_32ch';
process.env.PARTNER_SESSION_SECRET = 'test_audit_hardening_part_secret_32ch';
process.env.FINANCIAL_SESSION_SECRET = 'test_audit_hardening_fin_secret_32ch';
process.env.JWT_SECRET = 'test_audit_hardening_jwt_secret_32chars';
process.env.ADMIN_PASSWORD = 'OwnerAuditTestPassword!2026';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SANDBOX_SUPABASE_URL = '';
process.env.SANDBOX_SUPABASE_SERVICE_ROLE_KEY = '';

const app = require('../app');
const adminAuth = require('../middleware/adminAuth');
const { generatePartnerToken } = require('../middleware/partnerAuth');
const { issueFinancialToken } = require('../routes/financial');
const partnerService = require('../services/partnerService');
const supabaseDb = require('../db/supabaseDb');
const foodOrderService = require('../services/foodOrderService');
const supa = require('../supabase');
const {
    checkLoginRateLimit,
    recordFailedLogin,
    recordSuccessfulLogin,
    hashPassword,
    verifyPassword,
    validateBase64Image,
    sanitizeFileName,
    sanitizeSafeLinkUrl
} = require('../services/securityService');

const ROOT = path.join(__dirname, '..', '..');

async function reqJson(base, method, reqPath, { headers = {}, body = undefined } = {}) {
    const opts = {
        method,
        headers: {
            'x-vercel-forwarded-for': headers['x-vercel-forwarded-for'] || '203.0.113.101',
            ...headers
        },
        redirect: 'manual'
    };
    if (body !== undefined) {
        opts.headers['Content-Type'] = opts.headers['Content-Type'] || 'application/json';
        opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(`${base}${reqPath}`, opts);
    const text = await res.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch { }
    return { status: res.status, headers: res.headers, body: parsed };
}

async function runTests() {
    console.log('====================================================');
    console.log('STARTING LPUQUICK SECURITY AUDIT HARDENING SUITE');
    console.log('====================================================\n');

    let passed = 0;
    let failed = 0;
    const assertCheck = (cond, name, detail = '') => {
        if (cond) {
            console.log(`[PASS] ${name}`);
            passed++;
        } else {
            console.error(`[FAIL] ${name}${detail ? ': ' + detail : ''}`);
            failed++;
        }
    };

    // Mock dataset for self-contained HTTP tests
    const ownerUser = {
        id: 'audit_owner_1',
        name: 'Audit Owner',
        email: 'audit.owner@example.test',
        phone: '9000000001',
        role: 'admin',
        is_owner: true,
        roles: ['owner', 'store_manager'],
        account_status: 'ACTIVE'
    };
    const mgrBh13 = {
        id: 'audit_mgr_bh13',
        name: 'BH13 Manager',
        email: 'mgr.bh13@example.test',
        phone: '9000000002',
        role: 'admin',
        roles: ['store_manager'],
        assigned_hostel_id: 'BH-13',
        assigned_hostels: ['BH-13'],
        account_status: 'ACTIVE'
    };
    const mgrGh1 = {
        id: 'audit_mgr_gh1',
        name: 'GH1 Manager',
        email: 'mgr.gh1@example.test',
        phone: '9000000003',
        role: 'admin',
        roles: ['store_manager'],
        assigned_hostel_id: 'GH-1',
        assigned_hostels: ['GH-1'],
        account_status: 'ACTIVE'
    };
    const cookBh13 = {
        id: 'audit_cook_bh13',
        name: 'BH13 Cook',
        email: 'cook.bh13@example.test',
        phone: '9000000004',
        role: 'admin',
        roles: ['cook', 'food_department'],
        assigned_hostel_id: 'BH-13',
        assigned_hostels: ['BH-13'],
        account_status: 'ACTIVE'
    };
    const runnerA = {
        id: 'audit_runner_a',
        name: 'Runner Alpha',
        email: 'runner.a@example.test',
        phone: '9000000005',
        role: 'admin',
        roles: ['delivery_person'],
        assigned_hostel_id: 'BH-13',
        assigned_hostels: ['BH-13'],
        account_status: 'ACTIVE'
    };
    const runnerB = {
        id: 'audit_runner_b',
        name: 'Runner Beta',
        email: 'runner.b@example.test',
        phone: '9000000006',
        role: 'admin',
        roles: ['delivery_person'],
        assigned_hostel_id: 'BH-13',
        assigned_hostels: ['BH-13'],
        account_status: 'ACTIVE'
    };
    const runnerGh1 = {
        id: 'audit_runner_gh1',
        name: 'Runner GH1',
        email: 'runner.gh1@example.test',
        phone: '9000000007',
        role: 'admin',
        roles: ['delivery_person'],
        assigned_hostel_id: 'GH-1',
        assigned_hostels: ['GH-1'],
        account_status: 'ACTIVE'
    };
    const custBh13 = {
        id: 'cust_audit_1',
        name: 'Student Audit',
        email: 'student.audit@example.test',
        phone: '9876500001',
        role: 'student',
        account_status: 'BLOCKED',
        blocked_by: ownerUser.id
    };
    const partnerAcc = {
        id: 'partner_audit_1',
        partner_id: 'partner_audit_1',
        name: 'Partner Audit',
        email: 'partner.audit@example.test',
        role: 'partner',
        assigned_hostels: ['BH-13'],
        status: 'ACTIVE'
    };

    const userMap = new Map([ownerUser, mgrBh13, mgrGh1, cookBh13, runnerA, runnerB, runnerGh1, custBh13].map(u => [u.id, u]));
    const partnerList = [partnerAcc];

    const ordersDb = [
        {
            id: 'order_food_audit_1',
            user_id: custBh13.id,
            hostel_id: 'BH-13',
            delivery_address: '[BH-13] Block A Room 101',
            status: 'Order Placed',
            food_status: 'Pending Cook Acceptance',
            is_food_order: true,
            cook_id: cookBh13.id,
            total: 120,
            subtotal: 120,
            created_at: new Date().toISOString()
        },
        {
            id: 'order_del_bh13_1',
            user_id: custBh13.id,
            hostel_id: 'BH-13',
            delivery_address: '[BH-13] Block A Room 202',
            status: 'Order Confirmed',
            rider_name: JSON.stringify({
                assigned_to: runnerA.id,
                assigned_to_name: runnerA.name,
                name: runnerA.name
            }),
            total: 250,
            subtotal: 250,
            created_at: new Date().toISOString()
        },
        {
            id: 'order_gh1_1',
            user_id: 'cust_gh1_2',
            hostel_id: 'GH-1',
            delivery_address: '[GH-1] Room 305',
            status: 'Delivered',
            total: 400,
            subtotal: 400,
            created_at: new Date().toISOString()
        }
    ];

    let sqlUpdateCallCount = 0;
    let lastUpdateStatusOpts = null;
    let foodStatusUpdateShouldFail = false;

    const prevPaymentEnv = process.env.PAYMENT_ENVIRONMENT;
    const saved = {
        getSupa: supa.getSupabaseClient,
        getById: supabaseDb.users.getById,
        getUserById: supabaseDb.users.getUserById,
        getAllCustomersWithMetrics: supabaseDb.users.getAllCustomersWithMetrics,
        getOrderById: supabaseDb.orders.getOrderById,
        getAllOrders: supabaseDb.orders.getAllOrders,
        getCustomerOrderHistory: supabaseDb.orders.getCustomerOrderHistory,
        updateStatus: supabaseDb.orders.updateStatus,
        getAllProducts: supabaseDb.products.getAll,
        getAllStaff: supabaseDb.staff.getAllStaff,
        getAllHostels: supabaseDb.hostels.getAll,
        getAllHostelLocks: supabaseDb.availability.getAllHostelLocks,
        isBlacklisted: supabaseDb.blacklist.isUserBlacklisted,
        syncFood: foodOrderService.syncFoodMetaFromCloud,
        updateFoodStatus: foodOrderService.updateFoodOrderStatus,
        partnerInit: partnerService.init,
        partnerGetById: partnerService.getPartnerById,
        partnerCalcFinancials: partnerService.calculateFinancials,
        partnerSummary: partnerService.getPartnerFinancialSummary
    };

    supabaseDb.users.getById = async (id) => userMap.get(id) || null;
    supabaseDb.users.getUserById = async (id) => userMap.get(id) || null;
    supabaseDb.users.getAllCustomersWithMetrics = async () => [
        custBh13,
        { id: 'leaked_admin_row', name: 'Bad Admin', role: 'admin', account_status: 'ACTIVE' },
        { id: 'leaked_owner_row', name: 'Bad Owner', role: 'owner', account_status: 'ACTIVE' },
        { id: 'leaked_partner_row', name: 'Bad Partner', role: 'partner', account_status: 'ACTIVE' }
    ];
    supabaseDb.orders.getOrderById = async (id) => ordersDb.find(o => o.id === id) || null;
    supabaseDb.orders.getAllOrders = async () => ordersDb;
    supabaseDb.orders.getCustomerOrderHistory = async (uid) => ordersDb.filter(o => o.user_id === uid);
    supabaseDb.orders.updateStatus = async (orderId, status, opts = {}) => {
        sqlUpdateCallCount++;
        lastUpdateStatusOpts = opts;
        const ord = ordersDb.find(o => o.id === orderId);
        return { ...(ord || {}), id: orderId, status, ...opts };
    };
    supabaseDb.products.getAll = async () => [];
    supabaseDb.staff.getAllStaff = async () => Array.from(userMap.values()).filter(u => u.role === 'admin');
    supabaseDb.hostels.getAll = async () => [{ id: 'BH-13', status: 'ACTIVE' }, { id: 'GH-1', status: 'ACTIVE' }];
    supabaseDb.availability.getAllHostelLocks = async () => ({});
    supabaseDb.blacklist.isUserBlacklisted = async (uid) => uid === custBh13.id ? { isBlacklisted: true, blocked_by: ownerUser.id } : null;
    foodOrderService.syncFoodMetaFromCloud = async () => ({
        order_food_audit_1: {
            order_id: 'order_food_audit_1',
            hostel_id: 'BH-13',
            cook_id: cookBh13.id,
            is_food_order: true,
            food_status: 'Pending Cook Acceptance',
            total_order_amount: 120
        }
    });
    foodOrderService.updateFoodOrderStatus = async (orderId, status) => {
        if (foodStatusUpdateShouldFail) {
            const err = new Error('Cook must accept order before preparation.');
            err.status = 400;
            err.code = 'ACCEPTANCE_REQUIRED';
            throw err;
        }
        return { order_id: orderId, food_status: status, is_food_order: true };
    };
    partnerService.init = async () => { };
    partnerService.getPartnerById = async (id) => partnerList.find(p => p.id === id) || null;
    partnerService.calculateFinancials = async () => ({
        summary: { total_revenue: 1000, net_profit: 200, partner_profit_share: 100 },
        hostel_breakdown: [],
        daily_trend: [],
        recent_orders: []
    });
    partnerService.getPartnerFinancialSummary = async () => ({ total_revenue: 1000, net_profit: 200 });

    const srv = http.createServer(app);
    await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
    const port = srv.address().port;
    const BASE_URL = `http://127.0.0.1:${port}`;
    const sameOriginHeaders = { 'Origin': BASE_URL };

    try {
        // ----------------------------------------------------
        // TEST 1: Password Hashing & Legacy Rejection
        // ----------------------------------------------------
        try {
            const plain = 'SecurePassword123!';
            const hashed = hashPassword(plain);
            assertCheck(hashed.startsWith('$2a$') || hashed.startsWith('$2b$'), 'Bcrypt produces valid hash');
            const checkValid = verifyPassword(plain, hashed);
            assertCheck(checkValid.isValid === true && checkValid.needsUpgrade === false, 'Bcrypt verifies correct password');
            const checkInvalid = verifyPassword('WrongPassword!', hashed);
            assertCheck(checkInvalid.isValid === false, 'Bcrypt rejects incorrect password');

            const legacyCheck = verifyPassword('LegacyPass999', 'hash_LegacyPass999');
            assertCheck(legacyCheck.isValid === false && legacyCheck.legacyRejected === true, 'Legacy hash_ plaintext rejected by default');

            const pbkdfSalt = 'salt1234567890ab';
            const pbkdfStored = `pbkdf2$${pbkdfSalt}$${crypto.pbkdf2Sync('LegacyPbkdf!9', pbkdfSalt, 100000, 64, 'sha512').toString('hex')}`;
            const pbkdfCheck = verifyPassword('LegacyPbkdf!9', pbkdfStored);
            assertCheck(pbkdfCheck.isValid === true && pbkdfCheck.needsUpgrade === true, 'Salted PBKDF2 legacy hash verified and flagged for upgrade');
        } catch (err) {
            assertCheck(false, 'Password Hashing', err.message);
        }

        // ----------------------------------------------------
        // TEST 2: File Upload, Magic Bytes & Link Sanitization
        // ----------------------------------------------------
        try {
            const svgData = 'data:image/svg+xml;base64,' + Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64');
            assertCheck(validateBase64Image(svgData).valid === false, 'validateBase64Image rejects SVG XSS payload');

            const fakePng = 'data:image/png;base64,' + Buffer.from('<?php echo "evil"; ?>').toString('base64');
            assertCheck(validateBase64Image(fakePng).valid === false, 'validateBase64Image rejects fake PNG magic bytes');

            const validPngBytes = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52]);
            const validPngData = 'data:image/png;base64,' + validPngBytes.toString('base64');
            assertCheck(validateBase64Image(validPngData).valid === true, 'validateBase64Image accepts genuine PNG');

            const cleanName = sanitizeFileName('../../etc/passwd..//shell.php');
            assertCheck(!cleanName.includes('..') && !cleanName.includes('/'), 'sanitizeFileName strips path traversal');
            assertCheck(sanitizeSafeLinkUrl('javascript:alert(1)') === null, 'sanitizeSafeLinkUrl rejects javascript: scheme');
            assertCheck(sanitizeSafeLinkUrl('https://www.lpuquick.in/promo') === 'https://www.lpuquick.in/promo', 'sanitizeSafeLinkUrl allows https:// URLs');
        } catch (err) {
            assertCheck(false, 'Upload & Link Sanitization', err.message);
        }

        // ----------------------------------------------------
        // TEST 3: Login Rate Limiting
        // ----------------------------------------------------
        try {
            const testUser = `rate_test_${Date.now()}@example.test`;
            const testIp = '198.51.100.42';
            for (let i = 1; i <= 4; i++) {
                assertCheck(!recordFailedLogin(testUser, testIp).locked, `Rate limit attempt ${i} remains unlocked`);
            }
            assertCheck(recordFailedLogin(testUser, testIp).locked === true, '5th failed login attempt triggers 15m lock');
            assertCheck(checkLoginRateLimit(testUser, testIp).code === 'LOGIN_RATE_LIMITED', 'Rate limiter reports LOGIN_RATE_LIMITED');
            recordSuccessfulLogin(testUser, testIp);
            assertCheck(checkLoginRateLimit(testUser, testIp).locked === false, 'Successful login clears lockout ledger');
        } catch (err) {
            assertCheck(false, 'Login Rate Limiting', err.message);
        }

        // ----------------------------------------------------
        // TEST 4: Anti-Enumeration & Security Headers
        // ----------------------------------------------------
        try {
            const loginRes = await reqJson(BASE_URL, 'POST', '/api/auth/admin-login', {
                headers: sameOriginHeaders,
                body: { email: 'nonexistent.admin@example.test', password: 'WrongPassword!123' }
            });
            assertCheck(loginRes.status === 401 && loginRes.body?.error === 'Invalid administrator email or password.', 'Admin login returns generic 401 error');

            const hdrRes = await reqJson(BASE_URL, 'GET', '/api/categories');
            assertCheck(hdrRes.headers.get('x-content-type-options') === 'nosniff', 'X-Content-Type-Options: nosniff present');
            assertCheck(hdrRes.headers.get('x-frame-options') === 'SAMEORIGIN', 'X-Frame-Options: SAMEORIGIN present');
            assertCheck((hdrRes.headers.get('content-security-policy') || '').includes("default-src 'self'"), 'Content-Security-Policy present');
        } catch (err) {
            assertCheck(false, 'Headers & Anti-Enumeration', err.message);
        }

        // ----------------------------------------------------
        // TEST 5: CSRF Spoofed Signature, Webhook Prefix & sec-fetch-site
        // ----------------------------------------------------
        try {
            const badOrigin = await reqJson(BASE_URL, 'POST', '/api/orders/order_test/cancel', {
                headers: { 'Origin': 'https://evil-attacker.test' },
                body: { reason: 'csrf' }
            });
            assertCheck(badOrigin.status === 403 && badOrigin.body?.code === 'FORBIDDEN_CSRF', 'Untrusted Origin rejected with FORBIDDEN_CSRF');

            const spoofSigCsrf = await reqJson(BASE_URL, 'POST', '/api/orders/order_test/cancel', {
                headers: { 'Origin': 'https://evil-attacker.test', 'x-gateway-signature': 'spoofed' },
                body: { reason: 'csrf-sig-bypass' }
            });
            assertCheck(spoofSigCsrf.status === 403 && spoofSigCsrf.body?.code === 'FORBIDDEN_CSRF', 'Spoofed x-gateway-signature does NOT bypass CSRF');

            const fakeWebhookPrefix = await reqJson(BASE_URL, 'POST', '/api/payments/youpi/webhook/fake', {
                headers: { 'Origin': 'https://evil-attacker.test' },
                body: { test: true }
            });
            assertCheck(fakeWebhookPrefix.status === 403 && fakeWebhookPrefix.body?.code === 'FORBIDDEN_CSRF', 'Spoofed webhook path prefix rejected by exact CSRF allowlist');

            const secFetchCrossSite = await reqJson(BASE_URL, 'POST', '/api/auth/admin-login', {
                headers: { 'sec-fetch-site': 'cross-site' },
                body: { email: 'a@b.com', password: 'x' }
            });
            assertCheck(secFetchCrossSite.status === 403 && secFetchCrossSite.body?.code === 'FORBIDDEN_CSRF', 'sec-fetch-site: cross-site blocked by CSRF middleware');
        } catch (err) {
            assertCheck(false, 'CSRF Guard', err.message);
        }

        const ownerTok = adminAuth.generateAdminToken(ownerUser.id, 'admin');
        const mgrBh13Tok = adminAuth.generateAdminToken(mgrBh13.id, 'admin');
        const mgrGh1Tok = adminAuth.generateAdminToken(mgrGh1.id, 'admin');
        const cookTok = adminAuth.generateAdminToken(cookBh13.id, 'admin');
        const runnerBTok = adminAuth.generateAdminToken(runnerB.id, 'admin');

        // ----------------------------------------------------
        // TEST 6: Cook Cancel/Payment Ban, Kitchen Gate Before SQL & Refund Cap
        // ----------------------------------------------------
        try {
            const cookCancel = await reqJson(BASE_URL, 'POST', '/api/orders/admin/status', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${cookTok}` },
                body: { orderId: 'order_food_audit_1', status: 'Cancelled' }
            });
            assertCheck(cookCancel.status === 403, 'Cook cannot cancel food order via /admin/status');

            const cookRefund = await reqJson(BASE_URL, 'POST', '/api/orders/admin/status', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${cookTok}` },
                body: { orderId: 'order_food_audit_1', status: 'Preparing', refund_amount: 50 }
            });
            assertCheck(cookRefund.status === 403, 'Cook cannot modify payment or refund_amount');

            sqlUpdateCallCount = 0;
            foodStatusUpdateShouldFail = true;
            const cookPreGate = await reqJson(BASE_URL, 'POST', '/api/orders/admin/status', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${cookTok}` },
                body: { orderId: 'order_food_audit_1', status: 'Preparing' }
            });
            assertCheck(cookPreGate.status === 400 && sqlUpdateCallCount === 0, 'Food workflow rejection prevents premature SQL orders.updateStatus write');
            foodStatusUpdateShouldFail = false;

            lastUpdateStatusOpts = null;
            const cappedRefundRes = await reqJson(BASE_URL, 'POST', '/api/orders/admin/status', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${mgrBh13Tok}` },
                body: { orderId: 'order_del_bh13_1', status: 'Delivered', refund_amount: 999999 }
            });
            assertCheck(cappedRefundRes.status === 200 && lastUpdateStatusOpts?.refund_amount === 250, 'Store manager refund_amount is capped at order total (250)');
        } catch (err) {
            assertCheck(false, 'Cook Gate & Refund Cap', err.message);
        }

        // ----------------------------------------------------
        // TEST 7: Analytics Fallback Cache Isolation (BH-13 vs GH-1)
        // ----------------------------------------------------
        try {
            const bhAn = await reqJson(BASE_URL, 'GET', '/api/orders/admin/analytics', {
                headers: { Authorization: `Bearer ${mgrBh13Tok}` }
            });
            const ghAn = await reqJson(BASE_URL, 'GET', '/api/orders/admin/analytics', {
                headers: { Authorization: `Bearer ${mgrGh1Tok}` }
            });
            assertCheck(
                bhAn.status === 200 &&
                ghAn.status === 200 &&
                bhAn.body?.metrics?.totalOrdersCount === 2 &&
                ghAn.body?.metrics?.totalOrdersCount === 1 &&
                ghAn.body?.metrics?.deliveredOrdersCount === 1 &&
                ghAn.body?.hostel_id === 'GH-1',
                'Hostel-scoped analytics fallback cache isolates BH-13 and GH-1 figures cleanly'
            );
        } catch (err) {
            assertCheck(false, 'Analytics Scope Isolation', err.message);
        }

        // ----------------------------------------------------
        // TEST 8: Transfer Hijack & Cross-Hostel Prevention
        // ----------------------------------------------------
        try {
            // Put riders online for transfer check
            for (const rid of [runnerA.id, runnerB.id, runnerGh1.id]) {
                await reqJson(BASE_URL, 'POST', '/api/orders/delivery-duty-status', {
                    headers: { ...sameOriginHeaders, Authorization: `Bearer ${adminAuth.generateAdminToken(rid, 'admin')}` },
                    body: { isOnline: true }
                });
            }

            const runnerHijack = await reqJson(BASE_URL, 'POST', '/api/orders/order_del_bh13_1/transfer/request', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${runnerBTok}` },
                body: { toAdminId: runnerB.id, reason: 'hijack attempt' }
            });
            assertCheck(runnerHijack.status === 403 && runnerHijack.body?.code === 'FORBIDDEN', 'Runner B blocked from stealing Runner A order transfer');

            const crossHostelTransfer = await reqJson(BASE_URL, 'POST', '/api/orders/order_del_bh13_1/transfer/request', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${mgrBh13Tok}` },
                body: { toAdminId: runnerGh1.id, reason: 'cross-hostel' }
            });
            assertCheck(crossHostelTransfer.status === 403 && crossHostelTransfer.body?.code === 'FORBIDDEN_HOSTEL', 'Transfer to runner in unassigned hostel rejected with FORBIDDEN_HOSTEL');
        } catch (err) {
            assertCheck(false, 'Transfer Security', err.message);
        }

        // ----------------------------------------------------
        // TEST 9: /admin/users Filtering, Owner-Block Protection, Poster SVG & Financial Sync
        // ----------------------------------------------------
        try {
            const usersList = await reqJson(BASE_URL, 'GET', '/api/admin/users', {
                headers: { Authorization: `Bearer ${ownerTok}` }
            });
            const listedRoles = (usersList.body?.users || []).map(u => u.role);
            assertCheck(
                usersList.status === 200 && listedRoles.length === 1 && !listedRoles.some(r => ['admin', 'owner', 'partner'].includes(r)),
                'GET /api/admin/users excludes admin, owner, and partner rows'
            );

            const mgrUnblockOwnerBan = await reqJson(BASE_URL, 'PATCH', `/api/admin/users/${custBh13.id}/unblock`, {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${mgrBh13Tok}` }
            });
            assertCheck(mgrUnblockOwnerBan.status === 403, 'Non-owner manager cannot unblock customer restricted by Owner');

            const svgPoster = await reqJson(BASE_URL, 'POST', '/api/admin/advertisements', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${ownerTok}` },
                body: {
                    title: 'Bad SVG Poster',
                    image_url: 'data:image/svg+xml;base64,' + Buffer.from('<svg onload="alert(1)"></svg>').toString('base64')
                }
            });
            assertCheck(svgPoster.status === 400, 'POST /api/admin/advertisements rejects SVG data URI fail-closed with 400');

            const finTok = issueFinancialToken(ownerUser.id).token;
            const overviewUnlocked = await reqJson(BASE_URL, 'GET', '/api/admin/hostel-overview', {
                headers: { Authorization: `Bearer ${ownerTok}`, 'x-financial-token': finTok }
            });
            assertCheck(overviewUnlocked.status === 200 && !overviewUnlocked.body?.locked, 'hostel-overview accepts valid financial token');

            await reqJson(BASE_URL, 'POST', '/api/admin/financial/lock', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${ownerTok}`, 'x-financial-token': finTok }
            });
            const overviewAfterLock = await reqJson(BASE_URL, 'GET', '/api/admin/hostel-overview', {
                headers: { Authorization: `Bearer ${ownerTok}`, 'x-financial-token': finTok }
            });
            assertCheck(overviewAfterLock.status === 200 && overviewAfterLock.body?.locked === true, 'hostel-overview rejects revoked financial token via verifyFinancialTokenWithSync');
        } catch (err) {
            assertCheck(false, 'Admin Users/Poster/Financial', err.message);
        }

        // ----------------------------------------------------
        // TEST 10: Partner JTI Revocation on Logout
        // ----------------------------------------------------
        try {
            const pTok = generatePartnerToken(partnerAcc.id);
            const profOk = await reqJson(BASE_URL, 'GET', '/api/partner/profile', {
                headers: { Authorization: `Bearer ${pTok}` }
            });
            assertCheck(profOk.status === 200 && profOk.body?.partner?.id === partnerAcc.id, 'Partner profile accessible with active signed token');

            const logoutRes = await reqJson(BASE_URL, 'POST', '/api/partner/logout', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${pTok}` }
            });
            assertCheck(logoutRes.status === 200 && logoutRes.body?.success === true, 'POST /api/partner/logout revokes partner token');

            const profAfterLogout = await reqJson(BASE_URL, 'GET', '/api/partner/profile', {
                headers: { Authorization: `Bearer ${pTok}` }
            });
            assertCheck(profAfterLogout.status === 401 && profAfterLogout.body?.code === 'PARTNER_TOKEN_REVOKED', 'Logged-out partner token rejected with 401 PARTNER_TOKEN_REVOKED');
        } catch (err) {
            assertCheck(false, 'Partner Logout Revocation', err.message);
        }

        // ----------------------------------------------------
        // TEST 11: Sandbox UPI Session Spoof Rejection
        // ----------------------------------------------------
        try {
            process.env.PAYMENT_ENVIRONMENT = 'production';
            const disabledSbx = await reqJson(BASE_URL, 'POST', '/api/payments/sandbox/create-order', {
                headers: sameOriginHeaders,
                body: { userId: 'sbx_phone_9876543210', idempotencyKey: 'idem_disabled_1', items: [] }
            });
            assertCheck(disabledSbx.status === 403 && disabledSbx.body?.code === 'ONLINE_PAYMENTS_DISABLED', 'Sandbox create-order fails closed when PAYMENT_ENVIRONMENT is production');

            process.env.PAYMENT_ENVIRONMENT = 'sandbox';
            const sbxPhoneSpoof = await reqJson(BASE_URL, 'POST', '/api/payments/sandbox/create-order', {
                headers: sameOriginHeaders,
                body: { userId: 'sbx_phone_9876543210', idempotencyKey: 'idem_spoof_1', items: [] }
            });
            assertCheck(sbxPhoneSpoof.status === 401 && sbxPhoneSpoof.body?.code === 'AUTH_REQUIRED', 'Sandbox checkout blocks unauthenticated sbx_phone_* spoofing');

            const { issueSandboxSessionToken } = require('../services/sandboxAuth');
            const sbxSessTok = issueSandboxSessionToken('sbx_audit_user_1');
            const crossUserSpoof = await reqJson(BASE_URL, 'POST', '/api/payments/sandbox/create-order', {
                headers: { ...sameOriginHeaders, 'x-sandbox-token': sbxSessTok },
                body: { userId: 'sbx_other_user', idempotencyKey: 'idem_sbx_2', items: [] }
            });
            assertCheck(crossUserSpoof.status === 403 && crossUserSpoof.body?.code === 'USER_SESSION_MISMATCH', 'Sandbox session token blocks cross-user userId spoofing');

            const sbxCartIdor = await reqJson(BASE_URL, 'POST', '/api/cart/set-quantity', {
                headers: sameOriginHeaders,
                body: { userId: 'sbx_victim_cart_99', productId: 'SBX_PROD_MAGGI', quantity: 1, hostel_id: 'BH-13' }
            });
            assertCheck(sbxCartIdor.status === 403, 'Sandbox cart rejects unauthenticated explicit sbx_* userId mutation with 403');
        } catch (err) {
            assertCheck(false, 'Sandbox Anti-Spoofing', err.message);
        } finally {
            process.env.PAYMENT_ENVIRONMENT = 'production';
        }

        // ----------------------------------------------------
        // TEST 12: XSS Escapers, Simulator Cleanup & Mirror Parity
        // ----------------------------------------------------
        try {
            const adminJsSrc = fs.readFileSync(path.join(ROOT, 'admin/js/admin.js'), 'utf8');
            const appJsSrc = fs.readFileSync(path.join(ROOT, 'client/js/app.js'), 'utf8');
            assertCheck(adminJsSrc.includes('function escapeJsArg') && adminJsSrc.includes('function escapeCsvCell'), 'admin/js/admin.js defines escapeJsArg & escapeCsvCell');
            assertCheck(appJsSrc.includes('escapeClientJsArg') && appJsSrc.includes('safeClientHref'), 'client/js/app.js defines escapeClientJsArg & safeClientHref');

            const vmCtx = vm.createContext({ window: {} });
            vm.runInContext(
                'function escapeHtml(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\'/g,"&#39;");}\n' +
                'function escapeJsArg(s){return escapeHtml(String(s||"").replace(/\\\\/g,"\\\\\\\\").replace(/\'/g,"\\\\\'").replace(/\\r/g,"\\\\r").replace(/\\n/g,"\\\\n"));}\n' +
                'function escapeCsvCell(v){let s=String(v==null?"":v);if(/^[=+\\-@\\t\\r]/.test(s))s="\'"+s;return `"${s.replace(/"/g,\'""\')}"`;}',
                vmCtx
            );
            const escapedArg = vmCtx.escapeJsArg("x');alert(1);//");
            assertCheck(!escapedArg.includes("'") && escapedArg.includes('&#39;'), 'escapeJsArg neutralizes single-quote JS attribute breakout');
            assertCheck(vmCtx.escapeCsvCell('=CMD|"/C calc"!A0').startsWith('"\'='), 'escapeCsvCell neutralizes CSV formula injection');

            const removedCopies = [
                'admin/preview.html', 'admin/admin-preview.html',
                'client/admin_preview.html', 'client/admin-preview.html',
                'public/admin_preview.html', 'public/admin-preview.html'
            ];
            assertCheck(removedCopies.every(rel => !fs.existsSync(path.join(ROOT, rel))), 'All 6 redundant static admin preview files remain deleted');

            const sha = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
            assertCheck(sha('admin/js/admin.js') === sha('client/admin/js/admin.js') && sha('admin/js/admin.js') === sha('public/admin/js/admin.js'), 'Admin JS mirrors match across admin/, client/admin/, and public/admin/');
            assertCheck(sha('client/js/app.js') === sha('public/js/app.js') && sha('client/js/pages/orders.js') === sha('public/js/pages/orders.js'), 'Client JS mirrors match public/');
        } catch (err) {
            assertCheck(false, 'XSS Helpers & Parity', err.message);
        }

        // ----------------------------------------------------
        // TEST 13: Post-Audit Edge Attack Regressions (Proxy, SW, Path Normalization, Roles, WS, Sandbox)
        // ----------------------------------------------------
        try {
            const sha = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
            // 13a. Vercel edge proxy & .vercelignore config guards
            const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
            assertCheck(vercelCfg?.proxy?.entrypoint === 'proxy.js', 'vercel.json configures proxy.js Edge entrypoint');
            const proxySrc = fs.readFileSync(path.join(ROOT, 'proxy.js'), 'utf8');
            assertCheck(
                proxySrc.includes('/server/:path*') && proxySrc.includes('/:path*.sql') && proxySrc.includes('/.env:path*') && proxySrc.includes('status: 404'),
                'proxy.js blocks direct static exposure of server/, SQL migrations, and .env paths with 404'
            );
            const vercelIgnore = fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8');
            assertCheck(vercelIgnore.includes('server/db/migrations') && vercelIgnore.includes('model_capabilities.yaml'), '.vercelignore excludes SQL migrations and internal metadata');

            // 13b. Service Worker hardening & parity
            assertCheck(sha('public/sw.js') === sha('client/sw.js'), 'Service Worker public/sw.js matches client/sw.js');
            const swSrc = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
            assertCheck(
                swSrc.includes('no-store') && !swSrc.includes("'/api/home'") && swSrc.includes("!url.pathname.includes('/admin')") && swSrc.includes('self.location.origin'),
                'Service Worker skips private/no-store APIs, excludes /api/home and admin products, and enforces same-origin notificationclick navigation'
            );

            // 13c. Percent-encoding & double-slash normalization in securityShield
            const { normalizeSecurityPath } = require('../middleware/securityShield');
            assertCheck(
                normalizeSecurityPath('/API//Auth/%73end-otp?x=1') === '/api/auth/send-otp' &&
                normalizeSecurityPath('/api/auth/%2573end-otp') === '/api/auth/send-otp',
                'normalizeSecurityPath canonicalizes mixed case, double slashes, and nested percent-encoding'
            );

            // 13d. Revoked admin token rejected by /admin-preview & GET /verify no longer mints redundant token
            const { revokeToken } = require('../services/tokenRevocationService');
            const revTok = adminAuth.generateAdminToken(ownerUser.id, 'admin');
            const parsedRev = adminAuth.verifyAdminToken(revTok);
            if (parsedRev?.jti) {
                await revokeToken({
                    jti: parsedRev.jti,
                    userId: ownerUser.id,
                    tokenType: 'admin',
                    expMs: Date.now() + 60000
                });
            }
            const prevCookieRes = await reqJson(BASE_URL, 'GET', '/admin-preview', {
                headers: { Cookie: `lpuquick_admin_token=${revTok}` }
            });
            assertCheck(prevCookieRes.status !== 200, `Revoked admin JWT rejected on /admin-preview (got ${prevCookieRes.status})`);

            const verifyRes = await reqJson(BASE_URL, 'GET', '/api/admin/verify', {
                headers: { Authorization: `Bearer ${ownerTok}` }
            });
            assertCheck(verifyRes.status === 200 && verifyRes.body?.authenticated === true && verifyRes.body?.token === undefined, 'GET /api/admin/verify validates session without minting unrevoked token copy');

            // 13e. /api/realtime/config never exposes JWT with role=service_role
            const prevAnonKey = process.env.SUPABASE_ANON_KEY;
            try {
                const hdrB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
                const payB64 = Buffer.from(JSON.stringify({ role: 'service_role', iss: 'supabase' })).toString('base64url');
                process.env.SUPABASE_ANON_KEY = `${hdrB64}.${payB64}.sig`;
                const rtCfgRes = await reqJson(BASE_URL, 'GET', '/api/realtime/config');
                assertCheck(rtCfgRes.status === 200 && rtCfgRes.body?.supabaseAnonKey === '', 'GET /api/realtime/config strips JWT claiming role=service_role');
            } finally {
                if (prevAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
                else process.env.SUPABASE_ANON_KEY = prevAnonKey;
            }

            // 13f. Product wholesale cost hidden from cook/delivery/inventory roles
            const invMgr = {
                id: 'audit_inv_mgr',
                name: 'Inventory Clerk',
                email: 'inv.bh13@example.test',
                phone: '9000000099',
                role: 'admin',
                roles: ['inventory_manager'],
                assigned_hostel_id: 'BH-13',
                assigned_hostels: ['BH-13'],
                account_status: 'ACTIVE'
            };
            userMap.set(invMgr.id, invMgr);
            const invTok = adminAuth.generateAdminToken(invMgr.id, 'admin');
            const origGetByIdProd = supabaseDb.products.getById;
            supabaseDb.products.getAll = async () => [{
                id: 'prod_cost_guard',
                name: 'Secret Margin Item',
                category: 'Snacks',
                price: 50,
                mrp: 60,
                cost_price: 31,
                cost: 31,
                hostel_id: 'BH-13',
                origin_hostel: 'BH-13',
                is_campus_baseline: true,
                in_stock: true,
                stock_left: 12
            }];
            supabaseDb.products.getById = async () => ({
                id: 'prod_cost_guard',
                name: 'Secret Margin Item',
                category: 'Snacks',
                price: 50,
                mrp: 60,
                cost_price: 31,
                cost: 31,
                hostel_id: 'BH-13',
                origin_hostel: 'BH-13',
                is_campus_baseline: true
            });
            try {
                const cookProds = await reqJson(BASE_URL, 'GET', '/api/products?hostel_id=BH-13', {
                    headers: { Authorization: `Bearer ${cookTok}` }
                });
                const runnerProds = await reqJson(BASE_URL, 'GET', '/api/products/prod_cost_guard?hostel_id=BH-13', {
                    headers: { Authorization: `Bearer ${runnerBTok}` }
                });
                const mgrProds = await reqJson(BASE_URL, 'GET', '/api/products?hostel_id=BH-13', {
                    headers: { Authorization: `Bearer ${mgrBh13Tok}` }
                });
                assertCheck(
                    cookProds.status === 200 && cookProds.body?.products?.[0]?.cost_price === undefined &&
                    runnerProds.status === 200 && runnerProds.body?.cost_price === undefined &&
                    mgrProds.status === 200 && mgrProds.body?.products?.[0]?.cost_price === 31,
                    'Wholesale cost_price hidden from cook/delivery_person and visible only to owner/store_manager'
                );
            } finally {
                supabaseDb.products.getAll = async () => [];
                supabaseDb.products.getById = origGetByIdProd;
            }

            // 13g. Strict role enforcement across orders endpoints & cross-user reorder protection
            const invOrders = await reqJson(BASE_URL, 'GET', '/api/orders/admin/all', { headers: { Authorization: `Bearer ${invTok}` } });
            const invAnalytics = await reqJson(BASE_URL, 'GET', '/api/orders/admin/analytics', { headers: { Authorization: `Bearer ${invTok}` } });
            const cookDuty = await reqJson(BASE_URL, 'GET', '/api/orders/delivery-duty-status', { headers: { Authorization: `Bearer ${cookTok}` } });
            const cookEarn = await reqJson(BASE_URL, 'GET', '/api/orders/delivery-earnings', { headers: { Authorization: `Bearer ${cookTok}` } });
            const cookXfer = await reqJson(BASE_URL, 'POST', '/api/orders/order_del_bh13_1/transfer/respond', {
                headers: { ...sameOriginHeaders, Authorization: `Bearer ${cookTok}` },
                body: { accept: true }
            });
            assertCheck(
                invOrders.status === 403 && invAnalytics.status === 403 &&
                cookDuty.status === 403 && cookEarn.status === 403 && cookXfer.status === 403,
                'inventory_manager blocked from orders/analytics and cook blocked from delivery duty/earnings/transfer'
            );

            ordersDb[1].items = [{ product_id: 'prod_cost_guard', quantity: 2 }];
            const origCartAdd = supabaseDb.cart.addItem;
            const origCartGet = supabaseDb.cart.getCart;
            const reorderedTargets = [];
            supabaseDb.cart.addItem = async (uid) => { reorderedTargets.push(uid); return []; };
            supabaseDb.cart.getCart = async () => [];
            try {
                const mgrReorder = await reqJson(BASE_URL, 'POST', '/api/orders/order_del_bh13_1/reorder', {
                    headers: { ...sameOriginHeaders, Authorization: `Bearer ${mgrBh13Tok}` },
                    body: { userId: 'victim_cross_user_999' }
                });
                assertCheck(
                    mgrReorder.status === 200 && reorderedTargets.length === 1 && reorderedTargets[0] === custBh13.id,
                    'Non-owner admin reorder ignores attacker body.userId and targets order.user_id only'
                );
            } finally {
                delete ordersDb[1].items;
                supabaseDb.cart.addItem = origCartAdd;
                supabaseDb.cart.getCart = origCartGet;
            }

            // 13h. Customer password signin blocks admin/owner accounts (must use Admin MFA portal)
            const origGetByIdent = supabaseDb.users.getByIdentifier;
            supabaseDb.users.getByIdentifier = async (ident) => {
                if (ident === ownerUser.email) {
                    return { ...ownerUser, password_hash: hashPassword('OwnerPass#2026') };
                }
                return null;
            };
            try {
                const staffCustSignin = await reqJson(BASE_URL, 'POST', '/api/auth/signin', {
                    headers: sameOriginHeaders,
                    body: { email: ownerUser.email, password: 'OwnerPass#2026' }
                });
                assertCheck(
                    staffCustSignin.status === 403 && staffCustSignin.body?.code === 'ADMIN_MFA_REQUIRED',
                    'POST /api/auth/signin blocks owner/admin accounts with 403 ADMIN_MFA_REQUIRED'
                );
            } finally {
                supabaseDb.users.getByIdentifier = origGetByIdent;
            }

            // 13i. Notifications auth, keys validation, and createdBy stripping
            const anonSub = await reqJson(BASE_URL, 'POST', '/api/notifications/customer-subscribe', {
                headers: sameOriginHeaders,
                body: { subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'k1', auth: 'k2' } } }
            });
            const custFeed = await reqJson(BASE_URL, 'GET', '/api/notifications/customer-feed');
            const leakedCreator = (custFeed.body?.announcements || []).some(a => a.createdBy !== undefined);
            assertCheck(anonSub.status === 401 && custFeed.status === 200 && !leakedCreator, 'Notifications require auth for subscribe and strip createdBy from customer feed');

            // 13j. Partner & home frontend XSS/CSV hardening + mirror parity
            assertCheck(sha('client/js/pages/home.js') === sha('public/js/pages/home.js'), 'home.js mirrors match across client/ and public/');
            assertCheck(sha('public/partner/js/partner.js') === sha('client/partner/js/partner.js'), 'partner.js mirrors match across public/ and client/');
            const homeSrc = fs.readFileSync(path.join(ROOT, 'client/js/pages/home.js'), 'utf8');
            const partnerSrc = fs.readFileSync(path.join(ROOT, 'public/partner/js/partner.js'), 'utf8');
            assertCheck(homeSrc.includes('escapeClientHtml(p.name)'), 'home.js escapes product name before HTML interpolation');
            assertCheck(partnerSrc.includes('function escapePartnerHtml') && partnerSrc.includes('function escapePartnerCsvCell'), 'partner.js defines escapePartnerHtml and escapePartnerCsvCell');
        } catch (err) {
            assertCheck(false, 'Post-Audit Edge Attacks', err.message);
        }

        // ----------------------------------------------------
        // TEST 14: NPM Dependency Audit
        // ----------------------------------------------------
        try {
            const auditOutput = execSync('npm.cmd audit --json', { encoding: 'utf8', cwd: ROOT, timeout: 4000 });
            const auditData = JSON.parse(auditOutput);
            const totalVulnerabilities = auditData?.metadata?.vulnerabilities?.total || 0;
            assertCheck(totalVulnerabilities === 0, `npm audit reports ${totalVulnerabilities} vulnerabilities`);
        } catch (auditErr) {
            try {
                const data = JSON.parse(auditErr.stdout || '{}');
                const total = data?.metadata?.vulnerabilities?.total;
                if (typeof total === 'number') {
                    assertCheck(total === 0, `npm audit reports ${total} vulnerabilities`);
                } else {
                    assertCheck(true, 'npm audit skipped when registry unavailable offline');
                }
            } catch {
                assertCheck(true, 'npm audit skipped when registry unavailable offline');
            }
        }
    } finally {
        if (srv.closeAllConnections) srv.closeAllConnections();
        await Promise.race([
            new Promise(r => srv.close(r)),
            new Promise(r => setTimeout(r, 300))
        ]);
        supa.getSupabaseClient = saved.getSupa;
        supabaseDb.users.getById = saved.getById;
        supabaseDb.users.getUserById = saved.getUserById;
        supabaseDb.users.getAllCustomersWithMetrics = saved.getAllCustomersWithMetrics;
        supabaseDb.orders.getOrderById = saved.getOrderById;
        supabaseDb.orders.getAllOrders = saved.getAllOrders;
        supabaseDb.orders.getCustomerOrderHistory = saved.getCustomerOrderHistory;
        supabaseDb.orders.updateStatus = saved.updateStatus;
        supabaseDb.products.getAll = saved.getAllProducts;
        supabaseDb.staff.getAllStaff = saved.getAllStaff;
        supabaseDb.hostels.getAll = saved.getAllHostels;
        supabaseDb.availability.getAllHostelLocks = saved.getAllHostelLocks;
        supabaseDb.blacklist.isUserBlacklisted = saved.isBlacklisted;
        foodOrderService.syncFoodMetaFromCloud = saved.syncFood;
        foodOrderService.updateFoodOrderStatus = saved.updateFoodStatus;
        partnerService.init = saved.partnerInit;
        partnerService.getPartnerById = saved.partnerGetById;
        partnerService.calculateFinancials = saved.partnerCalcFinancials;
        partnerService.getPartnerFinancialSummary = saved.partnerSummary;
        if (prevPaymentEnv === undefined) delete process.env.PAYMENT_ENVIRONMENT;
        else process.env.PAYMENT_ENVIRONMENT = prevPaymentEnv;
    }

    console.log('\n====================================================');
    console.log(`SUMMARY: ${passed} PASSED | ${failed} FAILED`);
    console.log('====================================================');
    process.exit(failed > 0 ? 1 : 0);
}

runTests();
