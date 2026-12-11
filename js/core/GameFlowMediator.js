import CONFIG from '../config/Config.js';
import { BaseManager } from './BaseManager.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import AnalyticsService from '../services/AnalyticsService.js';
import { AnalyticsEvents, SoundKeys } from '../config/Constants.js';
import { delay } from '../utils/AsyncUtils.js';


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
     */
    constructor(game, uiManager, authService) {
        super('GameFlowMediator');
        this.game = game;
        this.uiManager = uiManager;
        this.authService = authService;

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
            // 기존 유저 최초 이름 설정 체크 (Toss 등 기존 유저 대응)
            this.uiManager.popupManager.setSequenceLock(true);
            try {
                await this.handleFirstTimeOnboarding();
            } finally {
                this.uiManager.popupManager.setSequenceLock(false);
            }
        } else {
            await this.handleConsentFlow(loadingScreen);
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

                    this.logger.log('Consent sequence: Step 3 (Start Screen Show)');
                    this.game.screens.start.show(false); // First show: No animation
                    AnalyticsService.logEvent(AnalyticsEvents.START_SCREEN_VIEW);
                    this.game.soundManager.playBGM(SoundKeys.BGM_LOBBY);

                    // [NEW] 신규 유저 최초 이름 설정
                    this.logger.log('Consent sequence: Step 4 (On-boarding)');
                    await this.handleFirstTimeOnboarding();
                    this.logger.log('Consent sequence: Step 5 (Rewards)');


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
            const nameChangeCount = await this.authService.getNameChangeCount();
            const existingName = supabaseManager.profile?.player_name;
            const currentUserId = this.authService.getUserId();

            // 이름이 userId 형태(전체 또는 8자리 이상 접두사)인 경우 유효한 닉네임이 아님
            const isUserIdLike =
                Boolean(currentUserId &&
                existingName &&
                (existingName === currentUserId ||
                    (currentUserId.toLowerCase().startsWith(existingName.toLowerCase()) && existingName.length >= 8)));

            // 이름이 이미 설정되어 있고(널/Player/userId가 아님) 변경 횟수가 0보다 크다면 스킵
            // 만약 변경 횟수가 0이라도 이미 유효한 태그가 있다면 스킵 로직 추가 (기존 유저 대응)
            const hasValidName =
                existingName &&
                existingName !== 'Player' &&
                !isUserIdLike &&
                existingName.trim().length > 0;

            this.logger.log(
                `[handleFirstTimeOnboarding] Name change count: ${nameChangeCount}, ValidName: ${hasValidName}, TestMode: ${CONFIG.testNewUserMode}`
            );

            if ((nameChangeCount > 0 || hasValidName) && !CONFIG.testNewUserMode) {
                this.logger.log(`User already has name or change count > 0. Skipping onboarding.`);
                return;
            }

            // 신규 유저: 이름 설정 필수 (취소 버튼 없음)
            this.logger.log('New user detected. Showing mandatory first-time name setup.');

            const currentName =
                (!existingName || existingName === 'Player' || isUserIdLike)
                    ? 'Player'
                    : existingName;
            const newName = await this.uiManager.popupManager.handleNameChangeFlow(
                currentName,
                null,
                true // isFirstTime = true (취소 버튼 숨김, 광고 없음)
            );

            if (newName) {
                this.logger.log(`First name set: ${newName}`);
                AnalyticsService.logEvent(AnalyticsEvents.FIRST_NAME_SET, { name: newName });

                // 팝업 닫힘 애니메이션 완료 후 가이드 팝업을 안전하게 띄우기 위한 딜레이
                await new Promise((resolve) => setTimeout(resolve, 350));

                // 신규 유저 게임 가이드 온보딩 팝업 표시
                const guideTitle = this.localization
                    ? this.localization.get('onboarding_guide_title')
                    : '게임 안내';
                const guideMsg = this.localization
                    ? this.localization.get('onboarding_guide_msg')
                    : '🚀 화면을 드래그하여 쏟아지는 총알을 피하세요!<br><br>🛡️ 로비에서 실드를 장착하면 1회 피격을 방어합니다.<br><br>⚡ 에너지는 최대 5개이며 20분마다 충전됩니다.<br><br>🎯 매일 자정에 오늘의 미션이 바뀌고, 완료하면 코인을 받아 실드를 살 수 있어요.';
                await this.uiManager.popupManager.systemPopup.showAlert(guideMsg, guideTitle);
            } else {
                // isFirstTime일 때는 취소 버튼이 없으므로 이 경우는 발생하지 않아야 함
                this.logger.warn('First-time name setup returned null (unexpected)');
            }
        } catch (e) {
            this.logger.error('First-time onboarding failed:', e);
            // 에러 발생 시에도 계속 진행 (게임 플레이에 치명적이지 않음)
        }
    }


}

export default GameFlowMediator;
