/* site-pack (Dec 6 2026, cheap-phone audit): the published scripts go out without comments and indentation (tools/site-pack.js,
 * run by pages.yml on _site). This checks the packer keeps code exactly (tricky syntax, line numbers, every repo script), never
 * touches the rule files, is wired into the deploy, and that pages run on the packed copy.
 *   node tools/site-pack-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm'), os = require('os');
const ROOT = path.join(__dirname, '..'), P = require('./site-pack.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const lines = s => s.split('\n').length;
/* 1. tricky code runs the same */
const SAMPLES = [
  ['regex vs division', 'var a = 10, b = 2, g = 1; /* c */ var r = a / b / g; var re = /\\/\\*not a comment*\\//g; out = [r, re.source, "//x", \'/*y*/\'];'],
  ['template literal keeps its spaces', 'var n = 3; out = `line one\n    indented ${ n /* in */ + 1 }\n  // not a comment\n`;'],
  ['ASI: return on its own line', 'function f() {\n  return\n    42;\n}\nout = [f(), (function () { var x = 1\n  ;[1, 2].forEach(function () { x++ })\n  return x })()];'],
  ['a - -b and ++', 'var b = 2, c = 1; out = [5 - -b, c++ + +b, c - - -b];'],
  ['comment between tokens with no space', 'out = typeof/**/1 + "x";'],
  ['line comment at end of file without newline', 'out = 1; // end'],
  ['html-like comment and strings', 'var s = "<!-- a -->"; out = s + \'  two  spaces  \';'],
  ['getters, classes, arrows, optional chaining', 'class A { get v() { return 2 } static k = 1; #p = 3; q() { return this.#p } }\nvar o = { a: { b: null } };\nout = [new A().v, A.k, new A().q(), o.a?.b ?? "d", ((x) => x * 2)(4)];']];
for (const [name, src] of SAMPLES) {
  const p = P.pack(src); const run = s => { const c = { out: null }; vm.runInNewContext(s, c); return JSON.stringify(c.out); };
  const q = p == null ? src : p;
  ok(run(q) === run(src), name + ': same result (' + run(src) + ' vs ' + run(q) + ')');
  ok(lines(q) === lines(src), name + ': same line count');
}
ok(P.pack('var x = 1;\n/* a\n b\n c */\nvar y = 2;\nthrow new Error("at line 6");').split('\n').length === 6, 'a 3-line comment leaves 3 empty lines (error lines stay right)');
ok(P.pack('this is not javascript (') === null, 'a file it cannot read goes out as it is');
/* 2. every repo script packs (a new one it cannot read would go out unpacked: fix the packer, do not let it slip) */
const r = P.run(ROOT, false);
ok(r.failed.length === 0, 'every script in js/ and rjs/ packs (' + r.failed.join(', ') + ')');
ok(r.packedGzKB < r.gzKB * 0.9, 'it saves real bytes: gzipped ' + r.gzKB + ' KB -> ' + r.packedGzKB + ' KB');
/* 3. rule files are never touched */
const pin = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/rules-pin.json'), 'utf8'));
ok(Object.keys(pin).every(f => P.skip(f)), 'every rules-pin file is kept byte for byte');
ok(P.skip('js/qr.min.js') && !P.skip('js/v2.js'), 'minified files are kept, game scripts are packed');
/* 4. the deploy runs it on the staged copy, before the upload */
const y = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8'), at = y.indexOf('node tools/site-pack.js _site');
ok(at > y.indexOf('rsync -a') && at < y.indexOf('upload-pages-artifact'), 'pages.yml packs _site after staging and before the upload');
ok(/site-pack/.test(fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8')), 'CLAUDE.md says how to verify a packed deploy');
/* 5. pages run on the packed copy (practice: pretend chain, no network) */
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('site-pack: ' + pass + ' passed, ' + fail + ' failed (no playwright: browser part skipped)'); process.exit(fail ? 1 : 0); }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'site-pack-'));
for (const d of ['js', 'rjs']) fs.cpSync(path.join(ROOT, d), path.join(TMP, d), { recursive: true });
const done = P.run(TMP, true); ok(done.packed > 100, 'packed a copy (' + done.packed + ' files)');
const TYPES = { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };
const server = http.createServer((q, res) => { const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(TMP, u); if (!f.startsWith(TMP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) && !f.startsWith(TMP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
(async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch(require('./lib/chrome').launchOpts());
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  /* the packed copy is what the page really gets */
  const got = await (await fetch(base + '/js/v2.js')).text(); ok(got === fs.readFileSync(path.join(TMP, 'js/v2.js'), 'utf8') && got !== fs.readFileSync(path.join(ROOT, 'js/v2.js'), 'utf8'), 'the test server serves the packed scripts');
  await p.goto(base + '/practice.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.XcpPractice && window.V2Rules, null, { timeout: 90000 });
  await p.evaluate(() => { var XP = XcpPractice; for (var i = 0; i < 4; i++) { var L = XP.load(); if (L.stats) L.stats.hatched = 0; XP.burn({ tag: 'pet:hatch', amount: 69 }); } });
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => document.querySelectorAll('#pets .pet.card canvas').length > 0, null, { timeout: 90000 }).catch(() => {});
  ok(await p.evaluate(() => document.querySelectorAll('#pets .pet.card').length >= 4), 'practice: hatched pets show on the packed scripts');
  await p.goto(base + '/index.html', { waitUntil: 'load' }); await p.waitForTimeout(3000);
  const eng = await p.evaluate(() => ['V2Mock', 'V2Rules', 'V2Wallet', 'PetCore', 'V2FrontHero'].filter(k => !window[k]));
  ok(!eng.length, 'front page: the engine loads on the packed scripts (missing: ' + eng.join(', ') + ')');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close(); server.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('site-pack: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
