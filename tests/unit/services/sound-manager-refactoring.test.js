import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Logger } from '../../../js/utils/Logger.js';

// SoundManager import 전에 Mock 설정이 필요할 수 있으나, ESM에서는 호이스팅 문제로 인해
// 모듈 로드 시점의 전역 변수 참조는 stubGlobal로 커버해야 함.
// 하지만 생성자 내부에서 window.AudioContext를 참조하므로 인스턴스 생성 전에만 설정하면 됨.

// ---- Mocks Setup ----
const mockCreateGain = vi.fn(() => ({
    gain: {
        value: 0,
        connect: vi.fn(),
        cancelScheduledValues: vi.fn(),
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn()
    },
    connect: vi.fn()
}));

const mockCreateBufferSource = vi.fn(() => ({
    buffer: null,
    loop: false,
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    playbackRate: { value: 1 },
    onended: null,
    disconnect: vi.fn()
}));

class MockAudioContext {
    constructor() {
        this.state = 'suspended';
        this.currentTime = 0;
        this.destination = {};
    }
    createGain() {
        return mockCreateGain();
    }
    createBiquadFilter() {
        return { frequency: { value: 0 }, gain: { value: 0 }, connect: vi.fn(), type: '' };
    }
    createDynamicsCompressor() {
        return {
            threshold: { value: 0 },
            knee: { value: 0 },
            ratio: { value: 0 },
            attack: { value: 0 },
            release: { value: 0 },
            connect: vi.fn()
        };
    }
    decodeAudioData() {
        return Promise.resolve({});
    }
    createBufferSource() {
        return mockCreateBufferSource();
    }
    resume() {
        return Promise.resolve();
    }
    suspend() {}
}

const mockFetch = vi.fn();

// 전역 객체 설정
vi.stubGlobal('AudioContext', MockAudioContext);
vi.stubGlobal('webkitAudioContext', MockAudioContext);
vi.stubGlobal('fetch', mockFetch);

// Config mock
vi.mock('../../../js/config/Config.js', () => ({
    default: { sounds: { test_bgm: 'path/to/bgm.mp3' } }
}));

// BaseManager가 LoggerFactory를 쓰므로, 이것도 동작해야 함. Logger는 실제 클래스 사용.

describe('Services/SoundManager Refactoring', () => {
    let SoundManagerModule;
    let soundManager;

    beforeEach(async () => {
        vi.clearAllMocks();

        // SoundManager 모듈 동적 임포트 (전역 설정 후 로드 보장)
        SoundManagerModule = await import('../../../js/services/SoundManager.js');
        const SoundManager = SoundManagerModule.SoundManager;

        SoundManager.instance = null;
        soundManager = new SoundManager();
    });

    afterEach(() => {
        if (SoundManagerModule) {
            SoundManagerModule.SoundManager.instance = null;
        }
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        expect(soundManager.logger).toBeDefined();
        expect(soundManager.logger).toBeInstanceOf(Logger);
    });

    it('loadSounds 실패 시 에러를 삼키지 않고 Logger.warn을 호출해야 한다', async () => {
        const loggerSpy = vi.spyOn(soundManager.logger, 'warn');

        mockFetch.mockRejectedValueOnce(new Error('Network Error'));

        await soundManager.loadSounds();

        // Red: 현재는 catch 블록이 비어있으면 호출 안됨 -> 코드가 수정되었으므로 호출되어야 함
        expect(loggerSpy).toHaveBeenCalledWith(
            expect.stringContaining('Sound loading failed'),
            expect.any(Error)
        );
    });

    it('playBGM 재생 중 에러 발생 시 Logger.warn을 호출해야 한다', () => {
        soundManager.isBgmEnabled = true;
        // 가짜 버퍼 주입
        soundManager.buffers['test_bgm'] = {};

        const loggerSpy = vi.spyOn(soundManager.logger, 'warn');

        // start 메서드가 에러를 던지도록 설정
        mockCreateBufferSource.mockImplementationOnce(() => ({
            buffer: null,
            loop: false,
            connect: vi.fn(),
            start: vi.fn(() => {
                throw new Error('Play Error');
            }),
            stop: vi.fn(),
            playbackRate: { value: 1 },
            onended: null,
            disconnect: vi.fn()
        }));

        soundManager.playBGM('test_bgm');

        expect(loggerSpy).toHaveBeenCalledWith(
            expect.stringContaining('Failed to start BGM'),
            expect.any(Error)
        );
    });
});
