const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.join(__dirname, '..', '..');

async function testInstantFoodNoMov() {
    console.log('\n1. Testing Quick\'s Instant Food No-MOV Across Pricing, Checkout, Sandbox, LocalDB & Frontend...');

    const checkoutSettingsService = require('../services/checkoutSettingsService');
    const { calculatePricing } = require('../routes/cart');
    const { computeSandboxCartPricing } = require('../middleware/sandboxPreviewIsolation');
    const { createSandboxPaymentService } = require('../services/sandboxPaymentService');

    const baselineSettings = {
        offers_enabled: true,
        offer_type: 'percentage',
        offer_value: 5,
        minimum_order_value: 350,
        maximum_discount: 50,
        free_delivery_enabled: true,
        free_delivery_threshold: 0,
        delivery_fee: 0,
        handling_fee: 3,
        handling_fee_enabled: true,
        min_cart_value: 35
    };

    const foodItem = { id: 'food_tea_1', product_id: 'food_tea_1', name: 'Hot Tea', category: "Quick's Instant Food", subcategory: 'Tea & Coffee', price: 22, mrp: 25, quantity: 1 };
    const groceryItem = { id: 'gro_chips_1', product_id: 'gro_chips_1', name: 'Classic Salted Chips', category: 'Snacks & Beverages', subcategory: 'Chips', price: 22, mrp: 25, quantity: 1 };

    // 1A. checkoutSettingsService.calculateCharges + routes/cart calculatePricing
    const foodCharges = checkoutSettingsService.calculateCharges([foodItem], baselineSettings);
    assert.strictEqual(foodCharges.min_order_value, 0, 'Food order min_order_value must be 0');
    assert.strictEqual(foodCharges.is_min_order_met, true, 'Food order ₹22 must meet MOV automatically');
    assert.strictEqual(foodCharges.min_order_shortfall, 0, 'Food order shortfall must be 0');
    assert.strictEqual(foodCharges.has_food_order, true, 'Food order flag must be true');

    const cartFoodCharges = calculatePricing([foodItem], baselineSettings);
    assert.strictEqual(cartFoodCharges.min_order_value, 0);
    assert.strictEqual(cartFoodCharges.is_min_order_met, true);

    const groceryCharges = checkoutSettingsService.calculateCharges([groceryItem], baselineSettings);
    assert.strictEqual(groceryCharges.min_order_value, 35, 'Non-food dark store cart must keep ₹35 MOV');
    assert.strictEqual(groceryCharges.is_min_order_met, false, '₹22 non-food cart must NOT meet ₹35 MOV');
    assert.strictEqual(groceryCharges.min_order_shortfall, 13, '₹22 non-food shortfall must be 13');

    // 1B. sandboxPreviewIsolation.computeSandboxCartPricing
    const sbxFoodPricing = computeSandboxCartPricing([foodItem]);
    assert.strictEqual(sbxFoodPricing.min_order_value, 0, 'Sandbox preview food MOV must be 0');
    assert.strictEqual(sbxFoodPricing.is_min_order_met, true);
    assert.strictEqual(sbxFoodPricing.min_order_shortfall, 0);

    const sbxGroceryPricing = computeSandboxCartPricing([groceryItem]);
    assert.strictEqual(sbxGroceryPricing.min_order_value, 35, 'Sandbox preview non-food MOV must remain 35');
    assert.strictEqual(sbxGroceryPricing.is_min_order_met, false);

    // 1C. sandboxPaymentService.createSandboxCheckoutOrder (both settings-backed and fallback branches)
    const mockStore = {
        isConfigured: () => true,
        async getCatalogItemsByIds(ids) {
            return [foodItem, groceryItem].filter(p => ids.includes(p.id));
        },
        async findOrderByIdempotencyKey() { return null; }
    };
    const svcWithSettings = createSandboxPaymentService({
        store: mockStore,
        checkoutSettingsService: {
            getSettings: async () => baselineSettings,
            calculateCharges: checkoutSettingsService.calculateCharges
        },
        orderModeService: { getStoreSettings: async () => ({ delivery_enabled: true, takeaway_enabled: true }) }
    });
    const computedFoodSbx = await svcWithSettings.computeAuthoritativeSandboxPricing({
        userId: 'sbx_u1',
        hostelId: 'BH-13',
        orderMode: 'DELIVERY',
        rawItems: [{ product_id: 'food_tea_1', quantity: 1 }]
    });
    assert.strictEqual(computedFoodSbx.pricing.subtotal, 22, 'Sandbox food order under ₹35 must be allowed cleanly');

    await assert.rejects(
        () => svcWithSettings.computeAuthoritativeSandboxPricing({
            userId: 'sbx_u1',
            hostelId: 'BH-13',
            orderMode: 'DELIVERY',
            rawItems: [{ product_id: 'gro_chips_1', quantity: 1 }]
        }),
        (err) => err.code === 'MIN_ORDER_VALUE' && err.statusCode === 400,
        'Sandbox grocery order under ₹35 must still reject with MIN_ORDER_VALUE'
    );

    const svcFallback = createSandboxPaymentService({ store: mockStore });
    const computedFoodFallback = await svcFallback.computeAuthoritativeSandboxPricing({
        userId: 'sbx_u2',
        hostelId: 'BH-13',
        orderMode: 'DELIVERY',
        rawItems: [{ product_id: 'food_tea_1', quantity: 1 }]
    });
    assert.strictEqual(computedFoodFallback.pricing.subtotal, 22, 'Sandbox fallback branch must allow ₹22 food order');
    await assert.rejects(
        () => svcFallback.computeAuthoritativeSandboxPricing({
            userId: 'sbx_u2',
            hostelId: 'BH-13',
            orderMode: 'DELIVERY',
            rawItems: [{ product_id: 'gro_chips_1', quantity: 1 }]
        }),
        (err) => err.code === 'MIN_ORDER_VALUE',
        'Sandbox fallback branch must still enforce MOV for non-food items'
    );

    // 1D. POST /api/checkout HTTP handler verification in isolated subprocess
    const notifJsonPath = path.join(ROOT_DIR, 'server', 'data', 'admin_order_notifications.json');
    const foodMetaJsonPath = path.join(ROOT_DIR, 'server', 'data', 'food_orders_meta.json');
    const origNotifContent = fs.existsSync(notifJsonPath) ? fs.readFileSync(notifJsonPath) : null;
    const origFoodMetaContent = fs.existsSync(foodMetaJsonPath) ? fs.readFileSync(foodMetaJsonPath) : null;
    try {
    const checkoutSubScript = `
        const assert = require('assert');
        const express = require('express');
        const http = require('http');

        process.env.CUSTOMER_SESSION_SECRET = 'test_customer_secret_minimum_32_chars_ok';
        const customerAuth = require('./server/services/customerAuth');
        const supabaseDb = require('./server/db/supabaseDb');
        const checkoutSettingsService = require('./server/services/checkoutSettingsService');
        const orderModeService = require('./server/services/orderModeService');
        const realtime = require('./server/realtime');

        const catalog = new Map([
            ['food_tea_1', { id: 'food_tea_1', name: 'Hot Tea', category: "Quick's Instant Food", subcategory: 'Tea', price: 22, mrp: 25, prep_time_minutes: 6, hostel_id: 'BH-13' }],
            ['gro_chips_1', { id: 'gro_chips_1', name: 'Chips', category: 'Snacks & Beverages', subcategory: 'Chips', price: 22, mrp: 25, hostel_id: 'BH-13' }]
        ]);

        supabaseDb.availability.getStatus = async () => ({ is_locked: false });
        supabaseDb.blacklist.isUserBlacklisted = async () => ({ isBlacklisted: false });
        supabaseDb.products.getByIds = async (ids) => ids.map(id => catalog.get(id)).filter(Boolean);
        supabaseDb.inventory.getHostelInventory = async () => ({
            food_tea_1: { in_stock: true, stock_left: 20, deleted: false },
            gro_chips_1: { in_stock: true, stock_left: 20, deleted: false }
        });
        supabaseDb.hostels.getById = async () => ({ id: 'BH-13', name: 'BH-13', status: 'ACTIVE' });
        supabaseDb.users.getById = async (uid) => ({ id: uid, name: 'Test Student', phone: '9876543210', email: 'test@lpu.in' });
        supabaseDb.orders.createOrder = async (payload) => ({ ...payload, stockUpdates: [] });
        supabaseDb.cart.clearCart = async () => true;
        orderModeService.getStoreSettings = async () => ({
            delivery_enabled: true, takeaway_enabled: true, takeaway_fee: 0,
            name: 'BH-13 Store', address: 'BH-13', phone: '9999999999', maps_url: '', hours: '24x7'
        });
        checkoutSettingsService.getSettings = async () => ({
            offers_enabled: false, offer_type: 'percentage', offer_value: 0,
            minimum_order_value: 350, maximum_discount: 50,
            free_delivery_enabled: true, free_delivery_threshold: 0,
            delivery_fee: 0, handling_fee: 3, handling_fee_enabled: true,
            min_cart_value: 35
        });
        realtime.broadcastInventoryUpdate = () => {};
        realtime.broadcastOrderPlaced = () => {};

        const checkoutRouter = require('./server/routes/checkout');
        const app = express();
        app.use(express.json());
        app.use('/api/checkout', checkoutRouter);

        (async () => {
            const srv = http.createServer(app);
            await new Promise(r => srv.listen(0, '127.0.0.1', r));
            const port = srv.address().port;
            try {
                const token = customerAuth.issueCustomerSessionToken({ id: 'cust_test_1', role: 'student', email: 'test@lpu.in' });

                // Food ₹22 order must succeed (even if client omitted category, server loads from catalog!)
                const resFood = await fetch(\`http://127.0.0.1:\${port}/api/checkout\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
                    body: JSON.stringify({
                        userId: 'cust_test_1',
                        hostel_id: 'BH-13',
                        paymentMethod: 'Pay on Delivery',
                        deliveryAddress: '[BH-13] BH13 (Block A), Room 101',
                        phone: '9876543210',
                        items: [{ product_id: 'food_tea_1', quantity: 1, hostel_id: 'BH-13' }]
                    })
                });
                const foodBody = await resFood.json();
                assert.strictEqual(resFood.status, 200, 'Expected ₹22 Instant Food checkout 200, got ' + resFood.status + ': ' + JSON.stringify(foodBody));
                assert.strictEqual(foodBody.order.is_food_order, true);

                // Grocery ₹22 order spoofing food category must STILL be rejected because authoritative catalog overrides category!
                const resSpoofGrocery = await fetch(\`http://127.0.0.1:\${port}/api/checkout\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
                    body: JSON.stringify({
                        userId: 'cust_test_1',
                        hostel_id: 'BH-13',
                        paymentMethod: 'Pay on Delivery',
                        deliveryAddress: '[BH-13] BH13 (Block A), Room 101',
                        phone: '9876543210',
                        items: [{ product_id: 'gro_chips_1', category: "Quick's Instant Food", quantity: 1, hostel_id: 'BH-13' }]
                    })
                });
                const spoofBody = await resSpoofGrocery.json();
                assert.strictEqual(resSpoofGrocery.status, 400, 'Non-food ₹22 order (even spoofed) must reject with MOV error');
                assert.strictEqual(spoofBody.code, 'MIN_ORDER_VALUE');
                console.log('CHECKOUT_NO_MOV_OK');
            } finally {
                if (srv.closeAllConnections) srv.closeAllConnections();
                await new Promise(r => srv.close(r));
            }
        })().catch(e => { console.error(e); process.exit(1); });
    `;
    const checkoutOut = execFileSync(process.execPath, ['-e', checkoutSubScript], { cwd: ROOT_DIR, encoding: 'utf8' });
    assert.ok(checkoutOut.includes('CHECKOUT_NO_MOV_OK'), checkoutOut);
    } finally {
        if (origNotifContent !== null) fs.writeFileSync(notifJsonPath, origNotifContent);
        if (origFoodMetaContent !== null) fs.writeFileSync(foodMetaJsonPath, origFoodMetaContent);
    }

    // 1E. localDb.cart.getCart MOV parity
    const tempDbPath = path.join(os.tmpdir(), `lpuq_test_local_${Date.now()}_${process.pid}.db`);
    try {
        const localDbScript = `
            const assert = require('assert');
            const { DatabaseSync } = require('node:sqlite');
            const localDb = require('./server/db/localDb');
            localDb.cart.getCart('init_schema_user');
            const db = new DatabaseSync(process.env.LOCAL_DB_PATH);
            db.prepare("INSERT INTO users (id, name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)").run('u_local_1', 'Test', 'u@lpu.in', '9876543210', 'hash_placeholder');
            db.prepare("INSERT INTO products (id, name, category, subcategory, price, mrp, tags, in_stock) VALUES (?, ?, ?, ?, ?, ?, ?, 1)").run('p_tea', 'Hot Tea', "Quick's Instant Food", 'Tea', 22, 25, 'stock:10');
            db.prepare("INSERT INTO products (id, name, category, subcategory, price, mrp, tags, in_stock) VALUES (?, ?, ?, ?, ?, ?, ?, 1)").run('p_chip', 'Chips', 'Snacks & Beverages', 'Chips', 22, 25, 'stock:10');

            db.prepare("INSERT INTO cart_items (id, user_id, product_id, quantity) VALUES ('c1', 'u_local_1', 'p_tea', 1)").run();
            const foodCart = localDb.cart.getCart('u_local_1');
            assert.strictEqual(foodCart.pricing.min_order_value, 0);
            assert.strictEqual(foodCart.pricing.is_min_order_met, true);
            assert.strictEqual(foodCart.pricing.min_order_shortfall, 0);

            db.prepare("DELETE FROM cart_items WHERE user_id = 'u_local_1'").run();
            db.prepare("INSERT INTO cart_items (id, user_id, product_id, quantity) VALUES ('c2', 'u_local_1', 'p_chip', 1)").run();
            const chipCart = localDb.cart.getCart('u_local_1');
            assert.strictEqual(chipCart.pricing.min_order_value, 35);
            assert.strictEqual(chipCart.pricing.is_min_order_met, false);
            assert.strictEqual(chipCart.pricing.min_order_shortfall, 13);
            db.close();
            console.log('LOCAL_DB_MOV_OK');
        `;
        const localOut = execFileSync(process.execPath, ['-e', localDbScript], {
            cwd: ROOT_DIR,
            env: { ...process.env, LOCAL_DB_PATH: tempDbPath },
            encoding: 'utf8'
        });
        assert.ok(localOut.includes('LOCAL_DB_MOV_OK'), localOut);
    } finally {
        for (const ext of ['', '-wal', '-shm']) {
            if (fs.existsSync(tempDbPath + ext)) fs.unlinkSync(tempDbPath + ext);
        }
    }

    // 1F. Frontend app.js + cart.js MOV & XSS helpers + checkout.js 0-coercion check
    const winObj = { pages: {}, pageInits: {}, location: { hash: '#/cart' } };
    const appLines = fs.readFileSync(path.join(ROOT_DIR, 'client', 'js', 'app.js'), 'utf8').split(/\r?\n/).slice(0, 25).join('\n');
    const vmContext = vm.createContext({
        window: winObj,
        document: { getElementById: () => null, querySelectorAll: () => [] },
        localStorage: { getItem: () => null },
        console
    });
    vm.runInContext(appLines, vmContext);
    const cartCode = fs.readFileSync(path.join(ROOT_DIR, 'client', 'js', 'pages', 'cart.js'), 'utf8');
    vm.runInContext(cartCode, vmContext);
    const clientFoodCharges = winObj.calculateCartCharges(22, { min_cart_value: 35, handling_fee: 3, handling_fee_enabled: true }, true);
    assert.strictEqual(clientFoodCharges.minCart, 0, 'Client cart.js calculateCartCharges must set minCart=0 for food');
    assert.strictEqual(clientFoodCharges.isMinMet, true, 'Client cart.js must satisfy MOV for food');
    assert.strictEqual(clientFoodCharges.minShortfall, 0, 'Client cart.js shortfall must be 0 for food');
    const clientNonFoodCharges = winObj.calculateCartCharges(22, { min_cart_value: 35, handling_fee: 3, handling_fee_enabled: true }, false);
    assert.strictEqual(clientNonFoodCharges.minCart, 35, 'Client cart.js calculateCartCharges must preserve minCart=35 for non-food');
    assert.strictEqual(clientNonFoodCharges.isMinMet, false, 'Client cart.js ₹22 non-food must not meet MOV');
    assert.strictEqual(clientNonFoodCharges.minShortfall, 13, 'Client cart.js ₹22 non-food shortfall must be 13');

    const checkoutCode = fs.readFileSync(path.join(ROOT_DIR, 'client', 'js', 'pages', 'checkout.js'), 'utf8');
    assert.strictEqual(/minOrderValueCache\s*\|\|\s*35|cartMinOrderCache\s*\|\|\s*35/.test(checkoutCode), false, 'checkout.js must not coerce 0 MOV back to 35 via || 35');

    // Client XSS helper checks
    assert.strictEqual(winObj.escapeClientHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    assert.strictEqual(winObj.safeClientImageUrl('javascript:alert(1)').startsWith('https://images.unsplash.com/'), true);
    assert.strictEqual(winObj.safeClientImageUrl('data:text/html,<script>alert(1)</script>').startsWith('https://images.unsplash.com/'), true);
    assert.strictEqual(winObj.safeClientImageUrl('/uploads/momos.jpg'), '/uploads/momos.jpg');

    console.log('   [PASS] Quick\'s Instant Food No-MOV verified end-to-end across backend, checkout, sandbox, localDb & frontend');
}

async function testSecurityBeforeYouShip() {
    console.log('\n2. Testing "Before You Ship" 10-Point Security Hardening...');

    // 2A. Webhook HMAC + replay idempotency (Check #06)
    const { createSandboxPaymentService, WebhookSecurityError } = require('../services/sandboxPaymentService');
    const webhookSecret = 'test_webhook_secret_32_chars_min_ok';
    const orderRecord = {
        id: 1,
        client_order_id: 'LPUQ_SBX_TEST_1',
        gateway_order_id: 'gw_1',
        amount: 25,
        currency: 'INR',
        status: 'Pending',
        fulfilled: false,
        last_event_sequence: 0
    };
    const seenEvents = new Set();
    const webhookService = createSandboxPaymentService({
        getWebhookSecret: () => webhookSecret,
        isDbConfigured: () => true,
        store: {
            isConfigured: () => true,
            async processWebhookAtomically({ eventId }) {
                if (seenEvents.has(eventId)) {
                    return { outcome: 'duplicate_event', duplicate: true, event_id: eventId, client_order_id: orderRecord.client_order_id, status: 'Paid', fulfilled: true };
                }
                seenEvents.add(eventId);
                orderRecord.status = 'Paid';
                orderRecord.fulfilled = true;
                return { outcome: 'updated', duplicate: false, event_id: eventId, client_order_id: orderRecord.client_order_id, status: 'Paid', fulfilled: true };
            }
        }
    });
    const payloadObj = {
        event_id: 'evt_test_1',
        event: 'order.paid',
        event_sequence: 1,
        environment: 'sandbox',
        test: true,
        client_order_id: 'LPUQ_SBX_TEST_1',
        gateway_order_id: 'gw_1',
        amount: 25,
        currency: 'INR'
    };
    const rawBody = Buffer.from(JSON.stringify(payloadObj));
    const tsNow = Math.floor(Date.now() / 1000);
    await assert.rejects(
        () => webhookService.handleWebhook({
            rawBody,
            headers: { 'x-signature': `t=${tsNow},v1=${'0'.repeat(64)}` },
            payload: payloadObj
        }),
        (err) => err instanceof WebhookSecurityError && err.statusCode === 401,
        'Invalid webhook HMAC signature must throw 401 WebhookSecurityError'
    );

    const validV1 = crypto.createHmac('sha256', webhookSecret).update(`${tsNow}.`, 'utf8').update(rawBody).digest('hex');
    const validHeaders = { 'x-signature': `t=${tsNow},v1=${validV1}`, 'x-event': 'order.paid', 'x-event-id': 'evt_test_1' };
    const okWebhook1 = await webhookService.handleWebhook({
        rawBody,
        headers: validHeaders,
        payload: payloadObj
    });
    assert.strictEqual(okWebhook1.statusCode, 200);
    assert.strictEqual(okWebhook1.body.duplicate, false);

    const okWebhookReplay = await webhookService.handleWebhook({
        rawBody,
        headers: validHeaders,
        payload: payloadObj
    });
    assert.strictEqual(okWebhookReplay.statusCode, 200);
    assert.strictEqual(okWebhookReplay.body.duplicate, true, 'Webhook replay must be idempotent');

    // 2B. Image URL / Upload Sanitization (Check #04 / #08)
    const { sanitizeSafeImageUrl } = require('../services/securityService');
    assert.strictEqual(sanitizeSafeImageUrl('javascript:alert(1)'), null);
    assert.strictEqual(sanitizeSafeImageUrl('vbscript:msgbox(1)'), null);
    assert.strictEqual(sanitizeSafeImageUrl('data:text/html,<svg onload=alert(1)>'), null);
    assert.strictEqual(sanitizeSafeImageUrl('data:image/svg+xml,<svg onload=alert(1)>'), null);
    assert.strictEqual(sanitizeSafeImageUrl('https://cdn.example.com/tea.jpg'), 'https://cdn.example.com/tea.jpg');
    assert.strictEqual(sanitizeSafeImageUrl('/uploads/tea.png'), '/uploads/tea.png');

    // 2C. PostgREST .or() injection neutralization in supabaseDb (Check #04)
    const postgrestSubScript = `
        const assert = require('assert');
        const supa = require('./server/supabase');
        const recordedCalls = [];

        const mockClient = {
            from(table) {
                const ops = { table };
                const builder = {
                    select(cols) { ops.select = cols; return builder; },
                    eq(col, val) { (ops.eq = ops.eq || []).push([col, val]); return builder; },
                    ilike(col, val) { (ops.ilike = ops.ilike || []).push([col, val]); return builder; },
                    or(expr) { ops.or = expr; return builder; },
                    order() { return builder; },
                    limit() { return builder; },
                    maybeSingle() { recordedCalls.push(ops); return Promise.resolve({ data: null, error: null }); },
                    then(resolve) { recordedCalls.push(ops); return Promise.resolve({ data: [], error: null }).then(resolve); }
                };
                return builder;
            }
        };
        supa.getSupabaseClient = () => mockClient;
        const supabaseDb = require('./server/db/supabaseDb');

        (async () => {
            await supabaseDb.products.search("tea),id.eq.1,(");
            const prodCall = recordedCalls.find(c => c.table === 'products');
            assert.ok(prodCall && prodCall.or, 'Expected products.search query');
            assert.strictEqual(/[(),*]/.test(prodCall.or.replace(/ilike\\.%/g, '').replace(/%/g, '').replace(/\\.ilike\\./g, '').replace(/name|category|subcategory|tags|,/g, '')), false);
            assert.strictEqual(prodCall.or.includes('id.eq.1'), true ? !prodCall.or.includes('),id.eq.1,(') : true);
            assert.strictEqual(prodCall.or.includes('('), false, 'products.search .or() must strip parens');

            recordedCalls.length = 0;
            await supabaseDb.users.getByIdentifier("evil@lpu.in,id.eq.admin");
            const userCalls = recordedCalls.filter(c => c.table === 'users');
            assert.ok(userCalls.length >= 1, 'Expected parameterized user lookup');
            assert.strictEqual(userCalls.some(c => Boolean(c.or)), false, 'users.getByIdentifier must NOT interpolate into .or()');

            recordedCalls.length = 0;
            await supabaseDb.orders.getCustomerOrderHistory({ userId: 'u_1,id.eq.2', phone: '9876543210', email: 'a@b.com' });
            const orderCalls = recordedCalls.filter(c => c.table === 'orders');
            assert.ok(orderCalls.length >= 1);
            assert.strictEqual(orderCalls.some(c => Boolean(c.or)), false, 'orders.getCustomerOrderHistory must NOT interpolate into .or()');
            console.log('POSTGREST_INJECTION_NEUTRALIZED');
        })().catch(e => { console.error(e); process.exit(1); });
    `;
    const pgOut = execFileSync(process.execPath, ['-e', postgrestSubScript], { cwd: ROOT_DIR, encoding: 'utf8' });
    assert.ok(pgOut.includes('POSTGREST_INJECTION_NEUTRALIZED'), pgOut);

    // 2D. Production app.js CORS/CSRF, /admin-preview auth redirect + noindex, sanitizeInput SVG/whitespace handlers, adminAuth deleted-staff guard, products upload/create validation & auth hardenings
    const appSecuritySubScript = `
        const assert = require('assert');
        const http = require('http');
        const express = require('express');

        process.env.NODE_ENV = 'production';
        process.env.VERCEL_ENV = 'production';
        process.env.ADMIN_SESSION_SECRET = 'test_admin_secret_at_least_32_chars_ok';
        process.env.CUSTOMER_SESSION_SECRET = 'test_cust_secret_at_least_32_chars_ok';
        process.env.PARTNER_SESSION_SECRET = 'test_partner_secret_at_least_32_chars_ok';
        process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_chars_ok';
        process.env.ADMIN_PASSWORD = 'MasterOwnerOverride!9';

        const app = require('./server/app');
        const adminAuth = require('./server/middleware/adminAuth');
        const securityService = require('./server/services/securityService');
        const supabaseDb = require('./server/db/supabaseDb');
        const supa = require('./server/supabase');

        (async () => {
            const srv = http.createServer(app);
            await new Promise(r => srv.listen(0, '127.0.0.1', r));
            const base = \`http://127.0.0.1:\${srv.address().port}\`;
            try {
                // 1. /admin-preview unauthenticated redirect + X-Robots-Tag in production
                const prevRes = await fetch(\`\${base}/admin-preview\`, { redirect: 'manual' });
                assert.strictEqual(prevRes.status, 302, 'Unauthenticated /admin-preview in prod must redirect');
                assert.strictEqual(prevRes.headers.get('location'), '/admin/');
                assert.strictEqual(prevRes.headers.get('x-robots-tag'), 'noindex, nofollow');

                // 2. Production CORS/CSRF blocks localhost / LAN origins
                const csrfLocalRes = await fetch(\`\${base}/api/auth/signin\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Origin': 'http://localhost:3000' },
                    body: JSON.stringify({ email: 'a@b.com', password: 'x' })
                });
                assert.strictEqual(csrfLocalRes.status, 403, 'Production CSRF must block localhost origin');

                const csrfLanRes = await fetch(\`\${base}/api/auth/signin\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Origin': 'http://192.168.1.50:3000' },
                    body: JSON.stringify({ email: 'a@b.com', password: 'x' })
                });
                assert.strictEqual(csrfLanRes.status, 403, 'Production CSRF must block LAN origin');

                // 3. Deleted staff must NOT resurrect from KNOWN_STAFF_FALLBACKS when DB lookup succeeds cleanly with null
                const forgedToken = adminAuth.generateAdminToken('nivas_naidu_ad', 'owner');
                adminAuth.staffUserCache.clear();
                const origGetById = supabaseDb.users.getById;
                const origGetUserById = supabaseDb.users.getUserById;
                supabaseDb.users.getById = async () => null;
                supabaseDb.users.getUserById = async () => null;
                try {
                    const adminProbe = await fetch(\`\${base}/api/products/admin/invalidate-cache\`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${forgedToken}\`, 'x-vercel-forwarded-for': '203.0.113.10' },
                        body: '{}'
                    });
                    assert.strictEqual(adminProbe.status, 401, 'Deleted admin in DB must NOT be resurrected via fallback (must return 401)');
                } finally {
                    supabaseDb.users.getById = origGetById;
                    supabaseDb.users.getUserById = origGetUserById;
                }

                // 4. Reject malicious image URLs & sanitize <svg> / whitespace event handlers in products API
                const ownerUser = { id: 'nivas_naidu_ad', name: 'Nivas', email: 'nivasnaiduad@lpu-quick.com', role: 'owner', roles: ['owner'], account_status: 'ACTIVE', password_hash: securityService.hashPassword('OwnerReal!9') };
                supabaseDb.users.getById = async (id) => (id === 'nivas_naidu_ad' ? ownerUser : null);
                supabaseDb.users.getUserById = async (id) => (id === 'nivas_naidu_ad' ? ownerUser : null);
                adminAuth.staffUserCache.set('nivas_naidu_ad', { user: ownerUser, expiresAt: Date.now() + 60000 });
                const ownerToken = adminAuth.generateAdminToken('nivas_naidu_ad', 'owner');

                const badImgRes = await fetch(\`\${base}/api/products/admin/create\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${ownerToken}\`, 'x-vercel-forwarded-for': '203.0.113.11' },
                    body: JSON.stringify({ name: 'Tea', category: "Quick's Instant Food", price: 20, image_url: 'ftp://evil.example/tea.png', assigned_hostels: ['BH-13'] })
                });
                assert.strictEqual(badImgRes.status, 400, 'Disallowed protocol image_url on product create must fail 400');

                const badSvgImgRes = await fetch(\`\${base}/api/products/admin/create\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${ownerToken}\`, 'x-vercel-forwarded-for': '203.0.113.11' },
                    body: JSON.stringify({ name: 'Tea', category: "Quick's Instant Food", price: 20, image_url: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', assigned_hostels: ['BH-13'] })
                });
                assert.strictEqual(badSvgImgRes.status, 400, 'SVG data URI on product create must fail 400');

                let capturedCreatedPayload = null;
                const origCreateProd = supabaseDb.products.create;
                const origSetStock = supabaseDb.inventory.setProductStock;
                const origGetProd = supabaseDb.products.getById;
                supabaseDb.products.create = async (p) => { capturedCreatedPayload = { id: 'p_mock_1', ...p }; return capturedCreatedPayload; };
                supabaseDb.inventory.setProductStock = async () => true;
                supabaseDb.products.getById = async () => capturedCreatedPayload;
                try {
                    const jsImgRes = await fetch(\`\${base}/api/products/admin/create\`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${ownerToken}\`, 'x-vercel-forwarded-for': '203.0.113.11' },
                        body: JSON.stringify({ name: 'Tea', category: "Quick's Instant Food", price: 20, image_url: 'javascript:alert(1)', assigned_hostels: ['BH-13'] })
                    });
                    assert.strictEqual(jsImgRes.status, 200);
                    assert.strictEqual(capturedCreatedPayload.image_url || '', '', 'Sanitize middleware must strip javascript: URI completely');
                } finally {
                    supabaseDb.products.create = origCreateProd;
                    supabaseDb.inventory.setProductStock = origSetStock;
                    supabaseDb.products.getById = origGetProd;
                }

                const badUploadRes = await fetch(\`\${base}/api/products/admin/upload-image\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${ownerToken}\`, 'x-vercel-forwarded-for': '203.0.113.12' },
                    body: JSON.stringify({ image: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==', fileName: 'evil.exe' })
                });
                assert.strictEqual(badUploadRes.status, 400, 'Non-image / .exe upload must fail 400');

                // Verify sanitizeInput middleware strips <svg> and whitespace on*= handlers on incoming bodies
                let capturedSanitizedBody = null;
                const probeRouter = express.Router();
                probeRouter.post('/probe', (req, res) => { capturedSanitizedBody = req.body; res.json({ ok: true }); });
                app.use('/__test_sanitize', probeRouter);
                const sanRes = await fetch(\`\${base}/__test_sanitize/probe\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-vercel-forwarded-for': '203.0.113.13' },
                    body: JSON.stringify({
                        name: '<svg onload=alert(1)>Tea',
                        desc: '<svg/onload=alert(1)/>Hot',
                        attr: '<img onclick = alert(1) src=/img/tea.png>',
                        badProto: 'vbscript:msgbox(1)',
                        badData: 'data:text/html,<script>1</script>'
                    })
                });
                assert.strictEqual(sanRes.status, 200);
                assert.strictEqual(capturedSanitizedBody.name.toLowerCase().includes('<svg'), false);
                assert.strictEqual(capturedSanitizedBody.desc.toLowerCase().includes('<svg'), false);
                assert.strictEqual(/\bonclick\s*=/i.test(capturedSanitizedBody.attr), false);
                assert.strictEqual(/vbscript:/i.test(capturedSanitizedBody.badProto), false);
                assert.strictEqual(/data:text\\/html/i.test(capturedSanitizedBody.badData), false);

                // 5. Generic Google OAuth password error on /signin (no provider enumeration)
                const googleUser = { id: 'u_google_1', name: 'G User', email: 'google@lpu.in', password_hash: 'GOOGLE_OAUTH_USER_NO_PASS', account_status: 'ACTIVE' };
                supabaseDb.users.getByIdentifier = async (e) => (e === 'google@lpu.in' ? googleUser : null);
                const gRes = await fetch(\`\${base}/api/auth/signin\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-vercel-forwarded-for': '203.0.113.14' },
                    body: JSON.stringify({ email: 'google@lpu.in', password: 'SomePassword1!' })
                });
                const gBody = await gRes.json();
                assert.strictEqual(gRes.status, 401);
                assert.strictEqual(/google|oauth/i.test(gBody.error || ''), false, 'Google OAuth /signin error must not leak provider linkage');

                // 6. ADMIN_PASSWORD override MUST NOT work for non-owner admin accounts
                const regularManager = {
                    id: 'mgr_bh13', name: 'Manager', email: 'bh13.mgr@lpu-quick.com',
                    role: 'admin', roles: ['admin'], is_owner: false, account_status: 'ACTIVE',
                    password_hash: securityService.hashPassword('RealMgrPass!9')
                };
                supabaseDb.users.getByIdentifier = async (e) => (e === 'bh13.mgr@lpu-quick.com' ? regularManager : null);
                const mgrOverrideRes = await fetch(\`\${base}/api/auth/admin-login\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-vercel-forwarded-for': '203.0.113.15' },
                    body: JSON.stringify({ email: 'bh13.mgr@lpu-quick.com', password: 'MasterOwnerOverride!9' })
                });
                assert.strictEqual(mgrOverrideRes.status, 401, 'ADMIN_PASSWORD must never authenticate non-owner admins');

                // 7. /verify-otp DB-first 5-attempt lockout persistence
                const otpRows = new Map([
                    ['9876511223', { phone: '9876511223', otp_hash: 'deadbeef', attempts: 4, expires_at: new Date(Date.now() + 60000).toISOString(), locked_until: null }]
                ]);
                supa.getSupabaseClient = () => ({
                    from(tbl) {
                        if (tbl !== 'auth_otp_challenges') return { select() { return { maybeSingle: async () => ({ data: null, error: null }) }; } };
                        return {
                            select() {
                                let k = null;
                                return { eq(_, v) { k = v; return this; }, maybeSingle: async () => ({ data: otpRows.get(k) || null, error: null }) };
                            },
                            update(patch) {
                                return { eq(_, v) { const cur = otpRows.get(v); if (cur) otpRows.set(v, { ...cur, ...patch }); return Promise.resolve({ error: null }); } };
                            },
                            delete() {
                                return { eq(_, v) { otpRows.delete(v); return Promise.resolve({ error: null }); } };
                            }
                        };
                    }
                });
                const otpWrong5Res = await fetch(\`\${base}/api/auth/verify-otp\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-vercel-forwarded-for': '203.0.113.16' },
                    body: JSON.stringify({ phone: '9876511223', otp: '000000' })
                });
                assert.strictEqual(otpWrong5Res.status, 400, 'Attempt 5 must return 400 and increment DB attempts to 5');
                assert.strictEqual(otpRows.get('9876511223').attempts, 5, 'DB auth_otp_challenges must persist attempt #5');

                const otpLockRes = await fetch(\`\${base}/api/auth/verify-otp\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-vercel-forwarded-for': '203.0.113.16' },
                    body: JSON.stringify({ phone: '9876511223', otp: '000000' })
                });
                assert.strictEqual(otpLockRes.status, 429, 'Attempt >5 against DB state must lock with 429');
                assert.ok(otpRows.get('9876511223').locked_until, 'DB auth_otp_challenges row must record locked_until');

                const otpAfterLockRes = await fetch(\`\${base}/api/auth/verify-otp\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-vercel-forwarded-for': '203.0.113.16' },
                    body: JSON.stringify({ phone: '9876511223', otp: '000000' })
                });
                const afterLockBody = await otpAfterLockRes.json();
                assert.strictEqual(otpAfterLockRes.status, 429);
                assert.strictEqual(afterLockBody.code, 'OTP_LOCKED');

                console.log('APP_SECURITY_HARDENING_OK');
            } finally {
                if (srv.closeAllConnections) srv.closeAllConnections();
                await new Promise(r => srv.close(r));
            }
        })().catch(e => { console.error(e); process.exit(1); });
    `;
    const appOut = execFileSync(process.execPath, ['-e', appSecuritySubScript], {
        cwd: ROOT_DIR,
        env: {
            ...process.env,
            NODE_ENV: 'production',
            VERCEL_ENV: 'production',
            SUPABASE_URL: '',
            SUPABASE_ANON_KEY: '',
            SUPABASE_SERVICE_ROLE_KEY: '',
            SANDBOX_SUPABASE_URL: '',
            SANDBOX_SUPABASE_SERVICE_ROLE_KEY: ''
        },
        encoding: 'utf8'
    });
    assert.ok(appOut.includes('APP_SECURITY_HARDENING_OK'), appOut);

    console.log('   [PASS] All 10-point Pre-Ship Security hardenings verified cleanly');
}

(async () => {
    await testInstantFoodNoMov();
    await testSecurityBeforeYouShip();
    console.log('\n====================================================');
    console.log('ALL PRE-SHIP SECURITY & FOOD NO-MOV TESTS PASSED!');
    console.log('====================================================');
})().catch((err) => {
    console.error('\n[FAIL] Test suite failed:', err);
    process.exit(1);
});
