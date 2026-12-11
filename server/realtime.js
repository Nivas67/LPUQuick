const WebSocket = require('ws');
const crypto = require('crypto');
const supabaseDb = require('./db/supabaseDb');
const { getSupabaseClient } = require('./supabase');
const { resolveRequestActor, isOwnerMatch } = require('./services/customerAuth');

function hashUserId(uid) {
    if (!uid) return null;
    return crypto.createHash('sha256').update(String(uid).trim()).digest('hex');
}

    const PII_STRIP_KEYS = new Set([
        'customer_name', 'customer_phone', 'customer_email', 'phone', 'email',
        'delivery_address', 'address', 'items', 'food_items', 'total', 'subtotal',
        'total_order_amount', 'payment_method', 'payment_status', 'refund_amount',
        'riderPhone', 'adminPhone', 'adminId', 'fromId', 'toId', 'fromName', 'toName',
        'reason', 'notes', 'special_instructions', 'recommendations', 'instructions',
        'user_id', 'userId', 'cook_id', 'cook_name', 'rejected_by', 'rejected_by_id',
        'rider_name', 'riderName', 'transaction_ref', 'tx_ref', 'amount',
        'partner', 'investment', 'payment', 'expense', 'order'
    ]);

    function stripPublicOrderPii(obj, depth = 0) {
        if (!obj || typeof obj !== 'object' || depth > 4) return {};
        if (Array.isArray(obj)) return [];
        const safe = {};
        for (const [k, v] of Object.entries(obj)) {
            if (PII_STRIP_KEYS.has(k)) continue;
            if (v && typeof v === 'object' && !Array.isArray(v)) {
                safe[k] = stripPublicOrderPii(v, depth + 1);
            } else {
                safe[k] = v;
            }
        }
        return safe;
    }

    function parseWsCookies(cookieHeader) {
        const cookies = {};
        const header = String(cookieHeader || '');
        for (const part of header.split(';')) {
            const idx = part.indexOf('=');
            if (idx === -1) continue;
            const k = part.slice(0, idx).trim();
            if (!k) continue;
            try {
                cookies[k] = decodeURIComponent(part.slice(idx + 1).trim());
            } catch (e) {
                cookies[k] = part.slice(idx + 1).trim();
            }
        }
        return cookies;
    }

    function canWsAdminAccessHostel(admin, hostelId) {
        if (!admin) return false;
        if (admin.is_owner || admin.role === 'owner') return true;
        let roles = Array.isArray(admin.roles) ? admin.roles : [];
        let assigned = Array.isArray(admin.assigned_hostels) ? [...admin.assigned_hostels] : [];
        if (admin.assigned_hostel_id) assigned.push(admin.assigned_hostel_id);
        if (admin.dob && typeof admin.dob === 'string' && admin.dob.startsWith('{')) {
            try {
                const meta = JSON.parse(admin.dob);
                if (Array.isArray(meta.roles)) roles = [...roles, ...meta.roles];
                if (meta.assigned_hostel_id) assigned.push(meta.assigned_hostel_id);
                if (Array.isArray(meta.assigned_hostels)) assigned.push(...meta.assigned_hostels);
            } catch (e) { }
        }
        if (roles.includes('owner')) return true;
        if (typeof admin.canAccessHostel === 'function') {
            return admin.canAccessHostel(hostelId);
        }
        if (!hostelId) return false;
        const normTarget = String(hostelId).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        return assigned.some(h => String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === normTarget);
    }

    function isWsCookOnlyAdmin(admin) {
        if (!admin) return false;
        if (admin.is_owner || admin.role === 'owner') return false;
        let roles = Array.isArray(admin.roles) ? [...admin.roles] : [];
        if (admin.dob && typeof admin.dob === 'string' && admin.dob.startsWith('{')) {
            try {
                const meta = JSON.parse(admin.dob);
                if (Array.isArray(meta.roles)) roles = [...roles, ...meta.roles];
            } catch (e) { }
        }
        if (roles.includes('owner') || roles.includes('store_manager') || roles.includes('delivery_person') || roles.includes('inventory_manager')) {
            return false;
        }
        return roles.includes('cook') || roles.includes('food_department') || roles.includes('food');
    }

    function broadcastAdminScoped(hostelId, payloadStr, options = {}) {
        for (const client of adminSockets) {
            if (client.readyState !== WebSocket.OPEN) continue;
            const adm = client.admin;
            const isOwner = Boolean(adm && (adm.is_owner || adm.role === 'owner' || (Array.isArray(adm.roles) && adm.roles.includes('owner'))));
            if (options.ownerOnly && !isOwner) continue;
            // If hostelId is missing/null, send ONLY to Owner sockets (never leak unscoped data across all hostels)
            if (!hostelId && !isOwner) continue;
            if (hostelId && !canWsAdminAccessHostel(adm, hostelId)) continue;
            // Isolate cook-only sockets from non-food grocery orders and other cooks' orders
            if (!isOwner && isWsCookOnlyAdmin(adm)) {
                if (options.isFood === false) continue;
                if (options.assignedCookId && adm.id !== options.assignedCookId) continue;
            }
            client.send(payloadStr);
        }
    }

            function broadcastClientUserScoped(userId, payloadStr) {
                if (!userId) return;
                for (const client of clientSockets) {
                    if (client.readyState === WebSocket.OPEN && client.userId === userId) {
                        client.send(payloadStr);
                    }
                }
            }

            // Central Realtime Coordination Hub for LPUQuick (Powered by Supabase Cloud)
            const adminSockets = new Set();
            const clientSockets = new Set();
            const orderTrackingSockets = new Map(); // orderId -> Set of ws

            let globalSupabaseChannel = null;
            let statelessSupabaseChannel = null;
            let supabaseChannelConsecutiveFailures = 0;
            let lastSupabaseFailureAt = 0;
            let supabaseRecoveryTimer = null;
            const SUPABASE_RT_RETRY_COOLDOWN_MS = 60000;

            function isStatelessServerless() {
                return Boolean(process.env.VERCEL);
            }

            function getSupabaseRealtimeChannel() {
                if (isStatelessServerless()) return null; // Serverless: avoid persistent WS connections at global/request scope
                if (supabaseChannelConsecutiveFailures >= 2) {
                    if (Date.now() - lastSupabaseFailureAt < SUPABASE_RT_RETRY_COOLDOWN_MS) {
                        return null; // Stop retry loops during cooldown
                    }
                    // Cooldown elapsed — allow a clean recovery reconnect attempt
                    supabaseChannelConsecutiveFailures = 0;
                }
                if (globalSupabaseChannel) return globalSupabaseChannel;
                try {
                    const supabase = getSupabaseClient();
                    if (supabase) {
                        const ch = supabase.channel('lpuquick_global_realtime');
                        globalSupabaseChannel = ch;
                        ch.subscribe((status) => {
                            if (status === 'SUBSCRIBED') {
                                supabaseChannelConsecutiveFailures = 0;
                                lastSupabaseFailureAt = 0;
                                if (supabaseRecoveryTimer) {
                                    clearTimeout(supabaseRecoveryTimer);
                                    supabaseRecoveryTimer = null;
                                }
                                console.log(`[Realtime Hub] Supabase Cloud Global Channel status: ${status}`);
                            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                                supabaseChannelConsecutiveFailures++;
                                lastSupabaseFailureAt = Date.now();
                                console.log(`[Realtime Hub] Supabase Cloud Global Channel status: ${status}`);
                                if (supabaseChannelConsecutiveFailures >= 2 && globalSupabaseChannel === ch) {
                                    globalSupabaseChannel = null;
                                    try { ch.unsubscribe(); } catch (e) { }
                                    try { if (typeof supabase.removeChannel === 'function') supabase.removeChannel(ch); } catch (e) { }
                                    if (!isStatelessServerless() && !supabaseRecoveryTimer) {
                                        supabaseRecoveryTimer = setTimeout(() => {
                                            supabaseRecoveryTimer = null;
                                            if (!globalSupabaseChannel) getSupabaseRealtimeChannel();
                                        }, SUPABASE_RT_RETRY_COOLDOWN_MS);
                                        if (typeof supabaseRecoveryTimer.unref === 'function') supabaseRecoveryTimer.unref();
                                    }
                                }
                            }
                        });
                    }
                } catch (e) {
                    console.warn('[Realtime Hub] Supabase Cloud Global Channel setup note:', e.message);
                }
                return globalSupabaseChannel;
            }

            function getStatelessSupabaseChannel() {
                if (statelessSupabaseChannel) return statelessSupabaseChannel;
                const supabase = getSupabaseClient();
                if (supabase) {
                    statelessSupabaseChannel = supabase.channel('lpuquick_global_realtime');
                }
                return statelessSupabaseChannel;
            }

            const pendingSupabaseBroadcasts = new Set();

            function trackSupabaseBroadcast(promise) {
                if (!promise || typeof promise.then !== 'function') return promise;
                pendingSupabaseBroadcasts.add(promise);
                promise.finally(() => pendingSupabaseBroadcasts.delete(promise));
                return promise;
            }

            async function flushRealtimeBroadcasts(timeoutMs = 1000) {
                if (pendingSupabaseBroadcasts.size === 0) return;
                const inflight = Array.from(pendingSupabaseBroadcasts);
                try {
                    await Promise.race([
                        Promise.allSettled(inflight),
                        new Promise(resolve => setTimeout(resolve, timeoutMs))
                    ]);
                } catch (e) { }
            }

            function broadcastToSupabase(event, payload) {
                try {
                    const persistentCh = !isStatelessServerless() ? globalSupabaseChannel : null;
                    if (persistentCh && persistentCh.state === 'joined') {
                        return trackSupabaseBroadcast(persistentCh.send({
                            type: 'broadcast',
                            event,
                            payload
                        }).catch(err => {
                            console.warn(`[Supabase Realtime Broadcast Warning] ${event}:`, err.message);
                        }));
                    }

                    // Stateless REST broadcast via httpSend() — never open persistent WebSocket on Vercel Serverless
                    const ch = getStatelessSupabaseChannel();
                    if (ch) {
                        if (typeof ch.httpSend === 'function') {
                            return trackSupabaseBroadcast(Promise.resolve(ch.httpSend(event, payload)).catch((err) => {
                                if (isStatelessServerless()) return;
                                return ch.send({ type: 'broadcast', event, payload }).catch(() => { });
                            }));
                        }
                        if (!isStatelessServerless()) {
                            return trackSupabaseBroadcast(Promise.resolve(ch.send({ type: 'broadcast', event, payload })).catch(() => { }));
                        }
                    }
                } catch (e) {
                    console.warn(`[Supabase Realtime Hub Error] ${event}:`, e.message);
                }
                return Promise.resolve();
            }

            function setupRealtime(server) {
                if (!isStatelessServerless()) {
                    getSupabaseRealtimeChannel();
                }
                const wss = new WebSocket.Server({ noServer: true });

                server.on('upgrade', async (request, socket, head) => {
                    let parsedUrl;
                    try {
                        parsedUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
                    } catch (urlErr) {
                        socket.destroy();
                        return;
                    }
                    const pathname = parsedUrl.pathname;

                    if (pathname.startsWith('/ws/admin')) {
                        const wsCookies = parseWsCookies(request.headers.cookie);
                        const token = parsedUrl.searchParams.get('token') || request.headers['x-admin-token'] || wsCookies.lpuquick_admin_token || '';
                        const { verifyAdminToken, resolveAdminRoles, KNOWN_STAFF_FALLBACKS, syncSessionRevocationEpoch } = require('./middleware/adminAuth');
                        const tokenRevocationService = require('./services/tokenRevocationService');
                        if (typeof syncSessionRevocationEpoch === 'function') {
                            await syncSessionRevocationEpoch().catch(() => { });
                        }
                        const verified = verifyAdminToken(token);
                        let authorizedAdmin = null;

                        if (verified && verified.sub) {
                            const isRevoked = verified?.jti ? await tokenRevocationService.isTokenRevoked(verified.jti) : false;
                            if (!isRevoked) {
                                try {
                                    const user = await supabaseDb.users.getUserById(verified.sub);
                                    if (user && (user.role === 'admin' || user.role === 'owner') && (!user.account_status || user.account_status === 'ACTIVE')) {
                                        const roles = typeof resolveAdminRoles === 'function' ? resolveAdminRoles(user) : [user.role];
                                        authorizedAdmin = { ...user, roles, is_owner: roles.includes('owner') };
                                    }
                                } catch (e) {
                                    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
                                    if (!isProd && !isStatelessServerless() && !getSupabaseClient() && KNOWN_STAFF_FALLBACKS[verified.sub]) {
                                        authorizedAdmin = KNOWN_STAFF_FALLBACKS[verified.sub];
                                    }
                                }
                            }
                        }

                        if (!authorizedAdmin) {
                            console.warn(`[SECURITY AUDIT] WS_ADMIN_UPGRADE_REJECTED | ip: ${socket.remoteAddress}`);
                            socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
                            socket.destroy();
                            return;
                        }

                        request.admin = authorizedAdmin;
                        wss.handleUpgrade(request, socket, head, (ws) => {
                            wss.emit('connection', ws, request);
                        });
                        return;
                    }

                            if (pathname.startsWith('/ws/track') || pathname.startsWith('/ws/client') || pathname.startsWith('/ws/store')) {
                                wss.handleUpgrade(request, socket, head, (ws) => {
                                    wss.emit('connection', ws, request);
                                });
                            } else {
                                socket.destroy();
                            }
                        });

                wss.on('connection', async (ws, request) => {
                    let parsedUrl;
                    try {
                        parsedUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
                    } catch (urlErr) {
                        ws.close(1008, 'Invalid request URL');
                        return;
                    }
                    const pathname = parsedUrl.pathname;

                    ws.isAlive = true;
                    ws.on('pong', () => { ws.isAlive = true; });

                    // 1. Admin Dashboard Real-time connection (/ws/admin)
                    if (pathname.startsWith('/ws/admin')) {
                        let authorizedAdmin = request.admin;

                        if (!authorizedAdmin) {
                            const wsCookies = parseWsCookies(request.headers.cookie);
                            const token = parsedUrl.searchParams.get('token') || request.headers['x-admin-token'] || wsCookies.lpuquick_admin_token || '';
                            const { verifyAdminToken, resolveAdminRoles, KNOWN_STAFF_FALLBACKS, syncSessionRevocationEpoch } = require('./middleware/adminAuth');
                            const tokenRevocationService = require('./services/tokenRevocationService');
                            if (typeof syncSessionRevocationEpoch === 'function') {
                                await syncSessionRevocationEpoch().catch(() => { });
                            }
                            const verified = verifyAdminToken(token);
                            const isRevoked = verified?.jti ? await tokenRevocationService.isTokenRevoked(verified.jti) : false;

                            if (verified && verified.sub && !isRevoked) {
                                try {
                                    const user = await supabaseDb.users.getUserById(verified.sub);
                                    if (user && (user.role === 'admin' || user.role === 'owner') && (!user.account_status || user.account_status === 'ACTIVE')) {
                                        const roles = typeof resolveAdminRoles === 'function' ? resolveAdminRoles(user) : [user.role];
                                        authorizedAdmin = { ...user, roles, is_owner: roles.includes('owner') };
                                    }
                                } catch (dbErr) {
                                    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
                                    if (!isProd && !isStatelessServerless() && !getSupabaseClient() && KNOWN_STAFF_FALLBACKS[verified.sub]) {
                                        authorizedAdmin = KNOWN_STAFF_FALLBACKS[verified.sub];
                                    }
                                }
                            }
                        }

                        if (!authorizedAdmin) {
                            console.warn(`[SECURITY AUDIT] WS_ADMIN_DENIED | ip: ${request.socket.remoteAddress} | reason: Unauthenticated`);
                            ws.send(JSON.stringify({
                                type: 'ERROR',
                                code: 'FORBIDDEN',
                                message: 'Forbidden. Valid administrator authorization required.'
                            }));
                            ws.close(4403, 'Forbidden');
                            return;
                        }

                        ws.admin = authorizedAdmin;
                        adminSockets.add(ws);
                        console.log(`[WS Hub] 🛡️ Admin authenticated (${authorizedAdmin.name}). Total admin sockets: ${adminSockets.size}`);

                        ws.send(JSON.stringify({
                            type: 'CONNECTED',
                            role: 'admin',
                            message: 'Admin real-time operations channel connected (Authenticated)',
                            adminCount: adminSockets.size,
                            timestamp: new Date().toISOString()
                        }));

                        ws.on('message', (raw) => {
                            try {
                                const msg = JSON.parse(raw);
                                if (msg.type === 'PING') {
                                    ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
                                }
                            } catch (e) { }
                        });

                        ws.on('close', () => {
                            adminSockets.delete(ws);
                            console.log(`[WS Hub] Admin disconnected. Remaining admin sockets: ${adminSockets.size}`);
                        });

                        ws.on('error', (err) => {
                            adminSockets.delete(ws);
                            console.error('[WS Admin Error]:', err.message);
                        });
                        return;
                    }

                            // 2. Global Storefront Client Connection (/ws/client or /ws/store)
                            if (pathname.startsWith('/ws/client') || pathname.startsWith('/ws/store')) {
                                const wsCookies = parseWsCookies(request.headers.cookie);
                                const qTok = parsedUrl.searchParams.get('token') || '';
                                const actorReq = {
                                    headers: {
                                        ...request.headers,
                                        ...(qTok && !request.headers.authorization ? { authorization: `Bearer ${qTok}` } : {})
                                    },
                                    cookies: wsCookies
                                };
                                ws._actor = await resolveRequestActor(actorReq);
                                if (ws._actor && (ws._actor.userId || ws._actor.guestId)) {
                                    ws.userId = ws._actor.userId || ws._actor.guestId;
                                }
                                clientSockets.add(ws);
                                console.log(`[WS Hub] 🛍️ Client storefront connected. Total client sockets: ${clientSockets.size}`);

                                ws.send(JSON.stringify({
                                    type: 'CONNECTED',
                                    role: 'client',
                                    message: 'LPUQuick Campus Live Sync connected',
                                    timestamp: new Date().toISOString()
                                }));

                                ws.on('message', async (raw) => {
                                    try {
                                        const msg = JSON.parse(raw);
                                        if (msg.type === 'PING') {
                                            ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
                                        } else if (msg.type === 'REGISTER_USER' && msg.userId) {
                                            let reqActor = ws._actor;
                                            if (msg.token && typeof msg.token === 'string') {
                                                reqActor = await resolveRequestActor({
                                                    headers: { authorization: `Bearer ${msg.token}` },
                                                    cookies: wsCookies
                                                });
                                            }
                                            if (reqActor && (
                                                (reqActor.isCustomer && isOwnerMatch(reqActor, msg.userId)) ||
                                                (reqActor.guestId && reqActor.guestId === msg.userId) ||
                                                reqActor.isOwner
                                            )) {
                                                ws.userId = msg.userId;
                                            }
                                        }
                                    } catch (e) { }
                                });

                                ws.on('close', () => {
                                    clientSockets.delete(ws);
                                    console.log(`[WS Hub] Client disconnected. Remaining client sockets: ${clientSockets.size}`);
                                });

                                ws.on('error', (err) => {
                                    clientSockets.delete(ws);
                                });
                                return;
                            }

                            // 3. Student Dedicated Order Tracking connection (/ws/track/:orderId)
                            if (pathname.startsWith('/ws/track')) {
                                const parts = pathname.split('/').filter(Boolean);
                                const orderId = parts.length > 2 ? parts[2] : (parts[1] !== 'track' ? parts[1] : null);

                                let targetOrderId = orderId;
                                let order = null;

                                if (targetOrderId) {
                                    try { order = await supabaseDb.orders.getOrderById(targetOrderId); } catch (e) { }
                                }

                                if (!targetOrderId || !order) {
                                    ws.send(JSON.stringify({ type: 'ERROR', code: 'NOT_FOUND', message: 'Order not found.' }));
                                    ws.close(4404, 'Not Found');
                                    return;
                                }

                                const wsCookies = parseWsCookies(request.headers.cookie);
                                const qTok = parsedUrl.searchParams.get('token') || '';
                                const actor = await resolveRequestActor({
                                    headers: {
                                        ...request.headers,
                                        ...(qTok && !request.headers.authorization ? { authorization: `Bearer ${qTok}` } : {})
                                    },
                                    cookies: wsCookies
                                });
                                const orderHostel = order.hostel_id || supabaseDb.orders._extractHostelId(order) || '';
                                const isAuthorized = Boolean(
                                    actor && (
                                        (actor.isAdmin && (actor.isOwner || actor.canAccessHostel(orderHostel))) ||
                                        (actor.isCustomer && isOwnerMatch(actor, order.user_id)) ||
                                        (actor.guestId && actor.guestId === order.user_id)
                                    )
                                );
                                if (!isAuthorized) {
                                    console.warn(`[SECURITY AUDIT] WS_TRACK_DENIED | orderId: ${targetOrderId} | ip: ${request.socket.remoteAddress}`);
                                    ws.send(JSON.stringify({ type: 'ERROR', code: 'FORBIDDEN', message: 'Authentication required to track this order.' }));
                                    ws.close(4403, 'Forbidden');
                                    return;
                                }

                                if (!orderTrackingSockets.has(targetOrderId)) {
                                    orderTrackingSockets.set(targetOrderId, new Set());
                                }
                                orderTrackingSockets.get(targetOrderId).add(ws);
                                console.log(`[WS Hub] 📡 Student tracking connected for order: ${targetOrderId}`);

                                // Send initial order state
                                const now = new Date();
                                const initialStatus = order.status || 'Order Placed';
                                let riderDisplayName = order.rider_name || 'Alex';
                                if (typeof riderDisplayName === 'string' && riderDisplayName.trim().startsWith('{')) {
                                    try {
                                        const parsed = JSON.parse(riderDisplayName);
                                        riderDisplayName = parsed.name || parsed.assigned_to_name || 'Alex';
                                    } catch (e) { }
                                }
                                ws.send(JSON.stringify({
                                    type: 'INITIAL_STATE',
                                    order_id: targetOrderId,
                                    status: initialStatus,
                                    step: getStepNumber(initialStatus),
                                    message: getStatusMessage(initialStatus, riderDisplayName),
                                    rider_name: riderDisplayName,
                                    total: order.total,
                                    delivery_address: order.delivery_address || 'BH13 (Block A), Room 304',
                                    timestamp: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                                }));

                                ws.on('close', () => {
                                    const group = orderTrackingSockets.get(targetOrderId);
                                    if (group) {
                                        group.delete(ws);
                                        if (group.size === 0) orderTrackingSockets.delete(targetOrderId);
                                    }
                                    console.log(`[WS Hub] Student tracking disconnected for order: ${targetOrderId}`);
                                });
                            }
                        });

                // Heartbeat: keep all connections alive & prune dead sockets every 25s
                const wsHeartbeat = setInterval(() => {
                    const pruneDead = (socketSet) => {
                        socketSet.forEach(ws => {
                            if (ws.isAlive === false) {
                                socketSet.delete(ws);
                                return ws.terminate();
                            }
                            ws.isAlive = false;
                            try { ws.ping(); } catch (e) { }
                        });
                    };

                    pruneDead(adminSockets);
                    pruneDead(clientSockets);
                }, 25000);
                if (wsHeartbeat && typeof wsHeartbeat.unref === 'function') wsHeartbeat.unref();
            }

            // High-Throughput Non-Blocking Chunked Dispatcher for 6,000+ Concurrent WebSockets
            function chunkedBroadcast(socketSet, payloadString, batchSize = 300) {
                if (!socketSet || socketSet.size === 0) return;
                const sockets = Array.from(socketSet);
                let index = 0;

                function dispatchBatch() {
                    const end = Math.min(index + batchSize, sockets.length);
                    for (let i = index; i < end; i++) {
                        const ws = sockets[i];
                        if (ws && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 65536) {
                            try {
                                ws.send(payloadString);
                            } catch (err) {
                                socketSet.delete(ws);
                            }
                        }
                    }
                    index = end;
                    if (index < sockets.length) {
                        setImmediate(dispatchBatch);
                    }
                }

                dispatchBatch();
            }

            // Broadcast new order to ALL admin sockets AND client sockets
            async function notifyAdminNewOrder(orderData) {
                // Enrich with customer info from Supabase
                let customerName = orderData.customer_name || '';
                let customerPhone = orderData.customer_phone || '';
                let customerEmail = orderData.customer_email || '';

                const isGeneric = !customerName || customerName.toLowerCase().startsWith('user_') || customerName === 'Customer' || customerName === 'Campus Resident';
                if (orderData.user_id && isGeneric && !orderData.user_id.startsWith('guest_')) {
                    try {
                        const supabase = getSupabaseClient();
                        if (supabase) {
                            const userPromise = supabase
                                .from('users')
                                .select('name, phone, email')
                                .eq('id', orderData.user_id)
                                .single();
                            const { data: user } = await Promise.race([
                                userPromise,
                                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 300))
                            ]);
                            if (user) {
                                customerName = user.name || customerName;
                                customerPhone = user.phone || customerPhone;
                                customerEmail = user.email || customerEmail;
                            }
                        }
                    } catch (e) { }
                }

                // If still missing or generic, derive from email or phone
                if (!customerName || customerName.toLowerCase().startsWith('user_') || customerName === 'Customer' || customerName === 'Campus Resident') {
                    if (customerPhone && customerPhone.length >= 10) {
                        customerName = `Student (+91 ${customerPhone.slice(-10)})`;
                    } else if (customerEmail && customerEmail.includes('@') && !customerEmail.endsWith('@lpu.in')) {
                        const emailPrefix = customerEmail.split('@')[0].trim();
                        customerName = emailPrefix.replace(/[._-]/g, ' ').split(' ').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                    } else if (customerEmail && customerEmail.includes('@')) {
                        customerName = customerEmail.split('@')[0];
                    } else {
                        customerName = `Student (${(orderData.user_id || 'Campus').replace('user_', '').slice(0, 8).toUpperCase()})`;
                    }
                }

                const resolvedHostel = orderData.hostel_id || supabaseDb.orders._extractHostelId(orderData) || 'BH-13';
                const fullAdminPayload = JSON.stringify({
                    type: 'NEW_ORDER',
                    order: {
                        ...orderData,
                        hostel_id: resolvedHostel,
                        customer_name: customerName,
                        customer_phone: customerPhone,
                        customer_email: customerEmail,
                        item_summary: orderData.item_summary || orderData.items_summary || 'Campus items'
                    },
                    timestamp: new Date().toISOString()
                });

                // Strictly sanitize public Supabase / client broadcasts — NEVER expose customer PII (phone, email, address, items, total)
                const nonPiiSummary = {
                    type: 'NEW_ORDER',
                    order: {
                        id: orderData.id,
                        user_id: orderData.user_id,
                        hostel_id: resolvedHostel,
                        status: orderData.status || 'Order Placed',
                        created_at: orderData.created_at || new Date().toISOString()
                    },
                    timestamp: new Date().toISOString()
                };
                const publicSupabaseSummary = {
                    type: 'NEW_ORDER',
                    order: {
                        id: orderData.id,
                        user_hash: hashUserId(orderData.user_id),
                        hostel_id: resolvedHostel,
                        status: orderData.status || 'Order Placed',
                        created_at: orderData.created_at || new Date().toISOString()
                    },
                    timestamp: nonPiiSummary.timestamp
                };

                broadcastAdminScoped(resolvedHostel, fullAdminPayload, {
                    isFood: Boolean(orderData.is_food_order),
                    assignedCookId: orderData.cook_id || null
                });
                broadcastClientUserScoped(orderData.user_id, JSON.stringify(nonPiiSummary));
                try { broadcastToSupabase('NEW_ORDER', publicSupabaseSummary); } catch (e) { }
            }

            // Broadcast status update to tracking clients, admin sockets, AND client sockets
            function broadcastStatusUpdate(orderId, newStatus, riderName = 'Alex', extraMeta = {}) {
                const now = new Date();
                const hostelId = extraMeta.hostel_id || extraMeta.hostel || 'BH-13';
                const safeExtraMeta = stripPublicOrderPii(extraMeta);

                // Payload for student tracking clients
                const trackingPayload = JSON.stringify({
                    type: 'STATUS_UPDATE',
                    order_id: orderId,
                    orderId: orderId,
                    status: newStatus,
                    rider_name: riderName,
                    riderName: riderName,
                    step: getStepNumber(newStatus),
                    message: getStatusMessage(newStatus, riderName, hostelId),
                    timestamp: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
                    ...safeExtraMeta
                });

                const trackingClients = orderTrackingSockets.get(orderId);
                if (trackingClients) {
                    chunkedBroadcast(trackingClients, trackingPayload);
                }

                // Payload for admin dashboard clients
                const adminPayload = JSON.stringify({
                    type: 'ORDER_STATUS_UPDATE',
                    orderId: orderId,
                    order_id: orderId,
                    hostel_id: hostelId,
                    status: newStatus,
                    rider_name: riderName,
                    riderName: riderName,
                    step: getStepNumber(newStatus),
                    message: getStatusMessage(newStatus, riderName, hostelId),
                    timestamp: now.toISOString(),
                    ...extraMeta
                });

                const publicStatusPayload = {
                    type: 'ORDER_STATUS_UPDATE',
                    orderId: orderId,
                    order_id: orderId,
                    hostel_id: hostelId,
                    status: newStatus,
                    step: getStepNumber(newStatus),
                    message: getStatusMessage(newStatus, 'Campus Rider', hostelId),
                    timestamp: now.toISOString(),
                    ...safeExtraMeta
                };

                broadcastAdminScoped(hostelId, adminPayload, {
                    isFood: Boolean(extraMeta.is_food_order || extraMeta.food_status),
                    assignedCookId: extraMeta.cook_id || null
                });
                if (extraMeta.user_id) {
                    broadcastClientUserScoped(extraMeta.user_id, trackingPayload);
                }
                try { broadcastToSupabase('ORDER_STATUS_UPDATE', publicStatusPayload); } catch (e) { }
            }

            function getSiblingHostelTargets(hostelId) {
                if (!hostelId) return [null];
                const upper = String(hostelId).trim().toUpperCase();
                if (upper === 'ALL') return ['ALL'];
                try {
                    const hostelGroupService = require('./services/hostelGroupService');
                    const siblings = hostelGroupService.getSiblingHostels(hostelId);
                    if (Array.isArray(siblings) && siblings.length > 0) {
                        return Array.from(new Set(siblings));
                    }
                } catch (e) { }
                return [hostelId];
            }

            // Broadcast product/inventory update to all admin sockets AND client sockets
            function broadcastInventoryUpdate(productId, stockLeft, inStock, hostelId = null) {
                const sharedHostels = getSiblingHostelTargets(hostelId).filter(Boolean);
                const payloadObj = {
                    type: 'INVENTORY_UPDATE',
                    productId,
                    product_id: productId,
                    stock_left: stockLeft,
                    in_stock: inStock,
                    hostel_id: hostelId || null,
                    ...(sharedHostels.length > 0 ? { shared_hostels: sharedHostels } : {}),
                    timestamp: new Date().toISOString()
                };
                const payload = JSON.stringify(payloadObj);

                chunkedBroadcast(adminSockets, payload);
                chunkedBroadcast(clientSockets, payload);
                try { broadcastToSupabase('INVENTORY_UPDATE', payloadObj); } catch (e) { }
            }

            function broadcastHostelInventorySync(productId, stockLeft, inStock, hostelId = null) {
                const targets = getSiblingHostelTargets(hostelId);
                const fn = (module.exports && typeof module.exports.broadcastInventoryUpdate === 'function')
                    ? module.exports.broadcastInventoryUpdate
                    : broadcastInventoryUpdate;
                for (const sib of targets) {
                    fn(productId, stockLeft, inStock, sib);
                }
            }

            // Broadcast general catalog modification (name, price, mrp, addition, deletion)
            function broadcastCatalogUpdate(productId, hostelId = null, action = 'update', product = null) {
                let summary = null;
                if (product && typeof product === 'object') {
                    const img = typeof product.image_url === 'string' && !product.image_url.startsWith('data:image/')
                        ? product.image_url
                        : undefined;
                    summary = {
                        id: product.id || productId,
                        name: product.name,
                        category: product.category,
                        subcategory: product.subcategory,
                        price: product.price,
                        mrp: product.mrp,
                        description: product.description,
                        size: product.size,
                        unit: product.unit,
                        image_url: img,
                        image_replaced: Boolean(product.image_replaced || product.imageReplaced),
                        stock_left: product.stock_left,
                        in_stock: product.in_stock,
                        version: product.version,
                        updated_at: product.updated_at,
                        hostel_id: product.hostel_id || hostelId || null,
                        origin_hostel: product.origin_hostel || null,
                        is_campus_baseline: product.is_campus_baseline
                    };
                }

                const payload = JSON.stringify({
                    type: 'CATALOG_UPDATE',
                    productId,
                    action,
                    hostel_id: hostelId || null,
                    image_replaced: Boolean(product?.image_replaced || product?.imageReplaced),
                    replaced_image_url: product?.replaced_image_url || summary?.image_url || null,
                    product: summary,
                    timestamp: new Date().toISOString()
                });

                chunkedBroadcast(adminSockets, payload);
                chunkedBroadcast(clientSockets, payload);
                try { broadcastToSupabase('CATALOG_UPDATE', JSON.parse(payload)); } catch (e) { }
            }

            function getStepNumber(status) {
                switch (status) {
                    case 'Order Placed': case 'pending': return 1;
                    case 'Order Confirmed': case 'confirmed': case 'accepted': return 2;
                    case 'Preparing': case 'packed': return 3;
                    case 'Out for Delivery': case 'en_route': return 4;
                    case 'Delivered': case 'delivered': return 5;
                    default: return 1;
                }
            }

            function getStatusMessage(status, riderName, hostelId = 'BH-13') {
                const cleanHostel = (hostelId || 'BH-13').replace('-', '');
                switch (status) {
                    case 'Order Placed': return `Order placed! Dark Store ${cleanHostel} receiving items...`;
                    case 'Order Confirmed': return `Order accepted by ${cleanHostel} Store Manager.`;
                    case 'Preparing': return 'Items packed and sealed in tamper-proof bag.';
                    case 'Out for Delivery': return `Rider ${riderName} is speeding towards your hostel!`;
                    case 'Delivered': return 'Delivered to your room door! Enjoy your snack.';
                    case 'Cancelled': return 'Order was cancelled.';
                    default: return `Status: ${status}`;
                }
            }

            // Broadcast client lock status update (never leak created_by or cross-hostel admin metadata to public clients)
            function broadcastClientLockUpdate(lockState, allHostelLocks = null) {
                const ts = new Date().toISOString();
                let safeAvailability = lockState && typeof lockState === 'object' ? { ...lockState } : lockState;
                if (safeAvailability && typeof safeAvailability === 'object') {
                    delete safeAvailability.created_by;
                    delete safeAvailability.locked_by;
                    delete safeAvailability.updated_by;
                    delete safeAvailability.admin_id;
                    delete safeAvailability.admin_name;
                    delete safeAvailability.opened_by_name;
                    delete safeAvailability.closed_by_name;
                }
                const publicPayloadObj = {
                    type: 'CLIENT_LOCK_UPDATE',
                    availability: safeAvailability,
                    timestamp: ts
                };
                const adminPayload = JSON.stringify({
                    type: 'CLIENT_LOCK_UPDATE',
                    availability: lockState,
                    all_hostel_locks: allHostelLocks,
                    timestamp: ts
                });

                chunkedBroadcast(clientSockets, JSON.stringify(publicPayloadObj));
                chunkedBroadcast(adminSockets, adminPayload);
                try { broadcastToSupabase('CLIENT_LOCK_UPDATE', publicPayloadObj); } catch (e) { }
            }

            // Broadcast user block signal (NEVER leak raw userId/phone or reason to public channels or non-owner staff)
            function broadcastUserBlocked(userId, reason = 'Fake Orders') {
                const ts = new Date().toISOString();
                const fullPayload = JSON.stringify({
                    type: 'USER_BLOCKED',
                    userId,
                    reason,
                    timestamp: ts
                });
                const publicPing = {
                    type: 'USER_BLOCKED',
                    user_hash: hashUserId(userId),
                    timestamp: ts
                };

                broadcastClientUserScoped(userId, fullPayload);
                broadcastAdminScoped(null, fullPayload, { ownerOnly: true });
                try { broadcastToSupabase('USER_BLOCKED', publicPing); } catch (e) { }
            }

            function broadcastUserUnblocked(userId) {
                const ts = new Date().toISOString();
                const fullPayload = JSON.stringify({
                    type: 'USER_UNBLOCKED',
                    userId,
                    timestamp: ts
                });
                const publicPing = {
                    type: 'USER_UNBLOCKED',
                    user_hash: hashUserId(userId),
                    timestamp: ts
                };

                broadcastClientUserScoped(userId, fullPayload);
                broadcastAdminScoped(null, fullPayload, { ownerOnly: true });
                try { broadcastToSupabase('USER_UNBLOCKED', publicPing); } catch (e) { }
            }

            // Broadcast when an admin claims/accepts delivery of an order
            function broadcastOrderClaimed(data) {
                const ts = new Date().toISOString();
                const hostelId = data.hostel_id || data.hostel || null;
                const riderPhone = data.adminPhone || data.riderPhone || data.phone || '';
                const adminPayloadObj = {
                    type: 'ORDER_CLAIMED',
                    orderId: data.orderId,
                    order_id: data.orderId,
                    hostel_id: hostelId,
                    adminId: data.adminId,
                    adminName: data.adminName,
                    rider_name: data.adminName,
                    riderName: data.adminName,
                    ...(riderPhone ? { riderPhone, adminPhone: riderPhone } : {}),
                    claimedAt: data.claimedAt || ts,
                    timestamp: ts
                };
                const adminPayload = JSON.stringify(adminPayloadObj);
                const publicClaimSummary = {
                    type: 'ORDER_CLAIMED',
                    orderId: data.orderId,
                    order_id: data.orderId,
                    hostel_id: hostelId,
                    claimedAt: data.claimedAt || ts,
                    timestamp: ts
                };
                const publicPayload = JSON.stringify(publicClaimSummary);

                // Broadcast full details ONLY to hostel-scoped non-cook admin dashboards & authorized order tracking sockets
                broadcastAdminScoped(hostelId, adminPayload, { isFood: false });
                if (data.userId) {
                    const safeUserClaim = JSON.stringify({
                        type: 'ORDER_CLAIMED',
                        orderId: data.orderId,
                        order_id: data.orderId,
                        hostel_id: hostelId,
                        rider_name: data.adminName,
                        riderName: data.adminName,
                        claimedAt: data.claimedAt || ts,
                        timestamp: ts
                    });
                    broadcastClientUserScoped(data.userId, safeUserClaim);
                }
                const trackingClients = orderTrackingSockets.get(data.orderId);
                if (trackingClients) {
                    chunkedBroadcast(trackingClients, adminPayload);
                }

                // Storefront public sockets & Supabase broadcast strictly exclude staff IDs and personal phones
                // Storefront public sockets & Supabase broadcast strictly exclude staff IDs, names, and personal phones
                chunkedBroadcast(clientSockets, publicPayload);
                try { broadcastToSupabase('ORDER_CLAIMED', publicClaimSummary); } catch (e) { }
            }

            // Broadcast when a delivery runner initiates an order transfer request
            function broadcastTransferRequested(data) {
                const ts = new Date().toISOString();
                const hostelId = data.hostel_id || null;
                const fullPayload = JSON.stringify({
                    type: 'TRANSFER_REQUESTED',
                    orderId: data.orderId,
                    hostel_id: hostelId,
                    fromId: data.fromId,
                    fromName: data.fromName,
                    toId: data.toId,
                    toName: data.toName,
                    reason: data.reason,
                    timestamp: ts
                });
                const publicNotice = {
                    type: 'TRANSFER_REQUESTED',
                    orderId: data.orderId,
                    hostel_id: hostelId,
                    timestamp: ts
                };
                broadcastAdminScoped(hostelId, fullPayload);
                try { broadcastToSupabase('TRANSFER_REQUESTED', publicNotice); } catch (e) { }
            }

            // Broadcast when a transfer is accepted or declined
            function broadcastTransferResolved(data) {
                const ts = new Date().toISOString();
                const hostelId = data.hostel_id || null;
                const fullPayload = JSON.stringify({
                    type: 'TRANSFER_RESOLVED',
                    orderId: data.orderId,
                    hostel_id: hostelId,
                    toId: data.toId,
                    toName: data.toName,
                    accepted: data.accepted,
                    timestamp: ts
                });
                const publicNotice = {
                    type: 'TRANSFER_RESOLVED',
                    orderId: data.orderId,
                    hostel_id: hostelId,
                    accepted: Boolean(data.accepted),
                    timestamp: ts
                };
                broadcastAdminScoped(hostelId, fullPayload);
                try { broadcastToSupabase('TRANSFER_RESOLVED', publicNotice); } catch (e) { }
            }

            // Broadcast when an order is modified (NEVER expose order PII over public /ws/client or global Supabase Broadcast)
            function broadcastOrderEdited(orderId, updatedOrder, editData) {
                const now = new Date();
                const ts = now.toISOString();
                const orderHostel = updatedOrder?.hostel_id || supabaseDb.orders._extractHostelId(updatedOrder) || 'BH-13';
                const fullPayload = JSON.stringify({
                    type: 'ORDER_EDITED',
                    orderId,
                    order_id: orderId,
                    hostel_id: orderHostel,
                    order: updatedOrder,
                    edit: editData,
                    message: `Order updated: ${editData?.reason || 'Unavailable items adjusted'}`,
                    timestamp: ts
                });
                const nonPiiNotice = {
                    type: 'ORDER_EDITED',
                    orderId,
                    order_id: orderId,
                    hostel_id: orderHostel,
                    timestamp: ts
                };

                // Full payload sent strictly to hostel-scoped admin dashboards, authorized tracking sockets, and authenticated order owner
                broadcastAdminScoped(orderHostel, fullPayload);

                const trackingClients = orderTrackingSockets.get(orderId);
                if (trackingClients) {
                    chunkedBroadcast(trackingClients, fullPayload);
                }
                if (updatedOrder?.user_id) {
                    broadcastClientUserScoped(updatedOrder.user_id, fullPayload);
                }
                try { broadcastToSupabase('ORDER_EDITED', nonPiiNotice); } catch (e) { }
            }

            // Broadcast promotional advertisements & carousel updates to all admins & clients
            function broadcastAdvertisementsUpdate(posters, settings) {
                const payload = JSON.stringify({
                    type: 'ADVERTISEMENTS_UPDATED',
                    posters: posters || [],
                    settings: settings || { autoplay_delay: 4500, autoplay_enabled: true },
                    timestamp: new Date().toISOString()
                });

                // Broadcast to connected admin consoles
                chunkedBroadcast(adminSockets, payload);
                // Broadcast to connected client storefronts
                chunkedBroadcast(clientSockets, payload);
                try { broadcastToSupabase('ADVERTISEMENTS_UPDATED', JSON.parse(payload)); } catch (e) { }
            }

            // Broadcast when a delivery runner updates their duty availability (Active / Offline)
            // Broadcast when a delivery runner updates their duty availability (Admin dashboards only; never public storefront)
            function broadcastDutyStatusChanged(data) {
                const payload = JSON.stringify({
                    type: 'DUTY_STATUS_CHANGED',
                    riderId: data.riderId,
                    riderName: data.riderName,
                    status: data.status,
                    is_on_duty: data.is_on_duty,
                    timestamp: new Date().toISOString()
                });
                broadcastAdminScoped(data.hostel_id || null, payload, { isFood: false });
            }

            // Broadcast when an admin toggles a hostel storefront active or off
            function broadcastHostelStatusChanged(hostel) {
                const ts = new Date().toISOString();
                const adminPayload = JSON.stringify({
                    type: 'HOSTEL_STATUS_CHANGED',
                    hostel: hostel || null,
                    timestamp: ts
                });
                let safeHostel = hostel && typeof hostel === 'object' ? { ...hostel } : hostel;
                if (safeHostel && typeof safeHostel === 'object') {
                    delete safeHostel.manager_user_id;
                    delete safeHostel.manager_name;
                    delete safeHostel.manager_phone;
                    delete safeHostel.manager_email;
                }
                const publicObj = {
                    type: 'HOSTEL_STATUS_CHANGED',
                    hostel: safeHostel || null,
                    timestamp: ts
                };
                chunkedBroadcast(adminSockets, adminPayload);
                chunkedBroadcast(clientSockets, JSON.stringify(publicObj));
                try { broadcastToSupabase('HOSTEL_STATUS_CHANGED', publicObj); } catch (e) { }
            }

            // Broadcast when an order is permanently deleted by owner
            function broadcastOrderDeleted(orderId) {
                const payload = JSON.stringify({
                    type: 'ORDER_DELETED',
                    orderId,
                    order_id: orderId,
                    status: 'Deleted',
                    message: 'Order was permanently deleted from the system',
                    timestamp: new Date().toISOString()
                });
                chunkedBroadcast(adminSockets, payload);
                chunkedBroadcast(clientSockets, payload);

                const trackingSet = orderTrackingSockets.get(orderId);
                if (trackingSet) {
                    chunkedBroadcast(trackingSet, payload);
                    orderTrackingSockets.delete(orderId);
                }
                try { broadcastToSupabase('ORDER_DELETED', JSON.parse(payload)); } catch (e) { }
            }


            // Broadcast Food Department specific events
            function broadcastFoodOrder(data) {
                const rawOrder = data.order || {};
                const orderHostel = rawOrder.hostel_id || 'BH-13';
                const adminPayload = JSON.stringify({
                    type: 'food_order_placed',
                    order: rawOrder,
                    target_cook_id: data.target_cook_id || rawOrder.cook_id || null,
                    cook_id: rawOrder.cook_id || null,
                    timestamp: new Date().toISOString()
                });
                const publicNonPii = {
                    type: 'food_order_placed',
                    orderId: rawOrder.id,
                    hostel_id: orderHostel,
                    status: rawOrder.status,
                    food_status: rawOrder.food_status,
                    cook_acceptance_status: rawOrder.cook_acceptance_status || null,
                    timestamp: new Date().toISOString()
                };
                const userScopedNotice = {
                    ...publicNonPii,
                    order: {
                        id: rawOrder.id,
                        user_id: rawOrder.user_id,
                        hostel_id: orderHostel,
                        status: rawOrder.status,
                        food_status: rawOrder.food_status,
                        cook_id: rawOrder.cook_id || null,
                        cook_acceptance_status: rawOrder.cook_acceptance_status || null
                    },
                    timestamp: new Date().toISOString()
                };
            broadcastAdminScoped(orderHostel, adminPayload, {
                isFood: true,
                assignedCookId: data.target_cook_id || rawOrder.cook_id || null
            });
            broadcastClientUserScoped(rawOrder.user_id, JSON.stringify(userScopedNotice));
            try { broadcastToSupabase('FOOD_ORDER_PLACED', publicNonPii); } catch (e) { }
        }

        function broadcastFoodStatus(data) {
            const rawOrder = data.order || {};
            const orderHostel = rawOrder.hostel_id || 'BH-13';
            const adminPayload = JSON.stringify({
                type: 'food_order_status_update',
                orderId: data.orderId,
                status: data.status,
                food_status: rawOrder.food_status || data.status,
                cook_acceptance_status: rawOrder.cook_acceptance_status || null,
                updatedBy: data.updatedBy,
                reason: data.reason,
                order: rawOrder,
                timestamp: new Date().toISOString()
            });
            const publicNonPii = {
                type: 'food_order_status_update',
                orderId: data.orderId,
                hostel_id: orderHostel,
                status: data.status,
                food_status: rawOrder.food_status || data.status,
                cook_acceptance_status: rawOrder.cook_acceptance_status || null,
                timestamp: new Date().toISOString()
            };
            const userScopedNotice = {
                ...publicNonPii,
                order: rawOrder.id ? {
                    id: rawOrder.id,
                    user_id: rawOrder.user_id,
                    hostel_id: orderHostel,
                    status: rawOrder.status,
                    food_status: rawOrder.food_status,
                    cook_id: rawOrder.cook_id || null,
                    cook_name: rawOrder.cook_name || null,
                    cook_acceptance_status: rawOrder.cook_acceptance_status || null
                } : null,
                timestamp: new Date().toISOString()
            };
        broadcastAdminScoped(orderHostel, adminPayload, {
            isFood: true,
            assignedCookId: rawOrder.cook_id || null
        });
        if (rawOrder.user_id) {
            broadcastClientUserScoped(rawOrder.user_id, JSON.stringify(userScopedNotice));
        }
        try { broadcastToSupabase('FOOD_STATUS_UPDATE', publicNonPii); } catch (e) { }
    }

    function broadcastFoodOrderRejected(data) {
        const rawOrder = data.order || {};
        const orderHostel = rawOrder.hostel_id || 'BH-13';
        const ts = new Date().toISOString();
        const adminPayload = JSON.stringify({
            type: 'food_order_rejected',
            orderId: data.orderId,
            hostel_id: orderHostel,
            rejected_by: data.rejectedBy || rawOrder.last_rejected_by_cook_name || 'Cook',
            rejected_by_id: data.rejectedById || rawOrder.last_rejected_by_cook_id || null,
            reason: data.reason || '',
            message: data.message || `Cook rejected Order #${data.orderId}. Immediate reassignment required!`,
            order: rawOrder,
            timestamp: ts
        });
        const publicNonPii = {
            type: 'food_order_rejected',
            orderId: data.orderId,
            hostel_id: orderHostel,
            status: rawOrder.status || 'Order Placed',
            food_status: rawOrder.food_status || 'Pending Assignment',
            cook_acceptance_status: 'Rejected by Cook',
            timestamp: ts
        };
        const userScopedNotice = {
            ...publicNonPii,
            message: 'Kitchen order requires chef reassignment.',
            order: rawOrder.id ? {
                id: rawOrder.id,
                user_id: rawOrder.user_id,
                hostel_id: orderHostel,
                status: rawOrder.status,
                food_status: rawOrder.food_status,
                cook_acceptance_status: 'Rejected by Cook'
            } : null
        };
        broadcastAdminScoped(orderHostel, adminPayload, { isFood: true });
    if (rawOrder.user_id) {
        broadcastClientUserScoped(rawOrder.user_id, JSON.stringify(userScopedNotice));
    }
    try { broadcastToSupabase('FOOD_ORDER_REJECTED', publicNonPii); } catch (e) { }
}

// Generic broadcast helper (owner-only/admin events never leak onto public storefronts or Supabase broadcast)
function broadcast(event, data = {}) {
    const ts = new Date().toISOString();
    const adminPayload = JSON.stringify({
        type: event,
        ...data,
        timestamp: ts
    });
    const evStr = String(event || '').toUpperCase();
    const isInternalAdminOrPartner = evStr.startsWith('PARTNER_') || evStr.startsWith('FOOD_PENDING_') || evStr.startsWith('COOK_');
    if (isInternalAdminOrPartner) {
        broadcastAdminScoped(data.hostel_id || data.order?.hostel_id || null, adminPayload, {
            ownerOnly: evStr.startsWith('PARTNER_'),
            isFood: evStr.includes('FOOD_') || evStr.includes('COOK_')
        });
        return;
    }
    const safePublicObj = {
        type: event,
        ...stripPublicOrderPii(data),
        timestamp: ts
    };
    const targetHostel = data.hostel_id || data.order?.hostel_id || null;
    if (targetHostel || evStr.includes('ORDER') || evStr.includes('USER') || evStr.includes('PAYMENT') || evStr.includes('ADMIN')) {
        broadcastAdminScoped(targetHostel, adminPayload, {
            ownerOnly: !targetHostel,
            isFood: evStr.includes('FOOD_') || evStr.includes('COOK_')
        });
    } else {
        chunkedBroadcast(adminSockets, adminPayload);
    }
    chunkedBroadcast(clientSockets, JSON.stringify(safePublicObj));
    try { broadcastToSupabase(event, safePublicObj); } catch (e) { }
}

module.exports = {
    broadcast,
    broadcastFoodOrderPlaced: broadcastFoodOrder,
    broadcastFoodStatusUpdate: broadcastFoodStatus,
    broadcastFoodOrderRejected,
    setupRealtime,
    broadcastOrderPlaced: notifyAdminNewOrder,
    broadcastStatusUpdate,
    broadcastOrderDeleted,
    broadcastInventoryUpdate,
    broadcastHostelInventorySync,
    broadcastCatalogUpdate,
    flushRealtimeBroadcasts,
    broadcastClientLockUpdate,
    broadcastUserBlocked,
    broadcastUserUnblocked,
    broadcastOrderClaimed,
    broadcastTransferRequested,
    broadcastTransferResolved,
    broadcastOrderEdited,
    broadcastAdvertisementsUpdate,
    broadcastDutyStatusChanged,
    broadcastHostelStatusChanged
};



