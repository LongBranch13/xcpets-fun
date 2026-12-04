/* Page problem alerts (Dec 3 2026, alerts audit; Jake found a Cemetery freeze himself, and no page error had reached anyone since Nov 18).
 * The worker keeps one count per error per UTC day (pageError). When one error, or one page's freezes, first reaches ALERT_AT reports in a
 * day, the alert list (TELEGRAM_ALERT_CHAT_ID + /alerts chats) gets ONE message for it that day. The flag rides in the same KV write as the
 * count, so it costs no extra write. Everything else waits for the next day's page-errors issue. */
export const ALERT_AT = { error: 25, rejection: 25, caught: 40, freeze: 10 };
/** due(prev, next): does this report make the error cross its line today? prev/next = the stored day rows { k, n, alerted } */
export function due(prev, next) {
  const at = ALERT_AT[next.k] || ALERT_AT.error;
  return !(prev && prev.alerted) && (next.n || 0) >= at;
}
const PAGE = p => String(p || '/').replace(/^\//, '') || 'the front page';
export function text(r) {
  if (r.k === 'freeze') return '🥶 XCPETS: players\' browsers froze on ' + PAGE(r.p) + ' ' + r.n + ' times today (' + String(r.m).replace(/^froze /, '') + ' each, on ' + (r.pages || []).map(PAGE).join(', ') + '). The page locks up while it works. Send this to Claude to fix.';
  return '🧯 XCPETS: players hit the same page error ' + r.n + ' times today on ' + (r.pages || [r.p]).map(PAGE).join(', ') + ':\n"' + String(r.m).slice(0, 160) + '"' + (r.f ? ' (' + r.f + ' line ' + r.l + ')' : '') + '.\nSend this to Claude to fix. Tomorrow\'s page-errors issue on GitHub has the full list.';
}
