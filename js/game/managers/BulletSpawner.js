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

        this.timer += dt;
        const difficulty = 1 + Math.floor(elapsed / CONFIG.difficulty.rampDuration);
        const interval = CONFIG.difficulty.baseInterval / difficulty;

        if (this.timer > interval) {
            this.spawnBullet(player, difficulty);
            this.timer = 0;
        }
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
        const speed =
            (Math.random() * GameConfig.Physics.BULLET_BASE_SPEED_RANGE +
                GameConfig.Physics.BULLET_BASE_SPEED_MIN) *
            speedMult;
        let dx, dy, color;

        if (Math.random() < CONFIG.difficulty.homingChance) {
            // Homing
            const angle = Math.atan2(player.y - y, player.x - x);
            dx = Math.cos(angle) * speed * CONFIG.difficulty.homingSpeedMult;
            dy = Math.sin(angle) * speed * CONFIG.difficulty.homingSpeedMult;
            color = CONFIG.colors.homing;
        } else {
            // Random
            const angle = Math.random() * Math.PI * 2;
            dx = Math.cos(angle) * speed;
            dy = Math.sin(angle) * speed;
            color = CONFIG.colors.danger;
        }

        this.bulletManager.spawn(x, y, dx, dy, CONFIG.bulletRadius, color);
    }

    reset() {
        this.timer = 0;
    }
}
