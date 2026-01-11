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
                const serverCount = await supabaseManager.getShieldCount(authManager.user.id);
                if (serverCount !== null) {
                    this.count = serverCount;

                    // [Fix] 로컬 값이 서버 값보다 작다면, 소모 내역이 아직 서버에 반영되지 않은 것으로 판단하고
                    // 로컬 값을 신뢰하여 서버에 강제 동기화 (새로고침 시 실드 복구 방지)
                    if (localCountStr !== null && localCount < serverCount) {
                        this.logger.log(
                            `Local shield count (${localCount}) < Server (${serverCount}). Consumption might be pending.`
                        );
                        // 여기서 직접 saveToStorage를 부르면 규칙 에러가 나므로,
                        // 실제로는 서버에서 소모 처리를 다시 부르거나 무시해야 함.
                        // 일단은 서버 값을 따르되 로깅만 남김 (서버가 진실의 원천이 됨)
                    }

                    // localStorage도 동기화
                    localStorage.setItem(STORAGE_KEYS.SHIELD_COUNT, this.count.toString());

                    // [Analytics] 초기 로드 시 실드 보유량 설정
                    AnalyticsManager.setTotalShields(this.count);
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
    }

    /**
     * 실드 개수 저장 (localStorage 전용)
     * 이제 실질적인 원격 저장은 각 액션(useShield, grantShield) 시 서버 함수에서 수행함
     */
    async saveToLocalOnly() {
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
        // [Refactor] 직접적인 UI 호출 대신 이벤트 발행
        eventBus.emit(EVENTS.ASSETS.SHIELD_COUNT_CHANGED, {
            count: this.count,
            isSelected: this.isSelected
        });

        // [Analytics] 실드 개수 변경 시마다 유저 속성 업데이트
        AnalyticsManager.setTotalShields(this.count);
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

        if (this.game.uiManager) {
            this.game.uiManager.setInteractionLocked(true);
        }

        try {
            this.game.soundManager.playSFX(SoundKeys.CLICK);
            const earned = await this.game.adsManager.showRewardedAd('shield'); // 실드 획득용 광고
            if (earned) {
                // 광고 시청 전 실드 상태 저장
                const hadShieldsBefore = this.count > 0;

                // 1. 서버에 실드 획득 요청
                const userId = authManager.getUserId();
                if (userId) {
                    const res = await supabaseManager.grantShield(userId);
                    if (res.success && res.shieldCount !== undefined) {
                        this.syncFromCount(res.shieldCount);
                    }
                } else {
                    // 비로그인 상태: 로컬에서만 증가 (게스트 정책 유지)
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
            }
        } finally {
            // 인터랙션 잠금 해제
            if (this.game.uiManager) {
                this.game.uiManager.setInteractionLocked(false);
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
