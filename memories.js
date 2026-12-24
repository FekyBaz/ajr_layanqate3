(function () {
    'use strict';

    // Single source: lib/config.js (loaded before this script)
    const API_BASE = window.AppConfig.API_BASE;

    // Timeout-bounded fetch (lib/fetch-utils.js when loaded, see #145).
    function timedFetch(url, options) {
        if (globalThis.FetchUtils) return globalThis.FetchUtils.fetchWithTimeout(url, options);
        return fetch(url, options);
    }

    const stateEl = document.getElementById('memoriesState');
    const listEl = document.getElementById('memoriesList');
    const paginationEl = document.getElementById('memoriesPagination');
    const prevBtn = document.getElementById('memoriesPrev');
    const nextBtn = document.getElementById('memoriesNext');
    const pageInfoEl = document.getElementById('memoriesPageInfo');

    const totalBadge = document.getElementById('totalMemoriesBadge');
    const totalCountEl = document.getElementById('totalMemoriesCount');
    const searchInput = document.getElementById('memoriesSearchInput');
    const searchClear = document.getElementById('memoriesSearchClear');

    if (!stateEl || !listEl || !paginationEl || !prevBtn || !nextBtn || !pageInfoEl) return;

    const pageSize = 16;
    let currentPage = 1;
    let currentSearch = '';
    let searchDebounceTimeout = null;

    // Single source: lib/escape.js (loaded before this script), fallback kept
    // so the list still renders if the shared lib fails to load.
    const Escape = globalThis.EscapeLib || {
        escapeHtml(str) {
            if (!str) return '';
            return String(str).replace(/[&<>'"]/g, (tag) => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
            }[tag] || tag));
        },
    };

    function escapeHtml(str) {
        return Escape.escapeHtml(str);
    }

    const skeletonCount = 6;

    // One skeleton shape for the whole site (skeleton.css). It mirrors the
    // real card below so the grid does not jump when the data arrives.
    function createSkeletonCard() {
        const card = document.createElement('article');
        card.className = 'memory-premium-card loading-card';
        card.setAttribute('aria-hidden', 'true');
        card.innerHTML = `
            <div class="loading-card__row">
                <span class="loading-block loading-block--badge"></span>
                <span class="loading-block loading-block--date"></span>
            </div>
            <div class="loading-card__body">
                <span class="loading-block loading-block--title"></span>
                <span class="loading-block loading-block--line"></span>
            </div>
            <span class="loading-block loading-block--button"></span>
        `;
        return card;
    }

    function showSkeletons() {
        listEl.innerHTML = '';
        for (let i = 0; i < skeletonCount; i += 1) {
            listEl.appendChild(createSkeletonCard());
        }
        listEl.hidden = false;
        stateEl.hidden = false;
        stateEl.classList.add('loading-status');
        stateEl.textContent = 'جارٍ تحميل الصفحات...';
    }

    function clearLoadingStatus() {
        stateEl.classList.remove('loading-status');
    }

    function createCard(memory) {
        const card = document.createElement('article');
        card.className = 'memory-premium-card';

        let dateStr = '';
        if (memory.approved_at) {
            try {
                const date = new Date(memory.approved_at);
                dateStr = date.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
            } catch (e) {}
        }

        const cleanName = escapeHtml(memory.deceased_name);
        const cleanSlug = encodeURIComponent(memory.slug);

        card.innerHTML = `
            <div class="memory-premium-card__header">
                <span class="memory-premium-card__badge">
                    <span>صدقة جارية</span>
                </span>
                ${dateStr ? `<span class="memory-premium-card__date">${dateStr}</span>` : ''}
            </div>
            <div class="memory-premium-card__body">
                <h2 class="memory-premium-card__name">${cleanName}</h2>
                <p class="memory-premium-card__dua">اللهم اغفر له وارحمه وأسكنه فسيح جناتك</p>
            </div>
            <div class="memory-premium-card__footer">
                <a href="/memory/${cleanSlug}" class="btn memory-premium-card__btn">
                    <span>اقرأ وادعُ له</span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin-inline-start:4px"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                </a>
            </div>
        `;

        return card;
    }

    async function loadMemories(page = 1) {
        // Ignore stale responses when search/page changes mid-flight.
        const seq = ++loadMemories.seq;
        showSkeletons();

        try {
            const queryParams = new URLSearchParams({
                page,
                pageSize,
                search: currentSearch
            });

            const response = await timedFetch(`${API_BASE}/api/memories/all?${queryParams}`);
            const result = await response.json();

            if (seq !== loadMemories.seq) return; // superseded

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'تعذر تحميل الصفحات');
            }

            const memories = result.data || [];
            const pagination = result.pagination || { page: 1, totalPages: 1, total: 0 };

            if (totalBadge && totalCountEl && pagination.total > 0) {
                totalCountEl.textContent = pagination.total;
                totalBadge.hidden = false;
            }

            listEl.innerHTML = '';

            if (memories.length === 0) {
                listEl.hidden = true;
                clearLoadingStatus();
                if (currentSearch) {
                    stateEl.textContent = `لا توجد نتائج مطابقة لـ "${currentSearch}".`;
                } else {
                    stateEl.textContent = 'لا توجد صفحات منشورة بعد.';
                }
                paginationEl.hidden = true;
                return;
            }

            memories.forEach(memory => {
                listEl.appendChild(createCard(memory));
            });

            currentPage = pagination.page || page;
            pageInfoEl.textContent = `الصفحة ${currentPage} من ${pagination.totalPages || 1}`;
            prevBtn.disabled = currentPage <= 1;
            nextBtn.disabled = currentPage >= (pagination.totalPages || 1);

            clearLoadingStatus();
            stateEl.hidden = true;
            listEl.hidden = false;
            paginationEl.hidden = (pagination.totalPages || 1) <= 1;

        } catch (err) {
            if (seq !== loadMemories.seq) return; // superseded, keep newer state
            clearLoadingStatus();
            listEl.hidden = true;
            listEl.innerHTML = '';
            stateEl.hidden = false;
            stateEl.textContent = 'حدث خطأ أثناء تحميل الصفحات. حاول مرة أخرى لاحقًا.';
            paginationEl.hidden = true;
        }
    }
    loadMemories.seq = 0;

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            currentSearch = e.target.value.trim();
            if (searchClear) {
                searchClear.hidden = currentSearch.length === 0;
            }

            if (searchDebounceTimeout) clearTimeout(searchDebounceTimeout);
            searchDebounceTimeout = setTimeout(() => {
                currentPage = 1;
                loadMemories(currentPage);
            }, 350);
        });
    }

    if (searchClear && searchInput) {
        searchClear.addEventListener('click', () => {
            searchInput.value = '';
            currentSearch = '';
            searchClear.hidden = true;
            searchInput.focus();
            currentPage = 1;
            loadMemories(currentPage);
        });
    }

    prevBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            loadMemories(currentPage - 1);
            window.scrollTo({ top: document.querySelector('.memories-controls')?.offsetTop - 50, behavior: 'smooth' });
        }
    });

    nextBtn.addEventListener('click', () => {
        loadMemories(currentPage + 1);
        window.scrollTo({ top: document.querySelector('.memories-controls')?.offsetTop - 50, behavior: 'smooth' });
    });

    loadMemories();
})();
