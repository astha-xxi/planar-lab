import type { FabricationMechanism, FabricationSettings } from './fabricationTypes';

export function assemblyTemplateSvg(mechanism: FabricationMechanism, settings: FabricationSettings): string {
  const margin = 40;
  const scale = 96 / 25.4;
  const A = mechanism.groundPivotA;
  const D = mechanism.groundPivotD;
  const angle = mechanism.inputAngle * Math.PI / 180;
  const crankEnd = { x: A.x + mechanism.crank * Math.cos(angle), y: A.y + mechanism.crank * Math.sin(angle) };
  const map = (p: { x: number; y: number }) => ({ x: margin + p.x * scale, y: 300 - p.y * scale });
  const a = map(A), d = map(D), c = map(crankEnd);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 793.7 1122.5">
  <rect width="100%" height="100%" fill="#fff"/>
  <text x="40" y="40" font-family="monospace" font-size="16">PLANAR LAB 1:1 ASSEMBLY TEMPLATE</text>
  <text x="40" y="62" font-family="monospace" font-size="9">DISABLE AUTOMATIC PAGE SCALING · VERIFY WITH CALIBRATION SQUARE</text>
  <rect x="40" y="80" width="${377.952756}" height="${377.952756}" fill="none" stroke="#000" stroke-width="1"/>
  <text x="40" y="190" font-family="monospace" font-size="9">100 mm CALIBRATION SQUARE</text>
  <line x1="${a.x}" y1="${a.y + 25}" x2="${d.x}" y2="${d.y + 25}" stroke="#000" stroke-width="1"/>
  <text x="${(a.x+d.x)/2}" y="${a.y + 38}" text-anchor="middle" font-family="monospace" font-size="9">GROUND ${Math.hypot(D.x-A.x,D.y-A.y).toFixed(2)} mm</text>
  <line x1="${a.x}" y1="${a.y}" x2="${d.x}" y2="${d.y}" stroke="#777" stroke-width="1" stroke-dasharray="6 4"/>
  <line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="#000" stroke-width="${settings.linkWidth}"/>
  <circle cx="${a.x}" cy="${a.y}" r="${settings.holeDiameter / 2}" fill="white" stroke="#000"/>
  <circle cx="${d.x}" cy="${d.y}" r="${settings.holeDiameter / 2}" fill="white" stroke="#000"/>
  <circle cx="${c.x}" cy="${c.y}" r="${settings.holeDiameter / 2}" fill="white" stroke="#000"/>
  <text x="${a.x + 8}" y="${a.y - 8}" font-family="monospace" font-size="10">A / ground</text>
  <text x="${d.x + 8}" y="${d.y - 8}" font-family="monospace" font-size="10">D / ground</text>
  <text x="${c.x + 8}" y="${c.y - 8}" font-family="monospace" font-size="10">crank end</text>
  <text x="40" y="220" font-family="monospace" font-size="10">Material: ${settings.material} | thickness: ${settings.sheetThickness} mm</text>
  <text x="40" y="238" font-family="monospace" font-size="10">Radial clearance: ${settings.radialClearance} mm | axial clearance: ${settings.axialClearance} mm</text>
</svg>`;
}

export function assemblyTemplatePdf(mechanism: FabricationMechanism, _settings: FabricationSettings): Uint8Array {
  const A = mechanism.groundPivotA;
  const D = mechanism.groundPivotD;
  const angle = mechanism.inputAngle * Math.PI / 180;
  const c = { x: A.x + mechanism.crank * Math.cos(angle), y: A.y + mechanism.crank * Math.sin(angle) };
  const scale = 72 / 25.4;
  const origin = { x: 72, y: 720 };
  const ax = origin.x + A.x * scale, ay = origin.y - A.y * scale;
  const dx = origin.x + D.x * scale, dy = origin.y - D.y * scale;
  const cx = origin.x + c.x * scale, cy = origin.y - c.y * scale;
  const drawingObjects: string[] = [
    '0 0 0 rg',
    '72 720 283.465 283.465 re S',
    `${origin.x} ${origin.y} m ${origin.x + 283.465} ${origin.y} l S`,
    `${ax} ${ay} m ${dx} ${dy} l S`,
    `${ax} ${ay} m ${cx} ${cy} l S`,
    `${ax - 3} ${ay - 3} 6 6 re S`,
    `${dx - 3} ${dy - 3} 6 6 re S`,
    `${cx - 3} ${cy - 3} 6 6 re S`,
  ];
  const stream = `${drawingObjects.join('\n')}\nBT /F1 10 Tf 72 780 Td (PLANAR LAB 1:1 ASSEMBLY TEMPLATE) Tj ET\nBT /F1 8 Tf 72 765 Td (DISABLE AUTOMATIC PAGE SCALING) Tj ET\nBT /F1 8 Tf 72 750 Td (A4 · mm · 100 mm calibration square) Tj ET\nBT /F1 8 Tf ${ax.toFixed(3)} ${ay - 12} Td (A / ground) Tj ET\nBT /F1 8 Tf ${dx.toFixed(3)} ${dy - 12} Td (D / ground) Tj ET`;
  const encoder = new TextEncoder();
  const streamBytes = encoder.encode(stream);
  const pdfObjects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${streamBytes.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < pdfObjects.length; i++) {
    offsets.push(encoder.encode(pdf).length);
    pdf += `${i + 1} 0 obj\n${pdfObjects[i]}\nendobj\n`;
  }
  const xrefOffset = encoder.encode(pdf).length;
  pdf += 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) {
    pdf += `${offsets[i].toString().padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return encoder.encode(pdf);
}
