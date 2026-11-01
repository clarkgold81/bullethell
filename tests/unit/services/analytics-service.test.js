import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AnalyticsService } from '@/services/AnalyticsService.js';
import authService from '@/services/AuthService.js';

const { graniteEvent, config } = vi.hoisted(() => ({
    graniteEvent: vi.fn(),
    config: { PLATFORM: 'TOSS' }
}));

vi.mock('@apps-in-toss/web-framework', () => ({ graniteEvent }));

vi.mock('@/config/Config.js', () => ({
    default: config
}));

vi.mock('@/services/AuthService.js', () => ({
    default: {
        isTestUser: vi.fn().mockReturnValue(false)
    }
}));

describe('AnalyticsService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        config.PLATFORM = 'TOSS';
    });

    describe('logEvent', () => {
        it('TOSS 플랫폼에서 graniteEvent가 호출되어야 함', () => {
            AnalyticsService.logEvent('test_event', { foo: 'bar' });
            expect(graniteEvent).toHaveBeenCalledWith('test_event', { foo: 'bar' });
        });

        it('TOSS가 아닌 플랫폼에서는 전송하지 않아야 함', () => {
            config.PLATFORM = 'GOOGLE';
            AnalyticsService.logEvent('test_event');
            expect(graniteEvent).not.toHaveBeenCalled();
        });

        it('테스트 유저일 경우 로그를 중단해야 함', () => {
            authService.isTestUser.mockReturnValue(true);
            AnalyticsService.logEvent('hidden_event');
            expect(graniteEvent).not.toHaveBeenCalled();
            authService.isTestUser.mockReturnValue(false);
        });
    });

    describe('에러 추적', () => {
        it('logErrorBoundary 호출 시 error_boundary 이벤트가 전송되어야 함', () => {
            const logSpy = vi.spyOn(AnalyticsService, 'logEvent');
            AnalyticsService.logErrorBoundary(new Error('Test Error'), 'MainComponent');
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