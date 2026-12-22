import {
  layout,
  labels,
  sets,
  pack,
  token,
  thickness,
  restoreLabels,
} from "../src/design.js";
import { file, stl, obj } from "../src/files.js";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
const o = {
  n: 4,
  h: 6,
  text: 0.8,
  rim: 0.8,
  scale: 100,
  key: 100,
  headroom: 1,
  pitch: 4,
  mag: "32",
  printer: "Creality Hi",
  nozzle: 0.4,
  layer: 0.2,
  colors: ["#000000", "#FFFFFF"],
  w: 260,
  d: 260,
  z: 300,
  margin: 10,
};
for (const name of Object.keys(sets.Abilities)) {
  assert.equal(name, name.toUpperCase());
  assert(token(name, o).at(-1)[1].v.length > 0);
}
assert(Object.keys(sets.Starter).every((k) => k === k.toUpperCase()));
assert.notDeepEqual(
  token("Flying", o).at(-1)[1].v,
  token("FLYING", o).at(-1)[1].v,
);
const mixed = restoreLabels({
  counts: [
    ["Flying", 2],
    ["FLYING", 1],
    ["First strike", 1],
    ["myMark", 3],
  ],
  custom: ["Flying", "myMark"],
  current: "Flying",
});
assert.deepEqual(mixed.custom, ["Flying", "myMark"]);
assert.equal(mixed.current, "Flying");
assert.equal(mixed.counts.get("Flying"), 2);
assert.equal(mixed.counts.get("FLYING"), 1);
assert.equal(mixed.counts.get("FIRST STRIKE"), 1);
assert.equal(mixed.counts.get("myMark"), 3);
const previous = restoreLabels({
  counts: [
    ["Flying", 2],
    ["FLYING", 1],
  ],
  custom: ["FLYING"],
  current: "Flying",
});
assert.equal(previous.counts.get("FLYING"), 3);
assert.equal(previous.current, "FLYING");

function check(page, bed = o) {
  const boxes = [];
  for (const { parts, x, y } of page) {
    const points = parts.flatMap(([, m]) => m.v);
    const vals = [0, 1, 2].map((k) => points.map((p) => p[k] + [x, y, 0][k]));
    const box = vals.map((v) => [Math.min(...v), Math.max(...v)]);
    assert(Math.abs(box[2][0]) < 0.0001);
    for (let i = 0; i < 2; i++)
      assert(
        box[i][0] >= bed.margin - 0.001 &&
          box[i][1] <= [bed.w, bed.d][i] - bed.margin + 0.001,
        JSON.stringify(box),
      );
    for (const b of boxes)
      assert(box.some(([lo, hi], i) => lo >= b[i][1] || hi <= b[i][0]));
    boxes.push(box);
  }
}
for (const [w, d] of [
  [260, 260],
  [180, 180],
  [240, 125],
  [310, 100],
  [120, 120],
]) {
  o.w = w;
  o.d = d;
  for (o.n = 1; o.n <= 7; o.n++)
    for (o.h = 2; o.h <= 10; o.h++) {
      for (const p of layout(o, [], "case")) check(p);
    }
  for (const p of layout(o, labels, "tokens")) check(p);
}
o.w = 260;
o.d = 260;
for (o.mag of ["32", "42", "34", "44", ""]) {
  const p = layout(o, ["+1/+1", "+1/+1", "Mana & Gold", "+2/+3"], "tokens")[0];
  check(p);
  const zip = unzipSync(file(p, o));
  const pause = zip["Metadata/custom_gcode_per_layer.xml"];
  assert.equal(!!pause, !!o.mag);
  if (o.mag) assert(strFromU8(pause).includes('top_z="3.000"'));
  const xml = strFromU8(zip["3D/3dmodel.model"]);
  assert(xml.includes("Mana &amp; Gold"));
  assert.equal(
    new Set([...xml.matchAll(/<item objectid="(\d+)"/g)].map((a) => a[1])).size,
    p.length,
  );
  assert(stl(p).length > 1000 && obj(p).length > 1000);
}
console.log("Plate, placement, material & format checks passed.");

import { magnetCount } from "../src/design.js";
import { insertion } from "../src/files.js";
o.w = 280;
o.mag = "42";
o.n = 4;
o.align = true;
assert.deepEqual(magnetCount(o, 20), {
  total: 96,
  counters: 80,
  base: 16,
  divider: 0,
});
for (o.cover of [true, false])
  for (o.align of [true, false])
    for (o.n = 1; o.n <= 7; o.n++)
      for (o.h of [2, 6, 10]) {
        const p = layout(o, [], "case")[0];
        check(p);
        assert.equal(p.length, o.cover ? 4 : 1);
        assert.equal(insertion(p, 0.2)?.count || 0, o.align ? o.n * 4 : 0);
        assert.equal(
          pack(o).tray.v.some(
            ([x, y, z]) => z > 3 && z < 8 && Math.abs(x - 4.5) < 2.5,
          ),
          o.cover,
        );
      }
import { distances, pockets, pitch } from "../src/pockets.js";
function manifold(mesh, carrier = true) {
  const edges = new Set();
  const pts = mesh.v.map((v) => v.map((t) => Math.round(t * 1e5)));
  for (const f of mesh.f) {
    const [a, b, c] = f.map((k) => pts[k]);
    if (carrier && [a, b, c].every((p) => p[2] === 280000))
      assert((b[0] - a[0]) * (c[1] - a[1]) > (c[0] - a[0]) * (b[1] - a[1]));
  }
  for (const f of mesh.f)
    for (let i = 0; i < 3; i++) {
      const j = f[i],
        k = f[(i + 1) % 3];
      assert(!edges.has(j + "-" + k));
      edges.add(j + "-" + k);
    }
  for (const s of edges) assert(edges.has(s.split("-").reverse().join("-")), s);
}
for (o.mag of ["32", "34", "42", "44"])
  for (o.wall of [0.4, 0.45, 0.6, 0.9]) {
    const m = pockets(o);
    manifold(m);
    for (let side of [0, 2]) {
      const [x, y] = m.centers[side],
        [u, v] = m.centers[side + 1];
      assert(
        Math.abs(Math.hypot(x - u, y + pitch - v) - 2 * distances(o).offset) <
          1e-8,
      );
      assert(
        Math.abs(
          (x - u) * 14.92 + (y + pitch - v) * 5.43 * (side === 0 ? 1 : -1),
        ) < 1e-8,
      );
    }
    for (o.n = 1; o.n <= 7; o.n++) {
      const b = pockets(o, true);
      manifold(b);
      assert(b.centers.length === 4 * o.n);
    }
  }
console.log(
  "Verified paired pocket alignment and closed manifold meshes across all 128 variants.",
);
import { stops } from "../src/files.js";
Object.assign(o, {
  cover: true,
  keys: false,
  n: 4,
  h: 6,
  mag: "42",
  align: true,
  wall: 0.45,
  levels: [1, 3, 6],
});
assert.deepEqual(magnetCount(o, 20), {
  total: 144,
  counters: 80,
  base: 16,
  divider: 48,
});
const loose = layout(o, [], "case")[0];
assert.equal(loose.length, 2);
assert.deepEqual(
  stops(loose, 0.2).map((s) => s.before),
  [15, 32, 74, 137],
);
assert.equal(
  strFromU8(
    unzipSync(file(loose, o))["Metadata/custom_gcode_per_layer.xml"],
  ).match(/<layer /g).length,
  4,
);
for (o.keys of [false, true])
  for (o.align of [true, false])
    for (o.h of [2, 6, 10]) {
      o.levels = Array.from({ length: o.h }, (_, i) => i + 1);
      const p = pack(o);
      assert.equal(p.rows.length, o.h);
      assert(p.rows.at(-1).roof < p.depth - 2.4);
      assert.equal(p.rows[0].centers.length, 16);
      check(layout(o, [], "case")[0]);
    }
console.log("Verified lid variants, per-level counts and encoded pauses.");
Object.assign(o, {
  n: 4,
  h: 6,
  mag: "42",
  align: true,
  keys: true,
  cover: true,
  levels: [4],
});
const standard = layout(o, [], "case")[0];
assert.deepEqual(
  stops(standard, 0.2).map((s) => [s.before, s.z, s.count]),
  [
    [15, 3, 16],
    [95, 19, 16],
  ],
);
assert.deepEqual(magnetCount(o, 20), {
  total: 112,
  counters: 80,
  base: 16,
  divider: 16,
});
for (const mag of ["32", "34", "42", "44"])
  for (const wall of [0.4, 0.45, 0.6, 0.9])
    for (let n = 1; n <= 7; n++)
      for (let mask = 1; mask <= 15; mask++) {
        const cfg = { ...o, n, wall, mag, basePattern: String(mask) };
        const b = pockets(cfg, true);
        const expected = pockets(cfg).centers.filter(
          (_, i) => mask & [4, 1, 8, 2][i],
        );
        assert.equal(b.centers.length, expected.length * n * 2);
        assert.equal(b.centers.length, magnetCount(cfg, 20).base);
        assert.equal(
          b.poles.filter((p) => p === "N").length,
          n * 2 * ((mask & 1) + ((mask >> 1) & 1)),
        );
        for (const [x, y] of expected)
          for (let i = 0; i < n; i++)
            for (const turn of [-1, 1]) {
              const u = 24.7 + i * 31.4 + turn * (x - 14.92),
                v = turn === 1 ? y + 0.4 : 43.6 - y;
              assert(
                b.centers.some(([a, c]) => Math.hypot(a - u, c - v) < 1e-6),
              );
            }
        manifold(b);
      }
const all = { ...o, basePattern: "15" };
const sheet = layout(all, [], "case")[0];
assert.deepEqual(magnetCount(all, 20), {
  total: 128,
  counters: 80,
  base: 32,
  divider: 16,
});
assert.deepEqual(
  stops(sheet, 0.2).map((s) => [s.before, s.count, s.orientation]),
  [
    [15, 32, "16 front N up, 16 rear S up"],
    [95, 16, "S up"],
  ],
);
console.log(
  "Verified all 15 base selections across both rows, sizes, allowances, widths and walls.",
);

const stand = {
  ...o,
  cover: false,
  keys: false,
  shell: "apothecary",
  w: 320,
  d: 260,
  z: 300,
  margin: 10,
  mag: "",
  levels: [],
  text: 0.8,
  rim: 0.8,
  headroom: 1,
};
for (let n = 1; n <= 7; n++) {
  const opt = { ...stand, n, h: n === 1 ? 2 : n === 7 ? 10 : 6 };
  const p = pack(opt);
  manifold(p.tray, false);
  const [page] = layout(opt, [], "case");
  check(page, opt);
  assert.equal(page.length, 1);
  const xs = p.tray.v.map((v) => v[0] + page[0].x);
  assert(Math.abs(Math.max(...xs) + Math.min(...xs) - opt.w) < 0.001);
  assert(Math.abs(Math.max(...xs) - Math.min(...xs) - p.width) < 0.001);
  assert(Math.abs(Math.max(...p.tray.v.map((v) => v[2])) - p.depth) < 0.001);
  assert.equal(
    layout({ ...opt, w: p.width + 2 * opt.margin - 0.1 }, [], "case").length,
    0,
  );
}
const magnetic = {
  ...stand,
  mag: "42",
  align: true,
  basePattern: 3,
  wall: 0.45,
  n: 3,
  h: 6,
  levels: [4],
};
assert.equal(layout({ ...magnetic, d: 74 }, [], "case").length, 0);
const rack = pack(magnetic);
manifold(rack.tray, false);
assert(Math.abs(rack.width - 118.2) < 1e-5);
assert.equal(rack.breadth, 54.04);
assert.equal(rack.depth, 40.4);
const [rackPage] = layout(magnetic, [], "case");
assert.equal(rackPage[0].parts.length, 1);
assert.deepEqual(
  stops(rackPage, 0.2).map((p) => [p.before, p.count]),
  [
    [15, 12],
    [95, 12],
  ],
);
for (let basePattern = 1; basePattern <= 15; basePattern++) {
  const opt = { ...magnetic, basePattern };
  const a = pack(opt),
    b = pack({ ...opt, shell: "open" });
  assert.deepEqual(a.base.poles, b.base.poles);
  for (const [newHoles, originalHoles] of [
    [a.base, b.base],
    [a.rows[0], b.rows[0]],
  ]) {
    for (const [i, [x, y]] of originalHoles.centers.entries()) {
      const column = Math.round((x - 24.7) / 31.4);
      assert.deepEqual(newHoles.centers[i], [x + column * 3, y]);
    }
  }
}
console.log(
  "Verified potion stand seams, plate bounds, magnet placement and pauses.",
);
