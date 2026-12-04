#!/usr/bin/env node
/* Jake's memes on HatchBot update posts (Dec 4 2026, "use the memes in my ALLMEMES folder for hatchbot update posts").
 * hatchbot/meme-moods.json sorts the pictures by mood; the Swamp Report, the daily recap, Keeper of the Week and the hand-posted
 * updates (hatchbot/announce.js --post / --update) carry one.
 * 1) every listed picture is a PNG under hb-memes/ that Telegram's sendPhoto takes by URL (under 5 MB, width + height <= 10000),
 *    listed once, and every PNG in hb-memes/posts/ is listed (a picture added without a mood is never posted);
 * 2) every mood a post asks for has pictures; memeFor skips the last picks; withMeme puts the meme on the post and remembers it;
 * 3) the Swamp Report picks its mood from what happened in the hour (graveyard, raid, quiet hour, busy hour);
 * 4) announce.js --post with a meme sends the picture with the text as its caption (upload), a too-long update keeps its text and
 *    shows the meme as a large preview, --meme none sends text only (Telegram stubbed, nothing leaves the machine). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), DIR = path.join(ROOT, 'hb-memes');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'hatchbot', 'meme-moods.json'), 'utf8'));
  const all = [].concat(...Object.values(M.moods)), bad = [];
  for (const f of all) {
    const p = path.join(DIR, f);
    if (!/^[A-Za-z0-9][A-Za-z0-9._\/-]*\.png$/.test(f) || f.includes('..')) { bad.push(f + ' bad name'); continue; }
    if (!fs.existsSync(p)) { bad.push(f + ' missing'); continue; }
    const b = fs.readFileSync(p);
    if (b.slice(0, 8).toString('hex') !== '89504e470d0a1a0a') { bad.push(f + ' not a PNG'); continue; }
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
    if (b.length > 5 * 1024 * 1024 || w + h > 10000 || Math.max(w / h, h / w) > 20) bad.push(f + ' not sendable');
  }
  ok(!bad.length, all.length + ' mood memes are PNGs Telegram takes' + (bad.length ? ': ' + bad.slice(0, 10).join('; ') : ''));
  ok(new Set(all).size === all.length, 'each meme is in one mood only');
  const listed = new Set(all), loose = fs.readdirSync(path.join(DIR, 'posts')).filter(f => /\.png$/.test(f) && !listed.has('posts/' + f));
  ok(!loose.length, 'every picture in hb-memes/posts has a mood' + (loose.length ? ': ' + loose.slice(0, 10).join(', ') : ''));
  ok(M.base === 'https://xcpets.fun/hb-memes/', 'memes are sent from xcpets.fun/hb-memes/');

  const A = await import(path.join(ROOT, 'hatchbot', 'auto.js'));
  const asked = ['hour', 'recap', 'keeper', 'grave', 'fight', 'quiet', 'hatch', 'update', 'burn', 'feed', 'flex'];
  const empty = asked.filter(m => !A.memeFor(M, m, 'x'));
  ok(!empty.length, 'every mood a post asks for has memes' + (empty.length ? ': ' + empty.join(', ') : ''));
  const pool = M.moods.grave, first = A.memeFor(M, 'grave', 'seed-1');
  ok(pool.includes(first.file) && first.url === M.base + first.file, 'memeFor picks from the mood and builds the URL');
  const again = A.memeFor(M, 'grave', 'seed-1', [first.file]);
  ok(again.file !== first.file, 'memeFor skips a meme posted recently');
  const st = {}, it = A.withMeme({ type: 'swamp', keys: ['swamp:2026-12-04:13'], text: 'x', photoId: 7 }, M, 'grave', st);
  ok(it.photo === M.base + it.meme && it.photoId === 7 && st.mm.length === 1 && st.mm[0] === it.meme, 'withMeme puts the meme first and keeps the pet picture as the fallback');
  for (let i = 0; i < 60; i++) A.withMeme({ keys: ['k' + i] }, M, 'hour', st);
  ok(st.mm.length === 40, 'only the last 40 picks are remembered (state stays small)');
  ok(A.withMeme({ keys: ['k'] }, null, 'grave', {}).photo === undefined, 'no meme list: the post is left as it was');

  const burn = (b, q) => ({ status: 'valid', block_index: b, quantity: String(q), source: 'p' + b });
  const base = { lo: 1000, hi: 1012, P: null, W: null, label: '1 PM CT' };
  const R = (d) => A.swampReport(Object.assign({}, base, d));
  ok(R({ rows: [burn(1001, 1e8), burn(1002, 1e8), burn(1003, 1e8)], log: [1001, 1002, 1003].map(b => ({ block: b, kind: 'raise', msg: '' })) }).mood === 'grave', 'swamp: three zombies raised -> graveyard meme');
  ok(R({ rows: [burn(1001, 1e8)], log: [] }).mood === 'quiet', 'swamp: one burn all hour -> quiet meme');
  ok(R({ rows: [1001, 1002, 1003, 1004].map(b => burn(b, 1e8)), log: [] }).mood === 'hour', 'swamp: a normal busy hour -> burn/feed/update mix');
  ok(R({ rows: [burn(1001, 1e8), burn(1002, 1e8), burn(1003, 1e8)], log: [{ block: 1002, kind: 'raid', msg: '' }], raids: [{ boss: 'b', open: 990, end: 1100, hp: 100, left: 50 }] }).mood === 'fight', 'swamp: raid hits on a live boss -> fight meme');

  /* announce.js --post with Telegram stubbed */
  const tmp = fs.mkdtempSync(path.join(process.env.XCPETS_TEST_TMP || os.tmpdir(), 'hbmood-')), log = path.join(tmp, 'calls.jsonl'), stub = path.join(tmp, 'stub.js');
  fs.writeFileSync(stub, 'const fs=require("fs");global.fetch=async(u,o)=>{const m=String(u).split("/").pop();let body=o&&o.body;const isJson=typeof body==="string";' +
    'fs.appendFileSync(' + JSON.stringify(log) + ',JSON.stringify({m,json:isJson?JSON.parse(body):null,bytes:isJson?0:(body?body.length:0),caption:isJson?null:Buffer.from(body).toString("latin1").includes("name=\\"caption\\"")})+"\\n");' +
    'if(/getStickerSet|getChat/.test(m))return{ok:false,status:400,json:async()=>({})};return{ok:true,status:200,json:async()=>({ok:true,result:{}})};};');
  const run = (args) => { try { fs.unlinkSync(log); } catch (e) { }
    const r = spawnSync(process.execPath, ['-r', stub, path.join(ROOT, 'hatchbot', 'announce.js')].concat(args), { encoding: 'utf8', env: Object.assign({}, process.env, { TELEGRAM_BOT_TOKEN: 'test', TELEGRAM_CHAT_ID: '-1' }) });
    const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(c => /^send/.test(c.m)) : [];
    return { status: r.status, out: r.stdout + r.stderr, calls }; };
  let r = run(['--post', 'Fresh fixes are live.', '--meme', 'grave']);
  ok(r.status === 0 && r.calls.length === 1 && r.calls[0].m === 'sendPhoto' && r.calls[0].bytes > 1000 && r.calls[0].caption, 'typed update: one post, the meme uploaded with the text as caption' + (r.status ? ' (' + r.out.slice(-300) + ')' : ''));
  ok(/meme: hb-memes\/\S+/.test(r.out) && M.moods.grave.some(f => r.out.includes('hb-memes/' + f)), 'typed update: the meme comes from the asked mood');
  r = run(['--post', 'x'.repeat(1500)]);
  const lp = r.calls[0] && r.calls[0].json && r.calls[0].json.link_preview_options;
  ok(r.status === 0 && r.calls.length === 1 && r.calls[0].m === 'sendMessage' && lp && lp.show_above_text && lp.url.startsWith(M.base) && !r.calls[0].json.disable_web_page_preview, 'long update: text kept whole, meme shown as a large preview on top');
  r = run(['--post', 'No picture today.', '--meme', 'none']);
  ok(r.status === 0 && r.calls.length === 1 && r.calls[0].m === 'sendMessage' && !(r.calls[0].json || {}).link_preview_options, '--meme none: text only');
  r = run(['--post', 'Pick this one.', '--meme', M.moods.keeper[0]]);
  ok(r.status === 0 && r.out.includes('hb-memes/' + M.moods.keeper[0]), '--meme FILE: that exact meme');
  fs.rmSync(tmp, { recursive: true, force: true });

  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
