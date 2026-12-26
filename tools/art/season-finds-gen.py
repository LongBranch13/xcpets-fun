"""Season 2-4 finds (DRAFT, Jake Dec 6 2026 "Start the art for Seasons 2-4"): the rare pets that could hide in each season's 690 eggs, like Season 1's
Santa / Snowman / Softwar Reindeer / Mine Rat. 6 stages (Egg .. Mythic) of 32x32 key grids, drawn with shapes in an adult frame (the G painter from
kekmas-sprite-gen.py) and scaled down for Hatchling / Juvenile; Elder adds a prop. Writes a JSON of grids + palettes and a preview sheet.
  python3 tools/art/season-finds-gen.py OUT.json PREVIEW.png"""
import sys, json, os, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'kekmas-sprite-gen.py')).read().split('# ---------------------------------------------------------------- pets')[0]
_argv = sys.argv; sys.argv = ['x', '/dev/null', '/dev/null']; exec(src.split('OUTJS, PREV')[0] + src.split('OUTJS, PREV = sys.argv[1], sys.argv[2]')[1]); sys.argv = _argv
OUT, PREV = sys.argv[1], sys.argv[2]

def eyes(g, l, r, y, w=2, look=1):
    """two eyes: white 'E' w px wide with a pupil 'P' on the look side"""
    for x0 in (l, r):
        g.rect(x0, y, x0 + w - 1, y + 1, 'E'); g.px([(x0 + (w - 1 if look > 0 else 0), y + 1)], 'P'); g.px([(x0 + (w - 1 if look > 0 else 0), y)], 'P')

# ================= SEASON 2: RUG SEASON =================
def djinn(g, elder=False):
    """Carpet Djinn (1 of 1): a big blue genie rising out of a smoke tail that pours from a rolled-up rug, arms crossed, gold cuffs, a topknot,
    a smug grin and a curled beard. Elder: a gold lamp floats by his shoulder and a ruby in his turban."""
    g.poly([(6, 27), (26, 27), (24, 31), (8, 31)], 'R'); g.rect(8, 28, 24, 28, 'Y'); g.rect(8, 30, 24, 30, 'r'); g.px([(5, 28), (5, 30), (27, 28), (27, 30)], 'F')  # rolled rug base
    g.poly([(13, 27), (19, 27), (21, 22), (11, 22)], 'b'); g.poly([(14, 24), (18, 24), (17, 27), (15, 27)], 'B')   # smoke tail
    g.poly([(5, 13), (27, 13), (23, 23), (9, 23)], 'B'); g.poly([(19, 13), (27, 13), (23, 23), (18, 23)], 'b')     # chest
    g.rect(7, 17, 25, 20, 'B'); g.rect(7, 19, 25, 20, 'b')                                                        # crossed arms
    g.line(8, 18, 24, 18, 'b'); g.rect(6, 17, 8, 20, 'Y'); g.rect(24, 17, 26, 20, 'Y')                            # gold cuffs
    g.disc(16, 9, 6.4, 5.4, 'B', 'b')                                                                              # head
    g.poly([(9, 6), (23, 6), (22, 2), (16, 0), (10, 2)], 'W'); g.poly([(16, 0), (23, 6), (22, 2)], 'w')           # turban
    g.px([(16, 0), (17, 0)], 'B'); g.line(16, 0, 19, -1, 'B')
    g.line(10, 7, 13, 8, 'k'); g.line(22, 7, 19, 8, 'k'); eyes(g, 11, 19, 8, 2, 1)
    g.px([(13, 12), (14, 13), (15, 13), (16, 13), (17, 13), (18, 12)], 'm'); g.px([(14, 12), (15, 12), (16, 12), (17, 12)], 'W')  # smug grin
    g.poly([(14, 14), (18, 14), (17, 17), (16, 18), (15, 17)], 'k'); g.px([(15, 18), (14, 18)], 'k')                # curled beard
    g.px([(9, 9), (23, 9)], 'Y')                                                                                   # gold earrings
    if elder: g.px([(16, 3), (15, 3), (17, 3), (16, 2)], 'R'); g.poly([(26, 6), (31, 6), (30, 9), (27, 9)], 'Y'); g.px([(29, 5), (30, 4)], 'b')
def rugdealer(g, elder=False):
    """Rug Dealer (Jake Dec 25 2026 "instead of rug puller, rug dealer"): a shady raccoon in a long tan trench coat flashed open to show rolled-up rugs
    hanging inside ("psst... wanna buy a rug?"), a low fedora, a bandit mask with side-eye and a smug grin. Elder: a gold chain and one more rug over his arm."""
    g.rect(10, 28, 13, 30, 'k'); g.rect(18, 28, 21, 30, 'k')                                                                     # legs
    g.poly([(5, 13), (27, 13), (29, 29), (3, 29)], 'T'); g.poly([(20, 13), (27, 13), (29, 29), (22, 29)], 't')                  # trench coat
    g.poly([(10, 14), (22, 14), (21, 28), (11, 28)], 'K')                                                                        # coat lining
    for i, x in enumerate((12, 15, 18)):                                                                                         # rugs hanging inside the coat
        c = 'RDY'[i]; g.rect(x, 15, x + 1, 26, c); g.px([(x, 17), (x + 1, 20), (x, 23)], 'Y' if c != 'Y' else 'R'); g.px([(x, 27), (x + 1, 27)], 'F')
    g.disc(3.5, 20, 1.6, 1.6, 'G'); g.disc(28.5, 20, 1.6, 1.6, 'G')                                                               # paws holding the coat open
    for sx in (-1, 1): g.poly([(16 + sx * 4, 6), (16 + sx * 8, 2), (16 + sx * 8, 7)], 'G')                                         # ears
    g.disc(16, 9.5, 7, 5, 'G', 'g'); g.poly([(12, 11), (20, 11), (16, 15)], 'W'); g.px([(16, 13)], 'k')                           # head, white muzzle, nose
    g.rect(10, 8, 14, 10, 'k'); g.rect(18, 8, 22, 10, 'k'); g.rect(15, 9, 17, 9, 'k')                                           # bandit mask
    g.rect(11, 9, 13, 9, 'E'); g.rect(19, 9, 21, 9, 'E'); g.px([(13, 9), (21, 9)], 'P')                                            # side-eye
    g.px([(14, 14), (15, 15), (16, 15), (17, 15), (18, 14)], 'm'); g.px([(18, 15)], 'Y')                                          # smug grin + gold tooth
    g.rect(7, 5, 25, 6, 'K'); g.rect(10, 1, 22, 5, 'K'); g.rect(10, 4, 22, 4, 'R')                                                # low fedora + band
    if elder: g.line(11, 14, 16, 17, 'Y'); g.line(21, 14, 16, 17, 'Y'); g.poly([(26, 21), (31, 18), (31, 22), (27, 24)], 'D'); g.px([(29, 20)], 'Y')
def bagholder(g, elder=False):
    """Bagholder: a sad brown bear hunched under two huge sacks (one on his back, one in each paw), droopy eyes, a single tear."""
    g.disc(16, 25, 8, 6, 'T', 't')                                                                                            # body
    g.disc(16, 26, 4.5, 3.6, 'B')                                                                                             # belly
    for sx in (-1, 1): g.disc(16 + sx * 8, 7, 2.4, 2.4, 'T', 't'); g.disc(16 + sx * 8, 7, 1.2, 1.2, 'B')                       # ears
    g.disc(16, 12.5, 7, 5.8, 'T', 't'); g.disc(16, 15.2, 3.2, 2.2, 'B'); g.px([(15, 14), (16, 14)], 'k')                       # head + muzzle + nose
    g.line(10, 10, 13, 11, 'k'); g.line(22, 10, 19, 11, 'k'); g.px([(12, 12), (13, 12), (19, 12), (20, 12)], 'E'); g.px([(12, 12), (20, 12)], 'P')   # droopy sad eyes
    g.px([(12, 13), (12, 14), (12, 15)], 'L')                                                                                  # tear
    g.px([(14, 17), (15, 16), (16, 16), (17, 17)], 'm')                                                                        # frown
    for sx in (-1, 1): g.disc(16 + sx * 11, 25, 4.2, 4.6, 'S', 's'); g.rect(16 + sx * 11 - 1, 20, 16 + sx * 11 + 1, 21, 's'); g.px([(16 + sx * 11, 25), (16 + sx * 11, 26)], 'Y')   # two big sacks, $ marks
    g.disc(16, 4, 5, 3, 'S', 's'); g.px([(16, 3), (16, 4)], 'Y')                                                               # a third sack balanced on his head
    g.rect(10, 30, 13, 30, 't'); g.rect(19, 30, 22, 30, 't')
    if elder: g.px([(10, 1), (11, 0), (21, 1), (22, 0), (23, 1)], 'L')                                                         # sweat drops: still holding
def mememan(g, elder=False):
    """Meme Man (Jake Dec 26 2026 "This is meme man, let's use him"; "Needs to resemble the original more, I like the suit option"): the smooth
    grey-beige 3D-render head of surreal memes, shaped like the original: a big round dome, the face turned three-quarters to the right, a long
    straight nose sticking out past the outline, deep-set small blue eyes under a heavy brow, hollow cheeks, a narrow chin and a tiny smirk, lit from
    the front-left with the right side in shade. Dark suit and red tie. Rug Season joke = STONKS: a green zigzag arrow shooting up behind him.
    Elder: the arrow crashes down red ("not stonks") and his tie turns gold."""
    col = 'G' if not elder else 'L'
    pts = [(1, 27), (5, 21), (8, 24), (12, 17)] if not elder else [(1, 14), (5, 19), (8, 16), (12, 23)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]): g.line(x0, y0, x1, y1, col); g.line(x0 + 1, y0, x1 + 1, y1, col)
    if not elder: g.poly([(10, 15), (15, 15), (13, 19)], 'G')
    else: g.poly([(10, 22), (15, 21), (12, 26)], 'L')
    g.poly([(7, 24), (25, 24), (27, 31), (5, 31)], 'K'); g.poly([(19, 24), (25, 24), (27, 31), (20, 31)], 'k')                     # dark suit
    g.poly([(13, 24), (19, 24), (16, 28)], 'W'); g.poly([(15, 25), (17, 25), (17, 30), (16, 31), (15, 30)], 'Y' if elder else 'R')   # shirt + tie
    g.poly([(13, 18), (20, 18), (21, 24), (12, 24)], 'b'); g.poly([(17, 18), (20, 18), (21, 24), (18, 24)], 'B')                  # tall neck (lit side right)
    g.poly([(14, 19), (21, 19), (20, 20), (15, 20)], 'n')                                                                         # shadow under the chin
    g.disc(15, 9, 6.6, 9, 'b')                                                                                                  # big rounded back of the head (shaded)
    g.poly([(14, 0), (19, 0), (22, 2), (23, 8), (24, 11), (23, 13), (23, 17), (21, 19), (17, 19), (14, 17), (12, 13)], 'B')        # face plane, lit
    g.poly([(15, 1), (20, 1), (22, 4), (21, 6), (16, 5)], 'J'); g.px([(21, 13), (22, 13), (22, 14)], 'J'); g.rect(17, 7, 19, 7, 'W')                          # forehead and cheek light
    g.line(14, 1, 13, 6, 'n'); g.line(13, 7, 12, 12, 'b')                                                                                                    # the crease where the side meets the face
    g.px([(10, 10), (10, 11)], 'n')                                                                                      # ear hollow
    g.rect(17, 7, 19, 7, 'W'); g.rect(22, 7, 23, 7, 'W'); g.px([(18, 7), (22, 7)], 'D'); g.px([(18, 6), (22, 6)], 'b')            # wide-set blue eyes, lids
    g.px([(17, 8), (18, 8), (22, 8)], 'b')                                                                                        # under-eye shade
    g.poly([(20, 8), (21, 8), (24, 12), (22, 12)], 'B'); g.line(20, 8, 22, 12, 'b'); g.px([(21, 12), (22, 12)], 'n'); g.px([(24, 11), (24, 12)], 'B')   # long nose out past the face
    g.px([(19, 15), (20, 15), (21, 15), (22, 14)], 'm')                                                                           # small closed smirk
    g.px([(20, 17), (21, 17)], 'b')                                                                                               # chin shade

def mort(g, elder=False):
    """Mort, the Cemetery caretaker (Jake Dec 25 2026: "First is mort from the cemetery"), as a pet: the same dark flat-brimmed hat, purple-grey coat,
    tan face, bushy grey moustache and glowing lantern as in the Cemetery scene. Rug Season joke: he sweeps the dirt under a rug with his broom.
    Elder: a shovel over his back."""
    g.poly([(1, 28), (14, 28), (13, 31), (0, 31)], 'R'); g.rect(1, 29, 13, 29, 'Y'); g.px([(0, 28), (0, 30), (14, 29)], 'F')            # rug at his feet
    g.poly([(3, 27), (6, 27), (7, 26), (2, 26)], 'b')                                                                                   # dirt being swept under it
    g.rect(13, 28, 16, 30, 'K'); g.rect(19, 28, 22, 30, 'K')                                                                            # boots
    g.poly([(10, 14), (25, 14), (26, 28), (9, 28)], 'C'); g.poly([(20, 14), (25, 14), (26, 28), (21, 28)], 'c')                          # long coat
    g.rect(16, 15, 17, 27, 'c'); g.px([(18, 18), (18, 22)], 'Y')                                                                        # buttons
    g.line(5, 27, 13, 16, 'b'); g.line(6, 27, 14, 16, 'b'); g.poly([(1, 25), (7, 25), (6, 28), (2, 28)], 'Y')                         # broom handle + straw head
    g.disc(12.5, 18, 2, 2, 'B')                                                                                                         # hand on the broom
    g.disc(17, 9.5, 6.2, 5.2, 'B', 'b')                                                                                                 # face
    g.rect(13, 8, 14, 9, 'k'); g.rect(20, 8, 21, 9, 'k'); g.px([(14, 8), (21, 8)], 'W')                                                  # tired beady eyes
    g.line(12, 7, 15, 7, 's'); g.line(19, 7, 22, 7, 's')                                                                                # bushy brows
    g.disc(17, 12.5, 4.6, 1.6, 'S', 's'); g.px([(17, 14)], 'm')                                                                         # big grey moustache
    g.rect(9, 4, 25, 5, 'K'); g.rect(12, 0, 22, 4, 'K'); g.rect(12, 3, 22, 3, 'k')                                                      # flat-brimmed hat
    g.line(26, 16, 26, 19, 'K'); g.rect(24, 19, 29, 26, 'K'); g.rect(25, 20, 28, 25, 'L'); g.rect(26, 21, 27, 23, 'l')                 # lantern
    g.disc(25, 17, 1.6, 1.6, 'B')                                                                                                       # hand on the lantern
    if elder: g.line(28, 2, 23, 14, 't'); g.line(29, 2, 24, 14, 't'); g.poly([(26, 0), (31, 0), (31, 4), (28, 5)], 'T')                 # shovel over his back
def rugcat(g, elder=False):
    """Persian Rug Cat: a fluffy cat whose whole coat IS a Persian rug: red with a gold diamond medallion, blue border, cream fringe tassels for a tail."""
    g.disc(16, 24, 9, 6.5, 'R', 'r')                                                                                           # fluffy body
    g.poly([(16, 19), (21, 24), (16, 29), (11, 24)], 'Y'); g.poly([(16, 21), (19, 24), (16, 27), (13, 24)], 'D'); g.px([(16, 24)], 'Y')   # medallion
    for x in range(8, 25, 2): g.px([(x, 18 if 10 < x < 22 else 19)], 'D')
    g.line(24, 26, 29, 22, 'F'); g.line(25, 27, 30, 23, 'f'); g.px([(30, 21), (31, 22), (29, 20)], 'F')                       # tassel tail
    g.disc(16, 11.5, 7.6, 6.2, 'R', 'r'); g.rect(9, 15, 23, 16, 'D')                                                            # head + blue border ruff
    for sx in (-1, 1): g.poly([(16 + sx * 3, 7), (16 + sx * 8, 1), (16 + sx * 8, 9)], 'R'); g.px([(16 + sx * 7, 4), (16 + sx * 7, 5)], 'p')   # ears
    g.px([(16, 7), (15, 8), (17, 8), (16, 9)], 'Y')                                                                              # forehead diamond
    g.rect(11, 10, 13, 11, 'E'); g.rect(19, 10, 21, 11, 'E'); g.px([(12, 10), (12, 11), (20, 10), (20, 11)], 'P')                 # green cat-slit eyes
    g.px([(16, 12)], 'p'); g.px([(15, 13), (17, 13)], 'm')
    for sx in (-1, 1): g.line(16 + sx * 4, 13, 16 + sx * 8, 13, 'F')                                                             # whiskers
    g.rect(10, 30, 13, 30, 'r'); g.rect(19, 30, 22, 30, 'r')
    if elder: g.disc(16, 2, 2, 1.4, 'Y'); g.px([(14, 1), (18, 1)], 'Y')                                                          # little gold crown

# ================= SEASON 3: LASER EYES =================
def laserbull(g, elder=False):
    """Laser Bull (1 of 1): a huge golden bull, wide horns, nose ring, a heaving chest, and red LASER EYES firing out both sides."""
    for x in (8, 12, 19, 23): g.rect(x, 26, x + 1, 30, 'Y'); g.px([(x, 30), (x + 1, 30)], 'k')                                    # legs + hooves
    g.disc(16, 22, 11, 6.5, 'Y', 'y')                                                                                            # body
    g.disc(16, 22, 4.5, 3.5, 'O')                                                                                                # orange chest blaze
    g.disc(16, 12, 7, 6, 'Y', 'y')                                                                                               # head
    for sx in (-1, 1): g.line(16 + sx * 6, 8, 16 + sx * 12, 5, 'W'); g.line(16 + sx * 6, 9, 16 + sx * 12, 6, 'W'); g.line(16 + sx * 12, 5, 16 + sx * 13, 1, 'W'); g.px([(16 + sx * 13, 0)], 'w')   # horns
    g.disc(16, 15.5, 4, 2.6, 'O', 'o'); g.px([(14, 15), (18, 15)], 'k')                                                          # muzzle
    g.px([(15, 17), (16, 18), (17, 17)], 'S'); g.px([(14, 17), (18, 17)], 'S')                                                   # nose ring
    g.line(10, 9, 13, 10, 'k'); g.line(22, 9, 19, 10, 'k'); g.rect(11, 11, 13, 11, 'E'); g.rect(19, 11, 21, 11, 'E'); g.px([(12, 11), (20, 11)], 'P')   # laser eyes
    g.line(0, 11, 10, 11, 'L'); g.line(22, 11, 31, 11, 'L'); g.line(0, 10, 9, 10, 'l'); g.line(23, 10, 31, 10, 'l'); g.line(0, 12, 9, 12, 'l'); g.line(23, 12, 31, 12, 'l')
    if elder: g.px([(13, 20), (14, 19), (15, 18), (16, 19), (17, 18), (18, 19), (19, 20)], 'G')                                   # green up-only chart on his chest
def hodlowl(g, elder=False):
    """HODL Owl: a round orange owl with big tufts, folded wings hugging a gold coin, glowing laser eyes."""
    g.disc(16, 20, 9, 9.5, 'O', 'o'); g.disc(16, 22, 5.5, 6, 'B')                                                               # body + belly
    for y in (19, 22, 25): g.px([(14, y), (16, y + 1), (18, y)], 'b')
    for sx in (-1, 1): g.poly([(16 + sx * 4, 6), (16 + sx * 9, 1), (16 + sx * 9, 8)], 'o')                                       # ear tufts
    g.disc(11.5, 11, 3.4, 3.4, 'W'); g.disc(20.5, 11, 3.4, 3.4, 'W'); g.disc(11.5, 11, 1.6, 1.6, 'E'); g.disc(20.5, 11, 1.6, 1.6, 'E'); g.px([(11, 11), (20, 11)], 'P')   # big eyes
    g.poly([(15, 13), (17, 13), (16, 16)], 'Y')                                                                                  # beak
    for sx in (-1, 1): g.poly([(16 + sx * 8, 14), (16 + sx * 10, 18), (16 + sx * 6, 28), (16 + sx * 4, 22)], 'o')               # wings
    g.disc(16, 24, 3.4, 3.4, 'Y', 'y'); g.px([(16, 23), (16, 24), (15, 24), (17, 24), (16, 25)], 'O')                              # gold coin
    g.px([(12, 30), (14, 30), (18, 30), (20, 30)], 'Y')                                                                          # talons
    g.line(0, 11, 7, 11, 'L'); g.line(25, 11, 31, 11, 'L')
    if elder: g.rect(10, 3, 22, 4, 'K'); g.rect(13, 0, 19, 3, 'K'); g.px([(12, 4), (20, 4)], 'Y')                                 # graduation cap: wise old hodler
def stacker(g, elder=False):
    """Sats Stacker: a grey squirrel with a huge bushy tail, cheeks stuffed, hugging a tall stack of orange coins."""
    g.disc(24, 14, 6, 10, 'G', 'g'); g.disc(25, 10, 4, 5, 'B')                                                                   # bushy tail
    g.disc(13, 23, 6.5, 6.5, 'G', 'g'); g.disc(13, 24, 3.5, 4, 'B')                                                              # body
    g.disc(12, 12, 6, 5.4, 'G', 'g'); g.disc(8.6, 14, 2.6, 2.2, 'B'); g.disc(15.4, 14, 2.6, 2.2, 'B')                            # head + stuffed cheeks
    g.poly([(7, 8), (9, 3), (11, 8)], 'G'); g.poly([(13, 8), (16, 3), (17, 8)], 'G')                                             # ears
    eyes(g, 8, 14, 10, 2, 1); g.px([(12, 13)], 'k'); g.px([(11, 15), (12, 16), (13, 15)], 'm'); g.px([(12, 16)], 'W')
    for i, y in enumerate(range(28, 15, -2)): g.rect(17 + (i % 2), y, 22 + (i % 2), y + 1, 'O'); g.rect(17 + (i % 2), y + 1, 22 + (i % 2), y + 1, 'o')   # coin stack
    g.disc(17, 21, 1.6, 1.6, 'G'); g.disc(17, 25, 1.6, 1.6, 'G')                                                                # paws on the stack
    g.rect(8, 30, 11, 30, 'g'); g.rect(14, 30, 16, 30, 'g')
    if elder: g.rect(17, 14, 22, 15, 'O'); g.rect(18, 12, 23, 13, 'O'); g.px([(20, 11)], 'Y')
def diamondhands(g, elder=False):
    """Diamond Hands: a crystal golem, faceted ice-blue body, two HUGE diamond fists raised, steady laser-calm eyes."""
    g.poly([(9, 13), (23, 13), (25, 22), (21, 28), (11, 28), (7, 22)], 'D'); g.poly([(16, 13), (23, 13), (25, 22), (21, 28), (16, 28)], 'd')   # faceted body
    g.line(16, 13, 12, 28, 'W'); g.line(16, 13, 21, 28, 'i')
    g.rect(10, 28, 13, 30, 'd'); g.rect(19, 28, 22, 30, 'd')
    g.poly([(11, 4), (21, 4), (23, 8), (16, 13), (9, 8)], 'D'); g.poly([(16, 4), (21, 4), (23, 8), (16, 13)], 'd'); g.line(9, 8, 23, 8, 'W')   # gem head
    g.rect(12, 9, 14, 9, 'E'); g.rect(18, 9, 20, 9, 'E'); g.px([(13, 9), (19, 9)], 'P')
    g.line(14, 11, 18, 11, 'm')
    for sx in (-1, 1):
        g.line(16 + sx * 8, 15, 16 + sx * 11, 8, 'd'); g.line(16 + sx * 9, 16, 16 + sx * 12, 8, 'd')                         # arms up
        cx = 16 + sx * 12; g.poly([(cx - 3, 1), (cx + 3, 1), (cx + 4, 3), (cx, 9), (cx - 4, 3)], 'D'); g.line(cx - 4, 3, cx + 4, 3, 'W'); g.px([(cx - 1, 2), (cx + sx, 5)], 'W')   # diamond fists
    if elder: g.px([(3, 2), (29, 2), (2, 12), (30, 12), (16, 1)], 'W'); g.px([(4, 3), (28, 3)], 'i')                          # sparkle

# ================= SEASON 4: SPAM SEASON =================
def spamking(g, elder=False):
    """Spam King (1 of 1): a big living tin can whose peeled-back lid is his crown, pink meat face peeking out, a royal cape and a fork sceptre."""
    g.poly([(3, 14), (29, 14), (30, 30), (2, 30)], 'C'); g.poly([(22, 14), (29, 14), (30, 30), (24, 30)], 'c')                 # cape behind
    g.rect(8, 12, 24, 30, 'T'); g.rect(20, 12, 24, 30, 't'); for_y = [16, 22, 28]
    for y in for_y: g.rect(8, y, 24, y, 't')                                                                                    # can ridges
    g.rect(9, 18, 23, 21, 'R'); g.rect(9, 18, 23, 18, 'r')                                                                       # red label band
    g.disc(16, 9, 6, 4.6, 'M', 'h')                                                                                             # meat head
    for x in (11, 13, 15, 17, 19, 21): g.px([(x, 4 if x % 4 == 1 else 3)], 'T'); g.line(x, 5, x, 4, 'T')                         # peeled lid crown
    g.rect(10, 5, 22, 5, 'T'); g.px([(16, 3)], 'Y'); g.px([(12, 3), (20, 3)], 'Y')
    g.px([(10, 9), (21, 12), (14, 12)], 'f')                                                                                     # fat specks
    eyes(g, 12, 18, 8, 2, 1); g.px([(14, 11), (15, 12), (16, 12), (17, 12), (18, 11)], 'k')                                       # royal smile
    g.line(28, 9, 28, 29, 'S'); g.px([(27, 6), (27, 7), (27, 8), (29, 6), (29, 7), (29, 8), (28, 8)], 'S')                       # fork sceptre
    g.disc(26, 20, 1.8, 1.8, 'M')
    if elder: g.rect(7, 30, 25, 30, 'Y'); g.px([(9, 24), (12, 25), (20, 24), (23, 25)], 'Y')
def spamcan(g, elder=False):
    """Spam Can: a small living tin can with stubby legs, a pull-tab ring on top, a pink window of meat on its front with a happy face."""
    g.rect(9, 9, 23, 27, 'T'); g.rect(19, 9, 23, 27, 't'); g.rect(9, 9, 23, 9, 'W')                                             # can
    for y in (13, 24): g.rect(9, y, 23, y, 't')
    g.rect(11, 15, 21, 22, 'M'); g.rect(11, 15, 21, 15, 'h')                                                                     # meat window
    eyes(g, 12, 18, 17, 2, 1); g.px([(15, 20), (16, 21), (17, 20)], 'k'); g.px([(13, 21), (19, 21)], 'c')
    g.disc(16, 6, 3, 2.2, 'T'); g.px([(15, 6), (16, 6), (17, 6)], '.'); g.rect(16, 8, 18, 8, 't')         # pull-tab ring
    g.rect(11, 28, 13, 30, 't'); g.rect(19, 28, 21, 30, 't')
    for sx in (-1, 1): g.line(16 + sx * 8, 16, 16 + sx * 10, 20, 't')                                                            # little arms
    if elder: g.px([(5, 6), (27, 6), (4, 12), (28, 12)], 'f'); g.rect(12, 2, 20, 2, 'Y')
def meatslime(g, elder=False):
    """Meat Slime: a jiggly pink luncheon-meat cube that wobbles, fat specks, a jelly shine and a dopey grin."""
    g.poly([(6, 12), (26, 12), (28, 29), (4, 29)], 'M'); g.poly([(20, 12), (26, 12), (28, 29), (21, 29)], 'h')                  # cube
    g.rect(6, 12, 26, 13, 'J'); g.px([(8, 14), (9, 15)], 'W')                                                                      # jelly top + shine
    for (x, y) in [(9, 18), (22, 17), (12, 25), (19, 23), (24, 26), (7, 22), (15, 27)]: g.px([(x, y)], 'f')
    eyes(g, 10, 19, 17, 3, 1); g.rect(11, 22, 21, 22, 'k'); g.px([(10, 21), (22, 21)], 'k'); g.px([(15, 23), (16, 23)], 'p')        # dopey grin + tongue
    g.px([(4, 30), (6, 30), (26, 30), (28, 30)], 'J')                                                                              # jelly drips
    if elder: g.disc(16, 8, 4, 3, 'M'); g.px([(14, 7), (17, 8)], 'f'); g.rect(13, 10, 19, 11, 'J')                                  # a second slab stacked on top
def inboxgoblin(g, elder=False):
    """Inbox Goblin: a green goblin with huge ears and a mail sack, flinging spam envelopes, grinning with one fang."""
    g.rect(11, 26, 13, 30, 'G'); g.rect(18, 26, 20, 30, 'G'); g.rect(10, 30, 13, 30, 'K'); g.rect(18, 30, 21, 30, 'K')
    g.poly([(9, 16), (23, 16), (22, 26), (10, 26)], 'K'); g.poly([(18, 16), (23, 16), (22, 26), (18, 26)], 'k')                     # hoodie
    g.disc(23, 22, 4.5, 4.5, 'S', 's'); g.line(14, 16, 24, 18, 's')                                                                # mail sack + strap
    g.disc(16, 11, 6, 5.4, 'G', 'g')
    for sx in (-1, 1): g.poly([(16 + sx * 5, 9), (16 + sx * 13, 6), (16 + sx * 6, 13)], 'G'); g.px([(16 + sx * 10, 8)], 'p')       # big ears
    g.rect(12, 9, 14, 10, 'E'); g.rect(18, 9, 20, 10, 'E'); g.px([(14, 10), (20, 10)], 'P'); g.line(12, 8, 14, 8, 'g'); g.line(18, 8, 20, 8, 'g')
    g.line(13, 14, 19, 14, 'm'); g.px([(17, 15)], 'W')                                                                              # grin + fang
    g.disc(7, 19, 1.8, 1.8, 'G')                                                                                                   # flinging hand
    for (x, y) in [(1, 13), (3, 2), (25, 1)]: g.rect(x, y, x + 4, y + 2, 'W'); g.px([(x + 1, y), (x + 2, y + 1), (x + 3, y)], 'w')   # flying envelopes
    if elder: g.rect(25, 12, 29, 14, 'W'); g.px([(26, 12), (27, 13), (28, 12)], 'w'); g.px([(16, 3), (15, 4), (17, 4)], 'Y')

# season eggs with a hint of the pet inside
def rugegg(g, hint):
    for y in range(N):
        for x in range(N):
            dx = (x + 0.5 - 16) / 9.5; dy = (y + 0.5 - 19) / (12 if y < 19 else 9.5)
            if dx * dx + dy * dy <= 1:
                a, b = (x + y) % 6, (x - y) % 6
                g.k[y][x] = 'z' if (a == 0 and b == 0) else 'Z' if (a == 0 or b == 0) else 'x'
    for y in (11, 27):
        for x in range(N):
            if g.k[y][x] != '.': g.k[y][x] = 'Z'
    for x in range(9, 24, 2): g.k[30][x] = 'z'
    hint(g)
def laseregg(g, hint):
    for y in range(N):
        for x in range(N):
            dx = (x + 0.5 - 16) / 9.5; dy = (y + 0.5 - 19) / (12 if y < 19 else 9.5); r = dx * dx + dy * dy
            if r <= 1: l = 0.55 - 0.35 * dx - 0.35 * dy + 0.2 * (1 - r); g.k[y][x] = 'z' if l > 0.75 else 'Z' if l > 0.35 else 'x'
    for (x, y) in [(10, 15), (11, 16), (12, 15), (13, 16), (14, 15), (15, 16), (16, 15), (17, 16), (18, 15), (19, 16), (20, 15), (21, 16)]: g.k[y][x] = 'k'
    g.k[16][13] = 'Q'; g.k[16][19] = 'Q'
    hint(g)
def spamegg(g, hint):
    for y in range(N):
        for x in range(N):
            dx = (x + 0.5 - 16) / 9.5; dy = (y + 0.5 - 19) / (12 if y < 19 else 9.5); r = dx * dx + dy * dy
            if r <= 1: l = 0.55 - 0.35 * dx - 0.35 * dy + 0.2 * (1 - r); g.k[y][x] = 'z' if l > 0.75 else 'Z' if l > 0.35 else 'x'
    for y in (13, 25):
        for x in range(N):
            if g.k[y][x] != '.': g.k[y][x] = 'x'
    for y in range(17, 22):
        for x in range(N):
            if g.k[y][x] != '.': g.k[y][x] = 'M'
    g.disc(16, 5.6, 2.6, 1.8, 'x'); g.px([(15, 5), (16, 5), (17, 5)], '.'); g.rect(16, 7, 18, 7, 'x')   # pull-tab ring on top
    hint(g)

EGGPAL = {
    'rug': {'z': '#f2c14e', 'Z': '#1f4e8c', 'x': '#b3202e'},
    'laser': {'z': '#5a5a66', 'Z': '#3a3a46', 'x': '#24242e', 'k': '#120408', 'Q': '#ff2a3a'},
    'spam': {'z': '#e6ecf2', 'Z': '#b8c2ce', 'x': '#7c8898', 'M': '#e98a98'},
}
HINT = {
    'djinn': lambda g: g.px([(15, 21), (16, 21), (17, 21), (16, 20)], 'Y'), 'rugdealer': lambda g: g.px([(12, 8), (13, 8), (19, 8), (20, 8), (14, 7), (18, 7)], 'K'),
    'bagholder': lambda g: g.px([(14, 22), (15, 22), (16, 22), (15, 23)], 'S'), 'rugcat': lambda g: g.px([(12, 8), (20, 8), (13, 9), (19, 9)], 'R'), 'mememan': lambda g: g.px([(13, 9), (14, 9), (15, 9), (16, 9), (17, 9), (18, 9), (19, 10)], 'B'), 'mort': lambda g: g.px([(13, 9), (14, 9), (15, 9), (16, 9), (17, 9), (18, 9), (19, 9)], 'K'),
    'laserbull': lambda g: g.px([(9, 9), (23, 9), (10, 10), (22, 10)], 'W'), 'hodlowl': lambda g: g.px([(15, 22), (16, 22), (17, 22)], 'O'),
    'stacker': lambda g: g.px([(20, 21), (21, 21), (20, 23), (21, 23)], 'O'), 'diamondhands': lambda g: g.px([(16, 21), (15, 22), (17, 22), (16, 23)], 'D'),
    'spamking': lambda g: g.px([(13, 9), (15, 8), (17, 8), (19, 9)], 'Y'), 'spamcan': lambda g: g.px([(15, 5), (16, 4), (17, 5)], 'T'),
    'meatslime': lambda g: g.px([(13, 15), (19, 15)], 'f'), 'inboxgoblin': lambda g: g.px([(10, 22), (11, 22), (12, 22), (11, 23)], 'W'),
}
BASE = {'n': '#1c1220', 'E': '#ffffff', 'P': '#1c1220', 'k': '#241a22', 'm': '#5a1e2a', 'W': '#f7f7fb', 'w': '#c9cfdc', 'Y': '#ffd23f', 'y': '#c99a14', 'K': '#2a262e',
        'R': '#b3202e', 'r': '#6e1220', 'F': '#f3e6c8', 'f': '#fbe3d6', 'S': '#a8b0bc', 's': '#6e7684', 'L': '#ff2a3a', 'l': '#ffb3b8', 'G': '#5aa040', 'g': '#3a7028',
        'O': '#f7931a', 'o': '#b86a0c', 'B': '#f2e2c0', 'b': '#c8a878', 'D': '#7fd8ff', 'd': '#3a8ac8', 'i': '#c8f0ff', 'T': '#c3ccd6', 't': '#7c8898', 'M': '#e98a98',
        'h': '#b04a5e', 'J': '#ffc4cc', 'p': '#f2a0b4', 'C': '#6a1fa0', 'c': '#3e1060'}
PETS = [  # (id, name, season, egg, draw, overrides, skin, suit, role)
    ('djinn', 'Carpet Djinn', 'rug', rugegg, djinn, {'B': '#9a5ae8', 'b': '#6a2fb8', 'W': '#f2e8d8', 'w': '#c8b898', 'k': '#141c3a'}, 'Bb', 'Bb', '1 of 1'),
    ('rugdealer', 'Rug Dealer', 'rug', rugegg, rugdealer, {'T': '#c8a46a', 't': '#8a6a3a', 'G': '#8a8790', 'g': '#5f5c68', 'D': '#1f4e8c'}, 'Gg', 'Tt', 'rare find'),
    ('mememan', 'Meme Man', 'rug', rugegg, mememan, {'B': '#c4b49c', 'b': '#9a8a74', 'n': '#6e6050', 'J': '#e2d6c2', 'D': '#3a7ad8', 'G': '#3ccf5a', 'L': '#e83a3a', 'K': '#2a2a34', 'k': '#1a1a22', 'm': '#7a6a5a'}, 'Bb', 'Kk', 'rare find'),
    ('mort', 'Mort', 'rug', rugegg, mort, {'C': '#3a3046', 'c': '#2a2232', 'K': '#1c1824', 'k': '#0e0c14', 'B': '#c9a27a', 'b': '#9a7650', 'S': '#a8a8b2', 's': '#6c6c78', 'L': '#ffd166', 'l': '#fff3b0', 'Y': '#d8b04a', 'T': '#8c949e', 't': '#6e4a2a'}, 'Bb', 'Cc', 'rare find'),
    ('laserbull', 'Laser Bull', 'laser', laseregg, laserbull, {'Y': '#f2c230', 'y': '#b88a14', 'W': '#fff6dc', 'w': '#d8c89a', 'E': '#ffffff', 'P': '#ff2a3a', 'S': '#d8d8e0'}, 'Yy', 'Yy', '1 of 1'),
    ('hodlowl', 'HODL Owl', 'laser', laseregg, hodlowl, {'E': '#ff2a3a', 'P': '#ffffff'}, 'Oo', 'Oo', 'rare find'),
    ('stacker', 'Sats Stacker', 'laser', laseregg, stacker, {'G': '#8a8790', 'g': '#5f5c68', 'B': '#e8e0d8'}, 'Gg', 'Gg', 'rare find'),
    ('diamondhands', 'Diamond Hands', 'laser', laseregg, diamondhands, {'E': '#ff2a3a', 'P': '#ffffff'}, 'Dd', 'Dd', 'rare find'),
    ('spamking', 'Spam King', 'spam', spamegg, spamking, {}, 'Mm', 'Tt', '1 of 1'),
    ('spamcan', 'Spam Can', 'spam', spamegg, spamcan, {}, 'Mm', 'Tt', 'rare find'),
    ('meatslime', 'Meat Slime', 'spam', spamegg, meatslime, {}, 'Mm', 'Mm', 'rare find'),
    ('inboxgoblin', 'Inbox Goblin', 'spam', spamegg, inboxgoblin, {'G': '#6ab04c', 'g': '#3e7a2a'}, 'Gg', 'Kk', 'rare find'),
]
SCALE = {1: 0.58, 2: 0.78, 3: 1.0}
out = {}
for pid, name, season, eggfn, fn, ov, skin, suit, role in PETS:
    pal = dict(BASE); pal.update(ov); st = {}
    g = G(); eggfn(g, HINT[pid]); st[0] = g.outline().rows()
    for s in (1, 2, 3): g = G(SCALE[s]); fn(g); st[s] = g.outline().rows()
    g = G(); fn(g, elder=True); st[4] = g.outline().rows()
    out[pid] = {'name': name, 'season': season, 'role': role, 'grids': st, 'pal': pal, 'egg': EGGPAL[season], 'skin': skin, 'suit': suit}
def paint(rows, pal):
    a = np.zeros((N, N, 4), np.uint8); a[..., :3] = (27, 30, 39); a[..., 3] = 255
    for y in range(N):
        for x in range(N):
            k = rows[y][x]
            if k == '.': continue
            h = pal.get(k, '#ff00ff'); a[y, x, :3] = tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
    return a
K = 5; T = N * K + 6
sheet = Image.new('RGBA', (6 * T + 6, len(out) * T + 6), (34, 34, 46, 255))
for i, (pid, d) in enumerate(out.items()):
    for s in range(6):
        rows = d['grids'][min(s, 4)]; pal = dict(d['pal']); pal.update(d['egg'] if s == 0 else {})
        sheet.paste(Image.fromarray(paint(rows, pal), 'RGBA').resize((N * K, N * K), Image.NEAREST), (6 + s * T, 6 + i * T))
sheet.save(PREV); json.dump(out, open(OUT, 'w')); print('ok', len(out))
