export type AssemblyComponent = { id: string; thickness: number; kind: 'link' | 'support' | 'spacer' | 'hardware'; preferredLayer?: number };
export type LayerSettings = { separation: number; thicknesses: Record<string, number>; manualOverrides?: Record<string, number> };
export type AssemblyLayer = { z: number; components: string[] };

export function assignZLayers(components: AssemblyComponent[], settings: LayerSettings): AssemblyLayer[] {
  const map = new Map<string, AssemblyComponent>();
  components.forEach(c => map.set(c.id, c));
  const occupied = new Map<number, AssemblyComponent[]>();
  components.forEach(c => {
    const layer = settings.manualOverrides?.[c.id] ?? c.preferredLayer ?? (c.kind === 'support' ? 0 : 1);
    const list = occupied.get(layer) ?? [];
    list.push({ ...c, thickness: settings.thicknesses[c.id] ?? c.thickness });
    occupied.set(layer, list);
  });
  return [...occupied.entries()].sort((a, b) => a[0] - b[0]).map(([layer, items]) => ({
    z: layer * settings.separation,
    components: items.map(c => c.id),
  }));
}
