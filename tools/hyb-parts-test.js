#!/usr/bin/env node
/* WHO GAVE WHAT (I084, Dec 7 2026): js/v2-hyb-parts.js, the hybrid strip on the pet sheet / pet page and its part highlight.
 * Runs the real module on the real rules and renderer (tools/parts-matrix.js loads them in a vm, offline); only the canvas and
 * V2Render.lazy are stubbed (lazy runs the picture at once, like a page with no IntersectionObserver).
 *  1. rows(): body / colours / each traded part named by the rules (partDef), the parent's name; an old plan (no parts) gets its mark row;
 *     a plain pet has no rows and no strip
 *  2. stripHtml(): one button per row and a link to that mix (and body) on hybrids.html
 *  3. region() / overlayFrame() on made-up pixels: changed pixels only, never the DNA badge or the key backdrop; a gold ring round the part
 *  4. show() with the real renderer: tapping a traded part outlines pixels the part really drew (6+), inside the pet; body lights the whole pet;
 *     a picture still in the worker (blank) paints nothing and starts no glow */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const M = require('./parts-matrix.js'), c = M.c, V = M.V, R = M.R;
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js/v2-hyb-parts.js'), 'utf8'), c, { filename: 'js/v2-hyb-parts.js' });
const H = c.V2HybParts;
let n = 0, fails = 0; const ok = (k, m) => { n++; console.log((k ? 'ok   ' : 'FAIL ') + m); if (!k) fails++; };

/* 1 */
const art = M.art('pepe', 'wojak', [{ sp: 'wojak', part: 'eyes' }]); art.hybrid.color = 'wojak';
const pet = { id: 7, species: art.hybrid.key, stage: 3, art };
const rows = H.rows(pet);
ok(rows.length === 3 && rows[0].k === 'body' && rows[0].sp === 'pepe' && rows[1].k === 'color' && rows[1].sp === 'wojak', 'rows: body from Pepe, colours from Wojak (' + rows.map(r => r.what + '=' + r.sp).join(', ') + ')');
ok(rows[2].k === 'part' && rows[2].sp === 'wojak' && rows[2].what.toLowerCase() === V.partDef('wojak', 'eyes').label.toLowerCase(), 'rows: the traded part carries the rules’ own name ("' + rows[2].what + '")');
const old = { id: 8, species: art.hybrid.key, stage: 3, art: Object.assign({}, art, { hybrid: Object.assign({}, art.hybrid, { parts: undefined, feature: 'side' }) }) };
const oR = H.rows(old);
ok(oR.some(r => r.k === 'mark' && r.what === 'Side mark' && r.sp === 'wojak'), 'rows: a hybrid from before part trading shows the colour parent’s side mark');
ok(H.rows({ id: 10, species: art.hybrid.key, stage: 3, art: null, hybrid: art.hybrid }).length === 3, 'rows: a light world\u2019s pet (no art, plan on p.hybrid) still has its rows');
ok(H.stripHtml(Object.assign({}, pet, { stage: 0 })) === '', 'strip: none on an egg (its parts are not drawn yet)');
ok(H.rows({ id: 9, species: 'pepe', stage: 3, art: { species: 'pepe' } }).length === 0 && H.stripHtml({ id: 9, art: {} }) === '', 'a plain pet: no rows, no strip');

/* 2 */
const html = H.stripHtml(pet);
ok((html.match(/data-hp="/g) || []).length === rows.length, 'strip: one button per row');
ok(html.indexOf('hybrids.html#mix=' + encodeURIComponent(art.hybrid.key) + '&#38;body=pepe') >= 0, 'strip: links to this mix and body on hybrids.html');
ok(html.indexOf('Wojak') >= 0 && /Body/.test(html), 'strip: names the parent of each part');

/* 3 */
const px = (fill) => { const d = new Uint8ClampedArray(4096); for (let j = 0; j < 1024; j++) { const v = fill(j); d[j * 4] = v[0]; d[j * 4 + 1] = v[1]; d[j * 4 + 2] = v[2]; d[j * 4 + 3] = 255; } return { data: d, width: 32, height: 32 }; };
const KEY = [255, 0, 255], BODY = [40, 160, 60], EYE = [250, 250, 250];
const inBody = j => (j & 31) >= 8 && (j & 31) < 24 && (j >> 5) >= 8 && (j >> 5) < 28, inEye = j => (j & 31) >= 12 && (j & 31) < 15 && (j >> 5) >= 12 && (j >> 5) < 14, inBadge = j => (j & 31) > 26 && (j >> 5) < 4;
const A = px(j => inBadge(j) ? [1, 2, 3] : inEye(j) ? EYE : inBody(j) ? BODY : KEY), B = px(j => inBadge(j) ? [9, 9, 9] : inBody(j) ? BODY : KEY);
const m = H.region(A, B);
ok(m.n === 6 && [12 * 32 + 12, 13 * 32 + 14].every(j => m[j]) && !m[0] && !m[2 * 32 + 30], 'region: only the changed pixels (' + m.n + '), never the backdrop or the DNA badge');
const sil = H.region(A, null);
ok(sil.n === 16 * 20 && !sil[0], 'region without a second picture: the whole pet (' + sil.n + ' pixels)');
const ov = H.overlayFrame(m), at = (x, y) => Array.from(ov.data.slice((y * 32 + x) * 4, (y * 32 + x) * 4 + 4));
ok(at(12, 12)[3] === 0 && at(11, 12).join() === '255,201,60,255' && at(0, 0)[3] === 150, 'overlay: the part clear, a gold ring round it, the rest dimmed');

/* 4 */
let painted = null, glow = 0;
const cv = { width: 32, height: 32, classList: { add() { glow++; }, remove() {} }, get offsetWidth() { return 32; } };
const Rs = Object.assign({}, R, { lazy: (cvs, make) => { painted = make()[0]; }, paint: () => {} });
c.V2Render = Rs;
ok(H.show(cv, pet, rows[2]) && painted && glow === 1, 'show: a part tap paints one overlay and starts the glow');
const clear = []; for (let j = 0; j < 1024; j++) if (painted.data[j * 4 + 3] === 0) clear.push(j);
const full = R.framesWith(Object.assign({}, art, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }), 3, [], [])[0];
ok(clear.length >= 6 && clear.every(j => !(full.data[j * 4] === 255 && full.data[j * 4 + 1] === 0 && full.data[j * 4 + 2] === 255)), 'show: the real renderer’s Wojak eyes light ' + clear.length + ' pixels');
const silN = H.region(full, null).n;
ok(clear.length < silN, 'show: the eyes are a part of the pet, not all of it (' + clear.length + ' of ' + silN + ')');
H.show(cv, pet, rows[0]); let bodyClear = 0; for (let j = 0; j < 1024; j++) if (painted.data[j * 4 + 3] === 0) bodyClear++;
ok(bodyClear === silN, 'show: Body lights the whole pet (' + bodyClear + ' pixels)');
glow = 0; c.V2Render = Object.assign({}, Rs, { framesWith: () => [{ data: new Uint8ClampedArray(4096), width: 32, height: 32 }] });
H.show(cv, pet, rows[2]); let any = 0; for (let j = 0; j < 4096; j++) any += painted.data[j];
ok(any === 0 && glow === 0, 'show: a picture still in the picture worker paints nothing and starts no glow');
c.V2Render = R;
console.log(`hyb-parts: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
