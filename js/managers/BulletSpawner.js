import CONFIG from '../config/Config.js';
import { BaseManager } from '../core/BaseManager.js';

/**
 * 총알 생성 관리 클래스
 * 시간 경과에 따라 총알 생성 빈도와 난이도를 조절합니다.
 */

export default class BulletSpawner extends BaseManager {
    constructor(bulletManager) {
        super('BulletSpawner');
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

        const offset = CONFIG.physics.bulletSpawnOffset;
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
        const baseSpeed =
            (Math.random() * CONFIG.physics.bulletBaseSpeedRange +
                CONFIG.physics.bulletBaseSpeedMin) *
            speedMult;

        const elapsedSec = this.totalElapsed || 0;
        const day = new Date().getDay();
        const pattern = CONFIG.bulletPatterns[day];

        let type;
        if (pattern.isRandom) {
            // [일요일] 완전 랜덤 모드
            const rand = Math.random();
            if (rand < 0.4) type = pattern.sequence[0]; // 보통 Red가 0번
            else if (rand < 0.7) type = pattern.sequence[1];
            else type = pattern.sequence[2];
        } else {
            // [월~토] 단계별 해금 모드
            const [p1, p2, p3] = pattern.sequence;

            if (elapsedSec < 15) {
                type = p1;
            } else if (elapsedSec < 30) {
                type = Math.random() < 0.1 ? p2 : p1;
            } else {
                const baseProb = 0.05;
                const timePast30 = elapsedSec - 30;
                const increments = Math.floor(timePast30 / 5);
                const addedProb = Math.min(increments * 0.01, 0.45);
                const specialProb = baseProb + addedProb;

                const rand = Math.random();
                if (rand < specialProb) type = p3;
                else if (rand < specialProb * 2) type = p2;
                else type = p1;
            }
        }

        let dx, dy, color, finalSpeed = baseSpeed;

        // 타입별 물리 및 색상 정의
        switch (type) {
            case 'homing':
                const angleH = Math.atan2(player.y - y, player.x - x);
                finalSpeed *= CONFIG.difficulty.homingSpeedMult;
                dx = Math.cos(angleH) * finalSpeed;
                dy = Math.sin(angleH) * finalSpeed;
                color = CONFIG.colors.homing;
                break;
            case 'white':
                finalSpeed *= 0.6;
                const angleW = this._getInwardAngle(side);
                dx = Math.cos(angleW) * finalSpeed;
                dy = Math.sin(angleW) * finalSpeed;
                color = CONFIG.colors.white;
                break;
            case 'danger':
            default:
                // Red는 Phase에 따라 속도 증가율 적용 (기존 로직 유지)
                if (elapsedSec >= 15 && elapsedSec < 30) finalSpeed *= 1.1;
                else if (elapsedSec >= 30) finalSpeed *= 1.2;
                
                const angleD = this._getInwardAngle(side);
                dx = Math.cos(angleD) * finalSpeed;
                dy = Math.sin(angleD) * finalSpeed;
                color = CONFIG.colors.danger;
                break;
        }

        this.bulletManager.spawn(x, y, dx, dy, CONFIG.bulletRadius, color);
    }

    reset() {
        this.timer = 0;
    }

    /**
     * 화면 안쪽을 조준하기 위한 랜덤 각도를 반환합니다.
     * @param {number} side - 0: Top, 1: Right, 2: Bottom, 3: Left
     * @returns {number} 라디안 각도
     */
    _getInwardAngle(side) {
        let minAngle, maxAngle;
        switch (side) {
            case 0: // Top -> 아래 (45~135도)
                minAngle = Math.PI * 0.25;
                maxAngle = Math.PI * 0.75;
                break;
            case 1: // Right -> 왼쪽 (135~225도)
                minAngle = Math.PI * 0.75;
                maxAngle = Math.PI * 1.25;
                break;
            case 2: // Bottom -> 위 (225~315도)
                minAngle = Math.PI * 1.25;
                maxAngle = Math.PI * 1.75;
                break;
            case 3: // Left -> 오른쪽 (-45~45도)
                minAngle = -Math.PI * 0.25;
                maxAngle = Math.PI * 0.25;
                break;
        }
        return minAngle + Math.random() * (maxAngle - minAngle);
    }
}
