/* Picture worker (Dec 3 2026, cheap-phone audit). Draws hybrid pet pictures off the page's main thread: one hybrid picture costs 0.3-1.9 s on a
 * fast computer (about 4x on a cheap phone) and used to freeze the page. js/v2-render.js starts this worker the first time a card needs a hybrid
 * picture nobody has drawn yet, hands it the page's own script URLs (same ?v= tokens, so the browser already has them), and asks for pictures by
 * the arguments of V2Render's framesWith. The worker runs exactly the same drawing code (V2Render._picDraw) and sends the frames back. Display only;
 * nothing here touches the rules' answers. Test: tools/pic-worker-test.js. */
'use strict';
self.window = self;
var ready = false, failed = null;
self.onmessage = function (e) {
  var m = e.data || {};
  if (m.init) {
    try { importScripts.apply(self, m.init); ready = !!(self.V2Render && self.V2Render._picDraw); if (!ready) failed = 'V2Render._picDraw missing'; } catch (er) { failed = String((er && er.message) || er); }
    self.postMessage({ ready: ready, err: failed }); return;
  }
  if (!m.k) return;
  var out;
  try { if (!ready) throw new Error(failed || 'not ready'); out = { k: m.k, fr: self.V2Render._picDraw(m.a) }; } catch (er) { out = { k: m.k, err: String((er && er.message) || er) }; }
  try { self.postMessage(out); } catch (er2) { self.postMessage({ k: m.k, err: 'send: ' + ((er2 && er2.message) || er2) }); }
};
