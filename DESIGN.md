# Design System — Architectural Limestone & Lapis

This document is the single source of truth for the visual identity of **أجر لا ينقطع** (`ajr_layanqate3`), unified in `base.css`.

## 1. Color Palette
- `--bg`: `#F6F6F4` (Pale Limestone)
- `--surface`: `#FFFFFF`
- `--surface-subtle`: `#EEEEEA`
- `--border`: `#E2E2DE` (1px hairline)
- `--text`: `#111315`
- `--text-muted`: `#555B61`
- `--primary`: `#1B365D` (Deep Lapis)
- `--primary-hover`: `#142947`
- `--primary-soft`: `#EEF2F7`
- `--on-primary`: `#FFFFFF`

## 2. Typography
- **Display, Quran, Adhkar & Wordmark:** `Amiri` (`700`) — plus `Amiri Quran` / `Scheherazade New` where Quranic Uthmani script or poster rendering requires them.
- **UI, Navigation, Buttons & Counters:** `IBM Plex Sans Arabic` (`400`, `500`, `600`, `700`).
- **Arabic Letter Spacing:** `letter-spacing: 0px` always on Arabic text.

## 3. Geometry & Elevation
- **Flat Architectural Surfaces:** `box-shadow: none`, no `linear-gradient`, no `backdrop-filter: blur`.
- **Sharp Corners:** `border-radius: 0px` on cards, buttons, inputs, and dividers.
- **Borders:** `1px solid #E2E2DE` hairlines.

## 4. Motion
- `150ms ease-out` for color and border transitions only.
- Respect `@media (prefers-reduced-motion: reduce)`.
