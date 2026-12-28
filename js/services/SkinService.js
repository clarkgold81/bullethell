import STORAGE_KEYS from '../utils/StorageKeys.js';
import { dailyMissionService } from './DailyMissionService.js';

/**
 * SkinService.js
 *
 * 샵 코어 도형 스킨의 보유/장착 상태를 로컬 저장소(SSoT)로 관리한다.
 * 코인 차감은 DailyMissionService 지갑(spendCoins)을 그대로 사용한다.
 * 링·트레일 스킨은 다음 단계에서 같은 카탈로그에 카테고리를 추가해 확장한다.
 */

export const DEFAULT_CORE_SKIN_ID = 'hexagon';

export const CORE_SKINS = [
    { id: 'hexagon', shape: 'hexagon', price: 0, color: '#ffffff', nameKo: '기본 헥사곤', nameEn: 'Hexagon' },
    { id: 'diamond', shape: 'diamond', price: 300, color: '#2ee6a8', nameKo: '에메랄드 다이아', nameEn: 'Emerald Diamond' },
    { id: 'square', shape: 'square', price: 300, color: '#ffd700', nameKo: '골드 스퀘어', nameEn: 'Gold Square' },
    { id: 'pentagon', shape: 'pentagon', price: 500, color: '#b18cff', nameKo: '바이올렛 펜타곤', nameEn: 'Violet Pentagon' },
    { id: 'cross', shape: 'cross', price: 500, color: '#4cc9f0', nameKo: '스카이 크로스', nameEn: 'Sky Cross' },
    { id: 'star', shape: 'star', price: 800, color: '#ffe259', nameKo: '스타', nameEn: 'Star' },
    { id: 'heart', shape: 'heart', price: 800, color: '#ff5c8a', nameKo: '하트', nameEn: 'Heart' },
    { id: 'crescent', shape: 'crescent', price: 800, color: '#e6f8ff', nameKo: '크레센트', nameEn: 'Crescent' }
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
