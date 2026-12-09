const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

function createSimulator() {
    const realtimeEvents = [];
    let simulateAvailabilityError = false;

    const invBh13 = JSON.stringify({
        prod_lays: { stock_left: 10, in_stock: true, deleted: false, updated_at: '2026-12-09T01:00:00.000Z' }
    });
    const invGh12 = JSON.stringify({
        prod_coffee: { stock_left: 10, in_stock: true, deleted: false, updated_at: '2026-12-09T01:00:00.000Z' }
    });

    const appAvailabilityMap = new Map([
        ['catalog_version', { id: 'catalog_version', message: 'ver_lock_test_1', updated_at: '2026-12-09T01:00:00.000Z' }],
        ['order_mode_config_BH-13', {
            id: 'order_mode_config_BH-13',
            message: JSON.stringify({ hostel_id: 'BH-13', delivery_enabled: true, takeaway_enabled: true, maintenance_fee: 2, maintenance_fee_type: 'fixed', maintenance_fee_enabled: true }),
            updated_at: '2026-12-09T01:00:00.000Z'
        }],
        ['order_mode_settings', {
            id: 'order_mode_settings',
            message: JSON.stringify({
                'BH-13': { delivery_enabled: true, takeaway_enabled: true },
                'BH-12': { delivery_enabled: true, takeaway_enabled: true },
                'GH12': { delivery_enabled: true, takeaway_enabled: true },
                'GH-12': { delivery_enabled: true, takeaway_enabled: true }
            }),
            updated_at: '2026-12-09T01:00:00.000Z'
        }],
        ['inventory_BH_13', { id: 'inventory_BH_13', message: invBh13, updated_at: '2026-12-09T01:00:00.000Z' }],
        ['inventory_GH_12', { id: 'inventory_GH_12', message: invGh12, updated_at: '2026-12-09T01:00:00.000Z' }],
        ['inventory_GH_1', { id: 'inventory_GH_1', message: invGh12, updated_at: '2026-12-09T01:00:00.000Z' }],
        ['hostels_registry', {
            id: 'hostels_registry',
            message: JSON.stringify([
                { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE', blocks: ['Block A', 'Block B'] },
                { id: 'BH-12', name: 'Boys Hostel 12', status: 'ACTIVE', blocks: ['Block A', 'Block B'] },
                { id: 'GH12', name: 'Girls Hostel 12', status: 'ACTIVE', blocks: ['Block A', 'Block B'] },
                { id: 'GH-1', name: 'Girls Hostel 1', status: 'ACTIVE', blocks: ['Block A', 'Block B'] }
            ]),
            updated_at: '2026-12-09T01:00:00.000Z'
        }]
    ]);

    const tables = {
        users: new Map([
            ['nivas_naidu_ad', {
                id: 'nivas_naidu_ad',
                name: 'Nivas Naidu',
                email: 'nivasnaiduad@lpu-quick.com',
                phone: '07671836211',
                role: 'owner',
                is_owner: true,
                account_status: 'ACTIVE',
                dob: JSON.stringify({ roles: ['owner', 'store_manager'], assigned_hostel_id: null, assigned_hostels: [] })
            }]
        ]),
        hostels: new Map([
            ['BH-13', { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE' }],
            ['BH-12', { id: 'BH-12', name: 'Boys Hostel 12', status: 'ACTIVE' }],
            ['GH12', { id: 'GH12', name: 'Girls Hostel 12', status: 'ACTIVE' }],
            ['GH-1', { id: 'GH-1', name: 'Girls Hostel 1', status: 'ACTIVE' }]
        ]),
        products: new Map([
            ['prod_lays', {
                id: 'prod_lays',
                hostel_id: 'BH-13',
                assigned_hostels: ['BH-13', 'BH-12'],
                name: 'Classic Lays Pack',
                category: 'Snacks & Beverages',
                subcategory: 'Chips',
                price: 50,
                mrp: 50,
                cost_price: 30,
                unit: 'pack',
                size: '90g',
                tags: 'hostel:BH-13',
                in_stock: true,
                version: 1
            }],
            ['prod_coffee', {
                id: 'prod_coffee',
                hostel_id: 'GH12',
                assigned_hostels: ['GH12', 'GH-1'],
                name: 'Hot Coffee',
                category: "Quick's Instant Food",
                subcategory: 'Hot Beverages',
                price: 60,
                mrp: 75,
                cost_price: 30,
                unit: 'cup',
                size: 'Regular',
                prep_time_minutes: 5,
                tags: 'hostel:GH12',
                in_stock: true,
                version: 1
            }]
        ]),
        app_availability: appAvailabilityMap,
        cart_items: new Map(),
        orders: new Map(),
        order_items: new Map(),
        blacklisted_users: new Map(),
        audit_logs: new Map()
    };

    function matchesFilters(row, filters) {
        return filters.every(f => {
            const val = row[f.col];
            if (f.op === 'eq') return val === f.val;
            if (f.op === 'in') return Array.isArray(f.val) && f.val.includes(val);
            if (f.op === 'neq') return val !== f.val;
            if (f.op === 'like') {
                const pat = String(f.val).replace(/%/g, '');
                return String(val || '').includes(pat);
            }
            if (f.op === 'ilike') {
                const pat = String(f.val).replace(/%/g, '').toLowerCase();
                return String(val || '').toLowerCase() === pat;
            }
            if (f.op === 'or') return f.clauses.some(cl => row[cl.col] === cl.val);
            return true;
        });
    }

    function createQueryBuilder(tableName) {
        if (!tables[tableName]) tables[tableName] = new Map();
        const table = tables[tableName];
        const state = { op: 'select', filters: [], payload: null, singleMode: null, orderBy: null };
        const builder = {
            select() { return builder; },
            eq(col, val) { state.filters.push({ op: 'eq', col, val }); return builder; },
            in(col, val) { state.filters.push({ op: 'in', col, val }); return builder; },
            neq(col, val) { state.filters.push({ op: 'neq', col, val }); return builder; },
            not() { return builder; },
            like(col, val) { state.filters.push({ op: 'like', col, val }); return builder; },
            ilike(col, val) { state.filters.push({ op: 'ilike', col, val }); return builder; },
            or(expr) {
                const clauses = String(expr || '').split(',').map(part => {
                    const segs = part.trim().split('.');
                    if (segs.length >= 3 && segs[1] === 'eq') {
                        return { col: segs[0], val: segs.slice(2).join('.') };
                    }
                    return null;
                }).filter(Boolean);
                if (clauses.length > 0) state.filters.push({ op: 'or', clauses });
                return builder;
            },
            order(col, opts = {}) { state.orderBy = { col, ascending: opts.ascending !== false }; return builder; },
            limit() { return builder; },
            insert(rows) { state.op = 'insert'; state.payload = Array.isArray(rows) ? rows : [rows]; return builder; },
            upsert(rows) { state.op = 'upsert'; state.payload = Array.isArray(rows) ? rows : [rows]; return builder; },
            update(obj) { state.op = 'update'; state.payload = obj; return builder; },
            delete() { state.op = 'delete'; return builder; },
            single() { state.singleMode = 'single'; return execute(); },
            maybeSingle() { state.singleMode = 'maybeSingle'; return execute(); },
            then(resolve, reject) { return execute().then(resolve, reject); }
        };

        async function execute() {
            if (tableName === 'app_availability' && simulateAvailabilityError && state.op === 'select') {
                return { data: null, error: { message: 'Simulated Supabase outage' } };
            }
            if (tableName === 'users' && simulateAvailabilityError && state.op === 'select' &&
                state.filters.some(f => f.col === 'id' && f.val === '__system_store_availability__')) {
                return { data: null, error: { message: 'Simulated users fallback outage' } };
            }

            if (state.op === 'select') {
                let rows = Array.from(table.values())
                    .filter(r => matchesFilters(r, state.filters))
                    .map(r => ({ ...r }));
                if (state.singleMode === 'maybeSingle') return { data: rows[0] || null, error: null };
                if (state.singleMode === 'single') return rows[0] ? { data: rows[0], error: null } : { data: null, error: { message: 'Not found' } };
                return { data: rows, error: null };
            }
            if (state.op === 'insert') {
                const out = [];
                for (const r of state.payload) {
                    const id = r.id || `id_${Math.random().toString(36).slice(2, 10)}`;
                    const copy = { created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...r, id };
                    table.set(id, copy);
                    out.push({ ...copy });
                }
                return state.singleMode ? { data: out[0], error: null } : { data: out, error: null };
            }
            if (state.op === 'upsert') {
                const out = [];
                for (const r of state.payload) {
                    const id = r.id || `id_${Math.random().toString(36).slice(2, 10)}`;
                    const next = { ...(table.get(id) || {}), ...r, id };
                    table.set(id, next);
                    out.push({ ...next });
                }
                return state.singleMode ? { data: out[0], error: null } : { data: out, error: null };
            }
            if (state.op === 'update') {
                const out = [];
                for (const [id, r] of table.entries()) {
                    if (matchesFilters(r, state.filters)) {
                        const next = { ...r, ...state.payload };
                        table.set(id, next);
                        out.push({ ...next });
                    }
                }
                return state.singleMode ? { data: out[0] || null, error: null } : { data: out, error: null };
            }
            if (state.op === 'delete') {
                for (const [id, r] of table.entries()) {
                    if (matchesFilters(r, state.filters)) table.delete(id);
                }
                return { data: [], error: null };
            }
            return { data: [], error: null };
        }

        return builder;
    }

    const client = {
        from: (t) => createQueryBuilder(t),
        channel: () => ({
            send: async (m) => realtimeEvents.push(m),
            httpSend: async (e, p) => realtimeEvents.push({ e, p }),
            subscribe: () => {}
        })
    };

    return {
        client,
        tables,
        setAvailabilityError(val) { simulateAvailabilityError = Boolean(val); }
    };
}

async function runTests() {
    console.log('==================================================================');
    console.log('STORE CLOSED ORDER ENFORCEMENT & CACHE BYPASS REGRESSION SUITE');
    console.log('==================================================================\n');

    process.env.NODE_ENV = 'test';
    delete process.env.VERCEL;
    process.env.ADMIN_SESSION_SECRET = 'test_store_lock_admin_secret_32chars';
    process.env.CUSTOMER_SESSION_SECRET = 'test_store_lock_cust_secret_32chars';
    process.env.PARTNER_SESSION_SECRET = 'test_store_lock_partner_secret_32';
    process.env.JWT_SECRET = 'test_store_lock_jwt_secret_32chars';

    const sim = createSimulator();
    const supabaseModPath = require.resolve('../supabase');
    const origSupabaseMod = require(supabaseModPath);
    require.cache[supabaseModPath] = {
        id: supabaseModPath,
        filename: supabaseModPath,
        loaded: true,
        exports: {
            ...origSupabaseMod,
            getSupabaseClient: () => sim.client,
            isServerlessRuntime: () => true
        }
    };

    const supabaseDb = require('../db/supabaseDb');
    const tmpDir = os.tmpdir();
    supabaseDb.availability._lockMetaFilePath = path.join(tmpDir, `lpuquick_lock_meta_test_${Date.now()}.json`);
    supabaseDb.inventory._localFilePath = path.join(tmpDir, `lpuquick_inv_test_${Date.now()}.json`);
    supabaseDb.hostels._localFilePath = path.join(tmpDir, `lpuquick_hostels_test_${Date.now()}.json`);

    // Ensure createOrder succeeds cleanly in unit test if checkout reaches DB write
    const origCreateOrder = supabaseDb.orders.createOrder;
    let createOrderCalls = 0;
    supabaseDb.orders.createOrder = async (payload, items) => {
        createOrderCalls++;
        return { ...payload, items, stockUpdates: [] };
    };

    const cache = require('../cache');
    const orderModeService = require('../services/orderModeService');
    orderModeService._configFilePath = path.join(tmpDir, `lpuquick_order_mode_test_${Date.now()}.json`);
    orderModeService.getStoreSettings = async (hid) => ({
        hostel_id: hid || 'BH-13',
        name: 'Campus Dark Store',
        address: 'Campus Hub',
        phone: '9999999999',
        maps_url: '',
        hours: '9 AM - 2 AM',
        delivery_enabled: true,
        takeaway_enabled: true,
        maintenance_fee: 2,
        maintenance_fee_enabled: true,
        maintenance_fee_type: 'fixed'
    });
    const { generateAdminToken } = require('../middleware/adminAuth');
    const ownerToken = generateAdminToken('nivas_naidu_ad', 'owner');
    const app = require('../app');

    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    async function api(urlPath, opts = {}) {
        const res = await fetch(`${baseUrl}${urlPath}`, {
            ...opts,
            headers: {
                'Content-Type': 'application/json',
                ...(opts.headers || {})
            }
        });
        const data = await res.json().catch(() => ({}));
        return { status: res.status, headers: res.headers, data };
    }

    try {
        // TEST 1: Global Master Lock blocks hostels with NO individual row in app_availability
        console.log('1. Testing Global Master Lock blocks unconfigured hostels (no default timestamp override)...');
        const lockAllRes = await api('/api/admin/client-lock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ lock_type: 'IMMEDIATE', hostel_id: 'ALL', message: 'All stores closed for maintenance' })
        });
        assert.strictEqual(lockAllRes.status, 200, 'Admin lock ALL succeeds');
        assert(!sim.tables.app_availability.has('store_BH-13'), 'No individual row exists for BH-13 yet');

        const statusBh13 = await api('/api/client/status?hostel_id=BH-13');
        assert.strictEqual(statusBh13.status, 200);
        assert.strictEqual(statusBh13.data.is_locked, true, 'BH-13 must be locked when Global Lock is active');
        assert.match(String(statusBh13.headers.get('cache-control') || ''), /no-store/i, 'Client status disables edge/browser caching');

        const coGlobalLocked = await api('/api/checkout', {
            method: 'POST',
            body: JSON.stringify({
                userId: 'guest_test_lock_1',
                hostel_id: 'BH-13',
                deliveryAddress: '[BH-13] Boys Hostel 13 (Block A), Room 101',
                customerPhone: '9876543210',
                paymentMethod: 'Pay on Delivery',
                items: [{ product_id: 'prod_lays', quantity: 1 }]
            })
        });
        assert.strictEqual(coGlobalLocked.status, 400, 'Checkout must reject with 400 when Global Lock active');
        assert.strictEqual(coGlobalLocked.data.code, 'STORE_CLOSED', 'Error code must be STORE_CLOSED');
        assert.strictEqual(createOrderCalls, 0, 'createOrder must NEVER be called while locked');

        const coPlaceLocked = await api('/api/checkout/place', {
            method: 'POST',
            body: JSON.stringify({
                userId: 'guest_test_lock_1',
                hostel_id: 'GH12',
                deliveryAddress: '[GH12] Girls Hostel 12 (Block A), Room 202',
                customerPhone: '9876543210',
                paymentMethod: 'Pay on Delivery',
                items: [{ product_id: 'prod_coffee', quantity: 1 }]
            })
        });
        assert.strictEqual(coPlaceLocked.status, 400, '/checkout/place must also reject GH12 when Global Lock active');
        assert.strictEqual(coPlaceLocked.data.code, 'STORE_CLOSED');

        const coTakeawayLocked = await api('/api/checkout', {
            method: 'POST',
            body: JSON.stringify({
                userId: 'guest_test_lock_takeaway',
                hostel_id: 'BH-13',
                order_mode: 'TAKEAWAY',
                customerPhone: '9876543210',
                paymentMethod: 'Pay on Delivery',
                items: [{ product_id: 'prod_lays', quantity: 1 }]
            })
        });
        assert.strictEqual(coTakeawayLocked.status, 400, 'TAKEAWAY must also reject with 400 when store is locked');
        assert.strictEqual(coTakeawayLocked.data.code, 'STORE_CLOSED');
        assert.strictEqual(createOrderCalls, 0);

        // TEST 2: Cross-Lambda Stale Cache Bypass
        console.log('2. Testing Checkout & Client Status bypass stale 30s local cache after remote DB lock...');
        // Poison local Lambda cache as if open before Admin closed store on another Lambda
        cache.set('availability:record:store_main', { id: 'store_main', is_locked: false, lock_type: 'NONE', created_by: 'admin', updated_at: '2026-12-09T00:00:00.000Z' }, 60000);
        cache.set('availability:record:store_BH-13', { id: 'store_BH-13', is_locked: false, lock_type: 'NONE', created_by: 'admin', updated_at: '2026-12-09T00:00:00.000Z' }, 60000);

        const freshStatusUnderStaleCache = await api('/api/client/status?hostel_id=BH-13');
        assert.strictEqual(freshStatusUnderStaleCache.data.is_locked, true, '/api/client/status must bypass stale local cache');

        const checkoutUnderStaleCache = await api('/api/checkout', {
            method: 'POST',
            body: JSON.stringify({
                userId: 'guest_test_lock_2',
                hostel_id: 'BH-13',
                deliveryAddress: '[BH-13] Boys Hostel 13 (Block A), Room 102',
                customerPhone: '9876543210',
                paymentMethod: 'Pay on Delivery',
                items: [{ product_id: 'prod_lays', quantity: 1 }]
            })
        });
        assert.strictEqual(checkoutUnderStaleCache.status, 400, 'Checkout must bypass stale local cache and reject with 400');
        assert.strictEqual(checkoutUnderStaleCache.data.code, 'STORE_CLOSED');
        assert.strictEqual(createOrderCalls, 0);

        // TEST 3: Explicit Unlock of BH-13 under Master Lock unlocks ONLY BH-13 while GH12 remains closed
        console.log('3. Testing per-hostel unlock exception vs other locked hostels & SYSTEM_EXPIRY safety...');
        await new Promise(r => setTimeout(r, 15));
        const unlockBh13Res = await api('/api/admin/client-lock', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ hostel_id: 'BH-13' })
        });
        assert.strictEqual(unlockBh13Res.status, 200);

        const coBh13Open = await api('/api/checkout', {
            method: 'POST',
            body: JSON.stringify({
                userId: 'guest_test_lock_3',
                hostel_id: 'BH-13',
                deliveryAddress: '[BH-13] Boys Hostel 13 (Block A), Room 103',
                customerPhone: '9876543210',
                paymentMethod: 'Pay on Delivery',
                items: [{ product_id: 'prod_lays', quantity: 1 }]
            })
        });
        assert.strictEqual(coBh13Open.status, 200, `Explicitly unlocked BH-13 allows checkout, got: ${JSON.stringify(coBh13Open.data)}`);
        assert.strictEqual(createOrderCalls, 1);

        // Even if GH12 had an older SYSTEM_EXPIRY unlock newer than masterTime, master lock must still hold!
        sim.tables.app_availability.set('store_GH12', {
            id: 'store_GH12',
            is_locked: false,
            lock_type: 'NONE',
            message: null,
            start_at: null,
            end_at: null,
            created_by: 'SYSTEM_EXPIRY',
            updated_at: new Date(Date.now() + 5000).toISOString()
        });
        const coGh12AfterExpiry = await api('/api/checkout', {
            method: 'POST',
            body: JSON.stringify({
                userId: 'guest_test_lock_4',
                hostel_id: 'GH-12',
                deliveryAddress: '[GH-12] Girls Hostel 12 (Block A), Room 202',
                customerPhone: '9876543210',
                paymentMethod: 'Pay on Delivery',
                items: [{ product_id: 'prod_coffee', quantity: 1 }]
            })
        });
        assert.strictEqual(coGh12AfterExpiry.status, 400, 'SYSTEM_EXPIRY must NOT bypass active Global Lock');
        assert.strictEqual(coGh12AfterExpiry.data.code, 'STORE_CLOSED');

        // TEST 4: Unlock ALL, then lock ONLY GH-12 (separator mismatch test: store_GH-12 vs GH12)
        console.log('4. Testing separator variant matching (store_GH-12 vs GH12 / [GH12] vs [GH-12])...');
        await api('/api/admin/client-lock', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ hostel_id: 'ALL' })
        });
        await api('/api/admin/client-lock', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ hostel_id: 'GH12' })
        });
        sim.tables.app_availability.delete('store_GH12');
        sim.tables.app_availability.set('store_GH-12', {
            id: 'store_GH-12',
            is_locked: true,
            lock_type: 'IMMEDIATE',
            message: 'GH12 Closed Directly',
            created_by: 'nivas_naidu_ad',
            updated_at: new Date().toISOString()
        });

        const gh12Status = await api('/api/client/status?hostel_id=GH12');
        assert.strictEqual(gh12Status.data.is_locked, true, 'GH12 status must match store_GH-12 row');

        const coGh12Bracketed = await api('/api/checkout', {
            method: 'POST',
            body: JSON.stringify({
                userId: 'guest_test_lock_5',
                hostel_id: 'GH12',
                deliveryAddress: '[GH12] Girls Hostel 12 (Block A), Room 305',
                customerPhone: '9876543210',
                paymentMethod: 'Pay on Delivery',
                items: [{ product_id: 'prod_coffee', quantity: 1 }]
            })
        });
        assert.strictEqual(coGh12Bracketed.status, 400, 'Checkout for GH12 must detect store_GH-12 lock');
        assert.strictEqual(coGh12Bracketed.data.code, 'STORE_CLOSED');

        // TEST 5: Fail-Closed when availability DB errors
        console.log('5. Testing fail-closed checkout guard during database availability error...');
        sim.setAvailabilityError(true);
        const coDbDown = await api('/api/checkout', {
            method: 'POST',
            body: JSON.stringify({
                userId: 'guest_test_lock_6',
                hostel_id: 'BH-13',
                deliveryAddress: '[BH-13] Boys Hostel 13 (Block A), Room 101',
                customerPhone: '9876543210',
                paymentMethod: 'Pay on Delivery',
                items: [{ product_id: 'prod_lays', quantity: 1 }]
            })
        });
        sim.setAvailabilityError(false);
        assert.strictEqual(coDbDown.status, 503, 'Checkout must fail CLOSED (503) if store availability lookup fails');
        assert.strictEqual(coDbDown.data.code, 'STORE_AVAILABILITY_UNAVAILABLE');
        assert.strictEqual(createOrderCalls, 1, 'No order placed while availability verification unavailable');

        // TEST 6: Sandbox UPI Payment Order Creation enforces Store Lock
        console.log('6. Testing sandbox payment order creation enforces store lock...');
        const { createSandboxPaymentService } = require('../services/sandboxPaymentService');
        const mockSandboxStore = {
            isConfigured: () => true,
            async getCatalogItemsByIds(ids) {
                return ids.map(id => ({ id, name: 'Test Item', price: 50, mrp: 60 }));
            },
            async findOrderByIdempotencyKey() { return null; },
            async createOrderRecord() { throw new Error('Should not create payment order when closed'); }
        };
        const lockedSbxService = createSandboxPaymentService({
            store: mockSandboxStore,
            availability: supabaseDb.availability,
            gatewayClient: { async createOrder() { throw new Error('Should not call gateway when closed'); } }
        });

        await assert.rejects(
            () => lockedSbxService.createSandboxCheckoutOrder({
                userId: 'sbx_user_1',
                hostel_id: 'GH12',
                items: [{ product_id: 'prod_coffee', quantity: 1 }]
            }),
            (err) => err && err.code === 'STORE_CLOSED' && err.statusCode === 400,
            'Sandbox payment order creation must reject with STORE_CLOSED (400) when store is locked'
        );

        // TEST 7: Frontend Parity & Guard Checks
        console.log('7. Verifying customer frontend & Service Worker guards and public/ mirror parity...');
        const pairs = ['sw.js', 'js/api.js', 'js/app.js', 'js/pages/cart.js', 'js/pages/checkout.js'];
        for (const rel of pairs) {
            const cBytes = fs.readFileSync(path.join(__dirname, '..', '..', 'client', rel));
            const pBytes = fs.readFileSync(path.join(__dirname, '..', '..', 'public', rel));
            const cHash = crypto.createHash('sha256').update(cBytes).digest('hex');
            const pHash = crypto.createHash('sha256').update(pBytes).digest('hex');
            assert.strictEqual(cHash, pHash, `${rel} must be identical across client/ and public/`);
        }

        const swSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'sw.js'), 'utf8');
        assert(!swSrc.includes("url.pathname === '/api/client/status'"), 'SW must not cache /api/client/status');

        const appSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'js', 'app.js'), 'utf8');
        assert(appSrc.includes('ensureStoreOpenBeforeCheckout'), 'app.js exports ensureStoreOpenBeforeCheckout');
        assert(appSrc.includes('#tap-to-pay-btn') && appSrc.includes("'pay-slider-track'"), 'app.js locks checkout tap button and slider track');

        const checkoutSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'js', 'pages', 'checkout.js'), 'utf8');
        assert(checkoutSrc.includes('checkout-store-closed-banner'), 'checkout.js renders Store Closed guard banner');
        assert(checkoutSrc.includes('ensureStoreOpenBeforeCheckout'), 'checkout.js verifies live open status before checkout');

        console.log('\n🎉 ALL 7 STORE-CLOSED ENFORCEMENT REGRESSION TESTS PASSED!');
    } finally {
        supabaseDb.orders.createOrder = origCreateOrder;
        require.cache[supabaseModPath].exports = origSupabaseMod;
        server.close();
        try { fs.unlinkSync(supabaseDb.availability._lockMetaFilePath); } catch { }
        try { fs.unlinkSync(supabaseDb.inventory._localFilePath); } catch { }
        try { fs.unlinkSync(supabaseDb.hostels._localFilePath); } catch { }
    }
}

runTests().catch(err => {
    console.error('❌ TEST FAILED:', err);
    process.exit(1);
});
