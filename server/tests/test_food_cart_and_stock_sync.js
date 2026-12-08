const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

function createFullSimulator() {
    const realtimeEvents = [];
    const groupInv = JSON.stringify({
        prod_coffee: { stock_left: 4, in_stock: true, deleted: false, updated_at: '2026-12-09T01:00:00.000Z' },
        prod_maggie: { stock_left: 11, in_stock: true, deleted: false, updated_at: '2026-12-09T01:00:00.000Z' },
        prod_soup: { stock_left: 5, in_stock: true, deleted: false, updated_at: '2026-12-09T01:00:00.000Z' },
        prod_lays: { stock_left: 8, in_stock: true, deleted: false, updated_at: '2026-12-09T01:00:00.000Z' }
    });

    const groupsFile = path.join(__dirname, '..', 'data', 'hostel_groups.json');
    const groupsJson = fs.existsSync(groupsFile) ? JSON.parse(fs.readFileSync(groupsFile, 'utf8')) : [];
    const matchedGroup = groupsJson.find(g => (g.status === 'active' || g.is_active === true) && (g.hostel_ids || []).includes('GH-12'));
    const rawPool = matchedGroup && matchedGroup.inventory_mode === 'shared' ? `group_${matchedGroup.id}` : 'GH-12';
    const poolNorm = String(rawPool || 'GH-12').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const sharedPoolKey = rawPool.match(/(BH|GH)[-\s]?(\d+)/i)
        ? `inventory_${rawPool.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`
        : `inventory_${poolNorm}`;

    const groupInvRow = {
        message: groupInv,
        updated_at: '2026-12-09T01:00:00.000Z'
    };

    const appAvailabilityMap = new Map([
        ['catalog_version', { id: 'catalog_version', message: 'ver_initial_1', updated_at: '2026-12-09T01:00:00.000Z' }],
        [sharedPoolKey, { id: sharedPoolKey, ...groupInvRow }],
        ['inventory_GH_1', { id: 'inventory_GH_1', ...groupInvRow }],
        ['inventory_GH_12', { id: 'inventory_GH_12', ...groupInvRow }],
        ['inventory_BH_13', {
            id: 'inventory_BH_13',
            message: JSON.stringify({
                prod_lays: { stock_left: 9, in_stock: true, deleted: false, updated_at: '2026-12-09T01:00:00.000Z' }
            }),
            updated_at: '2026-12-09T01:00:00.000Z'
        }],
        ['inventory_BH_1', {
            id: 'inventory_BH_1',
            message: JSON.stringify({
                prod_bh1_only: { stock_left: 6, in_stock: true, deleted: false, updated_at: '2026-12-09T01:00:00.000Z' }
            }),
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
                role: 'admin',
                is_owner: true,
                account_status: 'ACTIVE',
                dob: JSON.stringify({ roles: ['owner', 'store_manager', 'inventory_manager'], assigned_hostel_id: null, assigned_hostels: [] })
            }],
            ['cook_gh_main', {
                id: 'cook_gh_main',
                name: 'Chef Sunita',
                email: 'cookgh@lpu-quick.com',
                phone: '9999911111',
                role: 'admin',
                account_status: 'ACTIVE',
                dob: JSON.stringify({ roles: ['cook', 'food_department'], assigned_hostel_id: 'GH-1', assigned_hostels: ['GH-1', 'GH-12'] })
            }]
        ]),
        hostels: new Map([
            ['BH-13', { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE' }],
            ['BH-1', { id: 'BH-1', name: 'Boys Hostel 1', status: 'ACTIVE' }],
            ['GH-1', { id: 'GH-1', name: 'Girls Hostel 1', status: 'ACTIVE' }],
            ['GH-12', { id: 'GH-12', name: 'Girls Hostel 12', status: 'ACTIVE' }]
        ]),
        products: new Map([
            ['prod_coffee', {
                id: 'prod_coffee',
                hostel_id: 'GH-1',
                assigned_hostels: ['GH-1', 'GH-2', 'GH-3', 'GH-4', 'GH-11', 'GH-12'],
                name: 'Coffee',
                category: "Quick's Instant Food",
                subcategory: 'Hot Beverages',
                price: 30,
                mrp: 45,
                cost_price: 15,
                unit: 'piece',
                size: 'Cooked',
                prep_time_minutes: 5,
                image_url: 'https://example.com/coffee.jpg',
                tags: 'hostel:GH-1',
                in_stock: true,
                created_at: '2026-10-01T10:00:00.000Z',
                updated_at: '2026-10-01T10:00:00.000Z',
                version: 1
            }],
            ['prod_maggie', {
                id: 'prod_maggie',
                hostel_id: 'GH-1',
                assigned_hostels: null,
                name: 'Double Masala Maggie (2x Masala)',
                category: "Quick's Instant Food",
                subcategory: 'Noodles',
                price: 69,
                mrp: 75,
                cost_price: 35,
                unit: 'piece',
                size: 'Cooked',
                prep_time_minutes: 8,
                image_url: 'https://example.com/maggie.jpg',
                tags: 'hostel:GH-1',
                in_stock: true,
                created_at: '2026-10-01T10:00:00.000Z',
                updated_at: '2026-10-01T10:00:00.000Z',
                version: 1
            }],
            ['prod_soup', {
                id: 'prod_soup',
                hostel_id: 'GH-1',
                assigned_hostels: null,
                name: 'Knor Sweet Corn Soup',
                category: "Quick's Instant Food",
                subcategory: 'Soup',
                price: 25,
                mrp: 35,
                cost_price: 12,
                unit: 'piece',
                size: 'Cooked',
                prep_time_minutes: 5,
                image_url: 'https://example.com/soup.jpg',
                tags: 'hostel:GH-1',
                in_stock: true,
                created_at: '2026-10-01T10:00:00.000Z',
                updated_at: '2026-10-01T10:00:00.000Z',
                version: 1
            }],
            ['prod_lays', {
                id: 'prod_lays',
                hostel_id: 'BH-13',
                assigned_hostels: null,
                name: 'Classic Salted Lays',
                category: 'Snacks & Beverages',
                subcategory: 'Chips',
                price: 20,
                mrp: 20,
                cost_price: 14,
                unit: 'pack',
                size: '50g',
                image_url: 'https://example.com/lays.jpg',
                tags: 'hostel:BH-13',
                in_stock: true,
                created_at: '2026-10-01T10:00:00.000Z',
                updated_at: '2026-10-01T10:00:00.000Z',
                version: 1
            }],
            ['prod_bh1_only', {
                id: 'prod_bh1_only',
                hostel_id: 'BH-1',
                assigned_hostels: ['BH-1'],
                name: 'BH-1 Exclusive Sandwich',
                category: "Quick's Instant Food",
                subcategory: 'Snacks',
                price: 55,
                mrp: 60,
                cost_price: 30,
                unit: 'piece',
                size: 'Cooked',
                image_url: 'https://example.com/sandwich.jpg',
                tags: 'hostel:BH-1',
                in_stock: true,
                created_at: '2026-10-01T10:00:00.000Z',
                updated_at: '2026-10-01T10:00:00.000Z',
                version: 1
            }]
        ]),
        app_availability: appAvailabilityMap,
        cart_items: new Map(),
        orders: new Map(),
        order_items: new Map(),
        analytics: new Map()
    };

    function matchesFilters(row, filters) {
        return filters.every(f => {
            const val = row[f.col];
            if (f.op === 'eq') return val === f.val;
            if (f.op === 'in') return Array.isArray(f.val) && f.val.includes(val);
            if (f.op === 'like') {
                const pat = String(f.val).replace(/%/g, '');
                return String(val || '').includes(pat);
            }
            if (f.op === 'ilike') {
                const pat = String(f.val).replace(/%/g, '').toLowerCase();
                return String(val || '').toLowerCase().includes(pat);
            }
            if (f.op === 'or') {
                return f.clauses.some(cl => row[cl.col] === cl.val);
            }
            return true;
        });
    }

    function createQueryBuilder(tableName) {
        if (!tables[tableName]) tables[tableName] = new Map();
        const table = tables[tableName];
        const state = {
            op: 'select',
            selectExpr: '*',
            filters: [],
            payload: null,
            orderBy: null,
            limitNum: null,
            singleMode: null,
            returnSelect: false
        };

        const builder = {
            select(expr = '*') {
                state.selectExpr = expr;
                if (state.op !== 'select') state.returnSelect = true;
                return builder;
            },
            insert(rows) {
                state.op = 'insert';
                state.payload = Array.isArray(rows) ? rows : [rows];
                return builder;
            },
            upsert(rows) {
                state.op = 'upsert';
                state.payload = Array.isArray(rows) ? rows : [rows];
                return builder;
            },
            update(obj) {
                state.op = 'update';
                state.payload = obj;
                return builder;
            },
            delete() {
                state.op = 'delete';
                return builder;
            },
            eq(col, val) { state.filters.push({ op: 'eq', col, val }); return builder; },
            in(col, val) { state.filters.push({ op: 'in', col, val }); return builder; },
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
            order(col, opts) { state.orderBy = { col, ascending: opts?.ascending !== false }; return builder; },
            limit(n) { state.limitNum = n; return builder; },
            single() { state.singleMode = 'single'; return builder; },
            maybeSingle() { state.singleMode = 'maybeSingle'; return builder; },
            then(resolve, reject) {
                execute().then(resolve, reject);
            }
        };

        async function execute() {
            await new Promise(r => setTimeout(r, 1));
            if (state.op === 'select') {
                let rows = Array.from(table.values()).filter(r => matchesFilters(r, state.filters)).map(r => {
                    const copy = { ...r };
                    if (tableName === 'cart_items' && String(state.selectExpr).includes('products')) {
                        copy.products = tables.products.get(copy.product_id) ? { ...tables.products.get(copy.product_id) } : null;
                    }
                    if (tableName === 'order_items' && String(state.selectExpr).includes('products')) {
                        copy.products = tables.products.get(copy.product_id) ? { ...tables.products.get(copy.product_id) } : null;
                    }
                    return copy;
                });
                if (state.orderBy) {
                    const { col, ascending } = state.orderBy;
                    rows.sort((a, b) => (a[col] === b[col] ? 0 : (a[col] > b[col] ? 1 : -1) * (ascending ? 1 : -1)));
                }
                if (typeof state.limitNum === 'number') rows = rows.slice(0, state.limitNum);
                if (state.singleMode === 'maybeSingle') return { data: rows[0] || null, error: null };
                if (state.singleMode === 'single') return rows[0] ? { data: rows[0], error: null } : { data: null, error: { message: 'Not found' } };
                return { data: rows, error: null };
            }
            if (state.op === 'insert') {
                const inserted = [];
                for (const row of state.payload) {
                    const id = row.id || `row_${Math.random().toString(36).slice(2, 10)}`;
                    if (table.has(id)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
                    const copy = { created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...row, id };
                    table.set(id, copy);
                    inserted.push({ ...copy });
                }
                if (state.singleMode) return { data: inserted[0] || null, error: null };
                return { data: state.returnSelect ? inserted : inserted, error: null };
            }
            if (state.op === 'upsert') {
                const upserted = [];
                for (const row of state.payload) {
                    const id = row.id || `row_${Math.random().toString(36).slice(2, 10)}`;
                    const next = { ...(table.get(id) || {}), ...row, id };
                    table.set(id, next);
                    upserted.push({ ...next });
                }
                if (state.singleMode) return { data: upserted[0] || null, error: null };
                return { data: upserted, error: null };
            }
            if (state.op === 'update') {
                const updated = [];
                for (const [id, existingRow] of table.entries()) {
                    if (matchesFilters(existingRow, state.filters)) {
                        const nextRow = { ...existingRow, ...state.payload };
                        table.set(id, nextRow);
                        updated.push({ ...nextRow });
                    }
                }
                if (state.singleMode === 'maybeSingle') return { data: updated[0] || null, error: null };
                if (state.singleMode === 'single') return updated[0] ? { data: updated[0], error: null } : { data: null, error: { message: 'No rows' } };
                return { data: updated, error: null };
            }
            if (state.op === 'delete') {
                const deleted = [];
                for (const [id, existingRow] of table.entries()) {
                    if (matchesFilters(existingRow, state.filters)) {
                        table.delete(id);
                        deleted.push({ ...existingRow });
                    }
                }
                return { data: deleted, error: null };
            }
            return { data: [], error: null };
        }
        return builder;
    }

    const client = {
        from: (t) => createQueryBuilder(t),
        channel: () => ({
            send: async (msg) => { realtimeEvents.push(msg); },
            httpSend: async (event, payload) => { realtimeEvents.push({ event, payload }); },
            subscribe: () => {}
        })
    };

    return { client, tables, realtimeEvents };
}

async function runTests() {
    console.log('==================================================================');
    console.log('FOOD CART MULTI-ITEM & ADMIN/KITCHEN/WEB STOCK SYNC TEST SUITE');
    console.log('==================================================================\n');

    process.env.NODE_ENV = 'test';
    delete process.env.VERCEL;
    process.env.ADMIN_SESSION_SECRET = 'test_food_cart_sync_admin_secret_32chars';
    process.env.CUSTOMER_SESSION_SECRET = 'test_food_cart_sync_cust_secret_32chars';
    process.env.PARTNER_SESSION_SECRET = 'test_food_cart_sync_partner_secret_32';
    process.env.JWT_SECRET = 'test_food_cart_sync_jwt_secret_32chars';

    const { client: mockSupabase, tables, realtimeEvents } = createFullSimulator();

    const supabaseModPath = require.resolve('../supabase');
    const origSupabaseMod = require(supabaseModPath);
    require.cache[supabaseModPath] = {
        id: supabaseModPath,
        filename: supabaseModPath,
        loaded: true,
        exports: {
            ...origSupabaseMod,
            getSupabaseClient: () => mockSupabase,
            isServerlessRuntime: () => true
        }
    };

    const supabaseDb = require('../db/supabaseDb');
    const tmpInvFile = path.join(os.tmpdir(), `lpuquick_food_cart_sync_inv_${Date.now()}.json`);
    const tmpFoodMetaFile = path.join(os.tmpdir(), `lpuquick_food_cart_sync_meta_${Date.now()}.json`);
    supabaseDb.inventory._localFilePath = tmpInvFile;
    if (supabaseDb.orders) supabaseDb.orders._foodMetaPath = tmpFoodMetaFile;

    const { generateAdminToken } = require('../middleware/adminAuth');
    const cache = require('../cache');
    const app = require('../app');

    const ownerToken = generateAdminToken('nivas_naidu_ad', 'owner');
    const cookToken = generateAdminToken('cook_gh_main', 'admin');

    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    let cookieJar = '';
    async function api(urlPath, opts = {}) {
        const headers = {
            'Content-Type': 'application/json',
            ...(cookieJar && !opts.omitCookies ? { Cookie: cookieJar } : {}),
            ...(opts.headers || {})
        };
        const res = await fetch(`${baseUrl}${urlPath}`, { ...opts, headers });
        const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
        if (setCookies.length > 0 && !opts.omitCookies) {
            const cookiePairs = new Map();
            cookieJar.split(';').map(s => s.trim()).filter(Boolean).forEach(kv => {
                const idx = kv.indexOf('=');
                if (idx > 0) cookiePairs.set(kv.slice(0, idx), kv.slice(idx + 1));
            });
            setCookies.forEach(raw => {
                const first = raw.split(';')[0].trim();
                const idx = first.indexOf('=');
                if (idx > 0) cookiePairs.set(first.slice(0, idx), first.slice(idx + 1));
            });
            cookieJar = Array.from(cookiePairs.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
        }
        const data = await res.json().catch(() => ({}));
        return { status: res.status, headers: res.headers, data };
    }

    try {
        // 1. Repro Bug #1 in GH-12: adding 1st food item (Coffee) + 2nd food item (Double Masala Maggie) + 3rd food item (Soup) + snack
        console.log('1. Testing multi-item LPU Quick Food cart addition in GH-12 (no false BH-13 vs GH-1 conflict)...');
        const guestId = 'guest_gh12_food_test';
        const r1 = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-12' },
            body: JSON.stringify({ userId: guestId, productId: 'prod_coffee', quantity: 3, hostel_id: 'GH-12' })
        });
        assert.strictEqual(r1.status, 200, `Adding 1st food item should succeed, got ${r1.status}: ${JSON.stringify(r1.data)}`);

        const r2 = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-12' },
            body: JSON.stringify({ userId: guestId, productId: 'prod_maggie', quantity: 1, hostel_id: 'GH-12' })
        });
        assert.strictEqual(r2.status, 200, `Adding 2nd LPU Quick Food item must NOT trigger MIXED_HOSTELS, got ${r2.status}: ${JSON.stringify(r2.data)}`);
        assert.strictEqual(r2.data.items.length, 2, 'Cart must hold both Coffee and Double Masala Maggie');

        const r3 = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-12' },
            body: JSON.stringify({ userId: guestId, productId: 'prod_soup', quantity: 1, hostel_id: 'GH-12' })
        });
        assert.strictEqual(r3.status, 200, `Adding 3rd LPU Quick Food item should succeed, got ${r3.status}: ${JSON.stringify(r3.data)}`);

        // Even when hostel_id is omitted completely, cart.getCart must resolve GH-1 (not hardcoded BH-13)
        const r4 = await api('/api/cart/add', {
            method: 'POST',
            body: JSON.stringify({ userId: guestId, productId: 'prod_lays', quantity: 1 })
        });
        assert.strictEqual(r4.status, 200, `Baseline item compatible with GH-1/GH-12 must add cleanly without false BH-13 conflict: ${JSON.stringify(r4.data)}`);

        // True cross-hostel conflict MUST still be rejected
        const rConflict = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-12' },
            body: JSON.stringify({ userId: guestId, productId: 'prod_bh1_only', quantity: 1, hostel_id: 'GH-12' })
        });
        assert.strictEqual(rConflict.status, 400, 'Adding BH-1 isolated item alongside GH-12 cart must fail with 400');
        assert.strictEqual(rConflict.data.code, 'MIXED_HOSTELS', 'True isolated hostel mismatch must still return MIXED_HOSTELS');
        console.log('   [PASS] Scenario 1: Multi-item LPU Quick Food cart adds cleanly; isolated BH-1 item still blocked.');

        // 2. Checkout in GH-12 with multiple LPU Quick Food items + stale BH-13 campus item & sibling broadcast
        console.log('2. Testing GH-12 checkout with food items + shared-group sibling INVENTORY_UPDATE broadcasts...');
        realtimeEvents.length = 0;
        const checkoutRes = await api('/api/checkout', {
            method: 'POST',
            body: JSON.stringify({
                userId: guestId,
                hostel_id: 'GH-12',
                customerName: 'Ananya',
                customerPhone: '9876543210',
                paymentMethod: 'COD',
                deliveryAddress: 'GH-12 Room 214',
                items: [
                    { product_id: 'prod_coffee', quantity: 1, hostel_id: 'GH-1' },
                    { product_id: 'prod_maggie', quantity: 2, hostel_id: 'GH-12' },
                    { product_id: 'prod_lays', quantity: 1, hostel_id: 'BH-13' }
                ]
            })
        });
        assert.strictEqual(checkoutRes.status, 200, `Checkout in GH-12 must succeed even if snack had stale BH-13 tag: ${JSON.stringify(checkoutRes.data)}`);
        const invBroadcasts = realtimeEvents.filter(e => e.event === 'INVENTORY_UPDATE');
        const maggieGh12Ev = invBroadcasts.find(e => e.payload?.productId === 'prod_maggie' && e.payload?.hostel_id === 'GH-12');
        const maggieGh1Ev = invBroadcasts.find(e => e.payload?.productId === 'prod_maggie' && e.payload?.hostel_id === 'GH-1');
        assert.ok(maggieGh12Ev && maggieGh12Ev.payload.stock_left === 9, 'Checkout must broadcast updated stock_left=9 to GH-12');
        assert.ok(maggieGh1Ev && maggieGh1Ev.payload.stock_left === 9, 'Checkout must also broadcast shared-group sibling update to GH-1');
        assert.ok(Array.isArray(maggieGh1Ev.payload.shared_hostels) && maggieGh1Ev.payload.shared_hostels.includes('GH-12'), 'INVENTORY_UPDATE must include shared_hostels list');
        console.log('   [PASS] Scenario 2: Checkout succeeded and broadcast Group A sibling inventory updates.');

        // 3. Cross-Lambda Home & Products Cache Sync after Cook/Food-Dept stock update
        console.log('3. Testing Cook/Food-Dept stock sync -> Admin Products -> Cross-Lambda Home/Web...');
        // Warm customer home & products cache on "Lambda A"
        const homeWarm = await api('/api/home?hostel_id=GH-12');
        assert.strictEqual(homeWarm.status, 200);
        const warmMaggie = homeWarm.data.all_products.find(p => p.id === 'prod_maggie');
        assert.strictEqual(warmMaggie.stock_left, 9);

        // Cook updates Maggie stock from 9 -> 2 via Kitchen endpoint
        realtimeEvents.length = 0;
        const foodGetRes = await api('/api/food/products?hostel_id=GH-12&force=true', {
            headers: { Authorization: `Bearer ${cookToken}` }
        });
        assert.strictEqual(foodGetRes.status, 200);
        assert.ok(String(foodGetRes.headers.get('cache-control') || '').includes('no-store'), '/api/food/products must send no-store header');

        const cookStockRes = await api('/api/food/products/prod_maggie/stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${cookToken}` },
            body: JSON.stringify({ hostel_id: 'GH-12', stock_left: 2, in_stock: true })
        });
        assert.strictEqual(cookStockRes.status, 200, `Cook stock update must succeed: ${JSON.stringify(cookStockRes.data)}`);
        assert.strictEqual(cookStockRes.data.stock_left, 2);

        const foodEvGh1 = realtimeEvents.find(e => e.event === 'INVENTORY_UPDATE' && e.payload?.productId === 'prod_maggie' && e.payload?.hostel_id === 'GH-1');
        assert.ok(foodEvGh1 && foodEvGh1.payload.stock_left === 2, 'Food Dept / Kitchen stock update must broadcast stock_left=2 to Group A siblings');

        // Re-populate stale in-memory home/products cache under old version to simulate another serverless Lambda catching version change
        supabaseDb.products._localCatalogVersion = 'ver_stale_other_lambda';
        cache.set('home:v_ver_stale_other_lambda:base:GH-12:default', {
            greeting: 'Hi',
            all_products: [{ id: 'prod_maggie', name: 'Double Masala Maggie', stock_left: 99, in_stock: true }],
            default_buy_again: [],
            promos: [],
            free_delivery_banner: {}
        }, 60000);
        supabaseDb.products._lastCatalogVersionCheck = 0;

        // Customer calls /api/home (even WITHOUT admin token!) with force=true -> must detect catalog_version bump and return fresh DB stock=2!
        const homeFresh = await api('/api/home?hostel_id=GH-12&force=true&_t=' + Date.now());
        assert.strictEqual(homeFresh.status, 200);
        const freshMaggie = homeFresh.data.all_products.find(p => p.id === 'prod_maggie');
        assert.strictEqual(freshMaggie.stock_left, 2, 'Customer /api/home must reflect Kitchen/Food-Dept stock_left=2 immediately across Lambdas');

        const prodsFresh = await api('/api/products?hostel_id=GH-12&force=true&_t=' + Date.now());
        assert.strictEqual(prodsFresh.status, 200);
        const freshProdsMaggie = prodsFresh.data.products.find(p => p.id === 'prod_maggie');
        assert.strictEqual(freshProdsMaggie.stock_left, 2, 'Customer /api/products must allow force=true and return stock_left=2');

        // 4. Verify BH-13 adjust-stock NEVER broadcasts hostel_id: 'ALL' (which previously corrupted GH-12 customer carts/views)
        console.log('4. Verifying BH-13 stock adjustment does not leak ALL broadcast to GH-12...');
        realtimeEvents.length = 0;
        const bh13Adjust = await api('/api/products/admin/adjust-stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ productId: 'prod_lays', stock: 3, hostel_id: 'BH-13' })
        });
        assert.strictEqual(bh13Adjust.status, 200);
        const leakedAll = realtimeEvents.filter(e => e.event === 'INVENTORY_UPDATE' && e.payload?.hostel_id === 'ALL');
        assert.strictEqual(leakedAll.length, 0, 'BH-13 stock change must NOT broadcast global ALL event to GH-1/GH-12 customers');
        console.log('   [PASS] Scenario 3 & 4: Kitchen/Food-Dept syncs to web across Lambdas and BH-13 stays hostel-isolated.');

        // 5. Structural & Mirror Parity Checks on UI
        console.log('5. Verifying Frontend Admin/Kitchen/Customer UI hooks and SHA-256 mirror parity...');
        const adminJs = fs.readFileSync(path.join(__dirname, '..', '..', 'admin', 'js', 'admin.js'), 'utf8');
        const foodHtml = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'food.html'), 'utf8');
        const clientAppJs = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'js', 'app.js'), 'utf8');
        const clientApiJs = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'js', 'api.js'), 'utf8');

        assert.ok(adminJs.includes("getActiveAdminHostelFilter('foodProducts')"), 'Food Dept fetchFoodDeptProducts must use foodProducts hostel filter, not customer lock');
        assert.ok(adminJs.includes('promptFoodItemStock('), 'Food Dept table must use promptFoodItemStock instead of promptCustomStock');
        assert.ok(adminJs.includes("activeView === 'food-dept' && typeof filterFoodDeptProducts === 'function'"), 'Realtime INVENTORY_UPDATE must refresh Food Dept table');
        assert.ok(foodHtml.includes('loadKitchenMenu') && foodHtml.includes('updateKitchenProductStock') && foodHtml.includes("ev === 'INVENTORY_UPDATE'"), 'Kitchen Terminal (/food) must render Menu & Live Stock and sync realtime');
        assert.ok(clientAppJs.includes('data.shared_hostels') && clientAppJs.includes('visibilitychange'), 'Customer app.js must respect shared_hostels and revalidate on tab resume');
        assert.ok(clientApiJs.includes('lpuquick_home_snap_v1:'), 'Customer api.js patchCachedProduct must update persisted home snapshot');

        const pairs = [
            ['admin/index.html', 'client/admin/index.html'],
            ['admin/index.html', 'public/admin/index.html'],
            ['admin/js/admin.js', 'client/admin/js/admin.js'],
            ['admin/js/admin.js', 'public/admin/js/admin.js'],
            ['client/food.html', 'public/food.html'],
            ['client/js/api.js', 'public/js/api.js'],
            ['client/js/app.js', 'public/js/app.js'],
            ['client/index.html', 'public/index.html'],
            ['client/sw.js', 'public/sw.js']
        ];
        const crypto = require('crypto');
        const root = path.join(__dirname, '..', '..');
        for (const [a, b] of pairs) {
            const ha = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, a))).digest('hex');
            const hb = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, b))).digest('hex');
            assert.strictEqual(ha, hb, `Mirror parity mismatch: ${a} vs ${b}`);
        }
        console.log('   [PASS] Scenario 5: UI wiring & all 9 portal file pairs SHA-256 identical.');

        // 6. Live Production Parity Check: empty hostel_groups_registry (GH-1 and GH-12 independent) + Maggie-first then Coffee in GH-12
        console.log('6. Testing independent GH-12 cart flow (hostel_groups_registry=[] and Maggie added before Coffee)...');
        tables.app_availability.set('hostel_groups_registry', {
            id: 'hostel_groups_registry',
            message: '[]',
            updated_at: new Date().toISOString()
        });
        const hgSvc = require('../services/hostelGroupService');
        await hgSvc.init(true);
        assert.strictEqual(hgSvc.getSharedPoolId('GH-12'), 'GH-12', 'When Supabase hostel_groups_registry is empty, GH-12 must be independent');

        const guestInd = 'guest_gh12_independent';
        cookieJar = '';
        const ind1 = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-12' },
            body: JSON.stringify({ userId: guestInd, productId: 'prod_maggie', quantity: 2, hostel_id: 'GH-12' })
        });
        assert.strictEqual(ind1.status, 200, `Adding Maggie first in independent GH-12 must succeed: ${JSON.stringify(ind1.data)}`);

        const ind2 = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-12' },
            body: JSON.stringify({ userId: guestInd, productId: 'prod_coffee', quantity: 1, hostel_id: 'GH-12' })
        });
        assert.strictEqual(ind2.status, 200, `Adding Coffee second after Maggie in independent GH-12 must NOT false-trigger GH-1 vs GH-12 conflict: ${JSON.stringify(ind2.data)}`);

        const ind3 = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-12' },
            body: JSON.stringify({ userId: guestInd, productId: 'prod_bh1_only', quantity: 1, hostel_id: 'GH-12' })
        });
        assert.strictEqual(ind3.status, 400, 'Adding BH-1 isolated item must still fail with 400');
        assert.strictEqual(ind3.data.code, 'MIXED_HOSTELS');
        console.log('   [PASS] Scenario 6: Independent GH-12 multi-food cart works in any order while preserving BH-1 isolation.\n');

        // ------------------------------------------------------------------
        // SCENARIO 7: Orphaned/deleted product row in cart_items must NOT poison food cart with BH-13 error
        // ------------------------------------------------------------------
        console.log('7. Testing orphaned/deleted cart_items cleanup when adding LPU Quick Food...');
        const guestOrphan = 'guest_orphan_probe';
        cookieJar = '';
        tables.cart_items.set('orphan_row_1', {
            id: 'orphan_row_1',
            user_id: guestOrphan,
            product_id: 'prod_permanently_deleted_legacy',
            quantity: 1
        });
        const rOrph1 = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-1' },
            body: JSON.stringify({ userId: guestOrphan, productId: 'prod_coffee', quantity: 1, hostel_id: 'GH-1' })
        });
        assert.strictEqual(rOrph1.status, 200, `Adding Coffee with orphaned row must succeed, got ${rOrph1.status}: ${JSON.stringify(rOrph1.data)}`);
        await new Promise(r => setTimeout(r, 20));
        assert.strictEqual(tables.cart_items.has('orphan_row_1'), false, 'Orphaned cart_items row must be pruned from DB');
        const rOrph2 = await api('/api/cart/set-quantity', {
            method: 'POST',
            headers: { 'x-hostel-id': 'GH-1' },
            body: JSON.stringify({ userId: guestOrphan, productId: 'prod_maggie', quantity: 1, hostel_id: 'GH-1' })
        });
        assert.strictEqual(rOrph2.status, 200, 'Adding Double Masala Maggie after orphan cleanup must return 200');
        assert.ok(ind3.data.cart_hostel && ind3.data.product_hostel, 'MIXED_HOSTELS error must include cart_hostel and product_hostel metadata');
        console.log('   [PASS] Scenario 7: Orphaned cart rows auto-pruned cleanly with zero BH-13 conflict.\n');

        // ------------------------------------------------------------------
        // SCENARIO 8: Signed-in guest merge drops stale incompatible target items & client recovery hooks match
        // ------------------------------------------------------------------
        console.log('8. Testing mergeGuestCart conflict guard & client Clear & Retry + SW cache parity...');
        const staleCustomer = 'cust_stale_merge';
        const staleGuest = 'guest_fresh_food';
        tables.cart_items.set('stale_bh1_row', {
            id: 'stale_bh1_row',
            user_id: staleCustomer,
            product_id: 'prod_bh1_only',
            quantity: 1
        });
        tables.cart_items.set('guest_coffee_row', {
            id: 'guest_coffee_row',
            user_id: staleGuest,
            product_id: 'prod_coffee',
            quantity: 2
        });
        const merged = await supabaseDb.cart.mergeGuestCart(staleGuest, staleCustomer, 'GH-1');
        assert.ok(Array.isArray(merged.items) && merged.items.length === 1, 'Merged cart should contain only fresh GH-1 Coffee');
        assert.strictEqual(merged.items[0].product_id, 'prod_coffee');
        const afterMerge = await supabaseDb.cart.addItem(staleCustomer, 'prod_maggie', 1, 'GH-1');
        assert.strictEqual(afterMerge.items.length, 2, 'Adding 2nd LPU Quick Food item after login cart merge must keep both items');

        const apiJsSrc = fs.readFileSync(path.join(root, 'client/js/api.js'), 'utf8');
        const appJsSrc = fs.readFileSync(path.join(root, 'client/js/app.js'), 'utf8');
        const swJsSrc = fs.readFileSync(path.join(root, 'client/sw.js'), 'utf8');
        const idxHtmlSrc = fs.readFileSync(path.join(root, 'client/index.html'), 'utf8');
        assert.ok(apiJsSrc.includes('showMixedHostelClearPrompt') && apiJsSrc.includes('clearCartCache()'), 'api.js must wire mixed hostel reset & clearCartCache');
        assert.ok(appJsSrc.includes('window.showMixedHostelClearPrompt'), 'app.js must implement interactive Clear & Add prompt');
        assert.ok(swJsSrc.includes('lpuquick-pwa-v41-cart-sync') && swJsSrc.includes('fetchWithTimeout(event.request, 2200)'), 'sw.js must use v41 Network-First shell fetch');
        assert.ok(idxHtmlSrc.includes('api.js?v=20261209_cart_sync2') && idxHtmlSrc.includes('app.js?v=20261209_cart_sync2'), 'index.html must bump cart_sync2 cache busters');
        for (const rel of ['client/js/api.js', 'client/js/app.js', 'client/sw.js', 'client/index.html']) {
            const pubRel = rel.replace(/^client\//, 'public/');
            const hA = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex');
            const hB = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, pubRel))).digest('hex');
            assert.strictEqual(hA, hB, `Mirror parity mismatch: ${rel} vs ${pubRel}`);
        }
        console.log('   [PASS] Scenario 8: Guest merge isolation, Clear & Add UX, SW Network-First & mirror parity verified.\n');

        console.log('🎉 ALL FOOD CART & STOCK SYNC REGRESSION TESTS PASSED!');
    } finally {
        server.close();
        try { if (fs.existsSync(tmpInvFile)) fs.unlinkSync(tmpInvFile); } catch (e) { }
        try { if (fs.existsSync(tmpFoodMetaFile)) fs.unlinkSync(tmpFoodMetaFile); } catch (e) { }
    }
}

runTests().catch(err => {
    console.error('❌ TEST FAILED:', err);
    process.exit(1);
});
