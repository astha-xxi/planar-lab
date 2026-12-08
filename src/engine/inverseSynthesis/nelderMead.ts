export type Bounds = [number, number][];

export function nelderMead(start: number[], objective: (v: number[]) => number, bounds: Bounds, maxIterations = 150): number[] {
  const clamp = (v: number[]) => v.map((value, i) => Math.max(bounds[i][0], Math.min(bounds[i][1], value)));
  let simplex = [clamp([...start])];
  for (let i = 0; i < start.length; i++) {
    const point = clamp([...start]);
    const step = Math.max(1e-3, (bounds[i][1] - bounds[i][0]) * 0.05);
    point[i] += point[i] + step <= bounds[i][1] ? step : -step;
    simplex.push(point);
  }
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    simplex.sort((a, b) => objective(a) - objective(b));
    const spread = simplex.reduce((max, point) => Math.max(max, Math.max(...point.map((v, i) => Math.abs(v - simplex[0][i])))), 0);
    if (spread < 1e-5) break;
    const centroid = simplex[0].map((_, i) =>
      simplex.slice(0, -1).reduce((sum, point) => sum + point[i], 0) / (simplex.length - 1)
    );
    const worst = simplex[simplex.length - 1];
    const reflected = clamp(centroid.map((v, i) => v + (v - worst[i])));
    const reflectedScore = objective(reflected);
    const bestScore = objective(simplex[0]);
    if (reflectedScore < bestScore) {
      const expanded = clamp(centroid.map((v, i) => v + 2 * (reflected[i] - v)));
      simplex[simplex.length - 1] = objective(expanded) < reflectedScore ? expanded : reflected;
    } else if (reflectedScore < objective(worst)) {
      simplex[simplex.length - 1] = reflected;
    } else {
      const contracted = clamp(centroid.map((v, i) => v + 0.5 * (worst[i] - v)));
      if (objective(contracted) < objective(worst)) simplex[simplex.length - 1] = contracted;
      else {
        simplex = simplex.map((point, i) => i === 0 ? point : clamp(point.map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j]))));
      }
    }
  }
  simplex.sort((a, b) => objective(a) - objective(b));
  return simplex[0];
}
