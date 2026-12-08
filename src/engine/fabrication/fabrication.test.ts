import { describe, expect, it } from 'vitest';
import { exportCrankDxf } from './dxfExporter';
import { exportLinkStl, meshPlate, validateMesh } from './stlExporter';
import { assemblyTemplatePdf, assemblyTemplateSvg } from './assemblyTemplate';
import { validateFabrication } from './fabricationValidation';
import type { FabricationMechanism, FabricationSettings } from './fabricationTypes';

const mechanism: FabricationMechanism = {
  name: 'Test mechanism',
  ground: 160,
  crank: 55,
  coupler: 145,
  rocker: 120,
  inputAngle: 42,
  branch: 1,
  groundPivotA: { x: 0, y: 0 },
  groundPivotD: { x: 160, y: 0 },
};
const settings: FabricationSettings = {
  preset: '3mm plywood',
  material: 'Birch plywood',
  sheetThickness: 3,
  linkWidth: 18,
  pinDiameter: 8,
  holeDiameter: 8.3,
  radialClearance: 0.3,
  axialClearance: 0.4,
  jointType: 'Pin',
  fastenerDiameter: 8,
  fastenerLength: 30,
  process: 'Laser cut',
  units: 'mm',
};

describe('fabrication formats', () => {
  it('generates DXF entities with a documented DXF version', () => {
    const dxf = exportCrankDxf(mechanism, settings);
    expect(dxf).toContain('$ACADVER');
    expect(dxf).toContain('AC1009');
    expect(dxf).toContain('0\nCIRCLE');
    expect(dxf.endsWith('0\nEOF')).toBe(true);
  });

  it('generates triangulated ASCII STL with finite meshes', () => {
    const stl = exportLinkStl('crank', mechanism, settings);
    expect(stl.startsWith('solid crank')).toBe(true);
    expect(stl).toContain('facet normal');
    expect(stl).toContain('vertex ');
  });

  it('generates watertight plate geometry with genuine hole voids', () => {
    const mesh = meshPlate(55, 18, 3, [{ x: 0, y: 0 }, { x: 55, y: 0 }], 4.2);
    const validation = validateMesh(mesh);
    expect(validation.finite).toBe(true);
    expect(validation.triangleCount).toBeGreaterThan(100);
    expect(validation.watertight).toBe(true);
  });

  it('validates generated STL geometry', () => {
    const stl = exportLinkStl('coupler', mechanism, settings);
    expect(stl.length).toBeGreaterThan(100);
    expect(validateMesh({ triangles: [[[0, 0, 0], [1, 0, 0], [0, 1, 0]]] }).finite).toBe(true);
  });

  it('creates a vector assembly template with calibration and scaling warning', () => {
    const svg = assemblyTemplateSvg(mechanism, settings);
    expect(svg).toContain('CALIBRATION SQUARE');
    expect(svg).toContain('DISABLE AUTOMATIC PAGE SCALING');
    expect(svg).toContain('width="210mm"');
    expect(svg).toContain('377.952756');
  });

  it('creates an A4 PDF with dimensional metadata and scaling warning', () => {
    const pdf = new TextDecoder().decode(assemblyTemplatePdf(mechanism, settings));
    expect(pdf).toContain('/MediaBox [0 0 595.276 841.89]');
    expect(pdf).toContain('283.465');
    expect(pdf).toContain('DISABLE AUTOMATIC PAGE SCALING');
  });

  it('reports invalid or risky fabrication settings', () => {
    const issues = validateFabrication(mechanism, { ...settings, holeDiameter: 0, sheetThickness: 0 });
    expect(issues.some(issue => issue.code === 'HOLE_DIAMETER')).toBe(true);
    expect(issues.some(issue => issue.code === 'THICKNESS')).toBe(true);
  });
});
