/**
 * ═══════════════════════════════════════════════════════════════════════════
 * أجر لا ينقطع - Memorial Page Script (memory.js)
 * Public memorial page: fetches memory by slug, renders with textContent,
 * handles interactions with client-side throttling.
 * ═══════════════════════════════════════════════════════════════════════════
 */

(function () {
    'use strict';

    // ═══════════════════════════════════════════════════════════════════
    // Configuration
    // ═══════════════════════════════════════════════════════════════════
    // Single source: lib/config.js (loaded before this script)
    const API_BASE = window.AppConfig.API_BASE;

    // Client-side cooldown per button (UX only — real limit in RPC)
    const INTERACTION_COOLDOWN_MS = 5000;

    // ═══════════════════════════════════════════════════════════════════
    // DOM Elements
    // ═══════════════════════════════════════════════════════════════════
    const loadingEl = document.getElementById('memory-loading');
    const errorEl = document.getElementById('memory-error');
    const errorTextEl = document.getElementById('memory-error-text');
    const cardEl = document.getElementById('memory-card');

    // Header
    const nameEl = document.getElementById('memory-name');
    const relationEl = document.getElementById('memory-relation');
    const activeBadge = document.getElementById('memory-active-badge');
    const approvedBadge = document.getElementById('memory-approved-badge');

    // Sections
    const sectionAbout = document.getElementById('section-about');
    const bioContainer = document.getElementById('bio-container');
    const bioEl = document.getElementById('memory-biography');
    const traitsContainer = document.getElementById('traits-container');
    const traitsEl = document.getElementById('memory-traits');

    const sectionCharity = document.getElementById('section-charity');
    const charityTextContainer = document.getElementById('charity-text-container');
    const charityEl = document.getElementById('memory-charity');
    const charityLinksContainer = document.getElementById('charity-links-container');
    const linksContainer = document.getElementById('links-container');

    const sectionStory = document.getElementById('section-story');
    const storyEl = document.getElementById('memory-story');

    // Legacy fallback
    const messageEl = document.getElementById('memory-message');

    // Share Button
    const btnSharePage = document.getElementById('btn-share-page');

    // State
    let memoryData = null;

    // ═══════════════════════════════════════════════════════════════════
    // Slug Extraction
    // ═══════════════════════════════════════════════════════════════════
    function getSlugFromPath() {
        // Try path-based: /memory/slug-here
        const parts = window.location.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && parts[0] === 'memory') {
            try {
                return decodeURIComponent(parts[1]);
            } catch {
                return null; // malformed escape sequence → invalid slug page
            }
        }
        // Fallback: ?slug=slug-here (direct URL or query-based access)
        const params = new URLSearchParams(window.location.search);
        const slugParam = params.get('slug');
        if (slugParam && slugParam.trim()) {
            return slugParam.trim();
        }
        return null;
    }

    // ═══════════════════════════════════════════════════════════════════
    // API Helpers
    // ═══════════════════════════════════════════════════════════════════
    // Timeout-bounded fetch (lib/fetch-utils.js when loaded, see #145).
    function timedFetch(url, options) {
        if (globalThis.FetchUtils) return globalThis.FetchUtils.fetchWithTimeout(url, options);
        return fetch(url, options);
    }

    async function fetchMemory(slug) {
        const response = await timedFetch(`${API_BASE}/api/memory/view?slug=${encodeURIComponent(slug)}`);
        return response.json();
    }

    async function sendInteraction(memoryId, interactionType) {
        const response = await timedFetch(`${API_BASE}/api/memory/interact`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                memory_id: memoryId,
                interaction_type: interactionType,
            }),
        });
        return response.json();
    }

    // ═══════════════════════════════════════════════════════════════════
    // Render (textContent only — no innerHTML for user data)
    // ═══════════════════════════════════════════════════════════════════
    function renderMemory(memory) {
        // --- Header ---
        nameEl.textContent = memory.deceased_name;
        if (memory.relation) {
            relationEl.textContent = memory.relation;
            relationEl.classList.add('visible');
        }

        // --- Badges (Phase 2 feature retained) ---
        if (memory.is_active) {
            activeBadge.classList.remove('hidden');
        }
        if (memory.approved_at) {
            const approvedDate = new Date(memory.approved_at).toLocaleDateString('ar-EG');
            approvedBadge.textContent = 'نُشرت بتاريخ ' + approvedDate;
            approvedBadge.classList.remove('hidden');
        }

        // --- Structured Content (Phase 3) ---
        let hasStructuredContent = false;

        // About Section
        if (memory.biography || memory.good_traits) {
            hasStructuredContent = true;
            sectionAbout.classList.remove('hidden');

            if (memory.biography) {
                bioEl.textContent = memory.biography;
                bioContainer.classList.remove('hidden');
            } else {
                bioContainer.classList.add('hidden');
            }

            if (memory.good_traits) {
                traitsEl.textContent = memory.good_traits;
                traitsContainer.classList.remove('hidden');
                traitsContainer.style.marginTop = memory.biography ? '20px' : '0';
            } else {
                traitsContainer.classList.add('hidden');
            }
        } else {
            sectionAbout.classList.add('hidden');
        }

        // Charity Section
        let hasCharity = false;
        const validLinks = Array.isArray(memory.external_links) ? memory.external_links.filter(link => link && link.url) : [];
        const hasLinks = validLinks.length > 0;

        if (memory.ongoing_charity || hasLinks) {
            hasCharity = true;
            sectionCharity.classList.remove('hidden');

            if (memory.ongoing_charity) {
                charityEl.textContent = memory.ongoing_charity;
                charityTextContainer.classList.remove('hidden');
            } else {
                charityTextContainer.classList.add('hidden');
            }

            if (hasLinks) {
                charityLinksContainer.classList.remove('hidden');
                charityLinksContainer.style.marginTop = memory.ongoing_charity ? '20px' : '0';
                linksContainer.innerHTML = ''; // clear initial safe

                validLinks.forEach(link => {
                    const a = document.createElement('a');
                    a.href = link.url;
                    a.className = 'external-link';
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                    a.textContent = link.title || link.url;
                    linksContainer.appendChild(a);
                });
            } else {
                charityLinksContainer.classList.add('hidden');
            }
        } else {
            sectionCharity.classList.add('hidden');
        }

        // Story Section
        if (memory.story) {
            hasStructuredContent = true;
            storyEl.textContent = memory.story;
            sectionStory.classList.remove('hidden');
        } else {
            sectionStory.classList.add('hidden');
        }

        // Legacy Fallback (if no bio exists, show old message)
        if (!hasStructuredContent && memory.message) {
            messageEl.textContent = memory.message;
            messageEl.classList.remove('hidden');
        } else {
            messageEl.classList.add('hidden');
        }

        // Update page title
        document.title = `صدقة جارية على روح ${memory.deceased_name} | أجر لا ينقطع`;

        // Show card, hide loading
        loadingEl.classList.add('hidden');
        cardEl.classList.remove('hidden');

        // Initialize Dhikr Cards
        initDhikrSection(memory);

        // Initialize Surah Yaseen Modal
        initYaseenModal(memory);

        // Initialize Proposed Edit Modal
        initEditModal(memory);
    }

    function showError(message) {
        errorTextEl.textContent = message;
        loadingEl.classList.add('hidden');
        errorEl.classList.remove('hidden');
    }

    // ═══════════════════════════════════════════════════════════════════
    // Ripple Effect
    // ═══════════════════════════════════════════════════════════════════
    function createRipple(button, event) {
        const ripple = document.createElement('span');
        ripple.classList.add('ripple');
        const rect = button.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        ripple.style.width = ripple.style.height = size + 'px';
        ripple.style.left = (event.clientX - rect.left - size / 2) + 'px';
        ripple.style.top = (event.clientY - rect.top - size / 2) + 'px';
        button.appendChild(ripple);
        ripple.addEventListener('animationend', () => ripple.remove());
    }

    // ═══════════════════════════════════════════════════════════════════
    // Share Functionality
    // ═══════════════════════════════════════════════════════════════════
    function getMemoryShareUrl() {
        const slug = memoryData?.slug || memoryData?.id;
        if (!slug) return window.location.href;
        return `${window.location.origin}/memory/${encodeURIComponent(slug)}`;
    }

    async function handleShare(anchor) {
        const url = getMemoryShareUrl();
        const title = `صدقة جارية على روح ${memoryData.deceased_name}`;
        const text = `صدقة جارية على روح ${memoryData.deceased_name}\n\nمن مشروع أجر لا ينقطع`;

        if (globalThis.ShareMenu) {
            globalThis.ShareMenu.open(anchor, { url, text, title });
            return;
        }

        if (navigator.share) {
            try {
                await navigator.share({ title, url });
            } catch (e) {
                // User cancelled or error — fall through to clipboard
                if (e.name !== 'AbortError') {
                    copyToClipboard(url);
                }
            }
        } else {
            copyToClipboard(url);
        }
    }

    function copyToClipboard(text) {
        // Single source lib/share.js when loaded; local fallback otherwise.
        // Toast fires after the attempt either way (previous behavior).
        if (globalThis.ShareLib) {
            globalThis.ShareLib.copyText(text).then(
                () => showToast('تم نسخ الرابط'),
                () => showToast('تم نسخ الرابط'),
            );
            return;
        }
        navigator.clipboard.writeText(text).then(() => {
            showToast('تم نسخ الرابط');
        }).catch(() => {
            // Fallback
            const input = document.createElement('input');
            input.value = text;
            document.body.appendChild(input);
            input.select();
            document.execCommand('copy');
            document.body.removeChild(input);
            showToast('تم نسخ الرابط');
        });
    }

    function showToast(message) {
        // Create a temporary toast notification
        const toast = document.createElement('div');
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
            background: var(--color-accent, #8c6a35); color: white;
            padding: 10px 24px; border-radius: 999px; font-size: 14px;
            font-family: var(--font-primary); z-index: 9999;
            opacity: 0; transition: opacity 0.3s;
        `;
        document.body.appendChild(toast);
        requestAnimationFrame(() => { toast.style.opacity = '1'; });
        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }, 2000);
    }

    // ═══════════════════════════════════════════════════════════════════
    // Share Button Handler
    // ═══════════════════════════════════════════════════════════════════
    if (btnSharePage) {
        btnSharePage.addEventListener('click', function (e) {
            if (!memoryData) return;
            createRipple(btnSharePage, e);
            handleShare(btnSharePage);
            sendInteraction(memoryData.id, 'share').catch(() => { });
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // Dedicate Dhikr (Tasbeeh) Section
    // ═══════════════════════════════════════════════════════════════════
    const azkar = [
        { id: 1, text: "سبحان الله", target: 33 },
        { id: 2, text: "الحمد لله", target: 33 },
        { id: 3, text: "الله أكبر", target: 33 },
        { id: 4, text: "لا إله إلا الله", target: 33 },
    ];

    function initDhikrSection(memory) {
        const sectionDhikr = document.getElementById('section-dhikr');
        const container = document.getElementById('dhikr-cards-container');
        if (!sectionDhikr || !container) return;

        sectionDhikr.classList.remove('hidden');
        container.innerHTML = '';

        const slugKey = memory.slug || memory.id;

        azkar.forEach(item => {
            const storageKey = `ajr_dhikr_${slugKey}_${item.id}`;
            let currentVal = parseInt(localStorage.getItem(storageKey), 10) || 0;
            if (currentVal > item.target) currentVal = item.target;

            const isCompleted = currentVal >= item.target;
            const progressPercent = Math.min(100, Math.round((currentVal / item.target) * 100));

            const card = document.createElement('div');
            card.className = `dhikr-card ${isCompleted ? 'completed' : ''}`;
            card.dataset.id = item.id;

            card.innerHTML = `
                <div class="dhikr-card__header">
                    <span class="dhikr-card__title">${item.text}</span>
                </div>
                
                <div class="dhikr-card__counter">
                    <span class="dhikr-card__number" id="dhikr-num-${item.id}">${Number(currentVal).toLocaleString('ar-EG', { useGrouping: false })}</span>
                    <span class="dhikr-card__divider">من</span>
                    <span class="dhikr-card__total">${Number(item.target).toLocaleString('ar-EG', { useGrouping: false })}</span>
                </div>
                
                <div class="dhikr-card__track">
                    <div class="dhikr-card__bar" id="dhikr-bar-${item.id}"></div>
                </div>
                
                <div class="dhikr-card__buttons">
                    <button class="dhikr-btn dhikr-btn--tasbeeh" id="dhikr-btn-${item.id}" ${isCompleted ? 'disabled' : ''} type="button">
                        <span class="dhikr-btn__icon" id="dhikr-btn-icon-${item.id}" aria-hidden="true">${isCompleted ? '✓' : ''}</span>
                        <span class="dhikr-btn__text" id="dhikr-btn-text-${item.id}">${isCompleted ? 'تمت' : 'تسبيحة'}</span>
                    </button>
                    <button class="dhikr-btn dhikr-btn--reset" id="dhikr-reset-${item.id}" title="إعادة العداد للصفر" type="button">
                        <span aria-hidden="true">↺</span>
                    </button>
                </div>
            `;

            container.appendChild(card);

            const countBtn = card.querySelector(`#dhikr-btn-${item.id}`);
            const resetBtn = card.querySelector(`#dhikr-reset-${item.id}`);
            const numEl = card.querySelector(`#dhikr-num-${item.id}`);
            const barEl = card.querySelector(`#dhikr-bar-${item.id}`);
            // Programmatic style (CSP-safe; no style= attribute in markup)
            barEl.style.width = `${progressPercent}%`;
            const btnText = card.querySelector(`#dhikr-btn-text-${item.id}`);
            const btnIcon = card.querySelector(`#dhikr-btn-icon-${item.id}`);

            let isThrottled = false;

            countBtn.addEventListener('click', (e) => {
                if (isThrottled || currentVal >= item.target) return;
                isThrottled = true;
                setTimeout(() => { isThrottled = false; }, 80);

                createRipple(countBtn, e);

                currentVal++;
                localStorage.setItem(storageKey, currentVal);

                numEl.textContent = currentVal;
                numEl.style.transform = 'scale(1.25)';
                setTimeout(() => { numEl.style.transform = 'scale(1)'; }, 150);

                const newPct = Math.min(100, Math.round((currentVal / item.target) * 100));
                barEl.style.width = `${newPct}%`;

                if (currentVal >= item.target) {
                    card.classList.add('completed', 'celebrate');
                    countBtn.disabled = true;
                    btnText.textContent = 'تمت';
                    btnIcon.textContent = '✓';

                    if (navigator.vibrate) {
                        try { navigator.vibrate([50, 50, 50]); } catch (err) { }
                    }
                    showToast(`تقبل الله! أتممت تسبيح "${item.text}"`);

                    sendInteraction(memory.id, 'tasbeeh').catch(() => { });
                }
            });

            resetBtn.addEventListener('click', () => {
                currentVal = 0;
                localStorage.setItem(storageKey, 0);

                card.classList.remove('completed', 'celebrate');
                countBtn.disabled = false;
                btnText.textContent = 'تسبيحة';
                btnIcon.textContent = '';

                numEl.textContent = '0';
                barEl.style.width = '0%';
            });
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // Quran Dedication (Surah Yaseen Modal)
    // ═══════════════════════════════════════════════════════════════════
    function initYaseenModal(memory) {
        const btnOpen = document.getElementById('btn-open-yaseen');
        const modal = document.getElementById('yaseen-modal');
        const btnClose = document.getElementById('btn-close-yaseen');
        const backdrop = modal ? modal.querySelector('.yaseen-modal__backdrop') : null;
        const btnComplete = document.getElementById('btn-complete-yaseen');

        if (!btnOpen || !modal) return;

        const useHelper = typeof window.ModalHelper !== 'undefined';

        function openModal() {
            if (useHelper) {
                window.ModalHelper.open(modal, btnOpen);
                return;
            }
            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
            // Reset scroll position to top of Surah Yaseen when opened
            const bodyEl = modal.querySelector('.yaseen-modal__body');
            if (bodyEl) bodyEl.scrollTop = 0;
            const fallbackFocus = modal.querySelector('[data-autofocus]') || btnClose;
            if (fallbackFocus) fallbackFocus.focus();
        }

        function closeModal() {
            if (useHelper) {
                window.ModalHelper.close(modal);
                return;
            }
            modal.classList.add('hidden');
            document.body.style.overflow = '';
            btnOpen.focus();
        }

        const QURAN_SELECTIONS = {
            fatiha: {
                title: 'سورة الفاتحة',
                text: 'ٱلۡحَمۡدُ لِلَّهِ رَبِّ ٱلۡعَٰلَمِينَ (1) ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ (2) مَٰلِكِ يَوۡمِ ٱلدِّينِ (3) إِيَّاكَ نَعۡبُدُ وَإِيَّاكَ نَسۡتَعِينُ (4) ٱهۡدِنَا ٱلصِّرَٰطَ ٱلۡمُسۡتَقِيمَ (5) صِرَٰطَ ٱلَّذِينَ أَنۡعَمۡتَ عَلَيۡهِمۡ غَيۡرِ ٱلۡمَغۡضُوبِ عَلَيۡهِمۡ وَلَا ٱلضَّآلِّينَ (6)'
            },
            ikhlas: {
                title: 'سورة الإخلاص',
                text: 'قُلۡ هُوَ ٱللَّهُ أَحَدٌ (1) ٱللَّهُ ٱلصَّمَدُ (2) لَمۡ يَلِدۡ وَلَمۡ يُولَدۡ (3) وَلَمۡ يَكُن لَّهُۥ كُفُوًا أَحَدٌ (4)'
            },
            kursi: {
                title: 'آية الكرسي',
                text: 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلۡحَيُّ ٱلۡقَيُّومُۚ لَا تَأۡخُذُهُۥ سِنَةٌ وَلَا نَوۡمٌۚ لَّهُۥ مَا فِي ٱلسَّمَٰوَٰتِ وَمَا فِي ٱلۡأَرۡضِۗ مَن ذَا ٱلَّذِي يَشۡفَعُ عِندَهُۥٓ إِلَّا بِإِذۡنِهِۦۚ يَعۡلَمُ مَا بَيۡنَ أَيۡدِيهِمۡ وَمَا خَلۡفَهُمۡۖ وَلَا يُحِيطُونَ بِشَيۡءٍ مِّنۡ عِلۡمِهِۦٓ إِلَّا بِمَا شَآءَۚ وَسِعَ كُرۡسِيُّهُ ٱلسَّمَٰوَٰتِ وَٱلۡأَرۡضَۖ وَلَا يَـُٔودُهُۥ حِفۡظُهُمَاۚ وَهُوَ ٱلۡعَلِيُّ ٱلْعَظِيمُ'
            },
            mulk: {
        title: 'سورة الملك',
        text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\n\nتَبَٰرَكَ ٱلَّذِى بِيَدِهِ ٱلْمُلْكُ وَهُوَ عَلَىٰ كُلِّ شَىْءٍۢ قَدِيرٌ (1) ٱلَّذِى خَلَقَ ٱلْمَوْتَ وَٱلْحَيَوٰةَ لِيَبْلُوَكُمْ أَيُّكُمْ أَحْسَنُ عَمَلًۭا ۚ وَهُوَ ٱلْعَزِيزُ ٱلْغَفُورُ (2) ٱلَّذِى خَلَقَ سَبْعَ سَمَٰوَٰتٍۢ طِبَاقًۭا ۖ مَّا تَرَىٰ فِى خَلْقِ ٱلرَّحْمَٰنِ مِن تَفَٰوُتٍۢ ۖ فَٱرْجِعِ ٱلْبَصَرَ هَلْ تَرَىٰ مِن فُطُورٍۢ (3) ثُمَّ ٱرْجِعِ ٱلْبَصَرَ كَرَّتَيْنِ يَنقَلِبْ إِلَيْكَ ٱلْبَصَرُ خَاسِئًۭا وَهُوَ حَسِيرٌۭ (4) وَلَقَدْ زَيَّنَّا ٱلسَّمَآءَ ٱلدُّنْيَا بِمَصَٰبِيحَ وَجَعَلْنَٰهَا رُجُومًۭا لِّلشَّيَٰطِينِ ۖ وَأَعْتَدْنَا لَهُمْ عَذَابَ ٱلسَّعِيرِ (5) وَلِلَّذِينَ كَفَرُوا۟ بِرَبِّهِمْ عَذَابُ جَهَنَّمَ ۖ وَبِئْسَ ٱلْمَصِيرُ (6) إِذَآ أُلْقُوا۟ فِيهَا سَمِعُوا۟ لَهَا شَهِيقًۭا وَهِىَ تَفُورُ (7) تَكَادُ تَمَيَّزُ مِنَ ٱلْغَيْظِ ۖ كُلَّمَآ أُلْقِىَ فِيهَا فَوْجٌۭ سَأَلَهُمْ خَزَنَتُهَآ أَلَمْ يَأْتِكُمْ نَذِيرٌۭ (8) قَالُوا۟ بَلَىٰ قَدْ جَآءَنَا نَذِيرٌۭ فَكَذَّبْنَا وَقُلْنَا مَا نَزَّلَ ٱللَّهُ مِن شَىْءٍ إِنْ أَنتُمْ إِلَّا فِى ضَلَٰلٍۢ كَبِيرٍۢ (9) وَقَالُوا۟ لَوْ كُنَّا نَسْمَعُ أَوْ نَعْقِلُ مَا كُنَّا فِىٓ أَصْحَٰبِ ٱلسَّعِيرِ (10) فَٱعْتَرَفُوا۟ بِذَنۢبِهِمْ فَسُحْقًۭا لِّأَصْحَٰبِ ٱلسَّعِيرِ (11) إِنَّ ٱلَّذِينَ يَخْشَوْنَ رَبَّهُم بِٱلْغَيْبِ لَهُم مَّغْفِرَةٌۭ وَأَجْرٌۭ كَبِيرٌۭ (12) وَأَسِرُّوا۟ قَوْلَكُمْ أَوِ ٱجْهَرُوا۟ بِهِۦٓ ۖ إِنَّهُۥ عَلِيمٌۢ بِذَاتِ ٱلصُّدُورِ (13) أَلَا يَعْلَمُ مَنْ خَلَقَ وَهُوَ ٱللَّطِيفُ ٱلْخَبِيرُ (14) هُوَ ٱلَّذِى جَعَلَ لَكُمُ ٱلْأَرْضَ ذَلُولًۭا فَٱمْشُوا۟ فِى مَنَاكِبِهَا وَكُلُوا۟ مِن رِّزْقِهِۦ ۖ وَإِلَيْهِ ٱلنُّشُورُ (15) ءَأَمِنتُم مَّن فِى ٱلسَّمَآءِ أَن يَخْسِفَ بِكُمُ ٱلْأَرْضَ فَإِذَا هِىَ تَمُورُ (16) أَمْ أَمِنتُم مَّن فِى ٱلسَّمَآءِ أَن يُرْسِلَ عَلَيْكُمْ حَاصِبًۭا ۖ فَسَتَعْلَمُونَ كَيْفَ نَذِيرِ (17) وَلَقَدْ كَذَّبَ ٱلَّذِينَ مِن قَبْلِهِمْ فَكَيْفَ كَانَ نَكِيرِ (18) أَوَلَمْ يَرَوْا۟ إِلَى ٱلطَّيْرِ فَوْقَهُمْ صَٰٓفَّٰتٍۢ وَيَقْبِضْنَ ۚ مَا يُمْسِكُهُنَّ إِلَّا ٱلرَّحْمَٰنُ ۚ إِنَّهُۥ بِكُلِّ شَىْءٍۭ بَصِيرٌ (19) أَمَّنْ هَٰذَا ٱلَّذِى هُوَ جُندٌۭ لَّكُمْ يَنصُرُكُم مِّن دُونِ ٱلرَّحْمَٰنِ ۚ إِنِ ٱلْكَٰفِرُونَ إِلَّا فِى غُرُورٍ (20) أَمَّنْ هَٰذَا ٱلَّذِى يَرْزُقُكُمْ إِنْ أَمْسَكَ رِزْقَهُۥ ۚ بَل لَّجُّوا۟ فِى عُتُوٍّۢ وَنُفُورٍ (21) أَفَمَن يَمْشِى مُكِبًّا عَلَىٰ وَجْهِهِۦٓ أَهْدَىٰٓ أَمَّن يَمْشِى سَوِيًّا عَلَىٰ صِرَٰطٍۢ مُّسْتَقِيمٍۢ (22) قُلْ هُوَ ٱلَّذِىٓ أَنشَأَكُمْ وَجَعَلَ لَكُمُ ٱلسَّمْعَ وَٱلْأَبْصَٰرَ وَٱلْأَفْـِٔدَةَ ۖ قَلِيلًۭا مَّا تَشْكُرُونَ (23) قُلْ هُوَ ٱلَّذِى ذَرَأَكُمْ فِى ٱلْأَرْضِ وَإِلَيْهِ تُحْشَرُونَ (24) وَيَقُولُونَ مَتَىٰ هَٰذَا ٱلْوَعْدُ إِن كُنتُمْ صَٰدِقِينَ (25) قُلْ إِنَّمَا ٱلْعِلْمُ عِندَ ٱللَّهِ وَإِنَّمَآ أَنَا۠ نَذِيرٌۭ مُّبِينٌۭ (26) فَلَمَّا رَأَوْهُ زُلْفَةًۭ سِيٓـَٔتْ وُجُوهُ ٱلَّذِينَ كَفَرُوا۟ وَقِيلَ هَٰذَا ٱلَّذِى كُنتُم بِهِۦ تَدَّعُونَ (27) قُلْ أَرَءَيْتُمْ إِنْ أَهْلَكَنِىَ ٱللَّهُ وَمَن مَّعِىَ أَوْ رَحِمَنَا فَمَن يُجِيرُ ٱلْكَٰفِرِينَ مِنْ عَذَابٍ أَلِيمٍۢ (28) قُلْ هُوَ ٱلرَّحْمَٰنُ ءَامَنَّا بِهِۦ وَعَلَيْهِ تَوَكَّلْنَا ۖ فَسَتَعْلَمُونَ مَنْ هُوَ فِى ضَلَٰلٍۢ مُّبِينٍۢ (29) قُلْ أَرَءَيْتُمْ إِنْ أَصْبَحَ مَآؤُكُمْ غَوْرًۭا فَمَن يَأْتِيكُم بِمَآءٍۢ مَّعِينٍۭ (30)'
    }
        };

        const titleEl = document.getElementById('yaseen-modal-title');
        const textEl = modal ? modal.querySelector('.yaseen-text') : null;
        const headerBismillahEl = modal ? modal.querySelector('.yaseen-modal__bismillah') : null;
        const originalYaseenTitle = titleEl ? titleEl.textContent : 'سورة يس';
        const originalYaseenText = textEl ? textEl.textContent : '';
        const quranButtons = document.querySelectorAll('[data-quran-key]');
        const BASMALA = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
        const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

        // Render every selection the same flowing way. The Yaseen source in
        // memory.html carries hard line breaks; preserving them under
        // `pre-wrap` + `justify` stretched each source line separately and
        // orphaned verse numbers, unlike Al-Mulk's single flowing paragraph.
        function renderQuranText(rawText, includeBismillah) {
            if (!textEl) return;
            const paragraphs = String(rawText)
                .split(/\n\s*\n/)
                .map((part) => part.replace(/\s+/g, ' ').trim())
                .filter(Boolean);
            let bodyBismillah = '';
            if (paragraphs.length && paragraphs[0].startsWith(BASMALA)) {
                bodyBismillah = BASMALA;
                paragraphs[0] = paragraphs[0].slice(BASMALA.length).trim();
                if (!paragraphs[0]) paragraphs.shift();
            } else if (includeBismillah) {
                bodyBismillah = BASMALA;
            }
            if (headerBismillahEl) {
                headerBismillahEl.style.display = bodyBismillah ? 'none' : '';
            }
            textEl.textContent = '';
            if (bodyBismillah) {
                const bismillahEl = document.createElement('span');
                bismillahEl.className = 'quran-bismillah';
                bismillahEl.textContent = bodyBismillah;
                textEl.appendChild(bismillahEl);
            }
            paragraphs.forEach((paragraph, index) => {
                if (index > 0) textEl.appendChild(document.createElement('br'));
                paragraph.split(/(\(\d+\))/g).forEach((part) => {
                    const verse = part.match(/^\((\d+)\)$/);
                    if (!verse) {
                        textEl.appendChild(document.createTextNode(part));
                        return;
                    }
                    const numberEl = document.createElement('span');
                    numberEl.className = 'quran-verse-number';
                    numberEl.setAttribute('aria-label', `الآية ${verse[1]}`);
                    numberEl.textContent = `﴿${verse[1].replace(/\d/g, (d) => ARABIC_INDIC_DIGITS[d])}﴾`;
                    textEl.appendChild(numberEl);
                });
            });
        }

        renderQuranText(originalYaseenText, true);

        quranButtons.forEach((btn) => {
            btn.addEventListener('click', function(e) {
                const key = btn.getAttribute('data-quran-key');
                if (titleEl && textEl) {
                    if (key && key !== 'yaseen' && QURAN_SELECTIONS[key]) {
                        titleEl.textContent = QURAN_SELECTIONS[key].title;
                        renderQuranText(QURAN_SELECTIONS[key].text, false);
                    } else {
                        titleEl.textContent = originalYaseenTitle;
                        renderQuranText(originalYaseenText, true);
                    }
                }
                if (btn !== btnOpen) {
                    createRipple(btn, e);
                    openModal();
                }
            });
        });

        btnOpen.addEventListener('click', function(e) {
            createRipple(btnOpen, e);
            openModal();
        });

        if (btnClose) {
            btnClose.addEventListener('click', closeModal);
        }

        if (backdrop) {
            backdrop.addEventListener('click', closeModal);
        }

        if (!useHelper) {
            document.addEventListener('keydown', function(e) {
                if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
                    closeModal();
                }
            });
        }

        if (btnComplete) {
            btnComplete.addEventListener('click', function(e) {
                createRipple(btnComplete, e);
                closeModal();
                showToast('تقبل الله منكم قراءة سورة يس وإهداء ثوابها للمتوفى');
                if (memory) {
                    sendInteraction(memory.id, 'yaseen').catch(() => {});
                }
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // Proposed Edit Modal Logic
    // ═══════════════════════════════════════════════════════════════════
    function initEditModal(memory) {
        const btnOpen = document.getElementById('btn-open-edit');
        const modal = document.getElementById('edit-modal');
        const btnClose = document.getElementById('btn-close-edit');
        const btnCancel = document.getElementById('btn-cancel-edit');
        const btnSubmit = document.getElementById('btn-submit-edit');
        const backdrop = modal ? modal.querySelector('#edit-modal-backdrop') : null;
        const form = document.getElementById('edit-memory-form');

        // Form Fields
        const proposedByName = document.getElementById('edit-proposed-by-name');
        const proposedByRelation = document.getElementById('edit-proposed-by-relation');
        const biography = document.getElementById('edit-biography');
        const goodTraits = document.getElementById('edit-good-traits');
        const ongoingCharity = document.getElementById('edit-ongoing-charity');
        const story = document.getElementById('edit-story');
        const linksContainer = document.getElementById('edit-links-container');
        const addLinkBtn = document.getElementById('edit-add-link-btn');
        const formStatus = document.getElementById('edit-form-status');

        // Character counters
        const bioCount = document.getElementById('edit-bio-char-count');
        const traitsCount = document.getElementById('edit-traits-char-count');
        const charityCount = document.getElementById('edit-charity-char-count');
        const storyCount = document.getElementById('edit-story-char-count');

        if (!btnOpen || !modal) return;

        function updateCharCount(el, countEl, max) {
            if (!el || !countEl) return;
            const current = el.value.length;
            countEl.textContent = `${current} / ${max}`;
        }

        function setupCharCount(el, countEl, max) {
            if (!el || !countEl) return;
            updateCharCount(el, countEl, max);
            el.addEventListener('input', () => updateCharCount(el, countEl, max));
        }

        // Setup character counts
        setupCharCount(biography, bioCount, 1000);
        setupCharCount(goodTraits, traitsCount, 500);
        setupCharCount(ongoingCharity, charityCount, 1000);
        setupCharCount(story, storyCount, 2000);

        // Links management
        function createLinkRow(titleVal = '', urlVal = '') {
            const rows = linksContainer.querySelectorAll('.edit-link-row');
            if (rows.length >= 5) {
                showToast('أقصى عدد للروابط ٥');
                return;
            }

            const row = document.createElement('div');
            row.className = 'edit-link-row';
            row.style.cssText = 'display: flex; gap: 8px; align-items: center; width: 100%;';

            // Built with DOM APIs (not innerHTML) so stored titles/URLs cannot
            // break out of the value attribute (see issue #70).
            const titleInput = document.createElement('input');
            titleInput.type = 'text';
            titleInput.className = 'link-title';
            titleInput.placeholder = 'اسم الرابط (مثال: منصة إحسان)';
            titleInput.value = titleVal;
            titleInput.style.cssText = 'flex: 2; padding: 6px 10px; font-size: 0.85rem; border: 1px solid var(--color-border, #ddd); border-radius: 6px; background: var(--color-surface, #fff); box-sizing: border-box;';

            const urlInput = document.createElement('input');
            urlInput.type = 'url';
            urlInput.className = 'link-url';
            urlInput.placeholder = 'رابط التبرع (https://...)';
            urlInput.value = urlVal;
            urlInput.style.cssText = 'flex: 3; padding: 6px 10px; font-size: 0.85rem; border: 1px solid var(--color-border, #ddd); border-radius: 6px; background: var(--color-surface, #fff); direction: ltr; text-align: left; box-sizing: border-box;';

            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'btn-remove-link';
            removeBtn.title = 'حذف الرابط';
            removeBtn.setAttribute('aria-label', 'حذف الرابط');
            removeBtn.textContent = '×';
            removeBtn.style.cssText = 'padding: 6px 10px; background: transparent; border: 1px solid rgba(231,76,60,0.3); color: #e74c3c; border-radius: 6px; cursor: pointer; font-size: 0.85rem; display: flex; align-items: center; justify-content: center; height: 32px; width: 32px;';
            removeBtn.addEventListener('click', () => {
                row.remove();
            });

            row.appendChild(titleInput);
            row.appendChild(urlInput);
            row.appendChild(removeBtn);

            linksContainer.appendChild(row);
        }

        if (addLinkBtn) {
            addLinkBtn.addEventListener('click', () => {
                createLinkRow();
            });
        }

        function populateForm() {
            form.reset();
            biography.value = memory.biography || '';
            goodTraits.value = memory.good_traits || '';
            ongoingCharity.value = memory.ongoing_charity || '';
            story.value = memory.story || '';

            // Update char counts
            updateCharCount(biography, bioCount, 1000);
            updateCharCount(goodTraits, traitsCount, 500);
            updateCharCount(ongoingCharity, charityCount, 1000);
            updateCharCount(story, storyCount, 2000);

            // Pop links
            linksContainer.innerHTML = '';
            if (Array.isArray(memory.external_links)) {
                memory.external_links.forEach(link => {
                    createLinkRow(link.title || '', link.url || '');
                });
            }
            if (linksContainer.querySelectorAll('.edit-link-row').length === 0) {
                createLinkRow(); // Add one default empty row
            }

            formStatus.style.display = 'none';
        }

        function openModal() {
            populateForm();
            if (typeof window.ModalHelper !== 'undefined') {
                window.ModalHelper.open(modal, btnOpen);
                return;
            }
            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
            modal.querySelector('.yaseen-modal__body').scrollTop = 0;
            const fallbackFocus = modal.querySelector('[data-autofocus]') || btnClose;
            if (fallbackFocus) fallbackFocus.focus();
        }

        function closeModal() {
            if (typeof window.ModalHelper !== 'undefined') {
                window.ModalHelper.close(modal);
                return;
            }
            modal.classList.add('hidden');
            document.body.style.overflow = '';
            btnOpen.focus();
        }

        btnOpen.addEventListener('click', (e) => {
            createRipple(btnOpen, e);
            openModal();
        });

        if (btnClose) btnClose.addEventListener('click', closeModal);
        if (btnCancel) btnCancel.addEventListener('click', closeModal);
        if (backdrop) backdrop.addEventListener('click', closeModal);

        if (typeof window.ModalHelper === 'undefined') {
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
                    closeModal();
                }
            });
        }

        // Submit action
        btnSubmit.addEventListener('click', async (e) => {
            createRipple(btnSubmit, e);
            formStatus.style.display = 'none';

            // Validate required
            const editorName = proposedByName.value.trim();
            const editorRelation = proposedByRelation.value.trim();

            if (!editorName || editorName.length < 3) {
                showStatus('يرجى إدخال اسمك الكريم (3 أحرف على الأقل)', 'error');
                proposedByName.focus();
                return;
            }
            if (!editorRelation || editorRelation.length < 3) {
                showStatus('يرجى إدخال صلة قرابتك بالمتوفى (3 أحرف على الأقل)', 'error');
                proposedByRelation.focus();
                return;
            }

            // Gather external links
            const links = [];
            const rows = linksContainer.querySelectorAll('.edit-link-row');
            let linksError = null;

            rows.forEach(row => {
                const title = row.querySelector('.link-title').value.trim();
                const url = row.querySelector('.link-url').value.trim();

                if (url) {
                    if (!/^https?:\/\/.+/i.test(url)) {
                        linksError = 'يرجى إدخال رابط تبرع صحيح يبدأ بـ http:// أو https://';
                    }
                    links.push({ title: title || url, url });
                }
            });

            if (linksError) {
                showStatus(linksError, 'error');
                return;
            }

            btnSubmit.disabled = true;
            btnSubmit.textContent = 'جارٍ إرسال طلبك...';

            try {
                const response = await timedFetch(`${API_BASE}/api/memory/update-propose`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        memory_id: memory.id,
                        proposed_by_name: editorName,
                        proposed_by_relation: editorRelation,
                        biography: biography.value.trim(),
                        good_traits: goodTraits.value.trim(),
                        ongoing_charity: ongoingCharity.value.trim(),
                        external_links: links,
                        story: story.value.trim()
                    })
                });

                const result = await response.json();

                if (result.success) {
                    showToast('تم إرسال اقتراح التعديل بنجاح لمراجعته.');
                    closeModal();
                    proposedByName.value = '';
                    proposedByRelation.value = '';
                } else {
                    showStatus(result.message || 'فشل إرسال التعديل. يرجى المحاولة مرة أخرى.', 'error');
                }
            } catch (err) {
                showStatus('حدث خطأ أثناء الاتصال بالخادم. يرجى التحقق من اتصالك بالإنترنت.', 'error');
            } finally {
                btnSubmit.disabled = false;
                btnSubmit.textContent = 'إرسال طلب التعديل';
            }
        });

        function showStatus(msg, type) {
            formStatus.textContent = msg;
            formStatus.style.display = 'block';
            formStatus.style.cssText = `
                display: block;
                font-size: 0.9rem;
                text-align: center;
                border-radius: 8px;
                padding: 10px;
                margin-top: 12px;
                background: ${type === 'error' ? '#fde2e2' : '#e2fdf2'};
                color: ${type === 'error' ? '#c0392b' : '#27ae60'};
                border: 1px solid ${type === 'error' ? '#f5b7b7' : '#b7f5d6'};
            `;
        }
    }

    function detectMemoryGender(memory) {
        const relation = String(memory?.relation || '').trim();
        const name = String(memory?.deceased_name || '').trim();
        const combined = `${relation} ${name}`.trim();
        if (!combined) return 'neutral';

        const femaleKeywords = [
            'أم', 'ام', 'والدة', 'والدتي', 'جدة', 'جدتي', 'أخت', 'اخت', 'أختي',
            'زوجة', 'زوجتي', 'ابنة', 'بنت', 'خالة', 'خالتي', 'عمة', 'عمتي',
            'سيدة', 'حاجة', 'الحاجة', 'المرحومة', 'الفقيدة', 'الشهيدة', 'المغفور لها',
            'صديقة', 'قريبة', 'أستاذة', 'دكتورة', 'معلمة', 'ماما', 'تيتا', 'نانا', 'نينة'
        ];
        if (femaleKeywords.some((kw) => combined.includes(kw))) return 'female';

        const maleKeywords = [
            'أب', 'والد', 'جد', 'أخ', 'زوج', 'ابن', 'عم', 'خال',
            'أستاذ', 'دكتور', 'شيخ', 'حاج', 'المرحوم', 'الفقيد', 'الشهيد', 'المغفور له',
            'صديق', 'بابا'
        ];
        if (maleKeywords.some((kw) => combined.includes(kw))) return 'male';

        const maleNamesEndingInTa = new Set([
            'حمزة', 'أسامة', 'طلحة', 'حذيفة', 'قتيبة', 'معاوية', 'عكرمة', 'عنترة',
            'عبيدة', 'عقبة', 'عروة', 'عطية', 'سلامة', 'شحاتة', 'خليفة', 'طلبة', 'ربيعة'
        ]);
        const femaleFirstNames = new Set([
            'إيمان', 'مريم', 'زينب', 'سلمى', 'سارة', 'ندى', 'هدى', 'منى', 'رنا', 'نهى',
            'ضحى', 'علا', 'مها', 'سها', 'ريم', 'مي', 'أمل', 'أماني', 'حنان', 'منال',
            'عبير', 'سحر', 'رشا', 'شيرين', 'نرمين', 'ياسمين', 'نسرين', 'داليا', 'دينا', 'دنيا',
            'لمياء', 'شيماء', 'أسماء', 'إسراء', 'آلاء', 'دعاء', 'ولاء', 'وفاء', 'صفاء', 'نجلاء',
            'هناء', 'سناء', 'رجاء', 'جنى', 'ليلى', 'لبنى', 'بشرى', 'يسرى', 'تقوى', 'سلوى',
            'نجوى', 'فدوى', 'أروى', 'رؤى', 'شذى', 'ملك', 'شهد', 'رغد', 'وعد', 'حنين',
            'تسنيم', 'سلسبيل', 'سما', 'هند', 'لميس', 'رزان', 'روان', 'ليان', 'يارا', 'لارا',
            'إيناس', 'إكرام', 'إلهام', 'ابتسام', 'انتصار', 'تهاني', 'غدير', 'خلود', 'سعاد',
            'وداد', 'نوال', 'دلال', 'كوثر', 'هاجر', 'سمر'
        ]);
        const maleFirstNames = new Set([
            'محمد', 'أحمد', 'محمود', 'مصطفى', 'إبراهيم', 'علي', 'عمر', 'عثمان', 'خالد', 'طارق',
            'يوسف', 'حسن', 'حسين', 'عبدالله', 'عبدالرحمن', 'كريم', 'ياسر', 'وليد', 'هشام', 'شريف',
            'تامر', 'سامح', 'أيمن', 'أشرف', 'هاني', 'رامي', 'عمرو', 'سيف', 'زياد', 'آدم',
            'مالك', 'بلال', 'أنس', 'حمزة', 'أسامة', 'يحيى', 'زكريا', 'عيسى', 'موسى', 'صالح',
            'سعيد', 'ناصر', 'جمال', 'كمال', 'جلال', 'عادل', 'نبيل', 'سمير', 'منير', 'مجدي',
            'فتحي', 'صبحي', 'حمدي', 'شوقي', 'رشدي', 'فوزي', 'قدري', 'رمزي', 'حسني'
        ]);

        const tokens = name.split(/\s+/).filter(Boolean);
        const first = tokens[0] || '';
        const compoundFirst = tokens.length >= 2 && tokens[0] === 'عبد' ? `${tokens[0]}${tokens[1]}` : first;

        if (first.endsWith('ة') && !maleNamesEndingInTa.has(first)) return 'female';
        if (femaleFirstNames.has(first)) return 'female';
        if (maleFirstNames.has(first) || maleFirstNames.has(compoundFirst)) return 'male';

        return 'neutral';
    }

    function formatPersonalizedDuas(name, gender) {
        const safeName = String(name || 'الفقيد').trim();
        if (gender === 'neutral') {
            return [
                `«اللهم اغفر لـ ${safeName}، وتقبّل هذا العمل صدقةً جاريةً لا ينقطع أجرها، وأكرم النُّزُل ووسّع المدخل.»`,
                '«اللهم أبدل داراً خيراً من الدار، وأهلاً خيراً من الأهل، وأدخِل الجنة، وأعِذ من عذاب القبر ومن عذاب النار.»',
                '«اللهم إن كان الإحسان فزِد في الحسنات، وإن كانت الإساءة فتجاوز عن السيئات، يا أرحم الراحمين.»',
                '«اللهم أنزِل منازل الصديقين والشهداء والصالحين، وحسن أولئك رفيقاً، واجعل القبر روضةً من رياض الجنة.»',
                '«اللهم عامِل بما أنت أهله، ولا تعامِل بما نحن أهله، واجزِ عن الإحسان إحساناً وعن الإساءة عفواً وغفراناً.»',
                '«اللهم انظر نظرة رضا، فإن من تنظر إليه نظرة رضا لا تعذبه أبداً، وأسكِن فسيح الجنان يا رحمن.»'
            ];
        }
        const f = gender === 'female';
        return [
            `«اللهم اغفر لـ ${safeName} ${f ? 'وارحمها، وعافها واعفُ عنها، وأكرم نزلها، ووسّع مدخلها، واغسلها بالماء والثلج والبرد، ونقّها' : 'وارحمه، وعافه واعفُ عنه، وأكرم نزله، ووسّع مدخله، واغسله بالماء والثلج والبرد، ونقّه'} من الخطايا كما يُنقّى الثوب الأبيض من الدنس.»`,
            `«اللهم ${f ? 'أبدلها داراً خيراً من دارها، وأهلاً خيراً من أهلها، وأدخلها الجنة، وأعذها' : 'أبدله داراً خيراً من داره، وأهلاً خيراً من أهله، وأدخله الجنة، وأعذه'} من عذاب القبر ومن عذاب النار.»`,
            `«اللهم إن ${f ? 'كانت محسنةً فزد في حسناتها، وإن كانت مسيئةً فتجاوز عن سيئاتها، اللهم آنسها في وحدتها وفي وحشتها وفي غربتها.' : 'كان محسناً فزد في حسناته، وإن كان مسيئاً فتجاوز عن سيئاته، اللهم آنسه في وحدته وفي وحشته وفي غربته.'}»`,
            `«اللهم ${f ? 'أنزلها' : 'أنزله'} منازل الصديقين والشهداء والصالحين، وحسن أولئك رفيقاً، واجعل ${f ? 'قبرها' : 'قبره'} روضةً من رياض الجنة.»`,
            `«اللهم ${f ? 'عاملها' : 'عامله'} بما أنت أهله، ولا ${f ? 'تعاملها بما هي أهله، واجزها' : 'تعامله بما هو أهله، واجزه'} عن الإحسان إحساناً وعن الإساءة عفواً وغفراناً.»`,
            `«اللهم انظر ${f ? 'إليها' : 'إليه'} نظرة رضا، فإن من تنظر إليه نظرة رضا لا تعذبه أبداً، ${f ? 'وأسكنها فسيح الجنان واغفر لها' : 'وأسكنه فسيح الجنان واغفر له'} يا رحمن.»`
        ];
    }

    function buildPrayerPosterUrl(name, gender) {
        const safeName = String(name || 'الفقيد').trim();
        const text = gender === 'neutral'
            ? `اللهم اغفر لـ ${safeName} واجعل هذا العمل صدقةً جاريةً لا ينقطع أجرها`
            : `اللهم اغفر لـ ${safeName} ${gender === 'female' ? 'وارحمها واجعل قبرها' : 'وارحمه واجعل قبره'} روضةً من رياض الجنة`;
        return `/poster.html?text=${encodeURIComponent(text)}`;
    }

    if (typeof window !== 'undefined') {
        window.MemoryHelpers = {
            detectMemoryGender,
            formatPersonalizedDuas,
            buildPrayerPosterUrl
        };
    }

    function initPersonalizedDuas(memory) {
        if (!memory) return;
        let currentGender = detectMemoryGender(memory);
        const listEl = document.getElementById('dua-cards-list');
        const toggleBtn = document.getElementById('btn-toggle-gender');
        const toggleLabel = document.getElementById('gender-toggle-label');
        const ameenBtn = document.getElementById('btn-ameen-dua');
        const feedbackEl = document.getElementById('dua-feedback');
        const posterBtn = document.getElementById('btn-prayer-poster');

        function renderDuas() {
            const duas = formatPersonalizedDuas(memory.deceased_name, currentGender);
            if (listEl) {
                listEl.innerHTML = '';
                duas.forEach((text) => {
                    const card = document.createElement('div');
                    card.className = 'dua-card';
                    const p = document.createElement('p');
                    p.className = 'dua-card__text';
                    p.textContent = text;
                    card.appendChild(p);
                    listEl.appendChild(card);
                });
            }
            if (toggleLabel) {
                toggleLabel.textContent = currentGender === 'female' ? 'لها' : 'له';
            }
            if (ameenBtn) {
                ameenBtn.textContent = currentGender === 'female' ? 'آمين — دعوتُ لها' : 'آمين — دعوتُ له';
            }
            if (posterBtn) {
                posterBtn.setAttribute('href', buildPrayerPosterUrl(memory.deceased_name, currentGender));
            }
        }

        renderDuas();

        if (toggleBtn) {
            toggleBtn.addEventListener('click', function() {
                currentGender = currentGender === 'female' ? 'male' : 'female';
                renderDuas();
            });
        }

        if (ameenBtn) {
            ameenBtn.addEventListener('click', function(e) {
                createRipple(ameenBtn, e);
                if (feedbackEl) {
                    feedbackEl.textContent = 'تقبّل الله دعاءكم وبارك فيكم 🤍';
                }
                sendInteraction(memory.id, 'dua').catch(() => {});
            });
        }
    }

    function initCollectiveKhatmah(memory) {
        if (!memory) return;
        const gridEl = document.getElementById('khatmah-juz-grid');
        const countEl = document.getElementById('khatmah-completed-count');
        const progressTextEl = document.getElementById('khatmah-progress-text');
        const progressBarEl = document.getElementById('khatmah-progress-bar');
        const progressFillEl = document.getElementById('khatmah-progress-fill');
        const confirmBarEl = document.getElementById('khatmah-confirm-bar');
        const confirmTextEl = document.getElementById('khatmah-confirm-text');
        const confirmYesBtn = document.getElementById('btn-khatmah-confirm');
        const confirmNoBtn = document.getElementById('btn-khatmah-cancel');
        const statusEl = document.getElementById('khatmah-status');

        if (!gridEl) return;

        let completedJuzs = Array.isArray(memory.khatmah_completed_juzs)
            ? memory.khatmah_completed_juzs.slice()
            : [];
        let completedCount = Number(memory.khatmah_completed_count) || 0;
        let pendingJuz = null;

        function arNum(n) {
            return Number.isFinite(Number(n))
                ? Number(n).toLocaleString('ar-EG', { useGrouping: false })
                : '٠';
        }

        function renderKhatmah() {
            const doneCount = completedJuzs.length;
            if (countEl) countEl.textContent = arNum(completedCount);
            if (progressTextEl) {
                progressTextEl.textContent = `تمت قراءة ${arNum(doneCount)} من ${arNum(30)} جزءًا في الختمة الحالية`;
            }
            if (progressBarEl) progressBarEl.setAttribute('aria-valuenow', String(doneCount));
            if (progressFillEl) {
                progressFillEl.style.inlineSize = `${Math.min(100, Math.round((doneCount / 30) * 100))}%`;
            }

            gridEl.innerHTML = '';
            for (let j = 1; j <= 30; j += 1) {
                const isDone = completedJuzs.includes(j);
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = isDone ? 'khatmah-juz khatmah-juz--done' : 'khatmah-juz';
                btn.textContent = isDone ? `✓ الجزء ${arNum(j)}` : `الجزء ${arNum(j)}`;
                btn.setAttribute('aria-pressed', isDone ? 'true' : 'false');
                if (isDone) {
                    btn.disabled = true;
                } else {
                    btn.addEventListener('click', function() {
                        pendingJuz = j;
                        if (confirmTextEl) {
                            confirmTextEl.textContent = `هل أتممت قراءة الجزء ${arNum(j)}؟`;
                        }
                        if (confirmBarEl) confirmBarEl.classList.remove('hidden');
                    });
                }
                gridEl.appendChild(btn);
            }
        }

        renderKhatmah();

        if (confirmNoBtn) {
            confirmNoBtn.addEventListener('click', function() {
                pendingJuz = null;
                if (confirmBarEl) confirmBarEl.classList.add('hidden');
            });
        }

        if (confirmYesBtn) {
            confirmYesBtn.addEventListener('click', async function() {
                if (!pendingJuz) return;
                const juzToSave = pendingJuz;
                pendingJuz = null;
                if (confirmBarEl) confirmBarEl.classList.add('hidden');
                try {
                    const res = await fetch(`${API_BASE}/api/memory/interact`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            memory_id: memory.id,
                            interaction_type: 'khatmah_juz',
                            juz: juzToSave
                        })
                    });
                    const data = await res.json();
                    if (res.ok && data.success) {
                        completedJuzs = Array.isArray(data.completed_juzs) ? data.completed_juzs : [];
                        completedCount = Number(data.completed_count) || 0;
                        renderKhatmah();
                        if (statusEl) {
                            statusEl.textContent = data.khatmah_finished
                                ? `ما شاء الله! اكتملت الختمة رقم ${arNum(completedCount)} وبدأت ختمة جديدة 🤍`
                                : `جزاك الله خيرًا، تم تسجيل قراءة الجزء ${arNum(juzToSave)} 🤍`;
                        }
                    }
                } catch {
                    if (statusEl) statusEl.textContent = 'تعذر تسجيل الجزء حاليًا، يرجى المحاولة لاحقًا.';
                }
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // Initialization
    // ═══════════════════════════════════════════════════════════════════
    async function init() {
        const slug = getSlugFromPath();

        if (!slug) {
            showError('لم يتم العثور على رابط صالح');
            return;
        }

        try {
            const result = await fetchMemory(slug);

            if (result.success && result.memory) {
                memoryData = result.memory; // Store for interactions
                renderMemory(memoryData);
                initPersonalizedDuas(memoryData);
                initCollectiveKhatmah(memoryData);
            } else {
                showError(result.message || 'عذراً، لم نتمكن من إيجاد الصفحة المطلوبة');
            }
        } catch (err) {
            showError('حدث خطأ أثناء تحميل البيانات. يرجى التأكد من اتصالك بالإنترنت وتحديث الصفحة.');
        }
    }

    // Start
    init();

})();
