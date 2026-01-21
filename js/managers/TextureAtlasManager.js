/**
 * TextureAtlasManager.js
 *
 * 여러 스프라이트를 하나의 대형 캔버스(아틀라스)에 모아 관리하는 매니저입니다.
 * - 런타임에 동적으로 스프라이트를 생성하여 등록할 수 있습니다.
 * - drawImage 호출 효율을 높이고, 향후 WebGL 도입 시 배칭 처리를 용이하게 합니다.
 */
import { BaseManager } from '../core/BaseManager.js';

export default class TextureAtlasManager extends BaseManager {
    constructor(width = 2048, height = 2048) {
        super('TextureAtlasManager');
        this.width = width;
        this.height = height;

        // 오프스크린 캔버스 생성
        this.canvas = document.createElement('canvas');
        this.canvas.width = width;
        this.canvas.height = height;
        this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });

        // 스프라이트 메타데이터 저장소
        // { name: { x, y, width, height, cx, cy } }
        this.sprites = new Map();

        // 간단한 Shelf Packing 알고리즘 상태
        this.cursorX = 0;
        this.cursorY = 0;
        this.currentRowHeight = 0;
        this.padding = 2; // 스프라이트 간 간격
    }

    /**
     * 동적으로 스프라이트를 정의하고 아틀라스에 그립니다.
     * @param {string} name 스프라이트 이름 (예: 'bullet_cyan')
     * @param {number} width 스프라이트 가로 크기
     * @param {number} height 스프라이트 세로 크기
     * @param {function(CanvasRenderingContext2D, number, number): void} drawFn 그리기 함수
     */
    defineSprite(name, width, height, drawFn) {
        if (this.sprites.has(name)) {
            this.logger.warn(`Sprite '${name}' already exists. Overwriting.`);
        }

        // 공간 부족 시 다음 행으로 이동
        if (this.cursorX + width > this.width) {
            this.cursorX = 0;
            this.cursorY += this.currentRowHeight + this.padding;
            this.currentRowHeight = 0;
        }

        // 높이 초과 시 경고 (실제로는 더 큰 아틀라스 필요)
        if (this.cursorY + height > this.height) {
            this.logger.error(`Out of space! Cannot add '${name}'`);
            return;
        }

        // 그리기 (오프스크린 캔버스에)
        this.ctx.save();
        // 캔버스 자체를 클리어하지 않고 누적해서 그림
        drawFn(this.ctx, this.cursorX + width / 2, this.cursorY + height / 2); // 중심점 기준으로 그리기 유도
        this.ctx.restore();

        // 메타데이터 등록
        this.sprites.set(name, {
            x: this.cursorX,
            y: this.cursorY,
            w: width,
            h: height,
            // 중심점 오프셋 (기본값: 중앙)
            cx: width / 2,
            cy: height / 2
        });

        // 커서 이동
        this.cursorX += width + this.padding;
        this.currentRowHeight = Math.max(this.currentRowHeight, height);
    }

    /**
     * 아틀라스에 있는 스프라이트를 메인 캔버스에 그립니다.
     * @param {CanvasRenderingContext2D} targetCtx 대상 컨텍스트
     * @param {string} name 스프라이트 이름
     * @param {number} x 대상 X 좌표 (중심 기준)
     * @param {number} y 대상 Y 좌표 (중심 기준)
     * @param {number} [scale=1] 스케일
     * @param {number} [angle=0] 회전 각도 (라디안)
     */
    drawSprite(targetCtx, name, x, y, scale = 1, angle = 0) {
        const sprite = this.sprites.get(name);
        if (!sprite) return; // 없는 스프라이트 무시

        const dw = sprite.w * scale;
        const dh = sprite.h * scale;

        if (angle === 0) {
            // [최적화] 회전이 없는 경우 save/restore/translate/rotate 없이 직접 그리기
            targetCtx.drawImage(
                this.canvas,
                sprite.x,
                sprite.y,
                sprite.w,
                sprite.h,
                x - dw / 2, // 중심점에서 좌상단으로 보정
                y - dh / 2,
                dw,
                dh
            );
        } else {
            // 회전이 필요한 경우에만 컨텍스트 상태 저장 및 변환 수행
            targetCtx.save();
            targetCtx.translate(x, y);
            targetCtx.rotate(angle);
            targetCtx.drawImage(
                this.canvas,
                sprite.x,
                sprite.y,
                sprite.w,
                sprite.h,
                -dw / 2,
                -dh / 2,
                dw,
                dh
            );
            targetCtx.restore();
        }
    }

    /**
     * 디버깅용: 아틀라스를 화면에 오버레이로 표시
     */
    debugRender() {
        const debugCanvas = document.createElement('canvas');
        debugCanvas.width = 500;
        debugCanvas.height = 500;
        debugCanvas.style.position = 'fixed';
        debugCanvas.style.top = '10px';
        debugCanvas.style.right = '10px';
        debugCanvas.style.border = '1px solid red';
        debugCanvas.style.zIndex = '99999';
        debugCanvas.style.background = 'rgba(0,0,0,0.5)';

        const ctx = debugCanvas.getContext('2d');
        ctx.drawImage(this.canvas, 0, 0, 500, 500); // 축소해서 보여줌
        document.body.appendChild(debugCanvas);
    }
    /**
     * 리소스 해제
     */
    destroy() {
        // 캔버스 참조 해제
        if (this.canvas) {
            this.canvas.width = 0;
            this.canvas.height = 0;
            this.canvas = null;
        }
        if (this.ctx) {
            this.ctx = null;
        }
        if (this.sprites) {
            this.sprites.clear();
            this.sprites = null;
        }
    }
}
