/**
 * palette.js
 * Reads the approved design tokens (docs/DESIGN_SYSTEM.md, base.css) at draw
 * time so the community canvas follows the identity instead of carrying its
 * own copy of the palette.
 */

// The tree draws inside #treeCanvas, which carries its own --tree-* token
// set (community.css). Custom properties inherit, so reading from the canvas
// picks those up, and anything the canvas does not set falls through to the
// page tokens on :root.
const paletteRoot = () => document.getElementById('treeCanvas') || document.documentElement;

const readToken = (name, fallback) => {
    try {
        return getComputedStyle(paletteRoot()).getPropertyValue(name).trim() || fallback;
    } catch {
        return fallback;
    }
};

export const cssToken = (name, fallback = '') => readToken(name, fallback);

const parseColor = (value) => {
    const v = String(value || '').trim();
    if (v.startsWith('#')) {
        const hex = v.slice(1);
        const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
        const n = parseInt(full.slice(0, 6), 16);
        if (!Number.isFinite(n)) return null;
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    }
    const match = v.match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const [r, g, b, a] = match[1].split(/[,/\s]+/).filter(Boolean).map(Number);
    if (![r, g, b].every(Number.isFinite)) return null;
    return { r, g, b, a: Number.isFinite(a) ? a : 1 };
};

// Same token, different opacity: canvas gradients need alpha stops.
export const cssColor = (name, alpha, fallback = '') => {
    const token = readToken(name, fallback);
    const parsed = parseColor(token);
    if (!parsed) return token;
    const a = Math.max(0, Math.min(1, alpha * parsed.a));
    return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${Number(a.toFixed(3))})`;
};

// For callers that append their own alpha at draw time ("rgba(r, g, b, " + a + ")").
export const cssRgbPrefix = (name, fallback = '') => {
    const parsed = parseColor(readToken(name, fallback));
    return parsed ? `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ` : fallback;
};
