import { CONFIG } from './config.js';
import { createPolygon, sweepPolygon } from './physics.js';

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
        this.x = (this.game.canvas.width - this.effectiveWidth) / 2;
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

    sweepBall(ball, dx, dy) {
        const width = this.effectiveWidth;
        if (ball.y > this.y + this.height || ball.y + dy + ball.radius < this.y ||
            Math.max(ball.x, ball.x + dx) + ball.radius < this.x ||
            Math.min(ball.x, ball.x + dx) - ball.radius > this.x + width) return null;
        if (this.collisionWidth !== width) {
            this.collisionWidth = width;
            this.collisionShape = createPolygon([
                { x: 0, y: 0 }, { x: width, y: 0 },
                { x: width, y: this.height }, { x: 0, y: this.height },
            ]);
        }
        const impact = sweepPolygon(ball.x - this.x, ball.y - this.y, dx, dy, ball.radius, this.collisionShape);
        return impact && impact.ny <= 0 ? impact : null;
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