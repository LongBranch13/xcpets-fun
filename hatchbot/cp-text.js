/* The Guide pages' [data-cp] lines (current community pet, Cold Storage, 1 in 777 egg, halvings) with the pages' OWN builders from
 * js/v2-community.js, so HatchBot reads the same words a player sees after the page fills them in, never the stale HTML fallback.
 * win-shim.js gives that browser file a `window` object of its own (it only reads window.V2Rules / fetch when a page has a document). */
import "./win-shim.js";
import "../js/v2-community.js";
/** cpText(key, state): the line for data-cp="key" from api/meta.json "community" (null = keep the HTML). */
export function cpText(key, c) {
  const C = globalThis.window && globalThis.window.V2Community;
  if (!C || !c) return null;
  try { return /^pet:/.test(key) ? C.petLine(c, key.slice(4)) : C.text[key] ? C.text[key](c) : null; } catch (e) { return null; }
}

/** atTip(c, tip): api/meta.json "community" with halvingsDone / nextHalving recounted at the newest block we know (Dec 7 2026: halving 4
 *  landed at 979,106 while the feed still said 3 for up to 20 min, and the Guide cache kept it longer). c.halvings lists every scheduled
 *  halving block; a burn at block B pays the halving when B >= its block, the same test js/v2-community.js state() uses (b <= tip + 1). */
export function atTip(c, tip) {
  if (!c || !Array.isArray(c.halvings)) return c;
  const t = Math.max(+c.tip || 0, +tip || 0), hs = c.halvings.map(Number).filter((b) => b > 0);
  const done = hs.filter((b) => b <= t + 1).length;
  if (done === c.halvingsDone && t === (+c.tip || 0)) return c;
  return Object.assign({}, c, { tip: t, halvingsDone: done, nextHalving: hs.filter((b) => b > t + 1)[0] || null });
}
