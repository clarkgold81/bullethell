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

        // Bind handlers to maintain context and allow removal
        this.handleMouseDown = this.onMouseDown.bind(this);
        this.handleMouseMove = this.onMouseMove.bind(this);
        this.handleMouseUp = this.onMouseUp.bind(this);
        this.handleTouchStart = this.onTouchStart.bind(this);
        this.handleTouchMove = this.onTouchMove.bind(this);

        this.bindEvents();
    }

    bindEvents() {
        // Mouse Events
        window.addEventListener('mousedown', this.handleMouseDown);
        window.addEventListener('mousemove', this.handleMouseMove);
        window.addEventListener('mouseup', this.handleMouseUp);
        window.addEventListener('mouseleave', this.handleMouseUp); // Reuse mouseup handler

        // Touch Events
        this.canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
        this.canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    }

    destroy() {
        window.removeEventListener('mousedown', this.handleMouseDown);
        window.removeEventListener('mousemove', this.handleMouseMove);
        window.removeEventListener('mouseup', this.handleMouseUp);
        window.removeEventListener('mouseleave', this.handleMouseUp);

        this.canvas.removeEventListener('touchstart', this.handleTouchStart);
        this.canvas.removeEventListener('touchmove', this.handleTouchMove);
    }

    onMouseDown(e) {
        const state = this.getState();
        if (state !== GameState.PLAYING && state !== GameState.INTRO) return;
        this.isDragging = true;
        this.mouseStartX = e.clientX;
        this.mouseStartY = e.clientY;
        this.mousePlayerStartX = this.player.targetX;
        this.mousePlayerStartY = this.player.targetY;
    }

    onMouseMove(e) {
        const state = this.getState();
        if (!this.isDragging || state !== GameState.PLAYING) {
            return;
        }

        // Calculate screen delta
        const deltaX = (e.clientX - this.mouseStartX) * 1.5;
        const deltaY = (e.clientY - this.mouseStartY) * 1.5;

        this.updatePlayerTarget(this.mousePlayerStartX, this.mousePlayerStartY, deltaX, deltaY);
    }

    onMouseUp() {
        this.isDragging = false;
    }

    onTouchStart(e) {
        const state = this.getState();
        if (state !== GameState.PLAYING && state !== GameState.INTRO) return;
        e.preventDefault(); // Prevent scrolling
        const touch = e.touches[0];
        this.touchStartX = touch.clientX;
        this.touchStartY = touch.clientY;
        this.touchPlayerStartX = this.player.targetX;
        this.touchPlayerStartY = this.player.targetY;
    }

    onTouchMove(e) {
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

        this.updatePlayerTarget(this.touchPlayerStartX, this.touchPlayerStartY, deltaX, deltaY);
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
