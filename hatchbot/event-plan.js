/* HatchBot event plan (Dec 2 2026). Every kind of line the rules write to the game log (js/v2-rules.js w.log) is listed here with what
 * HatchBot does about it, so a new kind of moment can never ship silently again: Pantheon seat battles (kind 'throne') shipped Nov 26 2026
 * with no post, and the first God (kind 'mgrise', block 978,357) went out as a plain one-liner. tools/hatchbot-event-plan-test.js fails
 * when the rules write a kind that is not listed here, and announce.js warns in its run log when the live world shows an unlisted kind.
 *   post:   'announce'  = hatchbot/announce.js posts it (collect: the log loop, or the hook named in `via`)
 *           'worker'    = the Cloudflare bot (hatchbot/auto.js) posts it (battles, tokenized roundup, daily recap)
 *   quiet:  a reason. Quiet means "not its own post", on purpose: routine steps, or a step whose RESULT is the post.
 * Big moments that are not log lines (raids, seasons, halvings, Fire Sales, mutants, Kekmas finds; new Mythics are NOT posted since
 * Dec 2 2026, Jake: "Its common") are posted from their own
 * tables in collect(); see BIG_TABLES. */
'use strict';
const P = (via) => ({ post: 'announce', via: via || 'log' }), W = (why) => ({ post: 'worker', why }), Q = (why) => ({ quiet: why });
const PLAN = {
  /* ---- history moments: announce, TOP priority */
  mgrise: P('pantheon'), mgseat: P('pantheon'), throne: P('pantheon'),
  /* ---- big moments: announce */
  raise: P(), resurrect: P(), unleash: P(), mgmeal: P(), mzfull: P(), crumble: P(), hunt: P(), loot: P(), grant: P(),
  homercold: P(), rabbitcold: P(), groypcold: P(),
  godseal: Q('one rules line at the God seal gate (the rule ships with its own news)'),
  lazarus: P(),                                        /* SPECIAL CROSSES: a Lazarus died and rose by itself as a zombie */
  warage: P(),                                         /* ETERNAL WAR: an Age won (Jake: a HatchBot post per Age win) */
  breed: P('motel'),                                   /* held for the Motel roundup every ~6 h (PR 283) */
  gift: P('gifts'), swap: P('gifts'),                  /* tools/hatchbot-gifts.js: Legendary / Mythic gifts and swaps */
  /* ---- the Cloudflare bot */
  fight: W('battle results'), fightDone: W('battle results'), deed: W('tokenized pets roundup every 6 h'), tokenMove: W('tokenized pets roundup'),
  /* ---- quiet on purpose */
  rejected: Q('a refused burn: never news'), feed: Q('every meal'), hatch: Q('every egg; rare ones post as mutants, Kekmas finds, season legends'),
  roll: Q('gear rolls: thousands a day'), token: Q('roll tokens'), gearup: Q('gear housekeeping'), gearoff: Q('gear housekeeping'), gearfix: Q('gear housekeeping'),
  wear: Q('gear housekeeping'), rewear: Q('gear housekeeping'), smash: Q('Gear Forge step'), fuse: Q('Gear Forge step'), spart: Q('gear part'),
  croll: Q('community gear roll'), founder: Q('old founder grant (Oct 2026)'), fightVoid: Q('a fight that did not happen'),
  swapOffer: Q('an offer; the swap itself posts'), swapClose: Q('a closed offer'), listing: Q('market listing'), unsell: Q('market listing'), sign: Q('market signature'),
  pledge: Q('a step on the road; the Resurrection result posts'), seance: Q('a step on the road; the rise posts'), grave: Q('a step on the road'), altarClosed: Q('a step on the road; the result posts'),
  mgsafe: Q('a Mythic marked safe from unleash'), mgcancel: Q('an unleash called off: nothing happened'), mythicKeep: Q('housekeeping'),
  war: Q('Eternal War orders: sides, enlisting, switches, pledges'), warclash: Q('the daily Eternal War Clash: one a day; the Age win posts'), warduel: Q('Champion Duels: the Swamp Report and the Age win carry them; keeps the daily post count'),
  zfeed: Q('zombie meals'), halo: Q('One Sacrifice switch-on: held halo pledges turned into halo points (one-time bookkeeping)'), zsteal: Q('zombie battle steal (fight result)'), cfeed: Q('community pet meal (its Mythic posts)'),
  grind: Q('Meat Grinder runs: many a day'), dip: Q('Pool Dip'), chores: Q('daily chores'), pantry: Q('Pantry meals'), raidPrize: Q('the raid result post already covers it: 1 Pantry meal per hitter'), quest: Q('quest steps'), wagmi: Q('WAGMI burns'),
  welcome: Q('welcome gift claims'), rumble: Q('rumble entries'), rugAd: Q('Rug Me ads'), rugUnad: Q('Rug Me ads'), kekcard: Q('Kek card'),
  raid: Q('raid hits: the raid table posts boss in / HP / kill / escape'), season: Q('season steps: the season table posts'),
  breedReq: P('motel'), rpl: Q('replay marker'), skip: Q('skipped burn'), plain: Q('plain burn'), hi: Q('hello burn'),
  aura: Q('a look change'), look: Q('a look change'), backdrop: Q('a backdrop change'), fusion: Q('a Kekafab fusion: shown on the pet; a new routine post type waits for a daily-total check'), fission: Q('a Kekafab fission: 3 eggs, like a hatch (no hatch posts)'),
  tokenBurnAddr: Q('token housekeeping'), tokenGone: Q('token housekeeping'), tokenMoveIgnored: Q('token housekeeping'),
  wizcold: Q('Wizard era, done (Oct 2026)'), kekcold: Q('Lord Kek era, done'), funtrumpcold: Q('FUNTRUMP era, done'), wizhat: Q('Wizard era, done')
};
/* moments that come from world tables, not log lines: collect() must keep a post for each (the test checks their keys exist) */
const BIG_TABLES = ['raid-open-', 'raid-kill-', 'raid-esc-', 'raid-hp-', 'season-open-', 'season-legend-', 'season-end-', 'season-supply-', 'kekmas-find-', 'mutant-', 'pantheon-', 'throne-', 'mgrise0-'];
function planOf(kind) { return PLAN[kind] || null; }
module.exports = { PLAN, BIG_TABLES, planOf };
