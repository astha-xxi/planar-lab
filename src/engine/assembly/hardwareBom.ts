import type { AssemblyComponent } from './layerAssignment';

export type JointBom = { jointId: string; connectedComponents: string[]; layers: number[]; fastenerLength: number; spacers: number; spacerThickness: number; washers: number; nuts: number; bolts: number; bushings: number; bearings: number };
export type BomSettings = { boltDiameter: number; washerThickness: number; spacerThickness: number; nutThickness: number; defaultBushingLength: number; defaultBearingCount: number };
export type HardwareBom = { joints: JointBom[]; totals: Record<string, number>; plates: number };

export function generateHardwareBom(joints: { id: string; components: string[]; layers: number[]; bushing?: boolean; bearing?: boolean; extraSpacerThickness?: number }[], components: AssemblyComponent[], settings: BomSettings): HardwareBom {
  const byId = new Map(components.map(c => [c.id, c]));
  const rows: JointBom[] = joints.map(j => {
    const spacerThickness = j.extraSpacerThickness ?? settings.spacerThickness;
    const spacers = Math.max(0, j.layers.length - 1);
    const thickness = j.layers.reduce((sum, layer) => sum + (byId.get(j.components[Math.max(0, j.layers.indexOf(layer))])?.thickness ?? settings.defaultBushingLength), 0);
    const fastenerLength = Math.max(settings.boltDiameter, thickness + spacers * spacerThickness + settings.washerThickness * 2 + settings.nutThickness);
    return { jointId: j.id, connectedComponents: j.components, layers: j.layers, fastenerLength, spacers, spacerThickness, washers: 2, nuts: 1, bolts: 1, bushings: j.bushing ? 1 : 0, bearings: j.bearing ? settings.defaultBearingCount : 0 };
  });
  const totals: Record<string, number> = { bolts: 0, nuts: 0, washers: 0, spacers: 0, bushings: 0, bearings: 0 };
  rows.forEach(r => { totals.bolts += r.bolts; totals.nuts += r.nuts; totals.washers += r.washers; totals.spacers += r.spacers; totals.bushings += r.bushings; totals.bearings += r.bearings; });
  return { joints: rows, totals, plates: components.filter(c => c.kind === 'link').length };
}
