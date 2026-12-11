const express = require('express');
const router = express.Router();
const { requireAdmin, requireRole } = require('../middleware/adminAuth');
const supabaseDb = require('../db/supabaseDb');
const { getSupabaseClient } = require('../supabase');
const cache = require('../cache');
const { setRiderStatus, ensureReady: ensureRiderAvailabilityReady } = require('../services/riderAvailability');
const foodOrderService = require('../services/foodOrderService');
const { broadcastInventoryUpdate, broadcastHostelInventorySync, broadcastCatalogUpdate, flushRealtimeBroadcasts } = require('../realtime');

function isManagerOrOwner(admin) {
    if (!admin) return false;
    const roles = admin.roles || [];
    return Boolean(
        admin.is_owner ||
        admin.role === 'owner' ||
        roles.includes('owner') ||
        roles.includes('store_manager') ||
        roles.includes('inventory_manager')
    );
}

function getScopedHostelsForAdmin(admin) {
    if (!admin) return [];
    if (admin.is_owner || admin.role === 'owner' || (admin.roles || []).includes('owner')) {
        return null; // null = unrestricted (all hostels)
    }
    const list = Array.isArray(admin.assigned_hostels) && admin.assigned_hostels.length > 0
        ? admin.assigned_hostels
        : (admin.assigned_hostel_id ? [admin.assigned_hostel_id] : []);
    return Array.from(new Set(list.map(h => foodOrderService.normalizeHostelId(h)).filter(Boolean)));
}

function broadcastSiblingFoodInventory(productId, stockLeft, inStock, targetHostel) {
    if (typeof broadcastHostelInventorySync === 'function') {
        broadcastHostelInventorySync(productId, stockLeft, inStock, targetHostel);
        return;
    }
    try {
        const hostelGroupService = require('../services/hostelGroupService');
        const siblings = hostelGroupService.getSiblingHostels(targetHostel);
        for (const sib of siblings) {
            broadcastInventoryUpdate(productId, stockLeft, inStock, sib);
        }
    } catch (e) {
        broadcastInventoryUpdate(productId, stockLeft, inStock, targetHostel);
    }
}

async function buildEnrichedCooksList(reqAdmin, foodMetaOverride = null, { force = false } = {}) {
    await ensureRiderAvailabilityReady();
    const [, foodMeta, allStaff] = await Promise.all([
        foodOrderService.syncCookAvailabilityFromCloud(force),
        foodMetaOverride ? Promise.resolve(foodMetaOverride) : foodOrderService.syncFoodMetaFromCloud(force),
        supabaseDb.staff.getAllStaff()
    ]);
    const isOwner = Boolean(reqAdmin?.is_owner || (reqAdmin?.roles || []).includes('owner'));
    const adminHostels = getScopedHostelsForAdmin(reqAdmin);
    const managerMode = isManagerOrOwner(reqAdmin);

    const todayStr = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

    // Group active and completed food orders by cook_id (deduped)
    const cookOrdersMap = new Map();
    const seenOrders = new Set();
    Object.values(foodMeta || {}).forEach(entry => {
        if (!entry || !entry.cook_id) return;
        const cKey = foodOrderService.canonicalOrderKey(entry.order_id);
        if (!cKey || seenOrders.has(cKey)) return;
        seenOrders.add(cKey);
        if (!cookOrdersMap.has(entry.cook_id)) cookOrdersMap.set(entry.cook_id, []);
        cookOrdersMap.get(entry.cook_id).push(entry);
    });

    const cooks = (allStaff || [])
        .filter(s => foodOrderService.isCookStaff(s))
        .filter(s => {
            if (isOwner) return true;
            if (!managerMode) {
                return s.id === reqAdmin.id;
            }
            if (!adminHostels || adminHostels.length === 0) return false;
            return adminHostels.some(h => foodOrderService.isCookAuthorizedForHostel(s, h));
        })
        .map(s => {
            const parsed = foodOrderService.parseStaffRolesAndHostels(s);
            const availInfo = foodOrderService.getCookAvailability(s.id);
            const ordersForCook = cookOrdersMap.get(s.id) || [];

            const activeList = ordersForCook
                .filter(o => foodOrderService.COOK_WORKLOAD_STATUSES.has(foodOrderService.normalizeFoodStatus(o.food_status || o.status)))
                .map(o => ({
                    order_id: o.order_id,
                    hostel_id: o.hostel_id,
                    room_number: o.room_number,
                    status: foodOrderService.normalizeFoodStatus(o.food_status || o.status),
                    total: Number(o.total_order_amount) || 0,
                    created_at: o.created_at
                }));

            const cookingNow = ordersForCook.filter(o => {
                const st = foodOrderService.normalizeFoodStatus(o.food_status || o.status);
                return st === 'Cooking' || st === 'Preparing';
            }).length;

            const completedList = ordersForCook
                .filter(o => foodOrderService.normalizeFoodStatus(o.food_status || o.status) === 'Picked Up / Delivered')
                .map(o => ({
                    order_id: o.order_id,
                    hostel_id: o.hostel_id,
                    status: 'Picked Up / Delivered',
                    total: Number(o.total_order_amount) || 0,
                    completed_at: o.completed_at || o.updated_at || o.created_at
                }));

            const completedToday = completedList.filter(o => {
                const ts = o.completed_at ? new Date(new Date(o.completed_at).getTime() + 330 * 60000).toISOString().slice(0, 10) : '';
                return ts === todayStr;
            }).length;

            const cancelledCount = ordersForCook.filter(o => foodOrderService.normalizeFoodStatus(o.food_status || o.status) === 'Cancelled').length;
            const isDuty = availInfo.availability !== 'Offline' && s.account_status === 'ACTIVE';

            return {
                id: s.id,
                name: s.name,
                email: s.email,
                phone: s.phone || '',
                roles: parsed.roles,
                is_owner: parsed.isOwner,
                assigned_hostel_id: parsed.assignedHostels[0] || s.assigned_hostel_id || null,
                assigned_hostels: parsed.assignedHostels,
                can_manage_grocery_inventory: Boolean(parsed.permissions?.can_manage_grocery_inventory),
                availability: availInfo.availability,
                availability_mode: availInfo.mode || 'manual',
                duty_status: isDuty ? 'ON_DUTY' : 'OFF_DUTY',
                is_on_duty: isDuty,
                active_orders: activeList.length,
                currently_cooking: cookingNow,
                completed_orders: completedList.length,
                completed_today: completedToday,
                cancelled_orders: cancelledCount,
                active_orders_list: activeList,
                completed_orders_list: completedList.slice(0, 20)
            };
        });

    return cooks;
}

async function loadMergedFoodOrdersForAdmin(reqAdmin, queryFilters = {}, { force = false } = {}) {
    const [foodMeta, orderNotes] = await Promise.all([
        foodOrderService.syncFoodMetaFromCloud(force),
        (typeof supabaseDb.orders?.loadOrderNotesCloud === 'function' ? supabaseDb.orders.loadOrderNotesCloud(force) : Promise.resolve({})).catch(() => ({}))
    ]);
    const supabase = getSupabaseClient();
    const isOwner = Boolean(reqAdmin?.is_owner || (reqAdmin?.roles || []).includes('owner'));
    const managerMode = isManagerOrOwner(reqAdmin);
    const adminHostels = getScopedHostelsForAdmin(reqAdmin);

    let recentOrders = [];
    let sqlOrdersLoaded = false;
    if (supabase) {
        const foodOrderSlimSelect = 'id, user_id, customer_name, customer_phone, customer_email, delivery_address, hostel_id, status, food_status, cook_id, cook_name, cook_acceptance_status, cook_accepted_at, cook_rejected_by, cook_rejection_reason, cook_rejected_at, rejected_cooks, cook_assigned_at, cooking_started_at, ready_at, completed_at, cancelled_at, prep_time_minutes, special_instructions, recommendations, status_history, is_food_order, subtotal, delivery_fee, platform_fee, tax, total, payment_method, payment_status, refund_amount, rider_name, created_at, order_items(id, order_id, product_id, quantity, unit_price, products(id, name, category, subcategory, tags, prep_time_minutes, image_url, price))';
        try {
            const { data, error } = await supabase
                .from('orders')
                .select(foodOrderSlimSelect)
                .order('created_at', { ascending: false })
                .limit(500);
            if (!error && Array.isArray(data)) {
                recentOrders = data;
                sqlOrdersLoaded = true;
            } else {
                const retry = await supabase
                    .from('orders')
                    .select('*, order_items(*, products(*))')
                    .order('created_at', { ascending: false })
                    .limit(500);
                if (!retry.error && Array.isArray(retry.data)) {
                    recentOrders = retry.data;
                    sqlOrdersLoaded = true;
                }
            }
        } catch (e) {
            try {
                const { data, error } = await supabase
                    .from('orders')
                    .select('*')
                    .order('created_at', { ascending: false })
                    .limit(500);
                if (!error && Array.isArray(data)) {
                    recentOrders = data;
                    sqlOrdersLoaded = true;
                }
            } catch (e2) { }
        }
    }

    const dbOrdersByCanonId = new Map();
    recentOrders.forEach(o => {
        if (!o || !o.id) return;
        dbOrdersByCanonId.set(foodOrderService.canonicalOrderKey(o.id), o);
    });
    const oldestFetchedMs = recentOrders.length >= 500
        ? Math.min(...recentOrders.map(o => new Date(o.created_at || Date.now()).getTime()))
        : 0;

    const foodProductIndex = await cache.wrap('products:food_index', async () => {
        if (!supabase) return [];
        const { data: prods } = await supabase.from('products').select('id, name, category, subcategory, tags, prep_time_minutes, image_url');
        return (prods || []).filter(p => foodOrderService.isFoodProduct(p));
    }, 300000).catch(() => []);
    const foodProdMap = new Map((foodProductIndex || []).map(p => [p.id, p]));

    const mergedByCanonId = new Map();

    // 1. Ingest food_orders_registry entries enriched with live SQL columns (never resurrect deleted SQL orders)
    Object.values(foodMeta || {}).forEach(meta => {
        if (!meta || !meta.order_id) return;
        const cKey = foodOrderService.canonicalOrderKey(meta.order_id);
        if (!cKey) return;
        const dbO = dbOrdersByCanonId.get(cKey);
        if (sqlOrdersLoaded && !dbO) {
            const metaTs = new Date(meta.created_at || meta.order_date || 0).getTime();
            if (recentOrders.length < 500 || metaTs >= oldestFetchedMs) {
                // Order was deleted from public.orders in Supabase -> do not resurrect it
                return;
            }
        }
        const { hostelId, roomNumber } = foodOrderService.extractHostelAndRoom({
            hostel_id: meta.hostel_id || dbO?.hostel_id,
            delivery_address: meta.delivery_address || dbO?.delivery_address,
            room_number: meta.room_number
        });

        const rawKitchenStatus = dbO?.food_status || meta.food_status || meta.status || (dbO ? dbO.status : 'New Order');
        const foodStatus = foodOrderService.normalizeFoodStatus(rawKitchenStatus);

        const rawFoodItems = Array.isArray(meta.food_items) && meta.food_items.length > 0
            ? meta.food_items
            : ((dbO?.order_items || []).map(oi => {
                const p = oi.products || foodProdMap.get(oi.product_id);
                return {
                    id: oi.product_id,
                    name: p?.name || "Quick's Instant Food",
                    category: p?.category || "Quick's Instant Food",
                    subcategory: p?.subcategory || '',
                    quantity: Number(oi.quantity) || 1,
                    price: Number(oi.unit_price || p?.price || 0),
                    line_total: (Number(oi.quantity) || 1) * (Number(oi.unit_price || p?.price || 0)),
                    image_url: p?.image_url || ''
                };
            }));

        const totalOrderAmount = Number(dbO?.total ?? meta.total_order_amount ?? 0);
        const createdAt = dbO?.created_at || meta.created_at || new Date().toISOString();
        const prepMins = Number(dbO?.prep_time_minutes ?? meta.prep_time_minutes ?? 15);
        const isTerminal = foodOrderService.TERMINAL_STATUSES.has(foodStatus);
        const elapsedMins = Math.max(0, Math.round((Date.now() - new Date(createdAt).getTime()) / 60000));
        const isDelayed = !isTerminal && elapsedMins > prepMins;
        const isUrgent = !isTerminal && (elapsedMins >= Math.max(8, Math.round(prepMins * 0.75)) || foodStatus === 'Pending Assignment');

        const noteRec = orderNotes[dbO?.id || meta.order_id] || orderNotes[foodOrderService.canonicalOrderKey(dbO?.id || meta.order_id)] || null;
        const rawInstructions = [
            meta.special_instructions,
            meta.instructions,
            dbO?.special_instructions,
            dbO?.instructions,
            noteRec?.special_instructions
        ].find(v => typeof v === 'string' && v.trim() !== '') || '';
        const rawRecommendations = [
            meta.recommendations,
            meta.customer_recommendations,
            dbO?.recommendations,
            dbO?.customer_recommendations,
            noteRec?.recommendations
        ].find(v => typeof v === 'string' && v.trim() !== '') || '';
        const cookAcceptanceStatus = dbO?.cook_acceptance_status || meta.cook_acceptance_status || (
            foodStatus === 'Pending Assignment'
                ? 'Pending Assignment'
                : (['Pending Cook Acceptance', 'Assigned to Cook', 'New Order'].includes(foodStatus)
                    ? 'Pending Cook Acceptance'
                    : (foodStatus === 'Rejected by Cook' ? 'Rejected by Cook' : 'Accepted by Cook'))
        );

        mergedByCanonId.set(cKey, {
            ...meta,
            id: dbO?.id || meta.order_id,
            order_id: dbO?.id || meta.order_id,
            hostel_id: hostelId,
            room_number: roomNumber,
            customer_name: dbO?.customer_name || meta.customer_name || 'Student',
            customer_phone: dbO?.customer_phone || meta.customer_phone || '',
            customer_email: dbO?.customer_email || meta.customer_email || '',
            delivery_address: dbO?.delivery_address || meta.delivery_address || '',
            payment_method: dbO?.payment_method || meta.payment_method || 'Pay on Delivery',
            payment_status: dbO?.payment_status || meta.payment_status || 'pending',
            refund_amount: Number(dbO?.refund_amount ?? meta.refund_amount ?? 0),
            total_order_amount: totalOrderAmount,
            total: totalOrderAmount,
            food_items: rawFoodItems,
            instructions: rawInstructions,
            special_instructions: rawInstructions,
            recommendations: rawRecommendations,
            customer_recommendations: rawRecommendations,
            cook_id: dbO?.cook_id !== undefined && dbO.cook_id !== null ? dbO.cook_id : (meta.cook_id || null),
            cook_name: dbO?.cook_name || meta.cook_name || ((dbO?.cook_id || meta.cook_id) ? 'Assigned Cook' : 'Pending Assignment'),
            status: foodStatus,
            food_status: foodStatus,
            cook_acceptance_status: cookAcceptanceStatus,
            cook_accepted_at: dbO?.cook_accepted_at || meta.cook_accepted_at || meta.accepted_at || null,
            last_rejected_by_cook_name: dbO?.cook_rejected_by || meta.last_rejected_by_cook_name || null,
            last_rejection_reason: dbO?.cook_rejection_reason || meta.last_rejection_reason || '',
            last_rejected_at: dbO?.cook_rejected_at || meta.last_rejected_at || null,
            rejected_cooks: Array.isArray(dbO?.rejected_cooks) && dbO.rejected_cooks.length > 0
                ? dbO.rejected_cooks
                : (Array.isArray(meta.rejected_cooks) ? meta.rejected_cooks : []),
            main_order_status: dbO?.status || foodOrderService.toMainOrderStatus(foodStatus),
            prep_time_minutes: prepMins,
            cook_assigned_at: dbO?.cook_assigned_at || meta.cook_assigned_at || null,
            cooking_started_at: dbO?.cooking_started_at || meta.cooking_started_at || null,
            ready_at: dbO?.ready_at || meta.ready_at || null,
            completed_at: dbO?.completed_at || meta.completed_at || null,
            cancelled_at: dbO?.cancelled_at || meta.cancelled_at || null,
            status_history: Array.isArray(dbO?.status_history) && dbO.status_history.length > 0
                ? dbO.status_history
                : (Array.isArray(meta.status_history) ? meta.status_history : []),
            available_actions: foodOrderService.getAvailableActionsForStatus(foodStatus),
            elapsed_minutes: elapsedMins,
            awaiting_acceptance_minutes: ['Pending Cook Acceptance', 'Pending Assignment'].includes(foodStatus) ? elapsedMins : 0,
            is_delayed: isDelayed,
            is_urgent: isUrgent,
            created_at: createdAt,
            updated_at: meta.updated_at || createdAt,
            is_food_order: true
        });
    });

    // 2. Also inspect PostgreSQL recentOrders with is_food_order=true or Instant Food order_items not yet in foodMeta
    recentOrders.forEach(dbO => {
        if (!dbO || !dbO.id) return;
        const cKey = foodOrderService.canonicalOrderKey(dbO.id);
        if (mergedByCanonId.has(cKey)) return;

        const dbItems = (dbO.order_items || []).map(oi => {
            const p = oi.products || foodProdMap.get(oi.product_id);
            return {
                id: oi.product_id,
                name: p?.name || oi.name || '',
                category: p?.category || oi.category || '',
                subcategory: p?.subcategory || oi.subcategory || '',
                tags: p?.tags || '',
                quantity: Number(oi.quantity) || 1,
                price: Number(oi.unit_price || p?.price || 0),
                line_total: (Number(oi.quantity) || 1) * (Number(oi.unit_price || p?.price || 0)),
                prep_time_minutes: Number(p?.prep_time_minutes) || 15,
                image_url: p?.image_url || ''
            };
        });
        const detectedFoodItems = dbItems.filter(it => foodOrderService.isFoodProduct(it));
        const hasFood = Boolean(dbO.is_food_order === true || detectedFoodItems.length > 0);
        if (!hasFood) return;

        const { hostelId, roomNumber } = foodOrderService.extractHostelAndRoom(dbO);
        const foodStatus = foodOrderService.normalizeFoodStatus(dbO.food_status || dbO.status);
        const prepMins = Number(dbO.prep_time_minutes) || 15;
        const isTerminal = foodOrderService.TERMINAL_STATUSES.has(foodStatus);
        const elapsedMins = Math.max(0, Math.round((Date.now() - new Date(dbO.created_at || Date.now()).getTime()) / 60000));

        const noteRec = orderNotes[dbO.id] || orderNotes[cKey] || null;
        const rawDbInstructions = [
            dbO.special_instructions,
            dbO.instructions,
            noteRec?.special_instructions
        ].find(v => typeof v === 'string' && v.trim() !== '') || '';
        const rawDbRecommendations = [
            dbO.recommendations,
            dbO.customer_recommendations,
            noteRec?.recommendations
        ].find(v => typeof v === 'string' && v.trim() !== '') || '';
        const dbCookAcceptanceStatus = dbO.cook_acceptance_status || (
            foodStatus === 'Pending Assignment'
                ? 'Pending Assignment'
                : (['Pending Cook Acceptance', 'Assigned to Cook', 'New Order'].includes(foodStatus)
                    ? 'Pending Cook Acceptance'
                    : (foodStatus === 'Rejected by Cook' ? 'Rejected by Cook' : 'Accepted by Cook'))
        );

        mergedByCanonId.set(cKey, {
            order_id: dbO.id,
            id: dbO.id,
            hostel_id: hostelId,
            room_number: roomNumber,
            customer_name: dbO.customer_name || 'Student',
            customer_phone: dbO.customer_phone || '',
            customer_email: dbO.customer_email || '',
            delivery_address: dbO.delivery_address || '',
            payment_method: dbO.payment_method || 'Pay on Delivery',
            payment_status: dbO.payment_status || 'pending',
            refund_amount: Number(dbO.refund_amount) || 0,
            total_order_amount: Number(dbO.total) || 0,
            total: Number(dbO.total) || 0,
            food_items: detectedFoodItems.length > 0 ? detectedFoodItems : dbItems,
            instructions: rawDbInstructions,
            special_instructions: rawDbInstructions,
            recommendations: rawDbRecommendations,
            customer_recommendations: rawDbRecommendations,
            cook_id: dbO.cook_id || null,
            cook_name: dbO.cook_name || (dbO.cook_id ? 'Assigned Cook' : 'Pending Assignment'),
            status: foodStatus,
            food_status: foodStatus,
            cook_acceptance_status: dbCookAcceptanceStatus,
            cook_accepted_at: dbO.cook_accepted_at || null,
            last_rejected_by_cook_name: dbO.cook_rejected_by || null,
            last_rejection_reason: dbO.cook_rejection_reason || '',
            last_rejected_at: dbO.cook_rejected_at || null,
            rejected_cooks: Array.isArray(dbO.rejected_cooks) ? dbO.rejected_cooks : [],
            main_order_status: dbO.status || foodOrderService.toMainOrderStatus(foodStatus),
            prep_time_minutes: prepMins,
            cook_assigned_at: dbO.cook_assigned_at || null,
            cooking_started_at: dbO.cooking_started_at || null,
            ready_at: dbO.ready_at || null,
            completed_at: dbO.completed_at || null,
            cancelled_at: dbO.cancelled_at || null,
            status_history: Array.isArray(dbO.status_history) ? dbO.status_history : [],
            available_actions: foodOrderService.getAvailableActionsForStatus(foodStatus),
            elapsed_minutes: elapsedMins,
            awaiting_acceptance_minutes: ['Pending Cook Acceptance', 'Pending Assignment'].includes(foodStatus) ? elapsedMins : 0,
            is_delayed: !isTerminal && elapsedMins > prepMins,
            is_urgent: !isTerminal && (elapsedMins >= Math.max(8, Math.round(prepMins * 0.75)) || foodStatus === 'Pending Assignment'),
            created_at: dbO.created_at,
            updated_at: dbO.updated_at || dbO.created_at,
            is_food_order: true
        });
    });

    let allFoodOrders = Array.from(mergedByCanonId.values());

    // Enforce backend role & hostel authorization strictly
    if (!isOwner) {
        if (managerMode) {
            allFoodOrders = allFoodOrders.filter(o => reqAdmin.canAccessHostel && reqAdmin.canAccessHostel(o.hostel_id));
        } else {
            // Cook: strictly only orders assigned to them AND matching their authorized hostels
            allFoodOrders = allFoodOrders.filter(o =>
                foodOrderService.isCookAuthorizedForHostel(reqAdmin, o.hostel_id) &&
                o.cook_id === reqAdmin.id
            );
        }
    }

    // Apply optional query filters safely (inside already-authorized set)
    if (queryFilters.hostel_id && queryFilters.hostel_id !== 'all' && queryFilters.hostel_id !== 'ALL') {
        const cleanFilterHostel = foodOrderService.normalizeHostelId(queryFilters.hostel_id);
        allFoodOrders = allFoodOrders.filter(o => foodOrderService.normalizeHostelId(o.hostel_id) === cleanFilterHostel);
    }
    if (queryFilters.cook_id && queryFilters.cook_id !== 'all' && queryFilters.cook_id !== 'ALL') {
        if (queryFilters.cook_id === 'unassigned') {
            allFoodOrders = allFoodOrders.filter(o => !o.cook_id);
        } else {
            allFoodOrders = allFoodOrders.filter(o => o.cook_id === queryFilters.cook_id);
        }
    }
    if (queryFilters.status && queryFilters.status !== 'all' && queryFilters.status !== 'ALL') {
        const target = foodOrderService.normalizeFoodStatus(queryFilters.status);
        allFoodOrders = allFoodOrders.filter(o => foodOrderService.normalizeFoodStatus(o.food_status || o.status) === target);
    }
    if (queryFilters.date) {
        const dStr = String(queryFilters.date).slice(0, 10);
        allFoodOrders = allFoodOrders.filter(o => {
            const dt = new Date(new Date(o.created_at || Date.now()).getTime() + 330 * 60000).toISOString().slice(0, 10);
            return dt === dStr;
        });
    }
    if (queryFilters.search) {
        const q = String(queryFilters.search).toLowerCase().trim();
        allFoodOrders = allFoodOrders.filter(o =>
            String(o.order_id || '').toLowerCase().includes(q) ||
            String(o.customer_name || '').toLowerCase().includes(q) ||
            String(o.hostel_id || '').toLowerCase().includes(q) ||
            String(o.room_number || '').toLowerCase().includes(q) ||
            String(o.cook_name || '').toLowerCase().includes(q) ||
            (o.food_items || []).some(it => String(it.name || '').toLowerCase().includes(q))
        );
    }

    allFoodOrders.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
    return { orders: allFoodOrders, foodMeta };
}

// GET /api/food/config
router.get('/config', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        const config = await foodOrderService.syncFoodConfigFromCloud(true);
        res.json({ success: true, config });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST /api/food/config
router.post('/config', requireAdmin, requireRole('owner'), async (req, res) => {
    try {
        const {
            assignment_method,
            specific_cook_id,
            default_prep_time_minutes,
            busy_threshold,
            auto_assign_enabled
        } = req.body || {};

        const validMethods = ['least_loaded', 'round_robin', 'specific_cook'];
        const current = await foodOrderService.syncFoodConfigFromCloud(true);
        const updated = {
            ...current,
            ...(assignment_method && validMethods.includes(assignment_method) ? { assignment_method } : {}),
            ...(specific_cook_id !== undefined ? { specific_cook_id: specific_cook_id || null } : {}),
            ...(default_prep_time_minutes !== undefined ? { default_prep_time_minutes: Math.max(5, Math.min(120, Number(default_prep_time_minutes) || 15)) } : {}),
            ...(busy_threshold !== undefined ? { busy_threshold: Math.max(1, Math.min(20, Number(busy_threshold) || 3)) } : {}),
            ...(auto_assign_enabled !== undefined ? { auto_assign_enabled: Boolean(auto_assign_enabled) } : {})
        };
        const saved = await foodOrderService.saveFoodConfig(updated);
        res.json({ success: true, config: saved, message: 'Food Department assignment configuration updated.' });
    } catch (err) {
        console.error('[Food Config Save Error]:', err);
        res.status(500).json({ success: false, error: 'Failed to update food department configuration.' });
    }
});

// GET /api/food/cooks
router.get('/cooks', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        const cooks = await buildEnrichedCooksList(req.admin, null, { force: true });
        res.json({ success: true, cooks });
    } catch (err) {
        console.error('[Food Cooks Fetch Error]:', err);
        res.status(500).json({ success: false, error: 'Failed to load cooks list.' });
    }
});

// POST /api/food/cooks/:id/availability (Set cook availability: Available | Busy | Offline)
async function handleCookAvailabilityUpdate(req, res) {
    try {
        const { id } = req.params;
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        const managerMode = isManagerOrOwner(req.admin);
        const isSelf = req.admin?.id === id;

        if (!isOwner && !isSelf) {
            if (!managerMode) {
                return res.status(403).json({
                    success: false,
                    code: 'FORBIDDEN',
                    error: 'Forbidden: Cooks may only update their own availability.'
                });
            }
            const allStaff = await supabaseDb.staff.getAllStaff();
            const target = (allStaff || []).find(s => s.id === id);
            if (!target) return res.status(404).json({ success: false, error: 'Cook not found.' });
            const targetParsed = parseFoodStaffRoles(target);
            if (targetParsed.isOwner || targetParsed.roles.includes('owner')) {
                return res.status(403).json({
                    success: false,
                    code: 'FORBIDDEN',
                    error: 'Forbidden: Only owner accounts can update their own availability.'
                });
            }
            const targetIsCook = targetParsed.roles.some(r => ['cook', 'food_department', 'food'].includes(String(r || '').toLowerCase()));
            if (!targetIsCook) {
                return res.status(400).json({ success: false, error: 'Selected staff member is not a kitchen cook.' });
            }
            const adminHostels = getScopedHostelsForAdmin(req.admin);
            const sharesHostel = adminHostels.some(h => foodOrderService.isCookAuthorizedForHostel(target, h));
            if (!sharesHostel) {
                return res.status(403).json({
                    success: false,
                    code: 'FORBIDDEN',
                    error: 'Forbidden: This cook is not assigned to your hostel.'
                });
            }
        }

        const rawInput = req.body?.availability ?? req.body?.status ?? (req.body?.is_on_duty !== undefined ? (req.body.is_on_duty ? 'Available' : 'Offline') : null);
        if (rawInput === null || rawInput === undefined) {
            return res.status(400).json({ success: false, error: 'availability (Available, Busy, or Offline) is required' });
        }

        const result = await foodOrderService.setCookAvailability(id, rawInput, {
            mode: 'manual',
            updatedBy: req.admin?.name || 'Admin'
        });

        res.json({
            success: true,
            cook_id: id,
            availability: result.availability,
            duty_status: result.availability === 'Offline' ? 'OFF_DUTY' : 'ON_DUTY',
            is_on_duty: result.availability !== 'Offline',
            updated_at: result.updated_at
        });
    } catch (err) {
        console.error('[Food Availability Error]:', err.message);
        const status = err.status || 500;
        res.status(status).json({ success: false, error: err.status ? err.message : 'Failed to update cook availability.' });
    }
}
router.post('/cooks/:id/availability', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), handleCookAvailabilityUpdate);
router.put('/cooks/:id/availability', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), handleCookAvailabilityUpdate);

// PUT /api/food/cooks/:id/hostels (Assign specific/multiple hostels to a cook - Owner Only)
router.put('/cooks/:id/hostels', requireAdmin, requireRole('owner'), async (req, res) => {
    try {
        const { id } = req.params;
        const { assigned_hostels, assigned_hostel_id } = req.body || {};
        const hostelsList = Array.isArray(assigned_hostels)
            ? assigned_hostels.map(h => foodOrderService.normalizeHostelId(h)).filter(Boolean)
            : (assigned_hostel_id ? [foodOrderService.normalizeHostelId(assigned_hostel_id)].filter(Boolean) : []);

        const updated = await supabaseDb.staff.updateStaff(id, {
            assigned_hostels: hostelsList,
            assigned_hostel_id: hostelsList[0] || null
        });
        res.json({
            success: true,
            cook: updated,
            assigned_hostels: hostelsList,
            message: `Cook hostel authorization updated to ${hostelsList.join(', ') || 'None'}.`
        });
    } catch (err) {
        console.error('[Food Availability Error]:', err.message);
        const status = err.status || 500;
        res.status(status).json({ success: false, error: err.status ? err.message : 'Failed to update cook availability.' });
    }
});

// GET /api/food/products
router.get('/products', requireAdmin, requireRole('owner', 'store_manager', 'inventory_manager', 'cook', 'food_department', 'food'), async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');

        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        const reqHostel = req.query.hostel_id && req.query.hostel_id !== 'ALL' && req.query.hostel_id !== 'all'
            ? foodOrderService.normalizeHostelId(req.query.hostel_id)
            : null;
        const wantsFresh = req.query.force === 'true' || Boolean(req.query._t);

        let targetHostel = reqHostel || (isOwner ? 'ALL' : (req.admin?.assigned_hostel_id || req.admin?.assigned_hostels?.[0] || null));
        if (!isOwner && (!targetHostel || !req.admin.canAccessHostel || !req.admin.canAccessHostel(targetHostel))) {
            return res.status(403).json({
                success: false,
                code: 'FORBIDDEN',
                error: 'Forbidden: You do not have access to view this kitchen menu.'
            });
        }

        if (supabaseDb.products && typeof supabaseDb.products.ensureFreshCache === 'function') {
            await supabaseDb.products.ensureFreshCache(wantsFresh);
        }

        const allProds = await supabaseDb.products.getAll({
            includeInactive: true,
            hostel_id: targetHostel,
            force: wantsFresh
        });

        const canSeeCost = isOwner || (Array.isArray(req.admin?.roles) && req.admin.roles.includes('store_manager'));
        const foodProds = (allProds || [])
            .filter(p => p && !p.deleted && foodOrderService.isFoodProduct(p))
            .map(p => {
                if (canSeeCost) return p;
                const { cost_price, profit_margin, ...safeProd } = p;
                return safeProd;
            });

        res.json({ success: true, hostel_id: targetHostel, products: foodProds });
    } catch (err) {
        console.error('[Food Products Fetch Error]:', err);
        res.status(500).json({ success: false, error: 'Failed to load kitchen products.' });
    }
});

// POST /api/food/products/:id/stock (Hostel-isolated stock adjustment for food products)
router.post('/products/:id/stock', requireAdmin, requireRole('owner', 'store_manager', 'inventory_manager', 'cook', 'food_department', 'food'), async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');

        const { id } = req.params;
        const { stock_left, in_stock, hostel_id, sync_assigned_hostels, expected_stock_updated_at } = req.body || {};
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        const requestedAll = String(hostel_id || '').trim().toUpperCase() === 'ALL';

        let existing = null;
        let targetHostel = !requestedAll && hostel_id
            ? foodOrderService.normalizeHostelId(hostel_id)
            : (req.admin?.assigned_hostel_id || req.admin?.assigned_hostels?.[0] || null);

        if (!targetHostel && isOwner) {
            const rawProd = await supabaseDb.products.getById(id, null, true);
            existing = rawProd;
            targetHostel = rawProd?.origin_hostel || rawProd?.hostel_id || 'BH-13';
        }

        if (!isOwner && (!targetHostel || !req.admin?.canAccessHostel || !req.admin.canAccessHostel(targetHostel))) {
            return res.status(403).json({
                success: false,
                code: 'FORBIDDEN',
                error: 'Forbidden: You are not authorized to modify stock for this hostel.'
            });
        }

        if (!existing || (targetHostel && existing.hostel_id !== targetHostel)) {
            existing = await supabaseDb.products.getById(id, targetHostel, true);
        }
        if (!existing || existing.deleted) {
            return res.status(404).json({ success: false, error: `Food product not found in ${targetHostel}.` });
        }
        if (!foodOrderService.isFoodProduct(existing)) {
            return res.status(403).json({
                success: false,
                code: 'NOT_FOOD_PRODUCT',
                error: 'Only Instant Food products may be modified from the Food Department.'
            });
        }

        const cleanStock = stock_left !== undefined ? Math.max(0, parseInt(stock_left, 10) || 0) : (existing.stock_left || 0);
        const cleanInStock = in_stock !== undefined ? Boolean(in_stock && cleanStock > 0) : (cleanStock > 0);

        let syncTargets = [targetHostel];
        if (isOwner && (sync_assigned_hostels || requestedAll) && Array.isArray(existing.assigned_hostels) && existing.assigned_hostels.length > 0) {
            const hostelGroupService = require('../services/hostelGroupService');
            const seenPools = new Set();
            const dedupedTargets = [];
            for (const h of [targetHostel, ...existing.assigned_hostels]) {
                const normH = foodOrderService.normalizeHostelId(h);
                if (!normH) continue;
                const pool = hostelGroupService.getSharedPoolId(normH);
                if (!seenPools.has(pool)) {
                    seenPools.add(pool);
                    dedupedTargets.push(normH);
                }
            }
            if (dedupedTargets.length > 0) syncTargets = dedupedTargets;
        }

        let updatedInv = null;
        for (let idx = 0; idx < syncTargets.length; idx++) {
            const tHostel = syncTargets[idx];
            const resInv = await supabaseDb.inventory.setProductStock(tHostel, id, {
                stock_left: cleanStock,
                in_stock: cleanInStock,
                deleted: false,
                ...(idx === 0 && expected_stock_updated_at !== undefined ? { expected_stock_updated_at } : {})
            });
            if (idx === 0) updatedInv = resInv;
        }

        cache.invalidateProducts();
        cache.clearByPrefix('home:');
        cache.clearByPrefix('products:');
        cache.clearByPrefix('categories:');
        cache.clearByPrefix('search:');
        cache.clearByPrefix('inventory:');

        const fresh = await supabaseDb.products.getById(id, targetHostel, true);
        for (const tHostel of syncTargets) {
            broadcastSiblingFoodInventory(id, updatedInv.stock_left, updatedInv.in_stock, tHostel);
            if (typeof broadcastCatalogUpdate === 'function' && fresh) {
                broadcastCatalogUpdate(id, tHostel, 'update', fresh);
            }
        }
        if (typeof flushRealtimeBroadcasts === 'function') {
            await flushRealtimeBroadcasts(800);
        }

        res.json({
            success: true,
            hostel_id: targetHostel,
            stock_left: updatedInv.stock_left,
            in_stock: updatedInv.in_stock,
            stock_updated_at: updatedInv.stock_updated_at || fresh?.stock_updated_at || null,
            product: fresh || {
                ...existing,
                stock_left: updatedInv.stock_left,
                in_stock: updatedInv.in_stock,
                stock_updated_at: updatedInv.stock_updated_at || null
            },
            message: `Stock updated to ${updatedInv.stock_left} for ${targetHostel}`
        });
    } catch (err) {
        if (err.status === 409 || err.code === 'CONFLICT') {
            return res.status(409).json({
                success: false,
                code: 'CONFLICT',
                error: err.message,
                latestStock: err.latestStock || null
            });
        }
        console.error('[Food Stock Update Error]:', err);
        res.status(err.status || 500).json({ success: false, error: err.message });
    }
});

// GET /api/food/orders (Backend-scoped live kitchen queue + filters)
router.get('/orders', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
        const managerMode = isManagerOrOwner(req.admin);

        if (!isOwner && !managerMode && req.query.cook_id && req.query.cook_id !== req.admin.id) {
            return res.status(403).json({
                success: false,
                code: 'FORBIDDEN',
                error: 'Forbidden: Cooks may only view their own assigned kitchen orders.'
            });
        }
        if (!isOwner && req.query.hostel_id && req.query.hostel_id !== 'ALL' && req.query.hostel_id !== 'all') {
            if (req.admin.canAccessHostel && !req.admin.canAccessHostel(req.query.hostel_id)) {
                return res.status(403).json({
                    success: false,
                    code: 'FORBIDDEN',
                    error: `Forbidden: You do not have permission to view ${req.query.hostel_id} kitchen orders.`
                });
            }
        }

        const { orders } = await loadMergedFoodOrdersForAdmin(req.admin, {
            hostel_id: req.query.hostel_id,
            cook_id: req.query.cook_id,
            status: req.query.status,
            date: req.query.date,
            search: req.query.search
        }, { force: true });

        res.json({ success: true, orders });
    } catch (err) {
        console.error('[Food Orders List Error]:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// GET /api/food/orders/:id
router.get('/orders/:id', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        const { orders } = await loadMergedFoodOrdersForAdmin(req.admin, {});
        const targetCanon = foodOrderService.canonicalOrderKey(req.params.id);
        const found = orders.find(o => foodOrderService.canonicalOrderKey(o.order_id || o.id) === targetCanon);

        if (!found) {
            return res.status(404).json({ success: false, error: 'Food order not found or access denied for your hostel/cook profile.' });
        }

        res.json({ success: true, order: found });
    } catch (err) {
        console.error('[Food Availability Error]:', err.message);
        const status = err.status || 500;
        res.status(status).json({ success: false, error: err.status ? err.message : 'Failed to update cook availability.' });
    }
});

// POST & PUT /api/food/orders/:id/status (Strict lifecycle transitions + concurrency lock)
async function handleFoodStatusUpdate(req, res) {
    try {
        const { id } = req.params;
        const { status, reason, refund_amount } = req.body || {};
        if (!status) {
            return res.status(400).json({ success: false, error: 'status is required' });
        }

        const updated = await foodOrderService.updateFoodOrderStatus(
            id,
            status,
            req.admin?.name || 'Kitchen Staff',
            reason || '',
            {
                actor: req.admin,
                refund_amount
            }
        );

        res.json({
            success: true,
            order: {
                ...updated,
                available_actions: foodOrderService.getAvailableActionsForStatus(updated.food_status || updated.status)
            },
            message: `Order status updated to "${updated.food_status || updated.status}".`
        });
    } catch (err) {
            const status = err.status || 500;
            res.status(status).json({
                success: false,
                code: err.code || 'STATUS_UPDATE_ERROR',
                error: err.status ? err.message : 'Failed to update food order status.'
            });
        }
    }
    router.post('/orders/:id/status', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), handleFoodStatusUpdate);
    router.put('/orders/:id/status', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), handleFoodStatusUpdate);

    // POST /api/food/orders/:id/accept (Dedicated atomic cook acceptance endpoint)
    router.post('/orders/:id/accept', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), async (req, res) => {
        try {
            const { id } = req.params;
            const updated = await foodOrderService.acceptFoodOrder(id, req.admin, { reason: req.body?.reason || 'Accepted by Cook' });
            res.json({
                success: true,
                order: {
                    ...updated,
                    available_actions: foodOrderService.getAvailableActionsForStatus(updated.food_status || updated.status)
                },
                message: `Order accepted by ${updated.cook_name || req.admin?.name || 'Cook'}.`
            });
        } catch (err) {
                const status = err.status || 500;
                res.status(status).json({
                    success: false,
                    code: err.code || 'ACCEPT_ERROR',
                error: err.status ? err.message : 'Failed to accept food order.'
                });
            }
    });

    // POST /api/food/orders/:id/reject (Non-destructive cook rejection -> alerts admin & queues reassignment)
    router.post('/orders/:id/reject', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), async (req, res) => {
        try {
            const { id } = req.params;
            const reason = req.body?.reason || 'Cook unavailable / rejected';
            const updated = await foodOrderService.rejectFoodOrder(id, req.admin, reason);
            res.json({
                success: true,
                order: {
                    ...updated,
                    available_actions: foodOrderService.getAvailableActionsForStatus(updated.food_status || updated.status)
                },
                message: 'Order rejection logged and admin notified for immediate reassignment.'
            });
        } catch (err) {
                const status = err.status || 500;
                res.status(status).json({
                    success: false,
                    code: err.code || 'REJECT_ERROR',
                error: err.status ? err.message : 'Failed to reject food order.'
                });
            }
    });

    // POST /api/food/orders/:id/reassign (Manual assign/reassign with hostel & availability checks)
    router.post('/orders/:id/reassign', requireAdmin, requireRole('owner', 'store_manager'), async (req, res) => {
        try {
            const { id } = req.params;
            const { cook_id, reason } = req.body || {};
            if (!cook_id) {
                return res.status(400).json({ success: false, error: 'cook_id is required' });
            }

            const updated = await foodOrderService.reassignFoodOrder(id, cook_id, reason || '', req.admin);
            res.json({
                success: true,
                order: updated,
                message: `Order assigned to ${updated.cook_name} successfully.`
            });
        } catch (err) {
                const status = err.status || 500;
                res.status(status).json({
                    success: false,
                    code: err.code || 'REASSIGN_ERROR',
                error: err.status ? err.message : 'Failed to reassign food order.'
                });
            }
    });

    // GET /api/food/revenue & GET /api/food/metrics
    async function handleRevenueOrMetricsRequest(req, res) {
        try {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            const isOwner = Boolean(req.admin?.is_owner || (req.admin?.roles || []).includes('owner'));
            if (!isOwner && req.query.hostel_id && req.query.hostel_id !== 'ALL' && req.query.hostel_id !== 'all') {
                if (req.admin.canAccessHostel && !req.admin.canAccessHostel(req.query.hostel_id)) {
                    return res.status(403).json({
                        success: false,
                        code: 'FORBIDDEN',
                        error: `Forbidden: You do not have access to revenue metrics for ${req.query.hostel_id}.`
                    });
                }
            }

            const { orders, foodMeta } = await loadMergedFoodOrdersForAdmin(req.admin, {});
            const cooks = await buildEnrichedCooksList(req.admin, foodMeta);

            const analytics = foodOrderService.computeFoodRevenueAnalytics({
                orders,
                cooks,
                range: req.query.range || (req.path === '/metrics' ? 'all' : 'today'),
                startDate: req.query.start_date || null,
                endDate: req.query.end_date || null,
                hostelFilter: req.query.hostel_id || null,
                cookFilter: req.query.cook_id || null
            });

            const metrics = {
                total_food_orders: orders.length,
                preparing_count: analytics.kpis.cooking_right_now,
                ready_count: analytics.kpis.ready_for_pickup,
                completed_count: analytics.kpis.completed_today,
                ...analytics.kpis
            };

            res.json({
                success: true,
                ...analytics,
                metrics
            });
        } catch (err) {
            console.error('[Food Revenue Error]:', err);
            res.status(500).json({ success: false, error: 'Failed to compute food revenue metrics.' });
        }
    }
    router.get('/revenue', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), handleRevenueOrMetricsRequest);
    router.get('/metrics', requireAdmin, requireRole('owner', 'store_manager', 'cook', 'food_department', 'food'), handleRevenueOrMetricsRequest);

    module.exports = router;
