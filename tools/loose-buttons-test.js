#!/usr/bin/env node
/* Loose button rows (Dec 3 2026, Jake: "random buttons" with a screenshot of Play). A row of links in mixed styles (big buttons + small
 * grey ones) sat on its own between "Your burns" and the burn log, with no heading and no reason to be there: every link in it already
 * lives in the header (Places menu, Leaderboards, Guide). This test reads every page (and the game / practice templates) and fails when
 * a row of 2+ links or buttons sits directly in the page body (main, #app or body: not inside a panel, header, footer or nav) and mixes
 * styles (.btn next to .q or a plain link). Give such links a home (a menu, or a panel with a heading) instead.
 * A row that is meant: put  data-loose-ok="why"  on it. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).concat(fs.readdirSync(path.join(ROOT, 'templates')).filter(f => f.endsWith('.html')).map(f => 'templates/' + f));
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;

function style(cls) { cls = ' ' + (cls || '') + ' '; return / btn /.test(cls) ? 'btn' : / q /.test(cls) ? 'q' : 'plain'; }
function scan(html) {
  const blank = x => x.replace(/[^\n]/g, ' '); /* same length, so a row's index is still its line in the file */
  html = html.replace(/<!--[\s\S]*?-->/g, blank).replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, blank);
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g, stack = [], bad = []; let m, row = null;
  const loose = () => { const par = stack[stack.length - 1]; if (!par) return false; if (stack.some(t => /^(section|header|footer|nav|aside|details|dialog|form|ul|ol|table)$/.test(t.tag) || /\b(panel|reveal|box)\b/.test(t.cls))) return false;
    return par.tag === 'main' || par.tag === 'body' || par.id === 'app'; };
  while ((m = re.exec(html))) {
    const close = !!m[1], tag = m[2].toLowerCase(), attrs = m[3] || '';
    if (VOID.test(tag)) continue;
    if (!close) {
      const cls = (attrs.match(/\bclass="([^"]*)"/) || [])[1] || '', id = (attrs.match(/\bid="([^"]*)"/) || [])[1] || '';
      if (!row && (tag === 'p' || tag === 'div') && loose() && id !== 'app' && !/\b(panel|reveal|box)\b/.test(cls) && !/data-loose-ok=/.test(attrs)) row = { depth: stack.length, acts: [], at: m.index, cls: cls };
      if (row && /^(section|h1|h2|h3|canvas|dialog|details|nav|ul|ol|table)$/.test(tag)) row.big = 1; /* a block with its own heading or content, not a row of links */
      if (row && (tag === 'a' && /\bhref=/.test(attrs) || tag === 'button')) row.acts.push(style(cls));
      if (!/\/\s*$/.test(attrs)) stack.push({ tag: tag, cls: cls, id: id });
    } else {
      let i = stack.length - 1; while (i >= 0 && stack[i].tag !== tag) i--; if (i < 0) continue; stack.length = i;
      if (row && stack.length <= row.depth) { const kinds = new Set(row.acts); if (!row.big && row.acts.length >= 2 && kinds.size > 1 && kinds.has('btn')) { row.text = html.slice(row.at, row.at + 160); bad.push(row); } row = null; }
    }
  }
  return bad;
}

let fail = 0;
/* self-check: the row Jake saw is caught, the same links in a panel are not */
const jake = '<main><div id="app"><section class="panel"><h2>Your burns</h2></section><p class="small split-play"><a class="btn ghost" href="ranking.html">🏆 Ranking</a> <a class="q" href="rules.html">Rules</a></p></div></main>';
if (scan(jake).length !== 1) { console.error('FAIL self-check: the loose row Jake saw is not caught'); fail++; }
if (scan(jake.replace('<p class="small split-play">', '<section class="panel"><h2>More</h2><p>').replace('</p></div>', '</p></section></div>')).length) { console.error('FAIL self-check: a row inside a panel was flagged'); fail++; }
for (const f of files) {
  const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const r of scan(html)) { const line = html.slice(0, r.at).split('\n').length; console.error('FAIL ' + f + ':' + line + ' loose row of ' + r.acts.length + ' mixed links/buttons (' + r.acts.join(', ') + ') outside any panel: give them a home (menu or a panel with a heading), or data-loose-ok="why"\n    ' + r.text.replace(/\s+/g, ' ')); fail++; }
}
console.log('loose-buttons-test: ' + files.length + ' pages read, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
