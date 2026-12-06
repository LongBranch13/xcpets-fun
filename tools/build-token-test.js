#!/usr/bin/env node
/* build-token (Dec 6 2026): js/v2-chain.js reads its own build from its ?v= token (BUILD, /[?&]v=([0-9a-f]{6,})/) and js/v2-split.js
 * fetches the replay worker with the same token (/[?&]v=([0-9a-f]+)/). A token that is not hex (PR 462 once used "pb1206a") gives no
 * build, so a page like verify-pet.html replayed the whole game in the tab: a 60 s freeze on every load. Every page's v2-chain.js token
 * must be what those two readers accept. */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const pages = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f)).concat(['templates/game.html', 'tg/index.html'].filter(f => fs.existsSync(path.join(ROOT, f))));
let bad = [], seen = 0;
const chain = fs.readFileSync(path.join(ROOT, 'js/v2-chain.js'), 'utf8'), m = /var BUILD = [^\n]*?\/\[\?&\]v=\(([^)]*)\)\//.exec(chain);
const want = m ? new RegExp('^' + m[1] + '$') : /^[0-9a-f]{6,}$/;
pages.forEach(f => { const s = fs.readFileSync(path.join(ROOT, f), 'utf8'), re = /js\/v2-chain\.js\?v=([^"'&\s)]*)/g; let x;
  while ((x = re.exec(s))) { seen++; if (!want.test(x[1]) || !/^[0-9a-f]+$/.test(x[1])) bad.push(f + ': v2-chain.js?v=' + x[1]); } });
console.log((m ? 'ok   ' : 'FAIL ') + 'found the build reader in js/v2-chain.js (' + want + ')');
console.log((seen > 20 ? 'ok   ' : 'FAIL ') + seen + ' v2-chain.js script tags on the pages');
console.log((bad.length ? 'FAIL ' : 'ok   ') + 'every v2-chain.js token is hex, 6+ characters' + (bad.length ? ': ' + [...new Set(bad)].slice(0, 8).join(', ') : ''));
const fails = (m ? 0 : 1) + (seen > 20 ? 0 : 1) + (bad.length ? 1 : 0);
console.log('build-token-test: ' + (fails ? fails + ' FAILED' : 'all ok')); process.exit(fails ? 1 : 0);
