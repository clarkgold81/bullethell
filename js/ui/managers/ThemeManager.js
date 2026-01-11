/**
 * ThemeManager.js
 * 게임의 테마(색상, 스타일 등)를 동적으로 관리하는 클래스입니다.
 * CSS 변수와 JS CONFIG를 동기화하여 Canvas와 DOM 모두에 테마를 적용합니다.
 */
import CONFIG from '../../config/Config.js';
import BaseSingleton from '../../core/BaseSingleton.js';
import { BaseManager } from '../../core/BaseManager.js';

export const THEMES = {
    DEFAULT: {
        name: 'default',
        colors: {
            primary: '#00f2ff',
            primaryRgb: '0, 242, 255',
            danger: '#ff0055',
            dangerRgb: '255, 0, 85',
            warning: '#ff9900',
            warningRgb: '255, 153, 0',
            homing: '#bf00ff',
            homingRgb: '191, 0, 255',
            god: '#ffd700',
            godRgb: '255, 215, 0',
            bg: '#050510'
        }
    },
    GOLD: {
        name: 'gold',
        colors: {
            primary: '#ffd700', // Gold as primary
            primaryRgb: '255, 215, 0',
            danger: '#ff0055',
            dangerRgb: '255, 0, 85', // Keep danger
            warning: '#ff9900',
            warningRgb: '255, 153, 0',
            homing: '#bf00ff',
            homingRgb: '191, 0, 255',
            god: '#ffffff', // White as God? Or maintain Gold?
            godRgb: '255, 255, 255',
            bg: '#1a1805' // Dark Goldish BG
        }
    }
};

export class ThemeManager extends BaseManager {
    constructor() {
        super('ThemeManager');
        this._currentTheme = THEMES.DEFAULT;
    }

    get currentTheme() {
        return this._currentTheme;
    }

    /**
     * 초기화: 기본 테마 적용 또는 저장된 테마 불러오기
     */
    init() {
        this.applyTheme(THEMES.DEFAULT);
        this.logger.log('Initialized');
    }

    /**
     * 테마 적용
     * @param {Object} theme - THEMES 상수에 정의된 테마 객체
     */
    applyTheme(theme) {
        if (!theme) return;

        this._currentTheme = theme;
        const root = document.documentElement;
        const colors = theme.colors;

        // 1. CSS 변수 업데이트
        root.style.setProperty('--color-primary', colors.primary);
        root.style.setProperty('--color-primary-rgb', colors.primaryRgb);
        root.style.setProperty('--color-danger', colors.danger);
        root.style.setProperty('--color-danger-rgb', colors.dangerRgb);
        root.style.setProperty('--color-warning', colors.warning);
        root.style.setProperty('--color-warning-rgb', colors.warningRgb);
        root.style.setProperty('--color-homing', colors.homing);
        root.style.setProperty('--color-homing-rgb', colors.homingRgb);
        root.style.setProperty('--color-god', colors.god);
        root.style.setProperty('--color-god-rgb', colors.godRgb);
        root.style.setProperty('--color-bg-game', colors.bg);

        // 2. JS CONFIG 업데이트 (Canvas 등에서 즉시 반영되도록)
        CONFIG.colors.primary = colors.primary;
        CONFIG.colors.danger = colors.danger;
        CONFIG.colors.warning = colors.warning;
        CONFIG.colors.homing = colors.homing;
        CONFIG.colors.god = colors.god;
        CONFIG.colors.bg = colors.bg;

        // 3. Body 클래스 토글 (CSS 쪽에서 특정 테마 스타일링이 필요할 경우)
        document.body.setAttribute('data-theme', theme.name);

        this.logger.log(`Applied theme: ${theme.name}`);
    }

    /**
     * 랭크에 따른 테마 자동 전환 (예시)
     * @param {number} rank
     */
    updateThemeByRank(rank) {
        if (rank === 1) {
            // 1등은 골드 테마? (예시)
            // this.applyTheme(THEMES.GOLD);
        } else {
            this.applyTheme(THEMES.DEFAULT);
        }
    }
}

const themeManager = new ThemeManager();
export default themeManager;
