/* site-pack (Dec 6 2026, cheap-phone audit "script bundle", Jake chose "Build all"): the published copy of every game script goes out
 * without its comments and indentation. The scripts are ~1/3 explanation (good for us, wasted bytes for a phone): Play's ~107
 * scripts were 1,152 KB gzipped and ~800 KB after this, about 2 s less on a slow 4G phone. Measured first: merging the files into
 * a few bundles saved only ~0.7 s over HTTP/2 (GitHub Pages), so the bytes are what matter.
 *
 * Safe by construction:
 *  - Only the published copy changes (pages.yml runs this on _site/). The repo, the tests and the server keep the full source.
 *  - Every line stays on its line (a comment that spans 3 lines becomes 3 empty lines), so error reports keep their line numbers
 *    and no automatic-semicolon rule can change.
 *  - It parses each file with acorn (tools/vendor/acorn.js, MIT) and keeps every token byte for byte; only the space between
 *    tokens is touched (a newline stays a newline, other space becomes one space). The packed file is parsed again and its
 *    tokens must match the original's exactly, or the original is published.
 *  - The rule files (tools/fixtures/rules-pin.json: the rules signature, and v2-replay-worker / v2-rules that workers patch as text)
 *    are never touched: pages hash them and the server hashes its own copy, so they must be byte for byte the repo's.
 *  - Already-minified files (*.min.js) are left alone.
 *
 *   node tools/site-pack.js <siteDir>          pack <siteDir>/js and <siteDir>/rjs in place (pages.yml, on _site)
 *   node tools/site-pack.js --dry [dir]        what it would save (default: this repo), changes nothing
 *   node tools/site-pack.js --md5 js/v2.js     the MD5 the live site should serve for that file (to verify a deploy)
 * Test: node tools/site-pack-test.js */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const acorn = require('./vendor/acorn.js');
const ROOT = path.join(__dirname, '..');
const KEEP = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/rules-pin.json'), 'utf8'))));
const DIRS = ['js', 'rjs'];

function lex(src) {
  for (const sourceType of ['script', 'module']) {
    const toks = [];
    try { acorn.parse(src, { ecmaVersion: 'latest', sourceType, allowHashBang: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: sourceType === 'module', onToken: toks }); return toks; } catch (e) { }
  }
  return null;
}
const same = (a, b) => a.length === b.length && a.every((t, i) => t.type.label === b[i].type.label && String(t.value) === String(b[i].value));
const lines = s => (s.match(/\n/g) || []).length;

/* the packed text, or null when the file must go out as it is */
function pack(src) {
  const toks = lex(src); if (!toks) return null;
  let out = '', at = 0;
  for (const t of toks) {
    if (t.type.label === 'eof') break;
    const gap = src.slice(at, t.start), nl = lines(gap);
    out += nl ? '\n'.repeat(nl) : gap.length ? ' ' : '';
    out += src.slice(t.start, t.end); at = t.end;
  }
  const tail = src.slice(at); out += '\n'.repeat(lines(tail));
  if (lines(out) !== lines(src)) return null;
  const again = lex(out); if (!again || !same(toks, again)) return null;
  return out.length < src.length ? out : null;
}
function skip(rel) { return KEEP.has(rel) || /\.min\.js$/.test(rel); }
function files(dir) { const out = []; for (const d of DIRS) { const base = path.join(dir, d); if (!fs.existsSync(base)) continue;
  (function walk(p) { for (const n of fs.readdirSync(p)) { const f = path.join(p, n), st = fs.statSync(f); if (st.isDirectory()) walk(f); else if (/\.js$/.test(n)) out.push(f); } })(base); }
  return out.sort(); }
function run(dir, write) {
  let n = 0, packed = 0, kept = 0, failed = [], raw = 0, rawGz = 0, outGz = 0;
  for (const f of files(dir)) {
    const rel = path.relative(dir, f).split(path.sep).join('/'), src = fs.readFileSync(f, 'utf8'); n++;
    const g = zlib.gzipSync(src).length; raw += src.length; rawGz += g;
    if (skip(rel)) { kept++; outGz += g; continue; }
    const p = pack(src);
    if (p == null) { failed.push(rel); outGz += g; continue; }
    packed++; outGz += zlib.gzipSync(p).length; if (write) fs.writeFileSync(f, p);
  }
  return { n, packed, kept, failed, rawKB: Math.round(raw / 1024), gzKB: Math.round(rawGz / 1024), packedGzKB: Math.round(outGz / 1024) };
}
module.exports = { pack, run, skip, KEEP };

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === '--md5') { const rel = a[1], src = fs.readFileSync(path.join(ROOT, rel), 'utf8'), p = skip(rel) ? null : pack(src);
    console.log(crypto.createHash('md5').update(p == null ? src : p).digest('hex') + '  ' + rel + (p == null ? ' (published as is)' : ' (packed)')); process.exit(0); }
  const dry = a[0] === '--dry', dir = path.resolve(dry ? a[1] || ROOT : a[0] || '');
  if (!dry && (!a[0] || path.resolve(a[0]) === ROOT)) { console.error('site-pack: give the staged site folder (it rewrites files in place), e.g. node tools/site-pack.js _site'); process.exit(2); }
  const r = run(dir, !dry);
  console.log((dry ? 'would pack ' : 'packed ') + r.packed + ' of ' + r.n + ' scripts (' + r.kept + ' rule/minified files kept as they are' + (r.failed.length ? ', ' + r.failed.length + ' not parsed and kept: ' + r.failed.join(' ') : '') + '); gzipped ' + r.gzKB + ' KB -> ' + r.packedGzKB + ' KB');
}
