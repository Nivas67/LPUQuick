const express = require('express');
const router = express.Router();
const supabaseDb = require('../db/supabaseDb');

// GET /api/client/status (Public Store Availability & Reopening Info)
router.get('/', async (req, res) => {
    try {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        const rawTarget = req.query.hostel_id ? String(req.query.hostel_id).trim() : 'BH-13';
        const targetHostel = supabaseDb.availability._normalizeHostelId(rawTarget);
        const status = await supabaseDb.availability.getStatus(targetHostel, { fresh: true });
        
        // Return strictly safe client-facing availability information
        res.json({
            success: true,
            hostel_id: status.hostel_id || targetHostel,
            is_locked: Boolean(status.is_locked),
            lock_status: status.lock_status || (status.is_locked ? 'LOCKED' : 'AVAILABLE'),
            lock_type: status.lock_type,
            message: status.message,
            start_at: status.start_at || null,
            end_at: status.end_at || null,
            reopen_at: status.reopen_at || status.end_at || null,
            remaining_seconds: typeof status.remaining_seconds === 'number' ? status.remaining_seconds : (
                status.end_at ? Math.max(0, Math.floor((new Date(status.end_at).getTime() - Date.now()) / 1000)) : null
            ),
            display_reopen: status.display_reopen,
            server_time: status.server_time || new Date().toISOString()
        });
    } catch (err) {
        console.error('[Client Status Error]:', err.message);
        res.status(500).json({
            success: false,
            is_locked: true,
            lock_status: 'UNAVAILABLE',
            error: 'Failed to retrieve availability status'
        });
    }
});

module.exports = router;
