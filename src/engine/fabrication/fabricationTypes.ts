import type { Point } from '../fourBar';

export type FabricationPreset = 'PLA 3D print' | '3mm plywood' | '3mm acrylic' | 'Custom';
export type ManufacturingProcess = 'Laser cut' | '3D print' | 'Mixed';
export type JointType = 'Pin' | 'Shoulder bolt' | 'Press-fit bushing';

export type FabricationSettings = {
  preset: FabricationPreset;
  material: string;
  sheetThickness: number;
  linkWidth: number;
  pinDiameter: number;
  holeDiameter: number;
  radialClearance: number;
  axialClearance: number;
  jointType: JointType;
  fastenerDiameter: number;
  fastenerLength: number;
  process: ManufacturingProcess;
  units: 'mm';
};

export type FabricationMechanism = {
  name: string;
  ground: number;
  crank: number;
  coupler: number;
  rocker: number;
  inputAngle: number;
  branch: 1 | -1;
  groundPivotA: Point;
  groundPivotD: Point;
};

export type ValidationIssue = { severity: 'error' | 'warning'; code: string; message: string };
