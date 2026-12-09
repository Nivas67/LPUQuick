const fs = require('fs');
const path = require('path');
const { getSupabaseClient, isServerlessRuntime } = require('../supabase');
const { v4: uuidv4 } = require('uuid');
const cache = require('../cache');

let localUploadsSet = null;
let lastUploadsScan = 0;
function getLocalUploadsSet() {
    const now = Date.now();
    if (!localUploadsSet || (now - lastUploadsScan > 15000)) {
        try {
            const uploadDir = path.join(__dirname, '..', '..', 'public', 'uploads');
            if (fs.existsSync(uploadDir)) {
                localUploadsSet = new Set(fs.readdirSync(uploadDir));
            } else {
                localUploadsSet = new Set();
            }
        } catch (e) {
            localUploadsSet = new Set();
        }
        lastUploadsScan = now;
    }
    return localUploadsSet;
}

/**
 * Pure PostgreSQL Database Repository for LPUQuick
 * Backed 100% by PostgreSQL via Supabase PostgREST (Serverless-compatible, zero SQLite dependencies).
 */
const supabaseDb = {
    // ==========================================
    // HOSTELS (Multi-Hostel Operations)
    // ==========================================
    hostels: {
        _hostelsFilePath: path.join(__dirname, '..', 'data', 'hostels.json'),
        _memoryHostels: null,

        _loadHostelsFromDisk() {
            try {
                if (fs.existsSync(this._hostelsFilePath)) {
                    this._memoryHostels = JSON.parse(fs.readFileSync(this._hostelsFilePath, 'utf8'));
                } else {
                    this._memoryHostels = [
                        { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE', blocks: ['Block A', 'Block B'], manager_user_id: 'admin_4a30214501', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                        { id: 'BH-12', name: 'Boys Hostel 12', status: 'ACTIVE', blocks: ['Block A', 'Block B'], manager_user_id: 'user_881d5b03', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                        { id: 'BH-11', name: 'Boys Hostel 11', status: 'ACTIVE', blocks: ['Block A', 'Block B'], manager_user_id: 'user_full_test_mtncad0n', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                        { id: 'BH-6', name: 'Boys Hostel 6', status: 'OFF', blocks: ['Block A', 'Block B'], manager_user_id: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                        { id: 'BH-5', name: 'Boys Hostel 5', status: 'OFF', blocks: ['Block A', 'Block B'], manager_user_id: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                        { id: 'BH-4', name: 'Boys Hostel 4', status: 'OFF', blocks: ['Block A', 'Block B'], manager_user_id: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
                    ];
                    try {
                        const dir = path.dirname(this._hostelsFilePath);
                        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                        fs.writeFileSync(this._hostelsFilePath, JSON.stringify(this._memoryHostels, null, 2));
                    } catch (e) { }
                }
            } catch (e) {
                this._memoryHostels = [
                    { id: 'BH-13', name: 'Boys Hostel 13', status: 'ACTIVE', blocks: ['Block A', 'Block B'], manager_user_id: 'admin_4a30214501', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                    { id: 'BH-12', name: 'Boys Hostel 12', status: 'ACTIVE', blocks: ['Block A', 'Block B'], manager_user_id: 'user_881d5b03', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                    { id: 'BH-11', name: 'Boys Hostel 11', status: 'ACTIVE', blocks: ['Block A', 'Block B'], manager_user_id: 'user_full_test_mtncad0n', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                    { id: 'BH-6', name: 'Boys Hostel 6', status: 'OFF', blocks: ['Block A', 'Block B'], manager_user_id: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                    { id: 'BH-5', name: 'Boys Hostel 5', status: 'OFF', blocks: ['Block A', 'Block B'], manager_user_id: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                    { id: 'BH-4', name: 'Boys Hostel 4', status: 'OFF', blocks: ['Block A', 'Block B'], manager_user_id: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
                ];
            }
            return this._memoryHostels;
        },

        _saveHostelsToDisk() {
            try {
                if (this._memoryHostels) {
                    const dir = path.dirname(this._hostelsFilePath);
                    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                    fs.writeFileSync(this._hostelsFilePath, JSON.stringify(this._memoryHostels, null, 2));
                }
            } catch (e) { }
        },

        async _saveHostelsToSupabase() {
            const supabase = getSupabaseClient();
            if (!supabase || !this._memoryHostels) return;
            try {
                await supabase.from('app_availability').upsert([{
                    id: 'hostels_registry',
                    is_locked: false,
                    lock_type: 'NONE',
                    message: JSON.stringify(this._memoryHostels),
                    updated_at: new Date().toISOString()
                }]);
            } catch (e) {
                console.warn('[Hostels Supabase sync notice]:', e.message);
            }
        },

        async getAll({ status, includeInactive = true } = {}) {
            const cacheKey = `hostels:all:${status || 'any'}:${includeInactive}`;
            return await cache.wrap(cacheKey, async () => {
                const supabase = getSupabaseClient();
                if (supabase) {
                    try {
                        const { data, error } = await supabase
                            .from('app_availability')
                            .select('message')
                            .eq('id', 'hostels_registry')
                            .maybeSingle();

                        if (!error && data && data.message) {
                            try {
                                const parsed = JSON.parse(data.message);
                                if (Array.isArray(parsed) && parsed.length > 0) {
                                    let needsSync = false;
                                    this._memoryHostels = parsed.map(h => {
                                        if (!Array.isArray(h.blocks) || h.blocks.length === 0) {
                                            needsSync = true;
                                            return { ...h, blocks: ['Block A', 'Block B'] };
                                        }
                                        return h;
                                    });
                                    this._saveHostelsToDisk();
                                    if (needsSync) {
                                        this._saveHostelsToSupabase().catch(() => { });
                                    }
                                    let list = [...this._memoryHostels];
                                    if (status) {
                                        list = list.filter(h => h.status === status);
                                    } else if (!includeInactive) {
                                        list = list.filter(h => h.status === 'ACTIVE');
                                    }
                                    return list;
                                }
                            } catch (parseErr) { }
                        }
                    } catch (e) {
                        console.warn('[Hostels getAll app_availability notice]:', e.message);
                    }

                    // Optional fallback to legacy hostels table if it exists in DB
                    try {
                        let query = supabase.from('hostels').select('id, name, status, manager_user_id, created_at, updated_at');
                        if (status) {
                            query = query.eq('status', status);
                        } else if (!includeInactive) {
                            query = query.eq('status', 'ACTIVE');
                        }
                        query = query.order('id', { ascending: true });
                        const { data, error } = await query;
                        if (!error && Array.isArray(data) && data.length > 0) {
                            if (!status && includeInactive) {
                                this._memoryHostels = data;
                                this._saveHostelsToDisk();
                                this._saveHostelsToSupabase().catch(() => { });
                            }
                            return data;
                        }
                    } catch (e) { }
                }

                // Resilient local snapshot fallback
                let list = [...(this._memoryHostels || this._loadHostelsFromDisk())].map(h => ({
                    ...h,
                    blocks: Array.isArray(h.blocks) && h.blocks.length > 0 ? h.blocks : ['Block A', 'Block B']
                }));
                if (status) {
                    list = list.filter(h => h.status === status);
                } else if (!includeInactive) {
                    list = list.filter(h => h.status === 'ACTIVE');
                }
                return list;
            }, 2000); // 2s TTL — hostel status must propagate fast across serverless instances
        },

        async getActiveHostels() {
            return this.getAll({ status: 'ACTIVE', includeInactive: false });
        },

        async getById(id) {
            if (!id) return null;
            const cleanId = id.trim();
            const all = await this.getAll({ includeInactive: true });
            const normClean = cleanId.toLowerCase().replace(/[\s\-_]/g, '');
            return all.find(h => {
                const normHId = (h.id || '').toLowerCase().replace(/[\s\-_]/g, '');
                const normHName = (h.name || '').toLowerCase().replace(/[\s\-_]/g, '').replace(/^(boys?hostel|bh)/, 'bh').replace(/^(girls?hostel|gh)/, 'gh');
                return normHId === normClean || normHName === normClean;
            }) || null;
        },

        async create({ id, name, status = 'ACTIVE', blocks = null, manager_user_id = null }) {
            if (!id || !name) throw new Error('Hostel ID and Name are required');
            const cleanId = id.trim().toUpperCase();
            const cleanName = name.trim();
            const cleanStatus = status === 'OFF' ? 'OFF' : 'ACTIVE';
            const now = new Date().toISOString();

            const parsedBlocks = Array.isArray(blocks) && blocks.length > 0
                ? blocks
                : (typeof blocks === 'string' && blocks.trim()
                    ? blocks.split(',').map(s => s.trim()).filter(Boolean)
                    : ['Block A', 'Block B']);

            const record = {
                id: cleanId,
                name: cleanName,
                status: cleanStatus,
                blocks: parsedBlocks,
                manager_user_id: manager_user_id || null,
                created_at: now,
                updated_at: now
            };

            const current = this._memoryHostels || this._loadHostelsFromDisk();
            const normClean = cleanId.replace(/[\s\-_]/g, '').toLowerCase();
            const idx = current.findIndex(h => (h.id || '').replace(/[\s\-_]/g, '').toLowerCase() === normClean);
            if (idx >= 0) {
                current[idx] = { ...current[idx], ...record };
            } else {
                current.push(record);
            }
            this._memoryHostels = current;
            this._saveHostelsToDisk();
            await this._saveHostelsToSupabase();
            cache.invalidateHostels();
            return record;
        },

        async update(id, updates = {}) {
            if (!id) throw new Error('Hostel ID is required');
            const cleanId = id.trim();
            const existing = await this.getById(cleanId);
            if (!existing) throw new Error(`Hostel ${cleanId} not found`);

            const patch = { updated_at: new Date().toISOString() };
            if (updates.name !== undefined) patch.name = updates.name.trim();
            if (updates.status !== undefined) patch.status = updates.status === 'OFF' ? 'OFF' : 'ACTIVE';
            if (updates.manager_user_id !== undefined) patch.manager_user_id = updates.manager_user_id;
            if (updates.blocks !== undefined) {
                patch.blocks = Array.isArray(updates.blocks)
                    ? updates.blocks
                    : (typeof updates.blocks === 'string'
                        ? updates.blocks.split(',').map(s => s.trim()).filter(Boolean)
                        : ['Block A', 'Block B']);
            }

            const current = this._memoryHostels || this._loadHostelsFromDisk();
            const normClean = (existing.id || cleanId).replace(/[\s\-_]/g, '').toLowerCase();
            const idx = current.findIndex(h => (h.id || '').replace(/[\s\-_]/g, '').toLowerCase() === normClean);
            if (idx >= 0) {
                current[idx] = { ...current[idx], ...patch };
            }
            this._memoryHostels = current;
            this._saveHostelsToDisk();
            await this._saveHostelsToSupabase();
            cache.invalidateHostels();
            return { ...existing, ...patch };
        },

        async delete(id) {
            if (!id) throw new Error('Hostel ID is required');
            const cleanId = id.trim();
            const existing = await this.getById(cleanId);
            const targetId = existing?.id || cleanId;
            const normTarget = targetId.toLowerCase().replace(/[\s\-_]/g, '');

            const current = this._memoryHostels || this._loadHostelsFromDisk();
            this._memoryHostels = current.filter(h => {
                const normH = (h.id || '').toLowerCase().replace(/[\s\-_]/g, '');
                return normH !== normTarget && h.id !== targetId;
            });
            this._saveHostelsToDisk();
            await this._saveHostelsToSupabase();
            cache.invalidateHostels();
            return { success: true, deletedId: targetId };
        },

        async assignManager(hostelId, managerUserId) {
            return this.update(hostelId, { manager_user_id: managerUserId });
        },

        async removeManager(hostelId) {
            return this.update(hostelId, { manager_user_id: null });
        }
    },

    // ==========================================
    // PRODUCTS
    // ==========================================
    products: {
        _localCatalogVersion: null,
        _lastCatalogVersionCheck: 0,

        _normalizeHostelCode(hostelId) {
            if (!hostelId || hostelId === 'all' || hostelId === 'ALL') return 'BH-13';
            const str = String(hostelId).trim().toUpperCase();
            const match = str.match(/^(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i) || str.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
            if (match) {
                return `${match[1].toUpperCase()}-${match[2]}`;
            }
            return str === 'CAMPUS' ? 'BH-13' : str.replace(/\s+/g, '-');
        },

        async ensureFreshCache(force = false) {
            const now = Date.now();
            if (!force && (now - (this._lastCatalogVersionCheck || 0) < 750)) {
                return;
            }
            if (!force && this._catalogVersionPromise) {
                return this._catalogVersionPromise;
            }
            this._catalogVersionPromise = (async () => {
                try {
                    const supabase = getSupabaseClient();
                    if (!supabase) return;
                    const { data, error } = await supabase
                        .from('app_availability')
                        .select('message')
                        .eq('id', 'catalog_version')
                        .maybeSingle();
                    if (!error && data && data.message) {
                        const remoteVer = String(data.message);
                        if (this._localCatalogVersion !== remoteVer) {
                            cache.invalidateProducts();
                            if (supabaseDb.inventory && supabaseDb.inventory._memoryHostelInventory) {
                                supabaseDb.inventory._memoryHostelInventory.clear();
                            }
                        }
                        this._localCatalogVersion = remoteVer;
                    }
                    this._lastCatalogVersionCheck = Date.now();
                } catch (e) { }
                finally {
                    this._catalogVersionPromise = null;
                }
            })();
            return this._catalogVersionPromise;
        },

        async bumpCatalogVersion() {
            const nextVer = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            this._localCatalogVersion = nextVer;
            this._lastCatalogVersionCheck = Date.now();
            cache.invalidateProducts();
            if (supabaseDb.inventory && supabaseDb.inventory._memoryHostelInventory) {
                // Keep freshly updated entries, only purge stale cached search/list snapshots
                cache.delete('inventory:all');
            }
            try {
                const supabase = getSupabaseClient();
                if (supabase) {
                    await supabase.from('app_availability').upsert([{
                        id: 'catalog_version',
                        is_locked: false,
                        lock_type: 'NONE',
                        message: nextVer,
                        updated_at: new Date().toISOString()
                    }]);
                }
            } catch (e) { }
            return nextVer;
        },

        _extractProductHostel(p) {
            if (!p) return 'BH-13';
            const hostelMatch = (p.tags || '').match(/hostel:\s*([A-Za-z0-9_ -]+?)(?:,|$)/i);
            const tagHostel = (hostelMatch && hostelMatch[1]) ? this._normalizeHostelCode(hostelMatch[1]) : null;
            const tagNorm = tagHostel ? tagHostel.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';

            if (p.hostel_id && p.hostel_id !== 'all' && p.hostel_id !== 'ALL') {
                const colHostel = this._normalizeHostelCode(p.hostel_id);
                const colNorm = colHostel.toUpperCase().replace(/[^A-Z0-9]/g, '');
                // PostgreSQL products.hostel_id defaults to BH-13 when omitted or dropped on FK fallback;
                // honor explicit non-campus hostel:<id> tag when column is still at the BH-13 default.
                if (colNorm === 'BH13' && tagHostel && tagNorm !== 'BH13' && tagNorm !== 'ALL' && tagNorm !== 'CAMPUS') {
                    return tagHostel;
                }
                return colHostel;
            }
            if (tagHostel) {
                return tagHostel;
            }
            return 'BH-13';
        },

        _extractAssignedHostels(p) {
            if (!p) return null;
            let rawList = null;
            if (Array.isArray(p.assigned_hostels) && p.assigned_hostels.length > 0) {
                rawList = p.assigned_hostels;
            } else if (typeof p.assigned_hostels === 'string' && p.assigned_hostels.trim()) {
                try {
                    const parsed = JSON.parse(p.assigned_hostels);
                    if (Array.isArray(parsed) && parsed.length > 0) rawList = parsed;
                } catch (e) {
                    rawList = p.assigned_hostels.split(',').map(s => s.trim()).filter(Boolean);
                }
            } else if (typeof p.tags === 'string') {
                const m = p.tags.match(/assigned_hostels:\s*([A-Za-z0-9_| -]+)/i);
                if (m && m[1]) {
                    rawList = m[1].split('|').map(s => s.trim()).filter(Boolean);
                }
            }
            if (!Array.isArray(rawList) || rawList.length === 0) return null;
            const normalized = Array.from(new Set(
                rawList
                    .filter(h => h && String(h).trim().toUpperCase() !== 'ALL')
                    .map(h => this._normalizeHostelCode(h))
                    .filter(Boolean)
            ));
            return normalized.length > 0 ? normalized : null;
        },

        _formatProduct(p) {
            if (!p) return null;
            // Stock strictly defaults to 0 for unstocked products.
            // Do not use legacy tags (e.g. stock:3 or stock:20) as stock fallback.
            const rawStock = (p.stock_left !== undefined && p.stock_left !== null) ? parseInt(p.stock_left, 10) : 0;
            const stock_left = isNaN(rawStock) || rawStock < 0 ? 0 : rawStock;
            const in_stock = Boolean(stock_left > 0 && p.in_stock !== false);

            // Extract normalized hostel_id and explicit assigned_hostels from direct column or tag fallback
            const assigned_hostels = this._extractAssignedHostels(p);
            const hostel_id = assigned_hostels && assigned_hostels.length > 0
                ? assigned_hostels[0]
                : this._extractProductHostel(p);
            const cleanOrigin = hostel_id.toUpperCase().replace(/[^A-Z0-9]/g, '');
            const isCampus = (!assigned_hostels || assigned_hostels.length === 0) &&
                (cleanOrigin === 'BH13' || cleanOrigin === 'ALL' || cleanOrigin === 'CAMPUS');

            let image_url = p.image_url;
            const supabaseBaseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
            const localUploads = getLocalUploadsSet();

            if (image_url && image_url.includes('supabase.co/storage/v1/object/public/products/')) {
                const filename = image_url.split('/').pop().split('?')[0];
                if (filename && localUploads.has(filename)) {
                    image_url = `/uploads/${filename}`;
                }
            } else if (image_url && image_url.startsWith('/uploads/')) {
                const filename = image_url.replace('/uploads/', '').split('?')[0];
                if (filename && localUploads.has(filename)) {
                    image_url = `/uploads/${filename}`;
                } else if (filename && supabaseBaseUrl) {
                    image_url = `${supabaseBaseUrl}/storage/v1/object/public/products/${filename}`;
                }
            }
            const parsedVersion = Number(p.version);
            const parsedPrep = p.prep_time_minutes !== undefined && p.prep_time_minutes !== null
                ? Math.max(1, parseInt(p.prep_time_minutes, 10) || 10)
                : 10;
            return {
                ...p,
                hostel_id,
                origin_hostel: hostel_id,
                assigned_hostels,
                prep_time_minutes: parsedPrep,
                is_campus_baseline: isCampus,
                version: Number.isFinite(parsedVersion) && parsedVersion >= 1 ? parsedVersion : 1,
                updated_at: p.updated_at || p.created_at || null,
                image_url,
                cost_price: Number(p.cost_price) || 0,
                description: (p.size !== undefined && p.size !== null && String(p.size).trim() !== '') ? p.size : p.name,
                badge: p.bestseller ? 'Bestseller' : (p.is_new ? 'New' : ''),
                rating: 4.5,
                is_active: true,
                stock_left,
                in_stock
            };
        },

        _applyHostelStockOverlay(prod, cleanHostel, hostelInventory = {}) {
            if (!prod || !cleanHostel) return prod;
            const normalizedTarget = this._normalizeHostelCode(cleanHostel);
            const rawOrigin = prod.origin_hostel || prod.hostel_id || 'BH-13';
            const originHostel = rawOrigin.toUpperCase().replace(/[^A-Z0-9]/g, '');
            const targetHostelNorm = normalizedTarget.toUpperCase().replace(/[^A-Z0-9]/g, '');
            const assignedList = Array.isArray(prod.assigned_hostels) && prod.assigned_hostels.length > 0
                ? prod.assigned_hostels
                : null;

            // Preserve origin hostel identity while assigning active hostel view
            prod.origin_hostel = this._normalizeHostelCode(rawOrigin);
            prod.hostel_id = normalizedTarget;

            // Strict multi-hostel assignment filter (without altering group-hostel inventory pools)
            if (assignedList) {
                const assignedNorms = assignedList.map(h => String(h).toUpperCase().replace(/[^A-Z0-9]/g, ''));
                if (!assignedNorms.includes(targetHostelNorm)) {
                    prod.deleted = true;
                    prod.stock_left = 0;
                    prod.in_stock = false;
                    prod.stock_updated_at = null;
                    return prod;
                }
                const override = hostelInventory[prod.id];
                if (override !== undefined) {
                    if (override.deleted) {
                        prod.deleted = true;
                        prod.stock_left = 0;
                        prod.in_stock = false;
                    } else {
                        prod.deleted = false;
                        prod.stock_left = Math.max(0, Number(override.stock_left) || 0);
                        prod.in_stock = Boolean(override.in_stock && prod.stock_left > 0);
                    }
                    prod.stock_updated_at = override.updated_at || null;
                } else {
                    prod.deleted = false;
                    prod.stock_left = 0;
                    prod.in_stock = false;
                    prod.stock_updated_at = null;
                }
                return prod;
            }

            const isCampusBaseline = originHostel === 'BH13' || originHostel === 'ALL' || originHostel === 'CAMPUS';
            let isSharedSibling = false;
            try {
                const hostelGroupService = require('../services/hostelGroupService');
                const siblings = hostelGroupService.getSiblingHostels(normalizedTarget);
                isSharedSibling = siblings.some(s => s.toUpperCase().replace(/[^A-Z0-9]/g, '') === originHostel);
            } catch (e) { }
            const isLocalCustom = (originHostel === targetHostelNorm) || isSharedSibling;

            const override = hostelInventory[prod.id];
            if (override !== undefined) {
                if (override.deleted) {
                    prod.deleted = true;
                    prod.stock_left = 0;
                    prod.in_stock = false;
                } else {
                    prod.deleted = false;
                    prod.stock_left = Math.max(0, Number(override.stock_left) || 0);
                    prod.in_stock = Boolean(override.in_stock && prod.stock_left > 0);
                }
                prod.stock_updated_at = override.updated_at || null;
            } else if (!isCampusBaseline && !isLocalCustom) {
                // Isolated custom product created specifically for a different hostel -> not in this hostel
                prod.deleted = true;
                prod.stock_left = 0;
                prod.in_stock = false;
                prod.stock_updated_at = null;
            } else {
                // Campus baseline catalog product OR local custom product for this hostel:
                // Strictly store-isolated inventory: each store maintains its own independent stock.
                // If this store has not had stock added for this item yet, stock is strictly 0.
                prod.deleted = false;
                prod.stock_left = 0;
                prod.in_stock = false;
                prod.stock_updated_at = null;
            }
            return prod;
        },

        async getAll({ includeInactive = false, category, subcategory, sort, hostel_id, force = false } = {}) {
            const cleanHostel = (hostel_id && hostel_id !== 'all' && hostel_id !== 'ALL') ? this._normalizeHostelCode(hostel_id) : null;
            const isFreshRequired = Boolean(force);
            await this.ensureFreshCache(isFreshRequired);
            const verTag = this._localCatalogVersion || '0';
            const cacheKey = `products:v_${verTag}:${cleanHostel || 'all'}:${category || 'all'}:${subcategory || 'all'}:${sort || 'default'}:${includeInactive}`;
            if (isFreshRequired) {
                cache.delete(cacheKey);
            }

            return await cache.wrap(cacheKey, async () => {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('PostgreSQL client unavailable. Verify SUPABASE_URL and credentials.');

                let data = null;
                let fetchError = null;

                const buildProductQuery = (selectCols) => {
                    let query = supabase.from('products').select(selectCols);
                    if (category && category !== 'All') {
                        const escapedCategory = String(category).replace(/[\\%_]/g, ch => `\\${ch}`);
                        query = query.ilike('category', `%${escapedCategory}%`);
                    }
                    if (subcategory && subcategory !== 'all') {
                        query = query.eq('subcategory', subcategory);
                    }
                    if (sort === 'price_asc') {
                        query = query.order('price', { ascending: true });
                    } else if (sort === 'price_desc') {
                        query = query.order('price', { ascending: false });
                    } else {
                        query = query.order('name', { ascending: true });
                    }
                    return query;
                };

                // Run product query and hostel inventory fetch in parallel to eliminate sequential DB RTT
                const productFetchPromise = (async () => {
                    const res = await buildProductQuery('id, hostel_id, assigned_hostels, prep_time_minutes, name, category, subcategory, price, mrp, cost_price, unit, size, image_url, image_alt, tags, in_stock, bestseller, is_new, created_at, version, updated_at');
                    if (!res.error) {
                        return { data: res.data, fetchError: null };
                    }
                    if (res.error.code === '42703' || (res.error.message && (res.error.message.includes('version') || res.error.message.includes('updated_at') || res.error.message.includes('hostel_id') || res.error.message.includes('assigned_hostels') || res.error.message.includes('prep_time_minutes')))) {
                        const fallbackRes = await buildProductQuery('id, name, category, subcategory, price, mrp, cost_price, unit, size, image_url, image_alt, tags, in_stock, bestseller, is_new, created_at');
                        if (!fallbackRes.error) {
                            return { data: fallbackRes.data, fetchError: null };
                        }
                        return { data: null, fetchError: fallbackRes.error };
                    }
                    return { data: null, fetchError: res.error };
                })().catch(e => ({ data: null, fetchError: e }));

                const inventoryFetchPromise = !supabaseDb.inventory
                    ? Promise.resolve(cleanHostel ? {} : {})
                    : (cleanHostel
                        ? supabaseDb.inventory.getHostelInventory(cleanHostel, isFreshRequired).catch(invErr => {
                            console.warn('[Hostel Inventory Load Note]:', invErr.message);
                            return {};
                        })
                        : supabaseDb.inventory.getAllHostelInventories(isFreshRequired).catch(allErr => {
                            console.warn('[All Hostel Inventories Load Note]:', allErr.message);
                            return {};
                        }));

                const [prodOutcome, resolvedInventory] = await Promise.all([productFetchPromise, inventoryFetchPromise]);
                data = prodOutcome.data;
                fetchError = prodOutcome.fetchError;

                if (fetchError) {
                    throw new Error(`PostgreSQL query error: ${fetchError.message}`);
                }

                if (cleanHostel) {
                    const hostelInventory = resolvedInventory || {};
                    return (data || []).map(p => {
                        const prod = this._formatProduct(p);
                        return this._applyHostelStockOverlay(prod, cleanHostel, hostelInventory);
                    });
                } else {
                    const allInventories = resolvedInventory || {};
                    return (data || []).map(p => {
                        const prod = this._formatProduct(p);
                        const targetHostel = prod.hostel_id || this._extractProductHostel(p);
                        const normTarget = supabaseDb.inventory._normalizeHostelId(targetHostel);
                        const hInv = allInventories[normTarget] || allInventories[targetHostel] || {};
                        const override = hInv[prod.id];
                        if (override !== undefined) {
                            prod.deleted = Boolean(override.deleted);
                            prod.stock_left = prod.deleted ? 0 : Math.max(0, Number(override.stock_left) || 0);
                            prod.in_stock = Boolean(override.in_stock && prod.stock_left > 0);
                            prod.stock_updated_at = override.updated_at || null;
                        } else {
                            // Unstocked products strictly default to 0 stock
                            prod.deleted = false;
                            prod.stock_left = 0;
                            prod.in_stock = false;
                            prod.stock_updated_at = null;
                        }
                        prod.hostel_id = targetHostel;
                        prod.origin_hostel = targetHostel;
                        return prod;
                    });
                }
            }, isFreshRequired ? 0 : 60000);
        },

        async getById(id, hostel_id = null, forceFresh = false) {
            const supabase = getSupabaseClient();
            if (!supabase) throw new Error('PostgreSQL client unavailable');

            await this.ensureFreshCache(forceFresh);

            const { data, error } = await supabase
                .from('products')
                .select('*')
                .eq('id', id)
                .maybeSingle();

            if (error) throw new Error(`PostgreSQL product fetch error: ${error.message}`);
            if (!data) return null;

            const prod = this._formatProduct(data);
            const targetHostel = (hostel_id && hostel_id !== 'all' && hostel_id !== 'ALL')
                ? this._normalizeHostelCode(hostel_id)
                : this._extractProductHostel(data);

            if (targetHostel && supabaseDb.inventory) {
                try {
                    const inv = await supabaseDb.inventory.getHostelInventory(targetHostel, forceFresh);
                    return this._applyHostelStockOverlay(prod, targetHostel, inv);
                } catch (e) { }
            }
            return prod;
        },

        async getByIds(ids, hostel_id = null, forceFresh = false) {
            if (!ids || ids.length === 0) return [];
            const supabase = getSupabaseClient();
            if (!supabase) return [];

            await this.ensureFreshCache(forceFresh);

            const { data, error } = await supabase
                .from('products')
                .select('*')
                .in('id', ids);

            if (error || !data) return [];
            const cleanHostel = (hostel_id && hostel_id !== 'all' && hostel_id !== 'ALL') ? this._normalizeHostelCode(hostel_id) : null;
            if (cleanHostel && supabaseDb.inventory) {
                let inv = {};
                try {
                    inv = await supabaseDb.inventory.getHostelInventory(cleanHostel, forceFresh);
                } catch (e) { }
                return data.map(p => {
                    const prod = this._formatProduct(p);
                    return this._applyHostelStockOverlay(prod, cleanHostel, inv);
                });
            } else {
                let allInventories = {};
                if (supabaseDb.inventory) {
                    try {
                        allInventories = await supabaseDb.inventory.getAllHostelInventories(forceFresh);
                    } catch (e) { }
                }
                return data.map(p => {
                    const prod = this._formatProduct(p);
                    const targetHostel = this._extractProductHostel(p);
                    const normTarget = supabaseDb.inventory._normalizeHostelId(targetHostel);
                    const hInv = allInventories[normTarget] || allInventories[targetHostel] || {};
                    const override = hInv[prod.id];
                    if (override !== undefined) {
                        prod.deleted = Boolean(override.deleted);
                        prod.stock_left = prod.deleted ? 0 : Math.max(0, Number(override.stock_left) || 0);
                        prod.in_stock = Boolean(override.in_stock && prod.stock_left > 0);
                        prod.stock_updated_at = override.updated_at || null;
                    } else {
                        prod.deleted = false;
                        prod.stock_left = 0;
                        prod.in_stock = false;
                        prod.stock_updated_at = null;
                    }
                    prod.hostel_id = targetHostel;
                    prod.origin_hostel = targetHostel;
                    return prod;
                });
            }
        },

        async getCategories() {
            const supabase = getSupabaseClient();
            if (!supabase) return [];

            const { data, error } = await supabase
                .from('products')
                .select('category');

            if (error || !data) return [];
            return Array.from(new Set(data.map(p => p.category).filter(Boolean)));
        },

        async search(queryText, hostel_id = null) {
            if (!queryText) return [];
            const supabase = getSupabaseClient();
            if (!supabase) return [];

            // Strip PostgREST filter metacharacters (, ( ) * \ " ' %) to prevent .or(...) DSL injection
            const clean = String(queryText).trim().replace(/[,()\\*"'%_]/g, ' ').replace(/\s+/g, ' ').trim();
            if (!clean) return [];

            const safePattern = `%${clean.slice(0, 80)}%`;
            let query = supabase
                .from('products')
                .select('*')
                .or(`name.ilike.${safePattern},category.ilike.${safePattern},tags.ilike.${safePattern}`)
                .limit(50);

            const { data, error } = await query;
            if (error || !data) return [];

            const cleanHostel = (hostel_id && hostel_id !== 'all' && hostel_id !== 'ALL') ? String(hostel_id).trim().toUpperCase() : null;
            if (cleanHostel && supabaseDb.inventory) {
                let inv = {};
                try {
                    inv = await supabaseDb.inventory.getHostelInventory(cleanHostel);
                } catch (e) { }
                return data.map(p => {
                    const prod = this._formatProduct(p);
                    return this._applyHostelStockOverlay(prod, cleanHostel, inv);
                });
            } else {
                let allInventories = {};
                if (supabaseDb.inventory) {
                    try {
                        allInventories = await supabaseDb.inventory.getAllHostelInventories();
                    } catch (e) { }
                }
                return data.map(p => {
                    const prod = this._formatProduct(p);
                    const targetHostel = this._extractProductHostel(p);
                    const normTarget = supabaseDb.inventory._normalizeHostelId(targetHostel);
                    const hInv = allInventories[normTarget] || allInventories[targetHostel] || {};
                    const override = hInv[prod.id];
                    if (override !== undefined) {
                        prod.deleted = Boolean(override.deleted);
                        prod.stock_left = prod.deleted ? 0 : Math.max(0, Number(override.stock_left) || 0);
                        prod.in_stock = Boolean(override.in_stock && prod.stock_left > 0);
                    } else {
                        prod.deleted = false;
                        prod.stock_left = 0;
                        prod.in_stock = false;
                    }
                    prod.hostel_id = targetHostel;
                    prod.origin_hostel = targetHostel;
                    return prod;
                });
            }
        },

        async getRandom(limit = 10, hostel_id = null) {
            const supabase = getSupabaseClient();
            if (!supabase) return [];

            let query = supabase
                .from('products')
                .select('*')
                .limit(50);

            const { data, error } = await query;
            if (error || !data) return [];

            const cleanHostel = (hostel_id && hostel_id !== 'all' && hostel_id !== 'ALL') ? String(hostel_id).trim().toUpperCase() : null;
            let formatted = [];
            if (cleanHostel && supabaseDb.inventory) {
                let inv = {};
                try {
                    inv = await supabaseDb.inventory.getHostelInventory(cleanHostel);
                } catch (e) { }
                formatted = data.map(p => {
                    const prod = this._formatProduct(p);
                    return this._applyHostelStockOverlay(prod, cleanHostel, inv);
                }).filter(p => p.in_stock && !p.deleted);
            } else {
                let allInventories = {};
                if (supabaseDb.inventory) {
                    try {
                        allInventories = await supabaseDb.inventory.getAllHostelInventories();
                    } catch (e) { }
                }
                formatted = data.map(p => {
                    const prod = this._formatProduct(p);
                    const targetHostel = this._extractProductHostel(p);
                    const normTarget = supabaseDb.inventory._normalizeHostelId(targetHostel);
                    const hInv = allInventories[normTarget] || allInventories[targetHostel] || {};
                    const override = hInv[prod.id];
                    if (override !== undefined) {
                        prod.deleted = Boolean(override.deleted);
                        prod.stock_left = prod.deleted ? 0 : Math.max(0, Number(override.stock_left) || 0);
                        prod.in_stock = Boolean(override.in_stock && prod.stock_left > 0);
                    } else {
                        prod.deleted = false;
                        prod.stock_left = 0;
                        prod.in_stock = false;
                    }
                    prod.hostel_id = targetHostel;
                    prod.origin_hostel = targetHostel;
                    return prod;
                }).filter(p => p.in_stock && !p.deleted);
            }

            const shuffled = [...formatted].sort(() => 0.5 - Math.random());
            return shuffled.slice(0, limit);
        },

        async create(productData) {
            const supabase = getSupabaseClient();
            if (!supabase) throw new Error('PostgreSQL client unavailable');

            const id = productData.id || `prod_${uuidv4().slice(0, 8)}`;
            const stockNum = productData.stock_left !== undefined ? Math.max(0, parseInt(productData.stock_left, 10) || 0) : 0;
            const inStock = stockNum > 0 && productData.in_stock !== false;
            const assignedHostelsList = Array.isArray(productData.assigned_hostels) && productData.assigned_hostels.length > 0
                ? Array.from(new Set(productData.assigned_hostels.map(h => this._normalizeHostelCode(h)).filter(Boolean)))
                : null;
            const hostelId = assignedHostelsList && assignedHostelsList.length > 0
                ? assignedHostelsList[0]
                : this._normalizeHostelCode(productData.hostel_id || 'BH-13');
            const prepTimeMinutes = productData.prep_time_minutes !== undefined && productData.prep_time_minutes !== null && productData.prep_time_minutes !== ''
                ? Math.max(1, parseInt(productData.prep_time_minutes, 10) || 10)
                : 10;
            const now = new Date().toISOString();

            const existingTags = (productData.tags || '')
                .split(',')
                .map(t => t.trim())
                .filter(t => t && !t.startsWith('stock:') && !t.startsWith('hostel:') && !t.startsWith('assigned_hostels:'));
            existingTags.push(`stock:${stockNum}`);
            existingTags.push(`hostel:${hostelId}`);
            const finalTags = existingTags.join(', ');

            const record = {
                id,
                hostel_id: hostelId,
                assigned_hostels: assignedHostelsList,
                prep_time_minutes: prepTimeMinutes,
                name: productData.name,
                category: productData.category || 'Snacks & Drinks',
                subcategory: productData.subcategory || '',
                price: Number(productData.price) || 0,
                mrp: Number(productData.mrp || productData.price) || 0,
                cost_price: Number(productData.cost_price !== undefined ? productData.cost_price : (productData.cost !== undefined ? productData.cost : 0)) || 0,
                unit: productData.unit || 'piece',
                size: productData.size || productData.description || '',
                image_url: productData.image_url || '',
                image_alt: productData.image_alt || productData.name || '',
                in_stock: inStock,
                bestseller: Boolean(productData.bestseller),
                is_new: Boolean(productData.is_new),
                tags: finalTags,
                version: 1,
                updated_at: now
            };

            let data = null;
            let error = null;

            try {
                const res = await supabase
                    .from('products')
                    .insert([record])
                    .select()
                    .single();
                data = res.data;
                error = res.error;
            } catch (e) {
                error = e;
            }

            if (error && (error.code === '42703' || error.code === '23503' || (error.message && (error.message.includes('version') || error.message.includes('updated_at') || error.message.includes('hostel_id') || error.message.includes('assigned_hostels') || error.message.includes('prep_time_minutes'))))) {
                const fallbackRecord = { ...record };
                if (error.code === '23503' || (error.message && error.message.includes('hostel_id'))) {
                    delete fallbackRecord.hostel_id;
                }
                if (error.code === '42703' || (error.message && (error.message.includes('assigned_hostels') || error.message.includes('prep_time_minutes')))) {
                    delete fallbackRecord.assigned_hostels;
                    delete fallbackRecord.prep_time_minutes;
                }
                if (error.code === '42703' || (error.message && (error.message.includes('version') || error.message.includes('updated_at')))) {
                    delete fallbackRecord.version;
                    delete fallbackRecord.updated_at;
                }
                const res2 = await supabase
                    .from('products')
                    .insert([fallbackRecord])
                    .select()
                    .single();
                data = res2.data;
                error = res2.error;
            }

            if (error) {
                throw new Error(`PostgreSQL product insert error: ${error.message}`);
            }

            await this.bumpCatalogVersion();
            return this._formatProduct(data);
        },

        async update(id, updates, options = {}) {
            const supabase = getSupabaseClient();
            if (!supabase) throw new Error('PostgreSQL client unavailable');

            const updateFields = {};
            if (updates.name !== undefined) updateFields.name = String(updates.name).trim();
            if (updates.category !== undefined) updateFields.category = updates.category;
            if (updates.subcategory !== undefined) updateFields.subcategory = updates.subcategory;
            if (updates.price !== undefined) updateFields.price = Number(updates.price);
            if (updates.mrp !== undefined) updateFields.mrp = Number(updates.mrp);
            if (updates.cost_price !== undefined || updates.cost !== undefined) {
                updateFields.cost_price = Number(updates.cost_price !== undefined ? updates.cost_price : updates.cost) || 0;
            }
            if (updates.unit !== undefined) updateFields.unit = updates.unit;
            if (updates.size !== undefined) {
                updateFields.size = updates.size;
            } else if (updates.description !== undefined) {
                updateFields.size = updates.description;
            }
            if (updates.image_url !== undefined) updateFields.image_url = updates.image_url;
            if (updates.image_alt !== undefined) updateFields.image_alt = updates.image_alt;
            if (updates.in_stock !== undefined) updateFields.in_stock = Boolean(updates.in_stock);
            if (updates.bestseller !== undefined) updateFields.bestseller = Boolean(updates.bestseller);
            if (updates.is_new !== undefined) updateFields.is_new = Boolean(updates.is_new);
            if (updates.tags !== undefined) {
                if (typeof updates.tags === 'string') {
                    updateFields.tags = updates.tags
                        .split(',')
                        .map(t => t.trim())
                        .filter(t => t && !/^hostel:/i.test(t) && !/^assigned_hostels:/i.test(t) && !/^stock:/i.test(t))
                        .join(', ');
                } else {
                    updateFields.tags = updates.tags;
                }
            }
            if (updates.prep_time_minutes !== undefined && updates.prep_time_minutes !== null && updates.prep_time_minutes !== '') {
                updateFields.prep_time_minutes = Math.max(1, parseInt(updates.prep_time_minutes, 10) || 10);
            }
            if (updates.assigned_hostels !== undefined) {
                if (Array.isArray(updates.assigned_hostels) && updates.assigned_hostels.length > 0) {
                    updateFields.assigned_hostels = Array.from(new Set(
                        updates.assigned_hostels.map(h => this._normalizeHostelCode(h)).filter(Boolean)
                    ));
                } else {
                    updateFields.assigned_hostels = null;
                }
            }
            if (updates.hostel_id !== undefined && updates.hostel_id !== 'all' && updates.hostel_id !== 'ALL') {
                updateFields.hostel_id = this._normalizeHostelCode(updates.hostel_id);
            }

            const rawExpectedVer = options.expectedVersion !== undefined ? options.expectedVersion : updates.expected_version;
            const hasExpectedVer = rawExpectedVer !== undefined && rawExpectedVer !== null && rawExpectedVer !== '' && !isNaN(Number(rawExpectedVer));
            const expectedVer = hasExpectedVer ? Number(rawExpectedVer) : null;

            if (Object.keys(updateFields).length === 0) {
                return await this.getById(id, options.hostelId || null, true);
            }

            const buildConflictError = async (currentVersion = null) => {
                let latestProduct = null;
                try {
                    latestProduct = await this.getById(id, options.hostelId || null, true);
                } catch (e) { }
                const conflictErr = new Error(
                    `Conflict: This product was updated by another administrator${currentVersion ? ` (v${currentVersion})` : ''}. Please review the latest values before saving.`
                );
                conflictErr.status = 409;
                conflictErr.code = 'CONFLICT';
                conflictErr.latestProduct = latestProduct;
                return conflictErr;
            };

            const maxAttempts = hasExpectedVer ? 1 : 3;
            let data = null;

            for (let attempt = 0; attempt < maxAttempts; attempt++) {
                const { data: currentRow, error: readErr } = await supabase
                    .from('products')
                    .select('*')
                    .eq('id', id)
                    .maybeSingle();

                if (readErr) {
                    throw new Error(`PostgreSQL product read error: ${readErr.message}`);
                }
                if (!currentRow) {
                    const notFoundErr = new Error('Product not found');
                    notFoundErr.status = 404;
                    notFoundErr.code = 'NOT_FOUND';
                    throw notFoundErr;
                }

                // Keep tags hostel:<id> synced if hostel_id changed without explicit tags override
                if (updateFields.hostel_id && updateFields.tags === undefined) {
                    const baseTags = (currentRow.tags || '')
                        .split(',')
                        .map(t => t.trim())
                        .filter(t => t && !t.startsWith('hostel:'));
                    baseTags.push(`hostel:${updateFields.hostel_id}`);
                    updateFields.tags = baseTags.join(', ');
                }

                const hasVersionColumn = currentRow.version !== undefined && currentRow.version !== null;
                const currentVer = hasVersionColumn ? (Number(currentRow.version) || 1) : 1;

                if (hasExpectedVer && hasVersionColumn && currentVer !== expectedVer) {
                    throw await buildConflictError(currentVer);
                }

                const nowIso = new Date().toISOString();
                const attemptFields = { ...updateFields };
                if (hasVersionColumn) {
                    attemptFields.version = currentVer + 1;
                    attemptFields.updated_at = nowIso;
                }

                let query = supabase
                    .from('products')
                    .update(attemptFields)
                    .eq('id', id);

                if (hasVersionColumn) {
                    query = query.eq('version', currentVer);
                }

                let res = await query.select().maybeSingle();

                if (res.error && (res.error.code === '42703' || res.error.code === '23503' || (res.error.message && (res.error.message.includes('hostel_id') || res.error.message.includes('version') || res.error.message.includes('updated_at'))))) {
                    const fallbackUpdates = { ...attemptFields };
                    let keepVersionCheck = hasVersionColumn;
                    if (res.error.code === '23503' || (res.error.message && res.error.message.includes('hostel_id'))) {
                        delete fallbackUpdates.hostel_id;
                    }
                    if (res.error.code === '42703' || (res.error.message && (res.error.message.includes('version') || res.error.message.includes('updated_at')))) {
                        delete fallbackUpdates.version;
                        delete fallbackUpdates.updated_at;
                        keepVersionCheck = false;
                    }
                    let fallbackQuery = supabase
                        .from('products')
                        .update(fallbackUpdates)
                        .eq('id', id);
                    if (keepVersionCheck) {
                        fallbackQuery = fallbackQuery.eq('version', currentVer);
                    }
                    res = await fallbackQuery
                        .select()
                        .maybeSingle();
                }

                if (res.error) {
                    throw new Error(`PostgreSQL product update error: ${res.error.message}`);
                }

                if (res.data) {
                    data = res.data;
                    break;
                }

                // 0 rows matched on conditional version check -> concurrent modification won the race
                if (hasExpectedVer || attempt === maxAttempts - 1) {
                    throw await buildConflictError();
                }
            }

            if (!data) {
                throw await buildConflictError();
            }

            await this.bumpCatalogVersion();
            return this._formatProduct(data);
        },

        async adjustStock(id, delta, hostel_id = null) {
            const cleanHostel = (hostel_id && hostel_id !== 'all' && hostel_id !== 'ALL') ? this._normalizeHostelCode(hostel_id) : 'BH-13';
            const existing = await this.getById(id, cleanHostel, true);
            if (!existing) {
                const err = new Error('Product not found');
                err.status = 404;
                throw err;
            }
            if (supabaseDb.inventory) {
                const res = await supabaseDb.inventory.adjustProductStock(cleanHostel, id, Number(delta) || 0);
                return { ...existing, stock_left: res.stock_left, in_stock: res.in_stock, stock_updated_at: res.stock_updated_at, hostel_id: cleanHostel };
            }
            return existing;
        },

        async toggleStock(id, hostel_id = null) {
            const cleanHostel = (hostel_id && hostel_id !== 'all' && hostel_id !== 'ALL') ? this._normalizeHostelCode(hostel_id) : 'BH-13';
            const current = await this.getById(id, cleanHostel, true);
            if (!current) {
                const err = new Error('Product not found');
                err.status = 404;
                throw err;
            }
            const newInStock = !current.in_stock;
            const newStock = newInStock ? (current.stock_left > 0 ? current.stock_left : 0) : 0;
            if (supabaseDb.inventory) {
                const res = await supabaseDb.inventory.setProductStock(cleanHostel, id, {
                    in_stock: newInStock,
                    stock_left: newStock,
                    deleted: false
                });
                return { ...current, in_stock: res.in_stock, stock_left: res.stock_left, stock_updated_at: res.stock_updated_at, hostel_id: cleanHostel };
            }
            return { ...current, in_stock: newInStock, stock_left: newStock, hostel_id: cleanHostel };
        },

        async deactivate(id) {
            return await this.update(id, { in_stock: false, stock_left: 0 });
        },

        async delete(id) {
            const supabase = getSupabaseClient();
            if (!supabase) throw new Error('PostgreSQL client unavailable');

            // 1. Verify no historical order_items reference this product before clearing user carts
            const { count: orderItemRefs, error: refErr } = await supabase
                .from('order_items')
                .select('id', { count: 'exact', head: true })
                .eq('product_id', id);

            if (refErr) {
                throw new Error(`PostgreSQL product reference check error: ${refErr.message}`);
            }
            if ((orderItemRefs || 0) > 0) {
                throw new Error('Cannot hard-delete product referenced by existing orders; deactivate stock instead.');
            }

            // 2. Clean up cart_items referencing this product only after verifying deletion is safe
            const { error: cartDelErr } = await supabase.from('cart_items').delete().eq('product_id', id);
            if (cartDelErr) {
                throw new Error(`PostgreSQL cart_items cleanup error: ${cartDelErr.message}`);
            }

            // 3. Perform the actual delete in Supabase products table
            const { data, error } = await supabase
                .from('products')
                .delete()
                .eq('id', id)
                .select();

            if (error) {
                throw new Error(`PostgreSQL product delete error: ${error.message}`);
            }

            // 3. Remove product from all hostel inventories (memory, local file, app_availability)
            if (supabaseDb.inventory) {
                try {
                    await supabaseDb.inventory.removeProductFromAllInventories(id);
                } catch (invErr) {
                    console.warn('[Inventory Cleanup Warning]:', invErr.message);
                }
            }

            await this.bumpCatalogVersion();
            return { success: true, deletedData: data };
        }
    },

    // ==========================================
    // MULTI-HOSTEL DARK STORE INVENTORY
    // ==========================================
    inventory: {
        _memoryHostelInventory: new Map(),
        _localFilePath: path.join(__dirname, '..', 'data', 'hostel_inventory.json'),

        async removeProductFromAllInventories(productId) {
            if (!productId) return;
            // 1. Clear from in-memory hostel inventories
            for (const [hostel, inv] of this._memoryHostelInventory.entries()) {
                if (inv && inv[productId]) {
                    delete inv[productId];
                    this._memoryHostelInventory.set(hostel, inv);
                }
            }

            // 2. Clear from local hostel_inventory.json file
            const fileData = this._loadLocalFile();
            let fileChanged = false;
            for (const hostel of Object.keys(fileData)) {
                if (fileData[hostel] && fileData[hostel][productId]) {
                    delete fileData[hostel][productId];
                    fileChanged = true;
                }
            }
            if (fileChanged) {
                this._saveLocalFile(fileData);
            }

            // 3. Clear from app_availability in Supabase
            const supabase = getSupabaseClient();
            if (supabase) {
                try {
                    const { data: rows } = await supabase
                        .from('app_availability')
                        .select('id, message')
                        .like('id', 'inventory_%');

                    if (rows && rows.length > 0) {
                        for (const row of rows) {
                            try {
                                const inv = JSON.parse(row.message || '{}');
                                if (inv && inv[productId]) {
                                    delete inv[productId];
                                    await supabase
                                        .from('app_availability')
                                        .update({
                                            message: JSON.stringify(inv),
                                            updated_at: new Date().toISOString()
                                        })
                                        .eq('id', row.id);
                                }
                            } catch (pErr) { }
                        }
                    }
                } catch (dbErr) {
                    console.warn('[app_availability cleanup note]:', dbErr.message);
                }
            }
        },

        _normalizeHostelId(hostelId) {
            if (!hostelId || hostelId === 'all' || hostelId === 'ALL') return 'BH-13';
            let str = String(hostelId).trim().toUpperCase();
            const match = str.match(/^(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i) || str.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
            if (match) {
                return `${match[1].toUpperCase()}-${match[2]}`;
            }
            return str.replace(/[^A-Z0-9]/g, '');
        },

        _getStorageKey(hostelId) {
            const clean = this._normalizeHostelId(hostelId);
            return `inventory_${clean.replace(/[^A-Z0-9]/g, '_')}`;
        },

        _loadLocalFile() {
            try {
                if (fs.existsSync(this._localFilePath)) {
                    return JSON.parse(fs.readFileSync(this._localFilePath, 'utf8'));
                }
            } catch (e) {
                console.warn('[Hostel Inventory Local Read Warning]:', e.message);
            }
            return {};
        },

        _saveLocalFile(data) {
            try {
                fs.writeFileSync(this._localFilePath, JSON.stringify(data, null, 2), 'utf8');
            } catch (e) {
                // Read-only filesystem on serverless environments
            }
        },

        async getHostelInventory(hostelId, forceFresh = false) {
            const normHostel = this._normalizeHostelId(hostelId);
            let poolId = normHostel;
            try {
                const hostelGroupService = require('../services/hostelGroupService');
                await hostelGroupService.init(forceFresh).catch(() => {});
                poolId = hostelGroupService.getSharedPoolId(normHostel);
            } catch (e) { }
            const key = this._getStorageKey(poolId);

            if (supabaseDb.products && typeof supabaseDb.products.ensureFreshCache === 'function') {
                await supabaseDb.products.ensureFreshCache(forceFresh);
            }

            if (forceFresh) {
                this._memoryHostelInventory.delete(poolId);
                this._memoryHostelInventory.delete(normHostel);
                cache.delete(`inventory:hostel:${poolId}`);
                cache.delete(`inventory:hostel:${normHostel}`);
            }

            return await cache.wrap(`inventory:hostel:${poolId}`, async () => {
                // 1. Fetch from Supabase app_availability table as authoritative single source of truth
                const supabase = getSupabaseClient();
                if (supabase) {
                    try {
                        const { data, error } = await supabase
                            .from('app_availability')
                            .select('id, message, updated_at')
                            .eq('id', key)
                            .maybeSingle();

                        if (!error) {
                            if (data && data.message) {
                                try {
                                    const parsed = JSON.parse(data.message);
                                    if (parsed && typeof parsed === 'object') {
                                        this._memoryHostelInventory.set(poolId, parsed);
                                        this._memoryHostelInventory.set(normHostel, parsed);
                                        return parsed;
                                    }
                                } catch (parseErr) { }
                            } else if (!data) {
                                // Authoritative empty inventory when Supabase has no row yet for this hostel
                                const emptyInv = {};
                                this._memoryHostelInventory.set(poolId, emptyInv);
                                this._memoryHostelInventory.set(normHostel, emptyInv);
                                return emptyInv;
                            }
                        }
                    } catch (dbErr) {
                        console.warn('[Hostel Inventory DB Fetch Note]:', dbErr.message);
                    }
                }

                // 2. Secondary fallback: check memory cache (only when DB unreachable)
                if (this._memoryHostelInventory.has(poolId)) {
                    return this._memoryHostelInventory.get(poolId);
                }
                if (this._memoryHostelInventory.has(normHostel)) {
                    return this._memoryHostelInventory.get(normHostel);
                }

                // 3. Fallback to local file (offline / local test fixtures only)
                const fileData = this._loadLocalFile();
                const hostelData = fileData[poolId]
                    || fileData[poolId.toUpperCase().replace(/[^A-Z0-9]/g, '')]
                    || fileData[normHostel]
                    || fileData[normHostel.replace('-', ' ')]
                    || fileData[normHostel.replace('-', '')]
                    || {};
                this._memoryHostelInventory.set(poolId, hostelData);
                this._memoryHostelInventory.set(normHostel, hostelData);
                return hostelData;
            }, forceFresh ? 0 : 10000);
        },

        async getAllHostelInventories(forceFresh = false) {
            if (supabaseDb.products && typeof supabaseDb.products.ensureFreshCache === 'function') {
                await supabaseDb.products.ensureFreshCache(forceFresh);
            }
            if (forceFresh) {
                cache.delete('inventory:all');
            }

            return await cache.wrap('inventory:all', async () => {
                const result = {};

                // 1. Supabase app_availability table (authoritative single source of truth)
                const supabase = getSupabaseClient();
                let dbSucceeded = false;
                if (supabase) {
                    try {
                        const { data, error } = await supabase
                            .from('app_availability')
                            .select('id, message')
                            .like('id', 'inventory_%');

                        if (!error && Array.isArray(data)) {
                            dbSucceeded = true;
                            for (const row of data) {
                                const rawHostel = row.id.replace(/^inventory_/, '').replace(/_/g, '-');
                                const normHostel = this._normalizeHostelId(rawHostel);
                                try {
                                    const parsed = JSON.parse(row.message);
                                    if (parsed && typeof parsed === 'object') {
                                        result[normHostel] = parsed;
                                        this._memoryHostelInventory.set(normHostel, parsed);
                                    }
                                } catch (e) { }
                            }
                        }
                    } catch (dbErr) {
                        console.warn('[All Hostel Inventory Fetch Note]:', dbErr.message);
                    }
                }

                if (!dbSucceeded) {
                    for (const [hostel, inv] of this._memoryHostelInventory.entries()) {
                        result[hostel] = inv;
                    }
                    const fileData = this._loadLocalFile();
                    for (const [hostel, inv] of Object.entries(fileData)) {
                        if (!result[hostel]) result[hostel] = inv;
                    }
                }

                return result;
            }, forceFresh ? 0 : 10000);
        },

        async _mutateHostelInventory(hostelId, mutatorFn) {
            const normHostel = this._normalizeHostelId(hostelId);
            let poolId = normHostel;
            let siblingHostels = [normHostel];
            try {
                const hostelGroupService = require('../services/hostelGroupService');
                await hostelGroupService.init().catch(() => {});
                poolId = hostelGroupService.getSharedPoolId(normHostel);
                siblingHostels = hostelGroupService.getSiblingHostels(normHostel);
            } catch (e) { }

            const key = this._getStorageKey(poolId);
            const supabase = getSupabaseClient();
            const MAX_CAS_RETRIES = 8;

            let finalInv = null;
            let mutationResult = null;

            if (supabase) {
                for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt++) {
                    const { data: existingRow, error: readErr } = await supabase
                        .from('app_availability')
                        .select('id, message, updated_at')
                        .eq('id', key)
                        .maybeSingle();

                    if (readErr) {
                        throw new Error(`Failed to read inventory from database: ${readErr.message}`);
                    }

                    let currentInv = {};
                    if (existingRow && existingRow.message) {
                        try {
                            const parsed = JSON.parse(existingRow.message);
                            if (parsed && typeof parsed === 'object') {
                                currentInv = { ...parsed };
                            }
                        } catch (pErr) { }
                    }

                    // Deep-copy target keys via mutator
                    const workingInv = JSON.parse(JSON.stringify(currentInv));
                    mutationResult = await mutatorFn(workingInv, { poolId, normHostel, siblingHostels });
                    const nextMessage = JSON.stringify(workingInv);
                    const nextUpdatedAt = new Date().toISOString();

                    if (existingRow) {
                        let updateQuery = supabase
                            .from('app_availability')
                            .update({
                                is_locked: false,
                                lock_type: 'NONE',
                                message: nextMessage,
                                updated_at: nextUpdatedAt
                            })
                            .eq('id', key);

                        if (existingRow.updated_at) {
                            updateQuery = updateQuery.eq('updated_at', existingRow.updated_at);
                        } else if (existingRow.message !== undefined && existingRow.message !== null) {
                            updateQuery = updateQuery.eq('message', existingRow.message);
                        }

                        const { data: casRows, error: casErr } = await updateQuery.select('id');
                        if (casErr) {
                            throw new Error(`Failed to persist inventory to database: ${casErr.message}`);
                        }
                        if (Array.isArray(casRows) && casRows.length > 0) {
                            finalInv = workingInv;
                            break;
                        }
                    } else {
                        const { error: insertErr } = await supabase
                            .from('app_availability')
                            .insert([{
                                id: key,
                                is_locked: false,
                                lock_type: 'NONE',
                                message: nextMessage,
                                updated_at: nextUpdatedAt
                            }]);

                        if (!insertErr) {
                            finalInv = workingInv;
                            break;
                        }
                        if (insertErr.code !== '23505') {
                            throw new Error(`Failed to initialize hostel inventory in database: ${insertErr.message}`);
                        }
                    }

                    // Another request won CAS; retry cleanly with jittered backoff
                    if (attempt < MAX_CAS_RETRIES - 1) {
                        await new Promise(r => setTimeout(r, 15 + Math.floor(Math.random() * 25)));
                    }
                }

                if (!finalInv) {
                    const err = new Error('Concurrent inventory modification detected. Please retry.');
                    err.status = 409;
                    err.code = 'CONFLICT';
                    throw err;
                }

                // Propagate merged pool snapshot to sibling hostel keys when shared group active
                if (poolId !== normHostel && siblingHostels.length > 0) {
                    const syncRows = siblingHostels.map(sib => ({
                        id: this._getStorageKey(sib),
                        is_locked: false,
                        lock_type: 'NONE',
                        message: JSON.stringify(finalInv),
                        updated_at: new Date().toISOString()
                    }));
                    const { error: sibErr } = await supabase.from('app_availability').upsert(syncRows);
                    if (sibErr) {
                        throw new Error(`Failed to sync sibling hostel inventory: ${sibErr.message}`);
                    }
                }
            } else {
                const currentInv = JSON.parse(JSON.stringify(await this.getHostelInventory(poolId, true) || {}));
                mutationResult = await mutatorFn(currentInv, { poolId, normHostel, siblingHostels });
                finalInv = currentInv;
            }

            this._memoryHostelInventory.set(poolId, finalInv);
            for (const sib of siblingHostels) {
                this._memoryHostelInventory.set(sib, finalInv);
            }

            if (!isServerlessRuntime()) {
                const fileData = this._loadLocalFile();
                fileData[poolId] = finalInv;
                for (const sib of siblingHostels) {
                    fileData[sib] = finalInv;
                }
                this._saveLocalFile(fileData);
            }

            if (supabaseDb.products && typeof supabaseDb.products.bumpCatalogVersion === 'function') {
                await supabaseDb.products.bumpCatalogVersion();
            } else {
                cache.invalidateProducts();
                cache.clearByPrefix('home:base:');
            }

            cache.set(`inventory:hostel:${poolId}`, finalInv, 10000);
            for (const sib of siblingHostels) {
                cache.set(`inventory:hostel:${sib}`, finalInv, 10000);
            }

            return { inv: finalInv, poolId, normHostel, siblingHostels, result: mutationResult };
        },

        async setProductStock(hostelId, productId, { stock_left, in_stock, deleted, expected_stock_updated_at }) {
            const hasExpectedStockToken = expected_stock_updated_at !== undefined;
            const out = await this._mutateHostelInventory(hostelId, async (inv) => {
                const existingEntry = inv[productId];
                const currentStockUpdatedAt = existingEntry?.updated_at || null;
                if (hasExpectedStockToken && currentStockUpdatedAt !== (expected_stock_updated_at || null)) {
                    const conflictErr = new Error('Conflict: Stock/availability for this product was just updated by another admin. Refresh and retry.');
                    conflictErr.status = 409;
                    conflictErr.code = 'CONFLICT';
                    conflictErr.latestStock = existingEntry || { stock_left: 0, in_stock: false, updated_at: null };
                    throw conflictErr;
                }

                const isDeleted = Boolean(deleted);
                const finalStock = isDeleted ? 0 : Math.max(0, parseInt(stock_left !== undefined ? stock_left : 0, 10) || 0);
                const finalInStock = isDeleted ? false : (finalStock > 0 && (in_stock !== undefined ? Boolean(in_stock) : true));
                const nowIso = new Date().toISOString();

                inv[productId] = {
                    stock_left: finalStock,
                    in_stock: finalInStock,
                    deleted: isDeleted,
                    updated_at: nowIso
                };
                return inv[productId];
            });

            return {
                productId,
                stock_left: out.result.stock_left,
                in_stock: out.result.in_stock,
                deleted: out.result.deleted,
                stock_updated_at: out.result.updated_at,
                hostel_id: out.normHostel,
                shared_pool_id: out.poolId
            };
        },

        async adjustProductStock(hostelId, productId, delta, { expected_stock_updated_at } = {}) {
            const numericDelta = Number(delta) || 0;
            const hasExpectedStockToken = expected_stock_updated_at !== undefined;
            const out = await this._mutateHostelInventory(hostelId, async (inv) => {
                const existingEntry = inv[productId];
                const currentStockUpdatedAt = existingEntry?.updated_at || null;
                if (hasExpectedStockToken && currentStockUpdatedAt !== (expected_stock_updated_at || null)) {
                    const conflictErr = new Error('Conflict: Stock for this product was just updated by another admin. Refresh and retry.');
                    conflictErr.status = 409;
                    conflictErr.code = 'CONFLICT';
                    conflictErr.latestStock = existingEntry || { stock_left: 0, in_stock: false, updated_at: null };
                    throw conflictErr;
                }

                const currentStock = existingEntry && !existingEntry.deleted
                    ? Math.max(0, Number(existingEntry.stock_left) || 0)
                    : 0;
                const finalStock = Math.max(0, currentStock + numericDelta);
                const finalInStock = finalStock > 0;
                const nowIso = new Date().toISOString();

                inv[productId] = {
                    stock_left: finalStock,
                    in_stock: finalInStock,
                    deleted: false,
                    updated_at: nowIso
                };
                return inv[productId];
            });

            return {
                productId,
                stock_left: out.result.stock_left,
                in_stock: out.result.in_stock,
                deleted: false,
                stock_updated_at: out.result.updated_at,
                hostel_id: out.normHostel,
                shared_pool_id: out.poolId
            };
        },

        async batchUpdateStock(hostelId, updates = []) {
            if (!Array.isArray(updates) || updates.length === 0) return;
            await this._mutateHostelInventory(hostelId, async (inv) => {
                const nowIso = new Date().toISOString();
                for (const u of updates) {
                    if (u.productId) {
                        const finalStock = Math.max(0, parseInt(u.newStock, 10) || 0);
                        inv[u.productId] = {
                            stock_left: finalStock,
                            in_stock: u.newInStock !== undefined ? Boolean(u.newInStock) : finalStock > 0,
                            deleted: false,
                            updated_at: nowIso
                        };
                    }
                }
            });
        },

        async deductStockBatch(hostelId, deductions = []) {
            if (!Array.isArray(deductions) || deductions.length === 0) return;
            await this._mutateHostelInventory(hostelId, async (inv, normHostel) => {
                const nowIso = new Date().toISOString();
                for (const d of deductions) {
                    if (!d || !d.productId) continue;
                    const rec = inv[d.productId];
                    if (rec === undefined || rec.deleted) {
                        throw new Error(`"${d.name || d.productId}" is currently out of stock in ${normHostel}.`);
                    }
                    const curStock = Math.max(0, parseInt(rec.stock_left, 10) || 0);
                    const qty = Math.max(1, parseInt(d.deltaQty || d.quantity, 10) || 1);
                    if (!rec.in_stock || curStock <= 0) {
                        throw new Error(`"${d.name || d.productId}" is currently out of stock in ${normHostel}.`);
                    }
                    if (qty > curStock) {
                        throw new Error(`Only ${curStock} unit(s) of "${d.name || d.productId}" available in ${normHostel}. Please adjust quantity.`);
                    }
                }
                for (const d of deductions) {
                    if (!d || !d.productId) continue;
                    const rec = inv[d.productId];
                    const curStock = Math.max(0, parseInt(rec.stock_left, 10) || 0);
                    const qty = Math.max(1, parseInt(d.deltaQty || d.quantity, 10) || 1);
                    const nextStock = Math.max(0, curStock - qty);
                    inv[d.productId] = {
                        stock_left: nextStock,
                        in_stock: nextStock > 0,
                        deleted: false,
                        updated_at: nowIso
                    };
                }
            });
        },

        async restoreStockBatch(hostelId, restorations = []) {
            if (!Array.isArray(restorations) || restorations.length === 0) return;
            await this._mutateHostelInventory(hostelId, async (inv) => {
                const nowIso = new Date().toISOString();
                for (const r of restorations) {
                    if (!r || !r.productId) continue;
                    const rec = inv[r.productId];
                    const curStock = (rec && !rec.deleted) ? Math.max(0, parseInt(rec.stock_left, 10) || 0) : 0;
                    const qty = Math.max(0, parseInt(r.deltaQty || r.quantity, 10) || 0);
                    const nextStock = curStock + qty;
                    inv[r.productId] = {
                        stock_left: nextStock,
                        in_stock: nextStock > 0,
                        deleted: false,
                        updated_at: nowIso
                    };
                }
            });
        }
    },

    // ==========================================
    // CART
    // ==========================================
    cart: {
        async getCart(userId, hostelId = null) {
            const supabase = getSupabaseClient();
            if (!supabase || !userId) return { items: [], pricing: { subtotal: 0, delivery_fee: 0, platform_fee: 0, tax: 0, total: 0, total_savings: 0, deliveryFee: 0, platformFee: 0 } };

            const { data, error } = await supabase
                .from('cart_items')
                .select('id, user_id, product_id, quantity, products(*)')
                .eq('user_id', userId);

            if (error || !data) return { items: [], pricing: { subtotal: 0, delivery_fee: 0, platform_fee: 0, tax: 0, total: 0, total_savings: 0, deliveryFee: 0, platformFee: 0 } };

            // 🛡️ Proactively deduplicate items by product_id to heal legacy duplicate rows
            const itemMap = new Map();
            const duplicateIdsToDelete = [];

            for (const item of data) {
                if (!item.product_id) continue;
                if (!itemMap.has(item.product_id)) {
                    itemMap.set(item.product_id, { ...item });
                } else {
                    const primary = itemMap.get(item.product_id);
                    primary.quantity = (Number(primary.quantity) || 1) + (Number(item.quantity) || 1);
                    if (item.id) duplicateIdsToDelete.push(item.id);
                }
            }

            // Asynchronously delete duplicate rows scoped to this exact user
            if (duplicateIdsToDelete.length > 0 && userId) {
                supabase.from('cart_items').delete().in('id', duplicateIdsToDelete).eq('user_id', userId).then(() => { }).catch(err => {
                    console.warn('[Cart Deduplication Cleanup]:', err.message);
                });
            }

            const rawItems = Array.from(itemMap.values());
            const orphanedCartIds = [];
            const validRawItems = [];
            for (const item of rawItems) {
                const prod = item && item.products;
                if (!prod || !prod.id || prod.deleted === true) {
                    if (item && item.id) orphanedCartIds.push(item.id);
                    continue;
                }
                validRawItems.push(item);
            }

            if (orphanedCartIds.length > 0) {
                Promise.resolve(
                    supabase
                        .from('cart_items')
                        .delete()
                        .eq('user_id', userId)
                        .in('id', orphanedCartIds)
                ).then(({ error }) => {
                    if (error) console.warn('[Cart Orphan Prune Note]:', error.message);
                }).catch(() => { });
            }

            // 🏬 Resolve dark store inventory for the specified hostel
            let cleanHostel = (hostelId && hostelId !== 'all' && hostelId !== 'ALL') ? String(hostelId).trim().toUpperCase() : null;
            if (cleanHostel) {
                const match = cleanHostel.match(/(BH|GH)[-\s]?(\d+)/i);
                if (match) {
                    cleanHostel = `${match[1].toUpperCase()}-${match[2]}`;
                }
            }

            let hostelInventory = {};
            if (cleanHostel && supabaseDb.inventory) {
                try {
                    hostelInventory = await supabaseDb.inventory.getHostelInventory(cleanHostel);
                } catch (invErr) {
                    console.warn('[Cart Hostel Inventory Load Note]:', invErr.message);
                }
            }

            const items = validRawItems.map(item => {
                const prod = item.products || {};
                const formatted = supabaseDb.products && typeof supabaseDb.products._formatProduct === 'function'
                    ? supabaseDb.products._formatProduct(prod)
                    : null;
                const originHostel = formatted?.origin_hostel
                    || (supabaseDb.products && typeof supabaseDb.products._extractProductHostel === 'function'
                        ? supabaseDb.products._extractProductHostel(prod)
                        : 'BH-13')
                    || 'BH-13';
                let stock_left = 0;
                let in_stock = false;
                let itemDeleted = false;
                let resolvedHostel = originHostel;

                if (cleanHostel && hostelInventory) {
                    if (formatted && supabaseDb.products && typeof supabaseDb.products._applyHostelStockOverlay === 'function') {
                        const overlaid = supabaseDb.products._applyHostelStockOverlay({ ...formatted }, cleanHostel, hostelInventory);
                        itemDeleted = Boolean(overlaid.deleted);
                        stock_left = overlaid.deleted ? 0 : Math.max(0, Number(overlaid.stock_left) || 0);
                        in_stock = Boolean(!overlaid.deleted && overlaid.in_stock && stock_left > 0);
                        resolvedHostel = overlaid.deleted ? originHostel : (overlaid.hostel_id || cleanHostel);
                    } else {
                        const override = hostelInventory[item.product_id];
                        if (override !== undefined) {
                            if (override.deleted) {
                                itemDeleted = true;
                                stock_left = 0;
                                in_stock = false;
                            } else {
                                stock_left = Math.max(0, Number(override.stock_left) || 0);
                                in_stock = Boolean(override.in_stock && stock_left > 0);
                                resolvedHostel = cleanHostel;
                            }
                        } else {
                            stock_left = 0;
                            in_stock = false;
                            resolvedHostel = cleanHostel;
                        }
                    }
                } else {
                    stock_left = 0;
                    in_stock = false;
                }

                const currentQty = Number(item.quantity) || 1;
                const maxStock = (in_stock && stock_left > 0) ? stock_left : 0;
                const clampedQty = maxStock > 0 ? Math.max(1, Math.min(currentQty, maxStock)) : currentQty;

                return {
                    id: item.id,
                    cart_id: item.id,
                    user_id: item.user_id,
                    product_id: item.product_id,
                    quantity: clampedQty,
                    name: prod.name || 'Campus Item',
                    price: Number(prod.price) || 0,
                    mrp: Number(prod.mrp) || Number(prod.price) || 0,
                    image_url: prod.image_url || '',
                    in_stock,
                    stock_left,
                    deleted: itemDeleted,
                    unit: prod.unit || '',
                    size: prod.size || '',
                    category: prod.category || '',
                    subcategory: prod.subcategory || '',
                    tags: prod.tags || '',
                    origin_hostel: originHostel,
                    assigned_hostels: formatted?.assigned_hostels || null,
                    is_campus_baseline: Boolean(formatted?.is_campus_baseline),
                    hostel_id: resolvedHostel
                };
            });

            const foodOrderService = require('../services/foodOrderService');
            const hasFoodItem = items.some(it => foodOrderService.isFoodProduct(it));
            const totalQuantity = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
            const totalMrp = items.reduce((sum, item) => sum + ((Number(item.mrp) || Number(item.price) || 0) * (Number(item.quantity) || 1)), 0);
            const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
            const mrpDiscount = Math.max(0, totalMrp - subtotal);
            const hasDiscount = subtotal >= 350;
            const discount5 = hasDiscount ? Math.round(subtotal * 0.05) : 0;
            const delivery_fee = 0;
            const platform_fee = items.length > 0 ? 3 : 0; // ₹3 standard handling fee
            const tax = 0;
            const total = Math.max(0, subtotal - discount5 + platform_fee + delivery_fee + tax);
            const deliverySavings = subtotal > 0 ? 25 : 0;
            const total_savings = mrpDiscount + discount5 + deliverySavings;
            const min_order_value = hasFoodItem ? 0 : 35;
            const is_min_order_met = hasFoodItem ? (items.length > 0) : (subtotal >= min_order_value);
            const min_order_shortfall = hasFoodItem ? 0 : Math.max(0, min_order_value - subtotal);

            return {
                items,
                item_count: totalQuantity,
                total_items: totalQuantity,
                pricing: {
                    subtotal,
                    total_mrp: totalMrp,
                    mrp_discount: mrpDiscount,
                    discount5,
                    bulk_discount: discount5,
                    delivery_fee,
                    platform_fee,
                    tax,
                    total,
                    total_savings,
                    deliveryFee: delivery_fee,
                    platformFee: platform_fee,
                    min_order_value,
                    is_min_order_met,
                    min_order_shortfall,
                    item_count: totalQuantity,
                    total_items: totalQuantity
                }
            };
        },

        // 🛡️ Atomic Idempotent Quantity Setter (Eliminates all duplication & re-add glitches)
        async setQuantity(userId, productId, quantity, hostelId = null) {
            const supabase = getSupabaseClient();
            if (!supabase) throw new Error('PostgreSQL client unavailable');
            if (!userId || !productId) throw new Error('userId and productId are required');

            let targetQty = Number(quantity);

            let cleanHostel = (hostelId && hostelId !== 'all' && hostelId !== 'ALL') ? String(hostelId).trim().toUpperCase() : null;
            if (cleanHostel) {
                const match = cleanHostel.match(/(BH|GH)[-\s]?(\d+)/i);
                if (match) {
                    cleanHostel = `${match[1].toUpperCase()}-${match[2]}`;
                }
            }

            // Enforce store stock limit if known
            if (targetQty > 0 && cleanHostel && supabaseDb.inventory) {
                try {
                    const inv = await supabaseDb.inventory.getHostelInventory(cleanHostel);
                    const override = inv[productId];
                    if (override !== undefined) {
                        const storeStock = override.deleted ? 0 : Math.max(0, Number(override.stock_left) || 0);
                        if (override.in_stock && storeStock > 0) {
                            targetQty = Math.min(targetQty, storeStock);
                        } else if (override.deleted || !override.in_stock || storeStock <= 0) {
                            targetQty = 0;
                        }
                    }
                } catch (e) { }
            }

            // Fetch ALL existing rows for this user and product
            const { data: existingRows } = await supabase
                .from('cart_items')
                .select('id, quantity')
                .eq('user_id', userId)
                .eq('product_id', productId);

            const rows = existingRows || [];

            if (targetQty <= 0) {
                // Permanently remove all matching rows for this product
                if (rows.length > 0) {
                    const idsToDelete = rows.map(r => r.id);
                    const { error: delErr } = await supabase.from('cart_items').delete().in('id', idsToDelete).eq('user_id', userId);
                    if (delErr) throw new Error(`Cart delete error: ${delErr.message}`);
                } else {
                    const { error: delErr } = await supabase.from('cart_items').delete().eq('user_id', userId).eq('product_id', productId);
                    if (delErr) throw new Error(`Cart delete error: ${delErr.message}`);
                }
            } else {
                if (rows.length > 0) {
                    // Update primary row to exact targetQty
                    const primary = rows[0];
                    const { error: updErr } = await supabase.from('cart_items').update({ quantity: targetQty }).eq('id', primary.id).eq('user_id', userId);
                    if (updErr) throw new Error(`Cart update error: ${updErr.message}`);
                    // Remove any redundant duplicate rows
                    if (rows.length > 1) {
                        const duplicateIds = rows.slice(1).map(r => r.id);
                        await supabase.from('cart_items').delete().in('id', duplicateIds).eq('user_id', userId);
                    }
                } else {
                    // Insert single canonical row
                    const id = `cart_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                    const { error: insErr } = await supabase.from('cart_items').insert([{
                        id,
                        user_id: userId,
                        product_id: productId,
                        quantity: targetQty
                    }]);
                    if (insErr) throw new Error(`Cart insert error: ${insErr.message}`);
                }
            }

            return await this.getCart(userId, cleanHostel);
        },

        async addItem(userId, productId, quantity = 1, hostelId = null) {
            const supabase = getSupabaseClient();
            if (!supabase) throw new Error('PostgreSQL client unavailable');
            if (!userId || !productId) throw new Error('userId and productId are required');

            const reqQty = Number(quantity) || 1;

            const { data: rows } = await supabase
                .from('cart_items')
                .select('id, quantity')
                .eq('user_id', userId)
                .eq('product_id', productId);

            if (rows && rows.length > 0) {
                const currentTotal = rows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
                const nextQty = currentTotal + reqQty;
                return await this.setQuantity(userId, productId, nextQty, hostelId);
            } else {
                return await this.setQuantity(userId, productId, reqQty, hostelId);
            }
        },

        async updateItem(cartId, quantity, userId, hostelId = null) {
            const supabase = getSupabaseClient();
            if (!supabase) throw new Error('PostgreSQL client unavailable');
            if (!cartId) throw new Error('cartId is required');
            if (!userId || userId === 'guest_cart') {
                throw new Error('userId is required to update cart item');
            }

            const targetQty = Number(quantity);

            const { data: item } = await supabase
                .from('cart_items')
                .select('user_id, product_id')
                .eq('id', cartId)
                .eq('user_id', userId)
                .maybeSingle();

            if (!item) {
                return await this.getCart(userId, hostelId);
            }

                const productId = item.product_id;
                if (productId) {
                    return await this.setQuantity(userId, productId, targetQty, hostelId);
                }

                if (targetQty <= 0) {
                    const { error: delErr } = await supabase.from('cart_items').delete().eq('id', cartId).eq('user_id', userId);
                    if (delErr) throw new Error(`Cart item delete error: ${delErr.message}`);
                } else {
                    const { error: updErr } = await supabase.from('cart_items').update({ quantity: targetQty }).eq('id', cartId).eq('user_id', userId);
                    if (updErr) throw new Error(`Cart item update error: ${updErr.message}`);
                }

                return await this.getCart(userId, hostelId);
            },

        async updateQuantity(cartId, quantity, userId, hostelId = null) {
                return await this.updateItem(cartId, quantity, userId, hostelId);
            },

        async removeItem(cartId, userId, hostelId = null) {
                return await this.updateItem(cartId, 0, userId, hostelId);
            },

        async removeProduct(userId, productId) {
                return await this.setQuantity(userId, productId, 0);
            },

        async clearCart(userId) {
                const supabase = getSupabaseClient();
                if (!supabase || !userId) return;
                const { error } = await supabase.from('cart_items').delete().eq('user_id', userId);
                if (error) throw new Error(`Cart clear error: ${error.message}`);
            },

        async mergeCart(guestUserId, targetUserId, hostelId = null) {
                return await this.mergeGuestCart(guestUserId, targetUserId, hostelId);
            },

        async mergeGuestCart(guestUserId, targetUserId, hostelId = null) {
                if (!guestUserId || !targetUserId || guestUserId === targetUserId) {
                    return await this.getCart(targetUserId || guestUserId, hostelId);
                }
                const supabase = getSupabaseClient();
                if (!supabase) return { items: [], pricing: { subtotal: 0, delivery_fee: 0, platform_fee: 0, tax: 0, total: 0 } };

                const { data: guestItems } = await supabase
                    .from('cart_items')
                    .select('product_id, quantity')
                    .eq('user_id', guestUserId);

                if (guestItems && guestItems.length > 0) {
                    // Group guest items by product_id first to prevent multiple inserts
                    const guestMap = new Map();
                    for (const item of guestItems) {
                        if (!item.product_id) continue;
                        guestMap.set(item.product_id, (guestMap.get(item.product_id) || 0) + (Number(item.quantity) || 1));
                    }

                    // Prevent old abandoned cart rows on targetUserId (e.g. another hostel) from creating
                    // a mixed-hostel zombie cart when merging active guest items.
                    if (guestMap.size > 0) {
                        try {
                            const existingTargetCart = await this.getCart(targetUserId, hostelId);
                            const existingItems = Array.isArray(existingTargetCart?.items) ? existingTargetCart.items : [];
                            if (existingItems.length > 0) {
                                const hostelGroupService = require('../services/hostelGroupService');
                                await hostelGroupService.init().catch(() => { });
                                const normTok = (h) => String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

                                let activeTargetHostel = hostelId;
                                if (!activeTargetHostel) {
                                    const firstGuestPid = Array.from(guestMap.keys())[0];
                                    const firstGuestProd = await supabaseDb.products.getById(firstGuestPid, null).catch(() => null);
                                    if (firstGuestProd && !firstGuestProd.is_campus_baseline) {
                                        activeTargetHostel = firstGuestProd.hostel_id || firstGuestProd.origin_hostel || null;
                                    }
                                }

                                if (activeTargetHostel) {
                                    const activeTok = normTok(activeTargetHostel);
                                    const hasIncompatibleTarget = existingItems.some(it => {
                                        if (it.deleted) return true;
                                        if (it.is_campus_baseline) return false;
                                        const assigned = Array.isArray(it.assigned_hostels) && it.assigned_hostels.length > 0
                                            ? it.assigned_hostels.map(normTok)
                                            : null;
                                        if (assigned) return !assigned.includes(activeTok);
                                        const itemHostel = it.origin_hostel || it.hostel_id || 'BH-13';
                                        if (normTok(itemHostel) === activeTok) return false;
                                        return hostelGroupService.getSharedPoolId(itemHostel) !== hostelGroupService.getSharedPoolId(activeTargetHostel);
                                    });
                                    if (hasIncompatibleTarget) {
                                        await this.clearCart(targetUserId);
                                    }
                                }
                            }
                        } catch (compatErr) {
                            console.warn('[Cart Merge Compatibility Check Note]:', compatErr.message);
                        }
                    }

                    for (const [productId, guestQty] of guestMap.entries()) {
                        await this.addItem(targetUserId, productId, guestQty, hostelId);
                    }
                    await this.clearCart(guestUserId);
                }

                return await this.getCart(targetUserId, hostelId);
            }
        },

        // ==========================================
        // ORDERS
        // ==========================================
        orders: {
            _restockedOrdersSet: new Set(),

            markOrderRestocked(orderId) {
                if (!orderId) return;
                this._restockedOrdersSet.add(orderId);
                try {
                    const snapshotsPath = path.join(__dirname, '..', 'data', 'order_snapshots.json');
                    let existingSnapshots = {};
                    if (fs.existsSync(snapshotsPath)) {
                        try {
                            existingSnapshots = JSON.parse(fs.readFileSync(snapshotsPath, 'utf8'));
                        } catch (e) {
                            existingSnapshots = {};
                        }
                    }
                    if (!existingSnapshots[orderId]) {
                        existingSnapshots[orderId] = { order_id: orderId, items: [] };
                    }
                    existingSnapshots[orderId].is_restocked = true;
                    existingSnapshots[orderId].restocked_at = new Date().toISOString();
                    const dir = path.dirname(snapshotsPath);
                    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                    fs.writeFileSync(snapshotsPath, JSON.stringify(existingSnapshots, null, 2), 'utf8');
                } catch (err) {
                    console.warn('[Mark Restocked Note]:', err.message);
                }
            },

            isOrderRestocked(orderId) {
                if (!orderId) return false;
                if (this._restockedOrdersSet.has(orderId)) return true;
                try {
                    const snapshotsPath = path.join(__dirname, '..', 'data', 'order_snapshots.json');
                    if (fs.existsSync(snapshotsPath)) {
                        const data = JSON.parse(fs.readFileSync(snapshotsPath, 'utf8'));
                        if (data[orderId]?.is_restocked) {
                            this._restockedOrdersSet.add(orderId);
                            return true;
                        }
                    }
                } catch (e) { }
                return false;
            },

            _normalizeHostelId(hostelId) {
                if (!hostelId || hostelId === 'all' || hostelId === 'ALL') return null;
                const str = String(hostelId).trim().toUpperCase();
                const match = str.match(/^(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i) || str.match(/(?:\[)?(BH|GH)[-\s]?(\d+)(?:\])?/i);
                if (match) {
                    return `${match[1].toUpperCase()}-${match[2]}`;
                }
                return str.replace(/[^A-Z0-9]/g, '');
            },

            _extractMissingColumnName(error) {
                const msg = String(error?.message || error?.details || '');
                if (!msg) return null;
                const patterns = [
                    /Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i,
                    /column ['"]?([a-zA-Z0-9_]+)['"]? of relation ['"]?orders['"]? does not exist/i,
                    /column orders\.([a-zA-Z0-9_]+) does not exist/i,
                    /column ['"]([a-zA-Z0-9_]+)['"] does not exist/i
                ];
                for (const rx of patterns) {
                    const m = msg.match(rx);
                    if (m && m[1]) return m[1];
                }
                return null;
            },

            async _executeWithMissingColumnPruning(fnFactory, initialPayload, protectedCols = ['id', 'status']) {
                const payload = { ...initialPayload };
                const optionalOrderCols = [
                    'cook_acceptance_status', 'cook_accepted_at', 'cook_rejected_by',
                    'cook_rejection_reason', 'cook_rejected_at', 'rejected_cooks',
                    'special_instructions', 'recommendations',
                    'prep_time_minutes', 'refund_amount', 'cook_assigned_at',
                    'cooking_started_at', 'ready_at', 'completed_at', 'cancelled_at',
                    'status_history', 'cook_id', 'cook_name', 'food_status', 'is_food_order'
                ];
                const maxAttempts = Object.keys(payload).length + 2;
                let lastRes = { data: null, error: null };

                for (let attempt = 0; attempt < maxAttempts; attempt++) {
                    try {
                        lastRes = await fnFactory(payload);
                    } catch (e) {
                        lastRes = { data: null, error: e };
                    }
                    if (!lastRes.error) return lastRes;

                    const err = lastRes.error;
                    const isMissingCol = Boolean(
                        err.code === '42703' ||
                        err.code === 'PGRST204' ||
                        /column .* does not exist|Could not find the .* column/i.test(err.message || '')
                    );
                    if (!isMissingCol) return lastRes;

                    const missingCol = this._extractMissingColumnName(err);
                    if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol) && !protectedCols.includes(missingCol)) {
                        delete payload[missingCol];
                        continue;
                    }
                    const nextOptional = optionalOrderCols.find(c => Object.prototype.hasOwnProperty.call(payload, c) && !protectedCols.includes(c));
                    if (nextOptional) {
                        delete payload[nextOptional];
                        continue;
                    }
                    return lastRes;
                }
                return lastRes;
            },

            _extractHostelId(order) {
                if (!order) return 'BH-13';
                if (order.hostel_id && order.hostel_id !== 'all') {
                    const norm = this._normalizeHostelId(order.hostel_id);
                    if (norm) return norm;
                }
                const addr = order.delivery_address || '';
                const match = addr.match(/\[(BH|GH)[-\s]?(\d+)\]/i) || addr.match(/(BH|GH)[-\s]?(\d+)/i);
                if (match) {
                    return `${match[1].toUpperCase()}-${match[2]}`;
                }
                return 'BH-13';
            },

            _hostelInventoryLocks: new Map(),
            _orderCancelLocks: new Map(),

            async withHostelInventoryMutex(hostelId, fn) {
                const norm = String(hostelId || 'BH-13').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
                let poolId = norm;
                try {
                    const hostelGroupService = require('../services/hostelGroupService');
                    poolId = hostelGroupService.getSharedPoolId(norm);
                } catch (e) { }
                const lockKey = `inv_lock:${poolId}`;
                const prevLock = this._hostelInventoryLocks.get(lockKey) || Promise.resolve();
                let release;
                const currentLock = new Promise(resolve => { release = resolve; });
                this._hostelInventoryLocks.set(lockKey, currentLock);

                await prevLock.catch(() => { });

                try {
                    return await fn();
                } finally {
                    release();
                    if (this._hostelInventoryLocks.get(lockKey) === currentLock) {
                        this._hostelInventoryLocks.delete(lockKey);
                    }
                }
            },

            async withOrderCancelLock(orderId, fn) {
                const lockKey = `cancel:${orderId}`;
                const prevLock = this._orderCancelLocks.get(lockKey) || Promise.resolve();
                let release;
                const currentLock = new Promise(resolve => { release = resolve; });
                this._orderCancelLocks.set(lockKey, currentLock);

                await prevLock.catch(() => { });

                try {
                    return await fn();
                } finally {
                    release();
                    if (this._orderCancelLocks.get(lockKey) === currentLock) {
                        this._orderCancelLocks.delete(lockKey);
                    }
                }
            },

            async createOrder(orderPayload, items) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('PostgreSQL client unavailable');

                if (!items || items.length === 0) {
                    throw new Error('Cart is empty. Please add items before checking out.');
                }

                const rawHostel = orderPayload.hostel_id || orderPayload.delivery_address || 'BH-13';
                const cleanHostel = this._normalizeHostelId(rawHostel) || 'BH-13';

                // ATOMIC STOCK RESERVATION UNDER HOSTEL INVENTORY MUTEX
                return await this.withHostelInventoryMutex(cleanHostel, async () => {
                    // 1. Authoritatively verify products & stock from PostgreSQL
                    const productIds = items.map(i => i.product_id).filter(Boolean);
                    const { data: dbProducts, error: prodFetchErr } = await supabase
                        .from('products')
                        .select('id, name, price, cost_price, mrp, tags, in_stock')
                        .in('id', productIds);

                    if (prodFetchErr) throw new Error(`Failed to verify products: ${prodFetchErr.message}`);
                    const prodMap = new Map((dbProducts || []).map(p => [p.id, p]));

                    // Aggregate requested quantities per productId first to prevent duplicate-line overselling
                    const totalQtyByProduct = new Map();
                    for (const item of items) {
                        const pid = item.product_id;
                        if (!pid) continue;
                        const q = Math.max(1, Number(item.quantity) || 1);
                        totalQtyByProduct.set(pid, (totalQtyByProduct.get(pid) || 0) + q);
                    }

                    // Force fresh fetch of hostel inventory under lock
                    const hostelInv = await supabaseDb.inventory.getHostelInventory(cleanHostel, true);

                    const stockUpdates = [];
                    const checkedProductTotals = new Set();
                    for (const item of items) {
                        const p = prodMap.get(item.product_id);
                        if (!p) {
                            throw new Error(`Product "${item.name || item.product_id}" is no longer available in the campus store.`);
                        }

                        // Check hostel-isolated stock: ALL STOCK DEFAULTS TO 0 UNLESS OVERRIDDEN BY STORE MANAGER
                        let currentStock = 0;
                        let currentInStock = false;
                        const override = hostelInv[p.id];
                        if (override !== undefined && !override.deleted) {
                            currentStock = Math.max(0, Number(override.stock_left) || 0);
                            currentInStock = Boolean(override.in_stock && currentStock > 0);
                        }

                        const reqQty = Math.max(1, Number(item.quantity) || 1);
                        const totalReqForProduct = totalQtyByProduct.get(p.id) || reqQty;

                        if (!currentInStock || currentStock <= 0) {
                            throw new Error(`"${p.name}" is currently out of stock in ${cleanHostel}.`);
                        }
                        if (totalReqForProduct > currentStock) {
                            throw new Error(`Only ${currentStock} unit(s) of "${p.name}" available in ${cleanHostel}. Please adjust quantity.`);
                        }

                        if (checkedProductTotals.has(p.id)) {
                            continue;
                        }
                        checkedProductTotals.add(p.id);

                        const newStock = Math.max(0, currentStock - totalReqForProduct);
                        const newInStock = newStock > 0;
                        const currentTags = (p.tags || '')
                            .split(',')
                            .map(t => t.trim())
                            .filter(t => t && !t.startsWith('stock:'));
                        currentTags.push(`stock:${newStock}`);
                        const updatedTags = currentTags.join(', ');

                        stockUpdates.push({
                            productId: p.id,
                            name: p.name,
                            previousStock: currentStock,
                            originalTags: p.tags || '',
                            deltaQty: totalReqForProduct,
                            newStock,
                            newInStock,
                            updatedTags,
                            costPrice: Number(p.cost_price) || 0,
                            sellingPrice: Number(p.price) || 0,
                            mrp: Number(p.mrp || p.price) || 0,
                            quantity: totalReqForProduct,
                            hostel_id: cleanHostel
                        });
                    }

                        // ATOMIC PRE-RESERVATION: Relative CAS decrement and persist stock inside retry loop before order entity creation
                        await supabaseDb.inventory.deductStockBatch(cleanHostel, stockUpdates);

                        const orderId = orderPayload.id || `order_${uuidv4().slice(0, 8)}`;
                        let orderAddr = (orderPayload.delivery_address || `${cleanHostel} (Block A), Room 304`).trim();
                        if (!orderAddr.toUpperCase().startsWith(`[${cleanHostel}]`)) {
                            orderAddr = `[${cleanHostel}] ${orderAddr.replace(/^\[(BH|GH)[-\s]?\d+\]\s*/i, '')}`;
                        }

                        const coreOrderPayload = {
                            id: orderId,
                            hostel_id: cleanHostel,
                            user_id: orderPayload.user_id,
                            customer_name: orderPayload.customer_name || 'Student',
                            customer_phone: orderPayload.customer_phone || '',
                            customer_email: orderPayload.customer_email || '',
                            status: orderPayload.status || 'Order Placed',
                            subtotal: Number(orderPayload.subtotal) || 0,
                            delivery_fee: Number(orderPayload.delivery_fee) || 0,
                            platform_fee: Number(orderPayload.platform_fee) || 0,
                            tax: Number(orderPayload.tax) || 0,
                            total: Number(orderPayload.total) || 0,
                            payment_method: orderPayload.payment_method || 'Pay on Delivery',
                            payment_status: orderPayload.payment_status || 'pending',
                            rider_name: orderPayload.rider_name || 'Alex',
                            rider_lat: orderPayload.rider_lat || 31.2560,
                            rider_lng: orderPayload.rider_lng || 75.7030,
                            delivery_address: orderAddr,
                            is_food_order: Boolean(orderPayload.is_food_order),
                            food_status: orderPayload.is_food_order ? (orderPayload.food_status || 'Pending Cook Acceptance') : null,
                            prep_time_minutes: orderPayload.prep_time_minutes !== undefined ? (parseInt(orderPayload.prep_time_minutes, 10) || 15) : null,
                            special_instructions: typeof orderPayload.special_instructions === 'string' ? orderPayload.special_instructions : '',
                            recommendations: typeof orderPayload.recommendations === 'string' ? orderPayload.recommendations : '',
                            cook_acceptance_status: orderPayload.is_food_order ? (orderPayload.cook_acceptance_status || 'Pending Cook Acceptance') : null,
                            refund_amount: Number(orderPayload.refund_amount) || 0
                        };

                        let orderData = null;
                        let formattedItems = [];

                        try {
                            // 2. Insert core order record with exact column pruning if optional columns not yet migrated
                            let orderErr = null;
                            const res = await this._executeWithMissingColumnPruning(
                                (candidatePayload) => supabase.from('orders').insert([candidatePayload]).select().single(),
                                coreOrderPayload,
                                ['id', 'user_id', 'status', 'total']
                            );
                            orderData = res.data;
                            orderErr = res.error;

                            if (orderErr) {
                                if (orderErr.code === '23505') {
                                    const existing = await this.getOrderById(orderId);
                                    if (existing) return existing;
                                }
                                throw new Error(`PostgreSQL order creation failed: ${orderErr.message}`);
                            }

                            // 3. Insert line items
                            formattedItems = items.map(item => {
                                const resolvedProdId = item.product_id || item.productId || item.id || null;
                                const matched = stockUpdates.find(s => s.productId === resolvedProdId || s.productId === item.product_id);
                                return {
                                    id: `oi_${uuidv4().replace(/-/g, '').slice(0, 16)}`,
                                    order_id: orderId,
                                    product_id: resolvedProdId,
                                    quantity: Math.max(1, Number(item.quantity) || 1),
                                    unit_price: matched ? matched.sellingPrice : (Number(item.price || item.unit_price) || 0)
                                };
                            });

                            if (formattedItems.length > 0) {
                                const { error: itemsErr } = await supabase
                                    .from('order_items')
                                    .insert(formattedItems);

                                if (itemsErr) {
                                    throw new Error(`PostgreSQL order items creation failed: ${itemsErr.message}`);
                                }
                            }
                        } catch (orderInsertErr) {
                            // ROLLBACK: Revert reserved stock atomically via CAS delta if order or order_items creation failed
                            console.error('[Order Placement Transaction Failed, rolling back reserved stock]:', orderInsertErr.message);
                            try {
                                await supabase.from('order_items').delete().eq('order_id', orderId);
                                await supabase.from('orders').delete().eq('id', orderId);
                            } catch (cleanupErr) { }

                            try {
                                await supabaseDb.inventory.restoreStockBatch(cleanHostel, stockUpdates);
                            } catch (revertErr) {
                                for (const su of stockUpdates) {
                                    try {
                                        await supabaseDb.inventory.setProductStock(cleanHostel, su.productId, {
                                            stock_left: su.previousStock,
                                            in_stock: su.previousStock > 0
                                        });
                                    } catch (e2) { }
                                }
                            }
                            throw orderInsertErr;
                        }

                        // 3b. Record immutable financial pricing snapshot for future orders
                        const itemSnapshots = items.map(item => {
                            const resolvedProdId = item.product_id || item.productId || item.id || null;
                            const matched = stockUpdates.find(s => s.productId === resolvedProdId || s.productId === item.product_id);
                            return {
                                product_id: resolvedProdId,
                                product_name: matched ? matched.name : (item.name || 'Campus Item'),
                                name: matched ? matched.name : (item.name || 'Campus Item'),
                                quantity: Math.max(1, Number(item.quantity) || 1),
                                admin_cost: matched ? matched.costPrice : (Number(item.cost_price) || 0),
                                mrp: matched ? matched.mrp : (Number(item.mrp) || 0),
                                selling_price: matched ? matched.sellingPrice : (Number(item.price || item.unit_price) || 0),
                                price: matched ? matched.sellingPrice : (Number(item.price || item.unit_price) || 0),
                                unit_price: matched ? matched.sellingPrice : (Number(item.price || item.unit_price) || 0),
                                image_url: item.image_url || matched?.image_url || ''
                            };
                        });

                        try {
                            this.saveOrderSnapshot(orderId, itemSnapshots, cleanHostel, orderPayload);
                            if (
                                (typeof orderPayload?.special_instructions === 'string' && orderPayload.special_instructions.trim() !== '') ||
                                (typeof orderPayload?.recommendations === 'string' && orderPayload.recommendations.trim() !== '')
                            ) {
                                await this.saveOrderNotesCloud(orderId, {
                                    special_instructions: orderPayload.special_instructions || '',
                                    recommendations: orderPayload.recommendations || ''
                                });
                            }
                        } catch (snapErr) {
                            console.warn('[Order Snapshot Save Warning]:', snapErr.message);
                        }

                        cache.invalidateOrders();
                        cache.invalidateProducts();

                        let allGroupStockUpdates = [];
                        try {
                            const hostelGroupService = require('../services/hostelGroupService');
                            const siblings = hostelGroupService.getSiblingHostels(cleanHostel);
                            for (const sib of siblings) {
                                for (const su of stockUpdates) {
                                    allGroupStockUpdates.push({ ...su, hostel_id: sib });
                                }
                            }
                        } catch (e) {
                            allGroupStockUpdates = stockUpdates;
                        }

                        return {
                            ...orderData,
                            hostel_id: cleanHostel,
                            delivery_address: orderAddr,
                            special_instructions: orderData?.special_instructions ?? coreOrderPayload.special_instructions ?? '',
                            recommendations: orderData?.recommendations ?? coreOrderPayload.recommendations ?? '',
                            items: formattedItems.map(it => ({ ...it, price: it.unit_price })),
                            stockUpdates: allGroupStockUpdates.length > 0 ? allGroupStockUpdates : stockUpdates
                        };
                    });
            },

            _memoryOrderSnapshots: null,

            getAllOrderSnapshots() {
                if (this._memoryOrderSnapshots) return this._memoryOrderSnapshots;
                try {
                    const snapshotsPath = path.join(__dirname, '..', 'data', 'order_snapshots.json');
                    if (fs.existsSync(snapshotsPath)) {
                        this._memoryOrderSnapshots = JSON.parse(fs.readFileSync(snapshotsPath, 'utf8'));
                        return this._memoryOrderSnapshots;
                    }
                } catch (e) { }
                this._memoryOrderSnapshots = {};
                return this._memoryOrderSnapshots;
            },

            saveOrderSnapshot(orderId, itemSnapshots, hostelId = null, extraMeta = {}) {
                try {
                    const existingSnapshots = this.getAllOrderSnapshots();
                    existingSnapshots[orderId] = {
                        ...(existingSnapshots[orderId] || {}),
                        order_id: orderId,
                        hostel_id: hostelId || (existingSnapshots[orderId]?.hostel_id) || null,
                        created_at: existingSnapshots[orderId]?.created_at || new Date().toISOString(),
                        order_mode: extraMeta.order_mode || existingSnapshots[orderId]?.order_mode || 'DELIVERY',
                        takeaway_fee: extraMeta.takeaway_fee !== undefined ? extraMeta.takeaway_fee : (existingSnapshots[orderId]?.takeaway_fee || 0),
                        pickup_store_name: extraMeta.pickup_store_name || existingSnapshots[orderId]?.pickup_store_name || null,
                        pickup_address: extraMeta.pickup_address || existingSnapshots[orderId]?.pickup_address || null,
                        pickup_contact: extraMeta.pickup_contact || existingSnapshots[orderId]?.pickup_contact || null,
                        pickup_maps_url: extraMeta.pickup_maps_url || existingSnapshots[orderId]?.pickup_maps_url || null,
                        pickup_hours: extraMeta.pickup_hours || existingSnapshots[orderId]?.pickup_hours || null,
                        is_food_order: extraMeta.is_food_order !== undefined ? Boolean(extraMeta.is_food_order) : Boolean(existingSnapshots[orderId]?.is_food_order),
                        special_instructions: typeof extraMeta.special_instructions === 'string'
                            ? extraMeta.special_instructions
                            : (existingSnapshots[orderId]?.special_instructions || ''),
                        recommendations: typeof extraMeta.recommendations === 'string'
                            ? extraMeta.recommendations
                            : (existingSnapshots[orderId]?.recommendations || ''),
                        items: itemSnapshots,
                        stock_restored: existingSnapshots[orderId]?.stock_restored || false
                    };
                    if (!process.env.VERCEL) {
                        try {
                            const snapshotsPath = path.join(__dirname, '..', 'data', 'order_snapshots.json');
                            const dir = path.dirname(snapshotsPath);
                            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                            fs.writeFileSync(snapshotsPath, JSON.stringify(existingSnapshots, null, 2), 'utf8');
                        } catch (fsErr) { }
                    }

                    // Mirror into audit_logs asynchronously
                    const supabase = getSupabaseClient();
                    if (supabase) {
                        supabase.from('audit_logs').insert([{
                            id: `audit_snap_${uuidv4().slice(0, 8)}`,
                            admin_id: 'system',
                            action: 'ORDER_FINANCIAL_SNAPSHOT',
                            reason: orderId,
                            metadata: { items: itemSnapshots, hostel_id: hostelId },
                            created_at: new Date().toISOString()
                        }]).then(() => { }).catch(() => { });
                    }
                } catch (err) {
                    console.warn('[Save Snapshot Error]:', err.message);
                }
            },

            getOrderSnapshot(orderId) {
                return this.getAllOrderSnapshots()[orderId] || null;
            },

            _memoryOrderNotes: null,
            _memoryOrderNotesSyncAt: 0,
            _inFlightOrderNotesSync: null,
            _activeOrderNotesWrites: 0,

            async loadOrderNotesCloud(force = false) {
                if (!force && this._memoryOrderNotes && (Date.now() - this._memoryOrderNotesSyncAt < 3000)) {
                    return this._memoryOrderNotes;
                }
                if (this._inFlightOrderNotesSync && this._activeOrderNotesWrites === 0) {
                    return this._inFlightOrderNotesSync;
                }
                const runSync = async () => {
                    const supabase = getSupabaseClient();
                    if (!supabase) return this._memoryOrderNotes || {};
                    try {
                        const { data, error } = await supabase
                            .from('app_availability')
                            .select('message')
                            .eq('id', 'order_notes_registry')
                            .maybeSingle();
                        if (!error && data && data.message) {
                            const parsed = JSON.parse(data.message);
                            if (parsed && typeof parsed === 'object') {
                                if (this._activeOrderNotesWrites === 0) {
                                    this._memoryOrderNotes = parsed;
                                    this._memoryOrderNotesSyncAt = Date.now();
                                }
                                return parsed;
                            }
                        }
                    } catch (e) {
                        console.warn('[Order Notes Cloud Read Note]:', e.message);
                    }
                    return this._memoryOrderNotes || {};
                };
                const p = runSync().finally(() => {
                    if (this._inFlightOrderNotesSync === p) this._inFlightOrderNotesSync = null;
                });
                this._inFlightOrderNotesSync = p;
                return p;
            },

            async saveOrderNotesCloud(orderId, notes = {}) {
                if (!orderId) return;
                const instr = typeof notes.special_instructions === 'string'
                    ? notes.special_instructions
                    : (typeof notes.instructions === 'string' ? notes.instructions : '');
                const rec = typeof notes.recommendations === 'string'
                    ? notes.recommendations
                    : (typeof notes.customer_recommendations === 'string' ? notes.customer_recommendations : '');
                if (!instr.trim() && !rec.trim()) return;

                const entry = {
                    special_instructions: instr,
                    recommendations: rec,
                    updated_at: new Date().toISOString()
                };
                this._memoryOrderNotes = { ...(this._memoryOrderNotes || {}), [orderId]: entry };
                this._memoryOrderNotesSyncAt = Date.now();

                const supabase = getSupabaseClient();
                if (!supabase) return;
                this._activeOrderNotesWrites++;
                try {
                    const { data: row } = await supabase
                        .from('app_availability')
                        .select('message')
                        .eq('id', 'order_notes_registry')
                        .maybeSingle();
                    let merged = {};
                    if (row && row.message) {
                        try { merged = JSON.parse(row.message) || {}; } catch (e) { merged = {}; }
                    }
                    merged[orderId] = entry;
                    const keys = Object.keys(merged);
                    if (keys.length > 250) {
                        keys.sort((a, b) => String(merged[a]?.updated_at || '').localeCompare(String(merged[b]?.updated_at || '')));
                        for (const dropKey of keys.slice(0, keys.length - 250)) {
                            delete merged[dropKey];
                        }
                    }
                    const nowIso = new Date().toISOString();
                    if (row) {
                        await supabase.from('app_availability').update({ message: JSON.stringify(merged), updated_at: nowIso }).eq('id', 'order_notes_registry');
                    } else {
                        await supabase.from('app_availability').insert([{
                            id: 'order_notes_registry',
                            is_locked: false,
                            lock_type: 'NONE',
                            message: JSON.stringify(merged),
                            updated_at: nowIso
                        }]);
                    }
                    this._memoryOrderNotes = merged;
                    this._memoryOrderNotesSyncAt = Date.now();
                } catch (e) {
                    console.warn('[Order Notes Cloud Save Note]:', e.message);
                } finally {
                    this._activeOrderNotesWrites = Math.max(0, this._activeOrderNotesWrites - 1);
                }
            },

            async deleteOrderNotesCloud(candidateIds = []) {
                const ids = Array.isArray(candidateIds) ? candidateIds.filter(Boolean) : [candidateIds].filter(Boolean);
                if (ids.length === 0) return;
                if (this._memoryOrderNotes) {
                    for (const cid of ids) delete this._memoryOrderNotes[cid];
                }
                const supabase = getSupabaseClient();
                if (!supabase) return;
                this._activeOrderNotesWrites++;
                try {
                    const { data: row } = await supabase
                        .from('app_availability')
                        .select('message')
                        .eq('id', 'order_notes_registry')
                        .maybeSingle();
                    if (!row || !row.message) return;
                    const parsed = JSON.parse(row.message) || {};
                    let changed = false;
                    for (const cid of ids) {
                        if (parsed[cid] !== undefined) {
                            delete parsed[cid];
                            changed = true;
                        }
                    }
                    if (changed) {
                        await supabase.from('app_availability').update({ message: JSON.stringify(parsed), updated_at: new Date().toISOString() }).eq('id', 'order_notes_registry');
                        this._memoryOrderNotes = parsed;
                        this._memoryOrderNotesSyncAt = Date.now();
                    }
                } catch (e) {
                    console.warn('[Order Notes Cloud Delete Note]:', e.message);
                } finally {
                    this._activeOrderNotesWrites = Math.max(0, this._activeOrderNotesWrites - 1);
                }
            },

            _restockedOrdersSet: new Set(),

            isOrderRestocked(orderId) {
                if (!orderId) return false;
                if (this._restockedOrdersSet.has(orderId)) return true;
                try {
                    const snapshot = this.getOrderSnapshot(orderId);
                    if (snapshot && snapshot.stock_restored === true) {
                        this._restockedOrdersSet.add(orderId);
                        return true;
                    }
                } catch (e) { }
                return false;
            },

            markOrderRestocked(orderId) {
                if (!orderId) return;
                this._restockedOrdersSet.add(orderId);
                try {
                    const existingSnapshots = this.getAllOrderSnapshots();
                    if (!existingSnapshots[orderId]) {
                        existingSnapshots[orderId] = { order_id: orderId };
                    }
                    existingSnapshots[orderId].stock_restored = true;
                    existingSnapshots[orderId].restocked_at = new Date().toISOString();
                    if (!process.env.VERCEL) {
                        try {
                            const snapshotsPath = path.join(__dirname, '..', 'data', 'order_snapshots.json');
                            const dir = path.dirname(snapshotsPath);
                            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                            fs.writeFileSync(snapshotsPath, JSON.stringify(existingSnapshots, null, 2), 'utf8');
                        } catch (fsErr) { }
                    }
                } catch (err) {
                    console.warn('[Mark Restocked Snapshot Warning]:', err.message);
                }
            },

            async getOrderById(orderId) {
                const supabase = getSupabaseClient();
                if (!supabase) return null;

                const { data: order, error: orderErr } = await supabase
                    .from('orders')
                    .select('*')
                    .eq('id', orderId)
                    .maybeSingle();

                if (orderErr || !order) return null;

                const { data: items } = await supabase
                    .from('order_items')
                    .select('*, products(*)')
                    .eq('order_id', orderId);

                const deliveryMeta = this.parseDeliveryMeta(order.rider_name);
                const humanRiderName = this.formatRiderDisplayName(order.rider_name, 'Alex');

                const hId = this._extractHostelId(order);

                // Fetch immutable order financial and items snapshot for complete historical consistency
                const snapshot = this.getOrderSnapshot(orderId);
                const snapItems = Array.isArray(snapshot?.items) ? snapshot.items : [];

                let rawItems = (items && items.length > 0) ? items : [];
                if (rawItems.length === 0 && snapItems.length > 0) {
                    rawItems = snapItems.map((si, idx) => ({
                        id: `snap_${idx}_${orderId}`,
                        order_id: orderId,
                        product_id: si.product_id,
                        quantity: si.quantity || 1,
                        unit_price: si.selling_price || si.price || si.unit_price || 0,
                        name: si.name || si.product_name || 'Campus Item',
                        image_url: si.image_url || '',
                        products: {
                            name: si.name || si.product_name,
                            image_url: si.image_url,
                            price: si.selling_price || si.price || si.unit_price
                        }
                    }));
                }

                const enrichedItems = rawItems.map((it, idx) => {
                    const snap = snapItems.find(s => s.product_id && it.product_id && s.product_id === it.product_id) || snapItems[idx];
                    const resolvedName = it.products?.name || snap?.name || snap?.product_name || it.name || 'Campus Item';
                    const resolvedImage = it.products?.image_url || snap?.image_url || it.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60';
                    const resolvedPrice = Number(it.unit_price || it.products?.price || snap?.selling_price || snap?.price || snap?.unit_price || 0);
                    const resolvedQty = Number(it.quantity || snap?.quantity || 1);

                    return {
                        id: it.id || `item_${idx}`,
                        order_id: it.order_id || orderId,
                        product_id: it.product_id || snap?.product_id || null,
                        quantity: resolvedQty,
                        price: resolvedPrice,
                        unit_price: resolvedPrice,
                        name: resolvedName,
                        category: it.category || it.products?.category || snap?.category || '',
                        subcategory: it.subcategory || it.products?.subcategory || snap?.subcategory || '',
                        tags: it.tags || it.products?.tags || snap?.tags || '',
                        image_url: resolvedImage,
                        products: it.products || (snap ? {
                            name: resolvedName,
                            image_url: resolvedImage,
                            price: resolvedPrice,
                            category: it.category || snap?.category || '',
                            subcategory: it.subcategory || snap?.subcategory || '',
                            tags: it.tags || snap?.tags || ''
                        } : null)
                    };
                });

                const isTakeaway = snapshot?.order_mode === 'TAKEAWAY' || /\[takeaway\]/i.test(order.delivery_address || '');
                return {
                    ...order,
                    hostel_id: hId,
                    special_instructions: (typeof order.special_instructions === 'string' && order.special_instructions !== '') ? order.special_instructions : (snapshot?.special_instructions || ''),
                    recommendations: (typeof order.recommendations === 'string' && order.recommendations !== '') ? order.recommendations : (snapshot?.recommendations || ''),
                    rider_name: isTakeaway ? 'Store Counter (Self Pickup)' : humanRiderName,
                    delivery_assignment: deliveryMeta,
                    order_mode: isTakeaway ? 'TAKEAWAY' : 'DELIVERY',
                    takeaway_fee: snapshot?.takeaway_fee !== undefined ? snapshot.takeaway_fee : (isTakeaway ? (order.delivery_fee || 0) : 0),
                    pickup_store_name: snapshot?.pickup_store_name || null,
                    pickup_address: snapshot?.pickup_address || null,
                    pickup_contact: snapshot?.pickup_contact || null,
                    pickup_maps_url: snapshot?.pickup_maps_url || null,
                    pickup_hours: snapshot?.pickup_hours || null,
                    items: enrichedItems
                };
            },

            async getOrdersByUser(userId) {
                const supabase = getSupabaseClient();
                if (!supabase) return { active: [], past: [] };

                const { data: orders, error } = await supabase
                    .from('orders')
                    .select('*, order_items(*, products(*))')
                    .eq('user_id', userId)
                    .order('created_at', { ascending: false });

                if (error || !orders) return { active: [], past: [] };

                const active = [];
                const past = [];

                for (const o of orders) {
                    const deliveryMeta = this.parseDeliveryMeta(o.rider_name);
                    const humanRiderName = this.formatRiderDisplayName(o.rider_name, 'Alex');

                    const snap = this.getOrderSnapshot(o.id);
                    const snapItems = Array.isArray(snap?.items) ? snap.items : [];
                    let rawOI = (o.order_items && o.order_items.length > 0) ? o.order_items : [];
                    if (rawOI.length === 0 && snapItems.length > 0) {
                        rawOI = snapItems.map((si, idx) => ({
                            id: `snap_${idx}_${o.id}`,
                            order_id: o.id,
                            product_id: si.product_id,
                            quantity: si.quantity || 1,
                            unit_price: si.selling_price || si.price || si.unit_price || 0,
                            name: si.name || si.product_name || 'Campus Item',
                            image_url: si.image_url || '',
                            products: {
                                name: si.name || si.product_name,
                                image_url: si.image_url,
                                price: si.selling_price || si.price || si.unit_price
                            }
                        }));
                    }

                    const formattedItems = rawOI.map((it, idx) => {
                        const snapItem = snapItems.find(s => s.product_id && it.product_id && s.product_id === it.product_id) || snapItems[idx];
                        const resolvedName = it.products?.name || snapItem?.name || snapItem?.product_name || it.name || 'Campus Item';
                        const resolvedImage = it.products?.image_url || snapItem?.image_url || it.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60';
                        const resolvedPrice = Number(it.unit_price || it.products?.price || snapItem?.selling_price || snapItem?.price || snapItem?.unit_price || 0);
                        const resolvedQty = Number(it.quantity || snapItem?.quantity || 1);

                        return {
                            id: it.id || `item_${idx}`,
                            order_id: it.order_id || o.id,
                            product_id: it.product_id || snapItem?.product_id || null,
                            quantity: resolvedQty,
                            price: resolvedPrice,
                            unit_price: resolvedPrice,
                            name: resolvedName,
                            image_url: resolvedImage,
                            products: it.products || (snapItem ? { name: resolvedName, image_url: resolvedImage, price: resolvedPrice } : null)
                        };
                    });
                    const itemNames = formattedItems.map(it => `${it.name} (x${it.quantity})`).join(', ');
                    const hId = this._extractHostelId(o);
                    const full = {
                        ...o,
                        hostel_id: hId,
                        special_instructions: (typeof o.special_instructions === 'string' && o.special_instructions !== '') ? o.special_instructions : (snap?.special_instructions || ''),
                        recommendations: (typeof o.recommendations === 'string' && o.recommendations !== '') ? o.recommendations : (snap?.recommendations || ''),
                        rider_name: humanRiderName,
                        delivery_assignment: deliveryMeta,
                        items: formattedItems,
                        item_names: itemNames || o.item_names || 'Campus Groceries & Essentials'
                    };
                    if (['Delivered', 'Cancelled'].includes(o.status)) {
                        past.push(full);
                    } else {
                        active.push(full);
                    }
                }

                return { active, past };
            },

            async getCustomerOrderHistory(customerId) {
                const supabase = getSupabaseClient();
                if (!supabase || !customerId) return [];

                // 1. Fetch user record if exists to get associated email and phone
                const { data: userRecord } = await supabase
                    .from('users')
                    .select('id, email, phone')
                    .eq('id', customerId)
                    .maybeSingle();

                // Use parameterized single-column equality lookups merged by order ID to eliminate PostgREST .or(...) string interpolation
                const queries = [
                    supabase.from('orders').select('*, order_items(*, products(*))').eq('user_id', String(customerId)).order('created_at', { ascending: false })
                ];
                if (userRecord?.email && userRecord.email.length > 3) {
                    queries.push(
                        supabase.from('orders').select('*, order_items(*, products(*))').eq('customer_email', userRecord.email).order('created_at', { ascending: false })
                    );
                } else if (String(customerId).includes('@')) {
                    queries.push(
                        supabase.from('orders').select('*, order_items(*, products(*))').eq('customer_email', String(customerId)).order('created_at', { ascending: false })
                    );
                }
                if (userRecord?.phone && userRecord.phone.length >= 10) {
                    queries.push(
                        supabase.from('orders').select('*, order_items(*, products(*))').eq('customer_phone', userRecord.phone).order('created_at', { ascending: false })
                    );
                } else if (/^\+?\d{10,13}$/.test(String(customerId).trim())) {
                    queries.push(
                        supabase.from('orders').select('*, order_items(*, products(*))').eq('customer_phone', String(customerId).trim()).order('created_at', { ascending: false })
                    );
                }

                const results = await Promise.all(queries);
                const dedupOrdersMap = new Map();
                let error = null;
                for (const r of results) {
                    if (r.error) error = r.error;
                    if (Array.isArray(r.data)) {
                        for (const ord of r.data) {
                            if (ord && ord.id && !dedupOrdersMap.has(ord.id)) {
                                dedupOrdersMap.set(ord.id, ord);
                            }
                        }
                    }
                }
                const orders = Array.from(dedupOrdersMap.values()).sort(
                    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
                );

                if ((error && orders.length === 0) || !orders) return [];

                return orders.map(o => {
                    const deliveryMeta = this.parseDeliveryMeta(o.rider_name);
                    const humanRiderName = this.formatRiderDisplayName(o.rider_name, 'Alex');

                    const formattedItems = (o.order_items || []).map(it => ({
                        id: it.id,
                        order_id: it.order_id,
                        product_id: it.product_id,
                        quantity: Number(it.quantity) || 1,
                        price: Number(it.unit_price || it.products?.price || 0),
                        unit_price: Number(it.unit_price || it.products?.price || 0),
                        name: it.products?.name || it.name || 'Campus Item',
                        image_url: it.products?.image_url || it.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'
                    }));
                    const itemSummary = formattedItems.map(it => `${it.name} (x${it.quantity})`).join(', ');
                    return {
                        ...o,
                        rider_name: humanRiderName,
                        delivery_assignment: deliveryMeta,
                        items: formattedItems,
                        items_summary: itemSummary,
                        item_count: formattedItems.reduce((acc, i) => acc + i.quantity, 0),
                        item_names: itemSummary || 'Campus Groceries & Essentials'
                    };
                });
            },

            async getAllOrders(filters = {}) {
                const hostelId = typeof filters === 'string' ? filters : (filters?.hostel_id || null);
                const supabase = getSupabaseClient();
                if (!supabase) return [];

                let query = supabase.from('orders').select('*, order_items(*, products(*))');
                if (hostelId && hostelId !== 'all') {
                    try {
                        query = query.eq('hostel_id', hostelId);
                    } catch (e) { }
                }
                query = query.order('created_at', { ascending: false });

                let { data: orders, error } = await query;
                if (error) {
                    // If column hostel_id does not exist, query without it and filter
                    const { data: allOrders, error: fallbackErr } = await supabase.from('orders').select('*, order_items(*, products(*))').order('created_at', { ascending: false });
                    if (fallbackErr || !allOrders) return [];
                    orders = allOrders;
                }

                if (!orders) return [];

                let formatted = orders.map(o => {
                    const deliveryMeta = this.parseDeliveryMeta(o.rider_name);
                    const humanRiderName = this.formatRiderDisplayName(o.rider_name, 'Unassigned');
                    const hId = this._extractHostelId(o);

                    const snap = this.getOrderSnapshot(o.id);
                    const snapItems = Array.isArray(snap?.items) ? snap.items : [];
                    let rawOI = (o.order_items && o.order_items.length > 0) ? o.order_items : [];
                    if (rawOI.length === 0 && snapItems.length > 0) {
                        rawOI = snapItems.map((si, idx) => ({
                            id: `snap_${idx}_${o.id}`,
                            order_id: o.id,
                            product_id: si.product_id,
                            quantity: si.quantity || 1,
                            unit_price: si.selling_price || si.price || si.unit_price || 0,
                            name: si.name || si.product_name || 'Campus Item',
                            image_url: si.image_url || '',
                            products: {
                                name: si.name || si.product_name,
                                image_url: si.image_url,
                                price: si.selling_price || si.price || si.unit_price
                            }
                        }));
                    }

                    const formattedItems = rawOI.map((it, idx) => {
                        const snapItem = snapItems.find(s => s.product_id && it.product_id && s.product_id === it.product_id) || snapItems[idx];
                        const resolvedName = it.products?.name || snapItem?.name || snapItem?.product_name || it.name || 'Campus Item';
                        const resolvedImage = it.products?.image_url || snapItem?.image_url || it.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60';
                        const resolvedPrice = Number(it.unit_price || it.products?.price || snapItem?.selling_price || snapItem?.price || snapItem?.unit_price || 0);
                        const resolvedQty = Number(it.quantity || snapItem?.quantity || 1);

                        return {
                            id: it.id || `item_${idx}`,
                            order_id: it.order_id || o.id,
                            product_id: it.product_id || snapItem?.product_id || null,
                            quantity: resolvedQty,
                            price: resolvedPrice,
                            unit_price: resolvedPrice,
                            name: resolvedName,
                            image_url: resolvedImage,
                            products: it.products || (snapItem ? { name: resolvedName, image_url: resolvedImage, price: resolvedPrice } : null)
                        };
                    });
                    const itemNames = formattedItems.map(it => `${it.name} (x${it.quantity})`).join(', ');
                    return {
                        ...o,
                        hostel_id: hId,
                        special_instructions: (typeof o.special_instructions === 'string' && o.special_instructions !== '') ? o.special_instructions : (snap?.special_instructions || ''),
                        recommendations: (typeof o.recommendations === 'string' && o.recommendations !== '') ? o.recommendations : (snap?.recommendations || ''),
                        rider_name: humanRiderName,
                        delivery_assignment: deliveryMeta,
                        items: formattedItems,
                        item_names: itemNames || o.item_names || 'Campus Groceries & Essentials'
                    };
                });

                if (hostelId && hostelId !== 'all') {
                    const normTarget = this._normalizeHostelId(hostelId);
                    formatted = formatted.filter(o => this._matchHostel(o.hostel_id, normTarget));
                }

                return formatted;
            },

            async cancelOrder(orderId, reason = 'User requested cancellation', actor = 'system', options = {}) {
                if (!orderId) throw new Error('Order ID is required');

                return await this.withOrderCancelLock(orderId, async () => {
                    const supabase = getSupabaseClient();
                    if (!supabase) throw new Error('PostgreSQL client unavailable');

                    // 1. Authoritatively fetch current order
                    let order = null;
                    try {
                        order = await this.getOrderById(orderId);
                    } catch (e) { }

                    if (!order) {
                        const snap = this.getOrderSnapshot(orderId);
                        if (snap) {
                            order = {
                                id: orderId,
                                hostel_id: snap.hostel_id || 'BH-13',
                                delivery_address: snap.delivery_address || `[${snap.hostel_id || 'BH-13'}]`,
                                status: snap.status || 'Order Placed',
                                items: Array.isArray(snap.items) ? snap.items : (Array.isArray(snap) ? snap : [])
                            };
                        }
                    }

                    if (!order) {
                        throw new Error('Order not found');
                    }

                    const currentStatus = String(order.status || '').toLowerCase().trim();

                    // Idempotent Fast Return: If already cancelled, do not double-cancel or double-restock
                    if (['cancelled', 'canceled', 'rejected'].includes(currentStatus)) {
                        return {
                            success: true,
                            alreadyCancelled: true,
                            message: 'Order is already cancelled',
                            order
                        };
                    }

                    // Strict Disallowance: If order is Out for Delivery or Delivered, reject cancellation
                    // for regular students/customers. Platform admins have full operational authority to cancel or update any order.
                    const isAdmin = actor === 'admin' || actor === 'owner';
                    if (!isAdmin) {
                        if (currentStatus.includes('out') || currentStatus.includes('route') || currentStatus.includes('dispatch') || currentStatus.includes('transit')) {
                            throw new Error('Cannot cancel order: Your order is already out for delivery.');
                        }
                        if (currentStatus.includes('deliver')) {
                            throw new Error('Cannot cancel order: Your order has already been delivered.');
                        }
                    }

                    // 2. Conditional Atomic DB Update to prevent race conditions (supports order_ prefix normalization)
                    const cancelTargetId = order.id || orderId;
                    const altCancelId = cancelTargetId.startsWith('order_') ? cancelTargetId.replace('order_', '') : `order_${cancelTargetId}`;
                    const cancelPayload = { status: 'Cancelled' };
                    if (options.is_food_order !== undefined) cancelPayload.is_food_order = Boolean(options.is_food_order);
                    if (options.food_status !== undefined) cancelPayload.food_status = options.food_status;
                    if (options.refund_amount !== undefined) cancelPayload.refund_amount = Number(options.refund_amount) || 0;
                    if (options.cancelled_at !== undefined) cancelPayload.cancelled_at = options.cancelled_at;
                    if (options.status_history !== undefined) cancelPayload.status_history = options.status_history;

                    let { data: updatedOrder, error: updateErr } = await this._executeWithMissingColumnPruning(
                        (candidatePayload) => supabase.from('orders').update(candidatePayload).eq('id', cancelTargetId).select().maybeSingle(),
                        cancelPayload,
                        ['status']
                    );

                    if (!updatedOrder && !updateErr && altCancelId !== cancelTargetId) {
                        const retryCancel = await this._executeWithMissingColumnPruning(
                            (candidatePayload) => supabase.from('orders').update(candidatePayload).eq('id', altCancelId).select().maybeSingle(),
                            cancelPayload,
                            ['status']
                        );
                        updatedOrder = retryCancel.data;
                        updateErr = retryCancel.error;
                    }

                    if (updateErr) {
                        throw new Error(`PostgreSQL order cancellation failed: ${updateErr.message}`);
                    }
                    if (!updatedOrder) {
                        throw new Error(`Order #${orderId} was not found in PostgreSQL to cancel.`);
                    }

                    const finalOrder = updatedOrder;

                    // 3. Idempotent & Isolated Stock Restoration
                    if (!this.isOrderRestocked(orderId)) {
                        // Mark restocked synchronously immediately to block concurrent restorations
                        this.markOrderRestocked(orderId);

                        const targetHostel = this._extractHostelId(order) || order.hostel_id || 'BH-13';
                        let items = order.items || [];
                        if (!items.length) {
                            const snap = this.getOrderSnapshot(orderId);
                            if (snap && Array.isArray(snap.items)) items = snap.items;
                            else if (Array.isArray(snap)) items = snap;
                        }

                        if (!items || items.length === 0) {
                            try {
                                const { data: dbItems } = await supabase
                                    .from('order_items')
                                    .select('product_id, quantity')
                                    .eq('order_id', orderId);
                                if (dbItems && dbItems.length > 0) items = dbItems;
                            } catch (e) { }
                        }

                        if (items && items.length > 0) {
                            await this.withHostelInventoryMutex(targetHostel, async () => {
                                let broadcastInvFn;
                                try {
                                    const rt = require('../realtime');
                                    broadcastInvFn = rt.broadcastHostelInventorySync || rt.broadcastInventoryUpdate;
                                } catch (e) { }

                                for (const item of items) {
                                    const pId = item.product_id || item.productId || item.id;
                                    const qty = Math.max(0, Number(item.quantity) || 0);
                                    if (pId && qty > 0) {
                                        try {
                                            const updated = await supabaseDb.products.adjustStock(pId, qty, targetHostel);
                                            if (typeof broadcastInvFn === 'function') {
                                                broadcastInvFn(pId, updated.stock_left, updated.in_stock, targetHostel);
                                            }
                                            console.log(`[Order Restock] Restocked +${qty} units for product ${pId} in ${targetHostel} (New stock: ${updated.stock_left})`);
                                        } catch (pErr) {
                                            console.warn(`[Order Restock Error] Product ${pId}:`, pErr.message);
                                        }
                                    }
                                }
                            });
                        }
                    }

                    cache.invalidateOrders();
                    cache.invalidateProducts();

                    try {
                        const rt = require('../realtime');
                        if (typeof rt.broadcastStatusUpdate === 'function') {
                            rt.broadcastStatusUpdate(orderId, 'Cancelled');
                        }
                    } catch (e) { }

                    return {
                        success: true,
                        alreadyCancelled: false,
                        message: 'Order cancelled successfully',
                        order: finalOrder
                    };
                });
            },

            async updateStatus(orderId, status, options = {}) {
                const normStatus = String(status || '').trim();
                const isCancelling = ['cancelled', 'canceled', 'rejected'].includes(normStatus.toLowerCase());

                if (isCancelling) {
                    const cancelRes = await this.cancelOrder(orderId, options.reason || 'Status updated to Cancelled', 'admin', options);
                    if (cancelRes.alreadyCancelled && options.food_status && cancelRes.order && cancelRes.order.food_status !== options.food_status) {
                        const supabaseSync = getSupabaseClient();
                        if (supabaseSync) {
                            const syncPayload = { food_status: options.food_status };
                            if (options.is_food_order !== undefined) syncPayload.is_food_order = Boolean(options.is_food_order);
                            if (options.cancelled_at !== undefined) syncPayload.cancelled_at = options.cancelled_at;
                            if (options.status_history !== undefined) syncPayload.status_history = options.status_history;
                            const syncRes = await this._executeWithMissingColumnPruning(
                                (candidatePayload) => supabaseSync.from('orders').update(candidatePayload).eq('id', cancelRes.order.id || orderId).select().maybeSingle(),
                                syncPayload,
                                []
                            ).catch(() => ({ data: null }));
                            if (syncRes?.data) return syncRes.data;
                        }
                    }
                    return cancelRes.order;
                }

                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('PostgreSQL client unavailable');

                const updatePayload = { status: normStatus };
                if (options.payment_method) updatePayload.payment_method = options.payment_method;
                if (options.payment_status) updatePayload.payment_status = options.payment_status;
                if (options.is_food_order !== undefined) updatePayload.is_food_order = Boolean(options.is_food_order);
                if (options.food_status !== undefined) updatePayload.food_status = options.food_status;
                if (options.cook_id !== undefined) updatePayload.cook_id = options.cook_id;
                if (options.cook_name !== undefined) updatePayload.cook_name = options.cook_name;
                if (options.prep_time_minutes !== undefined) updatePayload.prep_time_minutes = options.prep_time_minutes;
                if (options.refund_amount !== undefined) updatePayload.refund_amount = Number(options.refund_amount) || 0;
                if (options.cook_assigned_at !== undefined) updatePayload.cook_assigned_at = options.cook_assigned_at;
                if (options.cook_acceptance_status !== undefined) updatePayload.cook_acceptance_status = options.cook_acceptance_status;
                if (options.cook_accepted_at !== undefined) updatePayload.cook_accepted_at = options.cook_accepted_at;
                if (options.cook_rejected_by !== undefined) updatePayload.cook_rejected_by = options.cook_rejected_by;
                if (options.cook_rejection_reason !== undefined) updatePayload.cook_rejection_reason = options.cook_rejection_reason;
                if (options.cook_rejected_at !== undefined) updatePayload.cook_rejected_at = options.cook_rejected_at;
                if (options.rejected_cooks !== undefined) updatePayload.rejected_cooks = options.rejected_cooks;
                if (options.special_instructions !== undefined) updatePayload.special_instructions = options.special_instructions;
                if (options.recommendations !== undefined) updatePayload.recommendations = options.recommendations;
                if (options.cooking_started_at !== undefined) updatePayload.cooking_started_at = options.cooking_started_at;
                if (options.ready_at !== undefined) updatePayload.ready_at = options.ready_at;
                if (options.completed_at !== undefined) updatePayload.completed_at = options.completed_at;
                if (options.cancelled_at !== undefined) updatePayload.cancelled_at = options.cancelled_at;
                if (options.status_history !== undefined) updatePayload.status_history = options.status_history;

                let { data, error } = await this._executeWithMissingColumnPruning(
                    (candidatePayload) => supabase.from('orders').update(candidatePayload).eq('id', orderId).select().maybeSingle(),
                    updatePayload,
                    ['status']
                );

                if (!data && !error) {
                    // Try alternate prefix normalization in case orderId was stripped or added
                    const altId = orderId.startsWith('order_') ? orderId.replace('order_', '') : `order_${orderId}`;
                    const retry = await this._executeWithMissingColumnPruning(
                        (candidatePayload) => supabase.from('orders').update(candidatePayload).eq('id', altId).select().maybeSingle(),
                        updatePayload,
                        ['status']
                    );
                    if (retry.data) {
                        data = retry.data;
                    } else if (retry.error) {
                        error = retry.error;
                    }
                }

                if (error) throw new Error(`PostgreSQL order status update failed: ${error.message}`);
                if (!data) throw new Error(`Order #${orderId} was not found in the database to update.`);
                cache.invalidateOrders();

                return data;
            },

            async restockOrderItems(orderId) {
                if (!orderId) return;
                if (this.isOrderRestocked(orderId)) {
                    console.log(`[Order Restock] Order #${orderId} was already restocked. Skipping.`);
                    return;
                }
                await this.cancelOrder(orderId, 'Automatic order restock', 'system').catch(err => {
                    console.warn(`[Order Restock Warning] Error during restock:`, err.message);
                });
            },

            formatRiderDisplayName(riderName, fallback = 'Alex') {
                if (!riderName || riderName === 'unassigned') return fallback;
                if (typeof riderName === 'string' && riderName.trim().startsWith('{')) {
                    try {
                        const meta = JSON.parse(riderName);
                        return meta.name || meta.assigned_to_name || fallback;
                    } catch (e) {
                        return fallback;
                    }
                }
                return riderName;
            },

            parseDeliveryMeta(riderName) {
                if (!riderName) {
                    return {
                        assigned_to: null,
                        assigned_to_name: null,
                        name: null,
                        claimed_at: null,
                        transfer: null,
                        is_claimed: false,
                        edits: [],
                        latest_edit: null
                    };
                }
                if (typeof riderName === 'object' && riderName !== null) {
                    const meta = riderName;
                    const editsList = Array.isArray(meta.edits) ? meta.edits : [];
                    const assignedId = meta.admin_id || meta.assigned_to || null;
                    const assignedName = meta.name || meta.assigned_to_name || null;
                    return {
                        assigned_to: assignedId,
                        assigned_to_name: assignedName,
                        name: assignedName,
                        phone: meta.phone || meta.assigned_to_phone || null,
                        claimed_at: meta.claimed_at || null,
                        transfer: meta.transfer || null,
                        is_claimed: Boolean(assignedId || meta.is_claimed),
                        edits: editsList,
                        latest_edit: meta.latest_edit || (editsList.length > 0 ? editsList[editsList.length - 1] : null)
                    };
                }
                if (typeof riderName === 'string' && riderName.trim().startsWith('{')) {
                    try {
                        const meta = JSON.parse(riderName.trim());
                        const editsList = Array.isArray(meta.edits) ? meta.edits : [];
                        const assignedId = meta.admin_id || meta.assigned_to || null;
                        const assignedName = meta.name || meta.assigned_to_name || null;
                        return {
                            assigned_to: assignedId,
                            assigned_to_name: assignedName,
                            name: assignedName,
                            phone: meta.phone || meta.assigned_to_phone || null,
                            claimed_at: meta.claimed_at || null,
                            transfer: meta.transfer || null,
                            is_claimed: Boolean(assignedId || meta.is_claimed),
                            edits: editsList,
                            latest_edit: meta.latest_edit || (editsList.length > 0 ? editsList[editsList.length - 1] : null)
                        };
                    } catch (e) { }
                }
                if (riderName === 'Alex' || riderName === 'Campus Express' || riderName === 'unassigned' || riderName === 'Unassigned') {
                    return {
                        assigned_to: null,
                        assigned_to_name: null,
                        name: null,
                        claimed_at: null,
                        transfer: null,
                        is_claimed: false,
                        edits: [],
                        latest_edit: null
                    };
                }
                return {
                    assigned_to: null,
                    assigned_to_name: riderName,
                    name: riderName,
                    claimed_at: null,
                    transfer: null,
                    is_claimed: true,
                    edits: [],
                    latest_edit: null
                };
            },

            async claimOrder(orderId, adminId, adminName, adminPhone = null) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');

                const { data: order, error: fetchErr } = await supabase
                    .from('orders')
                    .select('*')
                    .eq('id', orderId)
                    .single();

                if (fetchErr || !order) throw new Error('Order not found');

                if (['Delivered', 'delivered', 'cancelled', 'Cancelled'].includes(order.status)) {
                    throw new Error(`This order is already ${order.status.toLowerCase()} and cannot be claimed.`);
                }

                const currentInfo = this.parseDeliveryMeta(order.rider_name);
                if (currentInfo.is_claimed && currentInfo.assigned_to && currentInfo.assigned_to !== adminId) {
                    const err = new Error(`Order was already accepted by ${currentInfo.assigned_to_name || 'another delivery partner'}. First to accept gets the delivery.`);
                    err.code = 'ALREADY_CLAIMED';
                    err.claimedBy = currentInfo.assigned_to_name || 'Another Delivery Partner';
                    err.claimedAt = currentInfo.claimed_at;
                    throw err;
                }

                const deliveryMeta = {
                    admin_id: adminId,
                    name: adminName || 'Delivery Rider',
                    phone: adminPhone || null,
                    claimed_at: new Date().toISOString(),
                    transfer: null
                };

                const updates = {
                    rider_name: JSON.stringify(deliveryMeta)
                };
                if (order.status === 'Order Placed' || order.status === 'pending') {
                    updates.status = 'Order Confirmed';
                }

                // Atomic Optimistic Concurrency Control update:
                // Ensure rider_name matches what was read, preventing concurrent race overwrites
                let updateQuery = supabase
                    .from('orders')
                    .update(updates)
                    .eq('id', orderId);

                if (order.rider_name !== null && order.rider_name !== undefined) {
                    updateQuery = updateQuery.eq('rider_name', order.rider_name);
                } else {
                    updateQuery = updateQuery.is('rider_name', null);
                }

                const { data, error } = await updateQuery
                    .select()
                    .single();

                if (error || !data) {
                    // If update returned 0 rows, check if another courier claimed it concurrently
                    const { data: latestOrder } = await supabase
                        .from('orders')
                        .select('*')
                        .eq('id', orderId)
                        .single();

                    if (latestOrder) {
                        const latestInfo = this.parseDeliveryMeta(latestOrder.rider_name);
                        if (latestInfo.is_claimed && latestInfo.assigned_to && latestInfo.assigned_to !== adminId) {
                            const err = new Error(`Order was already accepted by ${latestInfo.assigned_to_name || 'another delivery partner'}. First to accept gets the delivery.`);
                            err.code = 'ALREADY_CLAIMED';
                            err.claimedBy = latestInfo.assigned_to_name || 'Another Delivery Partner';
                            err.claimedAt = latestInfo.claimed_at;
                            throw err;
                        }
                    }

                    throw new Error(`Claim order failed: ${error?.message || 'Order state was modified concurrently'}`);
                }

                cache.invalidateOrders();

                return {
                    ...data,
                    rider_name: this.formatRiderDisplayName(data.rider_name, adminName),
                    delivery_assignment: this.parseDeliveryMeta(data.rider_name)
                };
            },

            async requestTransfer(orderId, fromAdminId, fromAdminName, toAdminId, toAdminName, reason) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');

                const { data: order, error: fetchErr } = await supabase
                    .from('orders')
                    .select('*')
                    .eq('id', orderId)
                    .single();

                if (fetchErr || !order) throw new Error('Order not found');

                const currentInfo = this.parseDeliveryMeta(order.rider_name);
                const deliveryMeta = {
                    admin_id: currentInfo.assigned_to || fromAdminId,
                    name: currentInfo.assigned_to_name || fromAdminName,
                    claimed_at: currentInfo.claimed_at || new Date().toISOString(),
                    transfer: {
                        from_id: fromAdminId,
                        from_name: fromAdminName,
                        to_id: toAdminId,
                        to_name: toAdminName,
                        reason: reason || 'Delivery assistance needed',
                        status: 'PENDING',
                        requested_at: new Date().toISOString()
                    }
                };

                const { data, error } = await supabase
                    .from('orders')
                    .update({ rider_name: JSON.stringify(deliveryMeta) })
                    .eq('id', orderId)
                    .select()
                    .single();

                if (error) throw new Error(`Transfer request failed: ${error.message}`);
                cache.invalidateOrders();

                return {
                    ...data,
                    delivery_assignment: this.parseDeliveryMeta(data.rider_name)
                };
            },

            async respondTransfer(orderId, targetAdminId, accept, responderName) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');

                const { data: order, error: fetchErr } = await supabase
                    .from('orders')
                    .select('*')
                    .eq('id', orderId)
                    .single();

                if (fetchErr || !order) throw new Error('Order not found');

                const currentInfo = this.parseDeliveryMeta(order.rider_name);
                if (!currentInfo.transfer) {
                    throw new Error('No pending transfer request found for this order');
                }

                let deliveryMeta;
                if (accept) {
                    deliveryMeta = {
                        admin_id: targetAdminId,
                        name: responderName || currentInfo.transfer.to_name || 'Delivery Rider',
                        claimed_at: new Date().toISOString(),
                        transfer: null
                    };
                } else {
                    deliveryMeta = {
                        admin_id: currentInfo.assigned_to,
                        name: currentInfo.assigned_to_name,
                        claimed_at: currentInfo.claimed_at,
                        transfer: null
                    };
                }

                const { data, error } = await supabase
                    .from('orders')
                    .update({ rider_name: JSON.stringify(deliveryMeta) })
                    .eq('id', orderId)
                    .select()
                    .single();

                if (error) throw new Error(`Respond transfer failed: ${error.message}`);
                cache.invalidateOrders();

                return {
                    ...data,
                    rider_name: this.formatRiderDisplayName(data.rider_name, deliveryMeta.name),
                    delivery_assignment: this.parseDeliveryMeta(data.rider_name),
                    previous_transfer: currentInfo.transfer
                };
            },

            async directAssign(orderId, targetAdminId, targetAdminName, assignedBy, targetAdminPhone = null) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');

                const deliveryMeta = {
                    admin_id: targetAdminId,
                    name: targetAdminName || 'Delivery Rider',
                    phone: targetAdminPhone || null,
                    claimed_at: new Date().toISOString(),
                    assigned_by: assignedBy,
                    transfer: null
                };

                const { data, error } = await supabase
                    .from('orders')
                    .update({ rider_name: JSON.stringify(deliveryMeta) })
                    .eq('id', orderId)
                    .select()
                    .single();

                if (error) throw new Error(`Direct assign failed: ${error.message}`);
                cache.invalidateOrders();

                return {
                    ...data,
                    rider_name: this.formatRiderDisplayName(data.rider_name, targetAdminName),
                    delivery_assignment: this.parseDeliveryMeta(data.rider_name)
                };
            },

            async editOrderItems(orderId, { items, reason, notes, restockRemoved = true, editedBy = 'admin', editedByName = 'Store Manager' }) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');

                // 1. Fetch target order
                const { data: order, error: orderErr } = await supabase
                    .from('orders')
                    .select('*')
                    .eq('id', orderId)
                    .single();

                if (orderErr || !order) throw new Error('Order not found');
                if (['Delivered', 'Cancelled'].includes(order.status)) {
                    throw new Error(`Cannot edit an order that is already marked as ${order.status}.`);
                }

                // 2. Fetch current items with product details
                const { data: currentItems, error: itemsErr } = await supabase
                    .from('order_items')
                    .select('*, products(*)')
                    .eq('order_id', orderId);

                if (itemsErr || !currentItems || currentItems.length === 0) {
                    throw new Error('No items found for this order.');
                }

                const changes = [];
                const remainingOrderItems = [];
                const itemsToDelete = [];
                const itemsToUpdate = [];

                for (const curr of currentItems) {
                    const req = (items || []).find(it => (it.id && it.id === curr.id) || (it.product_id && it.product_id === curr.product_id));
                    const oldQty = Number(curr.quantity) || 1;
                    const unitPrice = Number(curr.unit_price || curr.products?.price) || 0;
                    const itemName = curr.products?.name || curr.name || 'Campus Item';
                    const newQty = req ? Math.max(0, parseInt(req.quantity, 10) || 0) : oldQty;

                    if (newQty === 0) {
                        itemsToDelete.push(curr.id);
                        const qtyDiff = oldQty;
                        changes.push({
                            item_id: curr.id,
                            product_id: curr.product_id,
                            name: itemName,
                            action: 'REMOVED',
                            old_qty: oldQty,
                            new_qty: 0,
                            unit_price: unitPrice,
                            qty_diff: qtyDiff
                        });
                        if (restockRemoved && curr.product_id && qtyDiff > 0) {
                            try {
                                const targetHostel = order.hostel_id || 'BH-13';
                                const updated = await supabaseDb.products.adjustStock(curr.product_id, qtyDiff, targetHostel);
                                const rt = require('../realtime');
                                const bFn = rt.broadcastHostelInventorySync || rt.broadcastInventoryUpdate;
                                if (typeof bFn === 'function') {
                                    bFn(curr.product_id, updated.stock_left, updated.in_stock, targetHostel);
                                }
                            } catch (pErr) {
                                console.warn(`[EditOrder Restock Error]:`, pErr.message);
                            }
                        }
                    } else if (newQty < oldQty) {
                        itemsToUpdate.push({ id: curr.id, quantity: newQty });
                        const qtyDiff = oldQty - newQty;
                        changes.push({
                            item_id: curr.id,
                            product_id: curr.product_id,
                            name: itemName,
                            action: 'REDUCED_QTY',
                            old_qty: oldQty,
                            new_qty: newQty,
                            unit_price: unitPrice,
                            qty_diff: qtyDiff
                        });
                        remainingOrderItems.push({
                            ...curr,
                            quantity: newQty,
                            unit_price: unitPrice
                        });
                        if (restockRemoved && curr.product_id && qtyDiff > 0) {
                            try {
                                const targetHostel = order.hostel_id || 'BH-13';
                                const updated = await supabaseDb.products.adjustStock(curr.product_id, qtyDiff, targetHostel);
                                const rt = require('../realtime');
                                const bFn = rt.broadcastHostelInventorySync || rt.broadcastInventoryUpdate;
                                if (typeof bFn === 'function') {
                                    bFn(curr.product_id, updated.stock_left, updated.in_stock, targetHostel);
                                }
                            } catch (pErr) {
                                console.warn(`[EditOrder Restock Error]:`, pErr.message);
                            }
                        }
                    } else {
                        remainingOrderItems.push({
                            ...curr,
                            quantity: oldQty,
                            unit_price: unitPrice
                        });
                    }
                }

                if (changes.length === 0) {
                    throw new Error('No modifications were made to the order items.');
                }

                if (remainingOrderItems.length === 0) {
                    throw new Error('Cannot remove all items from the order. If all items are unavailable, please Cancel the order instead.');
                }

                // 3. Apply line item changes in PostgreSQL
                for (const delId of itemsToDelete) {
                    await supabase.from('order_items').delete().eq('id', delId);
                }
                for (const upd of itemsToUpdate) {
                    await supabase.from('order_items').update({ quantity: upd.quantity }).eq('id', upd.id);
                }

                // 4. Recalculate totals while proportionally preserving any original checkout discount
                const newSubtotal = remainingOrderItems.reduce((acc, it) => acc + (it.quantity * it.unit_price), 0);
                const deliveryFee = Number(order.delivery_fee) || 0;
                const platformFee = Number(order.platform_fee) || 0;
                const tax = Number(order.tax) || 0;
                const origSubtotal = Number(order.subtotal) || 0;
                const origTotal = Number(order.total) || 0;
                const origDiscount = Math.max(0, (origSubtotal + deliveryFee + platformFee + tax) - origTotal);
                const proportionalDiscount = (origSubtotal > 0 && origDiscount > 0)
                    ? Math.min(newSubtotal, Math.round(origDiscount * (newSubtotal / origSubtotal)))
                    : 0;
                const newTotal = Math.max(0, (newSubtotal - proportionalDiscount) + deliveryFee + platformFee + tax);

                // 5. Structure audit trail into order metadata
                let currentMeta = {};
                if (order.rider_name && typeof order.rider_name === 'string' && order.rider_name.trim().startsWith('{')) {
                    try { currentMeta = JSON.parse(order.rider_name); } catch (e) { }
                } else if (order.rider_name && order.rider_name !== 'unassigned') {
                    currentMeta = { name: order.rider_name, assigned_to_name: order.rider_name };
                }

                const editEntry = {
                    edit_id: `edit_${uuidv4().replace(/-/g, '').slice(0, 8)}`,
                    edited_at: new Date().toISOString(),
                    edited_by_id: editedBy || 'admin',
                    edited_by_name: editedByName || 'Store Manager',
                    reason: reason || 'Item Out of Stock at BH13 Dark Store',
                    notes: notes || '',
                    old_total: Number(order.total) || 0,
                    new_total: newTotal,
                    restocked: Boolean(restockRemoved),
                    changes
                };

                const existingEdits = Array.isArray(currentMeta.edits) ? currentMeta.edits : [];
                existingEdits.push(editEntry);
                currentMeta.edits = existingEdits;
                currentMeta.latest_edit = editEntry;

                const itemSummary = remainingOrderItems.map(it => `${it.products?.name || it.name || 'Campus Item'} (x${it.quantity})`).join(', ');

                // 6. Update orders record in Supabase
                const { data: updatedOrder, error: updateErr } = await supabase
                    .from('orders')
                    .update({
                        subtotal: newSubtotal,
                        total: newTotal,
                        rider_name: JSON.stringify(currentMeta)
                    })
                    .eq('id', orderId)
                    .select()
                    .single();

                if (updateErr) throw new Error(`Failed to update order total: ${updateErr.message}`);

                cache.invalidateOrders();
                cache.invalidateProducts();

                return {
                    ...updatedOrder,
                    rider_name: this.formatRiderDisplayName(updatedOrder.rider_name),
                    delivery_assignment: this.parseDeliveryMeta(updatedOrder.rider_name),
                    items: remainingOrderItems.map(it => ({
                        id: it.id,
                        order_id: it.order_id,
                        product_id: it.product_id,
                        quantity: Number(it.quantity) || 1,
                        price: Number(it.unit_price || it.products?.price || 0),
                        unit_price: Number(it.unit_price || it.products?.price || 0),
                        name: it.products?.name || it.name || 'Campus Item',
                        image_url: it.products?.image_url || it.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=60'
                    })),
                    item_names: itemSummary,
                    latest_edit: editEntry
                };
            },

            async deleteOrder(orderId) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');
                if (!orderId) throw new Error('Order ID is required');

                const cleanId = String(orderId).trim();
                const altId = cleanId.startsWith('order_') ? cleanId.replace(/^order_/, '') : `order_${cleanId}`;
                const candidateIds = Array.from(new Set([cleanId, altId]));

                // 1. Fetch order details before deletion (to restock active inventory if needed)
                let order = null;
                for (const cid of candidateIds) {
                    try {
                        const found = await this.getOrderById(cid);
                        if (found) {
                            order = found;
                            break;
                        }
                    } catch (e) { }
                }

                const authoritativeId = order?.id || cleanId;

                // Restock items if order wasn't already delivered or cancelled/restocked
                if (order && !['Delivered', 'delivered', 'Cancelled', 'cancelled'].includes(order.status)) {
                    try {
                        await this.restockOrderItems(authoritativeId);
                    } catch (restockErr) {
                        console.warn(`[Delete Order Restock Note] Order #${authoritativeId}:`, restockErr.message);
                    }
                }

                // 2. Delete line items first across all candidate ID variants (referential integrity)
                for (const cid of candidateIds) {
                    const { error: itemsErr } = await supabase
                        .from('order_items')
                        .delete()
                        .eq('order_id', cid);
                    if (itemsErr) {
                        throw new Error(`Failed to delete order items from database: ${itemsErr.message}`);
                    }
                }

                // 3. Delete order record(s) authoritatively from PostgreSQL
                let deletedSqlRow = null;
                for (const cid of candidateIds) {
                    const { data, error: orderErr } = await supabase
                        .from('orders')
                        .delete()
                        .eq('id', cid)
                        .select()
                        .maybeSingle();
                    if (orderErr) {
                        throw new Error(`Failed to delete order from database: ${orderErr.message}`);
                    }
                    if (Array.isArray(data) ? data.length > 0 : Boolean(data)) {
                        deletedSqlRow = Array.isArray(data) ? data[0] : data;
                    }
                }

                // Verify deletion directly from SQL
                const { data: verifyRemaining, error: verifyErr } = await supabase
                    .from('orders')
                    .select('id')
                    .in('id', candidateIds);
                if (verifyErr) {
                    throw new Error(`Failed to verify order deletion in database: ${verifyErr.message}`);
                }
                if (Array.isArray(verifyRemaining) && verifyRemaining.length > 0) {
                    throw new Error(`Order #${orderId} could not be deleted from PostgreSQL.`);
                }

                // 4. Clean up Food Department Registry & local cache (prevents phantom order resurrection!)
                let removedFromFoodRegistry = false;
                try {
                    const foodOrderService = require('../services/foodOrderService');
                    if (typeof foodOrderService.removeFoodOrderRecord === 'function') {
                        removedFromFoodRegistry = await foodOrderService.removeFoodOrderRecord(authoritativeId);
                    }
                } catch (e) {
                    console.warn('[Delete Order Food Registry Cleanup Note]:', e.message);
                }

                if (!deletedSqlRow && !removedFromFoodRegistry) {
                    const notFoundErr = new Error(`Order #${orderId} was not found in database.`);
                    notFoundErr.status = 404;
                    throw notFoundErr;
                }

                // 5. Clean up local notifications & SQLite if localDb exists
                try {
                    const adminNotificationService = require('../services/adminNotificationService');
                    if (typeof adminNotificationService.removeOrderNotification === 'function') {
                        adminNotificationService.removeOrderNotification(authoritativeId);
                    }
                } catch (e) { }

                try {
                    const localDb = require('./localDb');
                    if (localDb?.db) {
                        for (const cid of candidateIds) {
                            localDb.db.prepare('DELETE FROM order_items WHERE order_id = ?').run(cid);
                            localDb.db.prepare('DELETE FROM orders WHERE id = ?').run(cid);
                        }
                    }
                } catch (e) { }

                // 6. Clean up snapshots & cloud order notes registry
                try {
                    await this.deleteOrderNotesCloud(candidateIds);
                } catch (e) { }
                try {
                    for (const cid of candidateIds) {
                        if (this._memoryOrderSnapshots && this._memoryOrderSnapshots[cid]) {
                            delete this._memoryOrderSnapshots[cid];
                        }
                    }
                    if (!process.env.VERCEL) {
                        const snapshotsPath = path.join(__dirname, '..', 'data', 'order_snapshots.json');
                        if (fs.existsSync(snapshotsPath)) {
                            const snaps = JSON.parse(fs.readFileSync(snapshotsPath, 'utf8'));
                            let dirty = false;
                            for (const cid of candidateIds) {
                                if (snaps[cid]) {
                                    delete snaps[cid];
                                    dirty = true;
                                }
                            }
                            if (dirty) {
                                fs.writeFileSync(snapshotsPath, JSON.stringify(snaps, null, 2), 'utf8');
                            }
                        }
                    }
                } catch (e) { }

                // 7. Invalidate caches
                cache.invalidateOrders();
                cache.invalidateProducts();

                return { success: true, deletedOrderId: deletedSqlRow?.id || authoritativeId };
            }
        },

        // ==========================================
        // USERS
        // ==========================================
        users: {
            async getById(id) {
                if (!id) return null;
                const cacheKey = `user:id:${id}`;
                return await cache.wrap(cacheKey, async () => {
                    const supabase = getSupabaseClient();
                    if (!supabase) return null;

                    try {
                        const { data, error } = await supabase
                            .from('users')
                            .select('*')
                            .eq('id', id)
                            .maybeSingle();

                        if (error) {
                            throw new Error(`PostgreSQL user lookup failed: ${error.message}`);
                        }
                        if (!data) {
                            return null;
                        }
                        return data;
                    } catch (err) {
                        throw new Error(`PostgreSQL user lookup failed: ${err.message}`);
                    }
                }, 60000);
            },

            async getUserById(id) {
                return this.getById(id);
            },

            async getByIdentifier(identifier) {
                if (!identifier) return null;
                const supabase = getSupabaseClient();
                if (!supabase) return null;

                const raw = String(identifier).trim();
                const clean = raw.toLowerCase();
                const escapedClean = clean.replace(/[\\%_]/g, ch => `\\${ch}`);
                const { data: byEmail, error: emailErr } = await supabase
                    .from('users')
                    .select('*')
                    .ilike('email', escapedClean)
                    .limit(1);

                if (!emailErr && byEmail && byEmail.length > 0) return byEmail[0];

                const { data: byPhone, error: phoneErr } = await supabase
                    .from('users')
                    .select('*')
                    .eq('phone', raw)
                    .limit(1);

                if (!phoneErr && byPhone && byPhone.length > 0) return byPhone[0];
                return null;
            },

            async createUser(userData) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('PostgreSQL client unavailable');

                const record = {
                    id: userData.id || `user_${uuidv4().slice(0, 8)}`,
                    name: userData.name || 'LPU Student',
                    email: userData.email ? userData.email.trim().toLowerCase() : null,
                    phone: userData.phone ? userData.phone.trim() : null,
                    password_hash: userData.password_hash || 'none',
                    dob: userData.dob || null,
                    role: userData.role || 'student',
                    account_status: userData.account_status || 'ACTIVE'
                };

                const { data, error } = await supabase
                    .from('users')
                    .upsert([record])
                    .select()
                    .single();

                if (error) throw new Error(`PostgreSQL user upsert failed: ${error.message}`);
                if (data?.id) cache.delete(`user:id:${data.id}`);
                return data;
            },

            async updatePhone(userId, phone) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('PostgreSQL client unavailable');

                const { data, error } = await supabase
                    .from('users')
                    .update({ phone: phone.trim() })
                    .eq('id', userId)
                    .select()
                    .single();

                if (error) throw new Error(`PostgreSQL phone update failed: ${error.message}`);
                if (userId) cache.delete(`user:id:${userId}`);
                return data;
            },

            async getAllCustomersWithMetrics() {
                const supabase = getSupabaseClient();
                if (!supabase) return [];

                const { data: users, error } = await supabase
                    .from('users')
                    .select('id, name, email, phone, dob, role, account_status, blocked_at, blocked_by, block_reason, created_at')
                    .neq('role', 'admin')
                    .not('role', 'in', '("admin","owner","partner")')
                    .order('created_at', { ascending: false });

                if (error || !users) return [];

                const { data: allOrders } = await supabase
                    .from('orders')
                    .select('user_id, total, status, created_at');

                return users
                    .filter(u => !['admin', 'owner', 'partner'].includes(String(u.role || '').toLowerCase()))
                    .map(u => {
                        const userOrders = (allOrders || []).filter(o => o.user_id === u.id);
                        const delivered = userOrders.filter(o => o.status === 'Delivered');
                        const totalSpent = delivered.reduce((sum, o) => sum + Number(o.total || 0), 0);

                        let lastOrderDate = null;
                        if (userOrders.length > 0) {
                            const sortedOrders = [...userOrders].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
                            lastOrderDate = sortedOrders[0]?.created_at || null;
                        }

                        let address = u.dob;
                        let lastLogin = null;
                        if (u.dob && typeof u.dob === 'string' && u.dob.startsWith('{')) {
                            try {
                                const parsed = JSON.parse(u.dob);
                                address = parsed.address || null;
                                lastLogin = parsed.last_login || null;
                            } catch (e) { }
                        }

                        const { dob, ...safeUser } = u;
                        return {
                            ...safeUser,
                            address: address || 'Campus Resident',
                            last_login: lastLogin || lastOrderDate || u.created_at,
                            last_order_date: lastOrderDate,
                            orders_count: userOrders.length,
                            order_count: userOrders.length,
                            total_spent: totalSpent
                        };
                    });
            },

                    async recordCustomerLogin(userId) {
                        const supabase = getSupabaseClient();
                        if(!supabase || !userId) return;
                try {
                    const { data: u } = await supabase.from('users').select('dob, role').eq('id', userId).single();
                    let meta = {};
                    let address = u?.dob || '';
                    if (address && address.startsWith('{')) {
                        try {
                            meta = JSON.parse(address);
                            address = meta.address || '';
                        } catch (e) { }
                    } else if (address) {
                        meta.address = address;
                    }
                    meta.last_login = new Date().toISOString();
                    // CRUCIAL: Retain any employee roles and hostel assignment in dob metadata
                    await supabase.from('users').update({ dob: JSON.stringify(meta) }).eq('id', userId);
                } catch (e) { }
            }
        },

        // ==========================================
        // STORE AVAILABILITY & LOCK CONTROLS
        // ==========================================
        availability: {
            _memoryAvailability: {
                id: 'store_main',
                is_locked: false,
                lock_type: 'NONE',
                message: null,
                start_at: null,
                end_at: null,
                created_by: null,
                updated_at: new Date().toISOString()
            },

            _enrichAvailability(raw) {
                if (!raw) return raw;
                const now = new Date();
                const nowMs = now.getTime();
                let isLocked = Boolean(raw.is_locked);
                let lockType = raw.lock_type || 'NONE';
                let lockStatus = isLocked ? 'LOCKED' : 'AVAILABLE';
                let remainingSeconds = null;

                // Handle SCHEDULED lock window
                if (lockType === 'SCHEDULED' && raw.start_at && raw.end_at) {
                    const startMs = new Date(raw.start_at).getTime();
                    const endMs = new Date(raw.end_at).getTime();
                    if (nowMs < startMs) {
                        isLocked = false;
                        lockStatus = 'SCHEDULED';
                        remainingSeconds = Math.max(0, Math.floor((endMs - nowMs) / 1000));
                    } else if (nowMs >= startMs && nowMs < endMs) {
                        isLocked = true;
                        lockStatus = 'LOCKED';
                        remainingSeconds = Math.max(0, Math.floor((endMs - nowMs) / 1000));
                    } else {
                        isLocked = false;
                        lockStatus = 'AVAILABLE';
                        lockType = 'NONE';
                        remainingSeconds = 0;
                    }
                } else if (isLocked) {
                    if (raw.end_at) {
                        const endMs = new Date(raw.end_at).getTime();
                        if (nowMs >= endMs) {
                            isLocked = false;
                            lockStatus = 'AVAILABLE';
                            lockType = 'NONE';
                            remainingSeconds = 0;
                        } else {
                            remainingSeconds = Math.max(0, Math.floor((endMs - nowMs) / 1000));
                        }
                    } else {
                        remainingSeconds = null;
                    }
                } else {
                    remainingSeconds = null;
                }

                // Generate natural language reopening headline
                let displayReopen = null;
                const targetEnd = raw.end_at;
                if (targetEnd) {
                    const end = new Date(targetEnd);
                    if (!isNaN(end.getTime())) {
                        const isToday = end.toDateString() === now.toDateString();
                        const tomorrow = new Date(nowMs + 86400000);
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

                        displayReopen = {
                            time: timeStr,
                            day: dayWording,
                            fullHeadline: `We'll reopen at ${timeStr}, ${dayWording}`
                        };
                    }
                }
                if (!displayReopen) {
                    displayReopen = {
                        fullHeadline: raw.message || (isLocked ? "Store is currently CLOSED for orders" : "Store is OPEN for orders")
                    };
                }

                return {
                    ...raw,
                    is_locked: isLocked,
                    lock_status: lockStatus,
                    lock_type: lockType,
                    start_at: raw.start_at || null,
                    end_at: raw.end_at || null,
                    reopen_at: raw.end_at || null,
                    remaining_seconds: remainingSeconds,
                    display_reopen: displayReopen,
                    server_time: now.toISOString()
                };
            },

            _memoryHostelAvailability: new Map(),
            _lockMetaFilePath: path.join(__dirname, '..', 'data', 'hostel_lock_meta.json'),
            _memoryLockMeta: null,

            _loadLockMeta() {
                if (this._memoryLockMeta) return this._memoryLockMeta;
                try {
                    if (fs.existsSync(this._lockMetaFilePath)) {
                        this._memoryLockMeta = JSON.parse(fs.readFileSync(this._lockMetaFilePath, 'utf8'));
                        return this._memoryLockMeta;
                    }
                } catch (e) { }
                this._memoryLockMeta = {};
                return this._memoryLockMeta;
            },

            _saveLockMeta(key, data) {
                try {
                    const current = this._loadLockMeta();
                    current[key] = { ...(current[key] || {}), ...data, updated_at: new Date().toISOString() };
                    this._memoryLockMeta = current;
                    if (!process.env.VERCEL) {
                        const dir = path.dirname(this._lockMetaFilePath);
                        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                        fs.writeFileSync(this._lockMetaFilePath, JSON.stringify(current, null, 2), 'utf8');
                    }
                } catch (e) { }
            },

            _normalizeHostelId(hostelId) {
                if (!hostelId || hostelId === 'ALL' || hostelId === 'store_main') return 'ALL';
                let s = String(hostelId).trim().toUpperCase();
                if (s.startsWith('STORE_')) s = s.slice(6);
                if (s === 'ALL' || s === 'MAIN' || s === 'STORE_MAIN') return 'ALL';

                // Match against loaded hostels in memory / disk
                const current = supabaseDb.hostels._memoryHostels || supabaseDb.hostels._loadHostelsFromDisk();
                if (Array.isArray(current) && current.length > 0) {
                    const normInput = s.replace(/[\s\-_]/g, '').toLowerCase();
                    const matched = current.find(h => {
                        const normHId = (h.id || '').replace(/[\s\-_]/g, '').toLowerCase();
                        const normHName = (h.name || '').replace(/[\s\-_]/g, '').toLowerCase();
                        return normHId === normInput || normHName === normInput;
                    });
                    if (matched) return matched.id;
                }

                return s;
            },

            _normalizeKey(hostelId) {
                if (!hostelId || hostelId === 'ALL' || hostelId === 'store_main') return 'store_main';
                let s = String(hostelId).trim().toUpperCase();
                if (s.startsWith('STORE_')) s = s.slice(6);
                if (s === 'ALL' || s === 'MAIN' || s === 'STORE_MAIN') return 'store_main';

                const canonical = this._normalizeHostelId(s);
                return `store_${canonical}`;
            },

            _getCandidateKeys(key) {
                if (!key || key === 'store_main') return ['store_main'];
                const sub = String(key).startsWith('store_') ? String(key).slice(6) : String(key);
                const variants = new Set([`store_${sub}`]);
                const hyphenated = sub.replace(/\s+/g, '-').replace(/^([A-Za-z]+)(\d+)$/, '$1-$2');
                const spaced = hyphenated.replace(/-/g, ' ');
                const compact = sub.replace(/[\s\-_]+/g, '');
                if (hyphenated) variants.add(`store_${hyphenated}`);
                if (spaced) variants.add(`store_${spaced}`);
                if (compact) variants.add(`store_${compact}`);
                return Array.from(variants);
            },

            async _getRawRecord(key, { fresh = false, failClosed = false } = {}) {
                const fetchRecord = async () => {
                    const supabase = getSupabaseClient();
                    if (!supabase) return this._memoryHostelAvailability.get(key) || (key === 'store_main' ? {
                        ...this._memoryAvailability,
                        updated_at: this._memoryAvailability?.created_by ? this._memoryAvailability.updated_at : null,
                        is_default_record: !this._memoryAvailability?.created_by
                    } : {
                        id: key,
                        is_locked: false,
                        lock_type: 'NONE',
                        message: null,
                        start_at: null,
                        end_at: null,
                        created_by: 'system',
                        updated_at: null,
                        is_default_record: true
                    });

                    const candidateKeys = this._getCandidateKeys(key);
                    let fetchedRecord = null;
                    let dbQueryFailed = false;
                    let dbErrorMessage = '';

                    try {
                        const { data, error } = candidateKeys.length === 1
                            ? await supabase
                                .from('app_availability')
                                .select('id, is_locked, lock_type, message, start_at, end_at, created_by, updated_at')
                                .eq('id', candidateKeys[0])
                                .maybeSingle()
                            : await supabase
                                .from('app_availability')
                                .select('id, is_locked, lock_type, message, start_at, end_at, created_by, updated_at')
                                .in('id', candidateKeys);

                        if (error) {
                            dbQueryFailed = true;
                            dbErrorMessage = error.message || 'Database query error';
                        } else if (Array.isArray(data) && data.length > 0) {
                            data.sort((a, b) => {
                                const diff = new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime();
                                if (diff !== 0) return diff;
                                return Number(Boolean(b.is_locked)) - Number(Boolean(a.is_locked));
                            });
                            fetchedRecord = data[0];
                        } else if (data && !Array.isArray(data)) {
                            fetchedRecord = data;
                        }
                    } catch (e) {
                        dbQueryFailed = true;
                        dbErrorMessage = e?.message || 'Database query exception';
                    }

                    if (key === 'store_main') {
                        // Also check users table system fallback and prefer whichever record is newer
                        try {
                            const { data: sysUser, error: sysErr } = await supabase
                                .from('users')
                                .select('password_hash')
                                .eq('id', '__system_store_availability__')
                                .maybeSingle();
                            if (!sysErr && sysUser?.password_hash) {
                                const sysParsed = JSON.parse(sysUser.password_hash);
                                const sysTime = new Date(sysParsed?.updated_at || 0).getTime();
                                const appTime = new Date(fetchedRecord?.updated_at || 0).getTime();
                                if (!fetchedRecord || sysTime > appTime) {
                                    fetchedRecord = sysParsed;
                                }
                                dbQueryFailed = false;
                            } else if (sysErr && dbQueryFailed) {
                                dbErrorMessage = `${dbErrorMessage}; ${sysErr.message}`;
                            }
                        } catch (e) { }
                    }

                    if (dbQueryFailed && !fetchedRecord && failClosed) {
                        throw new Error(`Store availability verification failed for ${key}: ${dbErrorMessage || 'unknown error'}`);
                    }

                    if (!fetchedRecord) {
                        const memFallback = !fresh ? this._memoryHostelAvailability.get(key) : null;
                        fetchedRecord = memFallback || {
                            id: key,
                            is_locked: false,
                            lock_type: 'NONE',
                            message: null,
                            start_at: null,
                            end_at: null,
                            created_by: 'system',
                            updated_at: null,
                            is_default_record: true
                        };
                    }

                    // Attach persistent attribution meta
                    try {
                        const lockMeta = this._loadLockMeta()[key];
                        if (lockMeta) {
                            if (lockMeta.created_by_name && !fetchedRecord.created_by_name) {
                                fetchedRecord.created_by_name = lockMeta.created_by_name;
                            }
                            if (lockMeta.opened_by_name && !fetchedRecord.opened_by_name) {
                                fetchedRecord.opened_by_name = lockMeta.opened_by_name;
                            }
                        }
                    } catch (metaErr) { }

                    this._memoryHostelAvailability.set(key, fetchedRecord);
                    if (key === 'store_main') this._memoryAvailability = { ...this._memoryAvailability, ...fetchedRecord };
                    return fetchedRecord;
                };

                if (fresh) {
                    const freshRecord = await fetchRecord();
                    cache.set(`availability:record:${key}`, freshRecord, 5000);
                    return freshRecord;
                }

                return await cache.wrap(`availability:record:${key}`, fetchRecord, 5000);
            },

            async getStatus(hostelId = null, options = {}) {
                const readOpts = {
                    fresh: Boolean(options?.fresh),
                    failClosed: Boolean(options?.failClosed)
                };

                // 1. Check Global Master Lock ('store_main')
                const masterRaw = await this._getRawRecord('store_main', readOpts);
                const masterEnriched = this._enrichAvailability(masterRaw);

                // Check if duration lock has expired on master
                if (masterRaw.is_locked && masterRaw.end_at) {
                    const now = new Date();
                    const end = new Date(masterRaw.end_at);
                    if (now > end) {
                        await this.unlock('SYSTEM_EXPIRY', 'store_main');
                        masterEnriched.is_locked = false;
                        masterEnriched.lock_type = 'NONE';
                        masterEnriched.message = null;
                        masterEnriched.end_at = null;
                    }
                }

                // If no specific hostel requested or ALL, return master status
                if (!hostelId || hostelId === 'ALL') {
                    return {
                        ...masterEnriched,
                        is_global_lock: Boolean(masterEnriched.is_locked),
                        target_hostel: 'ALL'
                    };
                }

                // 2. Check specific hostel's individual lock
                const canonicalHostel = this._normalizeHostelId(hostelId);
                const key = this._normalizeKey(canonicalHostel);
                const hostelRaw = await this._getRawRecord(key, readOpts);
                let expiredJustNow = false;
                if (hostelRaw.is_locked && hostelRaw.end_at) {
                    const now = new Date();
                    const end = new Date(hostelRaw.end_at);
                    if (now > end) {
                        await this.unlock('SYSTEM_EXPIRY', canonicalHostel);
                        hostelRaw.is_locked = false;
                        hostelRaw.lock_type = 'NONE';
                        hostelRaw.message = null;
                        hostelRaw.end_at = null;
                        hostelRaw.created_by = 'SYSTEM_EXPIRY';
                        expiredJustNow = true;
                    }
                }

                const hostelEnriched = this._enrichAvailability(hostelRaw);

                // Bidirectional evaluation:
                // Case A: Individual hostel is explicitly locked
                if (hostelEnriched.is_locked) {
                    return {
                        ...hostelEnriched,
                        is_locked: true,
                        is_global_lock: false,
                        direct_locked: true,
                        target_hostel: canonicalHostel
                    };
                }

                // Case B: Master lock is active
                if (masterEnriched.is_locked) {
                    // Only allow an individual hostel to override an active master lock if an admin explicitly unlocked it AFTER the master lock was applied
                    const masterTime = new Date(masterRaw.updated_at || 0).getTime();
                    const hostelTime = new Date(hostelRaw.updated_at || 0).getTime();
                    const hasExplicitAdminUnlock = Boolean(
                        !expiredJustNow &&
                        !hostelRaw.is_default_record &&
                        hostelRaw.updated_at &&
                        hostelRaw.created_by &&
                        hostelRaw.created_by !== 'system' &&
                        hostelRaw.created_by !== 'SYSTEM_EXPIRY' &&
                        !hostelRaw.is_locked &&
                        hostelRaw.lock_type === 'NONE'
                    );
                    if (hasExplicitAdminUnlock && hostelTime > masterTime) {
                        return {
                            ...hostelEnriched,
                            is_locked: false,
                            is_global_lock: false,
                            target_hostel: canonicalHostel
                        };
                    }

                    // Global master lock applies to this hostel
                    return {
                        ...masterEnriched,
                        is_locked: true,
                        is_global_lock: true,
                        locked_by_master: true,
                        target_hostel: canonicalHostel
                    };
                }

                // Case C: Both are open
                return {
                    ...hostelEnriched,
                    is_locked: false,
                    is_global_lock: false,
                    target_hostel: canonicalHostel
                };
            },

            async getHostelStatusDirect(hostelId = 'ALL', options = {}) {
                const canonicalHostel = this._normalizeHostelId(hostelId);
                const key = this._normalizeKey(canonicalHostel);
                const raw = await this._getRawRecord(key, { fresh: Boolean(options?.fresh) });
                if (raw.is_locked && raw.end_at) {
                    const now = new Date();
                    const end = new Date(raw.end_at);
                    if (now > end) {
                        await this.unlock('SYSTEM_EXPIRY', canonicalHostel);
                        return this._enrichAvailability({ ...raw, is_locked: false, lock_type: 'NONE', message: null, end_at: null });
                    }
                }
                return this._enrichAvailability(raw);
            },

            async getAllHostelLocks() {
                let hostels = [];
                try {
                    hostels = await supabaseDb.hostels.getAll({ includeInactive: true });
                } catch (e) { }
                if (!hostels || hostels.length === 0) {
                    hostels = [
                        { id: 'BH-13', name: 'Boys Hostel 13' },
                        { id: 'BH-5', name: 'Boys Hostel 5' },
                        { id: 'BH-14', name: 'Boys Hostel 14' },
                        { id: 'GH-1', name: 'Girls Hostel 1' }
                    ];
                }

                // Build real-world staff & store manager dictionary
                let staffList = [];
                try {
                    staffList = await supabaseDb.staff.getAllStaff();
                } catch (e) { }
                const staffMap = new Map();
                (staffList || []).forEach(s => {
                    if (s && s.id) staffMap.set(s.id, s);
                });
                // Authoritative owner & root fallbacks
                staffMap.set('admin_001', { id: 'admin_001', name: 'Main Admin', role: 'owner', is_owner: true });
                staffMap.set('admin', { id: 'admin', name: 'Main Admin', role: 'owner', is_owner: true });

                const resolveAdmin = (id, fallbackManager = null) => {
                    if (!id) return fallbackManager ? `${fallbackManager} (Store Manager)` : 'Main Admin (Owner)';
                    if (id === 'SYSTEM_EXPIRY' || id === 'system') return 'System (Auto-reopen)';
                    const s = staffMap.get(id);
                    if (s) {
                        if (s.is_owner || s.role === 'owner') return `${s.name} (Main Admin)`;
                        const roleLabel = (s.roles && s.roles.includes('store_manager')) ? 'Store Manager' : (s.role || 'Staff');
                        return `${s.name} (${roleLabel})`;
                    }
                    return fallbackManager ? `${fallbackManager} (Store Manager)` : 'Store Manager';
                };

                const lockMetaMap = this._loadLockMeta();
                const masterLock = await this.getHostelStatusDirect('ALL', { fresh: true });
                const masterMeta = lockMetaMap['store_main'] || {};
                if (masterMeta.created_by_name && !masterLock.created_by_name) masterLock.created_by_name = masterMeta.created_by_name;
                if (masterMeta.opened_by_name && !masterLock.opened_by_name) masterLock.opened_by_name = masterMeta.opened_by_name;

                const isMasterLocked = Boolean(masterLock.is_locked);
                const masterClosedBy = masterLock.created_by_name || resolveAdmin(masterLock.created_by);
                const masterOpenedBy = masterLock.opened_by_name || resolveAdmin(masterLock.created_by) || 'Nivas Naidu (Main Admin)';

                masterLock.closed_by_name = isMasterLocked ? masterClosedBy : null;
                masterLock.opened_by_name = !isMasterLocked ? masterOpenedBy : null;
                masterLock.action_timestamp = masterLock.updated_at || masterLock.start_at || new Date().toISOString();

                const hostelLockList = await Promise.all(hostels.map(async h => {
                    const status = await this.getStatus(h.id, { fresh: true });
                    const direct = await this.getHostelStatusDirect(h.id, { fresh: true });
                    const hKey = this._normalizeKey(h.id);
                    const hMeta = lockMetaMap[hKey] || {};
                    if (hMeta.created_by_name && !direct.created_by_name) direct.created_by_name = hMeta.created_by_name;
                    if (hMeta.opened_by_name && !direct.opened_by_name) direct.opened_by_name = hMeta.opened_by_name;
                    const isDirectLocked = Boolean(direct.is_locked);
                    const effectiveLocked = Boolean(status.is_locked);
                    const lockedByMaster = Boolean(status.locked_by_master);
                    const isOpen = !effectiveLocked;

                    const assignedMgr = h.manager_user_id ? staffMap.get(h.manager_user_id) : null;
                    const managerName = assignedMgr ? assignedMgr.name : (h.status === 'OFF' ? 'Unassigned (Inactive)' : 'Unassigned (Main Admin)');
                    const managerDisplay = assignedMgr ? `${assignedMgr.name} (Store Manager)` : (h.status === 'OFF' ? 'None (Inactive)' : 'Main Admin');

                    let closedByName = null;
                    let openedByName = null;

                    if (effectiveLocked) {
                        if (isDirectLocked) {
                            closedByName = direct.created_by_name || resolveAdmin(direct.created_by, assignedMgr?.name);
                        } else if (lockedByMaster) {
                            closedByName = `${masterClosedBy} (via Global Switch)`;
                        } else {
                            closedByName = status.created_by_name || resolveAdmin(status.created_by, assignedMgr?.name);
                        }
                    } else {
                        openedByName = direct.opened_by_name || (direct.created_by && direct.created_by !== 'SYSTEM_EXPIRY' ? resolveAdmin(direct.created_by, assignedMgr?.name) : (assignedMgr ? `${assignedMgr.name} (Store Manager)` : 'Main Admin'));
                    }

                    return {
                        hostel_id: h.id,
                        hostel_name: h.name || h.id,
                        status: h.status || 'ACTIVE',
                        manager_name: managerName,
                        manager_display: managerDisplay,
                        manager_user_id: h.manager_user_id || null,
                        direct_lock: direct,
                        effective_locked: effectiveLocked,
                        locked_by_master: lockedByMaster,
                        is_open: isOpen,
                        closed_by_name: closedByName,
                        opened_by_name: openedByName,
                        operating_hours: '9:00 AM – 2:00 AM',
                        action_timestamp: direct.updated_at || masterLock.updated_at || new Date().toISOString()
                    };
                }));

                return {
                    master_lock: masterLock,
                    hostels: hostelLockList
                };
            },

            async setLock(lockData, hostelId = 'ALL') {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('PostgreSQL client unavailable');

                const canonicalHostel = this._normalizeHostelId(hostelId);
                const key = this._normalizeKey(canonicalHostel);
                const isMaster = key === 'store_main';
                const defaultMsg = isMaster ? 'Store is temporarily unavailable.' : `${canonicalHostel} store is temporarily closed.`;

                const fullRecord = {
                    id: key,
                    is_locked: lockData.is_locked !== undefined ? Boolean(lockData.is_locked) : true,
                    lock_type: lockData.lock_type || 'IMMEDIATE',
                    message: lockData.message || defaultMsg,
                    start_at: lockData.start_at || new Date().toISOString(),
                    end_at: lockData.end_at || null,
                    created_by: lockData.created_by || 'admin',
                    created_by_name: lockData.created_by_name || null,
                    updated_at: new Date().toISOString()
                };

                // Save persistent attribution metadata
                this._saveLockMeta(key, {
                    created_by: fullRecord.created_by,
                    created_by_name: fullRecord.created_by_name,
                    closed_at: fullRecord.updated_at
                });

                this._memoryHostelAvailability.set(key, fullRecord);
                if (isMaster) {
                    this._memoryAvailability = { ...this._memoryAvailability, ...fullRecord };
                }

                // Only valid PostgreSQL columns for Supabase app_availability table
                const dbRecord = {
                    id: key,
                    is_locked: fullRecord.is_locked,
                    lock_type: fullRecord.lock_type,
                    message: fullRecord.message,
                    start_at: fullRecord.start_at,
                    end_at: fullRecord.end_at,
                    created_by: fullRecord.created_by,
                    updated_at: fullRecord.updated_at
                };

                let saved = false;
                try {
                    const { data, error } = await supabase
                        .from('app_availability')
                        .upsert([dbRecord])
                        .select()
                        .single();

                    if (!error && data) {
                        saved = true;
                        this._memoryHostelAvailability.set(key, { ...data, created_by_name: fullRecord.created_by_name });
                        if (isMaster) this._memoryAvailability = { ...this._memoryAvailability, ...data, created_by_name: fullRecord.created_by_name };
                    } else if (error) {
                        console.warn(`[app_availability upsert error for ${key}]:`, error.message);
                    }
                } catch (err) {
                    console.warn(`[app_availability upsert exception for ${key}]:`, err.message);
                }

                if (!saved && isMaster) {
                    // Resilient fallback: save state to system record in users table
                    try {
                        await supabase.from('users').upsert([{
                            id: '__system_store_availability__',
                            name: 'System Store State',
                            email: 'system_availability@lpuquick.internal',
                            password_hash: JSON.stringify(dbRecord),
                            dob: 'System Config',
                            role: 'student'
                        }]);
                        saved = true;
                    } catch (fallbackErr) {
                        console.warn('[Availability SetLock Fallback Warning]:', fallbackErr.message);
                    }
                }

                if (!saved) {
                    throw new Error(`Failed to persist store lock state for ${key} to Supabase.`);
                }

                cache.invalidateAvailability();
                for (const ck of this._getCandidateKeys(key)) {
                    cache.delete(`availability:record:${ck}`);
                    this._memoryHostelAvailability.set(ck, { ...fullRecord, id: ck });
                }

                return {
                    ...this._enrichAvailability(fullRecord),
                    target_hostel: canonicalHostel
                };
            },

            async unlock(adminId = 'admin', hostelId = 'ALL', adminName = null) {
                const supabase = getSupabaseClient();
                const canonicalHostel = this._normalizeHostelId(hostelId);
                const key = this._normalizeKey(canonicalHostel);
                const isMaster = key === 'store_main';

                const fullRecord = {
                    id: key,
                    is_locked: false,
                    lock_type: 'NONE',
                    message: null,
                    start_at: null,
                    end_at: null,
                    created_by: adminId,
                    opened_by_name: adminName || null,
                    updated_at: new Date().toISOString()
                };

                // Save persistent attribution metadata
                this._saveLockMeta(key, {
                    opened_by: adminId,
                    opened_by_name: fullRecord.opened_by_name,
                    opened_at: fullRecord.updated_at
                });

                this._memoryHostelAvailability.set(key, fullRecord);
                if (isMaster) {
                    this._memoryAvailability = { ...this._memoryAvailability, ...fullRecord };
                }

                // Only valid PostgreSQL columns for Supabase app_availability table
                const dbRecord = {
                    id: key,
                    is_locked: false,
                    lock_type: 'NONE',
                    message: null,
                    start_at: null,
                    end_at: null,
                    created_by: adminId,
                    updated_at: fullRecord.updated_at
                };

                if (supabase) {
                    try {
                        await supabase
                            .from('app_availability')
                            .upsert([dbRecord]);
                    } catch (err) {
                        console.warn(`[app_availability unlock upsert error for ${key}]:`, err.message);
                    }

                    const candidateAlts = this._getCandidateKeys(key).filter(k => k !== key);
                    for (const altKey of candidateAlts) {
                        try {
                            await supabase
                                .from('app_availability')
                                .upsert([{ ...dbRecord, id: altKey }]);
                        } catch (err) { }
                    }

                    if (isMaster) {
                        try {
                            await supabase.from('users').upsert([{
                                id: '__system_store_availability__',
                                name: 'System Store State',
                                email: 'system_availability@lpuquick.internal',
                                password_hash: JSON.stringify(dbRecord),
                                dob: 'System Config',
                                role: 'student'
                            }]);
                        } catch (userFallbackErr) { }
                    }
                }

                cache.invalidateAvailability();
                for (const ck of this._getCandidateKeys(key)) {
                    cache.delete(`availability:record:${ck}`);
                    this._memoryHostelAvailability.set(ck, { ...fullRecord, id: ck });
                }

                return {
                    ...this._enrichAvailability(fullRecord),
                    target_hostel: canonicalHostel
                };
            }
        },

        // ==========================================
        // SECURITY BLACKLIST
        // ==========================================
        blacklist: {
            _memoryBlacklist: new Map(),

            async isUserBlacklisted(userId) {
                if (!userId) return { isBlacklisted: false };

                // 1. Short-TTL (15s) cache so cross-instance unblocks propagate cleanly
                const cached = this._memoryBlacklist.get(userId);
                if (cached) {
                    if (cached.expiresAt && cached.expiresAt > Date.now()) {
                        return cached.result;
                    }
                    this._memoryBlacklist.delete(userId);
                }

                const supabase = getSupabaseClient();
                if (!supabase) return { isBlacklisted: false };

                // 2. Check blacklisted_users table for active BLOCKED status
                let blacklistQueryFailed = false;
                try {
                    const { data, error } = await supabase
                        .from('blacklisted_users')
                        .select('*')
                        .eq('user_id', userId)
                        .eq('status', 'BLOCKED')
                        .maybeSingle();

                    if (error) {
                        blacklistQueryFailed = true;
                        console.warn('[Blacklist isUserBlacklisted DB error]:', error.message);
                    } else if (data) {
                        const res = {
                            isBlacklisted: true,
                            reason: data.reason || 'Fake Orders',
                            blocked_at: data.blocked_at || data.created_at,
                            blocked_by: data.blocked_by || 'Admin',
                            record: data
                        };
                        this._memoryBlacklist.set(userId, { result: res, expiresAt: Date.now() + 15000 });
                        return res;
                    }
                } catch (e) {
                    blacklistQueryFailed = true;
                    console.warn('[Blacklist isUserBlacklisted DB error]:', e.message);
                }

                // 3. Fallback / verify users table account_status
                try {
                    const { data: u, error: uErr } = await supabase
                        .from('users')
                        .select('id, name, email, phone, account_status, block_reason, blocked_at, blocked_by')
                        .eq('id', userId)
                        .maybeSingle();

                    if (uErr) {
                        console.warn('[Blacklist users fallback error]:', uErr.message);
                        return { isBlacklisted: true, reason: 'Security verification temporarily unavailable', isFailClosedError: true };
                    }

                    if (u && u.account_status === 'BLOCKED') {
                        const res = {
                            isBlacklisted: true,
                            reason: u.block_reason || 'Fake Orders',
                            blocked_at: u.blocked_at || new Date().toISOString(),
                            blocked_by: u.blocked_by || 'Admin',
                            record: u
                        };
                        this._memoryBlacklist.set(userId, { result: res, expiresAt: Date.now() + 15000 });
                        return res;
                    }

                    if (blacklistQueryFailed) {
                        return { isBlacklisted: true, reason: 'Security verification temporarily unavailable', isFailClosedError: true };
                    }
                } catch (e) {
                    console.warn('[Blacklist users fallback error]:', e.message);
                    return { isBlacklisted: true, reason: 'Security verification temporarily unavailable', isFailClosedError: true };
                }

                return { isBlacklisted: false };
            },

            async isBlacklisted(userId) {
                return this.isUserBlacklisted(userId);
            },

            async blockUser({ userId, reason = 'Fake Orders', notes = '', blockedBy = 'Admin' }) {
                if (!userId) throw new Error('userId is required');

                const cleanReason = reason ? reason.trim() : 'Fake Orders';
                const cleanNotes = notes ? notes.trim() : '';
                const now = new Date().toISOString();

                const record = {
                    id: `bl_${userId}`,
                    user_id: userId,
                    reason: cleanReason,
                    notes: cleanNotes,
                    status: 'BLOCKED',
                    blocked_by: blockedBy || 'Admin',
                    blocked_at: now,
                    unblocked_by: null,
                    unblocked_at: null,
                    updated_at: now
                };

                this._memoryBlacklist.set(userId, {
                    isBlacklisted: true,
                    reason: cleanReason,
                    blocked_at: now,
                    blocked_by: blockedBy || 'Admin',
                    record
                });

                const supabase = getSupabaseClient();
                if (supabase) {
                    try {
                        // Ensure user exists in users table to satisfy foreign key constraint
                        const { data: existingUser } = await supabase
                            .from('users')
                            .select('id')
                            .eq('id', userId)
                            .maybeSingle();

                        if (!existingUser) {
                            await supabase
                                .from('users')
                                .insert([{
                                    id: userId,
                                    name: 'Student',
                                    role: 'student',
                                    account_status: 'BLOCKED',
                                    block_reason: cleanReason,
                                    blocked_at: now,
                                    blocked_by: blockedBy || 'Admin',
                                    password_hash: 'none'
                                }]);
                        } else {
                            await supabase
                                .from('users')
                                .update({
                                    account_status: 'BLOCKED',
                                    block_reason: cleanReason,
                                    blocked_at: now,
                                    blocked_by: blockedBy || 'Admin'
                                })
                                .eq('id', userId);
                        }

                        await supabase
                            .from('blacklisted_users')
                            .upsert([record]);
                    } catch (e) {
                        console.warn('[Blacklist blockUser DB warning]:', e.message);
                    }
                }

                if (userId) {
                    cache.delete(`user:id:${userId}`);
                    cache.clearByPrefix('user:');
                }

                return {
                    id: record.id,
                    user_id: userId,
                    reason: cleanReason,
                    status: 'BLOCKED',
                    blocked_by: blockedBy || 'Admin',
                    blocked_at: now,
                    notes: cleanNotes
                };
            },

            async blacklistUser(userId, reason = 'Fake Orders', adminId = 'Admin') {
                return this.blockUser({ userId, reason, blockedBy: adminId });
            },

            async unblockUser({ userId, unblockedBy = 'Admin' }) {
                if (!userId) throw new Error('userId is required');

                this._memoryBlacklist.delete(userId);
                const now = new Date().toISOString();
                const supabase = getSupabaseClient();

                if (supabase) {
                    try {
                        await supabase
                            .from('blacklisted_users')
                            .update({
                                status: 'RESOLVED',
                                unblocked_by: unblockedBy || 'Admin',
                                unblocked_at: now,
                                updated_at: now
                            })
                            .eq('user_id', userId);
                    } catch (e) {
                        console.warn('[Blacklist unblockUser DB warning]:', e.message);
                    }

                    try {
                        await supabase
                            .from('users')
                            .update({
                                account_status: 'ACTIVE',
                                block_reason: null,
                                blocked_at: null,
                                blocked_by: null
                            })
                            .eq('id', userId);
                    } catch (e) {
                        console.warn('[Blacklist unblockUser user-update warning]:', e.message);
                    }
                }

                if (userId) {
                    cache.delete(`user:id:${userId}`);
                    cache.clearByPrefix('user:');
                }

                return { success: true, userId, unblockedBy: unblockedBy || 'Admin' };
            },

            async unblacklistUser(userId) {
                return this.unblockUser({ userId });
            },

            async getAll() {
                const supabase = getSupabaseClient();
                if (!supabase) return [];

                const recordsMap = new Map();

                // 1. Fetch from blacklisted_users table with joined users relation
                try {
                    const { data, error } = await supabase
                        .from('blacklisted_users')
                        .select('*, users(id, name, email, phone)')
                        .order('created_at', { ascending: false });

                    if (!error && Array.isArray(data)) {
                        data.forEach(b => {
                            const u = b.users || {};
                            const item = {
                                id: b.id || `bl_${b.user_id}`,
                                user_id: b.user_id,
                                customer_name: u.name || 'Student',
                                customer_email: u.email || '',
                                customer_phone: u.phone || '',
                                reason: b.reason || 'Fake Orders',
                                status: b.status || 'BLOCKED',
                                blocked_by: b.blocked_by || 'Admin',
                                blocked_at: b.blocked_at || b.created_at || new Date().toISOString(),
                                unblocked_by: b.unblocked_by || null,
                                unblocked_at: b.unblocked_at || null,
                                notes: b.notes || '',
                                created_at: b.created_at,
                                // Aliases for compatibility
                                name: u.name || 'Student',
                                email: u.email || '',
                                phone: u.phone || ''
                            };
                            recordsMap.set(b.user_id, item);
                        });
                    }
                } catch (e) {
                    console.warn('[Blacklist getAll join query warning]:', e.message);
                }

                // 2. Also ensure any users with account_status = 'BLOCKED' in users table are included
                try {
                    const { data: blockedUsers } = await supabase
                        .from('users')
                        .select('id, name, email, phone, account_status, block_reason, blocked_at, blocked_by, created_at')
                        .eq('account_status', 'BLOCKED');

                    if (Array.isArray(blockedUsers)) {
                        blockedUsers.forEach(u => {
                            if (!recordsMap.has(u.id)) {
                                recordsMap.set(u.id, {
                                    id: `bl_${u.id}`,
                                    user_id: u.id,
                                    customer_name: u.name || 'Student',
                                    customer_email: u.email || '',
                                    customer_phone: u.phone || '',
                                    reason: u.block_reason || 'Fake Orders',
                                    status: 'BLOCKED',
                                    blocked_by: u.blocked_by || 'Admin',
                                    blocked_at: u.blocked_at || u.created_at || new Date().toISOString(),
                                    unblocked_by: null,
                                    unblocked_at: null,
                                    notes: '',
                                    created_at: u.created_at,
                                    name: u.name || 'Student',
                                    email: u.email || '',
                                    phone: u.phone || ''
                                });
                            }
                        });
                    }
                } catch (e) {
                    console.warn('[Blacklist getAll fallback warning]:', e.message);
                }

                // 3. Merge any in-memory active blocked records
                this._memoryBlacklist.forEach((rec, uId) => {
                    if (rec && (rec.status === 'BLOCKED' || rec.isBlacklisted) && !recordsMap.has(uId)) {
                        recordsMap.set(uId, {
                            id: `bl_${uId}`,
                            user_id: uId,
                            customer_name: rec.record?.customer_name || rec.record?.name || 'Student',
                            customer_email: rec.record?.customer_email || rec.record?.email || '',
                            customer_phone: rec.record?.customer_phone || rec.record?.phone || '',
                            reason: rec.reason || 'Fake Orders',
                            status: 'BLOCKED',
                            blocked_by: rec.blocked_by || 'Admin',
                            blocked_at: rec.blocked_at || new Date().toISOString(),
                            unblocked_by: null,
                            unblocked_at: null,
                            notes: rec.notes || '',
                            created_at: rec.blocked_at || new Date().toISOString(),
                            name: rec.record?.customer_name || rec.record?.name || 'Student',
                            email: rec.record?.customer_email || rec.record?.email || '',
                            phone: rec.record?.customer_phone || rec.record?.phone || ''
                        });
                    }
                });

                const list = Array.from(recordsMap.values());
                // Sort by blocked_at descending
                list.sort((a, b) => new Date(b.blocked_at || b.created_at || 0) - new Date(a.blocked_at || a.created_at || 0));
                return list;
            },

            async getAllBlacklisted() {
                return this.getAll();
            }
        },

        // ==========================================
        // AUDIT LOGS
        // ==========================================
        audit: {
            _memoryLogs: [],

            async logAction({ adminId, targetUserId = null, action, reason = null, metadata = {} }) {
                const id = `audit_${uuidv4().slice(0, 8)}`;
                const payload = {
                    id,
                    admin_id: adminId || 'admin',
                    target_user_id: targetUserId,
                    action,
                    reason,
                    metadata: metadata ? (typeof metadata === 'object' ? metadata : { note: metadata }) : {},
                    created_at: new Date().toISOString()
                };

                this._memoryLogs.unshift(payload);
                if (this._memoryLogs.length > 200) this._memoryLogs.pop();

                const supabase = getSupabaseClient();
                if (supabase) {
                    try {
                        await supabase.from('audit_logs').insert([payload]);
                    } catch (e) {
                        console.warn('[Audit Log Insert Warning]:', e.message);
                    }
                }

                return payload;
            },

            async getLogs(limit = 50) {
                const supabase = getSupabaseClient();
                if (supabase) {
                    try {
                        const { data, error } = await supabase
                            .from('audit_logs')
                            .select('*')
                            .order('created_at', { ascending: false })
                            .limit(limit);

                        if (!error && data && data.length > 0) return data;
                    } catch (e) {
                        console.warn('[Audit Log Fetch Warning]:', e.message);
                    }
                }

                return this._memoryLogs.slice(0, limit);
            }
        },

        // ==========================================
        // STAFF & MULTI-LEVEL ADMIN MANAGEMENT
        // ==========================================
        staff: {
            async getAllStaff() {
                const supabase = getSupabaseClient();
                if (!supabase) return [];

                const { data: admins, error } = await supabase
                    .from('users')
                    .select('id, name, email, phone, role, roles, assigned_hostels, is_owner, dob, account_status, created_at')
                    .or('role.eq.admin,role.eq.owner')
                    .order('created_at', { ascending: true });

                if (error || !admins) return [];

                let hostels = [];
                try {
                    hostels = await supabaseDb.hostels.getAll({ includeInactive: true });
                } catch (hErr) { }

                return admins.map(a => {
                    let roles = [];
                    let lastLogin = null;
                    let assignedHostelId = null;
                    let assignedHostels = [];

                    let permissions = {};
                    if (a.dob && typeof a.dob === 'string' && a.dob.startsWith('{')) {
                        try {
                            const meta = JSON.parse(a.dob);
                            if (Array.isArray(meta.roles)) roles = meta.roles;
                            if (meta.assigned_hostel_id) assignedHostelId = meta.assigned_hostel_id;
                            if (Array.isArray(meta.assigned_hostels)) {
                                assignedHostels = meta.assigned_hostels.map(h => String(h).trim().toUpperCase()).filter(Boolean);
                            }
                            if (meta.permissions && typeof meta.permissions === 'object') permissions = meta.permissions;
                            lastLogin = meta.last_login || null;
                        } catch (e) { }
                    }

                    if (Array.isArray(a.roles) && a.roles.length > 0) {
                        roles = Array.from(new Set([...roles, ...a.roles].map(r => String(r || '').trim().toLowerCase()).filter(Boolean)));
                    } else {
                        roles = Array.from(new Set(roles.map(r => String(r || '').trim().toLowerCase()).filter(Boolean)));
                    }
                    if (Array.isArray(a.assigned_hostels) && a.assigned_hostels.length > 0) {
                        for (const h of a.assigned_hostels) {
                            const normH = String(h || '').trim().toUpperCase();
                            if (normH && !assignedHostels.includes(normH)) assignedHostels.push(normH);
                        }
                    }

                    const isOwner = Boolean(a.is_owner) || a.role === 'owner' || (Array.isArray(roles) && roles.includes('owner'));

                    if (hostels.length > 0) {
                        const managedHostels = hostels.filter(h => h.manager_user_id === a.id).map(h => h.id);
                        managedHostels.forEach(hId => {
                            if (!assignedHostels.includes(hId)) assignedHostels.push(hId);
                        });
                    }
                    if (assignedHostelId && !assignedHostels.includes(assignedHostelId)) {
                        assignedHostels.unshift(assignedHostelId);
                    }
                    if (!assignedHostelId && assignedHostels.length > 0) {
                        assignedHostelId = assignedHostels[0];
                    }

                    if (isOwner) {
                        if (!roles.includes('owner')) roles.unshift('owner');
                        assignedHostelId = null;
                        assignedHostels = [];
                    } else if (roles.length === 0) {
                        roles = ['store_manager'];
                    }

                    return {
                        id: a.id,
                        name: a.name || 'Staff Member',
                        email: a.email,
                        phone: a.phone || '',
                        roles,
                        permissions,
                        is_owner: isOwner,
                        assigned_hostel_id: isOwner ? null : (assignedHostelId || null),
                        assigned_hostels: isOwner ? [] : assignedHostels,
                        account_status: a.account_status || 'ACTIVE',
                        last_login: lastLogin,
                        created_at: a.created_at
                    };
                });
            },

            async createStaff({ name, email, phone, password, roles, assigned_hostel_id, assigned_hostels, permissions }) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');

                const cleanEmail = email.trim().toLowerCase();
                const cleanPhone = phone ? phone.trim() : null;
                const assignedRoles = Array.isArray(roles) && roles.length > 0 ? roles : ['store_manager'];

                let cleanHostels = [];
                if (Array.isArray(assigned_hostels)) {
                    cleanHostels = assigned_hostels.map(h => String(h).trim().toUpperCase()).filter(h => h && h !== 'ALL');
                } else if (typeof assigned_hostels === 'string') {
                    cleanHostels = assigned_hostels.split(',').map(h => h.trim().toUpperCase()).filter(h => h && h !== 'ALL');
                }
                let cleanHostel = (assigned_hostel_id && assigned_hostel_id !== 'ALL') ? assigned_hostel_id.trim().toUpperCase() : null;
                if (cleanHostel && !cleanHostels.includes(cleanHostel)) {
                    cleanHostels.unshift(cleanHostel);
                }
                if (!cleanHostel && cleanHostels.length > 0) {
                    cleanHostel = cleanHostels[0];
                }

                const dobMeta = JSON.stringify({
                    roles: assignedRoles,
                    assigned_hostel_id: cleanHostel,
                    assigned_hostels: cleanHostels,
                    permissions: permissions || {},
                    last_login: null
                });

                // 1. Check if a user with this email OR phone already exists in PostgreSQL
                let existingUser = null;
                const { data: byEmail } = await supabase.from('users').select('*').eq('email', cleanEmail).maybeSingle();
                if (byEmail) {
                    existingUser = byEmail;
                } else if (cleanPhone) {
                    const { data: byPhone } = await supabase.from('users').select('*').eq('phone', cleanPhone).maybeSingle();
                    if (byPhone) {
                        existingUser = byPhone;
                    }
                }

                if (existingUser) {
                    // Protect primary owner account
                    let existingMeta = {};
                    try { existingMeta = JSON.parse(existingUser.dob || '{}'); } catch (e) { }
                    const existingIsOwner = existingUser.role === 'owner' || (Array.isArray(existingMeta.roles) && existingMeta.roles.includes('owner'));
                    if (existingIsOwner) {
                        throw new Error('Owner account credentials cannot be overwritten via staff creation.');
                    }

                    // Seamlessly promote student to admin or update existing staff permissions
                    const { hashPassword } = require('../services/securityService');
                    const updatePayload = {
                        name: name.trim(),
                        email: cleanEmail,
                        phone: cleanPhone,
                        password_hash: hashPassword(password),
                        role: 'admin',
                        dob: dobMeta,
                        account_status: 'ACTIVE'
                    };

                    const { data, error } = await supabase
                        .from('users')
                        .update(updatePayload)
                        .eq('id', existingUser.id)
                        .select()
                        .single();

                    if (error) throw new Error(`Staff profile promotion failed: ${error.message}`);

                    if (cleanHostels.length > 0 && assignedRoles.includes('store_manager')) {
                        for (const hId of cleanHostels) {
                            try { await supabaseDb.hostels.assignManager(hId, data.id); } catch (e) { }
                        }
                    }

                    return {
                        id: data.id,
                        name: data.name,
                        email: data.email,
                        phone: data.phone,
                        roles: assignedRoles,
                        assigned_hostel_id: cleanHostel,
                        assigned_hostels: cleanHostels,
                        account_status: data.account_status,
                        created_at: data.created_at
                    };
                }

                // 2. Fresh new administrator record
                const { hashPassword } = require('../services/securityService');
                const staffId = `admin_${uuidv4().replace(/-/g, '').slice(0, 10)}`;
                const record = {
                    id: staffId,
                    name: name.trim(),
                    email: cleanEmail,
                    phone: cleanPhone,
                    password_hash: hashPassword(password),
                    role: 'admin',
                    dob: dobMeta,
                    account_status: 'ACTIVE'
                };

                const { data, error } = await supabase
                    .from('users')
                    .insert([record])
                    .select()
                    .single();

                if (error) throw new Error(`Staff creation failed: ${error.message}`);
                if (data?.id) cache.delete(`user:id:${data.id}`);
                cache.clearByPrefix('staff:');

                if (cleanHostels.length > 0 && assignedRoles.includes('store_manager')) {
                    for (const hId of cleanHostels) {
                        try { await supabaseDb.hostels.assignManager(hId, data.id); } catch (e) { }
                    }
                }

                return {
                    id: data.id,
                    name: data.name,
                    email: data.email,
                    phone: data.phone,
                    roles: assignedRoles,
                    assigned_hostel_id: cleanHostel,
                    assigned_hostels: cleanHostels,
                    account_status: data.account_status,
                    created_at: data.created_at
                };
            },

            async updateStaff(id, updates) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');

                const { data: current, error: fetchErr } = await supabase
                    .from('users')
                    .select('*')
                    .eq('id', id)
                    .single();

                if (fetchErr || !current) throw new Error('Staff member not found');

                let curMeta = {};
                try { curMeta = JSON.parse(current.dob || '{}'); } catch (e) { }
                const isOwner = current.role === 'owner' || (Array.isArray(curMeta.roles) && curMeta.roles.includes('owner'));
                const payload = {};

                if (updates.name) payload.name = updates.name.trim();
                if (updates.phone !== undefined) payload.phone = updates.phone ? updates.phone.trim() : null;
                if (updates.password) {
                    const { hashPassword } = require('../services/securityService');
                    payload.password_hash = hashPassword(updates.password);
                }
                if (updates.account_status && !isOwner) payload.account_status = updates.account_status;

                let finalHostel = null;
                let finalHostels = [];
                const hasHostelUpdate = updates.assigned_hostels !== undefined || updates.assigned_hostel_id !== undefined;
                if ((updates.roles && Array.isArray(updates.roles)) || hasHostelUpdate || updates.permissions !== undefined) {
                    let currentMeta = {};
                    if (current.dob && current.dob.startsWith('{')) {
                        try { currentMeta = JSON.parse(current.dob); } catch (e) { }
                    } else if (current.dob) {
                        currentMeta.address = current.dob;
                    }
                    const newRoles = updates.roles && Array.isArray(updates.roles) ? [...updates.roles] : (currentMeta.roles || []);
                    if (isOwner && !newRoles.includes('owner')) newRoles.unshift('owner');

                    finalHostel = currentMeta.assigned_hostel_id || null;
                    finalHostels = Array.isArray(currentMeta.assigned_hostels) ? [...currentMeta.assigned_hostels] : (finalHostel ? [finalHostel] : []);

                    if (updates.assigned_hostels !== undefined) {
                        if (Array.isArray(updates.assigned_hostels)) {
                            finalHostels = updates.assigned_hostels.map(h => String(h).trim().toUpperCase()).filter(h => h && h !== 'ALL');
                        } else if (typeof updates.assigned_hostels === 'string') {
                            finalHostels = updates.assigned_hostels.split(',').map(h => h.trim().toUpperCase()).filter(h => h && h !== 'ALL');
                        }
                        finalHostel = finalHostels[0] || null;
                    } else if (updates.assigned_hostel_id !== undefined) {
                        finalHostel = (updates.assigned_hostel_id && updates.assigned_hostel_id !== 'ALL') ? updates.assigned_hostel_id.trim().toUpperCase() : null;
                        if (finalHostel) {
                            finalHostels = [finalHostel];
                        } else {
                            finalHostels = [];
                        }
                    }

                    const updatedPermissions = updates.permissions !== undefined ? updates.permissions : (currentMeta.permissions || {});
                    payload.dob = JSON.stringify({
                        ...currentMeta,
                        roles: newRoles,
                        assigned_hostel_id: isOwner ? null : finalHostel,
                        assigned_hostels: isOwner ? [] : finalHostels,
                        permissions: updatedPermissions
                    });

                    if (newRoles.includes('store_manager') && finalHostels.length > 0) {
                        for (const hId of finalHostels) {
                            try { await supabaseDb.hostels.assignManager(hId, id); } catch (e) { }
                        }
                    }

                    // If user was removed as store manager or unassigned from specific hostels, clean old manager assignments
                    try {
                        const allHostels = await supabaseDb.hostels.getAll({ includeInactive: true });
                        for (const h of (allHostels || [])) {
                            if (h.manager_user_id === id && (!newRoles.includes('store_manager') || !finalHostels.includes(h.id))) {
                                await supabaseDb.hostels.removeManager(h.id);
                            }
                        }
                    } catch (e) { }
                }

                const { data, error } = await supabase
                    .from('users')
                    .update(payload)
                    .eq('id', id)
                    .select()
                    .single();

                if (error) throw new Error(`Staff update failed: ${error.message}`);
                if (id) {
                    cache.delete(`user:id:${id}`);
                    try {
                        const { staffUserCache } = require('../middleware/adminAuth');
                        if (staffUserCache) staffUserCache.delete(id);
                    } catch (e) { }
                }
                cache.clearByPrefix('staff:');

                let roles = [];
                let assignedHostelId = null;
                let assignedHostels = [];
                if (data.dob && data.dob.startsWith('{')) {
                    try {
                        const parsed = JSON.parse(data.dob);
                        roles = parsed.roles || [];
                        assignedHostelId = parsed.assigned_hostel_id || null;
                        if (Array.isArray(parsed.assigned_hostels)) {
                            assignedHostels = parsed.assigned_hostels;
                        }
                    } catch (e) { }
                }
                if (!assignedHostelId && assignedHostels.length > 0) {
                    assignedHostelId = assignedHostels[0];
                }
                if (isOwner && !roles.includes('owner')) {
                    roles.unshift('owner');
                }

                return {
                    id: data.id,
                    name: data.name,
                    email: data.email,
                    phone: data.phone,
                    account_status: data.account_status,
                    roles,
                    assigned_hostel_id: isOwner ? null : assignedHostelId,
                    assigned_hostels: isOwner ? [] : assignedHostels,
                    is_owner: isOwner
                };
            },

            async deleteStaff(id) {
                const supabase = getSupabaseClient();
                if (!supabase) throw new Error('Database client unavailable');

                const { data: targetUser } = await supabase.from('users').select('id, role, dob').eq('id', id).maybeSingle();
                if (targetUser) {
                    let tMeta = {};
                    try { tMeta = JSON.parse(targetUser.dob || '{}'); } catch (e) { }
                    if (targetUser.role === 'owner' || (Array.isArray(tMeta.roles) && tMeta.roles.includes('owner'))) {
                        throw new Error('Owner account cannot be deleted or deactivated.');
                    }
                }

                const { error } = await supabase
                    .from('users')
                    .delete()
                    .eq('id', id);

                if (error) throw new Error(`Staff deletion failed: ${error.message}`);
                if (id) cache.delete(`user:id:${id}`);
                cache.clearByPrefix('staff:');
                return { success: true };
            },

            async recordAdminLogin(id) {
                const supabase = getSupabaseClient();
                if (!supabase || !id) return;
                try {
                    const { data: u } = await supabase.from('users').select('dob, role').eq('id', id).single();
                    let meta = {};
                    if (u?.dob && u.dob.startsWith('{')) {
                        try { meta = JSON.parse(u.dob); } catch (e) { }
                    } else if (u?.dob) {
                        meta.address = u.dob;
                    }
                    meta.last_login = new Date().toISOString();
                    await supabase.from('users').update({ dob: JSON.stringify(meta) }).eq('id', id);
                } catch (e) { }
            }
        }
    };

    if(typeof cache.on === 'function') {
        cache.on('invalidateProducts', () => {
            if (supabaseDb.inventory && supabaseDb.inventory._memoryHostelInventory) {
                supabaseDb.inventory._memoryHostelInventory.clear();
            }
        });
}

module.exports = supabaseDb;
