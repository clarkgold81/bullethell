/**
 * CountryUtil.js
 * 국가 코드 추정/표시용 순수 헬퍼 (국가별 리더보드용).
 * DB의 user_profiles.country 에 저장되는 ISO 3166-1 alpha-2 코드를 다룬다.
 */

const TIMEZONE_COUNTRY = {
    'Asia/Seoul': 'KR',
    'Asia/Tokyo': 'JP',
    'Asia/Shanghai': 'CN',
    'Asia/Taipei': 'TW',
    'Asia/Hong_Kong': 'HK',
    'Asia/Singapore': 'SG',
    'Asia/Bangkok': 'TH',
    'Asia/Jakarta': 'ID',
    'Asia/Manila': 'PH',
    'Asia/Kuala_Lumpur': 'MY',
    'Asia/Kolkata': 'IN',
    'Asia/Dubai': 'AE',
    'America/New_York': 'US',
    'America/Chicago': 'US',
    'America/Denver': 'US',
    'America/Los_Angeles': 'US',
    'America/Toronto': 'CA',
    'America/Mexico_City': 'MX',
    'America/Sao_Paulo': 'BR',
    'Europe/London': 'GB',
    'Europe/Paris': 'FR',
    'Europe/Berlin': 'DE',
    'Europe/Madrid': 'ES',
    'Europe/Rome': 'IT',
    'Europe/Moscow': 'RU',
    'Australia/Sydney': 'AU',
    'Pacific/Auckland': 'NZ'
};

const LANGUAGE_FALLBACK = {
    ko: 'KR',
    ja: 'JP',
    zh: 'CN',
    en: 'US'
};

/**
 * 국가 코드를 대문자 2자리로 정규화한다. 유효하지 않으면 null.
 * @param {unknown} code
 * @returns {string|null}
 */
export function normalizeCountryCode(code) {
    if (typeof code !== 'string') return null;
    const normalized = code.trim().toUpperCase();
    return /^[A-Z]{2}$/.test(normalized) ? normalized : null;
}

/**
 * 언어/타임존으로 국가를 추정한다. 타임존 > 언어 지역 > 언어 폴백 > 'US'.
 * @param {{language?: string, timeZone?: string}} [hint]
 * @returns {string} ISO alpha-2 국가 코드
 */
export function detectCountry(hint = {}) {
    const timeZoneCountry = hint.timeZone ? TIMEZONE_COUNTRY[hint.timeZone] : null;
    if (timeZoneCountry) return timeZoneCountry;

    const language = typeof hint.language === 'string' ? hint.language : '';
    if (language) {
        const parts = language.split('-');
        if (parts.length > 1) {
            const region = normalizeCountryCode(parts[parts.length - 1]);
            if (region) return region;
        }
        const fallback = LANGUAGE_FALLBACK[parts[0]?.toLowerCase()];
        if (fallback) return fallback;
    }

    return 'US';
}

/**
 * 현재 실행 환경(navigator 언어 + Intl 타임존)으로 국가를 추정한다.
 * @param {{language?: string, timeZone?: string}} [hint] 테스트용 주입값
 * @returns {string}
 */
export function getCurrentCountry(hint = {}) {
    try {
        const language =
            hint.language ??
            (typeof navigator !== 'undefined' ? navigator.language : undefined);
        const timeZone =
            hint.timeZone ??
            (typeof Intl !== 'undefined'
                ? Intl.DateTimeFormat().resolvedOptions().timeZone
                : undefined);
        return detectCountry({ language, timeZone });
    } catch (e) {
        return 'US';
    }
}

/**
 * 국가 코드 → 국기 이모지. 유효하지 않으면 빈 문자열.
 * @param {string|null|undefined} code
 * @returns {string}
 */
export function countryFlag(code) {
    const normalized = normalizeCountryCode(code);
    if (!normalized) return '';
    return [...normalized]
        .map((ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65))
        .join('');
}

/**
 * 국가 코드 → 표시용 국가명. Intl.DisplayNames 실패 시 코드로 폴백.
 * @param {string|null|undefined} code
 * @param {string} [locale]
 * @returns {string}
 */
export function countryName(code, locale = 'en') {
    const normalized = normalizeCountryCode(code);
    if (!normalized) return '';
    try {
        return new Intl.DisplayNames([locale], { type: 'region' }).of(normalized) || normalized;
    } catch (e) {
        return normalized;
    }
}
