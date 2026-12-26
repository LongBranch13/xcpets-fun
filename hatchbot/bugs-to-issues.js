#!/usr/bin/env node
/* HatchBot /bug reports -> GitHub issues (Nov 22 2026). Run by .github/workflows/hatchbot.yml (feed pushes + a 10-minute timer).
 * Reads reports the worker saved in the Cloudflare KV namespace 'hatchbot-bugs' (keys 'bug:<time>:<msg>'), opens one GitHub
 * issue per report (label 'player-bug' + its area labels from bug-routes.js, first name only, no Telegram ids), then deletes the key. Quiet when secrets are missing.
 * Env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, GITHUB_TOKEN, GITHUB_REPOSITORY. */
'use strict';
const ROUTES = require('./bug-routes.js');
const CF = process.env.CLOUDFLARE_API_TOKEN, ACC = process.env.CLOUDFLARE_ACCOUNT_ID, GH = process.env.GITHUB_TOKEN, REPO = process.env.GITHUB_REPOSITORY;
const cf = (p, o) => fetch('https://api.cloudflare.com/client/v4/accounts/' + ACC + '/storage/kv/namespaces' + p, Object.assign({ headers: { Authorization: 'Bearer ' + CF } }, o || {}));
/* Dec 3 2026 (truth audit): a Cloudflare API error used to read as "0 new reports" and still mark the day done. cfList throws instead. */
const cfList = async (p) => { const r = await cf(p), j = await r.json().catch(() => null); if (!r.ok || !j || j.success === false) throw new Error('Cloudflare API ' + r.status + ' on ' + p.split('?')[0].replace(/[0-9a-f]{32}/, '<ns>')); return j; };
const gh = (p, body) => fetch('https://api.github.com/repos/' + REPO + p, { method: 'POST', headers: { Authorization: 'Bearer ' + GH, 'content-type': 'application/json', accept: 'application/vnd.github+json' }, body: JSON.stringify(body) });
(async () => {
  if (!CF || !ACC || !GH || !REPO) { console.log('bug inbox: not set up, skipping'); return; }
  const ns = ((await cfList('?per_page=100')).result || []).find(n => n.title === 'hatchbot-bugs');
  if (!ns) { console.log('bug inbox: no KV namespace yet (deploy hatchbot-worker first)'); return; }
  /* Nov 28 2026 (Cloudflare: KV at 50% of the free plan's 1,000 writes/deletes/LISTS a day): a key list counts like a write, reading
   * one key does not. The worker sets 'inbox' when it saves a /bug report, so the bug keys are listed only then (the marker is
   * cleared first, so a report that lands while this runs sets it again for the next run). Once a day (UTC) it lists anyway, to catch
   * anything a lost marker left behind; that run is the same one that writes the page-error digest. */
  const getKey = async k => { const r = await cf('/' + ns.id + '/values/' + encodeURIComponent(k)); return r.ok ? r.text() : null; };
  const today = new Date().toISOString().slice(0, 10), lastDaily = await getKey('daily:last'), daily = !lastDaily || lastDaily < today;
  const inbox = await getKey('inbox');
  let keys = [];
  if (inbox || daily) {
    if (inbox) await cf('/' + ns.id + '/values/inbox', { method: 'DELETE' });
    keys = ((await cfList('/' + ns.id + '/keys?prefix=bug:&limit=100')).result || []).map(k => k.name).sort();
  }
  await gh('/labels', { name: 'player-bug', color: 'd73a4a', description: 'Reported by a player with /bug in Telegram' }).catch(() => {});
  /* Dec 4 2026: every report is routed to its area (hatchbot/bug-routes.js); the labels are made once, when there is a report to file */
  if (keys.length) for (const l of ROUTES.labelDefs()) await gh('/labels', l).catch(() => {});
  let made = 0;
  for (const k of keys) {
    const r = await cf('/' + ns.id + '/values/' + encodeURIComponent(k)); if (!r.ok) continue;
    let b; try { b = JSON.parse(await r.text()); } catch (e) { b = null; }
    if (b) {
      const clean = s => String(s || '').replace(/@/g, '@​');
      const rt = ROUTES.route((b.text || '') + '\n' + (b.quoted || ''));
      const title = (rt.top ? '🔥 ' : '🐞 ') + clean(b.text || b.quoted).replace(/\s+/g, ' ').slice(0, 80);
      const body = ROUTES.routeNote(rt) + '\n\n---\n\n**From:** ' + clean(b.name) + ' in the XCPETS Telegram group, ' + b.at + '\n\n' + clean(b.text) + (b.quoted ? '\n\n> ' + clean(b.quoted).split('\n').join('\n> ') : '') + (b.photo ? '\n\n_(They replied to a photo; ask in Telegram for the screenshot.)_' : '') + '\n\n<sub>Logged by HatchBot /bug</sub>';
      const ir = await gh('/issues', { title, body, labels: rt.labels });
      if (!ir.ok) { console.log('issue failed ' + ir.status + ' for ' + k); continue; }
      made++;
    }
    await cf('/' + ns.id + '/values/' + encodeURIComponent(k), { method: 'DELETE' });
  }
  console.log('bug inbox: ' + made + ' new issue(s)');
  /* Page error digest (owner Nov 22 2026): the worker keeps one key per error per UTC day ('err:<day>:<sig>'). Each finished day becomes
   * ONE issue labelled 'page-errors' (most frequent first), then its keys are deleted. No wallets, query strings or IPs are ever stored. */
  if (!daily) return;
  const ek = [];
  for (let cur = ''; ;) { const j = await cfList('/' + ns.id + '/keys?prefix=err:&limit=1000' + (cur ? '&cursor=' + encodeURIComponent(cur) : ''));
    (j.result || []).forEach(k => ek.push(k.name)); cur = j.result_info && j.result_info.cursor; if (!cur) break; }
  const days = {}; ek.forEach(k => { const d = k.split(':')[1]; if (d && d < today) (days[d] = days[d] || []).push(k); });
  if (Object.keys(days).length) await gh('/labels', { name: 'page-errors', color: 'fbca04', description: 'Daily digest of errors players hit on xcpets.fun pages' }).catch(() => {});
  for (const d of Object.keys(days).sort()) {
    const rows = [];
    for (const k of days[d]) { const r = await cf('/' + ns.id + '/values/' + encodeURIComponent(k)); if (!r.ok) continue; try { rows.push(JSON.parse(await r.text())); } catch (e) { } }
    rows.sort((a, b) => (b.n || 0) - (a.n || 0));
    const total = rows.reduce((t, r) => t + (r.n || 0), 0), esc = s => String(s || '').replace(/@/g, '@​').replace(/\|/g, '/').replace(/[\r\n]+/g, ' ').replace(/`/g, "'");
    const body = 'Errors players\' browsers hit on xcpets.fun on **' + d + '** (UTC), most frequent first. Counts are at least this many (repeats within 10 minutes may be folded).\n\n' +
      '| Times | Kind | Message | Where | Build | Pages | First / last seen |\n|---:|---|---|---|---|---|---|\n' +
      rows.slice(0, 60).map(r => '| ' + (r.n || 1) + ' | ' + esc(r.k) + ' | `' + esc(r.m).slice(0, 200) + '`' + ((r.why || []).length ? '<br>ran: ' + r.why.map(y => '`' + esc(y) + '`').join('<br>') : '') + ' | ' + esc(r.f) + ':' + (r.l | 0) + ':' + (r.c | 0) + ' | ' + esc(r.b) + ' | ' + (r.pages || []).map(esc).join(' ') + ' | ' + esc(r.first).slice(11, 16) + ' / ' + esc(r.last).slice(11, 16) + ' |').join('\n') +
      (rows.length > 60 ? '\n\n_' + (rows.length - 60) + ' rarer errors left out._' : '') + '\n\n<sub>Collected by the HatchBot worker from the page error reporter (tools/build-err-report.js)</sub>';
    if (rows.length) { const ir = await gh('/issues', { title: '🧯 Page errors ' + d + ': ' + rows.length + ' kind(s), ' + total + ' report(s)', body, labels: ['page-errors'] });
      if (!ir.ok) { console.log('error digest failed ' + ir.status + ' for ' + d); continue; } }
    for (const k of days[d]) await cf('/' + ns.id + '/values/' + encodeURIComponent(k), { method: 'DELETE' });
    console.log('error digest: ' + d + ', ' + rows.length + ' kind(s)');
  }
  await cf('/' + ns.id + '/values/daily:last', { method: 'PUT', body: today });
})().catch(e => { console.log('::error::bug inbox failed (nothing marked done; the next run tries again): ' + (e && e.message)); process.exitCode = 1; });
