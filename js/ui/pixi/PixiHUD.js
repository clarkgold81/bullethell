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

        this._drawTimerBg();
        this.layout();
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

        this.rankBox.x = CONFIG.canvasWidth - totalW - 20;
        this.rankBox.y = 46 + this.safeTop;
    }

    layout() {
        const topY = 58 + this.safeTop;
        this.timerBox.x = CONFIG.canvasWidth / 2;
        this.timerBox.y = topY;

        this.bulletText.x = 20;
        this.bulletText.y = 24 + this.safeTop;

        this._layoutRankBox();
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
    }

    killTweens() {
        gsap.killTweensOf(this.timerBox);
    }
}
