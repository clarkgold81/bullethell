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
        this.typeSequence = [];
        this.modifiers = null;
    }

    /** 토너먼트 테마 수정자 적용 (null이면 일반 규칙) */
    setModifiers(modifiers) {
        this.modifiers = modifiers ?? null;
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
        const intervalMult = this.modifiers?.intervalMult ?? 1;
        return (CONFIG.difficulty.baseInterval / difficulty) * intervalMult;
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
        const themeSpeedMult = this.modifiers?.speedMult ?? 1;
        const baseSpeed =
            (Math.random() * CONFIG.physics.bulletBaseSpeedRange +
                CONFIG.physics.bulletBaseSpeedMin) *
            speedMult *
            themeSpeedMult;

        const elapsedSec = this.totalElapsed || 0;
        
        // 매 게임마다 랜덤하게 결정된 순서 사용 (총 4가지)
        const [p1, p2, p3, p4] = this.typeSequence.length ? this.typeSequence : ['danger', 'white', 'homing', 'blink'];

        let type;
        if (elapsedSec < 10) {
            type = p1;
        } else if (elapsedSec < 20) {
            type = Math.random() < 0.2 ? p2 : p1;
        } else if (elapsedSec < 30) {
            type = Math.random() < 0.3 ? p3 : (Math.random() < 0.5 ? p2 : p1);
        } else {
            const baseProb = 0.1;
            const timePast30 = elapsedSec - 30;
            const increments = Math.floor(timePast30 / 5);
            const addedProb = Math.min(increments * 0.01, 0.4);
            const specialProb = baseProb + addedProb;

            const rand = Math.random();
            if (rand < specialProb) type = p4;
            else if (rand < specialProb * 2) type = p3;
            else if (rand < specialProb * 3) type = p2;
            else type = p1;
        }

        // 토너먼트 테마 편향: 일정 시간 이후 특정 타입 비중 증가
        const mods = this.modifiers;
        if (
            mods?.biasType &&
            elapsedSec >= (mods.biasFromSec ?? 20) &&
            Math.random() < (mods.biasChance ?? 0)
        ) {
            type = mods.biasType;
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
            case 'blink':
                // 깜빡이는 총알이므로 속도를 빠르게(1.4배) 해서 회피 난이도를 높임
                finalSpeed *= 1.4;
                const angleB = this._getInwardAngle(side);
                dx = Math.cos(angleB) * finalSpeed;
                dy = Math.sin(angleB) * finalSpeed;
                color = CONFIG.colors.blink;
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

        this.bulletManager.spawn(x, y, dx, dy, CONFIG.bulletRadius, color, type);
    }

    reset() {
        this.timer = 0;
        // 다른 세 가지 총알은 순서를 랜덤하게 섞고, 녹색(blink)은 항상 마지막(4번째) 페이즈에 나오도록 고정
        this.typeSequence = this._shuffle(['danger', 'white', 'homing']);
        this.typeSequence.push('blink');
    }

    _shuffle(array) {
        const arr = [...array];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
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
