import type { FourBarParameters } from '../fourBar';
import { solveFourBar } from '../fourBar';

export type TransmissionThresholds = { amberMin: number; amberMax: number; singularEpsilon: number };
export type TransmissionSample = {
  inputAngle: number;
  valid: boolean;
  transmissionAngle: number | null;
  quality: 'green' | 'amber' | 'red';
  deadCenter: boolean;
  togglePosition: boolean;
  singular: boolean;
};

export const DEFAULT_TRANSMISSION_THRESHOLDS: TransmissionThresholds = {
  amberMin: 40,
  amberMax: 140,
  singularEpsilon: 1e-5,
};

export function transmissionAngleAt(p: FourBarParameters): TransmissionSample {
  const sol = solveFourBar(p);
  if (!sol.valid || sol.couplerAngle == null || sol.outputAngle == null) {
    return { inputAngle: p.inputAngle, valid: false, transmissionAngle: null, quality: 'red', deadCenter: false, togglePosition: true, singular: false };
  }
  const theta3 = sol.couplerAngle * Math.PI / 180;
  const theta4 = sol.outputAngle * Math.PI / 180;
  const delta = Math.atan2(Math.sin(theta3 - theta4), Math.cos(theta3 - theta4));
  let mu = Math.abs(delta * 180 / Math.PI);
  if (mu > 90) mu = 180 - mu;
  const determinant = p.coupler * p.rocker * Math.abs(Math.sin(theta3 - theta4));
  const singular = determinant < DEFAULT_TRANSMISSION_THRESHOLDS.singularEpsilon;
  const deadCenter = Math.abs(mu - 90) < 1e-8;
  const togglePosition = singular;
  return {
    inputAngle: p.inputAngle,
    valid: true,
    transmissionAngle: mu,
    quality: singular ? 'red' : (mu < 40 || mu > 140 ? 'red' : (mu < 45 || mu > 135 ? 'amber' : 'green')),
    deadCenter,
    togglePosition,
    singular,
  };
}

export function analyzeTransmission(p: FourBarParameters, step = 2, thresholds = DEFAULT_TRANSMISSION_THRESHOLDS): {
  samples: TransmissionSample[];
  minimum: number;
  maximum: number;
  mean: number;
  deadCenters: number[];
  toggles: number[];
  singularCount: number;
} {
  const samples: TransmissionSample[] = [];
  for (let angle = 0; angle <= 360 + 1e-8; angle += step) {
    const sol = transmissionAngleAt({ ...p, inputAngle: angle });
    if (!sol.valid) continue;
    let quality: TransmissionSample['quality'] = sol.singular ? 'red' : 'green';
    if (!sol.singular) {
      const mu = sol.transmissionAngle!;
      if (mu < thresholds.amberMin || mu > thresholds.amberMax) quality = 'red';
      else if (mu < thresholds.amberMin + 5 || mu > thresholds.amberMax - 5) quality = 'amber';
    }
    samples.push({ ...sol, quality });
  }
  const values = samples.map(s => s.transmissionAngle).filter((v): v is number => v != null);
  return {
    samples,
    minimum: values.length ? Math.min(...values) : 0,
    maximum: values.length ? Math.max(...values) : 0,
    mean: values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0,
    deadCenters: samples.filter(s => s.deadCenter).map(s => s.inputAngle),
    toggles: samples.filter(s => s.togglePosition).map(s => s.inputAngle),
    singularCount: samples.filter(s => s.singular).length,
  };
}
