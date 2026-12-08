import { describe, expect, it } from 'vitest';
import { nestParts, polygonArea } from './nesting';

describe('sheet nesting', () => {
  it('calculates polygon area and creates at least one valid sheet', () => {
    const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    expect(polygonArea(square)).toBe(100);
    const result = nestParts([{ id: 'plate', polygon: square, canRotate: true, grainRestricted: false }], {
      sheetWidth: 304.8,
      sheetHeight: 609.6,
      spacing: 3,
      edgeMargin: 10,
      allowRotation: true,
    });
    expect(result.sheets.length).toBeGreaterThanOrEqual(1);
    expect(result.sheets[0].placements).toHaveLength(1);
  });
});
