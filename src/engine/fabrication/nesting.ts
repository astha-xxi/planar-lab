import type { Point } from '../fourBar';

export type NestPart = { id: string; polygon: Point[]; canRotate: boolean; grainRestricted: boolean };
export type NestSettings = { sheetWidth: number; sheetHeight: number; spacing: number; edgeMargin: number; allowRotation: boolean };
export type NestPlacement = { partId: string; x: number; y: number; rotationDeg: number };
export type NestSheet = { index: number; placements: NestPlacement[]; remainingWasteArea: number };
export type NestResult = { sheets: NestSheet[]; utilizationPercent: number; totalArea: number; sheetArea: number };

export function polygonArea(polygon: Point[]): number {
  if (polygon.length < 3) return 0;
  let area = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) area += polygon[j].x * polygon[i].y - polygon[i].x * polygon[j].y;
  return Math.abs(area) / 2;
}

export function boundingBox(polygon: Point[], rotationDeg = 0): { width: number; height: number } {
  const angle = rotationDeg * Math.PI / 180;
  const xs = polygon.map(p => p.x * Math.cos(angle) - p.y * Math.sin(angle));
  const ys = polygon.map(p => p.x * Math.sin(angle) + p.y * Math.cos(angle));
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

export function nestParts(parts: NestPart[], settings: NestSettings): NestResult {
  const sheets: NestSheet[] = [];
  let remainingParts = [...parts];
  let xCursor = settings.edgeMargin, yCursor = settings.edgeMargin;
  let rowHeight = 0;
  let sheetIndex = 0;
  let sheetArea = settings.sheetWidth * settings.sheetHeight;
  let placements: NestPlacement[] = [];
  const usableWidth = settings.sheetWidth - 2 * settings.edgeMargin;
  const usableHeight = settings.sheetHeight - 2 * settings.edgeMargin;
  while (remainingParts.length) {
    const part = remainingParts.shift()!;
    const rotations = settings.allowRotation && part.canRotate ? [0, 90] : [0];
    let chosen: { box: { width: number; height: number }; rotationDeg: number } | null = null;
    for (const rotationDeg of rotations) {
      const box = boundingBox(part.polygon, rotationDeg);
      if (xCursor + box.width <= settings.edgeMargin + usableWidth && yCursor + box.height <= settings.edgeMargin + usableHeight) { chosen = { box, rotationDeg }; break; }
      if (yCursor + rowHeight + settings.spacing + box.height <= settings.edgeMargin + usableHeight) {
        xCursor = settings.edgeMargin;
        yCursor += rowHeight + settings.spacing;
        rowHeight = 0;
        chosen = { box, rotationDeg }; break;
      }
      break;
    }
    if (!chosen) {
      sheets.push({ index: sheetIndex++, placements, remainingWasteArea: Math.max(0, sheetArea - placements.reduce((s, p) => s + (parts.find(v => v.id === p.partId)?.polygon ? polygonArea(parts.find(v => v.id === p.partId)!.polygon) : 0), 0)) });
      placements = [];
      xCursor = settings.edgeMargin;
      yCursor = settings.edgeMargin;
      rowHeight = 0;
      remainingParts.unshift(part);
      continue;
    }
    placements.push({ partId: part.id, x: xCursor, y: yCursor, rotationDeg: chosen.rotationDeg });
    xCursor += chosen.box.width + settings.spacing;
    rowHeight = Math.max(rowHeight, chosen.box.height);
  }
  sheets.push({ index: sheetIndex, placements, remainingWasteArea: Math.max(0, sheetArea - placements.reduce((s, p) => s + (parts.find(v => v.id === p.partId) ? polygonArea(parts.find(v => v.id === p.partId)!.polygon) : 0), 0)) });
  const totalArea = parts.reduce((sum, p) => sum + polygonArea(p.polygon), 0);
  const utilizationPercent = sheets.length ? totalArea / (sheetArea * sheets.length) * 100 : 0;
  return { sheets, utilizationPercent: Math.min(100, utilizationPercent), totalArea, sheetArea };
}
