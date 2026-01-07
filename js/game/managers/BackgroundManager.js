import Star from '../../entities/Star.js';
import CONFIG from '../../config/Config.js';
import gsap from 'gsap';

/**
 * 배경 관리 클래스
 * Canvas 별들과 HTML 별 요소 애니메이션을 관리합니다.
 */

export default class BackgroundManager {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.stars = [];

        // 메모리 최적화: 프레임마다 Map/배열 생성 방지
        this.alphaGroups = new Map();
        this.fillStyleCache = new Map();

        // HTML 별 요소
        this.htmlStars1 = null;
        this.htmlStars2 = null;
        this.starAnimations = [];

        this.initStars();
        this.initHTMLStarAnimations();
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
        // 1. Calculate Parallax Offsets if player position is available
        let nx = 0;
        let ny = 0;

        if (playerPos) {
            // Normalize player position to -1 ~ 1 range
            nx = (playerPos.x / this.width) * 2 - 1;
            ny = (playerPos.y / this.height) * 2 - 1;
        }

        // 2. Particle Stars Update (Use calculated nx, ny)
        const moveAmount = baseSpeed * timeScale;
        const starsLen = this.stars.length;
        for (let i = 0; i < starsLen; i++) {
            this.stars[i].update(this.height, moveAmount, timeScale, nx, ny);
        }

        // 3. (Removed) Parallax Background Layers via DOM manipulation
        // DOM Style 변경은 모바일 웹뷰에서 심각한 플리커링과 성능 저하를 유발하므로 제거함.
        // 배경 효과는 Canvas 내의 별(Star) 렌더링으로 대체.
    }

    draw(ctx) {
        const len = this.stars.length;
        if (len === 0) return;

        // [메모리 최적화] 기존 그룹 초기화 (Map 재사용)
        const alphaGroups = this.alphaGroups;

        // 기존 배열들 비우기 (새 배열 생성하지 않음)
        alphaGroups.forEach((arr) => (arr.length = 0));

        // 알파값별로 그룹화
        for (let i = 0; i < len; i++) {
            const star = this.stars[i];
            const alphaKey = Math.round(star.alpha * 10) / 10;

            let group = alphaGroups.get(alphaKey);
            if (!group) {
                group = [];
                alphaGroups.set(alphaKey, group);
            }
            group.push(star);
        }

        // 각 알파 그룹별로 배치 렌더링 (Map.entries() 사용)
        for (const [alpha, stars] of alphaGroups.entries()) {
            if (stars.length === 0) continue;

            // [메모리 최적화] fillStyle 문자열 캐싱
            let fillStyle = this.fillStyleCache.get(alpha);
            if (!fillStyle) {
                fillStyle = `rgba(255, 255, 255, ${alpha})`;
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

        // 리사이즈로 인해 화면 밖으로 나간 별들을 화면 내에 랜덤하게 재배치하여 뭉침 현상 방지
        for (let star of this.stars) {
            if (star.y > height) {
                star.y = Math.random() * height;
                star.x = Math.random() * width;
            }
        }
    }

    destroy() {
        // GSAP 애니메이션 정리
        this.starAnimations.forEach((anim) => anim.kill());
        this.starAnimations = [];

        if (this.htmlStars1) gsap.killTweensOf(this.htmlStars1);
        if (this.htmlStars2) gsap.killTweensOf(this.htmlStars2);

        // Canvas 별 정리
        this.stars = [];
        this.alphaGroups.clear();
        this.fillStyleCache.clear();
    }
}
