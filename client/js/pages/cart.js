// Cart Page — Complete Ground-Up Refreshing Redesign (Split-View Liquid Glass & Claymorphic Cart)
window.pages = window.pages || {};
window.pageInits = window.pageInits || {};

function isQuickInstantFoodProduct(p) {
    if (!p) return false;
    const cat = (p.category || p.product_category || '').trim().toLowerCase();
    const sub = (p.subcategory || p.product_subcategory || '').trim().toLowerCase();
    const name = (p.name || p.product_name || '').toLowerCase();

    // STRICT EXCLUSIONS: Packaged dark store goods are NEVER kitchen food orders
    if (cat === 'snacks & beverages' || cat === 'grocery' || cat.includes('snacks & munchies') || cat.includes('instant snacks')) {
        return false;
    }
    if (/bhelpuri|namkeen|bhujia|chips|wafer|biscuit|cookie|kurkure|crisp|sev|mixture|top ramen|yippee|cup noodles|crax|cadbury|kitkat|snickers|munch|parle|britannia|oreo|lays|lay's|bingo|haldiram|doritos/i.test(name)) {
        return false;
    }

    // Direct Category Match for Quick's Instant Food kitchen department
    if (cat === "quick's instant food" || cat === "quicks instant food") return true;
    if (cat === 'instant food' && cat !== 'snacks & beverages' && cat !== 'grocery') return true;
    if (sub === "quick's instant food" || sub === "quicks instant food" || sub === 'kitchen food') return true;

    // Freshly cooked kitchen food explicitly under food categories
    if (cat.includes('food') && !cat.includes('snacks') && !cat.includes('grocery')) {
        if (/fresh|cooked|prepared|hot meal|thali|paratha|sandwich|burger|pasta/i.test(name)) {
            return true;
        }
    }
    return false;
}

function checkCartHasFood(items) {
    if (!Array.isArray(items) || items.length === 0) return false;
    return items.some(item => {
        if (isQuickInstantFoodProduct(item)) return true;
        const cached = (typeof window !== 'undefined' && window.__cachedProducts) ? window.__cachedProducts.get(item.product_id || item.id) : null;
        if (cached && isQuickInstantFoodProduct(cached)) return true;
        return false;
    });
}


window.calculateCartCharges = calculateCartCharges;
function calculateCartCharges(cartSubtotal, settings, hasFoodOrder = false) {
    const s = settings || window.latestCheckoutSettings || {
        offers_enabled: true,
        offer_type: 'percentage',
        offer_value: 5,
        minimum_order_value: 350,
        maximum_discount: 50,
        free_delivery_enabled: true,
        free_delivery_threshold: 0,
        delivery_fee: 0,
        handling_fee: 3,
        handling_fee_enabled: true,
        min_cart_value: 35
    };

    const configuredMin = (s.min_cart_value !== undefined && s.min_cart_value !== null) ? Number(s.min_cart_value) : 35;
    const minCart = hasFoodOrder ? 0 : configuredMin;
    const isMinMet = hasFoodOrder ? (cartSubtotal > 0) : (cartSubtotal >= minCart);
    const minShortfall = hasFoodOrder ? 0 : Math.max(0, minCart - cartSubtotal);

    let isOfferActive = Boolean(s.offers_enabled);
    if (isOfferActive && (s.start_date || s.end_date)) {
        const now = Date.now();
        if (s.start_date && now < new Date(s.start_date).getTime()) isOfferActive = false;
        if (s.end_date && now > new Date(s.end_date).getTime()) isOfferActive = false;
    }

    const minOrderVal = Number(s.minimum_order_value) || 0;
    const meetsMinOrder = cartSubtotal >= minOrderVal;

    let discount = 0;
    let offerLabel = '';
    if (isOfferActive && meetsMinOrder && cartSubtotal > 0) {
        if (s.offer_type === 'percentage') {
            const raw = Math.round(cartSubtotal * (Number(s.offer_value || 0) / 100));
            const maxD = Number(s.maximum_discount) || 0;
            discount = maxD > 0 ? Math.min(raw, maxD) : raw;
            offerLabel = `${s.offer_value}% Bulk Offer`;
        } else if (s.offer_type === 'fixed') {
            discount = Math.min(cartSubtotal, Number(s.offer_value) || 0);
            offerLabel = `₹${s.offer_value} Flat Offer`;
        } else if (s.offer_type === 'free_delivery') {
            discount = 0;
            offerLabel = 'Free Delivery';
        }
    }

    const baseDelivery = Math.max(0, Number(s.delivery_fee) || 0);
    let delivery = 0;
    let isFreeDel = false;
    if (cartSubtotal > 0) {
        if (baseDelivery <= 0) {
            delivery = 0;
            isFreeDel = true;
        } else {
            const meetsFreeThreshold = s.free_delivery_enabled && cartSubtotal >= (Number(s.free_delivery_threshold) || 0);
            const meetsFreeOffer = isOfferActive && s.offer_type === 'free_delivery' && meetsMinOrder;
            if (meetsFreeThreshold || meetsFreeOffer) {
                delivery = 0;
                isFreeDel = true;
            } else {
                delivery = baseDelivery;
                isFreeDel = false;
            }
        }
    }

    const handling = (s.handling_fee_enabled !== false && cartSubtotal > 0) ? (Number(s.handling_fee) || 0) : 0;
    const total = Math.max(0, cartSubtotal - discount + delivery + handling);

    return {
        minCart,
        isMinMet,
        minShortfall,
        isOfferActive,
        minOrderVal,
        meetsMinOrder,
        discount,
        offerLabel: offerLabel || (s.offer_type === 'percentage' ? `${s.offer_value}% Bulk Offer` : (s.offer_type === 'fixed' ? `₹${s.offer_value} Flat Offer` : 'Special Offer')),
        baseDelivery,
        delivery,
        isFreeDel,
        handling,
        total
    };
}

window.pages.cart = async function () {
    let cartData;
    const userId = typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : (window.CURRENT_USER_ID || 'guest');
    const currentHostel = window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
    try {
        cartData = await window.api.getCart(userId, currentHostel);
    } catch (e) {
        cartData = { items: [], pricing: { subtotal: 0, delivery_fee: 0, platform_fee: 0, tax: 0, total: 0, free_delivery_remaining: 199 } };
    }

    const items = cartData.items || [];

    // Dynamic Settings from Owner/Admin (Instant 0ms with background revalidation)
    let checkoutSettings = window.latestCheckoutSettings;
    if (!checkoutSettings) {
        try {
            const stored = localStorage.getItem('lpuquick_checkout_settings');
            if (stored) checkoutSettings = JSON.parse(stored);
        } catch (e) { }
    }
    // Revalidate in background without blocking UI (deduplicated)
    ((window.api && typeof window.api.getCheckoutSettings === 'function')
        ? window.api.getCheckoutSettings(false)
        : fetch('/api/checkout/settings').then(r => r.json())
    ).then(res => {
        if (res && res.success && res.settings) {
            window.latestCheckoutSettings = res.settings;
            try { localStorage.setItem('lpuquick_checkout_settings', JSON.stringify(res.settings)); } catch (e) { }
        }
    }).catch(() => {});

    checkoutSettings = checkoutSettings || {
        offers_enabled: true,
        offer_type: 'percentage',
        offer_value: 5,
        minimum_order_value: 350,
        maximum_discount: 50,
        free_delivery_enabled: true,
        free_delivery_threshold: 0,
        delivery_fee: 0,
        handling_fee: 3,
        handling_fee_enabled: true,
        min_cart_value: 35
    };

        // Real-time synchronization with local cartState & cached products
    if (window.cartState && typeof window.cartState === 'object') {
        items.forEach(it => {
            if (it.product_id && window.cartState[it.product_id] && window.cartState[it.product_id].quantity !== undefined) {
                it.quantity = Number(window.cartState[it.product_id].quantity);
            }
        });
        // Add any optimistic items present in cartState but not yet in backend response
        Object.entries(window.cartState).forEach(([pid, cItem]) => {
            if (cItem && cItem.quantity > 0 && !items.some(it => it.product_id === pid)) {
                const cached = window.__cachedProducts?.get(pid);
                if (cached) {
                    items.push({
                        id: cItem.cart_id || `temp_${pid}`,
                        cart_id: cItem.cart_id || `temp_${pid}`,
                        product_id: pid,
                        quantity: cItem.quantity,
                        name: cached.name || 'Item',
                        price: Number(cached.price) || 0,
                        mrp: Number(cached.mrp) || Number(cached.price) || 0,
                        image_url: cached.image_url || '',
                        category: cached.category || '',
                        subcategory: cached.subcategory || '',
                        tags: cached.tags || '',
                        in_stock: Boolean(cached.in_stock && Number(cached.stock_left) > 0),
                        stock_left: cached.stock_left !== undefined ? Math.max(0, Number(cached.stock_left)) : 0,
                        unit: cached.unit || 'piece',
                        size: cached.size || ''
                    });
                }
            }
        });
    }

    // Accurate MRP, Subtotal & Quantity calculations
    const totalQuantity = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
    const hasFoodOrder = checkCartHasFood(items);
    const deliveryEtaText = hasFoodOrder ? '11 mins' : '5 mins';
    const deliveryEtaBadge = hasFoodOrder ? '11m Kitchen' : '5m Express';
    const totalMrp = items.reduce((sum, item) => sum + ((Number(item.mrp) || Number(item.price) || 0) * (Number(item.quantity) || 1)), 0);
    const subtotal = items.reduce((sum, item) => sum + ((Number(item.price) || 0) * (Number(item.quantity) || 1)), 0);
    const mrpDiscount = Math.max(0, totalMrp - subtotal);

    // Dynamic charges calculation
    const charges = calculateCartCharges(subtotal, checkoutSettings, hasFoodOrder);
    const exactTotal = charges.total;
    const totalSavings = mrpDiscount + charges.discount + (charges.isFreeDel ? (charges.baseDelivery > 0 ? charges.baseDelivery : 25) : 0);

    const itemCards = items.length === 0 ? `
        <div class="glass-panel card-pedestal rounded-3xl p-8 sm:p-14 text-center my-6 shadow-2xl border border-[var(--glass-border)]">
            <div class="w-20 h-20 rounded-3xl clay-card text-emerald-500 flex items-center justify-center mx-auto mb-4 shadow-xl relative overflow-hidden">
                <div class="absolute inset-0 bg-emerald-500/10 rounded-3xl animate-pulse pointer-events-none"></div>
                <span class="material-symbols-outlined text-4xl">shopping_bag</span>
            </div>
            <h3 class="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">Your Cart is Empty</h3>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 mb-6 max-w-sm mx-auto leading-relaxed">
                Add midnight snacks, cold energy drinks, magiee, or study supplies from ${_escCartHtml(window.currentAddress || (window.currentHostelId ? window.currentHostelId.replace('-', '') : 'Campus'))} Hub.
            </p>
            <a href="#/" class="clay-btn clay-btn-primary inline-flex items-center gap-2 px-7 py-3 rounded-2xl text-xs font-black shadow-xl tracking-wide uppercase">
                <span>Explore Store</span>
                <span class="material-symbols-outlined text-sm">arrow_forward</span>
            </a>
        </div>
    ` : items.map(item => {
        const itemMrp = Number(item.mrp) || Number(item.price) || 0;
        const itemPrice = Number(item.price) || 0;
        const hasItemDiscount = itemMrp > itemPrice;
        const discPercent = hasItemDiscount ? Math.round(((itemMrp - itemPrice) / itemMrp) * 100) : 0;
        const cachedProd = window.__cachedProducts?.get(item.product_id);

        // Authoritative Store Stock Determination
        let stockLeft = 0;
        if (item.stock_left !== undefined && item.stock_left !== null) {
            stockLeft = Math.max(0, Number(item.stock_left));
        } else if (cachedProd && cachedProd.stock_left !== undefined && cachedProd.stock_left !== null) {
            stockLeft = Math.max(0, Number(cachedProd.stock_left));
        }

        const isOutOfStock = (item.in_stock === false) || stockLeft <= 0;
        const isMaxStockReached = (Number(item.quantity) || 1) >= stockLeft && stockLeft > 0;

        return `
        <div class="glass-panel card-pedestal rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3.5 shadow-md mb-3 border border-[var(--glass-border)] cart-row transition-all hover:translate-y-[-1px] ${isOutOfStock ? 'border-rose-500/30 bg-rose-500/5' : ''}" data-cart-id="${item.cart_id}" data-product-id="${item.product_id}" data-price="${itemPrice}" data-mrp="${itemMrp}" data-stock-left="${stockLeft}" data-in-stock="${!isOutOfStock}">
            <div class="flex items-center gap-3.5 min-w-0">
                <div class="w-16 h-16 rounded-2xl bg-gradient-to-br from-white/90 to-slate-100/90 dark:from-slate-800/90 dark:to-slate-900/90 p-2 shrink-0 flex items-center justify-center border border-[var(--glass-border)] shadow-[inset_1px_1px_3px_rgba(255,255,255,0.8),inset_-1px_-1px_3px_rgba(0,0,0,0.05)] relative overflow-hidden group">
                    <img class="w-full h-full object-contain transition-transform duration-300 group-hover:scale-110" src="${_safeCartImageUrl(item.image_url, 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200')}" alt="${_escCartHtml(item.name)}" loading="lazy" decoding="async" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200'">
                </div>
                <div class="min-w-0">
                    <h4 class="font-black text-xs sm:text-sm text-slate-900 dark:text-white truncate tracking-tight">${_escCartHtml(item.name)}</h4>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 font-medium">${_escCartHtml(item.size || item.unit || '1 unit')}</p>
                    ${isOutOfStock ? `
                    <p class="text-[10px] font-black text-rose-500 mt-0.5 flex items-center gap-1">
                        <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                        Out of stock in ${currentHostel.replace('-', '')} store
                    </p>
                    ` : (stockLeft > 0 && stockLeft <= 5 ? `
                    <p class="text-[10px] font-black text-amber-500 mt-0.5 flex items-center gap-1">
                        <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span>
                        Only ${stockLeft} left in stock
                    </p>
                    ` : '')}
                    <div class="flex items-baseline gap-1.5 mt-1">
                        <span class="font-black text-sm text-slate-900 dark:text-white tracking-tight item-price-total">₹${itemPrice * item.quantity}</span>
                        <span class="text-[10px] text-slate-400 font-medium item-price-multi">${item.quantity > 1 ? `(₹${itemPrice} × ${item.quantity})` : ''}</span>
                        ${hasItemDiscount ? `
                        <span class="line-through text-slate-400 text-[11px] item-mrp-total">₹${itemMrp * item.quantity}</span>
                        <span class="liquid-badge text-[9px] text-emerald-800 dark:text-emerald-300 font-black px-1.5 py-0.5">${discPercent}% OFF</span>
                        ` : ''}
                    </div>
                </div>
            </div>
            
            <div class="card-qty-stepper flex items-center shrink-0">
                <button class="qty-dec-btn" data-id="${item.cart_id}" data-product-id="${item.product_id}" data-qty="${item.quantity}" data-stock-left="${stockLeft}" title="Decrease quantity or remove">
                    <span class="material-symbols-outlined text-sm">remove</span>
                </button>
                <span class="qty-num">${item.quantity}</span>
                <button class="qty-inc-btn ${(isMaxStockReached || isOutOfStock) ? 'opacity-40 cursor-not-allowed' : ''}" data-id="${item.cart_id}" data-product-id="${item.product_id}" data-qty="${item.quantity}" data-stock-left="${stockLeft}" title="${isOutOfStock ? 'Out of stock in this store' : (isMaxStockReached ? `Max stock limit (${stockLeft})` : 'Add one more')}" ${(isMaxStockReached || isOutOfStock) ? 'disabled' : ''}>
                    <span class="material-symbols-outlined text-sm">add</span>
                </button>
            </div>
        </div>
    `}).join('');

    return `
<div class="bg-background text-on-background min-h-screen pb-32">
    <!-- Floating Dynamic Island Header -->
    <header class="sticky top-2 z-40 px-3 sm:px-6 pt-1">
        <div class="dynamic-island-nav max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between shadow-2xl">
            <div class="flex items-center gap-3">
                <a href="#/" class="clay-pill w-9 h-9 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-emerald transition-transform active:scale-95" title="Go Back">
                    <span class="material-symbols-outlined text-lg">arrow_back</span>
                </a>
                <div>
                    <h1 class="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight leading-tight">Your Cart</h1>
                    <p class="text-[10px] sm:text-[11px] text-slate-500 font-semibold" id="cart-header-subtitle">${totalQuantity} ${totalQuantity === 1 ? 'item' : 'items'} · Delivering to ${_escCartHtml(window.currentAddress || (window.currentHostelId ? window.currentHostelId.replace('-', '') : 'Campus'))} (${_escCartHtml(deliveryEtaText)})</p>
                </div>
            </div>
            <div class="flex items-center gap-2">
                ${items.length > 0 ? `
                <button class="clay-pill px-3 py-1 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer transition-colors" id="clear-cart-btn">Clear All</button>
                ` : ''}
                <div class="clay-pill px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-emerald animate-pulse"></span>
                    <span>${deliveryEtaBadge}</span>
                </div>
            </div>
        </div>
    </header>

    <main class="px-3 sm:px-6 max-w-5xl mx-auto pt-5 grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6 pb-36 sm:pb-20">
        <!-- Left: Cart Items & Campus Perks -->
        <div class="lg:col-span-2 space-y-3.5">
            <!-- Dynamic Minimum Order Value Alert -->
            <div id="cart-min-order-banner-wrap">
            ${!charges.isMinMet && subtotal > 0 ? `
            <div class="glass-panel rounded-2xl p-3.5 flex items-center justify-between text-xs border border-amber-500/40 bg-amber-500/10 shadow-sm backdrop-blur-xl">
                <div class="flex items-center gap-2.5 font-bold text-amber-700 dark:text-amber-300">
                    <span class="material-symbols-outlined text-lg text-amber-500 animate-bounce">shopping_bag</span>
                    <div>
                        <p class="font-black text-xs">Minimum Order Value is ₹${charges.minCart}</p>
                        <p class="text-[11px] text-amber-600/90 dark:text-amber-400 font-medium">Add items worth ₹${charges.minShortfall} more to place your hostel order.</p>
                    </div>
                </div>
                <a href="#/" class="clay-btn clay-btn-primary px-3 py-1.5 text-[11px] font-black rounded-xl text-white shrink-0 shadow-sm">
                    + Add Items
                </a>
            </div>
            ` : ''}
            </div>

            <!-- Dynamic Campus Offer Banner -->
            <div id="cart-offer-banner-wrap">
            ${charges.isOfferActive && charges.meetsMinOrder && charges.discount > 0 ? `
            <div class="glass-panel rounded-2xl p-3.5 flex items-center justify-between text-xs border border-emerald-500/30 bg-emerald-500/10 shadow-sm backdrop-blur-xl">
                <div class="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                    <span class="material-symbols-outlined text-base">verified</span>
                    <span>${_escCartHtml(charges.offerLabel)} Applied</span>
                </div>
                <span class="text-[11px] font-black text-emerald-700 dark:text-emerald-300 liquid-badge px-2.5 py-0.5">Extra ₹${charges.discount} OFF</span>
            </div>
            ` : (charges.isOfferActive && !charges.meetsMinOrder && subtotal > 0 ? `
            <div class="glass-panel rounded-2xl p-3.5 flex items-center justify-between text-xs border border-amber-500/30 bg-amber-500/10 shadow-sm backdrop-blur-xl">
                <div class="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300">
                    <span class="material-symbols-outlined text-base">local_offer</span>
                    <span>Add ₹${charges.minOrderVal - subtotal} more to get ${_escCartHtml(charges.offerLabel)} on your order</span>
                </div>
                <a href="#/" class="text-[11px] font-black text-amber-700 dark:text-amber-400 underline">Add Items</a>
            </div>
            ` : '')}
            </div>

            <!-- Dynamic Delivery Banner -->
            <div id="cart-delivery-banner-wrap">
            ${charges.isFreeDel ? `
            <div class="glass-panel card-pedestal rounded-2xl p-3.5 flex items-center justify-between text-xs shadow-xs border border-[var(--glass-border)]">
                <div class="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                    <span class="material-symbols-outlined text-base text-emerald">electric_bolt</span>
                    <span>Free ${hasFoodOrder ? '11-Min' : '5-Min'} Campus Room Delivery Guaranteed</span>
                </div>
                <span class="text-[11px] font-black text-emerald-700 dark:text-emerald-400 liquid-badge px-2 py-0.5">Saved ₹${charges.baseDelivery > 0 ? charges.baseDelivery : 25}</span>
            </div>
            ` : `
            <div class="glass-panel card-pedestal rounded-2xl p-3.5 flex items-center justify-between text-xs shadow-xs border border-[var(--glass-border)]">
                <div class="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                    <span class="material-symbols-outlined text-base text-emerald">electric_bolt</span>
                    <span>${hasFoodOrder ? '11-Min' : '5-Min'} Campus Room Delivery: ₹${charges.delivery}</span>
                </div>
            </div>
            `}
            </div>

            <!-- Items Container -->
            <div id="cart-items-container">
                ${itemCards}
            </div>

            <!-- Campus Delivery Perks Drawer -->
            ${items.length > 0 ? `
            <div class="grid grid-cols-2 gap-3 pt-1">
                <div class="clay-card rounded-2xl p-3 flex items-center gap-2.5">
                    <span class="material-symbols-outlined text-base text-emerald">shield</span>
                    <div>
                        <p class="text-[11px] font-black text-slate-900 dark:text-white">Discreet Packing</p>
                        <p class="text-[9px] text-slate-400">Opaque tamper-proof bags</p>
                    </div>
                </div>
                <div class="clay-card rounded-2xl p-3 flex items-center gap-2.5">
                    <span class="material-symbols-outlined text-base text-emerald">room_service</span>
                    <div>
                        <p class="text-[11px] font-black text-slate-900 dark:text-white">Room Delivery</p>
                        <p class="text-[9px] text-slate-400">${_escCartHtml(window.currentAddress || (window.currentHostelId ? window.currentHostelId.replace('-', '') : 'Campus'))} hostel door drop</p>
                    </div>
                </div>
            </div>
            ` : ''}
        </div>

        <!-- Right: Digital Receipt Bill Summary -->
        <div class="lg:col-span-1" id="bill-details-section">
            <div class="glass-panel card-pedestal rounded-3xl p-5 sm:p-6 sticky top-20 shadow-2xl border border-[var(--glass-border)] space-y-4">
                <div class="flex items-center justify-between pb-3 border-b border-[var(--glass-border)]">
                    <h3 class="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 tracking-tight">
                        <span class="material-symbols-outlined text-base text-emerald">receipt</span>
                        Bill Details
                    </h3>
                    <span class="liquid-badge text-[9px] font-black text-emerald-800 dark:text-emerald-300 px-2 py-0.5">Verified Pricing</span>
                </div>
                
                <div class="space-y-2.5 text-xs">
                    <div id="bill-total-mrp-row" class="flex justify-between items-center text-slate-600 dark:text-slate-400 font-medium ${mrpDiscount > 0 ? '' : 'hidden'}">
                        <span>Total MRP Value</span>
                        <span class="line-through text-slate-400" id="bill-total-mrp-val">₹${totalMrp}</span>
                    </div>

                    <div id="bill-mrp-discount-row" class="flex justify-between items-center text-emerald-700 dark:text-emerald-400 font-bold ${mrpDiscount > 0 ? '' : 'hidden'}">
                        <span>Product Discount</span>
                        <span id="bill-mrp-discount-val">-₹${mrpDiscount}</span>
                    </div>

                    <div class="flex justify-between items-center text-slate-700 dark:text-slate-300 font-medium">
                        <span>Item Subtotal</span>
                        <span class="font-black text-slate-900 dark:text-white" id="bill-subtotal-val">₹${subtotal}</span>
                    </div>

                    <div id="bill-discount-row" class="flex justify-between items-center text-emerald-700 dark:text-emerald-400 font-bold ${charges.discount > 0 ? '' : 'hidden'}">
                        <span id="bill-discount-label">${_escCartHtml(charges.offerLabel || 'Offer Discount')}</span>
                        <span id="bill-discount-val">-₹${charges.discount}</span>
                    </div>

                    <div class="flex justify-between items-center text-slate-600 dark:text-slate-400 font-medium">
                        <span>Delivery Fee</span>
                        <div class="flex items-center gap-1.5" id="bill-delivery-val-wrap">
                            ${charges.isFreeDel ? `
                            <span class="line-through text-[11px] text-slate-400" id="bill-delivery-strike">₹${charges.baseDelivery > 0 ? charges.baseDelivery : 25}</span>
                            <span class="font-black text-emerald-600 dark:text-emerald-400" id="bill-delivery-val">FREE</span>
                            ` : `
                            <span class="font-black text-slate-900 dark:text-white" id="bill-delivery-val">₹${charges.delivery}</span>
                            `}
                        </div>
                    </div>

                    <div class="flex justify-between items-center text-slate-700 dark:text-slate-300 font-medium">
                        <div class="flex items-center gap-1">
                            <span>Handling Fee</span>
                            <span class="text-[10px] text-slate-400" title="Pack & handling fee">ℹ️</span>
                        </div>
                        <span class="font-black text-slate-900 dark:text-white" id="bill-handling-val">${charges.handling > 0 ? `₹${charges.handling}` : '<span class="text-emerald-600 font-bold">FREE</span>'}</span>
                    </div>
                    
                    <div class="border-t border-[var(--glass-border)] pt-3.5 mt-2 flex justify-between items-center text-sm font-black">
                        <div>
                            <span class="text-slate-900 dark:text-white tracking-tight">To Pay</span>
                            <p class="text-[10px] text-emerald font-bold" id="bill-topay-subtitle">${charges.isFreeDel ? 'Free campus delivery included' : 'Fast room delivery'}</p>
                        </div>
                        <span class="text-2xl font-black text-slate-900 dark:text-white tracking-tight" id="bill-total-val">₹${exactTotal}</span>
                    </div>
                </div>

                <!-- Total Savings Highlight Pill -->
                <div class="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-bold backdrop-blur-md shadow-xs">
                    <span class="material-symbols-outlined text-base text-emerald">savings</span>
                    <span id="bill-savings-val">Total Real Savings: ₹${totalSavings}</span>
                </div>

                <div id="cart-checkout-action-container">
                ${window.__isUserBlocked ? `
                <div class="p-3 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-center space-y-1">
                    <p class="font-black text-xs text-rose-600 dark:text-rose-400">Account Restricted</p>
                    <p class="text-[11px] text-slate-500">Contact ${_escCartHtml(window.currentAddress || (window.currentHostelId ? window.currentHostelId.replace('-', '') : 'Campus'))} Campus Hub for assistance.</p>
                </div>
                <button disabled class="w-full clay-card text-slate-400 rounded-2xl py-3.5 font-bold text-xs cursor-not-allowed">
                    Checkout Disabled
                </button>
                ` : (items.length > 0 ? (
            !charges.isMinMet ? `
                    <button disabled class="w-full clay-card text-slate-400 dark:text-slate-500 rounded-2xl py-4 font-bold text-xs text-center cursor-not-allowed flex items-center justify-center gap-2 border border-slate-300 dark:border-slate-700 opacity-90 shadow-none" id="proceed-to-checkout-btn">
                        <span class="material-symbols-outlined text-sm">lock</span>
                        <span>Min Order Value ₹${charges.minCart} (Add ₹${charges.minShortfall} more)</span>
                    </button>
                    ` : `
                    <a href="#/checkout" id="proceed-to-checkout-btn" class="proceed-to-checkout-btn clay-btn clay-btn-primary w-full py-4 rounded-2xl font-black text-xs sm:text-sm text-center flex items-center justify-center gap-2 shadow-2xl tracking-wide uppercase active:scale-95 transition-transform">
                        <span>Proceed to Checkout (₹${exactTotal})</span>
                        <span class="material-symbols-outlined text-base">arrow_forward</span>
                    </a>
                    `
        ) : `
                <button disabled class="w-full clay-card text-slate-400 rounded-2xl py-4 font-bold text-xs text-center cursor-not-allowed">
                    Cart is Empty
                </button>
                `)}
                </div>
            </div>
        </div>
    </main>

    <!-- Mobile Sticky Checkout Capsule (Liquid Glass) -->
    <div id="cart-mobile-checkout-container">
    ${items.length > 0 && !window.__isUserBlocked ? (
            !charges.isMinMet ? `
        <div class="lg:hidden fixed bottom-16 inset-x-3 z-30 pointer-events-none flex justify-center">
            <div class="pointer-events-auto liquid-dock-pill max-w-md w-full p-3 px-4 flex items-center justify-between gap-3 rounded-3xl shadow-2xl border border-amber-500/40">
                <div>
                    <span class="text-[10px] font-bold text-amber-500">Min Order ₹${charges.minCart}</span>
                    <p class="text-xs font-black text-slate-900 dark:text-white leading-tight mt-0.5" id="mobile-min-order-val">Add ₹${charges.minShortfall} more</p>
                </div>
                <a href="#/" class="clay-btn clay-btn-primary px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md active:scale-95 transition-transform">
                    <span>Add Items</span>
                    <span class="material-symbols-outlined text-sm">add</span>
                </a>
            </div>
        </div>
        ` : `
        <div class="lg:hidden fixed bottom-16 inset-x-3 z-30 pointer-events-none flex justify-center">
            <div class="pointer-events-auto liquid-dock-pill max-w-md w-full p-3.5 px-4 flex items-center justify-between gap-3 rounded-3xl shadow-2xl">
                <div>
                    <span class="text-[10px] font-bold text-slate-500 dark:text-slate-400" id="mobile-cart-qty-val">${totalQuantity} ${totalQuantity === 1 ? 'item' : 'items'}</span>
                    <p class="text-lg font-black text-slate-900 dark:text-white leading-none mt-0.5" id="mobile-cart-total-val">₹${exactTotal}</p>
                </div>
                <a href="#/checkout" class="proceed-to-checkout-btn clay-btn clay-btn-primary px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md active:scale-95 transition-transform">
                    <span>Proceed</span>
                    <span class="material-symbols-outlined text-sm">arrow_forward</span>
                </a>
            </div>
        </div>
        `
        ) : ''}
    </div>

    ${typeof window.renderBottomNav === 'function' ? window.renderBottomNav('cart') : `
    <!-- Floating Liquid Glass Bottom Navigation Dock -->
    <div class="fixed bottom-3 inset-x-0 z-40 px-4 sm:hidden pointer-events-none flex justify-center">
        <nav class="pointer-events-auto liquid-dock-pill h-14 max-w-md w-full px-3 flex justify-around items-center rounded-full shadow-2xl">
            <a class="flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer" href="#/" title="Home">
                <span class="material-symbols-outlined text-xl">home</span>
                <span class="text-[10px] font-semibold mt-0.5">Home</span>
            </a>
            <a class="flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer" href="#/categories" title="Categories">
                <span class="material-symbols-outlined text-xl">category</span>
                <span class="text-[10px] font-semibold mt-0.5">Categories</span>
            </a>
            <a class="clay-pill flex flex-col items-center justify-center text-emerald dark:text-emerald-400 px-3.5 py-1 cursor-pointer font-bold relative" href="#/cart" title="Cart" id="bottom-nav-cart-btn">
                <div class="relative flex items-center justify-center">
                    <span class="material-symbols-outlined text-xl" style="font-variation-settings: 'FILL' 1;">shopping_cart</span>
                    <span id="bottom-nav-cart-count" class="global-cart-count-badge absolute -top-1.5 -right-2.5 bg-emerald text-white text-[9px] font-black min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-slate-900 hidden">0</span>
                </div>
                <span class="text-[10px] mt-0.5 font-bold">Cart</span>
            </a>
            <a class="flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer" href="#/orders" title="Orders">
                <span class="material-symbols-outlined text-xl">receipt_long</span>
                <span class="text-[10px] font-semibold mt-0.5">Orders</span>
            </a>
            <a class="flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer" href="#/settings" title="Profile">
                <span class="material-symbols-outlined text-xl">account_circle</span>
                <span class="text-[10px] font-semibold mt-0.5">Profile</span>
            </a>
        </nav>
    </div>`}
</div>`;
};

window.pageInits.cart = function () {
    const userId = typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : (window.CURRENT_USER_ID || 'guest');

    const clearBtn = document.getElementById('clear-cart-btn');
    if (clearBtn) {
        clearBtn.onclick = async (e) => {
            e.preventDefault();
            try {
                if (window.api?.clearCart) {
                    await window.api.clearCart(userId);
                }
                window.cartState = {};
                if (typeof window.updateGlobalCartBadges === 'function') {
                    window.updateGlobalCartBadges();
                }
                if (typeof window.showClientToast === 'function') {
                    window.showClientToast('🗑️ Cart cleared successfully', 'info', 'delete');
                }
                if (window.router) window.router();
            } catch (err) {
                console.error('Failed to clear cart:', err);
            }
        };
    }

    const proceedBtn = document.getElementById('proceed-to-checkout-btn');
    if (proceedBtn) {
        proceedBtn.onclick = () => {
            // Smoothly proceed to checkout page (Step 5)
        };
    }

    function updateCartDOMBill() {
        try {
            const rows = document.querySelectorAll('.cart-row');
            if (rows.length === 0) {
                if (window.router) window.router();
                return;
            }

            let totalQty = 0;
            let subtotal = 0;
            let totalMrp = 0;
            const currentItems = [];

            rows.forEach(r => {
                const pid = r.dataset.productId;
                const qtyNum = r.querySelector('.qty-num');
                const qty = parseInt(qtyNum?.textContent || '0') || 0;
                if (qty <= 0) return;
                totalQty += qty;

                const cached = window.__cachedProducts?.get(pid);
                const price = Number(r.dataset.price) || Number(cached?.price) || 0;
                const mrp = Number(r.dataset.mrp) || Number(cached?.mrp) || price;

                subtotal += price * qty;
                totalMrp += mrp * qty;

                currentItems.push({
                    product_id: pid,
                    id: pid,
                    quantity: qty,
                    price: price,
                    mrp: mrp,
                    name: cached?.name || r.querySelector('h4')?.textContent || 'Item',
                    category: cached?.category || '',
                    subcategory: cached?.subcategory || '',
                    is_food_product: cached?.is_food_product || false
                });

                const itemPriceTotalEl = r.querySelector('.item-price-total');
                if (itemPriceTotalEl) itemPriceTotalEl.textContent = `₹${price * qty}`;
                const itemPriceMultiEl = r.querySelector('.item-price-multi');
                if (itemPriceMultiEl) {
                    itemPriceMultiEl.textContent = qty > 1 ? `(₹${price} × ${qty})` : '';
                }
                const itemMrpTotalEl = r.querySelector('.item-mrp-total');
                if (itemMrpTotalEl) itemMrpTotalEl.textContent = `₹${mrp * qty}`;
            });

            if (totalQty === 0) {
                if (window.router) window.router();
                return;
            }

            const mrpDiscount = Math.max(0, totalMrp - subtotal);
            const hasFoodNow = checkCartHasFood(currentItems);
            const charges = calculateCartCharges(subtotal, window.latestCheckoutSettings, hasFoodNow);
            const exactTotal = charges.total;
            const totalSavings = mrpDiscount + charges.discount + (charges.isFreeDel ? (charges.baseDelivery > 0 ? charges.baseDelivery : 25) : 0);
            const isMinOrderMet = charges.isMinMet;
            const minOrderShortfall = charges.minShortfall;
            const etaText = hasFoodNow ? '11 mins' : '5 mins';

            // 1. Header subtitle
            const cartSubtitle = document.getElementById('cart-header-subtitle');
            if (cartSubtitle) {
                cartSubtitle.textContent = `${totalQty} ${totalQty === 1 ? 'item' : 'items'} · Delivering to ${window.currentAddress || (window.currentHostelId ? window.currentHostelId.replace('-', '') : 'Campus')} (${etaText})`;
            }

            // 2. Minimum Order Value Banner
            const minOrderWrap = document.getElementById('cart-min-order-banner-wrap');
            if (minOrderWrap) {
                if (!isMinOrderMet && subtotal > 0) {
                    minOrderWrap.innerHTML = `
                    <div class="glass-panel rounded-2xl p-3.5 flex items-center justify-between text-xs border border-amber-500/40 bg-amber-500/10 shadow-sm backdrop-blur-xl">
                        <div class="flex items-center gap-2.5 font-bold text-amber-700 dark:text-amber-300">
                            <span class="material-symbols-outlined text-lg text-amber-500 animate-bounce">shopping_bag</span>
                            <div>
                                <p class="font-black text-xs">Minimum Order Value is ₹${charges.minCart}</p>
                                <p class="text-[11px] text-amber-600/90 dark:text-amber-400 font-medium">Add items worth ₹${minOrderShortfall} more to place your hostel order.</p>
                            </div>
                        </div>
                        <a href="#/" class="clay-btn clay-btn-primary px-3 py-1.5 text-[11px] font-black rounded-xl text-white shrink-0 shadow-sm">
                            + Add Items
                        </a>
                    </div>`;
                } else {
                    minOrderWrap.innerHTML = '';
                }
            }

            // 3. Campus Bulk / Special Offer Banner
            const offerWrap = document.getElementById('cart-offer-banner-wrap');
            if (offerWrap) {
                if (charges.isOfferActive && charges.meetsMinOrder && charges.discount > 0) {
                    offerWrap.innerHTML = `
                    <div class="glass-panel rounded-2xl p-3.5 flex items-center justify-between text-xs border border-emerald-500/30 bg-emerald-500/10 shadow-sm backdrop-blur-xl">
                        <div class="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                            <span class="material-symbols-outlined text-base">verified</span>
                            <span>${_escCartHtml(charges.offerLabel)} Applied</span>
                        </div>
                        <span class="text-[11px] font-black text-emerald-700 dark:text-emerald-300 liquid-badge px-2.5 py-0.5">Extra ₹${charges.discount} OFF</span>
                    </div>`;
                } else if (charges.isOfferActive && !charges.meetsMinOrder && subtotal > 0) {
                    offerWrap.innerHTML = `
                    <div class="glass-panel rounded-2xl p-3.5 flex items-center justify-between text-xs border border-amber-500/30 bg-amber-500/10 shadow-sm backdrop-blur-xl">
                        <div class="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300">
                            <span class="material-symbols-outlined text-base">local_offer</span>
                            <span>Add ₹${Math.max(0, charges.minOrderVal - subtotal)} more to get ${charges.offerLabel} on your order</span>
                        </div>
                        <a href="#/" class="text-[11px] font-black text-amber-700 dark:text-amber-400 underline">Add Items</a>
                    </div>`;
                } else {
                    offerWrap.innerHTML = '';
                }
            }

            // 4. Delivery Banner
            const deliveryWrap = document.getElementById('cart-delivery-banner-wrap');
            if (deliveryWrap) {
                if (charges.isFreeDel) {
                    deliveryWrap.innerHTML = `
                    <div class="glass-panel card-pedestal rounded-2xl p-3.5 flex items-center justify-between text-xs shadow-xs border border-[var(--glass-border)]">
                        <div class="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                            <span class="material-symbols-outlined text-base text-emerald">electric_bolt</span>
                            <span>Free ${hasFoodNow ? '11-Min' : '5-Min'} Campus Room Delivery Guaranteed</span>
                        </div>
                        <span class="text-[11px] font-black text-emerald-700 dark:text-emerald-400 liquid-badge px-2 py-0.5">Saved ₹${charges.baseDelivery > 0 ? charges.baseDelivery : 25}</span>
                    </div>`;
                } else {
                    deliveryWrap.innerHTML = `
                    <div class="glass-panel card-pedestal rounded-2xl p-3.5 flex items-center justify-between text-xs shadow-xs border border-[var(--glass-border)]">
                        <div class="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                            <span class="material-symbols-outlined text-base text-emerald">electric_bolt</span>
                            <span>${hasFoodNow ? '11-Min' : '5-Min'} Campus Room Delivery: ₹${charges.delivery}</span>
                        </div>
                    </div>`;
                }
            }

            // 5. Bill Details Section
            const totalMrpRow = document.getElementById('bill-total-mrp-row');
            const totalMrpVal = document.getElementById('bill-total-mrp-val');
            if (totalMrpRow && totalMrpVal) {
                if (mrpDiscount > 0) {
                    totalMrpRow.classList.remove('hidden');
                    totalMrpVal.textContent = `₹${totalMrp}`;
                } else {
                    totalMrpRow.classList.add('hidden');
                }
            }

            const mrpRow = document.getElementById('bill-mrp-discount-row');
            const mrpVal = document.getElementById('bill-mrp-discount-val');
            if (mrpRow && mrpVal) {
                if (mrpDiscount > 0) {
                    mrpRow.classList.remove('hidden');
                    mrpVal.textContent = `-₹${mrpDiscount}`;
                } else {
                    mrpRow.classList.add('hidden');
                }
            }

            const billSubtotal = document.getElementById('bill-subtotal-val');
            if (billSubtotal) billSubtotal.textContent = `₹${subtotal}`;

            const discountRow = document.getElementById('bill-discount-row');
            const billDiscount = document.getElementById('bill-discount-val');
            const billDiscountLabel = document.getElementById('bill-discount-label');
            if (discountRow && billDiscount) {
                if (charges.discount > 0) {
                    discountRow.classList.remove('hidden');
                    if (billDiscountLabel) billDiscountLabel.textContent = charges.offerLabel;
                    billDiscount.textContent = `-₹${charges.discount}`;
                } else {
                    discountRow.classList.add('hidden');
                }
            }

            const deliveryValWrap = document.getElementById('bill-delivery-val-wrap');
            if (deliveryValWrap) {
                if (charges.isFreeDel) {
                    deliveryValWrap.innerHTML = `
                        <span class="line-through text-[11px] text-slate-400" id="bill-delivery-strike">₹${charges.baseDelivery > 0 ? charges.baseDelivery : 25}</span>
                        <span class="font-black text-emerald-600 dark:text-emerald-400" id="bill-delivery-val">FREE</span>
                    `;
                } else {
                    deliveryValWrap.innerHTML = `
                        <span class="font-black text-slate-900 dark:text-white" id="bill-delivery-val">₹${charges.delivery}</span>
                    `;
                }
            }

            const handlingVal = document.getElementById('bill-handling-val');
            if (handlingVal) {
                handlingVal.innerHTML = charges.handling > 0 ? `₹${charges.handling}` : '<span class="text-emerald-600 font-bold">FREE</span>';
            }

            const billTopaySubtitle = document.getElementById('bill-topay-subtitle');
            if (billTopaySubtitle) {
                billTopaySubtitle.textContent = charges.isFreeDel ? 'Free campus delivery included' : 'Fast room delivery';
            }

            const billTotal = document.getElementById('bill-total-val');
            if (billTotal) billTotal.textContent = `₹${exactTotal}`;
            const billSavings = document.getElementById('bill-savings-val');
            if (billSavings) billSavings.textContent = `Total Real Savings: ₹${totalSavings}`;

            // 6. Action Container: Proceed Button State
            const actionContainer = document.getElementById('cart-checkout-action-container');
            if (actionContainer && !window.__isUserBlocked) {
                if (!isMinOrderMet) {
                    actionContainer.innerHTML = `
                        <button disabled class="w-full clay-card text-slate-400 dark:text-slate-500 rounded-2xl py-4 font-bold text-xs text-center cursor-not-allowed flex items-center justify-center gap-2 border border-slate-300 dark:border-slate-700 opacity-90 shadow-none" id="proceed-to-checkout-btn">
                            <span class="material-symbols-outlined text-sm">lock</span>
                            <span>Min Order Value ₹${charges.minCart} (Add ₹${minOrderShortfall} more)</span>
                        </button>
                    `;
                } else {
                    actionContainer.innerHTML = `
                        <a href="#/checkout" id="proceed-to-checkout-btn" class="proceed-to-checkout-btn clay-btn clay-btn-primary w-full py-4 rounded-2xl font-black text-xs sm:text-sm text-center flex items-center justify-center gap-2 shadow-2xl tracking-wide uppercase active:scale-95 transition-transform cursor-pointer">
                            <span>Proceed to Checkout (₹${exactTotal})</span>
                            <span class="material-symbols-outlined text-base">arrow_forward</span>
                        </a>
                    `;
                    const btn = document.getElementById('proceed-to-checkout-btn');
                    if (btn) {
                        btn.onclick = () => {
                            // Smoothly proceed to checkout page (Step 5)
                        };
                    }
                }
            }

            // 7. Mobile Checkout Capsule Container
            const mobileContainer = document.getElementById('cart-mobile-checkout-container');
            if (mobileContainer && !window.__isUserBlocked) {
                if (!isMinOrderMet) {
                    mobileContainer.innerHTML = `
                        <div class="lg:hidden fixed bottom-16 inset-x-3 z-30 pointer-events-none flex justify-center">
                            <div class="pointer-events-auto liquid-dock-pill max-w-md w-full p-3 px-4 flex items-center justify-between gap-3 rounded-3xl shadow-2xl border border-amber-500/40">
                                <div>
                                    <span class="text-[10px] font-bold text-amber-500">Min Order ₹${charges.minCart}</span>
                                    <p class="text-xs font-black text-slate-900 dark:text-white leading-tight mt-0.5" id="mobile-min-order-val">Add ₹${minOrderShortfall} more</p>
                                </div>
                                <a href="#/" class="clay-btn clay-btn-primary px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md active:scale-95 transition-transform">
                                    <span>Add Items</span>
                                    <span class="material-symbols-outlined text-sm">add</span>
                                </a>
                            </div>
                        </div>
                    `;
                } else {
                    mobileContainer.innerHTML = `
                        <div class="lg:hidden fixed bottom-16 inset-x-3 z-30 pointer-events-none flex justify-center">
                            <div class="pointer-events-auto liquid-dock-pill max-w-md w-full p-3.5 px-4 flex items-center justify-between gap-3 rounded-3xl shadow-2xl">
                                <div>
                                    <span class="text-[10px] font-bold text-slate-500 dark:text-slate-400" id="mobile-cart-qty-val">${totalQty} ${totalQty === 1 ? 'item' : 'items'}</span>
                                    <p class="text-lg font-black text-slate-900 dark:text-white leading-none mt-0.5" id="mobile-cart-total-val">₹${exactTotal}</p>
                                </div>
                                <a href="#/checkout" class="proceed-to-checkout-btn clay-btn clay-btn-primary px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md active:scale-95 transition-transform cursor-pointer">
                                    <span>Proceed</span>
                                    <span class="material-symbols-outlined text-sm">arrow_forward</span>
                                </a>
                            </div>
                        </div>
                    `;
                }
            }

            if (window.__storeAvailability?.is_locked && typeof window.updateCheckoutButtonsForLock === 'function') {
                window.updateCheckoutButtonsForLock(true, window.__storeAvailability?.display_reopen?.fullHeadline || 'Soon');
            }
        } catch (domErr) {
            console.error('[Cart DOM Bill Update Error]:', domErr);
        }
    }

    document.querySelectorAll('.qty-inc-btn').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const row = btn.closest('.cart-row');
            const productId = btn.dataset.productId || row?.dataset?.productId;
            if (!productId) return;

            const activeHostel = window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
            const cachedProd = window.__cachedProducts?.get(productId);
            const stockLeftAttr = btn.dataset.stockLeft || row?.dataset?.stockLeft;

            // Accurate Dark Store Stock Determination
            let stockLeft = 0;
            if (stockLeftAttr !== undefined && stockLeftAttr !== '' && stockLeftAttr !== null) {
                stockLeft = Math.max(0, Number(stockLeftAttr));
            } else if (cachedProd && cachedProd.stock_left !== undefined && cachedProd.stock_left !== null) {
                stockLeft = Math.max(0, Number(cachedProd.stock_left));
            }

            const qtyNum = row?.querySelector('.qty-num');
            const currentQty = parseInt(qtyNum?.textContent || btn.dataset.qty) || 1;

            if (currentQty >= stockLeft) {
                btn.classList.add('opacity-40', 'cursor-not-allowed');
                btn.setAttribute('title', `Max stock limit (${stockLeft})`);
                btn.disabled = true;
                if (typeof window.showClientToast === 'function') {
                    window.showClientToast(`⚠️ Only ${stockLeft} unit${stockLeft === 1 ? '' : 's'} available in ${activeHostel.replace('-', '')} store!`, 'warning', 'inventory_2');
                }
                return;
            }

            const nextQty = currentQty + 1;
            if (qtyNum) qtyNum.textContent = nextQty;
            btn.dataset.qty = nextQty;
            btn.dataset.stockLeft = stockLeft;
            const decBtn = row?.querySelector('.qty-dec-btn');
            if (decBtn) {
                decBtn.dataset.qty = nextQty;
                decBtn.dataset.stockLeft = stockLeft;
            }

            if (nextQty >= stockLeft) {
                btn.classList.add('opacity-40', 'cursor-not-allowed');
                btn.setAttribute('title', `Max stock limit (${stockLeft})`);
                btn.disabled = true;
            }

            updateCartDOMBill();
            window.setOptimisticCartQuantity(productId, nextQty, stockLeft);
        };
    });

    document.querySelectorAll('.qty-dec-btn').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const row = btn.closest('.cart-row');
            const productId = btn.dataset.productId || row?.dataset?.productId;
            if (!productId) return;

            const activeHostel = window.currentHostelId || localStorage.getItem('lpuquick_hostel_id') || 'BH-13';
            const cachedProd = window.__cachedProducts?.get(productId);
            const stockLeftAttr = btn.dataset.stockLeft || row?.dataset?.stockLeft;
            let stockLeft = 0;
            if (stockLeftAttr !== undefined && stockLeftAttr !== '' && stockLeftAttr !== null) {
                stockLeft = Math.max(0, Number(stockLeftAttr));
            } else if (cachedProd && cachedProd.stock_left !== undefined && cachedProd.stock_left !== null) {
                stockLeft = Math.max(0, Number(cachedProd.stock_left));
            }

            const qtyNum = row?.querySelector('.qty-num');
            const currentQty = parseInt(qtyNum?.textContent || btn.dataset.qty) || 1;

            if (currentQty <= 1) {
                // Remove product completely from cart!
                if (row) {
                    row.style.opacity = '0.3';
                    row.style.transform = 'scale(0.95)';
                    row.remove();
                }
                updateCartDOMBill();
                window.setOptimisticCartQuantity(productId, 0, stockLeft);
                if (typeof window.showClientToast === 'function') {
                    window.showClientToast('Item removed from cart', 'info', 'delete');
                }
                const remaining = document.querySelectorAll('.cart-row');
                if (remaining.length === 0) {
                    if (window.router) window.router();
                }
            } else {
                const nextQty = currentQty - 1;
                if (qtyNum) qtyNum.textContent = nextQty;
                btn.dataset.qty = nextQty;
                btn.dataset.stockLeft = stockLeft;
                const incBtn = row?.querySelector('.qty-inc-btn');
                if (incBtn) {
                    incBtn.dataset.qty = nextQty;
                    incBtn.dataset.stockLeft = stockLeft;
                    if (nextQty < stockLeft) {
                        incBtn.classList.remove('opacity-40', 'cursor-not-allowed');
                        incBtn.setAttribute('title', 'Add one more');
                        incBtn.disabled = false;
                    }
                }

                updateCartDOMBill();
                window.setOptimisticCartQuantity(productId, nextQty, stockLeft);
            }
        };
    });
};

function _escCartHtml(val) {
    if (typeof window.escapeClientHtml === 'function') return window.escapeClientHtml(val);
    return String(val === null || val === undefined ? '' : val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function _safeCartImageUrl(rawUrl, fallback = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200') {
    if (typeof window.safeClientImageUrl === 'function') return window.safeClientImageUrl(rawUrl, fallback);
    const raw = String(rawUrl || '').trim();
    if (!raw) return fallback;
    if (/^(https?:\/\/|\/[^/]|data:image\/(?:png|jpeg|jpg|webp);base64,)/i.test(raw)) {
        return _escCartHtml(raw);
    }
    return fallback;
}
