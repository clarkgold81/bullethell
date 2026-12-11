import STORAGE_KEYS from '../utils/StorageKeys.js';

/**
 * DailyMissionService.js
 *
 * 데일리 미션 + 코인 지갑을 로컬 저장소(SSoT)로 관리한다.
 * 미션 3개는 날짜(KST) 시드로 결정적으로 선정되어 모든 유저가 같은 미션을 받는다.
 * 코인은 랭킹 스코어와 연동되지 않는 재미용 화폐이며, Phase 1 지출처는 실드 장착이다.
 */

export const SHIELD_COIN_COST = 100;
export const BONUS_AD_COIN_REWARD = 30;
export const MAX_DAILY_BONUS_AD_CLAIMS = 3;
export const MAX_SHIELD_CHARGES = 3;
export const REFERRAL_REWARD_COINS = 100;

export const MISSION_POOL = [
    { id: 'survive_once_30', metric: 'survive_once', target: 30, reward: 30 },
    { id: 'survive_once_45', metric: 'survive_once', target: 45, reward: 50 },
    { id: 'survive_once_60', metric: 'survive_once', target: 60, reward: 80 },
    { id: 'graze_total_20', metric: 'graze_total', target: 20, reward: 30 },
    { id: 'graze_total_50', metric: 'graze_total', target: 50, reward: 50 },
    { id: 'plays_total_3', metric: 'plays_total', target: 3, reward: 30 },
    { id: 'plays_total_5', metric: 'plays_total', target: 5, reward: 50 },
    { id: 'score_once_3000', metric: 'score_once', target: 3000, reward: 50 },
    { id: 'survive_total_120', metric: 'survive_total', target: 120, reward: 50 },
    { id: 'survive_total_240', metric: 'survive_total', target: 240, reward: 80 }
];

const MISSION_DEFINITIONS = new Map(MISSION_POOL.map((m) => [m.id, m]));
const DAILY_MISSION_COUNT = 3;

function hashString(str) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
}

function mulberry32(seed) {
    let a = seed;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** 날짜 문자열 시드로 오늘의 미션 ID 3개를 결정적으로 선정 */
export function selectDailyMissionIds(dateKey) {
    const rand = mulberry32(hashString(dateKey));
    const shuffled = [...MISSION_POOL];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, DAILY_MISSION_COUNT).map((m) => m.id);
}

export function getKstDateKey(nowMs) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date(nowMs));
}

function freshState(dateKey) {
    return {
        dateKey,
        missionIds: selectDailyMissionIds(dateKey),
        progress: {},
        claimed: {},
        coins: 0,
        bonusAdClaims: 0,
        shieldCharges: 0,
        allClaimedShieldGranted: false,
        pendingReferrerCode: null,
        referralRewardedCodes: []
    };
}

function isValidState(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        typeof value.dateKey === 'string' &&
        Array.isArray(value.missionIds) &&
        value.missionIds.every((id) => MISSION_DEFINITIONS.has(id)) &&
        value.progress !== null &&
        typeof value.progress === 'object' &&
        value.claimed !== null &&
        typeof value.claimed === 'object' &&
        Number.isInteger(value.coins) &&
        value.coins >= 0 &&
        Number.isInteger(value.bonusAdClaims) &&
        value.bonusAdClaims >= 0 &&
        value.bonusAdClaims <= MAX_DAILY_BONUS_AD_CLAIMS &&
        // Phase 2에서 추가된 필드는 구버전 저장 데이터에 없을 수 있다 (기본값으로 보정)
        (value.shieldCharges === undefined ||
            (Number.isInteger(value.shieldCharges) &&
                value.shieldCharges >= 0 &&
                value.shieldCharges <= MAX_SHIELD_CHARGES)) &&
        // Phase 3 초대 보상 필드도 구버전 저장 데이터에 없을 수 있다 (기본값 보정)
        (value.pendingReferrerCode === undefined ||
            value.pendingReferrerCode === null ||
            typeof value.pendingReferrerCode === 'string') &&
        (value.referralRewardedCodes === undefined ||
            (Array.isArray(value.referralRewardedCodes) &&
                value.referralRewardedCodes.every((c) => typeof c === 'string')))
    );
}

export class DailyMissionService {
    constructor({ storage = globalThis.localStorage, now = () => Date.now() } = {}) {
        this.storage = storage;
        this.now = now;
        this.state = this._load();
        this._refresh();
    }

    _load() {
        try {
            const saved = this.storage.getItem(STORAGE_KEYS.DAILY_MISSIONS);
            if (!saved) return freshState(getKstDateKey(this.now()));
            const parsed = JSON.parse(saved);
            if (!isValidState(parsed)) throw new Error('Invalid saved daily mission state');
            return {
                shieldCharges: 0,
                allClaimedShieldGranted: false,
                pendingReferrerCode: null,
                referralRewardedCodes: [],
                ...parsed
            };
        } catch (error) {
            console.error('[DailyMissionService] Failed to load state:', error);
            return freshState(getKstDateKey(this.now()));
        }
    }

    _save() {
        try {
            this.storage.setItem(STORAGE_KEYS.DAILY_MISSIONS, JSON.stringify(this.state));
        } catch (error) {
            console.error('[DailyMissionService] Failed to save state:', error);
        }
    }

    _refresh() {
        const today = getKstDateKey(this.now());
        if (this.state.dateKey !== today) {
            const coins = this.state.coins;
            const shieldCharges = this.state.shieldCharges ?? 0;
            const pendingReferrerCode = this.state.pendingReferrerCode ?? null;
            const referralRewardedCodes = this.state.referralRewardedCodes ?? [];
            this.state = freshState(today);
            this.state.coins = coins;
            this.state.shieldCharges = shieldCharges;
            this.state.pendingReferrerCode = pendingReferrerCode;
            this.state.referralRewardedCodes = referralRewardedCodes;
            this._save();
        }
    }

    /**
     * 한 판 결과로 오늘 미션 진행도를 갱신한다.
     * @returns {{newlyCompleted: string[]}} 이번 판으로 새로 완료된 미션 ID 목록
     */
    recordRun({ elapsedSec = 0, grazeCount = 0, score = 0 } = {}) {
        this._refresh();
        const newlyCompleted = [];

        for (const id of this.state.missionIds) {
            const def = MISSION_DEFINITIONS.get(id);
            const before = this.state.progress[id] ?? 0;
            let after = before;

            switch (def.metric) {
                case 'survive_once':
                    after = Math.max(before, Math.floor(elapsedSec));
                    break;
                case 'score_once':
                    after = Math.max(before, Math.floor(score));
                    break;
                case 'graze_total':
                    after = before + Math.max(0, Math.floor(grazeCount));
                    break;
                case 'plays_total':
                    after = before + 1;
                    break;
                case 'survive_total':
                    after = before + Math.max(0, Math.floor(elapsedSec));
                    break;
            }

            this.state.progress[id] = after;
            if (before < def.target && after >= def.target) newlyCompleted.push(id);
        }

        this._save();
        return { newlyCompleted };
    }

    getTodayMissions() {
        this._refresh();
        return this.state.missionIds.map((id) => {
            const def = MISSION_DEFINITIONS.get(id);
            const progress = Math.min(this.state.progress[id] ?? 0, def.target);
            return {
                id: def.id,
                metric: def.metric,
                target: def.target,
                reward: def.reward,
                progress,
                completed: progress >= def.target,
                claimed: this.state.claimed[id] === true
            };
        });
    }

    /**
     * 완료된 미션 보상을 수령한다. 성공 시 지급 코인, 아니면 0.
     * multiplier 2는 보상형 광고 시청 후 호출용 (mission_double).
     * 오늘 3개 미션 모두 수령하면 실드 충전권 1개를 추가로 지급한다 (하루 1회).
     */
    claimMission(id, multiplier = 1) {
        this._refresh();
        const def = MISSION_DEFINITIONS.get(id);
        if (!def || !this.state.missionIds.includes(id)) return 0;
        if (this.state.claimed[id]) return 0;
        if ((this.state.progress[id] ?? 0) < def.target) return 0;

        const mult = multiplier === 2 ? 2 : 1;
        const reward = def.reward * mult;
        this.state.claimed[id] = true;
        this.state.coins += reward;

        const allClaimed = this.state.missionIds.every((mid) => this.state.claimed[mid]);
        if (allClaimed && !this.state.allClaimedShieldGranted) {
            this.state.allClaimedShieldGranted = true;
            if ((this.state.shieldCharges ?? 0) < MAX_SHIELD_CHARGES) {
                this.state.shieldCharges = (this.state.shieldCharges ?? 0) + 1;
            }
        }

        this._save();
        return reward;
    }

    getCoinBalance() {
        this._refresh();
        return this.state.coins;
    }

    spendCoins(amount) {
        this._refresh();
        if (!Number.isInteger(amount) || amount <= 0) return false;
        if (this.state.coins < amount) return false;
        this.state.coins -= amount;
        this._save();
        return true;
    }

    getBonusAdStatus() {
        this._refresh();
        return {
            reward: BONUS_AD_COIN_REWARD,
            claimsUsed: this.state.bonusAdClaims,
            maxClaims: MAX_DAILY_BONUS_AD_CLAIMS,
            claimsRemaining: MAX_DAILY_BONUS_AD_CLAIMS - this.state.bonusAdClaims
        };
    }

    /** 코인 지급 (시즌 패스/초대 보상 등). 지급액 반환 */
    grantCoins(amount) {
        this._refresh();
        if (!Number.isInteger(amount) || amount <= 0) return 0;
        this.state.coins += amount;
        this._save();
        return amount;
    }

    /** 초대 링크(?ref=CODE)로 진입한 추천인 코드 저장. 이미 보상받은 코드는 무시 */
    setPendingReferrer(code) {
        this._refresh();
        if (typeof code !== 'string' || !/^[a-zA-Z0-9-]{4,64}$/.test(code)) return;
        if ((this.state.referralRewardedCodes ?? []).includes(code)) return;
        this.state.pendingReferrerCode = code;
        this._save();
    }

    /**
     * 대기 중인 추천인 보상을 본인 코드와 비교해 지급한다.
     * 본인 코드와 같으면(자기 초대) 조용히 폐기. 성공 시 보상 정보, 아니면 null.
     */
    claimReferralReward(ownCode) {
        this._refresh();
        const pending = this.state.pendingReferrerCode;
        if (!pending) return null;
        this.state.pendingReferrerCode = null;
        if (pending === ownCode || (this.state.referralRewardedCodes ?? []).includes(pending)) {
            this._save();
            return null;
        }
        this.state.referralRewardedCodes = [...(this.state.referralRewardedCodes ?? []), pending];
        this.state.coins += REFERRAL_REWARD_COINS;
        const shieldChargeGranted =
            (this.state.shieldCharges ?? 0) < MAX_SHIELD_CHARGES
                ? this.grantShieldChargeInternal()
                : false;
        this._save();
        return { coins: REFERRAL_REWARD_COINS, shieldChargeGranted };
    }

    // _save 없이 충전권 적립 (claimReferralReward 내부 일괄 저장용)
    grantShieldChargeInternal() {
        this.state.shieldCharges = (this.state.shieldCharges ?? 0) + 1;
        return true;
    }

    getShieldCharges() {
        this._refresh();
        return this.state.shieldCharges ?? 0;
    }

    /** 실드 충전권 적립. 상한이면 false */
    grantShieldCharge() {
        this._refresh();
        if ((this.state.shieldCharges ?? 0) >= MAX_SHIELD_CHARGES) return false;
        this.state.shieldCharges = (this.state.shieldCharges ?? 0) + 1;
        this._save();
        return true;
    }

    /** 실드 충전권 1개 사용. 없으면 false */
    consumeShieldCharge() {
        this._refresh();
        if ((this.state.shieldCharges ?? 0) < 1) return false;
        this.state.shieldCharges -= 1;
        this._save();
        return true;
    }

    getShieldChargeStatus() {
        this._refresh();
        const charges = this.state.shieldCharges ?? 0;
        return { charges, maxCharges: MAX_SHIELD_CHARGES, isFull: charges >= MAX_SHIELD_CHARGES };
    }

    /** 보상형 광고 시청 완료 후 호출. 오늘 상한을 넘었으면 0 반환 */
    grantBonusAdCoins() {
        this._refresh();
        if (this.state.bonusAdClaims >= MAX_DAILY_BONUS_AD_CLAIMS) return 0;
        this.state.bonusAdClaims += 1;
        this.state.coins += BONUS_AD_COIN_REWARD;
        this._save();
        return BONUS_AD_COIN_REWARD;
    }
}

export const dailyMissionService = new DailyMissionService();
