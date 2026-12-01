"""Kekmas pet sprites: Santa Claus, Snowman, Softwar Reindeer, Mine Rat. 6 stages (Egg .. Mythic) of 32x32 key grids,
drawn with shapes in an adult coordinate frame and scaled down for Hatchling / Juvenile. Writes js/kekmas-sprites.js and a preview sheet."""
import sys, json, numpy as np
from matplotlib.path import Path
from PIL import Image
OUTJS, PREV = sys.argv[1], sys.argv[2]
N = 32

class G:
    def __init__(s, sc=1.0):
        s.k = [['.'] * N for _ in range(N)]; s.sc = sc
    def T(s, x, y):  # scale about the bottom centre (16, 31)
        return 16 + (x - 16) * s.sc, 31 - (31 - y) * s.sc
    def setk(s, x, y, key):
        if 0 <= x < N and 0 <= y < N: s.k[y][x] = key
    def disc(s, cx, cy, rx, ry, key, lo=None):
        cx, cy = s.T(cx, cy); rx *= s.sc; ry *= s.sc
        for y in range(N):
            for x in range(N):
                if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1:
                    k = key
                    if lo and ((x + 0.5 - cx + rx * 0.28) / rx) ** 2 + ((y + 0.5 - cy + ry * 0.28) / ry) ** 2 > 1: k = lo
                    s.k[y][x] = k
    def poly(s, pts, key):
        p = Path([s.T(*q) for q in pts])
        for y in range(N):
            for x in range(N):
                if p.contains_point((x + 0.5, y + 0.5)): s.k[y][x] = key
    def rect(s, x0, y0, x1, y1, key):
        a = s.T(x0, y0); b = s.T(x1 + 1, y1 + 1)
        for y in range(int(round(a[1])), max(int(round(a[1])) + 1, int(round(b[1])))):
            for x in range(int(round(a[0])), max(int(round(a[0])) + 1, int(round(b[0])))): s.setk(x, y, key)
    def px(s, pts, key):
        for x, y in pts:
            X, Y = s.T(x + 0.5, y + 0.5); s.setk(int(X), int(Y), key)
    def line(s, x0, y0, x1, y1, key):
        a = s.T(x0 + 0.5, y0 + 0.5); b = s.T(x1 + 0.5, y1 + 0.5); n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1]))) + 1
        for i in range(n + 1):
            t = i / max(1, n); s.setk(int(a[0] + (b[0] - a[0]) * t), int(a[1] + (b[1] - a[1]) * t), key)
    def outline(s):
        m = [[c != '.' for c in r] for r in s.k]
        for y in range(N):
            for x in range(N):
                if m[y][x]: continue
                if any(0 <= y + dy < N and 0 <= x + dx < N and m[y + dy][x + dx] for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0))): s.k[y][x] = 'n'
        return s
    def rows(s): return [''.join(r) for r in s.k]

# ---------------------------------------------------------------- pets (adult frame)
def santa(g, elder=False):
    g.disc(16, 24.5, 10.5, 7, 'R', 'r')
    g.rect(6, 23, 26, 25, 'K'); g.rect(14, 23, 18, 25, 'Y'); g.px([(15, 24), (16, 24), (17, 24)], 'K')
    g.disc(16, 13.5, 8, 7.5, 'S', 's')
    g.disc(16, 19.5, 8.5, 6.5 if not elder else 7.5, 'W', 'w')
    g.disc(16, 14.6, 4.6, 1.6, 'W', 'w')
    g.rect(8, 8, 24, 9, 'W')
    g.poly([(8.5, 8), (23.5, 8), (21, 3), (17, 1.5), (13, 2.5)], 'R'); g.poly([(19, 3), (23.5, 8), (22, 8)], 'r')
    g.poly([(17, 1.5), (23, 1.5), (26, 4), (24, 5), (21, 3)], 'R')
    g.disc(26, 4.5, 1.8, 1.8, 'W', 'w')
    g.px([(12, 11), (13, 11), (19, 11), (20, 11)], 'E'); g.px([(12, 12), (20, 12)], 'E')
    g.px([(10, 13), (11, 13), (21, 13), (22, 13)], 'c'); g.px([(15, 13), (16, 13)], 'c')
    g.px([(15, 17), (16, 17), (17, 17)], 'm')
    g.rect(15, 26, 17, 29, 'W')
    g.disc(5.5, 24, 2, 2.2, 'W', 'w'); g.disc(26.5, 24, 2, 2.2, 'W', 'w')
    g.rect(10, 29, 14, 30, 'K'); g.rect(18, 29, 22, 30, 'K')
    if elder:  # round gold spectacles + the sack of gifts over his shoulder
        g.px([(11, 11), (14, 11), (18, 11), (21, 11), (11, 12), (14, 12), (18, 12), (21, 12), (15, 11), (16, 11), (17, 11)], 'Y')
        g.disc(27.5, 15, 3.6, 4.4, 'B', 'b'); g.px([(27, 11), (28, 11)], 'b'); g.px([(26, 13), (29, 14)], 'G')
def snowman(g, elder=False):
    """Snowman: three stacked snowballs (Jake: "a 3 tiered snowman"), coal eyes, carrot nose, top hat, red scarf, stick arms."""
    g.disc(16, 26.3, 9.2, 4.9, 'W', 'w')                    # bottom ball
    g.disc(16, 19.6, 7.2, 4.1, 'W', 'w')                    # middle ball
    g.disc(16, 11.8, 5.8, 4.6, 'W', 'w')                    # head
    g.rect(10, 6, 22, 7, 'K'); g.rect(12, 0, 20, 5, 'K'); g.rect(12, 5, 20, 5, 'R'); g.px([(13, 1), (13, 2), (13, 3)], 'k')   # top hat + red band
    if elder: g.px([(18, 2), (19, 2), (18, 1)], 'G'); g.px([(19, 1)], 'R')   # holly on the hat
    g.px([(13, 10), (14, 10), (18, 10), (19, 10)], 'E')
    g.px([(16, 12), (17, 12), (18, 12), (19, 12), (20, 13)], 'O'); g.px([(17, 13), (18, 13)], 'o')
    g.px([(13, 14), (14, 15), (16, 15), (18, 15), (19, 14)], 'K')
    g.rect(10, 16, 22, 16, 'D'); g.rect(19, 17, 20, 21, 'D'); g.px([(19, 19), (20, 21)], 'd')   # scarf between head and middle
    g.px([(16, 18), (16, 21), (16, 25), (16, 28)], 'K')       # coal buttons down the middle and bottom balls
    g.line(9, 19, 3, 14, 'T'); g.px([(4, 13), (2, 15)], 'T'); g.line(23, 19, 29, 14, 'T'); g.px([(28, 13), (30, 15)], 'T')
    if elder:  # a broom in hand
        g.line(30, 6, 30, 22, 'T'); g.poly([(28, 22), (32, 22), (32, 27), (28, 27)], 'Y'); g.px([(29, 24), (31, 25)], 'y')
def reindeer(g, elder=False):
    """Softwar Reindeer: a bone-white reindeer SKULL (Jason Lowery's Softwar) with brown branching antlers and a long muzzle, empty sockets with
    red ember eyes and Rudolph's nose glowing in the nasal hole, on a deer SKELETON (neck bones, ribcage, leg bones) with an orange Bitcoin
    glowing where the heart would be (Jake Dec 1 2026: "browner antlers", "longer face", "a deer bones body")."""
    for sx in (-1, 1):   # antlers (the first draft's size, Jake: "the size is good"), now brown
        c = 16 + sx * 5
        g.line(c, 6, c + sx * 3, 2, 'A'); g.line(c + sx * 3, 2, c + sx * 3, 0, 'A'); g.line(c + sx * 1, 4, c + sx * 6, 3, 'A')
        g.line(c + sx * 6, 3, c + sx * 7, 0, 'A'); g.line(c + sx * 2, 3, c + sx * 0, 1, 'a')
        if elder: g.line(c + sx * 6, 3, c + sx * 9, 2, 'A'); g.px([(c + sx * 4, 0)], 'A'); g.line(c + sx * 7, 0, c + sx * 8, 0, 'A')
    g.disc(16, 8.6, 5.2, 3.4, 'T', 't')                      # cranium
    for sx in (-1, 1): g.poly([(16 + sx * 4.5, 7), (16 + sx * 8, 6), (16 + sx * 6.5, 9)], 't')   # ear bones
    g.poly([(11, 9), (21, 9), (19.2, 16), (17.5, 19.5), (14.5, 19.5), (12.8, 16)], 'T')         # long muzzle
    g.poly([(16, 10), (21, 9), (19.2, 16), (17.5, 19.5), (16, 19.5)], 't')
    g.rect(12, 8, 14, 10, 'k'); g.rect(18, 8, 20, 10, 'k')                 # deep eye sockets
    g.px([(13, 9), (19, 9)], 'P'); g.px([(13, 10), (19, 10)], 'E')         # red ember eyes
    g.px([(15, 14), (16, 14), (15, 15), (16, 15)], 'k'); g.px([(15, 15), (16, 15)], 'R')    # nasal hole with Rudolph's glowing nose
    g.px([(14, 18), (15, 18), (16, 18), (17, 18)], 'k'); g.px([(15, 17), (17, 17)], 'k')       # teeth line
    g.px([(13, 12), (18, 7)], 'a')                           # cracks
    g.rect(15, 20, 16, 21, 'B'); g.px([(15, 20)], 'b')        # neck vertebrae
    g.disc(16, 24.5, 6.6, 3.9, 'B', 'b')                     # ribcage
    for y in (23, 25): g.line(11, y, 21, y, 'k')             # gaps between the ribs
    g.line(16, 22, 16, 27, 'B')                              # breastbone
    g.disc(16, 24.5, 1.8, 1.8, 'O', 'o'); g.px([(16, 24)], 'W')   # the Bitcoin heart glowing in the ribs
    for x in (11, 13, 19, 21): g.line(x, 27, x, 30, 'B')     # leg bones
    g.px([(11, 30), (13, 30), (19, 30), (21, 30)], 'v')     # hooves
    if elder: g.px([(10, 24), (22, 24), (10, 26), (22, 26)], 'b'); g.px([(16, 24)], 'f')
def minerat(g, elder=False):
    """Mine Rat (Jake Dec 1 2026, the viral "rats in the mines" meme): a sooty grey rat in a yellow miner's helmet with a headlamp,
    buck teeth and a smug grin, hugging a glowing lump of coal ("coal for your booty hole"). Elder: pickaxe over the shoulder, brighter lamp."""
    g.line(23, 28, 28, 27, 'p'); g.line(28, 27, 30, 24, 'p'); g.line(30, 24, 29, 21, 'p')      # long pink tail
    g.disc(16, 24.5, 7.5, 6, 'G', 'g')                                                      # body
    g.disc(16, 25.5, 4.6, 4, 'B')                                                           # pale belly
    for sx in (-1, 1):
        g.disc(16 + sx * 8, 9.5, 3.4, 3.4, 'G', 'g'); g.disc(16 + sx * 8, 9.8, 2, 2, 'p')    # big round ears
    g.disc(16, 13.5, 7, 6, 'G', 'g')                                                        # head
    g.poly([(11, 15), (21, 15), (19, 19.5), (16, 21), (13, 19.5)], 'G')                     # pointy snout
    g.poly([(16, 16), (21, 15), (19, 19.5), (16, 21)], 'g')
    g.disc(16, 8.6, 6.2, 3.6, 'H', 'h'); g.rect(9, 10, 23, 10, 'h')                          # miner's helmet + brim
    g.disc(16, 7.6, 1.7, 1.7, 'L'); g.px([(16, 7)], 'W')                                       # headlamp
    if elder: g.line(16, 6, 14, 1, 'Y'); g.line(16, 6, 18, 1, 'Y'); g.line(16, 6, 16, 0, 'Y')  # lamp beam
    g.rect(11, 12, 14, 14, 'E'); g.rect(18, 12, 21, 14, 'E'); g.rect(13, 13, 14, 14, 'P'); g.rect(20, 13, 21, 14, 'P')   # smug half-lidded side-eye
    g.line(11, 12, 14, 12, 'k'); g.line(18, 12, 21, 12, 'k')
    g.px([(15, 19), (16, 19)], 'p')                                                        # nose
    g.px([(14, 20), (15, 21), (16, 21), (17, 20)], 'm'); g.px([(15, 22), (16, 22)], 'W')    # grin + buck teeth
    g.px([(10, 15), (12, 17), (21, 16), (19, 22), (13, 26)], 'k')                           # soot smudges
    for sx in (-1, 1): g.line(16 + sx * 3, 18, 16 + sx * 7, 17, 'w')                         # whiskers
    g.disc(16, 24, 3.6, 3, 'K'); g.px([(15, 23), (17, 25), (14, 25)], 'F'); g.px([(16, 24)], 'f')   # glowing coal lump held to the chest
    g.disc(12, 24.5, 1.6, 1.4, 'p'); g.disc(20, 24.5, 1.6, 1.4, 'p')                        # little paws on the coal
    g.rect(11, 30, 13, 30, 'p'); g.rect(19, 30, 21, 30, 'p')                                # feet
    if elder:
        g.line(3, 29, 6, 13, 'T'); g.line(4, 29, 7, 13, 'T'); g.poly([(1, 13), (6, 11), (11, 13), (6, 14)], 'S')   # pickaxe
        g.px([(13, 24), (19, 23)], 'F')

# shared Frozen Egg with a hint of what is inside
def egg(g, hint):
    for y in range(N):
        for x in range(N):
            dx = (x + 0.5 - 16) / 9.5; dy = (y + 0.5 - 19) / (12 if y < 19 else 9.5); r = dx * dx + dy * dy
            if r <= 1:
                l = 0.55 - 0.35 * dx - 0.35 * dy + 0.2 * (1 - r)
                g.k[y][x] = 'z' if l > 0.75 else 'Z' if l > 0.35 else 'x'
    for (x, y) in [(10, 13), (11, 14), (11, 15), (12, 16), (21, 22), (22, 21), (22, 23), (23, 20)]: g.k[y][x] = 'W'
    for y in range(8, 30):
        if g.k[y][16] != '.': g.k[y][15] = 'R'; g.k[y][16] = 'r'
    for (x, y) in [(13, 6), (14, 6), (17, 6), (18, 6), (13, 7), (14, 7), (15, 7), (16, 7), (17, 7), (18, 7)]: g.k[y][x] = 'R'
    # the hint frozen in the ice
    if hint == 'santa': g.px([(12, 18), (13, 18), (12, 19), (13, 19), (19, 18), (20, 18), (19, 19), (20, 19)], 'R')       # red mittens pressed to the ice
    if hint == 'snowman': g.px([(18, 19), (19, 19), (20, 19), (21, 20)], 'O')                                                     # a carrot nose
    if hint == 'reindeer': g.px([(11, 17), (12, 16), (12, 15), (20, 17), (19, 16), (19, 15)], 'A'); g.px([(16, 21)], 'R')    # antlers + red nose
    if hint == 'minerat': g.px([(13, 17), (14, 17), (15, 17), (16, 17), (17, 17), (18, 17)], 'Y'); g.px([(15, 16), (16, 16)], 'Y'); g.px([(19, 20), (20, 20)], 'K'); g.px([(20, 21)], 'F')   # helmet + a coal bit

PETS = {
    'santa': (santa, {'n': '#1c1220', 'S': '#f6c9a8', 's': '#e0a582', 'R': '#d8202f', 'r': '#9c1424', 'W': '#f7f7fb', 'w': '#c9cfdc', 'K': '#26202a', 'Y': '#ffd23f', 'E': '#1c1220', 'c': '#f08c8c', 'm': '#8a2a2a', 'B': '#8a5a34', 'b': '#5e3a1e', 'G': '#2f8f4f'},
              {'skin': 'Ss', 'suit': 'Rr'}),
    'snowman': (snowman, {'n': '#1c1220', 'W': '#f4f8ff', 'w': '#b9c9e2', 'K': '#1c1820', 'k': '#3a3440', 'E': '#1c1820', 'O': '#ff8a1c', 'o': '#c65a0a', 'R': '#d8202f', 'D': '#d8202f', 'd': '#9c1424', 'T': '#6b4628', 'G': '#2f8f4f', 'Y': '#e0b35a', 'y': '#a87c2c'},
                {'skin': 'Ww', 'suit': 'Dd'}),
    'softreindeer': (reindeer, {'n': '#1c1220', 'T': '#eee6d2', 't': '#c4b89c', 'k': '#241a22', 'A': '#9a6232', 'a': '#6a3e1c', 'R': '#ff2a3a', 'E': '#ffd0a0', 'P': '#ff2a3a', 'O': '#f7931a', 'o': '#b86a0c', 'W': '#ffffff', 'B': '#e2d8c0', 'b': '#b0a486', 'v': '#4a3a30', 'f': '#ffd23f'},
                     {'skin': 'Tt', 'suit': 'Bb'}),
    'minerat': (minerat, {'n': '#1c1220', 'G': '#8a8790', 'g': '#5f5c68', 'B': '#c9c3cc', 'p': '#f2a0b4', 'H': '#f2c230', 'h': '#b88a14', 'L': '#fff6b0', 'Y': '#fff2a0', 'W': '#ffffff',
                         'E': '#ffffff', 'P': '#1c1220', 'm': '#5a1e2a', 'k': '#3a3640', 'w': '#d8d4dc', 'K': '#2a262e', 'F': '#ff7a1a', 'f': '#ffd23f', 'T': '#7a4e2a', 'S': '#a8b0bc'},
                {'skin': 'Gg', 'suit': 'Hh'}),
}
EGGPAL = {'Y': '#f2c230', 'z': '#e8f6ff', 'Z': '#9fd2f6', 'x': '#5a9ad8', 'W': '#ffffff', 'R': '#e22238', 'r': '#a8142a', 'A': '#9a6232', 'O': '#ff8a1c', 'K': '#2a262e', 'F': '#ff7a1a'}
SCALE = {1: 0.58, 2: 0.78, 3: 1.0}

out = {}
for pid, (fn, pal, sets) in PETS.items():
    st = {}
    g = G(); egg(g, 'reindeer' if pid == 'softreindeer' else pid); st[0] = g.outline().rows()
    for s in (1, 2, 3):
        g = G(SCALE[s]); fn(g); st[s] = g.outline().rows()
    g = G(); fn(g, elder=True); st[4] = g.outline().rows()
    pal2 = dict(pal); pal2.update({k: v for k, v in EGGPAL.items() if k not in pal2 or k in 'zZx'})
    out[pid] = {'grids': st, 'pal': pal2, 'egg': {k: EGGPAL[k] for k in EGGPAL}, 'skin': sets['skin'], 'suit': sets['suit']}

# preview sheet (stages 0..5; the Mythic is the Elder pose, its aura comes from js/mythic-sig.js)
def paint(rows, pal, rim=False):
    a = np.zeros((N, N, 4), np.uint8); a[..., :3] = (29, 43, 83); a[..., 3] = 255
    for y in range(N):
        for x in range(N):
            k = rows[y][x]
            if k == '.':
                if rim and any(0 <= y + dy < N and 0 <= x + dx < N and rows[y + dy][x + dx] == 'n' for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0))): a[y, x, :3] = (255, 201, 60)
                continue
            h = pal.get(k, '#ff00ff'); a[y, x, :3] = tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
    return a
K = 6; sheet = Image.new('RGBA', (6 * (N * K + 6) + 6, 4 * (N * K + 6) + 6), (34, 34, 46, 255))
for i, (pid, d) in enumerate(out.items()):
    for s in range(6):
        rows = d['grids'][min(s, 4)]; pal = dict(d['pal']); pal.update(d['egg'] if s == 0 else {})
        im = Image.fromarray(paint(rows, pal, rim=False), 'RGBA').resize((N * K, N * K), Image.NEAREST)
        sheet.paste(im, (6 + s * (N * K + 6), 6 + i * (N * K + 6)))
sheet.save(PREV)
json.dump(out, open(OUTJS, 'w'))
print('ok')
