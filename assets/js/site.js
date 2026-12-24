const pageCache = new Map();

function selectVersion(id, updateHash) {
    const tabs = [...document.querySelectorAll('[data-version-tab]')];
    if (!tabs.length) return;
    const first = tabs[0].dataset.versionTab;
    if (!tabs.some((tab) => tab.dataset.versionTab === id)) id = first;

    tabs.forEach((tab) => {
        const selected = tab.dataset.versionTab === id;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll('[data-version]').forEach((el) => {
        el.hidden = el.dataset.version !== id;
    });

    updateAnnotation();

    if (updateHash) {
        const url = id === first ? location.pathname + location.search : '#' + encodeURIComponent(id);
        history.replaceState(history.state, '', url);
    }
}

function initMedia() {
    document.body.style.overflow = '';
    annotationOn = false;

    const tabs = [...document.querySelectorAll('[data-version-tab]')];
    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => selectVersion(tab.dataset.versionTab, true));
        tab.addEventListener('keydown', (e) => {
            let next = null;
            if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
            else if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
            else if (e.key === 'Home') next = tabs[0];
            else if (e.key === 'End') next = tabs[tabs.length - 1];
            if (!next) return;
            e.preventDefault();
            selectVersion(next.dataset.versionTab, true);
            next.focus();
        });
    });
    selectVersion(decodeURIComponent(location.hash.slice(1)), false);

    // Neighbour pages load when their link is pointed at or focused; with a
    // mouse (arrow-key browsing) also shortly after this page has loaded.
    ['nav-next', 'nav-prev'].forEach((id) => {
        const link = document.getElementById(id);
        if (!link) return;
        const prefetch = () => prefetchPage(link.href);
        link.addEventListener('pointerenter', prefetch);
        link.addEventListener('focus', prefetch);
        if (window.matchMedia('(pointer: fine)').matches) setTimeout(prefetch, 1000);
    });

    initFilter();
    initShare();
    initAnnotation();

    const overlay = document.getElementById('fullscreen-overlay');
    const fullscreenImg = document.getElementById('fullscreen-image');
    if (!overlay || !fullscreenImg) return;

    document.querySelectorAll('.hero-image, .detail-image').forEach((img) => {
        img.addEventListener('click', (e) => {
            e.stopPropagation();
            openFullscreen(img);
        });
        // Same keys as a native button: Enter on keydown, Space on keyup (so the
        // keyup does not land on the close button and shut the viewer at once).
        img.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); openFullscreen(img, true); }
            else if (e.key === ' ') e.preventDefault();
        });
        img.addEventListener('keyup', (e) => {
            if (e.key === ' ') openFullscreen(img, true);
        });
    });
    const closeBtn = document.getElementById('fullscreen-close');
    if (closeBtn) closeBtn.addEventListener('click', closeFullscreen);
    const prevBtn = document.getElementById('fullscreen-prev');
    if (prevBtn) prevBtn.addEventListener('click', () => stepFullscreen(-1));
    const nextBtn = document.getElementById('fullscreen-next');
    if (nextBtn) nextBtn.addEventListener('click', () => stepFullscreen(1));
    initZoom(overlay, fullscreenImg);
    overlay.addEventListener('keydown', (e) => {
        // Keep focus on the viewer's own buttons.
        if (e.key !== 'Tab') return;
        e.preventDefault();
        const buttons = [...overlay.querySelectorAll('button:not([hidden])')];
        if (!buttons.length) return;
        const i = buttons.indexOf(document.activeElement);
        const next = e.shiftKey ? (i <= 0 ? buttons.length - 1 : i - 1) : (i + 1) % buttons.length;
        buttons[next].focus();
    });
}

// Text filter on gallery lists: every word typed must appear in the card's
// title, description, object names, constellation or category. Accents and
// case are ignored, and "ngc7793" also matches "NGC 7793".
function initFilter() {
    const input = document.getElementById('gallery-filter');
    if (!input) return;
    const status = document.getElementById('gallery-filter-status');
    const empty = document.getElementById('gallery-filter-empty');
    const cards = [...document.querySelectorAll('[data-filter]')];
    const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const texts = cards.map((card) => {
        const t = norm(card.dataset.filter);
        return t + ' ' + t.replace(/[\s-]+/g, '');
    });
    const apply = () => {
        const words = norm(input.value).split(/\s+/).filter(Boolean);
        let shown = 0;
        cards.forEach((card, i) => {
            const match = words.every((w) => texts[i].includes(w));
            card.hidden = !match;
            if (match) shown++;
        });
        status.textContent = words.length
            ? status.dataset.template.replace('{n}', shown).replace('{total}', cards.length)
            : '';
        empty.hidden = shown > 0;
    };
    input.addEventListener('input', apply);
    // A value the browser restored on Back.
    if (input.value) apply();
}

// Share button on image pages: the system share sheet on touch devices that
// have one, otherwise copy the link (with the version hash) to the clipboard.
function initShare() {
    const button = document.getElementById('share-button');
    if (!button) return;
    const label = document.getElementById('share-label');
    const status = document.getElementById('share-status');
    const useShare = !!navigator.share && window.matchMedia('(pointer: coarse)').matches;
    if (!useShare && !(navigator.clipboard && window.isSecureContext)) return;
    label.textContent = useShare ? label.dataset.share : label.dataset.copy;
    button.hidden = false;
    let timer = null;
    button.addEventListener('click', async () => {
        const url = button.dataset.url + location.hash;
        if (useShare) {
            // A cancelled share sheet rejects; nothing to report.
            try { await navigator.share({ title: button.dataset.title, url }); } catch (e) {}
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
        } catch (e) {
            return;
        }
        label.textContent = button.dataset.copied;
        status.textContent = button.dataset.copied;
        clearTimeout(timer);
        timer = setTimeout(() => {
            label.textContent = label.dataset.copy;
            status.textContent = '';
        }, 2000);
    });
}

// Labels toggle: shows the annotation overlay (loaded on first use) over the
// hero image. On pages with versions it applies only to the annotated one.
let annotationOn = false;

function annotatedVersionShown() {
    const overlay = document.getElementById('annotation-overlay');
    if (!overlay) return false;
    const hero = document.getElementById('hero-' + overlay.dataset.annotVersion);
    return !!hero && !hero.hidden;
}

function updateAnnotation() {
    const overlay = document.getElementById('annotation-overlay');
    const button = document.getElementById('annotation-toggle');
    if (!overlay || !button) return;
    const shown = annotatedVersionShown();
    button.hidden = !shown;
    if (annotationOn && shown && !overlay.src) overlay.src = overlay.dataset.src;
    overlay.hidden = !(annotationOn && shown);
    button.setAttribute('aria-pressed', String(annotationOn));
    document.getElementById('annotation-label').textContent = annotationOn ? button.dataset.hide : button.dataset.show;
    updateViewerAnnotation();
}

// Width of annotated.svg; annotated-full.svg has the full-size image's width.
const ANNOTATION_WIDTH = 1600;

// Labels in the viewer, for the annotated hero only, sharing the page's on/off state.
// The overlay follows the image's box; once the image is drawn wider than the
// geometric mean of the two overlay widths, the full-size overlay replaces the
// 1600 px one, so labels never get more than about twice too big or too small.
function updateViewerAnnotation() {
    const layer = document.getElementById('viewer-annotation');
    const button = document.getElementById('viewer-annotation-toggle');
    const pageLayer = document.getElementById('annotation-overlay');
    const overlay = document.getElementById('fullscreen-overlay');
    if (!layer || !button || !pageLayer || !overlay) return;
    const annotated = !overlay.classList.contains('hidden') && !!fullscreenOpener
        && fullscreenOpener.id === 'hero-' + pageLayer.dataset.annotVersion;
    button.hidden = !annotated;
    button.setAttribute('aria-pressed', String(annotationOn));
    document.getElementById('viewer-annotation-label').textContent = annotationOn ? button.dataset.hide : button.dataset.show;
    const img = zoomImage();
    layer.hidden = !(annotated && annotationOn && img.naturalWidth > 0);
    if (layer.hidden) return;
    const rect = img.getBoundingClientRect();
    const box = overlay.getBoundingClientRect();
    const full = layer.dataset.srcFull;
    const src = full && rect.width > Math.sqrt(ANNOTATION_WIDTH * Number(layer.dataset.fullWidth)) ? full : layer.dataset.src;
    if (layer.getAttribute('src') !== src) layer.src = src;
    Object.assign(layer.style, {
        left: rect.left - box.left + 'px', top: rect.top - box.top + 'px',
        width: rect.width + 'px', height: rect.height + 'px', maxWidth: 'none', maxHeight: 'none',
    });
}

function initAnnotation() {
    const toggle = () => {
        annotationOn = !annotationOn;
        updateAnnotation();
    };
    ['annotation-toggle', 'viewer-annotation-toggle'].forEach((id) => {
        const button = document.getElementById(id);
        if (button) button.addEventListener('click', toggle);
    });
    updateAnnotation();
}

let fullscreenOpener = null;
// True when the viewer was opened with Enter or Space, not a click or tap.
let fullscreenOpenedByKey = false;

// The images the viewer steps through: the visible hero and the details strip.
function viewerItems() {
    return [...document.querySelectorAll('.hero-image, .detail-image')]
        .filter((el) => !el.hidden && !el.closest('[hidden]'));
}

function showInViewer(img) {
    const fullscreenImg = document.getElementById('fullscreen-image');
    // data-full: a larger version than the one shown (rig photos, details).
    fullscreenImg.src = img.dataset.full || img.currentSrc || img.src;
    // data-zoom: the full-size file, loaded only when the viewer zooms in.
    fullscreenImg.dataset.zoom = img.dataset.zoom || img.dataset.full || img.src;
    fullscreenImg.alt = img.alt;
    const caption = document.getElementById('fullscreen-caption');
    if (caption) {
        caption.textContent = img.dataset.caption || '';
        caption.hidden = !img.dataset.caption;
    }
    const several = viewerItems().length > 1;
    ['fullscreen-prev', 'fullscreen-next'].forEach((id) => {
        const btn = document.getElementById(id);
        if (btn) btn.hidden = !several;
    });
    resetZoom();
    fullscreenOpener = img;
    updateViewerAnnotation();
}

// Previous (-1) or next (+1) image in the viewer, wrapping around.
function stepFullscreen(dir) {
    const items = viewerItems();
    if (items.length < 2) return false;
    const i = items.indexOf(fullscreenOpener);
    showInViewer(items[(i + dir + items.length) % items.length]);
    return true;
}

function openFullscreen(img, byKey = false) {
    const overlay = document.getElementById('fullscreen-overlay');
    fullscreenOpenedByKey = byKey;
    showInViewer(img);
    overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    updateViewerAnnotation();
    const closeBtn = document.getElementById('fullscreen-close');
    if (closeBtn) closeBtn.focus();
}

function closeFullscreen() {
    const overlay = document.getElementById('fullscreen-overlay');
    if (!overlay || overlay.classList.contains('hidden')) return;
    overlay.classList.add('hidden');
    document.body.style.overflow = '';
    resetZoom();
    const opener = fullscreenOpener;
    if (opener && opener.isConnected) {
        // Focus goes back to the image. Opened by click or tap: no ring (Esc
        // counts as keyboard use); it shows again once focus moves on.
        if (!fullscreenOpenedByKey) {
            opener.classList.add('no-focus-ring');
            opener.addEventListener('blur', () => opener.classList.remove('no-focus-ring'), { once: true });
        }
        opener.focus({ preventScroll: true });
    }
    fullscreenOpener = null;
}

// Zoom state of the fullscreen viewer. scale is screen px per image px; null
// means fitted to the screen by the CSS classes, with no inline geometry.
const zoom = { scale: null, x: 0, y: 0, pointers: new Map(), drag: null, pinch: null, pending: null, lastTap: 0, tapTimer: 0 };
const ZOOM_MAX = 2;
const TAP_SLOP = 6;
const DOUBLE_TAP_MS = 300;

function zoomImage() {
    return document.getElementById('fullscreen-image');
}

// Scale at which the whole image fits inside the overlay padding (never above 1,
// like the max-w-full / max-h-full classes).
function fitScale(img) {
    const overlay = img.parentElement;
    const cs = getComputedStyle(overlay);
    const w = overlay.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = overlay.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    return Math.min(1, w / img.naturalWidth, h / img.naturalHeight);
}

function needsZoomSource(img) {
    return Boolean(img.dataset.zoom) && img.getAttribute('src') !== img.dataset.zoom;
}

function canZoom(img) {
    return img.naturalWidth > 0 && (needsZoomSource(img) || fitScale(img) < 0.99);
}

function currentScale(img) {
    return zoom.scale === null ? img.getBoundingClientRect().width / img.naturalWidth : zoom.scale;
}

function applyZoom() {
    const img = zoomImage();
    if (!img) return;
    if (zoom.scale === null) {
        img.removeAttribute('style');
        img.style.cursor = canZoom(img) ? 'zoom-in' : '';
        updateViewerAnnotation();
        return;
    }
    const overlay = img.parentElement;
    const vw = overlay.clientWidth;
    const vh = overlay.clientHeight;
    const w = img.naturalWidth * zoom.scale;
    const h = img.naturalHeight * zoom.scale;
    // Centre a side smaller than the screen; otherwise keep the screen covered.
    zoom.x = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, zoom.x));
    zoom.y = h <= vh ? (vh - h) / 2 : Math.min(0, Math.max(vh - h, zoom.y));
    Object.assign(img.style, {
        position: 'absolute', left: zoom.x + 'px', top: zoom.y + 'px',
        width: w + 'px', height: h + 'px', maxWidth: 'none', maxHeight: 'none',
        cursor: zoom.drag && zoom.drag.moved ? 'grabbing' : 'grab',
    });
    updateViewerAnnotation();
}

function resetZoom() {
    zoom.scale = null;
    zoom.drag = null;
    zoom.pinch = null;
    zoom.pending = null;
    zoom.pointers.clear();
    clearTimeout(zoom.tapTimer);
    applyZoom();
}

// Zooms to scale, keeping the image point under (cx, cy) in place.
function zoomAt(scale, cx, cy) {
    const img = zoomImage();
    if (!img || !img.naturalWidth) return;
    const fit = fitScale(img);
    const current = currentScale(img);
    if (zoom.scale === null) {
        const rect = img.getBoundingClientRect();
        zoom.x = rect.left;
        zoom.y = rect.top;
    }
    scale = Math.min(Math.max(ZOOM_MAX, fit), scale);
    if (scale <= fit * 1.001) { resetZoom(); return; }
    zoom.x = cx - (cx - zoom.x) * scale / current;
    zoom.y = cy - (cy - zoom.y) * scale / current;
    zoom.scale = scale;
    applyZoom();
}

// Swaps in the full-size file; until it has loaded the current one stays on screen.
function loadZoomSource(img) {
    if (!needsZoomSource(img)) return false;
    img.addEventListener('load', () => {
        if (zoom.pending) {
            const { cx, cy } = zoom.pending;
            zoom.pending = null;
            applyZoom();
            zoomAt(1, cx, cy);
        } else if (zoom.scale !== null) {
            // Same size on screen, now drawn from the larger file.
            zoom.scale = parseFloat(img.style.width) / img.naturalWidth;
            applyZoom();
        } else {
            applyZoom();
        }
    }, { once: true });
    // Missing or unreachable full-size file: go on zooming the image already shown.
    const previous = img.getAttribute('src');
    img.addEventListener('error', () => {
        img.dataset.zoom = '';
        img.src = previous;
    }, { once: true });
    img.src = img.dataset.zoom;
    return true;
}

// Fit <-> 100 % around the clicked or tapped point.
function toggleZoom(cx, cy) {
    const img = zoomImage();
    if (zoom.scale !== null) { resetZoom(); return; }
    if (loadZoomSource(img)) {
        zoom.pending = { cx, cy };
        img.style.cursor = 'progress';
        return;
    }
    zoomAt(1, cx, cy);
}

function onTap(e, img, target) {
    // Pointer capture retargets pointerup to the overlay: use the pointerdown target.
    const onImage = target === img;
    if (e.pointerType === 'mouse') {
        if (onImage && (zoom.scale !== null || canZoom(img))) toggleZoom(e.clientX, e.clientY);
        else closeFullscreen();
        return;
    }
    // Touch: a double tap zooms; a single tap closes the fitted image.
    const now = Date.now();
    if (now - zoom.lastTap < DOUBLE_TAP_MS) {
        clearTimeout(zoom.tapTimer);
        zoom.lastTap = 0;
        if (zoom.scale !== null || canZoom(img)) toggleZoom(e.clientX, e.clientY);
        return;
    }
    zoom.lastTap = now;
    zoom.tapTimer = setTimeout(() => {
        if (zoom.scale === null && !zoom.pending) closeFullscreen();
    }, DOUBLE_TAP_MS);
}

function pinchState() {
    const [a, b] = [...zoom.pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
}

function initZoom(overlay, img) {
    img.addEventListener('load', () => { if (zoom.scale === null && !zoom.pending) applyZoom(); });
    overlay.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        if (e.pointerType === 'mouse') {
            // No native image drag or text selection.
            e.preventDefault();
            if (e.button !== 0) return;
        }
        overlay.setPointerCapture(e.pointerId);
        zoom.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (zoom.pointers.size === 2) {
            loadZoomSource(img);
            zoom.pinch = { ...pinchState(), scale: currentScale(img) };
            zoom.drag = null;
        } else if (zoom.pointers.size === 1) {
            zoom.drag = { sx: e.clientX, sy: e.clientY, ox: e.clientX, oy: e.clientY, x0: zoom.x, y0: zoom.y, moved: false, multi: false, target: e.target };
        }
    });
    overlay.addEventListener('pointermove', (e) => {
        if (!zoom.pointers.has(e.pointerId)) return;
        zoom.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (zoom.pinch && zoom.pointers.size === 2) {
            const p = pinchState();
            zoomAt(zoom.pinch.scale * p.dist / zoom.pinch.dist, p.cx, p.cy);
            // Follow the fingers' midpoint as well.
            if (zoom.scale !== null) {
                zoom.x += p.cx - zoom.pinch.cx;
                zoom.y += p.cy - zoom.pinch.cy;
                applyZoom();
            }
            zoom.pinch.cx = p.cx;
            zoom.pinch.cy = p.cy;
            return;
        }
        const d = zoom.drag;
        if (!d) return;
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > TAP_SLOP) {
            d.moved = true;
            d.sx = e.clientX;
            d.sy = e.clientY;
            d.x0 = zoom.x;
            d.y0 = zoom.y;
        }
        if (d.moved && zoom.scale !== null) {
            zoom.x = d.x0 + e.clientX - d.sx;
            zoom.y = d.y0 + e.clientY - d.sy;
            applyZoom();
        }
    });
    const end = (e) => {
        if (!zoom.pointers.has(e.pointerId)) return;
        zoom.pointers.delete(e.pointerId);
        const d = zoom.drag;
        if (zoom.pinch) {
            // The finger left on screen goes on panning from where it is.
            zoom.pinch = null;
            const rest = [...zoom.pointers.values()][0];
            zoom.drag = rest ? { sx: rest.x, sy: rest.y, x0: zoom.x, y0: zoom.y, moved: true, multi: true } : null;
            return;
        }
        zoom.drag = null;
        // A horizontal swipe on the fitted image moves to the previous or next one.
        if (e.type === 'pointerup' && d && d.moved && !d.multi && zoom.scale === null && e.pointerType !== 'mouse') {
            const dx = e.clientX - d.ox;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - d.oy) && stepFullscreen(dx < 0 ? 1 : -1)) return;
        }
        if (e.type === 'pointerup' && d && !d.moved && !d.multi) onTap(e, img, d.target);
        else applyZoom();
    };
    overlay.addEventListener('pointerup', end);
    overlay.addEventListener('pointercancel', end);
    overlay.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (!img.naturalWidth || (zoom.scale === null && !canZoom(img))) return;
        const scale = currentScale(img) * Math.exp(-e.deltaY * 0.002);
        loadZoomSource(img);
        zoomAt(scale, e.clientX, e.clientY);
    }, { passive: false });
}

window.addEventListener('resize', () => { if (zoom.scale !== null) applyZoom(); else updateViewerAnnotation(); });

async function fetchPage(url) {
    const cacheKey = url.split('#')[0];
    let html = pageCache.get(cacheKey);
    if (html) return html;
    const res = await fetch(url);
    if (!res.ok) return null;
    html = await res.text();
    pageCache.set(cacheKey, html);
    return html;
}

const prefetched = new Set();

// Fetches a page and its hero image in the srcset variant this screen will
// use, so a later click finds both in the cache.
function prefetchPage(url) {
    if (navigator.connection && navigator.connection.saveData) return;
    const key = url.split('#')[0];
    if (prefetched.has(key)) return;
    prefetched.add(key);
    fetchPage(url).then((html) => {
        if (!html) return;
        const doc = new DOMParser().parseFromString(html, 'text/html');
        doc.querySelectorAll('.hero-image:not([hidden])').forEach((img) => preloadImage(img, url));
    }).catch(() => {});
}

// Selectors for <head> elements that carry per-page SEO metadata and must be
// swapped in on client-side navigation, or every page after the first keeps
// the previous page's description/canonical/structured data.
const HEAD_META_SELECTOR = [
    'meta[name="description"]',
    'link[rel="canonical"]',
    'link[rel="alternate"][hreflang]',
    'link[rel="alternate"][type]',
    'meta[property^="og:"]',
    'meta[name^="twitter:"]',
    'script[type="application/ld+json"]',
].join(', ');

function updateHeadMeta(doc) {
    document.head.querySelectorAll(HEAD_META_SELECTOR).forEach((el) => el.remove());
    doc.head.querySelectorAll(HEAD_META_SELECTOR).forEach((el) => {
        document.head.appendChild(el.cloneNode(true));
    });
}

function preloadImage(img, baseUrl) {
    const src = img.getAttribute('src');
    if (!src) return Promise.resolve();
    const pre = new Image();
    const sizes = img.getAttribute('sizes');
    const srcset = img.getAttribute('srcset');
    if (sizes) pre.sizes = sizes;
    if (srcset) pre.srcset = srcset;
    pre.src = new URL(src, baseUrl).href;
    return pre.decode ? pre.decode().catch(() => {}) : new Promise((resolve) => {
        pre.addEventListener('load', resolve, { once: true });
        pre.addEventListener('error', resolve, { once: true });
    });
}

// Back/Forward restore each page's scroll position from its history entry.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function saveScroll() {
    history.replaceState({ ...history.state, scrollY: window.scrollY }, '');
}

let scrollSaveTimer;
window.addEventListener('scroll', () => {
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(saveScroll, 150);
}, { passive: true });

// After a back link, centre the card that links to the page just left.
function scrollToCardFor(fromUrl) {
    const path = new URL(fromUrl).pathname;
    const card = [...document.querySelectorAll('main a[href]')]
        .find((a) => a.id !== 'back-link' && new URL(a.href).pathname === path);
    if (!card) return false;
    card.scrollIntoView({ block: 'center' });
    return true;
}

async function loadPage(url, push, restoreY = 0, fromUrl = null) {
    let html = null;
    try {
        html = await fetchPage(url);
    } catch (e) {
        // Network error: fall through to a normal page load.
    }
    if (!html) {
        window.location.href = url;
        return;
    }

    const doc = new DOMParser().parseFromString(html, 'text/html');
    // Wait for the visible hero image to be fully decoded before swapping the
    // DOM, so the new <img> paints immediately instead of flashing blank.
    await Promise.all(
        [...doc.querySelectorAll('.hero-image:not([hidden])')].map((img) => preloadImage(img, url))
    );
    if (push) {
        // Record the outgoing page's position now; a pending debounced save
        // would otherwise write it into the new entry.
        clearTimeout(scrollSaveTimer);
        saveScroll();
    }
    document.title = doc.title;
    document.documentElement.lang = doc.documentElement.lang;
    document.body.innerHTML = doc.body.innerHTML;
    updateHeadMeta(doc);

    if (push) {
        history.pushState({ url }, '', url);
    }
    if (!(fromUrl && scrollToCardFor(fromUrl))) window.scrollTo(0, push ? 0 : restoreY);
    initMedia();

    const main = document.querySelector('main');
    if (main) {
        main.setAttribute('tabindex', '-1');
        main.focus({ preventScroll: true });
    }
}

document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a');
    if (!link || !link.href) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download')) return;

    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    // Files (e.g. the full-size rig photos) open natively, not as pages.
    if (/\.\w+$/.test(url.pathname) && !url.pathname.endsWith('.html')) return;
    // Language links keep the selected version of a multi-version page.
    if (link.hasAttribute('data-keep-hash') && location.hash) url.hash = location.hash;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;

    e.preventDefault();
    loadPage(url.href, true, 0, link.id === 'back-link' ? window.location.href : null);
});

window.addEventListener('popstate', () => {
    // Read the target entry's position before a pending save can overwrite it.
    clearTimeout(scrollSaveTimer);
    loadPage(window.location.href, false, (history.state && history.state.scrollY) || 0);
});

// Elements that use the arrow keys themselves: seeking a video, moving a
// caret, picking an option.
const OWNS_ARROW_KEYS = 'input, textarea, select, video, audio, [contenteditable]';

document.addEventListener('keydown', (e) => {
    // Already handled, e.g. by the version tabs moving between versions.
    if (e.defaultPrevented) return;
    const overlay = document.getElementById('fullscreen-overlay');
    if (e.key === 'Escape') {
        // On a single-image page, Escape closes the fullscreen zoom if it's open;
        // otherwise it navigates back to the collection, same as clicking "Back to X".
        if (overlay && !overlay.classList.contains('hidden')) {
            closeFullscreen();
        } else {
            const backLink = document.getElementById('back-link');
            if (backLink) backLink.click();
        }
    }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    // L toggles the labels, like the "Show labels" button (only while it is shown):
    // the viewer's own button while the viewer is open. On a non-Latin layout
    // (e.g. Russian, where that key types "д") the physical L key counts too.
    const isL = e.key === 'l' || e.key === 'L' || (e.code === 'KeyL' && !/^[a-z]$/i.test(e.key));
    if (isL && !(e.target instanceof Element && e.target.closest(OWNS_ARROW_KEYS))) {
        const viewerOpen = overlay && !overlay.classList.contains('hidden');
        const labelsBtn = document.getElementById(viewerOpen ? 'viewer-annotation-toggle' : 'annotation-toggle');
        if (labelsBtn && !labelsBtn.hidden && labelsBtn.offsetParent) {
            e.preventDefault();
            labelsBtn.click();
        }
        return;
    }
    // In the viewer, with details on the page, the arrows move between images.
    if (overlay && !overlay.classList.contains('hidden') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        && stepFullscreen(e.key === 'ArrowRight' ? 1 : -1)) {
        e.preventDefault();
        return;
    }
    if (!(e.target instanceof Element && e.target.closest(OWNS_ARROW_KEYS))) {
        const nextBtn = document.getElementById('nav-next');
        const prevBtn = document.getElementById('nav-prev');
        if (e.key === 'ArrowLeft' && nextBtn) { nextBtn.click(); }
        else if (e.key === 'ArrowRight' && prevBtn) { prevBtn.click(); }
    }
});

initMedia();
// Manual restoration also covers a reload: go back to the saved position.
if (history.state && history.state.scrollY) window.scrollTo(0, history.state.scrollY);
