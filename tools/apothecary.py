"""Generate the seven open potion stands in millimetres. Run with python tools/apothecary.py."""

import json
from itertools import product
from math import cos, exp, pi, sin
from pathlib import Path
from random import Random

import numpy as np
from manifold3d import CrossSection as CS
from manifold3d import Manifold as M
from manifold3d import Mesh64, OpType

PITCH = 34.4
FLOOR = 3.4
rng = Random(471)
parts = []
fittings = []
cuts = []


def timber(x0, x1, y0, y1, z0, z1, b=0.36):
    """Saw a board with hand-planed arrises."""
    pts = []
    for corner in product([0, 1], repeat=3):
        q = np.where(corner, [x1, y1, z1], [x0, y0, z0])
        delta = np.where(corner, -b, b)
        for axis in range(3):
            offset = delta.copy()
            offset[axis] = 0
            pts.append(q + offset)
    return M.hull_points(np.array(pts))


def poly(points):
    return CS([np.array(points)])


def vertical(section, y0, y1):
    return section.extrude(y1 - y0).rotate((90, 0, 0)).translate((0, y1, 0))


def pair(obj):
    return [obj, obj.rotate((0, 0, 180))]


def peg(x, y, z, w, h, d):
    # Sloped underside grows from the face instead of starting in mid-air.
    body = timber(x - w / 2, x + w / 2, y - d, y + 1.3, z, z + h, 0.38)
    ramp = poly(
        [
            (y - d - 1, z - 1),
            (y + 0.18, z - 1),
            (y + 0.18, z),
            (y - d - 1, z + d + 1.18),
        ]
    )
    clip = ramp.extrude(w + 2).transform(
        [[0, 0, 1, x - w / 2 - 1], [1, 0, 0, 0], [0, 1, 0, 0]]
    )
    return body - clip


def rivet(x, y, z, r=1.1):
    return (
        M.cylinder(1.46, r * 1.14, r * 0.49, 9)
        .rotate((90, 0, 0))
        .translate((x, y + 0.70, z))
    )


def score(points, width=0.35, depth=0.34):
    # Slightly taper both ends of a grain line.
    a = np.asarray(points)
    w = width * (0.12 + 0.88 * np.sin(np.linspace(0, pi, len(a))) ** 0.6)
    return vertical(
        poly(np.vstack((a - [0, 1] * w[:, None], (a + [0, 1] * w[:, None])[::-1]))),
        -0.6,
        depth,
    )


def grain(x0, x1, z0, z1, count):
    """Broken growth lines and occasional elliptical knots in a board face."""
    lines = []
    length = x1 - x0
    cx = rng.uniform(0.27, 0.73) * length + x0
    cz = (z0 + z1) / 2
    knot = length > 23 and z1 - z0 > 4.5
    if knot:
        oval = CS.circle(1, 20).scale((2.3, 1.08)) - CS.circle(1, 16).scale(
            (1.41, 0.48)
        )
        lines.append(vertical(oval.translate((cx, cz)), -0.62, 0.38))
    for k in range(count):
        z = z0 + (z1 - z0) * (k + 0.5) / count
        start = rng.uniform(0, 0.64) * length + x0
        stop = min(x1, start + rng.uniform(0.31, 0.77) * length)
        amp = rng.uniform(0.14, 0.34)
        pts = []
        for x in np.linspace(start, stop, 14):
            flow = amp * sin((x - start) * 0.35) + 0.09 * sin(x * 0.93)
            if knot:
                flow += (
                    np.sign(z - cz)
                    * 1.32
                    * exp(-(((x - cx) / 4.3) ** 2) - ((z - cz) / 2.4) ** 2)
                )
            pts.append([x, z + flow])
        lines.append(score(pts, rng.uniform(0.26, 0.41), rng.uniform(0.23, 0.30)))
    return lines


def boardcuts(lines, y):
    return [s.translate((0, y, 0)) for s in lines]


def plank_floor(xs, half):
    # Keep grooves off the 0.6 mm roofs above the embedded base magnets.
    parts.append(timber(-half - 1, half + 1, -24.3, 24.3, 0, FLOOR, 0.4))
    for x in xs:
        # A shallow thumb scallop leaves the edge of a sliding stack exposed.
        # The nearest magnet is still well behind the cut.
        cuts.extend(pair(M.cylinder(6, 8.6, 8.6, 64).translate((x, -25.1, -1))))
        for side in (-1, 1):
            fittings.extend(pair(rivet(x + side * 12.98, -24.3, 1.67, 0.96)))
        for y in [-12.5, 12.5]:
            channel = poly([(y - 0.64, 3.8), (y, 2.95), (y + 0.64, 3.8)]).extrude(31.62)
            cuts.append(
                channel.transform([[0, 0, 1, x - 15.81], [1, 0, 0, 0], [0, 1, 0, 0]])
            )
        for y in [-20.9, 20.9]:
            for s in grain(x - 12, x + 12, y - 0.65, y + 0.65, 2):
                cuts.append(s.rotate((-90, 0, 0)).translate((0, 0, FLOOR)))
    # Only cut visible strips between the cross boards.
    parts[0] = M.batch_boolean([parts[0], *cuts], OpType.Subtract)
    cuts.clear()


def spine(xs, half):
    # Match the slopes of the counter backs and preserve their normal offset.
    face = [(-half, -8.44)]
    for x in xs:
        face.extend([(x - 15.7, -8.44), (x, -2.726), (x + 15.7, -8.44)])
    face.append((half, -8.44))
    section = poly(face + [(-x, -y) for x, y in face])
    parts.append(section.extrude(24.4).translate((0, 0, 2.6)))
    # Shallow grooves define horizontal boards across the angled bearer.
    for x in xs:
        for side in (-1, 1):
            for z in [10.3, 22.2]:
                seam = timber(-7.74, 7.74, -0.8, 0.29, -0.39, 0.39, 0.18)
                seam = seam.rotate((0, 0, -side * 20)).translate(
                    (x + side * 7.85, -5.583, z)
                )
                cuts.extend(pair(seam))
            # Grain along the sloped faces. The extra 0.34 mm skin protects pockets at every level.
            for lo, hi in [(4.35, 9.05), (11.55, 15.05), (19.8, 21.7), (23, 26.15)]:
                for g in grain(-7.12, 7.12, lo, hi, 2 if hi - lo > 3 else 1):
                    line = g.rotate((0, 0, -side * 20)).translate(
                        (x + side * 7.85, -5.583, 0)
                    )
                    cuts.extend(pair(line))

    # A shallow arch, planed at each end. Its centre bears the maker's mark.
    def arch(x):
        return 29.7 + 9.7 * (1 + cos(pi * x / (half - 1))) / 2

    # Sweep a bevelled plank across the arch. The lower edge stays level.
    profile = poly(
        [
            (-2.32, -14),
            (2.32, -14),
            (2.32, -0.54),
            (1.78, 0),
            (-1.78, 0),
            (-2.32, -0.54),
        ]
    )
    blank = profile.extrude(2 * half, 26 * len(xs) + 1)
    cap = blank.warp(
        lambda p: (p[2] - half, p[0], 25.92 if p[1] < -10 else arch(p[2] - half) + p[1])
    )
    parts.append(cap)
    for side in (-1, 1):
        path = [(u, arch(u) - 1.44) for u in np.linspace(9, half - 4, 12 * len(xs))]
        if side < 0:
            path = [(-u, z) for u, z in path[::-1]]
        cuts.extend(pair(score(path, 0.37, 0.45).translate((0, -2.32, 0))))
        for a, b, h, d in [
            (6, 25, 28.82, 0.31),
            (19, 40, 27.94, 0.27),
            (20, 26, 30.23, 0.3),
        ]:
            if b > half - 3:
                continue
            path = [
                (u, h + 0.21 * sin(u * 0.59) + 0.14 * sin(u * 1.1))
                for u in np.linspace(a * side, b * side, 22)
            ]
            if side < 0:
                path.reverse()
            cuts.extend(pair(score(path, d, 0.34).translate((0, -2.32, 0))))
    # Winding tool marks in the narrow top edge follow the arch.
    for a, b, y in [
        (-46, -14, -0.67),
        (-27, -3, 0.58),
        (7, 40, 0.76),
        (16, 47, -0.54),
        (-9, 12, -0.25),
    ]:
        if max(abs(a), abs(b)) > half - 3:
            continue
        path = [
            (u, y + 0.19 * sin(u * 0.39) + 0.1 * sin(u * 0.9))
            for u in np.linspace(a, b, 30)
        ]
        line = score(path, 0.32, 0.34).rotate((-90, 0, 0))
        cuts.append(line.warp(lambda p: (p[0], p[1], arch(p[0]) + p[2])))
    moon = CS.circle(4.05, 56) - CS.circle(3.55, 48).translate((1.61, 0.91))
    cuts.extend(pair(vertical(moon.translate((0, 33.13)), -3.3, -1.45)))
    for x in [-17, -10, 10, 17]:
        if abs(x) + 2 > half - 3 or arch(x) < 34.0:
            continue
        z = 32.4 if abs(x) == 10 else 31.7
        r = 2.25 if abs(x) == 10 else 1.4
        star = poly(
            [
                (x + r * 0.82 * cos(i * pi / 4) * s, z + r * sin(i * pi / 4) * s)
                for i, s in enumerate([1, 0.39] * 4)
            ]
        )
        cuts.extend(pair(vertical(star, -3, -1.56)))
    for x in [-29, 29] if half > 40 else []:
        cuts.extend(pair(vertical(CS.circle(0.82, 14).translate((x, 30.18)), -3, -1.6)))


def dividers(xs):
    # Keep both long sides open. The only hardware at the mouth of each
    # channel sits on the end grain of the divider itself.
    for j in range(2):
        rot = (0, 0, 180 * j)
        for x in xs[:-1] + PITCH / 2:
            # A sloping partition with an exposed square tenon and iron pin.
            profile = poly(
                [
                    (-24.3, 1.6),
                    (-6.3, 1.6),
                    (-6.3, 19.5),
                    (-8.1, 19.5),
                    (-21.7, 12.5),
                    (-23.1, 11),
                    (-24.3, 10.8),
                ]
            )
            wall = profile.extrude(3.02).transform(
                [[0, 0, 1, x - 1.51], [1, 0, 0, 0], [0, 1, 0, 0]]
            )
            parts.append(wall.rotate(rot))
            fittings.append(peg(x, -24.3, 1.12, 3.02, 7.78, 0.93).rotate(rot))
            fittings.append(rivet(x, -25.23, 5.32, 1.07).rotate(rot))
            # Exposed plank grain on both sides.
            for side in (-1, 1):
                for line in grain(-21.8, -9, 4.5, 11, 3):
                    cuts.append(
                        line.transform(
                            [[0, -side, 0, x + side * 1.51], [1, 0, 0, 0], [0, 0, 1, 0]]
                        ).rotate(rot)
                    )


def ends(half):
    starts = [len(g) for g in (parts, fittings, cuts)]
    # Outer end panels. Build in local x,z and turn them across the stand.
    for j in range(2):
        rot = (0, 0, 90 + 180 * j)
        planks = [
            timber(-23, 23, -54.4, -50.0, 0, 11.4, 0.51),
            timber(-23, 23, -54.4, -50.0, 11.17, 20.05, 0.5),
        ]
        high = poly(
            [
                (-22, 19.65),
                (22, 19.65),
                (22, 21),
                (17, 22.1),
                (10, 24.1),
                (6.1, 27.3),
                (5, 29),
                (4.1, 29.8),
                (-4.1, 29.8),
                (-5, 29),
                (-6.1, 27.3),
                (-10, 24.1),
                (-17, 22.1),
                (-22, 21),
            ]
        )
        planks.append(vertical(high, -54.15, -50.0))
        for y in (-7.7, 7.7):
            fittings.append(peg(y, -54.4, 3.55, 2.94, 4.96, 1.25).rotate(rot))
        planks.append(peg(0, -54.15, 20.75, 4.02, 6.35, 1.65))
        for y in (-15, 15):
            for z in (5.8, 15.8):
                fittings.append(rivet(y, -54.4, z, 1.38).rotate(rot))
        parts.extend(s.rotate(rot) for s in planks)
        for a, b in [(1.2, 10.25), (12.3, 19.1)]:
            cuts.extend(
                s.rotate(rot) for s in boardcuts(grain(-18, 18, a, b, 6), -54.4)
            )
        for x in [-21.9, 21.9]:
            h = rng.uniform(23.2, 24.7)
            # Taper the same octagonal section, avoiding a lip at the post cap.
            rings = []
            for z, r, b in [
                (0, 3.845, 0.71),
                (h - 0.35, 3.845, 0.71),
                (h + 1.55, 1.72, 0.32),
            ]:
                for dx, dy in product([-1, 1], repeat=2):
                    for u, v in [(r - b, r), (r, r - b)]:
                        rings.append([x + dx * u, -53.965 + dy * v, z])
            parts.append(M.hull_points(np.array(rings)).rotate(rot))
            # Forged shoe, peened heads on both exposed faces.
            parts.append(
                timber(x - 4.36, x + 4.36, -58.34, -50.02, 0, 6.6, 0.47).rotate(rot)
            )
            fittings.append(rivet(x, -58.34, 3.5, 1.57).rotate(rot))
            side = np.sign(x)
            pin = (
                rivet(0, 0, 3.5, 1.56)
                .rotate((0, 0, 90 * side))
                .translate((x + 4.36 * side, -53.96, 0))
            )
            fittings.append(pin.rotate(rot))
            for a in grain(7.5, h - 0.8, -2.9, 2.9, 4):
                cuts.append(
                    a.transform([[0, 0, 1, x], [0, 1, 0, -57.81], [1, 0, 0, 0]]).rotate(
                        rot
                    )
                )
                cuts.append(
                    a.transform(
                        [
                            [0, -side, 0, x + side * 3.85],
                            [0, 0, 1, -53.965],
                            [1, 0, 0, 0],
                        ]
                    ).rotate(rot)
                )

    for group, start in zip((parts, fittings, cuts), starts):
        for i in range(start, len(group)):
            m = group[i]
            direction = 1 if m.bounding_box()[0] > 0 else -1
            group[i] = m.translate(((half - 52) * direction, 0, 0))


def check_paths(body, xs):
    """Sweep the production tile from each stack to beyond the floor edge."""
    path = Path(__file__).resolve().parents[1] / "src" / "solids.json"
    tile = json.loads(path.read_text())["plain"]
    m = M(Mesh64(np.asarray(tile["v"]), np.asarray(tile["f"], dtype=np.uint64)))
    # Fill the tile's concave leading notch for a conservative swept envelope.
    start = m.slice(1.2).translate((-14.92, -21.6))
    sweep = (start + start.translate((0, -36))).hull().offset(0.46)
    assert sweep.area() > 1400
    for x in xs:
        for path in pair(sweep.extrude(26).translate((x, 0, FLOOR + 0.0005))):
            assert (body ^ path).is_empty(), "Counter exit obstructed"


def split_band(vertices, faces):
    """Split edges at both height adjustment planes. Each triangle then
    undergoes a single affine transform, including the thin grain cuts."""
    v = vertices.tolist()
    for z in [8.93, 26.63]:
        edges = {}
        out = []

        def cross(i, j, edges=edges, z=z):
            key = tuple(sorted([i, j]))
            if key not in edges:
                a, b = np.array(v[i]), np.array(v[j])
                p = a + (b - a) * ((z - a[2]) / (b[2] - a[2]))
                p[2] = z
                edges[key] = len(v)
                v.append(p.tolist())
            return edges[key]

        for face in faces:
            lo, hi = [], []
            for k, i in enumerate(face):
                j = face[(k + 1) % 3]
                if v[i][2] <= z:
                    lo.append(i)
                if v[i][2] >= z:
                    hi.append(i)
                if (v[i][2] - z) * (v[j][2] - z) < 0:
                    p = cross(i, j)
                    lo.append(p)
                    hi.append(p)
            for loop in [lo, hi]:
                for k in range(2, len(loop)):
                    out.append([loop[0], loop[k - 1], loop[k]])
        faces = out
    return v, faces


def build(n):
    rng.seed(471)
    parts.clear()
    fittings.clear()
    cuts.clear()
    xs = (np.arange(n) - (n - 1) / 2) * PITCH
    half = xs[-1] + 17.6
    plank_floor(xs, half)
    spine(xs, half)
    dividers(xs)
    ends(half)
    obj = M.batch_boolean(parts, OpType.Add)
    obj = M.batch_boolean([obj, *cuts], OpType.Subtract)
    obj = M.batch_boolean([obj, *fittings], OpType.Add).simplify(0.008)
    print(
        obj.status(),
        obj.bounding_box(),
        obj.num_tri(),
        obj.genus(),
        len(obj.decompose()),
    )
    assert obj.genus() == 0 and len(obj.decompose()) == 1
    mesh = obj.to_mesh64()
    vertices = np.round(mesh.vert_properties, 5)
    # Keep the sliding surfaces exactly coplanar after simplification.
    vertices[np.abs(vertices[:, 2] - FLOOR) < 0.01, 2] = FLOOR
    check_paths(M(Mesh64(vertices, mesh.tri_verts)), xs)
    v, f = split_band(vertices, mesh.tri_verts.tolist())
    return {
        "v": np.round(v, 5).tolist(),
        "f": f,
        "pitch": PITCH,
    }


if __name__ == "__main__":
    for n in range(1, 8):
        out = Path(__file__).resolve().parents[1] / "src" / f"stand{n}.json"
        out.write_text(json.dumps(build(n), separators=(",", ":")))
