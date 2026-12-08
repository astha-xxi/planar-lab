import type { FourBarParameters, Point } from '../fourBar';
import { solveFourBar } from '../fourBar';

export type ExternalForce = { point: Point; force: Point; name?: string };
export type StaticLoad = { gravity: Point; masses: { link: 'crank' | 'coupler' | 'rocker'; mass: number; com: Point }[]; forces: ExternalForce[]; moments: { link: 'crank' | 'coupler' | 'rocker'; moment: number }[] };

export type StaticEquilibrium = {
  valid: boolean;
  jointReactions: { O2: Point; A: Point; B: Point; O4: Point };
  inputTorque: number;
  forceTransmission: number;
  residualForce: number;
  residualMoment: number;
  assumptions: string[];
};

function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    if (Math.abs(m[pivot][col]) < 1e-10) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const scale = m[col][col];
    for (let j = col; j <= n; j++) m[col][j] /= scale;
    for (let row = 0; row < n; row++) if (row !== col) {
      const factor = m[row][col];
      for (let j = col; j <= n; j++) m[row][j] -= factor * m[col][j];
    }
  }
  return m.map(row => row[n]);
}

export function staticEquilibrium(p: FourBarParameters, load: StaticLoad): StaticEquilibrium {
  const sol = solveFourBar(p);
  if (!sol.valid) return { valid: false, jointReactions: { O2: { x: 0, y: 0 }, A: { x: 0, y: 0 }, B: { x: 0, y: 0 }, O4: { x: 0, y: 0 } }, inputTorque: 0, forceTransmission: 0, residualForce: Infinity, residualMoment: Infinity, assumptions: ['No static solution: linkage position is invalid.'] };
  const { O2: solO2, O4: solO4, A, B } = sol;
  const masses = new Map(load.masses.map(v => [v.link, v]));
  const crankMass = masses.get('crank');
  const couplerMass = masses.get('coupler');
  const rockerMass = masses.get('rocker');
  const extMoment = (link: 'crank' | 'coupler' | 'rocker') => load.moments.filter(v => v.link === link).reduce((s, v) => s + v.moment, 0);
  const extForces = (link: 'crank' | 'coupler' | 'rocker') => load.forces.filter(f => f.name === link).reduce((sum, f) => ({ x: sum.x + f.force.x, y: sum.y + f.force.y }), { x: 0, y: 0 });
  const couplerCom = couplerMass?.com ?? { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  const gravity = (m: number | undefined) => m ? { x: m * load.gravity.x, y: m * load.gravity.y } : { x: 0, y: 0 };
  const g2 = gravity(crankMass?.mass), g3 = gravity(couplerMass?.mass), g4 = gravity(rockerMass?.mass);
  const u2 = extForces('crank'), u3 = extForces('coupler'), u4 = extForces('rocker');

  // Unknowns: ground O2, joint A, joint B, ground O4, input torque.
  const idx = { O2x: 0, O2y: 1, Ax: 2, Ay: 3, Bx: 4, By: 5, O4x: 6, O4y: 7, T: 8 };
  const Aeq: number[][] = Array.from({ length: 9 }, () => Array(9).fill(0));
  const beq = Array(9).fill(0);
  // Link 2 force/moment
  Aeq[0][idx.O2x] = -1; Aeq[0][idx.Ax] = 1; beq[0] = u2.x + g2.x;
  Aeq[1][idx.O2y] = -1; Aeq[1][idx.Ay] = 1; beq[1] = u2.y + g2.y;
  Aeq[2][idx.Ax] = (A.x - solO2.x); Aeq[2][idx.Ay] = (A.y - solO2.y); Aeq[2][idx.T] = 1;
  beq[2] = extMoment('crank') - ((A.x - solO2.x) * g2.y - (A.y - solO2.y) * g2.x) - u2.x * (A.x - solO2.x) - u2.y * (A.y - solO2.y);
  // Link 3 force/moment
  Aeq[3][idx.Ax] = -1; Aeq[3][idx.Bx] = 1; beq[3] = u3.x + g3.x;
  Aeq[4][idx.Ay] = -1; Aeq[4][idx.By] = 1; beq[4] = u3.y + g3.y;
  Aeq[5][idx.Ax] = -(A.x - couplerCom.x); Aeq[5][idx.Ay] = -(A.y - couplerCom.y);
  Aeq[5][idx.Bx] = B.x - couplerCom.x; Aeq[5][idx.By] = B.y - couplerCom.y;
  beq[5] = extMoment('coupler');
  // Link 4 force/moment
  Aeq[6][idx.Bx] = -1; Aeq[6][idx.O4x] = 1; beq[6] = u4.x + g4.x;
  Aeq[7][idx.By] = -1; Aeq[7][idx.O4y] = 1; beq[7] = u4.y + g4.y;
  Aeq[8][idx.Bx] = B.x - solO4.x; Aeq[8][idx.By] = B.y - solO4.y;
  beq[8] = extMoment('rocker');
  const result = solveLinear(Aeq, beq);
  if (!result) return { valid: false, jointReactions: { O2: { x: 0, y: 0 }, A: { x: 0, y: 0 }, B: { x: 0, y: 0 }, O4: { x: 0, y: 0 } }, inputTorque: 0, forceTransmission: 0, residualForce: Infinity, residualMoment: Infinity, assumptions: ['Static equilibrium matrix is singular.'] };
  const O2 = { x: result[idx.O2x], y: result[idx.O2y] };
  const Areaction = { x: result[idx.Ax], y: result[idx.Ay] };
  const Breaction = { x: result[idx.Bx], y: result[idx.By] };
  const O4 = { x: result[idx.O4x], y: result[idx.O4y] };
  const residualForce = Math.max(
    Math.abs(Aeq[0].reduce((sum, v, i) => sum + v * result[i], 0) - beq[0]),
    Math.abs(Aeq[1].reduce((sum, v, i) => sum + v * result[i], 0) - beq[1]),
    Math.abs(Aeq[3].reduce((sum, v, i) => sum + v * result[i], 0) - beq[3]),
    Math.abs(Aeq[4].reduce((sum, v, i) => sum + v * result[i], 0) - beq[4]),
    Math.abs(Aeq[6].reduce((sum, v, i) => sum + v * result[i], 0) - beq[6]),
    Math.abs(Aeq[7].reduce((sum, v, i) => sum + v * result[i], 0) - beq[7]),
  );
  const residualMoment = Math.max(
    Math.abs(Aeq[2].reduce((sum, v, i) => sum + v * result[i], 0) - beq[2]),
    Math.abs(Aeq[5].reduce((sum, v, i) => sum + v * result[i], 0) - beq[5]),
    Math.abs(Aeq[8].reduce((sum, v, i) => sum + v * result[i], 0) - beq[8]),
  );
  return {
    valid: Number.isFinite(residualForce),
    jointReactions: { O2, A: Areaction, B: Breaction, O4 },
    inputTorque: result[idx.T],
    forceTransmission: Math.hypot(Areaction.x, Areaction.y),
    residualForce,
    residualMoment,
    assumptions: ['Planar, rigid, quasi-static analysis.', 'Neglects friction, compliance, bearing losses, and joint compliance.'],
  };
}
