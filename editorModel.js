import { Brick } from './brick.js';
import { blockDefaults } from './blockCatalog.js';
import { blockData, createLevelBricks } from './levelData.js';

export const gridSize = 20;
export const snapToGrid = value => Math.round(value / gridSize) * gridSize;

function makeBrick({ x, y, width, height, type, hits, color, shape }) {
    return new Brick(x, y, width, height, type, hits, color, shape);
}

function groupBounds(positions) {
    const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const { brick, x, y } of positions) {
        const area = brick.boundsAt(x, y);
        bounds.left = Math.min(bounds.left, area.left);
        bounds.top = Math.min(bounds.top, area.top);
        bounds.right = Math.max(bounds.right, area.right);
        bounds.bottom = Math.max(bounds.bottom, area.bottom);
    }
    return bounds;
}

function clampShift(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
}

function intersects(first, second) {
    return first.left < second.right && first.right > second.left &&
        first.top < second.bottom && first.bottom > second.top;
}

export class LevelEditorModel {
    constructor(canvas) {
        this.canvas = canvas;
        this.blocks = [];
        this.selection = new Set();
    }

    snapshot() {
        return this.blocks.filter(brick => this.selection.has(brick)).map(blockData);
    }

    replace(data) {
        this.blocks = createLevelBricks(data, this.canvas, { allowEmpty: true });
        this.selection.clear();
    }

    select(blocks) {
        this.selection = new Set(blocks);
    }

    hit(point) {
        return this.blocks.findLast(brick => {
            const { left, top, right, bottom } = brick.boundsAt();
            return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
        });
    }

    selectArea(area, keep = []) {
        const found = this.blocks.filter(brick => intersects(area, brick.boundsAt()));
        this.select([...keep, ...found]);
    }

    place(point, properties) {
        const width = gridSize * 2;
        const height = gridSize;
        const x = snapToGrid(point.x - width / 2);
        const y = snapToGrid(point.y - height / 2);
        const brick = makeBrick({ x, y, width, height, ...properties });
        this.move([{ brick, x, y }], 0, 0);
        this.blocks.push(brick);
        this.select([brick]);
        return brick;
    }

    update(changes) {
        const selected = new Set();
        this.blocks = this.blocks.map(brick => {
            if (!this.selection.has(brick)) return brick;

            const data = { ...blockData(brick), ...changes };
            if (changes.type && !Object.hasOwn(changes, 'color') && brick.color.toLowerCase() === blockDefaults(brick.type).color.toLowerCase()) {
                data.color = blockDefaults(changes.type).color;
            }
            const edited = makeBrick(data);
            if (changes.shape || changes.type === 'chrono') {
                this.move([{ brick: edited, x: edited.x, y: edited.y }], 0, 0);
            }
            selected.add(edited);
            return edited;
        });
        this.selection = selected;
    }

    positions(blocks = this.selection) {
        return Array.from(blocks, brick => ({ brick, x: brick.x, y: brick.y }));
    }

    move(positions, dx, dy) {
        if (!positions.length) return;
        const bounds = groupBounds(positions);
        const offsetX = clampShift(dx, -bounds.left, this.canvas.width - bounds.right);
        const offsetY = clampShift(dy, -bounds.top, this.canvas.height - bounds.bottom);
        for (const { brick, x, y } of positions) {
            brick.x = x + offsetX;
            brick.y = y + offsetY;
        }
    }

    paste(data) {
        const bricks = createLevelBricks(data, this.canvas);
        const positions = this.positions(bricks);
        const bounds = groupBounds(positions);
        const dx = bounds.right + gridSize > this.canvas.width ? -gridSize : gridSize;
        const dy = bounds.bottom + gridSize > this.canvas.height ? -gridSize : gridSize;
        this.move(positions, dx, dy);
        for (const brick of bricks) this.blocks.push(brick);
        this.select(bricks);
    }

    remove(blocks = this.selection) {
        const removed = new Set(blocks);
        this.blocks = this.blocks.filter(brick => !removed.has(brick));
        this.selection = new Set([...this.selection].filter(brick => !removed.has(brick)));
    }

    json() {
        return JSON.stringify(this.blocks.map(blockData), null, 2);
    }
}
