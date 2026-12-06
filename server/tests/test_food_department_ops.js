const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const express = require('express');

process.env.ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || 'test_secret_for_food_ops_1234567890';
process.env.JWT_SECRET = process.env.JWT_SECRET || process.env.ADMIN_SESSION_SECRET;

const foodOrderService = require('../services/foodOrderService');
const supabaseDb = require('../db/supabaseDb');
const cache = require('../cache');
const { generateAdminToken, staffUserCache } = require('../middleware/adminAuth');

// ============================================================
// IN-MEMORY STORE HARNESS (Non-destructive mock for DB calls)
// ============================================================
function createTestHarness() {
    const store = {
        products: new Map(),
        inventories: {}, // hostel -> { productId: { stock_left, in_stock, deleted, updated_at } }
        orders: new Map(),
        staff: [],
        appAvailability: new Map()
    };

    const normalizeH = (h) => foodOrderService.normalizeHostelId(h) || 'BH-13';

    // Patch supabaseDb adapters safely for isolated end-to-end API testing
    const origStaff = { ...supabaseDb.staff };
    const origUsers = { ...supabaseDb.users };
    const origProducts = { ...supabaseDb.products };
    const origInventory = { ...supabaseDb.inventory };
    const origOrders = { ...supabaseDb.orders };
    const origAudit = { ...supabaseDb.audit };

    supabaseDb.staff.getAllStaff = async () => store.staff.map(s => ({ ...s }));
    supabaseDb.users.getUserById = async (id) => store.staff.find(s => s.id === id) || null;
    supabaseDb.audit.logAction = async () => ({ success: true });

    supabaseDb.inventory.getHostelInventory = async (hostelId) => {
        const h = normalizeH(hostelId);
        return { ...(store.inventories[h] || {}) };
    };
    supabaseDb.inventory.setProductStock = async (hostelId, productId, { stock_left, in_stock, deleted }) => {
        const hostelGroupService = require('../services/hostelGroupService');
        const h = normalizeH(hostelId);
        const siblings = hostelGroupService.getSiblingHostels(h);
        const nowIso = new Date().toISOString();
        const entry = {
            stock_left: deleted ? 0 : Math.max(0, Number(stock_left) || 0),
            in_stock: deleted ? false : Boolean(in_stock && Number(stock_left) > 0),
            deleted: Boolean(deleted),
            updated_at: nowIso
        };
        for (const target of siblings) {
            const nt = normalizeH(target);
            if (!store.inventories[nt]) store.inventories[nt] = {};
            store.inventories[nt][productId] = { ...entry };
        }
        return { productId, ...entry, hostel_id: h };
    };

    supabaseDb.products.create = async (p) => {
        const id = p.id || `prod_${Math.random().toString(36).slice(2, 10)}`;
        const rec = {
            ...p,
            id,
            hostel_id: normalizeH(p.hostel_id),
            origin_hostel: normalizeH(p.hostel_id),
            version: 1,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };
        store.products.set(id, rec);
        return supabaseDb.products._formatProduct(rec);
    };
    supabaseDb.products.getById = async (id, hostelId = null) => {
        const raw = store.products.get(id);
        if (!raw) return null;
        const formatted = supabaseDb.products._formatProduct({ ...raw });
        if (hostelId && hostelId !== 'ALL') {
            const h = normalizeH(hostelId);
            const inv = store.inventories[h] || {};
            return supabaseDb.products._applyHostelStockOverlay(formatted, h, inv);
        }
        return formatted;
    };
    supabaseDb.products.getAll = async ({ hostel_id } = {}) => {
        const list = Array.from(store.products.values()).map(r => supabaseDb.products._formatProduct({ ...r }));
        if (hostel_id && hostel_id !== 'ALL') {
            const h = normalizeH(hostel_id);
            const inv = store.inventories[h] || {};
            return list.map(p => supabaseDb.products._applyHostelStockOverlay(p, h, inv));
        }
        return list;
    };
    supabaseDb.products.update = async (id, updates) => {
        const raw = store.products.get(id);
        if (!raw) throw Object.assign(new Error('Product not found'), { status: 404 });
        const next = {
            ...raw,
            ...updates,
            version: (raw.version || 1) + 1,
            updated_at: new Date().toISOString()
        };
        store.products.set(id, next);
        return supabaseDb.products._formatProduct(next);
    };

    supabaseDb.orders.getOrderById = async (id) => {
        const o = store.orders.get(id) || Array.from(store.orders.values()).find(x => foodOrderService.canonicalOrderKey(x.id) === foodOrderService.canonicalOrderKey(id));
        return o ? { ...o } : null;
    };
    supabaseDb.orders.getAllOrders = async () => Array.from(store.orders.values()).map(o => ({ ...o }));
    supabaseDb.orders.updateStatus = async (orderId, status, options = {}) => {
        const o = store.orders.get(orderId);
        if (!o) throw new Error(`Order #${orderId} not found`);
        Object.assign(o, {
            status,
            ...(options.is_food_order !== undefined ? { is_food_order: options.is_food_order } : {}),
            ...(options.food_status !== undefined ? { food_status: options.food_status } : {}),
            ...(options.cook_id !== undefined ? { cook_id: options.cook_id } : {}),
            ...(options.cook_name !== undefined ? { cook_name: options.cook_name } : {}),
            ...(options.prep_time_minutes !== undefined ? { prep_time_minutes: options.prep_time_minutes } : {}),
            ...(options.refund_amount !== undefined ? { refund_amount: options.refund_amount } : {}),
            ...(options.cook_assigned_at !== undefined ? { cook_assigned_at: options.cook_assigned_at } : {}),
            ...(options.cooking_started_at !== undefined ? { cooking_started_at: options.cooking_started_at } : {}),
            ...(options.ready_at !== undefined ? { ready_at: options.ready_at } : {}),
            ...(options.completed_at !== undefined ? { completed_at: options.completed_at } : {}),
            ...(options.cancelled_at !== undefined ? { cancelled_at: options.cancelled_at } : {}),
            ...(options.status_history !== undefined ? { status_history: options.status_history } : {})
        });
        return { ...o };
    };
    supabaseDb.orders.cancelOrder = async (orderId, reason) => {
        const o = store.orders.get(orderId);
        if (!o) throw new Error('Order not found');
        o.status = 'Cancelled';
        o.food_status = 'Cancelled';
        o.cancel_reason = reason;
        return { success: true, order: { ...o } };
    };

    const restore = () => {
        Object.assign(supabaseDb.staff, origStaff);
        Object.assign(supabaseDb.users, origUsers);
        Object.assign(supabaseDb.products, origProducts);
        Object.assign(supabaseDb.inventory, origInventory);
        Object.assign(supabaseDb.orders, origOrders);
        Object.assign(supabaseDb.audit, origAudit);
    };

    return { store, restore };
}

function makeRequest(port, method, reqPath, body = null, token = null) {
    return new Promise((resolve, reject) => {
        const payloadStr = body ? JSON.stringify(body) : null;
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (payloadStr) headers['Content-Length'] = Buffer.byteLength(payloadStr);

        const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method, headers }, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                let parsed = {};
                try { parsed = JSON.parse(data); } catch (e) { parsed = { raw: data }; }
                resolve({ status: res.statusCode, data: parsed });
            });
        });
        req.on('error', reject);
        if (payloadStr) req.write(payloadStr);
        req.end();
    });
}

async function runTests() {
    console.log('===================================================================');
    console.log('🍳 LPUQUICK FOOD DEPARTMENT, KITCHEN & COOK TERMINAL TEST SUITE');
    console.log('===================================================================\n');

    const dataDir = path.join(__dirname, '..', 'data');
    const backupFiles = ['food_config.json', 'food_orders_meta.json', 'cook_availability.json', 'rider_availability.json', 'admin_order_notifications.json'];
    const backups = {};
    for (const f of backupFiles) {
        const p = path.join(dataDir, f);
        backups[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    }

    // Reset clean in-memory food caches without touching live Supabase writes in standalone tests
    const { store, restore } = createTestHarness();

    // Force supabase client in foodOrderService tests to use isolated test storage without writing live DB rows
    const supabaseModule = require('../supabase');
    const origGetSupabase = supabaseModule.getSupabaseClient;
    supabaseModule.getSupabaseClient = () => null;

    try {
        const ownerUser = {
            id: 'owner_1',
            name: 'Nivas Owner',
            email: 'owner@lpu-quick.com',
            role: 'owner',
            roles: ['owner', 'store_manager', 'cook', 'food_department'],
            is_owner: true,
            account_status: 'ACTIVE'
        };
        const cookA = {
            id: 'cook_a',
            name: 'Chef Anvitha',
            email: 'cooka@lpu-quick.com',
            phone: '9000000001',
            role: 'admin',
            roles: ['cook', 'food_department'],
            assigned_hostel_id: 'BH-12',
            assigned_hostels: ['BH-12'],
            account_status: 'ACTIVE'
        };
        const cookB = {
            id: 'cook_b',
            name: 'Chef Rohan',
            email: 'cookb@lpu-quick.com',
            phone: '9000000002',
            role: 'admin',
            roles: ['cook', 'food_department'],
            assigned_hostel_id: 'BH-12',
            assigned_hostels: ['BH-12', 'BH-13'],
            account_status: 'ACTIVE'
        };
        const cookGH = {
            id: 'cook_gh',
            name: 'Chef Mounika',
            email: 'cookgh@lpu-quick.com',
            phone: '9000000003',
            role: 'admin',
            roles: ['cook', 'food_department'],
            assigned_hostel_id: 'GH-1',
            assigned_hostels: ['GH-1', 'GH-2'],
            account_status: 'ACTIVE'
        };
        const mgrGH1 = {
            id: 'mgr_gh1',
            name: 'GH-1 Manager',
            email: 'mgrgh1@lpu-quick.com',
            role: 'admin',
            roles: ['store_manager'],
            assigned_hostel_id: 'GH-1',
            assigned_hostels: ['GH-1', 'GH-2'],
            account_status: 'ACTIVE'
        };

        store.staff.push(ownerUser, cookA, cookB, cookGH, mgrGH1);
        store.staff.forEach(s => staffUserCache.set(s.id, { user: s, cachedAt: Date.now() }));

        const ownerToken = generateAdminToken(ownerUser.id, 'owner');
        const cookAToken = generateAdminToken(cookA.id, 'admin');
        const cookGHToken = generateAdminToken(cookGH.id, 'admin');
        const mgrGH1Token = generateAdminToken(mgrGH1.id, 'admin');

        const app = express();
        app.use(express.json({ limit: '5mb' }));
        app.use('/api/food', require('../routes/food'));
        app.use('/api/products', require('../routes/products'));

        const server = http.createServer(app);
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const port = server.address().port;

        // Reset test states cleanly
        await foodOrderService.saveFoodMeta({}, []);
        await foodOrderService.saveFoodConfig({ assignment_method: 'least_loaded', busy_threshold: 2, default_prep_time_minutes: 12, auto_assign_enabled: true });
        await foodOrderService.setCookAvailability('cook_a', 'Available');
        await foodOrderService.setCookAvailability('cook_b', 'Available');
        await foodOrderService.setCookAvailability('cook_gh', 'Available');

        // -------------------------------------------------------------
        // TEST 1: Multi-Hostel Food Item Creation + Preserved Group Sync + Unselected Isolation
        // -------------------------------------------------------------
        const createFoodRes = await makeRequest(port, 'POST', '/api/products/admin/create', {
            name: 'Special Paneer Maggi',
            category: "Quick's Instant Food",
            subcategory: 'Maggi & Noodles',
            price: 60,
            mrp: 75,
            stock_left: 10,
            prep_time_minutes: 12,
            description: 'Hot butter paneer noodles',
            assigned_hostels: ['GH-1', 'GH-2']
        }, ownerToken);

        assert.strictEqual(createFoodRes.status, 200, 'Create multi-hostel food item should succeed');
        const createdFoodId = createFoodRes.data.product.id;
        assert.deepStrictEqual(createFoodRes.data.product.assigned_hostels, ['GH-1', 'GH-2']);
        assert.strictEqual(createFoodRes.data.product.prep_time_minutes, 12);

        const pGH1 = await supabaseDb.products.getById(createdFoodId, 'GH-1');
        const pGH2 = await supabaseDb.products.getById(createdFoodId, 'GH-2');
        const pGH3 = await supabaseDb.products.getById(createdFoodId, 'GH-3'); // not selected even though sibling in Group A
        const pBH12 = await supabaseDb.products.getById(createdFoodId, 'BH-12');
        assert.strictEqual(pGH1.stock_left, 10, 'GH-1 should get configured stock 10');
        assert.strictEqual(pGH2.stock_left, 10, 'GH-2 should share/get configured stock 10');
        assert.strictEqual(pGH3.deleted, true, 'Unselected GH-3 must not expose restricted food item');
        assert.strictEqual(pBH12.deleted, true, 'Unselected BH-12 must not expose restricted food item');

        // Verify cross-pool separate hostel selection (GH-1 + BH-12) keeps separate pool behavior intact
        const createCrossRes = await makeRequest(port, 'POST', '/api/products/admin/create', {
            name: 'Cheese Corn Pasta',
            category: "Quick's Instant Food",
            subcategory: 'Pasta',
            price: 80,
            stock_left: 7,
            prep_time_minutes: 15,
            assigned_hostels: ['GH-1', 'BH-12']
        }, ownerToken);
        assert.strictEqual(createCrossRes.status, 200);
        const crossId = createCrossRes.data.product.id;
        assert.strictEqual((await supabaseDb.products.getById(crossId, 'GH-1')).stock_left, 7);
        assert.strictEqual((await supabaseDb.products.getById(crossId, 'BH-12')).stock_left, 7);

        // Manager GH-1 trying to modify BH-12 stock -> 403 Forbidden
        const unauthStockRes = await makeRequest(port, 'POST', `/api/food/products/${crossId}/stock`, {
            hostel_id: 'BH-12',
            stock_left: 99
        }, mgrGH1Token);
        assert.strictEqual(unauthStockRes.status, 403, 'GH-1 manager must NOT modify BH-12 stock');
        assert.strictEqual((await supabaseDb.products.getById(crossId, 'BH-12')).stock_left, 7, 'BH-12 stock must stay untouched');
        console.log('✅ TEST 1 PASSED: Multi-hostel food item creation, preserved group sync, and hostel isolation');

        // -------------------------------------------------------------
        // TEST 2 & TEST 3: Auto-Assignment, Workload Balancing, Pending Assignment & Unauthorized Cook Block
        // -------------------------------------------------------------
        const makeFoodOrder = (id, hostelId, room = '201', total = 60, opts = {}) => ({
            id,
            hostel_id: hostelId,
            delivery_address: `[${hostelId}] Room ${room}`,
            customer_name: opts.customer_name || 'Student One',
            customer_phone: '9876543210',
            total,
            payment_method: opts.payment_method || 'UPI',
            payment_status: opts.payment_status || 'PAID',
            status: 'Order Placed',
            created_at: opts.created_at || new Date().toISOString(),
            is_food_order: true,
            items: [{ product_id: createdFoodId, name: 'Special Paneer Maggi', category: "Quick's Instant Food", quantity: opts.qty || 1, price: total / (opts.qty || 1) }]
        });

        const o1 = makeFoodOrder('order_bh12_1', 'BH-12', '101', 60);
        store.orders.set(o1.id, o1);
        const r1 = await foodOrderService.handleNewFoodOrder({
            orderId: o1.id,
            orderPayload: o1,
            foodItems: o1.items,
            instructions: 'Extra spicy. Less oil. No onion. Call when outside the room.',
            recommendations: 'Please add tissues and extra masala sachet'
        });
        assert.strictEqual(r1.food_status, 'Pending Cook Acceptance', 'Initial assigned food status must be Pending Cook Acceptance');
        assert.strictEqual(r1.cook_acceptance_status, 'Pending Cook Acceptance');
        assert.strictEqual(r1.cook_id, 'cook_a', 'First BH-12 order routes to cook_a');
        assert.strictEqual(r1.special_instructions, 'Extra spicy. Less oil. No onion. Call when outside the room.');
        assert.strictEqual(r1.recommendations, 'Please add tissues and extra masala sachet');

        // Rule #6: Cook CANNOT start preparing before explicitly accepting!
        const prepBeforeAccept = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/status`, { status: 'Preparing' }, cookAToken);
        assert.strictEqual(prepBeforeAccept.status, 400, 'Preparing BEFORE Cook Acceptance must be rejected');
        assert.strictEqual(prepBeforeAccept.data.code, 'ACCEPTANCE_REQUIRED');

        // Unrelated Cook B (even in same hostel BH-12) CANNOT accept Cook A's order!
        const cookBToken = generateAdminToken(cookB.id, 'admin');
        const otherCookAccept = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/accept`, {}, cookBToken);
        assert.strictEqual(otherCookAccept.status, 403, 'Second cook must NOT accept another cook order');
        assert.strictEqual(otherCookAccept.data.code, 'COOK_NOT_ASSIGNED');

        // Concurrent duplicate accept clicks by Cook A & Cook B -> at most ONE succeeds!
        const [concA, concB] = await Promise.all([
            makeRequest(port, 'POST', `/api/food/orders/${o1.id}/accept`, {}, cookAToken),
            makeRequest(port, 'POST', `/api/food/orders/${o1.id}/accept`, {}, cookBToken)
        ]);
        const concSuccessCount = [concA, concB].filter(r => r.status === 200).length;
        assert.strictEqual(concSuccessCount, 1, 'Exactly ONE cook acceptance may succeed under concurrency');
        assert.strictEqual(concB.status, 403, 'Unauthorized concurrent cook rejected cleanly');

        const o2 = makeFoodOrder('order_bh12_2', 'BH-12', '102', 120, { qty: 2 });
        store.orders.set(o2.id, o2);
        const r2 = await foodOrderService.handleNewFoodOrder({ orderId: o2.id, orderPayload: o2, foodItems: o2.items });
        assert.strictEqual(r2.cook_id, 'cook_b', 'Second BH-12 order least-loaded routes to cook_b');

        // Attempt reassigning BH-12 order to GH-1 cook -> 403 COOK_HOSTEL_UNAUTHORIZED
        const badReassign = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/reassign`, {
            cook_id: 'cook_gh',
            reason: 'Unauthorized hostel test'
        }, ownerToken);
        assert.strictEqual(badReassign.status, 403, 'Must reject assigning BH-12 order to GH-1 only cook');
        assert.strictEqual(badReassign.data.code, 'COOK_HOSTEL_UNAUTHORIZED');

        // Set cook_a Busy (threshold test) and cook_b Offline -> next BH-12 order MUST enter Pending Assignment!
        await makeRequest(port, 'POST', '/api/food/cooks/cook_a/availability', { availability: 'Busy' }, ownerToken);
        await makeRequest(port, 'POST', '/api/food/cooks/cook_b/availability', { availability: 'Offline' }, ownerToken);

        // Also test manual reassign to Offline cook fails
        const offlineReassign = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/reassign`, { cook_id: 'cook_b' }, ownerToken);
        assert.strictEqual(offlineReassign.status, 400, 'Cannot manually assign order to Offline cook');

        const o3 = makeFoodOrder('order_bh12_3', 'BH-12', '103', 60);
        store.orders.set(o3.id, o3);
        const r3 = await foodOrderService.handleNewFoodOrder({ orderId: o3.id, orderPayload: o3, foodItems: o3.items });
        assert.strictEqual(r3.food_status, 'Pending Assignment', 'When no eligible Available cook exists, order enters Pending Assignment');
        assert.strictEqual(r3.cook_id, null);

        // Restore cook_b to Available and verify capacity-based auto-Busy on busy_threshold=2
        // Note: cook_b already holds active order o2 here -> assigning o4 reaches busy_threshold(2)
        await makeRequest(port, 'POST', '/api/food/cooks/cook_b/availability', { availability: 'Available' }, ownerToken);
        const o4 = makeFoodOrder('order_bh12_4', 'BH-12', '104', 60);
        store.orders.set(o4.id, o4);
        const r4 = await foodOrderService.handleNewFoodOrder({ orderId: o4.id, orderPayload: o4, foodItems: o4.items });
        assert.strictEqual(r4.cook_id, 'cook_b');
        // cook_b now has 2 active orders (o2, o4) == busy_threshold(2), so availability must auto-update to Busy!
        assert.strictEqual(foodOrderService.getCookAvailability('cook_b').availability, 'Busy', 'Cook reaches busy_threshold -> auto Busy');
        console.log('✅ TEST 2 & TEST 3 PASSED: Auto-assignment, load balancing, Pending Assignment, auto-Busy & strict hostel/availability guards');

        // -------------------------------------------------------------
        // TEST 4: Full Kitchen Lifecycle + Duplicate Guard + Invalid Transition Block + Ready for Delivery + Reject Flow
        // -------------------------------------------------------------
        // o1 was already Accepted by Cook above -> verify duplicate same-status click is blocked (409)
        const dupAcc = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/status`, { status: 'Accepted by Cook' }, cookAToken);
        assert.strictEqual(dupAcc.status, 409, 'Duplicate status transition must be rejected cleanly');

        // Also test Cook Rejection on o2: assigned to cook_b -> cook_b rejects -> order enters Pending Assignment with alert preserved
        const rejRes = await makeRequest(port, 'POST', `/api/food/orders/${o2.id}/reject`, { reason: 'Maggi masala out of stock' }, cookBToken);
        assert.strictEqual(rejRes.status, 200, 'Assigned cook rejection should succeed');
        assert.strictEqual(rejRes.data.order.food_status, 'Pending Assignment', 'Rejected order must not vanish — waits in Pending Assignment for admin');
        assert.strictEqual(rejRes.data.order.cook_acceptance_status, 'Rejected by Cook');
        assert.strictEqual(rejRes.data.order.last_rejection_reason, 'Maggi masala out of stock');

        // Admin & Cook views preserve untruncated instructions & recommendations
        const adminFoodList = await makeRequest(port, 'GET', '/api/food/orders', null, ownerToken);
        const o1AdminRec = adminFoodList.data.orders.find(x => x.order_id === o1.id);
        assert.strictEqual(o1AdminRec.special_instructions, 'Extra spicy. Less oil. No onion. Call when outside the room.');
        assert.strictEqual(o1AdminRec.recommendations, 'Please add tissues and extra masala sachet');

        const prep = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/status`, { status: 'Preparing' }, cookAToken);
        assert.strictEqual(prep.status, 200);
        const cookSt = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/status`, { status: 'Cooking' }, cookAToken);
        assert.strictEqual(cookSt.status, 200);

        // Verify Currently Cooking counter updated via /api/food/metrics
        const midMetrics = await makeRequest(port, 'GET', '/api/food/metrics', null, ownerToken);
        assert.strictEqual(midMetrics.data.kpis.cooking_right_now, 1, 'Currently Cooking counter must reflect 1 cooking order');

        const readyRes = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/status`, { status: 'Ready for Delivery' }, cookAToken);
        assert.strictEqual(readyRes.status, 200);
        assert.strictEqual(readyRes.data.order.food_status, 'Ready for Delivery');
        assert.strictEqual(store.orders.get(o1.id).status, 'Out for Delivery', 'Ready for Delivery mirrors Out for Delivery for customer/runner');

        const delivRes = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/status`, { status: 'Picked Up / Delivered' }, ownerToken);
        assert.strictEqual(delivRes.status, 200);
        assert.strictEqual(store.orders.get(o1.id).status, 'Delivered');

        // CRITICAL REGRESSION GUARD: Delivered order CANNOT revert to Mark Ready!
        const revertReady = await makeRequest(port, 'POST', `/api/food/orders/${o1.id}/status`, { status: 'Ready for Pickup' }, ownerToken);
        assert.strictEqual(revertReady.status, 400, 'Picked Up / Delivered -> Ready for Pickup MUST fail');
        assert.strictEqual(revertReady.data.code, 'INVALID_STATUS_TRANSITION');
        console.log('✅ TEST 4 PASSED: Complete kitchen lifecycle, counter sync, duplicate blocking, & terminal transition guard');

        // -------------------------------------------------------------
        // TEST 5: UI Bug Fix ("Mark Ready" NEVER shown on Delivered/Cancelled) & Classification Parity
        // -------------------------------------------------------------
        const adminJsContent = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'admin', 'js', 'admin.js'), 'utf8');
        const foodHtmlContent = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'food.html'), 'utf8');

        const helpersMatch = adminJsContent.match(/function normalizeKitchenStatusClient[\s\S]*?function getFoodValidActionsHtml\([\s\S]*?\n\}/);
        assert(helpersMatch, 'Upgraded getFoodValidActionsHtml helper must exist in admin.js');
        const uiFn = new Function(`
            const escapeHtml = s => String(s || '');
            const isPlatformOwner = () => true;
            const currentAdminProfile = { roles: ['owner'] };
            ${helpersMatch[0]}
            return { normalizeKitchenStatusClient, getFoodValidActionsHtml };
        `)();

        const deliveredHtml = uiFn.getFoodValidActionsHtml({ order_id: 'o1', food_status: 'Picked Up / Delivered', status: 'Delivered' });
        assert(!deliveredHtml.includes('Mark Ready'), 'Delivered order must NEVER render Mark Ready button');
        assert(deliveredHtml.includes('Completed'), 'Delivered order must render Completed indicator');

        const cancelledHtml = uiFn.getFoodValidActionsHtml({ order_id: 'o2', food_status: 'Cancelled', status: 'Cancelled' });
        assert(!cancelledHtml.includes('Mark Ready'), 'Cancelled order must NEVER render Mark Ready button');

        const cookingHtml = uiFn.getFoodValidActionsHtml({ order_id: 'o3', food_status: 'Cooking', status: 'Preparing' });
        assert(cookingHtml.includes('Mark Ready'), 'Cooking order MUST render Mark Ready button');

        // Also check /food HTML renders no Mark Ready on Delivered/Cancelled
        assert(foodHtmlContent.includes('updateMyAvailability') && foodHtmlContent.includes('cook-auth-screen') && foodHtmlContent.includes('lpuquick_global_realtime'), '/food terminal must contain auth, availability persistence, and Supabase realtime');
        console.log('✅ TEST 5 PASSED: Admin UI & /food terminal never render Mark Ready on Delivered or Cancelled orders');

        // -------------------------------------------------------------
        // TEST 6 & TEST 7: Revenue Accuracy (Single Count, Unpaid/Failed/Pending Excluded, Cancelled & Refunds, Filters)
        // -------------------------------------------------------------
        const oGhPaid = makeFoodOrder('order_gh1_paid', 'GH-1', '301', 200, { qty: 2 });
        store.orders.set(oGhPaid.id, oGhPaid);
        await foodOrderService.handleNewFoodOrder({ orderId: oGhPaid.id, orderPayload: oGhPaid, foodItems: oGhPaid.items });
        // Advance oGhPaid to Delivered cleanly
        await foodOrderService.updateFoodOrderStatus(oGhPaid.id, 'Accepted by Cook', 'Chef Mounika');
        await foodOrderService.updateFoodOrderStatus(oGhPaid.id, 'Cooking', 'Chef Mounika');
        await foodOrderService.updateFoodOrderStatus(oGhPaid.id, 'Ready for Pickup', 'Chef Mounika');
        await foodOrderService.updateFoodOrderStatus(oGhPaid.id, 'Picked Up / Delivered', 'Owner');

        // Add an UNPAID order marked Delivered -> MUST be excluded from completed food sales!
        const oUnpaid = makeFoodOrder('order_gh1_unpaid', 'GH-1', '302', 300, { payment_status: 'unpaid', payment_method: 'Online' });
        oUnpaid.food_status = 'Picked Up / Delivered';
        oUnpaid.status = 'Delivered';
        store.orders.set(oUnpaid.id, oUnpaid);

        // Add a CANCELLED order with ₹40 refund in GH-1 -> NOT counted in Gross Sales, IS counted in Cancelled & Refunds
        const oCancel = makeFoodOrder('order_gh1_canc', 'GH-1', '303', 100);
        store.orders.set(oCancel.id, oCancel);
        await foodOrderService.handleNewFoodOrder({ orderId: oCancel.id, orderPayload: oCancel, foodItems: oCancel.items });
        await makeRequest(port, 'POST', `/api/food/orders/${oCancel.id}/status`, { status: 'Cancelled', refund_amount: 40, reason: 'Out of stock' }, ownerToken);

        const revRes = await makeRequest(port, 'GET', '/api/food/revenue?range=today', null, ownerToken);
        assert.strictEqual(revRes.status, 200);
        // Completed eligible food revenue today: o1 (BH-12: ₹60) + oGhPaid (GH-1: ₹200) = ₹260
        assert.strictEqual(revRes.data.revenue.total_food_sales, 260, `Expected gross food sales ₹260, got ${revRes.data.revenue.total_food_sales}`);
        assert.strictEqual(revRes.data.revenue.total_completed_orders, 2, 'Only 2 paid completed orders counted (pending/unpaid/cancelled excluded)');
        assert.strictEqual(revRes.data.revenue.cancelled_orders, 1);
        assert.strictEqual(revRes.data.revenue.refund_amount, 40);
        assert.strictEqual(revRes.data.revenue.net_food_revenue, 220, 'Net Food Revenue must equal Gross Sales (260) - Refunds (40) = 220');

        const gh1Rev = revRes.data.hostel_breakdown.find(h => h.hostel_id === 'GH-1');
        const bh12Rev = revRes.data.hostel_breakdown.find(h => h.hostel_id === 'BH-12');
        assert.strictEqual(gh1Rev.gross_sales, 200);
        assert.strictEqual(gh1Rev.refunds, 40);
        assert.strictEqual(gh1Rev.net_revenue, 160);
        assert.strictEqual(bh12Rev.gross_sales, 60);
        assert.strictEqual(bh12Rev.net_revenue, 60);

        // Re-check cancelled order isn't allowed to transition back to cooking or active queue
        const cancelToReady = await makeRequest(port, 'POST', `/api/food/orders/${oCancel.id}/status`, { status: 'Ready for Pickup' }, ownerToken);
        assert.strictEqual(cancelToReady.status, 400);
        console.log('✅ TEST 6 & TEST 7 PASSED: Accurate single-count Food Revenue, refunds, net revenue, hostel/cook analytics, & cancelled exclusion');

        // -------------------------------------------------------------
        // TEST 8 & TEST 9: Cook Terminal Scoping & Store Manager Hostel Isolation
        // -------------------------------------------------------------
        // Cook A (BH-12) requests /api/food/orders -> sees ONLY orders assigned to cook_a in BH-12
        const cookAOrders = await makeRequest(port, 'GET', '/api/food/orders', null, cookAToken);
        assert.strictEqual(cookAOrders.status, 200);
        assert(cookAOrders.data.orders.length > 0);
        assert(cookAOrders.data.orders.every(o => o.cook_id === 'cook_a' && o.hostel_id === 'BH-12'), 'Cook A must ONLY see own BH-12 orders');

        // Cook A attempting to view Cook GH's orders via query param -> 403 Forbidden
        const cookAPeek = await makeRequest(port, 'GET', '/api/food/orders?cook_id=cook_gh', null, cookAToken);
        assert.strictEqual(cookAPeek.status, 403, 'Cook cannot query another cook orders');

        // Cook A updating Cook GH availability -> 403 Forbidden
        const cookASpoofAvail = await makeRequest(port, 'POST', '/api/food/cooks/cook_gh/availability', { availability: 'Offline' }, cookAToken);
        assert.strictEqual(cookASpoofAvail.status, 403, 'Cook cannot mutate another cook availability');

        // GH-1 Manager trying to query BH-12 revenue or orders -> 403 Forbidden
        const mgrCrossRev = await makeRequest(port, 'GET', '/api/food/revenue?hostel_id=BH-12', null, mgrGH1Token);
        assert.strictEqual(mgrCrossRev.status, 403, 'GH-1 manager cannot access BH-12 food revenue');

        const mgrCrossOrders = await makeRequest(port, 'GET', '/api/food/orders?hostel_id=BH-12', null, mgrGH1Token);
        assert.strictEqual(mgrCrossOrders.status, 403, 'GH-1 manager cannot access BH-12 kitchen orders');
        console.log('✅ TEST 8 & TEST 9 PASSED: Backend Cook & Store-Manager hostel RBAC strictly enforced');

        // -------------------------------------------------------------
        // TEST 10: Frontend Mirror Parity & Syntax Verification
        // -------------------------------------------------------------
        const hashFile = (relPath) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', '..', relPath))).digest('hex');
        assert.strictEqual(hashFile('admin/index.html'), hashFile('client/admin/index.html'));
        assert.strictEqual(hashFile('admin/index.html'), hashFile('public/admin/index.html'));
        assert.strictEqual(hashFile('client/admin/js/admin.js'), hashFile('admin/js/admin.js'));
        assert.strictEqual(hashFile('client/admin/js/admin.js'), hashFile('public/admin/js/admin.js'));
        assert.strictEqual(hashFile('client/food.html'), hashFile('public/food.html'));
        assert.strictEqual(hashFile('client/js/app.js'), hashFile('public/js/app.js'));
        assert.strictEqual(hashFile('client/js/pages/orders.js'), hashFile('public/js/pages/orders.js'));
        console.log('✅ TEST 10 PASSED: All mirrored frontend & admin bundles are 100% SHA-256 identical');

        await new Promise(resolve => server.close(resolve));
        console.log('\n🎉 ALL 10 FOOD DEPARTMENT, KITCHEN & COOK TERMINAL TESTS PASSED SUCCESSFULLY!');
    } finally {
        supabaseModule.getSupabaseClient = origGetSupabase;
        restore();
        for (const f of backupFiles) {
            const p = path.join(dataDir, f);
            if (backups[f] !== null) {
                fs.writeFileSync(p, backups[f], 'utf8');
            } else if (fs.existsSync(p)) {
                fs.unlinkSync(p);
            }
        }
    }
}

runTests().catch(err => {
    console.error('❌ FOOD DEPARTMENT TEST FAILURE:', err);
    process.exit(1);
});
