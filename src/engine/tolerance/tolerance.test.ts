import { describe, expect, it } from 'vitest';
import { monteCarloAnalysis } from './monteCarlo';

const p = { ground: 160, crank: 55, coupler: 145, rocker: 120, inputAngle: 42, branch: 1 as const };

describe('Monte Carlo tolerance analysis', () => {
  it('is reproducible for identical seed and settings', () => {
    const settings = {
      seed: 12345,
      runs: 50,
      holeDiameter: { kind: 'normal' as const, nominal: 8.2, tolerance: .05 },
      pinDiameter: { kind: 'normal' as const, nominal: 8, tolerance: .03 },
      linkLength: { kind: 'normal' as const, nominal: 55, tolerance: .1 },
      pivotPosition: { kind: 'normal' as const, nominal: 160, tolerance: .08 },
      radialClearance: .1,
      bearingPlay: .05,
    };
    const a = monteCarloAnalysis(p, settings, 181);
    const b = monteCarloAnalysis(p, settings, 181);
    expect(a.maximumDeviation).toBe(b.maximumDeviation);
    expect(a.rmsDeviation).toBe(b.rmsDeviation);
  });
});
