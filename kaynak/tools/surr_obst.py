# Buildings of data/surround.json (Overture footprints + small houses) near the aerodrome, as shapely polygons.
# The hangars beside Apron 5/6/7 are only in surround.json, not in ltac.json "buildings".
import base64, math, struct
from shapely.geometry import Polygon
def _i16(b64):
    raw = base64.b64decode(b64); return struct.unpack('<%dh' % (len(raw) // 2), raw)
def obstacles(surr, box=(-700, 2900, -950, 3700)):
    x0, x1, y0, y1 = box; out = []
    C = _i16(surr['polys']); H = surr['polyH']; o = 0
    for k in range(0, len(H), 3):
        n = H[k + 2]; P = [(C[o + j * 2] / 2, C[o + j * 2 + 1] / 2) for j in range(n)]; o += n * 2
        if n >= 3 and any(x0 < x < x1 and y0 < y < y1 for x, y in P): out.append(Polygon(P).buffer(0))
    Hh = _i16(surr['houses'])
    for q in range(0, len(Hh), 6):
        x, y, L, W, a = Hh[q] / 2, Hh[q + 1] / 2, Hh[q + 2] / 10, Hh[q + 3] / 10, Hh[q + 4] / 1000
        if not (x0 < x < x1 and y0 < y < y1): continue
        u = (math.cos(a), math.sin(a)); v = (-math.sin(a), math.cos(a))
        out.append(Polygon([(x + u[0] * s * L / 2 + v[0] * t * W / 2, y + u[1] * s * L / 2 + v[1] * t * W / 2) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]))
    return out
