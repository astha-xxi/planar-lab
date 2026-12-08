import { describe, expect, it } from 'vitest';
import { generateForwardKinematicsCode, generateLookupTable } from './codeGenerator';

const p = { ground: 160, crank: 55, coupler: 145, rocker: 120, inputAngle: 42, branch: 1 as const };

describe('control code generation', () => {
  it('generates mechanism constants and a forward-kinematics function', () => {
    const code = generateForwardKinematicsCode('arduino', p);
    expect(code).toContain('ground_mm');
    expect(code).toContain('solveFourBar');
  });

  it('generates bounded lookup table metadata', () => {
    const { table, code } = generateLookupTable(p, 36);
    expect(table.inputAngleDeg).toHaveLength(37);
    expect(table.inputAngleDeg[0]).toBe(0);
    expect(table.inputAngleDeg[36]).toBe(360);
    expect(code).toContain('kLookupMinDeg');
  });
});
