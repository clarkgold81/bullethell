import { describe, expect, it } from 'vitest';
import {
    COIN_BOOST_DURATION_MS,
    DailyMissionService,
    MAX_SHIELD_CHARGES,
    SHIELD_COIN_COST,
    getKstDateKey,
    getNextKstResetAt,
    getKstResetCountdown,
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

    it('converts timestamps to the 09:00 KST daily date key', () => {
        // UTC 2026-01-15 23:59 = KST 2026-01-16 08:59, still the previous daily period
        expect(getKstDateKey(Date.UTC(2026, 0, 15, 23, 59, 0))).toBe('2026-01-15');
        // UTC 2026-01-16 00:00 = KST 2026-01-16 09:00, starts the new period
        expect(getKstDateKey(Date.UTC(2026, 0, 16, 0, 0, 0))).toBe('2026-01-16');
    });

    it('calculates the next reset at 09:00 KST', () => {
        const beforeReset = Date.UTC(2026, 0, 15, 23, 0, 0);
        const nextReset = Date.UTC(2026, 0, 16, 0, 0, 0);
        expect(getNextKstResetAt(beforeReset)).toBe(nextReset);
        expect(getKstResetCountdown(nextReset - 1000)).toMatchObject({
            totalSeconds: 1,
            hours: 0,
            minutes: 0,
            seconds: 1
        });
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

    it('activates 24h 2x coin boost and doubles mission and granted coins while active', () => {
        let now = DAY1;
        const service = new DailyMissionService({ storage: createStorage(), now: () => now });
        for (let i = 0; i < 5; i++) {
            service.recordRun({ elapsedSec: 300, grazeCount: 500, score: 99999 });
        }

        expect(service.getCoinBoostStatus()).toMatchObject({ active: false, remainingSeconds: 0 });

        const boost = service.activateCoinBoost();
        expect(boost.active).toBe(true);
        expect(boost.remainingSeconds).toBe(COIN_BOOST_DURATION_MS / 1000);

        const [first] = service.getTodayMissions();
        expect(service.claimMission(first.id)).toBe(first.reward * 2);
        expect(service.grantCoins(50)).toBe(100);

        // 24시간 경과 후에는 버프 만료 → 1배 지급
        now += COIN_BOOST_DURATION_MS + 1;
        expect(service.getCoinBoostStatus().active).toBe(false);
        expect(service.grantCoins(50)).toBe(50);
    });

    it('rolls over missions at 09:00 KST while preserving coins and active 2x boost', () => {
        const storage = createStorage();
        let now = DAY1;
        const service = new DailyMissionService({ storage, now: () => now });
        service.activateCoinBoost();
        service.grantCoins(30);
        service.recordRun({ elapsedSec: 60, grazeCount: 5, score: 100 });

        // 다음 날 09:00 KST가 지나 일일 기준이 바뀐 시점
        now = DAY1 + 21 * 60 * 60 * 1000;
        const nextDay = service.getTodayMissions();
        expect(nextDay.every((m) => m.progress === 0 && !m.claimed)).toBe(true);
        expect(service.getCoinBalance()).toBe(60); // 2x boost 활성 상태로 지급됨
        expect(service.getCoinBoostStatus().active).toBe(true);

        const restored = new DailyMissionService({ storage, now: () => now });
        expect(restored.getCoinBalance()).toBe(60);
        expect(restored.getCoinBoostStatus().active).toBe(true);
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.DAILY_MISSIONS)).dateKey).toBe(
            getKstDateKey(DAY2)
        );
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

    it('falls back to a fresh state when saved data is corrupted', () => {
        const storage = createStorage();
        storage.setItem(STORAGE_KEYS.DAILY_MISSIONS, '{"coins":-5}');
        const service = new DailyMissionService({ storage, now: () => DAY1 });
        expect(service.getCoinBalance()).toBe(0);
        expect(service.getTodayMissions()).toHaveLength(3);
    });
});
