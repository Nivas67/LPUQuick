const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const express = require('express');

process.env.ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || 'test_secret_order_sync_persistence_2026';
process.env.JWT_SECRET = process.env.JWT_SECRET || process.env.ADMIN_SESSION_SECRET;
process.env.CUSTOMER_SESSION_SECRET = process.env.CUSTOMER_SESSION_SECRET || 'test_customer_secret_order_sync_2026';

const supabaseModule = require('../supabase');
const origGetSupabase = supabaseModule.getSupabaseClient;
let activeMockSupabase = null;
supabaseModule.getSupabaseClient = () => activeMockSupabase;

const supabaseDb = require('../db/supabaseDb');
const realtime = require('../realtime');
const cache = require('../cache');
const foodOrderService = require('../services/foodOrderService');
const adminNotificationService = require('../services/adminNotificationService');
const { generateAdminToken, staffUserCache } = require('../middleware/adminAuth');

function makeRequest(port, method, reqPath, body = null, token = null) {
    return new Promise((resolve, reject) => {
        const payload = body ? JSON.stringify(body) : null;
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (payload) headers['Content-Length'] = Buffer.byteLength(payload);

        const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method, headers }, (res) => {
            let raw = '';
            res.on('data', chunk => { raw += chunk; });
            res.on('end', () => {
                let data = {};
                try { data = JSON.parse(raw); } catch (e) { data = { raw }; }
                resolve({ status: res.statusCode, data });
            });
        });
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function createMockSupabase(state) {
    // Supported tables in state:
    // orders: Array<object>, order_items: Array<object>, app_availability: Array<object>,
    // users: Array<object>, audit_logs: Array<object>, products: Array<object>
    function buildQuery(table) {
        const filters = [];
        let op = 'select';
        let payload = null;
        let sortCol = null;
        let sortAsc = true;
        let maxRows = null;
        let rangeBounds = null;
        let expectSingle = false;
        let expectMaybeSingle = false;

        const matches = (row) => filters.every(f => {
            const val = row[f.col];
            if (f.type === 'eq') return val === f.val;
            if (f.type === 'neq') return val !== f.val;
            if (f.type === 'in') return Array.isArray(f.val) && f.val.includes(val);
            if (f.type === 'ilike') {
                const pattern = String(f.val || '').replace(/%/g, '.*');
                return new RegExp(`^${pattern}$`, 'i').test(String(val || ''));
            }
            if (f.type === 'is') return (f.val === null ? (val === null || val === undefined) : val === f.val);
            if (f.type === 'gte') return String(val || '') >= String(f.val || '');
            if (f.type === 'lte') return String(val || '') <= String(f.val || '');
            return true;
        });

        const clone = (v) => (v === null || v === undefined) ? v : JSON.parse(JSON.stringify(v));

        async function execute() {
            if (state.failNextOps[table]) {
                const err = state.failNextOps[table];
                delete state.failNextOps[table];
                return { data: null, error: err };
            }

            // Simulate Postgres 42703 missing column detection for schema drift resilience tests
            const checkMissingColumns = (obj) => {
                if (!obj || typeof obj !== 'object' || table !== 'orders') return null;
                for (const col of Object.keys(obj)) {
                    if (state.missingOrderColumns.has(col)) {
                        return {
                            code: '42703',
                            message: `column orders.${col} of relation "orders" does not exist`
                        };
                    }
                }
                return null;
            };

            state.tables[table] = state.tables[table] || [];
            const rows = state.tables[table];

            if (op === 'insert') {
                const list = Array.isArray(payload) ? payload : [payload];
                for (const item of list) {
                    const colErr = checkMissingColumns(item);
                    if (colErr) return { data: null, error: colErr };
                }
                const inserted = list.map(item => {
                    const copy = clone(item);
                    if (table === 'order_items' && !copy.id) {
                        copy.id = `oi_${Math.random().toString(36).slice(2, 10)}`;
                    }
                    rows.push(copy);
                    return clone(copy);
                });
                if (expectSingle) return { data: inserted[0] || null, error: null };
                return { data: inserted, error: null };
            }

            if (op === 'upsert') {
                const list = Array.isArray(payload) ? payload : [payload];
                const conflictKey = table === 'app_availability' ? 'id' : 'id';
                const result = [];
                for (const item of list) {
                    const colErr = checkMissingColumns(item);
                    if (colErr) return { data: null, error: colErr };
                    const idx = rows.findIndex(r => r[conflictKey] === item[conflictKey]);
                    const copy = clone(item);
                    if (idx >= 0) rows[idx] = { ...rows[idx], ...copy };
                    else rows.push(copy);
                    result.push(clone(idx >= 0 ? rows[idx] : copy));
                }
                if (expectSingle) return { data: result[0] || null, error: null };
                return { data: result, error: null };
            }

            if (op === 'update') {
                const colErr = checkMissingColumns(payload);
                if (colErr) return { data: null, error: colErr };
                const updated = [];
                for (let i = 0; i < rows.length; i++) {
                    if (matches(rows[i])) {
                        rows[i] = { ...rows[i], ...clone(payload) };
                        updated.push(clone(rows[i]));
                    }
                }
                if (expectSingle) {
                    if (!updated[0]) return { data: null, error: { code: 'PGRST116', message: 'No rows updated' } };
                    return { data: updated[0], error: null };
                }
                if (expectMaybeSingle) return { data: updated[0] || null, error: null };
                return { data: updated, error: null };
            }

            if (op === 'delete') {
                const deleted = [];
                for (let i = rows.length - 1; i >= 0; i--) {
                    if (matches(rows[i])) {
                        deleted.unshift(clone(rows[i]));
                        rows.splice(i, 1);
                    }
                }
                if (expectSingle) {
                    if (!deleted[0]) return { data: null, error: { code: 'PGRST116', message: 'Row not found' } };
                    return { data: deleted[0], error: null };
                }
                if (expectMaybeSingle) return { data: deleted[0] || null, error: null };
                return { data: deleted, error: null };
            }

            // select
            let result = rows.filter(matches).map(clone);
            if (table === 'orders') {
                const allItems = state.tables.order_items || [];
                result = result.map(o => ({
                    ...o,
                    order_items: allItems.filter(it => it.order_id === o.id).map(clone)
                }));
            }
            if (sortCol) {
                result.sort((a, b) => {
                    const av = a[sortCol] || '';
                    const bv = b[sortCol] || '';
                    return sortAsc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
                });
            }
            if (rangeBounds) result = result.slice(rangeBounds[0], rangeBounds[1] + 1);
            if (maxRows !== null) result = result.slice(0, maxRows);

            if (expectSingle) {
                if (!result[0]) return { data: null, error: { code: 'PGRST116', message: 'Row not found' } };
                return { data: result[0], error: null };
            }
            if (expectMaybeSingle) {
                return { data: result[0] || null, error: null };
            }
            return { data: result, error: null };
        }

        const builder = {
            select() { return builder; },
            insert(data) { op = 'insert'; payload = data; return builder; },
            upsert(data) { op = 'upsert'; payload = data; return builder; },
            update(data) { op = 'update'; payload = data; return builder; },
            delete() { op = 'delete'; return builder; },
            eq(col, val) { filters.push({ type: 'eq', col, val }); return builder; },
            neq(col, val) { filters.push({ type: 'neq', col, val }); return builder; },
            in(col, val) { filters.push({ type: 'in', col, val }); return builder; },
            ilike(col, val) { filters.push({ type: 'ilike', col, val }); return builder; },
            is(col, val) { filters.push({ type: 'is', col, val }); return builder; },
            gte(col, val) { filters.push({ type: 'gte', col, val }); return builder; },
            lte(col, val) { filters.push({ type: 'lte', col, val }); return builder; },
            order(col, opts = {}) { sortCol = col; sortAsc = opts.ascending !== false; return builder; },
            limit(n) { maxRows = n; return builder; },
            range(from, to) { rangeBounds = [from, to]; return builder; },
            single() { expectSingle = true; return execute(); },
            maybeSingle() { expectMaybeSingle = true; return execute(); },
            then(resolve, reject) { return execute().then(resolve, reject); }
        };
        return builder;
    }

    return {
        from(table) { return buildQuery(table); },
        channel() {
            const ch = {
                subscribe(cb) { if (typeof cb === 'function') cb('SUBSCRIBED'); return ch; },
                send: async () => 'ok'
            };
            return ch;
        },
        removeChannel() { }
    };
}

function createAdminVmHarness() {
    const adminJsPath = path.join(__dirname, '..', '..', 'admin', 'js', 'admin.js');
    const source = fs.readFileSync(adminJsPath, 'utf8');

    // Extract contiguous order-sync helper/function slices needed to test real logic cleanly without full browser DOM bootstrap
    const extractBlock = (startMarker, endMarker) => {
        const sIdx = source.indexOf(startMarker);
        assert(sIdx !== -1, `Could not locate start marker: ${startMarker}`);
        const eIdx = endMarker ? source.indexOf(endMarker, sIdx) : -1;
        assert(!endMarker || eIdx !== -1, `Could not locate end marker: ${endMarker}`);
        return endMarker ? source.slice(sIdx, eIdx) : source.slice(sIdx);
    };

    const guardBlock = extractBlock('// ================= ORDER STATUS RECONCILIATION GUARD =================', '// ================= 2. PRODUCTS LOAD =================');
    const loadDashboardBlock = extractBlock('async function loadDashboard() {', 'function getAdminAssignedHostels() {');
    const loadOrdersBlock = extractBlock('async function loadOrders() {', '// WEB PUSH NOTIFICATION CLIENT ENGINE (RFC 8291)');
    const foodDrawerHelpersBlock = extractBlock('function populateDrawerFoodDetails(o) {', 'async function openOrderDrawer(orderId) {');
    const deleteBlock = extractBlock('async function deleteOrderPermanently(orderId) {', '// PAYMENT COLLECTION MODE HANDLERS (Cash, UPI, Both)');
    const drawerAndQuickBlock = extractBlock('async function applyDrawerStatusUpdate() {', '// ================= 6. PRODUCT MODAL (ADD / EDIT & PHOTO UPLOAD) =================');
    const forceAndSyncBlock = extractBlock('async function forceLiveDbSync() {', 'const ORDER_POLL_REALTIME_MS');
    const handleRtStatusBlock = extractBlock('function handleRealtimeStatusUpdate(data) {', '// Show Real-Time Toast (Single Toast per Order)');
    const isFoodDeptBlock = extractBlock('function isOrderFoodDept(o) {', 'let foodProductsCache = [];');
    const foodActionUiBlock = extractBlock('function normalizeKitchenStatusClient(rawStatus) {', 'function filterFoodOrdersByStatus(status) {');
    const foodAcceptHandlersBlock = extractBlock('function syncLocalFoodOrderUpdate(orderId, updatedOrder, fallbackFoodStatus = null) {', 'function renderFoodOrdersAdmin(allOrders) {');

    // Extract just the WebSocket dispatch body inside handleAdminRealtimeMessage(data)
    const wsHandlerBlock = extractBlock("    if (data.type === 'NEW_ORDER' && data.order) {", "    } else if (data.type === 'CONNECTED') {") + '\n    }';

    const domElements = new Map();
    const storage = new Map();
    const toasts = [];
    let drawerOpen = true;

    const makeEl = (id, initial = {}) => {
        const el = {
            id,
            value: initial.value || '',
            textContent: initial.textContent || '',
            innerHTML: initial.innerHTML || '',
            disabled: false,
            dataset: {},
            removed: false,
            classList: {
                _set: new Set(initial.classes || []),
                add(c) { this._set.add(c); },
                remove(c) { this._set.delete(c); },
                toggle(c, f) { if (f === undefined) { if (this._set.has(c)) this._set.delete(c); else this._set.add(c); } else if (f) this._set.add(c); else this._set.delete(c); },
                contains(c) { return this._set.has(c); }
            },
            querySelector() { return null; },
            remove() { this.removed = true; domElements.delete(id); }
        };
        domElements.set(id, el);
        return el;
    };

    const sandbox = {
        console,
        Map,
        Set,
        Array,
        Object,
        JSON,
        Date,
        Math,
        URLSearchParams,
        Error,
        Promise,
        window: { confirm: () => true },
        localStorage: {
            getItem(k) { return storage.has(k) ? storage.get(k) : null; },
            setItem(k, v) { storage.set(k, String(v)); },
            removeItem(k) { storage.delete(k); }
        },
        sessionStorage: { getItem: () => null },
        document: {
            getElementById(id) { return domElements.get(id) || null; },
            querySelector() { return null; },
            querySelectorAll() { return []; }
        },
        // Mutable globals inside admin.js
        adminToken: 'mock_owner_token',
        currentAdminProfile: { id: 'owner_1', role: 'owner', is_owner: true },
        activeView: 'orders',
        currentDrawerOrderId: null,
        currentDrawerPaymentMode: null,
        ordersCache: [],
        productsCache: [],
        foodOrdersCache: [],
        knownOrderMap: new Map(),
        currentProductRequestSeq: 0,
        isInitialOrderPoll: false,
        reconcileWithRecentStockUpdates: (x) => x,
        renderAnalyticsCharts: () => { },
        updateDashboardMetrics: () => { },
        updatePendingOrdersBadge: () => { },
        loadClientLockState: () => { },
        checkFinancialStatus: () => { },
        renderDashboardHostelCards: () => { },
        isFoodDeptAdmin: () => false,
        // Test-controllable hooks
        _toasts: toasts,
        _domElements: domElements,
        _storage: storage,
        isDrawerOpen: () => drawerOpen,
        setDrawerOpen: (v) => { drawerOpen = v; },
        makeEl,
        getAuthHeaders: () => ({ Authorization: 'Bearer mock_owner_token' }),
        isPlatformOwner: () => true,
        getActiveAdminHostelFilter: () => null,
        formatAdminPaymentDisplay: (pm) => pm || 'Cash',
        getStatusPill: (s) => `<span>${s}</span>`,
        updateDrawerDispatchCard: () => { },
        selectDrawerPaymentMode: (m) => { sandbox.currentDrawerPaymentMode = m; },
        closeOrderDrawer: () => { sandbox.currentDrawerOrderId = null; drawerOpen = false; },
        updateDailyRevenue: () => { },
        updateKpiCountersFromCache: () => { },
        updateDashboardKPIs: () => { },
        renderAnalyticsCharts: () => { },
        renderRecentOrdersTable: () => { },
        renderOrdersTable: () => { },
        renderFoodOrdersAdmin: () => { },
        filterOrders: () => { },
        loadDeliveryEarnings: () => { },
        updateConnectionStatus: () => { },
        handleAdminAuthError: () => { },
        escapeHtml: (s) => String(s || ''),
        loadFoodDeptAdmin: async () => { },
        loadDashboardFoodQueue: async () => { },
        handleRealtimeNewOrder: (o) => { sandbox.ordersCache.unshift(o); },
        handleRealtimeInventoryUpdate: () => { },
        handleRealtimeCatalogUpdate: () => { },
        handleRealtimeOrderClaimed: () => { },
        handleRealtimeTransferRequested: () => { },
        handleRealtimeTransferResolved: () => { },
        handleRealtimeOrderEdited: () => { },
        handleRealtimeAdvertisementsUpdated: () => { },
        showToast: (msg, type = 'info') => { toasts.push({ msg, type, at: Date.now() }); },
        fetchWithTimeout: null,
        fetch: null
    };
    sandbox.window.localStorage = sandbox.localStorage;
    sandbox.window.confirm = () => true;

    const vmCode = [
        'window.__foodStatusInFlight = new Set();',
        guardBlock,
        'function getOrderSignature(o) { return o ? `${o.status}|${o.payment_status || ""}` : ""; }',
        loadDashboardBlock,
        loadOrdersBlock,
        isFoodDeptBlock,
        foodActionUiBlock,
        foodDrawerHelpersBlock,
        foodAcceptHandlersBlock,
        deleteBlock,
        drawerAndQuickBlock,
        forceAndSyncBlock,
        handleRtStatusBlock,
        `function dispatchRealtimeTestEvent(data) { const now = Date.now(); ${wsHandlerBlock} }`,
        'function getOrdersCache() { return ordersCache; }',
        'function setOrdersCache(arr) { ordersCache = arr; }',
        'function setAdminProfile(p) { currentAdminProfile = p; }',
        'function getStateSnapshot() { return { ordersCache, foodOrdersCache, knownIds: Array.from(knownOrderMap.keys()), currentOrdersRequestSeq, latestOrdersMutationAt, activeOrderMutationsCount, recentlyDeleted: Array.from(recentlyDeletedOrders.keys()) }; }'
    ].join('\n\n');

    vm.createContext(sandbox);
    vm.runInContext(vmCode, sandbox);
    return sandbox;
}

async function runTests() {
    console.log('======================================================================');
    console.log('🛡️  LPUQUICK ORDER SYNC & DELETE PERSISTENCE VERIFICATION SUITE');
    console.log('======================================================================\n');

    const dataDir = path.join(__dirname, '..', 'data');
    const backupFiles = ['food_orders_meta.json', 'admin_order_notifications.json', 'order_snapshots.json', 'hostel_inventory.json'];
    const backups = {};
    for (const f of backupFiles) {
        const p = path.join(dataDir, f);
        backups[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    }

    const origBroadcastStatusUpdate = realtime.broadcastStatusUpdate;
    const origBroadcastOrderDeleted = realtime.broadcastOrderDeleted;
    const emittedEvents = [];

    realtime.broadcastStatusUpdate = (...args) => {
        emittedEvents.push({ type: 'STATUS', args });
        return origBroadcastStatusUpdate(...args);
    };
    realtime.broadcastOrderDeleted = (orderId) => {
        emittedEvents.push({ type: 'ORDER_DELETED', orderId });
        return origBroadcastOrderDeleted(orderId);
    };

    const state = {
        tables: {
            orders: [],
            order_items: [],
            app_availability: [],
            users: [],
            audit_logs: [],
            products: []
        },
        missingOrderColumns: new Set(['special_instructions', 'recommendations', 'cook_acceptance_status']),
        failNextOps: {}
    };

    try {
        activeMockSupabase = createMockSupabase(state);

        // Seed clean active staff identities
        const ownerUser = { id: 'owner_sync_test', name: 'Owner Sync', email: 'owner.sync@lpu.in', role: 'owner', roles: ['owner'], is_owner: true, account_status: 'ACTIVE' };
        const managerUser = { id: 'mgr_sync_test', name: 'Manager Sync', email: 'mgr.sync@lpu.in', role: 'store_manager', roles: ['store_manager'], is_owner: false, assigned_hostel_id: 'BH-12', assigned_hostels: ['BH-12'], account_status: 'ACTIVE' };
        state.tables.users.push(ownerUser, managerUser);
        staffUserCache.set(ownerUser.id, { user: ownerUser, cachedAt: Date.now() });
        staffUserCache.set(managerUser.id, { user: managerUser, cachedAt: Date.now() });

        const ownerToken = generateAdminToken(ownerUser.id, 'owner');
        const managerToken = generateAdminToken(managerUser.id, 'store_manager');

        // Seed 2 valid SQL orders + 1 orphaned deleted ghost order ONLY in food_orders_registry (and static seed order_m5fz9aqa)
        const orderFood = {
            id: 'order_sync_food_1',
            user_id: 'cust_1',
            customer_name: 'Aarav Verma',
            customer_phone: '9876543210',
            delivery_address: 'BH12 Room 201',
            hostel_id: 'BH-12',
            total_amount: 120,
            payment_method: 'Pay on Delivery',
            payment_status: 'PENDING',
            status: 'Order Placed',
            is_food_order: true,
            food_status: 'Assigned to Cook',
            cook_id: 'cook_1',
            cook_name: 'Chef Ravi',
            created_at: new Date().toISOString(),
            status_history: [{ status: 'Order Placed', time: new Date().toISOString() }]
        };
        const orderRegular = {
            id: 'order_sync_reg_2',
            user_id: 'cust_2',
            customer_name: 'Riya Kapoor',
            customer_phone: '9876500001',
            delivery_address: 'BH12 Room 105',
            hostel_id: 'BH-12',
            total_amount: 80,
            payment_method: 'Cash',
            payment_status: 'PENDING',
            status: 'Order Placed',
            is_food_order: false,
            created_at: new Date(Date.now() - 60000).toISOString(),
            status_history: [{ status: 'Order Placed', time: new Date(Date.now() - 60000).toISOString() }]
        };
        state.tables.orders.push(orderFood, orderRegular);
        state.tables.order_items.push(
            { id: 'oi_food_1', order_id: 'order_sync_food_1', product_id: 'prod_maggi', product_name: 'Masala Maggi', quantity: 2, price_at_time: 60 },
            { id: 'oi_reg_1', order_id: 'order_sync_reg_2', product_id: 'prod_lays', product_name: 'Lays Salted', quantity: 2, price_at_time: 40 }
        );

        // Put a stale divergent status for order_sync_food_1 + an already-deleted ghost order into cloud food_orders_registry
        state.tables.app_availability.push({
            id: 'food_orders_registry',
            is_locked: false,
            reason: JSON.stringify({
                updated_at: Date.now(),
                orders: {
                    order_sync_food_1: {
                        order_id: 'order_sync_food_1',
                        status: 'Assigned to Cook',
                        cook_id: 'cook_1',
                        cook_name: 'Chef Ravi',
                        hostel_id: 'BH-12',
                        total_amount: 120,
                        items: [{ name: 'Masala Maggi', quantity: 2, price: 60 }],
                        created_at: new Date().toISOString()
                    },
                    order_ghost_already_deleted: {
                        order_id: 'order_ghost_already_deleted',
                        status: 'Order Placed',
                        hostel_id: 'BH-12',
                        total_amount: 99,
                        items: [{ name: 'Ghost Burger', quantity: 1, price: 99 }],
                        created_at: new Date().toISOString()
                    }
                }
            })
        });

        // Force fresh reload of cloud food registry from our fake Supabase
        foodOrderService._resetForTests?.();
        await foodOrderService.syncFoodMetaFromCloud(true);

        const app = express();
        app.use(express.json());
        const ordersRoutes = require('../routes/orders');
        const foodRoutes = require('../routes/food');
        app.use('/api/orders', ordersRoutes);
        app.use('/api/food', foodRoutes);
        ordersRoutes.clearFallbackCachesForTests?.();

        const server = await new Promise(resolve => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const { port } = server.address();

        try {
            // ------------------------------------------------------------------
            // 1. Verify Deleted Ghost Order & Static Seed NEVER Resurrect in GETs
            // ------------------------------------------------------------------
            const initAll = await makeRequest(port, 'GET', '/api/orders/admin/all?force=true&_t=' + Date.now(), null, ownerToken);
            assert.strictEqual(initAll.status, 200);
            const initIds = initAll.data.orders.map(o => o.id);
            assert(!initIds.includes('order_ghost_already_deleted'), 'Ghost order in food_orders_registry MUST NOT resurrect in /api/orders/admin/all');
            assert(!initIds.includes('order_m5fz9aqa'), 'Static disk food_orders_meta seed MUST NOT resurrect in /api/orders/admin/all');
            assert.deepStrictEqual(initIds.sort(), ['order_sync_food_1', 'order_sync_reg_2'].sort());

            const initFood = await makeRequest(port, 'GET', '/api/food/orders?_t=' + Date.now(), null, ownerToken);
            assert.strictEqual(initFood.status, 200);
            const foodIds = initFood.data.orders.map(o => o.order_id);
            assert(!foodIds.includes('order_ghost_already_deleted'), 'Ghost order MUST NOT resurrect in /api/food/orders');
            assert(!foodIds.includes('order_m5fz9aqa'), 'Static seed MUST NOT resurrect in /api/food/orders');
            console.log('✓ 1. Orphaned food registry ghosts and static seeds never resurrect');

            // ------------------------------------------------------------------
            // 2. Verify Status Persistence, Column Pruning, & Authoritative Read
            // ------------------------------------------------------------------
            const statusUpd1 = await makeRequest(port, 'POST', '/api/orders/admin/status', {
                orderId: 'order_sync_food_1',
                status: 'Delivered',
                paymentMethod: 'UPI',
                paymentStatus: 'PAID'
            }, ownerToken);
            assert.strictEqual(statusUpd1.status, 200, 'Expected 200 from status update: ' + JSON.stringify(statusUpd1.data));
            assert.strictEqual(statusUpd1.data.success, true);

            // Even with unmigrated 42703 columns simulated in missingOrderColumns, core SQL row must persist!
            const sqlFoodRow = state.tables.orders.find(o => o.id === 'order_sync_food_1');
            assert.strictEqual(sqlFoodRow.status, 'Delivered', 'SQL status must persist as Delivered');
            assert.strictEqual(sqlFoodRow.payment_method, 'UPI', 'SQL payment_method must persist as UPI');
            assert.strictEqual(sqlFoodRow.payment_status, 'PAID', 'SQL payment_status must persist as PAID');

            // Inject stale status back into foodMeta in-memory to verify PostgreSQL status still wins on read!
            await foodOrderService.saveFoodMeta('order_sync_food_1', {
                status: 'Assigned to Cook',
                hostel_id: 'BH-12',
                total_amount: 120
            }, { fromMainOrderDrawer: false });

            // Read back immediately without force=true too -> cache TTL=0 ensures no 15s stale revert!
            const afterStatusAll = await makeRequest(port, 'GET', '/api/orders/admin/all', null, ownerToken);
            const fetchedFoodOrder = afterStatusAll.data.orders.find(o => o.id === 'order_sync_food_1');
            assert.strictEqual(fetchedFoodOrder.status, 'Delivered', 'PostgreSQL Delivered status must NOT revert to stale foodMeta or cached status');

            // Also verify secondary route POST /api/orders/:orderId/status persists authoritatively
            const secStatusUpd = await makeRequest(port, 'POST', '/api/orders/order_sync_reg_2/status', {
                status: 'Order Confirmed'
            }, ownerToken);
            assert.strictEqual(secStatusUpd.status, 200, 'Secondary status endpoint should return 200');
            assert.strictEqual(state.tables.orders.find(o => o.id === 'order_sync_reg_2').status, 'Order Confirmed', 'Secondary status route must persist to SQL');

            // Revert order_sync_reg_2 cleanly back via /admin/status so failure check next tests Order Confirmed -> Preparing rejection
            const secRevert = await makeRequest(port, 'POST', '/api/orders/order_sync_reg_2/status', {
                status: 'Order Placed'
            }, ownerToken);
            assert.strictEqual(secRevert.status, 200);

            // Verify DB write failure returns HTTP 500 instead of silent 200 OK
            state.failNextOps.orders = { code: '50000', message: 'Simulated PostgreSQL connection loss' };
            const failedUpd = await makeRequest(port, 'POST', '/api/orders/admin/status', {
                orderId: 'order_sync_reg_2',
                status: 'Preparing'
            }, ownerToken);
            assert.strictEqual(failedUpd.status, 500, 'DB failure on status update must return 500 error');
            assert.strictEqual(failedUpd.data.success, false);
            assert.strictEqual(state.tables.orders.find(o => o.id === 'order_sync_reg_2').status, 'Order Placed', 'Failed DB update must leave DB unchanged');
            console.log('✓ 2. Status updates persist to SQL (even with 42703 schema pruning), resist foodMeta overwrite, and fail loudly on DB errors');

            // ------------------------------------------------------------------
            // 3. Verify Delete Authorization, Authoritative Purge, 404 & History Preservation
            // ------------------------------------------------------------------
            const unauthDel = await makeRequest(port, 'DELETE', '/api/orders/order_sync_reg_2', null, null);
            assert.strictEqual(unauthDel.status, 401, 'Unauthenticated delete must return 401');

            const nonOwnerDel = await makeRequest(port, 'DELETE', '/api/orders/admin/order_sync_reg_2', null, managerToken);
            assert.strictEqual(nonOwnerDel.status, 403, 'Non-owner store_manager delete must return 403');

            const ownerDel = await makeRequest(port, 'DELETE', '/api/orders/order_sync_reg_2', null, ownerToken);
            assert.strictEqual(ownerDel.status, 200, 'Owner delete must return 200: ' + JSON.stringify(ownerDel.data));
            assert.strictEqual(ownerDel.data.success, true);

            assert.strictEqual(state.tables.orders.some(o => o.id === 'order_sync_reg_2'), false, 'Order must be deleted from SQL orders');
            assert.strictEqual(state.tables.order_items.some(i => i.order_id === 'order_sync_reg_2'), false, 'Order items must be deleted from SQL order_items');
            assert(emittedEvents.some(e => e.type === 'ORDER_DELETED' && e.orderId === 'order_sync_reg_2'), 'ORDER_DELETED broadcast must fire');

            // Non-deleted order history must remain completely intact!
            assert.strictEqual(state.tables.orders.some(o => o.id === 'order_sync_food_1'), true, 'Other orders must be preserved');
            assert.strictEqual(state.tables.order_items.some(i => i.order_id === 'order_sync_food_1'), true, 'Other order items must be preserved');

            // Deleting already-deleted order must return 404 (not fake 200)
            const dupDel = await makeRequest(port, 'DELETE', '/api/orders/order_sync_reg_2', null, ownerToken);
            assert.strictEqual(dupDel.status, 404, 'Deleting already-deleted order must return 404');

            // Subsequent fetch (simulating page reload / second device) must NOT resurrect deleted order
            const afterDelAll = await makeRequest(port, 'GET', '/api/orders/admin/all?force=true&_t=' + Date.now(), null, ownerToken);
            const afterDelIds = afterDelAll.data.orders.map(o => o.id);
            assert.deepStrictEqual(afterDelIds, ['order_sync_food_1'], 'Deleted order must stay deleted across subsequent GET fetches');
            console.log('✓ 3. Permanent DELETE enforces RBAC, deletes SQL + food registry, returns 404 on missing rows, broadcasts ORDER_DELETED, and preserves remaining order history');

            // ------------------------------------------------------------------
            // 4. Verify Admin Frontend State Machine, Error Rollback & Race Guards
            // ------------------------------------------------------------------
            const vmEnv = createAdminVmHarness();
            const orderA = { id: 'order_vm_1', status: 'Order Placed', total: 100, payment_method: 'Cash', payment_status: 'PENDING' };
            const orderB = { id: 'order_vm_2', status: 'Order Confirmed', total: 50, payment_method: 'UPI', payment_status: 'PAID' };
            vmEnv.setOrdersCache([{ ...orderA }, { ...orderB }]);
            vmEnv.knownOrderMap.set('order_vm_1', 'Order Placed|PENDING');
            vmEnv.knownOrderMap.set('order_vm_2', 'Order Confirmed|PAID');
            vmEnv.currentDrawerOrderId = 'order_vm_1';
            vmEnv.makeEl('drawer-status-select', { value: 'Preparing' });
            vmEnv.makeEl('btn-drawer-apply-status', { textContent: 'Update Order Status' });
            vmEnv.makeEl('btn-drawer-delete-order', { innerHTML: 'Delete' });
            vmEnv.makeEl('order-status-pill-order_vm_1', { innerHTML: 'Order Placed' });
            vmEnv.makeEl('order-row-order_vm_2', { innerHTML: '<tr></tr>' });
            vmEnv.makeEl('dash-low-stock-container', { innerHTML: '' });

            // 4A. Drawer status update MUST NOT emit success toast BEFORE API confirms, and must rollback on API failure
            let resolveDelayedPost;
            let delayedPostCalled = false;
            vmEnv.fetchWithTimeout = async (url, opts) => {
                if (url === '/api/orders/admin/status') {
                    delayedPostCalled = true;
                    return new Promise(resolve => { resolveDelayedPost = resolve; });
                }
                return { ok: true, status: 200, json: async () => ({ success: true, orders: [] }) };
            };
            vmEnv.fetch = vmEnv.fetchWithTimeout;

            const drawerPromise = vmEnv.applyDrawerStatusUpdate();
            await new Promise(r => setTimeout(r, 10));
            assert(delayedPostCalled, 'Drawer status update must send POST request');
            assert.strictEqual(vmEnv._toasts.filter(t => t.type === 'success').length, 0, 'NO success toast allowed while DB write is still in flight!');
            assert.strictEqual(vmEnv.getStateSnapshot().ordersCache[0].status, 'Order Placed', 'Cache must not claim confirmed status before API responds');
            assert.strictEqual(vmEnv.isDrawerOpen(), true, 'Drawer must remain open while saving');

            // Resolve POST with HTTP 500 failure -> verify clean error toast and preserved/reverted status
            resolveDelayedPost({ ok: false, status: 500, statusText: 'Internal Server Error', json: async () => ({ error: 'Database write failed' }) });
            await drawerPromise;
            assert.strictEqual(vmEnv.getStateSnapshot().ordersCache[0].status, 'Order Placed', 'Failed API update must keep previous status');
            assert.strictEqual(vmEnv.isDrawerOpen(), true, 'Drawer must remain open on error so admin can retry');
            assert(vmEnv._toasts.some(t => t.type === 'error' && t.msg.includes('Database write failed')), 'API failure must display error toast');

            // 4B. Drawer status update success -> persists to ordersCache, localStorage, closes drawer & shows success toast
            vmEnv._toasts.length = 0;
            vmEnv.fetchWithTimeout = async (url, opts) => {
                if (url === '/api/orders/admin/status') {
                    return { ok: true, status: 200, json: async () => ({ success: true, order: { id: 'order_vm_1', status: 'Preparing' } }) };
                }
                if (String(url).startsWith('/api/orders/admin/all')) {
                    assert(String(url).includes('force=true') && String(url).includes('_t='), 'Order fetch must include force=true & _t cache buster');
                    return { ok: true, status: 200, json: async () => ({ success: true, orders: vmEnv.getStateSnapshot().ordersCache }) };
                }
                return { ok: true, status: 200, json: async () => ({ success: true }) };
            };
            vmEnv.fetch = vmEnv.fetchWithTimeout;
            await vmEnv.applyDrawerStatusUpdate();
            assert.strictEqual(vmEnv.getStateSnapshot().ordersCache[0].status, 'Preparing');
            assert(vmEnv._toasts.some(t => t.type === 'success'), 'Confirmed DB save must emit success toast');
            assert.strictEqual(vmEnv.isDrawerOpen(), false, 'Drawer closes after confirmed DB save');
            const storedAfterSave = JSON.parse(vmEnv.localStorage.getItem('lpuquick_admin_orders_cache'));
            assert.strictEqual(storedAfterSave.find(o => o.id === 'order_vm_1').status, 'Preparing', 'localStorage must persist Preparing after DB confirm');

            // 4C. Stale pre-mutation GET poll MUST NOT overwrite confirmed Preparing status or resurrect deleted order
            let releaseStalePoll;
            vmEnv.fetch = async (url) => {
                if (String(url).startsWith('/api/orders/admin/all')) {
                    return new Promise(resolve => { releaseStalePoll = resolve; });
                }
                return { ok: true, status: 200, json: async () => ({ success: true }) };
            };
            const stalePollPromise = vmEnv.syncOrdersLive(); // started BEFORE next mutation
            await new Promise(r => setTimeout(r, 10));

            // Perform quickSetOrderStatus -> Delivered while stale poll is still in flight
            vmEnv.fetchWithTimeout = async (url) => {
                if (url === '/api/orders/admin/status') {
                    return { ok: true, status: 200, json: async () => ({ success: true, order: { id: 'order_vm_1', status: 'Delivered', payment_status: 'PAID', payment_method: 'Cash' } }) };
                }
                return { ok: true, status: 200, json: async () => ({ success: true, orders: vmEnv.getStateSnapshot().ordersCache }) };
            };
            await vmEnv.quickSetOrderStatus('order_vm_1', 'Delivered');
            assert.strictEqual(vmEnv.getStateSnapshot().ordersCache.find(o => o.id === 'order_vm_1').status, 'Delivered');

            // Now resolve the older in-flight poll with stale 'Order Placed'
            releaseStalePoll({
                ok: true,
                status: 200,
                json: async () => ({ success: true, orders: [{ id: 'order_vm_1', status: 'Order Placed' }, { id: 'order_vm_2', status: 'Order Confirmed' }] })
            });
            await stalePollPromise;
            assert.strictEqual(vmEnv.getStateSnapshot().ordersCache.find(o => o.id === 'order_vm_1').status, 'Delivered', 'Stale in-flight poll response MUST be discarded and MUST NOT revert Delivered to Order Placed');

            // 4D. Delete confirmation + localStorage purge + tombstone + multi-device sync removal
            vmEnv.fetchWithTimeout = async (url, opts) => {
                if (opts && opts.method === 'DELETE') {
                    return { ok: true, status: 200, json: async () => ({ success: true }) };
                }
                if (String(url).startsWith('/api/orders/admin/all')) {
                    // Simulate another device poll returning order_vm_2 briefly due to read lag -> tombstone must strip it!
                    return { ok: true, status: 200, json: async () => ({ success: true, orders: [{ id: 'order_vm_1', status: 'Delivered' }, { id: 'order_vm_2', status: 'Order Confirmed' }] }) };
                }
                return { ok: true, status: 200, json: async () => ({ success: true }) };
            };
            vmEnv.fetch = vmEnv.fetchWithTimeout;
            await vmEnv.deleteOrderPermanently('order_vm_2');
            assert.strictEqual(vmEnv.getStateSnapshot().ordersCache.some(o => o.id === 'order_vm_2'), false, 'Deleted order removed from ordersCache');
            assert.strictEqual(vmEnv._domElements.has('order-row-order_vm_2'), false, 'Deleted DOM row removed');
            const storedAfterDel = JSON.parse(vmEnv.localStorage.getItem('lpuquick_admin_orders_cache'));
            assert.strictEqual(storedAfterDel.some(o => o.id === 'order_vm_2'), false, 'Deleted order removed from localStorage');

            // Verify poll containing deleted order within tombstone TTL is scrubbed AND realtime ORDER_DELETED on peer device removes it
            await vmEnv.loadOrders();
            assert.strictEqual(vmEnv.getStateSnapshot().ordersCache.some(o => o.id === 'order_vm_2'), false, 'Deleted order tombstone must block immediate stale poll resurrection');

            // Multi-device peer WS ORDER_DELETED test
            const peerVm = createAdminVmHarness();
            peerVm.setOrdersCache([{ id: 'order_vm_1', status: 'Delivered' }, { id: 'order_vm_2', status: 'Order Confirmed' }]);
            peerVm.knownOrderMap.set('order_vm_1', 'Delivered|');
            peerVm.knownOrderMap.set('order_vm_2', 'Order Confirmed|');
            peerVm.currentDrawerOrderId = 'order_vm_2';
            peerVm.dispatchRealtimeTestEvent({ type: 'ORDER_DELETED', orderId: 'order_vm_2' });
            assert.strictEqual(peerVm.getStateSnapshot().ordersCache.some(o => o.id === 'order_vm_2'), false, 'Peer device WS ORDER_DELETED must remove order from cache');
            assert.strictEqual(peerVm.isDrawerOpen(), false, 'Peer device WS ORDER_DELETED must close open drawer for deleted order');
            const peerStorage = JSON.parse(peerVm.localStorage.getItem('lpuquick_admin_orders_cache'));
            assert.strictEqual(peerStorage.some(o => o.id === 'order_vm_2'), false, 'Peer device localStorage must remove deleted order');

            // 4E. loadDashboard() stale-flight guard & analytics _t cache-busting check
            vmEnv.makeEl('dash-low-stock-container', { innerHTML: '' });
            let releaseDashOrders;
            let requestedAnalyticsUrl = '';
            vmEnv.fetchWithTimeout = async (url) => {
                if (String(url).startsWith('/api/orders/admin/analytics')) {
                    requestedAnalyticsUrl = String(url);
                    return { ok: true, status: 200, json: async () => ({ metrics: { totalOrdersCount: 1 } }) };
                }
                if (String(url).startsWith('/api/orders/admin/all')) {
                    return new Promise(resolve => { releaseDashOrders = resolve; });
                }
                return { ok: true, status: 200, json: async () => ({ products: [] }) };
            };
            const dashPromise = vmEnv.loadDashboard();
            await new Promise(r => setTimeout(r, 10));
            assert(requestedAnalyticsUrl.includes('force=true') && requestedAnalyticsUrl.includes('_t='), 'loadDashboard must bypass analytics cache');
            // Mutate order_vm_1 status via quickSetOrderStatus while loadDashboard() is still awaiting orders
            const origQuickFetch = vmEnv.fetchWithTimeout;
            vmEnv.fetchWithTimeout = async (url) => {
                if (url === '/api/orders/admin/status') {
                    return { ok: true, status: 200, json: async () => ({ success: true, order: { id: 'order_vm_1', status: 'Cancelled' } }) };
                }
                return { ok: true, status: 200, json: async () => ({ success: true, orders: [{ id: 'order_vm_1', status: 'Cancelled' }] }) };
            };
            await vmEnv.quickSetOrderStatus('order_vm_1', 'Cancelled');
            vmEnv.fetchWithTimeout = origQuickFetch;
            // Now let the earlier loadDashboard() resolve with stale 'Preparing' -> must NOT overwrite 'Cancelled'
            releaseDashOrders({ ok: true, status: 200, json: async () => ({ orders: [{ id: 'order_vm_1', status: 'Preparing' }] }) });
            await dashPromise;
            assert.strictEqual(vmEnv.getStateSnapshot().ordersCache.find(o => o.id === 'order_vm_1').status, 'Cancelled', 'Stale loadDashboard response must NOT overwrite newer mutation');

            // 4F. Mirror SHA-256 parity across admin & checkout bundles
            const crypto = require('crypto');
            const hashFile = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', '..', rel))).digest('hex');
            assert.strictEqual(hashFile('admin/index.html'), hashFile('client/admin/index.html'));
            assert.strictEqual(hashFile('admin/index.html'), hashFile('public/admin/index.html'));
            assert.strictEqual(hashFile('admin/js/admin.js'), hashFile('client/admin/js/admin.js'));
            assert.strictEqual(hashFile('admin/js/admin.js'), hashFile('public/admin/js/admin.js'));
            assert.strictEqual(hashFile('client/js/pages/checkout.js'), hashFile('public/js/pages/checkout.js'));

            console.log('✓ 4. Admin frontend enforces DB-first toasts, rollbacks on failure, sequence/timestamp guards, delete tombstones, localStorage sync & multi-device WS sync');

            // ------------------------------------------------------------------
            // 5. Instructions/Recommendations Persistence Under 42703 + Concurrent Food Save Race + Drawer Accept UI
            // ------------------------------------------------------------------
            state.tables.products.push({
                id: 'prod_momos',
                name: 'Steam Momos',
                category: "Quick's Instant Food",
                price: 70,
                mrp: 80,
                in_stock: true,
                stock_left: 10
            });
            await supabaseDb.inventory.setProductStock('GH-12', 'prod_momos', { stock_left: 10, in_stock: true, deleted: false });
            await foodOrderService.syncFoodMetaFromCloud(true);

            // Simulate concurrent cloud read running mid-write during saveFoodMeta
            const concurrentFoodMeta = {
                order_race_instr_1: {
                    order_id: 'order_race_instr_1',
                    hostel_id: 'GH-12',
                    status: 'Pending Cook Acceptance',
                    food_status: 'Pending Cook Acceptance',
                    cook_acceptance_status: 'Pending Cook Acceptance',
                    cook_id: 'cook_bh12',
                    cook_name: 'Dharshana',
                    special_instructions: 'Extra spicy, less oil, call when outside room',
                    instructions: 'Extra spicy, less oil, call when outside room',
                    recommendations: 'Add green chutney and napkins',
                    food_items: [{ id: 'prod_momos', name: 'Steam Momos', quantity: 1, price: 70 }],
                    created_at: new Date().toISOString()
                }
            };
            await Promise.all([
                foodOrderService.saveFoodMeta(concurrentFoodMeta, ['order_race_instr_1']),
                foodOrderService.syncFoodMetaFromCloud(true)
            ]);
            const reloadedCloudMeta = await foodOrderService.syncFoodMetaFromCloud(true);
            assert(reloadedCloudMeta.order_race_instr_1, 'Concurrent syncFoodMetaFromCloud MUST NOT wipe saved food order entry!');
            assert.strictEqual(reloadedCloudMeta.order_race_instr_1.special_instructions, 'Extra spicy, less oil, call when outside room');
            assert.strictEqual(reloadedCloudMeta.order_race_instr_1.recommendations, 'Add green chutney and napkins');

            // Create SQL order with unmigrated 42703 columns pruned, then clear memory notes/snapshots to simulate cold Lambda
            await supabaseDb.orders.createOrder({
                id: 'order_race_instr_1',
                user_id: 'cust_1',
                hostel_id: 'GH-12',
                customer_name: 'Nivas Naidu',
                customer_phone: '7671836211',
                delivery_address: '[GH-12] GH12 (Block B), Room 1119',
                subtotal: 70,
                delivery_fee: 0,
                platform_fee: 0,
                tax: 0,
                total: 70,
                payment_method: 'Cash',
                status: 'Order Placed',
                is_food_order: true,
                food_status: 'Pending Cook Acceptance',
                cook_acceptance_status: 'Pending Cook Acceptance',
                cook_id: 'cook_bh12',
                cook_name: 'Dharshana',
                special_instructions: 'Extra spicy, less oil, call when outside room',
                recommendations: 'Add green chutney and napkins',
                items: [{ product_id: 'prod_momos', name: 'Steam Momos', quantity: 1, price: 70 }]
            }, [{ product_id: 'prod_momos', name: 'Steam Momos', quantity: 1, price: 70 }]);
            await supabaseDb.orders.updateStatus('order_race_instr_1', 'Order Placed', {
                is_food_order: true,
                food_status: 'Pending Cook Acceptance',
                cook_id: 'cook_bh12',
                cook_name: 'Dharshana'
            });

            // Simulate cold serverless container + verify notes STILL return via admin/all and admin/detail
            supabaseDb.orders._memoryOrderNotes = null;
            supabaseDb.orders._memoryOrderSnapshots = null;
            const detailRes = await makeRequest(port, 'GET', '/api/orders/admin/detail/order_race_instr_1', null, ownerToken);
            assert.strictEqual(detailRes.status, 200);
            assert.strictEqual(detailRes.data.order.special_instructions, 'Extra spicy, less oil, call when outside room', 'Order Detail must preserve exact special_instructions');
            assert.strictEqual(detailRes.data.order.recommendations, 'Add green chutney and napkins', 'Order Detail must preserve exact recommendations');

            const allRes = await makeRequest(port, 'GET', '/api/orders/admin/all?force=true&_t=' + Date.now(), null, ownerToken);
            const loadedRaceOrder = allRes.data.orders.find(o => o.id === 'order_race_instr_1');
            assert(loadedRaceOrder, 'Admin all orders must contain order_race_instr_1');
            assert.strictEqual(loadedRaceOrder.special_instructions, 'Extra spicy, less oil, call when outside room');
            assert.strictEqual(loadedRaceOrder.recommendations, 'Add green chutney and napkins');
            assert.strictEqual(loadedRaceOrder.is_food_order, true);

            // Clean up order_notes_registry via DELETE and confirm purge
            const delNotesOrder = await makeRequest(port, 'DELETE', '/api/orders/order_race_instr_1', null, ownerToken);
            assert.strictEqual(delNotesOrder.status, 200);
            const notesAfterDel = await supabaseDb.orders.loadOrderNotesCloud(true);
            assert.strictEqual(notesAfterDel.order_race_instr_1, undefined, 'Deleting order must clean up order_notes_registry');

            // Verify Admin Drawer HTML & VM Cook Acceptance Button + Instruction Display
            const adminHtml = fs.readFileSync(path.join(__dirname, '..', '..', 'admin', 'index.html'), 'utf8');
            assert(adminHtml.includes('id="drawer-food-actions"'), 'admin/index.html must include drawer-food-actions container');
            assert(adminHtml.includes('id="drawer-general-instructions-box"'), 'admin/index.html must include drawer-general-instructions-box');

            const drawerVm = createAdminVmHarness();
            drawerVm.makeEl('drawer-food-details-box', { classes: ['hidden'] });
            drawerVm.makeEl('drawer-general-instructions-box', { classes: ['hidden'] });
            drawerVm.makeEl('drawer-general-instructions-text', {});
            drawerVm.makeEl('drawer-food-cook', {});
            drawerVm.makeEl('drawer-food-acceptance', {});
            drawerVm.makeEl('drawer-food-status', {});
            drawerVm.makeEl('drawer-food-instructions', {});
            drawerVm.makeEl('drawer-food-recommendations', {});
            drawerVm.makeEl('drawer-food-rejection', { classes: ['hidden'] });
            drawerVm.makeEl('drawer-food-actions', {});
            drawerVm.makeEl('drawer-status-select', { value: 'Order Placed' });

            const foodDrawerOrder = {
                id: 'order_ui_cook_1',
                status: 'Order Placed',
                is_food_order: true,
                food_status: 'Pending Cook Acceptance',
                cook_acceptance_status: 'Pending Cook Acceptance',
                cook_id: 'cook_dharshana',
                cook_name: 'Dharshana',
                special_instructions: 'No onion, extra spicy',
                recommendations: 'Add tissues'
            };
            drawerVm.setOrdersCache([foodDrawerOrder]);
            drawerVm.currentDrawerOrderId = 'order_ui_cook_1';

            // Assigned cook or owner sees Accept Order & Reject Order + instructions
            drawerVm.setAdminProfile({ id: 'cook_dharshana', roles: ['cook', 'food_department'], is_owner: false });
            drawerVm.isPlatformOwner = () => false;
            drawerVm.populateDrawerFoodDetails(foodDrawerOrder);
            assert.strictEqual(drawerVm._domElements.get('drawer-food-instructions').textContent, 'No onion, extra spicy');
            assert.strictEqual(drawerVm._domElements.get('drawer-food-recommendations').textContent, 'Add tissues');
            const cookActionsHtml = drawerVm._domElements.get('drawer-food-actions').innerHTML;
            assert(cookActionsHtml.includes('handleAdminFoodAccept(') && cookActionsHtml.includes('Accept Order'), 'Drawer must render Accept Order button for assigned cook');
            assert(cookActionsHtml.includes('rejectFoodOrderAdmin(') && cookActionsHtml.includes('Reject Order'), 'Drawer must render Reject Order button');

            // Unrelated cook does NOT see Accept/Reject buttons
            drawerVm.setAdminProfile({ id: 'cook_unrelated', roles: ['cook', 'food_department'], is_owner: false });
            drawerVm.populateDrawerFoodDetails(foodDrawerOrder);
            const unrelatedHtml = drawerVm._domElements.get('drawer-food-actions').innerHTML;
            assert(!unrelatedHtml.includes('handleAdminFoodAccept('), 'Unrelated cook MUST NOT see Accept button');

            // Owner clicking handleAdminFoodAccept transitions drawer & cache cleanly to Accepted by Cook
            drawerVm.setAdminProfile({ id: 'owner_1', roles: ['owner'], is_owner: true });
            drawerVm.isPlatformOwner = () => true;
            drawerVm.populateDrawerFoodDetails(foodDrawerOrder);
            let acceptedEndpointHit = '';
            drawerVm.fetch = async (url) => {
                acceptedEndpointHit = String(url);
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({
                        success: true,
                        order: { ...foodDrawerOrder, food_status: 'Accepted by Cook', cook_acceptance_status: 'Accepted by Cook', main_order_status: 'Order Confirmed' }
                    })
                };
            };
            await drawerVm.handleAdminFoodAccept('order_ui_cook_1');
            assert.strictEqual(acceptedEndpointHit, '/api/food/orders/order_ui_cook_1/accept');
            assert.strictEqual(drawerVm._domElements.get('drawer-food-acceptance').textContent, 'Accepted by Cook');
            assert(drawerVm._domElements.get('drawer-food-actions').innerHTML.includes('Start Prep'), 'After acceptance, drawer must show Start Prep');

            // Non-food order with instructions shows drawer-general-instructions-box cleanly
            drawerVm.populateDrawerFoodDetails({
                id: 'order_reg_note_1',
                is_food_order: false,
                delivery_address: 'GH12 Room 101',
                items: [{ name: 'Lays', category: 'Snacks & Beverages', quantity: 1 }],
                special_instructions: 'Call when outside door'
            });
            assert.strictEqual(drawerVm._domElements.get('drawer-general-instructions-box').classList.contains('hidden'), false);
            assert.strictEqual(drawerVm._domElements.get('drawer-general-instructions-text').textContent, 'Call when outside door');

            console.log('✓ 5. Concurrent food registry save race fixed, cloud notes persist across cold restarts/42703 pruning, and Admin drawer renders instructions + Accept/Reject buttons cleanly');

            // ------------------------------------------------------------------
            // 6. Authoritative Cancellation, SQL-First Food Sync, & Mutation Counter
            // ------------------------------------------------------------------
            await assert.rejects(
                () => supabaseDb.orders.cancelOrder('order_nonexistent_snap_99', 'Not in SQL', 'admin'),
                /not found/i,
                'cancelOrder must fail when zero SQL rows are updated'
            );

            const orderToCancel = {
                id: 'order_cancel_auth_1',
                user_id: 'cust_cancel_1',
                customer_name: 'Cancel Test',
                delivery_address: 'BH12 Room 404',
                hostel_id: 'BH-12',
                total: 100,
                payment_method: 'UPI',
                payment_status: 'PAID',
                status: 'Order Confirmed',
                is_food_order: true,
                food_status: 'Accepted by Cook',
                cook_id: 'cook_1',
                created_at: new Date().toISOString(),
                status_history: []
            };
            state.tables.orders.push(orderToCancel);

            const cancelStatusRes = await makeRequest(port, 'POST', '/api/orders/admin/status', {
                orderId: 'order_cancel_auth_1',
                status: 'Cancelled',
                refund_amount: 35,
                reason: 'Customer cancelled item'
            }, ownerToken);
            assert.strictEqual(cancelStatusRes.status, 200, 'Cancel with refund_amount must succeed: ' + JSON.stringify(cancelStatusRes.data));
            const sqlCancelled = state.tables.orders.find(o => o.id === 'order_cancel_auth_1');
            assert.strictEqual(sqlCancelled.status, 'Cancelled', 'SQL status must persist Cancelled');
            assert.strictEqual(Number(sqlCancelled.refund_amount), 35, 'SQL refund_amount must persist through cancelOrder options');

            // Food status SQL write failure must fail closed and NOT save divergent foodMeta
            state.tables.orders.push({
                id: 'order_food_sql_fail_1',
                user_id: 'cust_f_1',
                customer_name: 'Food Guard',
                delivery_address: 'BH12 Room 109',
                hostel_id: 'BH-12',
                total: 120,
                status: 'Order Confirmed',
                is_food_order: true,
                food_status: 'Accepted by Cook',
                cook_id: 'cook_1',
                created_at: new Date().toISOString()
            });
            const existingFoodMeta = await foodOrderService.syncFoodMetaFromCloud(true);
            await foodOrderService.saveFoodMeta({
                ...(existingFoodMeta || {}),
                order_food_sql_fail_1: {
                    order_id: 'order_food_sql_fail_1',
                    hostel_id: 'BH-12',
                    cook_id: 'cook_1',
                    cook_acceptance_status: 'Accepted by Cook',
                    status: 'Accepted by Cook',
                    food_status: 'Accepted by Cook',
                    food_items: [{ id: 'prod_maggi', name: 'Masala Maggi', quantity: 2, price: 60 }]
                }
            }, ['order_food_sql_fail_1']);
            const origDbUpdateStatus = supabaseDb.orders.updateStatus;
            try {
                supabaseDb.orders.updateStatus = async () => {
                    throw new Error('Simulated SQL write failure');
                };
                const failFoodRes = await makeRequest(port, 'POST', '/api/food/orders/order_food_sql_fail_1/status', {
                    status: 'Preparing'
                }, ownerToken);
                assert.strictEqual(failFoodRes.status, 500, 'Food status update must fail loudly when SQL update fails');
                const metaAfterFail = await foodOrderService.syncFoodMetaFromCloud(true);
                assert.strictEqual(metaAfterFail.order_food_sql_fail_1.food_status, 'Accepted by Cook', 'foodMeta must not diverge from failed SQL write');
            } finally {
                supabaseDb.orders.updateStatus = origDbUpdateStatus;
            }

            // Confirm food UI action decrements activeOrderMutationsCount BEFORE triggering loadDashboardFoodQueue/loadFoodDeptAdmin
            let observedMutationsInRefresh = -1;
            const refreshVm = createAdminVmHarness();
            refreshVm.setAdminProfile({ id: 'owner_1', roles: ['owner'], is_owner: true });
            refreshVm.isPlatformOwner = () => true;
            refreshVm.setOrdersCache([{ ...foodDrawerOrder, id: 'order_ui_refresh_1', food_status: 'Pending Cook Acceptance' }]);
            refreshVm.loadDashboardFoodQueue = async () => {
                observedMutationsInRefresh = refreshVm.getStateSnapshot().activeOrderMutationsCount;
            };
            refreshVm.fetch = async () => ({
                ok: true,
                status: 200,
                json: async () => ({
                    success: true,
                    order: { ...foodDrawerOrder, order_id: 'order_ui_refresh_1', food_status: 'Accepted by Cook', main_order_status: 'Order Confirmed' }
                })
            });
            await refreshVm.handleAdminFoodAccept('order_ui_refresh_1');
            assert.strictEqual(observedMutationsInRefresh, 0, 'activeOrderMutationsCount must return to 0 before refreshing dashboard food queue');

            // Verify uppercase PostgreSQL roles + full admin.js Assign Cook modal lazy fetch & non-sticking submit
            const upperParsed = foodOrderService.parseStaffRolesAndHostels({
                id: 'cook_upper_1',
                role: 'admin',
                roles: ['STORE_MANAGER', 'COOK', 'FOOD_DEPARTMENT'],
                assigned_hostels: ['GH-12']
            });
            assert.strictEqual(upperParsed.hasExplicitCookRole, true, 'Uppercase SQL roles must be recognized as Cook');
            assert(upperParsed.assignedHostels.includes('GH-12'), 'SQL assigned_hostels must normalize cleanly');

            const fullAdminSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'admin', 'js', 'admin.js'), 'utf8');
            const fullElMap = new Map();
            const fullNoop = () => {};
            const getFullEl = (id) => {
                if (!fullElMap.has(id)) {
                    fullElMap.set(id, {
                        id,
                        addEventListener: fullNoop,
                        removeEventListener: fullNoop,
                        classList: {
                            _s: new Set(['hidden']),
                            add(c) { this._s.add(c); },
                            remove(c) { this._s.delete(c); },
                            toggle(c, f) { if (f === undefined) { if (this._s.has(c)) this._s.delete(c); else this._s.add(c); } else if (f) this._s.add(c); else this._s.delete(c); },
                            contains(c) { return this._s.has(c); }
                        },
                        style: {},
                        dataset: {},
                        innerHTML: '',
                        textContent: '',
                        value: '',
                        disabled: false,
                        options: [],
                        querySelector: () => getFullEl(`${id}_child`),
                        querySelectorAll: () => [],
                        appendChild: fullNoop,
                        insertAdjacentHTML: fullNoop,
                        remove: fullNoop,
                        cloneNode: () => getFullEl(`${id}_clone`),
                        closest: () => null
                    });
                }
                return fullElMap.get(id);
            };
            let reassignCooksFetches = 0;
            let reassignSubmitPostHit = false;
            const fullCtx = {
                console, Math, Date, JSON, Array, Object, String, Number, Boolean, Map, Set, RegExp, Error, Promise, URLSearchParams, URL, Intl, AbortController,
                encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite,
                setTimeout: () => 1, clearTimeout: fullNoop, setInterval: () => 1, clearInterval: fullNoop, requestAnimationFrame: fullNoop,
                addEventListener: fullNoop, removeEventListener: fullNoop,
                fetch: async (url, opts) => {
                    const sUrl = String(url);
                    if (sUrl.startsWith('/api/food/cooks')) {
                        reassignCooksFetches++;
                        return {
                            ok: true,
                            status: 200,
                            json: async () => ({
                                success: true,
                                cooks: [
                                    { id: 'cook_gh_busy', name: 'Dharshana', assigned_hostels: ['GH-1', 'GH-12'], availability: 'Busy', active_orders: 1 },
                                    { id: 'cook_gh_off', name: 'Anvitha', assigned_hostels: ['GH-12'], availability: 'Offline', active_orders: 0 },
                                    { id: 'cook_bh_only', name: 'Siva', assigned_hostels: ['BH-13'], availability: 'Available', active_orders: 0 }
                                ]
                            })
                        };
                    }
                    if (sUrl.includes('/api/food/orders/order_sf8b8vcl/reassign')) {
                        reassignSubmitPostHit = true;
                        assert.strictEqual(getFullEl('btn-submit-reassign').disabled, true, 'Submit button must show disabled loading state during POST');
                        return {
                            ok: true,
                            status: 200,
                            json: async () => ({
                                success: true,
                                message: 'Order assigned to Dharshana.',
                                order: { order_id: 'order_sf8b8vcl', hostel_id: 'GH-12', cook_id: 'cook_gh_busy', cook_name: 'Dharshana', food_status: 'Pending Cook Acceptance' }
                            })
                        };
                    }
                    return { ok: true, status: 200, json: async () => ({ success: true, orders: [], cooks: [] }) };
                },
                WebSocket: function () { },
                localStorage: { getItem: () => 'test_adm_tok', setItem: fullNoop, removeItem: fullNoop },
                sessionStorage: { getItem: () => 'test_adm_tok', setItem: fullNoop, removeItem: fullNoop },
                location: { hostname: 'www.lpuquick.in', protocol: 'https:', host: 'www.lpuquick.in', pathname: '/admin/', search: '', hash: '' },
                navigator: { serviceWorker: { addEventListener: fullNoop } },
                document: {
                    hidden: false,
                    readyState: 'loading',
                    addEventListener: fullNoop,
                    getElementById: (id) => getFullEl(id),
                    querySelector: () => getFullEl('qs_dummy'),
                    querySelectorAll: () => [],
                    createElement: () => getFullEl('ce_dummy'),
                    head: getFullEl('head'),
                    body: getFullEl('body')
                },
                tailwind: {}, supabase: { createClient: fullNoop }, Chart: function () { }
            };
            fullCtx.window = fullCtx;
            fullCtx.self = fullCtx;
            fullCtx.globalThis = fullCtx;
            vm.runInNewContext(fullAdminSrc, fullCtx, { filename: 'admin.js' });
            assert(!String(fullCtx.window.openReassignFoodModal).includes('Select an active cook'), 'Obsolete duplicate openReassignFoodModal must not shadow modal handler');
            assert(String(fullCtx.window.openReassignFoodModal).includes('populateReassignCookSelect') && String(fullCtx.window.openReassignFoodModal).includes('ensureFoodCooksLoaded'), 'Latest async openReassignFoodModal must bind to window');
            vm.runInContext('ordersCache = [{ id: "order_sf8b8vcl", hostel_id: "GH-12", customer_name: "Aarti", food_status: "Pending Assignment" }]; foodOrdersCache = []; foodCooksCache = [];', fullCtx);

            await fullCtx.window.openReassignFoodModal('order_sf8b8vcl', '');
            assert.strictEqual(reassignCooksFetches, 1, 'Opening modal with empty foodCooksCache must fetch /api/food/cooks lazily');
            assert.strictEqual(getFullEl('modal-reassign-food-order').classList.contains('hidden'), false, 'Modal must open cleanly');
            const selectHtml = getFullEl('reassign-cook-select').innerHTML;
            assert.strictEqual(getFullEl('reassign-cook-select').disabled, false, 'Cook select must not remain stuck disabled');
            assert(selectHtml.includes('value="cook_gh_busy"') && !selectHtml.includes('value="cook_gh_busy" disabled'), 'Busy GH-12 cook must be selectable');
            assert(selectHtml.includes('value="cook_gh_off" disabled'), 'Offline GH-12 cook must render disabled');
            assert(!selectHtml.includes('value="cook_bh_only"'), 'Unassigned BH-13 cook must be excluded from GH-12 order');

            getFullEl('reassign-cook-select').value = 'cook_gh_busy';
            await fullCtx.window.submitReassignFoodOrder({ preventDefault: fullNoop });
            assert.strictEqual(reassignSubmitPostHit, true, 'Submitting must POST to reassign endpoint');
            assert.strictEqual(getFullEl('modal-reassign-food-order').classList.contains('hidden'), true, 'Modal must close after successful assignment');
            assert.strictEqual(getFullEl('btn-submit-reassign').disabled, false, 'Assign button must re-enable after submit');
            assert.strictEqual(getFullEl('btn-submit-reassign').textContent, 'Assign Now', 'Assign button label must reset cleanly');

            console.log('✓ 6. Cancellation requires SQL update, food status updates fail closed on SQL error, and Assign Cook modal loads/submits without getting stuck');

            // ------------------------------------------------------------------
            // 7. Nested Product Food Resolution, Terminal Drawer Override & UI Reconcile
            // ------------------------------------------------------------------
            // 7A. Order with nested products category (not yet in food_orders_registry) resolves cleanly for /api/food/orders/:id/status
            state.tables.orders.push({
                id: 'order_nested_food_1',
                user_id: 'cust_nested_1',
                customer_name: 'Neha Singh',
                customer_phone: '9988776655',
                delivery_address: 'GH-12 Room 212',
                hostel_id: 'GH-12',
                total: 69,
                payment_method: 'Pay on Delivery',
                payment_status: 'PENDING',
                status: 'Order Confirmed',
                is_food_order: false,
                food_status: null,
                created_at: new Date().toISOString(),
                status_history: []
            });
            state.tables.order_items.push({
                id: 'oi_nested_1',
                order_id: 'order_nested_food_1',
                product_id: 'prod_nested_maggie',
                quantity: 1,
                unit_price: 69,
                products: {
                    name: 'Double Masala Maggie (2x Masala)',
                    category: "Quick's Instant Food",
                    subcategory: 'Maggi & Noodles',
                    tags: 'hostel:GH-1'
                }
            });

            const nestedFoodRes = await makeRequest(port, 'POST', '/api/food/orders/order_nested_food_1/status', {
                status: 'Cooking'
            }, ownerToken);
            assert.strictEqual(nestedFoodRes.status, 200, 'Nested product food order must resolve instead of returning 404: ' + JSON.stringify(nestedFoodRes.data));
            assert.strictEqual(nestedFoodRes.data.order.food_status, 'Cooking');

            // Verify /api/orders/admin/all includes SQL-authoritative food_status even if missing from foodMeta
            const nestedAdminAll = await makeRequest(port, 'GET', '/api/orders/admin/all?force=true&_t=' + Date.now(), null, ownerToken);
            const nestedFetched = nestedAdminAll.data.orders.find(o => o.id === 'order_nested_food_1');
            assert.strictEqual(nestedFetched.food_status, 'Cooking', 'GET /admin/all must expose SQL food_status cleanly');

            // 7B. Deliver via kitchen endpoint, verify kitchen endpoint STILL blocks terminal revert (400),
            //     AND Owner Main Drawer override CAN revert Delivered -> Out for Delivery & clears completed_at
            await makeRequest(port, 'POST', '/api/food/orders/order_nested_food_1/status', { status: 'Ready for Delivery' }, ownerToken);
            const delivFoodRes = await makeRequest(port, 'POST', '/api/food/orders/order_nested_food_1/status', { status: 'Picked Up / Delivered' }, ownerToken);
            assert.strictEqual(delivFoodRes.status, 200);
            assert.strictEqual(state.tables.orders.find(o => o.id === 'order_nested_food_1').status, 'Delivered');

            const blockedKitchenRevert = await makeRequest(port, 'POST', '/api/food/orders/order_nested_food_1/status', { status: 'Ready for Delivery' }, ownerToken);
            assert.strictEqual(blockedKitchenRevert.status, 400, 'Kitchen endpoint MUST continue blocking terminal status transitions');

            const drawerOverrideRes = await makeRequest(port, 'POST', '/api/orders/admin/status', {
                orderId: 'order_nested_food_1',
                status: 'Out for Delivery'
            }, ownerToken);
            assert.strictEqual(drawerOverrideRes.status, 200, 'Owner Main Drawer override from Delivered -> Out for Delivery must succeed: ' + JSON.stringify(drawerOverrideRes.data));
            const sqlOverridden = state.tables.orders.find(o => o.id === 'order_nested_food_1');
            assert.strictEqual(sqlOverridden.status, 'Out for Delivery');
            assert.strictEqual(sqlOverridden.food_status, 'Ready for Delivery');
            assert.strictEqual(sqlOverridden.completed_at, null, 'Reopening a Delivered order must clear completed_at');

            // 7C. Frontend VM check: applyDrawerStatusUpdate decrements activeOrderMutationsCount BEFORE loadDashboard,
            //     updates foodOrdersCache, and preserves food_status across stale polling & realtime events
            const foodSyncVm = createAdminVmHarness();
            foodSyncVm.setAdminProfile({ id: 'owner_1', roles: ['owner'], is_owner: true });
            foodSyncVm.isPlatformOwner = () => true;
            foodSyncVm.activeView = 'dashboard';
            foodSyncVm.setOrdersCache([{
                id: 'order_ui_food_sync',
                status: 'Delivered',
                food_status: 'Picked Up / Delivered',
                is_food_order: true,
                total: 69,
                payment_method: 'Pay on Delivery',
                payment_status: 'PAID'
            }]);
            foodSyncVm.foodOrdersCache = [{
                order_id: 'order_ui_food_sync',
                status: 'Picked Up / Delivered',
                food_status: 'Picked Up / Delivered',
                main_order_status: 'Delivered'
            }];
            foodSyncVm.currentDrawerOrderId = 'order_ui_food_sync';
            foodSyncVm.makeEl('drawer-status-select', { value: 'Out for Delivery' });
            foodSyncVm.makeEl('btn-drawer-apply-status', { textContent: 'Update Order Status' });
            let mutationsInDashboardRefresh = -1;
            foodSyncVm.loadDashboard = async () => {
                mutationsInDashboardRefresh = foodSyncVm.getStateSnapshot().activeOrderMutationsCount;
            };
            foodSyncVm.fetchWithTimeout = async (url) => {
                if (url === '/api/orders/admin/status') {
                    return {
                        ok: true,
                        status: 200,
                        json: async () => ({
                            success: true,
                            order: {
                                id: 'order_ui_food_sync',
                                status: 'Out for Delivery',
                                food_status: 'Ready for Delivery',
                                is_food_order: true
                            }
                        })
                    };
                }
                return { ok: true, status: 200, json: async () => ({ success: true, orders: [] }) };
            };
            await foodSyncVm.applyDrawerStatusUpdate();
            assert.strictEqual(mutationsInDashboardRefresh, 0, 'activeOrderMutationsCount must return to 0 before loadDashboard refresh');
            assert.strictEqual(foodSyncVm.getStateSnapshot().ordersCache[0].food_status, 'Ready for Delivery');
            assert.strictEqual(foodSyncVm.getStateSnapshot().foodOrdersCache[0].food_status, 'Ready for Delivery', 'foodOrdersCache must sync with Main Drawer status update');

            // Stale realtime ORDER_STATUS_UPDATE reverting to Delivered must be blocked, and stale food list poll must reconcile
            foodSyncVm.dispatchRealtimeTestEvent({
                type: 'ORDER_STATUS_UPDATE',
                orderId: 'order_ui_food_sync',
                status: 'Delivered',
                food_status: 'Picked Up / Delivered'
            });
            assert.strictEqual(foodSyncVm.getStateSnapshot().ordersCache[0].status, 'Out for Delivery', 'Stale realtime status packet must not revert recent drawer override');
            const reconciledFoodQueue = foodSyncVm.reconcileFoodOrdersWithRecentUpdates([{
                order_id: 'order_ui_food_sync',
                status: 'Picked Up / Delivered',
                food_status: 'Picked Up / Delivered'
            }]);
            assert.strictEqual(reconciledFoodQueue[0].food_status, 'Ready for Delivery', 'reconcileFoodOrdersWithRecentUpdates must preserve confirmed food_status');

            console.log('✓ 7. Nested food order resolution, terminal Main Drawer override, and multi-cache status/food_status sync verified');
            console.log('\n🎉 ALL ORDER SYNC & DELETE PERSISTENCE VERIFICATION TESTS PASSED!');
        } finally {
            await new Promise(resolve => server.close(resolve));
        }
    } finally {
        activeMockSupabase = null;
        supabaseModule.getSupabaseClient = origGetSupabase;
        realtime.broadcastStatusUpdate = origBroadcastStatusUpdate;
        realtime.broadcastOrderDeleted = origBroadcastOrderDeleted;
        cache.invalidateOrders();
        for (const f of backupFiles) {
            const p = path.join(dataDir, f);
            if (backups[f] !== null) fs.writeFileSync(p, backups[f], 'utf8');
            else if (fs.existsSync(p)) fs.unlinkSync(p);
        }
    }
}

runTests().catch(err => {
    console.error('❌ ORDER SYNC PERSISTENCE TEST FAILURE:', err);
    process.exit(1);
});
