#!/usr/bin/env node
/* HatchBot Pantheon hook. The site never runs this. tools/hatchbot-listen.js is the listener the HatchBot
 * server runs. It stays quiet unless BOTH are set:
 *   HATCHBOT_PANTHEON=1   (env)
 *   enabled: true         (config key, plus token and chat to actually post)
 * The first enabled look records seats already filled and posts nothing. A later seat posts once.
 * The same seat tx never posts twice. No wallet addresses.
 *   node tools/hatchbot-pantheon.js --print   (prints one example text from V2Pantheon.verse; sends nothing)
 */
'use strict';
const DEFAULT = { enabled: false, token: null, chat: null };
const ENV = 'HATCHBOT_PANTHEON';
function envOn() { return process.env[ENV] === '1'; }
function engine() {
  if (engine.c) return engine.c;
  const { load } = require('./lib/load-rules');
  const c = load(['js/v2-mythic-god.js', 'js/v2-pantheon.js']);
  if (!c.V2Pantheon || typeof c.V2Pantheon.verse !== 'function') throw new Error('V2Pantheon.verse did not load');
  engine.c = c;
  return c;
}
function seatsOf(w, opts) { if (opts && opts.seats) return opts.seats; const M = w && w.cem && w.cem.mg; return (M && M.seats) || []; }
function noAddr(s, fallback) { s = String(s == null ? '' : s); if (/(bc1|tb1|\b[13][a-km-zA-HJ-NP-Z1-9]{25,})/i.test(s)) return fallback; return s; }
function textFor(seat, lines, title, species) {
  const name = noAddr(seat.name, '#' + seat.petId) || ('#' + seat.petId);
  const sp = noAddr(species, 'pet') || 'pet';
  const t = noAddr(title, 'a Pantheon seat') || 'a Pantheon seat';
  const first = lines[0] || '', last = lines.length ? lines[lines.length - 1] : '';
  return '✨ A Mythic God has risen! ' + name + ' the ' + sp + ' took Seat ' + seat.n + ' of XXI: ' + t + '. HomerPepe has written Book ' + seat.n + ' of the Pantheon Odyssey. xcpets.fun/pantheon.html\n' + first + '\n' + last;
}
/* guard: the only link allowed is the bare xcpets.fun path. No wallet, no http, no @, no price talk. */
function guard(t) { return typeof t === 'string' && t.length > 0 && t.length <= 1000 && !/(bc1|tb1|\b[13][a-km-zA-HJ-NP-Z1-9]{25,}|https?:|www\.|@\w|\d\s*x\b|price|sats?\b)/i.test(t); }
function messages(w, opts) {
  opts = opts || {};
  const c = (!opts.verse || !opts.title || !opts.species) ? engine() : null;
  const verse = opts.verse || c.V2Pantheon.verse;
  const titleOf = opts.title || (n => c.V2MythicGod.seatTitle(n));
  const speciesOf = opts.species || (s => { try { return c.V2Rules.speciesLabel(s); } catch (e) { return s; } });
  return seatsOf(w, opts).filter(s => s && s.n).map(seat => {
    const lines = verse(seat, w) || [];
    const text = textFor(seat, lines, titleOf(seat.n), speciesOf(seat.species));
    return { key: 'pantheon-' + seat.n + '-' + (seat.tx || ''), at: seat.block || 0, text: text, lines: lines };
  });
}
async function send(text, cfg) {
  cfg = Object.assign({}, DEFAULT, cfg || {});
  if (!envOn() || cfg.enabled !== true || !cfg.token || !cfg.chat) return { sent: false, reason: 'disabled' };
  if (!guard(text)) return { sent: false, reason: 'send-guard' };
  const r = await fetch('https://api.telegram.org/bot' + cfg.token + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: cfg.chat, text: text, disable_web_page_preview: true }) });
  return { sent: r.ok, status: r.status };
}
/* seen array = a baseline that already happened. store.baseline false, or neither, = first look. */
function stateOf(o) {
  if (o.store && o.store.baseline === true) return { baseline: true, keys: o.store.keys || [] };
  if (o.store && o.store.baseline === false) return { baseline: false, keys: o.store.keys || [] };
  if (Array.isArray(o.seen)) return { baseline: true, keys: o.seen };
  return { baseline: false, keys: [] };
}
/* tick: first enabled look records seats already filled and posts nothing. After that, only a seat
 * whose tx is not in the baseline is posted, and only once. A failed send is not marked seen. */
async function tick(o) {
  o = o || {};
  const st = stateOf(o);
  if (!envOn() || o.enabled !== true) return { sent: false, posted: [], skipped: [], baselined: [], reason: 'disabled', seen: st.keys.slice(), baseline: st.baseline };
  const seen = new Set(st.keys), list = messages(o.w, o);
  if (!st.baseline) {
    const baselined = [];
    list.forEach(m => { if (!seen.has(m.key)) { seen.add(m.key); baselined.push(m.key); } });
    return { sent: false, posted: [], skipped: baselined, baselined: baselined, reason: 'baseline', seen: [...seen], baseline: true };
  }
  const posted = [], skipped = [], deliver = o.send || (t => send(t, o.cfg));
  for (const m of list) {
    if (seen.has(m.key)) { skipped.push(m.key); continue; }
    if (!guard(m.text)) { skipped.push(m.key); continue; }
    let r; try { r = await deliver(m.text); } catch (e) { continue; }
    if (r && r.sent === false) continue;
    seen.add(m.key); posted.push(m.key);
  }
  return { sent: posted.length > 0, posted: posted, skipped: skipped, baselined: [], reason: posted.length ? 'posted' : 'quiet', seen: [...seen], baseline: true };
}
/* ---------------------------------------------------------------- HatchBot's big Pantheon posts (Dec 2 2026)
 * Jake: "Every pantheon seat is a huge deal in the game and on telegram". The first seat (block 978,357) went out as a plain one-liner on a
 * generic banner, and seat battles (pet:throne, w.cem.mg.battles) and Gods that rise with no seat had no post at all. events(w) lists every
 * Pantheon moment with its own key, hype text, Homer's lines and an animation (hatchbot/art.js 'ascend' / 'clash'):
 *   - a God takes an empty seat           key pantheon-<n>-<tx>   (same key as before, so a seat already posted never posts again)
 *   - a God rises with no seat (full)     key mgrise0-<tx>
 *   - a seat battle (won, held, walkover) key throne-<battle n>-<tx>
 * No wallet addresses (guardPost), meme style, every link a bare xcpets.fun path. */
const ROMAN = 'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI'.split(' ');
const rn = n => ROMAN[n - 1] || String(n);
function guardPost(t) { return typeof t === 'string' && t.length > 0 && t.length <= 1000 && !/(bc1|tb1|\b[13][a-km-zA-HJ-NP-Z1-9]{25,}|https?:|www\.|@\w|wallet)/i.test(t); }
function petLabel(w, id, speciesOf) { const p = w && w.byId && w.byId[id]; const nm = noAddr(p && p.name, '') || 'Pet'; let sp = p && p.species; try { sp = speciesOf(p ? p.species : sp); } catch (e) {} return nm + ' #' + id + (sp ? ' the ' + noAddr(sp, 'pet') : ''); }
function short(w, id) { const p = w && w.byId && w.byId[id]; return String(noAddr(p && p.name, '') || ('#' + id)).toUpperCase().slice(0, 16); }
/** noSeatWhy(x, god, filled): why a God rose with no seat. held = the seat its wallet already holds (one seat per wallet), full = all 21
 *  were taken. Reads the rules' record (w.cem.mg.gods[id].oneSeat) or the log line's own words; never guesses "full" from seat 0. */
function noSeatWhy(x, god, filled) { const m = /already holds Seat (\d+)/.exec(String(x && x.msg || '')), held = (god && god.oneSeat) || (m ? +m[1] : 0);
  return { held: held || 0, full: !held && (filled >= 21 || /all \d+ are taken/.test(String(x && x.msg || ''))) }; }
function events(w, opts) {
  opts = opts || {};
  const c = (!opts.verse || !opts.title || !opts.species) ? engine() : null, P = c && c.V2Pantheon;
  const verse = opts.verse || P.verse, usurp = opts.usurp || (P && P.usurpSong), fall = opts.fall || (P && P.fallSong);
  const titleOf = opts.title || (n => c.V2MythicGod.seatTitle(n));
  const speciesOf = opts.species || (s => { try { return c.V2Rules.speciesLabel(s); } catch (e) { return s; } });
  const M = (w && w.cem && w.cem.mg) || {}, seats = (opts.seats || M.seats || []).filter(s => s && s.n), out = [];
  const filled = seats.length, url = n => 'xcpets.fun/pantheon.html#seat-' + n;
  const two = ls => (ls && ls.length ? '\n📜 Homer Pepe sings:\n' + ls[0] + (ls.length > 1 ? '\n' + ls[ls.length - 1] : '') : '');
  /* 1) a God took an empty seat (a seat won in a battle is posted as the battle below) */
  seats.filter(s => !s.won).forEach(seat => {
    let lines = []; try { lines = verse(seat, w) || []; } catch (e) {}
    const n = seat.n, first = n === 1, left = 21 - Math.max(n, filled);
    /* ONE SEAT OFF (Dec 10 2026): a God that rose with no seat under the old one-seat rule and was seated at the rule's end (seat.late) */
    const text = (seat.late ? '🌕👑 A GOD TAKES ITS THRONE!! 👑🌕\n' + petLabel(w, seat.petId, speciesOf) + ' rose as a Mythic God but waited with no seat. The old one-seat-per-player rule is GONE, and it now sits on SEAT ' + rn(n) + ' of XXI: ' + titleOf(n) + '. 👑'
      : (first ? '🌕⚡ THE FIRST GOD HAS RISEN!! ⚡🌕\n' : '🌕⚡ A NEW GOD HAS RISEN!! ⚡🌕\n') + petLabel(w, seat.petId, speciesOf) +
      ' was eaten by a zombie, clawed out of a Mythic grave and won the roll at the Pantheon door. Death was a warm-up. It now sits on SEAT ' + rn(n) + ' of XXI: ' + titleOf(n) + '. 👑') +
      (first ? '\nThe Pantheon has its first God. History, on chain, forever.' : '') + '\n' + (left > 0 ? left + ' throne' + (left === 1 ? '' : 's') + ' left. Who is next? The chain already knows. 👀' : 'EVERY THRONE IS FULL. From now on a God must FIGHT for a seat. ⚔️') +
      two(lines) + '\n' + url(n);
    /* at = the block the God SAT: a late seat (seat.late) keeps its rise block in seat.block, so dating the post by it made the announcer's
     'e.at > from' drop every late seat as old (Seats IV-VI at 980,096 never posted, Dec 2026) */
    out.push({ key: 'pantheon-' + n + '-' + (seat.tx || ''), at: seat.late || seat.block || 0, text, art: { kind: 'ascend', id: seat.petId, num: rn(n), top: seat.late ? 'A GOD TAKES ITS THRONE!' : first ? 'THE FIRST GOD!' : 'A GOD IS BORN!', bottom: short(w, seat.petId) + ': SEAT ' + rn(n) } });
  });
  /* 2) a God rose into a full Pantheon: no seat, but it can challenge one */
  /* Dec 10 2026 (Jake: "Only 3 seats in the pantheon are filled"): a God also rises with no seat when its WALLET already holds one (one seat
   * per wallet, ACTIVATE_ONE_SEAT_BLOCK). Seat 0 alone never means "full": noSeatWhy reads why from the rules' own record. */
  (w && w.log || []).forEach(x => { if (!x || x.kind !== 'mgrise' || x.seat !== 0 || x.petId == null) return;
    const why = noSeatWhy(x, M.gods && M.gods[x.petId], filled), lbl = petLabel(w, x.petId, speciesOf);
    const text = why.held ? '🌕⚡ A GOD HAS RISEN... BUT ITS OWNER ALREADY HAS A THRONE! ⚡🌕\n' + lbl + ' clawed out of a Mythic grave as a Mythic God. Its owner already sits on SEAT ' + rn(why.held) +
        ', and the Pantheon gives one seat per player, so this one walks the clouds with no throne. Every God power, no chair. 🗿\n' + filled + ' of 21 seats filled. ' + (21 - filled) + ' still open for a NEW player. 👀\nxcpets.fun/pantheon.html'
      : why.full ? '🌕⚡ A GOD HAS RISEN... AND EVERY THRONE IS TAKEN! ⚡🌕\n' + lbl + ' clawed out of a Mythic grave as a Mythic God, but all 21 seats are full. ' +
        'Now it can challenge any seated God to a SEAT BATTLE. Somebody up there is sweating. They should be. 😰⚔️\nxcpets.fun/pantheon.html'
      : '🌕⚡ A GOD HAS RISEN WITH NO THRONE! ⚡🌕\n' + lbl + ' clawed out of a Mythic grave as a Mythic God, with no seat. ' + filled + ' of 21 seats filled.\nxcpets.fun/pantheon.html';
    out.push({ key: 'mgrise0-' + (x.tx || x.block) + '-' + x.petId, at: x.block, text, art: { kind: 'ascend', id: x.petId, num: '?', top: why.held ? 'ONE THRONE PER WALLET' : 'A GOD WITH NO THRONE', bottom: short(w, x.petId) } }); });
  /* 3) seat battles */
  (M.battles || []).forEach(B => { if (!B || !B.seat) return; const n = B.seat, T = titleOf(n), took = B.winner === B.challenger;
    let lines = []; try { lines = (took ? (B.walkover ? [] : fall(B, w).concat(usurp(B, w))) : []) || []; } catch (e) { lines = []; }
    const W = petLabel(w, B.winner, speciesOf), L = petLabel(w, B.loser, speciesOf);
    const text = B.walkover ? '👑 FREE THRONE! ' + W + ' walked into the Pantheon and sat on SEAT ' + rn(n) + ' (' + T + '): its old God had left the game. No fight needed. Some seats just wait for the right one. 😎\n' + url(n)
      : took ? '⚔️👑 SEAT BATTLE!! THE THRONE HAS FALLEN!! 👑⚔️\n' + W + ' stormed the Pantheon and knocked ' + L + ' off SEAT ' + rn(n) + '! 💥\nAll hail the new ' + T + '. ' + short(w, B.loser) + ' is now a FALLEN GOD. 💔' + two(lines) + '\n' + url(n)
      : '🛡️ THE THRONE HOLDS!! 🛡️\n' + L + ' climbed the Pantheon steps and challenged SEAT ' + rn(n) + '... and ' + W + ' sent it tumbling back down. The ' + T + ' is not going anywhere. Gods do not get pushed. 💪\n' + url(n);
    out.push({ key: 'throne-' + (B.n || 0) + '-' + (B.tx || B.block), at: B.block, text, art: { kind: 'clash', ids: [B.challenger, B.holder], num: rn(n), won: took, top: B.walkover ? 'FREE THRONE!' : took ? 'NEW GOD ON SEAT ' + rn(n) : 'THE THRONE HOLDS!', bottom: took ? short(w, B.winner) + ' RULES' : short(w, B.holder) + ' KEEPS IT' } }); });
  return out.filter(e => guardPost(e.text));
}
module.exports = { DEFAULT, ENV, WIRED: true, messages, guard, send, tick, textFor, envOn, stateOf, events, guardPost, noSeatWhy };
if (require.main === module && process.argv.includes('--print')) {
  const c = engine();
  const seat = { n: 10, petId: 8033, name: 'Nefu', species: 'dodo', block: 983199, tx: 'example', owner: 'bc1qexampleowneraddressshouldnotappear', eatenBy: 9, eatenAt: 974000 };
  const w = { byId: { 9: { id: 9, name: 'Mine', species: 'pepe' } }, cem: { mg: { seats: [seat] } } };
  messages(w).forEach(m => console.log(m.text));
  console.log('(sends nothing; HATCHBOT_PANTHEON=' + (process.env[ENV] || '') + '; enabled=' + DEFAULT.enabled + '; wired=' + module.exports.WIRED + ')');
}
