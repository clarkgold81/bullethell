/**
 * ShieldManager.js
 * 실드 아이템 관련 로직을 관리하는 클래스
 */
import authService from '../services/AuthService.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import AnalyticsService from '../services/AnalyticsService.js';
import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';
import { SoundKeys } from '../config/Constants.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';
import { delay } from '../utils/AsyncUtils.js';
import { BaseManager } from '../core/BaseManager.js';
import { debugLogger } from '../utils/DebugLogger.js';
import STORAGE_KEYS from '../utils/StorageKeys.js';

export default class ShieldManager extends BaseManager {
    constructor(game) {
        super('ShieldManager');
        this.game = game;

        // 실드 상태 초기화 (서버에서 로드 예정)
        this.count = 0;
        this.isSelected = false;
        this.isActive = false;
        this.lastAdShieldTime = null;

        // [Sync] 프로필 업데이트(서버 동기화) 시 실드 개수 실시간 반영
        eventBus.on(EVENTS.USER.PROFILE_UPDATED, (profile) => {
            if (profile && typeof profile.shield_count === 'number') {
                this.logger.log(
                    '[ShieldManager] Syncing from PROFILE_UPDATED event:',
                    profile.shield_count
                );
                this.syncFromCount(profile.shield_count);
            }
        });
    }

    /**
     * 저장소에서 실드 상태 로드 (로컬 SSoT)
     */
    async loadFromStorage() {
        const { persistenceService } = await import('../services/PersistenceService.js');
        const stats = persistenceService.getUserStats();
        this.count = stats.shieldCount;

        // [Analytics] 보유량 설정
        AnalyticsService.setTotalShields(this.count);

        this.updateUI();
        this.logger.log('[ShieldManager] Shield count loaded from persistence:', this.count);
    }

    /**
     * 다음 충전 가능 시간까지 남은 시간을 포맷팅하여 반환 (0, 6, 12, 18시 기준)
     */
    getCooldownRemainingText() {
        const now = new Date();
        // KST 기준 시간 계산
        const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);
        const currentHour = kstNow.getUTCHours();

        // 다음 윈도우 시간 (0, 6, 12, 18)
        const nextResetHour = (Math.floor(currentHour / 6) + 1) * 6;

        const nextReset = new Date(kstNow);
        nextReset.setUTCHours(nextResetHour, 0, 0, 0);

        const diffMs = nextReset.getTime() - kstNow.getTime();
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        const diffSecs = Math.floor((diffMs % (1000 * 60)) / 1000);

        const h = diffHours.toString().padStart(2, '0');
        const m = diffMins.toString().padStart(2, '0');
        const s = diffSecs.toString().padStart(2, '0');

        return `${h}:${m}:${s}`;
    }

    /**
     * 실드 개수 저장 (제거됨 - 서버 동기화만 사용)
     */
    saveToLocalOnly() {
        // localStorage 캐시 제거됨
        // 서버 동기화는 각 메서드에서 개별적으로 처리
    }

    /**
     * 서버 데이터로 강제 동기화
     */
    syncFromCount(count) {
        this.count = count;
        this.updateUI();
    }

    /**
     * 실드 UI(개수 표시)를 갱신합니다.
     */
    updateUI() {
        eventBus.emit(EVENTS.ASSETS.SHIELD_COUNT_CHANGED, {
            count: this.count,
            isSelected: this.isSelected,
            isCooldown: this.isCooldownActive(),
            cooldownRemaining: this.getCooldownRemainingText()
        });
        AnalyticsService.setTotalShields(this.count);
    }

    /**
     * 현재 광고 실드 쿨타임이 활성 상태인지 확인
     */
    isCooldownActive() {
        if (!this.lastAdShieldTime) return false;

        const now = new Date();
        const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);
        const kstLast = new Date(this.lastAdShieldTime.getTime() + 9 * 60 * 60 * 1000);

        const nowWindow = Math.floor(kstNow.getUTCHours() / 6);
        const lastWindow = Math.floor(kstLast.getUTCHours() / 6);
        const isSameDay =
            kstNow.getUTCFullYear() === kstLast.getUTCFullYear() &&
            kstNow.getUTCMonth() === kstLast.getUTCMonth() &&
            kstNow.getUTCDate() === kstLast.getUTCDate();

        return isSameDay && nowWindow === lastWindow;
    }

    // [Refactor] showOfferModal moved to GameUIController

    /**
     * 광고 시청 후 실드 지급 처리 (로컬 SSoT)
     */
    async processAdReward() {
        this.logger.log('[ShieldManager] Adding shield from ad locally');
        const { persistenceService } = await import('../services/PersistenceService.js');
        persistenceService.addShields(1);
        this.count = persistenceService.getItem(STORAGE_KEYS.SHIELD_COUNT, 0);
        this.updateUI();

        // 서버에는 분석용 로그만 전송 (성공 여부 상관 없음)
        const userId = authService.getUserId();
        if (userId) {
            await supabaseManager.claimAdShield(userId).catch(() => {});
        }
    }

    /**
     * 일일 보상 수령 (로컬 SSoT)
     */
    async claimDailyReward() {
        this.logger.log('[ShieldManager] Claiming daily reward locally');

        // 서버에는 분석용 로그 및 실제 보상 기록 전송
        const userId = authService.getUserId();
        if (userId) {
            const result = await supabaseManager.claimDailyReward(userId);
            if (result && result.success === false) {
                // 이미 받았거나 서버 에러인 경우
                return {
                    success: false,
                    isAlreadyClaimed: result.isAlreadyClaimed,
                    error: result.error
                };
            }
        }

        const { persistenceService } = await import('../services/PersistenceService.js');
        persistenceService.addShields(1);
        this.count = persistenceService.getItem(STORAGE_KEYS.SHIELD_COUNT, 0);
        this.updateUI();

        return { success: true, shieldCount: this.count };
    }

    /**
     * 랭크 보상 수령 (로컬 SSoT)
     * @returns {Promise<{success: boolean, rewardCount: number}>}
     */
    async claimRankReward() {
        const userId = authService.getUserId();
        if (!userId) return { success: false, rewardCount: 0 };

        try {
            // 서버에서 보상 정보 가져오기
            const result = await supabaseManager.claimRankReward(userId);
            if (result && result.rewardCount > 0) {
                const { persistenceService } = await import('../services/PersistenceService.js');
                persistenceService.addShields(result.rewardCount);
                this.count = persistenceService.getItem(STORAGE_KEYS.SHIELD_COUNT, 0);
                this.updateUI();
                return { success: true, rewardCount: result.rewardCount };
            }
            return { success: false, rewardCount: 0 };
        } catch (e) {
            this.logger.error('Rank reward claim failed:', e);
            return { success: false, rewardCount: 0 };
        }
    }

    /**
     * 실드 토글 (선택/해제)
     */
    toggle() {
        return this.setSelected(!this.isSelected);
    }

    /**
     * 실드 선택 상태 설정
     * @param {boolean} isSelected
     * @param {boolean} playSound 사운드 재생 여부 (기본 true)
     */
    setSelected(isSelected, playSound = true) {
        // [Add] 실드가 0개이면 선택할 수 없음
        if (isSelected && this.count <= 0) {
            this.isSelected = false;
            eventBus.emit(EVENTS.ASSETS.SHIELD_SELECTION_CHANGED, false);
            return false;
        }

        const wasSelected = this.isSelected;
        this.isSelected = isSelected;

        if (this.game.player) {
            this.game.player.isShieldActive = this.isSelected;
        }

        // 선택 시 사운드 재생 (상태가 변경되었고 선택된 경우에만)
        if (playSound && isSelected && !wasSelected) {
            this.game.soundManager.playSFX(SoundKeys.SHIELD_EQUIP);
        }

        // 선택 상태 변경 이벤트 발행
        eventBus.emit(EVENTS.ASSETS.SHIELD_SELECTION_CHANGED, this.isSelected);

        return this.isSelected;
    }

    /**
     * 실드 사용 (로컬 SSoT)
     */
    async useIfSelected() {
        if (this.isSelected && this.count > 0) {
            const { persistenceService } = await import('../services/PersistenceService.js');
            persistenceService.addShields(-1);
            this.count = persistenceService.getItem(STORAGE_KEYS.SHIELD_COUNT, 0);

            this.isSelected = false;
            this.isActive = true;
            this.updateUI();

            // 서버 보고
            const userId = authService.getUserId();
            if (userId) {
                await supabaseManager.useShield(userId).catch(() => {});
            }
            return true;
        }
        this.isActive = false;
        return false;
    }

    /**
     * 실드 선택 해제
     */
    deselect() {
        this.setSelected(false);
    }

    /**
     * 실드가 있으면 자동 선택
     */
    autoSelectIfAvailable() {
        if (this.count > 0) {
            this.isSelected = true;
            this.updateUI();
        }
    }

    /**
     * 실드 추가 지급 (로컬 UI 업데이트용)
     */
    addShields(amount) {
        if (amount <= 0) return; // [Add] 0 이하는 무시

        this.count += amount;
        this.updateUI();
    }
}
