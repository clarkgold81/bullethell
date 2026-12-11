import STORAGE_KEYS from '../utils/StorageKeys.js';
import { dailyMissionService } from './DailyMissionService.js';

/**
 * SeasonPassService.js
 *
 * 28일 시즌 패스(무료 트랙): 플레이와 미션 수령으로 XP를 모아 레벨 보상을 순차 수령한다.
 * 시즌 구간은 전 유저 공통 고정 에폭(2026-01-05) 기준 결정적 계산.
 * 보상은 DailyMissionService 지갑(코인/실드 충전권)으로 지급한다.
 */

export const SEASON_LENGTH_MS = 28 * 24 * 60 * 60 * 1000;
const SEASON_EPOCH_MS = Date.UTC(2026, 0, 5);
export const MISSION_CLAIM_XP = 20;

// 레벨 도달 누적 XP (레벨 1..10)
export const SEASON_LEVEL_XP = [200, 500, 900, 1400, 2000, 2700, 3500, 4400, 5400, 6500];

// 레벨별 보상 (인덱스 0 = 레벨 1)
export const SEASON_LEVEL_REWARDS = [
    { coins: 50 },
    { shieldCharge: 1 },
    { coins: 80 },
    { coins: 100 },
    { shieldCharge: 1 },
    { coins: 120 },
    { coins: 150 },
    { shieldCharge: 1 },
    { coins: 200 },
    { coins: 300, shieldCharge: 1 }
];

export function getSeasonInfo(nowMs) {
    let index = Math.floor((nowMs - SEASON_EPOCH_MS) / SEASON_LENGTH_MS);
    if (index < 0) index = 0;
    const startMs = SEASON_EPOCH_MS + index * SEASON_LENGTH_MS;
    return {
        seasonKey: new Date(startMs).toISOString().slice(0, 10),
        seasonNumber: index + 1,
        daysRemaining: Math.max(0, Math.ceil((startMs + SEASON_LENGTH_MS - nowMs) / (24 * 60 * 60 * 1000)))
    };
}

function freshState(seasonKey) {
    return { seasonKey, xp: 0, claimedLevels: [] };
}

function isValidState(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        typeof value.seasonKey === 'string' &&
        Number.isInteger(value.xp) &&
        value.xp >= 0 &&
        Array.isArray(value.claimedLevels) &&
        value.claimedLevels.every((lv) => Number.isInteger(lv) && lv >= 1 && lv <= SEASON_LEVEL_XP.length)
    );
}

export class SeasonPassService {
    constructor({ storage = globalThis.localStorage, now = () => Date.now(), wallet = dailyMissionService } = {}) {
        this.storage = storage;
        this.now = now;
        this.wallet = wallet;
        this.state = this._load();
        this._refresh();
    }

    _load() {
        try {
            const saved = this.storage.getItem(STORAGE_KEYS.SEASON_PASS);
            if (!saved) return freshState(getSeasonInfo(this.now()).seasonKey);
            const parsed = JSON.parse(saved);
            if (!isValidState(parsed)) throw new Error('Invalid saved season pass state');
            return parsed;
        } catch (error) {
            console.error('[SeasonPassService] Failed to load state:', error);
            return freshState(getSeasonInfo(this.now()).seasonKey);
        }
    }

    _save() {
        try {
            this.storage.setItem(STORAGE_KEYS.SEASON_PASS, JSON.stringify(this.state));
        } catch (error) {
            console.error('[SeasonPassService] Failed to save state:', error);
        }
    }

    _refresh() {
        const info = getSeasonInfo(this.now());
        if (this.state.seasonKey !== info.seasonKey) {
            this.state = freshState(info.seasonKey);
            this._save();
        }
        return info;
    }

    _reachedLevel() {
        let level = 0;
        for (let i = 0; i < SEASON_LEVEL_XP.length; i++) {
            if (this.state.xp >= SEASON_LEVEL_XP[i]) level = i + 1;
        }
        return level;
    }

    getStatus() {
        const info = this._refresh();
        const level = this._reachedLevel();
        const claimableLevel =
            Array.from({ length: level }, (_, i) => i + 1).find((lv) => !this.state.claimedLevels.includes(lv)) ?? null;
        const prevXp = level >= 1 ? SEASON_LEVEL_XP[level - 1] : 0;
        const nextXp = level < SEASON_LEVEL_XP.length ? SEASON_LEVEL_XP[level] : null;
        const progressPct =
            nextXp === null ? 100 : Math.min(100, Math.max(0, ((this.state.xp - prevXp) / (nextXp - prevXp)) * 100));
        return {
            ...info,
            xp: this.state.xp,
            level,
            maxLevel: SEASON_LEVEL_XP.length,
            nextLevelXp: nextXp,
            progressPct,
            claimableLevel
        };
    }

    addXp(amount) {
        this._refresh();
        const gained = Math.max(0, Math.floor(amount) || 0);
        if (gained === 0) return 0;
        this.state.xp += gained;
        this._save();
        return gained;
    }

    /** 한 판 결과로 XP 적립: 생존 초 + 점수/500 */
    recordRun({ elapsedSec = 0, score = 0 } = {}) {
        return this.addXp(Math.floor(elapsedSec) + Math.floor(score / 500));
    }

    /** 도달한 가장 낮은 미수령 레벨 보상 수령. 없으면 null */
    claimNextReward() {
        const status = this.getStatus();
        if (status.claimableLevel === null) return null;

        const level = status.claimableLevel;
        const reward = SEASON_LEVEL_REWARDS[level - 1];
        this.state.claimedLevels.push(level);

        let coins = 0;
        let shieldChargeGranted = false;
        if (reward.coins) coins = this.wallet.grantCoins(reward.coins);
        if (reward.shieldCharge) shieldChargeGranted = this.wallet.grantShieldCharge() === true;

        this._save();
        return { level, coins, shieldChargeGranted };
    }
}

export const seasonPassService = new SeasonPassService();
