import JSZip from 'jszip';
import type { FabricationMechanism, FabricationSettings } from './fabricationTypes';
import { exportCrankDxf, exportCouplerDxf, exportRockerDxf, exportGroundDxf } from './dxfExporter';
import { exportLinkStl, exportSpacerStl, validateMesh, meshLink } from './stlExporter';
import { assemblyTemplateSvg, assemblyTemplatePdf } from './assemblyTemplate';
import { validateFabrication } from './fabricationValidation';

export async function generateFabricationPack(mechanism: FabricationMechanism, settings: FabricationSettings): Promise<Blob> {
  const zip = new JSZip();
  const root = zip.folder('fabrication-pack');
  if (!root) throw new Error('Could not create fabrication pack.');
  root.file('README.md', `# PLANAR LAB Fabrication Pack\n\nGenerated mechanism: ${mechanism.name}\nUnits: millimeters\n\nDisable automatic page scaling when printing. Verify the 100 mm calibration square before fabrication.\n\nManufacturing validation does not guarantee successful physical fabrication.\n`);
  root.file('mechanism-parameters.json', JSON.stringify(mechanism, null, 2));
  root.file('fabrication-settings.json', JSON.stringify(settings, null, 2));
  const dxf = root.folder('dxf');
  dxf?.file('crank.dxf', exportCrankDxf(mechanism, settings));
  dxf?.file('coupler.dxf', exportCouplerDxf(mechanism, settings));
  dxf?.file('rocker.dxf', exportRockerDxf(mechanism, settings));
  dxf?.file('ground.dxf', exportGroundDxf(mechanism, settings));
  dxf?.file('assembly-layout.dxf', exportCrankDxf(mechanism, settings));
  const stl = root.folder('stl');
  for (const component of ['crank', 'coupler', 'rocker', 'ground'] as const) {
    stl?.file(`${component}.stl`, exportLinkStl(component, mechanism, settings));
  }
  stl?.file('spacers.stl', exportSpacerStl(settings.axialClearance + settings.sheetThickness * 2, settings));
  const templates = root.folder('templates');
  templates?.file('assembly-template.svg', assemblyTemplateSvg(mechanism, settings));
  templates?.file('assembly-template.pdf', assemblyTemplatePdf(mechanism, settings));
  const issues = validateFabrication(mechanism, settings);
  const crankMesh = meshLink(mechanism.crank, settings.linkWidth, settings.sheetThickness);
  const reports = root.folder('reports');
  reports?.file('geometry-report.json', JSON.stringify({
    mechanism,
    crankMesh: validateMesh(crankMesh),
  }, null, 2));
  reports?.file('fabrication-report.json', JSON.stringify({
    issues,
    disclaimer: 'Software validation does not guarantee manufacturing success.',
  }, null, 2));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
