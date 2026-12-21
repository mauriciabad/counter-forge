import { zipSync, strToU8 } from "fflate";

const escapeXML = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function stops(items, layer) {
  const grouped = new Map();
  function add(roof, count, where, orientation = "") {
    const before = Math.round(roof / layer) + 1;
    const stop = grouped.get(before) || {
      before,
      z: +(before * layer).toFixed(4),
      count: 0,
      where,
      orientation,
    };
    stop.count += count;
    grouped.set(before, stop);
  }
  for (const item of items)
    for (const [k, m] of item.parts) {
      if (m.centers) {
        const north = m.poles?.filter((p) => p === "N").length || 0;
        const south = m.centers.length - north;
        const hint = [
          north ? north + " front N up" : "",
          south ? south + " rear S up" : "",
        ]
          .filter(Boolean)
          .join(", ");
        add(
          2.8,
          m.centers.length,
          k === "Body" ? "Counters" : "Base",
          m.poles ? hint : "",
        );
      }
      for (const row of m.rows || [])
        add(row.roof, row.centers.length, "Wall " + row.level, "S up");
    }
  return [...grouped.values()].sort((a, b) => a.before - b.before);
}
export function insertion(items, layer) {
  return stops(items, layer)[0];
}
export function file(items, opt) {
  const colors = opt.colors;
  const hi = opt.printer === "Creality Hi" && opt.nozzle === 0.4;
  let serial = 1,
    resources =
      '<basematerials id="1">' +
      colors
        .map(
          (c, i) =>
            '<base name="PLA ' + (i + 1) + '" displaycolor="' + c + '"/>',
        )
        .join("") +
      "</basematerials>",
    build = "",
    settings = "",
    instances = "";
  const meta = (k, v) => '<metadata key="' + k + '" value="' + v + '"/>';

  for (const [idx, item] of items.entries()) {
    const { x, y } = item,
      name = escapeXML(item.label) + " " + (idx + 1);
    let comps = "",
      config = "";
    for (const [key, m, c] of item.parts) {
      const rid = ++serial,
        desc = escapeXML(key);
      resources +=
        '<object id="' +
        rid +
        '" type="model" name="' +
        desc +
        '" pid="1" pindex="' +
        c +
        '"><mesh><vertices>' +
        m.v
          .map(
            ([x, y, z]) =>
              '<vertex x="' +
              x.toFixed(5) +
              '" y="' +
              y.toFixed(5) +
              '" z="' +
              z.toFixed(5) +
              '"/>',
          )
          .join("") +
        "</vertices><triangles>" +
        m.f
          .map(
            ([a, b, d]) =>
              '<triangle v1="' + a + '" v2="' + b + '" v3="' + d + '"/>',
          )
          .join("") +
        "</triangles></mesh></object>";
      comps += '<component objectid="' + rid + '"/>';
      config +=
        '<part id="' +
        rid +
        '" subtype="normal_part">' +
        meta("name", desc) +
        meta("extruder", c + 1) +
        "</part>";
    }
    const oid = ++serial;
    resources +=
      '<object id="' +
      oid +
      '" type="model" name="' +
      name +
      '"><components>' +
      comps +
      "</components></object>";
    settings +=
      '<object id="' +
      oid +
      '">' +
      meta("name", name) +
      meta("extruder", 1) +
      config +
      "</object>";
    build +=
      '<item objectid="' +
      oid +
      '" transform="1 0 0 0 1 0 0 0 1 ' +
      x +
      " " +
      y +
      ' 0"/>';
    instances +=
      "<model_instance>" +
      meta("object_id", oid) +
      meta("instance_id", 0) +
      meta("identify_id", idx + 1) +
      "</model_instance>";
  }
  const xml = '<?xml version="1.0" encoding="UTF-8"?>';
  const files = {
    "[Content_Types].xml":
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/octet-stream"/></Types>',
    "_rels/.rels":
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    "3D/3dmodel.model":
      '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">' +
      (hi ? "Creality_Print V7.3.3 - Counter Forge" : "Counter Forge") +
      '</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Designer">Counter Forge</metadata><metadata name="Title">Counter Forge</metadata><resources>' +
      resources +
      "</resources><build>" +
      build +
      "</build></model>",
    "Metadata/model_settings.config":
      "<config>" +
      settings +
      "<plate>" +
      meta("plater_id", 1) +
      meta("plater_name", "Counters") +
      instances +
      "</plate></config>",

    "Metadata/project_settings.config": JSON.stringify({
      ...(hi
        ? {
            printer_settings_id: "Creality Hi 0.4 nozzle",
            printer_model: "Creality Hi",
            printer_variant: "0.4",
            filament_settings_id: colors.map(
              () => "Generic PLA @Creality Hi 0.4 nozzle",
            ),
          }
        : {}),
      nozzle_diameter: [String(opt.nozzle)],
      printable_area: ["0x0", opt.w + "x0", opt.w + "x" + opt.d, "0x" + opt.d],
      printable_height: String(opt.z),
      print_sequence: "by layer",
      filament_colour: colors,
      filament_type: colors.map(() => "PLA"),
      layer_height: String(opt.layer),
      initial_layer_print_height: String(opt.layer),
      enable_support: "0",
      wall_generator: "arachne",
    }),
  };
  if (hi)
    files["Metadata/creality.config"] =
      "<config>" +
      meta("Application", "Creality_Print") +
      meta("AppVersion", "7.3.3.6461") +
      meta("FileVersion", "1.0") +
      meta("Designer", "Counter Forge") +
      "</config>";
  const schedule = stops(items, opt.layer);
  if (hi && schedule.length)
    files["Metadata/custom_gcode_per_layer.xml"] =
      '<custom_gcodes_per_layer><plate><plate_info id="1"/>' +
      schedule
        .map(
          (stop) =>
            '<layer top_z="' +
            stop.z.toFixed(3) +
            '" type="1" extruder="1" color="" extra="' +
            stop.where +
            " insert " +
            stop.count +
            " magnets below rim" +
            (stop.orientation ? " - " + stop.orientation : "") +
            '" gcode="PAUSE"/>',
        )
        .join("") +
      '<mode value="MultiExtruder"/></plate></custom_gcodes_per_layer>';
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([k, v]) => [
        k,
        strToU8((v.startsWith("<") ? xml : "") + v),
      ]),
    ),
  );
}
export function stl(items) {
  const len = items.reduce(
    (n, a) => n + a.parts.reduce((n, [, m]) => n + m.f.length, 0),
    0,
  );
  const out = new Uint8Array(84 + 50 * len),
    data = new DataView(out.buffer);
  data.setUint32(80, len, true);
  let i = 84;
  for (const { x, y, parts } of items)
    for (const [, m] of parts)
      for (const face of m.f) {
        const [a, b, c] = face.map((j) => m.v[j]);
        const u = b.map((v, i) => v - a[i]),
          v = c.map((x, i) => x - a[i]);
        const n = u.map(
          (_, j) =>
            u[(j + 1) % 3] * v[(j + 2) % 3] - v[(j + 1) % 3] * u[(j + 2) % 3],
        );
        const l = Math.hypot(...n);
        for (const x of n) {
          data.setFloat32(i, x / l, true);
          i += 4;
        }
        for (const [p, q, r] of [a, b, c])
          for (const w of [x + p, y + q, r]) {
            data.setFloat32(i, w, true);
            i += 4;
          }
        i += 2;
      }
  return out;
}
export function obj(items) {
  let s = "# Counter Forge | millimeters\n",
    i = 1;
  for (const [j, { x, y, parts }] of items.entries())
    for (const [name, m] of parts) {
      s += "o " + name + "_" + (j + 1) + "\n";
      for (const [a, b, c] of m.v)
        s +=
          "v " +
          (a + x).toFixed(5) +
          " " +
          (b + y).toFixed(5) +
          " " +
          c.toFixed(5) +
          "\n";
      for (const [a, b, c] of m.f)
        s += "f " + (i + a) + " " + (i + b) + " " + (i + c) + "\n";
      i += m.v.length;
    }
  return s;
}
