#!/usr/bin/env node
/* Rejected burns change nothing (Dec 2 2026, place-by-place audit; dev tooling, not a test). Replays api/boot.json with every burn's handle()
 * run on a pass-through proxy of the world that records every write (the replay itself is unchanged). A burn the rules reject must leave
 * the world as it was: before a rejected burn is credited to the Pantry (safety net), no handler may have given anything first.
 * Prints each rejected burn that wrote something (action, block, msg, the paths written), grouped by action and reason.
 *   node tools/feed-pull.js && node --max-old-space-size=9000 tools/reject-clean-audit.js [--json out.json] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
const SCRIPTS = ['js/species-registry.js', 'rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/v2-sales.js', 'js/block-hashes.js'];
const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')) };
win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
win.addEventListener = () => {}; win.window = win; win.self = win;
const c = vm.createContext(win), ANCH = 'var np0 = w.nextPet, res = handle(w, r, t, amt, bh, L);';
/* the recorder: writes go through to the real world, each one is noted by path */
let REC = null; const PX = new WeakMap(), RAW = new WeakMap(); const raw = v => (v !== null && typeof v === 'object' && RAW.has(v) ? RAW.get(v) : v);
function wrap(v, p) { if (v === null || typeof v !== 'object') return v; if (RAW.has(v)) return v; let x = PX.get(v); if (x) return x.p === p || !REC ? x.px : mk(v, p); return mk(v, p); }
function mk(v, p) { const isC = v instanceof Map || v instanceof Set; let px;
  if (isC) { px = new Proxy(v, { get(o, k) { const f = Reflect.get(o, k, o); if (typeof f !== 'function') return f;
      if (k === 'set' || k === 'add' || k === 'delete' || k === 'clear') return function () { if (REC) REC.push(p + '.' + k + '(' + String(arguments[0]).slice(0, 20) + ')'); const a = Array.from(arguments, raw); const out = f.apply(o, a); return out === o ? px : out; };
      if (k === 'get') return function (key) { return wrap(o.get(key), p + '[' + String(key).slice(0, 12) + ']'); }; return f.bind(o); } }); }
  else px = new Proxy(v, { get(o, k, r) { const d = Object.getOwnPropertyDescriptor(o, k); if (d && d.get) return d.get.call(r); if (d && !d.configurable && !d.writable) return d.value; const x = o[k]; return typeof x === 'function' ? x : wrap(x, p + '.' + String(k)); },
    set(o, k, val) { if (REC) REC.push(p + '.' + String(k)); o[k] = raw(val); return true; },
    deleteProperty(o, k) { if (REC) REC.push(p + '.' + String(k) + ' (delete)'); delete o[k]; return true; },
    defineProperty(o, k, d) { if (REC) REC.push(p + '.' + String(k)); if ('value' in d) d = Object.assign({}, d, { value: raw(d.value) }); return Reflect.defineProperty(o, k, d); } });
  PX.set(v, { p, px }); RAW.set(px, v); return px; }
win.__rec = function (handle, w, r, t, amt, bh, L) { REC = []; const res = handle(wrap(w, 'w'), r, t, amt, bh, L), got = REC; REC = null;
  if (res && res.kind === 'rejected') { const wr = got.filter(x => !/^w\.log\b|^w\._|\._[a-zA-Z]/.test(x) && !LIVE.test(x)); if (wr.length) BAD.push({ b: r.block_index, src: r.source, tag: r.tag, amt, action: t.action, msg: res.msg, writes: [...new Set(wr)].slice(0, 12) }); NREJ++; }
  return res; };
let BAD = [], NREJ = 0;
/* bringing a pet to the burn's block (liveAt / finish: stage, death, Mythic, slots; cemLive: a zombie's feral / crumble clock) and the one-move-per-block mark happen before any judgement and give nothing */
const LIVE = /^w\.(byId|pets)\.\d+\.(mythicCare|deathBlock|dead|neglected|stage|stageName|ageDays|fedDays|capacity|maxCap|allSlots|openSlots(\.\w+)?|ascended|hungry|nextMeal|careTarget|starveAt|hp|feral|zombie\\.feralAt|zombie\\.crumbleAt)$|^w\.(everMythic(\.\d+)?|mythicOwners|moveAt(\.\d+)?)$/;
for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG}', c); continue; }
  const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue; let s = fs.readFileSync(p, 'utf8');
  if (f === 'js/v2-rules.js') { if (s.split(ANCH).length !== 2) throw new Error('reject-clean-audit: handle anchor not found once'); s = s.replace(ANCH, () => 'var np0 = w.nextPet, res = window.__rec(handle, w, r, t, amt, bh, L);'); }
  vm.runInContext(s, c, { filename: f }); }
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8')), V = c.V2Rules;
const H = Object.assign({}, c.XCPETS_BLOCK_HASHES, boot.hashes), dex = boot.dex && c.V2Sales && c.V2Sales.normalizeDex ? c.V2Sales.normalizeDex(boot.dex) : boot.dex || undefined;
const t0 = Date.now(), w = V.replay(boot.rows, H, [], { tip: boot.tip, live: c.LiveEngine.RealCore, dex });
console.log('replayed to ' + w.tip + ' in ' + ((Date.now() - t0) / 1000 | 0) + ' s; rejected burns ' + NREJ + ', of them wrote something: ' + BAD.length);
const g = {}; BAD.forEach(x => { const k = x.action + ' | ' + String(x.msg).replace(/[#\d.]+/g, 'N').slice(0, 70); (g[k] = g[k] || []).push(x); });
Object.keys(g).sort((a, b) => g[b].length - g[a].length).forEach(k => { const x = g[k]; console.log(String(x.length).padStart(5) + '  ' + k + '\n       e.g. ' + x[0].b + ' ' + x[0].tag.slice(0, 40) + ' amt ' + x[0].amt + ' writes: ' + x[0].writes.join(', ').slice(0, 300)); });
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(BAD, null, 1));
