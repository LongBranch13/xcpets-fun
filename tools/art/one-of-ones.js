#!/usr/bin/env node
/* one-of-ones (Dec 6 2026, art tools; Jake tapped "Build all"). The 1-of-1 pets Bo Jackson, Rarepigeon and Old Hickory Pepe are drawn
 * from baked pixel files (js/bo-sprite.js, js/rarepigeon-sprite.js, js/jackson-sprite.js). The Python scripts that baked them were lost,
 * so nobody could change a pixel without hand-editing a 36 KB line of JSON. Their editable source now lives in
 * art/one-of-ones/<key>.sprite (plain text: palette lines, then each stage and gear frame as 32 rows of 32 letters, '.' = clear),
 * and this tool bakes it back into the js file, byte for byte.
 *
 *   node tools/art/one-of-ones.js bake [key]      write js/<file> from art/one-of-ones/<key>.sprite (all keys when none given)
 *   node tools/art/one-of-ones.js check           every baked file matches its source (tools/one-of-ones-test.js runs this)
 *   node tools/art/one-of-ones.js extract [key]   rebuild the .sprite source from the js file (only if a source is ever lost again)
 *
 * After a bake, bump the file's ?v= token on the pages that load it (every game page; see CLAUDE.md "Cache-busting"). */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), SRC = path.join(ROOT, 'art', 'one-of-ones');
const KEYS = { bo: 'js/bo-sprite.js', rarepigeon: 'js/rarepigeon-sprite.js', jackson: 'js/jackson-sprite.js' };

/* the baked layout: { NAME, POWER, PAL on the first line, then STAGES and GEAR each on their own line (Python json.dumps spacing) */
function js(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return '[' + v.map(js).join(', ') + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).map(k => JSON.stringify(k) + ': ' + js(v[k])).join(', ') + '}';
  return JSON.stringify(v);
}
function emit(s) {
  const first = [], rest = [];
  s.order.forEach(k => { const part = k + ': ' + js(s.data[k]); (k === 'STAGES' || k === 'GEAR' ? rest : first).push(part); });
  return s.head.join('\n') + '\n(function (root) { var ' + s.v + ' = { ' + [first.join(', ')].concat(rest).join(',\n  ') + ' };\n' +
    "  if (typeof module === 'object' && module.exports) module.exports = " + s.v + '; else root.' + s.g + ' = ' + s.v + '; })(this);\n';
}

/* ---- the .sprite text format ---- */
function write(key, s) {
  const L = ['# ' + key + ' 1 of 1. Edit the pixels here, then run: node tools/art/one-of-ones.js bake ' + key,
    '# Each "pal" line maps one letter to a colour. "." is clear. Every stage / gear frame is 32 rows of 32 letters.',
    '# The js file it makes: ' + s.file, 'var ' + s.v, 'global ' + s.g, 'order ' + s.order.join(' ')];
  s.head.forEach(h => L.push('head ' + h));
  if ('NAME' in s.data) L.push('name ' + s.data.NAME);
  if ('POWER' in s.data) L.push('power ' + s.data.POWER);
  Object.keys(s.data.PAL).forEach(k => L.push('pal ' + k + ' ' + s.data.PAL[k]));
  const grid = (title, g) => { L.push(''); L.push('== ' + title); if (g === null) L.push('(none)'); else g.forEach(r => L.push(r)); };
  s.data.STAGES.forEach((g, i) => grid('stage ' + i, g));
  Object.keys(s.data.GEAR || {}).forEach(id => s.data.GEAR[id].forEach((g, i) => grid('gear ' + id + ' ' + i, g)));
  fs.mkdirSync(SRC, { recursive: true }); fs.writeFileSync(path.join(SRC, key + '.sprite'), L.join('\n') + '\n');
}
function read(key) {
  const txt = fs.readFileSync(path.join(SRC, key + '.sprite'), 'utf8').split('\n'), s = { file: KEYS[key], head: [], data: { PAL: {}, STAGES: [] } };
  let cur = null;
  for (const line of txt) {
    if (line.startsWith('#')) continue;
    const m = /^== (stage (\d+)|gear (\S+) (\d+))$/.exec(line);
    if (m) { cur = []; if (m[2] != null) s.data.STAGES[+m[2]] = cur; else { const G = s.data.GEAR || (s.data.GEAR = {}); (G[m[3]] || (G[m[3]] = []))[+m[4]] = cur; } continue; }
    if (cur) { if (line === '(none)') { if (s.data.STAGES.includes(cur)) throw new Error(key + ': a stage cannot be empty'); for (const id in s.data.GEAR) s.data.GEAR[id] = s.data.GEAR[id].map(g => g === cur ? null : g); cur = null; } else if (line.trim()) cur.push(line.trim()); continue; }
    const [w, ...r] = line.split(' '), v = r.join(' ');
    if (w === 'var') s.v = v; else if (w === 'global') s.g = v; else if (w === 'order') s.order = r; else if (w === 'head') s.head.push(v);
    else if (w === 'name') s.data.NAME = v; else if (w === 'power') s.data.POWER = Number(v); else if (w === 'pal') s.data.PAL[r[0]] = r[1];
  }
  const grids = s.data.STAGES.concat(...Object.values(s.data.GEAR || {}));
  grids.forEach((g, i) => { if (g === null) return; if (g.length !== 32 || g.some(r => r.length !== 32)) throw new Error(key + ': frame ' + i + ' is not 32 x 32');
    g.forEach(r => { for (const c of r) if (c !== '.' && !(c in s.data.PAL)) throw new Error(key + ': letter "' + c + '" has no pal line'); }); });
  return s;
}
function fromJs(key) {
  const file = KEYS[key], text = fs.readFileSync(path.join(ROOT, file), 'utf8'), at = text.indexOf('(function (root) {');
  const m = /var (\w+) = /.exec(text.slice(at)), g = /else root\.(\w+) = /.exec(text);
  delete require.cache[require.resolve(path.join(ROOT, file))];
  const data = require(path.join(ROOT, file));
  return { file, v: m[1], g: g[1], head: text.slice(0, at).replace(/\n$/, '').split('\n'), order: Object.keys(data), data };
}

module.exports = { KEYS, read, emit };
if (require.main === module) {
const [cmd = 'check', only] = process.argv.slice(2), keys = only ? [only] : Object.keys(KEYS);
if (only && !KEYS[only]) { console.error('unknown key ' + only + ' (' + Object.keys(KEYS).join(', ') + ')'); process.exit(2); }
let bad = 0;
for (const k of keys) {
  if (cmd === 'extract') { const s = fromJs(k); write(k, s); const same = emit(read(k)) === fs.readFileSync(path.join(ROOT, s.file), 'utf8'); console.log((same ? 'ok   ' : 'FAIL ') + 'art/one-of-ones/' + k + '.sprite from ' + s.file + (same ? '' : ' (does not bake back the same)')); if (!same) bad++; }
  else if (cmd === 'bake') { const s = read(k); fs.writeFileSync(path.join(ROOT, s.file), emit(s)); console.log('baked ' + s.file + ' from art/one-of-ones/' + k + '.sprite'); }
  else if (cmd === 'check') { const s = read(k), same = emit(s) === fs.readFileSync(path.join(ROOT, s.file), 'utf8'); console.log((same ? 'ok   ' : 'FAIL ') + s.file + (same ? ' matches art/one-of-ones/' + k + '.sprite' : ' differs from art/one-of-ones/' + k + '.sprite: edit the .sprite file and run node tools/art/one-of-ones.js bake ' + k)); if (!same) bad++; }
  else { console.error('usage: node tools/art/one-of-ones.js bake|check|extract [key]'); process.exit(2); }
}
if (bad) process.exit(1);
}
