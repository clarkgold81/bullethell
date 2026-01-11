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

            // [Fix] 좌표가 비정상적(음수 등)으로 계산될 경우의 방어 코드
            // 브라우저 레이아웃 계산 시점에 따라 rect 값이 0으로 나오거나
            // transform scale 영향으로 음수가 나올 수 있음 (로그 분석 결과 x=-360 현상 발견)
            if (targetX <= 0 || targetX >= this.game.canvas.width || isNaN(targetX)) {
                this.logger.warn(
                    `Invalid Start Player X detected: ${targetX}. Resetting to center.`
                );
                targetX = this.game.canvas.width / 2;
            }
            if (targetY <= 0 || targetY >= this.game.canvas.height || isNaN(targetY)) {
                targetY = this.game.canvas.height / 2;
            }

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

        // 캐싱된 좌표가 없으면 계산 시도
        if (
            this.game.cachedStartPlayerX === undefined ||
            this.game.cachedStartPlayerY === undefined
        ) {
            const pos = this.recalcStartScreenPosition();
            if (!pos) return; // 계산 실패 시 다음 프레임 기약
        }

        if (
            this.game.cachedStartPlayerX !== undefined &&
            this.game.cachedStartPlayerY !== undefined
        ) {
            this.game.player.x = this.game.cachedStartPlayerX;
            // Y좌표는 부유 효과(Floating)를 위해 현재 시간 기반 오프셋 적용
            const time = performance.now() / 1000;
            this.game.player.y =
                this.game.cachedStartPlayerY +
                Math.sin(time * 2) * CONFIG.animation.floatingAmplitude;

            this.game.player.targetX = this.game.player.x;
            this.game.player.targetY = this.game.player.y;
        }
    }

    /**
     * 실드 획득 제안 팝업 표시
     */
    showShieldOfferModal() {
        this.game.shieldManager.showOfferModal();
    }

    /**
     * 실드 광고 보상 처리
     */
    async handleShieldAdReward() {
        try {
            await this.game.shieldManager.handleAdReward();
        } catch (error) {
            this.logger.error('Failed to handle shield ad reward', error);
        }
    }
}
