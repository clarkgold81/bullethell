import { describe, it, expect } from 'vitest';
import CONFIG from '../../../js/config/Config.js';

describe('Config/Config.js', () => {
    it('should have ADS_ENABLED defined and true by default', () => {
        expect(CONFIG.ADS_ENABLED).toBeDefined();
        // We expect it to be true unless explicitly disabled
        expect(CONFIG.ADS_ENABLED).toBe(true);
    });

    it('should have correct default platform setting', () => {
        // Just a sanity check that other properties exist
        expect(CONFIG.PLATFORM).toBeDefined();
    });
});
