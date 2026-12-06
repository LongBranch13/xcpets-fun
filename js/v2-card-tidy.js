/* XCPETS My Pets card tidy (Jake Nov 23 2026: "I dont like the dress buttons here, I want to click the pet, go to its pet card and see it there.
 * also these need cleaned up. the zombies make the card really long so maybe feeding them you need to click the card first").
 * Display only: CSS for the My Pets cards (the grid #pets and the phone 'One at a time' card #mpsBox). Nothing is removed from the game:
 * what a card no longer shows is on the pet's page (tap the card) and in the Open ▸ panel.
 *  - Two short chip rows: who it is (rarity, species, stage, token, era icon) and its numbers (power, score, rarity, gear slots, breeds, hunger).
 *    js/v2.js puts an <i class="cbr"> between them. Chips line up on one height (no stretched empty pills), the era icon is chip sized.
 *  - Off the card: "Not tokenized", "Full" / "Fed today" (a hungry pet still shows its meal chip), Gen N, how it was born (Hatched,
 *    Electric Egg, Bred from …), the Mythic-fed story line and "Raised by" on zombies.
 *  - One labelled action (🗺️ Quest ready / 🍼 Feed / 💞 To the Nest, only when it applies) sits on the bottom row with Open ▸ and 🗑️.
 *  Doom 2's falling candles and ash now fall behind the page content (css/doom-week.css), not over the cards. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || document.getElementById('ctCss')) return;
  var C = '#pets .pet.card', M = '#mpsBox .pet.card';
  function both(sel) { return sel.split(',').map(function (s) { s = s.trim(); return C + ' ' + s + ',' + M + ' ' + s; }).join(','); }
  var css =
    /* chip rows: one height, no stretching, a forced break between "who" and "numbers" */
    both('.chips') + '{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:6px 0 4px}' +
    both('.chips > *') + '{order:3;margin:0!important;align-self:center}' +
    both('.zb-chiprow > *') + '{order:3;margin:0!important}' +
    both('.chips .cbr') + '{order:5;flex-basis:100%;height:0;display:block}' +
    both('.chips .tokmark, .chips .zb-risen, .chips .zb-halo, .chips .mg-fed, .chips .rare-badge') + '{order:1}' +
    both('.chips .pill.tier') + '{order:2}' +
    both('.chips .stg') + '{order:4}' + both('.chips .era-badge') + '{order:1}' + /* Dec 6: the era icon sits with the 🎟 at the start, never alone on a line */
    both('.chips .fed.warn, .chips .warn, .chips .quest-chip, .chips .zb-hun') + '{order:6}' +
    both('.chips .pow') + '{order:7}' + both('.chips .psw') + '{order:8}' + both('.chips .prar') + '{order:9}' + both('.chips .gearchip') + '{order:10}' + both('.chips .brk') + '{order:11}' +
    both('.chips .chip, .chips .pill') + '{line-height:1.25;padding-top:2px;padding-bottom:2px;min-height:0;height:auto}' +
    both('.chips .era-badge') + '{width:20px;height:20px;padding:0;border:0;background:none;box-shadow:none;display:inline-flex;align-items:center;justify-content:center}' +
    both('.chips .era-badge svg') + '{width:18px;height:18px}' +
    both('.chips .era-badge.mythic-era') + '{width:auto;max-width:100%;min-width:0;overflow:hidden;height:auto;min-height:20px;gap:3px;padding:0 6px 0 2px;border:1px solid #ffd23f;border-radius:9px;background:#2a3a2e;color:#ffe9a8;font-size:10px;font-weight:700;white-space:normal;line-height:1.1;text-align:left}' + /* Mythic era words (Dec 3 2026) */
    both('.chips .tok-yes') + '{font-size:10px}' +
    /* zombie cards: the two rows become one wrap, same rules */
    both('.zb-groups') + '{display:flex;flex-direction:column;gap:4px}' + both('.zb-groups .zb-chiprow') + '{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:0;border:0;background:none}' +
    both('.zb-cta') + '{margin:4px 0 0;color:#ffb3b3;font-weight:700}' + both('.zb-cta.feral') + '{color:#ff6b6b}' +
    /* off the card (still on the pet page and in Open ▸) */
    both('.chips .tok-no, .chips .fed.ok, .chips .gen, .chips .origin, .mg-line, .zb-by, .zb-status, .zb-hbar, .zb-hl, .zb-help, .zb-zone') + '{display:none!important}' +
    /* Dec 6 2026 clean-up (Jake: "the look of the whole thing needs cleaned up"): the numbers row is quiet text, not a row of coloured pills;
     * "Tokenized" is a small 🎟 (its words stay on hover); a Mythic or God never eats, so its always-full care bar and care line are off the card. */
    both('.chips .pow, .chips .pscore, .chips .prar, .chips .gearchip, .chips .brk') + '{background:none!important;border:0!important;box-shadow:none!important;padding:0 2px!important;font-size:12px;color:#e8f5ec}' +
    both('.chips .psw') + '{margin:0 2px!important}' + both('.chips .cbr') + '{height:2px}' +
    both('.chips .tok-yes') + '{font-size:0!important;padding:0 2px!important;background:none!important;border:0!important;box-shadow:none!important}' + both('.chips .tok-yes::before') + '{content:"🎟";font-size:13px}' +
    C + '.nohunger > .bar,' + C + '.nohunger > .small.muted,' + M + '.nohunger > .bar,' + M + '.nohunger > .small.muted{display:none!important}' +
    /* bottom row: the one labelled action (Feed / To the Nest, only when it applies) on the left, Open ▸ and 🗑️ on the right */
    '@media (min-width:601px){' + C + '{padding-bottom:48px}' + C + ' .lf-acts{position:absolute;left:8px;bottom:8px;margin:0;gap:4px;flex-wrap:nowrap}' + C + ' .lf-acts button{min-height:28px;height:28px;min-width:30px;padding:0 8px;font-size:12px}}';
  var s = document.createElement('style'); s.id = 'ctCss'; s.textContent = css; (document.head || document.documentElement).appendChild(s);
})();
