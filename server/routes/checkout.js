const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const supabaseDb = require('../db/supabaseDb');
const { getSupabaseClient } = require('../supabase');
const { broadcastOrderPlaced, broadcastInventoryUpdate, broadcastHostelInventorySync, flushRealtimeBroadcasts } = require('../realtime');
const cache = require('../cache');
const checkoutSettingsService = require('../services/checkoutSettingsService');
const orderModeService = require('../services/orderModeService');
const { resolveRequestActor, isOwnerMatch, setGuestSessionCookie } = require('../services/customerAuth');

// In-Process Concurrency Mutex for Checkout Idempotency & Duplicate Order Prevention
const checkoutLocks = new Map();

async function withCheckoutLock(lockKey, fn) {
    const prevLock = checkoutLocks.get(lockKey) || Promise.resolve();
    let release;
    const currentLock = new Promise(resolve => { release = resolve; });
    checkoutLocks.set(lockKey, currentLock);

    await prevLock.catch(() => { });

    try {
        return await fn();
    } finally {
        release();
        if (checkoutLocks.get(lockKey) === currentLock) {
            checkoutLocks.delete(lockKey);
        }
    }
}

function normalizeCheckoutHostel(input) {
    if (!input || input === 'all' || input === 'ALL') return null;
    const str = String(input).trim().toUpperCase();
    const match = str.match(/^(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i) || str.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
    if (match) {
        return `${match[1].toUpperCase()}-${match[2]}`;
    }
    return str.replace(/[^A-Z0-9]/g, '');
}

// POST /api/checkout and /api/checkout/place
async function handlePlaceOrder(req, res) {
    let userId = req.body.userId || req.body.user_id;
    const guestUserId = req.body.guestUserId || req.body.guest_id;
    const paymentMethod = req.body.paymentMethod || req.body.payment_method;
    const deliveryAddress = req.body.deliveryAddress || req.body.delivery_address;
    const rawCustomOrderId = req.body.orderId || req.body.order_id || req.body.customOrderId || req.body.custom_order_id;
    const customOrderId = rawCustomOrderId ? String(rawCustomOrderId).trim() : null;
    if (customOrderId && (!/^[a-zA-Z0-9_-]{8,64}$/.test(customOrderId) || ['__proto__', 'constructor', 'prototype', 'tostring', 'valueof'].includes(customOrderId.toLowerCase()))) {
        return res.status(400).json({ success: false, code: 'INVALID_ORDER_ID', error: 'Invalid order identifier format.' });
    }
    const clientItems = Array.isArray(req.body.items) && req.body.items.length > 0 ? req.body.items : null;

    // Authenticated idempotency resolution (never return existing order PII without verifying ownership)
    const actor = await resolveRequestActor(req);

    const resolveIdempotentOrder = async () => {
        if (!customOrderId) return null;
        const strippedId = String(customOrderId).trim().replace(/^order_/i, '');
        const candidateIds = Array.from(new Set([
            customOrderId,
            `order_${strippedId}`,
            customOrderId.toLowerCase(),
            `order_${strippedId.toLowerCase()}`,
            customOrderId.toUpperCase(),
            `order_${strippedId.toUpperCase()}`
        ]));
        for (const cid of candidateIds) {
            const found = await supabaseDb.orders.getOrderById(cid);
            if (found) return found;
        }
        return null;
    };

    if (customOrderId) {
        try {
            const existingOrder = await resolveIdempotentOrder();
            if (existingOrder) {
                const isGuestOwner = Boolean(actor.guestId && (existingOrder.guest_id === actor.guestId || existingOrder.user_id === actor.guestId));
                const isAuthorized = (actor.isAdmin && (actor.isOwner || actor.canAccessHostel?.(existingOrder.hostel_id))) ||
                    isOwnerMatch(actor, existingOrder.user_id, existingOrder.customer_phone) ||
                    isGuestOwner;
                if (!isAuthorized) {
                    return res.status(403).json({
                        success: false,
                        code: 'FORBIDDEN',
                        error: 'You are not authorized to access this order reference.'
                    });
                }
                return res.json({
                    success: true,
                    message: 'Order confirmed (idempotent)',
                    order: existingOrder,
                    idempotent: true
                });
            }
        } catch (e) { }
    }

    const lockKey = customOrderId ? `checkout:order:${String(customOrderId).toLowerCase()}` : `checkout:user:${actor.userId || userId || 'anon'}`;
    return withCheckoutLock(lockKey, async () => {
        if (customOrderId) {
            try {
                const existingOrder = await resolveIdempotentOrder();
                if (existingOrder) {
                    const isGuestOwner = Boolean(actor.guestId && (existingOrder.guest_id === actor.guestId || existingOrder.user_id === actor.guestId));
                    const isAuthorized = (actor.isAdmin && (actor.isOwner || actor.canAccessHostel?.(existingOrder.hostel_id))) ||
                        isOwnerMatch(actor, existingOrder.user_id, existingOrder.customer_phone) ||
                        isGuestOwner;
                    if (!isAuthorized) {
                        return res.status(403).json({
                            success: false,
                            code: 'FORBIDDEN',
                            error: 'You are not authorized to access this order reference.'
                        });
                    }
                    return res.json({
                        success: true,
                        message: 'Order confirmed (idempotent)',
                        order: existingOrder,
                        idempotent: true
                    });
                }
            } catch (e) { }
        }

        return await executeOrderPlacement(req, res, {
            actor,
            userId,
            guestUserId,
            paymentMethod,
            deliveryAddress,
            customOrderId,
            clientItems
        });
    });
}

async function executeOrderPlacement(req, res, { actor, userId, guestUserId, paymentMethod, deliveryAddress, customOrderId, clientItems }) {
    actor = actor || await resolveRequestActor(req);
    if (guestUserId) {
        const cleanGuestArg = String(guestUserId).trim();
        if (!actor.isOwner && (!cleanGuestArg.startsWith('guest_') || !actor.guestId || actor.guestId !== cleanGuestArg)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN_CART_SCOPE', error: 'Guest cart session mismatch.' });
        }
    }
    const requestedUserId = String(userId || '').trim();
    if (requestedUserId && !requestedUserId.startsWith('guest_') && requestedUserId !== 'anonymous' && requestedUserId !== 'null' && requestedUserId !== 'undefined') {
        if (!actor.isAdmin && !actor.isCustomer) {
            return res.status(401).json({
                success: false,
                code: 'AUTH_REQUIRED',
                error: 'Sign in required to place an order with this customer account.'
            });
        }
        if (!isOwnerMatch(actor, requestedUserId)) {
            return res.status(403).json({
                success: false,
                code: 'FORBIDDEN_USER_SCOPE',
                error: 'You cannot place an order on behalf of another customer.'
            });
        }
        userId = actor.isCustomer ? actor.userId : requestedUserId;
    } else if (actor.isCustomer) {
        userId = actor.userId;
    }

    // Enforce Pay-on-Delivery only until online payments are explicitly authorized and enabled
    const onlinePaymentsEnabled = String(process.env.ONLINE_PAYMENTS_ENABLED || 'false').trim().toLowerCase() === 'true';
    const rawMethod = String(paymentMethod || 'Pay on Delivery').trim();
    const isCodMethod = /^(pay\s*on\s*delivery|cash\s*on\s*delivery|cash|cod|pod)$/i.test(rawMethod);
    if (!onlinePaymentsEnabled && !isCodMethod) {
        return res.status(400).json({
            success: false,
            code: 'PAYMENT_METHOD_DISABLED',
            error: 'Online payments are disabled until merchant verification completes. Please select Pay on Delivery.'
        });
    }

    // Canonical Multi-Hostel Candidate Resolution (deliveryAddress hostel takes precedence when present so STORE_CLOSED cannot be bypassed by mismatched body.hostel)
    const addressHostel = typeof deliveryAddress === 'string'
        ? deliveryAddress.match(/(BH-?\d+|GH-?\d+)/i)?.[0]
        : null;
    const candidateHostel = normalizeCheckoutHostel(addressHostel || req.body.hostel_id || req.body.hostel) || 'BH-13';

    // 1. STRICT FAIL-CLOSED LIVE STORE AVAILABILITY VERIFICATION (bypass 30s cache across serverless instances)
    let storeStatus;
    try {
        storeStatus = await supabaseDb.availability.getStatus(candidateHostel, { fresh: true, failClosed: true });
    } catch (availErr) {
        console.error('[Checkout Store Availability Verification Error]:', availErr.message);
        return res.status(503).json({
            success: false,
            error: 'STORE_AVAILABILITY_UNAVAILABLE',
            code: 'STORE_AVAILABILITY_UNAVAILABLE',
            message: 'Unable to verify live store availability right now. Please try again in a moment.'
        });
    }

    if (!storeStatus || storeStatus.is_locked) {
        return res.status(400).json({
            success: false,
            error: 'STORE_CLOSED',
            code: 'STORE_CLOSED',
            message: storeStatus?.message || `Store for ${candidateHostel} is temporarily closed.`,
            reopen_at: storeStatus?.reopen_at || null,
            display_reopen: storeStatus?.display_reopen || null,
            availability: storeStatus || { is_locked: true, lock_status: 'LOCKED' }
        });
    }

    // Extract & validate mandatory 10-digit mobile number
    const checkPhone = (req.body.customerPhone || req.body.phone || '').replace(/\D/g, '').slice(-10);
    if (!checkPhone || checkPhone.length !== 10) {
        let existingUserPhone = '';
        if (userId && !userId.startsWith('guest_')) {
            try {
                const u = await supabaseDb.users.getById(userId);
                if (u && u.phone) existingUserPhone = u.phone.replace(/\D/g, '').slice(-10);
            } catch (e) { }
        }
        if (!existingUserPhone || existingUserPhone.length !== 10) {
            return res.status(400).json({ error: 'Valid 10-digit mobile number is mandatory so our runner can call your room on arrival.' });
        }
    }

    // Secure Student Account Binding: Never allow unauthenticated callers to impersonate an existing registered customer's phone account.
    if (!actor.isCustomer && !actor.isAdmin) {
        if (typeof supabaseDb?.users?.getByIdentifier === 'function') {
            try {
                const existingPhoneOwner = await supabaseDb.users.getByIdentifier(checkPhone);
                const hasProtectedAccount = Boolean(
                    existingPhoneOwner && (
                        existingPhoneOwner.role === 'admin' ||
                        existingPhoneOwner.role === 'owner' ||
                        !String(existingPhoneOwner.id || '').startsWith('user_phone_') ||
                        (existingPhoneOwner.password_hash && !['none', ''].includes(existingPhoneOwner.password_hash))
                    )
                );
                if (hasProtectedAccount) {
                    return res.status(401).json({
                        success: false,
                        code: 'AUTH_REQUIRED',
                        error: 'This mobile number is linked to a registered account. Please sign in to place your order.'
                    });
                }
            } catch (e) { }
        }
        const cleanGuest = (actor.guestId && /^guest_[a-zA-Z0-9_-]{4,64}$/.test(actor.guestId))
            ? actor.guestId
            : `guest_${uuidv4().replace(/-/g, '').slice(0, 12)}`;
        userId = cleanGuest;
        setGuestSessionCookie(res, req, cleanGuest);
    } else if (!userId || userId === 'null' || userId === 'undefined' || userId.startsWith('guest_') || userId === 'anonymous') {
        userId = actor.isCustomer ? actor.userId : `guest_${uuidv4().replace(/-/g, '').slice(0, 12)}`;
    }

    // 2. HIGH-PERFORMANCE CONCURRENT BLACKLIST VERIFICATION
    try {
        const [blacklistCheck, phoneBlacklistCheck] = await Promise.all([
            supabaseDb.blacklist.isUserBlacklisted(userId).catch(() => null),
            (checkPhone && userId !== `user_phone_${checkPhone}`)
                ? supabaseDb.blacklist.isUserBlacklisted(`user_phone_${checkPhone}`).catch(() => null)
                : Promise.resolve(null)
        ]);
        const effectiveBlacklist = (blacklistCheck && blacklistCheck.isBlacklisted) ? blacklistCheck : phoneBlacklistCheck;

        if (effectiveBlacklist && effectiveBlacklist.isBlacklisted) {
            const reason = effectiveBlacklist.reason || 'Fake Orders';
            return res.status(403).json({
                success: false,
                error: 'ACCOUNT_BLOCKED',
                code: 'ACCOUNT_BLOCKED',
                message: `You are blocked due to ${reason.toLowerCase()}.`,
                reason: reason
            });
        }
    } catch (guardErr) {
        console.warn('[Checkout Guard Warning]:', guardErr.message);
    }

    // Order Mode Resolution: 'DELIVERY' | 'TAKEAWAY'
    const requestedOrderMode = String(req.body.order_mode || req.body.orderMode || 'DELIVERY').trim().toUpperCase();
    const orderMode = requestedOrderMode === 'TAKEAWAY' ? 'TAKEAWAY' : 'DELIVERY';

    // Strict Address Check for Delivery Orders: Must be non-empty and explicitly contain a room number
    if (orderMode === 'DELIVERY') {
        if (!deliveryAddress || typeof deliveryAddress !== 'string' || deliveryAddress.trim().length < 5 ||
            deliveryAddress.includes('Please set') ||
            deliveryAddress.includes('Room null') ||
            deliveryAddress.includes('Room undefined')) {
            return res.status(400).json({ error: 'Hostel delivery address is required. Please set your hostel room number before placing an order.' });
        }

        const isMainGateDrop = /(gate|main\s*gate)/i.test(deliveryAddress) || /(gate|main\s*gate)/i.test(req.body.hostel_id || '');
        const hasRoomNumber = isMainGateDrop || /Room\s*[a-zA-Z0-9\-]+/i.test(deliveryAddress) || /Flat\s*[a-zA-Z0-9\-]+/i.test(deliveryAddress);
        if (!hasRoomNumber) {
            return res.status(400).json({ error: 'Valid hostel room number is required (e.g., BH13 (Block A), Room 304).' });
        }
    } else {
        // Takeaway Orders: Address defaults to store pickup if empty
        if (!deliveryAddress || typeof deliveryAddress !== 'string' || deliveryAddress.trim().length < 3) {
            deliveryAddress = `[${candidateHostel}] Takeaway from Store`;
        }
    }

    try {
        // Prioritize explicit client items (e.g. Fast-Track Buy Now / Instant Checkout) to avoid unnecessary DB roundtrips
        let orderItems = clientItems;
        if (!orderItems || orderItems.length === 0) {
            let cart = await supabaseDb.cart.getCart(userId, candidateHostel);
            const cleanGuestArg = guestUserId ? String(guestUserId).trim() : '';
            if ((!cart.items || cart.items.length === 0) && cleanGuestArg && (actor.isOwner || (cleanGuestArg.startsWith('guest_') && actor.guestId === cleanGuestArg))) {
                cart = await supabaseDb.cart.getCart(cleanGuestArg, candidateHostel);
            }
            orderItems = cart.items;
        }

        if (!orderItems || orderItems.length === 0) {
            return res.status(400).json({ error: 'Cart is empty. Please add items before checking out.' });
        }

        // Normalize item fields (product_id, quantity, price)
        orderItems = orderItems.map(item => ({
            ...item,
            product_id: item.product_id || item.productId || item.id,
            quantity: Math.max(1, Number(item.quantity) || 1),
            price: Number(item.price) || 0
        }));

        const rawHostel = addressHostel || req.body.hostel_id || req.body.hostel || orderItems[0]?.hostel_id || 'BH-13';
        const targetHostelId = normalizeCheckoutHostel(rawHostel) || 'BH-13';
        let resolvedLock;
        try {
            resolvedLock = await supabaseDb.availability.getStatus(targetHostelId, { fresh: true, failClosed: true });
        } catch (resolvedErr) {
            console.error('[Checkout Resolved Hostel Lock Error]:', resolvedErr.message);
            return res.status(503).json({
                success: false,
                error: 'STORE_AVAILABILITY_UNAVAILABLE',
                code: 'STORE_AVAILABILITY_UNAVAILABLE',
                message: 'Unable to verify live store availability right now. Please try again.'
            });
        }
        if (!resolvedLock || resolvedLock.is_locked) {
            return res.status(400).json({
                success: false,
                error: 'STORE_CLOSED',
                code: 'STORE_CLOSED',
                message: resolvedLock?.message || `Store for ${targetHostelId} is temporarily closed.`,
                reopen_at: resolvedLock?.reopen_at || null,
                display_reopen: resolvedLock?.display_reopen || null,
                availability: resolvedLock || { is_locked: true, lock_status: 'LOCKED' }
            });
        }

        // Authoritative Server-Side Price & Category Verification: Re-fetch catalog prices from DB (fail closed)
        const productIds = orderItems.map(item => item.product_id).filter(Boolean);
        if (productIds.length > 0 && supabaseDb.products) {
            let dbProducts = null;
            try {
                dbProducts = await supabaseDb.products.getByIds(productIds, targetHostelId);
            } catch (pvErr) {
                console.error('[Checkout Price Verification Error]:', pvErr.message);
                return res.status(503).json({
                    success: false,
                    code: 'PRICE_VERIFICATION_FAILED',
                    error: 'Unable to verify product catalog prices right now. Please try again.'
                });
            }
            const dbProductMap = new Map((dbProducts || []).map(p => [p.id, p]));
            for (const item of orderItems) {
                const dbProd = dbProductMap.get(item.product_id);
                if (!dbProd || dbProd.deleted) {
                    return res.status(400).json({
                        success: false,
                        code: 'PRODUCT_UNAVAILABLE',
                        error: `"${item.name || item.product_id}" is no longer available in the catalog.`
                    });
                }
                item.price = Number(dbProd.price);
                item.name = dbProd.name || item.name;
                if (dbProd.category !== undefined) item.category = dbProd.category;
                if (dbProd.subcategory !== undefined) item.subcategory = dbProd.subcategory;
                if (dbProd.tags !== undefined) item.tags = dbProd.tags;
                if (dbProd.prep_time_minutes !== undefined) item.prep_time_minutes = dbProd.prep_time_minutes;
                if (dbProd.cost_price !== undefined) item.cost_price = Number(dbProd.cost_price) || 0;
                if (dbProd.mrp !== undefined) item.mrp = Number(dbProd.mrp) || item.price;
                item.is_campus_baseline = Boolean(dbProd.is_campus_baseline);
                item.assigned_hostels = dbProd.assigned_hostels || null;
                item.resolved_hostel_id = dbProd.hostel_id || targetHostelId;
            }
        }

        // Load specific dark store inventory for this selected hostel
        let hostelInv = {};
        if (targetHostelId && supabaseDb.inventory) {
            try {
                hostelInv = await supabaseDb.inventory.getHostelInventory(targetHostelId);
            } catch (e) { }
        }

        // Validate stock limits (aggregating duplicate product_id entries first to prevent oversell)
        const requestedQtyByProduct = new Map();
        for (const item of orderItems) {
            const pid = item.product_id;
            requestedQtyByProduct.set(pid, (requestedQtyByProduct.get(pid) || 0) + (Number(item.quantity) || 1));
        }
        for (const item of orderItems) {
            const override = hostelInv[item.product_id];
            let availableStock = 0;
            let isInStock = false;
            if (override !== undefined && !override.deleted) {
                availableStock = Math.max(0, Number(override.stock_left) || 0);
                isInStock = Boolean(override.in_stock && availableStock > 0);
            }

            const totalRequested = requestedQtyByProduct.get(item.product_id) || item.quantity;
            if (!isInStock || availableStock <= 0) {
                return res.status(400).json({ error: `"${item.name || 'Item'}" is currently out of stock in ${targetHostelId}. Please remove it from your cart to proceed.` });
            }
            if (totalRequested > availableStock) {
                return res.status(400).json({ error: `Only ${availableStock} units of "${item.name}" left in stock in ${targetHostelId} (you requested ${totalRequested}). Please adjust quantity.` });
            }
        }

        // 1. Prevent ordering from an inactive / OFF or unrecognized hostel (fail closed on DB errors)
        try {
            const targetHostel = await supabaseDb.hostels.getById(targetHostelId);
            if (!targetHostel || targetHostel.status !== 'ACTIVE') {
                return res.status(400).json({
                    success: false,
                    error: 'HOSTEL_OFF',
                    code: 'HOSTEL_OFF',
                    message: targetHostel
                        ? `${targetHostel.name || targetHostelId} is currently not accepting new orders (opening soon).`
                        : `Hostel ${targetHostelId} is not available for orders.`
                });
            }
        } catch (hErr) {
            console.error('[Checkout Hostel Status Check Error]:', hErr.message);
            return res.status(503).json({
                success: false,
                error: 'HOSTEL_STATUS_UNAVAILABLE',
                code: 'HOSTEL_STATUS_UNAVAILABLE',
                message: 'Unable to verify hostel status right now. Please try again.'
            });
        }

        // 2. Prevent mixing items from incompatible hostels in a single order
        const hostelGroupService = require('../services/hostelGroupService');
        await hostelGroupService.init().catch(() => {});
        const targetPoolId = hostelGroupService.getSharedPoolId(targetHostelId);
        const itemHostels = new Set(
            orderItems
                .filter(it => {
                    if (!it.hostel_id) return false;
                    const normItemHostel = normalizeCheckoutHostel(it.hostel_id);
                    if (!normItemHostel || normItemHostel === targetHostelId) return false;
                    if (hostelGroupService.getSharedPoolId(normItemHostel) === targetPoolId) return false;
                    if (it.is_campus_baseline) return false;
                    if (Array.isArray(it.assigned_hostels) && it.assigned_hostels.some(h => normalizeCheckoutHostel(h) === targetHostelId)) return false;
                    return true;
                })
                .map(it => normalizeCheckoutHostel(it.hostel_id))
                .filter(Boolean)
        );
        if (itemHostels.size > 0) {
            return res.status(400).json({
                success: false,
                error: 'MIXED_HOSTELS',
                code: 'MIXED_HOSTELS',
                message: 'Your cart contains items from multiple hostels. An order can only contain items from one hostel at a time.'
            });
        }

        const checkoutSettings = await checkoutSettingsService.getSettings();
        const storeModeSettings = await orderModeService.getStoreSettings(targetHostelId);

        // Strict Backend Order Mode Validation: Ensure chosen mode is enabled
        if (orderMode === 'DELIVERY' && !storeModeSettings.delivery_enabled) {
            return res.status(400).json({
                success: false,
                error: 'DELIVERY_DISABLED',
                code: 'DELIVERY_DISABLED',
                message: `Home Delivery is currently disabled for ${targetHostelId}. Please choose Takeaway from Store.`
            });
        }
        if (orderMode === 'TAKEAWAY' && !storeModeSettings.takeaway_enabled) {
            return res.status(400).json({
                success: false,
                error: 'TAKEAWAY_DISABLED',
                code: 'TAKEAWAY_DISABLED',
                message: `Takeaway from Store is currently disabled for ${targetHostelId}. Please choose Home Delivery.`
            });
        }

        const foodOrderService = require('../services/foodOrderService');
        const isFoodCart = orderItems.some(it => foodOrderService.isFoodProduct(it));
        const subtotal = orderItems.reduce((sum, item) => sum + (Number(item.price || 0) * Number(item.quantity || 1)), 0);
        const configuredMov = (checkoutSettings.min_cart_value !== undefined && checkoutSettings.min_cart_value !== null) ? Number(checkoutSettings.min_cart_value) : 35;
        const MIN_ORDER_VALUE = isFoodCart ? 0 : configuredMov;
        if (!isFoodCart && subtotal < MIN_ORDER_VALUE) {
            return res.status(400).json({
                code: 'MIN_ORDER_VALUE',
                error: `Minimum order value is ₹${MIN_ORDER_VALUE}. Please add items worth ₹${MIN_ORDER_VALUE - subtotal} more to place your order.`
            });
        }

        const pricingBreakdown = checkoutSettingsService.calculateCharges(orderItems, checkoutSettings);
        const discountVal = pricingBreakdown.global_discount;
        let handlingFee = pricingBreakdown.platform_fee;
        let deliveryFee = pricingBreakdown.delivery_fee;
        let total = pricingBreakdown.total;
        let takeawayFee = 0;

        if (orderMode === 'TAKEAWAY') {
            // STRICT RULE: Never apply delivery charges to takeaway orders!
            deliveryFee = 0;
            handlingFee = 0;
            takeawayFee = await orderModeService.calculateTakeawayFee(subtotal - discountVal, targetHostelId);
            // STRICT BILL FORMULA: Food Subtotal - Discounts + Takeaway Maintenance Fee = Final Amount
            total = Math.max(0, (subtotal - discountVal) + takeawayFee);
        } else {
            // STRICT RULE: Never apply takeaway maintenance fees to delivery orders!
            takeawayFee = 0;
        }

        const orderId = customOrderId || `order_${uuidv4().slice(0, 8)}`;
        const initialStatus = 'Order Placed';
        const rider = orderMode === 'TAKEAWAY' ? 'Store Counter (Self Pickup)' : 'Alex';
        let method = paymentMethod || 'Pay on Delivery';
        if (/^cash(\s*on\s*delivery)?$/i.test(method) || /^cod$/i.test(method)) {
            method = 'Pay on Delivery';
        }
        let address = deliveryAddress.trim();
        if (orderMode === 'DELIVERY' && !address.toUpperCase().startsWith(`[${targetHostelId}]`)) {
            address = `[${targetHostelId}] ${address.replace(/^\[(BH|GH)[-\s]?\d+\]\s*/i, '')}`;
        }

        // 3. SECURE FAST CUSTOMER PROFILE RESOLUTION & SNAPSHOT
        const submittedPhone = (req.body.customerPhone || req.body.phone || '').trim();
        const submittedName = (req.body.customerName || req.body.name || '').trim();
        const submittedEmail = (req.body.customerEmail || req.body.email || '').trim().toLowerCase();

        const customerName = (submittedName && submittedName.length > 1) ? submittedName : 'Campus Student';
        const customerPhone = submittedPhone || '';
        const customerEmail = submittedEmail || '';

        // Only sync customer profile fields when backed by an authenticated customer session (never let unauthenticated checkouts overwrite another user's phone/name)
        if (actor.isCustomer && actor.userId && userId === actor.userId) {
            (async () => {
                try {
                    const user = await supabaseDb.users.getById(actor.userId);
                    if (user) {
                        if (submittedName && (!user.name || user.name.toLowerCase().startsWith('user_') || user.name === 'Customer' || user.name === 'Student')) {
                            const supabase = getSupabaseClient();
                            if (supabase) await supabase.from('users').update({ name: submittedName }).eq('id', user.id);
                        }
                        if (submittedPhone && submittedPhone.length >= 10 && (!user.phone || user.phone !== submittedPhone)) {
                            const phoneInUse = await supabaseDb.users.getByIdentifier(submittedPhone).catch(() => null);
                            if (!phoneInUse || phoneInUse.id === user.id) {
                                await supabaseDb.users.updatePhone(user.id, submittedPhone);
                            }
                        }
                    }
                } catch (bgUserErr) {
                    console.warn('[Background User Profile Sync Note]:', bgUserErr.message);
                }
            })();
        } else if (String(userId || '').startsWith('user_phone_')) {
            (async () => {
                try {
                    const user = await supabaseDb.users.getById(userId);
                    if (!user) {
                        await supabaseDb.users.createUser({
                            id: userId,
                            name: submittedName || 'Student',
                            email: submittedEmail || `${userId}@lpu.in`,
                            phone: submittedPhone || null,
                            role: 'student'
                        });
                    }
                } catch { }
            })();
        }

        let normalizedDeliveryAddress = address;
        if (orderMode === 'TAKEAWAY') {
            normalizedDeliveryAddress = `[${targetHostelId}] [Takeaway] Store Pickup: ${storeModeSettings.name} · ${storeModeSettings.address}`;
        } else if (targetHostelId && !normalizedDeliveryAddress.includes(`[${targetHostelId}]`)) {
            normalizedDeliveryAddress = `[${targetHostelId}] ${normalizedDeliveryAddress}`;
        }

        const isFoodOrder = isFoodCart;
        const foodPrepTime = isFoodOrder
            ? orderItems.reduce((mx, it) => Math.max(mx, Number(it.prep_time_minutes || 0)), 0) || 15
            : null;
        const estimatedDeliveryMins = orderMode === 'TAKEAWAY' ? (isFoodOrder ? Math.max(8, Math.min(30, foodPrepTime || 8)) : 4) : (isFoodOrder ? Math.max(11, foodPrepTime || 11) : 5);
        const rawInstructions = req.body.special_instructions ?? req.body.instructions ?? req.body.notes ?? '';
        const specialInstructions = typeof rawInstructions === 'string'
            ? (rawInstructions.trim() === '' ? '' : rawInstructions)
            : String(rawInstructions || '');
        const rawRecommendations = req.body.recommendations ?? req.body.customer_recommendations ?? '';
        const customerRecommendations = typeof rawRecommendations === 'string'
            ? (rawRecommendations.trim() === '' ? '' : rawRecommendations)
            : String(rawRecommendations || '');

        const orderPayload = {
            id: orderId,
            hostel_id: targetHostelId,
            user_id: userId,
            customer_name: customerName,
            customer_phone: customerPhone,
            customer_email: customerEmail,
            status: initialStatus,
            order_mode: orderMode,
            subtotal,
            delivery_fee: deliveryFee,
            platform_fee: handlingFee,
            takeaway_fee: takeawayFee,
            tax: 0,
            total,
            payment_method: method,
            payment_status: 'pending',
            rider_name: rider,
            delivery_address: normalizedDeliveryAddress,
            pickup_store_name: storeModeSettings.name,
            pickup_address: storeModeSettings.address,
            pickup_contact: storeModeSettings.phone,
            pickup_maps_url: storeModeSettings.maps_url,
            pickup_hours: storeModeSettings.hours,
            is_food_order: isFoodOrder,
            prep_time_minutes: foodPrepTime,
            food_status: isFoodOrder ? 'Pending Cook Acceptance' : null,
            cook_acceptance_status: isFoodOrder ? 'Pending Cook Acceptance' : null,
            special_instructions: specialInstructions,
            recommendations: customerRecommendations,
            estimated_delivery_mins: estimatedDeliveryMins
        };

        // Final atomic pre-insert store lock re-verification to eliminate TOCTOU race windows
        let finalLockCheck;
        try {
            finalLockCheck = await supabaseDb.availability.getStatus(targetHostelId, { fresh: true, failClosed: true });
        } catch (finalLockErr) {
            return res.status(503).json({
                success: false,
                error: 'STORE_AVAILABILITY_UNAVAILABLE',
                code: 'STORE_AVAILABILITY_UNAVAILABLE',
                message: 'Unable to verify store availability before confirming order. Please try again.'
            });
        }
        if (!finalLockCheck || finalLockCheck.is_locked) {
            return res.status(400).json({
                success: false,
                error: 'STORE_CLOSED',
                code: 'STORE_CLOSED',
                message: finalLockCheck?.message || `Store for ${targetHostelId} is temporarily closed.`,
                reopen_at: finalLockCheck?.reopen_at || null,
                display_reopen: finalLockCheck?.display_reopen || null,
                availability: finalLockCheck || { is_locked: true, lock_status: 'LOCKED' }
            });
        }

        const createdOrder = await supabaseDb.orders.createOrder(orderPayload, orderItems);
        cache.invalidateOrders();
        cache.invalidateProducts();

        // Clear cart for ordering student in background
        supabaseDb.cart.clearCart(userId).catch(() => { });
        if (guestUserId && guestUserId !== userId) {
            supabaseDb.cart.clearCart(guestUserId).catch(() => { });
        }

        // 1. Broadcast Real-Time Stock Updates to ALL Connected Clients & Admin Dashboards (including shared-group siblings)
        if (Array.isArray(createdOrder.stockUpdates)) {
            for (const su of createdOrder.stockUpdates) {
                try {
                    if (typeof broadcastHostelInventorySync === 'function') {
                        broadcastHostelInventorySync(su.productId, su.newStock, su.newInStock, su.hostel_id);
                    } else {
                        broadcastInventoryUpdate(su.productId, su.newStock, su.newInStock, su.hostel_id);
                    }
                } catch (wsErr) {
                    console.warn('[WS Stock Broadcast Note]:', wsErr.message);
                }
            }
            if (typeof flushRealtimeBroadcasts === 'function') {
                await flushRealtimeBroadcasts(600);
            }
        }

        // 2. Broadcast to live Admin and Tracking WebSockets
        try {
            broadcastOrderPlaced({
                id: orderId,
                hostel_id: targetHostelId,
                user_id: userId,
                customer_name: customerName,
                customer_phone: customerPhone,
                customer_email: customerEmail,
                status: initialStatus,
                total,
                item_summary: orderItems.map(i => `${i.name} (x${i.quantity})`).join(', '),
                items: orderItems.map(i => ({
                    product_id: i.product_id,
                    name: i.name,
                    quantity: i.quantity,
                    price: i.price,
                    image_url: i.image_url || ''
                })),
                delivery_address: normalizedDeliveryAddress,
                payment_method: method,
                created_at: new Date().toISOString()
            });
        } catch (e) {
            console.error('[WS Broadcast Warning]:', e.message);
        }

        // 3. Save persistent Admin Order Notification for closed-browser review
        const extractedRoomMatch = String(normalizedDeliveryAddress || '').match(/(?:Room|Flat)\s*([a-zA-Z0-9\-]+)/i);
        const resolvedRoom = extractedRoomMatch ? extractedRoomMatch[1] : (req.body.room || '');
        try {
            const adminNotificationService = require('../services/adminNotificationService');
            adminNotificationService.saveOrderNotification(
                createdOrder || { id: orderId, total, delivery_address: normalizedDeliveryAddress, hostel_id: orderPayload.hostel_id, room: resolvedRoom, customer_name: customerName },
                orderItems
            );
        } catch (notifErr) {
            console.warn('[Admin Notification Persistence Warning]:', notifErr.message);
        }

        // 3b. Trigger background Web Push to delivery runners & managers (wakes up closed devices/screens)
        try {
            const pushService = require('../notifications/pushService');
            pushService.notifyNewOrder({
                id: orderId,
                total,
                delivery_address: normalizedDeliveryAddress || address,
                hostel_id: orderPayload.hostel_id,
                room: resolvedRoom,
                customer_name: customerName,
                items: orderItems
            }).catch(pErr => console.warn('[Push Service New Order Note]:', pErr.message));
        } catch (pushErr) { }

        // 4. Automatic Food Department Order Routing for Quick's Instant Food items
        let foodMetaRecord = null;
        try {
            foodMetaRecord = await foodOrderService.handleNewFoodOrder({
                orderId,
                orderPayload,
                foodItems: orderItems,
                instructions: specialInstructions,
                recommendations: customerRecommendations
            });
        } catch (foodRouteErr) {
            console.warn('[Food Department Auto-Routing Note]:', foodRouteErr.message);
        }

        res.json({
            success: true,
            orderId,
            order: foodMetaRecord ? {
                ...createdOrder,
                is_food_order: true,
                food_status: foodMetaRecord.food_status,
                cook_acceptance_status: foodMetaRecord.cook_acceptance_status,
                cook_id: foodMetaRecord.cook_id,
                cook_name: foodMetaRecord.cook_name,
                prep_time_minutes: foodMetaRecord.prep_time_minutes,
                special_instructions: foodMetaRecord.special_instructions,
                instructions: foodMetaRecord.instructions,
                recommendations: foodMetaRecord.recommendations
            } : createdOrder,
            pricing: {
                subtotal,
                global_discount: discountVal,
                discount_5_percent: discountVal,
                delivery_fee: deliveryFee,
                platform_fee: handlingFee,
                tax: 0,
                total
            },
            message: isFoodOrder ? 'Order placed successfully! 11-minute delivery countdown initiated.' : 'Order placed successfully! 5-minute delivery countdown initiated.'
        });
    } catch (err) {
        console.error('[Checkout Error]:', err.message);
        const isClientError = /out of stock|available|Cart is empty|no longer available|insufficient/i.test(err.message);
        res.status(isClientError ? 400 : 500).json({
            success: false,
            error: isClientError ? err.message : 'Unable to complete checkout at this time. Please try again.',
            code: isClientError ? 'STOCK_ERROR' : 'CHECKOUT_ERROR'
        });
    }
}

// GET /api/checkout/settings (Public - returns active offers & charges for checkout calculations)
router.get('/settings', async (req, res) => {
    try {
        const settings = await checkoutSettingsService.getSettings();
        res.json({
            success: true,
            settings
        });
    } catch (err) {
        console.error('[Checkout Settings Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to load checkout settings.' });
    }
});

router.post('/', handlePlaceOrder);
router.post('/place', handlePlaceOrder);

module.exports = router;
