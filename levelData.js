import { Brick } from './brick.js';

export function parseLevelJSON(text) {
    try {
        return JSON.parse(text);
    } catch {
        throw new Error('Вставьте корректный JSON массива блоков.');
    }
}

export function createLevelBricks(blocks, canvas, { allowEmpty = false } = {}) {
    if (!Array.isArray(blocks) || (!allowEmpty && blocks.length === 0)) {
        throw new Error(allowEmpty ? 'Уровень должен быть массивом блоков.' : 'Уровень должен содержать непустой массив блоков.');
    }
    return blocks.map((block, index) => {
        const { x, y, width, height, type, color } = block ?? {};
        const hits = block?.hits ?? 1;
        const shape = block?.shape ?? 'rect';
        if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 ||
            !Number.isSafeInteger(hits) || hits < 1 ||
            typeof type !== 'string' || !type.trim() ||
            typeof shape !== 'string' || !shape.trim() ||
            (color != null && typeof color !== 'string')) {
            throw new Error('Некорректный блок №' + (index + 1) + '. Проверьте координаты, размеры, тип и свойства блока.');
        }

        const brick = new Brick(x, y, width, height, type, hits, color, shape);
        if (type === 'chrono') {
            const bounds = brick.boundsAt();
            if (bounds.left < 0 || bounds.top < 0 || bounds.right > canvas.width || bounds.bottom > canvas.height) {
                throw new Error('Хроноблок №' + (index + 1) + ' должен целиком помещаться на поле.');
            }
        }
        return brick;
    });
}

export function blockData({ x, y, width, height, type, hits, color, shape }) {
    return { x, y, width, height, type, hits, color, shape };
}
