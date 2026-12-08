import { describe, expect, it } from 'vitest';
import { analyzeTransmission } from './transmission';
import { staticEquilibrium } from './staticAnalysis';
import { compareActuator } from './actuatorSizing';

const p = { ground: 160, crank: 55, coupler: 145, rocker: 120, inputAngle: 42, branch: 1 as const };

describe('dynamic analysis phase 1', () => {
  it('samples transmission angle across a complete valid cycle', () => {
    const result = analyzeTransmission(p, 5);
    expect(result.samples.length).toBeGreaterThan(50);
    expect(result.minimum).toBeGreaterThanOrEqual(0);
    expect(result.maximum).toBeLessThanOrEqual(90);
  });

  it('calculates static equilibrium residuals for a realistic load', () => {
    const result = staticEquilibrium(p, {
      gravity: { x: 0, y: -9.80665 },
      masses: [],
      forces: [{ name: 'coupler', point: { x: 100, y: 50 }, force: { x: 20, y: -10 } }],
      moments: [],
    });
    expect(result.valid).toBe(true);
    expect(result.residualForce).toBeLessThan(1e-7);
    expect(Number.isFinite(result.inputTorque)).toBe(true);
  });

  it('compares actuator peak and continuous torque without treating stall as continuous', () => {
    const result = compareActuator({
      id: 'test',
      manufacturer: 'Test',
      model: 'Unverified',
      continuousTorqueNm: 2,
      peakTorqueNm: 3,
      stallTorqueNm: 5,
      verifiedData: false,
    }, [1, 1.5, 1]);
    expect(result.peakDemandNm).toBe(1.5);
    expect(result.exceedsContinuousLimit).toBe(false);
    expect(result.warnings.some(w => w.includes('Stall torque'))).toBe(true);
  });
});
