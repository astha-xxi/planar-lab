import { describe, expect, it } from 'vitest';
import { parseMeasurementCsv, comparePredictedMeasured } from './measurement';

describe('experimental validation', () => {
  it('parses timestamp, position, angle, and actuator columns', () => {
    const rows = parseMeasurementCsv('timestamp,x,y,crank_angle,actuator_command\n0,1,2,10,100\n0.1,2,3,11,101');
    expect(rows).toHaveLength(2);
    expect(rows[0].x).toBe(1);
    expect(rows[1].actuatorCommand).toBe(101);
  });

  it('calculates independent RMS and maximum positional error', () => {
    const result = comparePredictedMeasured({
      predicted: [{ x: 0, y: 0 }, { x: 3, y: 4 }],
      measured: [{ timestamp: 0, x: 0, y: 0 }, { timestamp: 1, x: 3, y: 0 }],
    });
    expect(result.rmsPositionErrorMm).toBeCloseTo(Math.sqrt(8));
    expect(result.maxPositionErrorMm).toBe(4);
  });
});
