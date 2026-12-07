const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const supabaseDb = require('../db/supabaseDb');
const _supabaseMod = require('../supabase');
const getSupabaseClient = (...args) => _supabaseMod.getSupabaseClient(...args);
const { generateAdminToken, verifyAdminToken, resolveAdminRoles, staffUserCache, KNOWN_STAFF_FALLBACKS } = require('../middleware/adminAuth');
const requireAdmin = require('../middleware/adminAuth');
const {
    checkLoginRateLimit,
    recordFailedLogin,
    recordSuccessfulLogin,
    checkLoginRateLimitPersistent,
    recordFailedLoginPersistent,
    recordSuccessfulLoginPersistent,
    hashPassword,
    verifyPassword
} = require('../services/securityService');
const ipBlockService = require('../services/ipBlockService');
const {
    issueCustomerSessionToken,
    verifyCustomerToken,
    setCustomerSessionCookie,
    clearCustomerSessionCookie,
    resolveRequestActor,
    isOwnerMatch
} = require('../services/customerAuth');
const tokenRevocationService = require('../services/tokenRevocationService');
const totpService = require('../services/totpService');
const QRCode = require('qrcode');

function buildCustomerUserPayload(user, { isBlocked = false, blockReason = null, blockedAt = null, picture = '' } = {}) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        picture: picture || '',
        role: user.role || 'student',
        account_status: isBlocked ? 'BLOCKED' : 'ACTIVE',
        block_reason: isBlocked ? blockReason : null,
        blocked_at: blockedAt
    };
}

async function resolveUserBlacklistStatus(user) {
    let isBlocked = user?.account_status === 'BLOCKED';
    let blockReason = user?.block_reason || (isBlocked ? 'Fake Orders' : null);
    let blockedAt = user?.blocked_at || null;
    try {
        const blacklistCheck = await supabaseDb.blacklist.isUserBlacklisted(user.id);
        if (blacklistCheck?.isBlacklisted) {
            isBlocked = true;
            blockReason = user?.block_reason || blacklistCheck.reason || 'Fake Orders';
            blockedAt = user?.blocked_at || blacklistCheck.blocked_at || null;
        }
    } catch { }
    return { isBlocked, blockReason, blockedAt };
}

function sendAuthenticatedCustomerSession(res, req, user, opts = {}) {
    const token = issueCustomerSessionToken(user);
    if (token) {
        setCustomerSessionCookie(res, req, token);
    }
    return res.json({
        success: true,
        ...(token ? { token } : {}),
        user: buildCustomerUserPayload(user, opts),
        ...(opts.message ? { message: opts.message } : {})
    });
}

// POST /api/auth/signup (Explicit student account registration)
router.post('/signup', async (req, res) => {
    const { name, email, password, phone } = req.body;
    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'Valid email and password are required' });
    }
    if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    const trimmedEmail = email.trim().toLowerCase();
    const clientIp = (typeof ipBlockService?.extractClientIp === 'function' ? ipBlockService.extractClientIp(req) : null) || req.ip || '127.0.0.1';
    const rateCheck = await checkLoginRateLimitPersistent(trimmedEmail, clientIp);
    if (rateCheck.locked) {
        return res.status(429).json({
            success: false,
            code: 'LOGIN_RATE_LIMITED',
            error: rateCheck.error,
            retry_after: rateCheck.remainingSeconds
        });
    }

    try {
        const existing = await supabaseDb.users.getByIdentifier(trimmedEmail);
        if (existing) {
            return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        }

        const id = `user_${uuidv4().slice(0, 8)}`;
        const rawName = (typeof name === 'string' && name.trim()) ? name.trim() : trimmedEmail.split('@')[0].replace(/[._]/g, ' ');
        const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1) || 'LPU Student';
        const cleanPhone = phone ? String(phone).replace(/\D/g, '').slice(-10) : null;
        if (cleanPhone && cleanPhone.length === 10) {
            const phoneOwner = await supabaseDb.users.getByIdentifier(cleanPhone).catch(() => null);
            if (phoneOwner) {
                return res.status(409).json({ error: 'This mobile number is already linked to another account. Please use OTP verification or sign in.' });
            }
        }

        const user = await supabaseDb.users.createUser({
            id,
            name: displayName,
            email: trimmedEmail,
            phone: cleanPhone && cleanPhone.length === 10 ? cleanPhone : null,
            password_hash: hashPassword(password),
            role: 'student'
        });

        await recordSuccessfulLoginPersistent(trimmedEmail, clientIp);
        return sendAuthenticatedCustomerSession(res, req, user, { message: 'Welcome to LPUQuick!' });
    } catch (err) {
        console.error('[Customer Signup Error]:', err.message);
        return res.status(500).json({ error: 'Could not create account. Please try again.' });
    }
});

// POST /api/auth/signin (Strict verified email/password login — no auto-create on typo)
router.post('/signin', async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Please enter your email and password' });
    }

    const trimmedEmail = email.trim().toLowerCase();
    const clientIp = (typeof ipBlockService?.extractClientIp === 'function' ? ipBlockService.extractClientIp(req) : null) || req.ip || '127.0.0.1';

    // 1. Rate limiting check: 5 attempts -> 15 min lock (persistent across serverless invocations)
    const rateCheck = await checkLoginRateLimitPersistent(trimmedEmail, clientIp);
    if (rateCheck.locked) {
        return res.status(429).json({
            success: false,
            code: 'LOGIN_RATE_LIMITED',
            error: rateCheck.error,
            retry_after: rateCheck.remainingSeconds
        });
    }

    try {
        let user = await supabaseDb.users.getByIdentifier(trimmedEmail);

        if (!user) {
            await recordFailedLoginPersistent(trimmedEmail, clientIp);
            return res.status(401).json({ error: 'Invalid email or password. Please check and try again.' });
        }

        // Disallow password sign-in for Google-registered accounts (generic response to avoid enumeration)
        if (user.password_hash === 'google_oauth') {
            await recordFailedLoginPersistent(trimmedEmail, clientIp);
            return res.status(401).json({ error: 'Invalid email or password. Please check and try again.' });
        }

        // Verify password strictly using Bcrypt / salted PBKDF2 (legacy hash_ and plaintext disabled post-incident)
        const verifyRes = verifyPassword(password, user.password_hash, { allowLegacyPlaintext: false });
        if (!verifyRes.isValid) {
            await recordFailedLoginPersistent(trimmedEmail, clientIp);
            return res.status(401).json({ error: 'Invalid email or password. Please check and try again.' });
        }

        if (user.account_status === 'DISABLED') {
            return res.status(403).json({
                success: false,
                code: 'ACCOUNT_DISABLED',
                error: 'Your account has been disabled. Please contact support.'
            });
        }

        if (user.role === 'admin' || user.role === 'owner' || user.is_owner) {
            return res.status(403).json({
                success: false,
                code: 'ADMIN_MFA_REQUIRED',
                error: 'Staff and administrator accounts must sign in through the verified Admin Portal.'
            });
        }

        // Login successful: reset rate limit tracking
        await recordSuccessfulLoginPersistent(trimmedEmail, clientIp);

        // Seamless auto-upgrade of legacy password hash to Bcrypt
        if (verifyRes.needsUpgrade) {
            try {
                const supabase = getSupabaseClient();
                if (supabase) {
                    const newHash = hashPassword(password);
                    supabase.from('users').update({ password_hash: newHash }).eq('id', user.id).then(() => { });
                }
            } catch (e) { }
        }

        const bl = await resolveUserBlacklistStatus(user);

        // Record active customer login timestamp
        supabaseDb.users.recordCustomerLogin(user.id).catch(() => { });

        return sendAuthenticatedCustomerSession(res, req, user, bl);
    } catch (err) {
        res.status(500).json({ error: 'An error occurred during sign in. Please try again.' });
    }
});

const nodeCrypto = require('crypto');

const ALLOWED_GOOGLE_REDIRECT_HOSTS = new Set([
    'www.lpuquick.in',
    'lpuquick.in'
]);

function getCanonicalAppOrigin(req) {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    const hostNoPort = rawHost.split(':')[0];
    if (ALLOWED_GOOGLE_REDIRECT_HOSTS.has(hostNoPort)) {
        return `https://${rawHost}`;
    }
    if (process.env.NODE_ENV !== 'production' && (hostNoPort === 'localhost' || hostNoPort === '127.0.0.1')) {
        return `${req.protocol || 'http'}://${rawHost}`;
    }
    return 'https://www.lpuquick.in';
}

function isAllowedGoogleRedirectUri(uri) {
    if (!uri || typeof uri !== 'string') return false;
    try {
        const parsed = new URL(uri);
        const host = parsed.hostname.toLowerCase();
        const isProdHost = ALLOWED_GOOGLE_REDIRECT_HOSTS.has(host) && parsed.protocol === 'https:';
        const isDevHost = process.env.NODE_ENV !== 'production' && (host === 'localhost' || host === '127.0.0.1');
        if (!isProdHost && !isDevHost) return false;
        const cleanPath = parsed.pathname || '/';
        return cleanPath === '/' || cleanPath === '/auth/callback' || cleanPath === '/api/auth/google/callback';
    } catch (_) {
        return false;
    }
}

function getOAuthStateSecret() {
    return String(process.env.JWT_SECRET || process.env.CUSTOMER_SESSION_SECRET || '').trim();
}

function signOAuthState(nonce) {
    const secret = getOAuthStateSecret();
    if (!secret) return null;
    const sig = nodeCrypto.createHmac('sha256', secret).update(nonce).digest('hex');
    return `${nonce}.${sig}`;
}

function verifySignedOAuthState(stateToken, expectedCookieValue) {
    const secret = getOAuthStateSecret();
    if (!secret || !stateToken || !expectedCookieValue || stateToken !== expectedCookieValue) return false;
    const parts = String(stateToken).split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
    const expectedSig = nodeCrypto.createHmac('sha256', secret).update(parts[0]).digest('hex');
    const sigBuf = Buffer.from(parts[1]);
    const expBuf = Buffer.from(expectedSig);
    return sigBuf.length === expBuf.length && nodeCrypto.timingSafeEqual(sigBuf, expBuf);
}

function parseCookieHeader(req, name) {
    const header = String(req.headers.cookie || '');
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        if (part.slice(0, idx).trim() === name) {
            return decodeURIComponent(part.slice(idx + 1).trim());
        }
    }
    return '';
}

async function exchangeGoogleAuthCode(code, redirectUri) {
    const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
    const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
        throw new Error('Google OAuth code exchange is not configured on the server.');
    }
    if (!isAllowedGoogleRedirectUri(redirectUri)) {
        throw new Error('Invalid OAuth redirect URI.');
    }
    const bodyParams = new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
    });
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: bodyParams.toString()
    });
    const tokenJson = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || (!tokenJson.id_token && !tokenJson.access_token)) {
        const errMsg = tokenJson.error_description || tokenJson.error || 'Google authorization code exchange failed';
        throw new Error(errMsg);
    }
    return {
        credential: tokenJson.id_token || null,
        access_token: tokenJson.access_token || null
    };
}

// GET /api/auth/google/redirect-config
router.get('/google/redirect-config', (req, res) => {
    const enabled = Boolean(
        process.env.GOOGLE_CLIENT_ID &&
        process.env.GOOGLE_CLIENT_SECRET &&
        process.env.GOOGLE_REDIRECT_AUTH_ENABLED === 'true'
    );
    res.json({
        enabled,
        callbackPath: '/api/auth/google/callback'
    });
});

// GET /api/auth/google/start (Optional redirect-mode OAuth entrypoint for WebViews / popup-blocked contexts)
router.get('/google/start', (req, res) => {
    const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
    if (!clientId || !process.env.GOOGLE_CLIENT_SECRET || !getOAuthStateSecret()) {
        return res.redirect('/#/signin?auth_error=' + encodeURIComponent('Google redirect sign-in is not configured.'));
    }
    const nonce = nodeCrypto.randomBytes(16).toString('hex');
    const signedState = signOAuthState(nonce);
    const origin = getCanonicalAppOrigin(req);
    const redirectUri = `${origin}/api/auth/google/callback`;

    res.setHeader('Set-Cookie', `lpuquick_oauth_state=${encodeURIComponent(signedState)}; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=600${origin.startsWith('https://') ? '; Secure' : ''}`);
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'email profile openid');
    authUrl.searchParams.set('prompt', 'select_account');
    authUrl.searchParams.set('state', signedState);
    return res.redirect(302, authUrl.toString());
});

// GET /api/auth/google/callback (Verifies state & forwards validated single-use handoff or sanitized error to SPA)
router.get('/google/callback', (req, res) => {
    const { code, state, error, error_description } = req.query || {};
    res.setHeader('Set-Cookie', 'lpuquick_oauth_state=; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=0');

    if (error) {
        const msg = String(error_description || error || 'Google sign-in was cancelled.');
        return res.redirect(302, `/#/signin?auth_error=${encodeURIComponent(msg.slice(0, 160))}`);
    }
    const cookieState = parseCookieHeader(req, 'lpuquick_oauth_state');
    if (!code || !verifySignedOAuthState(state, cookieState)) {
        return res.redirect(302, `/#/signin?auth_error=${encodeURIComponent('Google sign-in state verification failed. Please try again.')}`);
    }
    return res.redirect(302, `/#/auth/callback?code=${encodeURIComponent(String(code))}&state_ok=1`);
});

// POST /api/auth/google (Exchange authorization code cleanly into verified credential/access_token before verification)
router.post('/google', async (req, res, next) => {
    try {
        if (req.body && req.body.code && !req.body.credential && !req.body.access_token) {
            const origin = getCanonicalAppOrigin(req);
            const fallbackRedirect = `${origin}/api/auth/google/callback`;
            const requestedRedirect = typeof req.body.redirect_uri === 'string' && req.body.redirect_uri.trim()
                ? req.body.redirect_uri.trim()
                : fallbackRedirect;
            const tokens = await exchangeGoogleAuthCode(req.body.code, requestedRedirect);
            if (tokens.credential) req.body.credential = tokens.credential;
            if (tokens.access_token) req.body.access_token = tokens.access_token;
        }
        return next();
    } catch (err) {
        console.warn('[Google Code Exchange Warning]:', err.message);
        return res.status(401).json({ error: 'Could not complete Google authorization.' });
    }
});

// POST /api/auth/google
router.post('/google', async (req, res) => {
    try {
        let email = '';
        let name = '';
        let picture = '';
        const allowedClientIds = new Set([
            ...String(process.env.GOOGLE_CLIENT_ID || '')
                .split(',')
                .map(s => s.trim().replace(/^['"]|['"]$/g, ''))
                .filter(Boolean),
            '632433440395-4ph6ghe311niied8h423ki98slbse8d2.apps.googleusercontent.com',
            '632433440395-jfth2leon5m6hntvgq217fkdnm2ch2ga.apps.googleusercontent.com'
        ]);
        const isAllowedAud = (...candidates) => candidates.some(c => c && allowedClientIds.has(String(c).trim()));

        // 1. Verify via Google ID Token (credential) server-side; never fall back to unverified JWT decoding
        if (req.body.credential && typeof req.body.credential === 'string') {
            try {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 10000);
                const tokenRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(req.body.credential)}`, {
                    signal: controller.signal
                });
                clearTimeout(timeout);
                if (tokenRes.ok) {
                    const tokenData = await tokenRes.json();
                    const audienceOk = isAllowedAud(tokenData.aud, tokenData.azp, tokenData.issued_to, tokenData.audience);
                    if (tokenData && tokenData.email && audienceOk && (tokenData.email_verified === 'true' || tokenData.email_verified === true)) {
                        email = tokenData.email;
                        name = tokenData.name || tokenData.given_name || '';
                        picture = tokenData.picture || '';
                    } else if (tokenData) {
                        console.warn(`[Google ID Token Rejected] audMatched=${audienceOk} emailVerified=${Boolean(tokenData.email_verified)}`);
                    }
                } else {
                    console.warn(`[Google ID Token HTTP ${tokenRes.status}]`);
                }
            } catch (netErr) {
                console.warn('[Server Google Tokeninfo Fetch Warning]:', netErr.message);
            }
        }

        // 2. Verify via Google access_token (verify tokeninfo audience matches LPUQuick Google OAuth app in parallel with userinfo)
        if (!email && req.body.access_token && typeof req.body.access_token === 'string') {
            try {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 10000);
                const [tokenInfoRes, userInfoRes] = await Promise.all([
                    fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(req.body.access_token)}`, {
                        signal: controller.signal
                    }),
                    fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                        headers: { Authorization: `Bearer ${req.body.access_token}` },
                        signal: controller.signal
                    })
                ]);
                clearTimeout(timeout);
                const tokenInfo = tokenInfoRes.ok ? await tokenInfoRes.json() : null;
                const audienceOk = Boolean(tokenInfo && isAllowedAud(tokenInfo.aud, tokenInfo.azp, tokenInfo.issued_to, tokenInfo.audience));
                if (audienceOk) {
                    if (userInfoRes.ok) {
                        const profile = await userInfoRes.json();
                        if (profile && profile.email && (profile.email_verified === true || profile.email_verified === 'true')) {
                            email = profile.email;
                            name = profile.name || profile.given_name || '';
                            picture = profile.picture || '';
                        }
                    } else if (tokenInfo.email && (tokenInfo.email_verified === true || tokenInfo.email_verified === 'true')) {
                        email = tokenInfo.email;
                    }
                } else {
                    console.warn(`[Google Access Token Rejected] tokenInfoStatus=${tokenInfoRes.status} userInfoStatus=${userInfoRes.status} audMatched=${audienceOk}`);
                }
            } catch (fetchErr) {
                console.warn('[Server Google Userinfo Fetch Warning]:', fetchErr.message);
            }
        }

        // Reject request if no valid token was verified (Never trust unauthenticated req.body.email)
        if (!email) {
            return res.status(401).json({ error: 'Valid and verified Google Authentication token required' });
        }

        const trimmedEmail = String(email).trim().toLowerCase();

        let user = await supabaseDb.users.getByIdentifier(trimmedEmail);

        if (!user) {
            // Auto-register new verified student via Google OAuth
            const id = `user_${uuidv4().slice(0, 8)}`;
            const rawName = name || trimmedEmail.split('@')[0].replace(/[._]/g, ' ');
            const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1) || 'LPU Student';

            user = await supabaseDb.users.createUser({
                id,
                name: displayName,
                email: trimmedEmail,
                phone: null,
                password_hash: 'google_oauth',
                role: 'student'
            });
        } else if (name && name.length > 1) {
            // Update name if existing user record has generic name
            const currentName = user.name || '';
            const isGeneric = !currentName ||
                currentName.toLowerCase().startsWith('user_') ||
                currentName === 'Student' ||
                currentName === 'Customer' ||
                currentName === 'LPU Student';
            if (isGeneric) {
                try {
                    const supabase = getSupabaseClient();
                    if (supabase) {
                        await supabase.from('users').update({ name }).eq('id', user.id);
                        user.name = name;
                    }
                } catch (nErr) { }
            }
        }

        if (user && user.account_status === 'DISABLED') {
            return res.status(403).json({
                success: false,
                code: 'ACCOUNT_DISABLED',
                error: 'Your account has been disabled. Please contact support.'
            });
        }

        // Record active customer login timestamp
        if (user && user.id) {
            supabaseDb.users.recordCustomerLogin(user.id).catch(() => { });
        }

        const bl = await resolveUserBlacklistStatus(user);
        return sendAuthenticatedCustomerSession(res, req, user, { ...bl, picture });
    } catch (err) {
        console.error('[Google Auth Error]:', err.message);
        return res.status(500).json({ error: 'Authentication failed. Please try signing in again.' });
    }
});

// POST /api/auth/supabase-session (Exchange verified Supabase Auth access_token for server HttpOnly session cookie)
router.post('/supabase-session', async (req, res) => {
    const accessToken = req.body?.access_token || req.headers?.authorization || '';
    const supabase = getSupabaseClient();
    if (!supabase || !supabase.auth || typeof supabase.auth.getUser !== 'function') {
        return res.status(503).json({ success: false, code: 'SUPABASE_NOT_CONFIGURED', error: 'Supabase authentication service unavailable.' });
    }
    const clean = String(accessToken).replace(/^Bearer\s+/i, '').trim();
    if (!clean) {
        return res.status(400).json({ success: false, error: 'access_token is required' });
    }

    try {
        const { data, error } = await supabase.auth.getUser(clean);
        if (error || !data || !data.user || !data.user.email) {
            return res.status(401).json({ success: false, code: 'INVALID_SUPABASE_TOKEN', error: 'Invalid or expired Supabase session.' });
        }
        if ('email_confirmed_at' in data.user && !data.user.email_confirmed_at && !data.user.confirmed_at) {
            return res.status(401).json({ success: false, code: 'EMAIL_NOT_VERIFIED', error: 'Verified email required before creating a session.' });
        }
        const trimmedEmail = String(data.user.email).trim().toLowerCase();
        let user = await supabaseDb.users.getByIdentifier(trimmedEmail);
        if (user && user.account_status === 'DISABLED') {
            return res.status(403).json({ success: false, code: 'ACCOUNT_DISABLED', error: 'Account is disabled.' });
        }
        if (!user) {
            const id = `user_${uuidv4().slice(0, 8)}`;
            const rawName = (data.user.user_metadata?.full_name || trimmedEmail.split('@')[0]).replace(/[._]/g, ' ');
            const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1) || 'LPU Student';
            user = await supabaseDb.users.createUser({
                id,
                name: displayName,
                email: trimmedEmail,
                phone: null,
                password_hash: 'supabase_auth',
                role: 'student'
            });
        }
        const bl = await resolveUserBlacklistStatus(user);
        return sendAuthenticatedCustomerSession(res, req, user, bl);
    } catch (err) {
        console.error('[Supabase Session Error]:', err.message);
        return res.status(500).json({ success: false, error: 'Failed to verify Supabase session.' });
    }
});

// GET /api/auth/session (Authoritative server-side session verification)
router.get('/session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, private');
    try {
        const actor = await resolveRequestActor(req);
        if (!actor.isCustomer && !actor.isAdmin) {
            return res.json({ authenticated: false, user: null });
        }
        const user = await supabaseDb.users.getById(actor.userId);
        if (!user || user.account_status === 'DISABLED') {
            clearCustomerSessionCookie(res, req);
            return res.json({ authenticated: false, user: null });
        }
        const bl = await resolveUserBlacklistStatus(user);
        let refreshedToken = null;
        if (actor.upgradedFromLegacy) {
            refreshedToken = issueCustomerSessionToken(user);
            if (refreshedToken) {
                setCustomerSessionCookie(res, req, refreshedToken);
            }
        }
        return res.json({
            authenticated: true,
            authMethod: actor.authMethod,
            ...(refreshedToken ? { token: refreshedToken } : {}),
            user: buildCustomerUserPayload(user, bl)
        });
    } catch (err) {
        return res.status(500).json({ authenticated: false, user: null });
    }
});

// POST /api/auth/logout (Revokes active admin/customer JWT JTI server-side and clears cookies)
router.post('/logout', async (req, res) => {
    try {
        const candidates = [
            req.headers['authorization'],
            req.headers['x-admin-token'],
            req.headers['x-admin-key'],
            req.headers['x-customer-token'],
            req.cookies?.lpuquick_admin_token,
            req.cookies?.lpuquick_customer_session
        ].filter(Boolean);

        for (const rawTok of candidates) {
            const adm = verifyAdminToken(String(rawTok));
            if (adm && adm.jti) {
                await tokenRevocationService.revokeToken({
                    jti: adm.jti,
                    userId: adm.sub,
                    tokenType: 'admin',
                    expMs: adm.exp
                });
            }
            const cust = verifyCustomerToken(String(rawTok));
            if (cust && cust.jti) {
                await tokenRevocationService.revokeToken({
                    jti: cust.jti,
                    userId: cust.sub,
                    tokenType: 'customer',
                    expMs: (Number(cust.exp) || 0) * 1000
                });
            }
        }
    } catch (e) { }

    clearCustomerSessionCookie(res, req);
    try {
        const isHttps = Boolean(
            process.env.NODE_ENV === 'production' ||
            req.secure ||
            String(req.headers['x-forwarded-proto'] || '').toLowerCase().includes('https')
        );
        res.clearCookie('lpuquick_guest_session', { path: '/', httpOnly: true, sameSite: 'lax', secure: isHttps });
        res.clearCookie('lpuquick_admin_token', { path: '/', httpOnly: true, sameSite: 'strict', secure: isHttps });
        res.clearCookie('lpuquick_partner_token', { path: '/', httpOnly: true, sameSite: 'strict', secure: isHttps });
        res.clearCookie('lpuquick_sbx_session', { path: '/api/payments', httpOnly: true, sameSite: 'lax', secure: isHttps });
    } catch (e) { }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({ success: true, message: 'Signed out cleanly.' });
});

// GET /api/auth/check-status/:userId (Protected check for own blocked account status or admin verification)
router.get('/check-status/:userId', async (req, res) => {
    const { userId } = req.params;
    try {
        const actor = await resolveRequestActor(req);
        if (!actor || (!actor.isAdmin && !actor.isCustomer)) {
            return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to check account status.' });
        }
        if (!isOwnerMatch(actor, userId)) {
            return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Access denied.' });
        }

        const blacklistCheck = await supabaseDb.blacklist.isUserBlacklisted(userId);
        res.json({
            userId,
            isBlocked: blacklistCheck.isBlacklisted,
            account_status: blacklistCheck.isBlacklisted ? 'BLOCKED' : 'ACTIVE',
            reason: blacklistCheck.reason || (blacklistCheck.isBlacklisted ? 'Fake Orders' : null)
        });
    } catch (err) {
        res.status(500).json({ error: 'An error occurred. Please try again.' });
    }
});

// POST /api/auth/update-address (Save campus delivery hostel & room address; verified owner or admin only)
router.post('/update-address', async (req, res) => {
    const { userId, hostel, block, room, phone } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required' });

    const actor = await resolveRequestActor(req);
    if (!actor.isAdmin && !actor.isCustomer) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to update delivery address.' });
    }
    if (!isOwnerMatch(actor, userId)) {
        return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'You cannot modify another user\'s address.' });
    }

    // Check if user is blocked
    const blCheck = await supabaseDb.blacklist.isUserBlacklisted(userId);
    if (blCheck.isBlacklisted) {
        return res.status(403).json({
            success: false,
            code: 'ACCOUNT_BLOCKED',
            error: 'You are blocked due to fake orders.'
        });
    }

    // Mobile number is mandatory for every user
    const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanPhone || cleanPhone.length !== 10) {
        return res.status(400).json({ error: 'Valid 10-digit mobile number is mandatory for hostel room delivery so our runner can contact you.' });
    }

    try {
        const phoneOwner = await supabaseDb.users.getByIdentifier(cleanPhone).catch(() => null);
        if (phoneOwner && phoneOwner.id !== userId) {
            return res.status(409).json({
                success: false,
                code: 'PHONE_IN_USE',
                error: 'This mobile number is linked to another account. Verify via OTP or use your own number.'
            });
        }
        const supabase = getSupabaseClient();
        if (supabase) {
            let meta = {};
            const { data: u } = await supabase.from('users').select('dob, role, phone').eq('id', userId).maybeSingle();
            if (u && ['admin', 'owner', 'partner'].includes(u.role) && !actor.isOwner && actor.userId !== userId) {
                return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Access denied.' });
            }
            if (u?.dob && typeof u.dob === 'string' && u.dob.startsWith('{')) {
                try { meta = JSON.parse(u.dob); } catch (e) { }
            }
            const addressStr = `${hostel || 'BH13'}, ${block || 'Block A'}, Room ${room || ''}`.trim();
            meta.address = addressStr;
            meta.hostel = hostel || meta.hostel || 'BH13';
            meta.block = block || meta.block || 'Block A';
            meta.room = room || meta.room || '';
            if (String(u?.phone || '').replace(/\D/g, '').slice(-10) !== cleanPhone) {
                meta.phone_verified = false;
            }
            const payload = { phone: cleanPhone, dob: JSON.stringify(meta) };
            await supabase.from('users').update(payload).eq('id', userId);
        }
        res.json({ success: true, message: 'Campus delivery address saved successfully' });
    } catch (err) {
        res.status(500).json({ error: 'An error occurred updating your address. Please try again.' });
    }
});

function parseUserDobMeta(user) {
    if (!user?.dob || typeof user.dob !== 'string' || !user.dob.startsWith('{')) return {};
    try { return JSON.parse(user.dob); } catch { return {}; }
}

async function resolveAdminHostelScope(user, isOwner) {
    let assignedHostelId = null;
    let assignedHostels = [];
    if (!isOwner) {
        let explicitHostels = [];
        const parsedDob = parseUserDobMeta(user);
        if (parsedDob.assigned_hostel_id) assignedHostelId = String(parsedDob.assigned_hostel_id).trim().toUpperCase();
        if (Array.isArray(parsedDob.assigned_hostels)) {
            explicitHostels = parsedDob.assigned_hostels.map(h => String(h).trim().toUpperCase()).filter(Boolean);
        }

        if (!assignedHostelId && explicitHostels.length > 0) {
            assignedHostelId = explicitHostels[0];
        }

        let validHostels = [];
        if (explicitHostels.length > 0) {
            validHostels = Array.from(new Set([
                ...(assignedHostelId ? [assignedHostelId] : []),
                ...explicitHostels
            ]));
            if (!assignedHostelId) assignedHostelId = validHostels[0];
        } else if (assignedHostelId) {
            validHostels = [assignedHostelId];
        } else {
            try {
                const hostels = await supabaseDb.hostels.getAll({ includeInactive: true });
                const managed = (hostels || []).filter(h => h.manager_user_id === user.id).map(h => h.id.toUpperCase());
                if (managed.length > 0) {
                    assignedHostelId = managed[0];
                    validHostels = managed;
                }
            } catch (hErr) { }
        }
        assignedHostels = validHostels;
    }
    return { assignedHostelId, assignedHostels };
}

async function finalizeAdminLoginResponse(req, res, user, roles, isOwner, extraAuditMeta = {}) {
    const clientIp = (typeof ipBlockService?.extractClientIp === 'function' ? ipBlockService.extractClientIp(req) : null) || req.ip || '127.0.0.1';
    if (user?.email) {
        await recordSuccessfulLoginPersistent(String(user.email).trim().toLowerCase(), clientIp).catch(() => { });
    }
    if (user?.id) {
        await recordSuccessfulLoginPersistent(`mfa:${user.id}`, clientIp).catch(() => { });
    }
    const { assignedHostelId, assignedHostels } = await resolveAdminHostelScope(user, isOwner);

    try {
        if (supabaseDb.staff && typeof supabaseDb.staff.recordAdminLogin === 'function') {
            supabaseDb.staff.recordAdminLogin(user.id).catch(() => { });
        }
    } catch (rErr) { }

    let token;
    try {
        token = generateAdminToken(user.id, 'admin');
    } catch (secretErr) {
        return res.status(503).json({
            success: false,
            code: 'AUTH_NOT_CONFIGURED',
            error: 'Administrator session signing secret is not configured.'
        });
    }

    try {
        res.cookie('lpuquick_admin_token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production' || req.secure,
            sameSite: 'strict',
            maxAge: 12 * 60 * 60 * 1000
        });
    } catch (cErr) { }

    try {
        if (supabaseDb.audit && typeof supabaseDb.audit.logAction === 'function') {
            await supabaseDb.audit.logAction({
                adminId: user.id,
                action: extraAuditMeta.action || 'ADMIN_LOGIN',
                metadata: {
                    email: user.email,
                    roles,
                    assigned_hostel_id: assignedHostelId,
                    assigned_hostels: assignedHostels,
                    ...extraAuditMeta,
                    timestamp: new Date().toISOString()
                }
            });
        }
    } catch (auditErr) { }

    return res.json({
        success: true,
        token,
        admin: {
            id: user.id,
            name: user.name || 'Administrator',
            email: user.email,
            role: 'admin',
            roles,
            is_owner: isOwner,
            assigned_hostel_id: assignedHostelId,
            assigned_hostels: assignedHostels
        }
    });
}

// POST /api/auth/admin-login (Secure administrator authentication — strictly enforces Bcrypt/PBKDF2 & optional TOTP MFA)
router.post('/admin-login', async (req, res) => {
    const { email, password } = req.body;
    const suppliedMfaCode = req.body?.mfa_code || req.body?.totp || '';

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'Administrator email and password are required' });
    }

    const trimmedEmail = email.trim().toLowerCase();
    const clientIp = (typeof ipBlockService?.extractClientIp === 'function' ? ipBlockService.extractClientIp(req) : null) || req.ip || '127.0.0.1';

    // 1. Rate Limit Check: Limit login attempts. After 5 incorrect attempts, lock for 15 minutes
    const rateCheck = await checkLoginRateLimitPersistent(trimmedEmail, clientIp);
    if (rateCheck.locked) {
        return res.status(429).json({
            success: false,
            code: 'LOGIN_RATE_LIMITED',
            error: rateCheck.error,
            retry_after: rateCheck.remainingSeconds
        });
    }

    try {
        let user = null;
        try {
            user = await supabaseDb.users.getByIdentifier(trimmedEmail);
        } catch (dbErr) {
            console.warn('[Admin Login User Lookup Notice]:', dbErr.message);
        }

        if (!user || (user.role !== 'admin' && user.role !== 'owner')) {
            const failRes = await recordFailedLoginPersistent(trimmedEmail, clientIp);
            console.warn(`[SECURITY AUDIT] ADMIN_LOGIN_FAILED: User not found or not admin | email: ${trimmedEmail} | ip: ${clientIp} | attempt: ${failRes.attempts}`);
            return res.status(401).json({
                success: false,
                code: 'INVALID_CREDENTIALS',
                error: 'Invalid administrator email or password.'
            });
        }

        // Strict verification: ONLY Bcrypt/PBKDF2 permitted for admin portal (no plaintext env backdoor or legacy hash_ fallback)
        const verifyRes = verifyPassword(password, user.password_hash, { allowLegacyPlaintext: false });
        if (!verifyRes.isValid) {
            const failRes = await recordFailedLoginPersistent(trimmedEmail, clientIp);
            console.warn(`[SECURITY AUDIT] ADMIN_LOGIN_FAILED: Incorrect or legacy rejected password | email: ${trimmedEmail} | ip: ${clientIp} | attempt: ${failRes.attempts}`);
            return res.status(401).json({
                success: false,
                code: 'INVALID_CREDENTIALS',
                error: 'Invalid administrator email or password.'
            });
        }

        if (user.account_status === 'DISABLED' || user.account_status === 'BLOCKED') {
            return res.status(403).json({
                success: false,
                code: 'ACCOUNT_DISABLED',
                error: 'Administrator account is inactive or disabled. Please contact the owner.'
            });
        }

        if (verifyRes.needsUpgrade) {
            try {
                const supabase = getSupabaseClient();
                if (supabase) {
                    const newHash = hashPassword(password);
                    supabase.from('users').update({ password_hash: newHash }).eq('id', user.id).then(() => { });
                }
            } catch (upErr) { }
        }

        const roles = resolveAdminRoles(user);
        const isOwner = roles.includes('owner');

        // Enforce TOTP MFA challenge when enrolled on this administrator account
        const dobMeta = parseUserDobMeta(user);
        if (dobMeta.mfa_enabled && dobMeta.mfa_secret_enc) {
            const plainSecret = totpService.decryptMfaSecret(dobMeta.mfa_secret_enc);
            if (!plainSecret) {
                return res.status(503).json({ success: false, code: 'MFA_UNAVAILABLE', error: '2FA configuration error. Contact platform owner.' });
            }
            const mfaRateCheck = await checkLoginRateLimitPersistent(`mfa:${user.id}`, clientIp);
            if (mfaRateCheck.locked) {
                return res.status(429).json({
                    success: false,
                    code: 'MFA_RATE_LIMITED',
                    error: mfaRateCheck.error,
                    retry_after: mfaRateCheck.remainingSeconds
                });
            }
            if (!suppliedMfaCode) {
                const mfaToken = totpService.issueMfaChallengeToken(user.id);
                return res.json({
                    success: true,
                    mfa_required: true,
                    mfa_token: mfaToken,
                    admin_name: user.name || 'Administrator',
                    message: 'Enter the 6-digit code from your Authenticator app.'
                });
            }
                const totpRes = totpService.verifyTotpCodeDetailed(plainSecret, suppliedMfaCode, 1, Date.now(), dobMeta.mfa_last_used_step ?? null);
                if (!totpRes.valid) {
                    await recordFailedLoginPersistent(`mfa:${user.id}`, clientIp);
                    await recordFailedLoginPersistent(trimmedEmail, clientIp);
                    return res.status(401).json({
                        success: false,
                        code: 'INVALID_MFA_CODE',
                        error: 'Invalid 2FA verification code.'
                    });
                }
                try {
                    const supabase = getSupabaseClient();
                    if (supabase && totpRes.step !== null) {
                        dobMeta.mfa_last_used_step = totpRes.step;
                        await supabase.from('users').update({ dob: JSON.stringify(dobMeta) }).eq('id', user.id);
                    }
                } catch (e) { }
            }

            return finalizeAdminLoginResponse(req, res, user, roles, isOwner);
        } catch (err) {
            console.error('[Admin Login Route Error]:', err);
            res.status(500).json({ success: false, error: 'An error occurred during admin login. Please try again.' });
        }
    });

// POST /api/auth/admin-login/mfa (Complete 2FA challenge using TOTP or single-use recovery code)
router.post('/admin-login/mfa', async (req, res) => {
    const { mfa_token, code } = req.body || {};
    if (!mfa_token || !code) {
        return res.status(400).json({ success: false, error: 'MFA challenge token and verification code are required.' });
    }

    const challenge = totpService.verifyMfaChallengeToken(mfa_token);
    if (!challenge || !challenge.sub) {
        return res.status(401).json({ success: false, code: 'MFA_TOKEN_EXPIRED', error: '2FA session expired. Please sign in again.' });
    }

    if (challenge.jti && await tokenRevocationService.isTokenRevoked(`mfa:${challenge.jti}`)) {
        return res.status(401).json({ success: false, code: 'MFA_TOKEN_USED', error: 'This 2FA challenge has already been used. Please sign in again.' });
    }

    const clientIp = (typeof ipBlockService?.extractClientIp === 'function' ? ipBlockService.extractClientIp(req) : null) || req.ip || '127.0.0.1';
    const rateKey = `mfa:${challenge.sub}`;
    const rateCheck = await checkLoginRateLimitPersistent(rateKey, clientIp);
    if (rateCheck.locked) {
        return res.status(429).json({
            success: false,
            code: 'MFA_RATE_LIMITED',
            error: rateCheck.error,
            retry_after: rateCheck.remainingSeconds
        });
    }

    try {
        const user = await supabaseDb.users.getUserById(challenge.sub);
        if (!user || (user.role !== 'admin' && user.role !== 'owner') || user.account_status === 'DISABLED' || user.account_status === 'BLOCKED') {
            return res.status(401).json({ success: false, code: 'INVALID_SESSION', error: 'Administrator account unavailable.' });
        }

        const dobMeta = parseUserDobMeta(user);
        const secret = dobMeta.mfa_enabled && dobMeta.mfa_secret_enc ? totpService.decryptMfaSecret(dobMeta.mfa_secret_enc) : null;
        if (!secret) {
            return res.status(400).json({ success: false, error: '2FA is not active on this account.' });
        }

        const totpRes = totpService.verifyTotpCodeDetailed(secret, code, 1, Date.now(), dobMeta.mfa_last_used_step ?? null);
        let verified = totpRes.valid;
        let usedRecoveryIndex = -1;
        if (!verified && Array.isArray(dobMeta.mfa_recovery_hashes)) {
            const submittedHash = totpService.hashRecoveryCode(code);
            usedRecoveryIndex = dobMeta.mfa_recovery_hashes.findIndex(h => h === submittedHash);
            if (usedRecoveryIndex >= 0) verified = true;
        }

        if (!verified) {
            await recordFailedLoginPersistent(rateKey, clientIp);
            return res.status(401).json({ success: false, code: 'INVALID_MFA_CODE', error: 'Invalid 2FA verification code.' });
        }

        await recordSuccessfulLoginPersistent(rateKey, clientIp);
        if (challenge.jti) {
            await tokenRevocationService.revokeToken({
                jti: `mfa:${challenge.jti}`,
                userId: user.id,
                tokenType: 'mfa_challenge',
                expMs: challenge.exp || (Date.now() + 10 * 60 * 1000)
            });
        }

            if (usedRecoveryIndex >= 0 || totpRes.step !== null) {
                if (usedRecoveryIndex >= 0) dobMeta.mfa_recovery_hashes.splice(usedRecoveryIndex, 1);
                if (totpRes.step !== null) dobMeta.mfa_last_used_step = totpRes.step;
                const supabase = getSupabaseClient();
                if (supabase) {
                    await supabase.from('users').update({ dob: JSON.stringify(dobMeta) }).eq('id', user.id);
                }
            }

            const roles = resolveAdminRoles(user);
            return finalizeAdminLoginResponse(req, res, user, roles, roles.includes('owner'), { action: 'ADMIN_MFA_LOGIN', recovery_used: usedRecoveryIndex >= 0 });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to verify 2FA code.' });
        }
    });

// GET /api/auth/admin-mfa/status
router.get('/admin-mfa/status', requireAdmin, async (req, res) => {
    try {
        const user = await supabaseDb.users.getUserById(req.admin.id);
        const meta = parseUserDobMeta(user);
        res.json({
            success: true,
            enabled: Boolean(meta.mfa_enabled && meta.mfa_secret_enc),
            recovery_remaining: Array.isArray(meta.mfa_recovery_hashes) ? meta.mfa_recovery_hashes.length : 0
        });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Failed to load 2FA status.' });
    }
});

// POST /api/auth/admin-mfa/setup (Generates pending TOTP secret + QR + backup codes)
router.post('/admin-mfa/setup', requireAdmin, async (req, res) => {
    try {
        const supabase = getSupabaseClient();
        if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });
        const user = await supabaseDb.users.getUserById(req.admin.id);
        if (!user) return res.status(404).json({ success: false, error: 'Admin user not found.' });

        const clientIp = (typeof ipBlockService?.extractClientIp === 'function' ? ipBlockService.extractClientIp(req) : null) || req.ip || '127.0.0.1';
        const rateKey = `mfa:${user.id}`;
        const rateCheck = await checkLoginRateLimitPersistent(rateKey, clientIp);
        if (rateCheck.locked) {
            return res.status(429).json({ success: false, code: 'MFA_RATE_LIMITED', error: rateCheck.error, retry_after: rateCheck.remainingSeconds });
        }

        const meta = parseUserDobMeta(user);
        if (meta.mfa_enabled && meta.mfa_secret_enc) {
            const { password, current_code, code } = req.body || {};
            const passRes = verifyPassword(password, user.password_hash, { allowLegacyPlaintext: false });
            const activeSecret = totpService.decryptMfaSecret(meta.mfa_secret_enc);
            const submitted = current_code || code;
            const okTotp = activeSecret && totpService.verifyTotpCode(activeSecret, submitted, 1);
            const okRec = !okTotp && Array.isArray(meta.mfa_recovery_hashes) && meta.mfa_recovery_hashes.includes(totpService.hashRecoveryCode(submitted));
            if (!passRes.isValid || (!okTotp && !okRec)) {
                await recordFailedLoginPersistent(rateKey, clientIp);
                return res.status(401).json({ success: false, error: 'Current password and active 2FA code are required to rotate existing 2FA.' });
            }
            await recordSuccessfulLoginPersistent(rateKey, clientIp);
        }

        const secret = totpService.generateTotpSecret();
        const { rawCodes, hashes } = totpService.generateRecoveryCodes(6);
        meta.mfa_pending_secret_enc = totpService.encryptMfaSecret(secret);
        meta.mfa_pending_recovery_hashes = hashes;
        await supabase.from('users').update({ dob: JSON.stringify(meta) }).eq('id', user.id);

        const otpauthUri = totpService.buildOtpAuthUri({ secret, email: user.email });
        const qrDataUrl = await QRCode.toDataURL(otpauthUri);

        res.json({
            success: true,
            secret,
            otpauth_uri: otpauthUri,
            qr_data_url: qrDataUrl,
            recovery_codes: rawCodes
        });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Failed to initialize 2FA setup.' });
    }
});

// POST /api/auth/admin-mfa/enable (Verifies authenticator TOTP code and activates 2FA)
router.post('/admin-mfa/enable', requireAdmin, async (req, res) => {
    try {
        const { code, password, current_code } = req.body || {};
        const supabase = getSupabaseClient();
        if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });
        const user = await supabaseDb.users.getUserById(req.admin.id);
        if (!user) return res.status(404).json({ success: false, error: 'Admin user not found.' });

        const clientIp = (typeof ipBlockService?.extractClientIp === 'function' ? ipBlockService.extractClientIp(req) : null) || req.ip || '127.0.0.1';
        const rateKey = `mfa:${user.id}`;
        const rateCheck = await checkLoginRateLimitPersistent(rateKey, clientIp);
        if (rateCheck.locked) {
            return res.status(429).json({ success: false, code: 'MFA_RATE_LIMITED', error: rateCheck.error, retry_after: rateCheck.remainingSeconds });
        }

        const meta = parseUserDobMeta(user);
        if (meta.mfa_enabled && meta.mfa_secret_enc) {
            const passRes = verifyPassword(password, user.password_hash, { allowLegacyPlaintext: false });
            const activeSecret = totpService.decryptMfaSecret(meta.mfa_secret_enc);
            const okTotp = activeSecret && totpService.verifyTotpCode(activeSecret, current_code, 1);
            if (!passRes.isValid || !okTotp) {
                await recordFailedLoginPersistent(rateKey, clientIp);
                return res.status(401).json({ success: false, error: 'Current password and active 2FA code required to replace 2FA.' });
            }
        }

        const pendingSecret = meta.mfa_pending_secret_enc ? totpService.decryptMfaSecret(meta.mfa_pending_secret_enc) : null;
        if (!pendingSecret) {
            return res.status(400).json({ success: false, error: 'Please generate a 2FA QR secret first.' });
        }
        if (!totpService.verifyTotpCode(pendingSecret, code, 1)) {
            await recordFailedLoginPersistent(rateKey, clientIp);
            return res.status(400).json({ success: false, error: 'Invalid 6-digit authenticator code. Please check your clock and retry.' });
        }
        await recordSuccessfulLoginPersistent(rateKey, clientIp);

        meta.mfa_enabled = true;
        meta.mfa_secret_enc = meta.mfa_pending_secret_enc;
        meta.mfa_recovery_hashes = Array.isArray(meta.mfa_pending_recovery_hashes) ? meta.mfa_pending_recovery_hashes : [];
        delete meta.mfa_pending_secret_enc;
        delete meta.mfa_pending_recovery_hashes;
        await supabase.from('users').update({ dob: JSON.stringify(meta) }).eq('id', user.id);

        if (supabaseDb.audit?.logAction) {
            await supabaseDb.audit.logAction({
                adminId: user.id,
                action: 'ADMIN_MFA_ENABLED',
                metadata: { email: user.email, timestamp: new Date().toISOString() }
            }).catch(() => { });
        }
        res.json({ success: true, enabled: true, message: 'Two-factor authentication is now enabled on your account.' });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Failed to enable 2FA.' });
    }
});

// POST /api/auth/admin-mfa/disable (Requires current password + active TOTP/recovery code)
router.post('/admin-mfa/disable', requireAdmin, async (req, res) => {
    try {
        const { password, code } = req.body || {};
        const supabase = getSupabaseClient();
        if (!supabase) return res.status(503).json({ success: false, error: 'Database unavailable.' });
        const user = await supabaseDb.users.getUserById(req.admin.id);
        if (!user) return res.status(404).json({ success: false, error: 'Admin user not found.' });

        const clientIp = (typeof ipBlockService?.extractClientIp === 'function' ? ipBlockService.extractClientIp(req) : null) || req.ip || '127.0.0.1';
        const rateKey = `mfa:${user.id}`;
        const rateCheck = await checkLoginRateLimitPersistent(rateKey, clientIp);
        if (rateCheck.locked) {
            return res.status(429).json({ success: false, code: 'MFA_RATE_LIMITED', error: rateCheck.error, retry_after: rateCheck.remainingSeconds });
        }

        const passRes = verifyPassword(password, user.password_hash, { allowLegacyPlaintext: false });
        if (!passRes.isValid) {
            await recordFailedLoginPersistent(rateKey, clientIp);
            return res.status(401).json({ success: false, error: 'Current password is incorrect.' });
        }

        const meta = parseUserDobMeta(user);
        const secret = meta.mfa_secret_enc ? totpService.decryptMfaSecret(meta.mfa_secret_enc) : null;
        const okTotp = secret && totpService.verifyTotpCode(secret, code, 1);
        const okRec = !okTotp && Array.isArray(meta.mfa_recovery_hashes) && meta.mfa_recovery_hashes.includes(totpService.hashRecoveryCode(code));
        if (!okTotp && !okRec) {
            await recordFailedLoginPersistent(rateKey, clientIp);
            return res.status(401).json({ success: false, error: 'Valid 2FA code or recovery code is required to disable 2FA.' });
        }
        await recordSuccessfulLoginPersistent(rateKey, clientIp);

        delete meta.mfa_enabled;
        delete meta.mfa_secret_enc;
        delete meta.mfa_recovery_hashes;
        delete meta.mfa_pending_secret_enc;
        delete meta.mfa_pending_recovery_hashes;
        await supabase.from('users').update({ dob: JSON.stringify(meta) }).eq('id', user.id);

        if (supabaseDb.audit?.logAction) {
            await supabaseDb.audit.logAction({
                adminId: user.id,
                action: 'ADMIN_MFA_DISABLED',
                metadata: { email: user.email, timestamp: new Date().toISOString() }
            }).catch(() => { });
        }
        res.json({ success: true, enabled: false, message: 'Two-factor authentication disabled.' });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Failed to disable 2FA.' });
    }
});

const whatsappService = require('../services/whatsappService');

// In-memory OTP Store with 5-minute auto-expiry and rate limit tracking
const otpStore = new Map();
const otpRateLimits = new Map();

// Helper to check rate limits (cooldown: 30s, limit: 5 requests per 10 min)
function checkOtpRateLimit(phone) {
    const now = Date.now();
    const entry = otpRateLimits.get(phone);

    if (!entry) {
        otpRateLimits.set(phone, { lastSentAt: now, count: 1, resetAt: now + 10 * 60 * 1000 });
        return { allowed: true };
    }

    if (now > entry.resetAt) {
        entry.count = 1;
        entry.resetAt = now + 10 * 60 * 1000;
        entry.lastSentAt = now;
        return { allowed: true };
    }

    // Enforce 30-second cooldown between consecutive requests
    const cooldownRemaining = Math.ceil((entry.lastSentAt + 30 * 1000 - now) / 1000);
    if (cooldownRemaining > 0) {
        return {
            allowed: false,
            error: `Please wait ${cooldownRemaining} seconds before requesting a new OTP.`,
            retryAfter: cooldownRemaining
        };
    }

    if (entry.count >= 5) {
        const minutesLeft = Math.ceil((entry.resetAt - now) / (60 * 1000));
        return {
            allowed: false,
            error: `Too many OTP requests for this phone number. Please try again in ${minutesLeft} minutes.`,
            retryAfter: Math.ceil((entry.resetAt - now) / 1000)
        };
    }

    entry.count += 1;
    entry.lastSentAt = now;
    return { allowed: true };
}

// Fallback Real SMS Dispatcher (Fast2SMS, 2Factor, Twilio, Supabase)
async function sendRealSms(phone, otp) {
    const message = `Your LPUQuick verification OTP is ${otp}. Valid for 5 minutes. Do not share this code.`;

    if (process.env.FAST2SMS_API_KEY) {
        try {
            const url = `https://www.fast2sms.com/dev/bulkV2?authorization=${process.env.FAST2SMS_API_KEY}&route=otp&variables_values=${otp}&numbers=${phone}`;
            const res = await fetch(url);
            const data = await res.json();
            return { success: true, provider: 'fast2sms' };
        } catch (e) {
            console.error('[Fast2SMS Error]:', e.message);
        }
    }

    if (process.env.TWOFACTOR_API_KEY) {
        try {
            const url = `https://2factor.in/API/V1/${process.env.TWOFACTOR_API_KEY}/SMS/+91${phone}/${otp}/AUTOGEN`;
            const res = await fetch(url);
            const data = await res.json();
            return { success: true, provider: '2factor' };
        } catch (e) {
            console.error('[2Factor Error]:', e.message);
        }
    }

    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER) {
        try {
            const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
            const params = new URLSearchParams({
                To: `+91${phone}`,
                From: process.env.TWILIO_PHONE_NUMBER,
                Body: message
            });
            const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${auth}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: params.toString()
            });
            return { success: true, provider: 'twilio' };
        } catch (e) {
            console.error('[Twilio Error]:', e.message);
        }
    }

    try {
        const supabase = getSupabaseClient();
        if (supabase && supabase.auth && typeof supabase.auth.signInWithOtp === 'function') {
            const { error } = await supabase.auth.signInWithOtp({ phone: `+91${phone}` });
            if (!error) return { success: true, provider: 'supabase' };
        }
    } catch (supaErr) { }

    return { success: false, provider: null };
}

// POST /api/auth/send-otp (Secure WhatsApp OTP generation & delivery)
router.post('/send-otp', async (req, res) => {
    const rawPhone = req.body.phone || req.body.mobile;
    const userId = req.body.userId || req.body.user_id;

    if (!rawPhone) {
        return res.status(400).json({ success: false, error: 'Please enter a 10-digit mobile number' });
    }

    const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
        return res.status(400).json({ success: false, error: 'Please enter a valid 10-digit Indian mobile number' });
    }

    // 1. Rate Limiting Check (memory + Supabase persistent across serverless invocations)
    const rateCheck = checkOtpRateLimit(cleanPhone);
    if (!rateCheck.allowed) {
        return res.status(429).json({
            success: false,
            error: rateCheck.error,
            retry_after: rateCheck.retryAfter
        });
    }

    const supabase = getSupabaseClient();
    if (supabase && typeof supabase.rpc === 'function') {
        try {
            const { data: rlData, error: rlErr } = await supabase.rpc('check_and_increment_rate_limit', {
                p_key: `otp_phone:${cleanPhone}`,
                p_window_seconds: 600,
                p_max_hits: 5,
                p_lock_seconds: 600
            });
            const row = Array.isArray(rlData) ? rlData[0] : rlData;
            if (!rlErr && row && row.allowed === false) {
                const retryAfter = Math.max(1, Number(row.retry_after_seconds) || 600);
                return res.status(429).json({
                    success: false,
                    error: `Too many OTP requests for this phone number. Please try again in ${Math.ceil(retryAfter / 60)} minutes.`,
                    retry_after: retryAfter
                });
            }
        } catch (e) { }
    }

    // 2. Generate Cryptographically Strong 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = crypto.createHash('sha256').update(otp, 'utf8').digest('hex');
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes

    // Respect existing verification lockout in auth_otp_challenges before overwriting
    if (supabase) {
        try {
            const { data: existingChallenge } = await supabase
                .from('auth_otp_challenges')
                .select('locked_until')
                .eq('phone', cleanPhone)
                .maybeSingle();
            if (existingChallenge?.locked_until) {
                const lockMs = new Date(existingChallenge.locked_until).getTime();
                if (Number.isFinite(lockMs) && lockMs > Date.now()) {
                    const waitSeconds = Math.max(1, Math.ceil((lockMs - Date.now()) / 1000));
                    return res.status(429).json({
                        success: false,
                        error: `Verification locked due to too many failed attempts. Try again in ${Math.ceil(waitSeconds / 60)} minutes.`,
                        retry_after: waitSeconds
                    });
                }
            }
        } catch (e) { }
    }

    // 3. Store OTP securely in memory + Supabase Postgres (for multi-instance serverless consistency)
    otpStore.set(cleanPhone, {
        otp,
        otpHash,
        userId: userId || null,
        expiresAt,
        attempts: 0
    });

    if (supabase) {
        try {
            await supabase
                .from('auth_otp_challenges')
                .upsert([{
                    phone: cleanPhone,
                    otp_hash: otpHash,
                    user_id: userId || null,
                    attempts: 0,
                    expires_at: new Date(expiresAt).toISOString(),
                    locked_until: null,
                    updated_at: new Date().toISOString()
                }]);
        } catch (e) { }
    }

    // 4. Primary: Dispatch via WhatsApp Messaging Provider
    const waResult = await whatsappService.sendOtp(cleanPhone, otp);

    if (waResult.success) {
        return res.json({
            success: true,
            provider: waResult.provider,
            channel: 'whatsapp',
            message: `Verification code sent to WhatsApp on +91 ${cleanPhone}`,
            expires_in: 300
        });
    }

    // 5. Secondary Fallback: Dispatch via SMS if configured
    const smsResult = await sendRealSms(cleanPhone, otp);
    if (smsResult.success) {
        return res.json({
            success: true,
            provider: smsResult.provider,
            channel: 'sms',
            message: `Verification code sent via SMS to +91 ${cleanPhone}`,
            expires_in: 300
        });
    }

    // 6. Development & Test Simulation Fallback (never allowed in production runtime)
    const isProdEnv = process.env.NODE_ENV === 'production' ||
        process.env.VERCEL_ENV === 'production' ||
        (typeof _supabaseMod.isProductionRuntime === 'function' && _supabaseMod.isProductionRuntime());
    if (!isProdEnv && (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test' || process.env.ALLOW_DEV_OTP === 'true')) {
        console.log(`\n======================================================`);
        console.log(`🔑 [LPUQUICK WHATSAPP OTP] Phone: +91 ${cleanPhone} -> OTP: ${otp}`);
        console.log(`⏱ Valid for 5 minutes.`);
        console.log(`======================================================\n`);
        return res.json({
            success: true,
            provider: 'dev_simulator',
            channel: 'whatsapp',
            devOtp: otp,
            message: `Verification code generated for +91 ${cleanPhone}.`,
            expires_in: 300
        });
    }

    // Fail closed when SMS/WhatsApp providers are unavailable in production
    otpStore.delete(cleanPhone);
    if (supabase) {
        try { await supabase.from('auth_otp_challenges').delete().eq('phone', cleanPhone); } catch (e) { }
    }
    return res.status(503).json({
        success: false,
        code: 'WHATSAPP_PROVIDER_UNAVAILABLE',
        error: 'OTP delivery service is currently unavailable. Please try again later.'
    });
});

// POST /api/auth/verify-otp (Validates OTP and marks phone as verified)
router.post('/verify-otp', async (req, res) => {
    const rawPhone = req.body.phone || req.body.mobile;
    const submittedOtp = req.body.otp || req.body.code;
    const userId = req.body.userId || req.body.user_id;

    if (!rawPhone || !submittedOtp) {
        return res.status(400).json({ success: false, error: 'Phone number and OTP code are required' });
    }

    const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(-10);
    const cleanOtp = String(submittedOtp).trim();

    if (cleanPhone.length !== 10) {
        return res.status(400).json({ success: false, error: 'Valid 10-digit mobile number required' });
    }

    const supabase = getSupabaseClient();
    let record = null;
    let fromDb = false;

    // Authoritatively prefer Supabase DB challenge state across serverless lambdas so attempts/lockout cannot reset on warm containers
    if (supabase) {
        try {
            const { data: dbOtp } = await supabase
                .from('auth_otp_challenges')
                .select('*')
                .eq('phone', cleanPhone)
                .maybeSingle();
            if (dbOtp) {
                fromDb = true;
                record = {
                    otpHash: dbOtp.otp_hash,
                    userId: dbOtp.user_id,
                    expiresAt: new Date(dbOtp.expires_at).getTime(),
                    lockedUntil: dbOtp.locked_until ? new Date(dbOtp.locked_until).getTime() : null,
                    attempts: Number(dbOtp.attempts) || 0
                };
            }
        } catch (e) { }
    }

    if (!record) {
        record = otpStore.get(cleanPhone);
    }

    // Strict validation: Reject unrequested / forged phone OTP checks
    if (!record) {
        return res.status(400).json({
            success: false,
            error: 'No active OTP verification code found for this phone number. Please request an OTP first.',
            code: 'NO_ACTIVE_OTP'
        });
    }

    // Check Lockout
    if (record.lockedUntil && Date.now() < record.lockedUntil) {
        const remainingSec = Math.ceil((record.lockedUntil - Date.now()) / 1000);
        return res.status(429).json({
            success: false,
            error: `Too many failed attempts. Verification is locked for ${Math.ceil(remainingSec / 60)} more minute(s).`,
            code: 'OTP_LOCKED',
            retry_after: remainingSec
        });
    }

    // Check Expiration
    if (Date.now() > record.expiresAt) {
        otpStore.delete(cleanPhone);
        if (supabase) {
            try { await supabase.from('auth_otp_challenges').delete().eq('phone', cleanPhone); } catch (e) { }
        }
        return res.status(400).json({
            success: false,
            error: 'OTP code has expired. Please request a new code.',
            code: 'OTP_EXPIRED'
        });
    }

    // Check Failed Attempts
    record.attempts = (record.attempts || 0) + 1;
    if (record.attempts > 5) {
        record.lockedUntil = Date.now() + (15 * 60 * 1000); // 15-minute lock
        if (supabase) {
            try {
                await supabase
                    .from('auth_otp_challenges')
                    .update({ attempts: record.attempts, locked_until: new Date(record.lockedUntil).toISOString(), updated_at: new Date().toISOString() })
                    .eq('phone', cleanPhone);
            } catch (e) { }
        }
        return res.status(429).json({
            success: false,
            error: 'Too many incorrect attempts. For security, verification is locked for 15 minutes.',
            code: 'MAX_ATTEMPTS_EXCEEDED',
            retry_after: 900
        });
    }

    if (fromDb || supabase) {
        try {
            await supabase
                .from('auth_otp_challenges')
                .update({ attempts: record.attempts, updated_at: new Date().toISOString() })
                .eq('phone', cleanPhone);
        } catch (e) { }
    }

    // Constant-time comparison against SHA-256 OTP hash (prevents timing attacks and works across serverless cold starts)
    const submittedHash = crypto.createHash('sha256').update(cleanOtp, 'utf8').digest('hex');
    const storedHash = record.otpHash || crypto.createHash('sha256').update(String(record.otp || ''), 'utf8').digest('hex');
    const isMatch = storedHash.length === submittedHash.length &&
        crypto.timingSafeEqual(Buffer.from(storedHash), Buffer.from(submittedHash));

    if (!isMatch) {
        const remainingAttempts = 5 - record.attempts;
        return res.status(400).json({
            success: false,
            error: `Invalid verification code. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
            code: 'INVALID_OTP',
            remaining_attempts: remainingAttempts
        });
    }

    // OTP Verified! Immediately purge from memory and Supabase to prevent replay
    otpStore.delete(cleanPhone);
    if (supabase) {
        try { await supabase.from('auth_otp_challenges').delete().eq('phone', cleanPhone); } catch (e) { }
    }

    // Update database if userId provided — strictly require authenticated session matching userId
    if (userId && !String(userId).startsWith('guest_')) {
        const actor = await resolveRequestActor(req);
        if (!actor || (!actor.isAdmin && !actor.isCustomer) || !isOwnerMatch(actor, userId)) {
            return res.status(403).json({
                success: false,
                code: 'FORBIDDEN_PHONE_UPDATE',
                error: 'Authenticated session required to link a phone number to this account.'
            });
        }
        if (record.userId && String(record.userId) !== String(userId)) {
            return res.status(403).json({
                success: false,
                code: 'OTP_USER_MISMATCH',
                error: 'OTP challenge belongs to a different account.'
            });
        }
        try {
            const targetUser = await supabaseDb.users.getById(userId);
                if (targetUser && ['admin', 'owner', 'partner'].includes(targetUser.role) && !actor.isOwner && actor.userId !== userId) {
                    return res.status(403).json({ success: false, code: 'FORBIDDEN_PHONE_UPDATE', error: 'Access denied.' });
                }
                const phoneOwner = await supabaseDb.users.getByIdentifier(cleanPhone).catch(() => null);
                if (phoneOwner && phoneOwner.id !== userId) {
                    return res.status(409).json({ success: false, code: 'PHONE_IN_USE', error: 'This mobile number is linked to another account.' });
                }
                await supabaseDb.users.updatePhone(userId, cleanPhone);
                if (supabase) {
                    const meta = parseUserDobMeta(targetUser);
                    meta.phone_verified = true;
                    await supabase.from('users').update({ dob: JSON.stringify(meta) }).eq('id', userId);
                }
            } catch (dbErr) {
                console.warn('[Verify OTP DB Update Warning]:', dbErr.message);
            }
        }

    res.json({
            success: true,
            verified: true,
            phone: cleanPhone,
            message: `Mobile number +91 ${cleanPhone} verified successfully!`
        });
    });

// GET /api/auth/profile/:id (SEC: Protected against unauthorized PII & MFA secret exposure)
router.get('/profile/:id', async (req, res) => {
    const { id } = req.params;
    const actor = await resolveRequestActor(req);
    if (!actor.isAdmin && !actor.isCustomer) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', error: 'Authentication required to view profile.' });
    }
    if (!isOwnerMatch(actor, id)) {
        return res.status(403).json({ success: false, code: 'FORBIDDEN', error: 'Access denied: You cannot view profile of another account.' });
    }

    try {
        const user = await supabaseDb.users.getById(id);
        if (!user) return res.status(404).json({ error: 'User not found' });

        let safeDob = null;
        if (user.dob && typeof user.dob === 'string') {
            if (user.dob.startsWith('{')) {
                const parsed = parseUserDobMeta(user);
                safeDob = JSON.stringify({
                    address: parsed.address || null,
                    hostel: parsed.hostel || null,
                    block: parsed.block || null,
                    room: parsed.room || null
                });
            } else if (!['admin', 'owner', 'partner'].includes(user.role)) {
                safeDob = user.dob;
            }
        }
        res.json({ user: { id: user.id, name: user.name, email: user.email, phone: user.phone, dob: safeDob } });
    } catch (err) {
        res.status(500).json({ error: 'An error occurred fetching profile.' });
    }
});

router.hashPassword = hashPassword;
router.verifyPassword = verifyPassword;

module.exports = router;
module.exports.hashPassword = hashPassword;
module.exports.verifyPassword = verifyPassword;
