/* HatchBot /bug routing (Dec 4 2026, Jake: player bug reports go straight to the right work, no relaying).
 * route(text) reads a player's report and picks its area(s). bugs-to-issues.js puts each area on the issue as a label
 * ('area:<key>'), writes the owner and where to look into the issue, and adds 'priority:top' for wallet / burn reports
 * (burned XCPETS are real money: those come first). A report that matches nothing gets 'area:triage'.
 * To add an area: add an entry here (first entry that matches is the owner), then run node tools/bug-routes-test.js.
 * Words are matched whole and case-blind; a trailing * matches any ending (burn* = burn, burns, burned, burnt...). */
'use strict';

const AREAS = [
  { key: 'wallet-burns', color: 'b60205', top: true,
    owner: 'Wallet and burns (sign gate)',
    where: 'js/v2-wallet.js (signGate, send), js/v2-chain.js (myPending), hatchbot/burnwatch.js',
    test: 'node tools/sign-gate-test.js',
    words: ['wallet*', 'sign*', 'burn*', 'fee', 'fees', 'sats', 'sat/vb', 'sat/vbyte', 'mempool', 'pending', 'unconfirmed', 'confirm*', 'transaction*', 'tx', 'txid',
      'xcp wallet', 'wonder', 'casa', 'leather', 'unisat', 'refund*', 'lost my', 'lost xcpets', 'xcpets gone', 'charged', 'paid', 'double burn*', 'charged twice', 'burned twice',
      'stuck burn*', 'never went through', 'didn\'t go through', 'did not go through', 'went through', 'nothing happened', 'for nothing'] },
  { key: 'loading', color: '5319e7',
    owner: 'Loading and speed (fast-load layer)',
    where: 'js/v2-split.js (assemble, liveFollow), js/v2-verify-worker.js, js/v2-catchup-worker.js, tools/sync-server',
    test: 'node tools/fast-world-state-test.js',
    words: ['load*', 'slow*', 'freez*', 'froze*', 'frozen', 'lag*', 'spinner', 'spinning', 'blank', 'white screen', 'crash*', 'hang*',
      'not updating', 'won\'t open', 'wont open', 'out of date', 'old block'] },
  { key: 'cemetery', color: '4b4b4b',
    owner: 'Cemetery and Meat Grinder',
    where: 'cemetery.html, js/v2-cemetery-*.js, js/v2-cem-*.js, js/v2-grinder.js, js/v2-sac-guard.js',
    test: 'node tools/score-no-freeze-test.js; node tools/wallet-ladder/cemetery-check.js',
    words: ['grave*', 'cemetery', 'zombie*', 'seance', 'séance', 'halo*', 'resurrect*', 'grinder', 'meat grinder', 'dust', 'sacrific*',
      'unleash*', 'dig', 'digging', 'dug', 'altar*', 'raise*'] },
  { key: 'hatch', color: 'fbca04',
    owner: 'Eggs, hatching and boxes',
    where: 'js/v2-art.js, js/v2-spins.js, js/v2-gift.js (starter pack), js/v2.js (hatch reveal, unopened eggs)',
    test: 'node tools/hatch-unopened-test.js',
    words: ['hatch*', 'egg*', 'box*', 'shock box', 'reveal*', 'starter', 'welcome gift', 'gift pack', 'spin*', 'roll*'] },
  { key: 'gear', color: '0e8a16',
    owner: 'Gear, closet and looks',
    where: 'js/v2-gear.js, js/v2-dress.js, js/v2-closet.js, js/v2-gearbook.js, js/v2-looks.js, shop.html',
    test: 'node tools/closet-test.js',
    words: ['gear', 'armor', 'armour', 'headwear', 'helmet', 'hat', 'grip', 'drip', 'guise', 'footwear', 'shoe*', 'wardrobe', 'outfit*',
      'dress*', 'forge', 'shop', 'looks', 'crate*'] },
  { key: 'breeding-market', color: 'e99695',
    owner: 'Breeding, Motel and Spam City market',
    where: 'breed.html, js/v2-motel*.js, js/v2-sales.js, js/v2-open-listings.js',
    test: 'node tools/motel-partner-test.js',
    words: ['breed*', 'motel', 'hybrid*', 'mate', 'baby', 'spam city', 'listing*', 'sell*', 'sold', 'buy*', 'bought', 'swap*',
      'orderbook', 'dex', 'token*', 'tokenize*', 'mint*', 'gifting', 'gifted', 'send pet', 'transfer*'] },
  { key: 'fights-raids', color: 'd93f0b',
    owner: 'Fights, raids, quests and Pantheon',
    where: 'fight.html, raid.html, pantheon.html, js/v2-arena*.js, js/v2-raid*.js, js/v2-quests.js, js/v2-pantheon*.js',
    test: 'node tools/fight-gear-test.js',
    words: ['fight*', 'battle*', 'arena', 'circus', 'duel*', 'raid*', 'boss', 'quest*', 'pantheon', 'god*', 'seat*', 'throne', 'challenge*', 'accept*'] },
  { key: 'feeding', color: 'c2e0c6',
    owner: 'Feeding, Pantry and chores',
    where: 'js/v2-pantry.js, js/v2-chores.js, js/v2-daily-loot.js',
    test: 'node tools/pantry-test.js',
    words: ['feed*', 'fed', 'food', 'meal*', 'pantry', 'hungry', 'hunger', 'starv*', 'snack*', 'chore*', 'died', 'dead', 'dying', 'loot'] },
  { key: 'my-pets', color: '1d76db',
    owner: 'My Pets, pet cards and pictures',
    where: 'pets.html, pet.html, js/v2-mypets-*.js, js/v2-pet-card.js, js/v2-render.js, js/pet-score.js, js/species-registry.js',
    test: 'node tools/species-registry-test.js; node tools/pet-score-base-test.js',
    words: ['my pets', 'pet card', 'picture*', 'sprite*', 'image*', 'art', 'display*', 'score*', 'rank*', 'rarity', 'mythic*',
      'legendary', 'name*', 'missing pet*', 'pets missing', 'pet missing', 'wrong pet*', 'discard*', 'hide', 'hidden', 'filter*', 'sort*'] },
  { key: 'hatchbot', color: '006b75',
    owner: 'HatchBot and the Telegram mini app',
    where: 'hatchbot/announce.js, hatchbot/worker.js, hatchbot/auto.js, tg/',
    test: 'node tools/hatchbot-fast-test.js',
    words: ['hatchbot', 'bot', 'telegram', 'post*', 'mini app', '/status', 'swamp report', 'keeper'] },
];
const TRIAGE = { key: 'triage', color: 'ededed', owner: 'Not sorted yet: read it and pick an area', where: '', test: '', words: [] };

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rx = w => new RegExp('(^|[^a-z0-9])' + esc(w.toLowerCase()).replace(/\\\*$/, '[a-z\']*').replace(/ /g, '\\s+') + (w.endsWith('*') ? '' : '(?![a-z0-9])'), 'i');
AREAS.forEach(a => { a.rx = a.words.map(rx); });

/** route(text): { areas: [area...] (best first, at most 3), labels: [...], top: bool, owner: area }. */
function route(text) {
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  const hits = AREAS.map((a, i) => ({ a, i, n: a.rx.filter(r => r.test(t)).length })).filter(h => h.n > 0);
  /* most matching words first; a tie goes to the earlier area (wallet / burns before everything) */
  hits.sort((x, y) => y.n - x.n || x.i - y.i);
  let areas = hits.slice(0, 3).map(h => h.a);
  /* any wallet / burn word makes it top priority and puts that area first, whatever else it mentions */
  const money = areas.length && hits.find(h => h.a.top);
  if (money) areas = [money.a].concat(areas.filter(a => a !== money.a)).slice(0, 3);
  if (!areas.length) areas = [TRIAGE];
  const top = areas.some(a => a.top);
  const labels = ['player-bug'].concat(areas.map(a => 'area:' + a.key), top ? ['priority:top'] : []);
  return { areas, labels, top, owner: areas[0] };
}

/** routeNote(r): the markdown block bugs-to-issues.js adds to the issue body. */
function routeNote(r) {
  const lines = ['### Routing', (r.top ? '🔥 **Top priority: wallet / burn report.** Burned XCPETS are real money. Check the sign gate first.\n' : '') +
    '**Owner:** ' + r.owner.owner + ' (`area:' + r.owner.key + '`)'];
  if (r.owner.where) lines.push('**Where to look:** ' + r.owner.where);
  if (r.owner.test) lines.push('**Test:** `' + r.owner.test + '`');
  if (r.areas.length > 1) lines.push('**Also mentions:** ' + r.areas.slice(1).map(a => a.owner + ' (`area:' + a.key + '`)').join(', '));
  return lines.join('\n');
}

/** labelDefs(): every label the router can put on an issue, for creating them on GitHub. */
function labelDefs() {
  return AREAS.concat([TRIAGE]).map(a => ({ name: 'area:' + a.key, color: a.color, description: ('Player bug area: ' + a.owner).slice(0, 100) }))
    .concat([{ name: 'priority:top', color: 'b60205', description: 'Wallet or burn bug: real money, fix first' }]);
}

module.exports = { AREAS, TRIAGE, route, routeNote, labelDefs };
