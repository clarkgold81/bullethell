import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';
import CONFIG from '../../config/Config.js';
import { UI_FONT_FAMILY } from './PixiUIPrimitives.js';

/**
 * 인게임 HUD WebGL(PixiJS) 렌더러
 * 상단 중앙 타이머, 우상단 예상 순위, 디버그 총알 수를 pixiUILayer에 직접 그립니다.
 */
export default class PixiHUD {
    constructor(parentLayer) {
        this.parentLayer = parentLayer;
        this.container = new PIXI.Container();
        this.container.label = 'PixiHUD';
        this.container.visible = false;
        this.parentLayer.addChild(this.container);

        this.safeTop = 0;

        // 1. 상단 중앙 타이머 카드
        this.timerBox = new PIXI.Container();
        this.timerBg = new PIXI.Graphics();
        this.timerBox.addChild(this.timerBg);

        this.timerText = new PIXI.Text({
            text: '0.00s',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 38,
                fontWeight: '800',
                fill: 0xffffff
            }
        });
        this.timerText.anchor.set(0.5);
        this.timerBox.addChild(this.timerText);
        this.container.addChild(this.timerBox);

        // 2. 우상단 예상 순위 카드
        this.rankBox = new PIXI.Container();
        this.rankBox.visible = false;
        this.rankBg = new PIXI.Graphics();
        this.rankBox.addChild(this.rankBg);

        this.rankLabel = new PIXI.Text({
            text: '예상 순위',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 18,
                fontWeight: '600',
                fill: 0x9eb2cc
            }
        });
        this.rankLabel.anchor.set(0, 0.5);
        this.rankBox.addChild(this.rankLabel);

        this.rankValue = new PIXI.Text({
            text: '--',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 22,
                fontWeight: '800',
                fill: 0xffffff
            }
        });
        this.rankValue.anchor.set(0, 0.5);
        this.rankBox.addChild(this.rankValue);

        this.rankChange = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 18,
                fontWeight: '800',
                fill: 0x4ce89f
            }
        });
        this.rankChange.anchor.set(0, 0.5);
        this.rankBox.addChild(this.rankChange);
        this.container.addChild(this.rankBox);

        // 3. 디버그 총알 수 텍스트
        this.bulletText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 18,
                fontWeight: '600',
                fill: 0x00f2ff
            }
        });
        this.bulletText.visible = false;
        this.container.addChild(this.bulletText);

        // 4. 근접 회피 카운터 (타이머 아래, 첫 근접 회피 때 나타남)
        this.grazeBox = new PIXI.Container();
        this.grazeBox.visible = false;
        this.grazeLabel = new PIXI.Text({
            text: '근접 회피',
            style: { fontFamily: UI_FONT_FAMILY, fontSize: 22, fontWeight: '700', fill: 0x9eb2cc }
        });
        this.grazeLabel.anchor.set(0, 0.5);
        this.grazeCountText = new PIXI.Text({
            text: '0',
            style: { fontFamily: UI_FONT_FAMILY, fontSize: 26, fontWeight: '900', fill: 0x00f2ff }
        });
        this.grazeCountText.anchor.set(0, 0.5);
        this.grazeChainText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 26,
                fontWeight: '900',
                fill: 0xffd700,
                stroke: { color: 0x2a1800, width: 4, join: 'round' }
            }
        });
        this.grazeChainText.anchor.set(0, 0.5);
        this.grazeBox.addChild(this.grazeLabel, this.grazeCountText, this.grazeChainText);
        this.container.addChild(this.grazeBox);

        // 5. 플레이어 옆에 떠오르는 근접 회피 점수 (+50, +100 …)
        this.popLayer = new PIXI.Container();
        this.container.addChild(this.popLayer);
        /** @type {PIXI.Text[]} */
        this._popPool = [];
        this._popIndex = 0;
        for (let i = 0; i < 8; i++) {
            const t = new PIXI.Text({
                text: '',
                style: {
                    fontFamily: UI_FONT_FAMILY,
                    fontSize: 34,
                    fontWeight: '900',
                    fill: 0xffffff,
                    stroke: { color: 0x041733, width: 6, join: 'round' }
                }
            });
            t.anchor.set(0.5);
            t.visible = false;
            this.popLayer.addChild(t);
            this._popPool.push(t);
        }

        this._drawTimerBg();
        this.layout();
    }

    _layoutGrazeBox() {
        const gap = 8;
        this.grazeCountText.x = this.grazeLabel.width + gap;
        this.grazeChainText.x = this.grazeCountText.x + this.grazeCountText.width + gap;
        const totalW =
            this.grazeChainText.x + (this.grazeChainText.text ? this.grazeChainText.width : -gap);
        this.grazeBox.x = CONFIG.canvasWidth / 2 - totalW / 2;
        this.grazeBox.y = 58 + this.safeTop + 52;
    }

    setGrazeLabel(label) {
        if (label) this.grazeLabel.text = label;
        this._layoutGrazeBox();
    }

    /**
     * 근접 회피 결과를 HUD에 반영한다.
     * @param {{ points: number, chain: number, count: number, x?: number, y?: number }} data
     */
    showGraze({ points, chain, count, x, y }) {
        if (!this.container.visible) return;
        this.grazeCountText.text = String(count);
        this.grazeChainText.text = chain >= 2 ? `x${chain}` : '';
        this._layoutGrazeBox();

        if (points <= 0) return; // 연쇄가 끊긴 알림만 받은 경우

        if (!this.grazeBox.visible) {
            this.grazeBox.visible = true;
            gsap.fromTo(this.grazeBox, { alpha: 0 }, { alpha: 1, duration: 0.25 });
        }
        gsap.killTweensOf(this.grazeCountText.scale);
        gsap.fromTo(this.grazeCountText.scale, { x: 1.35, y: 1.35 }, { x: 1, y: 1, duration: 0.25, ease: 'back.out(2)' });
        if (chain >= 2) {
            gsap.killTweensOf(this.grazeChainText.scale);
            gsap.fromTo(this.grazeChainText.scale, { x: 1.5, y: 1.5 }, { x: 1, y: 1, duration: 0.3, ease: 'back.out(2)' });
        }

        if (typeof x === 'number' && typeof y === 'number') {
            this._spawnPop(`+${points}`, x, y, chain);
        }
    }

    _spawnPop(text, x, y, chain) {
        const t = this._popPool[this._popIndex];
        this._popIndex = (this._popIndex + 1) % this._popPool.length;
        gsap.killTweensOf(t);
        gsap.killTweensOf(t.scale);
        t.text = text;
        t.style.fill = chain >= 3 ? 0xffd700 : chain === 2 ? 0x7ff9ff : 0xffffff;
        const startY = Math.max(40, y - 56);
        // 화면 가장자리에서 잘리지 않게 x를 안쪽으로 당김
        t.x = Math.min(CONFIG.canvasWidth - 60, Math.max(60, x + (Math.random() * 40 - 20)));
        t.y = startY;
        t.alpha = 1;
        t.visible = true;
        const big = 0.9 + Math.min(chain, 5) * 0.08;
        gsap.fromTo(t.scale, { x: big * 1.4, y: big * 1.4 }, { x: big, y: big, duration: 0.2, ease: 'back.out(2)' });
        gsap.to(t, {
            y: startY - 60,
            alpha: 0,
            duration: 0.7,
            delay: 0.15,
            ease: 'power1.in',
            onComplete: () => {
                t.visible = false;
            }
        });
    }

    _resetGraze() {
        this.grazeBox.visible = false;
        this.grazeBox.alpha = 1;
        this.grazeCountText.text = '0';
        this.grazeChainText.text = '';
        for (const t of this._popPool) {
            gsap.killTweensOf(t);
            gsap.killTweensOf(t.scale);
            t.visible = false;
        }
        this._layoutGrazeBox();
    }

    _drawTimerBg() {
        const w = 180;
        const h = 58;
        this.timerBg.clear();
        this.timerBg.roundRect(-w / 2, -h / 2, w, h, 14);
        this.timerBg.fill({ color: 0x070c1b, alpha: 0.78 });
        this.timerBg.stroke({ color: 0x00f2ff, alpha: 0.35, width: 1.5 });
        this.timerBg.moveTo(-w / 2 + 16, -h / 2);
        this.timerBg.lineTo(w / 2 - 16, -h / 2);
        this.timerBg.stroke({ color: 0x00f2ff, alpha: 0.9, width: 2.5 });
    }

    _layoutRankBox() {
        const padX = 14;
        const gap = 8;
        this.rankLabel.x = padX;
        this.rankValue.x = this.rankLabel.x + this.rankLabel.width + gap;
        this.rankChange.x = this.rankValue.x + this.rankValue.width + (this.rankChange.text ? gap : 0);

        const totalW =
            padX * 2 +
            this.rankLabel.width +
            gap +
            this.rankValue.width +
            (this.rankChange.text ? gap + this.rankChange.width : 0);
        const h = 44;

        this.rankBg.clear();
        this.rankBg.roundRect(0, -h / 2, totalW, h, 12);
        this.rankBg.fill({ color: 0x070c1b, alpha: 0.78 });
        this.rankBg.stroke({ color: 0x00f2ff, alpha: 0.25, width: 1.5 });

        // 예상 순위는 타이머와 겹치지 않도록 화면 오른쪽 중앙에 고정한다.
        this.rankBox.x = CONFIG.canvasWidth - totalW - 20;
        this.rankBox.y = Math.round(CONFIG.canvasHeight * 0.5);
    }

    layout() {
        const topY = 58 + this.safeTop;
        this.timerBox.x = CONFIG.canvasWidth / 2;
        this.timerBox.y = topY;

        this.bulletText.x = 20;
        this.bulletText.y = 24 + this.safeTop;

        this._layoutRankBox();
        this._layoutGrazeBox();
    }

    setSafeTop(topPx) {
        this.safeTop = Math.max(0, topPx || 0);
        this.layout();
    }

    setTimeText(text) {
        this.timerText.text = text;
    }

    setRankVisible(visible) {
        this.rankBox.visible = visible;
    }

    setRankData(rankText, changeText = '', isUp = true) {
        this.rankValue.text = rankText;
        this.rankChange.text = changeText;
        this.rankChange.style.fill = isUp ? 0x4ce89f : 0xff4d6d;
        this._layoutRankBox();
    }

    setRankLabel(label) {
        this.rankLabel.text = label;
        this._layoutRankBox();
    }

    setBulletText(visible, text = '') {
        this.bulletText.visible = visible;
        if (visible) this.bulletText.text = text;
    }

    updateProximity(playerX, playerY) {
        if (!this.container.visible) return;
        const dxT = Math.abs(playerX - this.timerBox.x);
        const dyT = Math.abs(playerY - this.timerBox.y);
        this.timerBox.alpha = dxT < 115 && dyT < 55 ? 0.18 : 1;
        if (this.grazeBox.visible) {
            const dyG = Math.abs(playerY - this.grazeBox.y);
            this.grazeBox.alpha = Math.abs(playerX - CONFIG.canvasWidth / 2) < 130 && dyG < 40 ? 0.18 : 1;
        }

        if (this.rankBox.visible) {
            const bounds = this.rankBox.getLocalBounds();
            const rCx = this.rankBox.x + bounds.width / 2;
            const rCy = this.rankBox.y;
            const dxR = Math.abs(playerX - rCx);
            const dyR = Math.abs(playerY - rCy);
            this.rankBox.alpha = dxR < bounds.width / 2 + 40 && dyR < 45 ? 0.18 : 1;
        }
    }

    show() {
        this._resetGraze();
        this.layout();
        this.container.visible = true;
        gsap.killTweensOf(this.timerBox);
        this.timerBox.alpha = 1;
        gsap.fromTo(
            this.timerBox,
            { y: this.timerBox.y - 40, alpha: 0 },
            { y: 58 + this.safeTop, alpha: 1, duration: 0.45, ease: 'back.out(1.2)' }
        );
    }

    hide() {
        gsap.killTweensOf(this.timerBox);
        this.container.visible = false;
        this.rankBox.visible = false;
        this.timerBox.alpha = 1;
        this.rankBox.alpha = 1;
        this._resetGraze();
    }

    killTweens() {
        gsap.killTweensOf(this.timerBox);
    }
}
