import assert from "node:assert/strict";
import { pack } from "../src/design.js";
import { wallSlices } from "../src/slices.js";
function volume(m) {
  let sum = 0;
  for (const f of m.f) {
    const [[a, b, c], [d, e, g], [h, i, j]] = f.map((k) => m.v[k]);
    sum += a * (e * j - g * i) - b * (d * j - g * h) + c * (d * i - e * h);
  }
  return sum / 6;
}
for (const h of [2, 6, 10])
  for (const keys of [true, false])
    for (const align of [false, true])
      for (const n of [1, 4, 7]) {
        const opts = {
          n,
          h,
          keys,
          align,
          levels: Array.from({ length: h }, (_, i) => i + 1),
          mag: "42",
          wall: 0.45,
          cover: true,
          headroom: 1,
          key: 100,
          text: 0.8,
          rim: 0.8,
        };
        const { tray, rows } = pack(opts);
        const before = volume(tray);
        const pieces = wallSlices(tray, rows);
        assert.equal(pieces.length, h + 1);
        assert(
          Math.abs(before - pieces.reduce((s, p) => s + volume(p), 0)) < 1e-5,
        );
        for (const [idx, p] of pieces.entries()) {
          assert(volume(p) > 0);
          const edges = new Set();
          for (const face of p.f)
            for (let j = 0; j < 3; j++) {
              const a = face[j],
                b = face[(j + 1) % 3];
              if (edges.has(b + ":" + a)) edges.delete(b + ":" + a);
              else edges.add(a + ":" + b);
            }
          assert.equal(
            edges.size,
            0,
            JSON.stringify({ h, n, keys, align, idx, open: edges.size }),
          );
          if (idx === h) continue;
          const { roof, centers } = rows[idx];
          assert.equal(Math.max(...p.v.map((v) => v[2])), roof);
          for (const [x, y] of centers) {
            assert(
              !p.f.some((f) => {
                const pts = f.map((i) => p.v[i]);
                return pts.every(([a, b, z], i) => {
                  const [c, d] = pts[(i + 1) % 3];
                  return (
                    z === roof && (c - a) * (y - b) - (d - b) * (x - a) >= 0
                  );
                });
              }),
            );
          }
        }
      }
console.log(
  "Wall slices have open pockets, closed surfaces and preserve the original volume.",
);
