# Site tour robot

Walks the **live** site like a player after every deploy, so broken things are caught before Jake or a player finds them.

For every page of the site (every `*.html` plus the Telegram mini app), on a phone and a desktop screen, as 7 kinds of player:

| player | wallet |
|---|---|
| visitor | none: a brand-new visitor, tutorial and coach on |
| new | holds XCPETS, never burned, 0 pets |
| small | 10 pets |
| hundred | ~100 living pets, 2,400 gone |
| keen | ~2,000 living pets, 12,000 graves |
| huge | Evan, 40,000+ pets |
| biggest | G Money, 18,000 living, 51,000 gone |

(`gone`, `empty` also exist. When `tools/wallet-ladder/ladder.json` is there its rungs replace these addresses, so the wallet-size work
and this robot test the same players.)

it:

- opens the page, waits for the pets, closes the welcome pop-ups;
- checks: script errors, freezes (over 2 s; 4 s on first load), pages over 60 s to be ready, "Loading…" still showing after a minute,
  near-empty pages, blank pictures, broken images / scripts / styles, a page wider than the screen;
- presses **every button** (one per kind: 100 "Open ▸" cards = one press), and every button inside each pop-up it opens; each press
  must do something, not freeze, not throw, and its pop-up must close again; a burn sheet that opens must show a title and a real
  price, then it is cancelled;
- opens a pet page for **every species and every kind of pet** (each rarity and stage, an Egg, dead, released, a hybrid, geared, a
  rare hatch, the community pet, the newest hatch, the player's own) and checks it draws;
- checks every link and file the pages point to;
- page checks: the Live feed shows events close to the chain tip; the Pantheon draws pets.

## Read-only

It can never sign or burn: view-only wallet, a pretend XCP Wallet that refuses every signature, `V2Wallet.send` / `sendDex` refused,
every request that is not a plain read blocked (except the server's read-only pre-sign check), and Sign & burn is never pressed.
`tools/sitetour-test.js` checks these.

## Run it

```
node tools/sitetour/run.js                                  # everything, keen player, phone + desktop (an hour or more)
node tools/sitetour/run.js --as huge --sizes phone --pages play.html,cemetery.html --no-pets --no-links
node tools/sitetour/run.js --base http://127.0.0.1:8080 --sync http://127.0.0.1:8125   # against tools/playtest/rig.js
```

Options: `--as <player | address>`, `--sizes`, `--pages`, `--shard k/n`, `--max-press 70`, `--freeze 2000`, `--freeze-load 4000`,
`--shots`, `--out` (default `previews/sitetour`), `--no-pets`, `--no-links`. Report: `<out>/report.json` and `summary.md`.
`TOUR_DEBUG=1` prints each press.

## When it runs and who hears

`.github/workflows/sitetour.yml`: after every deploy that changed pages, scripts or styles (it first waits until the live site serves
the new files, `wait-live.js`), every 6 hours, and by hand (Actions > sitetour > Run workflow, optional players / pages). Problems open
one GitHub issue labelled `site-alert` (a comment when they change, at most every 6 hours otherwise) and a Telegram message to the
`TELEGRAM_ALERT_CHAT_ID` chat; a clean tour closes the issue with an all clear (`alert.js`). Known, accepted findings go in `allow.txt`
(a line is part of `where | kind | detail`, or `page.html | kind | words` for one page on every screen and player; say who owns the fix).
A push to a branch that changes the robot runs a short tour (6 kinds of player, 7 pages, no alerts) to test the robot itself.

The 14 jobs (2 screens x 7 players) share one CI lane, so a whole tour takes about 14 hours. A running tour is never cancelled (Dec 13
2026: the timer and each deploy used to cancel it, and from Dec 8 to Dec 13 only one tour finished); a newer start waits its turn.

What counts as "did something" after a press: a change on the page the page was not already making, a pop-up, a scroll, a new address, a
new tab (`window.open`), or a sound the press started. A scene that came up on its own (an arrival, a wallet's moments on a first
visit) is closed like a player would before the robot presses the button under it.
