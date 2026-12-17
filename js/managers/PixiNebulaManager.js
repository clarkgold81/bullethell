import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';
import { BaseManager } from '../core/BaseManager.js';

/**
 * Pixi.js 기반 성운 관리자
 * 3개의 성운 레이어를 WebGL로 렌더링합니다.
 */
export default class PixiNebulaManager extends BaseManager {
    constructor(pixiApp, width, height, gameLayer = null) {
        super('PixiNebulaManager');
        this.app = pixiApp;
        this.width = width;
        this.height = height;

        // 성운 컨테이너
        this.container = new PIXI.Container();
        this.container.label = 'NebulaContainer';
        this.container.isRenderGroup = true; // [Opt] v8 Render Group

        // gameLayer가 있으면 그곳에, 없으면 stage에 추가 (하위 호환)
        const targetLayer = gameLayer || this.app.stage;
        targetLayer.addChildAt(this.container, 0); // 가장 뒤에 배치

        // 성운 스프라이트들
        this.nebulaSprites = [];

        this._createNebulas();
        this._startAnimations();
    }

    _createNebulas() {
        const size = 1024;

        // 4개의 성운 레이어 정의 (Cyan / Blue / Pink / Red)
        const nebulas = [
            { x: 0.5, y: 0.5, radius: 0.4, color: 'rgba(0, 242, 255, 0.2)', scale: 2.0 }, // Cyan
            { x: 0.7, y: 0.3, radius: 0.5, color: 'rgba(40, 100, 255, 0.15)', scale: 2.2 }, // Blue
            { x: 0.3, y: 0.7, radius: 0.45, color: 'rgba(255, 0, 128, 0.1)', scale: 2.1 }, // Pink
            { x: 0.24, y: 0.3, radius: 0.48, color: 'rgba(255, 36, 66, 0.16)', scale: 2.15 } // Red
        ];

        nebulas.forEach((nebula, index) => {
            // 오프스크린 캔버스로 성운 텍스처 생성
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');

            // 방사형 그라디언트로 성운 그리기
            const grad = ctx.createRadialGradient(
                nebula.x * size,
                nebula.y * size,
                0,
                nebula.x * size,
                nebula.y * size,
                nebula.radius * size
            );
            grad.addColorStop(0, nebula.color);
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, size, size);

            // Pixi 텍스처 생성
            const texture = PIXI.Texture.from(canvas);
            const sprite = new PIXI.Sprite(texture);

            // 위치 설정 (화면 중앙)
            sprite.anchor.set(0.5);
            sprite.x = this.width / 2;
            sprite.y = this.height / 2;

            // 크기 설정
            const drawSize = Math.max(this.width, this.height) * nebula.scale;
            sprite.width = drawSize;
            sprite.height = drawSize;

            // BlendMode: screen (Canvas의 globalCompositeOperation = 'screen'과 동일)
            sprite.blendMode = 'screen';
            sprite.alpha = 0.8;

            this.container.addChild(sprite);
            this.nebulaSprites.push(sprite);
        });
    }

    _startAnimations() {
        // 각 성운에 서로 다른 회전 및 이동 애니메이션 적용
        this.nebulaSprites.forEach((sprite, index) => {
            // 회전 애니메이션 (각각 다른 속도)
            const rotationDuration = 200 + index * 50; // 200s, 250s, 300s
            gsap.to(sprite, {
                rotation: Math.PI * 2,
                duration: rotationDuration,
                repeat: -1,
                ease: 'none'
            });

            // 위치 이동 애니메이션 (wandering effect)
            const wanderRange = 100 + index * 20;
            const wanderDuration = 30 + index * 10;

            gsap.to(sprite, {
                x: `+=${wanderRange}`,
                y: `+=${wanderRange * 0.7}`,
                duration: wanderDuration,
                repeat: -1,
                yoyo: true,
                ease: 'sine.inOut'
            });
        });
    }

    update(dt) {
        // GSAP이 애니메이션을 처리하므로 별도 업데이트 불필요
        // 필요시 추가 로직 작성 가능
    }

    resize(width, height) {
        this.width = width;
        this.height = height;

        // 스프라이트 위치 재조정
        this.nebulaSprites.forEach((sprite, index) => {
            const scale = [2.0, 2.2, 2.1][index];
            const drawSize = Math.max(width, height) * scale;
            sprite.x = width / 2;
            sprite.y = height / 2;
            sprite.width = drawSize;
            sprite.height = drawSize;
        });
    }

    destroy() {
        // GSAP 애니메이션 정리
        this.nebulaSprites.forEach((sprite) => {
            gsap.killTweensOf(sprite);
            sprite.destroy({ texture: true, baseTexture: true });
        });

        this.nebulaSprites = [];

        if (this.container) {
            this.container.destroy({ children: true });
            this.container = null;
        }
    }
}
