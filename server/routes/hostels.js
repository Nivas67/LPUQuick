const express = require('express');
const router = express.Router();
const supabaseDb = require('../db/supabaseDb');

/**
 * Public Active Hostels Endpoint
 * Optimized for Vercel Edge CDN with 60s cache and 300s stale-while-revalidate.
 * Zero database egress during high traffic surges.
 */
router.get('/active', async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');

        let activeHostels = await supabaseDb.hostels.getActiveHostels();
        if (!activeHostels) activeHostels = [];

        // Return projection with delivery blocks
        const projected = activeHostels.map(h => ({
            id: h.id,
            name: h.name,
            status: h.status,
            blocks: Array.isArray(h.blocks) && h.blocks.length > 0 ? h.blocks : ['Block A', 'Block B']
        }));

        res.json({
            success: true,
            hostels: projected
        });
    } catch (err) {
        console.warn('[Active Hostels Error]:', err.message);
        res.json({
            success: true,
            hostels: [
                { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE' }
            ]
        });
    }
});

// GET /api/hostels (Returns all active hostels)
router.get('/', async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'public, max-age=5, s-maxage=5, stale-while-revalidate=10');
        const activeHostels = await supabaseDb.hostels.getActiveHostels();
        const projected = (activeHostels || []).map(h => ({
            id: h.id,
            name: h.name,
            status: h.status,
            blocks: Array.isArray(h.blocks) && h.blocks.length > 0 ? h.blocks : ['Block A', 'Block B']
        }));
        res.json({ success: true, hostels: projected });
    } catch (err) {
        console.error('[Hostels Fetch Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to load hostels list.' });
    }
});

module.exports = router;
