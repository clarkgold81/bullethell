import { describe, it, expect, vi, beforeEach } from 'vitest';
import { uiSpriteManager } from '../../../js/managers/UISpriteManager.js';
const UISpriteManagerClass = uiSpriteManager.constructor;

describe('UISpriteManager', () => {
    let spriteManager;

    beforeEach(() => {
        // DOM mock
        document.head.innerHTML = '';

        spriteManager = new UISpriteManagerClass();

        // Mock fetch
        global.fetch = vi.fn();
    });

    it('should load texture.json and inject styles into head', async () => {
        const mockConfig = {
            frames: {
                'shield.png': {
                    frame: { x: 10, y: 20, w: 100, h: 200 } // Ratio: 0.5
                },
                'icon_play.png': {
                    frame: { x: 50, y: 150, w: 100, h: 100 } // Ratio: 1.0
                }
            },
            meta: {
                size: { w: 1000, h: 1000 }
            }
        };

        global.fetch.mockResolvedValueOnce({
            ok: true,
            json: async () => mockConfig
        });

        await spriteManager.init();

        const styleTag = document.getElementById('ui-sprite-styles');
        expect(styleTag).toBeTruthy();

        const cssContent = styleTag.textContent;

        // 1. 기본 클래스 확인 (파일명 정규화 포함)
        expect(cssContent).toContain('.ui-icon-shield {');
        expect(cssContent).toContain('.ui-icon-icon-play {'); // name normalization

        // 2. 종횡비 보존 스케일링 검증 (item-slot: 60x60 기준)
        // shield (100x200) -> scale = min(60/100, 60/200) = 0.3
        // width = 100 * 0.3 = 30px, height = 200 * 0.3 = 60px
        expect(cssContent).toContain('.btn-square-item .ui-icon-shield {');
        expect(cssContent).toContain('width: 30.00px;');
        expect(cssContent).toContain('height: 60.00px;');

        // 3. 인클라인 아이콘 검증 (1em 기준)
        expect(cssContent).toContain('.ui-icon-shield.icon-inline {');
        expect(cssContent).toContain('width: 0.5000em;'); // 100/200
        expect(cssContent).toContain('height: 1em;');
    });

    it('should singleton style element', async () => {
        const mockConfig = { frames: {}, meta: { size: { w: 1, h: 1 } } };
        global.fetch.mockResolvedValue({ ok: true, json: async () => mockConfig });

        await spriteManager.init();
        const first = document.getElementById('ui-sprite-styles');

        await spriteManager.init();
        const second = document.getElementById('ui-sprite-styles');
        expect(first).toBe(second);
    });

    it('should fail gracefully on fetch error', async () => {
        global.fetch.mockResolvedValueOnce({ ok: false });
        await spriteManager.init();
        expect(spriteManager.isInitialized).toBe(false);
    });
});
