const { getSupabaseClient } = require('../supabase');

// Per-instance fast negative cache of revoked JTIs: jti -> expMs
const localRevokedJtis = new Map();
const MAX_LOCAL_CACHE = 5000;

function pruneExpiredRevocations(now = Date.now()) {
    for (const [jti, expMs] of localRevokedJtis.entries()) {
        if (!expMs || expMs <= now) {
            localRevokedJtis.delete(jti);
        }
    }
}

async function revokeToken({ jti, userId = null, tokenType = 'admin', expMs = null }) {
    if (!jti || typeof jti !== 'string') return false;
    const cleanJti = jti.trim().slice(0, 128);
    if (!cleanJti) return false;

    const now = Date.now();
    const resolvedExp = Number(expMs) > now ? Number(expMs) : (now + 7 * 24 * 60 * 60 * 1000);
    if (localRevokedJtis.size >= MAX_LOCAL_CACHE) {
        pruneExpiredRevocations(now);
        while (localRevokedJtis.size >= MAX_LOCAL_CACHE) {
            const oldestKey = localRevokedJtis.keys().next().value;
            if (!oldestKey) break;
            localRevokedJtis.delete(oldestKey);
        }
    }
    localRevokedJtis.set(cleanJti, resolvedExp);

    try {
        const supabase = getSupabaseClient();
        if (supabase) {
            await supabase.from('revoked_tokens').upsert({
                jti: cleanJti,
                user_id: userId ? String(userId) : null,
                token_type: String(tokenType || 'admin'),
                expires_at: new Date(resolvedExp).toISOString(),
                revoked_at: new Date(now).toISOString()
            });
        }
    } catch (e) {
        // Resilient even if mock Supabase in unit tests or offline before migration
    }
    return true;
}

async function isTokenRevoked(jti) {
    if (!jti || typeof jti !== 'string') return false;
    const cleanJti = jti.trim();
    if (!cleanJti) return false;

    const cachedExp = localRevokedJtis.get(cleanJti);
    if (cachedExp !== undefined) {
        if (cachedExp > Date.now()) {
            return true;
        }
        localRevokedJtis.delete(cleanJti);
        return false;
    }

    try {
        const supabase = getSupabaseClient();
        if (!supabase) return false;
        const { data, error } = await supabase
            .from('revoked_tokens')
            .select('jti, expires_at')
            .eq('jti', cleanJti)
            .maybeSingle();

        if (!error && data && data.jti) {
            const expMs = data.expires_at ? new Date(data.expires_at).getTime() : (Date.now() + 3600000);
            localRevokedJtis.set(cleanJti, expMs);
            return expMs > Date.now();
        }
    } catch (e) {
        // Non-fatal during unit test stubs or pre-migration window
    }
    return false;
}

module.exports = {
    revokeToken,
    isTokenRevoked,
    pruneExpiredRevocations
};
