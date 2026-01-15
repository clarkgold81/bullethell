import ModalPopup from '../popups/ModalPopup.js';
import CONFIG from '../../config/Config.js';
import gsap from 'gsap';
import SettingsPopup from '../popups/SettingsPopup.js';
import LeaderboardPopup from '../popups/LeaderboardPopup.js';
import WebViewPopup from '../popups/WebViewPopup.js';
import ConsentPopup from '../popups/ConsentPopup.js';
import SystemPopup from '../popups/SystemPopup.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { validateUserName } from '../../utils/ValidationUtils.js';
import { soundManager } from '../../services/SoundManager.js';
import { localization } from '../../config/Localization.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';
import authManager from '../../services/AuthManager.js';
import { adsManager } from '../../services/AdsManager.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { AnalyticsEvents } from '../../config/Constants.js';
import { BaseManager } from '../../core/BaseManager.js';

/**
 * 팝업 관리 클래스
 * 모든 팝업(모달, 설정, 리더보드 등)을 통합 관리합니다.
 */

export default class PopupManager extends BaseManager {
    constructor() {
        super('PopupManager');
        // Sub-Managers (Popups)
        this.modalPopup = new ModalPopup(this);
        this.settingsPopup = new SettingsPopup(this);
        this.leaderboardPopup = new LeaderboardPopup(this);
        this.webViewPopup = new WebViewPopup(this);
        this.consentPopup = new ConsentPopup(this);
        this.systemPopup = new SystemPopup(this);
        this.loginSelectionPopup = null;
        this.dailyRewardPopup = null;
        this.rankRewardPopup = null;

        this.uiManager = null;
        this.game = null;

        // Z-Index Management (Now uses CSS --z-modal-base)
        // this.baseZIndex = 31000; // Removed
        this.activePopups = [];
        this.sequenceLockCount = 0; // [Safety] 팝업 시퀀스 처리를 위한 락 카운터 (0보다 크면 인터랙션 잠금 유지)
    }

    setGame(game) {
        this.game = game;
    }

    setUIManager(uiManager) {
        this.uiManager = uiManager;
    }

    init() {
        // ModalPopup handles its own event binding
    }

    /**
     * Centralized Show/Hide Effects
     */
    showPopup(popupElement) {
        if (!popupElement) return;

        // Stack Management
        const index = this.activePopups.indexOf(popupElement);
        if (index > -1) {
            this.activePopups.splice(index, 1); // Remove if exists
        }
        this.activePopups.push(popupElement); // Push to top

        // Apply Z-Indices to all active popups
        // CSS Isolation이 적용되어 있으므로 #game-container 내부에서의 상대적 순서만 중요합니다.
        // --z-modal-base(1000) 부터 시작하여 순차적으로 쌓습니다.
        this.activePopups.forEach((popup, idx) => {
            // System Popup은 항상 최상위 (예외 처리 혹은 별도 스택 관리 가능하지만, 여기서는 단순 z-index로 처리)
            // 기본 시작값 1500으로 상향 (기존 1000은 다른 UI와 겹칠 수 있음)
            let zIndex = 1500 + idx * 10;

            // 만약 SystemPopup이라면 훨씬 높은 값을 부여 (CSS --z-system: 2000)
            if (popup.id === 'system-popup') {
                zIndex = 2000;
            }
            // Loading Screen은 보통 별도 관리되므로 제외

            popup.style.zIndex = zIndex.toString();
        });

        const content = popupElement.querySelector('.modal-content');

        popupElement.style.display = 'flex';
        popupElement.classList.remove('hidden');

        if (content) {
            content.classList.remove('pop-out');
            content.classList.remove('pop-in'); // CSS 애니메이션 클래스 제거

            // GSAP Animation: Pop In
            gsap.fromTo(
                content,
                { scale: 0.8, opacity: 0 },
                {
                    scale: 1,
                    opacity: 1,
                    duration: 0.4,
                    ease: 'back.out(1.7)',
                    onComplete: () => {
                        // 애니메이션 종료 후 인라인 스타일 제거 (CSS 레이아웃 복원)
                        gsap.set(content, { clearProps: 'all' });
                    }
                }
            );
        }

        // DOM Stacking Order: 항상 최상위에 오도록 game-container의 마지막 자식으로 이동
        const gameContainer = document.getElementById('game-container');
        if (gameContainer && popupElement.parentNode !== gameContainer) {
            gameContainer.appendChild(popupElement);
        } else if (gameContainer) {
            // 이미 부모가 gameContainer여도 맨 뒤로 이동 (re-append)
            gameContainer.appendChild(popupElement);
        }

        // 팝업 오픈 이벤트 발행
        eventBus.emit(EVENTS.UI.MODAL_OPENED, { elementId: popupElement.id });
    }

    hidePopup(popupElement, onHidden = null) {
        if (!popupElement) return;

        const content = popupElement.querySelector('.modal-content');
        let callbackExecuted = false;

        const completeHide = () => {
            if (callbackExecuted) return; // 중복 실행 방지
            callbackExecuted = true;

            popupElement.style.display = 'none';
            popupElement.classList.add('hidden');

            // Remove from stack
            const index = this.activePopups.indexOf(popupElement);
            if (index > -1) {
                this.activePopups.splice(index, 1);
            }

            // [Safety Fix] 모든 팝업이 닫혔더라도, 시퀀스 락이 걸려있다면 잠금을 해제하지 않는다.
            if (this.activePopups.length === 0 && this.uiManager && this.sequenceLockCount <= 0) {
                this.logger.log(
                    'All popups closed and no active sequence. Force unlocking interaction.'
                );
                this.uiManager.setInteractionLocked(false);
            }

            if (onHidden) {
                onHidden();
            }

            // 팝업 닫힘 이벤트 발행 (애니메이션 완료 후 발행)
            eventBus.emit(EVENTS.UI.MODAL_CLOSED, { elementId: popupElement.id });
        };

        if (content) {
            content.classList.remove('pop-in');
            content.classList.remove('pop-out');

            // Timeout Fallback: iOS Safari에서 GSAP onComplete가 실행되지 않는 경우 대비
            const timeoutId = setTimeout(() => {
                this.logger.warn('GSAP 애니메이션 타임아웃, 강제로 completeHide 실행');
                gsap.set(content, { clearProps: 'transform,opacity' });
                completeHide();
            }, 1000); // 1초 타임아웃

            // GSAP Animation: Pop Out
            gsap.to(content, {
                scale: 0.8,
                opacity: 0,
                duration: 0.2,
                ease: 'power2.in',
                onComplete: () => {
                    clearTimeout(timeoutId); // 타임아웃 취소
                    // 다음 오픈을 위해 스타일 초기화 (선택 사항, fromTo를 사용하므로 필수는 아니지만 안전장치)
                    gsap.set(content, { clearProps: 'transform,opacity' });
                    completeHide();
                }
            });
        } else {
            completeHide();
        }
    }

    showModal(title, message, onConfirm, onCancel) {
        this.modalPopup.show({ title, message, onConfirm, onCancel });
    }

    hideModal() {
        this.modalPopup.hide();
    }

    /**
     * 시퀀스 락 설정 (팝업 흐름이 연속될 때 인터랙션 해제를 방지)
     * @param {boolean} locked
     */
    setSequenceLock(locked) {
        if (locked) {
            this.sequenceLockCount++;
            if (this.uiManager) this.uiManager.setInteractionLocked(true);
            this.logger.log(`Sequence Lock Acquired. Count: ${this.sequenceLockCount}`);
        } else {
            this.sequenceLockCount = Math.max(0, this.sequenceLockCount - 1);
            this.logger.log(`Sequence Lock Released. Count: ${this.sequenceLockCount}`);
            if (this.sequenceLockCount === 0 && this.activePopups.length === 0 && this.uiManager) {
                this.uiManager.setInteractionLocked(false);
            }
        }
    }

    /**
     * 이름 변경 전체 로직 (LeaderboardPopup에서 분리)
     * @param {string} currentName 현재 이름
     * @param {Function} [onSuccessCallback] 성공 시 실행할 콜백 (예: 리더보드 새로고침)
     * @param {boolean} [isFirstTime] 신규 유저 최초 설정 여부 (광고 없이 무료)
     * @returns {Promise<string|null>}
     */
    async handleNameChangeFlow(currentName, onSuccessCallback = null, isFirstTime = false) {
        this.logger.log(
            `[handleNameChangeFlow] Called with: currentName=${currentName}, isFirstTime=${isFirstTime}`
        );

        // 시퀀스 락 시작
        this.setSequenceLock(true);

        // Safety Unlock Timer (300s) - prevents permanent lock
        const safetyTimer = setTimeout(() => {
            if (this.sequenceLockCount > 0) {
                this.logger.error('Safety Timer triggered: Forcing Sequence Unlock.');
                this.sequenceLockCount = 0; // Force Reset
                if (this.uiManager) this.uiManager.setInteractionLocked(false);
            }
        }, 300000);

        try {
            AnalyticsManager.logEvent(AnalyticsEvents.NAME_CHANGE_CLICK);
            const userId = authManager.getUserId();

            if (!userId) {
                await this.systemPopup.showAlert('로그인이 필요합니다.');
                return null;
            }

            // 0. 이름 변경 횟수 확인
            const count = await authManager.getNameChangeCount();
            this.logger.log(`Change Count: ${count}`);

            // 1. 메시지 표시 (최초 1회만) 및 광고 로직
            const hasSeenGuide = localStorage.getItem(STORAGE_KEYS.HAS_SEEN_NAME_CHANGE_GUIDE);

            if (count === 0) {
                // 첫 변경 무료
                if (!hasSeenGuide) {
                    // 알림창 띄우지 않음 (요청사항 반영)
                    localStorage.setItem(STORAGE_KEYS.HAS_SEEN_NAME_CHANGE_GUIDE, 'true');
                }
            }

            // 2. 입력창 및 확인 루프
            let currentInput = currentName;
            const validator = (name) => validateUserName(name, currentName, localization);

            while (true) {
                this.logger.log('Showing Prompt...');
                const promptMessage = isFirstTime
                    ? localization
                        ? localization.get('first_name_setup_desc')
                        : '게임에 사용할 이름을 입력해주세요 (최대 20자)'
                    : localization
                      ? localization.get('name_change_desc')
                      : '새로운 이름을 입력해주세요 (최대 20자)';

                const inputName = await this.systemPopup.showPrompt(
                    promptMessage,
                    currentInput,
                    isFirstTime ? '이름 설정' : '이름 변경',
                    validator,
                    false,
                    20,
                    isFirstTime
                );
                this.logger.log(`Prompt Result: ${inputName}`);

                if (inputName === null) {
                    if (isFirstTime) continue;
                    return null;
                }

                await new Promise((resolve) => setTimeout(resolve, 300));

                const trimmedName = inputName.trim();
                if (trimmedName === currentName) {
                    if (isFirstTime) {
                        currentInput = trimmedName;
                        continue;
                    }
                    return null;
                }

                // 3. 확인 팝업
                let confirmMsg;
                if (isFirstTime) {
                    confirmMsg = localization
                        ? `${trimmedName}을(를) 게임 이름으로 사용하시겠습니까?`
                        : `${trimmedName} 을(를) 게임 이름으로 사용하시겠습니까?`;
                } else {
                    confirmMsg = localization
                        ? `${trimmedName}(으)로 이름을 변경하시겠습니까?`
                        : `${trimmedName} 로 이름을 변경하시겠습니까?`;
                }

                let useAdButton = false;
                if (!isFirstTime && count > 0) {
                    const paidNotice =
                        '<br><span style="color:#ffcc00; font-size:0.9em; display:block; margin-top:10px;">2회부터는 광고를 시청하고 닉네임을 수정할 수 있습니다.</span>';
                    confirmMsg += paidNotice;
                    useAdButton = true;
                }

                const isConfirmed = await this.systemPopup.showConfirm(
                    confirmMsg,
                    '확인',
                    useAdButton
                );
                this.logger.log(`Confirm Result: ${isConfirmed}`);

                if (isConfirmed) {
                    // 3.5 광고 시청
                    if (count > 0 && adsManager && !isFirstTime) {
                        const success = await adsManager.showRewardedAd('name');
                        if (!success) {
                            await this.systemPopup.showAlert(
                                localization
                                    ? localization.get('name_change_ad_failed')
                                    : '광고를 보지 않으면 이름을 변경할 수 없습니다.'
                            );
                            return null;
                        }
                    }

                    try {
                        this.logger.log('이름 변경 시작', { userId, newName: trimmedName });

                        let res;
                        if (CONFIG.testNewUserMode) {
                            this.logger.log('[TestMode] Skipping real name update.');
                            res = { success: true };
                        } else {
                            res = await authManager.updateName(trimmedName, currentName);
                        }

                        if (
                            res === true ||
                            (typeof res === 'object' && res !== null && res.success)
                        ) {
                            AnalyticsManager.logEvent(AnalyticsEvents.NAME_CHANGE_SUCCESS);

                            console.log('이름 변경 성공');
                            await new Promise((resolve) => setTimeout(resolve, 300));

                            await this.systemPopup.showAlert(
                                localization
                                    ? localization.get('name_change_success')
                                    : '이름이 변경되었습니다!'
                            );

                            if (onSuccessCallback) onSuccessCallback(trimmedName);

                            return trimmedName;
                        } else {
                            const errorMsg =
                                res && typeof res === 'object'
                                    ? res.error
                                    : '이름 변경 중 오류가 발생했습니다.';
                            this.logger.error(`이름 변경 서버 오류: ${errorMsg}`);
                            await this.systemPopup.showAlert(
                                errorMsg || '이름 변경 중 오류가 발생했습니다.'
                            );
                        }
                    } catch (e) {
                        this.logger.error('이름 변경 예외:', e);
                        await this.systemPopup.showAlert('서버 통신 중 오류가 발생했습니다.');
                    }
                    // finally block removed here as lock is managed by safeTimer/finally at method level
                } else {
                    this.logger.log('User cancelled confirmation, loop back');
                    currentInput = trimmedName;
                    await new Promise((resolve) => setTimeout(resolve, 300));
                    continue;
                }
            }
        } finally {
            clearTimeout(safetyTimer);
            this.setSequenceLock(false); // 시퀀스 종료 및 락 해제 시도
            this.logger.log('Name Change Flow Ended.');
        }
    }

    destroy() {
        const popups = [
            this.modalPopup,
            this.settingsPopup,
            this.leaderboardPopup,
            this.webViewPopup,
            this.consentPopup,
            this.systemPopup,
            this.dailyRewardPopup,
            this.rankRewardPopup
        ];

        popups.forEach((popup) => {
            if (popup && typeof popup.destroy === 'function') {
                popup.destroy();
            }
        });

        this.activePopups = [];
        this.uiManager = null;
        this.game = null;
    }
}
