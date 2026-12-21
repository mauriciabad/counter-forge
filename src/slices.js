import earcut from "earcut";

// Cut only the display mesh. A pocket's horizontal ceiling stays with
// the upper piece so that the opening in the lower piece is visible.
function split(mesh, z) {
  const v = mesh.v.slice(),
    lower = [],
    upper = [],
    cuts = new Map();
  const at = (i) => v[i][2] === z;
  function cross(a, b) {
    if (at(a)) return a;
    if (at(b)) return b;
    const key = a < b ? a + ":" + b : b + ":" + a;
    if (!cuts.has(key)) {
      const p = v[a],
        q = v[b],
        t = (z - p[2]) / (q[2] - p[2]);
      cuts.set(
        key,
        v.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), z]) - 1,
      );
    }
    return cuts.get(key);
  }
  for (const face of mesh.f) {
    if (face.every((i) => v[i][2] >= z)) {
      upper.push(face);
      continue;
    }
    if (face.every((i) => v[i][2] <= z)) {
      lower.push(face);
      continue;
    }
    const lo = [],
      hi = [];
    for (let k = 0; k < 3; k++) {
      const a = face[k],
        b = face[(k + 1) % 3];
      if (v[a][2] <= z) lo.push(a);
      if (v[a][2] >= z) hi.push(a);
      if ((v[a][2] - z) * (v[b][2] - z) < 0) {
        const i = cross(a, b);
        lo.push(i);
        hi.push(i);
      }
    }
    for (const [polygon, out] of [
      [lo, lower],
      [hi, upper],
    ])
      for (let j = 2; j < polygon.length; j++)
        out.push([polygon[0], polygon[j - 1], polygon[j]]);
  }
  // Follow the exposed boundary in reverse to get the top surface's winding.
  const edges = new Map();
  for (const f of lower)
    for (let k = 0; k < 3; k++) {
      const a = f[k],
        b = f[(k + 1) % 3];
      if (at(a) && at(b)) edges.set(b, a);
    }
  const successor = new Map(edges);
  const outer = [],
    holes = [];
  while (edges.size) {
    const ring = [];
    let i = edges.keys().next().value;
    while (edges.has(i)) {
      ring.push(i);
      const next = edges.get(i);
      edges.delete(i);
      i = next;
    }
    if (i !== ring[0]) throw Error("Open slice boundary");
    const area = ring.reduce((sum, id, j) => {
      const p = v[id],
        q = v[ring[(j + 1) % ring.length]];
      return sum + p[0] * q[1] - q[0] * p[1];
    }, 0);
    (area > 0 ? outer : holes).push(ring);
  }
  // The key slots can split the end stops into separate islands.
  for (const ring of outer) {
    const ids = ring.slice(),
      starts = [];
    for (const hole of holes) {
      const [x, y] = v[hole[0]];
      let inside = false;
      for (let j = 0; j < ring.length; j++) {
        const [ax, ay] = v[ring[j]],
          [bx, by] = v[ring[(j + 1) % ring.length]];
        if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay))
          inside = !inside;
      }
      if (inside) {
        starts.push(ids.length);
        ids.push(...hole);
      }
    }
    const triangles = earcut(
      ids.flatMap((i) => [v[i][0], v[i][1]]),
      starts,
    );
    // Earcut may merge collinear boundary runs. Restore those vertices so
    // adjacent side faces and the new cut surfaces share every edge.
    const directed = new Set();
    for (let j = 0; j < triangles.length; j += 3)
      for (let k = 0; k < 3; k++) {
        directed.add(triangles[j + k] + ":" + triangles[j + ((k + 1) % 3)]);
      }
    function seal(a, b, c) {
      lower.push([a, b, c]);
      upper.push([c, b, a]);
    }
    for (let j = 0; j < triangles.length; j += 3) {
      const outline = [];
      for (let k = 0; k < 3; k++) {
        const a = triangles[j + k],
          b = triangles[j + ((k + 1) % 3)];
        outline.push(ids[a]);
        if (!directed.has(b + ":" + a)) {
          let u = successor.get(ids[a]);
          while (u !== ids[b]) {
            if (u == null || outline.length > ids.length)
              throw Error("Invalid cap boundary");
            outline.push(u);
            u = successor.get(u);
          }
        }
      }
      if (outline.length === 3) seal(...outline);
      else {
        const [a, b, c] = triangles.slice(j, j + 3).map((k) => v[ids[k]]);
        const mid =
          v.push([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, z]) - 1;
        outline.forEach((u, k) =>
          seal(u, outline[(k + 1) % outline.length], mid),
        );
      }
    }
  }
  return [compact(v, lower), compact(v, upper)];
}
function compact(vertices, faces) {
  const index = new Map(),
    v = [];
  const f = faces.map((face) =>
    face.map((i) => {
      if (!index.has(i)) index.set(i, v.push(vertices[i]) - 1);
      return index.get(i);
    }),
  );
  return { v, f };
}
export function wallSlices(tray, rows) {
  const pieces = [];
  let rest = tray;
  for (const row of rows) {
    const [below, above] = split(rest, row.roof);
    pieces.push(below);
    rest = above;
  }
  return [...pieces, rest];
}
