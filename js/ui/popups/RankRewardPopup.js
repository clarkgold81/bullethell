import { soundManager } from '../../services/SoundManager.js';
import { localization } from '../../config/Localization.js';
import { hapticManager } from '../../services/HapticManager.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import authManager from '../../services/AuthManager.js';

/**
 * 순위 보상 팝업 클래스
 * 랭킹에 따른 보상을 표시하고 지급합니다.
 */
export default class RankRewardPopup {
    constructor(popupManager) {
        this.popupManager = popupManager;
        this.modal = document.getElementById('rank-reward-modal');
        this.btnConfirm = document.getElementById('btn-rank-reward-confirm');

        this.rankValueText = document.getElementById('rank-reward-value');
        this.rankMessageText = document.getElementById('rank-reward-message');
        this.rewardCountText = document.getElementById('rank-reward-count');

        this.onHide = null;
        this.currentRewardCount = 0;

        // 테스트 모드 플래그 (testRank 함수로 호출 시 true)
        this.isTestMode = false;
        this.testRankValue = 0;
        this.testRewardCount = 0;

        this.bindEvents();
    }

    bindEvents() {
        if (this.btnConfirm) {
            this.btnConfirm.onclick = async () => {
                if (soundManager) soundManager.playSFX('click');
                // 버튼 비활성화 (중복 클릭 방지)
                if (this.btnConfirm) this.btnConfirm.classList.add('disabled');

                await this.claimReward();

                if (this.btnConfirm) this.btnConfirm.classList.remove('disabled');
                this.hide();
            };
        }
    }

    /**
     * 보상 팝업 표시
     * @param {number} rank 달성한 순위
     * @param {number} rewardCount 지급된 실드 개수
     */
    show(rank, rewardCount) {
        if (!this.modal) return;

        // UI 텍스트 설정
        if (this.rankValueText) {
            const ordinal = this.getOrdinal(rank);
            this.rankValueText.innerText = `${rank}${ordinal}`;

            // 이전 순위 클래스 초기화
            this.rankValueText.classList.remove('rank-1st', 'rank-2nd', 'rank-3rd');
            this.modal.classList.remove('rank-reward-modal-silver', 'rank-reward-modal-bronze');

            // 순위별 특별 클래스 추가
            if (rank === 1) {
                this.rankValueText.classList.add('rank-1st');
            } else if (rank === 2) {
                this.rankValueText.classList.add('rank-2nd');
                this.modal.classList.add('rank-reward-modal-silver');
            } else if (rank === 3) {
                this.rankValueText.classList.add('rank-3rd');
                this.modal.classList.add('rank-reward-modal-bronze');
            }
        }

        if (this.rankMessageText) {
            const msgKey = `rank_reward_msg_${rank}`;
            this.rankMessageText.innerText = localization.get(msgKey) || `You ranked ${rank}th!`;
        }

        // 보상 아이콘 생성 (수량만큼 나열)
        const iconsContainer = document.getElementById('rank-reward-icons');
        if (iconsContainer) {
            iconsContainer.innerHTML = ''; // 초기화
            const landingInterval = 0.45; // 각 방패 사이의 간격 (초)
            const initialDelay = 0.3;     // 첫 방패가 나타나기 시작하는 지연시간

            for (let i = 0; i < rewardCount; i++) {
                const wrapper = document.createElement('div');
                wrapper.className = 'rank-reward-shield-wrapper';

                const img = document.createElement('img');
                img.src = 'assets/ui/shield.png';
                img.className = 'rank-reward-shield-icon';
                // rewardPop 애니메이션: 위에서 쿵 하고 떨어지는 느낌
                img.style.animation = `rewardPop 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${i * landingInterval + initialDelay}s forwards`;
                img.style.opacity = '0';

                // 방패가 화면에 "쿵" 하고 박히는 시점 (애니메이션이 거의 끝날 때쯤)
                const impactTiming = (i * landingInterval + initialDelay + 0.35) * 1000;

                setTimeout(() => {
                    img.style.opacity = '1';
                    img.style.animation = ''; // 인라인 애니메이션 초기화
                    img.classList.add('landed');

                    // 1. 방패 착지 위치에서 꽃가루 팡! (착지 타이밍 동기화 및 다중 타격감)
                    this.spawnConfetti(rank, wrapper);

                    // 2. 사운드 및 진동 (타격감 강화)
                    if (soundManager) soundManager.playSFX('shield_shatter'); // 적절한 '쿵' 소리 또는 방패 소리
                    if (hapticManager) hapticManager.medium();
                }, impactTiming);

                wrapper.appendChild(img);
                iconsContainer.appendChild(wrapper);
            }

            // 3. 최종 대폭발: 모든 방패가 착지한 후 중앙 랭킹 배지에서 웅장하게 피날레
            const finalBoomTiming = (rewardCount * landingInterval + initialDelay + 0.6) * 1000;
            setTimeout(() => {
                const visual = document.getElementById('rank-reward-visual');
                this.spawnConfetti(rank, visual, true); // isFinale = true

                if (soundManager) soundManager.playSFX('score_count'); // 피날레용 더 큰 사운드
                if (hapticManager) hapticManager.heavy();
            }, finalBoomTiming);
        }

        // 팝업 표시
        if (this.popupManager) {
            this.popupManager.showPopup(this.modal);
        }
    }

    /**
     * 순위에 따른 꽃가루 연출
     * @param {number} rank 현재 순위
     * @param {HTMLElement|null} targetElement 파티클이 뿜어져 나올 기준 요소
     * @param {boolean} isFinale 최종 피날레 폭발 여부
     */
    spawnConfetti(rank, targetElement = null, isFinale = false) {
        if (!this.modal) return;

        // 파티클 컨테이너 생성
        const container = document.createElement('div');
        container.className = 'confetti-container';

        if (targetElement) {
            // 부모 내부에 직접 삽입하여 좌표 계산 오차를 원천적으로 제거
            // 컨테이너가 부모의 정중앙에 오도록 설정
            if (getComputedStyle(targetElement).position === 'static') {
                targetElement.style.position = 'relative';
            }
            container.style.left = '50%';
            container.style.top = '50%';
            container.style.transform = 'translate(-50%, -50%)';
            container.style.width = '0px';
            container.style.height = '0px';

            targetElement.appendChild(container);
        } else {
            // 타겟이 없으면 팝업 중앙 기준
            container.style.left = '50%';
            container.style.top = '50%';
            container.style.transform = 'translate(-50%, -50%)';
            this.modal.appendChild(container);
        }

        // 파티클 수 결정
        let count = isFinale ? 100 : 30;
        if (rank === 1) count *= 1.5;
        else if (rank === 3) count *= 0.7;

        const colors = ['gold', 'silver', 'bronze', 'cyan', 'pink', 'white'];

        for (let i = 0; i < count; i++) {
            const particle = document.createElement('div');

            // 색상 테마
            let colorClass = colors[Math.floor(Math.random() * colors.length)];
            if (rank === 1 && Math.random() > 0.3) colorClass = 'gold';
            else if (rank === 2 && Math.random() > 0.3) colorClass = 'silver';
            else if (rank === 3 && Math.random() > 0.3) colorClass = 'bronze';

            particle.className = `confetti-particle confetti-${colorClass}`;

            // 우아한 포물선(Arc) 궤적을 위한 랜덤 변수
            // angle: 위쪽 방향으로 한정 (-160도 ~ -20도)
            const angle = (Math.PI * 1.1) + Math.random() * (Math.PI * 0.8);

            // 힘(폭발 반경): 피날레일 경우 더 멀리
            let power = isFinale ? (400 + Math.random() * 600) : (150 + Math.random() * 350);
            if (rank === 1) power *= 1.4; // 1등은 더 강력하게

            const tx = Math.cos(angle) * power;
            // ty는 정점에 도달하는 음수 높이 (포물선의 꼭대기 느낌)
            const ty = Math.sin(angle) * (power * 0.8);

            const size = (isFinale ? 12 : 9) + Math.random() * 12;
            const rotation = (Math.random() - 0.5) * 1800; // 더 어지러운 회전
            const duration = (isFinale ? 3.5 : 2.8) + Math.random() * 1.5;
            const delay = Math.random() * (isFinale ? 0.4 : 0.15);

            particle.style.width = `${size}px`;
            particle.style.height = `${size * 0.6}px`;

            container.appendChild(particle);

            // JS 물리 애니메이션 실행
            const startTime = performance.now() + delay * 1000;
            const durationMs = duration * 1000;

            // 2차 방정식 계수 산출 (사용자 제안 공식 만족: 0.3에서 정점 ty, 1.0에서 ty+1200)
            const fallDistance = 1200; // 중력 강화
            const txScaled = tx * 2;   // 좌우 퍼지는 힘 2배 강화
            const vx = txScaled;       // 좌우 이동은 시작부터 끝까지 등속 운동 ($x = vx \cdot t$)
            const ay = (0.7 * ty - 0.3 * fallDistance) / -0.21; // 정점 ty 유지
            const vy = (ty + fallDistance) - ay;

            const update = (now) => {
                if (now < startTime) {
                    requestAnimationFrame(update);
                    return;
                }

                const elapsed = now - startTime;
                const t = Math.min(elapsed / durationMs, 1); // 0 ~ 1

                // 물리 공식 적용
                const curX = vx * t; // 등속 이동
                const curY = ay * t * t + vy * t; // 포물선 낙하
                const curRot = rotation * t;
                const curScale = t < 0.1 ? (t / 0.1) * 1.5 : (1.5 - (t - 0.1) * 1.1); // 초기 팝업 효과 가미
                const curOpacity = t < 0.1 ? (t / 0.1) : (1 - (t - 0.8) / 0.2); // 페이드 인/아웃

                particle.style.transform = `translate(${curX}px, ${curY}px) rotate(${curRot}deg) scale(${Math.max(0, curScale)})`;
                particle.style.opacity = Math.max(0, Math.min(1, curOpacity)).toString();

                if (t < 1) {
                    requestAnimationFrame(update);
                }
            };
            requestAnimationFrame(update);
        }

        // 애니메이션 완료 후 컨테이너 제거
        setTimeout(() => {
            if (container.parentNode === this.modal) {
                this.modal.removeChild(container);
            }
        }, 6000);
    }

    hide() {
        if (this.popupManager && this.modal) {
            this.popupManager.hidePopup(this.modal, () => {
                if (this.onHide) this.onHide();
            });
        }
    }

    /**
     * 실제로 보상을 수령하고 서버와 동기화합니다.
     */
    async claimReward() {
        const userId = authManager.getUserId();
        if (!userId) return;

        console.log('[RankReward] Calling claimRankReward via Cloud Functions...');

        const game = this.popupManager.game;

        let result;
        if (this.isTestMode) {
            console.log(`[RankReward] Test Mode: Forcing reward claim (rank=${this.testRankValue}, count=${this.testRewardCount})`);
            if (game && game.shieldManager) {
                result = await game.shieldManager.claimRankReward();
            }
        } else {
            if (game && game.shieldManager) {
                result = await game.shieldManager.claimRankReward();
            }
        }

        if (result && result.rewardCount > 0) {
            // 수령 성공
            console.log(`[RankReward] 보상 수령 완료: +${result.rewardCount}`);
            
            // 효과 연출 (사운드 등)
            if (soundManager) soundManager.playSFX('score_count'); 

            // 팝업 닫기 (약간의 딜레이 후)
            setTimeout(() => {
                this.hide();
            }, 500);

        } else {
             console.warn('[RankReward] 보상 수령 실패 또는 없음');
             if (!this.isTestMode) { 
                 this.hide(); 
             }
        }
    }

    getOrdinal(n) {
        const s = ["th", "st", "nd", "rd"];
        const v = n % 100;
        return s[(v - 20) % 10] || s[v] || s[0];
    }
}

// 개발용 테스트 함수 등록 (파일이 로드되는 즉시 등록)
if (import.meta.env.DEV || import.meta.env.VITE_DEBUG === 'true') {
    (/** @type {any} */ (window)).testRank = async (rank = 1, count = 3, lang) => {
        const game = (/** @type {any} */ (window)).game;
        if (!game) {
            console.error('Game 인스턴스가 없습니다. (window.game 확인 필요)');
            return;
        }

        let popup = game.uiManager?.popupManager?.rankRewardPopup;

        // 만약 인스턴스가 아직 없다면 강제로 생성 시도 (비동기 임포트 대비)
        if (!popup && game.uiManager?.popupManager) {
            console.log('[testRank] RankRewardPopup 인스턴스가 없어 생성을 시도합니다...');
            const { default: RankRewardPopupClass } = await import('./RankRewardPopup.js');
            game.uiManager.popupManager.rankRewardPopup = new RankRewardPopupClass(game.uiManager.popupManager);
            popup = game.uiManager.popupManager.rankRewardPopup;
        }

        if (popup) {
            // 언어 변경 요청이 있으면 적용
            if (lang && game.localization) {
                game.localization.lang = lang;
                game.localization.apply();
                game.updateModalLocalization();
            }

            // 테스트 모드 설정
            popup.isTestMode = true;
            popup.testRankValue = rank;
            popup.testRewardCount = count;

            // 테스트용 hook: 팝업이 닫힐 때 수령 함수가 호출되었는지 확인 가능하도록 설정
            // (실제 claimRankReward는 어차피 popup 내부의 btnConfirm.onclick에서 호출됨)
            popup.onHide = () => {
                // 기존 onHide 로직 (상호작용 잠금 해제 등)
                game.uiManager.setInteractionLocked(false);
                // 테스트 모드 초기화 (다음 호출을 위해)
                popup.isTestMode = false;
            };

            console.log(`[testRank] rank=${rank}, count=${count} 실행 (버튼 클릭 시 Cloud Functions 호출 시도)`);
            popup.show(rank, count);
        } else {
            console.error('RankRewardPopup을 로드하거나 생성할 수 없습니다.');
        }
    };
    console.log('[testRank] Registered successfully. Usage: testRank(1, 3)');
}
