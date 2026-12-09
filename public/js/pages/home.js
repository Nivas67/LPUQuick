// Home Page — Next-Gen Campus Storefront with Instamart/Blinkit-Style Category Navigation & Dynamic Island
window.pages = window.pages || {};
window.pageInits = window.pageInits || {};

function getHomeHostelDisplayName() {
    const hostel = window.currentAddress || (window.currentHostelId ? window.currentHostelId.replace('-', '') : 'Campus');
    const block = window.currentBlock || localStorage.getItem('lpuquick_block');
    if (block && hostel !== 'Campus') {
        const shortBlock = block.replace(/^Hostel\s*/i, '');
        return `${hostel} • ${shortBlock}`;
    }
    return hostel;
}

const STORE_CATEGORIES = [
    {
        id: 'lpq-food',
        name: "LPU Quick Food",
        subtitle: "LPU Food • Cooked Fresh",
        emoji: '🍳',
        img: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=160&auto=format&fit=crop&q=80',
        banner: {
            title: "LPU Quick Food • Fresh Kitchen",
            subtitle: 'Hot Maggie, Noodles & Fresh Cooked Meals.',
            tag: 'COOKED FRESH',
            img: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=320&auto=format&fit=crop&q=80',
            bg: 'linear-gradient(135deg, #7c2d12 0%, #c2410c 50%, #ea580c 100%)'
        }
    },
    {
        id: 'all',
        name: 'All',
        emoji: '🛒',
        img: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=160&auto=format&fit=crop&q=80',
        banner: {
            title: 'Campus Supermart',
            subtitle: '50+ fresh snacks & daily essentials.',
            tag: '3 MIN DELIVERY',
            img: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=320&auto=format&fit=crop&q=80',
            bg: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #064e3b 100%)'
        }
    },
    {
        id: 'biscuits',
        name: 'Biscuits',
        emoji: '🍪',
        img: '/uploads/prod_prod_124633c4_1788463612432.jpg',
        banner: {
            title: 'Cadbury Brownie & Cookies',
            subtitle: 'Gooey, Fudgy, Chocolatey.',
            tag: 'TOP CRUNCH',
            img: '/uploads/prod_prod_124633c4_1788463612432.jpg',
            bg: 'linear-gradient(135deg, #2b0938 0%, #4a154b 50%, #6b1d5c 100%)'
        }
    },
    {
        id: 'chips',
        name: 'Chips',
        emoji: '🥔',
        img: '/uploads/prod_prod_73ad9ca2_1788463605585.webp',
        banner: {
            title: 'Mad Angles & Crisps',
            subtitle: 'Tangy, Spicy & Loaded Crunch.',
            tag: 'SNACK CRUNCH',
            img: '/uploads/prod_prod_73ad9ca2_1788463605585.webp',
            bg: 'linear-gradient(135deg, #451a03 0%, #78350f 50%, #b45309 100%)'
        }
    },
    {
        id: 'namkeen',
        name: 'Namkeen',
        emoji: '🥜',
        img: '/uploads/Bikaji_Chowpati_Bhelpuri_1788533073973.jpg',
        banner: {
            title: 'Bikaji Chowpati & Namkeen',
            subtitle: 'Crunchy, Tangy Bhelpuri, Bhujia & Sev.',
            tag: 'DESI CHOWPATI',
            img: '/uploads/Bikaji_Chowpati_Bhelpuri_1788533073973.jpg',
            bg: 'linear-gradient(135deg, #78350f 0%, #9a3412 50%, #c2410c 100%)'
        }
    },
    {
        id: 'chocolates',
        name: 'Chocolates',
        emoji: '🍫',
        img: '/uploads/prod_prod_e581ce64_1788463600537.jpg',
        banner: {
            title: 'Cadbury Silk & Bubbly',
            subtitle: 'Gooey, Fudgy, Velvety Chocolate.',
            tag: 'SWEET CRAVINGS',
            img: '/uploads/prod_prod_e581ce64_1788463600537.jpg',
            bg: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)'
        }
    },
    {
        id: 'candies',
        name: 'Candies',
        emoji: '🍬',
        img: 'https://images.unsplash.com/photo-1582058091505-f87a2e55a40f?w=160&auto=format&fit=crop&q=80',
        banner: {
            title: 'Sweet Toffees & Candies',
            subtitle: 'Fruit Chews, Mints & Pops.',
            tag: 'POCKET SWEETS',
            img: 'https://images.unsplash.com/photo-1582058091505-f87a2e55a40f?w=320&auto=format&fit=crop&q=80',
            bg: 'linear-gradient(135deg, #831843 0%, #be185d 50%, #db2777 100%)'
        }
    },
    {
        id: 'drinks',
        name: 'Drinks',
        emoji: '🥤',
        img: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=160&auto=format&fit=crop&q=80',
        banner: {
            title: 'Ice Chilled Soft Drinks',
            subtitle: 'Colas, Fizz & Energy Boosters.',
            tag: 'CHILLED',
            img: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=320&auto=format&fit=crop&q=80',
            bg: 'linear-gradient(135deg, #082f49 0%, #0369a1 50%, #0284c7 100%)'
        }
    },
    {
        id: 'snacks',
        name: 'Snacks',
        emoji: '🍿',
        img: '/uploads/prod_prod_db41fad9_1788463611792.jpg',
        banner: {
            title: 'Tedhe Medhe & Munchies',
            subtitle: 'Perfect Companion for Late Study.',
            tag: 'CAMPUS MUNCH',
            img: '/uploads/prod_prod_db41fad9_1788463611792.jpg',
            bg: 'linear-gradient(135deg, #14532d 0%, #166534 50%, #15803d 100%)'
        }
    },
    {
        id: 'bakery',
        name: 'Bakery',
        emoji: '🧁',
        img: '/uploads/BRITANNIA_Gobbles_Cake_Fruity_Fun_100g_1788530879398.jpg',
        banner: {
            title: 'Britannia Gobbles & Cakes',
            subtitle: 'Fruity Fun, Choco Chill & Soft Sponge Treats.',
            tag: 'FRESH BAKE',
            img: '/uploads/BRITANNIA_Gobbles_Cake_Fruity_Fun_100g_1788530879398.jpg',
            bg: 'linear-gradient(135deg, #831843 0%, #9d174d 50%, #e11d48 100%)'
        }
    },
    {
        id: 'juices',
        name: 'Juices',
        emoji: '🧃',
        img: 'https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=160&auto=format&fit=crop&q=80',
        banner: {
            title: 'Real Fruit Juices',
            subtitle: '100% Fresh Pulpy Goodness.',
            tag: 'REFRESH',
            img: 'https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=320&auto=format&fit=crop&q=80',
            bg: 'linear-gradient(135deg, #7c2d12 0%, #9a3412 50%, #ea580c 100%)'
        }
    },
    {
        id: 'sweets',
        name: 'Sweets',
        emoji: '🍭',
        img: 'https://images.unsplash.com/photo-1666190092159-3171cf0fbb12?w=160&auto=format&fit=crop&q=80',
        banner: {
            title: 'Indian Sweets & Desserts',
            subtitle: 'Melt-in-mouth Delicious Treats.',
            tag: 'SWEET BITES',
            img: 'https://images.unsplash.com/photo-1666190092159-3171cf0fbb12?w=320&auto=format&fit=crop&q=80',
            bg: 'linear-gradient(135deg, #831843 0%, #9d174d 50%, #f43f5e 100%)'
        }
    },
    {
        id: 'popcorn',
        name: 'Popcorn',
        emoji: '🌽',
        img: '/uploads/prod_prod_78de005c_1788463606110.jpg',
        banner: {
            title: 'Act II Caramel Popcorn',
            subtitle: 'Theater-Style Golden Caramel Crunch.',
            tag: 'MOVIE NIGHT',
            img: '/uploads/prod_prod_78de005c_1788463606110.jpg',
            bg: 'linear-gradient(135deg, #713f12 0%, #854d0e 50%, #ca8a04 100%)'
        }
    },
    {
        id: 'others',
        name: 'Others',
        emoji: '📦',
        img: '/uploads/prod_prod_78de005c_1788463606110.jpg',
        banner: {
            title: 'Popcorn & Essentials',
            subtitle: 'Theater-Style Caramel Crunch & Daily Essentials.',
            tag: 'QUICK SNACKS',
            img: '/uploads/prod_prod_78de005c_1788463606110.jpg',
            bg: 'linear-gradient(135deg, #1e293b 0%, #334155 50%, #475569 100%)'
        }
    }
];

function classifyProductCategory(p) {
    if (!p) return 'others';
    const subcat = (p.subcategory || '').trim().toLowerCase();
    const cat = (p.category || '').trim().toLowerCase();
    const text = (p.name || '').toLowerCase();

    // 0. Food Section Strict Isolation: Only items created in Food section / Fresh Kitchen
    // Packaged noodles and dry groceries strictly stay in snacks/groceries
    const isFoodSection = Boolean(p.is_food_product) ||
        cat === "quick's instant food" || cat === "quicks instant food" ||
        cat === "lpu quick food" || cat === "lpu food" || cat === "cooked food" ||
        cat === "lpq food" || cat === "quick's lpq food" ||
        (cat.includes('food') && !cat.includes('snack') && !cat.includes('beverage') && !cat.includes('baby')) ||
        subcat === 'cooked meals' || subcat === 'sandwiches & burgers' ||
        subcat === 'hot snacks & fries' || subcat === 'soups & bowls' ||
        (subcat.includes('quick') && subcat.includes('food'));
    if (isFoodSection) return 'lpq-food';

    // 1. Ground Truth Priority: Check existing database subcategory first
    if (subcat.includes('popcorn')) return 'popcorn';
    if (subcat.includes('cake') || subcat.includes('choco pie') || subcat.includes('bakery')) return 'bakery';
    if (subcat.includes('namkeen') || subcat.includes('bhujia') || subcat.includes('bhelpuri') || subcat.includes('sev')) return 'namkeen';
    if (subcat.includes('biscuit') || subcat.includes('cookie') || subcat.includes('rusk')) return 'biscuits';
    if (subcat.includes('chip') || subcat.includes('wafer') || subcat.includes('crisp') || subcat.includes('nacho')) return 'chips';
    if (subcat.includes('chocolate') || subcat.includes('choco')) return 'chocolates';
    if (subcat.includes('snack') || subcat.includes('munch') || subcat.includes('noodle') || subcat.includes('maggi') || subcat.includes('magiee') || subcat.includes('pasta')) return 'snacks';
    if (subcat.includes('cand') || subcat.includes('toffee')) return 'candies';
    if (subcat.includes('drink') || subcat.includes('beverage') || subcat.includes('cold drink') || subcat.includes('soda')) return 'drinks';
    if (subcat.includes('juice')) return 'juices';
    if (subcat.includes('sweet') || subcat.includes('dessert') || subcat.includes('mithai')) return 'sweets';

    // 2. Existing Database category field fallback
    if (cat === 'biscuits') return 'biscuits';
    if (cat === 'chips') return 'chips';
    if (cat === 'chocolates') return 'chocolates';
    if (cat === 'drinks' || cat === 'beverages') return 'drinks';
    if (cat === 'juices') return 'juices';
    if (cat === 'sweets') return 'sweets';
    if (cat === 'candies') return 'candies';

    // 3. Fallback classification for legacy items without DB subcategory
    if (/popcorn/i.test(text)) return 'popcorn';
    if (/bhelpuri|namkeen|bhujia|sev|snac lite|munchy/i.test(text)) return 'namkeen';
    if (/gobbles|cake|choco pie|bread/i.test(text)) return 'bakery';
    if (/cadbury|dairy milk|silk|snickers|yoga bar|chocolate/i.test(text)) return 'chocolates';
    if (/biscuit|cookie|cookies|wafer|bourbon|bikis|mom's magic|jimjam|hide & seek|hide and seek|milk shakti|treat rich creme|oreo|milano|fab bourbon|dark fantasy/i.test(text)) return 'biscuits';
    if (/chips|mad angles|doritos|lay's|lays|uncle chips/i.test(text)) return 'chips';
    if (/crax|tedhe medhe|kurkure|curls|cheese balls|maggi|magiee|noodle|pasta|cup noodles|wai wai|yippee/i.test(text)) return 'snacks';
    if (/candy|candies|toffee|lollipop|eclairs|mint|chew|pulse|mentos|alpenliebe/i.test(text)) return 'candies';
    if (/\b(drink|drinks|coke|pepsi|sprite|thums up|fanta|sting|red bull|monster|water|soda|redbull|beverage|cola|dew)\b/i.test(text)) return 'drinks';
    if (/\b(juice|juices|frooti|maaza|real|tropicana|appy|fizz)\b/i.test(text)) return 'juices';
    if (/sweet|dessert|mithai|gulab|rasgulla/i.test(text)) return 'sweets';

    return 'others';
}

function isProductInStock(p) {
    if (!p) return false;
    const stockVal = p.stock_left !== undefined && p.stock_left !== null ? Number(p.stock_left) : Number(p.stock ?? 0);
    return Boolean(p.in_stock && stockVal > 0);
}
window.isProductInStock = isProductInStock;

function buildProductCardsHTML(items, isAboveFold = false, startIndex = 0) {
    if (!items || items.length === 0) return '';
    const isWinterTheme = Boolean(typeof window !== 'undefined' && typeof window.isWinterlandThemeActive === 'function' && window.isWinterlandThemeActive());

    return items.map((p, idx) => {
        const stockLeft = p.stock_left !== undefined && p.stock_left !== null ? Number(p.stock_left) : Number(p.stock ?? 0);
        const isOutOfStock = Boolean(!p.in_stock || stockLeft <= 0);
        const isLowStock = !isOutOfStock && stockLeft > 0 && stockLeft <= 5;
        const discountPercent = (p.mrp && p.mrp > p.price) ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
        const isLcpCandidate = isAboveFold && idx === 0;
        const overallIndex = startIndex + idx;
        const catTag = classifyProductCategory(p);
        const isCookedFood = catTag === 'lpq-food' || Boolean(p.is_food_product);

        return `
        <div class="product-card-item product-detail-trigger p-2 sm:p-2.5 md:p-3 flex flex-col justify-between h-full w-full min-w-0 cursor-pointer group select-none ${isOutOfStock ? 'opacity-75' : ''}" 
             data-product-id="${p.id}" 
             data-category="${catTag}" 
             data-out-of-stock="${isOutOfStock}"
             data-discount="${discountPercent > 0 ? '1' : '0'}"
             data-initial-index="${overallIndex}"
             data-veg="${p.is_veg !== 0 ? '1' : '0'}"
             data-price="${p.price}">
            <div class="flex flex-col w-full">
                <!-- 3D Recessed Pedestal with Edge-to-Edge Product Display -->
                <div class="card-pedestal h-[104px] sm:h-[118px] md:h-[136px] rounded-xl sm:rounded-2xl relative overflow-hidden flex items-center justify-center p-0 mb-1.5 sm:mb-2 border border-[var(--glass-border)] shrink-0">
                    <!-- Veg indicator (🟢 green dot inside square) -->
                    <div class="absolute bottom-1 right-1 sm:bottom-1.5 sm:right-1.5 z-10 bg-white/95 dark:bg-slate-900/90 p-0.5 rounded-md shadow-xs border border-emerald-600/40">
                        <span class="w-3 h-3 sm:w-3.5 sm:h-3.5 border ${p.is_veg !== 0 ? 'border-emerald-600' : 'border-rose-600'} rounded-xs flex items-center justify-center p-[1px]">
                            <span class="w-1.5 h-1.5 rounded-full ${p.is_veg !== 0 ? 'bg-emerald-600' : 'bg-rose-600'}"></span>
                        </span>
                    </div>

                    <!-- Wishlist Heart Outline -->
                    <button type="button" class="wishlist-btn absolute top-1 right-1 sm:top-1.5 sm:right-1.5 z-10 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/85 dark:bg-slate-900/85 backdrop-blur-xs flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors shadow-xs" title="Save to favorites" onclick="event.stopPropagation(); this.classList.toggle('text-rose-500');">
                        <svg class="w-3 h-3 sm:w-3.5 sm:h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                    </button>

                    <!-- TOP-LEFT BADGE: Clean Single Slot with Strict Precedence (Fixes 'Out of Stock LIER' overlap) -->
                    ${isOutOfStock ? `
                    <div class="stock-badge absolute top-1 left-1 sm:top-1.5 sm:left-1.5 z-10 text-[7.5px] sm:text-[9px] font-bold px-1.5 py-0.5 rounded-md shadow-xs bg-rose-600 text-white" data-id="${p.id}">
                        Out of Stock
                    </div>
                    ` : (isLowStock ? `
                    <div class="stock-badge absolute top-1 left-1 sm:top-1.5 sm:left-1.5 z-10 text-[7.5px] sm:text-[9px] font-bold px-1.5 py-0.5 rounded-md shadow-xs bg-amber-500 text-white flex items-center gap-0.5" data-id="${p.id}">
                        Only ${stockLeft} left
                    </div>
                    ` : (isCookedFood ? `
                    <div class="absolute top-1 left-1 sm:top-1.5 sm:left-1.5 z-10 bg-gradient-to-r from-amber-600 to-orange-600 text-white text-[7.5px] sm:text-[9px] font-black px-1.5 py-0.5 rounded-md shadow-xs uppercase tracking-wider flex items-center gap-0.5 sm:gap-1">
                        <span>🍳</span>
                        <span>Cooked</span>
                    </div>
                    ` : (idx === 1 ? `
                    <div class="absolute top-1 left-1 sm:top-1.5 sm:left-1.5 z-10 bg-teal-600 text-white text-[7.5px] sm:text-[9px] font-black px-1.5 py-0.5 rounded-md shadow-xs uppercase tracking-wider">
                        Bought Earlier
                    </div>
                    ` : (discountPercent > 0 ? `
                    <div class="${isWinterTheme ? 'winterland-badge-glow' : 'diwali-badge-glow'} absolute top-1 left-1 sm:top-1.5 sm:left-1.5 z-10 text-[7.5px] sm:text-[9px] font-black px-1.5 py-0.5 rounded-md shadow-xs flex items-center gap-0.5">
                        <span>${isWinterTheme ? '❄️' : '🪔'}</span>
                        <span>${discountPercent}% OFF</span>
                    </div>
                    ` : ''))))}

                    <!-- Delivery ETA badge -->
                    <div class="absolute bottom-1 left-1 sm:bottom-1.5 sm:left-1.5 z-10 flex items-center gap-0.5 bg-slate-900/85 dark:bg-slate-800/90 text-white text-[7.5px] sm:text-[9px] font-bold px-1 sm:px-1.5 py-0.5 rounded-md backdrop-blur-xs">
                        <svg class="w-2 h-2 sm:w-2.5 sm:h-2.5 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                        <span>8m</span>
                    </div>

                    <img class="object-cover object-center w-full h-full group-hover:scale-105 transition-transform duration-300 pointer-events-none" 
                         src="${window.safeClientImageUrl(p.image_url, '/icon-192.png')}" 
                         alt="${window.escapeClientHtml(p.name)}" 
                         width="140" 
                         height="140" 
                         ${isLcpCandidate ? 'fetchpriority="high"' : 'loading="lazy"'} 
                         decoding="async" 
                         onerror="this.onerror=null; this.src='/icon-192.png';">
                </div>

                <!-- Pack Size & Cooked Indicator Pill -->
                <div class="flex items-center gap-1 mb-0.5 sm:mb-1 h-3.5 sm:h-4 overflow-hidden">
                    <span class="clay-pill text-[8.5px] sm:text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 px-1.5 py-0.2 inline-block truncate max-w-[85px] sm:max-w-none">
                        ${window.escapeClientHtml(p.size || p.unit || '1 pack')}
                    </span>
                    ${isCookedFood ? `
                    <span class="text-[7.5px] sm:text-[8.5px] font-black text-amber-500 dark:text-amber-400 bg-amber-500/15 border border-amber-500/30 px-1 py-0.2 rounded flex items-center gap-0.5 shrink-0">
                        <span>🍳</span>
                        <span>Cooked</span>
                    </span>
                    ` : ''}
                </div>

                <!-- Title (Balanced 2-line container) -->
                <h3 class="font-bold text-[11px] sm:text-xs md:text-sm text-slate-900 dark:text-slate-100 line-clamp-2 leading-tight min-h-[28px] sm:min-h-[32px] group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors overflow-hidden">
                    ${(window.escapeClientHtml ? window.escapeClientHtml(p.name) : String(p.name || ''))}${isCookedFood && !String(p.name || '').toLowerCase().includes('cooked') ? ' <span class="text-amber-500 dark:text-amber-400 font-extrabold text-[9px] sm:text-xs tracking-tight">(Cooked)</span>' : ''}
                </h3>

                <!-- Rating line (Instamart style) -->
                <div class="flex items-center gap-1 mt-0.5 text-[8.5px] sm:text-[9.5px] text-slate-500 dark:text-slate-400 font-semibold h-3 sm:h-3.5">
                    <span class="text-amber-500 font-bold">★ 4.8</span>
                    <span>(40k+)</span>
                </div>
            </div>

            <!-- Bottom Price & Action Slot (Perfect Level Horizontal Baseline) -->
            <div class="mt-auto pt-1.5 sm:pt-2 border-t border-[var(--glass-border)] flex items-center justify-between gap-1 w-full">
                <div class="flex flex-col min-w-0 justify-center leading-none">
                    <div class="flex items-baseline gap-1 leading-none">
                        <span class="text-xs sm:text-sm md:text-base font-black text-slate-900 dark:text-white tracking-tight">₹${p.price}</span>
                        ${p.mrp && p.mrp > p.price ? `<span class="text-[8px] sm:text-[9px] md:text-[10px] text-slate-400 line-through leading-none">₹${p.mrp}</span>` : ''}
                    </div>
                    <div class="h-2.5 sm:h-3 flex items-center mt-0.5">
                        ${discountPercent > 0 ? `
                        <span class="text-[8px] sm:text-[8.5px] font-extrabold text-amber-500 dark:text-amber-400 leading-none truncate">${discountPercent}% OFF</span>
                        ` : `
                        <span class="text-[8px] sm:text-[8.5px] opacity-0 select-none leading-none">&nbsp;</span>
                        `}
                    </div>
                </div>

                <div class="product-action-slot shrink-0" data-id="${p.id}" data-out-of-stock="${isOutOfStock}" data-stock-left="${stockLeft}">
                    ${isOutOfStock ? `
                    <span class="clay-pill text-[8.5px] sm:text-[10px] font-bold text-slate-400 px-2 sm:px-2.5 py-1 rounded-lg cursor-not-allowed select-none flex items-center justify-center">
                        Out
                    </span>
                    ` : `
                    <button type="button" class="add-to-cart-btn uppercase" data-id="${p.id}" data-stock-left="${stockLeft}">ADD</button>
                    `}
                </div>
            </div>
        </div>
        `;
    }).join('');
}

function buildWinterSpecialCardsHTML(items) {
    if (!items || items.length === 0) return '';
    return items.map((p, idx) => {
        const stockLeft = p.stock_left !== undefined && p.stock_left !== null ? Number(p.stock_left) : Number(p.stock ?? 0);
        const isOutOfStock = Boolean(!p.in_stock || stockLeft <= 0);
        const isLowStock = !isOutOfStock && stockLeft > 0 && stockLeft <= 5;
        const discountPercent = (p.mrp && p.mrp > p.price) ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
        const catTag = classifyProductCategory(p);
        const isCookedFood = catTag === 'lpq-food' || Boolean(p.is_food_product);
        const safeName = window.escapeClientHtml ? window.escapeClientHtml(p.name) : String(p.name || '');

        const topBadge = isOutOfStock
            ? `<div class="stock-badge absolute top-1.5 left-1.5 z-10 text-[8px] sm:text-[9.5px] font-black px-2 py-0.5 rounded-full bg-rose-600 text-white shadow-sm" data-id="${p.id}">Out of Stock</div>`
            : (isCookedFood
                ? `<div class="absolute top-1.5 left-1.5 z-10 text-[8px] sm:text-[9.5px] font-black px-2 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-sm">Hot &amp; Fresh</div>`
                : (isLowStock
                    ? `<div class="stock-badge absolute top-1.5 left-1.5 z-10 text-[8px] sm:text-[9.5px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-white shadow-sm" data-id="${p.id}">Only ${stockLeft} left</div>`
                    : (discountPercent > 0
                        ? `<div class="absolute top-1.5 left-1.5 z-10 text-[8px] sm:text-[9.5px] font-black px-2 py-0.5 rounded-full bg-sky-600 text-white shadow-sm">${discountPercent}% OFF</div>`
                        : '')));

        return `
        <div class="product-card-item wl-special-card product-detail-trigger rounded-2xl overflow-hidden flex flex-col justify-between shrink-0 w-[calc((100%-16px)/3)] md:w-auto snap-start cursor-pointer select-none ${isOutOfStock ? 'opacity-75' : ''}"
             data-product-id="${p.id}"
             data-category="${catTag}"
             data-out-of-stock="${isOutOfStock}"
             data-discount="${discountPercent > 0 ? '1' : '0'}"
             data-initial-index="${idx}"
             data-veg="${p.is_veg !== 0 ? '1' : '0'}"
             data-price="${p.price}">
            <div class="wl-special-photo-box relative h-24 sm:h-28 md:h-32 w-full flex items-center justify-center overflow-hidden p-0">
                ${topBadge}
                <img class="object-cover object-center w-full h-full transition-transform duration-300 group-hover:scale-105 pointer-events-none"
                     src="${window.safeClientImageUrl(p.image_url, '/icon-192.png')}"
                     alt="${safeName}"
                     loading="eager"
                     decoding="async"
                     onerror="this.onerror=null; this.src='/icon-192.png';">
            </div>
            <div class="p-2 sm:p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                <h3 class="font-bold text-[10.5px] sm:text-xs text-slate-900 line-clamp-2 leading-tight min-h-[26px] sm:min-h-[30px]">${safeName}</h3>
                <div class="flex items-center justify-between gap-1 pt-0.5">
                    <div class="flex items-baseline gap-1 min-w-0">
                        <span class="text-xs sm:text-sm font-black text-slate-900 tracking-tight">₹${p.price}</span>
                        ${p.mrp && p.mrp > p.price ? `<span class="text-[9px] sm:text-[10px] text-slate-400 line-through">₹${p.mrp}</span>` : ''}
                    </div>
                    <div class="product-action-slot shrink-0" data-id="${p.id}" data-out-of-stock="${isOutOfStock}" data-stock-left="${stockLeft}">
                        ${isOutOfStock ? `
                        <span class="clay-pill text-[8.5px] font-bold text-slate-400 px-2 py-0.5 rounded-full cursor-not-allowed select-none">Out</span>
                        ` : `
                        <button type="button" class="add-to-cart-btn uppercase" aria-label="Add ${safeName} to cart" data-id="${p.id}" data-stock-left="${stockLeft}">ADD</button>
                        `}
                    </div>
                </div>
            </div>
        </div>`;
    }).join('');
}

const HOME_GRADIENT_THEMES = {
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

const DEFAULT_HOME_BANNERS = [
    {
        id: 'banner_default_1',
        type: 'campus_promotion',
        title: 'Corridor Express Snacks & Munchies',
        subtitle: "Quick's instant food, chilled drinks, and snacks delivered right to your hostel room door in 3 minutes.",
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
        type: 'campus_promotion',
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
        type: 'campus_promotion',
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
        type: 'campus_promotion',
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

// ============================================================
// UNIVERSAL BANNER TARGET CLICK & NAVIGATION HANDLER
// ============================================================
window.handleBannerTargetClick = function (targetUrl, event) {
    if (event) {
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
    }

    // Guard: ignore accidental clicks right after dragging or swiping the carousel
    if (window.__carouselSwipedTimestamp && (Date.now() - window.__carouselSwipedTimestamp < 400)) {
        return false;
    }

    let url = (targetUrl || '').trim();
    if (!url) {
        url = '#shop-catalog-section';
    }

    // 1. WhatsApp, Protocol, and External Web links
    const isTelOrMail = /^(tel:|mailto:|whatsapp:)/i.test(url);
    const isWhatsAppShort = /^wa\.me\//i.test(url) || /^api\.whatsapp\.com\//i.test(url);
    const isExternalHttp = /^(https?:|\/\/)/i.test(url) || isWhatsAppShort;

    if (isWhatsAppShort) {
        url = 'https://' + url;
    }

    if (isTelOrMail) {
        window.location.href = url;
        return;
    }

    if (isExternalHttp) {
        try {
            const parsedUrl = new URL(url, window.location.origin);
            if (!['https:', 'http:'].includes(parsedUrl.protocol)) return;
            const hostLower = parsedUrl.hostname.toLowerCase();
            const isAllowedExternalHost = (
                parsedUrl.origin === window.location.origin ||
                hostLower === 'wa.me' ||
                hostLower.endsWith('.whatsapp.com') ||
                hostLower === 'lpuquick.in' ||
                hostLower.endsWith('.lpuquick.in') ||
                hostLower.endsWith('.lpuquick.vercel.app') ||
                hostLower === 'maps.google.com' ||
                hostLower === 'maps.app.goo.gl'
            );
            if (!isAllowedExternalHost) {
                console.warn('[Banner Security]: Blocked unallowlisted external banner URL host:', hostLower);
                return;
            }
            const newWin = window.open(parsedUrl.toString(), '_blank', 'noopener,noreferrer');
            if (!newWin || newWin.closed || typeof newWin.closed === 'undefined') {
                window.location.href = parsedUrl.toString();
            }
        } catch (e) { }
        return;
    }

    // 2. In-Page Section Anchors on Current Page (e.g. #shop-catalog-section)
    const cleanAnchorId = url.replace(/^[#/]+/, '');
    const isAnchorRequest = url.startsWith('#') && !url.startsWith('#/');
    const targetEl = document.getElementById(cleanAnchorId) || (isAnchorRequest ? document.querySelector(url) : null);

    if (targetEl) {
        const headerOffset = 76;
        const elementPosition = targetEl.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
        window.scrollTo({
            top: Math.max(0, offsetPosition),
            behavior: 'smooth'
        });

        // Subtle focus highlight ring
        targetEl.classList.add('ring-2', 'ring-emerald-500/60', 'transition-all');
        setTimeout(() => {
            targetEl.classList.remove('ring-2', 'ring-emerald-500/60');
        }, 1500);
        return;
    }

    // 3. Category Filter Shortcuts (e.g. category:chips, cat:chips, #cat-drinks, chips)
    const catMatch = url.match(/^(category:|cat:|#cat-)?(all|chips|biscuits|namkeen|chocolates|instant|snacks|bakery|sweets|candies|drinks|juices|popcorn|others)$/i);
    if (catMatch) {
        const catId = catMatch[2].toLowerCase();
        if (typeof window.selectHomeCategory === 'function') {
            window.selectHomeCategory(catId);
        } else {
            const catBtn = document.querySelector(`[data-cat-id="${catId}"]`);
            if (catBtn) catBtn.click();
        }
        const catalogSec = document.getElementById('shop-catalog-section');
        if (catalogSec) {
            const headerOffset = 76;
            const offsetPosition = catalogSec.getBoundingClientRect().top + window.pageYOffset - headerOffset;
            window.scrollTo({ top: Math.max(0, offsetPosition), behavior: 'smooth' });
        }
        return;
    }

    // 4. Anchor on Home Page when currently on another page
    if (cleanAnchorId === 'shop-catalog-section' || cleanAnchorId === 'home-main-products-grid') {
        sessionStorage.setItem('lpuquick_pending_scroll', cleanAnchorId);
        window.location.hash = '#/';
        return;
    }

    // 5. SPA Route Navigation (e.g. #/categories, /categories, categories, #/flow-assist, etc.)
    let routePath = url;
    if (routePath.startsWith('#/')) {
        routePath = routePath.slice(2);
    } else if (routePath.startsWith('#')) {
        routePath = routePath.slice(1);
    } else if (routePath.startsWith('/')) {
        routePath = routePath.slice(1);
    }

    const targetHash = '#/' + (routePath || '');
    if (window.location.hash === targetHash) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (typeof window.router === 'function') window.router();
    } else {
        window.location.hash = targetHash;
    }
};

function renderHomeBannerSlideHTML(poster, index) {
    const isStoreAnnounce = poster.type === 'store_announce' || poster.poster_type === 'store_announce' || (poster.image_url && (poster.is_full_poster || (!poster.subtitle && !poster.pill && !poster.badge)));
    const rawLinkUrl = poster.link_url || '#shop-catalog-section';
    const safeHref = window.safeClientHref ? window.safeClientHref(rawLinkUrl, '#shop-catalog-section') : '#shop-catalog-section';
    const escapedLinkUrl = window.escapeClientHtml(rawLinkUrl);
    const safeJsUrl = window.escapeClientJsArg ? window.escapeClientJsArg(rawLinkUrl) : window.escapeClientHtml(rawLinkUrl);
    const isExternal = /^(https?:|wa\.me|tel:|mailto:|whatsapp:)/i.test(rawLinkUrl);
    const hrefAttr = isExternal ? safeHref : 'javascript:void(0);';
    const targetAttr = isExternal ? 'target="_blank" rel="noopener noreferrer"' : '';
    const imageUrl = poster.image_url ? poster.image_url : '';
    const linkText = window.escapeClientHtml(poster.link_text || 'Shop Now');
    const showButton = poster.show_button !== false && Boolean(poster.link_text && poster.link_text.trim() !== '');

    // 1. STORE ANNOUNCE MODE (Full uploaded announcement banner - complete uncropped aspect-ratio image)
    if (isStoreAnnounce && imageUrl) {
        return `
            <div class="hero-carousel-slide hero-carousel-slide-announce flex-shrink-0 cursor-pointer"
                onclick="window.handleBannerTargetClick('${safeJsUrl}', event)"
                data-link-url="${escapedLinkUrl}"
                role="button"
                tabindex="0"
                style="min-width: 100% !important; max-width: 100% !important; flex-shrink: 0 !important; width: 100% !important; height: auto !important; min-height: 0 !important; box-sizing: border-box !important; position: relative !important; overflow: hidden; border-radius: inherit; padding: 0 !important; display: flex !important; align-items: center; justify-content: center;">
                
                <!-- Complete Uploaded Announcement Banner (Original aspect ratio, no zoom/crop/stretch) -->
                <img src="${window.safeClientImageUrl(imageUrl, '')}" alt="${window.escapeClientHtml(poster.title || 'Store Announcement')}" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" class="announce-img block w-full h-auto object-contain object-center" style="width: 100%; height: auto; max-width: 100%; max-height: 75vh; object-fit: contain; object-position: center; display: block; border-radius: inherit;" onerror="this.style.display='none'">
                
                <!-- One Action Button -->
                ${showButton ? `
                    <div class="absolute bottom-3 left-3 sm:bottom-4 sm:left-6 z-10 pointer-events-auto">
                        <a href="${hrefAttr}" ${targetAttr}
                            onclick="window.handleBannerTargetClick('${safeJsUrl}', event)" 
                            class="clay-btn text-xs sm:text-sm px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-full inline-flex items-center gap-1.5 shadow-xl hover:scale-105 active:scale-95 transition-all cursor-pointer font-black"
                            style="background: #ffffff !important; color: #0f172a !important; font-weight: 900 !important; border: 1px solid rgba(255,255,255,0.7) !important;">
                            <span style="color: #0f172a !important; font-weight: 900 !important;">${linkText}</span>
                            <svg class="w-3.5 h-3.5" style="color: #0f172a !important;" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>
                        </a>
                    </div>
                ` : ''}
            </div>`;
    }

    // 2. CAMPUS PROMOTION MODE (Picture 1 style: styled gradient card with badges, bold headline, and CTA button)
    const title = window.escapeClientHtml(poster.title || 'Campus Promotion');
    const pill = window.escapeClientHtml(poster.pill || '');
    const badge = window.escapeClientHtml(poster.badge || '');
    const subtitle = window.escapeClientHtml(poster.subtitle || '');
    const keys = ['purple', 'emerald', 'amber', 'cyan'];
    const themeKey = (poster.gradient && HOME_GRADIENT_THEMES[poster.gradient])
        ? poster.gradient
        : keys[index % keys.length];
    const theme = HOME_GRADIENT_THEMES[themeKey] || HOME_GRADIENT_THEMES.purple;

    return `
        <div class="hero-carousel-slide hero-carousel-slide-promo flex-shrink-0 cursor-pointer h-[190px] sm:h-60 md:h-72"
            onclick="window.handleBannerTargetClick('${safeJsUrl}', event)"
            data-link-url="${escapedLinkUrl}"
            role="button"
            tabindex="0"
            style="min-width: 100% !important; max-width: 100% !important; flex-shrink: 0 !important; width: 100% !important; box-sizing: border-box !important; position: relative !important; padding: 1.15rem 1.15rem 2rem 1.15rem; display: flex; flex-direction: column; justify-content: space-between; color: #ffffff; overflow: hidden; background: ${theme.bg};">
            
            ${imageUrl ? `
                <img src="${window.safeClientImageUrl(imageUrl, '')}" alt="${window.escapeClientHtml(title)}" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" class="absolute inset-0 w-full h-full object-cover z-0 transition-transform duration-700 hover:scale-105" style="filter: brightness(0.72);" onerror="this.style.display='none'">
                <div class="absolute inset-0 bg-gradient-to-r from-black/85 via-black/45 to-transparent z-[1]"></div>
            ` : ''}

            <div class="space-y-1 max-w-lg z-10 relative pointer-events-none">
                <div class="flex items-center gap-1.5 flex-wrap">
                    ${pill ? `
                        <span class="clay-pill px-2 py-0.5 text-[9px] sm:text-[10px] font-black ${theme.pillClass} flex items-center gap-1 backdrop-blur-md rounded-full">
                            ${theme.dot || ''}
                            <span>${pill}</span>
                        </span>` : ''}
                    ${badge ? `
                        <span class="liquid-badge text-[9px] sm:text-[10px] font-black px-2 py-0.5 shadow-sm ${theme.badgeClass} backdrop-blur-md rounded-full">
                            ${badge}
                        </span>` : ''}
                </div>
                <h2 class="text-sm sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-snug sm:leading-tight drop-shadow-sm line-clamp-1 sm:line-clamp-2">
                    ${title}
                </h2>
                ${subtitle ? `
                    <p class="text-[10.5px] sm:text-sm ${theme.subtitleClass} font-medium leading-snug sm:leading-relaxed max-w-md line-clamp-1 sm:line-clamp-2">
                        ${subtitle}
                    </p>` : ''}
            </div>

            <div class="z-10 relative flex items-center gap-2 flex-wrap pb-0.5">
                <a href="${hrefAttr}" ${targetAttr}
                    onclick="window.handleBannerTargetClick('${safeJsUrl}', event)" 
                    class="clay-btn text-[11px] sm:text-xs px-3 py-1.5 sm:px-4 sm:py-2 rounded-full inline-flex items-center gap-1.5 shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer font-bold"
                    style="background: #ffffff !important; color: ${theme.btnColor} !important; font-weight: 800 !important;">
                    <span style="color: ${theme.btnColor} !important; font-weight: 800 !important;">${linkText}</span>
                    <svg class="w-3 h-3 sm:w-3.5 sm:h-3.5" style="color: ${theme.btnColor} !important;" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>
                </a>
                ${poster.has_assistant_btn ? `
                    <a href="#/flow-assist" onclick="event.stopPropagation()" class="clay-pill bg-white/20 text-white font-bold text-[10px] sm:text-xs px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-full inline-flex items-center gap-1 hover:bg-white/30 backdrop-blur-md border border-white/25 transition-all">
                        <span class="text-amber-300 font-bold">✨</span>
                        <span>AI Assistant</span>
                    </a>
                ` : ''}
            </div>
        </div>`;
}

window.pages.home = async function () {
    const effectiveUserId = (typeof window.getEffectiveUserId === 'function' ? window.getEffectiveUserId() : window.CURRENT_USER_ID) || null;
    let data = null;
    let productsRes = null;
    try {
        data = await window.api.fetchHome(effectiveUserId);
        if (!data?.all_products || data.all_products.length === 0) {
            productsRes = await window.api.fetchProducts();
        }
    } catch (e) {
        console.warn('Home data load warning:', e);
    }

    let allProductsFromApi = (data?.all_products && data.all_products.length > 0)
        ? data.all_products
        : ((productsRes?.products && productsRes.products.length > 0) ? productsRes.products : (data?.products || []));

    if ((!allProductsFromApi || allProductsFromApi.length === 0) && window.__cachedProducts && window.__cachedProducts.size > 0) {
        allProductsFromApi = Array.from(window.__cachedProducts.values());
    }

    const inStockProducts = allProductsFromApi.filter(p => {
        return Boolean(p.in_stock && Number(p.stock_left) > 0);
    });

    const buyAgain = (data?.buy_again || []).filter(p => Boolean(p.in_stock && Number(p.stock_left) > 0));
    const isPersonalizedBuyAgain = Boolean(data?.is_personalized_buy_again);

    // Compute category product counts
    const categoryCounts = {};
    STORE_CATEGORIES.forEach(c => { categoryCounts[c.id] = 0; });
    inStockProducts.forEach(p => {
        const cat = classifyProductCategory(p);
        if (categoryCounts[cat] !== undefined) {
            categoryCounts[cat]++;
        } else {
            categoryCounts['others']++;
        }
    });
    categoryCounts['all'] = inStockProducts.length;

    // In-Stock Category collections for secondary shelves when 'all' is selected
    const biscuits = inStockProducts.filter(p => classifyProductCategory(p) === 'biscuits');
    const chips = inStockProducts.filter(p => classifyProductCategory(p) === 'chips');
    const chocolates = inStockProducts.filter(p => classifyProductCategory(p) === 'chocolates');
    const instantFood = inStockProducts.filter(p => classifyProductCategory(p) === 'lpq-food');
    const snacks = inStockProducts.filter(p => classifyProductCategory(p) === 'snacks');

    // isProductInStock declared at top-level

    // Order products: In-Stock items first, followed by Out-of-Stock items so all items are searchable
    const sortedCatalogProducts = [...allProductsFromApi].sort((a, b) => {
        const aInStock = isProductInStock(a) ? 1 : 0;
        const bInStock = isProductInStock(b) ? 1 : 0;
        return bInStock - aInStock;
    });

    // Number of products beside the vertical category rail: 10 on mobile (5 rows x 2 cols) to completely fill rail height with zero gap on all screens, 12 on tablet, 16 on desktop
    const INITIAL_BESIDE_RAIL_LIMIT = (typeof window !== 'undefined' && window.innerWidth < 640) ? 10 : ((typeof window !== 'undefined' && window.innerWidth < 1024) ? 12 : 16);
    const initialBesideRailProducts = sortedCatalogProducts.slice(0, INITIAL_BESIDE_RAIL_LIMIT);
    const initialRemainingProducts = sortedCatalogProducts.slice(INITIAL_BESIDE_RAIL_LIMIT);

    const besideRailProductCards = buildProductCardsHTML(initialBesideRailProducts, true, 0);
    const remainingProductCards = buildProductCardsHTML(initialRemainingProducts, false, INITIAL_BESIDE_RAIL_LIMIT);

    const sortInStockFirst = (items) => [...items].sort((a, b) => {
        const aInStock = isProductInStock(a) ? 1 : 0;
        const bInStock = isProductInStock(b) ? 1 : 0;
        return bInStock - aInStock;
    });

    const foodItemsList = sortInStockFirst(allProductsFromApi.filter(p => classifyProductCategory(p) === 'lpq-food'));
    const instantFoodCards = buildProductCardsHTML(foodItemsList);
    const highlightedFoodCards = buildProductCardsHTML(foodItemsList);
    const hasFoodProducts = foodItemsList.length > 0;
    const biscuitCards = buildProductCardsHTML(sortInStockFirst(allProductsFromApi.filter(p => classifyProductCategory(p) === 'biscuits')));
    const chipCards = buildProductCardsHTML(sortInStockFirst(allProductsFromApi.filter(p => classifyProductCategory(p) === 'chips')));
    const chocolateCards = buildProductCardsHTML(sortInStockFirst(allProductsFromApi.filter(p => classifyProductCategory(p) === 'chocolates')));
    const snackCards = buildProductCardsHTML(sortInStockFirst(allProductsFromApi.filter(p => classifyProductCategory(p) === 'snacks')));

    const address = getHomeHostelDisplayName();
    const isWinter = Boolean(typeof window !== 'undefined' && typeof window.isWinterlandThemeActive === 'function' && window.isWinterlandThemeActive());
    const inStockFoodItems = foodItemsList.filter(p => isProductInStock(p));
    const winterSpecialPool = [
        ...inStockFoodItems,
        ...inStockProducts.filter(p => !inStockFoodItems.some(f => f.id === p.id)),
        ...foodItemsList.filter(p => !inStockFoodItems.some(f => f.id === p.id))
    ];
    const winterSpecialItems = winterSpecialPool.slice(0, 6);
    const winterSpecialCardsHTML = isWinter ? buildWinterSpecialCardsHTML(winterSpecialItems) : '';
    const liveDeliveryEta = data?.delivery_time || (hasFoodProducts ? '5–11 mins' : '3 mins');
    let liveHandlingFee = 3;
    try {
        const cfg = window.latestCheckoutSettings || JSON.parse(localStorage.getItem('lpuquick_checkout_settings') || 'null');
        if (cfg && cfg.handling_fee !== undefined && cfg.handling_fee !== null) {
            liveHandlingFee = Number(cfg.handling_fee);
        }
    } catch (e) { }
    const mobileQuickCats = [
        { id: 'lpq-food', label: 'Instant Food', wlImg: '/img/wl-cat-food.png', catObj: STORE_CATEGORIES.find(c => c.id === 'lpq-food') },
        { id: 'snacks', label: 'Snacks', wlImg: '/img/wl-cat-snacks.png', catObj: STORE_CATEGORIES.find(c => c.id === 'snacks') },
        { id: 'drinks', label: 'Beverages', wlImg: '/img/wl-cat-drinks.png', catObj: STORE_CATEGORIES.find(c => c.id === 'drinks') },
        { id: 'others', label: 'Essentials', wlImg: '/img/wl-cat-essentials.png', catObj: STORE_CATEGORIES.find(c => c.id === 'others') }
    ];

    // Prepare promotional carousel banners (support dynamically added admin posters & gradients)
    let bannerList = (data?.banners && Array.isArray(data.banners) && data.banners.length > 0)
        ? data.banners
        : null;
    if (data && Array.isArray(data.all_products) && typeof window !== 'undefined') {
        window.__homeBannersLastSyncedAt = Date.now();
    }

    try {
        const cached = localStorage.getItem('lpuquick_active_banners');
        if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) {
                bannerList = parsed;
            }
        }
    } catch (e) { }

    let activeBanners = [];
    if (Array.isArray(bannerList) && bannerList.length > 0) {
        activeBanners = bannerList.filter(b => b.is_active !== false);
    }

    if (activeBanners.length === 0 && (!bannerList || bannerList.length === 0)) {
        activeBanners = DEFAULT_HOME_BANNERS;
    }

    activeBanners.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    const carouselSlidesHTML = activeBanners.map(renderHomeBannerSlideHTML).join('');
    const carouselDotsHTML = activeBanners.map((_, idx) => `
        <button type="button" class="hero-carousel-dot ${idx === 0 ? 'active' : ''}" data-slide-index="${idx}" aria-label="Slide ${idx + 1}"></button>
    `).join('');

    const buyAgainCards = buyAgain.map(p => {
        const stockLeft = p.stock_left !== undefined && p.stock_left !== null ? Number(p.stock_left) : 0;
        const isOutOfStock = !p.in_stock || stockLeft <= 0;
        return `
        <div class="flex-none w-40 sm:w-48 snap-start product-card-item p-3.5 product-detail-trigger cursor-pointer flex flex-col justify-between ${isOutOfStock ? 'opacity-75' : ''}" data-product-id="${window.escapeClientHtml(p.id)}" data-out-of-stock="${isOutOfStock}">
            <div>
                <div class="card-pedestal h-28 sm:h-32 rounded-xl mb-2.5 relative overflow-hidden flex items-center justify-center p-0">
                    <div class="stock-badge absolute top-2 left-2 z-10 text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm ${isOutOfStock ? 'bg-rose-600 text-white block' : 'hidden'}" data-id="${window.escapeClientHtml(p.id)}" style="${!isOutOfStock ? 'display: none;' : ''}">
                        ${isOutOfStock ? 'Out of Stock' : ''}
                    </div>
                    <img class="object-cover object-center w-full h-full" 
                         src="${window.safeClientImageUrl(p.image_url, 'https://images.unsplash.com/photo-1568651316335-714a806283db?w=300&auto=format&q=75')}" 
                         alt="${window.escapeClientHtml(p.name)}" 
                         width="110" 
                         height="110" 
                         loading="lazy" 
                         decoding="async" 
                         onerror="this.src='https://images.unsplash.com/photo-1568651316335-714a806283db?w=300&auto=format&q=75'">
                </div>
                <p class="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">${window.escapeClientHtml(p.name)}</p>
                <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">${window.escapeClientHtml(p.size || p.unit || '1 unit')}</p>
            </div>
            <div class="flex justify-between items-center mt-2.5 pt-2 border-t border-[var(--glass-border)]">
                <p class="text-xs font-black text-slate-900 dark:text-white">₹${Number(p.price || 0)}</p>
                <div class="product-action-slot" data-id="${window.escapeClientHtml(p.id)}" data-out-of-stock="${isOutOfStock}" data-stock-left="${stockLeft}">
                    ${isOutOfStock ? `
                    <span class="clay-pill text-[9px] font-bold text-slate-400 px-2.5 py-0.5 rounded-full cursor-not-allowed select-none">
                        Out
                    </span>
                    ` : `
                    <button type="button" class="add-to-cart-btn uppercase text-[10px] px-3 py-1" data-id="${window.escapeClientHtml(p.id)}" data-stock-left="${stockLeft}">ADD</button>
                    `}
                </div>
            </div>
        </div>
    `;
    }).join('');

    const mobileSmartBannerHTML = `
    <!-- Sticky Mobile Web Smart App Banner (Industry standard for mobile web) -->
    <div id="home-mobile-smart-banner" onclick="window.showInstallPrompt()" class="btn-install-app sm:hidden w-full ${isWinter ? 'rounded-2xl bg-sky-950/95 border border-sky-200/40' : 'bg-slate-900 border-b border-emerald-500/30'} text-white px-3.5 py-2 flex items-center justify-between gap-2 shadow-lg z-50 cursor-pointer">
        <div class="flex items-center gap-2.5 min-w-0">
            <img src="/icon-192.png" class="w-8 h-8 rounded-xl object-cover shadow-xs border border-white/20 shrink-0" alt="LPUQuick">
            <div class="truncate">
                <p class="text-[11px] font-black text-white leading-tight flex items-center gap-1.5">
                    <span>LPUQuick Mobile App</span>
                    <span class="text-[9px] ${isWinter ? 'bg-sky-500' : 'bg-emerald-500'} text-white font-black px-1.5 py-0.2 rounded-full">REAL APK</span>
                </p>
                <p class="text-[10px] ${isWinter ? 'text-sky-300' : 'text-emerald-400'} font-bold truncate">⚡ 1-Tap &amp; APK Download for Mobiles</p>
            </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
            <button type="button" onclick="event.stopPropagation(); window.showInstallPrompt()" class="${isWinter ? 'bg-sky-500 hover:bg-sky-600' : 'bg-emerald-500 hover:bg-emerald-600'} active:scale-95 text-white font-black text-[11px] px-3.5 py-1 rounded-full shadow-md flex items-center gap-1 cursor-pointer transition-all">
                <svg class="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                <span>INSTALL</span>
            </button>
            <button type="button" onclick="event.stopPropagation(); this.closest('#home-mobile-smart-banner').remove()" class="text-slate-400 hover:text-white p-0.5 cursor-pointer" title="Close">
                <svg class="w-4 h-4 text-slate-400 hover:text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
        </div>
    </div>`;

    const promoCarouselHTML = `
        <!-- ============================================================
             NEXT-GEN PROMOTIONAL BANNER CAROUSEL (SWIPEABLE & AUTO-SLIDING)
             ============================================================ -->
        <section class="hero-carousel-container relative overflow-hidden w-full rounded-3xl" id="hero-banner-carousel" style="position: relative; overflow: hidden; width: 100%; border-radius: 1.5rem; user-select: none; box-shadow: 0 10px 30px -5px rgba(0, 0, 0, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.06); touch-action: pan-y pinch-zoom;">
            <button type="button" class="hero-carousel-arrow hero-carousel-prev hidden sm:flex" id="carousel-prev-btn" aria-label="Previous Slide">
                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"></path></svg>
            </button>
            <button type="button" class="hero-carousel-arrow hero-carousel-next hidden sm:flex" id="carousel-next-btn" aria-label="Next Slide">
                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"></path></svg>
            </button>
            <div class="hero-carousel-track flex flex-row flex-nowrap w-full" id="carousel-track" style="display: flex !important; flex-direction: row !important; flex-wrap: nowrap !important; align-items: flex-start !important; width: 100% !important; transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1) !important; will-change: transform !important;">
                ${carouselSlidesHTML}
            </div>
            <div class="hero-carousel-dots" id="carousel-dots">
                ${carouselDotsHTML}
            </div>
        </section>`;

    const bentoHighlightsHTML = `
        <!-- Bento Highlights Row (Flat ₹0 & Discreet Packaging) -->
        <section class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4" id="home-bento-highlights">
            <div class="bento-tile p-4 sm:p-5 flex items-center justify-between gap-3" style="background: radial-gradient(circle at 10% 50%, ${isWinter ? 'rgba(14, 165, 233, 0.18)' : 'rgba(245, 158, 11, 0.18)'}, transparent 70%), var(--glass-bg);">
                <div class="space-y-1">
                    <span class="liquid-badge text-[9px] font-black px-2 py-0.5">CAMPUS PERK</span>
                    <h3 class="text-sm font-black text-slate-900 dark:text-white tracking-tight">Zero Delivery Fees Forever</h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 font-medium">Free 3-minute delivery to any room.</p>
                </div>
                <div class="w-10 h-10 rounded-2xl clay-card ${isWinter ? 'text-sky-500' : 'text-amber-500'} flex items-center justify-center shrink-0 shadow-xs">
                    <span class="material-symbols-outlined text-xl">local_shipping</span>
                </div>
            </div>
            <div class="bento-tile p-4 sm:p-5 flex items-center justify-between gap-3" style="background: radial-gradient(circle at 90% 50%, rgba(6, 182, 212, 0.18), transparent 70%), var(--glass-bg);">
                <div class="space-y-1">
                    <span class="clay-pill px-2.5 py-0.5 text-[9px] font-bold text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border border-cyan-500/25">100% PRIVATE</span>
                    <h3 class="text-sm font-black text-slate-900 dark:text-white tracking-tight">Discreet Opaque Packaging</h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 font-medium">Sealed bags for complete privacy.</p>
                </div>
                <div class="w-10 h-10 rounded-2xl clay-card text-cyan-500 flex items-center justify-center shrink-0 shadow-xs">
                    <span class="material-symbols-outlined text-xl">shield</span>
                </div>
            </div>
        </section>`;

    const inFeedInstallCardHTML = `
        <!-- Download Notification Style App Install Banner (Placed Near Top Above Product Catalog) -->
        <section id="home-install-app-card" class="btn-install-app rounded-2xl border ${isWinter ? 'border-sky-300/55 text-white shadow-[0_10px_28px_-4px_rgba(2,18,46,0.55)]' : 'border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-emerald-600/15 dark:from-emerald-950/40 dark:to-teal-950/30'} backdrop-blur-xl px-3 py-2 flex items-center justify-between gap-2 transition-all cursor-pointer select-none" ${isWinter ? 'style="background: linear-gradient(135deg, rgba(6, 25, 62, 0.96) 0%, rgba(15, 52, 110, 0.94) 100%);"' : ''} onclick="window.showInstallPrompt()">
            <div class="flex items-center gap-2.5 min-w-0">
                <img src="/logo.png" alt="LPUQuick" class="w-9 h-9 rounded-xl object-cover border ${isWinter ? 'border-sky-200/45' : 'border-emerald-500/30'} shadow-sm shrink-0">
                <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                        <span class="text-xs sm:text-sm font-black ${isWinter ? 'text-white' : 'text-slate-900 dark:text-white'} truncate">LPUQuick Real App</span>
                        <span class="whitespace-nowrap shrink-0 text-[8.5px] font-black px-1.5 py-0.5 rounded-full ${isWinter ? 'bg-sky-500 text-white' : 'bg-emerald-500 text-white'}">APK</span>
                    </div>
                    <p class="text-[10px] sm:text-xs ${isWinter ? 'text-sky-200' : 'text-slate-600 dark:text-slate-300'} font-semibold truncate">
                        ⚡ 1-Tap &amp; APK Download • Instant drop
                    </p>
                </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="event.stopPropagation(); window.showInstallPrompt()" class="${isWinter ? 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500' : 'bg-emerald-600 hover:bg-emerald-500'} active:scale-95 text-white px-2.5 sm:px-3.5 py-1.5 rounded-full font-black text-[11px] shadow-md flex items-center gap-1 cursor-pointer transition-all">
                    <svg class="w-3.5 h-3.5 text-white shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                    <span>Install</span>
                </button>
                <button type="button" onclick="event.stopPropagation(); document.getElementById('home-install-app-card')?.remove()" class="p-1 rounded-full ${isWinter ? 'text-sky-200 hover:text-white hover:bg-white/10' : 'text-slate-400 hover:text-slate-700'}" title="Dismiss" aria-label="Dismiss install banner">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
            </div>
        </section>`;

    const promoCarouselBentoInstallHTML = `${promoCarouselHTML}\n${bentoHighlightsHTML}\n${inFeedInstallCardHTML}`;

    return `
<div class="min-h-screen ${isWinter ? 'pb-28 sm:pb-24 pb-[calc(7.5rem+env(safe-area-inset-bottom,16px))]' : 'pb-52 sm:pb-40 pb-[calc(13rem+env(safe-area-inset-bottom,24px))]'}">
    ${isWinter ? '' : mobileSmartBannerHTML}

    ${isWinter ? '' : `
    <!-- Shubh Diwali Festive Announcement Ribbon (GPU accelerated, ultra light) -->
    <div id="diwali-top-ribbon" class="diwali-top-toran w-full text-white text-[10px] sm:text-xs font-black py-1.5 px-3 text-center flex items-center justify-center gap-2 sm:gap-3.5 shadow-md uppercase tracking-wider select-none relative z-40">
        <span class="diwali-live-diya" aria-hidden="true">
            <svg viewBox="0 0 28 28" class="w-4 h-4 sm:w-5 sm:h-5">
                <defs>
                    <linearGradient id="diyaPotGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#b45309"/>
                        <stop offset="60%" stop-color="#78350f"/>
                        <stop offset="100%" stop-color="#451a03"/>
                    </linearGradient>
                    <linearGradient id="diyaRimGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stop-color="#f59e0b"/>
                        <stop offset="50%" stop-color="#fde047"/>
                        <stop offset="100%" stop-color="#ea580c"/>
                    </linearGradient>
                    <linearGradient id="diyaFlameGrad" x1="0" y1="1" x2="0" y2="0">
                        <stop offset="0%" stop-color="#ea580c"/>
                        <stop offset="45%" stop-color="#f59e0b"/>
                        <stop offset="85%" stop-color="#fde047"/>
                        <stop offset="100%" stop-color="#ffffff"/>
                    </linearGradient>
                </defs>
                <path d="M3 15C3 21 8 24 14 24C20 24 25 21 25 15C25 14 23 13 20 13C14 13 8 13 3 15Z" fill="url(#diyaPotGrad)"/>
                <ellipse cx="14" cy="14" rx="9" ry="2.8" fill="url(#diyaRimGrad)"/>
                <ellipse cx="14" cy="14" rx="6.5" ry="1.6" fill="#451a03"/>
                <path class="diya-flame-flicker" d="M14 2C12.5 5.5 11 7.5 12 10C12.8 11.8 15.2 11.8 16 10C17 7.5 15.5 5.5 14 2Z" fill="url(#diyaFlameGrad)"/>
                <ellipse class="diya-flame-core" cx="14" cy="9.5" rx="1.2" ry="2" fill="#ffffff" opacity="0.9"/>
            </svg>
        </span>
        <span class="diwali-ribbon-text tracking-wider">🪔 SHUBH DEEPAWALI • 8-MIN EXPRESS DELIVERY • FESTIVE OFFERS ACTIVE 🪔</span>
        <span class="diwali-live-diya" aria-hidden="true">
            <svg viewBox="0 0 28 28" class="w-4 h-4 sm:w-5 sm:h-5">
                <path d="M3 15C3 21 8 24 14 24C20 24 25 21 25 15C25 14 23 13 20 13C14 13 8 13 3 15Z" fill="url(#diyaPotGrad)"/>
                <ellipse cx="14" cy="14" rx="9" ry="2.8" fill="url(#diyaRimGrad)"/>
                <ellipse cx="14" cy="14" rx="6.5" ry="1.6" fill="#451a03"/>
                <path class="diya-flame-flicker" d="M14 2C12.5 5.5 11 7.5 12 10C12.8 11.8 15.2 11.8 16 10C17 7.5 15.5 5.5 14 2Z" fill="url(#diyaFlameGrad)"/>
                <ellipse class="diya-flame-core" cx="14" cy="9.5" rx="1.2" ry="2" fill="#ffffff" opacity="0.9"/>
            </svg>
        </span>
    </div>
    `}

    <!-- Floating Dynamic Island Header (Next-Gen Translucent Capsule) -->
    <header class="dynamic-island-nav ${isWinter ? 'winterland-top-header' : ''} flex items-center justify-between gap-2 sm:gap-4 select-none relative">
        <!-- Mobile Left Hamburger Menu (Matches Winterland Mobile Top Bar) -->
        ${isWinter ? `
        <button type="button" id="btn-wl-mobile-menu" class="md:hidden clay-pill w-9 h-9 flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-95" title="Menu & Location" aria-label="Open menu">
            <span class="material-symbols-outlined text-lg">menu</span>
        </button>` : ''}

        <!-- Brand + Location Capsule -->
        <div class="flex items-center gap-2 sm:gap-3 ${isWinter ? 'mx-auto md:mx-0' : ''} shrink-0">
            <a href="#/" class="flex items-center gap-2 hover:scale-105 active:scale-95 transition-transform">
                <div class="relative winterland-logo-wrap shrink-0 ${isWinter ? 'hidden md:block' : ''}">
                    ${isWinter && typeof window.getWinterlandLogoCapSvg === 'function' ? window.getWinterlandLogoCapSvg('w-6 h-5') : ''}
                    <div class="w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center shadow-sm border border-emerald-500/20">
                        <img src="/icon-192.png" alt="LPUQuick" class="w-full h-full object-cover">
                    </div>
                </div>
                ${isWinter ? `
                <div class="flex md:hidden flex-col items-center text-center leading-none relative pl-2">
                    <div class="relative inline-flex items-baseline">
                        ${typeof window.getWinterlandLogoCapSvg === 'function' ? window.getWinterlandLogoCapSvg('w-6 h-5') : ''}
                        <span class="text-[19px] font-black italic tracking-tight drop-shadow-[0_2px_8px_rgba(2,132,199,0.85)]">
                            <span class="text-amber-300">LPU</span><span class="text-white">Quick</span>
                        </span>
                    </div>
                    <span class="winterland-script-brand text-[15px] leading-none mt-0.5 flex items-center gap-1">
                        <span>Winterland</span>
                        <span class="not-italic text-[11px] text-sky-200">❄️</span>
                    </span>
                </div>` : ''}
                <div class="${isWinter ? 'hidden md:flex' : 'hidden sm:flex'} flex-col text-left">
                    <span class="brand-title ${isWinter ? 'winterland-brand-title' : ''} text-base font-black tracking-tight leading-none text-emerald-700 dark:text-emerald-400">LPUQuick</span>
                    ${isWinter
            ? `<span class="winterland-script-brand text-[13px] sm:text-sm leading-none mt-0.5">Winterland <span class="not-italic text-[10px]">❄️</span></span>`
            : `<span class="text-[9px] text-slate-400 font-bold tracking-widest uppercase">Campus Hub</span>`}
                </div>
            </a>

            <!-- Address Trigger Pill -->
            <button type="button" onclick="window.openAddressModal()" class="address-selector-trigger ${isWinter ? 'hidden md:flex' : 'flex'} clay-pill px-3 py-1 text-xs font-bold items-center gap-1.5 cursor-pointer active:scale-95 transition-transform" id="btn-header-address">
                <span class="material-symbols-outlined text-[14px] ${isWinter ? 'text-sky-300' : 'hidden'}">location_on</span>
                <span class="w-2 h-2 rounded-full bg-emerald animate-pulse ${isWinter ? 'hidden' : ''}"></span>
                <span class="${isWinter ? 'text-white' : 'text-slate-800 dark:text-slate-200'}"><span class="${isWinter ? 'hidden lg:inline' : ''}">Deliver to </span><strong>${address}</strong></span>
                <span class="liquid-badge text-[9px] font-black px-1.5 py-0.2 ${isWinter ? 'hidden xl:inline-flex' : ''}">3m</span>
                <span class="material-symbols-outlined text-xs ${isWinter ? 'text-sky-200' : 'text-slate-400'}">expand_more</span>
            </button>
        </div>

        <!-- Search Capsule (Desktop) -->
        <div class="hidden md:flex flex-1 max-w-md relative mx-2 items-center" id="desktop-search-container">
            <button type="button" 
                    id="btn-desktop-search" 
                    class="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-slate-400 hover:text-emerald-500 transition-colors cursor-pointer active:scale-90 z-10" 
                    title="Search Catalog">
                <span class="material-symbols-outlined text-base">search</span>
            </button>
            <input class="w-full pl-9 pr-14 py-1.5 rounded-full border border-[var(--glass-border)] bg-slate-100/60 dark:bg-slate-800/60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all" 
                   placeholder="${isWinter ? 'Search for snacks, pasta, coffee...' : 'Search snacks, drinks, magiee, chocolates...'}" 
                   type="text" 
                   id="desktop-search" 
                   autocomplete="off">
            <button type="button" 
                    id="btn-clear-desktop-search" 
                    class="hidden absolute right-8 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-[10px] font-bold transition-all cursor-pointer active:scale-90 z-10"
                    title="Clear search">✕</button>
            <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 clay-pill px-1.5 py-0.2 pointer-events-none">/</span>
            <div id="desktop-search-dropdown" class="hidden absolute top-full mt-2 left-0 w-full rounded-2xl shadow-2xl z-50 max-h-96 overflow-y-auto p-2 border border-[var(--glass-border)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl"></div>
        </div>

        <!-- Quick Actions (Theme, Orders, Cart, Profile) -->
        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <!-- Install App Shortcut -->
            <button type="button" 
                    id="btn-header-install-app" 
                    onclick="window.showInstallPrompt()" 
                    class="btn-install-app ${isWinter ? 'hidden lg:flex' : 'flex'} clay-pill px-2.5 py-1 text-xs font-black text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 border border-emerald-500/30 transition-transform active:scale-95 cursor-pointer items-center gap-1.5 shrink-0 shadow-xs" 
                    title="Install LPUQuick App">
                <span class="material-symbols-outlined text-sm ${isWinter ? 'text-sky-300' : 'text-emerald-500'}">install_mobile</span>
                <span class="text-[11px] font-black">Install</span>
            </button>

            <!-- Sleek Theme Toggle -->
            <button type="button" 
                    class="theme-toggle-switch ${isWinter ? 'hidden md:inline-flex' : 'inline-flex'} relative items-center w-[48px] h-[26px] rounded-full p-[2px] transition-all cursor-pointer select-none clay-pill shrink-0 shadow-xs" 
                    role="switch" 
                    aria-checked="false" 
                    title="Toggle Light / Dark Mode"
                    onclick="window.toggleTheme()">
                <div class="theme-toggle-thumb absolute top-[2px] left-[2px] w-[20px] h-[20px] rounded-full bg-white dark:bg-slate-950 shadow-md transition-transform pointer-events-none"></div>
                <div class="relative w-full flex items-center justify-between px-1.5 z-10 pointer-events-none">
                    <span class="theme-sun-icon material-symbols-outlined text-[11px] text-amber-500">wb_sunny</span>
                    <span class="theme-moon-icon material-symbols-outlined text-[11px] text-slate-400 dark:text-slate-200">dark_mode</span>
                </div>
            </button>

            <!-- Campus Announcements & Notifications Shortcut -->
            <button type="button" 
                    id="btn-header-notifications" 
                    onclick="window.openCustomerNotificationsModal()" 
                    class="clay-pill ${isWinter ? 'w-9 h-9 md:w-8 md:h-8' : 'w-8 h-8'} flex items-center justify-center text-slate-700 dark:text-slate-300 hover:text-emerald transition-transform active:scale-95 relative cursor-pointer" 
                    title="Campus Announcements & Offers">
                <span class="material-symbols-outlined text-base ${isWinter ? 'text-sky-100' : 'text-amber-500'}">notifications</span>
                <span id="header-notif-badge" class="absolute -top-1 -right-1 bg-rose-500 text-white text-[8px] font-black min-w-[14px] h-[14px] px-0.5 rounded-full flex items-center justify-center hidden border border-white dark:border-slate-900">0</span>
            </button>

            <!-- Orders Shortcut -->
            <a href="#/orders" class="clay-pill ${isWinter ? 'hidden lg:flex' : 'flex'} w-8 h-8 items-center justify-center text-slate-700 dark:text-slate-300 hover:text-emerald transition-transform active:scale-95" title="My Orders">
                <span class="material-symbols-outlined text-base">receipt_long</span>
            </a>

            <!-- Cart Shortcut with Live Badge -->
            <a href="#/cart" class="clay-pill ${isWinter ? 'hidden md:flex' : 'flex'} w-8 h-8 items-center justify-center text-slate-700 dark:text-slate-300 hover:text-emerald transition-transform active:scale-95 relative" title="Cart">
                <span class="material-symbols-outlined text-base">shopping_cart</span>
                <span id="desktop-header-cart-count" class="global-cart-count-badge absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-black min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center shadow-xs hidden border border-white dark:border-slate-900">0</span>
            </a>

            <!-- Profile Shortcut -->
            <a href="#/settings" class="clay-pill ${isWinter ? 'hidden md:flex' : 'flex'} w-8 h-8 items-center justify-center text-slate-700 dark:text-slate-300 hover:text-emerald transition-transform active:scale-95" title="Settings">
                <span class="material-symbols-outlined text-base">account_circle</span>
            </a>
        </div>

        ${isWinter ? `
        <!-- Mobile Quick Menu Popover Drawer (Non-intrusive, accessible on mobile header menu tap) -->
        <div id="wl-mobile-drawer" class="hidden md:hidden absolute top-full left-0 mt-2 w-64 rounded-2xl p-3 bg-sky-950/95 border border-sky-200/45 shadow-2xl backdrop-blur-2xl z-50 space-y-2 text-white">
            <button type="button" onclick="window.openAddressModal(); document.getElementById('wl-mobile-drawer')?.classList.add('hidden');" class="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold cursor-pointer">
                <span class="flex items-center gap-2"><span class="material-symbols-outlined text-sm text-sky-300">location_on</span><span>Hostel: ${address}</span></span>
                <span class="text-sky-300 text-[10px]">Change</span>
            </button>
            <button type="button" onclick="window.toggleTheme();" class="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold cursor-pointer">
                <span class="flex items-center gap-2"><span class="material-symbols-outlined text-sm text-sky-300">contrast</span><span>Toggle Light / Dark</span></span>
            </button>
            <button type="button" onclick="window.showInstallPrompt(); document.getElementById('wl-mobile-drawer')?.classList.add('hidden');" class="btn-install-app w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold cursor-pointer">
                <span class="material-symbols-outlined text-sm text-sky-300">install_mobile</span><span>Install App</span>
            </button>
            <div class="grid grid-cols-3 gap-1.5 pt-1 border-t border-sky-200/20 text-[10px] font-bold text-center">
                <a href="#/categories" class="py-1.5 rounded-lg bg-white/10">Categories</a>
                <a href="#/orders" class="py-1.5 rounded-lg bg-white/10">Orders</a>
                <a href="#/settings" class="py-1.5 rounded-lg bg-white/10">Profile</a>
            </div>
        </div>` : ''}
    </header>

    ${isWinter ? `
    <!-- Winterland Desktop Horizontal Category Bar (Matches Reference Screen Directly Below Header) -->
    <div class="hidden md:block max-w-7xl mx-auto px-6 lg:px-10 pt-2.5">
        <nav id="winterland-top-catbar" class="winterland-catbar rounded-2xl px-4 py-1.5 flex items-center justify-around gap-2">
            <button type="button" class="wl-cat-tab active px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer" data-wl-cat="all">
                <span class="material-symbols-outlined text-base">grid_view</span>
                <span>All</span>
            </button>
            <button type="button" class="wl-cat-tab px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer" data-wl-cat="lpq-food">
                <span class="material-symbols-outlined text-base">ramen_dining</span>
                <span>Instant Food</span>
            </button>
            <button type="button" class="wl-cat-tab px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer" data-wl-cat="snacks">
                <span class="material-symbols-outlined text-base">cookie</span>
                <span>Snacks</span>
            </button>
            <button type="button" class="wl-cat-tab px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer" data-wl-cat="drinks">
                <span class="material-symbols-outlined text-base">local_cafe</span>
                <span>Beverages</span>
            </button>
            <button type="button" class="wl-cat-tab px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer" data-wl-cat="others">
                <span class="material-symbols-outlined text-base">shopping_bag</span>
                <span>Essentials</span>
            </button>
            <button type="button" class="wl-cat-tab px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer" data-wl-cat="offers">
                <span class="material-symbols-outlined text-base">percent</span>
                <span>Offers</span>
            </button>
        </nav>
    </div>` : ''}

    <!-- Main Content Container -->
    <main class="${isWinter ? 'pt-0 md:pt-4 space-y-2.5 sm:space-y-5' : 'pt-3 sm:pt-4 space-y-4 sm:space-y-5'} px-2.5 sm:px-6 lg:px-10 max-w-7xl mx-auto">
        ${isWinter ? `
        ${window.renderWinterlandHeroHTML(address, { deliveryTime: liveDeliveryEta, handlingFee: liveHandlingFee })}

        <!-- Store Closed / Reopening Notice Sits Cleanly Below Hero Under Winterland -->
        <div id="store-closed-banner-slot" class="hidden"></div>` : `
        <!-- Store Closed / Reopening Hero Alert Slot -->
        <div id="store-closed-banner-slot" class="hidden"></div>`}

        ${isWinter ? `

        <!-- Mobile Quick-Access Category Row (4 Frosted Tiles Matching Reference Left Frame) -->
        <section id="winterland-mobile-cats" class="md:hidden grid grid-cols-4 gap-2 pt-0.5">
            ${mobileQuickCats.map(mc => `
            <button type="button" class="wl-cat-tab wl-mobile-cat-tile rounded-2xl px-1.5 py-2 flex flex-col items-center justify-center gap-1 cursor-pointer" data-wl-cat="${mc.id}">
                <div class="w-11 h-11 rounded-xl flex items-center justify-center overflow-hidden">
                    <img src="${mc.wlImg || window.safeClientImageUrl(mc.catObj?.img, '/icon-192.png')}" alt="${mc.label}" class="w-10 h-10 object-contain drop-shadow-sm" onerror="this.onerror=null; this.src='/icon-192.png';">
                </div>
                <span class="text-[10.5px] font-extrabold text-[#0b2247] leading-tight truncate w-full text-center">${mc.label}</span>
            </button>`).join('')}
        </section>

        <!-- Winter Specials Showcase Tray (6 Cards in 1 Row Desktop / 3 Cards Mobile + Live Real Data) -->
        ${winterSpecialCardsHTML ? `
        <section id="winterland-specials-section" class="winterland-specials-tray rounded-3xl p-2.5 sm:p-4 md:p-5 space-y-2 sm:space-y-3">
            <div class="flex items-center justify-between gap-2 px-0.5">
                <h2 class="text-[13.5px] sm:text-xl font-black text-slate-900 tracking-tight flex items-center gap-1 whitespace-nowrap">
                    <span>LpuQuick Winter Specials</span>
                    <span>❄️</span>
                </h2>
                <button type="button" class="text-[11px] sm:text-sm font-black text-sky-900 hover:underline flex items-center gap-0.5 shrink-0 cursor-pointer home-shelf-link" data-target-cat="${(inStockFoodItems.length > 0 || (winterSpecialItems[0] && classifyProductCategory(winterSpecialItems[0]) === 'lpq-food')) ? 'lpq-food' : 'all'}">
                    <span>View All</span>
                    <span class="material-symbols-outlined text-sm">chevron_right</span>
                </button>
            </div>
            <div id="winterland-specials-grid" class="flex overflow-x-auto no-scrollbar snap-x gap-2 sm:gap-3 md:grid md:grid-cols-3 lg:grid-cols-6">
                ${winterSpecialCardsHTML}
            </div>
            <div id="wl-specials-dots" class="flex md:hidden items-center justify-center gap-1.5 pt-0.5">
                <span class="w-2 h-2 rounded-full bg-sky-600 transition-all" data-wl-dot="0"></span>
                <span class="w-1.5 h-1.5 rounded-full bg-sky-900/30 transition-all" data-wl-dot="1"></span>
                <span class="w-1.5 h-1.5 rounded-full bg-sky-900/30 transition-all" data-wl-dot="2"></span>
                <span class="w-1.5 h-1.5 rounded-full bg-sky-900/30 transition-all" data-wl-dot="3"></span>
            </div>
        </section>` : ''}

        <!-- Explore Winter Favourites Banner -->
        ${typeof window.renderWinterlandExploreBannerHTML === 'function' ? window.renderWinterlandExploreBannerHTML() : ''}

        <!-- Download Notification App Bar & Advertisement Carousel (Placed Near Top Above Product Catalog) -->
        ${inFeedInstallCardHTML}
        ${promoCarouselHTML}
        ` : ''}

        ${isWinter ? '' : promoCarouselBentoInstallHTML}

        ${isWinter ? '' : `
                <!-- Grand Happy Diwali Festive Showcase Banner (Visual Match to Reference Screen 2) -->
        <section class="w-full pt-1" id="diwali-grand-hero-section">
            <div id="diwali-grand-hero-banner" class="diwali-grand-banner relative w-full overflow-hidden rounded-3xl p-3 sm:p-5 my-1 text-center select-none shadow-2xl border border-amber-500/40">
                <!-- Ambient fireworks in the banner background -->
                <div class="banner-firework banner-fw-1" aria-hidden="true"></div>
                <div class="banner-firework banner-fw-2" aria-hidden="true"></div>

                <!-- Hanging Golden Fairy Lights Strand across banner top -->
                <div class="banner-fairy-lights" aria-hidden="true">
                    <svg viewBox="0 0 400 24" preserveAspectRatio="none" class="w-full h-5">
                        <path d="M0 4 Q 25 14, 50 4 Q 75 14, 100 4 Q 125 14, 150 4 Q 175 14, 200 4 Q 225 14, 250 4 Q 275 14, 300 4 Q 325 14, 350 4 Q 375 14, 400 4" stroke="#d97706" stroke-width="1.2" fill="none"/>
                        <circle cx="25" cy="14" r="3" fill="#fde047" class="diwali-bulb-glow"/>
                        <circle cx="75" cy="14" r="3" fill="#fde047" class="diwali-bulb-glow"/>
                        <circle cx="125" cy="14" r="3" fill="#fde047" class="diwali-bulb-glow"/>
                        <circle cx="175" cy="14" r="3" fill="#fde047" class="diwali-bulb-glow"/>
                        <circle cx="225" cy="14" r="3" fill="#fde047" class="diwali-bulb-glow"/>
                        <circle cx="275" cy="14" r="3" fill="#fde047" class="diwali-bulb-glow"/>
                        <circle cx="325" cy="14" r="3" fill="#fde047" class="diwali-bulb-glow"/>
                        <circle cx="375" cy="14" r="3" fill="#fde047" class="diwali-bulb-glow"/>
                    </svg>
                </div>

                <!-- Festive Center Row: Gift Box - Diya - "Happy Diwali" - Diya - Gift Box -->
                <div class="relative z-10 flex items-center justify-between gap-1 sm:gap-3 max-w-lg mx-auto pt-1 pb-1">
                    <!-- Left 3D Gift Box -->
                    <div class="diwali-gift-box shrink-0 select-none">
                        <svg viewBox="0 0 36 36" class="w-8 h-8 sm:w-10 sm:h-10 drop-shadow-[0_4px_10px_rgba(234,88,12,0.5)]">
                            <rect x="5" y="13" width="26" height="18" rx="3" fill="url(#giftBoxGrad)"/>
                            <rect x="15.5" y="13" width="5" height="18" fill="url(#giftRibbonGrad)"/>
                            <rect x="5" y="20" width="26" height="4" fill="url(#giftRibbonGrad)"/>
                            <rect x="3" y="10" width="30" height="5" rx="2" fill="url(#giftLidGrad)"/>
                            <rect x="15.5" y="10" width="5" height="5" fill="url(#giftRibbonGrad)"/>
                            <path d="M14 10 C10 4, 13 3, 17 9 C17 9, 15 10, 14 10 Z" fill="url(#giftRibbonGrad)"/>
                            <path d="M22 10 C26 4, 23 3, 19 9 C19 9, 21 10, 22 10 Z" fill="url(#giftRibbonGrad)"/>
                            <circle cx="18" cy="9.5" r="2.2" fill="#fef08a"/>
                        </svg>
                    </div>

                    <!-- Left Glowing Diya on Rangoli -->
                    <div class="diwali-hero-diya shrink-0">
                        <svg viewBox="0 0 36 36" class="w-7 h-7 sm:w-9 sm:h-9">
                            <ellipse cx="18" cy="27" rx="14" ry="4" fill="url(#baseRangoliGrad)" opacity="0.8"/>
                            <path d="M6 21 C6 27, 11 29, 18 29 C25 29, 30 27, 30 21 C30 20, 28 19, 25 19 C18 19, 11 19, 6 21 Z" fill="url(#diyaPotGrad)"/>
                            <ellipse cx="18" cy="20" rx="10" ry="3" fill="url(#diyaRimGrad)"/>
                            <ellipse cx="18" cy="20" rx="7" ry="1.6" fill="#451a03"/>
                            <path class="diya-flame-flicker" d="M18 5 C16 9, 14 11.5, 15.5 14.5 C16.5 16.5, 19.5 16.5, 20.5 14.5 C22 11.5, 20 9, 18 5 Z" fill="url(#diyaFlameGrad)"/>
                            <ellipse class="diya-flame-core" cx="18" cy="14" rx="1.5" ry="2.5" fill="#ffffff" opacity="0.95"/>
                        </svg>
                    </div>

                    <!-- Center Glowing Calligraphy: "Happy Diwali" -->
                    <div class="flex-1 min-w-0 px-1">
                        <div class="diwali-calligraphy-wrap">
                            <span class="diwali-calligraphy-sub tracking-widest text-[9px] sm:text-xs uppercase font-extrabold text-amber-300">✨ Festival of Lights ✨</span>
                            <h1 class="diwali-calligraphy-title text-2xl sm:text-4xl md:text-5xl font-black tracking-wide leading-tight">
                                Happy Diwali
                            </h1>
                        </div>
                    </div>

                    <!-- Right Glowing Diya on Rangoli -->
                    <div class="diwali-hero-diya shrink-0">
                        <svg viewBox="0 0 36 36" class="w-7 h-7 sm:w-9 sm:h-9">
                            <ellipse cx="18" cy="27" rx="14" ry="4" fill="url(#baseRangoliGrad)" opacity="0.8"/>
                            <path d="M6 21 C6 27, 11 29, 18 29 C25 29, 30 27, 30 21 C30 20, 28 19, 25 19 C18 19, 11 19, 6 21 Z" fill="url(#diyaPotGrad)"/>
                            <ellipse cx="18" cy="20" rx="10" ry="3" fill="url(#diyaRimGrad)"/>
                            <ellipse cx="18" cy="20" rx="7" ry="1.6" fill="#451a03"/>
                            <path class="diya-flame-flicker" d="M18 5 C16 9, 14 11.5, 15.5 14.5 C16.5 16.5, 19.5 16.5, 20.5 14.5 C22 11.5, 20 9, 18 5 Z" fill="url(#diyaFlameGrad)"/>
                            <ellipse class="diya-flame-core" cx="18" cy="14" rx="1.5" ry="2.5" fill="#ffffff" opacity="0.95"/>
                        </svg>
                    </div>

                    <!-- Right 3D Gift Box -->
                    <div class="diwali-gift-box shrink-0 select-none">
                        <svg viewBox="0 0 36 36" class="w-8 h-8 sm:w-10 sm:h-10 drop-shadow-[0_4px_10px_rgba(234,88,12,0.5)]">
                            <rect x="5" y="13" width="26" height="18" rx="3" fill="url(#giftBoxGrad)"/>
                            <rect x="15.5" y="13" width="5" height="18" fill="url(#giftRibbonGrad)"/>
                            <rect x="5" y="20" width="26" height="4" fill="url(#giftRibbonGrad)"/>
                            <rect x="3" y="10" width="30" height="5" rx="2" fill="url(#giftLidGrad)"/>
                            <rect x="15.5" y="10" width="5" height="5" fill="url(#giftRibbonGrad)"/>
                            <path d="M14 10 C10 4, 13 3, 17 9 C17 9, 15 10, 14 10 Z" fill="url(#giftRibbonGrad)"/>
                            <path d="M22 10 C26 4, 23 3, 19 9 C19 9, 21 10, 22 10 Z" fill="url(#giftRibbonGrad)"/>
                            <circle cx="18" cy="9.5" r="2.2" fill="#fef08a"/>
                        </svg>
                    </div>
                </div>
            </div>
        </section>`}

        <!-- Mobile Search Capsule (Relocated to sit directly on top of Filters & Sort) -->
        <section class="md:hidden relative w-full pt-0.5 z-30" id="mobile-search-container">
            <div class="flex items-center gap-2">
                ${isWinter ? `
                <button type="button" id="btn-mobile-address" onclick="window.openAddressModal()" class="winterland-mobile-loc-chip clay-pill px-2.5 py-2.5 rounded-2xl text-[11px] font-black flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 shadow-xs" title="Change Hostel">
                    <span class="material-symbols-outlined text-sm text-sky-600">location_on</span>
                    <span class="max-w-[74px] truncate">${address}</span>
                    <span class="material-symbols-outlined text-xs text-sky-600">expand_more</span>
                </button>` : ''}
                <div class="relative flex-1 flex items-center min-w-0">
                    <button type="button" 
                            id="btn-mobile-search" 
                            class="absolute left-3 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-slate-400 hover:text-emerald-500 transition-colors cursor-pointer active:scale-90 z-10"
                            title="Search Catalog">
                        <span class="material-symbols-outlined text-lg">search</span>
                    </button>
                    <input class="w-full pl-10 pr-9 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-slate-100/70 dark:bg-slate-800/70 backdrop-blur-md text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 shadow-xs font-medium" 
                           placeholder="${isWinter ? 'Search for snacks, pasta, coffee...' : 'Search snacks, drinks, magiee, chips...'}" 
                           type="text" 
                           id="mobile-search" 
                           autocomplete="off">
                    <button type="button" 
                            id="btn-clear-mobile-search" 
                            class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-xs font-bold transition-all cursor-pointer active:scale-90 z-10"
                            title="Clear search">✕</button>
                </div>
            </div>
            <div id="mobile-search-dropdown" class="hidden absolute top-full mt-2 left-0 w-full rounded-2xl shadow-2xl z-50 max-h-80 overflow-y-auto p-2 border border-[var(--glass-border)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl"></div>
        </section>

        <!-- ============================================================
             INSTAMART / BLINKIT-STYLE CATEGORY NAVIGATION & PRODUCT LAYOUT
             ============================================================ -->
        <!-- ============================================================
             MODERN VERTICAL CATEGORY RAIL & PRODUCT BROWSING SECTION
             ============================================================ -->
        <section class="pt-1 space-y-3" id="shop-catalog-section">
            <div class="flex items-start gap-2 sm:gap-2.5 md:gap-3 lg:gap-3.5 pt-1 relative" id="shop-catalog-split-row">
                <!-- Unified Modern Left Vertical Category Rail (Sticky beside products with tight clean spacing) -->
                <aside class="w-[70px] sm:w-[76px] md:w-[80px] shrink-0 self-start h-fit flex flex-col sticky top-16 md:top-20 z-20" id="category-rail-container">
                    <!-- Category Items (Rendered in full line with ZERO scroll container) -->
                    <nav class="vertical-category-rail py-1 space-y-1 w-full h-fit flex flex-col relative z-10" id="vertical-category-rail">
                        ${STORE_CATEGORIES.map(c => `
                        <button type="button" 
                                class="category-rail-item category-sidebar-item category-mobile-pill ${c.id === 'all' ? 'active' : ''}" 
                                data-cat-id="${window.escapeClientHtml(c.id)}"
                                title="${window.escapeClientHtml(c.name)}">
                            <!-- Active Indicator Strip on the right edge -->
                            <span class="category-rail-indicator"></span>

                            <!-- Squircle Category Icon with Real Packshot Image -->
                            <div class="category-rail-icon-box">
                                <img src="${window.safeClientImageUrl(c.img, '/logo.png')}" alt="${window.escapeClientHtml(c.name)}" class="category-rail-img" loading="eager" decoding="async" onerror="this.classList.add('hidden'); if(this.nextElementSibling) this.nextElementSibling.classList.remove('hidden');">
                                <span class="category-rail-emoji select-none ${c.img ? 'hidden' : ''}">${window.escapeClientHtml(c.emoji)}</span>
                            </div>

                            <!-- Category Name Beneath -->
                            <span class="category-rail-label">${window.escapeClientHtml(c.name)}</span>
                        </button>
                        `).join('')}

                        <!-- Quick Campus Tags along the continuous line -->
                        <div class="pt-3 pb-1 flex flex-col items-center gap-2 w-full border-t border-[var(--glass-border)]/60 my-1">
                            <span class="text-[8px] font-black uppercase tracking-wider text-slate-400 select-none">Quick</span>
                            
                            <!-- Under 20 Pocket Bites -->
                            <button type="button" 
                                    class="category-rail-tag-btn w-[54px] sm:w-[62px] py-1.5 px-1 rounded-xl clay-pill flex flex-col items-center justify-center text-center cursor-pointer hover:border-emerald-500/40 transition-transform active:scale-95 group" 
                                    id="rail-tag-under20"
                                    title="Under ₹20 snacks">
                                <span class="text-xs">🪙</span>
                                <span class="text-[8px] font-black text-slate-600 dark:text-slate-300 leading-tight mt-0.5">≤ ₹20</span>
                            </button>

                            <!-- Veg Only -->
                            <button type="button" 
                                    class="category-rail-tag-btn w-[54px] sm:w-[62px] py-1.5 px-1 rounded-xl clay-pill flex flex-col items-center justify-center text-center cursor-pointer hover:border-emerald-500/40 transition-transform active:scale-95 group" 
                                    id="rail-tag-veg"
                                    title="Veg Only snacks">
                                <span class="w-3.5 h-3.5 border border-emerald-600 rounded-xs flex items-center justify-center p-[1px] bg-white dark:bg-slate-900">
                                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                </span>
                                <span class="text-[8px] font-black text-emerald-600 dark:text-emerald-400 leading-tight mt-0.5">Veg</span>
                            </button>

                            <!-- Fast Delivery 3m -->
                            <button type="button" 
                                    class="category-rail-tag-btn w-[54px] sm:w-[62px] py-1.5 px-1 rounded-xl clay-pill flex flex-col items-center justify-center text-center cursor-pointer hover:border-emerald-500/40 transition-transform active:scale-95 group" 
                                    id="rail-tag-fast"
                                    title="3-min delivery items">
                                <span class="text-xs text-amber-500">⚡</span>
                                <span class="text-[8px] font-black text-amber-600 dark:text-amber-400 leading-tight mt-0.5">3 Min</span>
                            </button>
                        </div>

                        <!-- Terminal Anchor at the bottom of the line (End of Categories) -->
                        <div class="pt-2 pb-1 flex flex-col items-center justify-center w-full select-none" id="rail-bottom-terminal">
                            <button type="button" 
                                    class="w-10 h-10 rounded-full clay-pill flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 hover:text-emerald hover:border-emerald-500/40 transition-transform active:scale-90 cursor-pointer shadow-xs" 
                                    id="rail-back-to-top-btn" 
                                    title="Back to Top">
                                <span class="material-symbols-outlined text-sm">arrow_upward</span>
                                <span class="text-[7px] font-black uppercase tracking-tighter">Top</span>
                            </button>
                        </div>
                    </nav>
                </aside>

                <!-- Right: Products Catalog Grid & Category Active View -->
                <div class="flex-1 w-full min-w-0 space-y-3 sm:space-y-4">
                    <!-- Filter & Sort Chips Row (Filters, Sort, Veg Only, Express) -->
                    <div class="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 filter-sort-chips-bar" id="catalog-filters-bar">
                        <!-- Filters Chip -->
                        <button type="button" class="filter-chip-btn flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold clay-pill cursor-pointer shrink-0" id="filter-chip-toggle">
                            <svg class="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"></path></svg>
                            <span>Filters</span>
                            <span class="text-[10px] text-slate-400">▾</span>
                        </button>

                        <!-- Sort Select Chip -->
                        <div class="relative shrink-0 flex items-center">
                            <select id="catalog-sort-select" class="filter-chip-btn flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold clay-pill bg-transparent cursor-pointer appearance-none pr-6 text-slate-800 dark:text-slate-200">
                                <option value="relevance">⇅ Sort: Popular</option>
                                <option value="price_asc">Price: Low to High</option>
                                <option value="price_desc">Price: High to Low</option>
                                <option value="name">Name: A to Z</option>
                            </select>
                            <svg class="w-3.5 h-3.5 absolute right-2 pointer-events-none text-slate-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"></path></svg>
                        </div>

                        <!-- Veg Preference Chip -->
                        <button type="button" class="filter-chip-btn flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold clay-pill cursor-pointer shrink-0" id="catalog-veg-filter-btn">
                            <span class="w-3.5 h-3.5 border border-emerald-600 rounded-xs flex items-center justify-center p-[1px] bg-white dark:bg-slate-900">
                                <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                            </span>
                            <span>Veg Only</span>
                        </button>

                        <!-- Express 3m Chip -->
                        <button type="button" class="filter-chip-btn flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold clay-pill cursor-pointer shrink-0 text-emerald-600 dark:text-emerald-400" id="catalog-express-chip">
                            <svg class="w-3.5 h-3.5 text-emerald-500" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>
                            <span>Fast Delivery</span>
                        </button>
                    </div>

                    <!-- Category Promo Banner (Cadbury Brownie / Winterland Frosted Style) -->
                    <div class="category-promo-banner rounded-2xl p-3 sm:p-4 text-white relative overflow-hidden flex items-center justify-between shadow-md" 
                         id="category-promo-banner" 
                         style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #064e3b 100%);">
                        ${isWinter ? `
                        <svg class="winterland-promo-pines" viewBox="0 0 800 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                            <g fill="#123a72" opacity="0.55">
                                <path d="M290 140 L315 72 L340 140 Z"/><path d="M335 140 L368 48 L401 140 Z"/><path d="M392 140 L418 78 L444 140 Z"/>
                                <path d="M450 140 L482 54 L514 140 Z"/><path d="M510 140 L538 74 L566 140 Z"/>
                            </g>
                            <g fill="#f0f9ff" opacity="0.88">
                                <path d="M353 86 L368 48 L383 86 L375 82 L368 90 L360 82 Z"/>
                                <path d="M468 90 L482 54 L496 90 L489 86 L482 94 L475 86 Z"/>
                                <circle cx="310" cy="36" r="2"/><circle cx="425" cy="24" r="1.8"/><circle cx="535" cy="32" r="2.2"/>
                                <circle cx="615" cy="28" r="1.5"/><circle cx="245" cy="28" r="1.6"/>
                            </g>
                            <path d="M0 124 Q 200 108, 400 124 T 800 118 L800 140 L0 140 Z" fill="#dbeafe" opacity="0.32"/>
                        </svg>
                        ` : ''}
                        <div class="space-y-1 z-10 max-w-[65%]">
                            <div class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/15 backdrop-blur-md text-[9px] font-black tracking-wider uppercase">
                                <span class="w-1.5 h-1.5 rounded-full ${isWinter ? 'bg-sky-300' : 'bg-amber-400'} animate-pulse"></span>
                                <span id="promo-badge-text">${isWinter ? '❄️ LpuQuick Winter Specials' : '🪔 DIWALI SPECIAL'}</span>
                            </div>
                            <h3 class="text-sm sm:text-base font-black tracking-tight text-white" id="promo-title">${isWinter ? 'Explore Winter Favourites' : 'Diwali Sweets & Fresh Snacks'}</h3>
                            <p class="text-[11px] sm:text-xs ${isWinter ? 'text-sky-100/95' : 'text-amber-200/90'} line-clamp-1 font-medium" id="promo-subtitle">${isWinter ? 'Cold Nights. Hot Bites. Quick Delivery across your campus.' : 'Celebrate with hot cooked maggie & festive treats in 8 mins.'}</p>
                            <div class="pt-1">
                                <a href="#home-main-products-grid" class="inline-block px-3.5 py-1 rounded-full bg-white text-slate-900 text-[11px] sm:text-xs font-black hover:bg-slate-100 transition-transform active:scale-95 shadow-xs cursor-pointer" id="promo-shop-now-btn">
                                    Shop now
                                </a>
                            </div>
                        </div>
                        <div class="relative w-24 h-18 sm:w-32 sm:h-22 shrink-0 flex items-center justify-center">
                                                        <img src="https://images.unsplash.com/photo-1542838132-92c53300491e?w=320&auto=format&fit=crop&q=80" alt="Featured" loading="lazy" decoding="async" class="max-h-full max-w-full object-contain drop-shadow-xl" id="promo-image">
                            ${isWinter ? '' : `<!-- Glowing Diya on Rangoli Base (Exact Visual Match to Screen 2) -->
                            <div class="absolute -bottom-1 -left-2 sm:-left-3 z-20 pointer-events-none drop-shadow-[0_0_12px_rgba(245,158,11,0.95)]">
                                <svg viewBox="0 0 36 36" class="w-8 h-8 sm:w-10 sm:h-10">
                                    <ellipse cx="18" cy="27" rx="14" ry="4" fill="url(#baseRangoliGrad)" opacity="0.85"/>
                                    <path d="M6 21 C6 27, 11 29, 18 29 C25 29, 30 27, 30 21 C30 20, 28 19, 25 19 C18 19, 11 19, 6 21 Z" fill="url(#diyaPotGrad)"/>
                                    <ellipse cx="18" cy="20" rx="10" ry="3" fill="url(#diyaRimGrad)"/>
                                    <ellipse cx="18" cy="20" rx="7" ry="1.6" fill="#451a03"/>
                                    <path class="diya-flame-flicker" d="M18 5 C16 9, 14 11.5, 15.5 14.5 C16.5 16.5, 19.5 16.5, 20.5 14.5 C22 11.5, 20 9, 18 5 Z" fill="url(#diyaFlameGrad)"/>
                                    <ellipse class="diya-flame-core" cx="18" cy="14" rx="1.5" ry="2.5" fill="#ffffff" opacity="0.95"/>
                                </svg>
                            </div>`}
                        </div>
                    </div>

                    <!-- Highlighted LPU Quick Food (Shown directly when non-Winterland; Winterland uses Winter Specials tray above) -->
                    <div id="home-highlighted-food-section" class="category-food-highlight rounded-2xl p-3 sm:p-4 border-2 border-amber-500/40 bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-emerald-950/20 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-slate-900/40 backdrop-blur-xl shadow-lg space-y-3 transition-all ${hasFoodProducts && !isWinter ? '' : 'hidden'}">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2.5 min-w-0">
                                <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center text-base sm:text-lg shadow-md shrink-0">
                                    🍳
                                </div>
                                <div class="min-w-0">
                                    <div class="flex items-center gap-2 flex-wrap">
                                        <h2 class="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight">LPU Quick Food</h2>
                                        <span class="liquid-badge text-[9px] font-black px-2 py-0.5 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black">🔥 Cooked Fresh</span>
                                    </div>
                                    <p class="text-[10px] sm:text-[11px] text-amber-700 dark:text-amber-300 font-semibold truncate">Hot Maggie, noodles & fresh campus meals cooked on order</p>
                                </div>
                            </div>
                            <button type="button" class="text-xs font-black text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-0.5 shrink-0 cursor-pointer home-shelf-link" data-target-cat="lpq-food">
                                See all <span class="material-symbols-outlined text-xs">arrow_forward</span>
                            </button>
                        </div>
                        <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-3.5 sm:gap-x-3.5 sm:gap-y-4" id="home-highlighted-food-grid">
                            ${highlightedFoodCards}
                        </div>
                    </div>

                    <!-- Active Category Header Card -->
                    <div class="glass-panel rounded-2xl p-2.5 sm:p-3 px-3 sm:px-4 border border-[var(--glass-border)] flex items-center justify-between shadow-xs">
                        <div class="flex items-center gap-2.5">
                            <span class="text-xl sm:text-2xl select-none" id="active-category-emoji">🛒</span>
                            <div>
                                <h2 class="text-xs sm:text-base font-black text-slate-900 dark:text-white tracking-tight" id="active-category-title">All Products</h2>
                                <p class="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium" id="active-category-subtitle">Showing all available products in ${getHomeHostelDisplayName()} Campus Hub</p>
                            </div>
                        </div>
                        <div class="flex items-center gap-2">
                            <span class="liquid-badge text-[9px] sm:text-[10px] font-black px-2 sm:px-2.5 py-0.5 sm:py-1" id="active-category-badge">${inStockProducts.length} Items</span>
                        </div>
                    </div>

                    <!-- In-Stock Product Grid beside Category Rail -->
                    <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-3.5 sm:gap-x-3.5 sm:gap-y-4" id="home-main-products-grid">
                        ${besideRailProductCards || `
                        <div class="col-span-full py-12 text-center flex flex-col items-center justify-center glass-card rounded-3xl p-6">
                            <span class="material-symbols-outlined text-4xl text-emerald mb-2">storefront</span>
                            <h3 class="text-sm font-bold text-slate-800 dark:text-slate-200">Catalog Restocking</h3>
                            <p class="text-xs text-slate-500 mt-1 max-w-sm">Products are currently being refreshed. Please check back shortly!</p>
                        </div>
                        `}
                    </div>

                    <!-- Clean Empty Category State (Instamart/Blinkit Pattern) -->
                    <div id="category-empty-state" class="hidden col-span-full py-16 px-4 text-center flex flex-col items-center justify-center glass-panel card-pedestal rounded-3xl border border-[var(--glass-border)] shadow-xl space-y-3">
                        <div class="text-5xl select-none" id="empty-state-emoji">🍪</div>
                        <div class="space-y-1">
                            <h3 class="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight" id="empty-state-title">No biscuits available right now.</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400 font-medium" id="empty-state-desc">Check another category.</p>
                        </div>
                        <div class="pt-2">
                            <button type="button" class="clay-btn clay-btn-primary px-5 py-2 rounded-full text-xs font-black uppercase tracking-wide cursor-pointer" id="empty-state-reset-btn">
                                Browse All Items
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Products Beyond the Category Rail: Full-Width 2-Column Grid (Image 2 UX with Zero Empty Space) -->
            <div id="home-remaining-products-section" class="w-full pt-1 sm:pt-2 ${initialRemainingProducts.length > 0 ? '' : 'hidden'}">
                <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-3.5 sm:gap-x-3.5 sm:gap-y-4" id="home-remaining-products-grid">
                    ${remainingProductCards}
                </div>
            </div>
        </section>

        <!-- Past Items Shelf (Buy Again) -->
        ${buyAgainCards ? `
        <section class="category-secondary-shelf space-y-3 pt-4">
            <div class="flex justify-between items-center">
                <div>
                    <h2 class="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                        <span class="material-symbols-outlined text-base text-emerald">replay</span>
                        <span>Buy Again</span>
                        ${isPersonalizedBuyAgain ? `<span class="liquid-badge text-[10px] font-bold px-2.5 py-0.5">Your Favorites</span>` : `<span class="clay-pill text-[10px] font-bold px-2 py-0.5">Popular</span>`}
                    </h2>
                    <p class="text-xs text-slate-500 dark:text-slate-400 font-medium">1-tap re-add to cart</p>
                </div>
                <div class="flex items-center gap-1.5 sm:gap-2">
                    <span class="text-xs text-slate-400 font-semibold hidden sm:inline">Scroll →</span>
                    <button type="button" class="shelf-scroll-btn shelf-scroll-left w-7 h-7 rounded-full clay-card flex items-center justify-center text-slate-700 dark:text-slate-300 hover:text-emerald transition-transform active:scale-90 shadow-xs cursor-pointer" title="Scroll left">
                        <span class="material-symbols-outlined text-sm">chevron_left</span>
                    </button>
                    <button type="button" class="shelf-scroll-btn shelf-scroll-right w-7 h-7 rounded-full clay-card flex items-center justify-center text-slate-700 dark:text-slate-300 hover:text-emerald transition-transform active:scale-90 shadow-xs cursor-pointer" title="Scroll right">
                        <span class="material-symbols-outlined text-sm">chevron_right</span>
                    </button>
                </div>
            </div>
            <div class="flex overflow-x-auto gap-3 sm:gap-4 no-scrollbar pb-2 snap-x shelf-scroll-track horizontal-slider">${buyAgainCards}</div>
        </section>
        ` : ''}

        <!-- Secondary Category Shelf 1: LPU Quick Food -->
        ${instantFoodCards ? `
        <section class="category-secondary-shelf space-y-3 pt-4">
            <div class="flex justify-between items-end">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🍳</span>
                    <div>
                        <h2 class="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                            <span>LPU Quick Food</span>
                            <span class="liquid-badge text-[9px] font-black px-2 py-0.5 bg-amber-500 text-slate-950 font-black">🔥 Cooked Fresh</span>
                        </h2>
                        <p class="text-xs text-amber-700 dark:text-amber-400 font-semibold">Hot & prepared fresh on order</p>
                    </div>
                </div>
                <button type="button" class="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer home-shelf-link" data-target-cat="lpq-food">
                    See all <span class="material-symbols-outlined text-xs">arrow_forward</span>
                </button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-3.5 sm:gap-x-3.5 sm:gap-y-4">${instantFoodCards}</div>
        </section>
        ` : ''}

        <!-- Secondary Category Shelf 2: Biscuits -->
        ${biscuitCards ? `
        <section class="category-secondary-shelf space-y-3 pt-4">
            <div class="flex justify-between items-end">
                <h2 class="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                    <span>🍪 Crunchy Biscuits & Cookies</span>
                </h2>
                <button type="button" class="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer home-shelf-link" data-target-cat="biscuits">
                    See all <span class="material-symbols-outlined text-xs">arrow_forward</span>
                </button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-3.5 sm:gap-x-3.5 sm:gap-y-4">${biscuitCards}</div>
        </section>
        ` : ''}

        <!-- Secondary Category Shelf 2: Chips -->
        ${chipCards ? `
        <section class="category-secondary-shelf space-y-3 pt-4">
            <div class="flex justify-between items-end">
                <h2 class="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                    <span>🥔 Crispy Chips & Wafers</span>
                </h2>
                <button type="button" class="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer home-shelf-link" data-target-cat="chips">
                    See all <span class="material-symbols-outlined text-xs">arrow_forward</span>
                </button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-3.5 sm:gap-x-3.5 sm:gap-y-4">${chipCards}</div>
        </section>
        ` : ''}

        <!-- Secondary Category Shelf 3: Chocolates -->
        ${chocolateCards ? `
        <section class="category-secondary-shelf space-y-3 pt-4">
            <div class="flex justify-between items-end">
                <h2 class="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                    <span>🍫 Chocolates & Sweet Treats</span>
                </h2>
                <button type="button" class="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer home-shelf-link" data-target-cat="chocolates">
                    See all <span class="material-symbols-outlined text-xs">arrow_forward</span>
                </button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-3.5 sm:gap-x-3.5 sm:gap-y-4">${chocolateCards}</div>
        </section>
        ` : ''}



        <!-- Secondary Category Shelf 5: Munchies & Snacks -->
        ${snackCards ? `
        <section class="category-secondary-shelf space-y-3 pt-4">
            <div class="flex justify-between items-end">
                <h2 class="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                    <span>🍿 Campus Munchies & Namkeen</span>
                </h2>
                <button type="button" class="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer home-shelf-link" data-target-cat="snacks">
                    See all <span class="material-symbols-outlined text-xs">arrow_forward</span>
                </button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-3.5 sm:gap-x-3.5 sm:gap-y-4">${snackCards}</div>
        </section>
        ` : ''}

        ${isWinter ? bentoHighlightsHTML : ''}
    </main>

    ${typeof window.renderBottomNav === 'function' ? window.renderBottomNav('home') : `
    <!-- Floating Liquid Glass Bottom Navigation Dock -->
    <div class="fixed bottom-3 inset-x-0 z-40 px-4 sm:hidden pointer-events-none flex justify-center">
        <nav class="pointer-events-auto liquid-dock-pill h-14 max-w-md w-full px-3 flex justify-around items-center rounded-full shadow-2xl">
            <a class="clay-pill flex flex-col items-center justify-center text-emerald dark:text-emerald-400 px-3.5 py-1 cursor-pointer font-bold" href="#/" title="Home">
                <span class="material-symbols-outlined text-xl" style="font-variation-settings: 'FILL' 1;">home</span>
                <span class="text-[10px] mt-0.5 font-bold">Home</span>
            </a>
            <a class="flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer" href="#/categories" title="Categories">
                <span class="material-symbols-outlined text-xl">category</span>
                <span class="text-[10px] font-semibold mt-0.5">Categories</span>
            </a>
            <a class="flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-3 py-1 hover:text-emerald transition-colors cursor-pointer relative" href="#/cart" title="Cart" id="bottom-nav-cart-btn">
                <div class="relative flex items-center justify-center">
                    <span class="material-symbols-outlined text-xl">shopping_cart</span>
                    <span id="bottom-nav-cart-count" class="global-cart-count-badge absolute -top-1.5 -right-2.5 bg-emerald text-white text-[9px] font-black min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-slate-900 hidden">0</span>
                </div>
                <span class="text-[10px] font-semibold mt-0.5">Cart</span>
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

window.pageInits.home = function () {
    const mainGrid = document.getElementById('home-main-products-grid');
    const remainingGrid = document.getElementById('home-remaining-products-grid');
    const remainingSection = document.getElementById('home-remaining-products-section');
    let currentCategory = 'all';
    let currentSearchQuery = '';

    let isVegOnly = false;
    let isOffersOnly = false;
    let currentSort = 'relevance';
    const isWinterRuntime = Boolean(typeof window !== 'undefined' && typeof window.isWinterlandThemeActive === 'function' && window.isWinterlandThemeActive());

    function applyFilters() {
        if (!mainGrid) return;
        const query = currentSearchQuery.trim().toLowerCase();

        // Collect all catalog cards from beside-rail grid and full-width remaining grid
        const allCards = Array.from(document.querySelectorAll('#home-main-products-grid .product-card-item, #home-remaining-products-grid .product-card-item'));
        let visibleCount = 0;

        allCards.forEach(card => {
            const cardCat = card.dataset.category;
            const title = (card.querySelector('h3')?.textContent || '').toLowerCase();
            const isVeg = card.dataset.veg === '1';
            const hasDiscount = card.dataset.discount === '1';

            // If user typed a search query, search across ALL categories in store
            const matchesCategory = (!query && currentCategory !== 'all')
                ? (currentCategory === 'beverages' ? (cardCat === 'drinks' || cardCat === 'juices') : (cardCat === currentCategory))
                : (currentCategory === 'all' ? (cardCat !== 'lpq-food') : true);
            const matchesSearch = (!query || title.includes(query) || (cardCat && cardCat.includes(query)));
            const matchesVeg = (!isVegOnly || isVeg);
            const matchesOffers = (!isOffersOnly || hasDiscount);

            if (matchesCategory && matchesSearch && matchesVeg && matchesOffers) {
                card.classList.remove('hidden');
                card.style.removeProperty('display');
                visibleCount++;
            } else {
                card.classList.add('hidden');
                card.style.setProperty('display', 'none', 'important');
            }
        });

        // Filter out visible cards
        const visibleCards = allCards.filter(c => !c.classList.contains('hidden') && c.style.display !== 'none');

        // Priority 1: In-Stock items ALWAYS come first, Out-of-Stock items ALWAYS come last!
        // Priority 2: Secondary sort based on user's selected sort option
        visibleCards.sort((a, b) => {
            const aOOS = a.dataset.outOfStock === 'true' ? 1 : 0;
            const bOOS = b.dataset.outOfStock === 'true' ? 1 : 0;
            if (aOOS !== bOOS) {
                return aOOS - bOOS; // 0 (in-stock) comes before 1 (out-of-stock)
            }

            if (currentSort === 'price_asc') {
                const priceA = parseFloat(a.dataset.price || 0);
                const priceB = parseFloat(b.dataset.price || 0);
                if (priceA !== priceB) return priceA - priceB;
            } else if (currentSort === 'price_desc') {
                const priceA = parseFloat(a.dataset.price || 0);
                const priceB = parseFloat(b.dataset.price || 0);
                if (priceA !== priceB) return priceB - priceA;
            } else if (currentSort === 'name') {
                const nameA = (a.querySelector('h3')?.textContent || '').toLowerCase();
                const nameB = (b.querySelector('h3')?.textContent || '').toLowerCase();
                const cmp = nameA.localeCompare(nameB);
                if (cmp !== 0) return cmp;
            }

            const idxA = parseInt(a.dataset.initialIndex || 0, 10);
            const idxB = parseInt(b.dataset.initialIndex || 0, 10);
            return idxA - idxB;
        });

        // Distribute cards: Products fill the entire height beside the category rail with ZERO empty gap,
        // and all remaining cards continue seamlessly into the full-width grid below!
        let splitLimit = (window.innerWidth < 640) ? 10 : ((window.innerWidth < 1024) ? 12 : 16);
        const railEl = document.getElementById('category-rail-container') || document.getElementById('vertical-category-rail');
        if (window.innerWidth < 640) {
            if (railEl && railEl.offsetHeight > 0) {
                const rightCol = railEl.nextElementSibling;
                const headersHeight = (mainGrid && rightCol) ? Math.max(0, mainGrid.offsetTop - rightCol.offsetTop) : 220;
                const availableHeight = Math.max(0, railEl.offsetHeight - headersHeight);
                // Guarantee at least 5 rows (10 cards) so products completely cover the rail height down to or past the TOP button with ZERO gap on any mobile screen
                const neededRows = Math.max(5, Math.ceil(availableHeight / 280));
                splitLimit = neededRows * 2;
            } else {
                splitLimit = 10;
            }
        } else if (window.innerWidth < 1024) {
            splitLimit = 12;
        } else {
            splitLimit = 16;
        }
        const besideRailCards = visibleCards.slice(0, splitLimit);
        const remainingCards = visibleCards.slice(splitLimit);

        besideRailCards.forEach(card => mainGrid.appendChild(card));

        if (remainingGrid) {
            remainingCards.forEach(card => remainingGrid.appendChild(card));
            if (remainingSection) {
                if (remainingCards.length > 0) {
                    remainingSection.classList.remove('hidden');
                    remainingSection.style.removeProperty('display');
                } else {
                    remainingSection.classList.add('hidden');
                    remainingSection.style.setProperty('display', 'none', 'important');
                }
            }
        }

        const emptyState = document.getElementById('category-empty-state');
        const emptyEmoji = document.getElementById('empty-state-emoji');
        const emptyTitle = document.getElementById('empty-state-title');
        const emptyDesc = document.getElementById('empty-state-desc');
        const catBadge = document.getElementById('active-cat-count-badge');
        const activeCatBadge = document.getElementById('active-category-badge');
        const catObj = currentCategory === 'beverages'
            ? { ...(STORE_CATEGORIES.find(c => c.id === 'drinks') || STORE_CATEGORIES[0]), id: 'beverages', name: 'Beverages & Juices', emoji: '🥤' }
            : (STORE_CATEGORIES.find(c => c.id === currentCategory) || STORE_CATEGORIES[0]);

        // Update active category title & subtitle with live search state
        const titleEl = document.getElementById('active-category-title');
        const subtitleEl = document.getElementById('active-category-subtitle');
        if (query) {
            if (titleEl) titleEl.textContent = `Search: "${currentSearchQuery}"`;
            if (subtitleEl) subtitleEl.textContent = `Found ${visibleCount} snacks in ${getHomeHostelDisplayName()} Campus Hub`;
        } else {
            if (titleEl) titleEl.textContent = catObj.id === 'all' ? 'All Products' : (catObj.id === 'lpq-food' ? "LPU Quick Food" : catObj.name);
            if (subtitleEl) {
                subtitleEl.textContent = catObj.id === 'all'
                    ? `Showing all available products in ${getHomeHostelDisplayName()} Campus Hub`
                    : `Showing ${catObj.name} in ${getHomeHostelDisplayName()} Campus Hub`;
            }
        }

        if (catBadge) {
            catBadge.textContent = `${visibleCount} Items`;
        }
        if (activeCatBadge) {
            activeCatBadge.textContent = `${visibleCount} Items`;
        }

        if (visibleCount === 0) {
            if (emptyState) {
                emptyState.classList.remove('hidden');
                emptyState.style.removeProperty('display');
                if (emptyEmoji) emptyEmoji.textContent = query ? '🔍' : catObj.emoji;
                if (emptyTitle) {
                    if (query) {
                        emptyTitle.textContent = `No snacks matching "${currentSearchQuery}"`;
                    } else if (isVegOnly) {
                        emptyTitle.textContent = `No vegetarian items in ${catObj.name}.`;
                    } else {
                        if (catObj.id === 'lpq-food') {
                            emptyTitle.textContent = "No LPU quick food available right now.";
                        } else {
                            emptyTitle.textContent = `No ${catObj.name.toLowerCase()} available right now.`;
                        }
                    }
                }
                if (emptyDesc) emptyDesc.textContent = query ? 'Try searching another snack like chips, magiee, chocolates, or cold drinks.' : 'Check another category or turn off Veg Only.';
            }
        } else {
            if (emptyState) {
                emptyState.classList.add('hidden');
                emptyState.style.setProperty('display', 'none', 'important');
            }
        }

        // Toggle highlighted food section at top of 'all'
        const foodHighlightSec = document.getElementById('home-highlighted-food-section');
        if (foodHighlightSec) {
            if (!isWinterRuntime && currentCategory === 'all' && !query && !isOffersOnly) {
                foodHighlightSec.classList.remove('hidden');
                foodHighlightSec.style.removeProperty('display');
            } else {
                foodHighlightSec.classList.add('hidden');
                foodHighlightSec.style.setProperty('display', 'none', 'important');
            }
        }

        // Toggle secondary shelves: only visible when 'all' and no search/veg/offers filter
        const shelves = document.querySelectorAll('.category-secondary-shelf');
        shelves.forEach(s => {
            if (currentCategory === 'all' && !query && !isVegOnly && !isOffersOnly) {
                s.classList.remove('hidden');
                s.style.removeProperty('display');
            } else {
                s.classList.add('hidden');
                s.style.setProperty('display', 'none', 'important');
            }
        });
    }

    function selectCategory(catId, opts = {}) {
        const scrollToCatalog = Boolean(opts.scrollToCatalog);
        const visualWlCat = opts.visualWlCat || catId;
        if (catId === 'offers') {
            isOffersOnly = true;
            currentCategory = 'all';
        } else {
            isOffersOnly = false;
            currentCategory = catId;
        }

        document.querySelectorAll('.wl-cat-tab').forEach(tab => {
            tab.classList.toggle('active', tab.dataset.wlCat === visualWlCat);
        });

        // Update active class on vertical category rail & compatibility aliases (horizontal rail scroll only so vertical page scroll never glitches)
        document.querySelectorAll('.category-rail-item, .category-sidebar-item, .category-mobile-pill').forEach(item => {
            if (item.dataset.catId === currentCategory && !isOffersOnly) {
                item.classList.add('active');
                const hRail = item.closest('.vertical-category-rail');
                if (hRail && hRail.scrollWidth > hRail.clientWidth) {
                    try {
                        hRail.scrollTo({ left: Math.max(0, item.offsetLeft - 16), behavior: 'smooth' });
                    } catch (e) { }
                }
            } else {
                item.classList.remove('active');
            }
        });

        // Update active category header
        const catObj = currentCategory === 'beverages'
            ? { ...(STORE_CATEGORIES.find(c => c.id === 'drinks') || STORE_CATEGORIES[0]), id: 'beverages', name: 'Beverages & Juices', emoji: '🥤' }
            : (STORE_CATEGORIES.find(c => c.id === currentCategory) || STORE_CATEGORIES[0]);
        const emojiEl = document.getElementById('active-category-emoji');
        const titleEl = document.getElementById('active-category-title');
        const subtitleEl = document.getElementById('active-category-subtitle');
        if (emojiEl) emojiEl.textContent = isOffersOnly ? '🏷️' : catObj.emoji;
        if (titleEl) titleEl.textContent = isOffersOnly ? 'Winter Offers & Deals' : (catObj.id === 'all' ? 'All Products' : (catObj.id === 'lpq-food' ? "LPU Quick Food" : catObj.name));
        if (subtitleEl) {
            subtitleEl.textContent = isOffersOnly
                ? `Showing discounted products in ${getHomeHostelDisplayName()} Campus Hub`
                : (catObj.id === 'all'
                    ? `Showing all snacks & essentials in ${getHomeHostelDisplayName()} Campus Hub`
                    : `Showing ${catObj.name} in ${getHomeHostelDisplayName()} Campus Hub`);
        }

        // Update Promo Banner (Cadbury Brownie Style)
        const promoBanner = document.getElementById('category-promo-banner');
        const promoTitle = document.getElementById('promo-title');
        const promoSubtitle = document.getElementById('promo-subtitle');
        const promoBadge = document.getElementById('promo-badge-text');
        const promoImg = document.getElementById('promo-image');
        const isWinterPromo = Boolean(typeof window !== 'undefined' && typeof window.isWinterlandThemeActive === 'function' && window.isWinterlandThemeActive());
        if (catObj?.banner) {
            if (isWinterPromo && catObj.id === 'all') {
                if (promoBanner) promoBanner.style.background = 'linear-gradient(135deg, #071e46 0%, #0e3b75 55%, #1d5ca8 100%)';
                if (promoTitle) promoTitle.textContent = 'Explore Winter Favourites';
                if (promoSubtitle) promoSubtitle.textContent = 'Cold Nights. Hot Bites. Quick Delivery across your campus.';
                if (promoBadge) promoBadge.textContent = '❄️ LpuQuick Winter Specials';
            } else {
                if (promoBanner) promoBanner.style.background = catObj.banner.bg;
                if (promoTitle) promoTitle.textContent = catObj.banner.title;
                if (promoSubtitle) promoSubtitle.textContent = catObj.banner.subtitle;
                if (promoBadge) promoBadge.textContent = catObj.banner.tag;
            }
            if (promoImg) {
                promoImg.src = catObj.banner.img;
                promoImg.alt = catObj.banner.title;
            }
        }

        applyFilters();

        // Scroll cleanly to #shop-catalog-section when requested or on mobile category tap
        const catalogSec = document.getElementById('shop-catalog-section');
        if (catalogSec && (scrollToCatalog || window.innerWidth < 1024)) {
            const rect = catalogSec.getBoundingClientRect();
            const headerOffset = window.innerWidth >= 768 ? 78 : 68;
            if (scrollToCatalog || rect.top < 0 || rect.top > 300) {
                window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - headerOffset), behavior: 'smooth' });
            }
        }
    }
    window.selectHomeCategory = selectCategory;

    // Bind category click on vertical category rail, horizontal top bar & mobile tiles
    document.querySelectorAll('.category-rail-item, .category-sidebar-item, .category-mobile-pill').forEach(btn => {
        btn.onclick = () => {
            const catId = btn.dataset.catId;
            if (catId) selectCategory(catId);
        };
    });
    document.querySelectorAll('.wl-cat-tab').forEach(tab => {
        tab.onclick = () => {
            const catId = tab.dataset.wlCat;
            if (!catId) return;
            // Tapping Winterland "Snacks" displays the full All-store catalog (all categories except LPU Quick Instant Food) and scrolls to #shop-catalog-section
            // Tapping "Beverages" includes both Drinks & Juices
            const resolvedCat = catId === 'snacks' ? 'all' : (catId === 'drinks' ? 'beverages' : catId);
            const visualTab = catId === 'snacks' && tab.closest('#winterland-top-catbar') ? 'all' : catId;
            selectCategory(resolvedCat, { scrollToCatalog: catId !== 'all', visualWlCat: visualTab });
        };
    });

    // Bind mobile Winterland drawer & live checkout handling fee display
    if (isWinterRuntime) {
        const dockNav = document.querySelector('nav.liquid-dock-pill');
        if (dockNav && dockNav.parentElement && !dockNav.parentElement.id) {
            dockNav.parentElement.id = 'global-bottom-nav-dock';
        }
    }
    const wlMenuBtn = document.getElementById('btn-wl-mobile-menu');
    const wlDrawer = document.getElementById('wl-mobile-drawer');
    if (window.__homeDrawerOutsideClickHandler) {
        document.removeEventListener('click', window.__homeDrawerOutsideClickHandler);
        window.__homeDrawerOutsideClickHandler = null;
    }
    if (wlMenuBtn && wlDrawer) {
        wlMenuBtn.onclick = (e) => {
            e.stopPropagation();
            wlDrawer.classList.toggle('hidden');
        };
        window.__homeDrawerOutsideClickHandler = (e) => {
            const drawerEl = document.getElementById('wl-mobile-drawer');
            const menuBtnEl = document.getElementById('btn-wl-mobile-menu');
            if (drawerEl && !drawerEl.classList.contains('hidden') && !drawerEl.contains(e.target) && e.target !== menuBtnEl) {
                drawerEl.classList.add('hidden');
            }
        };
        document.addEventListener('click', window.__homeDrawerOutsideClickHandler);
    }

    const wlSpecGrid = document.getElementById('winterland-specials-grid');
    const wlSpecDots = document.querySelectorAll('#wl-specials-dots [data-wl-dot]');
    if (wlSpecGrid && wlSpecDots.length >= 2) {
        wlSpecGrid.addEventListener('scroll', () => {
            const maxScroll = Math.max(1, wlSpecGrid.scrollWidth - wlSpecGrid.clientWidth);
            const ratio = Math.min(1, Math.max(0, wlSpecGrid.scrollLeft / maxScroll));
            const activeIdx = Math.round(ratio * (wlSpecDots.length - 1));
            wlSpecDots.forEach((dot, i) => {
                const isActive = i === activeIdx;
                dot.classList.toggle('w-2', isActive);
                dot.classList.toggle('h-2', isActive);
                dot.classList.toggle('bg-sky-600', isActive);
                dot.classList.toggle('w-1.5', !isActive);
                dot.classList.toggle('h-1.5', !isActive);
                dot.classList.toggle('bg-sky-900/30', !isActive);
            });
        }, { passive: true });
    }

    if (isWinterRuntime) {
        const loadCheckoutSettingsPromise = (window.api && typeof window.api.getCheckoutSettings === 'function')
            ? window.api.getCheckoutSettings(false)
            : (typeof fetch === 'function' ? fetch('/api/checkout/settings').then(r => r.ok ? r.json() : null) : Promise.resolve(null));
        loadCheckoutSettingsPromise.then(res => {
            if (res && res.success && res.settings) {
                window.latestCheckoutSettings = res.settings;
                try { localStorage.setItem('lpuquick_checkout_settings', JSON.stringify(res.settings)); } catch (e) { }
                const feeEl = document.getElementById('wl-hero-handling-fee');
                if (feeEl && res.settings.handling_fee !== undefined && res.settings.handling_fee !== null) {
                    feeEl.textContent = `₹${Number(res.settings.handling_fee)}`;
                }
            }
        }).catch(() => { });
    }

    // Bind Veg Only Filter Chip
    const vegBtn = document.getElementById('catalog-veg-filter-btn');
    if (vegBtn) {
        vegBtn.onclick = () => {
            isVegOnly = !isVegOnly;
            vegBtn.classList.toggle('active-filter', isVegOnly);
            if (isVegOnly) {
                vegBtn.style.background = 'rgba(16, 185, 129, 0.18)';
                vegBtn.style.borderColor = '#10b981';
                vegBtn.style.color = '#10b981';
            } else {
                vegBtn.style.background = '';
                vegBtn.style.borderColor = '';
                vegBtn.style.color = '';
            }
            applyFilters();
        };
    }

    // Bind Sort Dropdown Chip
    const sortSelect = document.getElementById('catalog-sort-select');
    if (sortSelect) {
        sortSelect.onchange = (e) => {
            currentSort = e.target.value;
            applyFilters();
        };
    }

    // Bind Filter toggle chip
    const filterChipToggle = document.getElementById('filter-chip-toggle');
    if (filterChipToggle) {
        filterChipToggle.onclick = () => {
            if (vegBtn) vegBtn.click();
        };
    }

    // Bind Rail Quick Tags and Terminal Back-to-Top Button
    const railTopBtn = document.getElementById('rail-back-to-top-btn');
    if (railTopBtn) {
        railTopBtn.onclick = () => {
            const catalogSec = document.getElementById('shop-catalog-section');
            if (catalogSec) {
                catalogSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        };
    }

    const railTagVeg = document.getElementById('rail-tag-veg');
    if (railTagVeg) {
        railTagVeg.onclick = () => {
            if (vegBtn) vegBtn.click();
        };
    }

    const railTagUnder20 = document.getElementById('rail-tag-under20');
    if (railTagUnder20) {
        railTagUnder20.onclick = () => {
            currentSort = 'price_asc';
            if (sortSelect) sortSelect.value = 'price_asc';
            applyFilters();
            const catalogSec = document.getElementById('shop-catalog-section');
            if (catalogSec && window.innerWidth < 1024) {
                catalogSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        };
    }

    const railTagFast = document.getElementById('rail-tag-fast');
    if (railTagFast) {
        railTagFast.onclick = () => {
            const fastBtn = document.getElementById('catalog-express-chip');
            if (fastBtn) fastBtn.click();
        };
    }

    // Shelf "View All" / "See all" click triggers — clear active search filter and scroll directly to that category's products
    document.querySelectorAll('.home-shelf-link').forEach(link => {
        link.onclick = (e) => {
            e.preventDefault();
            const cat = link.dataset.targetCat;
            if (!cat) return;
            if (currentSearchQuery) {
                currentSearchQuery = '';
                const dSearch = document.getElementById('desktop-search');
                const mSearch = document.getElementById('mobile-search');
                const dClear = document.getElementById('btn-clear-desktop-search');
                const mClear = document.getElementById('btn-clear-mobile-search');
                if (dSearch) dSearch.value = '';
                if (mSearch) mSearch.value = '';
                if (dClear) dClear.classList.add('hidden');
                if (mClear) mClear.classList.add('hidden');
            }
            selectCategory(cat, { scrollToCatalog: true });
        };
    });

    // Reset button inside empty state
    const resetBtn = document.getElementById('empty-state-reset-btn');
    if (resetBtn) {
        resetBtn.onclick = () => {
            currentSearchQuery = '';
            const searchDesktop = document.getElementById('desktop-search');
            const searchMobile = document.getElementById('mobile-search');
            if (searchDesktop) searchDesktop.value = '';
            if (searchMobile) searchMobile.value = '';
            selectCategory('all');
        };
    }

    // Global Address Selector Trigger
    document.querySelectorAll('.address-selector-trigger').forEach(trigger => {
        trigger.onclick = () => {
            if (typeof window.openAddressModal === 'function') {
                window.openAddressModal();
            }
        };
    });

    // ============================================================
    // ADVANCED SEARCH CONTROLLER (BUTTON CLICK, ENTER, LIVE DROPDOWN, SMOOTH SCROLL)
    // ============================================================
    const desktopSearch = document.getElementById('desktop-search');
    const mobileSearch = document.getElementById('mobile-search');
    const desktopClearBtn = document.getElementById('btn-clear-desktop-search');
    const mobileClearBtn = document.getElementById('btn-clear-mobile-search');
    const desktopSearchBtn = document.getElementById('btn-desktop-search');
    const mobileSearchBtn = document.getElementById('btn-mobile-search');
    const desktopDropdown = document.getElementById('desktop-search-dropdown');
    const mobileDropdown = document.getElementById('mobile-search-dropdown');

    function closeSearchDropdowns() {
        if (desktopDropdown) {
            desktopDropdown.classList.add('hidden');
            desktopDropdown.innerHTML = '';
        }
        if (mobileDropdown) {
            mobileDropdown.classList.add('hidden');
            mobileDropdown.innerHTML = '';
        }
    }

    function executeSearch(query) {
        currentSearchQuery = (query !== undefined ? query : (desktopSearch?.value || mobileSearch?.value || '')).trim();
        if (desktopSearch) desktopSearch.value = currentSearchQuery;
        if (mobileSearch) mobileSearch.value = currentSearchQuery;

        if (desktopClearBtn) desktopClearBtn.classList.toggle('hidden', !currentSearchQuery);
        if (mobileClearBtn) mobileClearBtn.classList.toggle('hidden', !currentSearchQuery);

        closeSearchDropdowns();

        if (currentSearchQuery) {
            // When searching, switch category to 'all' so category rail reflects whole-store search
            if (currentCategory !== 'all') {
                currentCategory = 'all';
                document.querySelectorAll('.category-rail-item, .category-sidebar-item, .category-mobile-pill').forEach(item => {
                    item.classList.toggle('active', item.dataset.catId === 'all');
                });
            }
            applyFilters();
        } else {
            if (desktopSearch) desktopSearch.focus();
            if (mobileSearch) mobileSearch.focus();
        }

        // Smooth scroll directly to catalog products
        const target = document.getElementById('shop-catalog-split-row') || document.getElementById('shop-catalog-section');
        if (target) {
            const headerOffset = 70;
            const elementPosition = target.getBoundingClientRect().top;
            const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
            window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
        }
    }

    function renderLiveSearchDropdown(dropdownEl, query) {
        if (!dropdownEl) return;
        const q = (query || '').trim().toLowerCase();
        if (!q) {
            dropdownEl.classList.add('hidden');
            dropdownEl.innerHTML = '';
            return;
        }

        const allCards = Array.from(mainGrid ? mainGrid.querySelectorAll('.product-card-item') : []);
        const matchingCards = allCards.filter(card => {
            const title = (card.querySelector('h3')?.textContent || '').toLowerCase();
            const cat = (card.dataset.category || '').toLowerCase();
            return title.includes(q) || cat.includes(q);
        });

        dropdownEl.classList.remove('hidden');

        if (matchingCards.length === 0) {
            dropdownEl.innerHTML = `
                <div class="p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                    <p class="font-bold text-slate-800 dark:text-slate-100 mb-1">No items found for "${window.escapeClientHtml(query)}"</p>
                    <p class="text-[11px]">Try searching "magiee", "chips", "cold drink", "biscuit"...</p>
                </div>
            `;
            return;
        }

        const topMatches = matchingCards.slice(0, 6);
        const itemsHtml = topMatches.map(card => {
            const pid = window.escapeClientHtml(card.dataset.productId || '');
            const title = window.escapeClientHtml(card.querySelector('h3')?.textContent?.trim() || 'Product');
            const price = window.escapeClientHtml(card.dataset.price || '0');
            const img = window.safeClientImageUrl(card.querySelector('img')?.src, '/logo.png');
            const isOut = card.dataset.outOfStock === 'true';
            const packSize = window.escapeClientHtml(card.querySelector('.clay-pill')?.textContent?.trim() || '1 unit');

            return `
                <div class="flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-emerald-500/10 dark:hover:bg-emerald-500/20 transition-colors cursor-pointer search-dropdown-item" data-id="${pid}">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <img src="${img}" alt="${title}" loading="lazy" decoding="async" class="w-9 h-9 object-contain rounded-lg bg-white dark:bg-slate-900 p-0.5 border border-[var(--glass-border)] shrink-0" onerror="this.src='/logo.png'">
                        <div class="min-w-0">
                            <p class="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">${title}</p>
                            <div class="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                <span>${packSize}</span>
                                <span class="font-black text-emerald-600 dark:text-emerald-400">₹${price}</span>
                            </div>
                        </div>
                    </div>
                    <div class="shrink-0">
                        ${isOut ? `
                            <span class="text-[9px] font-bold text-slate-400 px-2 py-0.5 rounded-full clay-pill">Out</span>
                        ` : `
                            <button type="button" class="clay-pill px-2.5 py-1 text-[10px] font-black text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/20 active:scale-95 transition-all cursor-pointer add-to-cart-btn" data-id="${pid}">
                                + ADD
                            </button>
                        `}
                    </div>
                </div>
            `;
        }).join('');

        dropdownEl.innerHTML = `
            <div class="space-y-1">
                <div class="px-2 py-1 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-[var(--glass-border)] pb-1">
                    <span>Snacks (${matchingCards.length})</span>
                    <span class="text-[9px] text-emerald-500 font-black">⚡ Instant</span>
                </div>
                ${itemsHtml}
                <button type="button" class="w-full mt-1 py-1.5 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-98 text-emerald-700 dark:text-emerald-300 text-xs font-black flex items-center justify-between transition-all cursor-pointer btn-view-all-search">
                    <span>View all ${matchingCards.length} results</span>
                    <span>↵ Enter</span>
                </button>
            </div>
        `;

        dropdownEl.querySelectorAll('.search-dropdown-item').forEach(el => {
            el.onclick = (e) => {
                if (e.target.closest('.add-to-cart-btn')) return;
                const pid = el.dataset.id;
                const targetCard = mainGrid.querySelector(`.product-card-item[data-product-id="${pid}"]`);
                if (targetCard) {
                    closeSearchDropdowns();
                    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    targetCard.classList.add('ring-2', 'ring-emerald-500');
                    setTimeout(() => targetCard.classList.remove('ring-2', 'ring-emerald-500'), 2500);
                }
            };
        });

        const viewAllBtn = dropdownEl.querySelector('.btn-view-all-search');
        if (viewAllBtn) {
            viewAllBtn.onclick = () => executeSearch(query);
        }
    }

    // Bind search input events
    [desktopSearch, mobileSearch].filter(Boolean).forEach(input => {
        const isDesktop = input === desktopSearch;
        const targetDropdown = isDesktop ? desktopDropdown : mobileDropdown;
        const targetClearBtn = isDesktop ? desktopClearBtn : mobileClearBtn;

        let searchDebounceTimer = null;
        input.oninput = (e) => {
            currentSearchQuery = e.target.value;
            // Sync values across inputs instantly
            if (desktopSearch && desktopSearch !== input) desktopSearch.value = currentSearchQuery;
            if (mobileSearch && mobileSearch !== input) mobileSearch.value = currentSearchQuery;

            // Toggle clear button instantly
            if (desktopClearBtn) desktopClearBtn.classList.toggle('hidden', !currentSearchQuery);
            if (mobileClearBtn) mobileClearBtn.classList.toggle('hidden', !currentSearchQuery);

            if (!currentSearchQuery) {
                clearTimeout(searchDebounceTimer);
                applyFilters();
                renderLiveSearchDropdown(targetDropdown, '');
                return;
            }

            clearTimeout(searchDebounceTimer);
            searchDebounceTimer = setTimeout(() => {
                applyFilters();
                renderLiveSearchDropdown(targetDropdown, currentSearchQuery);
            }, 120);
        };

        input.onfocus = () => {
            if (currentSearchQuery) {
                renderLiveSearchDropdown(targetDropdown, currentSearchQuery);
            }
        };

        input.onkeydown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                executeSearch(input.value);
            } else if (e.key === 'Escape') {
                closeSearchDropdowns();
            }
        };
    });

    // Bind Search Icon Buttons
    if (desktopSearchBtn) {
        desktopSearchBtn.onclick = () => executeSearch(desktopSearch?.value);
    }
    if (mobileSearchBtn) {
        mobileSearchBtn.onclick = () => executeSearch(mobileSearch?.value);
    }

    // Bind Clear Buttons
    if (desktopClearBtn) {
        desktopClearBtn.onclick = () => {
            if (desktopSearch) desktopSearch.value = '';
            if (mobileSearch) mobileSearch.value = '';
            desktopClearBtn.classList.add('hidden');
            if (mobileClearBtn) mobileClearBtn.classList.add('hidden');
            currentSearchQuery = '';
            closeSearchDropdowns();
            applyFilters();
            if (desktopSearch) desktopSearch.focus();
        };
    }
    if (mobileClearBtn) {
        mobileClearBtn.onclick = () => {
            if (desktopSearch) desktopSearch.value = '';
            if (mobileSearch) mobileSearch.value = '';
            mobileClearBtn.classList.add('hidden');
            if (desktopClearBtn) desktopClearBtn.classList.add('hidden');
            currentSearchQuery = '';
            closeSearchDropdowns();
            applyFilters();
            if (mobileSearch) mobileSearch.focus();
        };
    }

    // Click outside to close search dropdowns (deduplicated across navigations)
    if (window.__homeSearchClickHandler) {
        document.removeEventListener('click', window.__homeSearchClickHandler);
    }
    window.__homeSearchClickHandler = (e) => {
        if (!e.target.closest('#desktop-search-container') && !e.target.closest('#mobile-search-container')) {
            closeSearchDropdowns();
        }
    };
    document.addEventListener('click', window.__homeSearchClickHandler);

    // Keyboard shortcut '/' to focus search (deduplicated across navigations)
    if (window.__homeSearchKeyHandler) {
        document.removeEventListener('keydown', window.__homeSearchKeyHandler);
    }
    window.__homeSearchKeyHandler = (e) => {
        if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
            e.preventDefault();
            const searchInput = document.getElementById('desktop-search') || document.getElementById('mobile-search');
            if (searchInput) searchInput.focus();
        }
    };
    document.addEventListener('keydown', window.__homeSearchKeyHandler);

    // ============================================================
    // HERO PROMOTIONAL BANNER CAROUSEL CONTROLLER (SWIPE, ARROWS, AUTO-PLAY, REAL-TIME SYNC)
    // ============================================================
    const carouselTrack = document.getElementById('carousel-track');
    const carouselContainer = document.getElementById('hero-banner-carousel');
    const prevBtn = document.getElementById('carousel-prev-btn');
    const nextBtn = document.getElementById('carousel-next-btn');
    let currentSlide = 0;
    let autoSlideInterval = null;
    let isCarouselHovered = false;

    let totalSlides = document.querySelectorAll('#carousel-track .hero-carousel-slide').length || 4;
    let autoplayDelay = 4500;
    let autoplayEnabled = true;

    try {
        const cachedSettings = localStorage.getItem('lpuquick_carousel_settings');
        if (cachedSettings) {
            const parsed = JSON.parse(cachedSettings);
            if (parsed.autoplay_delay) autoplayDelay = Math.max(1000, Number(parsed.autoplay_delay));
            if (parsed.autoplay_enabled !== undefined) autoplayEnabled = Boolean(parsed.autoplay_enabled);
        }
    } catch (e) { }

    function syncCarouselContainerHeight() {
        const container = document.getElementById('hero-banner-carousel');
        const track = document.getElementById('carousel-track');
        if (!container || !track) return;
        const slides = track.querySelectorAll('.hero-carousel-slide');
        if (slides.length <= 1) {
            container.style.height = '';
            return;
        }
        const activeSlide = slides[currentSlide];
        if (!activeSlide) {
            container.style.height = '';
            return;
        }
        const h = activeSlide.getBoundingClientRect().height || activeSlide.offsetHeight;
        if (h > 0) {
            container.style.height = `${Math.ceil(h)}px`;
        }
    }

    function bindCarouselImageResize() {
        const track = document.getElementById('carousel-track');
        if (!track) return;
        track.querySelectorAll('img.announce-img').forEach(img => {
            if (!img.complete) {
                img.addEventListener('load', syncCarouselContainerHeight, { once: true });
            }
        });
        syncCarouselContainerHeight();
    }

    function updateCarouselView() {
        const track = document.getElementById('carousel-track');
        if (!track) return;
        track.style.transform = `translateX(-${currentSlide * 100}%)`;
        const dots = document.querySelectorAll('#carousel-dots .hero-carousel-dot');
        dots.forEach((d, idx) => {
            if (idx === currentSlide) {
                d.classList.add('active');
            } else {
                d.classList.remove('active');
            }
        });
        syncCarouselContainerHeight();
    }

    function nextSlide() {
        if (totalSlides <= 1) return;
        currentSlide = (currentSlide + 1) % totalSlides;
        updateCarouselView();
    }

    function prevSlide() {
        if (totalSlides <= 1) return;
        currentSlide = (currentSlide - 1 + totalSlides) % totalSlides;
        updateCarouselView();
    }

    function startAutoSlide() {
        stopAutoSlide();
        if (!autoplayEnabled || totalSlides <= 1 || isCarouselHovered) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        autoSlideInterval = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            nextSlide();
        }, autoplayDelay);
        window.__homeAutoSlideTimer = autoSlideInterval;
    }

    function stopAutoSlide() {
        if (window.__homeAutoSlideTimer) {
            clearInterval(window.__homeAutoSlideTimer);
            window.__homeAutoSlideTimer = null;
        }
        if (autoSlideInterval) {
            clearInterval(autoSlideInterval);
            autoSlideInterval = null;
        }
    }

    function rebindCarouselDots() {
        const dots = document.querySelectorAll('#carousel-dots .hero-carousel-dot');
        dots.forEach(dot => {
            dot.onclick = () => {
                const targetIdx = Number(dot.dataset.slideIndex);
                if (!isNaN(targetIdx)) {
                    currentSlide = targetIdx;
                    updateCarouselView();
                    startAutoSlide();
                }
            };
        });
    }

    function syncHomeCarousel(banners, settings) {
        const track = document.getElementById('carousel-track');
        if (!track) return;

        let active = [];
        if (Array.isArray(banners) && banners.length > 0) {
            active = banners.filter(b => b.is_active !== false);
            active.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
        }

        if (settings) {
            if (settings.autoplay_delay) {
                autoplayDelay = Math.max(1000, Number(settings.autoplay_delay));
            }
            if (settings.autoplay_enabled !== undefined) {
                autoplayEnabled = Boolean(settings.autoplay_enabled);
            }
        }

        if (active.length > 0) {
            totalSlides = active.length;
            track.innerHTML = active.map(renderHomeBannerSlideHTML).join('');

            const dotsContainer = document.getElementById('carousel-dots');
            if (dotsContainer) {
                dotsContainer.innerHTML = active.map((_, idx) => `
                    <button type="button" class="hero-carousel-dot ${idx === currentSlide ? 'active' : ''}" data-slide-index="${idx}" aria-label="Slide ${idx + 1}"></button>
                `).join('');
            }
            rebindCarouselDots();

            if (currentSlide >= totalSlides) {
                currentSlide = 0;
            }
            updateCarouselView();
            bindCarouselImageResize();
        } else {
            // When all posters are paused, display clean fallback banner
            totalSlides = 1;
            track.innerHTML = DEFAULT_HOME_BANNERS.slice(0, 1).map(renderHomeBannerSlideHTML).join('');
            const dotsContainer = document.getElementById('carousel-dots');
            if (dotsContainer) dotsContainer.innerHTML = '';
            currentSlide = 0;
            updateCarouselView();
            bindCarouselImageResize();
        }

        if (autoplayEnabled && !isCarouselHovered && totalSlides > 1) {
            startAutoSlide();
        } else {
            stopAutoSlide();
        }
    }

    // Expose global refresh function for real-time WebSocket & BroadcastChannel
    window.refreshHomeCarousel = function (payload) {
        if (!payload) return;
        const banners = payload.banners || payload.posters;
        const settings = payload.settings;
        if (window.api?.clearHomeCache) window.api.clearHomeCache();
        try {
            if (Array.isArray(banners)) {
                localStorage.setItem('lpuquick_active_banners', JSON.stringify(banners));
            }
            if (settings) {
                localStorage.setItem('lpuquick_carousel_settings', JSON.stringify(settings));
            }
        } catch (e) { }
        syncHomeCarousel(banners, settings);
    };

    if (carouselContainer && carouselTrack) {
        rebindCarouselDots();
        bindCarouselImageResize();
        if (window.__homeCarouselResizeHandler) {
            window.removeEventListener('resize', window.__homeCarouselResizeHandler);
        }
        window.__homeCarouselResizeHandler = () => syncCarouselContainerHeight();
        window.addEventListener('resize', window.__homeCarouselResizeHandler, { passive: true });
        startAutoSlide();

        // Pause on mouseenter, resume on mouseleave (laptop / desktop)
        carouselContainer.addEventListener('mouseenter', () => {
            isCarouselHovered = true;
            stopAutoSlide();
        });
        carouselContainer.addEventListener('mouseleave', () => {
            isCarouselHovered = false;
            startAutoSlide();
        });

        // Arrow buttons
        if (prevBtn) {
            prevBtn.onclick = (e) => {
                e.preventDefault();
                prevSlide();
                startAutoSlide();
            };
        }
        if (nextBtn) {
            nextBtn.onclick = (e) => {
                e.preventDefault();
                nextSlide();
                startAutoSlide();
            };
        }

        // Touch & Swipe Support (Mobile & Touch Laptops)
        let touchStartX = 0;
        let touchEndX = 0;
        carouselContainer.addEventListener('touchstart', (e) => {
            touchStartX = e.touches[0].clientX;
            stopAutoSlide();
        }, { passive: true });

        carouselContainer.addEventListener('touchend', (e) => {
            touchEndX = e.changedTouches[0].clientX;
            const diffX = touchEndX - touchStartX;
            if (Math.abs(diffX) > 40) {
                window.__carouselSwipedTimestamp = Date.now();
                if (diffX < 0) nextSlide();
                else prevSlide();
            }
            startAutoSlide();
        }, { passive: true });

        // Mouse Drag Support (Laptops & Desktops)
        let isMouseDown = false;
        let mouseStartX = 0;
        carouselContainer.addEventListener('mousedown', (e) => {
            isMouseDown = true;
            mouseStartX = e.clientX;
        });

        window.addEventListener('mouseup', (e) => {
            if (!isMouseDown) return;
            isMouseDown = false;
            const mouseDiffX = e.clientX - mouseStartX;
            if (Math.abs(mouseDiffX) > 40) {
                window.__carouselSwipedTimestamp = Date.now();
                if (mouseDiffX < 0) nextSlide();
                else prevSlide();
                startAutoSlide();
            }
        });

        // Fetch Edge-cached banners only when stale (> 120s since /api/home hydrated banners)
        if (!window.__homeBannersLastSyncedAt || (Date.now() - window.__homeBannersLastSyncedAt > 120000)) {
            window.__homeBannersLastSyncedAt = Date.now();
            fetch('/api/home/banners')
                .then(r => r.json())
                .then(res => {
                    if (res && res.success && Array.isArray(res.posters)) {
                        syncHomeCarousel(res.posters, res.settings);
                        try {
                            localStorage.setItem('lpuquick_active_banners', JSON.stringify(res.posters));
                            if (res.settings) {
                                localStorage.setItem('lpuquick_carousel_settings', JSON.stringify(res.settings));
                            }
                        } catch (e) { }
                    }
                })
                .catch(() => { });
        }

        // Listen for Realtime Events (deduplicated across Home mounts)
        if (window.__homeAdsUpdatedHandler) {
            window.removeEventListener('advertisementsUpdated', window.__homeAdsUpdatedHandler);
        }
        window.__homeAdsUpdatedHandler = (e) => {
            if (e.detail) window.refreshHomeCarousel(e.detail);
        };
        window.addEventListener('advertisementsUpdated', window.__homeAdsUpdatedHandler);

        if (window.__homeAdsStorageHandler) {
            window.removeEventListener('storage', window.__homeAdsStorageHandler);
        }
        window.__homeAdsStorageHandler = (e) => {
            if (e.key === 'lpuquick_active_banners' && e.newValue) {
                try {
                    const parsed = JSON.parse(e.newValue);
                    if (Array.isArray(parsed)) syncHomeCarousel(parsed);
                } catch (err) { }
            }
        };
        window.addEventListener('storage', window.__homeAdsStorageHandler);

        try {
            if (window.__homeAdsBroadcastChannel) {
                window.__homeAdsBroadcastChannel.close();
            }
            const syncChannel = new BroadcastChannel('lpuquick_ads_sync');
            syncChannel.onmessage = (e) => {
                if (e.data && (e.data.posters || e.data.banners || e.data.settings)) {
                    window.refreshHomeCarousel(e.data);
                }
            };
            window.__homeAdsBroadcastChannel = syncChannel;
        } catch (e) { }
    }

    // ============================================================
    // SHELF SCROLL CONTROLS (LAPTOP & DESKTOP SMOOTH SCROLL)
    // ============================================================
    document.querySelectorAll('.shelf-scroll-btn').forEach(btn => {
        btn.onclick = () => {
            const shelf = btn.closest('.category-secondary-shelf');
            if (!shelf) return;
            const track = shelf.querySelector('.shelf-scroll-track') || shelf.querySelector('.overflow-x-auto');
            if (!track) return;
            const isLeft = btn.classList.contains('shelf-scroll-left');
            track.scrollBy({
                left: isLeft ? -260 : 260,
                behavior: 'smooth'
            });
        };
    });

    // Initial filter apply
    applyFilters();

    // Check for pending scroll target (e.g. from banner click on another page)
    const pendingScrollId = sessionStorage.getItem('lpuquick_pending_scroll');
    if (pendingScrollId) {
        sessionStorage.removeItem('lpuquick_pending_scroll');
        setTimeout(() => {
            const el = document.getElementById(pendingScrollId);
            if (el) {
                const headerOffset = 76;
                const offsetPosition = el.getBoundingClientRect().top + window.pageYOffset - headerOffset;
                window.scrollTo({ top: Math.max(0, offsetPosition), behavior: 'smooth' });
                el.classList.add('ring-2', 'ring-emerald-500/60', 'transition-all');
                setTimeout(() => el.classList.remove('ring-2', 'ring-emerald-500/60'), 1500);
            }
        }, 180);
    }

    // Sync PWA Install State
    if (typeof window.updateInstallUIState === 'function') {
        window.updateInstallUIState();
    }
};
