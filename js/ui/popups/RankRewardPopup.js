import BasePopup from './BasePopup.js';
import { soundManager } from '../../services/SoundManager.js';
import { localization } from '../../config/Localization.js';
import { hapticManager } from '../../services/HapticManager.js';
import authManager from '../../services/AuthManager.js';
import gsap from 'gsap';
import { GameConfig, SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';

/**
 * 순위 보상 팝업 클래스
 * 랭킹에 따른 보상을 표시하고 지급합니다.
 */
export default class RankRewardPopup extends BasePopup {
    constructor(popupManager) {
        super('rank-reward-modal', popupManager);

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

        // GSAP 애니메이션: 별 아이콘 맥동
        const starIcons = this.element.querySelectorAll('.star-icon');
        starIcons.forEach((star) => {
            gsap.to(star, {
                scale: 1.2,
                opacity: 1,
                duration: 0.75,
                repeat: -1,
                yoyo: true,
                ease: 'power1.inOut',
                startAt: { scale: 1, opacity: 0.8 }
            });
        });

        super.onMount();
    }

    bindEvents() {
        if (this.btnConfirm) {
            this.addListener(this.btnConfirm, 'click', async () => {
                this.playClickSound();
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

            // 순위별 클래스 및 애니메이션 설정
            let shineDuration = 2; // 기본값
            if (rank === 1) {
                this.rankValueText.classList.add('rank-1st');
                shineDuration = 2;
            } else if (rank === 2) {
                this.rankValueText.classList.add('rank-2nd');
                if (this.element) this.element.classList.add('rank-reward-modal-silver');
                shineDuration = 2.5;
            } else if (rank === 3) {
                this.rankValueText.classList.add('rank-3rd');
                if (this.element) this.element.classList.add('rank-reward-modal-bronze');
                shineDuration = 3;
            }

            // GSAP 애니메이션: 순위 배지 반짝임 (shine)
            gsap.fromTo(
                this.rankValueText,
                {
                    backgroundPosition: '0% center'
                },
                {
                    backgroundPosition: '200% center',
                    duration: shineDuration,
                    repeat: -1,
                    ease: 'none'
                }
            );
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

                const startDelay = i * landingInterval + initialDelay;

                // GSAP 애니메이션: 이전 CSS rewardPop 재현
                // 큰 크기에서 작아지면서 등장 + blur/brightness + 튀어오름 효과
                const tl = gsap.timeline({ delay: startDelay });

                // 초기 상태 설정
                gsap.set(img, {
                    scale: 4,
                    opacity: 0,
                    filter: 'blur(2px) brightness(1.5)'
                });

                // 낙하 시작 사운드
                gsap.delayedCall(startDelay, () => {
                    if (soundManager) soundManager.playSFX(SoundKeys.SHIELD_DROPED);
                });

                // 0% → 80%: 큰 크기에서 축소되면서 등장
                tl.to(img, {
                    scale: 1,
                    opacity: 1,
                    filter: 'blur(0px) brightness(2)',
                    duration: 0.32, // 80% of 0.4s
                    ease: 'cubic-bezier(0.175, 0.885, 0.32, 1.275)'
                });

                // 80% → 90%: 살짝 튀어오름
                tl.to(img, {
                    scale: 1.05,
                    duration: 0.04, // 10% of 0.4s
                    ease: 'power1.out'
                });

                // 90% → 100%: 최종 안착
                tl.to(img, {
                    scale: 1,
                    filter: 'blur(0px) brightness(1)',
                    duration: 0.04, // 10% of 0.4s
                    ease: 'power1.inOut',
                    onComplete: () => {
                        img.classList.add('landed');
                        this.spawnConfetti(rank, wrapper);
                        if (soundManager) soundManager.playSFX(SoundKeys.SHIELD_SHATTER);
                        if (hapticManager) hapticManager.medium();

                        // GSAP 애니메이션: 실드 맥동 효과 (shieldPulse)
                        // 랭크별 glow 색상 설정
                        let glowColor;
                        if (rank === 1) {
                            glowColor = 'rgba(255, 215, 0, '; // gold
                        } else if (rank === 2) {
                            glowColor = 'rgba(192, 192, 192, '; // silver
                        } else if (rank === 3) {
                            glowColor = 'rgba(205, 127, 50, '; // bronze
                        } else {
                            glowColor = 'rgba(255, 215, 0, '; // 기본 gold
                        }

                        gsap.to(img, {
                            filter: `drop-shadow(0 0 25px ${glowColor}1)) brightness(1.6)`,
                            scale: 1.15,
                            duration: 1,
                            repeat: -1,
                            yoyo: true,
                            ease: 'power1.inOut',
                            startAt: {
                                filter: `drop-shadow(0 0 10px ${glowColor}0.8)) brightness(1.1)`,
                                scale: 1
                            }
                        });
                    }
                });

                wrapper.appendChild(img);
                this.iconsContainer.appendChild(wrapper);
            }

            // 최종 축하 효과
            const finalBoomDelay =
                rewardCount * landingInterval +
                initialDelay +
                GameConfig.RankReward.FINAL_BOOM_DELAY;

            gsap.delayedCall(finalBoomDelay, () => {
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

            // 물리 기반 포물선 운동 계산
            const fallDistance = 1200;
            const txScaled = tx * 2;
            const vx = txScaled;
            const ay = (0.7 * ty - 0.3 * fallDistance) / -0.21;
            const vy = ty + fallDistance - ay;

            // GSAP을 사용한 Confetti 애니메이션
            gsap.fromTo(
                particle,
                {
                    x: 0,
                    y: 0,
                    rotation: 0,
                    scale: 0,
                    opacity: 0
                },
                {
                    duration: duration,
                    delay: delayTime,
                    ease: 'none',
                    onUpdate: function () {
                        const progress = this.progress();

                        // 포물선 운동
                        const curX = vx * progress;
                        const curY = ay * progress * progress + vy * progress;
                        const curRot = rotation * progress;

                        // Scale 애니메이션 (초반 확대 후 축소)
                        const curScale =
                            progress < 0.1 ? (progress / 0.1) * 1.5 : 1.5 - (progress - 0.1) * 1.1;

                        // Opacity 애니메이션 (페이드 인/아웃)
                        const curOpacity =
                            progress < 0.1 ? progress / 0.1 : 1 - (progress - 0.8) / 0.2;

                        gsap.set(particle, {
                            x: curX,
                            y: curY,
                            rotation: curRot,
                            scale: Math.max(0, curScale),
                            opacity: Math.max(0, Math.min(1, curOpacity))
                        });
                    }
                }
            );
        }

        // 클린업
        gsap.delayedCall(GameConfig.RankReward.CLEANUP_DELAY, () => {
            if (container.parentNode) {
                container.parentNode.removeChild(container);
            }
        });
    }

    show(rank, rewardCount) {
        this.lastRank = rank;
        this.lastRewardCount = rewardCount;
        super.show({ rank, rewardCount });
        this.logAnalyticsEvent(AnalyticsEvents.RANK_REWARD_POPUP_OPEN, {
            rank,
            rewardCount
        });
    }

    destroy() {
        // GSAP 애니메이션 정리
        if (this.element) {
            gsap.killTweensOf(this.element.querySelectorAll('*'));
            gsap.killTweensOf(this.element);
        }

        // 팝업은 1회성 로드이므로 리소스 완전 삭제
        super.destroy();

        if (this.popupManager) {
            // 참조 보존
        }
        this.btnConfirm = null;
        this.rankValueText = null;
        this.rankMessageText = null;
        this.rewardCountText = null;
        this.iconsContainer = null;
        this.visualContainer = null;
    }

    hide() {
        super.hide(() => {
            if (this.onHide) this.onHide();
            this.destroy();
        });
    }

    async claimReward() {
        // [Test Mode] 테스트 중이면 로컬에서 즉시 지급 처리
        if (this.isTestMode) {
            const game = this.popupManager.game;
            if (game && game.shieldManager) {
                game.shieldManager.addShields(this.testRewardCount);
            }
            if (soundManager) soundManager.playSFX('score_count');
            gsap.delayedCall(0.5, () => {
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
                this.logAnalyticsEvent(AnalyticsEvents.RANK_REWARD_CLAIM_CLICK, {
                    rank: this.lastRank,
                    rewardCount: result.rewardCount
                });
                gsap.delayedCall(0.5, () => {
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
