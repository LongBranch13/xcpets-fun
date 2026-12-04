#!/usr/bin/env node
/* big-burn-ask (Dec 4 2026, flow audit + red-team replay): the "Yes, burn N" ask lives in V2Wallet.send (js/v2-wallet.js bigAsk), so EVERY
 * burn gets it, not only the ones that pass play.html's confirm sheet. The altar, quests, Pantheon, looks, the market and deeds used to be one tap.
 *  1. a 1,000+ XCPETS burn that is 10%+ of the wallet asks; small or small-share burns never ask
 *  2. burns sent one after another add up over 10 minutes (a look picker's chain), so a run that adds up to a big burn asks
 *  3. a sheet that already asked marks its plans bigOk: never asked twice; "no" sends nothing
 *  4. every page that loads js/v2-wallet.js also loads js/v2-spend.js, and the sheets that ask (confirmPlans, the altar) mark bigOk */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js'), make = require('../js/v2-wallet.js'), V2Spend = require('../js/v2-spend.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };

function rig(balance) { const asked = [], S = { prod: true, tip: 978800, chainTip: 978800, verified: true, balance: balance, balanceAt: balance == null ? 0 : Date.now() };
  let answer = true; const win = { document: { getElementById() { return null; }, createElement: () => ({ setAttribute() {}, textContent: '' }) }, addEventListener() {}, removeEventListener() {},
    setTimeout, clearTimeout, V2Spend, V2Mock: { prod: true, state: () => S }, confirm: (t) => { asked.push(t); return answer; } };
  global.window = win; global.V2Mock = win.V2Mock;
  const mem = {}, storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const W = make({ Wallet: WL, BurnCore: BC, CFG: { network: 'mainnet', asset: 'XCPETS', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] }, win, fetch: () => Promise.resolve({ status: 404, json: () => Promise.resolve({}) }), storage });
  return { W, asked, say: v => { answer = v; } }; }
const P = (amount, extra) => Object.assign({ tag: 'pet:test', amount: amount, label: 'test burn' }, extra || {});

(async () => {
/* 1 */
let r = rig(100000), A = (x, p) => x.W._bigAsk(p);
ok(await A(r, P(500)) && r.asked.length === 0, 'a 500 XCPETS burn never asks');
ok(await A(r, P(5000)) && r.asked.length === 0, 'a 5,000 burn from a 100,000 wallet (5%) does not ask');
ok(await A(r, P(20000)) && r.asked.length === 1 && /20,000 XCPETS/.test(r.asked[0]) && /20% of your wallet/.test(r.asked[0]), 'a 20,000 burn (20% of the wallet) asks once and names the amount and share');
r = rig(9000); ok(await A(r, P(8625)) && r.asked.length === 1, "Evan's 8,625 XCPETS Resurrection pledge asks");
r = rig(null); ok(await A(r, P(1500)) && r.asked.length === 1, 'balance not read yet: a 1,000+ burn asks');
/* 3: no = nothing sent */
r = rig(9000); r.say(false); ok(await A(r, P(8625)) === false, '"no" stops the burn');
let err = null; await r.W.send(P(8625), 'me').catch(e => { err = e; });
ok(err && err.cancelled && err.bigNo, 'send() with a "no" rejects as cancelled before anything is composed');
/* 2: a run of small burns adds up */
r = rig(10000); for (let i = 0; i < 3; i++) { await A(r, P(300)); r.W._bigSent(P(300)); }
ok(r.asked.length === 0, 'three 300 burns (900 in all) from a 10,000 wallet: no ask while the run is small');
await A(r, P(300)); ok(r.asked.length === 1 && /1,200 XCPETS in 10 minutes/.test(r.asked[0]), 'the 4th 300 burn makes the run 1,200 (11%): it asks and says the run total');
r.W._bigSent(P(300)); ok(await A(r, P(300)) && r.asked.length === 1, 'after a yes the run starts again: the next small burn does not ask');
/* the ask is an in-page sheet when the page has a body (native confirm() is never used then) */
{ const made = []; const el = () => { const e = { style: {}, children: [], setAttribute() {}, appendChild(c) { this.children.push(c); }, addEventListener() {}, remove() { this.gone = true; }, focus() {} }; made.push(e); return e; };
  const r2 = rig(9000), body = { appendChild(e) { body.kid = e; } }; global.window.document = { body, createElement: el, getElementById: () => null }; let nat = 0; global.window.confirm = () => { nat++; return true; };
  const pr = r2.W._bigAsk(P(8625)); const btns = made.filter(e => e.type === 'button'); ok(!!body.kid && btns.length === 2 && /Yes, burn 8,625 XCPETS/.test(btns[1].textContent) && nat === 0, 'with a page body the ask is an in-page sheet with "Yes, burn 8,625 XCPETS" and Cancel (no native confirm)');
  btns[1].onclick(); ok(await pr === true && body.kid.gone, 'pressing Yes closes the sheet and goes on');
  const pr2 = r2.W._bigAsk(P(8625)); made.filter(e => e.type === 'button').slice(-2)[0].onclick(); ok(await pr2 === false, 'pressing Cancel stops the burn'); }
/* 3: bigOk */
r = rig(9000); ok(await A(r, P(8625, { bigOk: true })) && r.asked.length === 0, 'a plan the sheet already asked about (bigOk) is never asked again');
r.W._bigSent(P(8625, { bigOk: true })); ok(await A(r, P(400)) && r.asked.length === 0, 'bigOk burns do not count toward the run');
  /* 4: pages and sheets */
  const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).concat(fs.readdirSync(path.join(ROOT, 'templates')).filter(f => f.endsWith('.html')).map(f => 'templates/' + f));
  const miss = pages.filter(f => { const t = fs.readFileSync(path.join(ROOT, f), 'utf8'), w = t.indexOf('js/v2-wallet.js'); if (w < 0) return false; return t.indexOf('js/v2-spend.js') < 0; }); /* order does not matter: bigAsk reads window.V2Spend when a burn is sent */
  ok(!miss.length, 'every page that loads js/v2-wallet.js also loads js/v2-spend.js' + (miss.length ? ': missing on ' + miss.join(', ') : ''));
  const v2 = fs.readFileSync(path.join(ROOT, 'js/v2.js'), 'utf8'), alt = fs.readFileSync(path.join(ROOT, 'js/v2-cemetery-altar.js'), 'utf8');
  ok(/bigOk: true \}\);[^\n]*\n\s*return V2Wallet\.send\(p, ME/.test(v2), 'the confirm sheet marks its plans bigOk before V2Wallet.send'); /* stale-pin-ok: checks the sheet hands bigOk to the wallet, not a token */
  ok(/var go = function \(\) \{ L = L\.map\(function \(p\) \{ return Object\.assign\(\{\}, p, \{ bigOk: true \}\)/.test(alt) && /V2Wallet\.askBig\(/.test(alt) && !/window\.confirm\(txt \+ '\\n\\nSign it\?'\)\)\.then|^[^\n]*!window\.confirm\(/m.test(alt.replace(/V2Wallet\.askBig \?[^\n]*/, '')), 'the altar run asks in the page sheet (V2Wallet.askBig) and marks its plans bigOk'); /* stale-pin-ok: same */
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
