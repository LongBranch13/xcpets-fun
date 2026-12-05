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
