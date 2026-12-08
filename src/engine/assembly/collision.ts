import type { Point } from '../fourBar';

export type PolygonComponent = { id: string; polygon: Point[]; zMin: number; zMax: number; thickness: number };
export type CollisionEvent = { inputAngle: number; components: [string, string]; status: 'confirmed' | 'warning'; minimumClearance: number; point: Point | null };

export function polygonsIntersect(a: Point[], b: Point[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  const edges = (p: Point[]) => p.map((q, i) => [q, p[(i + 1) % p.length]] as [Point, Point]);
  for (const [p, q] of [...edges(a), ...edges(b)]) {
    const normal = { x: -(q.y - p.y), y: q.x - p.x };
    let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
    for (const v of a) { const d = v.x * normal.x + v.y * normal.y; amin = Math.min(amin, d); amax = Math.max(amax, d); }
    for (const v of b) { const d = v.x * normal.x + v.y * normal.y; bmin = Math.min(bmin, d); bmax = Math.max(bmax, d); }
    if (amax < bmin || bmax < amin) return false;
  }
  return true;
}

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i], pj = polygon[j];
    if (((pi.y > point.y) !== (pj.y > point.y)) && point.x < (pj.x - pi.x) * (point.y - pi.y) / (pj.y - pi.y) + pi.x) inside = !inside;
  }
  return inside;
}

export function detectStaticInterference(a: PolygonComponent, b: PolygonComponent): CollisionEvent | null {
  const verticalOverlap = a.zMin <= b.zMax && b.zMin <= a.zMax;
  if (!verticalOverlap) return null;
  if (!polygonsIntersect(a.polygon, b.polygon)) return null;
  return { inputAngle: 0, components: [a.id, b.id], status: 'confirmed', minimumClearance: 0, point: a.polygon[0] };
}

export function detectCollisionsAtAngle(components: PolygonComponent[], inputAngle: number): CollisionEvent[] {
  const events: CollisionEvent[] = [];
  for (let i = 0; i < components.length; i++) for (let j = i + 1; j < components.length; j++) {
    const event = detectStaticInterference(components[i], components[j]);
    if (event) events.push({ ...event, inputAngle });
  }
  return events;
}
