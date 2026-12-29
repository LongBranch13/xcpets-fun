"""TOP BURNER 1 OF 1s sprites (Jake Dec 2 2026, a thank-you to the #1 burner): Abominable Snowman, Sasquatch, Grey Pepe, Chupacabra, Starman;
and Jake's own two 1 of 1s (Dec 27 2026): LongBranch and All Seeing Eye, drawn with shapes only.
Drawn from Jake's own concept art (tools/art/ref/burner-ones-ref.png: five 300 px panels). Each pet = the panel's figure cut from its background and
scaled to the game's 32x32 grid (colour picked per cell from the panel), cleaned up by hand where 32 px needs it (eyes, mouth, teeth, claws, visor),
plus a dark outline (never a white one). Stages: 0 a gift egg (gold ribbon) with a hint of the pet, 1 Hatchling and 2 Juvenile = the Adult drawn
smaller, 3 Adult, 4 Elder = the Adult with a prop (also the Mythic pose; the Mythic look is its signature aura in js/mythic-sig.js).

    python3 tools/art/kekmas-sprite-gen.py /tmp/kx.json /tmp/kx.png
    python3 tools/art/burner-ones-gen.py /tmp/kx.json js/kekmas-sprites.js /tmp/burner-ones.png

reads the four Kekmas pets' data from the first script, adds these five and writes js/kekmas-sprites.js from tools/art/kekmas-sprites.tpl.js."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
from matplotlib.path import Path

N = 32
HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, 'ref', 'burner-ones-ref.png')
PANELS = {'yeti': 10, 'sasquatch': 326, 'greypepe': 642, 'chupacabra': 958, 'starman': 1274}   # panel x; every panel is 300x300 from y 26
FREE = list('0123456789')                                                                     # keys for picked colours, lightest first (letters are the hand-drawn keys)

def hexc(c): return '#%02x%02x%02x' % tuple(int(round(v)) for v in c[:3])

# ------------------------------------------------------------------ cut + scale a panel
def cut(name):
    a = np.array(Image.open(REF).convert('RGB').crop((PANELS[name], 26, PANELS[name] + 300, 326))).astype(int)
    edge = np.concatenate([a[:, :6], a[:, -6:]], axis=1); bg = np.median(edge, axis=1)
    d = np.abs(a - bg[:, None, :]).sum(2); m = d > {'yeti': 45, 'sasquatch': 40, 'greypepe': 45, 'chupacabra': 40, 'starman': 60}[name]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if name == 'greypepe': m &= ~(((g > r + 25) & (g > b + 5)) | ((g > r + 6) & (b > r + 4)))                  # the green glow line
    if name == 'starman': m &= ~((((b > r + 35) | (g > r + 30)) & ~((r > 150) & (g > 150) & (b > 150))) | ((b > r + 18) & (b > g) & (r < 200)))   # the Earth
    m = ndimage.binary_closing(m, iterations=2); m = ndimage.binary_fill_holes(m); m = ndimage.binary_opening(m, iterations=1)
    lab, k = ndimage.label(m); sz = ndimage.sum(m, lab, range(1, k + 1)); m = lab == (np.argmax(sz) + 1)
    return a, m

def down(name, H=30, maxw=31, sx=1.0, bottom=30):
    a, m = cut(name); ys, xs = np.where(m); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    h, w = y1 - y0, x1 - x0; s = max(h / H, w * sx / maxw); oh = int(round(h / s)); ow = int(round(w * sx / s))
    out = np.zeros((N, N, 3)); cov = np.zeros((N, N)); oy = bottom + 1 - oh; ox = (N - ow) // 2
    for j in range(oh):
        for i in range(ow):
            ya = int(y0 + j * s); yb = max(ya + 1, int(y0 + (j + 1) * s)); xa = int(x0 + i * s / sx); xb = max(xa + 1, int(x0 + (i + 1) * s / sx))
            blk = a[ya:yb, xa:xb]; mm = m[ya:yb, xa:xb]; c = mm.mean()
            if c < 0.45: continue
            px = blk[mm].reshape(-1, 3); med = np.median(px, axis=0); dist = np.abs(px - med).sum(1); sel = px[dist <= np.percentile(dist, 50)]
            out[oy + j, ox + i] = sel.mean(0); cov[oy + j, ox + i] = 1
    return out, cov > 0

def keyify(rgb, on, n):
    px = rgb[on].astype(np.uint8)
    q = Image.fromarray(px.reshape(1, -1, 3), 'RGB').quantize(n, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[:n * 3]).reshape(-1, 3); idx = np.array(q).reshape(-1)
    order = sorted(range(n), key=lambda i: -(pal[i] * [0.3, 0.59, 0.11]).sum())                                    # light to dark
    key = {i: FREE[r] for r, i in enumerate(order)}
    g = [['.'] * N for _ in range(N)]; ys, xs = np.where(on)
    for t, (y, x) in enumerate(zip(ys, xs)): g[y][x] = key[idx[t]]
    return g, {key[i]: hexc(pal[i]) for i in range(n)}, [key[i] for i in order]

# ------------------------------------------------------------------ grid helpers
class G:
    """shape drawing straight on a key grid (adult frame)"""
    def __init__(s, k=None): s.k = k or [['.'] * N for _ in range(N)]
    def set(s, x, y, key):
        if 0 <= x < N and 0 <= y < N: s.k[y][x] = key
    def px(s, pts, key):
        for x, y in pts: s.set(x, y, key)
    def rect(s, x0, y0, x1, y1, key):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): s.set(x, y, key)
    def disc(s, cx, cy, rx, ry, key, lo=None):
        for y in range(N):
            for x in range(N):
                if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1:
                    s.k[y][x] = lo if lo and ((x + 0.5 - cx + rx * 0.28) / rx) ** 2 + ((y + 0.5 - cy + ry * 0.28) / ry) ** 2 > 1 else key
    def poly(s, pts, key):
        p = Path(pts)
        for y in range(N):
            for x in range(N):
                if p.contains_point((x + 0.5, y + 0.5)): s.k[y][x] = key
    def line(s, x0, y0, x1, y1, key):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(n + 1):
            t = i / max(1, n); s.set(int(round(x0 + (x1 - x0) * t)), int(round(y0 + (y1 - y0) * t)), key)
    def swap(s, frm, to, box=(0, 0, N - 1, N - 1)):
        for y in range(box[1], box[3] + 1):
            for x in range(box[0], box[2] + 1):
                if s.k[y][x] in frm: s.k[y][x] = to
    def get(s, x, y): return s.k[y][x] if 0 <= x < N and 0 <= y < N else '.'
def copy(k): return [r[:] for r in k]
def outline(k):
    k = copy(k); m = [[c != '.' for c in r] for r in k]
    for y in range(N):
        for x in range(N):
            if m[y][x]: continue
            if any(0 <= y + dy < N and 0 <= x + dx < N and m[y + dy][x + dx] for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0))): k[y][x] = 'n'
    return k
def strip(k): return [[('.' if c == 'n' else c) for c in r] for r in k]
def scaled(k, sc):
    """the adult drawn smaller about the bottom centre (16, 31); nearest cell, so keys stay keys"""
    out = [['.'] * N for _ in range(N)]
    for y in range(N):
        for x in range(N):
            X = 16 + (x + 0.5 - 16) / sc; Y = 31 - (31 - (y + 0.5)) / sc
            if 0 <= X < N and 0 <= Y < N: out[y][x] = k[int(Y)][int(X)]
    return out
def rows(k): return [''.join(r) for r in k]

# ------------------------------------------------------------------ the five pets (adult grids; returns grid, palette, skin, suit)
def yeti():
    rgb, on = down('yeti', H=30, maxw=30); k, pal, lum = keyify(rgb, on, 9); g = G(k)
    whites = lum[:6]; pal.update({'F': '#4a587a', 'f': '#2e3854', 'E': '#ffffff', 'P': '#141a26', 'M': '#22283a', 'm': '#b8324a', 'T': '#ffffff', 'K': '#3a4258', 'k': '#141a26', 'I': '#bff0ff', 'i': '#58b8f0'})
    g.swap(lum[6:], 'w')                                                                     # all the greys in the fur shading = one shadow key
    pal['w'] = '#a8b2cc'
    g.rect(11, 4, 17, 7, 'F'); g.px([(11, 4), (17, 4)], '.' if False else 'F'); g.px([(10, 6), (18, 6), (11, 8), (17, 8)], 'F')   # slate face mask
    g.rect(11, 8, 17, 8, 'F')
    g.px([(12, 5), (13, 5), (12, 6), (15, 5), (16, 5), (16, 6)], 'E'); g.px([(13, 6), (15, 6)], 'P')   # big round eyes, pupils in (Bumble's look)
    g.px([(14, 7)], 'k'); g.px([(13, 4), (15, 4)], 'f')                                       # nose + brow
    g.rect(11, 9, 17, 12, 'M'); g.px([(10, 10), (18, 10), (10, 11), (18, 11)], 'M')           # the huge grin
    g.px([(11, 9), (12, 9), (14, 9), (16, 9), (17, 9), (11, 10), (17, 10), (13, 9), (15, 9)], 'T'); g.px([(12, 10), (14, 10), (16, 10)], 'T')   # top teeth
    g.px([(12, 12), (14, 12), (16, 12), (11, 11), (17, 11)], 'T'); g.px([(13, 11), (14, 11), (15, 11)], 'm')   # bottom teeth + tongue
    for (x, y) in [(2, 4), (3, 3), (4, 3), (5, 4), (24, 3), (25, 3), (26, 3), (27, 4)]: g.set(x, y, 'K')   # claws up top
    for (x, y) in [(6, 29), (7, 29), (9, 29), (21, 30), (23, 30), (24, 30)]: g.set(x, y, 'K')
    return g.k, pal, 'Ff', ''.join(whites) + 'w'
def yeti_elder(k):
    g = G(copy(k)); g.px([(13, 1), (14, 0), (15, 1)], 'I'); g.px([(14, 1)], 'i')               # an ice crystal on the head
    for (x, y) in [(6, 12), (22, 12), (7, 17), (23, 18), (9, 23), (20, 24)]:
        if g.get(x, y) != '.': g.set(x, y, 'I')                                               # frost spikes in the fur
    return g.k

FOOT = ['X.X.X', '.....', '.XXXX', 'XXXXX', 'XXXX.', '.XXX.', '.XXX.', '..XX.']   # a big footprint, toes up
def foot(x0, y0): return [(x0 + i, y0 + j) for j, r in enumerate(FOOT) for i, c in enumerate(r) if c == 'X']
SQ_REF = os.path.join(HERE, 'ref', 'sasquatch-ref.png')   # Jake's Sasquatch picture (Dec 2 2026: "Lets try from this image. Use the whole thing")
def sq_down(H=31, bottom=30):
    im = np.array(Image.open(SQ_REF).convert('RGBA')).astype(int); a, m = im[..., :3], im[..., 3] > 128
    ys, xs = np.where(m); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; s = max((y1 - y0) / H, (x1 - x0) / 32)
    oh, ow = int(round((y1 - y0) / s)), int(round((x1 - x0) / s)); out = np.zeros((N, N, 3)); cov = np.zeros((N, N), bool); oy = bottom + 1 - oh; ox = (N - ow) // 2
    for j in range(oh):
        for i in range(ow):
            ya, xa = int(y0 + j * s), int(x0 + i * s); yb, xb = max(ya + 1, int(y0 + (j + 1) * s)), max(xa + 1, int(x0 + (i + 1) * s))
            mm = m[ya:yb, xa:xb]
            if mm.mean() < 0.4: continue
            px = a[ya:yb, xa:xb][mm]; med = np.median(px, axis=0); d = np.abs(px - med).sum(1); out[oy + j, ox + i] = px[d <= np.percentile(d, 50)].mean(0); cov[oy + j, ox + i] = True
    return out, cov
def sasquatch():
    rgb, on = sq_down(); g = G()
    pal = {'0': '#e0a872', '1': '#b8804c', '2': '#a86c38', '3': '#8a5a2c', '4': '#73481f', '6': '#552f12', '7': '#3e210b',
           'E': '#ffffff', 'P': '#1a120c', 'm': '#3a1a10', 'T': '#ffffff', 'k': '#2a180c'}
    for y in range(N):
        for x in range(N):
            if not on[y, x]: continue
            r, gg, bb = rgb[y, x]; skin = r > 150
            L = x == 0 or not on[y, x - 1]; R = x == N - 1 or not on[y, x + 1]; D = y == N - 1 or not on[y + 1, x]; U = y == 0 or not on[y - 1, x]
            if skin: g.set(x, y, '1' if (R or D) else '0'); continue
            v = (x * 5 + (y // 2) * 3) % 7
            g.set(x, y, '7' if (R and D) else '6' if R or D or v == 4 else '2' if L or U else '3' if v == 1 else '4')   # lit from the top left, shaggy streaks
    # his face (from the picture): tan face, two dark eyes, a little nose, a toothy grin
    g.rect(15, 3, 21, 6, '0'); g.px([(15, 6), (21, 6), (21, 3), (21, 4)], '1'); g.px([(15, 3), (16, 3), (20, 3)], '2')
    g.px([(16, 4), (19, 4)], 'E'); g.px([(17, 4), (20, 4)], 'P'); g.px([(18, 5)], 'k')
    g.px([(16, 6), (20, 6)], 'm'); g.px([(17, 6), (18, 6), (19, 6)], 'T'); g.px([(17, 7), (18, 7), (19, 7)], 'm')
    return g.k, pal, '01', '0123467'
def sq_small(k):
    """a smaller frame keeps both eyes and the grin: find the face (skin in the head) and redraw them"""
    k = copy(k); mk = [(x, y) for y in range(N) for x in range(N) if k[y][x] in 'EPmTk']
    if not mk: return k
    bx = (min(x for x, y in mk) - 1, min(y for x, y in mk) - 1, max(x for x, y in mk) + 1, max(y for x, y in mk) + 1)
    pts = [(x, y) for y in range(bx[1], bx[3] + 1) for x in range(bx[0], bx[2] + 1) if 0 <= x < N and 0 <= y < N and k[y][x] in '01EPmTk']
    x0 = min(x for x, y in pts); x1 = max(x for x, y in pts); y0 = min(y for x, y in pts); g = G(k)
    for (x, y) in pts: g.set(x, y, '0')
    if x1 - x0 < 3: x0, x1 = x0 - 1, x1 + 1; g.rect(x0, y0, x1, y0 + 2, '0')
    cx = (x0 + x1) // 2; g.px([(cx - 1, y0 + 1), (cx + 1, y0 + 1)], 'P'); g.px([(cx - 1, y0 + 2), (cx, y0 + 2), (cx + 1, y0 + 2)], 'T') if x1 - x0 >= 3 else g.set(cx, y0 + 2, 'm')
    return g.k
def sasquatch_elder(k):
    g = G(copy(k)); g.px(foot(12, 24), 'I')                                                                                       # a glowing big footprint at his feet
    return g.k

def greypepe():
    """Grey Pepe: Pepe's head in grey (two eye bulges, droopy lids over black eyes with white shines, the orange-red Pepe lips), a thin grey body"""
    g = G(); pal = {'A': '#9a9a9a', 'a': '#6e6e70', 'B': '#b8b8b8', 'E': '#0b0b0e', 'P': '#ffffff', 'L': '#c0582e', 'l': '#8a3a1e', 'h': '#e07a4a', 'k': '#4a4a4e'}
    g.poly([(10.5, 31), (21.5, 31), (21.5, 24.5), (19.5, 21), (12.5, 21), (10.5, 24.5)], 'A'); g.poly([(18, 21), (19.5, 21), (21.5, 24.5), (21.5, 31), (18.5, 31)], 'a')   # thin body, sloped shoulders
    g.px([(14, 23), (18, 23), (15, 24), (17, 24)], 'a'); g.px([(16, 26), (16, 27)], 'a')                 # chest + belly
    g.poly([(14, 17), (19, 17), (18.5, 20.5), (14.5, 20.5)], 'A')                                        # neck
    g.disc(16, 12.5, 10.2, 6.2, 'A', 'a')                                                                 # wide head
    g.disc(10.8, 7.6, 5.4, 4.6, 'A', 'a'); g.disc(21.4, 7.2, 5.6, 4.8, 'A', 'a')                          # the two eye bulges
    g.px([(10, 4), (11, 4), (12, 4), (20, 3), (21, 3), (22, 3)], 'B')                                     # bulge highlights
    for cx, cy in ((10.8, 8.4), (21.4, 8.2)):                                                            # droopy lids + black eyes with two shines
        g.disc(cx, cy, 4.2, 2.1, 'E'); x = int(cx); y = int(cy)
        g.rect(x - 4, y - 2, x + 3, y - 2, 'k'); g.px([(x - 1, y), (x + 2, y - 1)], 'P')
    g.poly([(4.5, 14.5), (16, 13.2), (27.5, 14), (27, 16.4), (21, 16.8), (13, 16.6), (6, 16.4)], 'L')      # the Pepe lips
    g.line(6, 15, 26, 15, 'l'); g.px([(8, 14), (12, 14), (20, 14), (24, 14)], 'h'); g.px([(5, 15), (27, 15)], 'l')
    g.px([(14, 11), (17, 11)], 'k')                                                                       # nostrils
    return g.k, pal, 'Aa', 'Aa'
def greypepe_elder(k):
    g = G(copy(k)); g.poly([(23, 1.5), (31, 1.5), (30, 3.4), (24, 3.4)], 'S'); g.disc(27, 1.2, 2, 1.2, 'Q'); g.px([(24, 2), (26, 2), (28, 2), (30, 2)], 'Y'); g.px([(25, 4), (27, 4), (29, 4)], 'Q')   # his UFO
    return g.k

def chupacabra():
    """Chupacabra: a hunched green reptile with a ridge of black spines, huge black eyes, a fanged open mouth, long clawed arms, dark spots"""
    g = G(); pal = {'C': '#8a9a72', 'c': '#5a6a48', 'B': '#a8b88e', 'D': '#3a4630', 'K': '#141814', 'E': '#0b0c0b', 'P': '#ffffff', 'M': '#3a0f14', 'm': '#a3243a', 'T': '#f4f0e0', 'W': '#f4f0e0', 'G': '#3e4636'}
    g.poly([(10, 14), (22, 13), (24, 19), (21, 24), (12, 24), (9, 19)], 'C'); g.poly([(18, 13), (22, 13), (24, 19), (21, 24), (18, 24)], 'c')   # hunched body
    g.poly([(11, 23), (15, 23), (13, 27), (11, 30), (8, 30), (10, 27)], 'C'); g.poly([(17, 23), (21, 23), (23, 27), (25, 30), (22, 30), (19, 27)], 'c')   # bent legs
    for (a, b) in [((4, 30), (10, 30)), ((21, 30), (27, 30))]: g.line(a[0], a[1], b[0], b[1], 'c')
    g.px([(4, 31), (6, 31), (8, 31), (22, 31), (24, 31), (26, 31)], 'W')                                     # toe claws
    g.poly([(10, 15), (6, 17), (3, 21), (5, 22), (7, 19), (11, 18)], 'C'); g.poly([(22, 14), (26, 16), (28, 21), (26, 22), (25, 18), (21, 17)], 'c')   # long arms
    g.px([(2, 22), (3, 23), (4, 23), (5, 23)], 'W'); g.px([(26, 23), (27, 23), (28, 22), (29, 23)], 'W')    # finger claws
    g.disc(15, 9, 5.2, 5, 'C', 'c'); g.poly([(11, 11), (19, 11), (18, 15), (12, 15)], 'C')                  # head + jaw
    for (bx, by, tx, ty) in [(14, 5, 13, 1), (16, 5, 16, 1), (18, 6, 19, 2), (20, 9, 23, 6), (22, 13, 25, 11), (23, 16, 26, 15), (23, 19, 26, 19)]:   # a ridge of separate spines over the head and down the back
        g.line(bx, by, tx, ty, 'G'); g.set(tx, ty, 'K')
    g.disc(12.6, 8.6, 1.9, 2.2, 'E'); g.disc(17.4, 8.6, 1.9, 2.2, 'E'); g.px([(12, 8), (17, 8)], 'P')        # huge black eyes with shines
    g.rect(12, 12, 18, 14, 'M'); g.px([(12, 12), (14, 12), (16, 12), (18, 12), (13, 14), (15, 14), (17, 14)], 'T'); g.px([(14, 13), (15, 13), (16, 13)], 'm')   # fanged mouth
    for (x, y) in [(13, 17), (16, 19), (20, 18), (11, 21), (19, 22), (14, 4), (17, 5), (12, 26), (21, 26), (7, 19), (25, 18)]: g.set(x, y, 'D')   # dark spots
    g.px([(13, 16), (14, 16), (15, 16), (16, 16)], 'B')                                                         # pale throat
    return g.k, pal, 'Cc', 'Cc'
def chupacabra_elder(k):
    g = G(copy(k)); g.px([(12, 7), (17, 7)], 'R'); pal_extra = None                                            # red glints in the eyes
    for (x, y) in [(12, 0), (16, 0), (20, 1), (24, 5), (27, 10)]: g.set(x, y, 'K')                              # longer spines
    return g.k

def starman():
    """Starman: a white astronaut waving, gold-brown visor, flag on the shoulder, backpack, belt and boots"""
    g = G(); pal = {'W': '#f2f0ea', 'w': '#c8c4bc', 'K': '#3a3a40', 'k': '#8a8a90', 'V': '#7a4a1a', 'v': '#3a2208', 'E': '#e8b048', 'P': '#fff2c0', 'R': '#d8202f', 'B': '#2a3a8a', 'X': '#ffffff'}
    g.poly([(9, 17), (22, 17), (21.5, 25), (10, 25)], 'W'); g.poly([(18, 17), (22, 17), (21.5, 25), (18, 25)], 'w')   # torso
    g.rect(21, 15, 24, 23, 'w'); g.rect(22, 16, 23, 22, 'k')                                                          # backpack
    g.rect(10, 23, 21, 23, 'K'); g.rect(15, 23, 16, 23, 'k')                                                          # belt
    g.rect(11, 19, 15, 20, 'k'); g.px([(12, 19), (14, 19)], 'R'); g.px([(13, 20)], 'B')                               # chest panel
    g.poly([(10, 25), (15, 25), (14.5, 29), (10.5, 29)], 'W'); g.poly([(16.5, 25), (21.5, 25), (21, 29), (17, 29)], 'w')   # legs
    g.rect(9, 29, 15, 30, 'K'); g.rect(16, 29, 22, 30, 'K'); g.px([(10, 29), (17, 29)], 'k')                          # boots
    g.poly([(9, 18), (6, 14), (4, 8), (6, 7), (8, 12), (11, 16)], 'W'); g.disc(5, 6, 2, 2.2, 'W', 'w')                # waving arm + glove
    g.px([(3, 4), (4, 3), (5, 3), (6, 3)], 'W')                                                                        # fingers up
    g.poly([(22, 18), (25, 21), (24, 26), (22, 25)], 'w'); g.disc(23.5, 26.5, 1.8, 1.6, 'W', 'w')                     # other arm
    g.rect(25, 18, 27, 19, 'B'); g.px([(25, 18), (27, 18)], 'R'); g.px([(26, 19)], 'R'); g.px([(25, 19)], 'X')         # flag patch
    g.disc(15.5, 10, 6.8, 6.6, 'W', 'w')                                                                               # helmet
    g.disc(15.2, 10.4, 4.8, 4.2, 'V', 'v'); g.px([(13, 8), (12, 9), (14, 8)], 'E'); g.px([(13, 9)], 'P')               # gold-brown visor + its glare (= the eyes)
    g.px([(17, 12), (18, 11)], 'E')
    g.rect(11, 16, 20, 17, 'k')                                                                                         # neck ring
    return g.k, pal, 'Ww', 'Ww'
def starman_elder(k):
    g = G(copy(k)); g.px([(1, 1), (29, 2), (27, 9), (2, 13), (30, 14), (1, 22)], 'X'); g.px([(28, 2), (30, 2), (29, 1), (29, 3)], 'E')   # stars around him
    g.line(26, 10, 26, 16, 'k'); g.rect(27, 10, 30, 12, 'B'); g.px([(27, 10), (29, 10), (28, 11), (30, 11)], 'X')       # a little flag on a pole
    return g.k

# ------------------------------------------------------------------ Jake's own two (Dec 27 2026: "more of a branch than a tree", "Also an all seeing eye pyramid", "2 pets")
def limb(g, pts, w, keys='bBd'):
    """a tapering branch through pts; w = (start, end) width; lit from the top left"""
    P0 = [np.array(p, float) for p in pts]; seg = [np.linalg.norm(q - p) for p, q in zip(P0, P0[1:])]; L = sum(seg)
    for y in range(N):
        for x in range(N):
            c = np.array((x + .5, y + .5)); best = None; run = 0
            for p, q, l in zip(P0, P0[1:], seg):
                t = np.clip(np.dot(c - p, q - p) / l ** 2, 0, 1); o = c - (p + t * (q - p)); d = np.hypot(*o); r = (w[0] + (w[1] - w[0]) * (run + t * l) / L) / 2
                if best is None or d - r < best[0]: best = (d - r, (o[0] + o[1]) / max(r, .5) / 1.41)
                run += l
            if best[0] <= 0: g.set(x, y, keys[0] if best[1] < -.55 else keys[2] if best[1] > .4 else keys[1])
def leaf(g, x, y, s=1, big=1):
    pts = [(0, 0, 'f'), (1, -1, 'F'), (2, -1, 'F'), (1, -2, 'v'), (2, -2, 'F'), (3, -2, 'f'), (3, -3, 'F'), (2, -3, 'v')] if big else [(0, 0, 'f'), (1, -1, 'F'), (1, 0, 'f'), (2, -1, 'v')]
    for a, c, k in pts: g.set(x + s * a, y + c, k)
def longbranch():
    """LongBranch: a skinny crooked branch snapped at the top, twig arms and legs, a red Bitcoin in hand. Torso keys U u V = armor lands there only"""
    g = G(); pal = {'F': '#4fa83a', 'f': '#2f7a2c', 'v': '#a6e05a', 'B': '#8a5a32', 'b': '#b98450', 'd': '#613a1c', 'U': '#b98450', 'u': '#8a5a32', 'V': '#613a1c', 'k': '#2a170a', 'E': '#fff6d8', 'P': '#141218', 'm': '#7a1f24', 'T': '#fff6d8',
                    'Q': '#e02a35', 'q': '#97121d', 'w': '#ffffff', 'C': '#e6c48a', 'c': '#b98a52'}
    limb(g, [(16, 24), (13, 27), (13.5, 30.5)], (1.7, 1.2)); limb(g, [(17, 24.5), (20.5, 27), (20, 30.5)], (1.7, 1.2)); g.px([(12, 30)], 'B'); g.px([(21, 30)], 'd')   # twig legs, no roots
    limb(g, [(13.5, 19), (8, 21), (6.5, 16.5), (3, 14.5)], (1.7, 1.1)); limb(g, [(7, 18), (3.5, 19.5)], (1.1, 1)); limb(g, [(14, 19.5), (20, 21), (22, 17.5), (26, 16)], (1.8, 1.2))
    limb(g, [(17, 26), (13, 20), (18, 14.5), (14.5, 9.5)], (2.8, 3.2)); limb(g, [(15.5, 10), (17.5, 7), (12, 4.5), (13, .6)], (3.2, 2.6))                # one skinny zig-zag stick
    g.px([(11, 1), (13, 0)], 'C'); g.px([(12, 0), (14, 0)], '.'); g.px([(12, 1), (13, 1)], 'c')                                                         # snapped at the top
    limb(g, [(17.5, 7), (21, 5.5), (22, 2.5)], (1.5, 1)); leaf(g, 22, 3, 1); leaf(g, 11, 5, -1, 0); leaf(g, 2, 14, -1, 0); leaf(g, 3, 20, -1, 0)
    x, y = 12, 9; g.rect(x, y, x + 2, y + 2, 'E'); g.rect(x + 5, y, x + 7, y + 2, 'E'); g.rect(x + 1, y + 1, x + 2, y + 2, 'P'); g.rect(x + 6, y + 1, x + 7, y + 2, 'P')
    g.rect(x, y - 1, x + 2, y - 1, 'k'); g.rect(x + 5, y - 1, x + 7, y - 1, 'k'); g.rect(x + 3, y, x + 4, y + 2, 'B')
    g.rect(x + 1, y + 3, x + 6, y + 5, 'B'); g.rect(x + 2, y + 4, x + 6, y + 4, 'k'); g.rect(x + 3, y + 5, x + 5, y + 5, 'm'); g.px([(x + 3, y + 4), (x + 5, y + 4)], 'T')
    g.px([(14, 19), (13, 21), (15, 21), (14, 24), (15, 23)], 'd')
    for a, c in (('b', 'U'), ('B', 'u'), ('d', 'V')): g.swap(a, c, (11, 18, 18, 26))
    g.disc(26.5, 12.5, 3.9, 3.9, 'Q'); g.px([(29, 13), (28, 14), (27, 15)], 'q')                                                             # Bitcoin is red
    g.px([(25, 10), (26, 10), (25, 11), (27, 11), (25, 12), (26, 12), (25, 13), (27, 13), (25, 14), (26, 14)], 'w')
    return g.k, pal, 'Bbdk', 'UuV'
def longbranch_elder(k):
    g = G(copy(k)); leaf(g, 18, 22, 1, 0); leaf(g, 12, 23, -1, 0); leaf(g, 27, 19, 1, 0); return g.k                                            # new leaves
def longbranch_small(k, sc):
    """a smaller frame keeps both eyes and the grin"""
    g = G(copy(k)); x, y = (13, 18) if sc < 0.7 else (13, 14); g.rect(x, y, x + 5, y + 4, 'B'); g.rect(x, y, x + 1, y + 1, 'E'); g.rect(x + 4, y, x + 5, y + 1, 'E')
    g.rect(x + 1, y, x + 1, y + 1, 'P'); g.rect(x + 5, y, x + 5, y + 1, 'P'); g.rect(x + 1, y + 3, x + 4, y + 3, 'm'); g.set(x + 2, y + 3, 'T'); return g.k

def bigeye(g, cx, cy, rx, ry, ir):
    """an almond eye with lids (k), white (E), blue iris (I i), pupil (P)"""
    for y in range(N):
        for x in range(N):
            u = (x + .5 - cx) / rx; v = (y + .5 - cy) / ry
            if abs(u) < 1 and abs(v) <= 1 - u * u: g.set(x, y, 'E')
            elif abs(u) < 1.12 and abs(v) <= (1 - (u / 1.12) ** 2) * 1.45: g.set(x, y, 'k')
    for y in range(N):
        for x in range(N):
            d = np.hypot(x + .5 - cx, y + .5 - cy)
            if g.get(x, y) == 'E' and d <= ir: g.set(x, y, 'P' if d <= ir * .5 else 'I' if y < cy else 'i')
    g.set(int(cx - ir * .5), int(cy - ir * .5), 'E')
def alleye():
    """All Seeing Eye: the dollar-bill pyramid. Two-faced bricks, a floating gold cap with one eye, a sly smile, two little feet"""
    g = G(); pal = {'S': '#e2c37c', 's': '#b98f4c', 'q': '#8a6630', 'Y': '#ffd23f', 'O': '#d08a12', 'E': '#ffffff', 'I': '#2fb4e8', 'i': '#1670a8', 'P': '#141218', 'L': '#fff3b0', 'k': '#5a3e18', 'm': '#5a3e18'}
    def tri(ax, ay, by, hw, bricks, cut, keys):
        for y in range(max(ay, cut), by + 1):
            h = (y - ay + 1) / (by - ay + 1) * hw; r = ax + h * .42
            for x in range(int(round(ax - h)), int(round(ax + h))):
                c = keys[0] if x < r else keys[1]
                if bricks and ((y - by) % 3 == 0 or (x + (((y - by) // 3) % 2) * 3) % 6 == 0): c = keys[1] if x < r else keys[2]
                g.set(x, y, c)
    g.rect(10, 28, 12, 29, 's'); g.rect(19, 28, 21, 29, 'q'); g.rect(8, 30, 12, 30, 'k'); g.rect(19, 30, 23, 30, 'k')
    tri(16, 0, 27, 14.6, 1, 17, 'Ssq'); g.rect(9, 17, 22, 17, 'L'); g.rect(20, 17, 22, 17, 's')                                                 # bricks, the cap's light on the top row
    tri(16, -1, 14, 8.6, 0, 0, 'YOO'); bigeye(g, 16, 9.4, 4.6, 2.9, 2.1)
    g.line(12, 22, 19, 22, 'm'); g.px([(11, 21), (20, 21)], 'm'); g.px([(13, 23), (18, 23)], 'q')
    return g.k, pal, 'YOk', 'SsqL'
def alleye_elder(k):
    g = G(copy(k)); g.px([(14, 3), (13, 5), (12, 7), (11, 11), (9, 13)], 'L'); g.px([(6, 24), (9, 19), (12, 26), (22, 25)], 'Y'); return g.k    # polished cap, gold in the bricks
def alleye_mythic():
    """Mythic: the top lifts off the bricks and hovers; js/mythic-sig.js lights the gap and swings the beam from the eye"""
    g = G(); r3 = lambda v: int(round(v))
    g.rect(11, 28, 13, 29, 's'); g.rect(18, 28, 20, 29, 'q'); g.rect(9, 30, 13, 30, 'k'); g.rect(18, 30, 22, 30, 'k')
    for y in range(20, 28):
        h = 7.6 + (y - 20) * .62
        for x in range(r3(16 - h), r3(16 + h)):
            d = x >= 16 + h * .42; g.set(x, y, ('q' if d else 's') if (y - 27) % 3 == 0 or (x + (((y - 27) // 3) % 2) * 3) % 6 == 0 else 's' if d else 'S')
    g.rect(9, 20, 19, 20, 'L'); g.px([(10, 25), (13, 22), (22, 26), (18, 26)], 'Y'); g.line(14, 25, 17, 25, 'm'); g.px([(13, 24), (18, 24)], 'm')
    for y in range(1, 14):
        h = (y + .6) / 14 * 7.6
        for x in range(r3(16 - h), r3(16 + h)): g.set(x, y, 'Y' if x < 16 + h * .42 else 'O')
    bigeye(g, 16, 9.4, 4.6, 2.7, 2.1); g.px([(14, 4), (13, 6), (10, 13), (11, 13)], 'L')
    return g.k
def alleye_small(k, sc):
    g = G(copy(k)); bigeye(g, 16, *((18.6, 2.7, 1.9, 1.5) if sc < 0.7 else (14.2, 3.7, 2.4, 1.8)))
    y = 26 if sc < 0.7 else 24; g.swap('m', 'S'); g.rect(14, y, 17, y, 'm'); g.px([(13, y - 1), (18, y - 1)], 'm'); return g.k

PETS = {'yeti': (yeti, yeti_elder), 'sasquatch': (sasquatch, sasquatch_elder), 'greypepe': (greypepe, greypepe_elder), 'chupacabra': (chupacabra, chupacabra_elder), 'starman': (starman, starman_elder),
        'longbranch': (longbranch, longbranch_elder), 'alleye': (alleye, alleye_elder)}
SMALL = {'sasquatch': lambda k, sc: sq_small(k), 'longbranch': longbranch_small, 'alleye': alleye_small}
MYTHIC, HOVER = {'alleye': alleye_mythic}, {'alleye': 16}   # his own Mythic drawing; only the part above this row bobs
LID = {'longbranch': 'B', 'alleye': 'O'}   # the eyelid's key on the blink frame (E, P, I, i close to it)
EXTRA = {'sasquatch': {'I': '#6dff7a'}, 'greypepe': {'S': '#c8ccd6', 'Q': '#5dff8a', 'Y': '#ffd23f'}, 'chupacabra': {'R': '#ff3a3a'}}

# ------------------------------------------------------------------ the gift eggs
EGGPAL = {'z': '#e8f6ff', 'Z': '#9fd2f6', 'x': '#5a9ad8', 'W': '#ffffff', 'R': '#ffd23f', 'r': '#c98a00'}
EGG_OWN = {'yeti': {}, 'sasquatch': {'z': '#c9b38a', 'Z': '#7a8a4a', 'x': '#4a5a2a', 'W': '#e8e0c0'}, 'greypepe': {'z': '#eef2f8', 'Z': '#a8b0c0', 'x': '#646c7c'},
           'chupacabra': {'z': '#c8d8a8', 'Z': '#7a9a5a', 'x': '#3e5a2e', 'W': '#eef6d8'}, 'starman': {'z': '#4a5aa8', 'Z': '#2a326a', 'x': '#141a3a', 'W': '#ffffff'},
           'longbranch': {'z': '#c99a62', 'Z': '#8a5a32', 'x': '#5a3419', 'W': '#e6c48a'}, 'alleye': {'z': '#fff0a8', 'Z': '#e2b04a', 'x': '#a8742a', 'W': '#ffffff'}}
HINT = {'yeti': ([(12, 18), (13, 18), (19, 18), (20, 18)], '#141a26'), 'sasquatch': (foot(17, 15), '#2a1a10'),
        'greypepe': ([(12, 22), (13, 23), (14, 23), (15, 23), (16, 23), (17, 23), (18, 23), (19, 22)], '#c0582e'), 'chupacabra': ([(11, 12), (12, 11), (20, 11), (21, 12), (12, 14), (20, 14)], '#141814'),
        'starman': ([(11, 13), (21, 15), (13, 24), (20, 22), (10, 20)], '#ffffff'),
        'longbranch': ([(11, 21), (12, 20), (12, 21), (13, 19), (20, 22), (21, 21), (21, 22), (22, 20), (12, 19)], '#a6e05a'), 'alleye': ([(10, 18), (11, 17), (12, 17), (13, 18), (12, 19), (11, 19)], '#141218')}
def egg(pid):
    k = [['.'] * N for _ in range(N)]
    for y in range(N):
        for x in range(N):
            dx = (x + 0.5 - 16) / 9.5; dy = (y + 0.5 - 19) / (12 if y < 19 else 9.5); r = dx * dx + dy * dy
            if r <= 1:
                l = 0.55 - 0.35 * dx - 0.35 * dy + 0.2 * (1 - r); k[y][x] = 'z' if l > 0.75 else 'Z' if l > 0.35 else 'x'
    for (x, y) in [(10, 13), (11, 14), (11, 15), (12, 16), (21, 22), (22, 21), (22, 23), (23, 20)]: k[y][x] = 'W'
    for y in range(8, 30):
        if k[y][16] != '.': k[y][15] = 'R'; k[y][16] = 'r'
    for (x, y) in [(13, 6), (14, 6), (17, 6), (18, 6), (13, 7), (14, 7), (15, 7), (16, 7), (17, 7), (18, 7)]: k[y][x] = 'R'
    for (x, y) in HINT[pid][0]: k[y][x] = 'H'
    return outline(k)

def build():
    out = {}
    for pid, (fn, elder) in PETS.items():
        adult, pal, skin, suit = fn(); adult = strip(adult)
        pal = dict(pal, **EXTRA.get(pid, {})); pal['n'] = '#141218'
        sm = SMALL.get(pid, lambda k, sc: k)
        st = {0: rows(egg(pid)), 1: rows(outline(sm(scaled(adult, 0.58), 0.58))), 2: rows(outline(sm(scaled(adult, 0.78), 0.78))), 3: rows(outline(adult)), 4: rows(outline(strip(elder(adult))))}
        if pid in MYTHIC: st[5] = rows(outline(strip(MYTHIC[pid]())))
        eg = dict(EGGPAL, **EGG_OWN[pid]); eg['H'] = HINT[pid][1]; eg['n'] = '#141218'
        p2 = dict(pal); p2.update({k: v for k, v in eg.items() if k in 'zZxH'})
        used = set(''.join(''.join(r) for r in st.values())) - {'.'}
        miss = [u for u in used if u not in p2 and u not in eg]; assert not miss, (pid, miss)
        out[pid] = {'grids': st, 'pal': p2, 'egg': eg, 'skin': skin, 'suit': suit}
        if pid in HOVER: out[pid]['hover'] = HOVER[pid]
        if pid in LID: out[pid]['lid'] = LID[pid]
    return out

def sheet(out, path, K=6):
    im = Image.new('RGBA', (5 * (N * K + 6) + 6, len(out) * (N * K + 6) + 6), (34, 34, 46, 255))
    for i, (pid, d) in enumerate(out.items()):
        for s in range(5):
            P = dict(d['pal']); P.update(d['egg'] if s == 0 else {}); a = np.zeros((N, N, 4), np.uint8); a[..., :3] = (29, 43, 83); a[..., 3] = 255
            for y, r in enumerate(d['grids'][s]):
                for x, c in enumerate(r):
                    if c != '.': h = P.get(c, '#ff00ff'); a[y, x, :3] = [int(h[j:j + 2], 16) for j in (1, 3, 5)]
            im.paste(Image.fromarray(a, 'RGBA').resize((N * K, N * K), Image.NEAREST), (6 + s * (N * K + 6), 6 + i * (N * K + 6)))
    im.save(path)

if __name__ == '__main__':
    KX, OUTJS, PREV = sys.argv[1], sys.argv[2], sys.argv[3]
    data = json.load(open(KX)); new = build(); data.update(new); sheet(new, PREV)
    tpl = open(os.path.join(HERE, 'kekmas-sprites.tpl.js')).read()
    open(OUTJS, 'w').write(tpl.replace('__DATA__', json.dumps(data)))
    print('ok', ', '.join(new))
