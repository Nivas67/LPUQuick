const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const requireAdmin = require('../middleware/adminAuth');
const { verifyAdminToken, resolveAdminRoles, staffUserCache, KNOWN_STAFF_FALLBACKS, syncSessionRevocationEpoch } = require('../middleware/adminAuth');
const tokenRevocationService = require('../services/tokenRevocationService');
const supabaseDb = require('../db/supabaseDb');
const cache = require('../cache');
const { broadcastInventoryUpdate, broadcastHostelInventorySync, broadcastCatalogUpdate, flushRealtimeBroadcasts } = require('../realtime');

function isPlatformOwnerToken(tokenString) {
    if (!tokenString || typeof tokenString !== 'string') return false;
    let cleanToken = tokenString.trim();
    if (cleanToken.startsWith('Bearer ')) cleanToken = cleanToken.slice(7).trim();
    const verified = verifyAdminToken(cleanToken);
    if (!verified) return false;
    if (verified.role === 'owner' || (Array.isArray(verified.roles) && verified.roles.includes('owner'))) return true;
    if (verified.sub === 'nivas_naidu_ad') return true;

    let user = null;
    if (staffUserCache) {
        const entry = staffUserCache.get(verified.sub);
        user = entry?.user || entry || null;
    }
    if (!user && process.env.NODE_ENV !== 'production' && !process.env.VERCEL && KNOWN_STAFF_FALLBACKS) {
        user = KNOWN_STAFF_FALLBACKS[verified.sub];
    }
    if (user && (user.role === 'owner' || user.is_owner || user.id === 'nivas_naidu_ad' || user.email === 'nivasnaiduad@lpu-quick.com')) return true;
    const roles = resolveAdminRoles ? resolveAdminRoles(user || { id: verified.sub, role: verified.role }) : [];
    return roles.includes('owner');
}

function isAdminToken(tokenString) {
    if (!tokenString || typeof tokenString !== 'string') return false;
    let cleanToken = tokenString.trim();
    if (cleanToken.startsWith('Bearer ')) cleanToken = cleanToken.slice(7).trim();
    const verified = verifyAdminToken(cleanToken);
    return Boolean(verified);
}

const { getSupabaseClient } = require('../supabase');
const { validateBase64Image, sanitizeFileName, sanitizeSafeImageUrl } = require('../services/securityService');

function normalizeHostelCode(hostelId) {
    if (supabaseDb.products && typeof supabaseDb.products._normalizeHostelCode === 'function') {
        return supabaseDb.products._normalizeHostelCode(hostelId);
    }
    if (!hostelId || hostelId === 'all' || hostelId === 'ALL') return 'BH-13';
    const str = String(hostelId).trim().toUpperCase();
    const match = str.match(/^(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i) || str.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
    if (match) return `${match[1].toUpperCase()}-${match[2]}`;
    return str === 'CAMPUS' ? 'BH-13' : str.replace(/\s+/g, '-');
}

function isOwnerAdminUser(adminUser) {
    return Boolean(
        adminUser &&
        (
            adminUser.is_owner ||
            adminUser.id === 'nivas_naidu_ad' ||
            adminUser.sub === 'nivas_naidu_ad' ||
            adminUser.role === 'owner' ||
            (Array.isArray(adminUser.roles) && adminUser.roles.includes('owner'))
        )
    );
}

function extractAdminTokenFromReq(req) {
    const h = req?.headers?.['x-admin-token'] || req?.headers?.['authorization'] || req?.headers?.['x-admin-key'] || '';
    let tok = typeof h === 'string' ? h.trim() : '';
    if (!tok && req?.cookies?.lpuquick_admin_token) {
        tok = String(req.cookies.lpuquick_admin_token).trim();
    } else if (!tok && req?.headers?.cookie) {
        for (const part of String(req.headers.cookie).split(';')) {
            const idx = part.indexOf('=');
            if (idx === -1) continue;
            if (part.slice(0, idx).trim() === 'lpuquick_admin_token') {
                tok = decodeURIComponent(part.slice(idx + 1).trim());
                break;
            }
        }
    }
    if (tok.startsWith('Bearer ')) tok = tok.slice(7).trim();
    return tok;
}

async function resolveAdminContextForProducts(req) {
    const cleanToken = extractAdminTokenFromReq(req);
    if (!cleanToken) return null;
    if (typeof syncSessionRevocationEpoch === 'function') {
        await syncSessionRevocationEpoch().catch(() => { });
    }
    const verified = verifyAdminToken(cleanToken);
    if (!verified || !verified.sub) return null;
    if (verified.jti && await tokenRevocationService.isTokenRevoked(verified.jti)) {
        return null;
    }

    let user = null;
    let dbLookupSucceeded = false;
    try {
        user = await supabaseDb.users.getUserById(verified.sub);
        dbLookupSucceeded = true;
        if (user && (user.role === 'admin' || user.role === 'owner')) {
            if (staffUserCache) staffUserCache.set(user.id, { user, cachedAt: Date.now() });
        } else if (staffUserCache) {
            staffUserCache.delete(verified.sub);
        }
    } catch (e) {
        dbLookupSucceeded = false;
    }

    if (!user && !dbLookupSucceeded) {
        const cached = staffUserCache && staffUserCache.get(verified.sub);
        const { getSupabaseClient: getSb } = require('../supabase');
        const hasLiveDb = Boolean(getSb());
        const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
        if (cached && (Date.now() - (cached.cachedAt || 0) < 2 * 60 * 1000)) {
            user = cached.user;
        } else if (!isProd && !hasLiveDb && KNOWN_STAFF_FALLBACKS && KNOWN_STAFF_FALLBACKS[verified.sub]) {
            user = { ...KNOWN_STAFF_FALLBACKS[verified.sub] };
        }
    }

    if (!user || (user.account_status && user.account_status !== 'ACTIVE') || (user.role !== 'admin' && user.role !== 'owner')) {
        return null;
    }

    const roles = resolveAdminRoles ? resolveAdminRoles(user) : [user.role || 'admin'];
    const isOwner = Boolean(
        user.is_owner ||
        roles.includes('owner') ||
        user.role === 'owner' ||
        user.id === 'nivas_naidu_ad'
    );

    if (isOwner) {
        return { user: { ...user, roles, is_owner: true }, sub: user.id, isOwner: true, assignedHostels: [], normSet: new Set() };
    }

    let assignedHostels = (user.assigned_hostels && Array.isArray(user.assigned_hostels) && user.assigned_hostels.length > 0)
        ? [...user.assigned_hostels]
        : (user.assigned_hostel_id ? [user.assigned_hostel_id] : []);

    if (user.dob && typeof user.dob === 'string' && user.dob.startsWith('{')) {
        try {
            const parsed = JSON.parse(user.dob);
            if (Array.isArray(parsed.assigned_hostels) && parsed.assigned_hostels.length > 0) {
                assignedHostels = [...parsed.assigned_hostels];
            } else if (parsed.assigned_hostel_id && !assignedHostels.includes(parsed.assigned_hostel_id)) {
                assignedHostels.push(parsed.assigned_hostel_id);
            }
        } catch (e) { }
    }

    if (user.assigned_hostel_id && !assignedHostels.includes(user.assigned_hostel_id)) {
        assignedHostels.unshift(user.assigned_hostel_id);
    }

    if (assignedHostels.length === 0 && supabaseDb.hostels && typeof supabaseDb.hostels.getAll === 'function') {
        try {
            const hostels = await supabaseDb.hostels.getAll({ includeInactive: true });
            const managed = (hostels || []).filter(h => h.manager_user_id === user.id).map(h => h.id);
            if (managed.length > 0) assignedHostels = managed;
        } catch (e) { }
    }

    const normalizedList = Array.from(new Set(assignedHostels.map(h => normalizeHostelCode(h)).filter(Boolean)));
    const normSet = new Set(normalizedList.map(h => h.toUpperCase().replace(/[^A-Z0-9]/g, '')));
    return { user: { ...user, roles, is_owner: false, assigned_hostels: normalizedList }, sub: user.id, isOwner: false, assignedHostels: normalizedList, normSet };
}

function resolveTargetHostelForMutation(req, explicitHostel = null) {
    const isOwner = isOwnerAdminUser(req.admin);
    const rawHostel = explicitHostel !== null && explicitHostel !== undefined ? String(explicitHostel).trim() : '';

    if (isOwner) {
        if (rawHostel && rawHostel.toUpperCase() === 'ALL') {
            return { allowed: true, isOwner: true, targetHostel: 'BH-13' };
        }
        return { allowed: true, isOwner: true, targetHostel: normalizeHostelCode(rawHostel || 'BH-13') };
    }

    if (rawHostel) {
        if (rawHostel.toUpperCase() === 'ALL' || (req.admin?.canAccessHostel && !req.admin.canAccessHostel(rawHostel))) {
            return {
                allowed: false,
                status: 403,
                code: 'FORBIDDEN',
                error: 'Forbidden: You only have access to manage products in your assigned hostels.'
            };
        }
        return { allowed: true, isOwner: false, targetHostel: normalizeHostelCode(rawHostel) };
    }

    const fallbackHostel = req.admin?.assigned_hostel_id || (Array.isArray(req.admin?.assigned_hostels) && req.admin.assigned_hostels[0]) || null;
    if (!fallbackHostel) {
        return {
            allowed: false,
            status: 403,
            code: 'FORBIDDEN',
            error: 'Forbidden: No assigned hostel found for store manager.'
        };
    }
    return { allowed: true, isOwner: false, targetHostel: normalizeHostelCode(fallbackHostel) };
}

function analyzeProductOwnership(existing, targetHostel) {
    const originRaw = existing?.origin_hostel || existing?.hostel_id || 'BH-13';
    const originNorm = String(originRaw).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const targetNorm = normalizeHostelCode(targetHostel).toUpperCase().replace(/[^A-Z0-9]/g, '');

    const assignedList = Array.isArray(existing?.assigned_hostels) && existing.assigned_hostels.length > 0
        ? existing.assigned_hostels
        : null;
    if (assignedList) {
        const assignedNorms = assignedList.map(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, ''));
        const inAssigned = assignedNorms.includes(targetNorm);
        return {
            isCampusBaseline: false,
            isCustomForThisHostel: inAssigned,
            belongsToOtherHostel: !inAssigned,
            originRaw
        };
    }

    const isCampusBaseline = Boolean(existing?.is_campus_baseline) || originNorm === 'BH13' || originNorm === 'ALL' || originNorm === 'CAMPUS';

    let isSharedSibling = false;
    try {
        const hostelGroupService = require('../services/hostelGroupService');
        const siblings = hostelGroupService.getSiblingHostels(targetHostel);
        isSharedSibling = siblings.some(s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '') === originNorm);
    } catch (e) { }

    const isCustomForThisHostel = !isCampusBaseline && (originNorm === targetNorm || isSharedSibling);
    const belongsToOtherHostel = !isCampusBaseline && !isCustomForThisHostel;
    return { isCampusBaseline, isCustomForThisHostel, belongsToOtherHostel, originRaw };
}

function parseAssignedHostelsInput(rawInput) {
    if (rawInput === undefined || rawInput === null) return null;
    let list = [];
    if (Array.isArray(rawInput)) {
        list = rawInput;
    } else if (typeof rawInput === 'string' && rawInput.trim()) {
        try {
            const parsed = JSON.parse(rawInput);
            list = Array.isArray(parsed) ? parsed : rawInput.split(',');
        } catch (e) {
            list = rawInput.split(',');
        }
    }
    const clean = Array.from(new Set(
        list
            .map(h => String(h || '').trim())
            .filter(h => h && h.toUpperCase() !== 'ALL')
            .map(h => normalizeHostelCode(h))
            .filter(Boolean)
    ));
    return clean.length > 0 ? clean : null;
}

function findUnauthorizedCatalogDiffs(existing, bodyUpdates) {
    const diffs = [];
    const checkStr = (field, nextVal, currVal) => {
        if (nextVal !== undefined && String(nextVal).trim() !== String(currVal || '').trim()) {
            diffs.push(field);
        }
    };
    const checkNum = (field, nextVal, currVal) => {
        if (nextVal !== undefined && nextVal !== '' && Number(nextVal) !== Number(currVal || 0)) {
            diffs.push(field);
        }
    };
    checkStr('name', bodyUpdates.name, existing.name);
    checkStr('category', bodyUpdates.category, existing.category);
    checkStr('subcategory', bodyUpdates.subcategory, existing.subcategory);
    checkNum('price', bodyUpdates.price, existing.price);
    checkNum('mrp', bodyUpdates.mrp, existing.mrp);
    checkNum('cost_price', bodyUpdates.cost_price !== undefined ? bodyUpdates.cost_price : bodyUpdates.cost, existing.cost_price);
    checkStr('unit', bodyUpdates.unit, existing.unit);
    checkStr('size', bodyUpdates.size, existing.size);
    checkStr('description', bodyUpdates.description, existing.description || existing.size);
    checkStr('image_url', bodyUpdates.image_url, existing.image_url);
    checkStr('image_alt', bodyUpdates.image_alt, existing.image_alt);
    checkStr('tags', bodyUpdates.tags, existing.tags);
    if (bodyUpdates.prep_time_minutes !== undefined && bodyUpdates.prep_time_minutes !== '' && Number(bodyUpdates.prep_time_minutes) !== Number(existing.prep_time_minutes || 10)) {
        diffs.push('prep_time_minutes');
    }
    if (bodyUpdates.assigned_hostels !== undefined) {
        const prevHostels = Array.isArray(existing.assigned_hostels)
            ? existing.assigned_hostels.map(h => normalizeHostelCode(h)).sort().join(',')
            : '';
        const nextHostels = Array.isArray(bodyUpdates.assigned_hostels)
            ? bodyUpdates.assigned_hostels.map(h => normalizeHostelCode(h)).sort().join(',')
            : '';
        if (nextHostels !== prevHostels) diffs.push('assigned_hostels');
    }
    if (bodyUpdates.bestseller !== undefined && Boolean(bodyUpdates.bestseller) !== Boolean(existing.bestseller)) diffs.push('bestseller');
    if (bodyUpdates.is_new !== undefined && Boolean(bodyUpdates.is_new) !== Boolean(existing.is_new)) diffs.push('is_new');
    return diffs;
}

function invalidateAllProductCaches() {
    cache.invalidateProducts();
    cache.clearByPrefix('home:');
    cache.clearByPrefix('products:');
    cache.clearByPrefix('categories:');
    cache.clearByPrefix('search:');
    cache.clearByPrefix('inventory:');
}

async function recordMediaUpdateUrl(url) {
    if (!url || typeof url !== 'string' || url.startsWith('data:')) return;
    try {
        const { getSupabaseClient } = require('../supabase');
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { data: row } = await supabase
            .from('app_availability')
            .select('message')
            .eq('id', 'banners_data')
            .maybeSingle();
        let parsed = { banners: [], settings: { autoplay_delay: 4500, autoplay_enabled: true }, media_updates: [] };
        if (row && row.message) {
            try {
                const raw = JSON.parse(row.message);
                if (raw && typeof raw === 'object') parsed = raw;
            } catch (e) { }
        }
        const list = Array.isArray(parsed.media_updates) ? parsed.media_updates.filter(m => m && m.url && m.url !== url) : [];
        list.push({ url, ts: Date.now() });
        parsed.media_updates = list.slice(-25);
        await supabase.from('app_availability').upsert([{
            id: 'banners_data',
            is_locked: false,
            lock_type: 'BANNERS_CONFIG',
            message: JSON.stringify(parsed),
            updated_at: new Date().toISOString()
        }]);
    } catch (e) { }
}

function broadcastSiblingInventory(productId, stockLeft, inStock, targetHostel) {
    if (typeof broadcastHostelInventorySync === 'function') {
        broadcastHostelInventorySync(productId, stockLeft, inStock, targetHostel);
        return;
    }
    if (typeof broadcastInventoryUpdate !== 'function') return;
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

/**
 * Uploads a base64 image data URL directly to Supabase Object Storage ('products' bucket)
 * and returns the permanent public CDN URL. Validates magic bytes, mime type, and 5MB max size.
 */
async function uploadBase64ToSupabaseStorage(base64Data, preferredName = null) {
    if (!base64Data || typeof base64Data !== 'string') return base64Data;
    if (!base64Data.startsWith('data:image/')) return base64Data;

    const validation = validateBase64Image(base64Data);
    if (!validation.valid) {
        const err = new Error(validation.error);
        err.status = 400;
        throw err;
    }

    const { buffer, mimeType, ext } = validation;
    const cleanPrefix = sanitizeFileName(preferredName);
    const cleanFileName = cleanPrefix ? `${cleanPrefix}_${Date.now()}.${ext}` : `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;

    // 1. Mirror directly to local uploads directory in non-serverless environments
    if (!process.env.VERCEL) {
        try {
            const publicUploads = path.join(__dirname, '..', '..', 'public', 'uploads');
            if (!fs.existsSync(publicUploads)) fs.mkdirSync(publicUploads, { recursive: true });
            fs.writeFileSync(path.join(publicUploads, cleanFileName), buffer);

            const clientUploads = path.join(__dirname, '..', '..', 'client', 'uploads');
            if (fs.existsSync(clientUploads)) {
                fs.writeFileSync(path.join(clientUploads, cleanFileName), buffer);
            }
        } catch (fsErr) {
            console.warn('[Local Image Save Warning]:', fsErr.message);
        }
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
        if (process.env.VERCEL) {
            throw new Error('Cloud storage unavailable for image upload.');
        }
        return `/uploads/${cleanFileName}`;
    }

    try {
        await supabase.storage.createBucket('products', { public: true, fileSizeLimit: 5242880 });
    } catch (e) { }

    const { error: uploadErr } = await supabase.storage
        .from('products')
        .upload(cleanFileName, buffer, {
            contentType: mimeType,
            upsert: true
        });

    if (uploadErr) {
        console.warn('[Supabase Storage Upload Notice]:', uploadErr.message);
        if (process.env.VERCEL) {
            throw new Error(`Cloud image upload failed: ${uploadErr.message}`);
        }
        return `/uploads/${cleanFileName}`;
    }

    const { data: pubData } = supabase.storage.from('products').getPublicUrl(cleanFileName);
    return pubData?.publicUrl || `/uploads/${cleanFileName}`;
}

// POST /api/products/admin/upload-image (Save uploaded photo directly to Supabase Storage CDN)
    router.post('/admin/upload-image', requireAdmin, requireAdmin.requireRole('owner', 'store_manager', 'inventory_manager'), async (req, res) => {
        try {
            const { image_data, filename } = req.body;
            if (!image_data) {
                return res.status(400).json({ success: false, error: 'Image data is required' });
            }

            if (image_data.startsWith('data:image/')) {
                const validation = validateBase64Image(image_data);
                if (!validation.valid) {
                    return res.status(400).json({ success: false, error: validation.error });
                }
                const prefix = sanitizeFileName(filename ? filename.replace(/\.[^/.]+$/, '') : null);
                const publicUrl = await uploadBase64ToSupabaseStorage(image_data, prefix);
                console.log(`[Product Photo Upload] ✅ Saved photo to Supabase Storage: ${publicUrl}`);
                return res.json({ success: true, image_url: publicUrl });
            }

            const safeUrl = sanitizeSafeImageUrl(image_data);
            if (!safeUrl) {
                return res.status(400).json({
                    success: false,
                    code: 'INVALID_IMAGE_URL',
                    error: 'Invalid image URL or unsupported file type. Only HTTPS/HTTP URLs, /uploads paths, or valid JPEG/PNG/WebP images are permitted.'
                });
            }
            return res.json({ success: true, image_url: safeUrl });
        } catch (err) {
            console.error('[Upload Image Error]:', err.message);
            res.status(err.status || 500).json({ success: false, error: err.message || 'Failed to upload image. Please try again.' });
        }
    });

    // POST /api/products/admin/invalidate-cache (Admin manual refresh cache burst)
        router.post('/admin/invalidate-cache', requireAdmin, requireAdmin.requireRole('owner', 'store_manager', 'inventory_manager'), async (req, res) => {
            invalidateAllProductCaches();
            if (supabaseDb.inventory && supabaseDb.inventory._memoryHostelInventory) {
                supabaseDb.inventory._memoryHostelInventory.clear();
            }
            if (supabaseDb.products && typeof supabaseDb.products.bumpCatalogVersion === 'function') {
                await supabaseDb.products.bumpCatalogVersion().catch(() => { });
            }
            res.json({ success: true, message: 'Products and inventory cache cleared' });
        });

        // GET /api/products/:id
        router.get('/:id', async (req, res) => {
            const { id } = req.params;
            try {
                const hostelId = req.query.hostel_id || req.query.hostel;
                const cleanHostel = (hostelId && hostelId !== 'all' && hostelId !== 'ALL') ? normalizeHostelCode(hostelId) : null;

                const adminCtx = await resolveAdminContextForProducts(req);
                const isOwner = Boolean(adminCtx && adminCtx.isOwner);
                const isAdmin = Boolean(adminCtx);

                // Enforce hostel read isolation for authenticated non-owner admins
                if (adminCtx && !isOwner) {
                    const { normSet } = adminCtx;
                    if (cleanHostel) {
                        const normReq = cleanHostel.toUpperCase().replace(/[^A-Z0-9]/g, '');
                        if (!normSet.has(normReq)) {
                            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: You do not have access to view products for this hostel.' });
                        }
                    }
                }

                const forceFresh = Boolean(isAdmin && (req.query.force === 'true' || Boolean(req.query._t)));
                const cacheKey = `products:detail:${id}:${cleanHostel || 'all'}`;
                if (forceFresh) {
                    cache.delete(cacheKey);
                }

                const details = await cache.wrap(cacheKey, async () => {
                    const product = await supabaseDb.products.getById(id, cleanHostel, forceFresh);
                    if (!product) return null;

                    return {
                        ...product,
                        discount_percent: product.mrp > product.price ? Math.round(((product.mrp - product.price) / product.mrp) * 100) : 0,
                        description: product.description || `Fresh campus ${product.name} available at LPU Quick.`,
                        shelf_life: '6 Months',
                        highlights: [
                            '100% Genuine & Sealed Packaging',
                            'Direct Campus Delivery in 3 Minutes',
                            'Available in Tamper-Proof Discreet Bags',
                            'Easy Returns & Instant Replacement'
                        ],
                        storage: 'Store in a cool, dry place away from direct sunlight.',
                        delivery_eta: `3 mins to ${cleanHostel || 'Campus'} (LPU Hostels)`
                    };
                }, forceFresh ? 0 : 2000);

                if (!details) {
                    return res.status(404).json({ error: 'Product not found' });
                }

                if (adminCtx && !isOwner && !details.is_campus_baseline) {
                    const { normSet } = adminCtx;
                    const originNorm = normalizeHostelCode(details.origin_hostel || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '');
                    const assignedProdNorms = Array.isArray(details.assigned_hostels)
                        ? details.assigned_hostels.map(h => normalizeHostelCode(h).toUpperCase().replace(/[^A-Z0-9]/g, ''))
                        : [];
                    const matchesAssignedArr = assignedProdNorms.some(ah => normSet.has(ah));
                    const checkHostel = cleanHostel || Array.from(normSet)[0] || '';
                    let isSibling = false;
                    try {
                        const hostelGroupService = require('../services/hostelGroupService');
                        isSibling = checkHostel ? hostelGroupService.getSiblingHostels(checkHostel).some(s => normalizeHostelCode(s).replace(/[^A-Z0-9]/g, '') === originNorm) : false;
                    } catch (e) { }
                    if (!normSet.has(originNorm) && !matchesAssignedArr && !isSibling) {
                        return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: This product belongs to another hostel store.' });
                    }
                }

                // Security: Only Owner and Store Managers can view wholesale cost to estimate profits.
                // Public storefront customers, cooks, riders, and inventory clerks MUST NOT see cost prices
                res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
                res.setHeader('Pragma', 'no-cache');
                res.setHeader('Expires', '0');

                const detailAdminRoles = Array.isArray(adminCtx?.user?.roles) ? adminCtx.user.roles : [];
                const canViewDetailCost = isOwner || detailAdminRoles.includes('store_manager');
                if (!canViewDetailCost) {
                    const sanitized = { ...details };
                    delete sanitized.cost_price;
                    delete sanitized.cost;
                    return res.json(sanitized);
                }

                res.json(details);
            } catch (err) {
                console.error('[Product Fetch Error]:', err.message);
                res.status(500).json({ error: 'Failed to fetch product details.' });
            }
        });

        // Do not serve static fallback catalog data; live catalog must come strictly from original Supabase DB
        router.get('/', async (req, res) => {
            try {
                const adminCtx = await resolveAdminContextForProducts(req);
                const isAdmin = Boolean(adminCtx);
                const isOwnerAdmin = Boolean(adminCtx && adminCtx.isOwner);

                let hostelId = req.query.hostel_id || req.query.hostel || '';
                let isNonOwnerAdmin = false;
                let nonOwnerNormSet = null;
                let nonOwnerAssignedList = [];

                // If an authenticated non-owner admin has assigned hostel(s) (Store Manager / Inventory Staff), strictly scope to their assigned hostel(s)
                if (adminCtx && !isOwnerAdmin) {
                    isNonOwnerAdmin = true;
                    nonOwnerAssignedList = adminCtx.assignedHostels;
                    nonOwnerNormSet = adminCtx.normSet;

                    const reqHostel = (req.query.hostel_id || req.query.hostel || '').trim().toUpperCase();
                    if (reqHostel && reqHostel !== 'ALL' && reqHostel !== 'all') {
                        const normHostel = normalizeHostelCode(reqHostel);
                        const normReq = normHostel.toUpperCase().replace(/[^A-Z0-9]/g, '');
                        if (!nonOwnerNormSet.has(normReq)) {
                            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: You do not have access to view or manage products for this hostel.' });
                        }
                        hostelId = normHostel;
                    } else if (nonOwnerAssignedList.length >= 1) {
                        hostelId = (reqHostel === 'ALL' && nonOwnerAssignedList.length > 1)
                            ? 'ALL'
                            : nonOwnerAssignedList[0];
                    } else {
                        return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Forbidden: No hostel assigned to your admin account.' });
                    }
                }

                const includeInactive = req.query.includeInactive === 'true';
                const category = req.query.category || '';
                const subcategory = req.query.subcategory || '';
                const sort = req.query.sort || '';
                const wantsFresh = req.query.force === 'true' || Boolean(req.query._t);
                const forceFresh = Boolean(isAdmin && wantsFresh);

                // Never cache live catalog behind Edge CDN for stale durations; ensure immediate update propagation
                res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
                res.setHeader('Pragma', 'no-cache');
                res.setHeader('Expires', '0');

                if (supabaseDb.products && typeof supabaseDb.products.ensureFreshCache === 'function') {
                    await supabaseDb.products.ensureFreshCache(forceFresh || wantsFresh);
                }

                const effectiveQueryHostel = (isNonOwnerAdmin && hostelId === 'ALL' && nonOwnerAssignedList.length > 0)
                    ? nonOwnerAssignedList[0]
                    : hostelId;

                const catalogVer = supabaseDb.products?._localCatalogVersion || '0';
                const cacheKey = isNonOwnerAdmin
                    ? `products:v_${catalogVer}:list:user_${adminCtx.sub}:${hostelId || 'all'}:${includeInactive}:${category}:${subcategory}:${sort}`
                    : `products:v_${catalogVer}:list:${hostelId || 'all'}:${includeInactive}:${category}:${subcategory}:${sort}`;

                if (forceFresh || wantsFresh) {
                    cache.delete(cacheKey);
                }

                const listCacheTtl = forceFresh ? 0 : (wantsFresh ? 1000 : 15000);
                const payload = await cache.wrap(cacheKey, async () => {
                    let products = null;
                    let dbUnavailable = false;
                    try {
                        const queryPromise = supabaseDb.products.getAll({ hostel_id: effectiveQueryHostel, includeInactive, category, subcategory, sort, force: forceFresh || wantsFresh });
                        products = await Promise.race([
                            queryPromise,
                            new Promise((_, reject) => setTimeout(() => reject(new Error('DATABASE_TIMEOUT')), 10000))
                        ]);
                    } catch (queryErr) {
                        dbUnavailable = true;
                        console.warn('[Products Query Notice]:', queryErr.message);
                    }

                    if (!dbUnavailable && Array.isArray(products)) {
                        return { products, isFallback: false };
                    }

                    return { products: null, dbUnavailable: true, isFallback: false };
                }, listCacheTtl);

                if (!payload || payload.dbUnavailable || !Array.isArray(payload.products)) {
                    cache.delete(cacheKey);
                    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
                    return res.status(503).json({
                        success: false,
                        code: 'DATABASE_UNAVAILABLE',
                        error: 'Live product catalog unavailable until original Supabase database connection is active.',
                        products: [],
                        isFallback: false,
                        hostel_id: hostelId || 'all'
                    });
                }

                let rawList = payload.products;

                // Multi-hostel assigned manager viewing "All My Assigned Hostels" (ALL):
                // Restore custom/hostel-specific products created in their OTHER assigned hostels (beyond primary nonOwnerAssignedList[0])
                if (isNonOwnerAdmin && hostelId === 'ALL' && nonOwnerAssignedList.length > 1 && supabaseDb.inventory && typeof supabaseDb.inventory.getAllHostelInventories === 'function') {
                    let allInventories = {};
                    try {
                        allInventories = await supabaseDb.inventory.getAllHostelInventories(forceFresh);
                    } catch (e) { }

                    rawList = rawList.map(p => {
                        if (!p || !p.deleted || p.is_campus_baseline) return p;

                        const prodAssigned = Array.isArray(p.assigned_hostels) && p.assigned_hostels.length > 0
                            ? p.assigned_hostels.map(h => normalizeHostelCode(h))
                            : [normalizeHostelCode(p.origin_hostel || p.hostel_id || 'BH-13')];
                        const prodNorms = prodAssigned.map(h => h.toUpperCase().replace(/[^A-Z0-9]/g, ''));

                        let matchedHostel = nonOwnerAssignedList.find(ah => {
                            const ahNorm = ah.toUpperCase().replace(/[^A-Z0-9]/g, '');
                            return prodNorms.includes(ahNorm);
                        });

                        if (!matchedHostel) {
                            try {
                                const hostelGroupService = require('../services/hostelGroupService');
                                matchedHostel = nonOwnerAssignedList.find(ah => {
                                    const sibs = hostelGroupService.getSiblingHostels(ah).map(s => normalizeHostelCode(s).toUpperCase().replace(/[^A-Z0-9]/g, ''));
                                    return prodNorms.some(pn => sibs.includes(pn));
                                });
                            } catch (e) { }
                        }

                        if (!matchedHostel) return p;

                        const normMatched = supabaseDb.inventory._normalizeHostelId(matchedHostel);
                        const hInv = allInventories[normMatched] || allInventories[matchedHostel] || {};
                        const override = hInv[p.id];
                        if (override && override.deleted) {
                            return p;
                        }
                        const restoredStock = override !== undefined ? Math.max(0, Number(override.stock_left) || 0) : 0;
                        const restoredInStock = override !== undefined ? Boolean(override.in_stock && restoredStock > 0) : false;
                        return {
                            ...p,
                            deleted: false,
                            hostel_id: matchedHostel,
                            stock_left: restoredStock,
                            in_stock: restoredInStock,
                            stock_updated_at: override?.updated_at || null
                        };
                    });
                }

                // Security: Only Owner and Store Managers can view wholesale cost to estimate profits.
                // Public storefront customers, cooks, riders, and inventory clerks MUST NOT see admin cost or profit margins
                const isOwner = isOwnerAdmin;
                const listAdminRoles = Array.isArray(adminCtx?.user?.roles) ? adminCtx.user.roles : [];
                const canViewCost = isOwner || listAdminRoles.includes('store_manager');

                // Filter out deleted items for hostel stores and store managers
                let sanitizedList = rawList;
                if (!isOwner || (hostelId && hostelId !== 'all' && hostelId !== 'ALL')) {
                    sanitizedList = sanitizedList.filter(p => !p.deleted);
                }

                // Strict non-owner isolation: never expose custom products from unassigned hostels
                if (isNonOwnerAdmin && nonOwnerNormSet) {
                    sanitizedList = sanitizedList.filter(p => {
                        const originNorm = normalizeHostelCode(p.origin_hostel || p.hostel_id || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '');
                        const viewHostelNorm = normalizeHostelCode(p.hostel_id || effectiveQueryHostel || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '');
                        if (!nonOwnerNormSet.has(viewHostelNorm)) return false;
                        if (p.is_campus_baseline) return true;
                        if (nonOwnerNormSet.has(originNorm)) return true;
                        if (Array.isArray(p.assigned_hostels) && p.assigned_hostels.some(ah => nonOwnerNormSet.has(normalizeHostelCode(ah).toUpperCase().replace(/[^A-Z0-9]/g, '')))) {
                            return true;
                        }
                        try {
                            const hostelGroupService = require('../services/hostelGroupService');
                            const sibs = hostelGroupService.getSiblingHostels(viewHostelNorm);
                            return sibs.some(s => normalizeHostelCode(s).replace(/[^A-Z0-9]/g, '') === originNorm);
                        } catch (e) {
                            return false;
                        }
                    });
                    if (hostelId && hostelId !== 'ALL' && hostelId !== 'all') {
                        const normTarget = normalizeHostelCode(hostelId).toUpperCase().replace(/[^A-Z0-9]/g, '');
                        sanitizedList = sanitizedList.filter(p => normalizeHostelCode(p.hostel_id || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '') === normTarget);
                    }
                }

                const filteredList = canViewCost
                    ? sanitizedList
                    : sanitizedList.map(p => {
                        const copy = { ...p };
                        delete copy.cost_price;
                        delete copy.cost;
                        return copy;
                    });

                res.json({ products: filteredList, isFallback: false, hostel_id: hostelId || 'all' });
            } catch (err) {
                console.warn('[Products Route Note]:', err.message);
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
                res.status(503).json({ success: false, code: 'DATABASE_UNAVAILABLE', error: 'Live product catalog unavailable.', products: [], isFallback: false });
            }
        });

        // POST /api/products/admin/create (Add new product to Supabase)
            router.post('/admin/create', requireAdmin, requireAdmin.requireRole('owner', 'store_manager', 'inventory_manager'), async (req, res) => {
                const { name, category, subcategory, price, mrp, cost_price, cost, unit, size, image_url, description, tags, bestseller, is_new, stock_left, hostel_id, prep_time_minutes, assigned_hostels, in_stock } = req.body;

                if (!name || !String(name).trim() || !category || !String(category).trim() || price === undefined || price === '') {
                    return res.status(400).json({ success: false, error: 'Name, category, and price are required' });
                }

                const numericPrice = Number(price);
                const numericMrp = (mrp !== undefined && mrp !== null && mrp !== '') ? Number(mrp) : numericPrice;
                const numericCost = Number(cost_price !== undefined ? cost_price : (cost !== undefined ? cost : 0));
                const numericStock = stock_left !== undefined && stock_left !== '' ? Number(stock_left) : 0;
                const numericPrepTime = prep_time_minutes !== undefined && prep_time_minutes !== null && prep_time_minutes !== ''
                    ? Number(prep_time_minutes)
                    : 10;

                if (isNaN(numericPrice) || numericPrice < 0 || isNaN(numericMrp) || numericMrp < 0 || isNaN(numericCost) || numericCost < 0 || isNaN(numericStock) || numericStock < 0 || isNaN(numericPrepTime) || numericPrepTime < 1) {
                    return res.status(400).json({ success: false, error: 'Price, MRP, cost, prep time, and stock must be valid numbers.' });
                }

                try {
                    const parsedAssignedHostels = parseAssignedHostelsInput(assigned_hostels);
                    const primaryHostelInput = hostel_id || req.body.hostel || (parsedAssignedHostels && parsedAssignedHostels[0]) || null;
                    const hostelScope = resolveTargetHostelForMutation(req, primaryHostelInput);
                    if (!hostelScope.allowed) {
                        return res.status(hostelScope.status).json({ success: false, code: hostelScope.code, error: hostelScope.error });
                    }
                    const targetHostel = hostelScope.targetHostel;
                    const isOwner = hostelScope.isOwner;

                    if (parsedAssignedHostels && !isOwner) {
                        const unauthorizedHostel = parsedAssignedHostels.find(h => req.admin?.canAccessHostel && !req.admin.canAccessHostel(h));
                        if (unauthorizedHostel) {
                            return res.status(403).json({
                                success: false,
                                code: 'FORBIDDEN',
                                error: `Forbidden: You do not have permission to assign products to ${unauthorizedHostel}.`
                            });
                        }
                    }

                    const effectiveHostels = parsedAssignedHostels && parsedAssignedHostels.length > 0
                        ? parsedAssignedHostels
                        : null;

                    let finalImageUrl = image_url;
                    if (finalImageUrl && String(finalImageUrl).trim()) {
                        const safeImg = sanitizeSafeImageUrl(finalImageUrl);
                        if (!safeImg) {
                            return res.status(400).json({
                                success: false,
                                code: 'INVALID_IMAGE_URL',
                                error: 'Invalid image URL or image format. Only HTTPS/HTTP URLs, /uploads paths, or valid JPEG/PNG/WebP images are allowed.'
                            });
                        }
                        finalImageUrl = safeImg.startsWith('data:image/')
                            ? await uploadBase64ToSupabaseStorage(safeImg, `prod_${String(name).replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}`)
                            : safeImg;
                    }

                    const targetStock = Math.max(0, Math.floor(numericStock));
                    const targetInStock = in_stock !== undefined ? Boolean(in_stock && targetStock > 0) : (targetStock > 0);

                    // When creating a product for targetHostel (or selected hostels), preserve existing group-hostel inventory sync
                    const created = await supabaseDb.products.create({
                        name: String(name).trim(),
                        hostel_id: effectiveHostels ? effectiveHostels[0] : targetHostel,
                        assigned_hostels: effectiveHostels,
                        prep_time_minutes: Math.max(1, Math.round(numericPrepTime)),
                        category: String(category).trim(),
                        subcategory: subcategory || '',
                        price: numericPrice,
                        mrp: numericMrp,
                        cost_price: numericCost,
                        stock_left: targetStock,
                        unit,
                        size,
                        image_url: finalImageUrl,
                        description,
                        tags,
                        bestseller,
                        is_new,
                        in_stock: targetInStock
                    });

                    const hostelsToSeed = effectiveHostels || [targetHostel];
                    if (supabaseDb.inventory) {
                        for (const h of hostelsToSeed) {
                            await supabaseDb.inventory.setProductStock(h, created.id, {
                                stock_left: targetStock,
                                in_stock: targetInStock,
                                deleted: false
                            });
                        }
                    }

                    invalidateAllProductCaches();
                    const freshProduct = await supabaseDb.products.getById(created.id, effectiveHostels ? effectiveHostels[0] : targetHostel, true);

                    for (const h of hostelsToSeed) {
                        broadcastSiblingInventory(created.id, targetStock, targetInStock, h);
                        if (typeof broadcastCatalogUpdate === 'function') {
                            broadcastCatalogUpdate(created.id, h, 'create', freshProduct || created);
                        }
                    }
                    if (typeof flushRealtimeBroadcasts === 'function') {
                        await flushRealtimeBroadcasts(800);
                    }

                    res.json({
                        success: true,
                        message: effectiveHostels && effectiveHostels.length > 1
                            ? `Product created for ${effectiveHostels.join(', ')}`
                            : `Product created for ${effectiveHostels ? effectiveHostels[0] : targetHostel}`,
                        product: freshProduct || {
                            ...created,
                            stock_left: targetStock,
                            in_stock: targetInStock,
                            hostel_id: effectiveHostels ? effectiveHostels[0] : targetHostel,
                            origin_hostel: effectiveHostels ? effectiveHostels[0] : targetHostel,
                            assigned_hostels: effectiveHostels,
                            prep_time_minutes: Math.max(1, Math.round(numericPrepTime))
                        }
                    });
                } catch (err) {
                    console.error('[Create Product Error]:', err.message);
                    res.status(err.status || 500).json({ success: false, error: err.message || 'Failed to create product.' });
                }
            });

            // PUT /api/products/admin/update/:id (Edit existing product in Supabase with optimistic locking)
                router.put('/admin/update/:id', requireAdmin, requireAdmin.requireRole('owner', 'store_manager', 'inventory_manager'), async (req, res) => {
                    const { id } = req.params;
                    try {
                        const updateData = { ...req.body };
                        const hostelScope = resolveTargetHostelForMutation(req, updateData.hostel_id || updateData.hostel || null);
                        if (!hostelScope.allowed) {
                            return res.status(hostelScope.status).json({ success: false, code: hostelScope.code, error: hostelScope.error });
                        }
                        const { isOwner, targetHostel } = hostelScope;

                        const existing = await supabaseDb.products.getById(id, targetHostel, true);
                        if (!existing) {
                            return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Product not found.' });
                        }

                        const { isCustomForThisHostel, belongsToOtherHostel } = analyzeProductOwnership(existing, targetHostel);

                        // Strict Hostel Ownership Enforcement on Backend
                        if (!isOwner && belongsToOtherHostel) {
                            return res.status(403).json({
                                success: false,
                                code: 'FORBIDDEN',
                                error: `Forbidden: This custom product belongs to ${existing.origin_hostel} and cannot be modified from ${targetHostel}.`
                            });
                        }
                        // Prevent a single-hostel manager from hijacking or delisting a multi-hostel product shared with unassigned hostels
                        if (!isOwner && Array.isArray(existing.assigned_hostels) && existing.assigned_hostels.length > 0) {
                            const unownedSharedHostel = existing.assigned_hostels.find(h => req.admin?.canAccessHostel && !req.admin.canAccessHostel(h));
                            if (unownedSharedHostel) {
                                return res.status(403).json({
                                    success: false,
                                    code: 'FORBIDDEN',
                                    error: `Forbidden: Shared product is also assigned to ${unownedSharedHostel}. Only Owner may edit catalog metadata for shared products.`
                                });
                            }
                        }

                        // Validate numeric inputs if provided
                        if (updateData.price !== undefined && (isNaN(Number(updateData.price)) || Number(updateData.price) < 0)) {
                            return res.status(400).json({ success: false, error: 'Price must be a valid non-negative number.' });
                        }
                        if (updateData.mrp !== undefined && updateData.mrp !== '' && (isNaN(Number(updateData.mrp)) || Number(updateData.mrp) < 0)) {
                            return res.status(400).json({ success: false, error: 'MRP must be a valid non-negative number.' });
                        }
                        if (updateData.stock_left !== undefined && (isNaN(Number(updateData.stock_left)) || Number(updateData.stock_left) < 0)) {
                            return res.status(400).json({ success: false, error: 'Stock quantity must be a valid non-negative integer.' });
                        }

                        // Determine stock updates if provided
                        let targetStock = undefined;
                        let targetInStock = undefined;
                        if (updateData.stock_left !== undefined || updateData.in_stock !== undefined) {
                            if (updateData.stock_left !== undefined) {
                                targetStock = Math.max(0, Math.floor(Number(updateData.stock_left)));
                            } else {
                                targetStock = updateData.in_stock ? (existing.stock_left > 0 ? existing.stock_left : 0) : 0;
                            }
                            if (updateData.in_stock === true && targetStock <= 0) {
                                return res.status(400).json({
                                    success: false,
                                    code: 'STOCK_REQUIRED',
                                    error: 'Cannot mark product In Stock while stock quantity is 0. Please specify a positive stock count.'
                                });
                            }
                            targetInStock = updateData.in_stock !== undefined ? Boolean(updateData.in_stock && targetStock > 0) : targetStock > 0;
                        }

                        const expectedVersion = updateData.expected_version !== undefined
                            ? updateData.expected_version
                            : (updateData.version !== undefined ? updateData.version : undefined);
                        const hasExpectedStockToken = Object.prototype.hasOwnProperty.call(updateData, 'expected_stock_updated_at')
                            || Object.prototype.hasOwnProperty.call(updateData, 'stock_updated_at');
                        const expectedStockUpdatedAt = Object.prototype.hasOwnProperty.call(updateData, 'expected_stock_updated_at')
                            ? updateData.expected_stock_updated_at
                            : (Object.prototype.hasOwnProperty.call(updateData, 'stock_updated_at') ? updateData.stock_updated_at : undefined);

                        // Build clean catalog update fields (strip concurrency & hostel-routing control keys)
                        const hasAssignedHostelsProp = Object.prototype.hasOwnProperty.call(updateData, 'assigned_hostels');
                        const parsedUpdateHostels = hasAssignedHostelsProp
                            ? parseAssignedHostelsInput(updateData.assigned_hostels)
                            : undefined;
                            if (hasAssignedHostelsProp && !isOwner) {
                                // Non-owners cannot clear assigned_hostels (which promotes to campus baseline) or assign to unauthorized hostels
                                if (!parsedUpdateHostels || parsedUpdateHostels.length === 0) {
                                    return res.status(403).json({
                                        success: false,
                                        code: 'FORBIDDEN',
                                        error: 'Forbidden: Only Platform Owner may clear assigned hostels on a product.'
                                    });
                                }
                                const unauthorizedHostel = parsedUpdateHostels.find(h => req.admin?.canAccessHostel && !req.admin.canAccessHostel(h));
                                if (unauthorizedHostel) {
                                    return res.status(403).json({
                                        success: false,
                                        code: 'FORBIDDEN',
                                        error: `Forbidden: You do not have permission to assign this product to ${unauthorizedHostel}.`
                                    });
                                }
                            }

                            const catalogUpdates = { ...updateData };
                            delete catalogUpdates.id;
                            delete catalogUpdates.hostel_id;
                            delete catalogUpdates.hostel;
                            delete catalogUpdates.stock_left;
                            delete catalogUpdates.in_stock;
                            delete catalogUpdates.version;
                            delete catalogUpdates.expected_version;
                            delete catalogUpdates.updated_at;
                            delete catalogUpdates.stock_updated_at;
                            delete catalogUpdates.expected_stock_updated_at;
                            delete catalogUpdates.origin_hostel;
                            delete catalogUpdates.is_campus_baseline;
                            delete catalogUpdates.sync_assigned_hostels;
                            delete catalogUpdates.image_replaced;
                            if (parsedUpdateHostels !== undefined) {
                                catalogUpdates.assigned_hostels = parsedUpdateHostels;
                            }
                            if (updateData.prep_time_minutes !== undefined && updateData.prep_time_minutes !== '') {
                                const parsedPrep = Number(updateData.prep_time_minutes);
                                if (isNaN(parsedPrep) || parsedPrep < 1) {
                                    return res.status(400).json({ success: false, error: 'Preparation time must be at least 1 minute.' });
                                }
                                catalogUpdates.prep_time_minutes = Math.round(parsedPrep);
                            }

                            // Store manager baseline check BEFORE uploading or mutating anything
                            if (!isOwner && !isCustomForThisHostel) {
                                const unauthorizedDiffs = findUnauthorizedCatalogDiffs(existing, catalogUpdates);
                                if (unauthorizedDiffs.length > 0) {
                                    return res.status(403).json({
                                        success: false,
                                        code: 'FORBIDDEN',
                                        error: 'Forbidden: Only the platform owner can edit global campus product catalog details.'
                                    });
                                }
                                if (targetStock === undefined && targetInStock === undefined) {
                                    return res.status(403).json({
                                        success: false,
                                        code: 'FORBIDDEN',
                                        error: 'Forbidden: Only the platform owner can edit global campus product catalog details.'
                                    });
                                }
                            }

                            // Optimistic Locking Pre-Check against fresh DB state (prevents stale overwrites across admins)
                            if (expectedVersion !== undefined && expectedVersion !== null && expectedVersion !== '') {
                                if (Number(existing.version ?? 1) !== Number(expectedVersion)) {
                                    return res.status(409).json({
                                        success: false,
                                        code: 'CONFLICT',
                                        error: `Conflict: "${existing.name}" was updated by another administrator (v${existing.version}). Latest data has been loaded — please review before saving.`,
                                        latestProduct: existing
                                    });
                                }
                            }
                            if (hasExpectedStockToken && targetStock !== undefined && (existing.stock_updated_at || null) !== (expectedStockUpdatedAt || null)) {
                                return res.status(409).json({
                                    success: false,
                                    code: 'CONFLICT',
                                    error: `Conflict: Stock for "${existing.name}" was updated by another admin to ${existing.stock_left}. Latest data has been loaded — please review before saving.`,
                                    latestProduct: existing
                                });
                            }

                            // Handle & validate image URL or base64 upload (only after auth & conflict checks pass!)
                            const imageWasReplacedInput = Boolean(
                                updateData.image_replaced === true ||
                                updateData.image_replaced === 'true' ||
                                (catalogUpdates.image_url !== undefined && String(catalogUpdates.image_url).trim() !== '')
                            );
                            if (catalogUpdates.image_url !== undefined && String(catalogUpdates.image_url).trim() !== '') {
                                const safeImg = sanitizeSafeImageUrl(catalogUpdates.image_url);
                                if (!safeImg) {
                                    return res.status(400).json({
                                        success: false,
                                        code: 'INVALID_IMAGE_URL',
                                        error: 'Invalid image URL or unsupported image format.'
                                    });
                                }
                                catalogUpdates.image_url = safeImg.startsWith('data:image/')
                                    ? await uploadBase64ToSupabaseStorage(safeImg, `prod_${id}`)
                                    : safeImg;
                            }

                            const replacedImageUrl = imageWasReplacedInput
                                ? (catalogUpdates.image_url || existing.image_url || null)
                                : null;

                            const canMutateCatalog = isOwner || isCustomForThisHostel;
                            if (canMutateCatalog && Object.keys(catalogUpdates).length > 0) {
                                await supabaseDb.products.update(id, catalogUpdates, { expectedVersion, hostelId: targetHostel });
                            }
                            if (targetStock !== undefined && supabaseDb.inventory) {
                                const syncTargets = (updateData.sync_assigned_hostels && Array.isArray(parsedUpdateHostels) && parsedUpdateHostels.length > 0)
                                    ? parsedUpdateHostels
                                    : [targetHostel];
                                for (let idx = 0; idx < syncTargets.length; idx++) {
                                    await supabaseDb.inventory.setProductStock(syncTargets[idx], id, {
                                        stock_left: targetStock,
                                        in_stock: targetInStock,
                                        deleted: false,
                                        ...(idx === 0 ? { expected_stock_updated_at: expectedStockUpdatedAt } : {})
                                    });
                                }
                            } else if (Array.isArray(parsedUpdateHostels) && parsedUpdateHostels.length > 0 && supabaseDb.inventory) {
                                const seedStock = existing.stock_left !== undefined ? existing.stock_left : 0;
                                const seedInStock = existing.in_stock !== undefined ? Boolean(existing.in_stock && seedStock > 0) : seedStock > 0;
                                const prevSet = new Set((existing.assigned_hostels || []).map(h => normalizeHostelCode(h)));
                                for (const h of parsedUpdateHostels) {
                                    if (!prevSet.has(h)) {
                                        await supabaseDb.inventory.setProductStock(h, id, {
                                            stock_left: seedStock,
                                            in_stock: seedInStock,
                                            deleted: false
                                        });
                                    }
                                }
                            }

                            if (replacedImageUrl) {
                                await recordMediaUpdateUrl(replacedImageUrl);
                            }
                            invalidateAllProductCaches();
                            const fresh = await supabaseDb.products.getById(id, targetHostel, true);

                            const priceChanged = (
                                (catalogUpdates.price !== undefined && Number(catalogUpdates.price) !== Number(existing.price)) ||
                                (catalogUpdates.mrp !== undefined && Number(catalogUpdates.mrp) !== Number(existing.mrp)) ||
                                (catalogUpdates.cost_price !== undefined && Number(catalogUpdates.cost_price) !== Number(existing.cost_price))
                            );
                            if (priceChanged && supabaseDb.audit && typeof supabaseDb.audit.logAction === 'function') {
                                req._auditLogged = true;
                                supabaseDb.audit.logAction({
                                    adminId: req.admin?.id || 'admin',
                                    targetUserId: id,
                                    action: 'PRODUCT_PRICE_UPDATED',
                                    reason: `Updated pricing for "${fresh?.name || existing.name}" (₹${existing.price} -> ₹${fresh?.price ?? catalogUpdates.price ?? existing.price})`,
                                    metadata: {
                                        product_id: id,
                                        target_hostel: targetHostel,
                                        old_price: Number(existing.price),
                                        new_price: Number(fresh?.price ?? catalogUpdates.price ?? existing.price),
                                        old_mrp: Number(existing.mrp),
                                        new_mrp: Number(fresh?.mrp ?? catalogUpdates.mrp ?? existing.mrp),
                                        admin_email: req.admin?.email || null
                                    }
                                }).catch(() => { });
                            }

                            if (targetStock !== undefined) {
                                const bHostels = (updateData.sync_assigned_hostels && Array.isArray(parsedUpdateHostels) && parsedUpdateHostels.length > 0)
                                    ? parsedUpdateHostels
                                    : [targetHostel];
                                for (const bh of bHostels) {
                                    broadcastSiblingInventory(id, fresh?.stock_left ?? targetStock, fresh?.in_stock ?? targetInStock, bh);
                                }
                            }
                            if (typeof broadcastCatalogUpdate === 'function') {
                                const broadcastProductPayload = {
                                    ...(fresh || {}),
                                    image_replaced: Boolean(replacedImageUrl),
                                    replaced_image_url: replacedImageUrl || null
                                };
                                broadcastCatalogUpdate(id, isOwner && existing.is_campus_baseline ? 'ALL' : targetHostel, 'update', broadcastProductPayload);
                            }
                            if (typeof flushRealtimeBroadcasts === 'function') {
                                await flushRealtimeBroadcasts(800);
                            }

                            return res.json({
                                success: true,
                                message: `Product updated successfully for ${targetHostel}`,
                                product: fresh || {
                                    ...existing,
                                    ...catalogUpdates,
                                    ...(targetStock !== undefined ? { stock_left: targetStock, in_stock: targetInStock } : {}),
                                    hostel_id: targetHostel
                                }
                            });
                        } catch (err) {
                            if (err.status === 409 || err.code === 'CONFLICT') {
                                return res.status(409).json({
                                    success: false,
                                    code: 'CONFLICT',
                                    error: err.message,
                                    latestProduct: err.latestProduct || null
                                });
                            }
                            if (err.status === 404 || err.code === 'NOT_FOUND') {
                                return res.status(404).json({ success: false, code: 'NOT_FOUND', error: err.message });
                            }
                            if (err.status === 400) {
                                return res.status(400).json({ success: false, error: err.message });
                            }
                            console.error('[Update Product Error]:', err.message);
                            res.status(500).json({ success: false, error: err.message || 'Failed to update product.' });
                        }
                    });

                // DELETE /api/products/admin/deactivate/:id (Deactivate product in Supabase)
                    router.delete('/admin/deactivate/:id', requireAdmin, requireAdmin.requireRole('owner', 'store_manager', 'inventory_manager'), async (req, res) => {
                        const { id } = req.params;
                        try {
                            const reqHostel = req.query.hostel_id || req.body?.hostel_id || null;
                            const hostelScope = resolveTargetHostelForMutation(req, reqHostel);
                            if (!hostelScope.allowed) {
                                return res.status(hostelScope.status).json({ success: false, code: hostelScope.code, error: hostelScope.error });
                            }
                            const { isOwner, targetHostel: storeToDeactivate } = hostelScope;

                            const existing = await supabaseDb.products.getById(id, storeToDeactivate, true);
                            if (!existing) {
                                return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Product not found.' });
                            }
                            const { belongsToOtherHostel } = analyzeProductOwnership(existing, storeToDeactivate);
                            if (!isOwner && belongsToOtherHostel) {
                                return res.status(403).json({
                                    success: false,
                                    code: 'FORBIDDEN',
                                    error: `Forbidden: This custom product belongs to ${existing.origin_hostel} and cannot be deactivated from ${storeToDeactivate}.`
                                });
                            }

                            const updatedStock = await supabaseDb.inventory.setProductStock(storeToDeactivate, id, {
                                in_stock: false,
                                stock_left: 0
                            });
                            invalidateAllProductCaches();
                            const fresh = await supabaseDb.products.getById(id, storeToDeactivate, true);

                            broadcastSiblingInventory(id, 0, false, storeToDeactivate);
                            if (typeof broadcastCatalogUpdate === 'function') {
                                broadcastCatalogUpdate(id, storeToDeactivate, 'deactivate', fresh);
                            }
                            if (typeof flushRealtimeBroadcasts === 'function') {
                                await flushRealtimeBroadcasts(800);
                            }
                            return res.json({ success: true, message: `Product marked out of stock in ${storeToDeactivate}`, product: fresh || updatedStock });
                        } catch (err) {
                            console.error('[Deactivate Product Error]:', err.message);
                            res.status(err.status || 500).json({ success: false, error: err.message || 'Failed to deactivate product.' });
                        }
                    });

                    // DELETE /api/products/admin/delete/:id (Delete product permanently - Main Admin / Owner ONLY)
                        router.delete('/admin/delete/:id', requireAdmin, requireAdmin.requireRole('owner'), async (req, res) => {
                            const { id } = req.params;
                            try {
                                const isOwner = isOwnerAdminUser(req.admin);

                                // STRICT SECURITY ENFORCEMENT: ONLY Main Admin (Owner) can delete products
                                if (!isOwner) {
                                    return res.status(403).json({
                                        success: false,
                                        code: 'FORBIDDEN',
                                        error: 'Forbidden: Only the Main Admin (Owner) can delete products.'
                                    });
                                }

                                // Verify product exists prior to deletion
                                const existing = await supabaseDb.products.getById(id, null, true);
                                if (!existing) {
                                    return res.status(404).json({ success: false, error: 'Product not found.' });
                                }

                                // Perform genuine, permanent database deletion
                                await supabaseDb.products.delete(id);

                                invalidateAllProductCaches();

                                if (typeof broadcastCatalogUpdate === 'function') {
                                    broadcastCatalogUpdate(id, 'ALL', 'delete');
                                }
                                if (typeof flushRealtimeBroadcasts === 'function') {
                                    await flushRealtimeBroadcasts(800);
                                }

                                return res.json({
                                    success: true,
                                    message: 'Product permanently deleted from database successfully',
                                    productId: id
                                });
                            } catch (err) {
                                console.error('[Delete Product Error]:', err.message);
                                return res.status(500).json({ success: false, error: 'Failed to delete product: ' + err.message });
                            }
                        });

                        // POST /api/products/admin/toggle-stock (Toggle stock in Supabase)
                            router.post('/admin/toggle-stock', requireAdmin, requireAdmin.requireRole('owner', 'store_manager', 'inventory_manager'), async (req, res) => {
                                const { productId, inStock } = req.body;
                                if (!productId || inStock === undefined) {
                                    return res.status(400).json({ success: false, error: 'productId and inStock are required' });
                                }

                                try {
                                    const reqHostel = req.body.hostel_id || req.body.hostel || null;
                                    const hostelScope = resolveTargetHostelForMutation(req, reqHostel);
                                    if (!hostelScope.allowed) {
                                        return res.status(hostelScope.status).json({ success: false, code: hostelScope.code, error: hostelScope.error });
                                    }
                                    const { isOwner, targetHostel } = hostelScope;

                                    const existing = await supabaseDb.products.getById(productId, targetHostel, true);
                                    if (!existing) return res.status(404).json({ success: false, error: 'Product not found' });

                                    const { belongsToOtherHostel } = analyzeProductOwnership(existing, targetHostel);
                                    if (!isOwner && belongsToOtherHostel) {
                                        return res.status(403).json({
                                            success: false,
                                            code: 'FORBIDDEN',
                                            error: `Forbidden: This product belongs to ${existing.origin_hostel} and cannot be modified from ${targetHostel}.`
                                        });
                                    }

                                    const targetInStock = Boolean(inStock);
                                    if (targetInStock && req.body.stock !== undefined && (isNaN(Number(req.body.stock)) || Number(req.body.stock) < 0)) {
                                        return res.status(400).json({ success: false, error: 'Stock quantity must be a valid non-negative number.' });
                                    }
                                    const newStock = targetInStock
                                        ? (req.body.stock !== undefined ? Math.max(0, Math.floor(Number(req.body.stock))) : (existing.stock_left > 0 ? existing.stock_left : 0))
                                        : 0;

                                    if (targetInStock && newStock <= 0) {
                                        return res.status(400).json({
                                            success: false,
                                            code: 'STOCK_REQUIRED',
                                            error: 'Cannot mark product In Stock while stock quantity is 0. Provide a positive stock amount.'
                                        });
                                    }

                                    const expectedStockUpdatedAt = Object.prototype.hasOwnProperty.call(req.body, 'expected_stock_updated_at')
                                        ? req.body.expected_stock_updated_at
                                        : undefined;
                                    const updated = await supabaseDb.inventory.setProductStock(targetHostel, productId, {
                                        stock_left: newStock,
                                        in_stock: targetInStock && newStock > 0,
                                        deleted: false,
                                        expected_stock_updated_at: expectedStockUpdatedAt
                                    });

                                    invalidateAllProductCaches();
                                    broadcastSiblingInventory(productId, updated.stock_left, updated.in_stock, targetHostel);
                                    if (typeof flushRealtimeBroadcasts === 'function') {
                                        await flushRealtimeBroadcasts(800);
                                    }
                                    res.json({
                                        success: true,
                                        message: `Stock updated for ${targetHostel}`,
                                        in_stock: updated.in_stock,
                                        stock_left: updated.stock_left,
                                        stock_updated_at: updated.stock_updated_at || null,
                                        hostel_id: targetHostel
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
                                    console.error('[Toggle Stock Error]:', err.message);
                                    res.status(500).json({ success: false, error: err.message || 'Failed to update stock.' });
                                }
                            });

                            // POST /api/products/admin/adjust-stock (Adjust exact stock quantity in Supabase)
                                router.post('/admin/adjust-stock', requireAdmin, requireAdmin.requireRole('owner', 'store_manager', 'inventory_manager'), async (req, res) => {
                                    const { productId, delta, stock } = req.body;
                                    if (!productId) {
                                        return res.status(400).json({ success: false, error: 'productId is required' });
                                    }
                                    if (stock === undefined && delta === undefined) {
                                        return res.status(400).json({ success: false, error: 'Either stock or delta is required' });
                                    }
                                    if (stock !== undefined && (isNaN(Number(stock)) || Number(stock) < 0)) {
                                        return res.status(400).json({ success: false, error: 'Stock quantity must be a valid non-negative integer.' });
                                    }
                                    if (delta !== undefined && isNaN(Number(delta))) {
                                        return res.status(400).json({ success: false, error: 'Stock delta must be a valid number.' });
                                    }

                                    try {
                                        const reqHostel = req.body.hostel_id || req.body.hostel || null;
                                        const hostelScope = resolveTargetHostelForMutation(req, reqHostel);
                                        if (!hostelScope.allowed) {
                                            return res.status(hostelScope.status).json({ success: false, code: hostelScope.code, error: hostelScope.error });
                                        }
                                        const { isOwner, targetHostel } = hostelScope;

                                        const product = await supabaseDb.products.getById(productId, targetHostel, true);
                                        if (!product) return res.status(404).json({ success: false, error: 'Product not found' });

                                        const { belongsToOtherHostel } = analyzeProductOwnership(product, targetHostel);
                                        if (!isOwner && belongsToOtherHostel) {
                                            return res.status(403).json({
                                                success: false,
                                                code: 'FORBIDDEN',
                                                error: `Forbidden: This product belongs to ${product.origin_hostel} and cannot be modified from ${targetHostel}.`
                                            });
                                        }

                                        const expectedStockUpdatedAt = Object.prototype.hasOwnProperty.call(req.body, 'expected_stock_updated_at')
                                            ? req.body.expected_stock_updated_at
                                            : undefined;
                                        let updated;
                                        if (stock !== undefined) {
                                            const newStock = Math.max(0, Math.floor(Number(stock)));
                                            updated = await supabaseDb.inventory.setProductStock(targetHostel, productId, {
                                                stock_left: newStock,
                                                in_stock: newStock > 0,
                                                deleted: false,
                                                expected_stock_updated_at: expectedStockUpdatedAt
                                            });
                                        } else {
                                            updated = typeof supabaseDb.inventory.adjustProductStock === 'function'
                                                ? await supabaseDb.inventory.adjustProductStock(targetHostel, productId, Number(delta), { expected_stock_updated_at: expectedStockUpdatedAt })
                                                : await supabaseDb.inventory.setProductStock(targetHostel, productId, {
                                                    stock_left: Math.max(0, (product.stock_left || 0) + Number(delta)),
                                                    in_stock: Math.max(0, (product.stock_left || 0) + Number(delta)) > 0,
                                                    deleted: false
                                                });
                                        }

                                        invalidateAllProductCaches();
                                        broadcastSiblingInventory(productId, updated.stock_left, updated.in_stock, targetHostel);
                                        if (typeof flushRealtimeBroadcasts === 'function') {
                                            await flushRealtimeBroadcasts(800);
                                        }

                                        res.json({
                                            success: true,
                                            productId,
                                            stock_left: updated.stock_left,
                                            in_stock: updated.in_stock,
                                            stock_updated_at: updated.stock_updated_at || null,
                                            hostel_id: targetHostel,
                                            status: updated.in_stock ? 'In Stock' : 'Out of Stock'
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
                                        console.error('[Adjust Stock Error]:', err.message);
                                        res.status(500).json({ success: false, error: err.message || 'Failed to adjust stock.' });
                                    }
                                });

                                router.isPlatformOwnerToken = isPlatformOwnerToken;
                                module.exports = router;
