import CONFIG from '../../config/Config.js';
import { GameConfig } from '../../config/Constants.js';

/**
 * 총알 생성 관리 클래스
 * 시간 경과에 따라 총알 생성 빈도와 난이도를 조절합니다.
 */

export default class BulletSpawner {
    constructor(bulletManager) {
        this.bulletManager = bulletManager;
        this.timer = 0;
    }

    update(dt, elapsed, player) {
        if (elapsed <= 0) return;

        this.totalElapsed = elapsed; // Store for spawn logic
        this.timer += dt;
        const interval = this.getSpawnInterval(elapsed);

        if (this.timer > interval) {
            const difficulty = this.getDifficulty(elapsed);

            // 🔫 Bullet Test 모드: 한 번에 10개 생성
            const bulletCount = CONFIG.bulletTestMode ? 10 : 1;
            for (let i = 0; i < bulletCount; i++) {
                this.spawnBullet(player, difficulty);
            }

            this.timer = 0;
        }
    }

    getDifficulty(elapsed) {
        return 1 + Math.floor(elapsed / CONFIG.difficulty.rampDuration);
    }

    getSpawnInterval(elapsed) {
        const difficulty = this.getDifficulty(elapsed);
        return CONFIG.difficulty.baseInterval / difficulty;
    }

    spawnBullet(player, difficulty) {
        const side = Math.floor(Math.random() * 4);
        let x, y;

        const offset = GameConfig.Physics.BULLET_SPAWN_OFFSET;
        switch (side) {
            case 0:
                x = Math.random() * CONFIG.canvasWidth;
                y = -offset;
                break;
            case 1:
                x = CONFIG.canvasWidth + offset;
                y = Math.random() * CONFIG.canvasHeight;
                break;
            case 2:
                x = Math.random() * CONFIG.canvasWidth;
                y = CONFIG.canvasHeight + offset;
                break;
            case 3:
                x = -offset;
                y = Math.random() * CONFIG.canvasHeight;
                break;
            default:
                x = 0;
                y = 0;
                break;
        }

        const speedMult = 1 + (difficulty - 1) * CONFIG.difficulty.speedIncreasePerLevel;
        let speed =
            (Math.random() * GameConfig.Physics.BULLET_BASE_SPEED_RANGE +
                GameConfig.Physics.BULLET_BASE_SPEED_MIN) *
            speedMult;
        let dx, dy, color;

        // [Stage Logic]
        // 0s ~ 15s : Red (Normal)
        // 15s ~ 40s: Purple (Homing)
        // 40s ~    : White (Slow but massive or tricky. For now, slow)

        // Game.js에서 update 호출 시 elapsed 받음 (초 단위임. GameStates.js:169 참고)
        const elapsedSec = this.totalElapsed || 0;

        if (elapsedSec < 15) {
            // [Phase 1] 0s ~ 15s : Red 100%
            // 화면 안쪽을 향하도록 각도 제한
            // side: 0(Top), 1(Right), 2(Bottom), 3(Left)
            let minAngle, maxAngle;

            switch (side) {
                case 0: // Top -> 아래로 (PI/4 ~ 3PI/4)
                    minAngle = Math.PI * 0.25;
                    maxAngle = Math.PI * 0.75;
                    break;
                case 1: // Right -> 왼쪽으로 (3PI/4 ~ 5PI/4)
                    minAngle = Math.PI * 0.75;
                    maxAngle = Math.PI * 1.25;
                    break;
                case 2: // Bottom -> 위로 (5PI/4 ~ 7PI/4)
                    minAngle = Math.PI * 1.25;
                    maxAngle = Math.PI * 1.75;
                    break;
                case 3: // Left -> 오른쪽으로 (-PI/4 ~ PI/4 == 7PI/4 ~ PI/4? 그냥 -0.25 ~ 0.25)
                    minAngle = -Math.PI * 0.25;
                    maxAngle = Math.PI * 0.25;
                    break;
            }

            const angle = minAngle + Math.random() * (maxAngle - minAngle);
            dx = Math.cos(angle) * speed;
            dy = Math.sin(angle) * speed;
            color = CONFIG.colors.danger;
        } else if (elapsedSec < 30) {
            // [Phase 2] 15s ~ 30s : Red 90%, Purple 10%
            if (Math.random() < 0.1) {
                // Purple (Homing)
                const angle = Math.atan2(player.y - y, player.x - x);
                speed *= CONFIG.difficulty.homingSpeedMult;
                dx = Math.cos(angle) * speed;
                dy = Math.sin(angle) * speed;
                color = CONFIG.colors.homing;
            } else {
                // Red (Normal) - 안쪽 조준
                let minAngle, maxAngle;
                switch (side) {
                    case 0:
                        minAngle = Math.PI * 0.25;
                        maxAngle = Math.PI * 0.75;
                        break;
                    case 1:
                        minAngle = Math.PI * 0.75;
                        maxAngle = Math.PI * 1.25;
                        break;
                    case 2:
                        minAngle = Math.PI * 1.25;
                        maxAngle = Math.PI * 1.75;
                        break;
                    case 3:
                        minAngle = -Math.PI * 0.25;
                        maxAngle = Math.PI * 0.25;
                        break;
                }
                const angle = minAngle + Math.random() * (maxAngle - minAngle);
                dx = Math.cos(angle) * speed;
                dy = Math.sin(angle) * speed;
                color = CONFIG.colors.danger;
            }
        } else {
            // [Phase 3] 30s ~ : Red 90%, Purple 5%, White 5% (Base)
            // + Every 5 seconds, Purple & White probability increases by 1% each.

            const baseProb = 0.05; // 5%
            const timePast30 = elapsedSec - 30;
            const increments = Math.floor(timePast30 / 5); // 5초마다 1증가
            const addedProb = increments * 0.01; // 1%씩 증가

            // 확률 계산 (최대치는 합쳐서 90%를 넘지 않도록 제한)
            let specialProb = baseProb + addedProb;
            if (specialProb > 0.45) specialProb = 0.45;

            const rand = Math.random();

            if (rand < specialProb) {
                // White (Slow): 박자 뺏기용 저속탄
                speed *= 0.6;
                const angle = Math.random() * Math.PI * 2; // White는 랜덤 각도 허용 (예측불허)
                dx = Math.cos(angle) * speed;
                dy = Math.sin(angle) * speed;
                color = CONFIG.colors.white;
            } else if (rand < specialProb * 2) {
                // Purple (Homing): 유도탄
                const angle = Math.atan2(player.y - y, player.x - x);
                speed *= CONFIG.difficulty.homingSpeedMult;
                dx = Math.cos(angle) * speed;
                dy = Math.sin(angle) * speed;
                color = CONFIG.colors.homing;
            } else {
                // Red (Fast): 고속 일반탄 - 안쪽 조준
                speed *= 1.2;
                let minAngle, maxAngle;
                switch (side) {
                    case 0:
                        minAngle = Math.PI * 0.25;
                        maxAngle = Math.PI * 0.75;
                        break;
                    case 1:
                        minAngle = Math.PI * 0.75;
                        maxAngle = Math.PI * 1.25;
                        break;
                    case 2:
                        minAngle = Math.PI * 1.25;
                        maxAngle = Math.PI * 1.75;
                        break;
                    case 3:
                        minAngle = -Math.PI * 0.25;
                        maxAngle = Math.PI * 0.25;
                        break;
                }
                const angle = minAngle + Math.random() * (maxAngle - minAngle);
                dx = Math.cos(angle) * speed;
                dy = Math.sin(angle) * speed;
                color = CONFIG.colors.danger;
            }
        }

        this.bulletManager.spawn(x, y, dx, dy, CONFIG.bulletRadius, color);
    }

    reset() {
        this.timer = 0;
    }
}
