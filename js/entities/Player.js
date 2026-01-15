import CONFIG from '../config/Config.js';
import PlayerRenderer from './PlayerRenderer.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';

/**
 * 플레이어 엔터티
 * 플레이어의 위치, 상태, 업데이트 로직을 관리합니다.
 */
export default class Player {
    constructor() {
        this.logger = LoggerFactory.create('Player');
        this.renderer = new PlayerRenderer();
        this.isLanding = false; // [추가] 랜딩 애니메이션 진행 여부
        this.reset();
    }

    reset() {
        this.x = CONFIG.canvasWidth / 2;
        this.y = CONFIG.canvasHeight - CONFIG.gameplay.playerStartYOffset;
        this.targetX = CONFIG.canvasWidth / 2;
        this.targetY = CONFIG.canvasHeight - CONFIG.gameplay.playerStartYOffset;

        // 무적 관련 속성 초기화
        this.isInvincible = false;
        this.invincibleTimer = 0;
        this.blinkAlpha = 1;
        this.isShieldActive = false;
        this.vx = 0;
        this.vy = 0;
        this.isLanding = false; // 리셋 시 플래그 초기화

        // 렌더러 가시성 초기화
        if (this.renderer && typeof this.renderer.setVisible === 'function') {
            this.renderer.setVisible(true);
        }
    }

    /**
     * 플레이어가 위에서 떨어지면서 랜딩하는 애니메이션
     * @param {number} duration - 애니메이션 지속 시간 (ms)
     */
    animateLanding(duration = 600) {
        this.isLanding = true; // 애니메이션 시작
        const startY = -100; // 화면 위에서 시작
        const endY = this.targetY;
        const startTime = performance.now();

        const animate = () => {
            // 이미 다른 상태로 전환되었거나 리셋되었다면 중단
            if (!this.isLanding) return;

            const elapsed = performance.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);

            // Ease-out-back 효과 (살짝 튕기는 느낌)
            const easeOutBack = (t) => {
                const c1 = 1.70158;
                const c3 = c1 + 1;
                return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
            };

            const easedProgress = easeOutBack(progress);
            this.y = startY + (endY - startY) * easedProgress;

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                this.y = endY;
                this.isLanding = false; // 애니메이션 완료
            }
        };

        animate();
    }

    setInvincible(value, duration = 0) {
        this.isInvincible = value;
        if (value && duration > 0) {
            this.invincibleTimer = duration; // 초 단위 대신 밀리초 단위로 받을지 고민되지만, dt가 ms라면 ms로 통일. 위에서 3000ms로 넘길 예정
        } else {
            this.invincibleTimer = 0;
            this.blinkAlpha = 1;
        }
    }

    update(dt, timeScale) {
        // Adjust LERP factor for timeScale (Frame independent)
        // Formula: factor = 1 - (1 - baseFactor) ^ timeScale
        const adjustedLerp = 1 - Math.pow(1 - CONFIG.gameplay.playerLerp, timeScale);

        // Linear Interpolation (Lerp) for smooth movement
        this.vx = (this.targetX - this.x) * adjustedLerp;
        this.vy = (this.targetY - this.y) * adjustedLerp;

        this.x += this.vx;
        this.y += this.vy;

        // 무적 타이머 업데이트
        if (this.isInvincible && this.invincibleTimer > 0) {
            this.invincibleTimer -= dt;

            if (this.invincibleTimer <= 0) {
                this.isInvincible = false;
                this.blinkAlpha = 1;
            } else {
                // 남은 시간에 반비례하여 깜빡임 속도 증가
                // 예: 3초 남았을 땐 천천히, 0.5초 남았을 땐 매우 빠르게
                // 주파수(freq)를 시간의 역수로 설정

                // 남은 시간이 적을수록 freq가 커짐 (최소 5, 최대 30 정도)
                const freq = 5 + (3000 - this.invincibleTimer) / 100;

                // 마지막 1초 동안 특히 더 빠르게
                // 투명도 조절 (Alpha 0 ~ 1)
                // Math.sin 결과(-1~1)를 0~1 범위로 변환

                // 남은 시간이 1초 미만일 때 더 빠르게 깜빡임
                if (this.invincibleTimer < 1000) {
                    this.blinkAlpha = (Math.sin(performance.now() * 0.03) + 1) / 2; // 0 ~ 1
                } else {
                    this.blinkAlpha = (Math.sin(performance.now() * 0.01) + 1) / 2; // 0 ~ 1
                }
            }
        } else {
            this.blinkAlpha = 1;
        }
    }

    /**
     * 사용할 렌더러를 설정합니다. (Canvas 또는 Pixi)
     */
    setRenderer(renderer) {
        this.renderer = renderer;
    }

    draw(ctx, scale = 1.0, shieldOverride = null) {
        const shieldValue = shieldOverride !== null ? shieldOverride : this.isShieldActive;

        if (this.renderer.isPixi) {
            // Pixi 렌더러는 ctx를 사용하지 않음
            /** @type {any} */ (this.renderer).draw(
                this.x,
                this.y,
                this.isInvincible,
                this.blinkAlpha,
                scale,
                shieldValue
            );
        } else {
            // Canvas 2D 렌더러
            this.renderer.draw(
                ctx,
                this.x,
                this.y,
                this.isInvincible,
                this.blinkAlpha,
                scale,
                shieldValue
            );
        }
    }
}
