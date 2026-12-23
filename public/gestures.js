const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
export function classify(p, wasPinch) {
  const size = d(p[0], p[9]) || 1;
  const up = [[8,6],[12,10],[16,14],[20,18]].map(([t, j]) => d(p[t], p[0]) > d(p[j], p[0]) * 1.15);
  const n = up.filter(Boolean).length;
  if (!n && d(p[4], p[8]) / size < 0.9 && d(p[8], p[0]) / size < 1.1) return 'fist';
  if (d(p[4], p[8]) / size < (wasPinch ? 0.55 : 0.35)) return 'pinch';
  if (!n) return 'fist';
  if (n === 1 && up[0]) return 'point';
  return n === 4 ? 'open' : 'none';
}
