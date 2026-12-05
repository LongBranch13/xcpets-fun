#!/usr/bin/env node
/* HatchBot /bug routing (Dec 4 2026): each player report lands on GitHub with its area label, an owner and where to look;
 * wallet / burn reports get 'priority:top'. Checks real-sounding reports, that every owner's files and tests exist, and that
 * bugs-to-issues.js files the issue with the router's labels and note (stubbed Cloudflare + GitHub). */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const R = require('../hatchbot/bug-routes.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const cases = [
  ['my burn has been stuck in the mempool for 3 hours, fee was 0.2 sat/vB', 'wallet-burns', true],
  ['I burned 50k XCPETS for the halo and nothing happened', 'wallet-burns', true],
  ['XCP Wallet popup never opens when I press Sign', 'wallet-burns', true],
  ['the seance button stays grey on grave #100790', 'cemetery', false],
  ['zombie raise failed and turned my pet to dust', 'cemetery', false],
  ['site is frozen for 10 seconds every time I open My Pets', 'loading', false],
  ['page keeps loading forever, blank screen', 'loading', false],
  ['my eggs hatched but the reveal never showed', 'hatch', false],
  ['the starter pack welcome gift only gave me 2 eggs', 'hatch', false],
  ['new armor from the forge does not show on my pet', 'gear', false],
  ['Motel says my hybrid can not breed again', 'breeding-market', false],
  ['raid boss HP did not go down after my attack', 'fights-raids', false],
  ['Pantheon seat battle shows the wrong god', 'fights-raids', false],
  ['Feed all overfed my pet, pantry is empty now', 'feeding', false],
  ['pet card shows a broken picture for my Homer', 'my-pets', false],
  ['HatchBot posted the Swamp Report twice', 'hatchbot', false],
  ['something weird happened', 'triage', false],
];
for (const [text, area, top] of cases) {
  const r = R.route(text);
  ok(r.owner.key === area, JSON.stringify(text) + ' -> ' + r.owner.key + ' (want ' + area + ')');
  ok(r.top === top, JSON.stringify(text) + ' top=' + r.top);
  ok(r.labels[0] === 'player-bug' && r.labels.includes('area:' + area), 'labels ' + r.labels);
  ok(r.labels.includes('priority:top') === top, 'priority label ' + r.labels);
  ok(r.areas.length >= 1 && r.areas.length <= 3, 'at most 3 areas');
}
/* a wallet word wins the owner even when the report is mostly about another place */
const mix = R.route('cemetery grave zombie seance halo: I signed the burn and got nothing');
ok(mix.owner.key === 'wallet-burns' && mix.top && mix.labels.includes('area:cemetery'), 'money first, place kept as a second label: ' + mix.labels);
ok(/Top priority/.test(R.routeNote(mix)) && /Also mentions/.test(R.routeNote(mix)), 'note says top priority and the other area');
/* whole words only: "saturday" is not sats, "digital" is not dig, "lookup" is not a gear look */
ok(R.route('on saturday the digital lookup was fine').owner.key === 'triage', 'no partial-word matches');

/* every owner's files and tests exist (globs: at least one match) */
const exists = p => { p = p.trim().split(' ')[0]; if (!p.includes('*')) return fs.existsSync(path.join(ROOT, p));
  const dir = path.join(ROOT, path.dirname(p)), re = new RegExp('^' + path.basename(p).replace(/[.]/g, '\\.').replace(/\*/g, '.*') + '$');
  return fs.existsSync(dir) && fs.readdirSync(dir).some(f => re.test(f)); };
for (const a of R.AREAS) {
  ok(a.owner && a.key && /^[0-9a-f]{6}$/.test(a.color), a.key + ' has owner + colour');
  a.where.replace(/\(.*?\)/g, '').split(',').forEach(w => ok(exists(w), a.key + ': ' + w.trim() + ' exists'));
  a.test.split(';').forEach(t => ok(exists(t.trim().replace(/^node\s+/, '')), a.key + ': ' + t.trim() + ' exists'));
}
const defs = R.labelDefs();
ok(defs.length === R.AREAS.length + 2 && defs.every(d => d.name.length <= 50 && d.description.length <= 100), 'label definitions fit GitHub');

/* bugs-to-issues.js end to end with stubs */
(async () => {
  const issues = [], labels = [], deleted = [];
  const kv = { inbox: '1', 'daily:last': new Date().toISOString().slice(0, 10),
    'bug:1:2': JSON.stringify({ text: 'my burn is stuck, fee too low', quoted: '', name: 'Evan', at: '2026-12-04T12:00:00Z' }),
    'bug:1:3': JSON.stringify({ text: 'grave #5 seance button grey', quoted: '', name: 'Jacob', at: '2026-12-04T12:01:00Z' }) };
  global.fetch = async (url, o) => {
    o = o || {}; const res = (j, okk = true) => ({ ok: okk, status: okk ? 200 : 404, json: async () => j, text: async () => (typeof j === 'string' ? j : JSON.stringify(j)) });
    if (url.includes('api.github.com')) { const b = JSON.parse(o.body); if (url.endsWith('/labels')) labels.push(b.name); else issues.push(b); return res({}); }
    if (url.endsWith('/namespaces?per_page=100')) return res({ result: [{ id: 'NS', title: 'hatchbot-bugs' }] });
    if (url.includes('/keys?prefix=bug:')) return res({ result: Object.keys(kv).filter(k => k.startsWith('bug:')).map(name => ({ name })) });
    const m = url.match(/\/values\/(.+)$/); if (m) { const k = decodeURIComponent(m[1]);
      if (o.method === 'DELETE') { deleted.push(k); delete kv[k]; return res({}); }
      return k in kv ? res(kv[k]) : res(null, false); }
    return res({ result: [] });
  };
  Object.assign(process.env, { CLOUDFLARE_API_TOKEN: 'x', CLOUDFLARE_ACCOUNT_ID: 'x', GITHUB_TOKEN: 'x', GITHUB_REPOSITORY: 'o/r' });
  const log = console.log; console.log = () => {};
  require('../hatchbot/bugs-to-issues.js');
  for (let i = 0; i < 50 && issues.length < 2; i++) await new Promise(r => setTimeout(r, 10));
  await new Promise(r => setTimeout(r, 30)); console.log = log;
  ok(issues.length === 2, 'two issues filed');
  const [burn, grave] = issues;
  ok(burn.title.startsWith('🔥') && burn.labels.includes('priority:top') && burn.labels.includes('area:wallet-burns'), 'burn report: ' + burn.labels);
  ok(/\*\*Owner:\*\* Wallet and burns/.test(burn.body) && /sign-gate-test/.test(burn.body) && /Evan/.test(burn.body), 'burn body has owner, test, reporter');
  ok(grave.title.startsWith('🐞') && grave.labels.includes('area:cemetery') && !grave.labels.includes('priority:top'), 'grave report: ' + grave.labels);
  ok(labels.includes('area:cemetery') && labels.includes('priority:top') && labels.includes('area:triage'), 'labels created');
  ok(deleted.includes('bug:1:2') && deleted.includes('bug:1:3'), 'filed reports removed from the inbox');
  console.log('bug-routes-test: ' + n + ' checks passed');
})().catch(e => { console.error(e); process.exit(1); });
