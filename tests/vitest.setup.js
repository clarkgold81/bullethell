import { vi } from 'vitest';

// Global Mock for Web Audio API
if (typeof window !== 'undefined') {
    function MockAudioContext() {
        return {
            createGain: vi.fn().mockReturnValue({
                connect: vi.fn(),
                gain: {
                    value: 0,
                    cancelScheduledValues: vi.fn(),
                    setValueAtTime: vi.fn(),
                    linearRampToValueAtTime: vi.fn()
                }
            }),
            createBiquadFilter: vi.fn().mockReturnValue({
                connect: vi.fn(),
                type: '',
                frequency: { value: 0 },
                gain: { value: 0 }
            }),
            createDynamicsCompressor: vi.fn().mockReturnValue({
                connect: vi.fn(),
                threshold: { value: 0 },
                knee: { value: 0 },
                ratio: { value: 0 },
                attack: { value: 0 },
                release: { value: 0 }
            }),
            destination: {},
            currentTime: 0,
            resume: vi.fn(),
            suspend: vi.fn(),
            decodeAudioData: vi.fn(),
            state: 'suspended'
        };
    }

    window.AudioContext = MockAudioContext;
    window.webkitAudioContext = MockAudioContext;
}

// LocalStorage Mock (JSDOM usually has it, but just in case)
if (typeof window !== 'undefined' && !window.localStorage) {
    const storage = {};
    window.localStorage = {
        getItem: vi.fn((key) => storage[key] || null),
        setItem: vi.fn((key, value) => {
            storage[key] = value.toString();
        }),
        removeItem: vi.fn((key) => {
            delete storage[key];
        }),
        clear: vi.fn(() => {
            for (let key in storage) delete storage[key];
        })
    };
}
