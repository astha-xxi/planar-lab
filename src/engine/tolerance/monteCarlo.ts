import type { FourBarParameters, Point } from '../fourBar';
import { solveFourBar } from '../fourBar';
import { mulberry32, sampleDistribution, type ToleranceSettings } from './tolerance';

export type MonteCarloRun = { run: number; parameters: FourBarParameters; nominalDeviation: number; worst: boolean; point: Point | null };
export type MonteCarloResult = {
  seed: number;
  runs: number;
  nominal: Point[];
  trajectories: Point[][];
  maximumDeviation: number;
  rmsDeviation: number;
  pointwiseStandardDeviation: number[];
  worstRun: MonteCarloRun | null;
};

export function monteCarloAnalysis(p: FourBarParameters, settings: ToleranceSettings, pointCount = 181): MonteCarloResult {
  const random = mulberry32(settings.seed);
  const nominal: Point[] = [];
  const trajectories: Point[][] = [];
  for (let i = 0; i < pointCount; i++) nominal.push(solveFourBar({ ...p, inputAngle: i * 360 / (pointCount - 1) }).B);
  let worstRun: MonteCarloRun | null = null;
  let maxDeviation = 0, sumSq = 0, count = 0;
  for (let run = 0; run < settings.runs; run++) {
    const sampled: FourBarParameters = {
      ...p,
      ground: sampleDistribution(random, settings.pivotPosition),
      crank: sampleDistribution(random, settings.linkLength),
      coupler: sampleDistribution(random, settings.linkLength),
      rocker: sampleDistribution(random, settings.linkLength),
    };
    const trajectory: Point[] = [];
    let runMax = 0, runSq = 0;
    for (let i = 0; i < pointCount; i++) {
      const sol = solveFourBar({ ...sampled, inputAngle: i * 360 / (pointCount - 1) });
      if (!sol.valid) continue;
      const point = sol.B;
      trajectory.push(point);
      const dx = point.x - nominal[i].x, dy = point.y - nominal[i].y;
      const deviation = Math.hypot(dx, dy);
      runMax = Math.max(runMax, deviation);
      runSq += deviation * deviation;
      sumSq += deviation * deviation;
      count++;
    }
    trajectories.push(trajectory);
    if (runMax > maxDeviation) {
      maxDeviation = runMax;
      worstRun = { run, parameters: sampled, nominalDeviation: runMax, worst: true, point: trajectory[0] ?? null };
    }
  }
  const pointwise = Array.from({ length: pointCount }, (_, i) => {
    const values = trajectories.map(t => t[i]).filter((v): v is Point => !!v).map(v => Math.hypot(v.x - nominal[i].x, v.y - nominal[i].y));
    if (!values.length) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  });
  return { seed: settings.seed, runs: settings.runs, nominal, trajectories, maximumDeviation: maxDeviation, rmsDeviation: count ? Math.sqrt(sumSq / count) : 0, pointwiseStandardDeviation: pointwise, worstRun };
}
