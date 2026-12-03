#!/usr/bin/env node
/* full-page-check (Dec 3 2026, place audit: quests, Pantheon, fights): two fixes on the way to the wallet window.
 * 1. A page holding the whole game (server down or behind, ?split=0) had no pre-sign check in V2Wallet.send: Quest Start and the Pantheon's
 *    seat Challenge send straight there, so a second tap before the first burn confirmed paid for a quest / seat battle the rules then
 *    refused. Now every burn on a full world meets V2Rules.sendBlock at the next block with this wallet's waiting burns (V2Mock.myPending),
 *    before any wallet is asked. A burn the check allows goes on as before; the published view keeps its own check (checkPlans).
 * 2. Fast pages got this wallet's fights packed with no gaps, but the rules and the pages read a fight as w.fights[id - 1]: Accept said
 *    "no such fight" and replays opened the wrong fight. V2Split.fightsById puts each fight back at its own place. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (x ? ' — ' + x : '')); } };
const make = require('../js/v2-wallet.js'), BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js');
const ME = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q';
function rig(o) { const asked = [], mem = {}, storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const win = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, Event: function () {}, setTimeout, clearTimeout, sessionStorage: storage, location: { search: '', reload() {} } };
  win.V2Mock = { ME, state: () => Object.assign({ prod: true, view: false, verified: true, tip: 978600 }, o.state || {}), world: () => o.world || { byId: { 5: { id: 5 } }, tip: 978600 },
    myPending: () => (o.pending || []).map(t => ({ tx: 'aa', tag: t })), updating: () => false };
  win.V2Rules = { sendBlock(w, plan, tip, op) { asked.push({ plan, tip, op }); return o.refuse ? o.refuse(plan, op) : null; } };
  global.window = win;
  const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
  const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch: () => Promise.resolve({ status: 404, ok: false, json: () => Promise.resolve({}), text: () => Promise.resolve('') }), storage, backoffMs: 5, composeMs: 50, feeMs: 50, composeTotalMs: 200 });
  return { W, asked, send: p => W.send(p, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e })) };
}
(async function main() {
  const QUEST = { tag: 'pet:quest:5:spam', amount: 690 };
  const twice = (plan, op) => op.pending.indexOf(plan.tag) >= 0 ? 'already on a quest (second quest burn is community food)' : null;
  let r = rig({ pending: ['pet:quest:5:spam'], refuse: twice }), x = await r.send(QUEST);
  chk('full world: a second quest while the first is on its way is refused before any wallet', x.s === 'err' && x.e.refused && /already on a quest/.test(x.e.message) && /Nothing was signed or sent/.test(x.e.message), x.e && x.e.message);
  chk('full world: the check got the waiting burns and the page wallet, at the page tip', r.asked.length === 1 && r.asked[0].op.me === ME && r.asked[0].op.pending[0] === 'pet:quest:5:spam' && r.asked[0].tip === 978600);
  r = rig({ pending: [], refuse: twice }); x = await r.send(QUEST);
  chk('full world: an allowed burn goes on to the wallet (no refusal)', r.asked.length === 1 && !(x.e && x.e.refused), x.e && x.e.message);
  r = rig({ pending: ['7065743a71756573743a353a7370616d'], refuse: twice }); x = await r.send(QUEST);
  chk('full world: a mempool tag in hex is read as text', x.s === 'err' && x.e.refused, x.e && x.e.message);
  r = rig({ state: { view: true, verified: true }, refuse: () => 'no' }); await r.send(QUEST);
  chk('published view: this check stays out (checkPlans is the gate there)', r.asked.length === 0);
  r = rig({ state: { prod: false }, refuse: () => 'no' }); await r.send(QUEST);
  chk('practice (not prod): no check here', r.asked.length === 0);
  r = rig({ world: { pending: true, byId: {} }, refuse: () => 'no' }); await r.send(QUEST);
  chk('full world still building: no check on an empty world', r.asked.length === 0);
  // fightsById
  const sx = { console, setTimeout, clearTimeout, URL, URLSearchParams, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')), document: { scripts: [], getElementById: () => null, body: { insertBefore: () => {} } }, location: { search: '', href: 'https://xcpets.fun/play.html' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  sx.window = sx; sx.self = sx; vm.createContext(sx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-split.js'), 'utf8'), sx);
  const fb = sx.V2Split.fightsById([{ id: 7, a: 1, b: 2 }, { id: 3, a: 4, b: 5 }, null, { a: 9 }]);
  chk('fightsById: each fight at index id - 1', fb[6] && fb[6].id === 7 && fb[2] && fb[2].id === 3 && fb.length === 7);
  chk('fightsById: gaps are holes (forEach / filter skip them)', fb.filter(() => true).length === 2 && !(0 in fb));
  chk('fightsById: empty / missing list', sx.V2Split.fightsById(null).length === 0);
  const src = fs.readFileSync(path.join(ROOT, 'js/v2-split.js'), 'utf8');
  chk('both places that put the check service\'s fights on a fast world use fightsById', /v\.fights = fightsById\(fights\)/.test(src) && /w\.fights = fightsById\(cur && cur\.fights\)/.test(src)); // stale-pin-ok: the two assignments are the fix itself
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e.stack || e); process.exit(2); });
