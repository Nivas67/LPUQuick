const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');

process.env.NODE_ENV = 'production';
process.env.VERCEL = '1';
process.env.VERCEL_ENV = 'production';
process.env.JWT_SECRET = 'incident_test_jwt_secret_32_bytes_minimum';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_MUST_NEVER_BE_USED_AS_SIGNING_SECRET';
process.env.ADMIN_PASSWORD = 'DeprecatedPlaintextOverride!2026';
delete process.env.ADMIN_SESSION_SECRET;
delete process.env.CUSTOMER_SESSION_SECRET;
delete process.env.PARTNER_SESSION_SECRET;
delete process.env.FINANCIAL_SESSION_SECRET;

const adminAuth = require('../middleware/adminAuth');
const partnerAuth = require('../middleware/partnerAuth');
const customerAuth = require('../services/customerAuth');
const securityService = require('../services/securityService');
const totpService = require('../services/totpService');
const supabaseDb = require('../db/supabaseDb');
const supa = require('../supabase');
const realtime = require('../realtime');
const app = require('../app');

const ROOT = path.join(__dirname, '..', '..');

function hotpLocal(secretBase32, counter) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = 0, val = 0;
    const bytes = [];
    for (const ch of secretBase32.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
        val = (val << 5) | alphabet.indexOf(ch);
        bits += 5;
        if (bits >= 8) { bytes.push((val >>> (bits - 8)) & 255); bits -= 8; }
    }
    const key = Buffer.from(bytes);
    const buf = Buffer.alloc(8);
    buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
    buf.writeUInt32BE(counter >>> 0, 4);
    const hmac = crypto.createHmac('sha1', key).update(buf).digest();
    const off = hmac[hmac.length - 1] & 0x0f;
    const code = ((hmac[off] & 0x7f) << 24) | ((hmac[off + 1] & 0xff) << 16) | ((hmac[off + 2] & 0xff) << 8) | (hmac[off + 3] & 0xff);
    return String(code % 1000000).padStart(6, '0');
}

async function reqJson(base, method, urlPath, { headers = {}, body = undefined } = {}) {
    const opts = {
        method,
        headers: { 'x-vercel-forwarded-for': headers['x-vercel-forwarded-for'] || '203.0.113.55', ...headers },
        redirect: 'manual'
    };
    if (body !== undefined) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(`${base}${urlPath}`, opts);
    const txt = await res.text();
    let parsed = txt;
    try { parsed = JSON.parse(txt); } catch {}
    return { status: res.status, headers: res.headers, body: parsed };
}

(async () => {
    console.log('==================================================================');
    console.log('INCIDENT REMEDIATION REGRESSION SUITE');
    console.log('==================================================================\n');

    // 1. Secret Separation & SUPABASE_SERVICE_ROLE_KEY Rejection
    const savedSecrets = {
        JWT_SECRET: process.env.JWT_SECRET,
        ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
        CUSTOMER_SESSION_SECRET: process.env.CUSTOMER_SESSION_SECRET,
        PARTNER_SESSION_SECRET: process.env.PARTNER_SESSION_SECRET,
        FINANCIAL_SESSION_SECRET: process.env.FINANCIAL_SESSION_SECRET
    };
    process.env.JWT_SECRET = '';
    delete process.env.ADMIN_SESSION_SECRET;
    delete process.env.CUSTOMER_SESSION_SECRET;
    delete process.env.PARTNER_SESSION_SECRET;
    delete process.env.FINANCIAL_SESSION_SECRET;
    assert.throws(() => adminAuth.generateAdminToken('nivas_naidu_ad', 'owner'), /secret/i, 'Admin signing must NOT fall back to SUPABASE_SERVICE_ROLE_KEY');
    assert.strictEqual(customerAuth.issueCustomerSessionToken({ id: 'u1', role: 'student' }), null, 'Customer signing must NOT fall back to SUPABASE_SERVICE_ROLE_KEY');
    assert.throws(() => partnerAuth.generatePartnerToken('p1'), /secret/i, 'Partner signing must NOT fall back to SUPABASE_SERVICE_ROLE_KEY');
    Object.entries(savedSecrets).forEach(([k, v]) => {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
    });
    if (!process.env.JWT_SECRET) process.env.JWT_SECRET = 'incident_test_jwt_secret_32_bytes_minimum';

    // 12-hour Admin JWT TTL + unique JTI + cryptographic domain separation from raw JWT_SECRET
    const sampleAdminTok = adminAuth.generateAdminToken('owner_1', 'owner');
    const verifiedAdminTok = adminAuth.verifyAdminToken(sampleAdminTok);
    assert.ok(verifiedAdminTok && verifiedAdminTok.jti, 'Admin token must carry jti for revocation');
    assert.strictEqual(verifiedAdminTok.exp - verifiedAdminTok.iat, 12 * 60 * 60 * 1000, 'Admin token lifetime must be 12 hours (not 30 days)');
    // Forging a token directly with raw JWT_SECRET must NOT validate cleanly on verifyAdminToken
    const rawJwtBody = sampleAdminTok.replace('lpuquick_adm_', '').split('.').slice(0, 2).join('.');
    const rawJwtSig = crypto.createHmac('sha256', process.env.JWT_SECRET).update(rawJwtBody).digest('base64url');
    assert.strictEqual(adminAuth.verifyAdminToken(`lpuquick_adm_${rawJwtBody}.${rawJwtSig}`), null, 'Tokens signed with raw JWT_SECRET must not validate under domain-separated admin subkey');
    console.log('1. [PASS] Secret isolation, zero service-role fallback, JTI & 12h admin TTL verified');

    // Fixtures & Stubs
    const ownerPass = 'RealOwnerStrong#2026';
    const ownerUser = {
        id: 'owner_test',
        name: 'Owner Test',
        email: 'owner.incident@lpu-quick.com',
        phone: '9999111101',
        password_hash: securityService.hashPassword(ownerPass),
        role: 'owner',
        dob: JSON.stringify({ roles: ['owner', 'store_manager', 'inventory_manager', 'delivery_person', 'cook'] }),
        account_status: 'ACTIVE'
    };
    const legacyAdmin = {
        id: 'admin_legacy_17',
        name: 'Legacy Hash Admin',
        email: 'legacy.admin@lpu-quick.com',
        phone: '9999111102',
        password_hash: 'hash_Abc123456789',
        role: 'admin',
        dob: JSON.stringify({ roles: ['store_manager'], assigned_hostels: ['BH-13'] }),
        account_status: 'ACTIVE'
    };
    const multiMgr = {
        id: 'mgr_gh_pair',
        name: 'GH Pair Manager',
        email: 'mgr.ghpair@lpu-quick.com',
        phone: '9999111103',
        password_hash: securityService.hashPassword('MultiMgr#2026'),
        role: 'admin',
        dob: JSON.stringify({ roles: ['store_manager', 'inventory_manager'], assigned_hostel_id: 'GH-1', assigned_hostels: ['GH-1', 'GH-11'] }),
        account_status: 'ACTIVE'
    };
    const cookA = {
        id: 'cook_a_only',
        name: 'Cook A',
        email: 'cooka@lpu-quick.com',
        phone: '9999111104',
        password_hash: securityService.hashPassword('CookAPass#2026'),
        role: 'admin',
        dob: JSON.stringify({ roles: ['cook', 'food_department'], assigned_hostel_id: 'BH-13', assigned_hostels: ['BH-13'] }),
        account_status: 'ACTIVE'
    };
    const regStudent = {
        id: 'user_reg_1',
        name: 'Registered Student',
        email: 'reg.student@lpu.in',
        phone: '9876543290',
        password_hash: securityService.hashPassword('Student#2026'),
        role: 'student',
        account_status: 'ACTIVE'
    };

    const userMap = new Map([
        [ownerUser.id, ownerUser],
        [legacyAdmin.id, legacyAdmin],
        [multiMgr.id, multiMgr],
        [cookA.id, cookA],
        [regStudent.id, regStudent]
    ]);
    const ordersMap = new Map([
        ['ord_gh1', { id: 'ord_gh1', user_id: regStudent.id, hostel_id: 'GH-1', delivery_address: '[GH-1] Room 101', status: 'Preparing', total: 100, cook_id: null, items: [], created_at: new Date().toISOString() }],
        ['ord_bh5', { id: 'ord_bh5', user_id: regStudent.id, hostel_id: 'BH-5', delivery_address: '[BH-5] Room 505', status: 'Preparing', total: 999, cook_id: null, items: [], created_at: new Date().toISOString() }],
        ['ord_cook_a', { id: 'ord_cook_a', user_id: regStudent.id, hostel_id: 'BH-13', delivery_address: '[BH-13] Room 101', status: 'Preparing', total: 60, cook_id: cookA.id, items: [], created_at: new Date().toISOString() }],
        ['ord_cook_other', { id: 'ord_cook_other', user_id: regStudent.id, hostel_id: 'BH-13', delivery_address: '[BH-13] Room 102', status: 'Preparing', total: 80, cook_id: 'cook_someone_else', items: [], created_at: new Date().toISOString() }]
    ]);
    const prodMap = new Map([
        ['p_gh1', { id: 'p_gh1', name: 'GH1 Tea', category: 'Drinks', price: 20, mrp: 25, cost_price: 10, stock_left: 5, in_stock: true, hostel_id: 'GH-1', origin_hostel: 'GH-1', assigned_hostels: ['GH-1'], is_campus_baseline: false, deleted: false }],
        ['p_bh5', { id: 'p_bh5', name: 'BH5 Secret', category: 'Drinks', price: 50, mrp: 60, cost_price: 20, stock_left: 500, in_stock: true, hostel_id: 'BH-5', origin_hostel: 'BH-5', assigned_hostels: ['BH-5'], is_campus_baseline: false, deleted: false }]
    ]);
    const auditLogs = [];

    const prev = {
        getById: supabaseDb.users.getById,
        getUserById: supabaseDb.users.getUserById,
        getByIdentifier: supabaseDb.users.getByIdentifier,
        getAllOrders: supabaseDb.orders.getAllOrders,
        getOrderById: supabaseDb.orders.getOrderById,
        getAllProducts: supabaseDb.products.getAll,
        getProdById: supabaseDb.products.getById,
        updateProd: supabaseDb.products.update,
        logAction: supabaseDb.audit.logAction,
        getSupa: supa.getSupabaseClient
    };

    supabaseDb.users.getById = async (id) => userMap.get(id) || null;
    supabaseDb.users.getUserById = async (id) => userMap.get(id) || null;
    supabaseDb.users.getByIdentifier = async (ident) => {
        const clean = String(ident || '').trim().toLowerCase();
        for (const u of userMap.values()) {
            if ((u.email || '').toLowerCase() === clean || u.phone === clean) return u;
        }
        return null;
    };
    supabaseDb.orders.getAllOrders = async () => Array.from(ordersMap.values());
    supabaseDb.orders.getOrderById = async (id) => ordersMap.get(id) || null;
    supabaseDb.products.getAll = async ({ hostel_id } = {}) => {
        const clean = hostel_id ? String(hostel_id).toUpperCase().replace(/[^A-Z0-9]/g, '') : null;
        return Array.from(prodMap.values()).filter(p => !clean || clean === 'ALL' || (p.assigned_hostels || []).some(h => h.replace(/[^A-Z0-9]/g, '') === clean));
    };
    supabaseDb.products.getById = async (id) => prodMap.get(id) || null;
    supabaseDb.products.update = async (id, patch) => {
        const cur = prodMap.get(id);
        const nxt = { ...cur, ...patch };
        prodMap.set(id, nxt);
        return nxt;
    };
    supabaseDb.audit.logAction = async (entry) => { auditLogs.push(entry); return entry; };
    supa.getSupabaseClient = () => ({
        from(tbl) {
            const rows = tbl === 'orders' ? Array.from(ordersMap.values()) : [];
            const queryObj = {
                select() { return queryObj; },
                eq(col, val) {
                    if (tbl === 'users' && col === 'id') {
                        return {
                            maybeSingle: async () => ({ data: userMap.get(val) || null, error: null }),
                            single: async () => ({ data: userMap.get(val) || null, error: null })
                        };
                    }
                    return queryObj;
                },
                order() { return Promise.resolve({ data: rows, error: null }); },
                update(patch) {
                    return {
                        eq(col, val) {
                            if (tbl === 'users' && col === 'id' && userMap.has(val)) {
                                userMap.set(val, { ...userMap.get(val), ...patch });
                            }
                            return Promise.resolve({ data: null, error: null });
                        }
                    };
                },
                upsert: async () => ({ error: null }),
                maybeSingle: async () => ({ data: null, error: null })
            };
            queryObj.then = (resolve) => resolve({ data: rows, error: null });
            return queryObj;
        }
    });

    const srv = http.createServer(app);
    realtime.setupRealtime(srv);
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const { port } = srv.address();
    const base = `http://127.0.0.1:${port}`;
    const wsBase = `ws://127.0.0.1:${port}`;

    try {
        // 2. ADMIN_PASSWORD override removed + non-bcrypt hash_ login blocked
        const overrideAttempt = await reqJson(base, 'POST', '/api/auth/admin-login', {
            body: { email: ownerUser.email, password: process.env.ADMIN_PASSWORD }
        });
        assert.strictEqual(overrideAttempt.status, 401, 'Plaintext env ADMIN_PASSWORD override must return 401');

        const legacyAttempt = await reqJson(base, 'POST', '/api/auth/admin-login', {
            body: { email: legacyAdmin.email, password: 'Abc123456789' }
        });
        assert.strictEqual(legacyAttempt.status, 401, 'Legacy hash_ admin credential must return 401');
        console.log('2. [PASS] ADMIN_PASSWORD backdoor removed & legacy non-bcrypt admin login rejected');

        // 3. Valid Owner Login -> TOTP MFA Enrollment -> Challenge Enforcement -> Logout JTI Revocation
        const ownerLoginRes = await reqJson(base, 'POST', '/api/auth/admin-login', {
            body: { email: ownerUser.email, password: ownerPass }
        });
        assert.strictEqual(ownerLoginRes.status, 200);
        const ownerToken = ownerLoginRes.body.token;
        assert.ok(ownerToken);

        const mfaSetupRes = await reqJson(base, 'POST', '/api/auth/admin-mfa/setup', {
            headers: { 'Authorization': `Bearer ${ownerToken}` }
        });
        assert.strictEqual(mfaSetupRes.status, 200);
        assert.ok(mfaSetupRes.body.secret && mfaSetupRes.body.qr_data_url.startsWith('data:image/png;base64,'));

        const totpNow = hotpLocal(mfaSetupRes.body.secret, Math.floor(Date.now() / 1000 / 30));
        const mfaEnableRes = await reqJson(base, 'POST', '/api/auth/admin-mfa/enable', {
            headers: { 'Authorization': `Bearer ${ownerToken}` },
            body: { code: totpNow }
        });
        assert.strictEqual(mfaEnableRes.status, 200);
        assert.strictEqual(mfaEnableRes.body.enabled, true);

        // Next login must require MFA challenge (mfa_token MUST NOT work on admin APIs)
        const challengeLogin = await reqJson(base, 'POST', '/api/auth/admin-login', {
            body: { email: ownerUser.email, password: ownerPass }
        });
        assert.strictEqual(challengeLogin.status, 200);
        assert.strictEqual(challengeLogin.body.mfa_required, true);
        assert.ok(challengeLogin.body.mfa_token && !challengeLogin.body.token);

        const mfaTokAsAdmin = await reqJson(base, 'GET', '/api/admin/sync/status', {
            headers: { 'Authorization': `Bearer ${challengeLogin.body.mfa_token}` }
        });
        assert.strictEqual(mfaTokAsAdmin.status, 401, 'Pre-MFA challenge token must NEVER authorize admin APIs');

        const mfaComplete = await reqJson(base, 'POST', '/api/auth/admin-login/mfa', {
            body: { mfa_token: challengeLogin.body.mfa_token, code: mfaSetupRes.body.recovery_codes[0] }
        });
        assert.strictEqual(mfaComplete.status, 200);
        assert.ok(mfaComplete.body.token, 'Valid recovery/TOTP code issues full admin token');
        const mfaSessionTok = mfaComplete.body.token;

        // Logout revokes token JTI immediately even if replayed via Bearer header
        const logoutRes = await reqJson(base, 'POST', '/api/auth/logout', {
            headers: { 'Authorization': `Bearer ${mfaSessionTok}` }
        });
        assert.strictEqual(logoutRes.status, 200);
        const replayAfterLogout = await reqJson(base, 'GET', '/api/admin/sync/status', {
            headers: { 'Authorization': `Bearer ${mfaSessionTok}` }
        });
        assert.strictEqual(replayAfterLogout.status, 401, 'Logged-out admin JWT must be rejected (JTI revoked)');
        console.log('3. [PASS] TOTP MFA challenge, backup code redemption & server-side logout JTI revocation verified');

        // 4. Checkout Registered-Phone Hijack Blocked
        const phoneHijackRes = await reqJson(base, 'POST', '/api/checkout', {
            body: {
                customerName: 'Spoofer',
                customerPhone: regStudent.phone,
                hostel_id: 'BH-13',
                deliveryAddress: 'BH-13, Block A, Room 101',
                paymentMethod: 'Pay on Delivery',
                items: [{ productId: 'p_gh1', quantity: 1 }]
            }
        });
        assert.strictEqual(phoneHijackRes.status, 401, 'Unauthenticated checkout using registered student phone must return 401');
        console.log('4. [PASS] Checkout registered-phone hijacking rejected cleanly');

        // 5. Multi-Hostel Analytics Isolation, Cook Scoping & Sync RBAC
        const multiMgrTok = adminAuth.generateAdminToken(multiMgr.id, 'admin');
        const mgrAnalytics = await reqJson(base, 'GET', '/api/orders/admin/analytics', {
            headers: { 'Authorization': `Bearer ${multiMgrTok}` }
        });
        assert.strictEqual(mgrAnalytics.status, 200);
        assert.strictEqual(mgrAnalytics.body.metrics.totalOrdersCount, 1, 'Multi-hostel manager (GH-1, GH-11) analytics MUST exclude BH-5 & BH-13 orders');
        assert.strictEqual(mgrAnalytics.body.metrics.totalProducts, 1, 'Multi-hostel manager analytics MUST exclude BH-5 products');

        const cookTok = adminAuth.generateAdminToken(cookA.id, 'admin');
        const cookOrdersRes = await reqJson(base, 'GET', '/api/orders/', {
            headers: { 'Authorization': `Bearer ${cookTok}` }
        });
        assert.strictEqual(cookOrdersRes.status, 200);
        assert.strictEqual(cookOrdersRes.body.orders.every(o => o.cook_id === cookA.id), true, 'Cook GET /api/orders/ must return ONLY own assigned kitchen orders');

        const syncMgrDenied = await reqJson(base, 'GET', '/api/admin/sync/status', {
            headers: { 'Authorization': `Bearer ${multiMgrTok}` }
        });
        assert.strictEqual(syncMgrDenied.status, 403, 'Non-owner must be denied /api/admin/sync/status');
        console.log('5. [PASS] Multi-hostel analytics scope, cook order scope & sync owner-only RBAC verified');

        // 6. Audit Fidelity: Price Change Before/After & Denied 401/403 Tagging
        const priceUpdateRes = await reqJson(base, 'PUT', '/api/products/admin/update/p_gh1', {
            headers: { 'Authorization': `Bearer ${ownerToken}` },
            body: { price: 35, hostel_id: 'GH-1' }
        });
        assert.strictEqual(priceUpdateRes.status, 200);
        await new Promise(r => setTimeout(r, 30));
        const priceAudit = auditLogs.find(a => a.action === 'PRODUCT_PRICE_UPDATED' && a.targetUserId === 'p_gh1');
        assert.ok(priceAudit, 'Price update must emit PRODUCT_PRICE_UPDATED audit log');
        assert.strictEqual(priceAudit.metadata.old_price, 20);
        assert.strictEqual(priceAudit.metadata.new_price, 35);

        const unauthAttemptRes = await reqJson(base, 'POST', '/api/admin/terminate-all-sessions', {
            body: { email: 'spoofed-owner@lpu-quick.com' }
        });
        assert.strictEqual(unauthAttemptRes.status, 401);
        await new Promise(r => setTimeout(r, 30));
        const deniedAudit = auditLogs.find(a => a.action.startsWith('AUTH_DENIED_'));
        assert.ok(deniedAudit, 'Blocked 401/403 request must log AUTH_DENIED_* action');
        assert.strictEqual(deniedAudit.adminId, 'anonymous', 'Denied unauthenticated log must NEVER trust spoofed req.body.email as adminId');
        console.log('6. [PASS] Price change before/after diff & denied-auth audit labeling verified');

        // 7. Realtime Public Client Socket Zero-PII Check on ORDER_EDITED, ORDER_CLAIMED, USER_BLOCKED
        const anonWs = new WebSocket(`${wsBase}/ws/client`);
        const anonMsgs = [];
        anonWs.on('message', m => anonMsgs.push(JSON.parse(m.toString())));
        await new Promise((resolve, reject) => { anonWs.once('open', resolve); anonWs.once('error', reject); });

        realtime.broadcastOrderClaimed({
            orderId: 'ord_gh1', hostel_id: 'GH-1', userId: regStudent.id,
            adminId: 'rider_1', adminName: 'Ravi', adminPhone: '9876500000'
        });
        realtime.broadcastOrderEdited('ord_gh1', {
            id: 'ord_gh1', user_id: regStudent.id, hostel_id: 'GH-1',
            customer_phone: '9876543290', delivery_address: 'Secret Room 101', total: 100
        }, { reason: 'Item out of stock' });
        realtime.broadcastUserBlocked('user_phone_9876543290', 'Sensitive reason');
        await new Promise(r => setTimeout(r, 100));

        assert.strictEqual(anonMsgs.some(m => m.riderPhone || m.adminPhone || m.adminId), false, 'Public /ws/client must NEVER receive riderPhone/adminPhone/adminId');
        assert.strictEqual(anonMsgs.some(m => m.type === 'ORDER_EDITED' && (m.order || m.edit)), false, 'Public /ws/client must NEVER receive edited order PII');
        assert.strictEqual(anonMsgs.some(m => m.type === 'USER_BLOCKED'), false, 'Public /ws/client must NEVER broadcast raw blocked userIds/reasons anonymously');
        anonWs.terminate();
        console.log('7. [PASS] Zero-PII realtime broadcast verification passed');

        // 8. Mirror File Parity & Hardening SQL Coverage Check
        const pairs = [
            ['admin/js/admin.js', 'client/admin/js/admin.js'],
            ['admin/js/admin.js', 'public/admin/js/admin.js'],
            ['admin/index.html', 'client/admin/index.html'],
            ['admin/index.html', 'public/admin/index.html'],
            ['client/js/app.js', 'public/js/app.js'],
            ['client/food.html', 'public/food.html']
        ];
        for (const [a, b] of pairs) {
            assert.strictEqual(fs.readFileSync(path.join(ROOT, a), 'utf8'), fs.readFileSync(path.join(ROOT, b), 'utf8'), `${a} must match ${b}`);
        }
        const sqlContent = fs.readFileSync(path.join(ROOT, 'server/db/migrations/20261206_vltnqvktdlpcltndmmwl_security_incident_hardening.sql'), 'utf8');
        assert.ok(sqlContent.includes('ENABLE ROW LEVEL SECURITY'));
        assert.ok(sqlContent.includes('AS RESTRICTIVE FOR ALL TO anon, authenticated'));
        assert.ok(sqlContent.includes('CREATE TABLE IF NOT EXISTS public.revoked_tokens'));
        assert.ok(sqlContent.includes('CREATE TABLE IF NOT EXISTS public.security_rate_limits'));
        assert.ok(sqlContent.includes('ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY'));
        console.log('8. [PASS] Mirror parity & SQL migration structural assertions verified');

        // 9. Legacy Student Token Silent Upgrade & Google Client ID Allowlist Verification
        const preRotationIat = 1796500000;
        const legacyBody = Buffer.from(JSON.stringify({
            typ: 'customer',
            sub: regStudent.id,
            role: 'student',
            email: regStudent.email,
            phone: regStudent.phone,
            iat: preRotationIat,
            exp: Math.floor(Date.now() / 1000) + 3600
        }), 'utf8').toString('base64url');
        const legacySig = crypto.createHmac('sha256', `lpuquick_cust_v1:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).update(legacyBody, 'utf8').digest('base64url');
        const legacyStudentCookie = `lpuquick_cust_${legacyBody}.${legacySig}`;

        const upgradedSess = await reqJson(base, 'GET', '/api/auth/session', {
            headers: { Cookie: `lpuquick_customer_session=${encodeURIComponent(legacyStudentCookie)}` }
        });
        assert.strictEqual(upgradedSess.status, 200);
        assert.strictEqual(upgradedSess.body.authenticated, true, 'Valid pre-rotation student cookie must stay logged in silently');
        assert.strictEqual(upgradedSess.body.user.id, regStudent.id);
        assert.ok(upgradedSess.body.token && upgradedSess.body.token !== legacyStudentCookie, 'Session endpoint must seamlessly upgrade cookie/token to isolated secret');
        assert.ok(customerAuth.verifyCustomerToken(upgradedSess.body.token), 'Upgraded token must verify under strict CUSTOMER_SESSION_SECRET / JWT_SECRET');

        const legacyAdminBody = Buffer.from(JSON.stringify({
            typ: 'customer',
            sub: ownerUser.id,
            role: 'student',
            iat: preRotationIat,
            exp: Math.floor(Date.now() / 1000) + 3600
        }), 'utf8').toString('base64url');
        const legacyAdminSig = crypto.createHmac('sha256', `lpuquick_cust_v1:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).update(legacyAdminBody, 'utf8').digest('base64url');
        const blockedAdminUpgrade = await reqJson(base, 'GET', '/api/auth/session', {
            headers: { Cookie: `lpuquick_customer_session=${encodeURIComponent(`lpuquick_cust_${legacyAdminBody}.${legacyAdminSig}`)}` }
        });
        assert.strictEqual(blockedAdminUpgrade.body.authenticated, false, 'Legacy upgrade must NEVER accept admin/owner DB accounts');

        const savedGoogleClientId = process.env.GOOGLE_CLIENT_ID;
        const savedFetch = global.fetch;
        process.env.GOOGLE_CLIENT_ID = '632433440395-jfth2leon5m6hntvgq217fkdnm2ch2ga.apps.googleusercontent.com';
        global.fetch = async (targetUrl, fetchOpts) => {
            const urlStr = String(targetUrl || '');
            if (urlStr.startsWith('https://oauth2.googleapis.com/tokeninfo?access_token=good_tok')) {
                return { ok: true, status: 200, json: async () => ({ azp: '632433440395-4ph6ghe311niied8h423ki98slbse8d2.apps.googleusercontent.com', aud: '632433440395-4ph6ghe311niied8h423ki98slbse8d2.apps.googleusercontent.com', email_verified: 'true' }) };
            }
            if (urlStr.startsWith('https://oauth2.googleapis.com/tokeninfo?access_token=other_app_tok')) {
                return { ok: true, status: 200, json: async () => ({ azp: '999999999999-attackerapp.apps.googleusercontent.com', aud: '999999999999-attackerapp.apps.googleusercontent.com', email_verified: 'true' }) };
            }
            if (urlStr.startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) {
                return { ok: true, status: 200, json: async () => ({ email: regStudent.email, email_verified: true, name: 'Reg Student' }) };
            }
            return savedFetch(targetUrl, fetchOpts);
        };
        try {
            const googleOkRes = await reqJson(base, 'POST', '/api/auth/google', {
                body: { access_token: 'good_tok' }
            });
            assert.strictEqual(googleOkRes.status, 200, 'Google access_token matching frontend LPUQuick Client ID must succeed even if env GOOGLE_CLIENT_ID has legacy client');
            assert.strictEqual(googleOkRes.body.user.id, regStudent.id);

            const googleBadAudRes = await reqJson(base, 'POST', '/api/auth/google', {
                body: { access_token: 'other_app_tok' }
            });
            assert.strictEqual(googleBadAudRes.status, 401, 'Third-party Google Client ID access_token must still be rejected');
        } finally {
            global.fetch = savedFetch;
            if (savedGoogleClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
            else process.env.GOOGLE_CLIENT_ID = savedGoogleClientId;
        }
        console.log('9. [PASS] Legacy student silent upgrade & Google Client ID allowlist checks verified');

        console.log('\n==================================================================');
        console.log('ALL INCIDENT REMEDIATION REGRESSION CHECKS PASSED!');
        console.log('==================================================================');
    } finally {
        srv.close();
        supabaseDb.users.getById = prev.getById;
        supabaseDb.users.getUserById = prev.getUserById;
        supabaseDb.users.getByIdentifier = prev.getByIdentifier;
        supabaseDb.orders.getAllOrders = prev.getAllOrders;
        supabaseDb.orders.getOrderById = prev.getOrderById;
        supabaseDb.products.getAll = prev.getAllProducts;
        supabaseDb.products.getById = prev.getProdById;
        supabaseDb.products.update = prev.updateProd;
        supabaseDb.audit.logAction = prev.logAction;
        supa.getSupabaseClient = prev.getSupa;
    }
})();
