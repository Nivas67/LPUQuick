const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const supabaseDb = require('../db/supabaseDb');
const { broadcastStatusUpdate, broadcastFoodStatusUpdate, broadcastOrderClaimed, broadcastTransferRequested, broadcastTransferResolved, broadcastOrderEdited, broadcastDutyStatusChanged, broadcastOrderDeleted } = require('../realtime');
const _supabaseMod = require('../supabase');
const getSupabaseClient = (...args) => _supabaseMod.getSupabaseClient(...args);
const requireAdmin = require('../middleware/adminAuth');
const { requireRole, verifyAdminToken, resolveAdminRoles } = require('../middleware/adminAuth');
const { getRiderStatus, isRiderOnline, setRiderStatus, getAllRiderStatuses, ensureReady: ensureRiderAvailabilityReady } = require('../services/riderAvailability');
const pushService = require('../notifications/pushService');
const cache = require('../cache');
const financialEngine = require('../utils/financialEngine');
const foodOrderService = require('../services/foodOrderService');
const { resolveRequestActor, isOwnerMatch } = require('../services/customerAuth');

function resolveOrderTextNotes(order = {}, meta = null, notesMap = null, snap = null) {
    const id = order?.id || order?.order_id || '';
    const altId = id ? (id.startsWith('order_') ? id.replace(/^order_/, '') : `order_${id}`) : '';
    const noteRec = (notesMap && (notesMap[id] || (altId && notesMap[altId]))) || null;

    const special_instructions = [
        order?.special_instructions,
        order?.instructions,
        meta?.special_instructions,
        meta?.instructions,
        noteRec?.special_instructions,
        snap?.special_instructions
    ].find(v => typeof v === 'string' && v.trim() !== '') || '';

    const recommendations = [
        order?.recommendations,
        order?.customer_recommendations,
        meta?.recommendations,
        meta?.customer_recommendations,
        noteRec?.recommendations,
        snap?.recommendations
    ].find(v => typeof v === 'string' && v.trim() !== '') || '';

    return { special_instructions, recommendations };
}

function normalizeHostelId(input) {
    if (!input || input === 'all' || input === 'ALL') return null;
    const str = String(input).trim().toUpperCase();
    const match = str.match(/^(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i) || str.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
    if (match) {
        return `${match[1].toUpperCase()}-${match[2]}`;
    }
    return str.replace(/[^A-Z0-9]/g, '');
}

function extractHostelId(order) {
    if (!order) return 'BH-13';
    if (order.hostel_id && order.hostel_id !== 'all') {
        const norm = normalizeHostelId(order.hostel_id);
        if (norm) return norm;
    }
    const addr = order.delivery_address || '';
    const match = addr.match(/\[(BH|GH)[-\s]?(\d+)\]/i) || addr.match(/(BH|GH)[-\s]?(\d+)/i);
    if (match) {
        return `${match[1].toUpperCase()}-${match[2]}`;
    }
    return 'BH-13';
}

function matchHostel(h1, h2) {
    if (!h1 || !h2) return false;
    const n1 = String(h1).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const n2 = String(h2).toUpperCase().replace(/[^A-Z0-9]/g, '');
    return n1 === n2;
}

const os = require('os');
const DELIVERY_SETTINGS_PATH = path.join(__dirname, '../data/delivery_settings.json');
const TMP_DELIVERY_SETTINGS_PATH = path.join(os.tmpdir(), 'lpuquick_delivery_settings.json');
let _memoryDeliverySettings = null;
let _deliverySettingsLastFetch = 0;
const PRICING_CACHE_TTL_MS = 5000;

function getDeliveryPricingSettings() {
    if (_memoryDeliverySettings) {
        return _memoryDeliverySettings;
    }
    // Check /tmp first (persisted during serverless instance life)
    try {
        if (fs.existsSync(TMP_DELIVERY_SETTINGS_PATH)) {
            const raw = fs.readFileSync(TMP_DELIVERY_SETTINGS_PATH, 'utf8');
            _memoryDeliverySettings = JSON.parse(raw);
            return _memoryDeliverySettings;
        }
    } catch (e) { }

    try {
        if (fs.existsSync(DELIVERY_SETTINGS_PATH)) {
            const raw = fs.readFileSync(DELIVERY_SETTINGS_PATH, 'utf8');
            const data = JSON.parse(raw);
            _memoryDeliverySettings = {
                rate_per_order: typeof data.rate_per_order === 'number' && data.rate_per_order > 0 ? data.rate_per_order : 3.00,
                currency: data.currency || 'INR',
                surge_rate: Number(data.surge_rate) || 0.00,
                night_surcharge: Number(data.night_surcharge) || 0.00,
                daily_bonus_threshold: Number(data.daily_bonus_threshold) || 20,
                daily_bonus_amount: Number(data.daily_bonus_amount) !== undefined ? Number(data.daily_bonus_amount) : 20.00,
                base_payout_rule: data.base_payout_rule || 'per_delivered_order',
                stats_start_timestamp: data.stats_start_timestamp || null,
                updated_at: data.updated_at || new Date().toISOString(),
                updated_by: data.updated_by || 'Owner'
            };
            return _memoryDeliverySettings;
        }
    } catch (e) {
        console.warn('[Delivery Settings Read Warning]:', e.message);
    }
    _memoryDeliverySettings = {
        rate_per_order: 3.00,
        currency: 'INR',
        surge_rate: 0.00,
        night_surcharge: 0.00,
        daily_bonus_threshold: 20,
        daily_bonus_amount: 20.00,
        base_payout_rule: 'per_delivered_order',
        stats_start_timestamp: null,
        updated_at: new Date().toISOString(),
        updated_by: 'Owner'
    };
    return _memoryDeliverySettings;
}

async function getDeliveryPricingSettingsAsync(forceFresh = false) {
    const now = Date.now();
    if (!forceFresh && _memoryDeliverySettings && (now - _deliverySettingsLastFetch < PRICING_CACHE_TTL_MS)) {
        return _memoryDeliverySettings;
    }

    try {
        const supabase = getSupabaseClient();
        if (supabase) {
            const { data, error } = await supabase
                .from('app_availability')
                .select('message')
                .eq('id', 'delivery_pricing_config')
                .maybeSingle();

            if (!error && data && data.message) {
                try {
                    const parsed = JSON.parse(data.message);
                    if (parsed && typeof parsed === 'object') {
                        _memoryDeliverySettings = {
                            rate_per_order: typeof parsed.rate_per_order === 'number' && parsed.rate_per_order > 0 ? parsed.rate_per_order : 3.00,
                            currency: parsed.currency || 'INR',
                            surge_rate: Number(parsed.surge_rate) || 0.00,
                            night_surcharge: Number(parsed.night_surcharge) || 0.00,
                            daily_bonus_threshold: Number(parsed.daily_bonus_threshold) || 20,
                            daily_bonus_amount: Number(parsed.daily_bonus_amount) !== undefined ? Number(parsed.daily_bonus_amount) : 20.00,
                            base_payout_rule: parsed.base_payout_rule || 'per_delivered_order',
                            stats_start_timestamp: parsed.stats_start_timestamp || null,
                            updated_at: parsed.updated_at || new Date().toISOString(),
                            updated_by: parsed.updated_by || 'Owner'
                        };
                        _deliverySettingsLastFetch = now;
                        return _memoryDeliverySettings;
                    }
                } catch (parseErr) { }
            }
        }
    } catch (e) {
        console.warn('[Delivery Settings Supabase Fetch Note]:', e.message);
    }

    const fallback = getDeliveryPricingSettings();
    _deliverySettingsLastFetch = now;
    return fallback;
}

async function saveDeliveryPricingSettingsAsync(newSettings) {
    const current = await getDeliveryPricingSettingsAsync(true);
    const updated = {
        ...current,
        ...newSettings,
        rate_per_order: Math.max(0.50, Number(newSettings.rate_per_order !== undefined ? newSettings.rate_per_order : current.rate_per_order)),
        daily_bonus_threshold: Math.max(1, Number(newSettings.daily_bonus_threshold !== undefined ? newSettings.daily_bonus_threshold : current.daily_bonus_threshold)),
        daily_bonus_amount: Math.max(0, Number(newSettings.daily_bonus_amount !== undefined ? newSettings.daily_bonus_amount : current.daily_bonus_amount)),
        stats_start_timestamp: newSettings.stats_start_timestamp !== undefined ? newSettings.stats_start_timestamp : current.stats_start_timestamp,
        updated_at: new Date().toISOString(),
        updated_by: newSettings.updated_by || current.updated_by || 'Owner'
    };
    _memoryDeliverySettings = updated;
    _deliverySettingsLastFetch = Date.now();

    // 1. Authoritative persistence: Supabase app_availability table
    try {
        const supabase = getSupabaseClient();
        if (supabase) {
            await supabase
                .from('app_availability')
                .upsert([{
                    id: 'delivery_pricing_config',
                    is_locked: false,
                    lock_type: 'DELIVERY_PRICING',
                    message: JSON.stringify(updated),
                    updated_at: updated.updated_at
                }]);
        }
    } catch (dbErr) {
        console.warn('[Delivery Settings Supabase Save Warning]:', dbErr.message);
    }

    // 2. Local file & /tmp persistence for serverless/local resilience
    try {
        const dir = path.dirname(DELIVERY_SETTINGS_PATH);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(DELIVERY_SETTINGS_PATH, JSON.stringify(updated, null, 2), 'utf8');
    } catch (writeErr) {
        try {
            fs.writeFileSync(TMP_DELIVERY_SETTINGS_PATH, JSON.stringify(updated, null, 2), 'utf8');
        } catch (tmpErr) {
            console.warn('[Delivery Settings] Fallback write to /tmp failed, kept in memory:', tmpErr.message);
        }
    }
    return updated;
}

function saveDeliveryPricingSettings(newSettings) {
    const current = getDeliveryPricingSettings();
    const updated = {
        ...current,
        ...newSettings,
        rate_per_order: Math.max(0.50, Number(newSettings.rate_per_order !== undefined ? newSettings.rate_per_order : current.rate_per_order)),
        daily_bonus_threshold: Math.max(1, Number(newSettings.daily_bonus_threshold !== undefined ? newSettings.daily_bonus_threshold : current.daily_bonus_threshold)),
        daily_bonus_amount: Math.max(0, Number(newSettings.daily_bonus_amount !== undefined ? newSettings.daily_bonus_amount : current.daily_bonus_amount)),
        stats_start_timestamp: newSettings.stats_start_timestamp !== undefined ? newSettings.stats_start_timestamp : current.stats_start_timestamp,
        updated_at: new Date().toISOString(),
        updated_by: newSettings.updated_by || current.updated_by || 'Owner'
    };
    _memoryDeliverySettings = updated;
    _deliverySettingsLastFetch = Date.now();

    // Async push to Supabase in background
    try {
        const supabase = getSupabaseClient();
        if (supabase) {
            supabase
                .from('app_availability')
                .upsert([{
                    id: 'delivery_pricing_config',
                    is_locked: false,
                    lock_type: 'DELIVERY_PRICING',
                    message: JSON.stringify(updated),
                    updated_at: updated.updated_at
                }]).then(() => { }).catch(e => console.warn('[Delivery Settings Sync Warning]:', e.message));
        }
    } catch (e) { }

    try {
        const dir = path.dirname(DELIVERY_SETTINGS_PATH);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(DELIVERY_SETTINGS_PATH, JSON.stringify(updated, null, 2), 'utf8');
    } catch (writeErr) {
        try {
            fs.writeFileSync(TMP_DELIVERY_SETTINGS_PATH, JSON.stringify(updated, null, 2), 'utf8');
        } catch (tmpErr) { }
    }
    return updated;
}

const ACTIVE_STATUSES = ['Order Placed', 'Order Confirmed', 'Preparing', 'Out for Delivery', 'pending', 'confirmed', 'accepted', 'packed', 'en_route'];

// Resolve authentic customer display name (extracts email username or phone if full name is missing)
function resolveOrderCustomerName(order, user) {
    const rawName = order?.customer_name || user?.name;
    if (rawName && typeof rawName === 'string') {
        const trimmed = rawName.trim();
        const lower = trimmed.toLowerCase();
        if (trimmed.length > 1 &&
            !lower.startsWith('user_') &&
            !lower.startsWith('order_') &&
            !lower.startsWith('guest_') &&
            lower !== 'customer' &&
            lower !== 'student' &&
            lower !== 'campus student' &&
            lower !== 'campus resident' &&
            lower !== 'lpu student' &&
            lower !== 'anonymous' &&
            lower !== 'legacy order') {
            return trimmed;
        }
    }

    const email = (order?.customer_email && !order.customer_email.endsWith('@lpu.in')) ? order.customer_email : (user?.email || order?.customer_email || '');
    if (email && typeof email === 'string' && email.includes('@')) {
        const emailPrefix = email.split('@')[0].trim();
        if (emailPrefix && !emailPrefix.toLowerCase().startsWith('user_')) {
            const formatted = emailPrefix.replace(/[._-]/g, ' ').split(' ')
                .filter(Boolean)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ');
            if (formatted.length > 0) return formatted;
        }
    }

    const phone = order?.customer_phone || user?.phone;
    if (phone && typeof phone === 'string' && phone.replace(/\D/g, '').length >= 10) {
        return `Student (+91 ${phone.replace(/\D/g, '').slice(-10)})`;
    }

    if (email && typeof email === 'string' && email.includes('@')) {
        return email.split('@')[0];
    }

    const uid = order?.user_id || user?.id;
    if (uid && typeof uid === 'string') {
        return `Student (${uid.replace('user_', '').slice(0, 8).toUpperCase()})`;
    }

    return 'Student';
}

// Memory fallback caches to protect against transient gateway or Supabase sleep stalls
let fallbackOrdersCache = [];
let fallbackAnalyticsByScope = {};

try {
    const ordersSnapPath = path.join(__dirname, '..', 'data', 'orders_snapshot.json');
    if (fs.existsSync(ordersSnapPath)) {
        fallbackOrdersCache = JSON.parse(fs.readFileSync(ordersSnapPath, 'utf8'));
    }
} catch (e) {
    console.warn('[Orders Snapshot Load Note]:', e.message);
}

try {
    const prodsSnapPath = path.join(__dirname, '..', 'data', 'products_snapshot.json');
    let seedProducts = [];
    if (fs.existsSync(prodsSnapPath)) {
        seedProducts = JSON.parse(fs.readFileSync(prodsSnapPath, 'utf8'));
    }
    const delivered = fallbackOrdersCache.filter(o => ['Delivered', 'delivered'].includes(o.status));
    fallbackAnalyticsByScope = {
        all: {
            metrics: {
                totalProducts: seedProducts.length || 0,
                totalStock: seedProducts.reduce((s, p) => s + (p.stock_left || 0), 0) || 0,
                lowStockCount: seedProducts.filter(p => p.stock_left > 0 && p.stock_left <= 4).length,
                outOfStockCount: seedProducts.filter(p => !p.in_stock || p.stock_left === 0).length,
                totalOrdersCount: fallbackOrdersCache.length || 0,
                pendingOrdersCount: fallbackOrdersCache.filter(o => ACTIVE_STATUSES.includes(o.status)).length || 0,
                deliveredOrdersCount: delivered.length || 0
            },
            lowStockItems: seedProducts.filter(p => p.stock_left > 0 && p.stock_left <= 4).slice(0, 5),
            topProducts: []
        }
    };
} catch (e) { }

function withTimeout(promise, ms = 6000, fallback = null) {
    let timer = null;
    const timeoutPromise = new Promise((resolve) => {
        timer = setTimeout(() => {
            console.warn(`[Supabase Query Timeout]: Exceeded ${ms}ms limit, using fallback.`);
            resolve(fallback);
        }, ms);
    });

    return Promise.race([
        Promise.resolve(promise).finally(() => {
            if (timer) clearTimeout(timer);
        }),
        timeoutPromise
    ]);
}

// ===== ADMIN ROUTES (must be before /:userId catch-all) =====

// POST /api/orders/admin/invalidate-cache (Admin manual refresh cache burst)
router.post('/admin/invalidate-cache', requireAdmin, requireRole('owner', 'store_manager'), (req, res) => {
    fallbackAnalyticsByScope = {};
    cache.invalidateOrders();
    res.json({ success: true, message: 'Orders and analytics cache invalidated.' });
});

function isCookOnlyOrdersCaller(admin) {
    if (!admin || admin.is_owner) return false;
    if (!admin || admin.is_owner || admin.isOwner) return false;
    const roles = Array.isArray(admin.roles) ? admin.roles : [];
    const hasBroaderRole = roles.some(r => ['owner', 'store_manager', 'delivery_person', 'inventory_manager'].includes(r));
    return !hasBroaderRole && roles.some(r => ['cook', 'food_department', 'food'].includes(r));
}

// GET /api/orders/admin/all (All orders for admin dashboard)
router.get('/admin/all', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person', 'cook'), async (req, res) => {
    const isOwner = Boolean(req.admin && req.admin.is_owner);
    let hostelId = req.query.hostel_id || req.query.hostel || null;
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');

        // Store Managers / Staff strict hostel scoping
        let isAllAssigned = false;
        if (!isOwner) {
            const reqHostel = req.query.hostel_id || req.query.hostel;
            if (reqHostel && reqHostel !== 'all' && reqHostel !== 'ALL') {
                if (req.admin?.canAccessHostel && req.admin.canAccessHostel(reqHostel)) {
                    hostelId = reqHostel;
                } else {
                    return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: You do not have access to view orders for this hostel.' });
                }
            } else {
                // If 'all' or omitted, query and return orders for ALL of the admin's assigned hostels!
                const assignedList = req.admin?.assigned_hostels || [];
                if (assignedList.length === 1) {
                    hostelId = assignedList[0];
                } else if (assignedList.length > 1) {
                    isAllAssigned = true;
                    hostelId = 'ALL';
                } else {
                    hostelId = req.admin?.assigned_hostel_id || null;
                }
            }
            if (!hostelId) {
                return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: No hostel assigned to your administrator account.' });
            }
        }

        const forceFresh = req.query.force === 'true' || Boolean(req.query._t);
        const cacheKey = `orders:admin:all:${isOwner ? (hostelId || 'all') : (isAllAssigned ? ('user_' + req.admin.id) : hostelId)}`;
        if (forceFresh) {
            cache.delete(cacheKey);
        }

        let sqlQueriedSuccessfully = false;
        const payload = await cache.wrap(cacheKey, async () => {
            const supabase = getSupabaseClient();
            if (!supabase) {
                throw new Error('PostgreSQL client unavailable');
            }

            // 1. Direct query with selective column projection (including SQL food/status columns) & 42703 fallback
            const baseOrderCols = 'id, user_id, status, subtotal, delivery_fee, platform_fee, tax, total, payment_method, payment_status, rider_name, rider_lat, rider_lng, delivery_address, created_at, customer_name, customer_phone, customer_email, hostel_id';
            const extendedOrderCols = `${baseOrderCols}, is_food_order, food_status, cook_id, cook_name, cook_acceptance_status, cook_accepted_at, cook_rejected_by, cook_rejection_reason, cook_rejected_at, rejected_cooks, prep_time_minutes, special_instructions, recommendations, status_history, refund_amount`;

            const runAdminOrdersQuery = async (cols) => {
                let q = supabase.from('orders').select(cols);
                if (hostelId && hostelId !== 'all' && hostelId !== 'ALL' && cols.includes('hostel_id')) {
                    try { q = q.eq('hostel_id', hostelId); } catch (e) { }
                }
                q = q.order('created_at', { ascending: false });
                return await withTimeout(q, 15000, { data: null, error: new Error('Timeout') });
            };

            let ordersRes = await runAdminOrdersQuery(extendedOrderCols);
            let orders = ordersRes?.data;

            if (ordersRes?.error && (ordersRes.error.code === '42703' || /column .* does not exist/i.test(ordersRes.error.message || ''))) {
                ordersRes = await runAdminOrdersQuery(baseOrderCols);
                orders = ordersRes?.data;
            }

            if (ordersRes?.error && ordersRes.error.message && (ordersRes.error.message.includes('hostel_id') || ordersRes.error.code === '42703')) {
                // Fallback query if column hostel_id is not yet in PostgREST schema cache
                const legacyCols = 'id, user_id, status, subtotal, delivery_fee, platform_fee, tax, total, payment_method, payment_status, rider_name, rider_lat, rider_lng, delivery_address, created_at, customer_name, customer_phone, customer_email';
                ordersRes = await runAdminOrdersQuery(legacyCols);
                orders = ordersRes?.data;
            }

            if (ordersRes?.error) {
                throw new Error(ordersRes.error.message || 'Failed to query orders from Supabase');
            }

            sqlQueriedSuccessfully = true;

            if (!orders || orders.length === 0) {
                return { orders: [], sqlAuthoritative: true };
            }

            // 2. Single batch lookup for distinct customer IDs in parallel
            const userIds = [...new Set(orders.map(o => o.user_id).filter(Boolean))];
            let userMap = new Map();

            if (userIds.length > 0) {
                try {
                    const usersRes = await withTimeout(
                        supabase.from('users').select('id, name, phone, email').in('id', userIds),
                        8000,
                        { data: null }
                    );
                    if (usersRes?.data) {
                        usersRes.data.forEach(u => userMap.set(u.id, u));
                    }
                } catch (uErr) {
                    console.warn('[Admin Users Batch Lookup Note]:', uErr.message);
                }
            }

            const foodOrderService = require('../services/foodOrderService');
            const [foodMeta, orderNotes] = await Promise.all([
                foodOrderService.syncFoodMetaFromCloud(true).catch(() => ({})),
                (typeof supabaseDb.orders.loadOrderNotesCloud === 'function' ? supabaseDb.orders.loadOrderNotesCloud(true) : Promise.resolve({})).catch(() => ({}))
            ]);

            // Food Orders Batch Detection from order_items (uses lightweight 5-min cached food product index)
            const foodOrdersMap = new Map();
            try {
                const foodProductList = await cache.wrap('products:food_index', async () => {
                    const { data: prods } = await supabase
                        .from('products')
                        .select('id, name, category, subcategory, tags, image_url');
                    return (prods || []).filter(p => foodOrderService.isFoodProduct(p));
                }, 300000);
                const foodProductMap = new Map((foodProductList || []).map(p => [p.id, p]));
                const foodProductIds = Array.from(foodProductMap.keys());
                if (foodProductIds.length > 0) {
                    const { data: foodItems } = await withTimeout(
                        supabase.from('order_items').select('order_id, product_id, quantity, unit_price').in('product_id', foodProductIds),
                        8000,
                        { data: null }
                    );
                    if (foodItems && Array.isArray(foodItems)) {
                        foodItems.forEach(fi => {
                            const p = foodProductMap.get(fi.product_id);
                            if (!foodOrdersMap.has(fi.order_id)) {
                                foodOrdersMap.set(fi.order_id, []);
                            }
                            foodOrdersMap.get(fi.order_id).push({
                                id: fi.product_id,
                                name: p?.name || "Quick's Instant Food",
                                quantity: Number(fi.quantity) || 1,
                                price: Number(fi.unit_price) || 0,
                                line_total: (Number(fi.quantity) || 1) * (Number(fi.unit_price) || 0),
                                image_url: p?.image_url || ''
                            });
                        });
                    }
                }
            } catch (fErr) {
                console.warn('[Admin Orders Food Detection Note]:', fErr.message);
            }

            // 3. Fast in-memory assembly with Takeaway & Order Mode snapshot resolution
            const orderSnapshots = supabaseDb.orders.getAllOrderSnapshots();
            let enriched = orders.map(order => {
                const user = userMap.get(order.user_id);
                const customerName = resolveOrderCustomerName(order, user);
                const customerPhone = order.customer_phone || user?.phone || '';
                const customerEmail = (order.customer_email && !order.customer_email.endsWith('@lpu.in')) ? order.customer_email : (user?.email || order.customer_email || '');
                const deliveryInfo = supabaseDb.orders.parseDeliveryMeta(order.rider_name);
                const hId = extractHostelId(order);
                const meta = (foodMeta && (foodMeta[order.id] || foodMeta[order.id?.replace(/^order_/, '')])) || null;
                const dbFoodItems = foodOrdersMap.get(order.id) || [];
                const hasGenuineFoodMeta = Boolean(meta && Array.isArray(meta.food_items) && meta.food_items.length > 0);
                const isFood = Boolean(hasGenuineFoodMeta || dbFoodItems.length > 0 || order.is_food_order === true);
                const resolvedFoodItems = hasGenuineFoodMeta ? meta.food_items : dbFoodItems;
                const itemSummary = resolvedFoodItems.length > 0
                    ? resolvedFoodItems.map(i => `${i.name} (x${i.quantity})`).join(', ')
                    : (order.delivery_address || 'Campus items');

                const snap = orderSnapshots[order.id] || null;
                const isTakeaway = snap?.order_mode === 'TAKEAWAY' || /\[takeaway\]/i.test(order.delivery_address || '');

                const { special_instructions: resolvedInstructions, recommendations: resolvedRecommendations } = resolveOrderTextNotes(order, meta, orderNotes, snap);
                const resolvedFoodStatus = order.food_status || meta?.food_status || meta?.status || (isFood ? foodOrderService.normalizeFoodStatus(order.status) : null);

                return {
                    id: order.id,
                    hostel_id: hId,
                    user_id: order.user_id,
                    // Supabase public.orders is the authoritative source of order status
                    status: order.status || 'Order Placed',
                    order_mode: isTakeaway ? 'TAKEAWAY' : 'DELIVERY',
                    subtotal: order.subtotal || 0,
                    delivery_fee: isTakeaway ? 0 : (order.delivery_fee || 0),
                    platform_fee: order.platform_fee || 0,
                    takeaway_fee: snap?.takeaway_fee !== undefined ? snap.takeaway_fee : (isTakeaway ? (order.delivery_fee || 2) : 0),
                    tax: order.tax || 0,
                    total: order.total || 0,
                    payment_method: order.payment_method || 'Pay on Delivery',
                    payment_status: order.payment_status || 'pending',
                    rider_name: isTakeaway ? 'Store Counter (Self Pickup)' : (deliveryInfo.assigned_to_name || (deliveryInfo.is_claimed ? 'Assigned Rider' : 'Unassigned')),
                    delivery_assignment: deliveryInfo,
                    rider_lat: order.rider_lat || 31.2560,
                    rider_lng: order.rider_lng || 75.7030,
                    delivery_address: order.delivery_address || 'BH13 Hostels',
                    pickup_store_name: snap?.pickup_store_name || null,
                    pickup_address: snap?.pickup_address || null,
                    pickup_contact: snap?.pickup_contact || null,
                    pickup_maps_url: snap?.pickup_maps_url || null,
                    pickup_hours: snap?.pickup_hours || null,
                    created_at: order.created_at,
                    customer_name: customerName,
                    customer_phone: customerPhone,
                    customer_email: customerEmail,
                    item_summary: itemSummary,
                    items: resolvedFoodItems,
                    food_items: resolvedFoodItems,
                    is_food_order: isFood,
                    special_instructions: resolvedInstructions,
                    instructions: resolvedInstructions,
                    recommendations: resolvedRecommendations,
                    estimated_delivery_mins: isFood ? (Number(order.prep_time_minutes || meta?.prep_time_minutes) || 11) : 5,
                    prep_time_minutes: isFood ? (Number(order.prep_time_minutes || meta?.prep_time_minutes) || 15) : null,
                    cook_name: order.cook_name || meta?.cook_name || (isFood ? 'Pending Assignment' : null),
                    cook_id: order.cook_id || meta?.cook_id || null,
                    food_status: resolvedFoodStatus,
                    cook_acceptance_status: order.cook_acceptance_status || meta?.cook_acceptance_status || (isFood ? resolvedFoodStatus : null),
                    cook_accepted_at: order.cook_accepted_at || meta?.cook_accepted_at || null,
                    last_rejected_by_cook_name: order.cook_rejected_by || meta?.last_rejected_by_cook_name || null,
                    last_rejection_reason: order.cook_rejection_reason || meta?.last_rejection_reason || '',
                    last_rejected_at: order.cook_rejected_at || meta?.last_rejected_at || null,
                    rejected_cooks: Array.isArray(order.rejected_cooks) && order.rejected_cooks.length > 0 ? order.rejected_cooks : (meta?.rejected_cooks || []),
                    status_history: Array.isArray(order.status_history) && order.status_history.length > 0 ? order.status_history : (meta?.status_history || []),
                    refund_amount: Number(order.refund_amount ?? meta?.refund_amount ?? 0)
                };
            });

            // Only include standalone foodMeta orders when Supabase SQL client is offline (prevents resurrecting SQL-deleted orders)
            const existingIds = new Set(enriched.map(o => String(o.id)));
            if (!sqlQueriedSuccessfully && foodMeta) {
                for (const [metaId, m] of Object.entries(foodMeta)) {
                    if (!m || !Array.isArray(m.food_items) || m.food_items.length === 0) continue;
                    const oid = m.order_id || metaId;
                    if (!existingIds.has(oid)) {
                        enriched.unshift({
                            id: oid,
                            hostel_id: m.hostel_id || 'BH-13',
                            user_id: m.customer_phone || 'guest',
                            status: m.status || 'Cooking',
                            subtotal: m.total_amount || 0,
                            delivery_fee: 0,
                            platform_fee: 0,
                            tax: 0,
                            total: m.total_amount || 0,
                            payment_method: m.payment_method || 'UPI',
                            payment_status: m.payment_status || 'paid',
                            rider_name: 'Campus Kitchen Express',
                            delivery_assignment: {},
                            rider_lat: 31.2560,
                            rider_lng: 75.7030,
                            delivery_address: m.delivery_address || `[${m.hostel_id || 'BH-13'}] Room ${m.room_number || ''}`,
                            created_at: m.created_at || m.order_date,
                            customer_name: m.customer_name || 'Campus Student',
                            customer_phone: m.customer_phone || '',
                            customer_email: m.customer_email || '',
                            item_summary: (m.food_items || []).map(i => `${i.name} (x${i.quantity})`).join(', ') || "Quick's Instant Food",
                            items: m.food_items || [],
                            is_food_order: true,
                            special_instructions: m.special_instructions || m.instructions || '',
                            instructions: m.special_instructions || m.instructions || '',
                            recommendations: m.recommendations || m.customer_recommendations || '',
                            estimated_delivery_mins: 11,
                            cook_name: m.cook_name || null,
                            cook_id: m.cook_id || null,
                            food_status: m.food_status || m.status || 'Pending Cook Acceptance',
                            cook_acceptance_status: m.cook_acceptance_status || m.food_status || m.status || 'Pending Cook Acceptance',
                            last_rejected_by_cook_name: m.last_rejected_by_cook_name || null,
                            last_rejection_reason: m.last_rejection_reason || ''
                        });
                        existingIds.add(oid);
                    }
                }
            }

            // Filter by target hostel if specified, or by admin's assigned hostels
            if (hostelId && hostelId !== 'all' && hostelId !== 'ALL') {
                const normTarget = normalizeHostelId(hostelId);
                enriched = enriched.filter(o => matchHostel(o.hostel_id, normTarget));
            } else if (!isOwner && req.admin?.canAccessHostel) {
                enriched = enriched.filter(o => req.admin.canAccessHostel(o.hostel_id));
            }

            return { orders: enriched, sqlAuthoritative: sqlQueriedSuccessfully };
        }, 0); // Authoritative DB read (coelesce in-flight calls only; zero stale cross-lambda cache)

        let resultOrders = payload?.orders || [];
        if (!payload?.sqlAuthoritative && hostelId && hostelId !== 'all' && (!resultOrders || resultOrders.length === 0) && Array.isArray(fallbackOrdersCache)) {
            const normTarget = normalizeHostelId(hostelId);
            resultOrders = fallbackOrdersCache.filter(o => matchHostel(extractHostelId(o), normTarget));
        }
        if (isCookOnlyOrdersCaller(req.admin)) {
            resultOrders = resultOrders.filter(o => o.cook_id === req.admin.id);
        }

        res.json({ orders: resultOrders, hostel_id: hostelId || 'all' });
    } catch (err) {
        console.error('[Admin Orders Error]:', err.message);
        let safeOrders = fallbackOrdersCache || [];
        if (hostelId && hostelId !== 'all' && hostelId !== 'ALL') {
            const normTarget = normalizeHostelId(hostelId);
            safeOrders = safeOrders.filter(o => matchHostel(extractHostelId(o), normTarget));
        } else if (!isOwner && req.admin?.canAccessHostel) {
            safeOrders = safeOrders.filter(o => req.admin.canAccessHostel(extractHostelId(o)));
        }
        if (isCookOnlyOrdersCaller(req.admin)) {
            safeOrders = safeOrders.filter(o => o.cook_id === req.admin.id);
        }
        res.json({ orders: safeOrders, isFallback: true });
    }
});

// GET /api/orders/admin/analytics (Dashboard KPIs & metrics - strictly hostel-scoped for non-owners)
router.get('/admin/analytics', requireAdmin, requireRole('owner', 'store_manager'), async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');

        const isOwner = Boolean(req.admin && req.admin.is_owner);
        let hostelId = req.query.hostel_id || req.query.hostel || null;
        let scopedHostels = null;
        if (!isOwner) {
            const allowedList = getScopedHostelsForOrdersAdmin(req.admin);
            if (allowedList.length === 0) {
                return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: No hostel assigned to view analytics.' });
            }
            const reqHostel = req.query.hostel_id || req.query.hostel;
            if (reqHostel && reqHostel !== 'all' && reqHostel !== 'ALL') {
                if (req.admin?.canAccessHostel && !req.admin.canAccessHostel(reqHostel)) {
                    return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: Access denied to analytics for this hostel.' });
                }
                hostelId = normalizeHostelId(reqHostel);
                scopedHostels = [hostelId];
            } else if (allowedList.length === 1) {
                hostelId = allowedList[0];
                scopedHostels = [hostelId];
            } else {
                hostelId = 'SCOPED_MULTI';
                scopedHostels = allowedList;
            }
        }
        const cleanHostel = (hostelId && hostelId !== 'all' && hostelId !== 'ALL' && hostelId !== 'SCOPED_MULTI') ? hostelId : null;
        const scopeCacheSegment = isOwner ? (cleanHostel || 'all') : `scope_${scopedHostels.slice().sort().join('_')}`;
        const cacheKey = `analytics:admin:summary:${scopeCacheSegment}`;

        const forceFresh = req.query.force === 'true' || Boolean(req.query._t);
        if (forceFresh) {
            cache.delete(cacheKey);
        }

        const payload = await cache.wrap(cacheKey, async () => {
            const supabase = getSupabaseClient();

            const productsPromise = cleanHostel
                ? supabaseDb.products.getAll({ hostel_id: cleanHostel })
                : (scopedHostels && scopedHostels.length > 0
                    ? Promise.all(scopedHostels.map(h => supabaseDb.products.getAll({ hostel_id: h }))).then(lists => {
                        const byId = new Map();
                        lists.flat().forEach(p => { if (p && !p.deleted && !byId.has(p.id)) byId.set(p.id, p); });
                        return Array.from(byId.values());
                    })
                    : supabaseDb.products.getAll({}));

            // Run independent queries concurrently
            const ordersPromise = supabase
                ? supabase.from('orders').select('id, status, total, delivery_address, hostel_id, created_at').order('created_at', { ascending: false })
                : supabaseDb.orders.getAllOrders().then(list => ({ data: Array.isArray(list) ? list : [] }));
            const topItemsPromise = supabase
                ? supabase.from('order_items').select('order_id, product_id, quantity, unit_price')
                : Promise.resolve({ data: [] });

            const queryPromise = Promise.all([
                ordersPromise,
                productsPromise,
                topItemsPromise
            ]);

            const [ordersRes, productsRes, topItemsRes] = await withTimeout(queryPromise, 15000, [
                { data: null },
                [],
                { data: null }
            ]);

            let orders = ordersRes?.data || [];
            if (cleanHostel) {
                const normTarget = normalizeHostelId(cleanHostel);
                orders = orders.filter(o => matchHostel(extractHostelId(o), normTarget));
            } else if (scopedHostels && scopedHostels.length > 0) {
                orders = orders.filter(o => scopedHostels.some(h => matchHostel(extractHostelId(o), h)));
            }

            const rawProducts = Array.isArray(productsRes) ? productsRes : (productsRes?.data || []);

            const products = rawProducts.map(p => {
                if (p.stock_left !== undefined) {
                    return p;
                }
                const match = (p.tags || '').match(/stock:(\d+)/);
                const stock_left = match ? parseInt(match[1], 10) : (p.in_stock ? 50 : 0);
                return { ...p, stock_left };
            });

            if (orders.length === 0 && products.length === 0) {
                return {
                    metrics: {
                        totalProducts: 0,
                        totalStock: 0,
                        lowStockCount: 0,
                        outOfStockCount: 0,
                        totalOrdersCount: 0,
                        pendingOrdersCount: 0,
                        deliveredOrdersCount: 0
                    },
                    lowStockItems: [],
                    topProducts: [],
                    hostel_id: cleanHostel || 'all'
                };
            }

            const productMap = new Map();
            products.forEach(p => productMap.set(p.id, p));

            const deliveredOrders = orders.filter(o => financialEngine.isDelivered(o.status));
            const deliveredOrderIds = new Set(deliveredOrders.map(o => o.id));
            const pendingOrders = orders.filter(o => financialEngine.isPending(o.status));

            const totalStock = products.reduce((sum, p) => sum + (p.stock_left || 0), 0);
            const lowStockProducts = products.filter(p => p.stock_left > 0 && p.stock_left <= 4);
            const outOfStockProducts = products.filter(p => !p.in_stock || p.stock_left === 0);

            // Aggregate top selling items strictly from delivered orders
            const productSales = {};
            (topItemsRes?.data || []).forEach(item => {
                if (!deliveredOrderIds.has(item.order_id)) return;

                const pid = item.product_id;
                if (!pid) return;

                const prod = productMap.get(pid);
                if (!productSales[pid]) {
                    productSales[pid] = {
                        name: prod?.name || 'Campus Item',
                        category: prod?.category || 'General',
                        image_url: prod?.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60',
                        total_sold: 0
                    };
                }
                productSales[pid].total_sold += item.quantity || 1;
            });

            const topProducts = Object.values(productSales)
                .sort((a, b) => b.total_sold - a.total_sold)
                .slice(0, 10);

            const result = {
                metrics: {
                    totalProducts: products.length,
                    totalStock: totalStock,
                    lowStockCount: lowStockProducts.length,
                    outOfStockCount: outOfStockProducts.length,
                    totalOrdersCount: orders.length,
                    pendingOrdersCount: pendingOrders.length,
                    deliveredOrdersCount: deliveredOrders.length
                },
                lowStockItems: lowStockProducts.slice(0, 10),
                topProducts,
                hostel_id: cleanHostel || 'all'
            };

            if (isOwner && !cleanHostel) {
                fallbackAnalyticsCache = result;
            }
            fallbackAnalyticsByScope[scopeCacheSegment] = result;
            return result;
        }, forceFresh ? 0 : 5000); // Short analytics micro-cache bypassed by force=true or invalidated on mutations

        const scopedFallback = fallbackAnalyticsByScope[scopeCacheSegment] || (isOwner ? fallbackAnalyticsByScope.all : null) || { metrics: {} };
        res.json({
            ...(payload || scopedFallback),
            hostel_id: cleanHostel || 'all'
        });
    } catch (err) {
        console.error('[Admin Analytics Error]:', err.message);
        const scopedFallback = fallbackAnalyticsByScope[typeof scopeCacheSegment === 'string' ? scopeCacheSegment : ''] || { metrics: {} };
        res.json(scopedFallback);
    }
});

function sanitizeCustomerRecord(u) {
    if (!u || typeof u !== 'object') return u;
    const { password_hash, password, verification_code, ...safe } = u;
    return safe;
}

function getScopedHostelsForOrdersAdmin(admin) {
    if (!admin) return [];
    const list = [];
    if (Array.isArray(admin.assigned_hostels)) list.push(...admin.assigned_hostels);
    if (Array.isArray(admin.assignedHostels)) list.push(...admin.assignedHostels);
    if (admin.assigned_hostel_id) list.push(admin.assigned_hostel_id);
    if (admin.assignedHostelId) list.push(admin.assignedHostelId);
    return Array.from(new Set(list.map(h => normalizeHostelId(h)).filter(Boolean)));
}

function canAdminAccessOrder(admin, order) {
    if (!admin || !order) return false;
    if (admin.is_owner || admin.isOwner || (Array.isArray(admin.roles) && admin.roles.includes('owner')) || admin.role === 'owner') {
        return true;
    }
    const hId = extractHostelId(order);
    const hostelAllowed = (typeof admin.canAccessHostel === 'function')
        ? Boolean(admin.canAccessHostel(hId))
        : getScopedHostelsForOrdersAdmin(admin).some(h => matchHostel(h, hId));
    if (!hostelAllowed) return false;
    if (isCookOnlyOrdersCaller(admin)) {
        const actorId = admin.id || admin.userId;
        return Boolean(order.cook_id && actorId && order.cook_id === actorId);
    }
    return true;
}

// GET /api/orders/admin/customers (Customers list with aggregated metrics - Owner & Store Manager only, hostel-scoped)
router.get('/admin/customers', requireAdmin, requireRole('owner', 'store_manager'), async (req, res) => {
    try {
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        const allowedHostels = getScopedHostelsForOrdersAdmin(req.admin);
        const scopeKey = isOwner ? 'OWNER' : (allowedHostels.sort().join(',') || 'NONE');

        const payload = await cache.wrap(`orders:admin:customers:${scopeKey}`, async () => {
            let enrichedCustomers = (await supabaseDb.users.getAllCustomersWithMetrics() || []).map(sanitizeCustomerRecord);
            if (!isOwner) {
                if (allowedHostels.length === 0) {
                    enrichedCustomers = [];
                } else {
                    const orders = await supabaseDb.orders.getAllOrders({ includeItems: false }).catch(() => []);
                    const allowedCustomerIds = new Set();
                    for (const o of (orders || [])) {
                        if (canAdminAccessOrder(req.admin, o) && o.user_id) {
                            allowedCustomerIds.add(String(o.user_id));
                        }
                    }
                    enrichedCustomers = enrichedCustomers.filter(c => allowedCustomerIds.has(String(c.id)));
                }
            }
            return { customers: enrichedCustomers };
        }, 10000);

        res.json(payload);
    } catch (err) {
        console.error('[Admin Customers Error]:', err.message);
        res.status(500).json({ error: 'Failed to load customers.' });
    }
});


// GET /api/orders/admin/detail/:orderId (Order detail for drawer)
router.get('/admin/detail/:orderId', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person', 'cook'), async (req, res) => {
    const { orderId } = req.params;
    try {
        const order = await supabaseDb.orders.getOrderById(orderId);
        if (!order) return res.status(404).json({ error: 'Order not found' });

        // Strictly enforce hostel isolation for all non-owners (even if assigned_hostel_id is null)
        if (!canAdminAccessOrder(req.admin, order)) {
            return res.status(403).json({ error: 'Forbidden: You do not have access to orders from other hostels.' });
        }
        if (isCookOnlyOrdersCaller(req.admin) && order.cook_id !== req.admin.id) {
            return res.status(403).json({ error: 'Forbidden: Cooks may only view assigned kitchen orders.' });
        }

        // Enrich with customer info
        let user = null;
        if (order.user_id) {
            try {
                user = await supabaseDb.users.getById(order.user_id);
            } catch (uErr) { }
        }

        const customerName = resolveOrderCustomerName(order, user);
        const customerPhone = order.customer_phone || user?.phone || '';
        const customerEmail = (order.customer_email && !order.customer_email.endsWith('@lpu.in')) ? order.customer_email : (user?.email || order.customer_email || '');
        const deliveryAddress = order.delivery_address || 'Not provided';
        // Preserve existing delivery_assignment already parsed by getOrderById to avoid wiping assigned_to
        const deliveryInfo = (order.delivery_assignment && (order.delivery_assignment.assigned_to || order.delivery_assignment.assigned_to_name))
            ? order.delivery_assignment
            : supabaseDb.orders.parseDeliveryMeta(order.rider_name);

        const enrichedItems = (order.items || []).map(i => ({
            ...i,
            name: i.products?.name || i.name || 'Campus Item',
            image_url: i.products?.image_url || i.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60',
            unit_price: Number(i.unit_price || i.price || i.products?.price || 0),
            quantity: Number(i.quantity) || 1
        }));

        let foodMetaRecord = null;
        let orderNotes = {};
        try {
            const forceNotes = req.query.force === 'true';
            const [foodMeta, notes] = await Promise.all([
                foodOrderService.syncFoodMetaFromCloud(forceNotes).catch(() => ({})),
                (typeof supabaseDb.orders.loadOrderNotesCloud === 'function' ? supabaseDb.orders.loadOrderNotesCloud(forceNotes) : Promise.resolve({})).catch(() => ({}))
            ]);
            foodMetaRecord = (foodMeta && (foodMeta[order.id] || foodMeta[order.id?.replace(/^order_/, '')])) || null;
            orderNotes = notes || {};
        } catch (e) { }
        const snap = typeof supabaseDb.orders.getOrderSnapshot === 'function' ? supabaseDb.orders.getOrderSnapshot(order.id) : null;
        const isFoodOrder = Boolean(
            (foodMetaRecord && Array.isArray(foodMetaRecord.food_items) && foodMetaRecord.food_items.length > 0) ||
            order.is_food_order === true ||
            enrichedItems.some(it => foodOrderService.isFoodProduct(it))
        );
        const { special_instructions: resolvedInstructions, recommendations: resolvedRecommendations } = resolveOrderTextNotes(order, foodMetaRecord, orderNotes, snap);

        res.json({
            order: {
                ...order,
                customer_name: customerName,
                customer_phone: customerPhone,
                customer_email: customerEmail,
                delivery_address: deliveryAddress,
                rider_name: deliveryInfo.assigned_to_name || (deliveryInfo.is_claimed ? (order.rider_name || 'Assigned') : 'Unassigned'),
                delivery_assignment: deliveryInfo,
                items: enrichedItems,
                is_food_order: isFoodOrder,
                special_instructions: resolvedInstructions,
                instructions: resolvedInstructions,
                recommendations: resolvedRecommendations,
                cook_id: order.cook_id || foodMetaRecord?.cook_id || null,
                cook_name: order.cook_name || foodMetaRecord?.cook_name || (isFoodOrder ? 'Pending Assignment' : null),
                food_status: order.food_status || foodMetaRecord?.food_status || foodMetaRecord?.status || null,
                cook_acceptance_status: order.cook_acceptance_status || foodMetaRecord?.cook_acceptance_status || null,
                cook_accepted_at: order.cook_accepted_at || foodMetaRecord?.cook_accepted_at || null,
                last_rejected_by_cook_name: order.cook_rejected_by || foodMetaRecord?.last_rejected_by_cook_name || null,
                last_rejection_reason: order.cook_rejection_reason || foodMetaRecord?.last_rejection_reason || '',
                last_rejected_at: order.cook_rejected_at || foodMetaRecord?.last_rejected_at || null,
                rejected_cooks: Array.isArray(order.rejected_cooks) && order.rejected_cooks.length > 0 ? order.rejected_cooks : (foodMetaRecord?.rejected_cooks || []),
                status_history: Array.isArray(order.status_history) && order.status_history.length > 0 ? order.status_history : (foodMetaRecord?.status_history || [])
            }
        });
    } catch (err) {
        console.error('[Admin Order Detail Error]:', err.message);
        res.status(500).json({ error: 'Failed to load order details.' });
    }
});

// POST /api/orders/admin/status (Update order status from admin drawer)
router.post('/admin/status', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person', 'cook'), async (req, res) => {
    let { orderId, status, paymentMethod, paymentStatus, paymentCollection } = req.body;
    if (!orderId || !status) {
        return res.status(400).json({ error: 'orderId and status are required' });
    }

    // Verify hostel permission unconditionally for all non-owners (including null assigned_hostel_id)
    const isOwnerOrStoreMgr = Boolean(
        req.admin?.is_owner ||
        (req.admin?.roles || []).includes('owner') ||
        (req.admin?.roles || []).includes('store_manager')
    );
    const isCookCaller = isCookOnlyOrdersCaller(req.admin);

    // Verify order & hostel permission from authoritative database BEFORE any mutation when needed
    const isDelivered = status === 'Delivered' || (status || '').toLowerCase() === 'delivered';
    const needsPreLookup = Boolean(
        !req.admin?.is_owner ||
        isCookCaller ||
        req.body?.refund_amount !== undefined ||
        (isDelivered && !paymentMethod)
    );
    let existingOrder = null;
    if (needsPreLookup) {
        try {
            existingOrder = await supabaseDb.orders.getOrderById(orderId);
        } catch (e) { }
        if (!existingOrder && !getSupabaseClient() && Array.isArray(fallbackOrdersCache)) {
            existingOrder = fallbackOrdersCache.find(x => x.id === orderId) || null;
        }
    }

    const cleanId = String(orderId || '').replace(/^#/, '').trim();
    let foodMeta = {};
    try {
        foodMeta = (typeof foodOrderService?.syncFoodMetaFromCloud === 'function')
            ? await foodOrderService.syncFoodMetaFromCloud(true)
            : ((typeof foodOrderService?.loadFoodMeta === 'function') ? foodOrderService.loadFoodMeta() : {});
    } catch (e) { }
    const foodKey = Object.keys(foodMeta || {}).find(k =>
        k === cleanId ||
        k.toLowerCase() === cleanId.toLowerCase() ||
        k === `order_${cleanId}` ||
        k.toLowerCase() === `order_${cleanId}`.toLowerCase() ||
        cleanId === `order_${k}` ||
        cleanId.toLowerCase() === `order_${k}`.toLowerCase()
    );
    if (!existingOrder && foodKey) {
        existingOrder = foodMeta[foodKey];
    }

    if (!req.admin.is_owner) {
        if (!existingOrder) {
            return res.status(404).json({ success: false, error: 'Order not found or inaccessible for your assigned hostel.' });
        }
        if (!canAdminAccessOrder(req.admin, existingOrder)) {
            return res.status(403).json({ error: 'Forbidden: You do not have permission to modify orders from other hostels.' });
        }
    }

    if (isCookCaller) {
        if (!foodKey && !existingOrder?.is_food_order) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: Cooks may only update assigned food orders.' });
        }
        if (paymentMethod !== undefined || paymentStatus !== undefined || req.body.refund_amount !== undefined) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: Cooks cannot modify payment status or refunds.' });
        }
        if (String(status || '').trim().toLowerCase() === 'cancelled') {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: Cooks cannot cancel orders; use Reject instead.' });
        }
    }

    // Auto-resolve payment collection mode & status if marking as Delivered
    if (isDelivered) {
        if (!paymentMethod) {
            const existingMethod = (existingOrder?.payment_method || '').toLowerCase();
            if (existingMethod.includes('upi')) {
                paymentMethod = 'UPI';
            } else if (existingMethod.includes('both')) {
                paymentMethod = existingOrder.payment_method;
            } else {
                paymentMethod = 'Cash';
            }
        }
        if (!paymentStatus) {
            paymentStatus = 'PAID';
        }
    }

    // Resolve payment collection defaults safely WITHOUT mutating in-memory caches prior to confirmed DB persistence
    let riderName = 'Alex';
    let sanitizedRefund = undefined;
    try {
        const updateOptions = {};
        if (paymentMethod) updateOptions.payment_method = paymentMethod;
        if (paymentStatus) updateOptions.payment_status = paymentStatus;
        if (isOwnerOrStoreMgr && req.body.refund_amount !== undefined && !isNaN(Number(req.body.refund_amount))) {
            const orderTotal = Math.max(0, Number(existingOrder?.total ?? 0));
            const rawRefund = Math.max(0, Number(req.body.refund_amount));
            sanitizedRefund = orderTotal > 0 ? Math.min(rawRefund, orderTotal) : rawRefund;
            updateOptions.refund_amount = sanitizedRefund;
        }

        let updated = null;
        let updatedFoodMeta = null;

        const isDetectedFoodOrder = Boolean(
            foodKey ||
            existingOrder?.is_food_order === true ||
            (Array.isArray(existingOrder?.items) && existingOrder.items.some(it => foodOrderService?.isFoodProduct?.(it)))
        );

        // Enforce food workflow / cook assignment rules FIRST when already identified as a food order
        if (isDetectedFoodOrder && typeof foodOrderService?.updateFoodOrderStatus === 'function') {
            const mappedFoodStatus = foodOrderService.normalizeFoodStatus(status);
            updateOptions.is_food_order = true;
            updateOptions.food_status = mappedFoodStatus;
            const targetFoodKey = foodKey || existingOrder?.id || orderId;
            updatedFoodMeta = await foodOrderService.updateFoodOrderStatus(
                targetFoodKey,
                mappedFoodStatus,
                req.admin?.name || 'Admin',
                req.body.reason || '',
                {
                    fromMainOrderDrawer: true,
                    allowIdempotent: true,
                    skipMainOrderSync: true,
                    suppressBroadcasts: true,
                    overrideMainStatus: status,
                    actor: req.admin,
                    refund_amount: sanitizedRefund
                }
            );
            if (updatedFoodMeta) {
                if (updatedFoodMeta.completed_at !== undefined) updateOptions.completed_at = updatedFoodMeta.completed_at;
                if (updatedFoodMeta.cancelled_at !== undefined) updateOptions.cancelled_at = updatedFoodMeta.cancelled_at;
                if (updatedFoodMeta.cook_acceptance_status !== undefined) updateOptions.cook_acceptance_status = updatedFoodMeta.cook_acceptance_status;
                if (Array.isArray(updatedFoodMeta.status_history)) updateOptions.status_history = updatedFoodMeta.status_history;
            }
        }
        updated = await supabaseDb.orders.updateStatus(orderId, status, updateOptions);

        // Sync lazy DB-only food orders (not yet in foodMeta) after confirmed SQL update
        if (!updatedFoodMeta && updated && typeof foodOrderService?.updateFoodOrderStatus === 'function') {
            try {
                const mappedPost = foodOrderService.normalizeFoodStatus(status);
                updatedFoodMeta = await foodOrderService.updateFoodOrderStatus(
                    updated.id || orderId,
                    mappedPost,
                    req.admin?.name || 'Admin',
                    req.body.reason || '',
                    {
                        fromMainOrderDrawer: true,
                        allowIdempotent: true,
                        skipMainOrderSync: false,
                        suppressBroadcasts: true,
                        overrideMainStatus: status,
                        actor: req.admin,
                        refund_amount: sanitizedRefund
                    }
                );
            } catch (postFoodErr) {
                if (postFoodErr?.status && postFoodErr.status !== 404) {
                    throw postFoodErr;
                }
            }
        }

        if (updated && updated.rider_name) {
            try {
                riderName = typeof updated.rider_name === 'string' && updated.rider_name.startsWith('{') ? (JSON.parse(updated.rider_name).name || riderName) : updated.rider_name;
            } catch (e) { }
        }

        // Update local fallback cache ONLY after confirmed database write
        if (Array.isArray(fallbackOrdersCache)) {
            const o = fallbackOrdersCache.find(x => x.id === orderId || x.id === orderId.replace('order_', '') || x.id === `order_${orderId}` || (foodKey && x.id === foodKey));
            if (o) {
                o.status = updated?.status || status;
                if (updatedFoodMeta?.food_status) o.food_status = updatedFoodMeta.food_status;
                if (paymentMethod) o.payment_method = paymentMethod;
                if (paymentStatus) o.payment_status = paymentStatus;
            }
        }
        fallbackAnalyticsCache = null;
        fallbackAnalyticsByScope = {};
        cache.invalidateOrders();

        if (updatedFoodMeta && typeof broadcastFoodStatusUpdate === 'function') {
            try {
                broadcastFoodStatusUpdate({
                    orderId: updated?.id || updatedFoodMeta.order_id || orderId,
                    status: updatedFoodMeta.food_status || updatedFoodMeta.status,
                    updatedBy: req.admin?.name || 'Admin',
                    reason: req.body?.reason || '',
                    order: updatedFoodMeta
                });
            } catch (e) { }
        }
        broadcastStatusUpdate(updated?.id || orderId, updated?.status || status, riderName, {
            hostel_id: extractHostelId(updated),
            payment_method: paymentMethod || updated?.payment_method,
            payment_status: paymentStatus || updated?.payment_status,
            is_food_order: Boolean(updatedFoodMeta || updated?.is_food_order),
            food_status: updatedFoodMeta?.food_status || updated?.food_status || null,
            cook_id: updatedFoodMeta?.cook_id || updated?.cook_id || null,
            cook_name: updatedFoodMeta?.cook_name || updated?.cook_name || null,
            cook_acceptance_status: updatedFoodMeta?.cook_acceptance_status || updated?.cook_acceptance_status || null
        });
        res.json({ success: true, order: { ...(updatedFoodMeta || {}), ...updated, status: updated?.status || status } });
    } catch (err) {
        console.error('[Admin Status Update Exception]:', err.message);

        // Only allow offline food-meta fallback when PostgreSQL is genuinely unconfigured/offline and error isn't a workflow/auth rejection
        if (!getSupabaseClient() && !err.status) {
            if (foodKey && typeof foodOrderService?.updateFoodOrderStatus === 'function') {
                try {
                    const updatedFood = await foodOrderService.updateFoodOrderStatus(
                        foodKey, status, req.admin?.name || 'Admin', req.body.reason || '',
                        { fromMainOrderDrawer: true, allowIdempotent: true, skipMainOrderSync: true, overrideMainStatus: status, actor: req.admin, refund_amount: sanitizedRefund }
                    );
                    cache.invalidateOrders();
                    return res.json({ success: true, order: { ...updatedFood, id: foodKey, status } });
                } catch (fErr) { }
            }
        }

        const errStatus = err.status || (/not found/i.test(err.message) ? 404 : 500);
        res.status(errStatus).json({
            success: false,
            ...(err.code ? { code: err.code } : {}),
            error: err.status ? err.message : 'Failed to update order status in database.'
        });
    }
});

// GET /api/orders/admin/live (Live orders feed - hostel scoped)
router.get('/admin/live', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person', 'cook'), async (req, res) => {
    try {
        const orders = await supabaseDb.orders.getAllOrders();
        let active = (orders || []).filter(o => ACTIVE_STATUSES.includes(o.status) && canAdminAccessOrder(req.admin, o));
        if (isCookOnlyOrdersCaller(req.admin)) {
            active = active.filter(o => o.cook_id === req.admin.id);
        }
        res.json({ orders: active });
    } catch (err) {
        console.error('[Live Orders Error]:', err.message);
        res.status(500).json({ error: 'Failed to fetch live orders.' });
    }
});

// GET /api/orders/admin/metrics (Hostel-scoped order metrics)
router.get('/admin/metrics', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person', 'cook'), async (req, res) => {
    try {
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        const cookOnly = isCookOnlyOrdersCaller(req.admin);
        const scopeKey = isOwner ? 'OWNER' : (cookOnly ? `COOK:${req.admin.id}` : (getScopedHostelsForOrdersAdmin(req.admin).sort().join(',') || 'NONE'));
        const payload = await cache.wrap(`orders:admin:metrics:${scopeKey}`, async () => {
            const orders = (await supabaseDb.orders.getAllOrders({ includeItems: false }) || []).filter(o => canAdminAccessOrder(req.admin, o));
            const deliveredOrders = orders.filter(o => financialEngine.isDelivered(o.status));
            const activeOrders = orders.filter(o => financialEngine.isPending(o.status)).length;

            return {
                metrics: {
                    total_orders: orders.length,
                    active_orders: activeOrders,
                    delivered_orders: deliveredOrders.length,
                    avg_delivery_time_mins: 3.2
                }
            };
        }, 10000);

        res.json(payload);
    } catch (err) {
        console.error('[Order Metrics Error]:', err.message);
        res.status(500).json({ error: 'Failed to calculate metrics.' });
    }
});

// ============================================================
// DELIVERY DISPATCH & ORDER TRANSFER ROUTES (ADMIN ONLY)
// ============================================================

// GET /api/orders/admin/delivery-staff (List hostel-scoped active delivery personnel for transfer modal)
router.get('/admin/delivery-staff', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person'), async (req, res) => {
    try {
        const forceFresh = req.query.force === 'true';
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        const isManager = isOwner || (req.admin?.roles || []).includes('store_manager');
        const allowedHostels = getScopedHostelsForOrdersAdmin(req.admin);
        const scopeKey = isOwner ? 'OWNER' : `${isManager ? 'MGR' : 'STAFF'}:${allowedHostels.sort().join(',') || 'NONE'}`;

        const payload = await cache.wrap(`orders:admin:delivery-staff:${scopeKey}`, async () => {
            await ensureRiderAvailabilityReady();
            const supabase = getSupabaseClient();

            // Run staff query and active orders load query concurrently in parallel
            const [staff, activeOrdersRes] = await Promise.all([
                supabaseDb.staff.getAllStaff(),
                supabase
                    ? supabase.from('orders').select('id, rider_name, status').in('status', ['Order Placed', 'Order Confirmed', 'Preparing', 'Out for Delivery'])
                    : Promise.resolve({ data: [] })
            ]);

            let deliveryStaff = (staff || []).filter(s =>
                s.account_status === 'ACTIVE' &&
                ((Array.isArray(s.roles) && (s.roles.includes('delivery_person') || s.roles.includes('owner'))) || Boolean(s.is_owner))
            );
            if (!isOwner) {
                if (allowedHostels.length === 0) {
                    deliveryStaff = deliveryStaff.filter(s => s.id === req.admin.id);
                } else {
                    deliveryStaff = deliveryStaff.filter(s => {
                        if (s.id === req.admin.id) return true;
                        const sHostels = (Array.isArray(s.assigned_hostels) && s.assigned_hostels.length > 0 ? s.assigned_hostels : (s.assigned_hostel_id ? [s.assigned_hostel_id] : []));
                        return sHostels.some(sh => allowedHostels.some(ah => matchHostel(sh, ah)));
                    });
                }
            }

            const loadMap = {};
            ((activeOrdersRes && activeOrdersRes.data) || []).forEach(o => {
                const meta = supabaseDb.orders.parseDeliveryMeta(o.rider_name);
                if (meta.assigned_to) {
                    loadMap[meta.assigned_to] = (loadMap[meta.assigned_to] || 0) + 1;
                }
            });

            const enrichedStaff = deliveryStaff.map(s => {
                const status = getRiderStatus(s.id);
                return {
                    id: s.id,
                    name: s.name,
                    ...(isManager ? { email: s.email, phone: s.phone || '' } : {}),
                    roles: s.roles,
                    is_owner: Boolean(s.is_owner),
                    assigned_hostel_id: s.assigned_hostel_id || null,
                    assigned_hostels: Array.isArray(s.assigned_hostels) && s.assigned_hostels.length > 0 ? s.assigned_hostels : (s.assigned_hostel_id ? [s.assigned_hostel_id] : []),
                    active_deliveries: loadMap[s.id] || 0,
                    availability_status: status,
                    is_available: status === 'Active'
                };
            });

            return { success: true, staff: enrichedStaff };
        }, forceFresh ? 0 : 15000);

        res.json(payload);
    } catch (err) {
        console.error('[Delivery Staff Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to retrieve delivery staff.' });
    }
});

// ============================================================
// DELIVERY PRICING CONFIGURATION (DYNAMIC RATE ENGINE)
// ============================================================

// GET /api/orders/delivery-pricing-config (Authenticated Admin/Delivery Staff only)
router.get('/delivery-pricing-config', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person'), async (req, res) => {
    try {
        const config = await getDeliveryPricingSettingsAsync(true);
        res.json({ success: true, config });
    } catch (err) {
        console.error('[Delivery Pricing Config Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to load delivery pricing configuration.' });
    }
});

// POST /api/orders/delivery-pricing-config (Owner Only)
router.post('/delivery-pricing-config', requireAdmin, requireRole('owner'), async (req, res) => {
    try {
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        if (!isOwner) {
            return res.status(403).json({
                success: false,
                error: 'Access denied. Only the store owner can modify delivery pricing configuration.'
            });
        }

        const { rate_per_order, daily_bonus_threshold, daily_bonus_amount, surge_rate, night_surcharge, reset_stats_baseline, stats_start_timestamp } = req.body || {};
        if (rate_per_order !== undefined) {
            const num = Number(rate_per_order);
            if (isNaN(num) || num < 0.50 || num > 500) {
                return res.status(400).json({ success: false, error: 'Rate per order must be a valid number between ₹0.50 and ₹500.00' });
            }
        }
        let resolvedStatsStart = stats_start_timestamp;
        if (reset_stats_baseline) {
            resolvedStatsStart = new Date().toISOString();
        }
        const updated = await saveDeliveryPricingSettingsAsync({
            rate_per_order: rate_per_order !== undefined ? Number(rate_per_order) : undefined,
            daily_bonus_threshold: daily_bonus_threshold !== undefined ? Number(daily_bonus_threshold) : undefined,
            daily_bonus_amount: daily_bonus_amount !== undefined ? Number(daily_bonus_amount) : undefined,
            surge_rate: surge_rate !== undefined ? Number(surge_rate) : undefined,
            night_surcharge: night_surcharge !== undefined ? Number(night_surcharge) : undefined,
            stats_start_timestamp: resolvedStatsStart !== undefined ? resolvedStatsStart : undefined,
            updated_by: req.admin?.name || req.admin?.email || 'store_owner'
        });

        res.json({
            success: true,
            message: 'Delivery pricing configuration updated successfully',
            config: updated
        });
    } catch (err) {
        console.error('[Update Delivery Pricing Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to update delivery pricing configuration.' });
    }
});

// GET /api/orders/delivery-duty-status (Check current rider duty status - Admin/Delivery Staff only)
router.get('/delivery-duty-status', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person'), async (req, res) => {
    try {
        await ensureRiderAvailabilityReady();
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        const requestedId = req.query.riderId ? String(req.query.riderId).trim() : null;
        const targetId = (requestedId && isOwner) ? requestedId : req.admin.id;
        const status = getRiderStatus(targetId);
        res.json({
            success: true,
            rider_id: targetId,
            is_on_duty: status === 'Active',
            status
        });
    } catch (e) {
        console.error('[Delivery Duty Get Error]:', e.message);
        res.status(500).json({ success: false, error: 'Failed to retrieve duty status.' });
    }
});

// POST /api/orders/delivery-duty-status (Toggle Active / Offline duty availability)
router.post('/delivery-duty-status', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person'), async (req, res) => {
    try {
        await ensureRiderAvailabilityReady();
        const adminId = req.admin.id;
        const adminName = req.admin.name || 'Delivery Rider';
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));

        let targetId = adminId;
        let targetName = adminName;
        const requestedRiderId = req.body.riderId || req.body.staffId;
        if (requestedRiderId && (isOwner || requestedRiderId === adminId)) {
            targetId = String(requestedRiderId).trim();
            targetName = req.body.riderName || req.body.staffName || targetName;
        } else if (requestedRiderId && requestedRiderId !== adminId && !isOwner) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'You may only update your own duty availability.' });
        }

        const requestedStatus = req.body.status || (req.body.is_on_duty === false || req.body.duty_status === 'OFF_DUTY' ? 'Offline' : 'Active');
        const updated = setRiderStatus(targetId, requestedStatus);

        broadcastDutyStatusChanged({
            riderId: targetId,
            riderName: targetName,
            status: updated.status,
            is_on_duty: updated.status === 'Active'
        });

        res.json({
            success: true,
            rider_id: targetId,
            status: updated.status,
            is_on_duty: updated.status === 'Active',
            duty_status: updated.status === 'Active' ? 'ON_DUTY' : 'OFF_DUTY',
            message: updated.status === 'Active'
                ? `🟢 ${targetName} is now ON DUTY (Online).`
                : `⚪ ${targetName} is now OFFLINE (Off Duty).`
        });
    } catch (e) {
        console.error('[Delivery Duty Update Error]:', e.message);
        res.status(500).json({ success: false, error: 'Failed to update duty status.' });
    }
});

// ============================================================
// DELIVERY PARTNER HUB & EARNINGS BREAKDOWN API (₹3/Order Core Engine)
// ============================================================

// GET /api/orders/delivery-earnings (Authenticated Staff / Owner only)
router.get('/delivery-earnings', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person'), async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        const period = (req.query.period || 'weekly').toLowerCase();
        const weekOffset = parseInt(req.query.weekOffset, 10) || 0;
        const monthOffset = parseInt(req.query.monthOffset, 10) || 0;
        let selectedRiderId = req.query.riderId || 'all';
        const selectedShift = (req.query.shift || 'all').toLowerCase();
        const customStartDate = req.query.startDate;
        const customEndDate = req.query.endDate;

        // 0. Server-Verified Identity & Owner Role Authorization
        const requesterAdmin = req.admin;
        const requesterRoles = resolveAdminRoles(requesterAdmin);
        const isRequesterOwner = Boolean(requesterAdmin.is_owner || requesterRoles.includes('owner') || requesterAdmin.role === 'owner');

        // SECURITY REQUIREMENT: Except owner, non-owner admins CANNOT see the revenue of other admins or platform fleet aggregates!
        if (!isRequesterOwner) {
            selectedRiderId = requesterAdmin.id;
        }

        // Dynamic Configurable Delivery Pricing Engine (non-owners cannot override payout rate via query string)
        const pricingConfig = await getDeliveryPricingSettingsAsync();
        const RATE_PER_ORDER = (isRequesterOwner && Number(req.query.rate) > 0) ? Number(req.query.rate) : (pricingConfig.rate_per_order || 3.00);
        const statsStartTs = (req.query.includeHistorical === 'true' || req.query.allTime === 'true')
            ? 0
            : (pricingConfig.stats_start_timestamp ? new Date(pricingConfig.stats_start_timestamp).getTime() : 0);

        const supabase = getSupabaseClient();
        // Query orders across all states
        const { data: rawOrders, error } = await supabase
            .from('orders')
            .select('id, user_id, status, subtotal, delivery_fee, total, payment_method, rider_name, delivery_address, created_at')
            .order('created_at', { ascending: false });

        if (error) {
            console.warn('[Delivery Earnings DB Query Error]:', error.message);
        }

        const allOrders = Array.isArray(rawOrders) ? rawOrders : [];

        // State categorizers: Completed yields configured payout, Pending yields ₹0, Cancelled yields ₹0
        const isCompleted = (st) => ['delivered', 'completed'].includes(String(st || '').toLowerCase().trim());
        const isCancelled = (st) => ['cancelled', 'canceled', 'rejected'].includes(String(st || '').toLowerCase().trim());
        const isPending = (st) => !isCompleted(st) && !isCancelled(st);

        const getDeliveryState = (st) => {
            if (isCompleted(st)) return 'Completed';
            if (isCancelled(st)) return 'Cancelled';
            return 'Pending';
        };

        // Consistent Indian Standard Time (IST, UTC+5:30) date formatter
        const formatISTDate = (inputDate) => {
            if (!inputDate) return '';
            const d = (inputDate instanceof Date) ? inputDate : new Date(inputDate);
            if (isNaN(d.getTime())) return '';
            const istOffsetMs = 5.5 * 60 * 60 * 1000;
            const istDate = new Date(d.getTime() + istOffsetMs);
            const y = istDate.getUTCFullYear();
            const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
            const day = String(istDate.getUTCDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        };

        // Real-World Shift Timing Engine (IST UTC+5:30)
        // Morning: 08:00 - 14:00 | Evening Rush: 14:00 - 20:00 | Night Express: 20:00 - 02:00 | Late Night: 02:00 - 08:00
        const getShiftInfo = (created_at) => {
            if (!created_at) return { id: 'evening', name: 'Evening Rush', hours: '02:00 PM – 08:00 PM' };
            const d = new Date(created_at);
            const istOffsetMs = 5.5 * 60 * 60 * 1000;
            const istDate = new Date(d.getTime() + istOffsetMs);
            const h = istDate.getUTCHours();

            if (h >= 8 && h < 14) {
                return { id: 'morning', name: 'Morning Shift', hours: '08:00 AM – 02:00 PM' };
            } else if (h >= 14 && h < 20) {
                return { id: 'evening', name: 'Evening Rush', hours: '02:00 PM – 08:00 PM' };
            } else if (h >= 20 || h < 2) {
                return { id: 'night', name: 'Night Express', hours: '08:00 PM – 02:00 AM' };
            } else {
                return { id: 'late_night', name: 'Late Night Overtime', hours: '02:00 AM – 08:00 AM' };
            }
        };

        const getCurrentISTShiftId = () => {
            const now = new Date();
            const istOffsetMs = 5.5 * 60 * 60 * 1000;
            const istDate = new Date(now.getTime() + istOffsetMs);
            const h = istDate.getUTCHours();
            if (h >= 8 && h < 14) return 'morning';
            if (h >= 14 && h < 20) return 'evening';
            if (h >= 20 || h < 2) return 'night';
            return 'late_night';
        };

        const now = new Date();
        const todayStr = formatISTDate(now);
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();
        const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
        const fullMonthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

        // 1. Load Staff and Build Delivery Partner Map
        await ensureRiderAvailabilityReady();
        let staffList = [];
        try {
            staffList = await supabaseDb.staff.getAllStaff();
        } catch (sErr) {
            console.warn('[Delivery Earnings Staff Error]:', sErr.message);
        }

        const partnerMap = new Map();
        // Register delivery staff from DB: strictly ACTIVE accounts with delivery_person or owner roles
        (Array.isArray(staffList) ? staffList : []).forEach(s => {
            const hasDeliveryRole = s.account_status === 'ACTIVE' && (
                (Array.isArray(s.roles) && (s.roles.includes('delivery_person') || s.roles.includes('owner'))) ||
                Boolean(s.is_owner) ||
                (Array.isArray(s.roles) && s.roles.includes('owner')) || s.is_owner || s.role === 'owner'
            );
            if (hasDeliveryRole) {
                partnerMap.set(s.id, {
                    partner_id: s.id,
                    partner_name: s.name || 'Campus Partner',
                    phone: s.phone || 'N/A',
                    is_owner: Boolean(s.is_owner || (Array.isArray(s.roles) && s.roles.includes('owner')) || s.role === 'owner'),
                    today_deliveries: 0,
                    today_wage: 0.00,
                    monthly_deliveries: 0,
                    monthly_payout: 0.00,
                    total_completed: 0,
                    availability_status: getRiderStatus(s.id),
                    primary_shift: 'Night Express (08:00 PM – 02:00 AM)',
                    shift_deliveries: { morning: 0, evening: 0, night: 0, late_night: 0 }
                });
            }
        });

        // Helper: Match an order to an assigned delivery partner (by ID, metadata, or known staff alias)
        const findDeliveryPartner = (order) => {
            if (!order) return null;
            const meta = supabaseDb.orders.parseDeliveryMeta(order.rider_name);
            if (meta.assigned_to && partnerMap.has(meta.assigned_to)) {
                return partnerMap.get(meta.assigned_to);
            }
            // Link legacy admin ID for Harsha / Caption America to current active account
            if (meta.assigned_to === 'admin_f31d8bcd80' && partnerMap.has('user_2dae5b56')) {
                return partnerMap.get('user_2dae5b56');
            }
            const candidateStrings = [
                meta.name,
                meta.assigned_to_name,
                typeof order.rider_name === 'string' && !order.rider_name.startsWith('{') ? order.rider_name.trim() : null
            ].filter(Boolean).map(s => s.toLowerCase());

            if (candidateStrings.length === 0) return null;

            for (const p of partnerMap.values()) {
                const staffObj = (staffList || []).find(s => s.id === p.partner_id);
                const pName = p.partner_name.toLowerCase();
                const pEmailPrefix = staffObj && staffObj.email ? staffObj.email.split('@')[0].toLowerCase() : '';

                for (const cand of candidateStrings) {
                    if (cand === pName || (pEmailPrefix && cand === pEmailPrefix) || pName.includes(cand) || cand.includes(pName)) {
                        return p;
                    }
                    if (p.partner_id === 'user_2dae5b56' && (cand.includes('caption') || cand.includes('harsha') || cand.includes('jiguru-less man 2.0'))) {
                        return p;
                    }
                    if (p.partner_id === 'admin_5dcb05eba7' && (cand.includes('flash') || cand.includes('jash') || cand.includes('royyala'))) {
                        return p;
                    }
                    if (p.partner_id === 'admin_214ff5d346' && (cand.includes('jhony') || cand.includes('yogesh') || cand.includes('chutiya'))) {
                        return p;
                    }
                    if (p.is_owner && (cand.includes('jiguru') || cand.includes('nivas') || cand.includes('mia kalifa') || cand === 'owner')) {
                        return p;
                    }
                }
            }
            return null;
        };

        // Real-World Shift Breakdown for Platform & Partner Hub
        const currentShiftId = getCurrentISTShiftId();
        const shiftsDef = [
            { id: 'morning', title: 'Morning Shift', hours: '08:00 AM – 02:00 PM', icon: 'wb_sunny' },
            { id: 'evening', title: 'Evening Rush', hours: '02:00 PM – 08:00 PM', icon: 'solar_power' },
            { id: 'night', title: 'Night Express', hours: '08:00 PM – 02:00 AM', icon: 'nightlight' },
            { id: 'late_night', title: 'Late Night Overtime', hours: '02:00 AM – 08:00 AM', icon: 'bedtime' }
        ];

        // 2. Tally deliveries, shifts and wages for each assigned partner
        allOrders.forEach(o => {
            if (!isCompleted(o.status)) return;
            if (statsStartTs > 0 && o.created_at && new Date(o.created_at).getTime() < statsStartTs) return;
            const targetPartner = findDeliveryPartner(o);
            if (!targetPartner) return; // Order was not completed by an assigned delivery staff member

            targetPartner.total_completed += 1;
            const shiftInfo = getShiftInfo(o.created_at);
            if (targetPartner.shift_deliveries && targetPartner.shift_deliveries[shiftInfo.id] !== undefined) {
                targetPartner.shift_deliveries[shiftInfo.id] += 1;
            }

            const oDate = o.created_at ? new Date(o.created_at) : null;
            if (oDate) {
                if (formatISTDate(oDate) === todayStr) {
                    targetPartner.today_deliveries += 1;
                    targetPartner.today_wage = targetPartner.today_deliveries * RATE_PER_ORDER;
                }
                if (oDate.getFullYear() === currentYear && oDate.getMonth() === currentMonth) {
                    targetPartner.monthly_deliveries += 1;
                    targetPartner.monthly_payout = targetPartner.monthly_deliveries * RATE_PER_ORDER;
                }
            }
        });

        // Compute dominant primary shift for each partner
        partnerMap.forEach(p => {
            if (p.shift_deliveries) {
                let maxShiftId = 'night';
                let maxCount = -1;
                Object.entries(p.shift_deliveries).forEach(([sId, count]) => {
                    if (count > maxCount) {
                        maxCount = count;
                        maxShiftId = sId;
                    }
                });
                const sDef = shiftsDef.find(s => s.id === maxShiftId);
                p.primary_shift = sDef ? `${sDef.title} (${sDef.hours})` : 'Night Express (08:00 PM – 02:00 AM)';
            }
        });

        const partnersSummary = Array.from(partnerMap.values()).map(p => ({
            ...p,
            availability_status: getRiderStatus(p.partner_id)
        }));
        const availableRiders = partnersSummary.map(p => {
            const staffObj = (staffList || []).find(s => s.id === p.partner_id);
            const roles = staffObj ? (Array.isArray(staffObj.roles) ? staffObj.roles : [staffObj.role]) : [];
            return {
                id: p.partner_id,
                name: p.partner_name,
                is_owner: Boolean(p.is_owner),
                is_store_manager: roles.includes('store_manager'),
                is_inventory_manager: roles.includes('inventory_manager'),
                roles: roles,
                phone: p.phone,
                total_completed: p.total_completed,
                today_deliveries: p.today_deliveries,
                availability_status: p.availability_status,
                is_available: p.availability_status === 'Active'
            };
        });

        // Identify Owner details
        const ownerStaff = (Array.isArray(staffList) ? staffList : []).find(s => s.is_owner || (Array.isArray(s.roles) && s.roles.includes('owner')));
        const ownerId = (isRequesterOwner && req.query.ownerId) ? req.query.ownerId : (ownerStaff?.id || 'owner');
        const ownerName = (isRequesterOwner && req.query.ownerName) ? req.query.ownerName : (ownerStaff?.name || 'Nivas Naidu');

        // 3. Base Fleet Orders: Orders handled by any assigned delivery partner
        const fleetOrdersAll = allOrders.filter(o => findDeliveryPartner(o) !== null);

        // Calculate Platform-Wide Today Stats (from fleet orders)
        const todayOrdersAll = fleetOrdersAll.filter(o => {
            if (!o.created_at || formatISTDate(o.created_at) !== todayStr) return false;
            if (statsStartTs > 0 && new Date(o.created_at).getTime() < statsStartTs) return false;
            return true;
        });
        const todayCompletedAll = todayOrdersAll.filter(o => isCompleted(o.status)).length;
        const todayPendingAll = todayOrdersAll.filter(o => isPending(o.status)).length;
        const todayCancelledAll = todayOrdersAll.filter(o => isCancelled(o.status)).length;
        const todayPlatformPayout = todayCompletedAll * RATE_PER_ORDER;

        const shiftsSummary = shiftsDef.map(s => {
            const sOrders = todayOrdersAll.filter(o => getShiftInfo(o.created_at).id === s.id);
            const comp = sOrders.filter(o => isCompleted(o.status)).length;
            const pend = sOrders.filter(o => isPending(o.status)).length;
            const canc = sOrders.filter(o => isCancelled(o.status)).length;
            return {
                id: s.id,
                title: s.title,
                hours: s.hours,
                icon: s.icon,
                is_current: s.id === currentShiftId,
                completed_today: comp,
                pending_today: pend,
                cancelled_today: canc,
                earned_wage: comp * RATE_PER_ORDER,
                total_orders: sOrders.length
            };
        });

        // Platform-Wide Monthly Stats
        const monthOrdersAll = fleetOrdersAll.filter(o => {
            if (!o.created_at) return false;
            if (statsStartTs > 0 && new Date(o.created_at).getTime() < statsStartTs) return false;
            const d = new Date(o.created_at);
            return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
        });
        const monthCompletedAll = monthOrdersAll.filter(o => isCompleted(o.status)).length;
        const monthPlatformExpense = monthCompletedAll * RATE_PER_ORDER;
        const daysElapsedInMonth = Math.max(1, now.getDate());
        const avgDeliveriesPerDayAll = (monthCompletedAll / daysElapsedInMonth).toFixed(1);

        // 4. Filter Orders by Selected Rider / Owner ('mine') / Individual Runner
        let baseOrders = fleetOrdersAll;
        if (statsStartTs > 0 && req.query.includeHistorical !== 'true' && req.query.allTime !== 'true') {
            baseOrders = baseOrders.filter(o => o.created_at && new Date(o.created_at).getTime() >= statsStartTs);
        }

        let filteredOrders = [];
        let selectedRiderName = 'All Delivery Fleet';

        if (selectedRiderId === 'mine') {
            selectedRiderName = `${ownerName} (Owner - My Deliveries)`;
            filteredOrders = baseOrders.filter(o => {
                const partner = findDeliveryPartner(o);
                return partner && partner.is_owner;
            });
        } else if (selectedRiderId && selectedRiderId !== 'all') {
            const targetPartner = partnerMap.get(selectedRiderId);
            if (targetPartner) {
                selectedRiderName = targetPartner.partner_name;
                filteredOrders = baseOrders.filter(o => {
                    const partner = findDeliveryPartner(o);
                    return partner && partner.partner_id === selectedRiderId;
                });
            } else {
                selectedRiderName = 'Unassigned';
                filteredOrders = [];
            }
        } else {
            selectedRiderName = 'All Delivery Fleet';
            filteredOrders = baseOrders;
        }

        // Apply Shift Filter if specified
        if (selectedShift && selectedShift !== 'all') {
            filteredOrders = filteredOrders.filter(o => getShiftInfo(o.created_at).id === selectedShift);
        }

        // 5. Rider/Filtered Specific Today & Monthly Stats
        const riderTodayOrders = filteredOrders.filter(o => o.created_at && formatISTDate(o.created_at) === todayStr);
        const riderTodayCompleted = riderTodayOrders.filter(o => isCompleted(o.status)).length;
        const riderTodayEarnings = riderTodayCompleted * RATE_PER_ORDER;
        const riderTodayPending = riderTodayOrders.filter(o => isPending(o.status)).length;
        const riderTodayCancelled = riderTodayOrders.filter(o => isCancelled(o.status)).length;

        const riderMonthOrders = filteredOrders.filter(o => {
            if (!o.created_at) return false;
            const d = new Date(o.created_at);
            return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
        });
        const riderMonthCompleted = riderMonthOrders.filter(o => isCompleted(o.status)).length;
        const riderMonthlyPayout = riderMonthCompleted * RATE_PER_ORDER;
        const riderAvgPerDay = (riderMonthCompleted / daysElapsedInMonth).toFixed(1);

        // 6. Range and Chart Calculations
        let startDate, endDate, rangeLabel, daysList = [];

        if (customStartDate && customEndDate) {
            // Custom date range filter
            startDate = new Date(customStartDate + 'T00:00:00');
            endDate = new Date(customEndDate + 'T23:59:59.999');
            rangeLabel = `${customStartDate} to ${customEndDate}`;

            const oneDayMs = 24 * 60 * 60 * 1000;
            const dayCount = Math.min(60, Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / oneDayMs) + 1));
            for (let i = 0; i < dayCount; i++) {
                const curDate = new Date(startDate.getTime() + (i * oneDayMs));
                const dateStr = formatISTDate(curDate);
                const isToday = dateStr === todayStr;

                const dayAllOrders = filteredOrders.filter(o => o.created_at && formatISTDate(o.created_at) === dateStr);
                const dayCompleted = dayAllOrders.filter(o => isCompleted(o.status));
                const dayPending = dayAllOrders.filter(o => isPending(o.status));
                const dayCancelled = dayAllOrders.filter(o => isCancelled(o.status));
                const payout = dayCompleted.length * RATE_PER_ORDER;

                daysList.push({
                    date: dateStr,
                    day_number: String(curDate.getDate()).padStart(2, '0'),
                    day_name: dayNames[curDate.getDay()],
                    display_label: isToday ? 'TODAY' : `${String(curDate.getDate()).padStart(2, '0')} ${dayNames[curDate.getDay()]}`,
                    is_today: isToday,
                    order_count: dayCompleted.length,
                    pending_count: dayPending.length,
                    cancelled_count: dayCancelled.length,
                    payout: payout,
                    orders: dayCompleted.map(o => ({
                        id: o.id,
                        time: new Date(o.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }),
                        address: o.delivery_address || 'BH13 Campus',
                        total: o.total || 0,
                        payout: RATE_PER_ORDER,
                        status: o.status,
                        delivery_state: 'Completed'
                    }))
                });
            }
        } else if (period === 'monthly') {
            const targetYear = now.getFullYear();
            const targetMonth = now.getMonth() + monthOffset;
            startDate = new Date(targetYear, targetMonth, 1, 0, 0, 0, 0);
            endDate = new Date(targetYear, targetMonth + 1, 0, 23, 59, 59, 999);
            rangeLabel = `${monthNames[startDate.getMonth()]} ${startDate.getFullYear()}`;

            const totalDaysInMonth = endDate.getDate();
            for (let d = 1; d <= totalDaysInMonth; d++) {
                const currentDayDate = new Date(startDate.getFullYear(), startDate.getMonth(), d);
                const dateStr = formatISTDate(currentDayDate);
                const isToday = dateStr === todayStr;

                const dayAllOrders = filteredOrders.filter(o => o.created_at && formatISTDate(o.created_at) === dateStr);
                const dayCompleted = dayAllOrders.filter(o => isCompleted(o.status));
                const dayPending = dayAllOrders.filter(o => isPending(o.status));
                const dayCancelled = dayAllOrders.filter(o => isCancelled(o.status));
                const payout = dayCompleted.length * RATE_PER_ORDER;

                daysList.push({
                    date: dateStr,
                    day_number: String(d).padStart(2, '0'),
                    day_name: dayNames[currentDayDate.getDay()],
                    display_label: `${String(d).padStart(2, '0')} ${dayNames[currentDayDate.getDay()]}`,
                    is_today: isToday,
                    order_count: dayCompleted.length,
                    pending_count: dayPending.length,
                    cancelled_count: dayCancelled.length,
                    payout: payout,
                    orders: dayCompleted.map(o => ({
                        id: o.id,
                        time: new Date(o.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }),
                        address: o.delivery_address || 'BH13 Campus',
                        total: o.total || 0,
                        payout: RATE_PER_ORDER,
                        status: o.status,
                        delivery_state: 'Completed'
                    }))
                });
            }
        } else {
            // Weekly view (Default): Monday to Sunday
            const targetTime = now.getTime() + (weekOffset * 7 * 24 * 60 * 60 * 1000);
            const targetDate = new Date(targetTime);
            const dayOfWeek = targetDate.getDay();
            const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

            startDate = new Date(targetDate);
            startDate.setDate(targetDate.getDate() + diffToMonday);
            startDate.setHours(0, 0, 0, 0);

            endDate = new Date(startDate);
            endDate.setDate(startDate.getDate() + 6);
            endDate.setHours(23, 59, 59, 999);

            const startM = monthNames[startDate.getMonth()];
            const startD = String(startDate.getDate()).padStart(2, '0');
            const endM = monthNames[endDate.getMonth()];
            const endD = String(endDate.getDate()).padStart(2, '0');
            rangeLabel = (startDate.getMonth() === endDate.getMonth())
                ? `${startM} ${startD} - ${endD}`
                : `${startM} ${startD} - ${endM} ${endD}`;

            for (let i = 0; i < 7; i++) {
                const currentDayDate = new Date(startDate);
                currentDayDate.setDate(startDate.getDate() + i);
                const dateStr = formatISTDate(currentDayDate);
                const isToday = dateStr === todayStr;

                const dayAllOrders = filteredOrders.filter(o => o.created_at && formatISTDate(o.created_at) === dateStr);
                const dayCompleted = dayAllOrders.filter(o => isCompleted(o.status));
                const dayPending = dayAllOrders.filter(o => isPending(o.status));
                const dayCancelled = dayAllOrders.filter(o => isCancelled(o.status));
                const payout = dayCompleted.length * RATE_PER_ORDER;

                daysList.push({
                    date: dateStr,
                    day_number: String(currentDayDate.getDate()).padStart(2, '0'),
                    day_name: dayNames[currentDayDate.getDay()],
                    display_label: isToday ? 'TODAY' : `${String(currentDayDate.getDate()).padStart(2, '0')} ${dayNames[currentDayDate.getDay()]}`,
                    is_today: isToday,
                    order_count: dayCompleted.length,
                    pending_count: dayPending.length,
                    cancelled_count: dayCancelled.length,
                    payout: payout,
                    orders: dayCompleted.map(o => ({
                        id: o.id,
                        time: new Date(o.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }),
                        address: o.delivery_address || 'BH13 Campus',
                        total: o.total || 0,
                        payout: RATE_PER_ORDER,
                        status: o.status,
                        delivery_state: 'Completed'
                    }))
                });
            }
        }

        // Orders within current period range - matching exact days in daysList
        const periodDayDates = new Set(daysList.map(d => d.date));
        const periodOrders = filteredOrders.filter(o => o.created_at && periodDayDates.has(formatISTDate(o.created_at)));

        const periodCompletedOrders = periodOrders.filter(o => isCompleted(o.status));
        const periodPendingOrders = periodOrders.filter(o => isPending(o.status));
        const periodCancelledOrders = periodOrders.filter(o => isCancelled(o.status));

        const totalOrders = periodCompletedOrders.length;
        const totalPayout = totalOrders * RATE_PER_ORDER;

        // Calculate Single Runs vs Multi Runs on completed orders
        let multiRunsCount = 0;
        for (let i = 0; i < periodCompletedOrders.length; i++) {
            const t1 = new Date(periodCompletedOrders[i].created_at).getTime();
            for (let j = 0; j < periodCompletedOrders.length; j++) {
                if (i !== j) {
                    const t2 = new Date(periodCompletedOrders[j].created_at).getTime();
                    if (Math.abs(t1 - t2) <= 15 * 60 * 1000) {
                        multiRunsCount++;
                        break;
                    }
                }
            }
        }
        const singleRunsCount = Math.max(0, totalOrders - multiRunsCount);

        // Incentive tier calculation (bonus if daily orders >= threshold)
        const bonusThreshold = pricingConfig.daily_bonus_threshold || 20;
        const bonusAmount = pricingConfig.daily_bonus_amount || 20.00;
        let totalIncentive = 0;
        daysList.forEach(d => {
            if (d.order_count >= bonusThreshold) {
                totalIncentive += bonusAmount;
            }
        });

        // 7. Itemized Recent Payout Ledger (Filtered to selected rider or all fleet, newest first)
        const ledgerOrders = filteredOrders;
        const ledgerMap = new Map();
        ledgerOrders.forEach(o => {
            if (!o.created_at) return;
            const dStr = formatISTDate(o.created_at);
            if (!ledgerMap.has(dStr)) {
                const dateObj = new Date(o.created_at);
                ledgerMap.set(dStr, {
                    date: dStr,
                    display_date: dateObj.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }),
                    is_today: dStr === todayStr,
                    completed_deliveries: 0,
                    pending_deliveries: 0,
                    cancelled_deliveries: 0,
                    rate_per_order: RATE_PER_ORDER,
                    amount_credited: 0.00,
                    settlement_status: 'Settled'
                });
            }
            const entry = ledgerMap.get(dStr);
            if (isCompleted(o.status)) {
                entry.completed_deliveries += 1;
                entry.amount_credited = entry.completed_deliveries * RATE_PER_ORDER;
                entry.settlement_status = 'Credited';
            } else if (isCancelled(o.status)) {
                entry.cancelled_deliveries += 1;
            } else {
                entry.pending_deliveries += 1;
            }
        });
        const recentLedger = Array.from(ledgerMap.values())
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 30);

        res.json({
            success: true,
            period,
            week_offset: weekOffset,
            month_offset: monthOffset,
            range_label: rangeLabel,
            rate_per_order: RATE_PER_ORDER,
            pricing_config: pricingConfig,
            is_owner: isRequesterOwner,
            selected_rider: {
                id: selectedRiderId,
                name: selectedRiderName,
                is_mine: selectedRiderId === 'mine',
                is_all: selectedRiderId === 'all'
            },
            owner_info: {
                id: ownerId,
                name: ownerName
            },

            // Today's KPI Metrics
            today_stats: {
                date: todayStr,
                completed_today: riderTodayCompleted,
                today_earnings: riderTodayEarnings,
                pending_today: riderTodayPending,
                cancelled_today: riderTodayCancelled
            },

            // Monthly Snapshot
            monthly_stats: {
                month_name: `${fullMonthNames[currentMonth]} ${currentYear}`,
                completed_month: riderMonthCompleted,
                monthly_payout: riderMonthlyPayout,
                avg_deliveries_per_day: parseFloat(riderAvgPerDay) || 0.0,
                days_elapsed: daysElapsedInMonth
            },

            // Admin Fleet Platform Metrics (Redacted for non-owners to protect other admins' revenue)
            platform_metrics: isRequesterOwner ? {
                total_daily_payout: todayPlatformPayout,
                total_monthly_expense: monthPlatformExpense,
                total_active_fleet: partnerMap.size,
                total_completed_all_time: fleetOrdersAll.filter(o => isCompleted(o.status)).length,
                total_pending_all_time: fleetOrdersAll.filter(o => isPending(o.status)).length,
                total_cancelled_all_time: fleetOrdersAll.filter(o => isCancelled(o.status)).length
            } : {
                restricted: true,
                total_daily_payout: riderTodayEarnings,
                total_monthly_expense: riderMonthlyPayout,
                total_active_fleet: 1,
                total_completed_all_time: filteredOrders.filter(o => isCompleted(o.status)).length,
                total_pending_all_time: filteredOrders.filter(o => isPending(o.status)).length,
                total_cancelled_all_time: filteredOrders.filter(o => isCancelled(o.status)).length,
                message: 'Owner permission required to view platform fleet financial aggregates.'
            },

            // Admin Partner Overview Table Roster (Non-owners only see their own row)
            partners_summary: isRequesterOwner
                ? partnersSummary
                : partnersSummary.filter(p => p.partner_id === (requesterAdmin ? requesterAdmin.id : selectedRiderId)),

            // Real-World Shifts Summary
            shifts_summary: shiftsSummary,
            current_shift_id: currentShiftId,

            // Itemized Recent Payout Ledger
            recent_ledger: recentLedger,

            // Period Aggregates
            total_orders: totalOrders,
            order_payout: totalPayout,
            incentives: totalIncentive,
            others: 0,
            grand_total: totalPayout + totalIncentive,
            single_runs: singleRunsCount,
            multi_runs: multiRunsCount,
            pending_orders_count: periodPendingOrders.length,
            cancelled_orders_count: periodCancelledOrders.length,

            // Visual Chart Days
            days: daysList,
            my_duty_status: requesterAdmin ? getRiderStatus(requesterAdmin.id) : 'Active',
            is_on_duty: requesterAdmin ? isRiderOnline(requesterAdmin.id) : true,
            stats_start_timestamp: pricingConfig.stats_start_timestamp || null,

            // Itemized Order Details (Consistent IST date, exact state, and earned payout)
            all_orders: periodOrders.map(o => {
                const state = getDeliveryState(o.status);
                const isComp = state === 'Completed';
                return {
                    id: o.id,
                    created_at: o.created_at,
                    time: new Date(o.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }),
                    date: formatISTDate(o.created_at),
                    address: o.delivery_address || 'BH13 Campus',
                    total: o.total || 0,
                    status: o.status,
                    delivery_state: state,
                    payout: isComp ? RATE_PER_ORDER : 0.00
                };
            }),
            available_riders: isRequesterOwner
                ? availableRiders
                : [{
                    id: requesterAdmin ? requesterAdmin.id : selectedRiderId,
                    name: requesterAdmin ? requesterAdmin.name : selectedRiderName,
                    is_owner: false,
                    phone: requesterAdmin ? requesterAdmin.phone || '' : '',
                    total_completed: filteredOrders.filter(o => isCompleted(o.status)).length,
                    today_deliveries: riderTodayCompleted,
                    availability_status: requesterAdmin ? getRiderStatus(requesterAdmin.id) : 'Active',
                    is_available: requesterAdmin ? isRiderOnline(requesterAdmin.id) : true
                }],
            store_info: {
                store_id: '66365',
                store_name: `${requesterAdmin?.assigned_hostel_id || 'Central'} Ground Hub`,
                employee_id: requesterAdmin?.id || '2000516247_DPI66365',
                service: 'Domino’s / LPUQuick Express 3m Delivery'
            }
        });
    } catch (err) {
        console.error('[Delivery Earnings Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to calculate delivery earnings.' });
    }
});

// In-Process Concurrency Mutex for FCFS Atomic Delivery Claiming
const orderClaimLocks = new Map();

async function withOrderClaimLock(orderId, fn) {
    const prevLock = orderClaimLocks.get(orderId) || Promise.resolve();
    let release;
    const currentLock = new Promise(resolve => { release = resolve; });
    orderClaimLocks.set(orderId, currentLock);

    // Wait for the prior claim operation on this specific order to finish
    await prevLock.catch(() => { });

    try {
        return await fn();
    } finally {
        release();
        if (orderClaimLocks.get(orderId) === currentLock) {
            orderClaimLocks.delete(orderId);
        }
    }
}

// POST /api/orders/:orderId/claim (First-Come-First-Served Atomic Delivery Acceptance)
router.post('/:orderId/claim', requireAdmin, requireRole('delivery_person'), async (req, res) => {
    const { orderId } = req.params;
    const adminId = req.admin.id;
    const adminName = req.admin.name || 'Delivery Rider';

    await ensureRiderAvailabilityReady();
    if (!isRiderOnline(adminId)) {
        return res.status(400).json({
            success: false,
            error: 'You are currently OFFLINE. Please switch your duty status to ON DUTY to accept delivery orders.'
        });
    }

    // Strictly enforce assigned hostel scoping for all non-owners (including unassigned staff)
    if (!req.admin.is_owner) {
        let existingOrder = null;
        try {
            existingOrder = await supabaseDb.orders.getOrderById(orderId);
        } catch (e) { }
        if (!existingOrder && Array.isArray(fallbackOrdersCache)) {
            existingOrder = fallbackOrdersCache.find(x => x.id === orderId) || null;
        }
        if (!existingOrder) {
            return res.status(404).json({ success: false, error: 'Order not found.' });
        }
        if (!canAdminAccessOrder(req.admin, existingOrder)) {
            return res.status(403).json({
                success: false,
                error: `Forbidden: You do not have permission to accept deliveries for ${extractHostelId(existingOrder)}.`
            });
        }
    }

    try {
        const adminPhone = req.admin?.phone || '';
        const updated = await withOrderClaimLock(orderId, async () => {
            return await supabaseDb.orders.claimOrder(orderId, adminId, adminName, adminPhone);
        });
        cache.invalidateOrders();

        const resolvedRiderName = updated.rider_name || adminName;

        if (Array.isArray(fallbackOrdersCache)) {
            const o = fallbackOrdersCache.find(x => x.id === orderId);
            if (o) {
                o.rider_name = resolvedRiderName;
                o.delivery_assignment = updated.delivery_assignment;
                if (updated.status) o.status = updated.status;
            }
        }

        // Broadcast real-time claim to all scoped admin dashboards and authorized student tracking
        broadcastOrderClaimed({
            orderId,
            hostel_id: extractHostelId(updated),
            userId: updated?.user_id || null,
            adminId,
            adminName: resolvedRiderName,
            adminPhone: adminPhone,
            claimedAt: updated.delivery_assignment?.claimed_at || new Date().toISOString()
        });

        // Also broadcast status change (if claim auto-confirmed the order) so other admins
        // can detect the change via signature comparison and re-render immediately
        if (updated.status) {
            broadcastStatusUpdate(orderId, updated.status, resolvedRiderName, { hostel_id: extractHostelId(updated) });
        }

        // Trigger background Push notification to other admins
        pushService.notifyOrderClaimed(orderId, resolvedRiderName, adminId).catch(() => { });
        pushService.notifyOrderClaimed(orderId, resolvedRiderName, adminId, extractHostelId(updated)).catch(() => { });

        res.json({
            success: true,
            message: `Order delivery successfully accepted by ${resolvedRiderName}`,
            order: updated
        });
    } catch (err) {
        const isConflict = err.code === 'ALREADY_CLAIMED' || (err.message && err.message.includes('already accepted'));
        console.warn(`[Order Claim Conflict]: orderId=${orderId} by admin=${adminName} (${adminId}) | ${err.message}`);
        res.status(isConflict ? 409 : 500).json({
            success: false,
            code: err.code || (isConflict ? 'ALREADY_CLAIMED' : 'CLAIM_FAILED'),
            error: err.message,
            claimed_by: err.claimedBy || null,
            claimed_at: err.claimedAt || null
        });
    }
});

// POST /api/orders/:orderId/transfer/request (Initiate delivery transfer to another admin)
router.post('/:orderId/transfer/request', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person'), async (req, res) => {
    const { orderId } = req.params;
    const { reason } = req.body;
    const toAdminId = req.body.toAdminId || req.body.to_admin_id;
    const toAdminName = req.body.toAdminName || req.body.to_admin_name;
    const reqAdminId = req.admin.id;
    const reqAdminName = req.admin.name || 'Delivery Rider';

    if (!toAdminId) {
        return res.status(400).json({ success: false, error: 'Recipient admin is required' });
    }

    const order = await supabaseDb.orders.getOrderById(orderId);
    if (!order) {
        return res.status(404).json({ success: false, error: 'Order not found' });
    }

    // Verify store manager / delivery personnel hostel scoping unconditionally for non-owners
    if (!canAdminAccessOrder(req.admin, order)) {
        return res.status(403).json({
            success: false,
            error: `Forbidden: You do not have permission to transfer orders from ${extractHostelId(order)}.`
        });
    }

    const orderStatusLower = String(order.status || '').trim().toLowerCase();
    if (orderStatusLower === 'delivered' || orderStatusLower === 'cancelled') {
        return res.status(400).json({ success: false, error: `Cannot transfer an order that is already ${order.status}.` });
    }

    const currentMeta = supabaseDb.orders.parseDeliveryMeta(order.rider_name);
    const currentlyAssignedId = currentMeta.assigned_to;

    // Prevent transferring to the runner who already holds the order
    if (currentlyAssignedId && toAdminId === currentlyAssignedId) {
        return res.status(400).json({ success: false, error: 'Order is already assigned to this delivery partner' });
    }

    const adminRoles = req.admin.roles || [];
    const isOwnerOrStoreMgr = adminRoles.includes('owner') || adminRoles.includes('store_manager') || Boolean(req.admin.is_owner);
    if (!isOwnerOrStoreMgr && ((currentlyAssignedId && currentlyAssignedId !== reqAdminId) || (!currentlyAssignedId && toAdminId !== reqAdminId))) {
        return res.status(403).json({
            success: false,
            code: 'FORBIDDEN',
            error: 'Forbidden: You may only transfer orders currently assigned to you.'
        });
    }

    let toUser = null;
    try {
        toUser = await supabaseDb.users.getUserById(toAdminId);
    } catch (e) {
        console.error('[Transfer Recipient Lookup Error]:', e.message);
        return res.status(500).json({ success: false, error: 'Failed to validate delivery partner recipient.' });
    }
    if (!toUser || (toUser.account_status && toUser.account_status !== 'ACTIVE')) {
        return res.status(404).json({ success: false, error: 'Target delivery partner not found or inactive.' });
    }
    const toRoles = resolveAdminRoles(toUser);
    const toIsOwner = Boolean(toUser.is_owner) || toRoles.includes('owner');
    const hasDelivery = toRoles.includes('delivery_person') || toIsOwner;
    if (!hasDelivery) {
        return res.status(400).json({ success: false, error: 'Selected recipient is not assigned the delivery role' });
    }
    const orderHostel = extractHostelId(order);
    if (!toIsOwner) {
        const toHostels = (Array.isArray(toUser.assigned_hostels) && toUser.assigned_hostels.length > 0)
            ? toUser.assigned_hostels
            : (toUser.assigned_hostel_id ? [toUser.assigned_hostel_id] : []);
        if (!toHostels.some(h => matchHostel(h, orderHostel))) {
            return res.status(403).json({
                success: false,
                code: 'FORBIDDEN_HOSTEL',
                error: `Selected delivery partner is not assigned to ${orderHostel}.`
            });
        }
    }

    await ensureRiderAvailabilityReady();
    const resolvedTargetName = toUser.name || 'Delivery Partner';
    if (!isRiderOnline(toAdminId)) {
        return res.status(400).json({
            success: false,
            error: `Cannot transfer delivery to ${resolvedTargetName}: Delivery partner is currently OFFLINE and cannot receive orders.`
        });
    }

    // Direct assignment if owner/store manager OR self-claiming an unassigned order
    if (isOwnerOrStoreMgr || (!currentlyAssignedId && toAdminId === reqAdminId)) {
        try {
            const updated = await supabaseDb.orders.directAssign(
                orderId,
                toAdminId,
                resolvedTargetName,
                reqAdminName,
                toUser.phone || ''
            );
            cache.invalidateOrders();

            broadcastOrderClaimed({
                orderId,
                hostel_id: extractHostelId(updated),
                userId: updated?.user_id || null,
                adminId: toAdminId,
                adminName: resolvedTargetName,
                adminPhone: toUser.phone || '',
                claimedAt: updated.delivery_assignment?.claimed_at || new Date().toISOString()
            });

            if (updated.status) {
                broadcastStatusUpdate(orderId, updated.status, resolvedTargetName, { hostel_id: extractHostelId(updated) });
            }

            pushService.notifyOrderClaimed(orderId, resolvedTargetName, reqAdminId, extractHostelId(updated)).catch(() => { });

            return res.json({
                success: true,
                message: `Order successfully assigned to ${resolvedTargetName}`,
                order: updated
            });
        } catch (err) {
            console.error('[Direct Assign Error]:', err.message);
            return res.status(500).json({ success: false, error: 'Failed to assign order.' });
        }
    }

    // Standard peer-to-peer transfer request from one runner to another
    const fromAdminId = currentlyAssignedId || reqAdminId;
    const fromAdminName = currentMeta.assigned_to_name || reqAdminName;

    if (!isRiderOnline(fromAdminId)) {
        return res.status(400).json({
            success: false,
            error: 'You cannot transfer deliveries while OFFLINE. Switch your duty status to ON DUTY first.'
        });
    }

    try {
        const updated = await supabaseDb.orders.requestTransfer(
            orderId,
            fromAdminId,
            fromAdminName,
            toAdminId,
            resolvedTargetName,
            reason
        );
        cache.invalidateOrders();

        // Broadcast WebSocket transfer alert
        broadcastTransferRequested({
            orderId,
            hostel_id: extractHostelId(order),
            fromId: fromAdminId,
            fromName: fromAdminName,
            toId: toAdminId,
            toName: resolvedTargetName,
            reason
        });

        // Send high-priority Push Notification to recipient device (wakes up even if closed)
        pushService.notifyTransferRequest({
            orderId,
            fromId: fromAdminId,
            fromName: fromAdminName,
            toId: toAdminId,
            toName: resolvedTargetName,
            reason
        }).catch(() => { });

        res.json({
            success: true,
            message: `Transfer request sent to ${resolvedTargetName}`,
            order: updated
        });
    } catch (err) {
        console.error('[Transfer Request Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to send transfer request.' });
    }
});

// POST /api/orders/:orderId/transfer/respond (Accept or Decline transfer request)
router.post('/:orderId/transfer/respond', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person'), async (req, res) => {
    const { orderId } = req.params;
    const { accept } = req.body;
    const adminId = req.admin.id;
    const adminName = req.admin.name || 'Delivery Rider';

    try {
        const existingOrder = await supabaseDb.orders.getOrderById(orderId);
        if (!existingOrder) {
            return res.status(404).json({ success: false, error: 'Order not found' });
        }
        if (!canAdminAccessOrder(req.admin, existingOrder)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: Order belongs to another hostel.' });
        }
        const pendingToId = existingOrder.delivery_assignment?.transfer?.to_id || supabaseDb.orders.parseDeliveryMeta(existingOrder.rider_name)?.transfer?.to_id;
        if (!req.admin.is_owner && (!pendingToId || pendingToId !== adminId)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: Only the intended transfer recipient may respond.' });
        }

        await ensureRiderAvailabilityReady();
        if (accept && !isRiderOnline(adminId)) {
            return res.status(400).json({
                success: false,
                error: 'You cannot accept delivery transfers while OFFLINE. Please switch your duty status to ON DUTY first.'
            });
        }

        const updated = await supabaseDb.orders.respondTransfer(
            orderId,
            adminId,
            Boolean(accept),
            adminName
        );
        cache.invalidateOrders();

        // Broadcast WebSocket update to all admin sessions
        broadcastTransferResolved({
            orderId,
            hostel_id: extractHostelId(existingOrder),
            toId: adminId,
            toName: adminName,
            accepted: Boolean(accept)
        });

        // Send Push Notification back to original sender
        if (updated.previous_transfer?.from_id) {
            pushService.notifyTransferResolved(
                orderId,
                adminName,
                Boolean(accept),
                updated.previous_transfer.from_id
            ).catch(() => { });
        }

        res.json({
            success: true,
            message: accept
                ? `You have accepted delivery of order #${orderId.replace('order_', '').slice(0, 8)}`
                : `Transfer declined`,
            order: updated
        });
    } catch (err) {
        console.error('[Transfer Response Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to respond to transfer request.' });
    }
});

// POST /api/orders/:orderId/transfer/direct (Owner & Store Manager Direct Reassignment)
router.post('/:orderId/transfer/direct', requireAdmin, requireRole('owner', 'store_manager'), async (req, res) => {
    const { orderId } = req.params;
    const { targetAdminId, targetAdminName } = req.body;

    if (!targetAdminId) {
        return res.status(400).json({ success: false, error: 'Target delivery person is required' });
    }

    try {
        const order = await supabaseDb.orders.getOrderById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, error: 'Order not found' });
        }
        if (!canAdminAccessOrder(req.admin, order)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: Cannot reassign orders outside your assigned hostel.' });
        }
        const orderStatusLower = String(order.status || '').trim().toLowerCase();
        if (orderStatusLower === 'delivered' || orderStatusLower === 'cancelled') {
            return res.status(400).json({ success: false, error: `Cannot reassign an order that is already ${order.status}.` });
        }

        const targetUser = await supabaseDb.users.getUserById(targetAdminId);
        if (!targetUser || (targetUser.account_status && targetUser.account_status !== 'ACTIVE')) {
            return res.status(404).json({ success: false, error: 'Target staff member not found or inactive.' });
        }
        const targetRoles = resolveAdminRoles(targetUser);
        const targetIsOwner = Boolean(targetUser.is_owner) || targetRoles.includes('owner');
        const hasDelivery = targetRoles.includes('delivery_person') || targetIsOwner;
        if (!hasDelivery) {
            return res.status(400).json({ success: false, error: 'Selected staff member is not assigned the delivery role' });
        }
        const orderHostel = extractHostelId(order);
        if (!targetIsOwner) {
            const targetHostels = (Array.isArray(targetUser.assigned_hostels) && targetUser.assigned_hostels.length > 0)
                ? targetUser.assigned_hostels
                : (targetUser.assigned_hostel_id ? [targetUser.assigned_hostel_id] : []);
            if (!targetHostels.some(h => matchHostel(h, orderHostel))) {
                return res.status(403).json({
                    success: false,
                    code: 'FORBIDDEN_HOSTEL',
                    error: `Selected delivery partner is not assigned to ${orderHostel}.`
                });
            }
        }

        await ensureRiderAvailabilityReady();
        if (!isRiderOnline(targetAdminId)) {
            return res.status(400).json({
                success: false,
                error: `Cannot assign delivery to ${targetUser.name || targetAdminName || 'selected partner'}: Delivery partner is currently OFFLINE and cannot receive orders.`
            });
        }

        const targetAdminPhone = targetUser.phone || '';
        const resolvedTargetName = targetUser.name || 'Delivery Partner';
        const updated = await supabaseDb.orders.directAssign(
            orderId,
            targetAdminId,
            resolvedTargetName,
            req.admin.name,
            targetAdminPhone
        );
        cache.invalidateOrders();

        broadcastOrderClaimed({
            orderId,
            hostel_id: extractHostelId(updated),
            userId: updated?.user_id || null,
            adminId: targetAdminId,
            adminName: resolvedTargetName,
            adminPhone: targetAdminPhone,
            claimedAt: updated.delivery_assignment?.claimed_at || new Date().toISOString()
        });

        // Broadcast status update so polling admins detect the reassignment immediately
        if (updated.status) {
            broadcastStatusUpdate(orderId, updated.status, resolvedTargetName, { hostel_id: extractHostelId(updated) });
        }

        pushService.notifyOrderClaimed(orderId, resolvedTargetName, req.admin?.id || null, extractHostelId(updated)).catch(() => { });

        res.json({
            success: true,
            message: `Order directly assigned to ${resolvedTargetName}`,
            order: updated
        });
    } catch (err) {
        console.error('[Direct Transfer Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to reassign delivery order.' });
    }
});

// POST /api/orders/admin/:orderId/edit (Edit Order Items & Manage Unavailable Stock - Owner & Store Manager only)
async function handleAdminOrderEdit(req, res) {
    const { orderId } = req.params;
    const { items, reason, notes, restockRemoved } = req.body;
    const adminId = req.admin?.id || 'admin';
    const adminName = req.admin?.name || 'Store Manager';

    if (!Array.isArray(items)) {
        return res.status(400).json({ success: false, error: 'Items array is required.' });
    }

    try {
        const existingOrder = await supabaseDb.orders.getOrderById(orderId);
        if (!existingOrder) {
            return res.status(404).json({ success: false, error: 'Order not found.' });
        }
        if (!canAdminAccessOrder(req.admin, existingOrder)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: You cannot modify orders from another hostel.' });
        }

        const updatedOrder = await supabaseDb.orders.editOrderItems(orderId, {
            items,
            reason: reason || 'Item Out of Stock at Campus Dark Store',
            notes: notes || '',
            restockRemoved: restockRemoved !== false,
            editedBy: adminId,
            editedByName: adminName
        });

        // Broadcast real-time WebSocket update to both admin dashboard and student tracking
        broadcastOrderEdited(orderId, updatedOrder, updatedOrder.latest_edit);

        res.json({
            success: true,
            message: 'Order items updated successfully.',
            order: updatedOrder
        });
    } catch (err) {
        const isClientErr = /not found|stock|quantity|invalid|empty|cannot edit/i.test(err.message || '');
        res.status(isClientErr ? 400 : 500).json({ success: false, error: isClientErr ? err.message : 'Failed to update order items.' });
    }
}
router.post('/admin/:orderId/edit', requireAdmin, requireRole('owner', 'store_manager'), handleAdminOrderEdit);
router.post('/:orderId/edit', requireAdmin, requireRole('owner', 'store_manager'), handleAdminOrderEdit);

// ===== USER / ADMIN PROTECTED ROUTES =====

// GET /api/orders (Fetch hostel-scoped orders - ADMIN ONLY)
router.get('/', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person', 'cook'), async (req, res) => {
    try {
        const orders = await supabaseDb.orders.getAllOrders();
        const foodOrderService = require('../services/foodOrderService');
        const forceNotes = req.query.force === 'true';
        const [foodMeta, orderNotes] = await Promise.all([
            foodOrderService.syncFoodMetaFromCloud(forceNotes).catch(() => ({})),
            (typeof supabaseDb.orders.loadOrderNotesCloud === 'function' ? supabaseDb.orders.loadOrderNotesCloud(forceNotes) : Promise.resolve({})).catch(() => ({}))
        ]);
        const cookOnly = isCookOnlyOrdersCaller(req.admin);
        const scopedOrders = (orders || []).filter(o => {
            if (!canAdminAccessOrder(req.admin, o)) return false;
            if (cookOnly && o.cook_id !== req.admin.id) return false;
            return true;
        });
        const enriched = scopedOrders.map(o => {
            const meta = (foodMeta && (foodMeta[o.id] || foodMeta[o.id?.replace(/^order_/, '')])) || null;
            const items = Array.isArray(o.items) ? o.items : [];
            const hasFoodItem = items.some(it => foodOrderService.isFoodProduct(it));
            const hasGenuineFoodMeta = Boolean(meta && Array.isArray(meta.food_items) && meta.food_items.length > 0);
            const isFood = Boolean(hasGenuineFoodMeta || hasFoodItem || o.is_food_order === true);
            const { special_instructions: resolvedInstr, recommendations: resolvedRec } = resolveOrderTextNotes(o, meta, orderNotes);
            return {
                ...o,
                is_food_order: isFood,
                special_instructions: resolvedInstr,
                instructions: resolvedInstr,
                recommendations: resolvedRec,
                estimated_delivery_mins: isFood ? (Number(o.prep_time_minutes || meta?.prep_time_minutes) || 11) : 5,
                cook_name: o.cook_name || meta?.cook_name || null,
                cook_id: o.cook_id || meta?.cook_id || null,
                food_status: o.food_status || meta?.food_status || meta?.status || null,
                cook_acceptance_status: o.cook_acceptance_status || meta?.cook_acceptance_status || null,
                last_rejected_by_cook_name: o.cook_rejected_by || meta?.last_rejected_by_cook_name || null,
                last_rejection_reason: o.cook_rejection_reason || meta?.last_rejection_reason || ''
            };
        });

        // Only inject standalone foodMeta rows when PostgreSQL client is unconfigured (never resurrect deleted SQL orders)
        const existingIds = new Set(enriched.map(o => String(o.id)));
        if (!getSupabaseClient() && foodMeta) {
            for (const [metaId, m] of Object.entries(foodMeta)) {
                if (!m || !Array.isArray(m.food_items) || m.food_items.length === 0) continue;
                if (!canAdminAccessOrder(req.admin, m)) continue;
                if (cookOnly && m.cook_id !== req.admin.id) continue;
                const oid = m.order_id || metaId;
                if (!existingIds.has(oid)) {
                    enriched.unshift({
                        id: oid,
                        user_id: m.customer_phone || 'guest',
                        customer_name: m.customer_name,
                        customer_phone: m.customer_phone,
                        customer_email: m.customer_email,
                        delivery_address: m.delivery_address,
                        hostel_id: m.hostel_id || 'BH-13',
                        room_number: m.room_number || '',
                        items: m.food_items || [],
                        total: m.total_amount || 0,
                        total_amount: m.total_amount || 0,
                        payment_status: m.payment_status || 'paid',
                        payment_method: m.payment_method || 'UPI',
                        status: m.status || 'Cooking',
                        created_at: m.created_at || m.order_date,
                        is_food_order: true,
                        special_instructions: m.special_instructions || m.instructions || '',
                        instructions: m.special_instructions || m.instructions || '',
                        recommendations: m.recommendations || m.customer_recommendations || '',
                        estimated_delivery_mins: 11,
                        cook_name: m.cook_name || null,
                        cook_id: m.cook_id || null,
                        food_status: m.food_status || m.status || 'Pending Cook Acceptance',
                        cook_acceptance_status: m.cook_acceptance_status || m.food_status || m.status || 'Pending Cook Acceptance'
                    });
                    existingIds.add(oid);
                }
            }
        }

        res.json({ orders: enriched });
    } catch (err) {
        console.error('[Orders Fetch Error]:', err.message);
        res.status(500).json({ error: 'Failed to fetch orders.' });
    }
});

// GET /api/orders/detail/:orderId (Auth verified BEFORE lookup to prevent order ID enumeration)
router.get('/detail/:orderId', async (req, res) => {
    const { orderId } = req.params;
    try {
        // Authorization Guard: Hostel-scoped Admin or Verified Order Owner
        const actor = await resolveRequestActor(req);
        if (!actor.isAdmin && !actor.isCustomer && !actor.guestId) {
            return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to view order details.' });
        }

        const order = await supabaseDb.orders.getOrderById(orderId);
        if (!order) return res.status(404).json({ error: 'Order not found' });

        const isGuestOwner = Boolean(actor.guestId && (order.guest_id === actor.guestId || order.user_id === actor.guestId));
        const isOwner = actor.isAdmin ? canAdminAccessOrder(actor, order) : (isOwnerMatch(actor, order.user_id, order.customer_phone) || isGuestOwner);

        if (!isOwner) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Access denied to order details.' });
        }

        let meta = null;
        let orderNotes = {};
        try {
            const forceNotes = req.query.force === 'true';
            const [foodMeta, notes] = await Promise.all([
                foodOrderService.syncFoodMetaFromCloud(forceNotes).catch(() => ({})),
                (typeof supabaseDb.orders.loadOrderNotesCloud === 'function' ? supabaseDb.orders.loadOrderNotesCloud(forceNotes) : Promise.resolve({})).catch(() => ({}))
            ]);
            meta = (foodMeta && (foodMeta[order.id] || foodMeta[order.id?.replace(/^order_/, '')])) || null;
            orderNotes = notes || {};
        } catch (e) { }
        const hasFoodMeta = Boolean(meta && Array.isArray(meta.food_items) && meta.food_items.length > 0);
        const isFood = Boolean(hasFoodMeta || order.is_food_order === true || (order.items || []).some(it => foodOrderService.isFoodProduct(it)));
        const { special_instructions: resolvedInstr, recommendations: resolvedRec } = resolveOrderTextNotes(order, meta, orderNotes);

        res.json({
            ...order,
            is_food_order: isFood,
            special_instructions: resolvedInstr,
            instructions: resolvedInstr,
            recommendations: resolvedRec,
            cook_name: order.cook_name || meta?.cook_name || null,
            cook_id: order.cook_id || meta?.cook_id || null,
            food_status: order.food_status || meta?.food_status || meta?.status || null,
            cook_acceptance_status: order.cook_acceptance_status || meta?.cook_acceptance_status || null
        });
    } catch (err) {
        console.error('[Order Detail Error]:', err.message);
        res.status(500).json({ error: 'Failed to fetch order details.' });
    }
});

// GET /api/orders/:userId (User orders - requires verified owner or hostel-scoped admin session)
router.get('/:userId', async (req, res) => {
    const { userId } = req.params;

    const actor = await resolveRequestActor(req);
    if (!actor.isAdmin && !actor.isCustomer) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to view order history.' });
    }
    if (!isOwnerMatch(actor, userId)) {
        console.warn(`[SECURITY AUDIT] IDOR_PREVENTED: Actor ${actor.userId} attempted to access orders of ${userId}`);
        return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Unauthorized to view orders for this user.' });
    }

    try {
        let { active, past } = await supabaseDb.orders.getOrdersByUser(userId);
        if (actor.isAdmin && !actor.isOwner) {
            active = (active || []).filter(o => canAdminAccessOrder(actor, o));
            past = (past || []).filter(o => canAdminAccessOrder(actor, o));
        }

        // Re-partition cleanly so Delivered/Cancelled orders never linger in active
        const allOrders = [...(active || []), ...(past || [])];
        const uniqueMap = new Map();
        for (const o of allOrders) {
            if (o && o.id) uniqueMap.set(o.id, o);
        }
        const uniqueOrders = Array.from(uniqueMap.values());
        const foodOrderService = require('../services/foodOrderService');
        const forceFresh = req.query.force === 'true';
        const anyMaybeFood = uniqueOrders.some(o =>
            o.is_food_order === true ||
            Boolean(o.food_status || o.cook_id) ||
            (Array.isArray(o.items) && o.items.some(it => foodOrderService.isFoodProduct(it))) ||
            (o.delivery_address && o.delivery_address.toLowerCase().includes("quick's instant food"))
        );
        const needsNotesLookup = uniqueOrders.some(o => !o.special_instructions && !o.recommendations);
        const [foodMeta, orderNotes] = await Promise.all([
            anyMaybeFood ? foodOrderService.syncFoodMetaFromCloud(forceFresh).catch(() => ({})) : Promise.resolve({}),
            needsNotesLookup && typeof supabaseDb.orders.loadOrderNotesCloud === 'function'
                ? supabaseDb.orders.loadOrderNotesCloud(forceFresh).catch(() => ({}))
                : Promise.resolve({})
        ]);
        const enrichOrder = o => {
            const meta = (foodMeta && (foodMeta[o.id] || foodMeta[o.id?.replace(/^order_/, '')])) || null;
            const hasFoodItems = Boolean(meta && Array.isArray(meta.food_items) && meta.food_items.length > 0);
            const isFood = Boolean(hasFoodItems || o.is_food_order === true);
            const { special_instructions: resolvedInstr, recommendations: resolvedRec } = resolveOrderTextNotes(o, meta, orderNotes);
            return {
                ...o,
                is_food_order: isFood,
                special_instructions: resolvedInstr,
                instructions: resolvedInstr,
                recommendations: resolvedRec,
                food_status: o.food_status || meta?.food_status || meta?.status || null,
                cook_acceptance_status: o.cook_acceptance_status || meta?.cook_acceptance_status || null,
                cook_name: o.cook_name || meta?.cook_name || null,
                prep_time_minutes: o.prep_time_minutes || meta?.prep_time_minutes || null,
                estimated_delivery_mins: isFood ? (Number(o.prep_time_minutes || meta?.prep_time_minutes) || 11) : 5
            };
        };
        const cleanActive = uniqueOrders.filter(o => !['Delivered', 'Cancelled', 'delivered', 'cancelled'].includes(o.status)).map(enrichOrder);
        const cleanPast = uniqueOrders.filter(o => ['Delivered', 'Cancelled', 'delivered', 'cancelled'].includes(o.status)).map(enrichOrder);

        res.setHeader('Cache-Control', 'no-cache, private');
        res.json({ active: cleanActive, past: cleanPast });
    } catch (err) {
        console.error('[User Orders Error]:', err.message);
        res.status(500).json({ error: 'Failed to fetch user orders.' });
    }
});

// GET /api/orders/:userId/active (Fetch latest active order with verified session ownership)
router.get('/:userId/active', async (req, res) => {
    const { userId } = req.params;
    if (!userId || userId === 'null' || userId === 'undefined') {
        return res.json({ active: null });
    }
    const actor = await resolveRequestActor(req);
    if (!actor.isAdmin && !actor.isCustomer) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to view active order.' });
    }
    if (!isOwnerMatch(actor, userId)) {
        return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Unauthorized to access active order for another user.' });
    }
    try {
        const activeOrder = await cache.wrap(`active_order:${userId}`, async () => {
            const supabase = getSupabaseClient();
            if (!supabase) return null;
            const { data, error } = await supabase
                .from('orders')
                .select('id, user_id, status, total, delivery_address, rider_name, created_at')
                .eq('user_id', userId)
                .not('status', 'in', '("Delivered","Cancelled","delivered","cancelled")')
                .order('created_at', { ascending: false })
                .limit(1);

            if (error || !data || data.length === 0) return null;
            const o = data[0];
            const fullOrder = await supabaseDb.orders.getOrderById(o.id);
            if (fullOrder) {
                const meta = fullOrder.delivery_assignment || supabaseDb.orders.parseDeliveryMeta(fullOrder.rider_name);
                const foodOrderService = require('../services/foodOrderService');
                const maybeFood = Boolean(
                    fullOrder.is_food_order === true ||
                    fullOrder.food_status ||
                    fullOrder.cook_id ||
                    (Array.isArray(fullOrder.items) && fullOrder.items.some(it => foodOrderService.isFoodProduct(it))) ||
                    (fullOrder.delivery_address && fullOrder.delivery_address.toLowerCase().includes("quick's instant food"))
                );
                const needsNotes = !fullOrder.special_instructions && !fullOrder.recommendations;
                const [foodMeta, orderNotes] = await Promise.all([
                    maybeFood ? foodOrderService.syncFoodMetaFromCloud(false).catch(() => ({})) : Promise.resolve({}),
                    needsNotes && typeof supabaseDb.orders.loadOrderNotesCloud === 'function'
                        ? supabaseDb.orders.loadOrderNotesCloud(false).catch(() => ({}))
                        : Promise.resolve({})
                ]);
                const fm = (foodMeta && (foodMeta[o.id] || foodMeta[o.id?.replace(/^order_/, '')])) || null;
                const hasFoodItems = Boolean(fm && Array.isArray(fm.food_items) && fm.food_items.length > 0);
                const isFood = Boolean(hasFoodItems || fullOrder.is_food_order === true || (fullOrder.delivery_address && fullOrder.delivery_address.toLowerCase().includes("quick's instant food")));
                const { special_instructions: resolvedInstr, recommendations: resolvedRec } = resolveOrderTextNotes(fullOrder, fm, orderNotes);
                return {
                    ...fullOrder,
                    is_food_order: isFood,
                    special_instructions: resolvedInstr,
                    instructions: resolvedInstr,
                    recommendations: resolvedRec,
                    food_status: fullOrder.food_status || fm?.food_status || fm?.status || null,
                    cook_acceptance_status: fullOrder.cook_acceptance_status || fm?.cook_acceptance_status || null,
                    cook_name: fullOrder.cook_name || fm?.cook_name || null,
                    prep_time_minutes: fullOrder.prep_time_minutes || fm?.prep_time_minutes || null,
                    estimated_delivery_mins: isFood ? (Number(fullOrder.prep_time_minutes || fm?.prep_time_minutes) || 11) : 5,
                    rider_name: supabaseDb.orders.formatRiderDisplayName(fullOrder.rider_name, 'Alex'),
                    rider_phone: meta.phone || null,
                    delivery_assignment: meta
                };
            }
            const meta = supabaseDb.orders.parseDeliveryMeta(o.rider_name);
            const foodOrderService = require('../services/foodOrderService');
            const maybeFoodFallback = Boolean(o.is_food_order === true || (o.delivery_address && o.delivery_address.toLowerCase().includes("quick's instant food")));
            const [foodMeta, orderNotes] = await Promise.all([
                maybeFoodFallback ? foodOrderService.syncFoodMetaFromCloud(false).catch(() => ({})) : Promise.resolve({}),
                typeof supabaseDb.orders.loadOrderNotesCloud === 'function' ? supabaseDb.orders.loadOrderNotesCloud(false).catch(() => ({})) : Promise.resolve({})
            ]);
            const hasFoodItems = Boolean(foodMeta && foodMeta[o.id] && Array.isArray(foodMeta[o.id].food_items) && foodMeta[o.id].food_items.length > 0);
            const isFood = Boolean(hasFoodItems || (o.is_food_order === true && o.delivery_address && o.delivery_address.toLowerCase().includes("quick's instant food")));
            return {
                ...o,
                is_food_order: isFood,
                estimated_delivery_mins: isFood ? 11 : 5,
                rider_name: supabaseDb.orders.formatRiderDisplayName(o.rider_name, 'Alex'),
                rider_phone: meta.phone || null,
                delivery_assignment: meta
            };
        }, 5000); // 5-second single-flight micro-cache (eliminates 80%+ DB egress)

        if (activeOrder && actor.isAdmin && !actor.isOwner && !canAdminAccessOrder(actor, activeOrder)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN_HOSTEL', error: 'Access denied: Active order belongs to another hostel.' });
        }

        res.setHeader('Cache-Control', 'no-cache, private');
        res.json({ active: activeOrder || null });
    } catch (err) {
        console.error('[Active Order Error]:', err.message);
        res.status(500).json({ error: 'Failed to fetch active order.' });
    }
});

// POST /api/orders/:orderId/status (Update order status - ADMIN/DELIVERY ONLY, hostel-scoped)
router.post('/:orderId/status', requireAdmin, requireRole('owner', 'store_manager', 'delivery_person'), async (req, res) => {
    const { orderId } = req.params;
    const { status } = req.body;

    if (!status) return res.status(400).json({ error: 'status is required' });

    try {
        const existingOrder = await supabaseDb.orders.getOrderById(orderId);
        if (!existingOrder) {
            return res.status(404).json({ error: 'Order not found' });
        }
        if (!canAdminAccessOrder(req.admin, existingOrder)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: You cannot modify orders from another hostel.' });
        }

        const fm = await foodOrderService.syncFoodMetaFromCloud(true).catch(() => ({}));
        const cleanId = String(orderId || '').replace(/^#/, '').trim();
        const fKey = Object.keys(fm || {}).find(k =>
            k === cleanId || k === `order_${cleanId}` || cleanId === `order_${k}`
        );
        const isFoodOrderSec = Boolean(
            fKey ||
            existingOrder?.is_food_order === true ||
            (Array.isArray(existingOrder?.items) && existingOrder.items.some(it => foodOrderService?.isFoodProduct?.(it)))
        );
        const updateOptsSec = {};
        let updatedFoodSec = null;
        if (isFoodOrderSec && typeof foodOrderService?.updateFoodOrderStatus === 'function') {
            const mappedFoodSec = foodOrderService.normalizeFoodStatus(status);
            updateOptsSec.is_food_order = true;
            updateOptsSec.food_status = mappedFoodSec;
            updatedFoodSec = await foodOrderService.updateFoodOrderStatus(
                fKey || existingOrder.id || orderId,
                mappedFoodSec,
                req.admin?.name || 'Admin',
                req.body.reason || '',
                { fromMainOrderDrawer: true, allowIdempotent: true, skipMainOrderSync: true, suppressBroadcasts: true, overrideMainStatus: status, actor: req.admin }
            );
            if (updatedFoodSec) {
                if (updatedFoodSec.completed_at !== undefined) updateOptsSec.completed_at = updatedFoodSec.completed_at;
                if (updatedFoodSec.cancelled_at !== undefined) updateOptsSec.cancelled_at = updatedFoodSec.cancelled_at;
                if (Array.isArray(updatedFoodSec.status_history)) updateOptsSec.status_history = updatedFoodSec.status_history;
            }
        }
        const updated = await supabaseDb.orders.updateStatus(orderId, status, updateOptsSec);
        if (Array.isArray(fallbackOrdersCache)) {
            const altId = orderId.startsWith('order_') ? orderId.replace('order_', '') : `order_${orderId}`;
            const o = fallbackOrdersCache.find(x => x.id === orderId || x.id === altId);
            if (o) {
                o.status = updated?.status || status;
                if (updatedFoodSec?.food_status) o.food_status = updatedFoodSec.food_status;
            }
        }
        fallbackAnalyticsCache = null;
        fallbackAnalyticsByScope = {};
        cache.invalidateOrders();
        const existingRider = updated?.rider_name
            ? (typeof updated.rider_name === 'string' && updated.rider_name.startsWith('{') ? (JSON.parse(updated.rider_name).name || 'Alex') : updated.rider_name)
            : (req.body.rider_name || 'Alex');
        if (updatedFoodSec && typeof broadcastFoodStatusUpdate === 'function') {
            try {
                broadcastFoodStatusUpdate({
                    orderId: updated?.id || orderId,
                    status: updatedFoodSec.food_status || updatedFoodSec.status,
                    updatedBy: req.admin?.name || 'Admin',
                    reason: req.body?.reason || '',
                    order: updatedFoodSec
                });
            } catch (e) { }
        }
        broadcastStatusUpdate(updated?.id || orderId, updated?.status || status, existingRider, {
            hostel_id: extractHostelId(updated),
            is_food_order: Boolean(updatedFoodSec || updated?.is_food_order),
            food_status: updatedFoodSec?.food_status || updated?.food_status || null
        });
        res.json({ success: true, order: { ...(updatedFoodSec || {}), ...updated, status: updated?.status || status } });
    } catch (err) {
        console.error('[Update Order Status Error]:', err.message);
        const errStatus = err.status || 500;
        res.status(errStatus).json({ success: false, ...(err.code ? { code: err.code } : {}), error: err.status ? err.message : 'Failed to update order status.' });
    }
});

// POST /api/orders/:orderId/cancel (Cancel order)
router.post('/:orderId/cancel', async (req, res) => {
    const { orderId } = req.params;
    const { reason } = req.body;

    try {
        // Authorization Guard: Hostel-scoped Admin or Verified Order Owner (auth checked before lookup)
        const actor = await resolveRequestActor(req);
        if (!actor.isAdmin && !actor.isCustomer) {
            return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to cancel this order.' });
        }

        const order = await supabaseDb.orders.getOrderById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, error: 'Order not found.' });
        }

        const isAllowedAdmin = actor.isAdmin && !isCookOnlyOrdersCaller(actor) && canAdminAccessOrder(actor, order);
        const isOwner = !actor.isAdmin && isOwnerMatch(actor, order.user_id, order.customer_phone);

        if (!isAllowedAdmin && !isOwner) {
            console.warn(`[SECURITY AUDIT] UNAUTHORIZED_ORDER_CANCEL_ATTEMPT: orderId=${orderId} | actorUserId=${actor.userId} | orderUserId=${order.user_id} | ip=${req.ip}`);
            return res.status(403).json({
                success: false,
                code: 'FORBIDDEN',
                error: 'You do not have permission to cancel this order.'
            });
        }

        const isFoodCancel = Boolean(
            order.is_food_order === true ||
            (Array.isArray(order.items) && order.items.some(it => foodOrderService?.isFoodProduct?.(it)))
        );
        const cancelSqlOpts = isFoodCancel ? {
            is_food_order: true,
            food_status: 'Cancelled',
            cancelled_at: new Date().toISOString()
        } : {};
        const result = await supabaseDb.orders.cancelOrder(orderId, reason || 'User requested cancellation', actor.isAdmin ? 'admin' : 'customer', cancelSqlOpts);
        try {
            const safeAdminRefund = (actor.isAdmin && req.body.refund_amount !== undefined && !isNaN(Number(req.body.refund_amount)))
                ? Math.max(0, Math.min(Number(order.total) || Number(req.body.refund_amount), Number(req.body.refund_amount)))
                : undefined;
            await foodOrderService.cancelFoodOrder(orderId, reason || 'User requested cancellation', actor.isAdmin ? 'admin' : 'customer', {
                skipMainOrderSync: true,
                ...(safeAdminRefund !== undefined ? { refund_amount: safeAdminRefund } : {})
            });
        } catch (e) { }
        if (Array.isArray(fallbackOrdersCache)) {
            const o = fallbackOrdersCache.find(x => x.id === orderId);
            if (o) o.status = 'Cancelled';
        }
        res.json({
            success: true,
            message: result.message || 'Order cancelled successfully',
            alreadyCancelled: result.alreadyCancelled || false,
            order: result.order,
            reason: reason || 'User requested cancellation'
        });
    } catch (err) {
        console.error('[Cancel Order Error]:', err.message);
        const isClientError = /cannot cancel|already out|delivered|already cancelled|not found/i.test(err.message);
        res.status(isClientError ? 400 : 500).json({
            success: false,
            error: isClientError ? err.message : 'Failed to cancel order.'
        });
    }
});

// POST /api/orders/:orderId/reorder (Reorder all items from past order into verified owner's cart)
router.post('/:orderId/reorder', async (req, res) => {
    const { orderId } = req.params;

    const actor = await resolveRequestActor(req);
    if (!actor.isAdmin && !actor.isCustomer) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to reorder.' });
    }

    try {
        const order = await supabaseDb.orders.getOrderById(orderId);
        if (!order) {
            return res.status(404).json({ error: 'Order not found' });
        }
        const allowedReorder = actor.isAdmin ? canAdminAccessOrder(actor, order) : isOwnerMatch(actor, order.user_id, order.customer_phone);
        if (!allowedReorder) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'You do not have permission to reorder this order.' });
        }
        const effectiveUserId = (actor.isOwner && req.body?.userId) ? req.body.userId : (actor.isAdmin ? order.user_id : actor.userId);

        const items = order.items || [];
        if (items.length === 0) {
            // Fallback: lookup items directly from order_items table
            const supabase = getSupabaseClient();
            const { data: dbItems } = await supabase
                .from('order_items')
                .select('product_id, quantity')
                .eq('order_id', orderId);

            if (dbItems && dbItems.length > 0) {
                for (const item of dbItems) {
                    if (item.product_id) {
                        await supabaseDb.cart.addItem(effectiveUserId, item.product_id, item.quantity || 1);
                    }
                }
            } else {
                return res.status(400).json({ error: 'No items found in this order to reorder' });
            }
        } else {
            for (const item of items) {
                const pid = item.product_id || item.id;
                const qty = item.quantity || 1;
                if (pid) {
                    await supabaseDb.cart.addItem(effectiveUserId, pid, qty);
                }
            }
        }

        const updatedCart = await supabaseDb.cart.getCart(effectiveUserId);
        res.json({
            success: true,
            message: 'All items from order successfully added to cart!',
            cart: updatedCart,
            reordered_count: (items.length || 1)
        });
    } catch (err) {
        console.error('[Reorder Route Error]:', err.message);
        res.status(500).json({ error: 'Failed to reorder items.' });
    }
});

// POST /api/orders/:orderId/change-address (Update active order delivery address)
router.post('/:orderId/change-address', async (req, res) => {
    const { orderId } = req.params;
    const { newAddress } = req.body;

    if (!newAddress) {
        return res.status(400).json({ error: 'newAddress is required' });
    }

    const actor = await resolveRequestActor(req);
    if (!actor.isAdmin && !actor.isCustomer) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to update delivery address.' });
    }

    try {
        const order = await supabaseDb.orders.getOrderById(orderId);
        if (!order) {
            return res.status(404).json({ error: 'Order not found' });
        }

        // Authorization Guard: Hostel-scoped non-cook Admin or Verified Order Owner
        const allowedAddrEdit = actor.isAdmin ? (!isCookOnlyOrdersCaller(actor) && canAdminAccessOrder(actor, order)) : isOwnerMatch(actor, order.user_id, order.customer_phone);
        if (!allowedAddrEdit) {
            console.warn(`[SECURITY AUDIT] UNAUTHORIZED_ADDRESS_CHANGE_ATTEMPT: orderId=${orderId} | actor=${actor.userId} | ip=${req.ip}`);
            return res.status(403).json({
                success: false,
                code: 'FORBIDDEN',
                error: 'You do not have permission to update the delivery address for this order.'
            });
        }
        if (!actor.isAdmin && ['out for delivery', 'delivered', 'cancelled'].includes(String(order.status || '').toLowerCase().trim())) {
            return res.status(400).json({
                success: false,
                code: 'ORDER_LOCKED',
                error: `Cannot change delivery address when order is already "${order.status}".`
            });
        }
        if (typeof newAddress !== 'string' || newAddress.trim().length < 5 || newAddress.trim().length > 250) {
            return res.status(400).json({ error: 'Valid delivery address (5-250 chars) is required.' });
        }
        if (!actor.isAdmin) {
            const origHostel = extractHostelId(order);
            const newHostelMatch = newAddress.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
            if (newHostelMatch) {
                const requestedHostel = normalizeHostelId(`${newHostelMatch[1]}-${newHostelMatch[2]}`);
                if (requestedHostel && origHostel && requestedHostel !== origHostel) {
                    return res.status(400).json({ success: false, error: `Cannot change delivery hostel from ${origHostel} to ${requestedHostel}.` });
                }
            }
        }

        const supabase = getSupabaseClient();
        const { data, error } = await supabase
            .from('orders')
            .update({ delivery_address: newAddress.trim() })
            .eq('id', orderId)
            .select()
            .single();

        if (error) throw error;
        cache.invalidateOrders();
        res.json({ success: true, message: 'Delivery address updated successfully', order: data });
    } catch (err) {
        console.error('[Change Address Error]:', err.message);
        res.status(500).json({ error: 'Failed to update delivery address.' });
    }
});

async function executeAdminOrderDelete(orderId, res) {
    try {
        const result = await supabaseDb.orders.deleteOrder(orderId);
        const canonicalId = String(orderId || '').replace(/^order_/, '');
        const deletedId = result?.deletedOrderId || orderId;
        if (Array.isArray(fallbackOrdersCache)) {
            fallbackOrdersCache = fallbackOrdersCache.filter(x =>
                x.id !== orderId &&
                x.id !== deletedId &&
                String(x.id || '').replace(/^order_/, '') !== canonicalId
            );
        }
        fallbackAnalyticsCache = null;
        fallbackAnalyticsByScope = {};
        cache.invalidateOrders();
        cache.invalidateProducts();
        try {
            if (typeof broadcastOrderDeleted === 'function') {
                broadcastOrderDeleted(deletedId);
                if (deletedId !== orderId) broadcastOrderDeleted(orderId);
            }
        } catch (e) { }
        console.log(`[Order Delete] Order #${deletedId} was permanently deleted by Owner`);
        res.json({
            success: true,
            message: `Order #${deletedId} was permanently deleted.`,
            orderId: deletedId
        });
    } catch (err) {
        console.error('[Delete Order Error]:', err.message);
        const statusCode = err.status || (/not found/i.test(err.message) ? 404 : 500);
        res.status(statusCode).json({ success: false, error: err.status ? err.message : 'Failed to delete order.' });
    }
}

// DELETE /api/orders/:orderId (Permanently delete order - Owner Only)
router.delete('/:orderId', requireAdmin, requireRole('owner'), async (req, res) => {
    await executeAdminOrderDelete(req.params.orderId, res);
});

// DELETE /api/orders/admin/:orderId (Permanently delete order alias - Owner Only)
router.delete('/admin/:orderId', requireAdmin, requireRole('owner'), async (req, res) => {
    await executeAdminOrderDelete(req.params.orderId, res);
});

module.exports = router;

