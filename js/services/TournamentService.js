import STORAGE_KEYS from '../utils/StorageKeys.js';
import { getKstDateKey } from './DailyMissionService.js';

/**
 * TournamentService.js
 *
 * 주간 토너먼트: 주차(KST 월요일 시작)마다 고정 테마가 돌아가며,
 * 모든 유저가 같은 탄막 조건에서 경쟁한다.
 * 공정성 원칙: 실드 사용 불가 (장착 중이면 토너먼트에서 보류), 부활 없음.
 * 최고 기록은 로컬에 주차별로 저장하고, 제출 메타데이터로 서버 제출 시 구분한다.
 */

export const TOURNAMENT_THEMES = [
    {
        id: 'homing_storm',
        intervalMult: 0.9,
        speedMult: 1.05,
        biasType: 'homing',
        biasFromSec: 15,
        biasChance: 0.4
    },
    {
        id: 'whiteout',
        intervalMult: 0.75,
        speedMult: 0.9,
        biasType: 'white',
        biasFromSec: 10,
        biasChance: 0.4
    },
    {
        id: 'danger_rush',
        intervalMult: 0.8,
        speedMult: 1.25,
        biasType: 'danger',
        biasFromSec: 10,
        biasChance: 0.45
    },
    {
        id: 'blink_fever',
        intervalMult: 0.85,
        speedMult: 1.1,
        biasType: 'blink',
        biasFromSec: 15,
        biasChance: 0.35
    }
];

/** KST 날짜 키(YYYY-MM-DD)로부터 그 주 월요일 날짜 키를 구한다 */
export function getWeekKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    const dow = date.getUTCDay(); // 0=일 ... 6=토
    const diffToMonday = (dow + 6) % 7;
    date.setUTCDate(date.getUTCDate() - diffToMonday);
    return date.toISOString().slice(0, 10);
}

function themeForWeekKey(weekKey) {
    const [y, m, d] = weekKey.split('-').map(Number);
    const mondayMs = Date.UTC(y, m - 1, d);
    const weekIndex = Math.floor(mondayMs / (7 * 24 * 60 * 60 * 1000));
    const theme = TOURNAMENT_THEMES[((weekIndex % TOURNAMENT_THEMES.length) + TOURNAMENT_THEMES.length) % TOURNAMENT_THEMES.length];
    return { weekKey, ...theme, nameKey: `tournament_theme_${theme.id}` };
}

export class TournamentService {
    constructor({ storage = globalThis.localStorage, now = () => Date.now() } = {}) {
        this.storage = storage;
        this.now = now;
        this.state = this._load();
    }

    _load() {
        try {
            const saved = this.storage.getItem(STORAGE_KEYS.TOURNAMENT);
            if (!saved) return { weekKey: null, bestScore: 0, bestElapsed: 0 };
            const parsed = JSON.parse(saved);
            if (
                parsed === null ||
                typeof parsed !== 'object' ||
                (parsed.weekKey !== null && typeof parsed.weekKey !== 'string') ||
                !Number.isFinite(parsed.bestScore) ||
                parsed.bestScore < 0
            ) {
                throw new Error('Invalid tournament state');
            }
            return { weekKey: parsed.weekKey ?? null, bestScore: parsed.bestScore, bestElapsed: Number.isFinite(parsed.bestElapsed) ? parsed.bestElapsed : 0 };
        } catch (error) {
            console.error('[TournamentService] Failed to load state:', error);
            return { weekKey: null, bestScore: 0, bestElapsed: 0 };
        }
    }

    _save() {
        try {
            this.storage.setItem(STORAGE_KEYS.TOURNAMENT, JSON.stringify(this.state));
        } catch (error) {
            console.error('[TournamentService] Failed to save state:', error);
        }
    }

    getCurrentTheme() {
        return themeForWeekKey(getWeekKey(getKstDateKey(this.now())));
    }

    /** 이번 주 최고 기록. 주차가 바뀌면 0으로 리셋 */
    getWeeklyBest() {
        const current = this.getCurrentTheme();
        if (this.state.weekKey !== current.weekKey) {
            return { weekKey: current.weekKey, bestScore: 0, bestElapsed: 0, themeId: current.id };
        }
        return {
            weekKey: current.weekKey,
            bestScore: this.state.bestScore,
            bestElapsed: this.state.bestElapsed,
            themeId: current.id
        };
    }

    /** 토너먼트 판 결과 기록. 갱신됐으면 true */
    recordBest(score, elapsedSec = 0) {
        const current = this.getCurrentTheme();
        const prevBest = this.state.weekKey === current.weekKey ? this.state.bestScore : 0;
        const finalScore = Math.max(0, Math.floor(score) || 0);
        this.state = {
            weekKey: current.weekKey,
            bestScore: Math.max(prevBest, finalScore),
            bestElapsed: finalScore > prevBest ? elapsedSec : (this.state.weekKey === current.weekKey ? this.state.bestElapsed : 0)
        };
        this._save();
        return finalScore > prevBest;
    }
}

export const tournamentService = new TournamentService();
