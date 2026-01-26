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

export default class ShieldManager extends BaseManager {
    constructor(game) {
        super('ShieldManager');
        this.game = game;

        // 실드 상태 초기화 (서버에서 로드 예정)
        this.count = 0;
        this.isSelected = false;
        this.isActive = false;
    }

    /**
     * 서버에서 실드 개수 로드
     */
    async loadFromStorage() {
        // 로그인 상태면 서버에서 로드
        if (authService.isLoggedIn && authService.user) {
            try {
                const profile = await supabaseManager.getUserProfile(authService.user.id);
                if (profile) {
                    this.count = profile.shield_count || 0;
                    this.lastAdShieldTime = profile.last_ad_shield_time
                        ? new Date(profile.last_ad_shield_time)
                        : null;

                    // [Analytics] 초기 로드 시 실드 보유량 설정
                    AnalyticsService.setTotalShields(this.count);

                    this.updateUI();
                    return;
                }
            } catch (error) {
                this.logger.error('Shield load from Supabase failed:', error);
                // 실드 로드 실패 시 0으로 유지
            }
        }

        // 비로그인 상태 또는 로드 실패 시 0으로 시작
        this.count = 0;
        this.logger.log('Shield count initialized to 0 (guest or load failed)');

        // [Analytics] 로컬 로드 시에도 설정
        AnalyticsService.setTotalShields(this.count);

        this.updateUI();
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
     * 광고 시청 후 실드 지급 처리 (데이터 로직)
     * @param {string|null} userId
     */
    async processAdReward(userId) {
        if (userId) {
            this.logger.log('[ShieldManager] Claiming shield from server...');
            try {
                const res = await supabaseManager.claimAdShield(userId);
                this.logger.log(`[ShieldManager] Server response:`, res);

                if (res.success) {
                    if (res.shieldCount !== undefined) {
                        this.syncFromCount(res.shieldCount);
                    }
                    if (res.lastUpdateTime) {
                        this.lastAdShieldTime = new Date(res.lastUpdateTime);
                    }
                } else if (res.error === 'COOLDOWN_ACTIVE') {
                    // 쿨타임 에러는 UI 컨트롤러에서 처리 (여기선 로그만)
                    this.logger.warn('[ShieldManager] Server reported cooldown active');
                }
            } catch (e) {
                this.logger.error('[ShieldManager] Server claim failed', e);
            }
        } else {
            // 비로그인 상태: 로컬에서만 증가
            this.logger.log('[ShieldManager] Guest mode - adding shield locally');
            this.count++;
            this.saveToLocalOnly();
            this.updateUI();
        }
    }

    /**
     * 일일 보상 수령 (DailyRewardPopup -> ShieldManager 이관)
     * @param {boolean} forceLocal 서버 호출 없이 로컬 처리 강제 여부 (테스트/게스트용)
     * @returns {Promise<{success: boolean, shieldCount?: number, error?: any}>}
     */
    async claimDailyReward(forceLocal = false) {
        if (CONFIG.testNewUserMode) {
            console.log(
                '[ShieldManager] Test mode: Skipping daily reward server logic, adding shield locally.'
            );
            this.count++;
            this.updateUI();
            return { success: true, shieldCount: this.count };
        }

        if (forceLocal) {
            this.count++;
            this.updateUI();
            return { success: true, shieldCount: this.count };
        }

        const userId = authService.getUserId();
        if (!userId) {
            // 비로그인 상태: 로컬에서만 증가
            this.count++;
            this.updateUI();
            return { success: true, shieldCount: this.count };
        }

        try {
            // 서버에 요청
            const res = await supabaseManager.claimDailyReward(userId);

            if (res.success && res.shieldCount !== undefined) {
                this.syncFromCount(res.shieldCount);
                return { success: true, shieldCount: res.shieldCount };
            } else {
                return { success: false, error: 'Server returned failure' };
            }
        } catch (error) {
            this.logger.error('Daily reward claim failed:', error);
            return { success: false, error: error };
        }
    }

    /**
     * 랭크 보상 수령 (RankRewardPopup -> ShieldManager 이관)
     * @returns {Promise<{success: boolean, rewardCount: number}>}
     */
    async claimRankReward() {
        const userId = authService.getUserId();
        if (!userId) return { success: false, rewardCount: 0 };

        try {
            const result = await supabaseManager.claimRankReward(userId);
            if (result && result.rewardCount > 0) {
                // 동기화
                const currentCount = await supabaseManager.getShieldCount(userId);
                if (currentCount !== null) {
                    this.syncFromCount(currentCount);
                } else {
                    // Fallback
                    this.addShields(result.rewardCount);
                }
                return { success: true, rewardCount: result.rewardCount };
            }
            return { success: false, rewardCount: 0 };
        } catch (e) {
            this.logger.error('Rank reward claim failed:', e);
            throw e;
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
     * 실드 사용 (게임 시작 시)
     * @returns 실드가 활성화되었는지 여부
     */
    useIfSelected() {
        if (this.isSelected && this.count > 0) {
            this.count--;
            this.isSelected = false; // 소모했으므로 선택 해제
            this.isActive = true;
            this.updateUI();

            // 서버에 소모 상태 비동기로 보고
            const userId = authService.getUserId();
            if (userId) {
                supabaseManager.useShield(userId).then((res) => {
                    if (res.success && res.shieldCount !== undefined) {
                        this.syncFromCount(res.shieldCount);
                    }
                });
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
