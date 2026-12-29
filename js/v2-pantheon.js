/* MYTHIC GOD LOOP: the Pantheon page (pantheon.html) and Homer Pepe's Pantheon Odyssey. DISPLAY ONLY.
 * 21 seats from V2Rules.mgPantheon(world): a Mythic eaten by its owner's unleashed zombie, raised from its violet grave and resurrected,
 * takes the next open seat. Each seat has its own title and look (V2MythicGod.SEATS). The Odyssey adds one book per seat, built from
 * owner-approved line templates: the facts (names, species, the zombie, the seat, the blocks) are filled in, and each line's variant is picked
 * from the seat's hash (sha256 of the seat block and its tx), so every visitor reads the same verse. Nothing is generated live and nothing
 * mocks the player or the pet. Before ACTIVATE_MYTHIC_UNLEASH_BLOCK the page shows 21 empty seats (and ?demo=1 shows example seats).
 *
 * Seat ceremony (display only, same verse, rules file untouched): a seat whose tx is not the one this browser stored in
 * localStorage xcpets-pn-seen plays the existing mgrise-win overlay (js/v2-cem-anim.js + js/v2-mg-anim.js) once for every visitor,
 * then that seat glows and Homer sings the new book line by line. Skip and an 8s cap always dismiss the overlay, including
 * prefers-reduced-motion. ?demo=1&ceremony=1 runs it on one example seat and writes nothing. #seat-N and #book-N open that seat or book.
 */
(function () {
  'use strict';
  var V = window.V2Rules, MGd = function () { return window.V2MythicGod; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function sha(s) { try { return PetCore.sha256Hex(s); } catch (e) { return '0000000000000000'; } }
  /* line templates: {M} Mythic's name, {SP} its species, {Z} the zombie's name, {T} seat title, {N} seat ordinal word, {FX} its effects, {EB} block it was eaten, {RB} block it rose */
  var T = [
    ['Sing to me, Muse of the swamp, of the {SP} who was eaten and rose,', 'Sing, O Muse, of {M} the {SP}, who went down to the grave and came back,', 'Tell me, Muse, of the {SP} {M}, swallowed whole and returned in glory,'],
    ['{M}, the pride of its keeper\'s hall, kept safe for many a day,', 'keen-eyed and stubborn of jaw, the pride of its keeper\'s hall,', 'a Mythic held long and loved, the jewel of its keeper\'s stash,'],
    ['whom a zombie devoured, {Z}, the starving one, hollow and moon-pale,', 'whom {Z} took in the night, the hungry one, risen and pale,', 'whom the starving {Z} found, the restless one, lean as the moon,'],
    ['loosed by that same keeper\'s burn to wander the hall in the night.', 'set free by its keeper\'s own burn, and sent through the hall in the dark.', 'unleashed by the keeper\'s hand, by a burn on the chain that night.'],
    ['No hand chose the meal; the hash of the block drew the lot,', 'Six blocks it waited; then the hash of block {EB} drew the lot,', 'No one could see the pick; a block\'s own hash cast the die,'],
    ['and the feral one feasted, and swelled with the violet of swallowed stars.', 'and {Z} feasted and grew, and the moon came to rest in its eyes.', 'and the hungry one ate, and never was hungry again.'],
    ['Violet the grave that stood where the hero had stood before;', 'A violet stone rose up where {M} had stood before;', 'Violet the stone on the hill, and violet the candles there;'],
    ['Legendaries were laid at its foot, and the altar fire was fed,', 'the bravest were offered there, and the altar burned through the night,', 'gifts of Legendary kind were laid, and the altar was lit,'],
    ['and up from the dust came the Mythic, a zombie, star-traced and grim,', 'and up from the earth rose {M}, a zombie with stars in its seams,', 'and the Mythic climbed from the dust, a zombie, silent and grey,'],
    ['till its keeper burned once more, and the chain smiled kindly that day:', 'till the keeper burned once more, and fortune turned its way:', 'till one more burn was made, and the block hash answered yes:'],
    ['it rose with {FX} at its call,', 'it shone with {FX} about it,', 'and {FX} came down upon it,'],
    ['and took the {N} seat of the Pantheon, {T}.', 'and sat in the {N} seat of the Pantheon, {T}, at block {RB}.', 'and the {N} seat was its own: {T}, now and for good.']];
  var ORD = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth twenty-first'.split(' ');
  function fxWords(n) { var G = MGd(), L = G.seatLook(n), a = L.fx.split('').filter(function (k) { return k !== 'E'; }).map(function (k) { return G.NAMES[k]; }); a.push(L.pal + ' light');
    return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]; }
  function verse(seat, w) { var G = MGd(), h = sha('XCPETS:odyssey:' + seat.n + ':' + seat.block + ':' + (seat.tx || '')), Z = w && w.byId[seat.eatenBy];
    var f = { M: seat.name || ('#' + seat.petId), SP: spName(seat), Z: (Z && Z.name) || ('#' + seat.eatenBy), T: G.seatTitle(seat.n), N: ORD[seat.n - 1] || ('#' + seat.n), FX: fxWords(seat.n), EB: fmt(seat.eatenAt + 6), RB: fmt(seat.block) };
    return T.map(function (vars, i) { var k = parseInt(h.substr(i * 2, 2), 16) % vars.length; return vars[k].replace(/\{(\w+)\}/g, function (m, x) { return f[x] != null ? f[x] : m; }); }); }
  function spName(s) { try { if (s && typeof s === 'object') return V.petSpeciesLabel ? V.petSpeciesLabel(s) : V.speciesLabel(s.species); return V.speciesLabel ? V.speciesLabel(s) : s; } catch (e) { return s && typeof s === 'object' ? s.species : s; } } /* a pet object: its shown name (cross pets) */
  /* ---------- HOMER'S NEW SONGS (Nov 26 2026, Jake: "his stories", "new songs for fallen gods and their replacements") ----------
   * Same method as the books: owner-style line templates, facts filled in, each line's variant picked from a hash of the event, so every
   * visitor (and HatchBot) reads the same words. Nothing mocks a player; the joke is always on Homer (donuts) or on fate.
   *   prologue(w)          the invocation before the books: empty thrones, Mythics eaten so far, how many fell at the gate
   *   lament(meal, w)      "The Lament of X": a Mythic that walked the whole road and turned to dust at the Pantheon door
   *   fallSong(B, w)       "The Fall of X": a seated God beaten in a seat battle (stays a God, Fallen, no seat)
   *   usurpSong(B, w)      "The Usurper": the God who took the seat
   *   coda(key)            Homer's own aside after a song
   * A seat battle record B is { n, seat, winner, loser, block, tx } (winner = the new holder's pet id, loser = the Fallen God's), read from
   * w.cem.mg.battles. That table arrives with the seat battle rules; until then the page has no battle songs (?demo=1 shows examples). */
  function pick(h, i, vars) { return vars[parseInt(h.substr((i * 2) % 60, 2), 16) % vars.length]; }
  function fill(s, f) { return s.replace(/\{(\w+)\}/g, function (m, x) { return f[x] != null ? f[x] : m; }); }
  function sing(seed, rows, f) { var h = sha(seed); return rows.map(function (vars, i) { return fill(pick(h, i, vars), f); }); }
  function pname(w, id) { var p = w && w.byId && w.byId[id]; return (p && p.name) || ('#' + id); }
  function psp(w, id) { var p = w && w.byId && w.byId[id]; var n = p ? spName(p) : null; return n || 'pet'; }
  function pct(n) { return (Number(n) / 100).toFixed(2) + '%'; }
  var LAMENT = [
    ['Weep, O Muse, for {M} the {SP}, who walked the whole road and fell,', 'Sing low, O Muse, of {M}, who climbed from the grave and was lost,', 'Hush now, frogs of the swamp, and hear how {M} the {SP} was lost,'],
    ['eaten by {Z} at block {EB}, and laid in a violet tomb,', 'swallowed by the starving {Z}, and laid in the violet stone,', 'taken by {Z} in the dark, and laid where the violet candles burn,'],
    ['raised by its keeper\'s gifts, a zombie with stars in its seams,', 'brought back up by offerings, grey and star-traced and grim,', 'called up from the earth again, a Mythic zombie, silent and pale,'],
    ['it knocked once at the door of the gods. The die fell at {ROLL}; it needed under {NEED};', 'one roll at the Pantheon door: the chain said {ROLL}, and it needed under {NEED};', 'the block hash cast the die at {ROLL}, where under {NEED} would have won;'],
    ['and the door stayed shut, and {M} blew away as dust on the wind.', 'and the gate did not open, and the Mythic was dust before dawn.', 'and the gods said no, and {M} went the way of all dust.'],
    ['No seat bears its name, so this song will be its throne.', 'Remember {M}, the brave. The road is cruel, and the road is one try.', 'Pour one out for {M}. Homer will sing it for as long as the chain runs.']];
  var LAMENT_NOROLL = ['it knocked once at the door of the gods, and the block hash answered no;', 'one roll at the Pantheon door, and the chain would not let it in;'];
  var FALL = [
    ['Sing, O Muse, of the day the clouds cracked over Seat {R},', 'Hear, frogs of the swamp, how the thunder broke above the {N} throne,', 'Tell me, Muse, of the fall of {L} the {LSP}, the {T},'],
    ['where {L} the {LSP} had sat, the {T}, proud in its {PAL} light,', 'where {L} had sat in glory, the {T}, robed in {PAL} light,', 'who had sat on the {N} throne and thought that the clouds were its own,'],
    ['till {W} came up the steps, a God with no seat, and knocked.', 'till a seatless God, {W} the {WSP}, climbed the stair and called it out,', 'till {W} burned on the chain and named Seat {R} for a fight.'],
    ['A throne must answer the call: no God may hide on a seat.', 'There is no saying no in the Pantheon: the seat itself must fight.', '{L} did not choose the battle; the battle came to the seat.'],
    ['Six blocks they glared; then the hash of block {FB} called the blows,', 'Six blocks of silence, then block {FB} gave its hash, and the blows began,', 'The chain counted six; at block {FB} the gods began to strike,'],
    ['and {L} fell, and its halo cracked like an egg on a stone.', 'and {L} went down, and the {PAL} light left its throne.', 'and the last blow landed, and {L} slid from the {N} seat.'],
    ['Still a God, still deathless, but Fallen, with no seat to its name,', 'It lives, for a God cannot die, but it is Fallen now, seatless and grey,', 'Fallen, not finished: it keeps every power a God can keep,'],
    ['it walks the low clouds below the thrones, and dreams of a rematch.', 'and it watches Seat {R} from below, and it sharpens its claws.', 'and the Pantheon has not heard the last of {L}. Not by a long way.']];
  var USURP = [
    ['Now sing of {W} the {WSP}, the Usurper, the new {T},', 'And now, O Muse, sing of {W}, who would not wait its turn,', 'Sing of {W} the {WSP}, who came with no seat and left with a throne,'],
    ['who rose from the grave as a God when all twenty-one thrones were full,', 'who climbed out of the violet grave and found every throne already taken,', 'a God born too late for an empty seat, and too proud to stand,'],
    ['and burned on the chain, and pointed, and said: "That one. Seat {R}."', 'and did not sit on the steps; it burned, and called out Seat {R},', 'and chose the {N} throne, and burned, and knocked on the door of {L},'],
    ['at block {FB} it struck {L} from the throne before the eyes of the swamp,', 'and the hash of block {FB} was kind, and {L} fell before it,', 'and at block {FB} the blows fell its way, and the throne of {L} was empty, then not,'],
    ['and the {PAL} light poured down on the new {T}, and the halo knew its name.', 'and the {N} seat glowed {PAL} again around a brand new {T}.', 'and it sat, the {T}, and the clouds were warm, and the {PAL} light was its own.'],
    ['Long may it sit. (Not too long. Somebody is already burning.)', 'Every throne is borrowed. Today this one is borrowed by {W}.', 'Hail {W}, the {T}, until the next God comes knocking.']];
  var CODA = ['(Homer Pepe bows, drops his donut, and the frogs croak for more.)', '(Homer Pepe wipes a tear. "Wait a mintue... that was beautiful.")', '(Homer Pepe strums once more, and the swamp goes wild.)', '(Homer Pepe takes a bite of donut between verses. Nobody says anything.)', '(Homer Pepe bows so low his collar touches the boards.)'];
  function coda(key) { return pick(sha('XCPETS:coda:' + key), 0, CODA); }
  function lament(meal, w) { var E = w && w.byId && w.byId[meal.mythic], end = E && (E.zPast || []).filter(function (z) { return z && z.end && z.end.kind === 'dust'; }).pop(), e = end && end.end;
    var rows = LAMENT.slice(); if (!e || e.roll == null || e.need == null) rows[3] = LAMENT_NOROLL;
    return sing('XCPETS:lament:' + meal.mythic + ':' + meal.block, rows, { M: pname(w, meal.mythic), SP: psp(w, meal.mythic), Z: pname(w, meal.zombie), EB: fmt(meal.block), ROLL: e ? pct(e.roll) : '', NEED: e ? pct(e.need) : '' }); }
  function battleFacts(B, w) { var G = MGd(), L = G.seatLook(B.seat); return { W: pname(w, B.winner), WSP: psp(w, B.winner), L: pname(w, B.loser), LSP: psp(w, B.loser), R: G.ROMAN[B.seat - 1], N: ORD[B.seat - 1] || ('#' + B.seat), T: G.seatTitle(B.seat), PAL: L.pal, FB: fmt(B.block) }; }
  function fallSong(B, w) { return sing('XCPETS:fall:' + B.seat + ':' + B.block + ':' + (B.tx || ''), FALL, battleFacts(B, w)); }
  function usurpSong(B, w) { return sing('XCPETS:usurp:' + B.seat + ':' + B.block + ':' + (B.tx || ''), USURP, battleFacts(B, w)); }
  /** dusted(w): the Mythic meals whose Mythic later turned to dust at the Pantheon door (oldest first). Needs the full Mythic God table. */
  function dusted(w) { var M = w && w.cem && w.cem.mg; if (!M || (w.cem && w.cem._slim)) return []; return (M.meals || []).filter(function (m) { var E = w.byId && w.byId[m.mythic];
    return E && !E.mythicGod && (E.graveState === 'dust' || (E.zPast || []).some(function (z) { return z && z.end && z.end.kind === 'dust'; })); }); }
  function battlesOf(w) { var M = w && w.cem && w.cem.mg; return (M && M.battles) || []; }
  function prologue(w, seats, ready) { var M = w && w.cem && w.cem.mg, k = ready && M ? (M.meals || []).length : null, d = ready ? dusted(w).length : null, s = (seats || []).length, out = [];
    out.push(s ? 'Sing, O Muse, of the twenty-one thrones on the clouds, and the Gods who climbed to them.' : 'Sing, O Muse, of the twenty-one thrones that stand on the clouds, every one of them empty.');
    out.push(s ? s + ' of the thrones ' + (s === 1 ? 'has its God' : 'have their Gods') + '; ' + (21 - s) + ' still wait under the moon.' : 'No Mythic has yet come home from the grave to sit among the Gods.');
    if (k != null) out.push(k ? k + ' Mythic' + (k === 1 ? ' was' : 's were') + ' eaten by starving zombies, and ' + (d ? d + ' of them turned to dust at the gate.' : 'none has turned to dust at the gate.') : 'No zombie has yet been unleashed on a Mythic.');
    out.push(s < 21 ? 'Who will be next? The ' + MGd().seatTitle(s + 1) + ' waits for a name.' : 'Every throne is full. Now a new God must fight for a seat.');
    out.push('Homer tunes his lyre. Homer eats a donut. Homer waits.');
    return out; }
  var SEEN_KEY = 'xcpets-pn-seen', CAP_MS = 8000, LINE_MS = 420, SING_MS = 680;
  function readSeen() { try { var o = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); if (!o || typeof o !== 'object' || Array.isArray(o)) return {}; return o; } catch (e) { return {}; } }
  function writeSeen(o) { try { localStorage.setItem(SEEN_KEY, JSON.stringify(o)); } catch (e) {} }
  /* a seat is new when this browser has not stored that seat's tx yet (every visitor, not only the keeper) */
  function freshSeats(seats, seen) { seen = seen || {}; return (seats || []).filter(function (s) { return s && seen[String(s.n)] !== String(s.tx || ''); }); }
  function ceremonyQueue(seats, seen, opts) { seats = seats || []; opts = opts || {};
    if (opts.demo && opts.ceremony && seats.length) { var n = opts.seat | 0, pick = n > 0 && seats[n - 1] ? seats[n - 1] : seats[seats.length - 1]; return [pick]; }
    if (opts.demo) return []; return freshSeats(seats, seen); }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function hashRef() { var m = /^#(seat|book)-(\d+)$/.exec((location && location.hash) || ''); if (!m) return null; var n = +m[2]; return n >= 1 && n <= 21 ? { kind: m[1], n: n } : null; }
  function css() { if (document.getElementById('pnCss')) return; var st = document.createElement('style'); st.id = 'pnCss'; st.textContent =
    '.pn-sub{color:#a8a3c8}.pn-count{font-size:18px;color:#c9b8ff;margin:6px 0}.pn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:14px}' +
    '.pn-seat{border-radius:12px;padding:12px;text-align:center;background:#171a2a;border:1px solid #2c3050;color:#e6e3f5}.pn-seat.on{background:radial-gradient(circle at 50% 30%,#2a2550,#171a2a 70%);border-color:#7f6be0;box-shadow:0 0 14px #5b47c055}' +
    '.pn-seat canvas{width:128px;height:128px;image-rendering:pixelated;display:block;margin:6px auto;border-radius:6px;background:#1b1f2e}.pn-num{font-weight:700;color:#c9b8ff;font-size:12px;letter-spacing:1px;text-transform:uppercase}' +
    '.pn-title{font-weight:700;color:#f3dfa0;margin-top:4px}.pn-who{color:#d8d4ee;font-size:13px}.pn-who a{color:#d8d4ee}.pn-meta{color:#8e89b0;font-size:12px}.pn-meta a{color:#b7a6ff}' +
    '.pn-plinth{width:128px;height:128px;margin:6px auto;border:2px dashed #3d4268;border-radius:6px;display:flex;align-items:center;justify-content:center;color:#3d4268;font-size:30px;font-weight:800}' +
    '.pn-seat:not(.on) .pn-title{color:#bfb9a0}.pn-seat:not(.on) .pn-who{color:#8e89b0;font-style:italic}.pn-chips{margin-top:6px}.pn-chip{display:inline-block;font-size:11px;padding:1px 6px;margin:2px;border-radius:9px;background:#26294a;color:#cfc8f5}.pn-chip.tint{background:#3b3420;color:#f1dc9a}.pn-dim{opacity:.55}' +
    '.pn-ody{display:flex;gap:22px;align-items:flex-start;flex-wrap:wrap;margin-top:10px}.pn-bard{text-align:center;color:#a8a3c8;font-size:12px}.pn-bard canvas{width:160px;height:160px;image-rendering:pixelated;background:#1b1f2e;border-radius:8px}' +
    '.pn-scroll{flex:1;min-width:280px;background:#f1e6c8;color:#3b2b17;border-radius:10px;padding:16px 22px;font-family:Georgia,serif;box-shadow:inset 0 0 30px #c9b27f}.pn-scroll h3{margin:0 0 6px;font-variant:small-caps;letter-spacing:1px;color:#3b2b17}.pn-scroll ol{margin:0;padding-left:28px}.pn-scroll li{margin:2px 0;font-size:16px}' +
    '.pn-books li{margin:2px 0}.pn-books a{cursor:pointer}.pn-demo{background:#3a1d1d;color:#ffd7c2;border:1px solid #7a3b3b;border-radius:8px;padding:8px 12px;margin:8px 0;font-size:13px}' +
    '#odyssey,.pn-seat,.pn-books li{scroll-margin-top:calc(var(--navh, 72px) + 10px)}' +
    '@keyframes pnPulse{0%,100%{box-shadow:0 0 10px #7f6be088;border-color:#c9b27a}50%{box-shadow:0 0 28px #f3dfa0,0 0 8px #fff6c8;border-color:#f3dfa0}}' +
    '.pn-seat.pn-new{animation:pnPulse .9s ease-in-out 4;border-color:#f3dfa0}.pn-seat.pn-focus{outline:2px solid #f3dfa0;outline-offset:3px}' +
    '.pn-scroll .pn-line{opacity:0}.pn-scroll .pn-line.on{opacity:1;transition:opacity .4s ease}' +
    '.pn-bard.pn-sing canvas{box-shadow:0 0 16px #f3dfa0}.pn-hold{font-style:italic}' +
    '.pn-how{background:#1a0d1f;border:1px solid #3d4268;border-radius:10px;padding:8px 14px;margin:14px 0 4px;color:#d8d4ee}.pn-how summary{cursor:pointer;font-weight:700;color:#f3dfa0}.pn-how ol{margin:6px 0;padding-left:22px}.pn-how li{margin:2px 0}.pn-how a{color:#b7a6ff}.pn-mine{color:#f3ecff;font-weight:600}' +
    '.pn-chal-box{background:#2a1530;border:2px solid #c0504d;border-radius:10px;padding:10px 14px;margin:8px 0 12px;color:#f3dfe0}.pn-chal-box select{font:inherit;margin-left:4px}.pn-seat .pn-chal{margin-top:8px;padding:5px 10px;font-size:13px;border-color:#ff8a8a;color:#ffd0d0}' +
    '.pn-dlg{position:fixed;inset:0;background:rgba(5,3,15,.78);display:flex;align-items:center;justify-content:center;z-index:9000;padding:16px}.pn-dlg-in{background:#171a2a;border:3px solid #f3dfa0;border-radius:12px;max-width:460px;width:100%;padding:16px 18px;color:#e6e3f5;max-height:90vh;overflow:auto}.pn-dlg-in h3{margin:0 0 10px;color:#f3dfa0}' +
    '.pn-vs{display:flex;align-items:center;justify-content:space-around;text-align:center;margin:8px 0}.pn-vs canvas{width:96px;height:96px;image-rendering:pixelated;background:#1b1f2e;border-radius:8px}.pn-vs-x{font-size:26px;font-weight:800;color:#ff8a8a}.pn-why{color:#ffb4a8;font-weight:700}.pn-dlg-btns{text-align:right}.pn-x[disabled]{opacity:.5;cursor:not-allowed}' +
    '.pn-bard canvas.pn-stage{width:240px;height:136px;max-width:100%;border:3px solid #0b0820;box-shadow:3px 3px 0 #0b0820;background:#120c22}.pn-bard-cap{margin-top:4px}.pn-bard .sfx-tog{font-size:14px;padding:2px 6px;margin-left:4px;cursor:pointer}' +
    '.pn-songs{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:4px 22px;margin-top:8px}.pn-songs h3{margin:10px 0 4px}.pn-books a.on{color:#f3dfa0;font-weight:700}.pn-books li.pn-none{list-style:none;margin-left:-18px;color:#8e89b0;font-style:italic;font-size:13px}' +
    '.pn-coda{font-style:italic;color:#6b5330;margin:8px 0 0}.pn-scroll{position:relative}.pn-scroll::before,.pn-scroll::after{content:"";position:absolute;left:-6px;right:-6px;height:8px;border-radius:5px;background:linear-gradient(#a8742c,#6b4416);box-shadow:0 1px 0 #3b2b17}.pn-scroll::before{top:-4px}.pn-scroll::after{bottom:-4px}' +
    '.pn-scroll.pn-k-lament{background:#dfe3ea;box-shadow:inset 0 0 30px #9aa3b5;color:#2a3040}.pn-scroll.pn-k-lament h3{color:#2a3040}.pn-scroll.pn-k-fall{background:#f0d6cc;box-shadow:inset 0 0 30px #c48a7a}.pn-scroll.pn-k-usurp{background:#f6e7b0;box-shadow:inset 0 0 34px #d9b24a}' +
    '@keyframes pnUnroll{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}.pn-scroll.pn-unroll{animation:pnUnroll .7s ease-out}' +
    '.pn-x{background:#1b1f2e;color:#f3dfa0;border:2px solid #f3dfa0;border-radius:8px;padding:8px 16px;font:inherit;font-weight:700;cursor:pointer}' +
    '.pn-x:focus{outline:3px solid #fff;outline-offset:2px}.pn-verse-skip{background:#3b2b17;color:#f1e6c8;border-color:#3b2b17;margin-top:8px}' +
    '.pn-live{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}' +
    '@media (prefers-reduced-motion: reduce){.pn-scroll.pn-unroll{animation:none}.pn-scroll .pn-line{opacity:1;transition:none}.pn-seat.pn-new{animation:none;border-color:#f3dfa0;box-shadow:0 0 0 2px #f3dfa0,0 0 16px #f3dfa0}}';
    document.head.appendChild(st); }
  /* ?demo=1: example seats from real living pets, so the page can be previewed before the gate (never saved, never sent) */
  function demoSeats(w, k) { var L = w.pets.filter(function (p) { return !p.dead && !p.released && !p.community && p.stage >= 3 && p.art; }).slice(0, 400), out = [];
    for (var i = 0; i < k && L.length; i++) { var p = L[(i * 37 + 11) % L.length], z = L[(i * 53 + 5) % L.length]; out.push({ n: i + 1, petId: p.id, name: p.name || null, species: p.species, block: 975000 + i * 911, tx: 'demo' + i, owner: p.owner, eatenBy: z.id, eatenAt: 974000 + i * 911, demo: true }); }
    return out; }
  /* ?demo=1: one example seat battle between two example seats, so Homer's battle songs can be previewed (never on the chain) */
  function demoBattles(seats) { if (!seats || seats.length < 8) return []; return [{ n: 1, seat: 3, winner: seats[7].petId, loser: seats[2].petId, block: 978123, tx: 'demob1', demo: true }]; }
  function godPet(seat, w) { var p = w.byId[seat.petId]; if (!p) return null; if (!seat.demo) return p; return Object.assign(Object.create(Object.getPrototypeOf(p)), p, { mythicGod: { seat: seat.n, block: seat.block }, zombie: null, dead: false, stage: 5 }); }
  /* HOW TO GET A SEAT (Dec 6 2026, playthrough audit: "no 'how does my Mythic get a seat' path, a spectator page"). The road is V2MgRoad.STEPS
   * (the same copy as the pet card's road panel) and every number is the rules' own (V2Rules.MG); what a Mythic needs to be eaten is the rules'
   * mgEdibleWhy. "Your best" walks only this wallet's pets (V2Own.ownerPets) once per page paint, and asks mgEdibleWhy for its strongest Mythics only. */
  function howTo(w, ME, b) { var M = V.MG || {}, Rd = window.V2MgRoad, days = function (n) { return Math.round(n / 144); }, steps = (Rd && Rd.STEPS) || [];
    var h = '<details class="pn-how"' + ((V.mgSeatsLeft ? V.mgSeatsLeft(w) : 1) > 0 ? ' open' : '') + '><summary>🌕 How to get a seat</summary><p class="small">A seat goes to a Mythic God. One of your Mythics becomes a God on this road:</p><ol class="small">' +
      steps.map(function (s) { return '<li><b>' + esc(s.t) + '</b>: ' + esc(s.d) + '</li>'; }).join('') + '</ol>' +
      '<p class="small">The zombie can eat a Mythic you have held ' + days(M.HOLD) + ' days or more that is not a 1 of 1 or edition, not tokenized, not listed in the shop, not in Cold Storage, not on a quest or in an open fight, and not ticked 🛡️ Safe. One unleash per wallet every ' + days(M.WALLET_GAP) + ' days. Gods sit in the order they rise; once all ' + fmt(M.SEATS) + ' seats are taken, a new God has to win one in a seat battle.</p>';
    return h + mineLine(w, ME, b) + '</details>'; }
  function mineLine(w, ME, b) { if (!ME || !window.V2Own) return ''; var P = V2Own.ownerPets(w, ME), Rd = window.V2MgRoad, gods = [], road = [], myth = [];
    for (var i = 0; i < P.length; i++) { var p = P[i]; if (!p || p.owner !== ME || p.released || p.community) continue;
      if (p.mythicGod) { gods.push(p); continue; }
      var st = null; if (Rd && (p.mgDead || (p.zombie && !p.zombie.end && p.feral))) { try { st = Rd.state(w, p, ME, b); } catch (e) { st = null; } } if (st && !st.done && st.step >= 1) { road.push({ p: p, st: st }); continue; }
      if (!p.dead && !p.zombie && V.isMythic && V.isMythic(p)) myth.push(p); }
    var a = function (p) { return '<a href="pet.html?id=' + p.id + '">' + esc(p.name || ('#' + p.id)) + ' #' + p.id + '</a>'; };
    if (gods.length) { var g = gods.filter(function (q) { return q.mythicGod.seat | 0; })[0] || gods[0]; /* a seated God first (one seat per wallet) */ return '<p class="pn-mine">Your God ' + a(g) + (g.mythicGod.seat ? ' sits in Seat ' + MGd().ROMAN[g.mythicGod.seat - 1] + '.' : (V.mgWalletSeat && V.oneSeatOn && V.oneSeatOn(b) && V.mgWalletSeat(w, ME, b)) ? ' has no seat: your wallet already holds one (one seat per wallet).' : ' has no seat yet: challenge a throne above.') + '</p>'; }
    if (road.length) { road.sort(function (x, y) { return y.st.step - x.st.step; }); var r = road[0], S = (Rd.STEPS[r.st.step] || {});
      return '<p class="pn-mine">On the road: ' + a(r.p) + ' is at step ' + (r.st.step + 1) + ' of ' + Rd.STEPS.length + (S.t ? ' (' + esc(S.t) + ')' : '') + '. Open it for the next burn.</p>'; }
    if (!myth.length) return '<p class="pn-mine">You have no Mythic yet. Keep feeding a pet: at Mythic care it is a Mythic. <a href="play.html">Play ▸</a></p>';
    myth.sort(function (x, y) { return V.petPower(y) - V.petPower(x) || x.id - y.id; });
    var best = myth[0], why = null, ready = null; for (var k = 0; k < myth.length && k < 24; k++) { var wy = null; try { wy = V.mgEdibleWhy ? V.mgEdibleWhy(w, myth[k], ME, b) : null; } catch (e) { wy = null; } if (k === 0) why = wy; if (!wy) { ready = myth[k]; break; } }
    return '<p class="pn-mine">Your best Mythic: ' + a(best) + ' (⚡ ' + fmt(V.petPower(best)) + ' power)' + (!why ? ': ready for the road (a feral zombie of yours can eat it).' : ': not yet, ' + esc(why) + '.' + (ready ? ' Ready now: ' + a(ready) + '.' : '')) + '</p>'; }
  function page(ctx) { var w = ctx.w, R = ctx.R, sa = ctx.shortAddr || function (a) { return String(a).slice(0, 8) + '…'; }, root = document.getElementById('pantheon'), G = MGd(); if (!root || !G) return; css();
    var P = V.mgPantheon(w), demo = /[?&]demo=1\b/.test(location.search) && !P.seats.length, seats = demo ? demoSeats(w, 10) : P.seats, b = (w.tip || 0) + 1, on = V.mgOn ? V.mgOn(b) : false;
    var wantCer = /[?&]ceremony=1(?:&|$)/.test(location.search), href0 = hashRef();
    /* SEAT BATTLES (Nov 26 2026): the connected wallet's Gods with no seat can challenge a seated God of another wallet (pet:throne). */
    var ME = ctx.ME, sbOn = !demo && V.seatBattleOn && V.seatBattleOn(b) && !(w.cem && w.cem._slim), holderOwner = function (s) { var hp = w.byId[s.petId]; return (hp && hp.owner) || s.owner; };
    var myFree = sbOn && ME ? (window.V2Own ? V2Own.ownerPets(w, ME) : w.pets).filter(function (p) { return p.owner === ME && p.mythicGod && !p.released && !(p.mythicGod.seat | 0); }) : [];
    /* ONE SEAT PER WALLET (Dec 10 2026): a wallet that already sits on a seat can't challenge for a second, so its seatless Gods get a note, not Challenge buttons */
    var myHeld = myFree.length && V.oneSeatOn && V.oneSeatOn(b) && V.mgWalletSeat ? (V.mgWalletSeat(w, ME, b) | 0) : 0, myNote = myHeld ? myFree : [];
    if (myHeld) myFree = [];
    var queue = ceremonyQueue(seats, readSeen(), { demo: !!demo, ceremony: wantCer, seat: href0 ? href0.n : 0 });
    var h = (demo ? '<div class="pn-demo">Example seats (?demo=1): real pets shown as they would look if seated. Nothing here is on the chain.' + (wantCer ? ' The seat ceremony (?ceremony=1) is a preview and is not saved.' : '') + '</div>' : '') +
      '<p class="pn-sub">21 seats, 21 Mythic Gods. When a Mythic eaten by its owner\'s starving zombie is raised from its violet grave and resurrected, it becomes a Mythic God and takes the next open seat, in the order they rise. Each seat has its own title and its own mix of divine effects, so no two Mythic Gods look alike.' + (on ? '' : ' <b>The Pantheon opens at block ' + ((V.mythicUnleashGate && V.mythicUnleashGate()) != null ? fmt(V.mythicUnleashGate()) : '(not set yet)') + '.</b>') + '</p>' +
      /* mg-fast-world (Nov 25 2026): a slim world without the Mythic God table has no seats to read, so the count would
       * say "0 of 21 filled" even once Gods exist. Say it is still loading instead. */
      '<p class="pn-count">' + (!demo && window.V2MgRoad && !V2MgRoad.mgReady(w) ? 'Reading the seats from the chain…' : seats.length + ' of 21 seats filled' + (seats.length >= 21 ? (sbOn ? ': every throne is taken, so a new God must win one in a seat battle' : ': the Pantheon is complete') : '')) + '</p>' + chalPanel() + '<div class="pn-grid">';
    function chalPanel() { if (myNote.length) return '<div class="pn-chal-box"><b>⚔️ Seat battles</b> · ' + (myNote.length === 1 ? 'Your God ' + esc(myNote[0].name || ('#' + myNote[0].id)) + ' has' : 'Your ' + myNote.length + ' other Gods have') + ' no seat because your wallet already sits on Seat ' + G.ROMAN[myHeld - 1] + ': one seat per wallet. Every God keeps all its powers; a seat is glory only.</div>';
      if (!myFree.length) return ''; return '<div class="pn-chal-box"><b>⚔️ Seat battles</b> · ' + (myFree.length === 1 ? 'Your God ' + esc(myFree[0].name || ('#' + myFree[0].id)) + ' has no seat.' : 'You have ' + myFree.length + ' Gods with no seat. Fight with: <select id="pnChalGod">' + myFree.map(function (p) { return '<option value="' + p.id + '">' + esc(p.name || ('#' + p.id)) + ' #' + p.id + (p.mythicGod.fallen ? ' (Fallen)' : '') + '</option>'; }).join('') + '</select>') +
      ' Tap <b>Challenge</b> on a throne. The seated God has to fight; whoever wins sits. Only the seat is at stake: no gear, no black eye, and the loser stays a God.</div>'; }
    for (var n = 1; n <= 21; n++) { var s = seats[n - 1], L = G.seatLook(n), chips = '<div class="pn-chips' + (s ? '' : ' pn-dim') + '">' + L.fx.split('').map(function (k) { return '<span class="pn-chip">' + G.NAMES[k] + '</span>'; }).join('') + '<span class="pn-chip tint">' + L.pal + ' light</span></div>';
      if (s) h += '<div class="pn-seat on" id="seat-' + n + '"><div class="pn-num">Seat ' + G.ROMAN[n - 1] + '</div><canvas width="32" height="32" data-seat="' + n + '" role="img" aria-label="Seat ' + G.ROMAN[n - 1] + ' Mythic God"></canvas><div class="pn-title">' + esc(G.seatTitle(n)) + '</div>' +
        '<div class="pn-who"><a href="pet.html?id=' + s.petId + '">' + esc(s.name || ('#' + s.petId)) + '</a> · ' + esc(spName(s)) + ' · #' + s.petId + '</div><div class="pn-meta">' + (s.won ? '⚔️ won the seat at block ' + fmt(s.won) : 'seated at block ' + fmt(s.block)) + ' · <a href="#book-' + n + '">Odyssey, Book ' + G.ROMAN[n - 1] + '</a></div>' +
        '<div class="pn-meta" title="' + esc(holderOwner(s)) + '">keeper ' + esc(sa(holderOwner(s))) + (ME && holderOwner(s) === ME ? ' (you)' : '') + '</div>' + chips +
        (myFree.length && holderOwner(s) !== ME ? '<button type="button" class="pn-x pn-chal" data-chal="' + n + '">⚔️ Challenge</button>' : '') + '</div>';
      else h += '<div class="pn-seat" id="seat-' + n + '"><div class="pn-num">Seat ' + G.ROMAN[n - 1] + '</div><div class="pn-plinth">' + G.ROMAN[n - 1] + '</div><div class="pn-title">' + esc(G.seatTitle(n)) + '</div><div class="pn-who">awaiting its god</div>' + chips + '</div>'; }
    var ready = demo || !(w.cem && w.cem._slim), battles = demo ? demoBattles(seats) : battlesOf(w), laments = ready ? dusted(w) : [];
    var SONGS = {}, ORDER = [];
    function addSong(key, o) { SONGS[key] = o; ORDER.push(key); }
    addSong('prologue', { title: 'Prologue: ' + (seats.length ? 'The Thrones' : 'The Empty Thrones'), kind: 'prologue', lines: function () { return prologue(w, seats, ready); } });
    seats.forEach(function (s) { addSong('book-' + s.n, { title: 'Book ' + G.ROMAN[s.n - 1] + ': The ' + G.seatTitle(s.n), kind: 'rise', seat: s, lines: function () { return verse(s, w); } }); });
    battles.forEach(function (B, i) { var k = B.n || (i + 1);
      addSong('fall-' + k, { title: 'The Fall of ' + pname(w, B.loser) + ' (Seat ' + G.ROMAN[B.seat - 1] + ')', kind: 'fall', lines: function () { return fallSong(B, w); } });
      addSong('usurp-' + k, { title: 'The Usurper: ' + pname(w, B.winner) + ', ' + G.seatTitle(B.seat), kind: 'usurp', lines: function () { return usurpSong(B, w); } }); });
    laments.forEach(function (m) { addSong('lament-' + m.mythic, { title: 'The Lament of ' + pname(w, m.mythic), kind: 'lament', lines: function () { return lament(m, w); } }); });
    function li(key, label) { return '<li id="song-' + key + '"><a data-song="' + key + '">' + label + '</a></li>'; }
    h += '</div>' + (demo ? '' : howTo(w, ME, b)) + '<h2 id="odyssey" class="meme sec">📜 The Pantheon Odyssey</h2><p class="pn-sub">Sung by Homer Pepe, community pet #5, on his golden lyre. A new book for every Mythic God that takes a seat, a song for every God that falls from one and for the God who takes its place, and a lament for every Mythic that turned to dust at the gate. Tap a song and Homer sings it.</p>' +
      '<div class="pn-ody"><div class="pn-bard"><canvas width="120" height="68" id="pnBard" class="pn-stage" role="img" aria-label="Homer Pepe on his stage with a golden lyre"></canvas><div class="pn-bard-cap">Homer Pepe, the bard ' + (window.V2Sfx && V2Sfx.toggle ? V2Sfx.toggle('pn-snd') : '') + '</div></div><div class="pn-scroll" id="pnScroll"></div></div>' +
      '<div class="pn-songs"><div><h3>📖 Books of the seats</h3><ol class="pn-books">' + li('prologue', '<b>Prologue</b>: ' + esc(SONGS.prologue.title.replace(/^Prologue: /, ''))) +
      (seats.length ? seats.map(function (s) { return '<li id="book-' + s.n + '"><a data-song="book-' + s.n + '"><b>Book ' + G.ROMAN[s.n - 1] + '</b>: ' + esc(G.seatTitle(s.n)) + '</a> · ' + esc(s.name || ('#' + s.petId)) + '</li>'; }).join('') : '<li class="pn-none">No book yet: the first Mythic God has not taken its seat.</li>') + '</ol></div>' +
      '<div><h3>⚔️ Songs of the seat battles</h3><ol class="pn-books">' + (battles.length ? battles.map(function (B, i) { var k = B.n || (i + 1); return li('fall-' + k, '💔 ' + esc(SONGS['fall-' + k].title)) + li('usurp-' + k, '👑 ' + esc(SONGS['usurp-' + k].title)); }).join('') : '<li class="pn-none">When all 21 thrones are full, a new God can fight a seated God for its throne. Homer will sing of the God that falls and the God that takes its place.</li>') + '</ol></div>' +
      '<div><h3>🕯️ Laments</h3><ol class="pn-books">' + (laments.length ? laments.map(function (m) { return li('lament-' + m.mythic, esc(SONGS['lament-' + m.mythic].title)); }).join('') : '<li class="pn-none">' + (ready ? 'No Mythic has turned to dust at the gate.' : 'Reading the graves from the chain…') + '</li>') + '</ol></div></div>';
    root.innerHTML = h;
    /* the Gods' pictures: the thrones at the top (living-scenes) and each seat card. Dec 7 2026 (Jake: "cant see any pet art in pantheon"): a fast
     * world holds only the viewer's own pets, so other wallets' Gods were missing and every seat and throne drew empty. Load the missing Gods
     * (V2Split.ensurePet + dress, like the Motel and the war), then draw again. */
    function drawGods(w) {
      try { if (window.V2PantheonScene) V2PantheonScene.set({ w: w, seats: seats.map(function (s) { return { n: s.n, petId: s.petId, name: s.name, pet: godPet(s, w) }; }) }); } catch (e) { }
      root.querySelectorAll('canvas[data-seat]').forEach(function (c) { var s = seats[+c.dataset.seat - 1], p = s && godPet(s, w); if (!p) return; try { var fr = R.petFrames(p, w); R.animate(c, fr); } catch (e) { if (window.console) console.warn('pantheon seat', e); } }); }
    drawGods(w);
    var godsAway = seats.map(function (s) { return s.petId; }).filter(function (id) { var p = w.byId[id]; return !(p && p.art); }), SP = window.V2Split;
    if (godsAway.length && SP && SP.ensurePet) Promise.all(godsAway.map(function (id) { return SP.ensurePet(id).catch(function () { return null; }); }))
      .then(function () { return SP.dress ? SP.dress(godsAway) : 0; }).then(function () { var w2 = (ctx.M && ctx.M.world && ctx.M.world()) || w; if (root.isConnected) drawGods(w2); }, function () { });
    var rev = 0, locked = false, cur = null, stage = null;
    try { stage = window.V2HomerStage ? V2HomerStage.mount(document.getElementById('pnBard')) : null; } catch (e) { stage = null; }
    if (!stage) { var bc = document.getElementById('pnBard'); try { if (window.HomerSprite) { bc.width = 32; bc.height = 32; R.animate(bc, HomerSprite.frames(4, [27, 31, 46])); } } catch (e) {} }
    function mark2(key) { root.querySelectorAll('[data-song]').forEach(function (a) { a.classList.toggle('on', a.dataset.song === key); }); }
    function scrollHtml(S, lines, cls) { return '<h3>' + esc(S.title) + '</h3><ol id="pnLines">' + lines.map(function (l) { return '<li' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(l) + '</li>'; }).join('') + '</ol>'; }
    /** show(key): the song at once, with a button that asks Homer to sing it */
    function show(key) { var S = SONGS[key], box = document.getElementById('pnScroll'); if (!S || !box) return; rev++; cur = key; if (stage) { stage.sing(false); stage.mood(S.kind); }
      box.className = 'pn-scroll pn-k-' + S.kind; box.innerHTML = scrollHtml(S, S.lines()) + '<p class="pn-coda">' + esc(coda(key)) + '</p><p><button type="button" class="pn-x pn-sing-btn" id="pnSingBtn">🎵 Homer, sing it</button></p>';
      var sb = document.getElementById('pnSingBtn'); if (sb) sb.addEventListener('click', function () { singSong(key); }); mark2(key); }
    function book(n) { if (SONGS['book-' + n]) show('book-' + n); }
    /** singSong(key, done): the scroll unrolls and Homer sings the song line by line, one lyre pluck per line, then his aside */
    function singSong(key, done) { var S = SONGS[key], box = document.getElementById('pnScroll'); if (!S || !box) { if (done) done(); return; }
      var lines = S.lines(), my = ++rev, bard = document.querySelector('.pn-bard'); cur = key; if (bard) bard.classList.add('pn-sing'); if (stage) { stage.mood(S.kind); stage.sing(true); }
      box.className = 'pn-scroll pn-k-' + S.kind + (reduced() ? '' : ' pn-unroll'); box.innerHTML = scrollHtml(S, lines, 'pn-line') + '<p class="pn-coda pn-line">' + esc(coda(key)) + '</p>' +
        (reduced() ? '' : '<p><button type="button" class="pn-x pn-verse-skip" id="pnVerseSkip">Show the whole song</button></p>'); mark2(key);
      var lis = box.querySelectorAll('.pn-line'), i = 0, timer = null, stopped = false;
      function end() { if (bard) bard.classList.remove('pn-sing'); if (stage && rev === my) stage.sing(false); }
      function later() { setTimeout(function () { end(); if (rev === my && done) done(); }, reduced() ? 0 : 700); }
      function showAll() { if (stopped) return; if (rev !== my) { locked = false; return; } stopped = true; clearTimeout(timer);
        for (var k = 0; k < lis.length; k++) lis[k].classList.add('on'); var b = document.getElementById('pnVerseSkip'); if (b) b.remove(); later(); }
      var skip = document.getElementById('pnVerseSkip'); if (skip) skip.addEventListener('click', showAll);
      if (reduced()) { showAll(); return; }
      (function step() { if (stopped) return; if (rev !== my) { locked = false; end(); return; } if (i >= lis.length) { showAll(); return; } lis[i].classList.add('on'); if (stage && i < lines.length) stage.pluck(i); i++; timer = setTimeout(step, i === 1 ? 900 : SING_MS); })(); }
    function goHash(ref) { if (!ref) return; if (ref.kind === 'book') { if (seats[ref.n - 1]) book(ref.n); var od = document.getElementById('odyssey'); if (od) od.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); return; }
      var el = document.getElementById('seat-' + ref.n); if (!el) return; el.classList.add('pn-focus'); try { el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } catch (e) {}
      el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); }
    root.querySelectorAll('[data-song]').forEach(function (a) { a.setAttribute('href', '#odyssey'); a.addEventListener('click', function (e) { e.preventDefault(); if (locked) return; singSong(a.dataset.song); var od = document.getElementById('odyssey'); if (od) od.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); }); });
    var queued = {}; queue.forEach(function (s) { queued[s.n] = 1; });
    if (href0 && href0.kind === 'book' && seats[href0.n - 1] && !queued[href0.n]) book(href0.n);
    else if (!seats.length) show('prologue');
    else if (!queued[seats[seats.length - 1].n]) book(seats.length);
    else { var box0 = document.getElementById('pnScroll'); if (box0) box0.innerHTML = '<h3 class="pn-hold">The next book</h3><p class="pn-hold">Homer Pepe is about to sing a new book of the Pantheon Odyssey.</p>'; }
    root.querySelectorAll('[data-chal]').forEach(function (bt) { bt.addEventListener('click', function () { var sel = document.getElementById('pnChalGod'), gid = sel ? +sel.value : myFree[0].id; chalDialog(gid, +bt.dataset.chal); }); });
    function chalDialog(gid, n) { var Gp = w.byId[gid], S = seats[n - 1], Hp = S && w.byId[S.petId]; if (!Gp || !S) return; var plan = V.mgThronePlan(w, gid, n, b), why = null, odds = null;
      try { why = V.sendBlock(w, { tag: plan.tag, amount: plan.amount }, w.tip, { me: ME }); } catch (e) { why = 'could not check this burn: ' + (e && e.message || e); }
      try { odds = V.mgThroneOdds(w, gid, n, b, 60); } catch (e) { odds = null; }
      var pct = odds ? Math.round(odds.chance * 100) : null, nm = function (p, id) { return esc((p && p.name) || ('#' + id)); }, old = document.getElementById('pnChalDlg'); if (old) old.remove();
      var d = document.createElement('div'); d.id = 'pnChalDlg'; d.className = 'pn-dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
      d.innerHTML = '<div class="pn-dlg-in"><h3>⚔️ Seat battle for Seat ' + G.ROMAN[n - 1] + ': ' + esc(G.seatTitle(n)) + '</h3>' +
        '<div class="pn-vs"><div><canvas width="32" height="32" id="pnVsA"></canvas><br><b>' + nm(Gp, gid) + '</b><br><span class="pn-meta">your God</span></div><div class="pn-vs-x">VS</div><div><canvas width="32" height="32" id="pnVsB"></canvas><br><b>' + nm(Hp, S.petId) + '</b><br><span class="pn-meta">holds the seat</span></div></div>' +
        (pct != null ? '<p>Practice fights: yours won <b>' + odds.wins + ' of ' + odds.of + '</b> (about ' + pct + '%). The real fight uses the hash of the block your burn lands in, so nobody knows the result before it happens.</p>' : '') +
        '<p>Win: ' + nm(Gp, gid) + ' takes Seat ' + G.ROMAN[n - 1] + ' and Homer sings of it. Lose: ' + nm(Gp, gid) + ' stays a God with no seat and can try another day. Either way the ' + fmt(plan.amount) + ' XCPETS are burned. No gear moves, no black eye.</p>' +
        (why ? '<p class="pn-why">Can\'t send this: ' + esc(why) + '</p>' : '') +
        '<p class="pn-dlg-btns"><button type="button" class="pn-x pn-no">Cancel</button> <button type="button" class="pn-x pn-yes"' + (why ? ' disabled' : '') + '>⚔️ Challenge · ' + fmt(plan.amount) + ' XCPETS</button></p></div>';
      document.body.appendChild(d); if (window.WalletLook) WalletLook.on(d.firstChild, { place: 'pantheon' });
      try { R.animate(document.getElementById('pnVsA'), R.petFrames(Gp, w)); if (Hp) R.animate(document.getElementById('pnVsB'), R.petFrames(Hp, w)); } catch (e) { }
      d.querySelector('.pn-no').onclick = function () { d.remove(); }; d.addEventListener('click', function (e) { if (e.target === d) d.remove(); });
      var yes = d.querySelector('.pn-yes'); yes.onclick = function () { if (yes.disabled || !window.V2Wallet) return; yes.disabled = true; yes.textContent = 'Opening your wallet…';
        V2Wallet.send({ tag: plan.tag, amount: plan.amount, petId: gid, label: 'seat battle for Seat ' + G.ROMAN[n - 1] }, ME).then(function () { d.querySelector('.pn-dlg-in').innerHTML = '<h3>⚔️ Challenge sent!</h3><p>The battle is fought in the block your burn lands in. Check back here in a few minutes: the seat shows the winner, and if your God wins, Homer sings The Usurper.</p><p class="pn-dlg-btns"><button type="button" class="pn-x pn-no">OK</button></p>'; d.querySelector('.pn-no').onclick = function () { d.remove(); }; },
          function (e) { yes.disabled = false; yes.textContent = '⚔️ Challenge · ' + fmt(plan.amount) + ' XCPETS'; var p0 = document.createElement('p'); p0.className = 'pn-why'; p0.textContent = 'Not sent: ' + ((e && e.message) || e); yes.parentNode.parentNode.insertBefore(p0, yes.parentNode); }); };
      try { yes.focus(); } catch (e) { } }
    window.addEventListener('hashchange', function () { if (!locked) goHash(hashRef()); });
    if (!queue.length) { setTimeout(function () { if (!locked) goHash(hashRef()); }, 120); return; }
    if (root.getAttribute('data-pn-arm') === '1') return; root.setAttribute('data-pn-arm', '1');
    function say(t) { var live = document.getElementById('pnLive'); if (!live) { live = document.createElement('div'); live.id = 'pnLive'; live.className = 'pn-live'; live.setAttribute('aria-live', 'polite'); root.appendChild(live); } live.textContent = t; }
    function mark(seat) { if (!seat || seat.demo) return; var o = readSeen(); o[String(seat.n)] = String(seat.tx || ''); writeSeen(o); }
    function asset(file) { var s = document.querySelector('script[src*="js/v2-pantheon.js"],script[src*="js/v2-rules.js"]'), m = s && /[?&]v=([0-9a-z]+)/.exec(s.src); return 'js/' + file + (m ? '?v=' + m[1] : ''); }
    function loadOne(file) { return new Promise(function (res) { if (document.querySelector('script[src*="js/' + file + '"]')) { res(); return; } var t = document.createElement('script'); t.src = asset(file); t.async = false; t.onload = t.onerror = function () { res(); }; document.body.appendChild(t); }); }
    function animReady() { return !!(window.V2CemAnim && window.V2CemAnim.play && window.V2CemAnim.KINDS && window.V2CemAnim.KINDS.indexOf('mgrise-win') >= 0); }
    function loadAnims() { if (animReady()) return Promise.resolve(true); return loadOne('v2-zombie-look.js').then(function () { return loadOne('v2-cem-anim.js'); }).then(function () { return loadOne('v2-mg-anim.js'); }).then(animReady); }
    function whenAnims() { return new Promise(function (res) { var done = false; function go(ok) { if (done) return; done = true; res(!!ok); } loadAnims().then(go, function () { go(false); }); setTimeout(function () { go(animReady()); }, 4000); }); }
    /* the existing mgrise-win overlay, plus a real Skip/Close control and an 8s cap so the page can never stay covered */
    function playRise(ev, done) { var finished = false, handle, cap;
      function finish() { if (finished) return; finished = true; clearTimeout(cap); try { done(); } catch (e) {} }
      if (!animReady()) { finish(); return; }
      cap = setTimeout(function () { try { if (handle && handle.end) handle.end(); } catch (e1) {} var ov = document.querySelector('.ca-ov'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); finish(); }, CAP_MS);
      try { handle = window.V2CemAnim.play(ev, { w: w, noClip: true, done: finish }); } catch (e2) { finish(); return; }
      var ov = document.querySelector('.ca-ov'); if (!ov) return; var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pn-x';
      var word = reduced() ? 'Close' : 'Skip'; btn.textContent = word; btn.setAttribute('aria-label', word + ' the seat ceremony');
      btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); try { if (handle && handle.end) handle.end(); } catch (e3) {} finish(); });
      ov.appendChild(btn); try { btn.focus({ preventScroll: true }); } catch (e4) { try { btn.focus(); } catch (e5) {} } }
    function reveal(seat, done) { if (!seat || !SONGS['book-' + seat.n]) { if (done) done(); return; }
      var od = document.getElementById('odyssey'); if (od) od.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); singSong('book-' + seat.n, done); }
    function glowAndVerse(seat, done) { var el = document.getElementById('seat-' + seat.n);
      if (el) { el.classList.add('pn-new'); el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); }
      say((seat.name || ('#' + seat.petId)) + ' took Seat ' + G.ROMAN[seat.n - 1] + ' of XXI. Homer Pepe is singing the new book.');
      setTimeout(function () { reveal(seat, done); }, reduced() ? 0 : 900); }
    /* Dec 3 2026 (fresh-eyes run: the page opened halfway down, at Seat XVIII): the ceremony scrolls to the seat and then to Homer's book far
     * below, and left the player there. When it ends, the page goes back to where the player was, unless a #seat-N / #book-N link asked for a place. */
    var y0 = window.scrollY || 0;
    function run(list, animOk) { var i = 0; function next() { if (i >= list.length) { locked = false; var h2 = hashRef(), last = list[list.length - 1]; if (h2 && (!last || h2.n !== last.n)) goHash(h2); else if (!h2 && list.length) { try { window.scrollTo({ top: y0, behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, y0); } } return; }
      var seat = list[i++]; mark(seat); var ev = { kind: 'mgrise-win', id: seat.petId, seat: seat.n, roll: seat.roll != null ? seat.roll : 1873, need: seat.need != null ? seat.need : 2500, block: seat.block, tx: seat.tx };
      function after() { glowAndVerse(seat, next); } if (animOk) playRise(ev, after); else after(); } next(); }
    function arm() { if (document.prerendering) { document.addEventListener('prerenderingchange', arm, { once: true }); return; } locked = true; whenAnims().then(function (ok) { run(queue, ok); }); }
    arm(); }
  window.V2Pantheon = { page: page, verse: verse, T: T, prologue: prologue, lament: lament, fallSong: fallSong, usurpSong: usurpSong, coda: coda, dusted: dusted, LAMENT: LAMENT, FALL: FALL, USURP: USURP, CODA: CODA, seenKey: SEEN_KEY, freshSeats: freshSeats, ceremonyQueue: ceremonyQueue, CAP_MS: CAP_MS };
})();
