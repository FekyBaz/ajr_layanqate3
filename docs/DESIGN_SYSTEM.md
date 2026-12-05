# نظام التصميم — المشكاة المملوكية الليلية (Mamluk Mishkat Night)

هذا المستند هو المرجع الإلزامي لهوية **«أجر لا ينقطع»** البصرية، ويجب على جميع الصفحات والمكونات الجديدة الالتزام بتوكنز `base.css` دون استخدام أي ألوان ثابتة (`hardcoded hex`) خارج النظام.

## 1. لوحة الألوان المعتمدة (`:root` في `base.css`)
- **الخلفية الرئيسية:** `--color-bg: #07090f` (الليل المخملي العميق) و`--color-bg-deep: #05070c`
- **الأسطح الزجاجية (Obsidian Glass):** `--color-surface: #0f141f` و`--color-surface-elevated: #161e2e`
- **الذهب المملوكي ووهج المشكاة:**
  - `--color-gold: #d4a853`
  - `--color-gold-bright: #f2d28b`
  - `--color-gold-soft: rgba(212, 168, 83, 0.14)`
  - `--color-amber-glow: rgba(232, 157, 60, 0.2)`
  - `--color-beam-cool: rgba(74, 130, 210, 0.12)`
- **النصوص:**
  - `--color-text-primary: #f5f0e6` (عاجي ناصع)
  - `--color-text-secondary: #b8c0ce` (رمادي فضي دافئ)
  - `--color-text-muted: #8b95a7`
- **الحدود والظلال:**
  - `--color-border: rgba(212, 168, 83, 0.22)`
  - `--color-border-strong: rgba(212, 168, 83, 0.42)`
  - `--shadow-card: 0 12px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(242, 210, 139, 0.08)`
  - `--shadow-glow: 0 0 28px rgba(212, 168, 83, 0.16)`

## 2. الأزرار والحقول الموحدة
- **`.btn-primary`:** تدرج ذهبي مملوكي (`#d4a853` → `#e8c474`) بنص داكن `#07090f` ووزن `700`.
- **`.btn-secondary`:** خلفية زجاجية داكنة `rgba(212, 168, 83, 0.08)` وحد `var(--color-border-strong)` ونص `var(--color-text-primary)`.
- **`.btn-ghost`:** شفاف بنص `var(--color-gold-bright)` مع خلفية `var(--color-gold-soft)` عند التحويم.
- **حقول الإدخال:** خلفية `#0b0f18` وحد `var(--color-border)` وتوهج تركيز ذهبي.

## 3. قواعد التطوير
- استخدم متغيرات `var(--color-*)` دائمًا بدل كتابة أكواد ألوان ثابتة في ملفات CSS الفرعية.
- التزم بالخصائص المنطقية RTL/LTR (`margin-inline`, `padding-inline`, `border-inline-start`, `text-align: start/end`) المتوافقة مع `.stylelintrc.json`.
