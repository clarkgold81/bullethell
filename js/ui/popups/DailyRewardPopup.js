import BasePopup from './BasePopup.js';
import CONFIG from '../../config/Config.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { soundService } from '../../services/SoundService.js';
import { adService as adsManager } from '../../services/AdService.js'; // Alias to minimize diffs, or rename usages
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import authService from '../../services/AuthService.js';
import { localization } from '../../config/Localization.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import gsap from 'gsap';

/**
 * 일일 보상 팝업 클래스
 * 일일 출석 보상 시스템을 관리합니다.
 */
export default class DailyRewardPopup extends BasePopup {
    constructor(popupManager, shieldManager) {
        super('daily-reward-modal', popupManager);
        this.shieldManager = shieldManager;
        this.onHide = null;
        this.onClaimComplete = null;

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
        this.isTestBypass = false;
        this.wasWelcomeGift = false;

        this.cachedData = null;
        this.animations = [];
    }

    getTemplate() {
        return `
            <div id="daily-reward-modal" class="modal-overlay hidden">
                <div class="modal-content daily-reward-content">
                    <h2 data-i18n="daily_reward_title">오늘의 선물!</h2>
                    <div class="daily-reward-content-body">
                        <div class="attendance-grid">
                            <div class="attendance-row">
                                <div class="attendance-day" data-day="1">
                                    <div class="sheen"></div>
                                    <div class="day-number" data-i18n="day_1">1일차</div>
                                    <div class="day-reward">
                                        <img src="assets/ui/shield.png" alt="shield" />
                                    </div>
                                </div>
                                <div class="attendance-day" data-day="2">
                                    <div class="sheen"></div>
                                    <div class="day-number" data-i18n="day_2">2일차</div>
                                    <div class="day-reward">
                                        <img src="assets/ui/shield.png" alt="shield" />
                                    </div>
                                </div>
                                <div class="attendance-day" data-day="3">
                                    <div class="sheen"></div>
                                    <div class="day-number" data-i18n="day_3">3일차</div>
                                    <div class="day-reward multiple">
                                        <img src="assets/ui/shield.png" alt="shield" class="shield-stack shield-1" />
                                        <img src="assets/ui/shield.png" alt="shield" class="shield-stack shield-2" />
                                    </div>
                                </div>
                                <div class="attendance-day" data-day="4">
                                    <div class="sheen"></div>
                                    <div class="day-number" data-i18n="day_4">4일차</div>
                                    <div class="day-reward multiple">
                                        <img src="assets/ui/shield.png" alt="shield" class="shield-stack shield-1" />
                                        <img src="assets/ui/shield.png" alt="shield" class="shield-stack shield-2" />
                                    </div>
                                </div>
                            </div>
                            <div class="attendance-row">
                                <div class="attendance-day" data-day="5">
                                    <div class="sheen"></div>
                                    <div class="day-number" data-i18n="day_5">5일차</div>
                                    <div class="day-reward">
                                        <img src="assets/ui/shield.png" alt="shield" />
                                    </div>
                                </div>
                                <div class="attendance-day" data-day="6">
                                    <div class="sheen"></div>
                                    <div class="day-number" data-i18n="day_6">6일차</div>
                                    <div class="day-reward">
                                        <img src="assets/ui/shield.png" alt="shield" />
                                    </div>
                                </div>
                                <div class="attendance-day" data-day="7">
                                    <div class="sheen"></div>
                                    <div class="day-number" data-i18n="day_7">7일차</div>
                                    <div class="day-reward multiple">
                                        <img src="assets/ui/shield.png" alt="shield" class="shield-stack shield-1" />
                                        <img src="assets/ui/shield.png" alt="shield" class="shield-stack shield-2" />
                                        <img src="assets/ui/shield.png" alt="shield" class="shield-stack shield-3" />
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="modal-buttons" style="flex-direction: column; align-items: center; gap: 12px">
                            <div id="daily-reward-claim-group" style="display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%;">
                                <button id="btn-daily-reward-claim" class="game-btn theme-primary">
                                    <img src="assets/ui/icon_play.png" class="icon-inline" alt="▶️"/><span data-i18n="btn_claim_reward">보상 받기</span>
                                </button>
                                <button id="btn-daily-reward-later" class="btn-text-link" data-i18n="btn_later" style="background: none; border: none; color: rgba(255, 255, 255, 0.5); font-size: 22px; cursor: pointer; padding: 4px; margin-top: -4px;">일단은 사양할께요</button>
                            </div>
                            <button id="btn-daily-reward-confirm" class="game-btn theme-primary" data-i18n="btn_confirm_daily" style="display: none">확인이요!</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    onMount() {
        this.btnClaim = this.qs('#btn-daily-reward-claim');
        this.btnLater = this.qs('#btn-daily-reward-later');
        this.btnConfirm = this.qs('#btn-daily-reward-confirm');
        this.claimGroup = this.qs('#daily-reward-claim-group');

        // 요소가 생성된 직후에 언어 적용이 필요할 수 있으므로 강제 적용
        if (localization) {
            localization.apply(this.element);
        }

        super.onMount();
    }

    bindEvents() {
        if (this.btnClaim) {
            this.addListener(this.btnClaim, 'click', async () => {
                this.playClickSound();
                await this.claimReward();
            });
        }

        if (this.btnLater) {
            this.addListener(this.btnLater, 'click', () => {
                this.playClickSound();
                this.logAnalyticsEvent(AnalyticsEvents.DAILY_REWARD_LATER_CLICK);
                this.hide();
            });
        }

        if (this.btnConfirm) {
            this.addListener(this.btnConfirm, 'click', () => {
                this.playClickSound();
                this.hide();
            });
        }
    }

    async syncData() {
        const userId = authService.getUserId();

        if (userId) {
            console.log('[DailyReward] Supabase 데이터 요청 중... (userId: ' + userId + ')');
            try {
                // [Test Mode] 신규 유저 테스트 시 항상 보상 미수령 상태로 간주
                if (CONFIG.testNewUserMode) {
                    console.log(
                        '[DailyReward] Test New User Mode: Forcing fresh reward state (Day 1, Not Claimed).'
                    );
                    this.cachedData = {
                        lastClaimTime: null,
                        currentDay: 1
                    };
                    return this.cachedData;
                }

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
                    console.warn(
                        '[DailyReward] Supabase에 유저 데이터가 없거나 보상 기록이 없습니다.'
                    );
                }
            } finally {
                // redundant lock removed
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

    isTodayKST(date) {
        if (!date) return false;
        if (typeof date === 'string') date = new Date(date);

        const now = new Date();
        const kstLast = new Date(date.getTime() + 9 * 60 * 60 * 1000);
        const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);

        return (
            kstLast.getUTCFullYear() === kstNow.getUTCFullYear() &&
            kstLast.getUTCMonth() === kstNow.getUTCMonth() &&
            kstLast.getUTCDate() === kstNow.getUTCDate()
        );
    }

    canClaimTodayUI(verbose = false) {
        if (!this.cachedData) return false;
        const canClaim = !this.isTodayKST(this.cachedData.lastClaimTime);
        if (verbose) {
            console.log(
                `[DailyReward] 상태 확인: 마지막수령(${
                    this.cachedData.lastClaimTime || '없음'
                }) -> ${canClaim ? '수령가능' : '수령완료'}`
            );
        }
        return canClaim;
    }

    calculateDayUI() {
        if (!this.cachedData) return 1;
        const data = this.cachedData;

        if (!data.lastClaimTime) {
            return data.currentDay || 1;
        }

        if (this.isTodayKST(data.lastClaimTime)) {
            return data.currentDay;
        }

        const nextDay = data.currentDay + 1;
        return nextDay > 7 ? 1 : nextDay;
    }

    render(forcedCanClaim) {
        const currentDay = this.calculateDayUI();
        const isAlreadyClaimed = !(forcedCanClaim !== undefined
            ? forcedCanClaim
            : this.canClaimTodayUI());

        if (this.element) {
            const days = this.qsa('.attendance-day');
            days.forEach((dayEl, index) => {
                const day = index + 1;
                dayEl.classList.remove('completed', 'today');

                if (day < currentDay || (day === currentDay && isAlreadyClaimed)) {
                    dayEl.classList.add('completed');
                } else if (day === currentDay) {
                    dayEl.classList.add('today');
                }
            });

            if (isAlreadyClaimed) {
                if (this.claimGroup) this.claimGroup.style.display = 'none';
                if (this.btnLater) this.btnLater.style.display = 'none';
                if (this.btnConfirm) this.btnConfirm.style.display = 'block';
            } else {
                if (this.claimGroup) this.claimGroup.style.display = 'flex';
                if (this.btnLater) this.btnLater.style.display = 'block';
                if (this.btnConfirm) this.btnConfirm.style.display = 'none';

                // [New] 진짜 신규 유저(1일차 && 이전에 받은 적 없음)만 "환영 선물" 대우
                const isTrulyFirstTime =
                    currentDay === 1 && (!this.cachedData || !this.cachedData.lastClaimTime);

                if (isTrulyFirstTime && this.btnClaim) {
                    this.btnClaim.innerHTML = `<span data-i18n="btn_welcome_gift">🎁 환영 선물 받기</span>`;
                    // 스타일 강조 (선택 사항 - 필요시 CSS 클래스 추가)
                    this.btnClaim.classList.add('theme-success'); // 초록색 등으로 변경하여 긍정적 느낌
                    // 1일차는 거절할 수 없는 제안!
                    if (this.btnLater) this.btnLater.style.display = 'none';
                } else if (this.btnClaim) {
                    this.btnClaim.innerHTML = `<img src="assets/ui/icon_play.png" class="icon-inline" alt="▶️"/><span data-i18n="btn_claim_reward">보상 받기</span>`;
                    this.btnClaim.classList.remove('theme-success');
                }
            }
        }
    }

    async claimReward() {
        if (this.isClaiming) return;
        if (!this.canClaimTodayUI()) return;

        this.isClaiming = true;
        if (this.btnClaim) this.btnClaim.classList.add('disabled');
        if (this.btnLater) this.btnLater.style.display = 'none';

        if (this.popupManager) {
            this.popupManager.setSequenceLock(true);
        }

        try {
            const currentDay = this.calculateDayUI();
            const isTrulyFirstTime =
                currentDay === 1 && (!this.cachedData || !this.cachedData.lastClaimTime);

            let success = false;

            // [New] 진짜 신규 유저는 광고 없이 즉시 지급
            if (isTrulyFirstTime) {
                console.log('[DailyReward] Day 1 (First Time): Skipping ad for welcome gift.');
                console.log('[DailyReward] Day 1 (First Time): Skipping ad for welcome gift.');
                success = true;
                this.wasWelcomeGift = true;
            } else {
                success = await adsManager.showRewardedAd('daily');
            }

            if (success) {
                const userId = authService.getUserId();
                let result;

                if (userId && !this.isTestBypass) {
                    result = await this.shieldManager.claimDailyReward();
                } else {
                    result = await this.shieldManager.claimDailyReward(true);
                }

                if (!result.success) {
                    // 실패 시 팝업 닫고 경고창 호출
                    this.hide();

                    if (this.popupManager && this.popupManager.uiManager) {
                        const errorMsg = result.isAlreadyClaimed
                            ? localization.get('daily_already_claimed')
                            : localization.get('reward_claim_fail_desc') ||
                              '보상 수령에 실패했습니다. 다시 시도해 주세요.';

                        this.popupManager.uiManager.showModal(
                            localization.get('modal_error_title'),
                            errorMsg,
                            null
                        );
                    }
                    return;
                }

                this.logAnalyticsEvent(AnalyticsEvents.DAILY_REWARD_CLAIM, { day: currentDay });

                this.cachedData = {
                    lastClaimTime: new Date(),
                    currentDay: currentDay
                };

                if (soundService) {
                    // 'complete' 사운드가 없으므로 7일차에는 CONGRATULATIONS 재생
                    soundService.playSFX(
                        currentDay === 7 ? SoundKeys.CONGRATULATIONS : SoundKeys.CLICK
                    );
                }

                this.rewardEarnedThisSession = true;
                this.render();
                if (this.onClaimComplete) this.onClaimComplete(true);
            } else {
                // [Fix] 광고 준비되지 않음 등의 실패 시 툴팁은 TossAdsProvider나 AdsManager에서 띄우므로
                // 여기서는 버튼만 복구해준다. (finally에서 처리되지만 명시적으로 success가 아닐 때의 흐름 확인)
            }
        } finally {
            this.isClaiming = false;
            if (this.btnClaim) this.btnClaim.classList.remove('disabled');

            // [Fix] 광고 성공여부와 상관없이 보상을 아직 받지 못했다면 '나중에' 버튼 다시 표시
            if (!this.rewardEarnedThisSession && this.btnLater) {
                this.btnLater.style.display = 'block';
            }

            if (this.popupManager) {
                this.popupManager.setSequenceLock(false);
            }
        }
    }

    async show(force = false, skipSync = false) {
        if (!skipSync) {
            await this.syncData();
        }

        const canClaim = this.canClaimTodayUI(true);

        if (!force && !canClaim) {
            console.log('[DailyReward] 이미 오늘 보상을 받아서 팝업을 노출하지 않습니다.');
            this.destroy(); // 보상 받을 수 없으면 즉시 제거
            return false;
        }

        // [Removed] redundant and leaked sequence lock
        // this.popupManager.setSequenceLock(true);

        this.hadShieldsAtOpen = this.shieldManager.count > 0;
        this.rewardEarnedThisSession = false;

        super.show(canClaim);

        // 애니메이션 시작
        this._startAnimations();

        return true;
    }

    _startAnimations() {
        // 기존 애니메이션 정리
        this.animations.forEach((anim) => anim.kill());
        this.animations = [];

        // 1. 오늘 날짜 쉬인(Sheen: 광택) 효과
        const todaySheen = this.qs('.attendance-day.today .sheen');
        if (todaySheen) {
            const sheenAnim = gsap.fromTo(
                todaySheen,
                { left: '-150%' },
                {
                    left: '150%',
                    duration: 4,
                    ease: 'none',
                    repeat: -1,
                    delay: 0.5 // 약간의 딜레이 후 시작
                }
            );
            this.animations.push(sheenAnim);
        }

        // 2. 보상 받기 버튼 펄스 효과
        if (this.btnClaim) {
            const pulseAnim = gsap.to(this.btnClaim, {
                scale: 1.02,
                boxShadow:
                    '0 0 30px rgba(0, 242, 255, 0.8), 0 0 50px rgba(0, 242, 255, 0.4), inset 0 0 20px rgba(0, 242, 255, 0.5)',
                duration: 1,
                repeat: -1,
                yoyo: true,
                ease: 'power1.inOut'
            });
            this.animations.push(pulseAnim);
        }
    }

    destroy() {
        this.isTestBypass = false;

        // 애니메이션 정리
        this.animations.forEach((anim) => anim.kill());
        this.animations = [];

        // 팝업은 1회성 로드이므로 리소스 완전 삭제
        super.destroy();

        if (this.popupManager) {
            // 참조 보존
        }
        this.btnClaim = null;
        this.btnLater = null;
        this.btnConfirm = null;
    }

    hide() {
        super.hide(() => {
            if (this.onHide) this.onHide();
            this.logAnalyticsEvent(AnalyticsEvents.DAILY_REWARD_CLOSE); // [Analytics]
            if (this.rewardEarnedThisSession && !this.hadShieldsAtOpen) {
                if (this.shieldManager && !this.shieldManager.isSelected) {
                    this.shieldManager.autoSelectIfAvailable();
                    if (soundService) soundService.playSFX(SoundKeys.REVIVE, 1.0, 1.0, 1.3);
                }
            }

            // [Safety Fix] 신규 유저 환영 선물 수령 후 인터랙션 락이 해제되지 않는 현상 방지
            if (this.wasWelcomeGift && this.popupManager && this.popupManager.uiManager) {
                console.log('[DailyReward] Welcome gift closed. Ensuring interaction unlock.');
                if (this.popupManager.sequenceLockCount > 0) {
                    this.popupManager.sequenceLockCount = 0;
                }
                this.popupManager.uiManager.setInteractionLocked(false);
            }

            this.destroy();
        });
    }
}
