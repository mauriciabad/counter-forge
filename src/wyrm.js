import earcut from "earcut";
import head from "./dragon.json" with { type: "json" };

const reach = Math.max(...head.v.map(([x]) => x));
export const wyrmHeight = Math.max(...head.v.map((p) => p[2]));
export const wyrmSpan = 2 * reach;
let lastTray, lastMesh;

// Replace a planar cap with an annulus around the new sculpture. Retain every
// boundary edge of the old cap, including the seam above the magnetic floor.
function join(mesh, axis, onPlane, holes, sign) {
  const { v, f } = mesh;
  const next = new Map();
  mesh.f = f.filter((face) => {
    if (!face.every(onPlane)) return true;
    for (let i = 0; i < 3; i++) {
      const a = face[i],
        b = face[(i + 1) % 3];
      if (!next.delete(b + "," + a)) next.set(a + "," + b, [a, b]);
    }
    return false;
  });
  const loop = new Map(next.values());
  const ids = [loop.keys().next().value];
  while (ids.length < loop.size) ids.push(loop.get(ids.at(-1)));
  // The straight sides have extra vertices from the tray floor. Fan each
  // side into the corresponding joint corner, retaining collinear points.
  if (axis === 0) {
    const seam = holes[0];
    const bottom = Math.min(...ids.map((i) => v[i][2]));
    const corners = seam.map((j) =>
      ids.find(
        (i) =>
          v[i][1] < 22 === v[j][1] < 22 &&
          (v[j][2] > 5.7 ? v[i][2] >= 8 : v[i][2] === bottom),
      ),
    );
    if (corners.includes(undefined)) throw Error("Missing end wall corner");
    if (sign < 0) ids.reverse();
    const put = (a, b, c) => mesh.f.push(sign > 0 ? [a, b, c] : [a, c, b]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      let a = ids.indexOf(corners[i]);
      while (ids[a] !== corners[j]) {
        const b = (a + 1) % ids.length;
        put(ids[a], ids[b], seam[i]);
        a = b;
      }
      put(corners[j], seam[j], seam[i]);
    }
    return;
  }
  const starts = holes.map((h) => {
    const start = ids.length;
    ids.push(...h);
    return start;
  });
  const flat = ids.flatMap((i) => [v[i][(axis + 1) % 3], v[i][(axis + 2) % 3]]);
  const tri = earcut(flat, starts);
  for (let i = 0; i < tri.length; i += 3) {
    const face = tri.slice(i, i + 3).map((j) => ids[j]);
    mesh.f.push(sign < 0 ? face.reverse() : face);
  }
}

// Swept dorsal scutes taper to rounded tips. Their roots stay inside the
// narrowest part of each chevron so counters can lift straight out.
function scute({ v, f }, x, z, r, h, lean) {
  let prev, root;
  const n = 14;
  for (const [t, s] of [
    [0, 1],
    [0.3, 0.91],
    [0.67, 0.61],
    [0.91, 0.32],
    [1, 0.14],
  ]) {
    const ring = Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.17) * 2 * Math.PI) / n;
      return (
        v.push([
          x + lean * t * t + 2.32 * s * Math.cos(a),
          22 + r * s * Math.sin(a),
          z + h * t,
        ]) - 1
      );
    });
    if (!prev) root = ring;
    else
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        f.push([prev[i], prev[j], ring[i]], [ring[i], prev[j], ring[j]]);
      }
    prev = ring;
  }
  for (let i = 1; i < n - 1; i++) f.push([prev[0], prev[i], prev[i + 1]]);
  return root;
}

// The four sloping end stops carry overlapping-looking chevrons. Each
// relief grows from its own loop and stays inside the 9 mm end stop.
function collar(mesh, original, x, side, top, lift) {
  const { v, f } = mesh;
  const edge = side < 0 ? 0 : 44;
  const height = top - lift - 8;
  const roots = [];
  for (let j = 0; j < 3; j++) {
    const n = 24;
    let prev;
    for (const [s, rise] of [
      [1, 0],
      [0.88, 0.5],
      [0.6, 0.89],
      [0.28, 1],
    ]) {
      const ring = Array.from({ length: n }, (_, i) => {
        const a = (i * 2 * Math.PI) / n;
        const u = Math.cos(a) * s;
        const t =
          0.26 + 0.239 * j + 0.109 * s * Math.sin(a) + 0.11 * Math.abs(u);
        const relief =
          rise * (1.85 - 0.92 * Math.abs(u)) * Math.min(1, height / 16);
        return (
          v.push([
            x + 3.68 * u,
            edge - side * (10 * t - relief),
            8 + lift + height * t,
          ]) - 1
        );
      });
      const face = (a, b, c) => f.push(side < 0 ? [a, b, c] : [a, c, b]);
      if (!prev) roots.push(ring);
      else
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n;
          face(prev[i], prev[k], ring[i]);
          face(ring[i], prev[k], ring[k]);
        }
      prev = ring;
    }
    const tip =
      v.push([
        x,
        edge -
          side * (10 * (0.26 + 0.239 * j) - 1.9 * Math.min(1, height / 16)),
        8 + lift + height * (0.26 + 0.239 * j),
      ]) - 1;
    prev.forEach((p, i) =>
      f.push(
        side < 0 ? [p, prev[(i + 1) % n], tip] : [tip, prev[(i + 1) % n], p],
      ),
    );
  }
  // models.py cuts the reference wall at z = 8 + 2.06 * inset.
  join(
    mesh,
    1,
    (i) => {
      if (i >= original.v.length) return false;
      const [a, b, z] = original.v[i],
        inset = Math.abs(b - edge);
      return Math.abs(a - x) < 4.5 && Math.abs(z - 8 - 2.06 * inset) < 0.001;
    },
    roots,
    side,
  );
}

export function watchwyrm(tray, width, top, n, original, lift) {
  if (lastTray === tray) return lastMesh;
  const mesh = { v: tray.v.slice(), f: tray.f.slice() };
  const roots = [];
  for (let i = -1; i <= 6 * n + 1; i++) {
    const x = 9 + (i * 31.4) / 6;
    const crest = (1 + Math.cos((i * Math.PI) / 3)) / 2;
    roots.push(
      scute(
        mesh,
        x,
        top,
        1.52 + crest * 3.1,
        2.5 + crest * 4.5,
        1.45 * Math.sign(width / 2 - x),
      ),
    );
  }
  join(mesh, 2, (i) => Math.abs(mesh.v[i][2] - top) < 0.0001, roots, 1);
  for (const x of [4.5, width - 4.5])
    for (const side of [-1, 1]) collar(mesh, original, x, side, top, lift);
  for (const sign of [-1, 1]) {
    const end = sign === 1 ? width : 0;
    const off = mesh.v.length;
    const seam = [];
    for (const [x, y, z] of head.v) {
      if (x === 0) seam.push(mesh.v.length);
      mesh.v.push([end + sign * x, 22 + y, z]);
    }
    const angle = (i) => Math.atan2(mesh.v[i][2] - 5.7, mesh.v[i][1] - 22);
    seam.sort((a, b) => angle(a) - angle(b));
    join(mesh, 0, (i) => Math.abs(mesh.v[i][0] - end) < 0.0001, [seam], sign);
    for (const face of head.f) {
      if (face.every((i) => head.v[i][0] === 0)) continue;
      const t = face.map((i) => off + i);
      mesh.f.push(sign === 1 ? t : t.reverse());
    }
  }
  lastTray = tray;
  lastMesh = mesh;
  return mesh;
}
