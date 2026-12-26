/* Page problem alerts (Dec 3 2026, alerts audit; Jake found a Cemetery freeze himself, and no page error had reached anyone since Nov 18).
 * The worker keeps one count per error per UTC day (pageError). When one error, or one page's freezes, first reaches ALERT_AT reports in a
 * day, the alert list (TELEGRAM_ALERT_CHAT_ID + /alerts chats) gets ONE message for it that day. The flag rides in the same KV write as the
 * count, so it costs no extra write. Everything else waits for the next day's page-errors issue. */
export const ALERT_AT = { error: 25, rejection: 25, caught: 40, freeze: 10 };
/* Pets that never loaded (Dec 21 2026: Jake sat on the wait bar all day and nobody was told). With 10-20 regulars 40 reports a day never
 * come, so 'world-wait' (js/v2-chain.js noteMissed: three failed loads in a row, server and copy) alerts at 5. */
export const WAIT = /^world-wait\b/, WAIT_AT = 5;
/** due(prev, next): does this report make the error cross its line today? prev/next = the stored day rows { k, n, alerted } */
export function due(prev, next, yest) {
  if (stuckDue(prev, next, yest)) return true;
  const at = WAIT.test(String(next.m || '')) ? WAIT_AT : ALERT_AT[next.k] || ALERT_AT.error;
  return !(prev && prev.alerted) && (next.n || 0) >= at;
}
/* BLOCKED-ACTION WATCH (Dec 5 2026: every tokenize tie was refused before signing for 2 days, "token issuance not found", and nobody knew).
 * The wallet reports each pre-sign rules refusal as 'presign.<action>: <reason>' (numbers, tokens and addresses masked). A refusal that
 * reads like missing data or a system fault, reported yesterday AND at least twice today, is a blocked action, not a player mistake:
 * one alert that day. Plain player refusals ("owner only", "not enough XCPETS") never match SYSTEMISH. */
export const SYSTEMISH = /not found|not loaded|could not|couldn't|did not load|error|retry|unknown|missing/i;
export function blockedRefusal(m) { const x = /^presign\.([a-z0-9]+): ([\s\S]*)$/i.exec(String(m || '')); return x && SYSTEMISH.test(x[2]) ? { action: x[1], why: x[2] } : null; }
export function stuckDue(prev, next, yest) {
  return !(prev && prev.alerted) && !!blockedRefusal(next && next.m) && (next.n || 0) >= 2 && !!yest && (yest.n || 0) >= 1;
}
const PAGE = p => String(p || '/').replace(/^\//, '') || 'the front page';
export function text(r) {
  const br = blockedRefusal(r.m); if (br) return '🚧 XCPETS: the safety check before signing has refused every "' + br.action + '" burn for 2 days (' + r.n + ' tries today, on ' + (r.pages || [r.p]).map(PAGE).join(', ') + '):\n"' + String(br.why).slice(0, 160) + '"\nNothing was burned, but players can\'t do this at all. Send this to Claude to fix.';
  if (WAIT.test(String(r.m || ''))) return '📡 XCPETS: pets did not load ' + r.n + ' times today on ' + (r.pages || [r.p]).map(PAGE).join(', ') + ' (three tries each, "' + String(r.m).slice(0, 120) + '"). Those players could not reach the game server or its copy. Send this to Claude.';
  if (r.k === 'freeze') return '🥶 XCPETS: players\' browsers froze on ' + PAGE(r.p) + ' ' + r.n + ' times today (' + String(r.m).replace(/^froze /, '') + ' each, on ' + (r.pages || []).map(PAGE).join(', ') + '). The page locks up while it works.' + ((r.why || []).length ? ' What ran: ' + r.why.slice(0, 3).join('; ').slice(0, 500) + '.' : '') + ' Send this to Claude to fix.';
  return '🧯 XCPETS: players hit the same page error ' + r.n + ' times today on ' + (r.pages || [r.p]).map(PAGE).join(', ') + ':\n"' + String(r.m).slice(0, 160) + '"' + (r.f ? ' (' + r.f + ' line ' + r.l + ')' : '') + '.\nSend this to Claude to fix. Tomorrow\'s page-errors issue on GitHub has the full list.';
}
