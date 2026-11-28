#!/usr/bin/env node
/* Writes hatchbot/memes.json from hb-memes/manifest.json: [{ id, url, caption }].
 * /meme sends https://xcpets.fun/hb-memes/<file> with that meme's own caption.
 * Also writes hatchbot/tokens.json: [{ id, name }] for every pet with a 512x512
 * picture in t/. /pet, /whosthat and the other pet commands still use that list.
 * Run by the deploy workflow before it uploads the worker.
 * --live: wait (up to 6 min) until every meme picture answers on xcpets.fun, since GitHub Pages
 * publishes new pictures a few minutes after the merge that also redeploys the worker; any that
 * never show up are left out of memes.json (with a warning) so /meme never sends a broken link.
 * GIF and MP4 memes are left for later; this list is PNG only. */
'use strict';
const fs = require('fs'), path = require('path');

const dir = path.resolve(__dirname, '..', 'hb-memes');
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
if (!Array.isArray(manifest)) throw new Error('hb-memes/manifest.json must be an array');
const seen = new Set(), memes = [];
for (const row of manifest) {
  const id = String(row && row.id || ''), file = String(row && row.file || ''), caption = String(row && row.caption == null ? '' : row.caption);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.png$/.test(file)) throw new Error('bad meme file: ' + file);
  if (!fs.existsSync(path.join(dir, file))) throw new Error('missing meme file: ' + file);
  if (!caption.trim()) throw new Error('empty caption: ' + file);
  if (/start\s*9|onion|\/home\//i.test(caption)) throw new Error('caption blocked: ' + file);
  if (seen.has(file)) throw new Error('duplicate meme file: ' + file);
  seen.add(file);
  memes.push({ id: id || file.replace(/\.png$/, ''), url: 'https://xcpets.fun/hb-memes/' + file, caption });
}
if (!memes.length) throw new Error('no memes in hb-memes/manifest.json');

async function liveOnly(list) {
  const up = async m => { try { const r = await fetch(m.url + '?cb=' + Date.now(), { method: 'HEAD' }); return r.ok; } catch (e) { return false; } };
  let missing = list;
  for (let t = 0; t < 19 && missing.length; t++) {
    if (t) await new Promise(r => setTimeout(r, +process.env.HB_MEME_WAIT_MS || 20e3));
    const ok = [];
    for (let i = 0; i < missing.length; i += 16) ok.push(...await Promise.all(missing.slice(i, i + 16).map(up)));
    missing = missing.filter((m, i) => !ok[i]);
    if (missing.length) console.log('waiting for ' + missing.length + ' meme picture(s) on xcpets.fun...');
  }
  if (missing.length) console.log('::warning::left out of /meme (not on xcpets.fun): ' + missing.map(m => m.id).join(', '));
  if (missing.length === list.length) throw new Error('no meme picture is reachable on xcpets.fun');
  return list.filter(m => !missing.includes(m));
}

function writeMemes(list) {
  fs.writeFileSync(path.join(__dirname, 'memes.json'), JSON.stringify(list));
  console.log('memes.json: ' + list.length + ' memes');
}
const memesDone = process.argv.includes('--live') ? liveOnly(memes).then(writeMemes) : Promise.resolve(writeMemes(memes));
memesDone.catch(e => { console.error(e.message); process.exit(1); });

const T = path.resolve(__dirname, '..', 't'), tokens = [];
fs.readdirSync(T).filter(f => /^\d+\.json$/.test(f)).forEach(f => {
  const id = +f.slice(0, -5); if (!fs.existsSync(path.join(T, id + '.png'))) return;
  try { const j = JSON.parse(fs.readFileSync(path.join(T, f), 'utf8')); const m = String(j.name || '').match(/^XCPETS #\d+ (.+)$/); tokens.push({ id, name: m ? m[1] : 'Pet #' + id }); } catch (e) {}
});
tokens.sort((a, b) => a.id - b.id);
fs.writeFileSync(path.join(__dirname, 'tokens.json'), JSON.stringify(tokens));
console.log('tokens.json: ' + tokens.length + ' pets');
