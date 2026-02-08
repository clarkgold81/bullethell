import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AnalyticsService } from '@/services/AnalyticsService.js';
import authService from '@/services/AuthService.js';
import { firebaseManager } from '@/integrations/firebase/FirebaseManager.js';

// Mock Config
vi.mock('@/config/Config.js', () => ({
    default: {
        PLATFORM: 'WEB'
    }
}));

// Mock AuthService
vi.mock('@/services/AuthService.js', () => ({
    default: {
        isTestUser: vi.fn().mockReturnValue(false)
    }
}));

// Mock FirebaseManager
vi.mock('@/integrations/firebase/FirebaseManager.js', () => ({
    firebaseManager: {
        analytics: {}
    }
}));

// Mock Firebase Analytics
vi.mock('firebase/analytics', () => ({
    logEvent: vi.fn(),
    setUserProperties: vi.fn()
}));

import { logEvent as firebaseLogEvent } from 'firebase/analytics';

describe('AnalyticsService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('logEvent', () => {
        it('테스트 유저가 아닐 때 Firebase logEvent가 호출되어야 함 (WEB 플랫폼)', () => {
            AnalyticsService.logEvent('test_event', { foo: 'bar' });
            expect(firebaseLogEvent).toHaveBeenCalledWith(expect.anything(), 'test_event', {
                foo: 'bar'
            });
        });

        it('테스트 유저일 경우 로그를 중단해야 함', () => {
            authService.isTestUser.mockReturnValue(true);
            AnalyticsService.logEvent('hidden_event');
            expect(firebaseLogEvent).not.toHaveBeenCalled();
            authService.isTestUser.mockReturnValue(false); // 원상복구
        });
    });

    describe('유저 속성 설정', () => {
        it('setTotalShields 호출 시 shield_range가 올바르게 계산되어야 함', () => {
            const spy = vi.spyOn(AnalyticsService, 'setUserProperties');

            // Case 1: 0
            AnalyticsService.setTotalShields(0);
            expect(spy).toHaveBeenCalledWith(expect.objectContaining({ shield_range: '0' }));

            // Case 2: 3 (1-5 range)
            AnalyticsService.setTotalShields(3);
            expect(spy).toHaveBeenCalledWith(expect.objectContaining({ shield_range: '1-5' }));

            // Case 3: 25 (20+ range)
            AnalyticsService.setTotalShields(25);
            expect(spy).toHaveBeenCalledWith(expect.objectContaining({ shield_range: '20+' }));
        });
    });

    describe('에러 추적', () => {
        it('logErrorBoundary 호출 시 error_boundary 이벤트가 전송되어야 함', () => {
            const logSpy = vi.spyOn(AnalyticsService, 'logEvent');
            const error = new Error('Test Error');

            AnalyticsService.logErrorBoundary(error, 'MainComponent');

            expect(logSpy).toHaveBeenCalledWith(
                'error_boundary',
                expect.objectContaining({
                    component_name: 'MainComponent',
                    error_message: 'Test Error'
                })
            );
        });
    });
});
