import GameState from '../../states/GameState.js';
import CONFIG from '../../config/Config.js';
import { LoggerFactory } from '../../utils/LoggerFactory.js';

/**
 * 게임 UI 컨트롤러
 * 게임 UI 업데이트 및 플레이어 위치 계산을 담당합니다.
 */
export class GameUIController {
    constructor(game) {
        this.game = game;
        this.logger = LoggerFactory.create('GameUIController');
        this.isProcessingReward = false;
    }

    /**
     * 시작 버튼 상태 업데이트
     */
    updateStartButtonStatus() {
        if (this.game.screens.start) {
            this.game.screens.start.updateButtonStatus(this.game.localization);
        }
    }

    /**
     * 실드 UI 갱신
     */
    updateShieldUI() {
        this.game.shieldManager.updateUI();
    }

    /**
     * 모달 현지화 업데이트
     */
    updateModalLocalization() {
        const btnConfirm = document.getElementById('btn-modal-confirm');
        const btnCancel = document.getElementById('btn-modal-cancel');
        if (btnConfirm) btnConfirm.textContent = this.game.localization.get('btn_confirm');
        if (btnCancel) btnCancel.textContent = this.game.localization.get('btn_cancel');
    }

    /**
     * StartScreen 플레이어 위치를 계산하여 캐싱 (레이아웃 쓰레싱 방지)
     * 리사이즈 시 또는 초기화 시에만 호출
     */
    recalcStartScreenPosition() {
        const placeholder = document.getElementById('player-placeholder');
        if (placeholder) {
            const rect = placeholder.getBoundingClientRect();
            const canvasRect = this.game.canvas.getBoundingClientRect();

            if (canvasRect.width === 0 || canvasRect.height === 0) return null;

            // DOM 사각형 영역을 캔버스 좌표계로 스케일링
            const scaleX = this.game.canvas.width / canvasRect.width;
            const scaleY = this.game.canvas.height / canvasRect.height;

            // 캔버스 기준 Placeholder의 중앙 위치 계산
            let targetX = (rect.left - canvasRect.left + rect.width / 2) * scaleX;
            let targetY = (rect.top - canvasRect.top + rect.height / 2) * scaleY;

            // [Fix] 좌표 보정 로직 강화
            // rect.left가 0 이하이거나 targetX가 비정상적으로 작으면 UI가 아직 배치되지 않은 상태입니다.
            if (isNaN(targetX) || isNaN(targetY) || rect.left <= 0 || targetX <= 10) {
                // 위치를 잡을 수 없는 상태면 캐싱하지 않고 null 반환
                return null;
            }

            // 정상 범위일 때만 캐싱
            this.game.cachedStartPlayerX = targetX;
            this.game.cachedStartPlayerY = targetY;

            return { x: targetX, y: targetY };
        }
        return null;
    }

    /**
     * 시작 화면 플레이어 위치 업데이트 (부유 효과 포함)
     */
    updateStartScreenPlayerPosition() {
        if (this.game.state !== GameState.START) return;
        if (this.game.player.isLanding) return; // [추가] 랜딩 애니메이션 중에는 위치 업데이트 안 함

        let targetX = this.game.cachedStartPlayerX;
        let targetY = this.game.cachedStartPlayerY;

        // 캐싱된 좌표가 없으면 계산 시도 (애니메이션 중이거나 리사이즈 직후)
        if (targetX === undefined || targetY === undefined) {
            const pos = this.recalcStartScreenPosition();
            if (pos) {
                targetX = pos.x;
                targetY = pos.y;
            } else {
                return;
            }
        }

        if (targetX !== undefined && targetY !== undefined) {
            this.game.player.x = targetX;
            // Y좌표는 부유 효과(Floating)를 위해 현재 시간 기반 오프셋 적용
            const time = performance.now() / 1000;
            this.game.player.y = targetY + Math.sin(time * 2) * CONFIG.animation.floatingAmplitude;

            this.game.player.targetX = this.game.player.x;
            this.game.player.targetY = this.game.player.y;
        }
    }

    /**
     * 실드 획득 제안 팝업 표시
     */
    showShieldOfferModal() {
        this.game.uiManager.showModal(
            this.game.localization.get('modal_shield_title'),
            this.game.localization.get('modal_shield_message'),
            async () => {
                await this.handleShieldAdReward();
            },
            () => {
                this.game.soundManager.playSFX('click');
            }
        );
    }

    /**
     * 실드 광고 보상 처리
     */
    async handleShieldAdReward() {
        if (this.isProcessingReward) return;
        this.isProcessingReward = true;

        if (this.game.uiManager && this.game.uiManager.popupManager) {
            this.game.uiManager.popupManager.setSequenceLock(true);
        }

        const shieldManager = this.game.shieldManager;

        try {
            // 1. 쿨타임 체크 (UX를 위해 광고 시청 전 체크)
            const userId = this.game.authService.getUserId();
            if (userId && shieldManager.lastAdShieldTime) {
                if (shieldManager.isCooldownActive()) {
                    const timeText = shieldManager.getCooldownRemainingText();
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

            this.game.soundManager.playSFX('click');
            this.logger.log('Requesting shield ad...');

            const earned = await this.game.adService.showRewardedAd('shield');
            this.logger.log(`Ad result - earned: ${earned}`);

            if (earned) {
                this.logger.log('Processing shield reward...');
                // 광고 시청 전 실드 상태 저장 (자동 착용 판단용)
                const hadShieldsBefore = shieldManager.count > 0;

                // 2. ShieldManager를 통해 보상 지급 처리 (서버/로컬)
                await shieldManager.processAdReward(userId);

                // 200ms 동안 추가 처리 (사운드 연출 등) 시 대기
                await new Promise((resolve) => setTimeout(resolve, 200));

                // 실드 자동 활성화 (0개에서 1개가 된 경우에만)
                if (!hadShieldsBefore && shieldManager.count > 0) {
                    if (!shieldManager.isSelected) {
                        shieldManager.setSelected(true);
                        shieldManager.updateUI();
                    }
                }
                this.logger.log(`Shield reward complete. New count: ${shieldManager.count}`);
            } else {
                this.logger.warn('Ad was not earned (user cancelled or ad failed)');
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
}
