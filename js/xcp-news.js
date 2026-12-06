/* WHAT'S NEW + WHAT'S FIXED (Dec 4 2026, win-back plan ideas 2 and 10; Jake approved the plan, built from the ideas inventory).
 * One list, used by the welcome-back screen on Play (js/v2-comeback.js: "since you left") and by fixed.html ("what's fixed").
 * Each row: { block, day, kind: 'new' | 'fix', icon, title, line, href }. block = the block it went live at (or about then): the
 * welcome-back screen shows the rows above a player's last burn. Newest first. Display only: words, never rules.
 * Add a row when something players notice ships (a feature, or a fix to something players hit). Test: tools/comeback-test.js. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.XcpNews = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var ROWS = [
    { block: 978985, day: '2026-12-06', kind: 'new', icon: '🐣', title: 'Buy and hatch in one burn', line: 'A new egg can arrive already hatched: the egg and its first meal in one burn.', href: 'play.html' },
    { block: 978985, day: '2026-12-06', kind: 'new', icon: '🎽', title: 'Play prizes and gear crates', line: 'Every raid hitter and both sides of a finished fight get a Pantry meal. Daily Loot can drop a gear crate, and a beaten raid boss drops gear for the top 3.', href: 'raid.html' },
    { block: 978985, day: '2026-12-06', kind: 'new', icon: '💌', title: 'Breed asks last a week', line: 'An ask at Gooby\'s stays open 7 days. If nobody answers, what you paid goes back into your Pantry.', href: 'breed.html' },
    { block: 978925, day: '2026-12-05', kind: 'fix', icon: '👛', title: 'No double burn after a lost send', line: 'If the wallet window closes before you see it finish, the game checks the chain first, so the same burn is never sent twice.', href: '' },
    { block: 978880, day: '2026-12-05', kind: 'fix', icon: '📖', title: 'The Guide matches the rules', line: 'Every price and number in the Guide is read from the real game rules and checked on every change.', href: 'rules-short.html' },
    { block: 978800, day: '2026-12-04', kind: 'new', icon: '🎉', title: 'Results the moment the block lands', line: 'Your hatches, fights and breeds pop up when the block arrives, with share cards for big pulls and a days-to-Mythic line on every pet.', href: 'play.html' },
    { block: 978760, day: '2026-12-04', kind: 'fix', icon: '📱', title: 'Faster on cheap phones', line: 'No double downloads, lighter pages and pet pictures drawn off the main screen.', href: '' },
    { block: 978740, day: '2026-12-04', kind: 'new', icon: '✨', title: 'Shiny Legendaries and breed mutants', line: 'Breeding can now throw a mutant, Legendaries can come out Shiny, and your first Mythic pays some of its meals back.', href: 'pets.html' },
    { block: 978660, day: '2026-12-03', kind: 'fix', icon: '🛡️', title: 'One check before every burn', line: 'Every burn is checked against the real game rules before your wallet even opens. If it would do nothing, it is stopped and nothing is signed.', href: 'rules-short.html' },
    { block: 978640, day: '2026-12-03', kind: 'fix', icon: '⛏️', title: 'Burns confirm again', line: 'The network fee now follows what Bitcoin miners take this hour, so burns stop sitting stuck for hours.', href: '' },
    { block: 978630, day: '2026-12-03', kind: 'new', icon: '🐸', title: 'Hourly Swamp Report', line: 'HatchBot posts the hour\'s best pull, fights, raid HP and graveyard in the Telegram chat.', href: 'https://t.me/xcpets' },
    { block: 978570, day: '2026-12-02', kind: 'fix', icon: '🥫', title: 'Refused burns turn into Pantry meals', line: 'If the rules ever refuse a burn, its whole amount lands in your Pantry as food. Wasted XCPETS from before were paid back to 13 wallets.', href: 'play.html#pantryCard' },
    { block: 978520, day: '2026-12-02', kind: 'new', icon: '🪦', title: 'One-burn seance and zombie meals', line: 'Raise a dead pet in one burn, feed your zombies and pledge halos in the Pet Cemetery.', href: 'cemetery.html' },
    { block: 978500, day: '2026-12-02', kind: 'fix', icon: '🧊', title: 'The Pet Cemetery stopped freezing', line: 'Big wallets can dig, offer and raise without the page locking up.', href: 'cemetery.html' },
    { block: 978380, day: '2026-12-02', kind: 'new', icon: '🌕', title: 'The Pantheon: Gods take their seats', line: 'The first God rose at block 978,357. Seats can be fought for.', href: 'pantheon.html' },
    { block: 978360, day: '2026-12-02', kind: 'new', icon: '🔥', title: 'THE FURNACE and the Hall of Fame', line: 'Burn ladder badges and a statue for the biggest burners.', href: 'ranking.html' },
    { block: 978350, day: '2026-12-02', kind: 'new', icon: '👛', title: 'Wonder Wallet works too', line: 'Burn with Wonder Wallet as well as XCP Wallet.', href: '' },
    { block: 977990, day: '2026-11-28', kind: 'new', icon: '🎁', title: 'Free starter pack for holders', line: 'Wallets that held XCPETS before they ever played can claim 3 eggs (one Golden) and 3 meals, once.', href: 'play.html' },
    { block: 977960, day: '2026-11-28', kind: 'new', icon: '🟢', title: 'Live pets', line: 'Your pets update with every Bitcoin block. No reload, no waiting for the page to rebuild.', href: '' },
    { block: 977944, day: '2026-11-28', kind: 'new', icon: '🥚', title: 'Eggs hatch on their first meal', line: 'A new egg hatches the moment you feed it once, and that meal does not count against its daily food.', href: 'pets.html' },
    { block: 977930, day: '2026-11-27', kind: 'new', icon: '🎁', title: 'Daily Loot with real prizes', line: 'Open the chest once a day for Pantry meals or eggs. Keep the streak going for bigger chests.', href: 'play.html' },
    { block: 977580, day: '2026-11-25', kind: 'fix', icon: '☁️', title: 'The game loads even when our server is down', line: 'A backup copy of the world on the cloud keeps every page loading fast.', href: '' },
    { block: 977450, day: '2026-11-24', kind: 'fix', icon: '🚨', title: 'Never-freeze guards and phone alerts', line: 'The game server restarts itself if it ever stalls, and the team gets a phone alert within minutes.', href: '' },
    { block: 977440, day: '2026-11-24', kind: 'new', icon: '📱', title: 'Plan on your phone, sign on your computer', line: 'No wallet on your phone? Line up burns there and sign them all at once on your computer with one QR code.', href: '' },
    { block: 977265, day: '2026-11-23', kind: 'new', icon: '🥫', title: 'The Pantry', line: 'Top up a Pantry once and feed only the pets you pick, without a burn per meal.', href: 'play.html#pantryCard' }
  ];
  /** since(block, n): the newest n rows that went live after block (for the welcome-back screen) */
  function since(block, n) { var b = +block || 0; return ROWS.filter(function (r) { return r.block > b; }).slice(0, n || 5); }
  /** fixes(): the 'fix' rows, newest first (fixed.html) */
  function fixes() { return ROWS.filter(function (r) { return r.kind === 'fix'; }); }
  return { ROWS: ROWS, since: since, fixes: fixes };
});
