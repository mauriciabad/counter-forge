import solids from "./solids.json" with { type: "json" };
import font from "./font.json" with { type: "json" };
import a from "./cases1.json" with { type: "json" };
import b from "./cases2.json" with { type: "json" };
import c from "./cases3.json" with { type: "json" };
import d from "./cases4.json" with { type: "json" };
import e from "./cases5.json" with { type: "json" };
import f from "./cases6.json" with { type: "json" };
import g from "./cases7.json" with { type: "json" };
const cases = [null, a, b, c, d, e, f, g];
export const presets = {
  "Creality Hi": [260, 260, 300, 0.4, 0.2],
  "Bambu Lab A1 mini": [180, 180, 180, 0.4, 0.2],
  "Bambu Lab A1": [256, 256, 256, 0.4, 0.2],
  "Bambu Lab P1S": [256, 256, 256, 0.4, 0.2],
  "Prusa MK4S": [250, 210, 220, 0.4, 0.2],
  "Ender-3 V3 SE": [220, 220, 250, 0.4, 0.2],
  Custom: [220, 220, 250, 0.4, 0.2],
};
export const sets = {
  Starter: {
    "+1/+1": 12,
    "-1/-1": 4,
    Flying: 1,
    Trample: 1,
    Vigilance: 1,
    Lifelink: 1,
  },
  "Test pair": { "+1/+1": 2 },
  Counters: { "+1/+1": 20, "-1/-1": 8 },
  Abilities: Object.fromEntries(
    [
      "Flying",
      "Trample",
      "Vigilance",
      "Lifelink",
      "Deathtouch",
      "Haste",
      "Hexproof",
      "Indestructible",
      "Menace",
      "Reach",
      "First strike",
      "Double strike",
    ].map((k) => [k, 2]),
  ),
  Clear: {},
};
export const labels = [
  ...new Set([
    ...Object.keys(sets.Starter),
    ...Object.keys(sets.Abilities),
    ...["+1/+0", "+0/+1", "+2/+0", "+0/+2", "-1/-0", "-0/-1", "-2/-0", "-0/-2"],
    ...[1, -1].flatMap((sign) =>
      Array.from({ length: 8 }, (_, i) => (sign > 0 ? "+" : "-") + (i + 2)).map(
        (v) => v + "/" + v,
      ),
    ),
  ]),
];
export function unsupported(label) {
  return [...label].filter((k) => k !== " " && !font[k]);
}
const texts = new Map();
function lettering(label, split) {
  const cacheKey = JSON.stringify([label, split]);
  if (texts.has(cacheKey)) return texts.get(cacheKey);
  const mesh = { v: [], f: [] };
  let minHeight = 10;
  function line(s, x, width, limit) {
    const chars = [...s].map((k) => font[k]);
    const w = chars.reduce(
      (n, g) => n + (g ? g.bounds[2] - g.bounds[0] + 74 : 245),
      -74,
    );
    const top = Math.max(...chars.map((g) => g?.bounds[3] || 0)),
      bottom = Math.min(...chars.map((g) => g?.bounds[1] || 0));
    const height = top - bottom,
      scale = Math.min(width / w, limit / height);
    minHeight = Math.min(minHeight, scale * height);
    let start = x - (w * scale) / 2;
    for (const [i, g] of chars.entries()) {
      if (!g) {
        start += 245 * scale;
        continue;
      }
      const off = mesh.v.length;
      const mid = /^[+\-−]$/.test(s[i])
        ? (g.bounds[1] + g.bounds[3]) / 2
        : (top + bottom) / 2;
      mesh.v.push(
        ...g.v.map(([u, v, z]) => [
          start + (u - g.bounds[0]) * scale,
          9.12 + (v - mid) * scale,
          3.4 + z,
        ]),
      );
      mesh.f.push(...g.f.map((t) => t.map((i) => i + off)));
      start += (g.bounds[2] - g.bounds[0] + 74) * scale;
    }
  }
  if (split) {
    let [a, b] = label.split("/");
    line(a, 7.46, 10.9, 5.75);
    line(b, 22.38, 10.9, 5.75);
  } else line(label, 14.92, 25.9, 4.35);
  mesh.minHeight = minHeight;
  texts.set(cacheKey, mesh);
  return mesh;
}
export const thickness = (o) => 3.4 + Math.max(o.text, o.rim);
const mods = new WeakMap();
function morph(m, key, fn) {
  if (!mods.has(m)) mods.set(m, new Map());
  const cache = mods.get(m);
  if (!cache.has(key)) cache.set(key, { ...m, v: m.v.map(fn) });
  return cache.get(key);
}
export function token(l, o) {
  const split = /^[+\-−]?\d+\/[+\-−]?\d+$/.test(l),
    ink = o.four ? 3 : 1;
  const layers = [["Body", solids[o.mag || "plain"], 0]];
  if (split)
    layers.push(
      ["Power", solids.left, 1],
      ["Toughness", solids.right, o.four ? 2 : 1],
    );
  else layers.push(["Frame", solids.full, ink]);
  layers.push(["Lettering", lettering(l, split), ink]);
  return layers.map(([k, m, c]) => {
    if (!c) return [k, m, c];
    const txt = k === "Lettering",
      h = txt ? o.text : o.rim,
      s = txt ? o.scale / 100 : 1;
    return [
      k,
      morph(m, h + "_" + s, ([x, y, z]) => {
        const cx = txt && split ? (x < 14.92 ? 7.46 : 22.38) : 14.92;
        return [
          cx + (x - cx) * s,
          9.12 + (y - 9.12) * s,
          3.4 + ((z - 3.4) * h) / 0.8,
        ];
      }),
      c,
    ];
  });
}
export function pack(o) {
  const width = 18 + 31.4 * o.n,
    depth = 4.8 + o.h * 4.2 + 1;
  const { tray, lid } = cases[o.n][o.h];
  const change = (thickness(o) - 4.2) * o.h + o.headroom - 1;
  const stretch = (z, limit) =>
    z <= 8 ? z : z + change * Math.min(1, (z - 8) / (limit - 8));
  return {
    width,
    depth: depth + change,
    tray: morph(tray, change, ([x, y, z]) => [x, y, stretch(z, depth - 2.9)]),
    lid: morph(lid, change, ([x, y, z]) => [
      x,
      y,
      depth + change - stretch(depth - z, depth - 2.9),
    ]),
    key: morph(solids.key, o.key, ([x, y, z]) => [(x * o.key) / 100, y, z]),
  };
}
export const cap = (o) => solids["cap" + o.mag];
export function layout(o, ids, kind) {
  const pages = [];
  const w = o.w - 2 * o.margin,
    d = o.d - 2 * o.margin;
  function add(page, label, parts, x, y) {
    page.push({ label, parts, x, y });
  }
  if (kind === "case") {
    const { width, depth, tray, lid, key } = pack(o);
    if (65 > w || width + 4.7 > w || depth > o.z || d < 70) return [];
    const x = (o.w - width) / 2;
    let page = [];
    pages.push(page);
    add(page, "Open tray", [["Tray", tray, 0]], x, o.margin + 3);
    if (d < 107) {
      page = [];
      pages.push(page);
    }
    const y = d < 107 ? o.margin + 3 : o.margin + 55;
    add(page, "Travel lid", [["Lid", lid, 0]], x, y);
    const rotated = (m) => morph(m, "side", ([x, y, z]) => [-y, x, z]);
    const start = y + 54;
    if (start + 20 > o.d - o.margin) {
      if (w >= width + 38) {
        for (let i = 0; i < 2; i++)
          add(
            page,
            "Lock key " + (i + 1),
            [["Key", key, 0]],
            i ? x - 10 : x + width + 10,
            o.margin + 8,
          );
        return pages;
      }
      page = [];
      pages.push(page);
    }
    for (let i = 0; i < 2; i++)
      add(
        page,
        "Lock key " + (i + 1),
        [["Key", rotated(key), 0]],
        o.w / 2 + 23,
        (start + 20 > o.d - o.margin ? o.margin + 8 : start) + i * 13,
      );
    return pages;
  }
  const sx = 30 + o.pitch,
    sy = (o.mag ? 25 : 19) + o.pitch,
    nx = Math.floor(w / sx),
    ny = Math.floor(d / sy),
    per = nx * ny;
  if (!per || o.z < thickness(o)) return [];
  ids.forEach((id, i) => {
    const j = i % per;
    if (!j) pages.push([]);
    const page = pages.at(-1),
      count = Math.min(per, ids.length - i + j);
    const x =
      (o.w - Math.min(count, nx) * sx) / 2 + o.pitch / 2 + (j % nx) * sx;
    const y =
      (o.d + Math.ceil(count / nx) * sy) / 2 -
      18.2 -
      o.pitch / 2 -
      Math.floor(j / nx) * sy;
    add(page, id, token(id, o), x, y);
    if (o.mag)
      for (let k = 0; k < 4; k++)
        add(
          page,
          "Back cap " + (k + 1),
          [["Cap", cap(o), 0]],
          x + 3.5 + 7.5 * k,
          y - 4.1,
        );
  });
  return pages;
}
