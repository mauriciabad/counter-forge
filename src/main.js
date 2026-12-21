import { baseSelection, distances } from "./pockets.js";
import "@fontsource/cinzel/latin-600.css";
import "@fontsource/alegreya-sans/latin-500.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./style.css";
import { zipSync, strToU8 } from "fflate";
import {
  labels,
  sets,
  presets,
  layout,
  pack,
  token,
  thickness,
  magnetCount,
  unsupported,
} from "./design.js";
import { file, stl, obj, stops } from "./files.js";
const $ = (id) => document.getElementById(id);
const option = (text, val = text) => new Option(text, val);
const button = (name, fn) => {
  const b = document.createElement("button");
  b.textContent = name;
  b.onclick = fn;
  return b;
};
let view = "token",
  current = "+1/+1",
  counts = new Map(),
  custom = [],
  pages = [],
  o,
  ids,
  viewer,
  active = "Starter";
const views = ["token", "chain", "stack", "case", "plate"];
for (const name in sets) $("presets").append(button(name, () => load(name)));
for (const k of Object.keys(presets)) $("printer").add(option(k));
for (let n = 1; n <= 7; n++) $("cols").add(option(n));
for (let n = 2; n <= 10; n++) $("height").add(option(n));
$("cols").value = 3;
$("height").value = 6;
const colors = ["#000000", "#D35144", "#4A82ED", "#FFFFFF"];
$("paints").innerHTML = colors
  .map(
    (c, i) =>
      "<label>" +
      ["Base", "Power", "Toughness", "Details"][i] +
      '<input id="p' +
      i +
      '" type="color" value="' +
      c +
      '"></label>',
  )
  .join("");
const advanced = [
  ["text", "Text · mm", 0.8, 0.4, 1.4, 0.1],
  ["rim", "Frame · mm", 0.8, 0.4, 1.4, 0.1],
  ["scale", "Text size %", 100, 70, 105, 1],
  ["headroom", "Lid gap · mm", 1, 0.6, 2, 0.1],
  ["key", "Key width %", 100, 93, 106, 1],
  ["pitch", "Spacing · mm", 4, 3, 12, 1],
];
$("advanced").innerHTML = advanced
  .map(
    ([id, n, v, min, max, step]) =>
      "<label>" +
      n +
      '<input type="number" id="' +
      id +
      '" value="' +
      v +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '"></label>',
  )
  .join("");
const machine = ["w", "d", "z", "nozzle", "layer"];
function printer() {
  machine.forEach((id, i) => ($(id).value = presets[$("printer").value][i]));
}
printer();
let levels = [4];
let pendingPage = null;
function pickLevels(next) {
  levels = [...new Set(next)].sort((a, b) => a - b);
  switchTo("case");
}
$("none").onclick = () => {
  $("alignment").value = "off";
  pickLevels([]);
};
$("every").onclick = () => {
  $("alignment").value = "on";
  pickLevels(Array.from({ length: +$("height").value }, (_, i) => i + 1));
};
const fields = [
  "cols",
  "height",
  "alignment",
  "basePattern",
  "shell",
  "mag",
  "tol",
  "wall",
  "printer",
  "palette",
  "casepaint",
  "keypaint",
  "p0",
  "p1",
  "p2",
  "p3",
  ...machine,
  "margin",
  ...advanced.map((a) => a[0]),
];
const values = () => Object.fromEntries(fields.map((k) => [k, $(k).value]));
const initial = values();
function config() {
  const q = values(),
    four = $("palette").selectedIndex === 1;
  const o = {
    ...q,
    levels: q.mag ? levels : [],
    keys: q.shell === "travel",
    n: +q.cols,
    cover: q.shell !== "open" && q.shell !== "apothecary",
    align: q.alignment === "on" && !!q.mag,
    h: +q.height,
    mag: q.mag ? q.mag + q.tol : "",
    four,
    colors: four ? [q.p0, q.p1, q.p2, q.p3] : [q.p0, q.p3],
  };
  for (const id of fields) if ($(id).type === "number") o[id] = +q[id];
  return o;
}
function load(name) {
  active = name;
  counts = new Map(Object.entries(sets[name]));
  current = counts.keys().next().value || "+1/+1";
  list();
  draw();
}
const rows = new Map();
function list() {
  const root = $("items");
  root.replaceChildren();
  rows.clear();
  const groups = [
    ["Custom", custom],
    ["Core", labels.slice(0, 2)],
    ["Abilities", labels.slice(2, 14)],
    ["Other values", labels.slice(14, 22)],
    ["Larger values", labels.slice(22)],
  ];
  for (const [name, arr] of groups) {
    if (!arr.length) continue;
    const d = document.createElement("details");
    d.open =
      ["Custom", "Core", "Abilities"].includes(name) ||
      arr.includes(current) ||
      arr.some((k) => counts.get(k));
    const s = document.createElement("summary");
    s.textContent = name;
    d.append(s);
    const grid = document.createElement("div");
    grid.className = "list";
    d.append(grid);
    for (const name of arr) {
      const row = document.createElement("div");
      row.className = "item";
      const field = document.createElement("input");
      field.type = "number";
      field.min = 0;
      field.max = 99;
      field.value = counts.get(name) || 0;
      field.setAttribute("aria-label", name + " quantity");
      function change(v) {
        v = Math.min(99, Math.max(0, Math.floor(+v) || 0));
        counts.set(name, v);
        field.value = v;
        active = "";
        current = name;
        draw();
      }
      field.onchange = () => change(field.value);
      const pick = button(name, () => {
        current = name;
        switchTo("token");
      });
      pick.className = "label";
      pick.title = name;
      const dec = button("−", () => change(+field.value - 1)),
        inc = button("+", () => change(+field.value + 1));
      dec.setAttribute("aria-label", "Remove " + name);
      inc.setAttribute("aria-label", "Add " + name);
      row.append(pick, dec, field, inc);
      grid.append(row);
      rows.set(name, row);
    }
    root.append(d);
  }
}
$("custom").onsubmit = (e) => {
  e.preventDefault();
  const s = $("word").value.trim().normalize("NFC");
  if (!s || unsupported(s).length) {
    $("error").textContent =
      "Use Latin letters, digits and common punctuation.";
    return;
  }
  $("error").textContent = "";
  if (!labels.includes(s) && !custom.includes(s)) custom.unshift(s);
  counts.set(s, Math.min(99, (counts.get(s) || 0) + 1));
  current = s;
  active = "";
  $("word").value = "";
  list();
  switchTo("token");
};
const pretty = (v) => +v.toFixed(2);
function switchTo(next) {
  if ((view === "case" || view === "chain") && next !== view)
    $("axis").value = "off";
  view = next;
  if (view === "case") $("subject").value = "case";
  else if (view !== "plate" && $("subject").value === "case")
    $("subject").value = "tokens";
  draw();
  if (innerWidth < 850) $("viewer").scrollIntoView({ block: "start" });
}
function design() {
  return {
    schema: 1,
    settings: values(),
    levels,
    counts: [...counts].filter((x) => x[1]),
    custom,
    current,
  };
}
function draw() {
  const bad = fields.find((k) => !$(k).checkValidity());
  $("download").disabled = $("bundle").disabled = !!bad;
  if (bad) {
    $("warn").textContent = "Check the highlighted settings.";
    $("share").hidden = true;
    return;
  }
  levels = levels.filter((k) => k <= +$("height").value);
  o = config();
  ids = [...counts].flatMap(([k, n]) => Array(n).fill(k));
  const count = ids.length,
    capacity = o.h * o.n * 2,
    remaining = capacity - count;
  const { width, depth, breadth } = pack(o);
  const dimensions =
    pretty(width + (o.cover ? 4.7 : 0)) +
    " × " +
    pretty(breadth) +
    " × " +
    pretty(depth) +
    " mm";
  $("open").hidden = !o.cover;
  $("keypaint").parentElement.hidden = !o.keys;
  $("key").disabled = !o.keys;
  $("subject").options[1].textContent = o.cover
    ? o.keys
      ? "Case, lid & keys"
      : "Tray & lift-off lid"
    : o.shell === "apothecary"
      ? "Apothecary stand"
      : "Table tray";
  $("count").textContent = count + " counters";
  $("space").textContent =
    count +
    " / " +
    capacity +
    "  ·  " +
    (remaining === 0
      ? "Full"
      : remaining < 0
        ? -remaining + " over capacity"
        : remaining + " spaces free");
  $("space").classList.toggle("danger", remaining < 0);
  $("fill").style.width = Math.min((count / capacity) * 100, 100) + "%";
  $("fill").classList.toggle("over", remaining < 0);
  $("caseinfo").textContent =
    o.n * 2 +
    " stacks × " +
    o.h +
    " = " +
    capacity +
    " counters. " +
    dimensions +
    (o.cover ? " closed, excluding keys." : " · no lid or key slots.");
  $("wall").disabled = $("inspectChain").disabled = !o.mag;
  $("chainTools").hidden = view !== "chain" || !o.mag;
  $("gap").textContent = $("clearance").textContent = "";
  if (o.mag) {
    const { gap, offset, wall } = distances(o);
    $("gap").textContent =
      gap.toFixed(2) +
      " mm between discs · " +
      (2 * offset).toFixed(2) +
      " mm centers";
    $("clearance").textContent =
      "Both pairs sit normal to the shared edges. Nominal disc gap " +
      gap.toFixed(2) +
      " mm. " +
      (wall < o.nozzle * 1.1
        ? "Thin for your nozzle. Verify extrusion width or select a thicker wall."
        : "Verify a continuous perimeter in the slicer.");
  }
  $("tol").disabled = $("alignment").disabled = !o.mag;
  const { counters, base, divider, total } = magnetCount(o, count);
  const bill =
    total +
    " magnets · " +
    counters +
    " counters + " +
    base +
    " base + " +
    divider +
    " walls";
  $("need").textContent = bill;
  $("grand").textContent = total + " magnets required";
  $("spec").textContent = o.mag
    ? "Ø" + o.mag[0] + " × 2 mm · set + 1 case"
    : "No magnets";
  $("billTokens").textContent = counters;
  $("billBase").textContent = base;
  $("billWalls").textContent = divider;
  const floorButton = button("Base", () => {
    $("alignment").value = o.align ? "off" : "on";
    pickLevels(levels);
  });
  floorButton.disabled = !o.mag;
  floorButton.setAttribute("aria-pressed", o.align);
  floorButton.classList.toggle("on", o.align);
  $("levels").replaceChildren(floorButton);
  $("patternBox").hidden = !o.align;
  const chosen = baseSelection(o);
  for (const b of document.querySelectorAll("[data-bit],[data-mask]")) {
    const on = b.dataset.bit
      ? chosen.includes(+b.dataset.bit)
      : b.dataset.mask === o.basePattern;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  }
  const front = chosen.filter((k) => k < 4).length * 2 * o.n;
  $("baseinfo").textContent =
    chosen.length +
    " × " +
    o.n * 2 +
    " stacks = " +
    base +
    " base magnets · " +
    front +
    " N up + " +
    (base - front) +
    " S up";
  $("inspectBase3").hidden = !o.align;
  for (let k = 1; k <= o.h; k++) {
    const b = button(String(k), () =>
      pickLevels(
        levels.includes(k) ? levels.filter((a) => a !== k) : [...levels, k],
      ),
    );
    b.disabled = !o.mag;
    b.setAttribute("aria-label", "Stack level " + k);
    b.setAttribute("aria-pressed", o.levels.includes(k));
    b.classList.toggle("on", o.levels.includes(k));
    $("levels").append(b);
  }
  $("none").disabled = $("every").disabled = !o.mag;
  $("levelinfo").textContent = o.mag
    ? o.levels.length +
      (o.levels.length === 1 ? " level × " : " levels × ") +
      o.n * 2 +
      " stacks × 2 = " +
      divider +
      " wall magnets"
    : "Select a magnet size under Materials.";
  $("casebill").textContent =
    base +
    divider +
    " magnets in this case · " +
    base +
    " base + " +
    divider +
    " walls. " +
    total +
    " total including counters.";
  $("retention").textContent = o.keys
    ? "Keys wedge by friction. No catch prevents them sliding out if the fit is loose. Test before carrying."
    : o.cover
      ? "The plain lid lifts straight off. Keep the case upright."
      : o.shell === "apothecary"
        ? "Print flat in one color. Slide counters out from either side. Carry them separately."
        : "Open sides, no lid and no slots.";
  $("baseview").hidden = !o.align;
  $("caseTools").hidden = view !== "case";
  $("wallTools").hidden = !divider;
  const selection = $("levelView").value;
  $("levelView").replaceChildren(
    ...o.levels.map((k) => option("Level " + k, k)),
  );
  if (o.levels.includes(+selection)) $("levelView").value = selection;
  $("shopping").textContent = total
    ? bill +
      ". Minimum packs of 20 / 50 / 100 discs — " +
      [20, 50, 100].map((n) => Math.ceil(total / n)).join(" / ") +
      ". Allow spares."
    : "Solid bodies without magnets.";
  for (const k of ["p1", "p2"]) $(k).parentNode.hidden = !o.four;
  for (const [k, row] of rows) {
    row.classList.toggle("current", k === current);
    row.classList.toggle("picked", !!counts.get(k));
  }
  for (const b of $("presets").children)
    b.classList.toggle("on", active === b.textContent);
  const sub = $("subject").value,
    isBox = sub === "case",
    plate = view === "plate";
  const wanted = sub === "one" ? [current] : ids;
  pages = layout(o, wanted, sub);
  const old =
    pendingPage ??
    ($("plate").dataset.kind === sub ? $("plate").selectedIndex : 0);
  pendingPage = null;
  $("plate").dataset.kind = sub;
  $("plate").replaceChildren();
  pages.forEach((p, i) =>
    $("plate").add(option("Plate " + (i + 1) + " / " + pages.length, i)),
  );
  if (pages.length)
    $("plate").selectedIndex = Math.min(Math.max(0, old), pages.length - 1);
  const ix = $("plate").selectedIndex,
    format = $("format").value;
  $("plateNav").hidden = !plate;
  $("viewplate").parentElement.hidden = plate;
  if (plate) {
    const menu = $("sheet");
    menu.replaceChildren();
    for (const kind of ["tokens", "case", ...(sub === "one" ? ["one"] : [])]) {
      const stack = kind === sub ? pages : layout(o, ids, kind);
      stack.forEach((items, i) => {
        const name =
          kind === "case"
            ? [
                ...new Set(
                  items.map((item) =>
                    item.label.startsWith("Lock") ? "Keys" : item.label,
                  ),
                ),
              ].join(" + ")
            : kind === "one"
              ? current
              : items.length + " counters";
        menu.add(
          option(
            (kind === "one" ? "Selected only" : "Plate " + (menu.length + 1)) +
              " · " +
              name,
            kind + ":" + i,
          ),
        );
      });
    }
    menu.value = sub + ":" + ix;
    $("prevSheet").disabled = menu.selectedIndex <= 0;
    $("nextSheet").disabled = menu.selectedIndex >= menu.length - 1;
  }
  const box = view === "case";
  o.inks = isBox
    ? !o.keys || o.casepaint === o.keypaint
      ? [o.casepaint]
      : [o.casepaint, o.keypaint]
    : o.colors;
  if (isBox && o.inks.length === 2)
    for (const p of pages)
      for (const a of p) if (a.label.startsWith("Lock")) a.parts[0][2] = 1;
  $("boxtools").hidden = !box;
  $("magtools").hidden = view !== "token" || !o.mag;
  $("heading").textContent = box
    ? o.cover
      ? "Travel case"
      : o.shell === "apothecary"
        ? "Apothecary stand"
        : "Table tray"
    : plate
      ? "Print plate"
      : current;
  $("size").textContent = box
    ? dimensions
    : plate
      ? o.w + " × " + o.d + " mm"
      : "29.84 × 17.59 × " + pretty(thickness(o)) + " mm";
  $("caption").textContent = box
    ? Math.min(count, capacity) +
      " of " +
      count +
      " counters fit · " +
      2 * o.n +
      (o.keys
        ? " stacks · friction keys"
        : o.cover
          ? " stacks · lift-off lid"
          : " stacks · open tray")
    : plate
      ? "Exact model positions · reserve room for any purge tower in your slicer."
      : view === "token"
        ? "Drag to orbit · scroll to zoom · red N, blue S"
        : "Three copies of the selected counter";
  $("total").textContent = isBox
    ? o.cover
      ? o.keys
        ? "4 printed parts"
        : "2 printed parts"
      : "1 printed tray"
    : wanted.length + " counters";
  [...$("tabs").children].forEach((el, i) =>
    el.classList.toggle("on", views[i] === view),
  );
  $("download").textContent =
    "Download " +
    format +
    (plate && sub !== "one" && pages.length
      ? " · plate " + ($("sheet").selectedIndex + 1)
      : pages.length > 1
        ? " · plate " + (ix + 1)
        : "");
  $("download").disabled = !pages.length;
  $("share").hidden =
    !navigator.share ||
    !navigator.canShare?.({
      files: [
        new File(["test"], "counter." + format.toLowerCase(), {
          type: "application/octet-stream",
        }),
      ],
    }) ||
    !pages.length;
  const small = [...new Set(wanted)].filter(
    (k) => (token(k, o).at(-1)[1].minHeight * o.scale) / 100 < o.nozzle * 5,
  );
  $("warn").textContent = !pages.length
    ? wanted.length || isBox
      ? "Too large for this bed. Reduce columns or margin, or change printer."
      : "Add a counter first."
    : !isBox && small.length
      ? "Check small strokes in the slicer for " +
        small.slice(0, 3).join(", ") +
        "."
      : o.layer > o.nozzle * 0.8
        ? "Check layer height against nozzle size."
        : "";
  const schedule = pages[ix] ? stops(pages[ix], o.layer) : [];
  const encoded =
    o.printer === "Creality Hi" && o.nozzle === 0.4 && format === "3MF";
  const number = schedule.reduce((sum, s) => sum + s.count, 0);
  $("details").textContent =
    (number
      ? number +
        " magnets on this plate. " +
        (encoded
          ? "Hi pauses encoded. Verify in Preview."
          : "Add pauses manually before sealing.")
      : "No magnet pause on this plate.") +
    (isBox
      ? ""
      : o.four
        ? " Four colors on one plate."
        : " Change to the detail filament after 3.40 mm.");
  for (const s of schedule) {
    const row = document.createElement("span");
    row.textContent =
      s.where +
      " · " +
      s.count +
      " discs" +
      (s.orientation ? " · " + s.orientation : "") +
      " · before layer " +
      s.before +
      " (Z " +
      s.z.toFixed(2) +
      " mm)";
    $("details").append(row);
  }
  viewer?.show(current, o, view, ids, pages[ix]);
}
function asset(page, kind, opt, format) {
  const colors =
    kind === "case"
      ? !opt.keys || opt.casepaint === opt.keypaint
        ? [opt.casepaint]
        : [opt.casepaint, opt.keypaint]
      : opt.colors;
  if (kind === "case" && colors.length === 2)
    for (const a of page) if (a.label.startsWith("Lock")) a.parts[0][2] = 1;
  return format === "3MF"
    ? file(page, { ...opt, colors })
    : format === "STL"
      ? stl(page)
      : obj(page);
}
function save(bytes, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([bytes], { type: "application/octet-stream" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function single() {
  const i = $("plate").selectedIndex,
    fmt = $("format").value,
    sub = $("subject").value;
  return [
    asset(pages[i], sub, o, fmt),
    "counter-forge-" + sub + "-" + (i + 1) + "." + fmt.toLowerCase(),
  ];
}
$("download").onclick = () => save(...single());
$("share").onclick = async () => {
  const [data, name] = single();
  try {
    await navigator.share({
      files: [new File([data], name, { type: "application/octet-stream" })],
    });
  } catch (e) {
    if (e.name !== "AbortError")
      $("warn").textContent = "Sharing unavailable. Download the file instead.";
  }
};
const settings = () => JSON.stringify(design(), null, 2);
$("save").onclick = () => save(settings(), "counter-forge.json");
$("reset").onclick = () => {
  for (const k in initial) $(k).value = initial[k];
  custom = [];
  levels = [4];
  $("spread").value = 0;
  view = "token";
  $("subject").value = "tokens";
  $("axis").value = "off";
  $("baseDiscs").checked = $("wallDiscs").checked = true;
  $("explode").value = 0;
  $("visible").checked = true;
  $("format").selectedIndex = 0;
  load("Starter");
};
$("read").onchange = async (e) => {
  const input = e.target;
  try {
    const f = input.files[0];
    if (!f || f.size > 300000) throw Error();
    const a = JSON.parse(await f.text());
    a.levels ??= [];
    if (
      !Array.isArray(a.levels) ||
      !a.levels.every((k) => Number.isInteger(k) && k >= 1 && k <= 10)
    )
      throw Error();
    a.settings.wall ??= "0.9";
    a.settings.basePattern ??= "3";
    if (!/^(?:[1-9]|1[0-5])$/.test(a.settings.basePattern)) throw Error();
    a.settings.alignment ??= "off";
    if (!["off", "on"].includes(a.settings.alignment)) throw Error();
    a.settings.shell ??= "travel";
    const retired = a.settings.shell === "wyrm";
    if (retired) a.settings.shell = "apothecary";
    const valid = (k) =>
      typeof k === "string" &&
      k.trim() &&
      k.length <= 24 &&
      !unsupported(k).length;
    if (
      a.schema !== 1 ||
      !a.custom.every(valid) ||
      !valid(a.current) ||
      !a.counts.every(
        ([k, v]) => valid(k) && Number.isInteger(v) && v >= 0 && v <= 99,
      ) ||
      a.counts.length > 200 ||
      a.custom.length > 200
    )
      throw Error();
    for (const k of fields) {
      const el = $(k).cloneNode(true);
      el.value = a.settings[k];
      if (
        el.value !== a.settings[k] ||
        !el.checkValidity() ||
        (!el.value && k !== "mag")
      )
        throw Error();
    }
    for (const k of fields) $(k).value = a.settings[k];
    custom = [
      ...new Set([...a.custom, ...a.counts.map((t) => t[0]), a.current]),
    ].filter((k) => !labels.includes(k));
    levels = [...new Set(a.levels)].sort((a, b) => a - b);
    counts = new Map(a.counts);
    current = a.current;
    active = "";
    list();
    draw();
    $("status").textContent = retired
      ? "Settings loaded. The retired case was replaced with the Apothecary stand. Check bed fit before printing."
      : "Settings loaded.";
  } catch {
    $("status").textContent = "Choose a valid Counter Forge settings file.";
  }
  input.value = "";
};
$("bundle").onclick = async () => {
  const fmt = $("format").value;
  const data = { "counter-forge.json": strToU8(settings()) };
  const queue = ["tokens", "case"].map((k) => [k, layout(o, ids, k)]);
  if (!queue[1][1].length || (ids.length && !queue[0][1].length)) {
    $("status").textContent = "One or more parts will not fit this printer.";
    return;
  }
  $("bundle").disabled = true;
  $("status").textContent = "Preparing files…";
  const snapshot = o;
  for (const [k, plates] of queue)
    for (const [i, p] of plates.entries()) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      const a = asset(p, k, snapshot, fmt);
      data[k + "-" + (i + 1) + "." + fmt.toLowerCase()] =
        typeof a === "string" ? strToU8(a) : a;
    }
  save(zipSync(data, { level: fmt === "3MF" ? 0 : 5 }), "counter-forge.zip");
  $("bundle").disabled = false;
  $("status").textContent = "Set, case and settings exported.";
};
for (const k of fields) {
  $(k).required = $(k).type === "number";
  if ($(k).type === "color")
    $(k).oninput = () => {
      if (!o) return;
      const next = config();
      Object.assign(o, {
        colors: next.colors,
        casepaint: next.casepaint,
        keypaint: next.keypaint,
      });
      viewer?.paint(o);
    };
  $(k).onchange = () => {
    if (k === "printer") printer();
    if (machine.includes(k)) $("printer").value = "Custom";
    draw();
  };
}
for (const id of [
  "format",
  "plate",
  "subject",
  "visible",
  "baseDiscs",
  "wallDiscs",
  "discs",
])
  $(id).onchange = () => {
    if (id === "subject" && view !== "plate")
      view = $("subject").value === "case" ? "case" : "token";
    draw();
  };
$("inspectChain").onclick = $("sectionView").onclick = () => {
  $("axis").value = "z";
  $("slide").value = 47;
  $("discs").checked = true;
  switchTo("chain");
  viewer?.topView();
};
$("external").onclick = () => {
  $("axis").value = "off";
  draw();
  $("reset3").click();
};
$("spread").oninput = () => viewer?.explodeCase();
$("assemble").onclick = () => {
  $("spread").value = 0;
  $("axis").value = "off";
  viewer?.assemble();
};
function inspectBase() {
  $("spread").value = 0;
  $("baseDiscs").checked = true;
  switchTo("case");
  $("axis").value = "z";
  viewer?.inspectLevel({ bottom: 0.6 });
}
$("inspectFloor").onclick = $("inspectBase3").onclick = inspectBase;
for (const b of document.querySelectorAll("[data-bit],[data-mask]"))
  b.onclick = () => {
    const next = b.dataset.bit
      ? +$("basePattern").value ^ +b.dataset.bit
      : +b.dataset.mask;
    if (!next) {
      $("alignment").value = "off";
      $("basePattern").value = "3";
      $("axis").value = "off";
      switchTo("case");
      return;
    }
    $("basePattern").value = String(next);
    inspectBase();
  };
$("cutWall").onclick = () => {
  $("spread").value = 0;
  $("wallDiscs").checked = true;
  $("axis").value = "z";
  draw();
  viewer?.inspectLevel(
    pack(o).rows.find((r) => r.level === +$("levelView").value),
  );
};
$("explode").oninput = draw;
$("slide").oninput = () => viewer?.cut();
$("axis").onchange = () => {
  $("slide").value = $("axis").value === "x" ? 22 : 48;
  if (view === "case") draw();
  else viewer?.cut();
};
[...$("tabs").children].forEach(
  (el, i) =>
    (el.onclick = () => {
      if (views[i] === "plate") {
        $("subject").value = ids.length ? "tokens" : "case";
        $("plate").selectedIndex = 0;
      }
      switchTo(views[i]);
    }),
);
$("sheet").onchange = () => {
  const [kind, index] = $("sheet").value.split(":");
  $("subject").value = kind;
  pendingPage = Number(index);
  draw();
};
for (const [id, d] of [
  ["prevSheet", -1],
  ["nextSheet", 1],
])
  $(id).onclick = () => {
    $("sheet").selectedIndex += d;
    $("sheet").onchange();
  };

$("see").onclick = $("inspect").onclick = () => switchTo("case");
$("viewplate").onclick = () => switchTo("plate");
$("info").onclick = () => $("guide").showModal();
$("close").onclick = () => $("guide").close();
$("expand").onclick = () => {
  $("expand").textContent = $("viewer").classList.toggle("big")
    ? "Shrink"
    : "Expand ↗";
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("viewer").classList.contains("big"))
    $("expand").click();
});
load("Starter");
import("./view.js")
  .then((v) => {
    viewer = v;
    draw();
  })
  .catch((e) => {
    console.error(e);
    $("three").hidden = true;
    $("fallback").hidden = false;
  });
