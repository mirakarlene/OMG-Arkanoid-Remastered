import { Brick } from './brick.js';

const layouts = [
    { title: 'Лунное затмение', rows: [
        '00100100100', '01110101110', '11111111111', '11111111111',
        '01111111110', '00111111100', '00011111000', '00001110000', '00000100000',
    ] },
    { title: 'Пояс астероидов', rows: [
        'X0X0X0X0X0X0', '101101110101', '011011011110', '110101101011',
        '100111010101', '011001111010', '111010101101', '101110011011',
    ] },
    { title: 'Орбитальная станция', rows: [
        '00011111000', '01111G11110', '11000000011', '1C0+000+0C1',
        '11000000011', '01111G11110', '00011111000',
    ] },
    { title: 'Двойная спираль', rows: [
        '11100000111', '00111011100', '0001C1C1000', '00001110000',
        '0001C1C1000', '00111011100', '11100000111',
    ] },
    { title: 'Туманность', rows: [
        '0100G00100', '1110110110', '01C1101111', '1111111C10',
        '1011110111', '0111011100', '00100100G0',
    ] },
    { title: 'Комета', rows: [
        '1100000000', '1111000000', '0111110000', '00011111G0',
        '0000011GC1', '000000GCG1', '0000000110',
    ] },
    { title: 'Хроноворота', rows: [
        '1C1110111C1', '10101010101', '101G101G101', '10101010101',
        '1C1110111C1', '000+000+000',
    ] },
    { title: 'Созвездие', rows: [
        '00100000100', '01110001110', '01G10001G10', '00100100100',
        '00001110000', '00111C11100', '00001110000', '00000100000',
    ] },
];

const markedBricks = {
    C: ['chrono', 3],
    G: ['score', 1],
    '+': ['bonus', 1],
    X: ['penalty', 1],
};

function brickSpec(marker) {
    if (marker !== '1') return markedBricks[marker];
    const chance = Math.random();
    if (chance < 0.12) return ['bonus', 1];
    if (chance < 0.24) return ['penalty', 1];
    if (chance < 0.36) return ['multiHit', 2 + Math.floor(Math.random() * 2)];
    if (chance < 0.45) return ['score', 1];
    if (chance < 0.51) return ['black', 1];
    if (chance < 0.55) return ['pink', 1];
    if (chance < 0.58) return ['silver', 1];
    if (chance < 0.60) return ['silverHard', 10 + Math.floor(Math.random() * 6)];
    if (chance < 0.62) return ['orange', 1];
    if (chance < 0.64) return ['olo', 1];
    if (chance < 0.66) return ['chrono', 3 + Math.floor(Math.random() * 3)];
    return ['normal', 1];
}

export class LevelManager {
    constructor(game) {
        this.game = game;
    }

    layout(level) {
        return layouts[(level - 1) % layouts.length];
    }

    loadLevel(level) {
        const { rows } = this.layout(level);
        const cols = Math.max(...rows.map(row => row.length));
        const width = 40;
        const height = 20;
        const gap = 6;
        const startX = (this.game.canvas.width - cols * (width + gap) + gap) / 2;
        return rows.flatMap((row, y) => Array.from(row).flatMap((marker, x) => {
            const spec = brickSpec(marker);
            if (!spec) return [];
            const [type, hits] = spec;
            return [new Brick(startX + x * (width + gap), 40 + y * (height + gap), width, height, type, hits)];
        }));
    }
}
