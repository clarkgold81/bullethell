import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';
import CONFIG from '../../config/Config.js';
import {
    UI_FONT_FAMILY,
    createBoltIcon,
    createGearIcon,
    createNeonButton,
    createNeonPanel,
    createShieldIcon
} from './PixiUIPrimitives.js';

/**
 * 로비(시작 화면) WebGL(PixiJS) 렌더러
 * HTML #start-screen 대신 pixiUILayer에 로비 UI 전체를 직접 그립니다.
 */
export default class PixiStartScreen {
    constructor(parentLayer, handlers = {}) {
        this.parentLayer = parentLayer;
        this.handlers = handlers;

        this.container = new PIXI.Container();
        this.container.label = 'PixiStartScreen';
        this.container.visible = false;
        this.parentLayer.addChild(this.container);

        this.playerSlotPos = { x: CONFIG.canvasWidth / 2, y: CONFIG.canvasHeight * 0.42 };

        this._build();
        this.layout();
    }

    _build() {
        // 1. 상단 힌트 텍스트
        this.hintText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 24,
                fontWeight: '600',
                fill: 0xd8ecff,
                align: 'center'
            }
        });
        this.hintText.anchor.set(0.5);
        this.container.addChild(this.hintText);

        // 2. 우상단 설정 버튼
        this.settingsBtn = new PIXI.Container();
        this.settingsBtn.eventMode = 'static';
        this.settingsBtn.cursor = 'pointer';
        const settingsBg = new PIXI.Graphics();
        settingsBg.roundRect(-38, -38, 76, 76, 18);
        settingsBg.fill({ color: 0x0a1024, alpha: 0.85 });
        settingsBg.stroke({ color: 0x00f2ff, alpha: 0.3, width: 1.5 });
        this.settingsBtn.addChild(settingsBg);

        const gear = createGearIcon(38, 0xe6f8ff);
        gear.x = -10;
        gear.y = -10;
        this.settingsBtn.addChild(gear);
        this.settingsBtn.on('pointerdown', () => this.settingsBtn.scale.set(0.94));
        const resetSettings = () => this.settingsBtn.scale.set(1);
        this.settingsBtn.on('pointerup', resetSettings);
        this.settingsBtn.on('pointerupoutside', resetSettings);
        this.settingsBtn.on('pointertap', (e) => {
            e.stopPropagation();
            this.handlers.onSettings?.();
        });
        this.container.addChild(this.settingsBtn);

        // 3. 중앙 로비 그룹
        this.centerGroup = new PIXI.Container();
        this.container.addChild(this.centerGroup);

        // 타이틀 1행 & 2행
        this.titleMain = new PIXI.Text({
            text: '피해라',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 78,
                fontWeight: '800',
                fill: 0xffffff,
                dropShadow: {
                    alpha: 0.55,
                    angle: 0,
                    blur: 14,
                    color: 0x00f2ff,
                    distance: 0
                }
            }
        });
        this.titleMain.anchor.set(0.5);
        this.centerGroup.addChild(this.titleMain);

        this.titleSub = new PIXI.Text({
            text: '총알을',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 64,
                fontWeight: '800',
                fill: 0x00f2ff,
                dropShadow: {
                    alpha: 0.45,
                    angle: 0,
                    blur: 14,
                    color: 0x00f2ff,
                    distance: 0
                }
            }
        });
        this.titleSub.anchor.set(0.5);
        this.centerGroup.addChild(this.titleSub);

        // 플레이어 오브 자리 기준점 (로컬 Y)
        this.playerSlotLocalY = -110;

        // 4. 에너지 + 실드 상태 바 (폭 420)
        this.statusBar = new PIXI.Container();
        this.statusBar.visible = true;
        this.statusBarBg = createNeonPanel({
            width: 236,
            height: 82,
            radius: 16,
            fillAlpha: 0.82,
            borderColor: 0x00f2ff,
            borderAlpha: 0.28
        });
        this.statusBarBg.x = -210;
        this.statusBarBg.y = -41;
        this.statusBar.addChild(this.statusBarBg);

        this.shieldPanelBg = createNeonPanel({
            width: 166,
            height: 82,
            radius: 16,
            fillAlpha: 0.82,
            borderColor: 0xffd700,
            borderAlpha: 0.28
        });
        this.shieldPanelBg.x = 44;
        this.shieldPanelBg.y = -41;
        this.statusBar.addChild(this.shieldPanelBg);

        // 에너지 클릭 영역 (광고 충전)
        this.energyHitArea = new PIXI.Container();
        this.energyHitArea.eventMode = 'static';
        this.energyHitArea.cursor = 'pointer';
        this.energyHitArea.hitArea = new PIXI.Rectangle(-198, -36, 220, 72);
        this.energyHitArea.on('pointertap', (e) => {
            e.stopPropagation();
            this.handlers.onEnergyClick?.();
        });
        this.statusBar.addChild(this.energyHitArea);

        this.energyUnitsContainer = new PIXI.Container();
        this.energyUnitsContainer.x = -190;
        this.energyUnitsContainer.y = -26;
        this.statusBar.addChild(this.energyUnitsContainer);

        this.energyRechargeText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 20,
                fontWeight: '600',
                fill: 0x9eb2cc
            }
        });
        this.energyRechargeText.x = -190;
        this.energyRechargeText.y = 14;
        this.statusBar.addChild(this.energyRechargeText);

        // 세로 구분선
        // 실드 버튼
        this.shieldBtn = new PIXI.Container();
        this.shieldBtn.x = 76;
        this.shieldBtn.y = 0;
        this.shieldBtn.eventMode = 'static';
        this.shieldBtn.cursor = 'pointer';

        this.shieldBg = new PIXI.Graphics();
        this.shieldBtn.addChild(this.shieldBg);

        this.shieldIcon = createShieldIcon(28, 0x9eb2cc, 0.9);
        this.shieldIcon.x = -14;
        this.shieldIcon.y = -18;
        this.shieldBtn.addChild(this.shieldIcon);

        this.shieldTagBg = new PIXI.Graphics();
        this.shieldBtn.addChild(this.shieldTagBg);

        this.shieldTagText = new PIXI.Text({
            text: '100C',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 17,
                fontWeight: '800',
                fill: 0xe5c15c
            }
        });
        this.shieldTagText.anchor.set(0.5);
        this.shieldTagText.x = 0;
        this.shieldTagText.y = 18;
        this.shieldBtn.addChild(this.shieldTagText);

        this.shieldBtn.on('pointerdown', () => this.shieldBtn.scale.set(0.95));
        const resetShield = () => this.shieldBtn.scale.set(1);
        this.shieldBtn.on('pointerup', resetShield);
        this.shieldBtn.on('pointerupoutside', resetShield);
        this.shieldBtn.on('pointertap', (e) => {
            e.stopPropagation();
            this.handlers.onShieldClick?.();
        });
        this.statusBar.addChild(this.shieldBtn);

        this.shieldCoinText = new PIXI.Text({
            text: '0C',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 20,
                fontWeight: '800',
                fill: 0xffd700
            }
        });
        this.shieldCoinText.anchor.set(0.5);
        this.shieldCoinText.x = 158;
        this.shieldCoinText.y = 0;
        this.statusBar.addChild(this.shieldCoinText);
        this.centerGroup.addChild(this.statusBar);

        // 에너지 부족 피드백 배너 (상태바 위/아래 플로팅)
        this.feedbackBox = new PIXI.Container();
        this.feedbackBox.visible = false;
        this.feedbackBg = new PIXI.Graphics();
        this.feedbackBox.addChild(this.feedbackBg);
        this.feedbackText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 18,
                fontWeight: '700',
                fill: 0xffffff
            }
        });
        this.feedbackText.anchor.set(0.5);
        this.feedbackBox.addChild(this.feedbackText);
        this.centerGroup.addChild(this.feedbackBox);

        // 5. 오늘의 미션 1줄 요약 트리거 (폭 420)
        this.missionTrigger = new PIXI.Container();
        this.missionTrigger.eventMode = 'static';
        this.missionTrigger.cursor = 'pointer';
        this.missionBg = new PIXI.Graphics();
        this.missionTrigger.addChild(this.missionBg);

        this.missionDot = new PIXI.Graphics();
        this.missionTrigger.addChild(this.missionDot);

        this.missionTitleText = new PIXI.Text({
            text: '오늘의 미션',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 24,
                fontWeight: '700',
                fill: 0xeef4ff
            }
        });
        this.missionTitleText.anchor.set(0, 0.5);
        this.missionTrigger.addChild(this.missionTitleText);

        this.missionCountBg = new PIXI.Graphics();
        this.missionTrigger.addChild(this.missionCountBg);

        this.missionCountText = new PIXI.Text({
            text: '0/3',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 19,
                fontWeight: '700',
                fill: 0x00f2ff
            }
        });
        this.missionCountText.anchor.set(0.5);
        this.missionTrigger.addChild(this.missionCountText);

        this.missionBoostBg = new PIXI.Graphics();
        this.missionTrigger.addChild(this.missionBoostBg);
        this.missionBoostText = new PIXI.Text({
            text: '2X',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 17,
                fontWeight: '800',
                fill: 0x161204
            }
        });
        this.missionBoostText.anchor.set(0.5);
        this.missionTrigger.addChild(this.missionBoostText);

        this.missionCoinsText = new PIXI.Text({
            text: '0코인 ›',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 22,
                fontWeight: '700',
                fill: 0xffd700
            }
        });
        this.missionCoinsText.anchor.set(1, 0.5);
        this.missionTrigger.addChild(this.missionCoinsText);

        this.missionTrigger.on('pointerdown', () => this.missionTrigger.scale.set(0.98));
        const resetMission = () => this.missionTrigger.scale.set(1);
        this.missionTrigger.on('pointerup', resetMission);
        this.missionTrigger.on('pointerupoutside', resetMission);
        this.missionTrigger.on('pointertap', (e) => {
            e.stopPropagation();
            this.handlers.onMissionClick?.();
        });
        this.centerGroup.addChild(this.missionTrigger);

        // 6. 게임 시작 버튼
        this.startBtn = createNeonButton({
            width: 420,
            height: 78,
            label: '게임 시작',
            radius: 16,
            borderColor: 0x00f2ff,
            fontSize: 32,
            onTap: () => this.handlers.onStartClick?.()
        });
        this.centerGroup.addChild(this.startBtn.container);

        // 7. 리더보드 버튼
        this.leaderboardBtn = createNeonButton({
            width: 420,
            height: 78,
            label: '리더보드',
            radius: 14,
            borderColor: 0xffd700,
            fontSize: 32,
            glowAlpha: 0.16,
            onTap: () => this.handlers.onLeaderboardClick?.()
        });
        this.centerGroup.addChild(this.leaderboardBtn.container);

        // 8. 내 순위 배지
        this.myRankPill = new PIXI.Container();
        this.myRankPill.visible = false;
        this.myRankBg = new PIXI.Graphics();
        this.myRankPill.addChild(this.myRankBg);
        this.myRankText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 20,
                fontWeight: '700',
                fill: 0xffe07d
            }
        });
        this.myRankText.anchor.set(0.5);
        this.myRankPill.addChild(this.myRankText);
        this.centerGroup.addChild(this.myRankPill);

        // 9. 하단 스튜디오 브랜드
        this.brandText = new PIXI.Text({
            text: 'Retro Games Studio',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 20,
                fontWeight: '600',
                fill: 0x8b95a8
            }
        });
        this.brandText.anchor.set(0.5);
        this.container.addChild(this.brandText);
    }

    layout() {
        const w = CONFIG.canvasWidth;
        const h = CONFIG.canvasHeight;

        this.hintText.x = w / 2;
        this.hintText.y = 124;

        this.settingsBtn.x = w - 78;
        this.settingsBtn.y = 88;

        // 중앙 그룹 배치 (작은 화면과 긴 화면 모두 균형 있게)
        const centerY = Math.max(520, Math.min(h * 0.52, h - 410));
        this.centerGroup.x = w / 2;
        this.centerGroup.y = centerY;

        this.titleMain.y = -320;
        this.titleSub.y = -246;
        this.playerSlotLocalY = -125;

        this.statusBar.y = 0;
        this.feedbackBox.y = -112;
        this.missionTrigger.y = 90;
        this.startBtn.container.y = 178;
        this.leaderboardBtn.container.y = 264;
        this.myRankPill.y = 352;

        this.brandText.x = w / 2;
        this.brandText.y = h - 34;

        this.playerSlotPos = {
            x: this.centerGroup.x,
            y: this.centerGroup.y + this.playerSlotLocalY
        };
    }

    getPlayerPosition() {
        return { ...this.playerSlotPos };
    }

    setHintText(text) {
        this.hintText.text = text || '';
    }

    setTitle(main, sub) {
        this.titleMain.text = main || '';
        this.titleSub.text = sub || '';
        this.titleSub.visible = !!sub;
    }

    setButtonLabels(startLabel, leaderboardLabel) {
        if (startLabel) this.startBtn.setLabel(startLabel);
        if (leaderboardLabel) this.leaderboardBtn.setLabel(leaderboardLabel);
    }

    updateEnergy({ energy, maxEnergy, rechargeText }) {
        while (this.energyUnitsContainer.children.length > 0) {
            const child = this.energyUnitsContainer.removeChildAt(0);
            child.destroy();
        }
        const total = maxEnergy || 3;
        for (let i = 0; i < total; i++) {
            const unit = new PIXI.Container();
            unit.x = i * 44;
            const bg = new PIXI.Graphics();
            const filled = i < energy;
            bg.roundRect(0, 0, 36, 36, 9);
            bg.fill({ color: filled ? 0x00f2ff : 0xffffff, alpha: filled ? 0.14 : 0.04 });
            bg.stroke({ color: filled ? 0x00f2ff : 0xffffff, alpha: filled ? 0.45 : 0.15, width: 1.5 });
            unit.addChild(bg);

            const bolt = createBoltIcon(22, filled);
            bolt.x = 7;
            bolt.y = 7;
            unit.addChild(bolt);
            this.energyUnitsContainer.addChild(unit);
        }

        this.energyRechargeText.text = rechargeText || '';
        this.energyRechargeText.visible = !!rechargeText;
    }

    updateShield({ isEquipped, tagText, affordable, coinText }) {
        this.shieldBg.clear();
        this.shieldBg.roundRect(-24, -24, 48, 48, 12);
        this.shieldBg.fill({
            color: isEquipped ? 0x00f2ff : 0x121a30,
            alpha: isEquipped ? 0.16 : 0.92
        });
        this.shieldBg.stroke({
            color: isEquipped ? 0x00f2ff : affordable ? 0xffd700 : 0xffffff,
            alpha: isEquipped ? 0.9 : affordable ? 0.65 : 0.2,
            width: 1.5
        });

        this.shieldIcon.tint = isEquipped ? 0x00f2ff : 0xffffff;
        this.shieldTagText.text = tagText || '100C';
        this.shieldTagText.style.fill = isEquipped ? 0x04222b : affordable ? 0xffe07d : 0xa3a9b8;
        this.shieldCoinText.text = coinText || '0C';

        const tagW = Math.max(44, this.shieldTagText.width + 14);
        this.shieldTagBg.clear();
        this.shieldTagBg.roundRect(-tagW / 2, 8, tagW, 20, 6);
        this.shieldTagBg.fill({ color: isEquipped ? 0x00f2ff : 0x1a1e28, alpha: 0.96 });
        this.shieldTagBg.stroke({
            color: isEquipped ? 0x00f2ff : affordable ? 0xffd700 : 0xffffff,
            alpha: isEquipped ? 1 : 0.25,
            width: 1
        });
    }

    updateMissionSummary({ title, completedCount, totalCount, hasClaimable, boostActive, coinsText }) {
        const w = 420;
        const h = 78;
        this.missionBg.clear();
        this.missionBg.roundRect(-w / 2, -h / 2, w, h, 14);
        this.missionBg.fill({ color: 0x0a1024, alpha: 0.84 });
        this.missionBg.stroke({
            color: hasClaimable ? 0x4ce89f : 0x00f2ff,
            alpha: hasClaimable ? 0.75 : 0.28,
            width: 1.5
        });

        this.missionDot.clear();
        this.missionDot.circle(-w / 2 + 20, 0, 5);
        this.missionDot.fill({ color: hasClaimable ? 0x4ce89f : 0x00f2ff, alpha: 0.95 });

        this.missionTitleText.text = title || '오늘의 미션';
        this.missionTitleText.x = -w / 2 + 36;

        this.missionCountText.text = `${completedCount}/${totalCount}`;
        const pillW = Math.max(44, this.missionCountText.width + 16);
        const pillX = this.missionTitleText.x + this.missionTitleText.width + 12 + pillW / 2;
        this.missionCountBg.clear();
        this.missionCountBg.roundRect(pillX - pillW / 2, -13, pillW, 26, 13);
        this.missionCountBg.fill({ color: 0x00f2ff, alpha: 0.14 });
        this.missionCountBg.stroke({ color: 0x00f2ff, alpha: 0.35, width: 1 });
        this.missionCountText.x = pillX;

        this.missionCoinsText.text = `${coinsText} ›`;
        this.missionCoinsText.x = w / 2 - 16;

        this.missionBoostBg.visible = !!boostActive;
        this.missionBoostText.visible = !!boostActive;
        if (boostActive) {
            const bx = this.missionCoinsText.x - this.missionCoinsText.width - 26;
            this.missionBoostBg.clear();
            this.missionBoostBg.roundRect(bx - 18, -12, 36, 24, 6);
            this.missionBoostBg.fill({ color: 0xffd700, alpha: 0.95 });
            this.missionBoostText.x = bx;
        }
    }

    updateMyRank(text) {
        if (!text) {
            this.myRankPill.visible = false;
            return;
        }
        this.myRankText.text = text;
        const w = Math.max(84, this.myRankText.width + 28);
        this.myRankBg.clear();
        this.myRankBg.roundRect(-w / 2, -16, w, 32, 16);
        this.myRankBg.fill({ color: 0xffd700, alpha: 0.12 });
        this.myRankBg.stroke({ color: 0xffd700, alpha: 0.35, width: 1 });
        this.myRankPill.visible = true;
    }

    showFeedback(message) {
        if (!message) {
            this.feedbackBox.visible = false;
            return;
        }
        this.feedbackText.text = message;
        const w = Math.min(440, this.feedbackText.width + 32);
        this.feedbackBg.clear();
        this.feedbackBg.roundRect(-w / 2, -18, w, 36, 10);
        this.feedbackBg.fill({ color: 0x1a1e28, alpha: 0.96 });
        this.feedbackBg.stroke({ color: 0xff4d6d, alpha: 0.65, width: 1.5 });
        this.feedbackBox.visible = true;
    }

    show(animate = true, onComplete = null) {
        this.layout();
        this.container.visible = true;
        gsap.killTweensOf(this.container);
        if (animate) {
            gsap.fromTo(
                this.container,
                { alpha: 0 },
                {
                    alpha: 1,
                    duration: 0.3,
                    ease: 'power2.out',
                    onComplete: () => onComplete?.()
                }
            );
        } else {
            this.container.alpha = 1;
            onComplete?.();
        }
    }

    playExitAnimations() {
        return new Promise((resolve) => {
            gsap.killTweensOf(this.container);
            gsap.to(this.container, {
                alpha: 0,
                duration: 0.25,
                ease: 'power2.in',
                onComplete: resolve
            });
        });
    }

    hide() {
        gsap.killTweensOf(this.container);
        this.container.visible = false;
        this.container.alpha = 1;
    }
}
