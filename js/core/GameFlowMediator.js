import CONFIG from '../config/Config.js';
import { BaseManager } from './BaseManager.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import AnalyticsService from '../services/AnalyticsService.js';
import { AnalyticsEvents, SoundKeys } from '../config/Constants.js';
import { delay } from '../utils/AsyncUtils.js';
import DailyRewardPopup from '../ui/popups/DailyRewardPopup.js';
import RankRewardPopup from '../ui/popups/RankRewardPopup.js';

/**
 * GameFlowMediator.js
 * 게임 초기화 흐름을 관리하는 Mediator 클래스
 *
 * 책임:
 * - 약관 동의 흐름 처리
 * - 신규 유저 온보딩 (이름 설정)
 * - 보상 팝업 시퀀스 (Daily + Rank Reward)
 * - 시퀀스 락 관리 (팝업 연속 표시 시 인터랙션 잠금)
 */
export class GameFlowMediator extends BaseManager {
    /**
     * @param {import('./Game.js').default} game - Game 인스턴스
     * @param {import('../ui/managers/UIManager.js').default} uiManager - UIManager 인스턴스
     * @param {import('../services/AuthService.js').AuthService} authService - AuthService 인스턴스
     * @param {import('../managers/ShieldManager.js').default} shieldManager - ShieldManager 인스턴스
     */
    constructor(game, uiManager, authService, shieldManager) {
        super('GameFlowMediator');
        this.game = game;
        this.uiManager = uiManager;
        this.authService = authService;
        this.shieldManager = shieldManager;
    }

    /**
     * 전체 초기화 흐름 처리
     * Game.js의 init() 메서드에서 호출됨
     */
    async handleInitializationFlow() {
        const loadingScreen = document.getElementById('loading-screen');
        const isTossPlatform = CONFIG.PLATFORM === 'TOSS';

        if (!loadingScreen) {
            this.logger.warn('Loading screen not found, skipping initialization flow');
            return;
        }

        // 토스 플랫폼은 약관 동의 없이 바로 시작
        const alreadyConsented =
            !CONFIG.testNewUserMode &&
            (isTossPlatform || this.uiManager.popupManager.consentPopup.hasConsented());

        if (alreadyConsented) {
            await this.handleExistingUserFlow(loadingScreen);
        } else {
            await this.handleConsentFlow(loadingScreen);
        }

        // 팝업 초기화 (DOM 기반 팝업으로 원복)
        this.initializeRewardPopups();

        // 보상 팝업 자동 표시 (독립적으로 체크)
        const rewardsCheckConsented =
            !CONFIG.testNewUserMode &&
            (CONFIG.PLATFORM === 'TOSS' || this.uiManager.popupManager.consentPopup.hasConsented());

        if (rewardsCheckConsented) {
            this.logger.log('Consent checked, triggering first-time onboarding and rewards');

            // [Sequence Lock] 자동 로그인 흐름 시퀀스 락 시작
            this.uiManager.popupManager.setSequenceLock(true);

            try {
                // [NEW] 기존 유저 최초 이름 설정 (Toss/Google 기존 유저용)
                await this.handleFirstTimeOnboarding();

                // DailyReward와 RankReward를 독립적으로 체크
                await this.handleRewardsAutoShow(500);
            } finally {
                // [Sequence Lock] 자동 로그인 흐름 시퀀스 락 종료
                this.uiManager.popupManager.setSequenceLock(false);
            }
        }
    }

    /**
     * 기존 유저 자동 로그인 흐름
     * @param {HTMLElement} loadingScreen - 로딩 화면 요소
     */
    async handleExistingUserFlow(loadingScreen) {
        // 약관 동의 완료: 로그인 처리
        this.logger.log('Already consented. Performing auto-login.');
        await this.authService.login();
        await this.shieldManager.loadFromStorage();

        loadingScreen.classList.remove('is-initial');
        loadingScreen.classList.add('hidden'); // 로딩창 즉시 숨기기
        AnalyticsService.logEvent(AnalyticsEvents.LOADING_COMPLETE);

        this.game.screens.start.show(false); // First show: No animation
        AnalyticsService.logEvent(AnalyticsEvents.START_SCREEN_VIEW);
        this.game.soundManager.playBGM(SoundKeys.BGM_LOBBY);

        // [NEW] 기존 유저 중에서도 테스트 모드라면 온보딩 플로우(이름 설정) 강제 노출
        if (CONFIG.testNewUserMode) {
            this.logger.log('Test mode: Showing onboarding for already-consented path.');
            await this.handleFirstTimeOnboarding();
        }
    }

    /**
     * 약관 동의 흐름 처리
     * @param {HTMLElement} loadingScreen - 로딩 화면 요소
     */
    async handleConsentFlow(loadingScreen) {
        // 약관 미동의: 약관 팝업 표시
        AnalyticsService.logEvent(AnalyticsEvents.LOADING_COMPLETE);
        loadingScreen.classList.add('awaiting-consent');
        AnalyticsService.logEvent(AnalyticsEvents.CONSENT_VIEW);

        this.uiManager.popupManager.consentPopup.show(
            async () => {
                try {
                    // [Sequence Lock] 약관 동의 후 초기화 흐름 락 시작
                    this.uiManager.popupManager.setSequenceLock(true);

                    this.logger.log('Consent sequence: Step 1 (SFX/Loading Class)');
                    this.game.soundManager.playSFX('click');
                    loadingScreen.classList.remove('awaiting-consent');
                    loadingScreen.classList.remove('is-initial');
                    loadingScreen.classList.add('hidden'); // 로딩창 먼저 숨기기

                    // 약관 동의 후: 즉시 로그인 처리
                    this.logger.log('Consent approved. Performing auto-login.');
                    await this.authService.login();
                    await this.shieldManager.loadFromStorage();

                    this.logger.log('Consent sequence: Step 3 (Start Screen Show)');
                    this.game.screens.start.show(false); // First show: No animation
                    AnalyticsService.logEvent(AnalyticsEvents.START_SCREEN_VIEW);
                    this.game.soundManager.playBGM(SoundKeys.BGM_LOBBY);

                    // [NEW] 신규 유저 최초 이름 설정
                    this.logger.log('Consent sequence: Step 4 (On-boarding)');
                    await this.handleFirstTimeOnboarding();
                    this.logger.log('Consent sequence: Step 5 (Rewards)');

                    // 신규 유저도 약관 동의 후에는 보상을 확인해야 함
                    this.logger.log('New user consented. Checking for rewards.');
                    await this.handleRewardsAutoShow(800);
                } catch (err) {
                    this.logger.error('CRITICAL: Error in consent callback sequence!', err);
                } finally {
                    // [Safety] 시퀀스 종료 (항상 호출)
                    this.uiManager.popupManager.setSequenceLock(false);
                }
            },
            (url, title) => {
                this.uiManager.popupManager.webViewPopup.show(url, title);
            }
        );
    }

    /**
     * 신규 유저 최초 온보딩 (이름 설정)
     * 기존 유저에게는 영향 없음: name_change_count > 0인 경우 건너뜀
     */
    async handleFirstTimeOnboarding() {
        this.logger.log('[handleFirstTimeOnboarding] Entering onboarding flow...');

        try {
            // 신규 유저 판별: name_change_count와 기존 이름 유무 확인
            const nameChangeCount = await this.authService.getNameChangeCount();
            const existingName = supabaseManager.profile?.player_name;

            // 이름이 이미 설정되어 있고(널/Player가 아님) 변경 횟수가 0보다 크다면 스킵
            // 만약 변경 횟수가 0이라도 이미 유효한 태그가 있다면 스킵 로직 추가 (기존 유저 대응)
            const hasValidName =
                existingName && existingName !== 'Player' && existingName.trim().length > 0;

            this.logger.log(
                `[handleFirstTimeOnboarding] Name change count: ${nameChangeCount}, ValidName: ${hasValidName}, TestMode: ${CONFIG.testNewUserMode}`
            );

            if ((nameChangeCount > 0 || hasValidName) && !CONFIG.testNewUserMode) {
                this.logger.log(`User already has name or change count > 0. Skipping onboarding.`);
                return;
            }

            // 신규 유저: 이름 설정 필수 (취소 버튼 없음)
            this.logger.log('New user detected. Showing mandatory first-time name setup.');

            const currentName = supabaseManager.profile?.player_name || 'Player';
            const newName = await this.uiManager.popupManager.handleNameChangeFlow(
                currentName,
                null,
                true // isFirstTime = true (취소 버튼 숨김, 광고 없음)
            );

            if (newName) {
                this.logger.log(`First name set: ${newName}`);
                AnalyticsService.logEvent(AnalyticsEvents.FIRST_NAME_SET, { name: newName });
            } else {
                // isFirstTime일 때는 취소 버튼이 없으므로 이 경우는 발생하지 않아야 함
                this.logger.warn('First-time name setup returned null (unexpected)');
            }
        } catch (e) {
            this.logger.error('First-time onboarding failed:', e);
            // 에러 발생 시에도 계속 진행 (게임 플레이에 치명적이지 않음)
        }
    }

    /**
     * 보상 팝업 자동 표시 처리 (DailyReward와 RankReward 독립적으로 체크)
     * @param {number} delayTime - 지연 시간 (밀리초)
     */
    async handleRewardsAutoShow(delayTime = 0) {
        await delay(delayTime);

        this.logger.log('Checking both Daily and Rank rewards independently...');
        // [Sequence Lock] 보상 체크 시퀀스 락
        this.uiManager.popupManager.setSequenceLock(true);

        try {
            // DailyReward와 RankReward를 병렬로 체크
            const [dailyShown, rankChecked] = await Promise.all([
                this.checkAndShowDailyReward(),
                this.checkAndShowRankReward()
            ]);

            this.logger.log(`Daily shown: ${dailyShown}, Rank checked: ${rankChecked}`);
        } catch (e) {
            this.logger.error('Reward auto-show failed', e);
        } finally {
            // [Sequence Lock] 보상 체크 시퀀스 락 해제
            this.uiManager.popupManager.setSequenceLock(false);
        }
    }

    /**
     * DailyReward 체크 및 표시
     * @returns {Promise<boolean>}
     */
    async checkAndShowDailyReward() {
        if (!this.uiManager.popupManager.dailyRewardPopup) {
            return false;
        }

        try {
            const shown = await this.uiManager.popupManager.dailyRewardPopup.show();
            return shown;
        } catch (e) {
            this.logger.error('Daily reward check failed', e);
            return false;
        }
    }

    /**
     * RankReward 체크 및 표시
     * @returns {Promise<boolean>}
     */
    async checkAndShowRankReward() {
        const userId = this.authService.getUserId();
        if (!userId) {
            this.logger.log('No user ID for rank reward check');
            return false;
        }

        try {
            const status = await supabaseManager.getRankRewardStatus(userId);

            if (
                status &&
                !status.alreadyClaimed &&
                status.rewardCount > 0 &&
                this.uiManager.popupManager.rankRewardPopup
            ) {
                this.logger.log(
                    `Rank Reward found: rank ${status.rank}, count ${status.rewardCount}. Showing popup.`
                );
                this.uiManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
                await this.shieldManager.loadFromStorage();
                return true;
            } else {
                this.logger.log('No Rank Reward to show.');
                return false;
            }
        } catch (e) {
            this.logger.error('Rank reward check failed', e);
            return false;
        }
    }

    /**
     * 보상 팝업 초기화
     */
    initializeRewardPopups() {
        this.uiManager.popupManager.dailyRewardPopup = new DailyRewardPopup(
            this.uiManager.popupManager,
            this.shieldManager
        );

        this.uiManager.popupManager.rankRewardPopup = new RankRewardPopup(
            this.uiManager.popupManager
        );

        // 팝업 닫힘 콜백 설정 (독립적으로 동작)
        this.uiManager.popupManager.dailyRewardPopup.onHide = () => {
            this.logger.log('DailyRewardPopup hidden.');
        };

        this.uiManager.popupManager.rankRewardPopup.onHide = () => {
            this.logger.log('RankRewardPopup hidden.');
        };
    }
}

export default GameFlowMediator;
