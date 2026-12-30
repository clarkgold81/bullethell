import STORAGE_KEYS from '../utils/StorageKeys.js';

/**
 * DailyMissionService.js
 *
 * 데일리 미션 + 코인 지갑을 로컬 저장소(SSoT)로 관리한다.
 * 미션 3개는 날짜(KST) 시드로 결정적으로 선정되어 모든 유저가 같은 미션을 받는다.
 * 코인은 랭킹 스코어와 연동되지 않는 재미용 화폐다.
 */

export const SHIELD_COIN_COST = 100;
export const COIN_BOOST_DURATION_MS = 24 * 60 * 60 * 1000;
export const MAX_SHIELD_CHARGES = 3;
export const DAILY_RESET_HOUR_KST = 9;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const MISSION_POOL = [
    { id: 'survive_once_30', metric: 'survive_once', target: 30, reward: 30 },
    { id: 'survive_once_45', metric: 'survive_once', target: 45, reward: 50 },
    { id: 'survive_once_60', metric: 'survive_once', target: 60, reward: 80 },
    { id: 'graze_total_20', metric: 'graze_total', target: 20, reward: 30 },
    { id: 'graze_total_50', metric: 'graze_total', target: 50, reward: 50 },
    { id: 'plays_total_3', metric: 'plays_total', target: 3, reward: 30 },
    { id: 'plays_total_5', metric: 'plays_total', target: 5, reward: 50 },
    // 점수 배율 변경(초당 100점 → 10점)에 맞춰 목표를 300점(약 30초)으로 조정. 진행 상태 보존을 위해 id는 유지.
    { id: 'score_once_3000', metric: 'score_once', target: 300, reward: 50 },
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

/** 09:00 KST를 기준으로 한 일일 날짜 키를 반환한다. */
export function getKstDateKey(nowMs = Date.now()) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date(nowMs - DAILY_RESET_HOUR_KST * 60 * 60 * 1000));
}

/** 다음 09:00 KST 리셋 시각을 반환한다. */
export function getNextKstResetAt(nowMs = Date.now()) {
    const [year, month, day] = getKstDateKey(nowMs).split('-').map(Number);
    // 일일 날짜 키의 다음 날 00:00 UTC = 다음 날 09:00 KST
    return Date.UTC(year, month - 1, day) + MS_PER_DAY;
}

export function getKstResetCountdown(nowMs = Date.now()) {
    const totalSeconds = Math.max(0, Math.ceil((getNextKstResetAt(nowMs) - nowMs) / 1000));
    return {
        totalSeconds,
        hours: Math.floor(totalSeconds / 3600),
        minutes: Math.floor((totalSeconds % 3600) / 60),
        seconds: totalSeconds % 60
    };
}

function freshState(dateKey) {
    return {
        dateKey,
        missionIds: selectDailyMissionIds(dateKey),
        progress: {},
        claimed: {},
        coins: 0,
        coinBoostExpiresAt: null,
        shieldCharges: 0,
        allClaimedShieldGranted: false,
        dailyFreeShieldClaimed: false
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
        (value.coinBoostExpiresAt === undefined ||
            value.coinBoostExpiresAt === null ||
            (Number.isFinite(value.coinBoostExpiresAt) && value.coinBoostExpiresAt >= 0)) &&
        (value.shieldCharges === undefined ||
            (Number.isInteger(value.shieldCharges) &&
                value.shieldCharges >= 0 &&
                value.shieldCharges <= MAX_SHIELD_CHARGES))
    );
}

export class DailyMissionService {
    constructor({ storage = globalThis.localStorage, now = () => Date.now() } = {}) {
        this.storage = storage;
        this.now = now;
        this.state = this._load();
        this._coinDeltaHandler = null;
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
            const coinBoostExpiresAt = this.state.coinBoostExpiresAt ?? null;
            this.state = freshState(today);
            this.state.coins = coins;
            this.state.shieldCharges = shieldCharges;
            this.state.coinBoostExpiresAt = coinBoostExpiresAt;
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
     * 24시간 코인 2배 버프가 활성 중이면 보상이 2배로 지급된다.
     * 오늘 3개 미션 모두 수령하면 실드 충전권 1개를 추가로 지급한다 (하루 1회).
     */
    claimMission(id) {
        this._refresh();
        const def = MISSION_DEFINITIONS.get(id);
        if (!def || !this.state.missionIds.includes(id)) return 0;
        if (this.state.claimed[id]) return 0;
        if ((this.state.progress[id] ?? 0) < def.target) return 0;

        const mult = this.isCoinBoostActive() ? 2 : 1;
        const reward = def.reward * mult;
        this.state.claimed[id] = true;
        this.state.coins += reward;
        this._emitCoinDelta(reward);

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

    /** 코인 변동 시 서버 지갑에 반영할 핸들러 등록 (로그인 후 AuthService가 연결) */
    setCoinDeltaHandler(handler) {
        this._coinDeltaHandler = handler;
    }

    _emitCoinDelta(delta) {
        if (this._coinDeltaHandler && delta !== 0) {
            try { this._coinDeltaHandler(delta); } catch (e) { console.warn('[DailyMissionService] 코인 서버 반영 실패:', e); }
        }
    }

    /** 서버 지갑 잔액으로 로컬 잔액을 맞춘다 (서버가 기준) */
    setServerCoinBalance(balance) {
        if (!Number.isInteger(balance) || balance < 0) return;
        this._refresh();
        this.state.coins = balance;
        this._save();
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
        this._emitCoinDelta(-amount);
        return true;
    }

    isCoinBoostActive() {
        const expiresAt = this.state.coinBoostExpiresAt;
        return typeof expiresAt === 'number' && expiresAt > this.now();
    }

    getCoinBoostStatus() {
        this._refresh();
        const active = this.isCoinBoostActive();
        const remainingSeconds = active
            ? Math.max(0, Math.ceil((this.state.coinBoostExpiresAt - this.now()) / 1000))
            : 0;
        return {
            active,
            expiresAt: active ? this.state.coinBoostExpiresAt : null,
            remainingSeconds
        };
    }

    /** 광고 시청 완료 후 24시간 코인 2배 버프 활성화 */
    activateCoinBoost() {
        this._refresh();
        this.state.coinBoostExpiresAt = this.now() + COIN_BOOST_DURATION_MS;
        this._save();
        return this.getCoinBoostStatus();
    }

    /** 코인 지급 (시즌 패스/일간 랭킹 보상 등). 2배 버프 활성 시 2배 지급. 지급액 반환 */
    grantCoins(amount) {
        this._refresh();
        if (!Number.isInteger(amount) || amount <= 0) return 0;
        const mult = this.isCoinBoostActive() ? 2 : 1;
        const finalAmount = amount * mult;
        this.state.coins += finalAmount;
        this._save();
        this._emitCoinDelta(finalAmount);
        return finalAmount;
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

    /** 오늘 무료 실드를 아직 사용하지 않았는지 확인한다. */
    isDailyFreeShieldAvailable() {
        this._refresh();
        return this.state.dailyFreeShieldClaimed !== true;
    }

    /** 오늘 무료 실드 1개를 사용한다. */
    claimDailyFreeShield() {
        this._refresh();
        if (this.state.dailyFreeShieldClaimed === true) return false;
        this.state.dailyFreeShieldClaimed = true;
        this._save();
        return true;
    }

    /** 장착만 하고 게임을 시작하지 않은 실드를 해제하면 무료 사용권을 되돌린다. */
    releaseDailyFreeShield() {
        this._refresh();
        if (this.state.dailyFreeShieldClaimed !== true) return false;
        this.state.dailyFreeShieldClaimed = false;
        this._save();
        return true;
    }
}

export const dailyMissionService = new DailyMissionService();
