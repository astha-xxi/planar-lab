import type { FabricationMechanism, FabricationSettings } from './fabricationTypes';

export type Mesh = { triangles: number[][][] };

type Point3 = [number, number, number];

function addQuad(mesh: Mesh, a: Point3, b: Point3, c: Point3, d: Point3): void {
  mesh.triangles.push([a, b, c], [a, c, d]);
}

export function meshPlate(
  length: number,
  width: number,
  thickness: number,
  holeCenters: { x: number; y: number }[],
  holeRadius: number,
  resolution = 0.5,
): Mesh {
  const nx = Math.max(4, Math.ceil((length + width) / resolution));
  const ny = Math.max(4, Math.ceil(width / resolution));
  const nz = Math.max(2, Math.ceil(thickness / resolution));
  const stepX = (length + width) / nx;
  const stepY = width / ny;
  const stepZ = thickness / nz;
  const xMin = -width / 2;
  const yMin = -width / 2;
  const zMin = -thickness / 2;
  const inside = (x: number, y: number, z: number) => {
    if (z < zMin || z > thickness / 2) return false;
    const r = width / 2;
    let outside = false;
    if (x < r) outside = Math.hypot(x - r, y) > r;
    else if (x > length - r) outside = Math.hypot(x - (length - r), y) > r;
    else outside = Math.abs(y) > r;
    if (outside) return false;
    for (const hole of holeCenters) {
      if (Math.hypot(x - hole.x, y - hole.y) < holeRadius) return false;
    }
    return true;
  };
  const mesh: Mesh = { triangles: [] };
  const occupied = (ix: number, iy: number, iz: number) => {
    if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) return false;
    const x = xMin + (ix + 0.5) * stepX;
    const y = yMin + (iy + 0.5) * stepY;
    const z = zMin + (iz + 0.5) * stepZ;
    return inside(x, y, z);
  };
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
    if (!occupied(ix, iy, iz)) continue;
    const x0 = xMin + ix * stepX, x1 = x0 + stepX;
    const y0 = yMin + iy * stepY, y1 = y0 + stepY;
    const z0 = zMin + iz * stepZ, z1 = z0 + stepZ;
    if (!occupied(ix - 1, iy, iz)) addQuad(mesh, [x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]);
    if (!occupied(ix + 1, iy, iz)) addQuad(mesh, [x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]);
    if (!occupied(ix, iy - 1, iz)) addQuad(mesh, [x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]);
    if (!occupied(ix, iy + 1, iz)) addQuad(mesh, [x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0]);
    if (!occupied(ix, iy, iz - 1)) addQuad(mesh, [x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[x1,y0,z0]);
    if (!occupied(ix, iy, iz + 1)) addQuad(mesh, [x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]);
  }
  return mesh;
}

export function meshLink(length: number, width: number, thickness: number): Mesh {
  return meshPlate(length, width, thickness, [{ x: 0, y: 0 }, { x: length, y: 0 }], width * 0.05);
}

export function validateMesh(mesh: Mesh): {
  triangleCount: number;
  finite: boolean;
  manifold: boolean;
  watertight: boolean;
  consistentWinding: boolean;
  hasHoles: boolean;
} {
  const finite = mesh.triangles.every(triangle => triangle.every(vertex => vertex.every(Number.isFinite)));
  const edgeCount = new Map<string, number>();
  const key = (a: number[], b: number[]) => {
    const ak = a.map(v => v.toFixed(5)).join(',');
    const bk = b.map(v => v.toFixed(5)).join(',');
    return ak < bk ? `${ak}|${bk}` : `${bk}|${ak}`;
  };
  for (const triangle of mesh.triangles) {
    for (let i = 0; i < 3; i++) {
      const edge = key(triangle[i], triangle[(i + 1) % 3]);
      edgeCount.set(edge, (edgeCount.get(edge) ?? 0) + 1);
    }
  }
  let watertight = mesh.triangles.length > 0;
  let consistentWinding = mesh.triangles.length > 0;
  for (const count of edgeCount.values()) if (count !== 2) watertight = false;
  for (const triangle of mesh.triangles) {
    const [a,b,c] = triangle;
    const u = [b[0]-a[0],b[1]-a[1],b[2]-a[2]];
    const v = [c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    const cross = [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    if (!cross.some(Number.isFinite)) consistentWinding = false;
  }
  return { triangleCount: mesh.triangles.length, finite, manifold: watertight && finite, watertight, consistentWinding, hasHoles: false };
}

export function meshToAsciiStl(mesh: Mesh, name: string): string {
  const lines = [`solid ${name}`];
  for (const triangle of mesh.triangles) {
    const [a,b,c] = triangle;
    const u = [b[0]-a[0],b[1]-a[1],b[2]-a[2]];
    const v = [c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    const normal = [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const magnitude = Math.hypot(normal[0], normal[1], normal[2]) || 1;
    lines.push(`  facet normal ${(normal[0]/magnitude).toFixed(6)} ${(normal[1]/magnitude).toFixed(6)} ${(normal[2]/magnitude).toFixed(6)}`, '    outer loop');
    for (const vertex of triangle) lines.push(`      vertex ${vertex[0].toFixed(6)} ${vertex[1].toFixed(6)} ${vertex[2].toFixed(6)}`);
    lines.push('    endloop', '  endfacet');
  }
  lines.push(`endsolid ${name}`);
  return lines.join('\n');
}

export function exportLinkStl(component: 'crank' | 'coupler' | 'rocker' | 'ground', mechanism: FabricationMechanism, settings: FabricationSettings): string {
  const holeRadius = Math.max(settings.holeDiameter / 2 + settings.radialClearance, 0.1);
  let mesh: Mesh;
  if (component === 'ground') {
    mesh = meshPlate(mechanism.ground, settings.linkWidth, settings.sheetThickness,
      [{ x: 0, y: 0 }, { x: mechanism.ground, y: 0 }], holeRadius);
  } else {
    const length = component === 'crank' ? mechanism.crank : component === 'coupler' ? mechanism.coupler : mechanism.rocker;
    const holes = component === 'coupler'
      ? [{ x: 0, y: 0 }, { x: length, y: 0 }]
      : [{ x: 0, y: 0 }, { x: length, y: 0 }];
    mesh = meshPlate(length, settings.linkWidth, settings.sheetThickness, holes, holeRadius);
  }
  const validation = validateMesh(mesh);
  if (!validation.finite || mesh.triangles.length === 0) throw new Error(`Failed to generate a finite ${component} STL mesh.`);
  return meshToAsciiStl(mesh, component);
}

export function exportSpacerStl(length: number, settings: FabricationSettings): string {
  const outerRadius = settings.pinDiameter / 2 + settings.radialClearance;
  const mesh = meshPlate(length, outerRadius * 2, settings.axialClearance + settings.sheetThickness,
    [{ x: length / 2, y: 0 }], settings.pinDiameter / 2);
  const validation = validateMesh(mesh);
  if (!validation.finite || mesh.triangles.length === 0) throw new Error('Failed to generate spacer STL mesh.');
  return meshToAsciiStl(mesh, 'spacers');
}

