const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * In-Memory Asynchronous PostgreSQL / Supabase PostgREST Simulator
 * Supports real async interleaving (`setTimeout` yields) and strict atomic
 * Compare-And-Swap (`version` on `products`, `updated_at` on `app_availability`)
 * so concurrent race tests exercise actual multi-admin CAS retry & 409 conflict paths.
 */
function createAsyncCasSupabaseSimulator() {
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
            ['mgr_gh1', {
                id: 'mgr_gh1',
                name: 'GH-1 Store Admin',
                email: 'gh1@lpuquick.in',
                phone: '9999900001',
                role: 'admin',
                account_status: 'ACTIVE',
                dob: JSON.stringify({ roles: ['store_manager', 'inventory_manager'], assigned_hostel_id: 'GH-1', assigned_hostels: ['GH-1'] })
            }],
            ['mgr_bh5', {
                id: 'mgr_bh5',
                name: 'BH-5 Store Admin',
                email: 'bh5@lpuquick.in',
                phone: '9999900002',
                role: 'admin',
                account_status: 'ACTIVE',
                dob: JSON.stringify({ roles: ['store_manager', 'inventory_manager'], assigned_hostel_id: 'BH-5', assigned_hostels: ['BH-5'] })
            }]
        ]),
        hostels: new Map([
            ['BH-13', { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE' }],
            ['BH-5', { id: 'BH-5', name: 'Boys Hostel 5', status: 'ACTIVE' }],
            ['GH-1', { id: 'GH-1', name: 'Girls Hostel 1', status: 'ACTIVE' }]
        ]),
        products: new Map([
            ['prod_base_chips', {
                id: 'prod_base_chips',
                hostel_id: 'BH-13',
                name: 'Classic Masala Chips',
                category: 'Snacks & Beverages',
                subcategory: 'Chips & Crisps',
                price: 20,
                mrp: 20,
                cost_price: 14,
                unit: 'pack',
                size: 'Crispy 50g pack',
                image_url: 'https://example.com/chips.jpg',
                image_alt: 'Classic Masala Chips',
                tags: 'stock:10, hostel:BH-13',
                in_stock: true,
                bestseller: true,
                is_new: false,
                created_at: '2026-10-01T10:00:00.000Z',
                updated_at: '2026-10-01T10:00:00.000Z',
                version: 1
            }],
            ['prod_base_cola', {
                id: 'prod_base_cola',
                hostel_id: 'BH-13',
                name: 'Chilled Lemon Fizz',
                category: 'Snacks & Beverages',
                subcategory: 'Beverages',
                price: 40,
                mrp: 45,
                cost_price: 28,
                unit: 'bottle',
                size: '250ml chilled',
                image_url: 'https://example.com/fizz.jpg',
                image_alt: 'Chilled Lemon Fizz',
                tags: 'stock:15, hostel:BH-13',
                in_stock: true,
                bestseller: false,
                is_new: true,
                created_at: '2026-10-01T10:05:00.000Z',
                updated_at: '2026-10-01T10:05:00.000Z',
                version: 1
            }],
            ['prod_gh1_coffee', {
                id: 'prod_gh1_coffee',
                hostel_id: 'GH-1',
                name: 'GH-1 Hot Filter Coffee',
                category: "Quick's Instant Food",
                subcategory: 'Cooked Meals',
                price: 30,
                mrp: 35,
                cost_price: 12,
                unit: 'cup',
                size: '200ml fresh brew',
                image_url: 'https://example.com/coffee.jpg',
                image_alt: 'GH-1 Hot Filter Coffee',
                tags: 'stock:8, hostel:GH-1',
                in_stock: true,
                bestseller: false,
                is_new: true,
                created_at: '2026-11-01T10:00:00.000Z',
                updated_at: '2026-11-01T10:00:00.000Z',
                version: 1
            }],
            ['prod_bh5_maggi', {
                id: 'prod_bh5_maggi',
                hostel_id: 'BH-5',
                name: 'BH-5 Special Masala Bowl',
                category: "Quick's Instant Food",
                subcategory: 'Cooked Meals',
                price: 55,
                mrp: 60,
                cost_price: 25,
                unit: 'bowl',
                size: 'Hot bowl with veggies',
                image_url: 'https://example.com/maggi.jpg',
                image_alt: 'BH-5 Special Masala Bowl',
                tags: 'stock:6, hostel:BH-5',
                in_stock: true,
                bestseller: false,
                is_new: false,
                created_at: '2026-11-01T10:00:00.000Z',
                updated_at: '2026-11-01T10:00:00.000Z',
                version: 1
            }],
            ['prod_gh1_soup_tag', {
                id: 'prod_gh1_soup_tag',
                hostel_id: 'BH-13',
                name: 'Knor Sweet Corn Soup',
                category: "Quick's Instant Food",
                subcategory: 'Soups & Bowls',
                price: 23,
                mrp: 35,
                cost_price: 15,
                unit: 'piece',
                size: '',
                image_url: 'https://example.com/soup.jpg',
                image_alt: 'Knor Sweet Corn Soup',
                tags: 'stock:6, hostel:GH-1',
                in_stock: true,
                bestseller: false,
                is_new: false,
                created_at: '2026-12-05T17:38:07.674Z',
                updated_at: '2026-12-05T17:38:07.674Z',
                version: 1
            }]
        ]),
        app_availability: new Map([
            ['catalog_version', {
                id: 'catalog_version',
                is_locked: false,
                lock_type: 'NONE',
                message: '1700000000000_init',
                updated_at: '2026-10-01T10:00:00.000Z'
            }],
            ['inventory_BH_13', {
                id: 'inventory_BH_13',
                is_locked: false,
                lock_type: 'NONE',
                message: JSON.stringify({
                    prod_base_chips: { stock_left: 10, in_stock: true, deleted: false, updated_at: '2026-10-01T10:00:00.000Z' },
                    prod_base_cola: { stock_left: 15, in_stock: true, deleted: false, updated_at: '2026-10-01T10:00:00.000Z' }
                }),
                updated_at: '2026-10-01T10:00:00.000Z'
            }],
            ['inventory_GH_1', {
                id: 'inventory_GH_1',
                is_locked: false,
                lock_type: 'NONE',
                message: JSON.stringify({
                    prod_base_chips: { stock_left: 5, in_stock: true, deleted: false, updated_at: '2026-10-01T10:00:00.000Z' },
                    prod_gh1_coffee: { stock_left: 8, in_stock: true, deleted: false, updated_at: '2026-10-01T10:00:00.000Z' }
                }),
                updated_at: '2026-10-01T10:00:00.000Z'
            }],
            ['inventory_BH_5', {
                id: 'inventory_BH_5',
                is_locked: false,
                lock_type: 'NONE',
                message: JSON.stringify({
                    prod_base_chips: { stock_left: 12, in_stock: true, deleted: false, updated_at: '2026-10-01T10:00:00.000Z' },
                    prod_bh5_maggi: { stock_left: 6, in_stock: true, deleted: false, updated_at: '2026-10-01T10:00:00.000Z' }
                }),
                updated_at: '2026-10-01T10:00:00.000Z'
            }]
        ]),
        cart_items: new Map(),
        orders: new Map(),
        order_items: new Map(),
        audit_logs: new Map(),
        blacklisted_users: new Map()
    };

    const failControl = { failNextProductUpdate: false, failNextInventoryUpdate: false };
    const asyncYield = () => new Promise(resolve => setTimeout(resolve, 6));

    function matchesFilters(row, filters) {
        return filters.every(f => {
            const val = row[f.col];
            if (f.op === 'eq') return val === f.val;
            if (f.op === 'in') return Array.isArray(f.val) && f.val.includes(val);
            if (f.op === 'like') {
                const prefix = String(f.val).replace(/%/g, '');
                return String(val || '').startsWith(prefix);
            }
            if (f.op === 'ilike') {
                const needle = String(f.val).replace(/%/g, '').toLowerCase();
                return String(val || '').toLowerCase().includes(needle);
            }
            return true;
        });
    }

    function createQueryBuilder(tableName) {
        const table = tables[tableName] || new Map();
        const state = {
            op: 'select',
            filters: [],
            payload: null,
            orderBy: null,
            limitNum: null,
            singleMode: null, // 'single' | 'maybeSingle'
            returnSelect: false
        };

        const builder = {
            select(cols, opts) {
                if (state.op === 'select') {
                    state.selectCols = cols;
                } else {
                    state.returnSelect = true;
                }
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
            update(fields) {
                state.op = 'update';
                state.payload = { ...fields };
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
            or() { return builder; },
            order(col, opts) { state.orderBy = { col, ascending: opts?.ascending !== false }; return builder; },
            limit(n) { state.limitNum = n; return builder; },
            single() { state.singleMode = 'single'; return builder; },
            maybeSingle() { state.singleMode = 'maybeSingle'; return builder; },
            then(resolve, reject) {
                execute().then(resolve, reject);
            }
        };

        async function execute() {
            await asyncYield();

            if (state.op === 'select') {
                let rows = Array.from(table.values()).filter(r => matchesFilters(r, state.filters)).map(r => ({ ...r }));
                if (state.orderBy) {
                    const { col, ascending } = state.orderBy;
                    rows.sort((a, b) => {
                        if (a[col] === b[col]) return 0;
                        return (a[col] > b[col] ? 1 : -1) * (ascending ? 1 : -1);
                    });
                }
                if (typeof state.limitNum === 'number') {
                    rows = rows.slice(0, state.limitNum);
                }
                if (state.singleMode === 'maybeSingle') {
                    return { data: rows[0] ? { ...rows[0] } : null, error: null };
                }
                if (state.singleMode === 'single') {
                    return rows[0]
                        ? { data: { ...rows[0] }, error: null }
                        : { data: null, error: { message: 'Row not found' } };
                }
                return { data: rows, error: null };
            }

            if (state.op === 'insert') {
                const inserted = [];
                for (const row of state.payload) {
                    if (table.has(row.id)) {
                        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
                    }
                    const copy = { created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...row };
                    table.set(copy.id, copy);
                    inserted.push({ ...copy });
                }
                if (state.singleMode) return { data: inserted[0] || null, error: null };
                return { data: state.returnSelect ? inserted : null, error: null };
            }

            if (state.op === 'upsert') {
                const upserted = [];
                for (const row of state.payload) {
                    const prev = table.get(row.id) || {};
                    const next = { ...prev, ...row };
                    table.set(next.id, next);
                    upserted.push({ ...next });
                }
                if (state.singleMode) return { data: upserted[0] || null, error: null };
                return { data: state.returnSelect ? upserted : null, error: null };
            }

            if (state.op === 'update') {
                if (tableName === 'products' && failControl.failNextProductUpdate) {
                    failControl.failNextProductUpdate = false;
                    return { data: null, error: { message: 'Simulated database write error' } };
                }
                if (tableName === 'app_availability' && failControl.failNextInventoryUpdate) {
                    failControl.failNextInventoryUpdate = false;
                    return { data: null, error: { message: 'Simulated inventory write error' } };
                }

                // Atomic in-turn scan + update (no yields inside this critical section!)
                const updated = [];
                for (const [id, existingRow] of table.entries()) {
                    if (matchesFilters(existingRow, state.filters)) {
                        const nextRow = { ...existingRow, ...state.payload };
                        table.set(id, nextRow);
                        updated.push({ ...nextRow });
                    }
                }
                if (state.singleMode === 'maybeSingle') {
                    return { data: updated[0] ? { ...updated[0] } : null, error: null };
                }
                if (state.singleMode === 'single') {
                    return updated[0]
                        ? { data: { ...updated[0] }, error: null }
                        : { data: null, error: { message: 'No rows updated' } };
                }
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
        from: (tableName) => createQueryBuilder(tableName),
        channel: () => ({
            send: async () => {},
            httpSend: async () => {},
            subscribe: () => {}
        }),
        storage: {
            createBucket: async () => ({ error: null }),
            from: () => ({
                upload: async () => ({ error: null }),
                getPublicUrl: (fn) => ({ data: { publicUrl: `https://cdn.example.com/products/${fn}` } })
            })
        }
    };

    return { client, tables, failControl };
}

async function runTests() {
    console.log('====================================================');
    console.log('LPUQUICK PRODUCT MANAGEMENT & SYNC TEST SUITE (9 SCENARIOS)');
    console.log('====================================================\n');

    process.env.NODE_ENV = 'test';
    delete process.env.VERCEL;
    process.env.ADMIN_SESSION_SECRET = 'test_product_mgmt_admin_secret_32chars';
    process.env.CUSTOMER_SESSION_SECRET = 'test_product_mgmt_customer_secret_32chars';
    process.env.PARTNER_SESSION_SECRET = 'test_product_mgmt_partner_secret_32chars';
    process.env.JWT_SECRET = 'test_product_mgmt_jwt_secret_32chars';

    const { client: mockSupabase, tables, failControl } = createAsyncCasSupabaseSimulator();

    // Stub ../supabase BEFORE loading supabaseDb & app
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
    const tmpInvFile = path.join(os.tmpdir(), `lpuquick_test_inv_${Date.now()}.json`);
    supabaseDb.inventory._localFilePath = tmpInvFile;

    const { generateAdminToken } = require('../middleware/adminAuth');
    const cache = require('../cache');
    const app = require('../app');

    const ownerToken = generateAdminToken('nivas_naidu_ad', 'owner');
    const gh1Token = generateAdminToken('mgr_gh1', 'admin');
    const bh5Token = generateAdminToken('mgr_bh5', 'admin');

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
        // ============================================================
        // SCENARIO 1: Admin updates product price, name, description, image, category
        // ============================================================
        console.log('1. Testing Scenario 1: Admin updates product price & metadata persistence...');
        const beforeProd = await api('/api/products/prod_base_chips?hostel_id=BH-13&force=true', {
            headers: { Authorization: `Bearer ${ownerToken}` }
        });
        assert.strictEqual(beforeProd.status, 200);
        assert.strictEqual(beforeProd.data.version, 1);

        const updateMetaRes = await api('/api/products/admin/update/prod_base_chips', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({
                hostel_id: 'BH-13',
                name: 'Classic Masala Chips XXL',
                price: 35,
                mrp: 40,
                cost_price: 22,
                description: 'Extra crispy family 90g pack',
                category: 'Snacks & Beverages',
                image_url: 'https://example.com/chips-xxl.jpg',
                expected_version: beforeProd.data.version
            })
        });
        assert.strictEqual(updateMetaRes.status, 200, `Expected 200 updating product, got ${updateMetaRes.status}: ${JSON.stringify(updateMetaRes.data)}`);
        assert.strictEqual(updateMetaRes.data.success, true);
        assert.strictEqual(updateMetaRes.data.product.price, 35);
        assert.strictEqual(updateMetaRes.data.product.name, 'Classic Masala Chips XXL');
        assert.strictEqual(updateMetaRes.data.product.description, 'Extra crispy family 90g pack');
        assert.strictEqual(updateMetaRes.data.product.image_url, 'https://example.com/chips-xxl.jpg');
        assert.strictEqual(updateMetaRes.data.product.version, 2, 'Version must increment atomically to 2');

        const dbRow = tables.products.get('prod_base_chips');
        assert.strictEqual(dbRow.price, 35);
        assert.strictEqual(dbRow.size, 'Extra crispy family 90g pack', 'Description must persist into DB size column');
        assert.strictEqual(dbRow.version, 2);
        console.log('   [PASS] Scenario 1: Price, name, MRP, description, image & version persisted cleanly');

        // ============================================================
        // SCENARIO 2: Admin updates product stock & error rollback safety
        // ============================================================
        console.log('2. Testing Scenario 2: Admin updates product stock & rejects failed DB writes...');
        const stockSetRes = await api('/api/products/admin/adjust-stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ productId: 'prod_base_chips', stock: 27, hostel_id: 'BH-13' })
        });
        assert.strictEqual(stockSetRes.status, 200);
        assert.strictEqual(stockSetRes.data.stock_left, 27);
        assert.strictEqual(stockSetRes.data.in_stock, true);

        const stockDeltaRes = await api('/api/products/admin/adjust-stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ productId: 'prod_base_chips', delta: -5, hostel_id: 'BH-13' })
        });
        assert.strictEqual(stockDeltaRes.status, 200);
        assert.strictEqual(stockDeltaRes.data.stock_left, 22);

        // Failed DB write must NOT report success
        failControl.failNextInventoryUpdate = true;
        const failedStockRes = await api('/api/products/admin/adjust-stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ productId: 'prod_base_chips', stock: 99, hostel_id: 'BH-13' })
        });
        assert.strictEqual(failedStockRes.status, 500, 'Simulated DB failure must return 500, never fake success');
        assert.notStrictEqual(failedStockRes.data.success, true);

        const verifyAfterFail = await api('/api/products/prod_base_chips?hostel_id=BH-13&force=true');
        assert.strictEqual(verifyAfterFail.data.stock_left, 22, 'Stock must remain 22 after DB failure');
        console.log('   [PASS] Scenario 2: Stock set, delta update, and error failure handling verified');

        // ============================================================
        // SCENARIO 3: Admin changes product availability (Out of Stock / Back In Stock)
        // ============================================================
        console.log('3. Testing Scenario 3: Admin changes product availability...');
        const toggleOutRes = await api('/api/products/admin/toggle-stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ productId: 'prod_base_chips', inStock: false, hostel_id: 'BH-13' })
        });
        assert.strictEqual(toggleOutRes.status, 200);
        assert.strictEqual(toggleOutRes.data.in_stock, false);
        assert.strictEqual(toggleOutRes.data.stock_left, 0);

        const invalidInStockRes = await api('/api/products/admin/toggle-stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ productId: 'prod_base_chips', inStock: true, hostel_id: 'BH-13' })
        });
        assert.strictEqual(invalidInStockRes.status, 400, 'Marking In Stock when stock is 0 without positive stock must return 400');

        const toggleInRes = await api('/api/products/admin/toggle-stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ productId: 'prod_base_chips', inStock: true, stock: 18, hostel_id: 'BH-13' })
        });
        assert.strictEqual(toggleInRes.status, 200);
        assert.strictEqual(toggleInRes.data.in_stock, true);
        assert.strictEqual(toggleInRes.data.stock_left, 18);

        const deactRes = await api('/api/products/admin/deactivate/prod_base_cola?hostel_id=BH-13', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${ownerToken}` }
        });
        assert.strictEqual(deactRes.status, 200);
        assert.strictEqual(deactRes.data.product.in_stock, false);
        assert.strictEqual(deactRes.data.product.stock_left, 0);
        console.log('   [PASS] Scenario 3: Availability toggles & deactivate verified');

        // ============================================================
        // SCENARIO 4: Two admins update DIFFERENT products simultaneously (same hostel!)
        // ============================================================
        console.log('4. Testing Scenario 4: Two admins update different products simultaneously...');
        const [rChips, rCola] = await Promise.all([
            api('/api/products/admin/adjust-stock', {
                method: 'POST',
                headers: { Authorization: `Bearer ${ownerToken}` },
                body: JSON.stringify({ productId: 'prod_base_chips', stock: 33, hostel_id: 'BH-13' })
            }),
            api('/api/products/admin/adjust-stock', {
                method: 'POST',
                headers: { Authorization: `Bearer ${ownerToken}` },
                body: JSON.stringify({ productId: 'prod_base_cola', stock: 44, hostel_id: 'BH-13' })
            })
        ]);
        assert.strictEqual(rChips.status, 200);
        assert.strictEqual(rCola.status, 200);

        const bh13ListAfterSim = await api('/api/products?hostel_id=BH-13&force=true', {
            headers: { Authorization: `Bearer ${ownerToken}` }
        });
        const mapBH13 = new Map(bh13ListAfterSim.data.products.map(p => [p.id, p]));
        assert.strictEqual(mapBH13.get('prod_base_chips').stock_left, 33, 'Simultaneous update 1 must NOT be clobbered');
        assert.strictEqual(mapBH13.get('prod_base_cola').stock_left, 44, 'Simultaneous update 2 must NOT be clobbered');

        // Also test simultaneous atomic delta updates (+2 and +3) on same item
        const [d1, d2] = await Promise.all([
            api('/api/products/admin/adjust-stock', {
                method: 'POST',
                headers: { Authorization: `Bearer ${ownerToken}` },
                body: JSON.stringify({ productId: 'prod_base_chips', delta: 2, hostel_id: 'BH-13' })
            }),
            api('/api/products/admin/adjust-stock', {
                method: 'POST',
                headers: { Authorization: `Bearer ${ownerToken}` },
                body: JSON.stringify({ productId: 'prod_base_chips', delta: 3, hostel_id: 'BH-13' })
            })
        ]);
        assert.strictEqual(d1.status, 200);
        assert.strictEqual(d2.status, 200);
        const chipsAfterDeltaRace = await api('/api/products/prod_base_chips?hostel_id=BH-13&force=true', {
            headers: { Authorization: `Bearer ${ownerToken}` }
        });
        assert.strictEqual(chipsAfterDeltaRace.data.stock_left, 38, 'Concurrent +2 and +3 delta must yield exact 33+5=38');
        console.log('   [PASS] Scenario 4: Simultaneous updates to different products & atomic deltas preserved cleanly');

        // ============================================================
        // SCENARIO 5: Two admins attempt to update the SAME product concurrently (Optimistic Locking)
        // ============================================================
        console.log('5. Testing Scenario 5: Two admins update the SAME product concurrently (409 Conflict)...');
        const admin1View = await api('/api/products/prod_base_chips?hostel_id=BH-13&force=true', {
            headers: { Authorization: `Bearer ${ownerToken}` }
        });
        const admin2View = await api('/api/products/prod_base_chips?hostel_id=BH-13&force=true', {
            headers: { Authorization: `Bearer ${ownerToken}` }
        });

        const [raceRes1, raceRes2] = await Promise.all([
            api('/api/products/admin/update/prod_base_chips', {
                method: 'PUT',
                headers: { Authorization: `Bearer ${ownerToken}` },
                body: JSON.stringify({
                    hostel_id: 'BH-13',
                    price: 52,
                    expected_version: admin1View.data.version,
                    expected_stock_updated_at: admin1View.data.stock_updated_at
                })
            }),
            api('/api/products/admin/update/prod_base_chips', {
                method: 'PUT',
                headers: { Authorization: `Bearer ${ownerToken}` },
                body: JSON.stringify({
                    hostel_id: 'BH-13',
                    price: 68,
                    expected_version: admin2View.data.version,
                    expected_stock_updated_at: admin2View.data.stock_updated_at
                })
            })
        ]);
        const statuses = [raceRes1.status, raceRes2.status].sort();
        assert.deepStrictEqual(statuses, [200, 409], `Concurrent same-product edits must return [200, 409], got ${JSON.stringify(statuses)}`);
        const winner = raceRes1.status === 200 ? raceRes1 : raceRes2;
        const loser = raceRes1.status === 409 ? raceRes1 : raceRes2;
        assert.strictEqual(loser.data.code, 'CONFLICT');
        assert.strictEqual(loser.data.latestProduct.price, winner.data.product.price, '409 payload must include winner latestProduct');

        // Stale follow-up stock edit from older snapshot also rejected with 409
        const gh1First = await api('/api/products/prod_gh1_coffee?hostel_id=GH-1&force=true', {
            headers: { Authorization: `Bearer ${gh1Token}` }
        });
        const gh1Win = await api('/api/products/admin/update/prod_gh1_coffee', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({
                hostel_id: 'GH-1',
                stock_left: 19,
                in_stock: true,
                expected_version: gh1First.data.version,
                expected_stock_updated_at: gh1First.data.stock_updated_at
            })
        });
        assert.strictEqual(gh1Win.status, 200);
        const gh1Stale = await api('/api/products/admin/update/prod_gh1_coffee', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({
                hostel_id: 'GH-1',
                stock_left: 2,
                in_stock: true,
                expected_version: gh1First.data.version,
                expected_stock_updated_at: gh1First.data.stock_updated_at
            })
        });
        assert.strictEqual(gh1Stale.status, 409, 'Stale stock_updated_at must be rejected with 409 Conflict');
        assert.strictEqual(tables.products.get('prod_base_chips').price, winner.data.product.price);
        console.log('   [PASS] Scenario 5: Simultaneous same-product updates enforced strict 409 Conflict without data loss');

        // ============================================================
        // SCENARIO 6: Hostel-wise data isolation & permissions (non-owner vs super-admin)
        // ============================================================
        console.log('6. Testing Scenario 6: Backend hostel-wise isolation & super-admin permissions...');
        // 6a. GH-1 admin CANNOT view BH-5 products
        const crossViewRes = await api('/api/products?hostel_id=BH-5', {
            headers: { Authorization: `Bearer ${gh1Token}` }
        });
        assert.strictEqual(crossViewRes.status, 403);

        // 6b. GH-1 admin CANNOT modify BH-5 custom product even when claiming hostel_id=GH-1
        const crossCustomEdit = await api('/api/products/admin/update/prod_bh5_maggi', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({ hostel_id: 'GH-1', price: 999 })
        });
        assert.strictEqual(crossCustomEdit.status, 403, 'GH-1 admin must NOT modify BH-5 custom product');

        // 6c. GH-1 admin CANNOT edit global campus baseline product price/name
        const baselineCatalogTamper = await api('/api/products/admin/update/prod_base_chips', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({ hostel_id: 'GH-1', price: 1 })
        });
        assert.strictEqual(baselineCatalogTamper.status, 403, 'Store admin must NOT modify global campus product price');

        // 6d. GH-1 admin CANNOT adjust BH-5 or BH-13 stock
        const crossStock = await api('/api/products/admin/adjust-stock', {
            method: 'POST',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({ productId: 'prod_base_chips', stock: 99, hostel_id: 'BH-5' })
        });
        assert.strictEqual(crossStock.status, 403);

        // 6e. GH-1 admin CANNOT deactivate BH-5 product
        const crossDeact = await api('/api/products/admin/deactivate/prod_base_chips?hostel_id=BH-5', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${gh1Token}` }
        });
        assert.strictEqual(crossDeact.status, 403);

        // 6f. GH-1 admin CAN update stock on baseline product strictly in GH-1 without affecting BH-5/BH-13
        const chipsBeforeBh5 = (await api('/api/products/prod_base_chips?hostel_id=BH-5&force=true', { headers: { Authorization: `Bearer ${bh5Token}` } })).data.stock_left;
        const gh1OwnStockUpdate = await api('/api/products/admin/update/prod_base_chips', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({ hostel_id: 'GH-1', stock_left: 77, in_stock: true })
        });
        assert.strictEqual(gh1OwnStockUpdate.status, 200);
        assert.strictEqual(gh1OwnStockUpdate.data.product.stock_left, 77);
        const chipsAfterBh5 = (await api('/api/products/prod_base_chips?hostel_id=BH-5&force=true', { headers: { Authorization: `Bearer ${bh5Token}` } })).data.stock_left;
        assert.strictEqual(chipsAfterBh5, chipsBeforeBh5, 'GH-1 update must NEVER alter BH-5 inventory');

        // 6g. GH-1 admin CAN edit their own custom product name, price & description
        const gh1Latest = (await api('/api/products/prod_gh1_coffee?hostel_id=GH-1&force=true', { headers: { Authorization: `Bearer ${gh1Token}` } })).data;
        const gh1CustomEdit = await api('/api/products/admin/update/prod_gh1_coffee', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({
                hostel_id: 'GH-1',
                name: 'GH-1 Cold Coffee Iced',
                price: 45,
                description: '300ml iced latte',
                expected_version: gh1Latest.version
            })
        });
        assert.strictEqual(gh1CustomEdit.status, 200);
        assert.strictEqual(gh1CustomEdit.data.product.name, 'GH-1 Cold Coffee Iced');
        assert.strictEqual(gh1CustomEdit.data.product.price, 45);
        assert.strictEqual(gh1CustomEdit.data.product.description, '300ml iced latte');

        // 6g-2. GH-1 admin CAN edit a GH-1 product whose DB hostel_id was still BH-13 default while tags say hostel:GH-1
        const gh1TagProdView = await api('/api/products/prod_gh1_soup_tag?hostel_id=GH-1&force=true', {
            headers: { Authorization: `Bearer ${gh1Token}` }
        });
        assert.strictEqual(gh1TagProdView.status, 200);
        assert.strictEqual(gh1TagProdView.data.origin_hostel, 'GH-1', 'hostel:GH-1 tag must override BH-13 default column');
        assert.strictEqual(gh1TagProdView.data.is_campus_baseline, false, 'GH-1 tagged item must not be marked as global campus baseline');
        const gh1TagEdit = await api('/api/products/admin/update/prod_gh1_soup_tag', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({
                hostel_id: 'GH-1',
                name: 'Knor Sweet Corn Soup Hot',
                price: 29,
                stock_left: 9,
                in_stock: true,
                expected_version: gh1TagProdView.data.version
            })
        });
        assert.strictEqual(gh1TagEdit.status, 200, `GH-1 admin must edit hostel:GH-1 tagged product cleanly, got ${gh1TagEdit.status}: ${JSON.stringify(gh1TagEdit.data)}`);
        assert.strictEqual(gh1TagEdit.data.product.price, 29);
        assert.strictEqual(gh1TagEdit.data.product.stock_left, 9);

        // Unassigned BH-5 admin must NOT see or edit GH-1 tagged product
        const bh5BlockedTagEdit = await api('/api/products/admin/update/prod_gh1_soup_tag', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${bh5Token}` },
            body: JSON.stringify({ hostel_id: 'BH-5', price: 1 })
        });
        assert.strictEqual(bh5BlockedTagEdit.status, 403, 'BH-5 admin must be forbidden on GH-1 tagged product');

        // Store admin CANNOT tamper with prep_time_minutes or assigned_hostels on global baseline product
        const baselineFoodTamper = await api('/api/products/admin/update/prod_base_chips', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${gh1Token}` },
            body: JSON.stringify({ hostel_id: 'GH-1', assigned_hostels: ['GH-1'] })
        });
        assert.strictEqual(baselineFoodTamper.status, 403, 'Store admin must NOT restrict global campus baseline assigned_hostels');

        // 6h. GH-1 GET /api/products?hostel_id=ALL must NOT leak BH-5 custom product
        const gh1ListRes = await api('/api/products', { headers: { Authorization: `Bearer ${gh1Token}` } });
        assert.strictEqual(gh1ListRes.status, 200);
        assert.strictEqual(gh1ListRes.data.products.some(p => p.id === 'prod_bh5_maggi'), false, 'GH-1 list must never expose BH-5 custom product');
        assert.strictEqual(gh1ListRes.data.products.some(p => p.id === 'prod_gh1_coffee'), true, 'GH-1 list must include GH-1 custom product');

        const bh5ListRes = await api('/api/products?hostel_id=BH-5&force=true', { headers: { Authorization: `Bearer ${bh5Token}` } });
        assert.strictEqual(bh5ListRes.status, 200);
        assert.strictEqual(bh5ListRes.data.products.some(p => p.id === 'prod_gh1_soup_tag' && !p.deleted), false, 'BH-5 storefront must NOT expose GH-1 tagged custom product');
        console.log('   [PASS] Scenario 6: Hostel-wise isolation & super-admin permissions enforced strictly');

        // ============================================================
        // SCENARIO 7: Customer website reflects updates + cross-instance cache invalidation + no cost leak
        // ============================================================
        console.log('7. Testing Scenario 7: Customer API, Search, Categories & cross-Lambda cache coherency...');
        // Simulate stale Lambda #2 cache before checking customer routes
        cache.set('home:base:GH-1:default', { all_products: [{ id: 'prod_gh1_coffee', price: 1 }] }, 300000);
        supabaseDb.products._localCatalogVersion = 'stale_lambda_version_000';
        supabaseDb.products._lastCatalogVersionCheck = 0;

        const custHomeRes = await api('/api/home?hostel_id=GH-1');
        assert.strictEqual(custHomeRes.status, 200);
        assert.ok(custHomeRes.headers.get('cache-control').includes('no-store'), 'Customer home feed must not allow stale CDN caching');
        const custCoffee = custHomeRes.data.all_products.find(p => p.id === 'prod_gh1_coffee');
        assert.ok(custCoffee, 'Customer in GH-1 should see GH-1 custom product');
        assert.strictEqual(custCoffee.price, 45, 'Customer home feed must reflect updated price instead of stale Lambda cache');
        assert.strictEqual(custCoffee.stock_left, 19, 'Customer home feed must reflect updated hostel stock');
        assert.strictEqual(custCoffee.cost_price, undefined, 'Customer home feed must strip cost_price');
        assert.strictEqual(custHomeRes.data.all_products.some(p => p.id === 'prod_bh5_maggi'), false, 'GH-1 customer must not see BH-5 custom product');

        const custSearchRes = await api('/api/search?q=iced&hostel_id=GH-1');
        assert.strictEqual(custSearchRes.status, 200);
        assert.strictEqual(custSearchRes.data.results.some(p => p.id === 'prod_gh1_coffee' && p.price === 45 && p.stock_left === 19), true);

        const custCatRes = await api(`/api/categories/${encodeURIComponent("Quick's Instant Food")}?hostel_id=GH-1`);
        assert.strictEqual(custCatRes.status, 200);
        assert.strictEqual(custCatRes.data.products.some(p => p.id === 'prod_gh1_coffee' && p.price === 45), true);
        console.log('   [PASS] Scenario 7: Customer home, categories, search & cross-instance cache sync verified');

        // ============================================================
        // SCENARIO 8: Refreshing page does not revert changes
        // ============================================================
        console.log('8. Testing Scenario 8: Repeated refreshes preserve updated DB values...');
        for (let i = 0; i < 3; i++) {
            const rAdmin = await api('/api/products?includeInactive=true&hostel_id=BH-13&force=true', {
                headers: { Authorization: `Bearer ${ownerToken}` }
            });
            const rCust = await api('/api/products/prod_base_chips?hostel_id=BH-13');
            const chipsRow = rAdmin.data.products.find(p => p.id === 'prod_base_chips');
            assert.strictEqual(chipsRow.price, winner.data.product.price);
            assert.strictEqual(chipsRow.stock_left, 38);
            assert.strictEqual(rCust.data.price, winner.data.product.price);
            assert.strictEqual(rCust.data.stock_left, 38);
        }
        console.log('   [PASS] Scenario 8: Repeated page refreshes stay consistent with DB');

        // ============================================================
        // SCENARIO 9: Logging out and logging back in + Client JS logic checks
        // ============================================================
        console.log('9. Testing Scenario 9: Logout/re-login persistence & client JS handler verification...');
        // Simulate re-issued fresh tokens after logout/login
        const freshGh1Token = generateAdminToken('mgr_gh1', 'admin');
        const afterRelogin = await api('/api/products?includeInactive=true&hostel_id=GH-1', {
            headers: { Authorization: `Bearer ${freshGh1Token}` }
        });
        const reloginCoffee = afterRelogin.data.products.find(p => p.id === 'prod_gh1_coffee');
        assert.strictEqual(reloginCoffee.name, 'GH-1 Cold Coffee Iced');
        assert.strictEqual(reloginCoffee.price, 45);
        assert.strictEqual(reloginCoffee.stock_left, 19);

        // Verify client admin/customer scripts compile & export/contain clean sync behavior via JSDOM
        const { JSDOM } = require('jsdom');
        const apiScript = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'js', 'api.js'), 'utf8');
        const dom = new JSDOM('<!doctype html><html><body></body></html>', {
            url: baseUrl,
            runScripts: 'dangerously'
        });
        dom.window.localStorage.setItem('lpuquick_hostel_id', 'GH-1');
        dom.window.currentHostelId = 'GH-1';
        dom.window.fetch = async (u, init) => {
            const target = String(u).startsWith('http') ? String(u) : `${baseUrl}${u}`;
            return await fetch(target, init);
        };
        dom.window.eval(apiScript);
        const homeFromClientApi = await dom.window.api.fetchHome(null, 'GH-1');
        assert.ok(homeFromClientApi.all_products.some(p => p.id === 'prod_gh1_coffee' && p.price === 45), 'Client api.fetchHome must load updated GH-1 price');
        dom.window.api.patchCachedProduct('prod_gh1_coffee', { stock_left: 9, in_stock: true });
        assert.strictEqual(dom.window.__cachedProducts.get('prod_gh1_coffee').stock_left, 9, 'Client patchCachedProduct must update cached item cleanly');
        dom.window.api.clearProductsCache();
        assert.strictEqual(dom.window.__cachedProducts.size, 0, 'clearProductsCache must purge stale cache on logout/update');

        const adminJsContent = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'admin', 'js', 'admin.js'), 'utf8');
        assert.ok(adminJsContent.includes('expected_version: init.version'), 'admin.js must send optimistic lock expected_version');
        assert.ok(adminJsContent.includes('res.status === 409'), 'admin.js must handle 409 Conflict responses cleanly');
        assert.ok(adminJsContent.includes("localStorage.removeItem('lpuquick_admin_products_cache')"), 'admin.js logout must clear cached products');
        assert.ok(adminJsContent.includes('isGlobalCampusCatalogItem') && adminJsContent.includes('setProductCatalogInputsLocked'), 'admin.js must guard global campus catalog fields for non-owners');

        const appJsContent = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'js', 'app.js'), 'utf8');
        assert.ok(appJsContent.includes("'CATALOG_UPDATE'"), 'Customer app.js must subscribe to CATALOG_UPDATE realtime events');
        assert.ok(appJsContent.includes('handleLiveCatalogChange'), 'Customer app.js must apply live catalog changes immediately');
        dom.window.close();
        console.log('   [PASS] Scenario 9: Relogin persistence & client portal cache/conflict handlers verified');

        console.log('\n====================================================');
        console.log('ALL 9 PRODUCT MANAGEMENT & SYNC SCENARIOS PASSED!');
        console.log('====================================================');
    } finally {
        await new Promise(resolve => server.close(resolve));
        require.cache[supabaseModPath].exports = origSupabaseMod;
        try { if (fs.existsSync(tmpInvFile)) fs.unlinkSync(tmpInvFile); } catch (e) {}
    }
}

runTests().catch(err => {
    console.error('\n[TEST FAILURE]:', err);
    process.exit(1);
});
