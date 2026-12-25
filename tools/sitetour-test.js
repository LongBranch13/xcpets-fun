#!/usr/bin/env node
/* Site tour robot (tools/sitetour): the parts that keep it read-only and its alerts readable, without the live site.
 *   - readOnly(): only plain reads and the server's read-only pre-sign check get through; a broadcast, a POST anywhere else, never
 *   - BUTTONS (in a real browser page): Sign & burn (#cfYes), "Sign", "Broadcast", "Disconnect" are never on the robot's list; one button
 *     per kind (100 "Open ▸" cards = 1 press); pop-up buttons wait until their pop-up is the one being toured
 *   - NOSIGN: a page that calls V2Wallet.send gets a refusal and nothing else
 *   - alert lines fold the same problem on phone + desktop and for several kinds of player into one line
 *   node tools/sitetour-test.js */
'use strict';
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const T = require('./sitetour/run.js'), AL = require('./sitetour/alert.js');

ok(T.readOnly('GET', 'https://xcpets.fun/play.html'), 'a plain read goes through');
ok(T.readOnly('POST', 'https://node.xcpets.fun/xp/v1/check'), 'the read-only pre-sign check goes through');
ok(!T.readOnly('POST', 'https://mempool.space/api/tx'), 'a broadcast is blocked');
ok(!T.readOnly('POST', 'https://node.xcpets.fun/xp/v1/check.evil'), 'a look-alike path is blocked');
ok(!T.readOnly('POST', 'https://node.xcpets.fun/xp/v1/other'), 'any other POST to the game server is blocked');
ok(!T.readOnly('PUT', 'https://xcpets.fun/x') && !T.readOnly('DELETE', 'https://xcpets.fun/x'), 'PUT / DELETE are blocked');
ok(T.PLAYERS.visitor === '' && T.PLAYERS.keen && T.PLAYERS.huge && T.PLAYERS.biggest && T.PLAYERS.small, 'every kind of player has a wallet (the visitor has none)');

const L = AL.lines([{ problems: [
  { where: 'play.html (phone, keen)', kind: 'freeze', detail: 'x froze' }, { where: 'play.html (desktop, huge)', kind: 'freeze', detail: 'x froze' },
  { where: 'live.html (phone, keen)', kind: 'live-feed', detail: 'behind', known: true }] }]);
ok(L.length === 1 && /phone \+ desktop; keen, huge player/.test(L[0]), 'one line for the same problem on both screens and players: ' + L[0]);

/* allow.txt: a plain line is part of "where | kind | detail"; "page.html | kind | words" holds for that page only, any screen and player */
const stuck = (where) => ({ where, kind: 'stuck-loading', detail: 'still says "Reading the chain…" after a minute' });
ok(T.allowed(stuck('verify-pet.html (phone, visitor)'), 'verify-pet.html | stuck-loading | still says "Reading the chain…"'), 'a page line allows that page on a phone');
ok(T.allowed(stuck('verify-pet.html (desktop, huge)'), 'verify-pet.html | stuck-loading | Reading the chain'), 'a page line allows that page on a desktop, any player');
ok(!T.allowed(stuck('play.html (phone, visitor)'), 'verify-pet.html | stuck-loading | still says "Reading the chain…"'), 'a page line never allows the same words on another page');
ok(!T.allowed(stuck('verify-pet.html (phone, visitor)'), 'verify-pet.html | slow-load | Reading the chain'), 'a page line names the kind of finding');
ok(T.allowed({ where: 'live.html (phone, keen)', kind: 'live-feed', detail: 'behind by 30' }, 'live-feed | behind'), 'a plain line is still part of the whole line');
ok(!T.allowed(stuck('verify-pet.html (phone, visitor)'), 'pet.html | stuck-loading | Reading'), 'a page line names the whole page (pet.html is not verify-pet.html)');

(async () => {
  let chromium; try { chromium = require('playwright').chromium; } catch (e) { try { chromium = require('playwright-core').chromium; } catch (e2) {} }
  if (!chromium) { console.log('sitetour: playwright not installed, browser checks skipped'); return; }
  /* CI has playwright-core and the runner's Google Chrome, not Playwright's own browser download: use a Chrome that is really there */
  const fs = require('fs'), exe = [process.env.CHROME, '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'].find(p => p && fs.existsSync(p) && fs.statSync(p).isFile());
  const b = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, exe ? { executablePath: exe } : {}));
  const pg = await b.newPage();
  await pg.addInitScript(() => { window.__pt = { burns: [] }; });
  await pg.addInitScript(T.NOSIGN);
  const html = ('<body>' + '<button class="card">Open ▸</button>'.repeat(100) + '<button>Feed hungry</button><button id="cfYes">✅ Sign</button>' +
    '<button>Sign & burn</button><button>Broadcast</button><button>Disconnect</button><button disabled>Off</button><button style="display:none">Hidden</button>' +
    '<div role="dialog" id="box"><button>Inside</button><button>✕</button></div><script>window.V2Wallet = { send: function () { return Promise.resolve({ txid: "real" }); } };</script></body>');
  await pg.route('https://tour.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' + html }));
  await pg.goto('https://tour.test/p.html');
  const top = await pg.evaluate(T.BUTTONS, [null, 't']), words = top.map(x => x.words);
  ok(!words.some(w => /sign|broadcast|disconnect/i.test(w)), 'never the signing buttons: ' + JSON.stringify(words));
  ok(words.filter(w => w === 'Open ▸').length === 1 && words.includes('Feed hungry'), 'one "Open ▸" for 100 cards, and Feed hungry');
  ok(!words.includes('Off') && !words.includes('Hidden') && !words.includes('Inside'), 'no disabled, hidden or pop-up buttons on the page list');
  const inner = await pg.evaluate(T.BUTTONS, ['#box', 'p0-']);
  ok(inner.map(x => x.words).join() === 'Inside,✕', 'the pop-up\'s own buttons when the pop-up is toured');
  const r = await pg.evaluate(() => V2Wallet.send({ tag: 'pet:hatch', amount: 1 }).then(() => 'sent', e => 'refused: ' + e.message));
  ok(/^refused/.test(r) && await pg.evaluate(() => window.__pt.burns.length === 1 && window.__pt.burns[0].refused), 'V2Wallet.send is refused and only recorded (' + r + ')');
  await b.close();
})().then(() => { console.log(n + ' checks, ' + fails + ' failed'); process.exit(fails ? 1 : 0); }).catch(e => { console.error(e); process.exit(1); });
