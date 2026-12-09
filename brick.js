import { createPolygon, sweepCircle, sweepPolygon } from './physics.js';

export class Brick {
    constructor(x, y, width, height, type, hits = 1, color, shape = 'rect') {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.type = type;
        this.hits = hits;
        this.color = color || this.defaultColor();
        this.shape = shape;
        this.circleRadius = shape === 'circle' ? Math.min(width, height) / 2 : 0;
        this.geometry = this.circleRadius
            ? { minX: 0, minY: 0, maxX: width, maxY: height }
            : createPolygon(this.createVertices());
        this.active = true;
        this.movable = (type === 'lamp');
        this.vx = 0;
        this.vy = 0;
    }

    defaultColor() {
        const map = {
            normal: '#06D6A0',
            bonus: '#4169e1',
            penalty: '#FF4444',
            multiHit: '#FFFFFF',
            violet: '#8A2BE2',
            black: '#000000',
            pink: '#FF69B4',
            silver: '#C0C0C0',
            silverHard: '#C0C0C0',
            orange: '#FFA500',
            olo: '#FF00FF',
            chrono: '#00FFFF',
            score: '#FFD700',
            lamp: '#FFFFFF'
        };
        return map[this.type] || '#06D6A0';
    }

    hit() {
        this.hits--;
        if (this.hits <= 0) {
            this.active = false;
            return true;
        }
        return false;
    }

    createVertices() {
        const w = this.width;
        const h = this.height;
        const x = 0;
        const y = 0;
        const vertices = [];

        switch (this.shape) {
            case 'rect':
                vertices.push({ x, y });
                vertices.push({ x: x + w, y });
                vertices.push({ x: x + w, y: y + h });
                vertices.push({ x, y: y + h });
                break;
            case 'triangle':
                vertices.push({ x, y: y + h });
                vertices.push({ x, y });
                vertices.push({ x: x + w, y: y + h });
                break;
            case 'trapezoid':
                {
                    const topWidth = w * 0.6;
                    const offset = (w - topWidth) / 2;
                    vertices.push({ x: x + offset, y });
                    vertices.push({ x: x + w - offset, y });
                    vertices.push({ x: x + w, y: y + h });
                    vertices.push({ x, y: y + h });
                }
                break;
            case 'skew':
                {
                    const skew = h * 0.3;
                    vertices.push({ x: x + skew, y });
                    vertices.push({ x: x + w + skew, y });
                    vertices.push({ x: x + w, y: y + h });
                    vertices.push({ x, y: y + h });
                }
                break;
            case 'diamond':
                vertices.push({ x: x + w/2, y });
                vertices.push({ x: x + w, y: y + h/2 });
                vertices.push({ x: x + w/2, y: y + h });
                vertices.push({ x, y: y + h/2 });
                break;
            case 'pentagon':
                {
                    const cx = x + w/2;
                    const cy = y + h/2;
                    const r = Math.min(w, h) / 2;
                    for (let i = 0; i < 5; i++) {
                        const angle = (i * 2 * Math.PI / 5) - Math.PI/2;
                        vertices.push({
                            x: cx + r * Math.cos(angle),
                            y: cy + r * Math.sin(angle)
                        });
                    }
                }
                break;
            case 'hexagon':
                {
                    const cx = x + w/2;
                    const cy = y + h/2;
                    const r = Math.min(w, h) / 2;
                    for (let i = 0; i < 6; i++) {
                        const angle = (i * 2 * Math.PI / 6) - Math.PI/2;
                        vertices.push({
                            x: cx + r * Math.cos(angle),
                            y: cy + r * Math.sin(angle)
                        });
                    }
                }
                break;
            case 'star':
                {
                    const cx = x + w/2;
                    const cy = y + h/2;
                    const outerR = Math.min(w, h) / 2;
                    const innerR = outerR * 0.4;
                    for (let i = 0; i < 10; i++) {
                        const r = (i % 2 === 0) ? outerR : innerR;
                        const angle = (i * Math.PI / 5) - Math.PI/2;
                        vertices.push({
                            x: cx + r * Math.cos(angle),
                            y: cy + r * Math.sin(angle)
                        });
                    }
                }
                break;
            case 'invtriangle':
                vertices.push({ x, y });
                vertices.push({ x: x + w, y });
                vertices.push({ x: x + w/2, y: y + h });
                break;
            case 'parallelogram':
                {
                    const offset = w * 0.2;
                    vertices.push({ x: x + offset, y });
                    vertices.push({ x: x + w, y });
                    vertices.push({ x: x + w - offset, y: y + h });
                    vertices.push({ x, y: y + h });
                }
                break;
            case 'trapezoid_inv':
                {
                    const topWidth = w * 0.6;
                    const offset = (w - topWidth) / 2;
                    vertices.push({ x, y });
                    vertices.push({ x: x + w, y });
                    vertices.push({ x: x + w - offset, y: y + h });
                    vertices.push({ x: x + offset, y: y + h });
                }
                break;
            case 'octagon':
                {
                    const offset = Math.min(w, h) * 0.2;
                    vertices.push({ x: x + offset, y });
                    vertices.push({ x: x + w - offset, y });
                    vertices.push({ x: x + w, y: y + offset });
                    vertices.push({ x: x + w, y: y + h - offset });
                    vertices.push({ x: x + w - offset, y: y + h });
                    vertices.push({ x: x + offset, y: y + h });
                    vertices.push({ x, y: y + h - offset });
                    vertices.push({ x, y: y + offset });
                }
                break;
            case 'house':
                {
                    vertices.push({ x, y: y + h * 0.3 });
                    vertices.push({ x: x + w/2, y });
                    vertices.push({ x: x + w, y: y + h * 0.3 });
                    vertices.push({ x: x + w, y: y + h });
                    vertices.push({ x, y: y + h });
                }
                break;
            case 'cutcorner':
                {
                    const cut = Math.min(w, h) * 0.2;
                    vertices.push({ x, y });
                    vertices.push({ x: x + w - cut, y });
                    vertices.push({ x: x + w, y: y + cut });
                    vertices.push({ x: x + w, y: y + h });
                    vertices.push({ x, y: y + h });
                }
                break;
            default:
                vertices.push({ x, y });
                vertices.push({ x: x + w, y });
                vertices.push({ x: x + w, y: y + h });
                vertices.push({ x, y: y + h });
        }
        return vertices;
    }

    boundsAt(x = this.x, y = this.y) {
        const top = this.shape === 'semicircle' ? -Math.min(this.width / 2, this.height) : this.geometry.minY;
        return {
            left: x + this.geometry.minX, right: x + this.geometry.maxX,
            top: y + top, bottom: y + this.geometry.maxY,
        };
    }

    sweepBall(ball, dx, dy, bounds) {
        const { minX, minY, maxX, maxY } = this.geometry;
        if (bounds.maxX < this.x + minX || bounds.minX > this.x + maxX ||
            bounds.maxY < this.y + minY || bounds.minY > this.y + maxY) return null;

        const x = ball.x - this.x;
        const y = ball.y - this.y;
        if (this.circleRadius) {
            return sweepCircle(x, y, dx, dy, this.width / 2, this.height / 2, ball.radius + this.circleRadius);
        }
        return sweepPolygon(x, y, dx, dy, ball.radius, this.geometry);
    }
}
