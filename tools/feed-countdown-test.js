// feed-countdown-1103: 'Next feed cycle: block N (about X hours)' on My Pets (js/v2-mypets-top.js) and the pet page (js/v2-pages.js). Display only.
const fs = require('fs'), path = require('path'), R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let ok = 0, bad = 0; const t = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const top = R('js/v2-mypets-top.js'), pg = R('js/v2-pages.js');
/* Nov 29 2026: run it with the real rules on window: the new day is V2Rules.dayStart (the Nov 14-19 pause skipped), not a multiple of 144 */
const V = require('./lib/load-rules.js').load().V2Rules;
const src = top.match(/function nextCycle\(tip\) \{[\s\S]*?\n[^\n]*\}/)[0]; const nextCycle = new Function('window', src + '; return nextCycle;')({ V2Rules: V });
const a = nextCycle(974448 - 1); t(a.block === 974448 && a.blocks === 1, 'tip 1 before day start');
const b = nextCycle(974448); t(b.block === 974592 && b.blocks === 144 && b.about === '24 hours', 'tip at day start -> next day, 24 hours');
const c = nextCycle(974448 + 138); t(c.block === 974592 && c.about === '1 hour', '6 blocks = 1 hour');
t(nextCycle(0) === null, 'no tip -> nothing');
const d = nextCycle(978075); t(d.block === 978173 && d.blocks === 98, 'after the pause: game day 6,787 began at 978,029, so the next one starts at 978,173 (not 978,192)');
t(d.block === V.dayStart(V.day(978075) + 1), 'the same block the rules use for the next meal');
t(/Next feed cycle: block/.test(top) && /Next feed cycle: block/.test(pg), 'label on both pages');
for (const s of [top, pg]) { const lines = s.split('\n').filter(l => /feed-countdown|Next feed cycle/.test(l)).join('\n'); t(!/\b(price|discount|series)\b/i.test(lines) && !/\d+x\b/.test(lines), 'wording rules'); }
console.log(bad ? 'feed-countdown-test FAIL ' + bad : 'feed-countdown-test ok ' + ok); process.exit(bad ? 1 : 0);
