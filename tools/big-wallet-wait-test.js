#!/usr/bin/env node
/* Big wallets never rebuild the whole game in their tab (Dec 3 2026, G Money, 30,271 pets: Chrome 'Page Unresponsive' on Play).
 * Runs js/v2-chain.js's bigwait part (marked bigwait:start / bigwait:end) with a stub V2Split.prepare and fake timers:
 *   - a missed published-world read is asked again twice for every wallet (3 s, 10 s), then a small wallet falls back to the full load;
 *   - a wallet this browser saw with 3,000+ pets keeps waiting (every 30 s) with a bar and a slow-load button, and never starts the full load;
 *   - the button still starts the full load; a later good read paints the published world and removes the bar;
 *   - a fast load notes a big wallet, and a small wallet seen whole is taken off the list.
 * Live check on the local rig: the robot in the PR (latest.json refused) saw the same.
 *   node tools/big-wallet-wait-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../js/v2-chain.js'), 'utf8');
const a = src.indexOf('/* bigwait:start'), b = src.indexOf('/* bigwait:end */');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
ok(a > 0 && b > a, 'bigwait part found in js/v2-chain.js');
ok(/return prepareOrWait\(then\)/.test(src), 'boot() goes through prepareOrWait');
const BIGADDR = 'bc1big', SMALL = 'bc1small';
function rig(me, answers, store) {
  const timers = [], els = {}, ls = store || {};
  const mkEl = () => ({ style: {}, textContent: '', children: [], appendChild(c) { this.children.push(c); c.parentNode = this; if (c.id) els[c.id] = c; }, removeChild(c) { delete els[c.id]; c.parentNode = null; } });
  const body = mkEl(); els.v2boot = mkEl();
  const doc = { body, documentElement: body, getElementById: id => els[id] || null, createElement: () => mkEl() };
  const log = { full: 0, view: 0, asks: 0 };
  const ctx = {
    document: doc, JSON, Math, ME: me,
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
    setTimeout: (f, ms) => { timers.push({ f, ms }); },
    V2Split: { prepare: cb => { log.asks++; const v = answers.length ? answers.shift() : null; cb(v); } },
    bootChain: () => { log.full++; }, bootFromView: () => { log.view++; }
  };
  vm.createContext(ctx);
  vm.runInContext(src.slice(a, b) + '\nthis.prepareOrWait = prepareOrWait; this.noteBig = noteBig;', ctx);
  ctx.step = () => { const t = timers.shift(); if (t) t.f(); return t && t.ms; };
  return { ctx, log, els, ls, timers };
}
// small wallet, server down: two quick retries, then the full load as before
{ const r = rig(SMALL, []); r.ctx.prepareOrWait(() => {});
  ok(r.log.asks === 1 && r.timers[0].ms === 3000, 'small: first retry after 3 s');
  r.ctx.step(); ok(r.log.asks === 2 && r.timers[0].ms === 10000, 'small: second retry after 10 s');
  r.ctx.step(); ok(r.log.asks === 3 && r.log.full === 1 && !r.els.v2bigwait, 'small: falls back to the full load after two retries'); }
// big wallet, server down: waits, bar, never the full load; server back paints the published world
{ const store = { 'xcpets-v2-bigwallet': JSON.stringify({ [BIGADDR]: 30271 }) };
  const r = rig(BIGADDR, [], store); r.ctx.prepareOrWait(() => {}); r.ctx.step(); r.ctx.step();
  ok(r.log.full === 0, 'big: no full load after the two retries');
  ok(!!r.els.v2bigwait, 'big: the wait bar shows');
  ok(r.timers[0] && r.timers[0].ms === 30000, 'big: asks again every 30 s');
  for (let i = 0; i < 5; i++) r.ctx.step();
  ok(r.log.full === 0 && r.log.asks === 8, 'big: still waiting after 5 more tries, never the full load');
  r.ctx.V2Split.prepare = cb => { r.log.asks++; cb({ tip: 1, _pages: { n: 40000, pages: 50, got: 1 } }); };
  r.ctx.step(); ok(r.log.view === 1 && !r.els.v2bigwait && r.log.full === 0, 'big: server back paints the published world and the bar goes'); }
// the bar says what this device could not load (never 'the server is down') and the miss is reported once
{ const store = { 'xcpets-v2-bigwallet': JSON.stringify({ [BIGADDR]: 30271 }) }, sent = [];
  const r = rig(BIGADDR, [], store); r.ctx.xcErr = (w, e) => sent.push(w + ': ' + e.message); r.ctx.Error = Error;
  r.ctx.V2Split.why = () => ({ step: 'summary', why: 'timeout', copy: 'latest network' });
  r.ctx.prepareOrWait(() => {}); for (let i = 0; i < 5; i++) r.ctx.step();
  const t = r.els.v2bigwait.textContent;
  ok(/This device can't reach/.test(t) && /Code: summary timeout \/ copy latest network/.test(t) && !/isn't answering/.test(t), 'big: the bar says what failed on this device');
  ok(sent.length === 1 && sent[0] === 'world-wait: summary timeout, copy: latest network', 'a load that failed three times is reported once'); }
// big wallet: the button still allows the slow load, once
{ const store = { 'xcpets-v2-bigwallet': JSON.stringify({ [BIGADDR]: 30271 }) };
  const r = rig(BIGADDR, [], store); r.ctx.prepareOrWait(() => {}); r.ctx.step(); r.ctx.step();
  const btn = r.els.v2bigwait.children[0]; ok(btn && typeof btn.onclick === 'function', 'big: bar has the slow-load button');
  btn.onclick(); ok(r.log.full === 1 && !r.els.v2bigwait, 'big: button starts the full load and removes the bar');
  r.ctx.step(); ok(r.log.full === 1 && r.log.view === 0, 'big: a later retry does nothing after the button'); }
// notes: a fast load marks a big wallet; a small wallet seen whole is removed
{ const r = rig(BIGADDR, []); r.ctx.noteBig({ _roster: { alive: 400, dead: 29871 }, _pages: { n: 400, pages: 17, got: 1 } });
  ok(JSON.parse(r.ls['xcpets-v2-bigwallet'])[BIGADDR] === 30271, 'a fast load notes a 30k-pet wallet as big');
  const r2 = rig(SMALL, [], { 'xcpets-v2-bigwallet': JSON.stringify({ [SMALL]: 5000 }) }); r2.ctx.noteBig({ _pages: { n: 12, pages: 1, got: 1 } });
  ok(!(SMALL in JSON.parse(r2.ls['xcpets-v2-bigwallet'])), 'a wallet now small (seen whole) is taken off the list'); }
// a good first answer: no wait at all
{ const r = rig(SMALL, [{ tip: 1, _pages: { n: 3, pages: 1, got: 1 } }]); r.ctx.prepareOrWait(() => {});
  ok(r.log.view === 1 && r.log.asks === 1 && r.timers.length === 0, 'a good first read paints at once'); }
console.log((fail ? 'FAIL' : 'PASS') + ' big-wallet-wait: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
