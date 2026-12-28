import STORAGE_KEYS from '../utils/StorageKeys.js';
import { dailyMissionService } from './DailyMissionService.js';

/**
 * SkinService.js
 *
 * 샵 코어 도형 스킨의 보유/장착 상태를 로컬 저장소(SSoT)로 관리한다.
 * 코인 차감은 DailyMissionService 지갑(spendCoins)을 그대로 사용한다.
 * 링·트레일 스킨은 다음 단계에서 같은 카탈로그에 카테고리를 추가해 확장한다.
 */

export const DEFAULT_CORE_SKIN_ID = 'triangle';

// 탑뷰 비행기 라인업: 삼각 → 사각 → 오각 → 육각 순으로 비싸고 화려해진다.
// tier가 높을수록 글로우·엔진 불꽃·반짝이·트레일이 강해진다.
export const CORE_SKINS = [
    { id: 'triangle', shape: 'triangle', tier: 0, price: 0, displayOnly: true, color: '#2ee6a8', accent: '#0b6e4f', nameKo: '삼각 쉽', nameEn: 'Tri Ship' },
    { id: 'square', shape: 'square', tier: 1, price: 500, color: '#ffd700', accent: '#9a6a00', nameKo: '사각 쉽', nameEn: 'Quad Ship' },
    { id: 'pentagon', shape: 'pentagon', tier: 2, price: 1000, color: '#b18cff', accent: '#5b2ea6', nameKo: '오각 쉽', nameEn: 'Penta Ship' },
    { id: 'hexagon', shape: 'hexagon', tier: 3, price: 2000, color: '#ffffff', accent: '#00f2ff', nameKo: '육각 쉽', nameEn: 'Hexa Ship' }
];

const SKIN_BY_ID = new Map(CORE_SKINS.map((skin) => [skin.id, skin]));

export class SkinService {
    constructor({ storage = globalThis.localStorage, wallet = dailyMissionService } = {}) {
        this.storage = storage;
        this.wallet = wallet;
        this.state = this._load();
    }

    _load() {
        const fallback = { owned: [DEFAULT_CORE_SKIN_ID], equipped: DEFAULT_CORE_SKIN_ID };
        try {
            const saved = this.storage.getItem(STORAGE_KEYS.CORE_SKINS);
            if (!saved) return fallback;
            const parsed = JSON.parse(saved);
            // 옛 기본값(육각 쉽만 보유·장착)은 새 기본값인 삼각 쉽으로 되돌린다.
            if (
                Array.isArray(parsed?.owned) &&
                parsed.owned.length === 1 &&
                parsed.owned[0] === 'hexagon' &&
                parsed.equipped === 'hexagon'
            ) {
                return fallback;
            }
            const owned = Array.isArray(parsed?.owned)
                ? [...new Set(parsed.owned.filter((id) => SKIN_BY_ID.has(id)))]
                : [];
            if (!owned.includes(DEFAULT_CORE_SKIN_ID)) owned.unshift(DEFAULT_CORE_SKIN_ID);
            const equipped = owned.includes(parsed?.equipped)
                ? parsed.equipped
                : DEFAULT_CORE_SKIN_ID;
            return { owned, equipped };
        } catch (error) {
            console.error('[SkinService] Failed to load state:', error);
            return fallback;
        }
    }

    _save() {
        try {
            this.storage.setItem(STORAGE_KEYS.CORE_SKINS, JSON.stringify(this.state));
        } catch (error) {
            console.error('[SkinService] Failed to save state:', error);
        }
    }

    /** 샵 표시용 카탈로그: 보유/장착/구매 가능 여부를 함께 돌려준다. */
    getCatalog() {
        const coins = this.wallet.getCoinBalance();
        return CORE_SKINS.map((skin) => ({
            ...skin,
            owned: this.state.owned.includes(skin.id),
            equipped: this.state.equipped === skin.id,
            affordable: coins >= skin.price
        }));
    }

    getEquippedSkin() {
        return SKIN_BY_ID.get(this.state.equipped) || SKIN_BY_ID.get(DEFAULT_CORE_SKIN_ID);
    }

    isOwned(id) {
        return this.state.owned.includes(id);
    }

    /** 보유한 스킨 장착. 성공 여부 반환 */
    equip(id) {
        if (!this.isOwned(id)) return false;
        this.state.equipped = id;
        this._save();
        return true;
    }

    /**
     * 스킨을 구매하고 바로 장착한다. 이미 보유했으면 장착만 한다.
     * @returns {{ ok: boolean, reason?: string, skin?: object }}
     */
    buyAndEquip(id) {
        const skin = SKIN_BY_ID.get(id);
        if (!skin) return { ok: false, reason: 'unknown' };
        if (this.isOwned(id)) {
            this.equip(id);
            return { ok: true, skin };
        }
        if (!this.wallet.spendCoins(skin.price)) {
            return { ok: false, reason: 'insufficient' };
        }
        this.state.owned.push(id);
        this.state.equipped = id;
        this._save();
        return { ok: true, skin };
    }
}

export const skinService = new SkinService();
