/* Burn watch (Dec 3 2026, Jake: "We cannot have these issues anymore. Please find a way to fix all future bugs that haven't happened").
 * That morning players' burns sat unconfirmed for hours (fee 0.2 sat/vB while Bitcoin needed 2-6) and nobody was told: the game server,
 * the world and the feed were all fine, so the server watch stayed green. This watch looks at what players actually feel, from the
 * chain itself, whatever the cause (a fee bug, a wallet bug, a broken page, a node problem, a new bug nobody has thought of yet):
 *   - stuck:  player burns waiting in the mempool for over 90 minutes (2+ of them, or one for 3+ hours), with their fee rate next to
 *             what Bitcoin needs for the next hour, so the alert says whether it's our fee or just a slow Bitcoin.
 *   - quiet:  no XCPETS burn has confirmed for an unusually long stretch, judged against the last day: with burns in 60% of
 *             blocks, 7 empty blocks in a row already happens less than 1 time in 500. Players may be unable to burn at all.
 * Runs inside HatchBot's Cloudflare cron (which really runs on time), every 10 minutes, ~5-10 reads of public URLs. Same alert
 * rules as the server watch: seen on 2 checks in a row -> one Telegram alert, a reminder every 3 hours while it lasts, an all clear.
 * KV is written only when something changes (free plan: 1,000 writes a day). Messages carry counts and block numbers, never addresses.
 * Dec 16 2026 (Jake: "Can we forget about this 1 low fee transaction"): one burn sent at 0.11 sat/vB sat in the mempool for 12+ days and
 * the watch repeated it every 3 hours for 61 hours. A stuck burn is now told ONCE: after its alert its tx goes on a 'known' list (kept in
 * bw:state while it is still in the mempool) and is left out of every later check, so it never repeats, never holds the watch in alarm
 * and never hides a new problem (a 'quiet' gap or new stuck burns still alert). New stuck burns alert at most once every 3 hours.
 * Test: node tools/burnwatch-test.js */
import { storeOf, recipients } from "./serverwatch.js";

export const CP = ["https://node.xcpets.fun/v2", "https://api.counterparty.io:4000/v2"]; /* the public read cache first (same as the pages) */
export const MEMPOOL = "https://mempool.space/api";
export const EVERY_MS = 10 * 60 * 1000, CONFIRM = 2, REMIND_MS = 3 * 60 * 60 * 1000;
export const STUCK_MIN = 90, STUCK_N = 2, STUCK_ALONE_MIN = 180, TX_LOOKS = 5;
export const BASE_BLOCKS = 144, QUIET_MIN_BLOCKS = 6, QUIET_P = 0.002, BLIND_N = 3;

async function timed(url, ms, as) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { signal: ac.signal, headers: { "user-agent": "hatchbot-burnwatch" }, cf: { cacheTtl: 0 } });
    if (r.status === 404) return { __404: true };
    if (!r.ok) throw new Error("HTTP " + r.status);
    return as === "text" ? await r.text() : await r.json(); } finally { clearTimeout(t); }
}
async function cp(path, get) { for (const b of CP) { try { const j = await (get || timed)(b + path, 15000); if (j && Array.isArray(j.result)) return j; } catch (e) { } } return null; }
/* Dec 3 2026 replay audit (B6): the pages read up to 5 mempool pages so spam can't hide a player's waiting burn; this watch read one.
 * A page that fails after the first leaves the result marked partial (still a real read of what it got).
 * Dec 3 2026 evening: EVERY node is paged and the lists are joined. The first answer used to win, and one node answering an empty list made
 * the watch say "Nothing is waiting in the mempool" while 15 burns from 6 wallets sat there at 0.2 sat/vB (one for 11 h). null only when no node answered. */
export const MP_PAGES = 5;
async function pagesOf(base, get) { const P = base + "/mempool/events/ASSET_DESTRUCTION?limit=1000";
  const ok = j => j && Array.isArray(j.result) ? j : null;
  const first = ok(await get(P, 15000).catch(() => null)); if (!first) return null;
  let all = first.result.slice(), cur = first.next_cursor, k = 1; const seen = {};
  while (cur != null && k < MP_PAGES && !seen[cur]) { seen[cur] = 1; const j = ok(await get(P + "&cursor=" + encodeURIComponent(cur), 15000).catch(() => null)); if (!j) { all.partial = true; break; } if (!j.result.length) break; all = all.concat(j.result); cur = j.next_cursor; k++; }
  return all; }
async function mempoolPages(get) { const lists = (await Promise.all(CP.map(b => pagesOf(b, get || timed)))).filter(Boolean); if (!lists.length) return null;
  const seen = new Set(), out = []; let partial = false;
  for (const list of lists) { if (list.partial) partial = true; for (const e of list) { const k = (e && (e.tx_hash || (e.params && e.params.tx_hash))) + ':' + (e && e.event); if (seen.has(k)) continue; seen.add(k); out.push(e); } }
  if (partial) out.partial = true; return { result: out }; }
function hexTag(t) { if (typeof t === "string" && /^([0-9a-f]{2})+$/i.test(t)) { try { return decodeURIComponent(t.replace(/(..)/g, "%$1")); } catch (e) { } } return t; }

/* everything the judge needs, from public URLs. Any part that fails is null (the judge then skips that check). */
export async function readBurns(get, now, known) {
  now = now || Date.now(); get = get || timed; known = known || {};
  const [mp, ds, fees, tipT] = await Promise.all([
    mempoolPages(get),
    cp("/assets/XCPETS/destructions?limit=1000", get),
    get(MEMPOOL + "/v1/fees/precise", 10000).catch(() => null),
    get(MEMPOOL + "/blocks/tip/height", 10000, "text").catch(() => null)]);
  const real = parseInt(String(tipT || "").trim(), 10) > 0 ? parseInt(String(tipT).trim(), 10) : null;
  let waiting = null;
  if (mp) { const seen = {}; waiting = [];
    for (const e of mp.result) { const x = e.params || {}, tx = x.tx_hash || e.tx_hash; if (x.asset !== "XCPETS" || String(x.status || "valid") !== "valid" || !tx || seen[tx]) continue; seen[tx] = 1;
      waiting.push({ tx, src: x.source || "", tag: hexTag(x.tag), at: e.timestamp ? e.timestamp * 1000 : null }); }
    if (mp.result.partial) waiting.partial = true;
    waiting.sort((a, b) => (a.at || now) - (b.at || now));
    /* the oldest few: is mempool.space still waiting on them too (the node can lag), and at what fee rate? */
    for (const w of waiting.filter(w => w.at && now - w.at >= STUCK_MIN * 60000 && !known[w.tx]).slice(0, TX_LOOKS)) {
      try { const t = await get(MEMPOOL + "/tx/" + w.tx, 10000);
        if (t && t.__404) w.gone = true; else if (t) { w.confirmed = !!(t.status && t.status.confirmed); if (t.fee > 0 && t.weight > 0) w.rate = Math.round(t.fee / (t.weight / 4) * 100) / 100; }
      } catch (e) { } } }
  const rows = ds ? ds.result.map(r => Number(r.block_index)).filter(n => n > 0) : null;
  return { waiting, rows, real, fees: fees && typeof fees === "object" && !fees.__404 ? fees : null };
}

function ago(ms) { const m = Math.round(ms / 60000); return m < 90 ? m + " min" : (Math.round(m / 6) / 10) + " h"; }
function rate(r) { r = Number(r); return (r >= 10 ? String(Math.round(r)) : String(Math.round(r * 100) / 100)) + " sat/vB"; }

/* what is wrong right now: { code, text, txs } or null. Pure. known = { tx: true } burns already told once (left out). */
export function judgeBurns(d, now, known) {
  now = now || Date.now(); d = d || {}; known = known || {};
  const hour = d.fees && Number(d.fees.hourFee) > 0 ? Number(d.fees.hourFee) : null;
  if (Array.isArray(d.waiting)) {
    const old = d.waiting.filter(w => w.at && now - w.at >= STUCK_MIN * 60000 && !w.confirmed && !known[w.tx]);
    const oldest = old.length ? now - old[0].at : 0;
    if (old.length >= STUCK_N || oldest >= STUCK_ALONE_MIN * 60000) {
      const wallets = new Set(old.map(w => w.src)).size, rates = old.map(w => w.rate).filter(r => r > 0), low = rates.length ? Math.min(...rates) : null, gone = old.filter(w => w.gone).length;
      const cheap = low != null && hour != null && low < hour * 0.8;
      return { code: "stuck", n: old.length, txs: old.map(w => w.tx), text: old.length + " player burn" + (old.length === 1 ? " has" : "s from " + wallets + " wallet" + (wallets === 1 ? "" : "s") + " have") + " waited over 90 minutes to confirm (oldest " + ago(oldest) + ")."
        + (low != null ? " Lowest fee " + rate(low) + (hour != null ? "; Bitcoin needs about " + rate(hour) + " to confirm within an hour." : ".") : "")
        + (gone ? " " + gone + " of them dropped out of mempool.space (fee too low to keep)." : "")
        + (cheap ? " Their fee is too low: check the game's fee picker." : low != null && hour != null ? " Their fee looks fine, so Bitcoin itself is slow right now." : "")
        + " Players see these burns as waiting and can't use those pets." };
    }
  }
  if (Array.isArray(d.rows) && d.rows.length && d.real) {
    const from = d.real - BASE_BLOCKS, blocks = new Set(d.rows.filter(b => b > from && b <= d.real)), last = Math.max(...d.rows), gap = d.real - last;
    const p = blocks.size / BASE_BLOCKS;
    if (gap >= QUIET_MIN_BLOCKS && p > 0 && Math.pow(1 - p, gap) < QUIET_P)
      return { code: "quiet", text: "No XCPETS burn has confirmed for " + gap + " blocks (last one at block " + last + ", the chain is at " + d.real + "). Over the last day " + Math.round(p * 100) + "% of blocks had a burn, so a gap this long is very unusual: players may be unable to burn (a page, wallet or node problem)." + (!Array.isArray(d.waiting) ? " The mempool could not be read, so it's unknown whether burns are waiting." : d.waiting.length ? " " + d.waiting.length + " burn" + (d.waiting.length === 1 ? " is" : "s are") + " waiting in the mempool." : " Nothing is waiting in the mempool either.") };
  }
  return null;
}

const LAST = { at: 0 };
export function _resetMemory() { LAST.at = 0; }
async function getJ(store, k, d) { try { const v = await store.get(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }

/* one cron step. tg(env, method, body). Returns what it did (for logs and tests). */
export async function burnWatch(env, tg, now, opts) {
  now = now || Date.now(); opts = opts || {};
  const store = opts.store || storeOf(env); if (!store) return { off: "no storage" };
  const st = await getJ(store, "bw:state", null) || { at: 0, bad: null, seen: 0, since: 0, alertedAt: 0, alerted: false };
  if (!opts.force && now - Math.max(st.at || 0, LAST.at) < EVERY_MS - 20000) return { skip: true };
  const before = JSON.stringify(Object.assign({}, st, { at: 0 }));
  LAST.at = now; st.at = now;
  /* stuck burns already told once (Dec 16 2026). The first run after this change counts a stuck alert that is already out as told. */
  const known = st.known || (st.known = {});
  const d = await readBurns(opts.get, now, known);
  if (st.alerted && st.bad === "stuck" && !st.told) { const raw = judgeBurns(d, now); if (raw && raw.txs) for (const tx of raw.txs) known[tx] = 1; }
  st.told = 1;
  /* forget a told burn once it has left the mempool (confirmed or dropped); only on a full read */
  if (Array.isArray(d.waiting) && !d.waiting.partial) { const still = new Set(d.waiting.map(w => w.tx)); for (const tx of Object.keys(known)) if (!still.has(tx)) delete known[tx]; }
  const bad0 = judgeBurns(d, now, known), out = { bad: bad0 && bad0.code, sent: 0 };
  /* Dec 3 2026 replay audit (B4): a check that could not read the chain is not an all clear. With either check unread, nothing is
   * cleared; with both unread for BLIND_N checks in a row (30 min) the watch says it is blind instead of staying quiet. */
  const stuckRead = Array.isArray(d.waiting), quietRead = Array.isArray(d.rows) && !!d.real;
  /* blindSince is written once when the reads start failing and once when they come back (a counter written every check cost 144 KV writes a day) */
  if (!stuckRead && !quietRead) { if (!st.blindSince) st.blindSince = now; } else if (st.blindSince) delete st.blindSince;
  const blindMs = st.blindSince ? now - st.blindSince : 0;
  const bad = bad0 || (blindMs >= (BLIND_N - 1) * EVERY_MS - 60000 ? { code: "blind", text: "The burn watch could not read the chain for " + ago(blindMs + EVERY_MS) + " (the Counterparty nodes and mempool.space did not answer), so stuck or missing burns can't be seen right now." } : null);
  if (!bad && (!stuckRead || !quietRead)) { out.unread = true; if (JSON.stringify(Object.assign({}, st, { at: 0 })) !== before) { try { await store.put("bw:state", JSON.stringify(st)); out.saved = true; } catch (e) { } } return out; }
  out.bad = bad && bad.code;
  const send = async (text) => { for (const chat of await recipients(env, store)) { try { const r = await tg(env, "sendMessage", { chat_id: chat, text, disable_web_page_preview: true }); if (!r || r.ok !== false) out.sent++; } catch (e) { } } };
  const tell = (b) => { if (b.code === "stuck") { for (const tx of b.txs || []) known[tx] = 1; st.stuckAt = now; } };
  const once = (b) => b.code === "stuck" ? " (Told once: these burns won't be repeated; only new stuck burns will alert.)" : "";
  if (bad) {
    if (st.bad) st.seen = Math.min(CONFIRM, (st.seen || 0) + 1); else { st.seen = 1; st.since = now; }
    const changed = st.bad && st.bad !== bad.code; st.bad = bad.code;
    /* new stuck burns: at most one alert every 3 hours (a fee bug keeps making new ones) */
    const held = bad.code === "stuck" && st.stuckAt && now - st.stuckAt < REMIND_MS;
    if (st.seen >= CONFIRM && (!st.alerted || changed) && !held) { await send("🚨 XCPETS burns: " + bad.text + once(bad)); tell(bad); st.alerted = true; st.alertedAt = now; out.alert = true; }
    else if (st.alerted && now - st.alertedAt >= REMIND_MS && !held) { await send((bad.code === "stuck" ? "🚨 XCPETS burns, more stuck: " : "⏳ XCPETS burns, still happening (" + ago(now - st.since) + "): ") + bad.text + once(bad)); tell(bad); st.alertedAt = now; out.remind = true; }
  } else if (st.alerted && st.bad === "stuck" && Array.isArray(d.waiting) && (judgeBurns(d, now) || {}).code === "stuck") {
    /* the only stuck burns left were already told: go quiet without a false "confirming normally again" */
    st.bad = null; st.seen = 0; st.since = 0; st.alerted = false; st.alertedAt = 0; out.quietKnown = true;
  } else {
    if (st.alerted) { await send("✅ XCPETS burns are confirming normally again. The problem lasted about " + ago(now - st.since) + "."); out.clear = true; }
    st.bad = null; st.seen = 0; st.since = 0; st.alerted = false; st.alertedAt = 0;
  }
  if (JSON.stringify(Object.assign({}, st, { at: 0 })) !== before) { try { await store.put("bw:state", JSON.stringify(st)); out.saved = true; } catch (e) { out.saveError = String(e && e.message || e); } }
  return out;
}
