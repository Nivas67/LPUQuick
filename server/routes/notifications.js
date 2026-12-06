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
router.post('/subscribe', requireAdmin, (req, res) => {
        const { subscription } = req.body || {};
        if (!subscription || !pushService.isValidEndpoint(subscription.endpoint)) {
            return res.status(400).json({ success: false, error: 'Valid HTTPS push subscription endpoint required' });
        }

        try {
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
        if (!subscription || !pushService.isValidEndpoint(subscription.endpoint)) {
            return res.status(400).json({ success: false, error: 'Valid HTTPS push subscription endpoint required' });
        }

        try {
            const actor = await resolveRequestActor(req);
            let verifiedUserId = null;
            if (userId && !String(userId).startsWith('guest_')) {
                if (!actor || (!actor.isCustomer && !actor.isAdmin)) {
                    return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Sign in required to bind customer alerts to an account.' });
                }
                if (!isOwnerMatch(actor, userId)) {
                    return res.status(403).json({ success: false, code: 'FORBIDDEN_USER_SCOPE', error: 'Access denied.' });
                }
                verifiedUserId = actor.userId;
            } else if (actor && actor.guestId) {
                if (userId && String(userId) !== 'guest_student' && String(userId) !== actor.guestId) {
                    return res.status(403).json({ success: false, code: 'FORBIDDEN_GUEST_SCOPE', error: 'Access denied.' });
                }
                verifiedUserId = actor.guestId;
            } else if (userId === 'guest_student') {
                verifiedUserId = 'guest_student';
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

// POST /api/notifications/track-click
router.post('/track-click', (req, res) => {
    const { campaignId } = req.body;
    if (!campaignId) return res.json({ success: false });

    try {
        const broadcastService = require('../services/broadcastNotificationService');
        const ok = broadcastService.trackClick(campaignId);
        res.json({ success: ok });
    } catch (err) {
        res.json({ success: false });
    }
});

// GET /api/notifications/customer-feed
router.get('/customer-feed', (req, res) => {
    const { hostelId } = req.query;
    try {
        const broadcastService = require('../services/broadcastNotificationService');
        const feed = broadcastService.getCustomerFeed(hostelId);
        res.json({ success: true, announcements: feed });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Failed to fetch customer feed.' });
    }
});

// POST /api/notifications/unsubscribe
router.post('/unsubscribe', requireAdmin, (req, res) => {
    const { endpoint } = req.body || {};
    if (!endpoint) {
        return res.status(400).json({ success: false, error: 'Endpoint is required' });
    }

    try {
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
