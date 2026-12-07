/* Native sha256 for replays run in Node (server world builds, the feed, tests, rebuild-bench).
 * grok-audit (Dec 3 2026): the rules hash with js/pet-core.js's pure-JS sha256Hex (~6.3 us a call); a full replay makes ~2M calls, ~12-14 s.
 * Node's crypto gives the same digest in ~1.2 us. Only plain-ASCII input goes native, so the bytes hashed are exactly the ones
 * pet-core's own utf8 step would make (tx hashes, block hashes, ids and seeds are all ASCII); anything else keeps the JS path.
 * pet-core.js itself is untouched (it is in the rules signature): this swaps the function on the loaded copy, in Node only. */
'use strict';
const crypto = require('crypto');
const ASCII = /^[\x00-\x7f]*$/;
function install(ctx) {
  if (process.env.XP_NATIVE_SHA === '0') return false;
  const P = ctx && ctx.PetCore; if (!P || typeof P.sha256Hex !== 'function' || P.sha256Hex.__native) return false;
  const js = P.sha256Hex;
  const fast = function (s) { s = String(s); return ASCII.test(s) ? crypto.createHash('sha256').update(s, 'latin1').digest('hex') : js(s); };
  fast.__native = true; fast.js = js; P.sha256Hex = fast; return true;
}
/* XP_NATIVE_SHA=0 turns it off (to time or compare the pure-JS path). */
module.exports = { install };
