/**
 * Share menu — one control for copying a link, sharing to WhatsApp, and
 * opening the device share sheet where the browser supports it.
 *
 * Every share surface on the site used to do its own thing: some opened the
 * OS share sheet, some silently copied text, and the copied text rarely held
 * the link to the thing being shared. This module owns the menu UI and the
 * copy-with-feedback behaviour so the routes stay the same everywhere.
 *
 * Load after lib/share.js: `<script src="lib/share.js"></script>` then
 * `<script src="lib/share-menu.js"></script>`. Needs share-menu.css.
 * Usable as a classic script (`window.ShareMenu`).
 */
(function (global) {
    'use strict';

    const ICONS = {
        copy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12"></rect><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"></path></svg>',
        check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>',
        whatsapp: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"></path></svg>',
        native: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>',
    };

    let active = null;
    let copyTimer = null;

    function copyText(text) {
        if (global.ShareLib && typeof global.ShareLib.copyText === 'function') {
            return global.ShareLib.copyText(text);
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            return navigator.clipboard.writeText(text).then(() => true, () => false);
        }
        return Promise.resolve(false);
    }

    function buildWhatsAppUrl(text, url) {
        const body = [text, url].filter(Boolean).join('\n\n');
        return `https://wa.me/?text=${encodeURIComponent(body)}`;
    }

    function createItem(action, label, icon, tagName) {
        const node = document.createElement(tagName || 'button');
        node.className = 'share-menu__item';
        node.dataset.shareAction = action;

        if (node.tagName === 'BUTTON') {
            node.type = 'button';
        }

        const iconWrap = document.createElement('span');
        iconWrap.className = 'share-menu__icon';
        iconWrap.innerHTML = icon;

        const textWrap = document.createElement('span');
        textWrap.className = 'share-menu__label';
        textWrap.textContent = label;

        node.append(iconWrap, textWrap);
        return node;
    }

    function chooseSide(element, anchor) {
        const rect = anchor.getBoundingClientRect();
        const gap = 6;
        const margin = 8;
        const height = element.offsetHeight;
        const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
        const spaceAbove = rect.top - gap - margin;

        if (spaceBelow >= height) return 'below';
        if (spaceAbove >= height) return 'above';
        return spaceBelow >= spaceAbove ? 'below' : 'above';
    }

    // `side` is fixed when the menu opens so it does not jump from above to
    // below the trigger while the page scrolls.
    function place(element, anchor, side) {
        const rect = anchor.getBoundingClientRect();
        const gap = 6;
        const margin = 8;
        const width = element.offsetWidth;
        const height = element.offsetHeight;

        let left = rect.right - width;
        left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

        let top = side === 'above' ? rect.top - gap - height : rect.bottom + gap;
        top = Math.max(margin, Math.min(top, window.innerHeight - height - margin));

        element.style.left = `${Math.round(left)}px`;
        element.style.top = `${Math.round(top)}px`;
    }

    function onKeyDown(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            close();
        }
    }

    function onPointerDown(event) {
        if (!active) return;
        if (active.element.contains(event.target) || active.anchor.contains(event.target)) return;
        close();
    }

    function onViewportChange() {
        if (!active) return;
        const rect = active.anchor.getBoundingClientRect();
        const offScreen = rect.bottom < 0 || rect.top > window.innerHeight;
        if (offScreen) {
            close();
            return;
        }
        place(active.element, active.anchor, active.side);
    }

    function refreshPlacement() {
        if (!active) return;
        place(active.element, active.anchor, active.side);
    }

    function close() {
        if (!active) return;
        const { element, anchor } = active;
        active = null;
        clearTimeout(copyTimer);

        document.removeEventListener('keydown', onKeyDown, true);
        document.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('scroll', onViewportChange, true);
        window.removeEventListener('resize', onViewportChange);

        element.remove();

        if (anchor) {
            anchor.setAttribute('aria-expanded', 'false');
            if (anchor.dataset.shareMenuFocus === '1') {
                anchor.focus({ preventScroll: true });
                delete anchor.dataset.shareMenuFocus;
            }
        }
    }

    async function handleCopy(menu, options) {
        const item = menu.querySelector('[data-share-action="copy"]');
        const label = item.querySelector('.share-menu__label');
        const icon = item.querySelector('.share-menu__icon');
        const status = menu.querySelector('.share-menu__status');
        const manualWrap = menu.querySelector('.share-menu__manual');
        const manualInput = menu.querySelector('.share-menu__manual-input');

        item.disabled = true;
        const copied = await copyText(options.url || '');
        item.disabled = false;

        if (copied) {
            item.classList.add('is-copied');
            label.textContent = 'تم نسخ الرابط';
            icon.innerHTML = ICONS.check;
            status.textContent = 'الرابط في الحافظة، الصقه في أي تطبيق.';
            refreshPlacement();
            if (typeof options.onCopy === 'function') {
                options.onCopy();
            }
            copyTimer = setTimeout(() => {
                if (active && active.element === menu) close();
            }, 1800);
            return;
        }

        manualWrap.hidden = false;
        manualInput.value = options.url || '';
        status.textContent = 'تعذر النسخ تلقائيًا، انسخ الرابط يدويًا:';
        refreshPlacement();
        manualInput.focus({ preventScroll: true });
        manualInput.select();
    }

    async function handleNative(menu, options) {
        if (typeof navigator.share !== 'function') return;
        try {
            await navigator.share({
                title: options.title || document.title,
                text: options.text || '',
                url: options.url,
            });
            if (typeof options.onNativeShare === 'function') {
                options.onNativeShare();
            }
        } catch (err) {
            if (err && err.name === 'AbortError') {
                close();
                return;
            }
            // Sharing failed for another reason: leave the menu open so the
            // copy route is still one tap away.
            const status = menu.querySelector('.share-menu__status');
            status.textContent = 'تعذر فتح نافذة المشاركة، جرّب نسخ الرابط.';
            refreshPlacement();
            return;
        }
        close();
    }

    /**
     * Open the share menu anchored to an element.
     * @param {Element} anchor - the button that opened the menu
     * @param {Object} options { url, text, title, whatsappUrl, onCopy, onWhatsApp, onNativeShare }
     */
    function open(anchor, options) {
        if (!anchor || !options || !options.url) return;
        close();

        const menu = document.createElement('div');
        menu.className = 'share-menu';
        menu.setAttribute('role', 'dialog');
        menu.setAttribute('aria-label', 'خيارات المشاركة');

        const copyItem = createItem('copy', 'نسخ الرابط', ICONS.copy);
        menu.appendChild(copyItem);

        const whatsappItem = createItem('whatsapp', 'واتساب', ICONS.whatsapp, 'a');
        whatsappItem.href = options.whatsappUrl || buildWhatsAppUrl(options.text, options.url);
        whatsappItem.target = '_blank';
        whatsappItem.rel = 'noopener noreferrer';
        menu.appendChild(whatsappItem);

        if (typeof navigator.share === 'function') {
            const nativeItem = createItem('native', 'مشاركة الجهاز', ICONS.native);
            menu.appendChild(nativeItem);
            nativeItem.addEventListener('click', () => handleNative(menu, options));
        }

        const manualWrap = document.createElement('div');
        manualWrap.className = 'share-menu__manual';
        manualWrap.hidden = true;
        const manualLabel = document.createElement('label');
        manualLabel.className = 'share-menu__manual-label';
        manualLabel.textContent = 'انسخ الرابط يدويًا';
        const manualInput = document.createElement('input');
        manualInput.className = 'share-menu__manual-input';
        manualInput.type = 'text';
        manualInput.readOnly = true;
        manualInput.setAttribute('dir', 'ltr');
        const manualId = `share-menu-url-${Date.now()}`;
        manualInput.id = manualId;
        manualLabel.htmlFor = manualId;
        manualWrap.append(manualLabel, manualInput);
        menu.appendChild(manualWrap);

        const status = document.createElement('p');
        status.className = 'share-menu__status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        menu.appendChild(status);

        copyItem.addEventListener('click', () => handleCopy(menu, options));
        whatsappItem.addEventListener('click', () => {
            if (typeof options.onWhatsApp === 'function') {
                options.onWhatsApp();
            }
            close();
        });

        menu.tabIndex = -1;
        document.body.appendChild(menu);
        const side = chooseSide(menu, anchor);
        place(menu, anchor, side);

        active = { element: menu, anchor, side };
        anchor.setAttribute('aria-expanded', 'true');
        if (document.activeElement && document.activeElement !== document.body) {
            anchor.dataset.shareMenuFocus = '1';
        }

        document.addEventListener('keydown', onKeyDown, true);
        document.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('scroll', onViewportChange, true);
        window.addEventListener('resize', onViewportChange);

        menu.focus({ preventScroll: true });
    }

    global.ShareMenu = { open: open, close: close };
})(globalThis);
