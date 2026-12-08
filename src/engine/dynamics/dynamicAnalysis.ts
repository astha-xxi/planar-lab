import type { FourBarParameters, Point } from '../fourBar';
import { solveFourBar, solveKinematics } from '../fourBar';
import type { StaticLoad } from './staticAnalysis';
import { staticEquilibrium } from './staticAnalysis';

export type LinkProperties = { link: 'crank' | 'coupler' | 'rocker'; mass: number; com: Point; inertia: number };
export type DynamicLoad = StaticLoad & { omega2: number; alpha2: number; linkProperties: LinkProperties[] };
export type DynamicResult = {
  valid: boolean;
  angularAcceleration: { crank: number | null; coupler: number | null; rocker: number | null };
  linearAcceleration: { A: Point; B: Point; couplerCom: Point };
  inertialForce: Point;
  inertialMoment: number;
  requiredTorque: number;
  assumptions: string[];
};

export function dynamicAnalysis(p: FourBarParameters, load: DynamicLoad): DynamicResult {
  const sol = solveFourBar(p);
  const kin = solveKinematics(p, load.omega2, load.alpha2);
  if (!sol.valid || kin.omega3 == null || kin.omega4 == null || kin.alpha3 == null || kin.alpha4 == null) {
    return { valid: false, angularAcceleration: { crank: load.alpha2, coupler: null, rocker: null }, linearAcceleration: { A: { x: 0, y: 0 }, B: { x: 0, y: 0 }, couplerCom: { x: 0, y: 0 } }, inertialForce: { x: 0, y: 0 }, inertialMoment: 0, requiredTorque: 0, assumptions: ['Dynamic quantities unavailable at or near a singular configuration.'] };
  }
  const t2 = p.inputAngle * Math.PI / 180;
  const t3 = sol.couplerAngle! * Math.PI / 180;
  const a = { x: -p.crank * (load.omega2 * load.omega2 * Math.cos(t2) - load.alpha2 * Math.sin(t2)), y: -p.crank * (load.omega2 * load.omega2 * Math.sin(t2) + load.alpha2 * Math.cos(t2)) };
  const b = { x: a.x - p.coupler * (kin.omega3 * kin.omega3 * Math.cos(t3) - kin.alpha3 * Math.sin(t3)), y: a.y - p.coupler * (kin.omega3 * kin.omega3 * Math.sin(t3) + kin.alpha3 * Math.cos(t3)) };
  const coupler = load.linkProperties.find(v => v.link === 'coupler');
  const com = coupler?.com ?? { x: (sol.A.x + sol.B.x) / 2, y: (sol.A.y + sol.B.y) / 2 };
  const inertialForce = coupler ? { x: -coupler.mass * b.x, y: -coupler.mass * b.y } : { x: 0, y: 0 };
  const inertialMoment = coupler ? coupler.inertia * kin.alpha3 : 0;
  // Input torque estimate uses inertial contribution plus static torque for the same pose.
  const staticLoad: StaticLoad = load;
  const staticResult = staticEquilibrium(p, staticLoad);
  return {
    valid: true,
    angularAcceleration: { crank: load.alpha2, coupler: kin.alpha3, rocker: kin.alpha4 },
    linearAcceleration: { A: a, B: b, couplerCom: com },
    inertialForce,
    inertialMoment,
    requiredTorque: staticResult.inputTorque + inertialMoment,
    assumptions: ['Planar Newton-Euler formulation.', 'Rigid links; friction, compliance, bearing losses, and deformation neglected.', 'Linear acceleration is reported in the fixed ground frame.'],
  };
}
