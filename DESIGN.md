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

## قواعد واجهة إضافية (2026-12-28)

- تباين النص ≥ 4.5:1 (الحالي: النص الخافت 6.35:1، النص الأساسي 12.12:1).
- حد أدنى لحجم الخط العربي في الواجهة 13px، وحقول الإدخال 14px.
- أهداف اللمس لا تقل عن 44px.
- حركة هادية مع احترام `prefers-reduced-motion`.




