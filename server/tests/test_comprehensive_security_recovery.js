const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');

process.env.NODE_ENV = 'production';
process.env.VERCEL_ENV = 'production';
process.env.ADMIN_SESSION_SECRET = 'test_comp_sec_admin_secret_32_chars_ok';
process.env.CUSTOMER_SESSION_SECRET = 'test_comp_sec_cust_secret_32_chars_ok';
process.env.PARTNER_SESSION_SECRET = 'test_comp_sec_partner_secret_32_chars_ok';
process.env.JWT_SECRET = 'test_comp_sec_jwt_secret_32_chars_ok';
process.env.ADMIN_PASSWORD = 'OwnerMasterPassword!2026';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SANDBOX_SUPABASE_URL = '';
process.env.SANDBOX_SUPABASE_SERVICE_ROLE_KEY = '';

const app = require('../app');
const realtime = require('../realtime');
const adminAuth = require('../middleware/adminAuth');
const partnerAuth = require('../middleware/partnerAuth');
const customerAuth = require('../services/customerAuth');
const securityService = require('../services/securityService');
const partnerService = require('../services/partnerService');
const adminNotificationService = require('../services/adminNotificationService');
const backupService = require('../services/backupService');
const auditLogger = require('../middleware/auditLogger');
const supabaseDb = require('../db/supabaseDb');
const supa = require('../supabase');
const foodOrderService = require('../services/foodOrderService');

const ROOT = path.join(__dirname, '..', '..');

async function reqJson(base, method, urlPath, { headers = {}, body = undefined } = {}) {
    const opts = {
        method,
        headers: {
            'x-vercel-forwarded-for': headers['x-vercel-forwarded-for'] || '203.0.113.200',
            ...headers
        },
        redirect: 'manual'
    };
    if (body !== undefined) {
        opts.headers['Content-Type'] = opts.headers['Content-Type'] || 'application/json';
        opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(`${base}${urlPath}`, opts);
    let data = null;
    const text = await res.text();
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, headers: res.headers, body: data };
}

(async () => {
    console.log('==================================================================');
    console.log('LPUQUICK COMPREHENSIVE SECURITY, RBAC & RECOVERY VERIFICATION');
    console.log('==================================================================\n');

    // Fixtures
    const ownerUser = {
        id: 'owner_nivas',
        name: 'Nivas Owner',
        email: 'owner@lpu-quick.com',
        phone: '9999000001',
        password_hash: securityService.hashPassword('OwnerPass!2026'),
        role: 'owner',
        dob: JSON.stringify({ roles: ['owner', 'store_manager', 'inventory_manager', 'delivery_person', 'cook', 'food_department'] }),
        account_status: 'ACTIVE'
    };
    const mgrBh13 = {
        id: 'mgr_bh13',
        name: 'BH13 Manager',
        email: 'mgr.bh13@lpu-quick.com',
        phone: '9999000002',
        password_hash: securityService.hashPassword('MgrBh13!2026'),
        role: 'admin',
        dob: JSON.stringify({ roles: ['store_manager'], assigned_hostel_id: 'BH-13', assigned_hostels: ['BH-13'] }),
        account_status: 'ACTIVE'
    };
    const mgrGhMulti = {
        id: 'mgr_gh_multi',
        name: 'GH Multi Manager',
        email: 'mgr.ghmulti@lpu-quick.com',
        phone: '9999000005',
        password_hash: securityService.hashPassword('MgrGhMulti!2026'),
        role: 'admin',
        dob: JSON.stringify({ roles: ['store_manager', 'inventory_manager'], assigned_hostel_id: 'GH-1', assigned_hostels: ['GH-1', 'GH 11'] }),
        account_status: 'ACTIVE'
    };
    const cookBh13 = {
        id: 'cook_bh13',
        name: 'BH13 Cook',
        email: 'cook.bh13@lpu-quick.com',
        phone: '9999000003',
        password_hash: securityService.hashPassword('CookBh13!2026'),
        role: 'admin',
        dob: JSON.stringify({ roles: ['cook', 'food_department'], assigned_hostel_id: 'BH-13', assigned_hostels: ['BH-13'] }),
        account_status: 'ACTIVE'
    };
    const riderBh13 = {
        id: 'rider_bh13',
        name: 'BH13 Rider',
        email: 'rider.bh13@lpu-quick.com',
        phone: '9999000004',
        password_hash: securityService.hashPassword('RiderBh13!2026'),
        role: 'admin',
        dob: JSON.stringify({ roles: ['delivery_person'], assigned_hostel_id: 'BH-13', assigned_hostels: ['BH-13'] }),
        account_status: 'ACTIVE'
    };
    const custA = {
        id: 'user_cust_a',
        name: 'Alice Student',
        email: 'alice@lpu.in',
        phone: '9876500001',
        password_hash: '$2a$10$secret_hash_should_never_leak',
        role: 'student',
        dob: JSON.stringify({ address: 'BH-13 Block A Room 101' }),
        account_status: 'ACTIVE'
    };
    const custB = {
        id: 'user_cust_b',
        name: 'Bob Student',
        email: 'bob@lpu.in',
        phone: '9876500002',
        password_hash: '$2a$10$secret_hash_b_never_leak',
        role: 'student',
        dob: JSON.stringify({ address: 'GH-1 Block B Room 202' }),
        account_status: 'ACTIVE'
    };

    const userMap = new Map([ownerUser, mgrBh13, mgrGhMulti, cookBh13, riderBh13, custA, custB].map(u => [u.id, u]));

    const ordersStore = new Map([
        ['order_bh13_1', {
            id: 'order_bh13_1',
            user_id: custA.id,
            customer_name: custA.name,
            customer_email: custA.email,
            customer_phone: custA.phone,
            delivery_address: 'BH-13, Block A, Room 101',
            hostel_id: 'BH-13',
            status: 'Order Placed',
            payment_method: 'COD',
            payment_status: 'PENDING',
            total: 120,
            subtotal: 120,
            items: [{ product_id: 'prod_tea', name: 'Hot Tea', price: 20, quantity: 6 }],
            created_at: new Date().toISOString()
        }],
        ['order_bh13_ofd', {
            id: 'order_bh13_ofd',
            user_id: custA.id,
            customer_name: custA.name,
            customer_phone: custA.phone,
            delivery_address: 'BH-13, Block A, Room 101',
            hostel_id: 'BH-13',
            status: 'Out for Delivery',
            payment_method: 'COD',
            payment_status: 'PENDING',
            total: 50,
            subtotal: 50,
            items: [{ product_id: 'prod_chips', name: 'Lays', price: 25, quantity: 2 }],
            created_at: new Date().toISOString()
        }],
        ['order_gh1_1', {
            id: 'order_gh1_1',
            user_id: custB.id,
            customer_name: custB.name,
            customer_email: custB.email,
            customer_phone: custB.phone,
            delivery_address: 'GH-1, Block B, Room 202',
            hostel_id: 'GH-1',
            status: 'Order Placed',
            payment_method: 'COD',
            payment_status: 'PENDING',
            total: 200,
            subtotal: 200,
            items: [{ product_id: 'prod_chips', name: 'Lays', price: 25, quantity: 8 }],
            created_at: new Date().toISOString()
        }]
    ]);

    const productsStore = new Map([
        ['prod_tea', {
            id: 'prod_tea', name: 'Hot Masala Tea', category: "Quick's Instant Food",
            subcategory: 'Hot Beverages', price: 20, cost_price: 8, mrp: 25,
            in_stock: true, stock_left: 50, hostel_id: 'BH-13', origin_hostel: 'BH-13', is_campus_baseline: true
        }],
        ['prod_chips', {
            id: 'prod_chips', name: 'Classic Chips', category: 'Snacks & Beverages',
            subcategory: 'Chips', price: 25, cost_price: 15, mrp: 30,
            in_stock: true, stock_left: 30, hostel_id: 'BH-13', origin_hostel: 'BH-13', is_campus_baseline: true
        }],
        ['prod_gh1_custom', {
            id: 'prod_gh1_custom', name: 'GH1 Special Coffee', category: 'Snacks & Beverages',
            subcategory: 'Coffee', price: 35, cost_price: 20, mrp: 40,
            in_stock: true, stock_left: 12, hostel_id: 'GH-1', origin_hostel: 'GH-1', is_campus_baseline: false
        }],
        ['prod_gh11_custom', {
            id: 'prod_gh11_custom', name: 'GH11 Almond Milk', category: 'Snacks & Beverages',
            subcategory: 'Drinks', price: 45, cost_price: 25, mrp: 50,
            in_stock: true, stock_left: 8, hostel_id: 'GH-11', origin_hostel: 'GH-11', is_campus_baseline: false
        }],
        ['prod_bh5_custom', {
            id: 'prod_bh5_custom', name: 'BH5 Private Snack', category: 'Snacks & Beverages',
            subcategory: 'Snacks', price: 30, cost_price: 18, mrp: 35,
            in_stock: true, stock_left: 6, hostel_id: 'BH-5', origin_hostel: 'BH-5', is_campus_baseline: false
        }]
    ]);
    const hostelStockStore = {
        'GH-11': { prod_gh11_custom: { stock_left: 8, in_stock: true, deleted: false } },
        'GH-1': { prod_gh1_custom: { stock_left: 12, in_stock: true, deleted: false } },
        'BH-5': { prod_bh5_custom: { stock_left: 6, in_stock: true, deleted: false } }
    };

    const cartStore = new Map([
        ['guest_victim_123', [{ cart_id: 'c1', user_id: 'guest_victim_123', product_id: 'prod_chips', quantity: 2, products: productsStore.get('prod_chips') }]]
    ]);

    // Save originals
    const saved = {
        getById: supabaseDb.users.getById,
        getUserById: supabaseDb.users.getUserById,
        getByIdentifier: supabaseDb.users.getByIdentifier,
        getAllCustomersWithMetrics: supabaseDb.users.getAllCustomersWithMetrics,
        getAllStaff: supabaseDb.staff.getAllStaff,
        getAllHostels: supabaseDb.hostels.getAll,
        getActiveHostels: supabaseDb.hostels.getActiveHostels,
        getAllOrders: supabaseDb.orders.getAllOrders,
        getOrderById: supabaseDb.orders.getOrderById,
        getCustomerOrders: supabaseDb.orders.getCustomerOrders,
        getCustomerOrderHistory: supabaseDb.orders.getCustomerOrderHistory,
        deleteOrder: supabaseDb.orders.deleteOrder,
        cancelOrder: supabaseDb.orders.cancelOrder,
        updateOrderStatus: supabaseDb.orders.updateOrderStatus,
        updateOrderAddress: supabaseDb.orders.updateDeliveryAddress,
        getProductsAll: supabaseDb.products.getAll,
        getProductById: supabaseDb.products.getById,
        getProductsByIds: supabaseDb.products.getByIds,
        createProduct: supabaseDb.products.create,
        setProductStock: supabaseDb.inventory.setProductStock,
        getAllHostelInventories: supabaseDb.inventory.getAllHostelInventories,
        getCart: supabaseDb.cart.getCart,
        setCartQuantity: supabaseDb.cart.setQuantity,
        clearCart: supabaseDb.cart.clearCart,
        isUserBlacklisted: supabaseDb.blacklist.isUserBlacklisted,
        getBlacklistAll: supabaseDb.blacklist.getAll,
        logAction: supabaseDb.audit.logAction,
        getLogs: supabaseDb.audit.getLogs,
        getSupabaseClient: supa.getSupabaseClient
    };

    const recordedAuditLogs = [];

    // Apply clean in-memory stubs
    supabaseDb.users.getById = async (id) => userMap.get(id) || null;
    supabaseDb.users.getUserById = async (id) => userMap.get(id) || null;
    supabaseDb.users.getByIdentifier = async (ident) => {
        const clean = String(ident || '').trim().toLowerCase();
        for (const u of userMap.values()) {
            if ((u.email || '').toLowerCase() === clean || u.phone === clean) return u;
        }
        return null;
    };
    supabaseDb.users.getAllCustomersWithMetrics = async () => [custA, custB].map(c => ({ ...c, order_count: 1, total_spent: c.id === custA.id ? 170 : 200 }));
    supabaseDb.staff.getAllStaff = async () => [ownerUser, mgrBh13, mgrGhMulti, cookBh13, riderBh13];
    supabaseDb.hostels.getAll = async () => [
        { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE', manager_user_id: mgrBh13.id, blocks: ['Block A'] },
        { id: 'GH-1', name: 'Girls Hostel 1', status: 'ACTIVE', manager_user_id: 'mgr_other', blocks: ['Block B'] }
    ];
    supabaseDb.hostels.getActiveHostels = supabaseDb.hostels.getAll;
    supabaseDb.orders.getAllOrders = async () => Array.from(ordersStore.values());
    supabaseDb.orders.getOrderById = async (id) => ordersStore.get(id) || null;
    supabaseDb.orders.getCustomerOrders = async (uid) => {
        const list = Array.from(ordersStore.values()).filter(o => o.user_id === uid);
        return { active: list, past: [] };
    };
    supabaseDb.orders.getCustomerOrderHistory = async (uid) => Array.from(ordersStore.values()).filter(o => o.user_id === uid);
    supabaseDb.orders.deleteOrder = async (id) => { ordersStore.delete(id); return true; };
    supabaseDb.orders.cancelOrder = async (id, reason) => { const o = ordersStore.get(id); if (o) { o.status = 'Cancelled'; o.cancel_reason = reason; } return { message: 'Order cancelled', order: o }; };
    supabaseDb.orders.updateOrderStatus = async (id, st) => { const o = ordersStore.get(id); if (o) o.status = st; return o; };
    supabaseDb.orders.updateDeliveryAddress = async (id, addr) => { const o = ordersStore.get(id); if (o) o.delivery_address = addr; return o; };
    supabaseDb.products.getAll = async ({ hostel_id } = {}) => {
        const cleanH = (hostel_id && hostel_id !== 'ALL' && hostel_id !== 'all') ? String(hostel_id).toUpperCase().replace(/[^A-Z0-9]/g, '') : null;
        return Array.from(productsStore.values()).map(p => {
            if (!cleanH) return { ...p, deleted: false };
            const origNorm = String(p.origin_hostel || p.hostel_id || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (p.is_campus_baseline || origNorm === cleanH) {
                return { ...p, hostel_id, deleted: false };
            }
            return { ...p, hostel_id, deleted: true };
        });
    };
    supabaseDb.products.getById = async (id) => productsStore.get(id) || null;
    supabaseDb.products.getByIds = async (ids) => (ids || []).map(id => productsStore.get(id)).filter(Boolean);
    supabaseDb.products.create = async (pdata) => {
        const nid = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const created = { id: nid, ...pdata, origin_hostel: pdata.hostel_id, is_campus_baseline: false };
        productsStore.set(nid, created);
        return created;
    };
    supabaseDb.inventory.getAllHostelInventories = async () => hostelStockStore;
    supabaseDb.inventory.setProductStock = async (h, id, patch) => {
        if (!hostelStockStore[h]) hostelStockStore[h] = {};
        hostelStockStore[h][id] = { stock_left: patch.stock_left, in_stock: patch.in_stock, deleted: Boolean(patch.deleted) };
        return { hostel_id: h, product_id: id, ...patch };
    };
    supabaseDb.cart.getCart = async (uid) => cartStore.get(uid) || [];
    supabaseDb.cart.setQuantity = async () => [];
    supabaseDb.cart.clearCart = async (uid) => { cartStore.delete(uid); return true; };
    supabaseDb.blacklist.isUserBlacklisted = async () => ({ isBlacklisted: false, reason: null });
    supabaseDb.blacklist.getAll = async () => [];
    supabaseDb.audit.logAction = async (entry) => { recordedAuditLogs.push(entry); return entry; };
    supabaseDb.audit.getLogs = async () => recordedAuditLogs;

    adminAuth.staffUserCache.clear();
    const ownerTok = adminAuth.generateAdminToken(ownerUser.id, 'owner');
    const ownerRealJwtTok = adminAuth.generateAdminToken(ownerUser.id, 'admin');
    const mgrTok = adminAuth.generateAdminToken(mgrBh13.id, 'admin');
    const mgrGhMultiTok = adminAuth.generateAdminToken(mgrGhMulti.id, 'admin');
    const cookTok = adminAuth.generateAdminToken(cookBh13.id, 'admin');
    const riderTok = adminAuth.generateAdminToken(riderBh13.id, 'admin');
    const custATok = customerAuth.issueCustomerSessionToken(custA);
    const custBTok = customerAuth.issueCustomerSessionToken(custB);
    const partnerTok = partnerAuth.generatePartnerToken('partner_test_1');
    const guestCookieA = customerAuth.issueGuestSessionToken('guest_real_a');

    const origPartnerGetById = partnerService.getPartnerById.bind(partnerService);
    partnerService.getPartnerById = async (pid) => pid === 'partner_test_1' ? {
        id: 'partner_test_1', partner_id: 'PTR-1', name: 'Test Partner', email: 'ptr@lpu.in',
        status: 'ACTIVE', assigned_hostels: ['BH-13'], profit_sharing_percentage: 50
    } : null;

    const srv = http.createServer(app);
    realtime.setupRealtime(srv);
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const { port } = srv.address();
    const base = `http://127.0.0.1:${port}`;
    const wsBase = `ws://127.0.0.1:${port}`;

    try {
        // ============================================================
        // 1. UNAUTHENTICATED / DIRECT API & DEVTOOLS ATTACKS
        // ============================================================
        console.log('1. Verifying unauthenticated direct API & static route rejections...');
        const delOrderUnauth = await reqJson(base, 'DELETE', '/api/orders/order_bh13_1', {
            headers: { 'x-user-id': ownerUser.id },
            body: { userId: ownerUser.id }
        });
        assert.strictEqual(delOrderUnauth.status, 401, 'DELETE /api/orders/:id must reject unauthenticated x-user-id spoof');

        const delAdminOrderUnauth = await reqJson(base, 'DELETE', '/api/orders/admin/order_bh13_1', { body: { userId: ownerUser.id } });
        assert.strictEqual(delAdminOrderUnauth.status, 401, 'DELETE /api/orders/admin/:id must reject unauthenticated request');

        const earnUnauth = await reqJson(base, 'GET', '/api/orders/delivery-earnings?asOwner=true&rate=999');
        assert.strictEqual(earnUnauth.status, 401, 'GET /delivery-earnings must reject unauthenticated ?asOwner=true');

        const priceCfgUnauth = await reqJson(base, 'POST', '/api/orders/delivery-pricing-config', { body: { rate_per_order: 99 } });
        assert.strictEqual(priceCfgUnauth.status, 401, 'POST /delivery-pricing-config must require auth');

        const dutyUnauth = await reqJson(base, 'GET', '/api/orders/delivery-duty-status');
        assert.strictEqual(dutyUnauth.status, 401, 'GET /delivery-duty-status must require auth');

        const custsUnauth = await reqJson(base, 'GET', '/api/orders/admin/customers');
        assert.strictEqual(custsUnauth.status, 401, 'GET /api/orders/admin/customers must require auth');

        const analyticsUnauth = await reqJson(base, 'GET', '/api/order-mode/analytics');
        assert.strictEqual(analyticsUnauth.status, 401, 'GET /api/order-mode/analytics must require auth');

        const checkStatusUnauth = await reqJson(base, 'GET', `/api/auth/check-status/${custA.id}`);
        assert.strictEqual(checkStatusUnauth.status, 401, 'GET /api/auth/check-status/:id must block unauthenticated enumeration');

        const changesRev = await reqJson(base, 'GET', '/changes_review.html');
        assert.strictEqual(changesRev.status, 404, '/changes_review.html must return 404');

        const publicChangesRev = await reqJson(base, 'GET', '/public/changes_review.html');
        assert.strictEqual(publicChangesRev.status, 404, '/public/changes_review.html must return 404');

        const pricingCfgGetUnauth = await reqJson(base, 'GET', '/api/orders/delivery-pricing-config');
        assert.strictEqual(pricingCfgGetUnauth.status, 401, 'GET /delivery-pricing-config must require auth');

        const orderDetailProbeUnauth = await reqJson(base, 'GET', '/api/orders/detail/probe_nonexistent_order_999');
        assert.strictEqual(orderDetailProbeUnauth.status, 401, 'GET /api/orders/detail/:orderId must return 401 before order lookup');

        for (const previewPath of ['/admin-preview', '/public/admin-preview.html', '/admin/admin-preview.html']) {
            const adminPreviewUnauth = await reqJson(base, 'GET', previewPath);
            assert.strictEqual(adminPreviewUnauth.status, 302, `Unauthenticated ${previewPath} in prod must redirect`);
            assert.strictEqual(adminPreviewUnauth.headers.get('location'), '/admin/');
        }

        const hostelsRes = await reqJson(base, 'GET', '/api/hostels');
        assert.strictEqual(hostelsRes.status, 200);
        assert.strictEqual('manager_user_id' in hostelsRes.body.hostels[0], false, 'GET /api/hostels must not expose manager_user_id');

        const flowRes = await reqJson(base, 'POST', '/api/flow-assist', { body: { query: 'tea snacks' } });
        assert.strictEqual(flowRes.status, 200);
        if (flowRes.body.items && flowRes.body.items[0]) {
            assert.strictEqual('cost_price' in flowRes.body.items[0], false, 'POST /api/flow-assist must omit cost_price');
        }

        const pubProductsRes = await reqJson(base, 'GET', '/api/products?hostel_id=BH-13');
        assert.strictEqual(pubProductsRes.status, 200);
        if (pubProductsRes.body.products && pubProductsRes.body.products[0]) {
            assert.strictEqual('cost_price' in pubProductsRes.body.products[0], false, 'Public GET /api/products must omit cost_price');
            assert.strictEqual('cost' in pubProductsRes.body.products[0], false, 'Public GET /api/products must omit cost');
        }

        const pubHomeRes = await reqJson(base, 'GET', '/api/home?hostel_id=BH-13');
        assert.strictEqual(pubHomeRes.status, 200);
        if (pubHomeRes.body.all_products && pubHomeRes.body.all_products[0]) {
            assert.strictEqual('cost_price' in pubHomeRes.body.all_products[0], false, 'Public GET /api/home must omit cost_price');
        }

        const pubSearchRes = await reqJson(base, 'GET', '/api/search?q=tea&hostel_id=BH-13');
        assert.strictEqual(pubSearchRes.status, 200);
        if (pubSearchRes.body.results && pubSearchRes.body.results[0]) {
            assert.strictEqual('cost_price' in pubSearchRes.body.results[0], false, 'Public GET /api/search must omit cost_price');
        }
        console.log('   [PASS] Unauthenticated direct API & static surface checks passed');

        // ============================================================
        // 2. CHECKOUT IDEMPOTENCY HIJACK, PRICE FALLBACK & CART THEFT
        // ============================================================
        console.log('2. Verifying checkout idempotency auth, price fail-closed & guest cart isolation...');
        const idemSteal = await reqJson(base, 'POST', '/api/checkout', {
            body: {
                customOrderId: 'order_bh13_1',
                userId: custB.id,
                items: [{ productId: 'prod_tea', quantity: 1 }],
                deliveryAddress: 'BH-13, Block A, Room 101'
            }
        });
        assert.ok([401, 403].includes(idemSteal.status), `Checkout customOrderId hijack must fail closed (got ${idemSteal.status})`);

        // Force DB error on products.getByIds -> checkout MUST NOT accept client prices
        const prevGetByIds = supabaseDb.products.getByIds;
        supabaseDb.products.getByIds = async () => { throw new Error('Simulated DB read timeout'); };
        const checkoutDbFail = await reqJson(base, 'POST', '/api/checkout', {
            headers: { 'x-customer-token': custATok },
            body: {
                userId: custA.id,
                paymentMethod: 'Cash on Delivery',
                deliveryAddress: 'BH-13, Block A, Room 101',
                items: [{ productId: 'prod_tea', price: 1, quantity: 2 }]
            }
        });
        supabaseDb.products.getByIds = prevGetByIds;
        assert.strictEqual(checkoutDbFail.status >= 400, true, 'Checkout must fail closed when DB price lookup errors');

        // Guest cart theft: unauthenticated -> 401; wrong guest cookie -> 403
        const cartSteal = await reqJson(base, 'GET', '/api/cart/guest_victim_123');
        assert.strictEqual(cartSteal.status, 401, 'Unauthenticated GET /api/cart/guest_victim_123 must fail 401');
        const cartStealCrossCookie = await reqJson(base, 'GET', '/api/cart/guest_victim_123', {
            headers: { 'Cookie': `${customerAuth.GUEST_COOKIE_NAME}=${encodeURIComponent(guestCookieA)}` }
        });
        assert.strictEqual(cartStealCrossCookie.status, 403, 'GET /api/cart/guest_victim_123 with different guest cookie must fail 403');

        const cartMergeSteal = await reqJson(base, 'POST', '/api/cart/merge', {
            headers: { 'x-customer-token': custATok, 'Cookie': `${customerAuth.GUEST_COOKIE_NAME}=${encodeURIComponent(guestCookieA)}` },
            body: { guestUserId: 'guest_victim_123', targetUserId: custA.id }
        });
        assert.strictEqual(cartMergeSteal.status, 403, 'POST /api/cart/merge must reject merging someone else guest cart');
        console.log('   [PASS] Checkout & Cart protections verified');

        // ============================================================
        // 3. OTP FAIL-CLOSED PRODUCTION & CROSS-USER PHONE HIJACK
        // ============================================================
        console.log('3. Verifying OTP production fail-closed & phone-update ownership...');
        process.env.ALLOW_DEV_OTP = 'true';
        const otpProd = await reqJson(base, 'POST', '/api/auth/send-otp', { body: { phone: '9876543211' } });
        assert.strictEqual(otpProd.status, 503, 'Production send-otp without SMS/WA provider must return 503 even if ALLOW_DEV_OTP=true');
        assert.notStrictEqual(otpProd.body.provider, 'auto_verified');

        // Seed an OTP challenge and verify customerA cannot update owner phone
        supa.getSupabaseClient = () => ({
            from(tbl) {
                if (tbl === 'auth_otp_challenges') {
                    return {
                        select() { return { eq() { return this; }, maybeSingle: async () => ({ data: { phone: '9876543299', otp_hash: crypto.createHash('sha256').update('123456').digest('hex'), user_id: ownerUser.id, attempts: 0, expires_at: new Date(Date.now() + 60000).toISOString() }, error: null }) }; },
                        update() { return { eq: async () => ({ error: null }) }; },
                        delete() { return { eq: async () => ({ error: null }) }; }
                    };
                }
                return { select() { return { eq() { return this; }, maybeSingle: async () => ({ data: null, error: null }) }; } };
            }
        });
        const verifyHijack = await reqJson(base, 'POST', '/api/auth/verify-otp', {
            headers: { 'x-customer-token': custATok },
            body: { phone: '9876543299', otp: '123456', userId: ownerUser.id }
        });
        assert.strictEqual(verifyHijack.status, 403, 'Customer must NOT be able to overwrite owner phone via verify-otp');
        supa.getSupabaseClient = saved.getSupabaseClient;
        console.log('   [PASS] OTP fail-closed & phone ownership verified');

        // ============================================================
        // 4. MULTI-ROLE PERMISSION MATRIX (CUSTOMER, COOK, RIDER, STORE MANAGER, OWNER, PARTNER)
        // ============================================================
        console.log('4. Verifying full RBAC permission & hostel isolation matrix...');

        // --- Customer A vs B ---
        const custSelf = await reqJson(base, 'GET', `/api/orders/detail/order_bh13_1`, { headers: { 'x-customer-token': custATok } });
        assert.strictEqual(custSelf.status, 200, 'Customer A can inspect own order detail');
        const custIdor = await reqJson(base, 'GET', `/api/orders/detail/order_gh1_1`, { headers: { 'x-customer-token': custATok } });
        assert.strictEqual(custIdor.status, 403, 'Customer A cannot inspect Customer B order detail');
        const custCheckSelf = await reqJson(base, 'GET', `/api/auth/check-status/${custA.id}`, { headers: { 'x-customer-token': custATok } });
        assert.strictEqual(custCheckSelf.status, 200);
        const custCheckOther = await reqJson(base, 'GET', `/api/auth/check-status/${custB.id}`, { headers: { 'x-customer-token': custATok } });
        assert.strictEqual(custCheckOther.status, 403, 'Customer A cannot enumerate Customer B check-status');
        const addrLocked = await reqJson(base, 'POST', `/api/orders/order_bh13_ofd/change-address`, {
            headers: { 'x-customer-token': custATok },
            body: { newAddress: 'GH-9 Room 999' }
        });
        assert.strictEqual(addrLocked.status, 400, 'Address cannot be changed after order is Out for Delivery');
        const custCancelHighRefund = await reqJson(base, 'POST', `/api/orders/order_bh13_1/cancel`, {
            headers: { 'x-customer-token': custATok },
            body: { reason: 'Changed mind', refund_amount: 999999 }
        });
        assert.strictEqual(custCancelHighRefund.status, 200);
        assert.ok((custCancelHighRefund.body.refund_amount || 0) <= 0, 'Customer cancel must NOT accept client refund_amount');

        // --- Cook (BH-13) ---
        const cookFoodOk = await reqJson(base, 'GET', '/api/food/products?hostel_id=BH-13', { headers: { 'Authorization': `Bearer ${cookTok}` } });
        assert.strictEqual(cookFoodOk.status, 200);
        assert.strictEqual('cost_price' in (cookFoodOk.body.products[0] || {}), false, 'Cook food products must NOT expose cost_price');
        const cookCrossHostel = await reqJson(base, 'GET', '/api/food/products?hostel_id=GH-1', { headers: { 'Authorization': `Bearer ${cookTok}` } });
        assert.strictEqual(cookCrossHostel.status, 403, 'Cook (BH-13) cannot read GH-1 menu');
        const cookNonFoodStock = await reqJson(base, 'POST', '/api/food/products/prod_chips/stock', {
            headers: { 'Authorization': `Bearer ${cookTok}` },
            body: { stock_left: 0, hostel_id: 'BH-13' }
        });
        assert.strictEqual(cookNonFoodStock.status, 403, 'Cook cannot modify non-food grocery item via food stock route');
        assert.strictEqual(cookNonFoodStock.body.code, 'NOT_FOOD_PRODUCT');
        const cookAnalytics = await reqJson(base, 'GET', '/api/order-mode/analytics', { headers: { 'Authorization': `Bearer ${cookTok}` } });
        assert.strictEqual(cookAnalytics.status, 403, 'Cook cannot read order-mode analytics');
        const cookLock = await reqJson(base, 'POST', '/api/admin/client-lock', {
            headers: { 'Authorization': `Bearer ${cookTok}` },
            body: { lock_type: 'IMMEDIATE', hostel_id: 'BH-13' }
        });
        assert.strictEqual(cookLock.status, 403, 'Cook cannot lock storefront');

        // --- Delivery Partner (BH-13) ---
        const riderPricing = await reqJson(base, 'POST', '/api/orders/delivery-pricing-config', {
            headers: { 'Authorization': `Bearer ${riderTok}` },
            body: { rate_per_order: 500 }
        });
        assert.strictEqual(riderPricing.status, 403, 'Delivery rider cannot modify owner delivery-pricing-config');
        const riderCusts = await reqJson(base, 'GET', '/api/orders/admin/customers', { headers: { 'Authorization': `Bearer ${riderTok}` } });
        assert.strictEqual(riderCusts.status, 403, 'Delivery rider cannot dump customer list');
        const riderClaimGh1 = await reqJson(base, 'POST', '/api/orders/order_gh1_1/claim', { headers: { 'Authorization': `Bearer ${riderTok}` }, body: {} });
        assert.strictEqual(riderClaimGh1.status, 403, 'BH-13 rider cannot claim GH-1 order');

        // --- Store Manager (BH-13) ---
        const mgrAnalytics = await reqJson(base, 'GET', '/api/order-mode/analytics', { headers: { 'Authorization': `Bearer ${mgrTok}` } });
        assert.strictEqual(mgrAnalytics.status, 200);
        const mgrBh13Order = await reqJson(base, 'GET', '/api/orders/admin/detail/order_bh13_1', { headers: { 'Authorization': `Bearer ${mgrTok}` } });
        assert.strictEqual(mgrBh13Order.status, 200, 'BH-13 manager can inspect BH-13 order detail');
        const mgrGh1Order = await reqJson(base, 'GET', '/api/orders/admin/detail/order_gh1_1', { headers: { 'Authorization': `Bearer ${mgrTok}` } });
        assert.strictEqual(mgrGh1Order.status, 403, 'BH-13 manager CANNOT inspect GH-1 order detail');
        const mgrDelete = await reqJson(base, 'DELETE', '/api/orders/admin/order_bh13_1', { headers: { 'Authorization': `Bearer ${mgrTok}` } });
        assert.strictEqual(mgrDelete.status, 403, 'Store manager CANNOT hard-delete orders (owner only)');
        const mgrUsers = await reqJson(base, 'GET', '/api/admin/users', { headers: { 'Authorization': `Bearer ${mgrTok}` } });
        assert.strictEqual(mgrUsers.status, 200);
        assert.ok(mgrUsers.body.users.every(u => u.id !== custB.id), 'BH-13 manager user list must exclude GH-1-only customers');
        assert.ok(mgrUsers.body.users.every(u => !('password_hash' in u) && !('dob' in u)), 'Admin users API must strip password_hash and dob');
        const mgrCustB = await reqJson(base, 'GET', `/api/admin/customers/${custB.id}/orders`, { headers: { 'Authorization': `Bearer ${mgrTok}` } });
        assert.strictEqual(mgrCustB.status, 403, 'BH-13 manager CANNOT inspect GH-1 customer orders');
        const mgrBlockOwner = await reqJson(base, 'PATCH', `/api/admin/users/${ownerUser.id}/block`, { headers: { 'Authorization': `Bearer ${mgrTok}` }, body: { reason: 'hack' } });
        assert.strictEqual(mgrBlockOwner.status, 403, 'Store manager CANNOT block owner account');
        const mgrIpBlock = await reqJson(base, 'POST', '/api/admin/ip-block', { headers: { 'Authorization': `Bearer ${mgrTok}` }, body: { ip: '1.2.3.4' } });
        assert.strictEqual(mgrIpBlock.status, 403, 'Store manager CANNOT globally block campus IPs');
        // Unassigned hostel notification fails closed (never leaks all hostels)
        const zeroNotifs = adminNotificationService.getNotificationsForAdmin({ is_owner: false, assigned_hostels: [] });
        assert.strictEqual(zeroNotifs.length, 0, 'Admin with 0 assigned hostels must receive 0 notifications');

        // --- Push Spoof & SSRF Prevention ---
        const pushSsrf = await reqJson(base, 'POST', '/api/notifications/subscribe', {
            headers: { 'Authorization': `Bearer ${riderTok}` },
            body: { subscription: { endpoint: 'https://127.0.0.1/steal' }, is_owner: true, roles: ['owner'] }
        });
        assert.strictEqual(pushSsrf.status, 400, 'Push endpoint pointing to loopback/SSRF must be rejected');

        // --- Partner Isolation ---
        supa.getSupabaseClient = () => ({
            from(tbl) {
                const mkRes = (rows) => {
                    const p = Promise.resolve({ data: rows, error: null });
                    p.eq = () => mkRes([]);
                    return p;
                };
                if (tbl === 'products') return { select: () => mkRes(Array.from(productsStore.values())) };
                if (tbl === 'orders') return { select: () => mkRes(Array.from(ordersStore.values())) };
                return { select: () => mkRes([]) };
            }
        });
        const partnerZero = await partnerService.calculateFinancials({ hostels: [] });
        supa.getSupabaseClient = saved.getSupabaseClient;
        assert.strictEqual(partnerZero.total_orders, 0, 'Partner with hostels: [] must match 0 orders (never global revenue)');
        assert.strictEqual(partnerZero.net_profit, 0, 'Partner with hostels: [] must compute 0 net_profit');
        const partnerCrossHostel = await reqJson(base, 'GET', '/api/partner/hostel-data?hostel_id=GH-1', {
            headers: { 'x-partner-token': partnerTok }
        });
        assert.strictEqual(partnerCrossHostel.status, 403, 'BH-13 partner CANNOT read GH-1 financials');

        // --- Owner Operations & Session Revocation Epoch ---
        const auditRes = await reqJson(base, 'GET', '/api/admin/audit-logs', { headers: { 'Authorization': `Bearer ${ownerTok}` } });
        assert.strictEqual(auditRes.status, 200);
        // Verify audit payload sanitizer redacted query & pins
        const sanitized = auditLogger.sanitizePayload({ new_pin: '1234', current_pin: '0000', keys: { auth: 'sec', p256dh: 'pub' }, ok: 'safe' });
        assert.strictEqual(sanitized.new_pin, '[REDACTED]');
        assert.strictEqual(sanitized.current_pin, '[REDACTED]');
        assert.strictEqual(sanitized.keys, '[REDACTED]');
        assert.strictEqual(sanitized.ok, 'safe');

        const delOwner = await reqJson(base, 'DELETE', '/api/orders/admin/order_bh13_1', { headers: { 'Authorization': `Bearer ${ownerTok}` } });
        assert.strictEqual(delOwner.status, 200, 'Owner can permanently delete order');

        // --- Owner Multi-Hostel Products & Assigned Manager Product/Stock Controls ---
        const ownerAllProds = await reqJson(base, 'GET', '/api/products?includeInactive=true&hostel_id=ALL', {
            headers: { 'Authorization': `Bearer ${ownerRealJwtTok}` }
        });
        assert.strictEqual(ownerAllProds.status, 200, 'Owner with admin-login JWT must access /api/products?hostel_id=ALL');
        const ownerIds = new Set((ownerAllProds.body.products || []).map(p => p.id));
        assert.ok(ownerIds.has('prod_gh1_custom') && ownerIds.has('prod_gh11_custom') && ownerIds.has('prod_bh5_custom'), 'Owner ALL must include custom products across all hostels');
        assert.ok('cost_price' in (ownerAllProds.body.products || [])[0], 'Owner /api/products must include cost_price');

        const ownerGh1Prods = await reqJson(base, 'GET', '/api/products?includeInactive=true&hostel_id=GH-1', {
            headers: { 'Authorization': `Bearer ${ownerRealJwtTok}` }
        });
        assert.strictEqual(ownerGh1Prods.status, 200, 'Owner must be able to view GH-1 products');
        assert.ok((ownerGh1Prods.body.products || []).some(p => p.id === 'prod_gh1_custom'), 'Owner GH-1 filter must show GH-1 custom products');

        const mgrAllProds = await reqJson(base, 'GET', '/api/products?includeInactive=true&hostel_id=ALL', {
            headers: { 'Authorization': `Bearer ${mgrGhMultiTok}` }
        });
        assert.strictEqual(mgrAllProds.status, 200, 'Multi-hostel assigned manager must view All My Assigned Hostels');
        const mgrAllIds = new Set((mgrAllProds.body.products || []).map(p => p.id));
        assert.ok(mgrAllIds.has('prod_gh1_custom'), 'Multi-hostel manager must see GH-1 custom products in ALL view');
        assert.ok(mgrAllIds.has('prod_gh11_custom'), 'Multi-hostel manager must see GH-11 custom products in ALL view');
        assert.strictEqual(mgrAllIds.has('prod_bh5_custom'), false, 'Multi-hostel manager MUST NOT see unassigned BH-5 products');

        const mgrCreateGh11 = await reqJson(base, 'POST', '/api/products/admin/create', {
            headers: { 'Authorization': `Bearer ${mgrGhMultiTok}` },
            body: { name: 'GH11 Mango Juice', category: 'Snacks & Beverages', price: 20, mrp: 25, stock_left: 10, hostel_id: 'GH-11' }
        });
        assert.strictEqual(mgrCreateGh11.status, 200, 'Assigned manager must be able to add product in assigned GH-11');

        const mgrStockGh11 = await reqJson(base, 'POST', '/api/products/admin/adjust-stock', {
            headers: { 'Authorization': `Bearer ${mgrGhMultiTok}` },
            body: { productId: 'prod_gh11_custom', stock: 25, hostel_id: 'GH-11' }
        });
        assert.strictEqual(mgrStockGh11.status, 200, 'Assigned manager must be able to adjust stock in assigned GH-11');

        const mgrStockUnassigned = await reqJson(base, 'POST', '/api/products/admin/adjust-stock', {
            headers: { 'Authorization': `Bearer ${mgrGhMultiTok}` },
            body: { productId: 'prod_bh5_custom', stock: 1, hostel_id: 'BH-5' }
        });
        assert.strictEqual(mgrStockUnassigned.status, 403, 'Assigned manager MUST NOT modify unassigned BH-5 stock');

        console.log('   [PASS] Full RBAC, hostel isolation, push SSRF & partner boundaries verified');

        // ============================================================
        // 5. WEBSOCKET TRACKING AUTH & NON-PII BROADCAST CHECKS
        // ============================================================
        console.log('5. Verifying WebSocket tracking authorization & zero PII leaks...');
        await new Promise((resolve) => {
            const unauthTrack = new WebSocket(`${wsBase}/ws/track/order_gh1_1`);
            let gotInitial = false;
            unauthTrack.on('message', m => {
                const pkt = JSON.parse(m.toString());
                if (pkt.type === 'INITIAL_STATE') gotInitial = true;
            });
            unauthTrack.on('close', (code) => {
                assert.strictEqual(gotInitial, false, 'Unauthenticated /ws/track must NEVER receive INITIAL_STATE PII');
                assert.strictEqual(code, 4403);
                resolve();
            });
        });

        await new Promise((resolve) => {
            const crossCustTrack = new WebSocket(`${wsBase}/ws/track/order_gh1_1?token=${encodeURIComponent(custATok)}`);
            crossCustTrack.on('close', (code) => {
                assert.strictEqual(code, 4403, 'Customer A must be denied on Customer B /ws/track');
                resolve();
            });
        });

        // Owner/Customer A allowed + verify client broadcast strips customer PII
        const waitOpen = (ws) => new Promise((resolve, reject) => {
            if (ws.readyState === WebSocket.OPEN) return resolve();
            ws.once('open', resolve);
            ws.once('error', reject);
        });
        const anonReceived = [];
        const mgrReceived = [];
        const anonClient = new WebSocket(`${wsBase}/ws/client`);
        anonClient.on('message', m => anonReceived.push(JSON.parse(m.toString())));
        const mgrWs = new WebSocket(`${wsBase}/ws/admin?token=${encodeURIComponent(mgrTok)}`);
        mgrWs.on('message', m => mgrReceived.push(JSON.parse(m.toString())));
        await Promise.all([waitOpen(anonClient), waitOpen(mgrWs)]);

        // Attempt spoofed REGISTER_USER on unauthenticated /ws/client -> then broadcast GH-1 & BH-13 orders
        anonClient.send(JSON.stringify({ type: 'REGISTER_USER', userId: custA.id }));
        await new Promise(r => setTimeout(r, 80));
        await realtime.broadcastOrderPlaced({
            id: 'order_gh1_secret',
            user_id: custB.id,
            hostel_id: 'GH-1',
            customer_phone: '9998887776',
            customer_email: 'secret@lpu.in',
            delivery_address: 'GH-1 Secret Room',
            total: 450
        });
        await new Promise(r => setTimeout(r, 120));
        assert.strictEqual(anonReceived.some(m => m.type === 'NEW_ORDER' && (m.order?.customer_phone || m.order?.delivery_address || m.order?.total)), false, 'Public /ws/client must NEVER receive order PII');
        assert.strictEqual(mgrReceived.some(m => m.type === 'NEW_ORDER' && m.order?.id === 'order_gh1_secret'), false, 'BH-13 manager WS must NOT receive GH-1 NEW_ORDER');
        anonClient.terminate();
        mgrWs.terminate();

        // Owner allowed on /ws/track & Financial PIN fails closed on DB error
        await new Promise((resolve) => {
            const custOwnTrack = new WebSocket(`${wsBase}/ws/track/order_bh13_ofd?token=${encodeURIComponent(custATok)}`);
            custOwnTrack.on('message', m => {
                const pkt = JSON.parse(m.toString());
                if (pkt.type === 'INITIAL_STATE') {
                    assert.strictEqual(pkt.order_id, 'order_bh13_ofd');
                    custOwnTrack.terminate();
                    resolve();
                }
            });
        });
        const finFailClosed = await reqJson(base, 'GET', '/api/admin/financial/status', {
            headers: { 'Authorization': `Bearer ${ownerTok}` }
        });
        assert.strictEqual(finFailClosed.status, 500, 'Financial PIN check must fail closed (500), never return { configured: false }, when DB unavailable');
        console.log('   [PASS] WebSocket auth, PII isolation & Financial fail-closed verified');

        // ============================================================
        // 6. BACKUP IMAGE MAGIC-BYTE & STATIC FRONTEND AUTH CHECKS
        // ============================================================
        console.log('6. Verifying Backup SVG/HTML rejection & static frontend fail-closed checks...');
        const svgUpload = await backupService.restoreImageBatch([
            { filename: 'xss.svg', data: Buffer.from('<svg onload="alert(1)"></svg>').toString('base64') },
            { filename: 'fake.png', data: Buffer.from('NOT_A_REAL_PNG').toString('base64') }
        ]);
        assert.strictEqual(svgUpload.savedCount || 0, 0, 'Backup image restore must reject SVG and invalid magic-byte PNGs');

        const adminHtml = fs.readFileSync(path.join(ROOT, 'admin/index.html'), 'utf8');
        const authDivMatch = adminHtml.match(/<div id="admin-auth-screen"[^>]*class="([^"]*)"/);
        assert.ok(authDivMatch && !authDivMatch[1].split(/\s+/).includes('hidden'), '#admin-auth-screen must NOT start hidden');

        const adminJs = fs.readFileSync(path.join(ROOT, 'admin/js/admin.js'), 'utf8');
        assert.ok(!adminJs.includes('On network timeout / offline: maintain persistent login'), 'Offline admin login bypass must remain deleted');
        assert.ok(adminJs.includes('if (!adminToken || !currentAdminProfile)'), 'switchView must lock unauthenticated transitions');
        console.log('   [PASS] Backup magic bytes & frontend fail-closed checks verified');

        console.log('\n==================================================================');
        console.log('ALL COMPREHENSIVE SECURITY, RBAC & RECOVERY TESTS PASSED!');
        console.log('==================================================================');
    } finally {
        if (srv.closeAllConnections) srv.closeAllConnections();
        await Promise.race([
            new Promise(r => srv.close(r)),
            new Promise(r => setTimeout(r, 500))
        ]);
        Object.assign(supabaseDb.users, {
            getById: saved.getById,
            getUserById: saved.getUserById,
            getByIdentifier: saved.getByIdentifier,
            getAllCustomersWithMetrics: saved.getAllCustomersWithMetrics
        });
        supabaseDb.staff.getAllStaff = saved.getAllStaff;
        supabaseDb.hostels.getAll = saved.getAllHostels;
        supabaseDb.hostels.getActiveHostels = saved.getActiveHostels;
        Object.assign(supabaseDb.orders, {
            getAllOrders: saved.getAllOrders,
            getOrderById: saved.getOrderById,
            getCustomerOrders: saved.getCustomerOrders,
            getCustomerOrderHistory: saved.getCustomerOrderHistory,
            deleteOrder: saved.deleteOrder,
            cancelOrder: saved.cancelOrder,
            updateOrderStatus: saved.updateOrderStatus,
            updateDeliveryAddress: saved.updateOrderAddress
        });
        Object.assign(supabaseDb.products, {
            getAll: saved.getProductsAll,
            getById: saved.getProductById,
            getByIds: saved.getProductsByIds,
            create: saved.createProduct
        });
        supabaseDb.inventory.setProductStock = saved.setProductStock;
        supabaseDb.inventory.getAllHostelInventories = saved.getAllHostelInventories;
        Object.assign(supabaseDb.cart, {
            getCart: saved.getCart,
            setQuantity: saved.setCartQuantity,
            clearCart: saved.clearCart
        });
        Object.assign(supabaseDb.blacklist, {
            isUserBlacklisted: saved.isUserBlacklisted,
            getAll: saved.getBlacklistAll
        });
        Object.assign(supabaseDb.audit, {
            logAction: saved.logAction,
            getLogs: saved.getLogs
        });
        supa.getSupabaseClient = saved.getSupabaseClient;
        partnerService.getPartnerById = origPartnerGetById;
    }
})().catch(err => {
    console.error('\n[FAIL] Comprehensive Security Test Failed:', err);
    process.exit(1);
});
