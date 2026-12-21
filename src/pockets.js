import earcut from "earcut";
import bases from "./bases.json" with { type: "json" };
import solids from "./solids.json" with { type: "json" };

export const pitch = 12.7;
const halfWidth = 14.92,
  rise = 5.43;
const hyp = Math.hypot(halfWidth, rise);
const sin = rise / hyp,
  cos = halfWidth / hyp;
const cache = new Map();
export function distances(o) {
  const radius = (+o.mag[0] + Number(o.mag[1]) / 10) / 2;
  const wall = Number(o.wall ?? 0.45);
  return {
    radius,
    wall,
    offset: radius + wall,
    gap: 2 * wall + Number(o.mag[1]) / 10,
  };
}
function locations(o, tray) {
  const { offset } = distances(o),
    centers = [];
  // Two centers straddle the midpoint of each shared edge on its normal.
  // Their tangential offset is zero, minimizing separation at fixed wall thickness.
  for (const side of [-1, 1])
    for (const direction of [-1, 1]) {
      const x = halfWidth + side * (halfWidth / 2 - direction * offset * sin);
      const y =
        rise / 2 + (direction === 1 ? pitch : 0) - direction * offset * cos;
      if (!tray) centers.push([x, y]);
      else if (direction === 1)
        for (let i = 0; i < o.n; i++) {
          const cx = 24.7 + i * 31.4;
          centers.push(
            [cx + x - halfWidth, 0.4 + y],
            [cx - x + halfWidth, 43.6 - y],
          );
        }
    }
  return centers;
}
export function pockets(o, tray = false) {
  const { radius, wall } = distances(o);
  const key = [o.mag, wall, tray ? o.n : 0].join(":");
  if (cache.has(key)) return cache.get(key);
  const blank = tray ? bases[o.n] : solids.blank;
  const centers = locations(o, tray);
  const v = blank.v.slice(),
    f = blank.f.slice(),
    rim = blank.rim.slice(),
    holes = [];
  const segments = 48;
  for (const [idx, [x, y]] of centers.entries()) {
    const start = v.length,
      mid = start + segments * 2;
    // Include a vertex precisely in the normal direction of the chain contact.
    const phase = tray ? 0 : Math.atan2(cos, idx < 2 ? -sin : sin);
    holes.push(rim.length);
    for (let i = 0; i < segments; i++) {
      const a = phase + (i * Math.PI * 2) / segments;
      const u = x + radius * Math.cos(a),
        w = y + radius * Math.sin(a);
      const j = start + i,
        k = start + ((i + 1) % segments);
      v.push([u, w, 2.8]);
      rim.push(j);
      f.push(
        [j, k, k + segments],
        [j, k + segments, j + segments],
        [mid, j + segments, k + segments],
      );
    }
    for (let i = 0; i < segments; i++)
      v.push([v[start + i][0], v[start + i][1], 0.6]);
    v.push([x, y, 0.6]);
  }
  // Triangulate on the same integer grid as the exported coordinates to keep collinear points exact.
  const triangles = earcut(
    rim.flatMap((i) => {
      const [x, y] = v[i];
      return [Math.round(x * 1e5), Math.round(y * 1e5)];
    }),
    holes,
  );
  for (let i = 0; i < triangles.length; i += 3)
    f.push([rim[triangles[i]], rim[triangles[i + 1]], rim[triangles[i + 2]]]);
  const m = { v, f, centers };
  cache.set(key, m);
  return m;
}
