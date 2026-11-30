/* tab-search (Nov 30 2026, Evan at Gooby's: picked 🌍 Other players, typed a pet number, and the tab "unselected" and his own pets came
 * back). The shared picker (js/v2-pick.js) must keep the chosen tab lit while you type and keep the search inside a tab that is a group
 * of pets (shelf `scope`, ★ Favorites, 🕘 Recent); an exact #number is still found from outside it. Offline, no wallet. */
'use strict';
const path = require('path'), assert = require('assert');
function chromium(){for(const p of [process.env.PW,'playwright-core','playwright']){if(!p)continue;try{return require(p).chromium}catch(e){}}throw new Error('playwright not found')}
const ROOT = path.join(__dirname, '..');
(async () => {
  const browser = await chromium().launch(require('./lib/chrome').launchOpts()); /* the runner's Chrome on CI (playwright-core has no browsers there) */
  try {
    const page = await browser.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.setContent('<html><head></head><body><div id="pk"></div></body></html>');
    await page.addScriptTag({ path: path.join(ROOT, 'js/v2-pick.js') });
    await page.evaluate(() => {
      const ME = 'me', w = { pets: [], byId: {} };
      for (let i = 1; i <= 40; i++) { const p = { id: i, name: (i % 2 ? 'Frog ' : 'Pepe ') + i, species: 'pepe', owner: i <= 20 ? ME : 'them', stage: 3, tier: 0 }; w.pets.push(p); w.byId[i] = p; }
      const S = { shelf: 'best', st: {} };
      window.paint = () => {
        const all = w.pets.map(p => ({ p })), q = S.st.q;
        V2Pick.render(document.getElementById('pk'), { id: 'motel', w, slots: [], shelf: S.shelf, prompt: 'Pick a date',
          shelves: [{ id: 'best', label: '⭐ Best match', list: all.slice(0, 10) },
            { id: 'mine', label: '🏠 My pets', list: all.filter(c => c.p.owner === ME), scope: p => p.owner === ME },
            { id: 'other', label: '🌍 Other players', list: all.filter(c => c.p.owner !== ME), scope: p => p.owner !== ME }],
          searchList: q ? all.filter(c => V2Pick.match(c.p, q)) : null,
          onShelf: id => { S.shelf = id; paint(); }, onRedraw: () => paint() }, S.st);
      };
      paint();
    });
    const ids = () => page.$$eval('#pk .pk2-grid [data-pk2]', b => b.map(x => +x.dataset.pk2));
    const on = () => page.$$eval('#pk .pk2-tab.on', b => b.map(x => x.dataset.pk2shelf));
    await page.click('[data-pk2shelf="other"]');
    assert.deepStrictEqual(await on(), ['other']);
    await page.locator('#pk [data-pk2q]').pressSequentially('Frog');
    assert.deepStrictEqual(await on(), ['other'], 'Other players stays chosen while typing');
    const got = await ids(); assert(got.length > 0 && got.every(id => id > 20), 'only other players’ pets: ' + got);
    assert.match(await page.locator('#pk .pk2-why0').innerText(), /Search in 🌍 Other players/);
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-pk2q]')), true, 'typing keeps focus');
    await page.locator('#pk [data-pk2q]').fill('3'); await page.locator('#pk [data-pk2q]').dispatchEvent('input');
    assert.strictEqual((await ids())[0], 3, 'an exact #number from outside the tab still comes first');
    assert((await ids()).slice(1).every(id => id > 20), 'the rest stay in the tab');
    await page.click('[data-pk2shelf="best"]'); await page.locator('#pk [data-pk2q]').fill('Pepe'); await page.locator('#pk [data-pk2q]').dispatchEvent('input');
    assert.deepStrictEqual(await on(), ['best'], 'Best stays lit');
    assert.match(await page.locator('#pk .pk2-why0').innerText(), /Search all/, 'a tab that is not a group searches all and says so');
    assert.deepStrictEqual(errors, []);
    console.log('pick-tab-search: ok');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
