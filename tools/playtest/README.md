# Play-test robot

Plays XCPETS like a player, on a phone screen and a desktop screen, against a local copy of the game, and reports what breaks.
Nothing is ever signed: a pretend XCP Wallet records each burn the page asks for, and a pretend chain on your machine mines it.
Nothing reaches xcpets.fun or the game server.

## Run it

```
node --max-old-space-size=6000 tools/playtest/rig.js &        # builds the world from api/boot.json (2-3 min), prints "ready"
node tools/playtest/run.js                                    # every flow, phone + desktop
node tools/playtest/run.js --sizes phone --flows hatch,feed   # just some
```

Options: `--wallet <address | keen | evan>` (default `keen`, a steady wallet of ~2,000 living pets; `evan` has 40,000+ since
Nov 25 2026 and runs in CI as a job that reports but never blocks), `--shots` (save a screenshot per step), `--out <dir>`
(default `previews/playtest`, git-ignored), `--freeze <ms>` (default 1000), `--freeze-load <ms>` (a page's first paint, default 2000),
`--why-freeze` (samples each page so a freeze report names the busiest functions; CI uses it).

## What it checks

- **open**: My Pets count against a full replay of the rules (the referee, `oracle.js`), every hatch price and the Fire Sale banner.
- **hatch**: one egg + a pack, the burn amounts against the rules, mines them in one block, waits for the eggs to show
  without a reload, the box reveal or pill, and the list after a reload.
- **poor**: a wallet with 0 XCPETS (the robot answers the page's balance read with 0, nothing else changes). Hatch must open the Sign & burn
  sheet with the "Not enough XCPETS" note, no negative "balance after", and a held Sign that sends nothing to the wallet.
- **select**: Select all, Discard selected, Cancel. Nothing may be burned and no pet lost.
- **feed**: Daily chores / Feed hungry. Mines the burns and checks the referee says every pet it paid for actually ate.
- **grinder**, **petpage**, **gift**, **places** (every page loads, buttons reachable).
- **art** (Dec 7 2026): opens every page that shows pets, scrolls it like a player and fails on any pet picture still blank after a few seconds on screen; the Pantheon must also put each seated God on its throne. A fast page holds only the viewer's own pets, so a page that shows other wallets' pets must load them first (`V2Split.ensurePet` + `dress`). `ART_PAGES=pantheon.html` checks one page.
- **aura** (and the pet page): every Mythic electric outline on screen sits on its own pet (same centre, 1.28x box) and, from a
  screenshot, covers its gold rim pixels; a pet with its own signature aura (FUNTRUMP, Homer...) has no electric outline on top.
  Added Nov 27 2026 after the outline sat 14% down-right of every Mythic for a day and nothing noticed.
  Only outlines on the pet's own picture count (each pet picture carries `data-id` / `data-pid`; the pet page's pet is `#pcFront`), and the
  pet page is scrolled to its pet first: Nov 29 2026 the Fire Sale banner's pets (with their own outlines) and the banner pushing the pet below a
  phone's fold were read as 'two auras' and 'no outline'.
- **open** Fire Sale: the banner's two faces are told apart (live sale vs 'FIRE SALE INCOMING' in the 6 blocks before it starts).

Every step fails on: a freeze over 1 s (2 s while a page first loads), a script error, a pop-up that never opens, a button covered by something else,
a price that differs from the rules, a result that never shows.

## Known findings

`allow.txt` lists findings that may show up without failing the run, each with who owns the fix. Remove a line when it is fixed.

## CI

`.github/workflows/playtest.yml` runs it on every pull request that touches pages, styles or scripts (phone and desktop in
parallel). Screenshots and `report.json` are attached to the run. Quick guards for the bugs it found are in
`tools/playtest-fixes-test.js`.
