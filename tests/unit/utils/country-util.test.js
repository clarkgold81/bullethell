import { describe, expect, it } from 'vitest';
import {
    countryFlag,
    countryName,
    detectCountry,
    getCurrentCountry,
    normalizeCountryCode
} from '../../../js/utils/CountryUtil.js';

describe('CountryUtil', () => {
    it('prioritizes timezone over language', () => {
        expect(detectCountry({ language: 'en-US', timeZone: 'Asia/Seoul' })).toBe('KR');
        expect(detectCountry({ language: 'ko-KR', timeZone: 'America/New_York' })).toBe('US');
        expect(detectCountry({ language: 'en-GB', timeZone: 'Europe/London' })).toBe('GB');
        expect(detectCountry({ timeZone: 'Asia/Tokyo' })).toBe('JP');
    });

    it('falls back to the language region subtag', () => {
        expect(detectCountry({ language: 'pt-BR' })).toBe('BR');
        expect(detectCountry({ language: 'en-GB' })).toBe('GB');
        expect(detectCountry({ language: 'es-MX' })).toBe('MX');
    });

    it('falls back to bare language codes, then US', () => {
        expect(detectCountry({ language: 'ko' })).toBe('KR');
        expect(detectCountry({ language: 'ja' })).toBe('JP');
        expect(detectCountry({ language: 'zh' })).toBe('CN');
        expect(detectCountry({ language: 'en' })).toBe('US');
        expect(detectCountry({ language: 'xx-419' })).toBe('US');
        expect(detectCountry({})).toBe('US');
        expect(detectCountry()).toBe('US');
    });

    it('uses injected hints in getCurrentCountry', () => {
        expect(getCurrentCountry({ language: 'en-US', timeZone: 'Asia/Seoul' })).toBe('KR');
        expect(getCurrentCountry({ language: 'de-DE', timeZone: 'UTC' })).toBe('DE');
    });

    it('normalizes only valid two-letter codes', () => {
        expect(normalizeCountryCode('kr')).toBe('KR');
        expect(normalizeCountryCode(' US ')).toBe('US');
        expect(normalizeCountryCode('USA')).toBeNull();
        expect(normalizeCountryCode('419')).toBeNull();
        expect(normalizeCountryCode('')).toBeNull();
        expect(normalizeCountryCode(null)).toBeNull();
        expect(normalizeCountryCode(undefined)).toBeNull();
    });

    it('builds flag emoji from the code', () => {
        expect(countryFlag('KR')).toBe('🇰🇷');
        expect(countryFlag('US')).toBe('🇺🇸');
        expect(countryFlag('gb')).toBe('🇬🇧');
        expect(countryFlag('419')).toBe('');
        expect(countryFlag(null)).toBe('');
    });

    it('resolves display names with a code fallback', () => {
        expect(countryName('KR', 'en')).toBe('South Korea');
        expect(countryName('US', 'en')).toBe('United States');
        expect(countryName(null)).toBe('');
        expect(countryName('419')).toBe('');
    });
});
