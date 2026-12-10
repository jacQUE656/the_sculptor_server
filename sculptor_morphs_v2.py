import bpy

obj = bpy.context.active_object
if obj is None or obj.type != "MESH":
    raise RuntimeError("Click the body mesh first (not the armature).")

# One entry per morph. z = (low, high) as a fraction of body height (0 = feet, 1 = head).
# grow = how much the region expands at slider value 1.0 (0.12 = 12% wider).
REGIONS = {
    "morph_chest":  dict(zone="torso", z=(0.68, 0.76), grow=0.12),
    "morph_waist":  dict(zone="torso", z=(0.56, 0.63), grow=0.15),
    "morph_arms":   dict(zone="arms",  z=(0.55, 0.80), grow=0.20),
    "morph_thighs": dict(zone="legs",  z=(0.30, 0.48), grow=0.18),
    "morph_calves": dict(zone="legs",  z=(0.10, 0.27), grow=0.18),
}
FEATHER = 0.04      # softness of the falloff, as a fraction of height
TORSO_HALF = 0.125  # |x| beyond this (as a fraction of height) counts as arm, above the hips
BIN = 0.02          # height of each slice used to find the local centre line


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
    # left/right limbs get separate centre lines; torso is one group
    z = zones[i]
    side = 0 if z == "torso" else (1 if verts[i].co.x > 0 else -1)
    return z, side, int(((verts[i].co.z - zmin) / H) / BIN)


# centre line (x, y) of every slice, per zone/side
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

for name, spec in REGIONS.items():
    old = obj.data.shape_keys.key_blocks.get(name)
    if old:
        obj.shape_key_remove(old)  # lets you re-run the script safely

    sk = obj.shape_key_add(name=name, from_mix=False)
    sk.slider_min, sk.slider_max = -1.0, 1.0  # negative = slimmer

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
# Muscle shape keys: bumps pushed out along the surface normal.
# Each blob = (x, z, radius_x, radius_z), all as a fraction of body height.
# x is mirrored automatically (left + right). facing: front / back / any.
# amp = how far the surface moves at slider 1.0, as a fraction of body height.
# ---------------------------------------------------------------------------
MUSCLES = {
    "morph_pecs": dict(facing="front", amp=0.022, blobs=[
        (0.050, 0.725, 0.050, 0.035),
    ]),
    "morph_abs": dict(facing="front", amp=0.014, blobs=[
        (0.026, 0.665, 0.024, 0.017),   # top row
        (0.026, 0.628, 0.024, 0.017),   # middle row
        (0.026, 0.591, 0.024, 0.017),   # bottom row
    ]),
    "morph_delts": dict(facing="any", amp=0.018, blobs=[
        (0.125, 0.775, 0.040, 0.035),
    ]),
    "morph_lats": dict(facing="back", amp=0.020, blobs=[
        (0.070, 0.680, 0.050, 0.060),
    ]),
    "morph_glutes": dict(facing="back", amp=0.025, blobs=[
        (0.040, 0.500, 0.045, 0.040),
    ]),
}


def facing_weight(normal_y, facing):
    # MPFB faces -Y: front-facing surface has a negative normal.y
    if facing == "front":
        return smooth((-normal_y - 0.2) / 0.6)
    if facing == "back":
        return smooth((normal_y - 0.2) / 0.6)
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
    old = obj.data.shape_keys.key_blocks.get(name)
    if old:
        obj.shape_key_remove(old)

    sk = obj.shape_key_add(name=name, from_mix=False)
    sk.slider_min, sk.slider_max = -1.0, 1.0

    for i, v in enumerate(verts):
        w = blob_weight(v.co.x / H, (v.co.z - zmin) / H, spec["blobs"])
        if w <= 0:
            continue
        w *= facing_weight(v.normal.y, spec["facing"])
        if w <= 0:
            continue
        push = spec["amp"] * H * w
        sk.data[i].co = v.co + v.normal * push

print("Created:", ", ".join(list(REGIONS) + list(MUSCLES)))
