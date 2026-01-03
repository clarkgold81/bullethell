import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';

export default class InputHandler {
    constructor(canvas, player, stateGetter) {
        this.canvas = canvas;
        this.player = player;
        this.getState = stateGetter;

        // Mouse State
        this.isDragging = false;
        this.mouseStartX = 0;
        this.mouseStartY = 0;
        this.mousePlayerStartX = 0;
        this.mousePlayerStartY = 0;

        // Touch State
        this.touchStartX = 0;
        this.touchStartY = 0;
        this.touchPlayerStartX = 0;
        this.touchPlayerStartY = 0;

        this.bindEvents();
    }

    bindEvents() {
        // Mouse Events
        window.addEventListener('mousedown', (e) => {
            const state = this.getState();
            if (state !== GameState.PLAYING && state !== GameState.INTRO) return;
            this.isDragging = true;
            this.mouseStartX = e.clientX;
            this.mouseStartY = e.clientY;
            this.mousePlayerStartX = this.player.targetX;
            this.mousePlayerStartY = this.player.targetY;
        });

        window.addEventListener('mousemove', (e) => {
            const state = this.getState();
            if (!this.isDragging || state !== GameState.PLAYING) {
                if (this.isDragging && state === GameState.INTRO) {
                    // console.log('[Input] Mouse move ignored during INTRO');
                }
                return;
            }

            // Calculate screen delta
            const deltaX = (e.clientX - this.mouseStartX) * 1.5;
            const deltaY = (e.clientY - this.mouseStartY) * 1.5;

            this.updatePlayerTarget(this.mousePlayerStartX, this.mousePlayerStartY, deltaX, deltaY);
        });

        window.addEventListener('mouseup', () => {
            this.isDragging = false;
        });
        window.addEventListener('mouseleave', () => {
            this.isDragging = false;
        });

        // Touch Events
        this.canvas.addEventListener(
            'touchstart',
            (e) => {
                const state = this.getState();
                if (state !== GameState.PLAYING && state !== GameState.INTRO) return;
                e.preventDefault(); // Prevent scrolling
                const touch = e.touches[0];
                this.touchStartX = touch.clientX;
                this.touchStartY = touch.clientY;
                this.touchPlayerStartX = this.player.targetX;
                this.touchPlayerStartY = this.player.targetY;
            },
            { passive: false }
        );

        this.canvas.addEventListener(
            'touchmove',
            (e) => {
                const state = this.getState();
                if (state !== GameState.PLAYING) {
                    if (state === GameState.INTRO) {
                        console.warn(
                            '[Input] Touch move ignored during INTRO. Wait for animation to finish.'
                        );
                    }
                    return;
                }
                e.preventDefault();
                const touch = e.touches[0];

                // Calculate screen delta
                const deltaX = (touch.clientX - this.touchStartX) * 1.5;
                const deltaY = (touch.clientY - this.touchStartY) * 1.5;

                this.updatePlayerTarget(
                    this.touchPlayerStartX,
                    this.touchPlayerStartY,
                    deltaX,
                    deltaY
                );
            },
            { passive: false }
        );
    }

    resetPlayerAnchor() {
        // Sync player start position to current player position to prevent jumping
        this.mousePlayerStartX = this.player.targetX;
        this.mousePlayerStartY = this.player.targetY;
        this.touchPlayerStartX = this.player.targetX;
        this.touchPlayerStartY = this.player.targetY;
    }

    updatePlayerTarget(startX, startY, deltaX, deltaY) {
        // Convert screen delta to canvas delta
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;

        let newX = startX + deltaX * scaleX;
        let newY = startY + deltaY * scaleY;

        // Clamp to screen bounds with padding
        const padding = CONFIG.playerSize;
        newX = Math.max(padding, Math.min(newX, CONFIG.canvasWidth - padding));
        newY = Math.max(padding, Math.min(newY, CONFIG.canvasHeight - padding));

        this.player.targetX = newX;
        this.player.targetY = newY;
    }
}
