"""Sculpt the watchwyrm in millimetres. Axes are muzzle, cheek, up.
Work on one symmetric half field. The short flat tenon joins the open tray.
"""

import numpy as np
import manifold3d as md
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter
from skimage.measure import marching_cubes
from models import tm, write, tidy

step = 0.20
x, y, z = (
    np.arange(a, b, step, dtype=np.float32) for a, b in [(-3, 28), (-0.1, 24), (-3, 51)]
)
X, Y, Z = np.ix_(x, y, z)
Y = np.abs(Y)
field = np.full((len(x), len(y), len(z)), 100, dtype="f")


def blend(a, b, k):
    return np.minimum(a, b) - 0.25 / k * np.maximum(k - np.abs(a - b), 0) ** 2


def egg(cx, cy, cz, a, b, c, k=0.55, tilt=0, roll=0):
    # Evaluate only the brush's neighbourhood.
    global field
    bounds = [
        np.flatnonzero(abs(axis - mid) < size + abs(k) + 2)
        for axis, mid, size in [
            (x, cx, a),
            (y, cy, b),
            (z, cz, c + a * abs(tilt) + b * abs(roll)),
        ]
    ]
    s = tuple(slice(i[0], i[-1] + 1) for i in bounds)
    u, v = X[s[0]] - cx, Y[:, s[1]] - cy
    w = Z[:, :, s[2]] - cz - u * tilt - v * roll
    d = (np.sqrt((u / a) ** 2 + (v / b) ** 2 + (w / c) ** 2) - 1) * min(a, b, c)
    field[s] = blend(field[s], d, k) if k > 0 else -blend(-field[s], d, -k)


def stroke(*nodes, k=0.34):
    # Tapered clay strokes through a smooth series of control points.
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(nodes, axis=0), axis=1))]
    for a, b, c, r in PchipInterpolator(t, nodes)(
        np.linspace(0, t[-1], int(t[-1] / 0.36) + 2)
    ):
        egg(a, b, c, r, r, r, k)


# Neck, jaw and sloping bridge. The chin rests on the build plate.
egg(6, 0, 9, 7.8, 15.2, 17, 2)
egg(13, 0, 6, 9, 10, 10, 2, -0.25)
egg(12, 0, 13, 9, 10, 10, 2, -0.58)
egg(6, 0, 19, 8.5, 13, 12, 2, -0.38)
egg(18, 0, 8, 6.6, 8.6, 6, 1.3, -0.25)
egg(20, 4.7, 11, 4.8, 4.25, 4, 1, -0.28)
egg(18, 0, 3, 6.3, 8.9, 5, 0.9)
# Flaring cheek plates and secondary horns.
for i in range(3):
    stroke(
        (6, 11, 2 + i * 5, 3.8),
        (6, 15, 7 + i * 5, 3.2),
        (4, 18, 12 + i * 5, 2),
        (2.6, 19.5 + i * 0.55, 16 + i * 5, 0.57),
        k=0.65,
    )
    stroke(
        (10, 8, 6 + i * 5, 2),
        (9.5, 13, 8 + i * 5, 1.6),
        (5, 17, 12 + i * 5, 0.5),
        k=0.42,
    )
# Twisted horn with annular growth ridges.
horn = [
    (6, 9, 21, 5.1),
    (5, 12, 27, 4.15),
    (4, 14, 33, 3.15),
    (4.8, 14, 38, 2.1),
    (6.4, 12, 42, 1.32),
    (7, 10, 45, 0.62),
]
stroke(*horn, k=0.62)
for a, b, c, r in PchipInterpolator(np.arange(len(horn)), horn)(
    np.arange(0.94, 3.9, 0.37)
):
    egg(a, b, c, r + 0.36, r + 0.38, 0.9, 0.26, 0.23, -0.52)
# Deep orbits, inset eyes, lids and barbed eyebrow.
egg(12.8, 9.3, 20, 5, 4.7, 4.35, -0.65, -0.27, 0.28)
egg(11.95, 9.52, 19.6, 3.35, 3.38, 3.35, 0.38)
stroke(
    (14.4, 11.1, 17.55, 0.29),
    (14.42, 11.7, 19.6, 0.78),
    (13.9, 11.5, 21.85, 0.29),
    k=-0.18,
)
stroke(
    (16, 6.8, 17.4, 1),
    (13.5, 10, 16.6, 1.16),
    (10.7, 12.4, 17.7, 1.1),
    (8, 14, 21, 0.48),
)
stroke(
    (15.5, 5.8, 20.65, 1.4),
    (14, 8.4, 22.9, 1.85),
    (11, 12, 25, 2.06),
    (8, 14.4, 27, 1.4),
    (6, 16.7, 30, 0.46),
    k=0.75,
)
stroke((15, 5, 22, 0.55), (12, 9, 24.5, 0.84), (9, 12.7, 27, 0.44))
# Median crest and nested shield scales.
for i in range(5):
    u = 18 - i * 2.7
    h = [16.9, 21.1, 25.1, 28.5, 30.5][i]
    stroke((u + 1, 0, h - 2, 1.35), (u, 0, h, 1.85), (u - 1, 0, h + 2 + i * 0.55, 0.5))
    stroke(
        (u + 1, 1, h - 2, 1), (u - 0.1, 3, h - 0.72, 1.32), (u - 2, 6, h + 0.8, 0.55)
    )
# Nostrils with raised rims, lip, cheek crease and teeth.
egg(21.9, 5.1, 13.2, 3.14, 2.6, 1.86, 0.48, -0.5)
egg(23, 5.2, 14.3, 2.3, 1.32, 1.55, -0.3, -0.5)
stroke(
    (24.6, 0, 5.8, 0.72),
    (23.6, 5.8, 5.95, 0.82),
    (20.5, 8.55, 6, 0.83),
    (16, 9.8, 6.2, 0.83),
    (12, 10.8, 7.7, 0.76),
    (9, 13, 10, 0.39),
    k=-0.22,
)
for u, v, h, r in [(21, 7.8, 7.5, 1.23), (16.6, 9.1, 7.9, 0.92)]:
    stroke(
        (u, v, h, r), (u - 0.35, v + 0.56, 5.5, r * 0.77), (u - 1, v + 0.56, 3.9, 0.42)
    )
# Flat back and base. Mirror after evaluating the half field.
field = np.maximum(field, np.maximum(1 - X, -0.54 - Z))
field = np.concatenate((field[:, 1:][:, ::-1], field[:, 1:]), axis=1)
# Close sub-nozzle tunnels where individual strokes touch, and soften
# the transition between the cheeks and the brow before meshing.
expanded = distance_transform_edt(field > 0) <= 4.2
filled = step * (4.55 - distance_transform_edt(expanded))
field = gaussian_filter(np.minimum(field, filled), 0.72)
field = np.maximum(field, 1 - X)
v, f, _, _ = marching_cubes(field, 0, spacing=(step,) * 3)
m = tm.Trimesh(v + [x[0], -y[-1], z[0]], f)
m.fix_normals()
m = max(m.split(), key=lambda p: p.volume)
raw = md.Manifold(md.Mesh(m.vertices.astype("f"), m.faces.astype("uint32")))
mesh = raw.simplify(0.043).to_mesh()
m = tm.Trimesh(mesh.vert_properties, mesh.tri_verts, process=False)

m = m.intersection(tm.creation.box([60, 60, 55]).apply_translation([30, 0, 27.5]))
tenon = tm.creation.box([6, 26, 4]).apply_translation([3, 0, 5.7])
m = m.union(tenon)
assert len(m.split()) == 1
print(m.bounds, len(m.faces))
write("dragon.json", tidy(m))
