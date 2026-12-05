/**
 * أجر لا ينقطع - TemplateSystem
 * Manages the 6 luxury Islamic editorial presets for the Dhikr Poster Studio.
 */

import { ThemeManager } from './ThemeManager.js';

export class TemplateSystem {
    static getTemplates() {
        return [
            {
                id: 'mamluk-mishkat',
                name: 'المشكاة المملوكية',
                subtitle: 'ليل مخملي عميق مع قوس مملوكي ذهبي ووهج مشكاة دافئ',
                theme: ThemeManager.getTheme('mamluk-mishkat')
            },
            {
                id: 'emerald-star',
                name: 'نجمة الزمرد',
                subtitle: 'زمردي داكن مع نقشة هندسية وإطار ذهبي مزدوج',
                theme: ThemeManager.getTheme('emerald-star')
            },
            {
                id: 'mihrab-gold',
                name: 'محراب الذهب',
                subtitle: 'أخضر ليلي عميق مع قوس محراب ذهبي وتوهج علوي',
                theme: ThemeManager.getTheme('mihrab-gold')
            },
            {
                id: 'burgundy-heritage',
                name: 'عنابي تراثي',
                subtitle: 'عنابي داكن مع نقشة هندسية وإطار ذهبي مزدوج',
                theme: ThemeManager.getTheme('burgundy-heritage')
            },
            {
                id: 'midnight-royal',
                name: 'كحلي ملكي',
                subtitle: 'كحلي عميق مع إطار ذهبي شامبين ونص عاجي',
                theme: ThemeManager.getTheme('midnight-royal')
            },
            {
                id: 'parchment-noor',
                name: 'نور المخطوطة',
                subtitle: 'مخطوطة كريمي دافئة مع خط زمردي داكن عالي التباين',
                theme: ThemeManager.getTheme('parchment-noor')
            },
            {
                id: 'olive-classic',
                name: 'زيتوني كلاسيكي',
                subtitle: 'زيتوني داكن هادئ مع زخرفة رملية ذهبية',
                theme: ThemeManager.getTheme('olive-classic')
            }
        ];
    }

    static getTemplateById(id) {
        const templates = this.getTemplates();
        return templates.find((t) => t.id === id) || templates[0];
    }
}
