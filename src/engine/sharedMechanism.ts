import type { FourBarParameters, Point } from './fourBar';
import type { SynthesisCandidate, SynthesisParameters, SynthesisResult } from './inverseSynthesis/synthesisTypes';
import type { ValidationIssue } from './fabrication/fabricationTypes';

export type MechanismMetadata = {
  schema: 'planar-lab-mechanism/v2' | 'planar-lab-mechanism/v3';
  name: string;
  units: 'mm';
  parameters: FourBarParameters;
  groundPivotA: Point;
  groundPivotD: Point;
  couplerPointLocal: Point;
  crankRotation: [number, number];
  synthesis?: {
    settings: SynthesisParameters;
    result: SynthesisResult;
    selectedCandidate: SynthesisCandidate;
  };
  validation?: ValidationIssue[];
  massProperties?: { link: 'crank' | 'coupler' | 'rocker'; massKg: number; comLocal: Point; inertiaKgM2: number }[];
  materialProperties?: { name: string; densityKgM3?: number; thicknessMm?: number }[];
  actuatorSettings?: { id: string; manufacturer: string; model: string }[];
  manufacturingSettings?: Record<string, unknown>;
  validationResults?: Record<string, unknown>;
  projectVersion?: 3;
  savedAt: string;
};

export function serializeMechanism(metadata: MechanismMetadata): string {
  return JSON.stringify(metadata, null, 2);
}

export function deserializeMechanism(text: string): MechanismMetadata {
  const parsed = JSON.parse(text) as Partial<MechanismMetadata>;
  if (parsed.schema !== 'planar-lab-mechanism/v2' && parsed.schema !== 'planar-lab-mechanism/v3') throw new Error('Unsupported mechanism schema.');
  if (!parsed.parameters || !parsed.groundPivotA || !parsed.groundPivotD || !parsed.couplerPointLocal) {
    throw new Error('Mechanism metadata is incomplete.');
  }
  if (!Array.isArray(parsed.crankRotation) || parsed.crankRotation.length !== 2) {
    throw new Error('Mechanism crank rotation range is missing.');
  }
  return parsed as MechanismMetadata;
}
