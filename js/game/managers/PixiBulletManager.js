import * as PIXI from 'pixi.js';
import CONFIG from '../../config/Config.js';
import ObjectPool from '../../utils/ObjectPool.js';

/**
 * Pixi.js 기반 총알 관리 클래스 (최적화 버전)
 * WebGL 렌더링을 통해 수천 개의 총알을 60fps로 처리합니다.
 *
 * 최적화 포인트:
 * 1. Sprite 재사용 풀 (새 Sprite 생성 비용 제거)
 * 2. Batch 렌더링 최적화 (동일 텍스처 그룹화)
 * 3. Transform 업데이트 최소화
 * 4. Texture Atlas 사전 생성
 * 5. Container 계층 구조 최적화
 */
export default class PixiBulletManager {
    constructor(pixiApp) {
        this.app = pixiApp;
        this.bullets = []; // 활성 총알 데이터 배열

        // Main Container: 총알들을 그룹화
        this.container = new PIXI.Container();
        this.container.label = 'BulletsContainer';
        this.container.sortableChildren = false; // 정렬 비활성화 (성능 향상)

        // [Fix] GameLayer에 추가하여 카메라 변환(줌/흔들림)을 따르도록 설정
        const gameLayer = this.app.stage.getChildByLabel('GameLayer');
        if (gameLayer) {
            gameLayer.addChild(this.container);
        } else {
            this.app.stage.addChild(this.container);
        }

        // [최적화 1] Sprite Pool: Sprite 객체 재사용
        this.spritePool = [];
        this.SPRITE_POOL_SIZE = 500; // 사전 할당 크기

        // [최적화 2] Bullet Data Pool
        this.pool = new ObjectPool(
            () => ({
                x: 0,
                y: 0,
                dx: 0,
                dy: 0,
                radius: 0,
                color: '',
                sprite: null
            }),
            (b, x, y, dx, dy, radius, color) => {
                b.x = x;
                b.y = y;
                b.dx = dx;
                b.dy = dy;
                b.radius = radius;
                b.color = color;
            },
            200
        );

        // [최적화 3] Texture Atlas: 모든 색상 텍스처 사전 생성
        this.textures = new Map();
        this.BASE_RADIUS = 20;

        // 게임에서 사용하는 총알 색상들을 미리 생성
        this._preloadTextures();

        // [최적화 4] 성능 모니터링
        this._bulletCount = 0;
        this._frameCount = 0;

        this._log('PixiBulletManager initialized');
    }

    /**
     * [최적화 3] 총알 텍스처 사전 생성
     * 게임 시작 시 모든 색상의 텍스처를 미리 만들어 런타임 부하 제거
     */
    _preloadTextures() {
        // CONFIG에서 사용하는 총알 색상들
        const colors = [
            0x00f2ff, // cyan (primary)
            0xff0055, // pink (danger)
            0xff9900, // orange (warning)
            0xbf00ff // purple (homing)
        ];

        colors.forEach((color) => {
            this._createBulletTexture(color);
        });

        this._log(`Preloaded ${colors.length} bullet textures`);
    }

    /**
     * 총알 텍스처 생성 (색상별로 캐싱)
     */
    _createBulletTexture(color) {
        if (this.textures.has(color)) {
            return this.textures.get(color);
        }

        const r = this.BASE_RADIUS;
        const size = r * 4;

        // Graphics로 총알 그리기
        const graphics = new PIXI.Graphics();

        // 1. Glow (투명한 큰 원)
        graphics.circle(size / 2, size / 2, r * 1.6);
        graphics.fill({ color: color, alpha: 0.3 });

        // 2. Main Body
        graphics.circle(size / 2, size / 2, r);
        graphics.fill({ color: color });

        // 3. White Core
        graphics.circle(size / 2, size / 2, r * 0.6);
        graphics.fill({ color: 0xffffff });

        // [최적화] generateTexture 옵션 설정
        const texture = this.app.renderer.generateTexture({
            target: graphics,
            resolution: 2, // 레티나 디스플레이 대응
            antialias: true
        });

        this.textures.set(color, texture);
        graphics.destroy();

        return texture;
    }

    /**
     * 모든 총알 제거
     */
    reset() {
        // [최적화 1] Sprite를 파괴하지 않고 풀로 반환
        for (let i = 0; i < this.bullets.length; i++) {
            const b = this.bullets[i];
            if (b.sprite) {
                b.sprite.visible = false; // 숨기기만 함
                this.container.removeChild(b.sprite);
                this.spritePool.push(b.sprite); // 재사용 풀에 반환
                b.sprite = null;
            }
            this.pool.release(b);
        }
        this.bullets = [];
        this._bulletCount = 0;
    }

    /**
     * [최적화 1] Sprite 풀에서 가져오거나 새로 생성
     */
    _getSprite(texture) {
        let sprite;

        if (this.spritePool.length > 0) {
            // 풀에서 재사용
            sprite = this.spritePool.pop();
            sprite.texture = texture;
            sprite.visible = true;
        } else {
            // 새로 생성 (풀이 비었을 때만)
            sprite = new PIXI.Sprite(texture);
            sprite.anchor.set(0.5);
        }

        return sprite;
    }

    /**
     * 총알 생성
     */
    spawn(x, y, dx, dy, radius, color) {
        const bullet = this.pool.get(x, y, dx, dy, radius, color);

        // 색상 변환 및 텍스처 가져오기
        const colorHex = this._colorStringToHex(color);
        const texture = this._createBulletTexture(colorHex);

        // [최적화 1] Sprite 풀에서 가져오기
        bullet.sprite = this._getSprite(texture);

        // [최적화 5] 상태 한 번에 설정 (set 메서드 사용)
        bullet.sprite.position.set(x, y);

        const scale = radius / this.BASE_RADIUS;
        bullet.sprite.scale.set(scale);

        this.container.addChild(bullet.sprite);
        this.bullets.push(bullet);
        this._bulletCount++;
    }

    /**
     * 총알 업데이트
     */
    update(dt, player, onHit, timeScale = 1.0) {
        const playerRadius = CONFIG.playerSize / 2;

        // [최적화] 역순 순회로 splice 비용 최소화 (기존 유지)
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];

            // 위치 업데이트
            b.x += b.dx * timeScale;
            b.y += b.dy * timeScale;

            // [최적화 5] Sprite 위치 업데이트 (position.set 사용)
            if (b.sprite) {
                b.sprite.position.set(b.x, b.y);
            }

            // 충돌 체크 (기존과 동일)
            // 🔫 Bullet Test 모드: 충돌 무시 (무적)
            if (player && onHit && !CONFIG.bulletTestMode) {
                const dx = player.x - b.x;
                const dy = player.y - b.y;
                const distSq = dx * dx + dy * dy;
                const radiusSum = playerRadius + b.radius;
                const radiusSumSq = radiusSum * radiusSum;

                if (distSq < radiusSumSq) {
                    if (!player.isInvincible) {
                        this._removeBullet(i);
                        onHit();
                    }
                }
            }

            // 경계 체크
            if (
                b.x < -100 ||
                b.x > CONFIG.canvasWidth + 100 ||
                b.y < -100 ||
                b.y > CONFIG.canvasHeight + 100
            ) {
                this._removeBullet(i);
            }
        }

        // [최적화 4] 성능 모니터링 (100프레임마다 로그)
        this._frameCount++;
        if (this._frameCount >= 600) {
            // 10초마다
            this._frameCount = 0;
        }
    }

    /**
     * [최적화 1] 총알 제거 - Sprite를 풀로 반환
     * [최적화 6] Swap & Pop 패턴으로 Array.splice 제거 (O(N) -> O(1))
     */
    _removeBullet(index) {
        const b = this.bullets[index];
        if (b.sprite) {
            b.sprite.visible = false;
            this.container.removeChild(b.sprite);

            // [핵심] Sprite 파괴하지 않고 재사용 풀로 반환
            this.spritePool.push(b.sprite);
            b.sprite = null;
        }
        this.pool.release(b);

        // Swap with last element and pop
        const lastIndex = this.bullets.length - 1;
        if (index < lastIndex) {
            this.bullets[index] = this.bullets[lastIndex];
        }
        this.bullets.pop();

        this._bulletCount--;
    }

    /**
     * 색상 문자열 → Pixi Hex 변환
     */
    _colorStringToHex(colorStr) {
        if (typeof colorStr === 'number') return colorStr;
        if (colorStr.startsWith('#')) {
            return parseInt(colorStr.slice(1), 16);
        }
        return 0x00f2ff; // 기본값
    }

    /**
     * draw() 메서드는 Pixi.js에서 불필요 (호환성 유지)
     */
    draw(ctx) {
        // Pixi.js Application이 자동 렌더링
    }

    /**
     * 리소스 정리
     */
    destroy() {
        // Sprite 풀 정리
        this.spritePool.forEach((sprite) => sprite.destroy());
        this.spritePool = [];

        // 활성 총알 정리
        this.reset();

        // Container 제거
        this.container.destroy({ children: true });

        // Texture 메모리 해제
        for (const texture of this.textures.values()) {
            texture.destroy(true);
        }
        this.textures.clear();
    }

    _log(msg) {
        console.log(`[PixiBulletManager] ${msg}`);
    }
}
