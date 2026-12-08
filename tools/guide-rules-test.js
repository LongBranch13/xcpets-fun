#!/usr/bin/env node
/* The Guide (guide.html + rules.html; until Dec 5 2026 rules-short, how-it-works, pets, rules) must say what js/v2-rules.js does (Dec 4 2026, Jake: "Our guide is probably wrong";
 * it was: dead pets still "14 days, Legendaries stay" after the by-tier rule, Discard "free, browser only" after it went on chain, lucky
 * drops "a saved spin" after they became Gear Dust, and no word on the Pantry, Meat Grinder, daily loot, gear forge or seat battles).
 *
 * 1. Every price span names its rules number: <span data-cost="BASE" data-ck="EXPR">. EXPR (see SCOPE) must equal BASE, so a price
 *    change in the rules turns this red until the Guide changes too. (The page shows BASE at today's halvings; HatchBot does the same.)
 * 2. Every other rules number the Guide states as a fact sits in <span data-rv="EXPR">text</span>: the number in the text must equal EXPR.
 * 3. Every switch-on gate (ACTIVATE_*_BLOCK) in the rules is covered: its block number appears in a Guide page, or
 *    tools/guide-gates.json says what the Guide calls it ("guide: <words the pages must contain>") or why players need no
 *    Guide text ("skip: <reason>", e.g. a replay fix that changes nothing a player does). A NEW gate turns this red until the Guide
 *    covers it. `--gaps` lists the gates that need one.
 * 4. Every data-cp line has a builder in js/v2-community.js (pages and HatchBot rebuild them from the live community state).
 * 5. HatchBot's plain answers (hatchbot/faq.js, Dec 5 2026) name their rules numbers the same way ({$BASE=EXPR} / {N=EXPR}).
 * Test: node tools/guide-rules-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGES = ['guide.html', 'rules.html']; /* guide-redirect-1205: the old rules-short / how-it-works / pets pages only forward to guide.html */
const FIX = path.join(ROOT, 'tools', 'guide-gates.json');
const CTX = require('./lib/load-rules').load(), V = CTX.V2Rules, PC = CTX.PetCore; /* PC: js/pet-core.js (tier odds, stat bonus, stat roll) */
const B = 99e6; /* "today" for the rules' price helpers: far past every gate */
const C = V.costsAt({}, B); /* base prices (no halving, no sale) */
const M = (k) => V.mealFor(V.THRESHOLDS[k], 'pepe', B); /* meal at stage k: 0 = the hatching meal */
const LP = (pw) => V.retireTierDays({ tier: 3, stats: { vigor: pw } }); /* game days a dead Legendary of power pw waits (0 = never leaves) */
const BAND = (lo, hi) => (LP(lo) === LP(hi) && (lo === 0 || LP(lo - 1) !== LP(lo)) && LP(hi + 1) !== LP(hi) ? LP(lo) : NaN);
const NEVER = () => { let p = 0; while (p < 400 && LP(p) !== 0) p++; return p < 400 ? p : NaN; }; /* lowest power that never leaves */
const LT = (i) => (V.LOOT_TABLE[i][0] - (i ? V.LOOT_TABLE[i - 1][0] : 0)) / 10; /* daily loot odds, % */
/* every switch-on gate, as declared (var lines only, never a comment): G('ACTIVATE_SHINY_BLOCK') */
const src = fs.readFileSync(path.join(ROOT, 'js', 'v2-rules.js'), 'utf8'), gates = {};
src.split('\n').forEach((line) => { if (!/^\s*var\s/.test(line)) return; const code = line.replace(/\/\*.*?\*\/|\/\/.*$/g, ''), re = /\b(ACTIVATE_[A-Z0-9_]+_BLOCK)\s*=\s*(\d+|null)\s*(?=[,;]|$)/g; let m;
  while ((m = re.exec(code))) if (!(m[1] in gates)) gates[m[1]] = m[2] === 'null' ? null : +m[2]; });
const G = (k) => { if (!(k in gates)) throw new Error(k + ' is not a gate in js/v2-rules.js'); return gates[k]; };
const SCOPE = { V, PC, C, M, LP, BAND, NEVER, LT, G };
const ev = (e) => Function(...Object.keys(SCOPE), '"use strict"; return (' + e + ');')(...Object.values(SCOPE));
const num = (t) => Number(String(t).replace(/<[^>]*>/g, '').replace(/[,\s%]/g, ''));
const close = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

let fail = 0, n = 0;
const bad = (m) => { fail++; console.log('FAIL ' + m); };
const html = {}; PAGES.forEach((f) => { html[f] = fs.readFileSync(path.join(ROOT, f), 'utf8'); });
const text = PAGES.map((f) => html[f].replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ')).join(' ');
const textNum = text.replace(/(\d),(?=\d{3}\b)/g, '$1');

/* 1. prices */
PAGES.forEach((f) => {
  const re = /<span\b([^>]*)\bdata-cost="([\d.]+)"([^>]*)>/g; let m;
  while ((m = re.exec(html[f]))) {
    n++; const at = f + ' ' + m[0], ck = /\bdata-ck="([^"]+)"/.exec(m[1] + m[3]);
    if (!ck) { bad(at + ': no data-ck (name the rules number, e.g. data-ck="C.hatch")'); continue; }
    let v; try { v = ev(ck[1]); } catch (e) { bad(at + ': data-ck ' + ck[1] + ' throws ' + e.message); continue; }
    if (!close(v, +m[2])) bad(at + ': the rules say ' + ck[1] + ' = ' + v + ', the Guide says ' + m[2]);
  }
});
/* 2. other rules numbers */
PAGES.forEach((f) => {
  const re = /<span\b[^>]*\bdata-rv="([^"]+)"[^>]*>([^<]*)<\/span>/g; let m;
  while ((m = re.exec(html[f]))) {
    n++; let v; try { v = ev(m[1]); } catch (e) { bad(f + ' data-rv ' + m[1] + ' throws ' + e.message); continue; }
    if (!close(v, num(m[2]))) bad(f + ': the Guide says "' + m[2] + '" but the rules say ' + m[1] + ' = ' + v);
  }
  const loose = (html[f].match(/data-rv="[^"]*"[^>]*>[^<]*</g) || []).length, tight = (html[f].match(/<span\b[^>]*\bdata-rv="[^"]+"[^>]*>[^<]*<\/span>/g) || []).length;
  if (loose !== tight) bad(f + ': a data-rv span holds other tags (keep only the number inside it)');
});
/* 3. gates */
const fix = JSON.parse(fs.readFileSync(FIX, 'utf8')), gaps = [], owed = [];
Object.keys(gates).forEach((g) => {
  const b = gates[g]; if (b == null) return; n++;
  const e = fix[g], said = new RegExp('\\b' + b + '\\b').test(textNum);
  if (e && /^skip: \S/.test(e)) return;
  const later = e && /^later (\d{4}-\d{2}-\d{2}): (\S.*)/.exec(e);
  if (later) { if (new Date(later[1] + 'T23:59:59Z') >= new Date()) { owed.push(g + ' (by ' + later[1] + '): ' + later[2]); return; } bad(g + ': the Guide text owed by ' + later[1] + ' (' + later[2] + ') is late: write it, then make the entry "guide: <words>"'); return; }
  if (e && /^guide: /.test(e)) { const w = e.slice(7).trim(); if (text.toLowerCase().includes(w.toLowerCase())) return; bad(g + ': guide-gates.json says the Guide calls it "' + w + '", but no Guide page has those words'); return; }
  if (e) { bad(g + ': guide-gates.json entry must start "guide: ", "skip: " or "later YYYY-MM-DD: "'); return; }
  if (!said) { gaps.push(g + ' = ' + b); bad(g + ' (block ' + b + ') is not in the Guide: describe it there, or add it to tools/guide-gates.json ("guide: <words>" or "skip: <why players need no Guide text>")'); }
});
Object.keys(fix).forEach((g) => { if (g[0] !== '_' && !(g in gates)) bad('guide-gates.json names ' + g + ', which is not in js/v2-rules.js any more (remove it)'); });
/* 4. data-cp builders */
{ const ctx = { window: {} }; require('vm').runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'v2-community.js'), 'utf8'), ctx); const CP = ctx.window.V2Community;
  PAGES.forEach((f) => { const re = /\bdata-cp="([^"]+)"/g; let m; while ((m = re.exec(html[f]))) { n++; const k = m[1]; if (/^pet:/.test(k) ? !CP.byId(k.slice(4)) : !CP.text[k]) bad(f + ': data-cp="' + k + '" has no builder in js/v2-community.js'); } }); }

/* 5. HatchBot's plain answers (hatchbot/faq.js) carry the same kind of rules numbers: {$BASE=EXPR} prices, {N=EXPR} facts */
{ const faq = fs.readFileSync(path.join(ROOT, 'hatchbot', 'faq.js'), 'utf8'), re = /\{(\$?)([\d.]+)=((?:[^{}]|\{[^{}]*\})+)\}/g; let m, k = 0;
  while ((m = re.exec(faq))) { n++; k++; let v; try { v = ev(m[3]); } catch (e) { bad('hatchbot/faq.js ' + m[0] + ' throws ' + e.message); continue; }
    if (!close(v, +m[2])) bad('hatchbot/faq.js says ' + m[2] + ' but the rules say ' + m[3] + ' = ' + v + (m[1] ? ' (a base price)' : '')); }
  if (k < 40) bad('hatchbot/faq.js: only ' + k + ' rules numbers found (the {N=EXPR} pattern changed?)');
  const bare = faq.split('\n').filter((l) => !/^\s*(\/\*|\*|\/\/|const |export |return )/.test(l)).map((l) => (l.match(/"[^"]*"/g) || []).filter((q) => !/^"#|xcpets\.fun/.test(q)).join(' ').replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '') + (/faq-num-ok/.test(l) ? ' faq-num-ok' : '')).filter((l) => /\d{2,}/.test(l.replace(/\b(1 in 777|pet:hatch1(2|44))\b/g, '')) && !/faq-num-ok/.test(l));
  bare.forEach((l) => bad('hatchbot/faq.js has a bare number (wrap it as {N=EXPR} so this test checks it): ' + l.trim().slice(0, 120))); }

if (owed.length) console.log('owed Guide text (' + owed.length + '):\n  ' + owed.join('\n  '));
if (process.argv.includes('--gaps')) console.log(gaps.join('\n') || '(none)');
console.log('guide-rules-test: ' + n + ' checks, ' + (fail ? fail + ' failed' : 'all ok'));
process.exit(fail ? 1 : 0);
