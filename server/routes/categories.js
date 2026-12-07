const express = require('express');
const router = express.Router();
const supabaseDb = require('../db/supabaseDb');
const cache = require('../cache');

const { verifyAdminToken } = require('../middleware/adminAuth');

// GET /api/categories
router.get('/', async (req, res) => {
    try {
        const rawHostel = req.query.hostel_id || req.query.hostel || '';
        const hostelId = (rawHostel && rawHostel !== 'all' && rawHostel !== 'ALL')
            ? (supabaseDb.products?._normalizeHostelCode?.(rawHostel) || rawHostel)
            : null;
        const rawTok = req.cookies?.lpuquick_admin_token || req.headers['authorization'] || req.headers['x-admin-token'] || '';
        const isAdminCaller = Boolean(rawTok && verifyAdminToken(rawTok)?.sub);
        const wantsFresh = req.query.force === 'true' || Boolean(req.query._t);
        const forceFresh = isAdminCaller && wantsFresh;
        const cacheTtlMs = forceFresh ? 0 : (wantsFresh ? 3000 : 15000);

        if (supabaseDb.products && typeof supabaseDb.products.ensureFreshCache === 'function') {
            await supabaseDb.products.ensureFreshCache(forceFresh);
        }

        const listCacheKey = `categories:list:${hostelId || 'all'}`;
        if (forceFresh) cache.delete(listCacheKey);

        const payload = await cache.wrap(listCacheKey, async () => {
            const allProducts = await supabaseDb.products.getAll({
                includeInactive: false,
                hostel_id: hostelId || undefined,
                force: forceFresh
            });

            const categoryStats = new Map();
            (allProducts || []).filter(p => !p.deleted).forEach(p => {
                if (!p.category) return;
                if (!categoryStats.has(p.category)) {
                    categoryStats.set(p.category, { name: p.category, product_count: 0, in_stock_count: 0 });
                }
                const entry = categoryStats.get(p.category);
                entry.product_count++;
                if (p.in_stock && Number(p.stock_left) > 0) entry.in_stock_count++;
            });
            const categories = Array.from(categoryStats.values());

            const categoryMeta = {
                "Quick's Instant Food": { icon: 'ramen_dining', color: 'secondary-container', description: 'magiee, Cup Noodles, Pasta & Kitchen Specials' },
                'Instant Food': { icon: 'ramen_dining', color: 'secondary-container', description: 'magiee, Cup Noodles, Pasta & Kitchen Specials' },
                'Bakery & Biscuits': { icon: 'cookie', color: 'primary-container', description: 'Cookies, Rusks, Cakes & Bread' },
                'Snacks & Beverages': { icon: 'fastfood', color: 'secondary-container', description: 'Chips, Drinks, Noodles & Instant' },
                'Grocery': { icon: 'shopping_cart', color: 'primary-container', description: 'Fresh Dairy, Fruits & Staples' },
                'Personal Care': { icon: 'clean_hands', color: 'tertiary-container', description: 'Skincare, Oral Care & Hygiene' },
                'Pharmacy': { icon: 'medication', color: 'error-container', description: 'Medicines & First Aid' },
                'Stationery': { icon: 'edit_document', color: 'surface-variant', description: 'Pens, Notebooks & Supplies' },
                'Electronics': { icon: 'devices', color: 'surface-container-high', description: 'Chargers, Cables & Earphones' }
            };

            const result = categories.map(c => ({
                name: c.name,
                product_count: c.product_count,
                in_stock_count: c.in_stock_count,
                ...(categoryMeta[c.name] || { icon: 'category', color: 'surface', description: '' })
            }));

            return { categories: result };
    }, cacheTtlMs);

res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
res.json(payload);
    } catch (err) {
    console.error('[Categories Fetch Error]:', err.message);
    res.status(500).json({ error: 'Failed to load categories. Please try again.' });
}
});

// GET /api/categories/:name
router.get('/:name', async (req, res) => {
    const { name } = req.params;
    const { subcategory, sort } = req.query;
    const rawHostel = req.query.hostel_id || req.query.hostel || '';
    const hostelId = (rawHostel && rawHostel !== 'all' && rawHostel !== 'ALL')
        ? (supabaseDb.products?._normalizeHostelCode?.(rawHostel) || rawHostel)
        : null;
    const rawTok = req.cookies?.lpuquick_admin_token || req.headers['authorization'] || req.headers['x-admin-token'] || '';
    const isAdminCaller = Boolean(rawTok && verifyAdminToken(rawTok)?.sub);
    const wantsFresh = req.query.force === 'true' || Boolean(req.query._t);
    const forceFresh = isAdminCaller && wantsFresh;
    const cacheTtlMs = forceFresh ? 0 : (wantsFresh ? 3000 : 15000);
    const cacheKey = `categories:${hostelId || 'all'}:${name}:${subcategory || 'all'}:${sort || 'default'}`;

    try {
        if (supabaseDb.products && typeof supabaseDb.products.ensureFreshCache === 'function') {
            await supabaseDb.products.ensureFreshCache(forceFresh);
        }
        if (forceFresh) cache.delete(cacheKey);

        const payload = await cache.wrap(cacheKey, async () => {
            const rawProducts = await supabaseDb.products.getAll({
                includeInactive: true,
                category: name,
                subcategory,
                sort,
                hostel_id: hostelId || undefined,
                force: forceFresh
            });
            const products = (rawProducts || []).filter(p => !p.deleted).map(p => {
                const copy = { ...p };
                delete copy.cost_price;
                delete copy.cost;
                return copy;
            });

            // Extract subcategories
            const subcategoryMap = {};
            products.forEach(p => {
                if (p.subcategory) {
                    if (!subcategoryMap[p.subcategory]) {
                        subcategoryMap[p.subcategory] = { subcategory: p.subcategory, count: 0, sample_image: p.image_url };
                    }
                    subcategoryMap[p.subcategory].count++;
                }
            });

            return {
                category: name,
                subcategories: Object.values(subcategoryMap),
                products
            };
    }, cacheTtlMs);

res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
res.json(payload);
    } catch (err) {
    console.error('[Category Details Error]:', err.message);
    res.status(500).json({ error: 'Failed to load category products. Please try again.' });
}
});

module.exports = router;
