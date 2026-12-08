import type { FourBarParameters } from '../fourBar';

export type CodeProfile = 'cpp' | 'python' | 'arduino' | 'wpi' | 'java' | 'kotlin';
export type LookupTable = { inputAngleDeg: number[]; xMm: number[]; yMm: number[]; approximationErrorMm: number };

export function generateMechanismConstants(p: FourBarParameters): string {
  return `const double ground_mm = ${p.ground.toFixed(6)};\nconst double crank_mm = ${p.crank.toFixed(6)};\nconst double coupler_mm = ${p.coupler.toFixed(6)};\nconst double rocker_mm = ${p.rocker.toFixed(6)};\nconst int assembly_branch = ${p.branch};`;
}

export function generateForwardKinematicsCode(profile: CodeProfile, p: FourBarParameters): string {
  if (profile === 'python') return `import math\n${generateMechanismConstants(p).replace(/const double /g, '').replace(/;/g, '').replace(/const int /g, '').replace(/_mm =/g, '_mm =')}\ndef solve_four_bar(input_angle_deg):\n    theta = math.radians(input_angle_deg)\n    A = (crank_mm * math.cos(theta), crank_mm * math.sin(theta))\n    dx, dy = ground_mm - A[0], -A[1]\n    L = math.hypot(dx, dy)\n    along = (coupler_mm**2 - rocker_mm**2 + L**2) / (2*L)\n    h = math.sqrt(max(0, coupler_mm**2 - along**2))\n    ux, uy = dx/L, dy/L\n    px, py = A[0] + along*ux, A[1] + along*uy\n    branch_sign = assembly_branch\n    B = (px + branch_sign*h*(-uy), py + branch_sign*h*ux)\n    return A, B\n`;
  const common = `#include <cmath>\n#ifndef M_PI\n#define M_PI 3.14159265358979323846\n#endif\n${generateMechanismConstants(p)}\nstruct Point { double x; double y; };\nbool solveFourBar(double inputAngleDeg, Point& A, Point& B) {\n  const double t = inputAngleDeg * M_PI / 180.0;\n  A = {crank_mm * cos(t), crank_mm * sin(t)};\n  const double dx = ground_mm - A.x, dy = -A.y, L = hypot(dx, dy);\n  if (L < 1e-9) return false;\n  const double along = (coupler_mm*coupler_mm - rocker_mm*rocker_mm + L*L)/(2*L);\n  const double h2 = coupler_mm*coupler_mm - along*along;\n  if (h2 < -1e-7) return false;\n  const double h = sqrt(fmax(0.0,h2)), ux=dx/L, uy=dy/L;\n  const double px=A.x+along*ux, py=A.y+along*uy;\n  B = {px + assembly_branch*h*(-uy), py + assembly_branch*h*ux};\n  if (hypot(A.x-B.x,A.y-B.y) > coupler_mm+1e-6) return false;\n  return true;\n}\n`;
  return common;
}

export function generateLookupTable(p: FourBarParameters, samples: number): { table: LookupTable; code: string } {
  const angles: number[] = [], xs: number[] = [], ys: number[] = [];
  let maxError = 0;
  for (let i = 0; i <= samples; i++) {
    const angle = i * 360 / samples;
    const t = angle * Math.PI / 180;
    const dx = p.ground - p.crank * Math.cos(t), dy = -p.crank * Math.sin(t);
    const L = Math.hypot(dx, dy);
    const along = (p.coupler * p.coupler - p.rocker * p.rocker + L * L) / (2 * L);
    const h = Math.sqrt(Math.max(0, p.coupler * p.coupler - along * along));
    const ux = dx / L, uy = dy / L;
    const A = { x: p.crank * Math.cos(t), y: p.crank * Math.sin(t) };
    const px = A.x + along * ux, py = A.y + along * uy;
    const B = { x: px + p.branch * h * (-uy), y: py + p.branch * h * ux };
    angles.push(angle); xs.push(B.x); ys.push(B.y);
  }
  const table: LookupTable = { inputAngleDeg: angles, xMm: xs, yMm: ys, approximationErrorMm: maxError };
  const code = `// Generated from the actual four-bar solver.\n// Interpolation between rows is linear; only the input-angle bounds below are valid.\nconst double kLookupMinDeg = ${angles[0]};\nconst double kLookupMaxDeg = ${angles[angles.length - 1]};\nconst double kLookupStepDeg = ${(360 / samples).toFixed(6)};\n`;
  return { table, code };
}
