export type Distribution = { kind: 'uniform' | 'normal'; nominal: number; tolerance: number };
export type ToleranceSettings = {
  seed: number;
  runs: number;
  holeDiameter: Distribution;
  pinDiameter: Distribution;
  linkLength: Distribution;
  pivotPosition: Distribution;
  radialClearance: number;
  bearingPlay: number;
  process?: string;
};

export type RandomSource = (kind: 'uniform' | 'normal', nominal: number, tolerance: number) => number;
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function sampleDistribution(random: () => number, distribution: Distribution): number {
  if (distribution.kind === 'uniform') {
    const half = distribution.tolerance;
    return distribution.nominal + (random() * 2 - 1) * half;
  }
  const u1 = Math.max(random(), Number.EPSILON), u2 = random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return distribution.nominal + z * distribution.tolerance;
}
