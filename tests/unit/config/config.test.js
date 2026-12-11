import { describe, it, expect } from 'vitest';
import CONFIG from '../../../js/config/Config.js';

describe('Config/Config.js', () => {
    it('should have ADS_ENABLED defined and true by default', () => {
        expect(CONFIG.ADS_ENABLED).toBeDefined();
        // We expect it to be true unless explicitly disabled
        expect(CONFIG.ADS_ENABLED).toBe(true);
    });

    it('hides debug UI by default and only shows it with ?debug=1 opt-in', () => {
        // vitest.setup.js가 location을 목킹하므로 search를 직접 바꿔 검증한다
        const loc = /** @type {any} */ (globalThis).location;
        try {
            loc.search = '';
            window.localStorage.removeItem('flash_dodge_debug_ui');
            expect(CONFIG.debugUiEnabled).toBe(false);

            loc.search = '?debug=1';
            expect(CONFIG.debugUiEnabled).toBe(true);
            expect(window.localStorage.getItem('flash_dodge_debug_ui')).toBe('1');

            // 파라미터가 사라져도 저장된 opt-in이 유지된다
            loc.search = '';
            expect(CONFIG.debugUiEnabled).toBe(true);

            loc.search = '?debug=0';
            expect(CONFIG.debugUiEnabled).toBe(false);
            expect(window.localStorage.getItem('flash_dodge_debug_ui')).toBeNull();

            loc.search = '';
            expect(CONFIG.debugUiEnabled).toBe(false);
        } finally {
            loc.search = '';
            window.localStorage.removeItem('flash_dodge_debug_ui');
        }
    });

    it('should have correct default platform setting', () => {
        // Just a sanity check that other properties exist
        expect(CONFIG.PLATFORM).toBeDefined();
    });
});
