/* verify-pet-fast-test (Dec 2 2026 audit, fix 5). verify-pet.html replays the whole game in the tab before it showed anything (a minute
 * and more at 240k pets; the first wait gave up after 2 min). A pet asked for before the replay is done now shows at once from the game
 * server's published copy (latest.json -> view/p/<shard>.json), marked as the server's copy, and is redone from the tab's own replay
 * when it finishes, with a check that the seed and DNA were the same. Stubs, no browser. node tools/verify-pet-fast-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const BH = '00000000000000000001f09a6919251b4c3dd5261ee68c8a17ec718667d35f20', TX = 'ab'.repeat(32);
const art = (dna) => ({ seed: BH + ':' + TX, dna, tier: 'common', species: 'pepe' });
const pet = (dna) => ({ id: 4104, name: 'Kek', species: 'pepe', tier: 0, stage: 2, stageName: 'Kid', hatchBlock: 972000, hatchTx: TX, art: art(dna) });

function run() {
  const els = {}, asked = [];
  const el = id => els[id] || (els[id] = { id, textContent: '', innerHTML: '', hidden: id === 'vfOut', value: '', disabled: false, className: '', listeners: {},
    addEventListener(k, f) { this.listeners[k] = f; }, classList: { toggle() {} }, cloneNode() { return el(id); }, parentNode: { replaceChild() {} } });
  let world = null, fresh = null;
  const win = {
    location: { search: '?id=4104', hostname: 'xcpets.fun', pathname: '/verify-pet.html' }, URLSearchParams,
    history: { replaceState() {} }, localStorage: { getItem: () => null },
    document: { readyState: 'complete', getElementById: el, addEventListener() {} },
    setTimeout: (f) => 0, Promise,
    fetch: (u) => { asked.push(u); const body = /latest\.json/.test(u) ? { tip: 978464, manifest: '/xp/v1/world/rX/978464/manifest.json' }
      : /view\/p\/00002\.json$/.test(u) ? { v: 3, tip: 978464, hashes: [BH], pets: { 4104: pet('d1'.repeat(32)) } } : null;
      return Promise.resolve({ ok: !!body, status: body ? 200 : 404, json: () => Promise.resolve(body) }); },
    V2Mock: { world: () => world, state: () => ({ tip: 978470, hashes: { 972000: BH } }), onFresh: f => { fresh = f; } },
    V2Render: { lazy() {}, worn: () => [], framesWith: () => null, petFrames: () => null },
    V2Rules: { petSpeciesLabel: p => p.species },
    PetCore: { generate: () => null, sha256Hex: () => '' },
    XcpArt: { openPet: (r) => Object.assign({}, r) },
    XCPETS_BLOCK_HASHES: {}
  };
  win.window = win; win.crypto = null;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/v2-verify.js'), 'utf8'), win);
  return { win, els, asked, setWorld: w => { world = w; }, fresh: () => fresh && fresh() };
}
const tick = () => new Promise(r => setImmediate(r));

(async () => {
  const t = run(); for (let i = 0; i < 6; i++) await tick();
  ok(t.asked[0] === 'https://node.xcpets.fun/xp/v1/world/latest.json' && /\/xp\/v1\/world\/rX\/978464\/view\/p\/00002\.json$/.test(t.asked[1] || ''), 'before the replay is done the page reads latest.json, then the pet\'s shard');
  ok(t.els.vfOut.hidden === false && /#4104/.test(t.els.vfName.textContent), 'the pet shows from the game server\'s copy at once');
  ok(/game server’s copy of pet #4,104 \(block 978,464\)/.test(t.els.vfChecks.innerHTML), 'the card says it is the server\'s copy and its block');
  ok(t.win.V2Verify._cur.src === 'pub', 'the shown card is marked as the server\'s copy');
  ok(/Reading the chain in this tab/.test(t.els.vfStatus.textContent), 'the status line says the tab is still reading the chain');

  const w = { byId: { 4104: pet('d1'.repeat(32)) }, pets: [] }; w.pets.push(w.byId[4104]);
  t.setWorld(w); t.fresh(); await tick();
  ok(t.win.V2Verify._cur.src === 'local', 'when the tab\'s replay is done the card is redone from it');
  ok(/vf-ok">✓ Your own replay gives the same seed and DNA as the game server/.test(t.els.vfChecks.innerHTML), 'same seed and DNA: a ✓ line');
  ok(!/game server’s copy of pet/.test(t.els.vfChecks.innerHTML), 'the "server\'s copy" note is gone');
  ok(/computed in this tab/.test(t.els.vfStatus.textContent), 'the status says everything is computed in this tab');

  const t2 = run(); for (let i = 0; i < 6; i++) await tick();
  const w2 = { byId: { 4104: pet('e2'.repeat(32)) }, pets: [] }; w2.pets.push(w2.byId[4104]);
  t2.setWorld(w2); t2.fresh(); await tick();
  ok(/vf-bad">✗ Your own replay gives a different seed or DNA/.test(t2.els.vfChecks.innerHTML), 'a different DNA from the server is flagged ✗');

  /* a tab already done never reads the server */
  const t3 = run(); for (let i = 0; i < 6; i++) await tick(); t3.setWorld(w); const n3 = t3.asked.length; t3.win.V2Verify.show(4104); await tick();
  ok(t3.win.V2Verify._cur.src === 'local' && t3.asked.length === n3, 'with the replay done, a pet comes from the tab only');

  console.log('verify-pet-fast-test: ' + (fail ? fail + ' failure(s)' : 'all good'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
