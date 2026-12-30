/* HatchBot (Cloudflare Worker). Telegram calls POST /tg for every message the bot can see.
 * Commands: /pet, /burns, /whosthat, /breed, /battle, /meme, /chainday, /season, /bug, /help (and /chatid). /rate only when auto-config.json commands.rate is true (default off).
 * The old HatchBot commands were ported by Grok Bot on Nov 22 2026 and brought into the repo (owner: "yes on commands").
 * Also POST /e: page error reports from every xcpets.fun page (see pageError). POST /selftest: dry run of a command (secret key).
 * Bindings (set by .github/workflows/hatchbot-worker.yml): TELEGRAM_BOT_TOKEN, HB_TEST_KEY (secrets), BUGS (KV), DB (D1, hatchbot/schema.sql),
 * a cron every 2 minutes to reveal /whosthat rounds (D1 if the token may create it, otherwise KV). Read-only toward the game: it never signs, burns or touches wallets. */
import MEMES from './memes.json';
import TOKENS from './tokens.json';
import AUTO from './auto-config.json'; /* automatic posts: every switch defaults to off */
import FAST_NAMES from './fast-names.json'; /* raid boss names + Pantheon seat titles for the fast lane (tools/hatchbot-fast-test.js --write) */
import MEME_MOODS from './meme-moods.json'; /* Jake's memes by mood for the Swamp Report, daily recap and Keeper of the Week (Dec 4 2026) */
import { autoTick, claimKeys, preview as autoPreview } from './auto.js';
import { statusLines } from './fast.mjs';
import * as GameDay from './game-day.js'; /* the game's own day (pause-aware), Nov 29 2026 */
import { serverWatch, statusText, toggleAlerts, recipients as alertChats, storeOf, realHeight } from './serverwatch.js'; /* game server watch + /status, /alerts (Nov 24 2026) */
import * as PageAlert from './page-alert.js'; /* one Telegram alert when many players hit the same page error or freeze (Dec 3 2026) */
import { burnWatch } from './burnwatch.js'; /* stuck player burns + burns stopped confirming (Dec 3 2026) */
import { handle as askHandle } from './ask.js'; /* answers player questions from the Guide + live lookups, free (Dec 4 2026) */
import { atTip } from './cp-text.js'; /* halvings recounted at the newest block (Dec 7 2026) */
import { gameStats } from './game-stats.js'; /* live counts for count questions (Dec 5 2026) */
import PACK_PETS from './stickers/pets.json'; /* XCPETS sticker + custom emoji packs (Nov 24 2026, hatchbot/stickers) */
const TOKEN_IDS = TOKENS.map(m => m.id); /* every pet with a 512x512 picture (hatchbot/build-memes.js) */

var SITE = "https://xcpets.fun";
var HELP = "\u{1F5FF} HatchBot. Here's what I do:\n/pet \xB7 a random pet (/pet 123, /pet <name>, /pet <species>)\n/burns \xB7 XCPETS burned all time and today, and how many burners\n/whosthat \xB7 guess the pet from its silhouette (reply to the photo)\n/breed \xB7 a real breed from the chain (/breed <pet>)\n/battle \xB7 a real arena battle (/battle <pet>)\n/meme \xB7 a random XCPETS meme\n/chainday \xB7 the current 144-block game day and blocks left\n/season \xB7 the current XCPETS season and its countdown\n/bug <what happened> \xB7 report a bug to the XCPETS team (pet numbers help!)\n/play \xB7 open the XCPETS app right here in Telegram (your pets + live feed)\n/status \xB7 is the game up, the raid boss, the community pet and what comes next\n/stickers \xB7 XCPETS sticker pack and emoji of every pet\n/help \xB7 this list\n\n\u{1F9E0} Got a game question? Mention HatchBot or reply to me and I'll answer from the rules. No price talk.\n\nThe chain remembers everything. Make sure it remembers you. xcpets.fun";
var BOT_COMMANDS = [["play", "Open the XCPETS app inside Telegram"], ["pet", "Pet card: /pet, /pet 123, /pet <name>, /pet <species>"], ["burns", "XCPETS burned all time and today"], ["whosthat", "Guess the pet from its silhouette"], ["breed", "A real breed from the chain (/breed <pet>)"], ["battle", "A real arena battle (/battle <pet>)"], ["meme", "A random XCPETS meme"], ["chainday", "Current 144-block game day and blocks left"], ["stickers", "XCPETS stickers and emoji of every pet"], ["status", "Game up? Raid boss, community pet, what's next"], ["bug", "Report a bug to the XCPETS team"], ["help", "List HatchBot commands"]];
var RATE_ON = !!(AUTO.commands && AUTO.commands.rate === true);
if (RATE_ON) { HELP = HELP.replace("\n/meme ", "\n/rate \xB7 HatchBot rates a pet (/rate 42, /rate <name>)\n/meme "); BOT_COMMANDS.splice(5, 0, ["rate", "HatchBot rates a pet (/rate <pet>)"]); }
/* /rate, ported from the old VPS HatchBot (commands.js). Sabo #1765 stays alive through view(). */
function cmdRate(S, args) {
  const q = String(args || "").trim();
  let row;
  if (!q) row = pick(S.rows.filter((r) => aliveRow(S, r)));
  else { const f = findRows(S, q); if (!f.length) return { text: "I couldn't find that pet. Try /rate 42 or /rate Pori." }; row = f.length > 1 ? pick(f) : f[0]; }
  const p = view(S, row), st = p.stats || {}, ks = Object.keys(st), pow = ks.reduce((a, k) => a + (st[k] || 0), 0);
  const best = ks.slice().sort((a, b) => st[b] - st[a])[0], worst = ks.slice().sort((a, b) => st[a] - st[b])[0], L = [];
  if (p.dead) L.push("Rest easy, legend. Gone but never unfed in our hearts. \u{1FAA6}");
  else if (p.tier === "Legendary") L.push("LEGENDARY. Other pets ask for this one's autograph. \u{1F451}");
  else if (p.tier === "Common") L.push("Common? More like Common-ly underrated. \u{1F4AA}");
  else L.push(p.tier + " and knows it. \u{1F60E}");
  if (p.stage === "Mythic") L.push("Mythic status: never goes hungry, never stops flexing.");
  else if (p.stage === "Egg") L.push("Still an egg. Big things coming. Probably.");
  if (best) L.push("Best stat: " + best + " " + st[best] + ". Worst stat: " + worst + " " + st[worst] + " (we don't talk about that).");
  if (p.wins || p.losses) L.push("Arena record " + p.wins + "-" + p.losses + (p.wins > p.losses ? ". Certified menace. \u{1F94A}" : ". Heart of a champion, record of a participant."));
  if (p.gear.length >= 3) L.push("Drip level: " + p.gear.length + " pieces. Fashion week called."); else if (!p.gear.length) L.push("Wearing nothing but confidence.");
  const score = Math.min(10, Math.max(1, Math.round(pow / 12 + ["Common", "Uncommon", "Rare", "Legendary"].indexOf(p.tier))));
  return { text: "\u{1F4CB} #" + p.id + " " + p.name + " (" + p.tier + " " + p.speciesLabel + ", " + p.stage + ")\n" + L.join("\n") + "\nHatchBot rating: " + score + "/10\n" + link(p.id), ids: [p.id] };
}
var LIMITS = { userCooldownMs: 5e3, maxPerHour: 30, memeChatMs: 15e3, roundMs: 60e3, lateS: 120, lateMaxS: 24 * 3600 };
var SORRY = "I was away for a bit. I'm back now.";
async function hookSecret(token) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("hatchbot:" + token));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}
var FAKE_OK = () => new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { headers: { "content-type": "application/json" } });
async function tg(env, method, body) {
  if (env.__dry) { env.__dry.push({ method, body }); return FAKE_OK(); }
  return fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/" + method, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}
async function tgForm(env, method, form, info) {
  if (env.__dry) { env.__dry.push({ method, body: info }); return FAKE_OK(); }
  return fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/" + method, { method: "POST", body: form });
}
async function tipNow() {
  try {
    const r = await fetch("https://node.xcpets.fun/xp/v1/health", { cf: { cacheTtl: 30 } });
    const j = await r.json();
    if (j && j.coreHeight)
      return j.coreHeight;
  } catch (e) {
  }
  try {
    const r = await fetch("https://xcpets.fun/api/meta.json");
    const j = await r.json();
    if (j && j.blockHeight)
      return j.blockHeight;
  } catch (e) {
  }
  return null;
}
var pick = (a) => a[Math.floor(Math.random() * a.length)];
var fmt = (x) => Number(x).toLocaleString("en-US");
var fmt0 = (n) => Math.round(Number(n) || 0).toLocaleString("en-US");
var norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
var link = (id) => SITE + "/pet.html?id=" + id;
var short = (a) => a ? a.length > 12 ? a.slice(0, 6) + "\u2026" + a.slice(-4) : a : "unknown";
var capText = (t, n) => t.length > (n || 1e3) ? t.slice(0, (n || 1e3) - 1) + "\u2026" : t;

/* /season: display-only schedule from data/seasons.json (same file as the site's season bar). "announce": false = a teaser line only. */
/* /status, the game part (Dec 3 2026: Jake chose no new commands, so the raid, the community pet and what comes next live here) */
async function gameNow() {
  try {
    const W = await loadWorld(), latest = await (await fetch("https://node.xcpets.fun/xp/v1/world/latest.json", { cf: { cacheTtl: 60 } })).json();
    let raids = []; try { const r = await fetch("https://node.xcpets.fun" + String(latest.manifest || "").replace(/manifest\.json$/, "view/summary.json"), { cf: { cacheTtl: 120, cacheEverything: true } }); if (r.ok) raids = (await r.json()).raids || []; } catch (e) { }
    const soon = []; try { const r = await fetch(SITE + "/data/seasons.json", { cf: { cacheTtl: 300, cacheEverything: true } }); const cfg = r.ok ? await r.json() : null;
      if (cfg && cfg.announce) (cfg.seasons || []).forEach((z) => { soon.push({ block: z.start, text: (z.emoji ? z.emoji + " " : "") + "Season " + z.n + ": " + z.name + " opens" }, { block: z.start + (cfg.length || 4032), text: "Season " + z.n + " ends" }); }); } catch (e) { }
    const L = statusLines({ tip: W.tip, cm: W.current ? { name: W.name, stageName: W.stageName, pct: W.pct, next: W.next, nextName: W.nextName } : null, raids, bosses: FAST_NAMES.bosses, soon });
    return L.length ? "\n\n\u{1F3AE} In the game right now:\n" + L.join("\n") : "";
  } catch (e) { return ""; }
}
async function cmdSeason() {
  let cfg = null;
  try { const r = await fetch(SITE + "/data/seasons.json", { cf: { cacheTtl: 300, cacheEverything: true } }); if (r.ok) cfg = await r.json(); } catch (e) { }
  if (!cfg || !cfg.announce) return "\u{1F440} Seasons are coming to XCPETS. That's all you get for now.";
  const b = await tipNow();
  if (!b) return "The chain is not answering right now. Try again in a minute.";
  const L = cfg.length || 4032, T = cfg.tease || 1008, S = cfg.seasons || [];
  const about = (n) => { const h = Math.round(n * 10 / 60); return h < 48 ? h + " h" : Math.floor(h / 24) + " days"; };
  const live = S.find((s) => b >= s.start && b < s.start + L);
  if (live) { const left = live.start + L - b; return (live.emoji || "") + " Season " + live.n + ": " + live.name + " is LIVE\nLimited " + live.egg + "s are out. Finale boss: " + live.boss + ".\nEnds in " + fmt(left) + " blocks (about " + about(left) + "), at block " + fmt(live.start + L) + ".\n\nPlay at xcpets.fun"; }
  const next = S.find((s) => b < s.start);
  if (next) { const left = next.start - b; return (next.emoji || "") + " Season " + next.n + ": " + next.name + "\n" + next.tagline + "\nStarts in " + fmt(left) + " blocks (about " + about(left) + "), at block " + fmt(next.start) + "." + (left <= T ? "\nLimited " + next.egg + "s drop at the start." : ""); }
  return "No season is running right now. The next one gets announced here first. \u{1F5FF}";
}
// ---------- game data (read-only, public feeds) ----------
var PETS = null, WORLD = null, ME = null;
var SPECIES = ["pepe", "wojak", "chud", "peepo", "doge", "bobo", "mumu", "sarutobi", "lenny", "snibby", "kevin", "dodo", "nakamoto", "wizard"];
var ALIAS = { satoshi: "nakamoto", bitcoinwizard: "wizard", saru: "sarutobi", crab: "snibby", moomoo: "mumu" };
function speciesOf(word) {
  const w = norm(word);
  if (!w) return null;
  if (ALIAS[w]) return ALIAS[w];
  if (SPECIES.includes(w)) return w;
  for (const s of SPECIES) if (w === s + "s" || w === s + "es") return s;
  return null;
}
async function loadPets() {
  if (PETS && Date.now() - PETS.at < 3e5) return PETS;
  const r = await fetch(SITE + "/api/pets.json", { cf: { cacheTtl: 120, cacheEverything: true } });
  if (!r.ok) throw new Error("pets.json HTTP " + r.status);
  const j = await r.json(), byId = new Map();
  for (const row of j.pets) byId.set(row[0], row);
  PETS = { at: Date.now(), tip: j.blockHeight, d: j.dict, c: j.cols, rows: j.pets, byId };
  return PETS;
}
// Turn a compact pets.json row into a readable pet. Sabo #1765 is never shown dead (owner rule).
function view(S, row) {
  if (!row) return null;
  const d = S.d, key = d.species[row[2]] || "?", label = d.speciesLabel[row[2]] || key;
  let status = d.status[row[8]] || "alive";
  if (row[0] === 1765) status = "alive";
  const st = row[15] || [], stats = {};
  (d.stat || ["vigor", "spark", "grit", "zoom", "luck"]).forEach((k, i) => stats[k] = st[i] || 0);
  return {
    id: row[0], name: row[1], species: key, speciesLabel: label, hybrid: /^hyb/.test(key),
    tier: d.tier[row[3]] || "Common", stage: d.stageName[row[6]] || "Egg", status,
    dead: status === "dead", released: status === "released", community: !!row[10],
    owner: d.owner[row[11]] || null, generation: row[12] || 0, parents: row[13] || null,
    gear: (row[14] || []).map((g) => g[2]), stats, wins: row[16] || 0, losses: row[17] || 0, hatchBlock: row[18]
  };
}
var aliveRow = (S, r) => (r[8] === 0 || r[0] === 1765) && !r[10];
function findRows(S, q) {
  q = String(q || "").trim();
  const m = /^#?\s*(\d{1,12})$/.exec(q);
  if (m) { const r = S.byId.get(Number(m[1])); return r ? [r] : []; }
  if (!/^[\p{L}\p{N} '\-.]{1,30}$/u.test(q)) return [];
  const n = norm(q);
  return S.rows.filter((r) => norm(r[1]) === n);
}
async function loadWorld() {
  if (WORLD && Date.now() - WORLD.at < 6e5) return WORLD;
  const base = "https://node.xcpets.fun";
  const latest = await (await fetch(base + "/xp/v1/world/latest.json", { cf: { cacheTtl: 60 } })).json();
  const rootUrl = base + String(latest.manifest || "").replace(/manifest\.json$/, "root.json");
  const r = await fetch(rootUrl, { cf: { cacheTtl: 600, cacheEverything: true } });
  if (!r.ok) throw new Error("world root HTTP " + r.status);
  let w = await r.json();
  const c = w.community || {}, tip = Number(w.tip), cur = c.current || null, stage = Number(c.petStage) || 0;
  const T = [0, 69e3, 834900, 2214900, 4146900, 6906900], STAGES = ["Egg", "Hatchling", "Juvenile", "Adult", "Elder", "Mythic"];
  const fed = Number(c[cur + "Fed"] != null ? c[cur + "Fed"] : (w[cur] || {}).fed || 0);
  const hi = stage < 5 ? T[stage + 1] : null, lo = T[stage] || 0;
  const NAMES = { wizard: "Bitcoin Wizard", kek: "Lord Kek", funtrump: "FUNTRUMP", homer: "Homer Pepe", rabbit: "White Rabbit", groyper: "Groyper" };
  const cold = Object.keys(NAMES).map((k) => { const x = w[k + "Mythic"]; return x && +x.block > 0 && +x.block <= tip ? { name: NAMES[k], block: +x.block, total: +x.total, feeders: +x.feeders } : null; }).filter(Boolean).sort((a, b) => b.block - a.block);
  const fights = (w.fights || []).filter((f) => f && f.winner != null).map((f) => ({ id: f.id, a: f.a, b: f.b, winner: f.winner, loser: f.loser, block: f.acceptBlock || f.block }));
  WORLD = { at: Date.now(), tip, burned: c.burned, feeds: c.feeds, current: cur, name: NAMES[cur] || c.petName || null, stageName: c.petStageName || STAGES[stage], fed: Math.floor(fed), next: hi ? Math.ceil(hi - fed - 1e-6) : null, nextName: hi ? STAGES[stage + 1] : null, pct: hi ? Math.min(100, 100 * (fed - lo) / (hi - lo)) : 100, latestCold: cold[0] || null, fights };
  w = null;
  return WORLD;
}
var TOKEN_SET = new Set(TOKEN_IDS);
var spriteUrl = (id) => SITE + "/t/" + id + ".png";
async function hasSprite(id) {
  if (!TOKEN_SET.has(id)) return false;
  try { const r = await fetch(spriteUrl(id), { method: "HEAD", cf: { cacheTtl: 3600 } }); return r.ok && /image\/png/.test(r.headers.get("content-type") || ""); } catch (e) { return false; }
}

var ART_RAW = "https://raw.githubusercontent.com/LongBranch13/xcpets-fun/hatchbot-art/p/";
var ART_IDS = null;
async function artIds() { /* ids the announcer drew on its last run (hatchbot-art/index.json) */
  if (ART_IDS && Date.now() - ART_IDS.t < 6e5) return ART_IDS.ids;
  let ids = []; try { const r = await fetch(ART_RAW.replace(/p\/$/, "") + "index.json", { cf: { cacheTtl: 300 } }); if (r.ok) ids = ((await r.json()).ids || []).map(Number).filter((x) => x > 0); } catch (e) {}
  ART_IDS = { t: Date.now(), ids }; return ids;
}
async function artOk(id) { if (!(id > 0)) return false; try { const r = await fetch(ART_RAW + id + ".png", { method: "HEAD", cf: { cacheTtl: 300 } }); return r.ok; } catch (e) { return false; } }

// ---------- silhouette PNG (no Chrome): decode RGBA PNG, paint opaque pixels dark on a cream card ----------
async function zlib(u8, mode) {
  const s = new Blob([u8]).stream().pipeThrough(mode === "in" ? new DecompressionStream("deflate") : new CompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
var CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 4294967295; for (let i = 0; i < bytes.length; i++) c = CRC_T[(c ^ bytes[i]) & 255] ^ c >>> 8; return (c ^ 4294967295) >>> 0; }
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8); dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
async function silhouettePng(bytes) {
  const u = new Uint8Array(bytes), dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (u[0] !== 137 || u[1] !== 80) throw new Error("not png");
  let p = 8, w = 0, h = 0, bd = 0, ct = 0, il = 0; const idat = [];
  while (p + 8 <= u.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(u[p + 4], u[p + 5], u[p + 6], u[p + 7]), data = u.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") { const d2 = new DataView(data.buffer, data.byteOffset, data.byteLength); w = d2.getUint32(0); h = d2.getUint32(4); bd = data[8]; ct = data[9]; il = data[12]; }
    else if (type === "IDAT") idat.push(data); else if (type === "IEND") break;
    p += 12 + len;
  }
  if (bd !== 8 || ct !== 6 || il !== 0 || !w || !h || w > 1024 || h > 1024) throw new Error("unsupported png");
  let tot = 0; for (const c of idat) tot += c.length; const z = new Uint8Array(tot); let o = 0; for (const c of idat) { z.set(c, o); o += c.length; }
  const raw = await zlib(z, "in"), bpp = 4, stride = w * bpp, px = new Uint8Array(h * stride);
  let rp = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[rp++], row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[row - stride + x] : 0, c = x >= bpp && y ? px[row - stride + x - bpp] : 0;
      let v = raw[rp + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += a + b >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 255;
    }
    rp += stride;
  }
  // Token images: 512px "proof of pet" cards (art box 96,116 size 256, name printed outside it) or 128px art only.
  const bx = w === 512 && h === 512 ? { x: 96, y: 116, s: 256 } : { x: 0, y: 0, s: Math.min(w, h) };
  const at = (x, y) => (y * w + x) * 4, cnt = new Map();
  for (let i = 0; i < bx.s; i++) for (const [x, y] of [[bx.x + i, bx.y], [bx.x + i, bx.y + bx.s - 1], [bx.x, bx.y + i], [bx.x + bx.s - 1, bx.y + i]]) {
    const q = at(x, y), k = px[q] >> 3 << 10 | px[q + 1] >> 3 << 5 | px[q + 2] >> 3; cnt.set(k, (cnt.get(k) || 0) + 1);
  }
  let bk = 0, bn = -1; for (const [k, n] of cnt) if (n > bn) { bn = n; bk = k; }
  const bgR = (bk >> 10 & 31) << 3, bgG = (bk >> 5 & 31) << 3, bgB = (bk & 31) << 3;
  const on = (x, y) => { const q = at(bx.x + x, bx.y + y); if (px[q + 3] < 40) return false; const dr = px[q] - bgR, dg = px[q + 1] - bgG, db = px[q + 2] - bgB; return dr * dr + dg * dg + db * db > 2600; };
  // Solid silhouette: background = off-pixels reachable from the art box edge; everything else is the pet.
  const N = bx.s, outside = new Uint8Array(N * N), stack = [];
  const push = (x, y) => { if (x < 0 || y < 0 || x >= N || y >= N) return; const i = y * N + x; if (outside[i] || on(x, y)) return; outside[i] = 1; stack.push(i); };
  for (let i = 0; i < N; i++) { push(i, 0); push(i, N - 1); push(0, i); push(N - 1, i); }
  while (stack.length) { const i = stack.pop(), x = i % N, y = i / N | 0; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  const SC = bx.s <= 128 ? 3 : 1.5, S2 = Math.round(bx.s * SC), PAD = Math.round(S2 * 0.08), W = S2 + PAD * 2, H = W, out = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const r0 = y * (1 + W * 3); out[r0] = 0;
    for (let x = 0; x < W; x++) {
      const sx = Math.floor((x - PAD) / SC), sy = Math.floor((y - PAD) / SC), q = r0 + 1 + x * 3;
      const hit = x >= PAD && y >= PAD && sx < N && sy < N && !outside[sy * N + sx];
      if (hit) { out[q] = 28; out[q + 1] = 24; out[q + 2] = 40; } else { out[q] = 255; out[q + 1] = 236; out[q + 2] = 170; }
    }
  }
  const ih = new Uint8Array(13), id2 = new DataView(ih.buffer); id2.setUint32(0, W); id2.setUint32(4, H); ih[8] = 8; ih[9] = 2;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", await zlib(out, "out")), chunk("IEND", new Uint8Array(0))];
  return new Blob(parts, { type: "image/png" });
}

// ---------- state (D1) ----------
/* /whosthat rounds: in D1 when the deploy could create it, otherwise in ONE KV key 'rounds' ({chat: round}), so the 2-minute cron reads
 * one key instead of LISTING the namespace (Nov 28 2026: that list ran 720 times a day and a KV list counts against the free plan's
 * 1,000 writes/deletes/lists a day; reads have a 100,000 budget). Writes happen only when a round starts or ends. */
const RKEY = "rounds";
async function kvRounds(env) { try { return JSON.parse(await env.BUGS.get(RKEY) || "null") || {}; } catch (e) { return {}; } }
async function roundGet(env, chat) {
  if (env.DB) return (await dbq(env, "SELECT * FROM rounds WHERE chat_id = ?", String(chat))).first();
  if (!env.BUGS) return null;
  return (await kvRounds(env))[String(chat)] || null;
}
async function roundPut(env, g) {
  if (env.DB) return (await dbq(env, "INSERT OR REPLACE INTO rounds(chat_id, pet_id, species, name, ends, started) VALUES (?, ?, ?, ?, ?, ?)", g.chat_id, g.pet_id, g.species, g.name, g.ends, g.started)).run();
  if (!env.BUGS) return;
  const all = await kvRounds(env), now = Date.now();
  for (const c of Object.keys(all)) if (!(all[c] && all[c].ends > now - 3600e3)) delete all[c]; /* forget rounds over an hour old */
  all[String(g.chat_id)] = g;
  return env.BUGS.put(RKEY, JSON.stringify(all));
}
async function roundDel(env, chat) {
  if (env.DB) { const r = await (await dbq(env, "DELETE FROM rounds WHERE chat_id = ?", String(chat))).run(); return !(r && r.meta && r.meta.changes === 0); }
  if (!env.BUGS) return false;
  const all = await kvRounds(env); if (!all[String(chat)]) return false;
  delete all[String(chat)];
  if (Object.keys(all).length) await env.BUGS.put(RKEY, JSON.stringify(all)); else await env.BUGS.delete(RKEY);
  return true;
}
async function roundsDue(env) {
  if (env.DB) return ((await env.DB.prepare("SELECT * FROM rounds WHERE ends <= ? LIMIT 20").bind(Date.now()).all()).results) || [];
  if (!env.BUGS) return [];
  const now = Date.now();
  return Object.values(await kvRounds(env)).filter((g) => g && g.ends <= now).slice(0, 20);
}
async function dbq(env, sql, ...args) { if (!env.DB) return null; return env.DB.prepare(sql).bind(...args); }
var COOL = new Map(); /* without D1: a 5 s per-person cooldown kept in this worker's memory */
async function rateCheck(env, userId, chatId, cmd, now) {
  if (env.__dry) return null;
  if (!env.DB) { const t = COOL.get(String(userId)) || 0; if (now - t < LIMITS.userCooldownMs) return "user_cooldown_5s"; COOL.set(String(userId), now); if (COOL.size > 5000) COOL.clear(); return null; }
  try {
    const last = await (await dbq(env, "SELECT MAX(ts) AS t FROM hits WHERE user_id = ?", String(userId))).first();
    if (last && last.t && now - last.t < LIMITS.userCooldownMs) return "user_cooldown_5s";
    const hr = await (await dbq(env, "SELECT COUNT(*) AS n FROM hits WHERE ts > ?", now - 36e5)).first();
    if (hr && hr.n >= LIMITS.maxPerHour) return "hourly_cap";
    if (cmd === "meme") { const m = await (await dbq(env, "SELECT MAX(ts) AS t FROM hits WHERE chat_id = ? AND cmd = 'meme'", String(chatId))).first(); if (m && m.t && now - m.t < LIMITS.memeChatMs) return "meme_chat_15s"; }
  } catch (e) { console.log("rate check failed", e && e.message); }
  return null;
}
async function rateHit(env, userId, chatId, cmd, now) {
  if (!env.DB || env.__dry) return;
  try { await env.DB.batch([env.DB.prepare("INSERT INTO hits(ts, user_id, chat_id, cmd) VALUES (?, ?, ?, ?)").bind(now, String(userId), String(chatId), cmd), env.DB.prepare("DELETE FROM hits WHERE ts < ?").bind(now - 72e5)]); } catch (e) { console.log("rate hit failed", e && e.message); }
}
async function botUsername(env) {
  if (ME) return ME;
  if (env.__dry) return null;
  try { const j = await (await tg(env, "getMe", {})).json(); if (j && j.ok) ME = j.result.username; } catch (e) {}
  return ME;
}

// ---------- XCPETS stickers and custom emoji (Nov 24 2026) ----------
// Two packs made by HatchBot from the game's own sprites (hatchbot/stickers, workflow telegram-packs):
//   t.me/addstickers/xcpets_pets_by_<bot> and t.me/addemoji/xcpets_emoji_by_<bot>.
// Telegram shows a bot's custom emoji only in a group whose emoji pack is XCPETS Emoji (Chat.custom_emoji_sticker_set_name),
// or anywhere once the bot's owner has Telegram Premium (Bot API 9.4); set auto-config.json "custom_emoji": true for that.
// Everywhere else each pet shows as its plain fallback emoji (pets.json), so text never breaks.
var PACKS = null, EMOJI_CHATS = new Map();
var PACK_SPECIES = PACK_PETS.pets.filter((p) => p.look === "no");
async function petPacks(env) {
  if (PACKS && Date.now() - PACKS.t < 36e5) return PACKS;
  const me = await botUsername(env);
  const out = { t: Date.now(), me, stickers: "xcpets_pets_by_" + me, emoji: "xcpets_emoji_by_" + me, ids: {}, stickerIds: [] };
  if (!me) return out;
  try { const j = await (await tg(env, "getStickerSet", { name: out.emoji })).json(); if (j.ok) PACK_PETS.pets.forEach((p, i) => { const st = j.result.stickers[i]; if (st && p.look === "no" && st.custom_emoji_id) out.ids[p.species] = st.custom_emoji_id; }); } catch (e) {}
  try { const j = await (await tg(env, "getStickerSet", { name: out.stickers })).json(); if (j.ok) out.stickerIds = j.result.stickers.map((st) => st.file_id); } catch (e) {}
  return PACKS = out;
}
async function customEmojiOk(env, chat) {
  if (AUTO.custom_emoji === true) return true;
  if (!chat || env.__dry) return false;
  const c = EMOJI_CHATS.get(String(chat));
  if (c && Date.now() - c.t < 36e5) return c.ok;
  const P = await petPacks(env); let ok = false;
  try { const j = await (await tg(env, "getChat", { chat_id: chat })).json(); ok = !!(j.ok && j.result.custom_emoji_sticker_set_name === P.emoji); } catch (e) {}
  EMOJI_CHATS.set(String(chat), { t: Date.now(), ok });
  return ok;
}
/** petEmojiText(env, chat, text): turns {pepe}, {wojak}, {rabbit}... into each pet's emoji. Returns { text, entities }:
 *  XCPETS custom emoji where Telegram allows them in this chat, the plain fallback emoji otherwise. Spread it into sendMessage. */
async function petEmojiText(env, chat, text) {
  const by = {}; for (const p of PACK_SPECIES) by[p.species] = p;
  const use = /\{[a-z]+\}/.test(text) && await customEmojiOk(env, chat), ids = use ? (await petPacks(env)).ids : {};
  let out = "", entities = [];
  const re = /\{([a-z]+)\}/g; let m, last = 0;
  while (m = re.exec(text)) {
    const p = by[m[1]]; if (!p) continue;
    out += text.slice(last, m.index); last = re.lastIndex;
    const ch = p.emoji[0];
    if (ids[p.species]) entities.push({ type: "custom_emoji", offset: out.length, length: ch.length, custom_emoji_id: ids[p.species] });
    out += ch;
  }
  out += text.slice(last);
  return entities.length ? { text: out, entities } : { text: out };
}
async function cmdStickers(env, chat, replyTo, pre) {
  const P = await petPacks(env);
  const row = PACK_SPECIES.map((p) => "{" + p.species + "}").join("");
  const body = await petEmojiText(env, chat, (pre || "") + "XCPETS stickers and emoji of every pet " + row + "\n\nStickers: https://t.me/addstickers/" + P.stickers + "\nEmoji: https://t.me/addemoji/" + P.emoji + "\n\nTap a link, then Add.");
  const r = await tg(env, "sendMessage", Object.assign({ chat_id: chat, reply_to_message_id: replyTo, disable_web_page_preview: true }, body));
  if (P.stickerIds.length) await tg(env, "sendSticker", { chat_id: chat, sticker: P.stickerIds[Math.floor(Math.random() * P.stickerIds.length)] });
  return r;
}

// ---------- sending helpers ----------
async function sendCard(env, chat, replyTo, text, ids) {
  const urls = [];
  /* Dec 3 2026 audit: /pet, /breed and /battle only showed a picture for tokenized pets (t/<id>.png), so most cards were plain text.
     The announcer also draws every pet the bot is likely to talk about (top 60, new rares, Mythics, fighters) to branch hatchbot-art. */
  for (const id of ids || []) { if (await hasSprite(id)) urls.push(spriteUrl(id)); else if (await artOk(id)) urls.push(ART_RAW + id + ".png"); }
  const base = { chat_id: chat };
  if (replyTo) base.reply_to_message_id = replyTo;
  if (urls.length === 1) {
    const r = await tg(env, "sendPhoto", Object.assign({}, base, { photo: urls[0], caption: capText(text, 1e3) }));
    if (r.ok) return r;
  } else if (urls.length > 1) {
    const media = urls.slice(0, 10).map((u, i) => i === 0 ? { type: "photo", media: u, caption: capText(text, 1e3) } : { type: "photo", media: u });
    const r = await tg(env, "sendMediaGroup", Object.assign({}, base, { media }));
    if (r.ok) return r;
  }
  return tg(env, "sendMessage", Object.assign({}, base, { text: capText(text), disable_web_page_preview: true }));
}

// Risen zombies (Nov 23 2026). pets.json has no zombie data and is up to ~25 min old, so a pet raised from the grave still read
// "in the Pet Cemetery" with its old owner. The node's published world lists every risen zombie (view/zombies.json, rebuilt every
// 6 blocks): when the pet is there, its card shows the raiser, the zombie power, its stage and the gear it wears now.
var ZOMBIES = null;
async function loadZombies() {
  if (ZOMBIES && Date.now() - ZOMBIES.at < 3e5) return ZOMBIES;
  const base = "https://node.xcpets.fun";
  const latest = await (await fetch(base + "/xp/v1/world/latest.json", { cf: { cacheTtl: 60 } })).json();
  const dir = String(latest.manifest || "").replace(/[^/]*$/, "");
  const r = await fetch(base + dir + "view/zombies.json", { cf: { cacheTtl: 120, cacheEverything: true } });
  if (!r.ok) throw new Error("zombies HTTP " + r.status);
  const j = await r.json(), byId = new Map();
  for (const z of j.pets || []) if (z && z.zombie) byId.set(Number(z.id), z);
  ZOMBIES = { at: Date.now(), tip: j.tip, byId };
  return ZOMBIES;
}
async function withZombie(p) {
  let Z = null;
  try { Z = await loadZombies(); } catch (e) { console.log("zombies load failed", e && e.message); return p; }
  const z = Z.byId.get(p.id);
  if (!z || !z.zombie || z.zombie.end) return p;
  const st = z.stats || {}, stats = {};
  STAT_NAMES.forEach(([k]) => { stats[k] = Math.round(st[k] || 0); });
  p.zombie = { by: z.zombie.by || z.owner, at: z.zombie.raisedAt, gen: z.zombie.gen || 1, mythic: !!z.zombie.mythic, feral: !!z.feral };
  p.dead = false; p.released = false; p.stats = stats; p.owner = z.owner || p.owner;
  if (z.stageName) p.stage = z.stageName;
  if (Array.isArray(z.worn)) p.gear = z.worn.filter(Boolean).map((g) => g.label || g.item);
  return p;
}

// ---------- ported commands (old HatchBot, Oct-Nov 2026) ----------
var STAT_NAMES = [["vigor", "Vigor"], ["spark", "Spark"], ["grit", "Grit"], ["zoom", "Zoom"], ["luck", "Luck"]];
function petCard(S, p, lead) {
  const L = [];
  if (lead) L.push(lead);
  L.push("#" + p.id + " " + p.name + (p.zombie ? " \u{1F9DF} RISEN " + (p.zombie.mythic ? "MYTHIC " : "") + "ZOMBIE" + (p.zombie.feral ? " (FERAL)" : "") : p.dead ? " (in the Pet Cemetery)" : p.released ? " (released)" : ""));
  if (p.zombie) L.push("Raised from the grave by " + short(p.zombie.by) + (p.zombie.at ? " at block " + fmt0(p.zombie.at) : "") + (p.zombie.gen > 1 ? " (rise #" + p.zombie.gen + ")" : ""));
  L.push("Species: " + p.speciesLabel);
  L.push("Stage: " + p.stage + " \xB7 Rarity: " + p.tier);
  L.push(STAT_NAMES.map(([k, n]) => n + " " + (p.stats[k] || 0)).join(" \xB7 ") + " (" + (p.zombie ? "zombie power " : "power ") + STAT_NAMES.reduce((a, [k]) => a + (p.stats[k] || 0), 0) + ")");
  L.push("Gear (" + p.gear.length + "): " + (p.gear.length ? p.gear.join(", ") : "none worn"));
  if (p.parents && p.parents.length) L.push("Parents: " + p.parents.map((id) => "#" + id + " " + ((S.byId.get(id) || [])[1] || "?")).join(" \xD7 "));
  if (p.wins || p.losses) L.push("Arena record: " + p.wins + "-" + p.losses);
  L.push((p.zombie ? "Zombie owner: " : "Owner: ") + short(p.owner));
  L.push(link(p.id));
  return capText(L.join("\n"));
}
var PET_HELP = "Pet cards from xcpets.fun:\n/pet: a random pet\n/pet 16822 or /pet #16822: that pet number\n/pet <name>: a pet with that name (e.g. /pet Pori)\n/pet <species>: a random pet of that species (Pepe, Wojak, Chud, Peepo, Doge, Bobo, Mumu, Sarutobi, Lenny, Snibby, KEVIN, Dodo, Nakamoto, Wizard)";
async function cmdPet(env, S, args) {
  const q = String(args || "").trim();
  if (/^help$/i.test(q)) return { text: PET_HELP };
  let row, lead = "", pool;
  const m = /^#?\s*(\d{1,12})$/.exec(q), sp = q ? speciesOf(q) : null;
  if (!q) { /* a random pet WITH its picture when we have enough of them (Dec 3 2026 audit: most random cards were text only) */
    const pics = new Set(TOKEN_IDS.concat(await artIds())), withPic = S.rows.filter((r) => pics.has(r[0]) && aliveRow(S, r));
    row = pick(withPic.length >= 20 ? withPic : S.rows.filter((r) => aliveRow(S, r))); }
  else if (m) { row = S.byId.get(Number(m[1])); if (!row) return { text: "No pet #" + fmt0(m[1]) + " yet. Give it time. Pets go up to #" + fmt0(S.rows.length ? S.rows[S.rows.length - 1][0] : 0) + ". Try /pet for a random one." }; }
  else if (sp) {
    const si = S.d.species.indexOf(sp);
    pool = S.rows.filter((r) => r[2] === si && aliveRow(S, r)); if (!pool.length) pool = S.rows.filter((r) => r[2] === si);
    if (!pool.length) return { text: "No " + sp + " pets have hatched yet. Someone has to be first. Try /pet for a random one." };
    row = pick(pool); lead = "Random " + (S.d.speciesLabel[si] || sp) + " (1 of " + fmt0(pool.length) + "):";
  } else if (/^[\p{L}\p{N} '\-.]{1,30}$/u.test(q)) {
    pool = findRows(S, q);
    if (!pool.length) return { text: "I couldn't find a pet or species called \"" + q.slice(0, 30) + "\". Try /pet 123, /pet Pori, /pet dodo, or /pet help." };
    const live = pool.filter((r) => aliveRow(S, r)); row = pick(live.length ? live : pool);
    if (pool.length > 1) lead = fmt0(pool.length) + " pets are named " + row[1] + ". Popular name. Here's one (use /pet <number> for a specific one):";
  } else return { text: "I didn't get that. Try /pet, /pet 123, /pet Pori or /pet dodo. /pet help lists them all." };
  const p = view(S, row);
  await withZombie(p);
  return { text: petCard(S, p, lead), ids: [p.id] };
}
async function cmdBreed(env, S, args) {
  let kids = S.rows.filter((r) => r[13] && r[13].length === 2);
  if (String(args || "").trim()) {
    const f = findRows(S, args);
    if (!f.length) return { text: "I couldn't find that pet. Try /breed 4104 or /breed with no number." };
    const ids = new Set(f.map((r) => r[0]));
    kids = kids.filter((k) => ids.has(k[0]) || k[13].some((x) => ids.has(x)));
    if (!kids.length) return { text: (f.length === 1 ? "#" + f[0][0] + " " + f[0][1] : "That pet") + " hasn't been in a breed yet. Saving itself." };
  }
  if (!kids.length) return { text: "No breeds on chain yet." };
  const k = view(S, pick(kids)), A = view(S, S.byId.get(k.parents[0])), B = view(S, S.byId.get(k.parents[1]));
  if (!A || !B) return { text: "That breed's parents are missing from the feed right now. Try again in a bit." };
  return { text: ["\u{1F49E} Real breed, block " + fmt0(k.hatchBlock) + ". Genes don't lie:", "#" + A.id + " " + A.name + " (" + A.speciesLabel + ", " + A.tier + ") \xD7 #" + B.id + " " + B.name + " (" + B.speciesLabel + ", " + B.tier + ")", "= #" + k.id + " " + k.name + " (" + k.speciesLabel + ", " + k.tier + ", now " + k.stage + ")" + (k.hybrid ? " \u{1F9EC} hybrid!" : ""), link(k.id)].join("\n"), ids: [A.id, B.id, k.id] };
}
async function cmdBattle(env, S, W, args) {
  let fs = W.fights;
  if (String(args || "").trim()) {
    const f = findRows(S, args);
    if (!f.length) return { text: "I couldn't find that pet. Try /battle 42 or /battle with no number." };
    const ids = new Set(f.map((r) => r[0]));
    fs = fs.filter((x) => ids.has(x.a) || ids.has(x.b));
    if (!fs.length) return { text: (f.length === 1 ? "#" + f[0][0] + " " + f[0][1] : "That pet") + " hasn't fought in the arena yet. Nobody has dared." };
  }
  if (!fs.length) return { text: "No arena battles on chain yet." };
  const f = pick(fs), Wn = view(S, S.byId.get(f.winner)), Ls = view(S, S.byId.get(f.loser)), A = view(S, S.byId.get(f.a)), B = view(S, S.byId.get(f.b));
  if (!Wn || !Ls || !A || !B) return { text: "That battle's pets are missing from the feed right now. Try again in a bit." };
  const intro = pick(["LADIES AND GENTLEMEN, LET'S GET READY TO RUMBLLLE!", "BAH GAWD! LOOK AT THIS ONE FROM THE ARCHIVES!", "FROM THE CHAIN, WHERE NOTHING IS FORGOTTEN:", "ONLY ONE OF THEM WALKED OUT JACKED:"]);
  return { text: ["\u{1F94A} " + intro, "In this corner: #" + A.id + " " + A.name + " the " + A.speciesLabel + "! And in THAT corner: #" + B.id + " " + B.name + " the " + B.speciesLabel + "!", "Block " + fmt0(f.block) + "... and #" + Wn.id + " " + Wn.name + " WINS IT! " + Ls.name + " walks home with a black eye. Written in the blocks forever.", link(Wn.id)].join("\n"), ids: [f.a, f.b] };
}
// /burns: plain burn totals only (Jake, Nov 24 2026: no community pet info here, and say "burners", not "wallets").
// A burner = one address that ever destroyed XCPETS (every game action is a burn, so this is every address that ever played).
// Source: the public burn feed api/boot.json (every valid XCPETS burn, ~20-25 min fresh).
// "Today" = the current game day, as the rules count it (hatchbot/game-day.js: 144 clock blocks, the Nov 14-19 pause skipped),
// the same day WAGMI, meals, Daily Loot and /chainday use.
async function cmdBurns(env) {
  let boot = null;
  try { const r = await fetch(SITE + "/api/boot.json", { cf: { cacheTtl: 120 } }); if (r.ok) boot = await r.json(); } catch (e) { console.log("boot load failed", e && e.message); }
  if (!boot || !Array.isArray(boot.rows)) return { text: "I could not load the burn numbers right now. Please try again shortly. " + SITE };
  const feedTip = Number(boot.tip) || 0, nowTip = Number(await realHeight()) || 0, /* the outside chain (tipNow falls back to the feed itself, which hides the lag) */ chainTip = Math.max(feedTip, nowTip);
  const s = burnStats(boot.rows, chainTip);
  let supplySats = 0n;
  try { const m = await (await fetch(SITE + "/api/meta.json", { cf: { cacheTtl: 120 } })).json(); if (m && m.supplyXCPETS != null) supplySats = BigInt(Math.round(Number(m.supplyXCPETS) * 1e8)) + s.allSats; } catch (e) {}
  const pct = (a, b) => { if (!b) return null; const v = Number(a) * 100 / Number(b); return (v > 0 && v < 0.01 ? "<0.01" : v.toFixed(v < 10 ? 2 : 1)) + "%"; };
  const ofSupply = supplySats ? pct(s.allSats, supplySats) : null, ofAll = pct(s.daySats, s.allSats), ofWallets = pct(s.dayWallets, s.allWallets);
  const L = [
    "\u{1F525} XCPETS burned all time: " + fmtXcp(s.allSats) + (ofSupply ? " (" + ofSupply + " of all XCPETS ever made)" : ""),
    "{pepe} Burners all time: " + fmt0(s.allWallets),
    "\u{1F95A} Burned today: " + fmtXcp(s.daySats) + (ofAll ? " (" + ofAll + " of all time)" : ""),
    "{peepo} Burners today: " + fmt0(s.dayWallets) + (ofWallets ? " (" + ofWallets + " of all burners)" : ""),
    "\u26D3\uFE0F Today = chain day " + fmt(s.day) + ", since block " + fmt(s.dayStart) + "."
  ];
  if (chainTip - feedTip > 12) L.push("\u26A0\uFE0F The burn feed is " + fmt(chainTip - feedTip) + " blocks behind, so the newest burns may be missing.");
  /* Dec 3 2026 (truth audit): with no chain height the lag can't be checked; say so instead of implying the feed is current */
  else if (!nowTip) L.push("\u2754 I couldn't read the chain height just now, so I can't tell whether the newest burns are in yet.");
  L.push("As of block " + fmt(feedTip) + ". Every one of them gone forever. On purpose. \u{1F5FF} " + SITE);
  return { text: L.join("\n") };
}
function burnStats(rows, tip) {
  const day = GameDay.day(tip), dayStart = GameDay.dayStart(day);
  let allSats = 0n, daySats = 0n; const all = new Set(), today = new Set();
  for (const r of rows) {
    if (!r || r.status !== "valid" || (r.asset && r.asset !== "XCPETS")) continue;
    let q; try { q = BigInt(r.quantity); } catch (e) { continue; }
    allSats += q; all.add(r.source);
    if (Number(r.block_index) >= dayStart) { daySats += q; today.add(r.source); }
  }
  return { day, dayStart, allSats, daySats, allWallets: all.size, dayWallets: today.size };
}
function fmtXcp(sats) {
  const whole = sats / 100000000n, frac = Number(sats % 100000000n) / 1e8;
  return (frac >= 0.5 ? whole + 1n : whole).toLocaleString("en-US");
}
async function cmdWhosthat(env, S, chat, replyTo) {
  const now = Date.now();
  {
    const g = await roundGet(env, chat);
    if (g && g.ends > now) return { text: "A round is already running. Reply to the silhouette photo with the species or name. Answer is revealed in " + Math.max(1, Math.round((g.ends - now) / 1e3)) + "s." };
    if (g) await revealRound(env, g, "\u23F0 Time's up on the last round!");
  }
  const pool = TOKEN_IDS.filter((id) => { const r = S.byId.get(id); return r && aliveRow(S, r) && !/^hyb/.test(S.d.species[r[2]] || ""); });
  for (let tries = 0; tries < 6 && pool.length; tries++) {
    const id = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    let blob;
    try { const r = await fetch(spriteUrl(id), { cf: { cacheTtl: 3600 } }); if (!r.ok) continue; blob = await silhouettePng(await r.arrayBuffer()); } catch (e) { console.log("silhouette failed", id, e && e.message); continue; }
    const p = view(S, S.byId.get(id)), text = "\u2753 WHO'S THAT PET? First to REPLY to this photo with its species or name wins. Real keepers know. " + Math.round(LIMITS.roundMs / 1e3) + " seconds!";
    await roundPut(env, { chat_id: String(chat), pet_id: id, species: p.species, name: norm(p.name), ends: now + LIMITS.roundMs, started: now });
    const form = new FormData();
    form.append("chat_id", String(chat)); form.append("caption", text);
    if (replyTo) form.append("reply_to_message_id", String(replyTo));
    form.append("photo", blob, "whosthat.png");
    const r = await tgForm(env, "sendPhoto", form, { caption: text, silhouetteBytes: blob.size, answerId: env.__dry ? id : void 0 });
    if (!r.ok) await roundDel(env, chat);
    return { sent: true };
  }
  return { text: "Couldn't draw a silhouette right now. Try /whosthat again in a bit." };
}
async function revealRound(env, g, lead) {
  await roundDel(env, g.chat_id);
  let p = null;
  try { const S = await loadPets(); p = view(S, S.byId.get(g.pet_id)); } catch (e) {}
  const text = (lead || "\u23F0 Time's up!") + " It was #" + g.pet_id + (p ? " " + p.name + " the " + p.speciesLabel : "") + ".\n" + link(g.pet_id);
  return sendCard(env, g.chat_id, null, text, [g.pet_id]);
}
async function checkGuess(env, msg) {
  if (!env.DB && !env.BUGS) return false;
  const chat = msg.chat.id, text = String(msg.text || "");
  const g = await roundGet(env, chat);
  if (!g) return false;
  if (g.ends <= Date.now()) { await revealRound(env, g); return true; }
  const words = text.split(/\s+/), hit = words.some((w) => speciesOf(w) === g.species || norm(w) === norm(g.species) || norm(w) === g.name) || norm(text) === g.name;
  if (!hit) return false;
  if (!await roundDel(env, chat)) return false;
  const who = msg.from && msg.from.username ? "@" + msg.from.username : msg.from && msg.from.first_name || "Someone";
  let p = null;
  try { const S = await loadPets(); p = view(S, S.byId.get(g.pet_id)); } catch (e) {}
  await sendCard(env, chat, msg.message_id, "\u{1F389} " + who + " got it! It's #" + g.pet_id + (p ? " " + p.name + " the " + p.speciesLabel : "") + ". Bragging rights are yours. Use them loudly. \u{1F5FF}\n" + link(g.pet_id), [g.pet_id]);
  return true;
}

/* XCPETS mini app (tg/) inside Telegram. Telegram only allows a web_app button in a private chat, so in the group /play
 * sends a link that opens HatchBot's private chat (t.me/<bot>?start=app), where /start app answers with the real button.
 * The private chat also has the "Play" menu button next to the text box (setChatMenuButton in .github/workflows/hatchbot-worker.yml).
 * View only: the app never signs. Signing opens xcpets.fun in the player's own browser or wallet app. */
var APP_URL = SITE + "/tg/";
async function playButton(env, msg, extra) {
  const chat = msg.chat.id, lead = "\u{1F3AE} XCPETS, right inside Telegram: your pets, who needs food, the live feed and quick links to play. View only, nothing is signed in Telegram.";
  if (msg.chat.type === "private") {
    return tg(env, "sendMessage", { chat_id: chat, text: capText(lead + (extra ? "\n\n" + extra : ""), 4e3), disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[{ text: "\u{1F3AE} Open XCPETS", web_app: { url: APP_URL } }]] } });
  }
  const me = await botUsername(env), url = me ? "https://t.me/" + me + "?start=app" : APP_URL;
  return tg(env, "sendMessage", { chat_id: chat, text: lead + "\nTap below, then press Start in my chat.", reply_to_message_id: msg.message_id, disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[{ text: "\u{1F3AE} Open XCPETS", url }]] } });
}

async function command(env, msg) {
  const chat = msg.chat.id, text = String(msg.text || "").trim();
  const m = /^\/([a-z]+)(?:@([A-Za-z0-9_]+))?(?:\s+([\s\S]*))?$/i.exec(text);
  if (!m) return null;
  if (m[2]) { const me = await botUsername(env); if (me && m[2].toLowerCase() !== me.toLowerCase()) return null; }
  const cmd = "/" + m[1].toLowerCase(), args = (m[3] || "").trim().slice(0, 60), name = cmd.slice(1);
  const KNOWN = ["/help", "/start", "/play", "/app", "/chatid", "/status", "/alerts", "/chainday", "/season", "/meme", "/pet", "/burns", "/whosthat", "/breed", "/battle", "/bug", "/stickers", "/emoji"].concat(RATE_ON ? ["/rate"] : []);
  if (!KNOWN.includes(cmd)) return null;
  const now = Date.now(), age = msg.date ? Math.floor(now / 1e3) - msg.date : 0, late = age > LIMITS.lateS;
  if (late && (age > LIMITS.lateMaxS || ["/meme", "/chainday", "/season", "/whosthat", "/play", "/app"].includes(cmd))) return null;
  const lim = await rateCheck(env, msg.from && msg.from.id || chat, chat, name, now);
  if (lim) { console.log("rate limited", lim, cmd); return null; }
  await rateHit(env, msg.from && msg.from.id || chat, chat, name, now);
  const pre = late ? SORRY + "\n" : "";
  const reply = (t) => tg(env, "sendMessage", { chat_id: chat, text: capText(pre + t, 4e3), reply_to_message_id: msg.message_id, disable_web_page_preview: true });
  if (cmd === "/play" || cmd === "/app" || (cmd === "/start" && (msg.chat.type === "private" || /^app$/i.test(args))))
    return playButton(env, msg, cmd === "/start" ? HELP : "");
  if (cmd === "/help" || cmd === "/start")
    return reply(HELP);
  if (cmd === "/chatid")
    return reply("This chat id is " + chat);
  if (cmd === "/status") return reply(await statusText() + await gameNow());
  if (cmd === "/alerts") return reply(msg.chat.type === "private" ? await toggleAlerts(env, chat) : "Send /alerts to me in a private chat to get game server alerts.");
  if (cmd === "/chainday") {
    const b = await tipNow();
    if (!b)
      return reply("The chain is not answering right now. Try again in a minute.");
    const day = GameDay.day(b), left = GameDay.dayStart(day + 1) - b;
    return reply("\u{1F4C5} Chain day " + fmt(day) + " \xB7 block " + fmt(b) + "\n" + left + " block" + (left === 1 ? "" : "s") + " left today (about " + (left * 10 >= 90 ? Math.round(left * 10 / 60) + " h" : left * 10 + " min") + ")");
  }
  if (cmd === "/season") return reply(await cmdSeason());
  if (cmd === "/bug") {
    if (!env.BUGS)
      return reply("Bug reports are not switched on yet. Please tell the team in the chat for now.");
    const body = text.replace(/^\/bug(@\S+)?\s*/i, "").trim(), quoted = msg.reply_to_message && (msg.reply_to_message.text || msg.reply_to_message.caption) || "";
    if (body.length < 5 && !quoted)
      return reply("Tell me what went wrong after /bug, for example:\n/bug the seance button stays grey on grave #100790");
    const who = msg.from && msg.from.id || 0, rk = "rate:" + who;
    try {
      const n = +(await env.BUGS.get(rk) || 0);
      if (n >= 5)
        return reply("Thanks! You have sent 5 reports this hour. Please wait a little before sending more.");
      const key = "bug:" + Date.now() + ":" + msg.message_id;
      await env.BUGS.put(key, JSON.stringify({ text: body.slice(0, 3e3), quoted: String(quoted).slice(0, 1500), name: (msg.from && msg.from.first_name || "A player").slice(0, 40), at: new Date((msg.date || Date.now() / 1e3) * 1e3).toISOString(), photo: !!(msg.reply_to_message && msg.reply_to_message.photo) }), { expirationTtl: 14 * 86400 });
      /* 'inbox' tells hatchbot/bugs-to-issues.js there is something to collect, so it reads one key instead of listing the namespace */
      await env.BUGS.put("inbox", String(Date.now()));
      await env.BUGS.put(rk, String(n + 1), { expirationTtl: 3600 }).catch(() => {});
    } catch (e) {
      console.log("bug save failed", e && e.message);
      return reply("Sorry, I couldn't save that report right now (the bot's storage is busy). Please post it in the chat so the team sees it, or try /bug again later.");
    }
    return reply("\u{1F41E} Got it. Your report is logged for the XCPETS team (it shows on GitHub with your first name only). Bugs don't last long here. \u{1F5FF}");
  }
  if (cmd === "/meme") {
    /* if Telegram can't fetch a picture (a site hiccup), try one other meme instead of failing silently */
    let p = pick(MEMES), r = await tg(env, "sendPhoto", { chat_id: chat, photo: p.url, caption: p.caption, reply_to_message_id: msg.message_id });
    if (r && r.status === 400 && MEMES.length > 1) { let q = pick(MEMES); while (q === p) q = pick(MEMES); r = await tg(env, "sendPhoto", { chat_id: chat, photo: q.url, caption: q.caption, reply_to_message_id: msg.message_id }); }
    return r;
  }
  if (cmd === "/stickers" || cmd === "/emoji") return cmdStickers(env, chat, msg.message_id, pre);
  if (cmd === "/burns") { const r = await cmdBurns(env); /* pet emoji: XCPETS custom emoji where the chat allows them (petEmojiText) */
    return tg(env, "sendMessage", Object.assign({ chat_id: chat, reply_to_message_id: msg.message_id, disable_web_page_preview: true }, await petEmojiText(env, chat, capText(pre + r.text, 4e3)))); }
  let S;
  try { S = await loadPets(); } catch (e) { console.log("pets load failed", e && e.message); return reply("I couldn't load the pet list right now. Try again in a minute. " + SITE); }
  let r;
  if (cmd === "/pet") r = await cmdPet(env, S, args);
  else if (cmd === "/breed") r = await cmdBreed(env, S, args);
  else if (cmd === "/rate") r = cmdRate(S, args);
  else if (cmd === "/battle") {
    let W; try { W = await loadWorld(); } catch (e) { console.log("world load failed", e && e.message); return reply("I couldn't load the arena right now. Try again in a minute."); }
    r = await cmdBattle(env, S, W, args);
  } else if (cmd === "/whosthat") r = await cmdWhosthat(env, S, chat, msg.message_id);
  if (!r || r.sent) return null;
  if (r.ids) return sendCard(env, chat, msg.message_id, pre + r.text, r.ids);
  return reply(r.text);
}
async function handleUpdate(env, up, ctx) {
  const msg = up && (up.message || up.channel_post);
  if (!msg || typeof msg.text !== "string") return;
  if (msg.text.charAt(0) === "/") return command(env, msg);
  // /whosthat guesses: in groups (privacy mode) Telegram only delivers replies to the bot; in DMs any text.
  const me = await botUsername(env), rt = msg.reply_to_message;
  const isReplyToMe = !!(rt && rt.from && rt.from.is_bot && (!me || !rt.from.username || rt.from.username.toLowerCase() === me.toLowerCase()));
  if (isReplyToMe || msg.chat.type === "private") {
    if (await checkGuess(env, msg)) return;
    /* a wrong guess at a running /whosthat round is not a question */
    if ((isReplyToMe && rt.photo || msg.text.trim().split(/\s+/).length <= 3) && await roundGet(env, msg.chat.id).catch(() => null)) return;
  }
  /* Player questions (hatchbot/ask.js): mention, reply to HatchBot, private chat, or a clear game question in the group. */
  const job = askHandle(env, msg, askDeps(env, me)).then((r) => { if (r && (r.sent || r.lim || r.skip === "error")) console.log("ask", JSON.stringify({ reason: r.reason, skip: r.skip, lim: r.lim, chars: r.sent && r.sent.length })); })
    .catch((e) => console.log("ask failed", e && e.message));
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
}
/* read-only lookups the question answerer may call (hatchbot/ask.js TOOLS) */
async function getUrl(url, kind) {
  const r = await fetch(url, { cf: { cacheTtl: 300, cacheEverything: true } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return kind === "text" ? r.text() : r.json();
}
function askDeps(env, me) {
  return {
    tg, me, cfg: AUTO.ask || {}, get: getUrl, tipNow,
    tools: {
      pet_lookup: async ({ query }) => {
        const S = await loadPets(), rows = findRows(S, String(query || "").slice(0, 40));
        if (!rows.length) return "No pet with that number or exact name in the latest feed (block " + S.tip + ").";
        const p = view(S, rows[0]);
        return { feedBlock: S.tip, matches: rows.length, id: p.id, name: p.name, species: p.speciesLabel, hybrid: p.hybrid, tier: p.tier, stage: p.stage, status: p.status, communityPet: p.community, owner: short(p.owner), generation: p.generation, parents: p.parents, gear: p.gear, stats: p.stats, arena: p.wins + "-" + p.losses, hatchBlock: p.hatchBlock, page: link(p.id) };
      },
      wallet_pets: async ({ address }) => {
        const S = await loadPets(), a = String(address || "").trim(), idx = (S.d.owner || []).indexOf(a);
        if (idx < 0) return "No pets for " + short(a) + " in the latest feed (block " + S.tip + "). Check the address, or the pets may be newer than the feed.";
        const mine = S.rows.filter((r) => r[11] === idx).map((r) => view(S, r)), by = (k) => mine.reduce((o, p) => (o[p[k]] = (o[p[k]] || 0) + 1, o), {});
        return { wallet: short(a), feedBlock: S.tip, pets: mine.length, byStage: by("stage"), byTier: by("tier"), byStatus: by("status"),
          some: mine.slice(-15).reverse().map((p) => "#" + p.id + " " + p.name + " (" + p.tier + " " + p.speciesLabel + ", " + p.stage + (p.status !== "alive" ? ", " + p.status : "") + ")") };
      },
      game_now: async () => {
        const tip = await tipNow(); let halv = ""; try { const m = await getUrl(SITE + "/api/meta.json"), c = atTip(m.community || {}, tip); halv = "\nHalvings so far: " + (c.halvingsDone || 0) + (c.nextHalving ? ", next at block " + c.nextHalving : "") + "."; } catch (e) { }
        return "Chain block: " + (tip || "?") + ".\n" + await statusText() + await gameNow() + halv;
      },
      burn_totals: async () => (await cmdBurns(env)).text,
      season: () => cmdSeason(),
      game_stats: async () => gameStats(await loadPets())
    }
  };
}
async function scheduled(env) {
  for (const g of await roundsDue(env)) { try { await revealRound(env, g); } catch (e) { console.log("reveal failed", e && e.message); } }
  if (env.DB) try {
    const k = "menu_v4", done = await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind(k).first();
    if (!done) {
      const r = await tg(env, "setMyCommands", { commands: BOT_COMMANDS.map(([command2, description]) => ({ command: command2, description })) });
      if (r.ok) await env.DB.prepare("INSERT OR REPLACE INTO kv(k, v) VALUES (?, ?)").bind(k, new Date().toISOString()).run();
    }
  } catch (e) { console.log("menu set failed", e && e.message); }
  /* Game server watch (hatchbot/serverwatch.js): every 4 minutes, alerts to TELEGRAM_ALERT_CHAT_ID and /alerts subscribers */
  try { const r = await serverWatch(env, tg, Date.now()); if (r && (r.alert || r.remind || r.clear || r.bad)) console.log("serverwatch", JSON.stringify(r)); } catch (e) { console.log("serverwatch failed", e && e.message); }
  /* Burn watch (hatchbot/burnwatch.js): every 10 minutes, player burns stuck in the mempool or no burns confirming; same recipients */
  try { const r = await burnWatch(env, tg, Date.now()); if (r && (r.alert || r.remind || r.clear || r.bad)) console.log("burnwatch", JSON.stringify(r)); } catch (e) { console.log("burnwatch failed", e && e.message); }
  /* Automatic chain posts (hatchbot/auto.js). Does nothing unless auto-config.json has announce:true and a feature switched on. */
  try { const r = await autoTick(env, AUTO, tg, Date.now(), { pets: autoPets, fastNames: FAST_NAMES, memes: MEME_MOODS }); if (r && !r.off && (r.sent || r.queued || r.error)) console.log("auto", JSON.stringify(r)); } catch (e) { console.log("auto failed", e && e.message); }
}
async function autoPets() { const S = await loadPets(); return { tip: S.tip, d: S.d, rows: S.rows, maxId: S.rows.length ? S.rows[S.rows.length - 1][0] : 0 }; }
/* Page error reports (owner Nov 22 2026: "hatchbot worker"). Every xcpets.fun page carries a tiny reporter (tools/build-err-report.js)
 * that sends ONLY {k, m, f, l, c, b, p}: kind, message (addresses, long hex and emails already cut), script path, line, column,
 * build id, page path. No wallet, no query string, no IP is stored. Same error = one KV key per UTC day with a count, so the free
 * plan's daily write budget is not burned by one loud bug (each isolate writes a signature at most once per 10 minutes).
 * hatchbot/bugs-to-issues.js turns each finished day into one GitHub issue labelled 'page-errors' and deletes the keys. */
const ERR_SEEN = new Map(), ERR_BUDGET = { h: 0, n: 0 };
function clip(v, n) { return String(v == null ? '' : v).replace(/\b(bc1|tb1)[a-z0-9]{20,90}\b/gi, '<addr>').replace(/\b[13mn2][a-km-zA-HJ-NP-Z1-9]{25,34}\b/g, '<addr>').replace(/\b[0-9a-f]{40,}\b/gi, '<hex>').replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, '<email>').slice(0, n); }
async function pageError(raw, env) {
  if (!env.BUGS) return;
  if (!raw || raw.length > 4000) return;
  let o; try { o = JSON.parse(raw); } catch (e) { return; }
  if (!o || typeof o !== 'object') return;
  const r = { k: ['rejection', 'caught', 'freeze'].indexOf(o.k) >= 0 ? o.k : 'error', m: clip(o.m, 300), f: clip(o.f, 120), l: o.l | 0, c: o.c | 0, b: clip(o.b, 12), p: clip(o.p, 80) };
  if (!r.m) return;
  const sigTxt = [r.k, r.m, r.f, r.l, r.b].join('|'), d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sigTxt));
  const sig = Array.from(new Uint8Array(d).slice(0, 8)).map(x => x.toString(16).padStart(2, '0')).join('');
  const now = Date.now(), last = ERR_SEEN.get(sig) || 0, held = (ERR_SEEN.get(sig + ':n') || 0) + 1;
  if (now - last < 10 * 60 * 1000) { ERR_SEEN.set(sig + ':n', held); return; }
  ERR_SEEN.set(sig, now); ERR_SEEN.set(sig + ':n', 0); if (ERR_SEEN.size > 2000) ERR_SEEN.clear();
  /* Nov 28 2026: /e is open to anyone, and every KV write counts against the free plan's 1,000 a day for the whole account.
   * At most 20 report writes an hour per isolate; anything over that is dropped (it's monitoring only). */
  const hr = Math.floor(now / 3600e3); if (ERR_BUDGET.h !== hr) { ERR_BUDGET.h = hr; ERR_BUDGET.n = 0; }
  if (++ERR_BUDGET.n > 20) return;
  const key = 'err:' + new Date(now).toISOString().slice(0, 10) + ':' + sig;
  let cur = null; try { cur = JSON.parse(await env.BUGS.get(key) || 'null'); } catch (e) { cur = null; }
  const pages = (cur && cur.pages) || []; if (pages.indexOf(r.p) < 0 && pages.length < 8) pages.push(r.p);
  /* what ran in the freeze (Dec 26 2026, tools/build-err-report.js y): up to 6 different answers a day, in the same KV write */
  const why = (cur && cur.why) || [], y = clip(o.y, 300); if (r.k === 'freeze' && y && why.indexOf(y) < 0 && why.length < 6) why.push(y);
  const row = Object.assign({}, r, why.length ? { why } : null, { n: ((cur && cur.n) || 0) + held, pages, first: (cur && cur.first) || new Date(now).toISOString(), last: new Date(now).toISOString(), alerted: !!(cur && cur.alerted) });
  /* blocked-action watch: a pre-sign refusal that reads like a system fault and was also reported yesterday (one KV read, no write) */
  let yest = null; if (PageAlert.blockedRefusal(row.m) && !row.alerted) { try { yest = JSON.parse(await env.BUGS.get('err:' + new Date(now - 864e5).toISOString().slice(0, 10) + ':' + sig) || 'null'); } catch (e) { yest = null; } }
  const tell = PageAlert.due(cur, row, yest); if (tell) row.alerted = true;
  await env.BUGS.put(key, JSON.stringify(row), { expirationTtl: 21 * 86400 });
  if (tell) for (const chat of await alertChats(env, storeOf(env))) { try { await tg(env, "sendMessage", { chat_id: chat, text: PageAlert.text(row), disable_web_page_preview: true }); } catch (e) { } }
}

const worker = {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/")
      return new Response("HatchBot is awake \u{1F438}");
    if (req.method === "POST" && url.pathname === "/e") {
      let raw = ""; try { raw = await req.text(); } catch (e) { raw = ""; }
      const job = pageError(raw, env).catch((e) => console.log("page error report failed", e && e.message));
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
      return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*" } });
    }
    // Dry-run self test: runs a command without sending anything to Telegram. Needs the private HB_TEST_KEY secret.
    if (req.method === "POST" && url.pathname === "/selftest") {
      if (!env.HB_TEST_KEY || req.headers.get("X-HB-Test") !== env.HB_TEST_KEY) return new Response("not found", { status: 404 });
      const E = Object.create(env); E.__dry = [];
      const body = await req.json().catch(() => ({}));
      const t0 = Date.now(); let err = null;
      /* {"auto":"preview","back":144}: what the automatic posts would say for the last N blocks. Sends nothing, writes no KV. */
      if (body.auto === "preview") {
        let out = null; try { out = await autoPreview(AUTO, { back: Math.min(+body.back || 144, 432), pets: autoPets, memes: MEME_MOODS }); } catch (e) { err = String(e && e.stack || e); }
        return new Response(JSON.stringify({ ms: Date.now() - t0, err, config: AUTO, preview: out }), { headers: { "content-type": "application/json" } });
      }
      try { await handleUpdate(E, { message: { message_id: 1, date: Math.floor(Date.now() / 1e3), chat: { id: body.chat || 0, type: "private" }, from: { id: 0, first_name: "Test" }, text: String(body.text || "/help"), reply_to_message: body.reply ? { from: { is_bot: true } } : void 0 } }); } catch (e) { err = String(e && e.stack || e); }
      return new Response(JSON.stringify({ ms: Date.now() - t0, err, out: E.__dry }), { headers: { "content-type": "application/json" } });
    }
    /* Fast lane claims (Dec 3 2026, hatchbot/fast.mjs): the GitHub announcer claims its big moments here before posting them, and learns
       which ones this bot already posted. Same private key as /selftest. Body {keys: [...], by: "gh"} -> {taken: [...]}. */
    if (req.method === "POST" && url.pathname === "/claim") {
      if (!env.HB_TEST_KEY || req.headers.get("X-HB-Test") !== env.HB_TEST_KEY) return new Response("not found", { status: 404 });
      const body = await req.json().catch(() => ({}));
      const keys = (Array.isArray(body.keys) ? body.keys : []).map(String).filter((k) => /^[\w:.-]{1,120}$/.test(k)).slice(0, 50);
      const taken = await claimKeys(env, keys, body.by === "cf" ? "cf" : "gh", Date.now());
      if (taken === null) return new Response(JSON.stringify({ error: "claims unreadable" }), { status: 503, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ taken }), { headers: { "content-type": "application/json" } });
    }
    if (req.method !== "POST" || url.pathname !== "/tg")
      return new Response("not found", { status: 404 });
    if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== await hookSecret(env.TELEGRAM_BOT_TOKEN))
      return new Response("forbidden", { status: 403 });
    let up = null;
    try {
      up = await req.json();
    } catch (e) {
      return new Response("ok");
    }
    try {
      await handleUpdate(env, up, ctx);
    } catch (e) {
      console.log("command failed", e && e.message);
    }
    return new Response("ok");
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(scheduled(env).catch((e) => console.log("scheduled failed", e && e.message)));
  }
};
export default worker;
