import head from "./dragon.json" with { type: "json" };
import { wallSlices } from "./slices.js";
import { pitch } from "./pockets.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { token, pack, thickness } from "./design.js";
const $ = (id) => document.getElementById(id);
const canvas = $("three"),
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    stencil: true,
  });
renderer.localClippingEnabled = true;
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new T.Scene(),
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
cam.up.set(0, 0, 1);
const ctl = new OrbitControls(cam, canvas);
ctl.enablePan = false;
ctl.minZoom = 0.42;
ctl.maxZoom = 7;
scene.add(new T.HemisphereLight(0xfffcf4, 0xc0e2fa, 1.42));
const sun = new T.DirectionalLight(0xfffbeb, 2.1);
sun.position.set(-5, -6, 9);
scene.add(sun);
const rim = new T.DirectionalLight(0xd0eeff, 1.2);
rim.position.set(1, 6, 2);
scene.add(rim);
const plane = new T.Plane(),
  cache = new WeakMap(),
  objects = [],
  caps = [],
  stencil = [];
function shape(k) {
  if (!cache.has(k)) {
    const geom = new T.BufferGeometry();
    geom.setAttribute("position", new T.Float32BufferAttribute(k.v.flat(), 3));
    geom.setIndex(k.f.flat());
    geom.computeVertexNormals();
    cache.set(k, geom);
  }
  return cache.get(k);
}
function add(
  k,
  color,
  x = 0,
  y = 0,
  z = 0,
  turn = 0,
  flip = false,
  paintKey = null,
) {
  const geom = k.isBufferGeometry ? k : shape(k);
  const m = new T.Mesh(
    geom,
    new T.MeshStandardMaterial({
      color,
      flatShading: true,
      roughness: 0.72,
      clippingPlanes: [plane],
    }),
  );
  m.position.set(x, y, z);
  m.rotation.set(flip ? Math.PI : 0, 0, turn);
  scene.add(m);
  m.userData.paintKey = paintKey;
  objects.push(m);
  const edges = new T.LineSegments(
    new T.EdgesGeometry(geom, 26),
    new T.LineBasicMaterial({
      color: 0x102124,
      transparent: true,
      opacity: 0.19,
      clippingPlanes: [plane],
    }),
  );
  m.add(edges);
}
const square = new T.PlaneGeometry(2500, 2500);
// Paint in place on continuous picker input, preserving camera, clip and explosion.
export function paint(o) {
  for (const [i, m] of objects.entries()) {
    const key = m.userData.paintKey;
    if (key == null) continue;
    m.material.color.set(typeof key === "number" ? o.colors[key] : o[key]);
    if (caps[i] && !m.userData.tint)
      caps[i].material.color
        .copy(m.material.color)
        .lerp(new T.Color(0xffae4e), 0.44);
  }
  render();
}
function makeCuts() {
  if (caps.length) return;
  objects.forEach((m, i) => {
    for (const side of [T.BackSide, T.FrontSide]) {
      const op =
        side === T.BackSide
          ? T.IncrementWrapStencilOp
          : T.DecrementWrapStencilOp;
      const mat = new T.MeshBasicMaterial({
        side,
        depthWrite: false,
        depthTest: false,
        colorWrite: false,
        clippingPlanes: [plane],
        stencilWrite: true,
        stencilFunc: T.AlwaysStencilFunc,
        stencilFail: op,
        stencilZFail: op,
        stencilZPass: op,
      });
      const item = new T.Mesh(m.geometry, mat);
      item.renderOrder = i * 3 + 1;
      m.add(item);
      stencil.push(item);
    }
    const cap = new T.Mesh(
      square,
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        color:
          m.userData.tint ??
          (m.geometry.type === "CylinderGeometry"
            ? m.material.color
            : m.material.color.clone().lerp(new T.Color(0xffae4e), 0.44)),
        stencilWrite: true,
        stencilFunc: T.NotEqualStencilFunc,
        stencilRef: 0,
        stencilFail: T.ReplaceStencilOp,
        stencilZFail: T.ReplaceStencilOp,
        stencilZPass: T.ReplaceStencilOp,
      }),
    );
    cap.renderOrder = i * 3 + 2;
    cap.onAfterRender = (r) => r.clearStencil();
    scene.add(cap);
    caps.push(cap);
  });
}
function clear() {
  for (const m of [...objects, ...caps]) {
    scene.remove(m);
    m.material.dispose();
    for (const c of m.children) {
      if (c.isLineSegments || c.userData.cutFace) c.geometry.dispose();
      c.material.dispose();
    }
    if (m.userData.transient || m.geometry.type !== "BufferGeometry")
      m.geometry.dispose();
  }
  objects.length = caps.length = stencil.length = 0;
}
let showWyrm = false;
let span = 45,
  high = 24,
  bounds,
  last = "",
  position;
function render() {
  if (canvas.clientWidth) renderer.render(scene, cam);
}
function resize() {
  if (!canvas.clientWidth) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    hh = Math.max(high, (span * h) / w) / 2;
  renderer.setSize(w, h, false);
  cam.top = hh;
  cam.bottom = -hh;
  cam.right = (hh * w) / h;
  cam.left = -cam.right;
  cam.updateProjectionMatrix();
  render();
}
new ResizeObserver(resize).observe(canvas);
ctl.addEventListener("change", render);
export function cut() {
  const axis = $("axis").value,
    enabled = axis !== "off";
  if (enabled) makeCuts();
  $("slide").hidden = !enabled;
  $("distance").hidden = !enabled;
  const n = new T.Vector3(0, 0, -1);
  if (axis === "x") n.set(-1, 0, 0);
  if (axis === "y") n.set(0, 1, 0);
  const k = enabled ? axis : "z",
    d = (bounds.max[k] - bounds.min[k]) * (+$("slide").value / 100);
  const v = bounds.min[k] + d;
  plane.set(n, enabled ? -v * n[k] + 0.0001 : 2000);
  $("distance").textContent = d.toFixed(1) + " mm";
  for (const [i, c] of caps.entries()) {
    c.visible = enabled && objects[i].visible;
    plane.coplanarPoint(c.position);
    c.lookAt(c.position.clone().add(n));
  }
  for (const c of stencil) c.visible = enabled;
  render();
}
function home() {
  ctl.target.copy(position);
  cam.position
    .copy(position)
    .add(
      last === "plate"
        ? new T.Vector3(0, -0.01, 500)
        : last === "case"
          ? showWyrm
            ? new T.Vector3(210, -340, 201)
            : new T.Vector3(63, -340, 238)
          : new T.Vector3(75, -215, 252),
    );
  cam.zoom = 1;
  ctl.update();
  resize();
}
export function topView() {
  ctl.target.copy(position);
  cam.position.copy(position).add(new T.Vector3(0, -0.001, 500));
  cam.zoom = 1;
  ctl.update();
  resize();
}
$("reset3").onclick = home;
let moving = [],
  open = 1,
  loaded = 1,
  targetOpen = 1,
  targetLoad = 1,
  animating = false;
function buttonText() {
  $("open").textContent = targetOpen ? "Close lid" : "Open lid";
  $("load").textContent = targetLoad ? "Unload tokens" : "Load tokens";
}
const easing = (x) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};
// Each selected roof opens its own gap. Magnets rise halfway between
// the pocket and the sealing face, without drifting sideways.
const wallGap = 38;
let wallCount = 0;
function explodedHeight(t) {
  return baseHigh + (135 + wallCount * wallGap) * t;
}
let baseSpan = 0,
  baseHigh = 0;
export function explodeCase() {
  if (last !== "case") return;
  const t = +$("spread").value / 100;
  if (t) {
    if (
      $("axis").value !== "off" ||
      Math.abs(cam.position.clone().sub(position).normalize().z) > 0.97
    )
      home();
    $("axis").value = "off";
    cut();
  }
  span = baseSpan + 38 * t;
  high = explodedHeight(t);
  apply();
  resize();
}
export function assemble() {
  open = targetOpen = 0;
  loaded = targetLoad = 1;
  buttonText();
  explodeCase();
  cut();
  home();
}
export function inspectLevel(row) {
  if (!row) return;
  open = targetOpen = 1;
  buttonText();
  $("slide").value =
    ((row.bottom + 1.6 - bounds.min.z) / (bounds.max.z - bounds.min.z)) * 100;
  apply();
  cut();
  topView();
}
function apply() {
  const t = last === "case" ? +$("spread").value / 100 : 0;
  $("open").disabled = !!t;
  $("load").disabled = !!t;
  const travel = t * wallGap,
    shift = (wallCount * travel) / 2;
  for (const { m, kind, x, y, z, layer } of moving) {
    const lift = easing((open - 0.32) / 0.68);
    m.position.set(x, y, z);
    m.visible = true;
    if (kind === "whole") {
      m.visible = t === 0;
    } else if (kind === "head") {
      m.visible = t > 0;
      m.position.x += layer * t * 14;
    } else if (kind === "slice") {
      m.visible = t > 0;
      m.position.z += layer * travel - shift;
    } else if (kind === "base") {
      m.position.z -= t * 48 + shift;
    } else if (kind === "floor") {
      m.position.z -= t * 24 + shift;
    } else if (kind === "wall") {
      m.position.z += (layer + 0.5) * travel - shift;
    } else if (t && (kind === "lid" || kind === "pin")) {
      if (kind === "lid") {
        m.visible = false;
      } else {
        m.position.y -= t * 59;
        m.position.z += t * 13 - shift;
      }
    } else if (kind === "lid" || kind === "pin") {
      m.visible = open < 0.999;
      m.position.z += lift * high * 1.6;
      if (kind === "pin") {
        m.position.y -= easing(open / 0.32) * 70;
        m.visible = open < 0.32;
      }
    } else {
      m.position.y +=
        (kind === "near" ? -1 : 1) *
        (t * 54 + easing(1 - loaded) * (high + 60));
      m.position.z += (kind === "near" ? -1 : 1) * (t * 48 + shift);
      m.visible = loaded > 0.001;
    }
  }
  if (caps.length)
    objects.forEach(
      (m, i) => (caps[i].visible = m.visible && $("axis").value !== "off"),
    );
  render();
}
function run() {
  buttonText();
  if (animating) return;
  animating = true;
  let now = performance.now();
  function loop(t) {
    const step = Math.min(0.09, Math.max(0, (t - now) / 750));
    now = t;
    const next = (x, end) =>
      x + Math.sign(end - x) * Math.min(step, Math.abs(x - end));
    if (open < 1 && loaded !== targetLoad) open = next(open, 1);
    else if (loaded !== targetLoad) loaded = next(loaded, targetLoad);
    else open = next(open, targetOpen);
    apply();
    if (open !== targetOpen || loaded !== targetLoad)
      requestAnimationFrame(loop);
    else animating = false;
  }
  requestAnimationFrame(loop);
}
$("open").onclick = () => {
  targetOpen = 1 - targetOpen;
  run();
};
$("load").onclick = () => {
  targetOpen = 1;
  targetLoad = 1 - targetLoad;
  if (targetLoad && !$("visible").checked) $("visible").click();
  run();
};
function remember(i, kind, layer = 0) {
  for (const m of objects.slice(i))
    moving.push({
      m,
      kind,
      layer,
      x: m.position.x,
      y: m.position.y,
      z: m.position.z,
    });
}
export function show(id, o, view, ids, page) {
  clear();
  moving = [];
  showWyrm = o.shell === "wyrm";
  const box = view === "case",
    plate = view === "plate",
    h = thickness(o);
  function piece(key, x, y, z, turn = 0) {
    const gap = view === "token" ? +$("explode").value : 0;
    for (const [k, m, c] of token(key, o)) {
      add(
        m,
        o.colors[c],
        x,
        y,
        z + (c ? gap * 1.1 : k === "Seal" ? gap * 0.92 : 0),
        turn,
        false,
        c,
      );
      if (view === "chain" && k === "Body")
        objects.at(-1).userData.tint = y === pitch ? 0xc2b696 : 0xe9dfbd;
      if (m.centers && o.mag && (!box || $("axis").value !== "off")) {
        for (const [i, [a, b]] of m.centers.entries()) {
          if ($("discs").checked || view !== "token")
            for (let side = 0; side < 2; side++) {
              const geom = new T.CylinderGeometry(
                +o.mag[0] / 2,
                +o.mag[0] / 2,
                1,
                40,
              ).rotateX(Math.PI / 2);
              add(
                geom,
                (i + side) % 2 === 0 ? 0xed5848 : 0x3588ff,
                x + (turn ? -a : a),
                y + (turn ? -b : b),
                z + 1.1 + side + gap * 0.5,
              );
            }
        }
      }
    }
  }
  if (box) {
    const { tray, lid, key, width, depth, base, lift, rows, keys } = pack(o);
    wallCount = rows.length;
    if (base) {
      add(base, o.casepaint, 0, 0, 0, 0, false, "casepaint");
      remember(objects.length - 1, "base");
      if ($("baseDiscs").checked)
        for (const [i, [x, y]] of base.centers.entries())
          for (const side of [0, 1]) {
            const r = +o.mag[0] / 2;
            add(
              new T.CylinderGeometry(r, r, 1, 40).rotateX(Math.PI / 2),
              Boolean(side) === (base.poles[i] === "N") ? 0xed5848 : 0x3588ff,
              x,
              y,
              1.1 + side,
            );
            remember(objects.length - 1, "floor");
          }
    }
    add(tray, o.casepaint, 0, 0, 0, 0, false, "casepaint");
    if (rows.length) {
      remember(objects.length - 1, "whole");
      // Explode the two solid ornaments away from the core so slicing
      // the magnet levels never cuts across eyes, fangs or horns.
      const core = showWyrm ? pack({ ...o, shell: "open" }) : { tray, width };
      if (showWyrm)
        for (const side of [-1, 1]) {
          add(
            head,
            o.casepaint,
            side < 0 ? 0 : core.width,
            22,
            0,
            side < 0 ? Math.PI : 0,
            false,
            "casepaint",
          );
          remember(objects.length - 1, "head", side);
        }
      wallSlices(core.tray, rows).forEach((part, i) => {
        add(part, o.casepaint, 0, 0, 0, 0, false, "casepaint");
        const section = objects.at(-1);
        section.userData.transient = true;
        if (rows[i]) {
          // Highlight only the newly exposed top surface, leaving the bores open.
          const top = part.f.filter((f) =>
            f.every((id) => part.v[id][2] === rows[i].roof),
          );
          const geometry = new T.BufferGeometry();
          geometry.setAttribute(
            "position",
            new T.Float32BufferAttribute(
              top.flatMap((f) => f.flatMap((id) => part.v[id])),
              3,
            ),
          );
          const face = new T.Mesh(
            geometry,
            new T.MeshBasicMaterial({
              color: 0xe9c588,
              clippingPlanes: [plane],
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
            }),
          );
          face.userData.cutFace = true;
          section.add(face);
        }
        remember(objects.length - 1, "slice", i);
      });
    }
    if ($("wallDiscs").checked)
      for (const [layer, { centers, bottom }] of rows.entries())
        for (const [x, y] of centers)
          for (const side of [0, 1]) {
            const r = +o.mag[0] / 2;
            add(
              new T.CylinderGeometry(r, r, 1, 40).rotateX(Math.PI / 2),
              side ? 0x3588ff : 0xed5848,
              x,
              y,
              bottom + 0.5 + side,
            );
            remember(objects.length - 1, "wall", layer);
          }
    if (o.cover) {
      add(lid, o.casepaint, 0, 44, depth, 0, true, "casepaint");
      remember(objects.length - 1, "lid");
      if (keys)
        for (const x of [4.5, width - 4.5]) {
          add(key, o.keypaint, x, -6, 3.6 + lift, 0, false, "keypaint");
          remember(objects.length - 1, "pin");
        }
    } else {
      open = targetOpen = 1;
    }
    if ($("visible").checked) {
      ids.slice(0, o.n * 2 * o.h).forEach((label, i) => {
        const slot = i % (o.n * 2),
          x = 24.7 + 31.4 * (slot % o.n),
          far = slot >= o.n;
        const n = objects.length;
        piece(
          label,
          x + (far ? 14.92 : -14.92),
          far ? 43.6 : 0.4,
          2.4 + lift + h * Math.floor(i / (o.n * 2)),
          far ? Math.PI : 0,
        );
        remember(n, far ? "far" : "near");
      });
    }
    span = (width + 10) * 1.13 + 15;
    high = 56 + depth * 0.92;
    baseHigh = high;
    baseSpan = span;
    const t = +$("spread").value / 100;
    span += t * 38;
    high = explodedHeight(t);
  } else if (plate) {
    const bed = new T.BoxGeometry(o.w, o.d, 1);
    add(bed, 0x405253, o.w / 2, o.d / 2, -0.55);
    for (const { parts, x, y } of page || [])
      for (const [name, m, c] of parts) {
        const role =
          name === "Key"
            ? "keypaint"
            : ["Tray", "Lid", "Alignment pockets"].includes(name)
              ? "casepaint"
              : c;
        add(m, o.inks[c], x, y, 0, 0, false, role);
      }
    span = o.w * 1.08;
    high = o.d * 1.08;
  } else {
    for (let i = 0; i < (view === "token" ? 1 : 3); i++)
      piece(
        id,
        0,
        view === "chain" ? i * pitch : 0,
        view === "stack" ? i * h : 0,
      );
    span = view === "chain" ? 48 : 40;
    high =
      view === "stack"
        ? 33
        : view === "chain"
          ? 46
          : 25 + Number($("explode").value) * 1.15;
  }
  bounds = new T.Box3();
  for (const m of objects) bounds.expandByObject(m);
  position = bounds.getCenter(new T.Vector3());
  if (last !== view) {
    last = view;
    home();
  } else {
    cam.position.sub(ctl.target).add(position);
    ctl.target.copy(position);
    ctl.update();
    resize();
  }
  cut();
  apply();
  buttonText();
}
