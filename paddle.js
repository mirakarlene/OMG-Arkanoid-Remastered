import { CONFIG } from './config.js';

export class Paddle {
    constructor(game) {
        this.game = game;
        this.width = CONFIG.paddle.width;
        this.height = CONFIG.paddle.height;
        this.x = (game.canvas.width - this.width) / 2;
        this.y = game.canvas.height - 30;
        this.speed = CONFIG.paddle.speed;
        this.color = CONFIG.paddle.color;
    }

    resetPosition() {
        this.x = (this.game.canvas.width - this.width) / 2;
    }

    resetSpeed() {
        this.speed = CONFIG.paddle.speed;
    }

    get effectiveWidth() {
        if (this.game.paddleEffectTimer > 0) {
            if (this.game.paddleEffect === 'flame') return 150;
            if (this.game.paddleEffect === 'plasma') return 70;
        }
        return this.width;
    }

    move() {
        if (this.game.silenceMode) return;
        let effectiveSpeed = this.speed;
        const effectiveWidth = this.effectiveWidth;
        if (this.game.paddleEffect === 'plasma' && this.game.paddleEffectTimer > 0) {
            effectiveSpeed = 4;
        }
        const input = this.game.input;
        const right = input.rightPressed || input.mobileRight;
        const left = input.leftPressed || input.mobileLeft;
        const movement = (Number(right) - Number(left)) * effectiveSpeed;
        const targetX = input.mouseX === null ? this.x + movement : input.mouseX - effectiveWidth / 2;
        this.x = Math.max(0, Math.min(this.game.canvas.width - effectiveWidth, targetX));
    }
}