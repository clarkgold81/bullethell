import Star from '../entities/Star.js';
import CONFIG from '../config/Config.js';
import gsap from 'gsap';
import { BaseManager } from '../core/BaseManager.js';

/**
 * 배경 관리 클래스
 * Canvas 별들과 HTML 별 요소 애니메이션을 관리합니다.
 */

export default class BackgroundManager extends BaseManager {
    constructor(width, height) {
        super('BackgroundManager');
        this.width = width;
        this.height = height;
        this.stars = [];

        // 메모리 최적화: 프레임마다 Map/배열 생성 방지
        this.alphaGroups = new Map();
        this.fillStyleCache = new Map();

        // HTML 관련 캐시 제거 (Canvas로 이관 예정)
        this.htmlStars1 = null;
        this.htmlStars2 = null;
        this.starAnimations = [];

        // 성운(Nebula) 전용 상태
        this.nebulaCanvas = null;
        this.nebulaRotation = 0;
        this.nebulaWanderX = 0;
        this.nebulaWanderY = 0;
        this.nebulaEnabled = true; // 성운 표시 여부

        this.initStars();
        this._initNebula(); // 성운 프리렌더링 초기화
        // this.initHTMLStarAnimations(); // 제거 예정
    }

    _initNebula() {
        // 초대형 오프스크린 캔버스 생성 (성운은 부드러워야 하므로 해상도는 낮아도 됨)
        const size = 1024;
        this.nebulaCanvas = document.createElement('canvas');
        this.nebulaCanvas.width = size;
        this.nebulaCanvas.height = size;
        const ctx = this.nebulaCanvas.getContext('2d');

        // 1. Cyan Nebula (Layer 1)
        this._drawNebulaCloud(ctx, size * 0.5, size * 0.5, size * 0.4, 'rgba(0, 242, 255, 0.2)');
        // 2. Blue Nebula (Layer 2)
        this._drawNebulaCloud(ctx, size * 0.7, size * 0.3, size * 0.5, 'rgba(40, 100, 255, 0.15)');
        // 3. Pink Nebula (Layer 3)
        this._drawNebulaCloud(ctx, size * 0.3, size * 0.7, size * 0.45, 'rgba(255, 0, 128, 0.1)');
        // 4. Red Nebula (Layer 4)
        this._drawNebulaCloud(ctx, size * 0.24, size * 0.3, size * 0.48, 'rgba(255, 36, 66, 0.16)');
    }

    _drawNebulaCloud(ctx, x, y, radius, color) {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
    }

    initStars() {
        this.stars = [];
        for (let i = 0; i < CONFIG.particleCount; i++) {
            this.stars.push(new Star(this.width, this.height));
        }
    }

    initHTMLStarAnimations() {
        // HTML 별 요소 가져오기
        this.htmlStars1 = document.querySelector('.stars1');
        this.htmlStars2 = document.querySelector('.stars2');

        // GSAP 애니메이션: twinkle 효과
        if (this.htmlStars1) {
            const twinkle1 = gsap.to(this.htmlStars1, {
                opacity: 1,
                scale: 1.1,
                duration: 2,
                repeat: -1,
                yoyo: true,
                ease: 'power1.inOut',
                startAt: { opacity: 0.4, scale: 1 }
            });
            this.starAnimations.push(twinkle1);
        }

        if (this.htmlStars2) {
            const twinkle2 = gsap.to(this.htmlStars2, {
                opacity: 1,
                scale: 1.1,
                duration: 3,
                repeat: -1,
                yoyo: true,
                ease: 'power1.inOut',
                startAt: { opacity: 0.4, scale: 1 }
            });
            this.starAnimations.push(twinkle2);
        }
    }

    update(baseSpeed, timeScale = 1.0, playerPos = null) {
        // 성운 애니메이션 (TimeScale 적용)
        this.nebulaRotation += 0.0005 * timeScale;
        this.nebulaWanderX = Math.sin(this.nebulaRotation * 0.7) * 50;
        this.nebulaWanderY = Math.cos(this.nebulaRotation * 0.5) * 50;

        // 1. Calculate Parallax Offsets if player position is available
        let nx = 0;
        let ny = 0;

        if (playerPos) {
            nx = (playerPos.x / this.width) * 2 - 1;
            ny = (playerPos.y / this.height) * 2 - 1;
        }

        const moveAmount = baseSpeed * timeScale;
        const starsLen = this.stars.length;
        for (let i = 0; i < starsLen; i++) {
            this.stars[i].update(this.height, moveAmount, timeScale, nx, ny);
        }
    }

    draw(ctx) {
        // [추가] 성운 라이트 드로잉 (가장 먼저) - nebulaEnabled 체크
        if (this.nebulaEnabled && this.nebulaCanvas) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = 0.8;

            // 프리렌더링된 성운을 화면 중앙부에 크게 그림 (Parallax 포함)
            const drawSize = Math.max(this.width, this.height) * 2.0;
            ctx.translate(
                this.width / 2 + this.nebulaWanderX,
                this.height / 2 + this.nebulaWanderY
            );
            ctx.rotate(this.nebulaRotation);
            ctx.drawImage(this.nebulaCanvas, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
            ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
        }

        const len = this.stars.length;
        if (len === 0) return;

        // [메모리 최적화] 기존 그룹 초기화
        const alphaGroups = this.alphaGroups;
        alphaGroups.forEach((arr) => (arr.length = 0));

        // 알파값별로 그룹화
        for (let i = 0; i < len; i++) {
            const star = this.stars[i];
            const alphaKey = (star.alpha * 10) | 0; // optimized Math.round for positive numbers

            let group = alphaGroups.get(alphaKey);
            if (!group) {
                group = [];
                alphaGroups.set(alphaKey, group);
            }
            group.push(star);
        }

        // 배치 렌더링
        for (const [alpha, stars] of alphaGroups.entries()) {
            if (stars.length === 0) continue;

            let fillStyle = this.fillStyleCache.get(alpha);
            if (!fillStyle) {
                fillStyle = `rgba(255, 255, 255, ${alpha / 10})`;
                this.fillStyleCache.set(alpha, fillStyle);
            }

            ctx.fillStyle = fillStyle;
            ctx.beginPath();
            for (let i = 0; i < stars.length; i++) {
                stars[i].draw(ctx);
            }
            ctx.fill();
        }
    }

    resize(width, height) {
        this.width = width;
        this.height = height;

        for (let star of this.stars) {
            if (star.y > height) {
                star.y = Math.random() * height;
                star.x = Math.random() * width;
            }
        }
    }

    destroy() {
        // GSAP 애니메이션 정리 (기존 명칭 유지)
        if (this.starAnimations) {
            this.starAnimations.forEach((anim) => {
                if (anim && typeof anim.kill === 'function') anim.kill();
            });
        }
        this.starAnimations = [];

        // 성운 캔버스 정리
        this.nebulaCanvas = null;

        // Canvas 별 정리
        this.stars = [];
        this.alphaGroups.clear();
        this.fillStyleCache.clear();
    }
}
