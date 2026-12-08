export type MeasurementRow = { timestamp: number; x: number; y: number; crankAngle?: number; actuatorCommand?: number };
export type PredictedMeasured = { predicted: { x: number; y: number }[]; measured: MeasurementRow[] };
export type ComparisonMetrics = { rmsPositionErrorMm: number; maxPositionErrorMm: number; meanPositionErrorMm: number; phaseDifferenceDeg: number | null; velocityRmsErrorMmPerS: number | null };

export function parseMeasurementCsv(text: string): MeasurementRow[] {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map(v => v.trim().toLowerCase());
  const index = (name: string) => headers.indexOf(name);
  const ti = index('timestamp'), xi = index('x'), yi = index('y');
  const ai = index('crank_angle'), ci = index('actuator_command');
  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim());
    return { timestamp: Number(values[ti]), x: Number(values[xi]), y: Number(values[yi]), crankAngle: ai >= 0 ? Number(values[ai]) : undefined, actuatorCommand: ci >= 0 ? Number(values[ci]) : undefined };
  }).filter(v => Number.isFinite(v.timestamp) && Number.isFinite(v.x) && Number.isFinite(v.y));
}

export function comparePredictedMeasured(predicted: PredictedMeasured): ComparisonMetrics {
  const count = Math.min(predicted.predicted.length, predicted.measured.length);
  let sumSq = 0, maxError = 0, sum = 0;
  for (let i = 0; i < count; i++) {
    const d = predicted.measured[i];
    const p = predicted.predicted[i];
    const error = Math.hypot(d.x - p.x, d.y - p.y);
    sumSq += error * error; sum += error; maxError = Math.max(maxError, error);
  }
  let phaseDifferenceDeg: number | null = null;
  const anglePairs = predicted.measured.filter(v => v.crankAngle != null);
  if (anglePairs.length) {
    const first = anglePairs[0].crankAngle!;
    phaseDifferenceDeg = first;
  }
  let velocityError: number | null = null;
  if (count > 1) {
    let velocitySq = 0;
    for (let i = 1; i < count; i++) {
      const dt = predicted.measured[i].timestamp - predicted.measured[i - 1].timestamp;
      if (dt <= 0) continue;
      const measuredSpeed = Math.hypot(predicted.measured[i].x - predicted.measured[i - 1].x, predicted.measured[i].y - predicted.measured[i - 1].y) / dt;
      const predictedSpeed = Math.hypot(predicted.predicted[i].x - predicted.predicted[i - 1].x, predicted.predicted[i].y - predicted.predicted[i - 1].y) / dt;
      velocitySq += (measuredSpeed - predictedSpeed) ** 2;
    }
    velocityError = Math.sqrt(velocitySq / Math.max(1, count - 1));
  }
  return { rmsPositionErrorMm: count ? Math.sqrt(sumSq / count) : 0, maxPositionErrorMm: maxError, meanPositionErrorMm: count ? sum / count : 0, phaseDifferenceDeg, velocityRmsErrorMmPerS: velocityError };
}
