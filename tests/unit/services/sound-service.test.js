import { beforeEach, describe, expect, it, vi } from 'vitest';

function createMockAudioContext() {
    const mockGain = {
        value: 0,
        cancelScheduledValues: vi.fn(),
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn()
    };

    return {
        state: 'running',
        currentTime: 0,
        destination: {},
        createGain: vi.fn(() => ({ gain: { ...mockGain }, connect: vi.fn() })),
        createBiquadFilter: vi.fn(() => ({
            type: '',
            frequency: { value: 0 },
            gain: { value: 0 },
            connect: vi.fn()
        })),
        createDynamicsCompressor: vi.fn(() => ({
            threshold: { value: 0 },
            knee: { value: 0 },
            ratio: { value: 0 },
            attack: { value: 0 },
            release: { value: 0 },
            connect: vi.fn()
        })),
        createBufferSource: vi.fn(() => ({
            buffer: null,
            loop: false,
            playbackRate: { value: 1 },
            connect: vi.fn(),
            disconnect: vi.fn(),
            start: vi.fn(),
            stop: vi.fn(),
            onended: null
        })),
        suspend: vi.fn(function () {
            this.state = 'suspended';
            return Promise.resolve();
        }),
        resume: vi.fn(function () {
            this.state = 'running';
            return Promise.resolve();
        })
    };
}

describe('SoundService background suppression', () => {
    let SoundService;
    let soundService;
    let mockContext;
    let hiddenValue;

    beforeEach(async () => {
        vi.resetModules();
        hiddenValue = false;
        Object.defineProperty(document, 'hidden', {
            configurable: true,
            get: () => hiddenValue
        });

        mockContext = createMockAudioContext();
        vi.stubGlobal(
            'AudioContext',
            vi.fn(function () {
                return mockContext;
            })
        );

        const mod = await import('../../../js/services/SoundService.js');
        SoundService = mod.default;
        soundService = new SoundService();
        soundService.isBgmEnabled = true;
        soundService.isSfxEnabled = true;
        soundService.buffers.bgm = { duration: 10 };
        soundService.buffers.click = { duration: 0.2 };
    });

    it('stops BGM and suspends AudioContext when entering background', () => {
        soundService.playBGM('bgm');
        const activeSource = soundService.bgmSource;
        expect(activeSource).not.toBeNull();
        expect(activeSource.start).toHaveBeenCalledWith(0);

        soundService.setBackground(true);

        expect(activeSource.stop).toHaveBeenCalled();
        expect(soundService.bgmSource).toBeNull();
        expect(mockContext.suspend).toHaveBeenCalled();
    });

    it('blocks playBGM, playSFX, and resumeContext while in background', () => {
        soundService.setBackground(true);
        mockContext.resume.mockClear();

        soundService.playBGM('bgm');
        soundService.playSFX('click');
        soundService.resumeContext();

        expect(soundService.bgmSource).toBeNull();
        expect(mockContext.resume).not.toHaveBeenCalled();
    });

    it('blocks playBGM when document.hidden is true', () => {
        hiddenValue = true;
        soundService.playBGM('bgm');

        expect(soundService.bgmSource).toBeNull();
    });

    it('allows playBGM again after returning from background', () => {
        soundService.setBackground(true);
        soundService.setBackground(false);
        soundService.playBGM('bgm');

        expect(mockContext.resume).toHaveBeenCalled();
        expect(soundService.bgmSource).not.toBeNull();
    });
});
