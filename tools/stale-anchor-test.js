#!/usr/bin/env node
/* grok-audit (Dec 3 2026): two Grok-era leftovers in the replay path.
 * 1. Runs tags name their pet list by a 2-character anchor (block mod 1,024). A tag planned ~1,024 blocks ago wraps onto
 *    a NEWER block, so the burn would be read against a different pet list. The check before signing now refuses a runs
 *    tag whose anchor is more than 900 blocks old (the player presses the button again and gets a fresh tag).
 * 2. tools/lib/native-sha.js swaps the loaded rules' pure-JS sha256 for Node's crypto in Node-only replays: same digests. */
'use strict';
const crypto = require('crypto');
const L = require('./lib/load-rules');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

const c = L.load(), V = c.V2Rules, P = c.PetCore;
/* native sha: same digest as the pure-JS one, ASCII and not */
ok(P.sha256Hex.__native === true, 'load-rules installs the native sha256');
const js = P.sha256Hex.js;
const samples = ['', 'a', 'pet:hatch', '0'.repeat(64), 'x'.repeat(1000), 'émoji 🐸 pet', '\u0000\u007f', 'ÿ'];
for (let i = 0; i < 200; i++) samples.push(crypto.randomBytes(1 + (i % 90)).toString(i % 3 ? 'hex' : 'base64'));
ok(samples.every(s => P.sha256Hex(s) === js(s)), 'native sha256 = pure-JS sha256 on ' + samples.length + ' inputs (ASCII and not)');
ok(P.sha256Hex(12345) === js(12345), 'a number is hashed as its string');

/* stale runs anchor */
const tip = 978700, b = tip + 1, me = 'bc1qtest';
const w = V.replay([], {}, [], { tip, live: c.LiveEngine.RealCore }); w.tip = tip;
const code = a => (a % 1024).toString(32).toUpperCase().padStart(2, '0');
const why = age => { const tag = 'pet:fr:' + code(b - age) + ':11'; const t = V.parseTag(tag); return { t, r: V.sendBlock(w, { tag, amount: 0.00000001 }, tip, { me }) }; };
const stale = r => typeof r === 'string' && /planned too long ago/.test(r);
const t1 = why(1).t; ok(t1 && t1.runs && typeof t1.a === 'number', 'a runs tag parses with its anchor');
[1, 120, 500, 900].forEach(age => ok(!stale(why(age).r), 'anchor ' + age + ' blocks old is not called stale'));
[901, 1000, 1023].forEach(age => ok(stale(why(age).r), 'anchor ' + age + ' blocks old is refused before signing'));

console.log('stale-anchor-test: ' + (fail ? fail + ' failed' : 'all ok'));
process.exit(fail ? 1 : 0);
