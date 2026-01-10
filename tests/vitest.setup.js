/**
 * Vitest 전역 설정
 * 모든 테스트 실행 전에 로드됩니다.
 */

import { vi } from 'vitest';

// 실제 localStorage의 일부 동작을 시뮬레이션하는 간단한 저장소
const storage = new Map();

global.localStorage = {
    getItem: vi.fn((key) => storage.has(key) ? storage.get(key) : null),
    setItem: vi.fn((key, value) => storage.set(key, String(value))),
    removeItem: vi.fn((key) => storage.delete(key)),
    clear: vi.fn(() => storage.clear())
};

global.location = {
    hostname: 'localhost',
    href: 'http://localhost:3000',
    search: '',
    reload: vi.fn()
};

// Canvas Mock (Pixi.js 테스트용)
HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    getImageData: vi.fn(),
    putImageData: vi.fn(),
    createImageData: vi.fn(),
    setTransform: vi.fn(),
    drawImage: vi.fn(),
    save: vi.fn(),
    fillText: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    measureText: vi.fn(() => ({ width: 0 })),
    transform: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn()
}));

// Audio Mock
global.Audio = vi.fn().mockImplementation(() => ({
    play: vi.fn(),
    pause: vi.fn(),
    load: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
}));

// AudioContext & webkitAudioContext Mock
const createAudioNode = () => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    gain: { value: 0, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    frequency: { value: 0 },
    threshold: { value: 0 },
    knee: { value: 0 },
    ratio: { value: 0 },
    attack: { value: 0 },
    release: { value: 0 },
    playbackRate: { value: 1.0 },
    start: vi.fn(),
    stop: vi.fn()
});

const mockAudioContext = vi.fn().mockImplementation(() => ({
    state: 'suspended',
    currentTime: 0,
    resume: vi.fn().mockResolvedValue(),
    suspend: vi.fn().mockResolvedValue(),
    createGain: vi.fn(createAudioNode),
    createBiquadFilter: vi.fn(createAudioNode),
    createDynamicsCompressor: vi.fn(createAudioNode),
    createBufferSource: vi.fn(createAudioNode),
    decodeAudioData: vi.fn().mockResolvedValue({}),
    destination: {}
}));

global.AudioContext = mockAudioContext;
global.webkitAudioContext = mockAudioContext;

// matchMedia Mock
global.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
}));

// IntersectionObserver Mock
global.IntersectionObserver = vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn()
}));

// ResizeObserver Mock
global.ResizeObserver = vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn()
}));

// requestAnimationFrame Mock
global.requestAnimationFrame = vi.fn((cb) => setTimeout(cb, 16));
global.cancelAnimationFrame = vi.fn((id) => clearTimeout(id));

// 환경 변수 기본값
process.env.VITE_PLATFORM = process.env.VITE_PLATFORM || 'WEB';

console.log(' Vitest 전역 설정 로드 완료');