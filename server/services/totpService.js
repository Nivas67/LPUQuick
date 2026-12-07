const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function deriveDomainSecret(purpose) {
    const base = String(
        process.env.ADMIN_SESSION_SECRET ||
        process.env.JWT_SECRET ||
        ''
    ).trim();
    if (base.length < 16) return null;
    return crypto.createHmac('sha256', base).update(`lpuquick:${purpose}`).digest();
}

function base32Encode(buf) {
    let bits = 0;
    let value = 0;
    let output = '';
    for (let i = 0; i < buf.length; i++) {
        value = (value << 8) | buf[i];
        bits += 8;
        while (bits >= 5) {
            output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) {
        output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }
    return output;
}

function base32Decode(str) {
    const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0;
    let value = 0;
    const out = [];
    for (let i = 0; i < clean.length; i++) {
        const idx = BASE32_ALPHABET.indexOf(clean[i]);
        if (idx === -1) continue;
        value = (value << 5) | idx;
        bits += 5;
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
    }
    return Buffer.from(out);
}

function generateTotpSecret() {
    return base32Encode(crypto.randomBytes(20));
}

function hotp(secretBase32, counter) {
    const key = base32Decode(secretBase32);
    if (!key.length) return null;
    const counterBuf = Buffer.alloc(8);
    counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
    counterBuf.writeUInt32BE(counter >>> 0, 4);
    const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const codeInt = ((hmac[offset] & 0x7f) << 24)
        | ((hmac[offset + 1] & 0xff) << 16)
        | ((hmac[offset + 2] & 0xff) << 8)
        | (hmac[offset + 3] & 0xff);
    return String(codeInt % 1000000).padStart(6, '0');
}

function verifyTotpCodeDetailed(secretBase32, code, windowSteps = 1, nowMs = Date.now(), minExclusiveStep = null) {
    const cleanCode = String(code || '').replace(/\s+/g, '').trim();
    if (!/^\d{6}$/.test(cleanCode) || !secretBase32) return { valid: false, step: null };
    const currentStep = Math.floor(nowMs / 1000 / 30);
    const codeBuf = Buffer.from(cleanCode, 'utf8');
    for (let offset = -windowSteps; offset <= windowSteps; offset++) {
        const candidateStep = currentStep + offset;
        if (minExclusiveStep !== null && candidateStep <= Number(minExclusiveStep)) {
            continue;
        }
        const candidate = hotp(secretBase32, candidateStep);
        if (!candidate) continue;
        const candBuf = Buffer.from(candidate, 'utf8');
        if (candBuf.length === codeBuf.length && crypto.timingSafeEqual(candBuf, codeBuf)) {
            return { valid: true, step: candidateStep };
        }
    }
    return { valid: false, step: null };
}

function verifyTotpCode(secretBase32, code, windowSteps = 1, nowMs = Date.now(), minExclusiveStep = null) {
    return verifyTotpCodeDetailed(secretBase32, code, windowSteps, nowMs, minExclusiveStep).valid;
}

function encryptMfaSecret(secretBase32) {
    const key = deriveDomainSecret('mfa-at-rest-v1');
    if (!key) throw new Error('MFA encryption secret is not configured.');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(String(secretBase32), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptMfaSecret(sealed) {
    if (!sealed || typeof sealed !== 'string') return null;
    const parts = sealed.split('.');
    if (parts.length !== 3) return null;
    const key = deriveDomainSecret('mfa-at-rest-v1');
    if (!key) return null;
    try {
        const iv = Buffer.from(parts[0], 'base64url');
        const tag = Buffer.from(parts[1], 'base64url');
        const enc = Buffer.from(parts[2], 'base64url');
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    } catch {
        return null;
    }
}

function generateRecoveryCodes(count = 6) {
    const rawCodes = [];
    const hashes = [];
    for (let i = 0; i < count; i++) {
        const code = `${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        rawCodes.push(code);
        hashes.push(crypto.createHash('sha256').update(code).digest('hex'));
    }
    return { rawCodes, hashes };
}

function hashRecoveryCode(code) {
    return crypto.createHash('sha256').update(String(code || '').trim().toUpperCase()).digest('hex');
}

function buildOtpAuthUri({ secret, email, issuer = 'LPUQuick Admin' }) {
    const label = encodeURIComponent(`${issuer}:${email || 'admin'}`);
    const encIssuer = encodeURIComponent(issuer);
    return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${encIssuer}&algorithm=SHA1&digits=6&period=30`;
}

function issueMfaChallengeToken(adminId) {
    const key = deriveDomainSecret('admin-mfa-challenge-v1');
    if (!key || !adminId) throw new Error('MFA signing secret is not configured.');
    const now = Date.now();
    const payload = Buffer.from(JSON.stringify({
        typ: 'admin_mfa_challenge',
        sub: String(adminId),
        jti: crypto.randomBytes(12).toString('hex'),
        iat: now,
        exp: now + 5 * 60 * 1000 // 5 minutes
    }), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', key).update(payload, 'utf8').digest('base64url');
    return `lpuquick_mfa_${payload}.${sig}`;
}

function verifyMfaChallengeToken(token) {
    if (!token || typeof token !== 'string' || !token.startsWith('lpuquick_mfa_')) return null;
    const key = deriveDomainSecret('admin-mfa-challenge-v1');
    if (!key) return null;
    const body = token.slice('lpuquick_mfa_'.length);
    const parts = body.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const expected = crypto.createHmac('sha256', key).update(parts[0], 'utf8').digest('base64url');
    const a = Buffer.from(parts[1], 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
        const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
        if (!payload || payload.typ !== 'admin_mfa_challenge' || !payload.sub || !payload.exp || Date.now() > payload.exp) {
            return null;
        }
        return payload;
    } catch {
        return null;
    }
}

module.exports = {
    generateTotpSecret,
    verifyTotpCode,
    verifyTotpCodeDetailed,
    encryptMfaSecret,
    decryptMfaSecret,
    generateRecoveryCodes,
    hashRecoveryCode,
    buildOtpAuthUri,
    issueMfaChallengeToken,
    verifyMfaChallengeToken
};
