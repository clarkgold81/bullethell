import BaseComponent from '../BaseComponent.js';
import { soundManager } from '../../services/SoundManager.js';
import { localization } from '../../config/Localization.js';
import { hapticManager } from '../../services/HapticManager.js';
import authManager from '../../services/AuthManager.js';
import { delay } from '../../utils/AsyncUtils.js';
import { GameConfig, SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';

/**
 * 순위 보상 팝업 클래스
 * 랭킹에 따른 보상을 표시하고 지급합니다.
 */
export default class RankRewardPopup extends BaseComponent {
    constructor(popupManager) {
        super('rank-reward-modal');
        this.popupManager = popupManager;

        this.onHide = null;
        this.isTestMode = false;
        this.testRankValue = 0;
        this.testRewardCount = 0;
    }

    getTemplate() {
        return `
            <div id="rank-reward-modal" class="modal-overlay hidden">
                <div class="modal-content pop-in">
                    <h2 data-i18n="rank_reward_title">순위 달성 보상</h2>
                    <div class="rank-reward-visual" id="rank-reward-visual">
                        <div class="star-icon">★</div>
                        <div class="rank-badge" id="rank-reward-value">1st</div>
                        <div class="star-icon">★</div>
                    </div>
                    <div class="rank-reward-info">
                        <p class="rank-reward-msg" id="rank-reward-message">
                            어제 리더보드 1위를 기록했습니다!
                        </p>
                        <div class="reward-item-box" id="rank-reward-icons">
                            <!-- Icons will be injected here -->
                        </div>
                    </div>
                    <div class="modal-buttons">
                        <button id="btn-rank-reward-confirm" class="game-btn theme-primary" data-i18n="btn_congrats">
                            축하합니다!
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    onMount() {
        this.btnConfirm = this.qs('#btn-rank-reward-confirm');
        this.rankValueText = this.qs('#rank-reward-value');
        this.rankMessageText = this.qs('#rank-reward-message');
        this.rewardCountText = this.qs('#rank-reward-count');
        this.iconsContainer = this.qs('#rank-reward-icons');
        this.visualContainer = this.qs('#rank-reward-visual');

        if (localization) {
            localization.apply(this.element);
        }

        super.onMount();
    }

    bindEvents() {
        if (this.btnConfirm) {
            this.addListener(this.btnConfirm, 'click', async () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                this.btnConfirm.classList.add('disabled');
                await this.claimReward();
                this.btnConfirm.classList.remove('disabled');
                this.hide();
            });
        }
    }

    render(data) {
        if (!data) return;
        const { rank, rewardCount } = data;

        if (this.rankValueText) {
            const ordinal = this.getOrdinal(rank);
            this.rankValueText.innerText = `${rank}${ordinal}`;

            this.rankValueText.classList.remove('rank-1st', 'rank-2nd', 'rank-3rd');
            if (this.element) {
                this.element.classList.remove(
                    'rank-reward-modal-silver',
                    'rank-reward-modal-bronze'
                );
            }

            if (rank === 1) {
                this.rankValueText.classList.add('rank-1st');
            } else if (rank === 2) {
                this.rankValueText.classList.add('rank-2nd');
                if (this.element) this.element.classList.add('rank-reward-modal-silver');
            } else if (rank === 3) {
                this.rankValueText.classList.add('rank-3rd');
                if (this.element) this.element.classList.add('rank-reward-modal-bronze');
            }
        }

        if (this.rankMessageText) {
            const msgKey = `rank_reward_msg_${rank}`;
            this.rankMessageText.innerText = localization.get(msgKey) || `You ranked ${rank}th!`;
        }

        if (this.iconsContainer) {
            this.iconsContainer.innerHTML = '';
            const landingInterval = GameConfig.RankReward.LANDING_INTERVAL;
            const initialDelay = GameConfig.RankReward.INITIAL_DELAY;

            for (let i = 0; i < rewardCount; i++) {
                const wrapper = document.createElement('div');
                wrapper.className = 'rank-reward-shield-wrapper';

                const img = document.createElement('img');
                img.src = 'assets/ui/shield.png';
                img.className = 'rank-reward-shield-icon';
                img.style.animation = `rewardPop 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${
                    i * landingInterval + initialDelay
                }s forwards`;
                img.style.opacity = '0';

                const startTiming = (i * landingInterval + initialDelay) * 1000;
                const impactTiming =
                    (i * landingInterval + initialDelay + GameConfig.RankReward.IMPACT_OFFSET) *
                    1000;

                // 낙하 시작 사운드
                delay(startTiming).then(() => {
                    if (soundManager) soundManager.playSFX(SoundKeys.SHIELD_DROPED);
                });

                // 낙하 완료 및 충격 효과
                delay(impactTiming).then(() => {
                    img.style.opacity = '1';
                    img.style.animation = '';
                    img.classList.add('landed');

                    this.spawnConfetti(rank, wrapper);

                    if (soundManager) soundManager.playSFX(SoundKeys.SHIELD_SHATTER);
                    if (hapticManager) hapticManager.medium();
                });

                wrapper.appendChild(img);
                this.iconsContainer.appendChild(wrapper);
            }

            const finalBoomTiming =
                (rewardCount * landingInterval +
                    initialDelay +
                    GameConfig.RankReward.FINAL_BOOM_DELAY) *
                1000;
            delay(finalBoomTiming).then(() => {
                this.spawnConfetti(rank, this.visualContainer, true);

                if (soundManager) {
                    soundManager.playSFX(SoundKeys.CONGRATULATIONS);
                    soundManager.playSFX(SoundKeys.BOOM);
                    soundManager.playSFX(SoundKeys.SCORE_COUNT);
                }
                if (hapticManager) hapticManager.heavy();
            });
        }
    }

    spawnConfetti(rank, targetElement = null, isFinale = false) {
        if (!this.element) return;

        const container = document.createElement('div');
        container.className = 'confetti-container';

        if (targetElement) {
            const el = /** @type {HTMLElement} */ (targetElement);
            if (getComputedStyle(el).position === 'static') {
                el.style.position = 'relative';
            }
            container.style.left = '50%';
            container.style.top = '50%';
            container.style.transform = 'translate(-50%, -50%)';
            container.style.width = '0px';
            container.style.height = '0px';
            el.appendChild(container);
        } else {
            container.style.left = '50%';
            container.style.top = '50%';
            container.style.transform = 'translate(-50%, -50%)';
            this.element.appendChild(container);
        }

        let count = isFinale
            ? GameConfig.RankReward.CONFETTI_COUNT_FINALE
            : GameConfig.RankReward.CONFETTI_COUNT_DEFAULT;
        if (rank === 1) count *= 1.5;
        else if (rank === 3) count *= 0.7;

        const colors = ['gold', 'silver', 'bronze', 'cyan', 'pink', 'white'];

        for (let i = 0; i < count; i++) {
            const particle = document.createElement('div');
            let colorClass = colors[Math.floor(Math.random() * colors.length)];
            if (rank === 1 && Math.random() > 0.3) colorClass = 'gold';
            else if (rank === 2 && Math.random() > 0.3) colorClass = 'silver';
            else if (rank === 3 && Math.random() > 0.3) colorClass = 'bronze';

            particle.className = `confetti-particle confetti-${colorClass}`;

            const angle = Math.PI * 1.1 + Math.random() * (Math.PI * 0.8);
            let power = isFinale ? 400 + Math.random() * 600 : 150 + Math.random() * 350;
            if (rank === 1) power *= 1.4;

            const tx = Math.cos(angle) * power;
            const ty = Math.sin(angle) * (power * 0.8);

            const size = (isFinale ? 12 : 9) + Math.random() * 12;
            const rotation = (Math.random() - 0.5) * 1800;
            const duration = (isFinale ? 3.5 : 2.8) + Math.random() * 1.5;
            const delayTime = Math.random() * (isFinale ? 0.4 : 0.15);

            particle.style.width = `${size}px`;
            particle.style.height = `${size * 0.6}px`;

            container.appendChild(particle);

            const startTime = performance.now() + delayTime * 1000;
            const durationMs = duration * 1000;

            const fallDistance = 1200;
            const txScaled = tx * 2;
            const vx = txScaled;
            const ay = (0.7 * ty - 0.3 * fallDistance) / -0.21;
            const vy = ty + fallDistance - ay;

            const update = (now) => {
                if (now < startTime) {
                    requestAnimationFrame(update);
                    return;
                }

                const elapsed = now - startTime;
                const t = Math.min(elapsed / durationMs, 1);

                const curX = vx * t;
                const curY = ay * t * t + vy * t;
                const curRot = rotation * t;
                const curScale = t < 0.1 ? (t / 0.1) * 1.5 : 1.5 - (t - 0.1) * 1.1;
                const curOpacity = t < 0.1 ? t / 0.1 : 1 - (t - 0.8) / 0.2;

                particle.style.transform = `translate(${curX}px, ${curY}px) rotate(${curRot}deg) scale(${Math.max(
                    0,
                    curScale
                )})`;
                particle.style.opacity = Math.max(0, Math.min(1, curOpacity)).toString();

                if (t < 1) {
                    requestAnimationFrame(update);
                }
            };
            requestAnimationFrame(update);
        }

        delay(GameConfig.RankReward.CLEANUP_DELAY).then(() => {
            if (container.parentNode) {
                container.parentNode.removeChild(container);
            }
        });
    }

    show(rank, rewardCount) {
        super.show({ rank, rewardCount });
        this.lastRank = rank;
        this.lastRewardCount = rewardCount;
        if (this.popupManager && this.element) {
            this.popupManager.showPopup(this.element);
            AnalyticsManager.logEvent(AnalyticsEvents.RANK_REWARD_POPUP_OPEN, {
                rank,
                rewardCount
            });
        }
    }

    destroy() {
        if (this.onHide) this.onHide();

        // 팝업은 1회성 로드이므로 리소스 완전 삭제
        this.unmount();
        if (this.element) {
            this.element.remove();
            this.element = null;
        }
        if (this.popupManager) {
            this.popupManager.rankRewardPopup = null;
        }
        this.btnConfirm = null;
        this.rankValueText = null;
        this.rankMessageText = null;
        this.rewardCountText = null;
        this.iconsContainer = null;
        this.visualContainer = null;
    }

    hide() {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element, () => {
                this.destroy();
            });
        }
    }

    async claimReward() {
        // [Test Mode] 테스트 중이면 로컬에서 즉시 지급 처리
        if (this.isTestMode) {
            const game = this.popupManager.game;
            if (game && game.shieldManager) {
                game.shieldManager.addShields(this.testRewardCount);
            }
            if (soundManager) soundManager.playSFX('score_count');
            delay(500).then(() => {
                this.hide();
            });
            return;
        }

        const userId = authManager.getUserId();
        if (!userId) return;

        if (this.popupManager && this.popupManager.uiManager) {
            this.popupManager.uiManager.setInteractionLocked(true);
        }

        try {
            const game = this.popupManager.game;
            let result;

            if (game && game.shieldManager) {
                result = await game.shieldManager.claimRankReward();
            }

            if (result && result.rewardCount > 0) {
                if (soundManager) soundManager.playSFX(SoundKeys.SCORE_COUNT);
                AnalyticsManager.logEvent(AnalyticsEvents.RANK_REWARD_CLAIM_CLICK, {
                    rank: this.lastRank,
                    rewardCount: result.rewardCount
                });
                delay(500).then(() => {
                    this.hide();
                });
            } else {
                this.hide();
            }
        } finally {
            if (this.popupManager && this.popupManager.uiManager) {
                this.popupManager.uiManager.setInteractionLocked(false);
            }
        }
    }

    getOrdinal(n) {
        const s = ['th', 'st', 'nd', 'rd'];
        const v = n % 100;
        return s[(v - 20) % 10] || s[v] || s[0];
    }
}
