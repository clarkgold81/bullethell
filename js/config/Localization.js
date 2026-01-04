import { TEXTS } from './TranslationData.js';

export class Localization {
    static instance = null;

    constructor() {
        if (Localization.instance) {
            return Localization.instance;
        }
        Localization.instance = this;

        // Detect language from HTML tag (set by index.html script)
        // Default to 'en' if not 'ko'
        this.lang = document.documentElement.lang === 'ko' ? 'ko' : 'en';
    }

    /**
     * 특정 언어로 설정하고 전체 UI에 적용합니다.
     */
    setLanguage(lang) {
        this.lang = lang;
        this.apply();
        console.log(`[Localization] Language changed to: ${lang}`);
    }

    get(key) {
        const val = TEXTS[this.lang][key];
        const finalVal = val !== undefined ? val : TEXTS['en'][key];

        if (Array.isArray(finalVal)) {
            return finalVal[0];
        }
        return finalVal;
    }

    /**
     * 키값이 배열인 경우 랜덤하게 하나를 추출하여 반환합니다.
     */
    getRandom(key) {
        const val = TEXTS[this.lang][key];
        const finalVal = val !== undefined ? val : TEXTS['en'][key];

        if (Array.isArray(finalVal)) {
            const randomIndex = Math.floor(Math.random() * finalVal.length);
            return finalVal[randomIndex];
        }
        return finalVal;
    }

    apply() {
        const elements = document.querySelectorAll('[data-i18n]');
        elements.forEach((el) => {
            const key = el.getAttribute('data-i18n');
            const translated = this.getRandom(key);
            if (translated) {
                el.innerHTML = translated;
            }
        });

        // Update Title
        document.title = this.get('title');

        // Update html lang attribute for CSS targeting
        document.documentElement.lang = this.lang;

        // Update Privacy Policy Link
        const privacyLink = document.getElementById('link-privacy');
        if (privacyLink) {
            // Set privacy policy link based on language
            if (this.lang === 'ko') {
                privacyLink.href = 'privacy_ko.html';
            } else {
                privacyLink.href = 'privacy_en.html';
            }
        }
    }

    toggle() {
        this.lang = this.lang === 'ko' ? 'en' : 'ko';
        this.apply();
        return this.lang;
    }
}

export const localization = new Localization();
export default Localization;
