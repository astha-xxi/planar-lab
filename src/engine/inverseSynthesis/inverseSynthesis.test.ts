import { describe, expect, it } from 'vitest';
import { parseCsvCoordinates, resamplePath } from './pathProcessing';
import { createSeededRandom, runDifferentialEvolution } from './differentialEvolution';
import { evaluateCandidate } from './objective';
import type { SynthesisParameters } from './synthesisTypes';
import { deserializeMechanism, serializeMechanism, type MechanismMetadata } from '../sharedMechanism';

const params: SynthesisParameters = {
  precisionPoints: 12,
  bounds: {
    groundPivotRegion: { x: [80, 180], y: [-20, 20] },
    rockerPivotRegion: { x: [80, 180], y: [-20, 20] },
    couplerPointRegion: { x: [-30, 30], y: [-30, 30] },
    minLinkLength: 20,
    maxLinkLength: 220,
  },
  maxAcceptableError: 5,
  crankRotation: [0, 360],
  branch: 1,
  fullRotation: true,
  populationSize: 12,
  maxIterations: 8,
  seed: 123,
  timeLimitMs: 500,
  units: 'mm',
};

describe('inverse synthesis', () => {
  it('resamples a path with ordered, finite, approximately equally spaced points', () => {
    const path = resamplePath([{ x: 0, y: 0 }, { x: 30, y: 40 }, { x: 30, y: 40 }], 5);
    expect(path).toHaveLength(5);
    expect(path[0]).toEqual({ x: 0, y: 0 });
    expect(path[4]).toEqual({ x: 30, y: 40 });
  });

  it('parses x,y CSV coordinates and ignores headers', () => {
    expect(parseCsvCoordinates('x,y\n0,10\n20,30')).toEqual([{ x: 0, y: 10 }, { x: 20, y: 30 }]);
  });

  it('produces reproducible seeded random values', () => {
    const a = createSeededRandom(42);
    const b = createSeededRandom(42);
    expect(Array.from({ length: 8 }, () => a())).toEqual(Array.from({ length: 8 }, () => b()));
  });

  it('penalizes invalid geometry candidates', () => {
    const candidate = evaluateCandidate({
      groundPivotA: { x: 0, y: 0 },
      groundPivotD: { x: 100, y: 0 },
      crankLength: 1,
      couplerLength: 1,
      rockerLength: 1,
      couplerPointLocal: { x: 10, y: 0 },
    }, [{ x: 100, y: 100 }], params);
    expect(candidate.feasible).toBe(false);
    expect(candidate.score).toBeGreaterThan(1000);
  });

  it('runs differential evolution reproducibly', () => {
    const target = Array.from({ length: 12 }, (_, i) => {
      const angle = i * Math.PI * 2 / 11;
      return { x: 100 + 40 * Math.cos(angle), y: 40 * Math.sin(angle) };
    });
    const a = runDifferentialEvolution(target, params);
    const b = runDifferentialEvolution(target, params);
    expect(a.result.score).toBeCloseTo(b.result.score, 8);
  });

  it('supports cancellation before a later iteration', () => {
    const target = [{ x: 100, y: 30 }, { x: 120, y: 40 }, { x: 140, y: 30 }];
    const run = runDifferentialEvolution(target, { ...params, populationSize: 12, maxIterations: 100 }, {
      cancelled: () => true,
    });
    expect(run.cancelled).toBe(true);
  });

  it('serializes and deserializes shared mechanism metadata', () => {
    const metadata: MechanismMetadata = {
      schema: 'planar-lab-mechanism/v2',
      name: 'Round-trip mechanism',
      units: 'mm',
      parameters: { ground: 160, crank: 55, coupler: 145, rocker: 120, inputAngle: 42, branch: 1 },
      groundPivotA: { x: 10, y: 20 },
      groundPivotD: { x: 170, y: 20 },
      couplerPointLocal: { x: 30, y: 10 },
      crankRotation: [0, 360],
      savedAt: '2026-11-19T00:00:00Z',
    };
    expect(deserializeMechanism(serializeMechanism(metadata))).toEqual(metadata);
  });
});
