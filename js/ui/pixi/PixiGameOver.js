import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';
import CONFIG from '../../config/Config.js';
import { UI_FONT_FAMILY, createNeonButton, createNeonPanel } from './PixiUIPrimitives.js';

/**
 * 게임 오버 화면 WebGL(PixiJS) 렌더러
 */
export default class PixiGameOver {
    constructor(parentLayer, handlers = {}) {
        this.parentLayer = parentLayer;
        this.handlers = handlers;

        this.container = new PIXI.Container();
        this.container.label = 'PixiGameOver';
        this.container.visible = false;
        this.parentLayer.addChild(this.container);

        this._scoreAnimRaf = null;
        this._build();
        this.layout();
    }

    _build() {
        // 1. 전체 화면 딤드 백드롭
        this.backdrop = new PIXI.Graphics();
        this.backdrop.eventMode = 'static';
        this.container.addChild(this.backdrop);

        // 2. 중앙 카드
        this.card = new PIXI.Container();
        this.container.addChild(this.card);

        const cardW = 520;
        const cardH = 490;
        this.cardBg = createNeonPanel({
            width: cardW,
            height: cardH,
            radius: 18,
            fillColor: 0x090f24,
            fillAlpha: 0.96,
            borderColor: 0x00f2ff,
            borderAlpha: 0.38,
            borderWidth: 1.5
        });
        this.cardBg.x = -cardW / 2;
        this.cardBg.y = -cardH / 2;
        this.card.addChild(this.cardBg);

        // 헤더 바
        const headerBg = new PIXI.Graphics();
        headerBg.roundRect(-cardW / 2, -cardH / 2, cardW, 66, 18);
        headerBg.fill({ color: 0x00f2ff, alpha: 0.08 });
        headerBg.moveTo(-cardW / 2, -cardH / 2 + 66);
        headerBg.lineTo(cardW / 2, -cardH / 2 + 66);
        headerBg.stroke({ color: 0x00f2ff, alpha: 0.24, width: 1 });
        this.card.addChild(headerBg);

        this.titleText = new PIXI.Text({
            text: 'Game Over',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 28,
                fontWeight: '800',
                fill: 0xffffff,
                dropShadow: { alpha: 0.4, angle: 0, blur: 10, color: 0x00f2ff, distance: 0 }
            }
        });
        this.titleText.anchor.set(0.5);
        this.titleText.y = -cardH / 2 + 33;
        this.card.addChild(this.titleText);

        // New Best 배지
        this.badgeGroup = new PIXI.Container();
        this.badgeGroup.y = -cardH / 2 + 104;
        this.badgeGroup.visible = false;
        this.badgeBg = new PIXI.Graphics();
        this.badgeGroup.addChild(this.badgeBg);
        this.badgeText = new PIXI.Text({
            text: 'NEW BEST!',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 17,
                fontWeight: '900',
                fill: 0x0b0e14
            }
        });
        this.badgeText.anchor.set(0.5);
        this.badgeGroup.addChild(this.badgeText);
        this.card.addChild(this.badgeGroup);

        // 점수 텍스트
        this.scoreText = new PIXI.Text({
            text: '0',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 78,
                fontWeight: '900',
                fill: 0xffffff,
                dropShadow: { alpha: 0.55, angle: 0, blur: 16, color: 0x00f2ff, distance: 0 }
            }
        });
        this.scoreText.anchor.set(0.5);
        this.scoreText.y = -58;
        this.card.addChild(this.scoreText);

        // 순위 텍스트
        this.rankText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 24,
                fontWeight: '800',
                fill: 0xeef4ff
            }
        });
        this.rankText.anchor.set(0.5);
        this.rankText.y = 12;
        this.rankText.visible = false;
        this.card.addChild(this.rankText);

        // 다시 도전 버튼
        this.restartBtn = createNeonButton({
            width: 440,
            height: 74,
            label: '다시 도전',
            radius: 14,
            borderColor: 0x00f2ff,
            fontSize: 25,
            onTap: () => this.handlers.onRestart?.()
        });
        this.restartBtn.container.y = 92;
        this.card.addChild(this.restartBtn.container);

        // 처음 화면으로 버튼
        this.homeBtn = createNeonButton({
            width: 440,
            height: 64,
            label: '처음 화면으로',
            radius: 14,
            fillColor: 0x182034,
            borderColor: 0x8b95a8,
            borderAlpha: 0.45,
            textColor: 0xd0d8e8,
            fontSize: 22,
            glowAlpha: 0,
            onTap: () => this.handlers.onHome?.()
        });
        this.homeBtn.container.y = 176;
        this.card.addChild(this.homeBtn.container);
    }

    layout() {
        const w = CONFIG.canvasWidth;
        const h = CONFIG.canvasHeight;

        this.backdrop.clear();
        this.backdrop.rect(0, 0, w, h);
        this.backdrop.fill({ color: 0x040712, alpha: 0.78 });

        this.card.x = w / 2;
        this.card.y = h / 2;
    }

    setLabels({ title, restartLabel, homeLabel }) {
        if (title) this.titleText.text = title;
        if (restartLabel) this.restartBtn.setLabel(restartLabel);
        if (homeLabel) this.homeBtn.setLabel(homeLabel);
    }

    animateScore(end, duration, suffix = '') {
        if (this._scoreAnimRaf !== null) {
            cancelAnimationFrame(this._scoreAnimRaf);
            this._scoreAnimRaf = null;
        }
        const startTime = performance.now();
        const step = (now) => {
            const progress = Math.min((now - startTime) / duration, 1);
            const ease = 1 - Math.pow(1 - progress, 4);
            const val = Math.floor(ease * end);
            this.scoreText.text = `${val.toLocaleString()}${suffix}`;
            if (progress < 1) {
                this._scoreAnimRaf = requestAnimationFrame(step);
            } else {
                this.scoreText.text = `${(end || 0).toLocaleString()}${suffix}`;
                this._scoreAnimRaf = null;
            }
        };
        this._scoreAnimRaf = requestAnimationFrame(step);
    }

    setRankText(text) {
        if (!text) {
            this.rankText.visible = false;
            return;
        }
        this.rankText.text = text;
        this.rankText.visible = true;
        gsap.fromTo(
            this.rankText,
            { alpha: 0, y: 22 },
            { alpha: 1, y: 12, duration: 0.45, delay: 0.5, ease: 'power2.out' }
        );
    }

    setBadge(text, isTodayStyle = false) {
        if (!text) {
            this.badgeGroup.visible = false;
            return;
        }
        this.badgeText.text = text;
        this.badgeText.style.fill = isTodayStyle ? 0x04222b : 0x0b0e14;
        const w = Math.max(120, this.badgeText.width + 32);
        this.badgeBg.clear();
        this.badgeBg.roundRect(-w / 2, -16, w, 32, 16);
        this.badgeBg.fill({ color: isTodayStyle ? 0x00f2ff : 0xffd700, alpha: 1 });
        this.badgeGroup.visible = true;
        gsap.fromTo(
            this.badgeGroup,
            { alpha: 0, scale: 0.7 },
            { alpha: 1, scale: 1, duration: 0.35, delay: 0.45, ease: 'back.out(1.7)' }
        );
    }

    show() {
        this.layout();
        this.badgeGroup.visible = false;
        this.rankText.visible = false;
        this.container.visible = true;
        gsap.killTweensOf(this.card);
        gsap.fromTo(
            this.card,
            { alpha: 0, scale: 0.92 },
            { alpha: 1, scale: 1, duration: 0.3, ease: 'back.out(1.2)' }
        );
    }

    hide() {
        if (this._scoreAnimRaf !== null) {
            cancelAnimationFrame(this._scoreAnimRaf);
            this._scoreAnimRaf = null;
        }
        gsap.killTweensOf(this.card);
        this.container.visible = false;
    }
}
