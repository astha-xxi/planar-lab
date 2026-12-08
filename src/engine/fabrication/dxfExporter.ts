import type { FabricationMechanism, FabricationSettings } from './fabricationTypes';

const fmt = (n: number) => Number(n.toFixed(6)).toString();

export function dxfEntities(mechanism: FabricationMechanism, settings: FabricationSettings): string {
  const lines: string[] = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  const addLayerLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    lines.push('0','LINE','8',layer,'10',fmt(x1),'20',fmt(y1),'11',fmt(x2),'21',fmt(y2));
  };
  const addCircle = (layer: string, x: number, y: number, radius: number) => {
    lines.push('0','CIRCLE','8',layer,'10',fmt(x),'20',fmt(y),'40',fmt(radius));
  };
  const addText = (x: number, y: number, text: string) => {
    lines.push('0','TEXT','8','LABELS','10',fmt(x),'20',fmt(y),'40','3','1',text);
  };
  const A = mechanism.groundPivotA;
  const D = mechanism.groundPivotD;
  const crankAngle = mechanism.inputAngle * Math.PI / 180;
  const crankEnd = { x: A.x + mechanism.crank * Math.cos(crankAngle), y: A.y + mechanism.crank * Math.sin(crankAngle) };
  addLayerLine('CUT', A.x, A.y, crankEnd.x, crankEnd.y);
  addCircle('CUT', A.x, A.y, settings.linkWidth / 2);
  addCircle('CUT', crankEnd.x, crankEnd.y, settings.linkWidth / 2);
  addCircle('CUT', A.x, A.y, settings.holeDiameter / 2);
  addCircle('CUT', crankEnd.x, crankEnd.y, settings.holeDiameter / 2);
  addCircle('CUT', D.x, D.y, settings.linkWidth / 2);
  addCircle('CUT', D.x, D.y, settings.holeDiameter / 2);
  addLayerLine('CENTERLINES', A.x, A.y, crankEnd.x, crankEnd.y);
  addLayerLine('CENTERLINES', A.x, A.y, D.x, D.y);
  addText(A.x + 4, A.y - 5, 'A CRANK');
  addText(D.x + 4, D.y - 5, 'D GROUND');
  lines.push('0','ENDSEC','0','EOF');
  return lines.join('\n');
}

export function exportCrankDxf(mechanism: FabricationMechanism, settings: FabricationSettings): string {
  const crank = { ...mechanism, ground: mechanism.ground, coupler: mechanism.coupler, rocker: mechanism.rocker };
  return dxfEntities(crank, settings);
}

export function exportCouplerDxf(mechanism: FabricationMechanism, settings: FabricationSettings): string {
  return dxfEntities({ ...mechanism, crank: mechanism.coupler }, settings);
}

export function exportRockerDxf(mechanism: FabricationMechanism, settings: FabricationSettings): string {
  return dxfEntities({ ...mechanism, crank: mechanism.rocker }, settings);
}

export function exportGroundDxf(mechanism: FabricationMechanism, settings: FabricationSettings): string {
  return dxfEntities({ ...mechanism, crank: mechanism.ground }, settings);
}
