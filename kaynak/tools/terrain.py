# Builds data/terrain.json: real elevation around LTAC from the public AWS Terrain Tiles (terrarium encoding, SRTM-based).
# Grid N x N, coordinates in the local metres of ltac.json (x east, y north, origin RWY 03R THR), denser near the airport:
# x = sign(t) * R * |t|^P for t in [-1, 1].  Heights stored in metres AMSL (int16).
# shade: relief shading image (sun from the south-west, as in the tower scene) over +-SR around the grid centre, from the
# finer z12 tiles (~29 m), so ridges and valleys keep their shape between the mesh vertices. Grey JPEG, 1.0 = flat ground.
import json, math, io, os, sys, urllib.request, base64, struct
import numpy as np
from PIL import Image
root = sys.argv[1] if len(sys.argv) > 1 else '.'
d = json.load(open(root + '/data/ltac.json'))
lat0, lon0 = d['origin']['lat'], d['origin']['lon']
N, R, P = 501, 60000.0, 1.8
cx, cy = 1100.0, 1400.0                      # grid centre (middle of the aerodrome)
SR, SN = 32000.0, 2048                       # shade image half size (m) and pixels
SUN_AZ, SUN_EL = 228.0, 40.0                 # degrees; same direction as the tower's terrain shading
ZF = 2.0                                     # relief exaggeration of the shading only (not of the heights), so slopes read from 400 m
mlat = 111132.954 - 559.822 * math.cos(2 * math.radians(lat0))
mlon = 111412.84 * math.cos(math.radians(lat0))
cache = {}
def tile(z, tx, ty):
    k = (z, tx, ty)
    if k not in cache:
        fn = f'/tmp/terr_{z}_{tx}_{ty}.png'
        if not os.path.exists(fn):
            urllib.request.urlretrieve(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png', fn)
        a = np.asarray(Image.open(fn).convert('RGB')).astype(np.float64)
        cache[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return cache[k]
def elev(z, X, Y):
    """bilinear elevation (m) at local points X, Y (arrays)"""
    la = lat0 + Y / mlat; lo = lon0 + X / mlon; n = 2 ** z
    px = (lo + 180) / 360 * n * 256 - 0.5
    py = (1 - np.arcsinh(np.tan(np.radians(la))) / np.pi) / 2 * n * 256 - 0.5
    x0 = np.floor(px).astype(int); y0 = np.floor(py).astype(int); fx = px - x0; fy = py - y0
    tx0, tx1, ty0, ty1 = x0.min() // 256, (x0.max() + 1) // 256, y0.min() // 256, (y0.max() + 1) // 256
    M = np.concatenate([np.concatenate([tile(z, tx, ty) for tx in range(tx0, tx1 + 1)], 1) for ty in range(ty0, ty1 + 1)], 0)
    ix = x0 - tx0 * 256; iy = y0 - ty0 * 256
    a = M[iy, ix]; b = M[iy, ix + 1]; c = M[iy + 1, ix]; e = M[iy + 1, ix + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy
ax = np.array([math.copysign(R * abs(t) ** P, t) for t in np.linspace(-1, 1, N)])
GX, GY = np.meshgrid(cx + ax, cy + ax)
H = np.round(elev(11, GX, GY)).astype(int).ravel().tolist()
raw = struct.pack('<%dh' % len(H), *H)
# relief shading
S = 2 * SR / SN
xs = cx - SR + S / 2 + np.arange(SN) * S; ys = cy + SR - S / 2 - np.arange(SN) * S      # row 0 = north
SX, SY = np.meshgrid(xs, ys); Z = elev(12, SX, SY)
gy, gx = np.gradient(Z, S); gy = -gy * ZF; gx = gx * ZF                      # rows run south, so flip to d/dy (north)
nl = np.sqrt(gx * gx + gy * gy + 1)
az, el = math.radians(SUN_AZ), math.radians(SUN_EL)
L = (math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el))
lam = ((-gx * L[0] - gy * L[1] + L[2]) / nl) / math.sin(el)
def blur(A, r):                                             # box blur, radius r px, three passes ~ gaussian
    for _ in range(3):
        for ax_ in (0, 1):
            c = np.cumsum(np.pad(A, [(r + 1, r) if k == ax_ else (0, 0) for k in (0, 1)], mode='edge'), ax_)
            A = (np.take(c, range(2 * r + 1, c.shape[ax_]), ax_) - np.take(c, range(0, c.shape[ax_] - 2 * r - 1), ax_)) / (2 * r + 1)
    return A
rel = Z - blur(Z, 10)                                       # ridges lighter, valley floors darker (local relief, ~250 m)
shade = np.clip(lam, 0.25, 1.55) * np.clip(1 + rel / 160, 0.75, 1.2)
img = (np.clip(shade / 1.6, 0, 1) * 255).astype(np.uint8)
bio = io.BytesIO(); Image.fromarray(img, 'L').save(bio, 'JPEG', quality=86)
out = {'source': 'AWS Terrain Tiles (terrarium, z11 mesh / z12 shading; SRTM/GMTED based)', 'n': N, 'r': R, 'p': P, 'cx': cx, 'cy': cy,
       'h': base64.b64encode(raw).decode(), 'shade': base64.b64encode(bio.getvalue()).decode(), 'shadeRect': [cx - SR, cx + SR, cy - SR, cy + SR], 'shadeMax': 1.6}
json.dump(out, open(root + '/data/terrain.json', 'w'))
print('min', min(H), 'max', max(H), 'shade bytes', len(bio.getvalue()), 'tiles', len(cache), 'shade range', shade.min().round(2), shade.max().round(2))
