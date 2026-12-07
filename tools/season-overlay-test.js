#!/usr/bin/env node
/* season-overlay-test (Dec 7 2026): the Kekmas snow must never hide a page.
 * Kekmas Season 1 began at block 979,058. pet.html styles EVERY canvas (320 px, dark #0b0912 fill, rounded), so the page-wide snow canvas
 * became an opaque dark sheet over the whole pet page: players saw only stars (play robot: "Mythic outline covers only 0% of its gold rim").
 * This opens every page that loads js/v2-events.js with that page's own styles (inline <style> + linked css/), turns the season look on
 * (?kekmas=1) and checks the snow and the logo hat: transparent, no border, the snow exactly the viewport, and a pixel under the snow still
 * shows the page. Node + Playwright, no server. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

const pages = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f) && /js\/v2-events\.js/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
ok(pages.length >= 10 && pages.includes('pet.html'), pages.length + ' pages load the season looks (js/v2-events.js), pet.html among them');

/* a page's own look: its <style> blocks and css/ links, a nav with the brand (the hat sits on it), a bright block to see through the snow */
function shell(f) {
  const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const styles = (html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('\n');
  const links = (html.match(/<link[^>]+rel=["']?stylesheet[^>]*>/gi) || []).filter(l => /href=["']?\/?css\//.test(l)).join('\n');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + links + styles +
    '</head><body><header class="nav"><a class="brand">XCPETS</a></header><div id="probe" style="position:fixed;left:0;top:0;width:100vw;height:100vh;background:#ff00ff;z-index:1"></div>' +
    '<script src="/js/season-kekmas.js"></script></body></html>';
}

const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); let p = decodeURIComponent(u.pathname);
  if (p.startsWith('/__page/')) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(shell(p.slice(8))); }
  const fp = path.join(ROOT, p); if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': /\.css$/.test(fp) ? 'text/css' : /\.js$/.test(fp) ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(fp).pipe(r); });

(async () => {
  let pw = null; for (const p of [process.env.PW, 'playwright-core', 'playwright']) { if (!p || pw) continue; try { pw = require(p); } catch (e) {} } if (!pw) throw new Error('playwright not found');
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await pw.chromium.launch(require('./lib/chrome').launchOpts());
  for (const size of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
    const pg = await b.newPage({ viewport: size, deviceScaleFactor: 1 });
    const bad = [];
    for (const f of pages) {
      await pg.goto(base + '/__page/' + f + '?kekmas=1'); await pg.waitForTimeout(150);
      const r = await pg.evaluate(() => { const out = {}; const sn = document.getElementById('kmSnow'), hat = document.querySelector('.km-hat');
        const look = e => { if (!e) return null; const cs = getComputedStyle(e), b = e.getBoundingClientRect(); return { bg: cs.backgroundColor, bw: cs.borderTopWidth, rad: cs.borderTopLeftRadius, sh: cs.boxShadow, op: cs.opacity, x: b.left, y: b.top, w: b.width, h: b.height }; };
        out.snow = look(sn); out.hat = look(hat); out.vw = innerWidth; out.vh = innerHeight; return out; });
      const why = [];
      const clear = c => /rgba\(0, 0, 0, 0\)|transparent/.test(c);
      if (!r.snow) why.push('no snow'); else {
        if (!clear(r.snow.bg)) why.push('snow fill ' + r.snow.bg);
        if (r.snow.bw !== '0px') why.push('snow border ' + r.snow.bw);
        if (r.snow.sh !== 'none') why.push('snow shadow');
        if (Math.abs(r.snow.x) > 0.5 || Math.abs(r.snow.y) > 0.5 || Math.abs(r.snow.w - r.vw) > 1 || Math.abs(r.snow.h - r.vh) > 1) why.push('snow box ' + [r.snow.x, r.snow.y, r.snow.w, r.snow.h].map(Math.round).join(',') + ' (viewport ' + r.vw + 'x' + r.vh + ')'); }
      if (!r.hat) why.push('no logo hat'); else { if (!clear(r.hat.bg)) why.push('hat fill ' + r.hat.bg); if (r.hat.w > 40 || r.hat.h > 30) why.push('hat ' + Math.round(r.hat.w) + 'x' + Math.round(r.hat.h)); }
      /* see through: most of the screen still shows the page (magenta) under the snow */
      const png = await pg.screenshot();
      const mag = await pg.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data; let n = 0, m = 0;
        for (let i = 0; i < d.length; i += 4 * 97) { n++; if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] > 200) m++; } return m / n; }, png.toString('base64'));
      if (mag < 0.8) why.push('only ' + Math.round(mag * 100) + '% of the page shows through the snow');
      if (why.length) bad.push(f + ': ' + why.join('; '));
    }
    ok(!bad.length, size.width + ' px: the snow and the hat sit over all ' + pages.length + ' pages without hiding them' + (bad.length ? '\n     ' + bad.slice(0, 12).join('\n     ') : ''));
    await pg.close();
  }
  await b.close(); srv.close();
  console.log(fails ? fails + ' failed' : 'season-overlay-test: all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
