import { grashofClass, solveFourBar, type Point } from '../fourBar';
import type { SynthesisCandidate, SynthesisGeometry, SynthesisParameters } from './synthesisTypes';

export function couplerPoint(p: SynthesisGeometry, inputAngle: number, branch: 1 | -1 = 1): Point | null {
  const dx = p.groundPivotD.x - p.groundPivotA.x;
  const dy = p.groundPivotD.y - p.groundPivotA.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9) return null;
  const groundRotation = Math.atan2(dy, dx);
  const localInputAngle = inputAngle - groundRotation * 180 / Math.PI;
  const solution = solveFourBar({
    ground: d,
    crank: p.crankLength,
    coupler: p.couplerLength,
    rocker: p.rockerLength,
    inputAngle: localInputAngle,
    branch,
  });
  if (!solution.valid) return null;
  const theta3 = solution.couplerAngle! * Math.PI / 180;
  const localPoint = {
    x: p.couplerPointLocal.x * Math.cos(theta3) - p.couplerPointLocal.y * Math.sin(theta3),
    y: p.couplerPointLocal.x * Math.sin(theta3) + p.couplerPointLocal.y * Math.cos(theta3),
  };
  const worldRelative = {
    x: solution.A.x + localPoint.x,
    y: solution.A.y + localPoint.y,
  };
  return {
    x: p.groundPivotA.x + worldRelative.x * Math.cos(groundRotation) - worldRelative.y * Math.sin(groundRotation),
    y: p.groundPivotA.y + worldRelative.x * Math.sin(groundRotation) + worldRelative.y * Math.cos(groundRotation),
  };
}

export function evaluateCandidate(geometry: SynthesisGeometry, target: Point[], params: SynthesisParameters): SynthesisCandidate {
  const [start, end] = params.crankRotation;
  const errors: number[] = [];
  let valid = 0;
  const transmission: number[] = [];
  const d = Math.hypot(geometry.groundPivotD.x - geometry.groundPivotA.x, geometry.groundPivotD.y - geometry.groundPivotA.y);
  for (let i = 0; i < target.length; i++) {
    const angle = target.length === 1 ? start : start + (end - start) * i / (target.length - 1);
    const point = couplerPoint(geometry, angle, params.branch);
    if (!point) continue;
    const distance = Math.hypot(point.x - target[i].x, point.y - target[i].y);
    errors.push(distance);
    valid++;
  }
  if (errors.length > 0) {
    for (let i = 0; i < params.precisionPoints; i++) {
      const angle = params.precisionPoints === 1 ? start : start + (end - start) * i / (params.precisionPoints - 1);
      const dx = geometry.groundPivotD.x - geometry.groundPivotA.x;
      const dy = geometry.groundPivotD.y - geometry.groundPivotA.y;
      const groundAngle = Math.atan2(dy, dx);
      const solution = solveFourBar({
        ground: d,
        crank: geometry.crankLength,
        coupler: geometry.couplerLength,
        rocker: geometry.rockerLength,
        inputAngle: angle,
        branch: params.branch,
      });
      if (solution.valid && solution.transmissionAngle !== null) transmission.push(solution.transmissionAngle);
      void groundAngle;
    }
  }
  const rms = errors.length ? Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / errors.length) : 1e6;
  const max = errors.length ? Math.max(...errors) : 1e6;
  const lengthsValid = [d, geometry.crankLength, geometry.couplerLength, geometry.rockerLength].every(v =>
    Number.isFinite(v) && v >= params.bounds.minLinkLength && v <= params.bounds.maxLinkLength
  ) &&
    (!params.bounds.groundLinkLength || d >= params.bounds.groundLinkLength[0] && d <= params.bounds.groundLinkLength[1]) &&
    (!params.bounds.crankLength || geometry.crankLength >= params.bounds.crankLength[0] && geometry.crankLength <= params.bounds.crankLength[1]) &&
    (!params.bounds.couplerLength || geometry.couplerLength >= params.bounds.couplerLength[0] && geometry.couplerLength <= params.bounds.couplerLength[1]) &&
    (!params.bounds.rockerLength || geometry.rockerLength >= params.bounds.rockerLength[0] && geometry.rockerLength <= params.bounds.rockerLength[1]);
  let fullCycleValid = true;
  if (params.fullRotation) {
    let validAngles = 0;
    for (let angle = 0; angle < 360; angle += 10) {
      if (couplerPoint(geometry, angle, params.branch)) validAngles++;
    }
    fullCycleValid = validAngles === 36;
  }
  const feasible = errors.length === target.length && lengthsValid && fullCycleValid;
  const score = rms + max * 0.25 + (feasible ? 0 : 1e5) + (errors.length < target.length ? (target.length - errors.length) * 100 : 0);
  return {
    geometry,
    rmsError: rms,
    maxError: max,
    errors,
    validSamples: valid,
    feasible,
    grashofClass: grashofClass([d, geometry.crankLength, geometry.couplerLength, geometry.rockerLength]),
    transmissionAngleRange: transmission.length ? [Math.min(...transmission), Math.max(...transmission)] : null,
    score,
  };
}
