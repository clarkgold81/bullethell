import CONFIG from '../../config/Config.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { soundManager } from '../../services/SoundManager.js';
import { adsManager } from '../../services/AdsManager.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import authManager from '../../services/AuthManager.js';
import { localization } from '../../config/Localization.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';

/**
 * 일일 보상 팝업 클래스
 * 일일 출석 보상 시스템을 관리합니다.
 */
export default class DailyRewardPopup {
    constructor(popupManager, shieldManager) {
        this.popupManager = popupManager;
        this.shieldManager = shieldManager;
        this.onHide = null;
        this.onClaimComplete = null;

        this.modal = document.getElementById('daily-reward-modal');
        this.btnClaim = document.getElementById('btn-daily-reward-claim');
        this.btnLater = document.getElementById('btn-daily-reward-later');
        this.btnConfirm = document.getElementById('btn-daily-reward-confirm');
        this.claimGroup = document.getElementById('daily-reward-claim-group');

        this.rewards = [
            { day: 1, shields: 1 },
            { day: 2, shields: 1 },
            { day: 3, shields: 2 },
            { day: 4, shields: 2 },
            { day: 5, shields: 1 },
            { day: 6, shields: 1 },
            { day: 7, shields: 3 }
        ];

        this.hadShieldsAtOpen = false;
        this.rewardEarnedThisSession = false;
        this.isClaiming = false;
        this.isTestBypass = false; // 테스트 모드용 플래그

        // 캐시된 데이터 (show 호출 시 갱신)
        this.cachedData = null;

        this.bindEvents();
    }

    bindEvents() {
        if (this.btnClaim) {
            this.btnClaim.onclick = async () => {
                if (soundManager) soundManager.playSFX('click');
                await this.claimReward();
            };
        }

        if (this.btnLater) {
            this.btnLater.onclick = () => {
                if (soundManager) soundManager.playSFX('click');
                this.hide();
            };
        }

        if (this.btnConfirm) {
            this.btnConfirm.onclick = () => {
                if (soundManager) soundManager.playSFX('click');
                this.hide();
            };
        }
    }

    /**
     * 서버/로컬에서 데이터를 동기화하여 가져옴
     */
    async syncData() {
        const userId = authManager.getUserId();

        // 1. Supabase 시도
        if (userId) {
            console.log('[DailyReward] Supabase 데이터 요청 중... (userId: ' + userId + ')');
            const remote = await supabaseManager.getDailyRewardData(userId);
            if (remote) {
                const data = {
                    lastClaimTime: remote.lastClaimTime,
                    currentDay: remote.currentDay
                };
                console.log('[DailyReward] Supabase 데이터 수신 성공:', data);
                this.cachedData = data;
                return data;
            } else {
                console.warn('[DailyReward] Supabase에 유저 데이터가 없거나 보상 기록이 없습니다.');
            }
        } else {
            console.warn('[DailyReward] 로그인된 유저가 없어 서버 동기화를 건너뜁니다.');
        }

        this.cachedData = {
            lastClaimTime: null,
            currentDay: 1
        };
        return this.cachedData;
    }

    /**
     * 로컬 스토리지 데이터 가져오기 - [삭제됨 - 하위 호환을 위해 빈 객체 반환]
     */
    getLocalData() {
        return { lastClaimTime: null, currentDay: 1 };
    }

    /**
     * 로컬 스토리지 데이터 저장 - [삭제됨]
     */
    saveLocalData(data) {
        // 더 이상 로컬에 저장하지 않음. 데이터베이스가 진실의 원천임.
    }

    /**
     * KST(UTC+9) 기준으로 특정 Date가 오늘인지 확인하는 헬퍼
     */
    isTodayKST(date) {
        if (!date) return false;
        const now = new Date();
        const kstLast = new Date(date.getTime() + (9 * 60 * 60 * 1000));
        const kstNow = new Date(now.getTime() + (9 * 60 * 60 * 1000));

        return kstLast.getUTCFullYear() === kstNow.getUTCFullYear() &&
               kstLast.getUTCMonth() === kstNow.getUTCMonth() &&
               kstLast.getUTCDate() === kstNow.getUTCDate();
    }

    canClaimTodayUI(verbose = false) {
        if (!this.cachedData) return false;

        const canClaim = !this.isTodayKST(this.cachedData.lastClaimTime);
        
        if (verbose) {
            console.log(`[DailyReward] 상태 확인: 마지막수령(${this.cachedData.lastClaimTime || '없음'}) -> ${canClaim ? '수령가능' : '수령완료'}`);
        }
        
        return canClaim;
    }

    /**
     * 현재 출석일 계산 (캐시 데이터 기준)
     */
    calculateDayUI() {
        if (!this.cachedData) return 1;
        const data = this.cachedData;

        if (!data.lastClaimTime) {
            return data.currentDay || 1;
        }

        // 같은 날 (이미 받음)
        if (this.isTodayKST(data.lastClaimTime)) {
            return data.currentDay;
        }

        // 다른 날 (수령 가능 상태)
        // 하루 이상만 지났다면 이전 기록에 이어서 다음 단계 보상 지급
        const nextDay = data.currentDay + 1;
        return nextDay > 7 ? 1 : nextDay;
    }

    /**
     * UI 업데이트
     * @param {boolean} [forcedCanClaim] 이미 계산된 수령 가능 여부
     */
    updateUI(forcedCanClaim) {
        const currentDay = this.calculateDayUI();
        const isAlreadyClaimed = !(forcedCanClaim !== undefined ? forcedCanClaim : this.canClaimTodayUI());

        // 출석부 업데이트
        if (this.modal) {
            const days = this.modal.querySelectorAll('.attendance-day');
            days.forEach((dayEl, index) => {
                const day = index + 1;
                dayEl.classList.remove('completed', 'today');

                if (day < currentDay || (day === currentDay && isAlreadyClaimed)) {
                    dayEl.classList.add('completed');
                } else if (day === currentDay) {
                    dayEl.classList.add('today');
                }
            });
        }

        const rewardText = document.getElementById('daily-reward-item-name');
        if (rewardText) {
            const reward = this.rewards[currentDay - 1];
            // 다국어 적용: {count}를 실제 수량으로 치환
            const payoutTemplate = localization.get('daily_reward_payout');
            rewardText.textContent = payoutTemplate.replace('{count}', reward.shields.toString());
        }

        // 버튼 상태 업데이트
        if (isAlreadyClaimed) {
            if (this.claimGroup) this.claimGroup.style.display = 'none';
            if (this.btnLater) this.btnLater.style.display = 'none'; // 광고 보고 나면 숨김
            if (this.btnConfirm) this.btnConfirm.style.display = 'block';
        } else {
            if (this.claimGroup) this.claimGroup.style.display = 'flex';
            if (this.btnLater) this.btnLater.style.display = 'block'; // 보상 받기 전엔 표시
            if (this.btnConfirm) this.btnConfirm.style.display = 'none';
        }
    }

    /**
     * 보상 받기
     */
    async claimReward() {
        if (this.isClaiming) return;

        // 최종 확인 (동기화 다시 안 하고 현재 캐시 기준)
        if (!this.canClaimTodayUI()) {
            console.log('[DailyReward] 오늘 이미 받았습니다');
            return;
        }

        this.isClaiming = true;

        // 버튼 잠금 시각적 피드백 및 '나중에' 버튼 숨김
        if (this.btnClaim) this.btnClaim.classList.add('disabled');
        if (this.btnLater) this.btnLater.style.display = 'none';

        const currentDay = this.calculateDayUI();
        const reward = this.rewards[currentDay - 1];

        // 1. 광고 시청
        const success = await adsManager.showRewardedAd('daily'); // 출석 보상용 광고

        if (success) {

            const userId = authManager.getUserId();
            let result;

            if (userId && !this.isTestBypass) {
                // 2. ShieldManager를 통해 서버 요청 및 동기화
                result = await this.shieldManager.claimDailyReward();
            } else {
                // 2-1. 테스트 또는 게스트: 로컬 처리 강제
                // (ShieldManager.claimDailyReward(true) 호출)
                result = await this.shieldManager.claimDailyReward(true);
            }

            if (!result.success) {
                this.isClaiming = false;
                if (this.btnClaim) this.btnClaim.classList.remove('disabled');

                if (this.popupManager && this.popupManager.uiManager) {
                    this.popupManager.uiManager.showModal(
                        localization.get('modal_error_title'),
                        localization.get('daily_already_claimed'),
                        null
                    );
                }
                return;
            }

            

            
            // 3. 실제 지급 및 로컬 데이터 업데이트
            AnalyticsManager.logDailyRewardClaim(currentDay);

            const now = new Date();
             // UTC 기준 저장 (기존 로직 유지)
            this.lastClaimTime = now.toISOString();

            /*
            * 기존의 로컬 동기화 로직은 ShieldManager가 수행함.
            * 여기서는 팝업 내부 상태(lastClaimTime)와 UI 효과만 처리.
            */
            const newData = {
                lastClaimTime: new Date(),
                currentDay: currentDay
            };
            this.cachedData = newData;

            // 4. 효과 및 UI 갱신
            if (soundManager) {
                soundManager.playSFX(currentDay === 7 ? 'complete' : 'click');
            }

            this.rewardEarnedThisSession = true;
            this.updateUI();

            console.log(`[DailyReward] Day ${currentDay}: 실드 ${reward.shields}개 지급 완료`);
            if (this.onClaimComplete) this.onClaimComplete(true);
        }

        this.isClaiming = false;
        if (this.btnClaim) this.btnClaim.classList.remove('disabled');
    }

    /**
     * 팝업 표시 (비동기로 데이터 동기화 후)
     */
    async show(force = false, skipSync = false) {
        // 1. 최신 데이터 동기화 (서버/로컬)
        if (!skipSync) {
            await this.syncData();
        }

        // 2. 강제 노출이 아니고 오늘 이미 받았다면 중단
        const canClaim = this.canClaimTodayUI(true); // 여기서만 로그 출력

        if (!force && !canClaim) {
            console.log('[DailyReward] 이미 오늘 보상을 받아서 팝업을 노출하지 않습니다.');
            return false;
        }

        // 상호작용 잠금
        if (this.popupManager && this.popupManager.uiManager) {
            this.popupManager.uiManager.setInteractionLocked(true);
        }

        this.hadShieldsAtOpen = this.shieldManager.count > 0;
        this.rewardEarnedThisSession = false;

        this.updateUI(canClaim); // 계산된 결과 전달
        if (this.popupManager && this.modal) {
            this.popupManager.showPopup(this.modal);
        }
        return true;
    }

    /**
     * 팝업 숨기기
     */
    hide() {
        if (this.popupManager && this.modal) {
            this.popupManager.hidePopup(this.modal, () => {
                if (this.rewardEarnedThisSession && !this.hadShieldsAtOpen) {
                    setTimeout(() => {
                        if (this.shieldManager && !this.shieldManager.isSelected) {
                            this.shieldManager.autoSelectIfAvailable();
                            if (soundManager) soundManager.playSFX('revive', 1.0, 1.0, 1.3);
                        }
                        if (this.onHide) this.onHide();
                    }, 200);
                } else {
                    if (this.onHide) this.onHide();
                }
                this.isTestBypass = false; // 테스트 모드 해제
            });
        }
    }
}

// 개발 모드 또는 디버그 빌드에서만 테스트 함수 등록
if (import.meta.env.DEV || import.meta.env.VITE_DEBUG === 'true') {
    /**
     * [테스트용] 출석 데이터 강제 조작
     * 외부에서 호출 가능하도록 클래스 메서드로 유지하되, 등록은 여기서 처리
     */
    DailyRewardPopup.prototype.testSetDate = async function (daysAgo, currentDay) {
        const date = new Date();
        date.setDate(date.getDate() - daysAgo);
        const dateStr = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;

        if (!this.cachedData) this.cachedData = { lastClaimTime: null, currentDay: 1 };
        
        this.cachedData.lastClaimTime = date;
        if (currentDay !== undefined) {
            this.cachedData.currentDay = currentDay;
        }

        this.isTestBypass = true;

        const userId = authManager.getUserId();
        if (userId) {
            console.warn('[DailyReward Test] 주의: 보안 규칙으로 인해 클라이언트에서의 직접 수정이 제한될 수 있습니다.');
            console.log('[DailyReward Test] 개발 모드 테스트는 로컬 데이터를 위주로 동작합니다.');
        }

        console.log(`[DailyReward Test] 날짜: ${daysAgo}일 전(${dateStr}), 일차: ${this.cachedData.currentDay}일차로 설정됨.`);
        console.log('[DailyReward Test] 테스트를 위해 보상 팝업을 즉시 실행합니다.');
        await this.show(true, true);
    };

    (/** @type {any} */ (window)).testDaily = async (daysAgo = 1, currentDay, lang) => {
        const popup = (/** @type {any} */ (window)).game?.uiManager?.popupManager?.dailyRewardPopup;

        // 언어 설정 (옵션)
        if (lang) {
            localization.setLanguage(lang);
            console.log(`[DailyReward Test] 언어가 '${lang}'으로 변경되었습니다.`);
        }

        if (popup && popup.testSetDate) {
            await popup.testSetDate(daysAgo, currentDay);
        } else {
            console.error('DailyRewardPopup이 아직 초기화되지 않았거나 개발 모드가 아닙니다.');
        }
    };
}
