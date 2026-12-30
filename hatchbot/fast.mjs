/* HatchBot fast lane (Dec 3 2026 audit; Jake: "I like all the suggestions"). The biggest moments are posted by the GitHub announcer
 * (hatchbot/announce.js), which waits for a free GitHub machine: on Dec 3 2026 it waited 63 minutes, so a new God or a raid kill could
 * reach the group an hour late. The Cloudflare bot now watches the published world for those moments too, and posts one itself when the
 * announcer has not claimed it within FAST_WAIT_MIN minutes. One post per moment, never two: both sides claim the moment's key first
 * (the Worker's POST /claim, one KV key 'hb:fast'), and the key is the announcer's own key, so whichever side claims first posts.
 * Moments: a God takes a Pantheon seat, a God rises with no seat, a seat battle, a community pet goes into Cold Storage, a raid boss dies.
 * No new-Mythic posts (Jake Dec 2 2026). No wallet addresses. Pure functions, no fetches: the Worker (auto.js) and the test share them. */

/* the announcer's keys for these moments (announce.js collect + tools/hatchbot-pantheon.js events). announce.js keeps the same list. */
export const FAST_KEY = /^(pantheon-|mgrise0-|throne-|raid-kill-|homercold-|rabbitcold-|groypcold-)/;
export const FAST_WAIT_MIN = 15;   /* the announcer normally posts 10-25 min after a block; give it this long after the Worker first sees it */
export const FAST_STALE = 36;      /* blocks: older moments are history, never "news" (same as auto-config stale_blocks) */
const ROMAN = "I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI".split(" ");
const rn = (n) => ROMAN[n - 1] || String(n);
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString("en-US");
const ADDR = /\b(bc1|tb1)[a-z0-9]{6,}|\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/i;
const clean = (s, fb) => { s = String(s == null ? "" : s); return ADDR.test(s) ? fb : s; };
const COLD = { homercold: { name: "Homer Pepe", emoji: "\u{1F369}", eggs: "Homer Pepe" }, rabbitcold: { name: "The White Rabbit", emoji: "\u{1F407}⌚", eggs: "White Rabbit" }, groypcold: { name: "Groyper", emoji: "\u{1F438}", eggs: "Groyper" } };

/** label(pet, id): "Name #id the Species" from a compact pet (auto.js petOf) or a log line's own name. */
function label(p, id, fbName, fbSpecies) {
  const nm = clean(p && p.name || fbName, "Pet") || "Pet", sp = p && p.label || fbSpecies || "";
  return nm + " #" + id + (sp ? " the " + clean(sp, "pet") : "");
}

/** events(d): every fast-lane moment in the published world.
 *  d = { summary (view/summary.json), log (view/p/99903.json .log), pet(id) -> compact pet or null, names: hatchbot/fast-names.json } */
export function events(d) {
  const out = [], S = d.summary || {}, st = S.state || {}, M = (st.cem && st.cem.mg) || {}, pet = d.pet || (() => null), N = d.names || {};
  const seatTitle = (n) => (N.seats || [])[n - 1] || "a Pantheon seat", boss = (id) => (N.bosses || {})[id] || "The raid boss";
  const url = (n) => "xcpets.fun/pantheon.html#seat-" + n;
  const seats = (M.seats || []).filter((s) => s && s.n), filled = seats.length;
  /* a God took an empty seat (key = tools/hatchbot-pantheon.js events) */
  seats.filter((s) => !s.won).forEach((s) => {
    const left = 21 - Math.max(s.n, filled), first = s.n === 1;
    out.push({ key: "pantheon-" + s.n + "-" + (s.tx || ""), block: s.late || s.block || 0, /* the block it SAT (a late seat keeps its rise block in s.block) */ petId: s.petId,
      text: (s.late ? "\u{1F315}\u{1F451} A GOD TAKES ITS THRONE!! \u{1F451}\u{1F315}\n" + label(pet(s.petId), s.petId, s.name) + " rose as a Mythic God but waited with no seat. The old one-seat-per-player rule is GONE, and it now sits on SEAT " + rn(s.n) + " of XXI: " + seatTitle(s.n) + ". \u{1F451}\n"
        : (first ? "\u{1F315}⚡ THE FIRST GOD HAS RISEN!! ⚡\u{1F315}\n" : "\u{1F315}⚡ A NEW GOD HAS RISEN!! ⚡\u{1F315}\n") + label(pet(s.petId), s.petId, s.name) +
        " was eaten by a zombie, clawed out of a Mythic grave and won the roll at the Pantheon door. It now sits on SEAT " + rn(s.n) + " of XXI: " + seatTitle(s.n) + ". \u{1F451}\n") +
        (left > 0 ? left + " throne" + (left === 1 ? "" : "s") + " left. Who is next? \u{1F440}" : "EVERY THRONE IS FULL. From now on a God must FIGHT for a seat. ⚔️") + "\n" + url(s.n) });
  });
  /* seat battles */
  (M.battles || []).forEach((B) => {
    if (!B || !B.seat) return; const n = B.seat, T = seatTitle(n), took = B.winner === B.challenger, W = label(pet(B.winner), B.winner), L = label(pet(B.loser), B.loser);
    out.push({ key: "throne-" + (B.n || 0) + "-" + (B.tx || B.block), block: B.block, petId: B.winner,
      text: B.walkover ? "\u{1F451} FREE THRONE! " + W + " walked into the Pantheon and sat on SEAT " + rn(n) + " (" + T + "): its old God had left the game. No fight needed. \u{1F60E}\n" + url(n)
        : took ? "⚔️\u{1F451} SEAT BATTLE!! THE THRONE HAS FALLEN!! \u{1F451}⚔️\n" + W + " stormed the Pantheon and knocked " + L + " off SEAT " + rn(n) + "! \u{1F4A5}\nAll hail the new " + T + ". \u{1F494}\n" + url(n)
        : "\u{1F6E1}️ THE THRONE HOLDS!! \u{1F6E1}️\n" + L + " challenged SEAT " + rn(n) + "... and " + W + " sent it tumbling back down. Gods do not get pushed. \u{1F4AA}\n" + url(n) });
  });
  /* log lines: a God with no seat, and Cold Storage (keys = announce.js collect / tools/hatchbot-pantheon.js) */
  (d.log || []).forEach((x) => {
    if (!x) return; const m = String(x.msg || "");
    if (x.kind === "mgrise" && x.seat === 0 && x.petId != null) {
      /* Dec 10 2026: seat 0 is also "its wallet already holds a seat" (one seat per wallet), not only "all 21 taken" (tools/hatchbot-pantheon.js noSeatWhy) */
      const hm = /already holds Seat (\d+)/.exec(m), g = (M.gods || {})[x.petId], held = (g && g.oneSeat) || (hm ? +hm[1] : 0), full = !held && (filled >= 21 || /all \d+ are taken/.test(m)), lb = label(pet(x.petId), x.petId, x.name);
      out.push({ key: "mgrise0-" + (x.tx || x.block) + "-" + x.petId, block: x.block, petId: x.petId,
        text: held ? "\u{1F315}⚡ A GOD HAS RISEN... BUT ITS OWNER ALREADY HAS A THRONE! ⚡\u{1F315}\n" + lb + " clawed out of a Mythic grave as a Mythic God. Its owner already sits on SEAT " + rn(held) + ", and the Pantheon gives one seat per player, so this one walks the clouds with no throne. Every God power, no chair. \u{1F5FF}\n" + filled + " of 21 seats filled. " + (21 - filled) + " still open for a NEW player. \u{1F440}\nxcpets.fun/pantheon.html"
          : full ? "\u{1F315}⚡ A GOD HAS RISEN... AND EVERY THRONE IS TAKEN! ⚡\u{1F315}\n" + lb + " clawed out of a Mythic grave as a Mythic God, but all 21 seats are full. Now it can challenge any seated God to a SEAT BATTLE. Somebody up there is sweating. \u{1F630}⚔️\nxcpets.fun/pantheon.html"
          : "\u{1F315}⚡ A GOD HAS RISEN WITH NO THRONE! ⚡\u{1F315}\n" + lb + " clawed out of a Mythic grave as a Mythic God, with no seat. " + filled + " of 21 seats filled.\nxcpets.fun/pantheon.html" });
    }
    else if (COLD[x.kind]) {
      const P = COLD[x.kind], id = (m.match(/#(\d+)/) || [])[1], tot = (m.match(/\((\d+) burned\)/) || [])[1];
      out.push({ key: x.kind + "-" + (x.tx || "") + "-" + x.block + "-" + (id || ""), block: x.block,
        text: "\u{1F9CA} MYTHIC. " + P.name + " just hit Mythic" + (tot ? " with " + fmt(tot) + " XCPETS burned by the community" : "") + " and went into COLD STORAGE. " + P.emoji + "\nWe raised a legend together. Other games could never. \u{1F4AA}\n\u{1F95A} " + P.eggs + " eggs now hatch (1 in 777) and can breed.\n✂️ Burn costs halve 6 blocks from now.\nxcpets.fun" });
    }
  });
  /* raid kills (key = announce.js collect) */
  (S.raids || []).forEach((R) => {
    if (!R || R.killBlock == null) return; const kx = R.boss === "krampus", who = R.killPet != null ? label(pet(R.killPet), R.killPet) : "a community burn";
    out.push({ key: "raid-kill-" + R.n, block: R.killBlock,
      text: (kx ? "\u{1F385}\u{1F4A5} KRAMPUS IS DEFEATED. The killing blow came from " + who + ". Every hitter gets a SANTA HAT, the top 10 get a LUMP OF COAL (Naughty List set). Merry Kekmas, swamp. \u{1F384} Loot lands in 6 blocks."
        : "\u{1F4A5}\u{1F4A5} " + boss(R.boss).toUpperCase() + " IS DEFEATED. The killing blow came from " + who + ". It never stood a chance. \u{1F5FF}\u{1F3C6} Rewards count in 6 blocks.") + "\nxcpets.fun/raid.html" });
  });
  return out.filter((e) => FAST_KEY.test(e.key) && !ADDR.test(e.text));
}

/** step(fs, evs, tip, nowMs): the fast lane's memory (fs = st.fast). The first look records every moment already in the world and posts
 *  nothing. A new moment waits FAST_WAIT_MIN after it was first seen; returns the moments now due (the caller claims, then posts). */
export function step(fs, evs, tip, nowMs, waitMin) {
  const first = !fs.seen; fs.seen = fs.seen || {}; const due = [], wait = (waitMin == null ? FAST_WAIT_MIN : waitMin) * 60e3;
  for (const e of evs) {
    if (fs.seen[e.key] != null) { if (fs.seen[e.key] > 0 && nowMs - fs.seen[e.key] >= wait) due.push(e); continue; }
    fs.seen[e.key] = first || !(tip - (e.block || 0) <= FAST_STALE) ? 0 : nowMs; /* 0 = done (old, posted, or claimed by the announcer) */
    if (fs.seen[e.key] > 0 && wait <= 0) due.push(e);
  }
  /* forget done keys that left the world's window (the log keeps 432 blocks; seats and raids stay, so they stay done) */
  const live = new Set(evs.map((e) => e.key)); for (const k of Object.keys(fs.seen)) if (!live.has(k) && fs.seen[k] === 0) delete fs.seen[k];
  fs.tip = tip;
  return { first, due };
}
export function done(fs, key) { if (fs.seen) fs.seen[key] = 0; }
/** lateLine: same words as the announcer's (a moment posted 3+ blocks after it happened says so) */
export function lateLine(at, tip) { const b = tip - (+at || tip); return b >= 3 ? "\n⏱️ Went down at block " + fmt(at) + ", " + fmt(b) + " blocks ago." : ""; }

/** claims: one KV value { key: { by: 'gh' | 'cf', at } }. claim(all, keys, by, nowMs) -> keys someone ELSE already has; the rest become `by`'s.
 *  Kept 30 days. */
export function claim(all, keys, by, nowMs) {
  const taken = [];
  for (const k of keys) { const c = all[k]; if (c && c.by !== by) taken.push(k); else if (!c) all[k] = { by, at: nowMs }; }
  for (const k of Object.keys(all)) if (nowMs - (all[k].at || 0) > 30 * 864e5) delete all[k];
  return taken;
}

/** statusLines(s): what /status says about the game itself (Dec 3 2026: Jake chose no new commands, so the raid, the community pet and
 *  what is coming next live here). s = { tip, cm: { name, stageName, pct, next, nextName }, raids (summary.raids), bosses, soon: [{ block, text }] }.
 *  Every line comes from live numbers; a part that is missing is left out, never guessed. */
export function statusLines(s) {
  s = s || {}; const L = [], tip = +s.tip || 0, bosses = s.bosses || {};
  const R = (s.raids || []).filter((r) => r && r.killBlock == null && !r.settled && r.result !== "escaped" && tip >= r.open && tip <= r.end).pop();
  if (R) { const pct = R.hp ? Math.max(1, Math.ceil(R.left / R.hp * 100)) : null; L.push("⚔️ Raid: " + (bosses[R.boss] || "The raid boss") + " has " + (pct != null ? pct + "% HP left (" + fmt(R.left) + ")" : fmt(R.left) + " HP left") + ", " + fmt(R.end - tip + 1) + " blocks to put it down. xcpets.fun/raid.html"); }
  else if (tip) L.push("⚔️ Raid: no boss right now. The next one shows up within a few days. \u{1F440}");
  const c = s.cm; if (c && c.name) L.push("\u{1F451} " + c.name + " (community pet) is " + (/^[AEIOU]/.test(c.stageName || "") ? "an " : "a ") + (c.stageName || "?") + (c.next != null && c.nextName ? ", " + fmt(c.next) + " XCPETS of snacks to " + c.nextName + (c.nextName === "Mythic" ? "" : " (" + Math.floor(c.pct || 0) + "% there)") : "") + ".");
  const nx = (s.soon || []).filter((g) => g && g.block > tip).sort((a, b) => a.block - b.block)[0];
  if (nx) L.push("⏭️ Next: " + nx.text + " in " + fmt(nx.block - tip) + " blocks (" + etaShort(nx.block - tip) + ").");
  return L;
}
function etaShort(blocks) { const m = blocks * 10; if (m < 90) return "about " + Math.max(10, Math.round(m / 10) * 10) + " min"; const h = m / 60; return h < 36 ? "about " + Math.round(h) + " hours" : "about " + Math.round(h / 24) + " days"; }
