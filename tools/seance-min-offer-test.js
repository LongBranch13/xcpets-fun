#!/usr/bin/env node
/* Seance minimum offering before signing (Dec 4 2026, Evan via Jake: "I seemed to have wasted xcpets on a failed seance last night, on my
 * eaten mythic #3559 Wojak"). At block 978,694 Evan's pet:sr:3F7:R72 (72 Rares, 654.75 XCPETS) on the violet Mythic grave #3559 was
 * rejected at the end of its block: "a Mythic grave needs 1 Legendary+ offering". A seance is held to the end of its block and only then
 * checks the grave's minimum (cemMinWhy in cemRaise), so the check before signing (cemSendWhy) and its dry run saw a held seance and let it
 * through. Now cemRiseWhy counts the pieces the rise would use and dryRunWhy finishes a held seance as the replay does.
 * Replays the real chain to the block before Evan's burn (api/boot.json) when it holds that history.
 *   node tools/seance-min-offer-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const EVAN = 'bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd', BURN = '451db3a378b397e79da90fb8667b2ebde368b46464e01597bb8674cae80e840e', T = 978693;
const hex = r => Buffer.from(r.tag || '', 'hex').toString();
const real = boot.rows.find(r => r.tx_hash === BURN);
if (!real) { console.log('skip: the feed does not hold block 978,694'); process.exit(0); }
ok(hex(real) === 'pet:sr:3F7:R72' && real.source === EVAN, 'the real burn: ' + hex(real) + ', ' + real.quantity / 1e8 + ' XCPETS');
const rows = boot.rows.filter(r => r.block_index <= T).sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
const H = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const w = V.replay(rows, H, [], { tip: T, live: E && E.RealCore, dex: boot.dex });
const G = w.byId[3559]; /* fixture-ok: Evan's real grave in a replay frozen at 978,693 (history, never ages) */ ok(G && G.dead && G.mgDead, '#3559 is a Mythic grave at ' + T + ' (eaten at ' + (G && G.mgDead && G.mgDead.block) + ')');
const send = (tag, amt, pend) => V.sendBlock(w, { tag, amount: amt }, T, { me: EVAN, pending: pend || [] });
const why = send('pet:sr:3F7:R72', real.quantity / 1e8);
ok(/Mythic grave needs 1 Legendary\+ offering/.test(why || ''), 'Evan\'s 72-Rare seance is stopped before signing (' + why + ')');
const okL = send('pet:sr:3F7:L26', 258);
ok(okL === null, 'his 26-Legendary seance (what raised #3559 at 978,763) still passes (' + okL + ')');
/* list form: the same minimum, the same words */
const pick = V.cemCountPick(w, EVAN, 3559, T + 1, 'seance'), rares = pick[2].slice(0, 3).map(p => p.id), leg = pick[3][0] && pick[3][0].id;
ok(rares.length === 3 && leg, 'Evan has Rare and Legendary discards he can offer (' + pick[2].length + ' Rare, ' + pick[3].length + ' Legendary)');
const plan = (kind, ids) => V.cemPlan(w, kind, kind === 'seance' || kind === 'pledge' ? 3559 : 3559, ids, T + 1), lt = ids => plan('seance', ids).tag; /* the page's own list tags */
const amtOf = tag => plan('seance', [1]).amount;
ok(/Legendary\+ offering/.test(send(lt(rares), amtOf(lt(rares))) || ''), 'a list seance of Rares only is stopped too');
ok(send(lt(rares.slice(0, 2).concat([leg])), amtOf(lt(rares.slice(0, 2).concat([leg])))) === null, 'one Legendary in the list lets it through');
/* the Legendary may also already be on its way as a seance part, or held on the altar */
const why2 = send(lt(rares), amtOf(lt(rares)), [plan('pledge', [leg]).tag]);
ok(why2 === null || !/Legendary\+ offering/.test(why2), 'a Legendary part still on its way counts for the rise (' + why2 + ')');
/* the dry run finishes a held seance, as the replay does (catches any future end-of-block reason) */
const dry = V.dryRunWhy(w, { tag: lt(rares), amount: amtOf(lt(rares)) }, T, { me: EVAN });
ok(/Legendary\+ offering/.test(dry || ''), 'the dry run finishes the held seance and returns the rules\' own reason (' + dry + ')');
/* the altar's own words: cemView is what the page shows as "needs at least 1 ..." (it said Rare for #3559) */
const cv = V.cemView(w, G, T + 1); ok(cv && cv.need === 3, 'the altar shows a Mythic grave needs 1 Legendary (cemView need ' + (cv && cv.need) + ')');
console.log(`seance-min-offer: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
