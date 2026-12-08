import type { FabricationMechanism, FabricationSettings, ValidationIssue } from './fabricationTypes';

export function validateFabrication(mechanism: FabricationMechanism, settings: FabricationSettings): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (settings.holeDiameter <= 0) issues.push({ severity: 'error', code: 'HOLE_DIAMETER', message: 'Hole diameter must be positive.' });
  if (settings.linkWidth <= 2 * settings.holeDiameter) issues.push({ severity: 'warning', code: 'WALL_THICKNESS', message: 'Wall thickness around pivot holes may be insufficient.' });
  if (settings.radialClearance < 0 || settings.axialClearance < 0) issues.push({ severity: 'error', code: 'CLEARANCE', message: 'Radial and axial clearances must be non-negative.' });
  if (settings.sheetThickness <= 0) issues.push({ severity: 'error', code: 'THICKNESS', message: 'Sheet thickness must be positive.' });
  const links = [mechanism.ground, mechanism.crank, mechanism.coupler, mechanism.rocker];
  if (links.some(v => !Number.isFinite(v) || v <= 0)) issues.push({ severity: 'error', code: 'DIMENSIONS', message: 'All mechanism link lengths must be positive and finite.' });
  const shortest = Math.min(...links);
  if (mechanism.crank > shortest * 4) issues.push({ severity: 'warning', code: 'REACHABILITY', message: 'Large crank-to-link ratio may create difficult reachability and overload.' });
  if (settings.holeDiameter + 2 * settings.radialClearance <= 0) issues.push({ severity: 'error', code: 'JOINT_CLEARANCE', message: 'Joint clearance is invalid.' });
  return issues;
}
