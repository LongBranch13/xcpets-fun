#!/usr/bin/env node
/* Egg incubator + "Remind me to feed" (js/v2-incubator.js, Dec 3 2026). Runs the real functions with stubs:
 * - an egg burn (pet:hatch) waiting -> 'buy'; a meal naming my Egg -> 'hatch'; a meal for a grown pet or someone else's egg -> nothing
 * - the card: waiting text + timer, slow note after 30 min, 'arrived' when the burn is in the confirmed rows, 'hatched' with the pet id
 * - a burn that leaves the waiting list but never confirms disappears quietly (no false "arrived")
 * - the calendar file: a daily event at the picked local time, starts tomorrow when that time has passed, Google link carries the same time
 * - pages: every game page that loads the god cutscene loads the incubator; practice pages never do */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
let fails = 0; function ok(c, m) { if (c) console.log('ok   ' + m); else { fails++; console.log('FAIL ' + m); } }

const store = {};
const win = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  location: { pathname: '/practice.html' }, addEventListener() {} };
const doc = { readyState: 'complete', addEventListener() {}, getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }), head: { appendChild() {} }, body: { appendChild() {} } };
win.window = win; win.document = doc;
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/v2-incubator.js'), 'utf8'), { window: win, document: doc, setInterval() {}, setTimeout() {}, Intl, Date, encodeURIComponent, JSON, Math, Object, Number, String });
const I = win.XcpIncubator; assert(I, 'XcpIncubator exported');

const ME = 'bc1qme';
const V = { parseTag(t) { const p = t.split(':'); if (p[1] === 'hatch') return { action: 'hatch' }; if (p[1] === 'hatchzap') return { action: 'hatchzap' }; if (p[1] === 'hatchfed') return { action: 'hatchfed' }; if (p[1] === 'f') return { action: 'feed', petId: +p[2] }; if (p[1] === 'fm') return { action: 'feedm', ids: p[2].split(',').map(Number) }; if (p[1] === 'roll') return { action: 'roll', petId: +p[2] }; return null; } };
const world = { byId: { 10: { id: 10, owner: ME, stage: 0 }, 11: { id: 11, owner: ME, stage: 2 }, 12: { id: 12, owner: 'other', stage: 0 }, 13: { id: 13, owner: ME, stage: 0, dead: true } } };
win.V2Own = { isLiving: (p, me) => p.owner === me && !p.dead && !p.released };

const pend = [{ tx: 'h2', tag: 'pet:hatchfed' }, { tx: 'a', tag: 'pet:hatch:1' }, { tx: 'b', tag: 'pet:f:10' }, { tx: 'c', tag: 'pet:f:11' }, { tx: 'd', tag: 'pet:f:12' }, { tx: 'e', tag: 'pet:fm:10,11,13' }, { tx: 'f', tag: 'pet:roll:10' }, { tx: 'g', tag: 'pet:hatchzap:1', at: 1700000000 }];
const cl = I.classify(pend, world, ME, 100, V), by = {}; cl.forEach(x => { by[x.tx] = x; });
ok(by.a && by.a.kind === 'buy', 'pet:hatch waiting = an egg in the incubator');
ok(by.h2 && by.h2.kind === 'hatch', 'Buy and hatch waiting = a pet hatching');
ok(by.g && by.g.kind === 'buy' && by.g.at === 1700000000000, 'other egg burns too; a time in seconds becomes ms');
ok(by.b && by.b.kind === 'hatch' && by.b.ids.join() === '10', 'a meal for my Egg = hatching');
ok(!by.c, 'a meal for a grown pet is not in the incubator');
ok(!by.d, "a meal for someone else's egg is not in the incubator");
ok(by.e && by.e.ids.join() === '10', 'a multi-pet meal keeps only my living Eggs');
ok(!by.f, 'a non-meal burn is not in the incubator');
ok(I.classify(pend, null, ME, 100, V).every(x => x.kind === 'buy' || x.tx === 'h2'), 'no world yet: egg burns still show, meals wait for the world');

const t0 = 1e12;
let r = I.step(null, t0, [{ tx: 'a', kind: 'buy', ids: [] }], {});
let v = I.view(r.st, t0 + 125e3);
ok(v && v.state === 'wait' && v.title === 'Your egg is in the incubator' && v.timer === '2:05' && /next Bitcoin block/.test(v.line), 'waiting card: title, timer, next-block line');
ok(I.view(r.st, t0 + 31 * 60e3).slow, 'slow note after 30 minutes');
r = I.step(r.st, t0 + 200e3, [], { a: 1 });
ok(r.landed.length === 1 && I.view(r.st, t0 + 201e3).state === 'arrived', 'burn in the confirmed rows -> "arrived"');
ok(!I.view(I.step(r.st, t0 + 200e3 + 46e3, [], { a: 1 }).st, t0 + 246e3), 'the arrived card goes away by itself');

r = I.step(null, t0, [{ tx: 'h', kind: 'hatch', ids: [10] }], {});
ok(I.view(r.st, t0).title === 'Your egg is hatching', 'hatching card');
r = I.step(r.st, t0 + 9e4, [], { h: 1 });
v = I.view(r.st, t0 + 9e4);
ok(v.state === 'hatched' && v.ids.join() === '10' && /7 days/.test(v.line), 'hatched card names the pet and the 7-day rule');

r = I.step(null, t0, [{ tx: 'hf', kind: 'hatch', ids: [] }], {});
ok(I.view(r.st, t0).title === 'Your egg is hatching', 'Buy and hatch: one pet hatching');
r = I.step(r.st, t0 + 9e4, [], { hf: 1 }); v = I.view(r.st, t0 + 9e4);
ok(v.state === 'hatched' && v.title === 'Hatched! Meet your Hatchling', 'Buy and hatch landed: hatched card (no id yet, links My pets)');
r = I.step(null, t0, [{ tx: 'x', kind: 'buy', ids: [] }], {});
r = I.step(r.st, t0 + 10e3, [], {});
ok(r.landed.length === 0 && I.view(r.st, t0 + 10e3).state === 'wait', 'left the list but not confirmed yet: still waiting (no false arrival)');
r = I.step(r.st, t0 + 10e3 + 6 * 60e3, [], {});
ok(!I.view(r.st, t0 + 10e3 + 6 * 60e3), 'never confirmed: leaves quietly');

const now = new Date(2026, 11, 3, 20, 30).getTime();
const f = I.ics(now, '19:00');
ok(/DTSTART:20261204T190000\r\n/.test(f), 'calendar: picked time already passed today -> starts tomorrow, local time');
ok(/RRULE:FREQ=DAILY/.test(f) && /BEGIN:VALARM/.test(f) && /xcpets\.fun\/play\.html/.test(f), 'calendar: daily, with an alarm and the Play link');
ok(/DTSTART:20261203T210000/.test(I.ics(now, '21:00')), 'calendar: later today when the time is still ahead');
ok(f.split('\r\n').every(l => l.length <= 300), 'calendar lines stay short');
const g = I.gcal(now, '07:15', 'America/Chicago');
ok(/dates=20261204T071500\/20261204T073000/.test(g) && /recur=RRULE%3AFREQ%3DDAILY/.test(g) && /ctz=America%2FChicago/.test(g), 'Google Calendar link: same time, daily, time zone');

const pages = fs.readdirSync(ROOT).filter(n => n.endsWith('.html'));
pages.forEach(n => { const h = fs.readFileSync(path.join(ROOT, n), 'utf8'), inc = /js\/v2-incubator\.js\?v=[0-9a-f]+/.test(h);
  if (/^practice/.test(n)) ok(!inc, n + ': practice page has no incubator');
  else if (/js\/v2-god-arrival\.js/.test(h)) ok(inc, n + ': loads the incubator'); });
ok(/XcpIncubator\.remindInto\(\$\('packAfter'\)\)/.test(fs.readFileSync(path.join(ROOT, 'js/v2.js'), 'utf8')), 'hatch review offers "Remind me to feed"'); // stale-pin-ok: checks the hook exists, not a token

if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('incubator: all ok');
