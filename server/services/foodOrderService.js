const fs = require('fs');
const path = require('path');
const os = require('os');
const { getSupabaseClient } = require('../supabase');
const supabaseDb = require('../db/supabaseDb');
const cache = require('../cache');
const { getRiderStatus, setRiderStatus } = require('./riderAvailability');
const { broadcastFoodOrderPlaced, broadcastFoodStatusUpdate, broadcastFoodOrderRejected, broadcastStatusUpdate, broadcast } = require('../realtime');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'food_config.json');
const META_FILE = path.join(DATA_DIR, 'food_orders_meta.json');
const COOK_AVAIL_FILE = path.join(DATA_DIR, 'cook_availability.json');
const TMP_META_FILE = path.join(os.tmpdir(), 'lpuquick_food_orders_meta.json');
const TMP_COOK_AVAIL_FILE = path.join(os.tmpdir(), 'lpuquick_cook_availability.json');

const KITCHEN_STATUSES = [
    'New Order',
    'Pending Assignment',
    'Pending Cook Acceptance',
    'Assigned to Cook',
    'Rejected by Cook',
    'Accepted by Cook',
    'Preparing',
    'Cooking',
    'Ready for Delivery',
    'Ready for Pickup',
    'Picked Up / Delivered',
    'Cancelled'
];

const COOK_WORKLOAD_STATUSES = new Set([
    'Pending Cook Acceptance',
    'Assigned to Cook',
    'Accepted to Cook',
    'Accepted by Cook',
    'Preparing',
    'Cooking'
]);

const ACTIVE_KITCHEN_STATUSES = new Set([
    'New Order',
    'Pending Assignment',
    'Pending Cook Acceptance',
    'Assigned to Cook',
    'Rejected by Cook',
    'Accepted by Cook',
    'Preparing',
    'Cooking',
    'Ready for Delivery',
    'Ready for Pickup'
]);

const TERMINAL_STATUSES = new Set([
    'Picked Up / Delivered',
    'Cancelled'
]);

const VALID_TRANSITIONS = {
    'New Order': ['Pending Assignment', 'Pending Cook Acceptance', 'Cancelled'],
    'Pending Assignment': ['Pending Cook Acceptance', 'Cancelled'],
    'Pending Cook Acceptance': ['Accepted by Cook', 'Rejected by Cook', 'Cancelled'],
    'Assigned to Cook': ['Accepted by Cook', 'Rejected by Cook', 'Cancelled'],
    'Rejected by Cook': ['Pending Assignment', 'Pending Cook Acceptance', 'Cancelled'],
    'Accepted by Cook': ['Preparing', 'Cooking', 'Cancelled'],
    'Preparing': ['Cooking', 'Ready for Delivery', 'Ready for Pickup', 'Cancelled'],
    'Cooking': ['Ready for Delivery', 'Ready for Pickup', 'Cancelled'],
    'Ready for Delivery': ['Picked Up / Delivered', 'Cancelled'],
    'Ready for Pickup': ['Picked Up / Delivered', 'Cancelled'],
    'Picked Up / Delivered': [],
    'Cancelled': []
};

const VALID_COOK_AVAILABILITY = ['Available', 'Busy', 'Offline'];

let _cachedConfig = null;
let _lastConfigSync = 0;
let _cachedFoodMeta = null;
let _lastMetaSync = 0;
let _lastMetaUpdatedAt = null;
let _lastMetaFullFetchAt = 0;
let _activeMetaWrites = 0;
let _inFlightMetaSync = null;
let _cachedCookAvailability = null;
let _lastCookAvailSync = 0;

// In-memory per-order mutex to serialize concurrent transitions and prevent duplicate processing
const _orderMutexChains = new Map();

function withOrderFoodLock(orderId, fn) {
    const lockKey = canonicalOrderKey(orderId) || String(orderId || 'default');
    const prev = _orderMutexChains.get(lockKey) || Promise.resolve();
    const run = prev.catch(() => { }).then(() => fn());
    const cleanup = run.then(
        () => {
            if (_orderMutexChains.get(lockKey) === cleanup) _orderMutexChains.delete(lockKey);
        },
        () => {
            if (_orderMutexChains.get(lockKey) === cleanup) _orderMutexChains.delete(lockKey);
        }
    );
    _orderMutexChains.set(lockKey, cleanup);
    return run;
}

function canonicalOrderKey(orderId) {
    return String(orderId || '').replace(/^#/, '').replace(/^order_/i, '').trim().toLowerCase();
}

function normalizeHostelId(rawHostel) {
    if (!rawHostel || rawHostel === 'all' || rawHostel === 'ALL') return null;
    const str = String(rawHostel).trim().toUpperCase();
    const match = str.match(/^(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i) || str.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
    if (match) {
        return `${match[1].toUpperCase()}-${match[2]}`;
    }
    if (str === 'UNIMALL') return 'UniMall';
    return str.replace(/[\[\]]/g, '').trim() || null;
}

function extractHostelAndRoom(orderLike = {}) {
    const rawHostel = orderLike.hostel_id || '';
    const addr = String(orderLike.delivery_address || '');
    const roomMatch = addr.match(/room\s*[:#-]?\s*([a-zA-Z0-9\-\/]+)/i) || addr.match(/flat\s*[:#-]?\s*([a-zA-Z0-9\-\/]+)/i);
    const hostelFromAddr = addr.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
    const hostelId = normalizeHostelId(rawHostel) || (hostelFromAddr ? `${hostelFromAddr[1].toUpperCase()}-${hostelFromAddr[2]}` : 'BH-13');
    const roomNumber = orderLike.room_number || (roomMatch ? roomMatch[1] : (/takeaway/i.test(addr) ? 'Store Pickup' : 'N/A'));
    return { hostelId, roomNumber };
}

function normalizeFoodStatus(rawStatus) {
    const s = String(rawStatus || '').trim().toLowerCase();
    if (!s || s === 'new' || s === 'new order' || s === 'order placed' || s === 'placed') {
        return 'New Order';
    }
    if (s === 'pending' || s === 'pending assignment' || s === 'unassigned') {
        return 'Pending Assignment';
    }
    if (
        s === 'pending cook acceptance' ||
        s === 'awaiting cook acceptance' ||
        s === 'waiting for cook' ||
        s === 'waiting for cook acceptance' ||
        s === 'assigned' ||
        s === 'assigned to cook'
    ) {
        return 'Pending Cook Acceptance';
    }
    if (s === 'rejected' || s === 'rejected by cook' || s === 'reject' || s === 'reject order') {
        return 'Rejected by Cook';
    }
    if (s === 'accepted' || s === 'accept' || s === 'accept order' || s === 'accepted by cook' || s === 'order confirmed' || s === 'confirmed') {
        return 'Accepted by Cook';
    }
    if (s === 'preparing' || s === 'prep' || s === 'in progress') {
        return 'Preparing';
    }
    if (s === 'cooking') {
        return 'Cooking';
    }
    if (s === 'ready for pickup') {
        return 'Ready for Pickup';
    }
    if (s === 'ready' || s === 'ready for delivery' || s === 'ready in kitchen' || s === 'out for delivery' || s === 'out_for_delivery') {
        return 'Ready for Delivery';
    }
    if (s === 'delivered' || s === 'completed' || s === 'picked up' || s === 'picked up / delivered') {
        return 'Picked Up / Delivered';
    }
    if (s === 'cancelled' || s === 'canceled') {
        return 'Cancelled';
    }
    return 'New Order';
}

function toMainOrderStatus(foodStatus) {
    const norm = normalizeFoodStatus(foodStatus);
    switch (norm) {
        case 'New Order':
        case 'Pending Assignment':
        case 'Pending Cook Acceptance':
        case 'Assigned to Cook':
        case 'Rejected by Cook':
            return 'Order Placed';
        case 'Accepted by Cook':
            return 'Order Confirmed';
        case 'Preparing':
        case 'Cooking':
            return 'Preparing';
        case 'Ready for Delivery':
        case 'Ready for Pickup':
            return 'Out for Delivery';
        case 'Picked Up / Delivered':
            return 'Delivered';
        case 'Cancelled':
            return 'Cancelled';
        default:
            return 'Order Placed';
    }
}

function getAvailableActionsForStatus(rawStatus) {
    const s = normalizeFoodStatus(rawStatus);
    if (s === 'Cancelled' || s === 'Picked Up / Delivered') {
        return [];
    }
    const nextStatuses = VALID_TRANSITIONS[s] || [];
    const labels = {
        'Accepted by Cook': 'Accept Order',
        'Rejected by Cook': 'Reject Order',
        'Preparing': 'Preparing',
        'Cooking': 'Start Cooking',
        'Ready for Delivery': 'Ready for Delivery',
        'Picked Up / Delivered': 'Mark Delivered',
        'Cancelled': 'Cancel Order'
    };
    return nextStatuses
        .filter(ns => labels[ns])
        .map(ns => ({ status: ns, label: labels[ns] }));
}

function normalizeCookAvailability(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (s === 'busy') return 'Busy';
    if (s === 'offline' || s === 'off_duty' || s === 'off duty' || s === 'false') return 'Offline';
    if (s === 'available' || s === 'active' || s === 'on_duty' || s === 'on duty' || s === 'online' || s === 'true') return 'Available';
    return 'Available';
}

// ============================================================
// CONFIGURATION MANAGEMENT (PERSISTED IN SUPABASE + DISK)
// ============================================================

function getDefaultConfig() {
    return {
        assignment_method: 'least_loaded', // 'least_loaded' | 'round_robin' | 'specific_cook'
        specific_cook_id: null,
        default_prep_time_minutes: 15,
        busy_threshold: 3,
        round_robin_index: 0,
        auto_assign_enabled: true,
        updated_at: new Date().toISOString()
    };
}

let _inFlightConfigSync = null;
let _inFlightCookAvailSync = null;

async function syncFoodConfigFromCloud(force = false) {
    if (!force && _cachedConfig && (Date.now() - _lastConfigSync < 15000)) {
        return _cachedConfig;
    }
    if (_inFlightConfigSync) {
        return _inFlightConfigSync;
    }
    const base = _cachedConfig || loadFoodConfigDiskOnly();
    const runConfigSync = async () => {
        try {
            const supabase = getSupabaseClient();
            if (supabase) {
                const { data, error } = await supabase
                    .from('app_availability')
                    .select('message')
                    .eq('id', 'food_config_registry')
                    .maybeSingle();
                if (!error && data && data.message) {
                    const parsed = JSON.parse(data.message);
                    if (parsed && typeof parsed === 'object') {
                        _cachedConfig = { ...getDefaultConfig(), ...parsed };
                        _lastConfigSync = Date.now();
                        if (!process.env.VERCEL) {
                            try {
                                if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
                                fs.writeFileSync(CONFIG_FILE, JSON.stringify(_cachedConfig, null, 2), 'utf8');
                            } catch (e) { }
                        }
                        return _cachedConfig;
                    }
                }
            }
        } catch (e) {
            console.warn('[Food Config Cloud Sync Note]:', e.message);
        }
        _cachedConfig = base;
        _lastConfigSync = Date.now();
        return _cachedConfig;
    };
    const p = runConfigSync().finally(() => {
        if (_inFlightConfigSync === p) _inFlightConfigSync = null;
    });
    _inFlightConfigSync = p;
    return p;
}

function loadFoodConfigDiskOnly() {
    try {
        if (fs.existsSync(CONFIG_FILE)) {
            const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
            return { ...getDefaultConfig(), ...JSON.parse(raw) };
        }
    } catch (e) {
        console.warn('[Food Config Read Note]:', e.message);
    }
    return getDefaultConfig();
}

function loadFoodConfig() {
    if (_cachedConfig) return _cachedConfig;
    _cachedConfig = loadFoodConfigDiskOnly();
    return _cachedConfig;
}

async function saveFoodConfig(cfg) {
    const merged = {
        ...getDefaultConfig(),
        ...(loadFoodConfig() || {}),
        ...(cfg || {}),
        updated_at: new Date().toISOString()
    };
    _cachedConfig = merged;
    _lastConfigSync = Date.now();

    if (!process.env.VERCEL) {
        try {
            if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf8');
        } catch (e) {
            console.warn('[Food Config Disk Save Note]:', e.message);
        }
    }

    try {
        const supabase = getSupabaseClient();
        if (supabase) {
            await supabase.from('app_availability').upsert([{
                id: 'food_config_registry',
                is_locked: false,
                lock_type: 'NONE',
                message: JSON.stringify(merged),
                updated_at: merged.updated_at
            }]);
        }
    } catch (e) {
        console.warn('[Food Config Cloud Save Note]:', e.message);
    }
    return merged;
}

// ============================================================
// COOK AVAILABILITY REGISTRY (Available | Busy | Offline)
// ============================================================

function loadCookAvailabilityDiskOnly() {
    if (_cachedCookAvailability) return _cachedCookAvailability;
    for (const file of [TMP_COOK_AVAIL_FILE, COOK_AVAIL_FILE]) {
        try {
            if (fs.existsSync(file)) {
                const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
                if (parsed && typeof parsed === 'object') {
                    _cachedCookAvailability = parsed;
                    return _cachedCookAvailability;
                }
            }
        } catch (e) { }
    }
    _cachedCookAvailability = {};
    return _cachedCookAvailability;
}

async function syncCookAvailabilityFromCloud(force = false) {
    if (!force && _cachedCookAvailability && (Date.now() - _lastCookAvailSync < 10000)) {
        return _cachedCookAvailability;
    }
    if (_inFlightCookAvailSync) {
        return _inFlightCookAvailSync;
    }
    const base = loadCookAvailabilityDiskOnly();
    const runCookAvailSync = async () => {
        try {
            const supabase = getSupabaseClient();
            if (supabase) {
                const { data, error } = await supabase
                    .from('app_availability')
                    .select('message')
                    .eq('id', 'cook_availability_registry')
                    .maybeSingle();
                if (!error && data && data.message) {
                    const parsed = JSON.parse(data.message);
                    if (parsed && typeof parsed === 'object') {
                        _cachedCookAvailability = { ...base, ...parsed };
                        _lastCookAvailSync = Date.now();
                        return _cachedCookAvailability;
                    }
                }
            }
        } catch (e) {
            console.warn('[Cook Availability Sync Note]:', e.message);
        }
        _cachedCookAvailability = base;
        _lastCookAvailSync = Date.now();
        return _cachedCookAvailability;
    };
    const p = runCookAvailSync().finally(() => {
        if (_inFlightCookAvailSync === p) _inFlightCookAvailSync = null;
    });
    _inFlightCookAvailSync = p;
    return p;
}

function getCookAvailability(cookId) {
    const reg = loadCookAvailabilityDiskOnly();
    const entry = reg && reg[cookId] ? reg[cookId] : null;
    const riderStatus = getRiderStatus(cookId);

    if (entry && VALID_COOK_AVAILABILITY.includes(entry.availability)) {
        // Respect explicit rider duty Offline if newer
        if (riderStatus === 'Offline' && entry.availability !== 'Offline') {
            const rTime = entry.updated_at ? new Date(entry.updated_at).getTime() : 0;
            if (!rTime) return { availability: 'Offline', mode: 'manual', updated_at: new Date().toISOString() };
        }
        return entry;
    }

    return {
        availability: riderStatus === 'Offline' ? 'Offline' : 'Available',
        mode: 'manual',
        updated_at: null
    };
}

async function setCookAvailability(cookId, availability, options = {}) {
    if (!cookId) throw new Error('cookId is required');
    const normAvail = normalizeCookAvailability(availability);
    const mode = options.mode === 'auto' ? 'auto' : 'manual';
    const updatedBy = options.updatedBy || 'System';
    const nowIso = new Date().toISOString();

    await syncCookAvailabilityFromCloud(true);
    const reg = { ...(loadCookAvailabilityDiskOnly() || {}) };
    reg[cookId] = {
        availability: normAvail,
        mode,
        updated_by: updatedBy,
        updated_at: nowIso
    };
    _cachedCookAvailability = reg;
    _lastCookAvailSync = Date.now();

    // Sync underlying riderAvailability cleanly (Busy remains Active on shift; Offline turns shift off)
    try {
        setRiderStatus(cookId, normAvail === 'Offline' ? 'Offline' : 'Active');
    } catch (e) { }

    try {
        if (!process.env.VERCEL) {
            if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(COOK_AVAIL_FILE, JSON.stringify(reg, null, 2), 'utf8');
        } else {
            fs.writeFileSync(TMP_COOK_AVAIL_FILE, JSON.stringify(reg, null, 2), 'utf8');
        }
    } catch (e) { }

    try {
        const supabase = getSupabaseClient();
        if (supabase) {
            await supabase.from('app_availability').upsert([{
                id: 'cook_availability_registry',
                is_locked: false,
                lock_type: 'COOK_AVAILABILITY',
                message: JSON.stringify(reg),
                updated_at: nowIso
            }]);
        }
    } catch (e) {
        console.warn('[Cook Availability Save Error]:', e.message);
    }

    try {
        broadcast('COOK_AVAILABILITY_CHANGED', {
            cook_id: cookId,
            availability: normAvail,
            mode,
            updated_by: updatedBy,
            updated_at: nowIso
        });
    } catch (e) { }

    return { cookId, ...reg[cookId] };
}

// ============================================================
// ORDER META REGISTRY + CAS SUPABASE CLOUD SYNC
// ============================================================

function loadFoodMeta() {
    if (_cachedFoodMeta) return _cachedFoodMeta;
    for (const file of [TMP_META_FILE, META_FILE]) {
        try {
            if (fs.existsSync(file)) {
                const raw = fs.readFileSync(file, 'utf8');
                _cachedFoodMeta = JSON.parse(raw) || {};
                return _cachedFoodMeta;
            }
        } catch (e) {
            console.warn('[Food Meta Read Note]:', e.message);
        }
    }
    _cachedFoodMeta = {};
    return _cachedFoodMeta;
}

async function syncFoodMetaFromCloud(force = false) {
    if (!_cachedFoodMeta) {
        _lastMetaUpdatedAt = null;
        _lastMetaFullFetchAt = 0;
    }
    if (!force && _cachedFoodMeta && (Date.now() - _lastMetaSync < 1000)) {
        return _cachedFoodMeta;
    }
    if (_inFlightMetaSync && _activeMetaWrites === 0) {
        return _inFlightMetaSync;
    }
    const runSync = async () => {
        try {
            const supabase = getSupabaseClient();
            if (supabase) {
                if (_cachedFoodMeta && _lastMetaUpdatedAt && _activeMetaWrites === 0 && (Date.now() - _lastMetaFullFetchAt < 120000)) {
                    try {
                        const { data: verRow, error: verErr } = await supabase
                            .from('app_availability')
                            .select('updated_at')
                            .eq('id', 'food_orders_registry')
                            .maybeSingle();

                        if (!verErr && verRow) {
                            if (verRow.message) {
                                const parsed = JSON.parse(verRow.message);
                                if (parsed && typeof parsed === 'object') {
                                    if (_activeMetaWrites === 0) _cachedFoodMeta = { ...parsed };
                                    _lastMetaUpdatedAt = verRow.updated_at || _lastMetaUpdatedAt;
                                    _lastMetaFullFetchAt = Date.now();
                                    _lastMetaSync = Date.now();
                                    return { ...parsed };
                                }
                            }
                            if (verRow.updated_at && verRow.updated_at === _lastMetaUpdatedAt) {
                                _lastMetaSync = Date.now();
                                return { ..._cachedFoodMeta };
                            }
                        }
                    } catch (verCheckErr) { }
                }

                const { data, error } = await supabase
                    .from('app_availability')
                    .select('message, updated_at')
                    .eq('id', 'food_orders_registry')
                    .maybeSingle();

                if (!error) {
                    if (data && data.message) {
                        const parsed = JSON.parse(data.message);
                        if (parsed && typeof parsed === 'object') {
                            // Never let a read in-flight during a local write clobber uncommitted order keys
                            if (_activeMetaWrites === 0) {
                                _cachedFoodMeta = { ...parsed };
                            }
                            _lastMetaUpdatedAt = data.updated_at || null;
                            _lastMetaFullFetchAt = Date.now();
                            _lastMetaSync = Date.now();
                            return { ...parsed };
                        }
                    } else if (data === null) {
                        const diskSeed = { ...(loadFoodMeta() || {}) };
                        if (_activeMetaWrites === 0) {
                            _cachedFoodMeta = diskSeed;
                        }
                        _lastMetaUpdatedAt = null;
                        _lastMetaFullFetchAt = Date.now();
                        _lastMetaSync = Date.now();
                        return diskSeed;
                    }
                }
            }
        } catch (e) {
            console.warn('[Food Meta Cloud Sync Note]:', e.message);
        }
        const baseMeta = { ...(loadFoodMeta() || {}) };
        if (_activeMetaWrites === 0) {
            _cachedFoodMeta = baseMeta;
        }
        _lastMetaSync = Date.now();
        return baseMeta;
    };

    const p = runSync().finally(() => {
        if (_inFlightMetaSync === p) _inFlightMetaSync = null;
    });
    _inFlightMetaSync = p;
    return p;
}

async function saveFoodMeta(meta, touchedOrderKeys = null) {
    // Capture caller's exact snapshot BEFORE awaiting Supabase so concurrent reads never wipe touched keys
    const localMetaSnapshot = (meta && typeof meta === 'object') ? { ...meta } : {};
    _cachedFoodMeta = localMetaSnapshot;
    _lastMetaSync = Date.now();

    if (!process.env.VERCEL) {
        try {
            if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(META_FILE, JSON.stringify(localMetaSnapshot, null, 2), 'utf8');
        } catch (e) { }
    } else {
        try {
            fs.writeFileSync(TMP_META_FILE, JSON.stringify(localMetaSnapshot, null, 2), 'utf8');
        } catch (e) { }
    }

    _activeMetaWrites++;
    try {
        const supabase = getSupabaseClient();
        if (supabase) {
            const MAX_RETRIES = 5;
            let savedToCloud = false;
            for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
                const { data: row, error: readErr } = await supabase
                    .from('app_availability')
                    .select('message, updated_at')
                    .eq('id', 'food_orders_registry')
                    .maybeSingle();

                if (readErr) break;

                let merged = {};
                if (row && row.message) {
                    try { merged = JSON.parse(row.message) || {}; } catch (e) { }
                }

                if (Array.isArray(touchedOrderKeys) && touchedOrderKeys.length > 0) {
                    for (const k of touchedOrderKeys) {
                        if (localMetaSnapshot[k] !== undefined) {
                            merged[k] = localMetaSnapshot[k];
                        } else {
                            delete merged[k];
                            const targetCanon = canonicalOrderKey(k);
                            for (const mk of Object.keys(merged)) {
                                if (canonicalOrderKey(mk) === targetCanon) {
                                    delete merged[mk];
                                }
                            }
                        }
                    }
                } else {
                    merged = { ...localMetaSnapshot };
                }

                const prevMs = Math.max(
                    row?.updated_at ? (new Date(row.updated_at).getTime() || 0) : 0,
                    _lastMetaUpdatedAt ? (new Date(_lastMetaUpdatedAt).getTime() || 0) : 0
                );
                const nowIso = new Date(Math.max(Date.now(), prevMs + 1)).toISOString();
                if (row) {
                    let query = supabase
                        .from('app_availability')
                        .update({ message: JSON.stringify(merged), updated_at: nowIso })
                        .eq('id', 'food_orders_registry');
                    // Use CAS on updated_at for first attempts, and force final merge on last retry so metadata is never lost
                    if (row.updated_at && attempt < MAX_RETRIES - 1) {
                        query = query.eq('updated_at', row.updated_at);
                    }
                    const { data: updated, error: updErr } = await query.select('id, updated_at').maybeSingle();
                    if (!updErr && updated) {
                        _cachedFoodMeta = merged;
                        _lastMetaUpdatedAt = updated.updated_at || nowIso;
                        _lastMetaFullFetchAt = Date.now();
                        _lastMetaSync = Date.now();
                        savedToCloud = true;
                        break;
                    }
                } else {
                    const { error: insErr } = await supabase.from('app_availability').insert([{
                        id: 'food_orders_registry',
                        is_locked: false,
                        lock_type: 'NONE',
                        message: JSON.stringify(merged),
                        updated_at: nowIso
                    }]);
                    if (!insErr) {
                        _cachedFoodMeta = merged;
                        _lastMetaUpdatedAt = nowIso;
                        _lastMetaFullFetchAt = Date.now();
                        _lastMetaSync = Date.now();
                        savedToCloud = true;
                        break;
                    }
                }
                await new Promise(r => setTimeout(r, 15 + Math.floor(Math.random() * 25)));
            }
            if (!savedToCloud) {
                console.warn('[Food Meta Cloud Save Warning]: Failed to commit touched keys to cloud after retries:', touchedOrderKeys);
            }
        }
    } catch (e) {
        console.warn('[Food Meta Cloud Save Note]:', e.message);
    } finally {
        _activeMetaWrites = Math.max(0, _activeMetaWrites - 1);
    }
}

if (!process.env.VERCEL && process.env.NODE_ENV !== 'test') {
    syncFoodConfigFromCloud().catch(() => { });
    syncCookAvailabilityFromCloud().catch(() => { });
    syncFoodMetaFromCloud().catch(() => { });
}

// ============================================================
// PRODUCT & ORDER FOOD CLASSIFICATION
// ============================================================

function isFoodProduct(item) {
    if (!item) return false;
    const prod = (item.products && typeof item.products === 'object') ? item.products : {};
    const cat = String(item.category || prod.category || '').toLowerCase().trim();
    const subcat = String(item.subcategory || prod.subcategory || '').toLowerCase().trim();
    const name = String(item.name || item.product_name || prod.name || '').toLowerCase().trim();

    // Packaged dark store grocery / snacks are NEVER cooked kitchen items
    if (cat === 'snacks & beverages' || cat === 'grocery' || cat.includes('instant snacks') || cat.includes('snacks & munchies')) {
        return false;
    }

    if (/top ramen|yippee|cup noodles|crax|hide & seek|parle|britannia|lays|lay's|chips|biscuit|namkeen|wafer|kurkure/i.test(name)) {
        return false;
    }

    if (Boolean(item.is_food_product) || Boolean(item.is_cooked) || Boolean(prod.is_food_product) || Boolean(prod.is_cooked)) {
        return true;
    }

    if (cat === "quick's instant food" || cat === "quicks instant food" || subcat === "quick's instant food" || subcat === "quicks instant food") {
        return true;
    }

    const tags = String(item.tags || prod.tags || '').toLowerCase();
    if (tags.includes("quick's instant food") || tags.includes('quicks instant food') || tags.includes('kitchen_food')) {
        return true;
    }

    if ((cat.includes('instant food') || cat.includes('kitchen')) && !cat.includes('snacks')) {
        return true;
    }

    return false;
}

// ============================================================
// STAFF / COOK AUTHORIZATION & WORKLOAD RESOLUTION
// ============================================================

function parseStaffRolesAndHostels(staff) {
    let rawDob = {};
    if (staff?.dob && typeof staff.dob === 'string' && staff.dob.trim().startsWith('{')) {
        try { rawDob = JSON.parse(staff.dob); } catch (e) { }
    }

    const rawRoles = [
        ...(Array.isArray(staff?.roles) ? staff.roles : []),
        ...(Array.isArray(rawDob?.roles) ? rawDob.roles : []),
        ...(staff?.role ? [staff.role] : [])
    ];
    const roles = Array.from(new Set(
        rawRoles.map(r => String(r || '').trim().toLowerCase()).filter(Boolean)
    ));
    const rawDobRoles = Array.isArray(rawDob?.roles)
        ? rawDob.roles.map(r => String(r || '').trim().toLowerCase()).filter(Boolean)
        : [];

    const rawHostels = [
        ...(Array.isArray(staff?.assigned_hostels) ? staff.assigned_hostels : []),
        ...(Array.isArray(rawDob?.assigned_hostels) ? rawDob.assigned_hostels : []),
        ...(staff?.assigned_hostel_id ? [staff.assigned_hostel_id] : []),
        ...(rawDob?.assigned_hostel_id ? [rawDob.assigned_hostel_id] : [])
    ];
    const assignedHostels = Array.from(new Set(
        rawHostels
            .map(h => normalizeHostelId(h))
            .filter(Boolean)
    ));

    const isOwner = Boolean(
        staff?.is_owner ||
        String(staff?.role || '').toLowerCase() === 'owner' ||
        roles.includes('owner') ||
        staff?.id === 'nivas_naidu_ad'
    );

    const hasExplicitCookRole = Boolean(
        (rawDobRoles.includes('cook') || rawDobRoles.includes('food_department') || rawDobRoles.includes('food')) ||
        (!isOwner && (roles.includes('cook') || roles.includes('food_department') || roles.includes('food')))
    );

    return {
        roles,
        assignedHostels,
        isOwner,
        hasExplicitCookRole,
        permissions: staff?.permissions || rawDob?.permissions || {}
    };
}

function isCookStaff(staff) {
    if (!staff) return false;
    if (staff.account_status && staff.account_status !== 'ACTIVE') return false;
    const { hasExplicitCookRole, isOwner, assignedHostels } = parseStaffRolesAndHostels(staff);
    // Super-admin/Owner only acts as cook if explicitly assigned hostels AND cook role, otherwise stays supervisor
    if (isOwner && assignedHostels.length === 0) return false;
    return hasExplicitCookRole;
}

function isCookAuthorizedForHostel(staff, targetHostel) {
    if (!staff || !targetHostel) return false;
    const cleanTarget = normalizeHostelId(targetHostel);
    if (!cleanTarget) return false;
    const { assignedHostels } = parseStaffRolesAndHostels(staff);
    if (assignedHostels.length === 0) return false;
    const targetNorm = cleanTarget.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return assignedHostels.some(h => h.toUpperCase().replace(/[^A-Z0-9]/g, '') === targetNorm);
}

function getCookActiveWorkloadMap(foodMeta = {}) {
    const counts = new Map();
    const seen = new Set();
    Object.values(foodMeta || {}).forEach(entry => {
        if (!entry) return;
        const cKey = canonicalOrderKey(entry.order_id);
        if (seen.has(cKey)) return;
        seen.add(cKey);
        const st = normalizeFoodStatus(entry.status || entry.food_status);
        if (entry.cook_id && COOK_WORKLOAD_STATUSES.has(st)) {
            counts.set(entry.cook_id, (counts.get(entry.cook_id) || 0) + 1);
        }
    });
    return counts;
}

async function resolveAssignedCook(targetHostel = null, options = {}) {
    try {
        const config = options.config || await syncFoodConfigFromCloud();
        if (config.auto_assign_enabled === false) return null;

        await syncCookAvailabilityFromCloud();
        const foodMeta = options.foodMeta || await syncFoodMetaFromCloud();
        const allStaff = options.allStaff || await supabaseDb.staff.getAllStaff();

        const normTargetHostel = normalizeHostelId(targetHostel) || 'BH-13';
        const eligibleCooks = (allStaff || []).filter(s => {
            if (!isCookStaff(s)) return false;
            if (!isCookAuthorizedForHostel(s, normTargetHostel)) return false;
            const availEntry = getCookAvailability(s.id);
            return availEntry.availability === 'Available';
        });

        if (eligibleCooks.length === 0) {
            return null;
        }

        const workloadMap = getCookActiveWorkloadMap(foodMeta);
        const maxPerCook = Math.max(1, Number(config.busy_threshold) || 3);
        const underCapacityCooks = eligibleCooks.filter(c => (workloadMap.get(c.id) || 0) < maxPerCook);
        const pool = underCapacityCooks.length > 0 ? underCapacityCooks : [];
        if (pool.length === 0) return null;

        if (config.assignment_method === 'specific_cook' && config.specific_cook_id) {
            const spec = pool.find(c => c.id === config.specific_cook_id);
            if (spec) return spec;
        }

        if (config.assignment_method === 'round_robin') {
            const idx = (config.round_robin_index || 0) % pool.length;
            const picked = pool[idx];
            await saveFoodConfig({ ...config, round_robin_index: (idx + 1) % pool.length });
            return picked;
        }

        // Default: least_loaded (lowest active workload; ties broken stably by id)
        const sorted = [...pool].sort((a, b) => {
            const diff = (workloadMap.get(a.id) || 0) - (workloadMap.get(b.id) || 0);
            if (diff !== 0) return diff;
            return String(a.id).localeCompare(String(b.id));
        });
        return sorted[0];
    } catch (err) {
        console.warn('[Cook Resolver Error]:', err.message);
        return null;
    }
}

async function recalculateCookAutoAvailability(cookId, foodMeta = null) {
    if (!cookId) return null;
    try {
        const config = await syncFoodConfigFromCloud();
        const threshold = Math.max(1, Number(config.busy_threshold) || 3);
        const meta = foodMeta || await syncFoodMetaFromCloud(true);
        const workloadMap = getCookActiveWorkloadMap(meta);
        const activeCount = workloadMap.get(cookId) || 0;
        const current = getCookAvailability(cookId);

        if (current.availability === 'Offline') {
            return current; // Never auto-reactivate an offline cook
        }

        if (activeCount >= threshold && current.availability === 'Available') {
            return await setCookAvailability(cookId, 'Busy', { mode: 'auto', updatedBy: 'Auto-Workload' });
        }
        if (activeCount < threshold && current.availability === 'Busy' && current.mode === 'auto') {
            return await setCookAvailability(cookId, 'Available', { mode: 'auto', updatedBy: 'Auto-Workload' });
        }
        return current;
    } catch (e) {
        return null;
    }
}

// ============================================================
// NEW FOOD ORDER INGESTION & REALTIME DISPATCH
// ============================================================

function findFoodMetaKey(foodMeta, orderId) {
    const raw = String(orderId || '').replace(/^#/, '').trim();
    if (!raw || !foodMeta) return null;
    if (foodMeta[raw]) return raw;
    const targetCanon = canonicalOrderKey(raw);
    return Object.keys(foodMeta).find(k => canonicalOrderKey(k) === targetCanon) || null;
}

async function handleNewFoodOrder({ orderId, orderPayload, foodItems, instructions = '', recommendations = '' }) {
    if (!orderId || !Array.isArray(foodItems) || foodItems.length === 0) return null;

    const actualFoodItems = foodItems.filter(isFoodProduct);
    if (actualFoodItems.length === 0) {
        return null;
    }

    return await withOrderFoodLock(orderId, async () => {
        const foodMeta = await syncFoodMetaFromCloud(true);
        const existingKey = findFoodMetaKey(foodMeta, orderId);
        if (existingKey && foodMeta[existingKey]) {
            return foodMeta[existingKey];
        }

        const config = await syncFoodConfigFromCloud();
        const { hostelId, roomNumber } = extractHostelAndRoom(orderPayload || {});

        // Calculate prep time from items max prep_time_minutes or config default
        const itemMaxPrep = actualFoodItems.reduce((mx, it) => {
            const p = Number(it.prep_time_minutes || it.products?.prep_time_minutes || 0);
            return p > mx ? p : mx;
        }, 0);
        const prepTimeMins = itemMaxPrep > 0 ? itemMaxPrep : (Number(config.default_prep_time_minutes) || 15);

        const assignedCook = await resolveAssignedCook(hostelId, { config, foodMeta });
        const nowIso = new Date().toISOString();
        const initialKitchenStatus = assignedCook ? 'Pending Cook Acceptance' : 'Pending Assignment';
        const initialAcceptanceStatus = assignedCook ? 'Pending Cook Acceptance' : 'Pending Assignment';

        const rawInstr = (typeof instructions === 'string' && instructions !== '')
            ? instructions
            : (orderPayload?.special_instructions ?? orderPayload?.instructions ?? '');
        const cleanInstructions = typeof rawInstr === 'string'
            ? (rawInstr.trim() === '' ? '' : rawInstr)
            : String(rawInstr || '');

        const rawRec = (typeof recommendations === 'string' && recommendations !== '')
            ? recommendations
            : (orderPayload?.recommendations ?? orderPayload?.customer_recommendations ?? '');
        const cleanRecommendations = typeof rawRec === 'string'
            ? (rawRec.trim() === '' ? '' : rawRec)
            : String(rawRec || '');

        const foodSubtotal = actualFoodItems.reduce((sum, it) => {
            const qty = Math.max(1, Number(it.quantity) || 1);
            const unitPrice = Number(it.price || it.unit_price || it.selling_price || 0);
            return sum + (qty * unitPrice);
        }, 0);

        const record = {
            order_id: orderId,
            user_id: orderPayload?.user_id || null,
            customer_name: orderPayload.customer_name || 'Student',
            customer_phone: orderPayload.customer_phone || '',
            customer_email: orderPayload.customer_email || '',
            delivery_address: orderPayload.delivery_address || '',
            hostel_id: hostelId,
            room_number: roomNumber,
            order_mode: orderPayload.order_mode || (/\[takeaway\]/i.test(orderPayload.delivery_address || '') ? 'TAKEAWAY' : 'DELIVERY'),
            food_items: actualFoodItems.map(it => ({
                id: it.product_id || it.id,
                name: it.name || it.product_name,
                category: it.category || "Quick's Instant Food",
                subcategory: it.subcategory || '',
                quantity: Math.max(1, Number(it.quantity) || 1),
                price: Number(it.price || it.unit_price || 0),
                line_total: (Math.max(1, Number(it.quantity) || 1)) * (Number(it.price || it.unit_price || 0)),
                prep_time_minutes: Number(it.prep_time_minutes || prepTimeMins),
                image_url: it.image_url || ''
            })),
            food_subtotal: foodSubtotal,
            total_order_amount: Number(orderPayload.total) || foodSubtotal,
            payment_method: orderPayload.payment_method || 'Pay on Delivery',
            payment_status: orderPayload.payment_status || 'pending',
            refund_amount: Number(orderPayload.refund_amount) || 0,
            cook_id: assignedCook ? assignedCook.id : null,
            cook_name: assignedCook ? assignedCook.name : 'Pending Assignment',
            status: initialKitchenStatus,
            food_status: initialKitchenStatus,
            cook_acceptance_status: initialAcceptanceStatus,
            cook_accepted_at: null,
            last_rejected_by_cook_id: null,
            last_rejected_by_cook_name: null,
            last_rejection_reason: '',
            last_rejected_at: null,
            rejected_cooks: [],
            instructions: cleanInstructions,
            special_instructions: cleanInstructions,
            recommendations: cleanRecommendations,
            customer_recommendations: cleanRecommendations,
            prep_time_minutes: prepTimeMins,
            cook_assigned_at: assignedCook ? nowIso : null,
            cooking_started_at: null,
            ready_at: null,
            completed_at: null,
            cancelled_at: null,
            status_history: [
                { status: 'New Order', at: orderPayload.created_at || nowIso, by: 'System' },
                {
                    status: initialKitchenStatus,
                    at: nowIso,
                    by: assignedCook ? `Auto-Assigned (${assignedCook.name})` : 'Auto-Assignment'
                }
            ],
            created_at: orderPayload.created_at || nowIso,
            updated_at: nowIso
        };

        foodMeta[orderId] = record;
        await saveFoodMeta(foodMeta, [orderId]);

        // Mirror kitchen columns directly into PostgreSQL orders table
        try {
            await supabaseDb.orders.updateStatus(orderId, toMainOrderStatus(initialKitchenStatus), {
                is_food_order: true,
                food_status: initialKitchenStatus,
                cook_id: record.cook_id,
                cook_name: record.cook_name,
                cook_acceptance_status: initialAcceptanceStatus,
                special_instructions: cleanInstructions,
                recommendations: cleanRecommendations,
                prep_time_minutes: prepTimeMins,
                cook_assigned_at: record.cook_assigned_at,
                status_history: record.status_history
            });
        } catch (dbErr) {
            console.warn('[Food Order SQL Mirror Note]:', dbErr.message);
        }

        if (assignedCook) {
            await recalculateCookAutoAvailability(assignedCook.id, foodMeta);
        } else {
            // Notify Admins when no eligible cook is available
            try {
                const adminNotificationService = require('./adminNotificationService');
                if (typeof adminNotificationService.saveOrderNotification === 'function') {
                    adminNotificationService.saveOrderNotification({
                        id: orderId,
                        total: record.total_order_amount,
                        delivery_address: `[${hostelId}] Pending Cook Assignment`,
                        hostel_id: hostelId,
                        room: roomNumber,
                        customer_name: `${record.customer_name} (No Cook Available)`
                    }, record.food_items);
                }
            } catch (notifErr) { }
            try {
                broadcast('FOOD_PENDING_ASSIGNMENT', {
                    orderId,
                    hostel_id: hostelId,
                    message: `No eligible cook available for ${hostelId}. Order #${orderId} is Pending Assignment.`,
                    order: record
                });
            } catch (e) { }
        }

        try {
            broadcastFoodOrderPlaced({
                order: record,
                target_cook_id: assignedCook ? assignedCook.id : null
            });
        } catch (e) { }

        return record;
    });
}

// ============================================================
// LIFECYCLE STATE TRANSITIONS & REASSIGNMENT
// ============================================================

async function buildFoodRecordFromDbOrder(orderId, foodMeta) {
    try {
        const dbOrder = await supabaseDb.orders.getOrderById(orderId);
        if (!dbOrder) return null;
        const items = (dbOrder.items || dbOrder.order_items || []);
        const foodItems = items.filter(isFoodProduct);
        const isExplicitFood = dbOrder.is_food_order === true || foodItems.length > 0;
        if (!isExplicitFood) return null;

        const { hostelId, roomNumber } = extractHostelAndRoom(dbOrder);
        const currentKitchenStatus = dbOrder.food_status
            ? normalizeFoodStatus(dbOrder.food_status)
            : normalizeFoodStatus(dbOrder.status);

        const rawInstructions = (typeof dbOrder.special_instructions === 'string' && dbOrder.special_instructions !== '')
            ? dbOrder.special_instructions
            : (typeof dbOrder.instructions === 'string' ? dbOrder.instructions : '');
        const rawRec = typeof dbOrder.recommendations === 'string' ? dbOrder.recommendations : '';

        const rec = {
            order_id: dbOrder.id,
            user_id: dbOrder.user_id || null,
            customer_name: dbOrder.customer_name || 'Student',
            customer_phone: dbOrder.customer_phone || '',
            customer_email: dbOrder.customer_email || '',
            delivery_address: dbOrder.delivery_address || '',
            hostel_id: hostelId,
            room_number: roomNumber,
            food_items: (foodItems.length > 0 ? foodItems : items).map(it => ({
                id: it.product_id || it.id,
                name: it.name || it.product_name || "Quick's Instant Food",
                category: it.category || "Quick's Instant Food",
                subcategory: it.subcategory || '',
                quantity: Math.max(1, Number(it.quantity) || 1),
                price: Number(it.unit_price || it.price || 0),
                line_total: (Math.max(1, Number(it.quantity) || 1)) * Number(it.unit_price || it.price || 0),
                image_url: it.image_url || ''
            })),
            total_order_amount: Number(dbOrder.total) || 0,
            payment_method: dbOrder.payment_method || 'Pay on Delivery',
            payment_status: dbOrder.payment_status || 'pending',
            refund_amount: Number(dbOrder.refund_amount) || 0,
            cook_id: dbOrder.cook_id || null,
            cook_name: dbOrder.cook_name || (dbOrder.cook_id ? 'Assigned Cook' : 'Pending Assignment'),
            status: currentKitchenStatus,
            food_status: currentKitchenStatus,
            cook_acceptance_status: dbOrder.cook_acceptance_status || (currentKitchenStatus === 'Pending Assignment' ? 'Pending Assignment' : currentKitchenStatus),
            cook_accepted_at: dbOrder.cook_accepted_at || null,
            last_rejected_by_cook_name: dbOrder.cook_rejected_by || null,
            last_rejection_reason: dbOrder.cook_rejection_reason || '',
            last_rejected_at: dbOrder.cook_rejected_at || null,
            rejected_cooks: Array.isArray(dbOrder.rejected_cooks) ? dbOrder.rejected_cooks : [],
            instructions: rawInstructions,
            special_instructions: rawInstructions,
            recommendations: rawRec,
            customer_recommendations: rawRec,
            prep_time_minutes: Number(dbOrder.prep_time_minutes) || 15,
            cook_assigned_at: dbOrder.cook_assigned_at || null,
            cooking_started_at: dbOrder.cooking_started_at || null,
            ready_at: dbOrder.ready_at || null,
            completed_at: dbOrder.completed_at || null,
            cancelled_at: dbOrder.cancelled_at || null,
            status_history: Array.isArray(dbOrder.status_history) ? dbOrder.status_history : [],
            created_at: dbOrder.created_at,
            updated_at: dbOrder.updated_at || dbOrder.created_at
        };
        foodMeta[rec.order_id] = rec;
        return rec;
    } catch (e) {
        return null;
    }
}

async function updateFoodOrderStatus(orderId, requestedStatus, updatedBy = 'Cook', reason = '', options = {}) {
    if (!orderId) {
        const err = new Error('Order ID is required');
        err.status = 400;
        throw err;
    }

    return await withOrderFoodLock(orderId, async () => {
        const foodMeta = await syncFoodMetaFromCloud(true);
        let key = findFoodMetaKey(foodMeta, orderId);
        let record = key ? foodMeta[key] : null;

        if (!record) {
            record = await buildFoodRecordFromDbOrder(orderId, foodMeta);
            key = record ? record.order_id : null;
        }

        if (!record) {
            const err = new Error(`Food order #${orderId} not found.`);
            err.status = 404;
            err.code = 'NOT_FOUND';
            throw err;
        }

        // Actor scoping BEFORE status checks: prevent unauthorized cooks/managers from probing or mutating other orders
        if (options.actor && !options.actor.is_owner) {
            const actorRoles = options.actor.roles || [];
            const isManager = actorRoles.includes('store_manager') || actorRoles.includes('inventory_manager');
            if (!isManager) {
                if (!isCookAuthorizedForHostel(options.actor, record.hostel_id)) {
                    const hostErr = new Error(`Forbidden: You are not authorized for ${record.hostel_id} kitchen orders.`);
                    hostErr.status = 403;
                    hostErr.code = 'FORBIDDEN';
                    throw hostErr;
                }
                if (!record.cook_id || record.cook_id !== options.actor.id) {
                    const cookErr = new Error(
                        record.cook_id
                            ? `Forbidden: Order #${key} is assigned to ${record.cook_name || 'another cook'}. Only the assigned cook may update it.`
                            : `Forbidden: Order #${key} has not been assigned to you yet.`
                    );
                    cookErr.status = 403;
                    cookErr.code = 'COOK_NOT_ASSIGNED';
                    throw cookErr;
                }
            } else if (options.actor.canAccessHostel && !options.actor.canAccessHostel(record.hostel_id)) {
                const mgrErr = new Error(`Forbidden: You are not authorized to update orders for ${record.hostel_id}.`);
                mgrErr.status = 403;
                mgrErr.code = 'FORBIDDEN';
                throw mgrErr;
            }
        }

        // Pull latest SQL order status so admin/main-drawer changes stay synchronized
        let dbOrder = null;
        try {
            dbOrder = await supabaseDb.orders.getOrderById(key);
        } catch (e) { }

        const currentStatus = normalizeFoodStatus(
            dbOrder?.food_status || record.food_status || record.status || (dbOrder ? normalizeFoodStatus(dbOrder.status) : 'New Order')
        );
        const targetStatus = normalizeFoodStatus(requestedStatus);

        const allowedNext = VALID_TRANSITIONS[currentStatus] || [];
        const isCookActorOnly = Boolean(
            options.actor &&
            !options.actor.is_owner &&
            options.actor.role !== 'owner' &&
            !(options.actor.roles || []).includes('owner') &&
            !(options.actor.roles || []).includes('store_manager') &&
            !(options.actor.roles || []).includes('inventory_manager')
        );
        const isManagerOrOwnerActor = Boolean(
            !options.actor ||
            options.actor.is_owner ||
            options.actor.role === 'owner' ||
            (Array.isArray(options.actor.roles) && options.actor.roles.some(r =>
                ['owner', 'store_manager', 'inventory_manager'].includes(String(r).toLowerCase())
            ))
        );
        const isMainDrawerDirectBypass = Boolean(
            !isCookActorOnly &&
            options.fromMainOrderDrawer
        );
        const allowTerminalOverride = Boolean(isMainDrawerDirectBypass && isManagerOrOwnerActor);

        if (currentStatus === targetStatus) {
            if (options.allowIdempotent) {
                return record;
            }
            const dupErr = new Error(`Order #${key} is already marked as "${targetStatus}". Duplicate transition blocked.`);
            dupErr.status = 409;
            dupErr.code = 'DUPLICATE_STATUS_TRANSITION';
            throw dupErr;
        }

        // Strict terminal guard: NEVER transition out of Picked Up / Delivered or Cancelled from kitchen/cook UI
        // (Owners & Store Managers retain explicit override authority via Main Order Drawer)
        if (!allowTerminalOverride && TERMINAL_STATUSES.has(currentStatus)) {
            const termErr = new Error(`Invalid transition: Order #${key} is already "${currentStatus}" and cannot be changed to "${targetStatus}".`);
            termErr.status = 400;
            termErr.code = 'INVALID_STATUS_TRANSITION';
            throw termErr;
        }

        if (isCookActorOnly && targetStatus === 'Cancelled') {
            const cookCancelErr = new Error('Forbidden: Cooks cannot cancel orders or issue refunds; use Reject instead.');
            cookCancelErr.status = 403;
            cookCancelErr.code = 'FORBIDDEN';
            throw cookCancelErr;
        }
        if (!isMainDrawerDirectBypass && !allowedNext.includes(targetStatus)) {
            const invErr = new Error(
                (currentStatus === 'Pending Cook Acceptance' || currentStatus === 'Assigned to Cook' || currentStatus === 'New Order' || currentStatus === 'Pending Assignment') &&
                    ['Preparing', 'Cooking', 'Ready for Delivery', 'Ready for Pickup'].includes(targetStatus)
                    ? `Cook must accept order #${key} before starting preparation (current status: "${currentStatus}").`
                    : `Invalid status transition from "${currentStatus}" to "${targetStatus}". Allowed next states: ${allowedNext.join(', ') || 'None'}.`
            );
            invErr.status = 400;
            invErr.code = (currentStatus === 'Pending Cook Acceptance' || currentStatus === 'Assigned to Cook') && ['Preparing', 'Cooking', 'Ready for Delivery', 'Ready for Pickup'].includes(targetStatus)
                ? 'ACCEPTANCE_REQUIRED'
                : 'INVALID_STATUS_TRANSITION';
            throw invErr;
        }

        const nowIso = new Date().toISOString();
        if (!Array.isArray(record.status_history)) record.status_history = [];

        // Dedicated non-destructive Cook Rejection workflow: alert admin & queue for reassignment so order is never lost
        if (targetStatus === 'Rejected by Cook') {
            const rejectingCookId = options.actor?.id || record.cook_id || null;
            const rejectingCookName = options.actor?.name || updatedBy || record.cook_name || 'Cook';
            const rejectReason = (typeof reason === 'string' && reason.trim()) ? reason.trim() : 'Cook declined order';
            if (!Array.isArray(record.rejected_cooks)) record.rejected_cooks = [];
            record.rejected_cooks.push({
                cook_id: rejectingCookId,
                cook_name: rejectingCookName,
                reason: rejectReason,
                rejected_at: nowIso
            });
            record.last_rejected_by_cook_id = rejectingCookId;
            record.last_rejected_by_cook_name = rejectingCookName;
            record.last_rejection_reason = rejectReason;
            record.last_rejected_at = nowIso;
            record.cook_acceptance_status = 'Rejected by Cook';
            record.cook_id = null;
            record.cook_name = 'Rejected — Needs Reassignment';
            record.status = 'Pending Assignment';
            record.food_status = 'Pending Assignment';
            record.updated_at = nowIso;
            record.updated_by = rejectingCookName;
            record.status_history.push({ status: 'Rejected by Cook', at: nowIso, by: rejectingCookName, reason: rejectReason });
            record.status_history.push({ status: 'Pending Assignment', at: nowIso, by: 'System', reason: `Awaiting admin reassignment after ${rejectingCookName} rejected` });

            foodMeta[key] = record;
            await saveFoodMeta(foodMeta, [key]);

            if (!options.skipMainOrderSync) {
                try {
                    await supabaseDb.orders.updateStatus(key, 'Order Placed', {
                        is_food_order: true,
                        food_status: 'Pending Assignment',
                        cook_id: null,
                        cook_name: null,
                        cook_acceptance_status: 'Rejected by Cook',
                        cook_rejected_by: rejectingCookName,
                        cook_rejection_reason: rejectReason,
                        cook_rejected_at: nowIso,
                        rejected_cooks: record.rejected_cooks,
                        status_history: record.status_history
                    });
                } catch (syncErr) {
                    console.warn('[Cook Rejection SQL Sync Warning]:', syncErr.message);
                }
            }

            if (rejectingCookId) {
                await recalculateCookAutoAvailability(rejectingCookId, foodMeta);
            }
            cache.invalidateOrders();

            try {
                const adminNotificationService = require('./adminNotificationService');
                if (typeof adminNotificationService.saveOrderNotification === 'function') {
                    adminNotificationService.saveOrderNotification({
                        id: key,
                        total: record.total_order_amount,
                        delivery_address: `[${record.hostel_id}] COOK REJECTED (${rejectingCookName}): ${rejectReason}`,
                        hostel_id: record.hostel_id,
                        room: record.room_number,
                        customer_name: `${record.customer_name} (Rejected by ${rejectingCookName})`
                    }, record.food_items);
                }
            } catch (notifErr) { }

            try {
                broadcastFoodOrderRejected({
                    orderId: key,
                    rejectedBy: rejectingCookName,
                    rejectedById: rejectingCookId,
                    reason: rejectReason,
                    message: `Chef ${rejectingCookName} rejected Order #${key} (${record.hostel_id}): "${rejectReason}". Please reassign immediately!`,
                    order: record
                });
                broadcastFoodStatusUpdate({
                    orderId: key,
                    status: 'Pending Assignment',
                    updatedBy: rejectingCookName,
                    reason: rejectReason,
                    order: record
                });
                broadcast('FOOD_PENDING_ASSIGNMENT', {
                    orderId: key,
                    hostel_id: record.hostel_id,
                    rejected_by: rejectingCookName,
                    reason: rejectReason,
                    message: `Chef ${rejectingCookName} rejected Order #${key} (${record.hostel_id}). Immediate reassignment needed!`,
                    order: record
                });
                broadcastStatusUpdate(key, 'Order Placed', 'Reassigning Chef', {
                    food_status: 'Pending Assignment',
                    cook_acceptance_status: 'Rejected by Cook',
                    cook_rejection_reason: rejectReason,
                    prep_time_minutes: record.prep_time_minutes
                });
            } catch (e) { }

            return record;
        }

        record.status = targetStatus;
        record.food_status = targetStatus;
        record.updated_at = nowIso;
        record.updated_by = updatedBy;
        if (reason) record.status_reason = reason;

        if (targetStatus === 'Accepted by Cook') {
            record.cook_acceptance_status = 'Accepted by Cook';
            record.cook_accepted_at = record.cook_accepted_at || nowIso;
            record.accepted_at = record.accepted_at || nowIso;
        } else if (targetStatus === 'Preparing') {
            record.cook_acceptance_status = record.cook_acceptance_status || 'Accepted by Cook';
            record.prep_started_at = record.prep_started_at || nowIso;
            record.cooking_started_at = record.cooking_started_at || nowIso;
        } else if (targetStatus === 'Cooking') {
            record.cook_acceptance_status = record.cook_acceptance_status || 'Accepted by Cook';
            record.cooking_started_at = record.cooking_started_at || nowIso;
        } else if (targetStatus === 'Ready for Delivery' || targetStatus === 'Ready for Pickup') {
            record.cooking_started_at = record.cooking_started_at || record.prep_started_at || record.accepted_at || record.cook_assigned_at || record.created_at;
            record.ready_at = nowIso;
        } else if (targetStatus === 'Picked Up / Delivered') {
            record.completed_at = nowIso;
            record.cancelled_at = null;
        } else if (targetStatus === 'Cancelled') {
            record.completed_at = null;
            record.cancelled_at = nowIso;
            if (!isCookActorOnly && options.refund_amount !== undefined && !isNaN(Number(options.refund_amount))) {
                const maxRefundCap = Math.max(0, Number(dbOrder?.total ?? record.total_order_amount ?? 0));
                const parsedRefund = Math.max(0, Number(options.refund_amount));
                record.refund_amount = maxRefundCap > 0 ? Math.min(parsedRefund, maxRefundCap) : parsedRefund;
            }
        }
        if (!TERMINAL_STATUSES.has(targetStatus) && TERMINAL_STATUSES.has(currentStatus)) {
            // Reopened via authorized Manager/Owner Main Drawer override: clear stale terminal timestamps
            record.completed_at = null;
            record.cancelled_at = null;
        }

        record.status_history.push({ status: targetStatus, at: nowIso, by: updatedBy, reason: reason || '' });

        // Synchronize main PostgreSQL orders table FIRST when an authoritative SQL row exists so SQL & registry never diverge
        const mainStatus = options.overrideMainStatus ? String(options.overrideMainStatus).trim() : toMainOrderStatus(targetStatus);
        if (!options.skipMainOrderSync && dbOrder) {
            const sqlOptions = {
                is_food_order: true,
                food_status: targetStatus,
                cook_id: record.cook_id,
                cook_name: record.cook_name,
                cook_acceptance_status: record.cook_acceptance_status,
                cook_accepted_at: record.cook_accepted_at,
                prep_time_minutes: record.prep_time_minutes,
                cook_assigned_at: record.cook_assigned_at,
                cooking_started_at: record.cooking_started_at,
                ready_at: record.ready_at,
                completed_at: record.completed_at,
                cancelled_at: record.cancelled_at,
                refund_amount: record.refund_amount,
                status_history: record.status_history,
                reason
            };
            if (targetStatus === 'Cancelled') {
                await supabaseDb.orders.cancelOrder(key, reason || 'Kitchen order cancelled', 'admin', sqlOptions);
            } else {
                await supabaseDb.orders.updateStatus(key, mainStatus, sqlOptions);
            }
        }

        foodMeta[key] = record;
        await saveFoodMeta(foodMeta, [key]);

        // Recalculate cook auto-availability after transition (e.g. Busy -> Available)
        if (record.cook_id) {
            await recalculateCookAutoAvailability(record.cook_id, foodMeta);
        }

        cache.invalidateOrders();
        if (!options.suppressBroadcasts) {
            try {
                broadcastFoodStatusUpdate({
                    orderId: key,
                    status: targetStatus,
                    updatedBy,
                    reason,
                    order: record
                });
                broadcastStatusUpdate(key, mainStatus, record.cook_name || 'Campus Kitchen Express', {
                    food_status: targetStatus,
                    cook_id: record.cook_id,
                    cook_name: record.cook_name,
                    prep_time_minutes: record.prep_time_minutes
                });
            } catch (e) { }
        }

        return record;
    });
}

async function reassignFoodOrder(orderId, targetCookId, reason = '', actor = null) {
    if (!orderId || !targetCookId) {
        const err = new Error('orderId and cook_id are required');
        err.status = 400;
        throw err;
    }

    return await withOrderFoodLock(orderId, async () => {
        const foodMeta = await syncFoodMetaFromCloud(true);
        let key = findFoodMetaKey(foodMeta, orderId);
        let record = key ? foodMeta[key] : null;
        if (!record) {
            record = await buildFoodRecordFromDbOrder(orderId, foodMeta);
            key = record ? record.order_id : null;
        }
        if (!record) {
            const err = new Error(`Food order #${orderId} not found.`);
            err.status = 404;
            throw err;
        }

        const currentStatus = normalizeFoodStatus(record.food_status || record.status);
        if (TERMINAL_STATUSES.has(currentStatus)) {
            const err = new Error(`Cannot reassign order #${key} because it is already "${currentStatus}".`);
            err.status = 400;
            err.code = 'INVALID_STATUS_TRANSITION';
            throw err;
        }

        if (actor && !actor.is_owner && actor.canAccessHostel && !actor.canAccessHostel(record.hostel_id)) {
            const err = new Error(`Forbidden: You cannot reassign orders for ${record.hostel_id}.`);
            err.status = 403;
            err.code = 'FORBIDDEN';
            throw err;
        }

        const allStaff = await supabaseDb.staff.getAllStaff();
        const targetCook = (allStaff || []).find(s => s.id === targetCookId);
        if (!targetCook || !isCookStaff(targetCook)) {
            const err = new Error('Selected staff member is not an active Cook.');
            err.status = 404;
            throw err;
        }

        // Strict hostel boundary: never assign a cook who isn't authorized for this order's hostel
        if (!isCookAuthorizedForHostel(targetCook, record.hostel_id)) {
            const err = new Error(`Forbidden: Cook "${targetCook.name}" is not authorized for ${record.hostel_id}.`);
            err.status = 403;
            err.code = 'COOK_HOSTEL_UNAUTHORIZED';
            throw err;
        }

        await syncCookAvailabilityFromCloud(true);
        const targetAvail = getCookAvailability(targetCook.id);
        if (targetAvail.availability === 'Offline') {
            const err = new Error(`Cook "${targetCook.name}" is currently Offline and cannot be assigned orders.`);
            err.status = 400;
            err.code = 'COOK_UNAVAILABLE';
            throw err;
        }

        let dbOrder = null;
        try {
            dbOrder = await supabaseDb.orders.getOrderById(key);
        } catch (e) { }

        const previousCookId = record.cook_id;
        const nowIso = new Date().toISOString();
        const resetToPendingAcceptance = ['New Order', 'Pending Assignment', 'Pending Cook Acceptance', 'Assigned to Cook', 'Rejected by Cook'].includes(currentStatus);
        const nextStatus = resetToPendingAcceptance ? 'Pending Cook Acceptance' : currentStatus;

        record.cook_id = targetCook.id;
        record.cook_name = targetCook.name;
        record.status = nextStatus;
        record.food_status = nextStatus;
        if (resetToPendingAcceptance) {
            record.cook_acceptance_status = 'Pending Cook Acceptance';
            record.cook_accepted_at = null;
        }
        record.cook_assigned_at = nowIso;
        record.reassigned_reason = reason || 'Manual assignment/reassignment';
        record.reassigned_at = nowIso;
        record.updated_at = nowIso;
        if (!Array.isArray(record.status_history)) record.status_history = [];
        record.status_history.push({
            status: nextStatus,
            at: nowIso,
            by: actor?.name || 'Admin',
            reason: `Assigned to ${targetCook.name}${reason ? ` (${reason})` : ''}`
        });

        if (dbOrder) {
            await supabaseDb.orders.updateStatus(key, toMainOrderStatus(nextStatus), {
                is_food_order: true,
                food_status: nextStatus,
                cook_id: record.cook_id,
                cook_name: record.cook_name,
                cook_acceptance_status: record.cook_acceptance_status,
                cook_accepted_at: record.cook_accepted_at,
                cook_assigned_at: record.cook_assigned_at,
                status_history: record.status_history
            });
        }

        foodMeta[key] = record;
        await saveFoodMeta(foodMeta, [key]);

        if (previousCookId && previousCookId !== targetCook.id) {
            await recalculateCookAutoAvailability(previousCookId, foodMeta);
        }
        await recalculateCookAutoAvailability(targetCook.id, foodMeta);

        cache.invalidateOrders();
        try {
            broadcastFoodStatusUpdate({
                orderId: key,
                status: nextStatus,
                updatedBy: actor?.name || 'Admin',
                reason: record.reassigned_reason,
                order: record
            });
            broadcastFoodOrderPlaced({
                order: record,
                target_cook_id: targetCook.id
            });
        } catch (e) { }

        return record;
    });
}

async function cancelFoodOrder(orderId, reason = 'Cancelled', actorName = 'System', options = {}) {
    try {
        const foodMeta = await syncFoodMetaFromCloud(true);
        let key = findFoodMetaKey(foodMeta, orderId);
        if (!key) {
            const built = await buildFoodRecordFromDbOrder(orderId, foodMeta);
            key = built ? built.order_id : null;
        }
        if (!key) return null;
        return await updateFoodOrderStatus(key, 'Cancelled', actorName, reason, {
            allowIdempotent: true,
            skipMainOrderSync: options.skipMainOrderSync !== undefined ? options.skipMainOrderSync : true,
            suppressBroadcasts: Boolean(options.suppressBroadcasts),
            refund_amount: options.refund_amount
        });
    } catch (e) {
        return null;
    }
}

// ============================================================
// ACCURATE FOOD REVENUE & COOK PERFORMANCE ENGINE
// ============================================================

function toIstDateString(dateInput) {
    const dt = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(dt.getTime())) return null;
    // Asia/Kolkata is fixed UTC+05:30
    const istMs = dt.getTime() + (330 * 60 * 1000);
    return new Date(istMs).toISOString().slice(0, 10);
}

function resolveDateRangeWindow(range = 'today', startDate = null, endDate = null) {
    const now = new Date();
    const todayIst = toIstDateString(now);
    const todayMidnightUtcMs = Date.parse(`${todayIst}T00:00:00.000+05:30`);
    const dayMs = 24 * 60 * 60 * 1000;

    const cleanRange = String(range || 'today').toLowerCase().trim();
    if (cleanRange === 'yesterday') {
        return {
            range: 'yesterday',
            startMs: todayMidnightUtcMs - dayMs,
            endMs: todayMidnightUtcMs - 1,
            todayIst
        };
    }
    if (cleanRange === 'last_7_days' || cleanRange === '7d') {
        return {
            range: 'last_7_days',
            startMs: todayMidnightUtcMs - (6 * dayMs),
            endMs: todayMidnightUtcMs + dayMs - 1,
            todayIst
        };
    }
    if (cleanRange === 'last_30_days' || cleanRange === '30d') {
        return {
            range: 'last_30_days',
            startMs: todayMidnightUtcMs - (29 * dayMs),
            endMs: todayMidnightUtcMs + dayMs - 1,
            todayIst
        };
    }
    if (cleanRange === 'this_month' || cleanRange === 'month') {
        const monthPrefix = todayIst.slice(0, 7);
        const startMs = Date.parse(`${monthPrefix}-01T00:00:00.000+05:30`);
        return {
            range: 'this_month',
            startMs,
            endMs: todayMidnightUtcMs + dayMs - 1,
            todayIst
        };
    }
    if (cleanRange === 'custom' && (startDate || endDate)) {
        const sStr = startDate ? String(startDate).slice(0, 10) : todayIst;
        const eStr = endDate ? String(endDate).slice(0, 10) : todayIst;
        return {
            range: 'custom',
            startMs: Date.parse(`${sStr}T00:00:00.000+05:30`),
            endMs: Date.parse(`${eStr}T23:59:59.999+05:30`),
            todayIst
        };
    }
    if (cleanRange === 'all') {
        return { range: 'all', startMs: 0, endMs: Number.MAX_SAFE_INTEGER, todayIst };
    }
    // Default: today
    return {
        range: 'today',
        startMs: todayMidnightUtcMs,
        endMs: todayMidnightUtcMs + dayMs - 1,
        todayIst
    };
}

function isOrderPaidAndCompletedFood(order) {
    const foodStatus = normalizeFoodStatus(order.food_status || order.status);
    if (foodStatus !== 'Picked Up / Delivered') return false;

    const pStatus = String(order.payment_status || '').toLowerCase().trim();
    const pMethod = String(order.payment_method || '').toLowerCase().trim();

    if (['failed', 'unpaid', 'void', 'refunded', 'cancelled', 'error'].includes(pStatus)) {
        return false;
    }

    const isOnlineGateway = /online|phonepe|cashfree|razorpay|sandbox/.test(pMethod);
    if (isOnlineGateway && (pStatus === 'pending' || pStatus === '')) {
        return false;
    }

    // Paid online/cash/UPI OR delivered COD/Pay on Delivery where runner collected payment
    return pStatus === 'paid' || pStatus === 'completed' || pStatus === 'success' || pStatus === 'captured' || (!isOnlineGateway && (pStatus === 'pending' || pStatus === ''));
}

function calculateFoodLineAmount(order) {
    const items = Array.isArray(order.food_items) && order.food_items.length > 0
        ? order.food_items
        : (Array.isArray(order.items) ? order.items.filter(isFoodProduct) : []);

    if (items.length > 0) {
        const itemsSum = items.reduce((sum, it) => {
            const qty = Math.max(1, Number(it.quantity) || 1);
            const price = Number(it.price ?? it.unit_price ?? it.selling_price ?? 0);
            const line = it.line_total !== undefined ? Number(it.line_total) : (qty * price);
            return sum + (isNaN(line) ? 0 : line);
        }, 0);
        if (itemsSum > 0) return Number(itemsSum.toFixed(2));
    }
    const fallbackTotal = Number(order.food_subtotal ?? order.total_order_amount ?? order.total ?? 0);
    return isNaN(fallbackTotal) ? 0 : Number(fallbackTotal.toFixed(2));
}

function calculateFoodItemsCount(order) {
    const items = Array.isArray(order.food_items) && order.food_items.length > 0
        ? order.food_items
        : (Array.isArray(order.items) ? order.items.filter(isFoodProduct) : []);
    return items.reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0);
}

function computeFoodRevenueAnalytics({ orders = [], cooks = [], range = 'today', startDate = null, endDate = null, hostelFilter = null, cookFilter = null } = {}) {
    const window = resolveDateRangeWindow(range, startDate, endDate);
    const todayWindow = resolveDateRangeWindow('today');
    const cleanHostelFilter = hostelFilter && hostelFilter !== 'ALL' && hostelFilter !== 'all' ? normalizeHostelId(hostelFilter) : null;

    // Deduplicate strictly by canonical order ID so double entries never inflate revenue
    const dedupedMap = new Map();
    for (const o of (orders || [])) {
        if (!o) continue;
        const rawId = o.order_id || o.id;
        const cKey = canonicalOrderKey(rawId);
        if (!cKey) continue;
        if (!dedupedMap.has(cKey)) {
            dedupedMap.set(cKey, o);
        }
    }

    const dedupedOrders = Array.from(dedupedMap.values()).filter(o => {
        const hId = normalizeHostelId(o.hostel_id) || 'BH-13';
        if (cleanHostelFilter && hId !== cleanHostelFilter) return false;
        if (cookFilter && cookFilter !== 'ALL' && o.cook_id !== cookFilter) return false;
        return true;
    });

    let todayFoodRevenue = 0;
    let todayCompletedOrders = 0;

    // Range-scoped metrics
    let grossFoodSales = 0;
    let totalCompletedOrders = 0;
    let totalFoodItemsSold = 0;
    let cancelledOrders = 0;
    let refundAmount = 0;

    // Live kitchen queue counts across all orders (independent of completed date window)
    let pendingOrders = 0;
    let awaitingAcceptanceOrders = 0;
    let assignedOrders = 0;
    let activeInKitchen = 0;
    let cookingRightNow = 0;
    let readyForPickup = 0;
    let rejectedOrders = 0;

    const hostelMap = new Map();
    const cookMap = new Map();

    // Seed cook performance map with known cooks so zero-order cooks also show
    for (const c of (cooks || [])) {
        if (cleanHostelFilter && !isCookAuthorizedForHostel(c, cleanHostelFilter)) continue;
        if (cookFilter && cookFilter !== 'ALL' && c.id !== cookFilter) continue;
        const parsed = parseStaffRolesAndHostels(c);
        cookMap.set(c.id, {
            cook_id: c.id,
            cook_name: c.name,
            availability: getCookAvailability(c.id).availability,
            assigned_hostels: parsed.assignedHostels,
            total_assigned_orders: 0,
            completed_orders: 0,
            currently_cooking: 0,
            active_assigned_orders: 0,
            cancelled_orders: 0,
            completed_sales: 0,
            total_prep_minutes: 0,
            prep_measured_count: 0,
            avg_prep_time_minutes: 0
        });
    }

    for (const o of dedupedOrders) {
        const fStatus = normalizeFoodStatus(o.food_status || o.status);
        const hId = normalizeHostelId(o.hostel_id) || 'BH-13';
        const createdMs = new Date(o.created_at || o.updated_at || Date.now()).getTime();
        const revenueTimestampMs = new Date(o.completed_at || o.created_at || o.updated_at || Date.now()).getTime();
        const isTodayCompleted = revenueTimestampMs >= todayWindow.startMs && revenueTimestampMs <= todayWindow.endMs;
        const inRangeCreated = createdMs >= window.startMs && createdMs <= window.endMs;
        const inRangeRevenue = revenueTimestampMs >= window.startMs && revenueTimestampMs <= window.endMs;

        // Live Kitchen Counters
        if (fStatus === 'New Order' || fStatus === 'Pending Assignment') pendingOrders++;
        if (fStatus === 'Pending Cook Acceptance' || fStatus === 'Assigned to Cook') {
            awaitingAcceptanceOrders++;
            assignedOrders++;
        }
        if (fStatus === 'Pending Assignment' && o.cook_acceptance_status === 'Rejected by Cook') rejectedOrders++;
        if (fStatus === 'Cooking' || fStatus === 'Preparing') cookingRightNow++;
        if (fStatus === 'Ready for Delivery' || fStatus === 'Ready for Pickup') readyForPickup++;
        if (ACTIVE_KITCHEN_STATUSES.has(fStatus)) activeInKitchen++;

        const eligibleCompleted = isOrderPaidAndCompletedFood(o);
        const foodLineAmount = calculateFoodLineAmount(o);
        const itemCount = calculateFoodItemsCount(o);
        const orderRefund = Number(o.refund_amount) || (
            fStatus === 'Cancelled' && String(o.payment_status || '').toLowerCase() === 'refunded'
                ? foodLineAmount
                : 0
        );

        // Today totals (always computed dynamically from eligible completed orders)
        if (eligibleCompleted && isTodayCompleted) {
            todayFoodRevenue += foodLineAmount;
            todayCompletedOrders++;
        }

        // Hostel entry
        if (!hostelMap.has(hId)) {
            hostelMap.set(hId, {
                hostel_id: hId,
                gross_sales: 0,
                refunds: 0,
                net_revenue: 0,
                revenue: 0,
                completed_orders: 0,
                cancelled_orders: 0,
                items_sold: 0
            });
        }
        const hBucket = hostelMap.get(hId);

        if (eligibleCompleted && inRangeRevenue) {
            grossFoodSales += foodLineAmount;
            totalCompletedOrders++;
            totalFoodItemsSold += itemCount;

            hBucket.gross_sales += foodLineAmount;
            hBucket.completed_orders++;
            hBucket.items_sold += itemCount;
        }

        if (fStatus === 'Cancelled' && inRangeCreated) {
            cancelledOrders++;
            refundAmount += orderRefund;
            hBucket.cancelled_orders++;
            hBucket.refunds += orderRefund;
        }

        // Cook performance aggregation
        if (o.cook_id) {
            if (!cookMap.has(o.cook_id)) {
                cookMap.set(o.cook_id, {
                    cook_id: o.cook_id,
                    cook_name: o.cook_name || 'Kitchen Chef',
                    availability: getCookAvailability(o.cook_id).availability,
                    assigned_hostels: [hId],
                    total_assigned_orders: 0,
                    completed_orders: 0,
                    currently_cooking: 0,
                    active_assigned_orders: 0,
                    cancelled_orders: 0,
                    completed_sales: 0,
                    total_prep_minutes: 0,
                    prep_measured_count: 0,
                    avg_prep_time_minutes: 0
                });
            }
            const cBucket = cookMap.get(o.cook_id);
            if (fStatus === 'Cooking' || fStatus === 'Preparing') {
                cBucket.currently_cooking++;
            }
            if (COOK_WORKLOAD_STATUSES.has(fStatus)) {
                cBucket.active_assigned_orders++;
            }
            if (inRangeCreated) {
                cBucket.total_assigned_orders++;
                if (fStatus === 'Cancelled') {
                    cBucket.cancelled_orders++;
                }
            }
            if (eligibleCompleted && inRangeRevenue) {
                cBucket.completed_orders++;
                cBucket.completed_sales += foodLineAmount;

                // Measure actual prep time from start/assign -> ready/completed when timestamps exist
                const startTs = o.cooking_started_at || o.prep_started_at || o.cook_assigned_at || o.created_at;
                const endTs = o.ready_at || o.completed_at;
                if (startTs && endTs) {
                    const diffMins = (new Date(endTs).getTime() - new Date(startTs).getTime()) / 60000;
                    if (!isNaN(diffMins) && diffMins >= 0 && diffMins <= 240) {
                        cBucket.total_prep_minutes += diffMins;
                        cBucket.prep_measured_count++;
                    }
                }
            }
        }
    }

    const hostelBreakdown = Array.from(hostelMap.values()).map(h => {
        h.gross_sales = Number(h.gross_sales.toFixed(2));
        h.refunds = Number(h.refunds.toFixed(2));
        h.net_revenue = Number(Math.max(0, h.gross_sales - h.refunds).toFixed(2));
        h.revenue = h.net_revenue;
        return h;
    }).sort((a, b) => b.gross_sales - a.gross_sales);

    const cookPerformance = Array.from(cookMap.values()).map(c => {
        c.completed_sales = Number(c.completed_sales.toFixed(2));
        c.avg_prep_time_minutes = c.prep_measured_count > 0
            ? Number((c.total_prep_minutes / c.prep_measured_count).toFixed(1))
            : 0;
        delete c.total_prep_minutes;
        delete c.prep_measured_count;
        return c;
    }).sort((a, b) => b.completed_sales - a.completed_sales);

    const availableCooksCount = (cooks || []).filter(c => getCookAvailability(c.id).availability === 'Available').length;
    const netFoodRevenue = Math.max(0, grossFoodSales - refundAmount);
    const averageOrderValue = totalCompletedOrders > 0 ? grossFoodSales / totalCompletedOrders : 0;

    return {
        range: window.range,
        today_date: todayWindow.todayIst,
        kpis: {
            pending_orders: pendingOrders,
            awaiting_acceptance_orders: awaitingAcceptanceOrders,
            rejected_orders: rejectedOrders,
            assigned_orders: assignedOrders,
            active_in_kitchen: activeInKitchen,
            cooking_right_now: cookingRightNow,
            ready_for_pickup: readyForPickup,
            completed_today: todayCompletedOrders,
            available_cooks: availableCooksCount,
            today_kitchen_revenue: Number(todayFoodRevenue.toFixed(2))
        },
        revenue: {
            today_food_revenue: Number(todayFoodRevenue.toFixed(2)),
            total_food_sales: Number(grossFoodSales.toFixed(2)),
            gross_food_sales: Number(grossFoodSales.toFixed(2)),
            today_completed_orders: todayCompletedOrders,
            total_completed_orders: totalCompletedOrders,
            average_order_value: Number(averageOrderValue.toFixed(2)),
            total_food_items_sold: totalFoodItemsSold,
            cancelled_orders: cancelledOrders,
            refund_amount: Number(refundAmount.toFixed(2)),
            net_food_revenue: Number(netFoodRevenue.toFixed(2))
        },
        hostel_breakdown: hostelBreakdown,
        cook_performance: cookPerformance
    };
}

async function acceptFoodOrder(orderId, actor = null, options = {}) {
    return await updateFoodOrderStatus(
        orderId,
        'Accepted by Cook',
        actor?.name || 'Cook',
        options.reason || 'Accepted by Cook',
        { ...options, actor }
    );
}

async function rejectFoodOrder(orderId, actor = null, reason = '', options = {}) {
    return await updateFoodOrderStatus(
        orderId,
        'Rejected by Cook',
        actor?.name || 'Cook',
        reason || 'Cook declined order',
        { ...options, actor }
    );
}

async function removeFoodOrderRecord(orderId) {
    if (!orderId) return false;
    return await withOrderFoodLock(orderId, async () => {
        const foodMeta = await syncFoodMetaFromCloud(true);
        const targetCanon = canonicalOrderKey(orderId);
        const touchedKeys = [];
        let oldCookId = null;

        for (const k of Object.keys(foodMeta || {})) {
            if (k === orderId || canonicalOrderKey(k) === targetCanon) {
                if (foodMeta[k]?.cook_id) oldCookId = foodMeta[k].cook_id;
                delete foodMeta[k];
                touchedKeys.push(k);
            }
        }
        if (touchedKeys.length === 0) {
            return false;
        }
        await saveFoodMeta(foodMeta, touchedKeys);
        if (oldCookId) {
            await recalculateCookAutoAvailability(oldCookId, foodMeta).catch(() => { });
        }
        cache.invalidateOrders();
        return true;
    });
}

module.exports = {
    KITCHEN_STATUSES,
    ACTIVE_KITCHEN_STATUSES,
    COOK_WORKLOAD_STATUSES,
    TERMINAL_STATUSES,
    VALID_TRANSITIONS,
    VALID_COOK_AVAILABILITY,
    canonicalOrderKey,
    normalizeHostelId,
    extractHostelAndRoom,
    normalizeFoodStatus,
    toMainOrderStatus,
    getAvailableActionsForStatus,
    normalizeCookAvailability,
    loadFoodConfig,
    saveFoodConfig,
    syncFoodConfigFromCloud,
    loadFoodMeta,
    saveFoodMeta,
    syncFoodMetaFromCloud,
    getCookAvailability,
    setCookAvailability,
    syncCookAvailabilityFromCloud,
    recalculateCookAutoAvailability,
    isFoodProduct,
    parseStaffRolesAndHostels,
    isCookStaff,
    isCookAuthorizedForHostel,
    getCookActiveWorkloadMap,
    resolveAssignedCook,
    handleNewFoodOrder,
    updateFoodOrderStatus,
    acceptFoodOrder,
    rejectFoodOrder,
    reassignFoodOrder,
    cancelFoodOrder,
    removeFoodOrderRecord,
    isOrderPaidAndCompletedFood,
    calculateFoodLineAmount,
    computeFoodRevenueAnalytics
};
