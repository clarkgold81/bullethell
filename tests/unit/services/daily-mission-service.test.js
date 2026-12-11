import { describe, expect, it } from 'vitest';
import {
    BONUS_AD_COIN_REWARD,
    DailyMissionService,
    MAX_DAILY_BONUS_AD_CLAIMS,
    MAX_SHIELD_CHARGES,
    SHIELD_COIN_COST,
    getKstDateKey,
    selectDailyMissionIds
} from '../../../js/services/DailyMissionService.js';
import STORAGE_KEYS from '../../../js/utils/StorageKeys.js';

function createStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value))
    };
}

// 2026-01-15 12:00 KST를 고정 기준 시각으로 사용
const DAY1 = Date.UTC(2026, 0, 15, 3, 0, 0);
const DAY2 = DAY1 + 24 * 60 * 60 * 1000;

describe('DailyMissionService', () => {
    it('selects the same 3 missions for the same date and different ones across dates', () => {
        const a = selectDailyMissionIds('2026-01-15');
        const b = selectDailyMissionIds('2026-01-15');
        expect(a).toEqual(b);
        expect(a).toHaveLength(3);
        expect(new Set(a).size).toBe(3);
        expect(selectDailyMissionIds('2026-01-16')).not.toEqual(a);
    });

    it('converts timestamps to KST date keys', () => {
        // UTC 2026-01-15 16:00 = KST 2026-01-16 01:00
        expect(getKstDateKey(Date.UTC(2026, 0, 15, 16, 0, 0))).toBe('2026-01-16');
        expect(getKstDateKey(Date.UTC(2026, 0, 15, 14, 0, 0))).toBe('2026-01-15');
    });

    it('records run progress per metric and reports newly completed missions once', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });
        const missions = service.getTodayMissions();
        expect(missions).toHaveLength(3);

        const first = service.recordRun({ elapsedSec: 120, grazeCount: 10, score: 5000 });
        const updated = service.getTodayMissions();
        for (const mission of updated) {
            if (mission.metric === 'plays_total') expect(mission.progress).toBe(1);
            if (mission.metric === 'graze_total') expect(mission.progress).toBe(10);
            if (mission.metric === 'survive_total') expect(mission.progress).toBe(120);
            if (mission.metric === 'survive_once') expect(mission.progress).toBe(120);
            if (mission.metric === 'score_once') expect(mission.progress).toBe(5000);
        }

        // 같은 판을 다시 기록해도 이미 완료된 미션으로 재보고되지 않는다
        const second = service.recordRun({ elapsedSec: 0, grazeCount: 0, score: 0 });
        for (const id of second.newlyCompleted) {
            expect(first.newlyCompleted).toContain(id);
        }
        const plays = service
            .getTodayMissions()
            .find((m) => m.metric === 'plays_total');
        if (plays) expect(plays.progress).toBe(2);
    });

    it('claims rewards only for completed unclaimed missions and pays coins once', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });
        const [first] = service.getTodayMissions();

        expect(service.claimMission(first.id)).toBe(0); // 아직 완료 전

        // plays_total 미션까지 완료되도록 5판을 기록한다
        for (let i = 0; i < 5; i++) {
            service.recordRun({ elapsedSec: 300, grazeCount: 500, score: 99999 });
        }
        const reward = service.claimMission(first.id);
        expect(reward).toBe(first.reward);
        expect(service.getCoinBalance()).toBe(first.reward);
        expect(service.claimMission(first.id)).toBe(0); // 중복 수령 불가
        expect(service.claimMission('unknown_mission')).toBe(0);
    });

    it('spends coins only when the balance covers the amount', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });
        for (let i = 0; i < 5; i++) {
            service.recordRun({ elapsedSec: 300, grazeCount: 500, score: 99999 });
        }
        for (const mission of service.getTodayMissions()) service.claimMission(mission.id);

        const balance = service.getCoinBalance();
        expect(balance).toBeGreaterThan(0);
        expect(service.spendCoins(balance + 1)).toBe(false);
        expect(service.spendCoins(SHIELD_COIN_COST)).toBe(balance >= SHIELD_COIN_COST);
        expect(service.spendCoins(0)).toBe(false);
        expect(service.spendCoins(-10)).toBe(false);
    });

    it('grants bonus ad coins up to the daily cap', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });

        for (let i = 0; i < MAX_DAILY_BONUS_AD_CLAIMS; i++) {
            expect(service.grantBonusAdCoins()).toBe(BONUS_AD_COIN_REWARD);
        }
        expect(service.grantBonusAdCoins()).toBe(0);
        expect(service.getCoinBalance()).toBe(
            BONUS_AD_COIN_REWARD * MAX_DAILY_BONUS_AD_CLAIMS
        );
        expect(service.getBonusAdStatus().claimsRemaining).toBe(0);
    });

    it('rolls over missions at KST midnight but keeps the coin balance', () => {
        const storage = createStorage();
        let now = DAY1;
        const service = new DailyMissionService({ storage, now: () => now });
        service.grantBonusAdCoins();
        service.recordRun({ elapsedSec: 60, grazeCount: 5, score: 100 });

        now = DAY2;
        const nextDay = service.getTodayMissions();
        expect(nextDay.every((m) => m.progress === 0 && !m.claimed)).toBe(true);
        expect(service.getCoinBalance()).toBe(BONUS_AD_COIN_REWARD);
        expect(service.getBonusAdStatus().claimsRemaining).toBe(MAX_DAILY_BONUS_AD_CLAIMS);

        const restored = new DailyMissionService({ storage, now: () => now });
        expect(restored.getCoinBalance()).toBe(BONUS_AD_COIN_REWARD);
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.DAILY_MISSIONS)).dateKey).toBe(
            getKstDateKey(DAY2)
        );
    });

    it('doubles claim reward with multiplier 2 and validates the multiplier', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });
        for (let i = 0; i < 5; i++) {
            service.recordRun({ elapsedSec: 300, grazeCount: 500, score: 99999 });
        }
        const [first] = service.getTodayMissions();
        expect(service.claimMission(first.id, 2)).toBe(first.reward * 2);
        expect(service.claimMission(first.id, 2)).toBe(0);

        const [second] = service.getTodayMissions().filter((m) => !m.claimed);
        expect(service.claimMission(second.id, 3)).toBe(second.reward); // 2가 아니면 1배로 정규화
    });

    it('grants one shield charge when all daily missions are claimed', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });
        for (let i = 0; i < 5; i++) {
            service.recordRun({ elapsedSec: 300, grazeCount: 500, score: 99999 });
        }
        const missions = service.getTodayMissions();
        service.claimMission(missions[0].id);
        service.claimMission(missions[1].id);
        expect(service.getShieldCharges()).toBe(0);
        service.claimMission(missions[2].id);
        expect(service.getShieldCharges()).toBe(1);
    });

    it('stores shield charges up to the cap and consumes them', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });
        for (let i = 0; i < MAX_SHIELD_CHARGES; i++) {
            expect(service.grantShieldCharge()).toBe(true);
        }
        expect(service.grantShieldCharge()).toBe(false);
        expect(service.getShieldChargeStatus()).toEqual({
            charges: MAX_SHIELD_CHARGES,
            maxCharges: MAX_SHIELD_CHARGES,
            isFull: true
        });
        expect(service.consumeShieldCharge()).toBe(true);
        expect(service.getShieldCharges()).toBe(MAX_SHIELD_CHARGES - 1);
    });

    it('keeps shield charges across KST midnight and tolerates legacy saves', () => {
        const storage = createStorage();
        let now = DAY1;
        const service = new DailyMissionService({ storage, now: () => now });
        service.grantShieldCharge();
        service.grantShieldCharge();
        now = DAY2;
        expect(service.getShieldCharges()).toBe(2);
        expect(service.getTodayMissions()).toHaveLength(3);

        // Phase 1 저장 데이터(실드 필드 없음)도 그대로 복원된다
        const legacy = createStorage();
        const raw = JSON.parse(storage.getItem(STORAGE_KEYS.DAILY_MISSIONS));
        delete raw.shieldCharges;
        delete raw.allClaimedShieldGranted;
        legacy.setItem(STORAGE_KEYS.DAILY_MISSIONS, JSON.stringify(raw));
        const restored = new DailyMissionService({ storage: legacy, now: () => DAY2 });
        expect(restored.getShieldCharges()).toBe(0);
    });

    it('grants coins directly and validates the amount', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });
        expect(service.grantCoins(50)).toBe(50);
        expect(service.grantCoins(0)).toBe(0);
        expect(service.grantCoins(-10)).toBe(0);
        expect(service.getCoinBalance()).toBe(50);
    });

    it('pays the referral reward once per referrer and rejects self-referral', () => {
        const service = new DailyMissionService({ storage: createStorage(), now: () => DAY1 });

        // 잘못된 형식의 코드는 무시된다
        service.setPendingReferrer('!!');
        expect(service.claimReferralReward('mycode01')).toBeNull();

        // 자기 초대 코드는 보상을 주지 않는다
        service.setPendingReferrer('mycode01');
        expect(service.claimReferralReward('mycode01')).toBeNull();
        expect(service.getCoinBalance()).toBe(0);

        // 정상 추천인: 코인 + 실드 충전권 1회 지급
        service.setPendingReferrer('friend99');
        const reward = service.claimReferralReward('mycode01');
        expect(reward.coins).toBe(100);
        expect(reward.shieldChargeGranted).toBe(true);
        expect(service.getCoinBalance()).toBe(100);
        expect(service.getShieldCharges()).toBe(1);

        // 같은 추천인으로 재지급 불가
        service.setPendingReferrer('friend99');
        expect(service.claimReferralReward('mycode01')).toBeNull();
        expect(service.getCoinBalance()).toBe(100);
    });

    it('falls back to a fresh state when saved data is corrupted', () => {
        const storage = createStorage();
        storage.setItem(STORAGE_KEYS.DAILY_MISSIONS, '{"coins":-5}');
        const service = new DailyMissionService({ storage, now: () => DAY1 });
        expect(service.getCoinBalance()).toBe(0);
        expect(service.getTodayMissions()).toHaveLength(3);
    });
});
