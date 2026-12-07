function formatAdminPaymentDisplay(method, status) {
    const s = method ? String(method).trim() : '';
    const st = status ? String(status).trim().toLowerCase() : '';
    const isDone = st === 'delivered' || st === 'completed';

    if (!s) return isDone ? 'Cash' : 'Pay on Delivery';
    if (/^cash$/i.test(s)) return 'Cash';
    if (/^upi$/i.test(s)) return 'UPI';
    if (/^both/i.test(s)) return s;
    if (/cash\s*on\s*delivery/i.test(s) || /^cod$/i.test(s) || /^pod$/i.test(s) || /pay\s*on\s*delivery/i.test(s)) {
        if (isDone) return 'Cash';
        return 'Pay on Delivery';
    }
    return s;
}
window.formatAdminPaymentDisplay = formatAdminPaymentDisplay;
// Universal Admin Authentication Token Resolver
function getAdminAuthToken() {
    return localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token') || (typeof adminToken !== 'undefined' ? adminToken : '');
}
window.getAdminAuthToken = getAdminAuthToken;

// Universal HTML Escaping Utility for XSS Prevention
function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function escapeJsArg(str) {
    if (str === null || str === undefined) return '';
    return escapeHtml(
        String(str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
    );
}
function safeUrl(url, fallback = '') {
    if (!url || typeof url !== 'string') return fallback;
    const trimmed = url.trim();
    if (!trimmed) return fallback;
    if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
    return fallback;
}
function escapeCsvCell(val) {
    let s = String(val === null || val === undefined ? '' : val);
    if (/^[=+\-@\t\r]/.test(s)) {
        s = "'" + s;
    }
    return `"${s.replace(/"/g, '""')}"`;
}
window.escapeHtml = escapeHtml;
window.escapeHtmlStr = escapeHtml;
function sanitizeSafeMediaUrl(url, fallback = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60') {
    const raw = String(url || '').trim();
    if (!raw) return fallback;
    if (/^https?:\/\//i.test(raw) || raw.startsWith('/') || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(raw)) {
        return escapeHtml(raw);
    }
    return fallback;
}
window.escapeJsArg = escapeJsArg;
window.safeUrl = safeUrl;
window.escapeCsvCell = escapeCsvCell;

// Universal Authenticated Fetch Helper
function authFetch(url, options = {}) {
    let authHeaders = {};
    try {
        if (typeof getAuthHeaders === 'function') {
            authHeaders = getAuthHeaders();
        } else {
            const token = localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token');
            authHeaders = {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': 'Bearer ' + token, 'x-admin-token': token } : {})
            };
        }
    } catch (e) {
        authHeaders = { 'Content-Type': 'application/json' };
    }
    const headers = {
        ...authHeaders,
        ...(options.headers || {})
    };
    return fetch(url, { ...options, headers });
}
window.authFetch = authFetch;
window.adminFetch = authFetch;
var adminFetch = window.adminFetch;



// Multi-Theme High-Volume Web Audio Synthesizer Engine (Cha-Ching, QuickCommerce Pop, Courier Chirp, Arcade, Crystal Bell, Urgent Alarm)
let audioCtx = null;
let soundEnabled = localStorage.getItem('lpuquick_admin_sound') !== 'false';
let currentSoundTheme = localStorage.getItem('lpuquick_order_sound_theme') || 'cash_register';

// Generate 100% self-contained, offline base64 WAV chime data URI for HTML5 Audio fallback
function generateChimeWavDataUri() {
    const sampleRate = 22050;
    const duration = 0.8;
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    function writeString(offset, string) {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    }

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    for (let i = 0; i < numSamples; i++) {
        const t = i / sampleRate;
        const decay = Math.exp(-t * 4.5);
        const s1 = Math.sin(2 * Math.PI * 987.77 * t);
        const s2 = Math.sin(2 * Math.PI * 1318.51 * t);
        const s3 = Math.sin(2 * Math.PI * 1975.53 * t);
        const sample = Math.max(-1, Math.min(1, (s1 * 0.45 + s2 * 0.35 + s3 * 0.2) * decay));
        view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return 'data:audio/wav;base64,' + btoa(binary);
}

// Initialize audio element with zero-latency synthesized sound source
try {
    const fallbackAudio = document.getElementById('order-chime');
    if (fallbackAudio && !fallbackAudio.src) {
        fallbackAudio.src = generateChimeWavDataUri();
    }
} catch (e) { }

function getAudioContext() {
    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
            audioCtx = new AudioContextClass();
        }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => { });
    }
    return audioCtx;
}

// Full interactive audio unlocker to bypass strict browser autoplay policies
function unlockAudioEngine() {
    const ctx = getAudioContext();
    if (ctx) {
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => { });
        }
        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            gain.gain.value = 0.0001; // Micro inaudible burst to unlock browser policy
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(0);
            osc.stop(ctx.currentTime + 0.01);
        } catch (e) { }
    }
    const fallbackAudio = document.getElementById('order-chime');
    if (fallbackAudio) {
        try {
            if (!fallbackAudio.src) fallbackAudio.src = generateChimeWavDataUri();
            fallbackAudio.volume = 1.0;
        } catch (e) { }
    }
    const banner = document.getElementById('audio-unlock-banner');
    if (banner) banner.classList.add('hidden');
}

// Automatically unlock AudioContext on user's first interaction
['click', 'touchstart', 'keydown', 'mousedown', 'pointerdown'].forEach(evt => {
    document.addEventListener(evt, unlockAudioEngine, { passive: true });
});

// Master Sound Synthesizer (High Volume, Dual Oscillator)
function playCampusChime(theme = currentSoundTheme) {
    if (!soundEnabled) return;

    // Visual chime indicator on sound icon
    const icon = document.getElementById('sound-icon');
    if (icon) {
        icon.classList.add('animate-bounce', 'text-emerald-500');
        setTimeout(() => icon.classList.remove('animate-bounce', 'text-emerald-500'), 1500);
    }

    // Haptic vibration feedback on mobile/tablets
    try {
        if (navigator.vibrate) navigator.vibrate([250, 100, 250]);
    } catch (e) { }

    // Trigger HTML5 Audio Element fallback
    try {
        let fallbackAudio = document.getElementById('order-chime');
        if (!fallbackAudio) {
            fallbackAudio = document.createElement('audio');
            fallbackAudio.id = 'order-chime';
            fallbackAudio.src = generateChimeWavDataUri();
            document.body.appendChild(fallbackAudio);
        } else if (!fallbackAudio.src) {
            fallbackAudio.src = generateChimeWavDataUri();
        }
        fallbackAudio.currentTime = 0;
        fallbackAudio.volume = 1.0;
        const playPromise = fallbackAudio.play();
        if (playPromise !== undefined) {
            playPromise.catch(() => { });
        }
    } catch (e) { }

    try {
        const ctx = getAudioContext();
        if (!ctx) return;

        const playSynthesized = () => {
            const now = ctx.currentTime;
            if (theme === 'cash_register') {
                // Theme 1: High Volume Cash Register "Cha-Ching" + Metallic Shimmer
                // Lever Click
                const osc0 = ctx.createOscillator();
                const gain0 = ctx.createGain();
                osc0.type = 'triangle';
                osc0.frequency.setValueAtTime(400, now);
                osc0.frequency.exponentialRampToValueAtTime(1600, now + 0.05);
                gain0.gain.setValueAtTime(0.7, now);
                gain0.gain.exponentialRampToValueAtTime(0.01, now + 0.06);
                osc0.connect(gain0);
                gain0.connect(ctx.destination);
                osc0.start(now);
                osc0.stop(now + 0.06);

                // Cha-Ching Ring Note (B5 -> E6)
                const osc1 = ctx.createOscillator();
                const gain1 = ctx.createGain();
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(987.77, now + 0.05);
                osc1.frequency.exponentialRampToValueAtTime(1318.51, now + 0.12);
                gain1.gain.setValueAtTime(0, now + 0.05);
                gain1.gain.linearRampToValueAtTime(0.9, now + 0.08);
                gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
                osc1.connect(gain1);
                gain1.connect(ctx.destination);
                osc1.start(now + 0.05);
                osc1.stop(now + 0.8);

                // High Coin Harmonic Ring (1975Hz - B6)
                const osc2 = ctx.createOscillator();
                const gain2 = ctx.createGain();
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(1975.53, now + 0.09);
                gain2.gain.setValueAtTime(0, now + 0.09);
                gain2.gain.linearRampToValueAtTime(0.75, now + 0.12);
                gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
                osc2.connect(gain2);
                gain2.connect(ctx.destination);
                osc2.start(now + 0.09);
                osc2.stop(now + 1.1);

            } else if (theme === 'swiggy_pop') {
                // Theme 2: QuickCommerce Pop (C5 -> E5 -> G5 -> C6)
                const notes = [523.25, 659.25, 783.99, 1046.50];
                notes.forEach((f, idx) => {
                    const t = now + (idx * 0.07);
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(f, t);
                    gain.gain.setValueAtTime(0, t);
                    gain.gain.linearRampToValueAtTime(0.85, t + 0.015);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(t);
                    osc.stop(t + 0.28);
                });

            } else if (theme === 'express_beep') {
                // Theme 3: Courier Delivery Double-Chirp (1760Hz -> 2093Hz)
                [0, 0.12].forEach(offset => {
                    const t = now + offset;
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(1760, t);
                    osc.frequency.exponentialRampToValueAtTime(2093, t + 0.06);
                    gain.gain.setValueAtTime(0, t);
                    gain.gain.linearRampToValueAtTime(0.8, t + 0.01);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(t);
                    osc.stop(t + 0.1);
                });

            } else if (theme === 'arcade_ding') {
                // Theme 4: Arcade Level-Up Victory Ding (A4 -> C#5 -> E5 -> A5)
                const notes = [440, 554.37, 659.25, 880];
                notes.forEach((f, idx) => {
                    const t = now + (idx * 0.06);
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(f, t);
                    gain.gain.setValueAtTime(0, t);
                    gain.gain.linearRampToValueAtTime(0.85, t + 0.01);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(t);
                    osc.stop(t + 0.35);
                });

            } else if (theme === 'urgent_alarm') {
                // Theme 6: Urgent Delivery Triple Alert (High Siren Pulsing)
                [0, 0.15, 0.30].forEach(offset => {
                    const t = now + offset;
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(880, t);
                    osc.frequency.setValueAtTime(1320, t + 0.06);
                    gain.gain.setValueAtTime(0.6, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(t);
                    osc.stop(t + 0.12);
                });

            } else {
                // Theme 5: Crystal Bell Dual Chime (E5 -> A5 -> C#6 -> E6)
                const osc1 = ctx.createOscillator();
                const gain1 = ctx.createGain();
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(659.25, now);
                osc1.frequency.exponentialRampToValueAtTime(880.0, now + 0.08);
                gain1.gain.setValueAtTime(0, now);
                gain1.gain.linearRampToValueAtTime(0.8, now + 0.02);
                gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
                osc1.connect(gain1);
                gain1.connect(ctx.destination);
                osc1.start(now);
                osc1.stop(now + 0.7);

                const osc2 = ctx.createOscillator();
                const gain2 = ctx.createGain();
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(1108.73, now + 0.1);
                osc2.frequency.exponentialRampToValueAtTime(1318.51, now + 0.2);
                gain2.gain.setValueAtTime(0, now + 0.1);
                gain2.gain.linearRampToValueAtTime(0.85, now + 0.13);
                gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
                osc2.connect(gain2);
                gain2.connect(ctx.destination);
                osc2.start(now + 0.1);
                osc2.stop(now + 1.1);
            }
        };

        if (ctx.state === 'suspended') {
            ctx.resume().then(playSynthesized).catch(playSynthesized);
        } else {
            playSynthesized();
        }

    } catch (e) {
        console.warn('[Audio Synthesizer Error]:', e);
    }
}

function changeSoundTheme(newTheme) {
    currentSoundTheme = newTheme;
    localStorage.setItem('lpuquick_order_sound_theme', newTheme);
    getAudioContext();
    if (!soundEnabled) {
        soundEnabled = true;
        localStorage.setItem('lpuquick_admin_sound', 'true');
        updateSoundUI();
    }
    playCampusChime(newTheme);
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    localStorage.setItem('lpuquick_admin_sound', soundEnabled ? 'true' : 'false');
    updateSoundUI();
    if (soundEnabled) {
        getAudioContext();
        playCampusChime();
    }
}

function testCampusSound() {
    getAudioContext();
    if (!soundEnabled) {
        soundEnabled = true;
        localStorage.setItem('lpuquick_admin_sound', 'true');
        updateSoundUI();
    }
    playCampusChime(currentSoundTheme);
}

function updateSoundUI() {
    const btn = document.getElementById('btn-sound-toggle');
    const icon = document.getElementById('sound-icon');
    const text = document.getElementById('sound-status-text');
    const select = document.getElementById('sound-theme-select');

    if (select) {
        select.value = currentSoundTheme;
    }

    if (!btn || !icon || !text) return;

    if (soundEnabled) {
        btn.className = 'bg-[#e6f4ea] hover:bg-[#ceead6] text-[#137333] px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm';
        icon.textContent = 'volume_up';
        text.textContent = 'Sound: ON';
    } else {
        btn.className = 'bg-[#fce8e6] hover:bg-[#fad2cf] text-[#c5221f] px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm';
        icon.textContent = 'volume_off';
        text.textContent = 'Sound: OFF';
    }
}

// State & Auth Token with LocalStorage Resilience
let activeView = 'dashboard';
let productsCache = [];
let ordersCache = [];
let customersCache = [];
let blacklistCache = [];

try {
    const savedOrders = localStorage.getItem('lpuquick_admin_orders_cache');
    if (savedOrders) ordersCache = JSON.parse(savedOrders);
    const savedProducts = localStorage.getItem('lpuquick_admin_products_cache');
    if (savedProducts) productsCache = JSON.parse(savedProducts);
} catch (e) { }

// Proactively calculate and display accurate real-time revenue and KPIs immediately on script execution
if (typeof window !== 'undefined') {
    const triggerInitialKpiSync = () => {
        try {
            if (typeof updateDailyRevenue === 'function') updateDailyRevenue();
            if (typeof updateKpiCountersFromCache === 'function') updateKpiCountersFromCache();
        } catch (e) { }
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', triggerInitialKpiSync);
    } else {
        setTimeout(triggerInitialKpiSync, 0);
    }
}

let clientLockState = null;
let lockTickerInterval = null;
let profitLocked = true;
let currentDrawerOrderId = null;
let realtimeWs = null;

// Read token securely from localStorage or sessionStorage
let adminToken = localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token') || '';
let currentAdminProfile = null;
try {
    const savedProf = localStorage.getItem('lpuquick_admin_profile');
    if (savedProf) currentAdminProfile = JSON.parse(savedProf);
} catch (e) { }

function isPlatformOwner(profile = currentAdminProfile) {
    if (!profile) return false;
    const roles = Array.isArray(profile.roles) ? profile.roles : [profile.role || ''];
    return Boolean(
        profile.is_owner === true ||
        profile.role === 'owner' ||
        roles.includes('owner') ||
        profile.id === 'nivas_naidu_ad' ||
        (profile.email && profile.email.toLowerCase() === 'nivasnaiduad@lpu-quick.com') ||
        profile.id === 'user_admin_bh13' ||
        (profile.email && profile.email.toLowerCase() === 'admin@lpu.in')
    );
}

function normHostelToken(h) {
    return String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function canonicalAdminHostel(h) {
    if (!h) return '';
    const str = String(h).trim().toUpperCase();
    if (str === 'ALL') return 'ALL';
    const m = str.match(/^(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i) || str.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
    return m ? `${m[1].toUpperCase()}-${m[2]}` : str;
}

function isGlobalCampusCatalogItem(product) {
    if (!product) return false;
    if (Array.isArray(product.assigned_hostels) && product.assigned_hostels.length > 0) return false;
    if (typeof product.is_campus_baseline === 'boolean') return product.is_campus_baseline;
    const originNorm = normHostelToken(product.origin_hostel || product.hostel_id || 'BH-13');
    return originNorm === 'BH13' || originNorm === 'ALL' || originNorm === 'CAMPUS';
}

function setProductCatalogInputsLocked(locked) {
    const isLocked = Boolean(locked);
    const catalogIds = [
        'form-product-name',
        'form-product-category',
        'form-product-subcategory',
        'form-product-subcategory-custom',
        'form-product-cost',
        'form-product-price',
        'form-product-mrp',
        'form-product-prep-time',
        'form-product-image',
        'form-product-file',
        'form-product-desc'
    ];
    catalogIds.forEach(fid => {
        const el = document.getElementById(fid);
        if (!el) return;
        el.disabled = isLocked;
        el.classList.toggle('bg-gray-100', isLocked);
        el.classList.toggle('opacity-75', isLocked);
        el.classList.toggle('cursor-not-allowed', isLocked);
    });
    const dropzone = document.getElementById('product-dropzone');
    if (dropzone) {
        dropzone.classList.toggle('pointer-events-none', isLocked);
        dropzone.classList.toggle('opacity-60', isLocked);
    }
    const removePhotoBtn = document.getElementById('btn-remove-photo');
    if (removePhotoBtn) {
        removePhotoBtn.disabled = isLocked;
        removePhotoBtn.classList.toggle('hidden', isLocked);
    }
    const foodSection = document.getElementById('modal-food-hostels-section');
    if (foodSection) {
        foodSection.querySelectorAll('button').forEach(btn => {
            btn.disabled = isLocked;
            btn.classList.toggle('opacity-50', isLocked);
            btn.classList.toggle('pointer-events-none', isLocked);
        });
    }
    let lockNote = document.getElementById('modal-global-lock-note');
    if (isLocked) {
        if (!lockNote) {
            lockNote = document.createElement('div');
            lockNote.id = 'modal-global-lock-note';
            lockNote.className = 'p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900';
            const formEl = document.getElementById('product-form');
            if (formEl) formEl.insertBefore(lockNote, formEl.firstChild);
        }
        lockNote.textContent = 'Global campus catalog item: Name, price, category, and image are managed by the Platform Owner. You can update Stock & Availability for your assigned hostel(s) below.';
        lockNote.classList.remove('hidden');
    } else if (lockNote) {
        lockNote.classList.add('hidden');
    }
}

function applyAdminRolePermissions(profile) {
    if (!profile) return 'dashboard';
    currentAdminProfile = profile;
    try {
        localStorage.setItem('lpuquick_admin_profile', JSON.stringify(profile));
    } catch (e) { }

    const roles = Array.isArray(profile.roles) ? profile.roles : ['store_manager'];
    const isOwner = isPlatformOwner(profile);

    // Strict Privacy & Role-Based Security: Financial Intelligence is strictly owner-only
    const finCard = document.getElementById('financial-security-card');
    if (finCard) {
        finCard.classList.toggle('hidden', !isOwner);
    }
    document.querySelectorAll('.owner-only-col').forEach(el => {
        el.classList.toggle('hidden', !isOwner);
    });

    // Update bottom left profile bar
    const nameEl = document.getElementById('admin-user-display');
    const roleEl = document.getElementById('admin-role-display');
    const avatarEl = document.getElementById('admin-user-avatar');

    if (nameEl) nameEl.textContent = profile.name || 'Admin';
    if (roleEl) {
        if (isOwner) {
            roleEl.textContent = 'Owner • Super Admin';
            roleEl.className = 'text-[10px] text-amber-700 font-bold truncate';
        } else {
            const roleLabels = [];
            if (roles.includes('store_manager')) roleLabels.push('Store Mgr');
            if (roles.includes('inventory_manager')) roleLabels.push('Inventory');
            if (roles.includes('delivery_person')) roleLabels.push('Delivery');
            const myHostels = (profile.assigned_hostels && profile.assigned_hostels.length > 0)
                ? profile.assigned_hostels
                : (profile.assigned_hostel_id ? [profile.assigned_hostel_id] : []);
            const hostelTag = myHostels.length > 0 ? ` • ${myHostels.join(', ')}` : '';
            roleEl.textContent = (roleLabels.join(' • ') || 'Staff Member') + hostelTag;
            roleEl.className = 'text-[10px] text-[#1a73e8] font-semibold truncate';
        }
    }
    if (avatarEl) {
        avatarEl.textContent = isOwner ? '👑' : (profile.name ? profile.name[0].toUpperCase() : 'A');
        avatarEl.className = `w-8 h-8 rounded-full ${isOwner ? 'bg-amber-500' : 'bg-[#1a73e8]'} text-white flex items-center justify-center text-xs font-bold shrink-0`;
    }

    // Top Bar Assigned Hostel Indicator
    const topBadge = document.getElementById('top-hostel-badge');
    const topName = document.getElementById('top-hostel-name');
    const mobHostel = document.getElementById('top-hostel-name-mobile');
    if (topBadge && topName) {
        const myHostels = (profile.assigned_hostels && profile.assigned_hostels.length > 0)
            ? profile.assigned_hostels
            : (profile.assigned_hostel_id ? [profile.assigned_hostel_id] : []);
        if (!isOwner && myHostels.length > 0) {
            const hLabel = myHostels.length > 2
                ? `${myHostels.slice(0, 2).join(', ')} +${myHostels.length - 2}`
                : myHostels.join(', ');
            topName.textContent = `${hLabel} Dark-Store`;
            if (mobHostel) mobHostel.textContent = hLabel;
            topBadge.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0066cc] border border-blue-200';
            topBadge.classList.remove('hidden');
        } else if (isOwner) {
            topName.textContent = 'All Campus Hostels (Owner)';
            if (mobHostel) mobHostel.textContent = 'All Hostels';
            topBadge.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300';
            topBadge.classList.remove('hidden');
        } else {
            topBadge.classList.add('hidden');
        }
    }

    // Filter sidebar navigation buttons based on data-required-role & owner restrictions
    document.querySelectorAll('#desktop-nav .nav-item, .nav-item, .owner-only-nav, [data-required-role]').forEach(btn => {
        const req = btn.dataset?.requiredRole || '';
        const view = btn.dataset?.view || '';
        const isOwnerOnly = (btn.classList.contains('owner-only-nav') || req === 'owner' || view === 'hostel-groups' || view === 'employees' || view === 'staff' || view === 'hostels' || view === 'daily-revenue' || view === 'backup' || view === 'advertisements' || view === 'offers-charges' || view === 'customer-notifications') && view !== 'food-dept';

        if (isOwnerOnly && !isOwner) {
            btn.classList.add('hidden');
            return;
        }

        if (req === 'all' || !req) {
            btn.classList.remove('hidden');
        } else if (isOwner) {
            btn.classList.remove('hidden');
        } else {
            const allowed = req.split(',').map(s => s.trim());
            const canGroceryPerm = (view === 'products' || view === 'inventory') && Boolean(profile.permissions && profile.permissions.can_manage_grocery_inventory);
            const hasAccess = allowed.some(r => roles.includes(r)) || canGroceryPerm;
            btn.classList.toggle('hidden', !hasAccess);
        }
    });

    // Multi-Hostel Restrictions: Populate and set appropriate filters for Store Managers
    if (typeof populateHostelDropdowns === 'function') {
        populateHostelDropdowns();
    }
    const myAssignedHostels = (profile.assigned_hostels && profile.assigned_hostels.length > 0)
        ? profile.assigned_hostels
        : (profile.assigned_hostel_id ? [profile.assigned_hostel_id] : []);
    if (!isOwner) {
        if (myAssignedHostels.length === 1) {
            const single = myAssignedHostels[0];
            ['products-hostel-filter', 'inventory-hostel-filter', 'orders-hostel-filter', 'dr-hostel-filter', 'lock-hostel-filter'].forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.value = single;
                    el.disabled = true;
                }
            });
            if (typeof activeAdminHostelFilter !== 'undefined') {
                activeAdminHostelFilter.orders = single;
                activeAdminHostelFilter.products = single;
                activeAdminHostelFilter.inventory = single;
                activeAdminHostelFilter.clientLock = single;
            }
        } else if (myAssignedHostels.length > 1) {
            // Enable selector so admin can view all assigned hostels or pick a specific one
            ['products-hostel-filter', 'inventory-hostel-filter', 'orders-hostel-filter', 'dr-hostel-filter', 'lock-hostel-filter'].forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.disabled = false;
                    el.value = 'ALL';
                }
            });
            if (typeof activeAdminHostelFilter !== 'undefined') {
                activeAdminHostelFilter.orders = 'ALL';
                activeAdminHostelFilter.products = 'ALL';
                activeAdminHostelFilter.inventory = 'ALL';
                activeAdminHostelFilter.clientLock = 'ALL';
            }
        }
    }

    // Pick appropriate starting view if current activeView is disallowed
    let initialView = 'dashboard';
    if (!isOwner) {
        if (!roles.includes('store_manager')) {
            if (roles.includes('delivery_person')) {
                initialView = 'orders';
            } else if (roles.includes('inventory_manager')) {
                initialView = 'inventory';
            }
        }
    }
    return initialView;
}

function getAdminAuthToken() {
    return localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token') || (typeof adminToken !== 'undefined' ? adminToken : '');
}
window.getAdminAuthToken = getAdminAuthToken;

// Headers for protected API calls
function getAuthHeaders(extra = {}) {
    const token = getAdminAuthToken();
    const headers = {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0',
        ...extra
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
        headers['x-admin-token'] = token;
        headers['x-admin-key'] = token;
    }
    return headers;
}

let isHandlingAuthError = false;
function handleAdminAuthError(res) {
    if (isHandlingAuthError) return;
    // CRITICAL: HTTP 403 Forbidden is a permission refusal for a sub-resource, NOT session death!
    // Never clear credentials or force logout on 403!
    if (res && res.status === 403) {
        console.warn('[Admin Auth] Access forbidden (403) for requested endpoint. Session preserved.');
        showToast('⚠️ You do not have permission to access this section.', 'warning');
        return;
    }
    isHandlingAuthError = true;
    console.warn('[Admin Auth] Session invalid or expired (401). Verifying session before action...');

    // Resilient verification: Check with server before wiping token to prevent logout on transient spikes
    const currentToken = localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token') || adminToken;
    if (currentToken) {
        fetch('/api/admin/verify', {
            headers: { 'Authorization': `Bearer ${currentToken}`, 'x-admin-token': currentToken }
        }).then(vRes => {
            if (vRes.ok) {
                console.info('[Admin Auth] Session re-verified successfully. Token preserved.');
                isHandlingAuthError = false;
                return;
            }
            performLogout();
        }).catch(() => {
            console.warn('[Admin Auth] Transient network disconnect. Session preserved.');
            isHandlingAuthError = false;
        });
    } else {
        performLogout();
    }

    function performLogout() {
        try {
            localStorage.removeItem('lpuquick_admin_token');
            sessionStorage.removeItem('lpuquick_admin_token');
            localStorage.removeItem('lpuquick_admin_products_cache');
            localStorage.removeItem('lpuquick_admin_orders_cache');
            adminToken = '';
            productsCache = [];
            ordersCache = [];
            if (typeof recentStockUpdates !== 'undefined') recentStockUpdates.clear();
            if (typeof inflightStockMutations !== 'undefined') inflightStockMutations.clear();
        } catch (e) {}
        updateConnectionStatus(false, 'Auth Required');
        showToast('⚠️ Admin session authorization required. Please sign in.', 'error');
        setTimeout(() => {
            showLoginModal();
            const errBox = document.getElementById('login-error-box');
            const errTxt = document.getElementById('login-error-text');
            if (errBox) errBox.classList.remove('hidden');
            if (errTxt) errTxt.textContent = 'Session authorization expired. Please enter password to reconnect live orders.';
            isHandlingAuthError = false;
        }, 400);
    }
}

// Resilient fetch wrapper with timeout prevention and auth error detection
async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(timer);
        if (res.status === 401) {
            handleAdminAuthError(res);
        }
        return res;
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}

// Global Customer Display Name Formatter (Extracts verified names or clean email prefixes)
function formatCustomerDisplayName(o) {
    if (!o) return 'Student';
    const rawName = o.customer_name;
    if (rawName && typeof rawName === 'string') {
        const trimmed = rawName.trim();
        const lower = trimmed.toLowerCase();
        if (trimmed.length > 1 &&
            !lower.startsWith('user_') &&
            !lower.startsWith('order_') &&
            !lower.startsWith('guest_') &&
            lower !== 'customer' &&
            lower !== 'student' &&
            lower !== 'campus student' &&
            lower !== 'campus resident' &&
            lower !== 'lpu student' &&
            lower !== 'anonymous' &&
            lower !== 'legacy order') {
            return trimmed;
        }
    }

    const email = (o.customer_email && !o.customer_email.endsWith('@lpu.in')) ? o.customer_email : (o.customer_email || '');
    if (email && typeof email === 'string' && email.includes('@')) {
        const emailPrefix = email.split('@')[0].trim();
        if (emailPrefix && !emailPrefix.toLowerCase().startsWith('user_')) {
            const formatted = emailPrefix.replace(/[._-]/g, ' ').split(' ')
                .filter(Boolean)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ');
            if (formatted.length > 0) return formatted;
        }
    }

    const phone = o.customer_phone;
    if (phone && typeof phone === 'string' && phone.replace(/\D/g, '').length >= 10) {
        return `Student (+91 ${phone.replace(/\D/g, '').slice(-10)})`;
    }

    if (email && typeof email === 'string' && email.includes('@')) {
        return email.split('@')[0];
    }

    const uid = o.user_id;
    if (uid && typeof uid === 'string') {
        return `Student (${uid.replace('user_', '').slice(0, 8).toUpperCase()})`;
    }

    return 'Student';
}

// Mobile Drawer & Off-Canvas Navigation Controller
window.toggleMobileMenu = function (forceState) {
    const aside = document.getElementById('admin-sidebar') || document.querySelector('aside');
    const backdrop = document.getElementById('mobile-sidebar-backdrop');
    if (!aside) return;

    const isCurrentlyOpen = !aside.classList.contains('-translate-x-full');
    const shouldOpen = (typeof forceState === 'boolean') ? forceState : !isCurrentlyOpen;

    if (shouldOpen) {
        aside.classList.remove('-translate-x-full');
        if (backdrop) {
            backdrop.classList.remove('hidden');
            requestAnimationFrame(() => backdrop.classList.remove('opacity-0'));
        }
        document.body.classList.add('overflow-hidden');
    } else {
        aside.classList.add('-translate-x-full');
        if (backdrop) {
            backdrop.classList.add('opacity-0');
            setTimeout(() => backdrop.classList.add('hidden'), 250);
        }
        document.body.classList.remove('overflow-hidden');
    }
};

// Global helper to keep pending order badges in sync across desktop and mobile bottom bar
function updatePendingOrdersBadge(count) {
    const val = Number(count) || 0;
    const desktopBadge = document.getElementById('nav-pending-badge');
    const mobileBadge = document.getElementById('mobile-nav-orders-badge');
    [desktopBadge, mobileBadge].forEach(badge => {
        if (badge) {
            badge.textContent = val;
            badge.classList.toggle('hidden', val <= 0);
        }
    });
}
window.updatePendingOrdersBadge = updatePendingOrdersBadge;

// View Navigation
function switchView(viewName) {
    if (!adminToken || !currentAdminProfile) {
        showLoginModal();
        return;
    }
    // Role-based view protection
    if (currentAdminProfile && !isPlatformOwner(currentAdminProfile)) {
        const roles = currentAdminProfile.roles || [];
        const viewRoles = {
            'client-lock': ['owner', 'store_manager'],
            'products': ['owner', 'store_manager', 'inventory_manager'],
            'inventory': ['owner', 'store_manager', 'inventory_manager'],
            'orders': ['owner', 'store_manager', 'delivery_person'],
            'earnings': ['owner', 'store_manager', 'delivery_person'],
            'daily-revenue': ['owner'],
            'customers': ['owner', 'store_manager'],
            'blacklist': ['owner', 'store_manager'],
            'analytics': ['owner', 'store_manager'],
            'staff': ['owner'],
            'employees': ['owner'],
            'advertisements': ['owner'],
            'backup': ['owner'],
            'settings': ['owner'],
            'hostels': ['owner'],
            'hostel-groups': ['owner'],
            'hostel-overview': ['owner', 'store_manager'],
            'offers-charges': ['owner'],
            'payment-management': ['owner'],
            'customer-notifications': ['owner'],
            'upi-config': ['owner'],
            'food-dept': ['owner', 'store_manager', 'cook', 'food_department', 'food'],
            'partners-overview': ['owner'],
            'partners-add': ['owner'],
            'partners-manage': ['owner'],
            'partners-hostels': ['owner'],
            'partners-investments': ['owner'],
            'partners-profits': ['owner'],
            'partners-payments': ['owner'],
            'partners-reports': ['owner'],
            'order-mode-management': ['owner'],
            'takeaway-fee-settings': ['owner']
        };

        const required = viewRoles[viewName];
        if (required && !required.some(r => roles.includes(r))) {
            showToast('Access restricted for your staff role', 'warning');
            const fallback = (roles.includes('cook') || roles.includes('food_department') || roles.includes('food')) ? 'food-dept' : (roles.includes('delivery_person') ? 'orders' : (roles.includes('inventory_manager') ? 'inventory' : 'dashboard'));
            if (viewName !== fallback) {
                switchView(fallback);
                return;
            }
        }
    }

    activeView = viewName;
    document.querySelectorAll('#main-content > div').forEach(el => el.classList.add('hidden'));

    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    // Sync Mobile Bottom Navigation Active Highlight
    document.querySelectorAll('.mobile-nav-item').forEach(btn => {
        const isCurrent = btn.dataset.view === viewName;
        btn.classList.toggle('active', isCurrent);
        btn.classList.toggle('text-[#0066cc]', isCurrent);
        btn.classList.toggle('text-[#5c5f60]', !isCurrent);
        const label = btn.querySelector('span:last-child');
        if (label) {
            label.classList.toggle('font-bold', isCurrent);
            label.classList.toggle('font-medium', !isCurrent);
        }
    });

    const titles = {
        'dashboard': 'Dashboard Overview',
        'client-lock': 'Client Dashboard Control & Store Availability',
        'products': 'Product Catalog Management',
        'inventory': 'Real-Time Inventory & Stock',
        'orders': 'Campus Orders Queue',
        'earnings': 'Delivery Partner Earnings & Shift Statistics',
        'daily-revenue': 'Daily Revenue & Net Profit Intelligence (Owner Only)',
        'customers': 'Student Customer Directory',
        'blacklist': 'Blacklist & Fraud Prevention',
        'analytics': 'Business Analytics & Reports',
        'staff': 'Admin Team & Access Levels',
        'advertisements': 'Promotional Advertisements & Posters',
        'backup': 'Backup & Disaster Recovery (0 - 100)',
        'settings': 'Store Settings',
        'hostels': 'Campus Hostels & Dark Stores (Owner Only)',
        'hostel-groups': 'Hostel Group Management & Shared Inventory (Owner Only)',
        'hostel-overview': 'Selected Hostel Overview & 360° Intelligence',
        'employees': 'Employees & Dark Store Roster',
        'offers-charges': 'Offers & Charges — Global Pricing & Offer Rules (Owner Only)',
        'payment-management': 'Payment & Refund Management (Super Admin Only)',
        'customer-notifications': 'Customer Broadcast & Push Notifications (Super Admin Only)',
        'upi-config': 'UPI Gateway & Merchant Configuration (Super Admin Only)',
        'food-dept': 'Food Department & Kitchen Operations',
        'partners-overview': 'Partnership Management Hub — Executive Overview',
        'partners-add': 'Add New Business Partner',
        'partners-manage': 'Partner Directory & Management',
        'partners-hostels': 'Campus Hostel Assignment Matrix',
        'partners-investments': 'Partner Investment Management',
        'partners-profits': 'Profit Management & Operational Expense Ledger',
        'partners-payments': 'Partner Payments & Settlement History',
        'partners-reports': 'Partnership Financial Reports & Statements',
        'order-mode-management': 'Order Mode Management (Delivery & Takeaway Controls)',
        'takeaway-fee-settings': 'Takeaway Maintenance Fee Settings'
    };
    const currentTitle = titles[viewName] || 'Dashboard';
    const topTitle = document.getElementById('top-title');
    if (topTitle) topTitle.textContent = currentTitle;
    const topTitleMob = document.getElementById('top-title-mobile');
    if (topTitleMob) topTitleMob.textContent = currentTitle;

    // Automatically close off-canvas drawer on mobile navigation selection
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
        toggleMobileMenu(false);
    }

    if (viewName === 'dashboard') loadDashboard();
    else if (viewName === 'client-lock') loadClientLockState();
    else if (viewName === 'products') loadProducts();
    else if (viewName === 'inventory') loadInventory();
    else if (viewName === 'orders') loadOrders();
    else if (viewName === 'earnings') loadDeliveryEarnings();
    else if (viewName === 'daily-revenue') loadDailyRevenueView();
    else if (viewName === 'customers') loadCustomers();
    else if (viewName === 'blacklist') loadBlacklistData();
    else if (viewName === 'analytics') loadAnalytics();
    else if (viewName === 'staff') loadStaffList();
    else if (viewName === 'advertisements') loadAdvertisementsView();
    else if (viewName === 'backup') loadBackupDashboard();
    else if (viewName === 'hostels') loadHostels();
    else if (viewName === 'hostel-overview') {
        if (!isPlatformOwner()) {
            showToast('Access restricted: Selected Hostel Overview is owner-confidential', 'error');
            switchView('dashboard');
            return;
        }
        loadHostelOverview();
    }
    else if (viewName === 'hostel-groups') loadHostelGroups();
    else if (viewName === 'employees') loadEmployeesList();
    else if (viewName === 'offers-charges') loadOffersChargesView();
    else if (viewName === 'payment-management') loadPaymentManagementView();
    else if (viewName === 'customer-notifications') loadBroadcastNotificationsData();
    else if (viewName === 'upi-config') loadUpiConfigView();
    else if (viewName === 'food-dept') loadFoodDeptAdmin();
    else if (viewName === 'partners-overview') loadPartnerOverview();
    else if (viewName === 'partners-add') initAddPartnerView();
    else if (viewName === 'partners-manage') loadPartnersList();
    else if (viewName === 'partners-hostels') loadHostelsMatrix();
    else if (viewName === 'partners-investments') loadPartnerInvestments();
    else if (viewName === 'partners-profits') loadPartnerProfits();
    else if (viewName === 'partners-payments') loadPartnerPayments();
    else if (viewName === 'partners-reports') loadPartnerReports();
    else if (viewName === 'order-mode-management') loadOrderModeManagement();
    else if (viewName === 'takeaway-fee-settings') loadTakeawayFeeSettings();

    try {
        if (typeof window !== 'undefined' && window.location.hash.replace(/^#\/?/, '') !== viewName) {
            history.replaceState(null, '', `#${viewName}`);
        }
    } catch (e) { }
}

// Automatic Hash-Based View Router for Admin Portal (/admin#upi-config, /admin#payment-management)
if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', () => {
        const hash = window.location.hash.replace(/^#\/?/, '');
        if (hash && hash !== activeView && typeof switchView === 'function') switchView(hash);
    });
    const triggerHashRoute = () => {
        let route = window.location.hash.replace(/^#\/?/, '');
        if (!route && window.location.pathname) {
            const cleanPath = window.location.pathname.replace(/^\/admin\/?/, '').split('/')[0];
            if (cleanPath && cleanPath !== 'index.html' && cleanPath !== 'admin') {
                route = cleanPath;
            }
        }
        if (route && typeof switchView === 'function') {
            setTimeout(() => switchView(route), 150);
        }
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', triggerHashRoute);
    } else {
        setTimeout(triggerHashRoute, 150);
    }
}


// Master Live Real-Time Refresh Controller
async function refreshCurrentView() {
    const refreshBtn = document.getElementById('btn-header-refresh');
    const refreshIcon = document.getElementById('btn-header-refresh-icon') || refreshBtn?.querySelector('.material-symbols-outlined');
    const mainContent = document.getElementById('main-content');

    if (refreshIcon) refreshIcon.classList.add('animate-spin');
    if (refreshBtn) refreshBtn.disabled = true;
    if (mainContent) mainContent.style.opacity = '0.6';

    try {
        // Burst backend cache so fresh queries run against Supabase
        try {
            await Promise.allSettled([
                fetchWithTimeout(`/api/orders/admin/invalidate-cache?_t=${Date.now()}`, {
                    method: 'POST',
                    headers: getAuthHeaders()
                }, 3000),
                fetchWithTimeout(`/api/products/admin/invalidate-cache?_t=${Date.now()}`, {
                    method: 'POST',
                    headers: getAuthHeaders()
                }, 3000)
            ]);
        } catch (e) { }

        // Reload data based on active view and refresh global components
        const promises = [
            loadClientLockState(),
            syncOrdersLive()
        ];

        if (activeView === 'dashboard') {
            promises.push(loadDashboard());
        } else if (activeView === 'client-lock') {
            promises.push(loadClientLockState());
        } else if (activeView === 'products') {
            promises.push(loadProducts(true));
        } else if (activeView === 'inventory') {
            promises.push(loadInventory(true));
        } else if (activeView === 'orders') {
            promises.push(loadOrders());
        } else if (activeView === 'earnings') {
            promises.push(loadDeliveryEarnings());
        } else if (activeView === 'daily-revenue') {
            promises.push(loadDailyRevenueView(true));
        } else if (activeView === 'customers') {
            promises.push(loadCustomers());
        } else if (activeView === 'blacklist') {
            promises.push(loadBlacklistData());
        } else if (activeView === 'analytics') {
            promises.push(loadAnalytics());
        } else if (activeView === 'advertisements') {
            promises.push(loadAdvertisementsView());
        } else if (activeView === 'hostels') {
            promises.push(loadHostels());
        } else if (activeView === 'employees') {
            promises.push(loadEmployeesList());
        } else if (activeView === 'offers-charges') {
            promises.push(loadOffersChargesView());
        } else if (activeView === 'payment-management') {
            promises.push(loadPaymentManagementView(currentPaymentsPage));
        } else if (activeView === 'upi-config') {
            promises.push(loadUpiConfigView());
        }

        await Promise.allSettled(promises);
        const orderCount = ordersCache.length || 0;
        showToast(`✓ Synced ${orderCount} live orders from database`, 'success');
    } catch (err) {
        console.error('[Refresh Error]:', err);
        showToast('Failed to refresh data: ' + err.message, 'warning');
    } finally {
        if (mainContent) mainContent.style.opacity = '1';
        setTimeout(() => {
            if (refreshIcon) refreshIcon.classList.remove('animate-spin');
            if (refreshBtn) refreshBtn.disabled = false;
        }, 400);
    }
}


// ================= 1. DASHBOARD LOAD =================
async function loadDashboard() {
    try {
        const hostelId = (typeof getActiveAdminHostelFilter === 'function') ? (getActiveAdminHostelFilter('orders') || getActiveAdminHostelFilter('products')) : null;
        const syncQuery = (typeof buildOrdersFetchQuery === 'function')
            ? buildOrdersFetchQuery(hostelId)
            : (hostelId ? `?hostel_id=${encodeURIComponent(hostelId)}&force=true&_t=${Date.now()}` : `?force=true&_t=${Date.now()}`);
        const reqSeq = ++currentOrdersRequestSeq;
        const reqStartedAt = Date.now();
        const [analyticsRes, ordersRes] = await Promise.allSettled([
            fetchWithTimeout(`/api/orders/admin/analytics${syncQuery}`, { headers: getAuthHeaders() }, 15000),
            fetchWithTimeout(`/api/orders/admin/all${syncQuery}`, { headers: getAuthHeaders() }, 15000)
        ]);

        let analyticsData = {};
        let ordersData = {};

        if (analyticsRes.status === 'fulfilled' && analyticsRes.value.ok) {
            analyticsData = await analyticsRes.value.json().catch(() => ({}));
        } else if (analyticsRes.status === 'fulfilled' && analyticsRes.value.status === 401) {
            handleAdminAuthError(analyticsRes.value);
            return;
        }

        if (ordersRes.status === 'fulfilled' && ordersRes.value.ok) {
            ordersData = await ordersRes.value.json().catch(() => ({}));
        } else if (ordersRes.status === 'fulfilled' && ordersRes.value.status === 401) {
            handleAdminAuthError(ordersRes.value);
            return;
        }

        // Cache orders immediately (skip overwriting if superseded by a local mutation or newer fetch)
        if (ordersData.orders && Array.isArray(ordersData.orders)) {
            const isStaleResponse = reqStartedAt < latestOrdersMutationAt || activeOrderMutationsCount > 0 || reqSeq !== currentOrdersRequestSeq;
            if (!isStaleResponse) {
                ordersCache = reconcileWithRecentOrderUpdates(ordersData.orders);
                ordersData.orders = ordersCache;
                persistOrdersCacheToStorage();
            } else {
                ordersData.orders = ordersCache;
            }
        }

        // Ensure productsCache is populated freshly from server (never overwrite with stale non-forced fetch)
        try {
            const prodReqSeq = ++currentProductRequestSeq;
            const prodRes = await fetchWithTimeout(`/api/products?includeInactive=true${hostelParam ? hostelParam.replace(/^\?/, '&') : ''}&force=true&_t=${Date.now()}`, { headers: getAuthHeaders() }, 8000);
            if (prodReqSeq === currentProductRequestSeq && prodRes && prodRes.ok) {
                const prodJson = await prodRes.json();
                const list = Array.isArray(prodJson) ? prodJson : (prodJson.products || prodJson.data || []);
                if (Array.isArray(list) && prodReqSeq === currentProductRequestSeq) {
                    productsCache = reconcileWithRecentStockUpdates(list, hostelId, Date.now());
                    try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
                }
            }
        } catch (e) { }

        const m = analyticsData.metrics || {};

        // Compute metrics with instant fallback from cached orders & products (never display zeros when data is in cache)
        const totalOrdersVal = (m.totalOrdersCount !== undefined && m.totalOrdersCount > 0)
            ? m.totalOrdersCount
            : (ordersCache.length || (m.totalOrdersCount !== undefined ? m.totalOrdersCount : 0));
        const pendingCountVal = m.pendingOrdersCount !== undefined
            ? m.pendingOrdersCount
            : (ordersCache.filter(o => ['Order Placed', 'Preparing', 'Out for Delivery', 'pending', 'confirmed', 'accepted'].includes(o.status)).length);
        const totalProdVal = (m.totalProducts !== undefined && m.totalProducts > 0)
            ? m.totalProducts
            : (productsCache.length || (m.totalProducts !== undefined ? m.totalProducts : 0));
        const totalStockVal = (m.totalStock !== undefined && m.totalStock > 0)
            ? m.totalStock
            : (productsCache.reduce((s, p) => s + (Number(p.stock_left) || 0), 0) || 0);
        const lowStockVal = m.lowStockCount !== undefined
            ? m.lowStockCount
            : (productsCache.filter(p => p.stock_left > 0 && p.stock_left <= 4).length || 0);

        const elTotalProd = document.getElementById('dash-total-products');
        const elTotalStock = document.getElementById('dash-total-stock');
        const elLowStock = document.getElementById('dash-low-stock');
        const elTotalOrders = document.getElementById('dash-total-orders');
        const elPendingOrders = document.getElementById('dash-pending-orders');

        if (elTotalProd) elTotalProd.textContent = totalProdVal;
        if (elTotalStock) elTotalStock.textContent = totalStockVal;
        if (elLowStock) elLowStock.textContent = lowStockVal;
        if (elTotalOrders) elTotalOrders.textContent = totalOrdersVal;
        if (elPendingOrders) elPendingOrders.textContent = pendingCountVal;

        updatePendingOrdersBadge(pendingCountVal);

        // Load and sync store lock state
        loadClientLockState();
        checkFinancialStatus();

        // Cache & Render Recent Orders (preserve if network had temporary hiccup)
        if (ordersData.orders && Array.isArray(ordersData.orders) && ordersData.orders.length > 0) {
            ordersCache = ordersData.orders;
        }
        renderRecentOrdersTable(ordersCache);
        updateDailyRevenue();
        renderDashboardHostelCards();
        if (typeof isFoodDeptAdmin === 'function' && isFoodDeptAdmin()) { loadDashboardFoodQueue(); } else { const fCard = document.getElementById('dash-food-dept-card'); if (fCard) fCard.classList.add('hidden'); }

        // Render Low Stock Containers
        const lowContainer = document.getElementById('dash-low-stock-container');
        const lowItems = analyticsData.lowStockItems || [];
        if (lowItems.length === 0) {
            lowContainer.innerHTML = `<div class="text-xs text-center text-[#137333] py-4 font-semibold">✓ All products have healthy inventory!</div>`;
        } else {
            lowContainer.innerHTML = lowItems.map(p => `
                <div class="flex justify-between items-center p-2.5 rounded-lg bg-[#f7fafd] border border-[#DADCE0]">
                    <div class="flex items-center gap-2.5">
                        <img src="${sanitizeSafeMediaUrl(p.image_url)}" class="w-8 h-8 rounded object-cover bg-[#ebeef2]" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'">
                        <div>
                            <p class="font-semibold text-xs text-[#181c1f]">${escapeHtml(p.name)}</p>
                            <p class="text-[10px] text-[#5c5f60]">${escapeHtml(p.category)}</p>
                        </div>
                    </div>
                    <span class="text-xs font-bold text-[#ba1a1a]">${p.stock_left || 0} left</span>
                </div>
            `).join('');
        }

    } catch (err) {
        console.error('Error loading dashboard:', err);
    }
}


// ================= CLIENT DASHBOARD LOCK CONTROLS =================
let _lastLockResponse = null;

function getAdminAssignedHostels() {
    if (!currentAdminProfile) return [];
    if (Array.isArray(currentAdminProfile.assigned_hostels) && currentAdminProfile.assigned_hostels.length > 0) {
        return currentAdminProfile.assigned_hostels;
    }
    if (currentAdminProfile.assigned_hostel_id) {
        return [currentAdminProfile.assigned_hostel_id];
    }
    return [];
}

async function loadClientLockState() {
    try {
        const targetHostel = getActiveLockHostel();
        const hostelParam = (targetHostel && targetHostel !== 'ALL') ? `?hostel_id=${encodeURIComponent(targetHostel)}` : '';
        const res = await fetch(`/api/admin/client-lock${hostelParam}`, { headers: getAuthHeaders() });
        const data = await res.json();
        _lastLockResponse = data;
        if (data.success && data.availability) {
            updateClientLockUI(data.availability, data.target_hostel || targetHostel || 'ALL');
        }
        // Panoramic per-hostel lock overview grid:
        // Platform Owner sees all hostels + master lock; Store Managers see their assigned hostels
        const isOwner = Boolean(data.is_owner || (typeof isPlatformOwner === 'function' && isPlatformOwner(currentAdminProfile)));
        const overviewCard = document.getElementById('lock-hostel-overview-card');
        if (data.all_hostel_locks && (isOwner || (Array.isArray(data.all_hostel_locks.hostels) && data.all_hostel_locks.hostels.length > 0))) {
            renderLockHostelOverview(data.all_hostel_locks);
        } else {
            if (overviewCard) overviewCard.classList.add('hidden');
        }
    } catch (err) {
        console.error('Error loading client lock state:', err);
    }
}

function getActiveLockHostel() {
    const isOwner = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
    const myHostels = getAdminAssignedHostels();

    if (!isOwner && myHostels.length > 0) {
        const active = activeAdminHostelFilter?.clientLock;
        if (active === 'ALL' || (!active && myHostels.length > 1)) {
            return 'ALL';
        }
        if (active) {
            const cleanActive = String(active).toUpperCase().replace(/[^A-Z0-9]/g, '');
            const matched = myHostels.find(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanActive);
            if (matched) return matched;
        }
        return myHostels.length > 1 ? 'ALL' : myHostels[0];
    }
    return activeAdminHostelFilter?.clientLock || 'ALL';
}

function onLockHostelFilterChange(val) {
    activeAdminHostelFilter.clientLock = val;
    loadClientLockState();
}

function refreshClientLockState() {
    loadClientLockState();
}

function formatClientReopenHeadline(avail) {
    if (!avail) return "We'll reopen soon";
    const targetEnd = avail.end_at || avail.reopen_at;
    if (targetEnd) {
        const end = new Date(targetEnd);
        if (!isNaN(end.getTime())) {
            const now = new Date();
            const isToday = end.toDateString() === now.toDateString();
            const tomorrow = new Date(now.getTime() + 86400000);
            const isTomorrow = end.toDateString() === tomorrow.toDateString();

            let hours = end.getHours();
            const minutes = end.getMinutes();
            const ampm = hours >= 12 ? 'pm' : 'am';
            hours = hours % 12 || 12;
            const minStr = String(minutes).padStart(2, '0');
            const timeStr = `${hours}:${minStr} ${ampm}`;

            let dayWording = 'today';
            if (isToday) dayWording = 'today';
            else if (isTomorrow) dayWording = 'tomorrow';
            else dayWording = `on ${end.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`;

            return `We'll reopen at ${timeStr}, ${dayWording}`;
        }
    }
    return avail.display_reopen?.fullHeadline || (avail.message ? avail.message : "Store is currently CLOSED for orders");
}

function updateClientLockUI(avail, targetHostelLabel) {
    clientLockState = avail;
    const isLocked = Boolean(avail.is_locked);
    const lockStatus = avail.lock_status || (isLocked ? 'LOCKED' : 'AVAILABLE');
    const hostelTag = targetHostelLabel && targetHostelLabel !== 'ALL' ? ` (${targetHostelLabel})` : '';

    // Update Dashboard Quick Banner
    const dashPill = document.getElementById('dash-store-status-pill');
    const dashText = document.getElementById('dash-store-status-text');
    const navBadge = document.getElementById('nav-lock-badge');

    if (dashPill && dashText) {
        if (isLocked) {
            dashPill.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#ffdad6] text-[#ba1a1a] border border-[#ffb4ab]';
            if (avail.locked_by_master) {
                dashText.textContent = 'STORE LOCKED (All Hostels - Closed by Platform Owner)';
            } else {
                dashText.textContent = 'STORE LOCKED' + hostelTag;
            }
        } else if (avail.partial_locked && avail.locked_hostel_names?.length) {
            dashPill.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#ffeed9] text-[#b06000] border border-[#ffcc80]';
            dashText.textContent = `⚠️ ${avail.locked_hostel_names.length} HOSTEL CLOSED (${avail.locked_hostel_names.join(', ')})`;
        } else if (lockStatus === 'SCHEDULED') {
            dashPill.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#fef7e0] text-[#b06000] border border-[#fce8b2]';
            dashText.textContent = 'LOCK SCHEDULED' + hostelTag;
        } else {
            dashPill.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#e6f4ea] text-[#137333] border border-[#ceead6]';
            dashText.textContent = 'STORE OPEN' + hostelTag;
        }
    }

    if (navBadge) {
        if (isLocked) {
            navBadge.textContent = 'LOCKED';
            navBadge.className = 'text-[10px] bg-[#ba1a1a] text-white px-2 py-0.5 rounded-full font-bold';
            navBadge.classList.remove('hidden');
        } else if (avail.partial_locked && avail.locked_hostel_names?.length) {
            navBadge.textContent = 'PARTIAL';
            navBadge.className = 'text-[10px] bg-[#b06000] text-white px-2 py-0.5 rounded-full font-bold';
            navBadge.classList.remove('hidden');
        } else if (lockStatus === 'SCHEDULED') {
            navBadge.textContent = 'SCHED';
            navBadge.className = 'text-[10px] bg-[#b06000] text-white px-2 py-0.5 rounded-full font-bold';
            navBadge.classList.remove('hidden');
        } else {
            navBadge.classList.add('hidden');
        }
    }

    // Update Client Lock View elements
    const heroCard = document.getElementById('lock-hero-card');
    const stateBadge = document.getElementById('lock-state-badge');
    const headline = document.getElementById('lock-headline-display');
    const sub = document.getElementById('lock-sub-display');
    const timerBox = document.getElementById('lock-timer-box');
    const quickUnlockBtn = document.getElementById('btn-quick-unlock');

    if (!heroCard) return;

    if (isLocked) {
        heroCard.className = 'glass-panel p-6 border-l-4 border-l-[#ba1a1a] bg-[#ffdad6]/20';
        stateBadge.className = 'px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-[#ffdad6] text-[#ba1a1a] border border-[#ffb4ab]';
        stateBadge.textContent = avail.locked_by_master ? 'STORE LOCKED (Global - Closed by Platform Owner)' : ('STORE LOCKED' + hostelTag);
        headline.textContent = formatClientReopenHeadline(avail);
        sub.textContent = avail.message
            ? `Admin message: "${avail.message}"`
            : (avail.locked_by_master
                ? "Platform Owner has closed all hostels for orders. Students cannot submit checkout orders."
                : "Students cannot submit checkout orders for this hostel. Cart building is preserved.");
        quickUnlockBtn?.classList.remove('hidden');

        const targetEnd = avail.end_at || avail.reopen_at;
        let countdownSecs = (typeof avail.remaining_seconds === 'number' && !isNaN(avail.remaining_seconds)) ? avail.remaining_seconds : null;
        if ((countdownSecs === null || countdownSecs <= 0) && targetEnd) {
            countdownSecs = Math.max(0, Math.floor((new Date(targetEnd).getTime() - Date.now()) / 1000));
        }

        if (countdownSecs && countdownSecs > 0) {
            timerBox?.classList.remove('hidden');
            startLockCountdown(countdownSecs, targetEnd);
        } else {
            timerBox?.classList.add('hidden');
            if (lockTickerInterval) clearInterval(lockTickerInterval);
        }
    } else if (avail.partial_locked && avail.locked_hostel_names?.length) {
        heroCard.className = 'glass-panel p-6 border-l-4 border-l-[#b06000] bg-[#ffeed9]/20';
        stateBadge.className = 'px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-[#ffeed9] text-[#b06000] border border-[#ffcc80]';
        stateBadge.textContent = `⚠️ PARTIAL LOCK (${avail.locked_hostel_names.join(', ')})`;
        headline.textContent = `${avail.locked_hostel_names.join(', ')} closed by store manager`;
        sub.textContent = 'Other hostels are open. You can click on the hostel card in the overview grid below to view details or unlock.';
        timerBox?.classList.add('hidden');
        quickUnlockBtn?.classList.add('hidden');
        if (lockTickerInterval) clearInterval(lockTickerInterval);
    } else if (lockStatus === 'SCHEDULED') {
        heroCard.className = 'glass-panel p-6 border-l-4 border-l-[#b06000] bg-[#fef7e0]/20';
        stateBadge.className = 'px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-[#fef7e0] text-[#b06000] border border-[#fce8b2]';
        stateBadge.textContent = 'SCHEDULED LOCK' + hostelTag;
        headline.textContent = `Scheduled to lock at ${new Date(avail.start_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        sub.textContent = `Lock window: ${new Date(avail.start_at).toLocaleString()} until ${new Date(avail.end_at).toLocaleString()}`;
        timerBox?.classList.add('hidden');
        quickUnlockBtn?.classList.add('hidden');
        if (lockTickerInterval) clearInterval(lockTickerInterval);
    } else {
        heroCard.className = 'glass-panel p-6 border-l-4 border-l-[#137333] bg-[#e6f4ea]/20';
        stateBadge.className = 'px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-[#e6f4ea] text-[#137333] border border-[#ceead6]';
        stateBadge.textContent = 'AVAILABLE (OPEN)' + hostelTag;
        headline.textContent = 'Store is OPEN for student orders' + hostelTag;
        sub.textContent = 'Students can browse products, manage their cart, and place orders with 3-minute delivery.';
        timerBox?.classList.add('hidden');
        quickUnlockBtn?.classList.add('hidden');
        if (lockTickerInterval) clearInterval(lockTickerInterval);
    }

    // Synchronize the hostel dropdown filter
    const filterSelect = document.getElementById('lock-hostel-filter');
    const isOwnerUser = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
    const myHostels = getAdminAssignedHostels();
    if (filterSelect) {
        if (!isOwnerUser && myHostels.length > 0) {
            if (myHostels.length === 1) {
                filterSelect.innerHTML = '';
                const opt = document.createElement('option');
                opt.value = myHostels[0];
                opt.textContent = `🏢 ${myHostels[0]}`;
                filterSelect.appendChild(opt);
                filterSelect.value = myHostels[0];
                filterSelect.disabled = true;
            } else {
                filterSelect.innerHTML = '';
                const allOpt = document.createElement('option');
                allOpt.value = 'ALL';
                allOpt.textContent = `🏢 All My Assigned Hostels (${myHostels.length} Hostels)`;
                filterSelect.appendChild(allOpt);

                myHostels.forEach(hId => {
                    const matched = hostelsCache.find(h => h.id === hId || (h.id && hId && h.id.replace(/[^A-Z0-9]/g, '') === hId.replace(/[^A-Z0-9]/g, '')));
                    const opt = document.createElement('option');
                    opt.value = hId;
                    opt.textContent = `🏢 ${matched?.name || hId} (${hId})`;
                    filterSelect.appendChild(opt);
                });
                filterSelect.disabled = false;
                if (!targetHostelLabel || targetHostelLabel === 'ALL') {
                    filterSelect.value = 'ALL';
                } else {
                    const cleanTarget = String(targetHostelLabel || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                    const matched = myHostels.find(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanTarget);
                    filterSelect.value = matched || 'ALL';
                }
            }
        } else if (targetHostelLabel) {
            if (!Array.from(filterSelect.options).some(o => o.value === targetHostelLabel)) {
                const opt = document.createElement('option');
                opt.value = targetHostelLabel;
                opt.textContent = targetHostelLabel === 'ALL' ? '🏢 All Campus Hostels' : `🏢 ${targetHostelLabel}`;
                filterSelect.appendChild(opt);
            }
            filterSelect.value = targetHostelLabel;
            filterSelect.disabled = false;
        }
    }

    // Update target badge and button text in the Lock Configuration form
    const lockTargetLabel = document.getElementById('lock-target-hostel-label');
    if (lockTargetLabel) {
        if (targetHostelLabel && targetHostelLabel !== 'ALL') {
            lockTargetLabel.textContent = targetHostelLabel;
        } else {
            lockTargetLabel.textContent = isOwnerUser ? 'All Campus Hostels (Global Master Lock)' : `All My Assigned Hostels (${myHostels.join(', ')})`;
        }
    }

    const btnApplyText = document.getElementById('btn-apply-lock-text');
    if (btnApplyText) {
        if (targetHostelLabel && targetHostelLabel !== 'ALL') {
            btnApplyText.textContent = `Lock ${targetHostelLabel} Storefront Now`;
        } else {
            btnApplyText.textContent = isOwnerUser ? 'Lock All Hostels Now (Global)' : `Lock All My Hostels Now (${myHostels.length})`;
        }
    }

    const btnQuickUnlockText = document.getElementById('btn-quick-unlock-text');
    if (btnQuickUnlockText) {
        if (targetHostelLabel && targetHostelLabel !== 'ALL') {
            btnQuickUnlockText.textContent = `Unlock ${targetHostelLabel} Storefront Now`;
        } else {
            btnQuickUnlockText.textContent = isOwnerUser ? 'Unlock All Hostels Globally' : `Unlock All My Hostels Now (${myHostels.length})`;
        }
    }
}

function startLockCountdown(seconds, endAt) {
    if (lockTickerInterval) clearInterval(lockTickerInterval);

    const endTimestamp = endAt ? new Date(endAt).getTime() : Date.now() + (seconds * 1000);

    const updateTimer = () => {
        const now = Date.now();
        const diff = Math.max(0, Math.floor((endTimestamp - now) / 1000));

        const h = String(Math.floor(diff / 3600)).padStart(2, '0');
        const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
        const s = String(diff % 60).padStart(2, '0');

        const countdownEl = document.getElementById('lock-timer-countdown');
        if (countdownEl) {
            countdownEl.textContent = `${h}:${m}:${s}`;
        }

        if (diff <= 0) {
            clearInterval(lockTickerInterval);
            loadClientLockState(); // Auto refresh when expired!
        }
    };

    updateTimer();
    lockTickerInterval = setInterval(updateTimer, 1000);
}

function handleLockModeChange() {
    const selectedMode = document.querySelector('input[name="lock_mode"]:checked')?.value || 'IMMEDIATE';
    const durationSection = document.getElementById('section-duration-picker');
    const scheduleSection = document.getElementById('section-schedule-picker');
    const btnText = document.getElementById('btn-apply-lock-text');

    document.querySelectorAll('.lock-mode-card').forEach(card => {
        const radio = card.querySelector('input[type="radio"]');
        if (radio && radio.checked) {
            card.className = 'lock-mode-card border-2 border-[#3c4043] bg-[#3c4043]/5 p-4 rounded-xl cursor-pointer flex flex-col gap-2 transition-all';
        } else {
            card.className = 'lock-mode-card border border-[#DADCE0] p-4 rounded-xl cursor-pointer flex flex-col gap-2 hover:border-[#3c4043] transition-all';
        }
    });

    if (selectedMode === 'DURATION' || selectedMode === 'IMMEDIATE') {
        durationSection?.classList.remove('hidden');
        scheduleSection?.classList.add('hidden');
        if (btnText) btnText.textContent = selectedMode === 'DURATION' ? 'Start Duration Lock' : 'Lock Client Dashboard Now';
    } else if (selectedMode === 'SCHEDULED') {
        durationSection?.classList.add('hidden');
        scheduleSection?.classList.remove('hidden');
        if (btnText) btnText.textContent = 'Save Scheduled Lock';
    } else {
        durationSection?.classList.add('hidden');
        scheduleSection?.classList.add('hidden');
        if (btnText) btnText.textContent = 'Apply Manual Lock (Indefinite)';
    }

}

function setDurationMins(mins) {
    const input = document.getElementById('input-custom-duration');
    if (input) input.value = mins;

    document.querySelectorAll('.duration-chip').forEach(chip => {
        const match = chip.textContent.includes(`${mins} `) || (mins === 480 && chip.textContent.includes('8 Hours'));
        if (match) {
            chip.className = 'duration-chip active px-4 py-2 rounded-lg border-2 border-[#3c4043] bg-[#3c4043] text-white font-semibold';
        } else {
            chip.className = 'duration-chip px-4 py-2 rounded-lg border border-[#DADCE0] bg-white font-semibold hover:border-[#3c4043]';
        }
    });

    updateDurationPreview();
}

function setDurationUntil(targetHour) {
    const now = new Date();
    const target = new Date(now);
    target.setHours(targetHour, 0, 0, 0);
    if (target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 1); // Tomorrow morning
    }
    const diffMins = Math.max(1, Math.round((target.getTime() - now.getTime()) / 60000));

    const input = document.getElementById('input-custom-duration');
    if (input) input.value = diffMins;

    document.querySelectorAll('.duration-chip').forEach(chip => {
        const match = chip.textContent.includes(`Until ${targetHour}:00`);
        if (match) {
            chip.className = 'duration-chip active px-4 py-2 rounded-lg border-2 border-[#3c4043] bg-[#3c4043] text-white font-semibold';
        } else {
            chip.className = 'duration-chip px-4 py-2 rounded-lg border border-[#DADCE0] bg-white font-semibold hover:border-[#3c4043]';
        }
    });

    updateDurationPreview();
}

function updateDurationPreview() {
    const mins = parseInt(document.getElementById('input-custom-duration')?.value, 10);
    const previewEl = document.getElementById('duration-reopen-preview');
    if (!mins || isNaN(mins) || mins <= 0) {
        if (previewEl) previewEl.textContent = '';
        return;
    }
    const end = new Date(Date.now() + (mins * 60000));
    let hours = end.getHours();
    const minutes = end.getMinutes();
    const ampm = hours >= 12 ? 'pm' : 'am';
    hours = hours % 12 || 12;
    const minStr = String(minutes).padStart(2, '0');
    const isToday = end.toDateString() === (new Date()).toDateString();
    const day = isToday ? 'today' : 'tomorrow';
    if (previewEl) {
        previewEl.textContent = `(Reopens at ${hours}:${minStr} ${ampm}, ${day})`;
    }
}


async function handleApplyLock(e) {
    if (e) e.preventDefault();
    const mode = document.querySelector('input[name="lock_mode"]:checked')?.value || 'IMMEDIATE';
    const message = document.getElementById('input-lock-message')?.value || '';
    const durationMins = document.getElementById('input-custom-duration')?.value || 30;
    let startAt = null;
    let endAt = null;
    if (mode === 'SCHEDULED') {
        const startRaw = document.getElementById('input-schedule-start')?.value;
        const endRaw = document.getElementById('input-schedule-end')?.value;
        if (startRaw) {
            const d = new Date(startRaw);
            if (!isNaN(d.getTime())) startAt = d.toISOString();
        }
        if (endRaw) {
            const d = new Date(endRaw);
            if (!isNaN(d.getTime())) endAt = d.toISOString();
        }
    }
    let targetHostel = getActiveLockHostel();
    const isOwner = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
    const myHostels = getAdminAssignedHostels();
    if (!isOwner && myHostels.length > 0) {
        const cleanTarget = String(targetHostel || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const matched = myHostels.find(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanTarget);
        if (matched) {
            targetHostel = matched;
        } else {
            targetHostel = myHostels[0];
        }
    }

    const payload = {
        lock_type: mode,
        message: message,
        duration_minutes: durationMins,
        start_at: startAt,
        end_at: endAt,
        hostel_id: targetHostel
    };

    try {
        const res = await fetch('/api/admin/client-lock', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            showToast(data.message || 'Client lock settings applied.', 'success');
            if (data.all_hostel_locks) {
                renderLockHostelOverview(data.all_hostel_locks);
            }
            if (data.availability) {
                updateClientLockUI(data.availability, data.target_hostel || targetHostel);
            }
            // Refresh panoramic overview after change
            loadClientLockState();
        } else {
            alert('Failed to apply lock: ' + (data.error || 'Unknown error'));
        }
    } catch (err) {
        alert('Network error applying lock: ' + err.message);
    }
}

async function handleUnlockStore(overrideHostel) {
    const isOwner = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
    const myHostels = getAdminAssignedHostels();
    let targetHostel = overrideHostel || getActiveLockHostel();
    if (!isOwner) {
        if (targetHostel !== 'ALL') {
            const cleanTarget = String(targetHostel).toUpperCase().replace(/[^A-Z0-9]/g, '');
            const matched = myHostels.find(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanTarget);
            if (!matched) {
                alert(`Access denied: You can only unlock your assigned stores (${myHostels.join(', ')}).`);
                return;
            }
            targetHostel = matched;
        }
    }
    const hostelLabel = (targetHostel && targetHostel !== 'ALL') ? ` for ${targetHostel}` : (isOwner ? ' globally for all hostels' : ' for all your assigned hostels');
    if (!confirm(`Are you sure you want to UNLOCK the client storefront${hostelLabel} and make orders available now?`)) {
        return;
    }
    try {
        const res = await authFetch('/api/admin/client-lock', {
            method: 'DELETE',
            body: JSON.stringify({ hostel_id: targetHostel })
        });
        const data = await res.json();
        if (data.success) {
            showToast(data.message || `Storefront${hostelLabel} is now AVAILABLE for orders.`, 'success');
            if (data.all_hostel_locks) {
                renderLockHostelOverview(data.all_hostel_locks);
            }
            if (data.availability) {
                updateClientLockUI(data.availability, data.target_hostel || targetHostel);
            }
            // Refresh panoramic overview after change
            loadClientLockState();
        } else {
            alert('Failed to unlock store: ' + (data.error || 'Unknown error'));
        }
    } catch (err) {
        alert('Error unlocking store: ' + err.message);
    }
}

// Per-Hostel Lock Status Overview
function selectLockHostel(hostelId) {
    const isOwner = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
    const myHostels = getAdminAssignedHostels();

    if (!isOwner) {
        if (hostelId && hostelId !== 'ALL') {
            const cleanTarget = String(hostelId).toUpperCase().replace(/[^A-Z0-9]/g, '');
            const canAccess = myHostels.some(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanTarget);
            if (!canAccess) {
                alert(`Access denied: You can only select and manage your assigned stores (${myHostels.join(', ')}).`);
                return;
            }
        }
    }

    if (!hostelId) hostelId = (isOwner || myHostels.length > 1) ? 'ALL' : (myHostels[0] || 'BH-13');
    activeAdminHostelFilter.clientLock = hostelId;
    const select = document.getElementById('lock-hostel-filter');
    if (select) {
        const cleanH = String(hostelId).toUpperCase().replace(/[^A-Z0-9]/g, '');
        const found = Array.from(select.options).find(o => String(o.value).toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanH || (hostelId === 'ALL' && o.value === 'ALL'));
        if (found) {
            select.value = found.value;
        } else {
            const opt = document.createElement('option');
            opt.value = hostelId;
            opt.textContent = hostelId === 'ALL' ? (isOwner ? '🏢 All Campus Hostels' : '🏢 All My Assigned Hostels') : `🏢 ${hostelId}`;
            select.appendChild(opt);
            select.value = hostelId;
        }
    }
    loadClientLockState();
}
window.selectLockHostel = selectLockHostel;

function renderLockHostelOverview(allHostelLocks) {
    const overviewCard = document.getElementById('lock-hostel-overview-card');
    const grid = document.getElementById('lock-hostel-overview-grid');
    const summary = document.getElementById('lock-hostel-overview-summary');
    if (!overviewCard || !grid) return;

    const isOwner = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
    const myHostels = getAdminAssignedHostels();

    // Backend returns { master_lock, hostels: [...] }
    let hostels = [];
    let masterLock = null;
    if (allHostelLocks && typeof allHostelLocks === 'object') {
        if (Array.isArray(allHostelLocks)) {
            hostels = allHostelLocks;
        } else {
            masterLock = allHostelLocks.master_lock || null;
            hostels = allHostelLocks.hostels || [];
        }
    }

    if (!isOwner && myHostels.length > 0) {
        const allowedNorms = new Set(myHostels.map(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '')));
        hostels = hostels.filter(h => allowedNorms.has(String(h.hostel_id).toUpperCase().replace(/[^A-Z0-9]/g, '')));
    }

    if (hostels.length === 0) {
        overviewCard.classList.add('hidden');
        return;
    }

    overviewCard.classList.remove('hidden');

    let lockedCount = 0;
    let totalCount = hostels.length;
    let cardsHtml = '';
    const currentHostel = getActiveLockHostel() || (isOwner ? 'ALL' : (myHostels[0] || 'BH-13'));

    // Master Lock Card (Global Control - Only for Platform Owner)
    if (masterLock && isOwner) {
        const isSelected = (currentHostel === 'ALL');
        const mLocked = Boolean(masterLock.is_locked);
        const mClosedBy = masterLock.closed_by_name || 'Nivas Naidu (Main Admin)';
        const mOpenedBy = masterLock.opened_by_name || 'Nivas Naidu (Main Admin)';

        // RED if closed, GREEN if open
        const mBg = isSelected
            ? (mLocked ? 'bg-[#fff5f5]' : 'bg-[#f0fdf4]')
            : (mLocked ? 'bg-[#fff8f8]' : 'bg-[#f6fef9]');
        const mBorder = isSelected
            ? 'border-2 border-[#0066cc] ring-2 ring-[#0066cc]/40 shadow-md'
            : (mLocked ? 'border-[#fca5a5] hover:border-[#dc2626]' : 'border-[#86efac] hover:border-[#16a34a]');
        const mDot = mLocked ? 'bg-[#dc2626] ring-2 ring-[#dc2626]/30 animate-pulse' : 'bg-[#16a34a] ring-2 ring-[#16a34a]/30';
        const mBadge = mLocked
            ? `<span class="inline-flex items-center gap-1 text-[9.5px] font-black text-[#dc2626] bg-[#fee2e2] px-1.5 py-0.5 rounded border border-[#fecaca]">🔴 GLOBAL CLOSED</span>`
            : `<span class="inline-flex items-center gap-1 text-[9.5px] font-black text-[#16a34a] bg-[#dcfce7] px-1.5 py-0.5 rounded border border-[#bbf7d0]">🟢 GLOBAL OPEN</span>`;
        const mAttribution = mLocked
            ? `<p class="text-[9.5px] font-semibold text-[#991b1b] truncate mt-0.5" title="Closed by ${escapeHtml(mClosedBy)}">🔴 Closed by: <span class="font-extrabold text-[#7f1d1d]">${escapeHtml(mClosedBy)}</span></p>`
            : `<p class="text-[9.5px] font-semibold text-[#166534] truncate mt-0.5" title="Opened by ${escapeHtml(mOpenedBy)}">🟢 Opened by: <span class="font-extrabold text-[#14532d]">${escapeHtml(mOpenedBy)}</span></p>`;
        const mAction = mLocked
            ? `<button type="button" onclick="event.stopPropagation(); handleUnlockStore('ALL')" class="text-[9px] font-bold text-[#16a34a] hover:underline mt-1 cursor-pointer flex items-center gap-1">🔓 Unlock ALL</button>`
            : `<button type="button" onclick="event.stopPropagation(); quickLockSingleHostel('ALL')" class="text-[9px] font-bold text-[#dc2626] hover:underline mt-1 cursor-pointer flex items-center gap-1">🔒 Lock ALL</button>`;

        cardsHtml += `
            <div onclick="selectLockHostel('ALL')"
                 class="${mBg} border ${mBorder} rounded-xl p-3 flex flex-col gap-1 transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer col-span-full sm:col-span-1 relative ${isSelected ? 'scale-[1.02]' : ''}"
                 title="Click to select and configure Global Master Lock">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-black ${mLocked ? 'text-[#7f1d1d]' : 'text-[#14532d]'} flex items-center gap-1.5">
                        <span>🏢 ALL</span>
                        ${isSelected ? '<span class="text-[9px] px-1.5 py-0.2 bg-[#0066cc] text-white rounded font-bold uppercase tracking-wider">Selected</span>' : ''}
                    </span>
                    <span class="w-2.5 h-2.5 rounded-full ${mDot} inline-block" title="${mLocked ? 'Closed' : 'Open'}"></span>
                </div>
                <p class="text-[10px] text-[#5c5f60] font-medium">Global Master Lock</p>
                <div class="mt-0.5">${mBadge}</div>
                ${mAttribution}
                ${mAction}
            </div>
        `;
    }

    hostels.forEach(h => {
        const isEffectiveLocked = Boolean(h.effective_locked);
        const isDirectLocked = Boolean(h.direct_lock && h.direct_lock.is_locked);
        const lockedByMaster = Boolean(h.locked_by_master);
        const isClosed = Boolean(isEffectiveLocked || isDirectLocked);

        if (isClosed) lockedCount++;

        const hostelName = h.hostel_name || h.hostel_id || '—';
        const hostelId = h.hostel_id || '';
        const hostelStatus = h.status === 'OFF' ? ' <span class="text-[8px] text-[#dc2626] font-bold bg-[#fee2e2] px-1 py-0.2 rounded border border-[#fecaca]">[OFF]</span>' : '';
        const isSelected = (currentHostel && String(currentHostel).toUpperCase().replace(/[^A-Z0-9]/g, '') === String(hostelId).toUpperCase().replace(/[^A-Z0-9]/g, ''));

        const managerName = h.manager_name || (h.status === 'OFF' ? 'Unassigned (Inactive)' : 'Unassigned (Main Admin)');
        const closedBy = h.closed_by_name || (lockedByMaster ? 'Nivas Naidu (Main Admin) (via Global Switch)' : (managerName && managerName !== 'Unassigned' ? `${managerName} (Store Manager)` : 'Main Admin'));
        const openedBy = h.opened_by_name || (managerName && managerName !== 'Unassigned' ? `${managerName} (Store Manager)` : 'Main Admin');

        let bgClass, borderClass, dotColor, badgeHtml, attributionHtml, actionBtn;

        if (isClosed) {
            // RED THEME for CLOSED STORE
            bgClass = isSelected ? 'bg-[#fff5f5]' : 'bg-[#fff8f8]';
            borderClass = isSelected
                ? 'border-2 border-[#0066cc] ring-2 ring-[#0066cc]/40 shadow-md'
                : 'border-[#fca5a5] hover:border-[#dc2626]';
            dotColor = 'bg-[#dc2626] ring-2 ring-[#dc2626]/30 animate-pulse';

            let badgeText = '🔴 CLOSED';
            if (lockedByMaster) {
                badgeText = '🔒 VIA GLOBAL';
            } else if (h.direct_lock?.lock_status === 'SCHEDULED') {
                badgeText = '⏳ SCHEDULED CLOSE';
            } else if (h.status === 'OFF') {
                badgeText = '🔴 CLOSED [OFF]';
            }

            badgeHtml = `<span class="inline-flex items-center gap-1 font-black text-[#dc2626] bg-[#fee2e2] px-1.5 py-0.5 rounded border border-[#fecaca] text-[9.5px]">${badgeText}</span>`;
            attributionHtml = `<p class="text-[9.5px] font-semibold text-[#991b1b] truncate mt-0.5" title="Closed by ${escapeHtml(closedBy)}">🔴 Closed by: <span class="font-extrabold text-[#7f1d1d]">${escapeHtml(closedBy)}</span></p>`;

            if (isDirectLocked) {
                actionBtn = `<button type="button" onclick="event.stopPropagation(); handleUnlockStore('${escapeJsArg(hostelId)}')" class="text-[9px] font-bold text-[#16a34a] hover:underline mt-1 cursor-pointer flex items-center gap-1">🔓 Unlock Hostel</button>`;
            } else {
                actionBtn = `<button type="button" onclick="event.stopPropagation(); quickLockSingleHostel('${escapeJsArg(hostelId)}')" class="text-[9px] font-bold text-[#dc2626] hover:underline mt-1 cursor-pointer flex items-center gap-1">🔒 Lock Hostel</button>`;
            }
            if (lockedByMaster) {
                actionBtn += `<span class="text-[8.5px] text-[#991b1b] font-medium block mt-0.5" title="Store is closed campus-wide by Platform Owner">(Global Master Lock Active)</span>`;
            }
        } else {
            // GREEN THEME for OPEN STORE
            bgClass = isSelected ? 'bg-[#f0fdf4]' : 'bg-[#f6fef9]';
            borderClass = isSelected
                ? 'border-2 border-[#0066cc] ring-2 ring-[#0066cc]/40 shadow-md'
                : 'border-[#86efac] hover:border-[#16a34a]';
            dotColor = 'bg-[#16a34a] ring-2 ring-[#16a34a]/30';

            badgeHtml = `<span class="inline-flex items-center gap-1 font-black text-[#16a34a] bg-[#dcfce7] px-1.5 py-0.5 rounded border border-[#bbf7d0] text-[9.5px]">🟢 OPEN</span>`;
            attributionHtml = `<p class="text-[9.5px] font-semibold text-[#166534] truncate mt-0.5" title="Opened by ${escapeHtml(openedBy)}">🟢 Opened by: <span class="font-extrabold text-[#14532d]">${escapeHtml(openedBy)}</span></p>`;

            actionBtn = `<button type="button" onclick="event.stopPropagation(); quickLockSingleHostel('${escapeJsArg(hostelId)}')" class="text-[9px] font-bold text-[#dc2626] hover:underline mt-1 cursor-pointer flex items-center gap-1">🔒 Lock Hostel</button>`;
        }

        cardsHtml += `
            <div onclick="selectLockHostel('${escapeJsArg(hostelId)}')"
                 class="${bgClass} border ${borderClass} rounded-xl p-3 flex flex-col gap-1 transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer relative ${isSelected ? 'scale-[1.02]' : ''}"
                 title="Click to select and configure lock settings for ${escapeHtml(hostelId)}">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-black ${isClosed ? 'text-[#7f1d1d]' : 'text-[#14532d]'} flex items-center gap-1.5">
                        <span>${escapeHtml(hostelId)}</span>
                        ${isSelected ? '<span class="text-[9px] px-1.5 py-0.2 bg-[#0066cc] text-white rounded font-bold uppercase tracking-wider">Selected</span>' : ''}
                    </span>
                    <span class="w-2.5 h-2.5 rounded-full ${dotColor} inline-block" title="${isClosed ? 'Closed' : 'Open'}"></span>
                </div>
                <p class="text-[10px] text-[#5c5f60] font-medium truncate">${escapeHtml(hostelName)}${hostelStatus}</p>
                <p class="text-[9.5px] text-[#4b5563] truncate">👤 Mgr: <span class="font-bold text-[#1f2937]">${escapeHtml(managerName)}</span></p>
                <div class="mt-0.5">${badgeHtml}</div>
                ${attributionHtml}
                ${actionBtn}
            </div>
        `;
    });

    grid.innerHTML = cardsHtml;

    if (summary) {
        if (lockedCount === totalCount) {
            summary.innerHTML = `<span class="text-[#dc2626] font-extrabold bg-[#fee2e2] px-2 py-0.5 rounded border border-[#fecaca]">${lockedCount}/${totalCount} locked</span>`;
        } else if (lockedCount === 0) {
            summary.innerHTML = `<span class="text-[#16a34a] font-extrabold bg-[#dcfce7] px-2 py-0.5 rounded border border-[#bbf7d0]">All ${totalCount} stores OPEN</span>`;
        } else {
            summary.innerHTML = `<span class="text-[#dc2626] font-bold">${lockedCount} locked</span> <span class="text-[#5c5f60]">/</span> <span class="text-[#16a34a] font-bold">${totalCount - lockedCount} open</span>`;
        }
    }
}

async function quickLockSingleHostel(hostelId) {
    const isOwner = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
    const myHostels = getAdminAssignedHostels();

    if (!isOwner) {
        if (hostelId !== 'ALL') {
            const cleanTarget = String(hostelId).toUpperCase().replace(/[^A-Z0-9]/g, '');
            const canAccess = myHostels.some(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanTarget);
            if (!canAccess) {
                alert(`Access denied: You can only lock or unlock your assigned stores (${myHostels.join(', ')}).`);
                return;
            }
        }
    }
    const label = hostelId === 'ALL' ? (isOwner ? 'all campus hostels globally' : 'all your assigned hostels') : hostelId;
    if (!confirm(`Lock storefront for ${label} immediately?`)) return;
    try {
        const res = await authFetch('/api/admin/client-lock', {
            method: 'POST',
            body: JSON.stringify({ lock_type: 'IMMEDIATE', duration_minutes: 30, hostel_id: hostelId })
        });
        const data = await res.json();
        if (data.success) {
            showToast(data.message || `${label} locked.`, 'success');
            if (data.all_hostel_locks) {
                renderLockHostelOverview(data.all_hostel_locks);
            }
            if (data.availability) {
                updateClientLockUI(data.availability, data.target_hostel || hostelId);
            }
            loadClientLockState();
        } else {
            alert('Failed: ' + (data.error || 'Unknown error'));
        }
    } catch (err) {
        alert('Network error: ' + err.message);
    }
}


// ================= ORDER STATUS RECONCILIATION GUARD =================
const recentOrderStatusUpdates = new Map(); // orderId -> { status, payment_method, payment_status, timestamp }
const recentlyDeletedOrders = new Map(); // normalizedOrderId -> timestamp
const quickStatusInFlightOrderIds = new Set();
let currentOrdersRequestSeq = 0;
let latestOrdersMutationAt = 0;
let activeOrderMutationsCount = 0;
let isDrawerStatusUpdateInFlight = false;

function normalizeSyncOrderId(orderId) {
    return String(orderId || '').trim().replace(/^order_/i, '');
}

function buildOrdersFetchQuery(hostelId = null) {
    const params = new URLSearchParams();
    if (hostelId) params.set('hostel_id', hostelId);
    params.set('force', 'true');
    params.set('_t', String(Date.now()));
    return `?${params.toString()}`;
}

function persistOrdersCacheToStorage() {
    try {
        localStorage.setItem('lpuquick_admin_orders_cache', JSON.stringify(ordersCache || []));
    } catch (e) { }
}

function isRecentlyDeletedOrder(orderId, ttlMs = 60000) {
    if (!orderId) return false;
    const now = Date.now();
    for (const [key, ts] of recentlyDeletedOrders.entries()) {
        if (now - ts > ttlMs) recentlyDeletedOrders.delete(key);
    }
    const raw = String(orderId).trim();
    const norm = normalizeSyncOrderId(raw);
    return recentlyDeletedOrders.has(raw) || (norm && recentlyDeletedOrders.has(norm));
}

function markOrderDeletedLocally(orderId) {
    if (!orderId) return;
    const now = Date.now();
    const raw = String(orderId).trim();
    const norm = normalizeSyncOrderId(raw);
    latestOrdersMutationAt = now;
    recentlyDeletedOrders.set(raw, now);
    if (norm) recentlyDeletedOrders.set(norm, now);

    recentOrderStatusUpdates.delete(raw);
    recentOrderStatusUpdates.delete(norm);
    recentOrderStatusUpdates.delete(`order_${norm}`);

    const matchesId = (candidate) => {
        if (!candidate) return false;
        const cRaw = String(candidate).trim();
        return cRaw === raw || (norm && normalizeSyncOrderId(cRaw) === norm);
    };

    if (Array.isArray(ordersCache)) {
        ordersCache = ordersCache.filter(o => o && !matchesId(o.id) && !matchesId(o.order_id));
    }
    if (typeof foodOrdersCache !== 'undefined' && Array.isArray(foodOrdersCache)) {
        foodOrdersCache = foodOrdersCache.filter(o => o && !matchesId(o.order_id) && !matchesId(o.id));
    }
    if (typeof knownOrderMap !== 'undefined' && knownOrderMap instanceof Map) {
        for (const k of Array.from(knownOrderMap.keys())) {
            if (matchesId(k)) knownOrderMap.delete(k);
        }
    }
    persistOrdersCacheToStorage();

    if (typeof document !== 'undefined') {
        const candidateDomIds = Array.from(new Set([raw, norm, `order_${norm}`].filter(Boolean)));
        for (const domId of candidateDomIds) {
            const row = document.getElementById(`order-row-${domId}`);
            if (row) row.remove();
            const dashRow = document.getElementById(`dash-order-row-${domId}`);
            if (dashRow) dashRow.remove();
        }
    }

    if (typeof currentDrawerOrderId !== 'undefined' && currentDrawerOrderId && matchesId(currentDrawerOrderId) && typeof closeOrderDrawer === 'function') {
        closeOrderDrawer();
    }
}

function registerRecentOrderStatusUpdate(orderId, status, paymentMethod = null, paymentStatus = null) {
    if (!orderId || !status) return;
    const entry = {
        status,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        timestamp: Date.now()
    };
    recentOrderStatusUpdates.set(orderId, entry);
    const norm = normalizeSyncOrderId(orderId);
    if (norm) recentOrderStatusUpdates.set(norm, entry);
}

function reconcileWithRecentOrderUpdates(orders) {
    if (!Array.isArray(orders)) return orders;
    const now = Date.now();
    for (const [id, info] of recentOrderStatusUpdates.entries()) {
        if (now - info.timestamp > 30000) {
            recentOrderStatusUpdates.delete(id);
        }
    }
    return orders
        .filter(o => o && o.id && !isRecentlyDeletedOrder(o.id))
        .map(o => {
            const recent = recentOrderStatusUpdates.get(o.id) || recentOrderStatusUpdates.get(normalizeSyncOrderId(o.id));
            if (recent && (now - recent.timestamp <= 30000)) {
                return {
                    ...o,
                    status: recent.status,
                    payment_method: recent.payment_method || o.payment_method,
                    payment_status: recent.payment_status || o.payment_status
                };
            }
            return o;
        });
}

// ================= 2. PRODUCTS LOAD =================
const recentStockUpdates = new Map(); // `${hostelId}:${productId}` -> { stock_left, in_stock, stock_updated_at, pending, startedAt, confirmedAt }
const inflightStockMutations = new Set(); // `${hostelId}:${productId}` duplicate request guard

function getRecentStockKey(productId, hostelId) {
    const h = (hostelId || (typeof getActiveAdminHostelFilter === 'function' ? getActiveAdminHostelFilter('products') : null) || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return `${h}:${productId}`;
}

function registerRecentStockUpdate(productId, stock_left, in_stock, hostelId = null, opts = {}) {
    if (!productId) return;
    const key = getRecentStockKey(productId, hostelId);
    const now = Date.now();
    recentStockUpdates.set(key, {
        stock_left: Math.max(0, Number(stock_left) || 0),
        in_stock: Boolean(in_stock && Number(stock_left) > 0),
        stock_updated_at: opts.stock_updated_at || null,
        pending: Boolean(opts.pending),
        startedAt: opts.startedAt || now,
        confirmedAt: opts.pending ? 0 : (opts.confirmedAt || now)
    });
}

function clearRecentStockUpdate(productId, hostelId = null) {
    if (!productId) return;
    recentStockUpdates.delete(getRecentStockKey(productId, hostelId));
}

function reconcileWithRecentStockUpdates(products, hostelId = null, fetchStartedAt = Date.now()) {
    if (!Array.isArray(products)) return products;
    const now = Date.now();
    for (const [key, info] of recentStockUpdates.entries()) {
        if (info.pending && (now - info.startedAt > 20000)) {
            recentStockUpdates.delete(key);
        } else if (!info.pending && (now - (info.confirmedAt || info.startedAt) > 5000)) {
            recentStockUpdates.delete(key);
        }
    }
    return products.map(p => {
        const key = getRecentStockKey(p.id, hostelId || p.hostel_id);
        const recent = recentStockUpdates.get(key);
        // Only overlay if mutation is still in-flight OR completed AFTER this fetch began
        if (recent && (recent.pending || (recent.confirmedAt && recent.confirmedAt > fetchStartedAt))) {
            return {
                ...p,
                stock_left: recent.stock_left,
                in_stock: recent.in_stock,
                stock_updated_at: recent.stock_updated_at || p.stock_updated_at
            };
        }
        return p;
    });
}

let currentProductRequestSeq = 0;
async function loadProducts(force = true) {
    const reqSeq = ++currentProductRequestSeq;
    const fetchStartedAt = Date.now();
    try {
        const hostelId = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('products') : null;
        const hostelParam = hostelId ? `&hostel_id=${encodeURIComponent(hostelId)}` : '';
        const forceParam = `&force=true&_t=${Date.now()}`;
        const res = await fetchWithTimeout(`/api/products?includeInactive=true${hostelParam}${forceParam}`, { headers: getAuthHeaders() }, 8000);
        if (reqSeq !== currentProductRequestSeq) return; // Stale query finished late, discard
        if (res.ok) {
            const data = await res.json();
            if (reqSeq !== currentProductRequestSeq) return;
            if (data.products && Array.isArray(data.products)) {
                productsCache = reconcileWithRecentStockUpdates(data.products, hostelId, fetchStartedAt);
                try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
            }
        } else if (res.status === 401) {
            handleAdminAuthError(res);
            return;
        }
        filterProducts();
    } catch (err) {
        if (reqSeq !== currentProductRequestSeq) return;
        console.warn('Network timeout loading products, rendering available cache:', err);
        filterProducts();
    }
}

let currentProductFilter = 'all';
function setProductStatusFilter(status) {
    currentProductFilter = status;
    document.querySelectorAll('.prod-filter-btn').forEach(btn => {
        const active = btn.dataset.status === status;
        btn.className = `prod-filter-btn px-4 py-1.5 rounded-full text-xs transition-all ${active ? 'bg-[#3c4043] text-white font-semibold' : 'border border-[#DADCE0] text-[#5c5f60] hover:bg-[#f1f4f7] font-medium'}`;
    });
    filterProducts();
}

function getAdminAssignedHostelsNormSet() {
    if (isPlatformOwner(currentAdminProfile)) return null;
    if (!currentAdminProfile) return new Set();
    const list = (currentAdminProfile.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
        ? currentAdminProfile.assigned_hostels
        : (currentAdminProfile.assigned_hostel_id ? [currentAdminProfile.assigned_hostel_id] : []);
    if (list.length === 0) return new Set();
    return new Set(list.map(h => (h || '').toUpperCase().replace(/[^A-Z0-9]/g, '')));
}
window.getAdminAssignedHostelsNormSet = getAdminAssignedHostelsNormSet;

function filterProducts() {
    const isOwner = isPlatformOwner();
    document.querySelectorAll('.owner-only-col').forEach(el => {
        el.classList.toggle('hidden', !isOwner);
    });

    const query = (document.getElementById('product-search-input')?.value || '').toLowerCase();
    const prodHostel = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('products') : null;
    const allowedSet = getAdminAssignedHostelsNormSet();

    let filtered = productsCache.filter(p => {
        if (p.deleted) return false;
        const matchesQuery = p.name.toLowerCase().includes(query) || p.category.toLowerCase().includes(query);
        if (!matchesQuery) return false;

        const pHostelNorm = (p.hostel_id || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '');

        // Non-owners must NEVER see products from unassigned hostels (e.g. BH-13)
        if (allowedSet && !allowedSet.has(pHostelNorm)) {
            return false;
        }

        if (prodHostel && prodHostel !== 'ALL') {
            return pHostelNorm === prodHostel.toUpperCase().replace(/[^A-Z0-9]/g, '');
        }
        return true;
    });

    if (currentProductFilter === 'active') {
        filtered = filtered.filter(p => p.in_stock && p.stock_left > 0);
    } else if (currentProductFilter === 'low') {
        filtered = filtered.filter(p => p.stock_left > 0 && p.stock_left <= 4);
    } else if (currentProductFilter === 'out') {
        filtered = filtered.filter(p => !p.in_stock || p.stock_left === 0);
    }

    const tbody = document.getElementById('products-table-tbody');
    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${isOwner ? 10 : 7}" class="p-6 text-center text-[#5c5f60]">No matching products found.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(p => {
        const stock = p.stock_left !== undefined ? Math.max(0, Number(p.stock_left)) : (p.in_stock ? (p.stock_left || 0) : 0);
        const safeProdId = escapeJsArg(p.id);
        const safeProdName = escapeJsArg(p.name || '');
        const safeProdImg = escapeHtml(safeUrl(p.image_url, 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'));
        const statusBadge = stock > 4
            ? `<button onclick="toggleProductStock('${safeProdId}', false)" class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold badge-in-stock cursor-pointer hover:opacity-80 transition-all" title="Click to mark Out of Stock">In Stock</button>`
            : (stock > 0
                ? `<button onclick="toggleProductStock('${safeProdId}', false)" class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold badge-low-stock cursor-pointer hover:opacity-80 transition-all" title="Click to mark Out of Stock">Low Stock (${stock} left)</button>`
                : `<button onclick="toggleProductStock('${safeProdId}', true)" class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold badge-out-of-stock cursor-pointer hover:opacity-80 transition-all" title="Click to set in-stock amount">Out of Stock</button>`);

        const costPrice = Number(p.cost_price !== undefined ? p.cost_price : (p.cost || 0)) || 0;
        const sellingPrice = Number(p.price) || 0;
        const mrp = Number(p.mrp || p.price) || sellingPrice;
        const profitPerUnit = Math.max(0, sellingPrice - costPrice);
        const marginPct = sellingPrice > 0 ? ((profitPerUnit / sellingPrice) * 100).toFixed(1) : '0.0';

        return `
            <tr class="hover:bg-[#f7fafd] transition-colors">
                <td class="p-4">
                    <div class="flex items-center gap-3">
                        <img src="${safeProdImg}" class="w-10 h-10 rounded-md object-cover border border-[#DADCE0] bg-[#f1f4f7]" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'">
                        <div>
                            <p class="font-semibold text-xs text-[#181c1f]">${escapeHtml(p.name)}</p>
                            <p class="text-[10px] text-[#5c5f60] flex items-center gap-1.5 flex-wrap">
                                <span>${escapeHtml(p.unit || 'piece')} • ${escapeHtml(p.size || '')}</span>
                                <span class="text-[9px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-[#0066cc] border border-blue-200">${escapeHtml(p.hostel_id || 'BH-13')}</span>
                            </p>
                        </div>
                    </div>
                </td>
                <td class="p-4 text-[#5c5f60]">${escapeHtml(p.category)}</td>
                ${isOwner ? `<td class="p-4 text-[#5c5f60] font-medium">₹${costPrice.toFixed(2)}</td>` : ''}
                <td class="p-4 font-bold text-[#181c1f]">₹${sellingPrice.toFixed(2)}</td>
                <td class="p-4 text-[#74777a] line-through">₹${mrp.toFixed(2)}</td>
                ${isOwner ? `<td class="p-4 font-bold text-emerald-600">₹${profitPerUnit.toFixed(2)}</td>` : ''}
                ${isOwner ? `
                <td class="p-4">
                    <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${marginPct > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-500'}">
                        ${marginPct}%
                    </span>
                </td>` : ''}
                <td class="p-4">
                    <button onclick="promptCustomStock('${safeProdId}', '${safeProdName}', ${stock})" class="font-semibold text-xs text-[#181c1f] hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded transition-all flex items-center gap-1 cursor-pointer border border-transparent hover:border-emerald-200" title="Click to change exact stock quantity">
                        <span>${stock}</span>
                        <span class="material-symbols-outlined text-[14px] text-[#74777a]">edit</span>
                    </button>
                </td>
                <td class="p-4">${statusBadge}</td>
                <td class="p-4 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                        <button onclick="editProduct('${safeProdId}')" class="p-1.5 text-[#5c5f60] hover:text-[#3c4043] hover:bg-[#ebeef2] rounded-md transition-all cursor-pointer" title="Edit Product">
                            <span class="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                        <button onclick="deactivateProduct('${safeProdId}', '${safeProdName}')" class="p-1.5 text-[#f59e0b] hover:bg-[#fef3c7] rounded-md transition-all cursor-pointer" title="Deactivate (Out of Stock)">
                            <span class="material-symbols-outlined text-[18px]">block</span>
                        </button>
                        ${isOwner ? `
                        <button onclick="deleteProductPermanently('${safeProdId}', '${safeProdName}')" class="p-1.5 text-[#ba1a1a] hover:bg-[#ffdad6] rounded-md transition-all cursor-pointer" title="Delete Completely From Database">
                            <span class="material-symbols-outlined text-[18px]">delete_forever</span>
                        </button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

// ================= 3. INVENTORY LOAD =================
let currentInventoryRequestSeq = 0;
async function loadInventory(force = true) {
    const reqSeq = ++currentInventoryRequestSeq;
    const fetchStartedAt = Date.now();
    try {
        const hostelId = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('inventory') : null;
        const hostelParam = hostelId ? `&hostel_id=${encodeURIComponent(hostelId)}` : '';
        const forceParam = `&force=true&_t=${Date.now()}`;
        const res = await fetchWithTimeout(`/api/products?includeInactive=true${hostelParam}${forceParam}`, { headers: getAuthHeaders() }, 8000);
        if (reqSeq !== currentInventoryRequestSeq) return;
        if (res.ok) {
            const data = await res.json();
            if (reqSeq !== currentInventoryRequestSeq) return;
            if (data.products && Array.isArray(data.products)) {
                productsCache = reconcileWithRecentStockUpdates(data.products, hostelId, fetchStartedAt);
                try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
            }
        } else if (res.status === 401) {
            handleAdminAuthError(res);
            return;
        }
        filterInventory();
    } catch (err) {
        if (reqSeq !== currentInventoryRequestSeq) return;
        console.warn('Network timeout loading inventory, rendering available cache:', err);
        filterInventory();
    }
}

function updateInventoryKpiTiles() {
    if (!Array.isArray(productsCache)) return;

    const allowedSet = getAdminAssignedHostelsNormSet();
    let totalVal = 0;
    let totalUnits = 0;
    let inStockSkus = 0;
    let stockAlerts = 0;
    let totalSkus = 0;

    for (const p of productsCache) {
        if (p.deleted) continue;
        const pHostelNorm = (p.hostel_id || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (allowedSet && !allowedSet.has(pHostelNorm)) continue;
        totalSkus++;
        const stock = p.stock_left !== undefined ? Math.max(0, Number(p.stock_left)) : (p.in_stock ? (p.stock_left || 0) : 0);
        const price = Number(p.price) || 0;
        totalVal += (stock * price);
        totalUnits += stock;
        if (stock > 0) inStockSkus++;
        if (stock <= 4) stockAlerts++;
    }

    const valEl = document.getElementById('inventory-total-value');
    const unitsEl = document.getElementById('inventory-total-units');
    const skusEl = document.getElementById('inventory-active-skus');
    const alertsEl = document.getElementById('inventory-stock-alerts');

    if (valEl) valEl.textContent = '₹' + Math.round(totalVal).toLocaleString('en-IN');
    if (unitsEl) unitsEl.textContent = totalUnits.toLocaleString('en-IN');
    if (skusEl) skusEl.textContent = totalSkus.toLocaleString('en-IN');
    if (alertsEl) alertsEl.textContent = stockAlerts.toLocaleString('en-IN');
}

function filterInventory() {
    updateInventoryKpiTiles();
    const query = (document.getElementById('inventory-search-input')?.value || '').toLowerCase();
    const invHostel = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('inventory') : null;
    const allowedSet = getAdminAssignedHostelsNormSet();

    const filtered = productsCache.filter(p => {
        const matchesQuery = p.name.toLowerCase().includes(query) || p.category.toLowerCase().includes(query);
        if (!matchesQuery) return false;

        const pHostelNorm = (p.hostel_id || 'BH-13').toUpperCase().replace(/[^A-Z0-9]/g, '');

        // Non-owners must NEVER see inventory from unassigned hostels (e.g. BH-13)
        if (allowedSet && !allowedSet.has(pHostelNorm)) {
            return false;
        }

        if (invHostel && invHostel !== 'ALL') {
            return pHostelNorm === invHostel.toUpperCase().replace(/[^A-Z0-9]/g, '');
        }
        return true;
    });
    const tbody = document.getElementById('inventory-table-tbody');

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-[#5c5f60]">No items matching inventory search.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(p => {
        const stock = p.stock_left !== undefined ? Math.max(0, Number(p.stock_left)) : (p.in_stock ? (p.stock_left || 0) : 0);
        const statusBadge = stock > 4
            ? '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold badge-in-stock">In Stock</span>'
            : (stock > 0
                ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold badge-low-stock">Low Stock (${stock} left)</span>`
                : '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold badge-out-of-stock">Out of Stock</span>');

        const safeInvId = escapeJsArg(p.id);
        const safeInvImg = escapeHtml(safeUrl(p.image_url, 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'));
        return `
            <tr class="hover:bg-[#f7fafd] transition-colors">
                <td class="p-4">
                    <div class="flex items-center gap-3">
                        <img src="${safeInvImg}" class="w-8 h-8 rounded object-cover bg-[#f1f4f7]" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'">
                        <div>
                            <span class="font-semibold text-xs text-[#181c1f] block">${escapeHtml(p.name)}</span>
                            <span class="text-[9px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-[#0066cc] border border-blue-200">${escapeHtml(p.hostel_id || 'BH-13')}</span>
                        </div>
                    </div>
                </td>
                <td class="p-4 text-[#5c5f60]">${escapeHtml(p.category)}</td>
                <td class="p-4 font-bold text-sm text-[#181c1f]">${stock}</td>
                <td class="p-4">${statusBadge}</td>
                <td class="p-4 text-center">
                    <div class="inline-flex items-center gap-1.5 bg-[#f1f4f7] p-1 rounded-lg border border-[#DADCE0]">
                        <button onclick="adjustStock('${safeInvId}', -1)" class="w-6 h-6 rounded bg-white hover:bg-[#ebeef2] text-xs font-bold flex items-center justify-center text-[#181c1f] shadow-sm">-1</button>
                        <span class="px-2 font-mono font-bold text-xs">${stock}</span>
                        <button onclick="adjustStock('${safeInvId}', 1)" class="w-6 h-6 rounded bg-white hover:bg-[#ebeef2] text-xs font-bold flex items-center justify-center text-[#181c1f] shadow-sm">+1</button>
                        <button onclick="adjustStock('${safeInvId}', 10)" class="w-7 h-6 rounded bg-[#3c4043] hover:bg-[#262a2d] text-white text-[10px] font-bold flex items-center justify-center shadow-sm">+10</button>
                    </div>
                </td>
                <td class="p-4 text-right">
                    <button onclick="promptCustomStock('${safeInvId}', ${stock})" class="text-xs px-3 py-1 rounded-full border border-[#DADCE0] hover:bg-[#ebeef2] font-semibold">
                        Set Exact
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

async function executeStockMutation({ productId, targetHostel, optimisticStock, bodyPayload, successToastMsg }) {
    const p = productsCache.find(x => x.id === productId);
    const mutationKey = getRecentStockKey(productId, targetHostel);
    if (inflightStockMutations.has(mutationKey)) {
        if (typeof showToast === 'function') {
            showToast('Stock update already in progress for this product...', 'info');
        }
        return false;
    }
    inflightStockMutations.add(mutationKey);

    const prevStock = p ? (p.stock_left !== undefined ? Number(p.stock_left) : 0) : 0;
    const prevInStock = p ? Boolean(p.in_stock) : false;
    const prevStockUpdatedAt = p ? (p.stock_updated_at || null) : null;
    const optimisticInStock = optimisticStock > 0;

    if (p) {
        p.stock_left = optimisticStock;
        p.in_stock = optimisticInStock;
        registerRecentStockUpdate(productId, optimisticStock, optimisticInStock, targetHostel, { pending: true });
        try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
    }
    filterProducts();
    if (typeof filterInventory === 'function') filterInventory();

    try {
        const res = await fetchWithTimeout('/api/products/admin/adjust-stock', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(bodyPayload)
        }, 12000);
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
            handleAdminAuthError(res);
            return false;
        }
        if (res.status === 409 || data.code === 'CONFLICT') {
            clearRecentStockUpdate(productId, targetHostel);
            if (p && data.latestStock) {
                p.stock_left = Number(data.latestStock.stock_left) || 0;
                p.in_stock = Boolean(data.latestStock.in_stock);
                p.stock_updated_at = data.latestStock.updated_at || p.stock_updated_at;
                try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
            }
            if (typeof loadProducts === 'function') await loadProducts(true);
            if (typeof loadInventory === 'function') await loadInventory(true);
            const conflictMsg = data.error || 'Another admin updated this product stock just before you. Latest stock loaded.';
            if (typeof showToast === 'function') showToast(conflictMsg, 'warning');
            alert(conflictMsg);
            return false;
        }
        if (!res.ok || !data.success) {
            throw new Error(data.error || `Server error (${res.status}) updating stock`);
        }

        if (p) {
            p.stock_left = data.stock_left;
            p.in_stock = data.in_stock;
            p.stock_updated_at = data.stock_updated_at || p.stock_updated_at;
            registerRecentStockUpdate(productId, data.stock_left, data.in_stock, targetHostel, {
                pending: false,
                confirmedAt: Date.now(),
                stock_updated_at: data.stock_updated_at || null
            });
            try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
        }
        filterProducts();
        if (typeof filterInventory === 'function') filterInventory();
        if (successToastMsg && typeof showToast === 'function') {
            showToast(typeof successToastMsg === 'function' ? successToastMsg(data) : successToastMsg, 'success');
        }
        return true;
    } catch (err) {
        clearRecentStockUpdate(productId, targetHostel);
        if (p) {
            p.stock_left = prevStock;
            p.in_stock = prevInStock;
            p.stock_updated_at = prevStockUpdatedAt;
            try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
            filterProducts();
            if (typeof filterInventory === 'function') filterInventory();
        }
        const errMsg = 'Stock update failed: ' + err.message;
        if (typeof showToast === 'function') showToast(errMsg, 'error');
        alert(errMsg);
        return false;
    } finally {
        inflightStockMutations.delete(mutationKey);
    }
}

async function adjustStock(productId, delta) {
    const p = productsCache.find(x => x.id === productId);
    const prevStock = p ? (p.stock_left !== undefined ? Number(p.stock_left) : 0) : 0;
    const newStock = Math.max(0, prevStock + Number(delta));

    const hostelId = (typeof getActiveAdminHostelFilter === 'function')
        ? getActiveAdminHostelFilter(activeView === 'inventory' ? 'inventory' : 'products')
        : null;
    const targetHostel = (hostelId && hostelId !== 'ALL') ? canonicalAdminHostel(hostelId) : ((p && (p.hostel_id || p.origin_hostel)) || 'BH-13');

    await executeStockMutation({
        productId,
        targetHostel,
        optimisticStock: newStock,
        bodyPayload: { productId, delta: Number(delta), hostel_id: targetHostel }
    });
}

async function promptCustomStock(productId, name, current) {
    const p = productsCache.find(x => x.id === productId);
    const prevStock = p ? (p.stock_left !== undefined ? Number(p.stock_left) : 0) : 0;

    const input = prompt(`Enter exact stock quantity for "${name}":`, current !== undefined ? current : prevStock);
    if (input === null) return;
    const parsed = parseInt(input, 10);
    if (isNaN(parsed) || parsed < 0 || String(parsed) !== String(input).trim()) {
        alert('Please enter a valid non-negative integer.');
        return;
    }

    const hostelId = (typeof getActiveAdminHostelFilter === 'function')
        ? (getActiveAdminHostelFilter(activeView === 'inventory' ? 'inventory' : 'products'))
        : null;
    const rawTargetHostel = (hostelId && hostelId !== 'ALL') ? hostelId : ((p && (p.hostel_id || p.origin_hostel)) || 'BH-13');
    const targetHostel = canonicalAdminHostel(rawTargetHostel) || 'BH-13';

    await executeStockMutation({
        productId,
        targetHostel,
        optimisticStock: parsed,
        bodyPayload: {
            productId,
            stock: parsed,
            hostel_id: targetHostel,
            expected_stock_updated_at: p?.stock_updated_at || null
        },
        successToastMsg: (data) => `Updated "${name}" stock to ${data.stock_left}`
    });
}

async function toggleProductStock(productId, inStock) {
    const p = productsCache.find(x => x.id === productId);
    if (!p) return;

    const hostelId = (typeof getActiveAdminHostelFilter === 'function')
        ? (getActiveAdminHostelFilter(activeView === 'inventory' ? 'inventory' : 'products'))
        : null;
    const rawTargetHostel = (hostelId && hostelId !== 'ALL') ? hostelId : ((p.hostel_id || p.origin_hostel) || 'BH-13');
    const targetHostel = canonicalAdminHostel(rawTargetHostel) || 'BH-13';

    let targetStock = 0;
    if (inStock) {
        const input = prompt(`Enter exact stock quantity for "${p.name}":`, p.stock_left > 0 ? p.stock_left : '1');
        if (input === null) return;
        targetStock = parseInt(input, 10);
        if (isNaN(targetStock) || targetStock <= 0) {
            alert('Please enter a positive integer (> 0) to mark this product In Stock.');
            return;
        }
    } else {
        if (!confirm(`Mark "${p.name}" as Out of Stock?`)) return;
        targetStock = 0;
    }

    await executeStockMutation({
        productId,
        targetHostel,
        optimisticStock: targetStock,
        bodyPayload: {
            productId,
            stock: targetStock,
            hostel_id: targetHostel,
            expected_stock_updated_at: p.stock_updated_at || null
        },
        successToastMsg: (data) => data.stock_left > 0 ? `Set "${p.name}" stock to ${data.stock_left}` : `Marked "${p.name}" Out of Stock`
    });
}

// ================= 4. ORDERS LOAD =================
async function loadOrders() {
    try {
        const hostelId = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('orders') : null;
        const syncQuery = buildOrdersFetchQuery(hostelId);
        const reqSeq = ++currentOrdersRequestSeq;
        const reqStartedAt = Date.now();
        const res = await fetchWithTimeout(`/api/orders/admin/all${syncQuery}`, { headers: getAuthHeaders() }, 15000);
        if (res.ok) {
            const data = await res.json();
            if (data.orders && Array.isArray(data.orders)) {
                if (reqStartedAt < latestOrdersMutationAt || activeOrderMutationsCount > 0 || reqSeq !== currentOrdersRequestSeq) {
                    filterOrders();
                    return;
                }
                const reconciled = reconcileWithRecentOrderUpdates(data.orders);
                ordersCache = reconciled;
                if (typeof knownOrderMap !== 'undefined' && knownOrderMap instanceof Map) {
                    const incomingIds = new Set(reconciled.map(o => o && o.id).filter(Boolean));
                    for (const k of Array.from(knownOrderMap.keys())) {
                        if (!incomingIds.has(k)) knownOrderMap.delete(k);
                    }
                    reconciled.forEach(o => {
                        if (o && o.id && typeof getOrderSignature === 'function') {
                            knownOrderMap.set(o.id, getOrderSignature(o));
                        }
                    });
                }
                persistOrdersCacheToStorage();
                updateDailyRevenue();
                updateKpiCountersFromCache();
            }
        } else if (res.status === 401) {
            handleAdminAuthError(res);
            return;
        }
        filterOrders();
    } catch (err) {
        console.warn('Network timeout loading orders, rendering available cache:', err);
        filterOrders();
    }
}

// ============================================================
// WEB PUSH NOTIFICATION CLIENT ENGINE (RFC 8291)
// ============================================================
let pushSubscription = null;
let vapidPublicKey = null;

// Listen for background service worker notifications clicking
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'NAVIGATE_ORDER') {
            switchView('orders');
            if (event.data.orderId) {
                setTimeout(() => openOrderDrawer(event.data.orderId), 350);
            }
        }
    });
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

async function getVapidKey() {
    if (vapidPublicKey) return vapidPublicKey;
    try {
        const res = await fetch('/api/notifications/vapid-public-key');
        const data = await res.json();
        if (data.success && data.publicKey) {
            vapidPublicKey = data.publicKey;
            return vapidPublicKey;
        }
    } catch (e) {
        console.warn('Failed to fetch VAPID key:', e.message);
    }
    return null;
}

async function checkPushStatus() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        updatePushUI(false, 'Unsupported');
        return false;
    }

    try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
            updatePushUI(false);
            const banner = document.getElementById('push-unlock-banner');
            if (banner) {
                if (Notification.permission !== 'denied' && localStorage.getItem('lpuquick_push_dismissed') !== 'true') {
                    banner.classList.remove('hidden');
                } else {
                    banner.classList.add('hidden');
                }
            }
            return false;
        }

        pushSubscription = await reg.pushManager.getSubscription();
        const isSubscribed = Boolean(pushSubscription);
        updatePushUI(isSubscribed);

        const banner = document.getElementById('push-unlock-banner');
        if (banner) {
            if (!isSubscribed && Notification.permission !== 'denied' && localStorage.getItem('lpuquick_push_dismissed') !== 'true') {
                banner.classList.remove('hidden');
            } else {
                banner.classList.add('hidden');
            }
        }
        return isSubscribed;
    } catch (e) {
        console.warn('Error checking push status:', e);
        return false;
    }
}

function updatePushUI(active, label) {
    const btn = document.getElementById('btn-push-toggle');
    const icon = document.getElementById('push-icon');
    const text = document.getElementById('push-status-text');

    if (!btn || !icon || !text) return;

    if (label === 'Unsupported') {
        btn.classList.add('hidden');
        return;
    }

    if (active) {
        btn.className = 'bg-emerald-50 hover:bg-emerald-100 text-[#137333] border border-emerald-300 px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm active:scale-95';
        icon.textContent = 'notifications_active';
        text.textContent = 'Push Alerts: ON';
        text.className = 'hidden sm:inline text-emerald-800';
    } else {
        btn.className = 'bg-blue-50 hover:bg-blue-100 text-[#1a73e8] border border-blue-200 px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm active:scale-95';
        icon.textContent = 'notifications';
        text.textContent = 'Push Alerts: OFF';
        text.className = 'hidden sm:inline text-[#1a73e8]';
    }
}

let isEnablingPush = false;

async function enablePushNotifications() {
    if (isEnablingPush) return false;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        showToast('Push notifications not supported on this browser', 'warning');
        return false;
    }

    isEnablingPush = true;
    const banner = document.getElementById('push-unlock-banner');
    const bannerBtn = banner ? (banner.querySelector('.turn-on-btn') || banner.querySelector('span.bg-white')) : null;
    const origBtnText = bannerBtn ? bannerBtn.textContent : '';
    if (bannerBtn) {
        bannerBtn.textContent = 'Enabling...';
        bannerBtn.classList.add('opacity-75', 'pointer-events-none');
    }

    try {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            showToast('Push notification permission was denied in browser settings', 'warning');
            updatePushUI(false);
            return false;
        }

        const pubKey = await getVapidKey();
        if (!pubKey) {
            showToast('Unable to reach push server. Try again in a moment.', 'error');
            return false;
        }

        // 1. Ensure Service Worker is registered
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
            reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        }
        await navigator.serviceWorker.ready;

        // 2. Fetch or create subscription with automatic retry/cleanup
        let sub = await reg.pushManager.getSubscription();
        const convertedVapidKey = urlBase64ToUint8Array(pubKey);

        if (!sub) {
            try {
                sub = await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: convertedVapidKey
                });
            } catch (subscribeErr) {
                console.warn('[Push] Direct subscribe failed, attempting recovery:', subscribeErr.message);
                // Clear any stale or orphaned subscription state and retry once
                try {
                    const stale = await reg.pushManager.getSubscription();
                    if (stale) await stale.unsubscribe();
                } catch (_) { }

                sub = await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: convertedVapidKey
                });
            }
        }
        pushSubscription = sub;

        // 3. Register with server (with hostel permissions for targeted push)
        await fetch('/api/notifications/subscribe', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                subscription: sub.toJSON(),
                adminId: currentAdminProfile?.id || null,
                adminName: currentAdminProfile?.name || 'Admin',
                assigned_hostels: currentAdminProfile?.assigned_hostels || (currentAdminProfile?.assigned_hostel_id ? [currentAdminProfile.assigned_hostel_id] : []),
                hostelId: currentAdminProfile?.assigned_hostel_id || null,
                is_owner: isPlatformOwner(currentAdminProfile),
                roles: currentAdminProfile?.roles || ['delivery_person']
            })
        });

        updatePushUI(true);
        if (banner) banner.classList.add('hidden');

        showToast('✅ Push Notifications Active! Alerts will wake your device even when closed.', 'success');

        // Trigger immediate confirmation alert
        fetch('/api/notifications/test', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                adminId: currentAdminProfile?.id || null,
                adminName: currentAdminProfile?.name || 'Admin'
            })
        }).catch(() => { });

        return true;
    } catch (e) {
        console.error('Error enabling push:', e);
        const errMsg = e.message || '';
        let userFriendlyMsg = 'Push setup error: ' + errMsg;

        const isBrave = (navigator.brave && typeof navigator.brave.isBrave === 'function');
        let braveDetected = false;
        if (isBrave) {
            try { braveDetected = await navigator.brave.isBrave(); } catch (_) { }
        }

        if (braveDetected) {
            userFriendlyMsg = 'Brave Browser blocked push. Enable "Use Google services for push messaging" in brave://settings/privacy, then reload.';
        } else if (errMsg.includes('push service error') || errMsg.includes('Registration failed')) {
            userFriendlyMsg = 'Push service unreachable. Campus Wi-Fi/firewall, VPN, or Incognito mode is blocking Google FCM. In-app chimes will still alert you!';
        }

        showToast(userFriendlyMsg, 'error');
        return false;
    } finally {
        isEnablingPush = false;
        if (bannerBtn) {
            bannerBtn.textContent = origBtnText;
            bannerBtn.classList.remove('opacity-75', 'pointer-events-none');
        }
    }
}

async function disablePushNotifications() {
    try {
        if (pushSubscription) {
            const endpoint = pushSubscription.endpoint;
            await pushSubscription.unsubscribe();
            pushSubscription = null;
            await fetch('/api/notifications/unsubscribe', {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({ endpoint })
            }).catch(() => { });
        }
        updatePushUI(false);
        showToast('Push notifications disabled for this device', 'info');
    } catch (e) {
        console.error('Disable push error:', e);
    }
}

function togglePushNotifications() {
    if (pushSubscription) {
        disablePushNotifications();
    } else {
        enablePushNotifications();
    }
}

function dismissPushBanner() {
    localStorage.setItem('lpuquick_push_dismissed', 'true');
    const banner = document.getElementById('push-unlock-banner');
    if (banner) banner.classList.add('hidden');
}

// ============================================================
// ORDER CLAIMING & DELIVERY TRANSFER HANDSHAKE LOGIC
// ============================================================

let currentPendingTransferOrder = null;
const inFlightOrderClaims = new Set();

async function claimOrder(orderId) {
    if (!orderId) return;
    if (inFlightOrderClaims.has(orderId)) return; // Prevent double-clicking / duplicate concurrent attempts from same UI
    inFlightOrderClaims.add(orderId);

    // Collect and disable any active claim buttons for this order
    const claimBtns = [];
    document.querySelectorAll(`button[onclick*="claimOrder('${orderId}')"]`).forEach(b => claimBtns.push(b));
    if (typeof currentDrawerOrderId !== 'undefined' && currentDrawerOrderId === orderId) {
        const drawerBtn = document.getElementById('btn-drawer-claim');
        if (drawerBtn) claimBtns.push(drawerBtn);
    }
    claimBtns.forEach(btn => {
        btn.disabled = true;
        btn.dataset.originalHtml = btn.innerHTML;
        btn.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin">sync</span><span>Accepting...</span>';
    });

    try {
        const myId = currentAdminProfile?.id;
        const myName = currentAdminProfile?.name || 'Delivery Rider';
        const res = await fetchWithTimeout(`/api/orders/${orderId}/claim`, {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                adminId: myId,
                adminName: myName
            })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            showToast(data.message || 'Delivery accepted successfully!', 'success');

            const returnedOrder = data.order || {};
            const assignedName = returnedOrder.delivery_assignment?.assigned_to_name || returnedOrder.rider_name || myName;
            const updatedDa = returnedOrder.delivery_assignment || {
                assigned_to: myId,
                assigned_to_name: assignedName,
                name: assignedName,
                is_claimed: true,
                claimed_at: new Date().toISOString()
            };
            if (!updatedDa.assigned_to && myId) updatedDa.assigned_to = myId;
            if (!updatedDa.assigned_to_name) updatedDa.assigned_to_name = assignedName;
            updatedDa.is_claimed = true;

            const idx = ordersCache.findIndex(o => o.id === orderId);
            const updatedOrder = {
                ...(idx >= 0 ? ordersCache[idx] : {}),
                ...returnedOrder,
                rider_name: assignedName,
                delivery_assignment: updatedDa
            };
            if (idx >= 0) {
                ordersCache[idx] = updatedOrder;
            } else {
                ordersCache.unshift(updatedOrder);
            }

            if (typeof getOrderSignature === 'function') {
                knownOrderMap.set(orderId, getOrderSignature(updatedOrder));
            }

            filterOrders();
            if (currentDrawerOrderId === orderId) {
                updateDrawerDispatchCard(updatedOrder);
                openOrderDrawer(orderId);
            }
        } else if (res.status === 409 || data.code === 'ALREADY_CLAIMED') {
            // First-Come-First-Served conflict: another courier accepted right before this request
            const winnerName = data.claimed_by || 'another delivery partner';
            showToast(`⚡ Order was just accepted by ${winnerName}. First to accept gets the order!`, 'warning');

            const idx = ordersCache.findIndex(o => o.id === orderId);
            if (idx >= 0) {
                const existingDa = ordersCache[idx].delivery_assignment || {};
                ordersCache[idx] = {
                    ...ordersCache[idx],
                    rider_name: winnerName,
                    delivery_assignment: {
                        ...existingDa,
                        assigned_to_name: winnerName,
                        name: winnerName,
                        is_claimed: true,
                        claimed_at: data.claimed_at || new Date().toISOString()
                    }
                };
                if (typeof getOrderSignature === 'function') {
                    knownOrderMap.set(orderId, getOrderSignature(ordersCache[idx]));
                }
                filterOrders();
                if (typeof currentDrawerOrderId !== 'undefined' && currentDrawerOrderId === orderId) {
                    updateDrawerDispatchCard(ordersCache[idx]);
                }
            } else {
                loadOrders();
            }
        } else {
            showToast(data.error || 'Failed to claim order. It may have already been accepted.', 'error');
            claimBtns.forEach(btn => {
                btn.disabled = false;
                if (btn.dataset.originalHtml) btn.innerHTML = btn.dataset.originalHtml;
            });
            loadOrders();
        }
    } catch (err) {
        showToast('Error claiming order: ' + err.message, 'error');
        claimBtns.forEach(btn => {
            btn.disabled = false;
            if (btn.dataset.originalHtml) btn.innerHTML = btn.dataset.originalHtml;
        });
    } finally {
        inFlightOrderClaims.delete(orderId);
    }
}

async function loadDeliveryStaffForTransfer(order = null) {
    const select = document.getElementById('transfer-target-admin');
    if (!select) return;
    select.innerHTML = '<option value="">Loading available staff...</option>';

    try {
        const res = await fetchWithTimeout('/api/orders/admin/delivery-staff', {
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (res.ok && data.staff) {
            const currentAssignedId = order?.delivery_assignment?.assigned_to || null;
            const currentAssignedName = (order?.delivery_assignment?.assigned_to_name || order?.rider_name || '').trim().toLowerCase();

            // Include all delivery staff so the logged-in admin can always see and select themselves.
            // Only the currently assigned runner for this specific order is marked disabled.
            const availableStaff = data.staff;
            if (availableStaff.length === 0) {
                select.innerHTML = '<option value="">No delivery staff found</option>';
                return;
            }

            let optionsHtml = '';
            let hasSelectableOnline = false;

            optionsHtml += availableStaff.map(s => {
                const isOffline = s.availability_status === 'Offline' || s.is_available === false;
                const isCurrentlyAssigned = Boolean(
                    (currentAssignedId && s.id === currentAssignedId) ||
                    (currentAssignedName && s.name && s.name.trim().toLowerCase() === currentAssignedName && currentAssignedName !== 'unassigned')
                );

                const isOwnerRole = s.is_owner || (Array.isArray(s.roles) && s.roles.includes('owner'));
                const isRiderRole = Array.isArray(s.roles) && s.roles.includes('delivery_person');
                const isStoreMgrRole = Array.isArray(s.roles) && s.roles.includes('store_manager');

                let roleBadge = ' [Delivery Partner]';
                if (isOwnerRole) {
                    roleBadge = ' [Owner & Delivery]';
                } else if (isStoreMgrRole && isRiderRole) {
                    roleBadge = ' [Store Mgr & Delivery Partner]';
                } else if (isStoreMgrRole) {
                    roleBadge = ' [Store Mgr]';
                }

                const isMe = (currentAdminProfile?.id && s.id === currentAdminProfile.id) ? ' (You)' : '';

                let statusBadge = '';
                let isDisabled = false;

                if (isCurrentlyAssigned) {
                    statusBadge = ' [Currently Assigned - Cannot transfer to current runner]';
                    isDisabled = true;
                } else if (isOffline) {
                    statusBadge = ' [OFFLINE - Cannot receive transfers]';
                    isDisabled = true;
                } else {
                    hasSelectableOnline = true;
                }

                const loadBadge = (isOffline || isCurrentlyAssigned) ? '' : (s.active_deliveries > 0 ? ` (${s.active_deliveries} active orders)` : ' (Available)');
                const disabledAttr = isDisabled ? ' disabled class="text-slate-400 bg-slate-100"' : '';

                return `<option value="${s.id}" data-name="${s.name}"${disabledAttr}>${s.name}${roleBadge}${isMe}${statusBadge}${loadBadge}</option>`;
            }).join('');

            if (!hasSelectableOnline) {
                optionsHtml = '<option value="" disabled selected>⚠️ All other delivery partners are currently OFFLINE</option>' + optionsHtml;
            }

            select.innerHTML = optionsHtml;

            // Auto-select the first non-disabled option
            const firstEnabled = select.querySelector('option:not([disabled])');
            if (firstEnabled) firstEnabled.selected = true;
        } else {
            select.innerHTML = '<option value="">Failed to load staff list</option>';
        }
    } catch (e) {
        select.innerHTML = `<option value="">Error: ${escapeHtml(e.message)}</option>`;
    }
}

function openTransferModal(orderId) {
    const order = ordersCache.find(o => o.id === orderId);
    if (!order) return;

    document.getElementById('transfer-order-id').value = orderId;
    document.getElementById('transfer-order-label').textContent = `#${(orderId || '').replace('order_', '').toUpperCase()}`;
    document.getElementById('transfer-order-room').textContent = order.delivery_address || 'Campus Hostel';

    const currRider = order.delivery_assignment?.assigned_to_name || order.rider_name || 'Unassigned';
    document.getElementById('transfer-order-curr-rider').textContent = currRider;

    const errorDiv = document.getElementById('transfer-form-error');
    if (errorDiv) errorDiv.classList.add('hidden');

    loadDeliveryStaffForTransfer(order);
    document.getElementById('modal-transfer-order').classList.remove('hidden');
}

function closeTransferModal() {
    document.getElementById('modal-transfer-order').classList.add('hidden');
}

function handleTransferReasonSelect(val) {
    const custom = document.getElementById('transfer-reason-custom');
    if (!custom) return;
    if (val === 'Other') {
        custom.classList.remove('hidden');
        custom.focus();
    } else {
        custom.classList.add('hidden');
    }
}

async function submitOrderTransfer(e) {
    e.preventDefault();
    const orderId = document.getElementById('transfer-order-id').value;
    const targetSelect = document.getElementById('transfer-target-admin');
    const toAdminId = targetSelect.value;
    const toAdminName = targetSelect.options[targetSelect.selectedIndex]?.dataset.name || 'Delivery Admin';

    if (!toAdminId) {
        alert('Please select a recipient admin for the transfer');
        return;
    }

    const reasonSelect = document.getElementById('transfer-reason-select').value;
    const customInput = document.getElementById('transfer-reason-custom').value;
    const reason = (reasonSelect === 'Other' && customInput) ? customInput : reasonSelect;

    const submitBtn = document.getElementById('btn-submit-transfer');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>Sending...</span>';
    }

    try {
        const res = await fetchWithTimeout(`/api/orders/${orderId}/transfer/request`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ toAdminId, toAdminName, reason })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            const isMe = toAdminId === currentAdminProfile?.id;
            const successMsg = isMe ? 'Order successfully assigned to you!' : (data.message || `Transfer request sent to ${toAdminName}!`);
            showToast(successMsg, 'success');
            closeTransferModal();
            const idx = ordersCache.findIndex(o => o.id === orderId);
            if (idx >= 0 && data.order) {
                ordersCache[idx] = { ...ordersCache[idx], ...data.order };
            }
            filterOrders();
        } else {
            const errBox = document.getElementById('transfer-form-error');
            if (errBox) {
                errBox.textContent = data.error || 'Failed to initiate transfer';
                errBox.classList.remove('hidden');
            }
        }
    } catch (err) {
        alert('Transfer request failed: ' + err.message);
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span>Send Transfer Request</span><span class="material-symbols-outlined text-sm">send</span>';
        }
    }
}

async function respondToTransfer(orderId, accept) {
    if (!orderId) return;
    try {
        const res = await fetchWithTimeout(`/api/orders/${orderId}/transfer/respond`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ accept })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            showToast(data.message, accept ? 'success' : 'info');
            const banner = document.getElementById('incoming-transfer-banner');
            if (banner && currentPendingTransferOrder?.orderId === orderId) {
                banner.classList.add('hidden');
                currentPendingTransferOrder = null;
            }
            loadOrders();
        } else {
            showToast(data.error || 'Failed to respond to transfer', 'error');
        }
    } catch (err) {
        showToast('Error responding to transfer: ' + err.message, 'error');
    }
}

function handleBannerTransferResponse(accept) {
    if (currentPendingTransferOrder && currentPendingTransferOrder.orderId) {
        respondToTransfer(currentPendingTransferOrder.orderId, accept);
    }
}

function showIncomingTransferAlert(transferData) {
    currentPendingTransferOrder = transferData;
    const banner = document.getElementById('incoming-transfer-banner');
    const txt = document.getElementById('incoming-transfer-text');
    if (banner && txt) {
        const shortId = (transferData.orderId || '').replace('order_', '').slice(0, 8).toUpperCase();
        txt.innerHTML = `🛵 <strong>${escapeHtml(transferData.fromName)}</strong> requested to transfer Order <span class="font-mono underline">#${escapeHtml(shortId)}</span> to you! (${escapeHtml(transferData.reason || 'Assistance requested')})`;
        banner.classList.remove('hidden');
        try { playCampusChime(); } catch (e) { }
    }
}

// ==========================================
// ORDER EDITING & UNAVAILABLE ITEMS
// ==========================================
let currentEditOrderData = null;
let currentEditOrderItems = [];

async function openEditOrderModal(orderId) {
    if (!orderId) {
        showToast('No active order selected to edit.', 'warning');
        return;
    }

    let order = ordersCache.find(o => o.id === orderId);
    if (!order || !order.items || order.items.length === 0) {
        try {
            const res = await fetchWithTimeout(`/api/orders/admin/detail/${orderId}`, { headers: getAuthHeaders() }, 6000);
            if (res.ok) {
                const d = await res.json();
                if (d.order) order = d.order;
            }
        } catch (e) { }
    }

    if (!order) {
        showToast('Unable to fetch order details for editing.', 'error');
        return;
    }

    if (['Delivered', 'Cancelled'].includes(order.status)) {
        alert(`Cannot edit an order that is already ${order.status}.`);
        return;
    }

    currentEditOrderData = order;
    currentEditOrderItems = (order.items || []).map(it => ({
        id: it.id,
        product_id: it.product_id,
        name: it.name || it.products?.name || 'Campus Item',
        image_url: it.image_url || it.products?.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60',
        unit_price: Number(it.unit_price || it.price || it.products?.price) || 0,
        original_qty: Number(it.quantity) || 1,
        quantity: Number(it.quantity) || 1
    }));

    // Reset modal fields
    document.getElementById('edit-order-id').value = order.id;
    const subTitle = document.getElementById('modal-edit-order-subtitle');
    if (subTitle) {
        subTitle.textContent = `Order #${order.id.replace('order_', '').toUpperCase()} · ${order.customer_name || 'Student'} (${order.delivery_address || 'Room'})`;
    }

    const errBox = document.getElementById('edit-order-error');
    if (errBox) errBox.classList.add('hidden');

    const notesInput = document.getElementById('edit-order-notes');
    if (notesInput) notesInput.value = '';

    const reasonSelect = document.getElementById('edit-order-reason');
    if (reasonSelect) reasonSelect.selectedIndex = 0;

    const restockCheck = document.getElementById('edit-restock-checkbox');
    if (restockCheck) restockCheck.checked = true;

    renderEditOrderItems();
    calculateEditOrderPreview();

    document.getElementById('modal-edit-order').classList.remove('hidden');
}

function closeEditOrderModal() {
    document.getElementById('modal-edit-order').classList.add('hidden');
    currentEditOrderData = null;
    currentEditOrderItems = [];
}

function renderEditOrderItems() {
    const container = document.getElementById('edit-order-items-container');
    if (!container) return;

    if (currentEditOrderItems.length === 0) {
        container.innerHTML = '<p class="text-[#5c5f60] p-4 text-center">No items recorded in this order.</p>';
        return;
    }

    container.innerHTML = currentEditOrderItems.map(item => {
        const isRemoved = item.quantity === 0;
        const rowClass = isRemoved
            ? 'bg-rose-50/70 border-rose-200 opacity-75'
            : 'bg-[#f7fafd] border-[#DADCE0]';

        return `
            <div class="flex items-center justify-between p-2.5 rounded-xl border ${rowClass} transition-all">
                <div class="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
                    <img src="${item.image_url}" class="w-9 h-9 rounded-lg object-cover bg-white shrink-0 border border-[#DADCE0]" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'">
                    <div class="min-w-0">
                        <p class="font-bold text-xs text-[#181c1f] truncate ${isRemoved ? 'line-through text-[#74777a]' : ''}">${escapeHtml(item.name)}</p>
                        <p class="text-[10px] text-[#5c5f60]">₹${item.unit_price} each · Orig: ${item.original_qty}x</p>
                    </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                    ${isRemoved ? `
                        <span class="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">Unavailable</span>
                        <button type="button" onclick="restoreEditItem('${item.id || item.product_id}', ${item.original_qty})"
                            class="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-[#DADCE0] text-[10px] font-bold text-[#1a73e8] transition-colors shadow-xs">
                            Restore
                        </button>
                    ` : `
                        <div class="inline-flex items-center gap-1 bg-white border border-[#DADCE0] rounded-lg p-0.5 shadow-xs">
                            <button type="button" onclick="changeEditItemQty('${item.id || item.product_id}', -1)"
                                class="w-6 h-6 rounded bg-[#f1f4f7] hover:bg-slate-200 text-xs font-black flex items-center justify-center text-[#181c1f]">-</button>
                            <span class="px-2 font-mono font-bold text-xs text-[#181c1f]">${item.quantity}</span>
                            <button type="button" onclick="changeEditItemQty('${item.id || item.product_id}', 1)"
                                class="w-6 h-6 rounded bg-[#f1f4f7] hover:bg-slate-200 text-xs font-black flex items-center justify-center text-[#181c1f]">+</button>
                        </div>
                        <button type="button" onclick="markEditItemUnavailable('${item.id || item.product_id}')"
                            class="p-1 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors" title="Mark this item as unavailable / remove">
                            <span class="material-symbols-outlined text-[18px]">delete_outline</span>
                        </button>
                    `}
                </div>
            </div>
        `;
    }).join('');
}

function changeEditItemQty(id, delta) {
    const it = currentEditOrderItems.find(x => (x.id === id || x.product_id === id));
    if (!it) return;
    const next = Math.max(0, it.quantity + delta);
    it.quantity = next;
    renderEditOrderItems();
    calculateEditOrderPreview();
}

function markEditItemUnavailable(id) {
    const it = currentEditOrderItems.find(x => (x.id === id || x.product_id === id));
    if (!it) return;
    it.quantity = 0;
    renderEditOrderItems();
    calculateEditOrderPreview();
}

function restoreEditItem(id, origQty) {
    const it = currentEditOrderItems.find(x => (x.id === id || x.product_id === id));
    if (!it) return;
    it.quantity = origQty || 1;
    renderEditOrderItems();
    calculateEditOrderPreview();
}

function calculateEditOrderPreview() {
    const remaining = currentEditOrderItems.filter(x => x.quantity > 0);
    const newSubtotal = remaining.reduce((acc, it) => acc + (it.quantity * it.unit_price), 0);
    const deliveryFee = Number(currentEditOrderData?.delivery_fee) || 0;
    const platformFee = Number(currentEditOrderData?.platform_fee) || 0;
    const tax = Number(currentEditOrderData?.tax) || 0;
    const newTotal = newSubtotal + deliveryFee + platformFee + tax;
    const prevTotal = Number(currentEditOrderData?.total) || 0;
    const diff = newTotal - prevTotal;

    const prevEl = document.getElementById('edit-prev-total');
    const newEl = document.getElementById('edit-new-total');
    const diffBadge = document.getElementById('edit-diff-badge');
    const countEl = document.getElementById('edit-items-count');

    if (prevEl) prevEl.textContent = '₹' + prevTotal;
    if (newEl) newEl.textContent = '₹' + newTotal;
    if (diffBadge) {
        if (diff < 0) {
            diffBadge.textContent = `-₹${Math.abs(diff)}`;
            diffBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800';
        } else if (diff > 0) {
            diffBadge.textContent = `+₹${diff}`;
            diffBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800';
        } else {
            diffBadge.textContent = 'No change';
            diffBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700';
        }
    }
    if (countEl) {
        countEl.textContent = `${remaining.reduce((a, b) => a + b.quantity, 0)} units`;
    }
}

async function submitOrderEdit(event) {
    if (event) event.preventDefault();
    if (!currentEditOrderData) return;

    const remaining = currentEditOrderItems.filter(x => x.quantity > 0);
    const errBox = document.getElementById('edit-order-error');

    if (remaining.length === 0) {
        if (errBox) {
            errBox.textContent = 'Cannot remove all items from this order. If all items are unavailable, please Cancel the order instead.';
            errBox.classList.remove('hidden');
        }
        return;
    }

    const hasChanges = currentEditOrderItems.some(it => it.quantity !== it.original_qty);
    if (!hasChanges) {
        if (errBox) {
            errBox.textContent = 'No changes were detected in the item quantities.';
            errBox.classList.remove('hidden');
        }
        return;
    }

    const reason = document.getElementById('edit-order-reason')?.value || 'Item Out of Stock at Dark Store';
    const notes = document.getElementById('edit-order-notes')?.value || '';
    const restockRemoved = document.getElementById('edit-restock-checkbox')?.checked !== false;

    const submitBtn = document.getElementById('btn-submit-order-edit');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>Saving & Recalculating...</span>';
    }

    try {
        const res = await fetchWithTimeout(`/api/orders/admin/${currentEditOrderData.id}/edit`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                items: currentEditOrderItems.map(it => ({
                    id: it.id,
                    product_id: it.product_id,
                    quantity: it.quantity,
                    unit_price: it.unit_price,
                    name: it.name
                })),
                reason,
                notes,
                restockRemoved
            })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            showToast(`Order #${currentEditOrderData.id.replace('order_', '').toUpperCase()} updated! New Total: ₹${data.order.total}`, 'success');

            // Update local cache
            const idx = ordersCache.findIndex(o => o.id === currentEditOrderData.id);
            if (idx >= 0 && data.order) {
                ordersCache[idx] = { ...ordersCache[idx], ...data.order };
            }

            closeEditOrderModal();

            // Refresh drawer if open
            if (currentDrawerOrderId === currentEditOrderData.id) {
                viewOrderDetails(currentDrawerOrderId);
            }

            filterOrders();
            loadInventory();
        } else {
            if (errBox) {
                errBox.textContent = data.error || 'Failed to update order';
                errBox.classList.remove('hidden');
            }
        }
    } catch (err) {
        alert('Failed to edit order: ' + err.message);
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span>Save & Recalculate Order</span><span class="material-symbols-outlined text-sm">check</span>';
        }
    }
}

function updateDrawerDispatchCard(order) {
    if (!order) return;
    const da = order.delivery_assignment || {};
    const s = (order.status || '').toLowerCase();
    const isDelivered = s === 'delivered';
    const isCancelled = s === 'cancelled';
    const rawRider = typeof order.rider_name === 'string' && !order.rider_name.startsWith('{') ? order.rider_name.trim() : null;
    const hasExplicitRider = rawRider && !['Alex', 'Campus Express', 'Unassigned', 'unassigned'].includes(rawRider);
    const isClaimed = Boolean(
        (da.is_claimed && (da.assigned_to || da.assigned_to_name || da.name)) ||
        da.assigned_to ||
        hasExplicitRider
    );
    const myId = currentAdminProfile?.id;
    const myName = (currentAdminProfile?.name || '').trim().toLowerCase();
    const assignedRiderName = da.assigned_to_name || da.name || (hasExplicitRider ? rawRider : null) || 'Delivery Rider';
    const isAssignedToMe = (da.assigned_to && myId && da.assigned_to === myId) ||
        (myName && assignedRiderName && assignedRiderName.toLowerCase() === myName);
    const isOwnerOrStoreMgr = currentAdminProfile?.is_owner || (currentAdminProfile?.roles || []).includes('owner') || (currentAdminProfile?.roles || []).includes('store_manager');

    const badge = document.getElementById('drawer-dispatch-status-badge');
    const nameEl = document.getElementById('drawer-dispatch-runner-name');
    const timeEl = document.getElementById('drawer-dispatch-claimed-time');
    const btnClaim = document.getElementById('btn-drawer-claim');
    const btnTransfer = document.getElementById('btn-drawer-transfer');
    const transferBanner = document.getElementById('drawer-transfer-banner');
    const transferTxt = document.getElementById('drawer-transfer-text');
    const transferActions = document.getElementById('drawer-transfer-actions');

    if (btnClaim) btnClaim.classList.add('hidden');
    if (btnTransfer) btnTransfer.classList.add('hidden');
    if (transferBanner) transferBanner.classList.add('hidden');

    if (isDelivered) {
        if (badge) {
            badge.textContent = 'Delivered ✓';
            badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300';
        }
        if (nameEl) {
            nameEl.textContent = (assignedRiderName && assignedRiderName !== 'Delivery Rider')
                ? `Delivered by: ${assignedRiderName}`
                : 'Order completed & delivered to customer';
        }
        if (timeEl) {
            timeEl.textContent = da.claimed_at ? `Accepted at ${new Date(da.claimed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Delivery completed';
        }
        return;
    }

    if (isCancelled) {
        if (badge) {
            badge.textContent = 'Cancelled ✕';
            badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200';
        }
        if (nameEl) nameEl.textContent = 'Order was cancelled. No delivery required.';
        if (timeEl) timeEl.textContent = 'Cancelled';
        return;
    }

    // Active order dispatch states
    if (isClaimed) {
        const riderName = assignedRiderName;
        if (badge) {
            badge.textContent = isAssignedToMe ? '🛵 Assigned to You' : 'Assigned';
            badge.className = isAssignedToMe
                ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300'
                : 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300';
        }
        if (nameEl) nameEl.textContent = isAssignedToMe ? `You are delivering this order (${riderName})` : `Assigned Rider: ${riderName}`;
        if (timeEl) timeEl.textContent = da.claimed_at ? `Claimed at: ${new Date(da.claimed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Accepted';

        if (btnTransfer) btnTransfer.classList.toggle('hidden', !isAssignedToMe && !isOwnerOrStoreMgr);

        if (da.transfer && da.transfer.status === 'PENDING') {
            if (transferBanner) {
                transferBanner.classList.remove('hidden');
                const isOfferedToMe = da.transfer.to_id === myId;
                if (isOfferedToMe) {
                    transferTxt.textContent = `🛵 ${da.transfer.from_name} wants to transfer this order to you! Reason: ${da.transfer.reason}`;
                    if (transferActions) transferActions.classList.remove('hidden');
                } else {
                    transferTxt.textContent = `⏳ Transfer pending to ${da.transfer.to_name} (Reason: ${da.transfer.reason})`;
                    if (transferActions) transferActions.classList.add('hidden');
                }
            }
        }
    } else {
        // Unassigned active order
        if (badge) {
            badge.textContent = '⚡ Unassigned Pool';
            badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300';
        }
        const canAcceptDelivery = Boolean(currentAdminProfile && (
            currentAdminProfile.is_owner ||
            (Array.isArray(currentAdminProfile.roles) && (currentAdminProfile.roles.includes('delivery_person') || currentAdminProfile.roles.includes('owner')))
        ));
        if (nameEl) nameEl.textContent = canAcceptDelivery ? 'No delivery person assigned. You can accept this delivery.' : 'No delivery person assigned. Waiting for active courier.';
        if (timeEl) timeEl.textContent = 'Waiting for runner acceptance';
        if (btnClaim) {
            if (canAcceptDelivery) {
                btnClaim.classList.remove('hidden');
                btnClaim.innerHTML = '<span class="material-symbols-outlined text-sm">electric_bolt</span><span>Accept Delivery</span>';
            } else {
                btnClaim.classList.add('hidden');
            }
        }
    }
}

function getISTDateStr(dateInput) {
    try {
        const d = new Date(dateInput);
        if (isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
    } catch (e) {
        return '';
    }
}

let currentOrderFilter = 'all';
function setOrderStatusFilter(status) {
    currentOrderFilter = status;
    const filterSelect = document.getElementById('orders-quick-filter');
    if (filterSelect) {
        const optionExists = Array.from(filterSelect.options).some(opt => opt.value === status);
        if (optionExists) {
            filterSelect.value = status;
        } else {
            filterSelect.value = 'all';
        }
    }
    document.querySelectorAll('.order-tab-btn').forEach(btn => {
        const active = btn.dataset.status === status;
        if (active) {
            btn.className = 'order-tab-btn px-4 py-1.5 rounded-full text-xs transition-all bg-[#3c4043] text-white font-semibold flex items-center gap-1.5';
        } else {
            btn.className = 'order-tab-btn px-4 py-1.5 rounded-full text-xs transition-all border border-[#DADCE0] text-[#5c5f60] hover:bg-[#f1f4f7] font-medium flex items-center gap-1.5';
        }
    });
    filterOrders();
}

function filterOrders() {
    const myId = currentAdminProfile?.id;
    const myName = (currentAdminProfile?.name || '').trim().toLowerCase();
    const isOwnerOrStoreMgr = currentAdminProfile?.is_owner || (currentAdminProfile?.roles || []).includes('owner') || (currentAdminProfile?.roles || []).includes('store_manager');

    // Update dispatch tab badges
    const unassignedCount = ordersCache.filter(o => {
        const isDone = ['Delivered', 'delivered', 'cancelled', 'Cancelled', 'canceled', 'Canceled'].includes(o.status);
        const da = o.delivery_assignment || {};
        const rawRider = typeof o.rider_name === 'string' && !o.rider_name.startsWith('{') ? o.rider_name.trim() : null;
        const hasExplicitRider = rawRider && !['Alex', 'Campus Express', 'Unassigned', 'unassigned'].includes(rawRider);
        const isClaimed = Boolean(
            (da.is_claimed && (da.assigned_to || da.assigned_to_name || da.name)) ||
            da.assigned_to ||
            hasExplicitRider
        );
        return !isDone && !isClaimed;
    }).length;

    const myDeliveriesCount = ordersCache.filter(o => {
        const isDone = ['Delivered', 'delivered', 'cancelled', 'Cancelled', 'canceled', 'Canceled'].includes(o.status);
        const da = o.delivery_assignment || {};
        const rawRider = typeof o.rider_name === 'string' && !o.rider_name.startsWith('{') ? o.rider_name.trim() : null;
        const assignedName = da.assigned_to_name || da.name || (rawRider && !['Alex', 'Campus Express', 'Unassigned', 'unassigned'].includes(rawRider) ? rawRider : null) || '';
        const isAssignedToMe = (da.assigned_to && myId && da.assigned_to === myId) ||
            (myName && assignedName && assignedName.toLowerCase() === myName);
        return !isDone && isAssignedToMe;
    }).length;

    const transfersCount = ordersCache.filter(o => {
        const da = o.delivery_assignment;
        return da && da.transfer && da.transfer.status === 'PENDING' && (da.transfer.to_id === myId || isOwnerOrStoreMgr || da.transfer.from_id === myId);
    }).length;

    const deliveredCount = ordersCache.filter(o =>
        ['Delivered', 'delivered', 'completed', 'Completed'].includes(o.status)
    ).length;

    const cancelledCount = ordersCache.filter(o =>
        ['Cancelled', 'cancelled', 'canceled', 'Canceled', 'rejected', 'Rejected'].includes(o.status)
    ).length;

    const notAcceptedCount = ordersCache.filter(o => {
        const s = (o.status || '').toLowerCase().trim();
        const isDone = ['delivered', 'completed', 'cancelled', 'canceled', 'rejected'].includes(s);
        const da = o.delivery_assignment || {};
        const rawRider = typeof o.rider_name === 'string' && !o.rider_name.startsWith('{') ? o.rider_name.trim() : null;
        const hasExplicitRider = rawRider && !['Alex', 'Campus Express', 'Unassigned', 'unassigned'].includes(rawRider);
        const isClaimed = Boolean(
            (da.is_claimed && (da.assigned_to || da.assigned_to_name || da.name)) ||
            da.assigned_to ||
            hasExplicitRider
        );
        const isUnassigned = !isClaimed;
        return !isDone && (isUnassigned || s === 'order placed' || s === 'pending');
    }).length;

    const todayIST = getISTDateStr(new Date());
    const todayCount = ordersCache.filter(o => {
        if (!o || !o.created_at) return false;
        const ordDate = getISTDateStr(o.created_at);
        return ordDate ? (ordDate === todayIST) : (new Date(o.created_at).toDateString() === new Date().toDateString());
    }).length;

    const upiCount = ordersCache.filter(o => {
        const pm = (o.payment_method || '').toLowerCase();
        return pm.includes('upi') && !pm.includes('both');
    }).length;

    const cashCount = ordersCache.filter(o => {
        const pm = (o.payment_method || '').toLowerCase();
        return (pm.includes('cash') || pm.includes('cod') || pm.includes('pay on delivery') || pm.includes('pod')) && !pm.includes('both');
    }).length;

    const bothCount = ordersCache.filter(o => {
        const pm = (o.payment_method || '').toLowerCase();
        return pm.includes('both');
    }).length;

    const badgeUnassigned = document.getElementById('badge-unassigned-count');
    if (badgeUnassigned) badgeUnassigned.textContent = unassignedCount;

    const badgeMyDeliveries = document.getElementById('badge-my-deliveries-count');
    if (badgeMyDeliveries) badgeMyDeliveries.textContent = myDeliveriesCount;

    const badgeTransfers = document.getElementById('badge-transfers-count');
    if (badgeTransfers) {
        badgeTransfers.textContent = transfersCount;
        badgeTransfers.classList.toggle('hidden', transfersCount === 0);
    }

    const badgeDelivered = document.getElementById('badge-delivered-count');
    if (badgeDelivered) badgeDelivered.textContent = deliveredCount;

    const badgeCancelled = document.getElementById('badge-cancelled-count');
    if (badgeCancelled) badgeCancelled.textContent = cancelledCount;

    const badgeNotAccepted = document.getElementById('badge-not-accepted-count');
    if (badgeNotAccepted) badgeNotAccepted.textContent = notAcceptedCount;

    const badgeToday = document.getElementById('badge-today-count');
    if (badgeToday) badgeToday.textContent = todayCount;

    const badgeUpi = document.getElementById('badge-upi-count');
    if (badgeUpi) badgeUpi.textContent = upiCount;

    const badgeCash = document.getElementById('badge-cash-count');
    if (badgeCash) badgeCash.textContent = cashCount;

    const badgeBoth = document.getElementById('badge-both-count');
    if (badgeBoth) badgeBoth.textContent = bothCount;

        const deliveryOrdersCount = ordersCache.filter(o => (o.order_mode || 'DELIVERY').toUpperCase() === 'DELIVERY').length;
    const takeawayOrdersCount = ordersCache.filter(o => (o.order_mode || '').toUpperCase() === 'TAKEAWAY').length;

    const badgeDelivery = document.getElementById('badge-delivery-orders-count');
    if (badgeDelivery) badgeDelivery.textContent = deliveryOrdersCount;

    const badgeTakeaway = document.getElementById('badge-takeaway-orders-count');
    if (badgeTakeaway) badgeTakeaway.textContent = takeawayOrdersCount;

    const foodOrdersCount = ordersCache.filter(o => isOrderFoodDept(o)).length;
    const badgeFood = document.getElementById('badge-food-orders-count');
    if (badgeFood) badgeFood.textContent = foodOrdersCount;

    const query = (document.getElementById('orders-search-input')?.value || '').toLowerCase();
    const ordHostel = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('orders') : null;
    let filtered = ordersCache.filter(o => {
        const matchId = (o.id || '').toLowerCase().includes(query);
        const matchCust = (o.customer_name || '').toLowerCase().includes(query);
        const matchAddr = (o.delivery_address || '').toLowerCase().includes(query);
        if (!matchId && !matchCust && !matchAddr) return false;
        if (ordHostel && ordHostel !== 'ALL') {
            return (o.hostel_id || 'BH-13').toLowerCase().replace('-', '') === ordHostel.toLowerCase().replace('-', '');
        }
        return true;
    });

    if (currentOrderFilter === 'unassigned') {
        filtered = filtered.filter(o => {
            const isDone = ['Delivered', 'delivered', 'cancelled', 'Cancelled', 'canceled', 'Canceled'].includes(o.status);
            const da = o.delivery_assignment || {};
            const rawRider = typeof o.rider_name === 'string' && !o.rider_name.startsWith('{') ? o.rider_name.trim() : null;
            const hasExplicitRider = rawRider && !['Alex', 'Campus Express', 'Unassigned', 'unassigned'].includes(rawRider);
            const isClaimed = Boolean(
                (da.is_claimed && (da.assigned_to || da.assigned_to_name || da.name)) ||
                da.assigned_to ||
                hasExplicitRider
            );
            return !isDone && !isClaimed;
        });
    } else if (currentOrderFilter === 'my_deliveries') {
        filtered = filtered.filter(o => {
            const isDone = ['Delivered', 'delivered', 'cancelled', 'Cancelled', 'canceled', 'Canceled'].includes(o.status);
            const da = o.delivery_assignment || {};
            const rawRider = typeof o.rider_name === 'string' && !o.rider_name.startsWith('{') ? o.rider_name.trim() : null;
            const assignedName = da.assigned_to_name || da.name || (rawRider && !['Alex', 'Campus Express', 'Unassigned', 'unassigned'].includes(rawRider) ? rawRider : null) || '';
            const isAssignedToMe = (da.assigned_to && myId && da.assigned_to === myId) ||
                (myName && assignedName && assignedName.toLowerCase() === myName);
            return !isDone && isAssignedToMe;
        });
    } else if (currentOrderFilter === 'transfers') {
        filtered = filtered.filter(o => {
            const da = o.delivery_assignment;
            return da && da.transfer && da.transfer.status === 'PENDING';
        });
    } else if (currentOrderFilter === 'delivery_orders') {
        filtered = filtered.filter(o => (o.order_mode || 'DELIVERY').toUpperCase() === 'DELIVERY');
    } else if (currentOrderFilter === 'takeaway_orders') {
        filtered = filtered.filter(o => (o.order_mode || '').toUpperCase() === 'TAKEAWAY');
    } else if (currentOrderFilter === 'food_orders') {
        filtered = filtered.filter(o => isOrderFoodDept(o));
    } else if (currentOrderFilter === 'active') {
        filtered = filtered.filter(o => !['Delivered', 'delivered', 'completed', 'Completed', 'cancelled', 'Cancelled', 'canceled', 'Canceled', 'rejected', 'Rejected'].includes(o.status));
    } else if (currentOrderFilter === 'delivered') {
        filtered = filtered.filter(o => ['Delivered', 'delivered', 'completed', 'Completed'].includes(o.status));
    } else if (currentOrderFilter === 'cancelled') {
        filtered = filtered.filter(o => ['Cancelled', 'cancelled', 'canceled', 'Canceled', 'rejected', 'Rejected'].includes(o.status));
    } else if (currentOrderFilter === 'not_accepted') {
        filtered = filtered.filter(o => {
            const s = (o.status || '').toLowerCase().trim();
            const isDone = ['delivered', 'completed', 'cancelled', 'canceled', 'rejected'].includes(s);
            const da = o.delivery_assignment || {};
            const rawRider = typeof o.rider_name === 'string' && !o.rider_name.startsWith('{') ? o.rider_name.trim() : null;
            const hasExplicitRider = rawRider && !['Alex', 'Campus Express', 'Unassigned', 'unassigned'].includes(rawRider);
            const isClaimed = Boolean(
                (da.is_claimed && (da.assigned_to || da.assigned_to_name || da.name)) ||
                da.assigned_to ||
                hasExplicitRider
            );
            const isUnassigned = !isClaimed;
            return !isDone && (isUnassigned || s === 'order placed' || s === 'pending');
        });
    } else if (currentOrderFilter === 'today') {
        const todayISTStr = getISTDateStr(new Date());
        filtered = filtered.filter(o => {
            if (!o || !o.created_at) return false;
            const ordDate = getISTDateStr(o.created_at);
            return ordDate ? (ordDate === todayISTStr) : (new Date(o.created_at).toDateString() === new Date().toDateString());
        });
    } else if (currentOrderFilter === 'upi') {
        filtered = filtered.filter(o => {
            const pm = (o.payment_method || '').toLowerCase();
            return pm.includes('upi') && !pm.includes('both');
        });
    } else if (currentOrderFilter === 'cash') {
        filtered = filtered.filter(o => {
            const pm = (o.payment_method || '').toLowerCase();
            return (pm.includes('cash') || pm.includes('cod') || pm.includes('pay on delivery') || pm.includes('pod')) && !pm.includes('both');
        });
    } else if (currentOrderFilter === 'both') {
        filtered = filtered.filter(o => {
            const pm = (o.payment_method || '').toLowerCase();
            return pm.includes('both');
        });
    } else if (currentOrderFilter === 'high_to_low') {
        filtered.sort((a, b) => (parseFloat(b.total) || 0) - (parseFloat(a.total) || 0));
    }

    const tbody = document.getElementById('orders-table-tbody');
    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-[#5c5f60]">No orders found matching filter.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(o => {
        const isTakeawayOrder = (o.order_mode || '').toUpperCase() === 'TAKEAWAY';
        const orderModeBadgeHtml = isTakeawayOrder
            ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase tracking-wider">🛍️ Takeaway</span>'
            : '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold uppercase tracking-wider">🛵 Delivery</span>';
        const contactHtml = o.customer_phone ? o.customer_phone : (o.customer_email || 'Not provided');
        const displayName = formatCustomerDisplayName(o);
        const da = o.delivery_assignment || {};
        const s = (o.status || '').toLowerCase();
        const isDelivered = s === 'delivered';
        const isCancelled = s === 'cancelled';
        const isDone = isDelivered || isCancelled;
        const rawRider = typeof o.rider_name === 'string' && !o.rider_name.startsWith('{') ? o.rider_name.trim() : null;
        const hasExplicitRider = rawRider && !['Alex', 'Campus Express', 'Unassigned', 'unassigned'].includes(rawRider);
        const assignedRiderName = da.assigned_to_name || da.name || (hasExplicitRider ? rawRider : null) || 'Rider';
        const isClaimed = Boolean(
            (da.is_claimed && (da.assigned_to || da.assigned_to_name || da.name)) ||
            da.assigned_to ||
            hasExplicitRider
        );
        const isUnassigned = !isClaimed;
        const isPendingTransfer = da.transfer && da.transfer.status === 'PENDING';
        const isOfferedToMe = isPendingTransfer && da.transfer.to_id === myId;
        const isAssignedToMe = (da.assigned_to && myId && da.assigned_to === myId) ||
            (myName && assignedRiderName && assignedRiderName.toLowerCase() === myName);

        // Delivery Dispatch badge column (strictly escaped against stored XSS)
        let dispatchBadgeHtml = '';
        const escRider = escapeHtml(assignedRiderName);
        if (isDelivered) {
            const label = (assignedRiderName && assignedRiderName !== 'Rider' && assignedRiderName !== 'Alex' && assignedRiderName !== 'Unassigned' && assignedRiderName !== 'Campus Express') ? `✓ ${escRider}` : '✓ Delivered';
            dispatchBadgeHtml = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300">${label}</span>`;
        } else if (isCancelled) {
            dispatchBadgeHtml = '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">✕ Closed</span>';
        } else if (isUnassigned) {
            dispatchBadgeHtml = '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">⚡ Unassigned</span>';
        } else if (isOfferedToMe) {
            dispatchBadgeHtml = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-900 border border-purple-300 animate-pulse" title="From ${escapeHtml(da.transfer.from_name || '')}">🔄 Offered to You</span>`;
        } else if (isPendingTransfer) {
            dispatchBadgeHtml = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">⏳ Transfer Pending (${escapeHtml(da.transfer.to_name || '')})</span>`;
        } else if (isAssignedToMe) {
            dispatchBadgeHtml = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-blue-100 text-[#1a73e8] border border-blue-300">🛵 You (${assignedRiderName !== 'Rider' ? escRider : 'Assigned'})</span>`;
        } else {
            dispatchBadgeHtml = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">👤 ${escRider}</span>`;
        }

        // Action / Dispatch buttons column
        const canAcceptDelivery = Boolean(currentAdminProfile && (
            currentAdminProfile.is_owner ||
            (Array.isArray(currentAdminProfile.roles) && (currentAdminProfile.roles.includes('delivery_person') || currentAdminProfile.roles.includes('owner')))
        ));
        const isOwner = isPlatformOwner();
        const ownerDeleteBtnHtml = isOwner ? `
            <button onclick="event.stopPropagation(); deleteOrderPermanently('${o.id}')" 
                class="text-rose-600 hover:text-rose-800 hover:bg-rose-50 p-1.5 rounded-lg transition-all ml-1 cursor-pointer shrink-0" 
                title="Delete Order Permanently (Owner Only)">
                <span class="material-symbols-outlined text-base">delete</span>
            </button>
        ` : '';
        let actionButtonsHtml = '';
        if (!isDone && isUnassigned) {
            actionButtonsHtml = `
                <div class="flex items-center gap-1.5 justify-end ml-auto">
                    ${canAcceptDelivery ? `
                    <button onclick="event.stopPropagation(); claimOrder('${o.id}')" 
                        class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs active:scale-95 transition-all flex items-center gap-1">
                        <span class="material-symbols-outlined text-sm">electric_bolt</span>
                        <span>Accept Delivery</span>
                    </button>
                    ` : `
                    <span class="inline-flex items-center px-2 py-1 rounded-md text-[11px] font-semibold text-slate-400 bg-slate-50 border border-slate-200">
                        Awaiting Courier
                    </span>
                    `}
                    ${ownerDeleteBtnHtml}
                </div>
            `;
        } else if (!isDone && isOfferedToMe) {
            actionButtonsHtml = `
                <div class="flex items-center gap-1.5 justify-end">
                    <button onclick="event.stopPropagation(); respondToTransfer('${o.id}', true)" 
                        class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg shadow-xs">
                        Accept
                    </button>
                    <button onclick="event.stopPropagation(); respondToTransfer('${o.id}', false)" 
                        class="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 font-semibold text-[11px] rounded-lg">
                        Decline
                    </button>
                    ${ownerDeleteBtnHtml}
                </div>
            `;
        } else if (!isDone && (isAssignedToMe || isOwnerOrStoreMgr)) {
            actionButtonsHtml = `
                <div class="flex items-center gap-1.5 justify-end">
                    <button onclick="event.stopPropagation(); openTransferModal('${o.id}')" 
                        class="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-[11px] flex items-center gap-1 shadow-xs transition-all"
                        title="Transfer this order to another delivery person">
                        <span>Transfer</span>
                        <span class="material-symbols-outlined text-sm">swap_horiz</span>
                    </button>
                    <button onclick="event.stopPropagation(); openOrderDrawer('${o.id}')" 
                        class="text-xs font-semibold text-[#3c4043] bg-[#ebeef2] hover:bg-[#e0e3e6] px-2.5 py-1 rounded-lg">
                        Manage
                    </button>
                    ${ownerDeleteBtnHtml}
                </div>
            `;
        } else {
            actionButtonsHtml = `
                <div class="flex items-center gap-1.5 justify-end">
                    <button onclick="event.stopPropagation(); openOrderDrawer('${o.id}')" 
                        class="text-xs font-semibold text-[#3c4043] bg-[#ebeef2] hover:bg-[#e0e3e6] px-3 py-1 rounded-full">
                        Manage
                    </button>
                    ${ownerDeleteBtnHtml}
                </div>
            `;
        }

        const isFoodOrder = isOrderFoodDept(o);
        const rowClass = isFoodOrder
            ? "bg-gradient-to-r from-amber-50/95 via-orange-50/60 to-amber-50/30 hover:from-amber-100 hover:to-orange-100/90 border-l-4 border-l-amber-500 border-b border-amber-200 transition-colors cursor-pointer shadow-xs"
            : "hover:bg-[#f7fafd] transition-colors cursor-pointer";

        return `
        <tr class="${rowClass}" onclick="openOrderDrawer('${o.id}')" id="order-row-${o.id}">
            <td class="p-4 font-bold font-mono text-[#181c1f]">
                <div class="flex items-center gap-1.5 flex-wrap">
                    <span>#${(o.id || '').replace('order_', '').toUpperCase()}</span>
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-[#0066cc] border border-blue-200">${escapeHtml(o.hostel_id || 'BH-13')}</span>
                    ${isFoodOrder ? `
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs">
                        <span class="material-symbols-outlined text-[10px]">restaurant</span>
                        <span>Quick's Instant Food (11m)</span>
                    </span>
                    ` : ''}
                </div>
                ${isFoodOrder ? `
                <div class="mt-1 space-y-1 text-[10px] font-sans font-normal">
                    <div class="text-amber-900 font-bold flex items-center gap-1 flex-wrap">
                        <span>👨‍🍳 ${escapeHtml(o.cook_name || 'Pending Assignment')}</span>
                        <span class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 border border-indigo-200 text-[9px] font-extrabold">${escapeHtml(o.cook_acceptance_status || o.food_status || 'Pending Cook Acceptance')}</span>
                    </div>
                    <p class="whitespace-normal break-words ${(o.special_instructions || o.instructions || '').trim() ? 'text-amber-900 font-semibold' : 'text-slate-400 italic'}">
                        📝 ${(o.special_instructions || o.instructions || '').trim() ? escapeHtml(o.special_instructions || o.instructions) : 'No special instructions'}
                    </p>
                    ${(o.recommendations || '').trim() ? `<p class="whitespace-normal break-words text-sky-900 font-semibold">💬 ${escapeHtml(o.recommendations)}</p>` : ''}
                    ${(!isDone && typeof getFoodValidActionsHtml === 'function') ? `<div class="pt-1 flex items-center gap-1.5 flex-wrap" onclick="event.stopPropagation()">${getFoodValidActionsHtml({ ...o, order_id: o.id }, true)}</div>` : ''}
                </div>
                ` : `${(o.special_instructions || o.instructions || '').trim() ? `<p class="mt-1 text-[10px] font-sans font-semibold text-amber-900 whitespace-normal break-words">📝 ${escapeHtml(o.special_instructions || o.instructions)}</p>` : ''}`}
            </td>
            <td class="p-4">
                <p class="font-semibold text-[#181c1f]">${escapeHtml(displayName)}</p>
                <p class="text-[11px] text-[#5c5f60]">${escapeHtml(contactHtml)}</p>
            </td>
            <td class="p-4 text-[#5c5f60]">${escapeHtml(o.delivery_address || 'Not provided')}</td>
            <td class="p-4 font-bold text-[#137333]">₹${o.total}</td>
            <td class="p-4 text-[#5c5f60]">${formatAdminPaymentDisplay(o.payment_method, o.status)}</td>
            <td class="p-4" id="order-status-pill-${o.id}">${getStatusPill(o.status, isFoodOrder)}</td>
            <td class="p-4">${dispatchBadgeHtml}</td>
            <td class="p-4 text-right">${actionButtonsHtml}</td>
        </tr>
    `}).join('');
}

function getStatusPill(status, isFood = false) {
    const s = (status || '').toLowerCase();
    if (s === 'delivered' || s === 'completed') return '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#e6f4ea] text-[#137333]">Delivered ✓</span>';
    if (s === 'cancelled' || s === 'rejected') return '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#fce8e6] text-[#c5221f] border border-[#f5c6cb]">Cancelled ✕</span>';
    if (s === 'ready' || s === 'ready in kitchen') return '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">🍲 Ready in Kitchen</span>';
    if (s === 'out for delivery') return '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">En Route 🚶‍♂️</span>';
    if (s === 'preparing' || s === 'cooking') return isFood ? '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">🍳 Cooking / Prep (11m)</span>' : '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">Preparing 📦</span>';
    if (s === 'order confirmed') return '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Confirmed 👍</span>';
    return isFood ? '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black bg-orange-100 text-orange-900 border border-orange-300 animate-pulse">⚡ Food Placed (11m)</span>' : '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#ffdad6] text-[#ba1a1a] animate-pulse">Order Placed ⚡</span>';
}

// ================= 5. ORDER DETAILS DRAWER =================
let currentDrawerOrderUserId = null;

function viewCurrentDrawerCustomerHistory() {
    if (currentDrawerOrderUserId) {
        viewCustomerDetails(currentDrawerOrderUserId);
    } else {
        const cached = ordersCache.find(o => o.id === currentDrawerOrderId);
        const fallbackTarget = cached?.customer_email || cached?.customer_phone || cached?.user_id || null;
        if (fallbackTarget) {
            viewCustomerDetails(fallbackTarget);
        } else {
            showToast('No customer profile identifier found for this order', 'info');
        }
    }
}

function populateDrawerFoodDetails(o) {
    const fdBox = document.getElementById('drawer-food-details-box');
    const genBox = document.getElementById('drawer-general-instructions-box');
    const genText = document.getElementById('drawer-general-instructions-text');
    const rawInstr = o ? (o.special_instructions || o.instructions || '') : '';
    const rawRec = o ? (o.recommendations || o.customer_recommendations || '') : '';

    if (!o || !isOrderFoodDept(o)) {
        if (fdBox) fdBox.classList.add('hidden');
        if (genBox && genText) {
            if (String(rawInstr).trim()) {
                genText.textContent = rawInstr;
                genBox.classList.remove('hidden');
            } else {
                genBox.classList.add('hidden');
            }
        }
        return;
    }

    if (genBox) genBox.classList.add('hidden');
    if (!fdBox) return;
    fdBox.classList.remove('hidden');
    const setFd = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setFd('drawer-food-cook', o.cook_name || 'Pending Assignment');
    setFd('drawer-food-acceptance', o.cook_acceptance_status || o.food_status || 'Pending Cook Acceptance');
    setFd('drawer-food-status', o.food_status || o.status || 'Pending Cook Acceptance');
    setFd('drawer-food-instructions', String(rawInstr).trim() ? rawInstr : 'No special instructions');
    setFd('drawer-food-recommendations', String(rawRec).trim() ? rawRec : 'None');
    const rejEl = document.getElementById('drawer-food-rejection');
    if (rejEl) {
        if (o.last_rejection_reason) {
            rejEl.classList.remove('hidden');
            rejEl.textContent = `Cook Rejected (${o.last_rejected_by_cook_name || 'Chef'}): ${o.last_rejection_reason}`;
        } else {
            rejEl.classList.add('hidden');
        }
    }
    const actionsEl = document.getElementById('drawer-food-actions');
    if (actionsEl && typeof getFoodValidActionsHtml === 'function') {
        const html = getFoodValidActionsHtml({ ...o, order_id: o.order_id || o.id }, false);
        actionsEl.innerHTML = html || '';
        actionsEl.classList.toggle('hidden', !html);
    }
}

async function openOrderDrawer(orderId) {
    currentDrawerOrderId = orderId;
    currentDrawerOrderUserId = null;
    document.getElementById('order-drawer').classList.remove('hidden');

    // Owner-only delete button in drawer
    const drawerDeleteBtn = document.getElementById('btn-drawer-delete-order');
    if (drawerDeleteBtn) {
        drawerDeleteBtn.classList.toggle('hidden', !isPlatformOwner());
    }

    // Make customer name clickable
    const custNameEl = document.getElementById('drawer-cust-name');
    if (custNameEl) {
        custNameEl.onclick = viewCurrentDrawerCustomerHistory;
        custNameEl.classList.add('cursor-pointer', 'hover:underline');
        custNameEl.title = 'Click to view complete order history & profile';
    }

    // 1. Instant 0ms memory render from local cache if present
    const cachedOrder = ordersCache.find(o => o.id === orderId);
    if (cachedOrder) {
        currentDrawerOrderUserId = cachedOrder.user_id || null;
        document.getElementById('drawer-order-id').textContent = `Order #${(cachedOrder.id || '').replace('order_', '').toUpperCase()}`;
        document.getElementById('drawer-order-time').textContent = `Placed: ${new Date(cachedOrder.created_at || Date.now()).toLocaleString()}`;
        document.getElementById('drawer-cust-name').textContent = formatCustomerDisplayName(cachedOrder);
        document.getElementById('drawer-cust-phone').textContent = cachedOrder.customer_phone && cachedOrder.customer_phone.trim() ? cachedOrder.customer_phone : 'Not provided';
        if (document.getElementById('drawer-cust-email')) {
            document.getElementById('drawer-cust-email').textContent = cachedOrder.customer_email && cachedOrder.customer_email.trim() ? cachedOrder.customer_email : 'Not provided';
        }
        document.getElementById('drawer-cust-address').textContent = cachedOrder.delivery_address && cachedOrder.delivery_address.trim() ? cachedOrder.delivery_address : 'Not provided';
        document.getElementById('drawer-payment-method').textContent = formatAdminPaymentDisplay(cachedOrder.payment_method, cachedOrder.status);
        document.getElementById('drawer-order-total').textContent = `₹${cachedOrder.total || 0}`;
        document.getElementById('drawer-status-select').value = cachedOrder.status;

        updateDrawerDispatchCard(cachedOrder);
        initDrawerPaymentMode(cachedOrder);
        populateDrawerFoodDetails(cachedOrder);

        const itemsList = document.getElementById('drawer-items-list');
        if (cachedOrder.items && cachedOrder.items.length > 0) {
            itemsList.innerHTML = cachedOrder.items.map(item => `
                <div class="flex justify-between items-center p-2 rounded-lg border border-[#DADCE0] bg-[#f7fafd]">
                    <div class="flex items-center gap-2">
                        <img src="${sanitizeSafeMediaUrl(item.image_url || item.products?.image_url)}" class="w-8 h-8 rounded object-cover bg-white shrink-0" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'">
                        <div>
                            <p class="font-semibold text-xs text-[#181c1f]">${escapeHtml(item.name || item.products?.name || 'Item')}</p>
                            <p class="text-[10px] text-[#5c5f60]">Qty: ${Number(item.quantity || 0)} × ₹${Number(item.unit_price || item.price || 0)}</p>
                        </div>
                    </div>
                    <span class="font-bold text-xs text-[#137333]">₹${Number(item.quantity || 1) * Number(item.unit_price || item.price || 0)}</span>
                </div>
            `).join('');
        } else {
            itemsList.innerHTML = '<p class="text-xs text-[#5c5f60] p-3 text-center">Loading items breakdown...</p>';
        }
    } else {
        document.getElementById('drawer-order-id').textContent = `Order #${(orderId || '').replace('order_', '').toUpperCase()}`;
        document.getElementById('drawer-order-time').textContent = 'Fetching order details...';
        document.getElementById('drawer-cust-name').textContent = 'Loading...';
        document.getElementById('drawer-cust-phone').textContent = '--';
        if (document.getElementById('drawer-cust-email')) {
            document.getElementById('drawer-cust-email').textContent = '--';
        }
        document.getElementById('drawer-cust-address').textContent = '--';
        document.getElementById('drawer-payment-method').textContent = '--';
        document.getElementById('drawer-order-total').textContent = '--';
        document.getElementById('drawer-items-list').innerHTML = '<p class="text-xs text-[#5c5f60] p-3 text-center">Loading items breakdown...</p>';
        updateDrawerDispatchCard({ id: orderId, status: 'Loading...', delivery_assignment: null });
        initDrawerPaymentMode(null);
    }

    try {
        const res = await fetchWithTimeout(`/api/orders/admin/detail/${orderId}`, { headers: getAuthHeaders() }, 6000);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const o = data.order;
        if (!o || currentDrawerOrderId !== orderId) return;

        const idx = ordersCache.findIndex(x => x.id === orderId);
        if (idx >= 0) {
            ordersCache[idx] = { ...ordersCache[idx], ...o };
        }

        currentDrawerOrderUserId = o.user_id || cachedOrder?.user_id || null;
        document.getElementById('drawer-order-id').textContent = `Order #${(o.id || '').replace('order_', '').toUpperCase()}`;
        document.getElementById('drawer-order-time').textContent = `Placed: ${new Date(o.created_at || Date.now()).toLocaleString()}`;
        document.getElementById('drawer-cust-name').textContent = formatCustomerDisplayName(o);
        document.getElementById('drawer-cust-phone').textContent = o.customer_phone && o.customer_phone.trim() ? o.customer_phone : 'Not provided';
        if (document.getElementById('drawer-cust-email')) {
            document.getElementById('drawer-cust-email').textContent = o.customer_email && o.customer_email.trim() ? o.customer_email : 'Not provided';
        }
        document.getElementById('drawer-cust-address').textContent = o.delivery_address && o.delivery_address.trim() ? o.delivery_address : 'Not provided';
        document.getElementById('drawer-payment-method').textContent = formatAdminPaymentDisplay(o.payment_method, o.status);
        document.getElementById('drawer-order-total').textContent = `₹${o.total}`;
        document.getElementById('drawer-status-select').value = o.status;

        updateDrawerDispatchCard(o);
        initDrawerPaymentMode(o);

        // Update Order Modified Banner if modified by store
        const modBanner = document.getElementById('drawer-order-modified-banner');
        const modReason = document.getElementById('drawer-order-modified-reason');
        const modTime = document.getElementById('drawer-order-modified-time');
        const edit = o.delivery_assignment?.latest_edit;
        if (modBanner && edit) {
            modBanner.classList.remove('hidden');
            if (modReason) {
                modReason.innerHTML = `<strong>${escapeHtml(edit.reason)}:</strong> ${escapeHtml(edit.notes || 'Items adjusted')} (Prev: ₹${edit.old_total} → Now: ₹${edit.new_total})`;
            }
            if (modTime) {
                modTime.textContent = new Date(edit.edited_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }
        } else if (modBanner) {
            modBanner.classList.add('hidden');
        }

        // Toggle Edit Order button visibility (hide if Delivered or Cancelled)
        const btnEditOrder = document.getElementById('btn-drawer-edit-order');
        if (btnEditOrder) {
            if (['Delivered', 'Cancelled'].includes(o.status)) {
                btnEditOrder.classList.add('hidden');
            } else {
                btnEditOrder.classList.remove('hidden');
            }
        }
        populateDrawerFoodDetails(o);

        const itemsList = document.getElementById('drawer-items-list');
        const items = o.items || [];
        if (items.length === 0) {
            itemsList.innerHTML = '<p class="text-xs text-[#5c5f60] p-3 text-center">Campus order items recorded</p>';
        } else {
            const safeItemImg = (u) => {
                const s = String(u || '').trim();
                return /^(https?:\/\/|\/[^/]|data:image\/(?:png|jpeg|jpg|webp);base64,)/i.test(s)
                    ? escapeHtml(s)
                    : 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60';
            };
            itemsList.innerHTML = items.map(item => `
                <div class="flex justify-between items-center p-2 rounded-lg border border-[#DADCE0] bg-[#f7fafd]">
                    <div class="flex items-center gap-2">
                        <img src="${safeItemImg(item.image_url || item.products?.image_url)}" class="w-8 h-8 rounded object-cover bg-white shrink-0" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'">
                        <div>
                            <p class="font-semibold text-xs text-[#181c1f]">${escapeHtml(item.name || item.products?.name || 'Item')}</p>
                            <p class="text-[10px] text-[#5c5f60]">Qty: ${Number(item.quantity) || 1} × ₹${Number(item.unit_price || item.price) || 0}</p>
                        </div>
                    </div>
                    <span class="font-bold text-xs text-[#137333]">₹${(Number(item.quantity) || 1) * (Number(item.unit_price || item.price) || 0)}</span>
                </div>
            `).join('');
        }

    } catch (err) {
        console.warn('Order detail fetch deferred:', err.message);
        const itemsList = document.getElementById('drawer-items-list');
        if (itemsList && itemsList.innerHTML.includes('Loading items')) {
            itemsList.innerHTML = '<p class="text-xs text-[#5c5f60] p-3 text-center">Order items saved in record.</p>';
        }
    }
}

function closeOrderDrawer() {
    currentDrawerOrderId = null;
    const drawer = document.getElementById('order-drawer');
    if (drawer) drawer.classList.add('hidden');
}

// ==========================================
// OWNER-ONLY ORDER PERMANENT DELETION
// ==========================================
async function deleteOrderPermanently(orderId) {
    if (!orderId) {
        orderId = currentDrawerOrderId;
    }
    if (!orderId) return;

    if (!isPlatformOwner()) {
        showToast('Access Denied: Only the platform owner can delete orders.', 'error');
        return;
    }

    const shortId = String(orderId).replace('order_', '').slice(0, 8).toUpperCase();
    const confirmed = window.confirm(`⚠️ PERMANENT DELETE ORDER #${shortId}?\n\nAre you sure you want to permanently delete this order and all its items from the database?\nThis action CANNOT be undone.`);
    if (!confirmed) return;

    const deleteBtn = document.getElementById('btn-drawer-delete-order');
    const origBtnHtml = deleteBtn ? deleteBtn.innerHTML : null;
    if (deleteBtn) {
        deleteBtn.disabled = true;
        deleteBtn.innerHTML = '<span>Deleting from database...</span>';
    }

    activeOrderMutationsCount++;
    try {
        showToast(`Deleting order #${shortId}...`, 'info');
        const res = await fetchWithTimeout(`/api/orders/${encodeURIComponent(orderId)}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        }, 15000);

        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.success !== true) {
            throw new Error(data.error || `HTTP ${res.status}`);
        }

        // Only mark deleted and update cache/UI after confirmed Supabase delete
        markOrderDeletedLocally(orderId);
        showToast(`Order #${shortId} was permanently deleted.`, 'success');

        if (typeof updateDailyRevenue === 'function') updateDailyRevenue();
        if (typeof filterOrders === 'function') filterOrders();
        if (typeof updateKpiCountersFromCache === 'function') updateKpiCountersFromCache();
        if (typeof renderRecentOrdersTable === 'function' && activeView === 'dashboard') {
            renderRecentOrdersTable(ordersCache);
        }
        if (typeof renderFoodOrdersAdmin === 'function' && typeof foodOrdersCache !== 'undefined') {
            renderFoodOrdersAdmin(foodOrdersCache);
        }
        if (typeof loadDashboard === 'function') loadDashboard();
    } catch (err) {
        console.error('[Delete Order Error]:', err);
        showToast(err.message || 'Failed to delete order', 'error');
    } finally {
        activeOrderMutationsCount = Math.max(0, activeOrderMutationsCount - 1);
        if (deleteBtn && origBtnHtml !== null) {
            deleteBtn.disabled = false;
            deleteBtn.innerHTML = origBtnHtml;
        }
    }
}
window.deleteOrderPermanently = deleteOrderPermanently;

// ==========================================
// PAYMENT COLLECTION MODE HANDLERS (Cash, UPI, Both)
// ==========================================
let currentDrawerPaymentMode = null;

function selectDrawerPaymentMode(mode, isInit = false) {
    currentDrawerPaymentMode = mode;
    const btnCash = document.getElementById('drawer-pay-btn-cash');
    const btnUpi = document.getElementById('drawer-pay-btn-upi');
    const btnBoth = document.getElementById('drawer-pay-btn-both');
    const badge = document.getElementById('drawer-payment-badge');
    const splitWrap = document.getElementById('drawer-split-container');
    const alertBox = document.getElementById('drawer-payment-validation-alert');
    const statusBox = document.getElementById('drawer-status-action-box');

    if (alertBox) alertBox.classList.add('hidden');
    if (statusBox) statusBox.classList.remove('ring-2', 'ring-rose-500');

    // Default base classes
    const defaultBtnClass = 'drawer-pay-btn flex flex-col items-center justify-center p-2 rounded-xl border-2 border-slate-300 bg-white hover:border-slate-400 text-slate-700 transition-all active:scale-95 shadow-2xs cursor-pointer';

    if (btnCash) btnCash.className = defaultBtnClass;
    if (btnUpi) btnUpi.className = defaultBtnClass;
    if (btnBoth) btnBoth.className = defaultBtnClass;

    const targetOrder = ordersCache.find(x => x.id === currentDrawerOrderId);
    const orderTotal = targetOrder ? Number(targetOrder.total || 0) : 0;
    const drawerPayEl = document.getElementById('drawer-payment-method');

    if (mode === 'Cash') {
        if (btnCash) {
            btnCash.className = 'drawer-pay-btn flex flex-col items-center justify-center p-2 rounded-xl border-2 border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/40 font-extrabold shadow-sm active:scale-95 cursor-pointer';
        }
        if (badge) {
            badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800';
            badge.textContent = `💵 Cash (₹${orderTotal})`;
        }
        if (splitWrap) splitWrap.classList.add('hidden');
        if (drawerPayEl) drawerPayEl.textContent = 'Cash';

        if (targetOrder) {
            targetOrder.payment_method = 'Cash';
            const rowPayCell = document.querySelector(`#order-row-${currentDrawerOrderId} td:nth-child(5)`);
            if (rowPayCell) rowPayCell.textContent = 'Cash';

            if (!isInit) {
                const s = (targetOrder.status || '').toLowerCase();
                if (s === 'delivered' || s === 'completed') {
                    targetOrder.payment_status = 'PAID';
                    fetchWithTimeout('/api/orders/admin/status', {
                        method: 'POST',
                        headers: getAuthHeaders(),
                        body: JSON.stringify({
                            orderId: currentDrawerOrderId,
                            status: targetOrder.status,
                            paymentMethod: 'Cash',
                            paymentStatus: 'PAID'
                        })
                    }, 10000).catch(err => console.warn('[Auto-save cash mode error]:', err.message));
                }
                updateDailyRevenue();
                filterOrders();
            }
        }
    } else if (mode === 'UPI') {
        if (btnUpi) {
            btnUpi.className = 'drawer-pay-btn flex flex-col items-center justify-center p-2 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-500/40 font-extrabold shadow-sm active:scale-95 cursor-pointer';
        }
        if (badge) {
            badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800';
            badge.textContent = `📱 UPI (₹${orderTotal})`;
        }
        if (splitWrap) splitWrap.classList.add('hidden');
        if (drawerPayEl) drawerPayEl.textContent = 'UPI';

        if (targetOrder) {
            targetOrder.payment_method = 'UPI';
            const rowPayCell = document.querySelector(`#order-row-${currentDrawerOrderId} td:nth-child(5)`);
            if (rowPayCell) rowPayCell.textContent = 'UPI';

            if (!isInit) {
                const s = (targetOrder.status || '').toLowerCase();
                if (s === 'delivered' || s === 'completed') {
                    targetOrder.payment_status = 'PAID';
                    fetchWithTimeout('/api/orders/admin/status', {
                        method: 'POST',
                        headers: getAuthHeaders(),
                        body: JSON.stringify({
                            orderId: currentDrawerOrderId,
                            status: targetOrder.status,
                            paymentMethod: 'UPI',
                            paymentStatus: 'PAID'
                        })
                    }, 10000).catch(err => console.warn('[Auto-save upi mode error]:', err.message));
                }
                updateDailyRevenue();
                filterOrders();
            }
        }
    } else if (mode === 'Both') {
        if (btnBoth) {
            btnBoth.className = 'drawer-pay-btn flex flex-col items-center justify-center p-2 rounded-xl border-2 border-amber-600 bg-amber-50 text-amber-900 ring-2 ring-amber-500/40 font-extrabold shadow-sm active:scale-95 cursor-pointer';
        }
        if (badge) {
            badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800';
            badge.textContent = `🔄 Both (Split)`;
        }
        if (splitWrap) {
            splitWrap.classList.remove('hidden');
            const totalInfo = document.getElementById('drawer-split-total-info');
            if (totalInfo) totalInfo.textContent = `Total: ₹${orderTotal}`;

            const cashInput = document.getElementById('drawer-split-cash-input');
            const upiInput = document.getElementById('drawer-split-upi-input');

            let initialCash = Math.floor(orderTotal / 2);
            let initialUpi = orderTotal - initialCash;

            if (targetOrder?.payment_method && targetOrder.payment_method.includes('Cash:') && targetOrder.payment_method.includes('UPI:')) {
                const matchCash = targetOrder.payment_method.match(/Cash:\s*₹?(\d+(?:\.\d+)?)/i);
                const matchUpi = targetOrder.payment_method.match(/UPI:\s*₹?(\d+(?:\.\d+)?)/i);
                if (matchCash) initialCash = Number(matchCash[1]);
                if (matchUpi) initialUpi = Number(matchUpi[1]);
            }

            if (cashInput) cashInput.value = initialCash;
            if (upiInput) upiInput.value = initialUpi;
            updateDrawerSplitHint(initialCash, initialUpi, orderTotal);
        }
    } else {
        if (badge) {
            badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700';
            badge.textContent = 'Select Option';
        }
        if (splitWrap) splitWrap.classList.add('hidden');
    }
}

function handleDrawerSplitChange(changedSource) {
    const targetOrder = ordersCache.find(x => x.id === currentDrawerOrderId);
    const orderTotal = targetOrder ? Number(targetOrder.total || 0) : 0;
    const cashInput = document.getElementById('drawer-split-cash-input');
    const upiInput = document.getElementById('drawer-split-upi-input');

    let cash = parseFloat(cashInput?.value) || 0;
    let upi = parseFloat(upiInput?.value) || 0;

    if (changedSource === 'cash') {
        if (cash > orderTotal) cash = orderTotal;
        if (cash < 0) cash = 0;
        if (cashInput) cashInput.value = cash;
        upi = Math.max(0, orderTotal - cash);
        if (upiInput) upiInput.value = upi;
    } else if (changedSource === 'upi') {
        if (upi > orderTotal) upi = orderTotal;
        if (upi < 0) upi = 0;
        if (upiInput) upiInput.value = upi;
        cash = Math.max(0, orderTotal - upi);
        if (cashInput) cashInput.value = cash;
    }

    updateDrawerSplitHint(cash, upi, orderTotal);
}

function updateDrawerSplitHint(cash, upi, total) {
    const hint = document.getElementById('drawer-split-calc-hint');
    const badge = document.getElementById('drawer-payment-badge');
    const errorMsg = document.getElementById('drawer-split-error-msg');

    if (Math.abs((cash + upi) - total) > 0.01) {
        if (errorMsg) {
            errorMsg.textContent = `⚠️ Cash (₹${cash}) + UPI (₹${upi}) = ₹${cash + upi}, must equal Total ₹${total}`;
            errorMsg.classList.remove('hidden');
        }
    } else {
        if (errorMsg) errorMsg.classList.add('hidden');
        if (hint) hint.textContent = `✓ ₹${cash} Cash + ₹${upi} UPI = ₹${total} Total`;
        if (badge) badge.textContent = `🔄 ₹${cash} Cash + ₹${upi} UPI`;
    }
}

function handleDrawerStatusChange(val) {
    const alertBox = document.getElementById('drawer-payment-validation-alert');
    const statusBox = document.getElementById('drawer-status-action-box');
    if (alertBox) alertBox.classList.add('hidden');
    if (statusBox) statusBox.classList.remove('ring-2', 'ring-rose-500');

    if (val === 'Delivered') {
        if (!currentDrawerPaymentMode) {
            const badge = document.getElementById('drawer-payment-badge');
            if (badge) {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 animate-pulse';
                badge.textContent = '* Please Select';
            }
        }
    }
}

function initDrawerPaymentMode(order) {
    currentDrawerPaymentMode = null;
    const alertBox = document.getElementById('drawer-payment-validation-alert');
    if (alertBox) alertBox.classList.add('hidden');
    const statusBox = document.getElementById('drawer-status-action-box');
    if (statusBox) statusBox.classList.remove('ring-2', 'ring-rose-500');

    const method = (order?.payment_method || '').toLowerCase();
    const isDelivered = ['delivered', 'completed'].includes((order?.status || '').toLowerCase());

    if (method.includes('both')) {
        selectDrawerPaymentMode('Both', true);
    } else if (method.includes('upi')) {
        selectDrawerPaymentMode('UPI', true);
    } else if (method.includes('cash') || method.includes('cod') || method.includes('pay on delivery') || method.includes('pod') || isDelivered) {
        selectDrawerPaymentMode('Cash', true);
        if (isDelivered) {
            const drawerPayEl = document.getElementById('drawer-payment-method');
            if (drawerPayEl) drawerPayEl.textContent = 'Cash';
        }
    } else {
        selectDrawerPaymentMode('Cash', true);
    }
}

async function applyDrawerStatusUpdate() {
    if (!currentDrawerOrderId || isDrawerStatusUpdateInFlight) return;
    const newStatus = document.getElementById('drawer-status-select').value;
    const targetOrderId = currentDrawerOrderId;
    const o = ordersCache.find(x => x.id === targetOrderId);
    const orderTotal = o ? Number(o.total || 0) : 0;
    const previousStatus = o ? o.status : null;
    const previousPaymentMethod = o ? o.payment_method : null;
    const previousPaymentStatus = o ? o.payment_status : null;

    let finalPaymentMethod = formatAdminPaymentDisplay(o?.payment_method);
    let splitMeta = null;

    // Auto-resolve payment mode if marking as Delivered
    if (newStatus === 'Delivered') {
        if (!currentDrawerPaymentMode) {
            selectDrawerPaymentMode('Cash');
        }

        if (currentDrawerPaymentMode === 'Both') {
            let cashVal = parseFloat(document.getElementById('drawer-split-cash-input')?.value) || 0;
            let upiVal = parseFloat(document.getElementById('drawer-split-upi-input')?.value) || 0;
            if (Math.abs((cashVal + upiVal) - orderTotal) > 0.01) {
                if (cashVal === 0 && upiVal === 0 && orderTotal > 0) {
                    cashVal = Math.floor(orderTotal / 2);
                    upiVal = orderTotal - cashVal;
                } else {
                    const errorMsg = document.getElementById('drawer-split-error-msg');
                    if (errorMsg) {
                        errorMsg.textContent = `⚠️ Cash (₹${cashVal}) + UPI (₹${upiVal}) must equal total ₹${orderTotal}`;
                        errorMsg.classList.remove('hidden');
                    }
                    showToast(`⚠️ Cash (₹${cashVal}) + UPI (₹${upiVal}) must equal total ₹${orderTotal}`, 'error');
                    return;
                }
            }
            finalPaymentMethod = `Both (Cash: ₹${cashVal}, UPI: ₹${upiVal})`;
            splitMeta = { mode: 'Both', cash_amount: cashVal, upi_amount: upiVal, total: orderTotal };
        } else if (currentDrawerPaymentMode === 'UPI') {
            finalPaymentMethod = 'UPI';
            splitMeta = { mode: 'UPI', cash_amount: 0, upi_amount: orderTotal, total: orderTotal };
        } else {
            finalPaymentMethod = 'Cash';
            splitMeta = { mode: 'Cash', cash_amount: orderTotal, upi_amount: 0, total: orderTotal };
        }
    }

    const applyBtn = document.getElementById('btn-drawer-apply-status');
    const origApplyBtnText = applyBtn ? applyBtn.textContent : null;
    if (applyBtn) {
        applyBtn.disabled = true;
        applyBtn.textContent = 'Saving to database...';
    }

    isDrawerStatusUpdateInFlight = true;
    activeOrderMutationsCount++;
    try {
        const res = await fetchWithTimeout('/api/orders/admin/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({
                orderId: targetOrderId,
                status: newStatus,
                paymentMethod: newStatus === 'Delivered' ? finalPaymentMethod : undefined,
                paymentStatus: newStatus === 'Delivered' ? 'PAID' : undefined,
                paymentCollection: splitMeta
            })
        }, 15000);

        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.success !== true) {
            throw new Error(data.error || res.statusText || `HTTP ${res.status}`);
        }

        // Persist confirmed DB update locally only after backend acknowledges success
        latestOrdersMutationAt = Date.now();
        registerRecentOrderStatusUpdate(
            targetOrderId,
            newStatus,
            newStatus === 'Delivered' ? finalPaymentMethod : undefined,
            newStatus === 'Delivered' ? 'PAID' : undefined
        );

        if (o) {
            if (data.order && typeof data.order === 'object') {
                Object.assign(o, data.order);
            } else {
                o.status = newStatus;
                if (newStatus === 'Delivered') {
                    o.payment_method = finalPaymentMethod;
                    o.payment_status = 'PAID';
                }
            }
            updateDrawerDispatchCard(o);
            if (typeof getOrderSignature === 'function') {
                knownOrderMap.set(targetOrderId, getOrderSignature(o));
            }
        }

        persistOrdersCacheToStorage();

        const pill1 = document.getElementById(`order-status-pill-${targetOrderId}`);
        if (pill1) pill1.innerHTML = getStatusPill(o?.status || newStatus);
        const pill2 = document.getElementById(`dash-status-pill-${targetOrderId}`);
        if (pill2) pill2.innerHTML = getStatusPill(o?.status || newStatus);
        const drawerPayEl = document.getElementById('drawer-payment-method');
        if (drawerPayEl && newStatus === 'Delivered') {
            drawerPayEl.textContent = `${finalPaymentMethod} (Collected)`;
        }
        const rowPayCell = document.querySelector(`#order-row-${targetOrderId} td:nth-child(5)`);
        if (rowPayCell && newStatus === 'Delivered') {
            rowPayCell.textContent = finalPaymentMethod;
        }

        const shortId = targetOrderId.replace('order_', '').toUpperCase();
        const toastMsg = newStatus === 'Delivered'
            ? `✓ Order #${shortId} Delivered & Payment recorded via ${finalPaymentMethod}!`
            : `✓ Order #${shortId} status updated to: ${o?.status || newStatus}`;
        showToast(toastMsg, 'success');

        updateDailyRevenue();
        updateKpiCountersFromCache();
        closeOrderDrawer();

        if (activeView === 'orders') filterOrders();
        else if (activeView === 'dashboard') loadDashboard();
    } catch (err) {
        recentOrderStatusUpdates.delete(targetOrderId);
        recentOrderStatusUpdates.delete(normalizeSyncOrderId(targetOrderId));
        console.error('[Admin Status Update Error]:', err);
        if (o && previousStatus) {
            o.status = previousStatus;
            o.payment_method = previousPaymentMethod;
            o.payment_status = previousPaymentStatus;
            updateDrawerDispatchCard(o);
        }
        const statusSelect = document.getElementById('drawer-status-select');
        if (statusSelect && previousStatus && currentDrawerOrderId === targetOrderId) {
            statusSelect.value = previousStatus;
        }
        showToast(`⚠️ Could not save status: ${err.message || 'Server error'}`, 'error');
    } finally {
        isDrawerStatusUpdateInFlight = false;
        activeOrderMutationsCount = Math.max(0, activeOrderMutationsCount - 1);
        if (applyBtn && origApplyBtnText !== null) {
            applyBtn.disabled = false;
            applyBtn.textContent = origApplyBtnText;
        }
    }
}

async function quickSetOrderStatus(orderId, newStatus, e) {
    if (e) e.stopPropagation();
    if (!orderId || !newStatus || quickStatusInFlightOrderIds.has(orderId)) return;

    const o = ordersCache.find(x => x.id === orderId);
    const prevStatus = o ? o.status : null;
    const prevPaymentMethod = o ? o.payment_method : null;
    const prevPaymentStatus = o ? o.payment_status : null;

    let paymentMethod = o?.payment_method || 'Cash';
    if (newStatus === 'Delivered') {
        const pm = String(o?.payment_method || '').toLowerCase();
        if (!o?.payment_method || pm.includes('cod') || pm.includes('pay on delivery') || pm.includes('pod') || pm.includes('cash on delivery')) {
            paymentMethod = 'Cash';
        }
    }

    const triggerBtn = (e && e.target && typeof e.target.closest === 'function') ? e.target.closest('button') : null;
    const origBtnHtml = triggerBtn ? triggerBtn.innerHTML : null;
    if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.innerHTML = 'Saving...';
    }

    quickStatusInFlightOrderIds.add(orderId);
    activeOrderMutationsCount++;
    try {
        const payload = { orderId, status: newStatus };
        if (newStatus === 'Delivered') {
            payload.paymentMethod = paymentMethod;
            payload.paymentStatus = 'PAID';
        }
        const res = await fetchWithTimeout('/api/orders/admin/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify(payload)
        }, 15000);

        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.success !== true) {
            throw new Error(data.error || res.statusText || `HTTP ${res.status}`);
        }

        // Only update local state, storage, UI, and success toast after confirmed persistence
        latestOrdersMutationAt = Date.now();
        registerRecentOrderStatusUpdate(orderId, newStatus, newStatus === 'Delivered' ? paymentMethod : undefined, newStatus === 'Delivered' ? 'PAID' : undefined);

        if (o) {
            if (data.order && typeof data.order === 'object') {
                Object.assign(o, data.order);
            } else {
                o.status = newStatus;
                if (newStatus === 'Delivered') {
                    o.payment_status = 'PAID';
                    o.payment_method = paymentMethod;
                }
            }
            if (typeof getOrderSignature === 'function') {
                knownOrderMap.set(orderId, getOrderSignature(o));
            }
        }
        persistOrdersCacheToStorage();

        const resolvedStatus = o?.status || newStatus;
        const pill1 = document.getElementById(`order-status-pill-${orderId}`);
        if (pill1) pill1.innerHTML = getStatusPill(resolvedStatus);
        const pill2 = document.getElementById(`dash-status-pill-${orderId}`);
        if (pill2) pill2.innerHTML = getStatusPill(resolvedStatus);

        const shortId = orderId.replace('order_', '').toUpperCase();
        showToast(`✓ Order #${shortId} set to "${resolvedStatus}"`, 'success');

        updateDailyRevenue();
        updateKpiCountersFromCache();
        if (activeView === 'orders') filterOrders();
        else if (activeView === 'dashboard') loadDashboard();
    } catch (err) {
        recentOrderStatusUpdates.delete(orderId);
        recentOrderStatusUpdates.delete(normalizeSyncOrderId(orderId));
        console.error('[Quick Status Error]:', err);
        if (o && prevStatus) {
            o.status = prevStatus;
            o.payment_method = prevPaymentMethod;
            o.payment_status = prevPaymentStatus;
        }
        showToast(`⚠️ Status update failed: ${err.message || 'Network error'}`, 'error');
    } finally {
        quickStatusInFlightOrderIds.delete(orderId);
        activeOrderMutationsCount = Math.max(0, activeOrderMutationsCount - 1);
        if (triggerBtn && origBtnHtml !== null) {
            triggerBtn.disabled = false;
            triggerBtn.innerHTML = origBtnHtml;
        }
    }
}

// ================= 6. PRODUCT MODAL (ADD / EDIT & PHOTO UPLOAD) =================
function handleProductDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    const zone = document.getElementById('product-dropzone');
    if (zone) zone.classList.add('border-[#10B981]', 'bg-[#10B981]/10');
}

function handleProductDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    const zone = document.getElementById('product-dropzone');
    if (zone) zone.classList.remove('border-[#10B981]', 'bg-[#10B981]/10');
}

function handleProductDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    const zone = document.getElementById('product-dropzone');
    if (zone) zone.classList.remove('border-[#10B981]', 'bg-[#10B981]/10');
    const file = e.dataTransfer?.files?.[0];
    if (file) processProductImageFile(file);
}

function setProductImageUploadState(status) {
    let badge = document.getElementById('product-img-upload-badge');
    const previewBox = document.getElementById('product-img-preview-box');
    if (!badge && previewBox) {
        badge = document.createElement('div');
        badge.id = 'product-img-upload-badge';
        previewBox.appendChild(badge);
    }
    if (!badge) return;

    if (status === 'uploading') {
        badge.className = 'absolute bottom-1 left-1 right-1 text-[10px] font-bold text-center py-0.5 px-1 rounded bg-amber-500/90 text-white shadow-sm flex items-center justify-center gap-1 z-10';
        badge.innerHTML = '<span class="material-symbols-outlined text-[12px] animate-spin">sync</span> Uploading...';
    } else if (status === 'success') {
        badge.className = 'absolute bottom-1 left-1 right-1 text-[10px] font-bold text-center py-0.5 px-1 rounded bg-emerald-600/90 text-white shadow-sm flex items-center justify-center gap-1 z-10';
        badge.innerHTML = '<span class="material-symbols-outlined text-[12px]">cloud_done</span> Ready';
        setTimeout(() => { if (badge && badge.parentElement) badge.remove(); }, 3500);
    } else if (status === 'error') {
        badge.className = 'absolute bottom-1 left-1 right-1 text-[10px] font-bold text-center py-0.5 px-1 rounded bg-rose-600/90 text-white shadow-sm flex items-center justify-center gap-1 z-10';
        badge.innerHTML = '<span class="material-symbols-outlined text-[12px]">error</span> Failed';
    } else {
        badge.remove();
    }
}

function processProductImageFile(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
        alert('Please select a valid image file (PNG, JPG, WEBP).');
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = async () => {
            const maxDim = 800;
            let width = img.width;
            let height = img.height;
            if (width > maxDim || height > maxDim) {
                if (width > height) {
                    height = Math.round((height * maxDim) / width);
                    width = maxDim;
                } else {
                    width = Math.round((width * maxDim) / height);
                    height = maxDim;
                }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.85);

            const preview = document.getElementById('product-img-preview');
            const urlInput = document.getElementById('form-product-image');
            if (preview) preview.src = compressed;
            if (urlInput) urlInput.value = compressed;

            // Direct upload with instant visual indicator
            setProductImageUploadState('uploading');
            try {
                const prodName = document.getElementById('form-product-name')?.value?.trim() || file.name.replace(/\.[^/.]+$/, '');
                const uploadRes = await fetch('/api/products/admin/upload-image', {
                    method: 'POST',
                    headers: getAuthHeaders(),
                    body: JSON.stringify({
                        image_data: compressed,
                        filename: prodName
                    })
                });
                const uploadData = await uploadRes.json();
                if (uploadData.success && uploadData.image_url) {
                    if (urlInput) urlInput.value = uploadData.image_url;
                    setProductImageUploadState('success');
                } else {
                    setProductImageUploadState('error');
                    console.warn('[Image Upload Notice]:', uploadData.error);
                }
            } catch (upErr) {
                console.warn('[Image Upload Error]:', upErr);
                setProductImageUploadState('error');
            }
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function handleProductFileSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    processProductImageFile(file);
}

function handleImageUrlInput(url) {
    const preview = document.getElementById('product-img-preview');
    if (preview) {
        preview.src = url.trim() || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200';
    }
}

function clearProductImage() {
    const preview = document.getElementById('product-img-preview');
    const urlInput = document.getElementById('form-product-image');
    const fileInput = document.getElementById('form-product-file');
    const badge = document.getElementById('product-img-upload-badge');
    if (preview) preview.src = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200';
    if (urlInput) urlInput.value = '';
    if (fileInput) fileInput.value = '';
    if (badge) badge.remove();
}

function updateModalProfitPreview() {
    const cost = Number(document.getElementById('form-product-cost')?.value) || 0;
    const price = Number(document.getElementById('form-product-price')?.value) || 0;
    const profit = Math.max(0, price - cost);
    const margin = price > 0 ? ((profit / price) * 100).toFixed(1) : '0.0';
    const profitUnitEl = document.getElementById('modal-profit-unit');
    const profitMarginEl = document.getElementById('modal-profit-margin');
    if (profitUnitEl) profitUnitEl.textContent = `₹${profit.toFixed(2)}`;
    if (profitMarginEl) profitMarginEl.textContent = `${margin}% margin`;
}
window.updateModalProfitPreview = updateModalProfitPreview;

const DEFAULT_CATEGORY_SUBCATEGORIES = {
    "Quick's Instant Food": [
        'Maggi & Noodles',
        'magiee & Noodles',
        'Cooked Meals & Platters',
        'Sandwiches & Burgers',
        'Pasta & Macaroni',
        'Hot Snacks & Fries',
        'Soups & Bowls',
        'Chai, Coffee & Beverages'
    ],
    'Instant Food': [
        'Maggi & Noodles',
        'magiee & Noodles',
        'Cooked Meals & Platters',
        'Sandwiches & Burgers',
        'Pasta & Macaroni',
        'Hot Snacks & Fries',
        'Soups & Bowls',
        'Chai, Coffee & Beverages'
    ],
    'Snacks & Beverages': [
        'Biscuits',
        'Chips',
        'Chocolates',
        'Instant Food',
        'Namkeen',
        'Popcorn',
        'Snacks',
        'Sweets',
        'Bakery',
        'Drinks',
        'Juices',
        'Candies'
    ],
    'Grocery': [
        'Atta, Rice & Dal',
        'Cooking Oil & Ghee',
        'Dairy, Bread & Eggs',
        'Spices & Masalas',
        'Tea, Coffee & Beverages',
        'Sauces & Spreads'
    ],
    'Pharmacy': [
        'First Aid & Bandages',
        'Pain Relief & Balms',
        'Cold, Cough & Fever',
        'Digestive Care & Antacids',
        'Healthcare Essentials'
    ],
    'Personal Care': [
        'Soaps & Body Wash',
        'Hair Care & Shampoo',
        'Oral Care & Toothpaste',
        'Skin Care & Face Wash',
        'Hostel Grooming Essentials'
    ],
    'Stationery': [
        'Notebooks & Registers',
        'Pens, Pencils & Markers',
        'Files & Folders',
        'Adhesives, Scissors & Tape',
        'Exam & Study Supplies'
    ]
};

function getAvailableSubcategoriesForCategory(categoryName) {
    const list = [];
    const seen = new Set();
    const defaults = DEFAULT_CATEGORY_SUBCATEGORIES[categoryName] || [];
    defaults.forEach(s => {
        const trimmed = (s || '').trim();
        if (trimmed && !seen.has(trimmed.toLowerCase())) {
            seen.add(trimmed.toLowerCase());
            list.push(trimmed);
        }
    });

    if (Array.isArray(window.productsCache)) {
        window.productsCache.forEach(p => {
            if (p && p.category && (p.category.toLowerCase() === (categoryName || '').toLowerCase()) && p.subcategory) {
                const trimmed = p.subcategory.trim();
                if (trimmed && !seen.has(trimmed.toLowerCase())) {
                    seen.add(trimmed.toLowerCase());
                    list.push(trimmed);
                }
            }
        });
    }
    return list;
}

function populateSubcategoriesForCategory(categoryName, selectedSubcategory = '') {
    const subSelect = document.getElementById('form-product-subcategory');
    const customInput = document.getElementById('form-product-subcategory-custom');
    if (!subSelect) return;

    const available = getAvailableSubcategoriesForCategory(categoryName);
    let html = '<option value="">Select Subcategory</option>';
    let matched = false;

    available.forEach(s => {
        const isSel = selectedSubcategory && s.toLowerCase() === selectedSubcategory.toLowerCase();
        if (isSel) matched = true;
        html += `<option value="${s.replace(/"/g, '&quot;')}"${isSel ? ' selected' : ''}>${s}</option>`;
    });

    if (selectedSubcategory && !matched) {
        html += `<option value="${selectedSubcategory.replace(/"/g, '&quot;')}" selected>${selectedSubcategory}</option>`;
    }

    html += '<option value="__custom__">+ Add Custom Subcategory...</option>';
    subSelect.innerHTML = html;

    if (customInput) {
        customInput.classList.add('hidden');
        customInput.value = '';
    }
}

function toggleFoodHostelsVisibility(categoryName, assignedHostels = null) {
    const section = document.getElementById('modal-food-hostels-section');
    if (!section) return;
    const cat = String(categoryName || '').toLowerCase();
    const isFoodCat = cat === "quick's instant food" || cat === "quicks instant food" || cat.includes('instant food') || cat.includes('kitchen');
    const hasExplicitHostels = Array.isArray(assignedHostels) && assignedHostels.length > 0;
    if (isFoodCat || hasExplicitHostels) {
        section.classList.remove('hidden');
    } else {
        section.classList.add('hidden');
    }
}

function toggleFoodProductHostelGroup(mode) {
    const cbs = document.querySelectorAll('.food-product-hostel-cb');
    const ghSet = new Set(['GH-1', 'GH-2', 'GH-3', 'GH-4', 'GH-5', 'GH-6', 'GH-11', 'GH-12']);
    cbs.forEach(cb => {
        if (cb.disabled) return;
        if (mode === 'all') cb.checked = true;
        else if (mode === 'clear') cb.checked = false;
        else if (mode === 'gh') cb.checked = ghSet.has(cb.value);
    });
}
window.toggleFoodProductHostelGroup = toggleFoodProductHostelGroup;

function populateFoodHostelsCheckboxes(selectedHostels = [], allowedHostels = null, isOwner = true) {
    const cleanSelected = new Set((selectedHostels || []).map(h => normHostelToken(h)).filter(Boolean));
    const cleanAllowed = Array.isArray(allowedHostels) && allowedHostels.length > 0
        ? new Set(allowedHostels.map(h => normHostelToken(h)).filter(Boolean))
        : null;
    document.querySelectorAll('.food-product-hostel-cb').forEach(cb => {
        const valNorm = normHostelToken(cb.value);
        const permitted = isOwner || !cleanAllowed || cleanAllowed.has(valNorm);
        cb.disabled = !permitted;
        cb.parentElement?.classList.toggle('opacity-50', !permitted);
        cb.checked = permitted && cleanSelected.has(valNorm);
    });
}

function onModalCategoryChange() {
    const cat = document.getElementById('form-product-category')?.value;
    populateSubcategoriesForCategory(cat, '');
    toggleFoodHostelsVisibility(cat);
}
window.onModalCategoryChange = onModalCategoryChange;

function onModalSubcategoryChange() {
    const subSelect = document.getElementById('form-product-subcategory');
    const customInput = document.getElementById('form-product-subcategory-custom');
    if (!subSelect || !customInput) return;

    if (subSelect.value === '__custom__') {
        customInput.classList.remove('hidden');
        customInput.focus();
    } else {
        customInput.classList.add('hidden');
    }
}
window.onModalSubcategoryChange = onModalSubcategoryChange;

function openProductModal(product = null) {
    document.getElementById('product-modal').classList.remove('hidden');
    const deleteBtn = document.getElementById('btn-modal-delete-product');
    const preview = document.getElementById('product-img-preview');
    const fileInput = document.getElementById('form-product-file');
    const badge = document.getElementById('product-img-upload-badge');
    if (fileInput) fileInput.value = '';
    if (badge) badge.remove();

    const isOwner = isPlatformOwner();
    const myHostels = (currentAdminProfile?.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
        ? currentAdminProfile.assigned_hostels
        : (currentAdminProfile?.assigned_hostel_id ? [currentAdminProfile.assigned_hostel_id] : []);
    const costContainer = document.getElementById('modal-cost-container');
    const profitPreview = document.getElementById('modal-profit-preview');
    const pricingGrid = document.getElementById('modal-pricing-grid');
    const prepInput = document.getElementById('form-product-prep-time');
    const availSelect = document.getElementById('form-product-availability');

    if (costContainer) costContainer.classList.remove('hidden');
    if (profitPreview) profitPreview.classList.remove('hidden');
    if (pricingGrid) {
        pricingGrid.className = 'grid grid-cols-2 sm:grid-cols-4 gap-3';
    }

    if (product) {
        const initAssignedHostels = Array.isArray(product.assigned_hostels) ? product.assigned_hostels : [];
        const initPrepTime = Number(product.prep_time_minutes) || 10;
        const isGlobalItem = isGlobalCampusCatalogItem(product);
        const isGlobalLocked = Boolean(!isOwner && isGlobalItem);
        window.modalInitialProductValues = {
            id: product.id,
            name: String(product.name || '').trim(),
            category: product.category || '',
            subcategory: String(product.subcategory || '').trim(),
            cost_price: product.cost_price !== undefined ? Number(product.cost_price) || 0 : (Number(product.cost) || 0),
            price: Number(product.price) || 0,
            mrp: Number(product.mrp) || Number(product.price) || 0,
            stock_left: product.stock_left !== undefined ? Number(product.stock_left) : 0,
            in_stock: Boolean(product.in_stock && Number(product.stock_left || 0) > 0),
            prep_time_minutes: initPrepTime,
            assigned_hostels: initAssignedHostels,
            image_url: product.image_url || '',
            description: String(product.description || '').trim(),
            hostel_id: product.hostel_id || 'BH-13',
            origin_hostel: product.origin_hostel || product.hostel_id || 'BH-13',
            is_campus_baseline: isGlobalItem,
            is_global_locked: isGlobalLocked,
            version: Number(product.version) || 1,
            stock_updated_at: product.stock_updated_at || null
        };

        document.getElementById('modal-product-title').textContent = isGlobalLocked ? 'Update Stock & Availability' : 'Edit Product';
        document.getElementById('form-product-id').value = product.id;
        document.getElementById('form-product-name').value = product.name || '';
        const catSelect = document.getElementById('form-product-category');
        if (catSelect && product.category) {
            if (!Array.from(catSelect.options).some(o => o.value === product.category)) {
                const extraOpt = document.createElement('option');
                extraOpt.value = product.category;
                extraOpt.textContent = product.category;
                catSelect.appendChild(extraOpt);
            }
            catSelect.value = product.category;
        }
        populateSubcategoriesForCategory(product.category || 'Snacks & Beverages', product.subcategory || '');
        const resolvedSubVal = (document.getElementById('form-product-subcategory')?.value || String(product.subcategory || '')).trim();
        window.modalInitialProductValues.subcategory = resolvedSubVal;
        const costInput = document.getElementById('form-product-cost');
        if (costInput) {
            costInput.value = product.cost_price !== undefined ? product.cost_price : (product.cost || 0);
        }
        document.getElementById('form-product-price').value = product.price;
        document.getElementById('form-product-mrp').value = product.mrp || product.price;
        document.getElementById('form-product-stock').value = product.stock_left !== undefined ? product.stock_left : 0;
        if (prepInput) prepInput.value = initPrepTime;
        if (availSelect) {
            availSelect.value = (product.in_stock && Number(product.stock_left || 0) > 0) ? 'in_stock' : 'out_of_stock';
        }
        toggleFoodHostelsVisibility(isGlobalLocked ? '' : product.category, isGlobalLocked ? null : initAssignedHostels);
        populateFoodHostelsCheckboxes(
            initAssignedHostels,
            myHostels,
            isOwner
        );
        document.getElementById('form-product-image').value = product.image_url || '';
        if (preview) preview.src = product.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200';
        document.getElementById('form-product-desc').value = product.description || '';
        setProductCatalogInputsLocked(isGlobalLocked);
        if (deleteBtn) {
            if (isOwner) {
                deleteBtn.classList.remove('hidden');
                deleteBtn.dataset.productId = product.id;
                deleteBtn.dataset.productName = product.name;
                const delLabel = deleteBtn.querySelector('span:last-child');
                if (delLabel) {
                    delLabel.textContent = 'Delete Product';
                }
            } else {
                deleteBtn.classList.add('hidden');
                deleteBtn.dataset.productId = '';
                deleteBtn.dataset.productName = '';
            }
        }
        updateModalProfitPreview();
    } else {
        window.modalInitialProductValues = null;
        document.getElementById('modal-product-title').textContent = 'Add New Product';
        document.getElementById('product-form').reset();
        setProductCatalogInputsLocked(false);
        document.getElementById('form-product-id').value = '';
        const defaultCat = document.getElementById('form-product-category')?.value || 'Snacks & Beverages';
        populateSubcategoriesForCategory(defaultCat, '');
        const costInput = document.getElementById('form-product-cost');
        if (costInput) costInput.value = '';
        document.getElementById('form-product-stock').value = '0';
        if (prepInput) prepInput.value = '10';
        if (availSelect) availSelect.value = 'auto';
        const defaultHostelCheck = (currentAdminProfile && currentAdminProfile.assigned_hostel_id) ||
            ((typeof getActiveAdminHostelFilter === 'function' ? getActiveAdminHostelFilter('products') : null) || 'BH-13');
        toggleFoodHostelsVisibility(defaultCat);
        populateFoodHostelsCheckboxes(
            defaultHostelCheck && defaultHostelCheck !== 'ALL' ? [defaultHostelCheck] : ['BH-13'],
            myHostels,
            isOwner
        );
        clearProductImage();
        if (deleteBtn) {
            deleteBtn.classList.add('hidden');
            deleteBtn.dataset.productId = '';
            deleteBtn.dataset.productName = '';
        }
        updateModalProfitPreview();
    }

    // Set and lock hostel selector based on product/role
    const hostelSelect = document.getElementById('form-product-hostel');
    if (hostelSelect) {
        const myHostels = (currentAdminProfile?.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
            ? currentAdminProfile.assigned_hostels.map(canonicalAdminHostel)
            : (currentAdminProfile?.assigned_hostel_id ? [canonicalAdminHostel(currentAdminProfile.assigned_hostel_id)] : []);
        const myHostelsNorm = new Set(myHostels.map(normHostelToken).filter(Boolean));

        if (product) {
            hostelSelect.value = canonicalAdminHostel(product.hostel_id || 'BH-13');
        } else {
            const activeFilter = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('products') : null;
            const preferred = (activeFilter && activeFilter !== 'ALL')
                ? activeFilter
                : (myHostels[0] || 'BH-13');
            hostelSelect.value = canonicalAdminHostel(preferred);
        }

        if (!isOwner && myHostels.length === 1) {
            hostelSelect.value = myHostels[0];
            hostelSelect.disabled = true;
        } else if (!isOwner && myHostels.length > 1) {
            Array.from(hostelSelect.options).forEach(opt => {
                if (opt.value && !myHostelsNorm.has(normHostelToken(opt.value))) {
                    opt.disabled = true;
                    opt.style.display = 'none';
                } else {
                    opt.disabled = false;
                    opt.style.display = '';
                }
            });
            if (!myHostelsNorm.has(normHostelToken(hostelSelect.value))) {
                hostelSelect.value = myHostels[0];
            }
            hostelSelect.disabled = false;
        } else {
            Array.from(hostelSelect.options).forEach(opt => {
                opt.disabled = false;
                opt.style.display = '';
            });
            hostelSelect.disabled = false;
        }
    }
}

async function onModalHostelChange() {
    const productId = document.getElementById('form-product-id')?.value;
    const hostelSelect = document.getElementById('form-product-hostel');
    const hostelVal = hostelSelect?.value;
    if (!productId || !hostelVal) return;

    try {
        const res = await fetchWithTimeout(`/api/products/${productId}?hostel_id=${encodeURIComponent(hostelVal)}&force=true&_t=${Date.now()}`, {
            headers: getAuthHeaders()
        }, 8000);
        if (res.ok) {
            const data = await res.json();
            const stockInput = document.getElementById('form-product-stock');
            if (stockInput && data && data.stock_left !== undefined) {
                stockInput.value = data.stock_left;
                if (window.modalInitialProductValues && window.modalInitialProductValues.id === productId) {
                    window.modalInitialProductValues.stock_left = Number(data.stock_left);
                    window.modalInitialProductValues.hostel_id = hostelVal;
                    window.modalInitialProductValues.stock_updated_at = data.stock_updated_at || null;
                    if (data.version !== undefined) {
                        window.modalInitialProductValues.version = Number(data.version) || 1;
                    }
                }
            }
        }
    } catch (e) {
        console.warn('Failed to load hostel product stock preview:', e);
    }
}
window.onModalHostelChange = onModalHostelChange;

function closeProductModal() {
    window.modalInitialProductValues = null;
    document.getElementById('product-modal').classList.add('hidden');
}

async function handleModalDeleteProduct() {
    const deleteBtn = document.getElementById('btn-modal-delete-product');
    const id = deleteBtn?.dataset.productId || document.getElementById('form-product-id').value;
    const name = deleteBtn?.dataset.productName || document.getElementById('form-product-name').value || 'this product';
    if (!id) return;
    closeProductModal();
    await deleteProductPermanently(id, name);
}

async function editProduct(id) {
    const isOwner = isPlatformOwner();
    const myHostels = (currentAdminProfile?.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
        ? currentAdminProfile.assigned_hostels.map(canonicalAdminHostel)
        : (currentAdminProfile?.assigned_hostel_id ? [canonicalAdminHostel(currentAdminProfile.assigned_hostel_id)] : []);
    const myHostelsNorm = new Set(myHostels.map(normHostelToken).filter(Boolean));
    const activeFilter = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('products') : null;
    const cachedProd = productsCache.find(x => x.id === id);
    const cachedHostel = cachedProd ? canonicalAdminHostel(cachedProd.hostel_id || cachedProd.origin_hostel || '') : '';
    const fallbackHostel = myHostels[0] || (currentAdminProfile?.assigned_hostel_id ? canonicalAdminHostel(currentAdminProfile.assigned_hostel_id) : null);
    const hostelId = (!isOwner && myHostels.length === 1)
        ? myHostels[0]
        : (activeFilter && activeFilter !== 'ALL'
            ? canonicalAdminHostel(activeFilter)
            : (cachedHostel && (isOwner || myHostelsNorm.has(normHostelToken(cachedHostel)))
                ? cachedHostel
                : fallbackHostel));
    const hostelParam = hostelId ? `?hostel_id=${encodeURIComponent(hostelId)}&force=true` : '?force=true';
    try {
        const res = await fetchWithTimeout(`/api/products/${id}${hostelParam}&_t=${Date.now()}`, {
            headers: getAuthHeaders()
        }, 10000);
        if (res.status === 401) {
            handleAdminAuthError(res);
            return;
        }
        const data = await res.json().catch(() => ({}));
        if (res.ok && data && data.id) {
            const idx = productsCache.findIndex(x => x.id === data.id);
            if (idx >= 0) {
                productsCache[idx] = { ...productsCache[idx], ...data };
            } else {
                productsCache.unshift(data);
            }
            openProductModal(data);
            return;
        }
        throw new Error(data.error || `Failed to load latest product details (HTTP ${res.status})`);
    } catch (e) {
        console.error('Could not fetch fresh product details for edit:', e);
        const msg = 'Unable to load latest product data from database: ' + e.message;
        if (typeof showToast === 'function') showToast(msg, 'error');
        alert(msg);
    }
}

async function handleProductSubmit(e) {
    e.preventDefault();
    if (window.__isSavingProduct) return;
    window.__isSavingProduct = true;

    const saveBtn = document.getElementById('btn-save-product');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin">sync</span> Saving...';
    }

    try {
        const id = document.getElementById('form-product-id').value;
        const stockVal = Number(document.getElementById('form-product-stock').value) || 0;
        let imageUrl = document.getElementById('form-product-image').value.trim();

        // If a photo was selected as a local file (base64 Data URL), upload it to Supabase Storage first
        if (imageUrl.startsWith('data:image/')) {
            setProductImageUploadState('uploading');
            try {
                const uploadRes = await fetchWithTimeout('/api/products/admin/upload-image', {
                    method: 'POST',
                    headers: getAuthHeaders(),
                    body: JSON.stringify({
                        image_data: imageUrl,
                        filename: document.getElementById('form-product-name').value.trim()
                    })
                }, 20000);
                const uploadData = await uploadRes.json().catch(() => ({}));
                if (uploadRes.ok && uploadData.success && uploadData.image_url) {
                    imageUrl = uploadData.image_url;
                    document.getElementById('form-product-image').value = imageUrl;
                    setProductImageUploadState('success');
                } else {
                    setProductImageUploadState('error');
                    throw new Error(uploadData.error || `Image upload failed (${uploadRes.status})`);
                }
            } catch (upErr) {
                setProductImageUploadState('error');
                throw new Error('Image upload failed: ' + upErr.message);
            }
        }

        const isOwner = isPlatformOwner();
        const myHostels = (currentAdminProfile?.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
            ? currentAdminProfile.assigned_hostels.map(canonicalAdminHostel)
            : (currentAdminProfile?.assigned_hostel_id ? [canonicalAdminHostel(currentAdminProfile.assigned_hostel_id)] : []);
        const myHostelsNorm = new Set(myHostels.map(normHostelToken).filter(Boolean));
        const hostelSelect = document.getElementById('form-product-hostel');
        const hostelVal = (hostelSelect?.value && (!currentAdminProfile || isOwner || myHostelsNorm.has(normHostelToken(hostelSelect.value))))
            ? canonicalAdminHostel(hostelSelect.value)
            : (myHostels[0] || 'BH-13');

        const currentName = document.getElementById('form-product-name').value.trim();
        const currentCategory = document.getElementById('form-product-category').value;
        const subSelect = document.getElementById('form-product-subcategory');
        const customInput = document.getElementById('form-product-subcategory-custom');
        let currentSubcategory = subSelect ? subSelect.value.trim() : '';
        if (currentSubcategory === '__custom__' && customInput) {
            currentSubcategory = customInput.value.trim();
        }
        const currentPrice = Number(document.getElementById('form-product-price').value);
        const currentMrp = Number(document.getElementById('form-product-mrp').value) || currentPrice;
        const currentDesc = document.getElementById('form-product-desc').value.trim();
        const costVal = Number(document.getElementById('form-product-cost')?.value);
        const currentCost = !isNaN(costVal) ? costVal : 0;
        const prepVal = parseInt(document.getElementById('form-product-prep-time')?.value || '10', 10) || 10;
        const availMode = document.getElementById('form-product-availability')?.value || 'auto';
        const foodHostelsSection = document.getElementById('modal-food-hostels-section');
        const isFoodHostelsActive = foodHostelsSection && !foodHostelsSection.classList.contains('hidden');
        const checkedFoodHostels = isFoodHostelsActive
            ? Array.from(document.querySelectorAll('.food-product-hostel-cb:checked')).map(cb => cb.value)
            : [];

        const isGlobalLocked = Boolean(id && window.modalInitialProductValues && !isOwner && (window.modalInitialProductValues.is_global_locked || window.modalInitialProductValues.is_campus_baseline));
        const initAssignedLen = Array.isArray(window.modalInitialProductValues?.assigned_hostels)
            ? window.modalInitialProductValues.assigned_hostels.length
            : 0;

        if (!isGlobalLocked && isFoodHostelsActive && (!id || initAssignedLen > 0) && checkedFoodHostels.length === 0) {
            throw new Error('Please select at least one hostel for this food item.');
        }

        const effectiveStock = availMode === 'out_of_stock' ? 0 : stockVal;
        const effectiveInStock = availMode === 'out_of_stock' ? false : (effectiveStock > 0);
        const primaryHostelVal = (!isGlobalLocked && checkedFoodHostels.length > 0 && (isOwner || myHostelsNorm.has(normHostelToken(checkedFoodHostels[0]))))
            ? canonicalAdminHostel(checkedFoodHostels[0])
            : hostelVal;

        let payload;
        if (id && window.modalInitialProductValues && window.modalInitialProductValues.id === id) {
            const init = window.modalInitialProductValues;
            const initCost = Number(init.cost_price) || 0;
            const initPrep = Number(init.prep_time_minutes) || 10;
            const initAssignedStr = JSON.stringify((init.assigned_hostels || []).map(canonicalAdminHostel).sort());
            const nextAssignedStr = JSON.stringify(checkedFoodHostels.map(canonicalAdminHostel).sort());
            payload = {
                id,
                hostel_id: primaryHostelVal,
                expected_version: init.version || 1,
                expected_stock_updated_at: init.stock_updated_at || null
            };

            let hasFieldChanges = false;
            if (!isGlobalLocked) {
                if (currentName !== String(init.name || '').trim()) { payload.name = currentName; hasFieldChanges = true; }
                if (currentCategory !== init.category) { payload.category = currentCategory; hasFieldChanges = true; }
                if (currentSubcategory !== String(init.subcategory || '').trim()) { payload.subcategory = currentSubcategory; hasFieldChanges = true; }
                if (currentPrice !== init.price) { payload.price = currentPrice; hasFieldChanges = true; }
                if (currentMrp !== init.mrp) { payload.mrp = currentMrp; hasFieldChanges = true; }
                if (currentDesc !== String(init.description || '').trim()) { payload.description = currentDesc; hasFieldChanges = true; }
                if (imageUrl && imageUrl !== (init.image_url || '')) { payload.image_url = imageUrl; hasFieldChanges = true; }
                if (currentCost !== initCost) { payload.cost_price = currentCost; hasFieldChanges = true; }
                if (prepVal !== initPrep) { payload.prep_time_minutes = prepVal; hasFieldChanges = true; }
                if (isFoodHostelsActive && nextAssignedStr !== initAssignedStr) {
                    payload.assigned_hostels = checkedFoodHostels;
                    hasFieldChanges = true;
                }
            }

            // Only send stock/availability if changed from what was loaded into modal
            if (effectiveStock !== init.stock_left || effectiveInStock !== Boolean(init.in_stock)) {
                payload.stock_left = effectiveStock;
                payload.in_stock = effectiveInStock;
                if (!isGlobalLocked && isFoodHostelsActive && checkedFoodHostels.length > 0) {
                    payload.assigned_hostels = checkedFoodHostels;
                    payload.sync_assigned_hostels = true;
                }
                hasFieldChanges = true;
            }

            if (!hasFieldChanges) {
                closeProductModal();
                if (typeof showToast === 'function') showToast('No product changes to save.', 'info');
                return;
            }
        } else {
            payload = {
                name: currentName,
                category: currentCategory,
                subcategory: currentSubcategory,
                price: currentPrice,
                mrp: currentMrp,
                stock_left: effectiveStock,
                in_stock: effectiveInStock,
                prep_time_minutes: prepVal,
                image_url: imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400',
                description: currentDesc,
                cost_price: currentCost,
                hostel_id: primaryHostelVal,
                ...(isFoodHostelsActive && checkedFoodHostels.length > 0 ? { assigned_hostels: checkedFoodHostels } : {})
            };
        }

        const url = id ? `/api/products/admin/update/${id}` : '/api/products/admin/create';
        const method = id ? 'PUT' : 'POST';

        const res = await fetchWithTimeout(url, {
            method,
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
        }, 15000);

        if (res.status === 401) {
            handleAdminAuthError(res);
            return;
        }

        const data = await res.json().catch(() => ({}));

        if (res.status === 409 || data.code === 'CONFLICT') {
            const conflictMsg = data.error || 'Conflict: This product was updated by another admin while you were editing. Latest values loaded.';
            if (typeof showToast === 'function') showToast(conflictMsg, 'warning');
            alert(conflictMsg);
            if (data.latestProduct && data.latestProduct.id) {
                const idx = productsCache.findIndex(x => x.id === data.latestProduct.id);
                if (idx >= 0) productsCache[idx] = { ...productsCache[idx], ...data.latestProduct };
                try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (errCache) { }
                openProductModal(data.latestProduct);
            }
            if (typeof loadProducts === 'function') loadProducts(true);
            return;
        }

        if (res.ok && data.success) {
            if (data.product && data.product.id) {
                const idx = productsCache.findIndex(x => x.id === data.product.id);
                if (idx >= 0) {
                    productsCache[idx] = { ...productsCache[idx], ...data.product };
                } else {
                    productsCache.unshift(data.product);
                }
                clearRecentStockUpdate(data.product.id, hostelVal);
                try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (errCache) { }
            }
            closeProductModal();
            await loadProducts(true);
            if (typeof fetchFoodDeptProducts === 'function') await fetchFoodDeptProducts();
            if (typeof loadInventory === 'function') await loadInventory(true);
            if (typeof loadDashboard === 'function') await loadDashboard();
            if (typeof showToast === 'function') {
                showToast(`Product "${data.product?.name || payload.name || currentName}" saved successfully!`, 'success');
            }
        } else {
            const errMsg = data.error || `Server returned error (${res.status})`;
            if (typeof showToast === 'function') showToast(errMsg, 'error');
            alert('Error saving product: ' + errMsg);
        }
    } catch (err) {
        const errMsg = err.message || 'Network error while saving product.';
        if (typeof showToast === 'function') showToast(errMsg, 'error');
        alert('Save failed: ' + errMsg);
    } finally {
        window.__isSavingProduct = false;
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<span>Save Product</span>';
        }
    }
}

async function deactivateProduct(id, name) {
    if (!confirm(`Are you sure you want to deactivate "${name}"? It will become unavailable to students while preserving historical orders.`)) return;

    const hostelId = (typeof getActiveAdminHostelFilter === 'function')
        ? (getActiveAdminHostelFilter('products') || getActiveAdminHostelFilter('inventory'))
        : null;
    const p = productsCache.find(x => x.id === id);
    const rawTargetHostel = (hostelId && hostelId !== 'ALL') ? hostelId : (p?.hostel_id || p?.origin_hostel || 'BH-13');
    const targetHostel = canonicalAdminHostel(rawTargetHostel) || 'BH-13';
    const mutationKey = getRecentStockKey(id, targetHostel);
    if (inflightStockMutations.has(mutationKey)) return;
    inflightStockMutations.add(mutationKey);

    try {
        const hostelParam = targetHostel ? `?hostel_id=${encodeURIComponent(targetHostel)}` : '';
        const res = await fetchWithTimeout(`/api/products/admin/deactivate/${id}${hostelParam}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        }, 12000);
        if (res.status === 401) {
            handleAdminAuthError(res);
            return;
        }
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
            clearRecentStockUpdate(id, targetHostel);
            await loadProducts(true);
            if (typeof loadInventory === 'function') await loadInventory(true);
            if (typeof showToast === 'function') {
                showToast(`"${name}" marked Out of Stock in ${targetHostel}`, 'success');
            }
        } else {
            throw new Error(data.error || `Failed to deactivate (${res.status})`);
        }
    } catch (err) {
        if (typeof showToast === 'function') showToast('Deactivation failed: ' + err.message, 'error');
        alert('Deactivation failed: ' + err.message);
    } finally {
        inflightStockMutations.delete(mutationKey);
    }
}

async function deleteProductPermanently(id, name) {
    const isOwner = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
    if (!isOwner) {
        alert('Permission Denied: Only the Main Admin (Owner) can delete products.');
        return;
    }

    const promptMsg = `⚠️ PERMANENT DELETE:\n\nAre you sure you want to permanently delete "${name}" from the product catalog?\n\nThis will completely remove the product from the database and cannot be undone.`;

    if (!confirm(promptMsg)) return;

    try {
        const res = await fetch(`/api/products/admin/delete/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (res.ok && data.success) {
            alert(`Product "${name}" was permanently deleted from the database.`);
            if (typeof closeProductModal === 'function') closeProductModal();
            loadProducts(true);
            if (typeof loadInventory === 'function') loadInventory(true);
        } else {
            alert('Failed to delete product: ' + (data.error || data.message || 'Operation failed'));
        }
    } catch (err) {
        alert('Delete failed: ' + err.message);
    }
}

// ================= 7. CUSTOMERS LOAD & FRAUD MANAGEMENT =================
async function loadCustomers() {
    try {
        const res = await fetch(`/api/admin/users`, { headers: getAuthHeaders() });
        let data = {};
        if (res.ok) {
            data = await res.json();
            customersCache = data.users || [];
        } else {
            // Fallback to orders customer endpoint
            const fallbackRes = await fetch(`/api/orders/admin/customers`, { headers: getAuthHeaders() });
            data = await fallbackRes.json();
            customersCache = data.customers || [];
        }

        renderCustomersTable(customersCache);
    } catch (err) {
        console.error('Failed to load customers:', err);
    }
}

let currentCustomerPage = 1;
const CUSTOMERS_PER_PAGE = 30;
let currentRenderedCustomers = [];

function renderCustomersTable(customers, page = 1) {
    const tbody = document.getElementById('customers-table-tbody');
    if (!tbody) return;

    currentRenderedCustomers = customers || [];
    currentCustomerPage = page;

    if (currentRenderedCustomers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-[#5c5f60]">No student customer records found.</td></tr>`;
        renderCustomerPaginationControls(0, 1);
        return;
    }

    const totalPages = Math.ceil(currentRenderedCustomers.length / CUSTOMERS_PER_PAGE);
    const validPage = Math.max(1, Math.min(page, totalPages));
    currentCustomerPage = validPage;

    const startIndex = (validPage - 1) * CUSTOMERS_PER_PAGE;
    const slice = currentRenderedCustomers.slice(startIndex, startIndex + CUSTOMERS_PER_PAGE);

    tbody.innerHTML = slice.map(c => {
        const isBlocked = c.account_status === 'BLOCKED';
        const phoneHtml = c.phone && c.phone.trim() ? `<span class="font-medium text-[#181c1f]">${escapeHtml(c.phone)}</span>` : `<span class="text-[#74777a] italic">Not provided</span>`;
        const emailHtml = c.email && c.email.trim() ? `<span class="font-medium text-[#181c1f]">${escapeHtml(c.email)}</span>` : `<span class="text-[#74777a] italic">Not provided</span>`;

        const statusHtml = isBlocked
            ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ffdad6] text-[#ba1a1a] border border-[#ffb4ab]">BLOCKED (${escapeHtml(c.block_reason || 'Fake Orders')})</span>`
            : `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#e6f4ea] text-[#137333] border border-[#ceead6]">Active Student</span>`;

        const lastActiveTime = c.last_login
            ? new Date(c.last_login).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
            : (c.last_order_date ? new Date(c.last_order_date).toLocaleDateString() : '<span class="text-[#74777a] italic">Never</span>');

        const safeIdArg = escapeJsArg(c.id);
        const actionBtn = isBlocked
            ? `<button onclick="handleUnblockUser('${safeIdArg}')" class="px-2.5 py-1.5 rounded-lg bg-[#137333]/10 hover:bg-[#137333]/20 text-[#137333] font-bold text-xs transition-colors flex items-center gap-1">
                 <span class="material-symbols-outlined text-[14px]">lock_open</span>
                 <span>Unblock</span>
               </button>`
            : `<button onclick="openBlockUserModal('${safeIdArg}', '${escapeJsArg(encodeURIComponent(c.name || 'Student'))}', '${escapeJsArg(encodeURIComponent(c.phone || ''))}', '${escapeJsArg(encodeURIComponent(c.email || ''))}')" class="px-2.5 py-1.5 rounded-lg bg-[#ba1a1a]/10 hover:bg-[#ba1a1a]/20 text-[#ba1a1a] font-bold text-xs transition-colors flex items-center gap-1">
                 <span class="material-symbols-outlined text-[14px]">block</span>
                 <span>Block</span>
               </button>`;

        return `
            <tr class="hover:bg-[#f7fafd] transition-colors ${isBlocked ? 'bg-[#fff8f7]' : ''}">
                <td class="p-4 font-bold text-xs text-[#181c1f]">
                    <div class="flex items-center gap-2.5 cursor-pointer group" onclick="viewCustomerDetails('${safeIdArg}')" title="Click to view complete order history">
                        <div class="w-8 h-8 rounded-full ${isBlocked ? 'bg-[#ba1a1a]' : 'bg-[#3c4043] group-hover:bg-[#1a73e8]'} text-white flex items-center justify-center text-xs font-bold shrink-0 transition-colors">
                            ${escapeHtml((c.name || 'S')[0].toUpperCase())}
                        </div>
                        <div>
                            <p class="font-bold text-[#181c1f] group-hover:text-[#1a73e8] transition-colors flex items-center gap-1">
                                <span>${escapeHtml(c.name || 'Student')}</span>
                                <span class="material-symbols-outlined text-xs opacity-0 group-hover:opacity-100 transition-opacity text-[#1a73e8]">open_in_new</span>
                            </p>
                            <p class="text-[10px] text-[#5c5f60] font-medium">${c.address ? `🏠 ${escapeHtml(c.address)}` : escapeHtml(c.id || '')}</p>
                        </div>
                    </div>
                </td>
                <td class="p-4 text-xs">${phoneHtml}</td>
                <td class="p-4 text-xs">${emailHtml}</td>
                <td class="p-4 font-bold text-[#181c1f]">${Number(c.order_count || 0)}</td>
                <td class="p-4 font-bold text-[#137333]">₹${Number(c.total_spent || 0)}</td>
                <td class="p-4 text-xs font-medium text-[#5c5f60]">${lastActiveTime}</td>
                <td class="p-4">${statusHtml}</td>
                <td class="p-4 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                        <button onclick="viewCustomerDetails('${safeIdArg}')" class="px-2.5 py-1.5 rounded-lg bg-[#1a73e8]/10 hover:bg-[#1a73e8]/20 text-[#1a73e8] font-bold text-xs transition-colors flex items-center gap-1 shadow-sm" title="View Customer Orders & Profile">
                            <span class="material-symbols-outlined text-[14px]">receipt_long</span>
                            <span>History</span>
                        </button>
                        ${actionBtn}
                    </div>
                </td>
            </tr>
        `;

    }).join('');

    renderCustomerPaginationControls(currentRenderedCustomers.length, validPage);
}

function renderCustomerPaginationControls(totalItems, currentPage) {
    let paginationContainer = document.getElementById('customers-pagination-controls');
    const tableWrapper = document.getElementById('customers-table-tbody')?.closest('.bg-white') || document.getElementById('customers-table-tbody')?.parentElement;

    if (!paginationContainer && tableWrapper) {
        paginationContainer = document.createElement('div');
        paginationContainer.id = 'customers-pagination-controls';
        paginationContainer.className = 'flex items-center justify-between px-6 py-4 border-t border-[#e1e3e4] bg-[#f7fafd] text-xs';
        tableWrapper.parentElement.appendChild(paginationContainer);
    }

    if (!paginationContainer) return;

    if (totalItems <= CUSTOMERS_PER_PAGE) {
        paginationContainer.innerHTML = `<span class="text-[#5c5f60]">Showing all ${totalItems} students</span>`;
        return;
    }

    const totalPages = Math.ceil(totalItems / CUSTOMERS_PER_PAGE);
    const startNum = (currentPage - 1) * CUSTOMERS_PER_PAGE + 1;
    const endNum = Math.min(currentPage * CUSTOMERS_PER_PAGE, totalItems);

    paginationContainer.innerHTML = `
        <span class="text-[#5c5f60] font-medium">Showing <strong class="text-[#181c1f]">${startNum}-${endNum}</strong> of <strong class="text-[#181c1f]">${totalItems}</strong> students</span>
        <div class="flex items-center gap-2">
            <button onclick="renderCustomersTable(currentRenderedCustomers, ${currentPage - 1})" ${currentPage <= 1 ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-white shadow-sm"'} class="px-3 py-1.5 rounded-lg border border-[#e1e3e4] font-bold text-xs transition-all">Previous</button>
            <span class="font-bold text-[#181c1f] px-2">Page ${currentPage} of ${totalPages}</span>
            <button onclick="renderCustomersTable(currentRenderedCustomers, ${currentPage + 1})" ${currentPage >= totalPages ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-white shadow-sm"'} class="px-3 py-1.5 rounded-lg border border-[#e1e3e4] font-bold text-xs transition-all">Next</button>
        </div>
    `;
}

let customerSearchDebounceTimer = null;
function filterCustomerDirectory() {
    clearTimeout(customerSearchDebounceTimer);
    customerSearchDebounceTimer = setTimeout(() => {
        const q = (document.getElementById('customer-search-input')?.value || '').trim().toLowerCase();
        if (!q) {
            renderCustomersTable(customersCache, 1);
            return;
        }
        const filtered = customersCache.filter(c =>
            (c.name || '').toLowerCase().includes(q) ||
            (c.email || '').toLowerCase().includes(q) ||
            (c.phone || '').includes(q) ||
            (c.id || '').toLowerCase().includes(q)
        );
        renderCustomersTable(filtered, 1);
    }, 150);
}


// ================= CUSTOMER DETAILS & ORDER HISTORY MODAL =================
async function viewCustomerDetails(customerId) {
    const modal = document.getElementById('modal-customer-details');
    if (!modal) return;

    modal.classList.remove('hidden');
    const tbody = document.getElementById('cust-orders-tbody');
    if (tbody) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-[#5c5f60] animate-pulse">Loading customer profile and complete order history...</td></tr>`;
    }

    try {
        const res = await fetch(`/api/admin/customers/${customerId}/orders`, { headers: getAuthHeaders() });
        const data = await res.json();
        if (!data.success || !data.customer) {
            showToast(data.error || 'Failed to load customer profile', 'error');
            closeCustomerDetailsModal();
            return;
        }

        const c = data.customer;
        const orders = data.orders || [];

        // Header Card
        const avatarEl = document.getElementById('cust-modal-avatar');
        if (avatarEl) avatarEl.textContent = (c.name || 'S')[0].toUpperCase();

        const nameEl = document.getElementById('cust-modal-name');
        if (nameEl) nameEl.textContent = c.name || 'Student';

        const statusBadge = document.getElementById('cust-modal-status-badge');
        const isBlocked = c.account_status === 'BLOCKED';
        if (statusBadge) {
            statusBadge.textContent = isBlocked ? `BLOCKED (${c.block_reason || 'Fraud'})` : 'ACTIVE STUDENT';
            statusBadge.className = isBlocked
                ? 'px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#ffdad6] text-[#ba1a1a] border border-[#ffb4ab]'
                : 'px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#e6f4ea] text-[#137333] border border-[#ceead6]';
        }

        const roomEl = document.getElementById('cust-modal-room');
        if (roomEl) roomEl.textContent = c.address ? `🏠 ${c.address}` : '🏠 Hostel room not provided';

        const phoneEl = document.getElementById('cust-modal-phone');
        if (phoneEl) {
            const safeTel = String(c.phone || '').replace(/[^0-9+]/g, '');
            phoneEl.innerHTML = c.phone && c.phone !== 'Not provided'
                ? `<span class="material-symbols-outlined text-xs text-[#1a73e8]">phone</span><a href="tel:${escapeHtml(safeTel)}" class="hover:underline text-[#1a73e8]">${escapeHtml(c.phone)}</a>`
                : `<span class="text-[#74777a] italic">No phone</span>`;
        }

        const emailEl = document.getElementById('cust-modal-email');
        if (emailEl) {
            emailEl.innerHTML = c.email
                ? `<span class="material-symbols-outlined text-xs text-[#5c5f60]">mail</span><span class="text-[#5c5f60]">${escapeHtml(c.email)}</span>`
                : '';
        }

        // Action button (Block / Unblock toggle)
        const actionsEl = document.getElementById('cust-modal-actions');
        if (actionsEl) {
            const safeCustId = escapeJsArg(c.id);
            actionsEl.innerHTML = isBlocked
                ? `<button onclick="handleUnblockUser('${safeCustId}'); closeCustomerDetailsModal();" class="px-3 py-1.5 rounded-xl bg-[#137333] hover:bg-[#0f5c29] text-white font-bold text-xs flex items-center gap-1 shadow-sm">
                     <span class="material-symbols-outlined text-sm">lock_open</span>
                     <span>Unblock Student</span>
                   </button>`
                : `<button onclick="openBlockUserModal('${safeCustId}', '${escapeJsArg(encodeURIComponent(c.name || 'Student'))}', '${escapeJsArg(encodeURIComponent(c.phone || ''))}', '${escapeJsArg(encodeURIComponent(c.email || ''))}'); closeCustomerDetailsModal();" class="px-3 py-1.5 rounded-xl bg-[#ba1a1a] hover:bg-[#931515] text-white font-bold text-xs flex items-center gap-1 shadow-sm">
                     <span class="material-symbols-outlined text-sm">block</span>
                     <span>Block Student</span>
                   </button>`;
        }

        // Metrics Chips
        const totalOrdersEl = document.getElementById('cust-modal-total-orders');
        const deliveredOrdersEl = document.getElementById('cust-modal-delivered-orders');
        const totalSpentEl = document.getElementById('cust-modal-total-spent');
        const lastActiveEl = document.getElementById('cust-modal-last-active');

        if (totalOrdersEl) totalOrdersEl.textContent = c.total_orders || 0;
        if (deliveredOrdersEl) deliveredOrdersEl.textContent = c.delivered_orders || 0;
        if (totalSpentEl) totalSpentEl.textContent = `₹${c.total_spent || 0}`;

        const lastActiveDate = c.last_login ? new Date(c.last_login).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : (c.last_order_date ? new Date(c.last_order_date).toLocaleDateString() : 'N/A');
        if (lastActiveEl) lastActiveEl.textContent = lastActiveDate;

        // Render Order History Table
        if (!tbody) return;
        if (orders.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-[#5c5f60]">This customer has not placed any orders yet.</td></tr>`;
            return;
        }

        tbody.innerHTML = orders.map(o => {
            const dateStr = o.created_at ? new Date(o.created_at).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'N/A';
            const statusColors = {
                'Delivered': 'bg-[#e6f4ea] text-[#137333] border-[#ceead6]',
                'Out for Delivery': 'bg-[#e8f0fe] text-[#1a73e8] border-[#d2e3fc]',
                'Confirmed': 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]',
                'Preparing': 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]',
                'Cancelled': 'bg-[#ffdad6] text-[#ba1a1a] border-[#ffb4ab]'
            };
            const statusClass = statusColors[o.status] || 'bg-slate-100 text-slate-700 border-slate-200';
            const itemsSummary = o.items_summary || (o.items && o.items.length ? o.items.map(i => `${i.name} (x${i.quantity})`).join(', ') : 'Order items');

            return `
                <tr class="hover:bg-[#f7fafd] transition-colors">
                    <td class="p-3 font-mono font-bold text-[#1a73e8]">#${escapeHtml((o.id || '').replace('order_', '').slice(0, 8))}</td>
                    <td class="p-3 text-[#5c5f60] whitespace-nowrap">${escapeHtml(dateStr)}</td>
                    <td class="p-3 max-w-[220px] truncate text-[#181c1f]" title="${escapeHtml(itemsSummary)}">${escapeHtml(itemsSummary)}</td>
                    <td class="p-3 font-bold text-[#181c1f]">₹${Number(o.total || 0)}</td>
                    <td class="p-3">
                        <span class="inline-flex items-center text-[10px] font-semibold text-[#5c5f60]">
                            ${escapeHtml((o.payment_method || 'COD').toUpperCase())} • <span class="${o.payment_status === 'PAID' ? 'text-emerald-700 font-bold' : 'text-amber-600 font-bold'} ml-1">${escapeHtml(o.payment_status || 'PENDING')}</span>
                        </span>
                    </td>
                    <td class="p-3">
                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusClass}">${escapeHtml(o.status)}</span>
                    </td>
                    <td class="p-3 text-right">
                        <button onclick="closeCustomerDetailsModal(); openOrderDrawer('${escapeJsArg(o.id)}');" class="p-1.5 rounded-lg hover:bg-slate-100 text-[#1a73e8]" title="View Order Drawer">
                            <span class="material-symbols-outlined text-base">visibility</span>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

    } catch (err) {
        showToast('Network error loading customer details', 'error');
        closeCustomerDetailsModal();
    }
}

function closeCustomerDetailsModal() {
    const modal = document.getElementById('modal-customer-details');
    if (modal) modal.classList.add('hidden');
}

// ================= BLACKLIST & FRAUD PREVENTION =================
let currentBlacklistFilter = 'all';

async function loadBlacklistData() {
    try {
        const res = await fetch(`/api/admin/blacklist`, { headers: getAuthHeaders() });
        const data = await res.json();
        blacklistCache = data.blacklist || [];

        // Update nav badge
        const badge = document.getElementById('nav-blacklist-badge');
        if (badge) {
            const activeCount = blacklistCache.filter(b => b.status === 'BLOCKED').length;
            badge.textContent = activeCount;
            badge.classList.toggle('hidden', activeCount === 0);
        }

        filterBlacklistTable();
    } catch (err) {
        console.error('Error loading blacklist data:', err);
    }
}

function setBlacklistFilter(filter) {
    currentBlacklistFilter = filter;
    document.querySelectorAll('.bl-filter-pill').forEach(pill => {
        const match = (filter === 'all' && pill.textContent.includes('All')) ||
            (filter === 'fake' && pill.textContent.includes('Fake')) ||
            (filter === 'other' && pill.textContent.includes('Other'));
        if (match) {
            pill.className = 'bl-filter-pill active px-3 py-1.5 rounded-full border border-[#3c4043] bg-[#3c4043] text-white font-semibold';
        } else {
            pill.className = 'bl-filter-pill px-3 py-1.5 rounded-full border border-[#DADCE0] bg-white text-[#5c5f60] hover:border-[#3c4043] font-semibold';
        }
    });
    filterBlacklistTable();
}

function filterBlacklistTable() {
    const q = (document.getElementById('blacklist-search-input')?.value || '').trim().toLowerCase();
    let list = blacklistCache;

    if (currentBlacklistFilter === 'fake') {
        list = list.filter(b => (b.reason || '').toLowerCase().includes('fake'));
    } else if (currentBlacklistFilter === 'other') {
        list = list.filter(b => !(b.reason || '').toLowerCase().includes('fake'));
    }

    if (q) {
        list = list.filter(b =>
            (b.customer_name || '').toLowerCase().includes(q) ||
            (b.customer_email || '').toLowerCase().includes(q) ||
            (b.customer_phone || '').includes(q) ||
            (b.user_id || '').toLowerCase().includes(q) ||
            (b.reason || '').toLowerCase().includes(q)
        );
    }

    renderBlacklistTable(list);
}

function renderBlacklistTable(records) {
    const tbody = document.getElementById('blacklist-table-tbody');
    if (!tbody) return;

    if (records.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-[#5c5f60]">No blacklist records found.</td></tr>`;
        return;
    }

    tbody.innerHTML = records.map(b => {
        const isBlocked = b.status === 'BLOCKED';
        const phoneHtml = b.customer_phone ? `<span class="font-medium text-[#181c1f]">${escapeHtml(b.customer_phone)}</span>` : `<span class="text-[#74777a] italic">Not provided</span>`;
        const emailHtml = b.customer_email ? `<span class="font-medium text-[#181c1f]">${escapeHtml(b.customer_email)}</span>` : `<span class="text-[#74777a] italic">Not provided</span>`;

        const statusHtml = isBlocked
            ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ffdad6] text-[#ba1a1a] border border-[#ffb4ab]">BLOCKED</span>`
            : `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#e6f4ea] text-[#137333] border border-[#ceead6]">RESOLVED</span>`;

        const actionBtn = isBlocked
            ? `<button onclick="handleUnblockUser('${escapeJsArg(b.user_id)}')" class="px-3 py-1.5 rounded-lg bg-[#137333]/10 hover:bg-[#137333]/20 text-[#137333] font-bold text-xs transition-colors flex items-center gap-1 ml-auto">
                 <span class="material-symbols-outlined text-[14px]">lock_open</span>
                 <span>Unblock</span>
               </button>`
            : `<span class="text-xs text-[#74777a] italic">Active</span>`;

        return `
            <tr class="hover:bg-[#f7fafd] transition-colors ${isBlocked ? 'bg-[#fff8f7]' : ''}">
                <td class="p-4 font-bold text-xs text-[#181c1f]">
                    <p class="font-bold text-[#181c1f]">${escapeHtml(b.customer_name || 'Student')}</p>
                    <p class="text-[10px] text-[#74777a] font-mono">${escapeHtml(b.user_id || '')}</p>
                </td>
                <td class="p-4 text-xs">${phoneHtml}</td>
                <td class="p-4 text-xs">${emailHtml}</td>
                <td class="p-4 font-bold text-[#ba1a1a]">${escapeHtml(b.reason || 'Fake Orders')}</td>
                <td class="p-4 text-[#5c5f60] text-xs">${b.blocked_at ? escapeHtml(new Date(b.blocked_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })) : 'N/A'}</td>
                <td class="p-4 text-[#5c5f60] text-xs">${escapeHtml(b.blocked_by || 'Admin')}</td>
                <td class="p-4">${statusHtml}</td>
                <td class="p-4 text-right">${actionBtn}</td>
            </tr>
        `;
    }).join('');
}

// Block User Modal Controls
function openManualBlockModal() {
    const selectContainer = document.getElementById('modal-block-select-container');
    const selectEl = document.getElementById('modal-block-customer-select');
    if (selectContainer) selectContainer.classList.remove('hidden');

    function populateSelect(list) {
        if (!selectEl) return;
        const activeList = (list || []).filter(c => c.account_status !== 'BLOCKED');
        selectEl.innerHTML = '<option value="">-- Choose a student to block --</option>' +
            activeList.map(c => `
                <option value="${escapeHtml(c.id)}" data-name="${escapeHtml(encodeURIComponent(c.name || 'Student'))}" data-phone="${escapeHtml(encodeURIComponent(c.phone || ''))}" data-email="${escapeHtml(encodeURIComponent(c.email || ''))}">
                    ${escapeHtml(c.name || 'Student')} (${escapeHtml(c.phone || c.email || c.id)})
                </option>
            `).join('');
    }

    populateSelect(customersCache);

    document.getElementById('modal-block-user-id').value = '';
    document.getElementById('modal-block-user-name').textContent = 'Please choose a student above';
    document.getElementById('modal-block-user-phone').textContent = '--';
    document.getElementById('modal-block-user-email').textContent = '--';
    document.getElementById('modal-block-reason').value = 'Fake Orders';
    document.getElementById('modal-block-notes').value = '';
    updateBlockReasonPreview();

    document.getElementById('block-user-modal')?.classList.remove('hidden');

    if (!customersCache || customersCache.length === 0) {
        loadCustomers().then(() => {
            populateSelect(customersCache);
        }).catch(() => { });
    }
}

function onManualBlockCustomerSelected() {
    const selectEl = document.getElementById('modal-block-customer-select');
    if (!selectEl) return;
    const opt = selectEl.options[selectEl.selectedIndex];
    if (!opt || !opt.value) {
        document.getElementById('modal-block-user-id').value = '';
        document.getElementById('modal-block-user-name').textContent = 'Please choose a student above';
        document.getElementById('modal-block-user-phone').textContent = '--';
        document.getElementById('modal-block-user-email').textContent = '--';
        return;
    }

    const userId = opt.value;
    const name = decodeURIComponent(opt.getAttribute('data-name') || 'Student');
    const phone = decodeURIComponent(opt.getAttribute('data-phone') || '');
    const email = decodeURIComponent(opt.getAttribute('data-email') || '');

    document.getElementById('modal-block-user-id').value = userId;
    document.getElementById('modal-block-user-name').textContent = name;
    document.getElementById('modal-block-user-phone').textContent = phone || 'Not provided';
    document.getElementById('modal-block-user-email').textContent = email || 'Not provided';
}

function openBlockUserModal(userId, name, phone, email) {
    const selectContainer = document.getElementById('modal-block-select-container');
    if (selectContainer) selectContainer.classList.add('hidden');

    const decodedName = decodeURIComponent(name || 'Student');
    const decodedPhone = decodeURIComponent(phone || '');
    const decodedEmail = decodeURIComponent(email || '');

    document.getElementById('modal-block-user-id').value = userId;
    document.getElementById('modal-block-user-name').textContent = decodedName;
    document.getElementById('modal-block-user-phone').textContent = decodedPhone || 'Not provided';
    document.getElementById('modal-block-user-email').textContent = decodedEmail || 'Not provided';
    document.getElementById('modal-block-reason').value = 'Fake Orders';
    document.getElementById('modal-block-notes').value = '';
    updateBlockReasonPreview();

    document.getElementById('block-user-modal')?.classList.remove('hidden');
}

function closeBlockUserModal() {
    document.getElementById('block-user-modal')?.classList.add('hidden');
}

function updateBlockReasonPreview() {
    const reason = document.getElementById('modal-block-reason')?.value || 'Fake Orders';
    const previewEl = document.getElementById('modal-block-preview-text');
    if (previewEl) {
        if (reason === 'Fake Orders') {
            previewEl.textContent = '"You are blocked due to fake orders."';
        } else {
            previewEl.textContent = `"You are blocked due to ${reason.toLowerCase()}."`;
        }
    }
}

async function handleBlockUserSubmit(e) {
    if (e) e.preventDefault();
    const userId = document.getElementById('modal-block-user-id').value;
    const reason = document.getElementById('modal-block-reason').value;
    const notes = document.getElementById('modal-block-notes').value;
    const submitBtn = document.getElementById('btn-confirm-block');

    if (!userId) {
        alert('Please select a valid student to block.');
        return;
    }

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<span>Blocking...</span>`;
    }

    try {
        const res = await fetch(`/api/admin/users/${userId}/block`, {
            method: 'PATCH',
            headers: getAuthHeaders(),
            body: JSON.stringify({ reason, notes })
        });
        const data = await res.json();
        if (data.success) {
            closeBlockUserModal();
            showToast(data.message || 'User has been blocked.', 'success');
            loadCustomers();
            loadBlacklistData();
        } else {
            alert('Failed to block user: ' + (data.error || 'Unknown error'));
        }
    } catch (err) {
        alert('Network error blocking user: ' + err.message);
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = `
                <span class="material-symbols-outlined text-[16px]">block</span>
                <span>Confirm Block User</span>
            `;
        }
    }
}

async function handleUnblockUser(userId) {
    if (!confirm('Are you sure you want to unblock this user and restore their checkout access?')) {
        return;
    }
    try {
        const res = await fetch(`/api/admin/users/${userId}/unblock`, {
            method: 'PATCH',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
            showToast(data.message || 'User unblocked successfully.', 'success');
            loadCustomers();
            loadBlacklistData();
        } else {
            alert('Failed to unblock user: ' + (data.error || 'Unknown error'));
        }
    } catch (err) {
        alert('Network error unblocking user: ' + err.message);
    }
}


// ================= 8. ANALYTICS LOAD =================
async function loadAnalytics() {
    try {
        const res = await fetch(`/api/orders/admin/analytics`, { headers: getAuthHeaders() });
        const data = await res.json();
        const m = data.metrics || {};

        const ordersEl = document.getElementById('analytics-orders');
        const activeOrdersEl = document.getElementById('analytics-active-orders');
        const stockRateEl = document.getElementById('analytics-stock-rate');

        if (ordersEl) ordersEl.textContent = `${m.deliveredOrdersCount || m.totalOrdersCount || 0}`;
        if (activeOrdersEl) activeOrdersEl.textContent = `${m.pendingOrdersCount || 0}`;

        const rate = m.totalProducts > 0 ? Math.round(((m.totalProducts - (m.outOfStockCount || 0)) / m.totalProducts) * 100) : 100;
        if (stockRateEl) stockRateEl.textContent = `${rate}%`;

        const tbody = document.getElementById('analytics-top-products-tbody');
        const top = data.topProducts || [];
        if (top.length === 0) {
            tbody.innerHTML = `<tr><td colspan="3" class="py-4 text-center text-[#5c5f60]">No sales data recorded yet.</td></tr>`;
            return;
        }

        tbody.innerHTML = top.map(p => `
            <tr class="hover:bg-[#f7fafd]">
                <td class="py-3 font-semibold text-xs text-[#181c1f] flex items-center gap-2">
                    <img src="${sanitizeSafeMediaUrl(p.image_url)}" class="w-8 h-8 rounded object-cover bg-white border border-[#DADCE0]" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'">
                    <span>${escapeHtml(p.name)}</span>
                </td>
                <td class="py-3 text-[#5c5f60]">${escapeHtml(p.category)}</td>
                <td class="py-3 text-right font-bold text-[#181c1f]">${Number(p.total_sold || 0)}</td>
            </tr>
        `).join('');

    } catch (err) {
        console.error('Failed to load analytics:', err);
    }
}

// ================= 9. REAL-TIME WEBSOCKET & TOAST NOTIFICATIONS =================
let wsReconnectTimer = null;
let wsReconnectAttempts = 0;
let wsPingInterval = null;
let liveOrderPollInterval = null;
const processedOrderNotificationIds = new Set();
const knownOrderMap = new Map();
let isInitialOrderPoll = true;

function updateConnectionStatus(connected, mode = 'Live') {
    const indicator = document.getElementById('ws-status-indicator');
    const text = document.getElementById('ws-status-text');
    if (indicator) {
        indicator.className = `w-2 h-2 rounded-full ${connected ? 'bg-[#10B981] animate-pulse' : 'bg-[#ba1a1a]'}`;
    }
    if (text) {
        text.textContent = connected ? mode : 'Offline';
        text.className = `text-[10px] font-bold ${connected ? 'text-[#10B981]' : 'text-[#ba1a1a]'}`;
    }
    const mobText = document.getElementById('ws-status-text-mobile');
    if (mobText) {
        mobText.textContent = connected ? mode : 'Offline';
        mobText.className = `font-semibold ${connected ? 'text-emerald-700' : 'text-rose-600'}`;
    }
}

// Render function for Recent Orders Table in Dashboard
function renderRecentOrdersTable(ordersList) {
    const list = (ordersList && ordersList.length > 0) ? ordersList : (ordersCache || []);
    const recentOrders = list.slice(0, 5);
    const tbody = document.getElementById('dash-recent-orders-tbody');
    if (!tbody) return;

    if (recentOrders.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-[#5c5f60]">No orders found in database.</td></tr>`;
    } else {
        tbody.innerHTML = recentOrders.map(o => {
            const isFoodOrder = typeof isOrderFoodDept === 'function' && isOrderFoodDept(o);
            const rawInstr = (o.special_instructions || o.instructions || '').trim();
            const isDone = ['Delivered', 'Cancelled', 'delivered', 'cancelled', 'Picked Up / Delivered'].includes(o.status) || ['Picked Up / Delivered', 'Cancelled'].includes(o.food_status);
            const foodActions = (isFoodOrder && !isDone && typeof getFoodValidActionsHtml === 'function')
                ? `<div class="mt-1 flex items-center gap-1 flex-wrap" onclick="event.stopPropagation()">${getFoodValidActionsHtml({ ...o, order_id: o.id }, true)}</div>`
                : '';
            return `
            <tr class="hover:bg-[#f7fafd] transition-colors cursor-pointer" onclick="openOrderDrawer('${o.id}')" id="order-row-${o.id}">
                <td class="p-3.5 font-bold font-mono text-[#181c1f]">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span>#${(o.id || '').replace('order_', '').toUpperCase()}</span>
                        <span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-[#0066cc] border border-blue-200">${escapeHtml(o.hostel_id || 'BH-13')}</span>
                        ${isFoodOrder ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-900 border border-amber-300">🍳 ${escapeHtml(o.cook_name || 'Kitchen')}</span>` : ''}
                    </div>
                    ${rawInstr ? `<p class="mt-0.5 text-[10px] font-sans font-semibold text-amber-900 whitespace-normal break-words">📝 ${escapeHtml(rawInstr)}</p>` : (isFoodOrder ? '<p class="mt-0.5 text-[10px] font-sans italic text-slate-400">📝 No special instructions</p>' : '')}
                    ${foodActions}
                </td>
                <td class="p-3.5 font-medium text-[#181c1f]">${formatCustomerDisplayName(o)}</td>
                <td class="p-3.5 text-[#5c5f60] truncate max-w-[150px]">${o.item_summary || 'Campus items'}</td>
                <td class="p-3.5 font-bold text-[#137333]">₹${o.total}</td>
                <td class="p-3.5 text-[#5c5f60]">${o.payment_method || 'COD'}</td>
                <td class="p-3.5" id="dash-status-pill-${o.id}" data-status-pill-id="${o.id}">${getStatusPill(o.status, isFoodOrder)}</td>
                <td class="p-3.5">
                    <button onclick="event.stopPropagation(); openOrderDrawer('${o.id}')" class="text-xs font-semibold text-[#3c4043] hover:underline">View</button>
                </td>
            </tr>
        `;
        }).join('');
    }
}

// Update KPI counters dynamically from ordersCache
function updateKpiCountersFromCache() {
    const totalOrdersEl = document.getElementById('dash-total-orders');
    const pendingOrdersEl = document.getElementById('dash-pending-orders');
    const badgeEl = document.getElementById('nav-pending-badge');

    const totalOrdersVal = ordersCache.length || 0;
    const pendingCountVal = ordersCache.filter(o => ['Order Placed', 'Preparing', 'Out for Delivery', 'pending', 'confirmed', 'accepted'].includes(o.status)).length;

    if (totalOrdersEl) totalOrdersEl.textContent = totalOrdersVal;
    if (pendingOrdersEl) pendingOrdersEl.textContent = pendingCountVal;
    updatePendingOrdersBadge(pendingCountVal);
    updateDailyRevenue();
}

// Compute and display daily revenue from today's orders (strictly successful deliveries only)
function updateDailyRevenue() {
    const revenueEl = document.getElementById('dash-daily-revenue');
    const metaEl = document.getElementById('dash-daily-revenue-meta');
    if (!revenueEl) return;

    // Timezone-safe date string in IST (Asia/Kolkata)
    function getISTDateStr(dateInput) {
        if (!dateInput) return '';
        try {
            const d = new Date(dateInput);
            if (isNaN(d.getTime())) return '';
            return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
        } catch (e) {
            return '';
        }
    }

    const todayIST = getISTDateStr(new Date());

    const todaysOrders = (ordersCache || []).filter(o => {
        if (!o || !o.created_at) return false;
        return getISTDateStr(o.created_at) === todayIST;
    });

    const isDelivered = (st) => {
        const s = String(st || '').toLowerCase().trim();
        return s === 'delivered' || s === 'completed';
    };
    const isCancelled = (st) => {
        const s = String(st || '').toLowerCase().trim();
        return s === 'cancelled' || s === 'canceled' || s === 'rejected';
    };

    // STRICT ACCURACY RULE:
    // Only count money from successfully delivered orders.
    // CANCELLED ORDERS, REJECTED ORDERS, AND PENDING ORDERS ARE NEVER ADDED TO REVENUE!
    const deliveredOrdersToday = todaysOrders.filter(o => isDelivered(o.status));
    const totalRevenue = deliveredOrdersToday.reduce((sum, o) => {
        const amt = Number(o.total || o.final_amount || 0);
        return sum + (isNaN(amt) || amt < 0 ? 0 : amt);
    }, 0);

    const completedToday = deliveredOrdersToday.length;
    const cancelledToday = todaysOrders.filter(o => isCancelled(o.status)).length;
    const pendingToday = todaysOrders.filter(o => !isDelivered(o.status) && !isCancelled(o.status)).length;

    revenueEl.textContent = `₹${Math.round(totalRevenue).toLocaleString('en-IN')}`;
    if (metaEl) {
        const parts = [`${todaysOrders.length} order${todaysOrders.length !== 1 ? 's' : ''}`];
        if (completedToday > 0) parts.push(`${completedToday} delivered`);
        if (cancelledToday > 0) parts.push(`${cancelledToday} cancelled`);
        if (pendingToday > 0) parts.push(`${pendingToday} pending`);
        metaEl.textContent = parts.join(' • ');
    }

    const card = revenueEl.closest('.glass-panel');
    if (card) {
        card.setAttribute('title', `Real-time Revenue: ₹${totalRevenue.toLocaleString('en-IN')} strictly from ${completedToday} delivered orders. (${cancelledToday} cancelled orders excluded)`);
    }
}

// Render function alias so activeView === 'orders' never throws ReferenceError
function renderOrdersTable(orders) {
    if (orders && Array.isArray(orders)) {
        ordersCache = orders;
    }
    filterOrders();
}

// Force Direct Supabase Cloud DB Sync (Bypasses any stale laptop/mobile local cache)
async function forceLiveDbSync() {
    const btn = document.getElementById('btn-force-sync');
    const icon = btn?.querySelector('.material-symbols-outlined');
    if (icon) icon.classList.add('animate-spin');
    showToast('⚡ Syncing live orders from Supabase Cloud...', 'info');

    try {
        localStorage.removeItem('lpuquick_admin_orders_cache');
        localStorage.removeItem('lpuquick_admin_products_cache');
        ordersCache = [];
        knownOrderMap.clear();
        recentlyDeletedOrders.clear();
        recentOrderStatusUpdates.clear();
        latestOrdersMutationAt = Date.now();
        isInitialOrderPoll = true;

        await fetch(`/api/orders/admin/invalidate-cache?_t=${Date.now()}`, {
            method: 'POST',
            headers: getAuthHeaders()
        }).catch(() => { });

        await loadDashboard();
        if (activeView === 'orders') await loadOrders();

        updateConnectionStatus(true, 'Live');
        showToast(`✓ Synced ${ordersCache.length} live orders from database!`, 'success');
    } catch (err) {
        console.error('[Force Sync Error]:', err);
        showToast('Sync error: ' + err.message, 'warning');
    } finally {
        if (icon) icon.classList.remove('animate-spin');
    }
}
window.forceLiveDbSync = forceLiveDbSync;

function getOrderSignature(o) {
    if (!o) return '';
    const da = o.delivery_assignment || {};
    const transferKey = da.transfer ? `${da.transfer.status}_${da.transfer.to_id}` : 'none';
    return `${o.status}|${da.assigned_to || 'none'}|${da.assigned_to_name || ''}|${da.is_claimed ? '1' : '0'}|${transferKey}|${o.rider_name || ''}`;
}

// Smart Continuous Live Order Sync (Adaptive Polling with Page Visibility API)
async function syncOrdersLive() {
    const token = adminToken || localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token');
    if (!token) {
        updateConnectionStatus(false, 'Auth Required');
        return;
    }
    if (activeOrderMutationsCount > 0) return;

    try {
        const hostelId = (typeof getActiveAdminHostelFilter === 'function') ? getActiveAdminHostelFilter('orders') : null;
        const syncQuery = buildOrdersFetchQuery(hostelId);
        const reqSeq = ++currentOrdersRequestSeq;
        const reqStartedAt = Date.now();
        const res = await fetch(`/api/orders/admin/all${syncQuery}`, {
            headers: getAuthHeaders()
        });
        if (res.status === 401) {
            handleAdminAuthError(res);
            return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (reqStartedAt < latestOrdersMutationAt || activeOrderMutationsCount > 0 || reqSeq !== currentOrdersRequestSeq) {
            return;
        }

        const rawOrders = data.orders || [];
        const orders = reconcileWithRecentOrderUpdates(rawOrders);

        // Keep local cache fresh at all times
        ordersCache = orders;
        persistOrdersCacheToStorage();
        updateDailyRevenue();
        updateKpiCountersFromCache();

        if (isInitialOrderPoll) {
            knownOrderMap.clear();
            orders.forEach(o => {
                if (o && o.id) knownOrderMap.set(o.id, getOrderSignature(o));
            });
            isInitialOrderPoll = false;
            updateConnectionStatus(true, 'Live');
            if (activeView === 'dashboard') {
                renderRecentOrdersTable(orders);
                updateKpiCountersFromCache();
            } else if (activeView === 'orders') {
                if (typeof filterOrders === 'function') filterOrders();
                else renderOrdersTable(orders);
            }
            return;
        }

        let hasOrderChanges = false;
        const incomingIds = new Set(orders.map(o => o && o.id).filter(Boolean));

        // Detect orders deleted remotely on another device / database
        for (const existingId of Array.from(knownOrderMap.keys())) {
            if (!incomingIds.has(existingId)) {
                knownOrderMap.delete(existingId);
                hasOrderChanges = true;
                if (currentDrawerOrderId === existingId && typeof closeOrderDrawer === 'function') {
                    closeOrderDrawer();
                    showToast(`Order #${String(existingId).replace('order_', '').slice(0, 8)} was removed`, 'info');
                }
            }
        }

        if (orders.length !== knownOrderMap.size) {
            hasOrderChanges = true;
        }

        // Detect new orders, status updates, and dispatch/rider changes
        for (const order of orders) {
            if (!order || !order.id) continue;
            const currentSig = getOrderSignature(order);

            if (!knownOrderMap.has(order.id)) {
                hasOrderChanges = true;
                knownOrderMap.set(order.id, currentSig);
                handleRealtimeNewOrder(order);
            } else if (knownOrderMap.get(order.id) !== currentSig) {
                const prevSig = knownOrderMap.get(order.id);
                // Check if this change is an incoming stale revert of a recent local status update
                const recent = recentOrderStatusUpdates.get(order.id);
                if (recent && order.status !== recent.status && (Date.now() - recent.timestamp < 30000)) {
                    continue;
                }
                hasOrderChanges = true;
                knownOrderMap.set(order.id, currentSig);

                // If status itself changed, trigger status update notification & KPI refresh
                if (!prevSig || !prevSig.startsWith(order.status + '|')) {
                    handleRealtimeStatusUpdate({ orderId: order.id, status: order.status });
                }

                // If currently open in drawer, update drawer dispatch card immediately!
                if (currentDrawerOrderId === order.id) {
                    updateDrawerDispatchCard(order);
                }
            }
        }

        // Keep UI updated only when view needs it or real changes occurred
        if (hasOrderChanges) {
            if (activeView === 'dashboard') {
                renderRecentOrdersTable(orders);
                updateKpiCountersFromCache();
            } else if (activeView === 'orders') {
                if (typeof filterOrders === 'function') filterOrders();
                else renderOrdersTable(orders);
            }
            if (currentDrawerOrderId) {
                const currentOrder = ordersCache.find(x => x.id === currentDrawerOrderId);
                if (currentOrder) updateDrawerDispatchCard(currentOrder);
            }
        }

        updateConnectionStatus(true, 'Live');
    } catch (err) {
        console.warn('[Admin Live Sync Note]:', err.message);
    }
}

const ORDER_POLL_REALTIME_MS = 45000; // 45s safety-net when Realtime/WS is active (saves 96% Vercel Fluid CPU)
const ORDER_POLL_FALLBACK_MS = 8000;  // 8s when Realtime & WS are both unavailable
const ORDER_POLL_HIDDEN_MS = 120000;  // 120s fallback when hidden (paused completely if Realtime active)

let adminSupabaseClient = null;
let adminSupabaseChannel = null;
let adminSupabaseSubscribed = false;
let wsConsecutiveFailures = 0;
let wsUnavailableOnHost = false;

function isLocalWebSocketHost() {
    const h = (typeof location !== 'undefined' && location.hostname) ? location.hostname : '';
    return /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)$/i.test(h);
}

function scheduleNextOrderPoll() {
    if (liveOrderPollInterval) clearTimeout(liveOrderPollInterval);
    const hasRealtime = Boolean((realtimeWs && realtimeWs.readyState === WebSocket.OPEN) || adminSupabaseSubscribed);
    const isHidden = (typeof document !== 'undefined' && document.hidden);
    if (isHidden && hasRealtime) {
        return; // Pause polling completely while hidden; visibilitychange triggers instant sync on return
    }
    const delay = isHidden ? ORDER_POLL_HIDDEN_MS : (hasRealtime ? ORDER_POLL_REALTIME_MS : ORDER_POLL_FALLBACK_MS);
    liveOrderPollInterval = setTimeout(async () => {
        await syncOrdersLive();
        scheduleNextOrderPoll();
    }, delay);
}

function startLiveOrderPolling() {
    if (liveOrderPollInterval) clearTimeout(liveOrderPollInterval);
    syncOrdersLive();
    scheduleNextOrderPoll();
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && adminToken) {
            syncOrdersLive();
            scheduleNextOrderPoll();
        }
    });
}

async function initSupabaseRealtime() {
    try {
        if (typeof window === 'undefined') return;
        // Do not tear down an already healthy or connecting Supabase Realtime channel!
        if (adminSupabaseChannel && (adminSupabaseChannel.state === 'joined' || adminSupabaseChannel.state === 'joining')) {
            return;
        }
        const createClientFn = window.supabase?.createClient || (typeof supabase !== 'undefined' ? supabase.createClient : null);
        if (!createClientFn) return;

        let cfg = window.__REALTIME_CONFIG__;
        if (!cfg) {
            const res = await fetch('/api/realtime/config');
            if (res.ok) {
                cfg = await res.json();
                window.__REALTIME_CONFIG__ = cfg;
            }
        }
        if (!cfg?.supabaseUrl || !cfg?.supabaseAnonKey) return;

        if (adminSupabaseChannel) {
            try { adminSupabaseChannel.unsubscribe(); } catch (e) { }
            adminSupabaseChannel = null;
        }

        if (!adminSupabaseClient) {
            adminSupabaseClient = createClientFn(cfg.supabaseUrl, cfg.supabaseAnonKey, {
                realtime: {
                    params: {
                        eventsPerSecond: 10
                    }
                }
            });
        }

        adminSupabaseChannel = adminSupabaseClient.channel('lpuquick_global_realtime');

        const events = [
            'NEW_ORDER', 'ORDER_STATUS_UPDATE', 'INVENTORY_UPDATE', 'CATALOG_UPDATE',
            'CLIENT_LOCK_UPDATE', 'USER_BLOCKED', 'USER_UNBLOCKED', 'ORDER_CLAIMED',
            'TRANSFER_REQUESTED', 'TRANSFER_RESOLVED', 'ORDER_EDITED',
            'ADVERTISEMENTS_UPDATED', 'DUTY_STATUS_CHANGED', 'HOSTEL_STATUS_CHANGED',
            'ORDER_DELETED', 'FOOD_ORDER_PLACED', 'FOOD_STATUS_UPDATE',
            'FOOD_ORDER_REJECTED', 'FOOD_PENDING_ASSIGNMENT', 'COOK_AVAILABILITY_CHANGED'
        ];

        events.forEach(ev => {
            adminSupabaseChannel.on('broadcast', { event: ev }, (payload) => {
                const data = payload?.payload;
                if (data) {
                    handleAdminRealtimePacket(data);
                }
            });
        });

        // Authenticated order hydration happens exclusively via Broadcast wakeups + /api/orders/admin/all (zero anon postgres_changes)

        adminSupabaseChannel.subscribe((status) => {
            console.log(`[Admin Supabase Realtime] Status: ${status}`);
            if (status === 'SUBSCRIBED') {
                adminSupabaseSubscribed = true;
                updateConnectionStatus(true, 'Live (Cloud)');
                scheduleNextOrderPoll();
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                adminSupabaseSubscribed = false;
                scheduleNextOrderPoll();
            }
        });
    } catch (err) {
        console.warn('[Admin Supabase Init Note]:', err.message);
    }
}

function handleRealtimeOrderClaimed(data) {
    let o = ordersCache.find(x => x.id === data.orderId);
    if (o) {
        o.rider_name = data.adminName;
        o.delivery_assignment = {
            assigned_to: data.adminId,
            assigned_to_name: data.adminName,
            name: data.adminName,
            claimed_at: data.claimedAt,
            is_claimed: true,
            transfer: null
        };
        if (typeof getOrderSignature === 'function') {
            knownOrderMap.set(data.orderId, getOrderSignature(o));
        }
    } else {
        o = {
            id: data.orderId,
            rider_name: data.adminName,
            delivery_assignment: {
                assigned_to: data.adminId,
                assigned_to_name: data.adminName,
                name: data.adminName,
                claimed_at: data.claimedAt,
                is_claimed: true,
                transfer: null
            }
        };
        ordersCache.unshift(o);
        if (typeof getOrderSignature === 'function') {
            knownOrderMap.set(data.orderId, getOrderSignature(o));
        }
    }
    if (data.adminId !== currentAdminProfile?.id) {
        showToast(`🛵 ${data.adminName} accepted Order #${(data.orderId || '').replace('order_', '').slice(0, 8)}`, 'info');
    }
    filterOrders();
    if (currentDrawerOrderId === data.orderId) {
        updateDrawerDispatchCard(o);
    }
    // Trigger immediate server sync to ensure all admins see fresh delivery data
    syncOrdersLive();
    if (activeView === 'delivery' || activeView === 'earnings') {
        loadDeliveryEarnings();
    }
}

async function handleRealtimeTransferRequested(data) {
    if (!data || !data.orderId) return;
    let payload = { ...data };
    if (!payload.fromName && adminToken) {
        try {
            const detRes = await fetchWithTimeout(`/api/orders/admin/detail/${encodeURIComponent(data.orderId)}`, { headers: getAuthHeaders() }, 5000);
            if (detRes.ok) {
                const det = await detRes.json();
                const tr = det?.order?.delivery_assignment?.transfer;
                if (tr) {
                    payload = { ...payload, fromId: tr.from_id, fromName: tr.from_name, toId: tr.to_id, toName: tr.to_name, reason: tr.reason };
                }
            }
        } catch (e) { }
    }
    const o = ordersCache.find(x => x.id === payload.orderId);
    if (o && payload.fromName) {
        if (!o.delivery_assignment) o.delivery_assignment = {};
        o.delivery_assignment.transfer = {
            from_id: payload.fromId,
            from_name: payload.fromName,
            to_id: payload.toId,
            to_name: payload.toName,
            reason: payload.reason,
            status: 'PENDING'
        };
    }
    if (payload.toId === currentAdminProfile?.id && payload.fromName) {
        showIncomingTransferAlert(payload);
    }
    filterOrders();
    if (currentDrawerOrderId === payload.orderId) openOrderDrawer(payload.orderId);
}

function handleRealtimeTransferResolved(data) {
    if (!data || !data.orderId) return;
    const o = ordersCache.find(x => x.id === data.orderId);
    if (o && data.toName) {
        if (data.accepted) {
            o.rider_name = data.toName;
            o.delivery_assignment = {
                assigned_to: data.toId,
                assigned_to_name: data.toName,
                is_claimed: true,
                transfer: null
            };
        } else if (o.delivery_assignment) {
            o.delivery_assignment.transfer = null;
        }
        if (typeof getOrderSignature === 'function') {
            knownOrderMap.set(data.orderId, getOrderSignature(o));
        }
    }
    const shortId = (data.orderId || '').replace('order_', '').slice(0, 8).toUpperCase();
    const msg = data.toName
        ? `Order #${shortId} transfer ${data.accepted ? 'accepted by ' + data.toName : 'declined'}`
        : `Order #${shortId} transfer status updated`;
    showToast(msg, data.accepted ? 'success' : 'warning');
    filterOrders();
    if (currentDrawerOrderId === data.orderId) openOrderDrawer(data.orderId);
    if (data.accepted || !data.toName) {
        syncOrdersLive();
    }
    if (activeView === 'delivery' || activeView === 'earnings') {
        loadDeliveryEarnings();
    }
}

function handleRealtimeOrderEdited(data) {
    if (!data || !data.orderId) return;
    const idx = ordersCache.findIndex(o => o.id === data.orderId);
    if (idx >= 0 && data.order) {
        ordersCache[idx] = { ...ordersCache[idx], ...data.order };
    } else if (!data.order && typeof syncOrdersLive === 'function') {
        syncOrdersLive();
    }
    if (currentDrawerOrderId === data.orderId) {
        viewOrderDetails(currentDrawerOrderId);
    }
    filterOrders();
    loadInventory();
    showToast(data.message || `Order #${data.orderId.replace('order_', '').toUpperCase()} was updated by dark store.`, 'info');
}

const recentAdminProcessedPackets = new Map(); // sig -> timestamp

function handleAdminRealtimePacket(data) {
    if (!data || !data.type) return;

    // Fast deduplication guard across dual transports (WebSocket + Supabase Broadcast)
    const sig = `${data.type}:${data.orderId || data.order?.id || data.productId || ''}:${data.status || (data.stock_left !== undefined ? data.stock_left : '')}:${data.product?.version || data.action || data.timestamp || ''}`;
    const now = Date.now();
    const lastSeen = recentAdminProcessedPackets.get(sig);
    if (lastSeen && (now - lastSeen < 1200)) {
        return; // Skip duplicate packet already processed
    }
    recentAdminProcessedPackets.set(sig, now);
    if (recentAdminProcessedPackets.size > 200) {
        for (const [k, ts] of recentAdminProcessedPackets.entries()) {
            if (now - ts > 10000) recentAdminProcessedPackets.delete(k);
        }
    }

    if (activeView === 'payment-management' && (data.type === 'NEW_ORDER' || data.type === 'ORDER_STATUS_UPDATE' || data.type === 'PAYMENT_UPDATE')) {
        if (typeof loadPaymentManagementView === 'function') {
            loadPaymentManagementView(currentPaymentsPage);
        }
    }

    if (data.type === 'NEW_ORDER' && data.order) {
        if (isRecentlyDeletedOrder(data.order.id)) return;
        if (typeof getOrderSignature === 'function') {
            knownOrderMap.set(data.order.id, getOrderSignature(data.order));
        } else {
            knownOrderMap.set(data.order.id, data.order.status);
        }
        handleRealtimeNewOrder(data.order);
    } else if (data.type === 'ORDER_STATUS_UPDATE') {
        if (data.orderId && isRecentlyDeletedOrder(data.orderId)) return;
        if (data.orderId && data.status) {
            // Guard: If this is an incoming stale revert for an order we recently updated locally, ignore
            const recent = recentOrderStatusUpdates.get(data.orderId) || recentOrderStatusUpdates.get(normalizeSyncOrderId(data.orderId));
            if (recent && data.status !== recent.status && (now - recent.timestamp < 30000)) {
                return;
            }
            const cachedOrder = ordersCache.find(x => x.id === data.orderId);
            if (cachedOrder) {
                cachedOrder.status = data.status;
                if (data.payment_status) cachedOrder.payment_status = data.payment_status;
                if (data.payment_method) cachedOrder.payment_method = data.payment_method;
                if (typeof getOrderSignature === 'function') {
                    knownOrderMap.set(data.orderId, getOrderSignature(cachedOrder));
                }
                persistOrdersCacheToStorage();
            } else {
                knownOrderMap.set(data.orderId, data.status);
            }
        }
        handleRealtimeStatusUpdate(data);
    } else if (data.type === 'INVENTORY_UPDATE') {
        handleRealtimeInventoryUpdate(data);
    } else if (data.type === 'CATALOG_UPDATE') {
        handleRealtimeCatalogUpdate(data);
    } else if (data.type === 'ORDER_CLAIMED') {
        handleRealtimeOrderClaimed(data);
    } else if (data.type === 'TRANSFER_REQUESTED') {
        handleRealtimeTransferRequested(data);
    } else if (data.type === 'TRANSFER_RESOLVED') {
        handleRealtimeTransferResolved(data);
    } else if (data.type === 'ORDER_EDITED') {
        handleRealtimeOrderEdited(data);
    } else if (data.type === 'CLIENT_LOCK_UPDATE' && data.availability) {
        const updatedHostel = data.availability.target_hostel || 'ALL';
        const isOwner = typeof isPlatformOwner === 'function' ? isPlatformOwner(currentAdminProfile) : Boolean(currentAdminProfile?.is_owner);
        const myHostels = getAdminAssignedHostels();
        if (data.all_hostel_locks && typeof renderLockHostelOverview === 'function') {
            renderLockHostelOverview(data.all_hostel_locks);
        }
        if (typeof updateClientLockUI === 'function') {
            const currentActive = typeof getActiveLockHostel === 'function' ? getActiveLockHostel() : 'ALL';
            if (updatedHostel === 'ALL' || updatedHostel === currentActive) {
                updateClientLockUI(data.availability, updatedHostel);
            }
        }
        if (typeof loadClientLockState === 'function') {
            loadClientLockState();
        }
        const canSeeToast = isOwner || myHostels.length === 0 || updatedHostel === 'ALL' || myHostels.some(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === String(updatedHostel).toUpperCase().replace(/[^A-Z0-9]/g, ''));
        if (canSeeToast) {
            showToast(`Store availability updated for ${escapeHtml(updatedHostel)}: ${escapeHtml(data.availability.lock_status || (data.availability.is_locked ? 'LOCKED' : 'AVAILABLE'))}`, 'info');
        }
    } else if (data.type === 'USER_BLOCKED') {
        if (data.userId) {
            showToast(`User ${escapeHtml(data.userId)} blocked (${escapeHtml(data.reason || 'policy')})`, 'warning');
        }
        if (activeView === 'customers') loadCustomers();
        if (activeView === 'blacklist') loadBlacklistData();
    } else if (data.type === 'ADVERTISEMENTS_UPDATED') {
        handleRealtimeAdvertisementsUpdated(data);
    } else if (data.type === 'HOSTEL_STATUS_CHANGED') {
        if (typeof loadHostels === 'function') {
            loadHostels();
        }
    } else if (data.type === 'ORDER_DELETED') {
        if (data.orderId) {
            markOrderDeletedLocally(data.orderId);
            if (typeof updateDailyRevenue === 'function') updateDailyRevenue();
            if (typeof filterOrders === 'function') filterOrders();
            if (typeof updateKpiCountersFromCache === 'function') updateKpiCountersFromCache();
            if (activeView === 'dashboard' && typeof renderRecentOrdersTable === 'function') {
                renderRecentOrdersTable(ordersCache);
            }
            if (typeof renderFoodOrdersAdmin === 'function' && typeof foodOrdersCache !== 'undefined') {
                renderFoodOrdersAdmin(foodOrdersCache);
            }
        }
    } else if (data.type === 'CONNECTED') {
        console.log('[Admin WS] Server confirmed connection:', data.message);
    } else if (
        data.type === 'food_order_placed' || data.type === 'FOOD_ORDER_PLACED' ||
        data.type === 'food_order_status_update' || data.type === 'FOOD_STATUS_UPDATE' ||
        data.type === 'food_order_rejected' || data.type === 'FOOD_ORDER_REJECTED' ||
        data.type === 'FOOD_PENDING_ASSIGNMENT' || data.type === 'COOK_AVAILABILITY_CHANGED'
    ) {
        if (data.type === 'food_order_rejected' || data.type === 'FOOD_ORDER_REJECTED') {
            showToast(data.message || `Chef rejected Order #${data.orderId || ''}! Please reassign immediately.`, 'warning');
        } else if (data.type === 'FOOD_PENDING_ASSIGNMENT') {
            showToast(data.message || `Order #${data.orderId || ''} is Pending Cook Assignment!`, 'warning');
        }
        if (typeof loadDashboardFoodQueue === 'function') loadDashboardFoodQueue();
        if (activeView === 'food-dept' && typeof loadFoodDeptAdmin === 'function') {
            loadFoodDeptAdmin();
        }
        if (typeof syncOrdersLive === 'function') syncOrdersLive();
        return;
    }

    if (data.type === 'NEW_ORDER' || data.type === 'ORDER_STATUS_UPDATE') {
        if (typeof isFoodDeptAdmin === 'function' && isFoodDeptAdmin() && typeof loadDashboardFoodQueue === 'function') {
            loadDashboardFoodQueue();
        }
        if (activeView === 'food-dept' && typeof loadFoodDeptAdmin === 'function') {
            loadFoodDeptAdmin();
        }
    }
}

function initRealtimeWebSocket() {
    // Start adaptive live poller (safety-net 45s when Cloud Realtime is up, 8s fallback if offline)
    if (!liveOrderPollInterval) {
        startLiveOrderPolling();
    }

    // Start Supabase Cloud Realtime Channel once cleanly for multi-dashboard cross-device live updates
    initSupabaseRealtime();

    // Skip native /ws/admin attempts on serverless hosts (e.g. Vercel) to prevent infinite reconnect storms
    if (!isLocalWebSocketHost() || wsUnavailableOnHost) {
        updateConnectionStatus(true, adminSupabaseSubscribed ? 'Live (Cloud)' : 'Live');
        return;
    }

    // If a connection is already open or in progress, do not open a duplicate!
    if (realtimeWs && (realtimeWs.readyState === WebSocket.OPEN || realtimeWs.readyState === WebSocket.CONNECTING)) {
        return;
    }

    if (wsReconnectTimer) {
        clearTimeout(wsReconnectTimer);
        wsReconnectTimer = null;
    }

    if (wsPingInterval) {
        clearInterval(wsPingInterval);
        wsPingInterval = null;
    }

    if (realtimeWs) {
        try { realtimeWs.close(); } catch (e) { }
        realtimeWs = null;
    }

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${location.host}/ws/admin?token=${encodeURIComponent(adminToken)}`;

    try {
        let opened = false;
        realtimeWs = new WebSocket(wsUrl);

        realtimeWs.onopen = () => {
            opened = true;
            wsConsecutiveFailures = 0;
            console.log('[Admin WS] ✅ Connected to live orders stream.');
            wsReconnectAttempts = 0;
            if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
            updateConnectionStatus(true, 'Live (WS)');
            scheduleNextOrderPoll();

            // Start heartbeat ping every 20s to keep connection alive
            wsPingInterval = setInterval(() => {
                if (realtimeWs && realtimeWs.readyState === WebSocket.OPEN) {
                    realtimeWs.send(JSON.stringify({ type: 'PING' }));
                }
            }, 20000);
        };

        realtimeWs.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                handleAdminRealtimePacket(data);
            } catch (err) {
                console.error('[Admin WS Parse Error]:', err);
            }
        };

        realtimeWs.onclose = () => {
            realtimeWs = null;
            if (wsPingInterval) { clearInterval(wsPingInterval); wsPingInterval = null; }
            if (!opened) {
                wsConsecutiveFailures++;
                if (wsConsecutiveFailures >= 2) {
                    wsUnavailableOnHost = true;
                }
            }

            // WebSocket unavailable — Cloud Realtime + Adaptive Poller handle live updates
            updateConnectionStatus(true, adminSupabaseSubscribed ? 'Live (Cloud)' : 'Live');
            scheduleNextOrderPoll();

            if (adminToken && !wsReconnectTimer && !wsUnavailableOnHost) {
                const delay = Math.min(2000 * Math.max(1, wsReconnectAttempts), 15000);
                wsReconnectAttempts = (wsReconnectAttempts + 1) % 20;
                wsReconnectTimer = setTimeout(() => {
                    wsReconnectTimer = null;
                    initRealtimeWebSocket();
                }, delay);
            }
        };

        realtimeWs.onerror = (err) => {
            try { realtimeWs.close(); } catch (e) { }
        };
    } catch (e) {
        updateConnectionStatus(true, 'Live');
    }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', () => {
        console.log('[Admin Network] 🌐 Reconnected to internet. Re-syncing live state...');
        showToast('🌐 Network reconnected! Syncing live data...', 'info');
        initRealtimeWebSocket();
        initSupabaseRealtime();
        syncOrdersLive();
        if (typeof loadInventory === 'function') loadInventory(true);
        if (typeof loadProducts === 'function') loadProducts(true);
    });

    window.addEventListener('offline', () => {
        console.warn('[Admin Network] ⚠️ Connection dropped.');
        updateConnectionStatus(false, 'Offline (Reconnecting...)');
        showToast('⚠️ Network connection lost. Reconnecting...', 'warning');
    });
}

// Handle real-time catalog update from another admin or tab
function handleRealtimeCatalogUpdate(data) {
    if (!data || !data.productId) return;
    if (data.action === 'delete') {
        productsCache = productsCache.filter(x => x.id !== data.productId);
        try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
    } else if (data.product && data.product.id) {
        const currentFilter = (typeof getActiveAdminHostelFilter === 'function')
            ? getActiveAdminHostelFilter(activeView === 'inventory' ? 'inventory' : 'products')
            : null;
        const idx = productsCache.findIndex(x => x.id === data.product.id);
        if (idx >= 0) {
            const existingCached = productsCache[idx];
            const normFilter = currentFilter ? String(currentFilter).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
            const normEvHostel = data.hostel_id ? String(data.hostel_id).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
            const sameHostelStock = !normEvHostel || normEvHostel === 'ALL' || !normFilter || normFilter === 'ALL' || normEvHostel === normFilter;
            productsCache[idx] = {
                ...existingCached,
                name: data.product.name ?? existingCached.name,
                category: data.product.category ?? existingCached.category,
                subcategory: data.product.subcategory ?? existingCached.subcategory,
                price: data.product.price !== undefined ? data.product.price : existingCached.price,
                mrp: data.product.mrp !== undefined ? data.product.mrp : existingCached.mrp,
                description: data.product.description ?? existingCached.description,
                size: data.product.size ?? existingCached.size,
                image_url: data.product.image_url || existingCached.image_url,
                version: data.product.version || existingCached.version,
                updated_at: data.product.updated_at || existingCached.updated_at,
                ...(sameHostelStock && data.product.stock_left !== undefined ? {
                    stock_left: data.product.stock_left,
                    in_stock: data.product.in_stock
                } : {})
            };
            try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
        }
    }

    // Warn if the admin currently has this exact product open in the Edit modal
    const modalEl = document.getElementById('product-modal');
    const editingId = document.getElementById('form-product-id')?.value;
    if (modalEl && !modalEl.classList.contains('hidden') && editingId === data.productId && !window.__isSavingProduct) {
        if (typeof showToast === 'function') {
            showToast('Notice: This product was just updated by another admin. Save will check for conflicts.', 'warning');
        }
    }

    if (typeof loadProducts === 'function') loadProducts(true);
    if (typeof loadInventory === 'function') loadInventory(true);
}

// Handle real-time inventory update
function handleRealtimeInventoryUpdate(data) {
    if (!data) return;
    const { productId, stock_left, in_stock, hostel_id } = data;

    // Strict Dark-Store Hostel Isolation: Only update in-memory cache if viewing matching hostel (or ALL)
    const currentFilter = (typeof getActiveAdminHostelFilter === 'function')
        ? getActiveAdminHostelFilter(activeView === 'inventory' ? 'inventory' : 'products')
        : null;

    if (hostel_id && currentFilter && String(currentFilter).toUpperCase() !== 'ALL') {
        const normEvent = String(hostel_id).toLowerCase().replace(/[^a-z0-9]/g, '');
        const normFilter = String(currentFilter).toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normEvent !== normFilter) {
            // Event is for a different hostel dark-store; do not overwrite current view
            return;
        }
    }

    // Record as confirmed realtime server state (only supersedes fetches older than now)
    registerRecentStockUpdate(productId, stock_left, in_stock, hostel_id, {
        pending: false,
        confirmedAt: Date.now(),
        stock_updated_at: data.timestamp || null
    });

    // Update products cache in-place
    const p = productsCache.find(x => x.id === productId);
    if (p) {
        p.stock_left = stock_left;
        p.in_stock = in_stock;
        if (data.timestamp) p.stock_updated_at = data.timestamp;
        try { localStorage.setItem('lpuquick_admin_products_cache', JSON.stringify(productsCache)); } catch (e) { }
    } else {
        if (typeof loadProducts === 'function') loadProducts(true);
        if (typeof loadInventory === 'function') loadInventory(true);
    }

    // Surgically recalculate total stock KPI without full network reload
    const elTotalStock = document.getElementById('dash-total-stock');
    if (elTotalStock && productsCache.length > 0) {
        const sumStock = productsCache.reduce((s, x) => s + (Number(x.stock_left) || 0), 0);
        elTotalStock.textContent = sumStock;
    }

    // Refresh current view in-place
    if (activeView === 'inventory') filterInventory();
    else if (activeView === 'products') filterProducts();
}

// Handle Incoming Order in Real-Time (Strict Single Alert Deduplication)
async function handleRealtimeNewOrder(order) {
    if (!order || !order.id) return;

    // Strict Dark-Store Hostel Isolation: Store Managers ONLY receive orders for their assigned hostel(s)
    const isOwner = isPlatformOwner(currentAdminProfile);
    if (!isOwner) {
        const myHostels = (currentAdminProfile?.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
            ? currentAdminProfile.assigned_hostels
            : (currentAdminProfile?.assigned_hostel_id ? [currentAdminProfile.assigned_hostel_id] : []);
        if (myHostels.length > 0) {
            const orderHostel = order.hostel_id || (order.delivery_address && (order.delivery_address.match(/\[(BH|GH)[-\s]?(\d+)\]/i) || order.delivery_address.match(/(BH|GH)[-\s]?(\d+)/i))?.[0]) || 'BH-13';
            const normOrder = String(orderHostel).toUpperCase().replace(/[^A-Z0-9]/g, '');
            const allowedSet = new Set(myHostels.map(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '')));
            if (!allowedSet.has(normOrder)) {
                // This order belongs to a different hostel store! Do not show to this store manager!
                return;
            }
        }
    }

    // Hydrate full order details via authenticated admin API when realtime event carries non-PII summary
    if (order.total === undefined && !order.delivery_address && !order.items) {
        try {
            const detRes = await fetchWithTimeout(`/api/orders/admin/detail/${encodeURIComponent(order.id)}`, {
                headers: {
                    'Authorization': `Bearer ${adminToken}`,
                    'x-admin-token': adminToken
                }
            }, 6000);
            if (!detRes.ok) return;
            const detData = await detRes.json();
            if (detData && detData.order) {
                order = detData.order;
            } else if (detData && detData.id) {
                order = detData;
            }
        } catch (hydrationErr) {
            return;
        }
    }

    // 🛡️ DEDUPLICATION GUARD: Prevent duplicate toasts/sounds for the same order
    if (processedOrderNotificationIds.has(order.id)) {
        console.log(`[Admin WS] Skipping duplicate notification for order: ${order.id}`);
        return;
    }
    processedOrderNotificationIds.add(order.id);
    setTimeout(() => {
        processedOrderNotificationIds.delete(order.id);
    }, 30000);

    // 1. Play Synthesized Chime Audio (Single Trigger)
    playCampusChime();

    // 2. Show Animated Toast Notification
    showOrderToast(order);

    // 2b. Record Admin Order Notification in History & Native Browser Push
    recordAdminOrderNotification(order);

    // 3. Prepend to local orders cache
    ordersCache = ordersCache.filter(o => o.id !== order.id);
    ordersCache.unshift(order);

    // 4. Update KPI Metrics Dynamically
    const totalOrdersEl = document.getElementById('dash-total-orders');
    const pendingOrdersEl = document.getElementById('dash-pending-orders');
    const badgeEl = document.getElementById('nav-pending-badge');

    if (totalOrdersEl) {
        const cur = parseInt(totalOrdersEl.textContent, 10);
        totalOrdersEl.textContent = isNaN(cur) ? 1 : cur + 1;
    }
    if (pendingOrdersEl) {
        const cur = parseInt(pendingOrdersEl.textContent, 10);
        const pCount = (isNaN(cur) ? 0 : cur) + 1;
        pendingOrdersEl.textContent = pCount;
        updatePendingOrdersBadge(pCount);
    }

    // 4b. Update daily revenue for new order
    updateDailyRevenue();

    // 5. Update Current View
    if (activeView === 'dashboard') {
        const tbody = document.getElementById('dash-recent-orders-tbody');
        if (tbody) {
            const safeOrderId = escapeJsArg(order.id);
            const rowHtml = `
                <tr class="hover:bg-[#f7fafd] transition-colors cursor-pointer row-new-highlight" onclick="openOrderDrawer('${safeOrderId}')" id="order-row-${escapeHtml(order.id)}">
                    <td class="p-3.5 font-bold font-mono text-[#181c1f]">#${escapeHtml((order.id || '').replace('order_', '').toUpperCase())}</td>
                    <td class="p-3.5 font-medium text-[#181c1f]">${escapeHtml(formatCustomerDisplayName(order))}</td>
                    <td class="p-3.5 text-[#5c5f60] truncate max-w-[150px]">${escapeHtml(order.item_summary || 'Campus items')}</td>
                    <td class="p-3.5 font-bold text-[#137333]">₹${Number(order.total || 0)}</td>
                    <td class="p-3.5 text-[#5c5f60]">${escapeHtml(order.payment_method || 'COD')}</td>
                    <td class="p-3.5">${getStatusPill(order.status)}</td>
                    <td class="p-3.5">
                        <button onclick="event.stopPropagation(); openOrderDrawer('${safeOrderId}')" class="text-xs font-semibold text-[#3c4043] hover:underline">View</button>
                    </td>
                </tr>
            `;
            // Prepend new row
            const existingContent = tbody.innerHTML || '';
            if (existingContent.includes('No orders found') || existingContent.includes('Loading')) {
                tbody.innerHTML = rowHtml;
            } else if (typeof tbody.insertAdjacentHTML === 'function') {
                tbody.insertAdjacentHTML('afterbegin', rowHtml);
            } else {
                tbody.innerHTML = rowHtml + existingContent;
            }
        }
    } else if (activeView === 'orders') {
        filterOrders();
        const targetRow = document.getElementById(`order-row-${order.id}`);
        if (targetRow) targetRow.classList.add('row-new-highlight');
    }
}

// Handle Real-Time Status Update
function handleRealtimeStatusUpdate(data) {
    const { orderId, status } = data;
    if (isRecentlyDeletedOrder(orderId)) return;
    const o = ordersCache.find(x => x.id === orderId);
    if (o) {
        o.status = status;
        if (data.payment_status) o.payment_status = data.payment_status;
        if (data.payment_method) o.payment_method = data.payment_method;
        if (typeof getOrderSignature === 'function') {
            knownOrderMap.set(orderId, getOrderSignature(o));
        }
        persistOrdersCacheToStorage();
    }

    // Update both dashboard table and orders queue table
    const pills = document.querySelectorAll(`[data-status-pill-id="${orderId}"], #order-status-pill-${orderId}, #dash-status-pill-${orderId}`);
    pills.forEach(p => { p.innerHTML = getStatusPill(status); });

    if (currentDrawerOrderId === orderId) {
        const select = document.getElementById('drawer-status-select');
        if (select) select.value = status;
        if (o) updateDrawerDispatchCard(o);
    }

    // Refresh KPI metrics in-place without jarring page reloads
    const pendingOrdersEl = document.getElementById('dash-pending-orders');
    const badgeEl = document.getElementById('nav-pending-badge');
    const pCount = ordersCache.filter(x => ['Order Placed', 'Preparing', 'Out for Delivery', 'pending', 'confirmed', 'accepted'].includes(x.status)).length;
    if (pendingOrdersEl) pendingOrdersEl.textContent = pCount;
    if (badgeEl) {
        badgeEl.textContent = pCount;
        if (pCount > 0) badgeEl.classList.remove('hidden');
        else badgeEl.classList.add('hidden');
    }
    updateDailyRevenue();

    if (activeView === 'orders') {
        filterOrders();
    }
    if (activeView === 'delivery' || activeView === 'earnings') {
        loadDeliveryEarnings();
    }
}

// Show Real-Time Toast (Single Toast per Order)
function showOrderToast(order) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const safeOrderDomId = String(order.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const toastId = `toast-order-${safeOrderDomId}`;
    if (document.getElementById(toastId)) {
        return; // Toast for this order is already active
    }

    const orderNumber = String(order.id || '').replace('order_', '').toUpperCase();
    const safeTotal = Number(order.total || 0);
    const displayTotal = Number.isFinite(safeTotal) ? safeTotal.toFixed(2).replace(/\.00$/, '') : '0';

    const toastHtml = `
        <div id="${toastId}" class="toast-card p-4 flex flex-col gap-2">
            <div class="flex items-center justify-between">
                <span class="flex items-center gap-1.5 text-xs font-extrabold text-[#10B981]">
                    <span class="w-2.5 h-2.5 rounded-full bg-[#10B981] animate-ping"></span>
                    ⚡ NEW CAMPUS ORDER!
                </span>
                <span class="text-[11px] font-mono font-bold text-[#5c5f60]">#${escapeHtml(orderNumber)}</span>
            </div>
            <div class="text-xs text-[#181c1f]">
                <div class="flex justify-between items-center">
                    <span class="font-bold text-sm text-[#181c1f]">${escapeHtml(order.customer_name || 'Customer')}</span>
                    <span class="font-black text-sm text-[#137333]">₹${displayTotal}</span>
                </div>
                <p class="text-[11px] text-[#5c5f60] mt-0.5">📍 ${escapeHtml(order.delivery_address || 'Not provided')}</p>
                <p class="text-[10px] text-[#74777a] italic mt-1 truncate">🛍️ ${escapeHtml(order.item_summary || 'Campus essentials')}</p>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-[#DADCE0] mt-1">
                <button onclick="openOrderDrawer('${escapeJsArg(order.id)}'); dismissToast('${escapeJsArg(toastId)}')" class="text-xs bg-[#3c4043] hover:bg-[#262a2d] text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all active:scale-95 shadow-sm">
                    <span class="material-symbols-outlined text-[14px]">visibility</span>
                    <span>Manage Order</span>
                </button>
                <button onclick="dismissToast('${escapeJsArg(toastId)}')" class="text-xs font-semibold text-[#74777a] hover:text-[#181c1f] px-2 py-1">
                    Dismiss
                </button>
            </div>
        </div>
    `;

    container.insertAdjacentHTML('beforeend', toastHtml);
    const toastEl = document.getElementById(toastId);

    // Trigger smooth enter animation
    setTimeout(() => {
        if (toastEl) toastEl.classList.add('show');
    }, 20);

    // Auto-dismiss after 9 seconds
    setTimeout(() => {
        dismissToast(toastId);
    }, 9000);
}

function dismissToast(toastId) {
    const toastEl = document.getElementById(toastId);
    if (!toastEl) return;
    toastEl.classList.remove('show');
    toastEl.classList.add('hide');
    setTimeout(() => {
        toastEl.remove();
    }, 400);
}

// ============================================================
// ADMIN INSTANT ORDER NOTIFICATIONS & HISTORY
// ============================================================
function getStoredAdminNotifications() {
    try {
        const raw = localStorage.getItem('lpuquick_admin_notifications');
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        return [];
    }
}

function saveStoredAdminNotifications(list) {
    try {
        localStorage.setItem('lpuquick_admin_notifications', JSON.stringify(list.slice(0, 50)));
    } catch (e) {}
}

function recordAdminOrderNotification(order) {
    if (!order || !order.id) return;
    const notifs = getStoredAdminNotifications();
    const orderNumber = (order.id || '').replace('order_', '').toUpperCase();
    const orderHostel = order.hostel_id || (order.delivery_address && (order.delivery_address.match(/\[(BH|GH)[-\s]?(\d+)\]/i) || order.delivery_address.match(/(BH|GH)[-\s]?(\d+)/i))?.[0]) || 'Campus';
    const roomMatch = order.delivery_address ? (order.delivery_address.match(/Room\s*([a-zA-Z0-9\-]+)/i) || order.delivery_address.match(/Flat\s*([a-zA-Z0-9\-]+)/i)) : null;
    const roomNumber = roomMatch ? roomMatch[1] : '';

    const newNotif = {
        id: `notif_${order.id}`,
        order_id: order.id,
        order_number: orderNumber,
        customer_name: order.customer_name || 'Student',
        customer_phone: order.customer_phone || '',
        hostel: orderHostel,
        room: roomNumber,
        total: order.total || 0,
        item_summary: order.item_summary || (Array.isArray(order.items) ? order.items.map(i => `${i.name} (x${i.quantity})`).join(', ') : 'Campus items'),
        timestamp: Date.now(),
        read: false
    };

    // Prepend without duplicate order IDs
    const filtered = notifs.filter(n => n.order_id !== order.id);
    filtered.unshift(newNotif);
    saveStoredAdminNotifications(filtered);

    // Update UI badge and panel
    updateAdminNotificationsUI();

    // Trigger Native Browser Web Notification if permission granted
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
            const notifTitle = `⚡ New Order #${orderNumber} (₹${order.total})`;
            const notifBody = `${order.customer_name || 'Student'} • ${orderHostel} ${roomNumber ? 'Rm ' + roomNumber : ''}\n${newNotif.item_summary}`;
            const n = new Notification(notifTitle, {
                body: notifBody,
                icon: '/img/logo.png',
                badge: '/img/logo.png',
                tag: order.id,
                renotify: true
            });
            n.onclick = () => {
                window.focus();
                switchView('orders');
                openOrderDrawer(order.id);
                n.close();
            };
        } catch (nErr) {
            console.warn('[Native Browser Notif Warning]:', nErr.message);
        }
    }
}

function updateAdminNotificationsUI() {
    const notifs = getStoredAdminNotifications();
    const unreadCount = notifs.filter(n => !n.read).length;

    const badgeEl = document.getElementById('admin-notifs-badge');
    if (badgeEl) {
        if (unreadCount > 0) {
            badgeEl.textContent = unreadCount > 99 ? '99+' : unreadCount;
            badgeEl.classList.remove('hidden');
            badgeEl.classList.add('flex');
        } else {
            badgeEl.classList.add('hidden');
            badgeEl.classList.remove('flex');
        }
    }

    const panelCountEl = document.getElementById('admin-notifs-panel-count');
    if (panelCountEl) {
        panelCountEl.textContent = `${unreadCount} new`;
    }

    renderAdminNotificationsList(notifs);
}

function renderAdminNotificationsList(notifs = getStoredAdminNotifications()) {
    const listEl = document.getElementById('admin-notifs-list');
    if (!listEl) return;

    if (!notifs || notifs.length === 0) {
        listEl.innerHTML = `
            <div class="p-6 text-center text-[#5c5f60] text-xs font-medium" id="admin-notifs-empty">
                🔔 No new order notifications. When students place orders in your assigned hostels, alerts will chime and display here instantly.
            </div>
        `;
        return;
    }

    listEl.innerHTML = notifs.map(n => {
        const timeAgo = formatTimeAgo(n.timestamp);
        const unreadClass = !n.read ? 'bg-emerald-50/60 border-l-4 border-l-emerald-600 font-semibold' : 'hover:bg-slate-50';
        return `
            <div onclick="openNotificationOrder('${n.order_id}')" class="p-3.5 transition-all cursor-pointer ${unreadClass} flex flex-col gap-1.5">
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full ${!n.read ? 'bg-emerald-600 animate-pulse' : 'bg-slate-300'}"></span>
                        <span class="font-bold text-xs text-[#181c1f]">#${n.order_number}</span>
                        <span class="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-blue-50 text-[#0066cc] border border-blue-200">${escapeHtml(n.hostel)}</span>
                    </div>
                    <span class="font-black text-xs text-[#137333]">₹${n.total}</span>
                </div>
                <div class="text-[11px] text-[#5c5f60] flex items-center justify-between">
                    <span>${escapeHtml(n.customer_name)}${n.room ? ' • Room ' + escapeHtml(n.room) : ''}</span>
                    <span class="text-[10px] text-slate-400 font-medium">${timeAgo}</span>
                </div>
                <p class="text-[10px] text-slate-500 line-clamp-1 italic">🛍️ ${escapeHtml(n.item_summary)}</p>
            </div>
        `;
    }).join('');
}

function formatTimeAgo(timestamp) {
    if (!timestamp) return 'Just now';
    const diffSec = Math.floor((Date.now() - timestamp) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return new Date(timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function toggleAdminNotificationsPanel() {
    const panel = document.getElementById('admin-notifs-panel');
    if (!panel) return;
    const isHidden = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !isHidden);
    if (isHidden) {
        updateAdminNotificationsUI();
    }
}
window.toggleAdminNotificationsPanel = toggleAdminNotificationsPanel;

// Close notifications panel on outside click
document.addEventListener('click', (e) => {
    const wrap = document.getElementById('admin-notifs-wrap');
    const panel = document.getElementById('admin-notifs-panel');
    if (wrap && panel && !wrap.contains(e.target) && !panel.classList.contains('hidden')) {
        panel.classList.add('hidden');
    }
});

async function syncAdminNotificationsFromServer() {
    const token = getAdminAuthToken();
    if (!token) return;
    try {
        const res = await fetchWithTimeout('/api/admin/notifications', {
            headers: getAuthHeaders()
        }, 6000);
        if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.notifications)) {
                // Merge with existing local store
                const existing = getStoredAdminNotifications();
                const existingMap = new Map(existing.map(n => [n.order_id, n]));
                data.notifications.forEach(n => {
                    if (!existingMap.has(n.order_id)) {
                        existingMap.set(n.order_id, n);
                    } else {
                        // Keep read status synced
                        const item = existingMap.get(n.order_id);
                        if (n.read) item.read = true;
                    }
                });
                const merged = Array.from(existingMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
                saveStoredAdminNotifications(merged);
                updateAdminNotificationsUI();
            }
        }
    } catch (e) {
        console.warn('[Sync Admin Notifications Note]:', e.message);
    }
}
window.syncAdminNotificationsFromServer = syncAdminNotificationsFromServer;

function markAllAdminNotificationsRead() {
    const notifs = getStoredAdminNotifications();
    const updated = notifs.map(n => ({ ...n, read: true }));
    saveStoredAdminNotifications(updated);
    updateAdminNotificationsUI();
    showToast('All notifications marked as read', 'info');

    fetch('/api/admin/notifications/mark-read', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ all: true })
    }).catch(() => {});
}
window.markAllAdminNotificationsRead = markAllAdminNotificationsRead;

function openNotificationOrder(orderId) {
    const notifs = getStoredAdminNotifications();
    const updated = notifs.map(n => n.order_id === orderId ? { ...n, read: true } : n);
    saveStoredAdminNotifications(updated);
    updateAdminNotificationsUI();

    const panel = document.getElementById('admin-notifs-panel');
    if (panel) panel.classList.add('hidden');

    fetch('/api/admin/notifications/mark-read', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ order_id: orderId })
    }).catch(() => {});

    switchView('orders');
    openOrderDrawer(orderId);
}
window.openNotificationOrder = openNotificationOrder;

function checkAutoOpenOrderFromUrl() {
    try {
        let orderId = null;
        if (window.location.search) {
            orderId = new URLSearchParams(window.location.search).get('orderId');
        }
        if (!orderId && window.location.hash.includes('orderId=')) {
            const queryPart = window.location.hash.split('?')[1];
            if (queryPart) {
                orderId = new URLSearchParams(queryPart).get('orderId');
            }
        }
        if (orderId) {
            switchView('orders');
            setTimeout(() => openOrderDrawer(orderId), 500);
        }
    } catch (e) {}
}
window.checkAutoOpenOrderFromUrl = checkAutoOpenOrderFromUrl;

// ================= 10. AUTHENTICATION (STITCH SIGN IN) =================
function showLoginModal() {
    const authScreen = document.getElementById('admin-auth-screen');
    if (authScreen) authScreen.classList.remove('hidden');
}

function hideLoginModal() {
    const authScreen = document.getElementById('admin-auth-screen');
    if (authScreen) authScreen.classList.add('hidden');
}

function togglePasswordVisibility() {
    const passInput = document.getElementById('login-password');
    const toggleIcon = document.getElementById('password-toggle-icon');
    if (!passInput || !toggleIcon) return;

    if (passInput.type === 'password') {
        passInput.type = 'text';
        toggleIcon.textContent = 'visibility_off';
    } else {
        passInput.type = 'password';
        toggleIcon.textContent = 'visibility';
    }
}

let pendingMfaChallengeToken = null;

function resetAdminLoginMfaStep() {
    pendingMfaChallengeToken = null;
    const mfaGroup = document.getElementById('mfa-code-group');
    const mfaInput = document.getElementById('login-mfa-code');
    if (mfaGroup) mfaGroup.classList.add('hidden');
    if (mfaInput) mfaInput.value = '';
    const errBox = document.getElementById('login-error');
    if (errBox) errBox.classList.add('hidden');
}

async function handleAdminLogin(e) {
    if (e) e.preventDefault();
    const email = (document.getElementById('login-email')?.value || '').trim();
    const password = document.getElementById('login-password')?.value || '';
    const mfaCode = (document.getElementById('login-mfa-code')?.value || '').trim();
    const rememberMe = document.getElementById('remember-me')?.checked || false;
    const errorBox = document.getElementById('login-error');
    const errorText = document.getElementById('login-error-text');
    const submitBtn = document.getElementById('btn-login-submit');

    if (pendingMfaChallengeToken && !mfaCode) {
        if (errorText) errorText.textContent = 'Please enter your 6-digit Authenticator 2FA code.';
        if (errorBox) errorBox.classList.remove('hidden');
        return;
    }
    if (!pendingMfaChallengeToken && (!email || !password)) {
        if (errorText) errorText.textContent = 'Please enter both administrator email and password.';
        if (errorBox) errorBox.classList.remove('hidden');
        return;
    }

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `
            <span class="inline-block animate-spin mr-2">⟳</span>
            <span>Verifying Admin...</span>
        `;
    }

    try {
        const endpoint = pendingMfaChallengeToken ? '/api/auth/admin-login/mfa' : '/api/auth/admin-login';
        const reqBody = pendingMfaChallengeToken
            ? { mfa_token: pendingMfaChallengeToken, code: mfaCode }
            : { email, password };
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(reqBody)
        });
        let data;
        try {
            data = await res.json();
        } catch (jsonErr) {
            data = { success: false, error: 'Server error (' + res.status + '). Please try again.' };
        }

        if (data.success && data.mfa_required && data.mfa_token) {
            pendingMfaChallengeToken = data.mfa_token;
            const mfaGroup = document.getElementById('mfa-code-group');
            const mfaInput = document.getElementById('login-mfa-code');
            if (mfaGroup) mfaGroup.classList.remove('hidden');
            if (errorBox) errorBox.classList.add('hidden');
            if (mfaInput) { mfaInput.value = ''; mfaInput.focus(); }
            return;
        }

        if (data.success && data.token) {
            resetAdminLoginMfaStep();
            adminToken = data.token;
            localStorage.setItem('lpuquick_admin_token', adminToken);
            sessionStorage.setItem('lpuquick_admin_token', adminToken);

            // Clear any error states
            if (errorBox) errorBox.classList.add('hidden');
            if (errorText) errorText.textContent = '';

            // Welcome chime and UI unlock
            try {
                getAudioContext();
                playCampusChime();
            } catch (aErr) { }

            hideLoginModal();
            if (typeof loadHostels === 'function') {
                loadHostels().catch(() => { });
            }
            const initialView = applyAdminRolePermissions(data.admin);
            switchView(initialView);
            initRealtimeWebSocket();
            syncAdminNotificationsFromServer().catch(() => {});
            checkAutoOpenOrderFromUrl();
        } else {
            if (data.code === 'MFA_TOKEN_EXPIRED') {
                resetAdminLoginMfaStep();
            }
            if (errorText) errorText.textContent = data.error || 'Invalid admin credentials';
            if (errorBox) errorBox.classList.remove('hidden');
        }
    } catch (err) {
        if (errorText) errorText.textContent = 'Network/Server connection error: ' + err.message;
        if (errorBox) errorBox.classList.remove('hidden');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = `
                <span>Sign In to Admin Hub</span>
                <span class="material-symbols-outlined text-base">arrow_forward</span>
            `;
        }
    }
}

async function openMfaSettingsModal() {
    const modal = document.getElementById('modal-admin-mfa');
    const banner = document.getElementById('mfa-status-banner');
    const setupSec = document.getElementById('mfa-setup-section');
    const disableSec = document.getElementById('mfa-disable-section');
    const qrPanel = document.getElementById('mfa-qr-panel');
    if (!modal) return;
    modal.classList.remove('hidden');
    if (qrPanel) qrPanel.classList.add('hidden');
    if (banner) banner.textContent = 'Checking 2FA status...';
    try {
        const res = await fetchWithTimeout('/api/auth/admin-mfa/status', { headers: getAuthHeaders() });
        const data = await res.json();
        if (data.success && data.enabled) {
            if (banner) {
                banner.className = 'p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 font-bold';
                banner.textContent = `Two-Factor Authentication is ACTIVE (${data.recovery_remaining || 0} backup codes remaining).`;
            }
            if (setupSec) setupSec.classList.add('hidden');
            if (disableSec) disableSec.classList.remove('hidden');
        } else {
            if (banner) {
                banner.className = 'p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 font-bold';
                banner.textContent = 'Two-Factor Authentication is currently OFF. Enable 2FA to protect your account.';
            }
            if (setupSec) setupSec.classList.remove('hidden');
            if (disableSec) disableSec.classList.add('hidden');
        }
    } catch (err) {
        if (banner) banner.textContent = 'Could not load 2FA status: ' + err.message;
    }
}

function closeMfaSettingsModal() {
    document.getElementById('modal-admin-mfa')?.classList.add('hidden');
}

async function startAdminMfaSetup() {
    try {
        const res = await fetchWithTimeout('/api/auth/admin-mfa/setup', {
            method: 'POST',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            showToast(data.error || 'Failed to generate 2FA secret.', 'error');
            return;
        }
        const img = document.getElementById('mfa-qr-img');
        const secretEl = document.getElementById('mfa-manual-secret');
        const recBox = document.getElementById('mfa-recovery-box');
        const recList = document.getElementById('mfa-recovery-list');
        if (img) img.src = data.qr_data_url || '';
        if (secretEl) secretEl.textContent = data.secret || '';
        if (recBox && recList && Array.isArray(data.recovery_codes)) {
            recList.innerHTML = data.recovery_codes.map(c => `<span>${escapeHtml(c)}</span>`).join('');
            recBox.classList.remove('hidden');
        }
        document.getElementById('mfa-qr-panel')?.classList.remove('hidden');
    } catch (err) {
        showToast('Error starting 2FA setup: ' + err.message, 'error');
    }
}

async function confirmEnableAdminMfa() {
    const code = (document.getElementById('mfa-confirm-code')?.value || '').trim();
    if (!code) { showToast('Enter the 6-digit code from your authenticator app.', 'warning'); return; }
    try {
        const res = await fetchWithTimeout('/api/auth/admin-mfa/enable', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ code })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            showToast(data.error || 'Invalid verification code.', 'error');
            return;
        }
        showToast('Two-Factor Authentication enabled!', 'success');
        openMfaSettingsModal();
    } catch (err) {
        showToast('Failed to activate 2FA: ' + err.message, 'error');
    }
}

async function disableAdminMfa() {
    const password = document.getElementById('mfa-disable-password')?.value || '';
    const code = (document.getElementById('mfa-disable-code')?.value || '').trim();
    if (!password || !code) { showToast('Enter both password and 2FA code.', 'warning'); return; }
    try {
        const res = await fetchWithTimeout('/api/auth/admin-mfa/disable', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ password, code })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            showToast(data.error || 'Failed to disable 2FA.', 'error');
            return;
        }
        showToast('Two-Factor Authentication disabled.', 'info');
        openMfaSettingsModal();
    } catch (err) {
        showToast('Failed to disable 2FA: ' + err.message, 'error');
    }
}


function logoutAdmin() {
    const currentTok = adminToken || localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token');
    if (currentTok) {
        fetch('/api/auth/logout', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${currentTok}`, 'x-admin-token': currentTok }
        }).catch(() => { });
    }
    localStorage.removeItem('lpuquick_admin_token');
    sessionStorage.removeItem('lpuquick_admin_token');
    localStorage.removeItem('lpuquick_admin_profile');
    localStorage.removeItem('lpuquick_admin_products_cache');
    localStorage.removeItem('lpuquick_admin_orders_cache');
    adminToken = '';
    currentAdminProfile = null;
    productsCache = [];
    ordersCache = [];
    if (typeof recentStockUpdates !== 'undefined') recentStockUpdates.clear();
    if (typeof inflightStockMutations !== 'undefined') inflightStockMutations.clear();
    if (realtimeWs) {
        try { realtimeWs.close(); } catch (e) { }
    }
    resetAdminLoginMfaStep();
    showLoginModal();
}

// General purpose toast notification utility
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    // Prevent duplicate toast spam if exact message is already displayed
    const existingToasts = container.querySelectorAll('.toast-card span.text-xs');
    for (const t of existingToasts) {
        if (t.textContent === message) return;
    }

    const id = `toast-gen-${Date.now()}`;
    const colors = {
        success: 'border-[#10B981] bg-[#ecfdf5]',
        error: 'border-[#ba1a1a] bg-[#fce8e6]',
        info: 'border-[#3c4043] bg-[#f7fafd]',
        warning: 'border-[#f59e0b] bg-[#fef3c7]'
    };
    const iconMap = {
        success: 'check_circle',
        error: 'error',
        info: 'info',
        warning: 'warning'
    };

    const html = `
        <div id="${id}" class="toast-card p-3 border-l-4 ${colors[type] || colors.info} flex items-center justify-between gap-3 shadow-md rounded-r-lg">
            <div class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">${iconMap[type] || 'info'}</span>
                <span class="text-xs font-semibold text-[#181c1f]">${message}</span>
            </div>
            <button onclick="dismissToast('${id}')" class="text-[#74777a] hover:text-[#181c1f] text-xs font-bold p-1">✕</button>
        </div>
    `;

    container.insertAdjacentHTML('beforeend', html);
    const el = document.getElementById(id);
    setTimeout(() => { if (el) el.classList.add('show'); }, 20);
    setTimeout(() => { dismissToast(id); }, 5000);
}

// ================= 9. STAFF & ADMIN TEAM MANAGEMENT (OWNER ONLY) =================
let staffCache = [];

async function loadStaffList() {
    const tbody = document.getElementById('staff-table-tbody');
    if (tbody) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-[#5c5f60] animate-pulse">Loading admin team members...</td></tr>`;
    }

    try {
        const res = await fetch('/api/admin/staff', { headers: getAuthHeaders() });
        const data = await res.json();
        if (!data.success) {
            if (tbody) tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-rose-600">Access denied or failed to load staff: ${data.error || 'Unknown'}</td></tr>`;
            return;
        }

        staffCache = data.staff || [];

        // Update stats
        const total = staffCache.length;
        const storeCount = staffCache.filter(s => s.roles.includes('store_manager') || s.is_owner).length;
        const invCount = staffCache.filter(s => s.roles.includes('inventory_manager') || s.is_owner).length;
        const riderCount = staffCache.filter(s => s.roles.includes('delivery_person') || s.is_owner).length;

        const totalEl = document.getElementById('stat-staff-total');
        const storeEl = document.getElementById('stat-staff-store');
        const invEl = document.getElementById('stat-staff-inventory');
        const ridersEl = document.getElementById('stat-staff-riders');

        if (totalEl) totalEl.textContent = total;
        if (storeEl) storeEl.textContent = storeCount;
        if (invEl) invEl.textContent = invCount;
        if (ridersEl) ridersEl.textContent = riderCount;

        renderStaffTable(staffCache);
    } catch (err) {
        if (tbody) tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-rose-600">Connection error loading staff members.</td></tr>`;
    }
}

function renderStaffTable(list) {
    const tbody = document.getElementById('staff-table-tbody');
    if (!tbody) return;

    if (!list || list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-[#5c5f60]">No admin members found.</td></tr>`;
        return;
    }

    tbody.innerHTML = list.map(s => {
        const isOwner = s.is_owner;
        const isActive = s.account_status === 'ACTIVE';

        const roleBadges = [];
        if (isOwner) {
            roleBadges.push(`<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">👑 Owner</span>`);
        }
        if (s.roles.includes('store_manager')) {
            roleBadges.push(`<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">🏢 Store Mgr</span>`);
        }
        if (s.roles.includes('inventory_manager')) {
            roleBadges.push(`<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">📦 Inventory</span>`);
        }
        if (s.roles.includes('delivery_person')) {
            roleBadges.push(`<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">🛵 Delivery</span>`);
        }
        if (s.roles.includes('cook') || s.roles.includes('food_department') || s.roles.includes('food')) {
            roleBadges.push(`<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">👨‍🍳 Food Dept</span>`);
        }

        let hostelBadge = '';
        const assignedList = Array.isArray(s.assigned_hostels) && s.assigned_hostels.length > 0
            ? s.assigned_hostels
            : (s.assigned_hostel_id ? [s.assigned_hostel_id] : []);
        if (isOwner) {
            hostelBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300">🌐 All Hostels (Master)</span>`;
        } else if (assignedList.length > 0) {
            hostelBadge = assignedList.map(h =>
                `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0066cc] border border-blue-200">🏢 ${escapeHtml(h)}</span>`
            ).join(' ');
        } else {
            hostelBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600 border border-gray-200">🌐 All Hostels</span>`;
        }

        const lastActiveStr = s.last_login
            ? new Date(s.last_login).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
            : '<span class="text-[#74777a] italic">Never</span>';

        const isStaffDuty = Boolean(s.is_on_duty || s.duty_status === 'ON_DUTY');
        const dutyToggleBtn = `
            <button onclick="toggleEmployeeDuty('${s.id}', ${!isStaffDuty})" 
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold transition-all shadow-xs cursor-pointer ${isStaffDuty ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200' : 'bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200'}" 
                title="Click to toggle On Duty (Online) / Off Duty (Offline)">
                <span class="w-1.5 h-1.5 rounded-full ${isStaffDuty ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}"></span>
                <span>${isStaffDuty ? '🟢 On Duty' : '⚪ Off Duty'}</span>
            </button>`;
        const statusBadge = isActive
            ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#e6f4ea] text-[#137333]">Active</span>`
            : `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Disabled</span>`;

        return `
            <tr class="hover:bg-[#f7fafd] transition-colors">
                <td class="p-4 flex items-center gap-3">
                    <div class="w-9 h-9 rounded-full ${isOwner ? 'bg-amber-500' : 'bg-[#1a73e8]'} text-white flex items-center justify-center text-xs font-bold shrink-0">
                        ${isOwner ? '👑' : (s.name ? s.name[0].toUpperCase() : 'A')}
                    </div>
                    <div>
                        <p class="font-bold text-xs text-[#181c1f] flex items-center gap-1.5">
                            <span>${s.name}</span>
                            ${isOwner ? '<span class="text-[10px] font-extrabold text-amber-700">(Super Admin)</span>' : ''}
                        </p>
                        <p class="text-[11px] text-[#5c5f60] font-mono">${s.email}</p>
                    </div>
                </td>
                <td class="p-4 text-xs font-medium text-[#181c1f]">${s.phone || '<span class="text-[#74777a] italic">None</span>'}</td>
                <td class="p-4">
                    <div class="flex flex-wrap gap-1.5">
                        ${roleBadges.join('')}
                    </div>
                </td>
                <td class="p-4">${hostelBadge}</td>
                <td class="p-4">${dutyToggleBtn}</td>
                <td class="p-4 text-xs text-[#5c5f60]">${lastActiveStr}</td>
                <td class="p-4">${statusBadge}</td>
                <td class="p-4 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                        <button onclick="openStaffModal('${s.id}')" class="px-2.5 py-1.5 rounded-lg border border-[#DADCE0] hover:bg-[#f1f4f7] text-[#181c1f] font-semibold text-xs transition-colors flex items-center gap-1 shadow-sm">
                            <span class="material-symbols-outlined text-sm">edit</span>
                            <span>Edit</span>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}


function updateStaffHostelCountBadge() {
    const badge = document.getElementById('staff-hostel-count-badge');
    const checked = getSelectedStaffHostels();
    const legacySelect = document.getElementById('form-staff-hostel');
    if (legacySelect) {
        legacySelect.value = checked[0] || '';
    }
    if (!badge) return;
    if (checked.length === 0) {
        badge.textContent = 'All Hostels (General Admin)';
        badge.className = 'text-[10px] text-gray-600 font-bold bg-gray-100 px-2 py-0.5 rounded-full border border-gray-200';
    } else if (checked.length === 1) {
        badge.textContent = `1 Hostel: ${checked[0]}`;
        badge.className = 'text-[10px] text-[#1a73e8] font-bold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200';
    } else {
        badge.textContent = `${checked.length} Hostels Assigned`;
        badge.className = 'text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200';
    }
}

function getSelectedStaffHostels() {
    const container = document.getElementById('staff-hostels-checklist');
    if (!container) {
        const legacy = document.getElementById('form-staff-hostel')?.value;
        return legacy ? [legacy] : [];
    }
    const checked = Array.from(container.querySelectorAll('input[name="staff-assigned-hostels"]:checked'))
        .map(cb => cb.value.trim().toUpperCase())
        .filter(Boolean);
    return checked;
}

function selectAllStaffHostels(selectAll = true) {
    const container = document.getElementById('staff-hostels-checklist');
    if (!container) return;
    container.querySelectorAll('input[name="staff-assigned-hostels"]').forEach(cb => {
        cb.checked = Boolean(selectAll);
    });
    updateStaffHostelCountBadge();
}

function populateStaffHostelsChecklist(selectedHostels = []) {
    const container = document.getElementById('staff-hostels-checklist');
    const legacySelect = document.getElementById('form-staff-hostel');

    let normalizedSelected = [];
    if (Array.isArray(selectedHostels)) {
        normalizedSelected = selectedHostels.map(h => String(h).trim().toUpperCase()).filter(Boolean);
    } else if (typeof selectedHostels === 'string' && selectedHostels.trim()) {
        normalizedSelected = [selectedHostels.trim().toUpperCase()];
    }

    if (legacySelect) {
        legacySelect.innerHTML = '<option value="">🏢 None / All Hostels (General Admin)</option>';
    }

    const activeHostels = (hostelsCache || []).slice().sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));

    normalizedSelected.forEach(sel => {
        if (sel && !activeHostels.some(h => h.id.toUpperCase() === sel)) {
            activeHostels.push({ id: sel, name: sel, status: 'INACTIVE' });
        }
    });

    if (legacySelect) {
        activeHostels.forEach(h => {
            const opt = document.createElement('option');
            opt.value = h.id;
            opt.textContent = `🏢 ${h.name || h.id} (${h.id})${h.status === 'INACTIVE' ? ' [Inactive]' : ''}`;
            legacySelect.appendChild(opt);
        });
        legacySelect.value = normalizedSelected[0] || '';
    }

    if (container) {
        container.innerHTML = activeHostels.map(h => {
            const isChecked = normalizedSelected.includes(h.id.toUpperCase());
            const isInactive = h.status === 'INACTIVE';
            return `
                <label class="flex items-center gap-2 p-2 rounded-lg border ${isChecked ? 'border-blue-400 bg-blue-50/50' : 'border-gray-200 bg-white'} hover:border-blue-300 hover:bg-blue-50/30 cursor-pointer transition-all text-xs">
                    <input type="checkbox" name="staff-assigned-hostels" value="${escapeHtml(h.id)}" ${isChecked ? 'checked' : ''} onchange="updateStaffHostelCountBadge()" class="rounded text-[#1a73e8] focus:ring-[#1a73e8] w-4 h-4 shrink-0">
                    <div class="min-w-0 flex-1 truncate">
                        <span class="font-bold text-slate-800">${escapeHtml(h.name || h.id)}</span>
                        ${isInactive ? '<span class="text-[9px] text-rose-500 font-bold ml-1">[Inactive]</span>' : ''}
                    </div>
                </label>
            `;
        }).join('');
    }

    updateStaffHostelCountBadge();
}

window.selectAllStaffHostels = selectAllStaffHostels;
window.updateStaffHostelCountBadge = updateStaffHostelCountBadge;
window.populateStaffHostelsChecklist = populateStaffHostelsChecklist;
window.getSelectedStaffHostels = getSelectedStaffHostels;

function openStaffModal(staffId = null) {
    const modal = document.getElementById('modal-staff');
    if (!modal) return;

    const titleEl = document.getElementById('modal-staff-title');
    const idInput = document.getElementById('form-staff-id');
    const nameInput = document.getElementById('form-staff-name');
    const emailInput = document.getElementById('form-staff-email');
    const phoneInput = document.getElementById('form-staff-phone');
    const passInput = document.getElementById('form-staff-password');
    const passHint = document.getElementById('hint-staff-password');
    const errBox = document.getElementById('staff-form-error');
    const delBtn = document.getElementById('btn-delete-staff');

    if (errBox) errBox.classList.add('hidden');

    if (staffId) {
        const staff = (staffCache || []).find(s => s.id === staffId) || (employeesCache || []).find(s => s.id === staffId);
        if (!staff) return;

        if (titleEl) titleEl.textContent = 'Edit Employee / Staff Member';
        if (idInput) idInput.value = staff.id;
        if (nameInput) nameInput.value = staff.name;
        if (emailInput) {
            emailInput.value = staff.email;
            emailInput.disabled = true; // Email is primary identifier
        }
        if (phoneInput) phoneInput.value = staff.phone || '';
        if (passInput) {
            passInput.value = '';
            passInput.required = false;
        }
        if (passHint) passHint.classList.remove('hidden');

        document.getElementById('role-store-manager').checked = (staff.roles || []).includes('store_manager');
        document.getElementById('role-inventory-manager').checked = (staff.roles || []).includes('inventory_manager');
        document.getElementById('role-delivery-person').checked = (staff.roles || []).includes('delivery_person') || Boolean(staff.is_delivery_boy);
        const cookCheckbox = document.getElementById('role-cook');
        if (cookCheckbox) cookCheckbox.checked = (staff.roles || []).includes('cook') || (staff.roles || []).includes('food_department');
        const permGroceryCheckbox = document.getElementById('perm-manage-grocery');
        if (permGroceryCheckbox) permGroceryCheckbox.checked = Boolean(staff.permissions && staff.permissions.can_manage_grocery_inventory);

        const isOnDuty = Boolean(staff.is_on_duty || staff.duty_status === 'ON_DUTY' || (staff.delivery_data && staff.delivery_data.duty_status === 'ON_DUTY'));
        const onRadio = document.getElementById('staff-duty-on');
        const offRadio = document.getElementById('staff-duty-off');
        if (onRadio) onRadio.checked = isOnDuty;
        if (offRadio) offRadio.checked = !isOnDuty;

        const assignedList = Array.isArray(staff.assigned_hostels) && staff.assigned_hostels.length > 0
            ? staff.assigned_hostels
            : (staff.assigned_hostel_id ? [staff.assigned_hostel_id] : []);
        populateStaffHostelsChecklist(assignedList);

        if (delBtn) {
            delBtn.classList.toggle('hidden', staff.is_owner);
        }
    } else {
        if (titleEl) titleEl.textContent = 'Add New Employee / Staff Member';
        if (idInput) idInput.value = '';
        if (nameInput) nameInput.value = '';
        if (emailInput) {
            emailInput.value = '';
            emailInput.disabled = false;
        }
        if (phoneInput) phoneInput.value = '';
        if (passInput) {
            passInput.value = '';
            passInput.required = true;
        }
        if (passHint) passHint.classList.add('hidden');

        document.getElementById('role-store-manager').checked = true;
        document.getElementById('role-inventory-manager').checked = false;
        document.getElementById('role-delivery-person').checked = false;
        if (document.getElementById('role-cook')) document.getElementById('role-cook').checked = false;
        if (document.getElementById('perm-manage-grocery')) document.getElementById('perm-manage-grocery').checked = false;

        const onRadioNew = document.getElementById('staff-duty-on');
        const offRadioNew = document.getElementById('staff-duty-off');
        if (onRadioNew) onRadioNew.checked = true;
        if (offRadioNew) offRadioNew.checked = false;

        populateStaffHostelsChecklist([]);

        if (delBtn) delBtn.classList.add('hidden');
    }

    modal.classList.remove('hidden');
}

function closeStaffModal() {
    const modal = document.getElementById('modal-staff');
    if (modal) modal.classList.add('hidden');
}

async function submitStaffForm(e) {
    e.preventDefault();
    const id = document.getElementById('form-staff-id').value;
    const name = document.getElementById('form-staff-name').value.trim();
    const email = document.getElementById('form-staff-email').value.trim();
    const phone = document.getElementById('form-staff-phone').value.trim();
    const password = document.getElementById('form-staff-password').value;
    const selectedHostels = typeof getSelectedStaffHostels === 'function' ? getSelectedStaffHostels() : [];
    const assignedHostelId = selectedHostels[0] || (document.getElementById('form-staff-hostel')?.value || null);
    const errBox = document.getElementById('staff-form-error');

    const roles = [];
    if (document.getElementById('role-store-manager').checked) roles.push('store_manager');
    if (document.getElementById('role-inventory-manager').checked) roles.push('inventory_manager');
    if (document.getElementById('role-delivery-person').checked) roles.push('delivery_person');
    if (document.getElementById('role-cook')?.checked) {
        roles.push('cook');
        roles.push('food_department');
    }
    const permissions = {
        can_manage_grocery_inventory: Boolean(document.getElementById('perm-manage-grocery')?.checked)
    };

    const isOnDuty = document.getElementById('staff-duty-on')?.checked ?? true;
    const dutyStatus = isOnDuty ? 'ON_DUTY' : 'OFF_DUTY';

    if (roles.length === 0) {
        if (errBox) {
            errBox.textContent = 'Please select at least one role/permission level.';
            errBox.classList.remove('hidden');
        }
        return;
    }

    const saveBtn = document.getElementById('btn-save-staff');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = `<span class="material-symbols-outlined text-sm animate-spin">sync</span> Saving...`;
    }

    try {
        let res;
        if (id) {
            const payload = {
                name,
                phone,
                roles,
                permissions,
                assigned_hostel_id: assignedHostelId,
                assigned_hostels: selectedHostels,
                is_on_duty: isOnDuty,
                duty_status: dutyStatus
            };
            if (password) payload.password = password;
            res = await fetch(`/api/admin/staff/${id}`, {
                method: 'PUT',
                headers: getAuthHeaders(),
                body: JSON.stringify(payload)
            });
        } else {
            res = await fetch('/api/admin/staff', {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({
                    name,
                    email,
                    phone,
                    password,
                    roles,
                    permissions,
                    assigned_hostel_id: assignedHostelId,
                    assigned_hostels: selectedHostels,
                    is_on_duty: isOnDuty,
                    duty_status: dutyStatus
                })
            });
        }

        const data = await res.json();
        if (data.success) {
            closeStaffModal();
            showToast(id ? 'Employee / Admin updated successfully' : 'Employee / Admin created successfully', 'success');
            await loadStaffList();
            if (typeof loadEmployeesList === 'function') {
                await loadEmployeesList();
            }
        } else {
            if (errBox) {
                errBox.textContent = data.error || 'Failed to save staff member';
                errBox.classList.remove('hidden');
            }
        }
    } catch (err) {
        if (errBox) {
            errBox.textContent = 'Network error: ' + err.message;
            errBox.classList.remove('hidden');
        }
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = `<span>Save Admin</span>`;
        }
    }
}

async function handleDeleteStaff() {
    const id = document.getElementById('form-staff-id').value;
    if (!id) return;

    if (!confirm('Are you sure you want to remove this employee / admin member? Their access will be revoked immediately.')) {
        return;
    }

    try {
        const res = await fetch(`/api/admin/staff/${id}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
            closeStaffModal();
            showToast('Employee / Admin removed successfully', 'info');
            await loadStaffList();
            if (typeof loadEmployeesList === 'function') {
                await loadEmployeesList();
            }
        } else {
            alert(data.error || 'Failed to delete staff member');
        }
    } catch (err) {
        alert('Network error: ' + err.message);
    }
}

// ================= 9b. EMPLOYEES & DARK STORE OPERATIONAL ROSTER =================
let employeesCache = [];
let employeesFullData = null;

async function loadEmployeesList() {
    const tbody = document.getElementById('employees-table-tbody');
    if (tbody) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-[#5c5f60] animate-pulse">Loading employees roster...</td></tr>`;
    }

    try {
        const res = await fetch('/api/admin/employees', { headers: getAuthHeaders() });
        const data = await res.json();
        if (!data.success) {
            if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-rose-600">Failed to load employees: ${escapeHtml(data.error || 'Unknown error')}</td></tr>`;
            return;
        }

        employeesFullData = data;
        // ONLY show registered staff — NO auto-tracked campus runners
        employeesCache = data.registered_staff || [];

        // Also populate staffCache so Edit modal works from Employees view
        staffCache = employeesCache;

        // Always refresh hostelsCache so hostel status changes reflect immediately
        try {
            const hRes = await fetch('/api/admin/hostels', { headers: getAuthHeaders() });
            const hData = await hRes.json();
            if (hData.success && Array.isArray(hData.hostels)) {
                hostelsCache = hData.hostels;
            }
        } catch (e) { /* ignore */ }

        // Calculate stats from registered staff only
        const el = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
        el('stat-emp-total', employeesCache.length);
        el('stat-emp-managers', employeesCache.filter(e => e.is_store_manager).length);
        el('stat-emp-riders', employeesCache.filter(e => e.is_delivery_boy).length);
        const coveredH = new Set();
        employeesCache.forEach(e => {
            if (Array.isArray(e.assigned_hostels) && e.assigned_hostels.length > 0) {
                e.assigned_hostels.forEach(h => { if (h) coveredH.add(h); });
            } else if (e.assigned_hostel_id) {
                coveredH.add(e.assigned_hostel_id);
            }
        });
        el('stat-emp-hostels', coveredH.size);
        el('stat-emp-onduty', employeesCache.filter(e => e.delivery_data?.duty_status === 'ON_DUTY').length);

        // Populate hostel filter dropdown with ONLY active hostels (active by me)
        const hostelSelect = document.getElementById('emp-filter-hostel');
        if (hostelSelect) {
            const currentVal = hostelSelect.value;
            hostelSelect.innerHTML = '<option value="">🏢 All Stores &amp; Active Hostels</option>';
            const activeHostels = (hostelsCache || []).filter(h => h.status === 'ACTIVE' || h.status === 'active');
            activeHostels.forEach(h => {
                const opt = document.createElement('option');
                opt.value = h.id;
                opt.textContent = `🏢 ${h.name || h.id}`;
                hostelSelect.appendChild(opt);
            });
            if (currentVal && Array.from(hostelSelect.options).some(o => o.value === currentVal)) {
                hostelSelect.value = currentVal;
            }
        }

        renderEmployeesTable(employeesCache);
    } catch (err) {
        console.error('[Employees Load Error]:', err);
        if (tbody) tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-rose-600">Connection error loading employees data.</td></tr>`;
    }
}

function renderEmployeesTable(list) {
    const tbody = document.getElementById('employees-table-tbody');
    if (!tbody) return;

    if (!list || list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-[#5c5f60]">No employees found matching your criteria.</td></tr>`;
        const cntEl = document.getElementById('emp-count-display');
        if (cntEl) cntEl.textContent = 'Showing 0 employees';
        return;
    }

    tbody.innerHTML = list.map(emp => {
        const isOwner = emp.is_owner;
        const isActive = emp.account_status === 'ACTIVE';

        // Avatar
        const avatarBg = isOwner ? 'bg-amber-500' : 'bg-indigo-600';
        const avatarIcon = isOwner ? '👑' : (emp.name ? emp.name[0].toUpperCase() : '?');

        // Type badge
        let typeBadge = '';
        if (isOwner) {
            typeBadge = '<span class="text-[10px] font-extrabold text-amber-700">(Owner)</span>';
        }

        // Role badges
        const roleBadges = [];
        if (isOwner) roleBadges.push('<span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">👑 Owner</span>');
        if ((emp.roles || []).includes('store_manager')) roleBadges.push('<span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">🏢 Store Mgr</span>');
        if ((emp.roles || []).includes('inventory_manager')) roleBadges.push('<span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">📦 Inventory</span>');
        if ((emp.roles || []).includes('delivery_person') || emp.is_delivery_boy) roleBadges.push('<span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">🛵 Delivery</span>');
        if ((emp.roles || []).includes('cook') || (emp.roles || []).includes('food_department') || (emp.roles || []).includes('food')) roleBadges.push('<span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">👨‍🍳 Food Dept</span>');

        // Hostel badge
        let hostelBadge = '';
        const assignedList = Array.isArray(emp.assigned_hostels) && emp.assigned_hostels.length > 0
            ? emp.assigned_hostels
            : (emp.assigned_hostel_id ? [emp.assigned_hostel_id] : []);
        if (isOwner) {
            hostelBadge = '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300">🌐 All Hostels (Master)</span>';
        } else if (assignedList.length > 0) {
            hostelBadge = assignedList.map(h =>
                `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0066cc] border border-blue-200">🏢 ${escapeHtml(h)}</span>`
            ).join(' ');
        } else {
            hostelBadge = '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600 border border-gray-200">General Ops</span>';
        }

        // Delivery operations data
        let deliveryCell = '<span class="text-[#74777a] italic text-[11px]">N/A</span>';
        if (emp.is_delivery_boy && emp.delivery_data) {
            const dd = emp.delivery_data;
            const dutyIcon = dd.duty_status === 'ON_DUTY' ? '🟢' : '⚪';
            const dutyLabel = dd.duty_status === 'ON_DUTY' ? 'On Duty' : 'Off Duty';
            const dutyClass = dd.duty_status === 'ON_DUTY' ? 'text-emerald-700 bg-emerald-50' : 'text-gray-500 bg-gray-50';
            deliveryCell = `
                <div class="space-y-1.5">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${dutyClass} border">${dutyIcon} ${dutyLabel}</span>
                        ${dd.active_deliveries > 0 ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-200 animate-pulse">🚀 ${dd.active_deliveries} Active</span>` : ''}
                    </div>
                    <div class="flex items-center gap-3 text-[11px]">
                        <span class="font-semibold text-[#181c1f]">✅ ${dd.total_deliveries} deliveries</span>
                        <span class="font-bold text-emerald-700">₹${(dd.total_earnings || 0).toFixed(0)}</span>
                    </div>
                    <div class="text-[10px] text-[#5c5f60]">
                        Today: ${dd.today_deliveries || 0} orders (₹${(dd.today_earnings || 0).toFixed(0)}) · Rate: ₹${dd.rate_per_order}/order
                    </div>
                </div>`;
        }

        // Status badge
        const isOnDuty = Boolean(emp.is_on_duty || emp.duty_status === 'ON_DUTY' || (emp.delivery_data && emp.delivery_data.duty_status === 'ON_DUTY'));
        const dutyToggleBtn = `
            <button onclick="toggleEmployeeDuty('${emp.id}', ${!isOnDuty})" 
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all shadow-xs cursor-pointer ${isOnDuty ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200' : 'bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200'}" 
                title="Click to toggle: currently ${isOnDuty ? 'ON DUTY (Online)' : 'OFF DUTY (Offline)'}">
                <span class="w-2 h-2 rounded-full ${isOnDuty ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}"></span>
                <span>${isOnDuty ? '🟢 On Duty' : '⚪ Off Duty'}</span>
            </button>`;
        const statusBadge = isActive
            ? '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#e6f4ea] text-[#137333]">Active</span>'
            : '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Disabled</span>';

        // Actions — Edit + History + Remove (no Remove for owner)
        const editBtn = `<button onclick="openStaffModal('${emp.id}')" class="px-2 py-1.5 rounded-lg border border-[#DADCE0] hover:bg-[#f1f4f7] text-[#181c1f] font-semibold text-xs transition-colors flex items-center gap-1 shadow-sm" title="Edit Employee">
            <span class="material-symbols-outlined text-sm">edit</span><span>Edit</span>
        </button>`;

        const historyBtn = `<button onclick="viewEmployeeHistory('${emp.id}', '${escapeHtml(emp.name).replace(/'/g, "\\'")}')" class="px-2 py-1.5 rounded-lg border border-indigo-200 hover:bg-indigo-50 text-indigo-700 font-semibold text-xs transition-colors flex items-center gap-1 shadow-sm" title="View History">
            <span class="material-symbols-outlined text-sm">history</span><span>History</span>
        </button>`;

        const removeBtn = isOwner ? '' : `<button onclick="removeEmployee('${emp.id}', '${escapeHtml(emp.name).replace(/'/g, "\\'")}')" class="px-2 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 font-semibold text-xs transition-colors flex items-center gap-1 shadow-sm" title="Remove Employee">
            <span class="material-symbols-outlined text-sm">person_remove</span><span>Remove</span>
        </button>`;

        return `
            <tr class="hover:bg-[#f7fafd] transition-colors">
                <td class="p-4">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-full ${avatarBg} text-white flex items-center justify-center text-xs font-bold shrink-0">${avatarIcon}</div>
                        <div class="min-w-0">
                            <p class="font-bold text-xs text-[#181c1f] flex items-center gap-1.5 truncate">
                                <span>${escapeHtml(emp.name)}</span>
                                ${typeBadge}
                            </p>
                            <p class="text-[11px] text-[#5c5f60] font-mono truncate">${escapeHtml(emp.email || '')}</p>
                        </div>
                    </div>
                </td>
                <td class="p-4">${hostelBadge}</td>
                <td class="p-4"><div class="flex flex-wrap gap-1">${roleBadges.join('')}</div></td>
                <td class="p-4">${dutyToggleBtn}</td>
                <td class="p-4 text-xs font-medium text-[#181c1f]">${emp.phone ? escapeHtml(emp.phone) : '<span class="text-[#74777a] italic">None</span>'}</td>
                <td class="p-4">${deliveryCell}</td>
                <td class="p-4">${statusBadge}</td>
                <td class="p-4 text-right">
                    <div class="flex items-center justify-end gap-1.5 flex-wrap">
                        ${editBtn}
                        ${historyBtn}
                        ${removeBtn}
                    </div>
                </td>
            </tr>`;
    }).join('');

    const cntEl = document.getElementById('emp-count-display');
    if (cntEl) cntEl.textContent = `Showing ${list.length} employee${list.length !== 1 ? 's' : ''}`;
}

function filterEmployeesList() {
    if (!employeesCache || employeesCache.length === 0) return;

    const searchVal = (document.getElementById('emp-search-input')?.value || '').toLowerCase().trim();
    const hostelVal = document.getElementById('emp-filter-hostel')?.value || '';
    const positionVal = document.getElementById('emp-filter-position')?.value || '';
    const statusVal = document.getElementById('emp-filter-status')?.value || '';

    let filtered = employeesCache;

    // Search filter
    if (searchVal) {
        filtered = filtered.filter(e => {
            const name = (e.name || '').toLowerCase();
            const email = (e.email || '').toLowerCase();
            const phone = (e.phone || '').toLowerCase();
            const hostel = (e.assigned_hostel_name || e.assigned_hostel_id || '').toLowerCase();
            return name.includes(searchVal) || email.includes(searchVal) || phone.includes(searchVal) || hostel.includes(searchVal);
        });
    }

    // Hostel filter
    if (hostelVal) {
        filtered = filtered.filter(e => {
            if (!e) return false;
            const hVal = hostelVal.toUpperCase().trim();
            const assignedList = Array.isArray(e.assigned_hostels) && e.assigned_hostels.length > 0
                ? e.assigned_hostels.map(h => String(h).toUpperCase().trim())
                : (e.assigned_hostel_id ? [e.assigned_hostel_id.toUpperCase().trim()] : []);
            const hName = (e.assigned_hostel_name || '').toLowerCase().trim();
            return assignedList.some(h => h === hVal || h === hVal.replace(/\s+/g, '-') || h.replace(/\s+/g, '-') === hVal) ||
                (hName && hName.includes(hostelVal.toLowerCase()));
        });
    }

    // Position filter
    if (positionVal) {
        if (positionVal === 'owner') {
            filtered = filtered.filter(e => e.is_owner);
        } else if (positionVal === 'delivery_person') {
            filtered = filtered.filter(e => e.is_delivery_boy);
        } else {
            filtered = filtered.filter(e => (e.roles || []).includes(positionVal));
        }
    }

    // Status filter
    if (statusVal === 'ON_DUTY') {
        filtered = filtered.filter(e => e.duty_status === 'ON_DUTY' || e.is_on_duty === true || e.delivery_data?.duty_status === 'ON_DUTY');
    } else if (statusVal === 'OFF_DUTY') {
        filtered = filtered.filter(e => e.duty_status === 'OFF_DUTY' || e.is_on_duty === false || e.delivery_data?.duty_status === 'OFF_DUTY');
    } else if (statusVal === 'ACTIVE') {
        filtered = filtered.filter(e => e.account_status === 'ACTIVE');
    }

    renderEmployeesTable(filtered);
}

function resetEmployeeFilters() {
    const search = document.getElementById('emp-search-input');
    const hostel = document.getElementById('emp-filter-hostel');
    const position = document.getElementById('emp-filter-position');
    const status = document.getElementById('emp-filter-status');
    if (search) search.value = '';
    if (hostel) hostel.value = '';
    if (position) position.value = '';
    if (status) status.value = '';
    renderEmployeesTable(employeesCache);
}

async function removeEmployee(empId, empName) {
    if (!empId) return;
    const confirmed = confirm(`⚠️ Remove employee "${empName}"?\n\nThis will permanently revoke their admin access. This action cannot be undone.\n\nAre you sure?`);
    if (!confirmed) return;

    try {
        const res = await fetch(`/api/admin/staff/${empId}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
            showToast(`Employee "${empName}" removed successfully`, 'success');
            await loadEmployeesList();
            if (typeof loadStaffList === 'function') {
                await loadStaffList();
            }
        } else {
            showToast(data.error || 'Failed to remove employee', 'warning');
        }
    } catch (err) {
        showToast('Network error removing employee: ' + err.message, 'warning');
    }
}

async function viewEmployeeHistory(empId, empName) {
    const modal = document.getElementById('modal-emp-history');
    if (!modal) return;

    // Show modal
    modal.classList.remove('hidden');
    document.getElementById('emp-history-name').textContent = empName || 'Employee';
    const contentEl = document.getElementById('emp-history-content');
    contentEl.innerHTML = '<div class="p-8 text-center text-[#5c5f60] animate-pulse">Loading employee history...</div>';

    // Find employee in cache
    const emp = employeesCache.find(e => e.id === empId);

    // Build employee summary card
    let summaryHtml = '';
    if (emp) {
        const roles = (emp.roles || []).map(r => {
            if (r === 'owner') return '👑 Owner';
            if (r === 'store_manager') return '🏢 Store Manager';
            if (r === 'inventory_manager') return '📦 Inventory Manager';
            if (r === 'delivery_person') return '🛵 Delivery Boy';
            return r;
        }).join(', ');

        const hostel = emp.is_owner ? '🌐 All Hostels (Master)' : (emp.assigned_hostel_name || emp.assigned_hostel_id || 'General Operations');
        const joinDate = emp.created_at ? new Date(emp.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Unknown';
        const lastLogin = emp.last_login ? new Date(emp.last_login).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never';

        summaryHtml = `
            <div class="glass-panel p-5 mb-4">
                <h4 class="text-sm font-bold text-[#181c1f] mb-3 flex items-center gap-2">
                    <span class="material-symbols-outlined text-indigo-600 text-base">person</span> Employee Details
                </h4>
                <div class="grid grid-cols-2 gap-3 text-xs">
                    <div><span class="text-[#5c5f60] font-semibold">Name:</span> <span class="font-bold text-[#181c1f]">${escapeHtml(emp.name)}</span></div>
                    <div><span class="text-[#5c5f60] font-semibold">Email:</span> <span class="font-mono text-[#181c1f]">${escapeHtml(emp.email || 'N/A')}</span></div>
                    <div><span class="text-[#5c5f60] font-semibold">Phone:</span> <span class="font-bold text-[#181c1f]">${escapeHtml(emp.phone || 'None')}</span></div>
                    <div><span class="text-[#5c5f60] font-semibold">Roles:</span> <span class="text-[#181c1f]">${roles}</span></div>
                    <div><span class="text-[#5c5f60] font-semibold">Assigned Hostel:</span> <span class="font-bold text-[#0066cc]">${escapeHtml(hostel)}</span></div>
                    <div><span class="text-[#5c5f60] font-semibold">Status:</span> <span class="font-bold ${emp.account_status === 'ACTIVE' ? 'text-emerald-700' : 'text-slate-500'}">${emp.account_status || 'ACTIVE'}</span></div>
                    <div><span class="text-[#5c5f60] font-semibold">Joined:</span> <span class="text-[#181c1f]">${joinDate}</span></div>
                    <div><span class="text-[#5c5f60] font-semibold">Last Login:</span> <span class="text-[#181c1f]">${lastLogin}</span></div>
                </div>
            </div>`;

        // Delivery stats card (if delivery boy)
        if (emp.is_delivery_boy && emp.delivery_data) {
            const dd = emp.delivery_data;
            summaryHtml += `
                <div class="glass-panel p-5 mb-4 border-l-4 border-l-emerald-500">
                    <h4 class="text-sm font-bold text-[#181c1f] mb-3 flex items-center gap-2">
                        <span class="material-symbols-outlined text-emerald-600 text-base">two_wheeler</span> Delivery Performance Summary
                    </h4>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div class="bg-emerald-50 rounded-xl p-3 text-center">
                            <p class="text-[10px] font-semibold text-emerald-700 uppercase">Total Deliveries</p>
                            <p class="text-2xl font-bold text-emerald-800">${dd.total_deliveries}</p>
                        </div>
                        <div class="bg-blue-50 rounded-xl p-3 text-center">
                            <p class="text-[10px] font-semibold text-blue-700 uppercase">Total Earnings</p>
                            <p class="text-2xl font-bold text-blue-800">₹${(dd.total_earnings || 0).toFixed(0)}</p>
                        </div>
                        <div class="bg-amber-50 rounded-xl p-3 text-center">
                            <p class="text-[10px] font-semibold text-amber-700 uppercase">Today Deliveries</p>
                            <p class="text-2xl font-bold text-amber-800">${dd.today_deliveries || 0}</p>
                        </div>
                        <div class="bg-purple-50 rounded-xl p-3 text-center">
                            <p class="text-[10px] font-semibold text-purple-700 uppercase">Duty Status</p>
                            <p class="text-lg font-bold ${dd.duty_status === 'ON_DUTY' ? 'text-emerald-700' : 'text-gray-500'}">${dd.duty_status === 'ON_DUTY' ? '🟢 On Duty' : '⚪ Off Duty'}</p>
                        </div>
                    </div>
                    <p class="text-[10px] text-[#5c5f60] mt-2">Rate: ₹${dd.rate_per_order}/order · Active in-transit: ${dd.active_deliveries || 0}</p>
                </div>`;
        }
    }

    // Now fetch order history for this employee
    try {
        const ordRes = await fetch('/api/admin/orders', { headers: getAuthHeaders() });
        const ordData = await ordRes.json();
        let orders = [];
        if (ordData.success && Array.isArray(ordData.orders)) {
            orders = ordData.orders;
        } else if (Array.isArray(ordData)) {
            orders = ordData;
        }

        // Filter orders where rider_name matches employee name
        const empNameLower = (empName || '').toLowerCase().trim();
        const matchedOrders = orders.filter(o => {
            const riderLower = (o.rider_name || '').toLowerCase().trim();
            return riderLower && empNameLower && (riderLower === empNameLower || riderLower.includes(empNameLower));
        }).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

        let historyTableHtml = '';
        if (matchedOrders.length > 0) {
            const rows = matchedOrders.slice(0, 50).map(o => {
                const dt = o.created_at ? new Date(o.created_at).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
                const st = String(o.status || '').toLowerCase();
                let statusBdg = '';
                if (['delivered', 'completed'].includes(st)) {
                    statusBdg = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">✅ Delivered</span>';
                } else if (['claimed', 'runner_assigned', 'picked_up', 'out_for_delivery'].includes(st)) {
                    statusBdg = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 animate-pulse">🚀 In Transit</span>';
                } else {
                    statusBdg = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-600">${escapeHtml(o.status || 'Unknown')}</span>`;
                }
                const total = o.total ? `₹${Number(o.total).toFixed(0)}` : '—';
                const customer = escapeHtml(o.customer_name || o.user_name || 'Unknown');
                const hostel = escapeHtml(o.hostel_id || o.delivery_hostel || '—');
                return `<tr class="hover:bg-gray-50 transition-colors">
                    <td class="p-3 text-[11px] text-[#5c5f60]">${dt}</td>
                    <td class="p-3 text-xs font-medium text-[#181c1f]">${customer}</td>
                    <td class="p-3 text-xs font-mono text-[#181c1f]">${total}</td>
                    <td class="p-3 text-xs">${hostel}</td>
                    <td class="p-3">${statusBdg}</td>
                </tr>`;
            }).join('');

            historyTableHtml = `
                <div class="glass-panel overflow-hidden">
                    <div class="p-4 border-b border-[#DADCE0] flex items-center justify-between">
                        <h4 class="text-sm font-bold text-[#181c1f] flex items-center gap-2">
                            <span class="material-symbols-outlined text-indigo-600 text-base">receipt_long</span>
                            Order Delivery History
                        </h4>
                        <span class="text-[11px] text-[#5c5f60] font-semibold">${matchedOrders.length} order${matchedOrders.length !== 1 ? 's' : ''} found</span>
                    </div>
                    <div class="overflow-x-auto max-h-[350px] overflow-y-auto">
                        <table class="w-full text-left text-xs border-collapse">
                            <thead class="sticky top-0 bg-[#f7fafd] z-10">
                                <tr class="border-b border-[#DADCE0] text-[#5c5f60] font-semibold uppercase text-[11px]">
                                    <th class="p-3">Date</th>
                                    <th class="p-3">Customer</th>
                                    <th class="p-3">Amount</th>
                                    <th class="p-3">Hostel</th>
                                    <th class="p-3">Status</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-[#DADCE0]">${rows}</tbody>
                        </table>
                    </div>
                    ${matchedOrders.length > 50 ? `<div class="p-3 border-t border-[#DADCE0] bg-gray-50 text-center text-[11px] text-[#5c5f60]">Showing latest 50 of ${matchedOrders.length} orders</div>` : ''}
                </div>`;
        } else {
            historyTableHtml = `
                <div class="glass-panel p-6 text-center text-[#5c5f60]">
                    <span class="material-symbols-outlined text-3xl text-gray-300 mb-2 block">receipt_long</span>
                    <p class="text-xs">No delivery order history found for this employee.</p>
                </div>`;
        }

        contentEl.innerHTML = summaryHtml + historyTableHtml;
    } catch (err) {
        contentEl.innerHTML = summaryHtml + `<div class="glass-panel p-6 text-center text-rose-600 text-xs">Failed to load order history: ${err.message}</div>`;
    }
}

function closeEmployeeHistoryModal() {
    const modal = document.getElementById('modal-emp-history');
    if (modal) modal.classList.add('hidden');
}


// ==========================================
// CAMPUS MULTI-HOSTEL CONTROLLER
// ==========================================
let hostelsCache = [];
let activeAdminHostelFilter = {
    products: 'ALL',
    inventory: 'ALL',
    orders: 'ALL',
    dailyRevenue: 'ALL',
    clientLock: 'ALL'
};

function getActiveAdminHostelFilter(view = 'products') {
    const isOwner = isPlatformOwner(currentAdminProfile);
    const assignedHostels = (currentAdminProfile?.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
        ? currentAdminProfile.assigned_hostels.map(canonicalAdminHostel)
        : (currentAdminProfile?.assigned_hostel_id ? [canonicalAdminHostel(currentAdminProfile.assigned_hostel_id)] : []);

    if (!isOwner && assignedHostels.length === 1) {
        return assignedHostels[0];
    }

    const val = activeAdminHostelFilter[view] || 'ALL';
    if (val && val !== 'ALL') {
        if (!isOwner && assignedHostels.length > 1) {
            const valNorm = normHostelToken(val);
            const matched = assignedHostels.find(h => normHostelToken(h) === valNorm);
            return matched || 'ALL';
        }
        return canonicalAdminHostel(val);
    }
    return 'ALL';
}

function populateHostelDropdowns() {
    const isOwner = isPlatformOwner(currentAdminProfile);
    const assignedHostel = currentAdminProfile && currentAdminProfile.assigned_hostel_id;

    const targetSelects = [
        { id: 'products-hostel-filter', view: 'products', allowAll: true },
        { id: 'inventory-hostel-filter', view: 'inventory', allowAll: true },
        { id: 'orders-hostel-filter', view: 'orders', allowAll: true },
        { id: 'dr-hostel-filter', view: 'dailyRevenue', allowAll: true },
        { id: 'lock-hostel-filter', view: 'clientLock', allowAll: true },
        { id: 'form-product-hostel', view: null, allowAll: false }
    ];

    targetSelects.forEach(cfg => {
        const select = document.getElementById(cfg.id);
        if (!select) return;

        const currentVal = select.value;
        select.innerHTML = '';

        if (cfg.allowAll) {
            const allOpt = document.createElement('option');
            allOpt.value = 'ALL';
            allOpt.textContent = '🏢 All Campus Hostels';
            select.appendChild(allOpt);
        }

        hostelsCache.forEach(h => {
            const opt = document.createElement('option');
            opt.value = h.id;
            const statusLabel = h.status === 'OFF' ? ' [OFF]' : '';
            opt.textContent = `${h.name || h.id} (${h.id})${statusLabel}`;
            select.appendChild(opt);
        });

        // If non-owner manager assigned to hostels or groups
        const myHostels = (currentAdminProfile?.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
            ? currentAdminProfile.assigned_hostels
            : (assignedHostel ? [assignedHostel] : []);

        if (!isOwner && myHostels.length > 0) {
            select.innerHTML = '';
            if (myHostels.length > 1) {
                if (cfg.allowAll) {
                    const allOpt = document.createElement('option');
                    allOpt.value = 'ALL';
                    allOpt.textContent = `🏢 All My Assigned Hostels (${myHostels.length})`;
                    select.appendChild(allOpt);
                }
                myHostels.forEach(hId => {
                    const matched = hostelsCache.find(h => h.id === hId || (h.id && hId && h.id.replace(/[^A-Z0-9]/g, '') === hId.replace(/[^A-Z0-9]/g, '')));
                    const opt = document.createElement('option');
                    opt.value = hId;
                    opt.textContent = `🏢 ${matched?.name || hId} (${hId})`;
                    select.appendChild(opt);
                });
                select.disabled = false;
                const cleanCurrent = currentVal ? String(currentVal).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
                const matchedCurrent = myHostels.find(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanCurrent);
                if (currentVal === 'ALL') {
                    select.value = 'ALL';
                } else if (matchedCurrent) {
                    select.value = matchedCurrent;
                } else {
                    select.value = cfg.allowAll ? 'ALL' : myHostels[0];
                }
            } else {
                const singleId = myHostels[0];
                const matched = hostelsCache.find(h => h.id === singleId || (h.id && singleId && h.id.replace(/[^A-Z0-9]/g, '') === singleId.replace(/[^A-Z0-9]/g, '')));
                const opt = document.createElement('option');
                opt.value = singleId;
                opt.textContent = `🏢 ${matched?.name || singleId} (${singleId})`;
                select.appendChild(opt);
                select.value = singleId;
                select.disabled = true;
            }
            if (cfg.view) activeAdminHostelFilter[cfg.view] = select.value;
        } else {
            select.disabled = false;
            if (currentVal && Array.from(select.options).some(o => o.value === currentVal)) {
                select.value = currentVal;
            } else if (cfg.allowAll) {
                select.value = 'ALL';
            }
        }
    });

    // Keep Employees hostel filter in sync with ONLY active hostels (active by owner)
    const empHostelSelect = document.getElementById('emp-filter-hostel');
    if (empHostelSelect) {
        const curVal = empHostelSelect.value;
        empHostelSelect.innerHTML = '<option value="">🏢 All Stores &amp; Active Hostels</option>';
        const activeHostels = (hostelsCache || []).filter(h => h.status === 'ACTIVE' || h.status === 'active');
        activeHostels.forEach(h => {
            const opt = document.createElement('option');
            opt.value = h.id;
            opt.textContent = `🏢 ${h.name || h.id}`;
            empHostelSelect.appendChild(opt);
        });
        if (curVal && Array.from(empHostelSelect.options).some(o => o.value === curVal)) {
            empHostelSelect.value = curVal;
        }
    }
}

function onProductsHostelFilterChange(val) {
    activeAdminHostelFilter.products = val;
    loadProducts(true);
}

function onInventoryHostelFilterChange(val) {
    activeAdminHostelFilter.inventory = val;
    loadInventory(true);
}

function onOrdersHostelFilterChange(val) {
    activeAdminHostelFilter.orders = val;
    loadOrders();
}

function onDailyRevenueHostelFilterChange(val) {
    activeAdminHostelFilter.dailyRevenue = val || 'ALL';
    if (typeof currentDailyRevenueFilter === 'object') {
        currentDailyRevenueFilter.hostel_id = val || 'ALL';
    }
    loadDailyRevenueView(true);
}

function selectDailyRevenueHostel(hostelId) {
    const current = (currentDailyRevenueFilter.hostel_id || 'ALL').toUpperCase();
    const nextVal = (current === hostelId.toUpperCase()) ? 'ALL' : hostelId;
    const sel = document.getElementById('dr-hostel-filter');
    if (sel) sel.value = nextVal;
    onDailyRevenueHostelFilterChange(nextVal);
}

function renderDashboardHostelCards() {
    const grid = document.getElementById('dash-hostel-cards-grid');
    if (!grid) return;

    if (!hostelsCache || hostelsCache.length === 0) {
        grid.innerHTML = '<div class="col-span-full py-3 text-center text-xs text-[#5c5f60]">Loading campus dark stores...</div>';
        return;
    }

    const isOwner = isPlatformOwner(currentAdminProfile);
    const assignedHostels = (currentAdminProfile?.assigned_hostels && currentAdminProfile.assigned_hostels.length > 0)
        ? currentAdminProfile.assigned_hostels
        : (currentAdminProfile?.assigned_hostel_id ? [currentAdminProfile.assigned_hostel_id] : []);

    let list = hostelsCache;
    if (!isOwner && assignedHostels.length > 0) {
        const allowedSet = new Set(assignedHostels.map(x => x.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')));
        list = hostelsCache.filter(h => h.id && allowedSet.has(h.id.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')));
    }

    grid.innerHTML = list.map(h => {
        const hid = h.id;
        const norm = hid.toLowerCase().replace('-', '');
        const hostelOrders = (ordersCache || []).filter(o => (o.hostel_id || 'BH-13').toLowerCase().replace('-', '') === norm);

        const activeOrdersCount = hostelOrders.filter(o => ['Order Placed', 'Preparing', 'Out for Delivery', 'pending', 'confirmed', 'accepted'].includes(o.status)).length;
        const deliveredOrders = hostelOrders.filter(o => ['Delivered', 'delivered', 'completed', 'Completed'].includes(o.status));
        const deliveredRev = deliveredOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);

        const isActive = h.status === 'ACTIVE';

        return `
            <div class="p-3.5 rounded-xl border ${isActive ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-slate-50/70'} hover:shadow-sm transition-all flex flex-col justify-between space-y-2">
                <div class="flex items-center justify-between">
                    <span class="font-mono font-bold text-xs ${isActive ? 'text-[#0066cc]' : 'text-slate-600'}">${escapeHtml(h.id)}</span>
                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
                        <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}"></span>
                        ${isActive ? 'LIVE' : 'OFF'}
                    </span>
                </div>
                <div>
                    <h4 class="font-bold text-xs text-[#181c1f] truncate">${escapeHtml(h.name || h.id)}</h4>
                    <p class="text-[10px] text-[#5c5f60] truncate">${h.manager_name ? 'Mgr: ' + escapeHtml(h.manager_name) : 'No manager assigned'}</p>
                </div>
                <div class="grid grid-cols-2 gap-1 text-[11px] pt-1 border-t border-slate-200/60">
                    <div>
                        <span class="text-[9px] text-[#5c5f60] block">Active Orders</span>
                        <span class="font-bold text-[#181c1f]">${activeOrdersCount}</span>
                    </div>
                    <div>
                        <span class="text-[9px] text-[#5c5f60] block">Realized</span>
                        <span class="font-bold text-[#137333]">₹${Math.round(deliveredRev).toLocaleString('en-IN')}</span>
                    </div>
                </div>
                <div class="pt-1 flex items-center gap-1.5">
                    <button onclick="filterOrdersByHostel('${escapeHtml(h.id)}')"
                        class="flex-1 py-1 rounded-lg text-[10px] font-bold bg-white hover:bg-blue-50 border border-blue-200 text-[#0066cc] text-center transition-all cursor-pointer">
                        Orders (${hostelOrders.length})
                    </button>
                    <button onclick="filterProductsByHostel('${escapeHtml(h.id)}')"
                        class="flex-1 py-1 rounded-lg text-[10px] font-bold bg-white hover:bg-slate-100 border border-slate-200 text-[#3c4043] text-center transition-all cursor-pointer">
                        Catalog
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function filterOrdersByHostel(hostelId) {
    switchView('orders');
    const sel = document.getElementById('orders-hostel-filter');
    if (sel) sel.value = hostelId;
    onOrdersHostelFilterChange(hostelId);
}

function filterProductsByHostel(hostelId) {
    switchView('products');
    const sel = document.getElementById('products-hostel-filter');
    if (sel) sel.value = hostelId;
    onProductsHostelFilterChange(hostelId);
}

async function loadHostels() {
    try {
        const res = await fetchWithTimeout('/api/admin/hostels', { headers: getAuthHeaders() }, 7000);
        if (res.status === 401) {
            handleAdminAuthError(res);
            return;
        }
        if (res.ok) {
            const data = await res.json();
            hostelsCache = data.hostels || [];
            populateHostelDropdowns();
            renderHostelsTable();
            updateHostelKpis();
            renderDashboardHostelCards();
        }
    } catch (err) {
        console.warn('[Hostels Load Error]:', err);
        showToast('Error loading campus hostels: ' + err.message, 'warning');
    }
}

function updateHostelKpis() {
    const total = hostelsCache.length;
    const active = hostelsCache.filter(h => h.status === 'ACTIVE').length;
    const off = hostelsCache.filter(h => h.status === 'OFF').length;
    const managers = hostelsCache.filter(h => h.store_manager_id).length;

    const elTotal = document.getElementById('stat-hostels-total');
    const elActive = document.getElementById('stat-hostels-active');
    const elOff = document.getElementById('stat-hostels-off');
    const elMgr = document.getElementById('stat-hostels-managers');

    if (elTotal) elTotal.textContent = total;
    if (elActive) elActive.textContent = active;
    if (elOff) elOff.textContent = off;
    if (elMgr) elMgr.textContent = managers;
}

function renderHostelsTable() {
    const tbody = document.getElementById('hostels-table-tbody');
    if (!tbody) return;

    if (!hostelsCache || hostelsCache.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-[#5c5f60]">No campus hostels configured yet. Click "Add New Hostel" above.</td></tr>`;
        return;
    }

    const sortedHostels = [...hostelsCache].sort((a, b) => {
        if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
        if (a.status !== 'ACTIVE' && b.status === 'ACTIVE') return 1;
        return 0;
    });

    tbody.innerHTML = sortedHostels.map(h => {
        const isActive = h.status === 'ACTIVE';
        const statusBadge = isActive
            ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> ACTIVE (Ordering Live)
               </span>`
            : `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-[#ba1a1a] border border-rose-300">
                <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> OFF / PAUSED (Orders Blocked)
               </span>`;

        const managerDisplay = h.manager_name
            ? `<div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-[10px]">
                    ${escapeHtml((h.manager_name[0] || 'M').toUpperCase())}
                </div>
                <div>
                    <p class="font-bold text-[#181c1f] text-[11px]">${escapeHtml(h.manager_name)}</p>
                    <p class="text-[10px] text-[#5c5f60]">${escapeHtml(h.manager_email || '')}</p>
                </div>
               </div>`
            : `<span class="text-[11px] text-[#5c5f60] italic">None Assigned</span>`;

        const createdDate = h.created_at ? new Date(h.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Preset';

        const activeBlocks = Array.isArray(h.blocks) && h.blocks.length > 0 ? h.blocks : ['Block A', 'Block B'];
        const blocksPills = activeBlocks.map(b => `<span class="bg-blue-50 text-[#0066cc] border border-blue-200 px-1.5 py-0.2 rounded text-[10px] font-bold">${escapeHtml(b)}</span>`).join(' ');

        return `
            <tr class="hover:bg-[#f7fafd] transition-colors">
                <td class="p-4 font-mono font-bold text-[#0066cc] text-xs">${escapeHtml(h.id)}</td>
                <td class="p-4">
                    <p class="font-semibold text-xs text-[#181c1f]">${escapeHtml(h.name)}</p>
                    <div class="flex items-center gap-1 flex-wrap mt-1">
                        <span class="text-[10px] text-slate-400 font-semibold">Active Blocks:</span>
                        ${blocksPills}
                    </div>
                </td>
                <td class="p-4">${statusBadge}</td>
                <td class="p-4">${managerDisplay}</td>
                <td class="p-4 text-[#5c5f60] text-[11px]">${createdDate}</td>
                <td class="p-4 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                        <button onclick="toggleHostelStatus('${escapeHtml(h.id)}', '${h.status}')"
                            class="px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${isActive ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100' : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'}"
                            title="${isActive ? 'Pause Storefront (Turn OFF)' : 'Activate Storefront (Turn ON)'}">
                            ${isActive ? '⏸️ Turn OFF' : '▶️ Turn ACTIVE'}
                        </button>
                        <button onclick="openManageBlocksModal('${escapeHtml(h.id)}')"
                            class="px-2 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all"
                            title="Configure Active Blocks for ${escapeHtml(h.name)}">
                            <span class="material-symbols-outlined text-[14px]">apartment</span>
                            <span>Blocks</span>
                        </button>
                        <button onclick="openAssignManagerModal('${escapeHtml(h.id)}', '${escapeHtml(h.name)}', '${h.store_manager_id || ''}')"
                            class="p-1.5 text-purple-700 hover:bg-purple-50 rounded-lg transition-all cursor-pointer" title="Assign Store Manager">
                            <span class="material-symbols-outlined text-[18px]">manage_accounts</span>
                        </button>
                        <button onclick="openHostelModal('${escapeHtml(h.id)}')"
                            class="p-1.5 text-[#5c5f60] hover:text-[#3c4043] hover:bg-[#ebeef2] rounded-lg transition-all cursor-pointer" title="Edit Hostel Details">
                            <span class="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                        <button onclick="deleteHostel('${escapeHtml(h.id)}', '${escapeHtml(h.name)}')"
                            class="p-1.5 text-[#ba1a1a] hover:bg-rose-50 rounded-lg transition-all cursor-pointer" title="Remove Hostel">
                            <span class="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

let editingHostelId = null;

function onPresetHostelSelected(val) {
    if (!val) return;
    const idInput = document.getElementById('form-hostel-id');
    const nameInput = document.getElementById('form-hostel-name');
    if (val === 'CUSTOM') {
        if (idInput && !editingHostelId) {
            idInput.value = '';
            idInput.focus();
        }
        if (nameInput && !editingHostelId) {
            nameInput.value = '';
        }
        return;
    }
    const parts = val.split('|');
    const hId = parts[0];
    const hName = parts[1];
    if (idInput && !editingHostelId) {
        idInput.value = hId || '';
    }
    if (nameInput) {
        nameInput.value = hName || '';
    }
}

function setPresetHostelBlocks(preset) {
    const input = document.getElementById('form-hostel-blocks');
    if (!input) return;
    if (preset === 'ABCD_GATE') {
        input.value = 'Block A, Block B, Block C, Block D, Hostel Main Gate';
    } else if (preset === 'AB_GATE') {
        input.value = 'Block A, Block B, Hostel Main Gate';
    }
}
window.setPresetHostelBlocks = setPresetHostelBlocks;

function openHostelModal(hostelId = null) {
    editingHostelId = hostelId;
    const modal = document.getElementById('modal-hostel');
    const titleEl = document.getElementById('modal-hostel-title');
    const presetSelect = document.getElementById('preset-hostel-select');
    const idInput = document.getElementById('form-hostel-id');
    const nameInput = document.getElementById('form-hostel-name');
    const statusSelect = document.getElementById('form-hostel-status');
    const blocksInput = document.getElementById('form-hostel-blocks');
    const errBox = document.getElementById('hostel-form-error');

    if (errBox) errBox.classList.add('hidden');

    if (hostelId) {
        const h = hostelsCache.find(x => x.id === hostelId);
        if (titleEl) titleEl.textContent = 'Edit Campus Hostel';
        if (idInput) {
            idInput.value = hostelId;
            idInput.disabled = true;
        }
        if (nameInput) nameInput.value = h ? h.name : hostelId;
        if (statusSelect) statusSelect.value = h ? h.status : 'ACTIVE';
        if (blocksInput) {
            blocksInput.value = (Array.isArray(h?.blocks) && h.blocks.length > 0)
                ? h.blocks.join(', ')
                : 'Block A, Block B, Block C, Block D, Hostel Main Gate';
        }

        if (presetSelect) {
            let matched = false;
            for (let opt of presetSelect.options) {
                if (opt.value && opt.value.split('|')[0] === hostelId) {
                    presetSelect.value = opt.value;
                    matched = true;
                    break;
                }
            }
            if (!matched) presetSelect.value = 'CUSTOM';
            presetSelect.disabled = true;
        }
    } else {
        if (titleEl) titleEl.textContent = 'Add Campus Hostel';
        if (presetSelect) {
            presetSelect.value = '';
            presetSelect.disabled = false;
        }
        if (idInput) {
            idInput.value = '';
            idInput.disabled = false;
        }
        if (nameInput) nameInput.value = '';
        if (statusSelect) statusSelect.value = 'ACTIVE';
        if (blocksInput) {
            blocksInput.value = 'Block A, Block B, Block C, Block D, Hostel Main Gate';
        }
    }

    if (modal) modal.classList.remove('hidden');
}

function closeHostelModal() {
    const modal = document.getElementById('modal-hostel');
    if (modal) modal.classList.add('hidden');
    editingHostelId = null;
}

async function submitHostelForm(e) {
    e.preventDefault();
    const idInput = document.getElementById('form-hostel-id');
    const nameInput = document.getElementById('form-hostel-name');
    const statusSelect = document.getElementById('form-hostel-status');
    const blocksInput = document.getElementById('form-hostel-blocks');
    const errBox = document.getElementById('hostel-form-error');
    const saveBtn = document.getElementById('btn-save-hostel');

    const id = (idInput?.value || '').trim().toUpperCase();
    const name = (nameInput?.value || '').trim();
    const status = statusSelect?.value || 'ACTIVE';
    const rawBlocks = (blocksInput?.value || '').trim();
    const blocks = rawBlocks.split(',').map(s => s.trim()).filter(Boolean);

    if (!id || !name) {
        if (errBox) {
            errBox.textContent = 'Hostel ID and Name are required.';
            errBox.classList.remove('hidden');
        }
        return;
    }

    if (saveBtn) saveBtn.disabled = true;

    try {
        const isEdit = Boolean(editingHostelId);
        const url = isEdit ? `/api/admin/hostels/${encodeURIComponent(editingHostelId)}` : '/api/admin/hostels';
        const method = isEdit ? 'PUT' : 'POST';

        const res = await fetch(url, {
            method,
            headers: getAuthHeaders(),
            body: JSON.stringify({ id, name, status, blocks })
        });
        const data = await res.json();
        if (data.success) {
            showToast(isEdit ? `Hostel ${id} updated` : `Hostel ${id} created`, 'success');
            closeHostelModal();
            await loadHostels();
        } else {
            if (errBox) {
                errBox.textContent = data.error || 'Failed to save hostel';
                errBox.classList.remove('hidden');
            }
        }
    } catch (err) {
        if (errBox) {
            errBox.textContent = 'Network error: ' + err.message;
            errBox.classList.remove('hidden');
        }
    } finally {
        if (saveBtn) saveBtn.disabled = false;
    }
}

async function toggleHostelStatus(id, currentStatus) {
    const newStatus = currentStatus === 'ACTIVE' ? 'OFF' : 'ACTIVE';
    const action = newStatus === 'ACTIVE' ? 'activate' : 'deactivate';

    if (newStatus === 'OFF') {
        const confirmPause = confirm(`Turn OFF ordering for ${id}?\n\nExisting product and order data will NOT be deleted, but students will not be able to place new orders from this hostel.`);
        if (!confirmPause) return;
    }

    try {
        const res = await fetch(`/api/admin/hostels/${encodeURIComponent(id)}/${action}`, {
            method: 'PUT',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
            showToast(`Hostel ${id} is now ${newStatus}`, 'success');
            await loadHostels();
        } else {
            showToast(data.error || 'Failed to update hostel status', 'error');
        }
    } catch (err) {
        showToast('Network error: ' + err.message, 'error');
    }
}

async function deleteHostel(id, name) {
    if (!id) return;
    const displayName = name ? `${name} (${id})` : id;
    const confirmed = confirm(`Are you sure you want to remove hostel "${displayName}"?\n\nThis will remove it from the campus hostels list and storefront ordering.`);
    if (!confirmed) return;

    try {
        const res = await fetch(`/api/admin/hostels/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
            showToast(`Hostel ${id} removed successfully`, 'success');
            await loadHostels();
        } else {
            showToast(data.error || 'Failed to remove hostel', 'error');
        }
    } catch (err) {
        showToast('Network error: ' + err.message, 'error');
    }
}

let assigningHostelId = null;

async function openAssignManagerModal(hostelId, hostelName, currentManagerId) {
    assigningHostelId = hostelId;
    const modal = document.getElementById('modal-assign-manager');
    const hostelIdInput = document.getElementById('assign-mgr-hostel-id');
    const hostelNameEl = document.getElementById('assign-mgr-hostel-name');
    const currNameEl = document.getElementById('assign-mgr-curr-name');
    const userSelect = document.getElementById('assign-mgr-user-select');
    const errBox = document.getElementById('assign-mgr-error');
    const removeBtn = document.getElementById('btn-remove-manager');

    if (errBox) errBox.classList.add('hidden');
    if (hostelIdInput) hostelIdInput.value = hostelId;
    if (hostelNameEl) hostelNameEl.textContent = `${hostelName} (${hostelId})`;

    const hostel = hostelsCache.find(x => x.id === hostelId);
    if (currNameEl) {
        currNameEl.textContent = (hostel && hostel.manager_name) ? `${hostel.manager_name} (${hostel.manager_email || ''})` : 'None';
    }

    if (removeBtn) {
        removeBtn.classList.toggle('hidden', !Boolean(currentManagerId || (hostel && hostel.store_manager_id)));
    }

    // Populate userSelect from staff list
    if (userSelect) {
        userSelect.innerHTML = '<option value="">Loading admin staff members...</option>';
        try {
            const res = await fetchWithTimeout('/api/admin/staff', { headers: getAuthHeaders() }, 5000);
            if (res.ok) {
                const data = await res.json();
                const staff = data.staff || [];
                userSelect.innerHTML = '<option value="">Select a Store Manager...</option>';
                staff.forEach(s => {
                    const opt = document.createElement('option');
                    opt.value = s.id;
                    const roleLabel = (s.roles || []).join(', ');
                    opt.textContent = `${s.name || s.email} (${s.email}) - [${roleLabel}]`;
                    if (s.id === currentManagerId || (hostel && hostel.store_manager_id === s.id)) {
                        opt.selected = true;
                    }
                    userSelect.appendChild(opt);
                });
            } else {
                userSelect.innerHTML = '<option value="">Failed to load staff list</option>';
            }
        } catch (e) {
            userSelect.innerHTML = '<option value="">Failed to load staff list</option>';
        }
    }

    if (modal) modal.classList.remove('hidden');
}

function closeAssignManagerModal() {
    const modal = document.getElementById('modal-assign-manager');
    if (modal) modal.classList.add('hidden');
    assigningHostelId = null;
}

async function submitManagerAssignment(e) {
    e.preventDefault();
    const hostelId = assigningHostelId;
    const userSelect = document.getElementById('assign-mgr-user-select');
    const errBox = document.getElementById('assign-mgr-error');
    const saveBtn = document.getElementById('btn-save-assignment');

    const managerId = userSelect?.value;
    if (!hostelId || !managerId) {
        if (errBox) {
            errBox.textContent = 'Please select a staff member to assign.';
            errBox.classList.remove('hidden');
        }
        return;
    }

    if (saveBtn) saveBtn.disabled = true;

    try {
        const res = await fetch(`/api/admin/hostels/${encodeURIComponent(hostelId)}/assign-manager`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({ store_manager_id: managerId })
        });
        const data = await res.json();
        if (data.success) {
            showToast('Store Manager assigned successfully', 'success');
            closeAssignManagerModal();
            await loadHostels();
        } else {
            if (errBox) {
                errBox.textContent = data.error || 'Failed to assign manager';
                errBox.classList.remove('hidden');
            }
        }
    } catch (err) {
        if (errBox) {
            errBox.textContent = 'Network error: ' + err.message;
            errBox.classList.remove('hidden');
        }
    } finally {
        if (saveBtn) saveBtn.disabled = false;
    }
}

async function handleRemoveManager() {
    const hostelId = assigningHostelId;
    if (!hostelId) return;

    if (!confirm(`Unassign the current store manager from hostel ${hostelId}?`)) return;

    try {
        const res = await fetch(`/api/admin/hostels/${encodeURIComponent(hostelId)}/remove-manager`, {
            method: 'PUT',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
            showToast('Manager unassigned', 'info');
            closeAssignManagerModal();
            await loadHostels();
        } else {
            alert(data.error || 'Failed to remove manager');
        }
    } catch (err) {
        alert('Network error: ' + err.message);
    }
}

// Expose functions globally for HTML event handlers
window.populateHostelDropdowns = populateHostelDropdowns;
window.getActiveAdminHostelFilter = getActiveAdminHostelFilter;
window.onProductsHostelFilterChange = onProductsHostelFilterChange;
window.onInventoryHostelFilterChange = onInventoryHostelFilterChange;
window.onOrdersHostelFilterChange = onOrdersHostelFilterChange;
window.loadHostels = loadHostels;
window.openHostelModal = openHostelModal;
window.closeHostelModal = closeHostelModal;
window.submitHostelForm = submitHostelForm;
window.toggleHostelStatus = toggleHostelStatus;
window.openAssignManagerModal = openAssignManagerModal;
window.closeAssignManagerModal = closeAssignManagerModal;
window.submitManagerAssignment = submitManagerAssignment;
window.handleRemoveManager = handleRemoveManager;
window.onDailyRevenueHostelFilterChange = onDailyRevenueHostelFilterChange;
window.selectDailyRevenueHostel = selectDailyRevenueHostel;
window.renderDashboardHostelCards = renderDashboardHostelCards;
window.filterOrdersByHostel = filterOrdersByHostel;
window.filterProductsByHostel = filterProductsByHostel;

// Initial Boot Check: Verify token with server before unlocking UI
async function initAdminAuth() {
    const savedToken = localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token');
    if (!savedToken) {
        showLoginModal();
        return;
    }

    try {
        const res = await fetch('/api/admin/verify', {
            headers: {
                'Authorization': `Bearer ${savedToken}`,
                'x-admin-token': savedToken
            }
        });
        const data = await res.json();
        if (data.success && data.authenticated && data.admin) {
            adminToken = data.token || savedToken;
            try {
                localStorage.setItem('lpuquick_admin_token', adminToken);
                sessionStorage.setItem('lpuquick_admin_token', adminToken);
                localStorage.setItem('lpuquick_admin_profile', JSON.stringify(data.admin));
            } catch (e) {}
            currentAdminProfile = data.admin;
            hideLoginModal();
            if (typeof loadHostels === 'function') {
                loadHostels().catch(() => { });
            }
            const initialView = applyAdminRolePermissions(data.admin);
            switchView(initialView);
            initRealtimeWebSocket();
        } else if (res.status === 401 || res.status === 403) {
            logoutAdmin();
        } else {
            adminToken = null;
            currentAdminProfile = null;
            showLoginModal();
        }
    } catch (err) {
        console.warn('[Admin InitAuth Network Warning]:', err);
        // Fail closed: require server verification before unlocking dashboard UI
        adminToken = null;
        currentAdminProfile = null;
        showLoginModal();
    }
}
initAdminAuth();
updateSoundUI();
checkPushStatus();
updateAdminNotificationsUI();

// Periodic background sync fallback (every 120 seconds when authenticated & visible, preserving Vercel & Supabase free tier)
setInterval(() => {
    if (!adminToken || (typeof document !== 'undefined' && document.hidden)) return;
    if (activeView === 'dashboard' && !adminSupabaseSubscribed) loadDashboard();
    else if (activeView === 'inventory' && !adminSupabaseSubscribed) loadInventory(false);
    else if (activeView === 'products' && !adminSupabaseSubscribed) loadProducts(false);
    syncAdminNotificationsFromServer().catch(() => {});
}, 120000);

if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && adminToken) {
            syncAdminNotificationsFromServer().catch(() => {});
        }
    });
}

// ==========================================
// FINANCIAL INTELLIGENCE & PIN SECURITY CONTROLLER
// ==========================================
let financialToken = null;
try {
    financialToken = sessionStorage.getItem('lpuquick_financial_token');
} catch (e) { }
let financialTimerInterval = null;
let isFinancialConfigured = false;

async function checkFinancialStatus() {
    const finCard = document.getElementById('financial-security-card');
    if (!adminToken || !isPlatformOwner()) {
        if (finCard) finCard.classList.add('hidden');
        return;
    }
    if (finCard) finCard.classList.remove('hidden');

    try {
        const res = await fetch('/api/admin/financial/status', {
            headers: {
                'Authorization': `Bearer ${adminToken}`,
                'x-admin-token': adminToken,
                ...(financialToken ? { 'X-Financial-Token': financialToken } : {})
            }
        });
        const data = await res.json();
        if (data.success) {
            isFinancialConfigured = data.configured;
            updateFinancialUI(data);
            if (data.is_unlocked && financialToken) {
                fetchFinancialData();
                if (activeView === 'daily-revenue') {
                    loadDailyRevenueView();
                }
            } else if (!data.is_unlocked) {
                financialToken = null;
                try { sessionStorage.removeItem('lpuquick_financial_token'); } catch (e) { }
                if (activeView === 'daily-revenue') {
                    loadDailyRevenueView();
                }
            }
        }
    } catch (e) {
        console.error('Error checking financial status:', e);
    }
}

function updateFinancialUI(status) {
    const badge = document.getElementById('fin-badge');
    const desc = document.getElementById('fin-status-desc');
    const icon = document.getElementById('fin-status-icon');
    const valRev = document.getElementById('fin-val-revenue');
    const valProf = document.getElementById('fin-val-profit');
    const timerLabel = document.getElementById('fin-timer-label');
    const btnRelock = document.getElementById('btn-manual-relock');
    const btnUnlock = document.getElementById('btn-unlock-fin');
    const btnUnlockText = document.getElementById('btn-unlock-fin-text');

    if (!badge || !valRev || !valProf) return;

    if (status.is_unlocked && financialToken) {
        badge.textContent = '🔓 UNLOCKED';
        badge.className = 'text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald/10 text-emerald border border-emerald/20';
        if (icon) {
            icon.innerHTML = '<span class="material-symbols-outlined text-xl">lock_open</span>';
            icon.className = 'w-10 h-10 rounded-2xl bg-emerald/10 text-emerald flex items-center justify-center font-bold';
        }
        if (desc) desc.textContent = 'Revenue & Profit decrypted for authorized active session.';
        if (btnUnlock) btnUnlock.classList.add('hidden');
        if (btnRelock) btnRelock.classList.remove('hidden');

        startFinancialTimer(status.expires_in_seconds);
    } else {
        badge.textContent = '🔒 LOCKED';
        badge.className = 'text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 border border-rose-500/20';
        if (icon) {
            icon.innerHTML = '<span class="material-symbols-outlined text-xl">lock</span>';
            icon.className = 'w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center font-bold';
        }
        if (desc) {
            desc.textContent = isFinancialConfigured
                ? 'Revenue & Profit figures are encrypted with PIN security.'
                : 'Financial PIN not configured. Tap PIN Setup to create one.';
        }
        valRev.textContent = '🔒 ••••••';
        valProf.textContent = '🔒 ••••••';
        if (timerLabel) timerLabel.textContent = 'Auto-lock active (Locked)';
        if (btnRelock) btnRelock.classList.add('hidden');
        if (btnUnlock) {
            btnUnlock.classList.remove('hidden');
            if (btnUnlockText) btnUnlockText.textContent = isFinancialConfigured ? 'Unlock with PIN' : 'Set Up PIN';
        }
        stopFinancialTimer();
    }
}

async function fetchFinancialData() {
    if (!adminToken || !financialToken || !isPlatformOwner()) return;
    try {
        const res = await fetch('/api/admin/financial/data', {
            headers: {
                'Authorization': `Bearer ${adminToken}`,
                'x-admin-token': adminToken,
                'X-Financial-Token': financialToken
            }
        });
        const data = await res.json();
        if (data.success && data.metrics) {
            const valRev = document.getElementById('fin-val-revenue');
            const valProf = document.getElementById('fin-val-profit');
            const subRev = document.getElementById('fin-sub-revenue');
            const subProf = document.getElementById('fin-sub-profit');

            if (valRev) valRev.textContent = `₹${(data.metrics.total_revenue || 0).toLocaleString('en-IN')}`;
            if (valProf) valProf.textContent = `₹${(data.metrics.total_profit || 0).toLocaleString('en-IN')}`;
            if (subRev) {
                const count = data.metrics.delivered_orders_count !== undefined
                    ? data.metrics.delivered_orders_count
                    : (data.metrics.completed_orders_count || 0);
                subRev.textContent = `From ${count} delivered orders`;
                subRev.classList.remove('hidden');
            }
            if (subProf) {
                const margin = data.metrics.profit_margin || 0;
                subProf.textContent = `${margin}% Net platform margin`;
                subProf.classList.remove('hidden');
            }
        } else if (data.locked) {
            financialToken = null;
            checkFinancialStatus();
        }
    } catch (e) {
        console.error('Error fetching financial data:', e);
    }
}

function startFinancialTimer(seconds) {
    stopFinancialTimer();
    let remaining = seconds || 900;
    const timerLabel = document.getElementById('fin-timer-label');

    function updateLabel() {
        if (!timerLabel) return;
        const mins = Math.floor(remaining / 60);
        const secs = remaining % 60;
        timerLabel.textContent = `Expires in ${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }

    updateLabel();
    financialTimerInterval = setInterval(() => {
        remaining--;
        if (remaining <= 0) {
            stopFinancialTimer();
            financialToken = null;
            showToast('Financial session expired. Data relocked.', 'warning');
            checkFinancialStatus();
        } else {
            updateLabel();
        }
    }, 1000);
}

function stopFinancialTimer() {
    if (financialTimerInterval) {
        clearInterval(financialTimerInterval);
        financialTimerInterval = null;
    }
}

// Modal open/close handlers
window.openFinancialUnlockModal = function () {
    if (!isFinancialConfigured) {
        openFinancialSetupModal();
        return;
    }
    const modal = document.getElementById('modal-fin-unlock');
    const input = document.getElementById('input-fin-pin');
    const err = document.getElementById('fin-unlock-error');
    if (err) err.classList.add('hidden');
    if (input) {
        input.value = '';
        setTimeout(() => input.focus(), 100);
    }
    if (modal) modal.classList.remove('hidden');
};

window.closeFinancialUnlockModal = function () {
    const modal = document.getElementById('modal-fin-unlock');
    if (modal) modal.classList.add('hidden');
};

window.openFinancialSetupModal = function () {
    const modal = document.getElementById('modal-fin-setup');
    const currentGroup = document.getElementById('fin-setup-current-group');
    const title = document.getElementById('fin-setup-modal-title');
    const err = document.getElementById('fin-setup-error');
    const succ = document.getElementById('fin-setup-success');

    if (err) err.classList.add('hidden');
    if (succ) succ.classList.add('hidden');

    if (currentGroup) {
        if (isFinancialConfigured) {
            currentGroup.classList.remove('hidden');
            if (title) title.textContent = 'Change Financial PIN';
        } else {
            currentGroup.classList.add('hidden');
            if (title) title.textContent = 'Set Up Financial PIN';
        }
    }

    const newPinEl = document.getElementById('input-fin-new-pin');
    const confPinEl = document.getElementById('input-fin-confirm-pin');
    const curPin = document.getElementById('input-fin-current-pin');

    if (newPinEl) newPinEl.value = '';
    if (confPinEl) confPinEl.value = '';
    if (curPin) curPin.value = '';

    if (modal) modal.classList.remove('hidden');
};

window.closeFinancialSetupModal = function () {
    const modal = document.getElementById('modal-fin-setup');
    if (modal) modal.classList.add('hidden');
};

window.submitFinancialUnlock = async function (e) {
    if (e) e.preventDefault();
    const pin = document.getElementById('input-fin-pin')?.value?.trim();
    const err = document.getElementById('fin-unlock-error');
    const btn = document.getElementById('btn-submit-fin-unlock');

    if (!pin) {
        if (err) {
            err.textContent = 'Please enter your 4-6 digit PIN';
            err.classList.remove('hidden');
        }
        return;
    }

    if (btn) btn.disabled = true;
    try {
        const res = await fetch('/api/admin/financial/unlock', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`,
                'x-admin-token': adminToken
            },
            body: JSON.stringify({ pin })
        });
        const data = await res.json();
        if (data.success && data.financial_token) {
            financialToken = data.financial_token;
            try { sessionStorage.setItem('lpuquick_financial_token', financialToken); } catch (e) { }
            closeFinancialUnlockModal();
            showToast('✓ Financial metrics unlocked successfully', 'success');
            checkFinancialStatus();
            if (activeView === 'daily-revenue') {
                loadDailyRevenueView();
            }
        } else {
            if (err) {
                err.textContent = data.error || 'Incorrect PIN';
                err.classList.remove('hidden');
            }
        }
    } catch (err2) {
        if (err) {
            err.textContent = 'Failed to connect to security server';
            err.classList.remove('hidden');
        }
    } finally {
        if (btn) btn.disabled = false;
    }
};

window.submitFinancialSetup = async function (e) {
    if (e) e.preventDefault();
    const curPin = document.getElementById('input-fin-current-pin')?.value?.trim();
    const newPin = document.getElementById('input-fin-new-pin')?.value?.trim();
    const confirmPin = document.getElementById('input-fin-confirm-pin')?.value?.trim();
    const err = document.getElementById('fin-setup-error');
    const succ = document.getElementById('fin-setup-success');
    const btn = document.getElementById('btn-submit-fin-setup');

    if (!newPin || !confirmPin) {
        if (err) {
            err.textContent = 'Both New PIN and Confirm PIN are required';
            err.classList.remove('hidden');
        }
        return;
    }

    if (newPin !== confirmPin) {
        if (err) {
            err.textContent = 'New PIN and Confirm PIN do not match';
            err.classList.remove('hidden');
        }
        return;
    }

    if (btn) btn.disabled = true;
    try {
        const res = await fetch('/api/admin/financial/setup-pin', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`,
                'x-admin-token': adminToken
            },
            body: JSON.stringify({
                current_pin: curPin,
                new_pin: newPin,
                confirm_pin: confirmPin
            })
        });
        const data = await res.json();
        if (data.success) {
            isFinancialConfigured = true;
            if (succ) {
                succ.textContent = 'PIN configured successfully!';
                succ.classList.remove('hidden');
            }
            setTimeout(() => {
                closeFinancialSetupModal();
                showToast('✓ Financial PIN updated and secured', 'success');
                checkFinancialStatus();
            }, 1000);
        } else {
            if (err) {
                err.textContent = data.error || 'Failed to update PIN';
                err.classList.remove('hidden');
            }
        }
    } catch (err2) {
        if (err) {
            err.textContent = 'Server connection error';
            err.classList.remove('hidden');
        }
    } finally {
        if (btn) btn.disabled = false;
    }
};

window.lockFinancialData = async function () {
    if (!adminToken) return;
    try {
        await fetch('/api/admin/financial/lock', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${adminToken}`,
                'x-admin-token': adminToken,
                ...(financialToken ? { 'X-Financial-Token': financialToken } : {})
            }
        });
    } catch (e) { }
    financialToken = null;
    try { sessionStorage.removeItem('lpuquick_financial_token'); } catch (e) { }
    showToast('Financial data locked', 'info');
    checkFinancialStatus();
    if (activeView === 'daily-revenue') {
        loadDailyRevenueView();
    }
};

// Event Listeners for Financial Controls
document.getElementById('btn-unlock-fin')?.addEventListener('click', () => window.openFinancialUnlockModal());
document.getElementById('btn-configure-fin-pin')?.addEventListener('click', () => window.openFinancialSetupModal());
document.getElementById('btn-manual-relock')?.addEventListener('click', () => window.lockFinancialData());

// ============================================================
// DAILY REVENUE & NET PROFIT INTELLIGENCE (OWNER ONLY)
// ============================================================
let currentDailyRevenueFilter = {
    range: 'all',
    startDate: null,
    endDate: null,
    hostel_id: 'ALL'
};
let cachedDailyRevenueData = null;

window.handleDailyRevenuePinAction = function () {
    if (financialToken) {
        if (confirm('Financial intelligence is currently unlocked. Do you want to relock financial metrics immediately?')) {
            window.lockFinancialData();
        }
    } else {
        window.openFinancialUnlockModal();
    }
};

window.setDailyRevenueFilter = function (range) {
    currentDailyRevenueFilter.range = range;
    currentDailyRevenueFilter.startDate = null;
    currentDailyRevenueFilter.endDate = null;

    const startInput = document.getElementById('dr-filter-start-date');
    const endInput = document.getElementById('dr-filter-end-date');
    if (startInput) startInput.value = '';
    if (endInput) endInput.value = '';

    document.querySelectorAll('#dr-filter-pills .dr-pill-btn').forEach(btn => {
        const isTarget = btn.dataset.drRange === range;
        btn.classList.toggle('active', isTarget);
        if (isTarget) {
            btn.className = 'dr-pill-btn active px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap bg-emerald-700 text-white border-emerald-700';
        } else {
            btn.className = 'dr-pill-btn px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap bg-[#f1f4f7] text-[#5c5f60] border-transparent hover:bg-[#e4e7eb]';
        }
    });

    loadDailyRevenueView();
};

window.applyCustomDailyRevenueFilter = function () {
    const startInput = document.getElementById('dr-filter-start-date');
    const endInput = document.getElementById('dr-filter-end-date');
    const start = startInput?.value?.trim();
    const end = endInput?.value?.trim();

    if (!start && !end) {
        showToast('Please select at least a start or end date', 'warning');
        return;
    }

    currentDailyRevenueFilter.range = 'custom';
    currentDailyRevenueFilter.startDate = start || null;
    currentDailyRevenueFilter.endDate = end || null;

    document.querySelectorAll('#dr-filter-pills .dr-pill-btn').forEach(btn => {
        btn.classList.remove('active');
        btn.className = 'dr-pill-btn px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap bg-[#f1f4f7] text-[#5c5f60] border-transparent hover:bg-[#e4e7eb]';
    });

    loadDailyRevenueView();
};

window.filterDailyRevenueTable = function (query) {
    const q = (query || '').trim().toLowerCase();
    const rows = document.querySelectorAll('#dr-days-tbody > tr.dr-day-row');
    let visibleCount = 0;

    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        const matches = !q || text.includes(q);
        row.style.display = matches ? '' : 'none';
        const dateKey = row.dataset.dateKey;
        const detailRow = document.getElementById(`dr-orders-row-${dateKey}`);
        if (detailRow && !matches) {
            detailRow.style.display = 'none';
        }
        if (matches) visibleCount++;
    });

    const countLabel = document.getElementById('dr-days-count-label');
    if (countLabel) {
        countLabel.textContent = q ? `Filtered to ${visibleCount} matching day(s)` : `Showing ${rows.length} recorded delivery date(s)`;
    }
};

window.toggleDailyOrdersDrawer = function (dateKey) {
    const detailRow = document.getElementById(`dr-orders-row-${dateKey}`);
    const toggleBtn = document.getElementById(`dr-toggle-btn-${dateKey}`);
    const icon = toggleBtn?.querySelector('.material-symbols-outlined');

    if (!detailRow) return;
    const isHidden = detailRow.classList.contains('hidden');

    if (isHidden) {
        detailRow.classList.remove('hidden');
        if (icon) icon.textContent = 'expand_less';
        if (toggleBtn) {
            toggleBtn.classList.add('bg-emerald-100', 'text-emerald-900');
        }
    } else {
        detailRow.classList.add('hidden');
        if (icon) icon.textContent = 'expand_more';
        if (toggleBtn) {
            toggleBtn.classList.remove('bg-emerald-100', 'text-emerald-900');
        }
    }
};

async function loadDailyRevenueView(forceRefresh = false) {
    if (!isPlatformOwner()) {
        showToast('Access restricted: Daily Revenue is owner-confidential', 'error');
        switchView('dashboard');
        return;
    }

    const lockedCard = document.getElementById('dr-locked-card');
    const unlockedContainer = document.getElementById('dr-unlocked-container');
    const pinBtn = document.getElementById('dr-btn-pin-toggle');
    const pinIcon = document.getElementById('dr-pin-icon');
    const pinText = document.getElementById('dr-pin-text');
    const tbody = document.getElementById('dr-days-tbody');

    // Update PIN status button display
    if (financialToken) {
        if (pinBtn) {
            pinBtn.className = 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-full px-3.5 py-1.5 text-xs font-bold text-emerald-800 flex items-center gap-1.5 transition-all shadow-xs';
        }
        if (pinIcon) pinIcon.textContent = 'lock_open';
        if (pinText) pinText.textContent = 'PIN Unlocked';
    } else {
        if (pinBtn) {
            pinBtn.className = 'bg-[#f1f4f7] hover:bg-[#e0e3e6] border border-[#DADCE0] rounded-full px-3.5 py-1.5 text-xs font-bold text-[#3c4043] flex items-center gap-1.5 transition-all shadow-xs';
        }
        if (pinIcon) pinIcon.textContent = 'lock';
        if (pinText) pinText.textContent = 'PIN Locked';
    }

    // Build URL query parameters
    const params = new URLSearchParams();
    if (currentDailyRevenueFilter.range) params.set('range', currentDailyRevenueFilter.range);
    if (currentDailyRevenueFilter.startDate) params.set('startDate', currentDailyRevenueFilter.startDate);
    if (currentDailyRevenueFilter.endDate) params.set('endDate', currentDailyRevenueFilter.endDate);
    if (currentDailyRevenueFilter.hostel_id && currentDailyRevenueFilter.hostel_id !== 'ALL') {
        params.set('hostel_id', currentDailyRevenueFilter.hostel_id);
    }
    if (forceRefresh) params.set('_t', Date.now());

    try {
        const headers = {
            'Authorization': `Bearer ${adminToken}`,
            'x-admin-token': adminToken,
            ...(financialToken ? { 'X-Financial-Token': financialToken } : {})
        };

        const res = await fetchWithTimeout(`/api/admin/financial/daily-breakdown?${params.toString()}`, { headers }, 15000);
        const data = await res.json();

        if (data.locked) {
            // PIN authentication is required
            if (lockedCard) lockedCard.classList.remove('hidden');
            if (unlockedContainer) unlockedContainer.classList.add('hidden');
            return;
        }

        if (!data.success) {
            showToast(data.error || 'Failed to load daily revenue data', 'error');
            return;
        }

        // Successfully received daily revenue & profit data
        if (lockedCard) lockedCard.classList.add('hidden');
        if (unlockedContainer) unlockedContainer.classList.remove('hidden');
        cachedDailyRevenueData = data;

        const drSelect = document.getElementById('dr-hostel-filter');
        if (drSelect && currentDailyRevenueFilter.hostel_id) {
            drSelect.value = currentDailyRevenueFilter.hostel_id;
        }

        // Render Campus Hostels Revenue & Orders Comparison Bento Grid
        const hostelCompGrid = document.getElementById('dr-hostel-comparison-grid');
        if (hostelCompGrid && Array.isArray(data.hostel_comparison)) {
            const currentFilterHostel = (currentDailyRevenueFilter.hostel_id || 'ALL').toUpperCase();
            hostelCompGrid.innerHTML = data.hostel_comparison.map(hc => {
                const isSelected = (currentFilterHostel !== 'ALL' && currentFilterHostel === hc.hostel_id.toUpperCase());
                const isActive = hc.status === 'ACTIVE';
                return `
                    <div onclick="selectDailyRevenueHostel('${escapeHtml(hc.hostel_id)}')"
                        class="p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between space-y-2 ${isSelected ? 'border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-500/30 shadow-sm' : 'border-[#DADCE0] bg-white hover:border-emerald-300 hover:bg-[#f7fafd]'}">
                        <div class="flex items-center justify-between">
                            <span class="font-mono font-bold text-xs ${isSelected ? 'text-emerald-800' : 'text-[#0066cc]'}">${escapeHtml(hc.hostel_id)}</span>
                            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
                                <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}"></span>
                                ${isActive ? 'ACTIVE' : 'OFF'}
                            </span>
                        </div>
                        <div>
                            <h4 class="font-bold text-xs text-[#181c1f] truncate">${escapeHtml(hc.hostel_name || hc.hostel_id)}</h4>
                            <p class="text-[10px] text-[#5c5f60]">${hc.delivered_count} delivered (${hc.orders_count} total)</p>
                        </div>
                        <div class="pt-2 border-t border-slate-100 flex items-center justify-between">
                            <span class="text-[10px] text-[#5c5f60]">Realized:</span>
                            <span class="font-bold text-sm text-[#137333]">${hc.formatted_revenue}</span>
                        </div>
                    </div>
                `;
            }).join('');
        }

        // Render Bento KPI Cards
        const summary = data.summary || {};
        const elRev = document.getElementById('dr-kpi-revenue');
        const elProf = document.getElementById('dr-kpi-profit');
        const elCost = document.getElementById('dr-kpi-cost');
        const elMargin = document.getElementById('dr-kpi-margin');
        const elDelivCount = document.getElementById('dr-kpi-delivered-count');
        const elExclCount = document.getElementById('dr-kpi-excluded-count');
        const elDailyAvg = document.getElementById('dr-kpi-daily-avg');
        const elAov = document.getElementById('dr-kpi-aov');

        if (elRev) elRev.textContent = summary.formatted_total_revenue || '₹0';
        if (elProf) elProf.textContent = summary.formatted_total_profit || '₹0';
        if (elCost) elCost.textContent = `Cost: ${summary.formatted_total_cost || '₹0'}`;
        if (elMargin) elMargin.textContent = `${summary.overall_profit_margin || 0}%`;
        if (elDelivCount) elDelivCount.textContent = `${summary.total_delivered_orders || 0} Delivered`;
        if (elExclCount) {
            const excl = summary.total_cancelled_orders || 0;
            elExclCount.textContent = `${excl} cancelled/non-delivered excluded (₹0)`;
        }
        if (elDailyAvg) elDailyAvg.textContent = `${summary.formatted_average_daily_revenue || '₹0'}/day`;
        if (elAov) elAov.textContent = `AOV: ${summary.formatted_average_order_value || '₹0'}`;

        // Render UPI vs Cash KPI Cards
        const elUpiRev = document.getElementById('dr-kpi-upi-revenue');
        const elUpiCount = document.getElementById('dr-kpi-upi-count');
        const elUpiPct = document.getElementById('dr-kpi-upi-pct');
        const elCashRev = document.getElementById('dr-kpi-cash-revenue');
        const elCashCount = document.getElementById('dr-kpi-cash-count');
        const elCashPct = document.getElementById('dr-kpi-cash-pct');

        if (elUpiRev) elUpiRev.textContent = summary.formatted_upi_revenue || '₹0';
        if (elUpiCount) elUpiCount.textContent = `${summary.upi_count || 0} orders`;
        if (elUpiPct) elUpiPct.textContent = `${summary.upi_pct || 0}%`;
        if (elCashRev) elCashRev.textContent = summary.formatted_cash_revenue || '₹0';
        if (elCashCount) elCashCount.textContent = `${summary.cash_count || 0} orders`;
        if (elCashPct) elCashPct.textContent = `${summary.cash_pct || 0}%`;

        // Render Day-wise breakdown table
        const days = data.days || [];
        const countLabel = document.getElementById('dr-days-count-label');
        if (countLabel) {
            countLabel.textContent = `Showing ${days.length} recorded delivery date(s)`;
        }

        if (!tbody) return;
        if (days.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="py-12 text-center text-[#5c5f60]">
                        <span class="material-symbols-outlined text-4xl text-slate-300 block mb-2">event_busy</span>
                        <p class="font-bold text-sm text-[#181c1f]">No successful deliveries in selected date range</p>
                        <p class="text-xs text-[#5c5f60] mt-1">Try selecting "All Time" or adjusting the date filters.</p>
                    </td>
                </tr>
            `;
            return;
        }

        let html = '';
        for (const d of days) {
            const isToday = d.is_today;
            const isYesterday = d.is_yesterday;
            const badgeHtml = isToday
                ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">TODAY</span>`
                : (isYesterday
                    ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-300">YESTERDAY</span>`
                    : '');

            const marginBadgeClass = d.profit_margin >= 30
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                : (d.profit_margin >= 15 ? 'bg-blue-100 text-blue-800 border border-blue-200' : 'bg-slate-100 text-slate-700 border border-slate-200');

            // Audit column showing delivered count and excluded non-delivered
            const auditBadge = `
                <div class="flex items-center justify-center gap-1.5 flex-wrap">
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        ✓ ${d.delivered_count} Delivered
                    </span>
                    ${d.cancelled_count > 0 ? `
                    <span class="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-rose-50 text-rose-700 border border-rose-200" title="Strictly excluded from revenue and profit">
                        ✕ ${d.cancelled_count} Excluded
                    </span>` : ''}
                </div>
            `;

            // Render main day row
            html += `
                <tr class="dr-day-row hover:bg-[#f8fafd] transition-colors" data-date-key="${d.date}">
                    <td class="py-3 px-3">
                        <div class="flex items-center gap-2">
                            <span class="font-bold text-[#181c1f]">${d.display_date}</span>
                            ${badgeHtml}
                        </div>
                        <span class="text-[10px] text-[#5c5f60] font-mono">${d.date}</span>
                    </td>
                    <td class="py-3 px-3 text-center">${auditBadge}</td>
                    <td class="py-3 px-3 text-right font-bold text-[#181c1f] text-sm">${d.formatted_revenue}</td>
                    <td class="py-3 px-3 text-right text-[#5c5f60] font-medium text-xs">${d.formatted_cost}</td>
                    <td class="py-3 px-3 text-right font-black text-emerald-700 text-sm">${d.formatted_profit}</td>
                    <td class="py-3 px-3 text-center">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${marginBadgeClass}">
                            ${d.profit_margin}%
                        </span>
                    </td>
                    <td class="py-3 px-3 text-right text-[#5c5f60] font-medium text-xs">${d.formatted_aov}</td>
                    <td class="py-3 px-3 text-center">
                        <button onclick="toggleDailyOrdersDrawer('${d.date}')" id="dr-toggle-btn-${d.date}"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#3c4043] hover:bg-[#ebeef2] border border-[#DADCE0] transition-all cursor-pointer active:scale-95"
                            title="Inspect itemized orders for this date">
                            <span>${d.delivered_count} order${d.delivered_count !== 1 ? 's' : ''}</span>
                            <span class="material-symbols-outlined text-[16px]">expand_more</span>
                        </button>
                    </td>
                </tr>
            `;

            // Render expandable order drilldown accordion row
            const orderList = d.orders || [];
            let orderRowsHtml = '';

            if (orderList.length === 0) {
                orderRowsHtml = `<div class="p-3 text-center text-xs text-[#5c5f60]">No individual order items recorded.</div>`;
            } else {
                for (const o of orderList) {
                    const itemsDesc = (o.items || []).map(it => `${it.quantity}x ${it.name} (Sell: ₹${it.unit_price} | Cost: ₹${it.cost_price} | Profit: ₹${it.profit})`).join(' • ');
                    orderRowsHtml += `
                        <div class="bg-white rounded-xl p-3 border border-[#DADCE0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs hover:border-emerald-300 transition-colors">
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="font-mono font-bold text-xs text-[#181c1f]">${o.id}</span>
                                    <span class="text-[10px] bg-slate-100 text-[#5c5f60] font-semibold px-2 py-0.5 rounded-full">${o.time_ist || ''}</span>
                                    <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold ${o.payment_type === 'Cash' ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-indigo-100 text-indigo-800 border border-indigo-200'}">${o.payment_type === 'Cash' ? '💵 Cash' : '📱 UPI'}</span>
                                    <span class="text-xs font-bold text-[#181c1f] truncate">${escapeHtml(o.customer_name)}</span>
                                    <span class="text-[11px] text-[#5c5f60] truncate">${escapeHtml(o.delivery_address || '')}</span>
                                </div>
                                <p class="text-[11px] text-[#5c5f60] mt-1 line-clamp-2">${itemsDesc || 'Campus store package'}</p>
                            </div>
                            <div class="flex items-center gap-4 shrink-0 justify-end sm:text-right">
                                <div>
                                    <p class="text-[10px] text-[#5c5f60] uppercase font-bold">Revenue</p>
                                    <p class="text-xs font-bold text-[#181c1f]">₹${o.revenue}</p>
                                </div>
                                <div>
                                    <p class="text-[10px] text-[#5c5f60] uppercase font-bold">Cost</p>
                                    <p class="text-xs font-medium text-[#5c5f60]">₹${o.cost}</p>
                                </div>
                                <div>
                                    <p class="text-[10px] text-emerald-800 uppercase font-bold">Profit</p>
                                    <p class="text-xs font-black text-emerald-700">₹${o.profit}</p>
                                </div>
                                <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                    ${o.margin_pct}%
                                </span>
                            </div>
                        </div>
                    `;
                }
            }

            html += `
                <tr id="dr-orders-row-${d.date}" class="hidden bg-[#f4f7fa] border-b border-[#DADCE0]">
                    <td colspan="8" class="p-4">
                        <div class="space-y-2">
                            <div class="flex items-center justify-between mb-1 text-xs">
                                <span class="font-bold text-[#262a2d] flex items-center gap-1.5">
                                    <span class="material-symbols-outlined text-sm text-emerald-600">receipt</span>
                                    Delivered Orders for ${d.display_date} (${orderList.length})
                                </span>
                                <span class="text-[10px] text-[#5c5f60]">All amounts in Indian Rupee (INR)</span>
                            </div>
                            <div class="grid grid-cols-1 gap-2 max-h-80 overflow-y-auto pr-1">
                                ${orderRowsHtml}
                            </div>
                        </div>
                    </td>
                </tr>
            `;
        }

        tbody.innerHTML = html;
    } catch (err) {
        console.error('Error loading daily revenue view:', err);
        showToast('Network error loading daily revenue', 'error');
    }
}

// ============================================================
// ADVERTISEMENTS & PROMOTIONAL POSTERS ENGINE (ADMIN PANEL)
// ============================================================
let adminPosters = [];
let adminCarouselDelay = 4500;
let adminCarouselAutoplay = true;
let adminCurrentSlide = 0;
let adminSlideInterval = null;
let isCarouselHovered = false;

const ADMIN_GRADIENT_THEMES = {
    emerald: {
        bg: 'linear-gradient(135deg, rgba(6, 78, 59, 0.96) 0%, rgba(4, 120, 87, 0.92) 50%, rgba(16, 185, 129, 0.88) 100%), radial-gradient(ellipse at 85% 20%, rgba(52, 211, 153, 0.35), transparent 65%)',
        pillClass: 'text-emerald-300 bg-black/35 border border-emerald-400/35',
        dot: '<span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]"></span>',
        badgeClass: 'bg-emerald-400/25 text-white border border-emerald-300/30',
        subtitleClass: 'text-emerald-100/95',
        btnColor: '#047857'
    },
    purple: {
        bg: 'linear-gradient(135deg, rgba(59, 7, 100, 0.96) 0%, rgba(88, 28, 135, 0.92) 50%, rgba(126, 34, 206, 0.88) 100%), radial-gradient(ellipse at 85% 20%, rgba(192, 132, 252, 0.4), transparent 65%)',
        pillClass: 'text-purple-200 bg-black/35 border border-purple-400/35',
        dot: '<span class="text-purple-300">🌙</span>',
        badgeClass: 'bg-purple-400/25 text-white border border-purple-300/30',
        subtitleClass: 'text-purple-100/95',
        btnColor: '#581c87'
    },
    amber: {
        bg: 'linear-gradient(135deg, rgba(120, 53, 15, 0.96) 0%, rgba(180, 83, 9, 0.92) 50%, rgba(217, 119, 6, 0.88) 100%), radial-gradient(ellipse at 85% 20%, rgba(251, 191, 36, 0.4), transparent 65%)',
        pillClass: 'text-amber-200 bg-black/35 border border-amber-400/35',
        dot: '<span class="text-amber-300">⚡</span>',
        badgeClass: 'bg-amber-400/25 text-white border border-amber-300/30',
        subtitleClass: 'text-amber-100/95',
        btnColor: '#b45309'
    },
    cyan: {
        bg: 'linear-gradient(135deg, rgba(8, 51, 68, 0.96) 0%, rgba(14, 116, 144, 0.92) 50%, rgba(6, 182, 212, 0.88) 100%), radial-gradient(ellipse at 85% 20%, rgba(103, 232, 249, 0.4), transparent 65%)',
        pillClass: 'text-cyan-200 bg-black/35 border border-cyan-400/35',
        dot: '<span class="text-cyan-300">🛡️</span>',
        badgeClass: 'bg-cyan-400/25 text-white border border-cyan-300/30',
        subtitleClass: 'text-cyan-100/95',
        btnColor: '#0e7490'
    }
};

function getAdminGradientTheme(poster, index) {
    const keys = ['emerald', 'purple', 'amber', 'cyan'];
    const key = (poster.gradient && ADMIN_GRADIENT_THEMES[poster.gradient])
        ? poster.gradient
        : keys[index % keys.length];
    return { key, ...(ADMIN_GRADIENT_THEMES[key] || ADMIN_GRADIENT_THEMES.emerald) };
}

const DEFAULT_ADMIN_POSTERS = [
    {
        id: 'banner_default_1',
        title: 'Corridor Express Snacks & Munchies',
        subtitle: 'Instant noodles, chilled drinks, and snacks delivered right to your hostel room door in 3 minutes.',
        badge: '⚡ 3-MIN ROOM DROP',
        pill: 'CAMPUS GROUND HUB',
        link_url: '#/categories',
        link_text: 'Browse Snacks',
        gradient: 'emerald',
        has_assistant_btn: true,
        image_url: '',
        is_active: true,
        display_order: 1
    },
    {
        id: 'banner_default_2',
        title: 'Late Night Study & Gaming Fuel',
        subtitle: 'Hot magiee, cold drinks, chocolate bars, and crunchy chips ready for your midnight grind.',
        badge: '🌙 TILL 3 AM',
        pill: 'MIDNIGHT FUEL',
        link_url: '#/categories',
        link_text: 'Explore Combos',
        gradient: 'purple',
        has_assistant_btn: false,
        image_url: '',
        is_active: true,
        display_order: 2
    },
    {
        id: 'banner_default_3',
        title: 'Zero Delivery Fees On Every Order',
        subtitle: 'No convenience charges, no minimum order traps. 100% calm commerce delivery.',
        badge: '🎉 ₹0 DELIVERY FEE',
        pill: 'CAMPUS PERK',
        link_url: '#shop-catalog-section',
        link_text: 'Shop Now',
        gradient: 'amber',
        has_assistant_btn: false,
        image_url: '',
        is_active: true,
        display_order: 3
    },
    {
        id: 'banner_default_4',
        title: 'Discreet Tamper-Proof Room Drop',
        subtitle: 'All hostel orders sealed in opaque bags for privacy and peace of mind.',
        badge: '🔒 HOSTEL SAFE',
        pill: '100% PRIVATE',
        link_url: '#shop-catalog-section',
        link_text: 'Order Confidentially',
        gradient: 'cyan',
        has_assistant_btn: false,
        image_url: '',
        is_active: true,
        display_order: 4
    }
];

function escapeHtmlStr(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function loadAdvertisementsView() {
    try {
        let loaded = false;
        try {
            const res = await fetch('/api/admin/advertisements', {
                headers: getAuthHeaders()
            });
            if (res.ok) {
                const data = await res.json();
                if (data.success && Array.isArray(data.posters)) {
                    adminPosters = data.posters;
                    if (data.settings) {
                        if (data.settings.autoplay_delay) {
                            adminCarouselDelay = Math.max(1000, Number(data.settings.autoplay_delay));
                        }
                        if (data.settings.autoplay_enabled !== undefined) {
                            adminCarouselAutoplay = Boolean(data.settings.autoplay_enabled);
                        }
                    }
                    loaded = true;
                }
            }
        } catch (netErr) {
            console.warn('[Advertisements] Network fetch failed, using local cache:', netErr);
        }

        if (!loaded) {
            const cachedPosters = localStorage.getItem('lpuquick_admin_posters');
            const cachedSettings = localStorage.getItem('lpuquick_admin_carousel_settings');
            if (cachedPosters) {
                try { adminPosters = JSON.parse(cachedPosters); } catch (e) { }
            }
            if (cachedSettings) {
                try {
                    const parsed = JSON.parse(cachedSettings);
                    if (parsed.autoplay_delay) adminCarouselDelay = Number(parsed.autoplay_delay);
                    if (parsed.autoplay_enabled !== undefined) adminCarouselAutoplay = Boolean(parsed.autoplay_enabled);
                } catch (e) { }
            }
            if (!adminPosters || adminPosters.length === 0) {
                adminPosters = JSON.parse(JSON.stringify(DEFAULT_ADMIN_POSTERS));
            }
        }

        // Keep sorted by display order
        adminPosters.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

        // Update Slider & Delay Badges
        const slider = document.getElementById('admin-carousel-delay-slider');
        const delayBadge = document.getElementById('admin-delay-display-badge');
        const speedPill = document.getElementById('admin-carousel-speed-pill');
        const delaySeconds = (adminCarouselDelay / 1000).toFixed(1);

        if (slider) slider.value = delaySeconds;
        if (delayBadge) delayBadge.textContent = `${delaySeconds} seconds`;
        if (speedPill) speedPill.textContent = `⚡ ${delaySeconds}s delay`;

        // Update Play/Pause icon
        const playPauseIcon = document.getElementById('admin-carousel-playpause-icon');
        if (playPauseIcon) {
            playPauseIcon.textContent = adminCarouselAutoplay ? 'pause' : 'play_arrow';
        }

        // Update counts
        const navBadge = document.getElementById('nav-ads-badge');
        const countBadge = document.getElementById('admin-posters-count-badge');
        const activeCount = adminPosters.filter(p => p.is_active !== false).length;
        if (navBadge) navBadge.textContent = String(adminPosters.length);
        if (countBadge) countBadge.textContent = `${adminPosters.length} poster${adminPosters.length === 1 ? '' : 's'} (${activeCount} active)`;

        // Render Slides and Grid
        renderAdminCarouselSlides();
        renderAdminPostersGrid();

        // Start Auto-sliding
        adminCurrentSlide = 0;
        updateAdminCarouselView();
        startAdminCarouselAutoSlide();

        // Attach hover & touch listeners once
        initAdminCarouselGestures();
    } catch (err) {
        console.error('[Advertisements] Error loading advertisements view:', err);
        showToast('Error loading advertisements: ' + err.message, 'warning');
    }
}

function renderAdminCarouselSlides() {
    const track = document.getElementById('admin-carousel-track');
    const dotsContainer = document.getElementById('admin-carousel-dots');
    if (!track) return;

    const activePosters = adminPosters.filter(p => p.is_active !== false);

    if (activePosters.length === 0) {
        track.innerHTML = `
            <div class="hero-carousel-slide flex-shrink-0 flex items-center justify-center p-8 text-center text-white"
                style="min-width: 100% !important; max-width: 100% !important; flex-shrink: 0 !important; width: 100% !important; min-height: 220px; background: linear-gradient(135deg, #1e293b, #0f172a);">
                <div class="space-y-2">
                    <span class="material-symbols-outlined text-4xl text-emerald-400 animate-bounce">add_photo_alternate</span>
                    <h3 class="text-lg font-bold">No Active Posters In Carousel</h3>
                    <p class="text-xs text-slate-400 max-w-sm">Add or enable image posters below to display them here with live auto-sliding.</p>
                    <button type="button" onclick="openPosterModal()" class="mt-2 px-4 py-1.5 rounded-full bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-500 shadow-md">
                        + Add Image Poster
                    </button>
                </div>
            </div>`;
        if (dotsContainer) dotsContainer.innerHTML = '';
        const counter = document.getElementById('admin-carousel-counter');
        if (counter) counter.textContent = '0 Slides Active';
        return;
    }

    // Render each slide exactly matching customer home page aesthetic
    track.innerHTML = activePosters.map((poster, index) => {
        const isStoreAnnounce = poster.type === 'store_announce' || poster.poster_type === 'store_announce' || (poster.image_url && (poster.is_full_poster || (!poster.subtitle && !poster.pill && !poster.badge)));
        const imageUrl = poster.image_url ? poster.image_url : '';
        const linkText = escapeHtmlStr(poster.link_text || 'Shop Now');
        const showButton = poster.show_button !== false && Boolean(poster.link_text && poster.link_text.trim() !== '');

        if (isStoreAnnounce && imageUrl) {
            return `
                <div class="hero-carousel-slide hero-carousel-slide-announce flex-shrink-0"
                    style="min-width: 100% !important; max-width: 100% !important; flex-shrink: 0 !important; width: 100% !important; box-sizing: border-box !important; position: relative !important; overflow: hidden; border-radius: inherit; padding: 0 !important; display: block !important; min-height: 240px; height: 240px; cursor: pointer;">
                    
                    <!-- 100% Full Edge-to-Edge Poster Graphic (Full poster, completely fills slide) -->
                    <img src="${escapeHtmlStr(safeUrl(imageUrl, ''))}" alt="${escapeHtmlStr(poster.title || 'Store Announcement')}"
                        class="announce-img w-full h-full object-cover object-center transition-transform duration-500 hover:scale-[1.01]"
                        style="width: 100%; height: 100%; object-fit: cover; object-position: center; display: block;"
                        onerror="this.style.display='none'">
                    
                    ${showButton ? `
                        <div class="absolute bottom-3.5 left-4 sm:bottom-4 sm:left-6 z-10 pointer-events-auto">
                            <span class="clay-btn text-xs sm:text-sm px-4 py-1.5 sm:px-5 sm:py-2 rounded-full inline-flex items-center gap-1.5 shadow-xl font-black"
                                style="background: #ffffff !important; color: #0f172a !important; font-weight: 900 !important; border: 1px solid rgba(255,255,255,0.7) !important;">
                                <span style="color: #0f172a !important; font-weight: 900 !important;">${linkText}</span>
                                <svg class="w-3.5 h-3.5" style="color: #0f172a !important;" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>
                            </span>
                        </div>
                    ` : ''}

                    <div class="absolute top-3 right-3 z-10 flex items-center gap-1.5 pointer-events-none">
                        <span class="text-[9px] font-bold text-white bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-full">
                            📢 Full Poster
                        </span>
                        <span class="text-[10px] font-semibold text-white/90 bg-black/60 backdrop-blur-sm px-2.5 py-0.5 rounded-full">
                            Slide #${index + 1}
                        </span>
                    </div>
                </div>`;
        }

        // Campus Promotion (Picture 1 style)
        const title = escapeHtmlStr(poster.title || 'Campus Promotion');
        const pill = escapeHtmlStr(poster.pill || 'CAMPUS PERK');
        const badge = escapeHtmlStr(poster.badge || '⚡ INSTANT DELIVERY');
        const subtitle = escapeHtmlStr(poster.subtitle || '');
        const theme = getAdminGradientTheme(poster, index);

        return `
            <div class="hero-carousel-slide hero-carousel-slide-promo flex-shrink-0"
                style="min-width: 100% !important; max-width: 100% !important; flex-shrink: 0 !important; width: 100% !important; box-sizing: border-box !important; position: relative !important; padding: 1.5rem 1.5rem 2rem 1.5rem; min-height: 230px; height: 230px; display: flex; flex-direction: column; justify-content: space-between; color: #ffffff; cursor: pointer; overflow: hidden; background: ${theme.bg};">
                
                ${imageUrl ? `
                    <img src="${escapeHtmlStr(safeUrl(imageUrl, ''))}" alt="${title}" class="absolute inset-0 w-full h-full object-cover z-0 transition-transform duration-700 hover:scale-105" style="filter: brightness(0.72);" onerror="this.style.display='none'">
                    <div class="absolute inset-0 bg-gradient-to-r from-black/85 via-black/45 to-transparent z-[1]"></div>
                ` : ''}

                <div class="space-y-2 max-w-lg z-10 relative">
                    <div class="flex items-center gap-2 flex-wrap">
                        ${pill ? `
                            <span class="clay-pill px-3 py-0.5 text-[10px] font-black ${theme.pillClass} flex items-center gap-1.5 backdrop-blur-md rounded-full">
                                ${theme.dot || ''}
                                <span>${pill}</span>
                            </span>` : ''}
                        ${badge ? `
                            <span class="liquid-badge text-[10px] font-black px-2.5 py-0.5 shadow-sm ${theme.badgeClass} backdrop-blur-md rounded-full">
                                ${badge}
                            </span>` : ''}
                    </div>
                    <h2 class="text-xl sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-tight drop-shadow-sm">
                        ${title}
                    </h2>
                    ${subtitle ? `
                        <p class="text-xs sm:text-sm ${theme.subtitleClass} font-medium leading-relaxed max-w-md drop-shadow-sm">
                            ${subtitle}
                        </p>` : ''}
                </div>

                <div class="pt-3 z-10 relative flex items-center gap-2.5">
                    <span class="clay-btn text-xs px-4 py-2 rounded-full inline-flex items-center gap-1.5 shadow-md"
                        style="background: #ffffff !important; color: ${theme.btnColor} !important; font-weight: 800 !important;">
                        <span style="color: ${theme.btnColor} !important; font-weight: 800 !important;">${linkText}</span>
                        <svg class="w-3.5 h-3.5" style="color: ${theme.btnColor} !important;" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>
                    </span>
                    <span class="text-[9px] font-bold text-white bg-black/40 backdrop-blur-sm px-2 py-0.5 rounded-full ml-auto">
                        🏷️ Campus Promo
                    </span>
                    <span class="text-[10px] font-semibold text-white/80 bg-black/40 backdrop-blur-sm px-2.5 py-1 rounded-full">
                        Slide #${index + 1}
                    </span>
                </div>
            </div>`;
    }).join('');

    // Render dots
    if (dotsContainer) {
        dotsContainer.innerHTML = activePosters.map((_, idx) => `
            <button type="button" class="hero-carousel-dot ${idx === adminCurrentSlide ? 'active' : ''}"
                onclick="goToAdminSlide(${idx})"
                data-slide-index="${idx}"
                aria-label="Slide ${idx + 1}"
                style="width: ${idx === adminCurrentSlide ? '22px' : '8px'}; height: 8px; border-radius: 9999px; background: ${idx === adminCurrentSlide ? '#ffffff' : 'rgba(255,255,255,0.45)'}; transition: all 0.25s ease; border: none; cursor: pointer;"></button>
        `).join('');
    }
}

function updateAdminCarouselView() {
    const track = document.getElementById('admin-carousel-track');
    if (!track) return;

    const activePosters = adminPosters.filter(p => p.is_active !== false);
    const totalSlides = activePosters.length;

    if (totalSlides <= 1) {
        adminCurrentSlide = 0;
        track.style.transform = 'translateX(0%)';
    } else {
        if (adminCurrentSlide >= totalSlides) adminCurrentSlide = 0;
        if (adminCurrentSlide < 0) adminCurrentSlide = totalSlides - 1;
        track.style.transform = `translateX(-${adminCurrentSlide * 100}%)`;
    }

    // Update dots
    const dots = document.querySelectorAll('#admin-carousel-dots .hero-carousel-dot');
    dots.forEach((dot, idx) => {
        const isActive = idx === adminCurrentSlide;
        dot.classList.toggle('active', isActive);
        dot.style.width = isActive ? '22px' : '8px';
        dot.style.background = isActive ? '#ffffff' : 'rgba(255,255,255,0.45)';
    });

    // Update Counter
    const counter = document.getElementById('admin-carousel-counter');
    if (counter) {
        counter.textContent = totalSlides > 0 ? `Slide ${adminCurrentSlide + 1} of ${totalSlides}` : '0 Slides';
    }
}

function nextAdminSlide() {
    const activePosters = adminPosters.filter(p => p.is_active !== false);
    if (activePosters.length <= 1) return;
    adminCurrentSlide = (adminCurrentSlide + 1) % activePosters.length;
    updateAdminCarouselView();
}

function prevAdminSlide() {
    const activePosters = adminPosters.filter(p => p.is_active !== false);
    if (activePosters.length <= 1) return;
    adminCurrentSlide = (adminCurrentSlide - 1 + activePosters.length) % activePosters.length;
    updateAdminCarouselView();
}

function goToAdminSlide(idx) {
    adminCurrentSlide = idx;
    updateAdminCarouselView();
    if (adminCarouselAutoplay && !isCarouselHovered) {
        startAdminCarouselAutoSlide();
    }
}

function startAdminCarouselAutoSlide() {
    stopAdminCarouselAutoSlide();
    const activePosters = adminPosters.filter(p => p.is_active !== false);
    if (!adminCarouselAutoplay || activePosters.length <= 1 || isCarouselHovered) return;

    const delay = Math.max(1000, Number(adminCarouselDelay) || 4500);
    adminSlideInterval = setInterval(nextAdminSlide, delay);
}

function stopAdminCarouselAutoSlide() {
    if (adminSlideInterval) {
        clearInterval(adminSlideInterval);
        adminSlideInterval = null;
    }
}

function toggleAdminCarouselAutoplay() {
    adminCarouselAutoplay = !adminCarouselAutoplay;
    const icon = document.getElementById('admin-carousel-playpause-icon');
    if (icon) icon.textContent = adminCarouselAutoplay ? 'pause' : 'play_arrow';

    if (adminCarouselAutoplay) {
        startAdminCarouselAutoSlide();
        showToast('Auto-sliding resumed', 'info');
    } else {
        stopAdminCarouselAutoSlide();
        showToast('Auto-sliding paused for review', 'info');
    }
}

let adminDelaySaveTimer = null;

function handleAdminDelaySlider(val) {
    const sec = Math.max(1.0, Math.min(12.0, Number(val)));
    adminCarouselDelay = Math.round(sec * 1000);

    const delayBadge = document.getElementById('admin-delay-display-badge');
    const speedPill = document.getElementById('admin-carousel-speed-pill');

    if (delayBadge) delayBadge.textContent = `${sec.toFixed(1)} seconds`;
    if (speedPill) speedPill.textContent = `⚡ ${sec.toFixed(1)}s delay`;

    // Restart timer with new delay immediately
    if (adminCarouselAutoplay && !isCarouselHovered) {
        startAdminCarouselAutoSlide();
    }

    // Auto-save quietly after 700ms so changes sync in real-time even without clicking save
    clearTimeout(adminDelaySaveTimer);
    adminDelaySaveTimer = setTimeout(() => {
        saveAdminCarouselSettingsQuietly();
    }, 700);
}

function setAdminDelayPreset(sec) {
    const slider = document.getElementById('admin-carousel-delay-slider');
    if (slider) slider.value = sec;
    handleAdminDelaySlider(sec);
}

async function saveAdminCarouselSettingsQuietly() {
    try {
        const payload = {
            autoplay_delay: adminCarouselDelay,
            autoplay_enabled: adminCarouselAutoplay
        };
        localStorage.setItem('lpuquick_admin_carousel_settings', JSON.stringify(payload));
        notifyLocalAdsUpdated();

        await fetch('/api/admin/advertisements/settings', {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });
    } catch (e) { }
}

async function saveAdminCarouselSettings() {
    clearTimeout(adminDelaySaveTimer);
    try {
        const payload = {
            autoplay_delay: adminCarouselDelay,
            autoplay_enabled: adminCarouselAutoplay
        };

        localStorage.setItem('lpuquick_admin_carousel_settings', JSON.stringify(payload));
        notifyLocalAdsUpdated();

        try {
            await fetch('/api/admin/advertisements/settings', {
                method: 'POST',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
        } catch (netErr) {
            console.warn('[Advertisements] Server settings save offline fallback:', netErr);
        }

        const sec = (adminCarouselDelay / 1000).toFixed(1);
        showToast(`✓ Carousel sliding delay saved at ${sec} seconds!`, 'success');
    } catch (err) {
        showToast('Failed to save settings: ' + err.message, 'warning');
    }
}

let adminCarouselGesturesAttached = false;
function initAdminCarouselGestures() {
    if (adminCarouselGesturesAttached) return;
    const carouselEl = document.getElementById('admin-hero-banner-carousel');
    if (!carouselEl) return;

    adminCarouselGesturesAttached = true;

    carouselEl.addEventListener('mouseenter', () => {
        isCarouselHovered = true;
        stopAdminCarouselAutoSlide();
    });

    carouselEl.addEventListener('mouseleave', () => {
        isCarouselHovered = false;
        if (adminCarouselAutoplay) startAdminCarouselAutoSlide();
    });

    let touchStart = 0;
    carouselEl.addEventListener('touchstart', (e) => {
        touchStart = e.changedTouches[0].screenX;
        stopAdminCarouselAutoSlide();
    }, { passive: true });

    carouselEl.addEventListener('touchend', (e) => {
        const touchEnd = e.changedTouches[0].screenX;
        if (touchStart - touchEnd > 45) nextAdminSlide();
        else if (touchEnd - touchStart > 45) prevAdminSlide();
        if (adminCarouselAutoplay && !isCarouselHovered) startAdminCarouselAutoSlide();
    }, { passive: true });
}

function renderAdminPostersGrid() {
    const grid = document.getElementById('admin-posters-grid');
    if (!grid) return;

    if (adminPosters.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full p-8 text-center bg-white rounded-2xl border border-dashed border-[#DADCE0]">
                <span class="material-symbols-outlined text-4xl text-slate-400">image_not_supported</span>
                <p class="font-bold text-sm text-[#181c1f] mt-1">No posters added yet</p>
                <p class="text-xs text-[#5c5f60] mb-3">Upload your first promotional banner poster image.</p>
                <button type="button" onclick="openPosterModal()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm">
                    + Upload First Poster
                </button>
            </div>`;
        return;
    }

    let cardsHtml = adminPosters.map((poster, index) => {
        const isStoreAnnounce = poster.type === 'store_announce' || poster.poster_type === 'store_announce' || (poster.image_url && (poster.is_full_poster || (!poster.subtitle && !poster.pill && !poster.badge)));
        const title = escapeHtmlStr(poster.title || (isStoreAnnounce ? 'Store Announcement' : 'Untitled Poster'));
        const badge = escapeHtmlStr(poster.badge || '');
        const pill = escapeHtmlStr(poster.pill || '');
        const subtitle = escapeHtmlStr(poster.subtitle || '');
        const imageUrl = poster.image_url ? poster.image_url : '';
        const isActive = poster.is_active !== false;
        const theme = getAdminGradientTheme(poster, index);

        return `
            <div class="bg-white rounded-2xl border ${isActive ? 'border-[#DADCE0]' : 'border-dashed border-slate-300 opacity-75'} shadow-sm overflow-hidden flex flex-col transition-all hover:shadow-md group">
                <!-- Thumbnail with Status Badges -->
                <div class="relative w-full h-36 overflow-hidden flex items-center justify-center p-2.5" style="background: ${isStoreAnnounce ? '#090d16' : theme.bg};">
                    ${(isStoreAnnounce && imageUrl) ? `
                        <img src="${imageUrl}" alt="${title}" class="absolute inset-0 w-full h-full object-cover blur-md opacity-35 pointer-events-none" aria-hidden="true" onerror="this.style.display='none'">
                        <img src="${imageUrl}" alt="${title}" class="relative z-[2] w-full h-full object-contain transition-transform duration-500 group-hover:scale-105" onerror="this.style.display='none'">
                    ` : (imageUrl ? `
                        <img src="${imageUrl}" alt="${title}" class="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" onerror="this.style.display='none'">
                        <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30"></div>
                    ` : `
                        <div class="space-y-1 text-center z-10">
                            <span class="text-[10px] font-black px-2 py-0.5 rounded-full ${theme.badgeClass}">${badge || theme.key.toUpperCase()}</span>
                            <h5 class="text-xs font-bold text-white drop-shadow-sm">${title}</h5>
                        </div>
                    `)}
                    
                    <!-- Top Badges -->
                    <div class="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none z-10">
                        <span class="text-[10px] font-black px-2 py-0.5 rounded-full ${isActive ? 'bg-emerald-600 text-white shadow-sm' : 'bg-slate-700 text-slate-300'}">
                            ${isActive ? '● ACTIVE' : '○ PAUSED'}
                        </span>
                        <div class="flex items-center gap-1">
                            <span class="text-[9px] font-black px-2 py-0.5 rounded-full ${isStoreAnnounce ? 'bg-amber-500 text-white' : 'bg-purple-600 text-white'} shadow-sm">
                                ${isStoreAnnounce ? '📢 ANNOUNCE' : '🏷️ PROMO'}
                            </span>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-sm">
                                #${poster.display_order || index + 1}
                            </span>
                        </div>
                    </div>

                    <!-- Bottom Overlay Text if Image is Present & Campus Promo -->
                    ${(!isStoreAnnounce && imageUrl) ? `
                        <div class="absolute bottom-2 left-2.5 right-2.5 z-10">
                            ${badge ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/20 text-white backdrop-blur-xs">${badge}</span>` : ''}
                            <h4 class="font-bold text-white text-xs truncate drop-shadow-sm mt-0.5">${title}</h4>
                        </div>
                    ` : ''}
                </div>

                <!-- Body Details -->
                <div class="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                    <div>
                        <div class="flex items-center justify-between text-[11px] text-[#5c5f60] mb-1">
                            <h4 class="font-bold text-[#181c1f] text-xs truncate max-w-[170px]" title="${title}">${title}</h4>
                            <span class="text-[9px] ${isStoreAnnounce ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-purple-50 text-purple-800 border border-purple-200'} px-1.5 py-0.5 rounded font-bold">
                                ${isStoreAnnounce ? '1-Button Image' : (pill || 'Campus Perk')}
                            </span>
                        </div>
                        <div class="text-[11px] text-[#74777a] truncate">
                            <span class="font-medium text-[#5c5f60]">Target:</span> ${escapeHtmlStr(poster.link_url || '#shop-catalog-section')}
                        </div>
                        ${(!isStoreAnnounce && subtitle) ? `<p class="text-[11px] text-[#5c5f60] line-clamp-2 mt-1">${subtitle}</p>` : ''}
                    </div>

                    <!-- Action Toolbar -->
                    <div class="pt-2 border-t border-[#f1f4f7] flex items-center justify-between gap-1">
                        <!-- Reorder buttons -->
                        <div class="flex items-center gap-1">
                            <button type="button" onclick="movePosterOrder('${poster.id}', -1)" title="Move earlier in carousel"
                                class="p-1 rounded-lg border border-[#DADCE0] hover:bg-[#f1f4f7] text-[#5c5f60] text-xs flex items-center justify-center">
                                <span class="material-symbols-outlined text-sm">arrow_upward</span>
                            </button>
                            <button type="button" onclick="movePosterOrder('${poster.id}', 1)" title="Move later in carousel"
                                class="p-1 rounded-lg border border-[#DADCE0] hover:bg-[#f1f4f7] text-[#5c5f60] text-xs flex items-center justify-center">
                                <span class="material-symbols-outlined text-sm">arrow_downward</span>
                            </button>
                        </div>

                        <div class="flex items-center gap-1">
                            <!-- Toggle Active/Pause -->
                            <button type="button" onclick="togglePosterActive('${poster.id}')"
                                class="px-2.5 py-1 rounded-lg text-xs font-bold border ${isActive ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100' : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'} transition-all"
                                title="${isActive ? 'Pause poster from appearing in carousel' : 'Activate poster in carousel'}">
                                ${isActive ? 'Pause' : 'Activate'}
                            </button>

                            <!-- Edit Button -->
                            <button type="button" onclick="openPosterModal('${poster.id}')"
                                class="p-1.5 rounded-lg border border-[#DADCE0] hover:bg-[#f1f4f7] text-[#181c1f]" title="Edit poster">
                                <span class="material-symbols-outlined text-sm">edit</span>
                            </button>

                            <!-- Delete Button -->
                            <button type="button" onclick="quickDeletePoster('${poster.id}')"
                                class="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600" title="Delete poster">
                                <span class="material-symbols-outlined text-sm">delete</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;
    }).join('');

    // Add New Poster Dropzone Card at end of grid
    cardsHtml += `
        <div onclick="openPosterModal()"
            class="rounded-2xl border-2 border-dashed border-[#DADCE0] hover:border-emerald-500 hover:bg-emerald-50/20 p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all min-h-[220px] group">
            <div class="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                <span class="material-symbols-outlined text-2xl">add_photo_alternate</span>
            </div>
            <h4 class="font-bold text-xs sm:text-sm text-[#181c1f]">Upload Image Poster</h4>
            <p class="text-[11px] text-[#5c5f60] mt-1">Add new promotion to the carousel</p>
        </div>`;

    grid.innerHTML = cardsHtml;
}

// ================= POSTER MODAL (ADD / EDIT & IMAGE UPLOAD) =================
function handlePosterFileSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
        alert('Please select an image file (PNG, JPG, WEBP, GIF).');
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const maxDim = 1200;
            let width = img.width;
            let height = img.height;
            if (width > maxDim || height > maxDim) {
                if (width > height) {
                    height = Math.round((height * maxDim) / width);
                    width = maxDim;
                } else {
                    width = Math.round((width * maxDim) / height);
                    height = maxDim;
                }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.85);

            const preview = document.getElementById('poster-img-preview');
            const placeholder = document.getElementById('poster-img-placeholder');
            const removeBtn = document.getElementById('btn-remove-poster-img');
            const urlInput = document.getElementById('form-poster-image-url');

            if (preview) {
                preview.src = compressed;
                preview.classList.remove('hidden');
            }
            if (placeholder) placeholder.classList.add('hidden');
            if (removeBtn) removeBtn.classList.remove('hidden');
            if (urlInput) urlInput.value = compressed;
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function handlePosterUrlInput(url) {
    const trimmed = (url || '').trim();
    const preview = document.getElementById('poster-img-preview');
    const placeholder = document.getElementById('poster-img-placeholder');
    const removeBtn = document.getElementById('btn-remove-poster-img');

    if (trimmed) {
        if (preview) {
            preview.src = trimmed;
            preview.classList.remove('hidden');
        }
        if (placeholder) placeholder.classList.add('hidden');
        if (removeBtn) removeBtn.classList.remove('hidden');
    }
}

function clearPosterImage() {
    const preview = document.getElementById('poster-img-preview');
    const placeholder = document.getElementById('poster-img-placeholder');
    const removeBtn = document.getElementById('btn-remove-poster-img');
    const urlInput = document.getElementById('form-poster-image-url');
    const fileInput = document.getElementById('form-poster-file');

    if (preview) {
        preview.src = '';
        preview.classList.add('hidden');
    }
    if (placeholder) placeholder.classList.remove('hidden');
    if (removeBtn) removeBtn.classList.add('hidden');
    if (urlInput) urlInput.value = '';
    if (fileInput) fileInput.value = '';
}

function initPosterDropzone() {
    const box = document.getElementById('poster-img-preview-box');
    if (!box || box.dataset.dropzoneAttached) return;
    box.dataset.dropzoneAttached = 'true';

    ['dragenter', 'dragover'].forEach(eventName => {
        box.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            box.classList.add('border-emerald-500', 'bg-emerald-50/40');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        box.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            box.classList.remove('border-emerald-500', 'bg-emerald-50/40');
        }, false);
    });

    box.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt?.files;
        if (files && files.length > 0) {
            handlePosterFileSelect({ target: { files: [files[0]] } });
        }
    }, false);
}

function setPosterType(type) {
    const hiddenType = document.getElementById('form-poster-type');
    if (hiddenType) hiddenType.value = type;

    const btnAnnounce = document.getElementById('btn-type-store-announce');
    const btnPromo = document.getElementById('btn-type-campus-promotion');
    const descText = document.getElementById('type-description-text');
    const storeFields = document.getElementById('store-announce-fields');
    const promoFields = document.getElementById('campus-promotion-fields');
    const labelImage = document.getElementById('label-poster-image');
    const uploadHelp = document.getElementById('upload-help-text');
    const modalTitle = document.getElementById('modal-poster-title');

    if (type === 'store_announce') {
        if (btnAnnounce) {
            btnAnnounce.className = 'flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-bold text-xs transition-all shadow-sm bg-white text-emerald-700';
        }
        if (btnPromo) {
            btnPromo.className = 'flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-bold text-xs transition-all text-slate-600 hover:text-slate-900';
        }
        if (descText) {
            descText.textContent = "Full plain image announcement with 1 button (Picture 1). Shows the complete image with zero cropping or dark overlay.";
        }
        if (storeFields) storeFields.classList.remove('hidden');
        if (promoFields) promoFields.classList.add('hidden');
        if (labelImage) {
            labelImage.innerHTML = 'Announcement Graphic Image * <span class="text-emerald-700 font-bold">(Full Image)</span>';
        }
        if (uploadHelp) {
            uploadHelp.textContent = 'PNG, JPG, WEBP, GIF (widescreen 3:1 or 16:9 banner recommended)';
        }
        if (modalTitle) {
            modalTitle.textContent = editingPosterId ? 'Edit Store Announcement' : 'Add Store Announcement';
        }
    } else {
        if (btnPromo) {
            btnPromo.className = 'flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-bold text-xs transition-all shadow-sm bg-white text-purple-700';
        }
        if (btnAnnounce) {
            btnAnnounce.className = 'flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-bold text-xs transition-all text-slate-600 hover:text-slate-900';
        }
        if (descText) {
            descText.textContent = "Styled promotional card with gradient background, badges, title, description, and button (Picture 3).";
        }
        if (storeFields) storeFields.classList.add('hidden');
        if (promoFields) promoFields.classList.remove('hidden');
        if (labelImage) {
            labelImage.innerHTML = 'Background Image <span class="text-slate-500 font-normal">(Optional background for card)</span>';
        }
        if (uploadHelp) {
            uploadHelp.textContent = 'PNG, JPG, WEBP, GIF (optional background)';
        }
        if (modalTitle) {
            modalTitle.textContent = editingPosterId ? 'Edit Campus Promotion' : 'Add Campus Promotion';
        }
    }
}

function toggleAnnounceButtonInputs(show) {
    const inputs = document.getElementById('announce-button-inputs');
    if (inputs) {
        if (show) inputs.classList.remove('opacity-40', 'pointer-events-none');
        else inputs.classList.add('opacity-40', 'pointer-events-none');
    }
}

function openPosterModal(posterId = null) {
    editingPosterId = posterId;
    const modal = document.getElementById('poster-modal');
    const delBtn = document.getElementById('btn-modal-delete-poster');

    clearPosterImage();
    initPosterDropzone();

    if (modal) {
        modal.onclick = (e) => {
            if (e.target === modal) closePosterModal();
        };
    }

    if (posterId) {
        const poster = adminPosters.find(p => p.id === posterId);
        if (poster) {
            const isAnnounce = poster.type === 'store_announce' || poster.poster_type === 'store_announce' || (poster.image_url && (poster.is_full_poster || (!poster.subtitle && !poster.pill && !poster.badge)));
            setPosterType(isAnnounce ? 'store_announce' : 'campus_promotion');

            document.getElementById('form-poster-id').value = poster.id;

            // Store Announce fields
            const announceTitle = document.getElementById('form-poster-title-announce');
            if (announceTitle) announceTitle.value = isAnnounce ? (poster.title || '') : '';
            const announceCtaText = document.getElementById('form-poster-cta-text-announce');
            if (announceCtaText) announceCtaText.value = poster.link_text || 'Shop Now';
            const announceCtaUrl = document.getElementById('form-poster-cta-url-announce');
            if (announceCtaUrl) announceCtaUrl.value = poster.link_url || '#shop-catalog-section';
            const showBtnEl = document.getElementById('form-poster-show-button');
            const hasButton = poster.show_button !== false && Boolean(poster.link_text && poster.link_text.trim() !== '');
            if (showBtnEl) {
                showBtnEl.checked = hasButton;
                toggleAnnounceButtonInputs(hasButton);
            }

            // Campus Promo fields
            document.getElementById('form-poster-title').value = poster.title || '';
            document.getElementById('form-poster-pill').value = poster.pill || '';
            document.getElementById('form-poster-badge').value = poster.badge || '';
            document.getElementById('form-poster-subtitle').value = poster.subtitle || '';
            document.getElementById('form-poster-cta-text').value = poster.link_text || 'Explore Combos';
            document.getElementById('form-poster-cta-url').value = poster.link_url || '#/categories';
            const gradEl = document.getElementById('form-poster-gradient');
            if (gradEl) gradEl.value = poster.gradient || 'purple';

            document.getElementById('form-poster-order').value = poster.display_order || 1;
            document.getElementById('form-poster-active').checked = poster.is_active !== false;

            if (poster.image_url) {
                handlePosterUrlInput(poster.image_url);
                document.getElementById('form-poster-image-url').value = poster.image_url;
            }

            if (delBtn) delBtn.classList.remove('hidden');
        }
    } else {
        setPosterType('store_announce');
        document.getElementById('form-poster-id').value = '';

        // Store Announce defaults
        const announceTitle = document.getElementById('form-poster-title-announce');
        if (announceTitle) announceTitle.value = '';
        const announceCtaText = document.getElementById('form-poster-cta-text-announce');
        if (announceCtaText) announceCtaText.value = 'Shop Now';
        const announceCtaUrl = document.getElementById('form-poster-cta-url-announce');
        if (announceCtaUrl) announceCtaUrl.value = '#shop-catalog-section';
        const showBtnEl = document.getElementById('form-poster-show-button');
        if (showBtnEl) {
            showBtnEl.checked = true;
            toggleAnnounceButtonInputs(true);
        }

        // Campus Promo defaults
        document.getElementById('form-poster-title').value = '';
        document.getElementById('form-poster-pill').value = 'MIDNIGHT FUEL';
        document.getElementById('form-poster-badge').value = '🌙 TILL 3 AM';
        document.getElementById('form-poster-subtitle').value = '';
        document.getElementById('form-poster-cta-text').value = 'Explore Combos';
        document.getElementById('form-poster-cta-url').value = '#/categories';
        const gradEl = document.getElementById('form-poster-gradient');
        if (gradEl) gradEl.value = 'purple';

        document.getElementById('form-poster-order').value = adminPosters.length + 1;
        document.getElementById('form-poster-active').checked = true;

        if (delBtn) delBtn.classList.add('hidden');
    }

    if (modal) modal.classList.remove('hidden');
}

function closePosterModal() {
    const modal = document.getElementById('poster-modal');
    if (modal) modal.classList.add('hidden');
    editingPosterId = null;
}

async function handlePosterSubmit(e) {
    if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }

    const type = document.getElementById('form-poster-type')?.value || 'store_announce';
    const id = document.getElementById('form-poster-id')?.value.trim() || '';
    const image_url = document.getElementById('form-poster-image-url')?.value.trim() || '';
    const display_order = parseInt(document.getElementById('form-poster-order')?.value, 10) || (adminPosters.length + 1);
    const is_active = document.getElementById('form-poster-active') ? document.getElementById('form-poster-active').checked : true;

    let title = '';
    let pill = '';
    let badge = '';
    let subtitle = '';
    let link_text = '';
    let link_url = '';
    let gradient = 'purple';
    let show_button = true;

    if (type === 'store_announce') {
        if (!image_url) {
            showToast('Please upload or provide an image for the store announcement', 'warning');
            return;
        }
        title = document.getElementById('form-poster-title-announce')?.value.trim() || 'Store Announcement';
        pill = '';
        badge = '';
        subtitle = '';
        show_button = document.getElementById('form-poster-show-button') ? document.getElementById('form-poster-show-button').checked : true;
        link_text = show_button ? (document.getElementById('form-poster-cta-text-announce')?.value.trim() || 'Shop Now') : '';
        link_url = document.getElementById('form-poster-cta-url-announce')?.value.trim() || '#shop-catalog-section';
        gradient = 'emerald';
    } else {
        title = document.getElementById('form-poster-title')?.value.trim() || '';
        if (!title && !image_url) {
            showToast('Please provide a promotion title', 'warning');
            return;
        }
        pill = document.getElementById('form-poster-pill')?.value.trim() || '';
        badge = document.getElementById('form-poster-badge')?.value.trim() || '';
        subtitle = document.getElementById('form-poster-subtitle')?.value.trim() || '';
        link_text = document.getElementById('form-poster-cta-text')?.value.trim() || 'Explore Combos';
        link_url = document.getElementById('form-poster-cta-url')?.value.trim() || '#/categories';
        gradient = document.getElementById('form-poster-gradient')?.value || 'purple';
        show_button = true;
    }

    if (/^wa\.me\//i.test(link_url) || /^api\.whatsapp\.com\//i.test(link_url)) {
        link_url = 'https://' + link_url;
    }

    const payload = {
        id: id || undefined,
        type,
        poster_type: type,
        title,
        pill,
        badge,
        subtitle,
        link_text,
        link_url,
        show_button,
        display_order,
        is_active,
        image_url,
        gradient,
        is_full_poster: type === 'store_announce'
    };

    const saveBtn = document.getElementById('btn-save-poster');
    const origBtnHtml = saveBtn ? saveBtn.innerHTML : '';
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin">progress_activity</span><span>Saving...</span>';
    }

    try {
        let savedSuccessfully = false;
        try {
            const res = await fetch('/api/admin/advertisements', {
                method: 'POST',
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                const data = await res.json();
                if (data.success && Array.isArray(data.posters)) {
                    adminPosters = data.posters;
                    savedSuccessfully = true;
                }
            }
        } catch (netErr) {
            console.warn('[Advertisements] Network save failed, saving to local cache:', netErr);
        }

        if (!savedSuccessfully) {
            if (id) {
                const idx = adminPosters.findIndex(p => p.id === id);
                if (idx !== -1) {
                    adminPosters[idx] = { ...adminPosters[idx], ...payload, updated_at: new Date().toISOString() };
                } else {
                    adminPosters.push({ ...payload, id });
                }
            } else {
                const newId = `poster_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                adminPosters.push({ ...payload, id: newId, created_at: new Date().toISOString() });
            }
        }

        adminPosters.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
        localStorage.setItem('lpuquick_admin_posters', JSON.stringify(adminPosters));
        notifyLocalAdsUpdated();

        closePosterModal();
        renderAdminCarouselSlides();
        renderAdminPostersGrid();
        updateAdminCarouselView();
        startAdminCarouselAutoSlide();

        const navBadge = document.getElementById('nav-ads-badge');
        const countBadge = document.getElementById('admin-posters-count-badge');
        const activeCount = adminPosters.filter(p => p.is_active !== false).length;
        if (navBadge) navBadge.textContent = String(adminPosters.length);
        if (countBadge) countBadge.textContent = `${adminPosters.length} advertisement${adminPosters.length === 1 ? '' : 's'} (${activeCount} active)`;

        showToast(id ? '✓ Advertisement updated successfully!' : '✓ New advertisement added to carousel!', 'success');
    } catch (err) {
        showToast('Error saving advertisement: ' + err.message, 'warning');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            if (origBtnHtml) saveBtn.innerHTML = origBtnHtml;
        }
    }
}

async function handleModalDeletePoster() {
    if (!editingPosterId) return;
    await quickDeletePoster(editingPosterId);
    closePosterModal();
}

async function quickDeletePoster(id) {
    if (!confirm('Are you sure you want to delete this promotional poster?')) return;

    try {
        try {
            await fetch(`/api/admin/advertisements/${id}`, {
                method: 'DELETE',
                headers: getAuthHeaders()
            });
        } catch (netErr) {
            console.warn('[Advertisements] Network delete failed, falling back to local:', netErr);
        }

        adminPosters = adminPosters.filter(p => p.id !== id);
        localStorage.setItem('lpuquick_admin_posters', JSON.stringify(adminPosters));
        notifyLocalAdsUpdated();

        renderAdminCarouselSlides();
        renderAdminPostersGrid();
        updateAdminCarouselView();
        startAdminCarouselAutoSlide();

        const navBadge = document.getElementById('nav-ads-badge');
        const countBadge = document.getElementById('admin-posters-count-badge');
        const activeCount = adminPosters.filter(p => p.is_active !== false).length;
        if (navBadge) navBadge.textContent = String(adminPosters.length);
        if (countBadge) countBadge.textContent = `${adminPosters.length} poster${adminPosters.length === 1 ? '' : 's'} (${activeCount} active)`;

        showToast('Poster deleted successfully', 'info');
    } catch (err) {
        showToast('Failed to delete poster: ' + err.message, 'warning');
    }
}

async function togglePosterActive(id) {
    const poster = adminPosters.find(p => p.id === id);
    if (!poster) return;

    poster.is_active = poster.is_active === false ? true : false;
    notifyLocalAdsUpdated();

    renderAdminCarouselSlides();
    renderAdminPostersGrid();
    updateAdminCarouselView();
    startAdminCarouselAutoSlide();

    try {
        const res = await fetch('/api/admin/advertisements', {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(poster)
        });
        if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.posters)) {
                adminPosters = data.posters;
                notifyLocalAdsUpdated();
                renderAdminCarouselSlides();
                renderAdminPostersGrid();
            }
        }
    } catch (netErr) { }

    showToast(`Poster ${poster.is_active ? 'activated' : 'paused'} in carousel`, 'info');
}

async function movePosterOrder(id, delta) {
    const index = adminPosters.findIndex(p => p.id === id);
    if (index === -1) return;

    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= adminPosters.length) return;

    // Swap positions
    const temp = adminPosters[index];
    adminPosters[index] = adminPosters[targetIndex];
    adminPosters[targetIndex] = temp;

    // Re-index display_order
    adminPosters.forEach((p, i) => { p.display_order = i + 1; });
    localStorage.setItem('lpuquick_admin_posters', JSON.stringify(adminPosters));
    notifyLocalAdsUpdated();

    renderAdminCarouselSlides();
    renderAdminPostersGrid();
    updateAdminCarouselView();

    // Fast atomic reorder endpoint
    try {
        await fetch('/api/admin/advertisements/reorder', {
            method: 'POST',
            headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ ordered_ids: adminPosters.map(p => p.id) })
        });
    } catch (e) { }

    showToast('Poster order updated', 'info');
}

// ================= REAL-TIME SYNCHRONIZATION HANDLERS =================
function handleRealtimeAdvertisementsUpdated(data) {
    try {
        let changed = false;
        if (Array.isArray(data.posters)) {
            adminPosters = data.posters;
            adminPosters.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
            localStorage.setItem('lpuquick_admin_posters', JSON.stringify(adminPosters));
            changed = true;
        }

        if (data.settings) {
            if (data.settings.autoplay_delay) {
                adminCarouselDelay = Math.max(1000, Number(data.settings.autoplay_delay));
            }
            if (data.settings.autoplay_enabled !== undefined) {
                adminCarouselAutoplay = Boolean(data.settings.autoplay_enabled);
            }
            localStorage.setItem('lpuquick_admin_carousel_settings', JSON.stringify(data.settings));
            changed = true;
        }

        if (changed) {
            const slider = document.getElementById('admin-carousel-delay-slider');
            const delayBadge = document.getElementById('admin-delay-display-badge');
            const speedPill = document.getElementById('admin-carousel-speed-pill');
            const delaySec = (adminCarouselDelay / 1000).toFixed(1);

            if (slider && document.activeElement !== slider) slider.value = delaySec;
            if (delayBadge) delayBadge.textContent = `${delaySec} seconds`;
            if (speedPill) speedPill.textContent = `⚡ ${delaySec}s delay`;

            const playPauseIcon = document.getElementById('admin-carousel-playpause-icon');
            if (playPauseIcon) {
                playPauseIcon.textContent = adminCarouselAutoplay ? 'pause' : 'play_arrow';
            }

            const navBadge = document.getElementById('nav-ads-badge');
            const countBadge = document.getElementById('admin-posters-count-badge');
            const activeCount = adminPosters.filter(p => p.is_active !== false).length;
            if (navBadge) navBadge.textContent = String(adminPosters.length);
            if (countBadge) countBadge.textContent = `${adminPosters.length} poster${adminPosters.length === 1 ? '' : 's'} (${activeCount} active)`;

            renderAdminCarouselSlides();
            renderAdminPostersGrid();
            updateAdminCarouselView();
            startAdminCarouselAutoSlide();

            if (activeView === 'advertisements') {
                showToast('⚡ Live promotional banner sync received', 'info');
            }
        }
    } catch (err) {
        console.error('[Advertisements Realtime] Error handling update:', err);
    }
}

// Multi-Tab Real-time Broadcast Channel
let adsBroadcastChannel = null;
try {
    if (typeof BroadcastChannel !== 'undefined') {
        adsBroadcastChannel = new BroadcastChannel('lpuquick_ads_sync');
        adsBroadcastChannel.onmessage = (event) => {
            if (event.data && event.data.type === 'ADVERTISEMENTS_UPDATED') {
                handleRealtimeAdvertisementsUpdated(event.data);
            }
        };
    }
} catch (e) { }

function notifyLocalAdsUpdated() {
    try {
        const payload = {
            type: 'ADVERTISEMENTS_UPDATED',
            posters: adminPosters,
            banners: adminPosters,
            settings: {
                autoplay_delay: adminCarouselDelay,
                autoplay_enabled: adminCarouselAutoplay
            }
        };
        try {
            localStorage.setItem('lpuquick_admin_posters', JSON.stringify(adminPosters));
            localStorage.setItem('lpuquick_active_banners', JSON.stringify(adminPosters));
            localStorage.setItem('lpuquick_carousel_settings', JSON.stringify(payload.settings));
        } catch (storageErr) { }

        adsBroadcastChannel?.postMessage(payload);
        window.dispatchEvent(new CustomEvent('advertisementsUpdated', { detail: payload }));
    } catch (e) { }
}

// Cross-tab storage event listener
window.addEventListener('storage', (e) => {
    if (e.key === 'lpuquick_admin_posters' || e.key === 'lpuquick_admin_carousel_settings') {
        try {
            const cachedPosters = localStorage.getItem('lpuquick_admin_posters');
            const cachedSettings = localStorage.getItem('lpuquick_admin_carousel_settings');
            handleRealtimeAdvertisementsUpdated({
                posters: cachedPosters ? JSON.parse(cachedPosters) : undefined,
                settings: cachedSettings ? JSON.parse(cachedSettings) : undefined
            });
        } catch (err) { }
    }
});

// =========================================================================
// DELIVERY PARTNER HUB, MY EARNINGS (₹3/ORDER) & PARTNER DRAWER CONTROLLER
// =========================================================================
let earningsPeriod = 'weekly';
let earningsWeekOffset = 0;
let earningsMonthOffset = 0;
let earningsSelectedRider = 'all';
let currentEarningsData = null;
let selectedDayFilter = null;
let partnerIsOnDuty = true;
let partnerDashboardSubTab = 'partner';
let fleetCustomStartDate = null;
let fleetCustomEndDate = null;
let earningsSelectedShift = 'all';

function updateFleetViewMetrics(data) {
    if (!data) return;
    const fleetDailyPayout = document.getElementById('fleet-metric-daily-payout');
    if (fleetDailyPayout) {
        fleetDailyPayout.textContent = `₹${(data.platform_metrics?.total_daily_payout || 0).toFixed(2)}`;
    }

    const fleetMonthlyExpense = document.getElementById('fleet-metric-monthly-expense');
    if (fleetMonthlyExpense) {
        fleetMonthlyExpense.textContent = `₹${(data.platform_metrics?.total_monthly_expense || 0).toFixed(2)}`;
    }

    const fleetTotalFleet = document.getElementById('fleet-metric-total-fleet');
    if (fleetTotalFleet) {
        fleetTotalFleet.textContent = String(data.platform_metrics?.total_active_fleet || 0);
    }

    const fleetTotalOrders = document.getElementById('fleet-metric-total-orders');
    if (fleetTotalOrders) {
        fleetTotalOrders.textContent = String(data.platform_metrics?.total_completed_all_time || 0);
    }

    renderFleetPartnersTable(data.partners_summary || []);
}

async function loadDeliveryEarnings(customStart, customEnd) {
    try {
        const queryParams = new URLSearchParams({
            period: earningsPeriod,
            weekOffset: earningsWeekOffset,
            monthOffset: earningsMonthOffset,
            riderId: earningsSelectedRider,
            shift: earningsSelectedShift,
            _t: Date.now()
        });

        if (currentAdminProfile?.id) queryParams.set('ownerId', currentAdminProfile.id);
        if (currentAdminProfile?.name) queryParams.set('ownerName', currentAdminProfile.name);

        if (customStart && customEnd) {
            queryParams.set('startDate', customStart);
            queryParams.set('endDate', customEnd);
        } else if (fleetCustomStartDate && fleetCustomEndDate) {
            queryParams.set('startDate', fleetCustomStartDate);
            queryParams.set('endDate', fleetCustomEndDate);
        }

        const res = await fetchWithTimeout(`/api/orders/delivery-earnings?${queryParams.toString()}`, {
            headers: getAuthHeaders()
        }, 8000);

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Failed to fetch earnings');

        currentEarningsData = data;

        // Role-based visibility: Except owner, non-owner admins cannot see other admins' revenue or fleet aggregates
        const isOwner = Boolean(data.is_owner ?? (currentAdminProfile?.is_owner || currentAdminProfile?.roles?.includes('owner')));
        const fleetTabBtn = document.getElementById('subtab-fleet-btn');
        const pricingBtn = document.getElementById('btn-open-pricing-modal');
        const allFleetBtn = document.getElementById('btn-filter-all-fleet');
        const onlyMineBtn = document.getElementById('btn-filter-only-mine');
        const riderSelect = document.getElementById('earnings-rider-select');
        const headerRateBtn = document.getElementById('btn-header-pricing-pill');

        if (!isOwner) {
            if (fleetTabBtn) fleetTabBtn.classList.add('hidden');
            if (pricingBtn) pricingBtn.classList.add('hidden');
            if (allFleetBtn) allFleetBtn.classList.add('hidden');
            if (onlyMineBtn) onlyMineBtn.classList.add('hidden');
            if (riderSelect) riderSelect.classList.add('hidden');
            if (headerRateBtn) {
                headerRateBtn.onclick = null;
                headerRateBtn.style.cursor = 'default';
                headerRateBtn.title = 'Configured delivery fee per completed order';
            }
            if (partnerDashboardSubTab === 'fleet') {
                setPartnerDashboardSubTab('partner');
            }
        } else {
            if (fleetTabBtn) fleetTabBtn.classList.remove('hidden');
            if (pricingBtn) pricingBtn.classList.remove('hidden');
            if (allFleetBtn) allFleetBtn.classList.remove('hidden');
            if (onlyMineBtn) onlyMineBtn.classList.remove('hidden');
            if (riderSelect) riderSelect.classList.remove('hidden');
            if (headerRateBtn) {
                headerRateBtn.onclick = openDeliveryPricingModal;
                headerRateBtn.style.cursor = 'pointer';
                headerRateBtn.title = 'Click to open Delivery Pricing Engine';
            }
        }

        // Populate Rider Dropdown with All Fleet, Only Mine (Owner), and Individual Runners
        if (riderSelect) {
            const ownerName = data.owner_info?.name || currentAdminProfile?.name || 'Owner';
            let optionsHtml = isOwner ? `
                <option value="all" ${earningsSelectedRider === 'all' ? 'selected' : ''}>🌐 All Delivery Fleet</option>
                <option value="mine" ${earningsSelectedRider === 'mine' ? 'selected' : ''}>👤 Only Mine (${escapeHtml(ownerName)} - Deliveries)</option>
            ` : `
                <option value="${escapeHtml(currentAdminProfile?.id || data.selected_rider?.id || 'mine')}" selected>👤 My Deliveries (${escapeHtml(currentAdminProfile?.name || 'Rider')})</option>
            `;
            if (isOwner && Array.isArray(data.available_riders)) {
                // Auto-reset if previously selected rider was revoked or no longer in active delivery fleet
                const isValidSelection = earningsSelectedRider === 'all' || earningsSelectedRider === 'mine' || data.available_riders.some(r => r.id === earningsSelectedRider);
                if (!isValidSelection) {
                    earningsSelectedRider = 'all';
                }
                data.available_riders.forEach(r => {
                    let roleTag = '';
                    if (r.is_owner) {
                        roleTag = ' (Owner & Delivery)';
                    } else if (r.is_store_manager || (Array.isArray(r.roles) && r.roles.includes('store_manager'))) {
                        roleTag = ' (Store Mgr & Delivery)';
                    } else if (r.is_inventory_manager || (Array.isArray(r.roles) && r.roles.includes('inventory_manager'))) {
                        roleTag = ' (Inventory & Delivery)';
                    } else {
                        roleTag = ' (Delivery Partner)';
                    }
                    const runsTag = r.total_completed ? ` • ${r.total_completed} runs` : '';
                    const isSel = earningsSelectedRider === r.id ? 'selected' : '';
                    optionsHtml += `<option value="${escapeHtml(r.id)}" ${isSel}>🏃 ${escapeHtml(r.name)}${roleTag}${runsTag}</option>`;
                });
            }
            riderSelect.innerHTML = optionsHtml;
            riderSelect.value = earningsSelectedRider;
        }

        // Update Hub Header dynamic rate badge
        const headerRate = document.getElementById('hub-header-rate-display');
        if (headerRate) {
            headerRate.textContent = `₹${(data.rate_per_order || 3.00).toFixed(2)}`;
        }

        // Update Monthly Snapshot formula label
        const formulaEl = document.getElementById('partner-snapshot-formula');
        if (formulaEl) {
            formulaEl.textContent = `Monthly Revenue = Completed Deliveries × ₹${(data.rate_per_order || 3.00).toFixed(2)}`;
        }

        // Update Active Filter indicators and banner
        const btnAll = document.getElementById('btn-filter-all-fleet');
        const btnMine = document.getElementById('btn-filter-only-mine');
        const riderBadge = document.getElementById('active-rider-indicator-badge');
        const filterBanner = document.getElementById('partner-filter-alert-banner');
        const filterTitle = document.getElementById('partner-filter-banner-title');
        const filterType = document.getElementById('partner-filter-banner-type');

        if (earningsSelectedRider === 'mine') {
            if (btnAll) btnAll.className = 'flex-1 py-1 px-2 rounded-lg bg-[#F0F4F9] hover:bg-blue-50 text-[#5c5f60] font-bold text-[11px] border border-[#DADCE0] transition-all cursor-pointer text-center';
            if (btnMine) btnMine.className = 'flex-1 py-1 px-2 rounded-lg bg-indigo-600 text-white font-black text-[11px] border border-indigo-700 transition-all cursor-pointer text-center shadow-xs';
            if (riderBadge) {
                riderBadge.textContent = 'Only Mine';
                riderBadge.className = 'text-[10px] font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200';
            }
            if (filterBanner) {
                filterBanner.classList.remove('hidden');
                if (filterTitle) filterTitle.textContent = `Viewing Stats: ${data.selected_rider?.name || 'Owner (My Deliveries)'}`;
                if (filterType) {
                    filterType.textContent = 'Owner Only';
                    filterType.className = 'text-[10px] bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded-full';
                }
            }
        } else if (earningsSelectedRider && earningsSelectedRider !== 'all') {
            if (btnAll) btnAll.className = 'flex-1 py-1 px-2 rounded-lg bg-[#F0F4F9] hover:bg-blue-50 text-[#5c5f60] font-bold text-[11px] border border-[#DADCE0] transition-all cursor-pointer text-center';
            if (btnMine) btnMine.className = 'flex-1 py-1 px-2 rounded-lg bg-[#F0F4F9] hover:bg-indigo-50 text-[#5c5f60] font-bold text-[11px] border border-[#DADCE0] transition-all cursor-pointer text-center';
            if (riderBadge) {
                riderBadge.textContent = 'Individual Partner';
                riderBadge.className = 'text-[10px] font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200';
            }
            if (filterBanner) {
                filterBanner.classList.remove('hidden');
                if (filterTitle) filterTitle.textContent = `Viewing Stats: ${data.selected_rider?.name || 'Individual Runner'}`;
                if (filterType) {
                    filterType.textContent = 'Partner Filter Active';
                    filterType.className = 'text-[10px] bg-blue-100 text-[#0066cc] font-bold px-2 py-0.5 rounded-full';
                }
            }
        } else {
            if (btnAll) btnAll.className = 'flex-1 py-1 px-2 rounded-lg bg-[#0066cc] text-white font-black text-[11px] border border-blue-700 transition-all cursor-pointer text-center shadow-xs';
            if (btnMine) btnMine.className = 'flex-1 py-1 px-2 rounded-lg bg-[#F0F4F9] hover:bg-indigo-50 text-[#5c5f60] font-bold text-[11px] border border-[#DADCE0] transition-all cursor-pointer text-center';
            if (riderBadge) {
                riderBadge.textContent = 'All Fleet';
                riderBadge.className = 'text-[10px] font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200';
            }
            if (filterBanner) filterBanner.classList.add('hidden');
        }

        // Sync Rider Availability Duty Status with server
        if (typeof data.is_on_duty === 'boolean') {
            partnerIsOnDuty = data.is_on_duty;
            if (typeof updatePartnerDutyUI === 'function') {
                updatePartnerDutyUI(partnerIsOnDuty);
            }
        }

        // Update Partner Drawer details
        const drawerStore = document.getElementById('drawer-store-name');
        if (drawerStore && data.store_info) {
            drawerStore.textContent = `${data.store_info.store_id} • ${data.store_info.store_name}`;
        }
        const drawerEmp = document.getElementById('drawer-employee-id');
        if (drawerEmp && data.store_info) {
            const riderName = currentAdminProfile?.name || 'Rider';
            drawerEmp.textContent = `${data.store_info.employee_id} (${riderName})`;
        }

        // 1. Partner Dashboard: Top KPI Cards
        const kpiEarnings = document.getElementById('partner-kpi-today-earnings');
        if (kpiEarnings) {
            kpiEarnings.textContent = `₹${(data.today_stats?.today_earnings || 0).toFixed(2)}`;
        }

        const kpiCompleted = document.getElementById('partner-kpi-today-completed');
        if (kpiCompleted) {
            kpiCompleted.textContent = String(data.today_stats?.completed_today || 0);
        }

        const kpiBreakdown = document.getElementById('partner-kpi-today-breakdown');
        if (kpiBreakdown) {
            const pCount = data.today_stats?.pending_today || 0;
            const cCount = data.today_stats?.cancelled_today || 0;
            kpiBreakdown.textContent = `${pCount} Pending • ${cCount} Cancelled`;
        }

        // 2. Partner Dashboard: Monthly Snapshot Card
        const snapshotMonthName = document.getElementById('partner-snapshot-month-name');
        if (snapshotMonthName) {
            snapshotMonthName.textContent = data.monthly_stats?.month_name || 'September 2026';
        }

        const snapshotDeliveries = document.getElementById('partner-snapshot-deliveries');
        if (snapshotDeliveries) {
            snapshotDeliveries.textContent = String(data.monthly_stats?.completed_month || 0);
        }

        const snapshotPayout = document.getElementById('partner-snapshot-payout');
        if (snapshotPayout) {
            snapshotPayout.textContent = `₹${(data.monthly_stats?.monthly_payout || 0).toFixed(2)}`;
        }

        const snapshotAvg = document.getElementById('partner-snapshot-avg');
        if (snapshotAvg) {
            snapshotAvg.textContent = `${data.monthly_stats?.avg_deliveries_per_day || 0} / day`;
        }

        // 3. Visual Chart & Period Indicators
        const weeklyBtn = document.getElementById('tab-earnings-weekly');
        const monthlyBtn = document.getElementById('tab-earnings-monthly');
        if (weeklyBtn && monthlyBtn) {
            if (earningsPeriod === 'weekly') {
                weeklyBtn.className = 'px-3 py-1.5 rounded-xl bg-white text-[#0066cc] shadow-xs transition-all tracking-wider cursor-pointer font-black';
                monthlyBtn.className = 'px-3 py-1.5 rounded-xl text-[#5c5f60] hover:text-[#181c1f] transition-all tracking-wider cursor-pointer font-bold';
            } else {
                monthlyBtn.className = 'px-3 py-1.5 rounded-xl bg-white text-[#0066cc] shadow-xs transition-all tracking-wider cursor-pointer font-black';
                weeklyBtn.className = 'px-3 py-1.5 rounded-xl text-[#5c5f60] hover:text-[#181c1f] transition-all tracking-wider cursor-pointer font-bold';
            }
        }

        const rangeBadge = document.getElementById('earnings-range-badge');
        if (rangeBadge) rangeBadge.textContent = data.range_label || 'Current Period';

        const grandTotalEl = document.getElementById('earnings-grand-total');
        if (grandTotalEl) grandTotalEl.textContent = `₹${(data.grand_total || 0).toFixed(2)}`;

        const orderPayoutEl = document.getElementById('earnings-order-payout');
        if (orderPayoutEl) orderPayoutEl.textContent = `₹${(data.order_payout || 0).toFixed(2)}`;

        const incentivesEl = document.getElementById('earnings-incentives');
        if (incentivesEl) incentivesEl.textContent = `₹${(data.incentives || 0)}`;

        const statTotal = document.getElementById('stat-total-orders');
        if (statTotal) statTotal.textContent = data.total_orders || 0;

        const statSingle = document.getElementById('stat-single-runs');
        if (statSingle) statSingle.textContent = data.single_runs || 0;

        const statMulti = document.getElementById('stat-multi-runs');
        if (statMulti) statMulti.textContent = data.multi_runs || 0;

        // Render Bar Chart, Recent Ledger & Orders List
        renderEarningsBarChart(data.days || [], data.period);
        renderPartnerLedger(data.recent_ledger || []);
        renderEarningsOrders(data.all_orders || [], selectedDayFilter);

        // 4. Admin Fleet Overview: Platform Aggregated Metrics & Overview Table
        updateFleetViewMetrics(data);

    } catch (err) {
        console.error('[Delivery Earnings Error]:', err);
        showToast('Error loading delivery partner earnings: ' + err.message, 'error');
    }
}

function switchEarningsPeriod(period) {
    earningsPeriod = period;
    earningsWeekOffset = 0;
    earningsMonthOffset = 0;
    selectedDayFilter = null;
    loadDeliveryEarnings();
}

function shiftEarningsPeriod(delta) {
    if (earningsPeriod === 'weekly') {
        earningsWeekOffset += delta;
    } else {
        earningsMonthOffset += delta;
    }
    selectedDayFilter = null;
    loadDeliveryEarnings();
}

function filterEarningsByRider(riderId) {
    earningsSelectedRider = riderId;
    selectedDayFilter = null;
    loadDeliveryEarnings();
}

function renderEarningsBarChart(days, period) {
    const container = document.getElementById('earnings-chart-container');
    if (!container) return;

    if (!Array.isArray(days) || days.length === 0) {
        container.innerHTML = '<div class="w-full text-center text-xs text-[#5c5f60] py-12">No delivery data available for this range.</div>';
        return;
    }

    const maxPayout = Math.max(...days.map(d => d.payout), 1);
    const chartHeightPx = 130;

    let html = '';
    days.forEach(d => {
        const heightPct = Math.round((d.payout / maxPayout) * 100);
        const barHeightPx = Math.max(6, Math.round((d.payout / maxPayout) * chartHeightPx));
        const isSelected = selectedDayFilter === d.date;

        // Colors matching Screenshot 1: rounded pill light blue, highlighted if active/today
        let barBg = 'bg-[#8ec7f9] hover:bg-[#64b5f6]';
        let badgeColor = 'text-[#181c1f]';
        let labelColor = 'text-[#5c5f60]';
        let borderBottom = '';

        if (d.is_today) {
            barBg = 'bg-[#0066cc]';
            badgeColor = 'text-[#0066cc] font-black';
            labelColor = 'text-[#0066cc] font-black';
            borderBottom = '<div class="w-full h-1 bg-[#0066cc] rounded-full mt-1"></div>';
        }
        if (isSelected) {
            barBg = 'bg-[#0052a3] ring-2 ring-[#0066cc] ring-offset-2';
        }

        html += `
        <div class="flex-1 flex flex-col items-center justify-end h-full z-10 cursor-pointer group" onclick="toggleEarningsDayFilter('${d.date}')" title="${d.display_label}: ${d.order_count} Orders (₹${d.payout})">
            <!-- Payout Tag Badge above Bar -->
            <div class="text-[10px] sm:text-xs font-bold ${badgeColor} mb-1 transition-transform group-hover:scale-110">
                ₹${d.payout}
            </div>

            <!-- Vertical Bar -->
            <div class="w-5 sm:w-8 md:w-10 rounded-t-xl sm:rounded-t-2xl ${barBg} transition-all duration-300" style="height: ${barHeightPx}px;"></div>

            <!-- Day Label below baseline -->
            <div class="pt-2 text-center w-full">
                <div class="text-[10px] sm:text-[11px] font-bold ${labelColor} truncate">${d.display_label}</div>
                ${borderBottom}
            </div>
        </div>
        `;
    });

    container.innerHTML = html;
}

function toggleEarningsDayFilter(dateStr) {
    if (selectedDayFilter === dateStr) {
        selectedDayFilter = null;
    } else {
        selectedDayFilter = dateStr;
    }
    if (currentEarningsData) {
        renderEarningsBarChart(currentEarningsData.days || [], currentEarningsData.period);
        renderEarningsOrders(currentEarningsData.all_orders || [], selectedDayFilter);
    }
}

function renderEarningsOrders(orders, dateFilter) {
    const listEl = document.getElementById('earnings-orders-list');
    const countEl = document.getElementById('orders-list-count');
    const headingEl = document.getElementById('orders-list-heading');
    if (!listEl) return;

    let filtered = orders;
    if (dateFilter) {
        filtered = orders.filter(o => o.date === dateFilter);
        if (headingEl) headingEl.textContent = `Orders on ${dateFilter}`;
    } else {
        if (headingEl) headingEl.textContent = 'Delivered Orders Breakdown';
    }

    const deliveredOrders = filtered.filter(o => o.delivery_state === 'Completed' || ['delivered', 'completed'].includes((o.status || '').toLowerCase()));
    const cancelledOrders = filtered.filter(o => o.delivery_state === 'Cancelled' || (o.status || '').toLowerCase() === 'cancelled');
    const activeRate = currentEarningsData?.pricing_config?.rate_per_order || 3.00;
    const totalEarned = deliveredOrders.reduce((sum, o) => sum + (typeof o.payout === 'number' ? o.payout : activeRate), 0).toFixed(2);

    if (countEl) {
        let badgeText = `${deliveredOrders.length} Delivered • ₹${totalEarned}`;
        if (cancelledOrders.length > 0) {
            badgeText += ` (${cancelledOrders.length} Cancelled)`;
        }
        countEl.textContent = badgeText;
    }

    if (filtered.length === 0) {
        listEl.innerHTML = `
            <div class="p-6 text-center text-[#5c5f60] bg-[#F8FAFD] rounded-2xl border border-[#EBF0F7]">
                <span class="material-symbols-outlined text-3xl text-slate-400">receipt</span>
                <p class="text-xs font-bold mt-1">No orders on this selected day.</p>
            </div>
        `;
        return;
    }

    let html = '';
    filtered.forEach(o => {
        const isCancelled = o.delivery_state === 'Cancelled' || (o.status || '').toLowerCase() === 'cancelled';
        const isDelivered = o.delivery_state === 'Completed' || ['delivered', 'completed'].includes((o.status || '').toLowerCase());

        let iconBg = 'bg-blue-100 text-[#0066cc]';
        let iconName = 'check_circle';
        let badgeHtml = `<div class="text-xs font-black text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">+₹${(typeof o.payout === 'number' ? o.payout : activeRate).toFixed(2)}</div>`;
        let subtextHtml = `<div class="text-[10px] text-[#5c5f60] font-semibold mt-1">Order: ₹${o.total}</div>`;

        if (isCancelled) {
            iconBg = 'bg-rose-100 text-rose-600';
            iconName = 'cancel';
            badgeHtml = `<div class="text-xs font-black text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">Cancelled • ₹0.00</div>`;
            subtextHtml = `<div class="text-[10px] text-rose-600 font-semibold mt-1">Order: ₹${o.total} (₹0 payout)</div>`;
        } else if (!isDelivered) {
            iconBg = 'bg-amber-100 text-amber-600';
            iconName = 'schedule';
            badgeHtml = `<div class="text-xs font-black text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">Pending • ₹0.00</div>`;
            subtextHtml = `<div class="text-[10px] text-[#5c5f60] font-semibold mt-1">Order: ₹${o.total} (Pending)</div>`;
        }

        html += `
        <div class="p-3 bg-[#F8FAFD] hover:bg-[#F0F4F9] rounded-2xl border border-[#EBF0F7] flex items-center justify-between gap-3 transition-colors">
            <div class="flex items-center gap-3 min-w-0">
                <div class="w-9 h-9 rounded-xl ${iconBg} flex items-center justify-center font-black text-xs shrink-0">
                    <span class="material-symbols-outlined text-lg">${iconName}</span>
                </div>
                <div class="min-w-0">
                    <div class="flex items-center gap-2">
                        <span class="font-black text-xs text-[#181c1f]">#${escapeHtml((o.id || '').slice(-8))}</span>
                        <span class="text-[10px] text-[#5c5f60] font-semibold">${escapeHtml(o.time || '')}</span>
                    </div>
                    <p class="text-[11px] text-[#5c5f60] truncate font-medium mt-0.5">${escapeHtml(o.address || 'Campus Room')}</p>
                </div>
            </div>

            <div class="text-right shrink-0">
                ${badgeHtml}
                ${subtextHtml}
            </div>
        </div>
        `;
    });

    listEl.innerHTML = html;
}

// Sub-Tab Switcher between Partner Dashboard and Fleet Overview
function setPartnerDashboardSubTab(subTab) {
    partnerDashboardSubTab = subTab;
    const partnerView = document.getElementById('earnings-subview-partner');
    const fleetView = document.getElementById('earnings-subview-fleet');
    const partnerBtn = document.getElementById('subtab-partner-btn');
    const fleetBtn = document.getElementById('subtab-fleet-btn');

    if (subTab === 'partner') {
        if (partnerView) partnerView.classList.remove('hidden');
        if (fleetView) fleetView.classList.add('hidden');
        if (partnerBtn) partnerBtn.className = 'px-4 py-2 rounded-xl bg-white text-[#0066cc] font-black text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer';
        if (fleetBtn) fleetBtn.className = 'px-4 py-2 rounded-xl text-[#5c5f60] hover:text-[#181c1f] font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer';
    } else {
        if (fleetView) fleetView.classList.remove('hidden');
        if (partnerView) partnerView.classList.add('hidden');
        if (fleetBtn) fleetBtn.className = 'px-4 py-2 rounded-xl bg-white text-[#0066cc] font-black text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer';
        if (partnerBtn) partnerBtn.className = 'px-4 py-2 rounded-xl text-[#5c5f60] hover:text-[#181c1f] font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer';

        if (currentEarningsData) {
            updateFleetViewMetrics(currentEarningsData);
        } else {
            loadDeliveryEarnings();
        }
    }
}

// Render Itemized Recent Payout Ledger in Partner Dashboard
function renderPartnerLedger(ledger) {
    const tbody = document.getElementById('partner-ledger-tbody');
    if (!tbody) return;

    if (!Array.isArray(ledger) || ledger.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="py-6 text-center text-[#5c5f60]">
                    <span class="material-symbols-outlined text-2xl text-slate-400">receipt_long</span>
                    <p class="text-xs font-bold mt-1">No ledger entries recorded yet.</p>
                </td>
            </tr>
        `;
        return;
    }

    let html = '';
    ledger.forEach(entry => {
        const isSelected = selectedDayFilter === entry.date;
        const rowBg = isSelected ? 'bg-blue-50/70 font-bold' : (entry.is_today ? 'bg-blue-50/30' : 'hover:bg-[#F8FAFD]');
        const tag = entry.is_today ? '<span class="text-[9px] bg-[#0066cc] text-white px-1.5 py-0.5 rounded font-black ml-1">TODAY</span>' : '';
        const statusBadge = entry.completed_deliveries > 0
            ? '<span class="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded-full border border-emerald-300">Credited</span>'
            : '<span class="text-[10px] bg-slate-100 text-slate-600 font-bold px-1.5 py-0.5 rounded-full">Settled</span>';

        html += `
            <tr class="${rowBg} cursor-pointer transition-colors" onclick="toggleEarningsDayFilter('${entry.date}')" title="Click to view orders for ${escapeHtml(entry.display_date)}">
                <td class="py-2.5 pr-2">
                    <div class="font-bold text-xs text-[#181c1f] flex items-center">
                        <span>${escapeHtml(entry.display_date)}</span>
                        ${tag}
                    </div>
                    <div class="text-[10px] text-[#5c5f60] mt-0.5">
                        ${entry.pending_deliveries > 0 ? `<span class="text-amber-600 font-semibold">${entry.pending_deliveries} Pending</span> • ` : ''}
                        ${entry.cancelled_deliveries > 0 ? `<span class="text-rose-600 font-semibold">${entry.cancelled_deliveries} Cancelled</span>` : '0 Cancelled'}
                    </div>
                </td>
                <td class="py-2.5 text-center">
                    <span class="font-black text-xs text-[#181c1f]">${entry.completed_deliveries}</span>
                    <span class="text-[10px] text-[#5c5f60] block font-medium">runs</span>
                </td>
                <td class="py-2.5 text-right pl-2">
                    <div class="text-xs font-black text-emerald-700">+₹${(entry.amount_credited || 0).toFixed(2)}</div>
                    <div class="mt-0.5">${statusBadge}</div>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
}

// Render Admin Fleet Overview Table
function renderFleetPartnersTable(partners) {
    const tbody = document.getElementById('fleet-partners-tbody');
    if (!tbody) return;

    if (!Array.isArray(partners) || partners.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="p-8 text-center text-[#5c5f60]">
                    <span class="material-symbols-outlined text-3xl text-slate-400">group_off</span>
                    <p class="text-xs font-bold mt-1">No delivery partners found in fleet roster.</p>
                </td>
            </tr>
        `;
        return;
    }

    let html = '';
    partners.forEach(p => {
        const isOnline = p.availability_status === 'Active';
        const statusPill = isOnline
            ? '<span class="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full border border-emerald-300"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>Active</span>'
            : '<span class="inline-flex items-center gap-1 text-[10px] font-bold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full"><span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span>Offline</span>';

        const shiftBadge = p.primary_shift
            ? `<div class="text-[10px] text-indigo-700 font-semibold mt-0.5 flex items-center gap-1"><span class="material-symbols-outlined text-xs">schedule</span><span>${escapeHtml(p.primary_shift)}</span></div>`
            : '';

        html += `
            <tr class="hover:bg-[#f9fafb] transition-colors border-b border-[#F0F4F9]">
                <td class="p-4 font-mono font-bold text-xs text-[#181c1f]">#${escapeHtml(String(p.partner_id).slice(-8))}</td>
                <td class="p-4">
                    <div class="font-bold text-xs text-[#181c1f]">${escapeHtml(p.partner_name || 'Delivery Partner')}</div>
                    <div class="text-[10px] text-[#5c5f60] font-medium">${escapeHtml(p.phone || '+91 98765 43210')}</div>
                    ${shiftBadge}
                </td>
                <td class="p-4">${statusPill}</td>
                <td class="p-4 text-center font-black text-xs text-[#181c1f]">${p.today_deliveries || 0}</td>
                <td class="p-4 text-center font-black text-xs text-emerald-700 bg-emerald-50/50">₹${(p.today_wage || 0).toFixed(2)}</td>
                <td class="p-4 text-center font-black text-xs text-[#181c1f]">${p.monthly_deliveries || 0}</td>
                <td class="p-4 text-center font-black text-xs text-[#0066cc] bg-blue-50/50">₹${(p.monthly_payout || 0).toFixed(2)}</td>
                <td class="p-4 text-right">
                    <button type="button" onclick="inspectPartnerFromFleet('${escapeHtml(p.partner_id)}')" class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0066cc] font-black text-xs border border-blue-200 transition-all cursor-pointer inline-flex items-center gap-1 active:scale-95" title="View Partner Dashboard">
                        <span class="material-symbols-outlined text-xs">visibility</span>
                        <span>Inspect</span>
                    </button>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
}

function inspectPartnerFromFleet(partnerId) {
    const riderSelect = document.getElementById('earnings-rider-select');
    if (riderSelect) riderSelect.value = partnerId;
    earningsSelectedRider = partnerId;
    setPartnerDashboardSubTab('partner');
    loadDeliveryEarnings();
}

// Partner Duty Toggle in Dashboard
function updatePartnerDutyUI(isOnDuty) {
    const dot = document.getElementById('partner-status-dot');
    const txt = document.getElementById('partner-status-text');
    const btnLabel = document.getElementById('partner-duty-btn-label');
    const btn = document.getElementById('partner-duty-toggle-btn');

    if (isOnDuty) {
        if (dot) dot.className = 'w-3 h-3 rounded-full bg-emerald-500 animate-pulse';
        if (txt) txt.textContent = 'Active';
        if (btnLabel) btnLabel.textContent = 'Switch to Offline';
        if (btn) btn.className = 'w-full py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer';
    } else {
        if (dot) dot.className = 'w-3 h-3 rounded-full bg-slate-400';
        if (txt) txt.textContent = 'Offline';
        if (btnLabel) btnLabel.textContent = 'Switch to Active';
        if (btn) btn.className = 'w-full py-1.5 px-3 rounded-xl bg-slate-600 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer';
    }
}

// Partner Duty Toggle in Dashboard
async function togglePartnerDutyStatus() {
    partnerIsOnDuty = !partnerIsOnDuty;
    const newStatus = partnerIsOnDuty ? 'Active' : 'Offline';
    updatePartnerDutyUI(partnerIsOnDuty);

    try {
        const res = await fetchWithTimeout('/api/orders/delivery-duty-status', {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                riderId: currentAdminProfile?.id,
                status: newStatus
            })
        });
        if (res.ok) {
            const data = await res.json();
            if (data && typeof data.is_on_duty === 'boolean') {
                partnerIsOnDuty = data.is_on_duty;
                updatePartnerDutyUI(partnerIsOnDuty);
            }
        }
    } catch (e) {
        console.warn('[Duty Status POST error]:', e.message);
    }

    if (partnerIsOnDuty) {
        showToast('🟢 Delivery Partner status set to ACTIVE (Online & Taking Deliveries)', 'success');
    } else {
        showToast('⚪ Delivery Partner status set to OFFLINE (Shift Paused - No Orders)', 'info');
    }
}

// Fleet Preset & Custom Date & Shift Filtering
function setFleetPresetFilter(preset) {
    const todayBtn = document.getElementById('fleet-filter-today');
    const weekBtn = document.getElementById('fleet-filter-week');
    const monthBtn = document.getElementById('fleet-filter-month');

    [todayBtn, weekBtn, monthBtn].forEach(b => {
        if (b) b.className = 'fleet-preset-btn px-3 py-1.5 rounded-xl border border-[#DADCE0] bg-[#F8FAFD] hover:bg-white text-[#181c1f] font-bold transition-all cursor-pointer';
    });

    fleetCustomStartDate = null;
    fleetCustomEndDate = null;
    const startInput = document.getElementById('fleet-start-date');
    const endInput = document.getElementById('fleet-end-date');
    if (startInput) startInput.value = '';
    if (endInput) endInput.value = '';

    if (preset === 'today') {
        if (todayBtn) todayBtn.className = 'fleet-preset-btn px-3 py-1.5 rounded-xl border border-[#0066cc] bg-[#0066cc] text-white font-black transition-all cursor-pointer shadow-xs';
        switchEarningsPeriod('daily');
    } else if (preset === 'month') {
        if (monthBtn) monthBtn.className = 'fleet-preset-btn px-3 py-1.5 rounded-xl border border-[#0066cc] bg-[#0066cc] text-white font-black transition-all cursor-pointer shadow-xs';
        switchEarningsPeriod('monthly');
    } else {
        if (weekBtn) weekBtn.className = 'fleet-preset-btn px-3 py-1.5 rounded-xl border border-[#0066cc] bg-[#0066cc] text-white font-black transition-all cursor-pointer shadow-xs';
        switchEarningsPeriod('weekly');
    }
}

function filterFleetByShift(shiftId) {
    earningsSelectedShift = shiftId || 'all';
    const shiftSelect = document.getElementById('fleet-shift-filter');
    if (shiftSelect && shiftSelect.value !== earningsSelectedShift) {
        shiftSelect.value = earningsSelectedShift;
    }
    loadDeliveryEarnings(fleetCustomStartDate, fleetCustomEndDate);
}

function applyFleetCustomDateRange() {
    const startInput = document.getElementById('fleet-start-date');
    const endInput = document.getElementById('fleet-end-date');
    if (!startInput || !endInput || !startInput.value || !endInput.value) {
        showToast('Please select both start date and end date', 'warning');
        return;
    }
    fleetCustomStartDate = startInput.value;
    fleetCustomEndDate = endInput.value;
    loadDeliveryEarnings(fleetCustomStartDate, fleetCustomEndDate);
}

// CSV/Excel Export for Delivery Partner Payouts
function exportPartnerPayoutCSV() {
    if (!currentEarningsData) {
        showToast('No delivery earnings data loaded to export', 'error');
        return;
    }

    const partners = currentEarningsData.partners_summary || [];
    const ledger = currentEarningsData.recent_ledger || [];
    const now = new Date();
    const timestampStr = now.toISOString().slice(0, 10);
    const activeRate = Number(currentEarningsData.rate_per_order) || 3.00;

    let csv = '\uFEFF'; // UTF-8 BOM for Microsoft Excel
    csv += 'LPUQuick - Delivery Fleet Partner Payout Sheet\n';
    csv += `Generated On,${now.toLocaleString('en-IN')}\n`;
    csv += `Fixed Rate Per Delivered Order,INR ${activeRate.toFixed(2)}\n`;
    csv += `Total Daily Payout Platform-Wide,INR ${(currentEarningsData.platform_metrics?.total_daily_payout || 0).toFixed(2)}\n`;
    csv += `Total Monthly Partner Expense,INR ${(currentEarningsData.platform_metrics?.total_monthly_expense || 0).toFixed(2)}\n\n`;

    csv += 'SECTION 1: PARTNER PERFORMANCE & WAGE ROSTER\n';
    csv += 'Partner ID,Partner Name,Phone,Availability Status,Today Deliveries,Today Wage (INR),Month Deliveries,Month Payout (INR),Total Deliveries\n';

    if (partners.length === 0) {
        csv += 'No registered partners found\n';
    } else {
        partners.forEach(p => {
            const row = [
                escapeCsvCell(p.partner_id || ''),
                escapeCsvCell(p.partner_name || ''),
                escapeCsvCell(p.phone || 'N/A'),
                escapeCsvCell(p.availability_status || 'Active'),
                p.today_deliveries || 0,
                (p.today_wage || 0).toFixed(2),
                p.monthly_deliveries || 0,
                (p.monthly_payout || 0).toFixed(2),
                p.total_completed || 0
            ];
            csv += row.join(',') + '\n';
        });
    }

    csv += '\nSECTION 2: ITEMIZED RECENT PAYOUT LEDGER\n';
    csv += 'Date,Day,Completed Deliveries,Pending Deliveries,Cancelled Deliveries,Rate (INR),Amount Credited (INR),Settlement Status\n';

    ledger.forEach(l => {
        const row = [
            escapeCsvCell(l.date),
            escapeCsvCell(l.display_date || ''),
            l.completed_deliveries || 0,
            l.pending_deliveries || 0,
            l.cancelled_deliveries || 0,
            activeRate.toFixed(2),
            (l.amount_credited || 0).toFixed(2),
            escapeCsvCell(l.settlement_status || 'Credited')
        ];
        csv += row.join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `LPUQuick_Delivery_Payout_Sheet_${timestampStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('📥 Delivery partner payout sheet exported to CSV successfully!', 'success');
}

// =========================================================================
// DELIVERY PRICING ENGINE MODAL & RATE CONFIGURATION
// =========================================================================
function openDeliveryPricingModal() {
    closePartnerDrawer();
    const modalContainer = document.getElementById('partner-modal-container');
    if (!modalContainer) return;

    const currentRate = Number(currentEarningsData?.rate_per_order) || 3.00;
    const currentThreshold = Number(currentEarningsData?.pricing_config?.daily_bonus_threshold) || 20;
    const currentBonus = Number(currentEarningsData?.pricing_config?.daily_bonus_amount) || 20.00;

    modalContainer.innerHTML = `
        <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
                <!-- Header -->
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="flex items-center gap-2.5">
                        <span class="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                            <span class="material-symbols-outlined text-2xl">payments</span>
                        </span>
                        <div>
                            <h3 class="font-black text-base text-[#181c1f]">Delivery Pricing Engine</h3>
                            <p class="text-[11px] text-[#5c5f60]">Configure per-order payout rate & performance incentives</p>
                        </div>
                    </div>
                    <button type="button" onclick="closePartnerModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 font-bold cursor-pointer">✕</button>
                </div>

                <!-- Rate per Order Form -->
                <div class="space-y-4">
                    <div>
                        <label class="block text-xs font-black text-[#181c1f] mb-1.5">Delivery Payout Rate Per Order (₹)</label>
                        <div class="relative">
                            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 font-black text-slate-500 text-base">₹</span>
                            <input type="number" id="pricing-rate-input" step="0.5" min="0.5" max="200" value="${currentRate}" oninput="updatePricingPreview()" class="w-full pl-8 pr-4 py-2.5 bg-[#F8FAFD] border border-[#DADCE0] rounded-2xl font-black text-xl text-[#181c1f] focus:bg-white focus:border-[#0066cc] outline-none transition-all">
                        </div>
                    </div>

                    <!-- Quick Preset Rate Chips -->
                    <div>
                        <span class="text-[11px] text-[#5c5f60] font-bold block mb-1.5">Quick Presets:</span>
                        <div class="flex items-center gap-2 flex-wrap">
                            ${[3.00, 4.00, 5.00, 7.00, 10.00, 15.00].map(r => `
                                <button type="button" onclick="setPricingPreset(${r})" class="px-3 py-1.5 rounded-xl border ${currentRate === r ? 'border-[#0066cc] bg-blue-50 text-[#0066cc] font-black' : 'border-[#DADCE0] bg-white text-[#181c1f] font-bold hover:bg-slate-50'} text-xs transition-all cursor-pointer active:scale-95">
                                    ₹${r.toFixed(2)}
                                </button>
                            `).join('')}
                        </div>
                    </div>

                    <!-- Daily Incentive Tier Inputs -->
                    <div class="grid grid-cols-2 gap-3 pt-1">
                        <div>
                            <label class="block text-[11px] font-bold text-[#5c5f60] mb-1">Daily Target Orders</label>
                            <input type="number" id="pricing-target-input" min="1" max="100" value="${currentThreshold}" oninput="updatePricingPreview()" class="w-full px-3 py-2 bg-[#F8FAFD] border border-[#DADCE0] rounded-xl font-bold text-xs text-[#181c1f] outline-none focus:bg-white focus:border-[#0066cc]">
                        </div>
                        <div>
                            <label class="block text-[11px] font-bold text-[#5c5f60] mb-1">Bonus Cash (₹)</label>
                            <input type="number" id="pricing-bonus-input" min="0" max="500" value="${currentBonus}" oninput="updatePricingPreview()" class="w-full px-3 py-2 bg-[#F8FAFD] border border-[#DADCE0] rounded-xl font-bold text-xs text-[#181c1f] outline-none focus:bg-white focus:border-[#0066cc]">
                        </div>
                    </div>

                    <!-- Live Real-Time Formula Preview Card -->
                    <div class="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-1.5">
                        <div class="flex items-center justify-between">
                            <span class="text-xs font-black text-emerald-950 flex items-center gap-1">
                                <span class="material-symbols-outlined text-sm text-emerald-700">calculate</span>
                                <span>Real-World Earnings Simulation</span>
                            </span>
                            <span id="pricing-preview-badge" class="text-xs font-black text-emerald-800 bg-white px-2 py-0.5 rounded-lg border border-emerald-300">₹${currentRate.toFixed(2)} / order</span>
                        </div>
                        <p id="pricing-preview-desc" class="text-[11px] text-emerald-800 leading-relaxed font-medium">
                            A runner completing <strong>20 orders</strong> today will earn: <strong>₹${(20 * currentRate).toFixed(2)}</strong> direct wage + <strong>₹${currentBonus.toFixed(2)}</strong> daily bonus = <strong>₹${((20 * currentRate) + currentBonus).toFixed(2)}</strong> total.
                        </p>
                    </div>
                </div>

                <!-- Actions -->
                <div class="flex items-center gap-2 pt-2">
                    <button type="button" onclick="closePartnerModal()" class="flex-1 py-2.5 rounded-xl border border-[#DADCE0] bg-[#F8FAFD] hover:bg-white text-[#181c1f] font-bold text-xs cursor-pointer transition-all">Cancel</button>
                    <button type="button" onclick="saveDeliveryPricingConfig()" class="flex-1 py-2.5 rounded-xl bg-[#0066cc] hover:bg-[#0052a3] text-white font-black text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95">
                        <span class="material-symbols-outlined text-sm">save</span>
                        <span>Save & Apply Pricing</span>
                    </button>
                </div>
            </div>
        </div>
    `;
}

function setPricingPreset(rate) {
    const input = document.getElementById('pricing-rate-input');
    if (input) {
        input.value = rate;
        updatePricingPreview();
    }
}

function updatePricingPreview() {
    const input = document.getElementById('pricing-rate-input');
    const badge = document.getElementById('pricing-preview-badge');
    const desc = document.getElementById('pricing-preview-desc');
    const bonusInput = document.getElementById('pricing-bonus-input');

    const rate = Math.max(0.5, parseFloat(input?.value) || 3.00);
    const bonus = parseFloat(bonusInput?.value) || 20.00;

    if (badge) badge.textContent = `₹${rate.toFixed(2)} / order`;
    if (desc) {
        desc.innerHTML = `A runner completing <strong>20 orders</strong> today will earn: <strong>₹${(20 * rate).toFixed(2)}</strong> direct wage + <strong>₹${bonus.toFixed(2)}</strong> daily bonus = <strong>₹${((20 * rate) + bonus).toFixed(2)}</strong> total.`;
    }
}

async function saveDeliveryPricingConfig() {
    const rateInput = document.getElementById('pricing-rate-input');
    const targetInput = document.getElementById('pricing-target-input');
    const bonusInput = document.getElementById('pricing-bonus-input');

    const rate = parseFloat(rateInput?.value);
    const target = parseInt(targetInput?.value, 10);
    const bonus = parseFloat(bonusInput?.value);

    if (isNaN(rate) || rate < 0.50 || rate > 500) {
        showToast('Please enter a valid rate between ₹0.50 and ₹500.00', 'warning');
        return;
    }

    try {
        const res = await fetchWithTimeout('/api/orders/delivery-pricing-config', {
            method: 'POST',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                rate_per_order: rate,
                daily_bonus_threshold: isNaN(target) ? 20 : target,
                daily_bonus_amount: isNaN(bonus) ? 20.00 : bonus,
                updated_by: currentAdminProfile?.name || 'Owner'
            })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Failed to update pricing');

        closePartnerModal();
        showToast(`⚡ Delivery rate updated to ₹${rate.toFixed(2)} / order! Recalculating all metrics...`, 'success');
        await loadDeliveryEarnings();
    } catch (err) {
        console.error('[Save Delivery Pricing Error]:', err);
        showToast('Error saving delivery rate: ' + err.message, 'error');
    }
}

window.openDeliveryPricingModal = openDeliveryPricingModal;
window.setPricingPreset = setPricingPreset;
window.updatePricingPreview = updatePricingPreview;
window.saveDeliveryPricingConfig = saveDeliveryPricingConfig;

// Partner Drawer Slide-over Controls (Screenshot 2)
function openPartnerDrawer() {
    const drawer = document.getElementById('partner-drawer');
    const backdrop = document.getElementById('partner-drawer-backdrop');
    if (drawer && backdrop) {
        backdrop.classList.remove('opacity-0', 'pointer-events-none');
        backdrop.classList.add('opacity-100');
        drawer.classList.remove('translate-x-full');
    }
}

function closePartnerDrawer() {
    const drawer = document.getElementById('partner-drawer');
    const backdrop = document.getElementById('partner-drawer-backdrop');
    if (drawer && backdrop) {
        backdrop.classList.remove('opacity-100');
        backdrop.classList.add('opacity-0', 'pointer-events-none');
        drawer.classList.add('translate-x-full');
    }
}

function toggleDutyStatus() {
    partnerIsOnDuty = !partnerIsOnDuty;
    const btn = document.getElementById('drawer-duty-btn');
    const txt = document.getElementById('drawer-duty-text');
    if (btn && txt) {
        if (partnerIsOnDuty) {
            btn.className = 'w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer';
            txt.textContent = 'ON DUTY (Active)';
            showToast('🟢 You are now ON DUTY. Campus orders will be dispatched to you.', 'success');
        } else {
            btn.className = 'w-full py-2 px-3 rounded-xl bg-slate-600 hover:bg-slate-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer';
            txt.textContent = 'OFF DUTY (Paused)';
            showToast('⚪ You are now OFF DUTY. New dispatch alerts paused.', 'info');
        }
    }
}

// Dialog Modals for Partner Drawer Actions
function openPartnerShiftModal() {
    closePartnerDrawer();
    const modalContainer = document.getElementById('partner-modal-container');
    if (!modalContainer) return;

    const shifts = currentEarningsData?.shifts_summary || [
        { id: 'morning', title: 'Morning Shift', hours: '08:00 AM – 02:00 PM', completed_today: 0, earned_wage: 0, is_current: false },
        { id: 'evening', title: 'Evening Rush', hours: '02:00 PM – 08:00 PM', completed_today: 0, earned_wage: 0, is_current: true },
        { id: 'night', title: 'Night Express', hours: '08:00 PM – 02:00 AM', completed_today: 0, earned_wage: 0, is_current: false },
        { id: 'late_night', title: 'Late Night Overtime', hours: '02:00 AM – 08:00 AM', completed_today: 0, earned_wage: 0, is_current: false }
    ];

    const totalDeliveriesToday = shifts.reduce((acc, s) => acc + (s.completed_today || 0), 0);
    const totalWageToday = shifts.reduce((acc, s) => acc + (s.earned_wage || 0), 0);

    let shiftsHtml = '';
    shifts.forEach(s => {
        const isCurrent = s.is_current;
        const borderClass = isCurrent ? 'border-2 border-[#0066cc] bg-blue-50/50' : 'border border-[#EBF0F7] bg-[#F8FAFD]';
        const activeBadge = isCurrent
            ? '<span class="text-[10px] bg-emerald-100 text-emerald-800 font-black px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>ACTIVE NOW</span>'
            : '<span class="text-[10px] text-[#5c5f60] font-bold bg-slate-100 px-2 py-0.5 rounded-full">Scheduled</span>';

        shiftsHtml += `
            <div class="p-3.5 rounded-2xl ${borderClass} transition-all space-y-2">
                <div class="flex items-center justify-between">
                    <div>
                        <div class="font-black text-xs text-[#181c1f] flex items-center gap-1.5">
                            <span>${escapeHtml(s.title)}</span>
                        </div>
                        <div class="text-[11px] text-[#5c5f60] font-semibold mt-0.5">🕒 ${escapeHtml(s.hours)}</div>
                    </div>
                    ${activeBadge}
                </div>
                <div class="flex items-center justify-between pt-2 border-t border-slate-200/60 text-xs">
                    <div class="flex items-center gap-2">
                        <span class="text-[#5c5f60] font-medium">Deliveries Today:</span>
                        <span class="font-black text-[#181c1f] bg-white px-2 py-0.5 rounded-lg border border-slate-200">${s.completed_today} runs</span>
                    </div>
                    <div class="font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                        +₹${(s.earned_wage || 0).toFixed(2)}
                    </div>
                </div>
            </div>
        `;
    });

    modalContainer.innerHTML = `
        <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="flex items-center gap-2">
                        <span class="w-8 h-8 rounded-xl bg-blue-50 text-[#0066cc] flex items-center justify-center font-bold">
                            <span class="material-symbols-outlined text-lg">schedule</span>
                        </span>
                        <div>
                            <h3 class="font-black text-base text-[#181c1f]">Delivery Partner Shifts & Timings</h3>
                            <p class="text-[11px] text-[#5c5f60]">Real-world 24/7 campus shift breakdown with live delivery wage accrual</p>
                        </div>
                    </div>
                    <button onclick="closePartnerModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 font-bold cursor-pointer">✕</button>
                </div>

                <!-- Shift Performance Summary Banner -->
                <div class="p-3.5 bg-gradient-to-r from-blue-900 to-[#0066cc] text-white rounded-2xl flex items-center justify-between shadow-xs">
                    <div>
                        <div class="text-[10px] text-blue-200 uppercase font-bold tracking-wider">Today's Shift Wage Accrual</div>
                        <div class="text-xl font-black mt-0.5">₹${totalWageToday.toFixed(2)}</div>
                    </div>
                    <div class="text-right">
                        <div class="text-[10px] text-blue-200 uppercase font-bold tracking-wider">Total Shift Runs</div>
                        <div class="text-xl font-black mt-0.5">${totalDeliveriesToday} Orders</div>
                    </div>
                </div>

                <!-- Shift Cards List -->
                <div class="space-y-2.5">
                    ${shiftsHtml}
                </div>

                <div class="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 flex items-center justify-between text-xs">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-emerald-700 text-lg">verified</span>
                        <div>
                            <div class="font-black text-emerald-900">₹3.00 Fixed Rate Guaranteed</div>
                            <div class="text-[11px] text-emerald-800">Direct credit per completed delivery across all shifts</div>
                        </div>
                    </div>
                </div>

                <button onclick="closePartnerModal()" class="w-full py-2.5 rounded-xl bg-[#181c1f] hover:bg-black text-white font-bold text-xs cursor-pointer transition-all">Close</button>
            </div>
        </div>
    `;
}

function openPartnerProfileModal() {
    closePartnerDrawer();
    const modalContainer = document.getElementById('partner-modal-container');
    if (!modalContainer) return;
    const name = currentAdminProfile?.name || 'LPU Delivery Runner';
    const email = currentAdminProfile?.email || 'runner@lpuquick.com';
    modalContainer.innerHTML = `
        <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-[#0066cc]">person</span>
                        <h3 class="font-black text-base text-[#181c1f]">Partner Profile</h3>
                    </div>
                    <button onclick="closePartnerModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500">✕</button>
                </div>
                <div class="flex items-center gap-4 p-4 bg-[#F8FAFD] rounded-2xl border border-[#EBF0F7]">
                    <div class="w-14 h-14 rounded-full bg-[#0066cc] text-white flex items-center justify-center text-xl font-black">
                        ${name.charAt(0)}
                    </div>
                    <div>
                        <div class="font-black text-base text-[#181c1f]">${escapeHtml(name)}</div>
                        <div class="text-xs text-[#5c5f60] font-semibold">${escapeHtml(email)}</div>
                        <div class="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full inline-block mt-1">Verified Delivery Runner</div>
                    </div>
                </div>
                <div class="space-y-2 text-xs">
                    <div class="flex justify-between py-2 border-b border-slate-100">
                        <span class="text-slate-500">Partner ID</span>
                        <span class="font-bold text-[#181c1f]">2000516247_DPI66365</span>
                    </div>
                    <div class="flex justify-between py-2 border-b border-slate-100">
                        <span class="text-slate-500">Assigned Hub</span>
                        <span class="font-bold text-[#181c1f]">${escapeHtml(activeAdminHostelFilter?.deliveryEarnings || 'Campus')} Ground Station</span>
                    </div>
                    <div class="flex justify-between py-2 border-b border-slate-100">
                        <span class="text-slate-500">Delivery Rate</span>
                        <span class="font-bold text-emerald-700">₹3.00 / Order</span>
                    </div>
                </div>
                <button onclick="closePartnerModal()" class="w-full py-2.5 rounded-xl bg-[#0066cc] text-white font-bold text-xs">Done</button>
            </div>
        </div>
    `;
}

function openPartnerReferralModal() {
    closePartnerDrawer();
    const modalContainer = document.getElementById('partner-modal-container');
    if (!modalContainer) return;
    modalContainer.innerHTML = `
        <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-purple-600">group</span>
                        <h3 class="font-black text-base text-[#181c1f]">Refer a Delivery Partner</h3>
                    </div>
                    <button onclick="closePartnerModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500">✕</button>
                </div>
                <div class="p-4 bg-purple-50 rounded-2xl border border-purple-200 text-center space-y-2">
                    <div class="text-xs text-purple-900 font-bold">Your Unique Referral Code</div>
                    <div class="text-2xl font-black text-purple-700 tracking-widest bg-white p-2 rounded-xl border border-purple-200">RUNNER66365</div>
                    <p class="text-[11px] text-purple-800">Earn ₹100 direct cash bonus when a fellow LPU student signs up as a runner and completes their first 20 deliveries!</p>
                </div>
                <button onclick="navigator.clipboard.writeText('RUNNER66365'); showToast('Referral code copied to clipboard!', 'success'); closePartnerModal();" class="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs">Copy Code</button>
            </div>
        </div>
    `;
}

function openEarningsNotificationModal() {
    closePartnerDrawer();
    const modalContainer = document.getElementById('partner-modal-container');
    if (!modalContainer) return;
    modalContainer.innerHTML = `
        <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-amber-500">notifications</span>
                        <h3 class="font-black text-base text-[#181c1f]">Partner Announcements</h3>
                    </div>
                    <button onclick="closePartnerModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500">✕</button>
                </div>
                <div class="space-y-2 text-xs">
                    <div class="p-3 bg-blue-50 rounded-2xl border border-blue-200">
                        <div class="font-bold text-blue-900">✨ Automatic ₹3.00 Delivery Payout Active</div>
                        <p class="text-blue-800 text-[11px] mt-0.5">Every successfully marked Delivered order automatically credits ₹3 to your ledger. Check your weekly bar chart for day-wise breakdown.</p>
                    </div>
                    <div class="p-3 bg-amber-50 rounded-2xl border border-amber-200">
                        <div class="font-bold text-amber-900">⚡ Campus Express Rush Hours</div>
                        <p class="text-amber-800 text-[11px] mt-0.5">Peak midnight hunger hours (10:00 PM - 01:30 AM). Multi-run orders eligible for fastest corridor batching.</p>
                    </div>
                </div>
                <button onclick="closePartnerModal()" class="w-full py-2.5 rounded-xl bg-[#0066cc] text-white font-bold text-xs">Close</button>
            </div>
        </div>
    `;
}

function openTaxRefundModal() {
    closePartnerDrawer();
    const modalContainer = document.getElementById('partner-modal-container');
    if (!modalContainer) return;
    modalContainer.innerHTML = `
        <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-[#0066cc]">receipt_long</span>
                        <h3 class="font-black text-base text-[#181c1f]">Tax Invoices & TDS Slips</h3>
                    </div>
                    <button onclick="closePartnerModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500">✕</button>
                </div>
                <div class="space-y-2 text-xs">
                    <p class="text-slate-600 font-medium">As an LPU campus gig delivery partner, your payouts are exempt from Section 194C withholding under student freelance tier.</p>
                    <div class="p-3 bg-[#F8FAFD] rounded-2xl border border-[#EBF0F7] space-y-1">
                        <div class="font-bold text-[#181c1f]">FY 2026-2027 Statement:</div>
                        <div class="text-slate-600">Total Orders Delivered: <span class="font-bold text-[#181c1f]">144 Orders</span></div>
                        <div class="text-slate-600">Calculated Payout: <span class="font-bold text-emerald-700">₹432.00</span></div>
                        <div class="text-slate-600">Tax Deducted: <span class="font-bold text-[#181c1f]">₹0.00</span></div>
                    </div>
                </div>
                <button onclick="showToast('Tax statement downloaded successfully', 'success'); closePartnerModal();" class="w-full py-2.5 rounded-xl bg-[#0066cc] text-white font-bold text-xs">Download PDF Statement</button>
            </div>
        </div>
    `;
}

function openPartnerHelpModal() {
    closePartnerDrawer();
    const modalContainer = document.getElementById('partner-modal-container');
    if (!modalContainer) return;
    modalContainer.innerHTML = `
        <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-emerald-600">support_agent</span>
                        <h3 class="font-black text-base text-[#181c1f]">Partner Support Helpline</h3>
                    </div>
                    <button onclick="closePartnerModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500">✕</button>
                </div>
                <div class="space-y-3 text-xs">
                    <div class="p-3 bg-emerald-50 rounded-2xl border border-emerald-200">
                        <div class="font-bold text-emerald-900">Campus Hub Central Dispatch Desk</div>
                        <div class="text-emerald-800 text-[11px] mt-0.5">Phone: +91 98765 43210 (Direct Campus extension)</div>
                        <div class="text-emerald-800 text-[11px]">Location: Ground Floor Dispatch Hub</div>
                    </div>
                    <div class="p-3 bg-[#F8FAFD] rounded-2xl border border-[#EBF0F7]">
                        <div class="font-bold text-[#181c1f]">Emergency Assistance</div>
                        <p class="text-slate-600 text-[11px] mt-0.5">For hostel security gate clearance or student room entry queries, contact Hub supervisor on duty.</p>
                    </div>
                </div>
                <button onclick="closePartnerModal()" class="w-full py-2.5 rounded-xl bg-[#0066cc] text-white font-bold text-xs">Close</button>
            </div>
        </div>
    `;
}

function showEarningsInfoModal() {
    const modalContainer = document.getElementById('partner-modal-container');
    if (!modalContainer) return;
    modalContainer.innerHTML = `
        <div class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div class="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-[#0066cc]">info</span>
                        <h3 class="font-black text-base text-[#181c1f]">How Your Earnings Are Calculated</h3>
                    </div>
                    <button onclick="closePartnerModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500">✕</button>
                </div>
                <div class="space-y-3 text-xs">
                    <div class="p-3 bg-blue-50 rounded-2xl border border-blue-200 space-y-1">
                        <div class="font-black text-[#0066cc]">1. Order Payout (₹3.00 / Delivered Order)</div>
                        <p class="text-slate-600">Every single order marked Delivered generates a ₹3.00 delivery fee credited to the assigned delivery partner.</p>
                    </div>
                    <div class="p-3 bg-[#F8FAFD] rounded-2xl border border-[#EBF0F7] space-y-1">
                        <div class="font-bold text-[#181c1f]">2. Single Runs vs Multi Runs</div>
                        <p class="text-slate-600">Orders delivered individually are Single Runs. Multiple deliveries carried in the same 15-minute window are batched as Multi Runs.</p>
                    </div>
                    <div class="p-3 bg-[#F8FAFD] rounded-2xl border border-[#EBF0F7] space-y-1">
                        <div class="font-bold text-[#181c1f]">3. Day-Wise Statistics</div>
                        <p class="text-slate-600">The bar chart aggregates orders by calendar date (Monday to Sunday in Weekly mode, and whole month in Monthly mode).</p>
                    </div>
                </div>
                <button onclick="closePartnerModal()" class="w-full py-2.5 rounded-xl bg-[#0066cc] text-white font-bold text-xs">Got it</button>
            </div>
        </div>
    `;
}

function closePartnerModal() {
    const modalContainer = document.getElementById('partner-modal-container');
    if (modalContainer) modalContainer.innerHTML = '';
}

// ============================================================
// BACKUP & DISASTER RECOVERY (0 - 100) CLIENT CONTROLLER
// ============================================================

let currentLoadedBackupZip = null;
let currentLoadedBackupManifest = null;
let currentBackupStatus = null;

async function parseBackupResponseJson(res) {
    const rawText = await res.text();
    let data = null;
    try {
        data = rawText ? JSON.parse(rawText) : {};
    } catch (_) {
        const snippet = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 140);
        throw new Error(`Server returned invalid response (HTTP ${res.status}): ${snippet || 'Empty body'}`);
    }
    if (!res.ok) {
        throw new Error((data && data.error) ? data.error : `Server error (HTTP ${res.status})`);
    }
    return data;
}

/**
 * Fetch and display current live system snapshot metrics
 */
async function loadBackupDashboard() {
    const token = adminToken || localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token');
    try {
        const res = await fetchWithTimeout('/api/admin/backup/status', {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await parseBackupResponseJson(res);
        if (!data.success) {
            showToast(data.error || 'Failed to fetch backup status', 'error');
            return;
        }

        currentBackupStatus = data;
        const tables = data.tables || {};

        // Update Snapshot Cards
        const elUsers = document.getElementById('backup-stat-users');
        if (elUsers) elUsers.textContent = (tables.users !== undefined && tables.users >= 0) ? tables.users.toLocaleString() : '0';

        const elProducts = document.getElementById('backup-stat-products');
        if (elProducts) elProducts.textContent = (tables.products !== undefined && tables.products >= 0) ? tables.products.toLocaleString() : '0';

        const elOrders = document.getElementById('backup-stat-orders');
        if (elOrders) {
            const oCount = tables.orders || 0;
            const iCount = tables.order_items || 0;
            elOrders.textContent = `${oCount.toLocaleString()} (${iCount} items)`;
        }

        const elUploads = document.getElementById('backup-stat-uploads');
        if (elUploads) {
            const up = data.uploads || { count: 0, size_mb: 0 };
            elUploads.textContent = `${up.count} files (${up.size_mb} MB)`;
        }
    } catch (err) {
        console.error('[Backup Dashboard Error]:', err);
        showToast('Error loading backup metrics: ' + err.message, 'error');
    }
}

/**
 * 1-Click System Export (0 - 100):
 * Queries metadata + cursor-paginated table slices (Vercel 4.5MB safe), downloads images via CDN,
 * and bundles everything into a standard .ZIP archive client-side.
 */
async function startFullSystemExport() {
    if (typeof JSZip === 'undefined') {
        showToast('Archive engine is initializing. Please try again in a few seconds.', 'warning');
        return;
    }

    const token = adminToken || localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token');
    const btn = document.getElementById('btn-start-export');
    const progressWrap = document.getElementById('backup-export-progress-wrap');
    const progressBar = document.getElementById('backup-export-bar');
    const statusText = document.getElementById('backup-export-status-text');
    const percentText = document.getElementById('backup-export-percent-text');

    if (btn) btn.disabled = true;
    if (progressWrap) progressWrap.classList.remove('hidden');

    function updateExportProgress(percent, text) {
        if (progressBar) progressBar.style.width = `${percent}%`;
        if (percentText) percentText.textContent = `${percent}%`;
        if (statusText) statusText.textContent = text;
    }

    try {
        updateExportProgress(5, 'Reading backup manifest & server configurations...');
        const metaRes = await fetchWithTimeout('/api/admin/backup/export-meta', {
            headers: { 'Authorization': `Bearer ${token}` }
        }, 30000);
        const metaPayload = await parseBackupResponseJson(metaRes);

        if (!metaPayload.success) {
            throw new Error(metaPayload.error || 'Server rejected export request');
        }

        const { manifest, configs, uploads } = metaPayload;
        const tableOrder = manifest.table_order || [
            'users',
            'products',
            'app_availability',
            'blacklisted_users',
            'orders',
            'order_items',
            'cart_items',
            'audit_logs'
        ];
        const totalExpectedRows = Math.max(
            1,
            tableOrder.reduce((sum, t) => sum + Number((manifest.tables && manifest.tables[t]) || 0), 0)
        );

        const zip = new JSZip();
        const dbFolder = zip.folder('database');
        const exportedCounts = {};
        let totalFetchedRows = 0;

        // 1. Export each database table in Vercel-safe cursor chunks
        for (const tableName of tableOrder) {
            const tableRows = [];
            let cursor = null;
            let hasMore = true;

            while (hasMore) {
                const qs = new URLSearchParams({
                    table: tableName,
                    limit: '900'
                });
                if (cursor !== null) qs.set('cursor', cursor);

                const chunkRes = await fetchWithTimeout(`/api/admin/backup/export-table?${qs.toString()}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                }, 30000);
                const chunk = await parseBackupResponseJson(chunkRes);
                if (!chunk.success) {
                    throw new Error(chunk.error || `Failed exporting table ${tableName}`);
                }

                const batchRows = Array.isArray(chunk.rows) ? chunk.rows : [];
                for (let i = 0; i < batchRows.length; i++) {
                    tableRows.push(batchRows[i]);
                }
                totalFetchedRows += batchRows.length;

                const pct = Math.min(45, 5 + Math.round((totalFetchedRows / totalExpectedRows) * 40));
                updateExportProgress(pct, `Extracting ${tableName} (${tableRows.length.toLocaleString()} rows)...`);

                const nextCursor = chunk.nextCursor || null;
                if (!chunk.hasMore || !nextCursor || nextCursor === cursor) {
                    hasMore = false;
                } else {
                    cursor = nextCursor;
                }
            }

            exportedCounts[tableName] = tableRows.length;
            const serialized = tableRows.length > 5000
                ? JSON.stringify(tableRows)
                : JSON.stringify(tableRows, null, 2);
            dbFolder.file(`${tableName}.json`, serialized);
        }

        manifest.tables = exportedCounts;
        zip.file('manifest.json', JSON.stringify(manifest, null, 2));

        // 2. Add Server Configs
        const configFolder = zip.folder('config');
        for (const [cfgKey, cfgData] of Object.entries(configs || {})) {
            if (cfgData !== null && cfgData !== undefined) {
                configFolder.file(`${cfgKey}.json`, JSON.stringify(cfgData, null, 2));
            }
        }

        // 3. Download and Add Images via CDN
        const uploadsFolder = zip.folder('uploads');
        const totalImages = (uploads || []).length;
        let downloadedCount = 0;

        for (const img of (uploads || [])) {
            try {
                const imgRes = await fetch(img.url);
                if (imgRes.ok) {
                    const blob = await imgRes.blob();
                    uploadsFolder.file(img.filename, blob);
                }
            } catch (imgErr) {
                console.warn(`[Export Warning] Failed to bundle image ${img.filename}:`, imgErr.message);
            }
            downloadedCount++;
            const pct = Math.min(85, 45 + Math.round((downloadedCount / Math.max(1, totalImages)) * 40));
            updateExportProgress(pct, `Packaging images (${downloadedCount}/${totalImages})...`);
        }

        // 4. Compress Archive
        updateExportProgress(85, 'Compressing 0-100 system archive...');
        const zipBlob = await zip.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 }
        }, (meta) => {
            const pct = Math.min(99, 85 + Math.round(meta.percent * 0.14));
            updateExportProgress(pct, `Compressing archive (${Math.round(meta.percent)}%)...`);
        });

        updateExportProgress(100, 'Download starting...');

        // 5. Trigger Browser Download
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `LPUQuick_Full_Backup_${timestamp}.zip`;
        const blobUrl = URL.createObjectURL(zipBlob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);

        showToast('🎉 Complete 0-100 system backup archive downloaded!', 'success');
    } catch (err) {
        console.error('[Export Error]:', err);
        showToast('Backup export failed: ' + err.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
        setTimeout(() => {
            if (progressWrap) progressWrap.classList.add('hidden');
            updateExportProgress(0, '');
        }, 3000);
    }
}

/**
 * Handle selection / drop of backup ZIP file
 */
async function handleBackupFileSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (typeof JSZip === 'undefined') {
        showToast('Archive engine is initializing. Please wait.', 'warning');
        return;
    }

    try {
        showToast('Inspecting backup archive...', 'info');
        const zip = await JSZip.loadAsync(file);

        const manifestFile = zip.file('manifest.json');
        if (!manifestFile) {
            showToast('Invalid backup: manifest.json not found in archive.', 'error');
            return;
        }

        const manifest = JSON.parse(await manifestFile.async('string'));
        currentLoadedBackupZip = zip;
        currentLoadedBackupManifest = manifest;

        // Populate inspection card
        const card = document.getElementById('backup-inspection-card');
        if (card) card.classList.remove('hidden');

        const elApp = document.getElementById('inspect-backup-app');
        if (elApp) elApp.textContent = `${manifest.app || 'LPUQuick'} Backup v${manifest.version || '1.0'}`;

        const elDate = document.getElementById('inspect-backup-date');
        const exportDate = manifest.exported_at || manifest.created_at;
        if (elDate && exportDate) {
            elDate.textContent = `Created: ${new Date(exportDate).toLocaleString()}`;
        }

        const tables = manifest.tables || {};
        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val !== undefined ? val.toLocaleString() : '0';
        };

        setVal('inspect-users-count', tables.users);
        setVal('inspect-products-count', tables.products);
        setVal('inspect-orders-count', tables.orders);
        setVal('inspect-items-count', tables.order_items);
        setVal('inspect-images-count', manifest.uploads?.count || 0);
        setVal('inspect-configs-count', (manifest.configs || []).length);

        showToast('Backup archive verified! Choose restore strategy below.', 'success');
    } catch (err) {
        console.error('[Inspect Backup Error]:', err);
        showToast('Failed to parse backup archive: ' + err.message, 'error');
    }
}

/**
 * Confirm and execute full disaster recovery restore with chunked image batches
 */
async function confirmAndExecuteRestore() {
    if (!currentLoadedBackupZip || !currentLoadedBackupManifest) {
        showToast('Please select a valid backup ZIP archive first.', 'warning');
        return;
    }

    const selectedRadio = document.querySelector('input[name="restore-mode"]:checked');
    const mode = selectedRadio?.value || 'clean';

    const promptMessage = mode === 'clean'
        ? 'Type "RESTORE" to execute Clean Ditto Mirror restore. All existing records will be replaced with the backup archive data:'
        : 'Type "RESTORE" to execute Safe Merge restore. Matching records will be updated and new ones inserted:';

    const confirmation = prompt(promptMessage);
    if (confirmation !== 'RESTORE') {
        showToast('Restore cancelled by user.', 'info');
        return;
    }

    const token = adminToken || localStorage.getItem('lpuquick_admin_token') || sessionStorage.getItem('lpuquick_admin_token');
    const btn = document.getElementById('btn-execute-restore');
    const progressWrap = document.getElementById('backup-restore-progress-wrap');
    const progressBar = document.getElementById('backup-restore-bar');
    const statusText = document.getElementById('backup-restore-status-text');
    const percentText = document.getElementById('backup-restore-percent-text');

    if (btn) btn.disabled = true;
    if (progressWrap) progressWrap.classList.remove('hidden');

    function updateRestoreProgress(percent, text) {
        if (progressBar) progressBar.style.width = `${percent}%`;
        if (percentText) percentText.textContent = `${percent}%`;
        if (statusText) statusText.textContent = text;
    }

    try {
        const zip = currentLoadedBackupZip;

        // 1. Extract Database Tables from ZIP
        updateRestoreProgress(10, 'Extracting database tables from archive...');
        const tables = {};
        const expectedTables = [
            'users',
            'products',
            'app_availability',
            'blacklisted_users',
            'orders',
            'order_items',
            'cart_items',
            'audit_logs'
        ];

        for (const tableName of expectedTables) {
            const tableFile = zip.file(`database/${tableName}.json`);
            if (tableFile) {
                tables[tableName] = JSON.parse(await tableFile.async('string'));
            } else {
                tables[tableName] = [];
            }
        }

        // 2. Extract Configs from ZIP
        updateRestoreProgress(20, 'Extracting server configuration settings...');
        const configs = {};
        const configFiles = ['banners', 'delivery_settings', 'rider_availability', 'push_subscriptions'];
        for (const cfg of configFiles) {
            const cfgFile = zip.file(`config/${cfg}.json`);
            if (cfgFile) {
                configs[cfg] = JSON.parse(await cfgFile.async('string'));
            }
        }

        // 3. Send Database + Configs in Vercel-safe chunks
        updateRestoreProgress(25, `Preparing restore (${mode.toUpperCase()} mode)...`);
        const prepRes = await fetchWithTimeout('/api/admin/backup/restore-prepare', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ configs, mode })
        }, 30000);
        const prepData = await parseBackupResponseJson(prepRes);
        if (!prepData.success) {
            throw new Error(prepData.error || 'Failed preparing system restore');
        }

        const totalRestoreRows = Math.max(
            1,
            expectedTables.reduce((sum, t) => sum + ((tables[t] && tables[t].length) || 0), 0)
        );
        let uploadedRows = 0;
        const dbBatchSize = 400;

        for (const tableName of expectedTables) {
            const tableRows = Array.isArray(tables[tableName]) ? tables[tableName] : [];
            for (let i = 0; i < tableRows.length; i += dbBatchSize) {
                const batchRows = tableRows.slice(i, i + dbBatchSize);
                const batchRes = await fetchWithTimeout('/api/admin/backup/restore-table-batch', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ table: tableName, rows: batchRows })
                }, 30000);
                const batchData = await parseBackupResponseJson(batchRes);
                if (!batchData.success) {
                    throw new Error(batchData.error || `Failed restoring batch for ${tableName}`);
                }
                uploadedRows += batchRows.length;
                const pct = Math.min(50, 25 + Math.round((uploadedRows / totalRestoreRows) * 25));
                updateRestoreProgress(pct, `Restoring ${tableName} (${Math.min(i + batchRows.length, tableRows.length).toLocaleString()}/${tableRows.length.toLocaleString()})...`);
            }
        }

        // 4. Extract and Batch Upload Images (Vercel-Safe Chunks of 6 images)
        updateRestoreProgress(50, 'Extracting image assets from archive...');
        const imageEntries = [];
        for (const relPath of Object.keys(zip.files)) {
            if (relPath.startsWith('uploads/') && !relPath.endsWith('/')) {
                const filename = relPath.replace('uploads/', '');
                const base64Data = await zip.file(relPath).async('base64');
                imageEntries.push({ filename, data: base64Data });
            }
        }

        const totalImgs = imageEntries.length;
        const imgBatchSize = 6;
        let uploadedImgs = 0;

        for (let i = 0; i < totalImgs; i += imgBatchSize) {
            const batch = imageEntries.slice(i, i + imgBatchSize);
            const pct = Math.min(85, 50 + Math.round((uploadedImgs / Math.max(1, totalImgs)) * 35));
            updateRestoreProgress(pct, `Restoring images (${uploadedImgs}/${totalImgs})...`);

            const imgRes = await fetchWithTimeout('/api/admin/backup/restore-images', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ files: batch })
            }, 60000);
            const imgData = await parseBackupResponseJson(imgRes);
            if (!imgData.success) {
                console.warn('[Restore Image Batch Warning]:', imgData.error);
            }
            uploadedImgs += batch.length;
        }

        // 5. Run Post-Restoration Integrity Verification
        updateRestoreProgress(90, 'Verifying system integrity against manifest...');
        const verifyRes = await fetchWithTimeout('/api/admin/backup/verify', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ manifest: currentLoadedBackupManifest })
        }, 60000);
        const verifyData = await parseBackupResponseJson(verifyRes);

        updateRestoreProgress(100, 'Restoration complete!');

        const isFullyVerified = verifyData.report?.verified;
        if (isFullyVerified) {
            showToast('🎉 100% COMPLETE SYSTEM RESTORE SUCCESSFUL & VERIFIED!', 'success');
        } else {
            showToast('System restored with minor count variations (check audit logs).', 'warning');
        }

        // Refresh live dashboard metrics
        await loadBackupDashboard();

        // Hide pre-restore inspection card
        const card = document.getElementById('backup-inspection-card');
        if (card) card.classList.add('hidden');
        currentLoadedBackupZip = null;
        currentLoadedBackupManifest = null;
    } catch (err) {
        console.error('[Full Restore Error]:', err);
        showToast('Restore failed: ' + err.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
        setTimeout(() => {
            if (progressWrap) progressWrap.classList.add('hidden');
            updateRestoreProgress(0, '');
        }, 3500);
    }
}






// Toggle Employee / Staff Duty Status (On Duty / Off Duty) across Admin Console
window.toggleEmployeeDuty = async function (empId, setOnDuty) {
    if (!empId) return;
    try {
        const res = await fetch(`/api/admin/employees/${empId}/duty-status`, {
            method: 'PUT',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ is_on_duty: setOnDuty, duty_status: setOnDuty ? 'ON_DUTY' : 'OFF_DUTY', status: setOnDuty ? 'Active' : 'Offline' })
        });
        const data = await res.json();
        if (data.success) {
            showToast(`Duty status updated: ${setOnDuty ? '🟢 ON DUTY (Online)' : '⚪ OFF DUTY (Offline)'}`, 'success');

            // 1. Update in-memory employeesCache
            if (typeof employeesCache !== 'undefined' && Array.isArray(employeesCache)) {
                const found = employeesCache.find(e => e.id === empId);
                if (found) {
                    found.is_on_duty = setOnDuty;
                    found.duty_status = setOnDuty ? 'ON_DUTY' : 'OFF_DUTY';
                    if (found.delivery_data) {
                        found.delivery_data.duty_status = setOnDuty ? 'ON_DUTY' : 'OFF_DUTY';
                    }
                }
                const onDutyCount = employeesCache.filter(e => e.duty_status === 'ON_DUTY' || e.is_on_duty).length;
                const statOnDuty = document.getElementById('stat-emp-onduty');
                if (statOnDuty) statOnDuty.textContent = onDutyCount;
                filterEmployeesList();
            } else if (typeof loadEmployeesList === 'function') {
                loadEmployeesList();
            }

            // 2. Update in-memory staffCache
            if (typeof staffCache !== 'undefined' && Array.isArray(staffCache)) {
                const foundStaff = staffCache.find(s => s.id === empId);
                if (foundStaff) {
                    foundStaff.is_on_duty = setOnDuty;
                    foundStaff.duty_status = setOnDuty ? 'ON_DUTY' : 'OFF_DUTY';
                }
                renderStaffTable(staffCache);
            }

            // 3. If current logged-in user changed their own duty status, keep local state in sync
            if (currentAdminProfile && currentAdminProfile.id === empId) {
                partnerIsOnDuty = setOnDuty;
                if (typeof updatePartnerDutyUI === 'function') {
                    updatePartnerDutyUI(partnerIsOnDuty);
                }
            }
        } else {
            showToast(data.error || 'Failed to update duty status', 'error');
        }
    } catch (err) {
        console.error('[toggleEmployeeDuty Error]:', err);
        showToast('Network error updating duty status: ' + err.message, 'error');
    }
};

// =========================================================================
// OWNER-ONLY: OFFERS & CHARGES CONTROLLER
// =========================================================================

let currentOffersSettings = null;

/**
 * Loads the active Offers & Charges configuration from backend API
 */
async function loadOffersChargesView() {
    // 1. Role-check guard: Owner only
    if (currentAdminProfile && !currentAdminProfile.is_owner) {
        showToast('Access restricted: Owner/Super Admin only.', 'error');
        switchView('dashboard');
        return;
    }

    const alertEl = document.getElementById('offers-charges-alert');
    if (alertEl) alertEl.classList.add('hidden');

    const statusPill = document.getElementById('offers-status-pill');
    if (statusPill) {
        statusPill.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-spin"></span> Syncing...';
    }

    try {
        const res = await fetchWithTimeout('/api/admin/offers-charges', {
            headers: getAuthHeaders()
        }, 5000);

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || `HTTP ${res.status} Error`);
        }

        const data = await res.json();
        if (data.success && data.settings) {
            currentOffersSettings = data.settings;
            populateOffersChargesForm(data.settings);
            updateOffersChargesLivePreview();

            if (statusPill) {
                statusPill.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Cloud Synced';
            }
        } else {
            throw new Error(data.error || 'Failed to load offers configuration');
        }
    } catch (err) {
        console.error('[loadOffersChargesView Error]:', err);
        showOffersChargesAlert('Could not load configuration: ' + err.message, 'error');
        if (statusPill) {
            statusPill.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Sync Failed';
        }
    }
}

/**
 * Populates all form fields with settings received from the server
 */
function populateOffersChargesForm(settings) {
    if (!settings) return;

    // Master Switch
    const offersActive = Boolean(settings.offers_enabled);
    updateMasterSwitchUI('offers-master-switch', 'offers-master-switch-knob', 'offers-master-switch-label', offersActive, 'ON', 'OFF');
    const fieldsContainer = document.getElementById('offers-config-fields');
    if (fieldsContainer) {
        fieldsContainer.style.opacity = offersActive ? '1' : '0.55';
    }

    // Offer Type
    const offerType = settings.offer_type || 'percentage';
    const radio = document.querySelector(`input[name="offer_type"][value="${offerType}"]`);
    if (radio) radio.checked = true;

    // Discount Value & Unit
    const discInput = document.getElementById('input-discount-val');
    if (discInput) discInput.value = settings.offer_value ?? 10;
    updateOfferUnitLabel(offerType);

    // Min Order & Max Discount
    const minOrderInput = document.getElementById('input-offer-min-order');
    if (minOrderInput) minOrderInput.value = settings.minimum_order_value ?? 199;

    const maxDiscInput = document.getElementById('input-offer-max-discount');
    if (maxDiscInput) maxDiscInput.value = settings.maximum_discount ?? 50;

    // Dates
    const startInput = document.getElementById('input-offer-start-date');
    if (startInput) {
        startInput.value = settings.start_date ? formatForDatetimeLocal(settings.start_date) : '';
    }
    const endInput = document.getElementById('input-offer-end-date');
    if (endInput) {
        endInput.value = settings.end_date ? formatForDatetimeLocal(settings.end_date) : '';
    }

    // Delivery Fee
    const delFeeInput = document.getElementById('input-delivery-fee');
    if (delFeeInput) delFeeInput.value = settings.delivery_fee ?? 0;

    const freeDelActive = Boolean(settings.free_delivery_enabled);
    updateMasterSwitchUI('free-delivery-switch', 'free-delivery-switch-knob', 'free-delivery-switch-label', freeDelActive, 'Free: ON', 'Free: OFF');

    const freeThreshInput = document.getElementById('input-free-delivery-threshold');
    if (freeThreshInput) freeThreshInput.value = settings.free_delivery_threshold ?? 199;

    // Handling Fee
    const handlingActive = Boolean(settings.handling_fee_enabled);
    updateMasterSwitchUI('handling-fee-switch', 'handling-fee-switch-knob', 'handling-fee-switch-label', handlingActive, 'ON', 'OFF');

    const handlingFeeInput = document.getElementById('input-handling-fee');
    if (handlingFeeInput) handlingFeeInput.value = settings.handling_fee ?? 3;

    const minCartInput = document.getElementById('input-min-cart-val');
    if (minCartInput) minCartInput.value = settings.min_cart_value ?? 35;

    // Audit Info
    const updatedByEl = document.getElementById('offers-last-updated-by');
    if (updatedByEl) updatedByEl.textContent = settings.updated_by || 'Owner';

    const updatedAtEl = document.getElementById('offers-last-updated-at');
    if (updatedAtEl) {
        if (settings.updated_at) {
            const dt = new Date(settings.updated_at);
            updatedAtEl.textContent = dt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
        } else {
            updatedAtEl.textContent = 'Never';
        }
    }
}

function updateMasterSwitchUI(btnId, knobId, labelId, isActive, activeText, inactiveText) {
    const btn = document.getElementById(btnId);
    const knob = document.getElementById(knobId);
    const label = document.getElementById(labelId);

    if (btn) {
        btn.dataset.active = isActive ? 'true' : 'false';
        btn.className = `relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${isActive ? 'bg-emerald-600' : 'bg-slate-300'}`;
    }
    if (knob) {
        knob.className = `pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${isActive ? 'translate-x-5' : 'translate-x-0'}`;
    }
    if (label) {
        label.textContent = isActive ? activeText : inactiveText;
        label.className = `text-xs font-bold ${isActive ? 'text-emerald-700' : 'text-slate-500'}`;
    }
}

function toggleOffersMasterSwitch() {
    const btn = document.getElementById('offers-master-switch');
    if (!btn) return;
    const current = btn.dataset.active === 'true';
    const next = !current;
    updateMasterSwitchUI('offers-master-switch', 'offers-master-switch-knob', 'offers-master-switch-label', next, 'ON', 'OFF');

    const fieldsContainer = document.getElementById('offers-config-fields');
    if (fieldsContainer) {
        fieldsContainer.style.opacity = next ? '1' : '0.55';
    }
    updateOffersChargesLivePreview();
}

function toggleFreeDeliverySwitch() {
    const btn = document.getElementById('free-delivery-switch');
    if (!btn) return;
    const current = btn.dataset.active === 'true';
    const next = !current;
    updateMasterSwitchUI('free-delivery-switch', 'free-delivery-switch-knob', 'free-delivery-switch-label', next, 'Free: ON', 'Free: OFF');
    updateOffersChargesLivePreview();
}

function toggleHandlingFeeSwitch() {
    const btn = document.getElementById('handling-fee-switch');
    if (!btn) return;
    const current = btn.dataset.active === 'true';
    const next = !current;
    updateMasterSwitchUI('handling-fee-switch', 'handling-fee-switch-knob', 'handling-fee-switch-label', next, 'ON', 'OFF');
    updateOffersChargesLivePreview();
}

function updateOfferUnitLabel(offerType) {
    const lbl = document.getElementById('lbl-discount-val');
    const unit = document.getElementById('unit-discount-val');
    const discInput = document.getElementById('input-discount-val');

    if (offerType === 'percentage') {
        if (lbl) lbl.textContent = 'Discount Value (%)';
        if (unit) unit.textContent = '%';
        if (discInput) {
            discInput.max = '100';
            discInput.step = '1';
        }
    } else if (offerType === 'fixed') {
        if (lbl) lbl.textContent = 'Discount Amount (₹)';
        if (unit) unit.textContent = '₹';
        if (discInput) {
            discInput.removeAttribute('max');
            discInput.step = '1';
        }
    } else {
        if (lbl) lbl.textContent = 'Discount (N/A for Free Delivery)';
        if (unit) unit.textContent = '—';
    }
}

function handleOfferFieldChange() {
    const offerType = document.querySelector('input[name="offer_type"]:checked')?.value || 'percentage';
    updateOfferUnitLabel(offerType);
    updateOffersChargesLivePreview();
}

function setPreviewSubtotal(amount) {
    const input = document.getElementById('preview-sample-subtotal');
    if (input) {
        input.value = amount;
        updateOffersChargesLivePreview();
    }
}

/**
 * Live Interactive Preview Calculation (Section 16 Specification)
 */
function updateOffersChargesLivePreview() {
    const sampleSubtotal = Math.max(0, Number(document.getElementById('preview-sample-subtotal')?.value) || 0);
    const offersEnabled = document.getElementById('offers-master-switch')?.dataset.active === 'true';
    const offerType = document.querySelector('input[name="offer_type"]:checked')?.value || 'percentage';
    const offerValue = Math.max(0, Number(document.getElementById('input-discount-val')?.value) || 0);
    const minOrderValue = Math.max(0, Number(document.getElementById('input-offer-min-order')?.value) || 0);
    const maxDiscount = Math.max(0, Number(document.getElementById('input-offer-max-discount')?.value) || 0);

    const deliveryFeeBase = Math.max(0, Number(document.getElementById('input-delivery-fee')?.value) || 0);
    const freeDeliveryEnabled = document.getElementById('free-delivery-switch')?.dataset.active === 'true';
    const freeDeliveryThreshold = Math.max(0, Number(document.getElementById('input-free-delivery-threshold')?.value) || 0);

    const handlingFeeEnabled = document.getElementById('handling-fee-switch')?.dataset.active === 'true';
    const handlingFeeVal = Math.max(0, Number(document.getElementById('input-handling-fee')?.value) || 0);

    // 1. Subtotal
    const subtotal = sampleSubtotal;

    // 2. Global Offer Calculation
    let discount = 0;
    let offerNote = 'None';
    const meetsOfferMin = subtotal >= minOrderValue;

    if (offersEnabled && meetsOfferMin && subtotal > 0) {
        if (offerType === 'percentage') {
            const rawDisc = Math.round(subtotal * (offerValue / 100));
            discount = maxDiscount > 0 ? Math.min(rawDisc, maxDiscount) : rawDisc;
            offerNote = `${offerValue}% OFF`;
        } else if (offerType === 'fixed') {
            discount = Math.min(subtotal, offerValue);
            offerNote = `₹${offerValue} OFF`;
        } else if (offerType === 'free_delivery') {
            discount = 0;
            offerNote = 'Free Delivery';
        }
    }

    // 3. Delivery Fee
    let calculatedDelivery = deliveryFeeBase;
    let isFreeDelivery = false;

    if (subtotal === 0) {
        calculatedDelivery = 0;
        isFreeDelivery = true;
    } else if (deliveryFeeBase <= 0) {
        calculatedDelivery = 0;
        isFreeDelivery = true;
    } else {
        const meetsThreshold = freeDeliveryEnabled && subtotal >= freeDeliveryThreshold;
        const meetsFreeOffer = offersEnabled && offerType === 'free_delivery' && meetsOfferMin;
        if (meetsThreshold || meetsFreeOffer) {
            calculatedDelivery = 0;
            isFreeDelivery = true;
        } else {
            calculatedDelivery = deliveryFeeBase;
            isFreeDelivery = false;
        }
    }

    // 4. Handling Fee
    let calculatedHandling = 0;
    if (subtotal > 0 && handlingFeeEnabled) {
        calculatedHandling = handlingFeeVal;
    }

    // 5. Final Total
    const finalTotal = Math.max(0, subtotal - discount + calculatedDelivery + calculatedHandling);

    // Update DOM
    const simLabel = document.getElementById('preview-simulated-label');
    if (simLabel) simLabel.textContent = `₹${subtotal}`;

    const lineSubtotal = document.getElementById('preview-line-subtotal');
    if (lineSubtotal) lineSubtotal.textContent = `₹${subtotal}`;

    const offerRow = document.getElementById('preview-line-offer-row');
    const lineOffer = document.getElementById('preview-line-offer');
    const lineOfferName = document.getElementById('preview-line-offer-name');
    if (lineOffer && lineOfferName) {
        if (discount > 0) {
            lineOffer.textContent = `-₹${discount}`;
            lineOfferName.textContent = offerNote;
            if (offerRow) offerRow.style.display = 'flex';
        } else {
            lineOffer.textContent = '₹0';
            lineOfferName.textContent = offersEnabled ? (meetsOfferMin ? '₹0' : `Min ₹${minOrderValue}`) : 'OFF';
            if (offerRow) offerRow.style.display = offersEnabled ? 'flex' : 'none';
        }
    }

    const lineDelivery = document.getElementById('preview-line-delivery');
    const lineDeliveryWrap = document.getElementById('preview-line-delivery-wrap');
    if (lineDelivery) {
        if (isFreeDelivery) {
            lineDelivery.textContent = 'FREE';
            lineDelivery.className = 'text-emerald-600 font-black';
            if (deliveryFeeBase > 0 && lineDeliveryWrap) {
                lineDeliveryWrap.innerHTML = `<span class="line-through text-[11px] text-slate-400">₹${deliveryFeeBase}</span> <span class="text-emerald-600 font-black">FREE</span>`;
            } else if (lineDeliveryWrap) {
                lineDeliveryWrap.innerHTML = `<span class="text-emerald-600 font-black">FREE</span>`;
            }
        } else {
            if (lineDeliveryWrap) {
                lineDeliveryWrap.innerHTML = `<span class="text-slate-900 font-bold">₹${calculatedDelivery}</span>`;
            }
        }
    }

    const lineHandling = document.getElementById('preview-line-handling');
    if (lineHandling) {
        lineHandling.textContent = calculatedHandling > 0 ? `₹${calculatedHandling}` : '₹0';
    }

    const lineTotal = document.getElementById('preview-line-total');
    if (lineTotal) lineTotal.textContent = `₹${finalTotal}`;

    // Explanation banner
    const expText = document.getElementById('preview-explanation-text');
    if (expText) {
        let msg = `Subtotal ₹${subtotal}: `;
        if (offersEnabled) {
            if (meetsOfferMin) {
                msg += `Qualifies for ${offerNote}${discount > 0 ? ` (-₹${discount})` : ''}. `;
            } else {
                msg += `Order below offer min (₹${minOrderValue}) — no discount applied. `;
            }
        } else {
            msg += 'Global offers are turned OFF. ';
        }

        if (isFreeDelivery) {
            msg += 'Delivery is FREE. ';
        } else {
            msg += `Delivery fee is ₹${calculatedDelivery}. `;
        }

        if (calculatedHandling > 0) {
            msg += `Handling fee is ₹${calculatedHandling}.`;
        }
        expText.textContent = msg;
    }
}

/**
 * Saves all Offers & Charges settings to Supabase
 */
async function saveOffersCharges() {
    if (currentAdminProfile && !currentAdminProfile.is_owner) {
        showToast('Access restricted: Owner only.', 'error');
        return;
    }

    // 1. Gather & Validate Inputs
    const offersEnabled = document.getElementById('offers-master-switch')?.dataset.active === 'true';
    const offerType = document.querySelector('input[name="offer_type"]:checked')?.value || 'percentage';
    const offerValue = Number(document.getElementById('input-discount-val')?.value);
    const minOrderValue = Number(document.getElementById('input-offer-min-order')?.value);
    const maxDiscount = Number(document.getElementById('input-offer-max-discount')?.value);

    const startDateVal = document.getElementById('input-offer-start-date')?.value;
    const endDateVal = document.getElementById('input-offer-end-date')?.value;

    const deliveryFee = Number(document.getElementById('input-delivery-fee')?.value);
    const freeDeliveryEnabled = document.getElementById('free-delivery-switch')?.dataset.active === 'true';
    const freeDeliveryThreshold = Number(document.getElementById('input-free-delivery-threshold')?.value);

    const handlingFeeEnabled = document.getElementById('handling-fee-switch')?.dataset.active === 'true';
    const handlingFee = Number(document.getElementById('input-handling-fee')?.value);
    const minCartVal = Number(document.getElementById('input-min-cart-val')?.value);

    // Validation (Section 18)
    const errors = [];
    if (!Number.isFinite(deliveryFee) || deliveryFee < 0) {
        errors.push('Delivery Fee must be a valid number >= 0.');
    }
    if (!Number.isFinite(handlingFee) || handlingFee < 0) {
        errors.push('Handling Fee must be a valid number >= 0.');
    }
    if (!Number.isFinite(offerValue) || offerValue < 0) {
        errors.push('Discount Value must be a valid number >= 0.');
    } else if (offerType === 'percentage' && (offerValue < 0 || offerValue > 100)) {
        errors.push('Percentage discount must be between 0% and 100%.');
    }
    if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
        errors.push('Minimum Order Value must be a valid number >= 0.');
    }
    if (!Number.isFinite(maxDiscount) || maxDiscount < 0) {
        errors.push('Maximum Discount must be a valid number >= 0.');
    }
    if (!Number.isFinite(freeDeliveryThreshold) || freeDeliveryThreshold < 0) {
        errors.push('Free Delivery Threshold must be a valid number >= 0.');
    }
    if (!Number.isFinite(minCartVal) || minCartVal < 0) {
        errors.push('Minimum Cart Order must be a valid number >= 0.');
    }

    let startDateIso = null;
    if (startDateVal) {
        const d = new Date(startDateVal);
        if (isNaN(d.getTime())) errors.push('Start Date is invalid.');
        else startDateIso = d.toISOString();
    }

    let endDateIso = null;
    if (endDateVal) {
        const d = new Date(endDateVal);
        if (isNaN(d.getTime())) errors.push('End Date is invalid.');
        else endDateIso = d.toISOString();
    }

    if (startDateIso && endDateIso && new Date(startDateIso) > new Date(endDateIso)) {
        errors.push('End Date cannot be earlier than Start Date.');
    }

    if (errors.length > 0) {
        showOffersChargesAlert(errors.join('<br>'), 'error');
        showToast('Please fix validation errors before saving.', 'error');
        return;
    }

    // 2. Prepare payload
    const payload = {
        offers_enabled: offersEnabled,
        offer_type: offerType,
        offer_value: offerValue,
        minimum_order_value: minOrderValue,
        maximum_discount: maxDiscount,
        free_delivery_enabled: freeDeliveryEnabled,
        free_delivery_threshold: freeDeliveryThreshold,
        delivery_fee: deliveryFee,
        handling_fee: handlingFee,
        handling_fee_enabled: handlingFeeEnabled,
        min_cart_value: minCartVal,
        start_date: startDateIso,
        end_date: endDateIso,
        expected_updated_at: currentOffersSettings?.updated_at || null
    };

    // 3. UI Loading State (Prevent duplicate Save requests - Section 17)
    const btnSave = document.getElementById('btn-save-offers');
    const btnSaveTop = document.getElementById('btn-save-offers-top');
    const btnText = document.getElementById('btn-save-offers-text');

    if (btnSave) btnSave.disabled = true;
    if (btnSaveTop) btnSaveTop.disabled = true;
    if (btnText) btnText.textContent = 'Saving to Supabase Cloud...';

    try {
        const res = await fetchWithTimeout('/api/admin/offers-charges', {
            method: 'POST',
            headers: {
                ...getAuthHeaders(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        }, 8000);

        const data = await res.json();
        if (res.ok && data.success && data.settings) {
            currentOffersSettings = data.settings;
            populateOffersChargesForm(data.settings);
            updateOffersChargesLivePreview();

            showOffersChargesAlert('✓ Saved successfully! The new offers, delivery fees, and handling charges are now live for all customer checkouts.', 'success');
            showToast('✓ Offers & charges saved successfully!', 'success');
        } else {
            throw new Error(data.error || 'Failed to save settings.');
        }
    } catch (err) {
        console.error('[saveOffersCharges Error]:', err);
        showOffersChargesAlert('Database update failed: ' + err.message + '. Last confirmed configuration was kept.', 'error');
        showToast('Failed to save settings: ' + err.message, 'error');
    } finally {
        if (btnSave) btnSave.disabled = false;
        if (btnSaveTop) btnSaveTop.disabled = false;
        if (btnText) btnText.textContent = 'Save All Offers & Charges';
    }
}

function showOffersChargesAlert(htmlMessage, type = 'success') {
    const alertEl = document.getElementById('offers-charges-alert');
    if (!alertEl) return;

    alertEl.innerHTML = htmlMessage;
    alertEl.classList.remove('hidden', 'bg-emerald-50', 'border-emerald-300', 'text-emerald-900', 'bg-rose-50', 'border-rose-300', 'text-rose-900');

    if (type === 'success') {
        alertEl.classList.add('bg-emerald-50', 'border-emerald-300', 'text-emerald-900');
    } else {
        alertEl.classList.add('bg-rose-50', 'border-rose-300', 'text-rose-900');
    }
    alertEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function formatForDatetimeLocal(isoString) {
    if (!isoString) return '';
    try {
        const d = new Date(isoString);
        const pad = n => String(n).padStart(2, '0');
        const YYYY = d.getFullYear();
        const MM = pad(d.getMonth() + 1);
        const DD = pad(d.getDate());
        const hh = pad(d.getHours());
        const mm = pad(d.getMinutes());
        return `${YYYY}-${MM}-${DD}T${hh}:${mm}`;
    } catch (e) {
        return '';
    }
}

// ============================================================
// SUPER ADMIN PAYMENT & REFUND MANAGEMENT JAVASCRIPT CONTROLLERS
// ============================================================
let currentPaymentsPage = 1;
let currentPaymentsLimit = 25;
let activePaymentTxns = [];
let activePaymentSummary = null;

// 1. Load Payment Management View
async function loadPaymentManagementView(page = 1) {
    currentPaymentsPage = page;
    const tbody = document.getElementById('payment-transactions-tbody');
    if (!tbody) return;

    const statusFilter = document.getElementById('pay-filter-status')?.value || 'ALL';
    const searchVal = document.getElementById('pay-search-input')?.value?.trim() || '';

    try {
        const queryParams = new URLSearchParams({
            page: String(page),
            limit: String(currentPaymentsLimit)
        });
        if (statusFilter !== 'ALL') queryParams.append('status', statusFilter);
        if (searchVal) queryParams.append('search', searchVal);

        const res = await fetchWithTimeout(`/api/admin/payments?${queryParams.toString()}`, {
            headers: getAuthHeaders()
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (!data.success) throw new Error(data.error || 'Failed to fetch payment records');

        activePaymentTxns = data.transactions || [];
        activePaymentSummary = data.summary || {};

        // Update 4 Summary KPI Cards
        updatePaymentSummaryCards(activePaymentSummary);

        // Render table rows
        renderPaymentTransactionsTable(activePaymentTxns);

        // Update pagination
        updatePaymentPagination(data.totalCount || 0, page, currentPaymentsLimit);
    } catch (err) {
        console.error('[loadPaymentManagementView Error]:', err);
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="p-8 text-center text-rose-500 font-bold">
                    <div class="flex flex-col items-center gap-2">
                        <span class="material-symbols-outlined text-2xl">error</span>
                        <span>Failed to load payment transactions: ${escapeHtml(err.message)}</span>
                        <button onclick="loadPaymentManagementView()" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-800">Retry</button>
                    </div>
                </td>
            </tr>
        `;
    }
}

function updatePaymentSummaryCards(summary = {}) {
    const elNet = document.getElementById('pay-stat-net');
    const elGross = document.getElementById('pay-stat-gross');
    const elRefunded = document.getElementById('pay-stat-refunded');
    const elPending = document.getElementById('pay-stat-pending');
    const elSuccessCount = document.getElementById('pay-stat-success-count');
    const elRefundCount = document.getElementById('pay-stat-refund-count');

    const net = Number(summary.netCollections || 0).toFixed(2);
    const gross = Number(summary.grossCollected || 0).toFixed(2);
    const refunded = Number(summary.totalRefunded || 0).toFixed(2);
    const pendingTotal = (summary.pendingCount || 0) + (summary.failedCount || 0);

    if (elNet) elNet.textContent = `₹${net}`;
    if (elGross) elGross.textContent = `₹${gross}`;
    if (elRefunded) elRefunded.textContent = `₹${refunded}`;
    if (elPending) elPending.textContent = `${pendingTotal} Orders`;
    if (elSuccessCount) elSuccessCount.textContent = summary.successfulCount || 0;
    if (elRefundCount) elRefundCount.textContent = summary.refundedCount || 0;
}

// 10 Status Badge Renderer
function getPaymentStatusBadge(status = '') {
    const s = String(status).trim();
    const map = {
        'Successful': { bg: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: 'check_circle', label: 'Successful' },
        'PAID': { bg: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: 'check_circle', label: 'Successful' },
        'Pending': { bg: 'bg-amber-100 text-amber-800 border-amber-300', icon: 'hourglass_top', label: 'Pending' },
        'Processing': { bg: 'bg-blue-100 text-blue-800 border-blue-300', icon: 'sync', label: 'Processing' },
        'Failed': { bg: 'bg-rose-100 text-rose-800 border-rose-300', icon: 'cancel', label: 'Failed' },
        'Cancelled': { bg: 'bg-slate-100 text-slate-800 border-slate-300', icon: 'block', label: 'Cancelled' },
        'Partially Refunded': { bg: 'bg-cyan-100 text-cyan-800 border-cyan-300', icon: 'call_split', label: 'Partially Refunded' },
        'Refund Successful': { bg: 'bg-teal-100 text-teal-800 border-teal-300', icon: 'replay', label: 'Refund Successful' },
        'Refund Pending': { bg: 'bg-purple-100 text-purple-800 border-purple-300', icon: 'hourglass_empty', label: 'Refund Pending' },
        'Refund Processing': { bg: 'bg-indigo-100 text-indigo-800 border-indigo-300', icon: 'cached', label: 'Refund Processing' },
        'Refund Failed': { bg: 'bg-red-100 text-red-900 border-red-300', icon: 'error', label: 'Refund Failed' }
    };

    const cfg = map[s] || { bg: 'bg-slate-100 text-slate-800 border-slate-300', icon: 'info', label: s || 'Unknown' };
    return `<span class="inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-0.5 rounded-full border ${cfg.bg}">
        <span class="material-symbols-outlined text-[11px]">${cfg.icon}</span> ${cfg.label}
    </span>`;
}

function renderPaymentTransactionsTable(transactions = []) {
    const tbody = document.getElementById('payment-transactions-tbody');
    if (!tbody) return;

    if (!transactions.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="p-8 text-center text-slate-400">
                    <div class="flex flex-col items-center gap-1.5">
                        <span class="material-symbols-outlined text-3xl text-slate-300">payments</span>
                        <p class="font-bold text-slate-600">No payment transactions found</p>
                        <p class="text-[11px] text-slate-400">Transactions will automatically stream in real-time as campus orders are initiated.</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = transactions.map(t => {
        const orderId = escapeHtml(t.order_id || '--');
        const txnId = escapeHtml(t.id || '--');
        const timeStr = t.created_at ? new Date(t.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : '--';
        const custName = escapeHtml(t.customer_name || 'Campus Student');
        const custPhone = escapeHtml(t.customer_phone || '--');
        const method = escapeHtml(t.payment_method || 'UPI');
        const amount = Number(t.amount || 0).toFixed(2);
        const utr = t.upi_ref_utr ? escapeHtml(t.upi_ref_utr) : null;
        const status = t.status || 'Pending';
        const isRefundable = status === 'Successful' || status === 'PAID' || status === 'Partially Refunded';

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="p-4 font-bold text-[#181c1f]">
                    <div class="flex items-center gap-1.5">
                        <span class="font-mono text-emerald-700 text-[11px]">${orderId}</span>
                        <button type="button" onclick="copyToClipboard('${orderId}', 'Order ID')" class="text-slate-400 hover:text-slate-600 cursor-pointer" title="Copy Order ID">
                            <span class="material-symbols-outlined text-[12px]">content_copy</span>
                        </button>
                    </div>
                    <span class="text-[10px] text-slate-400 block font-normal font-mono truncate max-w-[120px]">${txnId}</span>
                </td>
                <td class="p-4 text-slate-600 text-[11px] whitespace-nowrap">
                    ${timeStr}
                </td>
                <td class="p-4">
                    <span class="font-bold text-[#181c1f] block">${custName}</span>
                    <span class="text-[11px] text-slate-500 font-mono">${custPhone}</span>
                </td>
                <td class="p-4">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 font-bold text-[10px]">
                        <span class="material-symbols-outlined text-xs text-purple-600">qr_code</span> ${method}
                    </span>
                </td>
                <td class="p-4 font-black text-sm text-[#181c1f] whitespace-nowrap">
                    ₹${amount}
                </td>
                <td class="p-4">
                    ${utr ? `
                        <div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[11px] font-bold">
                            <span>${utr}</span>
                            <button type="button" onclick="copyToClipboard('${utr}', 'Bank UTR')" class="text-emerald-600 hover:text-emerald-900 cursor-pointer" title="Copy UTR">
                                <span class="material-symbols-outlined text-[11px]">content_copy</span>
                            </button>
                        </div>
                    ` : `
                        <span class="text-slate-400 text-[11px] italic">Awaiting Bank</span>
                    `}
                </td>
                <td class="p-4 whitespace-nowrap">
                    ${getPaymentStatusBadge(status)}
                </td>
                <td class="p-4 text-right whitespace-nowrap">
                    ${isRefundable ? `
                        <button onclick="openRefundModal('${t.id}')"
                            class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 ml-auto">
                            <span class="material-symbols-outlined text-xs">replay</span>
                            <span>Refund</span>
                        </button>
                    ` : `
                        <span class="text-slate-400 text-[10px]">—</span>
                    `}
                </td>
            </tr>
        `;
    }).join('');
}

function updatePaymentPagination(totalCount, page, limit) {
    const info = document.getElementById('pay-pagination-info');
    const controls = document.getElementById('pay-pagination-controls');
    if (!info || !controls) return;

    const totalPages = Math.ceil(totalCount / limit) || 1;
    info.textContent = `Showing ${Math.min(totalCount, (page - 1) * limit + 1)}-${Math.min(totalCount, page * limit)} of ${totalCount} transactions`;

    controls.innerHTML = `
        <button onclick="loadPaymentManagementView(${page - 1})" ${page <= 1 ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-slate-200 cursor-pointer"'} class="px-2 py-1 rounded bg-slate-100 text-xs font-bold text-slate-700">Prev</button>
        <span class="px-2 text-xs font-bold text-slate-600">Page ${page} of ${totalPages}</span>
        <button onclick="loadPaymentManagementView(${page + 1})" ${page >= totalPages ? 'disabled class="opacity-40 cursor-not-allowed"' : 'class="hover:bg-slate-200 cursor-pointer"'} class="px-2 py-1 rounded bg-slate-100 text-xs font-bold text-slate-700">Next</button>
    `;
}

function filterPaymentsList() {
    loadPaymentManagementView(1);
}

function clearPaymentFilters() {
    const search = document.getElementById('pay-search-input');
    const status = document.getElementById('pay-filter-status');
    if (search) search.value = '';
    if (status) status.value = 'ALL';
    loadPaymentManagementView(1);
}

// 2. Refund Modal Handling
let targetRefundTxn = null;

function openRefundModal(txnId) {
    const txn = activePaymentTxns.find(t => t.id === txnId);
    if (!txn) return;
    targetRefundTxn = txn;

    const modal = document.getElementById('refund-modal');
    if (!modal) return;

    document.getElementById('refund-target-txn-id').value = txn.id;
    document.getElementById('refund-modal-order-label').textContent = `Order: ${txn.order_id || '--'}`;
    document.getElementById('refund-customer-name').textContent = txn.customer_name || 'Campus Student';
    document.getElementById('refund-original-amount').textContent = `₹${Number(txn.amount || 0).toFixed(2)}`;

    // Calculate max refundable
    const originalAmt = Number(txn.amount || 0);
    const alreadyRefunded = Number(txn.metadata?.total_refunded || 0);
    const maxRefundable = Math.max(0, originalAmt - alreadyRefunded);

    document.getElementById('refund-already-refunded').textContent = `₹${alreadyRefunded.toFixed(2)}`;
    document.getElementById('refund-max-refundable').textContent = `₹${maxRefundable.toFixed(2)}`;

    const amtInput = document.getElementById('refund-amount-input');
    amtInput.value = maxRefundable.toFixed(2);
    amtInput.max = maxRefundable;

    modal.classList.remove('hidden');
}

function closeRefundModal() {
    const modal = document.getElementById('refund-modal');
    if (modal) modal.classList.add('hidden');
    targetRefundTxn = null;
}

function setFullRefundAmount() {
    if (!targetRefundTxn) return;
    const originalAmt = Number(targetRefundTxn.amount || 0);
    const alreadyRefunded = Number(targetRefundTxn.metadata?.total_refunded || 0);
    const maxRefundable = Math.max(0, originalAmt - alreadyRefunded);
    const input = document.getElementById('refund-amount-input');
    if (input) input.value = maxRefundable.toFixed(2);
}

function setPartialRefundPercent(percent = 50) {
    if (!targetRefundTxn) return;
    const originalAmt = Number(targetRefundTxn.amount || 0);
    const alreadyRefunded = Number(targetRefundTxn.metadata?.total_refunded || 0);
    const maxRefundable = Math.max(0, originalAmt - alreadyRefunded);
    const val = (maxRefundable * (percent / 100)).toFixed(2);
    const input = document.getElementById('refund-amount-input');
    if (input) input.value = val;
}

async function submitRefundModal() {
    const txnId = document.getElementById('refund-target-txn-id')?.value;
    const amountVal = parseFloat(document.getElementById('refund-amount-input')?.value);
    const reasonVal = document.getElementById('refund-reason-select')?.value;
    const btnSubmit = document.getElementById('btn-submit-refund');

    if (!txnId || isNaN(amountVal) || amountVal <= 0) {
        showToast('Please enter a valid refund amount greater than ₹0', 'warning');
        return;
    }

    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = `<span class="material-symbols-outlined text-sm animate-spin">refresh</span> Processing...`;
    }

    try {
        const res = await fetchWithTimeout(`/api/admin/payments/${txnId}/refund`, {
            method: 'POST',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                amount: amountVal,
                reason: reasonVal,
                refund_ref_id: `rfnd_${Date.now()}_${Math.floor(Math.random() * 1000)}`
            })
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Refund execution failed');
        }

        showToast(`✓ Refund of ₹${amountVal.toFixed(2)} processed successfully`, 'success');
        closeRefundModal();
        loadPaymentManagementView(currentPaymentsPage);
    } catch (err) {
        console.error('[submitRefundModal Error]:', err);
        showToast('Refund failed: ' + err.message, 'warning');
    } finally {
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = `<span class="material-symbols-outlined text-sm">check</span> Confirm &amp; Process Refund`;
        }
    }
}

// 3. Super Admin UPI Configuration Controller
async function loadUpiConfigView() {
    try {
        const res = await fetchWithTimeout('/api/admin/payments/config', {
            headers: getAuthHeaders()
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (data.success && data.config) {
            const c = data.config;
            const elVpa = document.getElementById('upi-config-vpa');
            const elName = document.getElementById('upi-config-name');
            const elProv = document.getElementById('upi-config-provider');
            const elEnv = document.getElementById('upi-config-env');

            if (elVpa) elVpa.value = c.merchantVpa || 'lpuquick@upi';
            if (elName) elName.value = c.merchantPayeeName || 'LPUQuick Campus Services';
            if (elProv) elProv.value = c.provider || 'YOUPI_V2';
            if (elEnv) elEnv.value = c.environment || 'SANDBOX';

            const methods = c.enabledPaymentMethods || {};
            const chkQr = document.getElementById('method-qr');
            const chkPhonepe = document.getElementById('method-phonepe');
            const chkGpay = document.getElementById('method-gpay');
            const chkPaytm = document.getElementById('method-paytm');

            if (chkQr) chkQr.checked = methods.upiQr !== false;
            if (chkPhonepe) chkPhonepe.checked = methods.phonepe !== false;
            if (chkGpay) chkGpay.checked = methods.gpay !== false;
            if (chkPaytm) chkPaytm.checked = methods.paytm !== false;
        }
    } catch (err) {
        console.warn('[loadUpiConfigView Warning]:', err.message);
    }
}

async function saveUpiConfig() {
    const elVpa = document.getElementById('upi-config-vpa');
    const elName = document.getElementById('upi-config-name');
    const elProv = document.getElementById('upi-config-provider');
    const elEnv = document.getElementById('upi-config-env');

    const vpa = elVpa?.value?.trim();
    const name = elName?.value?.trim();

    if (!vpa || !vpa.includes('@')) {
        showToast('Please enter a valid Merchant VPA (e.g. merchant@upi)', 'warning');
        return;
    }
    if (!name) {
        showToast('Please enter a Payee Display Name', 'warning');
        return;
    }

    const payload = {
        merchantVpa: vpa,
        merchantPayeeName: name,
        provider: elProv?.value || 'YOUPI_V2',
        environment: elEnv?.value || 'SANDBOX',
        enabledPaymentMethods: {
            upiQr: document.getElementById('method-qr')?.checked !== false,
            phonepe: document.getElementById('method-phonepe')?.checked !== false,
            gpay: document.getElementById('method-gpay')?.checked !== false,
            paytm: document.getElementById('method-paytm')?.checked !== false,
            anyUpiApp: true
        }
    };

    try {
        const res = await fetchWithTimeout('/api/admin/payments/config', {
            method: 'POST',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save configuration');

        showToast('✓ UPI & Merchant Configuration saved successfully', 'success');
    } catch (err) {
        console.error('[saveUpiConfig Error]:', err);
        showToast('Save failed: ' + err.message, 'warning');
    }
}

window.loadPaymentManagementView = loadPaymentManagementView;
window.filterPaymentsList = filterPaymentsList;
window.clearPaymentFilters = clearPaymentFilters;
window.openRefundModal = openRefundModal;
window.closeRefundModal = closeRefundModal;
window.setFullRefundAmount = setFullRefundAmount;
window.setPartialRefundPercent = setPartialRefundPercent;
window.submitRefundModal = submitRefundModal;
window.loadUpiConfigView = loadUpiConfigView;
window.saveUpiConfig = saveUpiConfig;



// =========================================================================
// FOOD DEPARTMENT & KITCHEN OPERATIONS CONTROLLER (ADMIN)
// =========================================================================

let foodConfigCache = null;
let foodCooksCache = [];
let foodOrdersCache = [];

function openStaffModalWithCookRole() {
    openStaffModal();
    setTimeout(() => {
        const cookCb = document.getElementById('role-cook');
        if (cookCb) cookCb.checked = true;
        const storeCb = document.getElementById('role-store-manager');
        if (storeCb) storeCb.checked = false;
    }, 50);
}
window.openStaffModalWithCookRole = openStaffModalWithCookRole;

async function loadFoodDeptAdmin() {
    try {
        const targetHostel = (typeof getActiveLockHostel === 'function' ? getActiveLockHostel() : null) || 'BH-13';
        const headers = getAuthHeaders();

        const fetchSafe = async (url) => {
            try {
                const res = await fetch(url, { headers });
                if (res.ok) return await res.json();
            } catch (e) {
                console.warn('[Admin Food Safe Fetch]: ' + url, e.message);
            }
            return null;
        };

        const [configData, cooksData, ordersData, metricsData, productsData] = await Promise.all([
            fetchSafe('/api/food/config'),
            fetchSafe('/api/food/cooks'),
            fetchSafe('/api/food/orders'),
            fetchSafe('/api/food/metrics'),
            fetchSafe('/api/food/products?hostel_id=' + encodeURIComponent(targetHostel))
        ]);

        if (configData && configData.success && configData.config) {
            foodConfigCache = configData.config;
            renderFoodConfig(configData.config);
        }

        if (cooksData && cooksData.success && Array.isArray(cooksData.cooks)) {
            foodCooksCache = cooksData.cooks;
            renderFoodCooks(cooksData.cooks);
            populateSpecificCookDropdown(cooksData.cooks);
        }

        if (ordersData && ordersData.success && Array.isArray(ordersData.orders)) {
            foodOrdersCache = ordersData.orders;
            renderFoodOrdersAdmin(ordersData.orders);
        }

        if (metricsData && metricsData.success && metricsData.metrics) {
            renderFoodDeptMetrics(metricsData.metrics);
        }

        if (productsData && productsData.success && Array.isArray(productsData.products) && productsData.products.length > 0) {
            foodProductsCache = productsData.products;
            renderFoodDeptProducts(foodProductsCache);
        } else if (typeof fetchFoodDeptProducts === 'function') {
            await fetchFoodDeptProducts();
        }
    } catch (err) {
        console.error('[Admin Food Dept Load Error]:', err);
        if (typeof fetchFoodDeptProducts === 'function') {
            fetchFoodDeptProducts();
        }
    }
}
window.loadFoodDeptAdmin = loadFoodDeptAdmin;

function renderFoodDeptMetrics(m) {
    const onDutyCooks = foodCooksCache.filter(c => c.duty_status === 'ON_DUTY' || c.is_on_duty !== false).length;
    const statDuty = document.getElementById('stat-food-cooks-duty');
    if (statDuty) statDuty.textContent = onDutyCooks;

    const statTotal = document.getElementById('stat-food-total-orders');
    if (statTotal) statTotal.textContent = m.total_food_orders || foodOrdersCache.length;

    const statPrep = document.getElementById('stat-food-active-prep');
    if (statPrep) statPrep.textContent = m.preparing_count || 0;

    const statReady = document.getElementById('stat-food-ready-comp');
    if (statReady) statReady.textContent = (m.ready_count || 0) + (m.completed_count || 0);
}

function renderFoodConfig(cfg) {
    const methodSelect = document.getElementById('food-config-method');
    const prepInput = document.getElementById('food-config-prep-time');
    const specificSelect = document.getElementById('food-config-specific-cook');

    if (methodSelect && cfg.assignment_method) {
        methodSelect.value = cfg.assignment_method;
    }
    if (prepInput && cfg.prep_time_minutes) {
        prepInput.value = cfg.prep_time_minutes;
    }
    if (specificSelect && cfg.specific_cook_id) {
        specificSelect.value = cfg.specific_cook_id;
    }

    toggleSpecificCookSelect();
}

window.toggleSpecificCookSelect = function () {
    const methodSelect = document.getElementById('food-config-method');
    const wrapper = document.getElementById('food-specific-cook-wrapper');
    if (!methodSelect || !wrapper) return;

    if (methodSelect.value === 'specific_cook') {
        wrapper.classList.remove('hidden');
    } else {
        wrapper.classList.add('hidden');
    }
};

function populateSpecificCookDropdown(cooks) {
    const select = document.getElementById('food-config-specific-cook');
    if (!select) return;

    const currentVal = foodConfigCache?.specific_cook_id || select.value;
    select.innerHTML = '<option value="">Select a designated cook...</option>';

    cooks.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `👨‍🍳 ${c.name} (${c.duty_status === 'ON_DUTY' ? 'On Duty' : 'Off Duty'})`;
        select.appendChild(opt);
    });

    if (currentVal) select.value = currentVal;
}

window.saveFoodConfig = async function (e) {
    if (e) e.preventDefault();
    const method = document.getElementById('food-config-method')?.value || 'least_loaded';
    const specificCookId = document.getElementById('food-config-specific-cook')?.value || null;
    const prepTime = Number(document.getElementById('food-config-prep-time')?.value) || 15;
    const btn = document.getElementById('btn-save-food-config');

    if (method === 'specific_cook' && !specificCookId) {
        showToast('Please select a specific designated cook.', 'warning');
        return;
    }

    try {
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin">sync</span> Saving...';
        }

        const res = await fetch('/api/food/config', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                assignment_method: method,
                specific_cook_id: specificCookId,
                prep_time_minutes: prepTime
            })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            foodConfigCache = data.config;
            showToast('Food assignment rules saved successfully!', 'success');
        } else {
            throw new Error(data.error || 'Failed to save configuration');
        }
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<span class="material-symbols-outlined text-sm">save</span> <span>Save Rules</span>';
        }
    }
};

function renderFoodCooks(cooks) {
    const tbody = document.getElementById('food-cooks-tbody');
    if (!tbody) return;

    if (cooks.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="p-8 text-center text-[#5c5f60]">
                    No kitchen staff found. Click "Add New Cook" above to designate employees to the Food Department.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = cooks.map(cook => {
        const isOnDuty = cook.duty_status === 'ON_DUTY' || cook.is_on_duty !== false;
        const canGrocery = Boolean(cook.permissions && cook.permissions.can_manage_grocery_inventory);

        return `
            <tr class="hover:bg-slate-50/70 transition-colors">
                <td class="p-3.5">
                    <div class="flex items-center gap-2.5">
                        <div class="w-8 h-8 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-xs">
                            👨‍🍳
                        </div>
                        <div>
                            <p class="font-bold text-[#181c1f]">${escapeHtml(cook.name)}</p>
                            <p class="text-[11px] text-[#5c5f60]">${escapeHtml(cook.phone || cook.email)}</p>
                        </div>
                    </div>
                </td>
                <td class="p-3.5 font-medium text-[#181c1f]">
                    ${cook.assigned_hostel_id ? `🏢 ${cook.assigned_hostel_id}` : '<span class="text-gray-400">All Hostels</span>'}
                </td>
                <td class="p-3.5">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${isOnDuty ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-gray-100 text-gray-600 border border-gray-300'}">
                        <span class="w-2 h-2 rounded-full ${isOnDuty ? 'bg-emerald-500' : 'bg-gray-400'}"></span>
                        ${isOnDuty ? 'ON DUTY' : 'OFF DUTY'}
                    </span>
                </td>
                <td class="p-3.5 font-bold text-sm text-[#181c1f]">
                    ${cook.active_orders_count || 0} active
                </td>
                <td class="p-3.5">
                    <button type="button" onclick="toggleCookGroceryPermission('${cook.id}', ${canGrocery})" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${canGrocery ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100' : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100'}" title="Click to toggle grocery inventory management">
                        <span class="material-symbols-outlined text-xs">${canGrocery ? 'check_circle' : 'remove_circle_outline'}</span>
                        <span>${canGrocery ? 'Authorized' : 'Restricted'}</span>
                    </button>
                </td>
                <td class="p-3.5 text-right">
                    <div class="inline-flex items-center gap-2">
                        <button type="button" onclick="toggleCookDutyStatus('${cook.id}', ${isOnDuty})" class="px-2.5 py-1 border border-[#DADCE0] hover:bg-gray-100 rounded-lg text-xs font-semibold text-[#5c5f60] transition-colors cursor-pointer">
                            ${isOnDuty ? 'Set Off Duty' : 'Set On Duty'}
                        </button>
                        <button type="button" onclick="openStaffModal('${cook.id}')" class="p-1 text-[#1a73e8] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer" title="Edit Staff Profile">
                            <span class="material-symbols-outlined text-base">edit</span>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

window.toggleCookDutyStatus = async function (cookId, currentDuty) {
    try {
        const nextDuty = !currentDuty;
        const res = await fetch(`/api/admin/staff/${cookId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                is_on_duty: nextDuty,
                duty_status: nextDuty ? 'ON_DUTY' : 'OFF_DUTY'
            })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            showToast(nextDuty ? 'Cook marked ON DUTY' : 'Cook marked OFF DUTY', 'info');
            loadFoodDeptAdmin();
        } else {
            throw new Error(data.error || 'Failed to update duty status');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
};

window.toggleCookGroceryPermission = async function (cookId, currentPerm) {
    try {
        const nextPerm = !currentPerm;
        const res = await fetch(`/api/admin/staff/${cookId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                permissions: { can_manage_grocery_inventory: nextPerm }
            })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            showToast(nextPerm ? 'Authorized cook for grocery inventory!' : 'Restricted cook from grocery inventory', 'info');
            loadFoodDeptAdmin();
        } else {
            throw new Error(data.error || 'Failed to update grocery permission');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
};

function renderFoodOrdersAdmin(orders) {
    const tbody = document.getElementById('food-orders-admin-tbody');
    if (!tbody) return;

    const totalOrders = orders.length;
    const placedOrders = orders.filter(o => ['order placed', 'placed', 'pending'].includes((o.status || '').toLowerCase())).length;
    const preparingOrders = orders.filter(o => ['preparing', 'cooking', 'in progress'].includes((o.status || '').toLowerCase())).length;
    const readyOrders = orders.filter(o => ['ready', 'ready in kitchen', 'cooked'].includes((o.status || '').toLowerCase())).length;
    const completedOrders = orders.filter(o => ['completed', 'delivered', 'done'].includes((o.status || '').toLowerCase())).length;

    const cAll = document.getElementById('count-food-all'); if (cAll) cAll.textContent = totalOrders;
    const cPlaced = document.getElementById('count-food-placed'); if (cPlaced) cPlaced.textContent = placedOrders;
    const cPrep = document.getElementById('count-food-preparing'); if (cPrep) cPrep.textContent = preparingOrders;
    const cReady = document.getElementById('count-food-ready'); if (cReady) cReady.textContent = readyOrders;
    const cComp = document.getElementById('count-food-completed'); if (cComp) cComp.textContent = completedOrders;
    const badgeQueue = document.getElementById('food-orders-count-badge'); if (badgeQueue) badgeQueue.textContent = `${totalOrders} Total`;

    let filtered = orders;
    if (foodOrdersFilterActive === 'placed') {
        filtered = orders.filter(o => ['order placed', 'placed', 'pending'].includes((o.status || '').toLowerCase()));
    } else if (foodOrdersFilterActive === 'preparing') {
        filtered = orders.filter(o => ['preparing', 'cooking', 'in progress'].includes((o.status || '').toLowerCase()));
    } else if (foodOrdersFilterActive === 'ready') {
        filtered = orders.filter(o => ['ready', 'ready in kitchen', 'cooked'].includes((o.status || '').toLowerCase()));
    } else if (foodOrdersFilterActive === 'completed') {
        filtered = orders.filter(o => ['completed', 'delivered', 'done'].includes((o.status || '').toLowerCase()));
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="p-8 text-center text-[#5c5f60]">
                    <div class="max-w-xs mx-auto space-y-1">
                        <span class="material-symbols-outlined text-3xl text-gray-300">receipt_long</span>
                        <p class="font-bold text-[#181c1f]">No food orders in this filter</p>
                        <p class="text-xs text-gray-500">Incoming Quick's Instant Food orders will appear here automatically.</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filtered.map(order => {
        const shortId = order.order_id.replace(/^order_/, '').slice(0, 8);
        const s = (order.status || 'Order Placed').toLowerCase();

        let statusPill = '';
        let quickActionBtn = '';

        if (s === 'completed' || s === 'delivered') {
            statusPill = '<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">✓ Completed</span>';
            quickActionBtn = '<span class="text-xs text-emerald-700 font-bold flex items-center justify-end gap-1"><span class="material-symbols-outlined text-sm">check_circle</span> Delivered</span>';
        } else if (s === 'ready' || s === 'ready in kitchen') {
            statusPill = '<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">🍲 Ready in Kitchen</span>';
            quickActionBtn = `<button type="button" onclick="updateFoodOrderStatus('${order.order_id}', 'Completed')" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs active:scale-95 transition-all cursor-pointer flex items-center gap-1 ml-auto"><span>✓ Mark Completed</span></button>`;
        } else if (s === 'preparing' || s === 'cooking') {
            statusPill = '<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">🍳 Cooking / Preparing</span>';
            quickActionBtn = `<button type="button" onclick="updateFoodOrderStatus('${order.order_id}', 'Ready')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs active:scale-95 transition-all cursor-pointer flex items-center gap-1 ml-auto"><span>🍲 Mark Ready</span></button>`;
        } else {
            statusPill = '<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-orange-100 text-orange-900 border border-orange-300 animate-pulse">⚡ Order Placed</span>';
            quickActionBtn = `<button type="button" onclick="updateFoodOrderStatus('${order.order_id}', 'Preparing')" class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold text-xs shadow-xs active:scale-95 transition-all cursor-pointer flex items-center gap-1 ml-auto"><span>🍳 Start Cooking</span></button>`;
        }

        const itemsHtml = (order.food_items || []).map(i => `
            <div class="inline-flex items-center gap-1 bg-amber-50 text-amber-950 border border-amber-200 px-2 py-0.5 rounded text-[11px] font-bold mr-1 mb-1">
                <span>${escapeHtml(i.name)}</span>
                <span class="text-amber-800">×${i.quantity}</span>
                ${i.price ? `<span class="text-amber-600 font-semibold">(₹${i.price})</span>` : ''}
            </div>
        `).join('');

        return `
            <tr class="hover:bg-amber-50/40 transition-colors">
                <td class="p-3.5">
                    <p class="font-mono font-bold text-xs text-[#181c1f]">#${shortId.toUpperCase()}</p>
                    <p class="text-[10px] text-[#5c5f60]">${escapeHtml(order.order_time_formatted || '')}</p>
                    <span class="inline-block mt-0.5 text-[9px] font-black px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300">11m Food Delivery</span>
                </td>
                <td class="p-3.5">
                    <p class="font-bold text-xs text-[#181c1f]">${escapeHtml(order.customer_name)}</p>
                    <p class="text-[11px] font-semibold text-amber-900">${escapeHtml(order.delivery_address || order.hostel_id || 'Hostel')}</p>
                    ${order.customer_phone ? `<p class="text-[10px] text-[#5c5f60]">📞 ${escapeHtml(order.customer_phone)}</p>` : ''}
                </td>
                <td class="p-3.5 max-w-xs">
                    <div class="flex flex-wrap">${itemsHtml || '<span class="text-gray-400">Food Item</span>'}</div>
                    ${order.special_instructions && order.special_instructions !== 'None' ? `<p class="text-[10px] text-amber-800 italic mt-0.5">Note: ${escapeHtml(order.special_instructions)}</p>` : ''}
                </td>
                <td class="p-3.5">
                    <p class="font-bold text-xs text-[#181c1f]">₹${Number(order.total_amount || order.total || 0).toFixed(2)}</p>
                    <span class="inline-block text-[9px] font-bold px-1.5 py-0.2 rounded bg-gray-100 text-gray-700 uppercase">${escapeHtml(order.payment_method || 'COD')}</span>
                </td>
                <td class="p-3.5 font-medium text-[#181c1f]">
                    <div class="flex items-center gap-1.5">
                        <span class="text-sm">👨‍🍳</span>
                        <div>
                            <p class="font-bold text-xs text-[#181c1f]">${escapeHtml(order.cook_name || 'Chef Assigned')}</p>
                            <button type="button" onclick="openReassignFoodModal('${order.order_id}')" class="text-[10px] text-amber-700 hover:underline font-semibold flex items-center gap-0.5 cursor-pointer">
                                <span>Reassign</span> <span class="material-symbols-outlined text-[11px]">swap_horiz</span>
                            </button>
                        </div>
                    </div>
                </td>
                <td class="p-3.5">${statusPill}</td>
                <td class="p-3.5 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                        ${quickActionBtn}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

window.openReassignFoodModal = function (orderId) {
    const modal = document.getElementById('modal-reassign-food-order');
    const orderIdInput = document.getElementById('reassign-order-id');
    const orderLabel = document.getElementById('reassign-order-label');
    const cookSelect = document.getElementById('reassign-cook-select');

    if (!modal || !orderIdInput || !orderLabel || !cookSelect) return;

    orderIdInput.value = orderId;
    orderLabel.textContent = '#' + orderId.replace(/^order_/, '').slice(0, 8);

    cookSelect.innerHTML = '<option value="">Select an active cook...</option>';
    foodCooksCache.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `👨‍🍳 ${c.name} (${c.duty_status === 'ON_DUTY' ? 'On Duty' : 'Off Duty'}) - ${c.active_orders_count || 0} active`;
        cookSelect.appendChild(opt);
    });

    modal.classList.remove('hidden');
};

window.closeReassignFoodModal = function () {
    const modal = document.getElementById('modal-reassign-food-order');
    if (modal) modal.classList.add('hidden');
};

window.submitReassignFoodOrder = async function (e) {
    if (e) e.preventDefault();
    const orderId = document.getElementById('reassign-order-id')?.value;
    const cookId = document.getElementById('reassign-cook-select')?.value;
    const reason = document.getElementById('reassign-reason-input')?.value || 'Reassigned by Admin';
    const btn = document.getElementById('btn-submit-reassign');

    if (!orderId || !cookId) {
        showToast('Please select a target cook.', 'warning');
        return;
    }

    try {
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Reassigning...';
        }

        const res = await fetch(`/api/food/orders/${orderId}/reassign`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ cook_id: cookId, reason: reason })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            closeReassignFoodModal();
            showToast('Order successfully reassigned to new cook!', 'success');
            loadFoodDeptAdmin();
        } else {
            throw new Error(data.error || 'Failed to reassign order');
        }
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Reassign Now';
        }
    }
};


function openProductModalForFood() {
    openProductModal();
    const catSelect = document.getElementById('form-product-category');
    if (catSelect) {
        catSelect.value = "Quick's Instant Food"; if (!catSelect.value) catSelect.value = 'Instant Food';
        if (typeof onModalCategoryChange === 'function') {
            onModalCategoryChange();
        }
    }
    const prepInput = document.getElementById('form-product-prep-time');
    if (prepInput) prepInput.value = '10';
    toggleFoodHostelsVisibility("Quick's Instant Food");
}
window.openProductModalForFood = openProductModalForFood;


// ============================================================
// HOSTEL GROUP MANAGEMENT & SHARED INVENTORY (SUPER ADMIN)
// ============================================================
function authFetch(url, options = {}) {
    const headers = {
        ...getAuthHeaders(),
        ...(options.headers || {})
    };
    return fetch(url, { ...options, headers });
}
window.authFetch = authFetch;

let hostelGroupsCache = [];
let hostelGroupsStaffCache = [];
let hostelModalFullList = [];
let hostelModalFilterActive = 'all';

async function loadHostelGroups() {
    const tbody = document.getElementById('hostel-groups-tbody');
    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-[#5c5f60]"><span class="material-symbols-outlined animate-spin text-lg inline-block align-middle mr-1 text-[#0066cc]">progress_activity</span> Loading hostel groups...</td></tr>';
    }

    try {
        const fetchFn = typeof window.authFetch === 'function' ? window.authFetch : (typeof authFetch === 'function' ? authFetch : (u, o = {}) => fetch(u, { ...o, headers: { ...(typeof getAuthHeaders === 'function' ? getAuthHeaders() : {}), ...(o.headers || {}) } }));
        const res = await fetchFn('/api/admin/hostel-groups');
        const data = await res.json();

        if (data.success && Array.isArray(data.groups)) {
            hostelGroupsCache = data.groups;
            updateHostelGroupsStats();
            renderHostelGroups(hostelGroupsCache);
        } else {
            throw new Error(data.error || 'Failed to fetch hostel groups');
        }
    } catch (err) {
        console.error('[Load Hostel Groups Error]:', err.message);
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-[#ba1a1a]">Failed to load hostel groups: ${escapeHtml(err.message)} <br><button onclick="loadHostelGroups()" class="mt-2 px-3 py-1 bg-white border border-[#ba1a1a] rounded-lg text-xs font-bold text-[#ba1a1a] hover:bg-rose-50">Retry</button></td></tr>`;
        }
    }
}

function updateHostelGroupsStats() {
    const total = hostelGroupsCache.length;
    const shared = hostelGroupsCache.filter(g => g.inventory_mode === 'shared').length;
    const independent = hostelGroupsCache.filter(g => g.inventory_mode === 'independent').length;

    const allHostelIds = new Set();
    hostelGroupsCache.forEach(g => {
        (g.hostel_ids || []).forEach(h => allHostelIds.add(h));
    });

    const elTotal = document.getElementById('stat-groups-total');
    if (elTotal) elTotal.textContent = total;

    const elShared = document.getElementById('stat-groups-shared');
    if (elShared) elShared.textContent = shared;

    const elInd = document.getElementById('stat-groups-independent');
    if (elInd) elInd.textContent = independent;

    const elHostels = document.getElementById('stat-groups-hostels');
    if (elHostels) elHostels.textContent = allHostelIds.size;

    const badge = document.getElementById('nav-hostel-groups-badge');
    if (badge) badge.textContent = total;
}

function renderHostelGroups(groups) {
    const tbody = document.getElementById('hostel-groups-tbody');
    if (!tbody) return;

    if (!groups || groups.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="p-8 text-center text-[#5c5f60]">
                    <div class="max-w-xs mx-auto space-y-2">
                        <span class="material-symbols-outlined text-4xl text-gray-300">hub</span>
                        <p class="font-bold text-[#181c1f]">No Hostel Groups Found</p>
                        <p class="text-xs text-gray-500">Combine multiple hostels into operational groups with real-time shared inventory and assigned store managers.</p>
                        <button onclick="openHostelGroupModal()" class="mt-2 px-4 py-2 bg-[#0066cc] text-white rounded-xl text-xs font-bold shadow-sm hover:bg-[#0052a3]">
                            + Create First Hostel Group
                        </button>
                    </div>
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = groups.map(g => {
        const isShared = g.inventory_mode === 'shared';
        const isActive = g.status === 'active' || g.is_active === true;

        // Member Hostels chips
        const memberChips = (g.member_hostels && g.member_hostels.length > 0)
            ? g.member_hostels.map(m => {
                const isLive = m.status === 'ACTIVE' || m.status === 'active';
                return `
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${isLive ? 'bg-emerald-50 text-emerald-800 border border-emerald-300' : 'bg-slate-50 text-slate-600 border border-slate-200'}" title="${escapeHtml(m.name)} (${isLive ? 'Live Store' : 'OFF'})">
                    <span class="w-1.5 h-1.5 rounded-full ${isLive ? 'bg-emerald-500' : 'bg-gray-400'}"></span>
                    ${escapeHtml(m.id)}
                </span>`;
            }).join(' ')
            : '<span class="text-gray-400 italic text-[11px]">No hostels assigned</span>';

        // Assigned Admins chips
        const adminChips = (g.assigned_admins && g.assigned_admins.length > 0)
            ? g.assigned_admins.map(a => `
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200" title="${escapeHtml(a.email)}">
                    <span class="material-symbols-outlined text-[11px]">person</span>
                    ${escapeHtml(a.name || a.id)}
                </span>`).join(' ')
            : '<span class="text-gray-400 italic text-[11px]">No managers assigned</span>';

        return `
            <tr class="hover:bg-[#f7fafd] transition-colors text-xs">
                <td class="p-4">
                    <div class="flex items-center gap-2.5">
                        <div class="w-8 h-8 rounded-xl ${isShared ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-100 text-indigo-700'} flex items-center justify-center font-bold shrink-0">
                            <span class="material-symbols-outlined text-base">${isShared ? 'sync_alt' : 'hub'}</span>
                        </div>
                        <div>
                            <div class="flex items-center gap-1.5">
                                <span class="font-bold text-[#181c1f] text-[13px]">${escapeHtml(g.name)}</span>
                                <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[9px] font-bold border border-slate-200">${escapeHtml(g.code)}</span>
                            </div>
                            <p class="text-[11px] text-[#5c5f60] line-clamp-1">${escapeHtml(g.description || 'No description')}</p>
                        </div>
                    </div>
                </td>
                <td class="p-4">
                    <div class="flex items-center gap-2">
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${isShared ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-indigo-100 text-indigo-700 border border-indigo-300'}">
                            <span class="material-symbols-outlined text-xs">${isShared ? 'sync_alt' : 'domain_disabled'}</span>
                            ${isShared ? 'Shared Inventory' : 'Independent'}
                        </span>
                        <button onclick="toggleHostelGroupMode('${g.id}')"
                            title="Switch to ${isShared ? 'Independent' : 'Shared'} Inventory Mode"
                            class="p-1 text-gray-400 hover:text-[#0066cc] rounded-lg hover:bg-slate-100 transition-colors">
                            <span class="material-symbols-outlined text-sm">swap_horiz</span>
                        </button>
                    </div>
                </td>
                <td class="p-4">
                    <div class="flex flex-wrap gap-1 max-w-xs">
                        ${memberChips}
                    </div>
                </td>
                <td class="p-4">
                    <div class="flex flex-wrap gap-1 max-w-xs">
                        ${adminChips}
                    </div>
                </td>
                <td class="p-4">
                    <button onclick="toggleHostelGroupStatus('${g.id}')"
                        class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-all active:scale-95 ${isActive ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200' : 'bg-rose-100 text-[#ba1a1a] border border-rose-300 hover:bg-rose-200'}">
                        <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}"></span>
                        ${isActive ? 'Active' : 'Inactive'}
                    </button>
                </td>
                <td class="p-4 text-right">
                    <div class="flex items-center justify-end gap-1">
                        <button onclick="openHostelGroupModal('${g.id}')"
                            class="p-1.5 text-[#5c5f60] hover:text-[#0066cc] hover:bg-[#ebeef2] rounded-lg transition-colors"
                            title="Edit Group">
                            <span class="material-symbols-outlined text-base">edit</span>
                        </button>
                        <button onclick="deleteHostelGroup('${g.id}', '${escapeHtml(g.name)}')"
                            class="p-1.5 text-[#5c5f60] hover:text-[#ba1a1a] hover:bg-rose-50 rounded-lg transition-colors"
                            title="Delete Group">
                            <span class="material-symbols-outlined text-base">delete</span>
                        </button>
                    </div>
                </td>
            </tr>`;
    }).join('');
}

function filterHostelGroupsTable() {
    const q = (document.getElementById('filter-hostel-groups-search')?.value || '').toLowerCase().trim();
    const mode = document.getElementById('filter-hostel-groups-mode')?.value || 'all';
    const status = document.getElementById('filter-hostel-groups-status')?.value || 'all';

    let filtered = hostelGroupsCache.filter(g => {
        if (mode !== 'all' && g.inventory_mode !== mode) return false;
        if (status === 'active' && !(g.status === 'active' || g.is_active === true)) return false;
        if (status === 'inactive' && (g.status === 'active' || g.is_active === true)) return false;

        if (q) {
            const matchName = (g.name || '').toLowerCase().includes(q);
            const matchCode = (g.code || '').toLowerCase().includes(q);
            const matchHostel = (g.hostel_ids || []).some(h => String(h).toLowerCase().includes(q));
            if (!matchName && !matchCode && !matchHostel) return false;
        }
        return true;
    });

    renderHostelGroups(filtered);
}

function updateGroupModeCardStyles() {
    const sharedRadio = document.querySelector('input[name="group-inventory-mode"][value="shared"]');
    const sharedCard = document.getElementById('card-mode-shared');
    const indCard = document.getElementById('card-mode-independent');

    if (sharedRadio && sharedRadio.checked) {
        if (sharedCard) {
            sharedCard.className = 'border-2 border-emerald-500 bg-emerald-50/50 p-3 rounded-xl cursor-pointer flex items-start gap-2.5 transition-all group-mode-card';
        }
        if (indCard) {
            indCard.className = 'border border-[#DADCE0] bg-white p-3 rounded-xl cursor-pointer flex items-start gap-2.5 transition-all group-mode-card';
        }
    } else {
        if (sharedCard) {
            sharedCard.className = 'border border-[#DADCE0] bg-white p-3 rounded-xl cursor-pointer flex items-start gap-2.5 transition-all group-mode-card';
        }
        if (indCard) {
            indCard.className = 'border-2 border-indigo-500 bg-indigo-50/50 p-3 rounded-xl cursor-pointer flex items-start gap-2.5 transition-all group-mode-card';
        }
    }
}

function toggleAllGroupHostels(checked) {
    document.querySelectorAll('#group-hostels-checklist input[type="checkbox"]').forEach(cb => {
        cb.checked = Boolean(checked);
    });
    updateSelectedHostelsCount();
}

function toggleLiveGroupHostelsOnly() {
    document.querySelectorAll('#group-hostels-checklist input[type="checkbox"]').forEach(cb => {
        const isLive = cb.dataset.isLive === 'true';
        cb.checked = isLive;
    });
    updateSelectedHostelsCount();
}

function toggleAllGroupAdmins(checked) {
    document.querySelectorAll('#group-admins-checklist input[type="checkbox"]').forEach(cb => {
        cb.checked = Boolean(checked);
    });
}

function updateSelectedHostelsCount() {
    const count = document.querySelectorAll('#group-hostels-checklist input[type="checkbox"]:checked').length;
    const badge = document.getElementById('group-hostel-count-badge');
    if (badge) {
        badge.textContent = `${count} selected`;
        badge.className = count > 0 ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800' : 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-[#0066cc]';
    }
}

function filterModalHostelsList(filterType) {
    hostelModalFilterActive = filterType;
    ['all', 'live', 'bh', 'gh'].forEach(t => {
        const btn = document.getElementById(`btn-modal-filter-${t}`);
        if (btn) {
            if (t === filterType) {
                btn.className = 'px-2.5 py-1 rounded-lg font-bold bg-[#0066cc] text-white';
            } else {
                btn.className = 'px-2.5 py-1 rounded-lg font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50';
            }
        }
    });

    renderModalHostelChecklist();
}

function renderModalHostelChecklist(preSelected = null) {
    const checklist = document.getElementById('group-hostels-checklist');
    if (!checklist) return;

    // Retain checked state before re-render
    const currentlyChecked = preSelected || new Set(Array.from(document.querySelectorAll('#group-hostels-checklist input[type="checkbox"]:checked')).map(cb => cb.value));

    let list = [...hostelModalFullList];

    if (hostelModalFilterActive === 'live') {
        list = list.filter(h => h.is_live);
    } else if (hostelModalFilterActive === 'bh') {
        list = list.filter(h => h.id.toUpperCase().startsWith('BH'));
    } else if (hostelModalFilterActive === 'gh') {
        list = list.filter(h => h.id.toUpperCase().startsWith('GH'));
    }

    if (list.length === 0) {
        checklist.innerHTML = '<div class="col-span-full p-4 text-center text-gray-400 text-xs">No hostels found matching filter.</div>';
        return;
    }

    checklist.innerHTML = list.map(h => {
        const isChecked = currentlyChecked.has(h.id);
        const isLive = h.is_live;

        let managerHtml = '';
        if (h.manager_name && h.manager_name !== 'Unassigned') {
            managerHtml = `<span class="text-[10px] text-purple-700 font-semibold truncate block">👤 ${escapeHtml(h.manager_name)}</span>`;
        } else {
            managerHtml = `<span class="text-[10px] text-gray-400 truncate block">No Store Manager</span>`;
        }

        let groupTag = '';
        if (h.existing_group_name) {
            groupTag = `<span class="text-[9px] font-bold text-amber-700 bg-amber-50 px-1 py-0.2 rounded border border-amber-200 truncate block">In: ${escapeHtml(h.existing_group_name)}</span>`;
        }

        return `
            <label class="flex items-center justify-between p-2.5 bg-white border ${isChecked ? 'border-[#0066cc] bg-blue-50/30' : (isLive ? 'border-emerald-200' : 'border-[#DADCE0]')} rounded-xl cursor-pointer hover:border-[#0066cc] hover:bg-blue-50/40 transition-all text-xs shadow-2xs">
                <div class="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
                    <input type="checkbox" name="group-member-hostel" value="${escapeHtml(h.id)}" data-is-live="${isLive}" ${isChecked ? 'checked' : ''} onchange="updateSelectedHostelsCount()" class="rounded text-[#0066cc] focus:ring-[#0066cc] w-4 h-4 shrink-0">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="font-bold text-slate-900 leading-tight truncate">${escapeHtml(h.name || h.id)}</span>
                            <span class="px-1.5 py-0.2 rounded font-mono text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">${escapeHtml(h.id)}</span>
                        </div>
                        <div class="flex items-center gap-2 mt-0.5 flex-wrap">
                            ${managerHtml}
                            ${groupTag}
                        </div>
                    </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${isLive ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-slate-100 text-slate-500'} shrink-0">
                    ${isLive ? '🟢 LIVE STORE' : 'OFF'}
                </span>
            </label>`;
    }).join('');

    updateSelectedHostelsCount();
}

async function openHostelGroupModal(groupId = null) {
    const modal = document.getElementById('modal-hostel-group');
    if (!modal) return;

    const title = document.getElementById('modal-hostel-group-title');
    const errEl = document.getElementById('group-form-error');
    if (errEl) errEl.classList.add('hidden');

    document.getElementById('group-form-id').value = groupId || '';
    document.getElementById('group-form-name').value = '';
    document.getElementById('group-form-code').value = '';
    document.getElementById('group-form-desc').value = '';
    document.getElementById('group-form-status').value = 'active';

    const sharedRadio = document.querySelector('input[name="group-inventory-mode"][value="shared"]');
    if (sharedRadio) sharedRadio.checked = true;
    updateGroupModeCardStyles();

    title.textContent = groupId ? 'Edit Hostel Group' : 'Create Hostel Group';

    const hostelChecklist = document.getElementById('group-hostels-checklist');
    const adminChecklist = document.getElementById('group-admins-checklist');

    modal.classList.remove('hidden');

    function populateLists(hostelsList, staffList) {
        const hostelToGroupMap = new Map();
        (hostelGroupsCache || []).forEach(g => {
            if (g.id !== groupId) {
                (g.hostel_ids || []).forEach(hId => {
                    const clean = String(hId).toUpperCase().replace(/[^A-Z0-9]/g, '');
                    hostelToGroupMap.set(clean, g.name);
                });
            }
        });

        const fullList = (hostelsList || []).map(h => {
            const clean = String(h.id).toUpperCase().replace(/[^A-Z0-9]/g, '');
            const isLive = h.status === 'ACTIVE' || h.status === 'active';
            return {
                id: h.id,
                name: h.name || h.id,
                status: h.status || 'ACTIVE',
                is_live: isLive,
                manager_name: h.manager_name || (h.manager_user_id ? 'Store Manager' : 'Unassigned'),
                existing_group_name: hostelToGroupMap.get(clean) || null
            };
        });

        fullList.sort((a, b) => {
            if (a.is_live && !b.is_live) return -1;
            if (!a.is_live && b.is_live) return 1;
            return a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
        });

        hostelModalFullList = fullList;
        hostelModalFilterActive = 'all';

        let preSelectedHostels = new Set();
        let preSelectedAdmins = new Set();

        if (groupId) {
            const group = (hostelGroupsCache || []).find(g => g.id === groupId);
            if (group) {
                document.getElementById('group-form-name').value = group.name || '';
                document.getElementById('group-form-code').value = group.code || '';
                document.getElementById('group-form-desc').value = group.description || '';
                document.getElementById('group-form-status').value = group.status || (group.is_active ? 'active' : 'inactive');

                const modeRadio = document.querySelector(`input[name="group-inventory-mode"][value="${group.inventory_mode || 'shared'}"]`);
                if (modeRadio) modeRadio.checked = true;
                updateGroupModeCardStyles();

                (group.hostel_ids || []).forEach(h => {
                    preSelectedHostels.add(h);
                    const matched = fullList.find(x => x.id.toUpperCase().replace(/[^A-Z0-9]/g, '') === String(h).toUpperCase().replace(/[^A-Z0-9]/g, ''));
                    if (matched) preSelectedHostels.add(matched.id);
                });

                (group.admin_ids || []).forEach(a => preSelectedAdmins.add(String(a)));
            }
        }

        renderModalHostelChecklist(preSelectedHostels);

        if (adminChecklist && staffList && staffList.length > 0) {
            hostelGroupsStaffCache = staffList;
            adminChecklist.innerHTML = staffList.map(s => {
                const isChecked = preSelectedAdmins.has(String(s.id));
                const rolesText = Array.isArray(s.roles) ? s.roles.join(', ') : (s.role || 'Staff');
                const isDuty = s.duty_status === 'ON_DUTY' || s.is_on_duty;
                const assignedH = s.assigned_hostel_id ? `🏢 Current: ${s.assigned_hostel_name || s.assigned_hostel_id}` : '🌐 General Admin';

                return `
                    <label class="flex items-center justify-between p-2.5 bg-white border ${isChecked ? 'border-purple-500 bg-purple-50/30' : 'border-[#DADCE0]'} rounded-xl cursor-pointer hover:border-purple-400 hover:bg-purple-50/40 transition-all text-xs shadow-2xs">
                        <div class="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
                            <input type="checkbox" name="group-assigned-admin" value="${escapeHtml(s.id)}" ${isChecked ? 'checked' : ''} class="rounded text-purple-600 focus:ring-purple-500 w-4 h-4 shrink-0">
                            <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="font-bold text-slate-900 truncate leading-tight">${escapeHtml(s.name || s.id)}</span>
                                    <span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-800 uppercase shrink-0">${escapeHtml(rolesText)}</span>
                                </div>
                                <div class="text-[10px] text-gray-500 flex items-center gap-2 mt-0.5 flex-wrap">
                                    <span class="truncate">📧 ${escapeHtml(s.email || '')}</span>
                                    <span class="font-medium text-slate-700 truncate">${escapeHtml(assignedH)}</span>
                                </div>
                            </div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${isDuty ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-slate-100 text-slate-500'} shrink-0">
                            ${isDuty ? '🟢 On Duty' : '⚪ Off'}
                        </span>
                    </label>`;
            }).join('');
        }
    }

    // Immediate fast render if hostelsCache is already available
    if (hostelsCache && hostelsCache.length > 0) {
        populateLists(hostelsCache, hostelGroupsStaffCache || []);
    } else {
        if (hostelChecklist) {
            hostelChecklist.innerHTML = '<div class="col-span-full p-4 text-center text-gray-400 text-xs"><span class="material-symbols-outlined animate-spin text-sm inline-block mr-1">progress_activity</span> Loading campus hostels...</div>';
        }
        if (adminChecklist) {
            adminChecklist.innerHTML = '<div class="p-4 text-center text-gray-400 text-xs"><span class="material-symbols-outlined animate-spin text-sm inline-block mr-1">progress_activity</span> Loading store manager roster...</div>';
        }
    }

    try {
        const fetchFn = typeof window.authFetch === 'function' ? window.authFetch : (typeof authFetch === 'function' ? authFetch : (u, o = {}) => fetch(u, { ...o, headers: { ...(typeof getAuthHeaders === 'function' ? getAuthHeaders() : {}), ...(o.headers || {}) } }));

        const [hostelsRes, staffRes] = await Promise.allSettled([
            fetchFn('/api/admin/hostels'),
            fetchFn('/api/admin/staff')
        ]);

        let freshHostels = (hostelsCache && hostelsCache.length > 0) ? hostelsCache : [];
        if (hostelsRes.status === 'fulfilled' && hostelsRes.value.ok) {
            try {
                const hData = await hostelsRes.value.json();
                if (hData && Array.isArray(hData.hostels) && hData.hostels.length > 0) {
                    freshHostels = hData.hostels;
                    hostelsCache = hData.hostels;
                }
            } catch (e) { }
        }

        let freshStaff = hostelGroupsStaffCache || [];
        if (staffRes.status === 'fulfilled' && staffRes.value.ok) {
            try {
                const sData = await staffRes.value.json();
                if (sData && Array.isArray(sData.staff)) {
                    freshStaff = sData.staff;
                    hostelGroupsStaffCache = sData.staff;
                }
            } catch (e) { }
        }

        populateLists(freshHostels, freshStaff);

    } catch (err) {
        console.error('[Open Hostel Group Modal Error]:', err.message);
        if (!hostelsCache || hostelsCache.length === 0) {
            if (hostelChecklist) hostelChecklist.innerHTML = `<div class="col-span-full p-4 text-center text-rose-500 text-xs">Failed to load campus hostels: ${escapeHtml(err.message)}</div>`;
        }
    }
}

function closeHostelGroupModal() {
    const modal = document.getElementById('modal-hostel-group');
    if (modal) modal.classList.add('hidden');
}

async function submitHostelGroupForm(event) {
    if (event) event.preventDefault();

    const id = document.getElementById('group-form-id').value;
    const name = document.getElementById('group-form-name').value.trim();
    const code = document.getElementById('group-form-code').value.trim().toUpperCase();
    const description = document.getElementById('group-form-desc').value.trim();
    const status = document.getElementById('group-form-status').value;
    const inventory_mode = document.querySelector('input[name="group-inventory-mode"]:checked')?.value || 'shared';

    const selectedHostels = Array.from(document.querySelectorAll('#group-hostels-checklist input[type="checkbox"]:checked')).map(cb => cb.value);
    const selectedAdmins = Array.from(document.querySelectorAll('#group-admins-checklist input[type="checkbox"]:checked')).map(cb => cb.value);

    const errEl = document.getElementById('group-form-error');
    if (errEl) errEl.classList.add('hidden');

    if (!name) {
        showToast('Group name is required', 'warning');
        return;
    }
    if (selectedHostels.length === 0) {
        if (errEl) {
            errEl.textContent = 'Please select at least one hostel for this group.';
            errEl.classList.remove('hidden');
        }
        showToast('Please select at least one member hostel', 'warning');
        return;
    }

    const saveBtn = document.getElementById('btn-save-hostel-group');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="material-symbols-outlined animate-spin text-sm mr-1">progress_activity</span> Saving...';
    }

    try {
        const payload = {
            name,
            code,
            description,
            inventory_mode,
            status,
            hostel_ids: selectedHostels,
            admin_ids: selectedAdmins
        };

        const url = id ? `/api/admin/hostel-groups/${id}` : '/api/admin/hostel-groups';
        const method = id ? 'PUT' : 'POST';

        const res = await authFetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (data.success) {
            showToast(data.message || 'Hostel group saved successfully', 'success');
            closeHostelGroupModal();
            await loadHostelGroups();
            if (typeof populateHostelDropdowns === 'function') populateHostelDropdowns();
        } else {
            throw new Error(data.error || 'Failed to save group');
        }
    } catch (err) {
        console.error('[Submit Hostel Group Error]:', err.message);
        if (errEl) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
        }
        showToast(err.message, 'error');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<span class="material-symbols-outlined text-base">check</span><span>Save Hostel Group</span>';
        }
    }
}

async function toggleHostelGroupMode(groupId) {
    try {
        const res = await authFetch(`/api/admin/hostel-groups/${groupId}/toggle-mode`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
            showToast(data.message, 'success');
            await loadHostelGroups();
        } else {
            throw new Error(data.error || 'Failed to toggle inventory mode');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function toggleHostelGroupStatus(groupId) {
    try {
        const res = await authFetch(`/api/admin/hostel-groups/${groupId}/toggle-status`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
            showToast(data.message, 'success');
            await loadHostelGroups();
        } else {
            throw new Error(data.error || 'Failed to toggle status');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteHostelGroup(groupId, groupName) {
    if (!confirm(`Are you sure you want to delete hostel group "${groupName}"?\n\nMember hostels will immediately revert to independent inventory mode.`)) {
        return;
    }

    try {
        const res = await authFetch(`/api/admin/hostel-groups/${groupId}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
            showToast(data.message || 'Group deleted successfully', 'success');
            await loadHostelGroups();
            if (typeof populateHostelDropdowns === 'function') populateHostelDropdowns();
        } else {
            throw new Error(data.error || 'Failed to delete group');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

window.loadHostelGroups = loadHostelGroups;
window.renderHostelGroups = renderHostelGroups;
window.filterHostelGroupsTable = filterHostelGroupsTable;
window.openHostelGroupModal = openHostelGroupModal;
window.closeHostelGroupModal = closeHostelGroupModal;
window.updateGroupModeCardStyles = updateGroupModeCardStyles;
window.toggleAllGroupHostels = toggleAllGroupHostels;
window.toggleLiveGroupHostelsOnly = toggleLiveGroupHostelsOnly;
window.toggleAllGroupAdmins = toggleAllGroupAdmins;
window.updateSelectedHostelsCount = updateSelectedHostelsCount;
window.filterModalHostelsList = filterModalHostelsList;
window.submitHostelGroupForm = submitHostelGroupForm;
window.toggleHostelGroupMode = toggleHostelGroupMode;
window.toggleHostelGroupStatus = toggleHostelGroupStatus;
window.deleteHostelGroup = deleteHostelGroup;


// ================= HOSTEL DELIVERY BLOCKS MANAGEMENT MODAL =================
let currentManagingBlocksHostelId = null;

function openManageBlocksModal(hostelId = null) {
    const modal = document.getElementById('modal-hostel-blocks');
    if (!modal) return;

    const select = document.getElementById('manage-blocks-hostel-select');
    if (select && Array.isArray(hostelsCache) && hostelsCache.length > 0) {
        select.innerHTML = hostelsCache.map(h => `
            <option value="${escapeHtml(h.id)}">${escapeHtml(h.id)} - ${escapeHtml(h.name)} (${h.status === 'ACTIVE' ? 'LIVE' : 'OFF'})</option>
        `).join('');
    }

    currentManagingBlocksHostelId = hostelId || (hostelsCache && hostelsCache[0]?.id) || 'BH-13';
    if (select) {
        select.value = currentManagingBlocksHostelId;
    }

    const titleEl = document.getElementById('modal-blocks-title');
    if (titleEl) {
        const found = (hostelsCache || []).find(h => h.id === currentManagingBlocksHostelId);
        titleEl.textContent = `Manage Delivery Blocks: ${currentManagingBlocksHostelId} (${found?.name || ''})`;
    }

    renderHostelBlocksChecklist();
    modal.classList.remove('hidden');
}

function closeHostelBlocksModal() {
    const modal = document.getElementById('modal-hostel-blocks');
    if (modal) modal.classList.add('hidden');
}

function onManageBlocksHostelChange(hostelId) {
    currentManagingBlocksHostelId = hostelId;
    const titleEl = document.getElementById('modal-blocks-title');
    if (titleEl) {
        const found = (hostelsCache || []).find(h => h.id === currentManagingBlocksHostelId);
        titleEl.textContent = `Manage Delivery Blocks: ${currentManagingBlocksHostelId} (${found?.name || ''})`;
    }
    renderHostelBlocksChecklist();
}

function renderHostelBlocksChecklist() {
    const container = document.getElementById('blocks-checkboxes-container');
    if (!container) return;

    const hostel = (hostelsCache || []).find(h => h.id === currentManagingBlocksHostelId);
    const activeBlocks = Array.isArray(hostel?.blocks) && hostel.blocks.length > 0 ? hostel.blocks : ['Block A', 'Block B'];

    // Standard base blocks
    const standardBlocks = ['Block A', 'Block B', 'Block C', 'Block D', 'Hostel Main Gate'];
    const allKnownBlocks = [...standardBlocks];
    activeBlocks.forEach(b => {
        if (!allKnownBlocks.includes(b)) allKnownBlocks.push(b);
    });

    container.innerHTML = allKnownBlocks.map(b => {
        const isActive = activeBlocks.includes(b);
        const isGate = b.toLowerCase().includes('gate');
        return `
            <label class="flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${isActive ? 'border-[#0066cc] bg-blue-50/40 text-[#0066cc]' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}" id="label-block-${escapeHtml(b).replace(/[^a-zA-Z0-9]/g, '_')}">
                <input type="checkbox" value="${escapeHtml(b)}" ${isActive ? 'checked' : ''} onchange="onBlockCheckboxToggled(this)" class="rounded text-[#0066cc] focus:ring-[#0066cc] w-4 h-4 shrink-0">
                <span class="material-symbols-outlined text-base shrink-0 ${isActive ? 'text-[#0066cc]' : 'text-slate-400'}">${isGate ? 'sensor_door' : 'apartment'}</span>
                <span class="font-bold text-xs truncate flex-1">${escapeHtml(b)}</span>
            </label>
        `;
    }).join('');

    updateBlocksModalLivePreview();
}

function onBlockCheckboxToggled(cb) {
    const label = cb.closest('label');
    const isChecked = cb.checked;
    const icon = label ? label.querySelector('.material-symbols-outlined') : null;

    if (label) {
        if (isChecked) {
            label.className = 'flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer border-[#0066cc] bg-blue-50/40 text-[#0066cc]';
            if (icon) icon.className = 'material-symbols-outlined text-base shrink-0 text-[#0066cc]';
        } else {
            label.className = 'flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-slate-300';
            if (icon) icon.className = 'material-symbols-outlined text-base shrink-0 text-slate-400';
        }
    }
    updateBlocksModalLivePreview();
}

function applyBlocksPreset(presetList) {
    const container = document.getElementById('blocks-checkboxes-container');
    if (!container) return;

    const checkboxes = container.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(cb => {
        cb.checked = presetList.includes(cb.value);
        onBlockCheckboxToggled(cb);
    });
}

function toggleMainGateBlock() {
    const container = document.getElementById('blocks-checkboxes-container');
    if (!container) return;

    let gateCheckbox = Array.from(container.querySelectorAll('input[type="checkbox"]')).find(cb => cb.value.toLowerCase().includes('gate'));
    if (gateCheckbox) {
        gateCheckbox.checked = !gateCheckbox.checked;
        onBlockCheckboxToggled(gateCheckbox);
    } else {
        addNewCustomBlock('Hostel Main Gate');
    }
}

function addNewCustomBlock(predefinedName = null) {
    const input = document.getElementById('input-new-block-name');
    const rawVal = predefinedName || (input ? input.value : '');
    const blockName = (rawVal || '').trim();
    if (!blockName) return;

    const container = document.getElementById('blocks-checkboxes-container');
    if (!container) return;

    // Check if already exists
    const existing = Array.from(container.querySelectorAll('input[type="checkbox"]')).find(cb => cb.value.toLowerCase() === blockName.toLowerCase());
    if (existing) {
        existing.checked = true;
        onBlockCheckboxToggled(existing);
        if (input) input.value = '';
        return;
    }

    const isGate = blockName.toLowerCase().includes('gate');
    const newHtml = `
        <label class="flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer border-[#0066cc] bg-blue-50/40 text-[#0066cc]" id="label-block-${escapeHtml(blockName).replace(/[^a-zA-Z0-9]/g, '_')}">
            <input type="checkbox" value="${escapeHtml(blockName)}" checked onchange="onBlockCheckboxToggled(this)" class="rounded text-[#0066cc] focus:ring-[#0066cc] w-4 h-4 shrink-0">
            <span class="material-symbols-outlined text-base shrink-0 text-[#0066cc]">${isGate ? 'sensor_door' : 'apartment'}</span>
            <span class="font-bold text-xs truncate flex-1">${escapeHtml(blockName)}</span>
        </label>
    `;
    container.insertAdjacentHTML('beforeend', newHtml);
    if (input) input.value = '';
    updateBlocksModalLivePreview();
}

function updateBlocksModalLivePreview() {
    const modal = document.getElementById('modal-hostel-blocks');
    if (!modal) return;

    const checkedBoxes = Array.from(modal.querySelectorAll('#blocks-checkboxes-container input[type="checkbox"]:checked'));
    const checkedBlocks = checkedBoxes.map(cb => cb.value);

    const countLabel = document.getElementById('blocks-active-count-label');
    if (countLabel) {
        countLabel.textContent = `${checkedBlocks.length} Block${checkedBlocks.length === 1 ? '' : 's'} Active on Storefront`;
    }

    const previewContainer = document.getElementById('blocks-live-preview-pills');
    if (previewContainer) {
        if (checkedBlocks.length === 0) {
            previewContainer.innerHTML = '<span class="text-rose-500 font-bold text-xs">⚠️ No blocks selected! At least one block must be active.</span>';
        } else {
            previewContainer.innerHTML = checkedBlocks.map(b => {
                const isGate = b.toLowerCase().includes('gate');
                return `
                    <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 text-white shadow-2xs">
                        <span class="material-symbols-outlined text-xs">${isGate ? 'sensor_door' : 'apartment'}</span>
                        <span>${escapeHtml(b)}</span>
                    </span>
                `;
            }).join('');
        }
    }
}

async function saveHostelBlocks() {
    if (!currentManagingBlocksHostelId) return;

    const modal = document.getElementById('modal-hostel-blocks');
    const checkedBoxes = Array.from(modal.querySelectorAll('#blocks-checkboxes-container input[type="checkbox"]:checked'));
    const checkedBlocks = checkedBoxes.map(cb => cb.value.trim()).filter(Boolean);

    const errBox = document.getElementById('blocks-modal-error');
    if (errBox) errBox.classList.add('hidden');

    if (checkedBlocks.length === 0) {
        if (errBox) {
            errBox.textContent = 'Please select at least one active block (e.g. Block A).';
            errBox.classList.remove('hidden');
        }
        return;
    }

    const saveBtn = document.getElementById('btn-save-hostel-blocks');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin mr-1">sync</span> Saving...';
    }

    try {
        const res = await fetch(`/api/admin/hostels/${encodeURIComponent(currentManagingBlocksHostelId)}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({ blocks: checkedBlocks })
        });
        const data = await res.json();
        if (data && data.success) {
            // Update cache
            const targetHostel = (hostelsCache || []).find(h => h.id === currentManagingBlocksHostelId);
            if (targetHostel) {
                targetHostel.blocks = checkedBlocks;
            }
            renderHostelsTable();
            closeHostelBlocksModal();
            showToast(`✓ ${currentManagingBlocksHostelId} active blocks saved: ${checkedBlocks.join(', ')}`, 'success');
        } else {
            if (errBox) {
                errBox.textContent = data.error || 'Failed to update blocks';
                errBox.classList.remove('hidden');
            }
        }
    } catch (err) {
        if (errBox) {
            errBox.textContent = 'Network error: ' + err.message;
            errBox.classList.remove('hidden');
        }
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<span class="material-symbols-outlined text-sm">check</span><span>Save Active Blocks</span>';
        }
    }
}

window.openManageBlocksModal = openManageBlocksModal;
window.closeHostelBlocksModal = closeHostelBlocksModal;
window.onManageBlocksHostelChange = onManageBlocksHostelChange;
window.applyBlocksPreset = applyBlocksPreset;
window.toggleMainGateBlock = toggleMainGateBlock;
window.addNewCustomBlock = addNewCustomBlock;
window.onBlockCheckboxToggled = onBlockCheckboxToggled;
window.saveHostelBlocks = saveHostelBlocks;


// ============================================================
// FOOD DEPARTMENT & LIVE KITCHEN QUEUE FOR ADMIN DASHBOARD
// ============================================================
function isFoodDeptAdmin(profile = currentAdminProfile) {
    if (!profile) return false;
    if (typeof isPlatformOwner === 'function' && isPlatformOwner(profile)) return true;
    if (profile.is_owner) return true;
    const roles = Array.isArray(profile.roles) ? profile.roles : [];
    return roles.includes('cook') || roles.includes('food_department') || roles.includes('food') || profile.department === 'food';
}
window.isFoodDeptAdmin = isFoodDeptAdmin;

async function loadDashboardFoodQueue() {
    const card = document.getElementById('dash-food-dept-card');
    if (!card) return;
    card.classList.remove('hidden');

    const tbody = document.getElementById('dash-food-orders-tbody');
    try {
        const [ordersRes, metricsRes] = await Promise.all([
            fetch('/api/food/orders', { headers: getAuthHeaders() }),
            fetch('/api/food/metrics', { headers: getAuthHeaders() })
        ]);

        let orders = [];
        if (ordersRes.ok) {
            const oData = await ordersRes.json();
            if (oData.success && Array.isArray(oData.orders)) {
                orders = oData.orders;
            }
        }

        let metrics = {};
        if (metricsRes.ok) {
            const mData = await metricsRes.json();
            if (mData.success && mData.metrics) {
                metrics = mData.metrics;
            }
        }

        // Update Stats
        const statActive = document.getElementById('dash-food-stat-active');
        const statCooking = document.getElementById('dash-food-stat-cooking');
        const statReady = document.getElementById('dash-food-stat-ready');
        const statTotal = document.getElementById('dash-food-stat-total');

        const activeOrders = orders.filter(o => o.status !== 'Delivered' && o.status !== 'Cancelled');
        const cookingOrders = orders.filter(o => o.status === 'Cooking' || o.status === 'Preparing');
        const readyOrders = orders.filter(o => o.status === 'Ready' || o.status === 'Ready for Pickup');

        if (statActive) statActive.textContent = activeOrders.length;
        if (statCooking) statCooking.textContent = metrics.preparing_count !== undefined ? metrics.preparing_count : cookingOrders.length;
        if (statReady) statReady.textContent = metrics.ready_count !== undefined ? metrics.ready_count : readyOrders.length;
        if (statTotal) statTotal.textContent = metrics.total_food_orders || orders.length;

        if (!tbody) return;

        if (orders.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6" class="p-8 text-center text-[#5c5f60]">
                        <span class="text-2xl block mb-1">🍳</span>
                        <p class="font-bold text-xs text-[#181c1f]">No active kitchen orders</p>
                        <p class="text-[11px] text-[#5c5f60]">All Quick's Instant Food orders are prepped & delivered!</p>
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = orders.slice(0, 10).map(order => {
            const shortId = (order.order_id || '').replace(/^order_/, '').slice(0, 8);
            const itemsSummary = (order.food_items || []).map(i => `${i.name} (×${i.quantity})`).join(', ') || "Quick's Instant Food";
            const isCooking = order.status === 'Cooking' || order.status === 'Preparing';
            const isReady = order.status === 'Ready' || order.status === 'Ready for Pickup';

            let statusBadge = '';
            if (isReady) {
                statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">READY</span>';
            } else if (isCooking) {
                statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 text-orange-800 border border-orange-300 animate-pulse">COOKING</span>';
            } else {
                statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">${escapeHtml(order.status)}</span>`;
            }

            return `
                <tr class="hover:bg-amber-50/50 transition-colors">
                    <td class="p-3 font-mono font-bold text-[#181c1f]">#${shortId}</td>
                    <td class="p-3">
                        <p class="font-bold text-[#181c1f]">${escapeHtml(order.customer_name)}</p>
                        <p class="text-[10px] text-[#5c5f60]">${escapeHtml(order.delivery_address)}</p>
                    </td>
                    <td class="p-3 text-xs text-[#181c1f] max-w-xs truncate" title="${escapeHtml(itemsSummary)}">
                        🍜 ${escapeHtml(itemsSummary)}
                    </td>
                    <td class="p-3 font-medium text-xs text-amber-900">
                        👨‍🍳 ${escapeHtml(order.cook_name || 'Assigned Chef')}
                    </td>
                    <td class="p-3">${statusBadge}</td>
                    <td class="p-3 text-right">
                        <div class="inline-flex items-center gap-1.5 justify-end">
                            ${!isReady ? `
                                <button type="button" onclick="updateFoodOrderStatus('${order.order_id}', 'Ready')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer" title="Mark order prepared & ready for delivery">
                                    <span>Mark Ready</span>
                                    <span class="material-symbols-outlined text-[13px]">check</span>
                                </button>
                            ` : `
                                <span class="text-[11px] font-bold text-emerald-700 flex items-center gap-0.5">
                                    <span class="material-symbols-outlined text-xs">done_all</span> Handed Over
                                </span>
                            `}
                            <button type="button" onclick="openReassignFoodModal('${order.order_id}')" class="p-1 rounded-lg border border-[#DADCE0] hover:bg-white text-[#5c5f60]" title="Reassign Cook">
                                <span class="material-symbols-outlined text-sm">swap_horiz</span>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.warn('[Dash Food Queue Load Note]:', err.message);
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-xs text-amber-800">Kitchen queue updated.</td></tr>';
        }
    }
}
window.loadDashboardFoodQueue = loadDashboardFoodQueue;

async function updateFoodOrderStatus(orderId, status) {
    try {
        showToast(`Updating kitchen order status to ${status}...`, 'info');
        const res = await fetch(`/api/food/orders/${orderId}/status`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ status })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            showToast(`Order marked ${status}!`, 'success');
            loadDashboardFoodQueue();
            if (typeof loadFoodDeptAdmin === 'function') loadFoodDeptAdmin();
        } else {
            throw new Error(data.error || 'Failed to update order status');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}
window.updateFoodOrderStatus = updateFoodOrderStatus;


// ============================================================
// COMPLETE FOOD DEPARTMENT ORDER DETAILS & MODAL (LPQ FOOD)
// ============================================================
let currentFoodOrdersCache = [];

function openFoodOrderDetailModal(orderId) {
    const modal = document.getElementById('modal-food-order-details');
    if (!modal) return;

    const order = (foodOrdersCache || []).find(o => o.order_id === orderId || o.id === orderId) ||
        currentFoodOrdersCache.find(o => o.order_id === orderId || o.id === orderId) ||
        (ordersCache || []).find(o => o.id === orderId || o.order_id === orderId);
    if (!order) {
        showToast('Order details not found.', 'warning');
        return;
    }

    const oid = order.order_id || order.id;
    const shortId = String(oid || '').replace(/^order_/, '').slice(0, 8);
    document.getElementById('modal-fod-order-id').textContent = '#' + shortId.toUpperCase() + ' (' + oid + ')';
    document.getElementById('modal-fod-customer-name').textContent = order.customer_name || 'Hostel Student';
    document.getElementById('modal-fod-customer-contact').textContent = '📱 ' + (order.customer_phone || 'No phone') + (order.customer_email ? ' • ' + order.customer_email : '');
    document.getElementById('modal-fod-hostel-room').textContent = '🏢 ' + (order.hostel_id || 'BH-13') + ' • Room ' + (order.room_number || 'N/A');
    document.getElementById('modal-fod-datetime').textContent = order.order_time_formatted || new Date(order.created_at || Date.now()).toLocaleString('en-IN');

    const payBadge = document.getElementById('modal-fod-payment-badge');
    if (payBadge) {
        const isPaid = (order.payment_status || '').toLowerCase() === 'paid';
        payBadge.textContent = formatAdminPaymentDisplay(order.payment_method) + (isPaid ? ' (PAID)' : ' (Pending)');
        payBadge.className = isPaid ? 'font-black text-emerald-700' : 'font-bold text-amber-700';
    }

    const instrEl = document.getElementById('modal-fod-instructions');
    if (instrEl) {
        const rawInstr = order.special_instructions || order.instructions || '';
        instrEl.textContent = (String(rawInstr).trim() && rawInstr !== 'None')
            ? rawInstr
            : 'No special instructions';
    }

    const recEl = document.getElementById('modal-fod-recommendations');
    if (recEl) {
        const rawRec = order.recommendations || order.customer_recommendations || '';
        recEl.textContent = String(rawRec).trim() ? rawRec : 'None';
    }

    const rejAlert = document.getElementById('modal-fod-rejection-alert');
    const rejText = document.getElementById('modal-fod-rejection-text');
    if (rejAlert && rejText) {
        if (order.last_rejection_reason) {
            rejAlert.classList.remove('hidden');
            rejText.textContent = `Rejected by ${order.last_rejected_by_cook_name || 'Cook'}: ${order.last_rejection_reason}`;
        } else {
            rejAlert.classList.add('hidden');
        }
    }

    const st = normalizeKitchenStatusClient(order.food_status || order.status);
    const statusBadge = document.getElementById('modal-fod-status-badge');
    if (statusBadge) {
        statusBadge.textContent = st;
    }

    const accBadge = document.getElementById('modal-fod-acceptance-badge');
    if (accBadge) {
        const accSt = order.cook_acceptance_status || st;
        accBadge.textContent = accSt;
    }

    const cookEl = document.getElementById('modal-fod-assigned-cook');
    if (cookEl) {
        cookEl.textContent = '👨‍🍳 ' + (order.cook_name || 'Pending Assignment');
    }

    // Render Items Table
    const tbody = document.getElementById('modal-fod-items-tbody');
    if (tbody) {
        const items = Array.isArray(order.food_items) ? order.food_items : (Array.isArray(order.items) ? order.items : []);
        if (items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="p-3 text-center text-gray-400">Fresh Food Item</td></tr>';
        } else {
            tbody.innerHTML = items.map(item => {
                const qty = Number(item.quantity) || 1;
                const price = Number(item.price || item.unit_price || 0);
                const lineTotal = item.line_total !== undefined ? item.line_total : (qty * price);
                return `
                    <tr class="hover:bg-gray-50/80">
                        <td class="p-2.5 font-bold text-[#181c1f]">${escapeHtml(item.name || "Quick's Instant Food")}</td>
                        <td class="p-2.5 text-center font-bold text-gray-700">×${qty}</td>
                        <td class="p-2.5 text-right font-medium text-gray-600">₹${price}</td>
                        <td class="p-2.5 text-right font-black text-[#181c1f]">₹${lineTotal}</td>
                    </tr>
                `;
            }).join('');
        }
    }

    const totalEl = document.getElementById('modal-fod-total-amount');
    if (totalEl) totalEl.textContent = '₹' + (order.total_order_amount || order.total || 0);

    // Actions Bar (strictly adheres to mandatory cook acceptance gate)
    const actionsBar = document.getElementById('modal-fod-actions-bar');
    if (actionsBar) {
        actionsBar.innerHTML = getFoodValidActionsHtml(order, false);
    }

    modal.classList.remove('hidden');
}
window.openFoodOrderDetailModal = openFoodOrderDetailModal;

function closeFoodOrderDetailModal() {
    const modal = document.getElementById('modal-food-order-details');
    if (modal) modal.classList.add('hidden');
}
window.closeFoodOrderDetailModal = closeFoodOrderDetailModal;

// Override renderFoodOrdersAdmin to show all 10 required items with receipt links
function renderFoodOrdersAdmin(orders) {
    const tbody = document.getElementById('food-orders-admin-tbody');
    if (!tbody) return;

    currentFoodOrdersCache = orders || [];

    if (!orders || orders.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="p-8 text-center text-[#5c5f60]">
                    <span class="text-2xl block mb-1">🍳</span>
                    <p class="font-bold text-xs text-[#181c1f]">No food orders in the queue</p>
                    <p class="text-[11px] text-[#5c5f60]">Orders for Quick's Instant Food will automatically appear here with real-time assignment.</p>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = orders.map(order => {
        const shortId = (order.order_id || '').replace(/^order_/, '').slice(0, 8);
        const items = Array.isArray(order.food_items) ? order.food_items : [];
        const itemsDetail = items.map(i => `${i.name || "Quick's Instant Food"} (×${i.quantity || 1} @ ₹${i.price || 0})`).join(', ') || "Quick's Instant Food";
        const hasInstructions = order.special_instructions && order.special_instructions !== 'None';
        const formattedDate = order.order_time_formatted || (order.created_at ? new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--');

        let statusClass = 'bg-amber-100 text-amber-800 border-amber-300';
        const st = (order.status || '').toLowerCase();
        if (st.includes('prep') || st.includes('cook')) statusClass = 'bg-orange-100 text-orange-800 border-orange-300 animate-pulse';
        else if (st.includes('ready')) statusClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
        else if (st.includes('complete') || st.includes('deliver')) statusClass = 'bg-blue-100 text-blue-800 border-blue-300';
        else if (st.includes('reject') || st.includes('cancel')) statusClass = 'bg-rose-100 text-rose-800 border-rose-300';

        return `
            <tr class="hover:bg-slate-50/80 transition-colors">
                <td class="p-3 font-mono font-bold text-[#181c1f]">
                    <button type="button" onclick="openFoodOrderDetailModal('${order.order_id}')" class="text-blue-600 hover:underline flex items-center gap-1 font-mono cursor-pointer" title="Click to view full receipt details">
                        #${shortId}
                        <span class="material-symbols-outlined text-[13px]">receipt_long</span>
                    </button>
                    <span class="text-[10px] text-gray-500 block">${formattedDate}</span>
                </td>
                <td class="p-3">
                    <p class="font-bold text-[#181c1f] text-xs">${escapeHtml(order.customer_name || 'Student')}</p>
                    <p class="text-[11px] text-[#5c5f60] font-mono">${escapeHtml(order.customer_phone || '')}</p>
                </td>
                <td class="p-3 text-xs">
                    <span class="inline-flex items-center gap-1 font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">
                        🏢 ${escapeHtml(order.delivery_address || 'Hostel')}
                    </span>
                    ${order.room_number ? `<span class="text-[10px] text-gray-500 block mt-0.5">Room ${escapeHtml(order.room_number)}</span>` : ''}
                </td>
                <td class="p-3 text-xs max-w-xs">
                    <p class="font-bold text-[#181c1f] truncate" title="${escapeHtml(itemsDetail)}">🍲 ${escapeHtml(itemsDetail)}</p>
                    ${hasInstructions ? `<p class="text-[10px] text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 mt-1 truncate" title="Special Instructions: ${escapeHtml(order.special_instructions)}">📝 ${escapeHtml(order.special_instructions)}</p>` : ''}
                </td>
                <td class="p-3 font-mono text-xs">
                    <span class="font-black text-[#181c1f]">₹${order.total_amount || order.total || 0}</span>
                    <span class="text-[9px] block text-gray-500">${escapeHtml(order.payment_method || 'COD')}</span>
                </td>
                <td class="p-3 font-semibold text-xs text-amber-900">
                    👨‍🍳 ${escapeHtml(order.cook_name || 'Unassigned')}
                </td>
                <td class="p-3">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black border ${statusClass}">
                        ${escapeHtml(order.status || 'Order Placed')}
                    </span>
                </td>
                <td class="p-3 text-right">
                    <div class="flex items-center gap-1 justify-end">
                        <button type="button" onclick="openFoodOrderDetailModal('${order.order_id}')" class="px-2.5 py-1 rounded-lg border border-gray-300 hover:bg-gray-100 text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1" title="View complete details">
                            <span>Details</span>
                        </button>
                        <button type="button" onclick="openReassignFoodModal('${order.order_id}')" class="p-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer" title="Reassign Cook">
                            <span class="material-symbols-outlined text-sm">swap_horiz</span>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}
window.renderFoodOrdersAdmin = renderFoodOrdersAdmin;


// ============================================================
// FOOD DEPARTMENT & QUICK'S INSTANT FOOD ORDER DIFFERENTIATION
// ============================================================
function isOrderFoodDept(o) {
    if (!o) return false;
    const items = o.items || o.order_items || o.food_items || [];
    
    // Check if order consists exclusively of standard packaged snacks/groceries
    const hasOnlyPackagedItems = Array.isArray(items) && items.length > 0 && items.every(it => {
        const c = (it.category || '').toLowerCase();
        const n = (it.name || it.product_name || '').toLowerCase();
        if (c === 'snacks & beverages' || c === 'grocery' || c.includes('instant snacks') || c.includes('snacks & munchies')) return true;
        return /top ramen|yippee|cup noodles|crax|hide & seek|parle|britannia|lays|lay's|chips|biscuit|namkeen|wafer|kurkure/i.test(n);
    });
    if (hasOnlyPackagedItems) return false;

    // Direct check: Any item from Quick's Instant Food category?
    if (Array.isArray(items) && items.some(it => {
        const c = (it.category || '').toLowerCase();
        const sc = (it.subcategory || '').toLowerCase();
        return c === "quick's instant food" || c === "quicks instant food" || sc === "quick's instant food" || sc === "quicks instant food";
    })) return true;

    // Backend flagged as food order with verified kitchen address, food items, or kitchen status metadata
    if (o.is_food_order === true || o.is_food_order === 'true') {
        const rawAddr = (o.delivery_address || '').toLowerCase();
        if (rawAddr.includes('kitchen') || rawAddr.includes("quick's instant food")) return true;
        if (Array.isArray(o.food_items) && o.food_items.length > 0) return true;
        if (o.food_status || o.cook_name || o.cook_acceptance_status) return true;
    }

    if (typeof foodOrdersCache !== 'undefined' && Array.isArray(foodOrdersCache)) {
        if (foodOrdersCache.some(fo => (fo.order_id === o.id || fo.order_id === o.id?.replace(/^order_/, '')) && Array.isArray(fo.food_items) && fo.food_items.length > 0)) return true;
    }
    return false;
}
window.isOrderFoodDept = isOrderFoodDept;


let foodProductsCache = [];
let foodOrdersFilterActive = 'all';

async function fetchFoodDeptProducts() {
    try {
        const targetHostel = (typeof getActiveLockHostel === 'function' ? getActiveLockHostel() : null) || 'BH-13';
        const res = await fetch('/api/food/products?hostel_id=' + encodeURIComponent(targetHostel), { headers: getAuthHeaders() });
        if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.products) && data.products.length > 0) {
                foodProductsCache = data.products;
                renderFoodDeptProducts(foodProductsCache);
                return;
            }
        }
    } catch (e) {
        console.warn('[Fetch Food Products API Notice]:', e.message);
    }

    // Fallback: Filter from existing productsCache or fetch /api/products
    let list = Array.isArray(productsCache) ? productsCache : [];
    if (list.length === 0) {
        try {
            const pRes = await fetch('/api/products?includeInactive=true', { headers: getAuthHeaders() });
            if (pRes.ok) {
                const pData = await pRes.json();
                list = pData.products || [];
            }
        } catch (e) { }
    }

    if (list.length > 0) {
        foodProductsCache = list.filter(p => {
            if (p.deleted) return false;
            const c = (p.category || '').toLowerCase();
            const sc = (p.subcategory || '').toLowerCase();
            const n = (p.name || '').toLowerCase();
            if (c === 'snacks & beverages' || c === 'grocery' || c.includes('instant snacks') || c.includes('snacks & munchies')) return false;
            if (/bhelpuri|namkeen|bhujia|chips|wafer|biscuit|cookie|kurkure|crisp|sev|mixture|top ramen|yippee|cup noodles|crax|parle|britannia|oreo|lays|lay's/i.test(n)) return false;
            return c === "quick's instant food" || c === "quicks instant food" || sc === "quick's instant food" || sc === "quicks instant food" || (c.includes('food') && !c.includes('snacks') && !c.includes('grocery'));
        });
        renderFoodDeptProducts(foodProductsCache);
    } else {
        renderFoodDeptProducts([]);
    }
}

function renderFoodDeptProducts(products) {
    const tbody = document.getElementById('food-products-tbody');
    const badge = document.getElementById('food-stock-total-badge');
    if (badge) badge.textContent = `${products.length} Products`;
    if (!tbody) return;

    if (!products || products.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="p-8 text-center text-[#5c5f60]">
                    <div class="max-w-xs mx-auto space-y-2">
                        <span class="material-symbols-outlined text-4xl text-amber-300">ramen_dining</span>
                        <p class="font-bold text-[#181c1f]">No Quick's Instant Food items found</p>
                        <p class="text-xs text-gray-500">Add freshly prepared meals, noodles, or hot snacks to this category.</p>
                        <button type="button" onclick="openProductModalForFood()" class="mt-2 px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl text-xs font-bold shadow-xs hover:opacity-90">
                            + Add First Food Item
                        </button>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = products.map(p => {
        const stock = p.stock_left !== undefined ? Math.max(0, Number(p.stock_left)) : (p.in_stock ? (p.stock_left || 0) : 0);
        const isOutOfStock = !p.in_stock || stock <= 0;
        const isLowStock = stock > 0 && stock <= 4;

        let statusBadge = '';
        if (isOutOfStock) {
            statusBadge = `<button type="button" onclick="toggleFoodItemStock('${p.id}', true)" class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-300 hover:bg-rose-200 cursor-pointer" title="Click to make Available">Unavailable (Out of Stock)</button>`;
        } else if (isLowStock) {
            statusBadge = `<button type="button" onclick="toggleFoodItemStock('${p.id}', false)" class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 cursor-pointer" title="Click to mark Unavailable">Low Stock (${stock})</button>`;
        } else {
            statusBadge = `<button type="button" onclick="toggleFoodItemStock('${p.id}', false)" class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200 cursor-pointer" title="Click to mark Unavailable">Available (${stock})</button>`;
        }

        const sellingPrice = Number(p.price) || 0;
        const mrp = Number(p.mrp || p.price) || sellingPrice;
        const hostelsList = Array.isArray(p.assigned_hostels) && p.assigned_hostels.length > 0
            ? p.assigned_hostels
            : [p.hostel_id || 'BH-13'];
        const hostelBadges = hostelsList.map(h =>
            `<span class="text-[9px] font-black px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300">${escapeHtml(h)}</span>`
        ).join(' ');
        const prepMins = Number(p.prep_time_minutes) || 10;

        return `
            <tr class="hover:bg-amber-50/40 transition-colors">
                <td class="p-3.5">
                    <div class="flex items-center gap-3">
                        <img src="${p.image_url}" class="w-10 h-10 rounded-xl object-cover border border-[#DADCE0] bg-[#f1f4f7]" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'">
                        <div>
                            <p class="font-bold text-xs text-[#181c1f]">${escapeHtml(p.name)}</p>
                            <p class="text-[10px] text-[#5c5f60] flex items-center gap-1 flex-wrap mt-0.5">
                                ${hostelBadges}
                            </p>
                        </div>
                    </div>
                </td>
                <td class="p-3.5">
                    <div class="space-y-1">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            ${escapeHtml(p.subcategory || "Quick's Instant Food")}
                        </span>
                        <p class="text-[10px] text-[#5c5f60] font-semibold">⏱️ ${prepMins} mins prep</p>
                    </div>
                </td>
                <td class="p-3.5 font-bold text-[#181c1f]">₹${sellingPrice.toFixed(2)}</td>
                <td class="p-3.5 text-[#74777a] line-through">₹${mrp.toFixed(2)}</td>
                <td class="p-3.5">
                    <div class="inline-flex items-center gap-1.5 bg-white border border-[#DADCE0] rounded-xl px-2 py-1 shadow-2xs">
                        <button type="button" onclick="updateFoodItemStock('${escapeJsArg(p.id)}', ${stock - 1})" class="w-6 h-6 flex items-center justify-center rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-black text-xs cursor-pointer active:scale-95">−</button>
                        <button type="button" onclick="promptCustomStock('${escapeJsArg(p.id)}', '${escapeJsArg(p.name || '')}', ${stock})" class="font-bold text-xs text-[#181c1f] px-1 hover:text-amber-700 cursor-pointer" title="Click to enter exact stock">${stock}</button>
                        <button type="button" onclick="updateFoodItemStock('${escapeJsArg(p.id)}', ${stock + 1})" class="w-6 h-6 flex items-center justify-center rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-black text-xs cursor-pointer active:scale-95">+</button>
                    </div>
                </td>
                <td class="p-3.5">${statusBadge}</td>
                <td class="p-3.5 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                        <button type="button" onclick="editProduct('${escapeJsArg(p.id)}')" class="p-1.5 text-amber-800 hover:bg-amber-100 rounded-lg transition-all cursor-pointer" title="Edit Food Item">
                            <span class="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}
window.renderFoodDeptProducts = renderFoodDeptProducts;

function filterFoodDeptProducts() {
    const q = (document.getElementById('food-products-search-input')?.value || '').toLowerCase().trim();
    const status = document.getElementById('food-products-filter-status')?.value || 'all';

    let filtered = foodProductsCache.filter(p => {
        const matchName = (p.name || '').toLowerCase().includes(q);
        const matchSub = (p.subcategory || '').toLowerCase().includes(q);
        if (q && !matchName && !matchSub) return false;

        const stock = p.stock_left !== undefined ? Math.max(0, Number(p.stock_left)) : (p.in_stock ? (p.stock_left || 0) : 0);
        if (status === 'in_stock') return p.in_stock && stock > 0;
        if (status === 'low_stock') return stock > 0 && stock <= 4;
        if (status === 'out_of_stock') return !p.in_stock || stock === 0;
        return true;
    });

    renderFoodDeptProducts(filtered);
}
window.filterFoodDeptProducts = filterFoodDeptProducts;

async function updateFoodItemStock(productId, newStock) {
    const safeStock = Math.max(0, Number(newStock) || 0);
    const prod = foodProductsCache.find(x => x.id === productId);
    const activeHostel = prod?.hostel_id || (typeof getActiveLockHostel === 'function' ? getActiveLockHostel() : null) || currentAdminProfile?.assigned_hostel_id || 'BH-13';
    try {
        const res = await fetch(`/api/food/products/${productId}/stock`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({
                hostel_id: activeHostel === 'ALL' ? (prod?.origin_hostel || 'BH-13') : activeHostel,
                stock_left: safeStock,
                in_stock: safeStock > 0
            })
        });
        const data = await res.json();
        if (data.success) {
            if (prod) {
                prod.stock_left = safeStock;
                prod.in_stock = safeStock > 0;
            }
            const pGlob = (typeof productsCache !== 'undefined') ? productsCache.find(x => x.id === productId) : null;
            if (pGlob) {
                pGlob.stock_left = safeStock;
                pGlob.in_stock = safeStock > 0;
            }
            renderFoodDeptProducts(foodProductsCache);
            showToast(`Stock updated to ${safeStock}`, 'success');
        } else {
            throw new Error(data.error || 'Failed to update stock');
        }
    } catch (e) {
        showToast(e.message, 'error');
    }
}
window.updateFoodItemStock = updateFoodItemStock;

async function toggleFoodItemStock(productId, setInStock) {
    const targetStock = setInStock ? 5 : 0;
    await updateFoodItemStock(productId, targetStock);
}
window.toggleFoodItemStock = toggleFoodItemStock;

// ============================================================
// UPGRADED FOOD KITCHEN LIFECYCLE, COOKS & REVENUE CONTROLLER
// ============================================================
window.__foodStatusInFlight = window.__foodStatusInFlight || new Set();

function normalizeKitchenStatusClient(rawStatus) {
    const s = String(rawStatus || '').trim().toLowerCase();
    if (!s || s === 'new' || s === 'new order' || s === 'order placed' || s === 'placed') return 'New Order';
    if (s === 'pending' || s === 'pending assignment' || s === 'unassigned') return 'Pending Assignment';
    if (s === 'pending cook acceptance' || s === 'awaiting cook acceptance' || s === 'assigned' || s === 'assigned to cook') return 'Pending Cook Acceptance';
    if (s === 'rejected' || s === 'rejected by cook') return 'Rejected by Cook';
    if (s === 'accepted' || s === 'accepted by cook' || s === 'order confirmed' || s === 'confirmed') return 'Accepted by Cook';
    if (s === 'preparing' || s === 'prep' || s === 'in progress') return 'Preparing';
    if (s === 'cooking') return 'Cooking';
    if (s === 'ready for pickup') return 'Ready for Pickup';
    if (s === 'ready' || s === 'ready for delivery' || s === 'ready in kitchen' || s === 'out for delivery') return 'Ready for Delivery';
    if (s === 'delivered' || s === 'completed' || s === 'picked up' || s === 'picked up / delivered') return 'Picked Up / Delivered';
    if (s === 'cancelled' || s === 'canceled') return 'Cancelled';
    return 'New Order';
}

function getFoodStatusBadgeHtml(rawStatus) {
    const st = normalizeKitchenStatusClient(rawStatus);
    const styles = {
        'New Order': 'bg-sky-100 text-sky-900 border-sky-300',
        'Pending Assignment': 'bg-rose-100 text-rose-900 border-rose-300 animate-pulse',
        'Pending Cook Acceptance': 'bg-indigo-100 text-indigo-900 border-indigo-300 animate-pulse',
        'Assigned to Cook': 'bg-indigo-100 text-indigo-900 border-indigo-300',
        'Rejected by Cook': 'bg-rose-100 text-rose-900 border-rose-300',
        'Accepted by Cook': 'bg-amber-100 text-amber-900 border-amber-300',
        'Preparing': 'bg-yellow-100 text-yellow-900 border-yellow-300',
        'Cooking': 'bg-orange-100 text-orange-900 border-orange-300',
        'Ready for Delivery': 'bg-emerald-100 text-emerald-900 border-emerald-300',
        'Ready for Pickup': 'bg-emerald-100 text-emerald-900 border-emerald-300',
        'Picked Up / Delivered': 'bg-blue-100 text-blue-900 border-blue-300',
        'Cancelled': 'bg-gray-100 text-gray-600 border-gray-300 line-through'
    };
    const cls = styles[st] || 'bg-slate-100 text-slate-800 border-slate-300';
    return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black border ${cls}">${escapeHtml(st)}</span>`;
}

function canActorOperateFoodOrder(order) {
    if (!order) return false;
    if (isPlatformOwner()) return true;
    const roles = Array.isArray(currentAdminProfile?.roles) ? currentAdminProfile.roles : [];
    if (roles.includes('store_manager')) return true;
    if (roles.includes('cook') || roles.includes('food_department') || roles.includes('food')) {
        return Boolean(order.cook_id && currentAdminProfile?.id && order.cook_id === currentAdminProfile.id);
    }
    return false;
}

function getFoodValidActionsHtml(order, compact = false) {
    const st = normalizeKitchenStatusClient(order.food_status || order.status);
    const orderId = order.order_id || order.id;

    // Terminal states NEVER show Mark Ready or active cooking buttons
    if (st === 'Picked Up / Delivered') {
        return `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold">✓ Completed</span>`;
    }
    if (st === 'Cancelled') {
        return `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 text-gray-500 border border-gray-200 text-[10px] font-bold">✕ Cancelled</span>`;
    }
    if (!canActorOperateFoodOrder(order)) {
        return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-100/80 text-amber-900 border border-amber-200 text-[10px] font-bold">${escapeHtml(st)}</span>`;
    }

    const buttons = [];
    if (st === 'New Order' || st === 'Pending Assignment' || st === 'Rejected by Cook') {
        if (isPlatformOwner() || (currentAdminProfile?.roles || []).includes('store_manager')) {
            buttons.push(`<button type="button" onclick="openReassignFoodModal('${orderId}', '${order.cook_id || ''}')" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer">Assign Cook</button>`);
        }
    } else if (st === 'Pending Cook Acceptance' || st === 'Assigned to Cook') {
        buttons.push(`<button type="button" onclick="handleAdminFoodAccept('${orderId}', this)" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs cursor-pointer">✓ Accept Order</button>`);
        buttons.push(`<button type="button" onclick="rejectFoodOrderAdmin('${orderId}', this)" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-[11px] font-bold cursor-pointer">✕ Reject Order</button>`);
    } else if (st === 'Accepted by Cook') {
        buttons.push(`<button type="button" onclick="updateFoodOrderStatus('${orderId}', 'Preparing', this)" class="px-2.5 py-1 rounded-lg bg-yellow-500 hover:bg-yellow-600 text-white text-[11px] font-bold cursor-pointer">🍳 Start Prep</button>`);
        if (!compact) {
            buttons.push(`<button type="button" onclick="updateFoodOrderStatus('${orderId}', 'Cooking', this)" class="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold cursor-pointer">🔥 Cooking</button>`);
        }
    } else if (st === 'Preparing') {
        buttons.push(`<button type="button" onclick="updateFoodOrderStatus('${orderId}', 'Cooking', this)" class="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold cursor-pointer">🔥 Start Cooking</button>`);
        buttons.push(`<button type="button" onclick="updateFoodOrderStatus('${orderId}', 'Ready for Delivery', this)" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer">🍲 Mark Ready for Delivery</button>`);
    } else if (st === 'Cooking') {
        buttons.push(`<button type="button" onclick="updateFoodOrderStatus('${orderId}', 'Ready for Delivery', this)" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer">🍲 Mark Ready for Delivery</button>`);
    } else if (st === 'Ready for Delivery' || st === 'Ready for Pickup') {
        buttons.push(`<button type="button" onclick="updateFoodOrderStatus('${orderId}', 'Picked Up / Delivered', this)" class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer">✓ Mark Delivered</button>`);
    }

    if (!compact && st !== 'New Order' && st !== 'Pending Assignment' && (isPlatformOwner() || (currentAdminProfile?.roles || []).includes('store_manager'))) {
        buttons.push(`<button type="button" onclick="openReassignFoodModal('${orderId}', '${order.cook_id || ''}')" class="px-2 py-1 rounded-lg border border-[#DADCE0] bg-white hover:bg-gray-50 text-[#3c4043] text-[11px] font-semibold cursor-pointer" title="Reassign Cook">Reassign</button>`);
    }
    return buttons.join(' ');
}

function filterFoodOrdersByStatus(status) {
    foodOrdersFilterActive = status;
    document.querySelectorAll('.food-order-filter-btn').forEach(btn => {
        const active = btn.dataset.status === status;
        btn.className = active
            ? 'food-order-filter-btn px-3 py-1 rounded-full text-xs font-bold bg-[#3c4043] text-white cursor-pointer shrink-0'
            : 'food-order-filter-btn px-3 py-1 rounded-full text-xs font-semibold border border-[#DADCE0] text-[#5c5f60] hover:bg-amber-50 hover:text-amber-900 cursor-pointer shrink-0';
    });
    renderFoodOrdersAdmin(foodOrdersCache);
}
window.filterFoodOrdersByStatus = filterFoodOrdersByStatus;

function syncLocalFoodOrderUpdate(orderId, updatedOrder, fallbackFoodStatus = null) {
    latestOrdersMutationAt = Date.now();
    const normId = normalizeSyncOrderId(orderId);
    const nextFoodStatus = updatedOrder?.food_status || fallbackFoodStatus;
    const nextMainStatus = updatedOrder?.status || nextFoodStatus;

    const cachedOrder = ordersCache.find(o => o && (o.id === orderId || normalizeSyncOrderId(o.id) === normId));
    if (cachedOrder) {
        if (updatedOrder && typeof updatedOrder === 'object') {
            Object.assign(cachedOrder, {
                food_status: updatedOrder.food_status || cachedOrder.food_status,
                cook_acceptance_status: updatedOrder.cook_acceptance_status || cachedOrder.cook_acceptance_status,
                cook_id: updatedOrder.cook_id !== undefined ? updatedOrder.cook_id : cachedOrder.cook_id,
                cook_name: updatedOrder.cook_name || cachedOrder.cook_name,
                cook_accepted_at: updatedOrder.cook_accepted_at || cachedOrder.cook_accepted_at,
                last_rejected_by_cook_name: updatedOrder.last_rejected_by_cook_name || cachedOrder.last_rejected_by_cook_name,
                last_rejection_reason: updatedOrder.last_rejection_reason !== undefined ? updatedOrder.last_rejection_reason : cachedOrder.last_rejection_reason,
                status: updatedOrder.main_order_status || updatedOrder.status || cachedOrder.status
            });
        } else if (nextMainStatus) {
            cachedOrder.status = nextMainStatus;
            if (nextFoodStatus) cachedOrder.food_status = nextFoodStatus;
        }
        if (typeof getOrderSignature === 'function') knownOrderMap.set(cachedOrder.id, getOrderSignature(cachedOrder));
        registerRecentOrderStatusUpdate(cachedOrder.id, cachedOrder.status);
        persistOrdersCacheToStorage();

        if (currentDrawerOrderId && normalizeSyncOrderId(currentDrawerOrderId) === normId) {
            const selectEl = document.getElementById('drawer-status-select');
            if (selectEl && cachedOrder.status) selectEl.value = cachedOrder.status;
            populateDrawerFoodDetails(cachedOrder);
        }
    }

    if (typeof foodOrdersCache !== 'undefined' && Array.isArray(foodOrdersCache)) {
        const fIdx = foodOrdersCache.findIndex(o => o && (o.order_id === orderId || normalizeSyncOrderId(o.order_id || o.id) === normId));
        if (fIdx >= 0 && updatedOrder && typeof updatedOrder === 'object') {
            Object.assign(foodOrdersCache[fIdx], updatedOrder);
        }
    }
}

async function handleAdminFoodAccept(orderId, btnEl = null) {
    if (!orderId || window.__foodStatusInFlight.has(orderId)) return;
    window.__foodStatusInFlight.add(orderId);
    activeOrderMutationsCount++;
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.dataset.origHtml = btnEl.innerHTML;
        btnEl.innerHTML = 'Accepting...';
    }
    try {
        const res = await fetch(`/api/food/orders/${encodeURIComponent(orderId)}/accept`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ reason: 'Accepted by Cook' })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.error || `Failed to accept order (${res.status})`);
        syncLocalFoodOrderUpdate(orderId, data.order, 'Accepted by Cook');
        showToast(`✓ Order #${String(orderId).replace(/^order_/i, '').toUpperCase()} Accepted by Cook!`, 'success');
        await Promise.all([
            loadFoodDeptAdmin(),
            typeof loadDashboardFoodQueue === 'function' ? loadDashboardFoodQueue() : Promise.resolve()
        ]);
        if (typeof filterOrders === 'function') filterOrders();
        if (activeView === 'dashboard' && typeof renderRecentOrdersTable === 'function') renderRecentOrdersTable(ordersCache);
    } catch (e) {
        showToast(e.message, 'error');
    } finally {
        window.__foodStatusInFlight.delete(orderId);
        activeOrderMutationsCount = Math.max(0, activeOrderMutationsCount - 1);
        if (btnEl && btnEl.dataset.origHtml) {
            btnEl.disabled = false;
            btnEl.innerHTML = btnEl.dataset.origHtml;
        }
    }
}
window.handleAdminFoodAccept = handleAdminFoodAccept;

async function updateFoodOrderStatus(orderId, newStatus, btnEl = null) {
    if (!orderId || !newStatus) return;
    if (window.__foodStatusInFlight.has(orderId)) return;
    window.__foodStatusInFlight.add(orderId);
    activeOrderMutationsCount++;
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.dataset.origHtml = btnEl.innerHTML;
        btnEl.innerHTML = 'Updating...';
    }

    try {
        const res = await fetch(`/api/food/orders/${encodeURIComponent(orderId)}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ status: newStatus })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
            syncLocalFoodOrderUpdate(orderId, data.order, newStatus);
            showToast(`Order #${String(orderId).slice(0, 10)} → ${data.order?.food_status || newStatus}`, 'success');
            await Promise.all([
                loadFoodDeptAdmin(),
                typeof loadDashboardFoodQueue === 'function' ? loadDashboardFoodQueue() : Promise.resolve()
            ]);
            if (typeof filterOrders === 'function') filterOrders();
            if (activeView === 'dashboard' && typeof renderRecentOrdersTable === 'function') renderRecentOrdersTable(ordersCache);
        } else {
            throw new Error(data.error || `Failed to update status (${res.status})`);
        }
    } catch (e) {
        showToast(e.message, 'error');
    } finally {
        window.__foodStatusInFlight.delete(orderId);
        activeOrderMutationsCount = Math.max(0, activeOrderMutationsCount - 1);
        if (btnEl && btnEl.dataset.origHtml) {
            btnEl.disabled = false;
            btnEl.innerHTML = btnEl.dataset.origHtml;
        }
    }
}
window.updateFoodOrderStatus = updateFoodOrderStatus;

async function rejectFoodOrderAdmin(orderId, btnEl = null) {
    if (!orderId) return;
    const reason = prompt('Enter reason for cook rejection (Admin will reassign immediately):', 'Cook unavailable / ingredients unavailable');
    if (reason === null) return;
    if (window.__foodStatusInFlight.has(orderId)) return;
    window.__foodStatusInFlight.add(orderId);
    activeOrderMutationsCount++;
    if (btnEl) btnEl.disabled = true;
    try {
        const res = await fetch(`/api/food/orders/${encodeURIComponent(orderId)}/reject`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ reason: reason.trim() || 'Cook rejected order' })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to reject order');
        syncLocalFoodOrderUpdate(orderId, data.order, 'Pending Assignment');
        showToast(`Order #${String(orderId).slice(0, 10)} rejected — queued for reassignment!`, 'warning');
        await Promise.all([
            loadFoodDeptAdmin(),
            typeof loadDashboardFoodQueue === 'function' ? loadDashboardFoodQueue() : Promise.resolve()
        ]);
        if (typeof filterOrders === 'function') filterOrders();
        if (activeView === 'dashboard' && typeof renderRecentOrdersTable === 'function') renderRecentOrdersTable(ordersCache);
    } catch (e) {
        showToast(e.message, 'error');
    } finally {
        window.__foodStatusInFlight.delete(orderId);
        activeOrderMutationsCount = Math.max(0, activeOrderMutationsCount - 1);
        if (btnEl) btnEl.disabled = false;
    }
}
window.rejectFoodOrderAdmin = rejectFoodOrderAdmin;

function renderFoodOrdersAdmin(allOrders) {
    const orders = Array.isArray(allOrders) ? allOrders : [];
    const totalBadge = document.getElementById('food-orders-count-badge');
    if (totalBadge) totalBadge.textContent = `${orders.length} Total`;

    const counts = {
        all: orders.length,
        'Pending Assignment': 0,
        'Pending Cook Acceptance': 0,
        'Accepted by Cook': 0,
        'Preparing': 0,
        'Cooking': 0,
        'Ready': 0,
        'Picked Up / Delivered': 0,
        'Cancelled': 0
    };
    orders.forEach(o => {
        const st = normalizeKitchenStatusClient(o.food_status || o.status);
        if (st === 'Ready for Delivery' || st === 'Ready for Pickup') counts['Ready']++;
        else if (counts[st] !== undefined) counts[st]++;
    });

    const setCnt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v || 0); };
    setCnt('count-food-all', counts.all);
    setCnt('count-food-pending', counts['Pending Assignment']);
    setCnt('count-food-assigned', counts['Pending Cook Acceptance']);
    setCnt('count-food-accepted', counts['Accepted by Cook']);
    setCnt('count-food-preparing', counts['Preparing']);
    setCnt('count-food-cooking', counts['Cooking']);
    setCnt('count-food-ready', counts['Ready']);
    setCnt('count-food-completed', counts['Picked Up / Delivered']);
    setCnt('count-food-cancelled', counts['Cancelled']);

    const searchQ = (document.getElementById('food-orders-search')?.value || '').toLowerCase().trim();
    const hostelF = document.getElementById('food-orders-filter-hostel')?.value || 'all';
    const cookF = document.getElementById('food-orders-filter-cook')?.value || 'all';
    const dateF = document.getElementById('food-orders-filter-date')?.value || '';

    const filtered = orders.filter(o => {
        const st = normalizeKitchenStatusClient(o.food_status || o.status);
        if (foodOrdersFilterActive && foodOrdersFilterActive !== 'all') {
            const targetF = normalizeKitchenStatusClient(foodOrdersFilterActive);
            if ((targetF === 'Ready for Delivery' || targetF === 'Ready for Pickup')) {
                if (st !== 'Ready for Delivery' && st !== 'Ready for Pickup') return false;
            } else if (st !== targetF) {
                return false;
            }
        }
        if (hostelF !== 'all' && String(o.hostel_id || '').toUpperCase() !== hostelF.toUpperCase()) return false;
        if (cookF !== 'all') {
            if (cookF === 'unassigned' && o.cook_id) return false;
            if (cookF !== 'unassigned' && o.cook_id !== cookF) return false;
        }
        if (dateF) {
            const dLocal = o.created_at ? new Date(new Date(o.created_at).getTime() + 330 * 60000).toISOString().slice(0, 10) : '';
            if (dLocal !== dateF) return false;
        }
        if (searchQ) {
            const hit = String(o.order_id || o.id || '').toLowerCase().includes(searchQ) ||
                String(o.customer_name || '').toLowerCase().includes(searchQ) ||
                String(o.hostel_id || '').toLowerCase().includes(searchQ) ||
                String(o.cook_name || '').toLowerCase().includes(searchQ) ||
                String(o.special_instructions || o.instructions || '').toLowerCase().includes(searchQ) ||
                String(o.recommendations || '').toLowerCase().includes(searchQ) ||
                (o.food_items || []).some(it => String(it.name || '').toLowerCase().includes(searchQ));
            if (!hit) return false;
        }
        return true;
    });

    const tbody = document.getElementById('food-orders-admin-tbody');
    if (!tbody) return;
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" class="p-8 text-center text-[#5c5f60]">No kitchen orders match the active filters.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(o => {
        const oid = o.order_id || o.id;
        const st = normalizeKitchenStatusClient(o.food_status || o.status);
        const isTerminal = st === 'Picked Up / Delivered' || st === 'Cancelled';
        const itemsText = (o.food_items || []).map(i => `${escapeHtml(i.name)} ×${i.quantity}`).join(', ') || "Quick's Instant Food";
        const timeStr = o.created_at ? new Date(o.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--';
        const prepMins = Number(o.prep_time_minutes) || 15;
        const elapsed = Number(o.elapsed_minutes) || 0;
        const rawInstr = o.special_instructions || o.instructions || '';
        const hasInstr = Boolean(String(rawInstr).trim() && rawInstr !== 'None');
        const rawRec = o.recommendations || o.customer_recommendations || '';
        const hasRec = Boolean(String(rawRec).trim());
        const accStatus = o.cook_acceptance_status || st;
        const accBadgeCls = accStatus === 'Rejected by Cook'
            ? 'bg-rose-100 text-rose-900 border-rose-300'
            : (accStatus === 'Accepted by Cook'
                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                : (accStatus === 'Pending Assignment' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-indigo-100 text-indigo-900 border-indigo-300'));
        const urgencyBadge = !isTerminal && o.is_delayed
            ? `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black ml-1">DELAYED ${elapsed}m</span>`
            : (!isTerminal && o.is_urgent ? `<span class="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black ml-1">URGENT</span>` : '');
        const noRespBadge = !isTerminal && st === 'Pending Cook Acceptance' && elapsed >= 3
            ? `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black block mt-1">⚠ No Response (${elapsed}m)</span>`
            : '';
        const rowBg = !isTerminal && (o.is_delayed || accStatus === 'Rejected by Cook') ? 'bg-rose-50/40' : (!isTerminal && (st === 'Pending Assignment' || st === 'Pending Cook Acceptance') ? 'bg-amber-50/50' : '');

        return `
            <tr class="hover:bg-amber-50/30 transition-colors ${rowBg}">
                <td class="p-3 font-mono font-bold text-[#181c1f]">
                    <button type="button" onclick="openFoodOrderDetailModal('${escapeHtml(oid)}')" class="hover:underline text-left font-mono font-bold cursor-pointer">#${escapeHtml(String(oid).replace(/^order_/, ''))}</button>
                    ${urgencyBadge}${noRespBadge}
                </td>
                <td class="p-3 text-[#5c5f60]">${timeStr}<br><span class="text-[10px]">${elapsed}m ago</span></td>
                <td class="p-3">
                    <p class="font-bold text-[#181c1f]">${escapeHtml(o.customer_name || 'Student')}</p>
                    <p class="text-[10px] text-[#5c5f60]">${escapeHtml(o.customer_phone || '')}</p>
                </td>
                <td class="p-3">
                    <span class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-[10px] border border-amber-200">${escapeHtml(o.hostel_id || 'BH-13')}</span>
                    <span class="block text-[10px] text-[#5c5f60] mt-0.5">Room ${escapeHtml(o.room_number || 'N/A')}</span>
                </td>
                <td class="p-3 min-w-[220px] max-w-[320px] space-y-1">
                    <p class="font-bold text-[#181c1f] whitespace-normal break-words">${itemsText}</p>
                    <p class="text-[11px] whitespace-normal break-words ${hasInstr ? 'text-amber-900 font-semibold bg-amber-50 px-2 py-1 rounded border border-amber-200' : 'text-slate-400 italic'}">
                        📝 ${hasInstr ? escapeHtml(rawInstr) : 'No special instructions'}
                    </p>
                    ${hasRec ? `<p class="text-[11px] whitespace-normal break-words text-sky-900 font-semibold bg-sky-50 px-2 py-1 rounded border border-sky-200">💬 ${escapeHtml(rawRec)}</p>` : ''}
                    ${o.last_rejection_reason ? `<p class="text-[10px] text-rose-700 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200">⚠ Rejected by ${escapeHtml(o.last_rejected_by_cook_name || 'Cook')}: ${escapeHtml(o.last_rejection_reason)}</p>` : ''}
                </td>
                <td class="p-3 font-bold text-[#181c1f]">
                    ₹${Number(o.total_order_amount || o.total || 0).toFixed(0)}
                    <span class="block text-[9px] font-semibold text-[#5c5f60]">${escapeHtml(o.payment_method || '')}</span>
                </td>
                <td class="p-3 space-y-1">
                    <span class="font-bold block ${o.cook_id ? 'text-[#181c1f]' : 'text-rose-700'}">👨‍🍳 ${escapeHtml(o.cook_name || 'Pending Assignment')}</span>
                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${accBadgeCls}">${escapeHtml(accStatus)}</span>
                </td>
                <td class="p-3 font-semibold text-[#5c5f60]">⏱️ ${prepMins} mins</td>
                <td class="p-3 space-y-1">
                    <div>${getFoodStatusBadgeHtml(st)}</div>
                    <div class="text-[10px] text-[#5c5f60] font-semibold">Order: ${escapeHtml(o.main_order_status || o.status || 'Order Placed')}</div>
                </td>
                <td class="p-3 text-right">
                    <div class="flex items-center justify-end gap-1 flex-wrap">
                        <button type="button" onclick="openFoodOrderDetailModal('${escapeHtml(oid)}')" class="px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold cursor-pointer">Details</button>
                        ${getFoodValidActionsHtml(o, false)}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}
window.renderFoodOrdersAdmin = renderFoodOrdersAdmin;

async function loadDashboardFoodQueue() {
    const card = document.getElementById('dash-food-dept-card');
    const tbody = document.getElementById('dash-food-orders-tbody');
    if (!card || !tbody) return;
    if (activeOrderMutationsCount > 0) return;

    try {
        const reqStartedAt = Date.now();
        const cacheBust = `_t=${Date.now()}`;
        const [ordRes, revRes] = await Promise.all([
            fetch(`/api/food/orders?${cacheBust}`, { headers: getAuthHeaders() }),
            fetch(`/api/food/revenue?range=today&${cacheBust}`, { headers: getAuthHeaders() })
        ]);
        const ordData = ordRes.ok ? await ordRes.json() : { success: false, orders: [] };
        const revData = revRes.ok ? await revRes.json() : null;
        if (!ordData.success) return;
        if (reqStartedAt < latestOrdersMutationAt || activeOrderMutationsCount > 0) return;

        const all = (ordData.orders || []).filter(o => o && !isRecentlyDeletedOrder(o.order_id || o.id));
        foodOrdersCache = all;
        // Exclude Cancelled & Picked Up / Delivered from active kitchen queue display
        const activeOrders = all.filter(o => {
            const st = normalizeKitchenStatusClient(o.food_status || o.status);
            return st !== 'Picked Up / Delivered' && st !== 'Cancelled';
        });
        const pendingAssign = activeOrders.filter(o => normalizeKitchenStatusClient(o.food_status || o.status) === 'Pending Assignment');
        const awaitingAccept = activeOrders.filter(o => normalizeKitchenStatusClient(o.food_status || o.status) === 'Pending Cook Acceptance');
        const cookingNow = activeOrders.filter(o => ['Cooking', 'Preparing'].includes(normalizeKitchenStatusClient(o.food_status || o.status)));
        const readyNow = activeOrders.filter(o => ['Ready for Delivery', 'Ready for Pickup'].includes(normalizeKitchenStatusClient(o.food_status || o.status)));

        const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        setEl('dash-food-stat-pending', pendingAssign.length + awaitingAccept.length);
        setEl('dash-food-stat-active', activeOrders.length);
        setEl('dash-food-stat-cooking', cookingNow.length);
        setEl('dash-food-stat-ready', readyNow.length);
        const todayRev = revData?.revenue?.today_food_revenue ?? 0;
        const todayDone = revData?.revenue?.today_completed_orders ?? 0;
        setEl('dash-food-stat-total', `₹${Math.round(todayRev)} (${todayDone})`);

        const pendingAlert = document.getElementById('dash-food-pending-alert');
        if (pendingAlert) {
            const rejectedOrUnassigned = pendingAssign.length;
            pendingAlert.classList.toggle('hidden', rejectedOrUnassigned === 0 && awaitingAccept.length === 0);
            const txt = document.getElementById('dash-food-pending-alert-text');
            if (txt) {
                if (rejectedOrUnassigned > 0) {
                    const rejectedCount = pendingAssign.filter(x => x.cook_acceptance_status === 'Rejected by Cook').length;
                    txt.textContent = rejectedCount > 0
                        ? `${pendingAssign.length} order(s) need Cook Assignment (${rejectedCount} rejected by cook)! Reassign now.`
                        : `${pendingAssign.length} food order(s) in Pending Assignment (${pendingAssign.map(x => x.hostel_id).join(', ')}) — assign a cook!`;
                } else if (awaitingAccept.length > 0) {
                    txt.textContent = `${awaitingAccept.length} food order(s) waiting for Cook Acceptance (${awaitingAccept.map(x => x.cook_name || x.hostel_id).join(', ')}).`;
                }
            }
        }

        if (activeOrders.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-[#5c5f60]">All active kitchen orders are caught up! ✨</td></tr>';
            return;
        }

        tbody.innerHTML = activeOrders.slice(0, 12).map(o => {
            const oid = o.order_id || o.id;
            const st = normalizeKitchenStatusClient(o.food_status || o.status);
            const itemsText = (o.food_items || []).map(i => `${escapeHtml(i.name)} ×${i.quantity}`).join(', ') || "Quick's Instant Food";
            const rawInstr = o.special_instructions || o.instructions || '';
            const hasInstr = Boolean(String(rawInstr).trim() && rawInstr !== 'None');
            const rawRec = o.recommendations || o.customer_recommendations || '';
            const hasRec = Boolean(String(rawRec).trim());
            return `
                <tr class="hover:bg-amber-50/40 ${o.is_delayed || o.cook_acceptance_status === 'Rejected by Cook' ? 'bg-rose-50/40' : ''}">
                    <td class="p-3 font-mono font-bold"><button type="button" onclick="openFoodOrderDetailModal('${escapeHtml(oid)}')" class="hover:underline cursor-pointer">#${escapeHtml(String(oid).replace(/^order_/, ''))}</button></td>
                    <td class="p-3"><span class="font-bold">${escapeHtml(o.customer_name || 'Student')}</span><br><span class="text-[10px] text-[#5c5f60]">${escapeHtml(o.hostel_id)} · Rm ${escapeHtml(o.room_number || 'N/A')}</span></td>
                    <td class="p-3 max-w-[260px] space-y-1">
                        <p class="font-semibold whitespace-normal break-words">${itemsText}</p>
                        <p class="text-[10px] whitespace-normal break-words ${hasInstr ? 'text-amber-800 font-semibold' : 'text-slate-400 italic'}">📝 ${hasInstr ? escapeHtml(rawInstr) : 'No special instructions'}</p>
                        ${hasRec ? `<p class="text-[10px] whitespace-normal break-words text-sky-800 font-semibold">💬 ${escapeHtml(rawRec)}</p>` : ''}
                    </td>
                    <td class="p-3 font-bold">₹${Number(o.total_order_amount || o.total || 0).toFixed(0)}<br><span class="text-[10px] text-[#5c5f60]">⏱️ ${Number(o.prep_time_minutes) || 15}m</span></td>
                    <td class="p-3 font-semibold">${escapeHtml(o.cook_name || 'Pending Assignment')}</td>
                    <td class="p-3">${getFoodStatusBadgeHtml(st)}</td>
                    <td class="p-3 text-right">${getFoodValidActionsHtml(o, true)}</td>
                </tr>
            `;
        }).join('');
    } catch (e) {
        console.warn('[Dashboard Food Queue Error]:', e);
    }
}
window.loadDashboardFoodQueue = loadDashboardFoodQueue;

async function setCookAvailabilityAdmin(cookId, availability) {
    try {
        const res = await fetch(`/api/food/cooks/${encodeURIComponent(cookId)}/availability`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ availability })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update cook availability');
        showToast(`Cook status set to ${data.availability}`, 'success');
        await loadFoodDeptAdmin();
    } catch (e) {
        showToast(e.message, 'error');
    }
}
window.setCookAvailabilityAdmin = setCookAvailabilityAdmin;

function openCookOrdersModal(cookId) {
    const cook = (foodCooksCache || []).find(c => c.id === cookId);
    const modal = document.getElementById('modal-cook-orders');
    const body = document.getElementById('modal-cook-orders-body');
    const title = document.getElementById('modal-cook-orders-title');
    const sub = document.getElementById('modal-cook-orders-sub');
    if (!cook || !modal || !body) return;

    if (title) title.textContent = `👨‍🍳 ${cook.name} — Orders Breakdown`;
    if (sub) sub.textContent = `Authorized Hostels: ${(cook.assigned_hostels || []).join(', ') || 'None'} • Availability: ${cook.availability}`;

    const active = cook.active_orders_list || [];
    const comp = cook.completed_orders_list || [];

    body.innerHTML = `
        <div class="space-y-3">
            <h4 class="font-bold text-amber-900">Active Preparation Orders (${active.length})</h4>
            ${active.length === 0 ? '<p class="text-[#5c5f60] p-3 bg-gray-50 rounded-xl">No active orders currently assigned.</p>' : active.map(o => `
                <div class="p-3 rounded-xl border border-amber-200 bg-amber-50/40 flex items-center justify-between">
                    <div>
                        <span class="font-mono font-bold">#${escapeHtml(String(o.order_id).replace(/^order_/, ''))}</span>
                        <span class="ml-2 px-1.5 py-0.5 rounded bg-white border border-amber-200 text-[10px] font-bold">${escapeHtml(o.hostel_id)} Rm ${escapeHtml(o.room_number || '')}</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="font-bold">₹${o.total}</span>
                        ${getFoodStatusBadgeHtml(o.status)}
                    </div>
                </div>
            `).join('')}
        </div>
        <div class="space-y-3 pt-3 border-t border-[#DADCE0]">
            <h4 class="font-bold text-blue-900">Recent Completed Orders (${comp.length})</h4>
            ${comp.length === 0 ? '<p class="text-[#5c5f60] p-3 bg-gray-50 rounded-xl">No completed orders yet.</p>' : comp.map(o => `
                <div class="p-3 rounded-xl border border-[#DADCE0] bg-gray-50/60 flex items-center justify-between">
                    <div>
                        <span class="font-mono font-bold">#${escapeHtml(String(o.order_id).replace(/^order_/, ''))}</span>
                        <span class="ml-2 text-[10px] text-[#5c5f60]">${escapeHtml(o.hostel_id)}</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="font-bold text-emerald-700">₹${o.total}</span>
                        ${getFoodStatusBadgeHtml(o.status)}
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    modal.classList.remove('hidden');
}
window.openCookOrdersModal = openCookOrdersModal;

function closeCookOrdersModal() {
    document.getElementById('modal-cook-orders')?.classList.add('hidden');
}
window.closeCookOrdersModal = closeCookOrdersModal;

function renderFoodCooks(cooks) {
    const tbody = document.getElementById('food-cooks-tbody');
    if (!tbody) return;
    if (!cooks || cooks.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-[#5c5f60]">No kitchen cooks found. Add a cook using "Add New Cook".</td></tr>';
        return;
    }

    tbody.innerHTML = cooks.map(c => {
        const hostels = (Array.isArray(c.assigned_hostels) && c.assigned_hostels.length > 0)
            ? c.assigned_hostels
            : (c.assigned_hostel_id ? [c.assigned_hostel_id] : []);
        const hostelBadges = hostels.length > 0
            ? hostels.map(h => `<span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">${escapeHtml(h)}</span>`).join(' ')
            : '<span class="text-rose-600 text-[10px] font-bold">No Hostels Assigned</span>';

        const avail = c.availability || (c.is_on_duty ? 'Available' : 'Offline');
        const availCls = avail === 'Available'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
            : (avail === 'Busy' ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-300 bg-slate-100 text-slate-700');

        return `
            <tr class="hover:bg-slate-50/70 transition-colors">
                <td class="p-3.5">
                    <p class="font-bold text-[#181c1f]">👨‍🍳 ${escapeHtml(c.name)}</p>
                    <p class="text-[10px] text-[#5c5f60]">${escapeHtml(c.phone || c.email || '')}</p>
                </td>
                <td class="p-3.5"><div class="flex flex-wrap gap-1">${hostelBadges}</div></td>
                <td class="p-3.5">
                    <select onchange="setCookAvailabilityAdmin('${c.id}', this.value)"
                        class="border rounded-xl px-2.5 py-1 text-xs font-bold outline-none cursor-pointer ${availCls}">
                        <option value="Available" ${avail === 'Available' ? 'selected' : ''}>🟢 Available</option>
                        <option value="Busy" ${avail === 'Busy' ? 'selected' : ''}>🟠 Busy</option>
                        <option value="Offline" ${avail === 'Offline' ? 'selected' : ''}>⚪ Offline</option>
                    </select>
                </td>
                <td class="p-3.5">
                    <span class="font-bold text-amber-700">${c.active_orders || 0} Active</span>
                    <span class="text-[#5c5f60] mx-1">•</span>
                    <span class="font-bold text-emerald-700">${c.completed_today || 0} Done Today</span>
                </td>
                <td class="p-3.5">
                    <button type="button" onclick="openCookOrdersModal('${c.id}')"
                        class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold cursor-pointer">
                        View Orders (${(c.active_orders || 0) + (c.completed_orders || 0)})
                    </button>
                </td>
                <td class="p-3.5 text-right">
                    <button type="button" onclick="openStaffModal('${c.id}')"
                        class="px-2.5 py-1 rounded-lg border border-[#DADCE0] hover:bg-gray-100 text-xs font-semibold cursor-pointer">
                        Edit Cook
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}
window.renderFoodCooks = renderFoodCooks;

function onFoodRevenueRangeChange() {
    const sel = document.getElementById('food-rev-range-select')?.value || 'today';
    const customBox = document.getElementById('food-rev-custom-dates');
    if (customBox) customBox.classList.toggle('hidden', sel !== 'custom');
    if (sel !== 'custom') loadFoodRevenueDashboard();
}
window.onFoodRevenueRangeChange = onFoodRevenueRangeChange;

function renderFoodRevenueDashboard(data) {
    if (!data) return;
    const rev = data.revenue || {};
    const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
    const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

    setEl('rev-today-food', fmt(rev.today_food_revenue));
    setEl('rev-total-sales', fmt(rev.total_food_sales));
    setEl('rev-today-completed', String(rev.today_completed_orders || 0));
    setEl('rev-total-completed', String(rev.total_completed_orders || 0));
    setEl('rev-aov', fmt(rev.average_order_value));
    setEl('rev-items-sold', String(rev.total_food_items_sold || 0));
    setEl('rev-cancelled-orders', String(rev.cancelled_orders || 0));
    setEl('rev-refund-amount', fmt(rev.refund_amount));
    setEl('rev-net-revenue', fmt(rev.net_food_revenue));

    const hostelTbody = document.getElementById('food-rev-hostel-tbody');
    if (hostelTbody) {
        const list = data.hostel_breakdown || [];
        hostelTbody.innerHTML = list.length === 0
            ? '<tr><td colspan="6" class="p-6 text-center text-[#5c5f60]">No hostel revenue data in selected range.</td></tr>'
            : list.map(h => `
                <tr class="hover:bg-slate-50">
                    <td class="p-2.5 font-bold text-[#181c1f]">${escapeHtml(h.hostel_id)}</td>
                    <td class="p-2.5 text-center font-semibold">${h.completed_orders}</td>
                    <td class="p-2.5 text-center font-semibold">${h.items_sold}</td>
                    <td class="p-2.5 text-right font-semibold">${fmt(h.gross_sales)}</td>
                    <td class="p-2.5 text-right text-amber-800">${fmt(h.refunds)}</td>
                    <td class="p-2.5 text-right font-black text-emerald-700">${fmt(h.net_revenue)}</td>
                </tr>
            `).join('');
    }

    const cookTbody = document.getElementById('food-rev-cook-tbody');
    if (cookTbody) {
        const list = data.cook_performance || [];
        cookTbody.innerHTML = list.length === 0
            ? '<tr><td colspan="7" class="p-6 text-center text-[#5c5f60]">No cook performance records found.</td></tr>'
            : list.map(c => `
                <tr class="hover:bg-slate-50">
                    <td class="p-2.5"><span class="font-bold text-[#181c1f]">${escapeHtml(c.cook_name)}</span><span class="block text-[9px] text-[#5c5f60]">${escapeHtml(c.availability || '')}</span></td>
                    <td class="p-2.5 text-center font-semibold">${c.total_assigned_orders}</td>
                    <td class="p-2.5 text-center font-bold text-emerald-700">${c.completed_orders}</td>
                    <td class="p-2.5 text-center font-bold text-orange-600">${c.currently_cooking}</td>
                    <td class="p-2.5 text-center text-rose-700">${c.cancelled_orders}</td>
                    <td class="p-2.5 text-right font-black text-[#181c1f]">${fmt(c.completed_sales)}</td>
                    <td class="p-2.5 text-right font-semibold text-[#5c5f60]">${c.avg_prep_time_minutes || 0}m</td>
                </tr>
            `).join('');
    }
}

async function loadFoodRevenueDashboard() {
    try {
        const range = document.getElementById('food-rev-range-select')?.value || 'today';
        const hostel = document.getElementById('food-rev-hostel-filter')?.value || 'ALL';
        const start = document.getElementById('food-rev-start-date')?.value || '';
        const end = document.getElementById('food-rev-end-date')?.value || '';
        const params = new URLSearchParams({ range, hostel_id: hostel });
        if (range === 'custom' && start) params.set('start_date', start);
        if (range === 'custom' && end) params.set('end_date', end);

        const res = await fetch(`/api/food/revenue?${params.toString()}`, { headers: getAuthHeaders() });
        if (!res.ok) return;
        const data = await res.json();
        if (data.success) {
            renderFoodRevenueDashboard(data);
        }
    } catch (e) {
        console.warn('[Food Revenue Load Error]:', e);
    }
}
window.loadFoodRevenueDashboard = loadFoodRevenueDashboard;

async function loadFoodDeptAdmin() {
    try {
        const range = document.getElementById('food-rev-range-select')?.value || 'today';
        const revHostel = document.getElementById('food-rev-hostel-filter')?.value || 'ALL';
        const headers = getAuthHeaders();
        const reqStartedAt = Date.now();
        const cacheBust = `_t=${reqStartedAt}`;

        const [cfgRes, cooksRes, ordersRes, revRes] = await Promise.all([
            fetch(`/api/food/config?${cacheBust}`, { headers }),
            fetch(`/api/food/cooks?${cacheBust}`, { headers }),
            fetch(`/api/food/orders?${cacheBust}`, { headers }),
            fetch(`/api/food/revenue?range=${encodeURIComponent(range)}&hostel_id=${encodeURIComponent(revHostel)}&${cacheBust}`, { headers })
        ]);

        const cfgData = cfgRes.ok ? await cfgRes.json() : {};
        const cooksData = cooksRes.ok ? await cooksRes.json() : {};
        const ordersData = ordersRes.ok ? await ordersRes.json() : {};
        const revData = revRes.ok ? await revRes.json() : {};

        if (cfgData.success && cfgData.config) {
            const c = cfgData.config;
            const mEl = document.getElementById('food-config-method');
            const pEl = document.getElementById('food-config-prep-time');
            const bEl = document.getElementById('food-config-busy-threshold');
            if (mEl) mEl.value = c.assignment_method || 'least_loaded';
            if (pEl) pEl.value = c.default_prep_time_minutes || 15;
            if (bEl) bEl.value = c.busy_threshold || 3;
            if (typeof toggleSpecificCookSelect === 'function') toggleSpecificCookSelect();
            const sEl = document.getElementById('food-config-specific-cook');
            if (sEl && c.specific_cook_id) sEl.value = c.specific_cook_id;
        }

        if (cooksData.success && Array.isArray(cooksData.cooks)) {
            foodCooksCache = cooksData.cooks;
            renderFoodCooks(foodCooksCache);
            if (typeof populateSpecificCookDropdown === 'function') populateSpecificCookDropdown(foodCooksCache);
            const cookFilter = document.getElementById('food-orders-filter-cook');
            if (cookFilter) {
                const prev = cookFilter.value;
                cookFilter.innerHTML = '<option value="all">All Cooks</option><option value="unassigned">Pending Assignment</option>' +
                    foodCooksCache.map(c => `<option value="${c.id}">${escapeHtml(c.name)} (${escapeHtml(c.availability || 'Available')})</option>`).join('');
                cookFilter.value = prev || 'all';
            }
        }

        if (ordersData.success && Array.isArray(ordersData.orders) && reqStartedAt >= latestOrdersMutationAt && activeOrderMutationsCount === 0) {
            foodOrdersCache = ordersData.orders.filter(o => o && !isRecentlyDeletedOrder(o.order_id || o.id));
            renderFoodOrdersAdmin(foodOrdersCache);
            const pendingList = foodOrdersCache.filter(o => normalizeKitchenStatusClient(o.food_status || o.status) === 'Pending Assignment');
            const banner = document.getElementById('food-dept-pending-banner');
            const bannerText = document.getElementById('food-dept-pending-banner-text');
            if (banner) {
                banner.classList.toggle('hidden', pendingList.length === 0);
                if (bannerText && pendingList.length > 0) {
                    const rejectedCount = pendingList.filter(o => o.cook_acceptance_status === 'Rejected by Cook').length;
                    bannerText.textContent = rejectedCount > 0
                        ? `${rejectedCount} order(s) rejected by cook and ${pendingList.length} total awaiting cook assignment. Assign immediately!`
                        : 'No eligible cook was available when the order arrived. Please assign a cook or set a cook to Available.';
                }
            }
        }

        if (revData.success) {
            const k = revData.kpis || {};
            const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
            setEl('stat-food-pending', String(k.pending_orders || 0));
            setEl('stat-food-assigned', String(k.assigned_orders || 0));
            setEl('stat-food-active-kitchen', String(k.active_in_kitchen || 0));
            setEl('stat-food-active-prep', String(k.cooking_right_now || 0));
            setEl('stat-food-ready-count', String(k.ready_for_pickup || 0));
            setEl('stat-food-ready-comp', String(k.completed_today || 0));
            setEl('stat-food-cooks-duty', String(k.available_cooks || 0));
            setEl('stat-food-today-revenue', `₹${Math.round(k.today_kitchen_revenue || 0).toLocaleString('en-IN')}`);
            renderFoodRevenueDashboard(revData);
        }

        await fetchFoodDeptProducts();
    } catch (e) {
        console.warn('[Load Food Dept Admin Error]:', e);
    }
}
window.loadFoodDeptAdmin = loadFoodDeptAdmin;

window.saveFoodConfig = async function (e) {
    if (e) e.preventDefault();
    try {
        const assignment_method = document.getElementById('food-config-method')?.value || 'least_loaded';
        const specific_cook_id = document.getElementById('food-config-specific-cook')?.value || null;
        const default_prep_time_minutes = parseInt(document.getElementById('food-config-prep-time')?.value || '15', 10) || 15;
        const busy_threshold = parseInt(document.getElementById('food-config-busy-threshold')?.value || '3', 10) || 3;

        const res = await fetch('/api/food/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ assignment_method, specific_cook_id, default_prep_time_minutes, busy_threshold })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save config');
        showToast('Food assignment rules saved to database!', 'success');
    } catch (err) {
        showToast(err.message, 'error');
    }
};

function openReassignFoodModal(orderId, currentCookId) {
    const order = (foodOrdersCache || []).find(o => (o.order_id || o.id) === orderId);
    const idInput = document.getElementById('reassign-order-id');
    const lbl = document.getElementById('reassign-order-label');
    const sel = document.getElementById('reassign-cook-select');
    const modal = document.getElementById('modal-reassign-food-order');
    if (!modal || !sel) return;

    if (idInput) idInput.value = orderId;
    if (lbl) lbl.textContent = `#${String(orderId).replace(/^order_/, '')} • ${order?.hostel_id || ''} (${order?.customer_name || 'Student'})`;

    const orderHostel = order?.hostel_id ? String(order.hostel_id).toUpperCase().replace(/[^A-Z0-9]/g, '') : null;
    const eligibleCooks = (foodCooksCache || []).filter(c => {
        if (!orderHostel) return true;
        const ch = (c.assigned_hostels || []).map(x => String(x).toUpperCase().replace(/[^A-Z0-9]/g, ''));
        return ch.includes(orderHostel);
    });

    sel.innerHTML = '<option value="">Select an eligible cook...</option>' + eligibleCooks.map(c => {
        const disabledAttr = c.availability === 'Offline' ? 'disabled' : '';
        const selectedAttr = c.id === currentCookId ? 'selected' : '';
        return `<option value="${c.id}" ${disabledAttr} ${selectedAttr}>👨‍🍳 ${escapeHtml(c.name)} (${escapeHtml(c.availability || 'Available')} · ${c.active_orders || 0} active)</option>`;
    }).join('');
    modal.classList.remove('hidden');
}
window.openReassignFoodModal = openReassignFoodModal;

window.submitReassignFoodOrder = async function (e) {
    if (e) e.preventDefault();
    const orderId = document.getElementById('reassign-order-id')?.value;
    const cookId = document.getElementById('reassign-cook-select')?.value;
    const reason = document.getElementById('reassign-reason-input')?.value || '';
    if (!orderId || !cookId) {
        showToast('Please select an authorized cook.', 'error');
        return;
    }
    try {
        const res = await fetch(`/api/food/orders/${encodeURIComponent(orderId)}/reassign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ cook_id: cookId, reason })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Assignment failed');
        document.getElementById('modal-reassign-food-order')?.classList.add('hidden');
        showToast(data.message || 'Cook assigned!', 'success');
        await Promise.all([loadFoodDeptAdmin(), loadDashboardFoodQueue()]);
    } catch (err) {
        showToast(err.message, 'error');
    }
};


async function terminateAllAdminSessions() {
    if (!confirm('⚠️ FORCE LOGOUT: Are you sure you want to terminate ALL active admin sessions across all devices?\n\nAll logged-in staff members and managers will be immediately signed out and required to re-enter their passwords.')) {
        return;
    }

    try {
        const res = await fetchWithTimeout('/api/admin/terminate-all-sessions', {
            method: 'POST',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
            if (data.new_token) {
                adminToken = data.new_token;
                localStorage.setItem('lpuquick_admin_token', adminToken);
                sessionStorage.setItem('lpuquick_admin_token', adminToken);
            }
            showToast('✅ All administrator sessions have been successfully terminated!', 'success');
        } else {
            alert('Failed to terminate sessions: ' + (data.error || 'Unknown error'));
        }
    } catch (err) {
        alert('Network error terminating sessions: ' + err.message);
    }
}
window.terminateAllAdminSessions = terminateAllAdminSessions;


// ============================================================
// AUDIT LOGS & IP SECURITY LOGIC
// ============================================================
let _cachedAuditLogs = [];
let _cachedBlockedIps = [];

async function loadAuditLogs() {
    const tbody = document.getElementById('audit-logs-table-body');
    const totalStat = document.getElementById('audit-stat-total');
    if (!tbody) return;

    try {
        const res = await fetchWithTimeout('/api/admin/audit-logs?limit=250', {
            headers: getAuthHeaders()
        }, 12000);

        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data.success && Array.isArray(data.logs)) {
            _cachedAuditLogs = data.logs;
            if (totalStat) totalStat.textContent = String(data.count || data.logs.length);
            renderAuditLogsTable(_cachedAuditLogs);
        }
    } catch (err) {
        console.warn('[loadAuditLogs Error]:', err);
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-rose-500 font-bold">Failed to load live audit trail. ' + (err.message || '') + '</td></tr>';
        }
    }
}
window.loadAuditLogs = loadAuditLogs;

function renderAuditLogsTable(logs) {
    const tbody = document.getElementById('audit-logs-table-body');
    if (!tbody) return;

    if (!logs || logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-slate-400 font-medium">No audit events found matching criteria.</td></tr>';
        return;
    }

    const actionColors = {
        'HOSTEL_CLOSED': 'bg-rose-100 text-rose-800 border-rose-300',
        'HOSTEL_OPENED': 'bg-emerald-100 text-emerald-800 border-emerald-300',
        'HOSTEL': 'bg-amber-100 text-amber-800 border-amber-300',
        'PRODUCT': 'bg-emerald-100 text-emerald-800 border-emerald-300',
        'STOCK': 'bg-amber-100 text-amber-800 border-amber-300',
        'ORDER': 'bg-blue-100 text-blue-800 border-blue-300',
        'LOGIN': 'bg-purple-100 text-purple-800 border-purple-300',
        'IP': 'bg-rose-100 text-rose-800 border-rose-300',
        'TERMINATE': 'bg-red-100 text-red-800 border-red-300',
        'LOCK': 'bg-orange-100 text-orange-800 border-orange-300',
        'STAFF': 'bg-indigo-100 text-indigo-800 border-indigo-300',
        'PAGE_VIEW': 'bg-slate-100 text-slate-700 border-slate-300'
    };

    function getActionClass(action) {
        const act = (action || '').toUpperCase();
        for (const [key, cls] of Object.entries(actionColors)) {
            if (act.includes(key)) return cls;
        }
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }

    tbody.innerHTML = logs.map(l => {
        const timeStr = l.created_at ? new Date(l.created_at).toLocaleString('en-IN', {
            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'
        }) : 'Recent';

        const meta = l.metadata || {};
        const ip = meta.ip || 'N/A';
        const adminName = meta.admin_name || l.admin_id || 'Admin';
        const adminEmail = meta.admin_email ? '(' + meta.admin_email + ')' : '';
        const badgeClass = getActionClass(l.action);
        const reason = l.reason || l.action || 'Administrative action';

        const targetHostel = meta.target_hostel || meta.hostel_id || (l.action && l.action.includes('HOSTEL') ? (reason.match(/hostel[:\s]+([A-Za-z0-9\-_]+)/i)?.[1] || null) : null);
        const isClosedHostel = l.action === 'HOSTEL_CLOSED' || reason.toLowerCase().includes('closed hostel');
        const isOpenedHostel = l.action === 'HOSTEL_OPENED' || reason.toLowerCase().includes('opened hostel');

        const hostelBadge = targetHostel ? `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black ${isClosedHostel ? 'bg-rose-50 text-rose-700 border border-rose-200' : (isOpenedHostel ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200')} shrink-0">
                <span class="material-symbols-outlined text-[11px]">${isClosedHostel ? 'lock' : (isOpenedHostel ? 'lock_open' : 'domain')}</span>
                <span>Hostel: ${escapeHtml(targetHostel)}</span>
            </span>
        ` : '';

        const blockButton = (ip && ip !== 'N/A' && ip !== '127.0.0.1' && ip !== 'localhost') ? `
            <button onclick="openIpBlockModal('${ip}')" class="px-2.5 py-1 text-[10px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg flex items-center gap-1 transition-all cursor-pointer ml-auto" title="Block IP ${ip}">
                <span class="material-symbols-outlined text-[13px]">block</span>
                <span>Block IP</span>
            </button>
        ` : `
            <span class="text-[10px] text-slate-400 font-bold ml-auto">Local / Direct</span>
        `;

        return `
            <tr class="hover:bg-slate-50/70 transition-colors">
                <td class="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">${timeStr}</td>
                <td class="py-3 px-4">
                    <div class="flex items-center gap-2">
                        <div class="w-6 h-6 rounded-full bg-slate-200 text-slate-700 text-[10px] font-black flex items-center justify-center shrink-0">
                            ${adminName.charAt(0).toUpperCase()}
                        </div>
                        <div class="min-w-0">
                            <span class="font-bold text-[#181c1f] block truncate">${escapeHtml(adminName)}</span>
                            <span class="text-[10px] text-slate-400 block truncate">${escapeHtml(adminEmail)}</span>
                        </div>
                    </div>
                </td>
                <td class="py-3 px-4">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${badgeClass} whitespace-nowrap inline-flex items-center gap-1">
                        ${isClosedHostel ? '<span class="material-symbols-outlined text-[12px]">lock</span>' : (isOpenedHostel ? '<span class="material-symbols-outlined text-[12px]">lock_open</span>' : '')}
                        ${escapeHtml(l.action || 'ACTION')}
                    </span>
                </td>
                <td class="py-3 px-4 text-[#181c1f] max-w-sm">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        ${hostelBadge}
                        <span class="font-semibold text-xs text-[#181c1f] break-all">${escapeHtml(reason)}</span>
                    </div>
                </td>
                <td class="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
                    ${escapeHtml(ip)}
                </td>
                <td class="py-3 px-4 text-right whitespace-nowrap">
                    ${blockButton}
                </td>
            </tr>
        `;
    }).join('');
}

function filterAuditLogs() {
    const search = (document.getElementById('audit-log-search')?.value || '').toLowerCase().trim();
    const filter = (document.getElementById('audit-action-filter')?.value || 'ALL').toUpperCase();

    let filtered = _cachedAuditLogs;
    if (filter !== 'ALL') {
        filtered = filtered.filter(l => (l.action || '').toUpperCase().includes(filter));
    }
    if (search) {
        filtered = filtered.filter(l => {
            const act = (l.action || '').toLowerCase();
            const reason = (l.reason || '').toLowerCase();
            const admin = (l.admin_id || '').toLowerCase();
            const metaStr = l.metadata ? JSON.stringify(l.metadata).toLowerCase() : '';
            return act.includes(search) || reason.includes(search) || admin.includes(search) || metaStr.includes(search);
        });
    }
    renderAuditLogsTable(filtered);
}
window.filterAuditLogs = filterAuditLogs;

async function loadBlockedIps() {
    const tbody = document.getElementById('blocked-ips-table-body');
    const badge = document.getElementById('blocked-ips-badge');
    const statBlocked = document.getElementById('audit-stat-blocked-ips');
    if (!tbody) return;

    try {
        const res = await fetchWithTimeout('/api/admin/ip-blocks', {
            headers: getAuthHeaders()
        }, 8000);

        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data.success && Array.isArray(data.blocked_ips)) {
            _cachedBlockedIps = data.blocked_ips;
            const count = data.count || data.blocked_ips.length;
            if (badge) badge.textContent = count + ' IPs';
            if (statBlocked) statStatBlocked(count);
            renderBlockedIpsTable(_cachedBlockedIps);
        }
    } catch (err) {
        console.warn('[loadBlockedIps Error]:', err);
    }
}
window.loadBlockedIps = loadBlockedIps;

function statStatBlocked(count) {
    const el = document.getElementById('audit-stat-blocked-ips');
    if (el) el.textContent = String(count);
}

function renderBlockedIpsTable(ips) {
    const tbody = document.getElementById('blocked-ips-table-body');
    if (!tbody) return;

    if (!ips || ips.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400 font-medium">No IPs currently blocked. All campus network access open.</td></tr>';
        return;
    }

    tbody.innerHTML = ips.map(entry => {
        const dateStr = entry.blocked_at ? new Date(entry.blocked_at).toLocaleString('en-IN', {
            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
        }) : 'Recent';

        const customMsg = entry.message ? `"${escapeHtml(entry.message)}"` : '<span class="italic text-slate-400">(Blank empty screen)</span>';

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="py-3 px-4 font-mono font-bold text-rose-600">${escapeHtml(entry.ip)}</td>
                <td class="py-3 px-4 text-slate-500 whitespace-nowrap text-[11px]">${dateStr}</td>
                <td class="py-3 px-4 font-medium text-slate-700">${escapeHtml(entry.reason || 'Manual block')}</td>
                <td class="py-3 px-4 text-slate-600 font-mono text-[11px]">${customMsg}</td>
                <td class="py-3 px-4 text-slate-500">${escapeHtml(entry.blocked_by || 'Admin')}</td>
                <td class="py-3 px-4 text-right">
                    <button onclick="unblockIpAddress('${entry.ip}')" class="px-3 py-1 text-xs font-black bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-lg transition-all cursor-pointer">
                        Unblock
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

function openIpBlockModal(targetIp = '') {
    const modal = document.getElementById('modal-block-ip');
    const input = document.getElementById('block-ip-input');
    const reason = document.getElementById('block-ip-reason');
    const message = document.getElementById('block-ip-message');
    if (!modal) return;

    if (input) input.value = targetIp || '';
    if (reason) reason.value = '';
    if (message) message.value = '';

    modal.classList.remove('hidden');
    if (input) input.focus();
}
window.openIpBlockModal = openIpBlockModal;

function closeIpBlockModal() {
    const modal = document.getElementById('modal-block-ip');
    if (modal) modal.classList.add('hidden');
}
window.closeIpBlockModal = closeIpBlockModal;

async function handleBlockIpSubmit(event) {
    if (event) event.preventDefault();
    const input = document.getElementById('block-ip-input');
    const reason = document.getElementById('block-ip-reason');
    const message = document.getElementById('block-ip-message');
    const submitBtn = document.getElementById('block-ip-submit-btn');

    const ip = (input?.value || '').trim();
    if (!ip) {
        showToast('Please enter a valid IP address to block', 'warning');
        return;
    }

    try {
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Blocking...';
        }

        const res = await fetchWithTimeout('/api/admin/ip-block', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                ip,
                reason: (reason?.value || '').trim() || 'Blocked by administrator',
                message: (message?.value || '').trim()
            })
        }, 10000);

        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Failed to block IP');
        }

        showToast(`IP ${ip} has been blocked successfully!`, 'success');
        closeIpBlockModal();
        await loadBlockedIps();
        await loadAuditLogs();
    } catch (err) {
        showToast('IP Block Error: ' + err.message, 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span class="material-symbols-outlined text-sm">block</span><span>Confirm Block IP</span>';
        }
    }
}
window.handleBlockIpSubmit = handleBlockIpSubmit;

async function unblockIpAddress(ip) {
    if (!ip) return;
    if (!confirm(`Are you sure you want to UNBLOCK IP ${ip}?`)) return;

    try {
        const res = await fetchWithTimeout(`/api/admin/ip-block/${encodeURIComponent(ip)}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        }, 8000);

        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Failed to unblock IP');
        }

        showToast(`IP ${ip} unblocked successfully!`, 'success');
        await loadBlockedIps();
        await loadAuditLogs();
    } catch (err) {
        showToast('Unblock Error: ' + err.message, 'error');
    }
}
window.unblockIpAddress = unblockIpAddress;


// ============================================================
// SELECTED HOSTEL OVERVIEW CONTROLLER (360° INTELLIGENCE)
// ============================================================
let _selectedHostelIds = ['ALL'];
let _hostelOverviewRange = 'all';
let _isMultiHostelMode = false;
let _cachedHostelOverview = null;

function populateHostelOverviewSelectors() {
    const select = document.getElementById('ho-hostel-select');
    const multiContainer = document.getElementById('ho-multi-checkboxes-container');
    const hostels = (typeof hostelsCache !== 'undefined' && Array.isArray(hostelsCache) && hostelsCache.length > 0)
        ? hostelsCache
        : [];

    if (select && select.children.length <= 1 && hostels.length > 0) {
        select.innerHTML = '<option value="ALL">🏢 All Hostels (All-Campus Aggregate)</option>' +
            hostels.map(h => `<option value="${h.id}">${escapeHtml(h.name || h.id)} (${h.id})</option>`).join('');
        if (_selectedHostelIds.length === 1 && _selectedHostelIds[0] !== 'ALL') {
            select.value = _selectedHostelIds[0];
        }
    }

    if (multiContainer && multiContainer.children.length === 0 && hostels.length > 0) {
        multiContainer.innerHTML = hostels.map(h => {
            const isChecked = _selectedHostelIds.includes(h.id);
            return `
                <label class="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${isChecked ? 'bg-blue-50 text-[#0066cc] border-blue-300' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}">
                    <input type="checkbox" value="${h.id}" ${isChecked ? 'checked' : ''} onchange="onMultiHostelCheckboxChange(this)" class="rounded text-[#0066cc] focus:ring-0 cursor-pointer">
                    <span>${escapeHtml(h.id)}</span>
                </label>
            `;
        }).join('');
    }
}
window.populateHostelOverviewSelectors = populateHostelOverviewSelectors;

async function loadHostelOverview(forceRefresh = false) {
    if (!isPlatformOwner()) {
        showToast('Access restricted: Selected Hostel Overview is restricted to Platform Owner', 'error');
        switchView('dashboard');
        return;
    }

    const lockedCard = document.getElementById('ho-locked-card');
    const contentContainer = document.getElementById('ho-content-container');
    const pinBtn = document.getElementById('ho-btn-pin-toggle');
    const pinIcon = document.getElementById('ho-pin-icon');
    const pinText = document.getElementById('ho-pin-text');
    const refreshIcon = document.getElementById('ho-refresh-icon');

    // Update PIN status button display
    if (financialToken) {
        if (pinBtn) pinBtn.className = 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-full px-3.5 py-1.5 text-xs font-bold text-emerald-800 flex items-center gap-1.5 transition-all shadow-xs cursor-pointer';
        if (pinIcon) pinIcon.textContent = 'lock_open';
        if (pinText) pinText.textContent = 'PIN Unlocked';
    } else {
        if (pinBtn) pinBtn.className = 'bg-[#f1f4f7] hover:bg-[#e0e3e6] border border-[#DADCE0] rounded-full px-3.5 py-1.5 text-xs font-bold text-[#3c4043] flex items-center gap-1.5 transition-all shadow-xs cursor-pointer';
        if (pinIcon) pinIcon.textContent = 'lock';
        if (pinText) pinText.textContent = 'PIN Locked';
        if (lockedCard) lockedCard.classList.remove('hidden');
        if (contentContainer) contentContainer.classList.add('hidden');
        const input = document.getElementById('input-ho-pin');
        if (input) setTimeout(() => input.focus(), 150);
        return;
    }

    if (refreshIcon) refreshIcon.classList.add('animate-spin');

    try {
        if (typeof loadHostels === 'function' && (!hostelsCache || hostelsCache.length === 0)) {
            await loadHostels();
        }
        populateHostelOverviewSelectors();

        const hostelParam = _isMultiHostelMode 
            ? (_selectedHostelIds.length > 0 ? _selectedHostelIds.join(',') : 'ALL') 
            : (_selectedHostelIds[0] || 'ALL');

        const params = new URLSearchParams({
            hostel_id: hostelParam,
            range: _hostelOverviewRange
        });

        if (_hostelOverviewRange === 'custom') {
            const start = document.getElementById('ho-start-date')?.value;
            const end = document.getElementById('ho-end-date')?.value;
            if (start) params.append('start_date', start);
            if (end) params.append('end_date', end);
        }
        if (forceRefresh) params.append('_t', Date.now());

        const res = await fetchWithTimeout(`/api/admin/hostel-overview?${params.toString()}`, {
            headers: {
                ...getAuthHeaders(),
                ...(financialToken ? { 'X-Financial-Token': financialToken } : {})
            }
        });
        const data = await res.json();

        if (data.locked) {
            // Token expired or invalid
            financialToken = null;
            try { sessionStorage.removeItem('lpuquick_financial_token'); } catch (e) {}
            if (lockedCard) lockedCard.classList.remove('hidden');
            if (contentContainer) contentContainer.classList.add('hidden');
            if (pinIcon) pinIcon.textContent = 'lock';
            if (pinText) pinText.textContent = 'PIN Locked';
            showToast(data.message || 'Hostel Overview is locked. Please enter your Financial PIN.', 'warning');
            return;
        }

        if (data.success && data.summary) {
            _cachedHostelOverview = data;
            if (lockedCard) lockedCard.classList.add('hidden');
            if (contentContainer) contentContainer.classList.remove('hidden');
            renderHostelOverviewUI(data);
        } else {
            showToast(data.error || 'Failed to load hostel overview', 'error');
        }
    } catch (err) {
        console.error('[loadHostelOverview Error]:', err);
        showToast('Error loading hostel overview: ' + err.message, 'error');
    } finally {
        if (refreshIcon) refreshIcon.classList.remove('animate-spin');
    }
}
window.loadHostelOverview = loadHostelOverview;

function renderHostelOverviewUI(data) {
    if (!data || !data.summary) return;
    const s = data.summary;
    const isAll = data.is_all_hostels;
    const selectedHostels = data.selected_hostels || [];

    // 1. Update Header & Summary Banner
    const labelEl = document.getElementById('ho-active-hostel-label');
    const bannerTitle = document.getElementById('ho-banner-title');
    const bannerSubtitle = document.getElementById('ho-banner-subtitle');
    const bannerLockBadge = document.getElementById('ho-banner-lock-badge');

    if (isAll) {
        if (labelEl) labelEl.textContent = 'All Campus Hostels';
        if (bannerTitle) bannerTitle.textContent = 'All Campus Hostels (Consolidated Dark Stores)';
        if (bannerSubtitle) bannerSubtitle.textContent = `Aggregating operational intelligence across all ${data.summary.hostels_breakdown?.length || 14} campus dark stores`;
        if (bannerLockBadge) {
            bannerLockBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-[#0066cc] border border-blue-300';
            bannerLockBadge.textContent = 'MULTI-STORE ACTIVE';
        }
    } else if (selectedHostels.length === 1) {
        const hId = selectedHostels[0];
        const hDetail = s.hostel_details?.find(h => h.id === hId);
        const name = hDetail?.name || hId;
        if (labelEl) labelEl.textContent = hId;
        if (bannerTitle) bannerTitle.textContent = `${name} (${hId})`;
        if (bannerSubtitle) bannerSubtitle.textContent = `Dedicated 360° analytics and kitchen management for ${name}`;
        if (bannerLockBadge) {
            const isLocked = hDetail?.is_locked;
            bannerLockBadge.className = isLocked 
                ? 'px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300'
                : 'px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300';
            bannerLockBadge.textContent = isLocked ? 'STORE LOCKED / CLOSED' : 'STORE OPEN (ACCEPTING ORDERS)';
        }
    } else {
        if (labelEl) labelEl.textContent = `${selectedHostels.length} Hostels`;
        if (bannerTitle) bannerTitle.textContent = `Combined Overview (${selectedHostels.join(', ')})`;
        if (bannerSubtitle) bannerSubtitle.textContent = `Multi-hostel aggregate for: ${selectedHostels.join(', ')}`;
        if (bannerLockBadge) {
            bannerLockBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-300';
            bannerLockBadge.textContent = `${selectedHostels.length} STORES COMBINED`;
        }
    }

    // 2. Executive KPI Cards
    const revEl = document.getElementById('ho-kpi-revenue');
    if (revEl) revEl.textContent = s.formatted_revenue || '₹0';
    const subtotalEl = document.getElementById('ho-kpi-subtotal');
    if (subtotalEl) subtotalEl.textContent = `₹${Math.round(s.subtotal || 0).toLocaleString('en-IN')}`;

    const profitEl = document.getElementById('ho-kpi-profit');
    if (profitEl) profitEl.textContent = s.formatted_profit || '₹0';
    const marginEl = document.getElementById('ho-kpi-margin');
    if (marginEl) marginEl.textContent = `${s.profit_margin_pct || 0}%`;

    const ordersEl = document.getElementById('ho-kpi-orders');
    if (ordersEl) ordersEl.textContent = String(s.total_orders || 0);
    const deliveredEl = document.getElementById('ho-kpi-delivered');
    if (deliveredEl) deliveredEl.textContent = `${s.delivered_orders || 0} Delivered`;
    const successRateEl = document.getElementById('ho-kpi-success-rate');
    if (successRateEl) successRateEl.textContent = `${s.delivery_success_rate || 0}%`;
    const activeCancelledEl = document.getElementById('ho-kpi-active-cancelled');
    if (activeCancelledEl) activeCancelledEl.textContent = `${s.active_orders || 0} active • ${s.cancelled_orders || 0} cancelled`;

    const aovEl = document.getElementById('ho-kpi-aov');
    if (aovEl) aovEl.textContent = s.formatted_aov || '₹0';
    const repeatRateEl = document.getElementById('ho-kpi-repeat-rate');
    if (repeatRateEl) repeatRateEl.textContent = `${s.customers?.repeat_rate_pct || 0}%`;
    const uniqueCustEl = document.getElementById('ho-kpi-unique-customers');
    if (uniqueCustEl) uniqueCustEl.textContent = `${s.customers?.unique_customers_count || 0} unique students`;

    const foodRevEl = document.getElementById('ho-kpi-food-revenue');
    if (foodRevEl) foodRevEl.textContent = s.food?.formatted_revenue || '₹0';
    const foodOrdersEl = document.getElementById('ho-kpi-food-orders');
    if (foodOrdersEl) foodOrdersEl.textContent = `${s.food?.orders_count || 0} Orders`;
    const foodShareEl = document.getElementById('ho-kpi-food-share');
    if (foodShareEl) foodShareEl.textContent = `${s.food?.pct_of_total_revenue || 0}% sales`;

    const instockEl = document.getElementById('ho-kpi-instock');
    if (instockEl) instockEl.textContent = `${s.inventory?.in_stock_count || 0} In Stock`;
    const lowstockEl = document.getElementById('ho-kpi-lowstock');
    if (lowstockEl) lowstockEl.textContent = `${s.inventory?.low_stock_count || 0} Low`;
    const outstockEl = document.getElementById('ho-kpi-outstock');
    if (outstockEl) outstockEl.textContent = `${s.inventory?.out_of_stock_count || 0} Out`;
    const totalSkusEl = document.getElementById('ho-kpi-total-skus');
    if (totalSkusEl) totalSkusEl.textContent = `${s.inventory?.total_products || 0} Total Dark Store SKUs`;

    // 3. Food Department & Kitchen Breakdown
    const foodPct = s.food?.pct_of_total_revenue || 0;
    const groceryPct = Math.max(0, 100 - foodPct);
    const splitLabel = document.getElementById('ho-food-split-label');
    if (splitLabel) splitLabel.textContent = `${foodPct}% Cooked Food (₹${Math.round(s.food?.revenue || 0).toLocaleString('en-IN')}) • ${groceryPct}% Supermarket`;
    const foodBar = document.getElementById('ho-food-split-bar');
    if (foodBar) foodBar.style.width = `${foodPct}%`;
    const groceryBar = document.getElementById('ho-grocery-split-bar');
    if (groceryBar) groceryBar.style.width = `${groceryPct}%`;

    // Top Food Table
    const topFoodBody = document.getElementById('ho-top-food-table-body');
    if (topFoodBody) {
        const topFood = s.food?.top_items || [];
        if (topFood.length === 0) {
            topFoodBody.innerHTML = '<tr><td colspan="4" class="py-6 text-center text-slate-400">No cooked food orders recorded for this period.</td></tr>';
        } else {
            topFoodBody.innerHTML = topFood.map(item => `
                <tr class="hover:bg-slate-50 transition-colors">
                    <td class="py-2.5 flex items-center gap-2">
                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300">Cooked</span>
                        <span class="font-bold text-[#181c1f] truncate">${escapeHtml(item.name)}</span>
                    </td>
                    <td class="py-2.5 text-center font-bold text-[#181c1f]">${item.quantity}</td>
                    <td class="py-2.5 text-right font-mono text-slate-500">₹${item.price}</td>
                    <td class="py-2.5 text-right font-bold text-amber-700">₹${Math.round(item.revenue).toLocaleString('en-IN')}</td>
                </tr>
            `).join('');
        }
    }

    // Cooks List
    const cooksList = document.getElementById('ho-cooks-list');
    if (cooksList) {
        const cooks = s.food?.assigned_cooks || [];
        if (cooks.length === 0) {
            cooksList.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">No cooks currently assigned to this hostel.</p>';
        } else {
            cooksList.innerHTML = cooks.map(c => `
                <div class="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100">
                    <div class="flex items-center gap-2 min-w-0">
                        <div class="w-6 h-6 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                            🍳
                        </div>
                        <div class="min-w-0">
                            <span class="font-bold text-xs text-[#181c1f] block truncate">${escapeHtml(c.name)}</span>
                            <span class="text-[10px] text-slate-400 block truncate">${escapeHtml(c.phone || c.email)}</span>
                        </div>
                    </div>
                    <span class="text-[10px] font-black px-2 py-0.5 rounded-full ${c.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">
                        ${c.status}
                    </span>
                </div>
            `).join('');
        }
    }

    // 4. Critical Stock Alerts Table
    const critStockBody = document.getElementById('ho-critical-stock-table-body');
    if (critStockBody) {
        const critItems = s.inventory?.critical_items || [];
        if (critItems.length === 0) {
            critStockBody.innerHTML = '<tr><td colspan="4" class="py-6 text-center text-emerald-600 font-bold">✓ All dark store items have healthy stock levels!</td></tr>';
        } else {
            critStockBody.innerHTML = critItems.map(item => `
                <tr class="hover:bg-slate-50 transition-colors">
                    <td class="py-2 flex items-center gap-1.5">
                        ${item.is_food ? '<span class="text-xs">🍳</span>' : '<span class="text-xs text-slate-400">📦</span>'}
                        <span class="font-semibold text-xs text-[#181c1f] truncate">${escapeHtml(item.name)}</span>
                    </td>
                    <td class="py-2 text-center text-[10px] font-bold text-slate-500">${escapeHtml(item.hostel_id)}</td>
                    <td class="py-2 text-center">
                        <span class="px-2 py-0.5 rounded-md text-[10px] font-black ${item.stock === 0 ? 'bg-rose-100 text-rose-800 border border-rose-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}">
                            ${item.stock === 0 ? 'OUT OF STOCK' : `Only ${item.stock} left`}
                        </span>
                    </td>
                    <td class="py-2 text-right font-bold text-[#181c1f]">₹${item.price}</td>
                </tr>
            `).join('');
        }
    }

    // 5. Top Ordering Rooms
    const roomsList = document.getElementById('ho-top-rooms-list');
    if (roomsList) {
        const topRooms = s.customers?.top_rooms || [];
        if (topRooms.length === 0) {
            roomsList.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">No room orders recorded yet.</p>';
        } else {
            const maxCount = topRooms[0]?.count || 1;
            roomsList.innerHTML = topRooms.map((r, idx) => {
                const pct = Math.round((r.count / maxCount) * 100);
                return `
                    <div class="flex items-center gap-2 text-xs">
                        <span class="w-6 text-[11px] font-bold text-slate-400">#${idx + 1}</span>
                        <span class="w-24 font-bold text-[#181c1f] truncate">Room ${escapeHtml(r.room)}</span>
                        <div class="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div class="bg-purple-600 h-full rounded-full" style="width: ${pct}%"></div>
                        </div>
                        <span class="font-black text-purple-700 w-12 text-right">${r.count} ord</span>
                    </div>
                `;
            }).join('');
        }
    }

    // 6. Multi-Hostel Comparison Table
    const compBody = document.getElementById('ho-comparison-table-body');
    if (compBody) {
        const breakdown = s.hostels_breakdown || [];
        if (breakdown.length === 0) {
            compBody.innerHTML = '<tr><td colspan="9" class="py-6 text-center text-slate-400">No hostel comparison data available.</td></tr>';
        } else {
            compBody.innerHTML = breakdown.map(h => {
                const isSelected = selectedHostels.includes(h.id);
                return `
                    <tr class="hover:bg-slate-50 transition-colors ${isSelected ? 'bg-blue-50/40 font-semibold' : ''}">
                        <td class="py-2.5 px-3">
                            <div class="flex items-center gap-1.5">
                                <span class="font-bold text-xs text-[#181c1f]">${escapeHtml(h.name || h.id)}</span>
                                <span class="text-[10px] text-slate-400 font-mono">(${escapeHtml(h.id)})</span>
                            </div>
                        </td>
                        <td class="py-2.5 px-3 text-center">
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${h.is_locked ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}">
                                ${h.is_locked ? 'Locked' : 'Open'}
                            </span>
                        </td>
                        <td class="py-2.5 px-3 text-center font-bold text-[#181c1f]">${h.total_orders}</td>
                        <td class="py-2.5 px-3 text-center text-emerald-700 font-bold">${h.delivered_orders}</td>
                        <td class="py-2.5 px-3 text-right font-black text-[#181c1f]">${h.formatted_revenue}</td>
                        <td class="py-2.5 px-3 text-right font-bold text-emerald-700">${h.formatted_profit}</td>
                        <td class="py-2.5 px-3 text-center font-bold text-amber-600">${h.food_orders}</td>
                        <td class="py-2.5 px-3 text-right font-bold text-amber-700">${h.formatted_food_revenue}</td>
                        <td class="py-2.5 px-3 text-center">
                            <button onclick="drillDownToSingleHostel('${h.id}')" class="px-2 py-0.5 text-[10px] font-bold text-[#0066cc] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-all cursor-pointer">
                                View
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');
        }
    }
}
window.renderHostelOverviewUI = renderHostelOverviewUI;

function onHostelOverviewSelectorChange(val) {
    _selectedHostelIds = [val];
    loadHostelOverview();
}
window.onHostelOverviewSelectorChange = onHostelOverviewSelectorChange;

function setHostelOverviewRange(range) {
    _hostelOverviewRange = range;
    document.querySelectorAll('.ho-pill-btn').forEach(btn => {
        const isCurrent = btn.dataset.hoRange === range;
        btn.classList.toggle('active', isCurrent);
        btn.classList.toggle('bg-[#0066cc]', isCurrent);
        btn.classList.toggle('text-white', isCurrent);
        btn.classList.toggle('border-[#0066cc]', isCurrent);
        btn.classList.toggle('bg-[#f1f4f7]', !isCurrent);
        btn.classList.toggle('text-[#5c5f60]', !isCurrent);
        btn.classList.toggle('border-transparent', !isCurrent);
    });
    loadHostelOverview();
}
window.setHostelOverviewRange = setHostelOverviewRange;

function applyCustomHostelOverviewFilter() {
    _hostelOverviewRange = 'custom';
    loadHostelOverview();
}
window.applyCustomHostelOverviewFilter = applyCustomHostelOverviewFilter;

function toggleMultiHostelMode() {
    _isMultiHostelMode = !_isMultiHostelMode;
    const panel = document.getElementById('ho-multi-hostel-panel');
    const singleWrap = document.getElementById('ho-single-select-wrap');
    const toggleText = document.getElementById('ho-multi-toggle-text');
    if (panel) panel.classList.toggle('hidden', !_isMultiHostelMode);
    if (singleWrap) singleWrap.classList.toggle('hidden', _isMultiHostelMode);
    if (toggleText) toggleText.textContent = _isMultiHostelMode ? 'Single Hostel Mode' : 'Multi-Hostel Mode';

    if (_isMultiHostelMode) {
        populateHostelOverviewSelectors();
    } else {
        _selectedHostelIds = [document.getElementById('ho-hostel-select')?.value || 'ALL'];
    }
    loadHostelOverview();
}
window.toggleMultiHostelMode = toggleMultiHostelMode;

function onMultiHostelCheckboxChange(cb) {
    const checked = Array.from(document.querySelectorAll('#ho-multi-checkboxes-container input[type="checkbox"]:checked')).map(c => c.value);
    _selectedHostelIds = checked.length > 0 ? checked : ['ALL'];
    loadHostelOverview();
}
window.onMultiHostelCheckboxChange = onMultiHostelCheckboxChange;

function selectMultiHostelsPreset(preset) {
    const checkboxes = document.querySelectorAll('#ho-multi-checkboxes-container input[type="checkbox"]');
    checkboxes.forEach(cb => {
        const val = cb.value.toUpperCase();
        if (preset === 'ALL') {
            cb.checked = true;
        } else if (preset === 'BH') {
            cb.checked = val.includes('BH') || val.startsWith('B');
        } else if (preset === 'GH') {
            cb.checked = val.includes('GH') || val.startsWith('G');
        } else if (preset === 'CLEAR') {
            cb.checked = false;
        }
    });
    const checked = Array.from(document.querySelectorAll('#ho-multi-checkboxes-container input[type="checkbox"]:checked')).map(c => c.value);
    _selectedHostelIds = checked.length > 0 ? checked : ['ALL'];
    loadHostelOverview();
}
window.selectMultiHostelsPreset = selectMultiHostelsPreset;

function drillDownToSingleHostel(hostelId) {
    if (_isMultiHostelMode) {
        toggleMultiHostelMode();
    }
    const sel = document.getElementById('ho-hostel-select');
    if (sel) sel.value = hostelId;
    _selectedHostelIds = [hostelId];
    loadHostelOverview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.drillDownToSingleHostel = drillDownToSingleHostel;


// PIN Security Handlers for Selected Hostel Overview
async function submitHostelOverviewPinUnlock(e) {
    if (e) e.preventDefault();
    const pinInput = document.getElementById('input-ho-pin');
    const pin = pinInput?.value?.trim();
    const err = document.getElementById('ho-pin-error');
    const btn = document.getElementById('btn-ho-unlock');

    if (!pin) {
        if (err) {
            err.textContent = 'Please enter your 4-6 digit Owner PIN';
            err.classList.remove('hidden');
        }
        return;
    }

    if (btn) btn.disabled = true;
    try {
        const res = await fetch('/api/admin/financial/unlock', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`,
                'x-admin-token': adminToken
            },
            body: JSON.stringify({ pin })
        });
        const data = await res.json();
        if (data.success && data.financial_token) {
            financialToken = data.financial_token;
            try { sessionStorage.setItem('lpuquick_financial_token', financialToken); } catch (e) {}
            if (err) err.classList.add('hidden');
            if (pinInput) pinInput.value = '';
            showToast('✓ Selected Hostel Overview unlocked successfully', 'success');
            checkFinancialStatus();
            loadHostelOverview(true);
        } else {
            if (err) {
                err.textContent = data.error || 'Incorrect PIN. Please try again.';
                err.classList.remove('hidden');
            }
        }
    } catch (err2) {
        if (err) {
            err.textContent = 'Connection error. Please try again.';
            err.classList.remove('hidden');
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}
window.submitHostelOverviewPinUnlock = submitHostelOverviewPinUnlock;

function toggleHostelOverviewPinLock() {
    if (financialToken) {
        lockFinancialData();
        loadHostelOverview();
    } else {
        const input = document.getElementById('input-ho-pin');
        if (input) input.focus();
        else openFinancialUnlockModal();
    }
}
window.toggleHostelOverviewPinLock = toggleHostelOverviewPinLock;


// ============================================================
// CUSTOMER BROADCAST NOTIFICATION SYSTEM (SUPER ADMIN ONLY)
// ============================================================
window.broadcastState = {
    campaigns: [],
    stats: {},
    activeFilter: 'all',
    isLoading: false
};

const BROADCAST_TEMPLATES = {
    store_open: {
        title: "🟢 LPUQuick Store is Now Open! 🛒",
        body: "Your campus dark store is open for fast delivery. Order late-night snacks, chilled drinks & Maggi directly to your hostel room in 10 minutes!",
        category: "store_status",
        imageUrl: "/img/notif_store_open.gif",
        actionText: "ORDER NOW 🛒",
        actionUrl: "/#/"
    },
    store_close: {
        title: "🌙 Store Restocking · Reopening Soon",
        body: "LPUQuick dark store is currently restocking fresh snacks and daily essentials. You can still browse and add your favourites to cart!",
        category: "store_status",
        imageUrl: "/img/notif_store_open.gif",
        actionText: "BROWSE MENU",
        actionUrl: "/#/"
    },
    special_offer: {
        title: "⚡ Flash Sale: Flat 20% Off Tonight!",
        body: "Late night study hunger? Grab chips, beverages, chocolates & noodles at flat 20% off. Use promo code QUICK20 at checkout!",
        category: "special_offer",
        imageUrl: "/img/notif_near_room.gif",
        actionText: "CLAIM OFFER ⚡",
        actionUrl: "/#/"
    },
    festival: {
        title: "🪔 Happy Diwali! Special Festive Combos 🎉",
        body: "Wishing all campus hostellers joy, prosperity and good vibes! Special Diwali gift snack packs & festive treats now delivering in 10 mins.",
        category: "festival",
        imageUrl: "/img/notif_store_open.gif",
        actionText: "VIEW FESTIVE DROP",
        actionUrl: "/#/categories"
    },
    campus_notice: {
        title: "📢 Campus Hub Operational Update",
        body: "All delivery runner routes across campus hostels are running at peak speed today. Average delivery time: 8-10 minutes.",
        category: "announcement",
        imageUrl: "",
        actionText: "TRACK LIVE 📍",
        actionUrl: "/#/orders"
    }
};

async function loadBroadcastNotificationsData() {
    if (window.broadcastState.isLoading) return;
    window.broadcastState.isLoading = true;

    try {
        const token = getAdminAuthToken();
        const res = await fetch('/api/admin/broadcast-notifications', {
            headers: {
                'Authorization': `Bearer ${token}`,
                'x-admin-token': token
            }
        });

        if (res.status === 403) {
            showToast('Access Denied: Super Admin authorization required for broadcasts', 'error');
            switchView('dashboard');
            return;
        }

        const data = await res.json();
        if (!data.success) {
            showToast(data.error || 'Failed to fetch broadcast data', 'error');
            return;
        }

        window.broadcastState.campaigns = data.campaigns || [];
        window.broadcastState.stats = data.stats || {};

        renderBroadcastStats(data.stats);
        renderBroadcastHistoryTable();
        updateBroadcastLivePreview();

    } catch (err) {
        console.error('[Broadcast Load Error]:', err);
        showToast('Failed to connect to broadcast notification service', 'error');
    } finally {
        window.broadcastState.isLoading = false;
    }
}

function renderBroadcastStats(stats) {
    if (!stats) return;

    const subEl = document.getElementById('broadcast-stat-subscribers');
    const campEl = document.getElementById('broadcast-stat-total-campaigns');
    const delivEl = document.getElementById('broadcast-stat-delivered');
    const ctrEl = document.getElementById('broadcast-stat-ctr');
    const clicksEl = document.getElementById('broadcast-stat-clicks');

    if (subEl) subEl.textContent = Number(stats.totalSubscribers || 0).toLocaleString();
    if (campEl) campEl.textContent = Number(stats.totalCampaigns || 0).toLocaleString();
    if (delivEl) delivEl.textContent = Number(stats.totalDelivered || 0).toLocaleString();
    if (ctrEl) ctrEl.textContent = stats.clickThroughRate || '0.0%';
    if (clicksEl) clicksEl.textContent = Number(stats.totalClicks || 0).toLocaleString();

    // Update target count badge
    const hostelSelect = document.getElementById('broadcast-target-hostel');
    if (hostelSelect) onTargetHostelChange(hostelSelect);
}

function renderBroadcastHistoryTable() {
    const tbody = document.getElementById('broadcast-history-table-body');
    if (!tbody) return;

    const filter = window.broadcastState.activeFilter || 'all';
    let list = window.broadcastState.campaigns || [];

    if (filter !== 'all') {
        list = list.filter(c => c.category === filter);
    }

    if (list.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center py-8 text-slate-400">
                    <span class="material-symbols-outlined text-3xl mb-1 text-slate-300">notifications_off</span>
                    <p class="text-xs">No broadcast campaigns found for this filter.</p>
                </td>
            </tr>
        `;
        return;
    }

    const categoryBadges = {
        store_status: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">🏪 Store Status</span>',
        special_offer: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">🏷️ Offer</span>',
        festival: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-300">🪔 Festive</span>',
        announcement: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300">📣 Notice</span>',
        general: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">✨ General</span>'
    };

    const statusBadges = {
        sent: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Delivered</span>',
        scheduled: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">🕒 Scheduled</span>',
        pending: '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">⏳ Sending</span>'
    };

    tbody.innerHTML = list.map(c => {
        const catBadge = categoryBadges[c.category] || categoryBadges.general;
        const statBadge = statusBadges[c.status] || statusBadges.sent;
        const targetLabel = c.targetHostelName || (c.targetHostel === 'all' ? 'All Hostels' : c.targetHostel);
        const timingStr = c.sentAt ? new Date(c.sentAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : (c.scheduledAt ? `Scheduled: ${new Date(c.scheduledAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : 'Recent');

        const delivered = c.stats?.deliveredCount || 0;
        const total = c.stats?.sentCount || delivered;
        const clicks = c.stats?.clickedCount || 0;
        const ctr = delivered > 0 ? ((clicks / delivered) * 100).toFixed(1) + '%' : '0.0%';

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="py-3 px-3">
                    <div class="font-bold text-slate-900 line-clamp-1 max-w-[260px]">${escapeHtml(c.title)}</div>
                    <div class="text-[11px] text-slate-500 line-clamp-1 max-w-[280px]">${escapeHtml(c.body)}</div>
                </td>
                <td class="py-3 px-3 whitespace-nowrap">${catBadge}</td>
                <td class="py-3 px-3 whitespace-nowrap">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-800">
                        📍 ${escapeHtml(targetLabel)}
                    </span>
                </td>
                <td class="py-3 px-3 whitespace-nowrap text-slate-500 text-[11px]">${timingStr}</td>
                <td class="py-3 px-3 whitespace-nowrap">${statBadge}</td>
                <td class="py-3 px-3 whitespace-nowrap">
                    <div class="font-bold text-slate-800">${delivered} / ${total}</div>
                    <div class="text-[10px] text-emerald-600 font-semibold">devices</div>
                </td>
                <td class="py-3 px-3 whitespace-nowrap">
                    <div class="font-bold text-amber-700">${clicks} clicks</div>
                    <div class="text-[10px] text-slate-400 font-medium">${ctr} CTR</div>
                </td>
                <td class="py-3 px-3 whitespace-nowrap text-right">
                    <div class="flex items-center justify-end gap-1.5">
                        <button type="button" onclick="resendBroadcastCampaign('${c.id}')"
                            class="p-1.5 hover:bg-emerald-50 text-emerald-700 rounded-lg transition-all" title="Reuse / Resend Campaign">
                            <span class="material-symbols-outlined text-base">replay</span>
                        </button>
                        <button type="button" onclick="deleteBroadcastCampaign('${c.id}')"
                            class="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg transition-all" title="Delete Campaign">
                            <span class="material-symbols-outlined text-base">delete</span>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function applyBroadcastTemplate(key) {
    const tmpl = BROADCAST_TEMPLATES[key];
    if (!tmpl) return;

    const titleEl = document.getElementById('broadcast-title');
    const bodyEl = document.getElementById('broadcast-body');
    const catEl = document.getElementById('broadcast-category');
    const imgEl = document.getElementById('broadcast-image-url');
    const actTextEl = document.getElementById('broadcast-action-text');
    const actUrlEl = document.getElementById('broadcast-action-url');

    if (titleEl) titleEl.value = tmpl.title;
    if (bodyEl) bodyEl.value = tmpl.body;
    if (catEl) catEl.value = tmpl.category;
    if (imgEl) imgEl.value = tmpl.imageUrl;
    if (actTextEl) actTextEl.value = tmpl.actionText;
    if (actUrlEl) actUrlEl.value = tmpl.actionUrl;

    updateBroadcastLivePreview();
    showToast(`✓ Applied ${key.replace('_', ' ')} template`, 'success');
}

function setBroadcastImage(url) {
    const imgEl = document.getElementById('broadcast-image-url');
    if (imgEl) {
        imgEl.value = url;
        updateBroadcastLivePreview();
    }
}

async function handleBroadcastBannerUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
        showToast('Please select a valid image (PNG, JPG, WEBP, or GIF)', 'error');
        return;
    }

    if (file.size > 8 * 1024 * 1024) {
        showToast('Image size must be less than 8MB', 'error');
        return;
    }

    const btn = document.getElementById('btn-upload-broadcast-banner');
    const originalContent = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="inline-block animate-spin mr-1">⟳</span><span>Uploading...</span>';
    }

    try {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const base64Data = e.target.result;
                const token = getAdminAuthToken();

                const res = await fetch('/api/admin/broadcast-notifications/upload-banner', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                        'x-admin-token': token
                    },
                    body: JSON.stringify({
                        image_data: base64Data,
                        fileName: file.name
                    })
                });

                const data = await res.json();
                if (data.success && data.url) {
                    const urlInput = document.getElementById('broadcast-image-url');
                    if (urlInput) {
                        urlInput.value = data.url;
                    }
                    updateBroadcastLivePreview();
                    showToast('✓ Banner uploaded successfully!', 'success');
                } else {
                    throw new Error(data.error || 'Failed to upload image');
                }
            } catch (postErr) {
                console.error('[Banner Upload Error]:', postErr);
                showToast(postErr.message || 'Error uploading banner image', 'error');
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = originalContent;
                }
            }
        };
        reader.readAsDataURL(file);
    } catch (err) {
        console.error('[Upload Reader Error]:', err);
        showToast(err.message || 'Error reading banner image', 'error');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = originalContent;
        }
    }
}
window.handleBroadcastBannerUpload = handleBroadcastBannerUpload;

function updateBroadcastLivePreview() {
    const title = (document.getElementById('broadcast-title')?.value || '').trim();
    const body = (document.getElementById('broadcast-body')?.value || '').trim();
    const category = document.getElementById('broadcast-category')?.value || 'store_status';
    const imageUrl = (document.getElementById('broadcast-image-url')?.value || '').trim();
    const actionText = (document.getElementById('broadcast-action-text')?.value || '').trim();
    const targetHostel = document.getElementById('broadcast-target-hostel')?.value || 'all';

    // Character counters
    const titleCountEl = document.getElementById('title-char-count');
    const bodyCountEl = document.getElementById('body-char-count');
    if (titleCountEl) titleCountEl.textContent = `${title.length}/60`;
    if (bodyCountEl) bodyCountEl.textContent = `${body.length}/240`;

    // Preview elements
    const pTitle = document.getElementById('preview-title-display');
    const pBody = document.getElementById('preview-body-display');
    const pBannerBox = document.getElementById('preview-banner-container');
    const pBannerImg = document.getElementById('preview-banner-img');
    const pActionBtn = document.getElementById('preview-action-btn');
    const pCatBadge = document.getElementById('preview-category-badge');
    const pAudience = document.getElementById('preview-audience-tag');

    if (pTitle) {
        pTitle.textContent = title || '🟢 LPUQuick Store is Now Open! 🛒';
    }
    if (pBody) {
        pBody.textContent = body || 'Order late-night snacks, chilled drinks & Maggi to your room in 10 mins!';
    }

    if (pCatBadge) {
        const catMap = {
            store_status: 'STORE',
            special_offer: 'OFFER',
            festival: 'FESTIVE',
            announcement: 'NOTICE',
            general: 'LIVE'
        };
        pCatBadge.textContent = catMap[category] || 'LIVE';
    }

    if (pBannerBox && pBannerImg) {
        if (imageUrl) {
            pBannerImg.src = imageUrl;
            pBannerBox.classList.remove('hidden');
        } else {
            pBannerBox.classList.add('hidden');
        }
    }

    if (pActionBtn) {
        if (actionText) {
            pActionBtn.innerHTML = `<span>${escapeHtml(actionText)}</span>`;
            pActionBtn.classList.remove('hidden');
        } else {
            pActionBtn.classList.add('hidden');
        }
    }

    if (pAudience) {
        const targetName = targetHostel === 'all' ? 'All Hostels' : targetHostel;
        pAudience.textContent = `📍 Target: ${targetName}`;
    }

    // Update simulator clock
    const clockEl = document.getElementById('preview-clock-display');
    if (clockEl) {
        const d = new Date();
        const hrs = String(d.getHours() % 12 || 12);
        const mins = String(d.getMinutes()).padStart(2, '0');
        clockEl.textContent = `${hrs}:${mins}`;
    }
}

function onTargetHostelChange(selectEl) {
    const val = selectEl.value;
    const badge = document.getElementById('composer-target-count-badge');
    const counts = window.broadcastState.stats?.hostelCounts || {};

    if (badge) {
        if (val === 'all') {
            const total = window.broadcastState.stats?.totalSubscribers || 0;
            badge.textContent = `👥 ${total} Devices (All Hostels)`;
        } else {
            const hClean = val.toUpperCase().replace('-', '');
            const count = counts[hClean] || 0;
            badge.textContent = `📍 ${count} Devices in ${val}`;
        }
    }
    updateBroadcastLivePreview();
}

function toggleBroadcastSchedulePicker(show) {
    const container = document.getElementById('schedule-picker-container');
    if (container) {
        container.classList.toggle('hidden', !show);
        if (show) {
            const dtInput = document.getElementById('broadcast-schedule-datetime');
            if (dtInput && !dtInput.value) {
                // Default to 1 hour from now
                const d = new Date(Date.now() + 3600000);
                const isoStr = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
                dtInput.value = isoStr;
            }
        }
    }
}

function clearBroadcastForm() {
    const titleEl = document.getElementById('broadcast-title');
    const bodyEl = document.getElementById('broadcast-body');
    const imgEl = document.getElementById('broadcast-image-url');
    const actTextEl = document.getElementById('broadcast-action-text');
    const actUrlEl = document.getElementById('broadcast-action-url');
    const catEl = document.getElementById('broadcast-category');

    if (titleEl) titleEl.value = '';
    if (bodyEl) bodyEl.value = '';
    if (imgEl) imgEl.value = '';
    if (actTextEl) actTextEl.value = '';
    if (actUrlEl) actUrlEl.value = '/#/';
    if (catEl) catEl.value = 'store_status';

    toggleBroadcastSchedulePicker(false);
    const radioNow = document.querySelector('input[name="broadcast_timing"][value="now"]');
    if (radioNow) radioNow.checked = true;

    updateBroadcastLivePreview();
}

function openBroadcastConfirmModal() {
    const title = (document.getElementById('broadcast-title')?.value || '').trim();
    const body = (document.getElementById('broadcast-body')?.value || '').trim();
    const targetHostel = document.getElementById('broadcast-target-hostel')?.value || 'all';
    const category = document.getElementById('broadcast-category')?.value || 'store_status';
    const isScheduled = document.querySelector('input[name="broadcast_timing"]:checked')?.value === 'schedule';

    if (!title || title.length < 3) {
        showToast('Please enter a notification title (minimum 3 characters)', 'warning');
        document.getElementById('broadcast-title')?.focus();
        return;
    }
    if (!body || body.length < 3) {
        showToast('Please enter a notification description', 'warning');
        document.getElementById('broadcast-body')?.focus();
        return;
    }

    if (isScheduled) {
        const dtVal = document.getElementById('broadcast-schedule-datetime')?.value;
        if (!dtVal || new Date(dtVal) <= new Date()) {
            showToast('Please select a valid future time for scheduling', 'warning');
            return;
        }
    }

    const modal = document.getElementById('modal-broadcast-confirm');
    const targetName = targetHostel === 'all' ? 'All Campus Hostels (Universal)' : targetHostel;

    document.getElementById('confirm-modal-target').textContent = targetName;
    document.getElementById('confirm-modal-category').textContent = category.replace('_', ' ').toUpperCase();
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-body').textContent = body;

    const timingEl = document.getElementById('confirm-modal-timing');
    if (timingEl) {
        if (isScheduled) {
            const dtVal = document.getElementById('broadcast-schedule-datetime')?.value;
            timingEl.textContent = `🕒 Scheduled for ${new Date(dtVal).toLocaleString()}`;
        } else {
            timingEl.textContent = '⚡ Immediately (Real-Time)';
        }
    }

    if (modal) modal.classList.remove('hidden');
}

function closeBroadcastConfirmModal() {
    const modal = document.getElementById('modal-broadcast-confirm');
    if (modal) modal.classList.add('hidden');
}

async function confirmAndDispatchBroadcast() {
    const submitBtn = document.getElementById('btn-confirm-broadcast-submit');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin">progress_activity</span><span>Dispatching...</span>';
    }

    try {
        const title = (document.getElementById('broadcast-title')?.value || '').trim();
        const body = (document.getElementById('broadcast-body')?.value || '').trim();
        const targetHostel = document.getElementById('broadcast-target-hostel')?.value || 'all';
        const targetHostelName = targetHostel === 'all' ? 'All Hostels' : targetHostel;
        const category = document.getElementById('broadcast-category')?.value || 'store_status';
        const imageUrl = (document.getElementById('broadcast-image-url')?.value || '').trim();
        const actionText = (document.getElementById('broadcast-action-text')?.value || '').trim();
        const actionUrl = (document.getElementById('broadcast-action-url')?.value || '/#/').trim();
        const isScheduled = document.querySelector('input[name="broadcast_timing"]:checked')?.value === 'schedule';

        const token = getAdminAuthToken();
        const endpoint = isScheduled ? '/api/admin/broadcast-notifications/schedule' : '/api/admin/broadcast-notifications/send';

        const payload = {
            title,
            body,
            targetHostel,
            targetHostelName,
            category,
            imageUrl,
            actionText,
            actionUrl
        };

        if (isScheduled) {
            payload.scheduledAt = document.getElementById('broadcast-schedule-datetime')?.value;
        }

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'x-admin-token': token
            },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!data.success) {
            throw new Error(data.error || 'Failed to dispatch broadcast');
        }

        closeBroadcastConfirmModal();
        clearBroadcastForm();

        const successMsg = isScheduled
            ? `🕒 Broadcast scheduled successfully!`
            : `🚀 Broadcast dispatched to ${data.campaign?.stats?.deliveredCount || 0} student device(s)!`;

        showToast(successMsg, 'success');
        await loadBroadcastNotificationsData();

    } catch (err) {
        console.error('[Dispatch Broadcast Error]:', err);
        showToast(err.message || 'Error broadcasting notification', 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span class="material-symbols-outlined text-sm">send</span><span>Confirm & Broadcast</span>';
        }
    }
}

async function sendBroadcastTestPush() {
    try {
        const title = (document.getElementById('broadcast-title')?.value || '').trim() || '🟢 LPUQuick Store is Now Open! 🛒';
        const body = (document.getElementById('broadcast-body')?.value || '').trim() || 'Your campus dark store is open for fast delivery. Order late-night snacks directly to your hostel room in 10 minutes!';
        const imageUrl = (document.getElementById('broadcast-image-url')?.value || '').trim() || '/img/notif_store_open.gif';
        const actionText = (document.getElementById('broadcast-action-text')?.value || '').trim() || 'ORDER NOW 🛒';
        const actionUrl = (document.getElementById('broadcast-action-url')?.value || '/#/').trim();

        const token = getAdminAuthToken();
        showToast('📡 Sending test push to your phone...', 'info');

        const res = await fetch('/api/admin/broadcast-notifications/test', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'x-admin-token': token
            },
            body: JSON.stringify({
                title,
                body,
                imageUrl,
                actionText,
                actionUrl
            })
        });

        const data = await res.json();
        if (data.success) {
            showToast(`🔔 Test push received on your device (${data.result?.delivered || 1} delivered)!`, 'success');
        } else {
            showToast(data.error || 'Please ensure your browser has granted notification permission in admin portal', 'warning');
        }
    } catch (e) {
        console.error(e);
        showToast('Failed to dispatch test notification', 'error');
    }
}

async function deleteBroadcastCampaign(campaignId) {
    if (!confirm('Are you sure you want to remove this campaign record from history?')) return;

    try {
        const token = getAdminAuthToken();
        const res = await fetch(`/api/admin/broadcast-notifications/${campaignId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'x-admin-token': token
            }
        });

        const data = await res.json();
        if (data.success) {
            showToast('✓ Campaign removed from history', 'success');
            await loadBroadcastNotificationsData();
        } else {
            showToast(data.error || 'Failed to remove campaign', 'error');
        }
    } catch (err) {
        showToast('Error removing campaign', 'error');
    }
}

function resendBroadcastCampaign(campaignId) {
    const camp = window.broadcastState.campaigns.find(c => c.id === campaignId);
    if (!camp) return;

    const titleEl = document.getElementById('broadcast-title');
    const bodyEl = document.getElementById('broadcast-body');
    const catEl = document.getElementById('broadcast-category');
    const imgEl = document.getElementById('broadcast-image-url');
    const actTextEl = document.getElementById('broadcast-action-text');
    const actUrlEl = document.getElementById('broadcast-action-url');
    const targetEl = document.getElementById('broadcast-target-hostel');

    if (titleEl) titleEl.value = camp.title;
    if (bodyEl) bodyEl.value = camp.body;
    if (catEl) catEl.value = camp.category || 'general';
    if (imgEl) imgEl.value = camp.imageUrl || '';
    if (actTextEl) actTextEl.value = camp.actionText || '';
    if (actUrlEl) actUrlEl.value = camp.actionUrl || '/#/';
    if (targetEl && camp.targetHostel) targetEl.value = camp.targetHostel;

    updateBroadcastLivePreview();

    const composerSec = document.getElementById('broadcast-title');
    if (composerSec) {
        composerSec.scrollIntoView({ behavior: 'smooth', block: 'center' });
        composerSec.focus();
    }
    showToast('✓ Loaded campaign into composer. Review and tap Broadcast to send.', 'info');
}

function filterCampaignHistory(filterKey) {
    window.broadcastState.activeFilter = filterKey;
    document.querySelectorAll('.camp-filter-btn').forEach(btn => {
        const isActive = btn.dataset.filter === filterKey;
        btn.classList.toggle('active', isActive);
        btn.classList.toggle('bg-slate-900', isActive);
        btn.classList.toggle('text-white', isActive);
        btn.classList.toggle('bg-slate-100', !isActive);
        btn.classList.toggle('text-slate-700', !isActive);
    });
    renderBroadcastHistoryTable();
}

window.loadBroadcastNotificationsData = loadBroadcastNotificationsData;
window.applyBroadcastTemplate = applyBroadcastTemplate;
window.setBroadcastImage = setBroadcastImage;
window.updateBroadcastLivePreview = updateBroadcastLivePreview;
window.onTargetHostelChange = onTargetHostelChange;
window.toggleBroadcastSchedulePicker = toggleBroadcastSchedulePicker;
window.clearBroadcastForm = clearBroadcastForm;
window.openBroadcastConfirmModal = openBroadcastConfirmModal;
window.closeBroadcastConfirmModal = closeBroadcastConfirmModal;
window.confirmAndDispatchBroadcast = confirmAndDispatchBroadcast;
window.sendBroadcastTestPush = sendBroadcastTestPush;
window.deleteBroadcastCampaign = deleteBroadcastCampaign;
window.resendBroadcastCampaign = resendBroadcastCampaign;
window.filterCampaignHistory = filterCampaignHistory;


// =========================================================================
// PARTNERSHIP MANAGEMENT SYSTEM & FINANCIAL CONTROLLER
// Partner Controller Alias
// Partner Controller Alias (already defined globally)
if (typeof window.adminFetch === 'undefined') window.adminFetch = window.authFetch || fetch;

// =========================================================================

const PARTNER_CAMPUS_HOSTELS = [
    'BH-1', 'BH-4', 'BH-5', 'BH-6', 'BH-11', 'BH-12', 'BH-13',
    'GH-1', 'GH-2', 'GH-3', 'GH-4', 'GH-6', 'GH-11', 'GH-12'
];

let activeProfitPeriod = 'today';

function formatPartnerCurrency(val) {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

/**
 * 1. Load Partnership Overview (10 KPIs)
 */
async function loadPartnerOverview() {
    try {
        const res = await authFetch('/api/admin/partners/overview');
        const json = await res.json();
        if (!json.success || !json.data) throw new Error(json.error || 'Failed to load overview');

        const d = json.data;
        const setEl = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setEl('po-kpi-total-partners', d.total_partners || 0);
        setEl('po-kpi-active-partners', d.active_partners || 0);
        setEl('po-kpi-assigned-hostels', d.total_assigned_hostels || 0);
        setEl('po-kpi-investments', formatPartnerCurrency(d.total_partner_investments));
        setEl('po-kpi-revenue', formatPartnerCurrency(d.combined_revenue));
        setEl('po-kpi-expenses', formatPartnerCurrency(d.combined_business_expenses));
        setEl('po-kpi-net-profit', formatPartnerCurrency(d.combined_net_profit));
        setEl('po-kpi-partner-share', formatPartnerCurrency(d.total_partner_profit_share));
        setEl('po-kpi-paid', formatPartnerCurrency(d.total_paid_to_partners));
        setEl('po-kpi-pending', formatPartnerCurrency(d.pending_partner_payments));
    } catch (err) {
        console.error('loadPartnerOverview error:', err);
        showToast(err.message, 'error');
    }
}

/**
 * 2. Add New Partner View Initializer
 */
function initAddPartnerView() {
    const grid = document.getElementById('add-partner-hostels-grid');
    if (grid) {
        const hostels = (typeof PARTNER_CAMPUS_HOSTELS !== 'undefined' && Array.isArray(PARTNER_CAMPUS_HOSTELS) && PARTNER_CAMPUS_HOSTELS.length > 0)
            ? PARTNER_CAMPUS_HOSTELS
            : ['BH-1', 'BH-4', 'BH-5', 'BH-6', 'BH-11', 'BH-12', 'BH-13', 'GH-1', 'GH-2', 'GH-3', 'GH-4', 'GH-6', 'GH-11', 'GH-12'];
        grid.innerHTML = hostels.map(h => `
            <label class="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-[#DADCE0] hover:border-[#0066cc] hover:shadow-xs cursor-pointer text-xs font-bold text-slate-800 transition-all">
                <input type="checkbox" name="add_partner_hostels" value="${h}" class="rounded text-[#0066cc] focus:ring-blue-500 w-4 h-4 cursor-pointer">
                <span>${h}</span>
            </label>
        `).join('');
    }

    const dateInput = document.getElementById('add-partner-start-date');
    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().split('T')[0];
    }
}

function selectAllAddPartnerHostels(select) {
    document.querySelectorAll('input[name="add_partner_hostels"]').forEach(cb => {
        cb.checked = select;
    });
}

async function submitAddNewPartner(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-submit-add-partner');
    btn.disabled = true;
    btn.innerHTML = `<span class="inline-block animate-spin mr-1">◌</span> Creating...`;

    try {
        const name = document.getElementById('add-partner-name').value.trim();
        const email = document.getElementById('add-partner-email').value.trim();
        const phone = document.getElementById('add-partner-phone').value.trim();
        const partner_id = document.getElementById('add-partner-id').value.trim();
        const password = document.getElementById('add-partner-password').value;
        const investment_amount = document.getElementById('add-partner-investment').value;
        const transaction_reference = document.getElementById('add-partner-inv-ref').value.trim();
        const profit_sharing_percentage = document.getElementById('add-partner-profit-pct').value;
        const partnership_start_date = document.getElementById('add-partner-start-date').value;
        const status = document.getElementById('add-partner-status').value;

        const assignedHostels = Array.from(document.querySelectorAll('input[name="add_partner_hostels"]:checked'))
            .map(cb => cb.value);

        if (assignedHostels.length === 0) {
            throw new Error('Please assign at least one campus hostel to this partner');
        }

        const res = await authFetch('/api/admin/partners', {
            method: 'POST',
            body: JSON.stringify({
                name,
                email,
                phone,
                partner_id: partner_id || undefined,
                password,
                investment_amount,
                transaction_reference,
                profit_sharing_percentage,
                partnership_start_date,
                status,
                assigned_hostels: assignedHostels
            })
        });

        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to create partner');

        showToast(`Partner ${name} created successfully!`, 'success');
        document.getElementById('form-add-partner').reset();
        switchView('partners-manage');
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<span class="material-symbols-outlined text-sm">check</span><span>Create Partner Account</span>`;
    }
}

/**
 * 3. Manage Partners List
 */
async function loadPartnersList() {
    const tbody = document.getElementById('partners-manage-tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-slate-400">Loading partners...</td></tr>`;

    try {
        const res = await authFetch('/api/admin/partners');
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to load partners');

        const partners = json.data || [];
        if (partners.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-slate-400">No partners registered yet. Click "Add Partner" to create one.</td></tr>`;
            return;
        }

        tbody.innerHTML = partners.map(p => {
            const hostelsBadges = (p.assigned_hostels || []).map(h => `
                <span class="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-[#0066cc] border border-blue-200 text-[10px] font-bold mr-1 mb-1">${escapeHtml(h)}</span>
            `).join('') || '<span class="text-slate-400 italic">None</span>';

            const summary = p.summary || {};
            const isAct = p.status === 'ACTIVE';
            const safePartnerId = escapeJsArg(p.id);
            const safePartnerName = escapeJsArg(p.name || '');

            return `
                <tr class="hover:bg-slate-50 transition-colors">
                    <td class="p-3.5">
                        <p class="font-bold text-slate-900">${escapeHtml(p.name)}</p>
                        <p class="text-[11px] text-slate-500">${escapeHtml(p.email)} • ${escapeHtml(p.phone || '')}</p>
                    </td>
                    <td class="p-3.5 font-mono text-[11px] font-bold text-slate-700">${escapeHtml(p.partner_id || p.id)}</td>
                    <td class="p-3.5">${hostelsBadges}</td>
                    <td class="p-3.5 text-right font-black text-purple-700">${formatPartnerCurrency(p.investment_amount || 0)}</td>
                    <td class="p-3.5 text-center"><span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">${Number(p.profit_sharing_percentage || 50)}%</span></td>
                    <td class="p-3.5 text-right font-bold text-slate-900">${formatPartnerCurrency(summary.revenue || 0)}</td>
                    <td class="p-3.5 text-right font-black text-rose-700">${formatPartnerCurrency(summary.pending_payment || 0)}</td>
                    <td class="p-3.5 text-center">
                        <button onclick="togglePartnerStatus('${safePartnerId}', '${isAct ? 'INACTIVE' : 'ACTIVE'}')" class="px-2.5 py-1 rounded-full text-[10px] font-bold ${isAct ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500 border border-slate-200'} cursor-pointer">
                            ${escapeHtml(p.status)}
                        </button>
                    </td>
                    <td class="p-3.5 text-right">
                        <div class="flex items-center justify-end gap-1.5">
                            <button onclick="openEditPartnerModal('${safePartnerId}')" class="p-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-100 transition-colors" title="Edit Partner">
                                <span class="material-symbols-outlined text-base">edit</span>
                            </button>
                            <button onclick="openResetPartnerPasswordModal('${safePartnerId}', '${safePartnerName}')" class="p-1.5 text-slate-600 hover:text-indigo-600 rounded-lg hover:bg-slate-100 transition-colors" title="Reset Password">
                                <span class="material-symbols-outlined text-base">lock_reset</span>
                            </button>
                            <button onclick="deletePartner('${safePartnerId}', '${safePartnerName}')" class="p-1.5 text-slate-600 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition-colors" title="Delete Partner">
                                <span class="material-symbols-outlined text-base">delete</span>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-rose-500 font-bold">${escapeHtml(err.message)}</td></tr>`;
    }
}

async function togglePartnerStatus(id, newStatus) {
    try {
        const res = await authFetch(`/api/admin/partners/${id}`, {
            method: 'PUT',
            body: JSON.stringify({ status: newStatus })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to update status');
        showToast(`Partner status updated to ${newStatus}`, 'success');
        loadPartnersList();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function openEditPartnerModal(id) {
    try {
        const res = await authFetch(`/api/admin/partners/${id}`);
        const json = await res.json();
        if (!json.success || !json.data) throw new Error('Partner not found');

        const p = json.data.partner;
        document.getElementById('edit-partner-id').value = p.id;
        document.getElementById('edit-partner-name').value = p.name;
        document.getElementById('edit-partner-phone').value = p.phone || '';
        document.getElementById('edit-partner-profit-pct').value = p.profit_sharing_percentage || 50;
        document.getElementById('edit-partner-status').value = p.status || 'ACTIVE';

        const assigned = p.assigned_hostels || [];
        const grid = document.getElementById('edit-partner-hostels-grid');
        grid.innerHTML = PARTNER_CAMPUS_HOSTELS.map(h => `
            <label class="flex items-center gap-1.5 p-1.5 rounded-lg bg-white border border-[#DADCE0] text-[11px] font-bold text-slate-800">
                <input type="checkbox" name="edit_partner_hostels" value="${h}" ${assigned.includes(h) ? 'checked' : ''} class="rounded text-[#0066cc]">
                <span>${h}</span>
            </label>
        `).join('');

        document.getElementById('modal-edit-partner').classList.remove('hidden');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function closeEditPartnerModal() {
    document.getElementById('modal-edit-partner').classList.add('hidden');
}

async function submitEditPartner(e) {
    e.preventDefault();
    const id = document.getElementById('edit-partner-id').value;
    const name = document.getElementById('edit-partner-name').value.trim();
    const phone = document.getElementById('edit-partner-phone').value.trim();
    const profit_sharing_percentage = document.getElementById('edit-partner-profit-pct').value;
    const status = document.getElementById('edit-partner-status').value;

    const assigned_hostels = Array.from(document.querySelectorAll('input[name="edit_partner_hostels"]:checked'))
        .map(cb => cb.value);

    try {
        const res = await authFetch(`/api/admin/partners/${id}`, {
            method: 'PUT',
            body: JSON.stringify({
                name,
                phone,
                profit_sharing_percentage,
                status,
                assigned_hostels
            })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to update partner');

        showToast('Partner details updated successfully', 'success');
        closeEditPartnerModal();
        loadPartnersList();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function openResetPartnerPasswordModal(id, name) {
    document.getElementById('reset-partner-id').value = id;
    document.getElementById('reset-partner-name').textContent = name;
    document.getElementById('reset-partner-new-pass').value = '';
    document.getElementById('modal-reset-partner-password').classList.remove('hidden');
}

function closeResetPasswordModal() {
    document.getElementById('modal-reset-partner-password').classList.add('hidden');
}

async function submitResetPartnerPassword(e) {
    e.preventDefault();
    const id = document.getElementById('reset-partner-id').value;
    const newPassword = document.getElementById('reset-partner-new-pass').value;

    try {
        const res = await authFetch(`/api/admin/partners/${id}/reset-password`, {
            method: 'POST',
            body: JSON.stringify({ newPassword })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to reset password');

        showToast('Password reset successfully', 'success');
        closeResetPasswordModal();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deletePartner(id, name) {
    if (!confirm(`Are you sure you want to delete partner "${name}"? This action removes login access and archives their profile.`)) {
        return;
    }

    try {
        const res = await authFetch(`/api/admin/partners/${id}`, { method: 'DELETE' });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to delete partner');

        showToast('Partner removed successfully', 'success');
        loadPartnersList();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

/**
 * 4. Hostel Assignment Matrix
 */
async function loadHostelsMatrix() {
    const grid = document.getElementById('hostels-matrix-grid');
    if (!grid) return;
    grid.innerHTML = `<div class="col-span-full py-12 text-center text-slate-400 text-xs font-semibold">Loading hostel assignment matrix...</div>`;

    try {
        const res = await authFetch('/api/admin/partners/meta/hostels-matrix');
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to load matrix');

        const matrix = json.data || [];
        grid.innerHTML = matrix.map(h => {
            const isAssigned = h.is_assigned;
            const partners = h.assigned_partners || [];

            return `
                <div class="p-4 rounded-2xl bg-white border border-[#DADCE0] shadow-xs flex flex-col justify-between hover:border-[#0066cc] transition-all">
                    <div>
                        <div class="flex items-center justify-between mb-2">
                            <span class="text-sm font-black text-slate-900">${escapeHtml(h.id)}</span>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isAssigned ? 'bg-blue-50 text-[#0066cc] border border-blue-200' : 'bg-slate-100 text-slate-500'}">
                                ${isAssigned ? 'Assigned' : 'Unassigned'}
                            </span>
                        </div>
                        <p class="text-xs font-medium text-slate-600">${escapeHtml(h.name)}</p>

                        <div class="mt-3 pt-2 border-t border-slate-100 space-y-1">
                            ${isAssigned ? partners.map(p => `
                                <div class="flex items-center justify-between text-xs">
                                    <span class="font-bold text-slate-800 flex items-center gap-1">
                                        <span class="w-1.5 h-1.5 rounded-full bg-blue-600"></span>
                                        <span>${escapeHtml(p.name)}</span>
                                    </span>
                                    <span class="text-[11px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">${Number(p.profit_share || 0)}%</span>
                                </div>
                            `).join('') : '<p class="text-[11px] text-slate-400 italic">No partner assigned</p>'}
                        </div>
                    </div>

                    <div class="mt-4 pt-3 border-t border-slate-100">
                        <button onclick="switchView('partners-manage')" class="w-full py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 transition-colors cursor-pointer">
                            Manage Assignment
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        grid.innerHTML = `<div class="col-span-full py-6 text-center text-rose-500 font-bold">${escapeHtml(err.message)}</div>`;
    }
}

/**
 * 5. Investment Management
 */
async function loadPartnerInvestments() {
    const tbody = document.getElementById('investments-table-tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">Loading investments...</td></tr>`;

    try {
        const res = await authFetch('/api/admin/partners/meta/investments');
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to load investments');

        const s = json.summary || {};
        document.getElementById('inv-summary-initial').textContent = formatPartnerCurrency(s.total_initial || 0);
        document.getElementById('inv-summary-additional').textContent = formatPartnerCurrency(s.total_additional || 0);
        document.getElementById('inv-summary-total').textContent = formatPartnerCurrency(s.total_investment || 0);

        const investments = json.data || [];
        if (investments.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">No investment records found.</td></tr>`;
            return;
        }

        tbody.innerHTML = investments.map(i => `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="p-3.5 font-bold text-slate-800">${escapeHtml(i.investment_date || '--')}</td>
                <td class="p-3.5 font-black text-slate-900">${escapeHtml(i.partner_name || 'Partner')}</td>
                <td class="p-3.5 font-bold text-slate-700">${escapeHtml(i.hostel_id || 'GENERAL')}</td>
                <td class="p-3.5 text-right font-black text-purple-700">${formatPartnerCurrency(i.amount)}</td>
                <td class="p-3.5 text-center">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${i.investment_type === 'INITIAL' ? 'bg-purple-50 text-purple-700 border border-purple-200' : 'bg-blue-50 text-blue-700 border border-blue-200'}">
                        ${escapeHtml(i.investment_type)}
                    </span>
                </td>
                <td class="p-3.5 font-mono text-[11px] text-slate-600">${escapeHtml(i.transaction_reference || 'N/A')}</td>
                <td class="p-3.5 text-slate-500 text-xs">${escapeHtml(i.description || 'Capital contribution')}</td>
            </tr>
        `).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-rose-500 font-bold">${escapeHtml(e.message)}</td></tr>`;
    }
}

async function openRecordInvestmentModal() {
    try {
        const res = await authFetch('/api/admin/partners');
        const json = await res.json();
        const partners = json.data || [];

        const sel = document.getElementById('modal-inv-partner-id');
        sel.innerHTML = partners.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.partner_id || p.id)})</option>`).join('');

        const hostelSel = document.getElementById('modal-inv-hostel');
        hostelSel.innerHTML = '<option value="GENERAL">General / Platform Capital</option>' +
            PARTNER_CAMPUS_HOSTELS.map(h => `<option value="${escapeHtml(h)}">Hostel ${escapeHtml(h)}</option>`).join('');

        document.getElementById('modal-inv-amount').value = '';
        document.getElementById('modal-inv-ref').value = '';
        document.getElementById('modal-inv-desc').value = '';
        document.getElementById('modal-record-investment').classList.remove('hidden');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function closeRecordInvestmentModal() {
    document.getElementById('modal-record-investment').classList.add('hidden');
}

async function submitRecordInvestment(e) {
    e.preventDefault();
    const partner_id = document.getElementById('modal-inv-partner-id').value;
    const amount = document.getElementById('modal-inv-amount').value;
    const investment_type = document.getElementById('modal-inv-type').value;
    const hostel_id = document.getElementById('modal-inv-hostel').value;
    const transaction_reference = document.getElementById('modal-inv-ref').value.trim();
    const description = document.getElementById('modal-inv-desc').value.trim();

    try {
        const res = await authFetch('/api/admin/partners/meta/investments', {
            method: 'POST',
            body: JSON.stringify({
                partner_id,
                amount,
                investment_type,
                hostel_id,
                transaction_reference,
                description
            })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to record investment');

        showToast('Investment recorded successfully', 'success');
        closeRecordInvestmentModal();
        loadPartnerInvestments();
        loadPartnerOverview();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

/**
 * 6. Profit Management
 */
function setProfitPeriod(p) {
    activeProfitPeriod = p;
    document.querySelectorAll('.profit-period-btn').forEach(btn => {
        if (btn.getAttribute('data-period') === p) {
            btn.className = 'profit-period-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-600 text-white';
        } else {
            btn.className = 'profit-period-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200';
        }
    });
    loadPartnerProfits();
}

async function loadPartnerProfits() {
    const tbody = document.getElementById('profit-hostel-breakdown-tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Loading profit data...</td></tr>`;

    try {
        let startDate = null;
        let endDate = null;
        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];

        if (activeProfitPeriod === 'today') {
            startDate = todayStr;
            endDate = todayStr;
        } else if (activeProfitPeriod === 'yesterday') {
            const yDate = new Date();
            yDate.setDate(yDate.getDate() - 1);
            startDate = yDate.toISOString().split('T')[0];
            endDate = startDate;
        } else if (activeProfitPeriod === 'last_7_days') {
            const d7 = new Date();
            d7.setDate(d7.getDate() - 7);
            startDate = d7.toISOString().split('T')[0];
            endDate = todayStr;
        } else if (activeProfitPeriod === 'last_30_days') {
            const d30 = new Date();
            d30.setDate(d30.getDate() - 30);
            startDate = d30.toISOString().split('T')[0];
            endDate = todayStr;
        } else if (activeProfitPeriod === 'this_month') {
            startDate = todayStr.substring(0, 7) + '-01';
            endDate = todayStr;
        }

        let url = '/api/admin/partners/meta/profits';
        const params = [];
        if (startDate) params.push(`start_date=${startDate}`);
        if (endDate) params.push(`end_date=${endDate}`);
        if (params.length > 0) url += '?' + params.join('&');

        const res = await authFetch(url);
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to calculate profits');

        const f = json.financials || {};
        document.getElementById('profit-kpi-revenue').textContent = formatPartnerCurrency(f.gross_revenue || 0);
        document.getElementById('profit-kpi-product-costs').textContent = formatPartnerCurrency(f.product_costs || 0);
        document.getElementById('profit-kpi-expenses').textContent = formatPartnerCurrency(f.total_expenses - (f.product_costs || 0));
        document.getElementById('profit-kpi-net').textContent = formatPartnerCurrency(f.net_profit || 0);
        document.getElementById('profit-kpi-partner-share').textContent = formatPartnerCurrency(json.total_partner_profit_share || 0);
        document.getElementById('profit-kpi-owner-share').textContent = formatPartnerCurrency(json.owner_profit_share || 0);

        const breakdown = f.hostel_breakdown || {};
        const keys = Object.keys(breakdown);
        if (keys.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">No delivered orders for this period</td></tr>`;
            return;
        }

        tbody.innerHTML = keys.map(k => {
            const h = breakdown[k];
            const operating = (h.total_expenses || 0) - (h.product_costs || 0);
            return `
                <tr class="hover:bg-slate-50 transition-colors">
                    <td class="p-3.5 font-bold text-slate-900">${escapeHtml(h.hostel_id)}</td>
                    <td class="p-3.5">${Number(h.completed_orders || 0)} / ${Number(h.total_orders || 0)}</td>
                    <td class="p-3.5 text-right font-black text-[#0066cc]">${formatPartnerCurrency(h.revenue)}</td>
                    <td class="p-3.5 text-right text-slate-700 font-medium">${formatPartnerCurrency(h.product_costs)}</td>
                    <td class="p-3.5 text-right text-rose-700 font-medium">${formatPartnerCurrency(operating)}</td>
                    <td class="p-3.5 text-right font-black text-emerald-800">${formatPartnerCurrency(h.net_profit)}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-rose-500 font-bold">${escapeHtml(err.message)}</td></tr>`;
    }
}

function openRecordExpenseModal() {
    const sel = document.getElementById('modal-exp-hostel-id');
    sel.innerHTML = '<option value="ALL">All Hostels (Shared Operating Expense)</option>' +
        PARTNER_CAMPUS_HOSTELS.map(h => `<option value="${h}">Hostel ${h}</option>`).join('');

    document.getElementById('modal-exp-amount').value = '';
    document.getElementById('modal-exp-desc').value = '';
    document.getElementById('modal-exp-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('modal-record-expense').classList.remove('hidden');
}

function closeRecordExpenseModal() {
    document.getElementById('modal-record-expense').classList.add('hidden');
}

async function submitRecordExpense(e) {
    e.preventDefault();
    const hostel_id = document.getElementById('modal-exp-hostel-id').value;
    const category = document.getElementById('modal-exp-category').value;
    const amount = document.getElementById('modal-exp-amount').value;
    const date = document.getElementById('modal-exp-date').value;
    const description = document.getElementById('modal-exp-desc').value.trim();

    try {
        const res = await authFetch('/api/admin/partners/meta/expenses', {
            method: 'POST',
            body: JSON.stringify({ hostel_id, category, amount, date, description })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to record expense');

        showToast('Operating expense recorded successfully', 'success');
        closeRecordExpenseModal();
        loadPartnerProfits();
        loadPartnerOverview();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/**
 * 7. Partner Payments
 */
async function loadPartnerPayments() {
    const tbody = document.getElementById('payments-table-tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">Loading payments...</td></tr>`;

    try {
        const res = await authFetch('/api/admin/partners/meta/payments');
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to load payments');

        const payments = json.data || [];
        if (payments.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">No payment settlements recorded yet</td></tr>`;
            return;
        }

        tbody.innerHTML = payments.map(p => `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="p-3.5 font-bold text-slate-800">${escapeHtml(p.payment_date || '--')}</td>
                <td class="p-3.5 font-black text-slate-900">${escapeHtml(p.partner_name || 'Partner')}</td>
                <td class="p-3.5 text-right font-black text-emerald-700">${formatPartnerCurrency(p.amount)}</td>
                <td class="p-3.5 text-center"><span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold text-[10px]">${escapeHtml(p.payment_method)}</span></td>
                <td class="p-3.5 font-mono text-[11px] text-slate-600 font-semibold">${escapeHtml(p.transaction_id || 'N/A')}</td>
                <td class="p-3.5 text-slate-600 text-xs">${escapeHtml(p.remarks || 'Settlement')}</td>
                <td class="p-3.5 text-center"><span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">CONFIRMED</span></td>
            </tr>
        `).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-rose-500 font-bold">${escapeHtml(e.message)}</td></tr>`;
    }
}

async function openRecordPaymentModal() {
    try {
        const res = await authFetch('/api/admin/partners');
        const json = await res.json();
        const partners = json.data || [];

        const sel = document.getElementById('modal-pay-partner-id');
        sel.innerHTML = partners.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.partner_id || p.id)})</option>`).join('');

        document.getElementById('modal-pay-amount').value = '';
        document.getElementById('modal-pay-ref').value = '';
        document.getElementById('modal-pay-remarks').value = '';
        document.getElementById('modal-pay-date').value = new Date().toISOString().split('T')[0];
        document.getElementById('modal-record-payment').classList.remove('hidden');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function closeRecordPaymentModal() {
    document.getElementById('modal-record-payment').classList.add('hidden');
}

async function submitRecordPayment(e) {
    e.preventDefault();
    const partner_id = document.getElementById('modal-pay-partner-id').value;
    const amount = document.getElementById('modal-pay-amount').value;
    const payment_method = document.getElementById('modal-pay-method').value;
    const transaction_id = document.getElementById('modal-pay-ref').value.trim();
    const payment_date = document.getElementById('modal-pay-date').value;
    const remarks = document.getElementById('modal-pay-remarks').value.trim();

    try {
        const res = await authFetch('/api/admin/partners/meta/payments', {
            method: 'POST',
            body: JSON.stringify({
                partner_id,
                amount,
                payment_method,
                transaction_id,
                payment_date,
                remarks
            })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to record payout');

        showToast('Partner payment recorded successfully', 'success');
        closeRecordPaymentModal();
        loadPartnerPayments();
        loadPartnerOverview();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/**
 * 8. Financial Reports
 */
async function loadPartnerReports() {
    const tbody = document.getElementById('reports-summary-tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-slate-400">Loading reports...</td></tr>`;

    try {
        const res = await authFetch('/api/admin/partners');
        const json = await res.json();
        if (!json.success) throw new Error('Failed to load partners');

        const partners = json.data || [];
        if (partners.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-slate-400">No partner records found.</td></tr>`;
            return;
        }

        tbody.innerHTML = partners.map(p => {
            const s = p.summary || {};
            return `
                <tr class="hover:bg-slate-50 transition-colors">
                    <td class="p-3 font-bold text-slate-900">${escapeHtml(p.name)} <span class="text-[10px] text-slate-400 font-mono">(${escapeHtml(p.partner_id || p.id)})</span></td>
                    <td class="p-3 text-[11px] font-bold text-slate-700">${escapeHtml((p.assigned_hostels || []).join(', ') || 'None')}</td>
                    <td class="p-3 text-right font-medium text-purple-700">${formatPartnerCurrency(p.investment_amount || 0)}</td>
                    <td class="p-3 text-right font-black text-[#0066cc]">${formatPartnerCurrency(s.revenue || 0)}</td>
                    <td class="p-3 text-right font-bold text-emerald-800">${formatPartnerCurrency(s.net_profit || 0)}</td>
                    <td class="p-3 text-right font-black text-amber-900">${formatPartnerCurrency(s.partner_profit_share || 0)}</td>
                    <td class="p-3 text-right font-medium text-emerald-700">${formatPartnerCurrency(s.total_paid || 0)}</td>
                    <td class="p-3 text-right font-black text-rose-700">${formatPartnerCurrency(s.pending_payment || 0)}</td>
                </tr>
            `;
        }).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-rose-500 font-bold">${escapeHtml(e.message)}</td></tr>`;
    }
}

function exportOwnerReportsCSV() {
    authFetch('/api/admin/partners')
        .then(r => r.json())
        .then(json => {
            const partners = json.data || [];
            const rows = [
                ['LPUQuick Partnership Management Report'],
                ['Export Date', new Date().toISOString()],
                [],
                ['Partner Name', 'Partner ID', 'Email', 'Phone', 'Assigned Hostels', 'Investment', 'Delivered Revenue', 'Net Profit', 'Partner Profit Share', 'Total Paid', 'Pending Balance', 'Status']
            ];

            partners.forEach(p => {
                const s = p.summary || {};
                rows.push([
                    p.name,
                    p.partner_id || p.id,
                    p.email,
                    p.phone || '',
                    (p.assigned_hostels || []).join('; '),
                    p.investment_amount || 0,
                    s.revenue || 0,
                    s.net_profit || 0,
                    s.partner_profit_share || 0,
                    s.total_paid || 0,
                    s.pending_payment || 0,
                    p.status || 'ACTIVE'
                ]);
            });

            const csvContent = '\uFEFF' + rows.map(e => e.map(cell => escapeCsvCell(cell)).join(',')).join('\n');
            const csvBlob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const blobUrl = URL.createObjectURL(csvBlob);
            const link = document.createElement('a');
            link.setAttribute('href', blobUrl);
            link.setAttribute('download', `LPUQuick_Partnership_Report_${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(blobUrl);

            showToast('Partnership report CSV exported', 'success');
        })
        .catch(err => showToast(err.message, 'error'));
}

// Auto-initialize partner hostel checklist on ready
function initAddPartnerViewOnLoad() {
    try {
        if (typeof initAddPartnerView === 'function') initAddPartnerView();
    } catch (e) {}
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAddPartnerViewOnLoad);
} else {
    initAddPartnerViewOnLoad();
}

// =========================================================================
// ORDER MODE MANAGEMENT & TAKEAWAY FEE CONTROLLER
// =========================================================================

let activeOrderModeSettings = null;

/**
 * 1. Load Order Mode Management view data
 */
async function loadOrderModeManagement() {
    try {
        const res = await (typeof authFetch === 'function' ? authFetch : fetch)('/api/order-mode/admin');
        const json = await res.json();
        if (!json.success || !json.data) throw new Error(json.error || 'Failed to load order mode settings');

        activeOrderModeSettings = json.data;
        const g = activeOrderModeSettings.global || {};

        // Update Global Toggles & Status Pills
        const delToggle = document.getElementById('global-delivery-toggle');
        if (delToggle) delToggle.checked = Boolean(g.delivery_enabled);

        const delPill = document.getElementById('global-delivery-status-pill');
        if (delPill) {
            if (g.delivery_enabled) {
                delPill.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300';
                delPill.textContent = 'Active Across Campus';
            } else {
                delPill.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300';
                delPill.textContent = 'Delivery Disabled Globally';
            }
        }

        const takToggle = document.getElementById('global-takeaway-toggle');
        if (takToggle) takToggle.checked = Boolean(g.takeaway_enabled);

        const takPill = document.getElementById('global-takeaway-status-pill');
        if (takPill) {
            if (g.takeaway_enabled) {
                takPill.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300';
                takPill.textContent = 'Active Across Campus';
            } else {
                takPill.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300';
                takPill.textContent = 'Takeaway Disabled Globally';
            }
        }

        // Render 14 Campus Store Cards Grid
        renderStoreModesTable();

        // Load Real-time Analytics
        loadOrderModeAnalytics();
    } catch (err) {
        console.error('[OrderMode Load Error]:', err);
        showToast(err.message, 'error');
    }
}

/**
 * 2. Render Store-Level Settings Cards Grid & Table
 */
function renderStoreModesTable() {
    if (!activeOrderModeSettings) return;

    const grid = document.getElementById('store-order-mode-grid');
    const tbody = document.getElementById('store-modes-tbody');
    const stores = activeOrderModeSettings.stores || {};
    const hostelKeys = Object.keys(stores);

    if (hostelKeys.length === 0) {
        if (grid) grid.innerHTML = '<div class="col-span-full py-12 text-center text-slate-400 text-xs font-semibold">No campus stores found.</div>';
        if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400">No stores found.</td></tr>';
        return;
    }

    // Render Grid Cards if container exists
    if (grid) {
        grid.innerHTML = hostelKeys.map(hId => {
            const s = stores[hId] || {};
            const isDel = s.delivery_enabled !== false;
            const isTak = s.takeaway_enabled !== false;
            const hasCustomFee = (s.maintenance_fee_amount !== null && s.maintenance_fee_amount !== undefined && s.maintenance_fee_amount !== '');
            const feeInfo = hasCustomFee
                ? (s.maintenance_fee_type === 'percentage' ? s.maintenance_fee_amount + '%' : '₹' + s.maintenance_fee_amount)
                : 'Global (₹' + (activeOrderModeSettings.global?.maintenance_fee_amount ?? 2) + ')';

            const storeName = s.store_name || s.name || ('LPUQuick ' + hId + ' Store');
            const pickupAddr = s.pickup_address || s.address || ('Ground Floor Lift Lobby, ' + hId + ', LPU Campus');
            const contactPhone = s.pickup_contact || s.phone || '+91 98765 43210';
            const hours = s.pickup_hours || s.hours || '8:00 PM - 3:30 AM';
            const mapsUrl = s.pickup_maps_url || s.maps_url || `https://maps.google.com/?q=${encodeURIComponent(hId + ' LPU Phagwara')}`;

            return `
                <div class="store-mode-card p-5 rounded-3xl bg-white border border-[#DADCE0] shadow-xs flex flex-col justify-between hover:border-[#0066cc] transition-all" data-hostel="${escapeHtml(hId)}" data-search="${escapeHtml(`${hId} ${storeName} ${pickupAddr}`)}">
                    <div>
                        <div class="flex items-center justify-between mb-3">
                            <span class="px-2.5 py-1 rounded-xl bg-slate-900 text-white font-black text-xs font-mono shadow-2xs">${escapeHtml(hId)}</span>
                            <span class="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${isDel && isTak ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : (!isDel && !isTak ? 'bg-rose-100 text-rose-800 border border-rose-300' : 'bg-blue-100 text-blue-800 border border-blue-300')}">
                                ${isDel && isTak ? 'Both Active' : (isDel ? 'Delivery Only' : (isTak ? 'Takeaway Only' : 'Closed'))}
                            </span>
                        </div>

                        <h3 class="font-black text-slate-900 text-sm">${escapeHtml(storeName)}</h3>
                        <p class="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed" title="${escapeHtml(pickupAddr)}">📍 ${escapeHtml(pickupAddr)}</p>

                        <div class="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-medium">
                            <a href="tel:${escapeHtml(String(contactPhone).replace(/[^0-9+\s-]/g, ''))}" class="text-emerald-700 hover:underline">📞 ${escapeHtml(contactPhone)}</a>
                            <span>⏰ ${escapeHtml(hours)}</span>
                        </div>

                        <!-- Availability Switches -->
                        <div class="mt-4 pt-3 border-t border-slate-100 space-y-3">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <span>🛵</span>
                                    <span>Home Delivery</span>
                                </span>
                                <label class="relative inline-flex items-center cursor-pointer">
                                    <input type="checkbox" ${isDel ? 'checked' : ''} onchange="toggleStoreOrderMode('${escapeJsArg(hId)}', 'delivery', this.checked)" class="sr-only peer">
                                    <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                </label>
                            </div>

                            <div class="flex items-center justify-between">
                                <span class="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <span>🛍️</span>
                                    <span>Takeaway Pickup</span>
                                </span>
                                <label class="relative inline-flex items-center cursor-pointer">
                                    <input type="checkbox" ${isTak ? 'checked' : ''} onchange="toggleStoreOrderMode('${hId}', 'takeaway', this.checked)" class="sr-only peer">
                                    <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                                </label>
                            </div>
                        </div>
                    </div>

                    <!-- Actions & Fee -->
                    <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span class="text-[10px] font-black text-amber-900 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
                            Fee: ${feeInfo}
                        </span>
                        <div class="flex items-center gap-1.5">
                            ${mapsUrl ? `
                                <a href="${escapeHtml(safeUrl(mapsUrl, 'https://maps.google.com'))}" target="_blank" rel="noopener noreferrer" class="p-1.5 text-slate-500 hover:text-blue-600 rounded-lg hover:bg-slate-100 transition-colors" title="Google Maps Directions">
                                    <span class="material-symbols-outlined text-base">near_me</span>
                                </a>
                            ` : ''}
                            <button onclick="openEditStoreModal('${escapeJsArg(hId)}')" class="px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-bold rounded-xl text-xs flex items-center gap-1 transition-all cursor-pointer">
                                <span class="material-symbols-outlined text-sm">edit</span>
                                <span>Configure</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Render Table if container exists
    if (tbody) {
        tbody.innerHTML = hostelKeys.map(hId => {
            const s = stores[hId] || {};
            const isDel = s.delivery_enabled !== false;
            const isTak = s.takeaway_enabled !== false;
            const safeHostelAttr = escapeJsArg(hId);
            const feeInfo = (s.maintenance_fee_amount !== null && s.maintenance_fee_amount !== undefined)
                ? (s.maintenance_fee_type === 'percentage' ? escapeHtml(s.maintenance_fee_amount) + '%' : '₹' + escapeHtml(s.maintenance_fee_amount))
                : '<span class="text-slate-400 text-[11px] italic">Global (₹' + escapeHtml(activeOrderModeSettings.global?.maintenance_fee_amount ?? 2) + ')</span>';

            return `
                <tr class="hover:bg-slate-50 transition-colors border-b border-slate-100">
                    <td class="p-3.5 font-mono font-black">${escapeHtml(hId)}</td>
                    <td class="p-3.5 font-bold">${escapeHtml(s.store_name || s.name || ('LPUQuick ' + hId))}</td>
                    <td class="p-3.5 text-center">
                        <input type="checkbox" ${isDel ? 'checked' : ''} onchange="toggleStoreOrderMode('${safeHostelAttr}', 'delivery', this.checked)">
                    </td>
                    <td class="p-3.5 text-center">
                        <input type="checkbox" ${isTak ? 'checked' : ''} onchange="toggleStoreOrderMode('${safeHostelAttr}', 'takeaway', this.checked)">
                    </td>
                    <td class="p-3.5 text-center">${feeInfo}</td>
                    <td class="p-3.5 text-right">
                        <button onclick="openEditStoreModal('${safeHostelAttr}')" class="px-2.5 py-1 bg-slate-100 rounded-lg text-xs font-bold">Edit</button>
                    </td>
                </tr>
            `;
        }).join('');
    }
}

/**
 * Filter Store Cards via Search input
 */
function filterStoreModeCards(query) {
    const q = (query || '').toLowerCase().trim();
    document.querySelectorAll('.store-mode-card').forEach(card => {
        const text = (card.dataset.search || card.textContent || '').toLowerCase();
        card.classList.toggle('hidden', !text.includes(q));
    });
}
window.filterStoreModeCards = filterStoreModeCards;

/**
 * 3. Toggle Global Delivery or Takeaway
 */
async function toggleGlobalOrderMode(mode, enabled) {
    try {
        const payload = {};
        if (mode === 'delivery') payload.delivery_enabled = Boolean(enabled);
        if (mode === 'takeaway') payload.takeaway_enabled = Boolean(enabled);

        const res = await (typeof authFetch === 'function' ? authFetch : fetch)('/api/order-mode/admin/global', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to update global mode');

        showToast(`Campus ${mode === 'delivery' ? 'Home Delivery' : 'Takeaway Pickup'} ${enabled ? 'ENABLED' : 'DISABLED'} successfully!`, 'success');
        loadOrderModeManagement();
    } catch (err) {
        showToast(err.message, 'error');
        loadOrderModeManagement();
    }
}

/**
 * 4. Toggle Store-Level Delivery or Takeaway
 */
async function toggleStoreOrderMode(hostelId, mode, enabled) {
    try {
        const payload = {};
        if (mode === 'delivery') payload.delivery_enabled = Boolean(enabled);
        if (mode === 'takeaway') payload.takeaway_enabled = Boolean(enabled);

        const res = await (typeof authFetch === 'function' ? authFetch : fetch)(`/api/order-mode/admin/store/${encodeURIComponent(hostelId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to update store mode');

        showToast(`${hostelId} ${mode === 'delivery' ? 'Delivery' : 'Takeaway'} updated!`, 'success');
        if (activeOrderModeSettings && activeOrderModeSettings.stores && activeOrderModeSettings.stores[hostelId]) {
            if (mode === 'delivery') activeOrderModeSettings.stores[hostelId].delivery_enabled = Boolean(enabled);
            if (mode === 'takeaway') activeOrderModeSettings.stores[hostelId].takeaway_enabled = Boolean(enabled);
        }
        renderStoreModesTable();
    } catch (err) {
        showToast(err.message, 'error');
        loadOrderModeManagement();
    }
}

/**
 * 5. Open Modal to Edit Store Pickup Address, Contact, & Fee Overrides
 */
function openEditStoreModal(hostelId) {
    if (!activeOrderModeSettings || !activeOrderModeSettings.stores) return;
    const s = activeOrderModeSettings.stores[hostelId];
    if (!s) return;

    document.getElementById('edit-store-hostel-id').value = hostelId;
    
    const titleEl = document.getElementById('modal-store-title');
    if (titleEl) titleEl.textContent = `Configure ${hostelId} Store Settings`;

    const subEl = document.getElementById('modal-store-subtitle');
    if (subEl) subEl.textContent = `Hostel Dark Store & Counter Pickup Details for ${hostelId}`;

    const nameEl = document.getElementById('edit-store-name');
    if (nameEl) nameEl.value = s.store_name || s.name || ('LPUQuick ' + hostelId + ' Dark Store');

    const phoneEl = document.getElementById('edit-store-phone') || document.getElementById('edit-store-contact');
    if (phoneEl) phoneEl.value = s.pickup_contact || s.phone || '+91 98765 43210';

    const addrEl = document.getElementById('edit-store-address');
    if (addrEl) addrEl.value = s.pickup_address || s.address || '';

    const hoursEl = document.getElementById('edit-store-hours');
    if (hoursEl) hoursEl.value = s.pickup_hours || s.hours || '8:00 PM - 3:30 AM';

    const mapsEl = document.getElementById('edit-store-maps-url');
    if (mapsEl) mapsEl.value = s.pickup_maps_url || s.maps_url || '';

    const delEl = document.getElementById('edit-store-delivery-enabled');
    if (delEl) delEl.checked = s.delivery_enabled !== false;

    const takEl = document.getElementById('edit-store-takeaway-enabled');
    if (takEl) takEl.checked = s.takeaway_enabled !== false;

    const feeAmtEl = document.getElementById('edit-store-fee-amount');
    const feeTypeEl = document.getElementById('edit-store-fee-type');
    if (feeAmtEl) feeAmtEl.value = (s.maintenance_fee_amount !== null && s.maintenance_fee_amount !== undefined) ? s.maintenance_fee_amount : '';
    if (feeTypeEl) feeTypeEl.value = s.maintenance_fee_type || '';

    document.getElementById('modal-edit-store-settings').classList.remove('hidden');
}

function closeEditStoreModal() {
    const m = document.getElementById('modal-edit-store-settings');
    if (m) m.classList.add('hidden');
}

/**
 * 6. Submit Store Pickup Settings
 */
async function submitEditStoreSettings(e) {
    if (e && e.preventDefault) e.preventDefault();
    const hostelId = document.getElementById('edit-store-hostel-id').value;
    if (!hostelId) return;

    const store_name = document.getElementById('edit-store-name')?.value?.trim();
    const phoneEl = document.getElementById('edit-store-phone') || document.getElementById('edit-store-contact');
    const pickup_contact = phoneEl?.value?.trim() || '';
    const pickup_address = document.getElementById('edit-store-address')?.value?.trim() || '';
    const pickup_hours = document.getElementById('edit-store-hours')?.value?.trim() || '';
    const pickup_maps_url = document.getElementById('edit-store-maps-url')?.value?.trim() || '';
    const delivery_enabled = document.getElementById('edit-store-delivery-enabled')?.checked ?? true;
    const takeaway_enabled = document.getElementById('edit-store-takeaway-enabled')?.checked ?? true;

    const feeAmtRaw = document.getElementById('edit-store-fee-amount')?.value?.trim() || '';
    const feeTypeRaw = document.getElementById('edit-store-fee-type')?.value?.trim() || '';

    const payload = {
        store_name,
        name: store_name,
        pickup_address,
        address: pickup_address,
        pickup_contact,
        phone: pickup_contact,
        pickup_hours,
        hours: pickup_hours,
        pickup_maps_url,
        maps_url: pickup_maps_url,
        delivery_enabled,
        takeaway_enabled,
        maintenance_fee_amount: feeAmtRaw !== '' ? Number(feeAmtRaw) : null,
        maintenance_fee_type: feeTypeRaw !== '' ? feeTypeRaw : null
    };

    try {
        const res = await (typeof authFetch === 'function' ? authFetch : fetch)(`/api/order-mode/admin/store/${encodeURIComponent(hostelId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to save store settings');

        showToast(`Settings for ${hostelId} saved successfully!`, 'success');
        closeEditStoreModal();
        loadOrderModeManagement();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/**
 * 7. Test Google Maps Link in Modal
 */
function testStoreMapsUrl() {
    const rawUrl = document.getElementById('edit-store-maps-url')?.value?.trim();
    if (!rawUrl) {
        showToast('Please enter a Google Maps URL first', 'warning');
        return;
    }
    const cleanUrl = safeUrl(rawUrl, '');
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
        showToast('Please enter a valid http/https Google Maps URL', 'warning');
        return;
    }
    window.open(cleanUrl, '_blank', 'noopener,noreferrer');
}

/**
 * 8. Load Takeaway Fee Settings View
 */
async function loadTakeawayFeeSettings() {
    try {
        const res = await (typeof authFetch === 'function' ? authFetch : fetch)('/api/order-mode/admin');
        const json = await res.json();
        if (!json.success || !json.data) throw new Error(json.error || 'Failed to load fee settings');

        activeOrderModeSettings = json.data;
        const g = activeOrderModeSettings.global || {};

        const feeEnabledEl = document.getElementById('fee-config-enabled') || document.getElementById('global-fee-enabled');
        if (feeEnabledEl) feeEnabledEl.checked = g.maintenance_fee_enabled !== false;

        const feeAmtEl = document.getElementById('fee-config-amount') || document.getElementById('global-fee-amount');
        if (feeAmtEl) feeAmtEl.value = (g.maintenance_fee_amount !== undefined && g.maintenance_fee_amount !== null) ? g.maintenance_fee_amount : 2;

        const feeType = g.maintenance_fee_type || 'fixed';
        const radio = document.querySelector(`input[name="fee_type"][value="${feeType}"]`);
        if (radio) radio.checked = true;

        onFeeTypeChange(feeType);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/**
 * 9. Handle Fee Type selection change (Fixed vs Percentage)
 */
function onFeeTypeChange(type) {
    const feeType = type || document.querySelector('input[name="fee_type"]:checked')?.value || document.getElementById('global-fee-type')?.value || 'fixed';
    
    const fixedLabel = document.getElementById('label-fee-type-fixed');
    const pctLabel = document.getElementById('label-fee-type-percentage');
    if (fixedLabel && pctLabel) {
        if (feeType === 'fixed') {
            fixedLabel.className = 'p-3 rounded-2xl border-2 border-amber-500 bg-amber-50/40 cursor-pointer flex items-center gap-2.5 transition-all';
            pctLabel.className = 'p-3 rounded-2xl border border-slate-200 bg-white cursor-pointer flex items-center gap-2.5 transition-all';
        } else {
            pctLabel.className = 'p-3 rounded-2xl border-2 border-amber-500 bg-amber-50/40 cursor-pointer flex items-center gap-2.5 transition-all';
            fixedLabel.className = 'p-3 rounded-2xl border border-slate-200 bg-white cursor-pointer flex items-center gap-2.5 transition-all';
        }
    }

    const badge = document.getElementById('fee-amount-unit-badge');
    if (badge) badge.textContent = feeType === 'percentage' ? '%' : '₹';

    const labelText = document.getElementById('label-fee-amount-text');
    if (labelText) labelText.textContent = `Maintenance Fee Amount (${feeType === 'percentage' ? '%' : '₹'}) *`;

    updateFeePreview();
}

/**
 * 10. Update Live Bill Calculation Simulator Preview
 */
function updateFeePreview() {
    const enabledEl = document.getElementById('fee-config-enabled') || document.getElementById('global-fee-enabled');
    const enabled = enabledEl ? enabledEl.checked : true;

    const feeType = document.querySelector('input[name="fee_type"]:checked')?.value || document.getElementById('global-fee-type')?.value || 'fixed';
    const amountEl = document.getElementById('fee-config-amount') || document.getElementById('global-fee-amount');
    const feeAmt = parseFloat(amountEl?.value) || 0;

    const subtotal = 150;
    let fee = 0;
    if (enabled) {
        if (feeType === 'percentage') {
            fee = Math.round(subtotal * (feeAmt / 100));
        } else {
            fee = feeAmt;
        }
    }
    const total = subtotal + fee;

    const simFee = document.getElementById('preview-sim-fee') || document.getElementById('preview-fee-amount');
    if (simFee) simFee.textContent = (fee > 0 ? '+₹' : '₹') + fee.toFixed(2);

    const simTotal = document.getElementById('preview-sim-total') || document.getElementById('preview-total-amount');
    if (simTotal) simTotal.textContent = '₹' + total.toFixed(2);
}

/**
 * 11. Save Global Fee Settings
 */
async function saveGlobalFeeSettings(e) {
    if (e && e.preventDefault) e.preventDefault();
    const enabledEl = document.getElementById('fee-config-enabled') || document.getElementById('global-fee-enabled');
    const maintenance_fee_enabled = enabledEl ? enabledEl.checked : true;

    const amountEl = document.getElementById('fee-config-amount') || document.getElementById('global-fee-amount');
    const maintenance_fee_amount = parseFloat(amountEl?.value) || 0;

    const feeType = document.querySelector('input[name="fee_type"]:checked')?.value || document.getElementById('global-fee-type')?.value || 'fixed';

    try {
        const res = await (typeof authFetch === 'function' ? authFetch : fetch)('/api/order-mode/admin/global', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                maintenance_fee_enabled,
                maintenance_fee_amount,
                maintenance_fee_type: feeType
            })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to save fee settings');

        showToast('Takeaway fee settings updated successfully!', 'success');
        loadTakeawayFeeSettings();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/**
 * 12. Load Delivery vs Takeaway Real-time Analytics
 */
async function loadOrderModeAnalytics() {
    try {
        const res = await (typeof authFetch === 'function' ? authFetch : fetch)('/api/order-mode/analytics');
        const json = await res.json();
        if (!json.success || !json.data) return;

        const d = json.data;
        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        const totalOrders = (d.total_orders || 0).toLocaleString();
        const delOrders = (d.delivery_orders || 0).toLocaleString();
        const takOrders = (d.takeaway_orders || 0).toLocaleString();
        const delRev = '₹' + (d.delivery_revenue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
        const takRev = '₹' + (d.takeaway_revenue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
        const combRev = '₹' + (d.combined_revenue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
        const takFees = '₹' + (d.takeaway_fees_collected || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

        setVal('an-total-orders', totalOrders);
        setVal('an-delivery-orders', delOrders);
        setVal('an-takeaway-orders', takOrders);
        setVal('an-delivery-revenue', delRev);
        setVal('an-takeaway-revenue', takRev);
        setVal('an-takeaway-fees', takFees);

        setVal('om-kpi-total-orders', totalOrders);
        setVal('om-kpi-delivery-orders', delOrders);
        setVal('om-kpi-takeaway-orders', takOrders);
        setVal('om-kpi-delivery-revenue', delRev);
        setVal('om-kpi-takeaway-revenue', takRev);
        setVal('om-kpi-combined-revenue', combRev);
        setVal('om-kpi-takeaway-fees', takFees);
    } catch (e) {
        console.warn('[OrderMode Analytics]:', e);
    }
}

// Bind Order Mode functions to window
window.loadOrderModeManagement = loadOrderModeManagement;
window.renderStoreModesTable = renderStoreModesTable;
window.filterStoreModeCards = filterStoreModeCards;
window.toggleGlobalOrderMode = toggleGlobalOrderMode;
window.toggleStoreOrderMode = toggleStoreOrderMode;
window.openEditStoreModal = openEditStoreModal;
window.closeEditStoreModal = closeEditStoreModal;
window.submitEditStoreSettings = submitEditStoreSettings;
window.testStoreMapsUrl = testStoreMapsUrl;
window.loadTakeawayFeeSettings = loadTakeawayFeeSettings;
window.onFeeTypeChange = onFeeTypeChange;
window.updateFeePreview = updateFeePreview;
window.saveGlobalFeeSettings = saveGlobalFeeSettings;
window.loadOrderModeAnalytics = loadOrderModeAnalytics;
