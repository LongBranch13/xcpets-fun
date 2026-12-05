/* One alert list (Dec 3 2026, alerts audit). Alerts made on GitHub (world watch, deploy lag) used to go only to the TELEGRAM_ALERT_CHAT_ID
 * secret, which has always been empty, so they reached nobody's phone; only the Cloudflare server watch reached Jake, because he sent /alerts
 * to HatchBot. Now every GitHub alert goes to the same people: TELEGRAM_ALERT_CHAT_ID (if set) plus every private chat that sent /alerts
 * (key 'sw:subs', read with the Cloudflare API from the worker's storage: KV 'hatchbot-auto-state', or D1 'hatchbot' when the worker uses it).
 * Reading costs nothing against the KV write budget. Quiet (no throw) when secrets are missing.
 *   const { send, recipients } = require('./lib/alert-send');  await send('text') -> number of chats reached */
'use strict';
const CF = () => process.env.CLOUDFLARE_API_TOKEN, ACC = () => process.env.CLOUDFLARE_ACCOUNT_ID;
async function cf(p, o) { const r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + ACC() + p, Object.assign({ headers: { Authorization: 'Bearer ' + CF(), 'content-type': 'application/json' } }, o || {})); return r; }
function list(v) { try { const a = JSON.parse(v); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }
async function subscribers(opts) {
  opts = opts || {}; if (opts.subs) return opts.subs.map(String);
  if (!CF() || !ACC()) return [];
  const out = [];
  try { const ns = ((await (await cf('/storage/kv/namespaces?per_page=100')).json()).result || []).find(n => n.title === 'hatchbot-auto-state');
    if (ns) { const r = await cf('/storage/kv/namespaces/' + ns.id + '/values/sw%3Asubs'); if (r.ok) list(await r.text()).forEach(x => out.push(x)); } } catch (e) { console.log('alert list: KV not read (' + (e && e.message) + ')'); }
  try { const db = ((await (await cf('/d1/database?name=hatchbot')).json()).result || []).find(d => d.name === 'hatchbot');
    if (db) { const j = await (await cf('/d1/database/' + db.uuid + '/query', { method: 'POST', body: JSON.stringify({ sql: "SELECT v FROM kv WHERE k = 'sw:subs'" }) })).json();
      const row = j && j.result && j.result[0] && j.result[0].results && j.result[0].results[0]; if (row) list(row.v).forEach(x => out.push(x)); } } catch (e) { /* no D1: the worker runs on KV */ }
  return out;
}
async function recipients(opts) {
  const fixed = String(process.env.TELEGRAM_ALERT_CHAT_ID || '').split(',').map(s => s.trim()).filter(Boolean);
  return Array.from(new Set(fixed.concat(await subscribers(opts))));
}
async function send(text, opts) {
  opts = opts || {}; const tok = process.env.TELEGRAM_BOT_TOKEN, post = opts.post || ((chat) => fetch('https://api.telegram.org/bot' + tok + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) }).then(r => r.ok));
  if (!tok && !opts.post) { console.log('alert: no bot token, not sent'); return 0; }
  let n = 0; for (const chat of await recipients(opts)) { try { if (await post(chat)) n++; } catch (e) { } }
  console.log('alert: sent to ' + n + ' chat(s)'); return n;
}
module.exports = { send, recipients, subscribers };
