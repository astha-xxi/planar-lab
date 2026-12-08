import type { Point } from '../fourBar';

export type AssemblyBranch = 1 | -1;
export type SynthesisBounds = {
  groundPivotRegion: { x: [number, number]; y: [number, number] };
  rockerPivotRegion: { x: [number, number]; y: [number, number] };
  couplerPointRegion: { x: [number, number]; y: [number, number] };
  minLinkLength: number;
  maxLinkLength: number;
  groundLinkLength?: [number, number];
  crankLength?: [number, number];
  couplerLength?: [number, number];
  rockerLength?: [number, number];
};

export type SynthesisParameters = {
  precisionPoints: number;
  bounds: SynthesisBounds;
  maxAcceptableError: number;
  crankRotation: [number, number];
  branch: AssemblyBranch;
  fullRotation: boolean;
  populationSize: number;
  maxIterations: number;
  seed: number;
  timeLimitMs: number;
  units: 'mm' | 'cm' | 'in';
};

export type SynthesisGeometry = {
  groundPivotA: Point;
  groundPivotD: Point;
  crankLength: number;
  couplerLength: number;
  rockerLength: number;
  couplerPointLocal: Point;
};

export type SynthesisCandidate = {
  geometry: SynthesisGeometry;
  rmsError: number;
  maxError: number;
  errors: number[];
  validSamples: number;
  feasible: boolean;
  grashofClass: string;
  transmissionAngleRange: [number, number] | null;
  score: number;
};

export type SynthesisResult = {
  candidates: SynthesisCandidate[];
  best: SynthesisCandidate;
  iterations: number;
  validCandidates: number;
  durationMs: number;
  convergence: number[];
  target: Point[];
};
