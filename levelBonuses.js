import { CONFIG } from './config.js';

export function createLevelStats() {
    return { yellowBlocks: 0, livesLost: 0, ballsLost: 0, sourHomingUsed: false };
}

export function calculateLevelBonuses({ seconds, score, stats, balls }) {
    const values = CONFIG.bonuses;
    const active = balls.filter(ball => ball.active);
    const bonuses = [{ name: 'Прохождение уровня', value: values.levelComplete }];
    if (seconds < 30) {
        bonuses.push({ name: 'Меньше 30 секунд', value: values.under30sec });
    } else if (seconds < 60) {
        bonuses.push({ name: 'Меньше минуты', value: values.under60sec });
    }
    if (!stats.sourHomingUsed) {
        bonuses.push({ name: 'Без кислотного самонаведения', value: values.noSourHoming });
    }
    if (stats.yellowBlocks > 0) {
        bonuses.push({ name: 'Жёлтые блоки (' + stats.yellowBlocks + ')', value: stats.yellowBlocks * values.perYellowBlock });
    }
    if (active.length > 1) {
        const extra = active.length - 1;
        bonuses.push({ name: 'Сохранённые дополнительные шары (' + extra + ')', value: extra * values.extraBall });
    }
    if (active.some(ball => ball.goldMode)) bonuses.push({ name: 'Золотой шар на финише', value: values.goldenBall });
    if (stats.livesLost === 0) bonuses.push({ name: 'Без потери жизней', value: values.noLifeLost });
    if (stats.ballsLost === 0) bonuses.push({ name: 'Без потери шаров', value: values.noBallLost });
    if (active.some(ball => ball.blackMode)) bonuses.push({ name: 'Чёрный шар на финише', value: values.blackBallPresent });
    if (active.some(ball => ball.travelSpeed > 8)) bonuses.push({ name: 'Быстрый шар на финише', value: values.highSpeed });
    const scoreBonus = Math.floor(score / 10);
    if (scoreBonus > 0) bonuses.push({ name: '10% от очков уровня', value: scoreBonus });
    return bonuses;
}
