import assert from 'node:assert/strict';
import test from 'node:test';
import { Ball } from '../ball.js';
import { Brick } from '../brick.js';
import { Collision } from '../collision.js';
import { Paddle } from '../paddle.js';

function setup() {
    const game = {
        canvas: { width: 900, height: 600 },
        bricks: [],
        shieldCount: 0,
        score: 0,
        createParticles() {},
        createScorePopup() {},
        updateScore() {},
        addScore(points) { this.score += points; },
    };
    game.paddle = new Paddle(game);
    return { game, collision: new Collision(game) };
}

test('fast balls hit thin rectangular, circular and polygon bricks', () => {
    for (const shape of ['rect', 'circle', 'diamond', 'star']) {
        const { game, collision } = setup();
        const brick = new Brick(245, 196, 8, 8, 'normal', 1, undefined, shape);
        game.bricks = [brick];
        const ball = new Ball(50, 200, 320, 0, game);

        collision.advanceBall(ball);

        assert.equal(brick.active, false, shape);
        assert.equal(game.score, 10, shape);
        assert.ok(ball.speedX < 0 && ball.x < brick.x - ball.radius, shape);
    }
});

test('a corner graze hits while a nearby trajectory misses', () => {
    const { game, collision } = setup();
    const brick = new Brick(245, 200, 8, 8, 'normal');
    game.bricks = [brick];

    const miss = new Ball(50, 189.9, 320, 0, game);
    collision.advanceBall(miss);
    assert.equal(brick.active, true);
    assert.equal(miss.x, 370);
    assert.equal(game.score, 0);

    const graze = new Ball(50, 190.1, 320, 0, game);
    collision.advanceBall(graze);
    assert.equal(brick.active, false);
    assert.ok(graze.speedY < 0);
});

test('the first brick on the trajectory wins regardless of array order', () => {
    const { game, collision } = setup();
    const farther = new Brick(325, 195, 8, 10, 'normal');
    const nearer = new Brick(240, 195, 8, 10, 'normal');
    game.bricks = [farther, nearer];

    collision.advanceBall(new Ball(50, 200, 360, 0, game));

    assert.equal(nearer.active, false);
    assert.equal(farther.active, true);
    assert.equal(game.score, 10);
});

test('the remaining travel can hit a brick after a wall bounce', () => {
    const { game, collision } = setup();
    const brick = new Brick(130, 195, 8, 10, 'normal');
    game.bricks = [brick];
    const ball = new Ball(40, 200, -200, 0, game);

    collision.advanceBall(ball);

    assert.equal(brick.active, false);
    assert.ok(ball.speedX < 0 && ball.x > ball.radius);
});

test('the paddle catches a fast ball before it reaches the shield', () => {
    const { game, collision } = setup();
    game.shieldCount = 1;
    const ball = new Ball(450, 430, 0, 250, game);

    collision.advanceBall(ball);

    assert.equal(ball.active, true);
    assert.equal(game.shieldCount, 1);
    assert.ok(ball.speedY < 0 && ball.y < game.paddle.y - ball.radius);
});

test('a fast ball that misses the paddle uses one shield charge', () => {
    const { game, collision } = setup();
    game.shieldCount = 2;
    const ball = new Ball(100, 430, 0, 250, game);

    collision.advanceBall(ball);

    assert.equal(ball.active, true);
    assert.equal(game.shieldCount, 1);
    assert.ok(ball.speedY < 0 && ball.y < game.paddle.y);

    const upward = new Ball(100, 588, 0, -20, game);
    collision.advanceBall(upward);
    assert.equal(game.shieldCount, 1);
    assert.equal(upward.y, 568);
});

test('a fast ball that misses both paddle and shield is lost', () => {
    const { game, collision } = setup();
    const ball = new Ball(100, 430, 0, 250, game);

    collision.advanceBall(ball);

    assert.equal(ball.active, false);
    assert.equal(ball.y, game.canvas.height - ball.radius);
});

test('a piercing ball damages each brick once on a single pass', () => {
    const { game, collision } = setup();
    const first = new Brick(140, 195, 8, 10, 'normal', 2);
    const second = new Brick(240, 195, 8, 10, 'normal', 2);
    game.bricks = [second, first];
    const ball = new Ball(50, 200, 320, 0, game);
    ball.activateBallEffect('piercing');

    collision.advanceBall(ball);

    assert.equal(first.hits, 1);
    assert.equal(second.hits, 1);
    assert.equal(ball.x, 370);
    assert.equal(ball.speedX, 320);
    assert.equal(game.score, 0);
});

test('the temporal effect does not compound velocity between steps', () => {
    const { game } = setup();
    const ball = new Ball(50, 200, 8, 0, game);
    ball.activateBallEffect('temporal');

    for (let step = 0; step < 300; step++) {
        ball.prepareStep();
        assert.equal(ball.speedX, 8);
        assert.equal(ball.speedY, 0);
        assert.ok(ball.movementScale >= 0.3 && ball.movementScale <= 1.7);
    }
});
