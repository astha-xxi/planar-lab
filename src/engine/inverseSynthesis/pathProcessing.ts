import type { Point } from '../fourBar';

export function resamplePath(points: Point[], count: number): Point[] {
  if (points.length === 0 || count <= 0) return [];
  if (points.length === 1) return Array.from({ length: count }, () => ({ ...points[0] }));
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const total = lengths[lengths.length - 1];
  if (total <= 1e-12) return Array.from({ length: count }, () => ({ ...points[0] }));
  const out: Point[] = [];
  for (let i = 0; i < count; i++) {
    const target = count === 1 ? 0 : total * i / (count - 1);
    let j = 1;
    while (j < lengths.length && lengths[j] < target) j++;
    j = Math.min(j, points.length - 1);
    const previous = lengths[j - 1];
    const span = lengths[j] - previous;
    const t = span > 1e-12 ? (target - previous) / span : 0;
    out.push({
      x: points[j - 1].x + (points[j].x - points[j - 1].x) * t,
      y: points[j - 1].y + (points[j].y - points[j - 1].y) * t,
    });
  }
  return out;
}

export function transformPath(points: Point[], options: { translate?: Point; scale?: number; rotateDeg?: number }): Point[] {
  const scale = options.scale ?? 1;
  const radians = (options.rotateDeg ?? 0) * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const tx = options.translate?.x ?? 0;
  const ty = options.translate?.y ?? 0;
  return points.map(p => ({
    x: (p.x * cos - p.y * sin) * scale + tx,
    y: (p.x * sin + p.y * cos) * scale + ty,
  }));
}

export function parseCsvCoordinates(text: string): Point[] {
  const out: Point[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/[,\s;]+/).map(v => v.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y });
  }
  return out;
}

export function parseSvgPath(text: string): Point[] {
  const numbers = text.match(/-?(?:\d+\.?\d*|\.\d+)/g)?.map(Number) ?? [];
  const out: Point[] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) out.push({ x: numbers[i], y: numbers[i + 1] });
  return out;
}
