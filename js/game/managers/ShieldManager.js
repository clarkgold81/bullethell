/**
 * ShieldManager.js
 * 실드 아이템 관련 로직을 관리하는 클래스
 */
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import authManager from '../../services/AuthManager.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';
import CONFIG from '../../config/Config.js';
import GameState from '../../states/GameState.js';
import { SoundKeys } from '../../config/Constants.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { delay } from '../../utils/AsyncUtils.js';
import { BaseManager } from '../../core/BaseManager.js';
import { debugLogger } from '../../utils/DebugLogger.js';

export default class ShieldManager extends BaseManager {
    constructor(game) {
        super('ShieldManager');
        this.game = game;

        // 실드 상태 초기화 (Game에서 이전)
        this.count = parseInt(localStorage.getItem(STORAGE_KEYS.SHIELD_COUNT) || '0') || 0;
        this.isSelected = false;
        this.isActive = false;
    }

    /**
     * 저장된 실드 개수 로드 (Supabase 우선, localStorage fallback)
     */
    async loadFromStorage() {
        // 1. 먼저 로컬 값을 읽어둠
        const localCountStr = localStorage.getItem(STORAGE_KEYS.SHIELD_COUNT);
        const localCount = localCountStr ? parseInt(localCountStr) : 0;

        // 로그인 상태면 DB에서 로드 (Supabase 우선)
        if (authManager.isLoggedIn && authManager.user) {
            try {
                const profile = await supabaseManager.getUserProfile(authManager.user.id);
                if (profile) {
                    this.count = profile.shield_count || 0;
                    this.lastAdShieldTime = profile.last_ad_shield_time
                        ? new Date(profile.last_ad_shield_time)
                        : null;

                    // [Fix] 로컬 값이 서버 값보다 작다면, 소모 내역이 아직 서버에 반영되지 않은 것으로 판단하고
                    // 로컬 값을 신뢰하여 서버에 강제 동기화 (새로고침 시 실드 복구 방지)
                    if (localCountStr !== null && localCount < this.count) {
                        this.logger.log(
                            `Local shield count (${localCount}) < Server (${this.count}). Consumption might be pending.`
                        );
                    }

                    // localStorage도 동기화
                    localStorage.setItem(STORAGE_KEYS.SHIELD_COUNT, this.count.toString());

                    // [Analytics] 초기 로드 시 실드 보유량 설정
                    AnalyticsManager.setTotalShields(this.count);

                    this.updateUI();
                    return;
                }
            } catch (error) {
                this.logger.error('Shield load from Supabase failed:', error);
                // 실드 로드 실패 시 localStorage fallback
            }
        }

        // localStorage에서 로드 (fallback)
        this.count = localCount;
        this.logger.log(`Loaded shield count from local storage: ${this.count}`);

        // [Analytics] 로컬 로드 시에도 설정
        AnalyticsManager.setTotalShields(this.count);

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
     * 실드 개수 저장 (localStorage 전용)
     */
    saveToLocalOnly() {
        localStorage.setItem(STORAGE_KEYS.SHIELD_COUNT, this.count.toString());
    }

    /**
     * 서버 데이터와 로컬 데이터 강제 동기화
     */
    syncFromCount(count) {
        this.count = count;
        this.saveToLocalOnly();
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
        AnalyticsManager.setTotalShields(this.count);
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

    /**
     * 실드 획득 제안 팝업을 표시합니다.
     */
    showOfferModal() {
        this.game.uiManager.showModal(
            this.game.localization.get('modal_shield_title'),
            this.game.localization.get('modal_shield_message'),
            async () => {
                await this.handleAdReward();
            },
            () => {
                this.game.soundManager.playSFX(SoundKeys.CLICK);
            }
        );
    }

    /**
     * 실제 광고를 노출하고 시청 시 실드 보상을 처리합니다.
     */
    async handleAdReward() {
        if (this.isProcessingReward) return;
        this.isProcessingReward = true;

        if (this.game.uiManager && this.game.uiManager.popupManager) {
            this.game.uiManager.popupManager.setSequenceLock(true);
        }

        try {
            // 1. 서버에 먼저 쿨타임 확인 (claim_ad_shield RPC는 쿨타임 체크도 수행함)
            // 하지만 사용자 경험을 위해 광고 시청 "전"에 체크하는 것이 좋음.
            // (다만 네트워크 상황에 따라 광고 시청 후 최종 검증이 중요)
            const userId = authManager.getUserId();
            if (userId) {
                // 광고 시청 전 간단한 로컬 체크 (서버에도 이미 로드되어 있음)
                if (this.lastAdShieldTime) {
                    const now = new Date();
                    const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);
                    const kstLast = new Date(this.lastAdShieldTime.getTime() + 9 * 60 * 60 * 1000);

                    const nowWindow = Math.floor(kstNow.getUTCHours() / 6);
                    const lastWindow = Math.floor(kstLast.getUTCHours() / 6);
                    const isSameDay =
                        kstNow.getUTCFullYear() === kstLast.getUTCFullYear() &&
                        kstNow.getUTCMonth() === kstLast.getUTCMonth() &&
                        kstNow.getUTCDate() === kstLast.getUTCDate();

                    if (isSameDay && nowWindow === lastWindow) {
                        const timeText = this.getCooldownRemainingText();
                        const msg = this.game.localization
                            .get('shield_cooldown_msg')
                            .replace('{time}', timeText);

                        this.game.uiManager.popupManager.systemPopup.showAlert(
                            msg,
                            this.game.localization.get('modal_shield_title')
                        );
                        return;
                    }
                }
            }

            this.game.soundManager.playSFX(SoundKeys.CLICK);
            this.logger.log('[ShieldManager] Requesting shield ad...');
            debugLogger.log('[ShieldManager] Requesting shield ad...');
            const earned = await this.game.adsManager.showRewardedAd('shield'); // 실드 획득용 광고
            this.logger.log(`[ShieldManager] Ad result - earned: ${earned}`);
            debugLogger.log(
                `[ShieldManager] Ad result - earned: ${earned}`,
                earned ? 'success' : 'warn'
            );

            if (earned) {
                this.logger.log('[ShieldManager] Processing shield reward...');
                debugLogger.log('[ShieldManager] Processing shield reward...');
                // 광고 시청 전 실드 상태 저장
                const hadShieldsBefore = this.count > 0;

                // 2. 서버에 실드 획득 요청 (RPC 호출)
                if (userId) {
                    this.logger.log('[ShieldManager] Claiming shield from server...');
                    debugLogger.log('[ShieldManager] Claiming shield from server...');
                    const res = await supabaseManager.claimAdShield(userId);
                    this.logger.log(`[ShieldManager] Server response:`, res);
                    debugLogger.log(
                        `[ShieldManager] Server response: ${JSON.stringify(res)}`,
                        res.success ? 'success' : 'error'
                    );
                    if (res.success) {
                        if (res.shieldCount !== undefined) {
                            this.syncFromCount(res.shieldCount);
                        }
                        if (res.lastUpdateTime) {
                            this.lastAdShieldTime = new Date(res.lastUpdateTime);
                        }
                    } else if (res.error === 'COOLDOWN_ACTIVE') {
                        // 광고는 봤는데 간발의 차로 쿨타임인 경우 (드문 케이스)
                        this.game.uiManager.popupManager.systemPopup.showAlert(
                            this.game.localization
                                .get('shield_cooldown_msg')
                                .replace('{time}', '00:00:00'),
                            this.game.localization.get('modal_shield_title')
                        );
                        return;
                    }
                } else {
                    // 비로그인 상태: 로컬에서만 증가 (게스트 정책 유지 - 게스트는 쿨타임 없음 혹은 로컬 체크 가능하나 생략)
                    this.logger.log('[ShieldManager] Guest mode - adding shield locally');
                    debugLogger.log('[ShieldManager] Guest mode - adding shield locally');
                    this.count++;
                    this.saveToLocalOnly();
                    this.updateUI();
                }

                // 200ms 동안 추가 처리 (사운드 연출 등) 시 대기
                await delay(200);

                // 실드 자동 활성화 (0개에서 1개가 된 경우에만)
                if (!hadShieldsBefore && this.count > 0) {
                    // 실드가 활성화되어 있지 않은 경우에만 자동 활성화
                    if (!this.isSelected) {
                        this.setSelected(true);
                        this.saveToLocalOnly();
                        this.updateUI();
                    }
                }
                this.logger.log(`[ShieldManager] Shield reward complete. New count: ${this.count}`);
                debugLogger.log(
                    `[ShieldManager] Shield reward complete. New count: ${this.count}`,
                    'success'
                );
            } else {
                this.logger.warn('[ShieldManager] Ad was not earned (user cancelled or ad failed)');
                debugLogger.log(
                    '[ShieldManager] Ad was not earned (user cancelled or ad failed)',
                    'warn'
                );
            }
        } catch (e) {
            this.logger.error('Shield ad reward handling failed:', e);
        } finally {
            // 인터랙션 잠금 해제
            if (this.game.uiManager && this.game.uiManager.popupManager) {
                this.game.uiManager.popupManager.setSequenceLock(false);
            }
            this.isProcessingReward = false;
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
            this.saveToLocalOnly();
            this.updateUI();
            return { success: true, shieldCount: this.count };
        }

        if (forceLocal) {
            this.count++;
            this.saveToLocalOnly();
            this.updateUI();
            return { success: true, shieldCount: this.count };
        }

        const userId = authManager.getUserId();
        if (!userId) {
            // 비로그인 상태: 로컬에서만 증가
            this.count++;
            this.saveToLocalOnly();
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
        const userId = authManager.getUserId();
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
            this.saveToLocalOnly();
            this.updateUI();

            // 서버에 소모 상태 비동기로 보고
            const userId = authManager.getUserId();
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
        this.saveToLocalOnly();
        this.updateUI();
    }
}
