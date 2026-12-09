const EPSILON = 1e-8;

export function sweepCircle(x, y, dx, dy, cx, cy, radius) {
    const offsetX = x - cx;
    const offsetY = y - cy;
    const distanceSquared = offsetX * offsetX + offsetY * offsetY;
    if (distanceSquared < radius * radius - EPSILON) {
        const distance = Math.sqrt(distanceSquared);
        const speed = Math.hypot(dx, dy);
        return {
            time: 0,
            nx: distance ? offsetX / distance : speed ? -dx / speed : 1,
            ny: distance ? offsetY / distance : speed ? -dy / speed : 0,
            depth: radius - distance,
        };
    }

    const approach = offsetX * dx + offsetY * dy;
    const speedSquared = dx * dx + dy * dy;
    const discriminant = approach * approach - speedSquared * (distanceSquared - radius * radius);
    if (approach >= 0 || discriminant < 0) return null;

    const time = Math.max(0, (-approach - Math.sqrt(discriminant)) / speedSquared);
    if (time > 1) return null;
    return {
        time,
        nx: (offsetX + dx * time) / radius,
        ny: (offsetY + dy * time) / radius,
        depth: 0,
    };
}

export function createPolygon(vertices) {
    const area = vertices.reduce((sum, a, i) => {
        const b = vertices[(i + 1) % vertices.length];
        return sum + a.x * b.y - a.y * b.x;
    }, 0);
    const orientation = area < 0 ? -1 : 1;
    const edges = vertices.flatMap((a, i) => {
        const b = vertices[(i + 1) % vertices.length];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (!length) return [];
        const ux = (b.x - a.x) / length;
        const uy = (b.y - a.y) / length;
        return [{ x: a.x, y: a.y, endY: b.y, length, ux, uy, nx: uy * orientation, ny: -ux * orientation }];
    });
    return {
        edges,
        minX: Math.min(...vertices.map(vertex => vertex.x)),
        maxX: Math.max(...vertices.map(vertex => vertex.x)),
        minY: Math.min(...vertices.map(vertex => vertex.y)),
        maxY: Math.max(...vertices.map(vertex => vertex.y)),
    };
}

export function sweepPolygon(x, y, dx, dy, radius, polygon) {
    let impact = null;
    let inside = false;
    let nearest = null;
    for (const edge of polygon.edges) {
        const offsetX = x - edge.x;
        const offsetY = y - edge.y;
        const along = offsetX * edge.ux + offsetY * edge.uy;
        const point = Math.max(0, Math.min(edge.length, along));
        const normalX = offsetX - point * edge.ux;
        const normalY = offsetY - point * edge.uy;
        const distanceSquared = normalX * normalX + normalY * normalY;
        if (!nearest || distanceSquared < nearest.distanceSquared) {
            nearest = { normalX, normalY, distanceSquared, edge };
        }

        if ((edge.y > y) !== (edge.endY > y) && offsetX < offsetY * edge.ux / edge.uy) {
            inside = !inside;
        }

        // Test the face, then the rounded corner of the expanded polygon.
        const inwardSpeed = dx * edge.nx + dy * edge.ny;
        if (inwardSpeed < -EPSILON) {
            const distance = offsetX * edge.nx + offsetY * edge.ny;
            const time = (radius - distance) / inwardSpeed;
            const contact = along + time * (dx * edge.ux + dy * edge.uy);
            if (time >= -EPSILON && time <= 1 && (!impact || time < impact.time) &&
                contact >= 0 && contact <= edge.length) {
                impact = { time: Math.max(0, time), nx: edge.nx, ny: edge.ny, depth: 0 };
            }
        }

        const corner = sweepCircle(x, y, dx, dy, edge.x, edge.y, radius);
        if (corner && (!impact || corner.time < impact.time)) impact = corner;
    }

    if (nearest && (inside || nearest.distanceSquared < radius * radius - EPSILON)) {
        const distance = Math.sqrt(nearest.distanceSquared);
        const direction = inside ? -1 : 1;
        return {
            time: 0,
            nx: distance ? direction * nearest.normalX / distance : nearest.edge.nx,
            ny: distance ? direction * nearest.normalY / distance : nearest.edge.ny,
            depth: radius - direction * distance,
        };
    }
    return impact;
}
