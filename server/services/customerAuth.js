const crypto = require('crypto');
const _supabaseMod = require('../supabase');
const getSupabaseClient = (...args) => _supabaseMod.getSupabaseClient(...args);
const { verifyAdminToken } = require('../middleware/adminAuth');
const supabaseDb = require('../db/supabaseDb');
const tokenRevocationService = require('./tokenRevocationService');

const CUSTOMER_COOKIE_NAME = 'lpuquick_customer_session';
const GUEST_COOKIE_NAME = 'lpuquick_guest_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

/**
 * Resolve customer session HMAC signing secret lazily from runtime environment.
 * Strictly isolated from SUPABASE_SERVICE_ROLE_KEY; uses dedicated CUSTOMER_SESSION_SECRET
 * or a domain-separated HMAC subkey derived from JWT_SECRET.
 */
function getCustomerSigningSecret() {
    const dedicated = String(process.env.CUSTOMER_SESSION_SECRET || '').trim();
    if (dedicated.length >= 16) return dedicated;

    const jwtSecret = String(process.env.JWT_SECRET || '').trim();
    if (jwtSecret.length >= 16) {
        return crypto.createHmac('sha256', jwtSecret).update('lpuquick:customer-session-v2').digest('hex');
    }
    return '';
}

function appendSetCookie(res, cookieStr) {
    if (!res || typeof res.setHeader !== 'function') return;
    const prev = res.getHeader('Set-Cookie');
    if (!prev) {
        res.setHeader('Set-Cookie', cookieStr);
    } else if (Array.isArray(prev)) {
        res.setHeader('Set-Cookie', [...prev, cookieStr]);
    } else {
        res.setHeader('Set-Cookie', [String(prev), cookieStr]);
    }
}

function isHttpsRequest(req) {
    return Boolean(
        process.env.NODE_ENV === 'production' ||
        req?.secure ||
        String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase().includes('https')
    );
}

function buildCookieString(name, value, req, maxAgeSeconds) {
    const parts = [
        `${name}=${encodeURIComponent(value)}`,
        'HttpOnly',
        'SameSite=Lax',
        'Path=/',
        `Max-Age=${maxAgeSeconds}`
    ];
    if (isHttpsRequest(req)) {
        parts.push('Secure');
    }
    return parts.join('; ');
}

function issueCustomerSessionToken(user) {
    const secret = getCustomerSigningSecret();
    if (!secret || !user || !user.id) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const payloadObj = {
        typ: 'customer',
        sub: String(user.id).trim(),
        role: String(user.role || 'student').trim(),
        email: String(user.email || '').trim().toLowerCase(),
        phone: String(user.phone || '').replace(/\D/g, '').slice(-10),
        jti: crypto.randomBytes(16).toString('hex'),
        iat: nowSec,
        exp: nowSec + SESSION_TTL_SECONDS
    };
    const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
    const sig = crypto
        .createHmac('sha256', `lpuquick_cust_v1:${secret}`)
        .update(encoded, 'utf8')
        .digest('base64url');
    return `lpuquick_cust_${encoded}.${sig}`;
}

function verifyCustomerTokenWithSecret(rawToken, secret) {
    if (!rawToken || typeof rawToken !== 'string' || !secret) return null;
    let token = rawToken.trim();
    if (token.toLowerCase().startsWith('bearer ')) {
        token = token.slice(7).trim();
    }
    if (!token.startsWith('lpuquick_cust_')) return null;

    const body = token.slice('lpuquick_cust_'.length);
    const parts = body.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

    const expectedSig = crypto
        .createHmac('sha256', `lpuquick_cust_v1:${secret}`)
        .update(parts[0], 'utf8')
        .digest('base64url');

    const a = Buffer.from(parts[1], 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
    }

    try {
        const parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
        const nowSec = Math.floor(Date.now() / 1000);
        if (!parsed || parsed.typ !== 'customer' || !parsed.sub || !parsed.exp || parsed.exp < nowSec) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

function verifyCustomerToken(rawToken) {
    const secret = getCustomerSigningSecret();
    if (!secret) return null;
    return verifyCustomerTokenWithSecret(rawToken, secret);
}

// Transition verify-only bridge for active non-privileged customer tokens signed before key separation (2026-12-06T14:15Z).
// Never used for issuing tokens and never accepted for admin/owner/staff/partner roles.
const LEGACY_CUSTOMER_IAT_CUTOFF_SEC = 1796567500;
function verifyLegacyCustomerToken(rawToken) {
    if (process.env.ALLOW_LEGACY_CUSTOMER_UPGRADE === 'false') return null;
    const legacySecret = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (legacySecret.length < 16) return null;
    const parsed = verifyCustomerTokenWithSecret(rawToken, legacySecret);
    if (!parsed) return null;
    const tokenRole = String(parsed.role || 'student').trim().toLowerCase();
    if (!['student', 'customer', 'user'].includes(tokenRole)) return null;
    if (parsed.iat && Number(parsed.iat) >= LEGACY_CUSTOMER_IAT_CUTOFF_SEC) return null;
    return parsed;
}

function issueGuestSessionToken(guestId) {
    const secret = getCustomerSigningSecret();
    if (!secret || !guestId || !/^guest_[a-zA-Z0-9_-]{4,64}$/.test(guestId)) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    const encoded = Buffer.from(JSON.stringify({
        typ: 'guest',
        gid: guestId,
        iat: nowSec,
        exp: nowSec + SESSION_TTL_SECONDS
    }), 'utf8').toString('base64url');
    const sig = crypto
        .createHmac('sha256', `lpuquick_guest_v1:${secret}`)
        .update(encoded, 'utf8')
        .digest('base64url');
    return `lpuquick_guest_${encoded}.${sig}`;
}

function verifyGuestSessionToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string') return null;
    const token = rawToken.trim();
    if (!token.startsWith('lpuquick_guest_')) return null;
    const body = token.slice('lpuquick_guest_'.length);
    const parts = body.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const secret = getCustomerSigningSecret();
    if (!secret) return null;

    const expectedSig = crypto
        .createHmac('sha256', `lpuquick_guest_v1:${secret}`)
        .update(parts[0], 'utf8')
        .digest('base64url');
    const a = Buffer.from(parts[1], 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
    }
    try {
        const parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
        const nowSec = Math.floor(Date.now() / 1000);
        if (!parsed || parsed.typ !== 'guest' || !parsed.gid || !parsed.exp || parsed.exp < nowSec) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

function setCustomerSessionCookie(res, req, token) {
    if (!token) return;
    appendSetCookie(res, buildCookieString(CUSTOMER_COOKIE_NAME, token, req, SESSION_TTL_SECONDS));
}

function clearCustomerSessionCookie(res, req) {
    appendSetCookie(res, buildCookieString(CUSTOMER_COOKIE_NAME, '', req, 0));
}

function setGuestSessionCookie(res, req, guestId) {
    const token = issueGuestSessionToken(guestId);
    if (!token) return;
    appendSetCookie(res, buildCookieString(GUEST_COOKIE_NAME, token, req, SESSION_TTL_SECONDS));
}

/**
 * Verify a Supabase Auth JWT server-side via supabase.auth.getUser(token).
 * Maps verified email cleanly to public.users without trusting user_metadata for roles.
 */
async function verifySupabaseAuthJwt(bearerToken) {
    if (!bearerToken || typeof bearerToken !== 'string') return null;
    const clean = bearerToken.replace(/^Bearer\s+/i, '').trim();
    if (!clean || clean.split('.').length !== 3 || clean.startsWith('lpuquick_') || clean.startsWith('sbx_')) {
        return null;
    }

    const supabase = getSupabaseClient();
    if (!supabase || !supabase.auth || typeof supabase.auth.getUser !== 'function') {
        return null;
    }

    try {
        const { data, error } = await supabase.auth.getUser(clean);
        if (error || !data || !data.user || !data.user.email) {
            return null;
        }
        const authUser = data.user;
        const email = String(authUser.email).trim().toLowerCase();
        const dbUser = await supabaseDb.users.getByIdentifier(email).catch(() => null);
        return {
            userId: dbUser ? dbUser.id : `sb_${authUser.id}`,
            authUid: authUser.id,
            email,
            phone: dbUser?.phone ? String(dbUser.phone).replace(/\D/g, '').slice(-10) : '',
            role: dbUser?.role || 'student',
            authMethod: 'supabase_auth'
        };
    } catch {
        return null;
    }
}

/**
 * Resolve verified actor from request (Admin JWT OR Customer HMAC session / Supabase Auth JWT).
 * Never trusts raw unverified x-user-id headers for authenticated accounts.
 */
async function resolveRequestActor(req) {
    const rawAuthHeader = String(req?.headers?.authorization || '').trim();
    const rawAdminHeader = String(req?.headers?.['x-admin-token'] || req?.headers?.['x-admin-key'] || '').trim();
    const rawAdminCookie = String(req?.cookies?.lpuquick_admin_token || '').trim();

    for (const candidate of [rawAuthHeader, rawAdminHeader, rawAdminCookie].filter(Boolean)) {
        const adminPayload = verifyAdminToken(candidate);
        if (adminPayload) {
            if (adminPayload.jti && await tokenRevocationService.isTokenRevoked(adminPayload.jti)) {
                return {
                    isAdmin: false,
                    isCustomer: false,
                    userId: null,
                    guestId: null,
                    role: 'guest',
                    authMethod: 'admin_revoked'
                };
            }
            const { KNOWN_STAFF_FALLBACKS, staffUserCache, resolveAdminRoles } = require('../middleware/adminAuth');
            let adminUser = null;
            let dbLookupSucceeded = false;
            try {
                adminUser = await supabaseDb.users.getUserById(adminPayload.sub);
                dbLookupSucceeded = true;
            } catch {
                dbLookupSucceeded = false;
            }
            if (!adminUser && !dbLookupSucceeded) {
                const cached = staffUserCache?.get(adminPayload.sub);
                const hasLiveDb = Boolean(getSupabaseClient());
                const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
                if (cached && (Date.now() - (cached.cachedAt || 0) < 2 * 60 * 1000)) {
                    adminUser = cached.user;
                } else if (!isProd && !hasLiveDb && KNOWN_STAFF_FALLBACKS?.[adminPayload.sub]) {
                    adminUser = { ...KNOWN_STAFF_FALLBACKS[adminPayload.sub] };
                }
            }
            if (!adminUser || (adminUser.account_status && adminUser.account_status !== 'ACTIVE') || (adminUser.role !== 'admin' && adminUser.role !== 'owner' && !adminUser.is_owner)) {
                return {
                    isAdmin: false,
                    isCustomer: false,
                    userId: null,
                    guestId: null,
                    role: 'guest',
                    authMethod: 'admin_rejected'
                };
            }
            const roles = typeof resolveAdminRoles === 'function' ? resolveAdminRoles(adminUser) : [adminUser.role || 'admin'];
            const isOwner = Boolean(adminUser.is_owner || roles.includes('owner') || adminUser.role === 'owner' || adminUser.id === 'nivas_naidu_ad');
            let assignedHostels = Array.isArray(adminUser.assigned_hostels)
                ? adminUser.assigned_hostels.map(h => String(h).trim().toUpperCase()).filter(Boolean)
                : [];
            let assignedHostelId = adminUser.assigned_hostel_id ? String(adminUser.assigned_hostel_id).trim().toUpperCase() : null;
            if (adminUser.dob && typeof adminUser.dob === 'string' && adminUser.dob.startsWith('{')) {
                try {
                    const parsedDob = JSON.parse(adminUser.dob);
                    if (parsedDob.assigned_hostel_id && !assignedHostelId) {
                        assignedHostelId = String(parsedDob.assigned_hostel_id).trim().toUpperCase();
                    }
                    if (Array.isArray(parsedDob.assigned_hostels)) {
                        for (const h of parsedDob.assigned_hostels) {
                            const norm = String(h).trim().toUpperCase();
                            if (norm && !assignedHostels.includes(norm)) assignedHostels.push(norm);
                        }
                    }
                } catch {}
            }
            if (assignedHostelId && !assignedHostels.includes(assignedHostelId)) {
                assignedHostels.unshift(assignedHostelId);
            }
            return {
                isAdmin: true,
                isOwner,
                roles,
                assignedHostelId: assignedHostelId || assignedHostels[0] || null,
                assignedHostels,
                canAccessHostel: (hostelId) => {
                    if (isOwner) return true;
                    if (!hostelId) return false;
                    const clean = String(hostelId).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
                    return assignedHostels.some(h => String(h).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === clean);
                },
                isCustomer: false,
                userId: adminUser.id,
                role: adminPayload.role || adminUser.role || 'admin',
                authMethod: 'admin_hmac'
            };
        }
    }

    const rawGuestCookie = String(req?.cookies?.[GUEST_COOKIE_NAME] || '').trim();
    const guestPayload = rawGuestCookie ? verifyGuestSessionToken(rawGuestCookie) : null;
    const verifiedGuestId = guestPayload ? guestPayload.gid : null;

    const rawCustCookie = String(req?.cookies?.[CUSTOMER_COOKIE_NAME] || '').trim();
    const rawCustHeader = String(req?.headers?.['x-customer-token'] || '').trim();
    for (const candidate of [rawCustCookie, rawCustHeader, rawAuthHeader].filter(Boolean)) {
        const cleanCandidate = candidate.toLowerCase().startsWith('bearer ') ? candidate.slice(7).trim() : candidate;
        let custPayload = verifyCustomerToken(cleanCandidate);
        let upgradedFromLegacy = false;
        if (!custPayload) {
            custPayload = verifyLegacyCustomerToken(cleanCandidate);
            if (custPayload) upgradedFromLegacy = true;
        }
        if (custPayload) {
            if (custPayload.jti && await tokenRevocationService.isTokenRevoked(custPayload.jti)) {
                continue;
            }
            let dbUser = null;
            let dbLookupSucceeded = false;
            let dbQueryCompleted = false;
            try {
                dbUser = await supabaseDb.users.getById(custPayload.sub);
                dbQueryCompleted = true;
                dbLookupSucceeded = Boolean(dbUser && dbUser.id);
                if (dbUser && dbUser.account_status && dbUser.account_status !== 'ACTIVE') {
                    return {
                        isAdmin: false,
                        isCustomer: false,
                        userId: null,
                        guestId: verifiedGuestId,
                        role: 'guest',
                        authMethod: 'customer_rejected'
                    };
                }
            } catch {}
            // Reject tokens belonging to deleted users when database is active
            if (getSupabaseClient() && dbQueryCompleted && !dbUser && !String(custPayload.sub || '').startsWith('user_phone_')) {
                return {
                    isAdmin: false,
                    isCustomer: false,
                    userId: null,
                    guestId: verifiedGuestId,
                    role: 'guest',
                    authMethod: 'customer_deleted'
                };
            }
            if (upgradedFromLegacy) {
                const dbRole = String(dbUser?.role || '').trim().toLowerCase();
                if (!dbLookupSucceeded || !['student', 'customer', 'user'].includes(dbRole)) {
                    continue;
                }
            }
            let phoneVerified = Boolean(custPayload.phone_verified || String(custPayload.sub || '').startsWith('user_phone_'));
            if (dbUser?.dob && typeof dbUser.dob === 'string' && dbUser.dob.startsWith('{')) {
                try {
                    const parsedDob = JSON.parse(dbUser.dob);
                    if (parsedDob.phone_verified === true) phoneVerified = true;
                } catch {}
            }
            return {
                isAdmin: false,
                isCustomer: true,
                userId: custPayload.sub,
                guestId: verifiedGuestId,
                email: dbUser?.email || custPayload.email || '',
                phone: dbUser?.phone || custPayload.phone || '',
                phoneVerified,
                role: dbUser?.role || custPayload.role || 'student',
                upgradedFromLegacy,
                authMethod: upgradedFromLegacy ? 'customer_token_upgraded' : 'customer_cookie'
            };
        }
    }

    if (rawAuthHeader.toLowerCase().startsWith('bearer ')) {
        const sbActor = await verifySupabaseAuthJwt(rawAuthHeader);
        if (sbActor) {
            return {
                isAdmin: false,
                isCustomer: true,
                userId: sbActor.userId,
                guestId: verifiedGuestId,
                authUid: sbActor.authUid,
                email: sbActor.email,
                phone: sbActor.phone,
                phoneVerified: false,
                role: sbActor.role,
                authMethod: 'supabase_auth'
            };
        }
    }

    return {
        isAdmin: false,
        isCustomer: false,
        userId: null,
        guestId: verifiedGuestId,
        role: 'guest',
        authMethod: 'none'
    };
}

function isOwnerMatch(actor, targetUserId, targetPhone = '', options = {}) {
    if (!actor || (!actor.isAdmin && !actor.isCustomer)) return false;
    // Never grant blanket cross-user impersonation to low-privilege staff (cook/delivery/inventory/manager);
    // only Platform Owner may match arbitrary customer targets via explicit helper.
    if (actor.isAdmin) {
        if (options && options.allowPlatformOwner === false) return false;
        return Boolean(actor.isOwner);
    }
    if (!targetUserId) return false;
    if (actor.userId === targetUserId) return true;
    // Match by phone ONLY when the actor's phone was verified via OTP / phone login (prevents signup/address phone claiming)
    if (actor.phoneVerified) {
        const cleanActorPhone = String(actor.phone || '').replace(/\D/g, '').slice(-10);
        const cleanTargetPhone = String(targetPhone || '').replace(/\D/g, '').slice(-10);
        if (cleanActorPhone && cleanTargetPhone && cleanActorPhone === cleanTargetPhone) return true;
        if (cleanActorPhone && targetUserId === `user_phone_${cleanActorPhone}`) return true;
    }
    return false;
}

module.exports = {
    CUSTOMER_COOKIE_NAME,
    GUEST_COOKIE_NAME,
    SESSION_TTL_SECONDS,
    getCustomerSigningSecret,
    issueCustomerSessionToken,
    verifyCustomerToken,
    issueGuestSessionToken,
    verifyGuestSessionToken,
    setCustomerSessionCookie,
    clearCustomerSessionCookie,
    setGuestSessionCookie,
    verifySupabaseAuthJwt,
    resolveRequestActor,
    isOwnerMatch
};
