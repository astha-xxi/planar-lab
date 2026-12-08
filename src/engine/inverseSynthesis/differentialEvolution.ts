import type { Point } from '../fourBar';
import type { SynthesisCandidate, SynthesisGeometry, SynthesisParameters } from './synthesisTypes';
import { evaluateCandidate } from './objective';
import { nelderMead } from './nelderMead';

export type SeededRandom = () => number;
export function createSeededRandom(seed: number): SeededRandom {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randomBetween = (random: SeededRandom, min: number, max: number) => min + (max - min) * random();

export function geometryToVector(g: SynthesisGeometry): number[] {
  return [g.groundPivotA.x, g.groundPivotA.y, g.groundPivotD.x, g.groundPivotD.y,
    g.crankLength, g.couplerLength, g.rockerLength, g.couplerPointLocal.x, g.couplerPointLocal.y];
}

export function vectorToGeometry(v: number[]): SynthesisGeometry {
  return {
    groundPivotA: { x: v[0], y: v[1] },
    groundPivotD: { x: v[2], y: v[3] },
    crankLength: v[4],
    couplerLength: v[5],
    rockerLength: v[6],
    couplerPointLocal: { x: v[7], y: v[8] },
  };
}

export function runDifferentialEvolution(
  target: Point[],
  params: SynthesisParameters,
  options: { onProgress?: (iteration: number, convergence: number[], bestScore: number) => void; cancelled?: () => boolean } = {},
): {
  result: SynthesisCandidate;
  candidates: SynthesisCandidate[];
  convergence: number[];
  iterations: number;
  durationMs: number;
  cancelled: boolean;
} {
  const random = createSeededRandom(params.seed);
  const startTime = performance.now();
  const bounds: [number, number][] = [
    params.bounds.groundPivotRegion.x,
    params.bounds.groundPivotRegion.y,
    params.bounds.rockerPivotRegion.x,
    params.bounds.rockerPivotRegion.y,
    params.bounds.crankLength ?? [params.bounds.minLinkLength, params.bounds.maxLinkLength],
    params.bounds.couplerLength ?? [params.bounds.minLinkLength, params.bounds.maxLinkLength],
    params.bounds.rockerLength ?? [params.bounds.minLinkLength, params.bounds.maxLinkLength],
    params.bounds.couplerPointRegion.x,
    params.bounds.couplerPointRegion.y,
  ];
  const population = Array.from({ length: params.populationSize }, () =>
    bounds.map(([min, max]) => randomBetween(random, min, max))
  );
  let candidates: SynthesisCandidate[] = population.map(v => evaluateCandidate(vectorToGeometry(v), target, params));
  let bestIndex = candidates.reduce((best, candidate, i) => candidate.score < candidates[best].score ? i : best, 0);
  const convergence: number[] = [candidates[bestIndex].score];
  let iterations = 0;
  let cancelled = false;
  for (; iterations < params.maxIterations; iterations++) {
    if (performance.now() - startTime > params.timeLimitMs) break;
    if (options.cancelled?.()) { cancelled = true; break; }
    for (let i = 0; i < population.length; i++) {
      const indices = new Set<number>();
      while (indices.size < 3) indices.add(Math.floor(random() * population.length));
      const [a, b, c] = [...indices];
      const mutant = population[i].map((_, j) => {
        const mutated = population[a][j] + 0.8 * (population[b][j] - population[c][j]);
        return Math.max(bounds[j][0], Math.min(bounds[j][1], mutated));
      });
      const trial = population[i].map((value, j) => random() < 0.9 ? mutant[j] : value);
      const trialCandidate = evaluateCandidate(vectorToGeometry(trial), target, params);
      if (trialCandidate.score < candidates[i].score) {
        population[i] = trial;
        candidates[i] = trialCandidate;
      }
    }
    bestIndex = candidates.reduce((best, candidate, i) => candidate.score < candidates[best].score ? i : best, 0);
    convergence.push(candidates[bestIndex].score);
    options.onProgress?.(iterations + 1, [...convergence], candidates[bestIndex].score);
  }
  if (options.cancelled?.()) cancelled = true;
  const refinedVector = nelderMead(
    geometryToVector(candidates[bestIndex].geometry),
    vector => evaluateCandidate(vectorToGeometry(vector), target, params).score,
    bounds,
  );
  const refined = evaluateCandidate(vectorToGeometry(refinedVector), target, params);
  if (refined.score < candidates[bestIndex].score) {
    candidates[bestIndex] = refined;
  }
  bestIndex = candidates.reduce((best, candidate, i) => candidate.score < candidates[best].score ? i : best, 0);
  return {
    result: candidates[bestIndex],
    candidates: [...candidates].sort((a, b) => a.score - b.score).slice(0, 10),
    convergence,
    iterations,
    durationMs: performance.now() - startTime,
    cancelled,
  };
}
