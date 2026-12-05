/**
 * أجر لا ينقطع - ThemeManager
 * Coordinates aesthetic properties for the 6 luxury Islamic editorial Dhikr Poster presets.
 */

export const THEMES = {
    'mamluk-mishkat': {
        id: 'mamluk-mishkat',
        name: 'المشكاة المملوكية',
        bgGradient: ['#07090f', '#0e1422'],
        archStyle: 'mihrab',
        fontColor: '#f5f0e6',
        accentColor: '#d4a853',
        secondaryColor: '#f2d28b',
        shadowColor: 'rgba(0, 0, 0, 0.65)',
        particleColor: 'rgba(242, 210, 139, 0.34)',
        particleCount: 28,
        fontFamily: 'Amiri',
        lineHeight: 1.75,
        glowIntensity: 0.2,
        defaultFontSize: 40
    },
    'emerald-star': {
        id: 'emerald-star',
        name: 'نجمة الزمرد',
        bgGradient: ['#07221D', '#0D352E'],
        archStyle: 'double-star',
        fontColor: '#FAF6EE',
        accentColor: '#D4AF37',
        secondaryColor: '#E6D8B8',
        shadowColor: 'rgba(0, 0, 0, 0.55)',
        particleColor: 'rgba(212, 175, 55, 0.32)',
        particleCount: 24,
        fontFamily: 'Amiri',
        lineHeight: 1.75,
        glowIntensity: 0.14,
        defaultFontSize: 40
    },
    'mihrab-gold': {
        id: 'mihrab-gold',
        name: 'محراب الذهب',
        bgGradient: ['#061B17', '#10342C'],
        archStyle: 'mihrab',
        fontColor: '#FAF6EE',
        accentColor: '#E0BC6A',
        secondaryColor: '#D7E2E6',
        shadowColor: 'rgba(0, 0, 0, 0.58)',
        particleColor: 'rgba(224, 188, 106, 0.3)',
        particleCount: 22,
        fontFamily: 'Amiri',
        lineHeight: 1.75,
        glowIntensity: 0.18,
        defaultFontSize: 40
    },
    'burgundy-heritage': {
        id: 'burgundy-heritage',
        name: 'عنابي تراثي',
        bgGradient: ['#260C12', '#3D141D'],
        archStyle: 'double-star',
        fontColor: '#FCF8F2',
        accentColor: '#DFBE7A',
        secondaryColor: '#E8D5D9',
        shadowColor: 'rgba(0, 0, 0, 0.55)',
        particleColor: 'rgba(223, 190, 122, 0.28)',
        particleCount: 20,
        fontFamily: 'Amiri',
        lineHeight: 1.75,
        glowIntensity: 0.14,
        defaultFontSize: 40
    },
    'midnight-royal': {
        id: 'midnight-royal',
        name: 'كحلي ملكي',
        bgGradient: ['#0B1626', '#16263E'],
        archStyle: 'double-classic',
        fontColor: '#F8F9FA',
        accentColor: '#DFC078',
        secondaryColor: '#D5DCE6',
        shadowColor: 'rgba(0, 0, 0, 0.6)',
        particleColor: 'rgba(223, 192, 120, 0.3)',
        particleCount: 24,
        fontFamily: 'Amiri',
        lineHeight: 1.75,
        glowIntensity: 0.15,
        defaultFontSize: 40
    },
    'parchment-noor': {
        id: 'parchment-noor',
        name: 'نور المخطوطة',
        bgGradient: ['#FBF7EE', '#EFE5D1'],
        archStyle: 'double-classic',
        fontColor: '#102A24',
        accentColor: '#9A7B3E',
        secondaryColor: '#2D4A43',
        shadowColor: 'rgba(16, 42, 36, 0.08)',
        particleColor: 'rgba(154, 123, 62, 0.18)',
        particleCount: 16,
        fontFamily: 'Amiri',
        lineHeight: 1.75,
        glowIntensity: 0.06,
        defaultFontSize: 40
    },
    'olive-classic': {
        id: 'olive-classic',
        name: 'زيتوني كلاسيكي',
        bgGradient: ['#182117', '#253123'],
        archStyle: 'classic-linear',
        fontColor: '#FCFBF7',
        accentColor: '#D6B778',
        secondaryColor: '#DFD9C8',
        shadowColor: 'rgba(0, 0, 0, 0.5)',
        particleColor: 'rgba(214, 183, 120, 0.25)',
        particleCount: 18,
        fontFamily: 'Amiri',
        lineHeight: 1.75,
        glowIntensity: 0.12,
        defaultFontSize: 40
    }
};

export class ThemeManager {
    static getTheme(id) {
        return THEMES[id] || THEMES['mamluk-mishkat'];
    }

    static getAllThemes() {
        return Object.values(THEMES);
    }
}
