import CONFIG from '../../config/Config.js';

/**
 * Performance Monitor
 * FPS 및 메모리 사용량을 시각화하는 성능 모니터링 도구
 */

export default class PerformanceMonitor {
    constructor(width = 100, height = 160) {
        // 50 (FPS) + 5 (Gap) + 50 (Mem) + 5 (Gap) + 50 (Bullets)
        this.width = width;
        this.height = height;
        this.scaleX = 4; // 4x dense history

        this.canvas = document.createElement('canvas');
        this.canvas.width = width;
        this.canvas.height = height;
        this.canvas.id = 'perf-canvas';
        this.canvas.style.display = 'none'; // Initially hidden
        this.ctx = this.canvas.getContext('2d');

        document.getElementById('ui-layer').appendChild(this.canvas);

        // buffer size = width * scaleX
        const bufferSize = width * this.scaleX;
        this.fpsData = new Float32Array(bufferSize);
        this.memData = new Float32Array(bufferSize);
        this.bulletData = new Float32Array(bufferSize);

        this.lastTime = performance.now();
        this.frames = 0;
        this.fps = 60;
        this.bulletCount = 0;

        // Game reference (will be set externally)
        this.game = null;
    }

    destroy() {
        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
    }

    reset() {
        this.fpsData.fill(0);
        this.memData.fill(0);
        this.bulletData.fill(0);
    }

    setVisible(visible) {
        this.canvas.style.display = visible ? 'block' : 'none';
        // Force reset style just in case
        if (visible) {
            this.canvas.style.width = `${this.width}px`;
            this.canvas.style.height = `${this.height}px`;
        }
    }

    update() {
        if (this.canvas.style.display === 'none') return;

        const now = performance.now();
        this.frames++;

        if (now - this.lastTime >= 100) {
            const elapsed = (now - this.lastTime) / 1000;
            this.fps = Math.round(this.frames / elapsed);
            this.frames = 0;
            this.lastTime = now;

            // Shift and Push (Manual shift is O(n), but TypedArray is fast)
            this.fpsData.set(this.fpsData.subarray(1));
            this.fpsData[this.fpsData.length - 1] = this.fps;

            // Shift and Push Memory (MB)
            this.memData.set(this.memData.subarray(1));
            let mem = 0;
            // Native Performance interface often doesn't show memory in standard TS, but exists in Chrome
            const perfWithMemory = /** @type {any} */ (performance);
            if (perfWithMemory.memory) {
                mem = perfWithMemory.memory.usedJSHeapSize / 1048576;
            }
            this.memData[this.memData.length - 1] = mem;

            // Shift and Push Bullet Count
            this.bulletData.set(this.bulletData.subarray(1));
            if (this.game && this.game.bulletManager) {
                this.bulletCount = this.game.bulletManager.bullets?.length || 0;
            }
            this.bulletData[this.bulletData.length - 1] = this.bulletCount;
        }
    }

    draw() {
        if (this.canvas.style.display === 'none') return;

        const ctx = this.ctx;
        const w = this.width;

        ctx.clearRect(0, 0, w, this.height);

        // --- FPS Box (Top) ---
        const boxH = 50;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, w, boxH);

        this.drawGraph(ctx, this.fpsData, '#0f0', 70, 0, 0, boxH);

        ctx.font = 'bold 10px monospace';
        ctx.fillStyle = '#0f0';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${this.fps} FPS`, w - 2, boxH - 2);

        // --- Memory Box (Middle) ---
        const memY = 55;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, memY, w, boxH);

        const maxMem = Math.max(50, ...this.memData) * 1.2;
        this.drawGraph(ctx, this.memData, '#0ff', maxMem, 0, memY, boxH);

        ctx.fillStyle = '#0ff';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        const currentMem = this.memData[this.memData.length - 1];
        ctx.fillText(`${currentMem.toFixed(1)} MB`, w - 2, memY + boxH - 2);

        // --- Bullets Box (Bottom) - bulletTestMode일 때만 ---
        if (CONFIG.bulletTestMode) {
            const bulletY = 110;

            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(0, bulletY, w, boxH);

            const maxBullets = Math.max(100, ...this.bulletData) * 1.2;
            this.drawGraph(ctx, this.bulletData, '#ff0', maxBullets, 0, bulletY, boxH);

            ctx.fillStyle = '#ff0';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'bottom';
            ctx.fillText(`${this.bulletCount}`, w - 2, bulletY + boxH - 2);
        }
    }

    drawGraph(ctx, data, color, maxVal, minVal, offsetY, height) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();

        const range = maxVal - minVal || 1; // prevent divide by 0
        const stepX = this.width / data.length; // Will be < 1 if buffer > width

        for (let i = 0; i < data.length; i++) {
            const val = data[i];
            const normalized = Math.max(0, Math.min(1, (val - minVal) / range));

            // Draw relative to offsetY and height
            const y = offsetY + height - normalized * height;
            const x = i * stepX;

            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }
}
