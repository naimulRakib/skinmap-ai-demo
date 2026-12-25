"""Builds public/models/head.bin, the mannequin head of /bn/probe. Units: centimetres.

  pip install numpy scipy scikit-image trimesh fast-simplification
  python scripts/3d/build-head.py canonical_face_model.obj

The face is MediaPipe's canonical face model (Apache 2.0, google-ai-edge/mediapipe): a generic shape, not a real person.
The skull, ears and neck are simple solids blended onto it.
"""
import json, struct, sys
import numpy as np, trimesh, fast_simplification
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

V, F = [], []
for line in open(sys.argv[1]):
    p = line.split()
    if p and p[0] == "v": V.append([float(x) for x in p[1:4]])
    if p and p[0] == "f": F.append([int(x.split("/")[0]) - 1 for x in p[1:4]])
V, F = np.array(V), np.array(F)

# ordered outline of the face
edges = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1)
uniq, count = np.unique(edges, axis=0, return_counts=True)
nxt = {}
for a, b in uniq[count == 1]: nxt.setdefault(a, []).append(b); nxt.setdefault(b, []).append(a)
ring, prev = [min(nxt)], None
while True:
    step = [n for n in nxt[ring[-1]] if n != prev][0]
    if step == ring[0]: break
    prev = ring[-1]; ring.append(step)

# close the back: from the outline round to the back of the skull
C, POLE, STEPS = np.array([0, 2.0, -4.0]), np.array([0, .25, -1.0]), 14
POLE = POLE / np.linalg.norm(POLE)
def skull(d):
    r = np.array([7.4, 9.6 if d[1] > 0 else 6.2, 9.6])
    return 1 / np.sqrt(((d / r) ** 2).sum())
verts, faces, last = [*V], [*F], ring
for k in range(1, STEPS):
    t, row = k / STEPS, []
    for i in ring:
        d = V[i] - C; r0 = np.linalg.norm(d); d /= r0
        ang = np.arccos(np.clip(d @ POLE, -1, 1))
        q = (np.sin((1 - t) * ang) * d + np.sin(t * ang) * POLE) / np.sin(ang)
        s = min(1, t * 1.6); s = s * s * (3 - 2 * s)
        row.append(len(verts)); verts.append(C + q * (r0 * (1 - s) + skull(q) * s))
    for j in range(len(ring)):
        a, b, c, d = last[j], last[(j + 1) % len(ring)], row[j], row[(j + 1) % len(ring)]
        faces += [[a, b, c], [b, d, c]]
    last = row
verts.append(C + POLE * skull(POLE))
faces += [[last[j], last[(j + 1) % len(ring)], len(verts) - 1] for j in range(len(ring))]
m = trimesh.Trimesh(np.array(verts), np.array(faces), process=True)
trimesh.repair.fix_normals(m)
m = m.subdivide_loop(3)
print("closed", m.is_watertight, "verts", len(m.vertices))

# one smooth skin over head, ears and neck
H = .14
lo, hi = np.array([-10.5, -21, -15.5]), np.array([10.5, 13.5, 9.5])
ax = [np.arange(l, h, H) for l, h in zip(lo, hi)]
G = np.stack(np.meshgrid(*ax, indexing="ij"), -1); P = G.reshape(-1, 3)
dist, idx = cKDTree(m.vertices).query(P, workers=-1)
head = np.where(((P - m.vertices[idx]) * m.vertex_normals[idx]).sum(1) > 0, dist, -dist)

def capsule(a, b, ra, rb):
    a, b = np.array(a), np.array(b); ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1) - (ra + (rb - ra) * t)
def ellipsoid(c, r, tilt=0.):
    q = P - np.array(c); cs, sn = np.cos(tilt), np.sin(tilt)
    q = np.stack([cs * q[:, 0] + sn * q[:, 2], q[:, 1], -sn * q[:, 0] + cs * q[:, 2]], 1); r = np.array(r)
    k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / r ** 2, axis=1) + 1e-9
    return k0 * (k0 - 1) / k1
def union(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)

body = union(head, capsule([0, -3, -5.5], [0, -30, -7.5], 4.9, 6.0), 2.2)
for s in (-1, 1):
    ear = ellipsoid([s * 7.75, .6, -5.0], [.75, 3.1, 1.75], s * .45)
    dish = ellipsoid([s * 8.55, .8, -4.55], [.62, 2.1, 1.0], s * .45)
    body = union(body, np.maximum(ear, -dish), .7)
field = gaussian_filter(body.reshape(G.shape[:3]), .8)
v, f, *_ = marching_cubes(field, 0, spacing=(H,) * 3); v += lo
f = f[:, ::-1]
v, f = fast_simplification.simplify(v.astype(np.float32), f, target_count=44_000, agg=3)
out = trimesh.Trimesh(v, f, process=True); trimesh.repair.fix_normals(out)
out = max(out.split(only_watertight=False), key=lambda x: len(x.faces))
if out.vertex_normals[np.argmax(out.vertices[:, 2])][2] < 0: out.invert()
v, f, n = out.vertices, out.faces, out.vertex_normals
assert len(v) < 65536
scale = float(np.abs(v).max()) / 32767
with open("public/models/head.bin", "wb") as fp:  # verts, tris, scale | int16 positions | int8 normals | uint16 triangles
    fp.write(struct.pack("<IIf", len(v), len(f), scale))
    fp.write(np.round(v / scale).astype("<i2").tobytes()); fp.write(np.round(n * 127).astype("i1").tobytes())
    if len(v) % 2 * 9 % 2: fp.write(b"\0")
    fp.write(f.astype("<u2").tobytes())

# where the probe touches: point and outward direction, averaged over a probe-sized patch
tree = cKDTree(v); spots = dict(forehead=151, nose=4, leftCheek=425, rightCheek=205, chin=199)
zones = {}
for name, i in spots.items():
    p = v[tree.query(V[i])[1]]; near = tree.query_ball_point(p, 1.1); nn = n[near].mean(0); nn /= np.linalg.norm(nn)
    zones[name] = dict(p=[round(float(x), 2) for x in p], n=[round(float(x), 3) for x in nn])
json.dump(zones, open("src/components/probe/zones.json", "w"), indent=1)
print(len(v), len(f), zones)
