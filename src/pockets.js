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
// Bits 0 and 1 are front left/right, bits 2 and 3 rear left/right,
// as seen with the chevron pointing up. Rotate the pattern with each row.
export function baseSelection(o) {
  const mask = Number(o.basePattern ?? 3);
  return [1, 2, 4, 8].filter((bit) => mask & bit);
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
      else if (
        baseSelection(o).includes(
          (side < 0 ? 1 : 2) * (direction === 1 ? 1 : 4),
        )
      )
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
  const key = [
    o.mag,
    wall,
    tray ? o.n : 0,
    tray ? (o.basePattern ?? 3) : 0,
  ].join(":");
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
  if (tray) {
    // Consecutive groups of two rows per selected pocket, in token order.
    const mask = Number(o.basePattern ?? 3);
    m.poles = [4, 1, 8, 2]
      .filter((bit) => mask & bit)
      .flatMap((bit) => Array(2 * o.n).fill(bit <= 2 ? "N" : "S"));
  }
  if (cache.size >= 64) cache.delete(cache.keys().next().value);
  cache.set(key, m);
  return m;
}

// Both rows face inward. A disc parallel to the bed with south up sits
// alongside each north-up leading disc, at the same Z as the counter.
export function dividerRows(o, levels, stackPitch, floor) {
  if (!levels.length) return [];
  const { radius, wall } = distances(o);
  const slope = 5.714 / 15.7,
    k = Math.hypot(1, slope);
  const [a, b] = locations(o, false)[3];
  const tx = a - halfWidth,
    ty = b + 0.4;
  const depth = (radius + wall) * k;
  // Project onto the offset face, maintaining a 0.9 mm web between rows.
  const delta = (19.614 - slope * tx + depth - ty) / (k * k);
  const x = Math.max(
    tx + slope * delta,
    (19.614 + depth - (22 - radius - 0.45)) / slope,
  );
  const y = 19.614 - slope * x + depth;
  const centers = [];
  for (let i = 0; i < o.n; i++)
    for (const side of [-1, 1]) {
      const cx = 24.7 + i * 31.4 + side * x;
      centers.push([cx, y], [cx, 44 - y]);
    }
  return levels.map((level) => {
    const bottom = floor + (level - 1) * stackPitch + 0.6;
    return { level, bottom, roof: bottom + 2.2, centers };
  });
}

// Closed, inward-wound voids in the tray mesh. Keep them within that mesh
// so the 3MF positive fill rule cuts recesses instead of adding parts.
export function hollowDivider(tray, rows, radius) {
  if (!rows.length) return tray;
  const v = tray.v.slice(),
    f = tray.f.slice(),
    n = 40;
  for (const { centers, bottom, roof } of rows)
    for (const [x, y] of centers) {
      const start = v.length;
      for (const z of [bottom, roof])
        for (let i = 0; i < n; i++) {
          const a = (i * 2 * Math.PI) / n;
          v.push([x + radius * Math.cos(a), y + radius * Math.sin(a), z]);
        }
      const mid = v.length;
      v.push([x, y, bottom], [x, y, roof]);
      for (let i = 0; i < n; i++) {
        const a = start + i,
          b = start + ((i + 1) % n);
        f.push(
          [a, b + n, b],
          [a, a + n, b + n],
          [mid, a, b],
          [mid + 1, b + n, a + n],
        );
      }
    }
  return { v, f, rows };
}
