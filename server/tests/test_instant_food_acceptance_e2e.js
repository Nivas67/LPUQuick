const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const express = require('express');

process.env.ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || 'test_secret_for_instant_food_e2e_12345';
process.env.JWT_SECRET = process.env.JWT_SECRET || process.env.ADMIN_SESSION_SECRET;
process.env.CUSTOMER_SESSION_SECRET = process.env.CUSTOMER_SESSION_SECRET || 'test_customer_secret_instant_food_e2e_99';

const realtime = require('../realtime');
const supabaseDb = require('../db/supabaseDb');
const checkoutSettingsService = require('../services/checkoutSettingsService');
const orderModeService = require('../services/orderModeService');
const { generateAdminToken, staffUserCache } = require('../middleware/adminAuth');
const { issueCustomerSessionToken } = require('../services/customerAuth');

function makeRequest(port, method, reqPath, body = null, token = null, extraHeaders = {}) {
    return new Promise((resolve, reject) => {
        const payloadStr = body ? JSON.stringify(body) : null;
        const headers = { 'Content-Type': 'application/json', ...extraHeaders };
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
    console.log('=======================================================================');
    console.log('🍽️  LPUQUICK INSTANT FOOD INSTRUCTIONS, RECOMMENDATIONS & COOK ACCEPT E2E');
    console.log('=======================================================================\n');

    const dataDir = path.join(__dirname, '..', 'data');
    const backupFiles = ['food_config.json', 'food_orders_meta.json', 'cook_availability.json', 'rider_availability.json', 'admin_order_notifications.json', 'order_snapshots.json'];
    const backups = {};
    for (const f of backupFiles) {
        const p = path.join(dataDir, f);
        backups[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    }

    const supabaseModule = require('../supabase');
    const origGetSupabase = supabaseModule.getSupabaseClient;
    const origStaff = { ...supabaseDb.staff };
    const origUsers = { ...supabaseDb.users };
    const origProducts = { ...supabaseDb.products };
    const origInventory = { ...supabaseDb.inventory };
    const origCart = { ...supabaseDb.cart };
    const origOrders = { ...supabaseDb.orders };
    const origAudit = { ...supabaseDb.audit };
    const origAvail = { ...supabaseDb.availability };
    const origBlacklist = { ...supabaseDb.blacklist };
    const origGetSettings = checkoutSettingsService.getSettings;
    const origGetStoreSettings = orderModeService.getStoreSettings;

    // Intercept realtime broadcasts to verify Cook Notifications, Rejection Alerts & Customer Updates
    const emittedEvents = [];
    const origBroadcastFoodOrderPlaced = realtime.broadcastFoodOrderPlaced;
    const origBroadcastFoodStatusUpdate = realtime.broadcastFoodStatusUpdate;
    const origBroadcastFoodOrderRejected = realtime.broadcastFoodOrderRejected;
    const origBroadcastStatusUpdate = realtime.broadcastStatusUpdate;
    const origBroadcastOrderPlaced = realtime.broadcastOrderPlaced;

    realtime.broadcastFoodOrderPlaced = (d) => { emittedEvents.push({ ev: 'FOOD_ORDER_PLACED', data: d }); origBroadcastFoodOrderPlaced(d); };
    realtime.broadcastFoodStatusUpdate = (d) => { emittedEvents.push({ ev: 'FOOD_STATUS_UPDATE', data: d }); origBroadcastFoodStatusUpdate(d); };
    realtime.broadcastFoodOrderRejected = (d) => { emittedEvents.push({ ev: 'FOOD_ORDER_REJECTED', data: d }); origBroadcastFoodOrderRejected(d); };
    realtime.broadcastStatusUpdate = (orderId, status, riderName, extra) => {
        emittedEvents.push({ ev: 'STATUS_UPDATE', data: { orderId, status, riderName, extra } });
        origBroadcastStatusUpdate(orderId, status, riderName, extra);
    };
    realtime.broadcastOrderPlaced = (o) => { emittedEvents.push({ ev: 'NEW_ORDER', data: o }); origBroadcastOrderPlaced(o); };

    const foodOrderService = require('../services/foodOrderService');

    const store = {
        products: new Map(),
        inventories: { 'BH-12': {}, 'GH-1': {} },
        orders: new Map(),
        users: new Map(),
        staff: [],
        snapshots: {}
    };

    try {
        const ownerUser = { id: 'owner_e2e', name: 'Owner E2E', email: 'owner@lpu.in', role: 'owner', roles: ['owner', 'store_manager', 'cook', 'food_department'], is_owner: true, account_status: 'ACTIVE' };
        const cookBH12A = { id: 'cook_bh12_a', name: 'Chef Aarav', email: 'chefa@lpu.in', phone: '9111111111', role: 'admin', roles: ['cook', 'food_department'], assigned_hostel_id: 'BH-12', assigned_hostels: ['BH-12'], account_status: 'ACTIVE' };
        const cookBH12B = { id: 'cook_bh12_b', name: 'Chef Kabir', email: 'chefb@lpu.in', phone: '9222222222', role: 'admin', roles: ['cook', 'food_department'], assigned_hostel_id: 'BH-12', assigned_hostels: ['BH-12'], account_status: 'ACTIVE' };
        const cookGH1 = { id: 'cook_gh1_only', name: 'Chef Priya', email: 'chefp@lpu.in', phone: '9333333333', role: 'admin', roles: ['cook', 'food_department'], assigned_hostel_id: 'GH-1', assigned_hostels: ['GH-1'], account_status: 'ACTIVE' };
        const studentUser = { id: 'cust_student_1', name: 'Riya Sharma', email: 'riya@gmail.com', phone: '9876543210', role: 'student', hostel_id: 'BH-12', account_status: 'ACTIVE' };

        store.staff.push(ownerUser, cookBH12A, cookBH12B, cookGH1);
        store.staff.forEach(s => staffUserCache.set(s.id, { user: s, cachedAt: Date.now() }));
        store.users.set(studentUser.id, studentUser);

        store.products.set('prod_food_maggi', {
            id: 'prod_food_maggi',
            name: 'Special Butter Maggi',
            category: "Quick's Instant Food",
            subcategory: 'Maggi & Noodles',
            price: 60,
            mrp: 75,
            prep_time_minutes: 12,
            hostel_id: 'BH-12',
            assigned_hostels: ['BH-12'],
            image_url: 'https://example.com/maggi.jpg'
        });
        store.products.set('prod_snack_lays', {
            id: 'prod_snack_lays',
            name: 'Lays Classic Salted',
            category: 'Snacks & Beverages',
            subcategory: 'Chips',
            price: 40,
            mrp: 40,
            hostel_id: 'BH-12',
            assigned_hostels: ['BH-12'],
            image_url: 'https://example.com/lays.jpg'
        });
        store.inventories['BH-12']['prod_food_maggi'] = { stock_left: 20, in_stock: true, deleted: false };
        store.inventories['BH-12']['prod_snack_lays'] = { stock_left: 20, in_stock: true, deleted: false };

        supabaseModule.getSupabaseClient = () => null;
        checkoutSettingsService.getSettings = async () => ({
            offers_enabled: false,
            free_delivery_enabled: true,
            free_delivery_threshold: 0,
            delivery_fee: 0,
            handling_fee: 1,
            handling_fee_enabled: true,
            min_cart_value: 35
        });
        orderModeService.getStoreSettings = async () => ({
            delivery_enabled: true,
            takeaway_enabled: true,
            maintenance_fee: 2,
            pickup_details: { store_name: 'LPUQuick Store', pickup_address: 'Ground Floor', pickup_contact: '9000000000', pickup_hours: '8PM-3AM' }
        });

        supabaseDb.staff.getAllStaff = async () => store.staff.map(s => ({ ...s }));
        supabaseDb.users.getUserById = async (id) => store.staff.find(s => s.id === id) || store.users.get(id) || null;
        supabaseDb.users.getById = async (id) => store.users.get(id) || null;
        supabaseDb.audit.logAction = async () => ({ success: true });
        supabaseDb.cart.clearCart = async () => ({ success: true });
        supabaseDb.cart.getCart = async () => ({ items: [] });

        supabaseDb.inventory.getHostelInventory = async (h) => ({ ...(store.inventories[h] || {}) });
        supabaseDb.inventory.setProductStock = async (h, pid, upd) => {
            store.inventories[h] = store.inventories[h] || {};
            store.inventories[h][pid] = { stock_left: Math.max(0, Number(upd.stock_left) || 0), in_stock: Boolean(upd.in_stock), deleted: Boolean(upd.deleted) };
            return store.inventories[h][pid];
        };

        supabaseDb.products.getById = async (id, h) => {
            const p = store.products.get(id);
            if (!p) return null;
            const inv = (store.inventories[h || 'BH-12'] || {})[id] || { stock_left: 0, in_stock: false, deleted: false };
            return { ...p, ...inv };
        };
        supabaseDb.products.getByIds = async (ids, h) => {
            return (ids || []).map(id => {
                const p = store.products.get(id);
                if (!p) return null;
                const inv = (store.inventories[h || 'BH-12'] || {})[id] || { stock_left: 0, in_stock: false, deleted: false };
                return { ...p, ...inv };
            }).filter(Boolean);
        };
        supabaseDb.products.getAll = async ({ hostel_id } = {}) => {
            return Array.from(store.products.values()).map(p => ({ ...p, ...(store.inventories[hostel_id || 'BH-12']?.[p.id] || { stock_left: 10, in_stock: true }) }));
        };
        supabaseDb.availability.getStatus = async () => ({ is_locked: false });
        supabaseDb.blacklist.isUserBlacklisted = async () => ({ isBlacklisted: false });

        supabaseDb.orders.saveOrderSnapshot = (orderId, items, hostelId, extraMeta) => {
            store.snapshots[orderId] = { order_id: orderId, items, hostel_id: hostelId, ...extraMeta };
        };
        supabaseDb.orders.getOrderSnapshot = (orderId) => store.snapshots[orderId] || null;
        supabaseDb.orders.getAllOrderSnapshots = () => ({ ...store.snapshots });

        supabaseDb.orders.createOrder = async (payload, items) => {
            for (const it of items) {
                const inv = store.inventories[payload.hostel_id]?.[it.product_id];
                if (inv) inv.stock_left = Math.max(0, inv.stock_left - (Number(it.quantity) || 1));
            }
            const rec = {
                ...payload,
                items: items.map(it => ({ ...it, unit_price: it.price })),
                order_items: items.map(it => ({ product_id: it.product_id, quantity: it.quantity, unit_price: it.price, products: store.products.get(it.product_id) })),
                created_at: new Date().toISOString()
            };
            store.orders.set(rec.id, rec);
            supabaseDb.orders.saveOrderSnapshot(rec.id, rec.items, rec.hostel_id, payload);
            return { ...rec, stockUpdates: [] };
        };
        supabaseDb.orders.getOrderById = async (id) => {
            const o = store.orders.get(id);
            return o ? { ...o } : null;
        };
        supabaseDb.orders.getAllOrders = async () => Array.from(store.orders.values()).map(o => ({ ...o }));
        supabaseDb.orders.getOrdersByUser = async (uid) => {
            const all = Array.from(store.orders.values()).filter(o => o.user_id === uid).map(o => ({ ...o }));
            return {
                active: all.filter(o => !['Delivered', 'Cancelled'].includes(o.status)),
                past: all.filter(o => ['Delivered', 'Cancelled'].includes(o.status))
            };
        };
        supabaseDb.orders.updateStatus = async (orderId, status, options = {}) => {
            const o = store.orders.get(orderId);
            if (!o) throw new Error(`Order #${orderId} not found`);
            Object.assign(o, { status, ...options });
            return { ...o };
        };

        // Reset food registries cleanly for test
        await foodOrderService.saveFoodMeta({}, []);
        await foodOrderService.saveFoodConfig({ assignment_method: 'least_loaded', busy_threshold: 3, default_prep_time_minutes: 12, auto_assign_enabled: true });
        await foodOrderService.setCookAvailability(cookBH12A.id, 'Available');
        await foodOrderService.setCookAvailability(cookBH12B.id, 'Available');
        await foodOrderService.setCookAvailability(cookGH1.id, 'Available');

        const ownerToken = generateAdminToken(ownerUser.id, 'owner');
        const cookAToken = generateAdminToken(cookBH12A.id, 'admin');
        const cookBToken = generateAdminToken(cookBH12B.id, 'admin');
        const cookGHToken = generateAdminToken(cookGH1.id, 'admin');
        const studentToken = issueCustomerSessionToken(studentUser);

        const app = express();
        app.use(express.json());
        app.use('/api/checkout', require('../routes/checkout'));
        app.use('/api/food', require('../routes/food'));
        app.use('/api/orders', require('../routes/orders'));

        const server = http.createServer(app);
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const port = server.address().port;

        // ------------------------------------------------------------------
        // REQ 1, 2, 3, 4, 5: Checkout Instant Food with long untruncated
        // instructions + recommendations + realtime notification to Cook A
        // ------------------------------------------------------------------
        const longInstructions = '  Extra spicy, very less oil please, completely no onion or garlic, add extra Maggi masala packet, and please call me when standing right outside Room 405 corridor door — do not ring doorbell because roommate is sleeping!!  ';
        const longRecommendation = 'Please include two wooden forks and tissue paper. Also suggest if cheese topping is available next time!';
        // Intentionally non-empty string must be preserved verbatim (never truncated!)
        const expectedInstructions = longInstructions;

        const foodCheckoutRes = await makeRequest(port, 'POST', '/api/checkout', {
            orderId: 'order_food_e2e_1',
            userId: studentUser.id,
            hostel_id: 'BH-12',
            paymentMethod: 'Pay on Delivery',
            deliveryAddress: '[BH-12] BH-12 (Block A), Room 405',
            customerName: studentUser.name,
            customerPhone: studentUser.phone,
            customerEmail: studentUser.email,
            special_instructions: longInstructions,
            recommendations: longRecommendation,
            items: [{ product_id: 'prod_food_maggi', quantity: 2 }]
        }, null, { 'x-customer-token': studentToken });

        assert.strictEqual(foodCheckoutRes.status, 200, `Instant Food checkout must succeed, got ${foodCheckoutRes.status}: ${JSON.stringify(foodCheckoutRes.data)}`);
        assert.strictEqual(foodCheckoutRes.data.order.is_food_order, true);
        assert.strictEqual(foodCheckoutRes.data.order.food_status, 'Pending Cook Acceptance', 'Initial status must be Pending Cook Acceptance');
        assert.strictEqual(foodCheckoutRes.data.order.cook_id, 'cook_bh12_a', 'First BH-12 order assigned to Chef Aarav');
        assert.strictEqual(foodCheckoutRes.data.order.special_instructions, expectedInstructions, 'Exact instructions must be saved without truncation');
        assert.strictEqual(foodCheckoutRes.data.order.recommendations, longRecommendation, 'Exact recommendations must be saved without truncation');

        // Verify realtime cook notification emitted specifically for assigned cook
        const placedNotif = emittedEvents.find(e => e.ev === 'FOOD_ORDER_PLACED' && e.data?.order?.order_id === 'order_food_e2e_1');
        assert(placedNotif, 'Realtime FOOD_ORDER_PLACED notification must be sent');
        assert.strictEqual(placedNotif.data.target_cook_id, 'cook_bh12_a', 'Notification must target ONLY assigned cook');

        // Verify Admin (/api/food/orders, /api/orders/admin/detail) AND Cook A (/api/food/orders) see exact messages
        const cookAQueue = await makeRequest(port, 'GET', '/api/food/orders', null, cookAToken);
        const cookBQueue = await makeRequest(port, 'GET', '/api/food/orders', null, cookBToken);
        const cookGHQueue = await makeRequest(port, 'GET', '/api/food/orders', null, cookGHToken);
        assert.strictEqual(cookAQueue.data.orders.some(o => o.order_id === 'order_food_e2e_1'), true, 'Assigned cook must see order');
        assert.strictEqual(cookBQueue.data.orders.some(o => o.order_id === 'order_food_e2e_1'), false, 'Other BH-12 cook must NOT see Cook A order');
        assert.strictEqual(cookGHQueue.data.orders.length, 0, 'Unrelated GH-1 cook must NOT see BH-12 order');

        const cookOrder = cookAQueue.data.orders.find(o => o.order_id === 'order_food_e2e_1');
        assert.strictEqual(cookOrder.special_instructions, expectedInstructions);
        assert.strictEqual(cookOrder.recommendations, longRecommendation);

        const adminDetailRes = await makeRequest(port, 'GET', '/api/orders/admin/detail/order_food_e2e_1', null, ownerToken);
        assert.strictEqual(adminDetailRes.status, 200);
        assert.strictEqual(adminDetailRes.data.order.special_instructions, expectedInstructions, 'Admin detail sees exact untruncated instructions');
        assert.strictEqual(adminDetailRes.data.order.recommendations, longRecommendation, 'Admin detail sees exact recommendations');
        assert.strictEqual(adminDetailRes.data.order.cook_name, 'Chef Aarav');

        console.log('✅ PASSED Reqs 1-5: Untruncated instructions, recommendations, Admin/Cook visibility & Cook realtime notification');

        // ------------------------------------------------------------------
        // REQ 6, 7, 8, 9, 10: Mandatory Acceptance Gate, Two-Cook Race Block,
        // Prep -> Ready for Delivery & Customer Live Tracking Updates
        // ------------------------------------------------------------------
        // Cannot start preparation OR cooking OR ready before accepting
        const badPrep = await makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_1/status', { status: 'Preparing' }, cookAToken);
        assert.strictEqual(badPrep.status, 400);
        assert.strictEqual(badPrep.data.code, 'ACCEPTANCE_REQUIRED');

        const badReady = await makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_1/status', { status: 'Ready for Delivery' }, cookAToken);
        assert.strictEqual(badReady.status, 400);

        // Concurrent accept attempt: Cook A + Cook B + Cook GH simultaneously -> ONLY Cook A wins
        const [accA, accB, accGH] = await Promise.all([
            makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_1/accept', {}, cookAToken),
            makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_1/accept', {}, cookBToken),
            makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_1/accept', {}, cookGHToken)
        ]);
        assert.strictEqual(accA.status, 200, 'Assigned Cook A accepts successfully');
        assert.strictEqual(accA.data.order.food_status, 'Accepted by Cook');
        assert.strictEqual(accB.status, 403, 'Second cook BH-12 B rejected');
        assert.strictEqual(accGH.status, 403, 'Out-of-hostel cook GH rejected');

        // Duplicate accept by Cook A -> 409
        const dupAccA = await makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_1/accept', {}, cookAToken);
        assert.strictEqual(dupAccA.status, 409);

        // Preparation -> Ready for Delivery
        const prepRes = await makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_1/status', { status: 'Preparing' }, cookAToken);
        assert.strictEqual(prepRes.status, 200);
        assert.strictEqual(prepRes.data.order.food_status, 'Preparing');

        const readyRes = await makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_1/status', { status: 'Ready for Delivery' }, cookAToken);
        assert.strictEqual(readyRes.status, 200);
        assert.strictEqual(readyRes.data.order.food_status, 'Ready for Delivery');
        assert.strictEqual(store.orders.get('order_food_e2e_1').status, 'Out for Delivery');

        // Customer APIs receive status, food_status, special_instructions & recommendations
        const custOrdersRes = await makeRequest(port, 'GET', `/api/orders/${studentUser.id}`, null, null, { 'x-customer-token': studentToken });
        assert.strictEqual(custOrdersRes.status, 200);
        const custO1 = custOrdersRes.data.active.find(o => o.id === 'order_food_e2e_1');
        assert.strictEqual(custO1.food_status, 'Ready for Delivery');
        assert.strictEqual(custO1.special_instructions, expectedInstructions);
        assert.strictEqual(custO1.recommendations, longRecommendation);

        // Verify realtime status events emitted for Customer/Admin
        assert(emittedEvents.some(e => e.ev === 'FOOD_STATUS_UPDATE' && e.data.status === 'Accepted by Cook'));
        assert(emittedEvents.some(e => e.ev === 'FOOD_STATUS_UPDATE' && e.data.status === 'Preparing'));
        assert(emittedEvents.some(e => e.ev === 'FOOD_STATUS_UPDATE' && e.data.status === 'Ready for Delivery'));

        console.log('✅ PASSED Reqs 6-10: Acceptance gate, concurrency protection, Preparing -> Ready for Delivery & Customer sync');

        // ------------------------------------------------------------------
        // EMPTY INSTRUCTIONS -> "No special instructions" + COOK REJECTION + ADMIN REASSIGNMENT
        // ------------------------------------------------------------------
        const emptyInstrOrderRes = await makeRequest(port, 'POST', '/api/checkout', {
            orderId: 'order_food_e2e_2',
            userId: studentUser.id,
            hostel_id: 'BH-12',
            paymentMethod: 'Pay on Delivery',
            deliveryAddress: '[BH-12] BH-12 (Block B), Room 110',
            customerName: studentUser.name,
            customerPhone: studentUser.phone,
            customerEmail: studentUser.email,
            special_instructions: '   ',
            recommendations: '',
            items: [{ product_id: 'prod_food_maggi', quantity: 1 }]
        }, null, { 'x-customer-token': studentToken });

        assert.strictEqual(emptyInstrOrderRes.status, 200);
        const o2CookId = emptyInstrOrderRes.data.order.cook_id;
        assert.strictEqual(emptyInstrOrderRes.data.order.special_instructions, '', 'Whitespace-only stored cleanly as empty string');
        assert.strictEqual(emptyInstrOrderRes.data.order.food_status, 'Pending Cook Acceptance');

        const assignedCookToken = o2CookId === 'cook_bh12_a' ? cookAToken : cookBToken;
        const rejectRes = await makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_2/reject', { reason: 'Burner repair in progress' }, assignedCookToken);
        assert.strictEqual(rejectRes.status, 200);
        assert.strictEqual(rejectRes.data.order.food_status, 'Pending Assignment');
        assert.strictEqual(rejectRes.data.order.cook_acceptance_status, 'Rejected by Cook');
        assert(emittedEvents.some(e => e.ev === 'FOOD_ORDER_REJECTED' && e.data.orderId === 'order_food_e2e_2'), 'Admin alerted immediately when cook rejects');

        // Admin reassigns rejected order to alternate BH-12 cook -> enters Pending Cook Acceptance cleanly!
        const altCookId = o2CookId === 'cook_bh12_a' ? 'cook_bh12_b' : 'cook_bh12_a';
        const altCookToken = altCookId === 'cook_bh12_a' ? cookAToken : cookBToken;
        const reassignRes = await makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_2/reassign', { cook_id: altCookId, reason: 'Reassigned after rejection' }, ownerToken);
        assert.strictEqual(reassignRes.status, 200);
        assert.strictEqual(reassignRes.data.order.food_status, 'Pending Cook Acceptance', 'Reassigned order requires new cook acceptance');
        assert.strictEqual(reassignRes.data.order.cook_id, altCookId);

        const altAccept = await makeRequest(port, 'POST', '/api/food/orders/order_food_e2e_2/accept', {}, altCookToken);
        assert.strictEqual(altAccept.status, 200);
        assert.strictEqual(altAccept.data.order.food_status, 'Accepted by Cook');

        // Verify Cook Terminal & Client Orders UI helpers render "No special instructions" when empty + track Ready for Delivery & Rejected
        const foodHtml = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'food.html'), 'utf8');
        assert(foodHtml.includes('No special instructions'), 'Cook dashboard must display "No special instructions" when empty');
        assert(foodHtml.includes('Customer Recommendations'), 'Cook dashboard must display Customer Recommendations');
        assert(foodHtml.includes('Accept Order') && foodHtml.includes('Reject Order'), 'Cook dashboard must show Accept Order & Reject Order options');
        assert(foodHtml.includes('Ready for Delivery'), 'Cook dashboard must support Ready for Delivery');

        const ordersJs = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'js', 'pages', 'orders.js'), 'utf8');
        const trackingFnMatch = ordersJs.match(/function getOrderTrackingDetails\([\s\S]*?\n\}/);
        assert(trackingFnMatch, 'getOrderTrackingDetails must exist in orders.js');
        const ordersCtx = vm.createContext({ window: { currentHostelId: 'BH-12' }, localStorage: { getItem: () => 'BH-12' } });
        vm.runInContext(trackingFnMatch[0], ordersCtx);
        assert.strictEqual(ordersCtx.getOrderTrackingDetails('Pending Cook Acceptance', 'Chef', 'BH-12 Room 405', true).badge, 'Pending Cook Acceptance');
        assert.strictEqual(ordersCtx.getOrderTrackingDetails('Accepted by Cook', 'Chef', 'BH-12 Room 405', true).badge, 'Accepted by Cook · Fresh Prep Next');
        assert.strictEqual(ordersCtx.getOrderTrackingDetails('Ready for Delivery', 'Chef', 'BH-12 Room 405', true).badge, 'Ready for Delivery ✨');
        assert.strictEqual(ordersCtx.getOrderTrackingDetails('Rejected by Cook', 'Chef', 'BH-12 Room 405', true).badge, 'Kitchen · Reassigning Chef');

        console.log('✅ PASSED Rejection Recovery, Admin Reassignment, Empty -> "No special instructions" & UI Status Mapping');

        // ------------------------------------------------------------------
        // REQ 11: Regular Snack & Grocery Orders Remain 100% Untouched
        // ------------------------------------------------------------------
        const snackCheckoutRes = await makeRequest(port, 'POST', '/api/checkout', {
            orderId: 'order_snack_e2e_1',
            userId: studentUser.id,
            hostel_id: 'BH-12',
            paymentMethod: 'Pay on Delivery',
            deliveryAddress: '[BH-12] BH-12 (Block A), Room 405',
            customerName: studentUser.name,
            customerPhone: studentUser.phone,
            customerEmail: studentUser.email,
            items: [{ product_id: 'prod_snack_lays', quantity: 2 }] // subtotal = ₹80, handling = ₹1, total = ₹81
        }, null, { 'x-customer-token': studentToken });

        assert.strictEqual(snackCheckoutRes.status, 200, 'Regular snack checkout must succeed');
        assert.strictEqual(snackCheckoutRes.data.order.is_food_order, false, 'Regular snack order must NOT become food order');
        assert.strictEqual(snackCheckoutRes.data.order.food_status, null, 'Regular snack order must NOT have food_status');
        assert.strictEqual(snackCheckoutRes.data.order.status, 'Order Placed', 'Regular snack order keeps Order Placed');
        assert.strictEqual(snackCheckoutRes.data.pricing.subtotal, 80);
        assert.strictEqual(snackCheckoutRes.data.pricing.platform_fee, 1);
        assert.strictEqual(snackCheckoutRes.data.pricing.total, 81);
        assert.strictEqual(store.inventories['BH-12']['prod_snack_lays'].stock_left, 18, 'Hostel inventory decrements normally');

        // Verify regular snack order is NOT inside Cook Terminal queue
        const cookAAfterSnack = await makeRequest(port, 'GET', '/api/food/orders', null, cookAToken);
        assert.strictEqual(cookAAfterSnack.data.orders.some(o => o.order_id === 'order_snack_e2e_1'), false, 'Snack orders must NEVER route into Cook Dashboard');

        console.log('✅ PASSED Req 11: Regular Snacks & Grocery checkout, pricing, inventory & status untouched');

        await new Promise(resolve => server.close(resolve));
        console.log('\n🎉 ALL 11 INSTANT FOOD & REGRESSION REQUIREMENTS VERIFIED SUCCESSFULLY!');
    } finally {
        realtime.broadcastFoodOrderPlaced = origBroadcastFoodOrderPlaced;
        realtime.broadcastFoodStatusUpdate = origBroadcastFoodStatusUpdate;
        realtime.broadcastFoodOrderRejected = origBroadcastFoodOrderRejected;
        realtime.broadcastStatusUpdate = origBroadcastStatusUpdate;
        realtime.broadcastOrderPlaced = origBroadcastOrderPlaced;
        supabaseModule.getSupabaseClient = origGetSupabase;
        checkoutSettingsService.getSettings = origGetSettings;
        orderModeService.getStoreSettings = origGetStoreSettings;
        Object.assign(supabaseDb.staff, origStaff);
        Object.assign(supabaseDb.users, origUsers);
        Object.assign(supabaseDb.products, origProducts);
        Object.assign(supabaseDb.inventory, origInventory);
        Object.assign(supabaseDb.cart, origCart);
        Object.assign(supabaseDb.orders, origOrders);
        Object.assign(supabaseDb.audit, origAudit);
        Object.assign(supabaseDb.availability, origAvail);
        Object.assign(supabaseDb.blacklist, origBlacklist);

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
    console.error('❌ INSTANT FOOD E2E TEST FAILURE:', err);
    process.exit(1);
});
