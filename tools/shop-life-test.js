// shop-life-test: js/v2-shop-life.js (Spam City wire, card badges, front window) is display only and reads the rules' own helpers.
const fs = require('fs'), vm = require('vm'), path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'v2-shop-life.js'), 'utf8');
const doc = { addEventListener() { }, getElementById() { return null; }, head: { appendChild() { } }, createElement() { return {}; } };
const win = { document: doc, V2Rules: { FEED_LAND_BLOCKS: 3, saleAmountText: (a, p) => p / 1e8 + ' ' + a, starvesBy: (p, b) => b >= p.dies } };
win.window = win; vm.createContext(win); vm.runInContext(src, win);
const L = win.V2ShopLife; ok(!!L, 'exports V2ShopLife');
const P = { 1: { id: 1, name: 'A', dies: 1e9 }, 2: { id: 2, name: 'B', dies: 1003 }, 3: { id: 3, name: 'C', dies: 1100 } };
const W = { byId: P, listings: [{ n: 1, petId: 1, seller: 'x', block: 990, price: 5e8, asset: 'XCPETS', status: 'sold', buyer: 'me', soldBlock: 998 }, { n: 2, petId: 2, seller: 'y', block: 999, price: 1e8, asset: 'XCPETS', status: 'open', expire: 1050 }] };
const d = { W, ME: 'me', TIP: 1000, listings: [] };
const f = L.feed(d); ok(f.length === 3 && f[0].kind === 'new' && f[0].b === 999 && f[1].kind === 'sold', 'feed is newest first, sales and listings');
let h = L.badges(d, W.listings[1], P[2]); ok(/NEW/.test(h) && /left/.test(h) && /starving/.test(h), 'new + time left + starving before a buy lands');
h = L.badges(d, { block: 900, expire: 5000 }, P[3]); ok(/hungry/.test(h) && !/NEW|left|starving/.test(h), 'hungry within a day, no time badge far from expiry');
ok(L.badges(d, { block: 900, expire: 5000 }, P[1]) === '', 'a calm listing gets no badges');
ok(L._ago(0) === 'just now' && L._ago(6) === '~1 h' && L._ago(300) === '~2 d', 'block counts read as time');
console.log('shop-life-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
