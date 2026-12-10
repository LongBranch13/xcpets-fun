/* HatchBot's plain answers to the questions players ask most (Dec 5 2026, Jake: the Guide-matched answers were "hard to read", and
 * "what is a dip?" came back inside the fight/breed text). Each answer = one plain first sentence, then at most two short lines, then
 * the Guide link. Checked first, in this order (the most specific topic first), before the Guide matcher.
 *
 * Numbers never go in as bare text. {$69=C.hatch} is a price: base 69, shown at today's halvings (like the Guide's data-cost), and
 * {6=V.BREED_CAP_V2} is any other rules number. tools/guide-rules-test.js checks every one against js/v2-rules.js (same names as the
 * Guide's data-ck / data-rv), so a rules change turns the test red until this file changes too.
 * {halvings} and {cp} are filled from api/meta.json (halvings so far, the community pet now). */
const G = "xcpets.fun/guide.html", R = "xcpets.fun/rules.html"; /* guide-redirect-1205: old pages forward here (tools/build-guide-redirects.js MAPS) */
export const FAQ = [
  { id: "dip", re: /\b(pool ?)?dips?\b|pet:dip/, url: G + "#fight", a: [
    "A Pool Dip cuts the breed cooldown a pet has left in half.",
    "Burn pet:dip:ID for {$345=V.DIP_COST} XCPETS, once per cooldown."] },
  { id: "pantry", re: /\bpantry\b|pet:(pantry|pp|px)\b/, url: G + "#daily", a: [
    "The 🥫 Pantry is prepaid food: burn any amount with pet:pantry and it becomes meals that can only feed your pets.",
    "At the start of each game day it feeds the pets on its list, hungriest first.",
    "Add pets with pet:pp, take them off with pet:px."] },
  { id: "chores", re: /\bchores?\b|pet:dc\b/, url: G + "#daily", a: [
    "🧹 Daily chores (pet:dc) does WAGMI, Feed all and all your saved spins in one burn.",
    "It costs just the meals, and skips any part with nothing to do."] },
  { id: "golden", re: /\bgolden eggs?\b/, url: G + "#daily", a: [
    "A Golden Egg is a free Egg that rolls its rarity 3 times and keeps the best roll.",
    "🎁 Daily loot gives one {4=LT(3)}% of the time (and every 7th day in a row as a Gold Chest); the Welcome gift's last egg is one too."] },
  { id: "loot", re: /\b(daily )?loot\b|\bchests?\b|pet:loot/, url: G + "#daily", a: [
    "🎁 Daily loot is a free roll once a game day: burn pet:loot for 1 dander.",
    "{60=LT(0)}% 1 Pantry meal, {25=LT(1)}% 3 meals, {10=LT(2)}% a free Egg, {4=LT(3)}% a Golden Egg, {1=LT(4)}% a Lucky Egg (always Legendary). Never gear.",
    "Come back every day: every 7th day in a row is a Gold Chest."] },
  { id: "wagmi", re: /\b(wagmi|ngmi|streaks?)\b/, url: G + "#rankings", a: [
    "Burn pet:wagmi (1 dander) once a game day to keep your 🔥 WAGMI streak.",
    "The first {5=V.WAGMI_PRIZE_N} wallets each day also get a saved Pepe Wheel spin."] },
  { id: "welcome", re: /\bwelcome( gift| pack)?\b|starter pack|pet:welcome/, url: G + "#daily", a: [
    "The 👋 Welcome gift is a one-time starter pack for wallets that held XCPETS at block {977947=V.WELCOME_SNAPSHOT_BLOCK} but had never played.",
    "Burn pet:welcome (1 dander) for {3=V.WELCOME_EGGS} free Eggs and {3=V.WELCOME_MEALS} Pantry meals."] },
  { id: "grinder", re: /\b(meat ?)?grind(er|ing|s)?\b|\bmeat\b|\bsausages?\b|\baspies?\b|pet:grind/, url: G + "#cemetery", a: [
    "The 🥩 Meat Grinder turns pets you discarded into meat: pet:grind ({$69=V.GRIND.COST} XCPETS) grinds up to {2000=V.GRIND.MAX} of them.",
    "Meat: Common {1=V.GRIND.MEAT[0]}, Uncommon {2=V.GRIND.MEAT[1]}, Rare {5=V.GRIND.MEAT[2]}, Legendary {20=V.GRIND.MEAT[3]}. Every {250=V.GRIND.SPIN_EVERY} meat = a saved spin, every {1000=V.GRIND.EGG_EVERY} = a Sausage Egg.",
    "It never grinds Mythics, Gods or one-of-a-kind pets."] },
  { id: "discard", re: /\b(discard\w*|un-?hide|hide|hidden|restore\w*|releas\w*)\b|pet:(hd|hu|rel)\b/, url: G + "#cleanup", a: [
    "Discard (pet:hd, 1 dander) takes pets out of your feeds, chores, Pantry, Pepe Wheel and breeding. They stay yours.",
    "pet:hu brings them back for the same tiny burn. Discarded pets can also go into the Meat Grinder."] },
  { id: "spins", re: /\b(saved|free|extra) ?spins?\b|\buse (my |all )?spins\b|\brare room\b|pet:ut\b/, url: G + "#gear", a: [
    "Saved spins (from Fire Sales, raids, WAGMI, Mythic overflow and the Grinder) are used in the Rare Room.",
    "Pick the pets, then one tiny burn uses up to {10=V.SPINS_MAX_PER_BURN} spins."] },
  { id: "dust", re: /\b(gear )?dust\b|pet:(dustroll|smash)/, url: G + "#gear", a: [
    "Gear Dust comes from lucky drops ({10=V.LUCKY_DUST} Dust each) and from smashing spare gear (pet:smash).",
    "{100=V.DUST_ROLL} Dust buys a gear roll: pet:dustroll:ID."] },
  { id: "stentor", re: /\b(stentor\w*|shriek|ark)\b|hatchstentor/, url: R + "#stentor", a: [
    "The 🔊 Stentorian Shriek Ark (pet:hatchstentor, {$500000=C.hatchstentor} XCPETS) hatches {1000=V.STENTOR_N} eggs in one burn.",
    "No Commons, and about {40=V.STENTOR_TIER_10K[3]/100}% come out Legendary."] },
  { id: "electric", re: /\b(electric|shock ?box|zap)\b|hatchzap/, url: R + "#electric", a: [
    "The ⚡ Electric Shock Box (pet:hatchzap, {$100000=C.hatchzap} XCPETS) hatches {1000=V.ELECTRIC_N} Electric Eggs in one burn.",
    "Better odds: Legendary {8=V.ELECTRIC_TIER_10K[3]/100}%, Rare {22=V.ELECTRIC_TIER_10K[2]/100}%, Uncommon {40=V.ELECTRIC_TIER_10K[1]/100}%, Common {30=V.ELECTRIC_TIER_10K[0]/100}%."] },
  { id: "god", re: /\b(gods?|pantheon|seats?|throne)\b|pet:(unleash|throne)/, url: R + "#mythic-gods", a: [
    "A Mythic God is a Mythic zombie that wins its Resurrection. There are {21=V.MG.SEATS} Pantheon seats ever.",
    "The road: unleash a starving zombie on your Mythic (pet:unleash:ID), raise the Mythic grave it leaves, then resurrect that Mythic zombie.",
    "When the seats are full, a new God can challenge a seated one: pet:throne:GOD:SEAT, {$690=V.MG_COSTS.throne} XCPETS, once a day.",
    "One seat per wallet: a wallet that already sits on a seat gets its next God with no seat, and can't challenge for a second."] },
  { id: "looks", re: /\b(halo|laurels|wings|auras?|holo|foils?|looks?|cosmetics?|flex forge|galaxy skin|neon trail)\b|pet:look/, url: "xcpets.fun/rules.html#earned-looks", def: [[/flex forge/, "The Flex Forge is where you put a pet's looks on or take them off, right on the pet's page."], [/\bhalo\b/, "A Halo is a look a pet earns by finishing {10=V.EARN.haloQuests} Mythic quests."]], a: [
    "Looks are extras a pet earns by what it does: Halo, Laurels, Wings, Flame aura and more. They change how it looks, not its stats.",
    "Turn them on or off in the Flex Forge on the pet's page (pet:look:ID:CODE:on|off, 1 dander)."] },
  { id: "zombie", def: [[/\bseances?\b/, "A seance raises a grave in the Pet Cemetery as a zombie: you offer some of your discarded pets."], [/\b(graves?|cemetery|graveyard)\b/, "A grave is what a pet leaves in the Pet Cemetery when it dies."], [/\bresurrect/, "A Resurrection brings a zombie back to life."], [/\bzombies?\b/, "A zombie is a dead pet raised from its grave in the Pet Cemetery."]], re: /\b(zombies?|resurrect\w*|seances?|graves?|cemetery|graveyard|halo)\b/, url: G + "#cemetery", a: [
    "Graves in the Pet Cemetery can be raised as zombies by offering some of your discarded pets (a seance), and a zombie can be brought back with a Resurrection.",
    "A failed Resurrection turns the zombie to dust, so check the odds the Cemetery shows before you burn.",
    "A starving zombie can also be unleashed on your own Mythic to try for a God."] },
  { id: "firesale", re: /\bfire ?sales?\b|captain dan/, url: G + "#community", a: [
    "Captain Dan calls Fire Sales from lucky blocks: {6=V.FIRE.WARN} blocks of warning, then {36=V.FIRE.LEN} blocks where every burn costs {31=V.FIRE.PAY*100}% of the usual amount."] },
  { id: "halving", re: /\bhalv(ing|ings|e|es|ed)\b/, url: G + "#community", a: [
    "Each time a community pet reaches Mythic and goes to Cold Storage, every burn costs half, {6=V.HALVING_DELAY} blocks later.",
    "Halvings so far: {halvings}. Every price I quote is already halved."] },
  { id: "community", re: /\bcommunity pets?\b|\bcold storage\b|\b(white )?rabbit\b|\bgroyper\b|\b1 in 777\b/, url: G + "#community", a: [
    "Every burn by anyone also feeds the community pet, now {cp}.",
    "When it reaches Mythic it goes to Cold Storage, the next one arrives, and 6 blocks later every cost halves.",
    "/status shows how close it is."] },
  { id: "raid", re: /\b(raids?|raiding|boss(es)?)\b|pet:raid/, url: R + "#raids", a: [
    "A Raid Boss shows up every {1008=V.RAID.EVERY} blocks (about a week) and everyone burns together to bring it down.",
    "Attack with pet:raid:ID for {$69=V.RAID.MIN} XCPETS or more, once per pet per day. Bigger burns and older, rarer pets hit harder.",
    "Rewards only if the boss falls. /status shows the boss now."] },
  { id: "quest", re: /\bquests?\b|pet:quest/, url: R + "#jackpot-eggs", a: [
    "Quests send a Mythic away for loot: pet:quest:ID:Q.",
    "A lucky quest can bring home a jackpot egg."] },
  { id: "fight", re: /\b(fights?|fighting|battles?|arena|circus|duels?|challenge|pvp)\b|pet:(fight|accept)/, url: G + "#fight", a: [
    "Fights happen in X Circus Kekimus on Play: you challenge for {$690=C.fight} XCPETS and the other owner accepts for {$690=C.accept} within {144=V.FIGHT_WINDOW} blocks.",
    "Pets must be Juvenile or older and fed; one fight per pet per day.",
    "The loser can lose one worn piece of gear (★ pieces never)."] },
  { id: "breed", also: "times", re: /\b(breed\w*|bred|babies|baby|hybrids?|motel|goody'?s|mate|mating)\b|pet:breed/, url: G + "#breed", a: [
    "Two Adult-or-older pets can breed for {$135=C.breed} XCPETS (pet:breed:A:B, or at Gooby's Motel), and the new pet arrives as an Egg.",
    "Each pet can breed {6=V.BREED_CAP_V2} times, {1008=V.BREED_COOLDOWN} blocks (a week) apart. If the partner is someone else's, they accept for another {$135=C.breed}.",
    "Two different species often make a hybrid."] },
  { id: "mythic", def: [[/\bmythics?\b/, "Mythic is the last stage a pet grows into. Mythics never eat and never starve."]], re: /\bmythics?\b/, url: G + "#feed", a: [
    "Fed every day, a pet turns Mythic on its own after 9 meals (about 9 days), {$69069=V.THRESHOLDS[5]} XCPETS in all at today's prices.",
    "Once you raise a Mythic yourself, your other pets turn Mythic after just {$21000=V.MYTHIC_DISCOUNT_CARE} XCPETS of meals.",
    "Mythics don't eat and never starve."] },
  { id: "die", also: "feed fed meal", re: /\b(die|dies|died|dying|dead|death|starv\w*|neglect\w*|alive)\b|\b(don'?t|do not|didn'?t|forg[eo]t to|stop|miss(ed)?( a)?) (feed|feeding|meal|day)\b|\bnot fed\b/, url: G + "#death", a: [
    "A pet dies after 7 full days without a meal. From day 3 without one it can't fight or breed.",
    "Dead pets go to the Pet Cemetery and leave the game after a wait: Common and Uncommon {7=V.retireTierDays({tier:0})} game days, Rare {14=V.retireTierDays({tier:2})}, Legendary longer.",
    "Mythics never starve."] },
  { id: "feed", re: /\b(feed\w*|fed|meals?|food|hungry|eat|eats|eating)\b|pet:(feed|fr|fm)\b/, url: G + "#feed", a: [
    "Each pet needs one meal a day (a game day is {144=V.BLOCKS_PER_DAY} blocks), and only its owner can feed it.",
    "Meals: Hatchling {$4140=M(1)}, Juvenile {$6900=M(2)}, Adult {$9660=M(3)}, Elder {$9200=M(4)} XCPETS. Mythics don't eat.",
    "Feed all hungry on Play feeds the whole herd in one burn."] },
  /* dyn: built in ask.js from the Pet Guide's own "Which species can hatch at each tier" list, so a new species needs no edit here */
  { id: "species", dyn: "species", re: /\b(species|pet ?types?|types? of pets?|kinds? of pets?|(which|what) (pets|animals|characters)|name (the |all |some )?(pets|types|species)|list (of )?(the |all )?pets|characters)\b/, url: G + "#pets", a: [] },
  { id: "egghatch", also: "won't", re: /\b(when|why|how (do|does|can|long))\b.*\beggs?\b.*\bhatch(es|ed|ing)?\b|\beggs?\b.*\b(not|won'?t|didn'?t|never) hatch|\bhatch (my|an|the|these|those) eggs?\b|\bopen (my |an |the )?eggs?\b/, url: G + "#hatch", a: [
    "An egg hatches when you feed it one {$69=M(0)} meal: press Feed on it in Play.",
    "That hatching meal doesn't use up the pet's meal for the day. Eggs from breeding hatch the same way."] },
  { id: "mypets", re: /\bhow many pets (do|have|did) i\b|\b(see|check|find|show|count) (all )?my pets\b|\bwhere (are|is) my pets?\b/, url: "xcpets.fun", a: [
    "Open My Pets on xcpets.fun with your wallet connected, or send me your wallet address (bc1…) and I'll count them."] },
  { id: "hatch", re: /\bhatch\w*|\beggs?\b|pet:hatch/, url: G + "#hatch", a: [
    "Burn {$69=C.hatch} XCPETS with pet:hatch on Play to get an egg, then feed the egg one {$69=M(0)} meal to hatch it.",
    "Packs cost less per egg: pet:hatch12 = 12 eggs for {$690=C.hatch12}, pet:hatch144 = 144 eggs for {$6900=C.hatch144}.", /* faq-num-ok: the pack sizes are the tag names */
    "The block decides species and rarity, so nobody can predict them."] },
  { id: "stages", re: /\b(stages?|grow\w*|hatchling|juvenile|adult|elder|level\w*|evolv\w*|age)\b/, url: G + "#feed", a: [
    "Fed every day, a pet grows Hatchling, Juvenile (day 2), Adult (day 4), Elder (day 6), then Mythic (day 9).",
    "Fights open at Juvenile, breeding at Adult."] },
  { id: "gear", re: /\b(gear|spins?|wheel|rolls?|rolling|headwear|armor|armour|drip|guise|grip|ride|hats?|items?|outfits?|forge|equip\w*)\b|pet:(spin|gearup|wear|fuse)/, url: G + "#gear", a: [
    "A gear roll (pet:spin, {$345=C.roll} XCPETS) puts a new piece on one of your pets. Rarer pets get picked more often.",
    "Pick the slot with pet:spin:SLOT. pet:gearup puts your best spare pieces on, pet:smash melts spares into Gear Dust."] },
  { id: "sell", def: [[/spam city/, "🛒 Spam City is where players sell, buy, swap and gift pets."]], also: "friend give send buyer", re: /\b(sell\w*|gift\w*|trade|trading|swap\w*|transfer\w*|send (a |my )?pets?|deed|dex|spam city|tokeni[sz]\w*)\b|pet:deed/, url: G + "#trade", a: [
    "To gift pets, open 🛒 Spam City, pick them, paste your friend's Bitcoin address and press Send.",
    "To sell, list the pet's token on the Counterparty DEX for XCPETS or XCP. Whoever holds a pet's token owns the pet."] },
  { id: "fees", also: "stuck slow late waiting", re: /\b(fees?|sats?|sat\/vb|mempool|pending|unconfirmed|confirm\w*|stuck)\b/, url: G + "#fair", a: [
    "Every burn is a Bitcoin transaction, so it also pays a small BTC fee. The game picks a rate that should confirm within about an hour.",
    "A burn counts once it is in a block. Until then it shows as pending under Your burns."] },
  { id: "dander", re: /\bdander\b/, url: G, a: [
    "1 dander = 0.00000001 XCPETS, the smallest amount there is.", /* faq-num-ok: what a dander is */
    "Tiny 1-dander burns do WAGMI, daily loot, Discard and the gear forge."] },
  { id: "wallet", re: /\b(which|what|best) wallet\b|\bwallet (do|should|to)\b|\b(phone|mobile|iphone|android|casa|tookan|xcp wallet|extension)\b/, url: G + "#start", a: [
    "Use the XCP Wallet extension in desktop Chrome, or open xcpets.fun in the Casa Tookan app on a phone.",
    "Every burn shows its amount, tag and fee first, and nothing burns until you approve it in your wallet."] },
  { id: "buy", re: /\b(where|how)\b.*\b(buy|get|purchase)\b.*\b(xcpets|tokens?)\b/, url: G + "#start", a: [
    "Get XCPETS on xcp.fun/XCPETS, plus a little BTC in the same wallet for network fees."] },
  { id: "start", re: /\bhow (do|can|to|does) (i |you |one |we )?(start|begin|play|get started|join)\b|\bnew (here|player|to (this|xcpets|the game))\b|getting started|\bfirst steps?\b/, url: G + "#start", a: [
    "Get XCPETS on xcp.fun/XCPETS, connect your wallet on Play, and burn {$69=C.hatch} XCPETS to hatch your first egg.",
    "Feed it every day. Fights open at Juvenile, breeding at Adult.",
    "The Big Beautiful Tutorial on the site walks you through it."] },
  { id: "what", re: /\bwhat (is|'s|s) (xcpets|this game|this|the game)\b|\bwhats (xcpets|this)\b/, url: G, a: [
    "XCPETS is a pet game on Bitcoin: you play by burning XCPETS tokens with short tags, and the whole game is rebuilt from the chain.",
    "Hatch eggs, feed pets every day, grow them to Mythic, fight, breed and raid."] },
  { id: "rarity", re: /\b(rarity|rarities|tiers?|rarest|legendar(y|ies)|uncommons?|commons?|rares?)\b/, url: G + "#tiers", a: [
    "Pets come in four tiers: Common, Uncommon, Rare and Legendary. The block hash decides it when the egg is made.",
    "Rarer pets get picked more often on the Pepe Wheel, and tier caps how rare their gear can be."] }
];
/** fill(line, done, cp): a FAQ line with its numbers as they are now. */
export function fill(line, done, cp) {
  return line.replace(/\{(\$?)([\d.]+)=(?:[^{}]|\{[^{}]*\})+\}/g, (s, cost, n) => {
    const v = cost ? Math.round(+n / Math.pow(2, done || 0) * 1e8) / 1e8 : +n;
    return v.toLocaleString("en-US", { maximumFractionDigits: 8 });
  }).replace(/\{halvings\}/g, String(done || 0)).replace(/\{cp\}/g, cp || "the one on Play");
}
/** faqFor(question): the first FAQ entry whose pattern the question hits, or null. */
export function faqFor(q) {
  const t = String(q || "").toLowerCase().replace(/[’`]/g, "'");
  return FAQ.find((f) => f.re.test(t)) || null;
}
