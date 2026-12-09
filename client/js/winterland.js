/**
 * LPUQuick Winterland — Isolated Seasonal Theme Controller
 * Purely visual seasonal layer. Zero impact on APIs, cart, checkout, auth, or routes.
 * Disable by setting window.LPUQUICK_SEASONAL_THEME.winterland = false
 * or localStorage.setItem('lpuquick_winterland', 'false').
 */
(function (global) {
    'use strict';

    const DEFAULT_CONFIG = {
        winterland: true,
        snowfall: true,
        snowCapLogo: true,
        tagline: 'Cold Nights. Hot Bites. Quick Delivery.'
    };

    const existingCfg = (global.LPUQUICK_SEASONAL_THEME && typeof global.LPUQUICK_SEASONAL_THEME === 'object')
        ? global.LPUQUICK_SEASONAL_THEME
        : {};

    global.LPUQUICK_SEASONAL_THEME = Object.assign({}, DEFAULT_CONFIG, existingCfg);

    function readWinterlandOverride() {
        try {
            if (typeof location !== 'undefined' && location.search) {
                const params = new URLSearchParams(location.search);
                const qp = params.get('winterland');
                if (qp === '0' || qp === 'false') {
                    localStorage.setItem('lpuquick_winterland', 'false');
                    return false;
                }
                if (qp === '1' || qp === 'true') {
                    localStorage.removeItem('lpuquick_winterland');
                    return true;
                }
            }
            const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('lpuquick_winterland') : null;
            if (stored === 'false' || stored === '0') return false;
        } catch (e) { }
        return true;
    }

    global.isWinterlandThemeActive = function isWinterlandThemeActive() {
        const cfg = global.LPUQUICK_SEASONAL_THEME || DEFAULT_CONFIG;
        if (cfg.winterland === false) return false;
        return readWinterlandOverride();
    };

    global.applyWinterlandRootState = function applyWinterlandRootState() {
        if (typeof document === 'undefined' || !document.documentElement) return false;
        const active = global.isWinterlandThemeActive();
        document.documentElement.classList.toggle('theme-winterland', active);
        if (document.body) {
            document.body.classList.toggle('theme-winterland', active);
        }
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) {
            metaTheme.setAttribute('content', active ? '#071b40' : '#064e3b');
        }
        return active;
    };

    // Convenient non-destructive toggle helper for instant preview or rollback
    global.setWinterlandThemeEnabled = function setWinterlandThemeEnabled(enabled) {
        const next = Boolean(enabled);
        global.LPUQUICK_SEASONAL_THEME.winterland = next;
        try {
            if (next) {
                localStorage.removeItem('lpuquick_winterland');
            } else {
                localStorage.setItem('lpuquick_winterland', 'false');
            }
        } catch (e) { }
        global.applyWinterlandRootState();
        if (typeof global.router === 'function') {
            global.router();
        }
        return next;
    };

    // Crisp Santa / Snow Cap SVG badge overlaid lightly on the existing LPUQuick logo
    global.getWinterlandLogoCapSvg = function getWinterlandLogoCapSvg(sizeClass = 'w-6 h-5') {
        if (!global.isWinterlandThemeActive() || !global.LPUQUICK_SEASONAL_THEME.snowCapLogo) return '';
        return `
        <svg viewBox="0 0 38 30" class="wl-santa-hat ${sizeClass} pointer-events-none select-none" aria-hidden="true">
            <path d="M5 20 C9 7, 20 3, 32 9 C29 13, 24 16, 23 20 Z" fill="#dc2626"/>
            <path d="M8 18 C11 9, 20 6, 30 10 C24 10, 16 13, 12 18 Z" fill="#ef4444"/>
            <path d="M12 11 C17 7, 23 7, 28 10" stroke="#fca5a5" stroke-width="1.2" fill="none" opacity="0.7"/>
            <rect x="3" y="18" width="22" height="6" rx="3" fill="#ffffff"/>
            <rect x="4" y="21" width="20" height="2" rx="1" fill="#dbeafe"/>
            <circle cx="32.5" cy="10" r="3.8" fill="#ffffff"/>
            <circle cx="32.5" cy="10" r="3.8" fill="#bae6fd" opacity="0.25"/>
        </svg>`;
    };

    function getLiveWinterlandCheckoutFee() {
        try {
            const live = global.latestCheckoutSettings;
            if (live && live.handling_fee !== undefined && live.handling_fee !== null) {
                return Number(live.handling_fee);
            }
            const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('lpuquick_checkout_settings') : null;
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.handling_fee !== undefined && parsed.handling_fee !== null) {
                    return Number(parsed.handling_fee);
                }
            }
        } catch (e) { }
        return 3;
    }

    // Reference-Matched Winterland Banner (Dedicated Mobile Portrait + Desktop Widescreen Alpine Scenes)
    global.renderWinterlandHeroHTML = function renderWinterlandHeroHTML(addressText, opts = {}) {
        const escapeHtml = typeof global.escapeClientHtml === 'function'
            ? global.escapeClientHtml
            : (v) => String(v || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const safeAddr = escapeHtml(addressText || 'Campus');
        const tagline = escapeHtml(global.LPUQUICK_SEASONAL_THEME?.tagline || DEFAULT_CONFIG.tagline);
        const rawDelivery = opts.deliveryTime || '3 mins';
        const deliveryDisplay = escapeHtml(rawDelivery);
        const feeVal = opts.handlingFee !== undefined && opts.handlingFee !== null ? Number(opts.handlingFee) : getLiveWinterlandCheckoutFee();

        return `
        <section class="w-full" id="winterland-grand-hero-section">
            <div id="winterland-grand-hero-banner" class="winterland-grand-banner relative w-full overflow-hidden rounded-b-[28px] md:rounded-3xl md:p-8 select-none shadow-2xl">
                <!-- Reference-Matched Scenic Backdrops (Mobile Portrait & Desktop Widescreen) -->
                <img src="/img/wl-hero-mobile.jpg?v=20261209_wl12" alt="" aria-hidden="true" loading="eager" decoding="async" class="winterland-scene-img md:hidden absolute inset-0 w-full h-full object-cover object-bottom pointer-events-none select-none">
                <img src="/img/wl-hero-desktop.jpg" alt="" aria-hidden="true" loading="eager" decoding="async" class="winterland-scene-img hidden md:block absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none">
                <!-- Night-Sky Contrast Vignette & Icy Bottom Blend (Preserves Snowman, Cabin & Food Clarity) -->
                <div class="winterland-hero-scrim absolute inset-0 pointer-events-none" aria-hidden="true"></div>

                <!-- Hero Falling Snow Particles -->
                <div class="winterland-hero-snow pointer-events-none select-none" aria-hidden="true">
                    <span class="wl-hflake wl-hf1"></span>
                    <span class="wl-hflake wl-hf2">❄</span>
                    <span class="wl-hflake wl-hf3"></span>
                    <span class="wl-hflake wl-hf4">❄</span>
                    <span class="wl-hflake wl-hf5"></span>
                    <span class="wl-hflake wl-hf6"></span>
                    <span class="wl-hflake wl-hf7">❄</span>
                    <span class="wl-hflake wl-hf8"></span>
                    <span class="wl-hflake wl-hf9"></span>
                    <span class="wl-hflake wl-hf10">❄</span>
                    <span class="wl-hflake wl-hf11"></span>
                    <span class="wl-hflake wl-hf12"></span>
                    <span class="wl-hflake wl-hf13">❄</span>
                    <span class="wl-hflake wl-hf14"></span>
                    <span class="wl-hflake wl-hf15"></span>
                    <span class="wl-hflake wl-hf16">❄</span>
                    <span class="wl-hflake wl-hf17"></span>
                    <span class="wl-hflake wl-hf18"></span>
                    <span class="wl-hflake wl-hf19">❄</span>
                    <span class="wl-hflake wl-hf20"></span>
                </div>

                <!-- Hero Lockup: Centered Upper Starry Sky Over Mountains & Snowman on Mobile + 3-Metric Bar on Desktop -->
                <div class="wl-hero-lockup relative z-10 max-w-2xl md:mx-auto flex flex-col items-center text-center justify-center px-5 pt-[68px] pb-[130px] md:px-0 md:py-3 space-y-1 md:space-y-2">
                    <div class="winterland-title-lockup leading-none">
                        <span class="block text-[20px] sm:text-3xl md:text-4xl font-black italic md:not-italic tracking-tight text-white drop-shadow-[0_2px_12px_rgba(2,132,199,0.9)]">
                            LPUQuick
                        </span>
                        <h1 class="winterland-script-title text-[2.05rem] sm:text-5xl md:text-[3.85rem] font-bold leading-[1.0] mt-0.5 flex items-center justify-center gap-1.5 sm:gap-2">
                            <span>Winterland</span>
                            <span style="-webkit-text-fill-color: #e0f2fe;" class="text-sky-200 not-italic text-xl sm:text-4xl font-normal">❄️</span>
                        </h1>
                    </div>

                    <p class="text-[11px] sm:text-base font-bold text-white/95 drop-shadow-[0_2px_10px_rgba(4,16,40,0.95)] tracking-wide leading-tight">
                        ${tagline} <span style="-webkit-text-fill-color: #e0f2fe;" class="text-sky-200">❄️</span>
                    </p>

                    <!-- Desktop 3-Metric Translucent Frosted Pill (Connected to Live System Data) -->
                    <div class="winterland-hero-metrics hidden md:inline-flex items-center flex-nowrap justify-center gap-4 px-5 py-2 rounded-2xl bg-sky-950/65 border border-sky-100/45 backdrop-blur-md shadow-xl text-left mt-1">
                        <div class="flex items-center gap-2">
                            <span class="material-symbols-outlined text-lg text-sky-200">two_wheeler</span>
                            <div class="leading-tight">
                                <span class="block text-[10px] font-bold text-sky-200/90 uppercase tracking-wider">Delivery</span>
                                <span id="wl-hero-delivery" class="block text-xs font-black text-white">${deliveryDisplay}</span>
                            </div>
                        </div>
                        <span class="h-5 w-px bg-sky-200/35" aria-hidden="true"></span>
                        <div class="flex items-center gap-2">
                            <span class="material-symbols-outlined text-lg text-sky-200">shopping_bag</span>
                            <div class="leading-tight">
                                <span class="block text-[10px] font-bold text-sky-200/90 uppercase tracking-wider">Takeaway</span>
                                <span class="block text-xs font-black text-white">Available</span>
                            </div>
                        </div>
                        <span class="h-5 w-px bg-sky-200/35" aria-hidden="true"></span>
                        <div class="flex items-center gap-2">
                            <span class="w-6 h-6 rounded-full border border-sky-200/60 flex items-center justify-center text-[11px] font-black text-sky-100 shrink-0">₹</span>
                            <div class="leading-tight">
                                <span id="wl-hero-handling-fee" class="block text-xs font-black text-white">₹${feeVal}</span>
                                <span class="block text-[10px] font-bold text-sky-200/90">Handling Fee</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>`;
    };

    // Bottom Promo Banner matching "Explore Winter Favourites ❄️ [Order Now ->]"
    global.renderWinterlandExploreBannerHTML = function renderWinterlandExploreBannerHTML() {
        return `
        <section id="winterland-explore-section" class="w-full pt-1">
            <div class="winterland-explore-banner relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:px-8 flex items-center justify-between gap-4 shadow-2xl">
                <img src="/img/wl-explore-bg.jpg" alt="" aria-hidden="true" loading="lazy" decoding="async" class="winterland-explore-img absolute inset-0 w-full h-full object-cover object-right pointer-events-none select-none">
                <div class="winterland-explore-scrim absolute inset-0 pointer-events-none" aria-hidden="true"></div>

                <div class="relative z-10 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                    <div>
                        <h2 class="winterland-explore-title text-lg sm:text-2xl md:text-3xl font-bold text-white tracking-tight flex items-center gap-2">
                            <span>Explore Winter Favourites</span>
                            <span class="text-sky-200 not-italic text-base sm:text-2xl">❄️</span>
                        </h2>
                        <p class="text-[11px] sm:text-xs text-sky-100/90 font-medium mt-0.5 drop-shadow-[0_1px_6px_rgba(4,16,40,0.9)]">Browse hot cooked meals, midnight munchies &amp; chilled drinks</p>
                    </div>
                    <button type="button" onclick="document.getElementById('shop-catalog-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })" class="w-fit inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white text-sky-900 font-black text-xs sm:text-sm shadow-xl hover:bg-sky-50 hover:scale-105 active:scale-95 transition-all cursor-pointer">
                        <span>Order Now</span>
                        <span class="material-symbols-outlined text-base">arrow_forward</span>
                    </button>
                </div>
            </div>
        </section>`;
    };

    // Apply immediately before paint so zero FOUC
    global.applyWinterlandRootState();
})(typeof window !== 'undefined' ? window : globalThis);
