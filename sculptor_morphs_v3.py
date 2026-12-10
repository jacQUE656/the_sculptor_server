import bpy

obj = bpy.context.active_object
if obj is None or obj.type != "MESH":
    raise RuntimeError("Click the body mesh first (not the armature).")

# ---------------------------------------------------------------------------
# Part 1: size keys (grow/shrink a region around its own centre line)
# ---------------------------------------------------------------------------
REGIONS = {
    "morph_chest":  dict(zone="torso", z=(0.68, 0.76), grow=0.12),
    "morph_waist":  dict(zone="torso", z=(0.56, 0.63), grow=0.15),
    "morph_arms":   dict(zone="arms",  z=(0.55, 0.80), grow=0.20),
    "morph_thighs": dict(zone="legs",  z=(0.30, 0.48), grow=0.18),
    "morph_calves": dict(zone="legs",  z=(0.10, 0.27), grow=0.18),
}
FEATHER = 0.04
TORSO_HALF = 0.125
BIN = 0.02


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def band(z, lo, hi):
    return smooth((z - (lo - FEATHER)) / FEATHER) * smooth(((hi + FEATHER) - z) / FEATHER)


mesh = obj.data
verts = mesh.vertices
zs = [v.co.z for v in verts]
zmin, zmax = min(zs), max(zs)
H = zmax - zmin


def zone_of(v):
    n = (v.co.z - zmin) / H
    ax = abs(v.co.x) / H
    if n < 0.5 and ax <= TORSO_HALF:
        return "legs"
    if ax > TORSO_HALF and n > 0.40:
        return "arms"
    if n >= 0.5:
        return "torso"
    return None


zones = [zone_of(v) for v in verts]


def group_key(i):
    z = zones[i]
    side = 0 if z == "torso" else (1 if verts[i].co.x > 0 else -1)
    return z, side, int(((verts[i].co.z - zmin) / H) / BIN)


sums = {}
for i, v in enumerate(verts):
    if zones[i] is None:
        continue
    k = group_key(i)
    s = sums.setdefault(k, [0.0, 0.0, 0])
    s[0] += v.co.x
    s[1] += v.co.y
    s[2] += 1
centers = {k: (s[0] / s[2], s[1] / s[2]) for k, s in sums.items()}

if obj.data.shape_keys is None:
    obj.shape_key_add(name="Basis", from_mix=False)


def fresh_key(name):
    old = obj.data.shape_keys.key_blocks.get(name)
    if old:
        obj.shape_key_remove(old)
    sk = obj.shape_key_add(name=name, from_mix=False)
    sk.slider_min, sk.slider_max = -1.0, 1.0
    return sk


for name, spec in REGIONS.items():
    sk = fresh_key(name)
    lo, hi = spec["z"]
    for i, v in enumerate(verts):
        if zones[i] != spec["zone"]:
            continue
        w = band((v.co.z - zmin) / H, lo, hi)
        if w <= 0:
            continue
        cx, cy = centers[group_key(i)]
        f = 1.0 + spec["grow"] * w
        sk.data[i].co.x = cx + (v.co.x - cx) * f
        sk.data[i].co.y = cy + (v.co.y - cy) * f
        sk.data[i].co.z = v.co.z

# ---------------------------------------------------------------------------
# Part 2: muscle keys (bumps pushed out along the surface normal)
#
# Two ways to place a muscle:
#   blobs = [(x, z, radius_x, radius_z)]  - spots on the body, mirrored left/right
#   zone + z=(low, high)                  - a whole slice of a limb or the torso
#                                           (follows arms/legs wherever they point)
# facing: front / back / side / up / any   which side of the surface gets the bump
# amp: how far the surface moves at slider 1.0, as a fraction of body height
# ---------------------------------------------------------------------------
MUSCLES = {
    # --- torso, front ---
    "morph_pecs": dict(facing="front", amp=0.028, blobs=[
        (0.052, 0.728, 0.052, 0.036),
    ]),
    "morph_abs": dict(facing="front", amp=0.018, blobs=[
        (0.025, 0.675, 0.022, 0.014),
        (0.025, 0.643, 0.022, 0.014),
        (0.025, 0.611, 0.022, 0.014),
        (0.025, 0.579, 0.022, 0.014),
    ]),
    "morph_obliques": dict(facing="side", amp=0.016, blobs=[
        (0.075, 0.600, 0.030, 0.050),
    ]),
    "morph_serratus": dict(facing="side", amp=0.010, blobs=[
        (0.088, 0.705, 0.020, 0.014),
        (0.086, 0.675, 0.020, 0.014),
        (0.084, 0.645, 0.020, 0.014),
    ]),
    # --- torso, back and top ---
    "morph_traps": dict(facing="up", amp=0.022, blobs=[
        (0.065, 0.795, 0.065, 0.030),
    ]),
    "morph_lats": dict(facing="back", amp=0.022, blobs=[
        (0.070, 0.680, 0.050, 0.060),
    ]),
    "morph_glutes": dict(facing="back", amp=0.026, blobs=[
        (0.040, 0.500, 0.045, 0.040),
    ]),
    # --- shoulders ---
    "morph_delts": dict(facing="any", amp=0.022, blobs=[
        (0.125, 0.775, 0.040, 0.035),
    ]),
    # --- arms (follow the arm, wherever it points) ---
    "morph_biceps":   dict(facing="front", amp=0.013, zone="arms", z=(0.66, 0.76)),
    "morph_triceps":  dict(facing="back",  amp=0.013, zone="arms", z=(0.66, 0.76)),
    "morph_forearms": dict(facing="any",   amp=0.009, zone="arms", z=(0.54, 0.64)),
    # --- legs ---
    "morph_quads":      dict(facing="front", amp=0.016, zone="legs", z=(0.30, 0.46)),
    "morph_hamstrings": dict(facing="back",  amp=0.014, zone="legs", z=(0.30, 0.46)),
}


def facing_weight(n, facing):
    # MPFB faces -Y, so a front-facing surface has a negative normal.y
    if facing == "front":
        return smooth((-n.y - 0.2) / 0.6)
    if facing == "back":
        return smooth((n.y - 0.2) / 0.6)
    if facing == "side":
        return smooth((abs(n.x) - 0.4) / 0.5)
    if facing == "up":
        return smooth((n.z - 0.2) / 0.6)
    return 1.0


def blob_weight(x, z, blobs):
    best = 0.0
    for bx, bz, rx, rz in blobs:
        for sx in (bx, -bx):
            d = ((x - sx) / rx) ** 2 + ((z - bz) / rz) ** 2
            if d < 1.0:
                best = max(best, smooth(1.0 - d))
    return best


for name, spec in MUSCLES.items():
    sk = fresh_key(name)
    for i, v in enumerate(verts):
        nz = (v.co.z - zmin) / H
        if "blobs" in spec:
            w = blob_weight(v.co.x / H, nz, spec["blobs"])
        elif zones[i] == spec["zone"]:
            w = band(nz, *spec["z"])
        else:
            w = 0.0
        if w <= 0:
            continue
        w *= facing_weight(v.normal, spec["facing"])
        if w <= 0:
            continue
        sk.data[i].co = v.co + v.normal * (spec["amp"] * H * w)

print("Created:", ", ".join(list(REGIONS) + list(MUSCLES)))
