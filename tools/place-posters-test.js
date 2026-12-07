#!/usr/bin/env node
/* place posters (Dec 4 2026): every place card the home page draws (canvas[data-scene] in index.html) shows a still picture from the first
 * paint (css/front.css, img/places/poster-<scene>.png), so a slow phone never shows empty dark boxes for 20 s. Fails when a card has no
 * picture, a picture is missing or too big for a slow phone, or a picture has no card. Remake them with node tools/place-posters.js. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), css = fs.readFileSync(path.join(ROOT, 'css/front.css'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const scenes = [...new Set([...html.matchAll(/<canvas[^>]*data-scene="([a-z0-9-]+)"/g)].map(m => m[1]))];
ok(scenes.length >= 5, 'index.html has its place cards (' + scenes.join(', ') + ')');
ok(/css\/front\.css/.test(html), 'index.html loads css/front.css');
let total = 0;
for (const s of scenes) {
  const f = path.join(ROOT, 'img/places/poster-' + s + '.png'), there = fs.existsSync(f);
  ok(there, s + ': picture img/places/poster-' + s + '.png exists');
  if (there) { const b = fs.readFileSync(f); total += b.length; ok(b.slice(1, 4).toString() === 'PNG', s + ': picture is a PNG'); ok(b.length < 12000, s + ': picture is small (' + b.length + ' bytes)');
    ok(b.readUInt32BE(16) === 320 && b.readUInt32BE(20) === 180, s + ': picture is 320x180 like the card'); }
  ok(new RegExp('canvas\\[data-scene="' + s + '"\\]\\{background-image:url\\(\\.\\./img/places/poster-' + s + '\\.png\\)').test(css), s + ': css/front.css shows the picture on the card');
}
ok(total < 40000, 'all pictures together stay light (' + total + ' bytes)');
for (const f of fs.readdirSync(path.join(ROOT, 'img/places'))) { const m = /^poster-(.+)\.png$/.exec(f); if (m) ok(scenes.includes(m[1]), f + ' still has a card on the home page'); }
/* the belt keeps its size from the first paint: index.html's inline width rule = v2-front-hero.js start()'s rule (else it grows ~40 px late) */
const hero = fs.readFileSync(path.join(ROOT, 'js/v2-front-hero.js'), 'utf8');
const ruleOf = (t, re) => { const m = re.exec(t); return m ? m.slice(1).join(',') : null; };
const inl = ruleOf(html, /c\.width=w<(\d+)\?(\d+):w<(\d+)\?(\d+):(\d+)/), jsr = ruleOf(hero, /W = cw < (\d+) \? (\d+) : cw < (\d+) \? (\d+) : (\d+);/);
ok(inl && jsr && inl === jsr, 'belt width at first paint matches the belt script (' + inl + ' vs ' + jsr + ')');
console.log('place-posters-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
