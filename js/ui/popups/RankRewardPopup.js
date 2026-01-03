import BaseComponent from '../BaseComponent.js';
import { soundManager } from '../../services/SoundManager.js';
import { localization } from '../../config/Localization.js';
import { hapticManager } from '../../services/HapticManager.js';
import authManager from '../../services/AuthManager.js';

/**
 * 순위 보상 팝업 클래스
 * 랭킹에 따른 보상을 표시하고 지급합니다.
 */
export default class RankRewardPopup extends BaseComponent {
    constructor(popupManager) {
        super('rank-reward-modal');
        this.popupManager = popupManager;

        this.btnConfirm = this.qs('#btn-rank-reward-confirm');
        this.rankValueText = this.qs('#rank-reward-value');
        this.rankMessageText = this.qs('#rank-reward-message');
        this.rewardCountText = this.qs('#rank-reward-count');
        this.iconsContainer = this.qs('#rank-reward-icons');
        this.visualContainer = this.qs('#rank-reward-visual');

        this.onHide = null;
        this.isTestMode = false;
        this.testRankValue = 0;
        this.testRewardCount = 0;

        this.mount();
    }

    bindEvents() {
        if (this.btnConfirm) {
            this.btnConfirm.onclick = async () => {
                if (soundManager) soundManager.playSFX('click');
                this.btnConfirm.classList.add('disabled');
                await this.claimReward();
                this.btnConfirm.classList.remove('disabled');
                this.hide();
            };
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
            const landingInterval = 0.45;
            const initialDelay = 0.3;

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

                const impactTiming = (i * landingInterval + initialDelay + 0.35) * 1000;

                setTimeout(() => {
                    img.style.opacity = '1';
                    img.style.animation = '';
                    img.classList.add('landed');

                    this.spawnConfetti(rank, wrapper);

                    if (soundManager) soundManager.playSFX('shield_shatter');
                    if (hapticManager) hapticManager.medium();
                }, impactTiming);

                wrapper.appendChild(img);
                this.iconsContainer.appendChild(wrapper);
            }

            const finalBoomTiming = (rewardCount * landingInterval + initialDelay + 0.6) * 1000;
            setTimeout(() => {
                this.spawnConfetti(rank, this.visualContainer, true);
                if (soundManager) soundManager.playSFX('score_count');
                if (hapticManager) hapticManager.heavy();
            }, finalBoomTiming);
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

        let count = isFinale ? 100 : 30;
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
            const delay = Math.random() * (isFinale ? 0.4 : 0.15);

            particle.style.width = `${size}px`;
            particle.style.height = `${size * 0.6}px`;

            container.appendChild(particle);

            const startTime = performance.now() + delay * 1000;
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

        setTimeout(() => {
            if (container.parentNode) {
                container.parentNode.removeChild(container);
            }
        }, 6000);
    }

    show(rank, rewardCount) {
        super.show({ rank, rewardCount });
        if (this.popupManager && this.element) {
            this.popupManager.showPopup(this.element);
        }
    }

    onUnmount() {
        if (this.onHide) this.onHide();
    }

    hide() {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element);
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
            setTimeout(() => {
                this.hide();
            }, 500);
            return;
        }

        const userId = authManager.getUserId();
        if (!userId) return;

        const game = this.popupManager.game;
        let result;

        if (game && game.shieldManager) {
            result = await game.shieldManager.claimRankReward();
        }

        if (result && result.rewardCount > 0) {
            if (soundManager) soundManager.playSFX('score_count');
            setTimeout(() => {
                this.hide();
            }, 500);
        } else {
            this.hide();
        }
    }

    getOrdinal(n) {
        const s = ['th', 'st', 'nd', 'rd'];
        const v = n % 100;
        return s[(v - 20) % 10] || s[v] || s[0];
    }
}

if (import.meta.env.DEV || import.meta.env.VITE_DEBUG === 'true') {
    /** @type {any} */ (window).testRank = async (rank = 1, count = 3, lang) => {
        const game = /** @type {any} */ (window).game;
        if (!game) return;

        let popup = game.uiManager?.popupManager?.rankRewardPopup;

        if (!popup && game.uiManager?.popupManager) {
            const { default: RankRewardPopupClass } = await import('./RankRewardPopup.js');
            game.uiManager.popupManager.rankRewardPopup = new RankRewardPopupClass(
                game.uiManager.popupManager
            );
            popup = game.uiManager.popupManager.rankRewardPopup;
        }

        if (popup) {
            if (lang && game.localization) {
                game.localization.lang = lang;
                game.localization.apply();
                game.updateModalLocalization();
            }

            popup.isTestMode = true;
            popup.testRankValue = rank;
            popup.testRewardCount = count;

            popup.onHide = () => {
                game.uiManager.setInteractionLocked(false);
                popup.isTestMode = false;
            };

            popup.show(rank, count);
        }
    };
}
