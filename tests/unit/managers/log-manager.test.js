import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import LogManager from '@/managers/LogManager.js';
import { supabaseManager } from '@/integrations/supabase/SupabaseManager.js';

// Mock Dependencies
vi.mock('@/config/Config.js', () => ({
    default: {
        version: '1.0.0',
        difficulty: { rampDuration: 60 }
    }
}));

vi.mock('@/integrations/supabase/SupabaseManager.js', () => {
    const insertMock = vi.fn().mockResolvedValue({ error: null });
    const fromMock = vi.fn().mockReturnValue({
        insert: vi.fn().mockReturnThis(),
        then: vi.fn().mockImplementation((cb) => cb({ error: null }))
    });

    // insert() 가 반환하는 객체가 then()을 가져야 함
    const chain = {
        insert: vi.fn().mockReturnThis(),
        then: vi.fn().mockImplementation((cb) => Promise.resolve(cb({ error: null })))
    };
    fromMock.mockReturnValue(chain);

    return {
        supabaseManager: {
            supabase: {
                from: fromMock
            }
        }
    };
});

// Logger 모킹 - BaseSingleton이 Logger를 사용하므로 매우 중요
vi.mock('@/utils/Logger.js', () => {
    const mockLoggerInstance = {
        log: vi.fn(),
        error: vi.fn(),
        warn: vi.fn()
    };
    const mockLogger = vi.fn().mockImplementation(() => mockLoggerInstance);
    return {
        Logger: mockLogger,
        default: mockLogger
    };
});

// import.meta.env 모킹 (Vite 환경)
vi.stubGlobal('import', {
    meta: {
        env: { DEV: true }
    }
});

describe('LogManager', () => {
    let logManager;
    let mockGame;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();

        // 싱글톤 초기화 우회
        LogManager.instance = null;

        mockGame = {
            authService: {
                user: { uid: 'test-user-id' }
            }
        };

        logManager = new LogManager(mockGame);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('초기화 및 세션 관리', () => {
        it('싱글톤으로 동작해야 함', () => {
            const instance2 = new LogManager(mockGame);
            expect(logManager).toBe(instance2);
        });

        it('세션 ID가 생성되어야 함', () => {
            expect(logManager.sessionId).toBeDefined();
            expect(typeof logManager.sessionId).toBe('string');
        });
    });

    describe('로그 버퍼링', () => {
        it('로그가 버퍼에 추가되어야 함', () => {
            logManager._addToBuffer('INFO', 'TEST', 'Message', { data: 1 });
            expect(logManager.logBuffer.length).toBe(1);
            expect(logManager.logBuffer[0]).toContain('[INFO] [TEST] Message {"data":1}');
        });

        it('버퍼 최대 크기를 초과하면 오래된 로그가 제거되어야 함', () => {
            logManager.maxLogBufferSize = 5;
            for (let i = 0; i < 10; i++) {
                logManager._addToBuffer('INFO', 'TEST', `Msg ${i}`);
            }
            expect(logManager.logBuffer.length).toBe(5);
            expect(logManager.logBuffer[0]).toContain('Msg 5');
            expect(logManager.logBuffer[4]).toContain('Msg 9');
        });
    });

    describe('로그 전송 (Supabase)', () => {
        it('log() 호출 시 Supabase로 데이터가 전송되어야 함', async () => {
            const payload = { score: 100 };
            await logManager.log('GAME', 'SCORE', payload);

            expect(supabaseManager.supabase.from).toHaveBeenCalledWith('game_logs');
            const insertMock = supabaseManager.supabase.from().insert;
            expect(insertMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    user_id: 'test-user-id',
                    event_category: 'GAME',
                    event_type: 'SCORE'
                })
            );
        });

        it('익명 유저일 경우 익명 ID가 포함되어야 함', async () => {
            logManager.game.authService.user = null;
            await logManager.log('GAME', 'ANON_ACTION');

            const insertMock = supabaseManager.supabase.from().insert;
            const lastCallArgs = insertMock.mock.calls[insertMock.mock.calls.length - 1][0];
            expect(lastCallArgs.user_id).toBeNull();
            expect(lastCallArgs.payload.anonymous_id).toContain('anonymous-toss-');
        });
    });

    describe('에러 로깅 및 쓰로틀링', () => {
        it('logError() 호출 시 에러 로그가 전송되어야 함', async () => {
            const error = new Error('Test Error');
            await logManager.logError('UI_ERROR', error);

            const insertMock = supabaseManager.supabase.from().insert;
            expect(insertMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    event_category: 'SYSTEM',
                    event_type: 'UI_ERROR'
                })
            );

            const lastCallArgs = insertMock.mock.calls[insertMock.mock.calls.length - 1][0];
            expect(lastCallArgs.payload.error_message).toBe('Test Error');
            expect(lastCallArgs.payload.stack_trace).toBeDefined();
        });

        it('동일한 에러는 중복 전송되지 않아야 함 (Cache)', async () => {
            const errorMsg = 'Duplicate Error';
            await logManager.logError('TEST', errorMsg);
            await logManager.logError('TEST', errorMsg);

            // Supabase insert는 log() 내부에서 호출되므로, logError가 throttling/cache에 걸리면 insert도 1회만 발생
            const insertMock = supabaseManager.supabase.from().insert;
            expect(insertMock).toHaveBeenCalledTimes(1);
        });

        it('에러 한도를 초과하면 쓰로틀링이 걸려야 함', async () => {
            logManager.throttleLimit = 3;
            // 서로 다른 메시지로 보내야 캐시에 걸리지 않음
            await logManager.logError('ERR1', 'Error 1');
            await logManager.logError('ERR2', 'Error 2');
            await logManager.logError('ERR3', 'Error 3');
            await logManager.logError('ERR4', 'Error 4');

            const insertMock = supabaseManager.supabase.from().insert;
            expect(insertMock).toHaveBeenCalledTimes(3);
        });

        it('일정 시간이 지나면 쓰로틀링이 초기화되어야 함', async () => {
            logManager.throttleLimit = 1;
            await logManager.logError('ERR1', 'Error 1');

            // 1분 경과 시뮬레이션
            vi.advanceTimersByTime(61000);
            logManager.resetThrottle();

            await logManager.logError('ERR2', 'Error 2');
            const insertMock = supabaseManager.supabase.from().insert;
            expect(insertMock).toHaveBeenCalledTimes(2);
        });
    });
});
