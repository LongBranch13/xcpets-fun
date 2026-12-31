#!/usr/bin/env node
/* HatchBot announcer (Nov 22 2026). Runs in GitHub Actions (.github/workflows/hatchbot.yml) every 10 minutes.
 * It replays the game from api/boot.json with this repo's rule scripts, finds the cool things that happened since the
 * last run and posts them to the XCPETS Telegram group. Read-only for the game: it never signs or burns anything.
 *
 *   node hatchbot/announce.js --state FILE            post new events (needs TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID)
 *   node hatchbot/announce.js --state FILE --dry      print what it would post, send nothing (--art-out DIR also saves the pictures)
 *   --no-art                                          text only, no pictures
 *   --pics DIR                                        also draw stills of the pets the Cloudflare bot may post about (DIR/p/<id>.png)
 *   node hatchbot/announce.js --post "text"           post one game update (the "Post update" button)
 *   node hatchbot/announce.js --update NAME            post the prepared series hatchbot/updates/NAME.json (text + pet pictures)
 *
 * The first run with no state file records everything that already happened and posts nothing.
 * Posts never contain wallet addresses or prices. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; }, has = k => A.includes(k);
const DRY = has('--dry'), STATE = opt('--state');
const TOKEN = process.env.TELEGRAM_BOT_TOKEN || '', CHAT = process.env.TELEGRAM_CHAT_ID || '';
const MAX_POSTS = 6; /* per run; anything beyond goes into one roundup post */
const n = x => Number(x).toLocaleString('en-US');
const TL = ['Common', 'Uncommon', 'Rare', 'Legendary'];

/* ---------------------------------------------------------------- XCPETS emoji (Nov 24 2026)
 * Pet names in posts end with their species' emoji ({pepe} tokens). HatchBot's XCPETS Emoji pack (hatchbot/stickers, workflow
 * telegram-packs) replaces the plain emoji with the pet's own pixel emoji wherever Telegram lets a bot use custom emoji: in a group
 * whose emoji pack is XCPETS Emoji, or anywhere once auto-config.json "custom_emoji" is true (bot owner has Telegram Premium). */
const PACK_ALL = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'stickers/pets.json'), 'utf8')).pets; } catch (e) { return []; } })();
const PACK_BY = {}; PACK_ALL.forEach(p => { if (p.look === 'no') PACK_BY[p.species] = p; });
let EMO = null; /* species -> custom_emoji_id when this chat shows HatchBot's custom emoji */
async function loadEmoji() {
  if (EMO || DRY || !TOKEN || !CHAT) return; EMO = {};
  try {
    const get1 = async (m, b) => (await (await fetch('https://api.telegram.org/bot' + TOKEN + '/' + m, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), signal: AbortSignal.timeout(20e3) })).json()); /* reads only, so a failed one is simply asked again (Nov 27 2026: one network blip turned the pixel emoji off for a whole series) */
    const get = async (m, b) => { for (let i = 0; ; i++) { try { return await get1(m, b); } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 4000 * (i + 1))); } } };
    const me = await get('getMe', {}), name = 'xcpets_emoji_by_' + (me.result && me.result.username);
    let on = false; try { on = JSON.parse(fs.readFileSync(path.join(__dirname, 'auto-config.json'), 'utf8')).custom_emoji === true; } catch (e) {}
    if (!on) { const c = await get('getChat', { chat_id: CHAT }); on = !!(c.ok && c.result.custom_emoji_sticker_set_name === name); }
    if (!on) return;
    const set = await get('getStickerSet', { name });
    if (set.ok) PACK_ALL.forEach((p, i) => { const st = set.result.stickers[i]; if (p.look === 'no' && st && st.custom_emoji_id) EMO[p.species] = st.custom_emoji_id; });
    console.log('XCPETS custom emoji on for ' + Object.keys(EMO).length + ' species');
  } catch (e) { console.log('custom emoji check failed: ' + (e && e.message) + (e && e.cause ? ' ' + (e.cause.code || e.cause.message) : '')); }
}
/** emo(text): {pepe} tokens -> { text, entities } (custom emoji where allowed, the plain emoji otherwise). */
function emo(text) {
  let out = '', last = 0, m; const entities = [], re = /\{([a-z]+)\}/g;
  while ((m = re.exec(text))) { const p = PACK_BY[m[1]]; if (!p) continue; out += text.slice(last, m.index); last = re.lastIndex; const ch = p.emoji[0];
    if (EMO && EMO[m[1]]) entities.push({ type: 'custom_emoji', offset: out.length, length: ch.length, custom_emoji_id: EMO[m[1]] }); out += ch; }
  out += text.slice(last);
  return { text: out, entities: entities.length ? entities : null };
}
const petEmoji = sp => (PACK_BY[sp] ? ' {' + sp + '}' : '');

/* ---------------------------------------------------------------- Telegram */
function clean(t) { return String(t).replace(/\b(bc1|tb1)[a-z0-9]{8,}\b/gi, 'a player').replace(/\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/g, 'a player'); }
/* Telegram calls that never got an answer (Nov 27 2026: update 1/4 of nov27-whats-new was lost). Node's fetch throws a TypeError
   ("fetch failed") with the reason in e.cause. When the connection was never made (DNS, refused, connect timeout, unreachable)
   Telegram never saw the request, so it is safe to wait and send again. Anything else (a reset or timeout after the upload)
   may have posted, so it is not resent (no double posts), but it is counted as a failure so the run goes red and a person checks. */
const NOT_SENT = /^(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|UND_ERR_CONNECT_TIMEOUT|UND_ERR_DNS)$/;
function neverSent(e) { const c = e && e.cause; return !!(c && (NOT_SENT.test(c.code || '') || (c.errors || []).some(x => NOT_SENT.test(x && x.code || '')))); }
function whyNot(e) { const c = e && e.cause; return (e && (e.name || e.message)) + (c ? ' ' + (c.code || c.message || '') : ''); }
let UNSURE = 0; /* posts that may or may not have landed: the run ends red so someone looks in the group */
/** tgFetch(method, opts): the fetch, with up to 4 resends when the request never left. Returns the response, or null when it is unknown whether it posted. */
async function tgFetch(method, mk) {
  for (let i = 0; ; i++) {
    try { return await fetch('https://api.telegram.org/bot' + TOKEN + '/' + method, mk()); }
    catch (e) {
      if (neverSent(e) && i < 4) { console.log('telegram ' + method + ' not sent (' + whyNot(e) + '): trying again in ' + (5 * (i + 1)) + ' s'); await new Promise(r => setTimeout(r, 5000 * (i + 1))); continue; }
      UNSURE++; console.log('::warning::telegram ' + method + ' no answer (' + whyNot(e) + '): it may have posted, so it is not sent again. Check the group.'); return null;
    }
  }
}
async function tg(method, body) {
  if (body.text) { const e = emo(body.text); body = Object.assign({}, body, { text: e.text }, e.entities ? { entities: e.entities } : {}); }
  if (DRY || !TOKEN || !CHAT) { console.log('--- ' + method + (DRY ? ' (dry)' : ' (no token/chat)') + '\n' + (body.text || body.caption || '')); return true; }
  for (let i = 0; i < 3; i++) {
    const r = await tgFetch(method, () => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ chat_id: CHAT }, body)), signal: AbortSignal.timeout(60e3) }));
    if (!r) return 'unsure';
    if (r.ok) return true;
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && j.parameters && j.parameters.retry_after) { await new Promise(res => setTimeout(res, (j.parameters.retry_after + 1) * 1000)); continue; }
    console.log('telegram ' + method + ' failed ' + r.status + ' ' + (j.description || '')); return false;
  }
  return false;
}
const say = text => tg('sendMessage', { text: clean(text), disable_web_page_preview: true });
/* Posts with a picture (Nov 23 2026): the pet drawn by the site's own renderer, as a short GIF for big moments (hatchbot/art.js).
 * A file upload (multipart), so Telegram never fetches anything from us. Any drawing or upload problem falls back to the plain text post. */
const ART_OUT = opt('--art-out'), NO_ART = has('--no-art');
/* Drawing GIFs is slow; past this point in a run, posts go out as text so the run finishes well inside the workflow's 15 minutes. */
const T_START = Date.now(), ART_BUDGET_MS = 7 * 60e3;
/* formBody(fields, field, file, name): a multipart body built by hand. Not FormData (Nov 26 2026): FormData turns every \n in a
   text field into \r\n, so each line break before a custom-emoji entity shifted its offset by one and Telegram refused the
   caption ("entity ... ends in a middle of a UTF-16 symbol"): the Legendary Mix picture fell back to plain text. */
function formBody(fields, field, file, name) {
  const b = '----xcpets' + Date.now().toString(36) + Math.random().toString(36).slice(2), parts = [];
  for (const k of Object.keys(fields)) parts.push(Buffer.from('--' + b + '\r\nContent-Disposition: form-data; name="' + k + '"\r\n\r\n' + String(fields[k]) + '\r\n', 'utf8'));
  parts.push(Buffer.from('--' + b + '\r\nContent-Disposition: form-data; name="' + field + '"; filename="' + String(name).replace(/["\r\n]/g, '') + '"\r\nContent-Type: application/octet-stream\r\n\r\n', 'utf8'), Buffer.from(file), Buffer.from('\r\n--' + b + '--\r\n', 'utf8'));
  return { body: Buffer.concat(parts), type: 'multipart/form-data; boundary=' + b };
}
async function tgFile(method, field, file, name, caption) {
  const ce = emo(caption); caption = ce.text;
  if (DRY || !TOKEN || !CHAT) { if (ART_OUT) { fs.mkdirSync(ART_OUT, { recursive: true }); const f = path.join(ART_OUT, String(++tgFile.n).padStart(2, '0') + '-' + name); fs.writeFileSync(f, file); console.log('--- ' + method + ' ' + f); } else console.log('--- ' + method + ' (' + file.length + ' bytes)'); console.log(caption); return true; }
  for (let i = 0; i < 3; i++) {
    const fb = formBody(Object.assign({ chat_id: CHAT, caption }, ce.entities ? { caption_entities: JSON.stringify(ce.entities) } : {}), field, file, name);
    const r = await tgFetch(method, () => ({ method: 'POST', headers: { 'content-type': fb.type }, body: fb.body, signal: AbortSignal.timeout(120e3) }));
    if (!r) return 'unsure';
    if (r.ok) return true;
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && j.parameters && j.parameters.retry_after) { await new Promise(res => setTimeout(res, (j.parameters.retry_after + 1) * 1000)); continue; }
    console.log('telegram ' + method + ' failed ' + r.status + ' ' + (j.description || '')); return false;
  }
  return false;
}
tgFile.n = 0;
/* POST AT BLOCK (Dec 3 2026: the 978,570 launch post sat ~1 h behind CI because a prepared update only posts from main, and it could
   only be merged once Jake approved it at launch time). An update file may carry "atBlock": N. It is merged ahead of time and the
   regular run posts it itself, once, at the first run whose replay tip is N or later (key 'update-at:<name>' in HatchBot's memory).
   A file found more than UPDATE_LATE blocks after its block is never posted late (a stale launch post is worse than none);
   the run logs it. Hand posting (--update) refuses such a file, so it can't go out twice. */
const UPDATE_LATE = 72;
function dueUpdates(dir, tip, seen) {
  const out = []; let names = [];
  try { names = fs.readdirSync(dir).filter(f => /\.json$/.test(f)).sort(); } catch (e) { return out; }
  for (const f of names) {
    let U; try { U = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { console.log('update ' + f + ' unreadable: ' + e.message); continue; }
    const at = U && Number(U.atBlock), name = f.replace(/\.json$/, ''), key = 'update-at:' + name;
    if (!(at > 0) || seen.has(key) || tip < at) continue;
    if (tip > at + UPDATE_LATE) { console.log('update ' + name + ' was due at block ' + at + ', now ' + tip + ': too late, not posted'); continue; }
    const posts = (U.posts || []).filter(x => x && x.text);
    if (!posts.length || posts.some(x => /\{[A-Z_]+\}/.test(x.text))) { console.log('update ' + name + ': no posts or an unfilled placeholder, not posted'); continue; }
    out.push({ name, key, at, posts });
  }
  return out;
}

/* Jake's memes on update posts (Dec 4 2026, "use the memes in my ALLMEMES folder for hatchbot update posts"): hatchbot/meme-moods.json sorts
 * them by mood (pictures in hb-memes/). A prepared series post takes "meme": a mood, a file under hb-memes/, or false for none (default: a
 * fresh "update" meme, never the same one twice in a series); a typed update takes --meme MOOD|FILE|none. A post that fits a photo caption
 * goes out as the picture (uploaded, nothing for Telegram to fetch); a longer one keeps its text and shows the meme as a large preview on top. */
const MEMES = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'hatchbot', 'meme-moods.json'), 'utf8')); } catch (e) { return null; } })();
function memePick(spec, seed, used) {
  if (spec === false || spec === 'none' || !MEMES || !MEMES.moods) return null;
  const s = spec == null || spec === true || spec === '' ? 'update' : String(spec);
  if (/\.png$/i.test(s)) return /^[A-Za-z0-9][A-Za-z0-9._\/-]*\.png$/.test(s) && !s.includes('..') && fs.existsSync(path.join(ROOT, 'hb-memes', s)) ? s : null;
  const pool = MEMES.moods[s] || MEMES.moods.update || [], fresh = pool.filter(f => !(used && used.has(f))), list = fresh.length ? fresh : pool;
  if (!list.length) return null;
  const f = list[h32(String(seed)) % list.length]; if (used) used.add(f); return f;
}
async function postMeme(file, text) {
  if (text.length <= 1000) return tgFile('sendPhoto', 'photo', fs.readFileSync(path.join(ROOT, 'hb-memes', file)), path.basename(file), text);
  return tg('sendMessage', { text, link_preview_options: { url: (MEMES.base || 'https://xcpets.fun/hb-memes/') + file, prefer_large_media: true, show_above_text: true } });
}
async function post(ev, ctx, w) {
  const text = clean(ev.text);
  if (ev.art && ctx && !NO_ART && text.length <= 1000 && Date.now() - T_START < ART_BUDGET_MS) {
    let a = null; try { a = require('./art.js').event(ctx, w, ev.art); } catch (e) { console.log('art skipped for ' + ev.key + ': ' + (e && e.message)); }
    if (a) { const ok = a.type === 'photo' ? await tgFile('sendPhoto', 'photo', a.file, a.name, text) : await tgFile('sendAnimation', 'animation', a.file, a.name, text); if (ok) return true; }
  }
  if (ev.meme) { console.log('meme: hb-memes/' + ev.meme); const ok = await postMeme(ev.meme, text); if (ok) return ok; }
  return say(text);
}

/* ---------------------------------------------------------------- replay */
function engine() {
  const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/block-hashes.js'];
  const store = {}, ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' },
    setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')) };
  win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
  win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  for (const f of SCRIPTS) {
    if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};', ctx); continue; }
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}
function replay() {
  const ctx = engine(), V = ctx.V2Rules, boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
  const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
  const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
  const w = V.replay(rows, hashes, [], { tip: boot.tip, live: ctx.LiveEngine.RealCore, dex: boot.dex });
  return { V, w, tip: boot.tip, ctx };
}

/* ---------------------------------------------------------------- events */
function petName(w, id, V) { const p = w.byId[id]; if (!p) return '#' + id;
  let sp = p.species; try { sp = (V.petSpeciesLabel ? V.petSpeciesLabel(p) : V.speciesLabel(p.species)); } catch (e) {}
  return (p.name || 'Pet') + ' #' + id + (sp ? ' the ' + sp : '') + petEmoji(p.species); }
const link = id => 'xcpets.fun/pet.html?id=' + id;
const isMythic = p => !!p && (p.mythicCare || p.stage >= 5);
/* Same moment, new words (Dec 3 2026 audit): zombie raises and Resurrections are most of HatchBot's posts, and each kind had ONE line,
   so the group read the exact same sentence several times a day. vary(key, lines) picks one line per event from its key, so a
   rerun of the same event always picks the same line (no new text = no double post past the `sent` check). */
function h32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const vary = (key, lines) => lines[h32(String(key)) % lines.length];

/* Community pet hand-off posts (Nov 24 2026): the log kind each community pet's Cold Storage writes (V2Rules COMMUNITY_HANDOFF), and the line for the pet that takes over. */
const COLD_POST = { homercold: { id: 'homer', name: 'Homer Pepe', emoji: '🍩', eggs: 'Homer Pepe', banner: 'HOMER PEPE IS MYTHIC' },
  rabbitcold: { id: 'rabbit', name: 'The White Rabbit', emoji: '🐇⌚', eggs: 'White Rabbit', banner: 'WHITE RABBIT IS MYTHIC' },
  groypcold: { id: 'groyper', name: 'Groyper', emoji: '🐸', eggs: 'Groyper', banner: 'GROYPER IS MYTHIC' } };
const COLD_POST_NEXT = { rabbit: '🐇 The White Rabbit is the new community pet. Every burn feeds him. Follow him down.', groyper: '🐸 GROYPER floats in on a lily pad: he is community pet #7. Every burn feeds him. Comfy. Smug. Ours.' };
/* Every event has a stable key, the block it happened at and its text. Old keys are never posted twice. */
function collect(V, w, tip, from) {
  const out = [], add = (key, at, text, prio, art) => out.push({ key, at, text, prio: prio || 1, art: art || null });
  /* 1) log lines worth a post */
  (w.log || []).forEach(x => { if (!x || x.block <= from) return; const m = String(x.msg || ''), id = (m.match(/#(\d+)/) || [])[1], k = x.kind + '-' + (x.tx || '') + '-' + x.block + '-' + (id || '');
    if (x.kind === 'raise') { const pw = (m.match(/\(([\d.]+) times/) || [])[1], P0 = petName(w, +id, V), at = pw ? ' at ' + pw + ' times its death power' : '';
      add(k, x.block, vary(k, ["🧟 IT'S ALIVE. " + P0 + ' just CLAWED its way out of the grave' + at + '. Some come back wrong. This one came back hungry. Guard your Mythics. 💀',
        '⚰️ The dirt moved. ' + P0 + ' is back on its feet' + at + '. It remembers who let it starve. 🧟',
        '🧟 Grave empty. ' + P0 + ' rose' + at + '. Somebody let it starve once. It took that personally. 💀',
        '🪦➡️🧟 ' + P0 + ' declined to stay dead' + at + '. Lock your doors. Count your Mythics. 👀']) + '\n' + link(id), 3, { kind: 'rise', id: +id, mythic: /Mythic zombie/.test(m) }); }
    else if (x.kind === 'lazarus') { const P0 = petName(w, +id, V); /* SPECIAL CROSSES: a God x zombie egg's one free rise */
      add(k, x.block, vary(k, ['✝️🧟 LAZARUS. ' + P0 + ' died... and got back up by itself. A God touched its parents. Death said no. 💀',
        '⚰️ ' + P0 + ' was buried an hour ago. The grave is already empty. That is what a God x zombie egg does. 🧟']) + '\n' + link(id), 3, { kind: 'rise', id: +id, mythic: false }); }
    else if (x.kind === 'resurrect') { /* the rules log a failed try under the same kind ("...turned to dust forever"), so read the outcome */
      if (/failed|dust/i.test(m)) add(k, x.block, vary(k, ['💨 ' + petName(w, +id, V) + ' almost came back. The Resurrection FAILED. Dust forever. The grave does not negotiate. F. 🪦',
        '🪦 Resurrection FAILED. ' + petName(w, +id, V) + ' is dust now. Not a grave. Dust. Press F. 💨',
        '💨 The altar said no. ' + petName(w, +id, V) + ' crumbled mid-prayer. Some doors only open once. 🪦']) + '\n' + link(id), 3, { kind: 'dust', id: +id });
      else if (/ALIVE again/.test(m)) add(k, x.block, vary(k, ['😇 ' + petName(w, +id, V) + ' is ALIVE again, halo and all. Death tried. Death lost. 🗿✨',
        '✨ RESURRECTED. ' + petName(w, +id, V) + ' walked out of the cemetery with a halo. Death is a suggestion. 🗿',
        '😇 ' + petName(w, +id, V) + ' just came back from the other side. Clean. Alive. Smug about it. ✨']) + '\n' + link(id), 4, { kind: 'miracle', id: +id }); }
    else if (x.kind === 'unleash') add(k, x.block, vary(k, ['🩸 UNLEASHED. Zombie ' + petName(w, +id, V) + ' is STARVING and off the leash. In 6 blocks it eats one of its owner\'s Mythics. Nobody is coming to save them. 🏃💨',
        '🩸 The leash snapped. Zombie ' + petName(w, +id, V) + ' is starving, and in 6 blocks it eats one of its owner\'s Mythics. Tick tock. ⏳',
        '🧟🩸 OFF THE LEASH. ' + petName(w, +id, V) + ' smells a Mythic. 6 blocks until dinner. Its owner is the menu. 🍽️']) + '\n' + link(id), 4, { kind: 'rage', id: +id });
    else if (x.kind === 'mgmeal') { const ids = (m.match(/#(\d+)/g) || []).map(s => +s.slice(1)); add(k, x.block, vary(k, ['💜 DEVOURED. Zombie ' + petName(w, ids[0], V) + ' just ate the Mythic ' + petName(w, ids[1], V) + '. The zombie is cured forever. The Mythic rests in a Mythic grave, waiting for a seance. Some graves do not stay closed. 👻',
        '💜🍽️ A MYTHIC GOT EATEN. ' + petName(w, ids[0], V) + ' finished ' + petName(w, ids[1], V) + ' and is cured for good. The Mythic waits in a Mythic grave. Seances exist. Just saying. 👻',
        '💜 Dinner is served. Zombie ' + petName(w, ids[0], V) + ' ate the Mythic ' + petName(w, ids[1], V) + ' and walked away cured. Mythic graves are never really closed. 👻']) + '\n' + link(ids[1]), 5, { kind: 'devour', ids: ids.slice(0, 2) }); }
    else if (x.kind === 'hunt' && /won|defeated|beat/i.test(m)) add(k, x.block, '⚔️ ZOMBIE HUNT. ' + clean(m).slice(0, 200) + ' The hunter eats tonight. 🎯', 2, { kind: 'banner', top: 'ZOMBIE HUNT!', bottom: 'THE HUNTER WINS', color: 'green' });
    else if (x.kind === 'breed') { const egg = (m.match(/Egg #(\d+)/) || [])[1]; const ids = (m.match(/#(\d+)/g) || []).map(s => +s.slice(1));
      const big = ids.slice(0, 2).some(i => w.byId[i] && ((w.byId[i].tier | 0) >= 3 || isMythic(w.byId[i])));
      if (big) { add(k, x.block, '', 2); out[out.length - 1].motel = { ids: ids.slice(0, 2), egg: egg ? +egg : null }; } } /* held for the Motel roundup (motelRoundup) */
    else if (x.kind === 'breedReq') { const ids = (m.match(/#(\d+)/g) || []).map(s => +s.slice(1)); /* breed-ask ping (Jake chose Dec 6 2026, "All three"): an ask waits for the partner's owner; it rides in the next Motel roundup, never its own post */
      if (ids.length >= 2) { add(k, x.block, '', 1); out[out.length - 1].motel = { ask: true, ids: ids.slice(0, 2) }; } }
    else if (COLD_POST[x.kind]) { const P = COLD_POST[x.kind], tot0 = (m.match(/\((\d+) burned\)/) || [])[1], tot = tot0 && Number(tot0).toLocaleString('en-US'), cur = w.community && w.community.current, nx = cur && cur !== P.id && COLD_POST_NEXT[cur]; /* community pet -> Cold Storage (Nov 24 2026: the hand-off used to post nothing) */
      add(k, x.block, '🧊 MYTHIC. ' + P.name + ' just hit Mythic' + (tot ? ' with ' + tot + ' XCPETS burned by the community' : '') + ' and went into COLD STORAGE. ' + P.emoji + '\nWe raised a legend together. Other games could never. 💪\n🥚 ' + P.eggs + ' eggs now hatch (1 in 777) and can breed.\n✂️ Burn costs halve 6 blocks from now.' + (nx ? '\n' + nx : '') + '\nxcpets.fun', 5, { kind: 'banner', top: 'COLD STORAGE!', bottom: P.banner, color: 'cyan' }); Object.assign(out[out.length - 1], { moment: 'cold-' + x.block, lead: true }); }
    else if (x.kind === 'grant' && /^XCPETS:raisers:/.test(x.tx || '')) add(k, x.block, '🎁 RAISER PRIZES. ' + clean(m) + '. The ones who fed him got paid in gear. Check your stash. 🗿\nxcpets.fun', 4, { kind: 'banner', top: 'RAISER PRIZES!', bottom: 'THANKS FOR FEEDING HIM', color: 'gold' }),
      Object.assign(out[out.length - 1], { moment: 'cold-' + x.block, brief: '🎁 Raiser prizes paid: ' + clean(m) + '. Check your stash. 🗿' }); /* same block as its pet's Cold Storage: one post (Dec 7 2026) */
    else if (x.kind === 'crumble' && x.gone) { let sp = x.species || ''; try { sp = V.speciesLabel(x.species); } catch (e) {} /* the pet left the world (crumble = gone forever), so its name comes from the log line */
      add(k, x.block, '💨 GONE FOREVER. Zombie ' + (x.name || 'Pet') + ' #' + x.petId + (sp ? ' the ' + sp : '') + petEmoji(x.species) + vary(k, [' went unfed and crumbled to dust. No grave. No seance. No coming back. Feed your zombies, or learn the hard way. 🪦', ' starved one time too many and turned to dust. Not dead. GONE. Feed your zombies. 🪦', ' crumbled. No grave, no seance, no sequel. Zombies eat or zombies go. 💨']), 3); }
    else if (x.kind === 'loot' && (x.prize === 'lucky' || x.prize === 'golden') && x.petId) add(k, x.block, (x.prize === 'lucky' ? '💎 LUCKY EGG! ' : '🌟 GOLDEN EGG! ') + 'Someone cracked their Daily Loot chest' + (x.chest ? ' on day ' + x.streak + ' of their streak' : '') + ' and pulled ' + petName(w, x.petId, V) + '. Show up every day. The chest remembers who does. 🎁\n' + link(x.petId), x.prize === 'lucky' ? 4 : 2, { kind: 'banner', top: x.prize === 'lucky' ? 'LUCKY EGG!' : 'GOLDEN EGG!', bottom: 'DAILY LOOT', color: 'gold' }); /* DAILY LOOT jackpots (Lucky ~1 in 100 claims always posts; Golden is small news, capped) */
    else if (x.kind === 'warage' && x.war) { const S = x.war.side === 'L' ? 'LIGHT' : 'DOOM', extra = clean(m).split(' · ').slice(1, -1).join('. '), nx = (m.match(/Age (\d+) \(([^)]+)\) begins/) || []);
      add(k, x.block, (x.war.side === 'L' ? '😇⚔️ ' : '😈🔥 ') + 'THE ' + S + ' WINS AGE ' + x.war.age + ' OF THE ETERNAL WAR. ' + (extra ? extra + '. ' : '') + '\nTECHNOPEPE: "' + vary(k, ['The gate falls. Write it in the chain.', 'An Age ends. The war does not.', 'I have seen every block, anon. This one I will remember.']) + '"' + (nx[1] ? '\nAge ' + nx[1] + ' (' + nx[2] + ') begins now. Pick a side.' : '') + '\nxcpets.fun/war.html', 4,
        { kind: 'banner', top: S + ' WINS AGE ' + x.war.age, bottom: 'THE ETERNAL WAR', color: x.war.side === 'L' ? 'gold' : 'red' }); } /* ETERNAL WAR: an Age win is history (a few a week at most) */
    else if (x.kind === 'mzfull') add(k, x.block, vary(k, ['💀 FULL POWER. ' + petName(w, +id, V) + ' just maxed out its zombie power. Absolutely jacked. Nobody is safe. 🧟', '💀💪 MAXED. Zombie ' + petName(w, +id, V) + ' hit full power. It does not get stronger. It does not need to. 🧟', '🧟 ' + petName(w, +id, V) + ' is at FULL zombie power. Rotting on the outside, absolutely jacked on the inside. 💀']) + '\n' + link(id), 3, { kind: 'rage', id: +id, color: 'green' });
  });
  /* 1b) FERAL zombies (Jake chose Dec 6 2026, HatchBot moments "All three"): a zombie its owner stopped feeding turns feral (only hunters can fight it)
     and crumbles to dust later. The rules set p.feral from the zombie's clocks (cemLive via _liveAt), so read it at the tip; the turn block is
     z.feralAt, which keys the post (one per turn; fed and starved again = a new turn). Small news: inside capSmall's 8/day, 3/hour. */
  const CZ = w.cem && w.cem.zombies;
  if (CZ && CZ.length && V && V._liveAt) { const done = {}; CZ.forEach(id => { const p = w.byId[id], z = p && p.zombie; if (!z || z.end || done[id] || p.released || p.community) return; done[id] = 1;
    try { V._liveAt(w, p, tip); } catch (e) { return; } const fa = z.feralAt; if (!p.feral || fa == null || fa <= from || fa > tip) return;
    const kk = 'feral-' + id + '-' + fa, P0 = petName(w, id, V);
    add(kk, fa, vary(kk, ['🧟🔪 FERAL. ' + P0 + ' went too long without a meal and snapped. It fights nobody now. Only hunters. Open season, anon. 🎯',
      '🎯 OPEN SEASON. Zombie ' + P0 + ' went FERAL. Starving, unhinged, huntable. First hunter to land it eats. 🧟',
      '🧟 Nobody fed ' + P0 + '. Now it is FERAL and fair game for every zombie hunter in the swamp. Feed it or lose it. 🔪']) + '\n' + link(id), 2, { kind: 'rage', id, color: 'green' }); }); }
  /* 2a) mutants (weird-looks-1128): about 1 in 100 breeds (1 in 5 for a Jackpot Egg), only 5 in the whole game by Nov 28 2026, so every one posts (prio 4).
     Twins that both mutate post once. */
  (w.pets || []).forEach(p => { if (!p || !p.mutation || !(p.hatchBlock > from) || p.hatchBlock > tip || p.dead || p.released) return; const tw = p.twinOf != null && w.byId[p.twinOf];
    if (tw && tw.mutation && tw.id < p.id) return; let lab = p.mutation.kind === 'glitch' ? 'Glitch mutation' : 'mutation'; try { if (V.mutationLabel) lab = V.mutationLabel(p.mutation); } catch (e) {}
    const both = tw && tw.mutation, odds = p.jackpot ? 'a Jackpot Egg (1 in 5)' : 'a breed (about 1 in 100)';
    add('mutant-' + p.id, p.hatchBlock, '🧬 MUTATION!! ' + petName(w, p.id, V) + (both ? ' and its twin ' + petName(w, tw.id, V) + ' both' : '') + ' hatched with a ' + lab.replace(/^\w/, c => c.toLowerCase()) + ' out of ' + odds + '. ' + (p.mutation.kind === 'glitch' ? 'The pixels are BROKEN and it loves it. Built different. 👾' : 'A colour no other pet has. Nobody else gets this one. 🎨') + '\n' + link(p.id), 4, { kind: 'hatch', id: p.id }); });
  /* 2a2) breed mutants + Shiny Legendaries (Dec 3 2026, Jake: "Looks only, no stats" and "1 in 200 hatch Shiny"). A mutant (1 in 25 breeds, a few a
     week) posts at prio 4 like the other mutants. Shinies: about 1 in 200 Legendaries, so a busy box day makes 10-20 of them: prio 2, inside the small-news
     caps (8/day, 3/hour), so they never flood the chat. */
  (w.pets || []).forEach(p => { if (!p || !(p.hatchBlock > from) || p.hatchBlock > tip || p.dead || p.released || !p.art) return;
    const rh = p.art.rareHatch;
    if (rh && rh.origin === 'mutation') { const nm = rh.kind;
      add('bmut-' + p.id, p.hatchBlock, '🧬 BREED MUTATION! ' + petName(w, p.id, V) + ' came out of the Motel ' + String(nm).replace(/-/g, ' ').toUpperCase() + '. 1 in 25 breeds does this. Same stats, way weirder. 🌀\n' + link(p.id), 4, { kind: 'hatch', id: p.id }); }
    else if (rh && rh.origin === 'special') { /* a special pet from an egg that also hatched weird (Dec 31 2026): a few a month */
      add('wspec-' + p.id, p.hatchBlock, '🌀 WEIRD SPECIAL! ' + petName(w, p.id, V) + ' hatched ' + (rh.kind === 'wrong-egg' ? 'out of the WRONG EGG. It looked like a normal ' + V.speciesLabel(rh.expected) + ' egg. It was not' : String(rh.kind).replace(/-/g, ' ').toUpperCase()) + '. Only 1 in ' + (V.WEIRD_SPECIAL_ODDS || 776) + ' special pets does this. Same stats, way weirder. 👁️\n' + link(p.id), 4, { kind: 'hatch', id: p.id }); }
    else if (p.art.shiny) add('shiny-' + p.id, p.hatchBlock, '✨ SHINY! ' + petName(w, p.id, V) + ' hatched as a SHINY Legendary. 1 in 200. It sparkles. You do not. ✨\n' + link(p.id), 2, { kind: 'hatch', id: p.id }); });
  /* 2) Legendary hatches: no posts since Nov 25 2026 (Jake: "Legendary haul can go"). Legendaries are common now (4,566 of the
     57,185 pets born on Nov 24 2026), so they were a third of HatchBot's ~90 posts a day. Season legends below still post. */
  /* Chip damage is floor(burn x CHIP_PCT%) (js/v2-rules.js raidChip), so a burn under 100 / CHIP_PCT XCPETS does 0 damage: after the
     3rd halving one breed (16.875) and a one-pet feed (8.625) never hit. Never write "every feed, breed and hatch hits it" (Nov 29 2026). */
  const chipLine = V2 => { const pct = (V2.RAID && V2.RAID.CHIP_PCT) || 2; return 'Feeds, breeds and hatches of ' + Math.ceil(100 / pct) + '+ XCPETS chip it too (' + pct + '% of the burn).'; };
  /* 2b) raids: boss appears, HP milestones (50%, 25%, 10%), defeated or escaped */
  (w.raids || []).forEach(R => { const B = V.raidBossById ? V.raidBossById(R.boss) : null, nm = B ? B.name : 'The boss', url = '\nxcpets.fun/raid.html', f = n => Number(n).toLocaleString('en-US'), art = B && B.art, ra = o => Object.assign({ kind: 'raid', art, bottom: nm }, o);
    const kx = R.boss === 'krampus'; /* Kekmas boss (Dec 1 2026): his own lines, and his loot is named so players know what they're fighting for */
    if (kx && R.open > from && R.open <= tip) add('raid-open-' + R.n, R.open, '🎅🔥 KRAMPUS IS HERE. 🔥🎅 The Kekmas boss crawled out of the chimney with ' + f(R.hp) + ' HP. Hit him once: SANTA HAT. Top 10 hitters: a LUMP OF COAL. "coal for your booty hole. it\'s over." 3 days. Real ones show up. ⚔️' + url, 5, ra({ phase: 'open', bottom: 'KRAMPUS: ' + f(R.hp) + ' HP' }));
    else if (R.open > from && R.open <= tip) add('raid-open-' + R.n, R.open, '👹 RAID BOSS INCOMING. ' + nm + ' just showed up with ' + f(R.hp) + ' HP. 3 days to put it down.' + (R.v2 ? ' ' + chipLine(V) : '') + ' Bring your strongest. ⚔️' + url, 4, ra({ phase: 'open', bottom: nm + ': ' + f(R.hp) + ' HP' }));
    const live = R.killBlock == null && tip <= R.end, pct = R.hp ? R.left / R.hp * 100 : 100;
    /* only the DEEPEST mark crossed posts (Dec 3 2026 audit): a run that saw the boss go from 60% to 8% used to post HALFWAY, BLEEDING
       and FINISH HIM at once, all saying "8%". The shallower marks ride along as keys, so they never post later either. */
    const crossed = [50, 25, 10].filter(m => pct <= m), deep = crossed[crossed.length - 1];
    if (live) crossed.filter(m => m === deep).forEach(m => { if (pct <= m) add('raid-hp-' + R.n + '-' + m, tip, (m === 10 ? '🩸 FINISH HIM. ' : m === 25 ? '🔥 IT\'S BLEEDING. ' : '⚔️ HALFWAY. ') + nm + ' is down to ' + Math.max(1, Math.ceil(pct)) + '% HP (' + f(R.left) + ' left). ' + f(R.end - tip + 1) + ' blocks to finish it. It knows. 💪' + url, m === 10 ? 4 : 3, ra({ phase: 'hit', pct: pct / 100, bottom: Math.max(1, Math.ceil(pct)) + '% HP LEFT' })); out[out.length - 1].keys = crossed.filter(x => x !== m).map(x => 'raid-hp-' + R.n + '-' + x); });
    if (R.killBlock != null && R.killBlock > from) { const who = R.killPet != null ? petName(w, R.killPet, V) : 'a community burn'; add('raid-kill-' + R.n, R.killBlock, (kx ? '🎅💥 KRAMPUS IS DEFEATED. The killing blow came from ' + who + '. Every hitter gets a SANTA HAT, the top 10 get a LUMP OF COAL (Naughty List set). Merry Kekmas, swamp. 🎄 Loot lands in 6 blocks.' : '💥💥 ' + nm + ' IS DEFEATED. The killing blow came from ' + who + '. It never stood a chance. 🗿🏆 Rewards count in 6 blocks.') + url, kx ? TOP : 5, ra({ phase: 'kill' })); }
    if (R.result === 'escaped' && R.decided != null && R.decided > from && (R.order.length || R.chipTotal)) add('raid-esc-' + R.n, R.decided, '💨 ' + nm + ' RAN with ' + f(R.left) + ' HP left. They always run. It will be back. Next boss in a few days. 👀' + url, 2, ra({ phase: 'escape', pct: R.hp ? R.left / R.hp : 0.2 })); });
  /* 2b2) TOP BURNER 1 OF 1s: no post of their own (Jake Dec 2 2026: "one big post when it's all done", sent by hand) */
  /* 2c) seasons: legend pulls, egg supply milestones, the season result */
  /* season opening (Dec 2 2026: a new season started with no post at all; Season 1 opens at block 979,058) */
  try { const S0 = V.seasonAt && V.seasonAt(tip); if (S0 && S0.start > from && S0.start <= tip) add('season-open-' + S0.n, S0.start, (S0.id === 'kekmas' ? '🎄❄️ KEKMAS IS HERE. SEASON 1 HAS BEGUN. ❄️🎄\n690 Frozen Eggs' + (V.SEASON && V.SEASON.DRIP_DAY && V.seasonDripOn && V.seasonDripOn(S0.start) ? ', ' + V.SEASON.DRIP_DAY + ' a day, ' + V.SEASON.WALLET_DAY + ' per player a day' : '') + '. Hidden inside: ONE Santa Claus (1 of 1), 5 Snowmen, 5 Softwar Reindeer and 5 Mine Rats. When the eggs are gone, they are gone. 🥚🔒\nSome of those eggs are not what they look like. Go find Santa. 🎅' : '🏁 SEASON ' + S0.n + ' HAS BEGUN. ' + (V.SEASON ? V.SEASON.SUPPLY : 690) + ' season eggs, a new trait, new rewards. When they are gone, they are gone. 🥚🔥') + '\nxcpets.fun', TOP, { kind: 'banner', top: S0.id === 'kekmas' ? 'KEKMAS IS HERE!' : 'SEASON ' + S0.n + '!', bottom: 'SEASON ' + S0.n + ' HAS BEGUN', color: S0.id === 'kekmas' ? 'red' : 'gold' }); } catch (e) { console.log('season open skipped: ' + e.message); }
  Object.values(w.seasons || {}).forEach(Z => { const sup = V.SEASON ? V.SEASON.SUPPLY : 690, url = '\nxcpets.fun';
    /* Kekmas finds (Season 1, Jake Dec 1 2026): every one of the 16 posts (prio 4-5, BIG, so caps never drop them) with how many of its kind are still frozen */
    const KP = V.KX_PETS || {}, seen = {};
    (Z.found || []).map(id => w.byId[id]).filter(Boolean).sort((a, b) => a.hatchBlock - b.hatchBlock || a.id - b.id).forEach(p => { const k = p.kekmasFind, K = KP[k]; if (!K) return; seen[k] = (seen[k] || 0) + 1; if (!(p.hatchBlock > from)) return;
      const left = K.n - seen[k], plural = K.label === 'Mine Rat' ? 'Mine Rats' : K.label === 'Snowman' ? 'Snowmen' : K.label + (/s$/.test(K.label) ? '' : 's');
      const text = k === 'santa' ? '🎅🎅 SANTA HAS BEEN FOUND!! The one and only Santa Claus (1 of 1) just came out of a Frozen Egg: ' + petName(w, p.id, V) + '. Somebody is built different. Feed him to hatch him. 🎁\n' + link(p.id)
        : (k === 'snowman' ? '☃️' : k === 'softreindeer' ? '💀🦌' : '🐀⛏️') + ' A ' + K.label.toUpperCase() + ' HAS BEEN FOUND! ' + petName(w, p.id, V) + ' came out of a Frozen Egg. ' + (left ? left + ' ' + (left === 1 ? K.label : plural) + ' still frozen. Still out there. ❄️' : 'That was the last ' + K.label + '. Gone. 🔒') + '\n' + link(p.id);
      add('kekmas-find-' + p.id, p.hatchBlock, text, k === 'santa' ? 5 : 4, { kind: 'hatch', id: p.id, top: k === 'santa' ? 'SANTA FOUND!' : K.label.toUpperCase() + ' FOUND!' }); });
    (Z.legends || []).forEach(id => { const p = w.byId[id]; if (p && p.kekmasFind) return; /* Santa is Season 1's legend: posted above, not as a 1 in 690 pull */ if (p && p.hatchBlock > from) add('season-legend-' + id, p.hatchBlock, '👑 SEASON LEGEND!! ' + petName(w, id, V) + ' hatched from a Season ' + Z.n + ' egg. A 1 in ' + (V.SEASON ? V.SEASON.LEGEND_ODDS : 690) + ' pull. Some people just have it. 🗿\n' + link(id), 5, { kind: 'hatch', id, top: 'SEASON LEGEND!' }); });
    if (!Z.settled) [[sup / 2, '50'], [sup * 3 / 4, '75'], [sup - 10, 'last10'], [sup, 'soldout']].forEach(([n, k]) => { if (Z.sold >= n) add('season-supply-' + Z.n + '-' + k, tip, k === 'soldout' ? '🚨 SOLD OUT. All ' + sup + ' Season ' + Z.n + ' eggs are GONE. Breeding is the only way to get the trait now. You were early or you were not. 🥚🔒' + url : k === 'last10' ? '⏳ LAST CALL. Only ' + (sup - Z.sold) + ' Season ' + Z.n + ' eggs left. Then never again. 🏃' + url : '🥚 GOING FAST. ' + (sup - Z.sold) + ' of ' + sup + ' Season ' + Z.n + ' eggs left. 🔥' + url, k === 'soldout' ? 5 : 3,
      { kind: 'banner', top: k === 'soldout' ? 'SOLD OUT!' : k === 'last10' ? 'LAST CALL!' : 'GOING FAST!', bottom: k === 'soldout' ? 'ALL ' + sup + ' SEASON ' + Z.n + ' EGGS ARE GONE' : (sup - Z.sold) + ' SEASON ' + Z.n + ' EGGS LEFT', color: k === 'soldout' ? 'red' : 'gold' }); });
    if (Z.settled && Z.decided > from) { const ch = (Z.champions || []).map((a, i) => ['🥇', '🥈', '🥉'][i] + ' ' + clean(a) + ' (' + Z.pts[a] + ' pts)').join('  '); add('season-end-' + Z.n, Z.decided, '🏆🏆 SEASON ' + Z.n + ' IS OVER. ' + Object.keys(Z.tiers || {}).length + ' players reached a reward tier, ' + Z.sold + ' season eggs hatched.' + (ch ? '\nChampions: ' + ch : '') + '\nThe chain remembers every one of them. 🎉' + url, 5, { kind: 'banner', top: 'SEASON ' + Z.n + ' OVER!', bottom: 'ALL HAIL THE CHAMPIONS', color: 'gold' }); } });
  /* 3) the existing HatchBot hooks: halvings + fire sales, Legendary/Mythic gifts and swaps, Pantheon seats */
  try { require(path.join(ROOT, 'tools/hatchbot-warnings.js')).events(w, tip, V).forEach(e => { add(e.id, tip, e.text, 5, /fire/.test(e.kind || '') ? { kind: 'banner', top: 'FIRE SALE!', bottom: 'XCPETS.FUN', color: 'orange' } : { kind: 'banner', top: 'HALVING!', bottom: 'EVERY BURN COSTS HALF', color: 'gold' }); const hv = HALV_KEY.exec(e.id); if (hv) { const h = +hv[2], left = h - tip; Object.assign(out[out.length - 1], { moment: 'cold-' + (h - ((V && V.HALVING_DELAY) || 6)),
      brief: '✂️ HALVING ' + hv[1] + ' IS SET: from block ' + n(h) + (left > 0 ? ' (' + left + ' block' + (left === 1 ? '' : 's') + ' from now)' : '') + ' every burn costs half again.', replaces: /^✂️ Burn costs halve.*$/m }); } }); } catch (e) { console.log('warnings hook skipped: ' + e.message); }
  try { require(path.join(ROOT, 'tools/hatchbot-gifts.js')).messages(w).forEach(e => { if (e.at > from) add(e.key, e.at, e.text, 2, /^swap/.test(e.key) ? { kind: 'banner', top: 'PET SWAP!', bottom: 'A DEAL WAS STRUCK', color: 'cyan' } : { kind: 'banner', top: 'GIFTED!', bottom: 'A PET FOUND A NEW KEEPER', color: 'pink' }); }); } catch (e) { console.log('gifts hook skipped: ' + e.message); }
  /* Pantheon (Dec 2 2026, Jake: "Every pantheon seat is a huge deal"): new seats, Gods with no seat and seat battles, each with its own
     animation, at TOP priority so a busy run never folds them into the roundup. */
  try { require(path.join(ROOT, 'tools/hatchbot-pantheon.js')).events(w).forEach(e => { if (e.at > from) add(e.key, e.at, e.text, TOP, e.art); }); } catch (e) { console.log('pantheon hook skipped: ' + e.message); }
  return out;
}
/* Mythics are found by comparing the list with the last run (a pet can reach Mythic without a log line). */
function newMythics(V, w, st, from) { const now = w.pets.filter(p => p && isMythic(p) && !p.dead && !p.community).map(p => p.id);
  /* "new" = reached Mythic for the FIRST time since the last run (w.everMythic[id] = that block). Dec 1 2026 (Jake: "double post on some
     mythics"): a Mythic that left the list and came back (eaten and risen as a God, revived, moved) was posted again as new. A Mythic God
     is never "a new Mythic": its Pantheon post says it. */
  const EM = w.everMythic || null, firstNow = id => !EM || EM[id] == null || from == null || +EM[id] > from;
  const old = new Set(st.mythics || []), fresh = st.mythics ? now.filter(id => !old.has(id) && firstNow(id) && !(w.byId[id] && w.byId[id].mythicGod)) : [];
  st.mythics = now; return fresh.map(id => ({ key: 'mythic-' + id, at: w.tip, prio: 5, text: '👑 A NEW MYTHIC HAS RISEN! ' + petName(w, id, V) + ' just hit Mythic. Bow down. 🙇\n' + link(id), art: { kind: 'shine', id, halo: false } })); }


/* ---------------------------------------------------------------- pet pictures for the Cloudflare bot (Nov 23 2026)
 * The Worker (hatchbot/auto.js) cannot draw pets, and t/<id>.png only exists for tokenized pets, so Pet of the Day,
 * breeding news, milestones, battles and the recap went out as text. Each run draws a still of every pet the Worker
 * may post about into DIR/p/<id>.png; the workflow publishes DIR on the hatchbot-art branch (never main). */
function drawPics(w, ctx, tip, dir) {
  const t0 = Date.now(), art = require('./art.js'), out = path.join(dir, 'p'); fs.mkdirSync(out, { recursive: true });
  let rows = []; try { rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/pets.json'), 'utf8')).pets || []; } catch (e) { console.log('pics: no pets.json: ' + e.message); }
  const want = new Map(), addId = (id, why) => { id = +id; if (id > 0 && !want.has(id)) want.set(id, why); };
  const alive = rows.filter(r => !r[10] && r[4] != null && (r[8] === 0 || r[0] === 1765)).sort((a, b) => b[4] - a[4] || a[0] - b[0]);
  alive.slice(0, 60).forEach(r => addId(r[0], 'top'));                                   /* Pet of the Day pool + weekly top 5 */
  const recent = rows.filter(r => r[18] > tip - 300);
  recent.filter(r => r[13] || (r[3] | 0) >= 3 || r[0] % 10000 === 0).forEach(r => addId(r[0], 'new'));   /* bred/hybrid eggs, Legendaries, milestone pets */
  recent.slice().sort((a, b) => (b[3] | 0) - (a[3] | 0) || (b[4] || 0) - (a[4] || 0)).slice(0, 20).forEach(r => addId(r[0], 'rare')); /* recap: rarest newborns */
  Object.keys(w.everMythic || {}).forEach(id => { if (+w.everMythic[id] > tip - 300) addId(id, 'mythic'); });
  (w.fights || []).forEach(f => { if (f && f.winner != null && (f.acceptBlock || f.block) > tip - 160) { addId(f.winner, 'fight'); addId(f.loser, 'fight'); } });
  let n = 0, bad = 0;
  for (const [id] of want) {
    if (Date.now() - t0 > 4 * 60e3) { console.log('pics: time is up, ' + (want.size - n - bad) + ' left for the next run'); break; }
    try {
      const p = w.byId[id]; if (!p || !p.art) { bad++; continue; }
      art.load(ctx); const S = art.spriteSet(ctx, w, p, (p.stage | 0) === 0 ? { stage: 0 } : null); if (!S || !S.length) { bad++; continue; }
      const nm = String(p.name || 'PET').toUpperCase().slice(0, 14) + ' #' + id;
      fs.writeFileSync(path.join(out, id + '.png'), art.png(art._scenes.lineup([S], { top: nm }), 4)); n++;
    } catch (e) { bad++; }
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ tip, at: new Date().toISOString(), ids: Array.from(want.keys()) }));
  console.log('pics: drew ' + n + ' pet pictures (' + bad + ' skipped) in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
/* ---------------------------------------------------------------- quieter HatchBot (Nov 25 2026, Jake: "HatchBot is posting too many things")
 * On Nov 24 2026 HatchBot posted about 90 times: ~30 Legendary hatches, ~30 "IT'S A MATCH!" (nearly every breed has a Mythic
 * parent, so every breed was "big"), plus the Worker's own posts. Now:
 *  - breeding: one Motel roundup at most every MOTEL_BLOCKS blocks (~6 h), with the breed GIF and the new hybrids' names;
 *  - small news (prio below BIG): at most CAP_DAY a day and CAP_HOUR an hour; the rest is skipped (never posted later);
 *  - big moments (prio BIG and up: Mythics, Cold Storage, halvings, Fire Sales, raid boss in/killed, season legends, Pantheon,
 *    miracles, unleashed zombies, Mythics devoured) always post right away. */
/* Trim the fat (Dec 16 2026, Jake: "HatchBot is posting too much"): one player's zombie loop (raise, unleash, eat a Mythic, again) made
 * ~40 posts a day, because unleashes (prio 4) and Mythics devoured (prio 5) counted as big moments and skipped every cap. The caps and the
 * graveyard roundup now come from auto-config.json "announcer" (cap_day, cap_hour, grave_blocks, kind_day), so Jake's quiet level is one
 * switch. Root fix (kindCap): no kind of post, big or small, posts alone more than kind_day times a day unless it is history (QUIET_NEVER):
 * a moment that turns routine because someone farms it can never flood the chat again. */
const QUIET = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'auto-config.json'), 'utf8')).announcer || {}; } catch (e) { return {}; } })();
const MOTEL_BLOCKS = QUIET.motel_blocks != null ? +QUIET.motel_blocks : 36, CAP_DAY = QUIET.cap_day != null ? +QUIET.cap_day : 4, CAP_HOUR = QUIET.cap_hour != null ? +QUIET.cap_hour : 2, BIG = 4, TOP = 6;
const GRAVE_BLOCKS = QUIET.grave_blocks != null ? +QUIET.grave_blocks : 36, KIND_DAY = QUIET.kind_day != null ? +QUIET.kind_day : 3; /* TOP: history moments (Pantheon) always get their own post, never the roundup */
const isHybrid = p => !!p && /^hyb/.test(String(p.species || ''));
function motelRoundup(ev, S, w, V, tip, seen, every) {
  const MB = every != null ? every : MOTEL_BLOCKS;
  const mo = ev.filter(e => e.motel), rest = ev.filter(e => !e.motel);
  S.motel = S.motel || [];
  mo.forEach(e => { seen.add(e.key); if (!S.motel.some(x => x.key === e.key)) S.motel.push(e.motel.ask ? { key: e.key, at: e.at, ids: e.motel.ids, ask: 1 } : { key: e.key, at: e.at, ids: e.motel.ids, egg: e.motel.egg }); });
  if (S.motel.length > 400) S.motel = S.motel.slice(-400);
  if (MB <= 0) { S.motel = []; return rest; } /* 0 = breeding rides only in the Swamp Report (Dec 29 2026) */
  if (S.motelAt == null) S.motelAt = tip;
  if (!S.motel.length || tip - S.motelAt < MB) return rest;
  const all = S.motel; S.motel = []; S.motelAt = tip;
  /* breed asks still waiting (no egg yet, not answered, both pets still around): the 💌 line. An answered ask shows up as its breed instead. */
  const open = (a) => { const A = w.byId[a.ids[0]], B = w.byId[a.ids[1]]; if (!A || !B || A.dead || B.dead || A.released || B.released) return false;
    const R = (w.breedReqs || []).filter(r => r && r.a === a.ids[0] && r.b === a.ids[1]); return !R.length || R.some(r => !r.used); };
  const asks = all.filter(x => x.ask && open(x)), q = all.filter(x => !x.ask);
  const askLine = asks.length ? "💌 Waiting at Gooby's: " + asks.slice(0, 3).map(x => petName(w, x.ids[1], V) + ' got an ask from ' + petName(w, x.ids[0], V)).join('; ') + (asks.length > 3 ? ' (+' + (asks.length - 3) + ' more)' : '') + '. Owners: say yes with the matching breed burn.' : '';
  if (!q.length) { if (!asks.length) return rest; const a0 = asks[0];
    rest.push({ key: 'motel-' + tip, at: tip, prio: 2, text: askLine + '\nxcpets.fun/breed.html', art: { kind: 'breed', ids: a0.ids, egg: null }, capFree: true }); return rest; }
  const hy = q.filter(x => x.egg && isHybrid(w.byId[x.egg])), star = hy[0] || q[q.length - 1];
  const art = { kind: 'breed', ids: star.ids, egg: star.egg };
  let text;
  if (q.length === 1) text = "💘 IT'S A MATCH. " + petName(w, star.ids[0], V) + ' and ' + petName(w, star.ids[1], V) + " checked into Gooby's Motel and made an egg" + (star.egg ? ' (#' + star.egg + ')' : '') + '. 🥚 Big genes incoming. What hatches is anyone\'s guess.' + (star.egg ? '\n' + link(star.egg) : '');
  else text = "💘 MOTEL ROUNDUP! " + q.length + " couples checked into Gooby's No-Tail Motel and made eggs. 🥚\n🔥 Hottest match: " + petName(w, star.ids[0], V) + ' + ' + petName(w, star.ids[1], V) +
    (hy.length ? '\n🧬 New hybrid' + (hy.length > 1 ? 's' : '') + ': ' + hy.slice(0, 5).map(x => petName(w, x.egg, V)).join(', ') + (hy.length > 5 ? ' and ' + (hy.length - 5) + ' more' : '') : '') +
    '\nBig genes. Bigger egos. xcpets.fun';
  if (askLine) text += '\n' + askLine;
  rest.push({ key: 'motel-' + tip, at: tip, prio: 2, text, art, capFree: true });
  return rest;
}
/* ---------------------------------------------------------------- graveyard roundup (Dec 16 2026)
 * Every zombie / grave moment (rises, unleashes, Mythics devoured, resurrections, feral turns, crumbles, maxed zombies, hunts) rides in one
 * GRAVEYARD REPORT every GRAVE_BLOCKS blocks (~6 h), like the Motel roundup. Its picture is the biggest moment in it. */
const GRAVE_KEY = /^(raise|lazarus|resurrect|unleash|mgmeal|feral|crumble|mzfull|hunt)-/;
const GRAVE_RANK = { devour: 6, miracle: 5, rise: 4, rage: 3, dust: 2, banner: 1 };
function graveKind(e) { const k = String(e.key).split('-')[0], a = e.art || {};
  if (k === 'resurrect') return a.kind === 'miracle' ? 'miracle' : 'dust';
  return k === 'mgmeal' ? 'devour' : k === 'raise' || k === 'lazarus' ? 'rise' : k; }
function graveRoundup(ev, S, w, V, tip, seen, every) {
  const GB = every != null ? every : GRAVE_BLOCKS;
  const gr = ev.filter(e => GRAVE_KEY.test(e.key)), rest = ev.filter(e => !GRAVE_KEY.test(e.key));
  S.grave = S.grave || [];
  gr.forEach(e => { seen.add(e.key); (e.keys || []).forEach(k => seen.add(k)); if (!S.grave.some(x => x.key === e.key)) S.grave.push({ key: e.key, at: e.at, g: graveKind(e), art: e.art || null, text: String(e.text || '') }); });
  if (S.grave.length > 400) S.grave = S.grave.slice(-400);
  if (GB <= 0) { S.grave = []; return rest; } /* 0 = the Swamp Report's graveyard line is the only graveyard news (Dec 29 2026) */
  if (S.graveAt == null) S.graveAt = tip;
  if (!S.grave.length || tip - S.graveAt < GB) return rest;
  const all = S.grave, lo = S.graveAt; S.grave = []; S.graveAt = tip;
  const c = {}; all.forEach(x => { c[x.g] = (c[x.g] || 0) + 1; });
  const pl = (k, one, many) => n(k) + ' ' + (k === 1 ? one : many);
  const nm = id => petName(w, id, V), L = ['🪦 GRAVEYARD REPORT (blocks ' + n(lo + 1) + '-' + n(tip) + ')'];
  if (c.rise) L.push('🧟 ' + pl(c.rise, 'zombie clawed its way out of the grave', 'zombies clawed their way out of the grave'));
  if (c.unleash) L.push('🩸 ' + pl(c.unleash, 'zombie went off the leash', 'zombies went off the leash'));
  if (c.devour) { const d = all.filter(x => x.g === 'devour' && x.art && x.art.ids), one = d[d.length - 1];
    L.push('💜 ' + pl(c.devour, 'Mythic got eaten', 'Mythics got eaten') + (one ? ' (latest: ' + nm(one.art.ids[0]) + ' ate ' + nm(one.art.ids[1]) + ')' : '')); }
  if (c.miracle) L.push('😇 ' + pl(c.miracle, 'resurrection worked. Death lost', 'resurrections worked. Death lost'));
  if (c.dust) L.push('💨 ' + pl(c.dust, 'resurrection failed. Dust forever', 'resurrections failed. Dust forever'));
  if (c.feral) L.push('🔪 ' + pl(c.feral, 'zombie went FERAL. Open season for hunters', 'zombies went FERAL. Open season for hunters'));
  if (c.crumble) L.push('⚰️ ' + pl(c.crumble, 'unfed zombie crumbled to nothing', 'unfed zombies crumbled to nothing'));
  if (c.mzfull) L.push('💪 ' + pl(c.mzfull, 'zombie hit full power', 'zombies hit full power'));
  if (c.hunt) L.push('🎯 ' + pl(c.hunt, 'zombie hunt won', 'zombie hunts won'));
  L.push('The graves remember. Some come back wrong. 👻', 'xcpets.fun/cemetery.html');
  const star = all.slice().sort((a, b) => (GRAVE_RANK[(b.art || {}).kind] || 0) - (GRAVE_RANK[(a.art || {}).kind] || 0) || b.at - a.at)[0];
  rest.push({ key: 'grave-' + tip, at: tip, prio: 2, text: all.length === 1 ? star.text : L.join('\n'), art: star.art, capFree: true });
  return rest;
}
/* history never folds: Pantheon (TOP), fast-lane moments, halvings / Fire Sales (HB-), raids, seasons and Kekmas finds, Cold Storage */
const QUIET_NEVER = /^(HB-|raid-|season-|kekmas-find-|homercold-|rabbitcold-|groypcold-|cold-|grave-|motel-|roundup-)/;
function capSmall(ev, S, seen, nowMs) {
  S.cap = (S.cap || []).filter(t => nowMs - t < 864e5);
  S.kc = S.kc || {}; Object.keys(S.kc).forEach(k => { S.kc[k] = S.kc[k].filter(t => nowMs - t < 864e5); if (!S.kc[k].length) delete S.kc[k]; });
  const out = [], skipped = [];
  for (const e of ev) {
    const kind = String(e.key).split('-')[0], free = e.prio >= TOP || FAST_KEY.test(e.key) || QUIET_NEVER.test(e.key);
    if (!free && (S.kc[kind] || []).length >= KIND_DAY) { seen.add(e.key); (e.keys || []).forEach(k => seen.add(k)); skipped.push(e.key); continue; }
    if (!free) (S.kc[kind] = S.kc[kind] || []).push(nowMs);
    if (e.prio >= BIG) { out.push(e); continue; }
    const hour = S.cap.filter(t => nowMs - t < 36e5).length;
    if (e.capFree || (S.cap.length < CAP_DAY && hour < CAP_HOUR)) { out.push(e); S.cap.push(nowMs); }
    else { seen.add(e.key); (e.keys || []).forEach(k => seen.add(k)); skipped.push(e.key); }
  }
  if (skipped.length) console.log('quiet limits: skipped ' + skipped.length + ' small posts (' + skipped.slice(0, 5).join(', ') + ')');
  return out;
}
/* ---------------------------------------------------------------- one moment, one post (Dec 7 2026, Jake: "All those hatchbot posts came all together all 4. Seems wrong")
 * The White Rabbit's Cold Storage at block 979,100 went out as FIVE posts in one run, 90 seconds apart: the Cold Storage, "Halving 4 is set",
 * "Halving 4 in about a day", "Halving 4 in 6 blocks" and "Raiser prizes", each with the same "pets born so far" line under it. They were on
 * time; the cause was that one chain moment fans out into several hooks, and that a step series (halving set / a day / 6 blocks, Fire Sale
 * warning / live, Season egg 50% / 75% / last 10 / sold out) posted every step it found due at once. An auto-halving is always 6 blocks
 * after its Cold Storage, so "set", "about a day" and "6 blocks" are ALWAYS due together (and "about a day" was simply wrong).
 *  - foldSeries: of the steps of one series due in one run, only the newest posts; the older ones ride along as keys (never post later).
 *  - mergeMoments: events with the same `moment` become ONE post: the lead (Cold Storage) keeps its picture and text, each other event adds
 *    its one-line `brief` (a `replaces` line of the lead gives way to it), and all keys ride along. `parts` keeps the pieces in case the fast
 *    lane already posted the lead (then the rest still go out, as one post). */
const HALV_KEY = /^HB-HALVING(\d+)-(\d+)-(SET|DAY|SOON)$/;
function seriesOf(key) { let m;
  if ((m = HALV_KEY.exec(key))) return 'halving-' + m[1] + '-' + m[2];
  if ((m = /^HB-FIRESALE-(?:WARN|START)-(\d+)$/.exec(key))) return 'fire-' + m[1];
  if ((m = /^season-supply-(\d+)-/.exec(key))) return 'season-supply-' + m[1];
  return null; }
function foldSeries(ev) {
  const last = {}; ev.forEach(e => { const s = seriesOf(e.key); if (s) last[s] = e; });
  const out = [];
  for (const e of ev) { const s = seriesOf(e.key); if (!s || last[s] === e) { out.push(e); continue; }
    const k = last[s]; k.keys = (k.keys || []).concat([e.key], e.keys || []); k.prio = Math.max(k.prio, e.prio); }
  return out;
}
function mergeMoments(ev) {
  const groups = {}; ev.forEach(e => { if (e.moment) (groups[e.moment] = groups[e.moment] || []).push(e); });
  const out = [];
  for (const e of ev) {
    const g = e.moment && groups[e.moment]; if (!g || g.length < 2) { out.push(e); continue; }
    if (g.done) continue; g.done = true;
    const lead = g.find(x => x.lead) || g.slice().sort((a, b) => b.prio - a.prio)[0], rest = g.filter(x => x !== lead);
    let text = lead.text; const lines = [];
    rest.forEach(x => { if (x.replaces) text = text.replace(x.replaces, '').replace(/\n{2,}/g, '\n'); lines.push(x.brief || String(x.text).split('\n')[0]); });
    const L = text.split('\n'), tail = /^(https?:\/\/)?xcpets\.fun\S*$/.test(L[L.length - 1]) ? L.pop() : null;
    text = L.concat(lines, tail ? [tail] : []).join('\n');
    out.push(Object.assign({}, lead, { text, at: Math.min.apply(null, g.map(x => x.at)), prio: Math.max.apply(null, g.map(x => x.prio)),
      keys: g.reduce((a, x) => a.concat(x === lead ? [] : [x.key], x.keys || []), []), parts: g.map(x => Object.assign({}, x, { moment: x === lead ? null : x.moment, lead: false })) }));
  }
  return out;
}
/* at most MAX_POSTS posts a run: the biggest moments get their own post, the rest share one roundup. TOP moments (Pantheon) and the
   fast lane's moments (Cold Storage, raid kills: FAST_KEY) always get their own post, however many there are. */
function pickPosts(ev, tip) {
  if (ev.length <= MAX_POSTS) return ev;
  const keep = ev.slice().sort((a, b) => b.prio - a.prio).filter((e, i) => i < MAX_POSTS - 1 || e.prio >= TOP || FAST_KEY.test(e.key)), rest = ev.filter(e => keep.indexOf(e) < 0);
  return rest.length ? keep.sort((a, b) => a.at - b.at).concat([{ key: 'roundup-' + tip, at: tip, text: '📜 Also in the last few blocks: ' + rest.length + ' more moments. You had to be there. xcpets.fun/live.html', keys: rest.reduce((a, e) => a.concat([e.key], e.keys || []), []) }]) : keep.sort((a, b) => a.at - b.at);
}
/* a kind of game moment nobody planned a post for (hatchbot/event-plan.js) shows as a warning on the run, so it gets noticed the day it ships */
function unplanned(w, from, tip) { const plan = require('./event-plan.js'), odd = {};
  (w.log || []).forEach(x => { if (x && x.block > from && x.block <= tip && x.kind && !plan.planOf(x.kind)) odd[x.kind] = (odd[x.kind] || 0) + 1; });
  Object.keys(odd).forEach(k => console.log('::warning::new kind of game moment "' + k + '" (' + odd[k] + 'x) has no HatchBot plan: add it to hatchbot/event-plan.js (post it, or say why it stays quiet)'));
  return Object.keys(odd); }
/* Refused burns the safety net missed (Dec 3 2026, alerts audit). From the safety-net gate every burn the rules refuse puts its XCPETS
 * into the signer's Pantry (rules rejectBack: a 'pantry' row with rejectBack for the same tx). A refused burn in (from, tip] with no such
 * row is real money gone (top severity), so the alert list (Jake's phone) hears about it at once. Tags that name no pet at all are
 * left out on purpose by the rules (not a game burn), so they are left out here too. Returns [{ tx, block, msg }]. */
function lostBurns(V, w, from, tip) {
  const gate = V && V.safetyNetGate ? V.safetyNetGate() : null; if (gate == null) return [];
  const back = new Set(); (w.log || []).forEach(x => { if (x && x.kind === 'pantry' && x.rejectBack && x.block > from) back.add(x.tx); });
  return (w.log || []).filter(x => x && x.kind === 'rejected' && x.block > from && x.block <= tip && x.block >= gate && !back.has(x.tx) && !/^unknown pet: tag/.test(x.msg || ''));
}
function lostText(lost, rows) {
  const by = {}; (rows || []).forEach(r => { if (r && r.tx_hash) by[r.tx_hash] = r; });
  const amt = x => (by[x.tx] ? +by[x.tx].quantity / 1e8 : 0), short = a => a ? a.slice(0, 6) + '…' + a.slice(-4) : '?', total = lost.reduce((t, x) => t + amt(x), 0);
  return '💸 XCPETS: ' + lost.length + ' refused burn' + (lost.length > 1 ? 's' : '') + ' did NOT go back into the player\'s Pantry' + (total ? ' (' + total.toLocaleString('en-US') + ' XCPETS)' : '') + ', so that money is lost:\n' +
    lost.slice(0, 5).map(x => '• ' + (amt(x) ? amt(x).toLocaleString('en-US') + ' XCPETS ' : '') + 'from ' + short(by[x.tx] && by[x.tx].source) + ' at block ' + x.block + ': ' + String(x.msg).slice(0, 90)).join('\n') +
    (lost.length > 5 ? '\n…and ' + (lost.length - 5) + ' more.' : '') + '\nSend this to Claude to find out why; you may want to pay them back.';
}
/* ---------------------------------------------------------------- main */
async function main() {
  await loadEmoji();
  if (opt('--update') != null) { /* a prepared update series (hatchbot/updates/<name>.json): { posts: [{ text, art? }] }, posted in order with its pictures */
    const f = path.resolve(ROOT, 'hatchbot/updates', path.basename(opt('--update')).replace(/\.json$/, '') + '.json');
    const U = JSON.parse(fs.readFileSync(f, 'utf8')), posts = (U.posts || []).filter(x => x && x.text);
    if (!posts.length) throw new Error('no posts in ' + f);
    if (!DRY && posts.some(x => /\{[A-Z_]+\}/.test(x.text))) throw new Error('unfilled placeholder in ' + f + ' (e.g. {OPEN}): fill it in before posting');
    if (Number(U.atBlock) > 0 && !process.env.FORCE_UPDATE) throw new Error(f + ' posts itself at block ' + U.atBlock + ' (atBlock): HatchBot\'s regular run sends it once; set FORCE_UPDATE=1 to post it by hand anyway');
    const needArt = !NO_ART && posts.some(x => x.art), R = needArt ? replay() : null, used = new Set(), name = path.basename(f); let bad = 0;
    for (const [i, x] of posts.entries()) { const u0 = UNSURE, ok = await post({ key: 'update', text: x.text, art: x.art || null, meme: x.art && !NO_ART ? null : memePick(x.meme, name + ':' + i, used) }, R && R.ctx, R && R.w); if (!ok && !DRY) bad++;
      console.log('post ' + (i + 1) + '/' + posts.length + ': ' + (!ok ? 'FAILED' : UNSURE > u0 ? 'UNSURE (check the group)' : 'sent')); await new Promise(r => setTimeout(r, 2500)); }
    process.exit(bad || UNSURE ? 1 : 0); }
  if (opt('--post') != null) { const t = opt('--post').trim(); if (!t) throw new Error('empty update'); const ok = await post({ key: 'update', text: '📣 XCPETS update\n\n' + t, meme: memePick(opt('--meme'), t) }); process.exit(ok && !UNSURE ? 0 : 1); }
  if (!STATE) throw new Error('--state FILE is required');
  const st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : null, first = !st, S = st || { v: 1, posted: [] };
  const t0 = Date.now(), { V, w, tip, ctx } = replay(); console.log('replayed to block ' + tip + ' in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  const PICS = opt('--pics'), pics = () => { if (PICS) try { drawPics(w, ctx, tip, PICS); } catch (e) { console.log('pics failed: ' + (e && e.message)); } };
  if (S.tip && tip <= S.tip) { console.log('no new blocks since ' + S.tip); pics(); return; }
  const from = S.tip || tip, seen = new Set(S.posted || []);
  /* no "A NEW MYTHIC HAS RISEN" posts since Dec 2 2026 (Jake: "Dont even announce new mythics. Its common"): Mythic Gods, community pets'
     Cold Storage and the rest of the big moments still post. newMythics() is kept for tools and tests. */
  let ev = collect(V, w, tip, first ? tip : from).filter(e => !seen.has(e.key));
  if (first) { /* baseline: remember what already happened, post nothing */
    collect(V, w, tip, 0).forEach(e => seen.add(e.key)); ev = [];
    console.log('first run: baseline recorded, nothing posted');
  }
  ev.sort((a, b) => a.at - b.at || b.prio - a.prio);
  ev = mergeMoments(foldSeries(ev)); /* one moment, one post (Dec 7 2026) */
  if (!first) ev = capSmall(graveRoundup(motelRoundup(ev, S, w, V, tip, seen), S, w, V, tip, seen), S, seen, Date.now());
  const posts = pickPosts(ev, tip);
  unplanned(w, from, tip);
  if (!first) try { const lost = lostBurns(V, w, from, tip); if (lost.length) { const rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8')).rows;
    console.log('::warning::' + lost.length + ' refused burn(s) missed the Pantry safety net'); if (!DRY) await require('../tools/lib/alert-send').send(lostText(lost, rows)); } } catch (e) { console.log('lost-burn check failed: ' + (e && e.message)); }
  /* Each event posts at most once (Nov 23 2026 double posts): it is written to memory BEFORE it is sent, and memory is
     saved after every post, so a run that crashes, hangs or is cancelled halfway never posts the same thing again. */
  const save = () => { S.posted = Array.from(seen).slice(-5000); S.at = new Date().toISOString(); if (!DRY) fs.writeFileSync(STATE, JSON.stringify(S)); };
  const sent = new Set();
  if (!first) for (const u of dueUpdates(path.join(ROOT, 'hatchbot/updates'), tip, seen)) { /* POST AT BLOCK: before the events, written to memory first */
    seen.add(u.key); save(); console.log('update ' + u.name + ' (due at block ' + u.at + ')');
    for (const x of u.posts) { await post({ key: u.key, text: x.text, art: x.art || null }, ctx, w); await new Promise(r => setTimeout(r, 2500)); } }
  /* Posts Telegram REFUSED last time (Dec 3 2026 audit): the result of each send used to be ignored, so a refused post (Telegram
     down with a 5xx, a 429 that outlasted the retries, a caption it would not take) was marked done and lost forever while the run
     stayed green. A refusal means nothing was posted, so it is safe to send again: it waits in S.retry and goes first next run, up
     to RETRY_TRIES times. Only refusals: an 'unsure' send (no answer, may have landed) is never resent (no double posts). */
  /* Fast lane (Dec 3 2026, hatchbot/fast.mjs): the Cloudflare bot posts a big moment itself when this run is late. Claim those moments
     first; one the bot already posted is skipped here, so the group never gets it twice. */
  const taken = await claimFast(posts.concat(S.retry || []).filter(p => FAST_KEY.test(p.key)).map(p => p.key));
  if (taken.length) { taken.forEach(k => seen.add(k)); console.log('already posted by the Cloudflare bot (fast lane): ' + taken.join(', '));
    const drop = p => taken.includes(p.key) && (!p.parts && (p.keys || []).forEach(k => seen.add(k)), true);
    /* a merged moment whose lead the bot already posted: the rest of the moment (halving, raiser prizes) still goes out, as one post */
    for (let i = posts.length - 1; i >= 0; i--) if (drop(posts[i])) { const rest = (posts[i].parts || []).filter(x => x.key !== posts[i].key); posts.splice(i, 1, ...mergeMoments(rest)); }
    S.retry = (S.retry || []).filter(p => !drop(p)); }
  /* FOMO (Nov 24 2026, hatchbot/fomo.mjs): one true urgency line under each event post (community pet % to Mythic and raiser
     prizes, the next feature gate, pets hatched so far). Off with auto-config.json "fomo": false. Never on hand-written update series. */
  let fomoOn = true; try { fomoOn = JSON.parse(fs.readFileSync(path.join(__dirname, 'auto-config.json'), 'utf8')).fomo !== false; } catch (e) {}
  if (fomoOn) try { const F = await import('./fomo.mjs'), c = w.community || {}, cur = c.current || null;
    const s = { tip, cm: cur ? { current: cur, fed: +(c[cur + 'Fed'] || 0) } : null, hatched: w.pets.reduce((m, p) => (p && p.id > m ? p.id : m), 0) };
    const used = new Set(); /* each line at most once a run (Dec 7 2026: five posts in a row all ended with the same 'pets born so far') */
    posts.forEach(p => { p.text = F.add(p.text, s, p.key, 1000, used); }); } catch (e) { console.log('fomo skipped: ' + (e && e.message)); }
  const { queue, gaveUp } = await sendQueue(S, posts, seen, sent, save, tip, (p, t) => post(Object.assign({}, p, { text: t }), ctx, w), 1200);
  S.tip = tip; save();
  pics();
  console.log('posted ' + queue.length + ' (block ' + from + ' -> ' + tip + ')' + (S.retry.length ? ', ' + S.retry.length + ' waiting to be sent again' : ''));
  /* a post that may be lost (no answer from Telegram) or was given up on turns the run red, so a person looks. Memory is saved first. */
  if (UNSURE || gaveUp) process.exitCode = 1;
}
/* ---------------------------------------------------------------- fast lane claims (hatchbot/fast.mjs; same list there) */
const FAST_KEY = /^(pantheon-|mgrise0-|throne-|raid-kill-|homercold-|rabbitcold-|groypcold-)/;
/** claimFast(keys): claim big moments at the Cloudflare bot (POST <HB_WORKER>/claim). Returns the keys the bot already posted.
 *  When the bot can't be asked (no address, no answer), nothing is taken: better a rare double post than a missing God. */
async function claimFast(keys, opts) {
  opts = opts || {}; const url = opts.url != null ? opts.url : process.env.HB_WORKER, token = opts.token != null ? opts.token : TOKEN;
  if (!keys.length || !url || !token || DRY) return [];
  const key = require('crypto').createHash('sha256').update('hbtest:' + token).digest('hex').slice(0, 40);
  try { const r = await (opts.fetch || fetch)(url.replace(/\/$/, '') + '/claim', { method: 'POST', headers: { 'content-type': 'application/json', 'X-HB-Test': key }, body: JSON.stringify({ keys, by: 'gh' }), signal: AbortSignal.timeout(15000) });
    if (!r.ok) { console.log('::warning::fast lane claim answered ' + r.status + ': posting anyway'); return []; }
    const j = await r.json(); return Array.isArray(j.taken) ? j.taken.filter(k => keys.includes(k)) : []; }
  catch (e) { console.log('::warning::fast lane claim failed (' + (e && e.message) + '): posting anyway'); return []; }
}
/** sendQueue(S, posts, seen, sent, save, tip, send, gapMs): last run's refused posts first, then this run's. send(post, text) -> true | false | 'unsure'. */
async function sendQueue(S, posts, seen, sent, save, tip, send, gapMs) {
  const due = (S.retry || []).filter(r => r && r.text); S.retry = [];
  const queue = due.map(r => Object.assign({}, r, { again: true })).concat(posts);
  let gaveUp = 0;
  for (const p of queue) {
    if (!p.again && (seen.has(p.key) || sent.has(p.text))) continue;
    seen.add(p.key); (p.keys || []).forEach(k => seen.add(k)); sent.add(p.text); save();
    const r = await send(p, p.text + lateLine(p.at, tip));
    if (r === false) { const tries = (p.tries || 0) + 1;
      if (tries < RETRY_TRIES) { S.retry.push({ key: p.key, keys: p.keys, at: p.at, text: p.text, art: p.art || null, prio: p.prio, tries }); console.log('::warning::Telegram refused ' + p.key + ': it goes out again next run (try ' + tries + ' of ' + RETRY_TRIES + ')'); }
      else { gaveUp++; console.log('::error::Telegram refused ' + p.key + ' ' + tries + ' times: it was NOT posted. Check the group and post it by hand if it matters.'); } }
    save(); if (gapMs) await new Promise(r => setTimeout(r, gapMs));
  }
  return { queue, gaveUp };
}
const RETRY_TRIES = 3;
/* Late posts say when (Dec 3 2026 audit): on Dec 3 HatchBot waited 63 min for a GitHub machine, then posted "just" about moments
   from an hour before. A post that goes out LATE_BLOCKS or more after its block now says which block and how long ago. */
const LATE_BLOCKS = 3;
function lateLine(at, tip) { const b = tip - (+at || tip); return b >= LATE_BLOCKS ? '\n⏱️ Went down at block ' + n(at) + ', ' + n(b) + ' blocks ago.' : ''; }
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
else module.exports = { foldSeries, mergeMoments, seriesOf, dueUpdates, UPDATE_LATE, lostBurns, lostText, FAST_KEY, claimFast, lateLine, RETRY_TRIES, sendQueue, collect, newMythics, pickPosts, unplanned, TOP, MAX_POSTS, replay, motelRoundup, graveRoundup, GRAVE_BLOCKS, MOTEL_BLOCKS, KIND_DAY, CAP_DAY, CAP_HOUR, capSmall, formBody, emo, tg, tgFile, unsure: () => UNSURE }; /* for tools/hatchbot-quiet-test.js, hatchbot-caption-test.js, hatchbot-send-retry-test.js */
