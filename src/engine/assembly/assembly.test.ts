import { describe, expect, it } from 'vitest';
import { assignZLayers } from './layerAssignment';
import { generateHardwareBom } from './hardwareBom';
import { polygonsIntersect } from './collision';

describe('assembly validation', () => {
  it('assigns components into separated Z layers', () => {
    const result = assignZLayers([
      { id: 'link-a', thickness: 3, kind: 'link' },
      { id: 'link-b', thickness: 3, kind: 'link' },
    ], { separation: 4, manualOverrides: { 'link-a': 1, 'link-b': 2 }, thicknesses: {} });
    expect(result.map(l => l.z)).toEqual([4, 8]);
  });

  it('calculates one bolt, nut, and two washers per joint', () => {
    const bom = generateHardwareBom(
      [{ id: 'A', components: ['link-a', 'link-b'], layers: [1, 2] }],
      [{ id: 'link-a', thickness: 3, kind: 'link' }, { id: 'link-b', thickness: 3, kind: 'link' }],
      { boltDiameter: 8, washerThickness: 1, spacerThickness: 1, nutThickness: 6, defaultBushingLength: 4, defaultBearingCount: 2 },
    );
    expect(bom.totals.bolts).toBe(1);
    expect(bom.totals.nuts).toBe(1);
    expect(bom.totals.washers).toBe(2);
  });

  it('detects overlapping convex polygons', () => {
    expect(polygonsIntersect([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], [{ x: 5, y: 5 }, { x: 15, y: 5 }, { x: 15, y: 15 }, { x: 5, y: 15 }])).toBe(true);
  });
});
