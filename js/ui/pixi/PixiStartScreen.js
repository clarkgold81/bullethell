import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';
import CONFIG from '../../config/Config.js';
import { platformService } from '../../services/PlatformService.js';
import {
    UI_FONT_FAMILY,
    bindPressTap,
    createBoltIcon,
    createCoinIcon,
    createGearIcon,
    createNeonButton,
    createShieldIcon,
    createTrophyIcon
} from './PixiUIPrimitives.js';

/** 하단 카드/버튼 공통 폭 */
const CONTENT_W = 560;
const HOME_BUTTON_W = 480;
const HOME_BUTTON_H = 82;
const BUTTON_LABEL_FONT_SIZE = 34;
const BUTTON_ICON_SIZE = 28;
const BUTTON_BADGE_TEXT_SIZE = 27;
const BUTTON_BADGE_H = 46;
const SHOP_COIN_INSET = 16;
const START_ENERGY_BADGE_W = 136;
const START_ENERGY_GAP = 20;
const START_ENERGY_RIGHT_MARGIN = 16;
// Safe Area 아래에 확보할 상단 컨트롤 여백(디자인 해상도 단위)
const TOP_BAR_SAFE_GAP = 24;

const COLOR_CYAN = 0x00f2ff;
const COLOR_GOLD = 0xffd700;
const COLOR_PANEL = 0x0a1024;

/**
 * 2D 캔버스로 만든 텍스처 (글로우 등 부드러운 그라데이션용)
 * @param {number} w
 * @param {number} h
 * @param {(ctx: CanvasRenderingContext2D) => void} paint
 */
function makeCanvasTexture(w, h, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) paint(ctx);
    return PIXI.Texture.from(canvas);
}

/**
 * 로비(시작 화면) WebGL(PixiJS) 렌더러
 * HTML #start-screen 대신 pixiUILayer에 로비 UI 전체를 직접 그립니다.
 *
 * 화면 구성 (위 → 아래)
 *  - 상단 바: 리셋 타이머(중앙) / 설정(우)
 *  - 타이틀 로고 (네온 글로우 + 반짝이 + 날아가는 총알)
 *  - 플레이어 오브 + 조작 힌트
 *  - 하단 스택: 에너지·실드 카드 → 게임 시작 → 리더보드 → 샵·코인 → 내 순위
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

        /** 화면이 보이는 동안만 도는 반복 연출 */
        this._loopTweens = [];
        this._reduceMotion =
            typeof window !== 'undefined' &&
            !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        this._build();
        this.layout();
        // 토스 앱의 인셋은 초기화 이후에도 바뀔 수 있다(회전/웹뷰 전환 등).
        // resize 이벤트가 없어도 시작 화면을 즉시 다시 배치한다.
        platformService.onInsetsChange(() => {
            if (this.container) this.layout();
        });
        this._refreshFontsWhenReady();
    }

    // ─────────────────────────────────────────────────────────────
    // Build
    // ─────────────────────────────────────────────────────────────

    _build() {
        this._buildTopBar();

        // 중앙 정렬 그룹 (x = 화면 중앙, y는 각 요소가 절대값으로 가짐)
        this.centerGroup = new PIXI.Container();
        this.container.addChild(this.centerGroup);

        this._buildTitle();
        this._buildHint();
        this._buildStatusCard();
        this._buildFeedback();
        this._buildMissionRow();
        this._buildStartButton();
        this._buildLeaderboardButton();
        this._buildShopButton();
        this._buildMyRank();

        // 하단 스튜디오 브랜드
        this.brandText = new PIXI.Text({
            text: 'Retro Games Studio',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 22,
                fontWeight: '600',
                fill: 0x6f7a90,
                letterSpacing: 1
            }
        });
        this.brandText.anchor.set(0.5);
        this.container.addChild(this.brandText);
    }

    _buildTopBar() {
        // 코인 잔액 칩은 샵 버튼 오른쪽에 배치한다.
        this.coinChip = new PIXI.Container();
        this.coinChipBg = new PIXI.Graphics();
        this.coinChip.addChild(this.coinChipBg);
        this.coinIcon = createCoinIcon(BUTTON_ICON_SIZE);
        this.coinIcon.x = 34;
        this.coinChip.addChild(this.coinIcon);
        this.coinText = new PIXI.Text({
            text: '0',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: BUTTON_BADGE_TEXT_SIZE,
                fontWeight: '800',
                fill: 0xffe07d
            }
        });
        this.coinText.anchor.set(0, 0.5);
        this.coinText.x = 60;
        this.coinChip.addChild(this.coinText);
        this.container.addChild(this.coinChip);
        this._drawCoinChip();
        // 레이아웃에서 샵 행으로 이동한다.
        this.coinChip.visible = true;

        // 일일 리셋 카운트다운 — 코인과 설정 사이의 상단 중앙
        this.resetChip = new PIXI.Container();
        this.resetChipBg = new PIXI.Graphics();
        this.resetChip.addChild(this.resetChipBg);
        this.resetChipText = new PIXI.Text({
            text: '리셋까지 09:00:00',
            style: {
                fontFamily: UI_FONT_FAMILY,
                // 모바일에서 캔버스가 축소되어도 읽을 수 있도록 상단 최소 크기를 확보한다.
                fontSize: 22,
                fontWeight: '700',
                fill: 0xb9c9e8
            }
        });
        this.resetChipText.anchor.set(0.5);
        this.resetChip.addChild(this.resetChipText);
        this.container.addChild(this.resetChip);
        this._drawResetChip();

        // 우상단 설정 버튼
        this.settingsBtn = new PIXI.Container();
        this.settingsBtn.eventMode = 'static';
        this.settingsBtn.cursor = 'pointer';
        const settingsBg = new PIXI.Graphics();
        settingsBg.roundRect(-34, -34, 68, 68, 20);
        settingsBg.fill({ color: COLOR_PANEL, alpha: 0.85 });
        settingsBg.stroke({ color: COLOR_CYAN, alpha: 0.3, width: 1.5 });
        this.settingsBtn.addChild(settingsBg);

        const gear = createGearIcon(34, 0xe6f8ff);
        gear.x = -17;
        gear.y = -17;
        this.settingsBtn.addChild(gear);
        this._bindPress(this.settingsBtn, 0.94, () => this.handlers.onSettings?.());
        this.container.addChild(this.settingsBtn);
    }

    _buildTitle() {
        this.titleGroup = new PIXI.Container();
        this.centerGroup.addChild(this.titleGroup);

        // 2) 부드러운 컬러 글로우
        const glowTex = makeCanvasTexture(512, 512, (ctx) => {
            const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
            g.addColorStop(0, 'rgba(0, 242, 255, 0.42)');
            g.addColorStop(0.45, 'rgba(110, 60, 255, 0.16)');
            g.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 512, 512);
        });
        this.titleGlow = new PIXI.Sprite(glowTex);
        this.titleGlow.anchor.set(0.5);
        this.titleGlow.width = 720;
        this.titleGlow.height = 440;
        this.titleGlow.blendMode = 'add';
        this.titleGroup.addChild(this.titleGlow);

        // 3) 로고 뒤를 가로지르는 총알 궤적
        this.titleBullets = new PIXI.Container();
        this.titleGroup.addChild(this.titleBullets);
        const bulletColors = [0xff2d78, 0xff9900, COLOR_CYAN, 0xbf00ff, 0xff2d78];
        this._bulletSprites = bulletColors.map((color, i) => {
            const b = this._createBulletStreak(color, i % 2 === 0 ? 1 : 0.75);
            b.visible = false;
            this.titleBullets.addChild(b);
            return b;
        });

        // 4) 1행: 피해라
        const mainFill = new PIXI.FillGradient({
            type: 'linear',
            start: { x: 0, y: 0 },
            end: { x: 0, y: 1 },
            colorStops: [
                { offset: 0, color: 0xffffff },
                { offset: 0.55, color: 0xd9fdff },
                { offset: 1, color: 0x5fe9ff }
            ],
            textureSpace: 'local'
        });
        /** @type {PIXI.TextStyleOptions} */
        const mainStyle = {
            fontFamily: UI_FONT_FAMILY,
            fontSize: 132,
            fontWeight: '900',
            fill: mainFill,
            letterSpacing: -2,
            stroke: { color: 0x041733, width: 12, join: 'round' },
            dropShadow: { alpha: 0.9, angle: Math.PI / 2, blur: 26, color: COLOR_CYAN, distance: 0 },
            padding: 30
        };
        this.titleMain = new PIXI.Text({ text: '피해라', style: mainStyle });
        this.titleMain.anchor.set(0.5);
        this.titleGroup.addChild(this.titleMain);

        // 5) 2행: 총알을 (위험 컬러 — 핑크→오렌지)
        const subFill = new PIXI.FillGradient({
            type: 'linear',
            start: { x: 0, y: 0 },
            end: { x: 0, y: 1 },
            colorStops: [
                { offset: 0, color: 0xffe0ef },
                { offset: 0.35, color: 0xff4f9a },
                { offset: 1, color: 0xff8a1e }
            ],
            textureSpace: 'local'
        });
        /** @type {PIXI.TextStyleOptions} */
        const subStyle = {
            fontFamily: UI_FONT_FAMILY,
            fontSize: 112,
            fontWeight: '900',
            fill: subFill,
            letterSpacing: -1,
            stroke: { color: 0x2a0617, width: 12, join: 'round' },
            dropShadow: { alpha: 0.85, angle: Math.PI / 2, blur: 26, color: 0xff2d78, distance: 0 },
            padding: 30
        };
        this.titleSub = new PIXI.Text({ text: '총알을', style: subStyle });
        this.titleSub.anchor.set(0.5);
        this.titleSub.rotation = -0.05;
        this.titleGroup.addChild(this.titleSub);

        // 7) 반짝이 별
        this.titleSparkles = new PIXI.Container();
        this.titleGroup.addChild(this.titleSparkles);
        const sparkleSpots = [
            [-250, -120, 1],
            [235, -95, 0.8],
            [-205, 95, 0.7],
            [262, 70, 1],
            [40, -150, 0.6]
        ];
        this._sparkles = sparkleSpots.map(([x, y, s]) => {
            const star = this._createSparkle(s);
            star.x = x;
            star.y = y;
            star.alpha = 0;
            this.titleSparkles.addChild(star);
            return star;
        });
    }

    _createBulletStreak(color, scale = 1) {
        const c = new PIXI.Container();
        const tail = new PIXI.Graphics();
        const len = 150;
        // 꼬리는 여러 겹으로 점점 옅어지게
        for (let i = 0; i < 6; i++) {
            const t = i / 6;
            tail.poly([-len * (1 - t), -1.5 - t * 4, 0, -6, 0, 6, -len * (1 - t), 1.5 + t * 4]);
            tail.fill({ color, alpha: 0.05 + t * 0.06 });
        }
        c.addChild(tail);
        const head = new PIXI.Graphics();
        head.circle(0, 0, 12);
        head.fill({ color, alpha: 0.35 });
        head.circle(0, 0, 7);
        head.fill({ color });
        head.circle(0, 0, 3.5);
        head.fill({ color: 0xffffff });
        c.addChild(head);
        c.scale.set(scale);
        return c;
    }

    _createSparkle(scale = 1) {
        const g = new PIXI.Graphics();
        const r = 16;
        g.poly([0, -r, r * 0.22, -r * 0.22, r, 0, r * 0.22, r * 0.22, 0, r, -r * 0.22, r * 0.22, -r, 0, -r * 0.22, -r * 0.22]);
        g.fill({ color: 0xffffff });
        g.circle(0, 0, r * 0.5);
        g.fill({ color: COLOR_CYAN, alpha: 0.35 });
        g.scale.set(scale);
        return g;
    }

    _buildHint() {
        this.hintText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 26,
                fontWeight: '600',
                fill: 0x9fb8d6,
                align: 'center',
                wordWrap: true,
                wordWrapWidth: CONTENT_W - 48,
                breakWords: true,
                lineHeight: 32
            }
        });
        this.hintText.anchor.set(0.5);
        this.centerGroup.addChild(this.hintText);
    }

    _buildStatusCard() {
        const W = CONTENT_W;
        const H = 78;
        this.statusBar = new PIXI.Container();
        this.statusBarBg = new PIXI.Graphics();
        this.statusBarBg.roundRect(-W / 2, -H / 2, W, H, 20);
        this.statusBarBg.fill({ color: COLOR_PANEL, alpha: 0.86 });
        this.statusBarBg.stroke({ color: COLOR_CYAN, alpha: 0.26, width: 1.5 });
        this.statusBar.addChild(this.statusBarBg);

        // 에너지는 시작 버튼 안에 표시한다. 기존 영역은 API 호환을 위해 유지한다.
        this.energyHitArea = new PIXI.Container();
        this.energyHitArea.eventMode = 'none';
        this.statusBar.addChild(this.energyHitArea);

        this.energyUnitsContainer = new PIXI.Container();
        this.energyUnitsContainer.visible = false;
        this.energyUnitsContainer.x = -W / 2 + 20;
        this.energyUnitsContainer.y = -20;
        this.statusBar.addChild(this.energyUnitsContainer);

        this.energyRechargeText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 22,
                fontWeight: '600',
                fill: 0x9eb2cc
            }
        });
        this.energyRechargeText.anchor.set(0, 0.5);
        this.energyRechargeText.y = 0;
        this.energyRechargeText.visible = false;
        this.statusBar.addChild(this.energyRechargeText);

        // 실드 UI는 별도 아이콘 없이 주인공을 직접 탭하는 방식으로 동작한다.
        const shieldHitRadius = 92;
        this.shieldBtn = new PIXI.Container();
        this.shieldBtn.x = 0;
        this.shieldBtn.eventMode = 'static';
        this.shieldBtn.cursor = 'pointer';
        this.shieldBtn.hitArea = new PIXI.Circle(0, 0, shieldHitRadius);

        // 주인공을 직접 누르게 유도하는 명확한 안내만 표시한다.
        this.shieldPrompt = new PIXI.Container();
        this.shieldPrompt.eventMode = 'none';
        this.shieldPromptText = new PIXI.Text({
            text: 'Tap to equip shield',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 20,
                fontWeight: '700',
                fill: 0xeef8ff,
                stroke: { color: 0x031a36, width: 5 }
            }
        });
        this.shieldPromptText.anchor.set(0.5);
        this.shieldPromptText.y = -108;
        this.shieldPrompt.addChild(this.shieldPromptText);
        this.centerGroup.addChild(this.shieldPrompt);

        this._bindPress(this.shieldBtn, 0.96, () => this.handlers.onShieldClick?.());

        // 에너지 통합 이후 상태바는 표시하지 않고, 주인공 탭 영역만 사용한다.
        this.statusBar.visible = false;
        this.centerGroup.addChild(this.statusBar);
        this.centerGroup.addChild(this.shieldBtn);
    }

    _buildFeedback() {
        this.feedbackBox = new PIXI.Container();
        this.feedbackBox.visible = false;
        this.feedbackBg = new PIXI.Graphics();
        this.feedbackBox.addChild(this.feedbackBg);
        this.feedbackText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 24,
                fontWeight: '700',
                fill: 0xffffff
            }
        });
        this.feedbackText.anchor.set(0.5);
        this.feedbackBox.addChild(this.feedbackText);
        this.centerGroup.addChild(this.feedbackBox);
    }

    _buildMissionRow() {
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
                fontSize: 25,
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
                fontSize: 21,
                fontWeight: '700',
                fill: COLOR_CYAN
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
                fontSize: 19,
                fontWeight: '800',
                fill: 0x161204
            }
        });
        this.missionBoostText.anchor.set(0.5);
        this.missionTrigger.addChild(this.missionBoostText);

        // 코인 잔액은 상단 칩으로 이동 — 여기선 '보상 받기' 안내/화살표만
        this.missionCoinsText = new PIXI.Text({
            text: '›',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 30,
                fontWeight: '600',
                fill: 0x8fa3bf
            }
        });
        this.missionCoinsText.anchor.set(1, 0.55);
        this.missionTrigger.addChild(this.missionCoinsText);

        this._bindPress(this.missionTrigger, 0.98, () => this.handlers.onMissionClick?.());
        this.centerGroup.addChild(this.missionTrigger);
        // 일일 미션 UI는 기능 정리 전까지 임시 비노출한다. 데이터/보상 로직은 유지한다.
        this.missionTrigger.visible = false;
        this.missionTrigger.eventMode = 'none';
        this.updateMissionSummary({ completedCount: 0, totalCount: 3 });
    }

    _buildStartButton() {
        const W = HOME_BUTTON_W;
        const H = HOME_BUTTON_H;
        const R = 20;
        const c = new PIXI.Container();
        c.eventMode = 'static';
        c.cursor = 'pointer';

        // 맥동하는 외곽 글로우
        const pulse = new PIXI.Graphics();
        pulse.roundRect(-W / 2 - 6, -H / 2 - 6, W + 12, H + 12, R + 6);
        pulse.stroke({ color: COLOR_CYAN, alpha: 0.55, width: 4 });
        c.addChild(pulse);

        const fill = new PIXI.FillGradient({
            type: 'linear',
            start: { x: 0, y: 0 },
            end: { x: 0, y: 1 },
            colorStops: [
                { offset: 0, color: 0x7ffbff },
                { offset: 0.5, color: 0x00e1ff },
                { offset: 1, color: 0x0096e0 }
            ],
            textureSpace: 'local'
        });
        const bg = new PIXI.Graphics();
        bg.roundRect(-W / 2, -H / 2, W, H, R);
        bg.fill(fill);
        bg.roundRect(-W / 2, -H / 2, W, H, R);
        bg.stroke({ color: 0xc9fdff, alpha: 0.9, width: 2 });
        // 상단 하이라이트
        bg.roundRect(-W / 2 + 10, -H / 2 + 6, W - 20, H * 0.36, R - 8);
        bg.fill({ color: 0xffffff, alpha: 0.22 });
        c.addChild(bg);

        const text = new PIXI.Text({
            text: '게임 시작',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: BUTTON_LABEL_FONT_SIZE,
                fontWeight: '900',
                fill: 0x032033,
                letterSpacing: 1
            }
        });
        text.anchor.set(0.5);
        c.addChild(text);

        // 재생 아이콘
        const play = new PIXI.Graphics();
        const playScale = BUTTON_ICON_SIZE / 24;
        play.poly([-8 * playScale, -12 * playScale, 13 * playScale, 0, -8 * playScale, 12 * playScale]);
        play.fill({ color: 0x032033 });
        c.addChild(play);

        // 시작 버튼 우측 에너지 배지
        this.startEnergyBadge = new PIXI.Container();
        this.startEnergyBadge.eventMode = 'none';
        this.startEnergyBg = new PIXI.Graphics();
        this.startEnergyBg.roundRect(
            -START_ENERGY_BADGE_W / 2,
            -BUTTON_BADGE_H / 2,
            START_ENERGY_BADGE_W,
            BUTTON_BADGE_H,
            BUTTON_BADGE_H / 2
        );
        this.startEnergyBg.fill({ color: 0x031a36, alpha: 0.82 });
        this.startEnergyBg.stroke({ color: COLOR_CYAN, alpha: 0.85, width: 1.5 });
        this.startEnergyBadge.addChild(this.startEnergyBg);
        this.startEnergyIcon = createBoltIcon(28, true);
        this.startEnergyIcon.x = -64;
        this.startEnergyIcon.y = -15;
        this.startEnergyBadge.addChild(this.startEnergyIcon);
        this.startEnergyText = new PIXI.Text({
            text: '--/--',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: BUTTON_BADGE_TEXT_SIZE,
                fontWeight: '900',
                fill: 0xffffff,
                stroke: { color: 0x031a36, width: 3 }
            }
        });
        this.startEnergyText.anchor.set(0, 0.5);
        this.startEnergyBadge.addChild(this.startEnergyText);
        const relayoutEnergyBadge = () => {
            const iconSize = BUTTON_ICON_SIZE;
            const iconGap = 8;
            const contentWidth = iconSize + iconGap + this.startEnergyText.width;
            const contentLeft = -contentWidth / 2;
            this.startEnergyIcon.x = contentLeft;
            this.startEnergyText.x = contentLeft + iconSize + iconGap;
        };
        relayoutEnergyBadge();
        // 에너지 배지는 버튼 오른쪽에 고정하고, 라벨 영역과 간격을 둔다.
        this.startEnergyBadge.x = W / 2 - START_ENERGY_BADGE_W / 2 - START_ENERGY_RIGHT_MARGIN;
        c.addChild(this.startEnergyBadge);

        const relayout = () => {
            const total = text.width + 34;
            const labelCenterX = -(START_ENERGY_BADGE_W + START_ENERGY_GAP + START_ENERGY_RIGHT_MARGIN) / 2;
            play.x = labelCenterX - total / 2 + 5;
            text.x = play.x + 22 + text.width / 2;
        };
        relayout();

        let lastTapAt = 0;
        this._bindPress(c, 0.97, () => {
            const now = performance.now();
            if (now - lastTapAt < 250) return;
            lastTapAt = now;
            this.handlers.onStartClick?.();
        });

        this.startBtn = {
            container: c,
            bg,
            pulse,
            text,
            setLabel(label) {
                text.text = label;
                relayout();
            },
            setVisible(v) {
                c.visible = v;
            }
        };
        this.centerGroup.addChild(c);
    }

    _buildLeaderboardButton() {
        this.leaderboardBtn = createNeonButton({
            width: HOME_BUTTON_W,
            height: HOME_BUTTON_H,
            label: '리더보드',
            radius: 20,
            borderColor: COLOR_GOLD,
            borderAlpha: 0.75,
            textColor: 0xffe9a8,
            fontSize: BUTTON_LABEL_FONT_SIZE,
            fontWeight: '800',
            glowAlpha: 0.14,
            onTap: () => this.handlers.onLeaderboardClick?.()
        });
        const trophy = createTrophyIcon(BUTTON_ICON_SIZE, COLOR_GOLD);
        this.leaderboardBtn.container.addChild(trophy);
        const btn = this.leaderboardBtn;
        const baseSetLabel = btn.setLabel;
        const relayout = () => {
            // 시작 버튼과 동일한 텍스트의 왼쪽 시작점을 사용한다.
            const startTextLeft = this.startBtn.text.x - this.startBtn.text.width / 2;
            const textLeft = startTextLeft;
            btn.text.x = textLeft + btn.text.width / 2;
            trophy.x = textLeft - 12 - 9.5;
        };
        btn.setLabel = (label) => {
            baseSetLabel(label);
            relayout();
        };
        relayout();
        this.centerGroup.addChild(btn.container);
    }

    _buildShopButton() {
        this.shopRow = new PIXI.Container();
        this.centerGroup.addChild(this.shopRow);

        this.shopBtn = createNeonButton({
            width: HOME_BUTTON_W,
            height: HOME_BUTTON_H,
            label: 'Shop',
            radius: 20,
            borderColor: COLOR_GOLD,
            borderAlpha: 0.75,
            textColor: 0xffe9a8,
            fontSize: BUTTON_LABEL_FONT_SIZE,
            fontWeight: '800',
            glowAlpha: 0.04,
            onTap: null
        });
        this.shopRow.addChild(this.shopBtn.container);
        this.shopBtn.container.addChild(this.coinChip);
        this.shopBtn.container.eventMode = 'none';
        this.shopBtn.container.cursor = 'default';
        this.shopBtn.container.alpha = 0.38;
        this.shopBtn.text.visible = false;
        this.shopComingSoonText = new PIXI.Text({
            text: 'COMING SOON',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: 28,
                fontWeight: '900',
                fill: 0xffe9a8,
                stroke: { color: 0x071126, width: 5 },
                letterSpacing: 1.5
            }
        });
        this.shopComingSoonText.anchor.set(0, 0.5);
        this.shopRow.addChild(this.shopComingSoonText);
        this.shopIcon = new PIXI.Text({
            text: '🛒',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: BUTTON_ICON_SIZE,
                fontWeight: '700'
            }
        });
        this.shopIcon.anchor.set(0, 0.5);
        this.shopBtn.container.addChild(this.shopIcon);
        this.shopIcon.visible = false;
        // 다른 메인 버튼처럼 라벨은 왼편에, 코인 잔액은 오른편에 고정한다.
        this.shopBtn.text.anchor.set(0, 0.5);
        this._layoutShopButtonLabel();
    }

    _layoutShopButtonLabel() {
        const textLeft = this.startBtn.text.x - this.startBtn.text.width / 2;
        this.shopIcon.x = textLeft - BUTTON_ICON_SIZE - 8;
        this.shopBtn.text.x = textLeft;
        this._layoutShopComingSoon();
    }

    _layoutShopComingSoon() {
        if (!this.shopComingSoonText) return;
        this.shopComingSoonText.x = this.startBtn.text.x - this.startBtn.text.width / 2;
        this.shopComingSoonText.y = 0;
    }

    _buildMyRank() {
        this.myRankPill = new PIXI.Container();
        this.myRankPill.visible = false;
        this.myRankPill.eventMode = 'none';
        this.myRankBg = new PIXI.Graphics();
        this.myRankPill.addChild(this.myRankBg);
        this.myRankText = new PIXI.Text({
            text: '',
            style: {
                fontFamily: UI_FONT_FAMILY,
                fontSize: BUTTON_BADGE_TEXT_SIZE,
                fontWeight: '700',
                fill: 0xffe07d
            }
        });
        this.myRankText.anchor.set(0.5);
        this.myRankPill.addChild(this.myRankText);
        // 순위 배지는 리더보드 버튼 내부의 오른쪽 영역에 고정한다.
        this.leaderboardBtn.container.addChild(this.myRankPill);
    }

    /** 누르면 살짝 줄어드는 공통 탭 처리 */
    _bindPress(target, pressedScale, onTap) {
        bindPressTap(target, {
            onPress: () => target.scale.set(pressedScale),
            onRelease: () => target.scale.set(1),
            onTap
        });
    }

    _drawCoinChip() {
        const w = START_ENERGY_BADGE_W;
        const iconSize = BUTTON_ICON_SIZE;
        const gap = 8;
        const contentWidth = iconSize + gap + this.coinText.width;
        const contentLeft = (w - contentWidth) / 2;
        this.coinIcon.x = contentLeft + iconSize / 2;
        this.coinText.x = contentLeft + iconSize + gap;
        this.coinChipBg.clear();
        this.coinChipBg.roundRect(0, -BUTTON_BADGE_H / 2, w, BUTTON_BADGE_H, BUTTON_BADGE_H / 2);
        this.coinChipBg.fill({ color: COLOR_PANEL, alpha: 0.85 });
        this.coinChipBg.stroke({ color: COLOR_GOLD, alpha: 0.35, width: 1.5 });
    }

    _drawResetChip() {
        const w = this.resetChipText.width + 32;
        this.resetChipBg.clear();
        this.resetChipBg.roundRect(-w / 2, -25, w, 50, 25);
        this.resetChipBg.fill({ color: COLOR_PANEL, alpha: 0.78 });
        this.resetChipBg.stroke({ color: COLOR_CYAN, alpha: 0.24, width: 1 });
    }

    /** 웹폰트(900 굵기)가 늦게 로드되면 텍스트를 다시 그린다 */
    _refreshFontsWhenReady() {
        if (typeof document === 'undefined' || !document.fonts?.load) return;
        Promise.all([
            document.fonts.load(`900 100px 'Noto Sans KR'`),
            document.fonts.load(`900 100px 'Outfit'`)
        ])
            .then(() => {
                const walk = (node) => {
                    if (node instanceof PIXI.Text) node.style.update();
                    node.children?.forEach(walk);
                };
                walk(this.container);
            })
            .catch(() => {});
    }

    // ─────────────────────────────────────────────────────────────
    // Layout
    // ─────────────────────────────────────────────────────────────

    layout() {
        const w = CONFIG.canvasWidth;
        // 하단 배너 광고 영역을 뺀 실제 사용 가능한 높이
        const bottomInset = Math.round(platformService.getBottomInsetDesign());
        const h = CONFIG.canvasHeight - bottomInset;

        // 상단 바: 상태 표시줄·노치 아래로 배치한다.
        // topInset은 CSS px가 아니라 디자인 해상도 단위로 변환된 값이다.
        const topInset = Math.round(platformService.getTopInsetDesign());
        const topBarY = Math.max(84, topInset + 34 + TOP_BAR_SAFE_GAP);
        this.resetChip.x = w / 2;
        this.resetChip.y = topBarY;
        this.settingsBtn.x = w - 74;
        this.settingsBtn.y = topBarY;

        this.centerGroup.x = w / 2;
        this.centerGroup.y = 0;

        // 화면이 짧으면(배너 때문에 줄어든 경우 포함) 하단 스택을 촘촘한 배치로 옮긴다.
        // 필요 높이: 타이틀 하단(~430) + 플레이어 영역(~220) + 하단 스택(466, 촘촘하면 426)
        // 촘촘한 배치도 요소 사이 최소 10px 이상 간격을 유지한다.
        // 높이: 샵 82, 리더보드 82, 시작 84, 순위 알약 36
        // Bottom stack order: leaderboard -> shop -> start game.
        const NORMAL = { brand: 30, rank: 76, shop: 146, lb: 242, start: 341, status: 341 };
        const COMPACT = { brand: 24, rank: 62, shop: 132, lb: 214, start: 305, status: 305 };
        const t = Math.max(0, Math.min(1, (h - 650 - COMPACT.status) / (NORMAL.status - COMPACT.status)));
        const tight = t < 1;
        /** @param {keyof typeof NORMAL} key */
        const off = (key) => Math.round(COMPACT[key] + (NORMAL[key] - COMPACT[key]) * t);

        // 하단 스택 (아래에서 위로 쌓기)
        this.brandText.x = w / 2;
        this.brandText.y = h - off('brand');
        this.leaderboardBtn.container.y = h - off('lb');
        // shopRow는 이미 centerGroup 안에 있으므로 중앙 오프셋을 중복 적용하지 않는다.
        this.shopRow.x = 0;
        this.shopRow.y = h - off('shop');
        // 샵 버튼은 다른 메인 버튼과 같은 크기·중앙축을 사용한다.
        this.shopBtn.container.x = 0;
        // 코인 뱃지는 샵 버튼 내부 우측에 정렬한다.
        // Graphics bounds begin at x=0, so x is the chip's left edge, not its center.
        this.coinChip.x = HOME_BUTTON_W / 2 - this.coinChip.width - SHOP_COIN_INSET;
        this.coinChip.y = 0;
        this._layoutShopComingSoon();
        this.startBtn.container.y = h - off('start');
        this.statusBar.y = h - off('status');
        this.feedbackBox.y = this.statusBar.y - 39 - 34;

        // 타이틀 블록 (배율 s일 때 윗변 ≈ titleY - 124s, 아랫변 ≈ titleY + 140s)
        // 가운데(플레이어 오브 + 힌트)에 공간이 모자라면 타이틀을 위로 붙이고, 그래도 모자라면 줄인다.
        const stackTop = this.statusBar.y - 39;
        const MID_WITH_HINT = 247;
        const MIN_TITLE_SCALE = 0.72;
        const topmostTitleY = (/** @type {number} */ s) => Math.round(topBarY + 62 + 124 * s);
        const room = (/** @type {number} */ ty, /** @type {number} */ s) => stackTop - (ty + 140 * s);

        let titleScale = 1;
        let titleY = Math.round(Math.max(tight ? 250 : 290, topBarY + 186, Math.min(h * 0.23, 380)));
        if (room(titleY, titleScale) < MID_WITH_HINT) {
            titleY = topmostTitleY(titleScale);
            while (room(titleY, titleScale) < MID_WITH_HINT && titleScale > MIN_TITLE_SCALE) {
                titleScale = Math.max(MIN_TITLE_SCALE, titleScale - 0.02);
                titleY = topmostTitleY(titleScale);
            }
        }
        // 타이틀 로고를 상단 여백에서 조금 내려 화면 중심에 가깝게 배치한다.
        this.titleGroup.y = titleY + 36;
        this.titleGroup.scale.set(titleScale);
        this.titleMain.y = -58;
        this.titleSub.y = 66;
        this.titleSub.x = 8;

        // 플레이어 오브: 타이틀 아래 ~ 상태 카드 위 사이 중앙. 그래도 좁으면 힌트를 숨긴다.
        const titleBottom = titleY + 140 * titleScale;
        // 힌트까지 들어갈 공간이 없으면 힌트를 숨기고 오브만 가운데에 둔다
        const showHint = room(titleY, titleScale) >= MID_WITH_HINT - 10;
        const mid = (titleBottom + stackTop) / 2;
        const playerY = Math.round(showHint ? mid - 26 : mid);
        this.playerSlotLocalY = playerY;
        this.hintText.y = playerY + 140;
        this.hintText.visible = showHint;

        this.playerSlotPos = {
            x: this.centerGroup.x,
            y: playerY
        };

        // 보이지 않는 탭 영역을 주인공 중심에 맞춘다.
        this.shieldBtn.x = 0;
        this.shieldBtn.y = playerY;
        this.shieldPrompt.x = 0;
        this.shieldPrompt.y = playerY;
    }

    getPlayerPosition() {
        return { ...this.playerSlotPos };
    }

    // ─────────────────────────────────────────────────────────────
    // Data setters (StartScreen에서 호출)
    // ─────────────────────────────────────────────────────────────

    setHintText(text) {
        const nextText = text || '';
        if (!this.hintText || this.hintText.text === nextText) return;

        // 첫 문구는 즉시 표시하고, 이후 팁 교체부터 페이드 전환을 적용한다.
        if (!this.hintText.text) {
            this.hintText.text = nextText;
            this.hintText.alpha = 1;
            return;
        }

        const baseY = this.hintText.y;
        gsap.killTweensOf(this.hintText);
        gsap.to(this.hintText, {
            alpha: 0,
            y: baseY - 8,
            duration: 0.16,
            ease: 'power2.in',
            onComplete: () => {
                this.hintText.text = nextText;
                this.hintText.y = baseY + 8;
                gsap.to(this.hintText, {
                    alpha: 1,
                    y: baseY,
                    duration: 0.3,
                    ease: 'power2.out'
                });
            }
        });
    }

    setTitle(main, sub) {
        this.titleMain.text = main || '';
        this.titleSub.text = sub || '';
        this.titleSub.visible = !!sub;

        // 영어처럼 긴 타이틀은 폭에 맞게 축소
        const maxW = Math.min(CONFIG.canvasWidth - 80, 640);
        for (const t of [this.titleMain, this.titleSub]) {
            gsap.killTweensOf(t.scale);
            t.scale.set(1);
            if (t.width > maxW) t.scale.set(maxW / t.width);
        }
        this._subBaseScale = this.titleSub.scale.x;
    }

    setButtonLabels(startLabel, leaderboardLabel, shopLabel, shopComingSoonLabel) {
        if (startLabel) this.startBtn.setLabel(startLabel);
        if (leaderboardLabel) this.leaderboardBtn.setLabel(leaderboardLabel);
        if (shopLabel) this.shopBtn.text.text = shopLabel;
        if (shopComingSoonLabel) this.shopComingSoonText.text = shopComingSoonLabel;
        this._layoutShopButtonLabel();
    }

    updateResetCountdown(text) {
        if (!text) return;
        this.resetChipText.text = text;
        this._drawResetChip();
    }

    updateEnergy({ energy, maxEnergy, rechargeText }) {
        while (this.energyUnitsContainer.children.length > 0) {
            const child = this.energyUnitsContainer.removeChildAt(0);
            child.destroy();
        }
        const total = maxEnergy || 3;
        const size = 40;
        const gap = 8;
        for (let i = 0; i < total; i++) {
            const unit = new PIXI.Container();
            unit.x = i * (size + gap);
            const bg = new PIXI.Graphics();
            const filled = i < energy;
            bg.roundRect(0, 0, size, size, 12);
            bg.fill({ color: filled ? COLOR_CYAN : 0xffffff, alpha: filled ? 0.16 : 0.04 });
            bg.stroke({ color: filled ? COLOR_CYAN : 0xffffff, alpha: filled ? 0.6 : 0.14, width: 1.5 });
            unit.addChild(bg);

            const bolt = createBoltIcon(24, filled);
            bolt.x = (size - 24) / 2;
            bolt.y = (size - 24) / 2;
            unit.addChild(bolt);
            this.energyUnitsContainer.addChild(unit);
        }

        this.energyRechargeText.x = this.energyUnitsContainer.x + total * (size + gap) + 6;
        this.energyRechargeText.text = rechargeText || '';
        this.energyRechargeText.visible = !!rechargeText;

        if (this.startEnergyText) {
            this.startEnergyText.text = `${energy}/${maxEnergy}`;
            this.startEnergyIcon.tint = energy > 0 ? COLOR_CYAN : 0x7c8799;
            this.startEnergyText.style.fill = 0xffffff;
            const iconSize = 28;
            const iconGap = 8;
            const contentWidth = iconSize + iconGap + this.startEnergyText.width;
            const contentLeft = -contentWidth / 2;
            this.startEnergyIcon.x = contentLeft;
            this.startEnergyText.x = contentLeft + iconSize + iconGap;
        }
    }

    updateShield({
        isEquipped,
        tagText,
        affordable,
        coinText,
        label = '',
        promptText = '',
        equippedPromptText = '',
        usedPromptText = ''
    }) {
        this.shieldBtn.cursor = affordable || isEquipped ? 'pointer' : 'default';
        const state = isEquipped ? 'equipped' : affordable ? 'available' : 'used';
        const stateText =
            state === 'equipped'
                ? equippedPromptText || 'Shield ready · blocks 1 hit'
                : state === 'available'
                  ? promptText
                  : usedPromptText || 'Used today';
        this.shieldPrompt.visible = true;
        this.shieldPromptText.text = stateText;

        this.handlers.onShieldVisualState?.(state);

        // 코인 잔액 → 상단 칩
        const coins = String(coinText || '0').replace(/C$/i, '');
        this.coinText.text = coins;
        this._drawCoinChip();
    }

    showCoinRewardAnimation(amount) {
        const reward = Number(amount);
        if (!Number.isFinite(reward) || reward <= 0) return;

        // 팝업 종료 후 현재 잔액에서 보상 금액까지 3초 동안 카운트업한다.
        const endCoins = Math.max(0, Math.floor(Number(this.coinText.text) || 0));
        const startCoins = Math.max(0, endCoins - Math.floor(reward));
        const counter = { value: startCoins };
        gsap.killTweensOf(this.coinText);
        gsap.killTweensOf(this.coinText.scale);
        this.coinText.scale.set(1);
        this.coinText.text = String(startCoins);
        this._drawCoinChip();

        gsap.to(counter, {
            value: endCoins,
            duration: 3,
            ease: 'none',
            onUpdate: () => {
                this.coinText.text = String(Math.floor(counter.value));
                this._drawCoinChip();
            },
            onComplete: () => {
                this.coinText.text = String(endCoins);
                this._drawCoinChip();
                this.coinText.scale.set(1);
            }
        });
        // 카운트업 중 숫자만 0.3초 주기로 반복 펄스한다.
        gsap.to(this.coinText.scale, {
            x: 1.12,
            y: 1.12,
            duration: 0.15,
            repeat: 9,
            yoyo: true,
            ease: 'sine.inOut',
            onComplete: () => this.coinText.scale.set(1)
        });
    }

    updateMissionSummary({
        title = '',
        completedCount = 0,
        totalCount = 0,
        hasClaimable = false,
        boostActive = false,
        coinsText = ''
    }) {
        void coinsText; // 코인 잔액은 상단 칩에 표시
        const w = CONTENT_W;
        const h = 66;
        const accent = hasClaimable ? 0x4ce89f : COLOR_CYAN;
        this.missionBg.clear();
        this.missionBg.roundRect(-w / 2, -h / 2, w, h, 20);
        this.missionBg.fill({ color: COLOR_PANEL, alpha: 0.86 });
        this.missionBg.stroke({ color: accent, alpha: hasClaimable ? 0.8 : 0.26, width: 1.5 });

        this.missionDot.clear();
        this.missionDot.circle(-w / 2 + 26, 0, 6);
        this.missionDot.fill({ color: accent, alpha: 0.95 });
        this.missionDot.circle(-w / 2 + 26, 0, 10);
        this.missionDot.fill({ color: accent, alpha: 0.18 });

        this.missionTitleText.text = title || '오늘의 미션';
        this.missionTitleText.x = -w / 2 + 46;

        this.missionCountText.text = `${completedCount}/${totalCount}`;
        const pillW = Math.max(46, this.missionCountText.width + 18);
        const pillX = this.missionTitleText.x + this.missionTitleText.width + 12 + pillW / 2;
        this.missionCountBg.clear();
        this.missionCountBg.roundRect(pillX - pillW / 2, -13, pillW, 26, 13);
        this.missionCountBg.fill({ color: accent, alpha: 0.14 });
        this.missionCountBg.stroke({ color: accent, alpha: 0.4, width: 1 });
        this.missionCountText.x = pillX;
        this.missionCountText.style.fill = accent;

        // 미션 버튼의 우측 액션 표시를 다른 버튼과 같은 안쪽 여백으로 정렬
        this.missionCoinsText.x = w / 2 - 28;

        this.missionBoostBg.visible = !!boostActive;
        this.missionBoostText.visible = !!boostActive;
        if (boostActive) {
            const bx = this.missionCoinsText.x - 40;
            this.missionBoostBg.clear();
            this.missionBoostBg.roundRect(bx - 20, -12, 40, 24, 7);
            this.missionBoostBg.fill({ color: COLOR_GOLD, alpha: 0.95 });
            this.missionBoostText.x = bx;
        }
    }

    updateMyRank(text) {
        if (!text) {
            this.myRankPill.visible = false;
            return;
        }
        this.myRankText.text = text;
        const w = START_ENERGY_BADGE_W;
        this.myRankBg.clear();
        this.myRankBg.roundRect(-w / 2, -BUTTON_BADGE_H / 2, w, BUTTON_BADGE_H, BUTTON_BADGE_H / 2);
        this.myRankBg.fill({ color: COLOR_GOLD, alpha: 0.12 });
        this.myRankBg.stroke({ color: COLOR_GOLD, alpha: 0.35, width: 1 });
        // 등수 배지를 리더보드 버튼의 오른쪽 끝에 배치한다.
        // 버튼 우측 끝에서 12px 안쪽에 맞춰 우측 정렬
        this.myRankPill.x = HOME_BUTTON_W / 2 - START_ENERGY_RIGHT_MARGIN - w / 2;
        this.myRankPill.y = 0;
        this.myRankPill.visible = true;
    }

    showFeedback(message) {
        if (!message) {
            this.feedbackBox.visible = false;
            return;
        }
        this.feedbackText.text = message;
        const w = Math.min(CONTENT_W, this.feedbackText.width + 40);
        this.feedbackBg.clear();
        this.feedbackBg.roundRect(-w / 2, -22, w, 44, 14);
        this.feedbackBg.fill({ color: 0x1a1e28, alpha: 0.96 });
        this.feedbackBg.stroke({ color: 0xff4d6d, alpha: 0.7, width: 1.5 });
        this.feedbackBox.visible = true;
    }

    // ─────────────────────────────────────────────────────────────
    // Motion
    // ─────────────────────────────────────────────────────────────

    /** 타이틀 등장: 1행이 위에서 떨어지고, 2행이 쾅 하고 박힌다 */
    _playTitleIntro() {
        const main = this.titleMain;
        const sub = this.titleSub;
        const subBaseRot = -0.05;
        const baseMain = main.scale.x;
        const baseSub = this._subBaseScale || 1;

        gsap.killTweensOf([main, main.scale, sub, sub.scale, this.titleGlow]);
        const tl = gsap.timeline();
        tl.fromTo(main, { alpha: 0, y: -170 }, { alpha: 1, y: -58, duration: 0.55, ease: 'bounce.out' }, 0);
        tl.fromTo(
            sub.scale,
            { x: baseSub * 2.4, y: baseSub * 2.4 },
            { x: baseSub, y: baseSub, duration: 0.42, ease: 'back.out(2.2)' },
            0.32
        );
        tl.fromTo(sub, { alpha: 0, rotation: -0.35 }, { alpha: 1, rotation: subBaseRot, duration: 0.42, ease: 'back.out(2)' }, 0.32);
        // 착지 순간 화면 흔들림
        tl.to(this.titleGroup, { x: 8, duration: 0.04, yoyo: true, repeat: 5, ease: 'none' }, 0.7);
        tl.set(this.titleGroup, { x: 0 });
        tl.fromTo(this.titleGlow, { alpha: 0 }, { alpha: 1, duration: 0.6 }, 0.45);
        main.scale.set(baseMain);
    }

    _startLoops() {
        this._stopLoops();
        if (this._reduceMotion) return;
        const add = (t) => this._loopTweens.push(t);

        // 글로우 숨쉬기
        add(gsap.to(this.titleGlow.scale, { x: '*=1.08', y: '*=1.08', duration: 1.8, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
        // 2행 심장박동
        const sub = this.titleSub;
        const base = this._subBaseScale || 1;
        add(
            gsap.to(sub.scale, {
                x: base * 1.05,
                y: base * 1.05,
                duration: 0.5,
                yoyo: true,
                repeat: -1,
                repeatDelay: 0.25,
                ease: 'sine.inOut',
                delay: 1.2
            })
        );

        // 반짝이
        this._sparkles.forEach((star, i) => {
            add(
                gsap.fromTo(
                    star,
                    { alpha: 0, rotation: 0 },
                    { alpha: 1, rotation: Math.PI / 2, duration: 0.45, yoyo: true, repeat: -1, repeatDelay: 1.4 + i * 0.35, delay: 0.8 + i * 0.55, ease: 'sine.inOut' }
                )
            );
        });

        // 총알 궤적: 좌↔우로 가로지르며 무작위 높이
        const span = CONFIG.canvasWidth / 2 + 220;
        const gen = this._loopGen;
        this._bulletSprites.forEach((b, i) => {
            const fromLeft = i % 2 === 0;
            const fly = () => {
                if (gen !== this._loopGen) return;
                const y = -150 + Math.random() * 300;
                const tilt = (Math.random() - 0.5) * 0.25;
                b.visible = true;
                b.rotation = fromLeft ? tilt : Math.PI + tilt;
                b.x = fromLeft ? -span : span;
                b.y = y;
                b.alpha = 0.85;
                const t = gsap.to(b, {
                    x: fromLeft ? span : -span,
                    y: y + Math.sin(tilt) * span * 2 * (fromLeft ? 1 : -1),
                    duration: 1.1 + Math.random() * 0.6,
                    ease: 'none',
                    delay: 0.6 + Math.random() * 2.4,
                    onComplete: fly
                });
                add(t);
            };
            add(gsap.delayedCall(i * 0.7, fly));
        });

        // 게임 시작 버튼 맥동
        const pulse = this.startBtn.pulse;
        add(gsap.fromTo(pulse, { alpha: 0.9 }, { alpha: 0.15, duration: 1.1, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
    }

    _stopLoops() {
        // 세대 번호를 올려 예약된 총알 재발사(fly)를 무효화
        this._loopGen = (this._loopGen || 0) + 1;
        this._loopTweens.forEach((t) => t.kill());
        this._loopTweens = [];
        gsap.killTweensOf(this._bulletSprites);
        this._bulletSprites?.forEach((b) => (b.visible = false));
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
            if (!this._reduceMotion) this._playTitleIntro();
        } else {
            this.container.alpha = 1;
            onComplete?.();
        }
        this._startLoops();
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
        this._stopLoops();
        this.container.visible = false;
        this.container.alpha = 1;
    }
}
