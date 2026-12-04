/* style-id-unique (Dec 3 2026): many scripts add their own <style id="..."> once, guarded by "if (document.getElementById(ID)) return".
 * Two scripts picking the same id means the second never adds its styles: the quick pet sheet (psCss, already pet-score's) and the pet
 * page tabs (ptCss, already pet-tap's) were both drawn unstyled on Dec 3 2026. This fails when two files create a <style> with one id. */
'use strict';
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../js'), seen = {};
let n = 0, bad = [];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js') && !f.endsWith('.min.js'))) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  /* var s = document.createElement('style'); s.id = 'x'   (within one statement run, up to 200 chars) */
  const re = /createElement\(\s*['"]style['"]\s*\)[\s\S]{0,200}?\b(\w+)\.id\s*=\s*['"]([\w-]+)['"]/g; let m;
  const mine = new Set();
  while ((m = re.exec(src))) mine.add(m[2]);
  for (const id of mine) { n++; if (seen[id] && seen[id] !== f) bad.push(id + ': ' + seen[id] + ' and ' + f); else seen[id] = f; }
}
if (n < 30) { console.log('FAIL style-id-unique: found only ' + n + ' style ids, the scan is broken'); process.exit(1); }
if (bad.length) { console.log('FAIL style-id-unique: two scripts add a <style> with the same id (the second is never added):\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('style-id-unique: ok (' + n + ' style ids, all different)');
