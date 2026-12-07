try { require('dotenv').config(); } catch (e) { }
const express = require('express');
const cors = require('cors');
const path = require('path');
const { getSupabaseClient, isServerlessRuntime } = require('./supabase');

const app = express();
app.set('trust proxy', 1);

// Initialize Supabase Client
const supabase = getSupabaseClient();
console.log('[Database] 100% Supabase Cloud PostgreSQL Active (Single Database Mode)');

// Initialize Hostel Groups & Shared Inventory Registry (skip top-level async I/O in serverless global scope)
if (!isServerlessRuntime()) {
    try {
        const hostelGroupService = require('./services/hostelGroupService');
        hostelGroupService.init().catch(err => console.warn('[HostelGroupService init note]:', err.message));
    } catch (e) { }
}

// Security Middleware & Response Headers
app.disable('x-powered-by');

const isAllowedDeploymentHost = (host) => (
    host === 'lpuquick.vercel.app' ||
    host === 'lpuquick.in' ||
    host === 'www.lpuquick.in' ||
    /^lpuquick(-[a-zA-Z0-9-]+)*-(nivx|lpuquickltd-5410)\.vercel\.app$/.test(host)
);

// 1. Production HTTPS-Everywhere Enforcer (Req 6)
if (process.env.NODE_ENV === 'production') {
    app.use((req, res, next) => {
        const proto = req.headers['x-forwarded-proto'];
        if (proto && proto.toLowerCase() !== 'https') {
            const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
            const forwardedHostname = forwardedHost.split(':')[0].toLowerCase();
            const reqHost = String(req.headers.host || '').split(',')[0].trim();
            const reqHostname = reqHost.split(':')[0].toLowerCase();
            const safeHost = (forwardedHostname && isAllowedDeploymentHost(forwardedHostname))
                ? forwardedHost
                : ((reqHostname && isAllowedDeploymentHost(reqHostname)) ? reqHost : null);
            if (!safeHost) {
                return res.status(400).json({ error: 'Invalid host header.' });
            }
            return res.redirect(301, `https://${safeHost}${req.url}`);
        }
        next();
    });
}

// 2. Cookie Parsing Middleware (Req 10)
app.use((req, res, next) => {
    req.cookies = {};
    const cookieHeader = req.headers.cookie;
    if (cookieHeader) {
        cookieHeader.split(';').forEach(c => {
            const parts = c.split('=');
            if (parts.length >= 2) {
                req.cookies[parts[0].trim()] = decodeURIComponent(parts.slice(1).join('=').trim());
            }
        });
    }
    next();
});

app.use((req, res, next) => {
    // High-Security Headers (Req 16)
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Download-Options', 'noopen');
    res.setHeader('Origin-Agent-Cluster', '?1');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

    // Content Security Policy (Anti-XSS, anti-clickjacking & injection protection)
    res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; " +
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.tailwindcss.com https://accounts.google.com https://apis.google.com https://cdn.jsdelivr.net; " +
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdn.tailwindcss.com https://accounts.google.com; " +
        "font-src 'self' https://fonts.gstatic.com data:; " +
        "img-src 'self' data: blob: https:; " +
        "connect-src 'self' https: wss:; " +
        "frame-src 'self' https://accounts.google.com; " +
        "frame-ancestors 'self'; " +
        "base-uri 'self'; " +
        "form-action 'self' https://accounts.google.com;"
    );

    if (process.env.NODE_ENV === 'production' || req.secure) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }

    // High-Resolution Response Time Measurement
    const start = process.hrtime();
    const origWriteHead = res.writeHead;
    res.writeHead = function (...args) {
        const diff = process.hrtime(start);
        const timeInMs = (diff[0] * 1e3 + diff[1] * 1e-6).toFixed(2);
        res.setHeader('X-Response-Time', `${timeInMs}ms`);
        return origWriteHead.apply(this, args);
    };

    next();
});

// Middleware: Compression (Skip on Vercel — Edge Network compresses responses at 0 CPU cost)
if (!isServerlessRuntime()) {
    const compression = require('compression');
    app.use(compression({
        level: 6,
        threshold: 512, // compress responses above 512 bytes for faster mobile loading
        filter: (req, res) => {
            if (req.headers['x-no-compression']) return false;
            return compression.filter(req, res);
        }
    }));
}

const isProductionRuntime = (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production'
);

// Strict CORS: Allow recognized production origins (local dev origins disabled in production)
const allowedOrigins = [
    process.env.APP_URL,
    process.env.PUBLIC_APP_URL,
    ...(!isProductionRuntime ? [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:5173'
    ] : []),
    'https://lpuquick.vercel.app',
    'https://lpuquick.in',
    'https://www.lpuquick.in'
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.some(o => origin === o)) {
            return callback(null, true);
        }
        try {
            const originHostname = new URL(origin).hostname.toLowerCase();
            if (isAllowedDeploymentHost(originHostname)) {
                return callback(null, true);
            }
        } catch (e) { }
        if (!isProductionRuntime && /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/.test(origin)) {
            return callback(null, true);
        }
        callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-token', 'x-admin-key', 'x-partner-token', 'x-customer-token', 'x-user-id', 'x-user-phone', 'x-hostel-id', 'x-gateway-signature', 'x-gateway-event', 'x-signature', 'x-event', 'x-event-id', 'x-idempotency-key', 'x-sandbox-token', 'x-financial-token']
}));

// CSRF Protection Middleware for state-changing requests (Req 11)
app.use((req, res, next) => {
    const isMutation = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method);
    if (!isMutation) return next();

        // Explicit payment webhooks with HMAC signature verification are exempt from Origin/Referer checks
        const exactWebhookPaths = new Set(['/api/payments/sandbox/webhook', '/api/payments/youpi/webhook']);
        if (exactWebhookPaths.has(req.path)) {
            return next();
        }
        if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') {
            console.warn(`[SECURITY AUDIT] CSRF_BLOCKED: sec-fetch-site=cross-site on ${req.method} ${req.path}`);
            return res.status(403).json({ error: 'Cross-site request blocked.', code: 'FORBIDDEN_CSRF' });
        }

        const origin = req.headers.origin;
        const referer = req.headers.referer;

        if (origin) {
            let originHost = '';
            let originHostname = '';
            try {
                const u = new URL(origin);
                originHost = u.host;
                originHostname = u.hostname.toLowerCase();
            } catch (e) {
                return res.status(403).json({ error: 'Invalid origin header', code: 'FORBIDDEN_CSRF' });
            }

            const isAllowedOrigin = allowedOrigins.some(o => {
                try { return new URL(o).host === originHost; } catch { return false; }
            }) || isAllowedDeploymentHost(originHostname) ||
                (!isProductionRuntime && /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/.test(originHost));

            if (!isAllowedOrigin && originHost !== req.headers.host) {
                console.warn(`[SECURITY AUDIT] CSRF_BLOCKED: Origin ${origin} does not match host ${req.headers.host} on ${req.method} ${req.path}`);
                return res.status(403).json({ error: 'Cross-site request blocked.', code: 'FORBIDDEN_CSRF' });
            }
        } else if (referer) {
            let refererHost = '';
            let refererHostname = '';
            try {
                const u = new URL(referer);
                refererHost = u.host;
                refererHostname = u.hostname.toLowerCase();
            } catch (e) {
                return res.status(403).json({ error: 'Invalid referer header', code: 'FORBIDDEN_CSRF' });
            }

            const isAllowedReferer = allowedOrigins.some(o => {
                try { return new URL(o).host === refererHost; } catch { return false; }
            }) || isAllowedDeploymentHost(refererHostname) ||
                (!isProductionRuntime && /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/.test(refererHost));

            if (!isAllowedReferer && refererHost !== req.headers.host) {
                console.warn(`[SECURITY AUDIT] CSRF_BLOCKED: Referer ${referer} does not match host ${req.headers.host} on ${req.method} ${req.path}`);
                return res.status(403).json({ error: 'Cross-site request blocked.', code: 'FORBIDDEN_CSRF' });
            }
        }

        next();
    });

app.use(express.json({
    limit: '10mb',
    verify: (req, res, buf) => {
        req.rawBody = buf;
    }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Input Sanitization & Anti-Injection Guard (SEC-08 + Anti-Prototype Pollution)
function sanitizeInput(data) {
    if (!data || typeof data !== 'object') return;
    for (const key of Object.keys(data)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
            delete data[key];
            continue;
        }
        if (typeof data[key] === 'string') {
            data[key] = data[key]
                .replace(/\0/g, '')
                .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
                .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '')
                .replace(/<\s*(?:iframe|object|embed|applet|meta|link|style|svg)\b[^>]*>/gi, '')
                .replace(/\bon\w+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]*)/gi, '')
                .replace(/(?:(?:javascript|vbscript)\s*:|data\s*:\s*text\/html\b)[^"'\s]*/gi, '');
        } else if (typeof data[key] === 'object' && data[key] !== null) {
            sanitizeInput(data[key]);
        }
    }
}

app.use((req, res, next) => {
    if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) sanitizeInput(req.body);
    if (req.query && typeof req.query === 'object' && Object.keys(req.query).length > 0) sanitizeInput(req.query);
    next();
});

const ipBlockService = require('./services/ipBlockService');
const { auditMiddleware } = require('./middleware/auditLogger');

// IP Blacklist Enforcement Guard: If IP is blocked, return custom message (or blank if empty)
app.use((req, res, next) => {
    const clientIp = ipBlockService.extractClientIp(req);
    const blockInfo = ipBlockService.isBlocked(clientIp);
    if (blockInfo && blockInfo.blocked) {
        const customMsg = blockInfo.message !== undefined && blockInfo.message !== null ? String(blockInfo.message) : '';
        return res.status(403).type('text/plain').send(customMsg);
    }
    next();
});

// Full Audit Logging Middleware
app.use(auditMiddleware);

const { apiSecurityShield, record404AttackProbe } = require('./middleware/securityShield');
app.use(apiSecurityShield);

const { createSandboxPreviewIsolationMiddleware } = require('./middleware/sandboxPreviewIsolation');
app.use(createSandboxPreviewIsolationMiddleware());

// Static files (Client and Admin portals) with ETag and Cache-Control headers
const staticOptions = {
    maxAge: '1d',
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html') || filePath.match(/\.(css|js)$/)) {
            // HTML, JS, and CSS files revalidate immediately for SPA code updates
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        } else if (filePath.match(/\.(png|jpg|jpeg|svg|webp|woff2?)$/)) {
            // Static media assets cached with stale revalidation
            res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
        }
    }
};

// Security block for internal review / unauthenticated admin simulator files before static middleware
app.get(['/changes_review.html', '/public/changes_review.html', '/client/changes_review.html'], (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return res.status(404).json({ success: false, error: 'Not found', code: 'NOT_FOUND' });
});

async function handleAdminPreviewRoute(req, res) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const { verifyAdminToken, staffUserCache, syncSessionRevocationEpoch } = require('./middleware/adminAuth');
    const tokenRevocationService = require('./services/tokenRevocationService');
    const supabaseDb = require('./db/supabaseDb');
    const rawTok = req.cookies?.lpuquick_admin_token || req.headers['authorization'] || req.headers['x-admin-token'] || req.headers['x-admin-key'] || '';
    if (typeof syncSessionRevocationEpoch === 'function') {
        await syncSessionRevocationEpoch().catch(() => { });
    }
    const verified = rawTok ? verifyAdminToken(rawTok) : null;
    if (!verified || !verified.sub) {
        return res.redirect('/admin/');
    }
    if (verified.jti && await tokenRevocationService.isTokenRevoked(verified.jti)) {
        return res.redirect('/admin/');
    }
    let user = null;
    let dbLookupSucceeded = false;
    try {
        user = await supabaseDb.users.getUserById(verified.sub);
        dbLookupSucceeded = true;
    } catch { }
    if (!user && !dbLookupSucceeded && !isProductionRuntime && !process.env.VERCEL) {
        const cached = staffUserCache?.get(verified.sub);
        if (cached && (Date.now() - (cached.cachedAt || 0) < 30 * 60 * 1000)) {
            user = cached.user;
        }
    }
    if (!user || (user.account_status && user.account_status !== 'ACTIVE') || (user.role !== 'admin' && user.role !== 'owner' && !user.is_owner)) {
        return res.redirect('/admin/');
    }
    const privatePreviewPath = path.join(__dirname, 'views', 'admin-preview.html');
    return res.sendFile(privatePreviewPath);
}

        app.get(['/admin-preview', '/admin-preview.html', '/admin_preview.html', '/public/admin-preview.html', '/public/admin_preview.html', '/admin/admin-preview.html', '/admin/preview.html', '/ad-new/admin-preview.html', '/ad-new/preview.html', '/client/admin-preview.html', '/client/admin_preview.html', '/admin/preview', '/preview-admin', '/mobile-admin', '/ad-new-preview', '/ad-new/preview', '/ad-new_preview'], handleAdminPreviewRoute);

        app.use('/uploads', express.static(path.join(__dirname, '..', 'public', 'uploads'), staticOptions));
        app.use('/uploads', express.static(path.join(__dirname, '..', 'client', 'uploads'), staticOptions));
        app.use(['/ad-new', '/admin'], express.static(path.join(__dirname, '..', 'admin'), staticOptions));
        app.use('/partner', express.static(path.join(__dirname, '..', 'public', 'partner'), staticOptions));
        app.use(express.static(path.join(__dirname, '..', 'client'), staticOptions));
        app.use(express.static(path.join(__dirname, '..', 'public'), staticOptions));

        // API Routes (All backed 100% by Supabase Cloud)
        // Health Check & Supabase Keep-Alive Endpoint (100% Free Monitoring)
        app.get('/api/health', async (req, res) => {
            try {
                const client = getSupabaseClient();
                let dbOk = false;
                if (client) {
                    const { error } = await client.from('app_availability').select('id').limit(1);
                    dbOk = !error;
                }
                res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=60');
                res.json({
                    status: 'healthy',
                    platform: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
                    environment: String(process.env.PAYMENT_ENVIRONMENT || 'production').toLowerCase(),
                    onlinePaymentsEnabled: String(process.env.ONLINE_PAYMENTS_ENABLED || 'false').toLowerCase() === 'true',
                    database: dbOk ? 'connected' : 'standby',
                    uptime: Math.round(process.uptime()),
                    timestamp: new Date().toISOString()
                });
            } catch (e) {
                res.status(200).json({ status: 'healthy', database: 'standby' });
            }
        });

        // Public Realtime Configuration for Supabase Channel Subscriptions (never returns service_role key)
        function isSafePublicAnonKey(rawKey) {
            const key = String(rawKey || '').trim();
            if (!key || key.startsWith('sb_secret_')) return false;
            if (key.startsWith('eyJ')) {
                try {
                    const parts = key.split('.');
                    if (parts.length === 3) {
                        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
                        if (String(payload?.role || '').toLowerCase() === 'service_role') {
                            return false;
                        }
                    }
                } catch {
                    return false;
                }
            }
            return true;
        }

        app.get('/api/realtime/config', (req, res) => {
            res.setHeader('Cache-Control', 'public, max-age=3600');
            const anonKey = String(process.env.SUPABASE_ANON_KEY || '').trim();
            const safeAnonKey = isSafePublicAnonKey(anonKey) ? anonKey : '';
            res.json({
                supabaseUrl: process.env.SUPABASE_URL || '',
                supabaseAnonKey: safeAnonKey
            });
        });

        app.use(['/api/auth', '/api/cart', '/api/checkout', '/api/orders', '/api/payments', '/api/admin', '/api/partner', '/api/notifications', '/api/backup', '/api/financial', '/api/security', '/api/food', '/api/order-mode/analytics'], (req, res, next) => {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
            res.setHeader('Pragma', 'no-cache');
            next();
        });

        app.use('/api/auth', require('./routes/auth'));
        app.use('/api/admin', require('./routes/admin'));
        app.use('/api/admin/broadcast-notifications', require('./routes/broadcastNotifications'));
        app.use('/api/admin/hostel-groups', require('./routes/hostelGroups'));
        app.use('/api/admin/backup', require('./routes/backup'));
        app.use('/api/admin/financial', require('./routes/financial'));
        app.use('/api/admin/partners', require('./routes/partnerAdmin'));
        app.use('/api/partner', require('./routes/partnerPortal'));
        app.use('/api/order-mode', require('./routes/orderMode'));
        app.use('/api/client/status', require('./routes/client-status'));
        app.use('/api/home', require('./routes/home'));
        app.get('/api/banners', (req, res) => res.redirect('/api/home/banners'));
        app.use('/api/search', require('./routes/search'));
        app.use('/api/flow-assist', require('./routes/flowassist'));
        app.use('/api/cart', require('./routes/cart'));
        app.use('/api/checkout', require('./routes/checkout'));
        app.use('/api/payments', require('./routes/payments'));
        app.use('/api/orders', require('./routes/orders'));
        app.use('/api/categories', require('./routes/categories'));
        app.use('/api/products', require('./routes/products'));
        app.use('/api/hostels', require('./routes/hostels'));
        app.use('/api/admin/sync', require('./routes/sync'));
        app.use('/api/notifications', require('./routes/notifications'));
        app.use('/api/food', require('./routes/food'));
        app.get(['/food', '/cook'], (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'food.html')));

        // Native Android APK Download Endpoints
        app.get(['/download/apk', '/download/LPUQuick.apk', '/downloads/LPUQuick.apk', '/api/app/download-apk', '/api/download/apk', '/api/download/LPUQuick.apk'], (req, res) => {
            const fs = require('fs');
            const localApkPath = path.join(__dirname, '..', 'public', 'downloads', 'LPUQuick.apk');
            const clientApkPath = path.join(__dirname, '..', 'client', 'downloads', 'LPUQuick.apk');
            const rootApkPath = path.join(__dirname, '..', 'public', 'LPUQuick.apk');
            const targetApk = fs.existsSync(localApkPath) ? localApkPath : (fs.existsSync(clientApkPath) ? clientApkPath : (fs.existsSync(rootApkPath) ? rootApkPath : null));

            if (targetApk) {
                res.setHeader('Content-Type', 'application/vnd.android.package-archive');
                res.setHeader('Content-Disposition', 'attachment; filename="LPUQuick.apk"');
                return res.sendFile(targetApk);
            }

            // Direct fallback to GitHub Release download URL
            return res.redirect('https://github.com/Nivas67/LPUQuick/releases/latest/download/LPUQuick.apk');
        });

        // Dedicated 404 Shield for all unhandled /api/* endpoints
        // Returns ultra-light JSON (<60 bytes), caches 404 at edge CDN, and records 404 probe against attacker IP
        app.all('/api/*', (req, res) => {
            record404AttackProbe(req);
            res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
            res.status(404).json({
                success: false,
                error: 'API endpoint not found',
                code: 'NOT_FOUND'
            });
        });

        // Mobile phone simulator for Customer Storefront
        app.get(['/mobile', '/mobile-preview', '/phone', '/preview'], (req, res) => {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('X-Robots-Tag', 'noindex, nofollow');
            res.sendFile(path.join(__dirname, '..', 'public', 'mobile-preview.html'));
        });

        // Admin preview routes are enforced pre-static above in handleAdminPreviewRoute

        // Partner portal route
        app.get(['/partner', '/partner/*'], (req, res) => {
            res.sendFile(path.join(__dirname, '..', 'public', 'partner', 'index.html'));
        });

        // Admin portal route
        app.get(['/ad-new', '/ad-new/*', '/admin', '/admin/*'], (req, res) => {
            res.sendFile(path.join(__dirname, '..', 'admin', 'index.html'));
        });

        // Client Storefront SPA fallback (Non-API requests only)
        app.get('*', (req, res) => {
            res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
        });

        // Global Error Handler — catches unhandled exceptions and returns sanitized JSON
        // eslint-disable-next-line no-unused-vars
        app.use((err, req, res, next) => {
            if (err && err.type === 'entity.parse.failed') {
                return res.status(400).json({
                    success: false,
                    error: 'Malformed JSON payload.',
                    code: 'MALFORMED_PAYLOAD'
                });
            }
            console.error('[Unhandled Error]:', err.message);
            res.status(err.status || 500).json({
                success: false,
                error: 'An unexpected error occurred. Please try again.',
                code: 'INTERNAL_ERROR'
            });
        });

        module.exports = app;

