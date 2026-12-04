#!/usr/bin/env node
/* Grinder page, starved pets (grind-rip, Dec 3 2026): opens the real js/v2-grinder.js in Chromium against the real rules with a tiny world.
 * Checks the "Look for starved pets" button (fast pages hold no graves until V2Split.ensureDead), the FROM WHERE? chips, the RIP burn the GRIND
 * button sends, and the hidden-pets starving note. Display only.   node tools/grind-rip-page-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const RULES = ['js/species-registry.js', 'rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js'];
function chromium() { for (const p of [process.env.PW, 'playwright-core', 'playwright']) { if (!p) continue; try { return require(p).chromium; } catch (e) {} } throw new Error('playwright not found'); }
(async () => {
  const { launchOpts } = require('./lib/chrome'); const br = await chromium().launch(launchOpts()); const pg = await br.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 400)));
  await pg.route('https://grind-rip.test/**', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body data-v2page="play"></body></html>' }));
  await pg.goto('https://grind-rip.test/play.html');
  for (const f of RULES) await pg.addScriptTag({ content: fs.readFileSync(path.join(ROOT, f), 'utf8') });
  await pg.evaluate(() => {
    const V = window.V2Rules, A = '1GrindRipPageTestxxxxxxxxxxxxxxxx', G = V.grindRipGate(), tip = G + 10, dc = V.clock(tip) - 300; dc - (dc % 144);
    const pet = (id, x) => Object.assign({ id, owner: A, species: 'pepe', tier: 1, stage: 1, stats: { vigor: 5, spark: 5, grit: 5, zoom: 5, luck: 5 }, care: 0, hatchBlock: tip - 2000, feedDays: {} }, x);
    const live = [pet(1, { hd: A, lastFed: tip - 5, care: 50 }), pet(2, { lastFed: tip - 5, care: 50 })];
    const graves = [pet(3, { dead: true, neglected: true, deathBlock: Math.floor((V.clock(tip) - 300) / 144) * 144 }), pet(4, { dead: true, neglected: true, deathBlock: Math.floor((V.clock(tip) - 300) / 144) * 144, tier: 3 })];
    const w = { tip, pets: live.slice(), byId: {}, items: {}, itemList: [], log: [], grind: {}, cem: {}, fights: [], listings: [], swaps: [], quests: {} }; live.forEach(p => { w.byId[p.id] = p; });
    window.__w = w; window.__graves = graves; window.__sent = [];
    try { localStorage.setItem('xcpets-grind-keep', '3'); } catch (e) { } /* 🥩 Everything: the default became 'Keep Legendaries' (Jake Dec 3 2026), and this test grinds both starved pets */
    window.V2Mock = { ME: A, world: () => w, state: () => ({ tip }) };
    window.V2Own = { pileIds: () => ({ 2: 1 }), isLiving: p => !p.dead, discarded: () => 'browser' };
    window.V2UI = { viewOnly: () => false, toast() {} };
    window.__demo = { world: () => w, confirmPlans: (t, plans) => { window.__sent.push(plans); } };
    window.V2Split = { ensureDead: () => { graves.forEach(p => { w.pets.push(p); w.byId[p.id] = p; }); return Promise.resolve(true); } };
  });
  await pg.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'js/v2-grinder.js'), 'utf8') });
  await pg.evaluate(() => V2Grinder.open());
  let html = await pg.evaluate(() => document.querySelector('.mgr').innerHTML);
  ok(/Look for starved pets/.test(html), 'graves not loaded yet: offers "Look for starved pets"');
  ok(/Hidden pets still get hungry/.test(html) && /can still go in for 7 game days/.test(html), 'hidden-in-browser pets: starving note');
  ok(/GRIND 1 PET/.test(html), 'discard pile first: 1 pet');
  await pg.click('#mgDead'); await pg.waitForTimeout(100);
  html = await pg.evaluate(() => document.querySelector('.mgr').innerHTML);
  ok(/FROM WHERE\?/.test(html) && /Starved pets \(2\)/.test(html) && /Discard pile \(1\)/.test(html), 'after loading graves: FROM WHERE? chips, Starved pets (2)');
  ok(/data-gsrc="rip" aria-pressed="true"/.test(html) && /GRIND 2 PETS/.test(html), 'starved pets picked, GRIND 2 PETS');
  await pg.evaluate(() => { window.V2SacGuard = null; }); await pg.click('.mgr-go'); await pg.waitForTimeout(3400);
  const sent = await pg.evaluate(() => window.__sent);
  ok(sent.length === 1 && sent[0][0].tag === 'pet:grind:2:RIP', 'GRIND sends ' + (sent[0] && sent[0][0].tag));
  await pg.evaluate(() => V2Grinder.open()); await pg.click('[data-gsrc="pile"]'); html = await pg.evaluate(() => document.querySelector('.mgr').innerHTML);
  ok(/data-gsrc="pile" aria-pressed="true"/.test(html) && /GRIND 1 PET/.test(html), 'Discard pile chip goes back to the pile');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await br.close(); if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('all ok');
})().catch(e => { console.error(e); process.exit(1); });
