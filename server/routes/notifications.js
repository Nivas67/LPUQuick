const express = require('express');
const router = express.Router();
const pushService = require('../notifications/pushService');
const { requireAdmin } = require('../middleware/adminAuth');
const { resolveRequestActor, isOwnerMatch } = require('../services/customerAuth');

// GET /api/notifications/vapid-public-key
router.get('/vapid-public-key', (req, res) => {
    try {
        const publicKey = pushService.getPublicKey();
        if (!publicKey) {
            return res.status(503).json({ success: false, configured: false, error: 'Push notifications are not configured.' });
        }
        res.json({ success: true, publicKey });
    } catch (err) {
        console.error('[VAPID Key Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to retrieve notification key.' });
    }
});

// POST /api/notifications/subscribe
router.post('/subscribe', requireAdmin, async (req, res) => {
    const { subscription } = req.body || {};
    if (!subscription || !pushService.isValidEndpoint(subscription.endpoint)) {
        return res.status(400).json({ success: false, error: 'Valid HTTPS push subscription endpoint required' });
    }

    try {
        if (typeof pushService.ensureReady === 'function') {
            await pushService.ensureReady();
        }
        const assignedHostels = Array.isArray(req.admin?.assigned_hostels) && req.admin.assigned_hostels.length > 0
            ? req.admin.assigned_hostels
            : (req.admin?.assigned_hostel_id ? [req.admin.assigned_hostel_id] : []);
        const ok = pushService.saveSubscription(subscription, {
            adminId: req.admin.id,
            adminName: req.admin.name || 'Admin',
            roles: Array.isArray(req.admin.roles) && req.admin.roles.length > 0 ? req.admin.roles : [req.admin.role || 'admin'],
            assigned_hostels: assignedHostels,
            hostelId: req.admin.assigned_hostel_id || assignedHostels[0] || null,
            is_owner: Boolean(req.admin.is_owner)
        });
        res.json({ success: ok, message: 'Push subscription registered successfully' });
    } catch (err) {
        console.error('[Subscribe Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to register push subscription.' });
    }
});

// POST /api/notifications/customer-subscribe
router.post('/customer-subscribe', async (req, res) => {
    const { subscription, userId, userName, hostelId } = req.body || {};
    if (!subscription || !pushService.isValidEndpoint(subscription.endpoint) ||
        !subscription.keys || typeof subscription.keys.p256dh !== 'string' || !subscription.keys.p256dh.trim() ||
        typeof subscription.keys.auth !== 'string' || !subscription.keys.auth.trim()) {
        return res.status(400).json({ success: false, error: 'Valid HTTPS push subscription with cryptographic keys is required' });
    }

    try {
        const actor = await resolveRequestActor(req);
        if (!actor || (!actor.isCustomer && !actor.isAdmin && !actor.guestId)) {
            return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Verified customer or guest session required to register push notifications.' });
        }
        let verifiedUserId = null;
        if (userId && !String(userId).startsWith('guest_')) {
            if (!actor.isCustomer && !actor.isAdmin) {
                return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Sign in required to bind customer alerts to an account.' });
            }
            if (!isOwnerMatch(actor, userId)) {
                return res.status(403).json({ success: false, code: 'FORBIDDEN_USER_SCOPE', error: 'Access denied.' });
            }
            verifiedUserId = actor.userId;
        } else if (actor.guestId) {
            if (userId && String(userId) !== actor.guestId) {
                return res.status(403).json({ success: false, code: 'FORBIDDEN_GUEST_SCOPE', error: 'Access denied.' });
            }
            verifiedUserId = actor.guestId;
        } else {
            verifiedUserId = actor.userId;
        }

        if (typeof pushService.ensureReady === 'function') {
            await pushService.ensureReady();
        }
        const ok = pushService.saveCustomerSubscription(subscription, {
            userId: verifiedUserId,
            userName: actor?.name || userName,
            hostelId
        });
        if (!ok) {
            return res.status(403).json({ success: false, error: 'Cannot register push subscription for this endpoint.' });
        }
        res.json({ success: true, message: 'Customer device registered for live alerts' });
    } catch (err) {
        console.error('[Customer Subscribe Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to register customer device.' });
    }
});

const _clickTrackCooldown = new Map();
// POST /api/notifications/track-click
router.post('/track-click', async (req, res) => {
    const campaignId = req.body?.campaignId;
    if (!campaignId || typeof campaignId !== 'string' || !/^[a-zA-Z0-9_-]{4,80}$/.test(campaignId)) {
        return res.json({ success: false });
    }
    const clientIp = req.ip || 'unknown';
    const rlKey = `${clientIp}:${campaignId}`;
    const now = Date.now();
    const lastHit = _clickTrackCooldown.get(rlKey);
    if (lastHit && now - lastHit < 10000) {
        return res.status(429).json({ success: false, error: 'Too many requests' });
    }
    if (_clickTrackCooldown.size > 5000) _clickTrackCooldown.clear();
    _clickTrackCooldown.set(rlKey, now);

    try {
        const broadcastService = require('../services/broadcastNotificationService');
        if (typeof broadcastService.ensureReady === 'function') await broadcastService.ensureReady();
        const ok = broadcastService.trackClick(campaignId);
        res.json({ success: ok });
    } catch (err) {
        res.json({ success: false });
    }
});

// GET /api/notifications/customer-feed
router.get('/customer-feed', async (req, res) => {
    const { hostelId } = req.query;
    try {
        const broadcastService = require('../services/broadcastNotificationService');
        if (typeof broadcastService.ensureReady === 'function') await broadcastService.ensureReady();
        const feed = broadcastService.getCustomerFeed(hostelId);
        res.json({ success: true, announcements: feed });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Failed to fetch customer feed.' });
    }
});

// POST /api/notifications/unsubscribe
router.post('/unsubscribe', requireAdmin, async (req, res) => {
    const { endpoint } = req.body || {};
    if (!endpoint) {
        return res.status(400).json({ success: false, error: 'Endpoint is required' });
    }

    try {
        if (typeof pushService.ensureReady === 'function') {
            await pushService.ensureReady();
        }
        const existingSub = pushService.getSubscriptionByEndpoint(endpoint);
        if (existingSub && !req.admin.is_owner && existingSub.adminId && existingSub.adminId !== req.admin.id) {
            return res.status(403).json({ success: false, error: 'Access denied: Cannot remove another administrator subscription.' });
        }
        pushService.removeSubscription(endpoint);
        res.json({ success: true, message: 'Unsubscribed from push notifications' });
    } catch (err) {
        console.error('[Unsubscribe Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to remove push subscription.' });
    }
});

// POST /api/notifications/test
router.post('/test', requireAdmin, async (req, res) => {
    const requestedAdminId = req.body?.adminId;
    try {
        const isOwner = Boolean(req.admin && req.admin.is_owner);
        if (!isOwner && (!requestedAdminId || requestedAdminId !== req.admin.id)) {
            return res.status(403).json({ success: false, error: 'Access denied: You can only send a test push to your own devices.' });
        }

        const payload = {
            title: '🔔 LPUQuick Alerts Active!',
            body: `Hello ${req.admin?.name || 'Admin'}! You will now receive background delivery alerts even when your browser is closed.`,
            icon: '/icon-192.png',
            badge: '/favicon.png',
            data: { url: '/admin#orders' },
            actions: [
                { action: 'open', title: 'Open Hub' }
            ]
        };

        const targetAdminId = isOwner ? requestedAdminId : req.admin.id;
        const result = targetAdminId
            ? await pushService.sendToAdmin(targetAdminId, payload)
            : await pushService.broadcastAll(payload);

        res.json({
            success: true,
            message: `Test push sent to ${result.delivered} device(s)`,
            result
        });
    } catch (err) {
        console.error('[Test Push Error]:', err.message);
        res.status(500).json({ success: false, error: 'Failed to dispatch test notification.' });
    }
});

module.exports = router;
