"""THE FURNACE + burn ladder badges (Jake Dec 2 2026, rewards A, B, D for the biggest burners). Display only.
   python3 tools/art/furnace-badges.py   -> img/badges/{the-furnace,burn-sun-eater,burn-wildfire,burn-torch,burn-kindling}.png + img/furnace-statue.png
Frames are the existing badge octagon (img/badges/first-win.png) recoloured by rarity; icons drawn by hand on the 32x32 grid."""
import os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
B = lambda *p: os.path.join(ROOT, *p)
RAR = {'common': (154, 163, 181), 'uncommon': (79, 209, 139), 'rare': (79, 157, 255), 'legendary': (255, 201, 60)}
FILL = (24, 19, 39, 255)
C = {'k': (0, 0, 0), 'r': (196, 40, 28), 'o': (255, 122, 26), 'y': (255, 201, 60), 'w': (255, 244, 200), 'b': (122, 72, 34), 'd': (74, 42, 18),
     'g': (92, 92, 108), 'G': (60, 60, 74), 's': (150, 150, 166), 'S': (200, 200, 214), 'p': (255, 150, 60), 'm': (120, 20, 20), 'T': (255, 255, 255)}

def frame(rar):
    im = Image.open(B('img/badges/first-win.png')).convert('RGBA'); px = im.load(); src = RAR['common']
    for y in range(32):
        for x in range(32):
            if px[x, y][:3] == src: px[x, y] = RAR[rar] + (255,)
    seen, st = set(), [(16, 16)]
    while st:                                   # the inside of the octagon: everything reached from the middle without crossing the coloured ring
        x, y = st.pop()
        if (x, y) in seen or not (0 <= x < 32 and 0 <= y < 32) or px[x, y][:3] == RAR[rar]: continue
        seen.add((x, y)); st += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    for (x, y) in seen: px[x, y] = FILL
    for (x, y) in seen:                         # the thin black ring inside the colour, as on every badge
        if any(0 <= x + a < 32 and 0 <= y + b < 32 and px[x + a, y + b][:3] == RAR[rar] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))): px[x, y] = (0, 0, 0, 255)
    return im

def draw(im, rows, ox, oy):
    px = im.load()
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c != '.': px[ox + i, oy + j] = C[c] + (255,)

FLAME = ['....r....', '...ro....', '...rorr..', '..roooor.', '..rooyor.', '.rooyyoor', '.royywyor', '.royywwyr', '..rywwyr.', '...rrrr..']
ICONS = {
 'burn-kindling': ['......r.....', '.....ro.....', '....roor....', '....royr....', '...royyor...', '...rywwyr...', '..dbrrrrbd..', '.dbbdbbdbbd.', 'dbd.dbbd.dbd', 'bd...dd...db'],
 'burn-torch': ['...r.r...', '..rorr.r.', '..rooor..', '.rooyyor.', '.royywyr.', '..rywwr..', '..kyyyk..', '...kbk...', '...bdb...', '...bdb...', '...bdb...', '...bdb...', '...bdb...', '...kdk...'],
 'burn-wildfire': ['..r.....r.....r..', '.ro....ro....ro..', '.ror..roor..rorr.', 'rooor.rooor.roooo', 'royor.royyorroyor', 'royyorroyyoorroyy', 'rywyyorywwyyorywr', 'rywwyyrywwwyyrywr', '.rywwyyywwwwyywr.', '..rrrrrrrrrrrrr..'],
 'burn-sun-eater': ['.......o.......', '..o...yyy...o..', '....yyyyyyy....', '...yyyyyyyyy...', '..yywwyyyyyyy..', '.yywyyykyyyyyy.', '.yyyyyyyyymmmm.', 'oyyyyyyyymTTTT.', '.yyyyyyymmmm...', '.yyyyyyyyymro..', '..yyyyyyyyymm..', '...yyyyyyyyy...', '....yyyyyyy....', '..o...yyy...o..', '.......o.......'],
 'the-furnace': ['......r.r.....', '.....ror.r....', '.....roor.....', '...GGGGGGGG...', '..GsSsSsSsSG..', '..GsggggggsG..', '..GgkrorokgG..', '..GgkoyyokgG..', '..GgkywwykgG..', '..GgkrrrrkgG..', '..GsggggggsG..', '..GSsSsSsSsG..', '..GGGGGGGGGG..', '..Gg......gG..'],
}
RARITY = {'the-furnace': 'legendary', 'burn-sun-eater': 'legendary', 'burn-wildfire': 'rare', 'burn-torch': 'uncommon', 'burn-kindling': 'common'}

def badge(bid):
    im = frame(RARITY[bid]); rows = ICONS[bid]; h, w = len(rows), max(len(r) for r in rows)
    draw(im, rows, 16 - w // 2, 16 - h // 2 - (1 if h > 12 else 0)); return im

def statue():
    """the Hall of Fame statue: THE FURNACE on a stone pedestal, 48x48"""
    im = Image.new('RGBA', (48, 48), (0, 0, 0, 0)); fur = ICONS['the-furnace']
    big = Image.new('RGBA', (14, 14), (0, 0, 0, 0)); draw(big, fur, 0, 0); big = big.resize((28, 28), Image.NEAREST); im.paste(big, (10, 2), big)
    px = im.load()
    for y in range(30, 47):
        for x in range(8 if y < 33 else 11, 40 if y < 33 else 37):
            px[x, y] = C['S' if y in (30, 31) else 's' if (x + y // 3) % 7 else 'g'] + (255,)
    for x in range(14, 34): px[x, 36] = C['y'] + (255,); px[x, 40] = C['y'] + (255,)
    for y in range(36, 41): px[14, y] = C['y'] + (255,); px[33, y] = C['y'] + (255,)
    for y in range(48):                          # outline
        for x in range(48):
            if px[x, y][3] == 0 and any(0 <= x + a < 48 and 0 <= y + b < 48 and px[x + a, y + b][3] and px[x + a, y + b][:3] != (0, 0, 0) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))): px[x, y] = (0, 0, 0, 254)
    return im

if __name__ == '__main__':
    for bid in ICONS: badge(bid).save(B('img/badges', bid + '.png'))
    statue().save(B('img', 'furnace-statue.png')); print('ok', ', '.join(ICONS), '+ furnace-statue')
