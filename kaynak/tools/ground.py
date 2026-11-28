# Builds data/ground.json from Sentinel-2 L2A true colour (TCI, 10 m; ESA Copernicus data via the AWS sentinel-cogs bucket):
#  aero: the aerodrome ground (rectangle of the tower's ground texture) at 5 m/px, JPEG base64
#  terr: one RGB per terrain-grid vertex (data/terrain.json) within ~25 km, PNG base64 (alpha = 0 where no image)
import json, math, sys, io, base64
import numpy as np, rasterio
from rasterio.warp import transform
from rasterio.windows import from_bounds
from PIL import Image
root = sys.argv[1] if len(sys.argv) > 1 else '.'
D = 'S2B_36T{t}_20240614_0_L2A'
URL = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/36/T/{t}/2024/6/' + D + '/TCI.tif'
d = json.load(open(root + '/data/ltac.json')); lat0, lon0 = d['origin']['lat'], d['origin']['lon']
mlat = 111132.954 - 559.822 * math.cos(2 * math.radians(lat0)); mlon = 111412.84 * math.cos(math.radians(lat0))
def ll(x, y): return lat0 + np.asarray(y) / mlat, lon0 + np.asarray(x) / mlon
srcs = {t: rasterio.open(URL.format(t=t)) for t in ['VK', 'WK']}
crs = srcs['VK'].crs
def sample(X, Y, res):
    """RGB (float 0..255) and validity for local points, reading each tile once around the points' bounds at the given overview."""
    la, lo = ll(X, Y); E, N = transform('EPSG:4326', crs, lo.ravel().tolist(), la.ravel().tolist()); E = np.array(E); N = np.array(N)
    out = np.zeros((E.size, 3)); ok = np.zeros(E.size, bool)
    for t, s in srcs.items():
        b = s.bounds; m = (E >= b.left) & (E < b.right) & (N > b.bottom) & (N <= b.top) & ~ok
        if not m.any(): continue
        l, r, bo, tp = E[m].min() - 50, E[m].max() + 50, N[m].min() - 50, N[m].max() + 50
        w = from_bounds(l, bo, r, tp, s.transform); f = max(1, int(res / 10))
        h_, w_ = max(2, int(w.height / f)), max(2, int(w.width / f))
        A = s.read(window=w, out_shape=(3, h_, w_), resampling=rasterio.enums.Resampling.average).astype(float)
        wt = s.window_transform(w); px = (E[m] - wt.c) / wt.a / (w.width / w_); py = (N[m] - wt.f) / wt.e / (w.height / h_)
        xi = np.clip(px.astype(int), 0, w_ - 1); yi = np.clip(py.astype(int), 0, h_ - 1)
        v = A[:, yi, xi].T; good = v.sum(1) > 0
        idx = np.where(m)[0]; out[idx[good]] = v[good]; ok[idx[good]] = True
    return out, ok
# aerodrome ground, 5 m/px (same rectangle as the tower texture)
X0, X1, Y0, Y1, S = -450, 2650, -700, 3450, 5.0
xs = np.arange(X0 + S / 2, X1, S); ys = np.arange(Y1 - S / 2, Y0, -S); GX, GY = np.meshgrid(xs, ys)
rgb, ok = sample(GX, GY, 10); img = rgb.reshape(GY.shape + (3,)).clip(0, 255).astype(np.uint8)
bio = io.BytesIO(); Image.fromarray(img).save(bio, 'JPEG', quality=82); aero = base64.b64encode(bio.getvalue()).decode()
# terrain texture: 12 x 12 km around the grid centre at 10 m/px (drapes the hills right around the field, and the aerodrome grass)
T = json.load(open(root + '/data/terrain.json'))
TS, TR = 10.0, 6000.0
xs = np.arange(T['cx'] - TR + TS / 2, T['cx'] + TR, TS); ys = np.arange(T['cy'] + TR - TS / 2, T['cy'] - TR, -TS); GX, GY = np.meshgrid(xs, ys)
rgb3, ok3 = sample(GX, GY, 10); img3 = rgb3.reshape(GY.shape + (3,)).clip(0, 255).astype(np.uint8)
bio = io.BytesIO(); Image.fromarray(img3).save(bio, 'JPEG', quality=78); ttex = base64.b64encode(bio.getvalue()).decode()
# terrain vertex colours
n = T['n']
ax = np.array([math.copysign(T['r'] * abs(t) ** T['p'], t) for t in np.linspace(-1, 1, n)])
TX, TY = np.meshgrid(T['cx'] + ax, T['cy'] + ax); near = (np.abs(TX - T['cx']) < 26000) & (np.abs(TY - T['cy']) < 26000)
rgb2 = np.zeros((n * n, 3)); ok2 = np.zeros(n * n, bool)
r, o = sample(TX[near], TY[near], 60); rgb2[near.ravel()] = r; ok2[near.ravel()] = o
rgba = np.concatenate([rgb2.clip(0, 255), (ok2 * 255)[:, None]], 1).reshape(n, n, 4).astype(np.uint8)
bio = io.BytesIO(); Image.fromarray(rgba, 'RGBA').save(bio, 'PNG', optimize=True); terr = base64.b64encode(bio.getvalue()).decode()
json.dump({'source': 'Copernicus Sentinel-2 L2A (' + D.format(t='VK/WK') + '), ESA; via AWS sentinel-cogs', 'rect': [X0, X1, Y0, Y1, S],
           'terr': terr, 'tex': ttex, 'texRect': [T['cx'] - TR, T['cx'] + TR, T['cy'] - TR, T['cy'] + TR]}, open(root + '/data/ground.json', 'w'))
print('aero px', img.shape, 'valid', ok.mean().round(3), 'terr valid', ok2.sum(), 'sizes', len(aero), len(terr), len(ttex))
