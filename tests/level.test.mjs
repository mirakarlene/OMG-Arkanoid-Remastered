import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateLevelBonuses, createLevelStats } from '../levelBonuses.js';
import { LevelManager } from '../levelManager.js';

function entries(overrides = {}) {
    const bonuses = calculateLevelBonuses({
        seconds: 60,
        score: 0,
        stats: createLevelStats(),
        balls: [],
        ...overrides,
    });
    return Object.fromEntries(bonuses.map(({ name, value }) => [name, value]));
}

test('loss bonuses are independent and an extra ball does not erase a loss', () => {
    const ball = { active: true };
    const stats = createLevelStats();
    assert.equal(entries({ stats })['Без потери жизней'], 100);
    assert.equal(entries({ stats })['Без потери шаров'], 150);

    stats.ballsLost = 1;
    const partialLoss = entries({ stats, balls: [ball, ball] });
    assert.equal(partialLoss['Без потери жизней'], 100);
    assert.equal(partialLoss['Без потери шаров'], undefined);
    assert.equal(partialLoss['Сохранённые дополнительные шары (1)'], 50);

    stats.livesLost = 1;
    stats.ballsLost = 0;
    const penalty = entries({ stats, balls: [ball] });
    assert.equal(penalty['Без потери жизней'], undefined);
    assert.equal(penalty['Без потери шаров'], 150);
});

test('time bonuses are exclusive and use the exact cutoffs', () => {
    for (const [seconds, fast, minute] of [[29.99, 150, undefined], [30, undefined, 50],
        [59.99, undefined, 50], [60, undefined, undefined]]) {
        const result = entries({ seconds });
        assert.equal(result['Меньше 30 секунд'], fast);
        assert.equal(result['Меньше минуты'], minute);
    }
});

test('finish bonuses count only surviving modes and actual score and block events', () => {
    const stats = { ...createLevelStats(), sourHomingUsed: true, yellowBlocks: 2 };
    const balls = [
        { active: true, blackMode: true, travelSpeed: 8.01 },
        { active: false, goldMode: true, travelSpeed: 40 },
    ];
    const result = entries({ score: 129, stats, balls });
    assert.equal(result['Прохождение уровня'], 100);
    assert.equal(result['Без кислотного самонаведения'], undefined);
    assert.equal(result['Жёлтые блоки (2)'], 50);
    assert.equal(result['10% от очков уровня'], 12);
    assert.equal(result['Чёрный шар на финише'], 50);
    assert.equal(result['Золотой шар на финише'], undefined);
    assert.equal(result['Быстрый шар на финише'], 50);
    assert.equal(result['Сохранённые дополнительные шары (1)'], undefined);

    const gold = entries({ balls: [{ active: true, goldMode: true, travelSpeed: 8 }] });
    assert.equal(gold['Золотой шар на финише'], 100);
    assert.equal(gold['Быстрый шар на финише'], undefined);
});

test('eight unique layouts fit the board and then repeat', () => {
    const canvas = { width: 900, height: 600 };
    const manager = new LevelManager({ canvas });
    const describeLayout = number => manager.loadLevel(number).map(brick => {
        const { left, right, top, bottom } = brick.boundsAt();
        assert.ok(left >= 0 && right <= canvas.width && top >= 0 && bottom < canvas.height / 2);
        return [brick.x, brick.y].join(',');
    }).join(';');

    const layouts = Array.from({ length: 8 }, (_, index) => describeLayout(index + 1));
    assert.equal(new Set(layouts).size, 8);
    assert.ok(layouts.every(layout => layout.split(';').length >= 24));
    assert.equal(describeLayout(9), layouts[0]);
    assert.ok(manager.loadLevel(7).filter(brick => brick.type === 'chrono').length >= 4);
});
