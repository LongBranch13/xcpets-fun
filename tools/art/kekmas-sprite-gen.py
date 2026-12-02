"""Kekmas pet sprites: Santa Claus, Snowman, Softwar Reindeer, Mine Rat, and the top burner 1 of 1s (Abominable Snowman, Sasquatch, Grey Pepe). 6 stages (Egg .. Mythic) of 32x32 key grids,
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
    """Santa Claus, the 1 of 1 (Jake Dec 1 2026: "santa and snowman need to look more powerful"): broad shoulders, big arms with fists at his
    hips, a wide stance in black boots, a heavy belt with a gold buckle, stern white brows over a fierce stare and a huge beard.
    Elder: gold epaulettes, a gold star on his hat and a candy-cane staff."""
    g.rect(7, 26, 13, 27, 'r'); g.rect(19, 26, 25, 27, 'r')                     # legs
    g.rect(6, 28, 13, 30, 'K'); g.rect(19, 28, 26, 30, 'K'); g.px([(7, 28), (20, 28)], 'k')   # wide boots
    g.poly([(4, 14), (28, 14), (25, 26), (7, 26)], 'R'); g.poly([(22, 14), (28, 14), (25, 26), (21, 26)], 'r')   # broad torso
    for sx in (-1, 1):                                                          # big arms, fists at the hips
        g.disc(16 + sx * 11.5, 16, 3.4, 3, 'R', 'r'); g.poly([(16 + sx * 9, 16), (16 + sx * 14.5, 16), (16 + sx * 13.5, 22), (16 + sx * 10, 22)], 'R')
        g.disc(16 + sx * 11.5, 23, 2.4, 2.2, 'W', 'w')                          # white glove fists
    g.rect(15, 14, 17, 26, 'W')                                                 # fur trim down the front
    g.rect(7, 22, 25, 24, 'K'); g.rect(14, 21, 18, 25, 'Y'); g.rect(15, 22, 17, 24, 'K'); g.px([(16, 23)], 'Y')   # heavy belt + gold buckle
    g.disc(16, 10, 6.6, 5.4, 'S', 's')                                         # face
    g.poly([(8, 11), (24, 11), (23, 18), (19, 22), (16, 23), (13, 22), (9, 18)], 'W'); g.poly([(16, 12), (24, 11), (23, 18), (19, 22), (16, 23)], 'w')   # huge beard
    g.disc(16, 12.4, 4.4, 1.4, 'W', 'w')                                       # moustache
    g.rect(9, 4, 23, 6, 'W')                                                    # hat brim
    g.poly([(9.5, 4), (22.5, 4), (20, 1), (16, 0), (12, 1)], 'R'); g.poly([(18, 1), (22.5, 4), (20.5, 4)], 'r')
    g.poly([(16, 0), (22, 0), (26, 3), (24, 4), (20, 1)], 'R'); g.disc(26, 3.5, 1.7, 1.7, 'W', 'w')   # flopped tip + pom
    g.line(11, 7, 14, 8, 'W'); g.line(21, 7, 18, 8, 'W')                       # stern white brows
    g.px([(12, 9), (13, 9), (19, 9), (20, 9)], 'E'); g.px([(13, 9), (19, 9)], 'P')   # fierce stare
    g.px([(10, 11), (22, 11)], 'c'); g.px([(15, 11), (16, 11)], 'c')            # cheeks + nose
    g.px([(15, 14), (16, 14), (17, 14)], 'm')                                   # set mouth in the beard
    if elder:
        for sx in (-1, 1): g.rect(16 + sx * 12 - 2, 13, 16 + sx * 12 + 2, 13, 'Y'); g.px([(16 + sx * 12 - 1, 14), (16 + sx * 12 + 1, 14)], 'Y')   # gold epaulettes
        g.px([(16, 1), (15, 2), (16, 2), (17, 2)], 'Y')                         # gold star on the hat
        g.line(30, 9, 30, 29, 'W'); g.px([(30, 11), (30, 15), (30, 19), (30, 23), (30, 27)], 'R'); g.px([(29, 8), (28, 8), (27, 9), (27, 10)], 'W'); g.px([(28, 8)], 'R')   # candy-cane staff
def snowman(g, elder=False):
    """Snowman: a three-ball SNOW GOLEM (Jake: "a 3 tiered snowman", "need to look more powerful"): thick branch arms flexed up with icicles, angry brows over glowing ice-blue eyes, a jagged grin, carrot nose, top hat, red scarf. Elder: an icicle crown on the hat
    brim and frost armour on the middle ball."""
    g.disc(16, 26.3, 9.6, 4.9, 'W', 'w')                    # bottom ball
    g.disc(16, 19.4, 7.8, 4.4, 'W', 'w')                    # middle ball (broad chest)
    g.disc(16, 11.8, 6.2, 5, 'W', 'w')                      # head
    for sx in (-1, 1):                                       # thick branch arms flexed up, twig fists
        g.line(16 + sx * 7, 19, 16 + sx * 11, 17, 'T'); g.line(16 + sx * 7, 20, 16 + sx * 11, 18, 'T'); g.line(16 + sx * 11, 17, 16 + sx * 13, 11, 'T'); g.line(16 + sx * 12, 18, 16 + sx * 14, 11, 'T')
        g.px([(16 + sx * 12, 10), (16 + sx * 14, 10), (16 + sx * 15, 11), (16 + sx * 13, 9)], 'T')
        g.px([(16 + sx * 10, 15), (16 + sx * 11, 14), (16 + sx * 14, 13), (16 + sx * 15, 12)], 'I'); g.px([(16 + sx * 12, 15), (16 + sx * 15, 14)], 'i')   # icicles hanging off the branch arms
    g.rect(10, 6, 22, 7, 'K'); g.rect(12, 0, 20, 5, 'K'); g.rect(12, 5, 20, 5, 'R'); g.px([(13, 1), (13, 2), (13, 3)], 'k')   # top hat + red band
    g.px([(12, 9), (13, 9), (14, 10), (20, 9), (19, 9), (18, 10)], 'K')   # angry brows
    g.px([(13, 11), (14, 11), (18, 11), (19, 11)], 'E'); g.px([(14, 11), (18, 11)], 'P')   # glowing ice eyes
    g.px([(16, 12), (17, 12), (18, 12), (19, 13), (20, 13)], 'O'); g.px([(17, 13), (18, 13)], 'o')
    g.rect(13, 14, 19, 15, 'K'); g.px([(13, 14), (15, 14), (17, 14), (19, 14), (14, 15), (16, 15), (18, 15)], 'W')   # jagged snow-tooth grin
    g.rect(10, 16, 22, 16, 'D'); g.rect(19, 17, 20, 21, 'D'); g.px([(19, 19), (20, 21)], 'd')   # scarf
    g.px([(16, 18), (16, 21), (16, 25), (16, 28)], 'K')       # coal buttons
    if elder:
        g.px([(10, 8), (12, 8), (14, 8), (18, 8), (20, 8), (22, 8), (11, 9), (21, 9)], 'I')   # icicle crown hanging off the brim
        g.px([(10, 19), (11, 21), (21, 21), (22, 19), (12, 23), (20, 23)], 'i'); g.px([(10, 20), (22, 20)], 'I')   # frost armour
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
    g.px([(14, 13), (17, 13), (13, 14), (18, 14), (13, 15), (18, 15), (14, 16), (17, 16)], 'h'); g.px([(15, 13), (16, 13), (14, 14), (17, 14), (14, 15), (17, 15), (15, 16), (16, 16)], 'R')
    g.px([(15, 14), (16, 14), (15, 15), (16, 15)], 'Q')       # Rudolph's nose glowing in the nasal hole (Jake: "the nose on the deer should glow"), pulses (glow keys)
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

# ---------------------------------------------------------------- top burner 1 of 1s (adult frame)
def shag(g, cx, y0, y1, w0, w1, key, step=2):
    """jagged fur edge: a body polygon whose sides zig-zag"""
    L=[];R=[]
    n=int((y1-y0)/step)
    for i in range(n+1):
        y=y0+i*step; t=i/max(1,n); w=w0+(w1-w0)*t; j=(1.2 if i%2 else 0)
        L.append((cx-w-j,y)); R.append((cx+w+j,y))
    g.poly(L+R[::-1], key)
def hh(x, y, salt):
    v = (x * 374761393 + y * 668265263 + salt * 2246822519) & 0xffffffff; v = ((v ^ (v >> 13)) * 1274126177) & 0xffffffff; return v ^ (v >> 16)
def fur(g, base, dark, light=None, salt=0):
    """fur texture on every pixel of key `base` (grid space, so it works at every stage size): short 2-px strands in `dark`
    on a scattered pattern, and a `light` highlight on the top edge of each clump"""
    k = g.k; o = [r[:] for r in k]
    for y in range(N - 1):
        for x in range(N):
            if o[y][x] != base: continue
            h = hh(x, y, salt) % 100
            if h < 9 and o[y + 1][x] == base and (y < 2 or o[y - 2][x] == base): k[y][x] = dark; k[y + 1][x] = dark   # short hanging strand
            elif h < 13: k[y][x] = dark
            elif light and y > 0 and o[y - 1][x] in ('.', 'n') and h < 60: k[y][x] = light
def fringe(g, key, salt=0):
    """shaggy hair tips: grow single fur pixels out of the body edge on a scattered pattern"""
    k = g.k; o = [r[:] for r in k]
    for y in range(1, N - 2):
        for x in range(1, N - 1):
            if o[y][x] != '.': continue
            if hh(x, y, salt + 99) % 100 > 22: continue
            if o[y][x - 1] == key or o[y][x + 1] == key or o[y - 1][x] == key: k[y][x] = key

def yeti(g, elder=False):
    """TOP BURNER 1 OF 1 (Jake Dec 2 2026: "3 one of one pets. An abominable snowman, a sasquatch and a pepe Grey alien"; "They need more detail").
    Abominable Snowman: a huge white shaggy yeti roaring with both arms up, black claws, pale-blue face and chest skin, red eyes under an angry brow,
    fangs, icicle horns, frosty breath. Elder (= Mythic pose): frost spikes on the fur, a glowing ice crystal on the brow."""
    for sx in (-1,1):   # arms raised, big shaggy
        g.poly([(16+sx*8,14),(16+sx*12,13),(16+sx*15,6),(16+sx*13,4),(16+sx*10,9),(16+sx*7,11)],'W')
        g.poly([(16+sx*12,13),(16+sx*15,6),(16+sx*14,5),(16+sx*11,11)],'w')
        g.disc(16+sx*14,4.5,2,1.6,'C','c')                                        # palm skin
    shag(g,16,11,27,7,9,'W')                                                      # body
    g.poly([(19,12),(25,13),(25,27),(19,27)],'w')
    for x in (10,22): g.rect(x-2,27,x+2,29,'W'); g.rect(x-3,29,x+3,30,'C')        # legs + big blue feet
    g.disc(16,9,6.5,5.5,'W','w')                                                  # head fur
    fringe(g,'W',1); fringe(g,'w',2); fur(g,'W','v','W',3); fur(g,'w','v',None,4)   # shaggy texture
    g.disc(16,20.5,4.6,4.8,'C','c')                                               # pale blue chest skin
    g.px([(14,18),(15,18),(17,18),(18,18),(16,19),(16,21)],'c')                  # chest muscle lines
    for sx in (-1,1):
        g.px([(16+sx*12,2),(16+sx*14,1),(16+sx*16,2)],'K'); g.px([(16+sx*12,3),(16+sx*16,3)],'K')   # three black claws on each hand
    for x in (10,22): g.px([(x-3,30),(x-1,30),(x+1,30),(x+3,30)],'K')             # toe claws
    for sx in (-1,1): g.line(16+sx*5,5,16+sx*7,1,'I'); g.line(16+sx*6,5,16+sx*8,2,'i'); g.px([(16+sx*7,0)],'T')   # icicle horns with bright tips
    g.disc(16,10,4.6,3.8,'C','c')                                                 # blue face
    g.px([(12,8),(20,8)],'c'); g.px([(13,12),(19,12)],'c')                        # face creases
    g.line(11,7,14,8,'K'); g.line(21,7,18,8,'K')                                  # angry brow
    g.px([(12,9),(13,9),(19,9),(20,9)],'E'); g.px([(13,9),(19,9)],'P')            # glowing red eyes
    g.px([(15,10),(17,10)],'k')                                                   # nostrils
    g.rect(13,11,19,13,'M'); g.px([(14,12),(15,12),(16,12),(17,12),(18,12)],'m')  # roaring mouth + tongue
    g.px([(13,11),(14,11),(18,11),(19,11),(14,13),(18,13),(16,11)],'T')           # fangs
    g.px([(10,13),(9,14),(22,13),(23,14)],'I')                                    # frosty breath puffs
    if elder:
        g.px([(9,16),(23,16),(8,20),(24,20),(10,24),(22,24),(7,13),(25,13)],'I'); g.px([(9,15),(23,15),(8,19),(24,19)],'i')   # frost spikes on the fur
        g.px([(15,3),(16,2),(17,3),(16,4)],'I'); g.px([(16,3)],'T')               # glowing ice crystal on the brow
        g.px([(12,26),(20,26),(14,28),(18,28)],'i')                               # frozen shards round the feet
def sasquatch(g, elder=False):
    """Sasquatch (TOP BURNER 1 OF 1): a tall shaggy red-brown ape caught mid-stride like the famous blurry photo, one arm swinging forward and one back,
    glancing at you under a heavy brow, leathery face and chest, big hands, huge bare feet, a twig and leaf stuck in his fur.
    Elder (= Mythic pose): a glowing green forest crystal on a cord and glowing runes in the fur."""
    shag(g,16,11,25,6.5,8,'B')                                                    # torso
    g.poly([(17,12),(23.5,13),(23.5,25),(17,25)],'b')
    g.poly([(9,13),(6,15),(4,22),(6,23),(8,18),(10,16)],'B')                      # left arm swinging forward
    g.poly([(23,13),(26,15),(28,21),(26,22),(24,18),(22,16)],'b')                 # right arm swinging back
    g.poly([(10,24),(15,24),(12,28),(8,28)],'B'); g.poly([(17,24),(22,24),(23,28),(19,28)],'b')   # striding legs
    g.disc(16,8.8,5.6,5.2,'B','b'); g.px([(14,3),(16,3),(18,3),(15,3)],'B')        # big shaggy head
    fringe(g,'B',5); fringe(g,'b',6); fur(g,'B','b','H',7); fur(g,'b','D',None,8)  # shaggy texture
    g.disc(5,23.5,1.9,1.7,'F','f'); g.px([(4,25),(5,25),(6,25)],'f')              # big hand + fingers
    g.disc(27,22.5,1.9,1.7,'F','f'); g.px([(26,24),(27,24),(28,24)],'f')
    g.poly([(7,27),(13,27),(14,29),(13,31),(1,31),(1,29.5),(4,28.5)],'F'); g.poly([(18,27),(24,27),(28,28.5),(31,29.5),(31,31),(19,31),(18,29)],'F')   # HUGE bare feet (Jake: "Sasquatch needs big feet")
    g.px([(1,29),(3,29),(5,29),(28,29),(30,29),(26,28)],'F'); g.line(2,30,12,30,'f'); g.line(19,30,30,30,'f'); g.px([(2,29),(4,29),(29,29),(31,29)],'f')   # big toes + sole shadow
    g.disc(16,18.5,2.8,2.4,'F','f')                                               # leathery chest
    g.disc(16.5,10.4,4.2,3.2,'F','f')                                             # face
    g.rect(12,7,21,8,'b'); g.px([(13,7),(16,7),(19,7)],'k')                       # heavy brow
    g.px([(13,9),(14,9),(18,9),(19,9)],'E'); g.px([(14,9),(19,9)],'P')            # side glance
    g.px([(16,11),(17,11)],'k'); g.px([(13,11),(20,11)],'f')                      # nostrils + cheek folds
    g.line(14,13,19,13,'m'); g.px([(15,12),(18,12)],'f')                          # flat mouth
    g.line(20,3,23,1,'T'); g.px([(23,0),(24,1)],'L'); g.px([(22,2)],'L')           # twig with a leaf stuck in his hair
    g.px([(10,17),(11,18)],'L')                                                   # a leaf on his shoulder
    if elder:
        g.px([(15,16),(16,15),(17,16),(16,17)],'G'); g.line(12,14,16,15,'g'); g.line(16,15,20,14,'g')   # glowing green crystal on a cord
        for (x,y) in [(10,14),(22,15),(11,21),(21,22),(9,19),(23,19)]: g.px([(x,y)],'G')                  # glowing forest runes in the fur
        g.px([(5,21),(27,20)],'G')
def greypepe(g, elder=False):
    """Grey Pepe (TOP BURNER 1 OF 1): Pepe's wide head with the two eye bulges on top and his big red lips, but grey alien skin, huge black almond eyes
    with two shines, forehead wrinkles and cheek lines; a skinny body in a silver flight suit (collar, chest badge, belt with a glowing gem, gloves, boots)
    holding a ray gun. Elder (= Mythic pose): his flying saucer hovers over his head."""
    g.rect(13,21,19,26,'S'); g.rect(17,21,19,26,'s')                              # thin silver suit
    g.px([(13,21),(19,21),(14,21),(18,21)],'s')                                   # collar
    g.px([(15,22),(15,23)],'Q'); g.px([(14,22)],'q')                              # chest badge (a tiny green saucer)
    g.rect(13,24,19,24,'k'); g.px([(16,24)],'Q')                                  # belt + glowing gem
    g.px([(16,25),(16,26)],'s')                                                   # suit seam
    g.rect(13,27,14,29,'S'); g.rect(18,27,19,29,'S'); g.px([(14,27),(19,27)],'s') # legs
    g.rect(12,30,15,30,'K'); g.rect(17,30,20,30,'K'); g.px([(12,29),(20,29)],'K') # boots
    g.line(12,22,9,26,'A'); g.px([(9,27),(8,27),(10,27)],'K')                     # skinny arm + glove
    g.line(20,22,22,24,'A'); g.px([(22,25)],'K')                                  # gun arm + glove
    g.rect(22,23,27,24,'S'); g.rect(23,22,25,22,'s'); g.px([(27,23),(28,23)],'Q'); g.px([(23,25),(24,25)],'K'); g.px([(25,24)],'Q')   # ray gun
    g.disc(16,13,9.5,6.5,'A','a')                                                 # wide pepe head
    for sx in (-1,1): g.disc(16+sx*5,7.5,4.6,4,'A','a')                           # the two eye bulges on top
    g.px([(14,9),(15,9),(17,9),(18,9)],'a'); g.px([(13,4),(19,4)],'a')            # forehead wrinkles
    for sx in (-1,1):                                                             # huge black almond eyes in the bulges, two shines each
        g.poly([(16+sx*1.5,8),(16+sx*7,5.5),(16+sx*8.8,8),(16+sx*5.5,11.5)],'E'); g.px([(16+sx*6,7)],'P'); g.px([(16+sx*3,9)],'W')
    g.px([(8,13),(24,13),(9,14),(23,14)],'a')                                     # cheek lines
    g.px([(15,12),(17,12)],'k')                                                   # nose slits
    g.poly([(7,15),(25,15),(23,18),(16,19),(9,18)],'L'); g.line(8,16,24,16,'l'); g.px([(10,15),(13,15),(19,15),(22,15)],'h')   # big red pepe lips + shine
    g.px([(16,18),(15,18),(17,18)],'l')
    g.rect(14,19,18,20,'A'); g.px([(14,20),(18,20)],'a')                          # neck
    if elder:
        g.poly([(6,2),(26,2),(23,4.5),(9,4.5)],'S'); g.line(7,3,25,3,'s'); g.disc(16,1.6,4,1.6,'Q'); g.px([(15,0),(16,0)],'P')   # saucer hovering above
        g.px([(9,3),(13,3),(16,3),(19,3),(23,3)],'Y')
        g.px([(12,5),(20,5),(16,5)],'Q')                                          # tractor beam sparks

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
    if hint == 'yeti': g.px([(12, 18), (13, 18), (19, 18), (20, 18)], 'E'); g.px([(11, 15), (12, 14), (21, 15), (20, 14)], 'I')   # red eyes + ice horns in the ice
    if hint == 'sasquatch': g.px([(12, 22), (13, 22), (12, 23), (13, 24), (12, 25), (18, 17), (19, 17), (18, 18), (19, 19), (18, 20)], 'K')   # two big footprints
    if hint == 'greypepe': g.px([(12, 18), (13, 18), (13, 19), (19, 18), (20, 18), (19, 19)], 'Q'); g.px([(12, 22), (13, 23), (14, 23), (15, 23), (16, 23), (17, 23), (18, 23), (19, 22)], 'L')   # glowing eyes + red lips
    if hint == 'minerat': g.px([(13, 17), (14, 17), (15, 17), (16, 17), (17, 17), (18, 17)], 'Y'); g.px([(15, 16), (16, 16)], 'Y'); g.px([(19, 20), (20, 20)], 'K'); g.px([(20, 21)], 'F')   # helmet + a coal bit

PETS = {
    'santa': (santa, {'n': '#1c1220', 'P': '#3a7ad8', 'k': '#4a4250', 'S': '#f6c9a8', 's': '#e0a582', 'R': '#d8202f', 'r': '#9c1424', 'W': '#f7f7fb', 'w': '#c9cfdc', 'K': '#26202a', 'Y': '#ffd23f', 'E': '#1c1220', 'c': '#f08c8c', 'm': '#8a2a2a', 'B': '#8a5a34', 'b': '#5e3a1e', 'G': '#2f8f4f'},
              {'skin': 'Ss', 'suit': 'Rr'}),
    'snowman': (snowman, {'n': '#1c1220', 'W': '#f4f8ff', 'w': '#b9c9e2', 'K': '#1c1820', 'k': '#3a3440', 'E': '#4fd8ff', 'O': '#ff8a1c', 'o': '#c65a0a', 'R': '#d8202f', 'D': '#d8202f', 'd': '#9c1424', 'T': '#6b4628', 'G': '#2f8f4f', 'Y': '#e0b35a', 'y': '#a87c2c', 'I': '#bfeaff', 'i': '#5aa8e0', 'P': '#e8fbff'},
                {'skin': 'Ww', 'suit': 'Dd'}),
    'softreindeer': (reindeer, {'n': '#1c1220', 'T': '#eee6d2', 't': '#c4b89c', 'k': '#241a22', 'A': '#9a6232', 'a': '#6a3e1c', 'R': '#ff2a3a', 'Q': '#fff0e0', 'h': '#f2a08c', 'E': '#ffd0a0', 'P': '#ff2a3a', 'O': '#f7931a', 'o': '#b86a0c', 'W': '#ffffff', 'B': '#e2d8c0', 'b': '#b0a486', 'v': '#4a3a30', 'f': '#ffd23f'},
                     {'skin': 'Tt', 'suit': 'Bb'}),
    'minerat': (minerat, {'n': '#1c1220', 'G': '#8a8790', 'g': '#5f5c68', 'B': '#c9c3cc', 'p': '#f2a0b4', 'H': '#f2c230', 'h': '#b88a14', 'L': '#fff6b0', 'Y': '#fff2a0', 'W': '#ffffff',
                         'E': '#ffffff', 'P': '#1c1220', 'm': '#5a1e2a', 'k': '#3a3640', 'w': '#d8d4dc', 'K': '#2a262e', 'F': '#ff7a1a', 'f': '#ffd23f', 'T': '#7a4e2a', 'S': '#a8b0bc'},
                {'skin': 'Gg', 'suit': 'Hh'}),
    'yeti': (yeti, {'n':'#141a26','W':'#f2f6ff','w':'#a9bfdc','v':'#c9d8ee','k':'#22344e','C':'#7fb2e5','c':'#4f86c0','K':'#141a26','E':'#ff3a3a','P':'#ffe6a0','M':'#3a0f1c','m':'#a3243a','T':'#ffffff','I':'#bff0ff','i':'#58b8f0'},
             {'skin': 'Cc', 'suit': 'Ww'}),
    'sasquatch': (sasquatch, {'n':'#1a120c','D':'#3e2212','B':'#8a4f2a','b':'#5a3018','H':'#a86a3a','T':'#6b4628','L':'#5fae3a','F':'#3a2618','f':'#24170e','E':'#ffffff','P':'#1a120c','k':'#120c08','m':'#120c08','G':'#6dff7a','g':'#c9b38a'},
                  {'skin': 'Ff', 'suit': 'Bb'}),
    'greypepe': (greypepe, {'n':'#121418','A':'#a3b3a0','a':'#6f8270','q':'#3aa860','h':'#ff7a7a','k':'#3a3e4a','K':'#0b0c10','E':'#0b0c10','P':'#e8ffef','W':'#e8ffef','L':'#d83a3a','l':'#8f1e26','S':'#c8ccd6','s':'#868c9a','Q':'#5dff8a','Y':'#ffd23f'},
                 {'skin': 'Aa', 'suit': 'Ss'}),
}
EGGPAL = {'Y': '#f2c230', 'z': '#e8f6ff', 'Z': '#9fd2f6', 'x': '#5a9ad8', 'W': '#ffffff', 'R': '#e22238', 'r': '#a8142a', 'A': '#9a6232', 'O': '#ff8a1c', 'K': '#2a262e', 'F': '#ff7a1a'}
SCALE = {1: 0.58, 2: 0.78, 3: 1.0}
# the top burner 1 of 1 eggs: gold ribbon (a gift, not a Frozen Egg), each its own shell
EGG_OWN = {'yeti': {'R': '#ffd23f', 'r': '#c98a00', 'E': '#ff3a3a', 'I': '#ffffff'},
           'sasquatch': {'z': '#c9b38a', 'Z': '#7a8a4a', 'x': '#4a5a2a', 'R': '#ffd23f', 'r': '#c98a00', 'K': '#2a1a10', 'W': '#e8e0c0'},
           'greypepe': {'z': '#eef2f8', 'Z': '#a8b0c0', 'x': '#646c7c', 'R': '#ffd23f', 'r': '#c98a00', 'Q': '#5dff8a', 'L': '#d83a3a', 'W': '#ffffff'}}

out = {}
for pid, (fn, pal, sets) in PETS.items():
    st = {}
    g = G(); egg(g, 'reindeer' if pid == 'softreindeer' else pid); st[0] = g.outline().rows()
    for s in (1, 2, 3):
        g = G(SCALE[s]); fn(g); st[s] = g.outline().rows()
    g = G(); fn(g, elder=True); st[4] = g.outline().rows()
    pal2 = dict(pal); pal2.update({k: v for k, v in EGGPAL.items() if k not in pal2 or k in 'zZx'})
    eg = {k: EGGPAL[k] for k in EGGPAL}; eg.update(EGG_OWN.get(pid, {}))
    if pid in EGG_OWN: pal2.update({k: v for k, v in eg.items() if k in 'zZx'})
    out[pid] = {'grids': st, 'pal': pal2, 'egg': eg, 'skin': sets['skin'], 'suit': sets['suit']}
    if pid == 'softreindeer': out[pid]['glow'] = {'h': '#ff5a4a', 'Q': '#ffffff', 'R': '#ff4a3a'}   # frames 1 and 3: the nose glow pulses brighter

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
K = 6; sheet = Image.new('RGBA', (6 * (N * K + 6) + 6, len(out) * (N * K + 6) + 6), (34, 34, 46, 255))
for i, (pid, d) in enumerate(out.items()):
    for s in range(6):
        rows = d['grids'][min(s, 4)]; pal = dict(d['pal']); pal.update(d['egg'] if s == 0 else {})
        im = Image.fromarray(paint(rows, pal, rim=False), 'RGBA').resize((N * K, N * K), Image.NEAREST)
        sheet.paste(im, (6 + s * (N * K + 6), 6 + i * (N * K + 6)))
sheet.save(PREV)
json.dump(out, open(OUTJS, 'w'))
print('ok')
