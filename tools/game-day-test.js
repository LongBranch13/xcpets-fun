#!/usr/bin/env node
/* One game day everywhere (Nov 29 2026). No network.
 *   node tools/game-day-test.js
 * The rules count days on a clock that skips the 701 blocks of the Nov 14-19 maintenance pause (V2Rules.clock / day / dayStart).
 * Code outside the rules used floor(block / 144) instead, which is 5 days ahead and starts each day 19 blocks late:
 *   - HatchBot /burns said "chain day 6,792, since block 978,048", 14,902 XCPETS from 2 burners; the game's day 6,787 began at 978,029
 *     and had 71,820 from 5. /chainday had the same day number.
 *   - the server's rank board (tools/sync-server/split.js streakAt) read feedDays at the wrong key: every feeding streak was 0.
 *   - My Pets / pet page "Next feed cycle" named a block ~3 h after the real new day; the WAGMI board's first five and NGMI day were off.
 * 1) hatchbot/game-day.js (HatchBot does not load the rules) equals the rules block by block.
 * 2) no page, server or bot file computes a day as Math.floor/ceil(x / 144) again (a line that means it says game-day-ok). */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };

(async () => {
  const V = require('./lib/load-rules.js').load().V2Rules;
  const G = await import('../hatchbot/game-day.js');
  ok('pause constants match the rules', G.PAUSE_FROM === V.PAUSE_FROM && G.PAUSE_UNTIL === V.PAUSE_UNTIL);
  let bad = null;
  const blocks = [];
  for (let b = 970000; b <= 990000; b++) blocks.push(b);
  [0, 1, 143, 144, 145].forEach(b => blocks.push(b));
  for (const b of blocks) if (G.clock(b) !== V.clock(b) || G.day(b) !== V.day(b)) { bad = b; break; }
  ok('clock and day match the rules on every block 970,000-990,000' + (bad ? ' (first miss ' + bad + ')' : ''), bad == null);
  bad = null;
  for (let d = 6700; d <= 6900; d++) if (G.dayStart(d) !== V.dayStart(d)) { bad = d; break; }
  ok('dayStart matches the rules' + (bad ? ' (day ' + bad + ')' : ''), bad == null);
  ok('the real case: block 978,075 is game day 6,787, which began at block 978,029', G.day(978075) === 6787 && G.dayStart(6787) === 978029 && V.day(978075) === 6787);
  ok('a WAGMI at 977,929 was chain day 6,786 (the game log says so)', V.day(977929) === 6786);

  /* the server's streak on the rank board */
  const split = fs.readFileSync(path.join(ROOT, 'tools/sync-server/split.js'), 'utf8');
  const m = /function streakAt\(p, tip, dayOf\) \{[\s\S]*?\n\}/.exec(split);
  ok('split.js streakAt takes the rules day', !!m);
  if (m) {
    const streakAt = new Function('return ' + m[0])();
    const fd = {}; for (let d = V.day(978075) - 4; d <= V.day(978075); d++) fd[d] = 1;
    const s = streakAt({ feedDays: fd }, 978075, V.day);
    ok('a pet fed 5 days in a row, today included: streak 5, fed today', s.sk === 5 && s.td === 1);
  }

  /* 2) no other copy of the day math */
  const files = [];
  const walk = (dir) => fs.readdirSync(path.join(ROOT, dir)).forEach(n => { const r = dir + '/' + n, st = fs.statSync(path.join(ROOT, r)); if (st.isDirectory()) { if (!/node_modules/.test(n)) walk(r); } else if (/\.(m?js)$/.test(n)) files.push(r); });
  ['js', 'hatchbot', 'tg', 'tools/sync-server'].forEach(walk);
  const hits = [];
  files.filter(f => f !== 'js/v2-rules.js' && !/\.min\.js$/.test(f)).forEach(f => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((l, i) => {
    if (/game-day-ok/.test(l)) return;
    const re = /Math\.(floor|ceil)\(([^()]|\([^()]*\))*\/\s*(144|BPD|\(?\s*[\w.]*(BLOCKS_PER_DAY|blocksPerDay)[^)]*\)?)\s*\)/g; /* grok-audit (Dec 3 2026): '/ BPD', '/ N.blocksPerDay' and '/ (V.BLOCKS_PER_DAY || 144)' got past the literal-144 check */ let x;
    while ((x = re.exec(l))) { const before = l.slice(Math.max(0, x.index - 60), x.index); if (/\?\s*$|:\s*$/.test(before) && /V2Rules|\.day\b|dayOf|gdV/.test(l)) continue; hits.push(f + ':' + (i + 1)); }
  }));
  ok('no day computed as floor(block / 144) outside the rules (only as a fallback when the rules are missing)' + (hits.length ? ': ' + hits.join(', ') : ''), hits.length === 0);

  console.log(fails.length ? fails.length + ' FAILED' : 'all passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
