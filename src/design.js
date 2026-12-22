import stand1 from "./stand1.json" with { type: "json" };
import stand2 from "./stand2.json" with { type: "json" };
import stand3 from "./stand3.json" with { type: "json" };
import stand4 from "./stand4.json" with { type: "json" };
import stand5 from "./stand5.json" with { type: "json" };
import stand6 from "./stand6.json" with { type: "json" };
import stand7 from "./stand7.json" with { type: "json" };
import openTrays from "./open.json" with { type: "json" };
import plainLids from "./plain-lids.json" with { type: "json" };
import {
  baseSelection,
  pockets,
  dividerRows,
  hollowDivider,
  distances,
} from "./pockets.js";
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
    FLYING: 1,
    TRAMPLE: 1,
    VIGILANCE: 1,
    LIFELINK: 1,
  },
  "Test pair": { "+1/+1": 2 },
  Counters: { "+1/+1": 20, "-1/-1": 8 },
  Abilities: Object.fromEntries(
    [
      "FLYING",
      "TRAMPLE",
      "VIGILANCE",
      "LIFELINK",
      "DEATHTOUCH",
      "HASTE",
      "HEXPROOF",
      "INDESTRUCTIBLE",
      "MENACE",
      "REACH",
      "FIRST STRIKE",
      "DOUBLE STRIKE",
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
// Earlier settings used sentence case for built-in abilities. Free input
// is case-sensitive, even when it spells the name of a built-in ability.
export function restoreLabels({ counts, custom, current }) {
  const original = new Map(counts);
  const renamed = new Map();
  for (const ability of Object.keys(sets.Abilities)) {
    const old = ability[0] + ability.slice(1).toLowerCase();
    if (custom.includes(old)) continue;
    // Keep distinct entries if merging them would exceed the quantity limit.
    const total = (original.get(old) || 0) + (original.get(ability) || 0);
    if (total > 99) continue;
    if (current === old) current = ability;
    renamed.set(old, ability);
  }
  // Preserve plate order and combine labels that now print identically.
  const values = new Map();
  for (const [label, count] of original) {
    const key = renamed.get(label) ?? label;
    values.set(key, (values.get(key) ?? 0) + count);
  }
  return {
    counts: values,
    current,
    custom: [...new Set([...custom, ...values.keys(), current])].filter(
      (label) => !labels.includes(label),
    ),
  };
}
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
  const layers = [["Body", o.mag ? pockets(o) : solids.plain, 0]];
  if (o.mag) layers.push(["Seal", solids.roof, 0]);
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
export function selectedLevels(o) {
  return o.mag
    ? [...new Set(o.levels || [])]
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= o.h)
        .sort((a, b) => a - b)
    : [];
}
export function magnetCount(o, count) {
  const counters = o.mag ? count * 4 : 0;
  const base = o.mag && o.align ? o.n * 2 * baseSelection(o).length : 0;
  const divider = selectedLevels(o).length * o.n * 4;
  return { counters, base, divider, total: counters + base + divider };
}
const stands = [null, stand1, stand2, stand3, stand4, stand5, stand6, stand7];

// Keep the original chevron coordinate system for the counter and magnet
// geometry. The stand has wider bays for the upright boards.
function apothecary(o) {
  const shape = stands[o.n],
    pitch = shape.pitch;
  const first = 24.7,
    width = first * 2 + pitch * (o.n - 1);
  const stack = thickness(o);
  // A fixed 3.4 mm floor and an unscaled crown surround a stretchable band.
  // Leave room for the highest selectable roof plus 0.8 mm of cover.
  const shift = Math.max(-8, 3.4 + (o.h - 1) * stack + 3.6 - 27);
  const body = morph(shape, shift, ([x, y, z]) => [
    x + width / 2,
    y + 22,
    z + shift * Math.min(1, Math.max(0, (z - 8.93) / (26.63 - 8.93))),
  ]);
  const move = ([x, y]) => [
    x + Math.round((x - first) / 31.4) * (pitch - 31.4),
    y,
  ];
  const carrier = o.mag && o.align ? pockets(o, true) : null;
  const base = carrier
    ? {
        centers: carrier.centers.map(move),
        poles: carrier.poles,
        bottom: 0.6,
        roof: 2.8,
      }
    : null;
  const rows = dividerRows(o, selectedLevels(o), stack, 3.4).map((row) => ({
    ...row,
    centers: row.centers.map(move),
  }));
  const tray = hollowDivider(
    body,
    base ? [base, ...rows] : rows,
    o.mag ? distances(o).radius : 0,
  );
  if (base)
    Object.assign(tray, { centers: base.centers, poles: base.poles, rows });
  return {
    tray,
    base,
    rows,
    width,
    depth: 39.4 + shift,
    breadth: 54.04,
    lift: 1,
    keys: false,
    spacing: pitch,
    integrated: true,
  };
}
export function pack(o) {
  if (o.shell === "apothecary") return apothecary(o);
  const width = 18 + 31.4 * o.n,
    depth = 4.8 + o.h * 4.2 + 1;
  const { tray, lid } = cases[o.n][o.h];
  const change = (thickness(o) - 4.2) * o.h + o.headroom - 1;
  const stretch = (z, limit) =>
    z <= 8 ? z : z + change * Math.min(1, (z - 8) / (limit - 8));
  const base = o.mag && o.align ? pockets(o, true) : null;
  const lift = base ? 1 : 0;
  const bare = o.cover === false;
  const keys = !bare && o.keys !== false;
  const rows = dividerRows(o, selectedLevels(o), thickness(o), 2.4 + lift);
  const trayHeight = depth + change - 2.4;
  // The slot-free tray has no holes to preserve. Only stretch the straight slope.
  const scaleTray = (z) =>
    !keys
      ? z <= 8
        ? z
        : z + (trayHeight - 28.6) * Math.min(1, (z - 8) / 20.1)
      : stretch(z, depth - 2.9);
  const top = trayHeight + lift;
  // The magnetic tray replaces the lower floor with a 2.8 mm carrier.
  const body = morph(
    keys ? tray : openTrays[o.n],
    trayHeight + "-" + lift,
    ([x, y, z]) => [
      x,
      y,
      base && z < 2.12 ? 2.8 + (z * 0.32) / 2.12 : lift + scaleTray(z),
    ],
  );
  return {
    width,
    breadth: bare ? 44 : 48.7,
    spacing: 31.4,
    base,
    lift,
    depth: top + (bare ? 0 : 2.4),
    rows,
    keys,
    tray: hollowDivider(body, rows, o.mag ? distances(o).radius : 0),
    lid: !keys
      ? morph(plainLids[o.n], trayHeight, ([x, y, z]) => [
          x,
          y,
          z +
            (trayHeight - 28.6) *
              Math.max(0, Math.min(1, (z - 3.6) / (31 - 3.6 - 3.5))),
        ])
      : morph(lid, change, ([x, y, z]) => [
          x,
          y,
          depth + change - stretch(depth - z, depth - 2.9),
        ]),
    key: morph(solids.key, o.key, ([x, y, z]) => [(x * o.key) / 100, y, z]),
  };
}

export function layout(o, ids, kind) {
  const pages = [];
  const w = o.w - 2 * o.margin,
    d = o.d - 2 * o.margin;
  function add(page, label, parts, x, y) {
    page.push({ label, parts, x, y });
  }
  if (kind === "case") {
    const { width, depth, breadth, tray, lid, key, base, integrated } = pack(o);
    if (o.cover === false || integrated) {
      if (width > w || depth > o.z || d < breadth) return [];
      const parts =
        base && !integrated
          ? [
              ["Alignment pockets", base, 0],
              ["Tray", tray, 0],
            ]
          : [["Tray", tray, 0]];
      return [
        [
          {
            label: integrated ? "Apothecary stand" : "Table tray",
            parts,
            x: (o.w - width) / 2,
            y: (o.d - 44) / 2,
          },
        ],
      ];
    }
    if (65 > w || width + 4.7 > w || depth > o.z || d < 70) return [];
    const x = (o.w - width) / 2;
    let page = [];
    pages.push(page);
    add(
      page,
      "Open tray",
      base
        ? [
            ["Alignment pockets", base, 0],
            ["Tray", tray, 0],
          ]
        : [["Tray", tray, 0]],
      x,
      o.margin + 3,
    );
    if (d < 107) {
      page = [];
      pages.push(page);
    }
    const y = d < 107 ? o.margin + 3 : o.margin + 55;
    add(page, "Travel lid", [["Lid", lid, 0]], x, y);
    if (o.keys === false) return pages;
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
    sy = 19 + o.pitch,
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
  });
  return pages;
}
