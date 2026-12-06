#!/usr/bin/env node
/* price-weather-test (Dec 6 2026): tools/lib/price-weather.js must keep working, or `run-tests --weather` (the nightly check that
 * every test survives a Fire Sale or a halving where it burns) would silently test nothing. Checks: each rules anchor matches once,
 * each weather moves the prices it should from its block and never before it. */
'use strict';
const path = require('path'), { execFileSync } = require('child_process'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..'), PW = require('./lib/price-weather');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };

const text = fs.readFileSync(path.join(ROOT, 'js', 'v2-rules.js'), 'utf8');
let patched = null; try { patched = PW.patch(text, PW.parse('sale+halving@979100')); } catch (e) { console.log(e.message); }
ok(!!patched && patched !== text, 'every rules anchor the weather patches matches exactly once');
ok(PW.patch(text, null) === text, 'no weather = the rules text unchanged');
let bad = null; try { PW.parse('rain'); } catch (e) { bad = e.message; }
ok(/unknown weather/.test(bad || ''), 'an unknown weather is refused (' + bad + ')');

const B = 979100;
/* each weather in its own process, loaded the way tests load the rules (tools/lib/load-rules.js reads js/v2-rules.js from disk) */
const probe = `const L = require(${JSON.stringify(path.join(ROOT, 'tools/lib/load-rules.js'))}); const V = L.load().V2Rules;
const w = { kekMythic: { block: 972869 }, funtrumpMythic: { block: 973365 }, homerMythic: { block: 974841 }, fire: { sales: [], next: 1e9 }, tip: ${B - 1} }, bare = Object.assign({}, w, { tip: undefined });
const at = b => { const c = V.costsAt(w, b); return { hatch: c.hatch, breed: c.breed, sale: c.sale, era: c.era }; };
const md5 = require('crypto').createHash('md5').update(require('fs').readFileSync(${JSON.stringify(path.join(ROOT, 'js/v2-rules.js'))}, 'utf8')).digest('hex');
console.log(JSON.stringify({ before: at(${B - 1}), at: at(${B}), mid: at(${B + 20}), late: at(${B + 200}), bare: { sale: V.costsAt(bare, ${B}).sale, era: V.costsAt(bare, ${B}).era }, md5 }));`;
const run = wx => JSON.parse(execFileSync(process.execPath, ['-e', probe], { cwd: ROOT, env: Object.assign({}, process.env, wx ? { XP_WEATHER: wx, NODE_OPTIONS: '--require ' + path.join(ROOT, 'tools/lib/price-weather.js') } : { XP_WEATHER: '' }), encoding: 'utf8' }).trim().split('\n').pop());
const base = run(null), sale = run('sale@' + B), end = run('saleend@' + B), none = run('nosale@' + B), halv = run('halving@' + B);
const r = (a, b) => Math.abs(a - b) < 1e-6;
ok(sale.md5 === base.md5 && halv.md5 === base.md5, 'the rules file read from disk is untouched (MD5 pins still see the reviewed file)');
ok(!sale.bare.sale && halv.bare.era === base.bare.era, 'a hand-made world with no tip (tests of the price rules themselves) gets no weather');
ok(!base.at.sale && r(base.at.hatch, base.before.hatch), 'no weather: no sale at ' + B + ' (hatch ' + base.at.hatch + ')');
ok(sale.at.sale && sale.mid.sale && !sale.late.sale && !sale.before.sale && r(sale.before.hatch, base.before.hatch), 'sale: on at ' + B + ' and 20 blocks later, off 200 later, prices before ' + B + ' untouched');
ok(r(sale.at.hatch, base.at.hatch * 0.31), 'sale: hatch at the sale price (' + sale.at.hatch + ' vs ' + base.at.hatch + ')');
ok(end.at.sale && !end.mid.sale, 'saleend: on at ' + B + ', prices back up 20 blocks later (a test still burning sees them rise)');
ok(!none.at.sale && r(none.at.hatch, base.at.hatch), 'nosale: normal prices');
ok(halv.at.era === base.at.era + 1 && r(halv.at.hatch, base.at.hatch / 2) && r(halv.before.hatch, base.before.hatch), 'halving: one more halving at ' + B + ' (era ' + base.at.era + ' -> ' + halv.at.era + ', hatch ' + base.at.hatch + ' -> ' + halv.at.hatch + '), none before');
/* every opt-out names its reason */
const sk = fs.readdirSync(__dirname).filter(f => /-test\.js$/.test(f)).map(f => [f, (fs.readFileSync(path.join(__dirname, f), 'utf8').match(/price-weather-skip:[^\n]*/) || [])[0]]).filter(x => x[1] && x[0] !== 'price-weather-test.js');
sk.forEach(x => console.log('  opt-out ' + x[0] + ': ' + x[1]));
ok(sk.every(x => /price-weather-skip:\s*[a-z, +]+\(\s*\S[^)]{8,}\)/.test(x[1])), 'every price-weather-skip says why (' + sk.length + ' tests opt out of part of the weather)');
ok(JSON.stringify(PW.skips(path.join(__dirname, 'halving-keep-test.js'))) === '["halving"]', 'halving-keep-test opts out of the halving weather only');
console.log('price-weather-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
