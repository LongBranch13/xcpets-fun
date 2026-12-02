'use strict';
/* Rules-merge rehearsal: the fake outside world the rehearsed sync service talks to (see hooks.js).
 *   /gh/repos/<repo>/commits/main   main's commit: the "before" commit until merge(), then the "after" commit
 *   /raw/<repo>/<sha>/<path>        a file of that commit, read from its folder on disk
 *   /v2/...                         a Counterparty node: the real burns from api/boot.json, then new empty blocks; any other read
 *                                   is an empty page. With tooLarge, a page asked for with limit > 10 is answered the way the public
 *                                   nodes began answering on Dec 1 2026: HTTP 422 {"error":"response_too_large"}.
 *   /mempool/...                    block hashes and the tip, the way mempool.space answers
 * New blocks get made-up hashes that start with 20 zeros (the proof-of-work check in rjs/chain.js accepts them). */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

function fakeWorld(o) {
  const boot = o.boot, commits = o.commits; /* { sha: dir } */
  const st = { tip: boot.tip, main: o.mainSha, asked: {}, tooLarge: 0, hashes: Object.assign({}, o.seedHashes || {}, boot.hashes) };
  const rows = boot.rows.slice().sort((a, b) => b.tx_index - a.tx_index);
  function hashAt(n) {
    if (st.hashes[n]) return st.hashes[n];
    const h = '0'.repeat(20) + crypto.createHash('sha256').update('rehearsal:' + n).digest('hex').slice(0, 44);
    st.hashes[n] = h; return h;
  }
  function json(res, code, body) { const b = JSON.stringify(body); res.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(b) }); res.end(b); }
  function text(res, code, body) { res.writeHead(code, { 'content-type': 'text/plain' }); res.end(String(body)); }
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname;
    const kind = p.split('/').slice(0, 3).join('/'); st.asked[kind] = (st.asked[kind] || 0) + 1;
    if (p.indexOf('/gh/') === 0) {
      if (/\/commits\/[^/]+$/.test(p)) return text(res, 200, st.main);
      return json(res, 404, { message: 'Not Found' });
    }
    if (p.indexOf('/raw/') === 0) {
      const parts = p.split('/').slice(2); /* owner, repo, sha, ...path */
      const sha = parts[2], rel = parts.slice(3).join('/'), dir = commits[sha];
      if (!dir || !rel || rel.indexOf('..') >= 0) return text(res, 404, '404: Not Found');
      const f = path.join(dir, rel);
      if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return text(res, 404, '404: Not Found');
      res.writeHead(200, { 'content-type': 'text/plain' }); res.end(fs.readFileSync(f)); return;
    }
    if (p.indexOf('/mempool/') === 0) {
      const m = /\/block-height\/(\d+)$/.exec(p);
      if (m) return +m[1] <= st.tip ? text(res, 200, hashAt(+m[1])) : text(res, 404, 'Block not found');
      if (/\/blocks\/tip\/height$/.test(p)) return text(res, 200, st.tip);
      return text(res, 404, 'not found');
    }
    if (p === '/v2' || p === '/v2/') return json(res, 200, { result: { counterparty_height: st.tip, last_block: { block_index: st.tip } } });
    if (p.indexOf('/v2/') === 0) {
      const lim = +(u.searchParams.get('limit') || 100);
      if (o.tooLarge && lim > 10 && !/destructions$/.test(p) && !/^\/v2\/blocks\/\d+$/.test(p)) { /* one block (no list) is never too large: the server's block hashes need the node as a second source (PR 415) */ st.tooLarge++; return json(res, 422, { error: 'response_too_large' }); }
      if (/\/assets\/XCPETS\/destructions$/.test(p)) {
        const from = +(u.searchParams.get('cursor') || 0), page = rows.slice(from, from + Math.min(lim, 1000));
        return json(res, 200, { result: page, next_cursor: from + page.length < rows.length ? String(from + page.length) : null, result_count: rows.length });
      }
      const b = /^\/v2\/blocks\/(\d+)$/.exec(p);
      if (b) return +b[1] <= st.tip ? json(res, 200, { result: { block_index: +b[1], block_hash: hashAt(+b[1]) } }) : json(res, 404, { error: 'not found' });
      return json(res, 200, { result: [], next_cursor: null, result_count: 0 });
    }
    text(res, 404, 'not found');
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({
    base: 'http://127.0.0.1:' + srv.address().port, state: st,
    block() { st.tip++; hashAt(st.tip); return st.tip; },
    merge(sha) { st.main = sha; },
    close() { srv.close(); }
  })));
}
module.exports = { fakeWorld };
