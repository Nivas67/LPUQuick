const express = require('express');
const router = express.Router();
const supabaseDb = require('../db/supabaseDb');
const checkoutSettingsService = require('../services/checkoutSettingsService');
const { resolveRequestActor, isOwnerMatch, setGuestSessionCookie } = require('../services/customerAuth');

const GUEST_ID_RE = /^guest_[a-zA-Z0-9_-]{4,64}$/;

async function authorizeCartActor(req, res, userId, { allowNewGuestInit = false } = {}) {
    const uid = String(userId || '').trim();
    if (!uid) {
        res.status(400).json({ error: 'userId is required' });
        return null;
    }
    const actor = await resolveRequestActor(req);
    if (uid.startsWith('guest_')) {
            if (!GUEST_ID_RE.test(uid) || uid.toLowerCase() === 'guest_student') {
                res.status(400).json({ error: 'Invalid guest cart identifier' });
                return null;
            }
                if (actor.isOwner) {
                    return actor;
                }
                if (actor.guestId && actor.guestId !== uid) {
                    res.status(403).json({ success: false, code: 'FORBIDDEN_CART_SCOPE', error: 'Guest cart session mismatch.' });
                    return null;
                }
                if (!actor.guestId) {
                    if (!allowNewGuestInit) {
                        res.status(401).json({ success: false, code: 'GUEST_SESSION_REQUIRED', error: 'Guest cart session required.' });
                        return null;
                    }
                            // Prevent hijacking an existing populated guest cart OR reusing a post-checkout guest ID
                            const { getSupabaseClient } = require('../supabase');
                            const sb = getSupabaseClient();
                            if (sb) {
                                const existing = await supabaseDb.cart.getCart(uid);
                                if (existing && Array.isArray(existing.items) && existing.items.length > 0) {
                                    res.status(401).json({ success: false, code: 'GUEST_SESSION_REQUIRED', error: 'Guest cart session required.' });
                                    return null;
                                }
                                const { data: priorOrders } = await sb
                                    .from('orders')
                                    .select('id')
                                    .or(`user_id.eq.${uid},guest_id.eq.${uid}`)
                                    .limit(1);
                                if (Array.isArray(priorOrders) && priorOrders.length > 0) {
                                    res.status(401).json({ success: false, code: 'GUEST_SESSION_REQUIRED', error: 'Guest cart session required.' });
                                    return null;
                                }
                            }
                        }
                        setGuestSessionCookie(res, req, uid);
                        return actor;
                    }
                    if (!actor.isOwner && !actor.isCustomer) {
                        res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required for customer cart.' });
                        return null;
                    }
                    if (!isOwnerMatch(actor, uid)) {
                        res.status(403).json({ success: false, code: 'FORBIDDEN_CART_SCOPE', error: 'Cannot access another customer cart.' });
                        return null;
                    }
                    return actor;
                }

                // Pricing Calculation Engine (Powered by checkoutSettingsService with fallback)
                function calculatePricing(items = [], settings = null) {
                    return checkoutSettingsService.calculateCharges(items, settings);
                }

                function formatCartResponse(cart) {
                    if (!cart) {
                        return { items: [], item_count: 0, total_items: 0, pricing: calculatePricing([]) };
                    }
                    const items = Array.isArray(cart.items) ? cart.items : [];
                    const pricing = calculatePricing(items);
                    return {
                        ...cart,
                        items,
                        item_count: pricing.item_count,
                        total_items: pricing.total_items,
                        pricing
                    };
                }

                function getHostelFromReq(req) {
                    const raw = req.query?.hostel_id || req.query?.hostelId || req.query?.hostel || req.body?.hostel_id || req.body?.hostelId || req.body?.hostel || req.headers?.['x-hostel-id'];
                    if (!raw || raw === 'all' || raw === 'ALL') return null;
                    const match = String(raw).match(/(BH|GH)[-\s]?(\d+)/i);
                    if (match) return `${match[1].toUpperCase()}-${match[2]}`;
                    return String(raw).trim().toUpperCase();
                }

                // GET /api/cart?userId=... or GET /api/cart?user_id=...
                router.get('/', async (req, res) => {
                    const userId = req.query.userId || req.query.user_id || req.query.id;
                    const actor = await authorizeCartActor(req, res, userId, { allowNewGuestInit: true });
                    if (!actor) return;
                    const hostelId = getHostelFromReq(req);
                    try {
                        const cart = await supabaseDb.cart.getCart(userId, hostelId);
                        res.json(formatCartResponse(cart));
                    } catch (err) {
                        console.error('[Cart Fetch Error]:', err.message);
                        res.status(500).json({ error: 'Failed to retrieve cart. Please try again.' });
                    }
                });

                // GET /api/cart/:userId
                router.get('/:userId', async (req, res) => {
                    const { userId } = req.params;
                    const actor = await authorizeCartActor(req, res, userId);
                    if (!actor) return;
                    const hostelId = getHostelFromReq(req);
                    try {
                        const cart = await supabaseDb.cart.getCart(userId, hostelId);
                        res.json(formatCartResponse(cart));
                    } catch (err) {
                        console.error('[Cart Fetch User Error]:', err.message);
                        res.status(500).json({ error: 'Failed to retrieve cart. Please try again.' });
                    }
                });

                function normHostelToken(h) {
                    return String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
                }

                function isItemCompatibleWithHostel(item, targetHostel) {
                    if (!item || !targetHostel) return false;
                    if (item.deleted) return false;
                    if (item.is_campus_baseline) return true;
                    const targetTok = normHostelToken(targetHostel);
                    if (item.hostel_id && normHostelToken(item.hostel_id) === targetTok) {
                        return true;
                    }
                    if (Array.isArray(item.assigned_hostels) && item.assigned_hostels.length > 0) {
                        return item.assigned_hostels.some(h => normHostelToken(h) === targetTok);
                    }
                    const itemHostel = item.origin_hostel || item.hostel_id || 'BH-13';
                    if (normHostelToken(itemHostel) === targetTok) return true;
                    try {
                        const hostelGroupService = require('../services/hostelGroupService');
                        return hostelGroupService.getSharedPoolId(itemHostel) === hostelGroupService.getSharedPoolId(targetHostel);
                    } catch (e) {
                        return false;
                    }
                }

                function areCartItemsCompatible(existingItem, incomingItem) {
                    if (!existingItem || !incomingItem) return true;
                    if (existingItem.is_campus_baseline || incomingItem.is_campus_baseline) return true;
                    const existingHostel = existingItem.origin_hostel || existingItem.hostel_id || 'BH-13';
                    const incomingHostel = incomingItem.origin_hostel || incomingItem.hostel_id || 'BH-13';
                    if (normHostelToken(existingHostel) === normHostelToken(incomingHostel)) return true;

                    const existingList = Array.isArray(existingItem.assigned_hostels) && existingItem.assigned_hostels.length > 0
                        ? existingItem.assigned_hostels.map(normHostelToken)
                        : null;
                    const incomingList = Array.isArray(incomingItem.assigned_hostels) && incomingItem.assigned_hostels.length > 0
                        ? incomingItem.assigned_hostels.map(normHostelToken)
                        : null;

                    if (existingList && incomingList) {
                        if (existingList.some(h => incomingList.includes(h))) return true;
                    } else if (existingList && existingList.includes(normHostelToken(incomingHostel))) {
                        return true;
                    } else if (incomingList && incomingList.includes(normHostelToken(existingHostel))) {
                        return true;
                    }

                    try {
                        const hostelGroupService = require('../services/hostelGroupService');
                        if (hostelGroupService.getSharedPoolId(existingHostel) === hostelGroupService.getSharedPoolId(incomingHostel)) {
                            return true;
                        }
                    } catch (e) { }

                    return false;
                }

                async function checkHostelConflict(userId, productId, hostelId = null) {
                    try {
                        try {
                            const hostelGroupService = require('../services/hostelGroupService');
                            await hostelGroupService.init().catch(() => {});
                        } catch (e) { }
                        const [cart, product] = await Promise.all([
                            supabaseDb.cart.getCart(userId, hostelId),
                            supabaseDb.products.getById(productId, hostelId)
                        ]);

                        if (cart && Array.isArray(cart.items) && cart.items.length > 0 && product) {
                            const otherItems = cart.items.filter(it => (it.product_id || it.id) !== productId);
                            if (otherItems.length > 0) {
                                if (hostelId) {
                                    const incompatibleExisting = otherItems.find(it => !isItemCompatibleWithHostel(it, hostelId));
                                    if (incompatibleExisting) {
                                        return {
                                            hasConflict: true,
                                            cartHostel: incompatibleExisting.origin_hostel || incompatibleExisting.hostel_id || 'BH-13',
                                            productHostel: product.hostel_id || hostelId
                                        };
                                    }
                                    if (product.deleted) {
                                        return {
                                            hasConflict: true,
                                            cartHostel: hostelId,
                                            productHostel: product.origin_hostel || product.hostel_id || 'BH-13'
                                        };
                                    }
                                    return { hasConflict: false };
                                }

                                const productHostel = product.hostel_id || product.origin_hostel || 'BH-13';
                                const incompatibleExisting = otherItems.find(it => !areCartItemsCompatible(it, product));
                                if (incompatibleExisting) {
                                    return {
                                        hasConflict: true,
                                        cartHostel: incompatibleExisting.origin_hostel || incompatibleExisting.hostel_id || 'BH-13',
                                        productHostel
                                    };
                                }
                            }
                        }
                    } catch (e) { }
                    return { hasConflict: false };
                }

                // POST /api/cart/check-conflict (Pre-flight conflict checker)
                router.post('/check-conflict', async (req, res) => {
                    const { userId, productId, incoming_hostel_id, existing_items } = req.body;
                    const hostelId = getHostelFromReq(req);
                    if (userId && productId) {
                        const actor = await authorizeCartActor(req, res, userId, { allowNewGuestInit: true });
                        if (!actor) return;
                        const conflict = await checkHostelConflict(userId, productId, hostelId);
                        return res.json({ conflict: conflict.hasConflict, ...conflict });
                    }
                    if (incoming_hostel_id && Array.isArray(existing_items) && existing_items.length > 0) {
                        const existingHostel = existing_items[0]?.hostel_id || 'BH-13';
                        const hasConflict = !areCartItemsCompatible(existing_items[0], { hostel_id: incoming_hostel_id });
                        return res.json({ conflict: hasConflict, cartHostel: existingHostel, productHostel: incoming_hostel_id });
                    }
                    return res.json({ conflict: false });
                });

                // POST /api/cart/set-quantity (Authoritative atomic quantity setter - no duplication)
                router.post('/set-quantity', async (req, res) => {
                    const userId = req.body.userId || req.body.user_id;
                    const productId = req.body.productId || req.body.product_id;
                    const quantity = req.body.quantity !== undefined ? Number(req.body.quantity) : 0;
                    const hostelId = getHostelFromReq(req);

                    if (!userId || !productId) {
                        return res.status(400).json({ error: 'userId and productId are required' });
                    }
                    const actor = await authorizeCartActor(req, res, userId, { allowNewGuestInit: true });
                    if (!actor) return;

                    if (quantity > 0) {
                        const conflict = await checkHostelConflict(userId, productId, hostelId);
                        if (conflict.hasConflict) {
                            return res.status(400).json({
                                error: `Your cart contains items from ${conflict.cartHostel}. Clear your cart to add items from ${conflict.productHostel}.`,
                                code: 'MIXED_HOSTELS',
                                cart_hostel: conflict.cartHostel,
                                product_hostel: conflict.productHostel
                            });
                        }
                    }

                    try {
                        const cart = await supabaseDb.cart.setQuantity(userId, productId, quantity, hostelId);
                        res.json(formatCartResponse(cart));
                    } catch (err) {
                        const isClientErr = /out of stock|insufficient|max|invalid|not found/i.test(err.message);
                        res.status(isClientErr ? 400 : 500).json({ error: isClientErr ? err.message : 'Failed to update cart item quantity.' });
                    }
                });

                // POST /api/cart and POST /api/cart/add (Add item to cart)
                async function handleAddToCart(req, res) {
                    const userId = req.body.userId || req.body.user_id;
                    const productId = req.body.productId || req.body.product_id;
                    const quantity = req.body.quantity !== undefined ? Number(req.body.quantity) : 1;
                    const hostelId = getHostelFromReq(req);

                    if (!userId || !productId) {
                        return res.status(400).json({ error: 'userId and productId are required' });
                    }
                    const actor = await authorizeCartActor(req, res, userId, { allowNewGuestInit: true });
                    if (!actor) return;

                    const conflict = await checkHostelConflict(userId, productId, hostelId);
                    if (conflict.hasConflict) {
                        return res.status(400).json({
                            error: `Your cart contains items from ${conflict.cartHostel}. Clear your cart to add items from ${conflict.productHostel}.`,
                            code: 'MIXED_HOSTELS',
                            cart_hostel: conflict.cartHostel,
                            product_hostel: conflict.productHostel
                        });
                    }

                    try {
                        const cart = await supabaseDb.cart.addItem(userId, productId, quantity, hostelId);
                        res.json(formatCartResponse(cart));
                    } catch (err) {
                        const isClientErr = /out of stock|insufficient|max|invalid|not found/i.test(err.message);
                        res.status(isClientErr ? 400 : 500).json({ error: isClientErr ? err.message : 'Failed to add item to cart.' });
                    }
                }

                router.post('/', handleAddToCart);
                router.post('/add', handleAddToCart);

                // PUT /api/cart/:id (Update quantity)
                router.put('/:id', async (req, res) => {
                    const { id } = req.params;
                    const { quantity, userId } = req.body;
                    const hostelId = getHostelFromReq(req);

                    if (quantity === undefined) {
                        return res.status(400).json({ error: 'quantity is required' });
                    }
                    const actor = await authorizeCartActor(req, res, userId);
                    if (!actor) return;

                    try {
                        const cart = await supabaseDb.cart.updateItem(id, Number(quantity), userId, hostelId);
                        res.json(formatCartResponse(cart));
                    } catch (err) {
                        console.error('[Cart Update Error]:', err.message);
                        res.status(400).json({ error: 'Failed to update cart item.' });
                    }
                });

                // DELETE /api/cart/:id (Remove single item by cartId or productId)
                router.delete('/:id', async (req, res) => {
                    const { id } = req.params;
                    const userId = req.body?.userId || req.query?.userId;
                    const hostelId = getHostelFromReq(req);

                    const actor = await authorizeCartActor(req, res, userId);
                    if (!actor) return;

                    try {
                        if (id && id.startsWith('prod_')) {
                            const cart = await supabaseDb.cart.setQuantity(userId, id, 0, hostelId);
                            return res.json(formatCartResponse(cart));
                        }
                        const cart = await supabaseDb.cart.updateItem(id, 0, userId, hostelId);
                        res.json(formatCartResponse(cart));
                    } catch (err) {
                        console.error('[Cart Remove Error]:', err.message);
                        res.status(500).json({ error: 'Failed to update cart. Please try again.' });
                    }
                });

                // DELETE /api/cart/user/:userId (Clear entire cart)
                router.delete('/user/:userId', async (req, res) => {
                    const { userId } = req.params;
                    const actor = await authorizeCartActor(req, res, userId);
                    if (!actor) return;
                    try {
                        await supabaseDb.cart.clearCart(userId);
                        res.json({ message: 'Cart cleared successfully', ...formatCartResponse({ items: [] }) });
                    } catch (err) {
                        console.error('[Cart Clear Error]:', err.message);
                        res.status(500).json({ error: 'Failed to clear cart. Please try again.' });
                    }
                });

                // POST /api/cart/merge (Migrate guest cart items to logged in user)
                router.post('/merge', async (req, res) => {
                    const { guestUserId, targetUserId } = req.body;
                    if (!guestUserId || !targetUserId) {
                        return res.status(400).json({ error: 'guestUserId and targetUserId are required' });
                    }
                    const actor = await authorizeCartActor(req, res, targetUserId);
                    if (!actor) return;
                    if (!actor.isAdmin && actor.guestId !== String(guestUserId).trim()) {
                        return res.status(403).json({ success: false, code: 'FORBIDDEN_CART_SCOPE', error: 'Guest cart session mismatch.' });
                    }
                    try {
                        const hostelId = getHostelFromReq(req);
                        const cart = await supabaseDb.cart.mergeCart(guestUserId, targetUserId, hostelId);
                        res.json(formatCartResponse(cart));
                    } catch (err) {
                        console.error('[Cart Merge Error]:', err.message);
                        res.status(500).json({ error: 'Failed to merge cart. Please try again.' });
                    }
                });

                module.exports = router;
                module.exports.calculatePricing = calculatePricing;
                module.exports.formatCartResponse = formatCartResponse;
