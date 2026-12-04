#!/usr/bin/env node
/* site-fonts-test (Dec 3 2026, art/text/sound audit). The site's three fonts (Bangers, Comic Neue, Press Start 2P) are served from
 * xcpets.fun itself (css/fonts.css + fonts/site/), not from Google Fonts: a Google link meant two extra hosts before the first
 * headline could draw, a request to Google on every page view, and system fonts whenever Google was slow or blocked.
 * Fails when: a page links fonts.googleapis.com / fonts.gstatic.com again; a page that shows the site's look (loads a site
 * stylesheet) does not link css/fonts.css; a file named in css/fonts.css is missing or is not a woff2; a family loses a weight.
 *   node tools/site-fonts-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fails = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).concat(['templates/game.html', 'fund/index.html', 'tg/index.html']).filter(f => fs.existsSync(path.join(ROOT, f)));
const google = pages.filter(p => /fonts\.(googleapis|gstatic)\.com/.test(rd(p)));
ok(!google.length, 'no page loads Google Fonts' + (google.length ? ' (' + google.join(', ') + ')' : ''));

/* a page with the site look = it links one of the site's own stylesheets (redirect stubs and bare test pages link none) */
const styled = pages.filter(p => /<link[^>]+href="(\.\.\/|\/)?(css\/[a-z0-9-]+\.css|app\.css)/.test(rd(p)));
const noFonts = styled.filter(p => !/<link[^>]+href="(\.\.\/|\/)?css\/fonts\.css\?v=[0-9a-f]{6,}"/.test(rd(p)));
ok(styled.length >= 25, styled.length + ' styled pages found');
ok(!noFonts.length, 'every styled page links css/fonts.css with a hex ?v= token' + (noFonts.length ? ' (missing: ' + noFonts.join(', ') + ')' : ''));

/* the fonts list itself */
const css = rd('css/fonts.css'), urls = [...css.matchAll(/url\(([^)]+)\)/g)].map(m => m[1]);
ok(urls.length >= 5, urls.length + ' font files named in css/fonts.css');
const bad = urls.filter(u => { const f = path.join(ROOT, 'css', u); if (!fs.existsSync(f)) return true; const b = fs.readFileSync(f); return b.slice(0, 4).toString() !== 'wOF2'; });
ok(!bad.length, 'every font file exists and is a woff2' + (bad.length ? ' (' + bad.join(', ') + ')' : ''));
const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => m[1]);
const has = (fam, w) => faces.some(b => b.includes("'" + fam + "'") && new RegExp('font-weight:\\s*' + w + '\\b').test(b) && /unicode-range:[^;]*U\+0000-00FF/.test(b));
[['Bangers', 400], ['Comic Neue', 400], ['Comic Neue', 700], ['Press Start 2P', 400]].forEach(([f, w]) => ok(has(f, w), f + ' ' + w + ' has a Latin face'));
ok(faces.every(b => /font-display:\s*swap/.test(b)), 'every face uses font-display: swap (text shows at once in a fallback font)');
ok(fs.existsSync(path.join(ROOT, 'fonts/site/OFL.txt')), 'the fonts carry their licence (fonts/site/OFL.txt)');

console.log(`site-fonts: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
