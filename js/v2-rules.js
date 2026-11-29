/*!
 * XCPETS v2 game rules (live game). Rules only: nothing here signs or broadcasts.
 * Pure + deterministic: world = replay(rows, blockHashes, ops, opts). rows = destroy rows {tx_hash, block_index, source, amount, tag};
 * ops = free local actions (equip) {block_index, kind:'equip', owner, petId, gid|null, slot}. No Math.random; all luck = sha256(block hash + tx + label).
 * Every number is a PROPOSAL for the owner to approve.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../generator/pet-core.js'), require('../bonus-gear.js'), require('./v2-gear.js'));
  else root.V2Rules = factory(root.PetCore, root.BonusGear, root.V2Gear);
})(this, function (PetCore, BonusGear, V2Gear) {
  'use strict';
  // ---------------------------------------------------------------- constants
  // CUTOFF_BLOCK (2026-10-14, GO_LIVE_CHECKLIST item 1): the ONE switch between the live rules and v2. Burns in blocks <= CUTOFF_BLOCK replay
  // exactly like live xcpets.fun (the frozen live engine, when one is attached with setLiveEngine / opts.live), then v2 rules apply from it on.
  // FINAL (Jake, 2026-10-14): CUTOFF_BLOCK = 971500 is INCLUSIVE = the LAST block replayed with the live rules ("at or before 971,500").
  // v2 rules apply from V2_FROM_BLOCK = CUTOFF_BLOCK + 1 = 971501. Every comparison below uses V2_FROM_BLOCK: block < V2_FROM_BLOCK <=> block <= CUTOFF_BLOCK (live).
  var CUTOFF_BLOCK = 971500;
  var V2_FROM_BLOCK = CUTOFF_BLOCK + 1; // first v2 block: v2 tags (fight/accept/rumble/breed, 69-min community feed) count from here
  var LIVE_DEATH_FROM_BLOCK = 971280, LIVE_UNIT = 1e8; // live real-core.js: death clock anchor; GameCore.UNIT (raw quantity per XCPETS)
  var BLOCKS_PER_DAY = 144, WEEK = 1008, NEGLECT_DAYS = 7, NEGLECTED_AFTER_DAYS = 3;
  var COSTS = { sd: 690, tt: 1380, join: 690, hatch: 69, roll: 345, feedMin: 69, feedMinV1: 7, fight: 690, accept: 690, rumble: 69, rumbleStake: 690, breed: 690, release: 0.00000001, wagmi: 0.00000001, give: 0.00000001, hi: 0.00000001, croll: 690, froll: 0.00000001 };
  var FEED_QUICK = [69, 690, 6900];
  var FEE_SATS = 1500;                 // fallback BTC miner fee estimate per burn tx (sats)
  var MAX_RELEASE_PER_BURN = 120, MAX_TAG_BYTES = 34;
  /* Multi-pet feed (2026-10-15, Jake): pet:fm:START:MASK feeds every pet in the base32 bitmask (same mask format as pet:rel) in ONE burn.
   * Inert until ACTIVATE_FEEDM_BLOCK: before it a pet:fm tag replays exactly as today (unknown pet: tag, community food only). */
  /* Community roll (2026-10-15, Jake approved): pet:c:roll[:SLOT] (SLOT = a v2 slot id: HEAD HAND BODY BACK FACE FEET) burns 690 and gives the
   * community pet Nakamoto one gear item right away (seed: block hash + tx, like a token roll). Inert until ACTIVATE_CROLL_BLOCK: before it the tag
   * replays exactly as before (unknown pet: tag, community food only). The 7 old 25,000 pet:c:roll burns are pre-cutoff (frozen live engine). */
  /* PET GIFTING (pet-gift preview, Phase 1, design/pet-market.md §1). pet:give:ID:P (P = recipient player # in base 32, 0-9A-V) moves a pet to
   * player P for a 1-dander burn (1 sat of XCPETS); pet:hi (1 dander) is a hello burn so a new wallet gets a player #. Player # = order of an
   * address's first XCPETS burn in history (block, then tx order), starting at 1; any burn counts, so it is derived from history alone.
   * Worn gear and the pet's bag move with the pet; the stash, saved spins, tokens, badges and rolls stay with the giver.
   * Locks: open fight, pending breed request, open ad / active listing (when those exist), dead / released / community pets.
   * A received pet waits GIVE_SETTLE blocks before it can be gifted again (also = one gift per pet per block). No randomness.
   * Inert until ACTIVATE_GIVE_BLOCK: before it pet:give / pet:hi replay exactly as today (unknown pet: tag, community food).
   * PLACEHOLDER: null = off. Set to Bitcoin tip + 6 at deploy. */
  /* SPAM CITY LAUNCH (owner, Oct 22 2026 10:07 PM CT): buying, selling (pet tokens) and gifting / batch gifting / swaps switch on TOGETHER.
   * Set ONLY this one block; ACTIVATE_GIVE_BLOCK and ACTIVATE_SALES_BLOCK both follow it. */
  var ACTIVATE_SPAM_CITY_BLOCK = 972729;
  var ACTIVATE_GIVE_BLOCK = ACTIVATE_SPAM_CITY_BLOCK, GIVE_SETTLE = 6, SWAP_WINDOW = 1008;
  /* TOKEN IS THE PET (owner final rule, Oct 23 2026): from the Spam City gate the ONLY way a pet changes hands is its token moving (send / MPMA /
   * DEX fill / dispenser...). pet:give, pet:gives and pet:swap / swapok / swapno burns do nothing (rejected, the 1 dander is spent as community food).
   * Below the gate nothing changes (they are unknown tags there anyway). */
  var TOKEN_ONLY = true, NO_BURN_GIFT = 'gifts are token sends now: send the pet token (Gift tab), pet:give / pet:gives / pet:swap burns do nothing';
  /* PET-FOR-PET SWAPS (same gate): pet:swap:MINE:THEIRS opens offer N (1, 2, ... in chain order); the owner of THEIRS burns pet:swapok:N to swap the owners
   * at that burn, only if the offer is open and within SWAP_WINDOW blocks, both pets still belong to the two players, are alive and pass the gift locks.
   * pet:swapno:N closes it (offerer = cancel, other owner = decline). Gear moves with each pet like a gift. 1 dander each, no randomness. */
  /* SPAM CITY RULES (owner, Oct 23 2026 6:59 AM CT), LIVE from ACTIVATE_SPAM_RULES_BLOCK = 972,783 (null would turn them off = old behaviour):
   *  1) a pet token sent to a burn address: the pet belongs to that address (out of play: nobody can sign for it), shown as "sent to a burn address".
   *  2) one move per pet per block: only the FIRST move of a pet in a block counts (block order = tx_index); later moves of it in that block are ignored.
   *  3) mint = tie: the FIRST issuance of a valid pet token (free numeric, qty 1, indivisible, locked, description = the pet's t/ID.json URL) by the pet's
   *     CURRENT owner ties it at once (no pet:deed burn needed) if the pet has no token. Third-party issuances are ignored (deedWhy: owner only).
   *  At the gate, every pre-sales-gate pet:deed tie that is still valid (owner unchanged, owner still holds the token) is honoured once (grandfather). */
  var ACTIVATE_SPAM_RULES_BLOCK = 972783;
  /* ONE TIE PATH (owner, Oct 24 2026 12:50 AM CT): there is ONE way to tokenize a pet: mint the token, then a separate pet:deed tie burn.
   * From ACTIVATE_ONE_TIE_PATH_BLOCK rule 3 (mint = tie) is off: a mint alone ties nothing. Pets already tied by a mint before it stay tied.
   * DEPLOYED Oct 24 2026 ~1:10 AM CT at tip 972890 + 6. null = off (mint = tie still applies). */
  var ACTIVATE_ONE_TIE_PATH_BLOCK = 972896;
  /* TOKEN REBIND GUARD (audit-fixes, Oct 24 2026; PREVIEW gate = tip + 6, re-set at merge): before it a pet:deed burn could tie a NEW token to a pet
   * whose current token its owner still holds; the old token then stays in the wallet as a stale token that no longer moves the pet, and could be
   * passed off to a buyer outside the shop. From the gate that rebind is refused: destroy the current token first (a new tie is still allowed when
   * the current token is out of sync, held by someone other than the pet's owner, or destroyed). null = off (old rule). */
  var ACTIVATE_DEED_REBIND_BLOCK = 973000; /* tip 972994 (mempool.space, Oct 24 2026 6:59 PM CT) + 6 */
  function rebindGuardOn(b) { return ACTIVATE_DEED_REBIND_BLOCK != null && b != null && Number(b) >= ACTIVATE_DEED_REBIND_BLOCK; }
  function oneTieOn(b) { return ACTIVATE_ONE_TIE_PATH_BLOCK != null && b != null && Number(b) >= ACTIVATE_ONE_TIE_PATH_BLOCK; }
  /** mintTiesOn(b): rule 3 (mint = tie) applies at block b. */
  function mintTiesOn(b) { return rulesOn(b) && !oneTieOn(b); }
  function rulesOn(b) { return ACTIVATE_SPAM_RULES_BLOCK != null && b != null && Number(b) >= ACTIVATE_SPAM_RULES_BLOCK; }
  /** isBurnAddr(a): a well-known provably unspendable address (Counterparty burn, Bitcoin Eater, 1111… and vanity XXXX… addresses). */
  var BURN_ADDRS = { '1CounterpartyXXXXXXXXXXXXXXXUWLpVr': 1, '1BitcoinEaterAddressDontSendf59kuE': 1, '1111111111111111111114oLvT2': 1, 'bc1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqquuu8': 0 };
  function isBurnAddr(a) { a = String(a || ''); return !!BURN_ADDRS[a] || /^1[1-9A-HJ-NP-Za-km-z]{0,20}X{12,}[1-9A-HJ-NP-Za-km-z]{0,8}$/.test(a) || /^1{20,}[1-9A-HJ-NP-Za-km-z]{0,12}$/.test(a); }
  function giveOn(b) { return ACTIVATE_GIVE_BLOCK != null && b != null && Number(b) >= ACTIVATE_GIVE_BLOCK; }
  var ACTIVATE_CROLL_BLOCK = 971519;  // Bitcoin tip 971,516 at 2026-10-15 00:40 CT + 3 (Jake approved)
  /* Roll tokens (2026-10-15, Jake approved): from ACTIVATE_TOKENS_BLOCK a pet that moves up a stage (hatching counts: single hatch and packs)
   * has a 25% chance of a roll token, and a pet that eats without a stage-up 2% (each pet of a bundled pet:fm feed rolls on its own); at most
   * one token per pet per burn. Seed = sha(block hash + tx + ':' + pet id + 'XCPETS:v2:token-drop'). A token turns into one free gear item right
   * away, rolled like a paid pet:roll (random open slot, same pool) from sha(block hash + tx + ':' + pet id + 'XCPETS:v2:token-roll').
   * Inert before the block: older burns replay exactly as before. */
  var ACTIVATE_TOKENS_BLOCK = 971525;  // Bitcoin tip 971,522 at 2026-10-15 01:11 CT + 3 (Jake approved)
  var TOKEN_DROP_10K = { stageUp: 2500, meal: 200 };
  /* FOUNDER GRANT (PROTOTYPE 2026-10-15, not live): per pre-cutoff 25,000 pet:c:roll burn, the burner's address gets FOUNDER_KIT_PER_ROLL (EXISTING
   * Legendary pieces, into the inventory, unequipped) + FOUNDER_CREDITS_PER_ROLL free gear rolls (spent with pet:fr:ID, any amount >= 1 sat) at
   * ACTIVATE_FOUNDER_BLOCK. Hard-coded by txid so replay is exact; nothing changes before the block.
   * Switch: gear-only = CREDITS 0 · rolls-only = KIT [] and CREDITS 72 or 36 · mix = both (default). */
  var ACTIVATE_FOUNDER_BLOCK = 971526;  // Bitcoin tip 971,523 at 2026-10-15 01:21 CT + 3 (Jake approved)
  var FOUNDER_KIT_PER_ROLL = ['v2-crown-gold', 'golden-sword', 'gold', 'goldcape', 'v2-gold-aviators']; // Royal gold crown, Golden sword, Gold armor, Golden cape, Gold aviators
  var FOUNDER_CREDITS_PER_ROLL = 36;
  var FOUNDER_ROLLS = [ // [block, txid, address] in chain order (6 x bc1qs88..., 1 x bc1pvnxv...)
    [971084, 'f0c82ec93a28357b6c3a2db6c51d4bc7d8f79a46c68e5a9cd5c7df986b854545', 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n'],
    [971087, 'd0c3016929f382efb94103e83df630b3b2a9c7daf827f1ab6511b3397fe821d5', 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n'],
    [971102, '6a1b691dd27a31a9df16c8a971d5a9bf20d642e956aaf051d7644d637abb20ac', 'bc1pvnxvtzx2u2wctpnl0m2n8hvz8hy59k5c0u4947qmeph8grsyg6fswcrnsm'],
    [971152, 'abccbb66eaf9b41088d9bc0793920836f9fba38d4dd3d90d5bda72a288e69cae', 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n'],
    [971153, 'c20620b8c46a5850415da75836ffbf5065e1f2f654d32825eea9e2ae0b0e20ec', 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n'],
    [971153, 'e29199376ebc12f3e142a4ee0a1e7b6c7c21fd7de580252fafb8c9e47f1e32c7', 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n'],
    [971187, '9b76d1fc9b64ffec5bb1e15300503b1e42b6ae34cf2511f772a2eff8c81b64ea', 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n']];
  /** grantFounders(w, b): once, the first time replay reaches block b >= ACTIVATE_FOUNDER_BLOCK (before that block's burns). Only rolls the frozen engine saw count. */
  function grantFounders(w, b) { if (w.founderGranted || b < ACTIVATE_FOUNDER_BLOCK) return; w.founderGranted = b;
    FOUNDER_ROLLS.forEach(function (f) { if (w.founderSeen && !w.founderSeen[f[1]]) return; var got = [];
      FOUNDER_KIT_PER_ROLL.forEach(function (id) { var it = BY_ID[id]; if (!it) return; var g = newItem(w, it, f[2], 'founder'); g.founderTx = f[1]; got.push(it.label); });
      w.freeRolls[f[2]] = (w.freeRolls[f[2]] || 0) + FOUNDER_CREDITS_PER_ROLL;
      w.log.push({ block: b, tx: f[1], kind: 'founder', msg: 'founder grant for community roll ' + f[1].slice(0, 10) + '…: ' + (got.length ? got.join(', ') : 'no gear') + ' + ' + FOUNDER_CREDITS_PER_ROLL + ' free rolls' }); }); }
  /** freeRolls(w, owner, pendingTags): founder free rolls the play page may offer = credits after replay minus this address's still-unconfirmed pet:fr burns.
   * on = false before ACTIVATE_FOUNDER_BLOCK (by chain tip), for non-founders and when nothing is left. */
  function freeRolls(w, owner, pendingTags) { if (w && w.tip != null && spinsOn(w.tip + 1)) return { on: false, left: 0, pending: 0, have: 0 }; /* saved spins: founder credits converted */ var have = (w.freeRolls && w.freeRolls[owner]) || 0, pend = (pendingTags || []).filter(function (t) { return /^pet:fr:\d+$/i.test(String(t)); }).length, left = Math.max(0, have - pend);
    return { on: w.tip != null && w.tip >= ACTIVATE_FOUNDER_BLOCK && left > 0, left: left, pending: pend }; }
  function freeRollPlan(petId) { return { tag: 'pet:fr:' + petId, amount: COSTS.froll, petId: petId, label: 'Free roll #' + petId }; }
  var ACTIVATE_FEEDM_BLOCK = 971515;  // Bitcoin tip 971,512 at 2026-10-15 00:14 CT + 3 (Jake approved)
  /* List feed (2026-10-19, scattered-feeding fix): pet:fl:ID.ID.ID… feeds the listed pets in ONE burn. IDs are base 32 (0-9 A-V, case-insensitive,
   * no leading zero), joined by '.', strictly ascending, at least 2, whole tag <= 34 bytes. Valued and validated exactly like pet:fm: pets in
   * ascending id order, each takes its own meal from the burn, a pet that can't be fed (or that the rest of the burn can't pay for) is skipped.
   * Inert before FEED_LIST_BLOCK: before it a pet:fl tag replays exactly as today (unknown pet: tag, community food only).
   * Activation block set at deploy (chain tip + 6). */
  /* WAGMI DAILY CHECK-IN (rework Oct 21 2026, owner: must NOT depend on feeding; NOT LIVE). A wallet says WAGMI once per chain day
   * (floor(block/144), the same day as feeding) with the 1-sat burn pet:wagmi (the owner-approved 1-sat check-in, tag renamed while still ungated).
   * Only pet:wagmi counts: feeding and other game burns do NOT. Before ACTIVATE_WAGMI_BLOCK the tag replays exactly as today (unknown pet: tag,
   * community food). Wallet-level record w.wagmi[addr][day] = 1; display + leaderboard only, no pet, item or fight changes. */
  /* WHEEL RANDOM (owner final rule Oct 22 2026 12:59 AM CT, design/wheel-random.md). From ACTIVATE_WHEEL_RANDOM_BLOCK every PAID gear roll is a Pepe Wheel spin.
   * Tags: new 'pet:spin', and the old 'pet:roll:ID' (its ID is ignored from the gate). Cost 345 XCPETS as before.
   * (1) PICK A PET: the burner's own pets that are alive (age/death refreshed at the burn's block), not released, not community, with >= 1 open slot.
   *     Weighted by tier: Common 1, Uncommon 2, Rare 4, Legendary 8 (WHEEL_W). Pets sorted by #ID; r = int(sha256(blockHash + txHash + 'XCPETS:v2:wheel-pet')[0..12], 16)
   *     mod (sum of weights); walk the list subtracting weights; the pet where r falls is picked.
   * (2) ROLL for that pet exactly like pet:roll:ID today (unchanged stream sha256(blockHash + txHash + 'XCPETS:v2:gear-roll'): a random open slot, its species,
   *     tier cap, ★ only for a Legendary, LORDKEK card drop rule), (3) and the piece goes straight onto that pet (same wear as today: replaces what was in that slot).
   * FALLBACK: no pet with an open slot -> the same weighted pick over the burner's living pets; slot = V2_SLOTS[int(gear-roll hash[16..24], 16) mod 6]; piece rolled for
   *     that pet's species/tier and put in the gear bag (unworn). No living pet at all -> rejected (the site never sends it).
   * Before the gate pet:roll:ID replays exactly as before and pet:spin is an unknown tag. pet:fr:ID (founder credits) and pet:of:ID (Mythic overflow) stay per-pet. null = off. */
  var ACTIVATE_WHEEL_RANDOM_BLOCK = 972589, /* deploy Oct 22 2026: tip 972583 + 6 */ WHEEL_W = [1, 2, 4, 8];
  /* ANY-SLOT ROLLS (owner approved Oct 22 2026 ~12:12 PM CT, branch any-slot-rolls). From ACTIVATE_ANY_SLOT_BLOCK every gear roll (paid pet:roll, Pepe Wheel
   * spin, roll token, founder free roll, overflow roll) picks its slot evenly from ALL 6 slots (V2_SLOTS[int(hash[16..24], 16) mod 6], same as community rolls),
   * whatever the pet has unlocked. A piece for a LOCKED slot goes into that pet's BAG (g.bag = pet id, w.bags[petId] = [gid]): it is bound to the pet, not usable
   * on other pets, kept out of w.itemList (stash / pickers / Equip Best) and lost with the pet (death / release). When the slot unlocks (liveAt), the oldest bagged
   * piece is worn if that slot is empty (never replaces worn gear) and every bagged piece of that slot becomes normal gear. Before the gate nothing changes. */
  var ACTIVATE_ANY_SLOT_BLOCK = 972646; /* DEPLOYED Oct 22 2026 ~1:10 PM CT: tip 972640 + 6 */
  /* MYTHIC SLOTS (owner approved Oct 22 2026 ~6:49 PM CT, branch mythic-slots). From ACTIVATE_MYTHIC_SLOTS_BLOCK: (a) Mythic pets (stage 5 or mythicCare)
   * have capacity 6 = all slots open (they can't be fed, so the feeding slots used to decay); (b) every pet's open slots never close again: capacity = max
   * reached since the gate. Bagged pieces free up through the normal unbag path in liveAt. Below the gate nothing changes (replay SAME). */
  var ACTIVATE_MYTHIC_SLOTS_BLOCK = 972680; /* DEPLOYED Oct 22 2026 ~7:15 PM CT: tip 972674 + 6 */
  function mythicSlotsOn(b) { return ACTIVATE_MYTHIC_SLOTS_BLOCK != null && b != null && b >= ACTIVATE_MYTHIC_SLOTS_BLOCK; }
  /* ALL SLOTS UNLOCKED (owner Oct 28 2026 1:01 AM CT: 'unlock all gear slots across all pets for all time, it is no longer gated'; branch gear-slots-unlocked).
   * From ACTIVATE_ALL_SLOTS_BLOCK every pet (existing and future, any tier / stage / age / days fed, community pets too) has all 6 slots open
   * (capacity 6; the Wizard's Staff slot opens with Grip as before). The age 2/5/10 days + 50%/80% fed rule no longer limits anything. Once, the first
   * time replay reaches the gate, every living pet with bagged (locked-slot) pieces is refreshed so they unbag through the normal path (oldest piece worn
   * when that slot is empty, never replacing worn gear; the rest back to the stash). Below the gate nothing changes (replay SAME). null = off. */
  var ACTIVATE_ALL_SLOTS_BLOCK = 973560; /* LIVE Oct 28 2026 (owner 'Live' 7:32 AM CT): tip 973554 at deploy (mempool.space; api.counterparty.io:4000 + api.unspendablelabs.com:4000 unreachable from box) + 6 */
  function allSlotsOn(b) { return ACTIVATE_ALL_SLOTS_BLOCK != null && b != null && b >= ACTIVATE_ALL_SLOTS_BLOCK; }
  /** allSlotsNow(w): the shown world is at or past the gate (every pet has all 6 slots); UI copy switches on this. */
  function allSlotsNow(w) { return !!(w && w.tip != null && allSlotsOn(w.tip)); }
  /** allSlotsText(): the one-line rule players see once the gate is reached. */
  function allSlotsText() { return 'Every pet has all 6 gear slots open' + (ACTIVATE_ALL_SLOTS_BLOCK != null ? ' (from block ' + ACTIVATE_ALL_SLOTS_BLOCK.toLocaleString('en-US') + ')' : '') + ', whatever its age, feeding, tier or stage.'; }
  function allSlotsSweep(w, b) { if (w.allSlotsSwept || !allSlotsOn(b)) return; w.allSlotsSwept = b; if (!w.bags) return;
    Object.keys(w.bags).map(Number).sort(function (x, y) { return x - y; }).forEach(function (pid) { var p = w.byId[pid]; if (!p || p.released || p.hatchBlock == null) return;
      w._noNote = true; try { liveAt(w, p, b); } finally { w._noNote = false; } }); }
  function anySlotOn(b) { return ACTIVATE_ANY_SLOT_BLOCK != null && b != null && b >= ACTIVATE_ANY_SLOT_BLOCK; }
  function rollSlotOf(p, hex, b) { var n = parseInt(hex.slice(16, 24), 16); return anySlotOn(b) ? V2_SLOTS[n % V2_SLOTS.length] : p.openSlots[n % p.openSlots.length]; }
  /* place a freshly rolled piece: wear it (old rule) when its slot is open, else (from the gate) put it in the pet's bag */
  function placeRolled(w, p, g, b) { if (stashOn(b)) { g.stashed = 1; return false; } /* GEAR STASH: from the gate a new piece waits in the stash (see ACTIVATE_GEAR_STASH_BLOCK) */ if (anySlotOn(b) && !slotOpen(p, g.slot)) { g.bag = p.id; (w.bags = w.bags || {})[p.id] = (w.bags[p.id] || []).concat(g.gid); if (w.itemList) w.itemList = w.itemList.filter(function (x) { return x !== g; }); return false; } return wear(w, p, g); }
  function unbag(w, p) { var L = w.bags && w.bags[p.id]; if (!L || !L.length || p.dead || p.released) return;
    var keep = []; L.forEach(function (gid) { var g = w.items[gid]; if (!g || g.bag !== p.id) return; if (!slotOpen(p, g.slot)) { keep.push(gid); return; }
      delete g.bag; if (!wornIn(w, p.id, g.slot)) wear(w, p, g); if (w.itemList && w.itemList.indexOf(g) < 0) w.itemList.push(g); });
    if (keep.length) w.bags[p.id] = keep; else delete w.bags[p.id]; }
  /** bagOf(w, petId) -> the pet's bagged (locked-slot) pieces, oldest first. */
  function bagOf(w, pid) { return ((w.bags && w.bags[pid]) || []).map(function (gid) { return w.items[gid]; }).filter(function (g) { return g && g.bag === pid; }); }
  /** slotUnlock(p, slot) -> { need, have, open, days, text }: what opens that slot (need = slots required; days = chain days if fed every day from now, null = never). */
  function slotUnlock(p, slot) { var need = V2_SLOTS.indexOf(slot) + 1, have = p.capacity || 0, open = slotOpen(p, slot), days = null, myth = !!(p.mythicCare || p.stage === 5);
    if (open && p.allSlots) return { need: need, have: have, open: true, days: null, all: true, text: 'Unlocked · every pet has all 6 slots' + (ACTIVATE_ALL_SLOTS_BLOCK != null ? ' from block ' + ACTIVATE_ALL_SLOTS_BLOCK.toLocaleString('en-US') : '') };
    if (myth && open) return { need: need, have: have, open: true, days: null, mythic: true, text: 'Unlocked · Mythic pets have all 6 slots' };
    if (!open && !myth) for (var d = 1; d <= 30; d++) { if (capacity((p.ageDays || 0) + d, (p.fedDays || 0) + d) >= need) { days = d; break; } }
    var text = open ? 'Unlocked' : 'Needs ' + need + ' gear slots (has ' + have + '). Slots come from age 2 / 5 / 10 days and feeding on 50% / 80% of days' + (myth ? ' · Mythic pets have all 6 slots' + (ACTIVATE_MYTHIC_SLOTS_BLOCK != null ? ' from block ' + ACTIVATE_MYTHIC_SLOTS_BLOCK : '') : '') + (days != null ? ' · about ' + days + ' day' + (days === 1 ? '' : 's') + ' if fed daily' : '');
    return { need: need, have: have, open: open, days: days, text: text }; }
  function wheelOn(b) { return ACTIVATE_WHEEL_RANDOM_BLOCK != null && b != null && b >= ACTIVATE_WHEEL_RANDOM_BLOCK; }
  function wheelPets(w, owner, b, refresh) { return (w.pets || []).filter(function (p) { if (p.owner !== owner || p.community || p.released || hdHidden(p, owner, b)) return false; if (refresh && b != null) liveAt(w, p, b); return !p.dead; }).sort(function (a, c) { return a.id - c.id; }); }
  function wheelWt(p) { return WHEEL_W[Math.max(0, Math.min(3, p.tier || 0))]; }
  function wheelPool(w, owner, b, refresh) { var L = wheelPets(w, owner, b, refresh), o = L.filter(function (p) { return (p.openSlots || []).length > 0; }); return o.length ? o : L; }
  function wheelTotal(pool) { return pool.reduce(function (s, p) { return s + wheelWt(p); }, 0); }
  function wheelPickT(pool, T, hex) { if (!T) return null; var r = parseInt(hex.slice(0, 12), 16) % T; for (var i = 0; i < pool.length; i++) { r -= wheelWt(pool[i]); if (r < 0) return pool[i]; } return pool[pool.length - 1]; }
  function wheelPick(pool, hex) { return wheelPickT(pool, wheelTotal(pool), hex); }
  var ACTIVATE_WAGMI_BLOCK = 972570; // set at deploy Oct 21 2026: chain tip 972,564 + 6
  function wagmiOn(b) { return b != null && b >= ACTIVATE_WAGMI_BLOCK; }
  /* WAGMI TOP-FIVE PRIZE (owner, Oct 22 2026): from ACTIVATE_WAGMI_PRIZE_BLOCK the first WAGMI_PRIZE_N distinct wallets to say WAGMI in a chain day
   * (floor(block/144); chain order = block, then tx position) each earn +1 saved Pepe Wheel spin. Only a wallet's first WAGMI of the day counts.
   * Record: w.wagmiFirst[day] = [addr, ...]. Below the gate nothing changes (replay SAME). */
  var ACTIVATE_WAGMI_PRIZE_BLOCK = 972681; // chain tip 972675 + 6 at deploy (Oct 22 2026)
  var WAGMI_PRIZE_N = 5;
  function wagmiPrizeOn(b) { return ACTIVATE_WAGMI_PRIZE_BLOCK != null && b != null && b >= ACTIVATE_WAGMI_PRIZE_BLOCK; }
  /* ONE-TX FEED (2026-10-27, owner: batch feeding must be ONE transaction). Counterparty destroy tags are capped at 34 bytes
   * (counterparty-core destroy.py MAX_TAG_LENGTH = 34, compose truncates), so an id list fits only ~2-7 scattered pets. These tags name no ids:
   *   pet:fa            feed EVERY pet the signer owns, ascending id order
   *   pet:fx:ID.ID…     same, except the listed pets (base 32 like pet:fl, strictly ascending, 1+ ids, whole tag <= 34 bytes)
   * Each eligible pet (owned, alive, not released, not fed this day, not fully fed, not away on a quest) takes its own meal from the burn in id
   * order; a pet the rest of the burn can't pay for is skipped. No pet limit: one burn can feed every pet of the wallet.
   * Inert before FEED_ALL_BLOCK: before it pet:fa / pet:fx replay exactly as today (unknown pet: tag, community food only). */
  var FEED_ALL_BLOCK = 973398;     // chain tip 973392 (mempool.space, 2026-10-27 7:25 AM CT) + 6; RE-SET to tip + 6 at deploy
  /* FEED ALL LIVE CHECK (owner Oct 27 2026 10:13 PM CT, 'no, i make the sacrifice'): the feeda handler (pet:fa / pet:fx / pet:fy) read z.dead
   * without refreshing it, so a dead pet that had not been touched since it died (e.g. never fed) still looked alive and ate a meal
   * (pet:fa abe068af at 973,486 fed 86 dead never-fed pets). From ACTIVATE_FEEDALL_LIVECHECK_BLOCK feeda calls liveAt(w, z, b) first, like
   * every other feed (pet()), so dead pets are skipped. Below the gate feeda replays exactly as before (no retroactive change, the 973,486 burn stays).
   * Owner 10:27 PM CT: dead pets can never be fed, by any feed. With this gate every feed path rejects dead and released pets: pet:feed and
   * pet:fl / pet:fm already did (pet() refreshes death; unchanged), pet:fa / fx / fy now do. Discard is browser-only (hidden in this browser,
   * no burn), so the engine has no discard state to check; the planner keeps discarded pets out (pet:sk). */
  var ACTIVATE_FEEDALL_LIVECHECK_BLOCK = 973496; // tip 973490 (mempool.space, 2026-10-27 10:34 PM CT) + 6
  function feedAllLiveOn(b) { return ACTIVATE_FEEDALL_LIVECHECK_BLOCK != null && b != null && b >= ACTIVATE_FEEDALL_LIVECHECK_BLOCK; }
  /* FEED RUNS (owner Oct 28 2026 8:28 PM CT: "Feed all / Feed selected = ONE burn for the total, not one small burn per pet").
   * pet:fr:AA:RUNS feeds many of the signer's pets from ONE burn without listing pet numbers. AA = 2 base-32 chars = anchor block A mod 1024
   * (A = the newest block <= the burn's block with that remainder; the UI writes the chain tip it planned on). The pets are counted in the
   * signer's EATER LIST at A: refList(w, signer, A, b) = pets the signer owned at A (P.lastGot + w.leftBy), hatched by A, not released by A,
   * alive at A (deathBlock > A) and not Mythic (care >= stage-5 line or ascended; a pet fed after A still counts, it may have reached Mythic
   * since), sorted by pet number. RUNS = run lengths over that list in base-32 varints (0-F end a number, G-V = 16 + next hex digit), alternating
   * skip, take, skip, take… (the first skip counts from the start of the list). Each taken pet is then fed exactly like pet:fl (ascending,
   * own meal each, owner only, alive, not fed this day, not fully fed, burn must still cover it) and, new: a Mythic or a pet away on a quest
   * never eats. Before ACTIVATE_FEED_RUNS_BLOCK the tag is an unknown pet: tag (community food), exactly as before. */
  var ACTIVATE_FEED_RUNS_BLOCK = 973639; // tip 973633 (api.counterparty.io:4000 + api.unspendablelabs.com:4000 counterparty_height, 2026-10-28 9:46 PM CT) + 6, set at deploy
  function feedRunsOn(b) { return ACTIVATE_FEED_RUNS_BLOCK != null && b != null && b >= ACTIVATE_FEED_RUNS_BLOCK; }
  var FR_ANCHOR_MOD = 1024, FR_PREFIX = 'pet:fr:';
  /* DAILY CHORES (PLAN item 8, owner Nov 1 2026 [pt2570u] "8 and 9 sound good too"; PREVIEW, not live): pet:dc:F or pet:dc:F:AA:RUNS = the day's
   * chores in ONE burn. F = one flag character: 1 = WAGMI check-in, 2 = use all saved spins, 3 = both, 0 = neither (then the feed part is required).
   * AA:RUNS = an optional feed-runs part, read exactly like pet:fr:AA:RUNS (same anchor, same eater list, same meals). Order inside the burn:
   * (1) WAGMI check-in (same once-per-chain-day rule and top-five spin as pet:wagmi), (2) the feed runs (meals paid from the burn, streak and lucky
   * spins as usual), (3) use all saved spins (including any spins earned by steps 1 and 2). A part that cannot happen is skipped and logged; the
   * other parts still happen. The burn is rejected only when no part did anything. The burn must be at least 1 dander; the WAGMI and spin parts add
   * nothing to the amount (the meals are the whole cost). Before ACTIVATE_DAILY_CHORES_BLOCK the tag is an unknown pet: tag (community food),
   * exactly as before. Gate: null placeholder, set to tip + 6 at deploy. */
  var ACTIVATE_DAILY_CHORES_BLOCK = 974163 /* go-live Nov 1 2026 [pt2580u]: tip 974157 (api.counterparty.io:4000) + 6 */, DC_PREFIX = 'pet:dc:', DC_WAGMI = 1, DC_SPINS = 2;
  function choresOn(b) { return ACTIVATE_DAILY_CHORES_BLOCK != null && b != null && b >= ACTIVATE_DAILY_CHORES_BLOCK && feedRunsOn(b) && wagmiOn(b) && useAllOn(b); }
  /* TAG RETIREMENT (chores-audit-1101 items 1-8, owner Nov 1 2026 [pt2580u]): ONE shared gate for every retired tag. From
   * ACTIVATE_RETIRE_TAGS_BLOCK these burns are invalid (unknown pet: tag = community food, like any other closed tag):
   *   1 pet:rel (release)  2 pet:roll:ID (old gear roll; use pet:spin)  3 pet:fa / fx / fy / sk / su (old feed-all + skip lists)  4 pet:fl (list feed)
   *   5 pet:sd / tt / join (arena modes)  6 pet:ad / rug / unad (Rug Me; open ads close at the gate)  7 pet:aura (alias of pet:look)  8 pet:sign
   *   (unclaimed "Join us" sign claims lapse). Burns BELOW the gate replay exactly as before (released pets stay released, rolled gear stays,
   * auras on stay on, claimed signs stay, babies keep everything). Kept: pet:feed:ID, pet:fm, pet:fr, hatch tags, wagmi, spin/usespin, breed/accept/
   * fight, raid, quest, deed/unsell, look, pet:c:roll, cemetery tags. Gate = the daily chores gate (same deploy), set to tip + 6 at deploy. */
  var ACTIVATE_RETIRE_TAGS_BLOCK = 974163; /* = ACTIVATE_DAILY_CHORES_BLOCK; go-live Nov 1 2026 [pt2580u]: tip 974157 (api.counterparty.io:4000) + 6 */
  var RETIRED_ACTIONS = { release: 'pet:rel', roll: 'pet:roll:ID', feeda: 'pet:fa / fx / fy', skip: 'pet:sk / su', feedl: 'pet:fl', sd: 'pet:sd', tt: 'pet:tt', join: 'pet:join', ad: 'pet:ad', rug: 'pet:rug', unad: 'pet:unad', aura: 'pet:aura', wsign: 'pet:sign' };
  function retireOn(b) { return ACTIVATE_RETIRE_TAGS_BLOCK != null && b != null && b >= ACTIVATE_RETIRE_TAGS_BLOCK; }
  function retiredAt(t, b) { return !!(t && RETIRED_ACTIONS.hasOwnProperty(t.action) && retireOn(b)); }
  function frDecode(s) { var out = [], v = 0, open = false; for (var i = 0; i < s.length; i++) { var d = parseInt(s[i], 32); if (!(d >= 0)) return null; v = v * 16 + (d & 15); open = true; if (d < 16) { out.push(v); v = 0; open = false; } } return open ? null : out; }
  function frVar(n) { var d = [n % 16]; n = Math.floor(n / 16); while (n > 0) { d.unshift(16 + n % 16); n = Math.floor(n / 16); } return d.map(function (x) { return x.toString(32).toUpperCase(); }).join(''); }
  function frAnchor(b, code) { return b - (((b - code) % FR_ANCHOR_MOD) + FR_ANCHOR_MOD) % FR_ANCHOR_MOD; }
  /** frMythic(w, p, b): the pet is a Mythic (never eats). Pure: no refresh. */
  function frMythic(w, p, b) { return !!p.ascended || p.care >= petTh5(w, p, b); }
  /** petTh5(w, p, b): petThresholds(w, p, b)[5] without building the discounted copy (full-rebuild speed; same value). */
  function petTh5(w, p, b) { var th = p && p.community && b != null && b >= ACTIVATE_COMMUNITY_100X_BLOCK ? COMMUNITY_THRESHOLDS : thresholdsFor(p.species, b); if (!p || p.community || !mythicDiscountOn(b) || !w || !w.mythicOwners) return th[5];
    var q = w.mythicOwners[p.owner]; if (q == null || q > b || th[5] <= MYTHIC_DISCOUNT_CARE) return th[5]; return MYTHIC_DISCOUNT_CARE; }
  /** frDeadAt(w, p, b, A): the pet was dead at block A (same death clock as liveAt; pure). */
  function frDeadAt(w, p, b, A) { if (frMythic(w, p, b)) return false; return frClockDead(p, A); }
  function frClockDead(p, A) { var last = p.lastFed != null ? p.lastFed : p.hatchBlock; if (p.clockFrom != null) last = Math.max(last, p.clockFrom); return (day(last) + NEGLECT_DAYS + 1) * BLOCKS_PER_DAY <= clock(A); }
  function frOwnedAt(w, p, src, A) { var moved = p.lastGot != null && p.lastGot > A; return p.owner === src ? !moved : moved && !!w.leftBy && w.leftBy[p.id] === src; }
  /** refList(w, src, A, b): the signer's eater list at anchor A (see above). Same function for the planner (A = tip) and the rules (A from the tag). */
  function refList(w, src, A, b) { var P = w.pets, out = [], p, m; /* one pass, frMythic once per pet (same list as the filter it replaced) */
    for (var i = 0; i < P.length; i++) { p = P[i];
      if (p.community || p.hatchBlock == null || !(p.hatchBlock <= A) || !frOwnedAt(w, p, src, A) || (p.released && !(typeof p.released === 'number' && p.released > A))) continue;
      m = frMythic(w, p, b); if (!m && frClockDead(p, A)) continue; if (m && !(p.lastFed != null && p.lastFed > A)) continue; if (hdHiddenAt(p, src, A, b)) continue; out.push(p); }
    return out.sort(function (x, y) { return x.id - y.id; }); }
  /* PANTRY: prepaid meals (owner Jake Nov 22 2026: "prepay is cool"; picked "Only pets the player picks"). Inert while ACTIVATE_PANTRY_BLOCK is null:
   * below the gate every tag here is an unknown pet: tag (community food), exactly as before.
   *   pet:pantry        the whole burn goes into the signer's pantry (a balance in XCPETS; it can't be taken back out).
   *   pet:pp:AA:RUNS    same, and add pets to the pantry list (runs over the signer's eater list at anchor AA, the same encoding as pet:fr).
   *   pet:px:AA:RUNS    same, and take those pets off the list.   pet:px   same, and empty the list.
   * At the first block of every game day (dayStart: the first block whose clock reaches the day; pause blocks don't count) the pantry feeds each
   * listed pet that is still the signer's, alive, not discarded, not a zombie, not a Mythic, not away on a quest and not fed that day.
   * Hungriest first (oldest last meal, then pet number), at that block's meal price (halvings and sales included), while the balance covers
   * the meal; a pet the balance can't pay for waits. This runs before any burn of that block. No lucky drops (there is no burn to seed them).
   * Feeds count for the 7-day feeding streak like any feed. Records: w.pantry[addr] = { bal, paid, spent, meals, ids, last }, w.pantryLog. */
  var ACTIVATE_PANTRY_BLOCK = 977265, /* opens about 7 PM Central Mon Nov 23 2026 (Jake ok Nov 23) */  PANTRY_FILL = 'pet:pantry', PANTRY_PREFIX = 'pet:pp:', PANTRY_DEL_PREFIX = 'pet:px:', PANTRY_CLEAR = 'pet:px', PANTRY_DUST = 1e-8;
  function pantryOn(b) { return ACTIVATE_PANTRY_BLOCK != null && b != null && b >= ACTIVATE_PANTRY_BLOCK && feedRunsOn(b); }
  /** dayStart(d): the first block of game day d (clock(b) >= d * 144). */
  function dayStart(d) { return spanAt(0, d * BLOCKS_PER_DAY); }
  function runIds(list, runs) { var o = [], pos = 0; for (var q = 0; q < runs.length; q++) { if (q % 2 === 0) { pos += runs[q]; continue; } for (var j = 0; j < runs[q] && pos < list.length; j++) o.push(list[pos++].id); } return o; }
  function pantryRec(w, a) { w.pantry = w.pantry || {}; return w.pantry[a] || (w.pantry[a] = { bal: 0, paid: 0, spent: 0, meals: 0, ids: [], last: null }); }
  /** pantryEats(w, p, a, b): this listed pet would eat from a's pantry at block b (pure apart from liveAt). */
  function pantryEats(w, z, a, b) { if (!z || z.community || z.released || z.owner !== a) return false; liveAt(w, z, b);
    return !(z.dead || hdHidden(z, a, b) || isZ(z) || z.ascended || z.mythicCare || z.stage === 5 || (questOn(b) && questAway(z, b))); }
  /** pantrySweep(w, b): feed every pantry list for each game day that started since the last sweep, up to block b. */
  function pantrySweep(w, b) { if (!w.pantry || w.pantryDay == null || !pantryOn(b)) return; var D = day(b);
    for (var d = w.pantryDay + 1; d <= D; d++) { var fb = dayStart(d); if (fb > b) break; pantryFeedDay(w, d, fb); w.pantryDay = d; } }
  function pantryFeedDay(w, d, fb) { if (fireOn(fb)) fireExtend(w, fb - 1);
    Object.keys(w.pantry).sort().forEach(function (a) { var P = w.pantry[a]; if (!P.ids.length || !(P.bal > 0)) return; var ps = [], fed = [], cost = 0, short = 0;
      P.ids.forEach(function (id) { var z = w.byId[id]; if (!pantryEats(w, z, a, fb) || z.feedDays[d]) return; var m = mealFor(z.care, z.species, fb, petThresholds(w, z, fb));
        if (m > 0) ps.push({ z: z, m: m, last: z.lastFed != null ? z.lastFed : z.hatchBlock }); });
      ps.sort(function (x, y) { return x.last - y.last || x.z.id - y.z.id; });
      ps.forEach(function (q) { var z = q.z, c = mealCost(w, z, q.m, fb); if (P.bal + 1e-9 < c) { short++; return; }
        P.bal = r8(P.bal - c); cost += c; var hf0 = hatchMealFree(w, z, fb); z.care += q.m; noteOwnCare(w, z, q.m); if (!hf0) z.feedDays[d] = 1; z.lastFed = fb; liveAt(w, z, fb); streakFeed(w, a, z, fb, null); fed.push(z.id); });
      if (!fed.length && !short) return;
      P.spent = r8(P.spent + cost); P.meals += fed.length; P.last = { day: d, block: fb, fed: fed.length, cost: r8(cost), short: short };
      (w.pantryLog || (w.pantryLog = [])).push({ block: fb, day: d, owner: a, petIds: fed, cost: r8(cost), short: short, bal: P.bal }); }); }
  /* ON-CHAIN DISCARD (review). pet:hd hides pets the signer still owns. pet:hu adds them back.
   * One 34-byte destroy. A class/filter or a contiguous frVar run can name thousands. If a selection
   * does not fit one tag, hdPlan returns the smallest set of exact burns and says so. It never drops
   * pets to make a shorter tag. Below ACTIVATE_ONCHAIN_DISCARD_BLOCK the tags are community food.
   * The flag is this owner's. noteGot clears it when the pet is transferred or sold. Dead pets cannot
   * be discarded. A listed pet is skipped, not discarded. Tokenized pets may be discarded. Discarded
   * pets stay on the world (history and add-back) and leave refList, feeds, cemetery place lists, and
   * the Pepe Wheel. They cannot breed. A discard burn skips a pet that is no longer eligible instead
   * of rejecting the other pets in the same burn. Cost is 1 dander for the burn, not per pet. */
  var ACTIVATE_ONCHAIN_DISCARD_BLOCK = 975490; /* chain tip 975484 (node.xcpets.fun /v2, 2026-11-11, read just before go-live) + 6. */
  var HD_COST = 0.00000001, HD_BODY = 24, HD_MODE_BODY = 22;
  function hdOn(b) { return ACTIVATE_ONCHAIN_DISCARD_BLOCK != null && b != null && Number(b) >= ACTIVATE_ONCHAIN_DISCARD_BLOCK; }
  /* New life (Nov 24 2026, root-cause cleanup): a pet that rises from the grave (zombie raise, seance) or is Resurrected starts its new
   * life clean. The on-chain discard flag (hd) and the feed-skip flag (skipBy) set in its old life are dropped. Before this block a
   * pet raised or resurrected by the same owner kept them: a Resurrected pet stayed 'discarded' (no feeding, breeding, Pantry or
   * wheel) and Feed all kept skipping it. Nothing changes before the block. */
  var ACTIVATE_NEW_LIFE_BLOCK = 977500;
  function newLifeOn(b) { return ACTIVATE_NEW_LIFE_BLOCK != null && b >= ACTIVATE_NEW_LIFE_BLOCK; }
  function newLife(p, b) { if (!p || !newLifeOn(b)) return; if (p.hd) hdSet(p, null, b); if (p.skipBy) p.skipBy = null; }
  function hdHidden(p, src, b) { return !!(hdOn(b) && p && p.hd && p.hd === src); }
  /* ANCHORED DISCARDS (Nov 25 2026, G Money: 4 pet:fr burns, 5,267.64 XCPETS, all rejected 'feed runs: no pets at those places' at 977,469).
   * A runs tag (pet:fr, pet:dc, pet:pp/px, pet:zr/ar/sr/rr) names PLACES in the signer's list at its anchor block A. Every other part of that
   * list is read as it was at A (owner via lastGot/leftBy, hatched, released, alive), but the on-chain discard flag was read as it is NOW. So a
   * pet:hd (or pet:hu) confirmed after A, often in the same block, moved every later place: 10,900 pets left G Money's list between planning
   * and confirming and the feeds pointed past its end (or, with smaller discards, at other pets). From ACTIVATE_HD_ANCHOR_BLOCK each change of
   * p.hd keeps a short history p.hdH = [[block, value before]] (only the last FR_ANCHOR_MOD blocks matter), and the list reads the flag as it
   * was at A. A discard still stops a pet eating: the meal checks (hdHidden) are unchanged, so a discarded pet named by a run is skipped, not fed.
   * The planner (A = tip) sees no change. Below the block nothing changes and no history is written. */
  var ACTIVATE_HD_ANCHOR_BLOCK = 977550;
  function hdAnchorOn(b) { return ACTIVATE_HD_ANCHOR_BLOCK != null && b != null && b >= ACTIVATE_HD_ANCHOR_BLOCK; }
  /* DEAD PETS LEAVE THE PICK LISTS (Nov 25 2026, G Money: "missing like 60 pets"). The discard list (hdPlaceList: pet:hd / pet:hu) and the
   * saved-spin list (spinList: pet:ut / pet:rw) name PLACES in the signer's living pets at the anchor block A. Both skipped a dead pet only
   * by the hunger clock (frDeadAt), and frDeadAt never calls a Mythic dead. So a Mythic that died another way (G Money's Sabo #1765, a
   * grave since 975,488) still held a place, while the page, which never loads graves to plan a discard, had no such place: every pet after
   * it moved down one. 12 discard burns at 977,453-977,472 each took the pet just before every run and left the last one: 68 pets G Money
   * kept (46 Mythics) were discarded and 68 hatchlings were not. From ACTIVATE_DEAD_PLACES_BLOCK a Mythic (frMythic) that is dead (p.dead)
   * and was already dead at A (deathBlock unknown or <= A) has no place in these two lists, as on the page. Other pets keep the hunger
   * clock at A (a pet that starved after A keeps its place, as before; its deathBlock is often not written). 3 wallets hold such a pet today
   * (G Money #1765, Evan #14196, bc1qdvlg #19801). Feed and cemetery runs (refList) already skip it. Before the block nothing changes. */
  var ACTIVATE_DEAD_PLACES_BLOCK = 977579;
  function deadPlacesOn(b) { return ACTIVATE_DEAD_PLACES_BLOCK != null && b != null && b >= ACTIVATE_DEAD_PLACES_BLOCK; }
  /* SPIN LIST READS DISCARDS AT ITS ANCHOR TOO (Nov 25 2026, root-cause pass; found by tools/picked-named-test.js). ACTIVATE_HD_ANCHOR_BLOCK
   * made the feed / pantry / cemetery list (refList) read the discard flag as it was at the anchor block, so a discard confirming first can
   * not move a feed's places. The saved-spin list (spinList: pet:ut / pet:rw) kept reading the flag as it is NOW, so a pet:hd landing just
   * before a pet:ut in the same few blocks moved the spins onto other pets: the same bug in the third copy of the list. From this block it
   * reads hdHiddenAt like refList. Before the block nothing changes. */
  var ACTIVATE_SPIN_HD_ANCHOR_BLOCK = 977672;
  function spinHdAnchorOn(b) { return ACTIVATE_SPIN_HD_ANCHOR_BLOCK != null && b != null && b >= ACTIVATE_SPIN_HD_ANCHOR_BLOCK; }
  function deadPlaceGone(w, p, A, b) { return deadPlacesOn(b) && !!p.dead && !(p.deathBlock != null && p.deathBlock > A) && frMythic(w, p, b); }
  function hdSet(p, v, b) { if (!p) return; var was = p.hd || null; v = v || null; if (was === v) return;
    if (hdAnchorOn(b)) { var H = (p.hdH || []).filter(function (e) { return e[0] >= b - FR_ANCHOR_MOD; }); H.push([b, was]); p.hdH = H.length > 8 ? H.slice(-8) : H; }
    if (v) p.hd = v; else delete p.hd; }
  function hdHiddenAt(p, src, A, b) { if (!hdAnchorOn(b) || !p || !p.hdH) return hdHidden(p, src, b);
    for (var i = 0; i < p.hdH.length; i++) if (p.hdH[i][0] > A) return !!(hdOn(A) && p.hdH[i][1] && p.hdH[i][1] === src); /* the first change after A holds the value at A */
    return hdHidden(p, src, b); }
  function hdPlaceList(w, src, A, b) { var P = w.pets || [], out = [], p;
    for (var i = 0; i < P.length; i++) { p = P[i]; if (p.community || p.hatchBlock == null || !(p.hatchBlock <= A) || !frOwnedAt(w, p, src, A) || (p.released && !(typeof p.released === 'number' && p.released > A)) || frDeadAt(w, p, b, A) || deadPlaceGone(w, p, A, b) || isZ(p)) continue; out.push(p); }
    return out.sort(function (x, y) { return x.id - y.id; }); }
  function hdCode(p, code) { code = String(code || '').toLowerCase(); if (code === 'all') return true; if (code === 'c') return (p.tier | 0) === 0; if (code === 'u') return (p.tier | 0) === 1; if (code === 'r') return (p.tier | 0) === 2; if (code === 'l') return (p.tier | 0) === 3; if (code === 'nf') return p.lastFed == null; if (/^s[0-5]$/.test(code)) return (p.stage | 0) === +code.slice(1); return false; }
  function hdEligible(w, p, src, b) { if (!p || p.community || p.released || p.owner !== src || p.dead || isZ(p)) return false; if (saleListing(w, p.id, b)) return false; return true; }
  function hdIdsOf(w, src, t, b) { if (!t || (t.action !== 'hd' && t.action !== 'hu')) return []; var place = hdPlaceList(w, src, t.a != null ? frAnchor(b, t.a) : b, b);
    if (t.filter) return place.filter(function (p) { return hdCode(p, t.filter); }).map(function (p) { return p.id; });
    var taken = runIds(place, t.runs || []); if (t.mode === 1) { var keep = {}; taken.forEach(function (id) { keep[id] = 1; }); return place.filter(function (p) { return !keep[p.id]; }).map(function (p) { return p.id; }); } return taken; }
  /** hdPlan(w, owner, ids, b, o): exact pet:hd or pet:hu burns for ids. o.restore = add back. Never approximates. */
  function hdPlan(w, owner, ids, b, o) { o = o || {}; var restore = !!o.restore, A = w && w.tip; if (A == null || !owner) return { ok: false, exact: false, one: false, plans: [], left: [], why: 'no wallet' };
    if (!hdOn(b)) return { ok: false, exact: false, one: false, plans: [], left: [], why: 'on-chain discard opens at block ' + ACTIVATE_ONCHAIN_DISCARD_BLOCK }; b = b != null ? b : A + 1;
    var place = hdPlaceList(w, owner, A, b), at = {}; place.forEach(function (p) { at[p.id] = p; }); var want = [], left = [], seen = {};
    (ids || []).forEach(function (id) { id = +id; if (seen[id]) return; seen[id] = 1; var p = w.byId && w.byId[id];
      if (!p || p.dead || (p.zombie && !p.zombie.end) || !at[id]) { left.push({ id: id, why: !p ? 'no such pet' : p.dead || (p.zombie && !p.zombie.end) ? 'dead pets cannot be discarded' : p.owner !== owner ? 'not your pet' : 'not in your living list' }); return; }
      if (!restore && saleListing(w, p.id, b)) { left.push({ id: id, why: 'listed for sale' }); return; }
      if (restore ? p.hd !== owner : p.hd === owner) { left.push({ id: id, why: restore ? 'not discarded on chain' : 'already discarded on chain' }); return; }
      want.push(p); });
    if (!want.length) return { ok: false, exact: false, one: false, plans: [], left: left, why: left.length ? 'Nothing in that selection can be ' + (restore ? 'added back' : 'discarded') + ' (' + left[0].why + ').' : 'nothing to ' + (restore ? 'add back' : 'discard') };
    var prefix = restore ? 'pet:hu:' : 'pet:hd:', pool = place.filter(function (p) { return (restore ? p.hd === owner : p.hd !== owner) && (restore || !saleListing(w, p.id, b)); });
    var wantSet = {}; want.forEach(function (p) { wantSet[p.id] = 1; });
    function same(arr) { if (arr.length !== want.length) return false; for (var i = 0; i < arr.length; i++) if (!wantSet[arr[i].id]) return false; return true; }
    function finish(plans, one) { var why = ''; if (!one) why = 'This selection does not fit in one 34-byte burn. These ' + plans.length + ' burns are exact: together they name every pet that can move, and they do not add any other pet.';
      if (left.length) why = (why ? why + ' ' : '') + left.length + ' pet' + (left.length === 1 ? ' was' : 's were') + ' left out (' + left.slice(0, 4).map(function (x) { return '#' + x.id + ' ' + x.why; }).join('; ') + (left.length > 4 ? '; +' + (left.length - 4) + ' more' : '') + '). The burns do not include them.';
      return { ok: true, exact: !left.length, one: !!one, plans: plans, left: left, why: why }; }
    var codes = ['all', 'c', 'u', 'r', 'l', 'nf', 's0', 's1', 's2', 's3', 's4', 's5'], ci, matched;
    for (ci = 0; ci < codes.length; ci++) { matched = pool.filter(function (p) { return hdCode(p, codes[ci]); }); if (same(matched)) return finish([{ tag: prefix + codes[ci].toUpperCase(), amount: HD_COST, petIds: want.map(function (p) { return p.id; }), label: (restore ? 'Add back ' : 'Discard ') + want.length + ' pets (one burn, 1 dander)' }], true); }
    var codeN = A % FR_ANCHOR_MOD, aa = (codeN < 32 ? '0' : '') + codeN.toString(32).toUpperCase();
    var keep = pool.filter(function (p) { return !wantSet[p.id]; });
    if (keep.length) { var inv = runBodies(place, keep.map(function (p) { return p.id; }), HD_MODE_BODY);
      if (inv && inv.length === 1 && (prefix + '1:' + aa + ':' + inv[0].body).length <= MAX_TAG_BYTES) return finish([{ tag: prefix + '1:' + aa + ':' + inv[0].body, amount: HD_COST, petIds: want.map(function (p) { return p.id; }), invert: true, label: (restore ? 'Add back all except ' : 'Discard all except ') + keep.length + ' pets (one burn, 1 dander)' }], true); }
    var bodies = runBodies(place, want.map(function (p) { return p.id; }), HD_BODY);
    if (!bodies || !bodies.length) return { ok: false, exact: false, one: false, plans: [], left: left, why: 'Those pets cannot be named exactly with a 34-byte discard tag.' };
    var plans = bodies.map(function (bd, i) { return { tag: prefix + aa + ':' + bd.body, amount: HD_COST, petIds: bd.ids.slice(), label: (restore ? 'Add back ' : 'Discard ') + bd.ids.length + ' pets' + (bodies.length > 1 ? ' (exact burn ' + (i + 1) + ' of ' + bodies.length + ', 1 dander)' : ' (one burn, 1 dander)') }; });
    return finish(plans, plans.length === 1); }
  /* ===== THE MEAT GRINDER (owner Nov 23 2026: "Yes, build it as shown"; mockup https://claude.ai/artifact/CmmTeortn8jEjJXzj92ok1).
   * pet:grind (or pet:grind:N, N = 1-2000) grinds the signer's ON-CHAIN DISCARDED pets (pet:hd), lowest pet number first, up to GRIND_MAX
   * (or N) in one burn of GRIND_COST (69 XCPETS, an egg's price; halving and Fire Sale apply like a hatch). Ground pets are gone for good
   * (cemUse: released at this block, usedUp 'grind', worn gear comes off). Never ground (skipped, never used to reject the rest):
   * Gods (risen zombies) and Mythics, Bitcoin Wizards, tokenized pets, one of a kinds / editions, pets in the shop, on a quest, in Cold
   * Storage, in an open fight or held for a seance, zombies, dead, community pets.
   * MEAT per pet: Common 1, Uncommon 2, Rare 5, Legendary 20 (GRIND_MEAT). Each wallet keeps one meat meter (w.grind[addr].meat, never spent).
   * Every GRIND_SPIN_EVERY (250) meat the meter passes = +1 saved Pepe Wheel spin. Every GRIND_EGG_EVERY (1,000) = one SAUSAGE EGG, hatched in
   * this burn: never Common (GRIND_SAUSAGE_10K: Uncommon 60%, Rare 32%, Legendary 8%). GOLDEN SAUSAGE: each grind rolls once for a sure
   * Legendary egg; chance = pets ground / 20,000 (1% per 200 pets), at most 10%. Egg seeds: '<tx>:88000+i' (Sausage), '<tx>:88999' (Golden).
   * Below ACTIVATE_GRIND_BLOCK (and while null) pet:grind is an unknown tag (community food), exactly as before. */
  var ACTIVATE_GRIND_BLOCK = 977220; /* opens at block 977,220 (Mon Nov 23 2026, about midday Central) */
  var GRIND_COST = 69, GRIND_MAX = 2000, GRIND_MEAT = [1, 2, 5, 20], GRIND_SPIN_EVERY = 250, GRIND_EGG_EVERY = 1000, GRIND_SAUSAGE_10K = [0, 6000, 3200, 800],
    GRIND_GOLD_PER_PET = 50 /* per million: 1% per 200 pets */, GRIND_GOLD_MAX = 100000 /* per million: 10% */;
  function grindOn(b) { return ACTIVATE_GRIND_BLOCK != null && b != null && Number(b) >= ACTIVATE_GRIND_BLOCK; }
  /* ===== MEAT GRINDER 2 (Jake Nov 25 2026: "Sausage egg should be a little better and golden sausage should be better" and "Players may want
   * to save rares and legendary to raise zombies so we need a choice there too"). From ACTIVATE_GRIND2_BLOCK:
   *  - SAUSAGE EGG odds GRIND2_SAUSAGE_10K: Uncommon 50%, Rare 38%, Legendary 12% (was 60 / 32 / 8). Still never Common.
   *    Every Sausage Egg also has a 1-in-GRIND2_SPECIAL_IN (77) shot at THE SPECIAL EGG, ten times a normal egg's 1-in-777 slot.
   *  - GOLDEN SAUSAGE chance GRIND2_GOLD_PER_PET 100 per million per pet (1% per 100 pets), up to GRIND2_GOLD_MAX 20% (was 1% per 200, up to 10%).
   *    Jake: "no one will care about getting 1 legendary egg". The Golden Sausage now always hatches THE SPECIAL EGG: the pet in the 1-in-777
   *    slot at that block (Homer Pepe while Homer holds the slot, then the White Rabbit, then Groyper: the same chain as baseHatchArt), at Legendary.
   *  - KEEP: pet:grind:N:T (N 1-2000, T = C, U or R) grinds only pets up to that rarity: C = Commons only, U = Commons and Uncommons (keeps every
   *    Rare and Legendary), R = everything but Legendaries. Skipped pets stay in the discard pile. pet:grind and pet:grind:N grind every rarity, as before.
   * Below the gate (and while null) everything is exactly as before, and pet:grind:N:T is an unknown tag (community food), as it always was. */
  var ACTIVATE_GRIND2_BLOCK = 977456; /* about 8:40 PM Central Tue Nov 24 2026 (tip ~977,446 at Nov 25 01:08 UTC + 10; Jake: "why a whole day", "lets just go for it") */
  var GRIND2_SAUSAGE_10K = [0, 5000, 3800, 1200], GRIND2_GOLD_PER_PET = 100, GRIND2_GOLD_MAX = 200000, GRIND2_SPECIAL_IN = 77, GRIND_KEEP = { C: 0, U: 1, R: 2 };
  function grind2On(b) { return ACTIVATE_GRIND2_BLOCK != null && b != null && Number(b) >= ACTIVATE_GRIND2_BLOCK; }
  /** specialEggArt(bh, id, b): THE SPECIAL EGG, the pet the 1-in-777 slot gives at block b (same order as baseHatchArt). */
  function specialEggArt(bh, id, b) { if (b >= GP_POOL_FROM) return gpArt(bh, id, b); if (b >= WR_POOL_FROM) return wrArt(bh, id, b); if (b >= HP_POOL_FROM) return hpArt(bh, id, b);
    if (b >= FT_POOL_FROM) return ftArt(bh, id, b); if (b >= KEK_POOL_FROM) return kekArt(bh, id, b); return wizardArt(bh, id, b); }
  function sausageSpecialArt(bh, id, b) { var art = grinderSpecialArt(bh, id, b); return art.tierIndex < 1 ? setArtTier(art, 1) : art; } /* a Sausage Egg is never Common */
  /* ===== ASPIE (Jake Nov 25 2026: "instead of a homer from the grinder we make a pet specific to the grinder as the reward. It should be aspie" and
   * "we make her a pet in the game like all the other pets but you have to grind to get her"). From ACTIVATE_ASPIE_BLOCK the Meat Grinder's prizes
   * (the Golden Sausage, always Legendary, and the 1-in-77 special Sausage Egg, Rare or Legendary) hatch ASPIE instead of the 1-in-777 slot pet.
   * She is a full species: drawn by AspieSprite (js/aspie-sprite.js), wears every gear slot, breeds. The Grinder is the ONLY way to get a pure
   * Aspie: every baby with an Aspie-line parent keeps the aspie root as a HYBRID (aspieChild, like the Viking line), never a second pure one.
   * Gate null = OFF: replay unchanged (no pet has species 'aspie' and the grinder keeps the slot pet). */
  var ACTIVATE_ASPIE_BLOCK = 977468; /* about 11 PM Central Tue Nov 24 2026 (tip 977,455 at Nov 25 ~02:40 UTC + 13; moved from 977,462 while the server was down) */
  function aspieOn(b) { return ACTIVATE_ASPIE_BLOCK != null && b != null && Number(b) >= ACTIVATE_ASPIE_BLOCK; }
  function asArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }); art.species = 'aspie'; art.defaultName = 'Aspie';
    setArtTier(art, parseInt(sha(String(id) + ':' + b + 'XCPETS:v2:astier').slice(0, 12), 16) % (SPECIAL_RARE_W + SPECIAL_LEG_W) < SPECIAL_LEG_W ? 3 : 2); /* Rare or Legendary */ return noBornShades(art); }
  /** grinderSpecialArt(bh, id, b): the Grinder's prize pet: Aspie from ACTIVATE_ASPIE_BLOCK, else the 1-in-777 slot pet (Meat Grinder 2). */
  function grinderSpecialArt(bh, id, b) { return aspieOn(b) ? asArt(bh, id, b) : specialEggArt(bh, id, b); }
  function sausageSpecial(bh, id, b) { return grind2On(b) && parseInt(sha(bh + id + 'XCPETS:v2:sausage-special').slice(0, 12), 16) % GRIND2_SPECIAL_IN === 0; }
  function grindRec(w, a) { w.grind = w.grind || {}; return w.grind[a] || (w.grind[a] = { meat: 0, ground: 0, spins: 0, eggs: 0, golden: 0, grinds: 0, last: null }); }
  /** grindWhy(w, p, src, b): why this pet can't go in the Grinder (null = it can). */
  function grindWhy(w, p, src, b) { if (!p) return 'no such pet'; if (p.community) return 'community pet'; if (p.owner !== src) return 'not your pet';
    if (p.released) return 'released or used up'; if (p.dead) return 'dead'; if (isZ(p)) return 'zombie'; if (p.hd !== src) return 'not in your discard pile';
    if (p.resurrected || p.mythicGod || isMythic(p)) return 'Gods and Mythics never go in'; if (p.species === 'wizard') return 'Wizards never go in';
    if (p.deed) return 'tokenized'; if (p.supreme || p.contest || p.burnLord) return 'one of a kind';
    if (p.cold) return 'in Cold Storage'; if (questAway(p, b)) return 'away on a quest'; if (saleListing(w, p.id, b)) return 'listed in the shop';
    if (inOpenFight(w, p.id, b)) return 'has an open fight'; if (p.pledge != null) { var A = w.cem && w.cem.altars && w.cem.altars[p.pledge]; if (A && A.status === 'open') return 'held for a seance'; }
    return null; }
  /** grindList(w, src, b, n): the pets one grind would take right now (lowest number first). */
  function grindList(w, src, b, n, maxT) { var P = w.pets || [], out = [], cap = Math.min(GRIND_MAX, n || GRIND_MAX), i, p, top = maxT != null && grind2On(b) ? maxT : 3;
    for (i = 0; i < P.length && out.length < cap; i++) { p = P[i]; if (p.owner !== src || p.hd !== src) continue; if ((p.tier | 0) > top) continue; liveAt(w, p, b); if (!grindWhy(w, p, src, b)) out.push(p); }
    return out.sort(function (x, y) { return x.id - y.id; }); }
  function grindMeatOf(p) { return GRIND_MEAT[Math.min(3, Math.max(0, p.tier | 0))]; }
  function grindGoldOdds(n, b) { return grind2On(b) ? Math.min(GRIND2_GOLD_MAX, n * GRIND2_GOLD_PER_PET) : Math.min(GRIND_GOLD_MAX, n * GRIND_GOLD_PER_PET); } /* per million */
  function sausageTier(bh, id, b) { var r = parseInt(sha(bh + id + 'XCPETS:v2:sausage').slice(0, 12), 16) % 10000, T = grind2On(b) ? GRIND2_SAUSAGE_10K : GRIND_SAUSAGE_10K; return r < T[3] ? 3 : r < T[3] + T[2] ? 2 : 1; }
  function grindArt(bh, id, b, tier) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }); setArtTier(art, tier);
    art.species = pickTierSpecies(sha(bh + id + 'XCPETS:v2:tierspecies'), art.tierIndex, b); return rareApply(art, bh, id, b); }
  /** grindPreview(w, src, b, n): what one grind would do now. { ok, why, n, meat, before, after, spins, eggs, goldPct, ids, byTier } */
  function grindPreview(w, src, b, n, maxT) { b = b != null ? b : ((w && w.tip) || 0) + 1; if (!w || !src) return { ok: false, why: 'no wallet' };
    if (!grindOn(b)) return { ok: false, why: 'The Meat Grinder opens at block ' + (ACTIVATE_GRIND_BLOCK == null ? '(not set yet)' : ACTIVATE_GRIND_BLOCK) };
    if (maxT != null && !grind2On(b)) maxT = null; /* the keep choice exists from ACTIVATE_GRIND2_BLOCK */
    var L2 = grindList(w, src, b, n, maxT), R = (w.grind && w.grind[src]) || { meat: 0 }, meat = 0, byTier = [0, 0, 0, 0];
    L2.forEach(function (p) { meat += grindMeatOf(p); byTier[Math.min(3, p.tier | 0)]++; });
    var before = R.meat || 0, after = before + meat;
    return { ok: L2.length > 0, why: L2.length ? null : maxT != null && maxT < 3 ? 'Nothing to grind at that rarity: pick a higher one, or discard more pets.' : 'Nothing to grind: only pets you discarded on chain can go in (Gods, Mythics, Wizards and tokenized pets never do).', maxT: maxT != null ? maxT : 3,
      n: L2.length, meat: meat, before: before, after: after, byTier: byTier, ids: L2.map(function (p) { return p.id; }),
      spins: Math.floor(after / GRIND_SPIN_EVERY) - Math.floor(before / GRIND_SPIN_EVERY), eggs: Math.floor(after / GRIND_EGG_EVERY) - Math.floor(before / GRIND_EGG_EVERY),
      goldPct: grindGoldOdds(L2.length, b) / 10000 }; }
  /** grindPlan(w, src, b, n, maxT): the burn for one grind. maxT 0-2 (from ACTIVATE_GRIND2_BLOCK) keeps every pet above that rarity: pet:grind:N:C|U|R */
  function grindPlan(w, src, b, n, maxT) { var v = grindPreview(w, src, b, n, maxT); if (!v.ok) return v; var cap = n && n < GRIND_MAX ? n : 0, keep = v.maxT < 3 ? 'CUR'[v.maxT] : '';
    v.tag = 'pet:grind' + (keep ? ':' + (cap || GRIND_MAX) + ':' + keep : cap ? ':' + cap : ''); v.amount = costAt(w, GRIND_COST, b != null ? b : ((w.tip || 0) + 1)); v.label = 'Meat Grinder: ' + v.n + ' pet' + (v.n === 1 ? '' : 's'); return v; }
  /* ===== GEAR FORGE (Jake Nov 26 2026: "I have too much gear, how can we make gear better in every regard"; he picked "Wear for real + Smash + Fuse").
   * Until now every free Dress / Wear was a local op (one browser) and battles read only on-chain gear (ACTIVATE_FIGHT_GEAR_BLOCK), so spare gear had
   * no job. From ACTIVATE_GEAR_FORGE_BLOCK, each for FORGE_COST (1 dander) + the Bitcoin fee:
   *  - pet:gearup            WEAR FOR REAL: every living pet of the signer wears the best spare pieces it can (on chain, so battles count them and
   *    pet:gearup:ID[:ID..] every device shows them). Only that pet / those pets (up to GEARUP_MAX_IDS). Never a downgrade: a slot changes only when a
   *                          spare piece hits harder (1 + 2 x tier per hit). Pets go strongest first (stage, rarity, then lowest number); in each
   *                          slot the hardest-hitting spare piece the pet may wear goes on (ties: oldest piece first). The piece it wore goes to the stash.
   *  - pet:smash:T           SMASH: melts the signer's spare pieces up to rarity T (C, U, R or L) into Gear Dust (DUST_OF: 1 / 3 / 9 / 27), gone forever.
   *                          Always keeps one copy of every piece the signer owns (a worn copy counts), so the collection never shrinks.
   *  - pet:fuse              FUSE: for every piece the signer holds 3+ spare copies of (after keeping one), 3 copies become 1 random piece of the SAME slot one
   *                          rarity higher (shared pieces only, no species ★), up to FUSE_MAX fusions per burn, lowest rarity first.
   *  - pet:dustroll:ID       DUST ROLL: DUST_ROLL (100) Gear Dust buys one gear roll for pet ID, exactly like pet:roll:ID (same stream, same pool).
   * "Spare" = owned, not worn, not in a pet's bag, not pledged or grave-locked, not a Rumble trophy. Smashed / fused pieces end like spent seance gear
   * (owner null, spent = { block, why, from }). Before the gate these four are unknown tags (community food), replay unchanged.
   * Switched on Nov 26, 2026 (Jake picked "Wear for real + Smash + Fuse"): block 977,675, about 4 hours after the merge. */
  /* EGG HATCH (Jake, Nov 28 2026: "you're buying the eggs and then feeding them once to hatch"). From the gate every pet a burn buys (pet:hatch,
   * packs, Electric boxes, Shock Boxes, Grinder sausage eggs, a Wizard hatch, Season bonus and gift eggs) arrives as an EGG: care 0, stage 0. It used
   * to arrive as a Hatchling, the hatch price counted as its first meal (care COSTS.hatch = 69). One meal (mealFor(0) = the Hatchling threshold, the
   * same XCPETS as the hatch price) hatches it. THE HATCHING MEAL IS FREE OF THE DAILY LIMIT: a meal that takes a pet from below the Hatchling
   * threshold (bought or bred eggs) does not stamp the chain day (feedDays), so the new Hatchling can eat again that day and the road to Mythic is
   * as long as before (Jake chose this, Nov 28 2026). Discarded eggs never cost a meal. Before the gate hatches start at 69 and an egg's first meal
   * stamps the day as before: replay unchanged. */
  var ACTIVATE_EGG_HATCH_BLOCK = 977944; /* <<< EGG HATCH GATE: 24 blocks after the Gear Stash gate (977,920) */
  function eggHatchOn(b) { return ACTIVATE_EGG_HATCH_BLOCK != null && b != null && Number(b) >= ACTIVATE_EGG_HATCH_BLOCK; }
  /** bornCare(b): the care a bought pet is born with (0 = an Egg from the EGG HATCH gate, else the hatch price as its first meal). */
  function bornCare(b) { return eggHatchOn(b) ? 0 : COSTS.hatch; }
  /** hatchMealFree(w, p, b): true when a meal at block b would hatch this egg and so does not use up its meal for the day (EGG HATCH). Read before the meal is added. */
  function hatchMealFree(w, p, b) { if (!eggHatchOn(b) || !p || p.community) return false; var th = petThresholds(w, p, b); if (th && th.meal) th = th.meal; return !!th && (p.care || 0) < th[1]; }
  var ACTIVATE_GEAR_FORGE_BLOCK = 977675;
  var FORGE_COST = HD_COST, DUST_OF = [1, 3, 9, 27], DUST_ROLL = 100, FUSE_N = 3, FUSE_MAX = 100, GEARUP_MAX_IDS = 3, SMASH_TOP = { C: 0, U: 1, R: 2, L: 3 };
  var FORGE_ACTIONS = { gearup: 1, smash: 1, fuse: 1, dustroll: 1 };
  function forgeOn(b) { return ACTIVATE_GEAR_FORGE_BLOCK != null && b != null && Number(b) >= ACTIVATE_GEAR_FORGE_BLOCK; }
  function gDmg(g) { var it = view(BY_ID[g.item]); return 1 + 2 * ((it ? it.tier : g.tier) | 0); }
  function gTier(g) { var it = view(BY_ID[g.item]); return Math.min(3, Math.max(0, (it ? it.tier : g.tier) | 0)); }
  function dustOf(w, a) { return (w.dust && w.dust[a]) || 0; }
  /* ===== DAILY LOOT (Jake Nov 27 2026: the Daily Loot chest only gave a meme card and "everyone is overloaded in gear"; he okayed the real-prize plan).
   *  - pet:loot   OPEN TODAY'S CHEST: 1 dander, once per wallet per game day (day(b), pause blocks don't count). The prize is rolled from the block hash
   *               and the burn (no gear, ever):  60% 1 meal into the Pantry · 25% 3 meals · 10% a free Egg · 4% a Golden Egg (3 tries, keeps the best
   *               rarity) · 1% a Lucky Egg (Legendary guaranteed). A meal = today's minimum feed price (costAt feedMin, halvings and sales included);
   *               it lands in the signer's Pantry balance (w.pantry[a].bal, also counted in .won) and can only feed pets.
   *  - Streak: days in a row with a claim (a missed game day starts again at 1). From day 3 the roll can't land below 3 meals.
   *               Every 7th day = GOLD CHEST: a Golden Egg + 3 meals (badge count .gold). Every 30th day = LUCKY CHEST: a Lucky Egg + 3 meals
   *               and the Loot Goblin title (.goblin = first block earned).
   *  Eggs are born like a bought egg (lootBorn: today's hatch care; after the EGG HATCH gate that is an Egg needing one meal).
   *  Records: w.loot[addr] = { day, streak, best, n, meals, eggs: [ids], gold, lucky, goblin, last }. A second claim the same game day is rejected
   *  (and refused before signing by sendBlock). Before the gate pet:loot is an unknown tag (community food), replay unchanged. */
  var ACTIVATE_LOOT_BLOCK = 977930; /* <<< DAILY LOOT GATE: feed tip 977,899 (Nov 28 2026 ~05:40 UTC) + 31, about 5 hours (Jake: "Merge 351") */
  var LOOT_COST = HD_COST, LOOT_TABLE = [[600, 'meal1'], [850, 'meal3'], [950, 'egg'], [990, 'golden'], [1000, 'lucky']], LOOT_FLOOR_DAY = 3, LOOT_GOLD_EVERY = 7, LOOT_LUCKY_EVERY = 30, LOOT_LUCKY_TRIES = 256;
  var LOOT_MEALS = { meal1: 1, meal3: 3, egg: 0, golden: 0, lucky: 0 }, LOOT_LABEL = { meal1: '1 free meal', meal3: '3 free meals', egg: 'a free Egg', golden: 'a Golden Egg', lucky: 'a Lucky Egg' };
  function lootOn(b) { return ACTIVATE_LOOT_BLOCK != null && b != null && Number(b) >= ACTIVATE_LOOT_BLOCK && pantryOn(b); }
  function lootBorn(b) { return bornCare(b); } /* the care a free egg is born with: same as a bought pet (an Egg from the EGG HATCH gate) */
  function lootRec(w, a) { w.loot = w.loot || {}; return w.loot[a] || (w.loot[a] = { day: null, streak: 0, best: 0, n: 0, meals: 0, eggs: [], gold: 0, lucky: 0, goblin: null, last: null }); }
  /** lootStreakAt(R, D): the streak a claim on game day D would have (1 after a gap). */
  function lootStreakAt(R, D) { return R && R.day != null && R.day === D - 1 ? (R.streak || 0) + 1 : R && R.day === D ? R.streak || 0 : 1; }
  /** lootChest(streak): 'lucky' every 30th day, 'gold' every 7th, else null (a normal chest). */
  function lootChest(st) { return st > 0 && st % LOOT_LUCKY_EVERY === 0 ? 'lucky' : st > 0 && st % LOOT_GOLD_EVERY === 0 ? 'gold' : null; }
  /** lootRoll(h, streak): the normal chest's prize from a sha hex (pure). */
  function lootRoll(h, st) { var v = parseInt(h.slice(0, 8), 16) % 1000; if (st >= LOOT_FLOOR_DAY && v < LOOT_TABLE[0][0]) v = LOOT_TABLE[0][0] + v % (1000 - LOOT_TABLE[0][0]);
    for (var i = 0; i < LOOT_TABLE.length; i++) if (v < LOOT_TABLE[i][0]) return LOOT_TABLE[i][1]; return 'meal1'; }
  /** lootEggArt(bh, tx, b, kind): the art of a loot egg. egg = one normal hatch roll; golden = best rarity of 3 rolls; lucky = the first Legendary of up
   *  to LOOT_LUCKY_TRIES rolls, else the best roll lifted to Legendary (stats moved by the tier bonus, as Wizard eggs). Returns { art, id }. */
  function lootEggArt(bh, tx, b, kind) { var n = kind === 'lucky' ? LOOT_LUCKY_TRIES : kind === 'golden' ? 3 : 1, best = null, bid = null;
    for (var i = 0; i < n; i++) { var id = tx + ':' + (88000 + i) /* own sub-ids: packs 0-143, Electric 0-999, Season 77000+ */, a = hatchArt(bh, id, b); if (!best || a.tierIndex > best.tierIndex) { best = a; bid = id; } if (best.tierIndex >= 3) break; }
    if (kind === 'lucky' && best.tierIndex < 3) { var L0 = PetCore.TIERS[best.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
      Object.keys(best.baseStats).forEach(function (k) { best.baseStats[k] = Math.max(1, best.baseStats[k] + d); }); best.tierIndex = 3; best.tier = L1.id; }
    return { art: noBornShades(best), id: bid }; }
  /** lootInfo(w, a, nb): the chest as the page shows it: { on, gate, claimed (today), streak (now, 0 if broken), best, next (streak a claim now gets), chest (gold/lucky/null for that claim), toGold, toLucky, meal (credit of 1 meal now), last, ... }. */
  function lootInfo(w, a, nb) { if (!w || !a) return null; nb = nb != null ? nb : (w.tip || 0) + 1; var R = (w.loot && w.loot[a]) || null, D = day(nb), nx = lootStreakAt(R, D), claimed = !!(R && R.day === D);
    var live = R && (R.day === D || R.day === D - 1) ? R.streak : 0;
    return { on: lootOn(nb), gate: ACTIVATE_LOOT_BLOCK, day: D, claimed: claimed, streak: live, best: R ? R.best : 0, next: claimed ? null : nx, chest: claimed ? null : lootChest(nx),
      floor: !claimed && nx >= LOOT_FLOOR_DAY, toGold: LOOT_GOLD_EVERY - (claimed ? live : nx) % LOOT_GOLD_EVERY, toLucky: LOOT_LUCKY_EVERY - (claimed ? live : nx) % LOOT_LUCKY_EVERY,
      meal: costAt(w, COSTS.feedMin, nb), n: R ? R.n : 0, meals: R ? R.meals : 0, eggs: R ? R.eggs.slice() : [], gold: R ? R.gold : 0, lucky: R ? R.lucky : 0, goblin: R ? R.goblin : null, last: R ? R.last : null }; }
  function lootPlan() { return { tag: 'pet:loot', amount: LOOT_COST, label: 'Open today’s Daily Loot chest' }; }
  /* ===== HOLDER WELCOME GIFT (Jake Nov 28 2026: "a plan to get XCPETS holders that have not played ... to start playing", he picked the one-time free
   *  starter pack). 97 wallets held 1+ XCPETS at block 977,947 and had never burned for the game (Counterparty balances vs every game burn; the fixed
   *  list below, so new wallets can't farm it; wallets left with under 1 XCPETS from DEX trades are not on it).
   *  - pet:welcome   CLAIM THE STARTER PACK: 1 dander, once per listed wallet, within WELCOME_DAYS game days of the gate. The pack, rolled from the block
   *                  hash and the burn (never gear): WELCOME_EGGS free Eggs (born like a bought egg, the last one a Golden Egg = best rarity of 3 rolls)
   *                  + WELCOME_MEALS meals into the Pantry (today's minimum feed price each), enough to hatch every egg.
   *  Records: w.welcome[addr] = { block, tx, eggs: [ids], meals, credit }. A wallet not on the list, a second claim or a late claim is rejected (the
   *  1 dander is community food) and refused before signing by sendBlock. Before the gate pet:welcome is an unknown tag (community food), replay unchanged. */
  var ACTIVATE_WELCOME_BLOCK = 977990; /* <<< WELCOME GIFT GATE: feed tip 977,950 (Nov 28 2026 ~15:00 UTC) + 40, about 7 hours */
  var WELCOME_SNAPSHOT_BLOCK = 977947, WELCOME_DAYS = 60, WELCOME_EGGS = 3, WELCOME_MEALS = 3, WELCOME_COST = HD_COST;
  var WELCOME_LIST = [
    '12JSmc5R82YVdRQYRJXUfBT4XQLn4fG23g', '12iZJaUrQ6ZDLKWFoJGfjyaCGAwjiHqRJb', '138kNmWCdJxGUGUxMzgcjMpHVhqGaDrh1k', '144HfypzfqgAwf1KRJxBXDXQ9FyLPRY1XE',
    '146BaqumvC9p7W23YLEdFx7NknjpBr3cpr', '14vF8zQkwmmg6jutpJ1vajAfetVHDgtekJ', '153TR9ywmuT4ADS6hzBUrxQGTQcPt9BNTw', '15CQHVZvS4HmbFergawJmA1wZsUvpuVFrj',
    '15nuwGKJ5G5ctvkrLanjToJXStasJmFAVe', '16MZKswS4Qgan77WPvEuUd1a21nbP3idRG', '16xuY57bL7pqBzbFXZopFyeWkKMjmZyJkD', '173cE6ScUFCmBLCqZeG18ij6r9KHRPbAjC',
    '176rtYu9LZMFky3PZQYJ5AeJ7x3SSBcjZz', '178x9M5jhjyiU4ZaiUQyHH8qae8DJovHL3', '17JqqKacU6ibZheUyDQaW6K49otYx7Aysq', '17LV3y5KhExPdVcqS81zXuVUfNV9pmaGA',
    '17Xw41Zg2zxNV5DcCPQ28TdSVaAwk1SpdA', '18PHGKzAcMDNVNie6kwDp2s6rkKM8RBcg2', '18rQPd8jtavSossgLz6HgU3jUatFd1BAJw', '19KpBbTZHPuDxsGj18MoKpwPBD4NA5ZoCX',
    '19QWXpMXeLkoEKEJv2xo9rn8wkPCyxACSX', '19RfaWiQnoqkmbUSDosKymg4mALrNbN13p', '19tP9vZBWeJN2Mhu1rUSSFQdE1ee7yeQ1N', '1A8tcSvXnEJ5TatU3Phb6Dtdphe3biPnMb',
    '1ACU8wkEnC7HaKyEVCfUS3SnSPW7iGe6tm', '1ALXrsNxpo3uJsjNWSjGiKGWsqMtWtZsr5', '1AYqYuycfWV8jkiHY1xXqAzVafo5NjBqjh', '1B5aqPE26ZaA7bPzwJbowbjLtQB6zkBS9z',
    '1BAAXMdcT3Jt9hjSoquWqAVdAy4vNsyvdk', '1BAPET8BkHsnv565KYDUKqwPeaYcxXStPS', '1BCM4srBHq2kN3j3DAzXF6Nd22nPhYwFBa', '1BLfyx2HZTUjnST1HYgRSBb33WzCX62Hcf',
    '1BfbEGGtu5hvFBdTuYPtgVMvHboZHtdJ7Y', '1CR9NYcwDhMgebeMtBpoGWLF7JeCZdKK3w', '1DAHj9kSbrmphc61hRomoGiVhJLYpkXibs', '1DDhrwpaNN7q9shfE8c1XbrvkAhEhz39wn',
    '1DZJoJZH1UyG6HzRcrwnH1Kouk2fKtFxPM', '1DupWFQJrPeqDnw8cVPgo6TeZ4HwN96d73', '1Dw5WtDY3LRptQuRK1WHw3mjk5F9w2ieny', '1EoVkFwG6JQvXyFaekSM4Lqz61nMR3SVPN',
    '1FVMD5roExZhetmgFWuds8nMiMe4txg3Ze', '1FgGQDxe25NV9VpLwVvGTUJWKKjssiTJFV', '1GgSFid3YwWjUPSJfq32JDeWkASL2Ahjmg', '1GoCcYoAaAb6WGqXciYkLHs5gB8vZqo5n7',
    '1HZuqhEHj8qisADqwGKZJj5jd4qJuFQRuX', '1Hnej9fu2mAaM6EPVewLgsJKs9c6JYSFfP', '1J2eYA8JUqAi5MqXsGjegdXu8Sr2Gmj2Mx', '1J88x7AdjpGSRtaZuKpQPmZ3gAEku4hycA',
    '1JDogZS6tQcSxwfxhv6XKKjcyicYA4Feev', '1KZHG6aUQEHkGn3ArXSf5RTp56SsjfL6Wy', '1KacrYMuQW5eqLbrYUotQ1mdsVpxin6hC9', '1Keaoo5SePGka5Qv5UMTzqjuEmWbfHCmCr',
    '1LAQY9ukTCsUFYBYVooZwhtUpJ8NCnQwyC', '1Ma25Zk25MM1ig2VVrH8XWKT8GSVDsRPLz', '1MdhaFee5U4xKsVHBn8HJWQCdovbEykkHM', '1PD2dPwrS2dyp7ApidGANSpNaWKhAiAxxR',
    '1Pf15R1DzCGmsDvbVdKsuA4j7b7fvo9LzR', 'bc1p40f5g8g8t5h2utmnhzlmr3gqrxxmlrkgv4d26zzynawr7wfemhhsvw2q89',
    'bc1p8ek8ugz8jdqdejwgpacjfau7z7sltkxf3nkpazd6wg4x5e76hgmsq9c9tf', 'bc1pd7c4w2kwwgn6e89988c627ytt0aqu0nh846v4wtz9s6vdp27l0ps3upnn8',
    'bc1pgdszkv6xvz89s73s6jsh8pwv9nte3js2jzk74p57ws524hrk9rmstcrye5', 'bc1phpav5y3ed2wusvgfpq72yze4uu5fccyhl6th3lwz4yxsfch6mxcqm72q9x',
    'bc1q0t59fuv5e98s570fpldg04863058tuksuq3jxg', 'bc1q2gtw42yt9fqzzr0d4mrgzs53sd9qkmca384nst', 'bc1q2lrgsnqh60gn5dph4x50l25004kcxhmj5spwcx',
    'bc1q2zh6394sefpk7u3kvjvfayp0t59a7eg8kvzasz', 'bc1q5m49d6y9yetcn3gqyzy0tw7kqj385jwtlsjjmn', 'bc1q6jw4s8zyqssf5x2xxhaegtefvrmw63rhaqcurj',
    'bc1q6yk75w0dcjtpe268ulk7udmdmgp0k39kenepth', 'bc1q9v8n9nmcfuxjqdswv065xena2vf7384vr9rlc0', 'bc1qavq0ju7s7mryatr6g85hcnn4n6p3u6geh28577',
    'bc1qc9sgy2llcvlclwg2dtqqrhhrcq023qkt45h8y2', 'bc1qe80902fvyz9r624ef5gqpkkvljta2de4mzexw5', 'bc1qgdxt2kez6pwapqmgerekehmpjw78y8z5vtjjj8',
    'bc1qhq9qqay8jffmkgzlef7h342qc9l89gw4crg8s2', 'bc1qhx06tknt7y6xajy4g6r3r2j2jxhf6yzz9jrlxj', 'bc1qj3ys8mnqackqgynev5ftnscn9zqq280ys3aasv',
    'bc1qj9ty7lvs6fk6cudf29aad2akd88an62zjnevzh', 'bc1qnuyhzpk0tau68ulsymf8x4leuxtyjc7z3cuu0k', 'bc1qnvk5apv3yuql3a8q3rhwwukpktd0lxh5p5l5tr',
    'bc1qp0ys5k7uuzhnekcuyymg76ujpgf9ut9j5vf7sd', 'bc1qpsh6h93nj06hrafuk3m8fnhrp9fk8phyfhnsgf', 'bc1qqmdcs2ceq8ynxyue68pt2utq883yywccmt32n0',
    'bc1qsgktuz669fc2aw34ksq3fjuu7z3ywew0crvu45', 'bc1qszzxmjr5f4j737qtugeysjpr8xf0yeverc957r', 'bc1qtn3w5puxu7mq4jnf9drqhkmcy9h6mekg3e2vgn',
    'bc1qujj5tuh5pdx6ezhauw0daxvhhmnqnhaxvsayf9', 'bc1quzmw3r6v7csqsw8rf4n8e6r2wl487v4d4ys04s', 'bc1qvqkplhyuc7ex7e02szud9g44n8ajwd9m8g6fmr',
    'bc1qw282q85khygftf42ey067st0lfknwf8t07jv00', 'bc1qx7d0ys0gxc38r0wlrudl0n38m5z0xyg8mammtk', 'bc1qxfezfffzzsje55pwv6t8wzzvxdnmu4jytxv7yd',
    'bc1qxp87f78kqs855zyu5dtawemuxkq9c5s0380smt', 'bc1qy6zq3n3nhhrx96ur5yv393mwt7tzt0d8vh9awe', 'bc1qymjnalje4yvnua4xn5jt8zwu2nml8jp9a6g2mv',
    'bc1qyna6w8hwqg60tvdyg4hcjczfzus6r89xws0cq3', 'bc1qz8y760738dcuv6g3jf6sa5tdcmzddneh2u220w'
  ];
  var WELCOME_SET = WELCOME_LIST.reduce(function (m, a) { m[a] = 1; return m; }, {});
  function welcomeOn(b) { return ACTIVATE_WELCOME_BLOCK != null && b != null && Number(b) >= ACTIVATE_WELCOME_BLOCK && pantryOn(b); }
  /** welcomeOpen(b): the claim window is on (gate reached, fewer than WELCOME_DAYS game days since it). */
  function welcomeOpen(b) { return welcomeOn(b) && day(b) - day(ACTIVATE_WELCOME_BLOCK) < WELCOME_DAYS; }
  function welcomeListed(a) { return !!a && WELCOME_SET.hasOwnProperty(a); }
  /** welcomeEggArt(bh, tx, b, k): the art of starter egg k (0-based). The last egg is Golden (best rarity of 3 rolls); own sub-ids 89000+ (loot is 88000+). */
  function welcomeEggArt(bh, tx, b, k) { var n = k === WELCOME_EGGS - 1 ? 3 : 1, best = null, bid = null;
    for (var i = 0; i < n; i++) { var id = tx + ':' + (89000 + k * 10 + i), a = hatchArt(bh, id, b); if (!best || a.tierIndex > best.tierIndex) { best = a; bid = id; } }
    return { art: noBornShades(best), id: bid }; }
  /** welcomeWhy(w, a, b): why wallet a can't claim at block b, or null. */
  function welcomeWhy(w, a, b) { if (!welcomeOn(b)) return 'The holder welcome gift opens at block ' + (ACTIVATE_WELCOME_BLOCK == null ? '(not set yet)' : ACTIVATE_WELCOME_BLOCK);
    if (!welcomeOpen(b)) return 'The holder welcome gift has ended (it was open for ' + WELCOME_DAYS + ' game days)';
    if (!welcomeListed(a)) return 'This wallet is not on the holder welcome list (wallets that held XCPETS at block ' + WELCOME_SNAPSHOT_BLOCK + ' and had never played)';
    if (w && w.welcome && w.welcome[a]) return 'This wallet already claimed its welcome gift'; return null; }
  /** welcomeInfo(w, a, nb): the gift as the page shows it: { on, open, listed, claimed, rec, eggs, meals, meal (price of 1 meal now), endsDay, daysLeft, gate }. */
  function welcomeInfo(w, a, nb) { if (!w || !a) return null; nb = nb != null ? nb : (w.tip || 0) + 1; var R = (w.welcome && w.welcome[a]) || null, on = welcomeOn(nb);
    return { on: on, open: welcomeOpen(nb), listed: welcomeListed(a), claimed: !!R, rec: R, eggs: WELCOME_EGGS, meals: WELCOME_MEALS, meal: costAt(w, COSTS.feedMin, nb), gate: ACTIVATE_WELCOME_BLOCK,
      daysLeft: on ? Math.max(0, WELCOME_DAYS - (day(nb) - day(ACTIVATE_WELCOME_BLOCK))) : WELCOME_DAYS }; }
  function welcomePlan() { return { tag: 'pet:welcome', amount: WELCOME_COST, label: 'Claim your holder welcome gift' }; }
  /* a piece still on a dead pet (not a zombie, not grave-locked) is spare too: the end-of-block sweep takes it off anyway, and the page's finished world
   * already shows it in the stash, so the preview and the replay agree (found by tools/gear-forge-test.js: 138 such pieces in one wallet) */
  function onDead(w, g, b) { if (g.on == null) return true; var q = w.byId[g.on]; if (!q) return false; liveAt(w, q, b); return !!q.dead && !isZ(q) && !q.community; }
  function spareG(w, g, a, b) { return !!g && g.owner === a && g.bag == null && g.pledge == null && g.grave == null && g.src !== 'trophy' && onDead(w, g, b) && !graveLocked(w, g, b); }
  /* the signer's items, oldest first (w.items key order = creation order) */
  function ownItems(w, a) { var o = []; Object.keys(w.items).forEach(function (k) { var g = w.items[k]; if (g && g.owner === a) o.push(g); }); return o; }
  /** spareSets(w, a, b) -> { item: [spare pieces, oldest first] } with ONE copy of every owned item held back (a worn / locked copy counts as the kept one;
   *  if every copy is spare, the oldest stays). */
  function spareSets(w, a, b) { var all = ownItems(w, a), by = {}, keepTaken = {};
    all.forEach(function (g) { if (!spareG(w, g, a, b)) keepTaken[g.item] = 1; });
    all.forEach(function (g) { if (!spareG(w, g, a, b)) return; if (!keepTaken[g.item]) { keepTaken[g.item] = 1; return; } (by[g.item] = by[g.item] || []).push(g); });
    return by; }
  function forgeSpend(w, g, why, b) { var from = g.owner; g.on = null; g.spent = { block: b, why: why, from: from }; g.owner = null; }
  function gearUpPets(w, a, ids, b) { var L = ids && ids.length ? ids.map(function (id) { return w.byId[id]; }) : w.pets;
    L = L.filter(function (p) { if (!p || p.owner !== a || p.community || p.released) return false; liveAt(w, p, b); return !p.dead; });
    return L.sort(function (x, y) { return (y.stage || 0) - (x.stage || 0) || (y.tier || 0) - (x.tier || 0) || x.id - y.id; }); }
  /** gearUpMoves(w, a, ids, b) -> [{ petId, slot, gid, from: gid|null, gain }]: what pet:gearup would do right now (pure, nothing is changed). */
  function gearUpMoves(w, a, ids, b, ui) { var keep = ELIG_B; ELIG_B = b; try {
    var free = {}, used = {}, out = [], T = ui && w._opT; /* ui: the page's check leaves out pieces a this-device Dress moved (see applyOp) */
    ownItems(w, a).forEach(function (g) { if (spareG(w, g, a, b) && !(T && T[g.gid])) (free[g.slot] = free[g.slot] || []).push(g); });
    Object.keys(free).forEach(function (sl) { free[sl] = free[sl].map(function (g, i) { return { g: g, d: gDmg(g), i: i }; }).sort(function (x, y) { return y.d - x.d || x.i - y.i; }); });
    gearUpPets(w, a, ids, b).forEach(function (p) { var sls = V2_SLOTS.concat(p.species === 'wizard' ? ['weapon'] : []);
      sls.forEach(function (sl) { var F = free[sl]; if (!F || !F.length || !slotOpen(p, sl)) return; var cur = wornIn(w, p.id, sl), floor = cur ? gDmg(cur) : 0;
        for (var j = 0; j < F.length; j++) { var x = F[j]; if (x.d <= floor) break; if (used[x.g.gid] || (cur && x.g.item === cur.item)) continue;
          if (!eligible(x.g.item, p.species, bodyOf(p), p.tier, p)) continue; used[x.g.gid] = 1; out.push({ petId: p.id, slot: sl, gid: x.g.gid, from: cur ? cur.gid : null, gain: x.d - floor });
          if (cur && cur.owner === a && cur.pledge == null && cur.grave == null && cur.src !== 'trophy') { var cd = gDmg(cur), k2 = F.length; while (k2 > 0 && F[k2 - 1].d < cd) k2--; F.splice(k2, 0, { g: cur, d: cd, i: 1e9 }); } /* its old piece goes back in the pool for weaker pets */
          break; } }); });
    return out; } finally { ELIG_B = keep; } }
  /** smashList(w, a, b, top) -> spare pieces up to rarity top (0-3) that pet:smash would melt, with the dust. */
  function smashList(w, a, b, top) { var S = spareSets(w, a, b), L = [], dust = 0;
    Object.keys(S).forEach(function (k) { S[k].forEach(function (g) { var t = gTier(g); if (t <= top) { L.push(g); dust += DUST_OF[t]; } }); });
    return { list: L, dust: dust }; }
  function fuseTarget(slot, tier) { return RAW.map(view).filter(function (x) { return x && !x.noRoll && !x.exclusive && !x.alias && x.slot === slot && x.tier === tier; }); }
  /** fuseGroups(w, a, b) -> [{ item, slot, tier, gids: [3 gids] }]: the fusions pet:fuse would do, lowest rarity first (then piece id), up to FUSE_MAX. */
  function fuseGroups(w, a, b) { var keep = ELIG_B; ELIG_B = b; try { var S = spareSets(w, a, b), out = [];
    Object.keys(S).sort().map(function (k) { return S[k]; }).sort(function (x, y) { return gTier(x[0]) - gTier(y[0]); }).forEach(function (L) { var t = gTier(L[0]); if (t >= 3 || !fuseTarget(L[0].slot, t + 1).length) return;
      for (var i = 0; i + FUSE_N <= L.length && out.length < FUSE_MAX; i += FUSE_N) out.push({ item: L[0].item, slot: L[0].slot, tier: t, gids: L.slice(i, i + FUSE_N).map(function (g) { return g.gid; }) }); });
    return out.slice(0, FUSE_MAX); } finally { ELIG_B = keep; } }
  function fusePick(hex, slot, tier) { var P = fuseTarget(slot, tier); if (!P.length) return null; var tot = P.reduce(function (s2, x) { return s2 + (x.w || 1); }, 0), r = parseInt(hex.slice(0, 12), 16) % tot;
    for (var i = 0; i < P.length; i++) { if (r < (P[i].w || 1)) return P[i]; r -= (P[i].w || 1); } return P[P.length - 1]; }
  /** forgePreview(w, a, kind, arg, b) -> what one forge burn would do now: { ok, why, n, ... } (UI + pre-sign check; replay does not call it). */
  function forgePreview(w, a, kind, arg, b) { var keepE = ELIG_B; ELIG_B = b != null ? b : ((w && w.tip) || 0) + 1; try { return forgePreview0(w, a, kind, arg, b); } finally { ELIG_B = keepE; } } /* every gear read (view, eligible) at the burn's block, as in replay */
  function forgePreview0(w, a, kind, arg, b) { b = b != null ? b : ((w && w.tip) || 0) + 1; if (!w || !a) return { ok: false, why: 'no wallet' };
    if (!forgeOn(b)) return { ok: false, why: 'The Gear Forge opens at block ' + (ACTIVATE_GEAR_FORGE_BLOCK == null ? '(not set yet)' : ACTIVATE_GEAR_FORGE_BLOCK) };
    if (kind === 'gearup') { var mv = gearUpMoves(w, a, arg, b, true), gain = mv.reduce(function (s2, m) { return s2 + m.gain; }, 0), pets = {}; mv.forEach(function (m) { pets[m.petId] = 1; });
      return { ok: mv.length > 0, why: mv.length ? null : 'Every pet already wears the best spare gear you own.', n: mv.length, pets: Object.keys(pets).length, gain: gain, moves: mv }; }
    if (kind === 'smash') { var sm = smashList(w, a, b, arg == null ? 0 : arg), byT = [0, 0, 0, 0]; sm.list.forEach(function (g) { byT[gTier(g)]++; });
      return { ok: sm.list.length > 0, why: sm.list.length ? null : 'No spare copies at that rarity (one copy of every piece is always kept).', n: sm.list.length, dust: sm.dust, byTier: byT, before: dustOf(w, a), after: dustOf(w, a) + sm.dust }; }
    if (kind === 'fuse') { var fg = fuseGroups(w, a, b), up = [0, 0, 0, 0]; fg.forEach(function (f) { up[f.tier + 1]++; });
      return { ok: fg.length > 0, why: fg.length ? null : 'Fuse needs 3 spare copies of the same piece (after keeping one).', n: fg.length, used: fg.length * FUSE_N, upTo: up, groups: fg }; }
    if (kind === 'dustroll') { if (arg && typeof arg === 'object') { if (arg.slot && !dropsOn(b)) return { ok: false, why: 'picking the roll slot opens at a later block' }; arg = arg.petId; } var p = w.byId[arg], d = dustOf(w, a), why = !p ? 'no such pet' : p.owner !== a ? 'not your pet' : p.released ? 'released' : (liveAt(w, p, b), p.dead) ? 'dead' : d < DUST_ROLL ? 'needs ' + DUST_ROLL + ' Gear Dust (you have ' + d + ')' : null;
      return { ok: !why, why: why, n: why ? 0 : 1, before: d, after: why ? d : d - DUST_ROLL }; }
    return { ok: false, why: 'unknown forge action' }; }
  /** forgePlan(w, a, kind, arg, b) -> the burn plan for one forge action (tag + amount) or { ok:false, why }. */
  function forgePlan(w, a, kind, arg, b) { var v = forgePreview(w, a, kind, arg, b); if (!v.ok) return v;
    v.tag = kind === 'gearup' ? 'pet:gearup' + (arg && arg.length ? ':' + arg.slice(0, GEARUP_MAX_IDS).join(':') : '') : kind === 'smash' ? 'pet:smash:' + 'CURL'[arg | 0] : kind === 'fuse' ? 'pet:fuse' : 'pet:dustroll:' + (arg && typeof arg === 'object' ? arg.petId + (arg.slot && PICK_SLOT_OUT[arg.slot] && dropsOn(b) ? ':' + PICK_SLOT_OUT[arg.slot] : '') : arg);
    v.amount = FORGE_COST; v.label = kind === 'gearup' ? 'Gear up: ' + v.n + ' piece' + (v.n === 1 ? '' : 's') + ' on ' + v.pets + ' pet' + (v.pets === 1 ? '' : 's') : kind === 'smash' ? 'Smash ' + v.n + ' spare piece' + (v.n === 1 ? '' : 's') + ' into ' + v.dust + ' Gear Dust' : kind === 'fuse' ? 'Fuse ' + v.used + ' pieces into ' + v.n : 'Dust roll for #' + arg + ' (' + DUST_ROLL + ' Gear Dust)';
    return v; }
  /* ===== GEAR STASH (Jake Nov 28 2026: "gear is not fun", pets covered in gear he never chose; he loved all the suggestions on the gear plan page).
   * Every gear roll used to be put on the pet at once, and nothing on chain could take a piece off. From ACTIVATE_GEAR_STASH_BLOCK:
   *  - NEW GEAR GOES TO THE STASH: a fresh piece from any roll (pet:roll, use all spins, the Pepe Wheel, free / overflow rolls, dust rolls, roll tokens,
   *    quest gear) lands in the owner's stash instead of being worn (placeRolled). The player puts it on with pet:wear or pet:gearup.
   *  - pet:gearoff             TAKE GEAR OFF: every living pet of the signer takes off all the gear it wears (on chain: fights stop counting it, every
   *    pet:gearoff:ID[:ID..]  device shows it). Only that pet / those pets (up to GEAROFF_MAX_IDS). The pieces go to the stash, nothing is lost.
   *                            Pieces left on a grave, pledged or a Rumble trophy stay where they are.
   *  - pet:wear:ID:G[:G[:G]]   WEAR THESE: pet ID puts on the stash pieces G (gear numbers in base 32, up to WEAR_MAX, one per slot). The piece it wore
   *                            in that slot goes to the stash. Any rarity, up or down: the player chooses.
   * Each is FORGE_COST (1 dander) + the Bitcoin fee, and the page refuses one before signing when it would change nothing (stashPreview), so no
   * burn is wasted. Before the gate pet:gearoff / pet:wear are unknown tags (community food) and every roll is worn as before: replay unchanged. */
  var ACTIVATE_GEAR_STASH_BLOCK = 977920; /* <<< GEAR STASH GATE: feed tip 977,885 (Nov 28 2026 ~03:00 UTC) + 35, about 5 hours; re-set to the tip + ~24 if the merge is later */
  var GEAROFF_MAX_IDS = 3, WEAR_MAX = 3, STASH_ACTIONS = { gearoff: 1, wear: 1 };
  function stashOn(b) { return ACTIVATE_GEAR_STASH_BLOCK != null && b != null && Number(b) >= ACTIVATE_GEAR_STASH_BLOCK; }
  function gidNum(gid) { var m = /^g([0-9]+)$/.exec(String(gid || '')); return m ? Number(m[1]) : null; }
  function gidCode(gid) { var n = gidNum(gid); return n == null ? null : n.toString(32).toUpperCase(); }
  /* a worn piece pet:gearoff may take off: the signer's own piece on the signer's own pet, not left on a grave, pledged or a trophy */
  function offable(w, g, a, b) { return !!g && g.on != null && g.owner === a && g.bag == null && g.pledge == null && g.grave == null && g.src !== 'trophy' && !graveLocked(w, g, b); }
  /** gearOffList(w, a, ids, b) -> [{ petId, gid, slot }]: what pet:gearoff[:IDs] would take off right now (pure). */
  function gearOffList(w, a, ids, b, ui) { var pets = {}, out = [], T = ui && w._opT;
    (ids && ids.length ? ids.map(function (id) { return w.byId[id]; }) : w.pets).forEach(function (p) { if (!p || p.owner !== a || p.community || p.released) return; liveAt(w, p, b); if (!p.dead) pets[p.id] = 1; });
    Object.keys(pets).map(Number).sort(function (x, y) { return x - y; }).forEach(function (pid) { wornOf(w, pid).forEach(function (g) { if (offable(w, g, a, b) && !(T && T[g.gid])) out.push({ petId: pid, gid: g.gid, slot: g.slot }); }); });
    return out; }
  /** wearCheck(w, a, petId, gids, b) -> { ok, why, moves: [{ petId, gid, slot, from }] }: what pet:wear:ID:G.. would do (pure; the replay runs the same check). */
  function wearCheck(w, a, petId, gids, b, ui) { var keep = ELIG_B; ELIG_B = b; try {
    var p = w.byId[petId]; if (!p) return { ok: false, why: 'no such pet' }; if (p.owner !== a) return { ok: false, why: 'not your pet' }; if (p.released) return { ok: false, why: 'released' };
    if (p.community) return { ok: false, why: 'the community pet dresses itself' }; liveAt(w, p, b); if (p.dead) return { ok: false, why: '#' + p.id + ' is dead' };
    if (!gids || !gids.length) return { ok: false, why: 'pick a piece to wear' }; var slots = {}, moves = [];
    for (var i = 0; i < gids.length; i++) { var g = w.items[gids[i]], nm = g ? g.label : gids[i];
      if (!g || g.owner !== a) return { ok: false, why: 'you do not own gear ' + gids[i] };
      if (ui && w._opT && w._opT[g.gid]) return { ok: false, why: nm + ' was moved by a free Dress on this device only (not on Bitcoin): undress it first (My Pets > More > Undress every pet) or pick another piece' };
      if (gidCode(g.gid) == null) return { ok: false, why: nm + ' is from the first game (before block ' + CUTOFF_BLOCK + ') and has no gear number: put it on with Gear up' }; /* old live-engine pieces (gid 'Lt:...') cannot be named in a tag */
      if (g.on === p.id) return { ok: false, why: '#' + p.id + ' already wears ' + nm };
      if (!spareG(w, g, a, b)) return { ok: false, why: nm + ' is not in your stash (worn by another pet, in a bag, pledged or on a grave)' };
      if (slots[g.slot]) return { ok: false, why: 'two pieces for the ' + slotLabel(g.slot) + ' slot' }; slots[g.slot] = 1;
      if (!slotOpen(p, g.slot)) return { ok: false, why: '#' + p.id + "'s " + slotLabel(g.slot) + ' slot is locked' };
      if (!eligible(g.item, p.species, bodyOf(p), p.tier, p)) return { ok: false, why: '#' + p.id + ' cannot wear ' + nm };
      var cur = wornIn(w, p.id, g.slot); moves.push({ petId: p.id, gid: g.gid, slot: g.slot, from: cur ? cur.gid : null }); }
    return { ok: true, why: null, moves: moves }; } finally { ELIG_B = keep; } }
  /** stashPreview(w, a, kind, arg, b): 'gearoff' (arg = pet ids or null) or 'wear' (arg = { petId, gids }) -> { ok, why, n, ... } (UI + pre-sign check). */
  function stashPreview(w, a, kind, arg, b) { b = b != null ? b : ((w && w.tip) || 0) + 1; if (!w || !a) return { ok: false, why: 'no wallet' };
    if (!stashOn(b)) return { ok: false, why: 'Taking gear off opens at block ' + (ACTIVATE_GEAR_STASH_BLOCK == null ? '(not set yet)' : ACTIVATE_GEAR_STASH_BLOCK) };
    if (kind === 'gearoff') { var L = gearOffList(w, a, arg, b, true), pets = {}; L.forEach(function (m) { pets[m.petId] = 1; });
      return { ok: L.length > 0, why: L.length ? null : (arg && arg.length ? (arg.length === 1 ? 'That pet wears' : 'Those pets wear') : 'Your pets wear') + ' no gear that can come off.', n: L.length, pets: Object.keys(pets).length, moves: L }; }
    if (kind === 'wear') { var v = wearCheck(w, a, arg && arg.petId, arg && arg.gids, b, true); v.n = v.ok ? v.moves.length : 0; return v; }
    return { ok: false, why: 'unknown gear action' }; }
  /** stashPlan(w, a, kind, arg, b) -> the burn plan (tag + amount) or { ok:false, why }. */
  function stashPlan(w, a, kind, arg, b) { var v = stashPreview(w, a, kind, arg, b); if (!v.ok) return v;
    if (kind === 'gearoff') { v.tag = 'pet:gearoff' + (arg && arg.length ? ':' + arg.slice(0, GEAROFF_MAX_IDS).join(':') : ''); v.label = 'Take off ' + v.n + ' piece' + (v.n === 1 ? '' : 's') + ' from ' + v.pets + ' pet' + (v.pets === 1 ? '' : 's'); }
    else { v.tag = 'pet:wear:' + arg.petId + ':' + arg.gids.slice(0, WEAR_MAX).map(gidCode).join(':'); v.label = '#' + arg.petId + ' wears ' + v.n + ' piece' + (v.n === 1 ? '' : 's'); }
    if (Buffer_len(v.tag) > MAX_TAG_BYTES) return { ok: false, why: 'too many pieces for one burn: pick fewer' };
    v.amount = FORGE_COST; return v; }
  /* GEAR SETS (same gate, Jake Nov 28 2026): a pet that wears all 3 pieces of one set ON CHAIN glows in the set's colour and hits SET_BONUS harder per
   * turn (fights read the snapshot's setBonus, see snapshot / simulateFight / simulateSudden). Every piece is shared gear any pet can roll. A pet with
   * all 6 slots can finish 2 sets. Local (one-browser) Dress outfits only show the set: they never count in fights. */
  var SET_BONUS = 2;
  var GEAR_SETS = [
    { key: 'noob', name: 'Noob Knight', items: ['wooden-sword', 'leather', 'red-headband'], glow: '#c8a26a' },
    { key: 'gm', name: 'GM Crew', items: ['v2-gm-flag', 'v2-red-shades', 'blue-headband'], glow: '#ffd35a' },
    { key: 'gamer', name: 'Gamer Mode', items: ['headset', 'energy-can', 'v2-chud-bluelight'], glow: '#4fd1ff' },
    { key: 'over', name: "It's Over", items: ['its-over', 'paper-cape', 'v2-wojak-face'], glow: '#ff4d4d' },
    { key: 'bull', name: 'Bull Run', items: ['v2-mumu-held', 'v2-mumu-band', 'v2-mumu-body'], glow: '#38e070' },
    { key: 'ninja', name: 'Ninja Way', items: ['ninja-band', 'v2-sarutobi-face', 'v2-sarutobi-weapon'], glow: '#9a7cff' },
    { key: 'rabbit', name: 'Down the Rabbit Hole', items: ['wr-shades', 'wr-drink-me', 'wr-waistcoat'], glow: '#ff8ad8' },
    { key: 'melt', name: 'Meltdown', items: ['hp-rad-suit', 'hp-fuel-rod', 'hp-slippers'], glow: '#b6ff3b' },
    { key: 'diamond', name: 'Diamond Hands', items: ['diamond-hands', 'hodl-banner', 'v2-diamond-stud'], glow: '#7ff3ff' },
    { key: 'satoshi', name: "Satoshi's Kit", items: ['v2-nakamoto-weapon', 'v2-nakamoto-body', 'v2-nakamoto-cape'], glow: '#f7931a' },
    { key: 'burn', name: 'Burn It All', items: ['torch', 'v2-burn-banner', 'flame-crown'], glow: '#ff6a00' },
    { key: 'moon', name: 'To the Moon', items: ['moon-rocket', 'v2-moon-banner', 'beam-eyes'], glow: '#fff6a8' }];
  GEAR_SETS.forEach(function (S) { S.need = S.items.length; S.bonus = SET_BONUS; });
  var SET_OF = {}; GEAR_SETS.forEach(function (S) { S.items.forEach(function (id) { SET_OF[id] = S.key; }); });
  function setOfItem(id) { return SET_OF[resolveItem(id)] || null; }
  /** setsIn(gear) -> keys of the sets complete in a gear list ([{ item }]), in GEAR_SETS order. */
  function setsIn(gear) { var have = {}; (gear || []).forEach(function (g) { if (g) have[resolveItem(g.item)] = 1; });
    return GEAR_SETS.filter(function (S) { return S.items.every(function (id) { return have[id]; }); }).map(function (S) { return S.key; }); }
  /** setsOf(w, petId, b) -> keys of the sets the pet wears complete on chain (b defaults to the next block; none before the gate). */
  function setsOf(w, petId, b) { b = b != null ? b : ((w && w.tip) || 0) + 1; if (!w || !stashOn(b)) return []; return setsIn(wornOf(w, petId)); }
  /* GEAR DROPS (Jake Nov 28 2026, "everyone is overloaded in gear": options 1 + 2 + 3 of the Better Gear Drops page). From ACTIVATE_GEAR_DROPS_BLOCK:
   *  1. LUCKY DUST: a lucky drop (stage-up 25%, meal 2%; same odds and seed) gives LUCKY_DUST Gear Dust instead of a saved Pepe Wheel spin. Spins already
   *     saved still work. 100 Dust (DUST_ROLL) buys a roll, so 10 drops make 1 piece instead of 10 pieces.
   *  2. PICK THE SLOT: pet:spin:SLOT (paid wheel spin) and pet:dustroll:ID:SLOT roll in that slot (SLOT = HEADWEAR GRIP ARMOR DRIP GUISE RIDE, or the
   *     old OUTFITS / FOOTWEAR codes). A pet with no piece for that slot gets the usual random slot.
   *  3. LUCKY METERS (per wallet, w.luck[a] = { r, l }): every paid roll (pet:spin, pet:roll, pet:dustroll) that is not Rare or better adds 1 to r, and
   *     every one that is not Legendary adds 1 to l. When r reaches LUCKY_RARE_AT (10) the next paid roll is Rare or better; when l reaches LUCKY_LEG_AT
   *     (40) it is Legendary (the pet's tier cap is lifted for that piece). A Rare+ piece empties r, a Legendary empties both. A guaranteed roll whose
   *     pet and slot have no such piece rolls as usual and the meter stays full. Saved spins and free rolls never touch the meters.
   * Before the gate pet:spin:SLOT and pet:dustroll:ID:SLOT are unknown tags (as before) and nothing else changes (replay SAME). */
  var ACTIVATE_GEAR_DROPS_BLOCK = 978000; /* <<< GEAR DROPS GATE: feed tip 977,956 (Nov 28 2026 ~17:20 UTC), after the welcome gift gate 977,990 */
  var LUCKY_DUST = 10, LUCKY_RARE_AT = 10, LUCKY_LEG_AT = 40, PICK_SLOT_CODES = { HEADWEAR: 'head', GRIP: 'hand', ARMOR: 'body', OUTFITS: 'body', DRIP: 'back', GUISE: 'face', RIDE: 'feet', FOOTWEAR: 'feet' };
  function dropsOn(b) { return ACTIVATE_GEAR_DROPS_BLOCK != null && b != null && Number(b) >= ACTIVATE_GEAR_DROPS_BLOCK; }
  function luckRec(w, a) { if (!w.luck) w.luck = {}; return w.luck[a] || (w.luck[a] = { r: 0, l: 0, rare: 0, leg: 0 }); }
  /** luckInfo(w, a) -> { r, l, rareAt, legAt, nextRare, nextLeg }: the wallet's lucky meters (page + pre-sign; zeros before any paid roll). */
  function luckInfo(w, a) { var R = (w && w.luck && w.luck[a]) || { r: 0, l: 0 }; return { r: R.r, l: R.l, rareAt: LUCKY_RARE_AT, legAt: LUCKY_LEG_AT, nextRare: R.r >= LUCKY_RARE_AT, nextLeg: R.l >= LUCKY_LEG_AT }; }
  /** luckFloor(w, a, b) -> the lowest gear tier the wallet's next paid roll is promised (0 none, 2 Rare+, 3 Legendary). */
  function luckFloor(w, a, b) { if (!dropsOn(b)) return 0; var R = (w.luck && w.luck[a]) || { r: 0, l: 0 }; return R.l >= LUCKY_LEG_AT ? 3 : R.r >= LUCKY_RARE_AT ? 2 : 0; }
  /** luckPick(hex, slot, p, floor) -> a piece of tier >= floor (Legendary only for floor 3) the pet can wear in that slot, any pet tier, or null. */
  function luckPick(hex, slot, p, floor) { var P = RAW.map(view).filter(function (x) { return x && !x.noRoll && (x.rollSlot || x.slot) === slot && (floor >= 3 ? x.tier === 3 : x.tier >= floor) && eligible(x.alias ? BY_ID[x.alias] : x, p.species, bodyOf(p), p.tier); });
    if (!P.length) return null; var tot = P.reduce(function (s2, x) { return s2 + (x.w || 1); }, 0), r = parseInt(hex.slice(0, 12), 16) % tot;
    for (var i = 0; i < P.length; i++) { if (r < (P[i].w || 1)) return P[i].alias ? BY_ID[P[i].alias] : P[i]; r -= (P[i].w || 1); } var z = P[P.length - 1]; return z.alias ? BY_ID[z.alias] : z; }
  /** paidRoll(w, a, p, hex, b, slot) -> { it, slot, lucky }: one paid roll for pet p. Before the gate it is the old roll (rollSlotOf + pickItem). */
  function paidRoll(w, a, p, hex, b, slot, oldSlot) { var sl = oldSlot, it, lucky = 0;
    if (dropsOn(b) && slot) { var tryIt = pickItem(hex, slot, p.species, p.tier, dedupFor(w, b, p.owner), bodyOf(p)); if (tryIt) sl = slot; }
    var fl = luckFloor(w, a, b); if (fl) { var li = luckPick(sha(hex + 'XCPETS:v2:lucky-meter'), sl, p, fl); if (li) { it = li; lucky = fl; } }
    if (!it) it = pickItem(hex, sl, p.species, p.tier, dedupFor(w, b, p.owner), bodyOf(p));
    return { it: it, slot: sl, lucky: lucky }; }
  /** luckAfter(w, a, it, b): move the wallet's meters after a paid roll gave piece it (nothing before the gate). */
  var PICK_SLOT_OUT = { head: 'HEADWEAR', hand: 'GRIP', body: 'ARMOR', back: 'DRIP', face: 'GUISE', feet: 'RIDE' };
  /** spinTag(slot, b) -> the paid wheel spin tag: 'pet:spin', or 'pet:spin:RIDE' etc. from the gate when a slot is picked. */
  function spinTag(slot, b) { return dropsOn(b) && PICK_SLOT_OUT[slot] ? 'pet:spin:' + PICK_SLOT_OUT[slot] : 'pet:spin'; }
  function luckAfter(w, a, it, b) { if (!dropsOn(b) || !it) return; var R = luckRec(w, a), t = it.tier | 0;
    if (t >= 3) { R.r = 0; R.l = 0; R.leg++; R.rare++; } else if (t >= 2) { R.r = 0; R.l++; R.rare++; } else { R.r++; R.l++; } }
  var FEED_LIST_BLOCK = 972132;    // set at deploy 2026-10-19: chain tip 972126 + 6 (Counterparty API 972126, Bitcoin 972126)
  var THRESHOLDS = [0, 69, 8349, 22149, 41469, 69069];             // normal pets (unchanged; Mythic day 9 at 1 meal/day)
  var MEAL_SIZES = [0, 4140, 6900, 9660, 9200];
  function x10(a) { return a.map(function (v, i) { return i <= 1 ? v : v * 10; }); }
  var NAKAMOTO_THRESHOLDS = x10(THRESHOLDS);                       // [0, 69, 83490, 221490, 414690, 690690]; hatch stays 69
  var NAKAMOTO_MEALS = [0, 7, 7, 7, 9];                            // 30 daily meals => Mythic ~ day 30 (~a month)
  var NAKAMOTO_MEAL_SIZES = NAKAMOTO_MEALS.map(function (n, k) { return k ? Math.ceil((NAKAMOTO_THRESHOLDS[k + 1] - NAKAMOTO_THRESHOLDS[k]) / n) : 0; });
  var WIZARD_THRESHOLDS = NAKAMOTO_THRESHOLDS.map(function (v, i) { return i === 1 ? 69000 : v * 10; }); // community pet: 10x Nakamoto => Mythic 6,906,900; hatch 69,000 (Jake 2026-10-15, immediate, no activation block)
  /* COMMUNITY PETS 100x (owner approved Oct 19 2026 9:19 PM CT): from ACTIVATE_COMMUNITY_100X_BLOCK EVERY community pet (current or future; never a
   * player's pet, regular player Nakamoto stays normal) grows COMMUNITY_GROWTH_X times slower than a regular pet: stages 2-5 = THRESHOLDS x 100 and hatch
   * COMMUNITY_HATCH. That is exactly WIZARD_THRESHOLDS (834,900 / 2,214,900 / 4,146,900 / 6,906,900, hatch 69,000), so the Bitcoin Wizard's replay is unchanged. */
  var ACTIVATE_COMMUNITY_100X_BLOCK = 972250;      // Bitcoin tip 972244 + 6 at commit (Oct 19 2026, owner approved 9:19 PM CT)
  var COMMUNITY_GROWTH_X = 100, COMMUNITY_HATCH = 69000;
  var COMMUNITY_THRESHOLDS = THRESHOLDS.map(function (v, i) { return i === 0 ? 0 : i === 1 ? COMMUNITY_HATCH : v * COMMUNITY_GROWTH_X; });
  function communityThresholds(b) { return b != null && b >= ACTIVATE_COMMUNITY_100X_BLOCK ? COMMUNITY_THRESHOLDS : WIZARD_THRESHOLDS; }
  /* THE RETURN (Jake 2026-10-14, final): ONE constant, COMMUNITY_GOAL = 1,111,111 TOTAL community XCPETS burned (every valid burn, all-time,
   * the same total as the live site), counted from zero: progress = min(burned, 1,111,111) / 1,111,111; The Return fires when burned >= 1,111,111.
   * Until then the community pet is Nakamoto at Mythic; after it a new community pet and grows from the burns AFTER the
   * trigger (WIZARD_THRESHOLDS). It is chain state, so every visitor sees it. Mainnet at go-live: 725,034 -> 65.3%. */
  var COMMUNITY_GOAL = 1111111, COMMUNITY_GOAL_NAME = 'community goal', COMMUNITY_PET = 'community pet', COMMUNITY_WIZARD_NAME = 'Bitcoin Wizard', BURN_ADDRESS = null;  // not shown to players (no spoilers)
  // totals are float sums of 8-decimal amounts: round to 1e-8 so 1,111,111 exactly always fires and the counter shows clean numbers
  function returnProgress(burned) { var b = Math.round(Math.max(0, Number(burned) || 0) * 1e8) / 1e8, x = Math.min(b, COMMUNITY_GOAL); return { count: x, goal: COMMUNITY_GOAL, pct: x / COMMUNITY_GOAL, done: b >= COMMUNITY_GOAL }; }
  var STAGE_NAMES = ['Egg', 'Hatchling', 'Juvenile', 'Adult', 'Elder', 'Mythic'];
  var V2_SLOTS = ['head', 'hand', 'body', 'back', 'face', 'feet'];  // unlock order (capacity n => first n slots)
  // display names only (internal keys unchanged; body and back stay separate slots). No emojis.
  var SLOT_LABELS = { head: 'Headwear', face: 'Guise', back: 'Drip', hand: 'Grip', body: 'Outfits', feet: 'Footwear', weapon: 'Staff' }; /* 'weapon' = Wizard-only staff slot (WIZ_STAFF below), not in V2_SLOTS */
  function slotLabel(sl) { return SLOT_LABELS[sl] || String(sl); }
  /* Slot-name codes for pet:c:roll:SLOT (2026-10-16): from ACTIVATE_SLOTNAME_BLOCK the tag also accepts the player-facing slot names
   * HEADWEAR / GRIP / OUTFITS / DRIP / GUISE / FOOTWEAR (same slots as HEAD / HAND / BODY / BACK / FACE / FEET, which stay valid forever).
   * Before the block a name code is an unknown tag (community food), exactly as it always was. */
  var ACTIVATE_SLOTNAME_BLOCK = 971773; // tip 971,767 + 6 at push time (2026-10-16)
  var SLOT_NAME_CODES = { HEADWEAR: 'head', GRIP: 'hand', OUTFITS: 'body', DRIP: 'back', GUISE: 'face', FOOTWEAR: 'feet' };
  var BLACK_EYE_BLOCKS = 72, FIGHT_WINDOW = 144, FIGHT_TURNS = 12;
  var BREED_COOLDOWN = 1008, BREED_MAX = 3, BREED_WINDOW = 144;
  var ACTIVATE_BREED_UNCAPPED_BLOCK = 971789; // RULE (gated, owner approved 2026-10-16): no breeding cap from this block (tip 971,783 + 6); before it, max BREED_MAX breedings as before
  function breedCapOn(b) { return b == null || b < ACTIVATE_BREED_UNCAPPED_BLOCK; }
  /* ===== BREEDING V2 (owner approved Oct 21 2026 9:31 PM CT) =====================================================================
   * ACTIVATE_BREEDING_V2_BLOCK is THE GATE for both v2 breeding rules. Chosen at deploy time = chain tip + ~6 (tip 972,555 at build
   * time, Oct 21 2026 ~9:45 PM CT). If the deploy happens later, RESET THIS CONSTANT to the tip then + 6 before pushing to main.
   * (1) Lifetime cap: every pet (Nakamoto, hybrids, everyone alike; no special Naka x Naka rule, one normal 1,008-block cooldown) can
   *     breed BREED_CAP_V2 = 6 times counted from the gate (p.breedsV2, breeds at blocks >= the gate). Cost 690 per side unchanged.
   * (2) Body-part trading: hybrid children bred at/after the gate also inherit signature body parts (HYBRID_PARTS) from their non-body
   *     parents, drawn on top of the current hybrid look. Looks only (no stats), drawn from its OWN stream so no other draw moves.
   * Before the gate nothing changes: same replay for all history. */
  var ACTIVATE_BREEDING_V2_BLOCK = 972589; // <<< BREEDING V2 GATE: deploy Oct 22 2026, chain tip 972583 + 6 (owner approved 1:32 AM CT)
  var BREED_CAP_V2 = 6;
  function breedV2On(b) { return b != null && b >= ACTIVATE_BREEDING_V2_BLOCK; }
  /** breedsLeft(p, b): { used, cap, left } lifetime v2 breeds (display + rules); used counts breeds at/after the gate only. */
  function breedsLeft(p, b) { var u = (p && p.breedsV2) || 0; return { used: u, cap: BREED_CAP_V2, left: Math.max(0, BREED_CAP_V2 - u), on: breedV2On(b) }; }
  /* RUG ME (branch rug-me, Oct 22 2026; owner-approved design in design/breed-board.md; PREVIEW, NOT LIVE). A swipe board for breeding.
   *   pet:ad:IDS:REQ   69 per pet  post Rug Me ads: IDS = one pet id or several dot-joined (12.34.56, each its own ad), REQ = ANY or up
   *                          to 4 dot-joined codes (T1-3 tier+, S3-5 stage+, P<species|HYB>, G<gear id the pet owns, worn or in the bag>,
   *                          W<n> power+). The bio is always random (picked in the UI from ad tx hash + pet); an old-format trailing :Bn field
   *                          is accepted and ignored. The whole tag must fit MAX_TAG_BYTES (34); a malformed / overlong tag is rejected WITH a
   *                          reason. One open ad per pet, open AD_WINDOW = 1,008 blocks. A pet on breeding cooldown may post (the ad just waits).
   *                          Every pet in the tag must pass, or the burn is rejected.
   *   pet:rug:ID:N     690   accept ad N with my pet ID: breeds AT ONCE through breed(); the EGG GOES TO THE POSTER (the poster pet is parent A).
   *                          The accepter's pet counts a breed too (cooldown + cap).
   *   pet:unad:N       1 dander  the poster cancels ad N (no refund).
   *   Prices follow the halving / fire sale through costAt (replay: below(); UI: planAmount), like breed. From the gate, a valid pet:ad / pet:rug
   *   burn that pays the full (era) price during a live Fire Sale earns one saved spin, like the other burns (fireCredit).
   * An ad closes if the poster pet dies or is released or changes owner. Before ACTIVATE_RUGME_BLOCK every one of these tags replays exactly
   * as today ('unknown pet: tag (community food)'). No randomness: nothing here draws from a block hash except breed() itself.
   * World state is created LAZILY (w.ads) only when a post-gate tag succeeds, so replays before the gate hash the same. */
  var ACTIVATE_RUGME_BLOCK = 972696; // <<< RUG ME GATE: live at deploy Oct 22 2026 (tip 972690 + 6).
  var AD_WINDOW = 1008, RUG_MAX_CODES = 4;
  function rugOn(b) { return ACTIVATE_RUGME_BLOCK != null && b != null && b >= ACTIVATE_RUGME_BLOCK; }
  /* BREED 135 (owner Oct 22 2026 9:23 + 9:25 PM): from ACTIVATE_BREED_135_BLOCK EVERY breed burn costs BREED_135 = 135 instead of 690:
   * own-pet pet:breed 135; two-owner pet:breed request 135 + accept 135 = 270; Rug Me pet:rug 135 (post stays 69 per pet, so a Rug Me breed totals 204).
   * Halving halves it (67.5), fire sale / fire-sale credit use it as the full cost. Burns before the gate keep the 690 rules exactly (replay SAME). */
  var ACTIVATE_BREED_135_BLOCK = 972703; // <<< BREED 135 GATE: live at deploy Oct 22 2026 (tip 972697 + 6).
  var BREED_135 = 135, RUG_ACCEPT_COST = BREED_135;
  function breed135On(b) { return ACTIVATE_BREED_135_BLOCK != null && b != null && b >= ACTIVATE_BREED_135_BLOCK; }
  function breedCost(b) { return breed135On(b) ? BREED_135 : COSTS.breed; } /* base before halving / fire sale */
  var rugCost = breedCost;
  /** uiBreedFee(): UI only. One breed burn (pet:breed side / pet:rug) at the next block (halving, fire sale, 135 gate); 690 if the UI is not ready. */
  function uiBreedFee() { try { var U = window.V2UI, w = U && U.world && U.world(), b = ((U && U.S && U.S().tip) || 0) + 1; return w ? costAt(w, breedCost(b), b) : breedCost(b); } catch (e) { return COSTS.breed; } }
  function uiBreedFeeStr() { return Number(uiBreedFee()).toLocaleString('en-US'); }
  /** parseReq('T2.S4.PPEPE.GJEWELED-CROWN.W60' | 'ANY') -> { tier, stage, species, gear, power } (only the codes given) or null if malformed. */
  function Buffer_len(x) { try { return unescape(encodeURIComponent(x)).length; } catch (e) { return String(x).length; } }
  /** reqWhy(code, petId): null when the standards are valid AND pet:ad:ID:REQ fits MAX_TAG_BYTES, else the reason (rules + UI share it). */
  function reqWhy(code, petId) { var raw = String(code == null ? '' : code), c = raw.toUpperCase(), tag = adTag(petId, raw), n = Buffer_len(tag);
    if (n > MAX_TAG_BYTES) return 'Rug Me: tag too long (' + n + ' bytes, max ' + MAX_TAG_BYTES + ')';
    if (!/^[A-Z0-9.-]+$/.test(c)) return 'Rug Me: standards may only use letters, digits, . and - (' + raw + ')';
    if (c === 'ANY') return null; var parts = c.split('.'); if (parts.length > RUG_MAX_CODES) return 'Rug Me: at most ' + RUG_MAX_CODES + ' standards (' + parts.length + ' given)';
    var seen = {}; for (var i = 0; i < parts.length; i++) { var k = parts[i][0] || ''; if (seen[k]) return 'Rug Me: standard ' + k + ' given twice'; seen[k] = 1;
      if (!parts[i] || parts[i] === 'ANY' || !parseReq(parts[i])) return 'Rug Me: bad standards code ' + (parts[i] || '(empty)'); }
    return parseReq(c) ? null : 'Rug Me: bad standards code ' + raw; }
  function parseReq(code) { code = String(code || '').toUpperCase(); if (code === 'ANY' || code === '') return {}; var q = {}, parts = code.split('.'); if (parts.length > RUG_MAX_CODES) return null;
    for (var i = 0; i < parts.length; i++) { var c = parts[i], k = c[0], v = c.slice(1), m;
      if (k === 'T' && /^[1-3]$/.test(v) && q.tier == null) q.tier = +v;
      else if (k === 'S' && /^[3-5]$/.test(v) && q.stage == null) q.stage = +v;
      else if (k === 'W' && /^[1-9][0-9]{0,2}$/.test(v) && q.power == null) q.power = +v;
      else if (k === 'P' && q.species == null && (v === 'HYB' || (/^[A-Z]{2,12}$/.test(v) && PetCore.SPECIES.some(function (s) { return s.id === v.toLowerCase(); })))) q.species = v.toLowerCase();
      else if (k === 'G' && q.gear == null && /^[A-Z0-9-]{2,19}$/.test(v) && BY_ID[resolveItem(v.toLowerCase())]) q.gear = resolveItem(v.toLowerCase());
      else return null; }
    return q; }
  function reqTag(q) { q = q || {}; var o = []; if (q.tier) o.push('T' + q.tier); if (q.stage) o.push('S' + q.stage); if (q.species) o.push('P' + q.species.toUpperCase()); if (q.gear) o.push('G' + q.gear.toUpperCase()); if (q.power) o.push('W' + q.power); return o.length ? o.join('.') : 'ANY'; }
  function reqText(q) { q = q || {}; var o = [], ST = ['', '', '', 'Adult', 'Elder', 'Mythic'];
    if (q.tier) o.push(TIER_LABELS[q.tier] + (q.tier < 3 ? '+' : '')); if (q.stage) o.push(ST[q.stage] + (q.stage < 5 ? '+' : '')); if (q.species) o.push(q.species === 'hyb' ? 'Hybrid' : speciesLabel(q.species));
    if (q.gear) { var it = BY_ID[q.gear]; o.push('owns ' + (it ? it.label : q.gear)); } if (q.power) o.push('Power ' + q.power + '+'); return o.length ? o.join(' · ') : 'Anyone'; }
  function petPower(p) { var s = (p && p.stats) || {}; return ['vigor', 'spark', 'grit', 'zoom', 'luck'].reduce(function (a, k) { return a + (s[k] || 0); }, 0); }
  /** ownsGear: gear the pet owns = an item of the pet's owner that the pet wears or keeps in its bag. */
  function ownsGear(w, p, id) { var it = w.items || {}; for (var g in it) { var x = it[g]; if (x && x.owner === p.owner && (x.on === p.id || x.bag === p.id) && resolveItem(x.item) === id) return true; } return false; }
  /** meetsReq(w, p, q): null when pet p meets the ad standards q, else the first missing standard (player-facing). */
  function meetsReq(w, p, q) { q = q || {}; if (!p) return 'no such pet';
    if (q.tier && (p.tier || 0) < q.tier) return 'needs ' + TIER_LABELS[q.tier] + (q.tier < 3 ? ' or better' : '');
    if (q.stage && (p.stage || 0) < q.stage) return 'needs ' + ['', '', '', 'Adult', 'Elder', 'Mythic'][q.stage] + (q.stage < 5 ? ' or older' : '');
    if (q.species && (q.species === 'hyb' ? !isHybrid(p.species) : p.species !== q.species)) return 'needs ' + (q.species === 'hyb' ? 'a Hybrid' : speciesLabel(q.species));
    if (q.gear && !ownsGear(w, p, q.gear)) return 'needs to own ' + ((BY_ID[q.gear] || {}).label || q.gear);
    if (q.power && petPower(p) < q.power) return 'needs Power ' + q.power + '+ (has ' + petPower(p) + ')'; return null; }
  /** adState(w, ad, b): 'open' | 'taken' | 'cancelled' | 'expired' | 'closed' (poster pet dead, released or no longer the poster's). */
  function adState(w, ad, b) { if (ad.state !== 'open') return ad.state; if (retireOn(b)) return 'closed'; /* Rug Me retired: open ads close at ACTIVATE_RETIRE_TAGS_BLOCK */ var P = w.byId[ad.pet]; if (!P || P.dead || P.released || P.owner !== ad.owner) return 'closed'; return span(b, ad.block) >= AD_WINDOW ? 'expired' : 'open'; }
  var RUG_AD_COST = 69; /* owner, Oct 22 8:42 PM: posting costs 69 per pet; accepting (pet:rug) is breedCost(b): 690 (total 759) before ACTIVATE_BREED_135_BLOCK, 135 (total 204) from it */
  /** onRug(w, p, b): p has an open Rug Me ad (shown as a card, and 'On Rug Me' on its pet page). */
  function onRug(w, p, b) { return !!(p && (w.ads || []).some(function (a) { return a.pet === p.id && adState(w, a, b) === 'open'; })); }
  /** adTag(ids, req): the pet:ad tag text (no bio field: bios are picked from tx hash + pet). */
  function adTag(ids, req) { return 'pet:ad:' + [].concat(ids).join('.') + ':' + (req || 'ANY'); }
  /** adWhy(p, b): can p post an ad? breedable() minus the cooldown (a resting pet may post; the accept still needs both breedable). */
  function adWhy(p, b) { var why = breedable(p, b); return why && /^breeding cooldown/.test(why) ? null : why; }
  /** rugCheck(w, t, src, b, amt, P): shared by replay (handle) and the send guard. Returns null or the rejection reason. P(id) -> pet. */
  function rugCheck(w, t, src, b, amt, P) { var ads = w.ads || [], ad, A, B, why;
    if (t.action === 'ad') { var ids = t.ids || [t.petId], n = ids.length;
      if (t.bad) return 'Rug Me: ' + t.bad;
      if (t.len != null && t.len > MAX_TAG_BYTES) return 'Rug Me: tag too long (' + t.len + ' bytes, max ' + MAX_TAG_BYTES + ')';
      why = reqWhy(t.req, ids); if (why) return why;
      if (amt != null && below(w, amt, RUG_AD_COST * n, b)) return 'below Rug Me ad cost ' + costAt(w, RUG_AD_COST * n, b) + (n > 1 ? ' (' + n + ' pets, ' + costAt(w, RUG_AD_COST, b) + ' each)' : '');
      for (var k = 0; k < n; k++) { A = P(ids[k]); if (!A || A.owner !== src) return 'Rug Me: #' + ids[k] + ' is not yours'; why = adWhy(A, b); if (why) return 'Rug Me: #' + A.id + ' ' + why;
        if (onRug(w, A, b)) return 'Rug Me: #' + A.id + ' already has an open ad'; }
      return null; }
    if (t.action === 'unad') { ad = ads[t.adId - 1]; if (!ad) return 'Rug Me: no ad ' + t.adId; if (ad.owner !== src) return 'Rug Me: ad ' + t.adId + ' is not yours'; why = adState(w, ad, b); return why === 'open' ? null : 'Rug Me: ad ' + t.adId + ' is ' + why; }
    if (t.action === 'rug') { if (amt != null && below(w, amt, rugCost(b), b)) return 'below Rug Me cost ' + costAt(w, rugCost(b), b); ad = ads[t.adId - 1]; if (!ad) return 'Rug Me: no ad ' + t.adId;
      why = adState(w, ad, b); if (why !== 'open') return 'Rug Me: ad ' + t.adId + ' is ' + why; if (ad.owner === src) return 'Rug Me: that is your own ad';
      B = P(t.petId); if (!B || B.owner !== src) return 'Rug Me: #' + t.petId + ' is not yours'; A = P(ad.pet);
      why = breedWhy(A.id, breedable(A, b)) || breedWhy(B.id, breedable(B, b)); if (why) return why; if (breedV2On(b) && kinWhy(A, B)) return '#' + A.id + ' x #' + B.id + ': ' + kinWhy(A, B) + ' (no inbreeding)'; if (resPairWhy(A, B, b)) return 'Rug Me: #' + A.id + ' x #' + B.id + ': ' + resPairWhy(A, B, b);
      why = meetsReq(w, B, ad.req); return why ? 'Rug Me: #' + B.id + ' ' + why : null; }
    return null; }
  /** openAds(w, tip, opt): open ads at the next block, newest first (by post block, then ad number). */
  function openAds(w, tip, opt) { var b = (tip || w.tip || 0) + 1; return (w.ads || []).filter(function (a) { return adState(w, a, b) === 'open'; })
    .sort(function (x, y) { return y.block - x.block || y.id - x.id; }); }
  var RARITY_UP_10K = 500, RARITY_HIGH_10K = 3000;                  // 5% one tier above best parent; 30% the higher parent; else the lower
  var TIER_LABELS = ['Common', 'Uncommon', 'Rare', 'Legendary'];
  var NAKAMOTO_CAST_STAGE = 3;         // Nakamoto joins the front-page Cast once any hatched Nakamoto reaches this stage (3 = Adult; set 5 for Mythic)
  /** castShowsNakamoto(w): true once any hatched Nakamoto (dead/released ones count: they reached it) is at NAKAMOTO_CAST_STAGE or higher. */
  function castShowsNakamoto(w) { return !!(w && w.pets || []).some(function (p) { return p.species === 'nakamoto' && p.stage >= NAKAMOTO_CAST_STAGE; }); }

  // ---------------------------------------------------------------- helpers
  function sha(s) { return PetCore.sha256Hex(String(s)); }
  function stream(seed) { var n = 0, buf = '', i = 0; return function () { if (i + 8 > buf.length) { buf = sha(seed + ':' + (n++)); i = 0; } var v = parseInt(buf.slice(i, i + 8), 16); i += 8; return v; }; }
  /* Game pause. Maintenance went on at 2026-11-14T16:46:57Z. Block 975816 was 16:38:44Z;
   * block 975817 was 16:51:45Z, the first block at or after that time. PAUSE_UNTIL is the resume
   * block: the first block whose time counts. null would mean the pause is still on.
   * Go-live 2026-11-19: Counterparty and Bitcoin were both at 976517, so 976518 is the resume block.
   * Burns in the pause still apply.
   * Clocks (days, hunger, death, streaks, windows, cooldowns) use clock(), which skips pause blocks. */
  var PAUSE_FROM = 975817, PAUSE_UNTIL = 976518;
  function pauseLen(block) {
    block = block | 0;
    if (!(PAUSE_FROM > 0) || block < PAUSE_FROM) return 0;
    var last = PAUSE_UNTIL == null ? block : Math.min(block, PAUSE_UNTIL - 1);
    if (last < PAUSE_FROM) return 0;
    return last - PAUSE_FROM + 1;
  }
  function clock(block) { block = block | 0; return block - pauseLen(block); }
  function span(later, earlier) { return clock(later) - clock(earlier); }
  /** spanAt(start, n): the first block where span(block, start) >= n. Pause blocks add no clock.
   *  A window that never enters the pause is start + n. While the pause has no resume block, this stays start + n. */
  function spanAt(start, n) {
    start = start | 0; n = n | 0;
    if (n <= 0) return start;
    var target = clock(start) + n;
    if (!(PAUSE_FROM > 0) || target < PAUSE_FROM) return target;
    if (PAUSE_UNTIL == null) return start + n;
    return target + (PAUSE_UNTIL - PAUSE_FROM);
  }
  function inPause(block) { return pauseLen(block) > 0 && (PAUSE_UNTIL == null || (block | 0) < PAUSE_UNTIL); }
  function day(b) { return Math.floor(clock(b) / BLOCKS_PER_DAY); }
  /** streakOf(w, addr, tip) -> { current, best, today, days, last, state }. current = consecutive WAGMI chain days ending today (or yesterday while
   * today is still open: the streak lives until a FULL chain day is missed). state: 'wagmi' (streak alive), 'ngmi' (said WAGMI before, then missed
   * a whole chain day: streak reset to 0), 'new' (never said WAGMI). */
  /* A WAGMI check-in on a chain day that starts inside the pause counts as the last open game day,
   * so the pause cannot open a gap and drop a streak. Check-ins before the pause stay on their own days. */
  function wagmiDays(raw) { var freeze = PAUSE_FROM > 0 ? day(PAUSE_FROM - 1) : 0, c = {};
    Object.keys(raw || {}).forEach(function (k) { if (!raw[k]) return; var d = +k, use = PAUSE_FROM > 0 && d * BLOCKS_PER_DAY >= PAUSE_FROM ? freeze : d; c[use] = 1; });
    return c; }
  /* WAGMI days fix (Nov 23 2026, players: 'what happened to the rankings page', every streak showed 💀 NGMI). w.wagmi keys are game days
   * (day(b), which already stands still during the pause), but wagmiDays() above read them as raw chain days and folded every day after the
   * pause into day 6,776, so every streak since Nov 19 counted as one day and broke. wagmiDaysNow() keeps the keys as they are. Display and
   * send checks use it now; the replay's 'already said WAGMI' check switches at ACTIVATE_WAGMI_DAYS_FIX_BLOCK (before it a second pet:wagmi on
   * the same game day was taken again, which could hand one wallet two of the day's first-five spins). Replay before the block is unchanged. */
  var ACTIVATE_WAGMI_DAYS_FIX_BLOCK = 977450;
  function wagmiFixOn(b) { return b != null && b >= ACTIVATE_WAGMI_DAYS_FIX_BLOCK; }
  function wagmiDaysNow(raw) { var c = {}; Object.keys(raw || {}).forEach(function (k) { if (raw[k]) c[+k] = 1; }); return c; }
  function wagmiDaysAt(raw, b) { return wagmiFixOn(b) ? wagmiDaysNow(raw) : wagmiDays(raw); }
  function streakOf(w, addr, tip) { var c = wagmiDaysNow(w && w.wagmi && w.wagmi[addr]), ds = Object.keys(c).map(Number).sort(function (a, b) { return a - b; }), best = 0, run = 0, prev = null;
    ds.forEach(function (d) { run = prev != null && d === prev + 1 ? run + 1 : 1; prev = d; if (run > best) best = run; });
    var t = day(tip != null ? tip : w.tip), d = c[t] ? t : t - 1, cur = 0; while (c[d]) { cur++; d--; }
    return { current: cur, best: best, today: !!c[t], days: ds.length, last: prev, state: cur ? 'wagmi' : ds.length ? 'ngmi' : 'new' }; }
  /* Rumble off (Jake 2026-10-16): from ACTIVATE_RUMBLE_OFF_BLOCK a pet:rumble burn is not an entry (it still burns and feeds the community pet like
   * any stray burn). A rumble whose entries were made before the block still resolves normally at its seed block. Before the block: unchanged. */
  var ACTIVATE_RUMBLE_OFF_BLOCK = 971771; // tip 971,765 + 6 at push time (Jake approved 2026-10-16)
  function rumbleOff(b) { return b != null && b >= ACTIVATE_RUMBLE_OFF_BLOCK; }
  function weekOf(b) { return Math.floor(clock(b) / WEEK); }
  function seedBlockOfWeek(w) { return (w + 1) * WEEK; }
  function utf8Len(s) { return unescape(encodeURIComponent(s)).length; }

  // ---------------------------------------------------------------- species (13)
  var SPECIES13 = PetCore.SPECIES.filter(function (s) { return !s.community && s.id !== 'chad'; }).map(function (s) { return { id: s.id, label: s.label, w: s.w }; });
  SPECIES13.push({ id: 'nakamoto', label: 'Nakamoto', w: 5 });     // 13th hatchable species (rare-ish weight like KEVIN/Lenny)
  function pickSpecies(hex) { var tot = SPECIES13.reduce(function (a, s) { return a + s.w; }, 0), r = parseInt(hex.slice(0, 8), 16) % tot;
    for (var i = 0; i < SPECIES13.length; i++) { if (r < SPECIES13[i].w) return SPECIES13[i].id; r -= SPECIES13[i].w; } return SPECIES13[0].id; }
  /* Hatched Nakamoto: normal growth + breeding (Jake approved 2026-10-15). From ACTIVATE_NAKA_NORMAL_BLOCK a hatched (or bred) Nakamoto uses the
   * standard THRESHOLDS / MEAL_SIZES (its stage is recomputed from total care, so existing ones may jump stages) and can breed like any species
   * (child species by the normal 50/50 parent rule). Before the block: exactly the old 10x thresholds and 'Nakamoto cannot breed'.
   * The community pet (p.community) and WIZARD_THRESHOLDS are unaffected. b omitted => old behaviour (pre-activation). */
  var ACTIVATE_NAKA_NORMAL_BLOCK = 971659;  // Bitcoin tip 971,653 at 2026-10-15 21:55 CT + 6 (Jake approved)
  /* Nakamoto 1 in 777, always Legendary (Jake approved 2026-10-15, option D). From ACTIVATE_NAKA_777_BLOCK every hatch (single, dozen, case) first draws
   * sha(bh + id + 'XCPETS:v2:naka777') mod 777 == 0 -> Nakamoto; otherwise the species comes from the other 12 with their SPECIES13 weights (total 99).
   * A hatched Nakamoto is forced Legendary: tier, stats and every tier-weighted look come from the SAME seed rolled at tier 3 (exactly what a naturally
   * Legendary pet with that seed gets). A breed child whose species comes out Nakamoto is also forced Legendary (tier only; stats stay parent-derived).
   * Before the block: exactly the old 13-way pick (Nakamoto 5/104, any tier). Existing pets keep their tier. Community pet / Wizard untouched. */
  var ACTIVATE_NAKA_777_BLOCK = 971665;  // Bitcoin tip 971,659 at 2026-10-15 22:52 CT + 6 (Jake approved)
  var SPECIES12 = SPECIES13.filter(function (s) { return s.id !== 'nakamoto'; });
  function naka777(b) { return b != null && b >= ACTIVATE_NAKA_777_BLOCK; }
  function pickSpecies12(hex) { var tot = SPECIES12.reduce(function (a, s) { return a + s.w; }, 0), r = parseInt(hex.slice(0, 8), 16) % tot;
    for (var i = 0; i < SPECIES12.length; i++) { if (r < SPECIES12[i].w) return SPECIES12[i].id; r -= SPECIES12[i].w; } return SPECIES12[0].id; }
  /* Tier-gated species (Jake request 2026-10-15). From ACTIVATE_TIER_SPECIES_BLOCK a hatched egg that is not the 1-in-777 Nakamoto keeps its rolled tier
   * and picks its species from that tier's pool, seed sha(bh + id + 'XCPETS:v2:tierspecies'): a species is eligible when its unlock tier t <= the egg's tier,
   * weight w, x4 in its own unlock tier (the pre-v2 PetCore rule). Original 7 keep their pet-core unlock tiers; the v2 five are a PROPOSAL for Jake
   * (Peepo/Doge Common, Sarutobi/Lenny Uncommon, KEVIN Rare). Nakamoto is never in the pool. Before the block: unchanged. Existing pets are never re-tiered. */
  var ACTIVATE_TIER_SPECIES_BLOCK = 971669;  // Bitcoin tip 971,663 at 2026-10-15 23:18 CT + 6 (Jake approved)
  var TIER_UNLOCK = { chad: 0, pepe: 0, wojak: 0, chud: 0, bobo: 1, mumu: 1, snibby: 2, dodo: 3, peepo: 0, doge: 0, sarutobi: 1, lenny: 1, kevin: 2 };
  function tierSpeciesOn(b) { return b != null && b >= ACTIVATE_TIER_SPECIES_BLOCK; }
  /* Legendary boost (Jake approved 2026-10-16): from ACTIVATE_LEG_BOOST_BLOCK the Legendary-tier pool uses weights x LEG_SCALE and
   * KEVIN, Sarutobi and Lenny get LEG_BOOST_W each instead of 5 x LEG_SCALE, so P(Legendary X) = 0.03 x 776/777 x 66112/1338336 ~= 1.14999 x (1/777)
   * (~1 in 676 each) and Nakamoto (1 in 777) is the rarest Legendary again. Tier odds, the 777 check and the Common/Uncommon/Rare pools are
   * unchanged; the other Legendary species renormalize slightly. Before the block: exactly the old pool. */
  var ACTIVATE_LEG_BOOST_BLOCK = 971771; // tip 971,765 + 6 at push time (Jake approved 2026-10-16)
  var LEG_SCALE = 10000, LEG_BOOST_W = { kevin: 66112, sarutobi: 66112, lenny: 66112 };
  function legBoostOn(b) { return b != null && b >= ACTIVATE_LEG_BOOST_BLOCK; }
  function tierPool(tierIdx, b) { var boost = tierIdx === 3 && legBoostOn(b); return SPECIES12.concat(rareEggsOn(b) ? [{id:'chad',label:'Chad',w:8}] : []).filter(function (s) { return TIER_UNLOCK[s.id] <= tierIdx; })
    .map(function (s) { var w = s.w * (TIER_UNLOCK[s.id] === tierIdx ? 4 : 1); if (boost) w = LEG_BOOST_W[s.id] || w * LEG_SCALE; return { id: s.id, label: s.label, w: w }; }); }
  function pickTierSpecies(hex, tierIdx, b) { var P = tierPool(tierIdx, b), tot = P.reduce(function (a, s) { return a + s.w; }, 0), r = parseInt(hex.slice(0, 8), 16) % tot;
    for (var i = 0; i < P.length; i++) { if (r < P[i].w) return P[i].id; r -= P[i].w; } return P[0].id; }
  /* Relabel (Jake request 2026-10-15): from ACTIVATE_TIER_SPECIES_BLOCK every existing pet whose species is below its lowest allowed tier
   * (TIER_UNLOCK; Nakamoto = Legendary, incl. pre-777 hatched Nakamotos) keeps its species but is raised to that tier, once, the first time replay
   * reaches the block (before that block's burns). Stats get the tier bonus difference (PetCore TIERS statBonus 0/3/6/10); looks are kept (every
   * trait rolled at a lower tier is still valid at a higher one); v2 gear slots do not depend on tier. Hybrids and the community pet are untouched.
   * Bred children from the block are floored the same way. Nothing changes before the block, so replays/port-check at the cutoff are identical. */
  function minTierOf(species) { return species === 'nakamoto' ? 3 : (TIER_UNLOCK[species] != null ? TIER_UNLOCK[species] : 0); }
  function raiseTier(o, statsKey) { var m = minTierOf(o.species); if (o.tier == null || o.tier >= m) return null;
    var d = PetCore.TIERS[m].statBonus - PetCore.TIERS[o.tier].statBonus, from = o.tier; Object.keys(o[statsKey]).forEach(function (k) { o[statsKey][k] += d; }); o.tier = m; return { from: from, to: m, bonus: d }; }
  function relabelTiers(w, b) { if (w.tierRelabeled || !tierSpeciesOn(b)) return; w.tierRelabeled = b;
    w.pets.forEach(function (p) { if (p.community || p.hybrid || (p.art && p.art.hybrid)) return; var r = raiseTier(p, 'stats'); if (!r) return;
      if (p.art) { p.art.tierIndex = p.tier; p.art.tier = PetCore.TIERS[p.tier].id; } p.relabeled = { block: b, from: r.from, to: r.to, bonus: r.bonus }; }); }
  /* WIZARD FIXED TIER (owner Oct 20 2026 6:48 PM CT: "all nakas were legendary... lets just knock him down 1 tier"). From ACTIVATE_WIZ_TIER_BLOCK
   * every player Bitcoin Wizard is exactly WIZ_FIXED_TIER = 2 (Rare), one below Nakamoto's fixed Legendary, mirroring the Nakamoto rule:
   * (1) new Wizard eggs (1-in-777 hatch slot, grants) come out Rare (wizardArt: same seed, tier set, stat bonus difference applied);
   * (2) a pure Wizard breed child is Rare (Wizards can't breed yet; hybrids keep their bred tier, like Nakamoto hybrids);
   * (3) every existing player Wizard is set to Rare ONCE when replay first reaches the block (before that block's burns), stats get the
   *     PetCore tier bonus difference (min 1), looks kept, like the 971,669 Nakamoto relabel. Community pet and hybrids untouched. Before: unchanged. */
  var ACTIVATE_WIZ_TIER_BLOCK = 972399;  // Bitcoin tip 972,393 + 6 at build time (Oct 20 2026 ~6:50 PM CT)
  var WIZ_FIXED_TIER = 2;
  function wizTierOn(b) { return ACTIVATE_WIZ_TIER_BLOCK != null && b != null && b >= ACTIVATE_WIZ_TIER_BLOCK; }
  function setWizTier(o, statsKey, to) { var m = to != null ? to : WIZ_FIXED_TIER; if (o.tier == null || o.tier === m) return null;
    var d = PetCore.TIERS[m].statBonus - PetCore.TIERS[o.tier].statBonus, from = o.tier; Object.keys(o[statsKey]).forEach(function (k) { o[statsKey][k] = Math.max(1, o[statsKey][k] + d); }); o.tier = m; return { from: from, to: m, bonus: d }; }
  function wizTierRelabel(w, b) { if (w.wizTierRelabeled || !wizTierOn(b)) return; w.wizTierRelabeled = ACTIVATE_WIZ_TIER_BLOCK;
    w.pets.forEach(function (p) { if (p.community || p.hybrid || (p.art && p.art.hybrid) || p.species !== 'wizard') return; var r = setWizTier(p, 'stats'); if (!r) return;
      if (p.art) { p.art.tierIndex = p.tier; p.art.tier = PetCore.TIERS[p.tier].id; } p.wizTier = { block: ACTIVATE_WIZ_TIER_BLOCK, from: r.from, to: r.to, bonus: r.bonus }; }); }
  /* WIZARD RARE-AND-UP (owner Oct 20 2026 7:43 PM CT: "some wizards should be legendary too, rare and legendary. the player prize wizards should be
   * legendary. so you can roll wizard rare and up"). Supersedes the fixed-Rare rule from ACTIVATE_WIZ_TIER2_BLOCK:
   * (1) granted/prize Wizards (priorityGrant, top3Grant: #16822, #17543, #17544, #17545) are Legendary;
   * (2) egg-rolled Wizards roll Rare or Legendary (the tier ladder tops out at Legendary; Mythic is a stage, not a tier). Odds = the normal egg
   *     ladder restricted to Rare and up: Rare 1000 : Legendary 300 (Rare 76.92%, Legendary 23.08%). Draw = sha(seed id + ':' + hatch block +
   *     'XCPETS:v2:wiztier') first 12 hex mod 1300 < 300 -> Legendary. Seed id = the egg's hatch seed (tx or tx:i = pet.hatchTx), deterministic.
   *     (The plain 3% Legendary floor-at-Rare roll was rejected: with Wizards at 1 in 777 eggs that is ~1 Legendary Wizard per 26,000 eggs.)
   * (3) existing player Wizards are re-tiered ONCE when replay first reaches the block (stats get the tier bonus difference, looks kept);
   *     new Wizard eggs from the block use the roll; a pure Wizard breed child is floored at Rare. Hybrids and the community pet untouched. */
  var ACTIVATE_WIZ_TIER2_BLOCK = 972404;  // Bitcoin tip 972398 + 6 at build time (Oct 20 2026 ~7:55 PM CT)
  var WIZ_RARE_W = 1000, WIZ_LEG_W = 300;
  function wizTier2On(b) { return ACTIVATE_WIZ_TIER2_BLOCK != null && b != null && b >= ACTIVATE_WIZ_TIER2_BLOCK; }
  function wizRollTier(id, b) { return specialRollTier('wizard', id, b); } /* same salt + odds as before (now via the shared COMMUNITY-SPECIES TIER roll) */
  function wizTier2Relabel(w, b) { if (w.wizTier2Relabeled || !wizTier2On(b)) return; w.wizTier2Relabeled = ACTIVATE_WIZ_TIER2_BLOCK;
    w.pets.forEach(function (p) { if (p.community || p.hybrid || (p.art && p.art.hybrid) || p.species !== 'wizard') return;
      var to = (p.priorityGrant || p.top3Grant) ? 3 : wizRollTier(p.hatchTx, p.hatchBlock); var r = setWizTier(p, 'stats', to); if (!r) return;
      if (p.art) { p.art.tierIndex = p.tier; p.art.tier = PetCore.TIERS[p.tier].id; } p.wizTier2 = { block: ACTIVATE_WIZ_TIER2_BLOCK, from: r.from, to: r.to, bonus: r.bonus }; }); }
  /* COMMUNITY-SPECIES TIER (owner approved Oct 24 2026 ~4:16 AM CT): every community-pet species (Bitcoin Wizard, Lord Kek, FUNTRUMP, and any later
   * one: add it to SPECIAL_TIER) hatches only Rare or Legendary with ONE shared re-roll: sha(seed id + ':' + hatch block + salt) first 12 hex
   * mod (SPECIAL_RARE_W + SPECIAL_LEG_W) < SPECIAL_LEG_W -> Legendary (23.08%), else Rare (76.92%). Wizard and FUNTRUMP keep their exact old salts,
   * so their outcomes are unchanged. Nakamoto stays fixed Legendary (no new Nakamotos hatch). From ACTIVATE_SPECIAL_TIER_BLOCK: Lord Kek eggs use
   * the roll (kekArt) and a pure bred Lord Kek child is floored at Rare (breedOne). Existing pets keep their tier (no relabel). OFF while null. */
  var ACTIVATE_SPECIAL_TIER_BLOCK = 972912; // LIVE: tip 972906 + 6 (owner approved deploy Oct 24 2026 4:16 AM CT)
  var SPECIAL_RARE_W = 1000, SPECIAL_LEG_W = 300;
  var SPECIAL_TIER = { nakamoto: { fixed: 3 }, wizard: { salt: 'XCPETS:v2:wiztier' }, funtrump: { salt: 'XCPETS:v2:fttier' }, kek: { salt: 'XCPETS:v2:kektier' }, homer: { salt: 'XCPETS:v2:hptier' }, rabbit: { salt: 'XCPETS:v2:wrtier' }, groyper: { salt: 'XCPETS:v2:gptier' }, djpepe: { salt: 'XCPETS:v2:djtier' } }; /* homer = HOMER PEPE (PREVIEW, inert: no pet has species 'homer' until ACTIVATE_HOMER_BLOCK) */
  function specialTierOn(b) { return ACTIVATE_SPECIAL_TIER_BLOCK != null && b != null && b >= ACTIVATE_SPECIAL_TIER_BLOCK; }
  function isSpecialSpecies(sp) { return !!SPECIAL_TIER[sp]; }
  function specialRollTier(sp, id, b) { var R = SPECIAL_TIER[sp]; if (!R) return null; if (R.fixed != null) return R.fixed;
    return parseInt(sha(String(id) + ':' + b + R.salt).slice(0, 12), 16) % (SPECIAL_RARE_W + SPECIAL_LEG_W) < SPECIAL_LEG_W ? 3 : 2; }
  /** setArtTier(art, t): move a freshly generated egg to tier t (stats get the PetCore tier bonus difference, min 1; looks kept). */
  function setArtTier(art, t) { if (!PetCore.TIERS[t] || art.tierIndex === t) return art; var d = PetCore.TIERS[t].statBonus - PetCore.TIERS[art.tierIndex].statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = t; art.tier = PetCore.TIERS[t].id; return art; }
  var LEG_KEYS = ['tier', 'tierIndex', 'pattern', 'eyes', 'band', 'armor', 'cape', 'weapon', 'crown', 'baseStats'];
  /* NO NEW NAKAMOTO (owner rule, approved for live Oct 20 2026 8:45 AM CT): "The Nakamoto egg gets replaced by the wizard eggs ... no Nakamoto will
   * ever be hatched again." From ACTIVATE_NO_NAKA_BLOCK the same 1-in-777 draw (sha(bh + id + 'XCPETS:v2:naka777') mod 777 == 0, single hatch + packs)
   * gives a player Bitcoin Wizard (wizardArt: normal egg roll, species 'wizard', normal pet growth) instead of Nakamoto. Existing Nakamotos are kept.
   * Breeding is NOT changed by this rule. Before the block: unchanged. */
  var ACTIVATE_NO_NAKA_BLOCK = 972338;  // Bitcoin tip 972,332 + 6 at build time (Oct 20 2026 ~8:50 AM CT)
  function noNakaOn(b) { return b != null && b >= ACTIVATE_NO_NAKA_BLOCK; }
  /* WIZARD EGG PRIORITY GRANT (owner approved Oct 20 2026 ~4:35 PM CT): recorded pet:hatchwiz burns made before the Wizard egg existed
   * (rejected as community food at the time; list = design/wizard-egg-priority.json) are honoured ONCE at ACTIVATE_WIZ_PRIORITY_BLOCK.
   * Each grant = one player Bitcoin Wizard for the burner, art = wizardArt(hash of the burn's block, burn tx, burn block) exactly like the
   * pet:hatchwiz rule (rolled tier, WIZ_EGG_TIER), born at the gate block with hatch care. Only listed txs that are in the replayed burns and
   * were rejected get a pet. From the same block pet:hatchwiz is CLOSED (rejected like an unknown tag): the Wizard is roll-only (1 in 777). Pet ids are taken in list order before any other burn at/after the gate. No public egg buy is enabled. */
  var ACTIVATE_WIZ_PRIORITY_BLOCK = 972387;  // Bitcoin tip 972,381 + 6 at build time (Oct 20 2026 ~4:37 PM CT)
  var WIZ_PRIORITY = [ /* [tx, address, block, block hash] */
    ['7b82b46bd74b85b4da47f47ce7b7388173e77a92008d24691e01fcff3298dab0', 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', 972251, '0000000000000000000086415853c8ad3426118653b976c5ca094b4965a267da'] ];
  function grantWizPriority(w, b) { if (w.wizPriorityGranted || b == null || b < ACTIVATE_WIZ_PRIORITY_BLOCK) return; w.wizPriorityGranted = ACTIVATE_WIZ_PRIORITY_BLOCK;
    WIZ_PRIORITY.forEach(function (g) { var rej = w.log.some(function (l) { return l.tx === g[0] && l.kind === 'rejected'; }); if (!rej) return;
      var p = mk(w, g[1], wizardArt(g[3], g[0], g[2]), ACTIVATE_WIZ_PRIORITY_BLOCK, COSTS.hatch, g[0]); p.priorityGrant = { tx: g[0], block: g[2] };
      w.log.push({ block: ACTIVATE_WIZ_PRIORITY_BLOCK, tx: g[0], kind: 'hatch', msg: 'priority Wizard egg: hatched #' + p.id + ' Bitcoin Wizard (honours pet:hatchwiz burn at block ' + g[2] + ')', petId: p.id }); }); }
  /* TOP-3 BURNER WIZARD GRANT (owner approved Oct 20 2026 4:51 PM CT): one player Bitcoin Wizard each to the top 3 wallets by total XCPETS
   * destroyed all time, ranked as of cutoff block 972,381 (inclusive; api.xcp.fun destructions, 885 valid burns). Addresses hardcoded (not re-ranked
   * in replay). Given ONCE at ACTIVATE_TOP3_WIZ_BLOCK, after the priority grant; art = wizardArt(hash of block 972,381, 'XCPETS:top3wiz:'+rank, 972381)
   * = rolled tier like the priority grant; born at the gate with hatch care; ids in rank order before any other burn at/after the gate. */
  var ACTIVATE_TOP3_WIZ_BLOCK = 972389;  // Bitcoin tip 972,383 + 6 at build time (Oct 20 2026 ~4:58 PM CT)
  var TOP3_CUTOFF = [972381, '0000000000000000000121ce41b04ea7a5aee55229f4dfa976a6b1a8da216d8e'];
  var TOP3_WIZ = [ /* [rank, address, XCPETS burned to cutoff] */
    [1, 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n', 2844920],
    [2, 'bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd', 1720314],
    [3, 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', 1202049] ];
  function grantTop3Wiz(w, b) { if (w.top3WizGranted || b == null || b < ACTIVATE_TOP3_WIZ_BLOCK) return; w.top3WizGranted = ACTIVATE_TOP3_WIZ_BLOCK;
    TOP3_WIZ.forEach(function (g) { var seed = 'XCPETS:top3wiz:' + g[0];
      var p = mk(w, g[1], wizardArt(TOP3_CUTOFF[1], seed, TOP3_CUTOFF[0]), ACTIVATE_TOP3_WIZ_BLOCK, COSTS.hatch, seed); p.top3Grant = { rank: g[0], cutoff: TOP3_CUTOFF[0] };
      w.log.push({ block: ACTIVATE_TOP3_WIZ_BLOCK, tx: seed, kind: 'hatch', msg: 'top-3 burner reward: hatched #' + p.id + ' Bitcoin Wizard (rank ' + g[0] + ' by XCPETS burned to block ' + TOP3_CUTOFF[0] + ')', petId: p.id }); }); }
  /* BURN LORDS (owner decision Oct 24 2026, PREVIEW branch burn-lords): ONE-TIME grant. Each of the top 5 all-time burner wallets gets ONE free
   * Legendary Lord Kek + Bitcoin Wizard hybrid, a 'Burn Lord edition' (1 of 5 through 5 of 5) that breeding can never make.
   *   Ranking: w.burnedBy (the same totals the Rankings 'Top burners' board and walletBurned use: every valid burn, all actions) frozen at the END
   *     of BURN_LORDS_SNAPSHOT_BLOCK = 973,300 (owner, Oct 24 2026 ~6:55 PM CT; tip was 972,992): burns in 973,300 count, later ones never do.
   *   Grant: at the first processed block >= 973,301 (the first burn row after the snapshot, or the tip once it passes 973,300).
   *   Tie-break (deterministic): higher total first; equal totals -> the wallet whose FIRST burn came earlier in chain order (burnedBy key
   *     insertion order = first valid burn row); still equal -> address string ascending.
   *   Pet: G = that grant block, gh = its block hash (waits until the hash is known; ranking already frozen). Body: always the blue Wikek
   *     (see BURN LORD LOOK below); plan from hybridPlan0(sha(gh + 'XCPETS:burnlords:' + rank), key),
   *     art seed = same hash; tier forced to Legendary (3) with the tier stat bonus difference; born at G with hatch care; ids in rank order.
   *   p.burnLord = { n, of: 5, rank, total, gate: snapshot block }: permanent edition flag, no sprite effect (fire aura removed Oct 27, 2026; crown + gold frame removed Oct 26, 2026); shown by chips/badges only
   *     and the 'Burn Lord' badge; breedOne never copies it, so offspring never get it. w.burnLordsGranted makes it fire once: exactly 5 pets ever. */
  var BURN_LORDS_SNAPSHOT_BLOCK = 973300, BURN_LORDS_N = 5; /* owner Oct 24 2026 10:15 PM CT: top 5 (was 3; tip 973008, before the snapshot, so replay unchanged) */
  function burnLordsRank(w) { var keys = Object.keys(w.burnedBy || {}), ix = {}; keys.forEach(function (a, i) { ix[a] = i; });
    return keys.filter(function (a) { return w.burnedBy[a] > 0; }).sort(function (a, b) { return (w.burnedBy[b] - w.burnedBy[a]) || (ix[a] - ix[b]) || (a < b ? -1 : a > b ? 1 : 0); })
      .slice(0, BURN_LORDS_N).map(function (a, i) { return { rank: i + 1, address: a, total: w.burnedBy[a] }; }); }
  /* BURN LORD LOOK (owner Oct 24 2026 7:08 PM CT: 'the FIRST preview', 7e0386b): every Burn Lord is Wikek (hyb:wizard:kek) in exactly the blue look of
   * Burn Lord 1 of 3 in that preview: Kek-shaped base recoloured with the Bitcoin Wizard colours (blue #2f6fe0 robe/body, gold accent) wearing the traded
   * Wizard hat (parts = [wizard hat], which replaces the nemes), so it reads as a blue Wizard body. No hash-picked flip; no lapis recolour. Eyes and the
   * feature slot, names and stat rolls still come from the block hash. */
  var BURN_LORD_KEY = 'hyb:wizard:kek';
  function burnLordArt(gh, rank, gate) { var seed = 'XCPETS:burnlords:' + rank, hex = sha(gh + seed), key = BURN_LORD_KEY;
    var art = PetCore.generate({ blockHash: gh, petId: seed, blockHeight: gate }), L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = 3; art.tier = L1.id;
    var plan = hybridPlan0(hex, key); plan.shape = 'kek'; plan.color = 'wizard'; plan.parts = [{ sp: 'wizard', part: 'hat' }];
    art.species = plan.shape; art.hybrid = plan; return { art: noBornShades(art), key: key, seed: seed }; }
  /* BURN LORD EGGS (owner Oct 25 2026 12:24-12:25 AM CT): every grant at the snapshot is an EGG (care 0 = stage 0, the same as a bred egg), not a hatched pet.
   * The winner hatches it the normal way (first meal), then it grows through every normal stage. The outcome is fixed: the art is locked at grant time.
   * Same edition numbering (Burn Lord n of 5). Granted eggs are unbreedable (breedable(): p.burnLord / p.supreme). Nothing fires before block 973,301, so
   * replay of all history is unchanged.
   * SUPREME EGGS (1 of 1 each, same block, same mechanism):
   *   Lord Kekamozard -> #1 all-time burner (rank 1 of burnLordsRank): the blue Lord Kek wizard (Kek body, Wizard colours, Wizard hat) + Nakamoto glasses.
   *   Don Kekamoto -> top XCPETS holder at block 973,300: FunTrump body in Kek colours with Nakamoto glasses. Holdings are Counterparty balances (not in
   *   replay), so the address is a constant like TOP3_WIZ: DON_KEKAMOTO_TO. CONFIRM it from the holder list at block 973,300 before merging. */
  var DON_KEKAMOTO_TO = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q'; /* G Money; confirm at the snapshot */
  var SUPREME = {
    archmage: { key: 'hyb3:nakamoto:wizard:kek', name: 'Lord Kekamozard', title: 'Burn Lord Supreme', shape: 'kek', color: 'wizard', featSp: 'nakamoto', parts: [{ sp: 'wizard', part: 'hat' }, { sp: 'nakamoto', part: 'glasses' }] },
    don: { key: 'hyb3:nakamoto:kek:funtrump', name: 'Don Kekamoto', title: 'Top Holder', shape: 'funtrump', color: 'kek', featSp: 'nakamoto', parts: [{ sp: 'nakamoto', part: 'glasses' }] } };
  function supremeArt(gh, id, gate) { var D = SUPREME[id], seed = 'XCPETS:supreme:' + id, hex = sha(gh + seed);
    var art = PetCore.generate({ blockHash: gh, petId: seed, blockHeight: gate }), L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = 3; art.tier = L1.id;
    var plan = hybridPlan0(hex, D.key); plan.shape = D.shape; plan.color = D.color; plan.featSp = D.featSp; plan.parts = D.parts.map(function (q) { return Object.assign({}, q); });
    art.species = plan.shape; art.hybrid = plan; art = noBornShades(art); art.defaultName = D.name; return { art: art, key: D.key, seed: seed }; }
  function grantBurnLords(w, b, hashes) { var S = BURN_LORDS_SNAPSHOT_BLOCK; if (S == null || w.burnLordsGranted || b == null || b <= S) return;
    if (!w.burnLordsSnap) w.burnLordsSnap = burnLordsRank(w); var G = b, gh = hashes && hashes[G]; if (!gh) return; w.burnLordsGranted = G;
    w.burnLordsSnap.forEach(function (g) { var a = burnLordArt(gh, g.rank, G), p = mk(w, g.address, a.art, G, 0, a.seed); p.species = a.key; p.hybrid = a.art.hybrid;
      p.burnLord = { n: g.rank, of: BURN_LORDS_N, rank: g.rank, total: Math.round(g.total * 100) / 100, gate: S, egg: true };
      w.log.push({ block: G, tx: a.seed, kind: 'hatch', msg: 'Burn Lords: egg #' + p.id + ' ' + hybridName(a.key) + ', Burn Lord ' + g.rank + ' of ' + BURN_LORDS_N + ' (rank ' + g.rank + ' by XCPETS burned to the end of block ' + S + '), feed it to hatch', petId: p.id }); });
    var top = w.burnLordsSnap[0], to = { archmage: top && top.address, don: DON_KEKAMOTO_TO };
    ['archmage', 'don'].forEach(function (id) { if (!to[id]) return; var a = supremeArt(gh, id, G), p = mk(w, to[id], a.art, G, 0, a.seed); p.species = a.key; p.hybrid = a.art.hybrid; p.name = SUPREME[id].name;
      p.supreme = { id: id, title: SUPREME[id].title, n: 1, of: 1, gate: S, egg: true }; if (id === 'archmage') p.supreme.total = Math.round(top.total * 100) / 100;
      w.log.push({ block: G, tx: a.seed, kind: 'hatch', msg: SUPREME[id].title + ': egg #' + p.id + ' ' + SUPREME[id].name + ' (1 of 1), feed it to hatch', petId: p.id }); }); }
  /* GRANT POWER BOOST (owner Oct 26 2026 ~7 PM CT): the 1-of-1 supreme prizes (Lord Kekamozard to the #1 burner, Don Kekamoto to the top holder)
   * get VERY VERY high power (total 155-160, above every other pet: live Legendary max was 141); every Burn Lord (1-5 of 5) gets VERY high power
   * (total 142-149, above every ordinary pet (141 at tip 973318) and below the supremes). RULE, not a one-off: from ACTIVATE_GRANT_POWER_BLOCK every pet with p.supreme / p.burnLord (the existing 7
   * and any later grant of the same kind) is raised once to its target. Target = lo + sha('XCPETS:grantpower:' + id + ':' + hatchTx) mod span.
   * The stats are scaled by ONE common ratio (each pet keeps its own shape), with a per-stat cap: Burn Lords keep the normal Legendary max of 30;
   * supremes ONLY get a raised cap of 34 (150-160 cannot fit under 30 x 5 = 150). A stat that would pass the cap is pinned there and the rest re-scaled.
   * Stats never go down. Rarity, art, names, ids and all other pets are untouched. Flag: p.grantPower = { block, from, to }. OFF while null. */
  var ACTIVATE_GRANT_POWER_BLOCK = 973326; // chain tip 973320 (mempool.space; feed 973318) + 6, owner approved 8:22 PM CT Oct 26
  var GRANT_POWER = { supreme: { lo: 155, hi: 160, cap: 34 }, burnLord: { lo: 142, hi: 149, cap: 30 } }; /* owner Oct 26 2026 8:08 PM CT: Burn Lords above the best ordinary pet (141 at tip 973318) */
  function grantPowerOn(b) { return ACTIVATE_GRANT_POWER_BLOCK != null && b != null && b >= ACTIVATE_GRANT_POWER_BLOCK; }
  function grantPowerKind(p) { return p.supreme && (p.supreme.id === 'bo' || p.supreme.id === 'rarepigeon' || p.supreme.id === 'viking' || p.supreme.id === 'jacksonpepe' || p.supreme.id === 'orangedragon') ? null : p.supreme ? 'supreme' : p.burnLord ? 'burnLord' : null; }
  function grantPowerTarget(p) { var G = GRANT_POWER[grantPowerKind(p)]; return G.lo + parseInt(sha('XCPETS:grantpower:' + p.id + ':' + p.hatchTx).slice(0, 8), 16) % (G.hi - G.lo + 1); }
  function grantPowerScale(st, target, cap) { var K = PetCore.STAT_KEYS, out = {}, fixed = {}, i, k, cur = 0;
    K.forEach(function (k) { cur += st[k]; }); if (cur >= target) return null;
    K.forEach(function (k) { if (st[k] >= cap) { fixed[k] = st[k]; } }); /* already at / over the cap: keep */
    for (;;) { var rem = target, sf = 0, again = false; K.forEach(function (k) { if (k in fixed) rem -= fixed[k]; else sf += st[k]; });
      if (!sf) break; K.forEach(function (k) { if (!(k in fixed) && !again && st[k] * rem / sf >= cap) { fixed[k] = cap; again = true; } }); if (!again) break; }
    var rem2 = target, sf2 = 0, fr = []; K.forEach(function (k) { if (k in fixed) rem2 -= fixed[k]; else sf2 += st[k]; });
    K.forEach(function (k, j) { if (k in fixed) { out[k] = fixed[k]; return; } var v = sf2 ? st[k] * rem2 / sf2 : 0; out[k] = Math.max(st[k], Math.floor(v)); fr.push({ k: k, f: v - Math.floor(v), j: j }); });
    var left = target; K.forEach(function (k) { left -= out[k]; }); fr.sort(function (a, b) { return b.f - a.f || a.j - b.j; });
    for (i = 0; left > 0 && i < fr.length * 4; i++) { k = fr[i % fr.length].k; if (out[k] < cap) { out[k]++; left--; } }
    return out; }
  function grantPowerApply(p, b) { if (p.grantPower || !grantPowerKind(p)) return false; var G = GRANT_POWER[grantPowerKind(p)], to = grantPowerTarget(p), from = petPower(p);
    var n = grantPowerScale(p.stats, to, G.cap); if (!n) return false; PetCore.STAT_KEYS.forEach(function (k) { p.stats[k] = n[k]; });
    p.grantPower = { block: b, from: from, to: petPower(p) }; return true; }
  /* scans each pet once (index into w.pets), so later grants of the same kind are boosted at the block they appear */
  function grantPowerSweep(w, b) { if (!grantPowerOn(b)) return; var i = w.grantPowerScan || 0;
    for (; i < w.pets.length; i++) grantPowerApply(w.pets[i], b); w.grantPowerScan = i; }
  /* BO JACKSON 1 of 1 (owner Oct 26 2026 ~9:40 PM CT): one egg granted at ACTIVATE_BO_BLOCK to BO_TO, the same way as Don Kekamoto / Lord Kekamozard
   * (mk egg, care 0, Legendary, p.supreme 1 of 1, fixed look, info line 'Bo Knows'). Own species 'bojackson' drawn by ContestSprite from js/bo-sprite.js
   * (v3 art); babies are normal pets like contest babies. POWER (owner 9:44 PM CT): exactly BO_POWER = 134 total, NOT the 155-160 supreme band:
   * Bo is excluded from the grant power sweep; his gate-hash stats are scaled once at the grant (same grantPowerScale, cap 30) to hit 134.
   * Nothing fires before the gate, so replay of history is unchanged. GEAR (owner ~10:30 PM CT, just give to player): one of each Bo piece (V2Gear.BO_GEAR) goes into BO_TO's inventory at the grant, unworn
   * (Bo's power stays 134). Lookup-only items: never in a roll pool, never dropped, never granted to anyone else. */
  var ACTIVATE_BO_BLOCK = 973343; /* tip 973337 (mempool.space, Oct 26 2026 10:48 PM CT) + 6; was 973333 (passed before deploy) */
  var BO_TO = 'bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd', BO_POWER = 134;
  function boStats(st, target) { var K = PetCore.STAT_KEYS, cur = 0; K.forEach(function (k) { cur += st[k]; });
    if (cur < target) return grantPowerScale(st, target, 30);
    var out = {}; K.forEach(function (k) { out[k] = st[k]; }); for (var i = 0; cur > target && i < 1000; i++) { var k = K[i % K.length]; if (out[k] > 1) { out[k]--; cur--; } } return out; }
  function grantBo(w, b, hashes) { var G = ACTIVATE_BO_BLOCK; if (G == null || w.boGranted || b == null || b < G) return; var gh = hashes && hashes[G]; if (!gh) return; w.boGranted = G;
    var seed = 'XCPETS:supreme:bo', art = PetCore.generate({ blockHash: gh, petId: seed, blockHeight: G }), L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = 3; art.tier = L1.id; art.species = 'bojackson'; art.defaultName = 'Bo Jackson';
    art = noBornShades(art); var p = mk(w, BO_TO, art, G, 0, seed); p.species = 'bojackson'; p.name = 'Bo Jackson';
    var n = boStats(p.stats, BO_POWER); if (n) PetCore.STAT_KEYS.forEach(function (k) { p.stats[k] = n[k]; });
    p.supreme = { id: 'bo', title: 'Bo Knows', n: 1, of: 1, gate: G, egg: true };
    (V2Gear.BO_GEAR || []).forEach(function (x) { if (BY_ID[x[0]]) newItem(w, BY_ID[x[0]], BO_TO, 'bo'); });
    w.log.push({ block: G, tx: seed, kind: 'hatch', msg: 'Bo Knows: egg #' + p.id + ' Bo Jackson (1 of 1), feed it to hatch', petId: p.id }); }
  /* RAREPIGEON 1 of 1 (owner Oct 26 2026 ~10:54 PM CT, branch rarepigeon-1of1): modeled exactly on Bo. One Legendary egg granted at ACTIVATE_RP_BLOCK
   * (null = OFF until the owner sets the gate) to RP_TO; own species 'rarepigeon' drawn by ContestSprite from js/rarepigeon-sprite.js; name 'Rarepigeon';
   * POWER exactly RP_POWER = 142 (excluded from the grant power sweep, scaled once like Bo). GEAR: one of each V2Gear.RP_GEAR piece into RP_TO's
   * inventory, unworn; lookup-only, never in a roll pool, never dropped. Babies: partner's species + art.rpMark (teal neck sheen, looks only, every generation). */
  /* COMMUNITY RAISER PRIZES (owner Nov 23 2026 'yes thats cool' + 'lets do something like that for future community pets too', branch wr-raisers, PREVIEW).
   * When a community pet in COMMUNITY_HANDOFF reaches Mythic (w[H.rec], set by the burn that takes its care to the Mythic target), every wallet whose burns
   * fed it at least RAISER_MIN XCPETS (w[H.rec].by) gets one RAISER_PRIZES[H.id].all piece and the RAISER_TOP biggest raisers (amount desc, then address)
   * also get one .top piece. Unworn, in the stash, lookup-only (never rolled or dropped). Granted once per pet (w.raiserGrants[H.id]), at the first block
   * sweep after its Mythic burn, only when that Mythic block is at or after ACTIVATE_RAISERS_BLOCK. A future pet = a new handoff entry + a RAISER_PRIZES
   * entry + its two maps in V2Gear.WR_RAISER_GEAR. null = OFF: nothing is granted, replay is SAME. */
  var ACTIVATE_RAISERS_BLOCK = 977450, RAISER_MIN = 69, RAISER_TOP = 3; // LIVE: owner approved Nov 23 2026 ("merge all", ~7:26 PM CT); 977,450 is ahead of the tip and far before the White Rabbit's Mythic (55%)
  var RAISER_PRIZES = { rabbit: { all: 'wr-golden-carrot', top: 'wr-mad-hatter' }, groyper: { all: 'gp-cocoa-mug', top: 'gp-lily-crown' } }; /* groyper: PREVIEW, only reachable once w.groyperMythic exists (gate null) */
  function raisersOn() { return ACTIVATE_RAISERS_BLOCK != null; }
  function raiserList(M) { return Object.keys((M && M.by) || {}).filter(function (a) { return M.by[a] + 1e-9 >= RAISER_MIN; }).sort(function (x, y) { return M.by[y] - M.by[x] || (x < y ? -1 : 1); }); }
  function grantRaisers(w, b) { if (!raisersOn() || b == null) return;
    COMMUNITY_HANDOFF.forEach(function (H) { var M = w[H.rec], P = RAISER_PRIZES[H.id]; if (!M || !P || M.block < ACTIVATE_RAISERS_BLOCK || b < M.block) return;
      var G = w.raiserGrants || (w.raiserGrants = {}); if (G[H.id]) return;
      var who = raiserList(M), A = BY_ID[P.all], T = BY_ID[P.top]; G[H.id] = { block: M.block, n: who.length, top: who.slice(0, RAISER_TOP) };
      who.forEach(function (a, i) { if (A) newItem(w, A, a, 'raiser'); if (T && i < RAISER_TOP) newItem(w, T, a, 'raiser-top'); });
      w.log.push({ block: M.block, tx: 'XCPETS:raisers:' + H.id, kind: 'grant', msg: H.name + ' raisers: ' + who.length + ' wallets got ' + (A ? A.label : '?') + ', the top ' + Math.min(RAISER_TOP, who.length) + ' also got ' + (T ? T.label : '?') }); }); }
  var ACTIVATE_RP_BLOCK = 973345; /* tip 973339 (mempool.space, Oct 26 2026 11:20 PM CT) + 6 */
  var RP_TO = 'bc1qfgqx0q3ptr6gfy38kn5ehs4dzfg06y7up328e0', RP_POWER = 142;
  /* SUPREME LINEAGE (branch supreme-lineage, PROPOSAL for the owner, Oct 31 2026 9:08 AM CT: "Hybrids of one of ones"). NOT ACTIVE: null = replay SAME.
   * LOOKS ONLY (no stat, tier, power or gear change). Applies to a baby when at least one parent is a 1 of 1 (isOneOfOne):
   *  1. KEEP KEK: if BOTH parents have a root in SUPREME_KEEP_ROOTS (Kek) and the rolled hybrid dropped it, it replaces a root the parents do NOT share
   *     (own stream 'XCPETS:v2:supreme-lineage:species:' + hash). 2-way stays 2-way, 3-way stays 3-way.
   *  2. ONE GUARANTEED SIGNATURE: one piece of a Supreme parent's curated look (SUPREME[id].parts: Wizard hat, Nakamoto glasses; plus that parent's
   *     non-classic eyes: laser / star) that the baby does not already show, drawn from stream 'XCPETS:v2:supreme-lineage:sig:' + hash. Parts go through
   *     partsFor(body) like any hybrid part (a piece the body cannot wear is skipped); eyes always fit. Bo / Rarepigeon keep their own marks (boMark / rpMark).
   *  (The gold CROWN MARK of the first proposal is GONE: owner Oct 31 2026 9:48 AM CT "Crown goes". No art.supremeMark is ever set, so the pigeon tuft shows.) */
  var ACTIVATE_SUPREME_LINEAGE_BLOCK = 974007; /* LIVE: owner approved Oct 31 2026 [pt2443u]; tip 974001 (api.counterparty.io) + 6 */
  var SUPREME_KEEP_ROOTS = { kek: 1 };
  /* PIGEON + BO LOOKS (branch supreme-lineage, owner Oct 31 2026 'Needs more pigeon in them'; proposal, LOOKS ONLY): a baby of Rarepigeon or Bo Jackson,
   * and every later generation of that line, gets art.rpLook / art.boLook (drawn by V2Render: rpLook = iridescent pigeon collar + barred rock-pigeon
   * wings + red pigeon feet; boLook = thick eye black with a contrast rim + Bo's black #34 jersey patch). No stats, rolls, names or species change.
   * null = OFF: breed() never sets the fields, so replay is SAME. */
  var ACTIVATE_ONEOFONE_LOOKS_BLOCK = 974007; /* LIVE: owner approved Oct 31 2026 [pt2443u]; tip 974001 + 6 */
  /* RARE HYBRID TIERS (branch lineage-tiers, owner Oct 31 2026 9:48 AM CT "build all"; spec previews/rare-tiers/REPORT.md). PREVIEW, NOT ACTIVE: null = OFF,
   * breed() never sets art.rareTier, so replay is SAME. LOOKS ONLY: no stat, tier, power, name or species change. Each roll has its OWN stream
   * ('XCPETS:v2:<tier>:' + breed hash), so the hybrid, part, twin, mutation, hidden and LegMix draws do not move. ONE mark per pet, by priority
   * RARE_TIER_ORDER (first that holds wins); no retro marks (only babies bred at/after the gate). Marks are drawn by V2Render rareTierFrames.
   *   seraph   : God x God (both parents resurrected before the breed) that gives a hybrid. No roll.
   *   dynast   : both parents trace (within 3 generations, the parent itself counts) to two DIFFERENT 1-of-1s (Kekamozard, Kekamoto, Bo, Rarepigeon), child is a hybrid, then 1 in 3.
   *              Look: the Ancestor Channel, an 8-frame loop: ancestor A's power on frames 0-3, B's on 4-7 (art.dynast = [a, b]).
   *   chimera  : both parents 3-way hybrids with disjoint roots, child a hybrid, then 1 in 25.
   *   gravekin : both parents have a cemetery record (won a Zombie Hunt, or a parent or grandparent rose as a zombie), child a hybrid, then 1 in 5.
   *   heirloom : both parents pure-bred >= 2 generations deep (parent + all 4 grandparents' breeds from same-species parents), the two lines
   *              different species, child a hybrid, then 1 in 8.
   *   gemini   : twins that are BOTH hybrids, one 1 in 5 roll for the pair (both get it; twin A side 'A', twin B side 'B'), unless a twin already has a tier. */
  var ACTIVATE_HYBRID_FIX_BLOCK = 974007; /* <<< HYBRID ART FIXES (audit Oct 31): LIVE, owner approved Oct 31 2026 [pt2443u]; tip 974001 + 6. Breed-time only: plan.fix / kid.lookFix are written on NEW pets, old pets keep their pixels */
  function hybridFixOn(b) { return ACTIVATE_HYBRID_FIX_BLOCK != null && b != null && b >= ACTIVATE_HYBRID_FIX_BLOCK; }
  function HFX(art) { return !!(art && art.hybrid && art.hybrid.fix); }
  var ACTIVATE_RARE_TIERS_BLOCK = 974007; /* LIVE: owner approved Oct 31 2026 [pt2443u]; tip 974001 + 6 */
  var RARE_TIER_ORDER = ['seraph', 'dynast', 'chimera', 'gravekin', 'heirloom', 'gemini'], RARE_TIER_1_IN = { seraph: 1, dynast: 3, chimera: 25, gravekin: 5, heirloom: 8, gemini: 5 };
  var RARE_TIER_LABEL = { seraph: 'Seraph', dynast: 'Dynast', chimera: 'Chimera', gravekin: 'Gravekin', heirloom: 'Heirloom', gemini: 'Gemini' };
  function rareTiersOn(b) { return ACTIVATE_RARE_TIERS_BLOCK != null && b != null && b >= ACTIVATE_RARE_TIERS_BLOCK; }
  function rtRoll(t, hex) { var n = RARE_TIER_1_IN[t]; if (n == null) return false; return n <= 1 || stream('XCPETS:v2:' + t + ':' + hex)() % n === 0; }
  function rtRoots(P) { return P && P.hybrid && P.hybrid.roots ? P.hybrid.roots : isHybrid(P && P.species) ? hybridRoots(P.species) : [P && P.species]; }
  function rtParents(w, P) { return P && P.parents && P.parents.length === 2 && w && w.byId ? [w.byId[P.parents[0]], w.byId[P.parents[1]]] : null; }
  function rtPureDepth(w, P, d) { var q = rtParents(w, P); if (!q || !q[0] || !q[1] || isHybrid(P.species) || q[0].species !== P.species || q[1].species !== P.species || (d || 0) > 40) return 0;
    return 1 + Math.min(rtPureDepth(w, q[0], (d || 0) + 1), rtPureDepth(w, q[1], (d || 0) + 1)); }
  function rtRose(Q) { return !!(Q && (Q.zombie || (Q.zPast && Q.zPast.length))); }
  function rtCemRecord(w, P, b) { if (!P) return false; var hunts = (w && w.cem && w.cem.hunts) || [];
    if (hunts.some(function (h) { return h.hunter === P.id && h.won && (h.block == null || h.block <= b); })) return true;
    var q = rtParents(w, P) || []; return q.some(function (Q) { return rtRose(Q) || (rtParents(w, Q) || []).some(rtRose); }); }
  var DYNAST_OF_SUPREME = { archmage: 'kekamozard', don: 'kekamoto' }, DYNAST_OF_SPECIES = { bojackson: 'bo', rarepigeon: 'rarepigeon' }, DYNAST_KEYS = ['kekamozard', 'kekamoto', 'bo', 'rarepigeon'];
  function dynKey(P) { if (!P) return null; if (P.supreme && P.supreme.of === 1 && DYNAST_OF_SUPREME[P.supreme.id]) return DYNAST_OF_SUPREME[P.supreme.id]; return DYNAST_OF_SPECIES[P.species] || null; }
  function dynAnc(w, P) { var out = {}, seen = {}; (function walk(Q, d) { if (!Q || d > 3 || seen[Q.id + ':' + d]) return; seen[Q.id + ':' + d] = 1; var k = dynKey(Q); if (k) out[k] = 1; (rtParents(w, Q) || []).forEach(function (R) { walk(R, d + 1); }); })(P, 0);
    return DYNAST_KEYS.filter(function (k) { return out[k]; }); }
  function dynastPick(w, A, B, hex) { var da = dynAnc(w, A), db = dynAnc(w, B), pairs = []; da.forEach(function (a) { db.forEach(function (x) { if (a !== x) pairs.push([a, x]); }); }); if (!pairs.length) return null;
    return pairs[stream('XCPETS:v2:dynast-pick:' + hex)() % pairs.length].slice(); } /* deterministic: which two ancestors the channel shows */
  function rareTierOf(w, A, B, c, hex, b) { if (!c || !c.hybrid) return null; var ok = {
      seraph: function () { return isRes(A) && isRes(B); },
      dynast: function () { return !!dynastPick(w, A, B, hex); },
      chimera: function () { var ra = rtRoots(A), rb = rtRoots(B); return ra.length === 3 && rb.length === 3 && ra.every(function (x) { return rb.indexOf(x) < 0; }); },
      gravekin: function () { return rtCemRecord(w, A, b) && rtCemRecord(w, B, b); },
      heirloom: function () { return A.species !== B.species && rtPureDepth(w, A) >= 2 && rtPureDepth(w, B) >= 2; },
      gemini: function () { return false; } }; /* gemini is decided in breed() once both twins exist */
    for (var i = 0; i < RARE_TIER_ORDER.length; i++) { var t = RARE_TIER_ORDER[i]; if (ok[t]() && rtRoll(t, hex)) return t; } return null; }
  function oneOfOneLooksOn(b) { return ACTIVATE_ONEOFONE_LOOKS_BLOCK != null && b != null && b >= ACTIVATE_ONEOFONE_LOOKS_BLOCK; }
  function supremeLineageOn(b) { return ACTIVATE_SUPREME_LINEAGE_BLOCK != null && b != null && b >= ACTIVATE_SUPREME_LINEAGE_BLOCK; }
  function lineageRoots(P) { return isHybrid(P.species) ? hybridRoots(P.species) : [P.species]; }
  function supremeSigs(P) { var S = P && P.supreme && P.supreme.of === 1 && SUPREME[P.supreme.id]; if (!S) return []; var out = S.parts.map(function (q) { return { sp: q.sp, part: q.part }; });
    var e = P.art && (P.art.hybrid ? P.art.hybrid.eyes : P.art.eyes); if (e && e !== 'classic') out.push({ eyes: e }); return out; }
  function lineageSpecies(hex, A, B, c) { if (!c.hybrid) return; var ra = lineageRoots(A), rb = lineageRoots(B), r = hybridRoots(c.species).slice(), R = stream('XCPETS:v2:supreme-lineage:species:' + hex), moved = false;
    ra.filter(function (x) { return SUPREME_KEEP_ROOTS[x] && rb.indexOf(x) >= 0 && r.indexOf(x) < 0; }).forEach(function (k) {
      var cand = []; r.forEach(function (x, i) { if (!(ra.indexOf(x) >= 0 && rb.indexOf(x) >= 0)) cand.push(i); }); if (!cand.length) return; r[cand[R() % cand.length]] = k; moved = true; });
    if (moved) c.species = r.length === 3 ? hybrid3Key(r[0], r[1], r[2]) : hybridKey(r[0], r[1]); }
  function lineageLook(hex, A, B, art, b) { var plan = art.hybrid, sigs = [].concat(supremeSigs(A), supremeSigs(B)), R = stream('XCPETS:v2:supreme-lineage:sig:' + hex), seen = {};
    var pool = sigs.filter(function (q) { var k = q.eyes ? 'eyes:' + q.eyes : q.sp + ':' + q.part; if (seen[k]) return false; seen[k] = 1;
      if (q.eyes) return (plan ? plan.eyes : art.eyes) !== q.eyes;
      if (!plan || q.sp === plan.shape) return false; /* non-hybrid babies take eyes only; a body of that species already wears the piece natively */
      if ((plan.parts || []).some(function (x) { return x.sp === q.sp && x.part === q.part; })) return false;
      return partsFor(plan.shape, q.sp, b).some(function (d) { return d.id === q.part; }); });
    if (pool.length) { var q = pool[R() % pool.length]; if (q.eyes) { if (plan) plan.eyes = q.eyes; else art.eyes = q.eyes; } else { if (plan.fix && isEyePart(q)) plan.parts = (plan.parts || []).filter(function (x) { return !isEyePart(x); }); /* fix: the guaranteed signature wins the eye slot */ plan.parts = (plan.parts || []).concat([{ sp: q.sp, part: q.part }]); } art.supremeSig = q; } }
  function grantRp(w, b, hashes) { var G = ACTIVATE_RP_BLOCK; if (G == null || w.rpGranted || b == null || b < G) return; var gh = hashes && hashes[G]; if (!gh) return; w.rpGranted = G;
    var seed = 'XCPETS:supreme:rarepigeon', art = PetCore.generate({ blockHash: gh, petId: seed, blockHeight: G }), L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = 3; art.tier = L1.id; art.species = 'rarepigeon'; art.defaultName = 'Rarepigeon';
    art = noBornShades(art); var p = mk(w, RP_TO, art, G, 0, seed); p.species = 'rarepigeon'; p.name = 'Rarepigeon';
    var n = boStats(p.stats, RP_POWER); if (n) PetCore.STAT_KEYS.forEach(function (k) { p.stats[k] = n[k]; });
    p.supreme = { id: 'rarepigeon', title: 'The First Rare Pigeon', n: 1, of: 1, gate: G, egg: true };
    (V2Gear.RP_GEAR || []).forEach(function (x) { if (BY_ID[x[0]]) newItem(w, BY_ID[x[0]], RP_TO, 'rarepigeon'); });
    w.log.push({ block: G, tx: seed, kind: 'hatch', msg: 'The First Rare Pigeon: egg #' + p.id + ' Rarepigeon (1 of 1), feed it to hatch', petId: p.id }); }
  /* OLD HICKORY PEPE 1 of 1 (owner Nov 4 2026 [pt2867u] 'Its andrew Jackson as pepe. I need a 1 of 1 of that for Gmoney'; branch jackson-pepe-1of1, PREVIEW).
   * NOT ACTIVE: ACTIVATE_JP_BLOCK null = OFF, replay SAME. Same mechanism as Bo / Rarepigeon: one Legendary egg granted at the gate block to JP_TO
   * (GMONEY's wallet, the one that got the Wizard grants #16822 / #17545); pure replay rule (no burn, no issuance, no signature). Own species 'jacksonpepe'
   * drawn by ContestSprite from js/jackson-sprite.js (swept-back white hair, stern brow, rust cloak, high white collar; hickory cane from Elder, medal at Mythic).
   * No fire aura, no flame crown, no gold frame. POWER exactly JP_POWER (excluded from the grant power sweep, scaled once like Bo). No gear: his cane and medal are drawn on him.
   * Babies (owner decision Nov 4 2026, like the Viking): every baby with an Old-Hickory-line parent is a hybrid 'hyb:jacksonpepe:<partner root>' (jpChild) that keeps his
   * swept white hair (HYBRID_PARTS.jacksonpepe), never a second pure one; he is never the hybrid body, only the hair/colour donor. Go-live = a separate commit setting ACTIVATE_JP_BLOCK to tip + 6, only after owner approval. */
  var ACTIVATE_JP_BLOCK = 974635; // Counterparty tip 974629 (api.counterparty.io:4000 + api.unspendablelabs.com:4000 agree) + 6, owner 'Yes, put both grant eggs live' 11:38 PM CT Nov 4 2026
  function jpOn(b) { return ACTIVATE_JP_BLOCK != null && b != null && b >= ACTIVATE_JP_BLOCK; }
  /* jpChild: mirrors vikingChild (own stream). Gated by jpOn (null = OFF). */
  function jpChild(hex, A, B, c) { var ra = A ? hybridRoots(A.species) : [], rb = B ? hybridRoots(B.species) : []; if (ra.indexOf('jacksonpepe') < 0 && rb.indexOf('jacksonpepe') < 0) return;
    var r = hybridRoots(c.species); if (c.hybrid && r.indexOf('jacksonpepe') >= 0) return;
    var R = stream('XCPETS:v2:jacksonpepe:' + hex), pool = [];
    (isHybrid(c.species) ? r : []).concat(ra, rb).forEach(function (x) { if (x !== 'jacksonpepe' && pool.indexOf(x) < 0 && !isContestSp(x)) pool.push(x); });
    if (!pool.length) pool = isContestSp(c.species) || c.species === 'jacksonpepe' ? ['pepe'] : [c.species];
    if (isHybrid3(c.species)) { var i = R() % 3; r[i] = 'jacksonpepe'; c.species = hybrid3Key(r[0], r[1], r[2]); }
    else { var o = pool[R() % pool.length]; c.species = R() % 2 ? hybridKey('jacksonpepe', o) : hybridKey(o, 'jacksonpepe'); }
    c.hybrid = true; }
  var JP_TO = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', JP_POWER = 140, JP_NAME = 'Old Hickory Pepe', JP_TITLE = 'Old Hickory';
  function grantJp(w, b, hashes) { var G = ACTIVATE_JP_BLOCK; if (G == null || w.jpGranted || b == null || b < G) return; var gh = hashes && hashes[G]; if (!gh) return; w.jpGranted = G;
    var seed = 'XCPETS:supreme:jacksonpepe', art = PetCore.generate({ blockHash: gh, petId: seed, blockHeight: G }), L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = 3; art.tier = L1.id; art.species = 'jacksonpepe'; art.defaultName = JP_NAME;
    art = noBornShades(art); var p = mk(w, JP_TO, art, G, 0, seed); p.species = 'jacksonpepe'; p.name = JP_NAME;
    var n = boStats(p.stats, JP_POWER); if (n) PetCore.STAT_KEYS.forEach(function (k) { p.stats[k] = n[k]; });
    p.supreme = { id: 'jacksonpepe', title: JP_TITLE, n: 1, of: 1, gate: G, egg: true };
    w.log.push({ block: G, tx: seed, kind: 'hatch', msg: JP_TITLE + ': egg #' + p.id + ' ' + JP_NAME + ' (1 of 1), feed it to hatch', petId: p.id }); }
  /* VIKING 1 of 1 (owner Oct 31 2026, owner message "ok we have to make and give them a 1 of 1 Viking egg"; branch viking-1of1, PREVIEW). NOT ACTIVE: null = replay SAME.
   * One Legendary egg granted at ACTIVATE_VIKING_BLOCK to VIKING_TO (the wallet behind the pet:wagmi burn; the grant does not depend on that burn, it is a pure
   * replay rule: no burn, no issuance, no signature). Own species 'viking' drawn by VikingSprite (js/viking-sprite.js): steel horned helmet, braided ginger
   * beard, round shield, fur cloak, bearded axe (Elder+), frost runes at Mythic. No fire aura, no flame crown, no gold frame. Name VIKING_NAME, title
   * VIKING_TITLE. POWER exactly VIKING_POWER (excluded from the grant power sweep, scaled once like Bo / Rarepigeon). No gear: his axe and shield are drawn on him.
   * BABIES (gated by the same block): Viking is a real hybrid ROOT (not a contest species): every baby with a Viking-line parent comes out a Viking hybrid
   * ('hyb:viking:<partner root>' or a 3-way that keeps the viking root), so his horned helmet or braided beard (HYBRID_PARTS.viking) carries over.
   * Go-live = a separate commit setting ACTIVATE_VIKING_BLOCK to tip + 6, only after owner approval. */
  var ACTIVATE_VIKING_BLOCK = 974009; /* LIVE: owner approved Oct 31 2026 12:44 PM CT ('go ahead') [pt2456u]; tip 974003 + 6 */
  var VIKING_TO = '15dx2KbwKxppVjJYvXrK6pCwnQeqat71ZA', VIKING_POWER = 141, VIKING_NAME = 'Ragnar Kekbeard', VIKING_TITLE = 'The Last Viking';
  function vikingOn(b) { return ACTIVATE_VIKING_BLOCK != null && b != null && b >= ACTIVATE_VIKING_BLOCK; }
  function grantViking(w, b, hashes) { var G = ACTIVATE_VIKING_BLOCK; if (G == null || w.vikingGranted || b == null || b < G) return; var gh = hashes && hashes[G]; if (!gh) return; w.vikingGranted = G;
    var seed = 'XCPETS:supreme:viking', art = PetCore.generate({ blockHash: gh, petId: seed, blockHeight: G }), L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = 3; art.tier = L1.id; art.species = 'viking'; art.defaultName = VIKING_NAME;
    art = noBornShades(art); var p = mk(w, VIKING_TO, art, G, 0, seed); p.species = 'viking'; p.name = VIKING_NAME;
    var n = boStats(p.stats, VIKING_POWER); if (n) PetCore.STAT_KEYS.forEach(function (k) { p.stats[k] = n[k]; });
    p.supreme = { id: 'viking', title: VIKING_TITLE, n: 1, of: 1, gate: G, egg: true };
    w.log.push({ block: G, tx: seed, kind: 'hatch', msg: VIKING_TITLE + ': egg #' + p.id + ' ' + VIKING_NAME + ' (1 of 1), feed it to hatch', petId: p.id }); }
  /* ORANGE DRAGON 1 of 1 (owner Nov 4 2026, branch orange-dragon-1of1, LIVE from ACTIVATE_DRAGON_BLOCK 974644; burns before it replay SAME.
   * Recipient set (owner [pt2880u] 'Dragon addy'): DRAGON_TO = bc1qr0nfspwd75gdyurds0aplau74rf45qq8w7zvgy (valid bech32 P2WPKH). Built like the Viking: one
   * Legendary egg, pure replay rule (no burn, no issuance, no signature), own species 'orangedragon' drawn by DragonSprite (js/dragon-sprite.js): orange scaled
   * shell egg with horn nubs and a warm glow crack, baby dragon with cream belly, horn nubs, dramatic shaded bat wings. No fire aura, no flame crown, no gold
   * frame, no flame halo.
   * TODO before go-live (owner approval): power confirm, render/label wiring in v2-render.js + speciesLabel, a test, rules.html line, gate = tip + 6. */
  var ACTIVATE_DRAGON_BLOCK = 974644; // Counterparty tip 974638 (api.counterparty.io:4000 + api.unspendablelabs.com:4000 agree) + 6, owner 'Yes, put both grant eggs live' 11:38 PM CT Nov 4 2026
  var DRAGON_TO = 'bc1qr0nfspwd75gdyurds0aplau74rf45qq8w7zvgy', DRAGON_POWER = 141, DRAGON_NAME = 'Emberkek', DRAGON_TITLE = 'The Orange Dragon';
  function dragonOn(b) { return ACTIVATE_DRAGON_BLOCK != null && b != null && b >= ACTIVATE_DRAGON_BLOCK; }
  function grantDragon(w, b, hashes) { var G = ACTIVATE_DRAGON_BLOCK; if (G == null || w.dragonGranted || b == null || b < G) return; var gh = hashes && hashes[G]; if (!gh) return; w.dragonGranted = G;
    var seed = 'XCPETS:supreme:orangedragon', art = PetCore.generate({ blockHash: gh, petId: seed, blockHeight: G }), L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = 3; art.tier = L1.id; art.species = 'orangedragon'; art.defaultName = DRAGON_NAME;
    art = noBornShades(art); var p = mk(w, DRAGON_TO, art, G, 0, seed); p.species = 'orangedragon'; p.name = DRAGON_NAME;
    var n = boStats(p.stats, DRAGON_POWER); if (n) PetCore.STAT_KEYS.forEach(function (k) { p.stats[k] = n[k]; });
    p.supreme = { id: 'orangedragon', title: DRAGON_TITLE, n: 1, of: 1, gate: G, egg: true };
    w.log.push({ block: G, tx: seed, kind: 'hatch', msg: DRAGON_TITLE + ': egg #' + p.id + ' ' + DRAGON_NAME + ' (1 of 1), feed it to hatch', petId: p.id }); }
  /* vikingChild(hex, A, B, c): a baby with a Viking-line parent (the Viking or any pet with a viking root) keeps the viking root: a pure roll or a
   * hybrid that dropped it becomes a Viking hybrid with a root from the partner side (own stream, after every other draw). Gated by vikingOn. */
  function vikingRootsOf(P) { return P ? hybridRoots(P.species) : []; }
  function vikingChild(hex, A, B, c) { var ra = vikingRootsOf(A), rb = vikingRootsOf(B); if (ra.indexOf('viking') < 0 && rb.indexOf('viking') < 0) return;
    var r = hybridRoots(c.species); if (c.hybrid && r.indexOf('viking') >= 0) return;
    var R = stream('XCPETS:v2:viking:' + hex), pool = [];
    (isHybrid(c.species) ? r : []).concat(ra, rb).forEach(function (x) { if (x !== 'viking' && pool.indexOf(x) < 0) pool.push(x); });
    if (!pool.length) pool = ['pepe']; /* two Viking-only parents cannot happen (1 of 1); a safe default */
    if (isHybrid3(c.species)) { var i = R() % 3; r[i] = 'viking'; c.species = hybrid3Key(r[0], r[1], r[2]); }
    else { var o = pool[R() % pool.length]; c.species = R() % 2 ? hybridKey('viking', o) : hybridKey(o, 'viking'); }
    c.hybrid = true; }
  /* aspieChild(hex, A, B, c): ASPIE line (gated by aspieOn): a baby with an Aspie-line parent keeps the aspie root as a hybrid, never a pure Aspie
   * (the Meat Grinder is the only way to get one). Two Aspie-only parents: the other root is a random main species. Own stream, after every other draw. */
  function aspieChild(hex, A, B, c) { var ra = vikingRootsOf(A), rb = vikingRootsOf(B); if (ra.indexOf('aspie') < 0 && rb.indexOf('aspie') < 0) return;
    var r = hybridRoots(c.species); if (c.hybrid && isHybrid(c.species) && r.indexOf('aspie') >= 0) return;
    var R = stream('XCPETS:v2:aspie:' + hex), pool = [];
    (isHybrid(c.species) ? r : [c.species]).concat(ra, rb).forEach(function (x) { if (x !== 'aspie' && pool.indexOf(x) < 0) pool.push(x); });
    if (!pool.length) { var M = PetCore.SPECIES.map(function (x) { return x.id; }); pool = [M[R() % M.length]]; }
    if (isHybrid3(c.species)) { var i = R() % 3; r[i] = 'aspie'; c.species = hybrid3Key(r[0], r[1], r[2]); }
    else { var o = pool[R() % pool.length]; c.species = R() % 2 ? hybridKey('aspie', o) : hybridKey(o, 'aspie'); }
    c.hybrid = true; }
  /* dragonChild (owner decision Nov 4 2026: "babies ... should be hybrids like the Viking ... never a second pure one"): mirrors vikingChild.
   * A baby with an Orange-Dragon-line parent keeps the orangedragon root as a hybrid with a partner root (own stream). Gated by dragonOn (null = OFF). */
  function dragonChild(hex, A, B, c) { var ra = vikingRootsOf(A), rb = vikingRootsOf(B); if (ra.indexOf('orangedragon') < 0 && rb.indexOf('orangedragon') < 0) return;
    var r = hybridRoots(c.species); if (c.hybrid && r.indexOf('orangedragon') >= 0) return;
    var R = stream('XCPETS:v2:orangedragon:' + hex), pool = [];
    (isHybrid(c.species) ? r : []).concat(ra, rb).forEach(function (x) { if (x !== 'orangedragon' && pool.indexOf(x) < 0 && !isContestSp(x)) pool.push(x); });
    if (!pool.length) pool = ['pepe'];
    if (isHybrid3(c.species)) { var i = R() % 3; r[i] = 'orangedragon'; c.species = hybrid3Key(r[0], r[1], r[2]); }
    else { var o = pool[R() % pool.length]; c.species = R() % 2 ? hybridKey('orangedragon', o) : hybridKey(o, 'orangedragon'); }
    c.hybrid = true; }
  /* ===== GIVEAWAY EGG RULE (owner, Oct 25 2026, applies to EVERY grant / edition / giveaway egg now and in the future):
   * every giveaway pet must GROW (all stages Egg -> Mythic through the normal feed/care flow), BREED, FIGHT and HOLD THINGS (equip and carry
   * gear and items). Covered by tools/grant-egg-test.js: Burn Lords 1-5, Lord Kekamozard, Don Kekamoto and the three contest pets.
   * Old edition eggs were blocked from breeding ('edition egg pets cannot breed'); from ACTIVATE_GRANT_BREED_BLOCK they breed like any pet.
   * The edition / 1-of-1 flag (burnLord / supreme / contest) is NEVER inherited by a baby. ===== */
  /* ONE go-live block (owner Oct 25 2026): grant-pet breeding turns on at the SAME block as the contest eggs (ACTIVATE_CONTEST_EGGS_BLOCK). */
  function grantBreedOn(b) { return contestOn(b); }
  /* CONTEST EGGS (owner request Oct 25 2026 9:42 AM CT, DRAFT, branch contest-eggs): three 1-of-1 prize eggs for the meme contest that ends
   * Sat Oct 31 2026 midnight CT. Granted at ACTIVATE_CONTEST_EGGS_BLOCK as EGGS (care 0) to the winners in CONTEST_TO; winners feed them to hatch
   * through the normal hatch flow. Outcome is fixed (species, name, Legendary tier); stats from the gate hash like supremeArt. Drawn by
   * ContestSprite (js/contest-sprite.js), same 32x32 frame / stages / idle as the in-game sprites. Never the old Nakamoto or Wizard sprites. */
  var ACTIVATE_CONTEST_EGGS_BLOCK = 973091; /* LIVE Oct 25 2026 (tip 973085 tokenscan.io + 6): contest species + ContestSprite + grant-pet breeding */
  /* GRANT LATER (owner Oct 25 2026): winners are known only after the contest ends (end of Sat Oct 31 2026 = 12:00 AM CT Sun Nov 1), so the
   * eggs' rules go live first and the grant is a SECOND, later block: a small follow-up deploy sets CONTEST_TO (the 3 addresses) and
   * CONTEST_GRANT_BLOCK (>= that deploy's tip + 6). Grant fires once at CONTEST_GRANT_BLOCK (never before ACTIVATE_CONTEST_EGGS_BLOCK). */
  var CONTEST_GRANT_BLOCK = null;
  var CONTEST = {
    starlordkek: { place: 1, name: 'Star-Lord Kek', title: 'Meme Contest 1st Place' },
    gooby: { place: 2, name: 'Gooby', title: 'Meme Contest 2nd Place' },
    lukespam: { place: 3, name: 'Luke Spam Junior', title: 'Meme Contest 3rd Place' } };
  var CONTEST_TO = { starlordkek: null, gooby: null, lukespam: null }; /* winners' addresses: owner names them (open question) */
  function contestOn(b) { return ACTIVATE_CONTEST_EGGS_BLOCK != null && b != null && b >= ACTIVATE_CONTEST_EGGS_BLOCK; }
  function isContestSp(sp) { return !!CONTEST[sp] || sp === 'bojackson' || sp === 'rarepigeon' || sp === 'borp' || sp === 'jacksonpepe'; }
  /* BO PIGEON (owner Oct 31 2026 9:49 AM CT, branch borp-twins, PREVIEW; null = OFF): a baby of Bo Jackson times Rarepigeon (the two 1 of 1s bred together, either
   * order) gets its own body, species 'borp' ('Bo Pigeon': Rarepigeon's pigeon shape in Bo's #34 kit, drawn by ContestSprite), instead of the random plain
   * species contestParents gives two contest parents. Looks only: same draws, tier (Legendary times Legendary), stats, name and marks as before; no new RNG.
   * A Bo Pigeon breeds like the 1 of 1s (a copy of the partner's species; with another contest pet, a random plain species). Never a 1 of 1. */
  var ACTIVATE_BORP_BLOCK = 974216;
  function borpOn(b) { return ACTIVATE_BORP_BLOCK != null && b != null && b >= ACTIVATE_BORP_BLOCK; }
  function isBorpPair(A, B) { return !!A && !!B && ((A.species === 'bojackson' && B.species === 'rarepigeon') || (A.species === 'rarepigeon' && B.species === 'bojackson')); }
  /* 1 OF 1 CROSSES (owner Nov 1 2026 7:36 PM CT "we should do this for all pets ... All that", branch allpets-crosses-1101, PREVIEW; null = OFF): every baby
   * with a 1 of 1 parent gets a custom cross body, like the Bo Pigeon. Looks only: no new draws on any existing stream, same species / tier / stats / name.
   *  - Bo Jackson or Rarepigeon times any other pet (plain, community, hybrid, Viking, Kekamozard, Don): art.cross = { body, col, tell }; ContestSprite.CROSS
   *    draws Bo's #34 kit or the pigeon in the partner's colours with the partner's tell (a hybrid partner: colours of its colour root, tell of its shape root).
   *  - Bo Jackson times Rarepigeon stays the Bo Pigeon ('borp', ACTIVATE_BORP_BLOCK).
   *  - two hybrid-engine 1 of 1s (Viking, Lord Kekamozard, Don Kekamoto): a fixed hybrid plan (CROSS_PLANS) mixing both signatures, drawn by the hybrid engine.
   *  - one of Viking / Kekamozard / Don times a normal pet already gets a hybrid body from the live engine (Viking line, supreme lineage): unchanged.
   *  - contest pets (Star-Lord Kek, Gooby, Luke Spam Jr, never granted) and Bo Pigeons as partners: not covered (art unchanged). */
  var ACTIVATE_ONEOFONE_CROSS_BLOCK = 974216;
  function crossOn(b) { return ACTIVATE_ONEOFONE_CROSS_BLOCK != null && b != null && b >= ACTIVATE_ONEOFONE_CROSS_BLOCK; }
  var CROSS_TELL_OF = { archmage: 'kekamozard', don: 'don' }, CROSS_COL_OF = { kekamozard: 'wizard', don: 'kek', viking: 'viking' };
  var CROSS_PLANS = {
    'don+kekamozard': { name: 'Kekamozard Don', key: 'hyb3:nakamoto:wizard:funtrump', shape: 'funtrump', color: 'wizard', featSp: 'nakamoto', parts: [{ sp: 'wizard', part: 'hat' }, { sp: 'nakamoto', part: 'glasses' }] },
    'kekamozard+viking': { name: 'Viking Kekamozard', key: 'hyb3:viking:wizard:kek', shape: 'kek', color: 'viking', featSp: 'nakamoto', parts: [{ sp: 'viking', part: 'horns' }, { sp: 'viking', part: 'beard' }, { sp: 'nakamoto', part: 'glasses' }] },
    'don+viking': { name: 'Viking Don', key: 'hyb3:viking:kek:funtrump', shape: 'funtrump', color: 'viking', featSp: 'nakamoto', parts: [{ sp: 'viking', part: 'beard' }, { sp: 'nakamoto', part: 'glasses' }] } };
  function crossOneId(P) { if (!P) return null; if (P.species === 'bojackson' || P.species === 'rarepigeon' || P.species === 'viking') return P.species;
    if (P.supreme && P.supreme.of === 1) return CROSS_TELL_OF[P.supreme.id] || (P.supreme.id === 'viking' ? 'viking' : null); return null; }
  function crossPartner(P) { var id = crossOneId(P); if (id === 'viking' || id === 'kekamozard' || id === 'don') return { col: CROSS_COL_OF[id], tell: id };
    if (!P || isContestSp(P.species) || P.contest) return null; var h = P.art && P.art.hybrid; if (h && h.shape && h.color) return { col: h.color, tell: h.shape };
    if (isHybrid(P.species)) { var r = hybridRoots(P.species); return { col: r[1] || r[0], tell: r[0] }; } return { col: P.species, tell: P.species }; }
  function crossOf(A, B) { var oa = crossOneId(A), ob = crossOneId(B), BODY = { bojackson: 1, rarepigeon: 1 }; if (!oa && !ob) return null;
    if (BODY[oa] && BODY[ob]) return null; /* Bo Pigeon: ACTIVATE_BORP_BLOCK */
    if (BODY[oa] || BODY[ob]) { var body = BODY[oa] ? oa : ob, L = crossPartner(BODY[oa] ? B : A); return L ? { body: body, col: L.col, tell: L.tell } : null; }
    if (oa && ob && oa !== ob) { var k = [oa, ob].sort().join('+'); return CROSS_PLANS[k] ? { plan: k } : null; }
    return null; }
  var CROSS_NAMES = { pepe: 'Pepe', wojak: 'Wojak', chud: 'Chud', bobo: 'Bobo', mumu: 'Mumu', snibby: 'Snibby', dodo: 'Dodo', kevin: 'Kevin', peepo: 'Peepo', sarutobi: 'Sarutobi', doge: 'Doge', lenny: 'Lenny', nakamoto: 'Nakamoto', kek: 'Kek', wizard: 'Wizard', funtrump: 'FUNTRUMP', homer: 'Homer', viking: 'Viking', kekamozard: 'Kekamozard', don: 'Don', starlordkek: 'Star-Lord' };
  function crossLabel(x) { if (!x) return ''; if (x.plan) return CROSS_PLANS[x.plan] ? CROSS_PLANS[x.plan].name : x.plan; return (CROSS_NAMES[x.tell] || x.tell) + (x.body === 'rarepigeon' ? ' Pigeon' : ' Bo'); }
  /* SPECIAL PAIR HYBRIDS (Jake Nov 23 2026 "Id like them to hybridize", after a player bred Rarepigeon x Star-Lord Kek and got a plain Snibby; PREVIEW):
   * from ACTIVATE_SPECIAL_PAIR_BLOCK a baby of Star-Lord Kek times Rarepigeon, Bo Jackson or a Bo Pigeon gets a cross body mixing both parents:
   * the pigeon (Rarepigeon / Bo Pigeon) or Bo's #34 kit in Star-Lord's colours, with his black mask, glowing red eyes and spiked helm ('Star-Lord Pigeon',
   * 'Star-Lord Bo'; drawn by ContestSprite.CROSS, tell 'starlordkek'). Looks only, like every 1 of 1 cross: no new draws; species (the contestParents roll),
   * tier, stats and name are unchanged, so the replay before the gate is byte-identical. Star-Lord x Star-Lord is not a mix of two different pets: unchanged. */
  var ACTIVATE_SPECIAL_PAIR_BLOCK = 977400;
  function specialPairOn(b) { return ACTIVATE_SPECIAL_PAIR_BLOCK != null && b != null && b >= ACTIVATE_SPECIAL_PAIR_BLOCK; }
  var SP_PAIR_BODY = { rarepigeon: 'rarepigeon', borp: 'rarepigeon', bojackson: 'bojackson' };
  /* SPECIAL PAIR RETRO (Jake Nov 23 2026 "Yes", give the pet that started it the same look): at ACTIVATE_SPECIAL_PAIR_RETRO_BLOCK each pet in SP_PAIR_RETRO
   * (bred from a special pair before ACTIVATE_SPECIAL_PAIR_BLOCK: only #205414 Nedeweb, Rarepigeon x Star-Lord Kek at block 977,071) gets the cross look its
   * parents make now. Looks only (art.cross); checked against the parents' species, so a wrong id does nothing. Once per world (w.spPairRetro). */
  var ACTIVATE_SPECIAL_PAIR_RETRO_BLOCK = 977400, SP_PAIR_RETRO = [205414];
  function spPairRetro(w, b) { var G = ACTIVATE_SPECIAL_PAIR_RETRO_BLOCK; if (G == null || w.spPairRetro || b == null || b < G || !w.byId) return; w.spPairRetro = G;
    SP_PAIR_RETRO.forEach(function (id) { var p = w.byId[id], A, B, x; if (!p || !p.art || p.art.cross || !p.parents) return; A = w.byId[p.parents[0]]; B = w.byId[p.parents[1]]; x = specialPairOf(A, B);
      if (x) p.art = Object.assign({}, p.art, { cross: x }); }); }
  /* RAGNAR VIGOR GIFT (Jake Nov 24 2026 "Ok gift it", player Evan's ask): a one-time owner gift, not a bug fix. At block 975,232 Arvik's Ragnar Kekbeard #73324
   * asked Evan's Ladoyupip #93702 (Vigor 33) to breed, so Arvik got the egg and Ladoyupip carried Ragnar's Grit 30; Ragnar carried nothing. Both players meant
   * Ragnar to carry Vigor 33. At ACTIVATE_RAGNAR_GIFT_BLOCK Ragnar gains that carry { from: 93702, stat: 'vigor', value: 33 } (so his later eggs get Vigor >= 33)
   * and Naking #205411 (Towa #14900 x Ragnar, block 977,067, bred while the carry was missing) gets the floor it would have had: Vigor at least 33.
   * Only these two pets; checked against the parents, so a wrong id does nothing. Once per world (w.ragnarGift). null = OFF, replay SAME. */
  var ACTIVATE_RAGNAR_GIFT_BLOCK = 977520, RAGNAR_GIFT = { pet: 73324, from: 93702, species: 'dodo', stat: 'vigor', value: 33, kids: [205411] };
  function ragnarGift(w, b) { var G = ACTIVATE_RAGNAR_GIFT_BLOCK, g = RAGNAR_GIFT; if (G == null || w.ragnarGift || b == null || b < G || !w.byId) return; w.ragnarGift = G;
    var R = w.byId[g.pet]; if (!R || R.species !== 'viking') return;
    if (!(R.carried || []).some(function (c) { return c.stat === g.stat && c.value >= g.value; })) (R.carried = R.carried || []).push({ from: g.from, species: g.species, stat: g.stat, value: g.value, block: G, gift: true });
    g.kids.forEach(function (id) { var k = w.byId[id]; if (!k || !k.stats || !k.parents || k.parents.indexOf(g.pet) < 0) return; if (k.stats[g.stat] != null && k.stats[g.stat] < g.value) k.stats[g.stat] = g.value; }); }
  function specialPairOf(A, B) { if (!A || !B) return null; var a = A.species, c = B.species, body = a === 'starlordkek' ? SP_PAIR_BODY[c] : c === 'starlordkek' ? SP_PAIR_BODY[a] : null;
    return body ? { body: body, col: 'starlordkek', tell: 'starlordkek' } : null; }
  /** petSpeciesLabel(p): the species name players see for one pet. A 1 of 1 cross or special pair baby (art.cross) shows its mixed name
   * ('Star-Lord Pigeon', 'Pepe Bo', 'Kekamozard Don'); every other pet shows speciesLabel(p.species). Display only, never read by the replay
   * (Jake Nov 24 2026: Nedeweb's card still said Snibby under the Star-Lord Pigeon body). */
  function petSpeciesLabel(p) { if (!p) return ''; var x = p.art && p.art.cross; return x ? crossLabel(x) : speciesLabel(p.species); }
  /** crossLook(A, B, art, hex, b): writes the cross body on the baby's art (looks only; the plan copy reads its own stream via hybridPlan0). */
  function crossLook(A, B, art, hex, b) { var x = crossOf(A, B); if (!x) return; if (x.body) { art.cross = x; return; }
    var D = CROSS_PLANS[x.plan], plan = art.hybrid ? JSON.parse(JSON.stringify(art.hybrid)) : hybridPlan0(sha(hex + ':cross'), D.key); plan.shape = D.shape; plan.color = D.color; plan.featSp = D.featSp;
    plan.parts = D.parts.map(function (q) { return Object.assign({}, q); }); if (hybridFixOn(b)) plan.fix = 1; delete plan.legMix; art.species = D.shape; art.hybrid = plan; art.cross = x; }
  function contestArt(gh, id, gate) { var seed = 'XCPETS:contest:' + id, art = PetCore.generate({ blockHash: gh, petId: seed, blockHeight: gate }), L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[3], d = L1.statBonus - L0.statBonus;
    Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = 3; art.tier = L1.id;
    art.species = id; art.defaultName = CONTEST[id].name; return { art: noBornShades(art), seed: seed }; }
  function grantContestEggs(w, b, hashes) { var G = CONTEST_GRANT_BLOCK; if (G == null || !contestOn(G) || w.contestGranted || b == null || b < G) return; var gh = hashes && hashes[G]; if (!gh) return; w.contestGranted = G;
    Object.keys(CONTEST).forEach(function (id) { var to = CONTEST_TO[id]; if (!to) return; var a = contestArt(gh, id, G), p = mk(w, to, a.art, G, 0, a.seed); p.species = id; p.name = CONTEST[id].name;
      p.contest = { id: id, place: CONTEST[id].place, title: CONTEST[id].title, n: 1, of: 1, gate: G, egg: true };
      w.log.push({ block: G, tx: a.seed, kind: 'hatch', msg: CONTEST[id].title + ': egg #' + p.id + ' ' + CONTEST[id].name + ' (1 of 1), feed it to hatch', petId: p.id }); }); }
  /* Contest babies (owner Oct 25 2026): NO signature-part inheritance. A baby with a contest parent is a NORMAL pet: the partner's species
   * (the contest parent breeds as a copy of the partner's species), or, when both parents are contest pets, one normal random species
   * (pickSpecies on the breed hash). Normal tier/stat rules; never 1 of 1. */
  function contestParents(hex, A, B) { var ca = isContestSp(A.species), cb = isContestSp(B.species); if (!ca && !cb) return null;
    if (ca && cb) { var sp = pickSpecies12(sha(hex + 'XCPETS:v2:contestbaby')) /* the normal egg pool, never Nakamoto */; return [Object.assign({}, A, { species: sp }), Object.assign({}, B, { species: sp })]; }
    return ca ? [Object.assign({}, A, { species: B.species }), B] : [A, Object.assign({}, B, { species: A.species })]; }
  /** hatchArt(bh, id, b): the art for one hatched egg (seed id = tx or tx:i), species set. */
  function baseHatchArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }), spHex = sha(bh + id + 'XCPETS:v2:species');
    if (!naka777(b)) { art.species = pickSpecies(spHex); return art; }
    if (parseInt(sha(bh + id + 'XCPETS:v2:naka777').slice(0, 12), 16) % 777 !== 0) { art.species = tierSpeciesOn(b) ? pickTierSpecies(sha(bh + id + 'XCPETS:v2:tierspecies'), art.tierIndex, b) : pickSpecies12(spHex); return art; }
    if (b >= GP_POOL_FROM) return gpArt(bh, id, b); /* GROYPER egg takes the White Rabbit's 1-in-777 slot after Groyper's own Cold Storage (GP_POOL_FROM = Infinity while ACTIVATE_GROYPER_BLOCK is null) */
    if (b >= WR_POOL_FROM) return wrArt(bh, id, b); /* THE WHITE RABBIT egg takes Homer's 1-in-777 slot after the Rabbit's own Cold Storage (WR_POOL_FROM = Infinity while ACTIVATE_RABBIT_BLOCK is null) */
    if (b >= HP_POOL_FROM) return hpArt(bh, id, b); /* HOMER PEPE egg takes FUNTRUMP's 1-in-777 slot after Homer's own Cold Storage (HP_POOL_FROM = Infinity while ACTIVATE_HOMER_BLOCK is null) */
    if (b >= FT_POOL_FROM) return ftArt(bh, id, b); /* FUNTRUMP egg takes Lord Kek's 1-in-777 slot after FUNTRUMP's own Cold Storage (FT_POOL_FROM is Infinity until FUNTRUMP's Cold Storage) */
    if (b >= KEK_POOL_FROM) return kekArt(bh, id, b); /* LORD KEK egg takes the Wizard's 1-in-777 slot after his Cold Storage (gated, see ACTIVATE_KEK_BLOCK) */
    if (noNakaOn(b)) return wizardArt(bh, id, b); /* NO NEW NAKAMOTO (owner Oct 20 2026): the 1-in-777 egg is now a Bitcoin Wizard egg */
    var L = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b, community: true }); /* same seed, tier forced 3 */
    LEG_KEYS.forEach(function (k) { art[k] = L[k]; }); if (!art.bgV2) art.background = L.background; art.species = 'nakamoto'; return art; }
  /* ELECTRIC EGGS (owner request Oct 24 2026 5:58 PM CT, live from ACTIVATE_ELECTRIC_BLOCK): pet:hatchzap = ONE burn hatches ELECTRIC_N = 1,000
   * Electric Eggs for ELECTRIC_COST = 100,000 base (halving / Fire Sale apply like every hatch: era 1 = 50,000). Each egg i (0-999) is seeded with
   * '<tx>:i' like a pack egg, then its tier is RE-ROLLED on the boosted ladder sha(bh + id + 'XCPETS:v2:electric') first 12 hex mod 10,000:
   * Legendary 800 / Rare 2,200 / Uncommon 4,000 / Common 3,000 (normal eggs: 300 / 1,000 / 2,700 / 6,000). Stats get the tier bonus difference
   * (setArtTier), looks kept; the species is then picked from that tier's pool exactly like a normal egg (species odds inside a tier unchanged),
   * and the 1-in-777 special-egg slot is unchanged. Mythic is a growth STAGE (feeding), not a hatch tier, so no egg hatches Mythic.
   * Below ACTIVATE_ELECTRIC_BLOCK (and while null) pet:hatchzap replays exactly as today: an unknown pet: tag = plain burn (community food). */
  var ACTIVATE_ELECTRIC_BLOCK = 972992; // tip 972,986 (mempool.space, Oct 24 2026 ~6:30 PM CT, owner approved deploy 6:23 PM CT) + 6
  var ELECTRIC_N = 1000, ELECTRIC_COST = 100000, ELECTRIC_TIER_10K = [3000, 4000, 2200, 800]; /* Common, Uncommon, Rare, Legendary out of 10,000 */
  function electricOn(b) { return ACTIVATE_ELECTRIC_BLOCK != null && b != null && b >= ACTIVATE_ELECTRIC_BLOCK; }
  function electricTier(bh, id) { var r = parseInt(sha(bh + id + 'XCPETS:v2:electric').slice(0, 12), 16) % 10000, T = ELECTRIC_TIER_10K;
    return r < T[3] ? 3 : r < T[3] + T[2] ? 2 : r < T[3] + T[2] + T[1] ? 1 : 0; }
  /** electricArt(bh, id, b): one Electric Egg = a normal egg roll with the boosted tier, then the normal tier species pick / 1-in-777 slot. */
  function baseElectricArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b });
    if (parseInt(sha(bh + id + 'XCPETS:v2:naka777').slice(0, 12), 16) % 777 === 0) return baseHatchArt(bh, id, b); /* special-egg slot: same as any egg */
    setArtTier(art, electricTier(bh, id)); art.species = pickTierSpecies(sha(bh + id + 'XCPETS:v2:tierspecies'), art.tierIndex, b); art.electric = 1; return art; }
  /* Local future hatch implementation. Disabled until a separately approved gate.
   * Chad joins the ordinary tier pool at the SAME future birth-block gate. */
  var ACTIVATE_RARE_EGGS_BLOCK = 974962;
  var DJ_RARE_POOL_FROM = Infinity;
  function djRareBreedOn(b) { return rareEggsOn(b) && b >= DJ_RARE_POOL_FROM; }
  /* DJ PEPE BREEDING (owner Nov 12 2026, go-live 'Yes, send PR #36 live' 9:13 AM CT): DJ Pepe is a Legend egg hatch, not a community pet, and never goes to Cold Storage.
   * ACTIVATE_DJ_BREED_BLOCK = 975572 (tip 975566 + 6). From that block djBreedOn is true with no mythic record, so breedable() keeps only the ordinary checks
   * (dead, released, quests, cooldowns, costs) and the legendary-mix third root may be djpepe.
   * Before 975572 djBreedOn is exactly djRareBreedOn, so replay of existing history stays byte-identical. Infinity would be off.
   * Gear (view since 'djpepe') stays on rareEggsOn. reindex still copies w.djpepeMythic into DJ_RARE_POOL_FROM; replay never sets that record. */
  var ACTIVATE_DJ_BREED_BLOCK = 975572;
  function djBreedOn(b) { return (ACTIVATE_DJ_BREED_BLOCK != null && Number.isFinite(ACTIVATE_DJ_BREED_BLOCK) && b != null && b >= ACTIVATE_DJ_BREED_BLOCK) || djRareBreedOn(b); }
  var RARE_D = 86902439766912, RARE_48 = 281474976710656;
  var RARE_BUCKETS = [
    ['god', 1118768112], ['djpepe', 22380253973],
    ['wizard', 11188688112], ['kek', 11188688112],
    ['tiny', 15998240016], ['giant', 15998240016],
    ['two-headed', 15998240016], ['inverted', 15998240016],
    ['ghost', 15998240016], ['backwards', 15998240016],
    ['wrong-egg', 15998240016]
  ];
  function rareEggsOn(b) { return Number.isSafeInteger(b) && Number.isFinite(ACTIVATE_RARE_EGGS_BLOCK) && b >= ACTIVATE_RARE_EGGS_BLOCK; }
  function rareSeed(bh, id) {
    if (typeof bh !== 'string' || !/^[0-9a-f]{64}$/i.test(bh) || typeof id !== 'string' || !/^[0-9a-f]{64}(:[0-9]+)?$/i.test(id)) throw new Error('invalid rare hatch seed');
    return bh.toLowerCase() + ':' + id.toLowerCase();
  }
  /* Rejection avoids modulo bias and never consumes a base-art RNG draw. */
  function rareTicket(seed, domain, denominator) {
    var limit = Math.floor(RARE_48 / denominator) * denominator;
    for (var retry = 0; ; retry++) { var n = parseInt(sha(seed + '|XCPETS:v2:rare-hatch-v1:' + domain + '|' + retry).slice(0, 12), 16); if (n < limit) return n % denominator; }
  }
  function rareBucket(ticket) {
    if (!Number.isSafeInteger(ticket) || ticket < 0 || ticket >= RARE_D) throw new Error('invalid rare hatch ticket');
    for (var i = 0; i < RARE_BUCKETS.length; i++) { if (ticket < RARE_BUCKETS[i][1]) return RARE_BUCKETS[i][0]; ticket -= RARE_BUCKETS[i][1]; } return null;
  }
  function rareOrdinaryPool(tier, b) { return tierPool(tier, b).filter(function (s) { return s.id === 'chad' || SPECIES12.some(function (q) { return q.id === s.id; }); }); }
  function rareApply(art, bh, id, b) {
    if (!rareEggsOn(b)) return art;
    var seed = rareSeed(bh, id);
    /* The historical 777 lane is deliberately byte-for-byte protected. */
    if (parseInt(sha(bh + id + 'XCPETS:v2:naka777').slice(0, 12), 16) % 777 === 0) return art;
    var kind = rareBucket(rareTicket(seed, 'bucket', RARE_D)); if (!kind) return art;
    var rec = { version: 1, kind: kind, block: b };
    if (kind === 'wizard') art = wizardArt(bh, id, b);
    else if (kind === 'kek') art = kekArt(bh, id, b);
    else if (kind === 'djpepe') { art.species = 'djpepe'; setArtTier(art, specialRollTier('djpepe', id, b)); }
    else if (kind === 'god') { art.species = 'starlordkek'; setArtTier(art, 3); }
    else if (kind === 'wrong-egg') {
      rec.expected = art.species;
      var pool = rareOrdinaryPool(art.tierIndex, b).filter(function (q) { return q.id !== rec.expected; });
      if (!pool.length) throw new Error('empty wrong egg pool');
      var total = pool.reduce(function (n, q) { return n + q.w; }, 0), pick = rareTicket(seed, 'wrong-species', total);
      for (var j = 0; j < pool.length; j++) { if (pick < pool[j].w) { art.species = pool[j].id; break; } pick -= pool[j].w; }
      rec.actual = art.species;
    }
    art.rareHatch = rec; return art;
  }
  /* Owner-approved future child inheritance; independent of every existing breed stream. */
  var WEIRD_KINDS = ['tiny','giant','two-headed','inverted','ghost','backwards','wrong-egg'];
  function weirdParent(p) { var r=p&&p.art&&p.art.rareHatch;if(!r)r=p&&p.rareHatch;return r&&r.version===1&&WEIRD_KINDS.indexOf(r.kind)>=0?r:null; }
  function weirdBreedRoll(bh, tx, p, index, b) { if(!rareEggsOn(b)||!weirdParent(p))return false;
    return rareTicket(rareSeed(bh,sha(String(tx).toLowerCase())),'breed-parent:'+index+':'+p.id,77)===0; }
  function weirdBreedPick(A,B,bh,tx,b) { var a=weirdBreedRoll(bh,tx,A,0,b),bb=weirdBreedRoll(bh,tx,B,1,b),i=a?0:bb?1:-1;if(i<0)return null;
    var P=i?B:A;return {version:1,kind:weirdParent(P).kind,block:b,origin:'breed',inheritedFrom:P.id,parentIndex:i}; }
  function weirdEggCue(art,actual,b,seed) { var r=art.rareHatch;if(!r||r.kind!=='wrong-egg')return;
    /* Breeding keeps its real genetics. Only the misleading ordinary shell is selected anew. */
    var pool=rareOrdinaryPool(art.tierIndex,b).filter(function(q){return q.id!==actual&&q.id!==art.species;});
    if(!pool.length)throw new Error('empty inherited egg cue pool');var total=pool.reduce(function(n,q){return n+q.w;},0),pick=rareTicket(seed,'breed-wrong-egg-cue',total);
    for(var j=0;j<pool.length;j++){if(pick<pool[j].w){r.expected=pool[j].id;break;}pick-=pool[j].w;}r.actual=actual;
  }
  function inheritWeird(art,actual,A,B,bh,tx,b) { var r=weirdBreedPick(A,B,bh,tx,b);if(!r)return;
    art.rareHatch=r;weirdEggCue(art,actual,b,rareSeed(bh,sha(String(tx).toLowerCase()))); }
  function hatchArt(bh, id, b) { return rareApply(baseHatchArt(bh, id, b), bh, id, b); }
  function electricArt(bh, id, b) { return rareApply(baseElectricArt(bh, id, b), bh, id, b); }
  /* SPECIAL EGG NAMES (owner Oct 24 2026 1:19 AM CT): from this block, Bitcoin Wizard, Lord Kek and FUNTRUMP eggs (and FUNTRUMP bred children) keep the normal random
   * PetCore name instead of 'Wizard' / 'Kek' / 'FUNTRUMP'. Nakamoto eggs already got random names. Pets hatched before the gate keep their names, and the very first
   * Lord Kek egg ever hatched is named 'Kek' by mk() (none hatched as of snapshot 972,883). Names are in the replay pets hash, hence the gate. OFF while null. */
  var ACTIVATE_SPECIAL_NAMES_BLOCK = 972897; // LIVE: tip 972,891 + 6 (owner approved deploy Oct 24 2026 1:24 AM CT)
  function specialNamesOn(b) { return ACTIVATE_SPECIAL_NAMES_BLOCK != null && b >= ACTIVATE_SPECIAL_NAMES_BLOCK; }
  /** wizardArt(bh, id, b): a Bitcoin Wizard egg = a normal egg roll (tier, stats, background) with species 'wizard' (drawn by WizardSprite, blue palette). */
  function wizardArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }), FT = wizTier2On(b) ? wizRollTier(id, b) : wizTierOn(b) ? WIZ_FIXED_TIER : WIZ_EGG_TIER; if (FT != null && PetCore.TIERS[FT]) { var L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[FT], d = L1.statBonus - L0.statBonus;
      Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = wizTierOn(b) ? Math.max(1, art.baseStats[k] + d) : art.baseStats[k] + d; }); art.tierIndex = FT; art.tier = L1.id; }
    art.species = 'wizard'; if (!specialNamesOn(b)) art.defaultName = 'Wizard'; return noBornShades(art); }
  function nakaNormal(b) { return b != null && b >= ACTIVATE_NAKA_NORMAL_BLOCK; }
  function thresholdsFor(species, b) { return species === 'nakamoto' && !nakaNormal(b) ? NAKAMOTO_THRESHOLDS : THRESHOLDS; }
  function mealSizesFor(species, b) { return species === 'nakamoto' && !nakaNormal(b) ? NAKAMOTO_MEAL_SIZES : MEAL_SIZES; }
  /* MYTHIC DISCOUNT (owner request 2026-10-16). From ACTIVATE_MYTHIC_DISCOUNT_BLOCK, once an owner address has a Mythic pet, the Mythic threshold of ALL
   * that owner's pets drops from 69,069 (or the species' own Mythic threshold, if lower stays lower) to 21,000. Ownership rule: the address qualifies at the
   * first block (at/after activation) where it owns a living, non-released, non-community pet at stage 5; it then stays qualified (Mythic pets never starve
   * and release is no longer offered). NOTE: pets DO change owner (gifts give/gives, swaps, shop sales applyMatch, token sends movePet); see the
   * RAISED-ONLY rule below for how that is handled from ACTIVATE_MYTHIC_RAISED_ONLY_BLOCK. w.mythicOwners[addr] = that block. At qualification every pet of that owner is re-staged
   * at once; later care crossing 21,000 goes Mythic via the normal stage logic. Care is never changed. Lower stage thresholds are untouched before ACTIVATE_GROW_FASTER_BLOCK; a discounted
   * threshold may then sit below Elder/Adult, and stageFor() jumps straight to Mythic (from that gate they are scaled down, see GROW FASTER). The community pet (Bitcoin Wizard) is excluded.
   * RAISED-ONLY (owner decision 2026-10-25 10:18 AM CT): from ACTIVATE_MYTHIC_RAISED_ONLY_BLOCK an address qualifies only through a Mythic it RAISED:
   * (a) the address hatched, bred or was granted the pet and it never left them (no ownership change ever: no w.mythicGot entry), OR
   * (b) the address itself added MORE THAN HALF of the pet's total care (2 * own > care; exactly half does not count).
   * Owner decision 2026-10-25 (closes "buy at 68,000 care, feed once"). w.mythicGot[petId] = { owner, own } is written on every ownership change
   * (gift, gives, swap, shop sale, token send) with own = 0; every owner feed (feed / feedm / feedl) adds its meal to own while that owner holds it.
   * Side table, not part of the pet; no rule reads it before the gate. A pet that comes back to an earlier owner starts again at own = 0 (it left them).
   * Addresses that qualified before the gate keep their discount (owner to decide; none stripped). finish() at the tip never registers a new
   * qualification from the gate on, so the screen shows exactly what history has. */
  var ACTIVATE_MYTHIC_DISCOUNT_BLOCK = 971806; // tip 971800 + 6
  var MYTHIC_DISCOUNT_CARE = 21000;
  function mythicDiscountOn(b) { return b != null && b >= ACTIVATE_MYTHIC_DISCOUNT_BLOCK; }
  var ACTIVATE_MYTHIC_RAISED_ONLY_BLOCK = 973099; /* tip 973093 (api.xcp.fun counterparty_height) + 6, set 2026-10-25 */
  function mythicRaisedOnlyOn(b) { return b != null && b >= ACTIVATE_MYTHIC_RAISED_ONLY_BLOCK; }
  /* GROW FASTER (owner idea 2026-10-29: "Instead of skipping stages maybe they should just grow faster"). Before this gate the Mythic shortcut lowers only
   * the Mythic line, so Adult (22,149) and Elder (41,469) sit above 21,000 and a Juvenile jumps straight to Mythic (cards read "Juvenile, care 15,249 /
   * 21,000, Mythic in 1 meal"). From ACTIVATE_GROW_FASTER_BLOCK the Juvenile, Adult and Elder lines of a pet on the lower Mythic line are scaled down by
   * the same factor as Mythic (lower line / species Mythic line, so 21,000 / 69,069 gives Juvenile 2,538, Adult 6,734, Elder 12,608), so the pet passes
   * through every stage, only faster. Hatching (69) and the Mythic line itself are not changed, and every meal is worked out on the old ladder (the scaled
   * array carries it as th.meal, read by mealFor), so care to Mythic, each meal's care and XCPETS, meals to Mythic, Mythic status, overflow, Fire Sale spins
   * and the stage-up drop odds (dropStage) stay exactly as they were: only the stage a pet shows, and what reads the stage (Adult+ to breed, Juvenile+
   * to fight), moves. A fresh pet now steps Hatchling, Juvenile, Adult, Elder, Mythic, one stage a meal. Pets with no lower Mythic line are untouched. */
  var ACTIVATE_GROW_FASTER_BLOCK = 973755; /* Bitcoin tip 973749 (mempool.space + blockstream.info) + 6, set 2026-10-29 */
  function growFasterOn(b) { return b != null && ACTIVATE_GROW_FASTER_BLOCK != null && b >= ACTIVATE_GROW_FASTER_BLOCK; }
  /* MYTHIC KEEP (owner decision 2026-11-05 6:38 AM CT [pt2887u]: "I don't think they should lose mythic status if sold").
   * Once a pet has reached Mythic (natural 69,069 line or the 21,000 discount shortcut), it stays Mythic forever — including
   * after DEX sales, gifts, swaps and token sends — and keeps the never-starve clock (p.ascended = true). The new owner's
   * wallet does NOT gain the Mythic discount for their other pets (RAISED-ONLY still applies). Side table w.everMythic[petId]
   * = first block the pet was seen as Mythic; not a pet field, so with the gate OFF (null) replay stays SAME. At the gate,
   * mythicKeepSweep also revives pets that already died the discount-Mythic-sold way (Tolu #23866, Motikzu #10631, and any
   * others found): they come back as alive Mythics under their current owner. Eaten Mythics (mgDead), active zombies,
   * released and community pets are left alone. PRESS F / rip badges only show while p.dead, so they drop on revival.
   * LIVE from ACTIVATE_MYTHIC_KEEP_BLOCK 974682; burns before it replay SAME. */
  var ACTIVATE_MYTHIC_KEEP_BLOCK = 974682; // Counterparty tip 974676 (api.counterparty.io:4000 + api.unspendablelabs.com:4000 agree) + 6 at push, owner 'Yes, put it live' 7:09 AM CT Nov 5 2026 [pt2888u]
  function mythicKeepOn(b) { return ACTIVATE_MYTHIC_KEEP_BLOCK != null && b != null && b >= ACTIVATE_MYTHIC_KEEP_BLOCK; }
  /* MYTHIC NEVER EATS (Nov 29 2026, Jacob: tokenized Mythics sent to his other wallet showed up "hungry and not Mythic"). MYTHIC KEEP makes a moved
   * Mythic Mythic for good (p.ascended), but its meal was still worked out on the NEW owner's ladder: a pet raised to Mythic on the 21,000 shortcut
   * and sent to a wallet without the shortcut sits at 21,000 of 69,069, so finish() gave it a next meal (hungry, "Hungry · meal ...") and pet:feed /
   * pet:fm took real XCPETS for it although it is already Mythic for good (8 pets in 4 wallets at block 978,065, none fed yet). The pet's own Mythic
   * state decides, never the owner's ladder: from ACTIVATE_MYTHIC_FULL_BLOCK a Mythic (ascended, stage 5 or Mythic care) has no next meal and is never
   * hungry (finish), and pet:feed, pet:fm, pet:fl and pet:fa refuse to feed it ('Mythic (does not eat)'), like feed runs and the Pantry always did.
   * The feed planners and the check before signing leave Mythics out from now on (mythicNoMeal; planner only, replay SAME). Before the gate: SAME. */
  var ACTIVATE_MYTHIC_FULL_BLOCK = 978100; /* feed tip 978,065 (Nov 29 2026 12:04 UTC) + ~35 blocks */
  function mythicFullOn(b) { return ACTIVATE_MYTHIC_FULL_BLOCK != null && b != null && b >= ACTIVATE_MYTHIC_FULL_BLOCK; }
  /** mythicNoMeal(p): p is a Mythic of its own (Mythic for good after a move, stage 5 or Mythic care): it never eats, whatever its owner's ladder says. */
  function mythicNoMeal(p) { return !!p && !p.community && !!(p.ascended || p.mythicCare || p.stage === 5); }
  /** noteGot(w, P, to): record an ownership change (call BEFORE P.owner is set). mythic = P was already Mythic for its old owner, or past the natural Mythic line. */
  function noteGot(w, P, to) { if (!P || !to || P.owner === to) return; lookDirty(w, P); (w.leftBy || (w.leftBy = {}))[P.id] = P.owner; /* feed runs: who had it before (world-level map, not a pet field) */ if (P.skipBy) P.skipBy = null; /* feed-skip clears on any transfer */ if (P.hd) hdSet(P, null, w._b); /* on-chain discard is this owner's flag; a new owner sees a normal pet (anchored history: hdSet) */ w.mythicGot = w.mythicGot || {}; w.mythicGot[P.id] = { owner: to, own: 0 }; }
  /** noteOwnCare(w, P, m): the owner fed P m care (feeds are owner-only); counted only for a pet that has changed owner (never-moved pets qualify by (a)). */
  function noteOwnCare(w, P, m) { var g = w.mythicGot && w.mythicGot[P.id]; if (g && g.owner === P.owner) g.own += m; }
  /** raisedBy(w, p): true when p's current owner raised it: never moved (a), or the owner added more than half of its care (b). */
  function raisedBy(w, p) { var g = w.mythicGot && w.mythicGot[p.id]; if (!g) return true; return g.owner === p.owner && 2 * g.own > p.care; }
  /** petThresholds(w, p, b): the stage thresholds that apply to pet p at block b (the discounted copy when its owner qualifies). */
  function petThresholds(w, p, b, noScale) { var th = p && p.community && b != null && b >= ACTIVATE_COMMUNITY_100X_BLOCK ? COMMUNITY_THRESHOLDS : thresholdsFor(p.species, b); if (!p || p.community || !mythicDiscountOn(b) || !w || !w.mythicOwners) return th;
    var q = w.mythicOwners[p.owner]; if (q == null || q > b || th[5] <= MYTHIC_DISCOUNT_CARE) return th; var base5 = th[5]; th = th.slice(); th[5] = MYTHIC_DISCOUNT_CARE;
    if (growFasterOn(b) && !noScale) { var sm = th.slice(); for (var k = 2; k < 5; k++) th[k] = Math.min(th[5] - 1, Math.max(th[k - 1] + 1, Math.round(th[k] * MYTHIC_DISCOUNT_CARE / base5))); th.meal = sm; } /* GROW FASTER: same factor on Juvenile, Adult, Elder; th.meal = the old ladder, which mealFor() keeps using */
    return th; }
  /** dropStage(w, p, b): the stage used to tell a 'stageUp' roll-token from a 'meal' one. GROW FASTER keeps the drop odds as they were: from the gate it is
   * the stage on the unscaled ladder (the old Mythic shortcut steps), so the extra Adult / Elder steps it adds do not add stage-up drops. Before the gate = p.stage. */
  function dropStage(w, p, b) { return !growFasterOn(b) || !p ? (p && p.stage) : p.ascended ? 5 : stageFor(p.care, petThresholds(w, p, b, true)); }
  /** registers p's owner as discount-qualified at block b if p is a living Mythic, and re-stages all that owner's pets. */
  function noteMythicOwner(w, p, b) { if (!mythicDiscountOn(b) || !p || p.community || p.released || p.dead || p.stage !== 5 || !p.owner) return;
    if (mythicRaisedOnlyOn(b) && (w._noNote || !raisedBy(w, p))) return; /* RAISED-ONLY: bought/gifted Mythics never qualify; finish() never registers */
    w.mythicOwners = w.mythicOwners || {}; if (w.mythicOwners[p.owner] != null) return; w.mythicOwners[p.owner] = b;
    (w.pets || []).forEach(function (o) { if (o !== p && o.owner === p.owner && !o.community && !o.released) liveAt(w, o, b); }); }
  /* OVERFLOW-TO-ROLLS (owner approved 2026-10-16, same block): once a pet's owner has the discount, the pet earns floor((care - 21,000) / 1,000) free gear
   * rolls (so a first Mythic raised to 69,069 earns 48). Earned minus used (w.overflowUsed[petId], kept on the world, not the pet) = left. Any later care
   * keeps earning at the same rate. Claimed with a pet:of:ID burn (see case 'oroll'). */
  function overflowEarned(w, p, b) { var th = petThresholds(w, p, b); return th[5] === MYTHIC_DISCOUNT_CARE && p.care > MYTHIC_DISCOUNT_CARE ? Math.floor((p.care - MYTHIC_DISCOUNT_CARE) / 1000) : 0; }
  function overflowLeft(w, p, b) { return Math.max(0, overflowEarned(w, p, b) - ((w.overflowUsed && w.overflowUsed[p.id]) || 0)); }
  /** overflowRolls(w, p, pendingTags): what the pet page may offer (after replay, minus this pet's unconfirmed pet:of burns). */
  function overflowRolls(w, p, pendingTags) { if (!p || w.tip == null || !mythicDiscountOn(w.tip) || spinsOn(w.tip + 1)) return { on: false, left: 0, pending: 0 }; /* saved spins: overflow is spent as wheel spins */
    var pend = (pendingTags || []).filter(function (t) { return String(t).toUpperCase() === 'PET:OF:' + p.id; }).length, left = Math.max(0, overflowLeft(w, p, w.tip) - pend);
    return { on: left > 0 && !p.dead && !p.released, left: left, pending: pend, earned: overflowEarned(w, p, w.tip) }; }
  /* GRAVE GEAR (2026-10-19, owner request 7:38 AM CT; REVIEW BRANCH, not live). Default unchanged: a pet that dies of neglect drops its worn gear back into the owner's bag
   * (finish(): on = null). From ACTIVATE_GRAVE_GEAR_BLOCK the owner can opt in, per pet, with a burn they sign themselves: pet:grave:ID (any amount, 1 sat of XCPETS is enough)
   * = "leave the gear it wears on the grave if it dies"; pet:grave:ID:off = cancel. Only while the pet is alive (a dead pet's flag is final). At death a flagged pet keeps
   * every piece it wears at that moment: on stays = the dead pet's id and grave = its id, so the piece can't be equipped elsewhere (applyOp/equipCheck refuse it);
   * the owner still owns and sees it. Before the block a pet:grave tag replays exactly as today (unknown pet: tag, community food). The block must be after the
   * deploy tip and BEFORE the first death block 972,432 (no pet has died yet, so no past result changes). Set at deploy (chain tip + 6). */
  /* Wizard hat clear (owner voice approval Oct 19 2026 6:08 PM CT): at ACTIVATE_WIZ_HAT_CLEAR_BLOCK the community pet's Headwear slot is emptied ONCE
   * (the worn piece, the Royal scarf, stays owned in w.community.gearLog but unworn, the same as any community piece replaced by a newer roll), so the
   * Bitcoin Wizard shows his signature pointy hat again. Later community Headwear rolls still auto-equip and replace the hat. Before the block nothing changes. */
  var ACTIVATE_WIZ_HAT_CLEAR_BLOCK = 972228; // Bitcoin tip 972,222 + 6 (Oct 19 2026 ~6:10 PM CT)
  function wizHatClear(w, b) { var c = w.community; if (b < ACTIVATE_WIZ_HAT_CLEAR_BLOCK || c.hatClear) return; var g = c.gear.head;
    c.hatClear = { block: ACTIVATE_WIZ_HAT_CLEAR_BLOCK, item: g ? g.item : null }; if (g) delete c.gear.head;
    w.log.push({ block: ACTIVATE_WIZ_HAT_CLEAR_BLOCK, tx: null, kind: 'wizhat', msg: 'community pet Headwear cleared (' + (g ? g.label + ' kept, unworn' : 'already empty') + '): signature Wizard Hat shows' }); }
  /* WIZARD COLD STORAGE (owner request Oct 19 2026 ~9:15 PM CT; design/bitcoin-wizard-story.md). Mirrors The Return / Nakamoto.
   * TRIGGER (pure chain history, display only): the first burn after which the community total since The Return (wizardFed = burned - COMMUNITY_GOAL)
   * reaches the Wizard's Mythic threshold WIZARD_THRESHOLDS[5] = 6,906,900. Recorded in w.wizardMythic = { block, tx, total, feeders, top, by } (NOT part of
   * w.community, so every earlier replay hash is identical). It fires at the right block whenever the site is deployed (it is found from history).
   * RULES (gated at ACTIVATE_WIZ_COLD_BLOCK, chain tip + 6 at build time; nothing below it changes), active only once the trigger has happened:
   *   pet:hatchwiz   = hatch a Bitcoin Wizard egg (species 'wizard', blue player palette, normal pet thresholds), cost WIZ_EGG_COST;
   *   pet:sign / pet:sign:ID = one free "Join us" sign per wallet that burned while the Wizard was the community pet (any amount, 1 sat is enough);
   *   new gear (V2Gear WIZ_BATCH, since 'wiz-cold') joins the roll pools: open Rare Star robe / MS Paint staff / Star-cloak; Wizard-only ★ Join us sign,
   *   Crystal orb and the pointy Wizard Hat. Every number / list below is a one-line owner default. */
  /* BITCOIN STAFF (owner, Oct 20 2026): Wizard-only ★ weapon 'sig-wizard-staff' drops in the normal Lair gear roll (pet:roll / free / token / overflow rolls)
   * ONLY for player-owned Wizard pets (species 'wizard'; not hybrids, not the community pet), weight 5 like the other Wizard-only ★ pieces. It rolls
   * inside the Grip ('hand') pool (item.rollSlot) so the slot odds of every roll are unchanged, but it is worn in its own 'weapon' slot (right hand), so
   * it can be worn together with the "Join us" sign (Grip, left hand). The weapon slot is open whenever the pet's Grip slot is open. No grants.
   * Owner approved deploy Oct 20 2026 ~6:20 PM CT: chain tip 972389 + 6 = 972395. */
  var ACTIVATE_WIZ_STAFF_BLOCK = 972395, WIZ_STAFF_ITEM = 'sig-wizard-staff';
  function staffOn(b) { return ACTIVATE_WIZ_STAFF_BLOCK != null && b != null && b >= ACTIVATE_WIZ_STAFF_BLOCK; }
  /** slotOpen(p, sl): the pet has slot sl unlocked; the Wizard-only 'weapon' slot rides on the Grip slot. */
  function slotOpen(p, sl) { var o = (p && p.openSlots) || []; return o.indexOf(sl) >= 0 || (sl === 'weapon' && o.indexOf('hand') >= 0); }
  var ACTIVATE_WIZ_COLD_BLOCK = 972250;            // Bitcoin tip 972244 + 6 at commit (Oct 19 2026); owner default
  var WIZ_EGG_COST = 690;                           // pet:hatchwiz cost in XCPETS (owner default)
  var WIZ_EGG_TIER = null;                          // null = the egg's tier is rolled like any egg; 0-3 = force that tier (owner default: rolled)
  var WIZ_CAN_BREED = false;                        // LEGACY default: player Wizards can't breed before ACTIVATE_WIZ_BREED_BLOCK (kept false; the gate below switches breeding on)
  /* WIZARD BREEDING (branch wizard-hybrids, Oct 19 2026; NOT approved/deployed). From ACTIVATE_WIZ_BREED_BLOCK player Wizards (species 'wizard', from
   * pet:hatchwiz) can breed like any pet, with the unchanged breedChild odds: different species -> hybrid 68.4773435% (else 50/50 a parent's species),
   * Wizard x Wizard -> Wizard + bred-true bonus, hybrid parents follow the three-way rules, Nakamoto children forced Legendary, normal tier rules.
   * 'wizard' is a hybrid root with all 13 species (Wizard hybrid art: hybridRender below). The community pet never breeds (p.community check).
   * LIVE from 972,716 (null would make it inert, identical to the old rules). */
  var ACTIVATE_WIZ_BREED_BLOCK = 972716;
  function wizBreedOn(b) { return ACTIVATE_WIZ_BREED_BLOCK != null && b != null && b >= ACTIVATE_WIZ_BREED_BLOCK; }
  var WIZ_SIGN_MIN = 0.00000001;                    // Join us sign claim: any amount, 1 sat of XCPETS is enough
  var WIZ_SIGN_ITEM = 'sig-wizard-sign';               // the claimable sign gear id
  var WIZ_FEEDER_FROM_RETURN = true;                // a "feeder" = any wallet that burned after The Return up to and incl. the Mythic burn
  var WIZ_TOP_N = 5;                                // archive top feeders shown
  function wizColdOn(w, b) { return b != null && b >= ACTIVATE_WIZ_COLD_BLOCK && !!(w && w.wizardMythic) && b >= w.wizardMythic.block; }
  var WIZ_POOL_FROM = Infinity;                     // first block the WIZ_BATCH pieces roll (set per replay: max(gate, Mythic block + 1))
  function wizPoolOn(b) { return b != null && b >= WIZ_POOL_FROM; }
  /** wizTrack(w, r, amt): after The Return, sum burns per wallet until the Wizard's Mythic burn; record the trigger once. */
  function wizTrack(w, r, amt) { var c = w.community; if (c.returnBlock == null || w.wizardMythic) return; var T = w._wizT || (w._wizT = { by: {} });
    var over = c.burned - COMMUNITY_GOAL, part = r.tx_hash === c.returnTx ? Math.max(0, over) : amt; if (part > 0) T.by[r.source] = (T.by[r.source] || 0) + part;
    if (over + 1e-9 < communityThresholds(r.block_index)[5]) return;
    var all = Object.keys(T.by).map(function (a) { return { address: a, amount: T.by[a] }; }).sort(function (x, y) { return y.amount - x.amount || (x.address < y.address ? -1 : 1); });
    w.wizardMythic = { block: r.block_index, tx: r.tx_hash, total: over, feeders: all.length, top: all.slice(0, WIZ_TOP_N), by: T.by, claimed: {} };
    WIZ_POOL_FROM = Math.max(ACTIVATE_WIZ_COLD_BLOCK, r.block_index + 1); delete w._wizT;
    w.log.push({ block: r.block_index, tx: r.tx_hash, kind: 'wizcold', msg: 'Bitcoin Wizard reached Mythic (' + Math.floor(over) + ' burned) and went into Cold Storage' }); }
  /* LORD KEK = COMMUNITY PET #3 (owner Oct 20 2026 ~6:00 PM CT; design/lord-kek-community-pet.md). LIVE from ACTIVATE_KEK_BLOCK = 972,396 (null = all off).
   * With the gate null nothing below runs (no new world fields, no art change), so replay is identical. At launch approval set it to tip + ~6.
   *   care   = every community burn AFTER the Bitcoin Wizard's Mythic burn (w.wizardMythic, block 972,325), counted back to then (owner Q2);
   *   growth = COMMUNITY_THRESHOLDS (100x slower: hatch 69,000 ... Mythic 6,906,900), never starves, wears community rolls made from the gate on;
   *   Mythic = first burn (at/after the gate) with care >= 6,906,900 -> w.kekMythic {block, tx, total, feeders, top, by}: Cold Storage, archive #3;
   *   egg    = from the block after kekMythic the 1-in-777 hatch/pack slot gives a player Lord Kek (kekArt) instead of a Bitcoin Wizard (owner Q3);
   *            no buy button / no pet:hatchkek tag;
   *   breed  = player Lord Keks breed and make hybrids (owner Q5); hybrid art uses the Pepe body (he is a Pepe) with Kek names. */
  var ACTIVATE_KEK_BLOCK = 972396;                  // LIVE: chain tip 972,390 + 6 at launch approval (owner, Oct 20 2026 ~6:24 PM CT)
  var KEK_FROM_BLOCK = 972325;                      // the Wizard's Mythic block; burns after his Mythic burn count (documented; the replay uses w.wizardMythic)
  var KEK_CAN_BREED = true;                         // only effective once ACTIVATE_KEK_BLOCK is set and reached
  var KEK_TOP_N = 5;
  /* LORDKEK Rare Pepe card (owner Oct 20 ~6:07 PM CT): Kek-only signature Grip piece (item id 'kek-card', drawn by KekSprite as a tiny card).
   * NOT obtainable: no tag, no pool entry, no grant until the owner picks how (see design doc) and this gate is set. */
  var ACTIVATE_KEK_CARD_BLOCK = null;               // OFF
  var KEK_CARD_ITEM = 'kek-card';
  var KEK_CARD_MIN = 0.00000001;                    // pet:kekcard claim: any amount, 1 sat of XCPETS is enough
  var KEK_CARD_DROP_N = 69;                         // after the claim opens: 1 in 69 Grip rolls of a player Kek give the card
  /* Owner Oct 20 ~6:12 PM CT: free 1-sat pet:kekcard / pet:kekcard:ID claim for every wallet that fed Kek, open once he is in Cold Storage
   * (kekColdOn) AND the card gate is reached; worn at once only by a player Kek named in the tag (Grip open). Then a 1-in-69 drop on player Keks' Grip rolls. */
  function kekCardOn(w, b) { return ACTIVATE_KEK_CARD_BLOCK != null && b != null && b >= ACTIVATE_KEK_CARD_BLOCK && kekColdOn(w, b); }
  var KEK_POOL_FROM = Infinity;                     // first block the 1-in-777 slot gives Lord Kek (set per replay: kekMythic.block + 1)
  function kekOn(b) { return ACTIVATE_KEK_BLOCK != null && b != null && b >= ACTIVATE_KEK_BLOCK; }
  function kekColdOn(w, b) { return kekOn(b) && !!(w && w.kekMythic) && b > w.kekMythic.block; }
  function kekTrack(w, r, amt) { if (ACTIVATE_KEK_BLOCK == null || !w.wizardMythic || w.kekMythic || r.tx_hash === w.wizardMythic.tx) return;
    var K = w.kek || (w.kek = { fed: 0, feeds: 0, by: {} }); K.fed += amt; K.feeds++; if (amt > 0) K.by[r.source] = (K.by[r.source] || 0) + amt;
    if (r.block_index < ACTIVATE_KEK_BLOCK || K.fed + 1e-9 < COMMUNITY_THRESHOLDS[5]) return;
    var all = Object.keys(K.by).map(function (a) { return { address: a, amount: K.by[a] }; }).sort(function (x, y) { return y.amount - x.amount || (x.address < y.address ? -1 : 1); });
    w.kekMythic = { block: r.block_index, tx: r.tx_hash, total: K.fed, feeders: all.length, top: all.slice(0, KEK_TOP_N), by: K.by };
    KEK_POOL_FROM = r.block_index + 1;
    w.log.push({ block: r.block_index, tx: r.tx_hash, kind: 'kekcold', msg: 'Lord Kek reached Mythic (' + Math.floor(K.fed) + ' burned) and went into Cold Storage' }); }
  /* ---------------------------------------------------------------- FUNTRUMP = community pet #4 (branch funtrump-community, PREVIEW, NOT approved/deployed;
   * owner decision Oct 22 2026 10:13 PM CT; design/funtrump-community.md). Same pattern as Nakamoto -> Bitcoin Wizard -> Lord Kek:
   *   start  = the burn that takes Lord Kek to Mythic (w.kekMythic, pure chain data). Every community burn AFTER that burn is FUNTRUMP care;
   *   stages = COMMUNITY_THRESHOLDS (hatch 69,000 .. Mythic 6,906,900), w.funtrump = { fed, feeds, by };
   *   Mythic = w.funtrumpMythic = { block, tx, total, feeders, top, by } and he goes to Cold Storage (log 'funtrumpcold');
   *   egg    = from the block after funtrumpMythic the 1-in-777 slot gives a player FUNTRUMP (ftArt) instead of Lord Kek;
   *   hybrid = 'funtrump' is a hybrid root with all 13 species + Kek/Wizard (FT_SP / ftPal / keyedRender below).
   * LIVE from 972,880. If ACTIVATE_FUNTRUMP_BLOCK were null: ftTrack returns at once, no state is written, FT_POOL_FROM stays Infinity. */
  var ACTIVATE_FUNTRUMP_BLOCK = 972880;  // LIVE: FUNTRUMP takes over (owner approved Oct 23 2026 11:36 PM CT; gate = tip + 3, owner 11:38 PM CT)
  var FUNTRUMP_CAN_BREED = true;                    // only effective once ACTIVATE_FUNTRUMP_BLOCK is set and reached
  var FT_POOL_FROM = Infinity;
  /* FUNTRUMP BREEDING (owner YES Oct 22 2026 10:47 PM CT; mirrors ACTIVATE_WIZ_BREED_BLOCK): from ACTIVATE_FT_BREED_BLOCK, and only once FUNTRUMP has reached
   * Cold Storage (Mythic, b >= FT_POOL_FROM), player FUNTRUMPs breed like any pet with the unchanged breedChild odds (different species -> hybrid 68.4773435%,
   * FUNTRUMP x FUNTRUMP -> FUNTRUMP + bred-true bonus, three-way rules for hybrid parents). A pure FUNTRUMP child is at least Rare (suit); Legendary = hoodie.
   * The community FUNTRUMP never breeds (p.community check). LIVE from 972,880 (null would make it inert). */
  var ACTIVATE_FT_BREED_BLOCK = 972880;  // = takeover gate; ftBreedOn still waits for FUNTRUMP's own Cold Storage (b >= FT_POOL_FROM), so breeding opens automatically then
  function ftBreedOn(b) { return ACTIVATE_FT_BREED_BLOCK != null && b != null && b >= ACTIVATE_FT_BREED_BLOCK && b >= FT_POOL_FROM; }
  function ftOn(b) { return ACTIVATE_FUNTRUMP_BLOCK != null && b != null && b >= ACTIVATE_FUNTRUMP_BLOCK; }
  function ftColdOn(w, b) { return ftOn(b) && !!(w && w.funtrumpMythic) && b > w.funtrumpMythic.block; }
  function ftTrack(w, r, amt) { if (ACTIVATE_FUNTRUMP_BLOCK == null || !w.kekMythic || w.funtrumpMythic || r.tx_hash === w.kekMythic.tx) return;
    var K = w.funtrump || (w.funtrump = { fed: 0, feeds: 0, by: {} }); K.fed += amt; K.feeds++; if (amt > 0) K.by[r.source] = (K.by[r.source] || 0) + amt;
    if (r.block_index < ACTIVATE_FUNTRUMP_BLOCK || K.fed + 1e-9 < COMMUNITY_THRESHOLDS[5]) return;
    var all = Object.keys(K.by).map(function (a) { return { address: a, amount: K.by[a] }; }).sort(function (x, y) { return y.amount - x.amount || (x.address < y.address ? -1 : 1); });
    w.funtrumpMythic = { block: r.block_index, tx: r.tx_hash, total: K.fed, feeders: all.length, top: all.slice(0, KEK_TOP_N), by: K.by };
    FT_POOL_FROM = r.block_index + 1;
    w.log.push({ block: r.block_index, tx: r.tx_hash, kind: 'funtrumpcold', msg: 'FUNTRUMP reached Mythic (' + Math.floor(K.fed) + ' burned) and went into Cold Storage' }); }
  /** ftArt(bh, id, b): a FUNTRUMP egg = a normal egg roll with species 'funtrump' (FuntrumpSprite). */
  /* TWO LOOKS BY TIER (owner Oct 22 2026 10:34 PM CT): SUIT FUNTRUMP = Rare (tier 2), HOODIE FUNTRUMP = Legendary (tier 3). Player FUNTRUMP eggs roll
   * Rare or Legendary like the Wizard 1000:300 rule (PROPOSED, open question): sha(seed id + ':' + hatch block + 'XCPETS:v2:fttier') first 12 hex
   * mod 1300 < 300 -> Legendary/hoodie (23.08%), else Rare/suit (76.92%). Stats get the tier bonus difference (same as wizardArt). The community pet
   * itself wears the SUIT (FuntrumpSprite.COMMUNITY_LOOK, open question). */
  var FT_RARE_W = 1000, FT_LEG_W = 300;
  function ftRollTier(id, b) { return specialRollTier('funtrump', id, b); } /* same salt + odds as before (shared roll) */
  function ftLookOfTier(t) { return t >= 3 ? 'hoodie' : 'suit'; }
  function ftArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }), FT = ftRollTier(id, b); art.species = 'funtrump'; if (!specialNamesOn(b)) art.defaultName = 'FUNTRUMP';
    if (PetCore.TIERS[FT]) { var L0 = PetCore.TIERS[art.tierIndex], L1 = PetCore.TIERS[FT], d = L1.statBonus - L0.statBonus; Object.keys(art.baseStats).forEach(function (k) { art.baseStats[k] = Math.max(1, art.baseStats[k] + d); }); art.tierIndex = FT; art.tier = L1.id; }
    art.ftLook = ftLookOfTier(art.tierIndex); return noBornShades(art); }
  /* HOMER PEPE (community pet #5, branch homerpepe-community, PREVIEW ONLY, owner Oct 26 2026). Takes over when FUNTRUMP reaches Mythic (w.funtrumpMythic):
   *   care   = every feed after FUNTRUMP's Mythic burn counts toward Homer (w.homer = { fed, feeds, by }), COMMUNITY_THRESHOLDS (100x slower);
   *   Mythic = w.homerMythic = { block, tx, total, feeders, top, by }, Cold Storage (log 'homercold'), one halving (coldStorageAfterKek);
   *   egg    = from the block after homerMythic the 1-in-777 slot gives HOMER PEPE (hpArt) instead of FUNTRUMP; tier Rare or Legendary (SPECIAL_TIER.homer);
   *   breed  = breedable after his Cold Storage once ACTIVATE_HP_BREED_BLOCK is set; hybrid root with every species (HP_SP below).
   * ALL GATES NULL: homerTrack returns at once, nothing is written, HP_POOL_FROM stays Infinity -> replay unchanged. */
  var ACTIVATE_HOMER_BLOCK = 973341;   // deploy Oct 26 2026 ~10:40 PM CT: tip 973,335 + 6 (owner approved 10:18 PM CT). RULE gate only (before FUNTRUMP's Mythic); Homer then lands the exact block FUNTRUMP enters Cold Storage (COMMUNITY_HANDOFF)
  var ACTIVATE_HP_BREED_BLOCK = 973341; // = ACTIVATE_HOMER_BLOCK (FUNTRUMP precedent); hpBreedOn still waits for his own Cold Storage (b >= HP_POOL_FROM)
  var HP_POOL_FROM = Infinity;
  function hpOn(b) { return ACTIVATE_HOMER_BLOCK != null && b != null && b >= ACTIVATE_HOMER_BLOCK; }
  function hpBreedOn(b) { return ACTIVATE_HP_BREED_BLOCK != null && b != null && b >= ACTIVATE_HP_BREED_BLOCK && b >= HP_POOL_FROM; }
  function hpColdOn(w, b) { return hpOn(b) && !!(w && w.homerMythic) && b > w.homerMythic.block; }
  /* THE WHITE RABBIT (community pet #6, branch whiterabbit-community, PREVIEW ONLY, owner Nov 4 2026). Takes over when Homer Pepe reaches Mythic (w.homerMythic):
   *   care   = every feed after Homer's Mythic burn counts toward the Rabbit (w.rabbit = { fed, feeds, by }), COMMUNITY_THRESHOLDS (standard target, never halves);
   *   Mythic = w.rabbitMythic = { block, tx, total, feeders, top, by }, Cold Storage (log 'rabbitcold'), one halving (coldStorageAfterKek);
   *   egg    = from the block after rabbitMythic the 1-in-777 slot gives THE WHITE RABBIT (wrArt) instead of Homer; tier Rare or Legendary (SPECIAL_TIER.rabbit);
   *   breed  = breedable after his Cold Storage once ACTIVATE_WR_BREED_BLOCK is set; hybrid root with every species (WR_SP below).
   * ALL GATES NULL: the rabbit hand-off returns at once, nothing is written, WR_POOL_FROM stays Infinity -> replay unchanged.
   * Launch: set ACTIVATE_RABBIT_BLOCK = deploy tip + ~6 BEFORE Homer's Mythic (and ACTIVATE_WR_BREED_BLOCK = the same block, Homer precedent). */
  var ACTIVATE_RABBIT_BLOCK = 974815;   // GO LIVE Nov 6 2026 ~7:05 AM CT: tip 974809 (api.counterparty.io:4000 + api.unspendablelabs.com:4000 both) + 6. COMMUNITY_HANDOFF still lands him the exact block Homer enters Cold Storage (after:'homerMythic').
  var ACTIVATE_WR_BREED_BLOCK = 974815; // = ACTIVATE_RABBIT_BLOCK (Homer precedent); wrBreedOn also waits for his own Cold Storage (b >= WR_POOL_FROM)
  var WR_POOL_FROM = Infinity;
  function wrOn(b) { return ACTIVATE_RABBIT_BLOCK != null && b != null && b >= ACTIVATE_RABBIT_BLOCK; }
  function wrBreedOn(b) { return ACTIVATE_WR_BREED_BLOCK != null && b != null && b >= ACTIVATE_WR_BREED_BLOCK && b >= WR_POOL_FROM; }
  function wrColdOn(w, b) { return wrOn(b) && !!(w && w.rabbitMythic) && b > w.rabbitMythic.block; }
  /* GROYPER (community pet #7, PREVIEW ONLY, owner picked him Nov 4 2026; art traced from the owner's drawing Nov 24 2026). Takes over when the White Rabbit reaches Mythic (w.rabbitMythic):
   *   care   = every feed after the Rabbit's Mythic burn counts toward Groyper (w.groyper = { fed, feeds, by }), COMMUNITY_THRESHOLDS (standard target, never halves);
   *   Mythic = w.groyperMythic = { block, tx, total, feeders, top, by }, Cold Storage (log 'groypcold'), one halving (coldStorageAfterKek), raiser prizes (RAISER_PRIZES.groyper);
   *   egg    = from the block after groyperMythic the 1-in-777 slot gives GROYPER (gpArt) instead of the White Rabbit; tier Rare or Legendary (SPECIAL_TIER.groyper);
   *   breed  = breedable after his Cold Storage once ACTIVATE_GP_BREED_BLOCK is set; hybrid root with every species (GP_SP below).
   * ALL GATES NULL: the groyper hand-off returns at once, nothing is written, GP_POOL_FROM stays Infinity -> replay unchanged.
   * Launch: set ACTIVATE_GROYPER_BLOCK = deploy tip + ~6 BEFORE the Rabbit's Mythic (and ACTIVATE_GP_BREED_BLOCK = the same block, Rabbit precedent). */
  var ACTIVATE_GROYPER_BLOCK = 977400;   // GO (owner Nov 24 2026 ~10:25 PM CT: "yeah go on this"): tip ~977,320 (server, 03:51 UTC 977,316) + ~80 so the gate is still ahead when the PR merges. Rule gate only: Groyper shows and is fed only from the White Rabbit's Mythic burn (COMMUNITY_HANDOFF[2])
  var ACTIVATE_GP_BREED_BLOCK = 977400; // = ACTIVATE_GROYPER_BLOCK (Rabbit precedent); gpBreedOn also waits for his own Cold Storage (b >= GP_POOL_FROM)
  var GP_POOL_FROM = Infinity;
  function gpOn(b) { return ACTIVATE_GROYPER_BLOCK != null && b != null && b >= ACTIVATE_GROYPER_BLOCK; }
  function gpBreedOn(b) { return ACTIVATE_GP_BREED_BLOCK != null && b != null && b >= ACTIVATE_GP_BREED_BLOCK && b >= GP_POOL_FROM; }
  /* gpLive(b) (owner Nov 24 2026: "it should just replace white rabbit when rabbit goes to cold storage"): Groyper exists in the game only from the block after
   * the White Rabbit's Mythic burn (WR_POOL_FROM, set by the hand-off and by reindex). Before that the gate changes nothing: no gear in roll pools, no hybrid parts. */
  function gpLive(b) { return gpOn(b) && b != null && b >= WR_POOL_FROM; }
  function gpColdOn(w, b) { return gpOn(b) && !!(w && w.groyperMythic) && b > w.groyperMythic.block; }
  /* COMMUNITY HAND-OFF (standing owner rule, Oct 26 2026): each new community pet lands the SAME moment the previous one enters Cold Storage.
   * Generic for pet #5 onward (Lord Kek / FUNTRUMP keep their live code unchanged): a pet's care counts every burn after the previous pet's Mythic
   * burn (that burn itself excluded); it shows as the community pet from that point once its rule gate (deploy tip + ~6, set BEFORE the previous pet's
   * Mythic) is reached. Target = the STANDARD community target COMMUNITY_THRESHOLDS[5]; it never halves (only costs halve). Add pet #6 as a new entry. */
  var COMMUNITY_HANDOFF = [
    { id: 'homer', name: 'HOMER PEPE', after: 'funtrumpMythic', key: 'homer', rec: 'homerMythic', log: 'homercold', gate: function () { return ACTIVATE_HOMER_BLOCK; }, onCold: function (b) { HP_POOL_FROM = b + 1; } },
    { id: 'rabbit', name: 'THE WHITE RABBIT', after: 'homerMythic', key: 'rabbit', rec: 'rabbitMythic', log: 'rabbitcold', gate: function () { return ACTIVATE_RABBIT_BLOCK; }, onCold: function (b) { WR_POOL_FROM = b + 1; } }, /* LIVE from 974,815 */
    { id: 'groyper', name: 'GROYPER', after: 'rabbitMythic', key: 'groyper', rec: 'groyperMythic', log: 'groypcold', gate: function () { return ACTIVATE_GROYPER_BLOCK; }, onCold: function (b) { GP_POOL_FROM = b + 1; } } /* PREVIEW (community pet #7), inert while the gate is null */
  ];
  function handoffOf(id) { return COMMUNITY_HANDOFF.filter(function (H) { return H.id === id; })[0] || null; }
  function handoffPrev(w, id) { var H = handoffOf(id); return H && w ? w[H.after] || null : null; } /* previous pet's Cold Storage record = this pet's start */
  function handoffTrack(w, r, amt, H) { var P = w[H.after]; if (H.gate() == null || !P || w[H.rec] || r.tx_hash === P.tx) return;
    var K = w[H.key] || (w[H.key] = { fed: 0, feeds: 0, by: {} }); K.fed += amt; K.feeds++; if (amt > 0) K.by[r.source] = (K.by[r.source] || 0) + amt;
    if (r.block_index < H.gate() || K.fed + 1e-9 < COMMUNITY_THRESHOLDS[5]) return;
    var all = Object.keys(K.by).map(function (a) { return { address: a, amount: K.by[a] }; }).sort(function (x, y) { return y.amount - x.amount || (x.address < y.address ? -1 : 1); });
    w[H.rec] = { block: r.block_index, tx: r.tx_hash, total: K.fed, feeders: all.length, top: all.slice(0, KEK_TOP_N), by: K.by };
    H.onCold(r.block_index);
    w.log.push({ block: r.block_index, tx: r.tx_hash, kind: H.log, msg: H.name + ' reached Mythic (' + Math.floor(K.fed) + ' burned) and went into Cold Storage' }); }
  function homerTrack(w, r, amt) { handoffTrack(w, r, amt, COMMUNITY_HANDOFF[0]); }
  function rabbitTrack(w, r, amt) { handoffTrack(w, r, amt, COMMUNITY_HANDOFF[1]); }
  function groyperTrack(w, r, amt) { handoffTrack(w, r, amt, COMMUNITY_HANDOFF[2]); } /* GROYPER (PREVIEW): returns at once while ACTIVATE_GROYPER_BLOCK is null */
  function gpArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }); art.species = 'groyper'; if (!specialNamesOn(b)) art.defaultName = 'Groyper'; setArtTier(art, specialRollTier('groyper', id, b)); /* Rare or Legendary */ return noBornShades(art); } /* THE WHITE RABBIT (PREVIEW): returns at once while ACTIVATE_RABBIT_BLOCK is null */
  function wrArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }); art.species = 'rabbit'; if (!specialNamesOn(b)) art.defaultName = 'White Rabbit'; setArtTier(art, specialRollTier('rabbit', id, b)); /* Rare or Legendary */ return noBornShades(art); }
  function hpArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }); art.species = 'homer'; if (!specialNamesOn(b)) art.defaultName = 'Homer Pepe'; setArtTier(art, specialRollTier('homer', id, b)); /* Rare or Legendary */ return noBornShades(art); }
  /** kekArt(bh, id, b): a Lord Kek egg = a normal egg roll (tier, stats, background) with species 'kek' (KekSprite, player palette). */
  function kekArt(bh, id, b) { var art = PetCore.generate({ blockHash: bh, petId: id, blockHeight: b }); art.species = 'kek'; if (!specialNamesOn(b)) art.defaultName = 'Kek'; if (specialTierOn(b)) setArtTier(art, specialRollTier('kek', id, b)); /* COMMUNITY-SPECIES TIER: Rare or Legendary */ return noBornShades(art); }
  /* ---------------------------------------------------------------- HALVING (owner approved Oct 22 2026; design/halving-schedule.md)
   * Halving 1 = STAR LORD KEK defeats Lord Kek: the burn that takes Lord Kek's care to Mythic (w.kekMythic, pure chain data) + HALVING_DELAY blocks,
   * never before ACTIVATE_HALVING_BLOCK (so a defeat that happened before this code shipped starts halving 1 at the launch block, never rewriting history).
   * Halving 2+ = one per NEW COMMUNITY PET (owner, Oct 22 2026): COMMUNITY_PET_ARRIVAL_BLOCKS[i] + HALVING_DELAY (owner sets each arrival block; arrivals
   * at or before halving 1 add nothing). No floor. Costs are judged at the burn's own block. There is NO series concept: a halving only halves every
   * burn price (base / 2^halvings). Care thresholds, meal sizes and the care a meal adds never change: a meal still adds its base care (e.g. 9,200)
   * and only what it costs drops (mealCost), so every pet keeps growing at today's pace (~day 9 to Mythic). XCPETS has 8 decimals. */
  var ACTIVATE_HALVING_BLOCK = 972641;  // deploy Oct 22 2026 ~12:20 PM CT: tip 972,635 + 6 (owner approved)
  var HALVING_DELAY = 6;
  var COMMUNITY_PET_ARRIVAL_BLOCKS = []; // halving 2, 3, ...: block each new community pet arrives (owner sets; empty = no more halvings)
  var ACTIVATE_COMMUNITY_TRIGGER_BLOCK = 972646; // deploy Oct 22 2026 ~12:50 PM CT: tip 972,640 + 6 (owner approved). Arrivals before it are ignored; no-series rules are inert before halving 1 anyway
  function halvingOn(b) { return ACTIVATE_HALVING_BLOCK != null && b != null && b >= ACTIVATE_HALVING_BLOCK; }
  function halving1Block(w) { return ACTIVATE_HALVING_BLOCK == null || !w || !w.kekMythic ? null : Math.max(w.kekMythic.block + HALVING_DELAY, ACTIVATE_HALVING_BLOCK); }
  /* AUTO HALVING (owner rule Oct 24 2026 12:02 AM CT; LIVE from ACTIVATE_AUTO_HALVING_BLOCK = 972,889): every time a community pet goes to Cold Storage the next pet
   * takes its place and there is exactly ONE halving, 6 blocks after that Cold Storage block. Halving 1 = Lord Kek (unchanged, halving1Block: Cold
   * Storage 972,869 -> 972,875). Halving N (N >= 2) = Cold Storage block of community pet N (after Lord Kek: FUNTRUMP = w.funtrumpMythic, ...) + 6,
   * pure replay data, no hand-set block. A new pet's ARRIVAL adds nothing. Bitcoin Wizard's Cold Storage was before the halving system and never counts.
   * Gate: from ACTIVATE_AUTO_HALVING_BLOCK, and a halving never starts before the gate (max with the gate, like halving 1), so history is never
   * rewritten. null = OFF: the old COMMUNITY_PET_ARRIVAL_BLOCKS path (empty) is used, identical to main. */
  var ACTIVATE_AUTO_HALVING_BLOCK = 972889;
  function autoHalvingOn() { return ACTIVATE_AUTO_HALVING_BLOCK != null; }
  function coldStorageAfterKek(w) { return [w && w.funtrumpMythic, w && w.homerMythic, w && w.rabbitMythic, w && w.groyperMythic].filter(function (x) { return x && x.block != null; }).map(function (x) { return x.block; }); } /* add each later community pet's Mythic record here */
  function halvingBlocks(w) { var h1 = halving1Block(w); if (h1 == null) return []; var out = [h1];
    if (autoHalvingOn()) { coldStorageAfterKek(w).forEach(function (cs) { out.push(Math.max(cs + HALVING_DELAY, ACTIVATE_AUTO_HALVING_BLOCK, out[out.length - 1] + 1)); }); return out; }
    COMMUNITY_PET_ARRIVAL_BLOCKS.forEach(function (L) { if (L >= ACTIVATE_COMMUNITY_TRIGGER_BLOCK && L + HALVING_DELAY > h1) out.push(Math.max(L + HALVING_DELAY, out[out.length - 1] + 1)); }); return out; }
  function eraAt(w, b) { if (!halvingOn(b)) return 0; var n = 0; halvingBlocks(w).forEach(function (g) { if (g >= PAUSE_FROM && inPause(b)) return; if (clock(b) >= g - pauseLen(g > 0 ? g - 1 : 0)) n++; }); return n; }
  function r8(x) { return Math.round(x * 1e8) / 1e8; }
  function costAt(w, base, b, feed) { var e = eraAt(w, b), f = fireFactor(w, b, feed); return e || f !== 1 ? r8(base / Math.pow(2, e) * f) : base; }
  function fullAt(w, base, b) { var e = eraAt(w, b); return e ? r8(base / Math.pow(2, e)) : base; } /* era price, no sale */
  /** below(w, amt, base, b): true when amt doesn't pay base at block b (era 0: the exact old comparison, so replay is unchanged). */
  function below(w, amt, base, b) { return eraAt(w, b) || priceSale(w, b) ? amt + 5e-9 < costAt(w, base, b) : amt < base; }
  /** mealCost(w, p, care, b): XCPETS a meal that adds `care` costs at block b. MEAL FIX (owner, Oct 22 2026): care per meal stays the meal's base
   * value; only the price halves (and the Fire Sale factor applies), so a halving never slows growth. Era 0, no sale: cost === care (replay unchanged). */
  function mealCost(w, p, care, b, full) { var e = eraAt(w, b), f = full ? 1 : fireFactor(w, b, true); return e === 0 && f === 1 ? care : r8(care / Math.pow(2, e) * f); }
  function costsAt(w, b) { var o = {}; Object.keys(COSTS).forEach(function (k) { o[k] = COSTS[k] < 1 ? COSTS[k] : costAt(w, COSTS[k], b); }); o.feedMin = costAt(w, COSTS.feedMin, b, true); o.cquick = FEED_QUICK.map(function (x) { return costAt(w, x, b, true); }); o.sale = !!saleAt(w, b); o.breed = costAt(w, breedCost(b), b); o.hatch12 = costAt(w, 690, b); o.hatch144 = costAt(w, 6900, b); o.hatchzap = costAt(w, ELECTRIC_COST, b); o.era = eraAt(w, b); return o; }
  /** syncCosts(w, b): UI only. Updates the exported COSTS copy (UI_COSTS) to the price at block b; the replay always uses the base COSTS. */
  function syncCosts(w, b) { var c = costsAt(w, b); Object.keys(UI_COSTS).forEach(function (k) { if (c[k] != null) UI_COSTS[k] = c[k]; }); UI_COSTS.cquick = c.cquick; UI_COSTS.hatch12 = c.hatch12; UI_COSTS.hatch144 = c.hatch144; UI_COSTS.hatchzap = c.hatchzap; UI_COSTS.era = c.era; UI_COSTS.sale = c.sale; return UI_COSTS; }
  var UI_COSTS = Object.assign({}, COSTS);
  /** planAmount(w, plan, b): UI only (tx builder). A fixed-price plan (hatch / dozen / case / roll / spin / fight / accept / breed / community roll) or a
   * single feed gets the amount at block b; plans are returned unchanged in era 0, and 1-sat / community-feed plans are never touched. */
  function planAmount(w, plan, b) { if (plan && plan.tag && huntRulesOn(b)) { var ht = parseTag(plan.tag), hz = ht && ht.action === 'fight' && w.byId[ht.b]; if (isZ(hz) && (liveAt(w, hz, b), hz.feral)) return Object.assign({}, plan, { amount: huntQuote(w, ht.a, ht.b, b).amount }); } if (!plan || !plan.tag || (!eraAt(w, b) && !saleAt(w, b) && !(breed135On(b) && /^pet:(breed|rug):/i.test(plan.tag)))) return plan; var t = parseTag(plan.tag), base = null; if (!t) return plan;
    if (t.action === 'hatch') base = COSTS.hatch; else if (t.action === 'pack' || t.action === 'zap') base = t.cost; else if (t.action === 'roll' || t.action === 'spin') base = COSTS.roll;
    else if (t.action === 'accept') base = acceptCost(w, t.fightId);
    else if (t.action === 'sd') base = COSTS.sd; else if (t.action === 'tt') base = modeTeamCost(w, t.a); else if (t.action === 'join') base = COSTS.join; /* arena modes: full base, then halving / fire sale */
    else if (t.action === 'dip') base = DIP_COST; /* POOL DIP */
    else if (t.action === 'breed') base = breedCost(b); else if (t.action === 'fight' || t.action === 'croll') base = COSTS[t.action];
    else if (t.action === 'ad') base = RUG_AD_COST * ((t.ids && t.ids.length) || 1); else if (t.action === 'rug') base = rugCost(b); /* Rug Me: same base + halving / fire sale as breed (replay: below(.., COSTS.breed, b)) */
    else if (t.action === 'feed' && w.byId && w.byId[t.petId]) { var q = w.byId[t.petId]; if (q.nextMeal > 0) return Object.assign({}, plan, { amount: q.nextMeal }); return plan; }
    if (base == null || !(Number(plan.amount) >= costAt(w, base, b))) return plan; return Object.assign({}, plan, { amount: costAt(w, base, b) }); }
  function halvingInfo(w, tip) { var b = (tip || (w && w.tip) || 0) + 1, hs = halvingBlocks(w); return { gate: ACTIVATE_HALVING_BLOCK, defeat: w && w.kekMythic ? { block: w.kekMythic.block, tx: w.kekMythic.tx } : null,
      halvings: hs, era: eraAt(w, b), next: hs.filter(function (g) { return g > b - 1; })[0] || null, kekCare: w && w.kek ? w.kek.fed : 0, kekMythicCare: COMMUNITY_THRESHOLDS[5] }; }
  /* ---------------------------------------------------------------- FIRE SALES (owner approved Oct 22 2026; design/halving-schedule.md sections 6-7)
   * From ACTIVATE_FIRESALE_BLOCK, block B ARMS a sale when int(sha256(blockhash(B) + 'XCPETS:v2:fire')[0..12], 16) % 1000 < 3, no sale is armed or live,
   * the last sale ended at least FIRE_COOLDOWN (432 = 3 days) blocks before B, and B is not in the Lord Kek blackout [defeat block, halving 1 + 144).
   * The sale is LIVE from B + 6 for 36 blocks [B+6, B+42). Price = base / 2^era x 0.31 (69% off) for every burn, meals and community feeding included. Amounts rounded to 1e-8 XCPETS (r8). A halving inside a sale reprices at once.
   * Deterministic: needs the hash of EVERY block from the gate (v2-chain fetches them); arms are only decided for blocks < the burn being judged.
   * A valid FULL-price discounted burn during a live sale earns one saved wheel spin: recorded in w.fireSpins[address] + w.fireSpinLog (replayed ledger
   * for the future saved-spins system; nothing is shown to players). */
  var ACTIVATE_FIRESALE_BLOCK = 972641;  // deploy Oct 22 2026 ~12:20 PM CT: tip 972,635 + 6 (owner approved)
  var FIRE_ODDS_1K = 3, FIRE_WARN = 6, FIRE_LEN = 36, FIRE_COOLDOWN = 432, FIRE_KEK_PAUSE = 144, FIRE_PAY = 0.31, FIRE_FEED_PAY = 0.31; /* owner Oct 22 2026: every fire-sale discount is 69% off, meals and community feeding included */
  var FIRE_ACTIONS = { hatch: 1, pack: 1, zap: 1, roll: 1, spin: 1, fight: 1, accept: 1, breed: 1, croll: 1, feed: 1, feedm: 1, feedl: 1, feeda: 1 };
  var FIRE_HASHES = {};                   // set per replay (the block hashes it was given)
  function fireOn(b) { return ACTIVATE_FIRESALE_BLOCK != null && b != null && b >= ACTIVATE_FIRESALE_BLOCK; }
  function fireRoll(hash) { return parseInt(sha(hash + 'XCPETS:v2:fire').slice(0, 12), 16) % 1000; }
  function fireBlackout(w, B) { if (!w || !w.kekMythic) return false; var h1 = halving1Block(w); return B >= w.kekMythic.block && (h1 == null || B < h1 + FIRE_KEK_PAUSE); }
  /** fireExtend(w, upTo): decide arms for every block <= upTo (in order; stops at the first block whose hash is unknown). */
  function fireExtend(w, upTo) { if (ACTIVATE_FIRESALE_BLOCK == null || upTo < ACTIVATE_FIRESALE_BLOCK) return; var F = w.fire || (w.fire = { next: ACTIVATE_FIRESALE_BLOCK, sales: [], missing: null });
    for (var B = F.next; B <= upTo; B++) { if (inPause(B)) { F.next = B + 1; continue; } var h = FIRE_HASHES[B]; if (!h) { F.missing = B; return; }
      var last = F.sales[F.sales.length - 1], busy = last && span(B, last.arm) < FIRE_WARN + FIRE_LEN + FIRE_COOLDOWN;
      if (!busy && !fireBlackout(w, B) && fireRoll(h) < FIRE_ODDS_1K) F.sales.push({ arm: B, start: B + FIRE_WARN, end: B + FIRE_WARN + FIRE_LEN });
      F.next = B + 1; } F.missing = null; }
  function saleAt(w, b) { if (!fireOn(b) || !w || !w.fire) return null; var L = w.fire.sales; for (var i = L.length - 1; i >= 0; i--) { var d = span(b, L[i].arm); if (d >= FIRE_WARN && d < FIRE_WARN + FIRE_LEN) return L[i]; } return null; }
  /* FIRE SALE GRACE (Jake Nov 25 2026, picked "Yes, 6-block grace"): from ACTIVATE_FIRE_GRACE_BLOCK a burn that lands in the FIRE_GRACE blocks
   * right after a sale ends is still priced at the sale price in the replay (hatches, boxes, Electric Egg cases, breeds, meals, every sale price).
   * A burn is judged at the block it lands in, and a burn signed in the last sale blocks can wait a block or two (Evan, block 977,493: 19 Electric
   * Egg cases at the sale price landed 2 blocks after the end, 73,625 XCPETS rejected). Replay only (REPLAYING): pages, planners and the
   * send check still price at full cost from the end block, the banner and fireInfo().live still end at the end block, and a grace burn earns no
   * Fire Sale spin (fireCredit reads saleAt). Below the gate nothing changes. */
  var ACTIVATE_FIRE_GRACE_BLOCK = 977560, FIRE_GRACE = 6, REPLAYING = false;
  function fireGraceOn(b) { return ACTIVATE_FIRE_GRACE_BLOCK != null && b != null && b >= ACTIVATE_FIRE_GRACE_BLOCK; }
  function graceSale(w, b) { if (!fireGraceOn(b) || !fireOn(b) || !w || !w.fire) return null; var L = w.fire.sales; for (var i = L.length - 1; i >= 0; i--) { var d = span(b, L[i].arm); if (d >= FIRE_WARN + FIRE_LEN && d < FIRE_WARN + FIRE_LEN + FIRE_GRACE) return L[i]; } return null; }
  function priceSale(w, b) { return saleAt(w, b) || (REPLAYING ? graceSale(w, b) : null); }
  function fireFactor(w, b, feed) { return priceSale(w, b) ? (feed ? FIRE_FEED_PAY : FIRE_PAY) : 1; }
  function fireInfo(w, tip) { var b = (tip || (w && w.tip) || 0) + 1, F = (w && w.fire) || { sales: [] }, last = F.sales[F.sales.length - 1] || null, live = saleAt(w, b);
    return { gate: ACTIVATE_FIRESALE_BLOCK, grace: fireGraceOn(b) ? FIRE_GRACE : 0, live: live, warning: last && b < last.start ? last : null, last: last, sales: F.sales.slice(), missing: F.missing || null, nextBlock: b }; }
  /* ---------------------------------------------------------------- SAVED WHEEL SPINS (owner approved Oct 22 2026; design/wheel-spins.md, Q2-Q5 answered)
   * From ACTIVATE_SPINS_BLOCK free gear handouts become SAVED Pepe Wheel spins that never expire:
   *   lucky drops (same roll: 25% per stage-up, 2% per meal) -> +1 spin to the pet's owner instead of an auto-rolled piece;
   *   founder free rolls (w.freeRolls) left at the gate -> converted 1:1 (one-time, logged); pet:fr is closed after the gate;
   *   Mythic overflow rolls: earned minus used, live (floor((care - 21,000) / 1,000) per discounted pet), pet:of closed after the gate;
   *   Fire Sale full-price credits (w.fireSpins ledger).
   * Spend: 1-sat pet:usespin or pet:usespin:N (N = 1-10) signed by the owner; each spin = the approved wheel rule seeded with tx + ':' + i. More than
   * the balance is rejected whole. Unchanged: community rolls, founder kit, grave gear, Join us sign + LORDKEK card keepsakes, paid pet:spin/roll. */
  var ACTIVATE_SPINS_BLOCK = 972641;      // deploy Oct 22 2026 ~12:20 PM CT: tip 972,635 + 6 (>= ACTIVATE_WHEEL_RANDOM_BLOCK)
  var SPINS_MAX_PER_BURN = 10;
  /* USE ALL SPINS (owner Oct 27 2026: 'use all spins 1 tx'): from ACTIVATE_USE_ALL_SPINS_BLOCK one 1-sat pet:usespin:all burn spends EVERY saved spin
   * the signer has at that block (no per-burn cap). Each spin is the same wheel rule as pet:usespin:N, seeded with tx + ':' + i. 0 spins left ->
   * rejected (nothing spent). Below the gate pet:usespin:all stays an unknown tag (community food), exactly as before. pet:usespin / :1-10 unchanged. */
  var ACTIVATE_USE_ALL_SPINS_BLOCK = 973484; // tip 973,478 (mempool.space; Counterparty :4000 unreachable from box, Oct 27 2026 ~8:14 PM CT) + 6
  function useAllOn(b) { return ACTIVATE_USE_ALL_SPINS_BLOCK != null && b != null && b >= ACTIVATE_USE_ALL_SPINS_BLOCK && spinsOn(b); }
  /* wheel pool once per burn (speed fix, results identical): a multi-spin burn builds the pet pool (wheelPool + liveAt + total wheelWt) ONCE at block b.
   * Same block, so liveAt is a no-op the 2nd time and a spin never changes a pet's open slots (they come from age / days fed / Mythic only).
   * WHEEL_POOL_EACH_SPIN = the old per-spin rebuild, kept only so tools/use-all-spins-test.js can prove the results are identical. */
  var WHEEL_POOL_EACH_SPIN = false;
  function spinsOn(b) { return ACTIVATE_SPINS_BLOCK != null && b != null && b >= ACTIVATE_SPINS_BLOCK; }
  function spinRec(w, a) { w.spins = w.spins || {}; return w.spins[a] || (w.spins[a] = { earned: 0, used: 0, log: [] }); }
  function earnSpin(w, a, b, tx, src, n) { if (!a) return; var R = spinRec(w, a); n = n || 1; R.earned += n; R.log.push({ block: b, tx: tx || null, src: src, n: n }); }
  /* player-tutorial reward (owner pick Oct 25 2026): 7-DAY STREAK SPIN. From ACTIVATE_STREAK_SPIN_BLOCK an owner who feeds at least one of their
   * own pets on 7 chain days in a row earns +1 saved Pepe Wheel spin, once per wallet. A feed only counts if that pet hatched before the streak's
   * first chain day began and the feed burn is at or after the gate. Community pets never count. Replayed history only. */
  var ACTIVATE_STREAK_SPIN_BLOCK = 973100; // tip 973094 + 6 (Oct 25 2026)
  var STREAK_SPIN_DAYS = 7;
  function streakSpinOn(b) { return ACTIVATE_STREAK_SPIN_BLOCK != null && b != null && b >= ACTIVATE_STREAK_SPIN_BLOCK && spinsOn(b); }
  function streakFeed(w, a, q, b, tx) { if (!streakSpinOn(b) || !a || !q || q.community || (q.art && q.art.community)) return;
    w.streakSpin = w.streakSpin || {}; var S = w.streakSpin[a] || (w.streakSpin[a] = { start: null, last: null, len: 0, done: null }); if (S.done != null) return;
    var d = day(b); if (S.last === d) return; var hb = q.hatchBlock != null ? q.hatchBlock : b;
    if (S.last != null && S.last === d - 1) { if (hb >= S.start * BLOCKS_PER_DAY) return; S.len++; S.last = d; }
    else { if (hb >= d * BLOCKS_PER_DAY) return; S.start = d; S.last = d; S.len = 1; }
    if (S.len >= STREAK_SPIN_DAYS) { S.done = b; earnSpin(w, a, b, tx, 'streak7', 1); } }
  /** spinsGate(w, b): one-time conversion at the first block >= the gate: founder free-roll credits left -> spins (overflow is counted live). */
  function spinsGate(w, b) { if (!spinsOn(b) || w._spinsConv) return; w._spinsConv = ACTIVATE_SPINS_BLOCK; var fr = w.freeRolls || {};
    Object.keys(fr).sort().forEach(function (a) { if (fr[a] > 0) { earnSpin(w, a, ACTIVATE_SPINS_BLOCK, null, 'founder', fr[a]); fr[a] = 0; } }); }
  function overflowSpins(w, a, b) { var n = 0; (w.pets || []).forEach(function (p) { if (p.owner === a && !p.community) n += overflowLeft(w, p, b); }); return n; }
  /** spinsLeft(w, addr, b, pendingTags): saved spins left (earned + fire credits + overflow left - used - unconfirmed pet:usespin burns). */
  function spinsLeft(w, a, b, pendingTags) { if (!w || !a) return 0; b = b != null ? b : (w.tip || 0) + 1; if (!spinsOn(b)) return 0; var R = (w.spins && w.spins[a]) || { earned: 0, used: 0 },
      pend = 0; (pendingTags || []).forEach(function (g) { var t = parseTag(g); if (t.action === 'usespin' || t.action === 'usespint') pend += t.all ? Infinity : t.n; }); /* an unconfirmed pet:usespin:all spends them all */
    return Math.max(0, R.earned + ((w.fireSpins && w.fireSpins[a]) || 0) + overflowSpins(w, a, b) - R.used - pend); }
  function useAllSpinsPlan(n) { return { tag: 'pet:usespin:all', amount: COSTS.froll, n: n, all: true, label: 'Use all ' + (n != null ? n + ' ' : '') + 'saved spins' }; }
  function useSpinPlan(n) { n = Math.max(1, Math.min(SPINS_MAX_PER_BURN, n | 0)); return { tag: 'pet:usespin' + (n > 1 ? ':' + n : ''), amount: COSTS.froll, label: 'Use ' + n + ' saved spin' + (n === 1 ? '' : 's') }; }
  /* PICKED-PET SPINS (gear-target-fix-1102, owner Nov 2 2026 [pt2652u]; LIVE from block 974,279 [pt2654u]). Problem: pet:usespin:all sent every saved spin to a
   * random living pet of the signer (the wheel rule), and Discard only hides a pet in one browser, so 1,011 of the owner's 1,157 spins on
   * Nov 1 (tx 38a32dc6…, block 974,216) landed on pets he never fed. From ACTIVATE_SPIN_TARGET_BLOCK a saved spin lands ONLY on pets the player
   * picks in the burn itself:
   *   pet:ut:N:AA:RUNS   N = how many saved spins (1-9999) or ALL; AA:RUNS = the picked pets, same anchor + runs encoding as pet:fr, counted
   *                      in the signer's SPIN LIST at the anchor A: spinList(w, signer, A, b) = refList without the Mythic exclusion (pets the
   *                      signer owned at A, hatched by A, not released by A, alive at A, sorted by pet number). Mythics can be picked.
   *   Each spin is the same wheel rule as pet:usespin (seed tx + ':' + i, tier weights 1/2/4/8, pets with an open slot first), but the wheel
   *   only holds the picked pets that are still the signer's, alive and not released at the burn. No picked pet left -> rejected, nothing spent.
   *   More than the balance -> rejected whole (same as pet:usespin:N). ALL with 0 left -> rejected.
   * From the same block pet:usespin, pet:usespin:N and pet:usespin:all (and the 'use all spins' part of pet:dc) are rejected with nothing spent:
   * the spins stay saved until the player picks pets. Paid pet:spin is unchanged. Before the gate pet:ut / pet:rw are unknown pet: tags
   * (community food) and every old tag replays exactly as before. Gate: null placeholder, set to tip + 6 at deploy. */
  var ACTIVATE_SPIN_TARGET_BLOCK = 974279; /* LIVE Nov 2 2026 (owner 'Yes and yes' [pt2654u]): tip 974273 + 6 */
  var UT_PREFIX = 'pet:ut:', UT_MAX_N = 9999;
  function spinTargetOn(b) { return ACTIVATE_SPIN_TARGET_BLOCK != null && b != null && b >= ACTIVATE_SPIN_TARGET_BLOCK && spinsOn(b); }
  /** spinList(w, src, A, b): the signer's pets a pet:ut / pet:rw run counts over (like refList, but Mythics stay in: they wear gear too). */
  function spinList(w, src, A, b) { return w.pets.filter(function (p) { return !p.community && p.hatchBlock != null && p.hatchBlock <= A && frOwnedAt(w, p, src, A) && !(p.released && !(typeof p.released === 'number' && p.released > A)) && !frDeadAt(w, p, b, A) && !deadPlaceGone(w, p, A, b) && !(spinHdAnchorOn(b) ? hdHiddenAt(p, src, A, b) : hdHidden(p, src, b)); }).sort(function (x, y) { return x.id - y.id; }); }
  /** runIds(list, runs): pet numbers at the taken places (skip, take, skip, take…). */
  function runIds(list, runs) { var o = [], pos = 0; for (var q = 0; q < runs.length; q++) { if (q % 2 === 0) { pos += runs[q]; continue; } for (var j = 0; j < runs[q] && pos < list.length; j++) o.push(list[pos++].id); } return o; }
  /** targetIds(w, src, t, b): the picked pet numbers of a parsed pet:ut / pet:rw tag landing at block b. */
  function targetIds(w, src, t, b) { return t && t.runs ? runIds(spinList(w, src, frAnchor(b, t.a), b), t.runs) : []; }
  /** targetPool(w, src, ids, b): the wheel for a picked-pet spin = picked pets still the signer's, alive, not released (open slot first, like wheelPool). */
  function targetPool(w, src, ids, b) { var S = new Set(ids), L = wheelPets(w, src, b, true).filter(function (p) { return S.has(p.id); }), o = L.filter(function (p) { return (p.openSlots || []).length > 0; }); return o.length ? o : L; }
  /** runBodies(ref, ids, bodyMax): pack the picked pets (all must be in ref) into run bodies of <= bodyMax characters; null if one is not in ref. */
  function runBodies(ref, ids, bodyMax) { var want = new Set(ids), v = ref.map(function (p) { return want.has(p.id) ? 1 : 0; }); if (v.reduce(function (a, x) { return a + x; }, 0) !== want.size) return null;
    var blocks = [], i; for (i = 0; i < v.length; i++) if (v[i] === 1) { var s0 = i; while (i < v.length && v[i] === 1) i++; blocks.push([s0, i - s0]); }
    var out = [], cur = null; function close() { if (cur) out.push({ body: cur.body, ids: cur.ids }); cur = null; }
    blocks.forEach(function (bk) { var bi = []; for (var q = bk[0]; q < bk[0] + bk[1]; q++) bi.push(ref[q].id); var add = cur ? frVar(bk[0] - cur.end) + frVar(bk[1]) : null;
      if (cur && cur.body.length + add.length <= bodyMax) { cur.body += add; cur.ids = cur.ids.concat(bi); cur.end = bk[0] + bk[1]; return; }
      close(); cur = { body: frVar(bk[0]) + frVar(bk[1]), ids: bi, end: bk[0] + bk[1] }; });
    close(); return out; }
  /** spinTargetPlans(w, owner, ids, n, nb) -> 1-sat pet:ut plans that spend n saved spins (n = 'all' or a number) on exactly the picked pets, or
   * null (gate off / nothing picked / a picked pet not in the spin list). One burn if the picks fit 34 bytes; otherwise the spins are split over
   * the burns by how many pets each burn holds (every count written out, so each burn is exact). */
  /* spinSplit(k, sizes, tot): spins per burn for a scattered pick (Nov 27 2026). Each burn rounded its share up (at least 1), so with 1,588 burns the
   * early ones used up the spins and the last 737 picked pets were left out of every burn (tools/gear-target-fix-test, Evan's wallet). Now: floor
   * of each share, every burn at least 1 while there are spins for all, the rest by largest remainder, none over UT_MAX_N; the total is k. Planner only. */
  function spinSplit(k, sizes, tot) { var nB = sizes.length, floor1 = k >= nB ? 1 : 0, c = sizes.map(function (s) { return Math.min(UT_MAX_N, Math.max(floor1, Math.floor(k * s / tot))); }), sum = c.reduce(function (a, b) { return a + b; }, 0);
    var order = sizes.map(function (s, j) { return j; }).sort(function (a, b) { return (k * sizes[b] / tot - Math.floor(k * sizes[b] / tot)) - (k * sizes[a] / tot - Math.floor(k * sizes[a] / tot)) || a - b; }), i, guard = 0;
    while (sum > k && guard++ < 1e6) { for (i = nB - 1; i >= 0 && sum > k; i--) { var j = order[i]; if (c[j] > floor1) { c[j]--; sum--; } } if (floor1 && sum > k) floor1 = 0; }
    while (sum < k && guard++ < 1e6) { var moved = false; for (i = 0; i < nB && sum < k; i++) { var q = order[i]; if (c[q] < UT_MAX_N) { c[q]++; sum++; moved = true; } } if (!moved) break; } return c; }
  function spinTargetPlans(w, owner, ids, n, nb) { var A = w && w.tip; if (A == null || !owner || !ids || !ids.length) return null; nb = nb != null ? nb : A + 1; if (!spinTargetOn(nb)) return null;
    var have = spinsLeft(w, owner, nb), all = n === 'all' || n == null, k = all ? have : Math.min(have, Math.max(0, n | 0)); if (!(k > 0)) return null;
    var code = A % FR_ANCHOR_MOD, aa = (code < 32 ? '0' : '') + code.toString(32).toUpperCase(), ref = spinList(w, owner, A, nb);
    var nTag = all ? 'ALL' : String(Math.min(k, UT_MAX_N)), one = runBodies(ref, ids, MAX_TAG_BYTES - UT_PREFIX.length - nTag.length - 1 - 3); if (!one) return null;
    if (one.length === 1) return [{ tag: UT_PREFIX + nTag + ':' + aa + ':' + one[0].body, amount: COSTS.froll, n: k, all: all, petIds: one[0].ids, anchor: A, label: (all ? 'Use all ' + k : 'Use ' + k) + ' saved spin' + (k === 1 ? '' : 's') + ' on ' + one[0].ids.length + ' picked pet' + (one[0].ids.length === 1 ? '' : 's') }];
    var bodies = runBodies(ref, ids, MAX_TAG_BYTES - UT_PREFIX.length - 4 - 1 - 3), tot = ids.length, out = [], cs = spinSplit(k, bodies.map(function (bd) { return bd.ids.length; }), tot);
    bodies.forEach(function (bd, j) { var c = cs[j]; if (c < 1) return;
      out.push({ tag: UT_PREFIX + c + ':' + aa + ':' + bd.body, amount: COSTS.froll, n: c, petIds: bd.ids, anchor: A, label: 'Use ' + c + ' saved spin' + (c === 1 ? '' : 's') + ' on ' + bd.ids.length + ' picked pet' + (bd.ids.length === 1 ? '' : 's') }); });
    out.forEach(function (p, j) { if (out.length > 1) p.label += ' (burn ' + (j + 1) + ' of ' + out.length + ')'; }); return out.length ? out : null; }
  /* ONE-TIME RE-WEAR (gear-target-fix-1102, owner Nov 2 2026 [pt2652u]; LIVE from block 974,279, owner + G Money [pt2654u]). REWEAR_GRANTS lists use-all burns whose pieces landed on
   * pets the signer never fed. While such a burn replays, the engine notes (w._rw, not part of any pet or item) which of its pieces went onto a
   * pet with no meal yet (lastFed null at that burn). From ACTIVATE_SPIN_TARGET_BLOCK the granted wallet may send ONE 1-sat
   *   pet:rw:AA:RUNS   (picked pets, same spin-list runs as pet:ut)
   * Every noted piece that the wallet still owns and that is not grave-locked or on a dead pet comes off (worn or bagged), then goes back on,
   * best first (Legendary, then tier, then roll order), onto the picked pets: each piece tries the picked pets in turn (per slot, round robin)
   * and goes on the first one whose slot is open, that can wear it and whose slot is empty or holds a lower tier (that piece goes to the
   * stash). A piece no picked pet can take stays in the stash, unworn: still the wallet's, free to wear in the Dressing room. The take-off
   * happens once (the first pet:rw); a later pet:rw only places noted pieces still unworn in the stash (so a player with pets spread out can
   * pick them over a few burns); with none left it is rejected. Nothing else changes: no spin is spent or given, no other wallet is touched. */
  var REWEAR_GRANTS = { '38a32dc60285b3d50a4133098178709153aa6bdc2923481e94447fb3f82d2848': 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4', /* owner's use-all, block 974,216: 1,161 spins, 1,014 on never-fed pets */
    'a49beb8f9f200f1574d9a1abca9769f3a98f9c944d7e6147d09c3eb95b45d865': 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q' }; /* G Money's use-all, block 974,179: 768 spins, 725 on never-fed pets (owner 'Yes and yes' Nov 2 2026 [pt2654u]) */
  var RW_PREFIX = 'pet:rw:';
  function rwNote(w, r, src, got, unfed) { if (REWEAR_GRANTS[r.tx_hash] !== src) return; (w._rw = w._rw || {})[r.tx_hash] = { owner: src, block: r.block_index, gids: got.filter(function (x, i) { return unfed[i]; }).map(function (x) { return x.gid; }) }; }
  /** rewearGrant(w, addr): { tx, n, used } for the wallet's open re-wear grant (n = noted pieces it still owns), or null. */
  function rwLeft(w, R, a) { return R.gids.filter(function (gid) { var g = w.items[gid]; return g && g.owner === a && (!R.used || (g.on == null && g.bag == null)); }); }
  function rewearGrant(w, a) { var R = w && w._rw; if (!R || !a) return null; for (var tx in R) { if (!R.hasOwnProperty(tx) || R[tx].owner !== a) continue;
      return { tx: tx, n: rwLeft(w, R[tx], a).length, total: R[tx].gids.length, used: R[tx].used || null, burns: (R[tx].burns || []).length, block: R[tx].block }; } return null; }
  /** rewearPlans(w, owner, ids, nb) -> 1-sat pet:rw plans that re-wear the noted pieces onto exactly the picked pets (several burns when the
   * picks do not fit 34 bytes; the first burn takes every noted piece off, later ones place what is still in the stash), or null. */
  function rewearPlans(w, owner, ids, nb) { var A = w && w.tip; if (A == null || !owner || !ids || !ids.length) return null; nb = nb != null ? nb : A + 1; if (!spinTargetOn(nb)) return null; var G = rewearGrant(w, owner); if (!G || !G.n) return null;
    var code = A % FR_ANCHOR_MOD, aa = (code < 32 ? '0' : '') + code.toString(32).toUpperCase(), bd = runBodies(spinList(w, owner, A, nb), ids, MAX_TAG_BYTES - RW_PREFIX.length - 3); if (!bd || !bd.length) return null;
    return bd.map(function (x, j) { return { tag: RW_PREFIX + aa + ':' + x.body, amount: COSTS.froll, petIds: x.ids, anchor: A, label: 'Re-wear ' + (j === 0 ? G.n.toLocaleString('en-US') + ' pieces' : 'the rest') + ' on ' + x.ids.length + ' picked pet' + (x.ids.length === 1 ? '' : 's') + (bd.length > 1 ? ' (burn ' + (j + 1) + ' of ' + bd.length + ')' : '') }; }); }
  function rewearPlan(w, owner, ids, nb) { var L = rewearPlans(w, owner, ids, nb); return L ? L[0] : null; }
  function rewearRun(w, r, src, t, b, L) { var R = w._rw, tx = null; for (var k in (R || {})) if (R.hasOwnProperty(k) && R[k].owner === src) { tx = k; break; }
    if (!tx) return L(r, 'rejected', 're-wear: no re-wear grant for this wallet'); var first = !R[tx].used; if (!first && !rwLeft(w, R[tx], src).length) return L(r, 'rejected', 're-wear: nothing left in the stash to re-wear (first used at block ' + R[tx].used + ')');
    var ids = targetIds(w, src, t, b), tg = wheelPets(w, src, b, true).filter(function (p) { return ids.indexOf(p.id) >= 0; }); if (!tg.length) return L(r, 'rejected', 're-wear: no picked pet of yours is alive');
    var skip = 0, P = R[tx].gids.map(function (gid, i) { return { g: w.items[gid], i: i }; }).filter(function (x) { var g = x.g; if (!g || g.owner !== src) return false; if (!first && (g.on != null || g.bag != null)) return false;
      var h = g.on != null ? w.byId[g.on] : null; if (h) liveAt(w, h, b); if (graveLocked(w, g, b) || (h && h.dead)) { skip++; return false; } return true; });
    P.forEach(function (x) { var g = x.g; if (g.bag != null) { var bp = g.bag; if (w.bags && w.bags[bp]) { w.bags[bp] = w.bags[bp].filter(function (q) { return q !== g.gid; }); if (!w.bags[bp].length) delete w.bags[bp]; } delete g.bag; if (w.itemList && w.itemList.indexOf(g) < 0) w.itemList.push(g); } g.on = null; });
    P.sort(function (x, y) { return (y.g.legendary ? 1 : 0) - (x.g.legendary ? 1 : 0) || (y.g.tier || 0) - (x.g.tier || 0) || x.i - y.i; });
    var ptr = {}, worn = 0, perPet = {};
    P.forEach(function (x) { var g = x.g, s = ptr[g.slot] || 0;
      for (var j = 0; j < tg.length; j++) { var p = tg[(s + j) % tg.length], cur = wornIn(w, p.id, g.slot);
        if (!slotOpen(p, g.slot) || (cur && (cur.legendary ? 9 : cur.tier || 0) >= (g.legendary ? 9 : g.tier || 0))) continue;
        if (wear(w, p, g)) { g.rewornOn = p.id; worn++; perPet[p.id] = (perPet[p.id] || 0) + 1; ptr[g.slot] = (s + j + 1) % tg.length; return; } } });
    if (first) R[tx].used = b; (R[tx].burns = R[tx].burns || []).push(r.tx_hash);
    return L(r, 'rewear', 're-wear (' + (first ? 'one time' : 'more picks') + '): ' + worn + ' of ' + P.length + ' pieces now worn on ' + Object.keys(perPet).length + ' of ' + tg.length + ' picked pets · ' + (P.length - worn) + ' in your stash' + (skip ? ' · ' + skip + ' left alone (grave / dead pet)' : ''), { rewear: { tx: tx, worn: worn, stash: P.length - worn, skipped: skip, pets: perPet } }); }
  var ACTIVATE_GRAVE_GEAR_BLOCK = 972157; // deploy tip 972151 + 6 (Oct 19 2026 ~8:19 AM CT); must stay < first death block 972432
  function graveOn(b) { return b != null && b >= ACTIVATE_GRAVE_GEAR_BLOCK; }
  function gravePlan(petId, on) { return { tag: 'pet:grave:' + petId + (on === false ? ':off' : ''), amount: COSTS.froll, petId: petId, label: (on === false ? 'Cancel grave gear #' : 'Leave gear on the grave #') + petId }; }
  /** graveLocked(w, g, b): the piece rests on a flagged pet that is dead at block b (left on the grave). */
  function graveLocked(w, g, b) { if (!g) return false; if (g.grave != null) return true; var q = g.on != null ? w.byId[g.on] : null; if (!q || !q.graveGear || !graveOn(q.graveGear)) return false; if (b != null) liveAt(w, q, b); return !!q.dead; }
  function overflowRollPlan(petId) { return { tag: 'pet:of:' + petId, amount: COSTS.froll, petId: petId, label: 'Overflow roll #' + petId }; }
  function mdSweep(w, b) { if (w._mdSwept || !mythicDiscountOn(b)) return; w._mdSwept = true; (w.pets || []).forEach(function (p) { noteMythicOwner(w, p, b); }); }
  /** mythicKeepSweep(w, b): once at the MYTHIC KEEP gate, restage every pet so sold discount-Mythics revive as ascended Mythics. */
  function mythicKeepSweep(w, b) { if (!mythicKeepOn(b) || w._mythicKeepSwept) return; w._mythicKeepSwept = true;
    (w.pets || []).forEach(function (p) { if (p.community || p.released) return; var wasDead = !!p.dead;
      w._noNote = true; try { liveAt(w, p, b); } finally { w._noNote = false; }
      if (wasDead && !p.dead && p.ascended) w.log.push({ block: b, tx: null, kind: 'mythicKeep', petId: p.id, msg: '#' + p.id + ' kept its Mythic (revived): once Mythic, always Mythic' }); }); }
  function stageFor(care, th) { var s = 0; for (var k = 1; k < 6; k++) if (care >= th[k]) s = k; return s; }
  function mealFor(care, species, b, thOverride, k) { var th = thOverride || thresholdsFor(species, b); if (th.meal) th = th.meal; /* GROW FASTER: meal sizes and stops as before */ var ms = mealSizesFor(species, b); if (k > 1) ms = ms.map(function (x) { return x / k; }); if (care >= th[5]) return 0; if (care < th[1]) return th[1] - care;
    var k = Math.min(4, Math.max(1, stageFor(care, th))); return Math.min(ms[k], Math.min(th[k + 1], th[5]) - care); }
  function mealsToMythic(species) { var c = THRESHOLDS[1], n = 0; while (mealFor(c, species) > 0) { c += mealFor(c, species); n++; } return n; }
  function wizardStage(burned, b) { return stageFor(burned, b == null ? WIZARD_THRESHOLDS : communityThresholds(b)); }

  // ---------------------------------------------------------------- universal gear pool
  var CORE_SLOT = { band: 'head', crown: 'head', armor: 'body', cape: 'back', weapon: 'hand', face: 'face', back: 'back', feet: 'feet' };
  var CORE_LISTS = { band: 'BANDS', armor: 'ARMORS', cape: 'CAPES', weapon: 'WEAPONS', crown: 'CROWNS' };
  var V2_SLOT_FIX = { 'sats-stack': 'hand', 'wow-bandana': 'back' /* Doge's ★ back/Drip neckerchief */ }; // a held stack of sats, not footwear (it drew beside the pet, never on the feet)
  var CARD_FIX = { 'rare-card': 1, 'v2-nakamoto-held': 1 };
  var ALL = (function () {
    var out = [];
    Object.keys(CORE_LISTS).forEach(function (sl) { (PetCore[CORE_LISTS[sl]] || []).forEach(function (x) { if (x.id === 'none') return;
      out.push({ id: x.id, label: x.label, slot: CORE_SLOT[sl], coreSlot: sl, tier: x.t || 0, w: x.w || 10, src: 'core', origin: null, exclusive: false }); }); });
    (BonusGear.ITEMS || []).forEach(function (x) { if ((V2Gear.REMOVED || []).indexOf(x.id) >= 0) return; out.push({ id: x.id, label: ((V2Gear.HEAD_REDO || {})[x.id] || {}).label || x.label, slot: V2_SLOT_FIX[x.id] || CORE_SLOT[x.slot], coreSlot: x.slot, tier: x.tier, w: 10, src: 'bonus', origin: x.species || null, exclusive: V2Gear.isSig(x.species, x.id), overlay: true }); if (V2Gear.isSig(x.species, x.id)) { out[out.length - 1].tier = 3; out[out.length - 1].w = 5; out[out.length - 1].sig = true; } });
    (V2Gear.ITEMS || []).forEach(function (x) { out.push({ id: x.id, label: x.label, slot: x.slot, tier: x.tier, w: x.exclusive ? 5 : 10, src: 'v2', origin: x.origin, exclusive: !!x.exclusive, sig: !!x.exclusive, overlay: true, kind: x.kind, alias: x.alias, since: x.since, rollSlot: x.rollSlot, look: x.look }); });
    // polish pass 2026-10-14: the two cards are rare Legendaries (tier 3 = the top gear-power band, weight 1 = rarest roll in v2); shared, not species-locked
    out.forEach(function (x) { if (CARD_FIX[x.id]) { x.tier = 3; x.w = 1; x.card = true; } });
    return out;
  })();
  var RAW = ALL; ALL = RAW.filter(function (x) { return !x.alias; }); // alias entries (removed duplicate mug) keep their roll-pool position but resolve to the kept item
  var BY_ID = {}; ALL.forEach(function (x) { BY_ID[x.id] = x; });
  /* LORDKEK Rare Pepe card: lookup-only record (NOT in RAW/ALL, so never in any roll pool or list); only ever created by the gated claim/drop below. */
  BY_ID['kek-card'] = { id: 'kek-card', label: 'LORDKEK Rare Pepe card', slot: 'hand', tier: 3, origin: 'kek', exclusive: true, legendary: true, sig: true, noRoll: true, w: 0 };
  /* BO JACKSON GEAR: lookup-only records (NOT in RAW/ALL -> never in any roll pool, list or drop); created only by grantBo for BO_TO. */
  (V2Gear.BO_GEAR || []).forEach(function (x) { BY_ID[x[0]] = { id: x[0], label: x[1], slot: x[2], tier: 3, origin: null, exclusive: false, legendary: true, noRoll: true, bo: true, kind: x[5], overlay: true, w: 0 }; });
  /* RAREPIGEON GEAR: lookup-only records (never in any roll pool, list or drop); created only by grantRp for RP_TO. */
  (V2Gear.RP_GEAR || []).forEach(function (x) { BY_ID[x[0]] = { id: x[0], label: x[1], slot: x[2], tier: 3, origin: null, exclusive: false, legendary: true, noRoll: true, rp: true, kind: x[5], overlay: true, w: 0 }; });
  /* WHITE RABBIT RAISER PRIZES: lookup-only records (never in any roll pool, list or drop); created only by grantRaisers (community raiser prizes). */
  (V2Gear.WR_RAISER_GEAR || []).forEach(function (x) { BY_ID[x[0]] = { id: x[0], label: x[1], slot: x[2], tier: x[7], origin: null, exclusive: false, legendary: x[7] >= 3, noRoll: true, wrRaiser: true, kind: x[5], overlay: true, w: 0 }; });
  // retired + alias ids resolve to a current item (append-only pool: an old id never vanishes and is never re-rolled)
  var RETIRED = {}; (V2Gear.RETIRED || []).forEach(function (r) { RETIRED[r[0]] = r[1]; }); RAW.forEach(function (x) { if (x.alias && !RETIRED[x.id]) RETIRED[x.id] = x.alias; });
  function resolveItem(id) { var n = 0; while (id != null && !BY_ID[id] && RETIRED[id] && n++ < 8) id = RETIRED[id]; return id; }
  function itemOf(id) { return BY_ID[resolveItem(id)] || null; }
  // legendary = species-exclusive (exactly one per species). Old signature items (Rare Pepe card, Feels Good mug...) are open to all now.
  function isLegendary(it) { it = typeof it === 'string' ? BY_ID[it] : it; it = view(it); return !!(it && it.exclusive); }
  /* Lenny-only monocle (owner approved 2026-10-16): from ACTIVATE_LENNY_MONOCLE_BLOCK the Lenny-face monocle can only be rolled by / worn on a Lenny
   * (or a hybrid with a Lenny root). Gated because roll pools and worn gear (gear power) feed replay and battles. ELIG_B = the block being replayed
   * (set in handle/applyOp; after replay it stays at the last block, so UI checks use the current rules). At the block, non-Lenny wearers have it
   * taken off (kept owned). On chain at 971,783: 1 owned, worn by a Lenny (#4048), so no pet is affected. */
  var ACTIVATE_LENNY_MONOCLE_BLOCK = 971789, ELIG_B = null; // tip 971,783 + 6
  function monocleLennyOn(b) { return b != null && b >= ACTIVATE_LENNY_MONOCLE_BLOCK; }
  function lennyOk(species) { return hybridRoots(species).indexOf('lenny') >= 0; }
  /* species locks (same pattern): item -> { sp, from }. KEVIN name tag is KEVIN-only from the sig-shuffle block (owner approved 2026-10-16; hybrids with a
   * KEVIN root allowed). Non-matching wearers keep it owned but it is taken off at the block and never drawn (v2-render). rare-card stays open. */
  var SPECIES_LOCK = { 'lenny-monocle': { sp: 'lenny', from: ACTIVATE_LENNY_MONOCLE_BLOCK }, 'name-tag': { sp: 'kevin', from: 971789 /* = ACTIVATE_SIG_SHUFFLE_BLOCK */ },
    'stick': { sp: 'doge', from: 971789 /* = ACTIVATE_SIG_SHUFFLE_BLOCK (owner add-on 2026-10-16): Fetch Stick Doge-only; hybrids with a Doge root allowed; non-Doge wearers unequipped at the block, kept owned */ } };
  function lockedOut(id, species, b) { var L = SPECIES_LOCK[id]; return !!(L && b != null && b >= L.from && hybridRoots(species).indexOf(L.sp) < 0); }
  function monoSweep(w, b) { Object.keys(SPECIES_LOCK).forEach(function (id) { var L = SPECIES_LOCK[id], flag = '_lockSwept_' + id; if (w[flag] || b == null || b < L.from) return; w[flag] = true;
    Object.keys(w.items || {}).forEach(function (k) { var g = w.items[k]; if (g.item !== id || g.on == null) return; var p = w.byId[g.on]; if (p && lockedOut(id, p.species, b)) g.on = null; }); }); }
  /* SIG-GEAR SHUFFLE (owner approved 2026-10-16). From ACTIVATE_SIG_SHUFFLE_BLOCK: the "Wow" bandana leaves Doge's back/Drip ★ slot and becomes an OPEN
   * Outfits (body) piece at tier 1 (its bonus-gear tier), weight 10; Doge's new back ★ is 'sig-doge-cape' (Much-wow cape, tier 3, Doge-only, weight 5),
   * which exists in no roll pool before the block. Tier / slot / exclusivity feed roll pools and gear power, so everything goes through view(it),
   * which applies SHUFFLE only when ELIG_B (the block being replayed) is at/after the block. At the block every owned Wow bandana is re-slotted to
   * Outfits (kept owned); a worn one stays worn only if its pet's Outfits slot is open and empty, else it is taken off. */
  var ACTIVATE_SIG_SHUFFLE_BLOCK = 971789; // tip 971,783 + 6
  function shuffleOn(b) { return b != null && b >= ACTIVATE_SIG_SHUFFLE_BLOCK; }
  var SHUFFLE = { 'wow-bandana': { slot: 'body', tier: 1, w: 10, exclusive: false, sig: false } };
  /* GEAR AUDIT (owner approved 2026-10-16, "1 through 11"). From ACTIVATE_GEAR_AUDIT_BLOCK: the four open look-alike weapons (Red-candle dagger, Green-candle
   * staff, Black Swan quill, Moon rocket) drop from tier 3 to tier 2; Wojak's ash hoodie and the KEVIN name tag move to Outfits (body); Lenny's ★ held is the
   * new 'sig-lenny-teacup' and the old 'sig-lenny-held' (Monocle on a chain) leaves the roll pools (owned copies kept and wearable). Owned copies are
   * re-tiered / re-slotted at the block (gaSweep, shuffleSweep pattern: a worn moved piece stays worn only if the new slot is open and empty). */
  var ACTIVATE_GEAR_AUDIT_BLOCK = 971791; // tip 971,785 + 6
  function gaOn(b) { return b != null && b >= ACTIVATE_GEAR_AUDIT_BLOCK; }
  var GA = { 'red-dagger': { tier: 2 }, 'green-staff': { tier: 2 }, 'swan-quill': { tier: 2 }, 'moon-rocket': { tier: 2 }, 'v2-wojak-cape': { slot: 'body' }, 'name-tag': { slot: 'body' }, 'sig-lenny-held': { noRoll: true } };
  /* STAR GEAR BATCH (owner request 2026-10-16): 12 new OPEN companion pieces (V2Gear.STAR_BATCH, item.since 'star-batch') join the roll pools from
   * ACTIVATE_STAR_BATCH_BLOCK. Before it view() hides them, so every earlier roll replays exactly. No existing item changes; owners keep everything. */
  var ACTIVATE_STAR_BATCH_BLOCK = 971803; // tip 971,797 + 6
  function starBatchOn(b) { return b != null && b >= ACTIVATE_STAR_BATCH_BLOCK; }
  /* CHUD'S BEARD GEAR (owner Oct 22 2026, breeding-v2 branch): open Guise (face) piece 'v2-chud-beard', tier 1 (Uncommon), any species incl. hybrids;
   * drawn per pet by V2Render.drawBeard on the detected mouth + jaw. Gear pools are consensus: item.since 'chud-beard' keeps it out of every pool until
   * ACTIVATE_CHUD_BEARD_BLOCK is set (null = OFF, so every roll replays exactly). Appended at the END of ITEMS. No grants. */
  var ACTIVATE_CHUD_BEARD_BLOCK = 972589 /* deploy Oct 22 2026: tip 972583 + 6 */, CHUD_BEARD_ITEM = 'v2-chud-beard', BEARD_EXCLUDE = { doge: 1, mumu: 1, pepe: 1, nakamoto: 1, viking: 1 }; /* owner Oct 22 1:27-1:29 AM CT: never rolls/wears on these bodies (player pets and hybrids with that body); 'if a cosmetic looks bad on a pet, that pet doesn't get it' */
  function bodyOf(p) { return p && p.hybrid && p.hybrid.shape ? p.hybrid.shape : p ? p.species : null; }
  /* CHUD'S BEARD = HYBRID PART (owner correction Oct 22 2026 ~7:40 AM CT): from ACTIVATE_CHUD_BEARD_PART_BLOCK, Chud donates {id:'beard', kind:'face'}
   * to breeding-v2 hybrids (drawn by V2Render.drawBeard; never on BEARD_EXCLUDE bodies), and the gear piece v2-chud-beard leaves every roll pool
   * (noRoll). Pieces already owned stay owned and wearable. Before the gate nothing changes (Chud = glasses only), so replay is unchanged.
   * null on the branch: set to tip + 6 at deploy. */
  var ACTIVATE_CHUD_BEARD_PART_BLOCK = 972629; /* deploy Oct 22 2026 ~9:40 AM CT: tip 972623 + 6 */
  /* ARENA MODES (Oct 22 2026, owner approved; design/arena-modes.md + Owner answers): Sudden Death pet:sd:A:B (690 / accept 690), Tag Team
   * pet:tt:A1.A2:B1.B2 (1,380 per team; a two-owner team: lead 690 + partner pet:join:N:ID 690), accept = the usual pet:accept:N.
   * null = OFF: before the gate these tags are unknown tags (community food) exactly as before, so every past burn replays the same. Set tip + 6 at deploy. */
  var ACTIVATE_ARENA_MODES_BLOCK = 972641; // deploy Oct 22 2026 ~12:20 PM CT: tip 972,635 + 6 (owner approved)
  function modesOn(b) { return ACTIVATE_ARENA_MODES_BLOCK != null && b != null && b >= ACTIVATE_ARENA_MODES_BLOCK; }
  function fightPets(f) { return [f.a, f.a2, f.b, f.b2].filter(function (x) { return x != null; }); }
  function inOpenFight(w, id, b, except) { return w.fights.some(function (f) { return f !== except && f.status === 'open' && span(b, f.block) <= FIGHT_WINDOW && fightPets(f).indexOf(id) >= 0; }); }
  function beardPartOn(b) { return ACTIVATE_CHUD_BEARD_PART_BLOCK != null && b != null && b >= ACTIVATE_CHUD_BEARD_PART_BLOCK; }
  function beardOn(b) { return ACTIVATE_CHUD_BEARD_BLOCK != null && b != null && b >= ACTIVATE_CHUD_BEARD_BLOCK; }
  /* FUNTRUMP FLAGS (owner Oct 26 2026, branch funtrump-flags, PREVIEW): from ACTIVATE_FT_FLAGS_BLOCK (LIVE Oct 26 2026 10:45 PM CT: 973343 = tip 973337 + 6)
   * (1) the American flag (ft-us-flag, open Grip tier 2) and the Kekistan flag (ft-kek-flag, open Grip tier 1) join the roll pools (item.since 'ft-flags');
   * (2) the Gold phone (ft-gold-phone) leaves every roll pool (noRoll): owned phones stay owned and wearable; (3) ONE-TIME grant (grantKekFlags): every
   * address that owns at least one living (not dead / released / community) pet at the gate gets exactly one Kekistan flag in its stash, in address
   * order, before any burn at/after the gate. Before the gate nothing here runs. */
  var ACTIVATE_FT_FLAGS_BLOCK = 973343, FT_FLAG_GRANT_ITEM = 'ft-kek-flag';
  function ftFlagsOn(b) { return ACTIVATE_FT_FLAGS_BLOCK != null && b != null && b >= ACTIVATE_FT_FLAGS_BLOCK; }
  function kekFlagHolders(w, b) { var seen = {}; (w.pets || []).forEach(function (p) { if (!p || p.community || !p.owner) return; liveAt(w, p, b); if (p.dead || p.released) return; seen[p.owner] = 1; }); return Object.keys(seen).sort(); }
  function grantKekFlags(w, b) { if (w.kekFlagsGranted || !ftFlagsOn(b)) return; var G = ACTIVATE_FT_FLAGS_BLOCK; w.kekFlagsGranted = G; var it = BY_ID[FT_FLAG_GRANT_ITEM]; if (!it) return;
    var who = kekFlagHolders(w, G); who.forEach(function (addr) { var g = newItem(w, it, addr, 'ft-flag-grant'); g.grantBlock = G; });
    w.log.push({ block: G, tx: 'XCPETS:ft-kek-flag-grant', kind: 'grant', msg: 'Kekistan flag grant: ' + who.length + ' addresses with a living pet at block ' + G + ' got one Kekistan flag each' }); }
  function view(it) { if (!it) return it; if (it.since === 'djpepe' && !rareEggsOn(ELIG_B)) return null; if (it.since === 'chud-beard' && !beardOn(ELIG_B)) return null; if (it.id === CHUD_BEARD_ITEM && beardPartOn(ELIG_B)) it = Object.assign({}, it, { noRoll: true }); /* beard is a hybrid part now: out of every roll pool, owned pieces still wearable */ if (it.since === 'wiz-cold' && !wizPoolOn(ELIG_B)) return null; if (it.since === 'wiz-staff' && !staffOn(ELIG_B)) return null; if (it.since === 'funtrump' && !ftOn(ELIG_B)) return null; if (it.since === 'ft-flags' && !ftFlagsOn(ELIG_B)) return null; if (it.id === 'ft-gold-phone' && ftFlagsOn(ELIG_B)) it = Object.assign({}, it, { noRoll: true }); /* FUNTRUMP flags gate */ if (it.since === 'homer' && !hpOn(ELIG_B)) return null; if (it.since === 'rabbit' && !wrOn(ELIG_B)) return null; if (it.since === 'groyper' && !gpLive(ELIG_B)) return null; /* Groyper gear joins roll pools only once he is the community pet (Rabbit in Cold Storage), not at the rule gate */ /* GROYPER gear (PREVIEW): inert until ACTIVATE_GROYPER_BLOCK */ /* THE WHITE RABBIT gear (PREVIEW): inert until ACTIVATE_RABBIT_BLOCK */ /* HOMER PEPE gear: inert until ACTIVATE_HOMER_BLOCK */ /* FUNTRUMP gear: inert until ACTIVATE_FUNTRUMP_BLOCK */ if (it.since === 'star-batch' && !starBatchOn(ELIG_B)) return null; if (it.since === 'sig-shuffle' && !shuffleOn(ELIG_B)) return null; if (it.since === 'gear-audit' && !gaOn(ELIG_B)) return null;
    if (shuffleOn(ELIG_B) && SHUFFLE[it.id]) it = Object.assign({}, it, SHUFFLE[it.id]); if (gaOn(ELIG_B) && GA[it.id]) it = Object.assign({}, it, GA[it.id]); return it; }
  /** moveToSlot(w, g, slot): re-slot an owned gear piece at a rule switch-on block. A worn piece stays worn only if its pet has that slot open and
   * nothing else already sits in it; otherwise it is taken off (kept owned). Shared by the sig-shuffle and gear-audit sweeps (refactor 2026-10-16). */
  function moveToSlot(w, g, slot) { var p = g.on != null ? w.byId[g.on] : null;
    if (p) { var other = Object.keys(w.items).some(function (k2) { var o = w.items[k2]; return o !== g && o.on === p.id && o.slot === slot; }); if (other || !slotOpen(p, slot)) g.on = null; }
    g.slot = slot; }
  function gaSweep(w, b) { if (w._gaSwept || !gaOn(b)) return; w._gaSwept = true;
    Object.keys(w.items || {}).forEach(function (k) { var g = w.items[k], nv = GA[g.item]; if (!nv) return; if (nv.tier != null) g.tier = nv.tier;
      if (nv.slot && g.slot !== nv.slot) moveToSlot(w, g, nv.slot); }); }
  function shuffleSweep(w, b) { if (w._shufSwept || !shuffleOn(b)) return; w._shufSwept = true;
    Object.keys(w.items || {}).forEach(function (k) { var g = w.items[k]; if (!SHUFFLE[g.item]) return; var nv = SHUFFLE[g.item];
      moveToSlot(w, g, nv.slot); g.tier = nv.tier; g.legendary = !!nv.exclusive; }); }
  /* gear-roots (owner approved 2026-10-28): when a player WEARS gear, a hybrid may wear species-specific (★ / signature) gear from ANY species it is
   * made of (head pieces, FUNTRUMP look pieces, the Wizard staff included), and a 1 of 1 pet (supreme or contest edition) may wear ALL gear.
   * Only the wear checks (wear, equipCheck, outfit, auto-equip) pass the pet; roll pools never do, so drops are unchanged. The Chud beard body
   * exclusion stays (art). Gated: ELIG_B (the block being replayed / the equip op's block) >= the block, so every earlier result is unchanged. */
  var ACTIVATE_GEAR_ROOTS_BLOCK = 973644; /* Counterparty tip 973638 (api.counterparty.io:4000 + api.unspendablelabs.com:4000 counterparty_height, 2026-10-28 11:08 PM CT) + 6, set at deploy */
  function gearRootsOn(b) { return b != null && b >= ACTIVATE_GEAR_ROOTS_BLOCK; }
  function isOneOfOne(p) { return !!(p && ((p.supreme && p.supreme.of === 1) || p.contest)); }
  function rootsEligible(it, species, body, pet) { var bd = body || (isHybrid(species) ? null : species);
    if (it.id === CHUD_BEARD_ITEM && bd && BEARD_EXCLUDE[bd]) return false; if (isOneOfOne(pet)) return true;
    var roots = hybridRoots(species); if (it.id === WIZ_STAFF_ITEM) return roots.indexOf('wizard') >= 0; if (it.id === 'kek-card') return roots.indexOf('kek') >= 0;
    if (lockedOut(it.id, species, ELIG_B)) return false; return !it.exclusive || roots.indexOf(it.origin) >= 0; }
  function eligible(it, species, body, tier, pet) { it = typeof it === 'string' ? itemOf(it) : it; it = view(it); if (!it) return false; if (rareEggsOn(ELIG_B) && typeof species === 'string') species = species.split(':').map(function (r) { return r === 'chad' ? 'chud' : r; }).join(':');
    if (pet && gearRootsOn(ELIG_B) && (isHybrid(species) || isOneOfOne(pet))) return rootsEligible(it, species, body, pet);
    if (it.origin === 'funtrump' && it.exclusive) { if (species === 'funtrump') return !it.look || tier == null || ftLookOfTier(tier) === it.look; return !it.look && it.slot !== 'head' && isHybrid(species) && hybridRoots(species).indexOf('funtrump') >= 0; } /* FUNTRUMP ★: look-locked pieces (Samurai sword = suit/Rare, Skateboard = hoodie/Legendary) only on a player FUNTRUMP of that look; Golden Hairspray also on FUNTRUMP hybrids */ if (it.id === 'kek-card') return species === 'kek' || (isHybrid(species) && hybridRoots(species).indexOf('kek') >= 0); /* owner Oct 20 ~6:17 PM CT: player Keks AND Kek hybrids (normal parents'-signature rule) */
    if (lockedOut(it.id, species, ELIG_B)) return false;
    if (it.id === CHUD_BEARD_ITEM) { var bd = body || (isHybrid(species) ? null : species); if (bd && BEARD_EXCLUDE[bd]) return false; } /* owner Oct 22: the beard looks bad on these bodies -> they never roll or wear it */
    if (it.id === WIZ_STAFF_ITEM) return species === 'wizard'; /* player Wizards only (no hybrids) */
    if (isHybrid(species)) { if (!it.exclusive) return true; var par = species.split(':').slice(1); return it.slot !== 'head' && par.indexOf(it.origin) >= 0; } /* hybrids (Jake's locked spec): shared + both parents' signatures EXCEPT their legendary head pieces */
    return !it.exclusive || it.origin === species; }
  function legendaryOf(species) { if (species === 'chad' && rareEggsOn(ELIG_B)) species = 'chud'; return ALL.map(view).filter(function (x) { return x && !x.noRoll && x.exclusive && x.origin === species; }).sort(function (a, b) { return (b.slot === 'head') - (a.slot === 'head'); }); } // head signature first, then the 6 other ★ pieces
  function pool(slot, species, tierIdx, body) {
    var all = RAW.map(view).filter(function (x) { return x && !x.noRoll && (x.rollSlot || x.slot) === slot && eligible(x.alias ? BY_ID[x.alias] : x, species, body, tierIdx); });
    var p = all.filter(function (x) { return x.tier <= tierIdx; });
    if (!p.length && all.length) { var m = Math.min.apply(null, all.map(function (x) { return x.tier; })); p = all.filter(function (x) { return x.tier === m; }); }
    return p.map(function (x) { return { it: x, w: x.w * (x.tier === tierIdx ? 4 : 1) }; });
  }
  /* Duplicate damping (2026-10-15, Jake approved): from ACTIVATE_DEDUP_BLOCK each copy of an item the roller already owns makes that item 10% less
   * likely (weight x 0.9 per copy, integer math so every replay is exact). Rarity odds are unchanged: the tier is still the tier of the
   * old draw (hex 8..16); only the item inside that tier is redrawn (hex 24..32) with damped weights, and only if the roller owns a copy of
   * something in that tier (else the old pick stands). copies(id) = items held by the address (inventory + worn, all pets, incl. gear of
   * released/dead pets and pets hidden by the local discard, since those stay owned on chain); community roll = every piece Nakamoto has rolled. */
  /* breed carry (2026-10-15, Jake approved; PLACEHOLDER block = tip 971,610 + 40, confirm before pushing): from this block, when a TWO-OWNER breed resolves,
   * the accepting owner's pet (parent B, the one that did not get the egg) carries parent A's best stat: { from: A.id, species: A.species, stat: k, value: A.stats[k] }.
   * In that carrier's later breeds (at/after this block) the child's stat k is at least the carried value. No RNG draw is added or moved, species/tier/hybrid
   * logic is untouched, so every earlier breed (incl. 42 x 2451 at 971,605) and every breed without a carrier replays exactly as before. */
  var ACTIVATE_BREEDCARRY_BLOCK = 971650;
  /** CARRY PICK FIX (carry-fix-1105): the breed carry to parent B picked argmax of A.stats (which count shards) but carried shardView(A, 1)
   * (base + floor(shards/2)), so Luck 30 vs Vigor 29+1 shard tied at 30, Vigor won the tie and only 29 was carried. From this block (with shards on)
   * the pick uses the carried values. LIVE from ACTIVATE_CARRYPICK_BLOCK 974682; burns before it replay SAME. */
  var ACTIVATE_CARRYPICK_BLOCK = 974682; // Counterparty tip 974676 (api.counterparty.io:4000 + api.unspendablelabs.com:4000 agree) + 6, owner approved go-live 7:35 AM CT Nov 5 2026
  function carryPickOn(b) { return ACTIVATE_CARRYPICK_BLOCK != null && b != null && b >= ACTIVATE_CARRYPICK_BLOCK; }
  var ACTIVATE_DEDUP_BLOCK = 971588;  // Bitcoin tip 971,585 at 2026-10-15 09:20 CT + 3 (Jake approved)
  var DEDUP_NUM = 9, DEDUP_DEN = 10, DEDUP_SCALE = 1000000;
  function dampWCalc(w0, c) { var x = w0 * DEDUP_SCALE; for (var i = 0; i < c && x > 1; i++) x = Math.floor(x * DEDUP_NUM / DEDUP_DEN); return Math.max(1, x); }
  var DAMP_MEMO = {}; /* smooth-perf (2026-10-19): dampW is a pure function of (w0, c); remembering answers gives the same integers without the loop */
  function dampW(w0, c) { var k = w0 + '|' + c, v = DAMP_MEMO[k]; if (v === undefined) v = DAMP_MEMO[k] = dampWCalc(w0, c); return v; }

  /* GEAR INDEX (smooth-perf, owner approved 2026-10-19; from the load-investigation prototype). wornOf / ownedCounts / repairGear / finish used to scan
   * every item in w.items on every call (3,600+ items, called per token drop, roll and wear), which made the replay grow quadratically. Every item the
   * replay creates goes through trk(), which keeps a per-world index: pet id -> worn items (kept in creation order = Object.keys(w.items) order, so
   * "first match" / "oldest stays" picks are unchanged) and owner -> item counts. g.on / g.owner become accessors that update the index on write.
   * Same answers, same order, so the replay output is identical (tools/replay-check SAME). A world without the index (built elsewhere) falls back to the scan. */
  function ixOf(w){ if(!w.__ix) Object.defineProperty(w,'__ix',{value:{on:new Map(),own:new Map(),seq:new Map(),n:0},enumerable:false}); return w.__ix; }
  function ixAdd(X,k,g){ var a=X.on.get(k); if(!a){a=[];X.on.set(k,a);} var s=X.seq.get(g),i=a.length; while(i>0&&X.seq.get(a[i-1])>s)i--; a.splice(i,0,g); }
  function ixRem(X,k,g){ var a=X.on.get(k); if(!a)return; var i=a.indexOf(g); if(i>=0)a.splice(i,1); }
  function ixCnt(X,o,it,d){ var m=X.own.get(o); if(!m){m={};X.own.set(o,m);} m[it]=(m[it]||0)+d; }
  function trk(w,g){ var X=ixOf(w); X.seq.set(g,X.n++); var on=g.on, ow=g.owner; ixAdd(X,on,g); ixCnt(X,ow,g.item,1);
    Object.defineProperty(g,'on',{enumerable:true,configurable:true,get:function(){return on},set:function(v){ if(v===on)return; ixRem(X,on,g); on=v; ixAdd(X,on,g); }});
    Object.defineProperty(g,'owner',{enumerable:true,configurable:true,get:function(){return ow},set:function(v){ if(v===ow)return; ixCnt(X,ow,g.item,-1); ow=v; ixCnt(X,ow,g.item,1); }});
    return g; }
  /** reindex(w): build the gear index on a world that has none (e.g. a structured clone restored from the cross-visit cache), in w.items key order. */
  function reindex(w) { if (w && w.items) DJ_RARE_POOL_FROM = w.djpepeMythic ? w.djpepeMythic.block + 1 : Infinity; if (w && w.items) WR_POOL_FROM = w.rabbitMythic ? w.rabbitMythic.block + 1 : Infinity; if (w && w.items) GP_POOL_FROM = w.groyperMythic ? w.groyperMythic.block + 1 : Infinity; if (w && w.items) HP_POOL_FROM = w.homerMythic ? w.homerMythic.block + 1 : Infinity; if (w && w.items) FT_POOL_FROM = w.funtrumpMythic ? w.funtrumpMythic.block + 1 : Infinity; if (w && w.items) KEK_POOL_FROM = w.kekMythic ? w.kekMythic.block + 1 : Infinity; if (w && w.items) WIZ_POOL_FROM = w.wizardMythic ? Math.max(ACTIVATE_WIZ_COLD_BLOCK, w.wizardMythic.block + 1) : Infinity; /* worker / cached worlds: same pool switch as the replay */
    if (!w || w.__ix || !w.items) return w; Object.keys(w.items).forEach(function (k) { trk(w, w.items[k]); }); return w; }
  function ownedCountsScan(w, owner) { var m = {}; Object.keys(w.items).forEach(function (k) { var g = w.items[k]; if (g.owner === owner) m[g.item] = (m[g.item] || 0) + 1; }); return m; }
  function ownedCounts(w, owner) { if (!w.__ix) return ownedCountsScan(w, owner); var m = {}, c = w.__ix.own.get(owner) || {}; Object.keys(c).forEach(function (k) { if (c[k] > 0) m[k] = c[k]; }); return m; }
  function communityCounts(w) { var m = {}; (w.community.gearLog || []).forEach(function (g) { m[g.item] = (m[g.item] || 0) + 1; }); return m; }
  function pickItem(hex, slot, species, tierIdx, owned, body) { var p = pool(slot, species, tierIdx, body); if (!p.length) return null;
    var tot = p.reduce(function (a, b) { return a + b.w; }, 0), r = parseInt(hex.slice(8, 16), 16) % tot;
    var hit = p[p.length - 1].it; for (var i = 0; i < p.length; i++) { if (r < p[i].w) { hit = p[i].it; break; } r -= p[i].w; }
    if (owned) { var rid = function (x) { return x.alias || x.id; }, tier = p.filter(function (e) { return e.it.tier === hit.tier; });
      if (tier.some(function (e) { return owned[rid(e.it)] > 0; })) {
        var dw = tier.map(function (e) { return dampW(e.w, owned[rid(e.it)] || 0); }), dt = dw.reduce(function (a, b) { return a + b; }, 0), r2 = parseInt(hex.slice(24, 32), 16) % dt;
        hit = tier[tier.length - 1].it; for (var j = 0; j < tier.length; j++) { if (r2 < dw[j]) { hit = tier[j].it; break; } r2 -= dw[j]; } } }
    return hit.alias ? BY_ID[hit.alias] : hit; }
  function dedupFor(w, b, owner) { return b >= ACTIVATE_DEDUP_BLOCK ? ownedCounts(w, owner) : null; }

  // ---------------------------------------------------------------- capacity by AGE + CARE (not rarity)
  /** capacity(ageDays, fedDays): 1 base + 1 each at age 2/5/10 days + 1 at >=50% of days fed + 1 at >=80% (min 3 fed days). Max 6. */
  function capacity(ageDays, fedDays) {
    ageDays = Math.max(0, ageDays | 0); fedDays = Math.max(0, fedDays | 0);
    var ratio = fedDays / Math.max(1, ageDays + 1), n = 1 + (ageDays >= 2) + (ageDays >= 5) + (ageDays >= 10) + (ratio >= 0.5 && fedDays >= 1) + (ratio >= 0.8 && fedDays >= 3);
    return Math.min(V2_SLOTS.length, n);
  }

  // ---------------------------------------------------------------- tags
  function idOk(s) { return /^[0-9]{1,9}$/.test(s || ''); }
  /** battleBlock(w, tag, tip) -> null | message. Same once-per-144-block-day rule the battle button and replay use; checked before any
   * fight / accept burn is composed (single, bulk, wallet), so a pet that already battled today can't have a battle burn sent. */
  function battleBlock(w, tag, tip) { var t = parseTag(tag); if (!t || (t.action !== 'fight' && t.action !== 'accept')) return null; var d = day(tip), ids;
    if (t.action === 'fight') ids = [t.a, t.b]; else { var F = w.fights && w.fights[t.fightId - 1]; if (!F) return null; ids = [F.b].concat(day(F.block) !== d ? [F.a] : []); }
    for (var i = 0; i < ids.length; i++) { var p = w.byId[ids[i]]; if (p && p.fightDays && p.fightDays[d]) return 'This pet already battled today: #' + p.id + (p.name ? ' ' + p.name : '') + ' (one battle per pet per 144-block day)'; }
    return null; }
  /* ---- gifting helpers (pure) */
  function playerSeen(w, a) { if (!a) return; if (!w.players) { w.players = {}; w.playerList = []; } if (w.players[a] == null) { w.playerList.push(a); w.players[a] = w.playerList.length; } }
  function playerNo(w, a) { return w && w.players && w.players[a] != null ? w.players[a] : null; }
  function playerAddr(w, n) { n = Number(n); return w && w.playerList && n >= 1 ? w.playerList[n - 1] || null : null; }
  function playerCode(n) { return n == null ? '' : Number(n).toString(32).toUpperCase(); }
  function parsePlayer(s) { s = String(s || '').trim().toUpperCase().replace(/^P?#?/, ''); return /^[1-9A-V][0-9A-V]{0,6}$/.test(s) ? parseInt(s, 32) : null; }
  /** giveLocks(w, p, b) -> reason string or null: the locks a gift checks (shared by the replay and the UI). */
  function giveLocks(w, p, b, exceptSwap) {
    var qz = questBusyWhy(p, b); if (qz) return qz; /* Mythic quests: no gift / swap while away */
    if (p.lastGot != null && span(b, p.lastGot) < GIVE_SETTLE) return 'just changed hands: can be gifted again from block ' + (p.lastGot + GIVE_SETTLE);
    if ((w.fights || []).some(function (f) { return f.status === 'open' && span(b, f.block) <= FIGHT_WINDOW && fightPets(f).indexOf(p.id) >= 0; })) return 'pet has an open fight';
    if ((w.breedReqs || []).some(function (q) { return !q.used && span(b, q.block) <= BREED_WINDOW && (q.a === p.id || q.b === p.id); })) return 'pet has a pending breed request';
    if (onRug(w, p, b)) return 'pet has an open Rug Me ad'; /* pet-shop-sales: Rug Me ads are an array of {pet, state}; the old object check never fired */
    if (saleListing(w, p.id, b)) return 'pet is listed in the shop';
    if ((w.swaps || []).some(function (X) { return X !== exceptSwap && swapOpen(w, X, b) && X.mine === p.id; })) return 'pet is offered in an open swap';
    return null; }
  /** giveWhy(w, t, src, b) -> rejection reason or null for {petId, to}. */
  function giveWhy(w, t, src, b, amt) { var p = w.byId[t.petId], to = playerAddr(w, t.to);
    if (amt != null && !(amt >= COSTS.give)) return 'below gift cost 1 dander';
    return !p ? 'no such pet' : p.community ? 'community pet' : p.released ? 'released' : p.owner !== src ? 'owner only' : p.dead ? 'dead (Pet Cemetery)' :
      !to ? 'no such player #' + playerCode(t.to) : to === src ? 'that is your own player #' : giveLocks(w, p, b); }
  /** giftMoves(w, p) -> { worn: [items], bag: [items] }: the gear that moves with a gifted pet. */
  function giftMoves(w, p) { var bag = ((w.bags || {})[p.id] || []).map(function (g) { return w.items[g]; }).filter(function (g) { return g && g.bag === p.id; });
    return { worn: wornOf(w, p.id), bag: bag }; }
  function givePlan(id, n) { return { tag: 'pet:give:' + id + ':' + playerCode(n), amount: COSTS.give, label: 'Gift #' + id + ' to player #' + playerCode(n) }; }
  /** giveBatches(ids, n) -> burn plans (each 1 dander, <= 34-byte tag) gifting every id to player n; picks the denser of the list / mask form per burn. */
  function giveBatches(ids, n) { var P = playerCode(n), out = [], i = 0;
    ids = ids.map(Number).filter(function (x, k, a) { return x >= 1 && a.indexOf(x) === k; }).sort(function (a, b) { return a - b; });
    while (i < ids.length) { var pre = 'pet:gives:' + P + ':', L = [], tl = pre; /* list form */
      for (var j = i; j < ids.length; j++) { var c = (L.length ? '.' : '') + ids[j].toString(32).toUpperCase(); if ((tl + c).length > MAX_TAG_BYTES) break; tl += c; L.push(ids[j]); }
      var st = ids[i], mp = pre + st + ':', cap = Math.min(24, MAX_TAG_BYTES - mp.length), M = []; /* mask form */
      for (var k = i; k < ids.length && ids[k] <= st + 5 * cap - 1; k++) M.push(ids[k]);
      var useM = M.length > L.length, inB = useM ? M : L, tag;
      if (inB.length === 1) tag = 'pet:give:' + inB[0] + ':' + P;
      else if (useM) { var d = []; M.forEach(function (x) { var o = x - st, q = Math.floor(o / 5); while (d.length <= q) d.push(0); d[q] |= 1 << (o % 5); }); tag = mp + d.map(function (v) { return v.toString(32).toUpperCase(); }).join(''); }
      else tag = tl;
      out.push({ tag: tag, ids: inB, amount: COSTS.give, label: 'Gift ' + inB.length + ' pet' + (inB.length > 1 ? 's' : '') + ' to player #' + P }); i += inB.length; }
    out.forEach(function (p, k) { if (out.length > 1) p.label += ' (burn ' + (k + 1) + ' of ' + out.length + ')'; }); return out; }
  function giftsTo(w, a) { return (w.giftLog || []).filter(function (g) { return g.to === a; }); }
  function swapOpen(w, X, b) { return X && X.status === 'open' && span(b, X.block) <= SWAP_WINDOW; }
  /** swapWhy(w, X, src, b) -> why the accept fails (null = ok). */
  function swapWhy(w, X, src, b) { if (!X) return 'no such swap offer'; if (X.status !== 'open') return 'offer is ' + X.status; if (span(b, X.block) > SWAP_WINDOW) return 'offer expired at block ' + (X.block + SWAP_WINDOW);
    var A = w.byId[X.mine], B = w.byId[X.theirs]; if (!A || !B) return 'no such pet'; if (B.owner !== src) return 'only the owner of #' + X.theirs + ' can accept'; if (A.owner !== X.from) return '#' + X.mine + ' changed hands';
    var e = function (p) { return p.community ? 'community pet' : p.released ? 'released' : p.dead ? 'dead (Pet Cemetery)' : giveLocks(w, p, b, X); };
    return e(A) ? '#' + A.id + ': ' + e(A) : e(B) ? '#' + B.id + ': ' + e(B) : null; }
  function swapsFor(w, a, b) { return (w.swaps || []).filter(function (X) { var B = w.byId[X.theirs]; return swapOpen(w, X, b) && (X.from === a || (B && B.owner === a)); }); }
  function swapPlan(mine, theirs) { return { tag: 'pet:swap:' + mine + ':' + theirs, amount: COSTS.give, label: 'Offer #' + mine + ' for #' + theirs }; }
  function swapOkPlan(n) { return { tag: 'pet:swapok:' + n, amount: COSTS.give, label: 'Accept swap ' + n }; }
  function swapNoPlan(n) { return { tag: 'pet:swapno:' + n, amount: COSTS.give, label: 'Close swap ' + n }; }
  /* ---- PET SHOP SALES: PET TOKENS (owner approved Oct 22 2026: pet tokens only). OFF while ACTIVATE_SALES_BLOCK is null: before the gate
   * pet:deed / pet:unsell are unknown tags (community food), opts.dex is never read and the replay is unchanged. Design: design/pet-deeds.md.
   *  - PET TOKEN ("deed"): a free Counterparty NUMERIC asset (A + 26^12+1 .. 2^64-1, 0 XCP fee), quantity 1, indivisible, locked, description
   *    exactly 'https://xcpets.fun/t/ID.json' (metadata URL; legacy 'xcpets pet #ID' also accepted), first issuance by the pet's owner. It is BOUND by a 1-dander burn pet:deed:ID:<asset number in base 36> from
   *    the same address once the issuance has confirmed (issuance block <= burn block). The newest valid binding is the pet's current token.
   *    (The burn is how every visitor finds the token: the API has no asset search.)
   *  - LISTING: a DEX order on the token's own pair: give 1 token, get the price in XCPETS or XCP, expiration <= SALE_MAX_EXPIRY, from the pet's
   *    owner, price >= SALE_MIN. No pet:sell burn: the order itself is the listing (orders up to SALE_ORDER_LAG blocks before the binding count
   *    from the binding block). Supply 1 + own pair = no other seller, no AMM pool, no cheapest-first problem.
   *  - SALE: a completed match of the listing order (1 token for exactly the price) moves the pet + worn + bag gear to the buyer; the binding
   *    travels too (the buyer now holds the token and can relist with one order).
   *  - INVALID: an order from anyone but the pet's owner is not a listing (gifted pet = the old token is held elsewhere: remint + bind).
   *  - ENDS: sold, expire_index passed, pet moved/died (void), or an optional 1-dander pet:unsell:<first 8 hex of the order> burn by the seller:
   *    the listing ends SALE_UNSELL_SETTLE blocks later (matches before that still sell). A DEX cancel alone ends trading at once but the
   *    replay can't see its block, so without pet:unsell the pet lock lasts until expire_index.
   *  - Order: DEX events (bindings' issuances are read, orders, matches) apply in block / tx order, before the burns of later blocks. */
  var ACTIVATE_SALES_BLOCK = ACTIVATE_SPAM_CITY_BLOCK, SALE_EXPIRY = 288, SALE_MAX_EXPIRY = 1008, SALE_ORDER_LAG = 6, SALE_UNSELL_SETTLE = 6;
  var SALE_MIN = { XCPETS: 100000000, XCP: 1000 }; /* smallest price: 1 XCPETS, or 1,000 sats of XCP */
  var DEED_MIN = '95428956661682177', DEED_MAX = '18446744073709551615'; /* 26^12 + 1 .. 2^64 - 1 */
  function salesOn(b) { return ACTIVATE_SALES_BLOCK != null && b != null && b >= ACTIVATE_SALES_BLOCK; }
  function saleQuote(a) { return a === 'XCPETS' || a === 'XCP'; }
  function numCmp(a, z) { return a.length - z.length || (a < z ? -1 : a > z ? 1 : 0); }
  /** deedOk(asset): a free numeric asset name A<26^12+1 .. 2^64-1>. */
  function deedOk(a) { var m = /^A([1-9][0-9]{16,19})$/.exec(String(a || '')); return !!m && numCmp(m[1], DEED_MIN) >= 0 && numCmp(m[1], DEED_MAX) <= 0; }
  /** deedDesc(id): the token description = the pet's metadata URL (Counterparty enhanced asset info / XChain TIS: a URL ending in .json;
   *  explorers fetch it and show its image). 27-32 bytes, inside the 52-byte compact limit. deedDescOk also accepts the legacy plain
   *  'xcpets pet #ID' (owner's test token A6558773293471858864) and the same URL without https:// or with http:// (spec: http assumed). */
  var DEED_URL = 'https://xcpets.fun/t/';
  function deedDesc(id) { return DEED_URL + id + '.json'; }
  function deedDescOk(d, id) { d = String(d == null ? '' : d); return d === deedDesc(id) || d === 'xcpets pet #' + id || d === 'xcpets.fun/t/' + id + '.json' || d === 'http://xcpets.fun/t/' + id + '.json'; }
  var B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  function decTo36(s) { var d = String(s).split('').map(Number), out = ''; while (d.length && !(d.length === 1 && d[0] === 0)) { var r = 0, q = [];
      d.forEach(function (x) { var v = r * 10 + x; q.push(Math.floor(v / 36)); r = v % 36; }); out = B36[r] + out; while (q.length > 1 && q[0] === 0) q.shift(); d = q; } return out || '0'; }
  function b36ToDec(s) { var d = [0]; String(s).toLowerCase().split('').forEach(function (c) { var v = B36.indexOf(c), carry = v; for (var i = d.length - 1; i >= 0; i--) { var x = d[i] * 36 + carry; d[i] = x % 10; carry = Math.floor(x / 10); }
      while (carry) { d.unshift(carry % 10); carry = Math.floor(carry / 10); } }); while (d.length > 1 && d[0] === 0) d.shift(); return d.join(''); }
  function deedTag(id, asset) { return 'pet:deed:' + id + ':' + decTo36(String(asset).slice(1)); }
  /** dexIndex(dex) -> { deeds: {asset: first issuance}, orders: {hash: order}, byGive: {asset: [orders]}, matches: {orderHash: [m]}, ev: [sorted order/match events] }.
   * dex = { issuances: [...], orders: [...], matches: [...] } (api.xcp.fun rows; see V2Sales.loadDex). */
  function dexIndex(d) { if (!d) return null; var sig = (d.issuances || []).length + ':' + (d.orders || []).length + ':' + (d.matches || []).length + ':' + (d.credits ? d.credits.length : '-') + ':' + (d.destructions || []).length; if (d._ix && d._ix.sig === sig) return d._ix;
    var deeds = {}, o = {}, byGive = {}, m = {}, ev = [];
    (d.issuances || []).forEach(function (x) { if (!x || !x.asset || x.status && x.status !== 'valid') return; var c = deeds[x.asset]; if (!c || Number(x.tx_index) < Number(c.tx_index)) deeds[x.asset] = x; });
    (d.orders || []).forEach(function (x) { if (x && x.tx_hash && !o[x.tx_hash]) { o[x.tx_hash] = x; (byGive[x.give_asset] = byGive[x.give_asset] || []).push(x); ev.push({ b: Number(x.block_index), i: Number(x.tx_index) || 0, k: 0, o: x }); } });
    var seenM = {}; (d.matches || []).forEach(function (x) { var id = x && (x.id || (x.tx0_hash + '_' + x.tx1_hash)); if (!x || seenM[id]) return; seenM[id] = 1;
      [x.tx0_hash, x.tx1_hash].forEach(function (h) { (m[h] = m[h] || []).push(x); }); ev.push({ b: Number(x.block_index), i: Number(x.tx1_index) || 0, k: 1, m: x }); });
    /* TOKEN IS THE PET (owner, Oct 23 2026): every credit of a pet token (send, MPMA, DEX fill, dispense, sweep, attach/detach) and every
     * destruction of it is an event; the newest holder owns the tied pet. hold[asset] = sorted credits (holderAt). */
    var hold = {}, seenC = {}; (d.credits || []).forEach(function (x) { var id = x && (x.credit_index != null ? 'c' + x.credit_index : [x.asset, x.tx_index, x.address, x.utxo, x.quantity, x.calling_function].join('|')); if (!x || seenC[id] || !(Number(x.quantity) >= 1)) return; seenC[id] = 1;
      (hold[x.asset] = hold[x.asset] || []).push(x); ev.push({ b: Number(x.block_index), i: Number(x.tx_index) || 0, k: 2, c: x }); });
    Object.keys(hold).forEach(function (a) { hold[a].sort(function (x, z) { return Number(x.block_index) - Number(z.block_index) || (Number(x.tx_index) || 0) - (Number(z.tx_index) || 0) || (Number(x.credit_index) || 0) - (Number(z.credit_index) || 0); }); });
    (d.destructions || []).forEach(function (x) { if (x && x.asset && (x.status == null || x.status === 'valid') && Number(x.quantity) >= 1) ev.push({ b: Number(x.block_index), i: Number(x.tx_index) || 0, k: 3, x: x }); });
    Object.keys(deeds).forEach(function (a) { var x = deeds[a]; if (x.block_index != null) ev.push({ b: Number(x.block_index), i: Number(x.tx_index) || 0, k: 4, n: x }); }); /* mint = tie (rulesOn only) */
    ev.sort(function (a, z) { return a.b - z.b || a.i - z.i || a.k - z.k; });
    var ix = { hold: hold, credits: !!d.credits, deeds: deeds, orders: o, byGive: byGive, matches: m, ev: ev, sig: sig }; try { Object.defineProperty(d, '_ix', { value: ix, enumerable: false, writable: true, configurable: true }); } catch (e) { } return ix; }
  function saleExpire(o) { return o.expire_index != null ? Number(o.expire_index) : Number(o.block_index) + Number(o.expiration) - 1; }
  /** saleState(w, S, b): 'open' | 'sold' | 'void' | 'expired' | 'ended' (pet:unsell). 'open' = the pet is locked and the order can still sell it. */
  function saleState(w, S, b) { if (S.status !== 'open') return S.status; if (S.endBlock != null && b >= S.endBlock) return 'ended'; if (b > S.expire) return 'expired';
    var P = w.byId[S.petId]; return !P || P.dead || P.released || P.owner !== S.seller || P.deed !== S.give ? 'void' : 'open'; }
  function saleListing(w, id, b) { return (w.listings || []).filter(function (S) { return S.petId === id && saleState(w, S, b) === 'open'; })[0] || null; }
  function openListings(w, b) { return (w.listings || []).filter(function (S) { return saleState(w, S, b) === 'open'; }); }
  function petFree(w, p, src, b) { return !p ? 'no such pet' : p.community ? 'community pet' : p.released ? 'released' : p.owner !== src ? 'owner only' : p.dead ? 'dead (Pet Cemetery)' : p.cold ? 'in Cold Storage' : null; }
  /** deedIssueWhy(iss, id, src, b) -> why this issuance can't be pet #id's token for src at block b (null = ok). */
  function deedIssueWhy(iss, id, src, b) { if (!iss) return 'token issuance not found (not confirmed yet, or data not loaded: retry)';
    if (!deedOk(iss.asset)) return 'not a free numeric asset (A + 17-20 digits)';
    if (iss.source !== src && iss.issuer !== src) return 'token was issued by another address';
    if (Number(iss.block_index) > b) return 'token issuance confirmed after the burn';
    if (Number(iss.quantity) !== 1 || iss.divisible === true || iss.divisible === 1 || !(iss.locked === true || iss.locked === 1)) return 'token must be quantity 1, indivisible and locked';
    if (!deedDescOk(iss.description, id)) return "token description must be exactly '" + deedDesc(id) + "'";
    return null; }
  /** deedWhy(w, t {petId, asset}, src, b, amt, ix) -> rejection reason for a pet:deed burn (null = ok). ix undefined = pet checks only (UI). */
  function deedWhy(w, t, src, b, amt, ix) { var p = w.byId[t.petId];
    if (amt != null && !(amt >= COSTS.give)) return 'below token cost 1 dander';
    var e = petFree(w, p, src, b); if (e) return e; if (saleListing(w, p.id, b)) return 'pet #' + p.id + ' is listed in the shop';
    var cur = p.deed && w.deeds && w.deeds[p.deed]; if (rebindGuardOn(b) && cur && p.deed !== t.asset && !cur.destroyed && cur.holder === p.owner) return 'pet #' + p.id + ' already has token ' + p.deed + ' and you hold it: destroy that token first, then tie a new one';
    if (ix === undefined) return null; if (!ix) return 'token data not loaded yet (retry)';
    if (w.deeds && w.deeds[t.asset]) return 'token ' + t.asset + ' is already bound to pet #' + w.deeds[t.asset].petId;
    return deedIssueWhy(ix.deeds[t.asset], p.id, src, b); }
  /** deedScan(w, rows, dex) -> { petId: {asset, block, tx, by} } the ONE verified token per pet, read-only (never used by replay(); for the
   *  /t/<id>.json "verified" field and the shop-test page while ACTIVATE_SPAM_CITY_BLOCK is null). Anti-fake rule = the game rule:
   *  a pet:deed:ID:<b36> burn counts only if its source is the pet's CURRENT owner (w at tip), the pet is alive/not released, >= 1 dander,
   *  and the token's FIRST issuance was by that same address, confirmed at/before the burn, qty 1, indivisible, locked, desc = the pet's URL
   *  (deedDescOk). A token already tied to another pet can't be re-tied. A newer valid tie by the owner REPLACES the older one (newest wins). */
  function deedScan(w, rows, dex) { var ix = dexIndex(dex || {}), out = {}, used = {};
    /* after the gate the replay itself binds tokens (and the holder owns the pet): report exactly what it bound */
    if (w.deeds && Object.keys(w.deeds).length && salesOn(w.tip)) { (w.pets || []).forEach(function (p) { var D = p.deed && w.deeds[p.deed]; if (D && !p.dead && !p.released && !p.community) out[p.id] = { asset: p.deed, block: D.block, tx: D.tx, by: D.issuer, holder: D.holder }; }); return out; }
    readBurns(rows || []).forEach(function (r) { var t; try { t = parseTag(r.tag); } catch (e) { t = null; } if (!t || t.action !== 'deed') return;
      var p = w.byId[t.petId], b = Number(r.block_index); if (!p || p.dead || p.released || p.community || p.owner !== r.source || !(r.amount >= COSTS.give)) return;
      if (used[t.asset] != null && used[t.asset] !== p.id) return; if (deedIssueWhy(ix.deeds[t.asset], p.id, r.source, b)) return;
      used[t.asset] = p.id; out[p.id] = { asset: t.asset, block: b, tx: r.tx_hash, by: r.source }; });
    /* mint-only ties (rule 3, same as replay applyMint): a token minted with the pet's URL BEFORE ACTIVATE_ONE_TIE_PATH_BLOCK is tied by the mint itself
     * (no pet:deed burn needed); a mint at/after the gate ties nothing. A burn tie wins over a mint tie (it is always the newer, deliberate step). */
    Object.keys(ix.deeds || {}).forEach(function (a) { var x = ix.deeds[a], id = mintId(x.description), p = id != null && w.byId[id], b = Number(x.block_index), src = x.source || x.issuer;
      if (!p || out[p.id] || used[a] != null || !mintTiesOn(b) || p.dead || p.released || p.community || (p.art && p.art.community) || p.owner !== src) return;
      if (deedIssueWhy(x, p.id, src, b)) return; used[a] = p.id; out[p.id] = { asset: a, block: b, tx: x.tx_hash, by: src, mint: true }; });
    return out; }
  /** listWhy(w, o, b) -> why DEX order o can't be a listing at block b (null = ok). */
  function listWhy(w, o, b) { var D = w.deeds && w.deeds[o.give_asset]; if (!D) return 'not a pet token';
    var p = w.byId[D.petId]; if (!p || p.deed !== o.give_asset) return 'old token of #' + D.petId + ' (a newer token is bound)';
    var e = petFree(w, p, o.source, b) || questBusyWhy(p, b); if (e) return e === 'owner only' ? 'token holder is not the pet owner (remint the token)' : e;
    if (Number(o.give_quantity) !== 1) return 'order must give the 1 token';
    if (!saleQuote(o.get_asset)) return 'price must be in XCPETS or XCP';
    if (!(Number(o.expiration) >= 1) || Number(o.expiration) > SALE_MAX_EXPIRY) return 'order expiry over ' + SALE_MAX_EXPIRY + ' blocks';
    var q = Number(o.get_quantity); if (!(q >= SALE_MIN[o.get_asset]) || q !== Math.floor(q)) return 'price below ' + (o.get_asset === 'XCP' ? SALE_MIN.XCP + ' sats' : '1 XCPETS');
    if (saleExpire(o) < b) return 'order already expired';
    if (saleListing(w, p.id, b)) return 'pet #' + p.id + ' is already listed';
    var lk = giveLocks(w, p, b); if (lk) return lk;
    return null; }
  function addListing(w, o, b) { var why = listWhy(w, o, b); if (why) { (w.shopSkips = w.shopSkips || []).push({ block: b, order: o.tx_hash, why: why }); return null; }
    var D = w.deeds[o.give_asset], S = { n: w.listings.length + 1, petId: D.petId, seller: o.source, block: b, tx: o.tx_hash, order: o.tx_hash, orderBlock: Number(o.block_index), give: o.give_asset, asset: o.get_asset, price: Number(o.get_quantity), expire: saleExpire(o), status: 'open' };
    if (carryOn(b)) advertise(w, S);
    w.listings.push(S); w.log.push({ block: b, tx: o.tx_hash, kind: 'listing', petId: D.petId, listing: S.n, msg: '#' + D.petId + ' is in the shop (listing ' + S.n + ', until block ' + S.expire + ')' }); return S; }
  /** bindDeed(w, t, src, b, tx, ix): a valid pet:deed burn. Orders up to SALE_ORDER_LAG blocks old that are still unmatched become a listing from b. */
  function bindDeed(w, p, asset, src, b, tx, ix) { var old = p.deed; p.deed = asset; earnMark(w, p); var h = (ix && holderAt(ix, asset, b)) || src; w.deeds[asset] = { petId: p.id, block: b, tx: tx, issuer: src, holder: h, prev: old || null };
    if (h !== src) movePet(w, p, h, b, tx, 'tie'); /* token already sent on (e.g. mint -> tie + send in one go): the pet goes to the holder at once */
    var c = (ix.byGive[asset] || []).filter(function (o) { var ob = Number(o.block_index); return ob < b && b - ob <= SALE_ORDER_LAG && o.source === src && !(ix.matches[o.tx_hash] || []).some(function (m) { return m.block_index < b; }); })
      .sort(function (a, z) { return (Number(z.tx_index) || 0) - (Number(a.tx_index) || 0); });
    if (c[0]) addListing(w, c[0], b); }
  /* ===== SALE CARRY (owner 2026-10-28 8:59 PM CT: "whatever you advertise your pet wearing has to go with him", plus the Flex Forge looks) =====
   * Gate: the DEX listing / match block >= ACTIVATE_SALE_CARRY_BLOCK; before it nothing changes.
   *  - At listing, the gear the pet wears ON CHAIN (what every buyer's browser shows; local equips are one device only) and its Flex Forge looks
   *    (wallet flame looks + quest / earned copies placed on it) are recorded on the listing (S.adv, S.advLooks).
   *  - At the sale the buyer gets: every advertised piece the seller still owns (taken off another seller pet / back from the stash if the seller
   *    moved or replaced it after listing), every piece worn on chain at the sale, and the pet's bag. Advertised / worn pieces go back ON the pet when
   *    the slot is open and free. A piece the seller lost in a fight after listing is gone (the winner holds it).
   *  - Pieces on the pet only through the seller's LOCAL equips are not chain gear: they come off and stay with the seller, the same in every
   *    browser (before, the seller's own browser moved them and nobody else's did, so the two worlds disagreed).
   *  - Looks: the advertised flame looks stay on the pet (the seller keeps its flame tier), quest / earned copies on the pet (advertised or still
   *    placed) move to the buyer and stay on. Gifts, swaps and token moves from the gate keep looks on the pet too (lookSweep).
   * Chain views come from the op-less recording replay (w._cg), keyed by listing number, so every viewer reads the same gear. */
  var ACTIVATE_SALE_CARRY_BLOCK = 973644; /* Counterparty tip 973638 (both :4000 nodes, 2026-10-28 11:08 PM CT) + 6, set at deploy */
  function carryOn(b) { return b != null && b >= ACTIVATE_SALE_CARRY_BLOCK; }
  function chainList(w, key, list) { var cg = w && w._cg; if (!cg) return list(); if (cg.rec) { var l = list(); cg.map[key] = l.map(function (g) { return g.gid; }); return l; }
    var gids = cg.map[key]; if (!gids) return list(); return gids.map(function (gid) { return w.items[gid]; }).filter(Boolean); }
  function advertise(w, S) { var P = w.byId[S.petId]; if (!P) return;
    S.adv = chainList(w, 'list:' + S.n, function () { return wornOf(w, P.id); }).map(function (g) { return g.gid; });
    var C = w.lookCopies || {}; S.advLooks = { flame: (P.flameLooks || []).slice(), copies: Object.keys(C).filter(function (k) { return C[k].at === P.id && C[k].holder === P.owner; }) }; }
  function saleMoves(w, P, S, key) { var seller = P.owner, seen = {}, worn = [], bag = giftMoves(w, P).bag;
    var chainNow = chainList(w, key, function () { return wornOf(w, P.id); });
    (S.adv || []).map(function (gid) { return w.items[gid]; }).concat(chainNow).forEach(function (g) { if (!g || seen[g.gid] || g.owner !== seller || g.grave != null) return; seen[g.gid] = 1; worn.push(g); });
    wornOf(w, P.id).forEach(function (g) { if (!seen[g.gid]) g.on = null; }); /* local-only equips: off, kept by the seller */
    return { worn: worn, bag: bag.filter(function (g) { return !seen[g.gid]; }) }; }
  function saleWear(w, P, mv) { mv.worn.forEach(function (g) { if (g.on === P.id) return; if (g.on != null) g.on = null;
    if (slotOpen(P, g.slot) && !wornIn(w, P.id, g.slot) && eligible(g.item, P.species, bodyOf(P), P.tier, P)) g.on = P.id; }); }
  function saleLooks(w, P, A, seller, buyer) { A = A || { flame: [], copies: [] }; var C = w.lookCopies || {}, LO = w.lookOwners || (w.lookOwners = {});
    var keep = (P.flameLooks || []).slice(); A.flame.forEach(function (id) { if (keep.indexOf(id) < 0) keep.push(id); }); P.flameLooks = keep;
    Object.keys(C).forEach(function (k) { var c = C[k]; if (c.holder !== seller) return; if (A.copies.indexOf(k) >= 0 || c.at === P.id) { c.holder = buyer; c.at = P.id; } });
    var types = {}; P.flameLooks = P.flameLooks.filter(function (id) { var L2 = flameLook(id); if (!L2 || types[L2.type]) return false; types[L2.type] = 1; return true; }); /* one look per kind */
    LO[P.id] = buyer; lookDirty(w, P); }
  /** saleFill(S, m) -> {ok, buyer, why}: is match m an exact, completed fill of listing S (1 token for exactly the price)? */
  function saleFill(S, m) { var mine0 = m.tx0_hash === S.order;
    var gaveA = mine0 ? m.forward_asset : m.backward_asset, gaveQ = Number(mine0 ? m.forward_quantity : m.backward_quantity),
      gotA = mine0 ? m.backward_asset : m.forward_asset, gotQ = Number(mine0 ? m.backward_quantity : m.forward_quantity), buyer = mine0 ? m.tx1_address : m.tx0_address;
    if (m.status !== 'completed') return { ok: false, why: 'match is ' + m.status };
    if (gaveA !== S.give || gaveQ !== 1) return { ok: false, why: 'seller side was ' + gaveQ + ' ' + gaveA + ' (no sale)' };
    if (gotA !== S.asset || gotQ !== S.price) return { ok: false, why: 'paid ' + gotQ + ' ' + gotA + ', listing asks ' + S.price + ' ' + S.asset + ' (no sale)' };
    if (!buyer || buyer === S.seller) return { ok: false, why: 'filled by the seller (no sale)' };
    return { ok: true, buyer: buyer }; }
  function applyMatch(w, m) { var S = (w.listings || []).filter(function (x) { return x.status === 'open' && (x.order === m.tx0_hash || x.order === m.tx1_hash); })[0]; if (!S) return;
    var mb = Number(m.block_index), P = w.byId[S.petId]; if (P) liveAt(w, P, mb);
    var st = saleState(w, S, mb); if (st !== 'open') { if (st !== 'void') return; }
    var f = saleFill(S, m);
    if (f.ok && st === 'void') f = { ok: false, why: 'pet was ' + (!P ? 'gone' : P.dead ? 'dead' : P.released ? 'released' : P.deed !== S.give ? 'given a new token' : 'no longer the seller\'s') + ' (no sale)' };
    var lg = { block: mb, tx: m.tx1_hash, kind: f.ok ? 'sale' : 'saleVoid', petId: S.petId, listing: S.n };
    if (!f.ok) { S.status = 'void'; S.voidBlock = mb; S.voidWhy = f.why; S.matchId = m.id; lg.msg = 'listing ' + S.n + ' (#' + S.petId + '): ' + f.why; w.log.push(lg); return; }
    if (rulesOn(mb) && P.movedAt === mb && P.owner !== f.buyer) f = { ok: false, why: 'pet already moved in block ' + mb + ' (one move per block)' };
    if (!f.ok) { S.status = 'void'; S.voidBlock = mb; S.voidWhy = f.why; S.matchId = m.id; lg.msg = 'listing ' + S.n + ' (#' + S.petId + '): ' + f.why; w.log.push(lg); return; }
    var carry = carryOn(mb); if (carry) lookSweep(w, mb); /* sale-carry: settle look holders as they were before the sale */
    var mv = carry ? saleMoves(w, P, S, 'sale:' + S.n) : giftMoves(w, P); noteGot(w, P, f.buyer); P.owner = f.buyer; P.lastGot = mb; if (xferOn(mb)) voidMovedFights(w, P, mb, m.tx1_hash); if (rulesOn(mb)) { P.movedAt = mb; if (isBurnAddr(f.buyer)) P.burnedTo = { block: mb, tx: m.tx1_hash, addr: f.buyer }; } mv.worn.concat(mv.bag).forEach(function (g) { g.owner = f.buyer; }); w.deeds[S.give].holder = f.buyer;
    if (carry) { saleWear(w, P, mv); saleLooks(w, P, S.advLooks, S.seller, f.buyer); }
    Object.assign(S, { status: 'sold', buyer: f.buyer, soldBlock: mb, matchId: m.id, gear: mv.worn.length + mv.bag.length });
    var gr = { block: mb, tx: m.tx1_hash, petId: P.id, from: S.seller, to: f.buyer, toNo: playerNo(w, f.buyer), tier: P.tier, sale: S.n, gear: S.gear };
    (P.gifts = P.gifts || []).push(gr); (w.giftLog = w.giftLog || []).push(gr);
    lg.msg = '#' + P.id + ' found a new home through the shop (listing ' + S.n + ')' + (S.gear ? ' with ' + S.gear + ' gear' : ''); w.log.push(lg); }
  /** holderAt(ix, asset, b) -> address that holds the 1 token after block b (null = unknown / no credit data). */
  function creditTo(c) { return c.address || c.utxo_address || null; }
  function holderAt(ix, asset, b) { var L = ix && ix.hold && ix.hold[asset], h = null; (L || []).forEach(function (c) { if (Number(c.block_index) <= b) h = creditTo(c) || h; }); return h; }
  /** movePet(w, P, to, b, tx, how): the tied pet follows its token. Gear (worn + bag) moves with it, open listings/fights/breed asks/Rug Me ads by
   *  the old owner can no longer use it (they all check owner). */
  function movePet(w, P, to, b, tx, how) { if (P && to && P.owner !== to && questOn(b) && P.pob) { P.pob = false; P.pobLost = b; } /* Ash Gone with the Wind */ if (!P || !to || P.owner === to) return; var from = P.owner, carry = carryOn(b), SL = null; if (carry) { lookSweep(w, b); SL = (w.listings || []).filter(function (x) { return x.status === 'open' && x.petId === P.id && x.seller === from; })[0] || { adv: [], advLooks: null }; }
    var mv = carry ? saleMoves(w, P, SL, 'move:' + P.id + ':' + b + ':' + (P.gifts || []).length) : giftMoves(w, P); noteGot(w, P, to); P.owner = to; P.lastGot = b; mv.worn.concat(mv.bag).forEach(function (g) { g.owner = to; });
    if (carry) { saleWear(w, P, mv); saleLooks(w, P, SL.advLooks, from, to); } /* sale-carry: a DEX trade / token send outside a listing carries the same way */
    if (xferOn(b)) voidMovedFights(w, P, b, tx);
    if (rulesOn(b)) { P.movedAt = b; if (isBurnAddr(to)) P.burnedTo = { block: b, tx: tx, addr: to }; else if (P.burnedTo) delete P.burnedTo; }
    var gr = { block: b, tx: tx, petId: P.id, from: from, to: to, toNo: playerNo(w, to), tier: P.tier, gear: mv.worn.length + mv.bag.length, token: P.deed, how: how };
    (P.gifts = P.gifts || []).push(gr); (w.giftLog = w.giftLog || []).push(gr);
    w.log.push({ block: b, tx: tx, kind: 'tokenMove', petId: P.id, msg: '#' + P.id + ' moved with its token ' + P.deed + ' to ' + to.slice(0, 10) + '…' + (gr.gear ? ' with ' + gr.gear + ' gear' : '') });
    if (P.burnedTo && P.burnedTo.block === b) w.log.push({ block: b, tx: tx, kind: 'tokenBurnAddr', petId: P.id, msg: '#' + P.id + ' was sent to a burn address (' + to + '): out of play, nobody can use it' }); }
  /* TRANSFER GAPS (transfer-gaps-1107, preview, gated; Infinity = off): from ACTIVATE_TRANSFER_GAPS_BLOCK (1) a pet that changes owner voids every open
   * challenge / Tag Team fight it is in (daily fight uses already spent stay spent), (2) several credits of a pet token in one block settle the pet
   * on the LAST credit holder of that block (hold[] order: tx_index, then credit_index), not the first. */
  var ACTIVATE_TRANSFER_GAPS_BLOCK = 975005;
  function xferOn(b) { return ACTIVATE_TRANSFER_GAPS_BLOCK != null && b != null && b >= ACTIVATE_TRANSFER_GAPS_BLOCK; }
  function blockFinalHolder(ix, asset, b) { var L = ix && ix.hold && ix.hold[asset], h = null; (L || []).forEach(function (c) { if (Number(c.block_index) === b) h = creditTo(c) || h; }); return h; }
  function voidMovedFights(w, P, b, tx) { (w.fights || []).forEach(function (f) { if (f.status !== 'open' || span(b, f.block) > FIGHT_WINDOW || fightPets(f).indexOf(P.id) < 0) return;
      f.status = 'void'; f.voidBlock = b; f.voidWhy = '#' + P.id + ' changed owner'; w.log.push({ block: b, tx: tx, kind: 'fightVoid', petId: P.id, fightId: f.id, msg: 'fight ' + f.id + ' was called off: #' + P.id + ' changed owner (fight uses already spent stay spent)' }); }); }
  function applyCredit(w, c, b, ix) { var D = w.deeds && w.deeds[c.asset]; if (!D) return; var to = creditTo(c); if (!to) return; D.holder = to;
    var P = w.byId[D.petId]; if (!P || P.deed !== c.asset || P.dead || P.released || P.community) return;
    if (xferOn(b) && ix) { var fin = blockFinalHolder(ix, c.asset, b); if (fin && fin !== to) return; /* an earlier credit in this block: wait for the block's last one */ D.holder = to;
      if (P.owner === to) return; liveAt(w, P, b); if (P.dead) return; movePet(w, P, to, b, c.tx_hash || c.event, c.calling_function || 'send'); return; }
    if (rulesOn(b) && P.movedAt === b && P.owner !== to) { w.log.push({ block: b, tx: c.tx_hash || c.event, kind: 'tokenMoveIgnored', petId: P.id, msg: '#' + P.id + ' already moved in block ' + b + ': this second move (token to ' + to.slice(0, 10) + '…) is ignored, the pet stays with ' + P.owner.slice(0, 10) + '…' }); return; }
    liveAt(w, P, b); if (P.dead) return; movePet(w, P, to, b, c.tx_hash || c.event, c.calling_function || 'send'); }
  /** a destroyed pet token unties the pet: it stays with its last holder and can get a new token (pet:deed) later. */
  function applyDestroy(w, x, b) { var D = w.deeds && w.deeds[x.asset]; if (!D) return; D.holder = null; D.destroyed = b; var P = w.byId[D.petId];
    if (P && P.deed === x.asset) { P.deed = null; w.log.push({ block: b, tx: x.tx_hash, kind: 'tokenGone', petId: P.id, msg: '#' + P.id + "'s token " + x.asset + ' was destroyed: the pet has no token now' }); } }
  /** settleSales(w, upto, ix, inclusive): apply DEX events (new orders on bound tokens, matches) with block < upto (<= upto when inclusive). */
  function settleSales(w, upto, ix, inclusive) { if (!ix || !w.listings) return; var k = w._dexPos || 0;
    for (; k < ix.ev.length; k++) { var e = ix.ev[k]; if (e.b < ACTIVATE_SALES_BLOCK) continue; if (inclusive ? e.b > upto : e.b >= upto) break;
      if (rulesOn(e.b) && !w._grand) grandfather(w, ix);
      if (e.n) { if (mintTiesOn(e.b)) applyMint(w, e.n, e.b, ix); continue; }
      if (e.o) { if (w.deeds[e.o.give_asset]) addListing(w, e.o, e.b); } else if (e.m) applyMatch(w, e.m); else if (e.c) applyCredit(w, e.c, e.b, ix); else if (e.x) applyDestroy(w, e.x, e.b); }
    if (!w._grand && rulesOn(upto)) grandfather(w, ix);
    try { Object.defineProperty(w, '_dexPos', { value: k, enumerable: false, writable: true, configurable: true }); } catch (x) { } }
  /** mintId(desc) -> the pet id a token description names (deedDescOk forms), or null. */
  function mintId(d) { var m = /^(?:https?:\/\/)?xcpets\.fun\/t\/([1-9][0-9]{0,8})\.json$/.exec(String(d || '')) || /^xcpets pet #([1-9][0-9]{0,8})$/.exec(String(d || '')); return m ? Number(m[1]) : null; }
  /** applyMint(w, x, b, ix): rule 3, a confirmed first issuance by the pet's current owner ties the token if the pet has none. */
  function applyMint(w, x, b, ix) { var id = mintId(x.description), p = id != null && w.byId[id]; if (!p || p.deed || (w.deeds && w.deeds[x.asset])) return;
    var src = x.source || x.issuer, why = deedWhy(w, { petId: id, asset: x.asset }, src, b, null, ix); if (why) { (w.shopSkips = w.shopSkips || []).push({ block: b, mint: x.tx_hash, petId: id, why: why }); return; }
    bindDeed(w, p, x.asset, src, b, x.tx_hash, ix); w.log.push({ block: b, tx: x.tx_hash, kind: 'deed', petId: id, asset: x.asset, msg: '#' + id + ' has a pet token: ' + x.asset + ' (made and tied in one step)' }); }
  /** grandfather(w, ix): once, at ACTIVATE_SPAM_RULES_BLOCK: pre-sales-gate pet:deed ties (w._preTies) still valid now, whose token the owner still holds. */
  function grandfather(w, ix) { try { Object.defineProperty(w, '_grand', { value: 1, enumerable: false, writable: true, configurable: true }); } catch (e) { w._grand = 1; }
    var G = ACTIVATE_SPAM_RULES_BLOCK; (w._preTies || []).forEach(function (q) { var p = w.byId[q.t.petId]; if (!p || p.deed) return;
      if (deedWhy(w, q.t, q.src, G, null, ix)) return; var h = holderAt(ix, q.t.asset, G - 1); if (h && h !== q.src) return;
      bindDeed(w, p, q.t.asset, q.src, G, q.tx, ix); w.log.push({ block: G, tx: q.tx, kind: 'deed', petId: p.id, asset: q.t.asset, msg: '#' + p.id + ' has a pet token: ' + q.t.asset + ' (tie from block ' + q.b + ', honoured at block ' + G + ')' }); }); }
  /** unsellWhy(w, t {ord}, src, b, amt) -> [reason, listing]. */
  function unsellWhy(w, t, src, b, amt) { if (amt != null && !(amt >= COSTS.give)) return ['below cost 1 dander'];
    var S = (w.listings || []).filter(function (x) { return x.seller === src && String(x.order).slice(0, 8) === t.ord && saleState(w, x, b) === 'open'; })[0];
    if (!S) return ['no open listing ' + t.ord + '… from this address']; if (S.endBlock != null) return ['listing ' + S.n + ' already ends at block ' + S.endBlock]; return [null, S]; }
  /** deedOf(w, p) -> { asset, holder, ok } | null: the pet's current token; ok = the pet's owner holds it (known to the replay). */
  function deedOf(w, p) { if (!p || !p.deed || !w.deeds || !w.deeds[p.deed]) return null; var D = w.deeds[p.deed]; return { asset: p.deed, holder: D.holder, ok: D.holder === p.owner, block: D.block }; }
  /** saleBusy(w, t, src, b) -> reason when a burn would use a pet that is listed (null = fine). */
  function saleBusy(w, t, src, b) { var ids = [];
    if (t.action === 'fight' || t.action === 'sd') ids = [t.a, t.b]; else if (t.action === 'tt') ids = [].concat(t.a, t.b);
    else if (t.action === 'join' || t.action === 'rumble' || t.action === 'rug') ids = [t.petId]; else if (t.action === 'breed') ids = [t.a, t.b];
    else if (t.action === 'ad' || t.action === 'release') ids = t.ids || [t.petId];
    else if (t.action === 'accept') { var F = w.fights && w.fights[t.fightId - 1]; if (F) ids = fightPets(F); }
    for (var i = 0; i < ids.length; i++) { var p = w.byId[ids[i]]; if (p && p.owner === src && saleListing(w, p.id, b)) return 'pet #' + p.id + ' is listed in the shop (it unlocks when it sells or the listing ends)'; }
    return null; }
  /* OLD MONEY (owner Oct 22 2026): the ONE Old Money check. A pet bred (two parents, not a community pet) before ACTIVATE_BREED_135_BLOCK,
   * i.e. while breeding cost 690, carries a DISPLAY-ONLY collector badge. V2Badges.oldMoney delegates here. Never read by replay. */
  var OLD_MONEY_LABEL = 'Old Money 💰';
  function oldMoney(p) { if (!p || !p.parents || p.parents.length !== 2 || (p.art && p.art.community)) return false; var g = ACTIVATE_BREED_135_BLOCK; return g == null || (p.hatchBlock != null && p.hatchBlock < g); }
  /* ---- shared pet filter (UI only, never read by replay): one filter object used by the shop binder, My listings, the sell picker and the
   * pet-gift batch / swap pickers. f = { sp, tier ('0'-'3' | 'M'), st, badge ('om' Old Money | 'hyb' hybrid), cur ('XCPETS'|'XCP'), min, max (whole
   * XCPETS or sats), pw (min Power), bl (min breeds left), gear ('1' = wears gear), buy ('1' = would fill first), state, sort ('cost'|'-cost'|'power'|'new'|'rarity') }.
   * x = { p: pet, S: listing (optional), buy: bool (optional) }. */
  function pfMyth(p) { return !!p.mythicCare || p.stage >= 5; }
  function pfRank(p) { return pfMyth(p) ? 4 : p.tier || 0; }
  function pfUnits(S) { return S.price / 1e8; } /* shop-safety: XCP and XCPETS both in whole coins (was XCP in sats) */
  function petFilterMatch(w, x, f, b) { var p = x.p, S = x.S; f = f || {};
    if (f.sp && p.species !== f.sp) return false;
    if (f.tier !== undefined && f.tier !== '' && (f.tier === 'G' ? !isRes(p) : isRes(p) || (f.tier === 'M' ? !pfMyth(p) : pfMyth(p) || String(p.tier) !== String(f.tier)))) return false;
    if (f.st !== undefined && f.st !== '' && String(p.stage) !== String(f.st)) return false;
    if (f.badge === 'om' && !oldMoney(p)) return false; if (f.badge === 'hyb' && !isHybrid(p.species)) return false;
    if (f.pw && petPower(p) < Number(f.pw)) return false;
    if (f.bl && breedsLeft(p, b).left < Number(f.bl)) return false;
    if (f.gear === '1' && !wornOf(w, p.id).length) return false;
    if (S) { if (f.cur && S.asset !== f.cur) return false; if (f.min !== undefined && f.min !== '' && pfUnits(S) < Number(f.min)) return false; if (f.max !== undefined && f.max !== '' && pfUnits(S) > Number(f.max)) return false;
      if (f.state && saleState(w, S, b) !== f.state) return false; }
    if (f.buy === '1' && !x.buy) return false;
    return true; }
  function petFilterSort(list, sort) { var c = { cost: function (a, z) { return (a.S ? pfUnits(a.S) : 0) - (z.S ? pfUnits(z.S) : 0); }, power: function (a, z) { return petPower(z.p) - petPower(a.p); },
      'new': function (a, z) { return ((z.S && z.S.block) || z.p.hatchBlock || 0) - ((a.S && a.S.block) || a.p.hatchBlock || 0); }, rarity: function (a, z) { return pfRank(z.p) - pfRank(a.p); } };
    var fn = sort === '-cost' ? function (a, z) { return -c.cost(a, z); } : c[sort]; if (!fn) return list.slice();
    return list.map(function (x, i) { return [x, i]; }).sort(function (a, z) { return fn(a[0], z[0]) || ((a[0].S && z[0].S) ? (a[0].S.asset < z[0].S.asset ? -1 : a[0].S.asset > z[0].S.asset ? 1 : 0) : 0) || a[0].p.id - z[0].p.id || a[1] - z[1]; }).map(function (a) { return a[0]; }); }
  function petFilter(w, list, f, b) { return petFilterSort(list.filter(function (x) { return petFilterMatch(w, x, f, b); }), f && f.sort); }
  /* ---- sales: pure UI helpers (never sign; the page hands these to js/v2-wallet.js) */
  /** randomDeed(bytes8) -> a free numeric asset name 'A' + 17-20 digits from 8 random bytes (uniform enough; the page 404-checks it). */
  function randomDeed(bytes) { var n = '0'; for (var i = 0; i < 8; i++) n = addDec(mulDec(n, 256), String((bytes[i] || 0) & 255));
    if (numCmp(n, DEED_MIN) < 0) n = addDec(n, DEED_MIN); /* 0 .. 2^64-1 -> DEED_MIN .. 2^64-1 (n + DEED_MIN stays below 2^64) */
    return 'A' + n; }
  function mulDec(a, k) { var r = '', c = 0; for (var i = a.length - 1; i >= 0; i--) { var x = +a[i] * k + c; r = (x % 10) + r; c = Math.floor(x / 10); } while (c) { r = (c % 10) + r; c = Math.floor(c / 10); } return r.replace(/^0+(?=\d)/, ''); }
  function addDec(a, z) { var r = '', c = 0, i = a.length - 1, j = z.length - 1; while (i >= 0 || j >= 0 || c) { var s = (i >= 0 ? +a[i--] : 0) + (j >= 0 ? +z[j--] : 0) + c; r = (s % 10) + r; c = s >= 10 ? 1 : 0; } return r.replace(/^0+(?=\d)/, ''); }
  /** mintPlan(id, asset) -> the free issuance (window 1 of 3, first listing only). */
  function mintPlan(id, asset) { return { kind: 'issuance', asset: asset, quantity: 1, divisible: false, lock: true, description: deedDesc(id), petId: id, label: 'Make the token for #' + id }; }
  function deedPlan(id, asset) { return { tag: deedTag(id, asset), amount: COSTS.give, petId: id, label: 'Tie token ' + asset + ' to #' + id }; }
  /** listPlan(id, deed, asset, price) -> the listing order: give the 1 token, get exactly the price. */
  function listPlan(id, deed, asset, price) { return { kind: 'order', give_asset: deed, give_quantity: 1, get_asset: asset, get_quantity: Math.round(Number(price)), expiration: SALE_EXPIRY, fee_required: 0, petId: id, label: 'List #' + id }; }
  /** buyPlan(S) -> gives exactly the price, gets the 1 token, expires after 1 block. */
  function buyPlan(S) { return { kind: 'order', give_asset: S.asset, give_quantity: S.price, get_asset: S.give, get_quantity: 1, expiration: 1, fee_required: 0, petId: S.petId, listing: S.n, label: 'Buy #' + S.petId + ' (listing ' + S.n + ')' }; }
  function cancelPlan(S) { return { kind: 'cancel', offer_hash: S.order, petId: S.petId, listing: S.n, label: 'Cancel listing ' + S.n + ' (#' + S.petId + ')' }; }
  function unsellTag(orderHash) { return 'pet:unsell:' + String(orderHash).slice(0, 8).toLowerCase(); }
  function unsellPlan(S) { return { tag: unsellTag(S.order), amount: COSTS.give, petId: S.petId, listing: S.n, label: 'Unlock #' + S.petId + ' early' }; }
  /** buyGuard(w, S, book, b, me) -> null (Buy is safe) or the reason Buy is off. book = the token pair's orders (api rows). */
  function buyGuard(w, S, book, b, me) { if (!S || saleState(w, S, b) !== 'open') return 'this listing has ended';
    if (me && me === S.seller) return 'this is your own listing';
    var o = (book || []).filter(function (x) { return x.tx_hash === S.order; })[0]; if (!o || o.status !== 'open' || Number(o.give_remaining) !== 1) return 'the listing order is not open on the DEX (' + (o ? o.status : 'not found') + ')';
    return null; }
  /** sellStep(w, p, me, b) -> 'mint' (no usable token: make + tie one) | 'list' (token held by the owner: one order). */
  function sellStep(w, p, me) { var d = deedOf(w, p); return d && d.ok && d.holder === me ? 'list' : 'mint'; }
  /** saleAmountText(asset, q): XCPETS as whole XCPETS + dander, XCP as whole XCP with up to 8 decimals (shop-safety: was sats; display only). */
  function saleAmountText(asset, q) { q = Number(q); if (asset === 'XCP') { var wx = Math.floor(q / 1e8), fx = String(q - wx * 1e8); fx = ('00000000' + fx).slice(-8).replace(/0+$/, ''); return wx.toLocaleString('en-US') + (fx ? '.' + fx : '') + ' XCP'; }
    var whole = Math.floor(q / 1e8), d = q - whole * 1e8; return whole.toLocaleString('en-US') + ' XCPETS' + (d ? ' + ' + d + ' dander' : ''); }
  function parseTag(tag) {
    var t = String(tag || '').trim().toUpperCase(), p = t.split(':'); if (p[0] !== 'PET') return { action: 'plain' };
    var a = p[1], n = function (i) { return parseInt(p[i], 10); };
    if (a === 'HATCH' && p.length === 2) return { action: 'hatch' };
    if (a === 'HATCHS' && (p.length === 2 || (p.length === 3 && /^(10|[1-9])$/.test(p[2])))) return { action: 'shatch', n: p.length === 3 ? n(2) : 1 }; /* season eggs; unknown tag below ACTIVATE_SEASONS_BLOCK */
    if (a === 'HATCHWIZ' && p.length === 2) return { action: 'hatchwiz' }; /* Wizard egg (inert before ACTIVATE_WIZ_COLD_BLOCK + the Wizard's Mythic) */
    if (a === 'KEKCARD' && (p.length === 2 || (p.length === 3 && idOk(p[2])))) return { action: 'kekcard', petId: p.length === 3 ? n(2) : null }; /* LORDKEK card claim (inert: same rejection as an unknown tag until kekCardOn) */
    if (a === 'SIGN' && (p.length === 2 || (p.length === 3 && idOk(p[2])))) return { action: 'wsign', petId: p.length === 3 ? n(2) : null }; /* Join us sign claim (inert before) */
    if (a === 'HATCHZAP' && p.length === 2) return { action: 'zap', n: ELECTRIC_N, cost: ELECTRIC_COST }; /* Electric Eggs; plain burn below ACTIVATE_ELECTRIC_BLOCK */
    if ((a === 'HATCH12' || a === 'HATCH144') && p.length === 2) return { action: 'pack', n: a === 'HATCH12' ? 12 : 144, cost: a === 'HATCH12' ? 690 : 6900 };
    if (a === 'FEED' && p.length === 2) return { action: 'cfeed' };
    if (a === 'QUEST' && p.length === 4 && idOk(p[2]) && /^(SPAM|COLD|KEK|WIZ|MINE)$/.test(p[3])) return { action: 'quest', petId: n(2), q: p[3].toLowerCase() }; /* Mythic quests; inert (unknown tag) below ACTIVATE_QUEST_BLOCK */
    if (a === 'LOOK' && p.length >= 5 && (p.length - 3) % 2 === 0 && (p.length - 3) / 2 <= LOOK_MAX_PAIRS && idOk(p[2])) { var lops = []; for (var li = 3; li < p.length; li += 2) { if (!LOOK_CODES[p[li]] || (p[li + 1] !== 'ON' && p[li + 1] !== 'OFF')) return { action: 'invalid' }; lops.push({ code: p[li], on: p[li + 1] === 'ON' }); } return { action: 'look', petId: n(2), ops: lops }; } /* look picker; inert below ACTIVATE_LOOK_PICK_BLOCK */
    if (a === 'DIP' && p.length === 3 && idOk(p[2])) return { action: 'dip', petId: n(2) }; /* POOL DIP; inert (unknown tag) below ACTIVATE_POOL_DIP_BLOCK */
    if (a === 'RAID' && p.length === 3 && idOk(p[2])) return { action: 'raid', petId: n(2) }; /* raids; inert (unknown tag) below ACTIVATE_RAID_BLOCK */
    if (a === 'AURA' && p.length === 4 && idOk(p[2]) && (p[3] === 'ON' || p[3] === 'OFF')) return { action: 'aura', petId: n(2), on: p[3] === 'ON' }; /* flame looks Lights On / Out; inert below ACTIVATE_QUEST_BLOCK */
    if (a === 'FEED' && p.length === 3 && idOk(p[2])) return { action: 'feed', petId: n(2) };
    if (a === 'ROLL' && p.length === 3 && idOk(p[2])) return { action: 'roll', petId: n(2) };
    if (a === 'FR' && p.length === 3 && idOk(p[2])) return { action: 'froll', petId: n(2) };
    if (a === 'GRAVE' && p.length === 3 && idOk(p[2])) return { action: 'grave', petId: n(2), on: true }; /* grave gear opt-in; inert before ACTIVATE_GRAVE_GEAR_BLOCK */
    if (a === 'GRAVE' && p.length === 4 && idOk(p[2]) && p[3] === 'OFF') return { action: 'grave', petId: n(2), on: false };
    if (a === 'OF' && p.length === 3 && idOk(p[2])) return { action: 'oroll', petId: n(2) }; /* overflow roll (Mythic discount); inert before ACTIVATE_MYTHIC_DISCOUNT_BLOCK */
    if (a === 'UT' && p.length === 5 && /^(ALL|[1-9][0-9]{0,3})$/.test(p[2]) && /^[0-9A-V]{2}$/.test(p[3]) && /^[0-9A-V]{2,24}$/.test(p[4]) && t.length <= MAX_TAG_BYTES) { /* picked-pet spins (inert before ACTIVATE_SPIN_TARGET_BLOCK) */
      var utr = frDecode(p[4]), uta = parseInt(p[3], 32); if (utr && utr.length >= 2 && utr.length % 2 === 0 && uta < FR_ANCHOR_MOD && utr.every(function (v, k) { return k === 0 || v > 0; })) return { action: 'usespint', n: p[2] === 'ALL' ? 0 : n(2), all: p[2] === 'ALL', a: uta, runs: utr }; }
    if (a === 'RW' && p.length === 4 && /^[0-9A-V]{2}$/.test(p[2]) && /^[0-9A-V]{2,24}$/.test(p[3]) && t.length <= MAX_TAG_BYTES) { /* one-time re-wear (inert before ACTIVATE_SPIN_TARGET_BLOCK) */
      var rwr = frDecode(p[3]), rwa = parseInt(p[2], 32); if (rwr && rwr.length >= 2 && rwr.length % 2 === 0 && rwa < FR_ANCHOR_MOD && rwr.every(function (v, k) { return k === 0 || v > 0; })) return { action: 'rewear', a: rwa, runs: rwr }; }
    if (a === 'USESPIN' && p.length === 3 && p[2] === 'ALL') return { action: 'usespin', n: 0, all: true }; /* use ALL saved spins; unknown tag (community food) below ACTIVATE_USE_ALL_SPINS_BLOCK */
    if (a === 'USESPIN' && (p.length === 2 || (p.length === 3 && /^(10|[1-9])$/.test(p[2])))) return { action: 'usespin', n: p.length === 3 ? n(2) : 1 }; /* saved spins; inert before ACTIVATE_SPINS_BLOCK; N > 10 is invalid */
    if (a === 'SPIN' && p.length === 3 && PICK_SLOT_CODES[p[2]]) return { action: 'spin', slot: PICK_SLOT_CODES[p[2]] }; /* GEAR DROPS: pick the slot (unknown tag before ACTIVATE_GEAR_DROPS_BLOCK) */
    if (a === 'SPIN' && p.length === 2) return { action: 'spin' }; /* Pepe Wheel spin (random pet); inert before ACTIVATE_WHEEL_RANDOM_BLOCK */
    if (a === 'GIVE' && p.length === 4 && idOk(p[2]) && /^[1-9A-V][0-9A-V]{0,6}$/.test(p[3])) return { action: 'give', petId: n(2), to: parseInt(p[3], 32) }; /* gifting; inert before ACTIVATE_GIVE_BLOCK */
    if (a === 'GIVES' && (p.length === 4 || p.length === 5) && /^[1-9A-V][0-9A-V]{0,6}$/.test(p[2])) { /* batch gift; inert before ACTIVATE_GIVE_BLOCK */
      var gto = parseInt(p[2], 32), gids = [];
      if (p.length === 4 && /^[1-9A-V][0-9A-V]{0,5}(\.[1-9A-V][0-9A-V]{0,5})*$/.test(p[3])) { gids = p[3].split('.').map(function (x) { return parseInt(x, 32); }); /* list form: base-32 ids, ascending */
        for (var gi = 1; gi < gids.length; gi++) if (!(gids[gi] > gids[gi - 1])) return { action: 'invalid' }; return { action: 'gives', to: gto, ids: gids }; }
      if (p.length === 5 && idOk(p[3]) && /^[0-9A-V]{1,24}$/.test(p[4])) { for (var gj = 0; gj < p[4].length; gj++) { var gv = parseInt(p[4][gj], 32); for (var gb = 0; gb < 5; gb++) if (gv & (1 << gb)) gids.push(n(3) + 5 * gj + gb); } /* mask form: START + base-32 bit mask, like pet:rel */
        return gids.length ? { action: 'gives', to: gto, ids: gids } : { action: 'invalid' }; }
      return { action: 'invalid' }; }
    if (a === 'DEED' && p.length === 4 && idOk(p[2]) && /^[1-9A-Z][0-9A-Z]{0,12}$/.test(p[3])) { var dA = 'A' + b36ToDec(p[3]); if (deedOk(dA)) return { action: 'deed', petId: n(2), asset: dA }; } /* pet token binding; inert before ACTIVATE_SALES_BLOCK */
    if (a === 'UNSELL' && p.length === 3 && /^[0-9A-F]{8}$/.test(p[2])) return { action: 'unsell', ord: p[2].toLowerCase() }; /* end a shop listing early; inert before ACTIVATE_SALES_BLOCK */
    if (a === 'SWAP' && p.length === 4 && idOk(p[2]) && idOk(p[3])) return { action: 'swap', mine: n(2), theirs: n(3) }; /* swaps; inert before ACTIVATE_GIVE_BLOCK */
    if ((a === 'SWAPOK' || a === 'SWAPNO') && p.length === 3 && idOk(p[2])) return { action: a === 'SWAPOK' ? 'swapok' : 'swapno', n: n(2) };
    if (a === 'HI' && p.length === 2) return { action: 'hi' }; /* hello burn (player #); inert before ACTIVATE_GIVE_BLOCK */
    if (a === 'WAGMI' && p.length === 2) return { action: 'wagmi' }; /* inert before ACTIVATE_WAGMI_BLOCK */
    if (a === 'FIGHT' && p.length === 4 && idOk(p[2]) && idOk(p[3])) return { action: 'fight', a: n(2), b: n(3) };
    if (CEM_RUN_KIND[a] && p.length === 5 && /^[1-9A-V][0-9A-V]{0,5}$/.test(p[2]) && /^[0-9A-V]{2}$/.test(p[3]) && /^[0-9A-V]{2,24}$/.test(p[4]) && t.length <= MAX_TAG_BYTES) { /* CEMETERY RUNS (inert before ACTIVATE_CEM_RUNS_BLOCK) */
      var cr = frDecode(p[4]); if (!cr || cr.length < 2 || cr.length % 2) return { action: 'invalid' }; for (var crk = 1; crk < cr.length; crk += 2) if (!(cr[crk] > 0)) return { action: 'invalid' };
      return { action: 'cemr', kind: CEM_RUN_KIND[a], target: parseInt(p[2], 32), a: parseInt(p[3], 32), runs: cr }; }
    if ((a === 'MS' || a === 'MU') && p.length === 3 && t.length <= MAX_TAG_BYTES && /^[1-9A-V][0-9A-V]{0,5}(\.[1-9A-V][0-9A-V]{0,5})*$/.test(p[2])) { /* MYTHIC SAFE TICKS (inert, an unknown tag, below ACTIVATE_MG_SAFE_BLOCK) */
      var msi = p[2].split('.').map(function (x) { return parseInt(x, 32); }); for (var msk = 1; msk < msi.length; msk++) if (!(msi[msk] > msi[msk - 1])) return { action: 'invalid' };
      return { action: 'mgsafe', ids: msi, un: a === 'MU' }; }
    if (a === 'THRONE') return p.length === 4 && idOk(p[2]) && /^([1-9]|1[0-9]|2[01])$/.test(p[3]) ? { action: 'throne', god: n(2), seat: +p[3] } : { action: 'invalid' }; /* SEAT BATTLES: pet:throne:GOD:SEAT (inert, an unknown tag, below ACTIVATE_SEAT_BATTLE_BLOCK) */
    if (a === 'UNLEASH') return p.length === 3 && idOk(p[2]) ? { action: 'unleash', zombie: n(2) } : { action: 'invalid' }; /* MYTHIC GOD: pet:unleash:Z (inert, an unknown tag, below ACTIVATE_MYTHIC_UNLEASH_BLOCK) */
    if (/^(SEANCE|ALT|ALTM|ALTG|RAISE|ZFEED|ZFM|RPL|RPLG|RESURRECT)$/.test(a) && idOk(p[2] || '')) { /* CEMETERY LOOP tags; inert (unknown tag) below ACTIVATE_CEMETERY_LOOP_BLOCK */
      var cg = n(2), ck = a === 'ALTM' ? 'alt' : a === 'ZFM' ? 'zfeed' : a.toLowerCase(), cz = ck === 'zfeed' || ck === 'rpl' || ck === 'rplg' || ck === 'resurrect', cids = [];
      function cmk() { var o = { action: ck, ids: cids }; if (cz) o.zombie = cg; else o.grave = cg; return o; }
      if (a === 'RAISE' || a === 'RESURRECT') return p.length === 3 ? cmk() : { action: 'invalid' };
      if (a === 'ALTM' || a === 'ZFM') { if (p.length !== 5 || !idOk(p[3]) || !/^[0-9A-V]{1,24}$/.test(p[4])) return { action: 'invalid' }; for (var cj = 0; cj < p[4].length; cj++) { var cv = parseInt(p[4][cj], 32); for (var cb = 0; cb < 5; cb++) if (cv & (1 << cb)) cids.push(n(3) + 5 * cj + cb); }
        return cids.length ? cmk() : { action: 'invalid' }; }
      if (p.length !== 4 || !/^[1-9A-V][0-9A-V]{0,5}(\.[1-9A-V][0-9A-V]{0,5})*$/.test(p[3])) return { action: 'invalid' }; cids = p[3].split('.').map(function (x) { return parseInt(x, 32); });
      for (var ci = 1; ci < cids.length; ci++) if (!(cids[ci] > cids[ci - 1])) return { action: 'invalid' }; return cmk(); }
    if (a === 'ACCEPT' && p.length === 3 && idOk(p[2])) return { action: 'accept', fightId: n(2) };
    if (a === 'SD' && p.length === 4 && idOk(p[2]) && idOk(p[3])) return { action: 'sd', a: n(2), b: n(3) }; /* arena modes: inert before ACTIVATE_ARENA_MODES_BLOCK */
    if (a === 'TT' && p.length === 4 && /^[1-9][0-9]{0,6}\.[1-9][0-9]{0,6}$/.test(p[2]) && /^[1-9][0-9]{0,6}\.[1-9][0-9]{0,6}$/.test(p[3])) return { action: 'tt', a: p[2].split('.').map(Number), b: p[3].split('.').map(Number) };
    if (a === 'JOIN' && p.length === 4 && idOk(p[2]) && idOk(p[3])) return { action: 'join', fightId: n(2), petId: n(3) };
    if (a === 'RUMBLE' && p.length === 3 && idOk(p[2])) return { action: 'rumble', petId: n(2) };
    if (a === 'AD' && p.length >= 4) { /* Rug Me (inert before ACTIVATE_RUGME_BLOCK): any pet:ad:... parses; rugCheck gives the reason for a bad one */
      var aids = String(p[2]).split('.'), bad = aids.every(idOk) ? null : 'bad pet id list ' + p[2]; aids = aids.map(function (x) { return parseInt(x, 10); });
      if (!bad && aids.some(function (x, i) { return aids.indexOf(x) !== i; })) bad = 'a pet is listed twice';
      if (p.length > 5 || (p.length === 5 && !/^B\d{1,2}$/.test(p[4]))) bad = bad || 'too many fields'; /* owner 8:47 PM: bios are always random; an old-format :Bn field is accepted and IGNORED */
      return { action: 'ad', ids: aids, petId: aids[0], req: p[3], bad: bad, len: Buffer_len(t) }; }
    if (a === 'RUG' && p.length === 4 && idOk(p[2]) && idOk(p[3])) return { action: 'rug', petId: n(2), adId: n(3) };
    if (a === 'UNAD' && p.length === 3 && idOk(p[2])) return { action: 'unad', adId: n(2) };
    if (a === 'BREED' && p.length === 4 && idOk(p[2]) && idOk(p[3])) return { action: 'breed', a: n(2), b: n(3) };
    if (a === 'FM' && p.length === 4 && idOk(p[2]) && /^[0-9A-V]{1,27}$/.test(p[3])) { var fids = [];
      for (var q = 0; q < p[3].length; q++) { var fv = parseInt(p[3][q], 32); for (var fb = 0; fb < 5; fb++) if (fv & (1 << fb)) fids.push(n(2) + 5 * q + fb); } return { action: 'feedm', ids: fids }; }
    if (a === 'FL' && p.length === 3 && p[2].length <= MAX_TAG_BYTES - 7 && /^[1-9A-V][0-9A-V]{0,5}(\.[1-9A-V][0-9A-V]{0,5})+$/.test(p[2])) { /* pet:fl (inert before FEED_LIST_BLOCK) */
      var lids = p[2].split('.').map(function (x) { return parseInt(x, 32); });
      for (var li = 1; li < lids.length; li++) if (!(lids[li] > lids[li - 1])) return { action: 'invalid' };
      return { action: 'feedl', ids: lids }; }
    if ((a === 'FX' || a === 'FY' || a === 'SK' || a === 'SU') && p.length === 4 && idOk(p[2]) && /^[0-9A-V]{1,27}$/.test(p[3])) { var wi = []; /* id window, same bitmask as pet:fm */
      for (var wq = 0; wq < p[3].length; wq++) { var wv = parseInt(p[3][wq], 32); for (var wb = 0; wb < 5; wb++) if (wv & (1 << wb)) wi.push(n(2) + 5 * wq + wb); }
      if (!wi.length) return { action: 'invalid' }; return a === 'FX' || a === 'FY' ? { action: 'feeda', ex: wi, un: a === 'FY' } : { action: 'skip', ids: wi, un: a === 'SU' }; }
    if ((a === 'FY' || a === 'SK' || a === 'SU') && p.length === 3 && p[2].length <= MAX_TAG_BYTES - 7 && /^[1-9A-V][0-9A-V]{0,5}(\.[1-9A-V][0-9A-V]{0,5})*$/.test(p[2])) {
      var yi = p[2].split('.').map(function (x) { return parseInt(x, 32); }); for (var yk = 1; yk < yi.length; yk++) if (!(yi[yk] > yi[yk - 1])) return { action: 'invalid' };
      return a === 'FY' ? { action: 'feeda', ex: yi, un: true } : { action: 'skip', ids: yi, un: a === 'SU' }; }
    if (a === 'DC' && (p.length === 3 || p.length === 5) && /^[0-3]$/.test(p[2]) && t.length <= MAX_TAG_BYTES) { /* daily chores (inert before ACTIVATE_DAILY_CHORES_BLOCK) */
      var dcf = parseInt(p[2], 10); if (p.length === 3) return dcf ? { action: 'chores', wagmi: !!(dcf & DC_WAGMI), spins: !!(dcf & DC_SPINS) } : { action: 'invalid' };
      if (!/^[0-9A-V]{2}$/.test(p[3]) || !/^[0-9A-V]{2,22}$/.test(p[4])) return { action: 'invalid' };
      var dcr = frDecode(p[4]); if (!dcr || dcr.length < 2 || dcr.length % 2) return { action: 'invalid' }; for (var dk = 1; dk < dcr.length; dk++) if (!(dcr[dk] > 0)) return { action: 'invalid' };
      return { action: 'chores', wagmi: !!(dcf & DC_WAGMI), spins: !!(dcf & DC_SPINS), a: parseInt(p[3], 32), runs: dcr }; }
    if (a === 'FR' && p.length === 4 && /^[0-9A-V]{2}$/.test(p[2]) && /^[0-9A-V]{2,24}$/.test(p[3]) && t.length <= MAX_TAG_BYTES) { /* pet:fr feed runs (inert before ACTIVATE_FEED_RUNS_BLOCK) */
      var rr = frDecode(p[3]); if (!rr || rr.length < 2 || rr.length % 2) return { action: 'invalid' }; for (var rk = 1; rk < rr.length; rk++) if (!(rr[rk] > 0)) return { action: 'invalid' };
      return { action: 'feedr', a: parseInt(p[2], 32), runs: rr }; }
    if (a === 'FA' && p.length === 2) return { action: 'feeda', ex: [] }; /* one-tx feed all (inert before FEED_ALL_BLOCK) */
    if (a === 'FX' && p.length === 3 && p[2].length <= MAX_TAG_BYTES - 7 && /^[1-9A-V][0-9A-V]{0,5}(\.[1-9A-V][0-9A-V]{0,5})*$/.test(p[2])) {
      var xids = p[2].split('.').map(function (x) { return parseInt(x, 32); });
      for (var xi = 1; xi < xids.length; xi++) if (!(xids[xi] > xids[xi - 1])) return { action: 'invalid' };
      return { action: 'feeda', ex: xids }; }
    if (a === 'C' && p[2] === 'ROLL' && (p.length === 3 || (p.length === 4 && V2_SLOTS.indexOf(p[3].toLowerCase()) >= 0))) return { action: 'croll', slot: p.length === 4 ? p[3].toLowerCase() : null };
    if (a === 'C' && p[2] === 'ROLL' && p.length === 4 && SLOT_NAME_CODES[p[3]]) return { action: 'croll', slot: SLOT_NAME_CODES[p[3]], nameCode: true }; /* new slot-name codes, valid from ACTIVATE_SLOTNAME_BLOCK */
    if (a === 'REL') {
      if (p.length === 3 && idOk(p[2])) return { action: 'release', ids: [n(2)] };
      if (p.length === 4 && idOk(p[2]) && /^[0-9A-V]{1,24}$/.test(p[3])) { var ids = [];
        for (var j = 0; j < p[3].length; j++) { var v = parseInt(p[3][j], 32); for (var b = 0; b < 5; b++) if (v & (1 << b)) ids.push(n(2) + 5 * j + b); } return { action: 'release', ids: ids }; }
    }
    if (a === 'GRIND' && (p.length === 2 || (p.length === 3 && /^[1-9][0-9]{0,3}$/.test(p[2]) && n(2) <= 2000))) return { action: 'grind', n: p.length === 3 ? n(2) : 0 }; /* MEAT GRINDER (inert before ACTIVATE_GRIND_BLOCK) */
    if (a === 'GRIND' && p.length === 4 && /^[1-9][0-9]{0,3}$/.test(p[2]) && n(2) <= 2000 && GRIND_KEEP.hasOwnProperty(p[3])) return { action: 'grind', n: n(2), maxT: GRIND_KEEP[p[3]] }; /* MEAT GRINDER 2 keep choice (unknown tag before ACTIVATE_GRIND2_BLOCK) */
    if (a === 'PANTRY' && p.length === 2) return { action: 'pantry' }; /* PANTRY (inert before ACTIVATE_PANTRY_BLOCK) */
    if (a === 'PX' && p.length === 2) return { action: 'pantry', op: 'clear' };
    if ((a === 'PP' || a === 'PX') && p.length === 4 && /^[0-9A-V]{2}$/.test(p[2]) && /^[0-9A-V]{2,24}$/.test(p[3]) && t.length <= MAX_TAG_BYTES) {
      var ppr = frDecode(p[3]); if (!ppr || ppr.length < 2 || ppr.length % 2) return { action: 'invalid' }; for (var ppk = 1; ppk < ppr.length; ppk++) if (!(ppr[ppk] > 0)) return { action: 'invalid' };
      return { action: 'pantry', op: a === 'PP' ? 'add' : 'del', a: parseInt(p[2], 32), runs: ppr }; }
    /* GEAR FORGE (unknown tags = community food before ACTIVATE_GEAR_FORGE_BLOCK) */
    if (a === 'GEARUP' && p.length >= 2 && p.length <= 2 + GEARUP_MAX_IDS) { for (var gui = 2; gui < p.length; gui++) if (!idOk(p[gui])) return { action: 'invalid' }; return { action: 'gearup', ids: p.slice(2).map(Number) }; }
    if (a === 'SMASH' && p.length === 3 && SMASH_TOP.hasOwnProperty(p[2])) return { action: 'smash', top: SMASH_TOP[p[2]] };
    if (a === 'FUSE' && p.length === 2) return { action: 'fuse' };
    if (a === 'GEAROFF' && p.length >= 2 && p.length <= 2 + GEAROFF_MAX_IDS) { for (var goi = 2; goi < p.length; goi++) if (!idOk(p[goi])) return { action: 'invalid' }; return { action: 'gearoff', ids: p.slice(2).map(Number) }; } /* GEAR STASH (unknown tags before ACTIVATE_GEAR_STASH_BLOCK) */
    if (a === 'WEAR' && p.length >= 4 && p.length <= 3 + WEAR_MAX && idOk(p[2]) && t.length <= MAX_TAG_BYTES) { var wgs = []; for (var wgi = 3; wgi < p.length; wgi++) { if (!/^(0|[1-9A-V][0-9A-V]{0,6})$/.test(p[wgi])) return { action: 'invalid' }; var wgid = 'g' + parseInt(p[wgi], 32); if (wgs.indexOf(wgid) >= 0) return { action: 'invalid' }; wgs.push(wgid); } return { action: 'wear', petId: n(2), gids: wgs }; }
    if (a === 'DUSTROLL' && p.length === 3 && idOk(p[2])) return { action: 'dustroll', petId: n(2) };
    if (a === 'DUSTROLL' && p.length === 4 && idOk(p[2]) && PICK_SLOT_CODES[p[3]]) return { action: 'dustroll', petId: n(2), slot: PICK_SLOT_CODES[p[3]] }; /* GEAR DROPS: pick the slot */
    if (a === 'LOOT' && p.length === 2) return { action: 'loot' }; /* DAILY LOOT (unknown tag = community food before ACTIVATE_LOOT_BLOCK) */
    if (a === 'WELCOME' && p.length === 2) return { action: 'welcome' }; /* HOLDER WELCOME GIFT (unknown tag = community food before ACTIVATE_WELCOME_BLOCK) */
    if ((a === 'HD' || a === 'HU') && t.length <= MAX_TAG_BYTES) { /* on-chain discard / add back (community food before ACTIVATE_ONCHAIN_DISCARD_BLOCK) */
      var hide = a === 'HD';
      if (p.length === 3 && /^(ALL|C|U|R|L|NF|S[0-5])$/.test(p[2])) return { action: hide ? 'hd' : 'hu', filter: p[2].toLowerCase() };
      if (p.length === 4 && /^[0-9A-V]{2}$/.test(p[2]) && /^[0-9A-V]{2,24}$/.test(p[3])) { var hdr = frDecode(p[3]); if (!hdr || hdr.length < 2 || hdr.length % 2) return { action: 'invalid' }; for (var hdk = 1; hdk < hdr.length; hdk += 2) if (!(hdr[hdk] > 0)) return { action: 'invalid' }; return { action: hide ? 'hd' : 'hu', mode: 0, a: parseInt(p[2], 32), runs: hdr }; }
      if (p.length === 5 && /^[01]$/.test(p[2]) && /^[0-9A-V]{2}$/.test(p[3]) && /^[0-9A-V]{2,22}$/.test(p[4])) { var hdr2 = frDecode(p[4]); if (!hdr2 || hdr2.length < 2 || hdr2.length % 2) return { action: 'invalid' }; for (var hdk2 = 1; hdk2 < hdr2.length; hdk2 += 2) if (!(hdr2[hdk2] > 0)) return { action: 'invalid' }; return { action: hide ? 'hd' : 'hu', mode: +p[2], a: parseInt(p[3], 32), runs: hdr2 }; }
      return { action: 'invalid' }; }
    return { action: 'invalid' };
  }
  /** releaseBatches(ids) -> burn plans, each <= 120 pets AND a <= 34-byte pet:rel tag (START:base32 mask). */
  function releaseBatches(ids) {
    ids = ids.map(Number).filter(function (x, i, a) { return x >= 1 && a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
    var out = [], i = 0;
    while (i < ids.length) {
      var start = ids[i], cap = MAX_TAG_BYTES - ('pet:rel:' + start + ':').length, maxId = start + 5 * cap - 1, inB = [];
      while (i < ids.length && ids[i] <= maxId && inB.length < MAX_RELEASE_PER_BURN) inB.push(ids[i++]);
      var tag;
      if (inB.length === 1) tag = 'pet:rel:' + start;
      else { var d = []; inB.forEach(function (x) { var o = x - start, j = Math.floor(o / 5); while (d.length <= j) d.push(0); d[j] |= 1 << (o % 5); });
        tag = 'pet:rel:' + start + ':' + d.map(function (v) { return v.toString(32).toUpperCase(); }).join(''); }
      out.push({ tag: tag, ids: inB, amount: COSTS.release, label: 'Release ' + inB.length + ' pet' + (inB.length > 1 ? 's' : '') });
    }
    out.forEach(function (p, k) { if (out.length > 1) p.label += ' (burn ' + (k + 1) + ' of ' + out.length + ')'; });
    return out;
  }
  function burnSummary(plans) { var total = plans.reduce(function (a, p) { return a + Number(p.amount || 0); }, 0);
    return { burns: plans.length, total: Math.round(total * 1e8) / 1e8, feeSats: plans.length * FEE_SATS, feeBtc: plans.length * FEE_SATS / 1e8 }; }
  function validFeedAmount(amount, block) { var min = block != null && block < V2_FROM_BLOCK ? COSTS.feedMinV1 : COSTS.feedMin; return Number(amount) >= min; }

  // ---------------------------------------------------------------- fights (pure, replayable)
  function gearPower(gear) { return (gear || []).reduce(function (a, g) { var it = view(BY_ID[g.item]); return a + 1 + (it ? it.tier : 0) * 2; }, 0); }
  /* ACTIVATE_FIGHT_GEAR_BLOCK (audit-fixes, PREVIEW: tip 972985 at Oct 24 2026 ~6:15 PM CT + 6; re-set to tip + 6 when merged).
   * Equip ops are local to one device (localStorage), so before this block two viewers with different local equips could
   * replay a different fight. From this block, fights, rumbles and spoils read only ON-CHAIN gear: what the pet wears from
   * chain events alone (auto-wear on rolls, won pieces, sweeps), as if no local equip op existed. replay() gets that by running
   * the same rows once without ops and recording, per fight, the gear each pet wore there (chainGear below). Local equips still
   * show on the pet; they just do not count in fights. Before the block nothing changes. */
  var ACTIVATE_FIGHT_GEAR_BLOCK = 973000; /* tip 972994 + 6 */
  function fightGearOn(b) { return b >= ACTIVATE_FIGHT_GEAR_BLOCK; }
  /* chainGear(w, kind, id): gear gids for a fight read. Recording world (no ops): record wornOf. Main world: read the record. */
  function chainGear(w, kind, id, list) {
    var cg = w && w._cg; if (!cg || !fightGearOn(w._b || 0)) return list();
    var k = kind + ':' + (w._b || 0) + ':' + id, n = cg.n[k] = (cg.n[k] || 0) + 1; k += ':' + n;
    if (cg.rec) { var l = list(); cg.map[k] = l.map(function (g) { return g.gid; }); return l; }
    var gids = cg.map[k]; if (!gids) return list(); /* same chain events => always recorded; fallback keeps old behavior */
    return gids.map(function (gid) { return w.items[gid]; }).filter(Boolean);
  }
  function snapshot(p, w) { var s = { id: p.id, name: p.name, species: p.species, tier: p.tier, stage: p.stage, stats: Object.assign({}, p.stats),
    gear: w ? chainGear(w, 'snap', p.id, function () { return wornOf(w, p.id); }).map(function (g) { return { gid: g.gid, item: g.item, slot: g.slot }; }) : [] };
    if (w && stashOn(w._b)) { var sk = setsIn(s.gear); if (sk.length) { s.sets = sk; s.setBonus = sk.length * SET_BONUS; } } /* GEAR SETS: only from the gate, so older fight records keep their shape */
    return s; }
  function hitGear(s) { return gearPower(s.gear) + (s.setBonus || 0); } /* gear power + GEAR SETS bonus (0 before the gate) */
  function weaponOf(s) { var h = (s.gear || []).filter(function (g) { return g.slot === 'hand'; })[0]; return h && BY_ID[h.item] ? BY_ID[h.item].label : 'bare paws'; }
  /** simulateFight(seedStr, snapA, snapB) -> { winner:'a'|'b', turns:[...], hp } — pure; same inputs => same fight. */
  function simulateFight(seedStr, A, B, start) { /* start (arena modes, Tag Team): optional carried-over HP { a, b }; omitted = Classic, unchanged */
    var R = stream('XCPETS:v2:fight:' + seedStr + ':' + JSON.stringify([A.stats, A.gear, B.stats, B.gear]));
    function hp0(s) { return 40 + s.stats.vigor * 2 + s.stats.grit + s.stage * 6; }
    var hp = { a: hp0(A), b: hp0(B) }, max = { a: hp.a, b: hp.b }, side = { a: A, b: B }, turns = [];
    if (start) { if (start.a != null) hp.a = start.a; if (start.b != null) hp.b = start.b; }
    var first = (A.stats.zoom + R() % 10) >= (B.stats.zoom + R() % 10) ? 'a' : 'b';
    for (var t = 0; t < FIGHT_TURNS && hp.a > 0 && hp.b > 0; t++) {
      var at = t % 2 === 0 ? first : (first === 'a' ? 'b' : 'a'), df = at === 'a' ? 'b' : 'a', s = side[at];
      var crit = R() % 100 < 5 + Math.floor(s.stats.luck / 4), dodge = R() % 100 < Math.floor(side[df].stats.zoom / 5);
      var dmg = dodge ? 0 : Math.max(1, 4 + Math.floor(s.stats.spark / 3) + hitGear(s) + (R() % 8) - Math.floor(side[df].stats.grit / 6)) * (crit ? 2 : 1);
      hp[df] = Math.max(0, hp[df] - dmg);
      turns.push({ n: t + 1, by: at, weapon: weaponOf(s), dmg: dmg, crit: crit, dodge: dodge, hpA: hp.a, hpB: hp.b });
    }
    var winner = hp.a / max.a === hp.b / max.b ? (R() % 2 ? 'a' : 'b') : (hp.a / max.a > hp.b / max.b ? 'a' : 'b');
    return { winner: winner, turns: turns, maxA: max.a, maxB: max.b };
  }

  function fightHp0(s) { return 40 + s.stats.vigor * 2 + s.stats.grit + s.stage * 6; }
  /** simulateSudden(seedStr, A, B) -> { winner, turns, maxA, maxB, coin } (arena modes). First landed swing wins; a crit can't be dodged.
   * Miss = defender dodge (zoom/5 %) or whiff (10 + grit/6 % minus the attacker's gear power, capped at 15). 12 misses = seeded coin flip.
   * Turns use the Classic shape (hpA/hpB/dmg) so the arena scene plays them unchanged: a hit takes the target to 0. */
  function simulateSudden(seedStr, A, B) {
    var R = stream('XCPETS:v2:sd:' + seedStr + ':' + JSON.stringify([A.stats, A.gear, B.stats, B.gear]));
    var hp = { a: fightHp0(A), b: fightHp0(B) }, max = { a: hp.a, b: hp.b }, side = { a: A, b: B }, turns = [], winner = null;
    var first = (A.stats.zoom + R() % 10) >= (B.stats.zoom + R() % 10) ? 'a' : 'b';
    for (var t = 0; t < FIGHT_TURNS && !winner; t++) {
      var at = t % 2 === 0 ? first : (first === 'a' ? 'b' : 'a'), df = at === 'a' ? 'b' : 'a', s = side[at], d = side[df];
      var crit = R() % 100 < 5 + Math.floor(s.stats.luck / 4), dodge = R() % 100 < Math.floor(d.stats.zoom / 5), whiff = R() % 100 < Math.max(0, 10 + Math.floor(d.stats.grit / 6) - Math.min(15, hitGear(s)));
      var hit = crit || (!dodge && !whiff), dmg = hit ? hp[df] : 0; if (hit) { hp[df] = 0; winner = at; }
      turns.push({ n: t + 1, by: at, weapon: weaponOf(s), dmg: dmg, crit: crit && hit, dodge: !hit, hpA: hp.a, hpB: hp.b, sd: true });
    }
    var coin = !winner; if (!winner) winner = R() % 2 ? 'a' : 'b';
    return { winner: winner, turns: turns, maxA: max.a, maxB: max.b, coin: coin };
  }
  /** simulateTag(seedStr, [A1, A2], [B1, B2]) -> { winner: 'a'|'b', bouts, out } (arena modes). Relay of Classic bouts: the bout loser is out,
   * the winner stays with the HP it has left, the loser's partner tags in at full HP; ends when one side has no pets left (max 3 bouts). */
  function simulateTag(seedStr, As, Bs) {
    var ia = 0, ib = 0, hpA = null, hpB = null, bouts = [], out = [];
    for (var k = 1; ia < As.length && ib < Bs.length && k <= 3; k++) {
      var x = As[ia], y = Bs[ib], res = simulateFight(seedStr + ':tt' + k, x, y, { a: hpA, b: hpB }), last = res.turns[res.turns.length - 1];
      var endA = last ? last.hpA : (hpA != null ? hpA : fightHp0(x)), endB = last ? last.hpB : (hpB != null ? hpB : fightHp0(y));
      bouts.push({ k: k, a: x.id, b: y.id, winner: res.winner === 'a' ? x.id : y.id, loser: res.winner === 'a' ? y.id : x.id, turns: res.turns, maxA: res.maxA, maxB: res.maxB, startA: hpA != null ? hpA : res.maxA, startB: hpB != null ? hpB : res.maxB });
      if (res.winner === 'a') { out.push({ id: y.id, by: x.id }); ib++; hpA = Math.max(1, endA); hpB = null; } else { out.push({ id: x.id, by: y.id }); ia++; hpB = Math.max(1, endB); hpA = null; }
    }
    return { winner: ia < As.length ? 'a' : 'b', bouts: bouts, out: out };
  }

  // ---------------------------------------------------------------- dead pets leave after 14 game days
  /* DEAD PET RETIRE (owner Nov 20 2026). From ACTIVATE_RETIRE_DEAD_BLOCK a dead pet leaves the world
   * once it has been dead for RETIRE_DEAD_DAYS game days. Game days are clock() / BLOCKS_PER_DAY (144).
   * The pause PAUSE_FROM–PAUSE_UNTIL (975817–976518) does not count. The death moment is p.deathBlock,
   * the same field liveAt writes. For a starved pet that value is already a game-clock number:
   * (day(last meal) + NEGLECT_DAYS + 1) * BLOCKS_PER_DAY, and the pet is dead when clock(b) >= deathBlock.
   * Fourteen game days later is clock(b) >= deathBlock + 14 * 144. A deathBlock that is not a multiple of
   * 144 is a chain height (a Mythic meal, or a zombie crumble clock) and is passed through clock() so the
   * pause is still skipped. Before the activation block this sweep does nothing, so earlier burns replay
   * the same. At the activation block every pet already past 14 game days dead leaves at once.
   * Proposed height: node.xcpets.fun tip 976738 on 2026-11-20 plus 288 blocks (two game days) = 977026.
   * The owner sets the real height. Sabo #1765 (MZ_FULL_ID) is never retired and this rule never describes
   * that pet as dead. Who else stays is retireSpareWhy(), one function, so the list can be trimmed. */
  var ACTIVATE_RETIRE_DEAD_BLOCK = 977026, RETIRE_DEAD_DAYS = 14;
  function retireDeadOn(b) { return ACTIVATE_RETIRE_DEAD_BLOCK != null && b != null && Number(b) >= Number(ACTIVATE_RETIRE_DEAD_BLOCK); }
  /* Limited species, read from the rules' own species tables: community species, the hand-drawn
   * community and 1-of-1 species objects, contest species, and the extra ids isContestSp names.
   * Ordinary hatch species (SPECIES12 and Chad) are removed. */
  function retireRareSpecies() {
    var ids = {}, add = function (id) { if (id) ids[id] = 1; };
    (PetCore.SPECIES || []).forEach(function (s) { if (s && s.community) add(s.id); });
    [WIZ_SP, KEK_SP, FT_SP, HP_SP, WR_SP, DJ_SP, VIK_SP, JP_SP, DR_SP].forEach(function (s) { if (s) add(s.id); });
    Object.keys(CONTEST || {}).forEach(add);
    ['bojackson', 'rarepigeon', 'borp', 'jacksonpepe'].forEach(function (id) { if (isContestSp(id)) add(id); });
    (SPECIES12 || []).forEach(function (s) { delete ids[s.id]; });
    delete ids.chad;
    return ids;
  }
  var RETIRE_RARE_SPECIES = null;
  function retireRareMap() { return RETIRE_RARE_SPECIES || (RETIRE_RARE_SPECIES = retireRareSpecies()); }
  function retireWeird(p) { var r = p && ((p.art && p.art.rareHatch) || p.rareHatch); return !!(r && r.version === 1 && WEIRD_KINDS.indexOf(r.kind) >= 0); }
  function retireLegendHatch(p) { var r = p && ((p.art && p.art.rareHatch) || p.rareHatch); return !!(r && r.version === 1 && (r.kind === 'djpepe' || r.kind === 'wizard' || r.kind === 'kek' || r.kind === 'god')); }
  /* First match wins. Trim or add a line here. Era badges are not a flag: every pet is born in some era. */
  function retireSpareWhy(p) {
    if (!p) return null;
    if (p.id === MZ_FULL_ID) return 'sabo';
    if (p.community) return 'community';
    if ((p.tier | 0) === 3) return 'legendary';
    if (p.stage === 5 || p.mythicCare || p.ascended || p.mythicGod || (p.mgDead && !p.mgDead.over)) return 'mythic';
    if (retireRareMap()[p.species]) return 'rare-species';
    if (isHybrid(p.species) || isHybrid3(p.species) || p.hybrid || (p.art && p.art.hybrid)) return 'hybrid';
    if (p.burnLord || p.supreme || p.contest || p.top3Grant || p.priorityGrant || isOneOfOne(p)) return 'grant';
    if (p.deed || p.keepsake) return 'deed';
    if (p.jackpot) return 'event';
    if (retireLegendHatch(p)) return 'legend-hatch';
    if (retireWeird(p)) return 'weird';
    return null;
  }
  function retireSpareFlags(p) {
    if (!p) return [];
    var f = [];
    if (p.id === MZ_FULL_ID) f.push('sabo');
    if (p.community) f.push('community');
    if ((p.tier | 0) === 3) f.push('legendary');
    if (p.stage === 5 || p.mythicCare || p.ascended || p.mythicGod || (p.mgDead && !p.mgDead.over)) f.push('mythic');
    if (retireRareMap()[p.species]) f.push('rare-species');
    if (isHybrid(p.species) || isHybrid3(p.species) || p.hybrid || (p.art && p.art.hybrid)) f.push('hybrid');
    if (p.burnLord || p.supreme || p.contest || p.top3Grant || p.priorityGrant || isOneOfOne(p)) f.push('grant');
    if (p.deed || p.keepsake) f.push('deed');
    if (p.jackpot) f.push('event');
    if (retireLegendHatch(p)) f.push('legend-hatch');
    if (retireWeird(p)) f.push('weird');
    return f;
  }
  /* The death clock liveAt would store, without writing the pet. Null means this pet is not dead at b. */
  function retireDeathClock(w, p, b) {
    if (!p || p.released || p.community || p.mythicGod || p.id === MZ_FULL_ID) return null;
    if (p.zombie && !p.zombie.end) {
      if (p.zombie.mfed) return null;
      if (span(b, p.zombie.fedAt) < CEM_FERAL_BLOCKS + CEM_CRUMBLE_BLOCKS) return null;
      /* Same crumble block cemLive stores: spanAt once ACTIVATE_ZOMBIE_CLOCK_BLOCK is on, a raw sum before it. */
      return clock(cemDue(p.zombie.fedAt, CEM_FERAL_BLOCKS + CEM_CRUMBLE_BLOCKS, b));
    }
    if (p.mgDead && !p.mgDead.over) return clock(p.mgDead.block);
    var last = p.lastFed != null ? p.lastFed : p.hatchBlock;
    if (last == null) return null;
    if (p.clockFrom != null) last = Math.max(last, p.clockFrom);
    var th = petThresholds(w, p, b), mythic = p.care >= th[5] || !!p.ascended;
    if (mythicKeepOn(b) && w && w.everMythic && w.everMythic[p.id] != null) mythic = true;
    if (mythic) return null;
    return (day(last) + NEGLECT_DAYS + 1) * BLOCKS_PER_DAY;
  }
  function retireDeadDue(w, p, b) {
    if (!retireDeadOn(b) || !p || retireSpareWhy(p)) return false;
    var dc = retireDeathClock(w, p, b);
    if (dc == null) return false;
    return clock(b) >= dc + RETIRE_DEAD_DAYS * BLOCKS_PER_DAY;
  }
  function retireDeadTargets(t) {
    if (!t) return [];
    var ids = [], add = function (x) { if (typeof x === 'number' && x > 0) ids.push(x); };
    if (t.action === 'fight' || t.action === 'breed' || t.action === 'sd' || t.action === 'rumble') { add(t.a); add(t.b); add(t.petId); }
    else if (t.action === 'tt') { (t.a || []).forEach(add); (t.b || []).forEach(add); }
    else if (t.action === 'swap') { add(t.mine); add(t.theirs); }
    else if (t.action === 'cemr') add(t.target);
    else { add(t.petId); add(t.grave); add(t.zombie); (t.ids || []).forEach(add); }
    return ids;
  }
  function retireDeadSendWhy(w, t, b) {
    if (!retireDeadOn(b) || !t || !w || !w.byId) return null;
    var ids = retireDeadTargets(t), i, id, p;
    for (i = 0; i < ids.length; i++) {
      id = ids[i]; if (id === MZ_FULL_ID) continue;
      p = w.byId[id];
      if (!p && w.crumbledGone && w.crumbledGone[id] != null) return 'Pet #' + id + ' crumbled to dust at block ' + w.crumbledGone[id] + ' and is gone forever. This burn would only feed the community pet.';
      if (!p) return 'No such pet #' + id + '. Pets that have been dead for ' + RETIRE_DEAD_DAYS + ' game days have left the game, and this burn would only feed the community pet.';
      if (retireDeadDue(w, p, b)) return 'Pet #' + id + ' has left the game after ' + RETIRE_DEAD_DAYS + ' days dead. This burn would only feed the community pet.';
    }
    return null;
  }
  function retireDeadBanner() {
    if (ACTIVATE_RETIRE_DEAD_BLOCK == null) return '';
    return 'From block ' + Number(ACTIVATE_RETIRE_DEAD_BLOCK).toLocaleString('en-US') + ', a pet that has been dead for ' + RETIRE_DEAD_DAYS + ' game days leaves the game. Legendary and Mythic pets, rare species, special pets, and weird hatches stay. A burn aimed at a pet that has left only feeds the community pet. This page will not ask you to sign one.';
  }
  /* Game-clock value at which p leaves, or 0 if this pet never leaves. Recomputed when liveAt marks the pet dirty. */
  function retireStamp(w, p, b) {
    if (!p || retireSpareWhy(p)) return 0;
    var dc = retireDeathClock(w, p, b);
    if (dc == null) return 0;
    return dc + RETIRE_DEAD_DAYS * BLOCKS_PER_DAY;
  }
  function retireMemo(w) {
    if (w._retireMemo) return w._retireMemo;
    Object.defineProperty(w, '_retireMemo', { value: new Map(), writable: true, configurable: true });
    Object.defineProperty(w, '_retireDirty', { value: [], writable: true, configurable: true });
    Object.defineProperty(w, '_retireSoon', { value: [], writable: true, configurable: true });
    Object.defineProperty(w, '_retireCursor', { value: 0, writable: true, configurable: true });
    return w._retireMemo;
  }
  function hide(w, k, v) { Object.defineProperty(w, k, { value: v, writable: true, configurable: true }); }
  function retireDeadSweep(w, b, force) {
    if (!retireDeadOn(b) || !w || !w.pets) return 0;
    if (!force && w._retireDeadBlock === b) return 0;
    hide(w, '_retireDeadBlock', b);
    var M = retireMemo(w), ck = clock(b), i, p, id, at, soon, dirty, seen, gone, n, C;
    if (!w._retireReady) {
      soon = [];
      for (i = 0; i < w.pets.length; i++) { p = w.pets[i]; at = retireStamp(w, p, b); M.set(p.id, at); if (at) soon.push({ id: p.id, at: at }); }
      soon.sort(function (x, y) { return x.at - y.at || x.id - y.id; });
      hide(w, '_retireSoon', soon); hide(w, '_retireCursor', 0);
      hide(w, '_retireReady', 1);
    } else if (w._retireDirty && w._retireDirty.length) {
      dirty = w._retireDirty; hide(w, '_retireDirty', []); seen = {};
      for (i = 0; i < dirty.length; i++) {
        id = dirty[i]; if (seen[id]) continue; seen[id] = 1;
        p = w.byId[id]; if (!p) { M.delete(id); continue; }
        at = retireStamp(w, p, b); M.set(id, at);
      }
      soon = []; M.forEach(function (when, pid) { if (when) soon.push({ id: pid, at: when }); });
      soon.sort(function (x, y) { return x.at - y.at || x.id - y.id; });
      hide(w, '_retireSoon', soon); hide(w, '_retireCursor', 0);
    }
    soon = w._retireSoon; gone = {}; n = 0;
    while (w._retireCursor < soon.length && soon[w._retireCursor].at <= ck) {
      id = soon[w._retireCursor].id; w._retireCursor++;
      if (!w.byId[id] || gone[id]) continue;
      gone[id] = 1; n++;
    }
    if (!n) return 0;
    dropPets(w, gone, b);
    w.retiredDead = (w.retiredDead || 0) + n;
    return n;
  }
  /* dropPets(w, gone, b): take the pets in gone ({ id: 1 }) out of the world for good. Their gear goes back to its owner's bag,
   * an open altar on one closes as missed, and they leave the zombie list. Used by the 14-day sweep and by a crumble from
   * ACTIVATE_CRUMBLE_GONE_BLOCK (the same steps the sweep always ran, moved here unchanged). */
  function dropPets(w, gone, b) {
    var C;
    Object.keys(w.items || {}).forEach(function (k) { var g = w.items[k]; if (!g) return;
      if (g.on != null && gone[g.on]) g.on = null; if (g.grave != null && gone[g.grave]) g.grave = null; if (g.bag != null && gone[g.bag]) g.bag = null; });
    if (w.bags) Object.keys(gone).forEach(function (id) { delete w.bags[id]; });
    C = w.cem;
    if (C && C.altars) Object.keys(gone).forEach(function (id) { var A = C.altars[id]; if (!A || A.status !== 'open') return; cemFree(w, A, null); A.status = 'missed'; A.closed = b; });
    if (C && C.zombies) C.zombies = C.zombies.filter(function (id) { return !gone[id]; });
    if (w.everMythic) Object.keys(gone).forEach(function (id) { delete w.everMythic[id]; });
    Object.keys(gone).forEach(function (id) { delete w.byId[id]; });
    w.pets = w.pets.filter(function (q) { return !gone[q.id]; });
  }

  // ---------------------------------------------------------------- replay
  var SALE_DEX = null;
  var CG_CACHE = null;
  function replay(rows, blockHashes, ops, opts) { var was = REPLAYING; REPLAYING = true; try { return replay0(rows, blockHashes, ops, opts); } finally { REPLAYING = was; } } /* FIRE SALE GRACE: REPLAYING is true only inside the replay */
  function replay0(rows, blockHashes, ops, opts) {
    rows = rows || []; blockHashes = blockHashes || {}; ops = ops || []; opts = opts || {};
    var cgIn = null; /* ACTIVATE_FIGHT_GEAR_BLOCK: the on-chain gear record (a replay of the same rows with no local ops; cached per input) */
    if (opts._cgRec) cgIn = { rec: true, map: {}, n: {} };
    else if (ops.length && (opts.tip == null || opts.tip >= ACTIVATE_FIGHT_GEAR_BLOCK || carryOn(opts.tip)) /* sale-carry reads the record too */ && ops.some(function (o) { return o && o.kind === 'equip'; })) {
      var C = CG_CACHE;
      if (!(C && C.rows === rows && C.len === rows.length && C.hashes === blockHashes && C.nh === Object.keys(blockHashes).length && C.tip === opts.tip && C.dex === opts.dex && C.live === opts.live && C.cutoff === opts.cutoff)) {
        var w0 = replay(rows, blockHashes, [], Object.assign({}, opts, { _cgRec: true }));
        C = CG_CACHE = { rows: rows, len: rows.length, hashes: blockHashes, nh: Object.keys(blockHashes).length, tip: opts.tip, dex: opts.dex, live: opts.live, cutoff: opts.cutoff, map: w0._cg.map };
      }
      cgIn = { rec: false, map: C.map, n: {} };
    }
    var cut = (opts.cutoff != null ? opts.cutoff : CUTOFF_BLOCK) + 1 /* cut = first v2 block; opts.cutoff is inclusive like CUTOFF_BLOCK */, eng = opts.live !== undefined ? opts.live : LIVE_ENGINE;
    rows = readBurns(rows);
    var preRows = eng ? rows.filter(function (r) { return r.block_index < cut; }) : [];
    if (preRows.length) rows = rows.filter(function (r) { return r.block_index >= cut; });
    var ev = rows.map(function (r, i) { return { r: r, i: i, b: r.block_index, o: 0 }; }).concat(ops.map(function (o, i) { return { op: o, i: i, b: o.block_index, o: 1 }; }));
    ev.sort(function (x, y) { return x.b - y.b || x.o - y.o || x.i - y.i; });
    var tip = opts.tip != null ? opts.tip : ev.reduce(function (a, e) { return Math.max(a, e.b); }, 0);
    WIZ_POOL_FROM = Infinity; KEK_POOL_FROM = Infinity; FIRE_HASHES = blockHashes;
    var w = { _cg: cgIn, pets: [], byId: {}, items: {}, nextPet: 1, log: [], community: { burned: 0, feeds: 0, feeders: {}, gear: {}, gearLog: [] }, fights: [], rumbles: {}, breedReqs: [], tip: tip, nextItem: 1, tokens: {} };
    var seen = {};
    if (preRows.length) importLive(w, eng.replay(preRows.map(function (r) { return r.raw; }), blockHashes, { tip: cut - 1 }), cut);
    w.wagmi = {}; w.wagmiFirst = {}; w.swaps = []; w.players = {}; w.playerList = []; w.giftLog = [];
    SALE_DEX = opts.dex || null; var saleIx = salesOn(tip) ? dexIndex(SALE_DEX) : null; if (salesOn(tip)) { w.listings = []; w.deeds = {}; }
    preRows.forEach(function (r) { playerSeen(w, (r.raw || r).source); });
    function L(e, kind, msg, extra) { var o = Object.assign({ block: e.block_index, tx: e.tx_hash, kind: kind, msg: msg }, extra || {}); w.log.push(o); return o; }
    var resolvedWeeks = {};
    function maybeRumbles(b) { Object.keys(w.rumbles).forEach(function (wk) { var R = w.rumbles[wk]; if (!R.done && b >= R.seedBlock && blockHashes[R.seedBlock]) resolveRumble(w, R, blockHashes[R.seedBlock]); }); }
    w.burnedBy = {}; w.questsOut = []; w.questFeed = []; preRows.forEach(function (r) { var x = r.raw || r, a = Number(r.amount != null ? r.amount : x.quantity / 1e8); if (a > 0) w.burnedBy[x.source] = (w.burnedBy[x.source] || 0) + a; });
    w.freeRolls = {}; w.overflowUsed = {}; w.mythicOwners = {}; w.founderSeen = {}; preRows.forEach(function (r) { w.founderSeen[r.raw ? r.raw.tx_hash : r.tx_hash] = 1; });
    ev.forEach(function (e) {
      pantrySweep(w, e.b); /* PANTRY: day-start feeds come before anything else at this block; no-op below ACTIVATE_PANTRY_BLOCK */
      cemFlush(w, e.b); /* SEANCE ALWAYS RAISES: finish earlier blocks' seances first */
      if (saleIx) settleSales(w, e.b, saleIx);
      spinsGate(w, e.b); mgSweep(w, e.b, blockHashes); cemSweep(w, e.b); wizHatClear(w, e.b); jackpotChildSweep(w, e.b); jackpotNobreedSweep(w, e.b); mythicKeepSweep(w, e.b); grantFounders(w, e.b); spPairRetro(w, e.b); ragnarGift(w, e.b); grantWizPriority(w, e.b); grantTop3Wiz(w, e.b); grantBurnLords(w, e.b, blockHashes); grantContestEggs(w, e.b, blockHashes); grantBo(w, e.b, blockHashes); grantRp(w, e.b, blockHashes); grantRaisers(w, e.b); grantJp(w, e.b, blockHashes); grantViking(w, e.b, blockHashes); grantDragon(w, e.b, blockHashes); grantPowerSweep(w, e.b); grantMythicZFull(w, e.b); grantKekFlags(w, e.b); relabelTiers(w, e.b); wizTierRelabel(w, e.b); wizTier2Relabel(w, e.b); repairGear(w, e.b); allSlotsSweep(w, e.b); maybeRumbles(e.b); questLaunch(w, e.b); questSettle(w, e.b, blockHashes, L); earnSweep(w, e.b); lookSweep(w, e.b);       raidSweep(w, e.b, blockHashes); raidSettle(w, e.b, blockHashes, L);
      if (ACTIVATE_SEASONS_BLOCK != null) seasonSweep(w, e.b, blockHashes); /* SEASONS (gated): rewards at end + 6 */
      retireDeadSweep(w, e.b); /* dead pets past 14 game days leave before this block's burns; no-op below ACTIVATE_RETIRE_DEAD_BLOCK */
      if (e.op) { applyOp(w, e.op); return; }
      var r = e.r; if (seen[r.tx_hash]) return; seen[r.tx_hash] = 1; playerSeen(w, r.source);
      var amt = Number(r.amount), bh = blockHashes[r.block_index], t = parseTag(r.tag), v2 = r.block_index >= V2_FROM_BLOCK;
      if (retiredAt(t, r.block_index)) t = { action: 'invalid', retired: t.action }; /* TAG RETIREMENT gate (ACTIVATE_RETIRE_TAGS_BLOCK): retired tags = community food */
      w.burnedBy[r.source] = (w.burnedBy[r.source] || 0) + amt; w.community.burned += amt; // EVERY valid burn feeds the community pet (incl. failed actions, fights, rumbles, breeds)
      if (w.community.returnBlock == null && returnProgress(w.community.burned).done) { w.community.returnBlock = r.block_index; w.community.returnTx = r.tx_hash; }
      wizTrack(w, r, amt); kekTrack(w, r, amt); ftTrack(w, r, amt); homerTrack(w, r, amt); rabbitTrack(w, r, amt); groyperTrack(w, r, amt); /* GROYPER care (PREVIEW, inert: ACTIVATE_GROYPER_BLOCK null) */ /* THE WHITE RABBIT care (PREVIEW, inert: ACTIVATE_RABBIT_BLOCK null) */ /* HOMER PEPE care (inert: ACTIVATE_HOMER_BLOCK null) */ /* FUNTRUMP care (live from 972,880) */ /* Lord Kek care + Cold Storage (live from 972,396) */ /* Wizard Cold Storage trigger (display record, see ACTIVATE_WIZ_COLD_BLOCK) */
      if (!v2 && (t.action === 'fight' || t.action === 'accept' || t.action === 'rumble' || t.action === 'breed')) { L(r, 'plain', 'before v2 cutoff block ' + V2_FROM_BLOCK + ': plain burn (community food)'); return; }
      if (fireOn(r.block_index)) fireExtend(w, r.block_index - 1); /* fire sale arms are decided for blocks before this burn */
      var np0 = w.nextPet, res = handle(w, r, t, amt, bh, L); if (fireOn(r.block_index)) fireCredit(w, r, t, amt, res); if (ACTIVATE_RAID_V2_BLOCK != null) raidChip(w, r, res, amt); if (ACTIVATE_SEASONS_BLOCK != null) seasonPoints(w, r, res, w.nextPet - np0); if (earnOn(r.block_index) && res && res.kind !== 'rejected' && res.kind !== 'plain' && res.petId != null) earnBurn(w, w.byId[res.petId], amt, r.block_index);
    });
    pantrySweep(w, tip);
    cemFlush(w, tip, true); if (saleIx) settleSales(w, tip, saleIx, true);
    lookSweep(w, tip); if (fireOn(tip)) fireExtend(w, tip); spinsGate(w, tip); mgSweep(w, tip, blockHashes); cemSweep(w, tip); wizHatClear(w, tip); jackpotChildSweep(w, tip); jackpotNobreedSweep(w, tip); mythicKeepSweep(w, tip); grantFounders(w, tip); spPairRetro(w, tip); ragnarGift(w, tip); grantWizPriority(w, tip); grantTop3Wiz(w, tip); grantBurnLords(w, tip, blockHashes); grantContestEggs(w, tip, blockHashes); grantBo(w, tip, blockHashes); grantRp(w, tip, blockHashes); grantRaisers(w, tip); grantJp(w, tip, blockHashes); grantViking(w, tip, blockHashes); grantDragon(w, tip, blockHashes); grantPowerSweep(w, tip); grantMythicZFull(w, tip); grantKekFlags(w, tip); relabelTiers(w, tip); wizTierRelabel(w, tip); wizTier2Relabel(w, tip); repairGear(w, tip); allSlotsSweep(w, tip); maybeRumbles(tip); questLaunch(w, tip); questSettle(w, tip, blockHashes, L); earnSweep(w, tip); raidSweep(w, tip, blockHashes); raidSettle(w, tip, blockHashes, L);
    if (ACTIVATE_SEASONS_BLOCK != null) seasonSweep(w, tip, blockHashes);
    w.pets.forEach(function (p) { finish(w, p, tip); });
    retireDeadSweep(w, tip, true); /* finish() refreshed every pet; drop anyone now past 14 game days. No-op below the gate. */
    var rp = returnProgress(w.community.burned), cm = w.community;
    if (rp.done && cm.returnBlock == null) cm.returnBlock = w.cutoff ? w.cutoff.lastLiveBlock : tip; // already past it in the imported live total
    cm.returned = rp.done; cm.returnCount = rp.count; cm.goal = COMMUNITY_GOAL; cm.goalPct = rp.pct;
    cm.wizardFed = rp.done ? cm.burned - COMMUNITY_GOAL : 0; cm.current = rp.done ? 'wizard' : 'nakamoto';
    cm.wizardStage = rp.done ? wizardStage(cm.wizardFed, tip) : 0; cm.wizardStageName = STAGE_NAMES[cm.wizardStage];
    cm.petName = rp.done ? COMMUNITY_WIZARD_NAME : 'Nakamoto'; cm.petRole = COMMUNITY_PET; /* display only (2026-10-16): the wizard community pet is named 'Bitcoin Wizard'; internal id stays 'wizard' */ cm.petStage = rp.done ? cm.wizardStage : 5; cm.petStageName = STAGE_NAMES[cm.petStage];
    if (kekOn(tip) && w.wizardMythic) { var KK = w.kek || { fed: 0, feeds: 0, by: {} }; /* Lord Kek = community pet #3 (gated) */
      cm.kekFed = KK.fed; cm.kekStage = stageFor(KK.fed, COMMUNITY_THRESHOLDS); cm.current = 'kek'; if (!w.kekMythic) cm.nextPet = 'kek';
      cm.petName = 'Lord Kek'; cm.petStage = cm.kekStage; cm.petStageName = STAGE_NAMES[cm.petStage]; }
    if (ftOn(tip) && w.kekMythic) { var FT = w.funtrump || { fed: 0, feeds: 0, by: {} }; /* FUNTRUMP = community pet #4 (live from 972,880) */
      cm.funtrumpFed = FT.fed; cm.funtrumpStage = stageFor(FT.fed, COMMUNITY_THRESHOLDS); cm.current = 'funtrump'; cm.nextPet = w.funtrumpMythic ? null : 'funtrump';
      cm.petName = 'FUNTRUMP'; cm.petStage = cm.funtrumpStage; cm.petStageName = STAGE_NAMES[cm.petStage]; }
    if (hpOn(tip) && handoffPrev(w, 'homer')) { var HPc = w.homer || { fed: 0, feeds: 0, by: {} }; /* HOMER PEPE = community pet #5 (PREVIEW, inert: ACTIVATE_HOMER_BLOCK null) */
      cm.homerFed = HPc.fed; cm.homerStage = stageFor(HPc.fed, COMMUNITY_THRESHOLDS); cm.current = 'homer'; cm.nextPet = w.homerMythic ? null : 'homer';
      cm.petName = 'Homer Pepe'; cm.petStage = cm.homerStage; cm.petStageName = STAGE_NAMES[cm.petStage]; }
    if (wrOn(tip) && handoffPrev(w, 'rabbit')) { var WRc = w.rabbit || { fed: 0, feeds: 0, by: {} }; /* THE WHITE RABBIT = community pet #6 (PREVIEW, inert: ACTIVATE_RABBIT_BLOCK null) */
      cm.rabbitFed = WRc.fed; cm.rabbitStage = stageFor(WRc.fed, COMMUNITY_THRESHOLDS); cm.current = 'rabbit'; cm.nextPet = w.rabbitMythic ? null : 'rabbit';
      cm.petName = 'White Rabbit'; cm.petStage = cm.rabbitStage; cm.petStageName = STAGE_NAMES[cm.petStage]; }
    if (gpOn(tip) && handoffPrev(w, 'groyper')) { var GPc = w.groyper || { fed: 0, feeds: 0, by: {} }; /* GROYPER = community pet #7 (PREVIEW, inert: ACTIVATE_GROYPER_BLOCK null) */
      cm.groyperFed = GPc.fed; cm.groyperStage = stageFor(GPc.fed, COMMUNITY_THRESHOLDS); cm.current = 'groyper'; cm.nextPet = w.groyperMythic ? null : 'groyper';
      cm.petName = 'Groyper'; cm.petStage = cm.groyperStage; cm.petStageName = STAGE_NAMES[cm.petStage]; }
    w.community.leaderboard = Object.keys(w.community.feeders).map(function (a) { return { address: a, amount: w.community.feeders[a] }; }).sort(function (a, b) { return b.amount - a.amount || (a.address < b.address ? -1 : 1); });
    w.fights.forEach(function (f) { if (f.status === 'open' && span(tip, f.block) > FIGHT_WINDOW) f.status = 'expired'; });
    w.itemList = Object.keys(w.items).map(function (k) { return w.items[k]; }).filter(function (g) { return g.bag == null; }); /* any-slot rolls: pet-bound bag pieces stay out of the stash */
    if (w._cg && !w._cg.rec) delete w._cg; /* the record is only needed while replaying */
    return w;
  }
  /** fireCredit: a valid discounted-action burn in a live sale that paid at least the full (era) price -> one saved wheel spin (ledger only). */
  function fireCredit(w, r, t, amt, res) { var b = r.block_index; var rugF = (t.action === 'ad' || t.action === 'rug') && rugOn(b); /* Rug Me burns earn credit only from ACTIVATE_RUGME_BLOCK (below it they are rejected anyway) */
    if (!res || res.kind === 'rejected' || !(FIRE_ACTIONS[t.action] || rugF) || !saleAt(w, b) || (t.action === 'zap' && !electricOn(b))) return;
    var full = rugF ? fullAt(w, t.action === 'ad' ? RUG_AD_COST * ((t.ids && t.ids.length) || 1) : rugCost(b), b) : t.action === 'hatch' ? fullAt(w, COSTS.hatch, b) : t.action === 'pack' || t.action === 'zap' ? fullAt(w, t.cost, b) : t.action === 'spin' ? fullAt(w, COSTS.roll, b) : t.action === 'breed' ? fullAt(w, breedCost(b), b) : COSTS[t.action] != null ? fullAt(w, COSTS[t.action], b) : w._fireFull;
    w._fireFull = null; if (full == null || amt + 5e-9 < full) return;
    w.fireSpins = w.fireSpins || {}; w.fireSpinLog = w.fireSpinLog || []; w.fireSpins[r.source] = (w.fireSpins[r.source] || 0) + 1;
    w.fireSpinLog.push({ block: b, tx: r.tx_hash, owner: r.source, action: t.action, paid: amt, full: full, sale: saleAt(w, b).arm }); }
  function liveAt(w, p, b) { // refresh age/death/neglect at block b
    var last = p.lastFed != null ? p.lastFed : p.hatchBlock, th = petThresholds(w, p, b); if (p.clockFrom != null) last = Math.max(last, p.clockFrom); // live pets: live death-clock anchor
    /* MYTHIC KEEP: remember any Mythic moment on a side table (always; not a pet field → SAME while gate OFF). */
    if (!p.community && !p.released && (p.care >= th[5] || !!p.ascended)) (w.everMythic || (w.everMythic = {}))[p.id] = (w.everMythic && w.everMythic[p.id] != null) ? w.everMythic[p.id] : b;
    /* MYTHIC KEEP: once Mythic, always Mythic (ascended) for any later owner; revival path for sold discount-Mythics. */
    if (mythicKeepOn(b) && !p.community && !p.released && !p.mgDead && !(p.zombie && !p.zombie.end) && w.everMythic && w.everMythic[p.id] != null) p.ascended = true;
    p.mythicCare = p.care >= th[5] || !!p.ascended;
    p.deathBlock = p.mythicCare ? null : (day(last) + NEGLECT_DAYS + 1) * BLOCKS_PER_DAY;
    p.dead = !p.released && p.deathBlock != null && clock(b) >= p.deathBlock;
    p.neglected = !p.mythicCare && day(b) - day(last) >= NEGLECTED_AFTER_DAYS;
    p.stage = p.ascended ? 5 : stageFor(p.care, th); p.stageName = STAGE_NAMES[p.stage]; if (p.stage === 5) noteMythicOwner(w, p, b);
    p.ageDays = day(b) - day(p.hatchBlock); p.fedDays = Object.keys(p.feedDays).length;
    p.capacity = capacity(p.ageDays, p.fedDays);
    if (mythicSlotsOn(b)) { if (p.mythicCare || p.stage === 5) p.capacity = V2_SLOTS.length; /* MYTHIC SLOTS: Mythic pets have all 6 slots */
      p.maxCap = Math.max(p.maxCap || 0, p.capacity); p.capacity = p.maxCap; } /* slots never close once open (max reached, counted from the gate) */
    if (allSlotsOn(b)) { p.capacity = p.maxCap = V2_SLOTS.length; p.allSlots = true; } /* ALL SLOTS UNLOCKED: every pet has all 6 slots, no gating */
    p.openSlots = V2_SLOTS.slice(0, p.capacity);
    if (p.liveSlots) { p.liveSlots.forEach(function (sl) { if (p.openSlots.indexOf(sl) < 0) p.openSlots.push(sl); }); p.openSlots.sort(function (a, b) { return V2_SLOTS.indexOf(a) - V2_SLOTS.indexOf(b); }); p.capacity = p.openSlots.length; } // slots = max(live, v2)
    if (w.bags && w.bags[p.id]) unbag(w, p); /* any-slot rolls: a bagged piece frees up once its slot opens */
    if (p.mgDead || p.mythicGod) mgLive(p); /* MYTHIC GOD: an eaten Mythic is dead (its zombie is handled next); a Mythic God never dies */
    if (p.zombie) cemLive(p, b); /* CEMETERY LOOP: a zombie lives on its hunger clock (only ever set after the gate) */
    if (w._retireDirty) w._retireDirty.push(p.id); /* dead-pet retire: this pet changed, so the next sweep rechecks it */
    earnMark(w, p);
  }
  function finish(w, p, tip) {
    w._noNote = true; try { liveAt(w, p, tip); } finally { w._noNote = false; } /* only gated (mythicRaisedOnlyOn) inside noteMythicOwner */
    if (p.dead) { var keep = !!p.graveGear && graveOn(p.graveGear); /* grave gear: a flagged pet keeps what it wore at death (on + grave = its id); default: back to the bag */
      wornOf(w, p.id).forEach(function (g) { if (keep) g.grave = p.id; else g.on = null; }); } /* gear index (smooth-perf): same items taken off, no full scan per dead pet */
    p.fedToday = !!p.feedDays[day(tip)]; p.nextMeal = mythicFullOn(tip + 1) && mythicNoMeal(p) ? 0 : mealFor(p.care, p.species, tip, petThresholds(w, p, tip)); /* MYTHIC NEVER EATS: no meal on the new owner's ladder */ var nmc = mealCost(w, p, p.nextMeal, tip + 1); if (nmc !== p.nextMeal) { p.nextCare = p.nextMeal; p.nextMeal = nmc; } /* nextMeal = XCPETS to burn (halving), nextCare = care it adds */ p.hungry = !p.dead && !p.released && !p.fedToday && p.nextMeal > 0;
    p.blackEye = p.blackEyeUntil != null && span(tip, p.blackEyeUntil - BLACK_EYE_BLOCKS) < BLACK_EYE_BLOCKS; p.crowned = p.crownUntil != null && span(tip, p.crownUntil - WEEK) < WEEK;
  }
  // ---------------------------------------------------------------- live reader + cutoff import (2026-10-14)
  var LIVE_ENGINE = null; function setLiveEngine(e) { LIVE_ENGINE = e || null; }
  /** readBurns(rows): the live burn reader's rules. Only status 'valid' rows (when a status is given); amount = quantity / UNIT (raw API rows) or
   *  the given amount (test rows); duplicates dropped; order = block_index, then tx_index (chain order; rows without tx_index keep their order). r.raw = the API row for the live engine. */
  function readBurns(rows) { var seen = {}, out = [];
    (rows || []).forEach(function (r, i) { if (!r || seen[r.tx_hash]) return; seen[r.tx_hash] = 1; if (r.status != null && String(r.status).toLowerCase() !== 'valid') return;
      var amt = r.quantity != null ? Number(r.quantity) / LIVE_UNIT : Number(r.amount), tag = r.tag;
      if (r.quantity != null && typeof tag === 'string' && /^([0-9a-f]{2})+$/i.test(tag)) { try { tag = decodeURIComponent(tag.replace(/(..)/g, '%$1')); } catch (e) { } }
      var raw = r.quantity != null ? r : Object.assign({ quantity: Math.round(Number(r.amount) * LIVE_UNIT), status: 'valid', tx_index: i }, r);
      out.push(Object.assign({}, r, { amount: amt, tag: tag, _i: i, raw: raw })); });
    return out.sort(function (a, b) { return a.block_index - b.block_index || (a.tx_index != null && b.tx_index != null ? a.tx_index - b.tx_index : a._i - b._i); }); }
  /** importLive(w, st, cut): the live engine's state at the cutoff becomes the v2 world: same ids, owners, art/species, names, care, stage, feed days,
   *  death clock, ascension, worn + inventory gear (ids mapped through resolveItem; live gid tx_index kept as 'L<tx_index>'), slots = max(live, v2). */
  function importLive(w, st, cut) {
    var all = (st.pets || []).concat(st.releasedPets || []), maxId = 0;
    all.sort(function (a, b) { return a.id - b.id; }).forEach(function (q) { var art = q.art || {}; maxId = Math.max(maxId, q.id);
      var p = { id: q.id, owner: q.owner, art: art, species: art.species, tier: art.tierIndex, stats: Object.assign({}, art.baseStats), name: q.name || art.defaultName, care: q.care, hatchBlock: q.hatchBlock, hatchTx: q.hatchTx,
        lastFed: q.lastFedBlock != null ? q.lastFedBlock : null, feedDays: {}, fightDays: {}, breeds: 0, lastBreed: null, parents: null, children: [], wins: 0, losses: 0, trophies: [],
        fromLive: true, clockFrom: LIVE_DEATH_FROM_BLOCK, ascended: !!q.ascended, released: !!q.released, liveStage: q.stage, liveTokens: q.tokens || 0, liveKeys: q.keys || 0,
        liveSlots: (q.openSlots || []).map(function (sl) { return CORE_SLOT[sl]; }).filter(function (sl, i, a) { return sl && a.indexOf(sl) === i; }) };
      Object.keys(q.feedDays || {}).forEach(function (d) { p.feedDays[d] = 1; });
      w.pets.push(p); w.byId[p.id] = p; lookDirty(w, p); liveAt(w, p, cut - 1); });
    w.nextPet = maxId + 1;
    (st.items || []).forEach(function (g) { var it = itemOf(g.item); if (!it) return; var gid = 'L' + g.gid, on = g.on != null && w.byId[g.on] && !w.byId[g.on].dead ? g.on : null;
      trk(w, w.items[gid] = { gid: gid, item: it.id, label: it.label, slot: it.slot, tier: it.tier, legendary: isLegendary(it), owner: g.owner, on: on, src: 'live', liveGid: g.gid, liveSlot: g.slot, liveItem: g.item, rolledOn: g.rolledOn }); });
    var c = st.community || {}; w.community.burned = c.burned || 0; Object.keys(c.feeders || {}).forEach(function (a) { w.community.feeders[a] = c.feeders[a]; w.community.feeds += c.feeders[a]; });
    w.cutoff = { block: cut /* first v2 block */, lastLiveBlock: cut - 1, pets: all.length, items: (st.items || []).length, burns: c.burns || null };
  }
  /** migrateLoadout(w, owner, lo): a live per-device loadout { petId: { slot: { gid } } } -> v2 equip ops (old slot + item ids mapped; live gid -> 'L' + gid). */
  function migrateLoadout(w, owner, lo, block) { var ops = [];
    Object.keys(lo || {}).forEach(function (pid) { Object.keys(lo[pid] || {}).forEach(function (sl) { var o = lo[pid][sl] || {}, v2sl = CORE_SLOT[sl] || sl;
      ops.push({ kind: 'equip', owner: owner, petId: Number(pid), slot: v2sl, gid: o.gid == null ? null : 'L' + o.gid, block_index: block != null ? block : (w.cutoff ? w.cutoff.block : V2_FROM_BLOCK) }); }); });
    return ops; }
  /* Gear cap repair (2026-10-16, Jake approved). Root cause: the live loadout import mapped the live game's separate band and crown slots both onto v2
   * 'head' (and a later roll could add to it), so a few pets wear two items in one slot: worn count > capacity (e.g. #2393 5/4). From
   * ACTIVATE_GEAR_CAP_BLOCK: once, the first time replay reaches the block (before its burns), every pet keeps at most one worn item per open slot and
   * nothing in a locked slot; the excess goes back to the owner's inventory (unequipped, never deleted), the most recently created item first
   * (item creation order). Logged ('gearfix') on the pet's history and in p.gearFix. Also from the block, wearing an item clears EVERY item in that slot. */
  var ACTIVATE_GEAR_CAP_BLOCK = 971720;  // Bitcoin tip 971,714 at 2026-10-16 08:20 CT + 6 (Jake approved)
  function gearCapOn(b) { return b != null && b >= ACTIVATE_GEAR_CAP_BLOCK; }
  function repairGear(w, b) { if (w.gearRepaired || !gearCapOn(b)) return; w.gearRepaired = b; var ks = Object.keys(w.items);
    w.pets.forEach(function (p) { if (p.community) return; if (p.hatchBlock != null) liveAt(w, p, b); var mine = wornOf(w, p.id), keep = {}, off = [];
      mine.forEach(function (g) { if (!slotOpen(p, g.slot) || keep[g.slot]) off.push(g); else keep[g.slot] = g; }); /* oldest stays, newer duplicates come off */
      if (!off.length) return; off.forEach(function (g) { g.on = null; });
      p.gearFix = { block: b, items: off.map(function (g) { return g.label || g.item; }) };
      w.log.push({ block: b, tx: null, kind: 'gearfix', petId: p.id, msg: '#' + p.id + ': gear over capacity repaired, back to the stash: ' + p.gearFix.items.join(', ') }); }); }
  function wornOf(w, pid) { if (!w.__ix) return Object.keys(w.items || {}).map(function (k) { return w.items[k]; }).filter(function (g) { return g.on === pid; });
    var a = w.__ix.on.get(pid); return a ? a.slice() : []; }
  function wornIn(w, pid, slot) { return wornOf(w, pid).filter(function (g) { return g.slot === slot; })[0] || null; }
  function newItem(w, it, owner, src) { var gid = 'g' + (w.nextItem++); w.items[gid] = { gid: gid, item: it.id, label: it.label, slot: it.slot, tier: it.tier, legendary: isLegendary(it), owner: owner, on: null, src: src }; trk(w, w.items[gid]); return w.items[gid]; }
  function wear(w, p, g) { if (!slotOpen(p, g.slot)) return false; if (!eligible(g.item, p.species, bodyOf(p), p.tier, p)) return false; var cur = wornIn(w, p.id, g.slot); if (cur) cur.on = null; if (gearCapOn(w._b)) wornOf(w, p.id).forEach(function (x) { if (x.slot === g.slot) x.on = null; }); g.on = p.id; return true; }
  function giveRandomPiece(w, loser, winnerPet, seedHex, why) {
    if (loser && loser.mythicGod && mgWard(w, loser, why)) return null; /* MYTHIC GOD: Moon Ward (first battle loss each day keeps its gear) */
    var take = chainGear(w, 'take', loser.id + ':' + seedHex, function () { return wornOf(w, loser.id); }).filter(function (g) { return !g.legendary && (!fightGearOn(w._b || 0) || g.owner === loser.owner); }); /* from ACTIVATE_FIGHT_GEAR_BLOCK: on-chain gear only */ // legendary species pieces are never takeable
    if (!take.length) return null;
    var g = take[parseInt(seedHex.slice(0, 8), 16) % take.length]; g.on = null; g.owner = winnerPet.owner; g.from = loser.id; g.wonBy = winnerPet.id; g.why = why;
    liveAt(w, winnerPet, w._b || 0); if (!wornIn(w, winnerPet.id, g.slot)) wear(w, winnerPet, g);
    return g;
  }
  function fightable(p, b) { if (!p) return 'no such pet'; var qz = questBusyWhy(p, b); if (qz) return qz; if (p.released) return 'released'; if (p.dead) return 'dead'; if (p.stage < 2) return 'Egg/Hatchling pets cannot fight'; if (p.neglected) return 'neglected pets cannot fight'; if (p.feral && isZ(p)) return 'feral zombie (it can only be hunted)'; return null; }
  function breedable(p, b) { if (!p) return 'no such pet'; var qz = questBusyWhy(p, b); if (qz) return qz; if (p.released) return 'released'; if (p.dead) return 'dead'; if (hdHidden(p, p.owner, b)) return 'discarded'; if (p.species === 'nakamoto' && (!nakaNormal(b) || p.community)) return 'Nakamoto cannot breed'; if (p.species === 'wizard' && !WIZ_CAN_BREED && !wizBreedOn(b)) return 'Bitcoin Wizard cannot breed (yet)'; if (p.species === 'kek' && !(KEK_CAN_BREED && kekOn(b))) return 'Lord Kek cannot breed (yet)'; if (p.species === 'homer' && !hpBreedOn(b)) return 'Homer Pepe can breed once he reaches Cold Storage'; if (p.species === 'rabbit' && !wrBreedOn(b)) return 'The White Rabbit can breed once he reaches Cold Storage'; if (p.species === 'groyper' && !gpBreedOn(b)) return 'Groyper can breed once he reaches Cold Storage'; if (p.species === 'djpepe' && !djBreedOn(b)) return 'DJ Pepe breeding awaits his community Cold Storage'; if (p.species === 'funtrump' && !(FUNTRUMP_CAN_BREED && ftBreedOn(b))) return 'FUNTRUMP can breed once he reaches Cold Storage';
    if (p.community) return 'community pet cannot breed'; if ((p.burnLord || p.supreme || p.contest) && !grantBreedOn(b)) return 'edition egg pets cannot breed'; if (isContestSp(p.species) && !contestOn(b)) return 'contest pets breed from the contest gate'; if (p.stage < 3) return 'needs Adult+'; if (p.neglected) return 'neglected'; if (breedCapOn(b) && p.breeds >= BREED_MAX) return 'max ' + BREED_MAX + ' breedings';
    if (breedV2On(b) && (p.breedsV2 || 0) >= BREED_CAP_V2) return 'breeding cap reached (' + BREED_CAP_V2 + '/' + BREED_CAP_V2 + ' lifetime breeds used)';
    var bc = mgBreedCool(p); if (p.lastBreed != null && span(b, p.lastBreed) < bc) return 'breeding cooldown (' + (bc - span(b, p.lastBreed)) + ' blocks left)'; return null; }

  /* breed-accept-guard (2026-10-20, display/send guard only; NOT used by replay): would a pet:breed:A:B burn sent now be rejected?
   * Same checks and order as handle() 'breed' (pets must be breedable at the next block). Returns null or a player-facing reason. */
  function breedWhy(id, why) { return why ? '#' + id + (/^breeding cooldown/.test(why) ? ' is on ' + why : ': ' + why) : null; }
  function breedBlock(w, tag, tip) { var t = parseTag(tag); if (!t || t.action !== 'breed' || !w || !w.byId) return null; var b = (tip || w.tip || 0) + 1;
    if (t.a === t.b) return 'two different pets'; return breedWhy(t.a, breedable(w.byId[t.a], b)) || breedWhy(t.b, breedable(w.byId[t.b], b)); }
  /** sendBlock(w, plan, tip, o) -> null | reason (wasted-burn audit 2026-10-20; send/display guard only, NOT used by replay).
   * Mirrors handle() for breed / breed accept / fight / fight accept / roll / free roll / overflow roll, judged at the next block (tip + 1).
   * plan = { tag, amount?, accept? (true when the button promises an accept) }; o = { me, pending: [tags of my unconfirmed burns] }. */
  var SEND_MARGIN = 3; /* blocks: an accept sent with fewer blocks left than this may confirm after the window */
  /** feedSendWhy(w, t, me, b, amt, pend) -> null | reason (wasted-burns audit Nov 25 2026; send guard only, NOT used by replay).
   * Every feed burn (pet:feed, pet:fm, pet:fr and the feed part of pet:dc) is judged pet by pet with the same checks and order as handle()
   * at the block it would land in. Any pet the rules would skip blocks the burn: a skipped pet's meal stays burned. Real losses this stops
   * (full replay to 977,522): feeds of pets already fed this chain day (the same feed sent twice, or a chores feed still waiting), feed runs
   * that named Mythics, discarded pets (Jake's own wallet, 12 burns), lists of pets that were already fully fed (92,460 XCPETS in one go). */
  function pendFeedIds(w, me, q, b) { if (!q) return []; if (q.action === 'feed') return [q.petId]; if (q.action === 'feedm') return q.ids || [];
    if ((q.action === 'feedr' || q.action === 'chores') && q.runs && feedRunsOn(b)) return feedRunsIds(w, me, { action: 'feedr', a: q.a, runs: q.runs }, b); return []; }
  /** feedPetNo(w, id, me, b, one, fr, pf) -> { z, m, no }: why the rules would NOT feed pet id at block b (no = null: it eats meal m).
   * The one copy of handle()'s per-pet feed checks for the send guards: feedSendWhy (money) and runTargets (which pets a feed run feeds). */
  function feedPetNo(w, id, me, b, one, fr, pf) { var late = false, z = w.byId[id]; if (z && z.feedDays) liveAt(w, z, b); var m = z ? mealFor(z.care, z.species, b, petThresholds(w, z, b)) : 0;
    var fed = z && (z.feedDays ? !!z.feedDays[day(b)] : !!z.fedToday);
    var no = !z ? 'no such pet' : z.released ? 'released' : z.owner !== me ? 'not yours' : z.dead ? 'dead (Pet Cemetery)' : hdHidden(z, me, b) ? 'discarded' : isZ(z) ? 'a zombie (it eats pets, not burns)'
      : (late = starvesBy(z, b + FEED_LAND_BLOCKS)) ? 'starves before this burn can surely confirm (its last feed day ends within ' + FEED_LAND_BLOCKS + ' blocks)'
      : mythicNoMeal(z) ? 'Mythic (does not eat)' : fr && questOn(b) && questAway(z, b) ? 'away on a quest' : fed ? 'already fed this chain day'
      : pf && pf[id] ? 'a feed for it is still waiting to confirm' : pf && pf.hd && pf.hd[id] ? 'being discarded (your discard burn is still waiting to confirm)' : m === 0 ? 'fully fed' : null;
    return { z: z, m: m, no: no, late: late }; }
  /* pendFeedSet: pets with a feed still waiting to confirm, and (pf.hd) pets one of this wallet's unconfirmed pet:hd burns names. Nov 26 2026:
   * the page guard (V2Habits.feedWhy) already left out pets being discarded, but the check before signing did not, so any other feed path
   * could pay for a meal the rules refuse once the discard lands first (G Money, 5,267 XCPETS). */
  function pendFeedSet(w, me, pend, b) { var pf = { hd: {} }; (pend || []).forEach(function (q) { if (q && q.action === 'hd') { hdIdsOf(w, me, q, b).forEach(function (id) { pf.hd[id] = 1; }); return; } pendFeedIds(w, me, q, b).forEach(function (id) { pf[id] = 1; }); }); return pf; }
  /** starveSendWhy (Nov 28 2026, check before signing only): a paid burn that names a living pet (gear roll, breed, fight, quest, raid, dip...)
   * is refused by the rules if the pet is dead when it lands. A pet whose last feed day ends within FEED_LAND_BLOCKS starves before the burn can
   * surely confirm, so the burn would be lost: say so before anything is signed. A feed for the pet still waiting to confirm keeps it alive. */
  var STARVE_ACTIONS = { roll: 1, froll: 1, oroll: 1, breed: 1, fight: 1, accept: 1, raid: 1, quest: 1, aura: 1, dip: 1, dustroll: 1, look: 1, give: 1, tt: 1, join: 1, rug: 1, ad: 1 };
  function starveSendWhy(w, t, me, b, pend) { if (!STARVE_ACTIONS[t.action]) return null; var pf = null, ids = [t.petId, t.a, t.b, t.mine].concat(t.ids || []);
    for (var i = 0; i < ids.length; i++) { var p = typeof ids[i] === 'number' ? w.byId[ids[i]] : null; if (!p || p.dead || !starvesBy(p, b + FEED_LAND_BLOCKS)) continue;
      if (!pf) pf = pendFeedSet(w, me || p.owner, pend, b); if (pf[p.id]) continue;
      return '#' + p.id + ' starves within ' + FEED_LAND_BLOCKS + ' blocks (its last feed day is ending), before this burn can surely confirm: the burn would be lost'; }
    return null; }
  function feedSendWhy(w, t, me, b, amt, pend) { if (!me || !w || !w.byId) return null; var one = t.action === 'feed', fr = t.action === 'feedr' || t.action === 'chores', ids;
    if (one) ids = [t.petId]; else if (t.action === 'feedm') { if (b < ACTIVATE_FEEDM_BLOCK) return null; ids = t.ids || []; }
    else { if (!feedRunsOn(b) || !t.runs) return null; ids = feedRunsIds(w, me, { action: 'feedr', a: t.a, runs: t.runs }, b); if (!ids.length) return 'no pets at those places in your pet list any more (press Feed again for a fresh list)'; }
    var pf = pendFeedSet(w, me, pend, b);
    var left = amt != null ? Number(amt) : Infinity, bad = [], eat = 0, eaters = [];
    ids.forEach(function (id) { var e = feedPetNo(w, id, me, b, one, fr, pf), z = e.z, m = e.m, c = z && m ? mealCost(w, z, m, b) : 0, no = e.no;
      if (fr && no && !e.late) return; /* a starving pet is not a free place: if the burn lands in time it eats (taking a later pet's meal), if not its meal is lost. A run's place that does not eat (already fed, away, Mythic, a feed still waiting...) costs nothing: the planner bridges gaps with them (during a sale a full-price meal earns a spin, so extra money is not waste then) */
      if (!no && one && amt != null && (eraAt(w, b) || saleAt(w, b) ? Number(amt) + 5e-9 < c : Number(amt) < c)) no = 'the burn is below its meal ' + c;
      else if (!no && !one && left + 1e-9 < c) no = 'the burn is too small for its meal ' + c;
      if (no) bad.push('#' + id + ' ' + no); else { left -= c; eat++; eaters.push(z); } });
    var fmp = firstMythicPets(w, me, eaters, b); if (!bad.length && fmp.length && eaters.length > 1) return 'this feed would waste XCPETS: #' + fmp[0].id + ' becomes your first Mythic inside it and turns your other big pets Mythic (their meals refused). Feed #' + fmp[0].id + ' alone first (press Feed again)';
    if (!bad.length && pf) { var pend1 = Object.keys(pf).filter(function (k) { return k !== 'hd' && pf[k]; }).map(function (k) { return w.byId[k]; }).filter(Boolean); var fmq = firstMythicPets(w, me, pend1, b);
      if (fmq.length) return 'wait: your feed for #' + fmq[0].id + ' (your first Mythic) is still confirming. It changes your other pets, so feed them after it lands'; }
    if (fr && !bad.length) { /* runs: the money is wasted only if no pet eats or the burn pays for more meals than the pets that eat */
      if (!eat) return 'this feed would waste XCPETS: none of the pets at those places eats now (press Feed again for a fresh list)';
      if (amt != null && !saleAt(w, b) && left > (t.action === 'chores' ? COSTS.wagmi : 0) + 1e-6) return 'this feed would waste XCPETS: the burn is ' + r8(left) + ' more than the meals of the pets that eat (press Feed again for a fresh list)'; }
    if (!bad.length) return null;
    return 'this feed would waste XCPETS: ' + bad.slice(0, 4).join(', ') + (bad.length > 4 ? ' and ' + (bad.length - 4) + ' more' : '') + ' (press Feed again for a fresh list)'; }
  /* PICKED PETS = NAMED PETS (Nov 25 2026, G Money's 68 discarded keepers). A runs burn (pet:hd/hu, pet:ut/rw) names places in a list the
   * page builds from ITS world; the rules read the full world. When the two lists differ (a pet the page never loaded, an old copy) the
   * burn lands on other pets. The plan carries the pets the page picked (petIds, or want = pickWant(petIds) where only text travels, as in
   * the server check); before signing, the checker (device worker or game server, both on the full world) reads the tag the way the rules
   * will and refuses when the pets differ. UI only: the replay never calls this.
   * EVERY RUNS BURN (Nov 25 2026, root cause of PRs 284/288/289/295: "the page's list and the game's list differ"). The check above covered
   * only discard and spin burns. Feed runs (pet:fr), Daily chores (pet:dc), the Pantry list (pet:pp/px) and the cemetery runs (pet:zr zombie
   * meals, pet:ar/sr altar and seance offerings, pet:rr) count places the same way, so a shifted list fed other pets (and let the picked ones
   * starve) or fed the wrong pets to a zombie. runTargets() is the one answer to "which pets will this burn act on", read exactly as handle()
   * reads it; pickedIds(plan) is the one answer to "which pets did the page pick" (petIds, or ids on a cemetery-run plan). */
  function pickWant(ids) { var a = (ids || []).map(Number).filter(function (x) { return x >= 0; }).sort(function (x, y) { return x - y; }), h = 5381, i, s;
    for (i = 0; i < a.length; i++) { s = String(a[i]) + ','; for (var j = 0; j < s.length; j++) h = ((h * 33) ^ s.charCodeAt(j)) >>> 0; } return a.length + '.' + h.toString(36); }
  function pickedIds(plan) { if (!plan || typeof plan !== 'object') return null; if (Array.isArray(plan.petIds)) return plan.petIds; var t = typeof plan.tag === 'string' ? parseTag(plan.tag) : null;
    return t && t.action === 'cemr' && Array.isArray(plan.ids) ? plan.ids : null; }
  /** runTargets(w, me, t, b, pend) -> the pet numbers a runs burn acts on if it lands at block b (null: not a runs burn). UI guard only. */
  function runTargets(w, me, t, b, pend) { if (!t) return null;
    if (t.action === 'hd' || t.action === 'hu') { var rs = t.action === 'hu'; return hdIdsOf(w, me, t, b).filter(function (id) { var p = w.byId[id]; return p && hdEligible(w, p, me, b) && (rs ? p.hd === me : p.hd !== me); }); }
    if ((t.action === 'usespint' || t.action === 'rewear') && t.runs) return targetIds(w, me, t, b);
    if ((t.action === 'feedr' || t.action === 'chores') && t.runs) { if (!feedRunsOn(b)) return null; var pf = pendFeedSet(w, me, pend, b);
      return feedRunsIds(w, me, { action: 'feedr', a: t.a, runs: t.runs }, b).filter(function (id) { return !feedPetNo(w, id, me, b, false, true, pf).no; }); } /* a free place (already fed, away...) is not fed */
    if (t.action === 'pantry' && t.runs) return !pantryOn(b) ? null : runIds(refList(w, me, frAnchor(b, t.a), b), t.runs);
    if (t.action === 'cemr' && t.runs) return !cemRunsOn(b) ? null : cemRunsIds(w, me, t, b);
    return null; }
  function pickSendWhy(w, t, plan, me, b, pend) { if (!me || !plan || typeof plan !== 'object') return null; var pk = pickedIds(plan), want = typeof plan.want === 'string' ? plan.want : pk ? pickWant(pk) : null; if (!want) return null;
    var got = runTargets(w, me, t, b, pend); if (!got) return null; if (pickWant(got) === want) return null;
    if (pk && (t.action === 'feedr' || t.action === 'chores')) { var gs = {}, pf = pendFeedSet(w, me, pend, b), miss = []; got.forEach(function (id) { gs[id] = 1; }); /* same places, but a picked pet will not eat: say why */
      var extra = got.some(function (id) { return pk.indexOf(id) < 0; }); pk.forEach(function (id) { if (!gs[id]) miss.push('#' + id + ' ' + (feedPetNo(w, id, me, b, false, true, pf).no || 'not at its place')); });
      if (!extra && miss.length) return 'this feed would waste XCPETS: ' + miss.slice(0, 4).join(', ') + (miss.length > 4 ? ' and ' + (miss.length - 4) + ' more' : '') + ' (press Feed again for a fresh list)'; }
    return 'this burn would land on different pets than the ones you picked (this page\'s list of your pets is out of step with the game). Nothing was sent. Reload the page and pick again.'; }
  /* sendBlock = every action's own check first (its reason is the one to show), then: does a pet it names starve before the burn can land? */
  function sendBlock(w, plan, tip, o) { var why = sendBlock0(w, plan, tip, o); if (why) return why; o = o || {}; var t = parseTag(typeof plan === 'string' ? plan : plan && plan.tag); if (!t || !w || !w.byId) return null;
    return starveSendWhy(w, t, o.me, (tip || w.tip || 0) + 1, (o.pending || []).map(function (g) { return parseTag(g); }).filter(Boolean)); }
  function sendBlock0(w, plan, tip, o) { o = o || {}; var tag = typeof plan === 'string' ? plan : plan && plan.tag, t = parseTag(tag); if (!t || !w || !w.byId) return null;
    var b = (tip || w.tip || 0) + 1, me = o.me, P = function (id) { return w.byId[id]; }, pend = (o.pending || []).map(function (g) { return parseTag(g); }).filter(Boolean), amt = plan && plan.amount;
    var rdWhy = retireDeadSendWhy(w, t, b); if (rdWhy) return rdWhy; /* UI only: block a burn at a pet that has left, before anything is signed */
    if (retiredAt(t, b)) return RETIRED_ACTIONS[t.action] + ' was retired at block ' + ACTIVATE_RETIRE_TAGS_BLOCK + ': this burn would only be community food';
    if (t.slot && (t.action === 'spin' || t.action === 'dustroll') && !dropsOn(b)) return 'picking the roll slot opens at a later block'; /* GEAR DROPS gate */
    if (t.action === 'invalid') return 'this tag is not a game action, so the burn would only be community food (' + String(tag).slice(0, 40) + ')'; /* GEAR STASH audit: a malformed pet: tag (e.g. a wear with no gear numbers) used to pass this check */
    if (t.runs && (t.action === 'feedr' || t.action === 'chores' || t.action === 'pantry' || t.action === 'cemr')) { var rpw = pickSendWhy(w, t, plan, me, b, pend); if (rpw) return rpw; } /* first: a shifted list is the real reason, whatever else it breaks. Every runs burn: picked pets = named pets (hd/hu, ut/rw below) */
    if (t.action === 'feed' || t.action === 'feedm' || t.action === 'feedr' || (t.action === 'chores' && t.runs)) { var fsw = feedSendWhy(w, t, me, b, amt, pend); if (fsw) return fsw; } /* wasted-burns audit: every feed, pet by pet */
    if (t.action === 'dip') { var dpp = P(t.petId); if (pend.some(function (q) { return q.action === 'dip' && q.petId === t.petId; })) return '#' + t.petId + ' already has a dip waiting to confirm'; return dipWhy(w, dpp, me || (dpp && dpp.owner), amt, b); } /* POOL DIP (UI only: the replay runs dipWhy itself) */
    if (FORGE_ACTIONS[t.action]) { if (!forgeOn(b)) return 'The Gear Forge opens at a later block'; if (amt != null && !(Number(amt) >= FORGE_COST)) return 'below the 1 dander forge cost';
      if (pend.some(function (q) { return FORGE_ACTIONS[q.action] || STASH_ACTIONS[q.action]; })) return 'a Gear Forge burn is already waiting to confirm: wait for it, then press again';
      if (me) { var fpv = forgePreview(w, me, t.action, t.action === 'gearup' ? t.ids : t.action === 'smash' ? t.top : t.action === 'dustroll' ? t.petId : null, b); if (!fpv.ok) return fpv.why; } return null; } /* GEAR FORGE: never sign a burn that would do nothing */
    if (STASH_ACTIONS[t.action]) { if (!stashOn(b)) return 'Taking gear off opens at a later block'; if (amt != null && !(Number(amt) >= FORGE_COST)) return 'below the 1 dander gear cost';
      if (pend.some(function (q) { return STASH_ACTIONS[q.action] || q.action === 'gearup'; })) return 'a gear burn is already waiting to confirm: wait for it, then press again';
      if (me) { var spv = stashPreview(w, me, t.action, t.action === 'gearoff' ? t.ids : { petId: t.petId, gids: t.gids }, b); if (!spv.ok) return spv.why; } return null; } /* GEAR STASH: never sign a burn that would do nothing */
    if (t.action === 'grind') { if (!grindOn(b)) return 'The Meat Grinder opens at a later block'; if (amt != null && below(w, Number(amt), GRIND_COST, b)) return 'below grind cost ' + costAt(w, GRIND_COST, b); if (pend.some(function (q) { return q.action === 'grind'; })) return 'a grind is already waiting to confirm'; if (t.maxT != null && !grind2On(b)) return 'the keep-rarity choice opens at block ' + ACTIVATE_GRIND2_BLOCK; return me ? grindPreview(w, me, b, t.n, t.maxT).why : null; }
    if (t.action === 'loot') { if (!lootOn(b)) return 'Daily Loot prizes open at block ' + (ACTIVATE_LOOT_BLOCK == null ? '(not set yet)' : ACTIVATE_LOOT_BLOCK); if (amt != null && !(Number(amt) >= LOOT_COST)) return 'below Daily Loot cost 1 dander';
      if (pend.some(function (q) { return q.action === 'loot'; })) return 'your chest claim is already waiting to confirm';
      if (me && w.loot && w.loot[me] && w.loot[me].day === day(b)) return 'You already opened today’s chest. A new one unlocks next game day.'; return null; } /* DAILY LOOT: never sign a second claim the same game day */
    if (t.action === 'welcome') { if (amt != null && !(Number(amt) >= WELCOME_COST)) return 'below the welcome gift cost 1 dander'; if (pend.some(function (q) { return q.action === 'welcome'; })) return 'your welcome gift claim is already waiting to confirm';
      var wwy = welcomeWhy(w, me, b); if (wwy && (me || !welcomeOpen(b))) return wwy; return null; } /* HOLDER WELCOME GIFT: never sign a claim the rules would reject */
    if (t.action === 'hd' || t.action === 'hu') { if (!hdOn(b)) return 'on-chain discard opens at block ' + ACTIVATE_ONCHAIN_DISCARD_BLOCK; if (amt != null && !(Number(amt) >= HD_COST)) return 'below discard cost 1 dander'; return pickSendWhy(w, t, plan, me, b); }
    if (t.action === 'feedr') { if (!feedRunsOn(b)) return 'one-burn feeding opens at block ' + ACTIVATE_FEED_RUNS_BLOCK; if (plan && plan.anchor != null && b - plan.anchor > 900) return 'this feed plan is too old, press Feed again'; }
    if (t.action === 'swap' || t.action === 'swapok' || t.action === 'swapno') { if (!giveOn(b)) return 'swaps open at a later block';
      if (t.action === 'swapok') return swapWhy(w, w.swaps && w.swaps[t.n - 1], me || '', b);
      if (t.action === 'swap') { var sa = P(t.mine), sb = P(t.theirs); return !sa || !sb ? 'no such pet' : me && sa.owner !== me ? 'offer a pet of yours' : sb.owner === sa.owner ? 'both pets are yours' : sa.dead || sb.dead ? 'dead (Pet Cemetery)' : sa.community || sb.community ? 'community pet' : giveLocks(w, sa, b); }
      return swapOpen(w, w.swaps && w.swaps[t.n - 1], b) ? null : 'offer is not open'; }
    if (t.action === 'gives') { if (!giveOn(b)) return 'gifting opens at a later block'; var gok = t.ids.filter(function (id) { return !giveWhy(w, { petId: id, to: t.to }, me || (w.byId[id] || {}).owner, b, amt); }); return gok.length ? null : 'no pet in this batch can be gifted'; }
    if (t.action === 'give') { if (!giveOn(b)) return 'gifting opens at a later block'; var gpd = pend.some(function (q) { return q.action === 'give' && q.petId === t.petId; }); return gpd ? 'a gift of this pet is already pending' : giveWhy(w, t, me || (w.byId[t.petId] || {}).owner, b, amt); }
    if (t.action === 'usespin' && spinTargetOn(b)) return 'saved spins now land only on pets you pick (pick pets first)';
    if (t.action === 'usespint' || t.action === 'rewear') { if (!spinTargetOn(b)) return 'picking pets for spins opens at a later block'; if (!me) return null; var tids = targetIds(w, me, t, b); if (!tids.length) return 'no pets at those places'; var tpw = pickSendWhy(w, t, plan, me, b); if (tpw) return tpw;
      if (t.action === 'rewear') { var rg = rewearGrant(w, me); return !rg ? 'no re-wear for this wallet' : !rg.n ? 'nothing left to re-wear' : null; }
      var slt = spinsLeft(w, me, b, o.pending); return slt < 1 ? 'no saved spins left' : !t.all && slt < t.n ? 'only ' + slt + ' saved spin' + (slt === 1 ? '' : 's') + ' left' : null; }
    if (t.action === 'usespin' && t.all) { if (!useAllOn(b)) return 'Use all spins opens at block ' + ACTIVATE_USE_ALL_SPINS_BLOCK; var sla = me ? spinsLeft(w, me, b, o.pending) : null; return sla != null && sla < 1 ? 'no saved spins left' : null; }
    if (t.action === 'usespin') { if (!spinsOn(b)) return 'saved spins open at block ' + ACTIVATE_SPINS_BLOCK; var sl = me ? spinsLeft(w, me, b, o.pending) : null; return sl != null && sl < t.n ? 'only ' + sl + ' saved spin' + (sl === 1 ? '' : 's') + ' left' : null; }
    if (/^(ad|rug|unad)$/.test(t.action)) { if (!rugOn(b)) return 'Rug Me is not open yet' + (ACTIVATE_RUGME_BLOCK != null ? ' (block ' + ACTIVATE_RUGME_BLOCK + ')' : ''); var dup = pend.some(function (q) { return q.action === t.action && String(q.ids || q.petId) === String(t.ids || t.petId) && q.adId === t.adId; }); if (dup) return 'that Rug Me burn is still waiting to confirm'; return me ? rugCheck(w, t, me, b, amt, P) : null; }
    if (t.action === 'breed') { var X = P(t.a), Y = P(t.b); if (amt != null && below(w, amt, breedCost(b), b)) return 'below breed cost ' + costAt(w, breedCost(b), b); if (!X) return 'no such pet #' + t.a; if (me && X.owner !== me) return 'first pet must be yours'; if (t.a === t.b) return 'two different pets';
      var why = breedWhy(t.a, breedable(X, b)) || breedWhy(t.b, breedable(Y, b)); if (why) return why; if (breedV2On(b) && kinWhy(X, Y)) return '#' + t.a + ' x #' + t.b + ': ' + kinWhy(X, Y) + ' (no inbreeding)'; if (resPairWhy(X, Y, b)) return '#' + t.a + ' x #' + t.b + ': ' + resPairWhy(X, Y, b);
      var locks = function (q) { var A = P(q.a), B = P(q.b); return A && B && (A.owner === B.owner || w.breedReqs.some(function (r) { return r.a === q.b && r.b === q.a && !r.used && span(b, r.block) <= BREED_WINDOW; })); };
      var pb = pend.filter(function (q) { return q.action === 'breed' && locks(q) && [q.a, q.b].some(function (id) { return id === t.a || id === t.b; }); })[0];
      if (pb) return 'a breed burn with #' + ([pb.a, pb.b].indexOf(t.a) >= 0 ? t.a : t.b) + ' is still waiting to confirm';
      if (Y.owner !== X.owner) { var mir = w.breedReqs.filter(function (q) { return q.a === t.b && q.b === t.a && !q.used; }), live = mir.filter(function (q) { return span(b, q.block) <= BREED_WINDOW; })[0];
        if (live) { var left = BREED_WINDOW - span(b, live.block); if (left < SEND_MARGIN) return 'the request window closes at block ' + (live.block + BREED_WINDOW) + ': an accept sent now may confirm too late and only become a new request'; return null; }
        if (plan && plan.accept) return mir.length ? 'that request expired at block ' + (mir[mir.length - 1].block + BREED_WINDOW) + ' (this burn would only send a new request)' : 'no open request to accept';
        var dup = w.breedReqs.filter(function (q) { return q.a === t.a && q.b === t.b && !q.used && span(b, q.block) <= BREED_WINDOW; })[0]; if (dup) return 'you already asked #' + t.b + ' (until block ' + (dup.block + BREED_WINDOW) + ')';
        if (pend.some(function (q) { return q.action === 'breed' && q.a === t.a && q.b === t.b; })) return 'you already asked #' + t.b + ' (waiting to confirm)'; }
      return null; }
    if (t.action === 'sd' || t.action === 'tt' || t.action === 'join' || (t.action === 'accept' && w.fights && w.fights[t.fightId - 1] && w.fights[t.fightId - 1].mode)) return modeSendBlock(w, t, b, me, amt, pend);
    if (t.action === 'accept') { var F = w.fights && w.fights[t.fightId - 1]; if (!F) return 'no such fight'; if (amt != null && below(w, amt, COSTS.accept, b)) return 'below accept cost ' + costAt(w, COSTS.accept, b); if (F.status !== 'open') return 'fight is ' + F.status;
      if (span(b, F.block) > FIGHT_WINDOW) return 'challenge expired at block ' + (F.block + FIGHT_WINDOW); if (me && P(F.b) && P(F.b).owner !== me) return 'only the challenged pet\'s owner can accept';
      var fe = fightable(P(F.a), b), fe2 = fightable(P(F.b), b); if (fe) return 'challenger #' + F.a + ': ' + fe; if (fe2) return '#' + F.b + ': ' + fe2;
      if (FIGHT_WINDOW - span(b, F.block) < SEND_MARGIN - 1) return 'the challenge closes at block ' + (F.block + FIGHT_WINDOW) + ': an accept sent now may confirm too late';
      if (pend.some(function (q) { return q.action === 'accept' && q.fightId === t.fightId; })) return 'your accept is still waiting to confirm';
      return battleBlock(w, tag, tip); }
    if (t.action === 'cemr') { if (!cemRunsOn(b)) return 'cemetery runs open at block ' + (ACTIVATE_CEM_RUNS_BLOCK == null ? '(not set yet)' : ACTIVATE_CEM_RUNS_BLOCK); var crK = t.kind; t = cemRunsResolve(w, me, t, b); if (!t.ids.length) return 'no pets at those places'; if (amt != null && below(w, amt, cemRunsBase(crK, t.ids.length, b), b)) return 'below cost ' + cemRunsCost(w, crK, t.ids.length, b) + ' for ' + t.ids.length + ' pet' + (t.ids.length === 1 ? '' : 's') + ' (cemetery runs are priced per pet)'; }
    if (t.action === 'unleash') return mgSendWhy(w, t, me, b, pend); /* MYTHIC GOD send guard (UI only) */
    if (t.action === 'throne') return (amt != null && below(w, Number(amt), MG_COSTS.throne, b) ? 'below seat battle cost ' + costAt(w, MG_COSTS.throne, b) : null) || mgThroneSendWhy(w, t, me, b, pend); /* SEAT BATTLES send guard (UI only) */
    if (t.action === 'mgsafe') { if (!mgSafeOn(b)) return 'safe ticks open at block ' + ACTIVATE_MG_SAFE_BLOCK; var msc = t.ids.filter(function (id) { var q = w.byId[id]; return !mgSafeMarkWhy(w, q, me || (q || {}).owner, b) && (t.un ? q.mgSafe === (me || q.owner) : q.mgSafe !== (me || q.owner)); }); if (!msc.length) return 'no Mythic in this burn would change'; }
    var mgw = mgWaitWhy(w, t, me, b); if (mgw) return mgw; /* SAFE TICKS: a burn that would call off a waiting unleash (UI only) */
    if (CEM_ACTIONS[t.action]) return cemSendWhy(w, t, me, b, pend); /* CEMETERY LOOP send guard (UI only) */
    if (t.action === 'fight' && cemOn(b) && P(t.b) && isZ(P(t.b)) && (liveAt(w, P(t.b), b), P(t.b).feral)) return (huntRulesOn(b) && amt != null && amt + 1e-10 < huntQuote(w, t.a, t.b, b).amount ? 'below hunt cost ' + huntQuote(w, t.a, t.b, b).amount : null) || cemHuntWhy(w, t.a, t.b, me, b) || (pend.some(function (q) { return q.action === 'fight' && q.a === t.a; }) ? '#' + t.a + ' already has a burn waiting' : null); /* a hunt */
    if (t.action === 'fight') { var A = P(t.a), B = P(t.b); if (amt != null && below(w, amt, COSTS.fight, b)) return 'below fight cost ' + costAt(w, COSTS.fight, b); if (!A || (me && A.owner !== me)) return 'challenger must be your pet'; if (t.a === t.b) return 'cannot fight itself';
      var f1 = fightable(A, b); if (f1) return '#' + t.a + ': ' + f1; var f2 = fightable(B, b); if (f2) return 'opponent #' + t.b + ': ' + f2;
      if (w.fights.some(function (f) { return f.status === 'open' && (f.a === t.a || f.b === t.a) && span(b, f.block) <= FIGHT_WINDOW; }) || pend.some(function (q) { return q.action === 'fight' && (q.a === t.a || q.b === t.a); })) return '#' + t.a + ' already has an open challenge';
      return battleBlock(w, tag, tip); }
    if (t.action === 'pantry') { if (!pantryOn(b)) return 'The Pantry opens at block ' + (ACTIVATE_PANTRY_BLOCK == null ? '(not set yet)' : ACTIVATE_PANTRY_BLOCK);
      if (t.runs && plan && plan.anchor != null && b - plan.anchor > 900) return 'this pantry plan is too old, press it again';
      if (amt != null && !(amt > 0)) return 'a pantry burn needs some XCPETS'; return null; }
    if (t.action === 'chores') { if (!choresOn(b)) return 'Daily chores (one burn) opens at block ' + (ACTIVATE_DAILY_CHORES_BLOCK == null ? '(not set yet)' : ACTIVATE_DAILY_CHORES_BLOCK);
      if (t.runs && plan && plan.anchor != null && b - plan.anchor > 900) return 'this chores plan is too old, press Daily chores again';
      if (pend.some(function (q) { return q.action === 'chores'; })) return 'your daily chores burn is still waiting to confirm';
      var dcW = t.wagmi && !(me && streakOf(w, me, tip).today) && !pend.some(function (q) { return q.action === 'wagmi'; }), dcS = t.spins && (!me || spinsLeft(w, me, b, o.pending) > 0);
      return t.runs || dcW || dcS ? null : 'nothing to do today: WAGMI already said and no saved spins'; }
    if (t.action === 'wagmi') { if (!wagmiOn(b)) return 'WAGMI check-ins open at block ' + ACTIVATE_WAGMI_BLOCK; if (me && streakOf(w, me, tip).today) return 'you already said WAGMI today (once per chain day)';
      if (pend.some(function (q) { return q.action === 'wagmi'; })) return 'your WAGMI is still waiting to confirm'; return null; }
    if (t.action === 'spin' || (t.action === 'roll' && wheelOn(b))) { if (!wheelOn(b)) return 'Pepe Wheel spins open at block ' + ACTIVATE_WHEEL_RANDOM_BLOCK; if (amt != null && below(w, amt, COSTS.roll, b)) return 'below roll cost ' + costAt(w, COSTS.roll, b);
      if (me && !wheelPool(w, me, null, false).length) return 'you have no living pet'; return null; }
    if (t.action === 'roll' || t.action === 'froll' || t.action === 'oroll') { var g = P(t.petId); if (!g) return 'no such pet #' + t.petId; if (g.released) return '#' + g.id + ' was released'; if (me && g.owner !== me) return '#' + g.id + ' is not yours'; if (g.dead) return '#' + g.id + ' is dead';
      if (t.action === 'roll' && amt != null && below(w, amt, COSTS.roll, b)) return 'below roll cost ' + costAt(w, COSTS.roll, b); if (t.action === 'oroll' && g.community) return 'community pet'; return null; }
    return null; }
  /** modeSendBlock: send guard for arena-mode burns (display/send only, NOT used by replay). Mirrors modeBurn at block b. */
  function modeSendBlock(w, t, b, me, amt, pend) { if (!modesOn(b)) return 'Sudden Death and Tag Team are coming soon';
    var P = function (id) { return w.byId[id]; }, D = day(b);
    function chk(id, F) { var p = P(id), y = fightable(p, b); if (y) return '#' + id + ': ' + y; if (p.community) return '#' + id + ': community pets cannot fight'; if (p.fightDays[D] && !(F && F.marks && F.marks[id] === D)) return '#' + id + ' already fought today'; if (inOpenFight(w, id, b, F)) return '#' + id + ' already has an open challenge'; return null; }
    if (t.action === 'sd' || t.action === 'tt') { var As = t.action === 'sd' ? [t.a] : t.a, ids = As.concat(t.action === 'sd' ? [t.b] : t.b), need = t.action === 'sd' ? COSTS.sd : modeTeamCost(w, As);
      if (amt != null && below(w, amt, need, b)) return 'below cost ' + costAt(w, need, b); if (!P(As[0]) || (me && P(As[0]).owner !== me)) return 'your lead pet must be yours';
      if (ids.some(function (x, i) { return ids.indexOf(x) !== i; })) return 'each pet can only be in the fight once';
      for (var i = 0; i < ids.length; i++) { var c = chk(ids[i]); if (c) return c; }
      if (pend.some(function (q) { return (q.action === 'sd' || q.action === 'tt' || q.action === 'fight') && [].concat(q.a).some(function (z) { return ids.indexOf(z) >= 0; }); })) return 'a challenge with one of these pets is still waiting to confirm'; return null; }
    var F = w.fights[t.fightId - 1]; if (!F || !F.mode) return 'no such fight'; if (F.status !== 'open') return 'fight is ' + F.status; if (span(b, F.block) > FIGHT_WINDOW) return 'challenge expired at block ' + (F.block + FIGHT_WINDOW);
    if (FIGHT_WINDOW - span(b, F.block) < SEND_MARGIN - 1) return 'the challenge closes at block ' + (F.block + FIGHT_WINDOW) + ': a burn sent now may confirm too late';
    if (t.action === 'join') { if (F.needJoin.indexOf(t.petId) < 0) return '#' + t.petId + ' is not a partner in fight ' + F.id; if (F.joins[t.petId]) return 'already joined'; if (me && P(t.petId).owner !== me) return 'only the partner pet\'s owner can join'; if (amt != null && below(w, amt, COSTS.join, b)) return 'below join cost ' + costAt(w, COSTS.join, b); return chk(t.petId, F); }
    if (F.accepted) return 'already accepted'; if (me && P(F.b) && P(F.b).owner !== me) return 'only the challenged pet\'s owner can accept';
    var cost = acceptCost(w, F.id); if (amt != null && below(w, amt, cost, b)) return 'below accept cost ' + costAt(w, cost, b);
    var all = fightPets(F); for (var j = 0; j < all.length; j++) { var y = fightable(P(all[j]), b); if (y) return '#' + all[j] + ': ' + y; }
    if (pend.some(function (q) { return q.action === 'accept' && q.fightId === t.fightId; })) return 'your accept is still waiting to confirm'; return null; }
  /** acceptCost(w, fightId): burn for pet:accept:N (Classic/Sudden Death 690; Tag Team 1,380, or 690 when the accepting team has two owners). */
  function acceptCost(w, id) { var F = w && w.fights && w.fights[id - 1]; return F && F.mode === 'tt' ? modeTeamCost(w, [F.b, F.b2]) : COSTS.accept; }
  /** acceptBlock(w, req, tip): reason the owner of req.b can't accept request req (A asked B) right now, else null. Requester's pet checked first (the engine's 'partner' check). */
  function acceptBlock(w, r, tip) { var b = (tip || w.tip || 0) + 1; return breedWhy(r.a, breedable(w.byId[r.a], b)) || breedWhy(r.b, breedable(w.byId[r.b], b)) || (breedV2On(b) && kinWhy(w.byId[r.a], w.byId[r.b]) ? kinWhy(w.byId[r.a], w.byId[r.b]) + ' (no inbreeding)' : null); }
  /** acceptRejected(w, rows, req): replay-log reason for the newest confirmed accept (pet:breed:B:A) of req that the engine rejected, else null. */
  function tagText(h) { h = String(h || ''); if (!/^[0-9a-f]+$/i.test(h) || h.length % 2) return h; var o = ''; for (var i = 0; i < h.length; i += 2) o += String.fromCharCode(parseInt(h.substr(i, 2), 16)); try { return decodeURIComponent(escape(o)); } catch (e) { return o; } }
  function acceptRejected(w, rows, r) { var want = 'pet:breed:' + r.b + ':' + r.a, tx = {}; (rows || []).forEach(function (x) { if (x.block_index >= r.block && tagText(x.tag) === want) tx[x.tx_hash] = 1; });
    var hit = null; (w.log || []).forEach(function (l) { if (l.kind === 'rejected' && tx[l.tx]) hit = l; }); return hit ? { tx: hit.tx, block: hit.block, msg: hit.msg.replace(/^partner: (.*)$/, function (m, y) { return breedWhy(r.a, y); }) } : null; }

  /* ---------------------------------------------------------------- arena modes (gated; see ACTIVATE_ARENA_MODES_BLOCK) */
  function modeTeamCost(w, ids) { var P = ids.map(function (id) { return w.byId[id]; }); return P.length > 1 && P[0] && P[1] && P[0].owner !== P[1].owner ? COSTS.join : COSTS.tt; }
  function modeBurn(w, r, t, amt, bh, L, pet) {
    var b = r.block_index, src = r.source, D = day(b), e = null;
    function dayBusy(p, F) { return p.fightDays[D] && !(F && F.marks && F.marks[p.id] === D); }
    if (t.action === 'sd' || t.action === 'tt') {
      var sd = t.action === 'sd', As = sd ? [t.a] : t.a, Bs = sd ? [t.b] : t.b, ids = As.concat(Bs), P = ids.map(pet), A = P[0];
      var need = sd ? COSTS.sd : modeTeamCost(w, As);
      e = below(w, amt, need, b) ? 'below ' + (sd ? 'Sudden Death' : 'Tag Team') + ' cost ' + costAt(w, need, b) : !A || A.owner !== src ? 'challenger must be your pet' : ids.some(function (x, i) { return ids.indexOf(x) !== i; }) ? 'each pet can only be in the fight once' : null;
      for (var i = 0; !e && i < P.length; i++) { var why = fightable(P[i], b); if (why) e = '#' + ids[i] + ': ' + why; else if (P[i].community) e = '#' + ids[i] + ': community pets cannot fight'; else if (dayBusy(P[i])) e = '#' + ids[i] + ' already fought this day'; else if (inOpenFight(w, ids[i], b)) e = '#' + ids[i] + ' already has an open challenge'; }
      if (e) return L(r, 'rejected', e);
      var f = { id: w.fights.length + 1, mode: t.action, a: As[0], b: Bs[0], block: b, tx: r.tx_hash, status: 'open', expires: b + FIGHT_WINDOW, challenger: src, marks: {}, joins: {}, needJoin: [] };
      if (!sd) { f.a2 = As[1]; f.b2 = Bs[1]; if (P[1].owner !== src) f.needJoin.push(As[1]); if (P[3].owner !== P[2].owner) f.needJoin.push(Bs[1]); }
      As.forEach(function (id) { var p = w.byId[id]; if (p.owner === src) { p.fightDays[D] = 1; f.marks[id] = D; } });
      w.fights.push(f); return L(r, 'fight', '#' + ids.join(', #') + ': ' + (sd ? 'Sudden Death' : 'Tag Team') + ' challenge (fight ' + f.id + ', accept by block ' + f.expires + ')', { fightId: f.id, mode: t.action });
    }
    var F = w.fights[t.fightId - 1];
    e = !F || !F.mode ? 'no such fight' : F.status !== 'open' ? 'fight is ' + F.status : span(b, F.block) > FIGHT_WINDOW ? 'challenge expired' : null;
    if (e) { if (F && F.mode && e === 'challenge expired') F.status = 'expired'; return L(r, 'rejected', e); }
    if (t.action === 'join') {
      var J = pet(t.petId); e = F.mode !== 'tt' ? 'only Tag Team fights take partners' : F.needJoin.indexOf(t.petId) < 0 ? '#' + t.petId + ' is not a partner in fight ' + F.id : F.joins[t.petId] ? '#' + t.petId + ' already joined' : !J || J.owner !== src ? 'only the partner pet\'s owner can join' : below(w, amt, COSTS.join, b) ? 'below join cost ' + costAt(w, COSTS.join, b) : fightable(J, b) || (dayBusy(J, F) ? 'pet already fought this day' : null) || (inOpenFight(w, t.petId, b, F) ? 'pet already has an open challenge' : null);
      if (e) return L(r, 'rejected', e);
      F.joins[t.petId] = { block: b, tx: r.tx_hash }; J.fightDays[D] = 1; F.marks[t.petId] = D;
      if (!F.accepted || F.needJoin.some(function (id) { return !F.joins[id]; })) return L(r, 'fight', '#' + t.petId + ' joined Tag Team fight ' + F.id, { fightId: F.id, mode: 'tt' });
    } else {
      var Bp = pet(F.b), Bs2 = F.mode === 'tt' ? [F.b, F.b2] : [F.b], cost = F.mode === 'tt' ? modeTeamCost(w, Bs2) : COSTS.accept;
      e = F.accepted ? 'already accepted' : !Bp || Bp.owner !== src ? 'only the challenged pet\'s owner can accept' : below(w, amt, cost, b) ? 'below accept cost ' + costAt(w, cost, b) : null;
      if (e) return L(r, 'rejected', e);
      Bs2.forEach(function (id) { var p = pet(id); if (p && p.owner === src && !dayBusy(p, F)) { p.fightDays[D] = 1; F.marks[id] = D; } });
      F.accepted = { block: b, tx: r.tx_hash };
      if (F.needJoin.some(function (id) { return !F.joins[id]; })) return L(r, 'fight', 'fight ' + F.id + ' accepted: waiting for the Tag Team partner', { fightId: F.id, mode: F.mode });
    }
    /* resolve on this burn (the last of accept + joins) */
    var all = fightPets(F), Ps = all.map(pet);
    for (var j = 0; !e && j < Ps.length; j++) { var y = fightable(Ps[j], b); if (y) e = '#' + all[j] + ': ' + y; else if (dayBusy(Ps[j], F)) e = '#' + all[j] + ' already fought this day'; }
    if (!e && !bh) e = 'block hash pending';
    if (e) { if (t.action === 'accept') F.accepted = null; return L(r, 'rejected', e); }
    all.forEach(function (id) { w.byId[id].fightDays[D] = 1; });
    var seedStr = bh + ':' + r.tx_hash, snaps = {}; all.forEach(function (id) { snaps[id] = snapshot(w.byId[id], w); });
    Object.assign(F, { status: 'done', acceptBlock: b, acceptTx: r.tx_hash, seed: seedStr });
    if (F.mode === 'sd') {
      var res = simulateSudden(seedStr, snaps[F.a], snaps[F.b]), win = w.byId[res.winner === 'a' ? F.a : F.b], los = w.byId[res.winner === 'a' ? F.b : F.a];
      var p1 = giveRandomPiece(w, los, win, sha(seedStr + ':spoils'), 'fight ' + F.id), p2 = giveRandomPiece(w, los, win, sha(seedStr + ':spoils2'), 'fight ' + F.id), got = [p1, p2].filter(Boolean);
      los.blackEyeUntil = b + BLACK_EYE_BLOCKS; mgWardEye(w, los, 'fight ' + F.id); win.wins = (win.wins || 0) + 1; los.losses = (los.losses || 0) + 1; earnFight(w, win, los, b);
      Object.assign(F, { snapA: snaps[F.a], snapB: snaps[F.b], winner: win.id, loser: los.id, winners: [win.id], losers: [los.id], turns: res.turns, maxA: res.maxA, maxB: res.maxB, coin: res.coin,
        spoils: got[0] ? { gid: got[0].gid, label: got[0].label } : null, spoilsList: got.map(function (g) { return { gid: g.gid, label: g.label, from: los.id, to: win.id }; }) });
      return L(r, 'fightDone', 'Sudden Death fight ' + F.id + ': #' + win.id + ' beat #' + los.id + (got.length ? ' and took ' + got.map(function (g) { return g.label; }).join(' + ') : ' (no takeable gear)'), { fightId: F.id, mode: 'sd' });
    }
    var tr = simulateTag(seedStr, [snaps[F.a], snaps[F.a2]], [snaps[F.b], snaps[F.b2]]), wA = tr.winner === 'a', last = tr.bouts[tr.bouts.length - 1], spoilsList = [];
    tr.out.forEach(function (o, i) { var ko = w.byId[o.id], by = w.byId[o.by]; ko.blackEyeUntil = b + BLACK_EYE_BLOCKS;
      var g = giveRandomPiece(w, ko, by, sha(seedStr + ':spoils:' + o.id), 'fight ' + F.id); mgWardEye(w, ko, 'fight ' + F.id); if (g) spoilsList.push({ gid: g.gid, label: g.label, from: ko.id, to: by.id }); });
    var winners = wA ? [F.a, F.a2] : [F.b, F.b2], losers = wA ? [F.b, F.b2] : [F.a, F.a2];
    winners.forEach(function (id) { var p = w.byId[id]; p.wins = (p.wins || 0) + 1; }); losers.forEach(function (id) { var p = w.byId[id]; p.losses = (p.losses || 0) + 1; }); winners.forEach(function (id, i) { earnFight(w, w.byId[id], w.byId[losers[i]], b); });
    Object.assign(F, { bouts: tr.bouts, out: tr.out, winners: winners, losers: losers, winner: last.winner, loser: last.loser, showA: last.a, showB: last.b, snapA: snaps[last.a], snapB: snaps[last.b],
      turns: last.turns, maxA: last.maxA, maxB: last.maxB, spoils: spoilsList[0] ? { gid: spoilsList[0].gid, label: spoilsList[0].label } : null, spoilsList: spoilsList });
    return L(r, 'fightDone', 'Tag Team fight ' + F.id + ': #' + winners.join(' & #') + ' beat #' + losers.join(' & #') + (spoilsList.length ? ', took ' + spoilsList.map(function (g) { return g.label; }).join(' + ') : ''), { fightId: F.id, mode: 'tt' });
  }
  /* ===== MYTHIC QUESTS (owner "lets roll out", Oct 24 2026; rules = Page "XCPETS Mythic Quests: draft rules"; LIVE from ACTIVATE_QUEST_BLOCK = 972,952) =====
   * Below the gate (or if it were set back to null) every pet:quest / pet:aura burn is an unknown tag (invalid -> community food)
   * exactly as before, and nothing else moves. From the gate:
   *  - pet:quest:ID:Q (Q = spam | cold | kek | wiz | mine): a living Mythic held by the burner, not questing, not on Nap Time, not in an open sale or swap,
   *    burn >= costAt(base) (halvings + Fire Sale like every burn). First quest of a Mythic alive at the gate is free ("First Quest's on Nakamoto": any burn).
   *  - the quest ends len blocks later; Homecoming rolls sha256(return block hash + quest tx + pet id + 'quest'); the result goes to whoever holds the pet then.
   *  - Legendary Haul / Solid Loot / Came Home Empty in basis points; favoured stats above the Mythic average add 0.25 pt each (cap +8), matching-slot
   *    gear +1 (★ +2, cap +4), all taken from Empty. Haul: double reward, double finish progress, +1 favoured stat (cap +3 per pet).
   *  - FUNTRUMP Ambush 1 in 69 (own hex window): bonus Jackpot Egg + FUNTRUMP badge; none while a FUNTRUMP pet is away; FUNTRUMP's own quests: badge always, egg 2 in 69. Nakamoto badge once all five quests were finished.
   *  - Nap Time = half the quest length after Homecoming. While away: no battle, breed, feed, gift, sale, swap, listing (Finders Keepers on token moves).
   *  - One move per pet per block: only the first quest / aura / fight / breed action of a pet in a block counts.
   *  - Proof of Burn: every pet existing at the gate; tier from the owner wallet's total burns (live); lost for good when the pet changes hands.
   *  - Flame looks (Kindling 10k / Wildfire 250k / Satoshi Sun 1M wallet burns, all burns count), placed with pet:aura:ID:on (off hides). Layers DRAW in a
   *    second gate (not built here): the looks are state + chips only. */
  var ACTIVATE_QUEST_BLOCK = 972952; /* tip 972946 (api.xcp.fun, Oct 24 2026 11:16 AM CT) + 6; owner approved 11:15 AM CT */
  function questOn(b) { return ACTIVATE_QUEST_BLOCK != null && b != null && b >= ACTIVATE_QUEST_BLOCK; }
  var QUEST_FREE_MIN = 0.00000001;
  var QUESTS = {
    spam: { code: 'spam', name: 'Spam City Run', len: 144, base: 690, odds: [2000, 6000, 2000], fav: ['zoom', 'luck'], slot: 'feet', reward: 'everyday gear', badge: 'Spam City badge',
      look: { id: 'neon-trail', name: 'Neon Trail', type: 'aura', need: 10, by: 'finish' } },
    cold: { code: 'cold', name: 'Cold Storage Vault', len: 288, base: 1380, odds: [1500, 5500, 3000], fav: ['grit', 'vigor'], slot: 'body', reward: 'Jackpot Egg', badge: 'Vault badge',
      look: { id: 'aurora', name: 'Aurora backdrop', type: 'back', need: 8, by: 'finish' } },
    kek: { code: 'kek', name: "Lord Kek's Swamp", len: 432, base: 2070, odds: [1200, 5000, 3800], fav: ['spark', 'luck'], slot: 'face', reward: 'rare gear', badge: 'Kek badge',
      look: { id: 'black-holo', name: 'Black holo', type: 'foil', need: 5, by: 'haul' } },
    wiz: { code: 'wiz', name: "The Wizard's Tower", len: 720, base: 3450, odds: [1000, 4500, 4500], fav: ['spark', 'zoom'], slot: 'head', reward: 'saved spins', badge: 'Wizard badge',
      look: { id: 'spell-sparkles', name: 'Spell Sparkles', type: 'aura', need: 3, by: 'haul' } },
    mine: { code: 'mine', name: 'Burning Mines', len: 1008, base: 6900, odds: [300, 2700, 7000], fav: ['grit', 'vigor'], slot: 'hand', reward: 'gold-themed rare gear', badge: 'Mines badge',
      look: { id: 'gold-holo', name: 'Gold holo', type: 'foil', need: 3, by: 'haul' } } };
  var QUEST_CODES = ['spam', 'cold', 'kek', 'wiz', 'mine'];
  var QUEST_TIERS = { haul: 'Legendary Haul', loot: 'Solid Loot', empty: 'Came Home Empty' };
  var QUEST_STAT_CAP = 3, QUEST_STAT_PT = 25 /* 0.25 pt in basis points */, QUEST_STAT_MAX = 800, QUEST_GEAR_MAX = 400, AMBUSH_1_IN = 69;
  /* ===== POWER SHARDS (quest-shards-1103, Option B; PREVIEW, NOT DEPLOYED, needs the owner's OK; gated: null or a later block = replay SAME) =====
   * From ACTIVATE_QUEST_SHARDS_BLOCK a quest that comes home with a Loot or a Haul also brings Power Shards: permanent stat points that land on the quest's
   * two favoured stats, one at a time on whichever of the two has fewer shard points (a tie goes to the stat the quest hash picks, then they alternate).
   * QUEST_SHARDS[code] = [Haul, Loot]. Came Home Empty brings none. Cold Loot brings 1 shard INSTEAD of the 1 saved spin. The old +1 on a Haul
   * (QUEST_STAT_CAP 3) stops at the gate; points already earned stay and count toward the cap. Cap: SHARD_CAP = 15 per pet (shards + old questBoost),
   * at most SHARD_STAT_MAX = 8 in one stat. Shard points sit in p.stats (so power, fights, rankings and the quest odds shift all count them) and are
   * listed in p.shards {stat: n}; p.shardsIn = how many of them came from the parents.
   * BREEDING (owner change Nov 3 2026 5:51 PM CT): shards pass to eggs at HALF strength through the normal stat inheritance path. Each parent goes into
   * breedChild with its base stats (stats minus shards) plus floor(shards / 2) on each stat; the child's stats from that run, minus the stats from the
   * same run with base stats only (same hash, same draws), are the child's INHERITED shard points. SAFEGUARD: inherited points are shard points too
   * (p.shards, p.shardsIn), so they count toward the child's own cap of 15 (8 per stat) and are halved again at the next generation; they never
   * turn into base stats. Shard power in any pet is at most +15 in every generation, so it cannot stack up over a family line. The breed carry
   * value and a Jackpot Egg's wild parent use base stats + shards the same way. Per stat the inherited points are also capped at
   * floor(A's shards / 2) + floor(B's shards / 2), so a hybrid's kept best stat cannot inflate them. */
  var ACTIVATE_QUEST_SHARDS_BLOCK = 974485; /* tip 974479 (mempool.space + blockstream.info, Nov 3 2026 10:23 PM CT) + 6; owner-approved, deployed */
  function shardsOn(b) { return ACTIVATE_QUEST_SHARDS_BLOCK != null && b != null && b >= ACTIVATE_QUEST_SHARDS_BLOCK; }
  var QUEST_SHARDS = { spam: [2, 1], cold: [3, 1], kek: [4, 2], wiz: [5, 2], mine: [6, 3] }, SHARD_CAP = 15, SHARD_STAT_MAX = 8;
  function shardSum(p) { var S = p && p.shards, t = 0; if (S) for (var k in S) t += S[k] || 0; return t; }
  function shardRoom(p) { return Math.max(0, SHARD_CAP - shardSum(p) - ((p && p.questBoost) || 0)); }
  /** shardView(p, half): p with base stats (stats minus shards), plus floor(shards / 2) per stat when half; p itself when it has no shards. */
  function shardView(p, half) { var S = p && p.shards; if (!S || !shardSum(p)) return p; var st = {};
    Object.keys(p.stats).forEach(function (k) { var s = S[k] || 0; st[k] = Math.max(1, p.stats[k] - s) + (half ? Math.floor(s / 2) : 0); }); return Object.assign({}, p, { stats: st }); }
  function shardGrant(P, Q, want, h) { var first = Q.fav[parseInt(h.slice(16, 18), 16) % 2], other = Q.fav[0] === first ? Q.fav[1] : Q.fav[0], S = P.shards || {}, add = {}, n = 0;
    for (var i = 0; i < want && shardRoom(P) - n > 0; i++) { var a = (S[first] || 0) + (add[first] || 0), c = (S[other] || 0) + (add[other] || 0);
      var k = a < c ? first : c < a ? other : (i % 2 ? other : first); if (((S[k] || 0) + (add[k] || 0)) >= SHARD_STAT_MAX) k = k === first ? other : first;
      if (((S[k] || 0) + (add[k] || 0)) >= SHARD_STAT_MAX) break; add[k] = (add[k] || 0) + 1; n++; }
    if (!n) return null; P.shards = S; Object.keys(add).forEach(function (k) { S[k] = (S[k] || 0) + add[k]; P.stats[k] = (P.stats[k] || 0) + add[k]; }); return add; }
  /** shardInherit(hex, A, B, cp, b): the child's inherited shard points {stat: n} (half strength through breedChild), or null. */
  function shardInherit(hex, A, B, base, b) { if (!shardSum(A) && !shardSum(B)) return null; var Ah = shardView(A, 1), Bh = shardView(B, 1), cp = contestOn(b) ? contestParents(hex, Ah, Bh) : null;
    var full = cp ? breedChild(hex, cp[0], cp[1], b) : breedChild(hex, Ah, Bh, b), out = {}, t = 0;
    PetCore.STAT_KEYS.forEach(function (k) { var hs = Math.floor(((A.shards && A.shards[k]) || 0) / 2) + Math.floor(((B.shards && B.shards[k]) || 0) / 2), d = Math.min(SHARD_STAT_MAX, hs, Math.max(0, (full.stats[k] || 0) - (base.stats[k] || 0))); if (d && t < SHARD_CAP) { d = Math.min(d, SHARD_CAP - t); out[k] = d; t += d; } });
    return t ? out : null; }
  function shardKid(kid, sh) { if (!sh) return; kid.shards = {}; var t = 0; Object.keys(sh).forEach(function (k) { kid.shards[k] = sh[k]; kid.stats[k] = (kid.stats[k] || 0) + sh[k]; t += sh[k]; }); kid.shardsIn = t; }
  function shardTwin(kid, tw) { if (kid.shards) { tw.shards = Object.assign({}, kid.shards); tw.shardsIn = kid.shardsIn; } else { delete tw.shards; delete tw.shardsIn; } }
  var JACKPOT = { twin1In: 5, mutation1In: 5, hidden1In: 3, legMix1In: 2 };
  /* JACKPOT CHILD (owner approved Nov 1 2026 11:53 PM CT [pt2640u]; LIVE from block 974435 = tip + 6; owner final OK Nov 3 2026 12:47 PM CT).
   * From ACTIVATE_JACKPOT_CHILD_BLOCK a quest jackpot egg (Cold Storage haul or FUNTRUMP Ambush) is a child of its one parent and one of its breeds:
   *   the egg (and its twin) go into the parent's children, and the parent's breeds and lifetime v2 breeds (breedsV2; not from ACTIVATE_JACKPOT_NOBREED_BLOCK, see below) go up by 1 (a twin pair counts once,
   *   like bred twins). lastBreed is NOT set, so a quest never starts a breeding cooldown. A jackpot egg is never blocked by the breed cap.
   * At the gate, ONCE (jackpotChildSweep), every earlier jackpot egg is counted the same way, in pet id order. Before the gate nothing changes.
   * Also from the gate: genOf counts a one-parent pet (jackpot egg) as its parent's gen + 1, the same as the pages (display only). */
  var ACTIVATE_JACKPOT_CHILD_BLOCK = 974435; /* Counterparty tip 974429 (Nov 3 2026 1:36 PM CT) + 6; owner final OK Nov 3 2026 12:47 PM CT */
  function jackpotChildOn(b) { return ACTIVATE_JACKPOT_CHILD_BLOCK != null && b != null && b >= ACTIVATE_JACKPOT_CHILD_BLOCK; }
  function jackpotCount(P, kids) { kids.forEach(function (k) { if (P.children.indexOf(k.id) < 0) P.children.push(k.id); k.jackpot.child = 1; });
    P.breeds = (P.breeds || 0) + 1; if (breedV2On(kids[0].jackpot.block) && !jackpotNobreedOn(kids[0].jackpot.block)) P.breedsV2 = (P.breedsV2 || 0) + 1; } /* JACKPOT NO-BREED (gated): no lifetime breed from the gate */
  function jackpotChildSweep(w, b) { if (!jackpotChildOn(b) || w.jackpotChildDone) return; w.jackpotChildDone = { block: ACTIVATE_JACKPOT_CHILD_BLOCK, n: 0 };
    w.pets.filter(function (k) { return k.jackpot && !k.jackpot.child; }).sort(function (x, y) { return x.id - y.id; }).forEach(function (k) { if (k.jackpot.child) return;
      var P = w.byId[k.jackpot.from]; if (!P) return; var tw = k.twinOf != null ? w.byId[k.twinOf] : null, kids = tw && tw.jackpot && !tw.jackpot.child ? [k, tw] : [k];
      jackpotCount(P, kids); w.jackpotChildDone.n++; }); }
  /* JACKPOT NO-BREED (owner Nov 3 2026 5:37 PM CT: "jackpot eggs shouldn't use up a breed"; PREVIEW, not live until the owner's final OK).
   * From ACTIVATE_JACKPOT_NOBREED_BLOCK a quest jackpot egg (Cold Storage Legendary Haul or FUNTRUMP Ambush) is still a child of its one parent
   * (children, family tree, the Breedings line and p.breeds are unchanged) but no longer uses one of the parent's 6 lifetime breeds (breedsV2).
   * At the gate, ONCE (jackpotNobreedSweep), every lifetime breed a jackpot egg used under ACTIVATE_JACKPOT_CHILD_BLOCK is given back (a twin pair
   * gave 1, so it gives back 1), so no jackpot egg ever counts against the cap. Before the gate nothing changes. */
  var ACTIVATE_JACKPOT_NOBREED_BLOCK = 974478; /* tip 974472 (mempool.space + blockstream, Nov 3 2026 9:49 PM CT) + 6; owner-approved, deployed */
  function jackpotNobreedOn(b) { return ACTIVATE_JACKPOT_NOBREED_BLOCK != null && b != null && b >= ACTIVATE_JACKPOT_NOBREED_BLOCK; }
  /** jackpotUsedBreed(w, k): did jackpot egg k take a lifetime breed (breedsV2) from its parent? (counted, v2 on at its block, before this gate; a twin pair once) */
  function jackpotUsedBreed(w, k) { if (!k || !k.jackpot || !k.jackpot.child || !breedV2On(k.jackpot.block) || jackpotNobreedOn(k.jackpot.block)) return false;
    var tw = k.twinOf != null ? w.byId[k.twinOf] : null; return !(tw && tw.jackpot && tw.jackpot.child && tw.id < k.id); }
  function jackpotNobreedSweep(w, b) { if (!jackpotNobreedOn(b) || w.jackpotNobreedDone) return; var D = w.jackpotNobreedDone = { block: ACTIVATE_JACKPOT_NOBREED_BLOCK, pets: 0, slots: 0 }, back = {};
    w.pets.filter(function (k) { return jackpotUsedBreed(w, k); }).forEach(function (k) { var P = w.byId[k.jackpot.from]; if (P) back[P.id] = (back[P.id] || 0) + 1; });
    Object.keys(back).map(Number).sort(function (x, y) { return x - y; }).forEach(function (id) { var P = w.byId[id], n = Math.min(back[id], P.breedsV2 || 0); if (!n) return;
      P.breedsV2 -= n; D.pets++; D.slots += n; }); }
  var FLAME_TIERS = [{ id: 'kindling', name: 'Kindling', min: 10000, looks: [{ id: 'laurels', name: 'Laurels', type: 'top' }, { id: 'flame-aura', name: 'Flame aura', type: 'aura' }] },
    { id: 'wildfire', name: 'Wildfire', min: 250000, looks: [{ id: 'halo', name: 'Halo', type: 'top' }, { id: 'rainbow-holo', name: 'Rainbow holo', type: 'foil' }, { id: 'lightning-aura', name: 'Lightning aura', type: 'aura' }] },
    { id: 'satoshi-sun', name: 'Satoshi Sun', min: 1000000, looks: [{ id: 'gold-crown', name: 'Gold-foil crown', type: 'top' }, { id: 'holo-wings', name: 'Holo wings', type: 'back' }, { id: 'galaxy-skin', name: 'Galaxy skin', type: 'galaxy' }] }];
  var POB_TIERS = [{ id: 'gold', name: 'Gold Ash', min: 1000000 }, { id: 'silver', name: 'Silver Ash', min: 100000 }, { id: 'bronze', name: 'Bronze Ash', min: 0 }];
  function isMythic(p) { return !!(p && (p.stage === 5 || p.mythicCare)); }
  function questCost(w, code, b) { return costAt(w, QUESTS[code].base, b); }
  function questAway(p, b) { return !!(p && p.quest && clock(b) < clock(p.quest.start) + (p.quest.end - p.quest.start)); }
  function questNap(p, b) { if (!p || questAway(p, b) || p.napUntil == null) return false; if (p.napBlocks == null) return b < p.napUntil || (inPause(b) && p.napUntil >= PAUSE_FROM); return span(b, p.napUntil - p.napBlocks) < p.napBlocks; }
  function questBusyWhy(p, b) { if (!questOn(b) || !p) return null; if (questAway(p, b)) return 'away on a quest (' + QUESTS[p.quest.code].name + ', back at block ' + p.quest.end + ')'; return null; }
  function walletBurned(w, a) { return (w.burnedBy && w.burnedBy[a]) || 0; }
  function flameTierOf(w, a) { var t = walletBurned(w, a), r = null; FLAME_TIERS.forEach(function (T) { if (t >= T.min) r = T; }); return r; }
  function flameLooksOf(w, a) { var t = walletBurned(w, a), out = []; FLAME_TIERS.forEach(function (T) { if (t >= T.min) out = out.concat(T.looks); }); return out; }
  function pobOf(w, p) { if (!p || !p.pob) return null; var t = walletBurned(w, p.owner); for (var i = 0; i < POB_TIERS.length; i++) if (t >= POB_TIERS[i].min) return { id: POB_TIERS[i].id, name: POB_TIERS[i].name, burned: t }; return null; }
  /** questLaunch(w, b): once, at the first block >= the gate: Proof of Burn on every pet existing, one free quest for every living Mythic, early burners noted. */
  function questLaunch(w, b) { if (!questOn(b) || w.questLaunch) return; w.questLaunch = { block: b, pets: 0, mythics: 0 }; w.earlyBurner = {};
    Object.keys(w.burnedBy || {}).forEach(function (a) { if (w.burnedBy[a] > 0) w.earlyBurner[a] = 1; });
    w.pets.forEach(function (p) { if (p.community || p.released) return; liveAt(w, p, b); if (p.dead) return; p.pob = true; w.questLaunch.pets++;
      if (isMythic(p)) { p.freeQuest = 1; w.questLaunch.mythics++; } }); }
  function questMythicAvg(w, b) { var C = w._qavg; if (C && C.b === b) return C.v; var s = {}, n = 0;
    w.pets.forEach(function (p) { if (p.community || p.released || p.dead || !isMythic(p)) return; n++; Object.keys(p.stats || {}).forEach(function (k) { s[k] = (s[k] || 0) + p.stats[k]; }); });
    var v = {}; Object.keys(s).forEach(function (k) { v[k] = s[k] / n; }); w._qavg = { b: b, v: v }; return v; }
  /** questOdds(w, p, code, b) -> { haul, loot, empty } in basis points (10000 = 100%), plus the shift and its parts. */
  function questOdds(w, p, code, b) { var Q = QUESTS[code], avg = questMythicAvg(w, b), st = 0, gr = 0;
    Q.fav.forEach(function (k) { var d = ((p.stats || {})[k] || 0) - (avg[k] || 0); if (d > 0) st += d * QUEST_STAT_PT; });
    st = Math.min(QUEST_STAT_MAX, Math.floor(st));
    wornOf(w, p.id).forEach(function (g) { if (g.slot === Q.slot) gr += g.legendary ? 200 : 100; }); gr = Math.min(QUEST_GEAR_MAX, gr);
    var sh = Math.min(st + gr, Q.odds[2]); return { haul: Q.odds[0] + sh, loot: Q.odds[1], empty: Q.odds[2] - sh, shift: sh, statPts: st, gearPts: gr }; }
  /* Former community pets (owner 2026-10-24): community pets are never w.pets entries (they live in w.community / w.kek / w.funtrump trackers);
   * a FUNTRUMP / Lord Kek / Wizard / Nakamoto / Spam City pet a player holds is an ordinary pet with an owner, so it quests like any Mythic with the
   * normal checks (questWhy). FUNTRUMP = a pure species 'funtrump' pet: while one is Gone Questing the Ambush can't trigger on anyone else's quest;
   * his own quests always earn the FUNTRUMP badge and roll the Ambush egg at 2 in 69. */
  function isFuntrumpPet(p) { return !!p && p.species === 'funtrump' && !p.community; }
  function questHex(bh, tx, id) { return sha(bh + tx + id + 'quest'); }
  function questPickGear(w, p, h, Q, b) { var sl = rollSlotOf(p, h, b), body = bodyOf(p), tierIdx = Q.code === 'spam' ? 0 : 3;
    var filt = Q.code === 'kek' ? function (x) { return x.tier >= 2; } : Q.code === 'mine' ? function (x) { return x.tier >= 2 && /gold/i.test((x.label || '') + ' ' + x.id); } : null;
    if (!filt) return { it: pickItem(h, sl, p.species, tierIdx, dedupFor(w, b, p.owner), body), slot: sl };
    var order = [sl].concat(V2_SLOTS.filter(function (s) { return s !== sl; }));
    for (var i = 0; i < order.length; i++) { var P = pool(order[i], p.species, 3, body).filter(function (e) { return filt(e.it); }); if (!P.length) continue;
      var tot = P.reduce(function (a, e) { return a + e.w; }, 0), r = parseInt(h.slice(8, 16), 16) % tot, hit = P[P.length - 1].it;
      for (var j = 0; j < P.length; j++) { if (r < P[j].w) { hit = P[j].it; break; } r -= P[j].w; }
      return { it: hit.alias ? BY_ID[hit.alias] : hit, slot: order[i] }; }
    if (Q.code === 'mine') return questPickGear(w, p, h, QUESTS.kek, b); /* no gold piece fits this pet: a rare piece instead */
    return { it: pickItem(h, sl, p.species, 3, dedupFor(w, b, p.owner), body), slot: sl }; }
  /** jackpotEgg: a free egg for the holder that boosts everything: crossed with a wild Legendary of another species (so it is a hybrid, Legendary
   *  tier through the normal breed math), plus boosted mutation / twins / hidden trait / Legendary three-way look on their own streams. */
  function jackpotEgg(w, P, bh, tx, b, owner, tag) { var hx = sha(bh + tx + ':' + tag), R = stream('XCPETS:v2:jackpot:' + hx);
    var sp = PetCore.SPECIES.map(function (x) { return x.id; }).filter(function (x) { return (x !== 'chad' || rareEggsOn(b)) && x !== P.species && x !== 'nakamoto' && x !== 'wizard' && x !== 'kek' && x !== 'funtrump' && (!P.hybrid || P.hybrid.roots.indexOf(x) < 0); });
    var wild = { id: 0, species: sp[R() % sp.length], tier: 3, stats: Object.assign({}, P.stats), parents: [], carried: [] }; if (shardsOn(b) && P.shards) wild.shards = Object.assign({}, P.shards); /* POWER SHARDS (gated): the wild copy carries P's shards so they pass at half strength */
    function one(t2) { var k = breedOne(w, P, wild, bh, tx + ':' + t2, b, owner), h2 = sha(bh + tx + ':' + t2), Rx = stream('XCPETS:v2:jackpot-x:' + h2);
      k.parents = [P.id]; k.jackpot = { from: P.id, wild: wild.species, block: b };
      if (Rx() % JACKPOT.mutation1In === 0) { k.mutation = { kind: Rx() % 2 ? 'glitch' : 'palette', hue: 60 + Rx() % 241, seed: Rx() }; if (k.mutation.kind === 'palette') { var PK = Object.keys(PALETTE_SETS); k.mutation.set = PK[Rx() % PK.length]; } }
      if (Rx() % JACKPOT.hidden1In === 0) { k.hidden = HIDDEN_TRAITS[Rx() % HIDDEN_TRAITS.length].id; if (k.hidden === 'oddeyes') k.oddEye = { eye: Rx() % 2, col: Rx() % ODD_EYE_COLOURS.length }; }
      if (k.hybrid && k.hybrid.roots && Rx() % JACKPOT.legMix1In === 0) { var pool2 = PetCore.SPECIES.map(function (x) { return x.id; }).filter(function (x) { return (x !== 'chad' || rareEggsOn(b)) && k.hybrid.roots.indexOf(x) < 0; }), third = pool2[Rx() % pool2.length], LL = partsFor(k.hybrid.shape, third);
        k.hybrid.legMix = third; k.hybrid.featSp = third; k.hybrid.parts = (k.hybrid.parts || []).concat(LL.length ? [{ sp: third, part: LL[Rx() % LL.length].id }] : []); }
      return k; }
    var kid = one(tag); if (R() % JACKPOT.twin1In === 0) { var tw = one(tag + ':twin'); tw.twinOf = kid.id; kid.twinOf = tw.id; if (twinAlikeOn(b)) { twinAlike(kid, tw, hx); if (shardsOn(b)) shardTwin(kid, tw); } }
    if (jackpotChildOn(b)) { jackpotChildSweep(w, b); jackpotNobreedSweep(w, b); if (!kid.jackpot.child) jackpotCount(P, tw ? [kid, tw] : [kid]); } /* JACKPOT CHILD (gated) */ return kid; }
  /** questSettle(w, b, hashes, L): every quest whose return block is <= b and whose hash is known comes home (block order, then pet id). */
  function questSettle(w, b, hashes, L) { if (!questOn(b) || !w.questsOut || !w.questsOut.length) return;
    var due = w.questsOut.filter(function (q) { return q.end <= b && hashes[q.end]; }); if (!due.length) return;
    due.sort(function (x, y) { return x.end - y.end || x.petId - y.petId; });
    due.forEach(function (q) { w.questsOut.splice(w.questsOut.indexOf(q), 1); questHome(w, q, hashes[q.end], L); }); }
  function questHome(w, q, bh, L) { var P = w.byId[q.petId], Q = QUESTS[q.code], b = q.end; w._b = b; if (!P) return; liveAt(w, P, b);
    var h = questHex(bh, q.tx, P.id), od = questOdds(w, P, q.code, b), r = parseInt(h.slice(0, 8), 16) % 10000;
    var tier = r < od.haul ? 'haul' : r < od.haul + od.loot ? 'loot' : 'empty', owner = P.owner, got = [], n = tier === 'haul' ? 2 : tier === 'loot' ? 1 : 0;
    var rec = { code: q.code, tx: q.tx, start: q.start, end: b, tier: tier, owner: owner, sender: q.sender, odds: od, rewards: got, free: !!q.free };
    if (n) { if (q.code === 'spam' || q.code === 'kek' || q.code === 'mine') for (var i = 0; i < n; i++) { var pk = questPickGear(w, P, sha(h + ':gear:' + i), Q, b); if (!pk.it) continue;
          var ni = newItem(w, pk.it, owner, 'quest'); ni.rolledOn = P.id; ni.quest = q.code; placeRolled(w, P, ni, b); got.push({ kind: 'gear', gid: ni.gid, label: pk.it.label, slot: pk.slot, star: ni.legendary }); }
      else if (q.code === 'wiz') { earnSpin(w, owner, b, q.tx, 'quest', n * 3); got.push({ kind: 'spins', n: n * 3 }); }
      else if (q.code === 'cold') { if (tier === 'haul') { var e = jackpotEgg(w, P, bh, q.tx, b, owner, 'jackpot'); got.push({ kind: 'egg', petId: e.id, twin: e.twinOf || null }); }
        else if (!shardsOn(b)) { earnSpin(w, owner, b, q.tx, 'quest', 1); got.push({ kind: 'spins', n: 1 }); } } } /* POWER SHARDS (gated): Cold Loot brings 1 shard instead of the saved spin */
    var isFT = isFuntrumpPet(P), ftOut = !isFT && w.pets.some(function (x) { return x !== P && isFuntrumpPet(x) && !x.dead && !x.released && questAway(x, b); });
    if (isFT) { P.questBadges.funtrump = (P.questBadges.funtrump || 0) + 1; rec.ftOwn = true; } /* FUNTRUMP's own quests always earn his badge */
    if (!ftOut && parseInt(h.slice(8, 16), 16) % AMBUSH_1_IN < (isFT ? 2 : 1)) { var ae = jackpotEgg(w, P, bh, q.tx, b, owner, 'ambush'); rec.ambush = true; got.push({ kind: 'egg', petId: ae.id, twin: ae.twinOf || null, ambush: true });
      if (!isFT) P.questBadges.funtrump = (P.questBadges.funtrump || 0) + 1; }
    if (shardsOn(b) && n) { var sg = shardGrant(P, Q, QUEST_SHARDS[q.code][tier === 'haul' ? 0 : 1], h); if (sg) { var sn = Object.keys(sg).reduce(function (a, k) { return a + sg[k]; }, 0); rec.shards = sg; got.push({ kind: 'shards', n: sn, stats: sg }); } } /* POWER SHARDS (gated) */
    else if (!shardsOn(b) && tier === 'haul' && (P.questBoost || 0) < QUEST_STAT_CAP) { var k = Q.fav[parseInt(h.slice(16, 18), 16) % 2]; P.stats[k] = (P.stats[k] || 0) + 1; P.questBoost = (P.questBoost || 0) + 1; rec.boost = k; got.push({ kind: 'stat', stat: k }); }
    P.questBadges[q.code] = (P.questBadges[q.code] || 0) + 1;
    if (!P.questBadges.nakamoto && QUEST_CODES.every(function (c) { return P.questBadges[c]; })) { P.questBadges.nakamoto = 1; rec.nakamoto = true; }
    var lk = Q.look, pr = P.questProgress[lk.id] || 0, add = lk.by === 'haul' ? (tier === 'haul' ? 1 : 0) : 1; /* finish-based looks count every finish, Came Home Empty included */
    P.questProgress[lk.id] = pr + add; if (pr < lk.need && pr + add >= lk.need) { rec.look = lk.id; (P.questLooks = P.questLooks || []).push(lk.id); lookDirty(w, P); }
    P.questHist.push(rec); earnMark(w, P); P.quest = null; P.napBlocks = Q.len / 2; P.napUntil = b + P.napBlocks; w.questFeed.push({ petId: P.id, rec: rec });
    L({ block_index: b, tx_hash: q.tx }, 'quest', '#' + P.id + ' came home from ' + Q.name + ': ' + QUEST_TIERS[tier] + (got.length ? ' (' + got.map(function (g) { return g.kind === 'gear' ? g.label : g.kind === 'spins' ? g.n + ' saved spin' + (g.n > 1 ? 's' : '') : g.kind === 'egg' ? (g.ambush ? 'FUNTRUMP Ambush! ' : '') + 'Jackpot Egg #' + g.petId : g.kind === 'shards' ? '+' + g.n + ' shard point' + (g.n > 1 ? 's' : '') + ' (' + Object.keys(g.stats).map(function (k) { return k + ' +' + g.stats[k]; }).join(', ') + ')' : '+1 ' + g.stat; }).join(', ') + ')' : ''), { petId: P.id, quest: rec }); }
  function questInit(p) { if (!p.questBadges) { p.questBadges = {}; p.questProgress = {}; p.questHist = []; } }
  /** questWhy(w, p, src, code, amt, b) -> reason the quest burn is refused (null = it starts). */
  function questWhy(w, p, src, code, amt, b) { var Q = QUESTS[code]; if (!Q) return 'unknown quest (spam, cold, kek, wiz or mine)';
    var e = petFree(w, p, src, b); if (e) return e; if (!isMythic(p)) return 'Mythics only'; if (questAway(p, b)) return 'already on a quest (second quest burn is community food)';
    if (questNap(p, b)) return 'Nap Time until block ' + p.napUntil; if (listedPet(w, p, b)) return 'in an open sale or swap';
    var free = p.freeQuest && !(p.questHist && p.questHist.length); if (!free && below(w, amt, Q.base, b)) return 'below quest cost ' + questCost(w, code, b);
    if (free && amt + 1e-12 < QUEST_FREE_MIN) return 'free quest still needs a burn'; return null; }
  function listedPet(w, p, b) { if (w.listings && saleListing(w, p.id, b)) return true;
    return (w.swaps || []).some(function (X) { return swapOpen(w, X, b) && (X.mine === p.id || X.theirs === p.id); }); }
  /** auraPlace(w, p, on, b): pet:aura:ID:on places every flame look this wallet still has room for (1 pet each, 3 for early burners), one per type,
   *  never a second look of a type the pet already shows; off hides all flame looks on that pet (never lost: the slot is freed). */
  function auraUses(w, a) { var u = {}; w.pets.forEach(function (q) { if (q.owner === a && q.flameLooks && !q.dead && !q.released) q.flameLooks.forEach(function (id) { u[id] = (u[id] || 0) + 1; }); }); return u; }
  function auraPlace(w, p, on, b) { if (!on) { var had = (p.flameLooks || []).slice(); p.flameLooks = []; p.auraOff = true; return { off: had }; }
    var looks = flameLooksOf(w, p.owner); if (!looks.length) return { none: true };
    var cap = w.earlyBurner && w.earlyBurner[p.owner] ? 3 : 1, used = auraUses(w, p.owner), cur = p.flameLooks || [], types = {}, add = [];
    cur.forEach(function (id) { var L2 = flameLook(id); if (L2) types[L2.type] = 1; });
    (p.questLooks || []).forEach(function (id) { QUEST_CODES.forEach(function (c) { if (QUESTS[c].look.id === id) types[QUESTS[c].look.type] = types[QUESTS[c].look.type] || 0; }); });
    looks.slice().reverse().forEach(function (L2) { if (types[L2.type] || cur.indexOf(L2.id) >= 0 || (used[L2.id] || 0) >= cap) return; types[L2.type] = 1; add.push(L2.id); });
    p.flameLooks = cur.concat(add); p.auraOff = false; return { on: add }; }
  function flameLook(id) { for (var i = 0; i < FLAME_TIERS.length; i++) for (var j = 0; j < FLAME_TIERS[i].looks.length; j++) if (FLAME_TIERS[i].looks[j].id === id) return FLAME_TIERS[i].looks[j]; return null; }
  /** shownLooks(w, p): what the pet shows, one per type (flame looks placed first, then its own quest looks), plus the ember glow (kept, extra). */
  function shownLooks(w, p) { if (w.lookCopies) return shownLooksPick(w, p); var types = {}, out = []; (p.flameLooks || []).forEach(function (id) { var L2 = flameLook(id); if (L2 && !types[L2.type]) { types[L2.type] = 1; out.push({ id: id, name: L2.name, type: L2.type, from: 'flame' }); } });
    (p.questLooks || []).forEach(function (id) { QUEST_CODES.forEach(function (c) { var L2 = QUESTS[c].look; if (L2.id === id && !types[L2.type]) { types[L2.type] = 1; out.push({ id: id, name: L2.name, type: L2.type, from: 'quest' }); } }); });
    earnedLooks(p).forEach(function (L3) { if (!types[L3.type]) { types[L3.type] = 1; out.push({ id: L3.id, name: L3.name, type: L3.type, from: 'earn' }); } });
    return out; }
  /* ===== LOOK PICKER (owner Oct 24 2026: "Can we choose which ones on which pet?" + "People should be able to put them where they want.") =====
   * From ACTIVATE_LOOK_PICK_BLOCK the owner picks, per pet, which looks it shows: memo pet:look:ID:CODE:on|off (up to 6 CODE:on|off pairs in one memo),
   * any burn (QUEST_FREE_MIN). Below the gate the tag is unknown (community food) and nothing changes. pet:aura:ID:on|off keeps working exactly as before.
   *  - Wallet flame looks (Kindling / Wildfire / Satoshi Sun) go on any pet you own within the usual limit (1 pet each, 3 for early burners).
   *    At the limit: with a limit of 1 the look MOVES from the other pet; with 3 it is refused (take it off one pet first).
   *  - Quest looks and earned looks become looks the WALLET holds (one copy each, from the gate or when earned later): the holder is the wallet that
   *    owned the earning pet at that moment. A copy sits on one pet (starts on the pet that earned it), can be put on any pet the holder owns
   *    (putting it on another pet moves it) or taken off. If a pet changes hands, copies the seller holds come off it and stay with the seller
   *    (off until placed again); the buyer gets nothing new. Copies are never lost.
   *  - One look of each kind per pet: putting a look on turns off any other look of the same kind on that pet (it stays owned). */
  var ACTIVATE_LOOK_PICK_BLOCK = 973013; /* tip 973007 (mempool.space, Oct 24 2026 9:54 PM CT, at deploy) + 6 */
  function lookPickOn(b) { return ACTIVATE_LOOK_PICK_BLOCK != null && b != null && b >= ACTIVATE_LOOK_PICK_BLOCK; }
  var LOOK_CODES = { KL: ['flame', 'laurels'], KA: ['flame', 'flame-aura'], WH: ['flame', 'halo'], WR: ['flame', 'rainbow-holo'], WL: ['flame', 'lightning-aura'],
    SC: ['flame', 'gold-crown'], SW: ['flame', 'holo-wings'], SG: ['flame', 'galaxy-skin'],
    QN: ['quest', 'neon-trail'], QA: ['quest', 'aurora'], QB: ['quest', 'black-holo'], QS: ['quest', 'spell-sparkles'], QG: ['quest', 'gold-holo'],
    EL: ['earn', 'laurels'], EH: ['earn', 'halo'], EF: ['earn', 'holo-foil'], EC: ['earn', 'crown'], EW: ['earn', 'wings'], EA: ['earn', 'flame-aura'] };
  var LOOK_MAX_PAIRS = 6;
  function questLookDef(id) { for (var i = 0; i < QUEST_CODES.length; i++) if (QUESTS[QUEST_CODES[i]].look.id === id) return QUESTS[QUEST_CODES[i]].look; return null; }
  function lookDef(kind, id) { var L2 = kind === 'flame' ? flameLook(id) : kind === 'quest' ? questLookDef(id) : EARN_LOOKS[id]; return L2 ? { id: L2.id, name: L2.name, type: L2.type } : null; }
  function lookCode(kind, id) { for (var k in LOOK_CODES) if (LOOK_CODES[k][0] === kind && LOOK_CODES[k][1] === id) return k; return null; }
  function lookSrcIds(p) { return { quest: (p.questLooks || []).slice(), earn: ((p.earn && p.earn.looks) || []).slice() }; }
  /** lookSweep(w, b): from the gate, every quest / earned look not yet a wallet copy becomes one (holder = pet owner now, sitting on that pet). */
  function lookSweep(w, b) { if (!lookPickOn(b)) return; var C = w.lookCopies || (w.lookCopies = {}), LO = w.lookOwners || (w.lookOwners = {});
    /* Full-rebuild speed: the first sweep of a world checks every pet. Later sweeps check only the pets marked with lookDirty since the last sweep
     * (new pets, owner changes, wallet-look holder writes, new quest / earned looks). An unmarked pet has the same owner as in w.lookOwners and the
     * same looks as last time, so the full check would do nothing for it. Pets are taken in pet-number order, which is w.pets order. */
    var M = LSM.get(w), D = LSD ? LSD.get(w) : null, P, i, p, ks;
    if (!M || !D) { if (!M) { M = {}; LSM.set(w, M); } if (LSD) LSD.set(w, {}); P = w.pets; for (i = 0; i < P.length; i++) lookPet(C, LO, M, P[i], b); return; }
    LSD.set(w, {}); ks = Object.keys(D);
    for (i = 0; i < ks.length; i++) { p = D[ks[i]]; if (w.byId[p.id] === p) lookPet(C, LO, M, p, b); } }
  /** lookDirty(w, p): p's owner, wallet-look holder or quest / earned looks may have changed; the next lookSweep re-checks it. Call it wherever those change. */
  function lookDirty(w, p) { var D = LSD && w && p ? LSD.get(w) : null; if (D) D[p.id] = p; }
  /* Per pet: first the holder check, then the copy check (same steps, same order as the two passes this replaced; neither reads what the other writes for another pet). */
  function lookPet(C, LO, M, p, b) { var o = LO[p.id], q, e, sg;
    if (!(o === p.owner && o !== undefined)) lookHolder(C, LO, p, o); /* unchanged holder: nothing to do */
    if (p.community || p.released) return; q = p.questLooks; e = p.earn && p.earn.looks; sg = (!q || !q.length) && (!e || !e.length) ? '|' : (q ? q.join(',') : '') + '|' + (e ? e.join(',') : '');
    if (M[p.id] === sg) return; M[p.id] = sg; lookCopyAdd(C, p, b); }
  /* pet changed hands since the last sweep: wallet flame looks come off it (the seller keeps its flame tier and can place them again) */
  function lookHolder(C, LO, p, o) { if (o && o !== p.owner && carryOn(p.lastGot)) { Object.keys(C).forEach(function (k) { if (C[k].at === p.id && C[k].holder === o) C[k].holder = p.owner; }); LO[p.id] = p.owner; return; } /* sale-carry: from the gate the looks go with the pet */
    if (o && o !== p.owner && p.flameLooks && p.flameLooks.length) p.flameLooks = []; LO[p.id] = p.owner; }
  function lookCopyAdd(C, p, b) { var S = lookSrcIds(p);
    ['quest', 'earn'].forEach(function (k) { S[k].forEach(function (id) { var key = k + ':' + id + ':' + p.id; if (!C[key]) C[key] = { key: key, kind: k, id: id, src: p.id, holder: p.owner, at: p.id, since: b }; }); }); }
  var LSM = typeof WeakMap === 'function' ? new WeakMap() : { get: function () { return null; }, set: function () {} }, LSD = typeof WeakMap === 'function' ? new WeakMap() : null;
  function copyList(w) { var C = w.lookCopies; if (!C) { C = {}; w.pets.forEach(function (p) { if (p.community || p.released) return; var S = lookSrcIds(p); /* before the gate (display only): each look sits on its own pet */
      ['quest', 'earn'].forEach(function (k) { S[k].forEach(function (id) { var key = k + ':' + id + ':' + p.id; C[key] = { key: key, kind: k, id: id, src: p.id, holder: p.owner, at: p.id }; }); }); }); } return Object.keys(C).sort(function (a, z) { var A = C[a], Z = C[z]; return A.kind !== Z.kind ? (A.kind === 'quest' ? -1 : 1) : A.src !== Z.src ? A.src - Z.src : A.id < Z.id ? -1 : 1; }).map(function (k) { return C[k]; }); }
  function copyOnPet(w, c) { var q = c.at ? w.byId[c.at] : null; return !!(q && q.owner === c.holder && !q.dead && !q.released); }
  /** shownLooksPick(w, p): picker-era shownLooks: flame looks first, then wallet copies placed on this pet (holder still owns it), one per kind. */
  function shownLooksPick(w, p) { var types = {}, out = [];
    (p.flameLooks || []).forEach(function (id) { var L2 = flameLook(id); if (L2 && !types[L2.type]) { types[L2.type] = 1; out.push({ id: id, name: L2.name, type: L2.type, from: 'flame' }); } });
    copyList(w).forEach(function (c) { if (c.at !== p.id || c.holder !== p.owner) return; var L2 = lookDef(c.kind, c.id); if (L2 && !types[L2.type]) { types[L2.type] = 1; out.push({ id: c.id, name: L2.name, type: L2.type, from: c.kind, src: c.src }); } });
    return out; }
  /** ownedLooks(w, a): everything wallet a can place: flame looks of its tier (with the pets they are on) + its quest / earned copies. Display + picker. */
  function ownedLooks(w, a) { var out = [], cap = w.earlyBurner && w.earlyBurner[a] ? 3 : 1;
    flameLooksOf(w, a).forEach(function (L2) { var on = w.pets.filter(function (q) { return q.owner === a && !q.dead && !q.released && (q.flameLooks || []).indexOf(L2.id) >= 0; }).map(function (q) { return q.id; });
      out.push({ code: lookCode('flame', L2.id), kind: 'flame', id: L2.id, name: L2.name, type: L2.type, on: on, cap: cap }); });
    copyList(w).forEach(function (c) { if (c.holder !== a) return; var L2 = lookDef(c.kind, c.id); if (!L2) return;
      out.push({ code: lookCode(c.kind, c.id), kind: c.kind, id: c.id, name: L2.name, type: L2.type, src: c.src, on: copyOnPet(w, c) ? [c.at] : [], cap: 1 }); });
    return out; }
  function clearType(w, P, type, keepKind, keepId) { var off = [];
    P.flameLooks = (P.flameLooks || []).filter(function (id) { var L2 = flameLook(id); if (L2 && L2.type === type && !(keepKind === 'flame' && keepId === id)) { off.push(L2.name); return false; } return true; });
    copyList(w).forEach(function (c) { if (c.at === P.id && c.holder === P.owner && !(c.kind === keepKind && c.id === keepId)) { var L2 = lookDef(c.kind, c.id); if (L2 && L2.type === type) { c.at = 0; off.push(L2.name); } } });
    return off; }
  /** lookPick(w, P, ops, b) -> { done: [text], refused: [text] }. P already checked (owner, alive). Deterministic: ops in memo order. */
  function lookPick(w, P, ops, b) { var a = P.owner, done = [], refused = [];
    ops.forEach(function (op) { var K = LOOK_CODES[op.code], kind = K[0], id = K[1], D = lookDef(kind, id), nm = D.name + (kind === 'earn' ? ' (earned)' : kind === 'quest' ? ' (quest)' : '');
      if (kind === 'flame') {
        var has = flameLooksOf(w, a).some(function (L2) { return L2.id === id; });
        if (!op.on) { var i0 = (P.flameLooks || []).indexOf(id); if (i0 < 0) { refused.push(nm + ' is not on #' + P.id); return; } P.flameLooks.splice(i0, 1); done.push(nm + ' off'); return; }
        if (!has) { refused.push(nm + ': this wallet has not burned enough for it yet'); return; }
        if ((P.flameLooks || []).indexOf(id) >= 0) { refused.push(nm + ' is already on #' + P.id); return; }
        var cap = w.earlyBurner && w.earlyBurner[a] ? 3 : 1, onP = w.pets.filter(function (q) { return q !== P && q.owner === a && !q.dead && !q.released && (q.flameLooks || []).indexOf(id) >= 0; }), moved = '';
        if (onP.length >= cap) { if (cap > 1) { refused.push(nm + ' is already on ' + cap + ' pets (#' + onP.map(function (q) { return q.id; }).join(', #') + '); take it off one first'); return; }
          onP[0].flameLooks.splice(onP[0].flameLooks.indexOf(id), 1); moved = ' (moved from #' + onP[0].id + ')'; }
        var off = clearType(w, P, D.type, kind, id); P.flameLooks = (P.flameLooks || []).concat([id]); done.push(nm + ' on' + moved + (off.length ? ', ' + off.join(', ') + ' off' : '')); return; }
      var mine = copyList(w).filter(function (c) { return c.holder === a && c.kind === kind && c.id === id; });
      if (!mine.length) { refused.push(nm + ': this wallet does not hold that look'); return; }
      var here = mine.filter(function (c) { return c.at === P.id && copyOnPet(w, c); });
      if (!op.on) { if (!here.length) { refused.push(nm + ' is not on #' + P.id); return; } here.forEach(function (c) { c.at = 0; }); done.push(nm + ' off'); return; }
      if (here.length) { refused.push(nm + ' is already on #' + P.id); return; }
      var free = mine.filter(function (c) { return !copyOnPet(w, c); }), pick = free[0] || mine[0], from = copyOnPet(w, pick) ? ' (moved from #' + pick.at + ')' : '';
      var off2 = clearType(w, P, D.type, kind, id); pick.at = P.id; done.push(nm + ' on' + from + (off2.length ? ', ' + off2.join(', ') + ' off' : '')); });
    return { done: done, refused: refused }; }
  function lookPlan(id, ops) { var t = 'pet:look:' + id; ops.slice(0, LOOK_MAX_PAIRS).forEach(function (o) { t += ':' + o.code + ':' + (o.on ? 'on' : 'off'); });
    return { tag: t, amount: QUEST_FREE_MIN, label: 'Looks #' + id + ' (' + ops.length + ' change' + (ops.length === 1 ? '' : 's') + ')' }; }
  function lookPlans(id, ops) { var out = []; for (var i = 0; i < ops.length; i += LOOK_MAX_PAIRS) out.push(lookPlan(id, ops.slice(i, i + LOOK_MAX_PAIRS))); return out; }
  /* PET-LEVEL EARNED LOOKS (owner plan Oct 24 2026; preview branch earn-rules). Gated: nothing below the gate is touched, so every older burn
   * replays exactly as before. From the gate a pet earns looks from what it does (replayed from chain only, no randomness):
   *  - Laurels (top): 10 duel wins while Mythic (from the gate), OR a win streak of 5 duels in a row (any stage, a loss resets it).
   *  - Halo (top): 10 finished Mythic quests (any result; quests finished before the gate count).
   *  - Holo foil (foil): the pet is tied to a pet token (Proof of Pet); pets already tied at the gate get it at the gate.
   *  - Crown (top): #1 on the Power board (Vigor+Spark+Grit+Zoom+Luck, living player pets, ties lowest id) at 7 day checks in a row (7 times 144 = 1,008 blocks).
   *  - Wings (back): a Mythic kept alive for 4,032 blocks (about 4 weeks) counted from the gate or from reaching Mythic, whichever is later.
   *  - Flame aura (aura): 69,000 XCPETS burned on that pet's own actions from the gate (milestones 6,900 / 69,000 / 690,000 are recorded; the look comes at 69,000).
   *  (No Gold holo / 1-of-1 award here: owner Oct 24 2026 7:30 PM CT, raids designed separately later.)
   * Earned looks stay with the pet for good (also when it changes hands). Wallet flame tiers (FLAME_TIERS) and quest looks are unchanged and kept. */
  var ACTIVATE_EARN_BLOCK = 973002; /* tip 972996 (mempool.space, re-checked Oct 24 2026 7:41 PM CT) + 6 */
  function earnOn(b) { return ACTIVATE_EARN_BLOCK != null && b != null && b >= ACTIVATE_EARN_BLOCK; }
  var EARN = { laurelsMythicWins: 10, laurelsStreak: 5, haloQuests: 10, crownDays: 7, wingsBlocks: 4032, flameBurn: 69000, flameMilestones: [6900, 69000, 690000] };
  var EARN_LOOKS = { laurels: { id: 'laurels', name: 'Laurels', type: 'top' }, halo: { id: 'halo', name: 'Halo', type: 'top' }, 'holo-foil': { id: 'holo-foil', name: 'Holo foil', type: 'foil' },
    crown: { id: 'crown', name: 'Crown', type: 'top' }, wings: { id: 'wings', name: 'Wings', type: 'back' }, 'flame-aura': { id: 'flame-aura', name: 'Flame aura', type: 'aura' } };
  function earnRec(p) { return p.earn || (p.earn = { looks: [], mythicWins: 0, streak: 0, bestStreak: 0, burned: 0, milestones: [], log: [] }); }
  function earnGive(p, id, b, why, w) { var E = earnRec(p); if (E.looks.indexOf(id) >= 0) return false; E.looks.push(id); E.log.push({ look: id, block: b, why: why }); lookDirty(w, p); return true; } /* w: the world, so lookSweep re-checks p (pass it at every call) */
  function earnLive(p) { return p && !p.dead && !p.released && !p.community; }
  /** earnFight(w, win, los, b): called after a duel resolves (both duel kinds). */
  function earnFight(w, win, los, b) { if (!earnOn(b)) return; [win, los].forEach(function (p) { if (p && !p.community) earnRec(p); });
    if (los && los.earn) los.earn.streak = 0; if (!win || !win.earn) return; var E = win.earn; E.streak++; if (E.streak > E.bestStreak) E.bestStreak = E.streak; if (isMythic(win)) E.mythicWins++;
    if (E.mythicWins >= EARN.laurelsMythicWins) earnGive(win, 'laurels', b, EARN.laurelsMythicWins + ' Mythic duel wins', w);
    else if (E.streak >= EARN.laurelsStreak) earnGive(win, 'laurels', b, EARN.laurelsStreak + ' duel wins in a row', w); }
  /** earnBurn(w, p, amt, b): a valid burn on this pet's own action. */
  function earnBurn(w, p, amt, b) { if (!earnOn(b) || !earnLive(p) || !(amt > 0)) return; var E = earnRec(p); E.burned += amt;
    EARN.flameMilestones.forEach(function (m) { if (E.burned >= m && E.milestones.indexOf(m) < 0) E.milestones.push(m); });
    if (E.burned >= EARN.flameBurn) earnGive(p, 'flame-aura', b, EARN.flameBurn.toLocaleString('en-US') + ' XCPETS burned on this pet', w); }
  /** earnSweep(w, b): once per event block from the gate: quest/token/Mythic-time checks and the daily Power board check. */
  function earnSweep(w, b) { if (!earnOn(b)) return; var S = w.earnState || (w.earnState = { day: Math.floor(b / 144), top: null, topDays: 0 });
    if (S.lastB === b) return; S.lastB = b;
    /* Full-rebuild speed: earnPet only acts on a pet with 'halo' quests, a deed or Mythic status (earnCand). The first sweep of a world checks every
     * pet and remembers those; later sweeps check the remembered pets plus any marked by earnMark (liveAt, bindDeed, quest finish). Pet-number order = w.pets order. */
    var K = ECD ? ECD.get(w) : null, P, p, i, ks;
    if (!K) { K = {}; if (ECD) ECD.set(w, K); P = w.pets; for (i = 0; i < P.length; i++) { p = P[i]; if (earnCand(p)) K[p.id] = p; if (!earnLive(p)) continue; earnPet(w, p, b); } }
    else { ks = Object.keys(K); for (i = 0; i < ks.length; i++) { p = K[ks[i]]; if (w.byId[p.id] !== p) { delete K[ks[i]]; continue; } if (!earnLive(p)) continue; earnPet(w, p, b); } }
    earnDay(w, S, b); }
  var ECD = typeof WeakMap === 'function' ? new WeakMap() : null;
  function earnCand(p) { return !!((p.questHist && p.questHist.length >= EARN.haloQuests) || p.deed || isMythic(p)); }
  /** earnMark(w, p): p may now have halo quests, a deed or Mythic status; earnSweep keeps checking it. Call it wherever those change. */
  function earnMark(w, p) { var K = ECD && w && p ? ECD.get(w) : null; if (K && earnCand(p)) K[p.id] = p; }
  function earnPet(w, p, b) {
      if (p.questHist && p.questHist.length >= EARN.haloQuests) earnGive(p, 'halo', b, EARN.haloQuests + ' Mythic quests finished', w);
      if (p.deed) earnGive(p, 'holo-foil', b, 'tied to a pet token (Proof of Pet)', w);
      if (isMythic(p)) { var E = earnRec(p); if (E.mythicFrom == null) E.mythicFrom = b; if (b - E.mythicFrom >= EARN.wingsBlocks) earnGive(p, 'wings', b, 'Mythic alive ' + EARN.wingsBlocks.toLocaleString('en-US') + ' blocks', w); } }
  function earnDay(w, S, b) {
    var d = Math.floor(b / 144); if (d > S.day) { S.day = d; /* one Power board check per new day (state between events does not change) */
      var top = null, tp = 0; w.pets.forEach(function (p) { if (!earnLive(p)) return; var pp = petPower(p); if (!top || pp > tp || (pp === tp && p.id < top.id)) { top = p; tp = pp; } }); /* petPower once per pet (pure) */
      if (top && S.top === top.id) S.topDays++; else { S.top = top ? top.id : null; S.topDays = top ? 1 : 0; }
      if (top && S.topDays >= EARN.crownDays) earnGive(top, 'crown', b, '#1 on the Power board for ' + EARN.crownDays + ' days', w); } }
  function earnedLooks(p) { return ((p && p.earn && p.earn.looks) || []).map(function (id) { return EARN_LOOKS[id]; }).filter(Boolean); }
  /** questInfo(w, p, b): everything the pet page / My Pets need (display only). */
  function questInfo(w, p, b) { if (!p) return null; b = b == null ? w.tip : b; var q = p.quest && clock(b) < clock(p.quest.start) + (p.quest.end - p.quest.start) ? p.quest : null;
    return { on: questOn(b), away: q ? { code: q.code, name: QUESTS[q.code].name, start: q.start, end: q.end, left: q.end - b, free: !!q.free } : null, napUntil: questNap(p, b) ? p.napUntil : null,
      badges: p.questBadges || {}, progress: p.questProgress || {}, hist: p.questHist || [], looks: shownLooks(w, p), questLooks: p.questLooks || [], flameLooks: p.flameLooks || [], earnedLooks: (p.earn && p.earn.looks) || [], earn: p.earn || null,
      freeQuest: !!(p.freeQuest && !(p.questHist && p.questHist.length) && !q), mythic: isMythic(p), pob: pobOf(w, p), boost: p.questBoost || 0,
      flame: flameTierOf(w, p.owner), early: !!(w.earlyBurner && w.earlyBurner[p.owner]), burned: walletBurned(w, p.owner) }; }
  /* ===== RAIDS (owner approved boss art Oct 24 2026; design = previews/raids/design.md; PREVIEW branch raids) =====
   * Inert until ACTIVATE_RAID_BLOCK (null = off): before it a pet:raid:ID burn replays exactly as today (unknown pet: tag, community food).
   * Schedule: raid N (1, 2, ...) opens at G + (N-1) * RAID_EVERY (G = ACTIVATE_RAID_BLOCK, RAID_EVERY = 1,008 blocks, about a week) and lasts
   *   RAID_LEN = 432 blocks (about 3 days): blocks open .. open + 431.
   * Boss: picked from RAID_BOSSES by sha(hash of the opening block + 'XCPETS:raid:boss'). Event boss Lord Blockschild replaces the pick when the
   *   raid window holds a block height ending in 2140 (height % 10,000 = 2,140). Boss HP is fixed per boss (RAID_BOSSES[i].hp).
   * Attack: pet:raid:ID, owner only, burn at least RAID_MIN (69, halves with the halving like other costs). The pet must be alive, hatched
   *   (Hatchling or older), not neglected, not away on a quest, not in Cold Storage. Once per pet per chain day (144 blocks).
   *   Damage = floor(burn amount times the pet multiplier times the crit roll). Pet multiplier (hundredths) = 100 + stage bonus
   *   (Hatchling 0, Juvenile 10, Adult 20, Elder 30, Mythic 40) + tier bonus (Common 0, Uncommon 3, Rare 6, Legendary 10): 1.00 to 1.50 times.
   *   Crit roll from n = first 8 hex of sha(tx id + 'XCPETS:raid:crit') mod 100: n < 5 -> 3 times (mega crit), n < 25 -> 2 times (crit), else 1 time.
   *   Credited damage is capped at the boss HP left. The attack that takes HP to 0 is the killing blow; the raid is won at that block and later
   *   attacks in the window are rejected. If HP is above 0 after the last window block the boss escapes: no rewards.
   * Results: decided at D = kill block (or the last window block) and count from block D + 6 (RAID_CONFIRM) once the hash of D is known.
   * Rewards (won raids only): every attacking pet gets the raid badge; the top 3 pets by damage (ties: earlier first hit) and the killing-blow pet
   *   get a boss trophy; one lucky drop (a Boss Relic plus RAID_RELIC_SPINS saved Pepe Wheel spins for its owner) goes to one attacking pet picked
   *   by sha(hash of D + 'XCPETS:raid:lucky:' + raid N), weighted by credited damage (pets in first-hit order). No Gold holo. */
  var ACTIVATE_RAID_BLOCK = 973010; /* tip 973004 (mempool.space, Oct 24 2026 9:36 PM CT, at deploy) + 6 */
  var RAID_EVERY = 1008, RAID_LEN = 432, RAID_CONFIRM = 6, RAID_MIN = 69, RAID_RELIC_SPINS = 3, RAID_EVENT_END = 2140;
  var RAID_STAGE_BONUS = [0, 0, 10, 20, 30, 40], RAID_TIER_BONUS = [0, 3, 6, 10];
  /* boss display names live ONLY here (name fields); ids, art keys and HP are what the rules use */
  var RAID_BOSSES = [
    { id: 'burnschild', name: 'Baron Von Burnschild', art: 'ROTHSCHILDS', hp: 690000 },
    { id: 'moloch', name: 'Moloch', art: 'KEKVSMOLOCH', hp: 900000, champion: 'LORDKEK' },
    { id: 'nightking', name: 'Night King', art: 'NIGHTKINGPEP', hp: 600000 },
    { id: 'kekdragon', name: 'Dragonkek', art: 'DRAGONKEK', hp: 800000 },
    { id: 'harvester', name: 'Grim Reaper', art: 'REAPERPEPE', hp: 666000 },
    { id: 'frogfather', name: 'Infernal Frogfather', art: 'PEPEFROMHELL', hp: 777000 },
    { id: 'mash', name: 'The Tower of Terrors', art: 'MONSTERPEPE', hp: 999000 },
    { id: 'titan', name: 'Titan', art: 'PEPETITAN', hp: 1000000 },
    { id: 'colossus', name: 'The Grinning Colossus', art: 'PEPEGIANT', hp: 750000 },
    { id: 'bailiff', name: 'The Night Shift Grinner', art: 'NIGHTSATPEPE', hp: 420000 },
    { id: 'pyramid', name: 'The All-Seeing Kek', art: 'ILLUMINATIPE', hp: 690000 },
    { id: 'necrofrog', name: 'Necrofrog the Undying', art: 'NECROPEPE', hp: 690000 },
    { id: 'vader', name: 'Dark Pepe the Endless Coil', art: 'PEPEDARK', hp: 840000 }];
  var RAID_EVENT_BOSS = { id: 'blockschild', name: 'Lord Blockschild', art: 'DELOREANPEPE', hp: 2140000, event: true };
  /* RAID REBALANCE (owner Nov 22 2026 "up to you do whats best"; raids 1-5 all escaped, only raid 1 got hits: 7,446 of 420,000 HP).
   * LIVE from ACTIVATE_RAID_V2_BLOCK (null = off, set at deploy to tip + about 6). Only raids that OPEN at or after the gate change; every
   * earlier raid replays exactly as before. For those raids:
   *   HP = table HP / RAID_V2_DIV (20), halved again for every halving after the 3rd one (halvings counted at the opening block), at least 1,000.
   *   Chip damage: while the raid is open and the boss is alive, every valid feed, breed or hatch burn also hits the boss for RAID_CHIP_PCT (2%)
   *     of its burn amount (floor, no multiplier, no crit), credited to the burning wallet (R.chip). No new tag, no extra signature.
   *     A chip can be the killing blow (killPet null, killBy = wallet). Direct pet:raid attacks are unchanged (full damage, once per pet per day).
   *   Rewards when won (on top of badges, trophies and the lucky drop): every wallet that hit the boss (direct or chip) gets RAID_V2_SPINS saved
   *     Pepe Wheel spin(s). The lucky drop stays among directly attacking pets. */
  var ACTIVATE_RAID_V2_BLOCK = 977120; /* LIVE: Nov 22 2026 ~3:45 PM CT, server tip 977,106 + 14 (raid 6 opens 978,050 = first rebalanced raid; raid 5 stays as it was). Owner: "merge all" */
  var RAID_V2_DIV = 20, RAID_V2_BASE_HALVINGS = 3, RAID_V2_MIN_HP = 1000, RAID_CHIP_PCT = 2, RAID_V2_SPINS = 1;
  function raidV2On(b) { return ACTIVATE_RAID_V2_BLOCK != null && b != null && b >= ACTIVATE_RAID_V2_BLOCK; }
  /* RAID UPGRADE (owner Nov 23 2026: Moloch, raid 5, opened at 977,042 before the rebalance and sat at 900,000 HP with no hits). From
   * ACTIVATE_RAID_UPGRADE_BLOCK (null = off) an open, unbeaten, pre-rebalance raid switches to the rebalanced rules at the first event block
   * at or after the gate: HP becomes the rebalanced HP (damage already done still counts, at least 1 HP left), normal feed/breed/hatch burns
   * chip it, and it settles like a rebalanced raid. Before the gate nothing changes. */
  var ACTIVATE_RAID_UPGRADE_BLOCK = 977155; /* owner chose "Rebalance Moloch now" Nov 23 2026 ~10 PM CT (tip 977,144 + 11) */
  function raidUpgrade(w, b) { if (ACTIVATE_RAID_UPGRADE_BLOCK == null || b == null || b < ACTIVATE_RAID_UPGRADE_BLOCK || !w.raids) return;
    w.raids.forEach(function (R) { if (R.v2 || R.killBlock != null || R.settled || b > R.end || b < R.open) return; var B = raidBossById(R.boss), hp = raidHpV2(w, B, R.open), done = R.hp - R.left;
      R.oldHp = R.hp; R.hp = hp; R.left = Math.max(1, hp - done); R.v2 = 1; R.chip = {}; R.chipOrder = []; R.chipTotal = 0; R.upgraded = b;
      w.log.push({ block: b, tx: null, kind: 'raid', msg: B.name + ' is weakened: HP now ' + R.left.toLocaleString('en-US') + ' and every feed, breed and hatch chips it', raid: R.n }); }); }
  function raidHpAt(w, B, open) { if (!raidV2On(open)) return B.hp; return raidHpV2(w, B, open); }
  function raidHpV2(w, B, open) { var h = 0; try { h = halvingBlocks(w).filter(function (x) { return x <= open; }).length; } catch (e) { h = RAID_V2_BASE_HALVINGS; }
    return Math.max(RAID_V2_MIN_HP, Math.floor(B.hp / RAID_V2_DIV / Math.pow(2, Math.max(0, h - RAID_V2_BASE_HALVINGS)))); }
  function raidChip(w, r, res, amt) { if (!res || !(raidV2On(r.block_index) || (ACTIVATE_RAID_UPGRADE_BLOCK != null && r.block_index >= ACTIVATE_RAID_UPGRADE_BLOCK)) || !(res.kind === 'feed' || res.kind === 'breed' || res.kind === 'hatch')) return;
    var b = r.block_index, R = raidCur(w, b); if (!R || !R.v2 || R.killBlock != null || b < R.open) return;
    var dmg = Math.floor(Number(amt) * RAID_CHIP_PCT / 100); if (!(dmg >= 1)) return; var hit = Math.min(dmg, R.left);
    if (R.chip[r.source] == null) { R.chip[r.source] = 0; R.chipOrder.push(r.source); } R.chip[r.source] += hit; R.chipTotal += hit; R.left -= hit;
    if (R.left <= 0) { var B = raidBossById(R.boss); R.killBlock = b; R.killPet = null; R.killTx = r.tx_hash; R.killBy = r.source;
      w.log.push({ block: b, tx: r.tx_hash, kind: 'raid', msg: 'a ' + res.kind + ' burn landed the KILLING BLOW: ' + B.name + ' is defeated by the community!', raid: R.n, chip: hit }); } }
  /* ===== SEASONS (owner Nov 22 2026 "up to you do whats best"; design = Claude Doc "XCPETS Seasons: design") =====
   * LIVE from ACTIVATE_SEASONS_BLOCK (null = off, set at deploy to tip + about 6). Before it pet:hatchs is an unknown tag (community food),
   * exactly as before, and nothing else changes. A season is SEASON_LEN = 4,032 blocks from its start in SEASON_TABLE (starts sit on raid
   * openings, so each season holds 4 raids). Seasons that start before the gate never run.
   * Season egg: pet:hatchs or pet:hatchs:N (N = 1-10), N times the hatch cost (halvings / Fire Sale apply like every hatch), only while a season
   *   runs. SEASON_EGG_SUPPLY (690) per season, SEASON_WALLET_CAP (69) per wallet per season. A burn fills as many eggs as supply and the wallet
   *   cap allow (the rest of the burn is spent, like any overpay); none left = rejected. Each egg is a NORMAL pet (normal hatch roll) that also
   *   carries the season trait (p.season = season number). 1 in SEASON_LEGEND_ODDS (690) eggs gets the season legend look (p.seasonLegend).
   * Trait inheritance: from the gate, an egg bred from a parent with a season trait carries it 1 time in SEASON_TRAIT_ODDS (7)
   *   (sha(hash + tx + 'XCPETS:season:trait')); parent A's trait first.
   * Season points (no new tag): during a season every accepted game burn by a wallet earns, per chain day: 10 for the first burn that day,
   *   5 per breed, 5 per season egg, 1 per other hatched egg, 20 for the first raid hit per raid. At most SEASON_DAY_CAP (50) per wallet per day.
   * Rewards at the end block + 6 once the end block hash is known: tiers by points (Bronze 100: badge; Silver 400: + 3 saved spins;
   *   Gold 800: + season trophy; Diamond Hands 1,200: + one free season egg, outside the supply). Top 3 wallets by points (ties: earlier
   *   first point) are the season champions. */
  var ACTIVATE_SEASONS_BLOCK = 979058; /* Season 1 (Kekmas in Cold Storage) opens here, about Dec 6 2026. Nothing changes before this block. */
  var SEASON_LEN = 4032, SEASON_EGG_SUPPLY = 690, SEASON_WALLET_CAP = 69, SEASON_LEGEND_ODDS = 690, SEASON_TRAIT_ODDS = 7, SEASON_DAY_CAP = 50, SEASON_CONFIRM = 6;
  var SEASON_TIERS = [100, 400, 800, 1200], SEASON_TIER_NAMES = ['', 'Bronze', 'Silver', 'Gold', 'Diamond Hands'], SEASON_SILVER_SPINS = 3;
  var SEASON_PTS = { day: 10, breed: 5, seasonEgg: 5, egg: 1, raid: 20 };
  var SEASON_TABLE = [{ n: 1, id: 'kekmas', start: 979058 }, { n: 2, id: 'rug', start: 983090 }, { n: 3, id: 'laser', start: 987122 }, { n: 4, id: 'spam', start: 991154 }];
  function seasonsOn(b) { return ACTIVATE_SEASONS_BLOCK != null && b != null && b >= ACTIVATE_SEASONS_BLOCK; }
  function seasonAt(b) { if (!seasonsOn(b)) return null; for (var i = 0; i < SEASON_TABLE.length; i++) { var S = SEASON_TABLE[i]; if (S.start >= ACTIVATE_SEASONS_BLOCK && b >= S.start && b < S.start + SEASON_LEN) return S; } return null; }
  function seasonRec(w, S) { w.seasons = w.seasons || {}; return w.seasons[S.n] || (w.seasons[S.n] = { n: S.n, id: S.id, start: S.start, end: S.start + SEASON_LEN - 1, sold: 0, bought: {}, legends: [], pts: {}, order: [], daily: {}, seenDay: {}, raids: {}, settled: false }); }
  function seasonRoll(seed, mod) { return parseInt(sha(seed).slice(0, 8), 16) % mod === 0; }
  function seasonInherit(A, B, kid, bh, tx, b) { if (!seasonsOn(b) || !kid) return; var P = A && A.season ? A : B && B.season ? B : null; if (!P) return;
    if (seasonRoll(bh + tx + 'XCPETS:season:trait', SEASON_TRAIT_ODDS)) { kid.season = P.season; kid.seasonFrom = P.id; } }
  function seasonPoints(w, r, res, eggs) { var b = r.block_index, S = seasonAt(b); if (!S || !res || res.kind === 'rejected' || res.kind === 'plain') return;
    var Z = seasonRec(w, S), a = r.source, k = a + ':' + day(b), used = Z.daily[k] || 0, pts = 0; if (used >= SEASON_DAY_CAP) return;
    if (!Z.seenDay[k]) { Z.seenDay[k] = 1; pts += SEASON_PTS.day; }
    if (res.kind === 'breed') pts += SEASON_PTS.breed; else if (res.kind === 'hatch') pts += res.seasonEggs ? SEASON_PTS.seasonEgg * res.seasonEggs : Math.max(0, eggs) * SEASON_PTS.egg;
    else if (res.kind === 'raid' && res.raid != null && !Z.raids[a + ':' + res.raid]) { Z.raids[a + ':' + res.raid] = 1; pts += SEASON_PTS.raid; }
    pts = Math.min(pts, SEASON_DAY_CAP - used); if (pts <= 0) return; Z.daily[k] = used + pts; if (Z.pts[a] == null) { Z.pts[a] = 0; Z.order.push(a); } Z.pts[a] += pts; }
  function seasonTier(pts) { for (var i = SEASON_TIERS.length; i > 0; i--) if (pts >= SEASON_TIERS[i - 1]) return i; return 0; }
  function seasonRank(Z) { return Z.order.slice().sort(function (x, y) { return (Z.pts[y] - Z.pts[x]) || (Z.order.indexOf(x) - Z.order.indexOf(y)); }); }
  function seasonSweep(w, b, hashes) { if (!seasonsOn(b) || !w.seasons) return; Object.keys(w.seasons).forEach(function (key) { var Z = w.seasons[key]; if (Z.settled || b < Z.end + SEASON_CONFIRM) return;
      var h = hashes && hashes[Z.end]; if (!h) return; var at = Z.end + SEASON_CONFIRM, rk = seasonRank(Z); Z.settled = true; Z.decided = at; Z.tiers = {}; Z.trophies = []; Z.freeEggs = [];
      Z.order.forEach(function (a) { var t = seasonTier(Z.pts[a]); if (!t) return; Z.tiers[a] = t;
        if (t >= 2 && spinsOn(at)) earnSpin(w, a, at, 'season:' + Z.n + ':' + a, 'season', SEASON_SILVER_SPINS);
        if (t >= 3) Z.trophies.push(a);
        if (t >= 4) { var ft = sha('XCPETS:season:gift:' + Z.n + ':' + a), fp = mk(w, a, noBornShades(hatchArt(h, ft, at)), at, bornCare(at), ft); fp.season = Z.n; fp.seasonGift = 1; Z.freeEggs.push(fp.id); } });
      Z.champions = rk.slice(0, 3);
      w.log.push({ block: at, tx: 'season:' + Z.n, kind: 'season', msg: 'Season ' + Z.n + ' is over: ' + Z.order.length + ' wallet' + (Z.order.length === 1 ? '' : 's') + ' played, ' + Object.keys(Z.tiers).length + ' reached a reward tier, ' + Z.sold + ' season eggs hatched' + (Z.champions.length ? ' · champions: ' + Z.champions.length : ''), season: Z.n }); }); }
  /** seasonInfo(w, b, me): display only. The season running at b (else the next one in the table), its supply and the leaderboard. */
  function seasonInfo(w, b, me) { var S = seasonAt(b), next = null; if (!S) for (var i = 0; i < SEASON_TABLE.length; i++) { if (SEASON_TABLE[i].start > b && (ACTIVATE_SEASONS_BLOCK == null || SEASON_TABLE[i].start >= ACTIVATE_SEASONS_BLOCK)) { next = SEASON_TABLE[i]; break; } }
    var Z = S && w && w.seasons ? w.seasons[S.n] : null, rk = Z ? seasonRank(Z) : [], mp = Z && me ? Z.pts[me] || 0 : 0;
    return { on: seasonsOn(b), gate: ACTIVATE_SEASONS_BLOCK, season: S ? { n: S.n, id: S.id, start: S.start, end: S.start + SEASON_LEN - 1, left: S.start + SEASON_LEN - b } : null, next: next ? { n: next.n, id: next.id, start: next.start, in: next.start - b } : null,
      supply: SEASON_EGG_SUPPLY, sold: Z ? Z.sold : 0, eggsLeft: SEASON_EGG_SUPPLY - (Z ? Z.sold : 0), walletCap: SEASON_WALLET_CAP, mineBought: Z && me ? Z.bought[me] || 0 : 0, legends: Z ? Z.legends.slice() : [],
      me: me ? { pts: mp, tier: seasonTier(mp), tierName: SEASON_TIER_NAMES[seasonTier(mp)], next: SEASON_TIERS[seasonTier(mp)] || null, today: Z ? Z.daily[me + ':' + day(b)] || 0 : 0 } : null,
      board: rk.slice(0, 25).map(function (a, i2) { return { rank: i2 + 1, addr: a, pts: Z.pts[a], tier: seasonTier(Z.pts[a]) }; }), tiers: SEASON_TIERS.slice(), tierNames: SEASON_TIER_NAMES.slice(), dayCap: SEASON_DAY_CAP }; }
  function seasonPlan(w, b, n) { n = Math.max(1, Math.min(10, n | 0 || 1)); return { tag: n === 1 ? 'pet:hatchs' : 'pet:hatchs:' + n, amount: costAt(w, COSTS.hatch * n, b), label: n + ' season egg' + (n === 1 ? '' : 's') }; }
  function raidOn(b) { return ACTIVATE_RAID_BLOCK != null && b != null && b >= ACTIVATE_RAID_BLOCK; }
  function raidBossById(id) { return id === RAID_EVENT_BOSS.id ? RAID_EVENT_BOSS : RAID_BOSSES.filter(function (x) { return x.id === id; })[0] || null; }
  function raidOpenOf(n) { return ACTIVATE_RAID_BLOCK + (n - 1) * RAID_EVERY; }
  /** raidNoAt(b): the raid number whose schedule slot holds b (window or the quiet gap after it), or 0 before the gate */
  function raidNoAt(b) { return raidOn(b) ? Math.floor((b - ACTIVATE_RAID_BLOCK) / RAID_EVERY) + 1 : 0; }
  function raidEventAt(open) { return ((RAID_EVENT_END - open % 10000) + 10000) % 10000 < RAID_LEN; }
  function raidBossFor(open, hash) { if (raidEventAt(open)) return RAID_EVENT_BOSS; return RAID_BOSSES[parseInt(sha(hash + 'XCPETS:raid:boss').slice(0, 8), 16) % RAID_BOSSES.length]; }
  function raidMult(p) { return 100 + (RAID_STAGE_BONUS[p.stage] || 0) + (RAID_TIER_BONUS[p.tier] || 0); }
  function raidCrit(tx) { var n = parseInt(sha(tx + 'XCPETS:raid:crit').slice(0, 8), 16) % 100; return n < 5 ? 3 : n < 25 ? 2 : 1; }
  function raidDamage(amt, p, tx) { return Math.floor(Number(amt) * raidMult(p) * raidCrit(tx) / 100); }
  /** raidSweep(w, b, hashes): open every raid whose opening block is <= b and whose opening hash is known (display + attack state; chain-only). */
  function raidSweep(w, b, hashes) { if (!raidOn(b)) return; w.raids = w.raids || []; var n = raidNoAt(b);
    for (var k = (w.raids.length ? w.raids[w.raids.length - 1].n + 1 : 1); k <= n; k++) { var open = raidOpenOf(k), h = hashes && hashes[open]; if (!h) break;
      var B = raidBossFor(open, h), hp = raidHpAt(w, B, open), NR = { n: k, open: open, end: open + RAID_LEN - 1, boss: B.id, hp: hp, left: hp, dmg: {}, order: [], hits: [], days: {}, killBlock: null, killPet: null, killTx: null, decided: null, settled: false, result: null };
      if (raidV2On(open)) { NR.v2 = 1; NR.chip = {}; NR.chipOrder = []; NR.chipTotal = 0; } w.raids.push(NR); } raidUpgrade(w, b); }
  function raidCur(w, b) { var n = raidNoAt(b), R = (w.raids || []).filter(function (x) { return x.n === n; })[0]; return R && b <= R.end ? R : null; }
  function raidWhy(w, p, src, amt, b) { var R = raidCur(w, b); if (!R) return raidOn(b) && raidNoAt(b) && !(w.raids || []).some(function (x) { return x.n === raidNoAt(b); }) && b <= raidOpenOf(raidNoAt(b)) + RAID_LEN - 1 ? 'block hash pending' : 'no raid is open right now (next raid opens at block ' + raidOpenOf(raidNoAt(b) + 1) + ')';
    if (R.killBlock != null) return R.boss && raidBossById(R.boss).name + ' is already defeated';
    var f = petFree(w, p, src, b); if (f) return f; if (p.stage < 1) return 'eggs cannot raid'; if (p.neglected) return 'neglected pets cannot raid';
    var qz = questBusyWhy(p, b); if (qz) return qz; if (R.days[p.id + ':' + day(b)]) return 'already attacked this chain day';
    if (below(w, amt, RAID_MIN, b)) return 'below raid minimum ' + costAt(w, RAID_MIN, b); return null; }
  function raidAttack(w, r, P, amt, L) { var b = r.block_index, R = raidCur(w, b), mult = raidMult(P), crit = raidCrit(r.tx_hash), dmg = Math.floor(Number(amt) * mult * crit / 100), hit = Math.min(dmg, R.left), B = raidBossById(R.boss);
    R.days[P.id + ':' + day(b)] = 1; if (R.dmg[P.id] == null) { R.dmg[P.id] = 0; R.order.push(P.id); } R.dmg[P.id] += hit; R.left -= hit;
    R.hits.push({ block: b, tx: r.tx_hash, petId: P.id, owner: r.source, amount: amt, mult: mult, crit: crit, dmg: dmg, hit: hit });
    if (R.left <= 0) { R.killBlock = b; R.killPet = P.id; R.killTx = r.tx_hash; }
    return L(r, 'raid', '#' + P.id + ' hit ' + B.name + ' for ' + hit.toLocaleString('en-US') + ' (burn ' + amt + ' times ' + (mult / 100).toFixed(2) + (crit > 1 ? ' times ' + crit + (crit === 3 ? ' MEGA CRIT' : ' CRIT') : '') + ')' + (R.killBlock === b && R.killPet === P.id ? ': KILLING BLOW, ' + B.name + ' is defeated!' : ', HP left ' + R.left.toLocaleString('en-US')), { petId: P.id, raid: R.n }); }
  function raidRank(R) { return R.order.slice().sort(function (a, b) { return (R.dmg[b] - R.dmg[a]) || (R.order.indexOf(a) - R.order.indexOf(b)); }); }
  /** raidSettle(w, b, hashes, L): results count at D + RAID_CONFIRM (D = kill block, else the last window block) once hashes[D] is known. */
  function raidSettle(w, b, hashes, L) { if (!raidOn(b) || !w.raids) return;
    w.raids.forEach(function (R) { if (R.settled) return; var D = R.killBlock != null ? R.killBlock : R.end; if (b < D + RAID_CONFIRM) return; if (R.killBlock == null) { R.settled = true; R.decided = D; R.result = 'escaped'; return; }
      var h = hashes && hashes[D]; if (!h) return; R.settled = true; R.decided = D; R.result = 'won'; var B = raidBossById(R.boss), at = D + RAID_CONFIRM, rk = raidRank(R), tag = { raid: R.n, boss: R.boss, block: at };
      function P(id) { var p = w.byId[id]; return p; }
      R.order.forEach(function (id) { var p = P(id); if (!p) return; (p.raidBadges = p.raidBadges || []).push(Object.assign({ dmg: R.dmg[id] }, tag)); });
      rk.slice(0, 3).forEach(function (id, i) { var p = P(id); if (p) (p.raidTrophies = p.raidTrophies || []).push(Object.assign({ kind: 'top' + (i + 1) }, tag)); });
      var kp = P(R.killPet); if (kp) (kp.raidTrophies = kp.raidTrophies || []).push(Object.assign({ kind: 'kill' }, tag));
      var tot = R.order.reduce(function (a, id) { return a + R.dmg[id]; }, 0), lucky = null;
      if (tot > 0) { var x = parseInt(sha(h + 'XCPETS:raid:lucky:' + R.n).slice(0, 12), 16) % tot; for (var i = 0; i < R.order.length; i++) { x -= R.dmg[R.order[i]]; if (x < 0) { lucky = R.order[i]; break; } } }
      R.lucky = lucky; var lp = P(lucky); if (lp) { (lp.raidRelics = lp.raidRelics || []).push(tag); if (spinsOn(at)) earnSpin(w, lp.owner, at, 'raid:' + R.n, 'raid', RAID_RELIC_SPINS); }
      R.top = rk.slice(0, 3);
      if (R.v2) { var wl = [], ws = {}; R.hits.forEach(function (x) { if (x.owner && !ws[x.owner]) { ws[x.owner] = 1; wl.push(x.owner); } }); R.chipOrder.forEach(function (a) { if (!ws[a]) { ws[a] = 1; wl.push(a); } });
        R.spinWallets = wl.length; if (spinsOn(at)) wl.forEach(function (a) { earnSpin(w, a, at, 'raid:' + R.n + ':' + a, 'raid', RAID_V2_SPINS); });
        w.log.push({ block: at, tx: 'raid:' + R.n, kind: 'raid', msg: 'Raid ' + R.n + ': ' + B.name + ' defeated by ' + wl.length + ' wallet' + (wl.length === 1 ? '' : 's') + (R.order.length ? ' · top #' + R.top.join(', #') : '') + (R.killPet != null ? ' · killing blow #' + R.killPet : ' · killing blow: a community burn') + (lucky != null ? ' · lucky drop #' + lucky : '') + ' · ' + RAID_V2_SPINS + ' saved spin each', petId: R.killPet, raid: R.n }); return; }
      w.log.push({ block: at, tx: 'raid:' + R.n, kind: 'raid', msg: 'Raid ' + R.n + ': ' + B.name + ' defeated by ' + R.order.length + ' pet' + (R.order.length === 1 ? '' : 's') + ' · top #' + R.top.join(', #') + ' · killing blow #' + R.killPet + (lucky != null ? ' · lucky drop #' + lucky : ''), petId: R.killPet, raid: R.n }); }); }
  /** raidInfo(w, b): the raid to show at block b (the open one, else the latest), with its leaderboard, plus the schedule. Display only. */
  function raidInfo(w, b) { var on = raidOn(b), list = (w && w.raids) || [], R = raidCur(w || {}, b) || list[list.length - 1] || null, n = raidNoAt(b);
    var nextOpen = on ? (R && R.n === n && b <= R.end ? raidOpenOf(n + 1) : (b < raidOpenOf(n) + RAID_LEN ? raidOpenOf(n) : raidOpenOf(n + 1))) : ACTIVATE_RAID_BLOCK;
    if (!R) return { on: on, gate: ACTIVATE_RAID_BLOCK, raid: null, nextOpen: nextOpen, past: [] };
    var B = raidBossById(R.boss), rk = raidRank(R), live = b >= R.open && b <= R.end && R.killBlock == null, D = R.killBlock != null ? R.killBlock : R.end;
    return { on: on, gate: ACTIVATE_RAID_BLOCK, nextOpen: nextOpen, raid: { n: R.n, open: R.open, end: R.end, boss: B, hp: R.hp, left: R.left, live: live, killBlock: R.killBlock, killPet: R.killPet, settled: R.settled, result: R.result,
      countsAt: D + RAID_CONFIRM, lucky: R.lucky != null ? R.lucky : null, hits: R.hits.slice(), v2: !!R.v2, chipTotal: R.chipTotal || 0, chipWallets: R.chipOrder ? R.chipOrder.length : 0, killBy: R.killBy || null, spinWallets: R.spinWallets || 0, board: rk.map(function (id, i) { var p = w.byId[id]; return { rank: i + 1, petId: id, owner: p ? p.owner : null, name: p ? p.name : '', dmg: R.dmg[id], hits: R.hits.filter(function (x) { return x.petId === id; }).length }; }) },
      past: list.filter(function (x) { return x !== R; }).slice(-5).reverse().map(function (x) { return { n: x.n, boss: raidBossById(x.boss), result: x.result || (x.killBlock != null ? 'won' : 'open'), killPet: x.killPet }; }) }; }
  function raidPlan(id, w, b, amt) { var a = Math.max(Number(amt) || 0, costAt(w, RAID_MIN, b)); return { tag: 'pet:raid:' + id, amount: a, label: 'Raid attack #' + id }; }
  // ---------------------------------------------------------------- CEMETERY LOOP (owner approved Oct 29 2026, CEMETERY_LOOP_2026-10-29.md)
  /* ONE gate for every cemetery rule: raise / seance / pledge pools, zombies (power, hunger, feral, crumble), zombie meals, the 2% battle steal both
   * ways, hunts and the Resurrection. Below the gate every new tag is an unknown tag (community food) and nothing else changes, so replay is SAME.
   * Set at deploy to tip + about 6. Randomness only from block hash + tx id. Feral and crumble are worked out from block numbers (no burn needed).
   * OWNER TEST: until CEMETERY_PUBLIC_BLOCK is set, raising (seance / pledge / raise) is allowed only for grave #CEM_OWNER_GRAVE and only by
   * CEM_OWNER_ADDR. Flip it off for public launch by setting CEMETERY_PUBLIC_BLOCK to tip + about 6 (a block, so the test history replays the same). */
  var ACTIVATE_CEMETERY_LOOP_BLOCK = 973772; // owner-test go-live 2026-10-29 10:09 PM CT: Bitcoin tip 973766 (mempool.space + blockstream.info) + 6
  var CEMETERY_PUBLIC_BLOCK = 973933;      // PUBLIC launch (owner 'Yes' Oct 30 2026 11:07 PM CT): Bitcoin tip 973927 (mempool.space + blockstream.info, 11:09 PM CT) + 6, about midnight CT Oct 31. Before it: OWNER TEST mode (grave #2, owner wallet only)
  var CEM_OWNER_ADDR = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4', CEM_OWNER_GRAVE = 2;
  var ACTIVATE_RESURRECT_RETIE_BLOCK = 973859; // resurrect-retie: live from block 973859 (BTC tip 973849 + 10 at deploy, Oct 30 2026). From it, a successful Resurrection unties any token still tied to the pet (keepsake); the pet stays with the resurrecting owner, who ties a new token with pet:deed
  var CEM_HW_FROM = 973935, CEM_HW_TO = 975670;  /* Halloween window (Oct 31 to Nov 11, by block) */
  var CEM_COSTS = { pledge: 69, raise: 135, zmeal: 69, rpl: 69, resurrect: 690 }; /* base XCPETS; halvings + Fire Sales via costAt / below */
  var CEM_FERAL_BLOCKS = 432, CEM_CRUMBLE_BLOCKS = 432, CEM_POOL_BLOCKS = BLOCKS_PER_DAY;
  /* SEANCE ALWAYS RAISES (owner approved Nov 1 2026 1:40 AM CT [pt2553u] "Yes live do that. It seems less confusing"): from ACTIVATE_SEANCE_RAISES_BLOCK
   * every valid seance raises the pet FOR THE WALLET THAT HOLDS IT. No seance is ever turned into a pledge and pledging to a shared pool is gone:
   *  - pet:alt / pet:altg / pet:ar (the first burns of a multi-burn seance) are SEANCE PARTS: the sender's own pieces, held only for that same
   *    wallet's seance on that grave (log kind 'spart'). They never count for another wallet. Held for 144 blocks after the latest part.
   *  - pet:seance / pet:sr raises at the END of its block with the sender's own parts plus its own pets and gear, whatever the order of the txs in
   *    that block (a seance that lands before its own parts still gets them). The zombie is the sender's. Other wallets' pieces are handed back.
   *  - pet:raise = finish your own seance with the pieces you already hold (the raise fee only).
   *  - a second wallet's seance or part on the same grave in the same block, after a seance there, is rejected (nothing used): the first seance wins.
   *  - a raise that fails (minimum offering, no living pet) rejects the seance: nothing is used up and the sender's pieces are handed back.
   *  - pieces held with no seance for 144 blocks are all handed back (no auto-raise for someone else).
   *  OPEN POOLS from before the gate keep their old ending: at closesAt the top giver (old pledges only) raises it, raised together, as before.
   *  A seance on such a pool after the gate raises it for the seancer with the seancer's own pieces only; the other wallets' old pledges are
   *  handed back untouched (no one's pets ever power someone else's zombie). Below the gate nothing changes, so replay is SAME. */
  var ACTIVATE_SEANCE_RAISES_BLOCK = 974100; /* Nov 1 2026 ~1:03 AM CST: Counterparty tip 974094 (api.counterparty.io:4000 via tools/lib/xcp-api.js; mempool.space + blockstream.info agree) + 6 */
  function seanceOn(b) { return ACTIVATE_SEANCE_RAISES_BLOCK != null && b >= ACTIVATE_SEANCE_RAISES_BLOCK; }
  var CEM_PET_SHARE = [0.03, 0.07, 0.14, 0.25], CEM_GEAR_SHARE = [0.01, 0.025, 0.05, 0.10], CEM_MEAL_SHARE = [0.02, 0.05, 0.12, 0.25];
  var CEM_GRAVE_FACTOR = [1.0, 0.8, 0.6, 0.4], CEM_RIPE = 1.5, CEM_HW_MULT = 1.5, CEM_AGE_STEP = 0.05, CEM_AGE_FLOOR = 0.5, CEM_SHARE_MAX = 0.95;
  var CEM_CAP = 3, CEM_CAP_RES = 4, CEM_STEAL = 0.02, CEM_PET_GAIN_LIMIT = 0.20;
  var CEM_POINTS = [1, 3, 10, 33], CEM_RES_MIN = 25, CEM_RES_BASE = 0.05, CEM_RES_SPAN = 0.60, CEM_RES_TOP = 0.65, CEM_RES_HW_PTS = 10, CEM_RES_HW_TOP = 0.75;
  var CEM_STATS = ['vigor', 'spark', 'grit', 'zoom', 'luck'], CEM_MILESTONES = [{ at: 1.5, name: 'Shambler' }, { at: 2, name: 'Ghoul' }, { at: 2.5, name: 'Revenant' }, { at: 2.8, name: 'Dread' }];
  /* resurrected-breed-only (owner idea Oct 31 2026 6:08 AM CT): from ACTIVATE_RES_BREED_ONLY_BLOCK a resurrected pet (p.resurrected, set by a successful
   * Resurrection) breeds ONLY with another resurrected pet; a pair where exactly one parent is resurrected is rejected (pet:breed and Rug Me).
   * null = OFF (branch); set to tip + 6 or more at deploy so every earlier burn replays the same. */
  var ACTIVATE_RES_BREED_ONLY_BLOCK = 973982; // LIVE (owner 'Yeah live' Oct 31 2026 7:52 AM CT): Bitcoin tip 973976 (mempool.space + blockstream.info, 7:53 AM CT) + 6, about 8:55 AM CT
  var RES_BREED_WHY = 'resurrected pets only breed with other resurrected pets';
  function resBreedOn(b) { return ACTIVATE_RES_BREED_ONLY_BLOCK != null && b != null && Number(b) >= ACTIVATE_RES_BREED_ONLY_BLOCK; }
  function isRes(p) { return !!(p && p.resurrected); }
  function resPairWhy(A, B, b) { if (!A || !B || !resBreedOn(b)) return null; return isRes(A) !== isRes(B) ? RES_BREED_WHY : null; }
  /* God (display only, owner Oct 31 2026 6:09 AM CT): a resurrected pet shows the tier name 'God' wherever a tier name shows. Stats, tier index and rules math unchanged. */
  var GOD_LABEL = 'God', GOD_PLURAL = 'Gods';
  function tierLabelOf(p) { return p && p.mythicGod ? 'Mythic God' : isRes(p) ? GOD_LABEL : TIER_LABELS[p && p.tier] || ''; }
  /* God stage name (display only, owner Oct 31 2026 7:07 AM CT): a God at the top growth stage shows 'God' instead of 'Mythic'. p.stage and p.stageName are unchanged. */
  function stageLabelOf(p) { if (!p) return ''; if (p.mythicGod) return 'Mythic God'; return isRes(p) && p.stage === 5 ? GOD_LABEL : p.stageName || STAGE_NAMES[p.stage] || ''; }
  /* God-born (display only, owner Oct 31 2026 7:07 AM CT): a baby bred from two parents that were both already resurrected (Gods) at its hatch block.
   * Derived read-only from the replayed world (parents + resurrected.block); never stored on the pet, no stat or rules effect. */
  var GOD_BORN_LABEL = 'God-born';
  function godBornOf(w, p) { if (!w || !w.byId || !p || !p.parents || p.parents.length !== 2) return false;
    return p.parents.every(function (id) { var q = w.byId[id]; return !!(q && q.resurrected && q.resurrected.block != null && q.resurrected.block <= p.hatchBlock); }); }
  function retieOn(b) { return ACTIVATE_RESURRECT_RETIE_BLOCK != null && b != null && Number(b) >= ACTIVATE_RESURRECT_RETIE_BLOCK; }
  function cemOn(b) { return ACTIVATE_CEMETERY_LOOP_BLOCK != null && b != null && b >= ACTIVATE_CEMETERY_LOOP_BLOCK; }
  function cemPublic(b) { return CEMETERY_PUBLIC_BLOCK != null && b != null && b >= CEMETERY_PUBLIC_BLOCK; }
  function cemHw(b) { return b != null && b >= CEM_HW_FROM && b <= CEM_HW_TO; }
  function cemRaiseBase(b) { return b > CEM_HW_TO ? CEM_COSTS.raise * 2 : CEM_COSTS.raise; } /* the raise is 2 times after the Halloween window */
  function cemBase(kind, b) { return kind === 'raise' ? cemRaiseBase(b) : kind === 'seance' ? CEM_COSTS.pledge + cemRaiseBase(b) : kind === 'hunt' ? COSTS.fight : CEM_COSTS[kind]; }
  function cemCost(w, kind, b) { return costAt(w, cemBase(kind, b), b); }
  /* CEMETERY RUNS (owner standing rule Oct 31 2026: "everything should always be as few burns as technically possible"). The list tags above
   * (pet:alt / pet:seance / pet:zfeed / pet:rpl:ID:A.B.C, or the 5-per-character masks) fit only 4-6 scattered pets in 34 bytes, so a big
   * offering took dozens of burns (GMONEY Oct 31: 24 burns). The run form names the pets by their place in the signer's list, exactly like
   * pet:fr feed runs:  pet:ar:G:AA:RUNS (altar pledge) · pet:sr:G:AA:RUNS (seance) · pet:zr:Z:AA:RUNS (zombie meal) · pet:rr:Z:AA:RUNS
   * (Resurrection pledge). G / Z = grave or zombie pet number in base 32; AA = anchor block % 1024 in 2 base-32 characters (frAnchor);
   * RUNS = frVar skip, take, skip, take... over refList(w, signer, A, b). A taken place whose pet at the burn's block is the grave / zombie
   * itself, a zombie, a Mythic, dead or released is passed over (it could never be offered); every other taken pet goes to cemHandle exactly
   * as if it had been listed by number, so the same checks apply (a pet in Cold Storage, on a quest, in a fight, in the shop, pledged elsewhere
   * or no longer yours rejects the whole burn, nothing used up). Priced PER PET (see cemRunsBase). Before ACTIVATE_CEM_RUNS_BLOCK the
   * four tags are unknown pet: tags (community food), exactly as before. */
  var ACTIVATE_CEM_RUNS_BLOCK = 974003; // deploy Oct 31 2026 ~11:33 CT: tip 973997 (api.counterparty.io via xcp-api tunnel) + 6, priced per pet (owner approved [pt2430u])
  function cemRunsOn(b) { return ACTIVATE_CEM_RUNS_BLOCK != null && b != null && b >= ACTIVATE_CEM_RUNS_BLOCK && cemOn(b); }
  var CEM_RUN_KIND = { ZR: 'zfeed', AR: 'alt', SR: 'seance', RR: 'rpl' }, CEM_RUN_CODE = { zfeed: 'zr', alt: 'ar', pledge: 'ar', seance: 'sr', rpl: 'rr' };
  /* PER PET PRICE (owner approved Oct 31 2026 [pt2430u] "Cost per pet. As few burns as possible"): a run burn costs what its pets would cost one by one:
   * ar (altar pledge) = pets x pledge, zr (zombie meal) = pets x zombie meal, rr (Resurrection pledge) = pets x Resurrection pledge,
   * sr (seance) = the raise + pets x pledge (a seance of 1 pet = today's seance price). Halvings / Fire Sales apply to the whole sum (costAt).
   * Pets = the pets the tag resolves to at the burn's block (places passed over are free). A run burn below that is REJECTED, the same way any
   * cemetery burn below cost is rejected today (nothing used up, XCPETS stay burned); paying more is accepted, as everywhere. List / mask
   * tags (pet:alt / seance / zfeed / zfm / rpl) keep their flat per-burn price. */
  function cemRunsBase(kind, n, b) { n = Math.max(1, n | 0); return kind === 'seance' ? cemRaiseBase(b) + n * CEM_COSTS.pledge : kind === 'zfeed' ? n * CEM_COSTS.zmeal : kind === 'rpl' ? n * CEM_COSTS.rpl : n * CEM_COSTS.pledge; }
  function cemRunsCost(w, kind, n, b) { return costAt(w, cemRunsBase(kind, n, b), b); }
  /* cemPetAmount(w, plan, b): send-side only (the UI), NOT used by replay. From the runs gate the site prices EVERY cemetery pet burn per pet, list and
   * mask forms too (pet:alt / seance / zfeed / zfm / rpl), so it can always send the fewest burns at the same per-pet total. The rules still accept
   * the flat price on list/mask tags (paying more is always accepted), so nothing sent before stops working. Gear pledges keep their flat fee. */
  function cemPetAmount(w, plan, b) { if (!plan || !plan.tag || !cemRunsOn(b)) return plan; var t = parseTag(plan.tag); if (!t || !/^(alt|seance|zfeed|rpl)$/.test(t.action) || !t.ids || !t.ids.length) return plan;
    var c = cemRunsCost(w, t.action, t.ids.length, b); return Number(plan.amount) >= c ? plan : Object.assign({}, plan, { amount: c, perPet: cemCost(w, t.action === 'zfeed' ? 'zmeal' : t.action === 'rpl' ? 'rpl' : 'pledge', b) }); }
  /* CEMETERY DISCARD / TOKEN OFFER GUARD (offer-discards-only-1105, owner Nov 5 2026 [pt2907u]
   * "We shouldn't be offering tokenized pets to zombies" then "We should only be offering discards"):
   * Discard (🗑️) is browser-only localStorage (xcpets-hidden-NET-ADDR) — the replay has NO discard state
   * (see ACTIVATE_FEEDALL_LIVECHECK comments; pet:sk was the old on-chain feed-all skip and is RETIRED).
   * So "only Discarded pets" is enforced in the UI pickers when this gate is on. The chain rule that CAN
   * be replayed: a pet with a tied pet token (p.deed in w.deeds) cannot be offered / eaten / pledged
   * (cemOfferWhy) and cemetery runs skip it (cemRunPass), same shape as Mythics. Whole burn rejected
   * if a named list includes a tied pet (existing cemOfferWhy pattern = nothing used). Gate null = off
   * (replay SAME); set to tip + 6 only at deploy. */
  var ACTIVATE_CEM_TOKEN_OFFER_BLOCK = 974738; /* offer-discards-only-1105 GO LIVE tip 974732 + 6 */
  function cemTokenOfferOn(b) { return ACTIVATE_CEM_TOKEN_OFFER_BLOCK != null && b != null && b >= ACTIVATE_CEM_TOKEN_OFFER_BLOCK; }
  /** cemTied(w, p): pet has a bound pet token still in w.deeds (Spam City tied). */
  function cemTied(w, p) { return !!(p && p.deed && w && w.deeds && w.deeds[p.deed]); }
  function cemRunPass(w, p, b, tgt) { liveAt(w, p, b); return p.id === tgt || isZ(p) || isMythic(p) || !!p.dead || !!p.released || !!p.community || (cemTokenOfferOn(b) && cemTied(w, p)); /* TOKEN OFFER GUARD: skip tied pets in runs */ }
  /** cemRunsIds(w, src, t, b): the pet numbers a parsed cemetery-run tag offers if it lands at block b (rules, the guard and the UI). */
  function cemRunsIds(w, src, t, b) { if (!t || t.action !== 'cemr' || !t.runs) return []; var l = refList(w, src, frAnchor(b, t.a), b), o = [], pos = 0;
    for (var q = 0; q < t.runs.length; q++) { if (q % 2 === 0) { pos += t.runs[q]; continue; } for (var j = 0; j < t.runs[q] && pos < l.length; j++) { var p = l[pos++]; if (!cemRunPass(w, p, b, t.target)) o.push(p.id); } } return o; }
  /** cemRunsResolve(w, src, t, b): a parsed run tag turned into the plain cemetery tag it stands for ({action, grave|zombie, ids}); other tags unchanged. */
  function cemRunsResolve(w, src, t, b) { if (!t || t.action !== 'cemr') return t; var o = { action: t.kind, ids: cemRunsIds(w, src, t, b), cr: true }; if (t.kind === 'zfeed' || t.kind === 'rpl') o.zombie = t.target; else o.grave = t.target; return o; }
  /** cemRunsPlan(w, kind, id, ids, src, b) -> run-form burn plans (fewest burns) offering exactly the pets ids to grave / zombie id, or null
   * (gate off, or a pet is not in the signer's list: the caller keeps the list form). kind: 'pledge' | 'seance' | 'zfeed' | 'rpl'. Places
   * the rules pass over anyway join the runs on both sides. For 'seance' every burn but the last is a pledge (pet:ar), the last is pet:sr; from ACTIVATE_SEANCE_RAISES_BLOCK those pet:ar burns are the sender's own seance parts (never a pledge to a pool). */
  function cemRunsPlan(w, kind, id, ids, src, b) { var A = w && w.tip; if (A == null || !ids || !ids.length || !src) return null; b = b != null ? b : A + 1; if (!cemRunsOn(b) || !CEM_RUN_CODE[kind]) return null;
    var want = new Set(ids.map(Number)), ref = refList(w, src, A, b), got = 0;
    var v = ref.map(function (p) { if (want.has(p.id)) { got++; return 1; } return cemRunPass(w, p, b, id) ? 2 : 0; });
    if (got !== want.size) return null;
    for (var i = 0; i < v.length; i++) if (v[i] === 2) { var j = i; while (j < v.length && v[j] === 2) j++; var fill = i > 0 && v[i - 1] === 1 && j < v.length && v[j] === 1 ? 1 : 0; for (var k = i; k < j; k++) v[k] = fill; i = j - 1; }
    var blocks = []; for (i = 0; i < v.length; i++) if (v[i] === 1) { var s0 = i; while (i < v.length && v[i] === 1) i++; blocks.push([s0, i - s0]); }
    var code = A % FR_ANCHOR_MOD, aa = (code < 32 ? '0' : '') + code.toString(32).toUpperCase(), tgt = Number(id).toString(32).toUpperCase(), bodies = [], cur = null;
    var room = MAX_TAG_BYTES - ('pet:xr:' + tgt + ':' + aa + ':').length;
    function close() { if (!cur) return; var pids = []; cur.bl.forEach(function (bk) { for (var q = bk[0]; q < bk[0] + bk[1]; q++) if (want.has(ref[q].id)) pids.push(ref[q].id); }); bodies.push({ body: cur.body, ids: pids }); cur = null; }
    blocks.forEach(function (bk) { var add = cur ? frVar(bk[0] - cur.end) + frVar(bk[1]) : null;
      if (cur && cur.body.length + add.length <= room) { cur.body += add; cur.bl.push(bk); cur.end = bk[0] + bk[1]; return; }
      close(); cur = { body: frVar(bk[0]) + frVar(bk[1]), bl: [bk], end: bk[0] + bk[1] }; });
    close(); if (!bodies.length) return null;
    return bodies.map(function (x, n) { var kk = kind === 'seance' && n < bodies.length - 1 ? 'pledge' : kind, ck = kk === 'zfeed' ? 'zmeal' : kk;
      return { tag: 'pet:' + CEM_RUN_CODE[kk] + ':' + tgt + ':' + aa + ':' + x.body, amount: cemRunsCost(w, kk === 'pledge' ? 'alt' : kk, x.ids.length, b), perPet: cemCost(w, ck === 'seance' ? 'pledge' : ck, b), petId: id, ok: true, runs: true, anchor: A, ids: x.ids, zEat: kk === 'zfeed' || kk === 'rpl' ? x.ids : undefined,
        label: (kk === 'zfeed' ? 'zmeal' : kk === 'pledge' && seanceOn(b) ? 'seance part' : kk) + ' #' + id + ' (' + x.ids.length + ' pet' + (x.ids.length === 1 ? '' : 's') + ', one burn)' }; }); }
  /* Hunt revision preview: deliberately OFF until a separate activation approval. */
  var ACTIVATE_HUNT_RULES_BLOCK = 975006, HUNT_GRUDGE_BLOCKS = 3 * BLOCKS_PER_DAY;
  function huntRulesOn(b) { return Number.isFinite(ACTIVATE_HUNT_RULES_BLOCK) && b >= ACTIVATE_HUNT_RULES_BLOCK; }
  function huntPair(a, z) { return a + ':' + z; }
  function huntGrudge(w, a, z, b) { var A = w.byId[a], Z = w.byId[z], g = w.cem && w.cem.grudges && w.cem.grudges[huntPair(a, z)];
    return huntRulesOn(b) && A && Z && isZ(Z) && g && b >= g.at && b < g.until && g.by === A.owner && g.zOwner === Z.owner && g.zGot === (Z.lastGot || 0) && g.gen === Z.zombie.gen && g.got === (A.lastGot || 0) ? g : null; }
  function huntQuote(w, a, z, b) { var base = cemCost(w, 'hunt', b), g = huntGrudge(w, a, z, b), credit = g ? Math.min(g.credit || 0, Math.max(0, base - 0.00000001)) : 0;
    credit = Math.floor((credit + 1e-10) * 1e8) / 1e8; return { base: base, credit: credit, amount: Math.round((base - credit) * 1e8) / 1e8, stacks: g ? g.stacks : 0, bonus: g ? g.stacks * 5 : 0, until: g ? g.until : null }; }
  function huntRest(p) { if (p.zRest) return p.zRest; if (p.graveState !== 'hunted') return null; var past = p.zPast || [], z = past[past.length - 1];
    return z && z.end && z.end.kind === 'hunted' ? { owner: p.owner, at: z.end.block, until: z.end.block + HUNT_GRUDGE_BLOCKS } : null; }
  function isZ(p) { return !!(p && p.zombie && !p.zombie.end); }
  function cemR6(x) { return Math.round(x * 1e6) / 1e6; }
  function cemW(w) { return w.cem || (w.cem = { altars: {}, altarList: [], zombies: [], hunts: [], huntDay: {}, firstRise: null, raisedBy: {}, huntedBy: {}, log: [] }); }
  /* Stored zombie clocks (review). Hunger, feral and crumble already use span(), which skips the downtime
   * pause. feralAt and crumbleAt were raw sums (fedAt + 432, then + 432). Unleash reads that stored crumble
   * (b + 6 >= crumbleAt), so a zombie fed before the pause was "too late" while span() still had hundreds of
   * blocks left. From ACTIVATE_ZOMBIE_CLOCK_BLOCK the stored clocks are spanAt (the first block where span hits
   * that many). Before the block they stay raw sums.
   * The gate is required. Hunt 5 (block 975511, capture of #50836) recorded feedBy 975943 and crumbleAt 976375,
   * and that feedBy is in the hunt log line. Rewriting it would change that hunt. The three hunger crumbles
   * already on the chain (#36808 at 975160, #35311 at 975180, #36530 at 975211) land on the same block either
   * way, because their windows never enter the pause. 976767 is Counterparty tip 976761 + 6 on 20 Nov 2026.
   * #22046 and #35336 are the first living zombies whose real crumble is 976940 (last unleash block 976933).
   * Keep this at or before 976933. */
  var ACTIVATE_ZOMBIE_CLOCK_BLOCK = 976767;
  function zombieClockOn(b) { return ACTIVATE_ZOMBIE_CLOCK_BLOCK != null && b != null && (b | 0) >= ACTIVATE_ZOMBIE_CLOCK_BLOCK; }
  function cemDue(start, n, b) { return zombieClockOn(b) ? spanAt(start, n) : (start | 0) + (n | 0); }
  /** cemLive(p, b): zombie clocks from block numbers (called by liveAt). Alive until crumbleAt; feral from feralAt. */
  function cemLive(p, b) { var z = p.zombie; if (!z || z.end) return; if (z.mfed) { z.feralAt = z.crumbleAt = null; p.dead = false; p.neglected = false; p.deathBlock = null; p.feral = false; if (p.stage < 2) { p.stage = 2; p.stageName = STAGE_NAMES[2]; } return; } /* MYTHIC GOD: Mythic-fed = cured forever */ var fedSpan = span(b, z.fedAt), fa = cemDue(z.fedAt, CEM_FERAL_BLOCKS, b), ca = cemDue(z.fedAt, CEM_FERAL_BLOCKS + CEM_CRUMBLE_BLOCKS, b); z.feralAt = fa; z.crumbleAt = ca;
    if (fedSpan < CEM_FERAL_BLOCKS + CEM_CRUMBLE_BLOCKS) { p.dead = false; p.neglected = false; p.deathBlock = ca; p.feral = fedSpan >= CEM_FERAL_BLOCKS; if (p.stage < 2) { p.stage = 2; p.stageName = STAGE_NAMES[2]; } } /* a risen zombie fights at least as a stage-2 pet */ else { p.dead = true; p.feral = false; p.deathBlock = ca; } }
  function cemAgeFactor(G, b) { var d0 = G.zFirstDeath != null ? G.zFirstDeath : G.deathBlock; var days = Math.max(0, day(b) - day(d0)); return Math.max(CEM_AGE_FLOOR, 1 - CEM_AGE_STEP * days); }
  function cemMult(z) { return Math.min(z.cap, 1 + 2 * (1 - z.keep)); }
  function cemExact(z, k) { var d = z.death[k] || 0, v = d * cemMult(z) + (z.bonus[k] || 0); return Math.max(d, Math.min(d * z.cap, v)); }
  function cemSetStats(p) { var z = p.zombie; CEM_STATS.forEach(function (k) { p.stats[k] = Math.round(cemExact(z, k)); }); }
  function cemPower(z) { return CEM_STATS.reduce(function (a, k) { return a + cemExact(z, k); }, 0); }
  function cemDeathPower(z) { return CEM_STATS.reduce(function (a, k) { return a + (z.death[k] || 0); }, 0); }
  function cemTimes(z) { var d = cemDeathPower(z); return d ? cemPower(z) / d : 1; }
  function cemMilestone(t) { var n = 'Risen'; CEM_MILESTONES.forEach(function (m) { if (t + 1e-9 >= m.at) n = m.name; }); return n; }
  /* MYTHIC OWNER HEAD START (owner decision Nov 11 2026). From ACTIVATE_MYTHIC_HEADSTART_BLOCK, when a Mythic dies, the wallet that
   * owned it at that death has MYTHIC_HEADSTART_BLOCKS blocks, counted from the death block, in which only that wallet's seance, seance-part
   * and raise burns count for that grave. A Mythic death is the meal that leaves a Mythic grave (mgDead), or a later crumble of that Mythic
   * zombie back into the grave. Another wallet's burn inside the window is rejected by cemGraveWhy before cemPledge, the same as any other
   * invalid grave: the log says rejected, nothing is pledged, and offered pets and gear are not sacrificed. The XCPETS in the burn stay burned,
   * as with every other rejected cemetery burn. At death block + MYTHIC_HEADSTART_BLOCKS anyone may raise it again. Non-Mythic graves are not
   * read by this check. A hunted or dust grave keeps its own rule. Before the activation block mythicHeadStart returns null and cemGraveWhy is
   * unchanged, so replay is byte-identical. LIVE at block 975529 (Counterparty tip 975523 + 6, read from node.xcpets.fun just before go-live). */
  var ACTIVATE_MYTHIC_HEADSTART_BLOCK = 975529;
  var MYTHIC_HEADSTART_BLOCKS = 144;
  function mythicHeadstartOn(b) { return ACTIVATE_MYTHIC_HEADSTART_BLOCK != null && b != null && Number(b) >= ACTIVATE_MYTHIC_HEADSTART_BLOCK; }
  /** mythicGraveDeath(G): the death this grave is in now, { block, owner }, or null. The first death is the meal; a crumble is a new death. */
  function mythicGraveDeath(G) { if (!G || !G.mgDead || G.mgDead.over) return null; var past = G.zPast;
    if (past && past.length) { var z = past[past.length - 1]; if (!z || !z.end || z.end.kind !== 'crumble') return null; return { block: z.end.block, owner: G.owner }; }
    return { block: G.mgDead.block, owner: G.mgDead.owner || G.owner }; }
  /** mythicHeadStart(w, G, b): the open head-start on Mythic grave G at block b, or null. Display and cemGraveWhy. No effect before the gate. */
  function mythicHeadStart(w, G, b) { if (!mythicHeadstartOn(b) || !G) return null; liveAt(w, G, b);
    if (!G.dead || G.released || G.community || isZ(G) || G.graveState === 'hunted' || G.graveState === 'dust' || G.resurrected || G.mythicGod) return null;
    var d = mythicGraveDeath(G); if (!d || d.block == null || !d.owner) return null; var until = d.block + MYTHIC_HEADSTART_BLOCKS;
    if (b < d.block || b >= until) return null; return { owner: d.owner, death: d.block, until: until, left: until - b }; }
  function mythicHeadStartWhy(hs) { return 'Owner\'s head start: only the last owner can raise this Mythic for ' + hs.left + ' more block' + (hs.left === 1 ? '' : 's'); }
  /** graveWhy: can grave G be raised at block b (by src)? null = yes. */
  function cemGraveWhy(w, G, src, b) { if (!G) return 'no such grave'; liveAt(w, G, b);
    if (G.id !== MZ_FULL_ID && retireDeadDue(w, G, b)) return 'left the game after ' + RETIRE_DEAD_DAYS + ' days dead';
    if (!cemPublic(b) && (G.id !== CEM_OWNER_GRAVE || src !== CEM_OWNER_ADDR)) return 'owner test: only grave #' + CEM_OWNER_GRAVE + ' by the owner wallet for now';
    if (G.community) return 'community pets never die'; if (isZ(G)) return 'already risen'; if (G.released || !G.dead) return 'not a grave (the pet is not dead)';
    var rest = huntRulesOn(b) && huntRest(G); if (rest) { if (src !== rest.owner) return 'only its owner can raise this rested zombie'; if (b < rest.until) return 'seance opens at block ' + rest.until; }
    if (G.graveState === 'hunted' && !rest) return 'laid to rest for good (hunted)'; if (G.graveState === 'dust') return 'turned to dust'; if (G.resurrected) return 'rests with its halo (a resurrected pet is never raised)';
    var hs = mythicHeadStart(w, G, b); if (hs && src !== hs.owner) return mythicHeadStartWhy(hs);
    return null; }
  /** offerWhy: can src offer / feed pet p at block b? (pledges, seance, zombie meals and Resurrection pledges use the same check) */
  function cemOfferWhy(w, p, src, b, open) { if (!p) return 'no such pet'; liveAt(w, p, b);
    if (p.community) return 'community pet'; if (p.owner !== src) return 'not your pet'; if (p.released) return 'released or used up'; if (isZ(p)) return 'zombies cannot be offered or eaten';
    if (p.dead) return 'dead'; if (isMythic(p)) return 'Mythics cannot be offered'; if (hdOn(b) && p.hd !== src) return 'only a discarded pet can be offered'; if (cemTokenOfferOn(b) && cemTied(w, p)) return 'Tokenized pets can\'t be offered'; if (p.cold) return 'in Cold Storage'; if (questAway(p, b)) return 'away on a quest';
    if (inOpenFight(w, p.id, b)) return 'has an open fight'; if (saleListing(w, p.id, b)) return 'listed in the shop';
    if (open !== false && p.pledge != null) { var A = cemW(w).altars[p.pledge]; if (A && A.status === 'open') return (seanceOn(b) ? 'already held for a seance on grave #' : 'already pledged to grave #') + p.pledge; }
    return null; }
  function cemGearWhy(w, g, src, b) { if (!g) return 'no such gear'; if (g.spent) return 'used up'; if (g.owner !== src) return 'not your gear'; if (g.grave != null || graveLocked(w, g, b)) return 'resting on a grave';
    if (g.pledge != null) { var A = cemW(w).altars[g.pledge]; if (A && A.status === 'open') return seanceOn(b) ? 'already held for a seance' : 'already pledged'; } return null; }
  function cemTier(x) { return Math.max(0, Math.min(3, x | 0)); }
  function cemPetShare(p, b) { return CEM_PET_SHARE[cemTier(p.tier)] * (p.neglected ? CEM_RIPE : 1) * (cemHw(b) ? CEM_HW_MULT : 1); }
  function cemGearShare(g, b) { return CEM_GEAR_SHARE[cemTier(g.tier)] * (cemHw(b) ? CEM_HW_MULT : 1); }
  function cemGraveGear(w, G) { var ok = G.graveGear != null && cemOn(G.graveGear); /* only grave flags set at or after the gate are offered */
    var worn = chainGear(w, 'cemgrave', G.id, function () { return wornOf(w, G.id); }); return { offer: ok ? worn : [], back: ok ? [] : worn }; }
  function cemSpend(w, g, why, b) { g.on = null; g.pledge = null; g.spent = { block: b, why: why, from: g.owner }; g.owner = null; }
  function cemUse(w, p, why, b) { p.released = b; p.usedUp = why; p.pledge = null; wornOf(w, p.id).forEach(function (g) { g.on = null; }); }
  /** altar points (top giver): Common 1, Uncommon 3, Rare 10, Legendary 33 per pet or gear piece (ripe / Halloween do not change points) */
  function cemPts(x) { return CEM_POINTS[cemTier(x.tier)]; }
  /** cemCheck(w, A, b): re-check every pledge at close (owner and life checked again); returns the valid items + the top giver. */
  function cemCheck(w, A, b, only) { var pets = [], gear = [], giv = {}, order = [];
    A.pledges.forEach(function (pl, i) { if (only ? pl.src !== only : pl.part) return; /* SEANCE ALWAYS RAISES: seance parts count only for their own sender */
      pl.pets.forEach(function (e) { var p = w.byId[e.id]; if (cemOfferWhy(w, p, pl.src, b, false)) return; if (p.pledge !== A.grave) return; pets.push({ p: p, share: e.share, src: pl.src }); add(pl.src, cemPts(p), i); });
      pl.gear.forEach(function (e) { var g = w.items[e.gid]; if (!g || g.spent || g.owner !== pl.src || g.pledge !== A.grave) return; gear.push({ g: g, share: e.share, src: pl.src }); add(pl.src, cemPts(g), i); }); });
    function add(s, n, i) { if (!giv[s]) { giv[s] = { src: s, points: 0, first: i }; order.push(giv[s]); } giv[s].points += n; }
    order.sort(function (x, y) { return y.points - x.points || x.first - y.first; });
    return { pets: pets, gear: gear, givers: order, top: order[0] ? order[0].src : null }; }
  function cemMinWhy(G, chk, gg) { if (!chk.pets.length) return 'needs at least 1 living pet'; var need = G.mgDead ? MG.NEED_TIER : Math.max(0, cemTier(G.tier) - 1);
    if (chk.pets.some(function (e) { return cemTier(e.p.tier) >= need; }) || chk.gear.concat(gg.map(function (g) { return { g: g }; })).some(function (e) { return cemTier(e.g.tier) >= need; })) return null;
    return G.mgDead ? 'a Mythic grave needs 1 ' + TIER_LABELS[need] + '+ offering' : TIER_LABELS[cemTier(G.tier)] + ' grave needs 1 ' + TIER_LABELS[need] + '+ offering'; }
  /** raise: use everything up, the top giver owns the zombie. */
  function cemRaise(w, A, b, tx, L, r, only) { var C = cemW(w), G = w.byId[A.grave], chk = cemCheck(w, A, b, only), gg = cemGraveGear(w, G), mw = cemMinWhy(G, chk, gg.offer);
    if (mw) return { why: mw };
    var gf = (G.mgDead ? MG.GRAVE_FACTOR : CEM_GRAVE_FACTOR[cemTier(G.tier)]) * cemAgeFactor(G, b), keep = 1, shares = [];
    function take(s, what) { var v = Math.min(CEM_SHARE_MAX, s * gf); keep *= 1 - v; shares.push({ what: what, share: cemR6(v) }); }
    chk.pets.forEach(function (e) { take(e.share, '#' + e.p.id); cemUse(w, e.p, 'offered to #' + G.id, b); });
    chk.gear.forEach(function (e) { take(e.share, e.g.gid); cemSpend(w, e.g, 'offered to #' + G.id, b); });
    gg.offer.forEach(function (g) { take(cemGearShare(g, b), g.gid + ' (grave gear)'); cemSpend(w, g, 'grave gear of #' + G.id, b); });
    gg.back.forEach(function (g) { g.on = null; g.grave = null; }); /* old flags (before the gate): back to the owner's stash */
    var freshRest = huntRulesOn(b) && huntRest(G); if (freshRest) keep = 1;
    var prev = G.owner, owner = freshRest ? freshRest.owner : chk.top; if (G.zDeath == null) G.zDeath = Object.assign({}, G.stats); if (G.zFirstDeath == null) G.zFirstDeath = G.deathBlock;
    G.zRaises = (G.zRaises || 0) + 1; if (G.deed) { G.keepsake = G.deed; if (w.deeds && w.deeds[G.deed]) w.deeds[G.deed].untied = b; G.deed = null; } /* raising unties the old token (a keepsake) */
    lookDirty(w, G); G.owner = owner; G.lastGot = b; newLife(G, b); if (freshRest) { delete G.zRest; delete G.graveState; } delete G.graveGear; delete G.graveTx;
    G.zombie = { gen: G.zRaises, raisedAt: b, tx: tx, by: owner, prevOwner: prev, death: Object.assign({}, G.zDeath), keep: cemR6(keep), bonus: {}, cap: G.mgDead ? MG.ZCAP : CEM_CAP, fedAt: b, meals: 0,
      givers: chk.givers.map(function (x) { return { src: x.src, points: x.points }; }), points: chk.givers.reduce(function (s, x) { return s + x.points; }, 0), shares: shares,
      hw: cemHw(b), pool: only ? false : A.pledges.length > 1 || A.pool, altar: A.n, rpl: [] };
    if (G.mgDead) G.zombie.mythic = true; /* MYTHIC GOD: a Mythic zombie (violet) */
    if (C.firstRise == null && b >= CEM_HW_FROM) { C.firstRise = { petId: G.id, block: b, by: owner }; G.zombie.firstRise = true; }
    C.raisedBy[owner] = (C.raisedBy[owner] || 0) + 1; C.zombies.push(G.id);
    A.status = 'raised'; A.closed = b; A.owner = owner; liveAt(w, G, b); cemSetStats(G); if (only) cemFree(w, A, null); /* seance: other wallets' pieces handed back */
    return { petId: G.id, msg: '#' + G.id + ' rose as a ' + (G.mgDead ? 'Mythic ' : '') + 'zombie (' + cemTimes(G.zombie).toFixed(2) + ' times its death power) for ' + owner.slice(0, 10) + '…' + (!only && A.pledges.length > 1 ? ' · raised together by ' + chk.givers.length : '') }; }
  function cemDissolve(w, A, b, why) { A.status = why || 'missed'; A.closed = b; A.pledges.forEach(function (pl) { pl.pets.forEach(function (e) { var p = w.byId[e.id]; if (p && p.pledge === A.grave) p.pledge = null; });
    pl.gear.forEach(function (e) { var g = w.items[e.gid]; if (g && g.pledge === A.grave) g.pledge = null; }); }); }
  /** cemFree(w, A, src): unlock the pieces still held on altar A (all of them, or only src's); nothing is used up. */
  function cemFree(w, A, src) { A.pledges.forEach(function (pl) { if (src && pl.src !== src) return; pl.pets.forEach(function (e) { var p = w.byId[e.id]; if (p && p.pledge === A.grave) p.pledge = null; });
    pl.gear.forEach(function (e) { var g = w.items[e.gid]; if (g && g.pledge === A.grave) g.pledge = null; }); }); }
  /** cemFlush(w, b, end): SEANCE ALWAYS RAISES. Finish the seances held in earlier blocks (b = the next event's block), or at the end of the replay
   * every one up to b (end). Runs before every other sweep, so a seance raises at the end of its own block with all of its sender's parts. */
  function cemFlush(w, b, end) { var C = w.cem; if (!C || !C.pend || !C.pend.length) return; var keep = [];
    C.pend.forEach(function (A) { var P = A.pend; if (!P) return; if (end ? P.b > b : P.b >= b) { keep.push(A); return; } delete A.pend; if (A.status === 'open') cemFinish(w, A, P); }); C.pend = keep; }
  function cemFinish(w, A, P) { var b = P.b, G = w.byId[A.grave], gw = cemGraveWhy(w, G, P.src, b), rz = gw ? { why: gw } : cemRaise(w, A, b, P.tx, null, null, P.src), e = P.e;
    if (!rz.why) { e.kind = 'raise'; e.msg = rz.msg; e.petId = G.id; earnBurn(w, G, P.amt, b); return; } /* the raise credits the risen pet, as a seance that raised at once did */
    e.kind = 'rejected'; e.msg = P.k + ': ' + rz.why + ' (nothing used up: your pieces are handed back)'; cemFree(w, A, P.src);
    A.pledges = A.pledges.filter(function (pl) { return pl.src !== P.src; }); if (!A.pledges.length) { A.status = 'missed'; A.closed = b; } }
  function cemEnd(w, p, kind, b, extra) { var z = p.zombie; if (huntRulesOn(b) && (kind === 'hunted' || (z.captured && kind === 'crumble'))) p.zRest = { owner: p.owner, at: b, until: b + HUNT_GRUDGE_BLOCKS };  z.end = Object.assign({ kind: kind, block: b }, extra || {}); wornOf(w, p.id).forEach(function (g) { g.on = null; }); /* worn gear back to its owner */
    delete p.feral; Object.assign(p.stats, p.zDeath); if (kind === 'crumble') p.zCrumbles = (p.zCrumbles || 0) + 1; if (kind === 'hunted') p.graveState = 'hunted'; if (kind === 'dust') p.graveState = 'dust';
    (p.zPast = p.zPast || []).push(z); p.zombie = null; liveAt(w, p, b); }
  /* CRUMBLE = GONE FOREVER (owner Nov 25 2026, "If it crumbles its gone forever"). From ACTIVATE_CRUMBLE_GONE_BLOCK a zombie that
   * runs out of food (feral 432 blocks, then 432 more unfed) crumbles to dust and leaves the world at once: no grave, no seance, no raise.
   * Before this a crumbled zombie went back to a grave "that can be raised again", but the 14-day dead-pet sweep then removed ordinary
   * pets at once (their last real meal was long ago) and kept Legendaries and other spared pets raisable: two outcomes for one event.
   * Kept as a grave (crumbleKeeps): Mythics (a Mythic never leaves the game, and the Mythic owner head start reads a crumble of a Mythic
   * zombie), Sabo #1765 and community pets. Only the hunger crumble in cemSweep changes: releasing your own zombie (pet:release) is not
   * a crumble from hunger and keeps its old rule. Pets that crumbled before the block are not touched. The removed pet's id, block, owner,
   * name, species and tier stay in the crumble log line (gone: true) and w.crumbledGone[id] = block, so pages and HatchBot can name it.
   * Gear it wore goes back to its owner's bag (cemEnd), as with the 14-day sweep (dropPets). Before the block nothing changes.
   * Height: feed tip 977,462 (Nov 25 2026 04:01 UTC) + 24 = 977,486, after Aspie (977,468). The next hunger crumble on chain is
   * #68298 at 977,938, so a merge after 977,486 still changes no pet. */
  var ACTIVATE_CRUMBLE_GONE_BLOCK = 977486;
  function crumbleGoneOn(b) { return ACTIVATE_CRUMBLE_GONE_BLOCK != null && b != null && Number(b) >= Number(ACTIVATE_CRUMBLE_GONE_BLOCK); }
  function crumbleKeeps(w, p) { return !!p && (p.id === MZ_FULL_ID || !!p.community || !!p.mgDead || p.stage === 5 || !!p.mythicCare || !!p.ascended || !!p.mythicGod || !!(w && w.everMythic && w.everMythic[p.id] != null)); }
  /** cemSweep(w, b): crumble zombies whose clock ran out and auto-close pools 144 blocks after the first pledge (before any burn at block b). */
  function cemSweep(w, b, L) { if (!cemOn(b) || !w.cem) return; var C = w.cem;
    var dust = null;
    C.zombies.forEach(function (id) { var p = w.byId[id]; if (!isZ(p) || p.zombie.mfed) return; var ca = cemDue(p.zombie.fedAt, CEM_FERAL_BLOCKS + CEM_CRUMBLE_BLOCKS, b); if (span(b, p.zombie.fedAt) >= CEM_FERAL_BLOCKS + CEM_CRUMBLE_BLOCKS) {
      if (crumbleGoneOn(ca) && !crumbleKeeps(w, p)) { var ow = p.owner, nm = p.name, sp = p.species, tr = p.tier | 0; cemEnd(w, p, 'crumble', ca); (dust = dust || {})[p.id] = 1; (w.crumbledGone = w.crumbledGone || {})[p.id] = ca;
        w.log.push({ block: ca, tx: null, kind: 'crumble', petId: p.id, gone: true, owner: ow, name: nm, species: sp, tier: tr, msg: '#' + p.id + ' went unfed and crumbled to dust: gone forever (no grave, it can never be raised)' }); return; }
      cemEnd(w, p, 'crumble', ca); w.log.push({ block: ca, tx: null, kind: 'crumble', petId: p.id, msg: crumbleGoneOn(ca) ? '#' + p.id + ' crumbled back into its Mythic grave (unfed): a Mythic can be raised again' : '#' + p.id + ' crumbled back into its grave (unfed): it can be raised again' }); } });
    if (dust) dropPets(w, dust, b);
    C.altarList.forEach(function (A) { if (A.status !== 'open' || b < A.closesAt) return;
      if (seanceOn(A.opened)) { cemDissolve(w, A, A.closesAt, 'missed'); w.log.push({ block: A.closesAt, tx: null, kind: 'altarClosed', petId: A.grave, msg: 'seance pieces on #' + A.grave + ' were held ' + CEM_POOL_BLOCKS + ' blocks with no seance: everything handed back' }); return; } /* SEANCE ALWAYS RAISES: no auto-raise */
      var G = w.byId[A.grave], top = cemCheck(w, A, A.closesAt).top, gw = cemGraveWhy(w, G, top, A.closesAt), rz = gw ? { why: gw } : cemRaise(w, A, A.closesAt, null);
      if (rz.why) { cemDissolve(w, A, A.closesAt, 'missed'); w.log.push({ block: A.closesAt, tx: null, kind: 'altarClosed', petId: A.grave, msg: 'altar on #' + A.grave + ' closed without a raise (' + rz.why + '): everything unlocked' }); }
      else w.log.push({ block: A.closesAt, tx: null, kind: 'raise', petId: A.grave, msg: rz.msg + ' (pool closed by itself)' }); }); }
  /** cemPledge: add a pledge (pets / gear) from src to the altar on G (opens it). Whole burn ignored when any piece is bad. */
  function cemPledge(w, G, src, b, tx, ids, gids) { var C = cemW(w), bad = null, pets = [], gear = [];
    ids.forEach(function (id) { if (bad) return; var p = w.byId[id], y = id === G.id ? 'the grave itself' : cemOfferWhy(w, p, src, b); if (y) bad = '#' + id + ': ' + y; else pets.push({ id: id, share: cemR6(cemPetShare(p, b)) }); });
    gids.forEach(function (n) { if (bad) return; var g = w.items['g' + n], y = cemGearWhy(w, g, src, b); if (y) bad = 'gear g' + n + ': ' + y; else gear.push({ gid: g.gid, share: cemR6(cemGearShare(g, b)) }); });
    if (bad) return { why: bad }; if (!pets.length && !gear.length) return { why: 'nothing offered' };
    var A = C.altars[G.id]; if (!A || A.status !== 'open') { A = C.altars[G.id] = { n: C.altarList.length + 1, grave: G.id, opened: b, closesAt: b + CEM_POOL_BLOCKS, status: 'open', pledges: [] }; C.altarList.push(A); }
    pets.forEach(function (e) { w.byId[e.id].pledge = G.id; }); gear.forEach(function (e) { w.items[e.gid].pledge = G.id; });
    A.pledges.push({ src: src, block: b, tx: tx, pets: pets, gear: gear }); return { A: A }; }
  /** steal after a battle (zombie involved). win/los are pets. Hunts call it with hunt = true. */
  function cemGain(p, k, v) { var R = p.resurrected, root = p.cemRoot || (p.cemRoot = Object.assign({}, p.stats)), acc = p.cemAcc || (p.cemAcc = {}), add = p.cemAdd || (p.cemAdd = {});
    var lim = R && p.zDeath ? Math.max(0, (p.zDeath[k] || 0) * CEM_CAP_RES - (root[k] || 0)) : (root[k] || 0) * CEM_PET_GAIN_LIMIT; /* +20% lifetime; a resurrected pet may climb to 4 times its death stats */
    var nv = Math.min(lim, (acc[k] || 0) + v); acc[k] = cemR6(nv); var whole = Math.floor(acc[k] + 1e-9), d = whole - (add[k] || 0); if (d) { p.stats[k] = (p.stats[k] || 0) + d; add[k] = whole; } }
  function cemSteal(w, win, los, b, hunt) { var out = {}; if (!isZ(win) && !isZ(los)) return null;
    CEM_STATS.forEach(function (k) {
      if (isZ(los)) { var z = los.zombie, cur = cemExact(z, k), s = hunt ? cur * CEM_STEAL : Math.min(cur * CEM_STEAL, cur - (z.death[k] || 0)); if (!hunt) z.bonus[k] = cemR6((z.bonus[k] || 0) - s); out[k] = cemR6(s);
        if (isZ(win)) { win.zombie.bonus[k] = cemR6((win.zombie.bonus[k] || 0) + s); } else cemGain(win, k, s); }
      else { var g = (los.stats[k] || 0) * CEM_STEAL; win.zombie.bonus[k] = cemR6((win.zombie.bonus[k] || 0) + g); out[k] = cemR6(g); } /* a zombie copies 2% of a living loser's stats (the loser keeps its own) */ });
    if (isZ(los)) cemSetStats(los); if (isZ(win)) cemSetStats(win); return out; }
  /** hunt: pet:fight:HUNTER:FERAL_ZOMBIE, no accept, no gear moves either way. */
  function cemHunt(w, r, A, Z, bh, L) { var b = r.block_index, src = r.source, C = cemW(w);
    var e = !A || A.owner !== src ? 'hunter must be your pet' : Z.owner === src ? 'you cannot hunt your own zombie' : A.id === Z.id ? 'cannot fight itself' : fightable(A, b) || (A.fightDays[day(b)] ? 'one battle per pet per 144-block day' : null);
    if (!e && inOpenFight(w, A.id, b)) e = 'pet already has an open challenge'; if (!e && mgSafeOn(b) && mgPending(w, Z.id)) e = 'it is unleashed and waits for its Mythic meal'; if (!e && !bh) e = 'block hash pending'; if (e) return L(r, 'rejected', 'hunt: ' + e);
    A.fightDays[day(b)] = 1; var sa = snapshot(A, w), sz = snapshot(Z, w), seed = bh + ':' + r.tx_hash;
    if (huntRulesOn(b)) { var q = huntQuote(w, A.id, Z.id, b); CEM_STATS.forEach(function (k) { sa.stats[k] *= 1 + q.bonus / 100; sz.stats[k] *= 0.9; }); }
    var res = simulateFight(seed, sa, sz), won = res.winner === 'a';
    var H = { n: C.hunts.length + 1, block: b, tx: r.tx_hash, hunter: A.id, by: src, zombie: Z.id, zOwner: Z.owner, won: won, seed: seed, turns: res.turns, maxA: res.maxA, maxB: res.maxB, snapA: sa, snapB: sz };
    C.hunts.push(H);
    if (huntRulesOn(b)) { H.revised = true; H.grudgeUsed = q.stacks; H.creditUsed = q.credit; H.weakness = 0.9;
      if (C.grudges) delete C.grudges[huntPair(A.id, Z.id)];
      if (!won) { var g = { at: b, by: src, zOwner: Z.owner, zGot: Z.lastGot || 0, gen: Z.zombie.gen, got: A.lastGot || 0, stacks: Math.min(3, q.stacks + 1), until: b + HUNT_GRUDGE_BLOCKS, credit: Math.floor(Number(r.quantity) / 4) / 1e8 };
        (C.grudges || (C.grudges = {}))[huntPair(A.id, Z.id)] = g; H.grudge = Object.assign({}, g);
        return L(r, 'hunt', '#' + A.id + ' lost to #' + Z.id + ': Grudge +' + g.stacks * 5 + '% against this zombie, ' + g.credit + ' XCPETS rematch credit until block ' + g.until + ' · no new black eye', { petId: A.id, hunt: H.n }); } }
    if (!won) { if (!mgWard(w, A, 'hunt ' + H.n)) A.blackEyeUntil = b + BLACK_EYE_BLOCKS; return L(r, 'hunt', '#' + A.id + ' lost the hunt on #' + Z.id + ': a black eye, nothing else', { petId: A.id, hunt: H.n }); }
    var d = day(b), paid = C.huntDay[src] !== d; if (paid) { C.huntDay[src] = d; H.steal = cemSteal(w, A, Z, b, true); earnSpin(w, src, b, r.tx_hash, 'zombie-hunter', 1); H.spin = 1; }
    A.zHunts = (A.zHunts || 0) + 1; C.huntedBy[src] = (C.huntedBy[src] || 0) + 1;
    if (huntRulesOn(b)) { var old = Z.owner; /* Capture moves the pet, never an on-chain token or the old owner's gear. */
      wornOf(w, Z.id).forEach(function (g) { g.on = null; }); Object.keys(w.items || {}).forEach(function (id) { var g = w.items[id]; if (g.bag === Z.id) g.bag = null; }); if (w.bags) delete w.bags[Z.id];
      lookSweep(w, b); Object.keys(w.lookCopies || {}).forEach(function (id) { var c = w.lookCopies[id]; if (c.at === Z.id) c.at = null; }); if (Z.flameLooks) Z.flameLooks = []; (w.lookOwners || (w.lookOwners = {}))[Z.id] = src; lookDirty(w, Z);
      if (Z.deed) { Z.keepsake = Z.deed; if (w.deeds && w.deeds[Z.deed]) w.deeds[Z.deed].untied = b; Z.deed = null; }
      noteGot(w, Z, src); Z.owner = src; Z.lastGot = b; Z.movedAt = b; if (Z.pob) { Z.pob = false; Z.pobLost = b; }
      Z.zombie.rpl = []; Z.zombie.captured = { from: old, by: src, block: b, hunter: A.id, tx: r.tx_hash }; Z.zombie.fedAt = b; liveAt(w, Z, b);
      H.captured = true; H.feedBy = cemDue(b, CEM_FERAL_BLOCKS, b); H.crumbleAt = cemDue(b, CEM_FERAL_BLOCKS + CEM_CRUMBLE_BLOCKS, b);
      return L(r, 'hunt', '#' + A.id + ' captured #' + Z.id + ': now your zombie · feed it Discarded pets before block ' + H.feedBy + (paid ? ' · +2% of its power, +1 saved spin, Zombie Hunter badge' : ' · daily spin already earned'), { petId: A.id, hunt: H.n }); }
    cemEnd(w, Z, 'hunted', b, { by: src, petId: A.id, tx: r.tx_hash });
    return L(r, 'hunt', '#' + A.id + ' hunted #' + Z.id + ': laid to rest for good' + (paid ? ' · +2% of its power, +1 saved spin, Zombie Hunter badge' : ' · (one hunt reward per wallet per chain day)'), { petId: A.id, hunt: H.n }); }
  function cemIds(t) { return t.ids || []; }
  /** cemSeance(w, r, t, amt, L): SEANCE ALWAYS RAISES (from ACTIVATE_SEANCE_RAISES_BLOCK). seance / raise are held to the end of their block
   * (A.pend, finished by cemFlush); alt / altg are the sender's own seance parts. */
  function cemSeance(w, r, t, amt, L) { var b = r.block_index, src = r.source, C = cemW(w), k = t.action, G = w.byId[t.grave], ck = k === 'alt' || k === 'altg' ? 'pledge' : k, nm = ck === 'pledge' ? 'seance part' : k;
    if (below(w, amt, cemBase(ck, b), b)) return L(r, 'rejected', nm + ': below cost ' + cemCost(w, ck, b));
    var gw = cemGraveWhy(w, G, src, b); if (gw) return L(r, 'rejected', nm + ': ' + gw);
    var A = C.altars[G.id]; if (A && A.status !== 'open') A = null; var P = A && A.pend;
    if (P && P.src !== src) return L(r, 'rejected', nm + ': #' + G.id + ' already rises in this block for the seance that landed first (nothing used)');
    function hold(A) { A.pend = { src: src, b: b, tx: r.tx_hash, amt: amt, k: k, e: L(r, 'seance', k + ' #' + G.id + ': it rises for you at the end of block ' + b) }; (C.pend = C.pend || []).push(A); return A.pend.e; }
    if (k === 'raise') { if (P) return L(r, 'rejected', 'raise: your seance on #' + G.id + ' already rises in this block');
      if (!A || !A.pledges.some(function (pl) { return pl.src === src; })) return L(r, 'rejected', 'raise: nothing of yours is held on #' + G.id + ' (hold a seance)'); return hold(A); }
    var pr = cemPledge(w, G, src, b, r.tx_hash, k === 'altg' ? [] : cemIds(t), k === 'altg' ? cemIds(t) : []); if (pr.why) return L(r, 'rejected', nm + ': ' + pr.why);
    var pl = pr.A.pledges[pr.A.pledges.length - 1], n = pl.pets.length + pl.gear.length; pl.part = 1; if (seanceOn(pr.A.opened)) pr.A.closesAt = Math.max(pr.A.closesAt, b + CEM_POOL_BLOCKS);
    if (k === 'seance' && !P) return hold(pr.A);
    return L(r, 'spart', 'seance part on #' + G.id + ': ' + n + (n === 1 ? ' piece' : ' pieces') + ' held for your seance' + (P ? ' (it rises at the end of this block)' : ' until block ' + pr.A.closesAt)); }
  /** cemHandle(w, r, t, amt, bh, L): every cemetery tag. Returns a log entry. */
  function cemHandle(w, r, t, amt, bh, L) { var b = r.block_index, src = r.source, C = cemW(w), k = t.action;
    if ((k === 'seance' || k === 'alt' || k === 'altg' || k === 'raise') && seanceOn(b)) return cemSeance(w, r, t, amt, L);
    if (k === 'seance' || k === 'alt' || k === 'altg' || k === 'raise') { var G = w.byId[t.grave], kind = k === 'seance' ? 'seance' : k === 'raise' ? 'raise' : 'pledge';
      if (below(w, amt, cemBase(kind, b), b)) return L(r, 'rejected', kind + ': below cost ' + cemCost(w, kind, b));
      var gw = cemGraveWhy(w, G, src, b); if (gw) return L(r, 'rejected', kind + ': ' + gw);
      var A = C.altars[G.id]; if (A && A.status !== 'open') A = null;
      if (k === 'raise') { if (!A) return L(r, 'rejected', 'raise: no open altar on #' + G.id); var ck = cemCheck(w, A, b); if (ck.top !== src) return L(r, 'rejected', 'raise: only the top giver can raise');
        var rz = cemRaise(w, A, b, r.tx_hash); if (rz.why) return L(r, 'rejected', 'raise: ' + rz.why); return L(r, 'raise', rz.msg, { petId: G.id }); }
      var pr = cemPledge(w, G, src, b, r.tx_hash, k === 'altg' ? [] : cemIds(t), k === 'altg' ? cemIds(t) : []); if (pr.why) return L(r, 'rejected', kind + ': ' + pr.why);
      if (k === 'seance') { if (A) pr.A.pool = true; var top = cemCheck(w, pr.A, b).top; /* a seance on an open pool counts as a pledge, and raises at once if it makes the sender top giver */
        if (top === src) { var sz = cemRaise(w, pr.A, b, r.tx_hash); if (!sz.why) return L(r, 'raise', sz.msg, { petId: G.id });
          if (!A) { cemDissolve(w, pr.A, b, 'missed'); return L(r, 'rejected', 'seance: ' + sz.why); } } /* solo seance that misses the minimum: nothing used up */
        return L(r, 'pledge', 'seance pledge on #' + G.id + ' (pool open, top giver is ' + (top || '').slice(0, 10) + '…)', { petId: G.id }); }
      return L(r, 'pledge', 'pledged to the altar on #' + G.id + ' (closes at block ' + pr.A.closesAt + ')', { petId: G.id }); }
    var Z = w.byId[t.zombie]; if (Z) liveAt(w, Z, b);
    var zw = !Z ? 'no such zombie' : !isZ(Z) ? 'not a zombie' : Z.owner !== src ? 'zombie owner only' : null;
    if (!zw && isMythicFed(Z)) zw = 'a Mythic-fed zombie is cured forever: no zombie meals, no Resurrection'; /* MYTHIC GOD (only ever set after its gate) */
    /* MYTHIC ZFEED (owner Nov 11 2026 8:43 PM CT: Mythic zombies can be fed to full power). Before ACTIVATE_MYTHIC_ZFEED_BLOCK the
     * rejection text is exactly "a Mythic zombie never eats", so replay matches. From that block this guard is skipped and the meal
     * line below runs unchanged: s = min(0.95, MEAL_SHARE[meal tier] × (ripe ? 1.5 : 1) × grave factor); keep = round6(keep × (1 − s));
     * fedAt = this block (feral and crumble restart); stats via cemSetStats, which stops at z.cap (MG.ZCAP = 3 on a Mythic zombie).
     * Grave factor for the meal is CEM_GRAVE_FACTOR[cemTier(Z.tier)] — the zombie's own rarity (Common 1, Uncommon 0.8, Rare 0.6,
     * Legendary 0.4) — not MG.GRAVE_FACTOR (0.5). 0.5 is only the raise-time factor on a violet grave, and it is multiplied by the age
     * factor there. A meal is not a raise. Mythic is a stage, so Z.tier is still that pet's rarity, and this is the factor every other
     * zombie meal already uses. A Legendary Mythic zombie therefore gains from a meal exactly as a Legendary zombie does, and the 3× cap
     * is what stops the climb. Mythics still cannot be the meal (cemOfferWhy). Unleash, Resurrection and GOD_BOOST are untouched. */
    if (!zw && k === 'zfeed' && isMythicZ(Z) && !mythicZfeedOn(b)) zw = 'a Mythic zombie never eats';
    if (k === 'zfeed') { if (below(w, amt, CEM_COSTS.zmeal, b)) return L(r, 'rejected', 'zombie meal: below cost ' + cemCost(w, 'zmeal', b)); if (zw) return L(r, 'rejected', 'zombie meal: ' + zw);
      var bad = null, meals = []; cemIds(t).forEach(function (id) { if (bad) return; var p = w.byId[id], y = id === Z.id ? 'itself' : cemOfferWhy(w, p, src, b); if (y) bad = '#' + id + ': ' + y; else meals.push(p); });
      if (bad) return L(r, 'rejected', 'zombie meal: ' + bad); if (!meals.length) return L(r, 'rejected', 'zombie meal: nothing to eat');
      var z = Z.zombie, gf = CEM_GRAVE_FACTOR[cemTier(Z.tier)]; meals.forEach(function (p) { var s = Math.min(CEM_SHARE_MAX, CEM_MEAL_SHARE[cemTier(p.tier)] * (p.neglected ? CEM_RIPE : 1) * gf); z.keep = cemR6(z.keep * (1 - s)); z.meals++; cemUse(w, p, 'eaten by #' + Z.id, b); });
      z.fedAt = b; liveAt(w, Z, b); cemSetStats(Z); return L(r, 'zfeed', '#' + Z.id + ' ate ' + meals.length + ' pet' + (meals.length === 1 ? '' : 's') + ' (#' + meals.map(function (p) { return p.id; }).join(', #') + '): hunger full', { petId: Z.id }); }
    if (k === 'rpl' || k === 'rplg') { if (below(w, amt, CEM_COSTS.rpl, b)) return L(r, 'rejected', 'Resurrection pledge: below cost ' + cemCost(w, 'rpl', b)); if (zw) return L(r, 'rejected', 'Resurrection pledge: ' + zw);
      var bad2 = null, add = []; cemIds(t).forEach(function (id) { if (bad2) return; if (k === 'rpl') { var p = w.byId[id], y = id === Z.id ? 'itself' : cemOfferWhy(w, p, src, b); if (y) bad2 = '#' + id + ': ' + y; else if (Z.zombie.rpl.some(function (e) { return e.id === id; })) bad2 = '#' + id + ': already pledged'; else add.push({ id: id }); }
        else { var g = w.items['g' + id], y2 = cemGearWhy(w, g, src, b); if (y2) bad2 = 'gear g' + id + ': ' + y2; else if (Z.zombie.rpl.some(function (e) { return e.gid === 'g' + id; })) bad2 = 'gear g' + id + ': already pledged'; else add.push({ gid: 'g' + id }); } });
      if (bad2) return L(r, 'rejected', 'Resurrection pledge: ' + bad2); if (!add.length) return L(r, 'rejected', 'Resurrection pledge: nothing offered');
      Array.prototype.push.apply(Z.zombie.rpl, add); return L(r, 'rpl', 'pledged ' + add.length + ' to the Resurrection of #' + Z.id + ' (' + cemResInfo(w, Z, b).points + ' points)', { petId: Z.id }); }
    if (k === 'resurrect') { if (below(w, amt, CEM_COSTS.resurrect, b)) return L(r, 'rejected', 'Resurrection: below cost ' + cemCost(w, 'resurrect', b)); if (zw) return L(r, 'rejected', 'Resurrection: ' + zw);
      if (Z.zombie.gen > 1 && Z.zPast && Z.zPast.some(function (x) { return x.end && x.end.kind === 'resurrected'; })) return L(r, 'rejected', 'Resurrection: never twice');
      var I = cemResInfo(w, Z, b), rmin = I.min || CEM_RES_MIN; if (I.points < rmin) return L(r, 'rejected', 'Resurrection: needs ' + rmin + ' points, has ' + I.points);
      var mz = isMythicZ(Z), mw2 = mz ? mgResurrectWhy(w, Z, src, b) : null; if (mw2) return L(r, 'rejected', 'Resurrection: ' + mw2); if (!bh) return L(r, 'rejected', 'Resurrection: block hash pending');
      I.pets.forEach(function (p) { cemUse(w, p, 'Resurrection of #' + Z.id, b); }); I.gear.forEach(function (g) { cemSpend(w, g, 'Resurrection of #' + Z.id, b); });
      var n = parseInt(sha(bh + ':' + r.tx_hash + ':resurrect').slice(0, 8), 16) % 10000, need = Math.round(I.chance * 10000), ok = n < need, keepStats = Object.assign({}, Z.stats);
      if (!ok) { cemEnd(w, Z, 'dust', b, { roll: n, need: need, tx: r.tx_hash }); return L(r, 'resurrect', '#' + Z.id + ' Resurrection failed (roll ' + n + ', needed under ' + need + '): turned to dust forever', { petId: Z.id }); }
      Z.zombie.end = { kind: 'resurrected', block: b, roll: n, need: need, tx: r.tx_hash }; (Z.zPast = Z.zPast || []).push(Z.zombie); Z.zombie = null; delete Z.feral;
      var asc = mz ? mgAscend(w, Z, b, r.tx_hash, n, need, I) : null; if (asc) keepStats = asc.stats; /* MYTHIC GOD: death stats + 25%, a Pantheon seat */
      Z.resurrected = { block: b, tx: r.tx_hash, cap: asc ? MG.GOD_CAP : CEM_CAP_RES }; newLife(Z, b); Z.stats = keepStats; Z.cemRoot = Object.assign({}, keepStats); Z.lastFed = b; Z.clockFrom = b; liveAt(w, Z, b);
      var rt = ''; if (retieOn(b) && Z.deed) { rt = '; its token ' + Z.deed + ' is untied (a keepsake): tie a new token with pet:deed'; Z.keepsake = Z.deed; if (w.deeds && w.deeds[Z.deed]) w.deeds[Z.deed].untied = b; Z.deed = null; } /* resurrect-retie: the old token can no longer move it */
      if (asc && !asc.seat.n) return L(r, 'mgrise', '#' + Z.id + ' rose as a MYTHIC GOD with no seat: all ' + MG.SEATS + ' are taken, so it can challenge a seated God (roll ' + n + ', needed under ' + need + ')' + rt, { petId: Z.id, seat: 0 });
      if (asc) return L(r, 'mgrise', '#' + Z.id + ' rose as a MYTHIC GOD: seat ' + asc.seat.n + ' of ' + MG.SEATS + ' in the Pantheon (roll ' + n + ', needed under ' + need + ')' + rt, { petId: Z.id, seat: asc.seat.n });
      return L(r, 'resurrect', '#' + Z.id + ' is ALIVE again with a halo (roll ' + n + ', needed under ' + need + ')' + rt, { petId: Z.id }); }
    return L(r, 'rejected', 'unknown pet: tag (community food)'); }
  /** cemResInfo(w, Z, b): the pledged Resurrection pieces still valid at block b, their points and the chance. */
  function cemResInfo(w, Z, b) { var z = Z && Z.zombie, pets = [], gear = [], pts = 0; if (!z) return { pets: pets, gear: gear, points: 0, chance: 0 };
    z.rpl.forEach(function (e) { if (e.id != null) { var p = w.byId[e.id]; if (!cemOfferWhy(w, p, Z.owner, b, false)) { pets.push(p); pts += cemPts(p); } } else { var g = w.items[e.gid]; if (!cemGearWhy(w, g, Z.owner, b)) { gear.push(g); pts += cemPts(g); } } });
    var hw = cemHw(b), P = pts + (hw ? CEM_RES_HW_PTS : 0), ch = Math.min(hw ? CEM_RES_HW_TOP : CEM_RES_TOP, CEM_RES_BASE + CEM_RES_SPAN * (P / (P + 100)));
    var o = { pets: pets, gear: gear, points: pts, bonus: hw ? CEM_RES_HW_PTS : 0, chance: Math.round(ch * 10000) / 10000 }; return Z.mgDead ? mgResInfo(w, Z, b, o) : o; }
  /** cemView(w, p, b): display info for a grave / zombie (UI only; never read by replay). */
  function cemView(w, p, b) { if (!p) return null; b = b != null ? b : (w.tip || 0) + 1; liveAt(w, p, b); var z = p.zombie, o = { id: p.id };
    if (isZ(p)) { o.zombie = true; o.feral = !!p.feral; if (z.mfed) { o.mfed = z.mfed; o.hungerLeft = null; o.crumbleIn = null; o.hunger = 1; } else { var zSpan = span(b, z.fedAt); o.hungerLeft = Math.max(0, CEM_FERAL_BLOCKS - zSpan); o.crumbleIn = Math.max(0, CEM_FERAL_BLOCKS + CEM_CRUMBLE_BLOCKS - zSpan); o.hunger = Math.max(0, Math.min(1, o.hungerLeft / CEM_FERAL_BLOCKS)); } o.mythic = !!z.mythic; if (z.unleash) o.unleash = z.unleash;
      o.times = cemR6(cemTimes(z)); o.milestone = cemMilestone(o.times); o.power = Math.round(cemPower(z)); o.deathPower = cemDeathPower(z); o.ceiling = Math.round(cemDeathPower(z) * z.cap); o.cap = z.cap;
      o.by = z.by; o.prevOwner = z.prevOwner; o.givers = z.givers; o.hw = z.hw; o.firstRise = !!z.firstRise; o.meals = z.meals; o.res = cemResInfo(w, p, b); return o; }
    o.grave = !!p.dead && !p.community && !p.released; o.state = p.graveState || (p.resurrected ? 'halo' : null); var rest = huntRulesOn(b) && huntRest(p); if (rest) { o.rest = rest; o.state = 'resting'; }
    var hs = o.grave ? mythicHeadStart(w, p, b) : null; if (hs) o.headStart = hs; o.why = o.grave ? cemGraveWhy(w, p, rest ? rest.owner : (hs ? hs.owner : CEM_OWNER_ADDR), b) : null;
    if (o.grave) { o.ageFactor = cemAgeFactor(p, b); o.graveFactor = CEM_GRAVE_FACTOR[cemTier(p.tier)]; o.need = Math.max(0, cemTier(p.tier) - 1); o.crumbles = p.zCrumbles || 0; var A = w.cem && w.cem.altars[p.id]; if (A && A.status === 'open') { var ck = cemCheck(w, A, b); o.altar = { closesAt: A.closesAt, closesIn: Math.max(0, A.closesAt - b), top: ck.top, givers: ck.givers, seance: seanceOn(b), legacy: !seanceOn(A.opened) }; } }
    if (p.zPast && p.zPast.length) { var last = p.zPast[p.zPast.length - 1]; o.lastEnd = last.end; o.raisedBy = last.by; }
    return o; }
  /** cemHeld(w, gid, me, b): SEANCE ALWAYS RAISES. My own pieces still held on grave gid's altar (UI only): { pets, gear, n, closesAt } or null. */
  function cemHeld(w, gid, me, b) { var A = w.cem && w.cem.altars[gid]; if (!A || A.status !== 'open' || !me) return null; var ck = cemCheck(w, A, b != null ? b : (w.tip || 0) + 1, me);
    var n = ck.pets.length + ck.gear.length; return n ? { pets: ck.pets.map(function (e) { return e.p.id; }), gear: ck.gear.map(function (e) { return e.g.gid; }), n: n, closesAt: A.closesAt } : null; }
  /** cemPreview(w, G, pets, gear, b): what a raise with these offerings would make (UI only). */
  function cemPreview(w, G, pets, gear, b) { var gf = (G.mgDead ? MG.GRAVE_FACTOR : CEM_GRAVE_FACTOR[cemTier(G.tier)]) * cemAgeFactor(G, b), keep = 1, list = [];
    (pets || []).forEach(function (p) { liveAt(w, p, b); var s = Math.min(CEM_SHARE_MAX, cemPetShare(p, b) * gf); keep *= 1 - s; list.push({ id: p.id, share: s, ripe: !!p.neglected }); });
    (gear || []).forEach(function (g) { var s = Math.min(CEM_SHARE_MAX, cemGearShare(g, b) * gf); keep *= 1 - s; list.push({ gid: g.gid, share: s }); });
    cemGraveGear(w, G).offer.forEach(function (g) { var s = Math.min(CEM_SHARE_MAX, cemGearShare(g, b) * gf); keep *= 1 - s; list.push({ gid: g.gid, share: s, grave: true }); });
    if (huntRulesOn(b) && huntRest(G)) keep = 1;
    var times = Math.min(G.mgDead ? MG.ZCAP : CEM_CAP, 1 + 2 * (1 - keep)), dp = CEM_STATS.reduce(function (a, k) { return a + ((G.zDeath || G.stats)[k] || 0); }, 0);
    return { times: cemR6(times), milestone: cemMilestone(times), power: Math.round(dp * times), deathPower: dp, ceiling: dp * (G.mgDead ? MG.ZCAP : CEM_CAP), list: list, gf: gf }; }
  /** cemGraves(w, b, q): the grave finder list (UI). q = { tier, stage, minDays, maxDays, diff, text, sort: 'rarest' | 'newest' | 'oldest' | 'easiest' | 'strongest' | 'id' }. */
  function cemGraves(w, b, q) { q = q || {}; b = b != null ? b : (w.tip || 0) + 1; var out = [], txt = String(q.text || '').trim().toLowerCase().replace(/^#/, '');
    w.pets.forEach(function (p) { if (p.community || p.released || isZ(p)) return; liveAt(w, p, b); if (!p.dead) return; var st = p.graveState || (p.resurrected ? 'halo' : null), rest = huntRulesOn(b) && huntRest(p); if (rest) st = 'resting';
      var d0 = p.zFirstDeath != null ? p.zFirstDeath : p.deathBlock, days = Math.max(0, day(b) - day(d0)), need = p.mgDead ? Math.max(MG.NEED_TIER, cemTier(p.tier) - 1) : Math.max(0, cemTier(p.tier) - 1), dp = CEM_STATS.reduce(function (a, k) { return a + ((p.zDeath || p.stats)[k] || 0); }, 0);
      var diff = st ? 'closed' : (p.mgDead || cemTier(p.tier) >= 3) ? 'hard' : cemTier(p.tier) === 2 ? 'medium' : 'easy', A = w.cem && w.cem.altars[p.id];
      out.push({ id: p.id, name: p.name || null, species: p.species, tier: cemTier(p.tier), tierLabel: TIER_LABELS[cemTier(p.tier)], stage: p.stage, stageName: STAGE_NAMES[p.stage], daysDead: days, deathBlock: d0, owner: p.owner,
        need: need, needLabel: TIER_LABELS[need] + '+', diff: diff, state: st, open: !!(A && A.status === 'open'), crumbles: p.zCrumbles || 0, deathPower: dp, ageFactor: rest ? 1 : cemAgeFactor(p, b), restUntil: rest ? rest.until : null, restOwner: rest ? rest.owner : null, raisable: rest ? b >= rest.until : !st, mythic: !!p.mgDead }); });
    out = out.filter(function (g) { if (q.tier != null && q.tier !== '' && g.tier !== Number(q.tier)) return false; if (q.stage != null && q.stage !== '' && g.stage !== Number(q.stage)) return false;
      if (q.minDays != null && g.daysDead < q.minDays) return false; if (q.maxDays != null && g.daysDead > q.maxDays) return false; if (q.diff && g.diff !== q.diff) return false; if (q.raisable && !g.raisable) return false;
      if (txt && String(g.id) !== txt && (g.name || '').toLowerCase().indexOf(txt) < 0 && String(g.species).toLowerCase().indexOf(txt) < 0) return false; return true; });
    var S = { rarest: function (x, y) { return y.tier - x.tier || y.deathPower - x.deathPower || x.daysDead - y.daysDead || x.id - y.id; }, newest: function (x, y) { return x.daysDead - y.daysDead || y.deathBlock - x.deathBlock || x.id - y.id; },
      oldest: function (x, y) { return y.daysDead - x.daysDead || x.deathBlock - y.deathBlock || x.id - y.id; }, easiest: function (x, y) { return x.need - y.need || y.ageFactor - x.ageFactor || x.id - y.id; },
      strongest: function (x, y) { return y.deathPower - x.deathPower || x.id - y.id; }, id: function (x, y) { return x.id - y.id; } };
    out.sort(S[q.sort] || S.rarest); return out; }
  function cemList(ids) { return ids.map(function (x) { return Number(x).toString(32).toUpperCase(); }).join('.'); }
  function cemPlan(w, kind, id, ids, b) { b = b != null ? b : (w.tip || 0) + 1; var tg = { seance: 'seance', pledge: 'alt', gear: 'altg', raise: 'raise', zfeed: 'zfeed', rpl: 'rpl', rplg: 'rplg', resurrect: 'resurrect' }[kind];
    var ck = kind === 'gear' ? 'pledge' : kind === 'rplg' ? 'rpl' : kind === 'zfeed' ? 'zmeal' : kind, s = ids && ids.length ? (ids.slice().sort(function (a, c) { return a - c; })) : null;
    var tag = 'pet:' + tg + ':' + id + (s ? ':' + cemList(s) : ''); return { tag: tag, amount: cemCost(w, ck, b), petId: id, ok: Buffer_len(tag) <= MAX_TAG_BYTES, label: (seanceOn(b) && (kind === 'pledge' || kind === 'gear') ? 'seance ' + (kind === 'gear' ? 'gear' : 'part') : kind) + ' #' + id }; }
  function cemHuntPlan(w, hunter, zombie, b) { b = b != null ? b : (w.tip || 0) + 1; var q = huntQuote(w, hunter, zombie, b); return { credit: q.credit, grudge: q.bonus, tag: 'pet:fight:' + hunter + ':' + zombie, amount: q.amount, label: 'Hunt #' + zombie + ' with #' + hunter }; }
  /** cemSendWhy(w, t, me, b, pend): the send guard for cemetery tags and hunts (UI only, mirrors cemHandle / cemHunt; never read by replay).
   * Returns words for a burn the replay would reject, or null. pend = parsed tags of my unconfirmed burns. */
  function cemSendWhy(w, t, me, b, pend) { if (!cemOn(b)) return 'the cemetery loop opens at block ' + (ACTIVATE_CEMETERY_LOOP_BLOCK == null ? '(not set yet)' : ACTIVATE_CEMETERY_LOOP_BLOCK);
    pend = (pend || []).map(function (q) { return q && q.action === 'cemr' ? cemRunsResolve(w, me, q, b) : q; }); var k = t.action, C = cemW(w), ids = cemIds(t), dup = {}, i, y;
    function busy(id) { return pend.some(function (q) { return q !== t && CEM_ACTIONS[q.action] && q.action !== 'altg' && q.action !== 'rplg' && (q.ids || []).indexOf(id) >= 0; }); }
    if (k === 'seance' || k === 'alt' || k === 'altg' || k === 'raise') { var G = w.byId[t.grave], gw = cemGraveWhy(w, G, me, b); if (gw) return gw;
      var A = C.altars[G.id]; if (A && A.status !== 'open') A = null;
      if (k === 'raise') { var pq = pend.some(function (q) { return (q.action === 'alt' || q.action === 'altg' || q.action === 'seance') && q.grave === G.id; });
        if (seanceOn(b)) { if (!pq && !(A && A.pledges.some(function (pl) { return pl.src === me; }))) return 'nothing of yours is held on #' + G.id + ': hold a seance'; return null; } /* SEANCE ALWAYS RAISES: finish your own seance */
        if (!A && !pq) return 'no open altar on #' + G.id; return null; }
      for (i = 0; i < ids.length; i++) { if (dup[ids[i]]) return 'listed twice'; dup[ids[i]] = 1;
        if (k === 'altg') { y = cemGearWhy(w, w.items['g' + ids[i]], me, b); if (y) return 'gear g' + ids[i] + ': ' + y; }
        else { if (ids[i] === G.id) return 'the grave itself cannot be offered'; y = cemOfferWhy(w, w.byId[ids[i]], me, b); if (y) return '#' + ids[i] + ': ' + y; if (busy(ids[i])) return '#' + ids[i] + ' is already in a burn of yours that is not confirmed yet'; } }
      if (!ids.length) return 'nothing offered'; return null; }
    if (k === 'zfeed' || k === 'rpl' || k === 'rplg' || k === 'resurrect') { var Z = w.byId[t.zombie]; if (Z) liveAt(w, Z, b); if (!Z) return 'no such zombie'; if (!isZ(Z)) return 'not a zombie'; if (Z.owner !== me) return 'only the zombie owner can do this';
      if (k === 'zfeed' && isMythicZ(Z) && !mythicZfeedOn(b)) return 'a Mythic zombie never eats'; /* same words as cemHandle, until ACTIVATE_MYTHIC_ZFEED_BLOCK; UI only */
      if (k === 'resurrect') { if (Z.zombie.gen > 1 && Z.zPast && Z.zPast.some(function (x) { return x.end && x.end.kind === 'resurrected'; })) return 'never twice'; var I = cemResInfo(w, Z, b); if (I.points < CEM_RES_MIN) return 'needs ' + CEM_RES_MIN + ' points, has ' + I.points; return null; }
      for (i = 0; i < ids.length; i++) { if (dup[ids[i]]) return 'listed twice'; dup[ids[i]] = 1;
        if (k === 'rplg') { y = cemGearWhy(w, w.items['g' + ids[i]], me, b); if (y) return 'gear g' + ids[i] + ': ' + y; }
        else { if (ids[i] === Z.id) return 'a zombie cannot eat itself'; y = cemOfferWhy(w, w.byId[ids[i]], me, b, k !== 'rpl'); if (y) return '#' + ids[i] + ': ' + y; if (busy(ids[i])) return '#' + ids[i] + ' is already in a burn of yours that is not confirmed yet'; } }
      if (!ids.length) return 'nothing offered'; return null; }
    return null; }
  /** huntWhy(w, hunter, zombie, me, b): can my pet hunt this zombie now? (UI) */
  function cemHuntWhy(w, a, z, me, b) { var A = w.byId[a], Z = w.byId[z]; if (Z) liveAt(w, Z, b); if (A) liveAt(w, A, b); if (!cemOn(b)) return 'the cemetery loop is not open yet';
    if (!isZ(Z)) return 'not a zombie'; if (!Z.feral) return 'only a feral zombie can be hunted'; if (mgSafeOn(b) && mgPending(w, Z.id)) return 'it is unleashed and waits for its Mythic meal: it can\'t be hunted until then'; if (!A || A.owner !== me) return 'hunter must be your pet'; if (Z.owner === me) return 'you cannot hunt your own zombie'; if (A.id === Z.id) return 'cannot fight itself';
    var f = fightable(A, b); if (f) return f; if (A.fightDays && A.fightDays[day(b)]) return 'one battle per pet per 144-block day'; if (inOpenFight(w, A.id, b)) return 'pet already has an open challenge'; return null; }
  var CEM_ACTIONS = { seance: 1, alt: 1, altg: 1, raise: 1, zfeed: 1, rpl: 1, rplg: 1, resurrect: 1 };
  /* ===================== MYTHIC GOD LOOP (branch mythic-god, owner approved Oct 31 2026 5:18 PM CT [pt2522u] "Yes on all") =====================
   * ACTIVE from block 974074 (ACTIVATE_MYTHIC_UNLEASH_BLOCK); before it pet:unleash is an unknown tag (community food) and nothing below runs: replay SAME.
   * Spec: previews/mythic-god/PROPOSAL.md.
   *  UNLEASH   pet:unleash:Z (decimal zombie id), MG_COSTS.unleash base. Z must be the sender's own FERAL zombie (starving), not Mythic-fed, not a
   *            Mythic zombie, no unleash already waiting, and the meal block (burn + 6) must come before it crumbles (last burn block = fedAt + 857).
   *            One accepted unleash per wallet every 4,320 blocks (30 days), counted from the burn. The wallet must own at least one edible Mythic
   *            and the Pantheon must still have a free seat (21 ever). Rejected burns use nothing up.
   *  THE MEAL  at the meal block (start of block burn + 6, before its burns): the sender's edible Mythics at that block, sorted by id; the pick is
   *            sha(mealBlockHash + ':' + Z + ':mg-meal') % n. Edible = alive, Mythic, owned by the sender for 4,320+ blocks (lastGot, else hatch),
   *            never 1 of 1 / edition (supreme, contest, Burn Lord), the owner's #1, #2 or #13, community, tokenized (deed), listed in the shop, cold, on a quest, in an open
   *            fight, a zombie, a God or already eaten. Moving other Mythics out before the meal block steers the pick (allowed by the owner).
   *            Cancelled (nothing eaten, the burn stays burned) if Z was hunted, crumbled, left the wallet, or nothing is edible at the meal block.
   *  FED       the eater gets +30% of the eaten Mythic's stats as bonus, its cap goes to 4 times and it is cured forever: never feral, never crumbles,
   *            so it can't be hunted; it takes no zombie meals, no Resurrection pledges and no Resurrection; it can't unleash again.
   *  GRAVE     the eaten Mythic is dead at the meal block (p.mgDead) and leaves a violet Mythic grave. Raising it needs 1 Legendary offering
   *            (pet or gear); grave factor 0.5 times the age factor; cap 3. Before ACTIVATE_MYTHIC_ZFEED_BLOCK a Mythic zombie takes no
   *            zombie meals (the log text stays "a Mythic zombie never eats"). From that block it takes pet:zfeed with the ordinary meal
   *            formula: grave factor CEM_GRAVE_FACTOR of its rarity, not this 0.5 (see cemHandle). It still never unleashes.
   *  RISE      pet:resurrect on a Mythic zombie: needs 66 points; chance 3% + 45% times P/(P+150), top 40% (Halloween: +10 points, top 50%).
   *            Blocked (nothing used) when the Pantheon is full or the wallet made a Mythic God in the last 4,320 blocks. One try: fail = dust.
   *            WIN = a Mythic God: its Mythic stats at death plus 25%, cap 4 times, never dies, Moon Ward (the first battle loss each 144-block day
   *            costs no gear and no black eye), breeding cooldown 2 times, a Pantheon seat 1..21 in order. */
  var ACTIVATE_MYTHIC_UNLEASH_BLOCK = 974074; /* owner Oct 31 2026 9:01 PM CT [pt2525u] "Send it": Counterparty tip 974,068 + 6 at deploy (replay SAME: no snapshot reaches it) */
  /* MYTHIC ZOMBIE MEALS (owner Nov 11 2026 8:43 PM CT: "Change the rule so Mythic zombies can be fed to full power").
   * LIVE at block 975529, the same block as ACTIVATE_MYTHIC_HEADSTART_BLOCK (Counterparty tip 975523 + 6, read from node.xcpets.fun just before go-live). No burn reaches it yet, so replay of history stays SAME.
   * FULL POWER GRANT (same decision, 8:50 PM CT): once, at this same block, MZ_FULL_ID is set to full zombie power if it is still JP_TO's risen
   * Mythic zombie. JP_TO is the wallet that received the Wizard grants. keep = 0, so cemMult = min(cap, 3) = MG.ZCAP = 3, then cemSetStats.
   * With no zombie bonus that is exactly 3 times death stats; a bonus still applies and the 3 times cap still holds. fedAt is not moved.
   * Stamped at the activation block (not the tip), so every replay that has reached the block stores the same pet. One time (w.mzFullGranted). */
  var ACTIVATE_MYTHIC_ZFEED_BLOCK = 975529; /* tip 975523 + 6, same block as the Mythic owner head start */
  var MZ_FULL_ID = 1765; /* the one Mythic zombie owned by JP_TO in the block 975513 feed (Sabo). Alive, stage Mythic, death clock 976363 = seance block 975499 + 864. The 975507 feed had the same single candidate. */
  var MZ_FULL_TO = JP_TO;
  function mythicZfeedOn(b) { return ACTIVATE_MYTHIC_ZFEED_BLOCK != null && b != null && b >= ACTIVATE_MYTHIC_ZFEED_BLOCK; }
  function _setMythicZfeedActivation(b) { ACTIVATE_MYTHIC_ZFEED_BLOCK = b == null ? null : Number(b); }
  function _setMythicZFullId(id) { MZ_FULL_ID = id == null ? 1765 : Number(id); }
  function _setMythicZFullWallet(a) { MZ_FULL_TO = a || JP_TO; }
  function grantMythicZFull(w, b) { var G = ACTIVATE_MYTHIC_ZFEED_BLOCK; if (!mythicZfeedOn(b) || w.mzFullGranted) return; w.mzFullGranted = G;
    var p = w.byId[MZ_FULL_ID]; if (!p || p.owner !== MZ_FULL_TO || !isMythicZ(p) || p.zombie.mzFull) return; var z = p.zombie;
    z.keep = 0; z.mzFull = { block: G }; cemSetStats(p);
    w.log.push({ block: G, tx: null, kind: 'mzfull', petId: p.id, msg: '#' + p.id + ' stands at full zombie power: 3 times its death stats' }); }
  var MG_COSTS = { unleash: 690 }; /* base XCPETS (halvings + Fire Sales via costAt / below): 172.5 XCPETS in the Halving 2 era (1/4), owner confirmed Oct 31 2026 9:01 PM CT [pt2525u] */
  var MG_NEVER_EAT = { 1: 1, 2: 1, 13: 1 }; /* the owner's pets #1, #2 and #13 are never eaten (owner Oct 31 2026 9:01 PM CT [pt2525u]) */
  var MG = { DELAY: 6, HOLD: 4320, WALLET_GAP: 4320, GOD_GAP: 4320, SEATS: 21, FED_SHARE: 0.30, FED_CAP: 4, GRAVE_FACTOR: 0.5, ZCAP: 3, NEED_TIER: 3,
    RES_MIN: 66, RES_BASE: 0.03, RES_SPAN: 0.45, RES_K: 150, RES_TOP: 0.40, RES_HW_TOP: 0.50, RES_HW_PTS: 10, GOD_BOOST: 1.25, GOD_CAP: 4, BREED_COOL_MULT: 2 };
  function mgOn(b) { return ACTIVATE_MYTHIC_UNLEASH_BLOCK != null && b != null && b >= ACTIVATE_MYTHIC_UNLEASH_BLOCK && cemOn(b); }
  /* MYTHIC SAFE TICKS (owner Nov 26 2026 [Jake: "maybe you tick the ones you dont want eaten. people have a lot"], picked "Safe ticks, small extra burn").
   * From ACTIVATE_MG_SAFE_BLOCK (before it pet:ms / pet:mu are unknown tags, community food, and nothing below runs: replay SAME):
   *  SAFE      pet:ms:ID.ID… (base 32 ids, strictly ascending, like pet:sk; whole tag <= 34 bytes) marks the sender's own Mythics as kept safe:
   *            an unleash never eats them (mgEdibleWhy). pet:mu:ID.ID… takes the mark off. Any amount (the page sends 1 dander). The mark is the
   *            owner's: p.mgSafe = sender, so a pet that changes hands is no longer marked for the new owner. Pets that are not the sender's
   *            living Mythics are skipped; a burn that changes nothing is rejected.
   *  NO HUNT   a zombie with an unleash waiting for its meal can't be hunted (cemHuntWhy): a hunt in those 6 blocks called the unleash off and the
   *            XCPETS were spent for nothing (found Nov 26 2026).
   *  GAP BACK  an unleash called off at its meal block (left the wallet, crumbled, nothing it could eat) no longer uses up the wallet's 30-day turn:
   *            the turn goes back to what it was before that burn. */
  /* NO UNLEASH WAIT (owner Nov 26 2026 [Jake: "the 30 day rule is pointless it seems"]): from the same block a wallet may unleash again whenever it
   * has another starving zombie, and (owner picked "Unleash and God limits") the one Mythic God per wallet every 30 days limit (GOD_GAP) goes too. */
  var MG_UNLEASH_GAP_OFF = true, MG_GOD_GAP_OFF = true;
  var ACTIVATE_MG_SAFE_BLOCK = 977650; /* PREVIEW: re-set to Counterparty tip + ~18 at merge */
  function mgSafeOn(b) { return ACTIVATE_MG_SAFE_BLOCK != null && b != null && b >= ACTIVATE_MG_SAFE_BLOCK && mgOn(b); }
  function _setMgSafeActivation(b) { ACTIVATE_MG_SAFE_BLOCK = b == null ? null : Number(b); }
  function isMythicPet(p) { return !!(p && (p.stage === 5 || p.mythicCare || p.ascended) && isMythic(p)); }
  /** mgSafeMarkWhy(w, p, src, b): why pet p can NOT take a safe mark from src at block b (null = it can). */
  function mgSafeMarkWhy(w, p, src, b) { if (!p) return 'no such pet'; liveAt(w, p, b); if (p.owner !== src) return 'not yours'; if (p.released || p.dead) return 'not alive'; if (isZ(p)) return 'a zombie'; if (!isMythicPet(p)) return 'not a Mythic'; return null; }
  function mgSafeRun(w, r, t, L) { var b = r.block_index, src = r.source, done = [];
    t.ids.forEach(function (id) { var p = w.byId[id]; if (mgSafeMarkWhy(w, p, src, b)) return; var was = p.mgSafe === src; if (t.un ? !was : was) return; p.mgSafe = t.un ? null : src; done.push(id); });
    if (!done.length) return L(r, 'rejected', (t.un ? 'unsafe' : 'safe') + ': no Mythic of yours changed');
    return L(r, 'mgsafe', (t.un ? 'Can be eaten again: #' : 'Kept safe from unleash: #') + done.join(', #'), { petIds: done, petId: done[0] }); }
  function mgW(w) { var C = cemW(w); return C.mg || (C.mg = { unleash: [], byWallet: {}, godBy: {}, seats: [], meals: [] }); }
  function mgSeatsLeft(w) { var M = w.cem && w.cem.mg; return MG.SEATS - (M ? M.seats.length : 0); }
  function isMythicZ(p) { return !!(p && p.zombie && !p.zombie.end && p.mgDead); }
  function isMythicFed(p) { return !!(p && p.zombie && !p.zombie.end && p.zombie.mfed); }
  function mgHeldSince(p) { return p.lastGot != null ? p.lastGot : p.hatchBlock; }
  /** mgEdibleWhy(w, p, src, b): why Mythic p can NOT be eaten by src's unleash at block b (null = edible). */
  function mgEdibleWhy(w, p, src, b) { if (!p) return 'no such pet'; liveAt(w, p, b);
    if (p.owner !== src) return 'not yours'; if (p.community) return 'community pet'; if (MG_NEVER_EAT[p.id]) return 'the owner\'s pet #' + p.id + ' (never eaten)'; if (p.released) return 'released'; if (p.dead) return 'dead';
    if (!isMythic(p)) return 'not a Mythic'; if (isZ(p)) return 'a zombie'; if (p.mgDead || p.resurrected || p.mythicGod) return 'a God';
    if (isOneOfOne(p) || p.supreme || p.contest || p.burnLord) return '1 of 1 / edition (never eaten)'; if (p.deed) return 'tokenized (never eaten)';
    if (mgSafeOn(b) && p.mgSafe === src) return 'kept safe by you'; if (saleListing(w, p.id, b)) return 'listed in the shop (never eaten)'; if (p.cold) return 'in Cold Storage'; if (questAway(p, b)) return 'away on a quest'; if (inOpenFight(w, p.id, b)) return 'has an open fight';
    var h = mgHeldSince(p); if (h == null || b - h < MG.HOLD) return 'held ' + Math.max(0, b - (h || b)) + ' of ' + MG.HOLD + ' blocks (30 days)';
    return null; }
  function mgEdible(w, src, b) { return w.pets.filter(function (p) { return p.owner === src && (p.stage === 5 || p.mythicCare || p.ascended) && !mgEdibleWhy(w, p, src, b); }).sort(function (a, c) { return a.id - c.id; }); }
  function mgPending(w, zid) { var M = w.cem && w.cem.mg; if (!M) return null; for (var i = 0; i < M.unleash.length; i++) { var U = M.unleash[i]; if (U.zombie === zid && U.status === 'waiting') return U; } return null; }
  /** mgUnleashWhy(w, Z, src, b): can src unleash zombie Z at block b? (the burn check; amount checked by the caller) */
  function mgUnleashWhy(w, Z, src, b) { if (!Z) return 'no such zombie'; liveAt(w, Z, b); if (!isZ(Z)) return 'not a zombie'; if (Z.owner !== src) return 'zombie owner only';
    if (isMythicZ(Z)) return mythicZfeedOn(b) ? 'a Mythic zombie never unleashes' : 'a Mythic zombie never eats'; if (isMythicFed(Z)) return 'already Mythic-fed (cured forever)'; if (!Z.feral) return 'only a starving (feral) zombie can be unleashed';
    if (mgPending(w, Z.id)) return 'already unleashed: eats at block ' + mgPending(w, Z.id).mealAt; if (b + MG.DELAY >= Z.zombie.crumbleAt) return 'too late: it crumbles at block ' + Z.zombie.crumbleAt + ' before the meal block';
    var M = w.cem && w.cem.mg, last = M && M.byWallet[src]; if (last != null && b - last < MG.WALLET_GAP && !(MG_UNLEASH_GAP_OFF && mgSafeOn(b))) return 'one unleash per wallet every 30 days (next from block ' + (last + MG.WALLET_GAP) + ')';
    if (mgFullBlocks(w, b)) return 'the Pantheon is full (21 of 21)'; if (!mgEdible(w, src, b).length) return 'no Mythic it could eat (held 30 days, not 1 of 1, edition, community, listed or tokenized)';
    return null; }
  function mgUnleash(w, r, t, amt, L) { var b = r.block_index, src = r.source, M = mgW(w), Z = w.byId[t.zombie];
    if (below(w, amt, MG_COSTS.unleash, b)) return L(r, 'rejected', 'unleash: below cost ' + costAt(w, MG_COSTS.unleash, b));
    var why = mgUnleashWhy(w, Z, src, b); if (why) return L(r, 'rejected', 'unleash: ' + why);
    var U = { n: M.unleash.length + 1, block: b, tx: r.tx_hash, src: src, zombie: Z.id, mealAt: b + MG.DELAY, status: 'waiting', pool: mgEdible(w, src, b).map(function (p) { return p.id; }) };
    if (mgSafeOn(b)) U.prevGap = M.byWallet[src] != null ? M.byWallet[src] : null; M.unleash.push(U); M.byWallet[src] = b; Z.zombie.unleash = U.n;
    return L(r, 'unleash', '#' + Z.id + ' was UNLEASHED: at block ' + U.mealAt + ' it eats one of ' + U.pool.length + ' Mythic' + (U.pool.length === 1 ? '' : 's') + ' of its owner, picked by that block\'s hash', { petId: Z.id }); }
  /** mgSweep(w, b, H): resolve every waiting unleash whose meal block is <= b and whose block hash is known (replay, before the burns at b). */
  function mgSweep(w, b, H) { if (!mgOn(b) || !w.cem || !w.cem.mg) return; var M = w.cem.mg;
    M.unleash.forEach(function (U) { if (U.status !== 'waiting' || b < U.mealAt) return; var bh = H && H[U.mealAt]; if (!bh) return; var mb = U.mealAt, Z = w.byId[U.zombie];
      if (Z) liveAt(w, Z, mb); var cz = !Z || !isZ(Z) || Z.zombie.unleash !== U.n ? 'it was hunted or crumbled' : Z.owner !== U.src ? 'it left the wallet' : Z.dead ? 'it crumbled' : null;
      var pool = cz ? [] : mgEdible(w, U.src, mb); if (!cz && !pool.length) cz = 'no Mythic it could eat at the meal block';
      if (cz) { U.status = 'cancelled'; U.why = cz; if (Z && Z.zombie && Z.zombie.unleash === U.n) delete Z.zombie.unleash;
        if (mgSafeOn(mb) && U.prevGap !== undefined && M.byWallet[U.src] === U.block) { if (U.prevGap == null) delete M.byWallet[U.src]; else M.byWallet[U.src] = U.prevGap; U.gapBack = true; } /* GAP BACK */
        w.log.push({ block: mb, tx: U.tx, kind: 'mgcancel', petId: U.zombie, msg: 'unleash of #' + U.zombie + ' called off (' + cz + '): nothing eaten' }); return; }
      var k = parseInt(sha(bh + ':' + Z.id + ':mg-meal').slice(0, 8), 16) % pool.length, E = pool[k], z = Z.zombie, took = {};
      E.mgDead = { block: mb, by: Z.id, tx: U.tx, n: U.n, owner: E.owner }; E.pledge = null; liveAt(w, E, mb);
      CEM_STATS.forEach(function (s) { var v = cemR6((E.stats[s] || 0) * MG.FED_SHARE); took[s] = v; z.bonus[s] = cemR6((z.bonus[s] || 0) + v); });
      z.mfed = { block: mb, mythic: E.id, n: U.n, took: took }; z.cap = MG.FED_CAP; delete z.unleash; U.status = 'ate'; U.ate = E.id; U.pick = k; U.of = pool.length;
      M.meals.push({ block: mb, zombie: Z.id, mythic: E.id, owner: U.src, n: U.n }); liveAt(w, Z, mb); cemSetStats(Z);
      w.log.push({ block: mb, tx: U.tx, kind: 'mgmeal', petId: Z.id, mythic: E.id, msg: '#' + Z.id + ' ate the Mythic #' + E.id + (E.name ? ' ' + E.name : '') + ' (' + (k + 1) + ' of ' + pool.length + '): Mythic-fed, cured forever. #' + E.id + ' rests in a Mythic grave' }); }); }
  /** liveAt hook: an eaten Mythic is dead from its meal block until it rises as a Mythic God (a zombie on top is handled by cemLive). */
  function mgLive(p) { if (p.mythicGod) { p.mythicCare = true; p.deathBlock = null; p.dead = false; p.neglected = false; return; }
    if (p.mgDead && !p.mgDead.over) { p.dead = true; p.deathBlock = p.mgDead.block; p.neglected = false; } }
  function mgResInfo(w, Z, b, base) { var hw = cemHw(b), P = base.points + (hw ? MG.RES_HW_PTS : 0), ch = Math.min(hw ? MG.RES_HW_TOP : MG.RES_TOP, MG.RES_BASE + MG.RES_SPAN * (P / (P + MG.RES_K)));
    return Object.assign(base, { bonus: hw ? MG.RES_HW_PTS : 0, chance: Math.round(ch * 10000) / 10000, min: MG.RES_MIN, mythic: true }); }
  /** mgResurrectWhy(w, Z, src, b): extra checks for a Mythic zombie's Resurrection (nothing used up when it fails) */
  function mgResurrectWhy(w, Z, src, b) { if (mgFullBlocks(w, b)) return 'the Pantheon is full (21 of 21)'; var M = w.cem && w.cem.mg, last = M && M.godBy[src];
    if (last != null && b - last < MG.GOD_GAP && !(MG_GOD_GAP_OFF && mgSafeOn(b))) return 'one Mythic God per wallet every 30 days (next from block ' + (last + MG.GOD_GAP) + ')'; return null; }
  function mgAscend(w, Z, b, tx, roll, need, I) { var M = mgW(w), D = Z.mgDead, z0 = (Z.zPast || [])[Z.zPast.length - 1] || {}, st = {}, base = Z.zDeath || Z.stats;
    CEM_STATS.forEach(function (k) { st[k] = Math.round((base[k] || 0) * MG.GOD_BOOST); }); D.over = b;
    var seat = { n: M.seats.length + 1, petId: Z.id, name: Z.name || null, species: Z.species, block: b, tx: tx, owner: Z.owner, eatenBy: D.by, eatenAt: D.block, eatenFrom: D.owner,
      raisedAt: z0.raisedAt, raisedBy: z0.by, roll: roll, need: need, points: I.points };
    if (M.seats.length >= MG.SEATS && seatBattleOn(b)) { seat.n = 0; (M.gods = M.gods || {})[Z.id] = seat; } else M.seats.push(seat); /* SEAT BATTLES: a full Pantheon = a God with no seat */
    M.godBy[Z.owner] = b; Z.mythicGod = { seat: seat.n, block: b, tx: tx, roll: roll, need: need }; return { stats: st, seat: seat }; }
  /** Moon Ward: a Mythic God's first battle loss each 144-block day costs no gear and no black eye (the loss still counts). */
  function mgWard(w, loser, why) { var b = w._b; if (!loser || !loser.mythicGod || !/^(fight|hunt) /.test(why || '') || !mgOn(b)) return false; var d = day(b), W = loser.mgWard;
    if (W && W.day === d) return W.why === why; loser.mgWard = { day: d, why: why, block: b }; return true; }
  function mgWardEye(w, los, why) { if (los && los.mythicGod && los.mgWard && los.mgWard.why === why && los.mgWard.day === day(w._b) && mgOn(w._b)) los.blackEyeUntil = null; }
  /* POOL DIP (owner Jake Nov 23 2026, picked "Add the Pool Dip"): a pet on breed cooldown takes a dip in Gooby's pool. pet:dip:ID, paid by the
   * pet's owner, DIP_COST base XCPETS (halvings + Fire Sales via costAt / below), cuts the cooldown still left in half (rounded down), once per
   * cooldown (the dip is tied to the breed that started it: p.dipFor === p.lastBreed). Records p.dipFor, p.dipCut (blocks taken off), p.dipBlock.
   * Below ACTIVATE_POOL_DIP_BLOCK the tag reads as an unknown tag (community food), and no pet has dipFor, so every older burn replays the same. */
  var ACTIVATE_POOL_DIP_BLOCK = 977440, DIP_COST = 345;
  function dipOn(b) { return ACTIVATE_POOL_DIP_BLOCK != null && b != null && Number(b) >= Number(ACTIVATE_POOL_DIP_BLOCK); }
  function mgBreedCool(p) { var c = p && p.mythicGod ? BREED_COOLDOWN * MG.BREED_COOL_MULT : BREED_COOLDOWN; if (p && p.dipFor != null && p.dipFor === p.lastBreed && p.dipCut > 0) c -= p.dipCut; return c; }
  /** dipLeft(p, b): breed cooldown blocks still left at block b (0 = ready). */
  function dipLeft(p, b) { if (!p || p.lastBreed == null) return 0; return Math.max(0, mgBreedCool(p) - span(b, p.lastBreed)); }
  /** dipWhy(w, p, src, amt, b): null if a pet:dip burn from src paying amt at block b lands, else the reason. amt null = skip the price check (UI). */
  function dipWhy(w, p, src, amt, b) { if (!dipOn(b)) return 'the Pool Dip opens at block ' + ACTIVATE_POOL_DIP_BLOCK; if (!p) return 'no such pet'; if (p.community) return 'the community pet cannot dip';
    liveAt(w, p, b); if (p.owner !== src) return 'not your pet'; if (p.released) return 'released'; if (p.dead) return 'dead'; if (isZ(p)) return 'zombies cannot dip';
    var qz = questBusyWhy(p, b); if (qz) return qz; var left = dipLeft(p, b); if (!(left > 0)) return 'not on breed cooldown';
    if (p.dipFor != null && p.dipFor === p.lastBreed) return 'already dipped this cooldown'; if (left < 2) return 'cooldown is almost over';
    if (amt != null && below(w, amt, DIP_COST, b)) return 'below dip cost ' + costAt(w, DIP_COST, b); return null; }
  /** dipInfo(w, p, b): for the UI: cost now, blocks left, blocks left after a dip, and why not (or null). */
  function dipInfo(w, p, b) { if (!w || !p) return null; b = b != null ? b : (w.tip || 0) + 1; var left = dipLeft(p, b), cut = Math.floor(left / 2);
    return { on: dipOn(b), gate: ACTIVATE_POOL_DIP_BLOCK, cost: costAt(w, DIP_COST, b), left: left, after: left - cut, cut: cut, dipped: p.dipFor != null && p.dipFor === p.lastBreed, why: dipWhy(w, p, p.owner, null, b), tag: 'pet:dip:' + p.id }; }
  /** UI helpers (never read by replay) */
  function mgView(w, p, b) { if (!p) return null; b = b != null ? b : (w.tip || 0) + 1; liveAt(w, p, b); var o = { id: p.id, on: mgOn(b) };
    if (p.mythicGod) { o.god = true; o.seat = p.mythicGod.seat; o.of = MG.SEATS; o.block = p.mythicGod.block; }
    if (isMythicFed(p)) { o.fed = true; o.ate = p.zombie.mfed.mythic; o.fedAt = p.zombie.mfed.block; o.took = p.zombie.mfed.took; }
    if (isMythicZ(p)) o.mythicZombie = true; if (p.mgDead && !p.mgDead.over && !isZ(p)) { o.mythicGrave = true; o.eatenBy = p.mgDead.by; o.eatenAt = p.mgDead.block; }
    if (isZ(p) && !o.fed && !o.mythicZombie) { var U = mgPending(w, p.id); if (U) o.unleash = { mealAt: U.mealAt, left: Math.max(0, U.mealAt - b), pool: U.pool.length };
      else { o.unleashWhy = mgUnleashWhy(w, p, p.owner, b); if (!o.unleashWhy) o.edible = mgEdible(w, p.owner, b).map(function (q) { return q.id; }); } }
    o.seatsLeft = mgSeatsLeft(w); return o; }
  function mgPantheon(w) { var M = w && w.cem && w.cem.mg; return { seats: M ? M.seats.slice() : [], of: MG.SEATS, meals: M ? M.meals.slice() : [], unleash: M ? M.unleash.slice() : [] }; }
  function mgPlan(w, zid, b) { b = b != null ? b : (w.tip || 0) + 1; return { tag: 'pet:unleash:' + zid, amount: costAt(w, MG_COSTS.unleash, b) }; }
  /** mgWaitWhy(w, t, me, b): UI only. While one of me's unleashes waits for its meal, block a burn that names that zombie, or that names
   * Mythics of the meal menu so that nothing would be left to eat: the unleash would be called off and its XCPETS spent for nothing. */
  function mgWaitWhy(w, t, me, b) { var M = w.cem && w.cem.mg; if (!me || !M || !mgSafeOn(b)) return null;
    var W = M.unleash.filter(function (U) { return U.status === 'waiting' && U.src === me; }); if (!W.length) return null;
    var ids = [].concat(t.ids || [], t.ex || [], [t.petId, t.a, t.b, t.mine, t.zombie, t.grave]).filter(function (x) { return x != null; });
    if (t.action === 'mgsafe' && t.un) return null;
    var moveZ = /^(give|gives|swap|deed|ad|rug|resurrect|rpl|rplg|fight|accept|sd|tt|join)$/.test(t.action), moveM = moveZ || t.action === 'quest' || t.action === 'mgsafe';
    for (var i = 0; i < W.length; i++) { var U = W[i];
      if (moveZ && ids.indexOf(U.zombie) >= 0) return '#' + U.zombie + ' is unleashed and eats at block ' + U.mealAt + ': wait until then, or the unleash is called off and its XCPETS are lost';
      if (!moveM) continue; var pool = mgEdible(w, me, U.mealAt), hit = pool.filter(function (p) { return ids.indexOf(p.id) >= 0; });
      if (hit.length && hit.length >= pool.length) return 'this would leave #' + U.zombie + ' (unleashed, eats at block ' + U.mealAt + ') no Mythic to eat, so the unleash would be called off and its XCPETS lost. Wait until block ' + U.mealAt; }
    return null; }
  function mgSendWhy(w, t, me, b, pend) { if (!mgOn(b)) return 'Mythic Gods open at block ' + (ACTIVATE_MYTHIC_UNLEASH_BLOCK == null ? '(not set yet)' : ACTIVATE_MYTHIC_UNLEASH_BLOCK);
    if ((pend || []).some(function (q) { return q !== t && q.action === 'unleash'; })) return 'an unleash burn is still waiting to confirm';
    return mgUnleashWhy(w, w.byId[t.zombie], me, b); }
  /* PANTHEON SEAT BATTLES (owner Jake Nov 26 2026: picked "Seat battles" for when the 21 seats fill, and "Glory only" for what a seat gives).
   * From ACTIVATE_SEAT_BATTLE_BLOCK. Before it pet:throne is an unknown tag (community food) and a full Pantheon still blocks rising: replay SAME.
   *  RISE WHEN FULL  a full Pantheon no longer blocks an unleash or a Mythic Resurrection. A God that rises while all 21 seats are taken has no
   *            seat (p.mythicGod.seat = 0): every God power, no throne. Its rise record waits in M.gods[id].
   *  CHALLENGE pet:throne:GOD:SEAT (decimal ids, SEAT 1..21), MG_COSTS.throne base XCPETS (halvings + Fire Sales via costAt / below). GOD must be
   *            the sender's own Mythic God with no seat (risen into a full Pantheon, or Fallen). SEAT must hold a God of another wallet. One challenge
   *            per God per 144-block day. No accept: a seat must answer. The battle is fought at once in the burn's block with the normal battle
   *            engine (snapshot + simulateFight, seed = that block's hash + the burn's tx), so the outcome can't be known before signing. Two
   *            challenges on one seat in one block are fought in order (a gauntlet: the second fights whoever holds the seat after the first).
   *            A holder that has left the game (released, gone) loses the seat without a fight.
   *  STAKES    only the seat: no gear moves, no black eye, no Moon Ward use, no wins / losses counted, no grudge. Winner (if the challenger):
   *            mythicGod.seat = SEAT, M.seats[SEAT - 1] = its rise record with n = SEAT and won = block. Loser: mythicGod.seat = 0 and
   *            mythicGod.fallen = { seat, block, by }; its record goes to M.gods. Every battle is kept in M.battles { n, seat, challenger, holder,
   *            winner, loser, block, tx, walkover } (js/v2-pantheon.js turns it into Homer's songs "The Fall" and "The Usurper").
   *  GLORY ONLY  a seat gives no extra power: seated and seatless Gods keep the same God powers. */
  var ACTIVATE_SEAT_BATTLE_BLOCK = 977680; /* Nov 26 2026: set at merge, ~5 h out, after the Gear Forge gate 977,675 */
  MG_COSTS.throne = 690; /* base XCPETS, same as an unleash (owner plan Nov 26 2026) */
  function seatBattleOn(b) { return ACTIVATE_SEAT_BATTLE_BLOCK != null && b != null && b >= ACTIVATE_SEAT_BATTLE_BLOCK && mgOn(b); }
  function _setSeatBattleActivation(b) { ACTIVATE_SEAT_BATTLE_BLOCK = b == null ? null : Number(b); }
  function mgFullBlocks(w, b) { return mgSeatsLeft(w) <= 0 && !seatBattleOn(b); }
  function mgSeatOf(p) { return p && p.mythicGod ? (p.mythicGod.seat | 0) : 0; }
  /** mgThroneWhy(w, G, seat, src, b): can src's God G challenge SEAT at block b? (the burn check; amount checked by the caller) */
  function mgThroneWhy(w, G, seat, src, b) { if (!seatBattleOn(b)) return 'seat battles open at block ' + (ACTIVATE_SEAT_BATTLE_BLOCK == null ? '(not set yet)' : ACTIVATE_SEAT_BATTLE_BLOCK);
    if (!G) return 'no such God'; liveAt(w, G, b); if (G.owner !== src) return 'not your God'; if (!G.mythicGod) return 'only a Mythic God can challenge a seat'; if (G.released) return 'released';
    if (mgSeatOf(G) > 0) return 'already sits in Seat ' + mgSeatOf(G); if (!(seat >= 1 && seat <= MG.SEATS)) return 'no such seat';
    var M = w.cem && w.cem.mg, S = M && M.seats[seat - 1]; if (!S) return 'Seat ' + seat + ' is empty';
    var H = w.byId[S.petId]; if (H && !H.released && H.owner === src) return 'Seat ' + seat + ' is already yours';
    if (G.mgThroneDay === day(b)) return 'one seat challenge per God per chain day (144 blocks): try again tomorrow';
    return null; }
  function mgThrone(w, r, t, amt, bh, L) { var b = r.block_index, src = r.source, M = mgW(w), G = w.byId[t.god], n = t.seat;
    if (below(w, amt, MG_COSTS.throne, b)) return L(r, 'rejected', 'seat battle: below cost ' + costAt(w, MG_COSTS.throne, b));
    var why = mgThroneWhy(w, G, n, src, b); if (why) return L(r, 'rejected', 'seat battle: ' + why); if (!bh) return L(r, 'rejected', 'seat battle: block hash pending');
    M.gods = M.gods || {}; M.battles = M.battles || []; G.mgThroneDay = day(b);
    var S = M.seats[n - 1], H = w.byId[S.petId]; if (H) liveAt(w, H, b); var gone = !H || H.released || !H.mythicGod || mgSeatOf(H) !== n, res = null, win, los;
    if (gone) { win = G; los = H || null; }
    else { res = simulateFight(bh + ':' + r.tx_hash + ':throne', snapshot(G, w), snapshot(H, w)); win = res.winner === 'a' ? G : H; los = win === G ? H : G; }
    var B = { n: M.battles.length + 1, seat: n, challenger: G.id, holder: S.petId, winner: win.id, loser: los ? los.id : S.petId, block: b, tx: r.tx_hash, walkover: gone || undefined, turns: res ? res.turns.length : 0 };
    M.battles.push(B);
    if (win !== G) return L(r, 'throne', 'SEAT BATTLE for Seat ' + n + ': #' + H.id + ' held its throne against #' + G.id, { petId: G.id, seat: n, battle: B.n });
    M.gods[S.petId] = Object.assign({}, S, { n: 0 }); if (H && H.mythicGod && mgSeatOf(H) === n) { H.mythicGod.seat = 0; H.mythicGod.fallen = { seat: n, block: b, by: G.id }; }
    var rec = M.gods[G.id] || { petId: G.id, name: G.name || null, species: G.species, block: (G.mythicGod && G.mythicGod.block) || b, tx: (G.mythicGod && G.mythicGod.tx) || r.tx_hash };
    delete M.gods[G.id]; M.seats[n - 1] = Object.assign({}, rec, { n: n, owner: G.owner, won: b, wonTx: r.tx_hash, name: G.name || rec.name || null });
    G.mythicGod.seat = n; delete G.mythicGod.fallen;
    return L(r, 'throne', 'SEAT BATTLE for Seat ' + n + ': #' + G.id + ' took the throne' + (gone ? ' (its holder had left the game)' : ' from #' + H.id + ', who is now a Fallen God'), { petId: G.id, seat: n, battle: B.n }); }
  /** mgThroneSendWhy(w, t, me, b, pend): the before-signing check for pet:throne (UI only) */
  function mgThroneSendWhy(w, t, me, b, pend) { if ((pend || []).some(function (q) { return q !== t && q.action === 'throne' && q.god === t.god; })) return 'a seat challenge for #' + t.god + ' is still waiting to confirm';
    return mgThroneWhy(w, w.byId[t.god], t.seat, me, b); }
  function mgThronePlan(w, god, seat, b) { b = b != null ? b : (w.tip || 0) + 1; return { tag: 'pet:throne:' + god + ':' + seat, amount: costAt(w, MG_COSTS.throne, b) }; }
  /** mgThroneOdds(w, god, seat, b, k): UI only. Plays k practice fights with made-up seeds and counts the challenger's wins (the real seed is the
   * burn's block hash, so this is a rough chance, never a promise). */
  function mgThroneOdds(w, god, seat, b, k) { var M = w && w.cem && w.cem.mg, S = M && M.seats[seat - 1], G = w.byId[god], H = S && w.byId[S.petId]; if (!G || !H) return null; k = k || 60;
    var sa = snapshot(G, w), sh = snapshot(H, w), wins = 0; for (var i = 0; i < k; i++) if (simulateFight('odds:' + god + ':' + seat + ':' + i, sa, sh).winner === 'a') wins++; return { wins: wins, of: k, chance: wins / k }; }
  function _setMythicUnleashActivation(b) { ACTIVATE_MYTHIC_UNLEASH_BLOCK = b; }
  /* =================== end MYTHIC GOD LOOP =================== */
  function handle(w, r, t, amt, bh, L) { /* CEMETERY LOOP: battles that end with a zombie on one side get the 2% steal (after the normal result) */
    var b0 = r.block_index, cf = cemOn(b0) && (t.action === 'accept' || t.action === 'join') ? w.fights[t.fightId - 1] : null, was = cf && cf.status;
    var res = handle0(w, r, t, amt, bh, L); if (cf && was !== 'done' && cf.status === 'done') cemFightDone(w, cf, b0); return res; }
  function cemFightDone(w, F, b) { var W = F.winners || (F.winner != null ? [F.winner] : []), Ls = F.losers || (F.loser != null ? [F.loser] : []), st = [];
    Ls.forEach(function (lid, i) { var win = w.byId[W[i] != null ? W[i] : W[0]], los = w.byId[lid]; if (!win || !los) return; var o = cemSteal(w, win, los, b, false); if (o) st.push({ win: win.id, los: los.id, took: o }); });
    if (st.length) { F.zSteal = st; w.log.push({ block: b, tx: F.acceptTx || null, kind: 'zsteal', fightId: F.id, msg: st.map(function (x) { return '#' + x.win + ' took 2% of #' + x.los + "'s power"; }).join(' · ') }); } }
  function handle0(w, r, t, amt, bh, L) {
    var b = r.block_index, src = r.source; w._b = b; ELIG_B = b; monoSweep(w, b); shuffleSweep(w, b); gaSweep(w, b); mdSweep(w, b);
    function pet(id) { var p = w.byId[id]; if (p) liveAt(w, p, b); return p; }
    /* roll token (from ACTIVATE_TOKENS_BLOCK): kind 'stageUp' (incl. hatching) or 'meal'; a token becomes one gear item at once, logged on the pet */
    function token(p, kind) { if (b < ACTIVATE_TOKENS_BLOCK || !bh || !p) return;
      var d = sha(bh + r.tx_hash + ':' + p.id + 'XCPETS:v2:token-drop'); if (parseInt(d.slice(0, 8), 16) % 10000 >= TOKEN_DROP_10K[kind]) return;
      liveAt(w, p, b); p.tokens = (p.tokens || 0) + 1; w.tokens[p.owner] = (w.tokens[p.owner] || 0) + 1;
      if (dropsOn(b)) { w.dust = w.dust || {}; w.dust[p.owner] = dustOf(w, p.owner) + LUCKY_DUST; return L(r, 'token', '#' + p.id + ' found a lucky drop (' + (kind === 'meal' ? 'meal' : 'stage-up') + '): +' + LUCKY_DUST + ' Gear Dust (' + w.dust[p.owner] + ')', { petId: p.id, token: true, dust: LUCKY_DUST, wk: 'tok' + p.id }); } /* GEAR DROPS: Dust, not a spin */
      if (spinsOn(b)) { earnSpin(w, p.owner, b, r.tx_hash, kind === 'meal' ? 'lucky-meal' : 'lucky-stage'); return L(r, 'token', '#' + p.id + ' found a lucky drop (' + (kind === 'meal' ? 'meal' : 'stage-up') + '): +1 saved Pepe Wheel spin', { petId: p.id, token: true, spin: true, wk: 'tok' + p.id }); } /* saved spins */
      var h = sha(bh + r.tx_hash + ':' + p.id + 'XCPETS:v2:token-roll'), sl = rollSlotOf(p, h, b), it = pickItem(h, sl, p.species, p.tier, dedupFor(w, b, p.owner), bodyOf(p));
      if (!it) return L(r, 'token', '#' + p.id + ' found a roll token (' + (kind === 'meal' ? 'meal' : 'stage-up') + '), no gear for ' + slotLabel(sl), { petId: p.id, token: true });
      var ni = newItem(w, it, p.owner, 'token'); ni.rolledOn = p.id; placeRolled(w, p, ni, b);
      return L(r, 'token', '#' + p.id + ' found a roll token (' + (kind === 'meal' ? 'meal' : 'stage-up') + '): free roll ' + it.label + ' (' + slotLabel(sl) + ')' + (ni.bag != null ? ' -> #' + p.id + "'s bag (slot locked)" : ''), { petId: p.id, gid: ni.gid, token: true, wk: 'tok' + p.id }); }
    if (/^(ad|rug|unad)$/.test(t.action) && !rugOn(b)) t = { action: 'invalid' }; /* Rug Me OFF: same as before (unknown tag) */
    if ((t.action === 'sd' || t.action === 'tt' || t.action === 'join') && !modesOn(b)) t = { action: 'invalid' }; /* arena modes OFF: same as before (unknown tag) */
    if ((t.action === 'feeda' || t.action === 'skip') && b < FEED_ALL_BLOCK) t = { action: 'invalid' };
    if (t.action === 'feedr' && !feedRunsOn(b)) t = { action: 'invalid' }; /* feed runs OFF: same as before (unknown tag) */
    if ((t.action === 'hd' || t.action === 'hu') && !hdOn(b)) t = { action: 'invalid' }; /* on-chain discard OFF: same as before (unknown tag, community food) */
    if (t.action === 'chores' && !choresOn(b)) t = { action: 'invalid' }; /* daily chores OFF: same as before (unknown tag) */
    if (t.action === 'grind' && !grindOn(b)) t = { action: 'invalid' }; /* MEAT GRINDER OFF: same as before (unknown tag, community food) */
    if (t.action === 'grind' && t.maxT != null && !grind2On(b)) t = { action: 'invalid' }; /* pet:grind:N:T before MEAT GRINDER 2: unknown tag, as before */
    if (t.slot && (t.action === 'spin' || t.action === 'dustroll') && !dropsOn(b)) t = { action: 'invalid' }; /* GEAR DROPS OFF: pick-the-slot tags stay unknown */
    if (STASH_ACTIONS[t.action] && !stashOn(b)) t = { action: 'invalid' }; /* GEAR STASH OFF: same as before (unknown tag, community food) */
    if (FORGE_ACTIONS[t.action] && !forgeOn(b)) t = { action: 'invalid' }; /* GEAR FORGE OFF: same as before (unknown tag, community food) */
    if (t.action === 'loot' && !lootOn(b)) t = { action: 'invalid' }; /* DAILY LOOT OFF: same as before (unknown tag, community food) */
    if (t.action === 'welcome' && !welcomeOn(b)) t = { action: 'invalid' }; /* WELCOME GIFT OFF: same as before (unknown tag, community food) */
    if (t.action === 'pantry' && !pantryOn(b)) t = { action: 'invalid' }; /* pantry OFF: same as before (unknown tag) */
    if (t.action === 'dip' && !dipOn(b)) t = { action: 'invalid' }; /* POOL DIP OFF: same as before (unknown tag) */
    if (t.action === 'raid' && !raidOn(b)) t = { action: 'invalid' }; /* raids OFF: same as before (unknown tag) */
    if (t.action === 'shatch' && !seasonsOn(b)) t = { action: 'invalid' }; /* SEASONS OFF: same as before (unknown tag) */
    if (t.action === 'cemr') { if (!cemRunsOn(b)) t = { action: 'invalid' }; /* cemetery runs OFF: same as before (unknown tag) */
      else { var crKind = t.kind; t = cemRunsResolve(w, src, t, b); if (!t.ids.length) return L(r, 'rejected', 'cemetery runs: no pets at those places');
        /* PER PET (owner Oct 31 2026): a run burn must pay the per-pet price for every pet it resolves to at this block. Underpaid = rejected like any
         * burn below cost today: nothing pledged / eaten / raised, the XCPETS stay burned. */
        if (below(w, amt, cemRunsBase(crKind, t.ids.length, b), b)) return L(r, 'rejected', 'cemetery runs: below cost ' + cemRunsCost(w, crKind, t.ids.length, b) + ' for ' + t.ids.length + ' pet' + (t.ids.length === 1 ? '' : 's')); } }
    if (CEM_ACTIONS[t.action] && !cemOn(b)) t = { action: 'invalid' }; /* CEMETERY LOOP OFF: same as before (unknown tag) */
    if (t.action === 'unleash' && !mgOn(b)) t = { action: 'invalid' }; /* MYTHIC GOD OFF: same as before (unknown tag) */
    if (t.action === 'throne') { if (!seatBattleOn(b)) t = { action: 'invalid' }; /* SEAT BATTLES OFF: same as before (unknown tag) */ else return mgThrone(w, r, t, amt, bh, L); }
    if (t.action === 'mgsafe') { if (!mgSafeOn(b)) t = { action: 'invalid' }; /* SAFE TICKS OFF: same as before (unknown tag) */ else return mgSafeRun(w, r, t, L); }
    if (cemOn(b)) { if (t.action === 'unleash') return mgUnleash(w, r, t, amt, L); if (CEM_ACTIONS[t.action]) return cemHandle(w, r, t, amt, bh, L); /* zombies: no burns for care, no raids / quests / breeding */
      var zid = t.action === 'feed' || t.action === 'raid' || t.action === 'quest' || t.action === 'aura' ? [t.petId] : t.action === 'breed' ? [t.a, t.b] : [];
      for (var zi = 0; zi < zid.length; zi++) { var zp = w.byId[zid[zi]]; if (zp) liveAt(w, zp, b); if (isZ(zp)) return L(r, 'rejected', '#' + zp.id + ' is a zombie: ' + (t.action === 'feed' ? 'it eats pets (zombie meal), not burns' : 'zombies cannot ' + (t.action === 'breed' ? 'breed' : 'go on ' + t.action + 's'))); }
      if (t.action === 'fight') { var zA = w.byId[t.a], zB = w.byId[t.b]; if (zA) liveAt(w, zA, b); if (zB) liveAt(w, zB, b);
        if (isZ(zB) && zB.feral) { var hCost = huntQuote(w, t.a, t.b, b).amount; if (huntRulesOn(b) ? amt + 1e-10 < hCost : below(w, amt, COSTS.fight, b)) return L(r, 'rejected', 'hunt: below cost ' + hCost); if (zA && zA.owner === src && w.moveAt && questOn(b)) w.moveAt[zA.id] = b; return cemHunt(w, r, zA, zB, bh, L); } } }
    if ((t.action === 'quest' || t.action === 'aura') && !questOn(b)) t = { action: 'invalid' };
    if ((t.action === 'usespint' || t.action === 'rewear') && !spinTargetOn(b)) t = { action: 'invalid' }; /* picked-pet spins / re-wear OFF: same as before (unknown tag) */
    if (t.action === 'rewear') return rewearRun(w, r, src, t, b, L);
    if (t.action === 'usespin' && spinTargetOn(b)) return L(r, 'rejected', 'saved spins now land only on pets you pick: use pet:ut (pick pets), nothing spent');
    if (t.action === 'usespint') { var utIds = targetIds(w, src, t, b); t = { action: 'usespin', n: t.n, all: t.all, targets: utIds }; if (!utIds.length) return L(r, 'rejected', 'picked spins: no pets at those places'); }
    if (t.action === 'usespin' && t.all && !useAllOn(b)) t = { action: 'invalid' }; /* use all spins OFF: same as before (unknown tag) */
    if (t.action === 'look' && !lookPickOn(b)) t = { action: 'invalid' }; /* look picker OFF: same as before (unknown tag) */ /* Mythic quests OFF: same as before (unknown tag) */
    if (questOn(b)) { questLaunch(w, b); /* quests: a pet away can't be fed for care; one move (quest / aura / fight / breed) per pet per block */
      var qf = t.action === 'feed' ? [t.petId] : t.action === 'feedl' || t.action === 'feedm' ? t.ids || [] : [];
      for (var qi = 0; qi < qf.length; qi++) { var qa = w.byId[qf[qi]]; if (qa && questAway(qa, b)) return L(r, 'rejected', 'pet #' + qa.id + ' is ' + questBusyWhy(qa, b)); }
      var mv = t.action === 'quest' || t.action === 'aura' ? [t.petId] : t.action === 'fight' || t.action === 'breed' ? [t.a, t.b] : [];
      w.moveAt = w.moveAt || {}; for (var mj = 0; mj < mv.length; mj++) { var mp = w.byId[mv[mj]]; if (mp && mp.owner === src && w.moveAt[mp.id] === b) return L(r, 'rejected', 'one move per pet per block: #' + mp.id + ' already moved in block ' + b); }
      mv.forEach(function (id) { var q2 = w.byId[id]; if (q2 && q2.owner === src) w.moveAt[id] = b; }); }
    if (salesOn(b)) { var slb = saleBusy(w, t, src, b); if (slb) return L(r, 'rejected', slb); }
    switch (t.action) {
      case 'dip': { var DP = pet(t.petId), dw = dipWhy(w, DP, src, amt, b); if (dw) return L(r, 'rejected', 'dip: ' + dw); /* POOL DIP: half the cooldown left, once per cooldown */
        var dl = dipLeft(DP, b), dc = Math.floor(dl / 2); DP.dipFor = DP.lastBreed; DP.dipCut = dc; DP.dipBlock = b;
        return L(r, 'dip', '#' + DP.id + ' took a dip in the pool: breed cooldown ' + dl + ' -> ' + (dl - dc) + ' blocks', { petId: DP.id, dip: { cut: dc, left: dl - dc } }); }
      case 'raid': { var RP = pet(t.petId), rw = raidWhy(w, RP, src, amt, b); if (rw) return L(r, 'rejected', 'raid: ' + rw); return raidAttack(w, r, RP, amt, L); }
      case 'quest': { var QP = pet(t.petId), qw = questWhy(w, QP, src, t.q, amt, b); if (qw) return L(r, 'rejected', 'quest: ' + qw);
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var QQ = QUESTS[t.q], qfree = !!(QP.freeQuest && !(QP.questHist && QP.questHist.length)); questInit(QP);
        QP.quest = { code: t.q, start: b, end: b + QQ.len, tx: r.tx_hash, sender: src, free: qfree }; if (qfree) QP.freeQuest = 0; QP.napUntil = null;
        (w.questsOut = w.questsOut || []).push({ petId: QP.id, code: t.q, start: b, end: b + QQ.len, tx: r.tx_hash, sender: src, free: qfree });
        return L(r, 'quest', '#' + QP.id + ' set off on ' + QQ.name + (qfree ? " (First Quest's on Nakamoto)" : '') + ': back at block ' + (b + QQ.len), { petId: QP.id }); }
      case 'look': { var LP = pet(t.petId), lw = petFree(w, LP, src, b); if (lw) return L(r, 'rejected', 'looks: ' + lw);
        lookSweep(w, b); var lr = lookPick(w, LP, t.ops, b); if (!lr.done.length) return L(r, 'rejected', 'looks: ' + lr.refused.join('; '));
        return L(r, 'look', '#' + LP.id + ' looks: ' + lr.done.join('; ') + (lr.refused.length ? ' (refused: ' + lr.refused.join('; ') + ')' : ''), { petId: LP.id }); }
      case 'aura': { var AP = pet(t.petId), aw = petFree(w, AP, src, b); if (aw) return L(r, 'rejected', 'aura: ' + aw);
        var ar = auraPlace(w, AP, t.on, b); if (ar.none) return L(r, 'rejected', 'aura: this wallet has not reached Kindling (10,000 burned) yet');
        return L(r, 'aura', '#' + AP.id + (t.on ? ' shows ' + (ar.on.length ? ar.on.map(function (id) { return flameLook(id).name; }).join(', ') : 'no new look (all placed or slots taken)') : ': Lights Out'), { petId: AP.id }); }
      case 'hatch': {
        if (below(w, amt, COSTS.hatch, b)) return L(r, 'rejected', 'below hatch cost ' + costAt(w, COSTS.hatch, b));
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var art = hatchArt(bh, r.tx_hash, b), sp = art.species;
        var p = mk(w, src, noBornShades(art), b, bornCare(b), r.tx_hash);
        var hl = L(r, 'hatch', 'hatched #' + p.id + ' ' + sp, { petId: p.id }); token(p, 'stageUp'); return hl;
      }
      case 'shatch': {
        var SS = seasonAt(b); if (!SS) return L(r, 'rejected', 'season egg: no season is running');
        if (below(w, amt, COSTS.hatch * t.n, b)) return L(r, 'rejected', 'below season egg cost ' + costAt(w, COSTS.hatch * t.n, b));
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var SZ = seasonRec(w, SS), sLeft = SEASON_EGG_SUPPLY - SZ.sold, sMine = SEASON_WALLET_CAP - (SZ.bought[src] || 0), sk = Math.min(t.n, sLeft, sMine);
        if (sk <= 0) return L(r, 'rejected', sLeft <= 0 ? 'season egg: sold out' : 'season egg: wallet limit of ' + SEASON_WALLET_CAP + ' reached');
        var sf = w.nextPet; for (var si = 0; si < sk; si++) { var sx = r.tx_hash + ':' + (77000 + si) /* own sub-ids: packs use 0-143, Electric 0-999 */, sp2 = mk(w, src, noBornShades(hatchArt(bh, sx, b)), b, bornCare(b), sx); sp2.season = SS.n;
          if (seasonRoll(bh + sx + 'XCPETS:season:legend', SEASON_LEGEND_ODDS)) { sp2.seasonLegend = SS.n; SZ.legends.push(sp2.id); } }
        SZ.sold += sk; SZ.bought[src] = (SZ.bought[src] || 0) + sk;
        var ssl = L(r, 'hatch', 'Season ' + SS.n + ' egg' + (sk > 1 ? 's' : '') + ' hatched #' + sf + (sk > 1 ? '-#' + (w.nextPet - 1) : '') + (sk < t.n ? ' (' + (t.n - sk) + ' not filled: ' + (sLeft < t.n ? 'sold out' : 'wallet limit') + ')' : ''), { petId: sf, seasonEggs: sk });
        for (var sj = sf; sj < w.nextPet; sj++) token(w.byId[sj], 'stageUp'); return ssl;
      }
      case 'pack': {
        if (below(w, amt, t.cost, b)) return L(r, 'rejected', 'below pack price ' + costAt(w, t.cost, b));
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var first = w.nextPet; for (var i = 0; i < t.n; i++) { var a2 = hatchArt(bh, r.tx_hash + ':' + i, b); mk(w, src, noBornShades(a2), b, bornCare(b), r.tx_hash + ':' + i); }
        var pl = L(r, 'hatch', 'pack hatched #' + first + '-#' + (w.nextPet - 1)); for (var pi = first; pi < w.nextPet; pi++) token(w.byId[pi], 'stageUp'); return pl;
      }
      case 'zap': {
        if (!electricOn(b)) return L(r, 'plain', 'plain burn (community food)'); /* exactly the old unknown-tag result */
        if (below(w, amt, t.cost, b)) return L(r, 'rejected', 'below Electric Egg case cost ' + costAt(w, t.cost, b));
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var zf = w.nextPet; for (var zi = 0; zi < t.n; zi++) { var za = electricArt(bh, r.tx_hash + ':' + zi, b); var zp = mk(w, src, noBornShades(za), b, bornCare(b), r.tx_hash + ':' + zi); zp.electric = 1; }
        var zl = L(r, 'hatch', 'Electric Egg case hatched #' + zf + '-#' + (w.nextPet - 1)); for (var zj = zf; zj < w.nextPet; zj++) token(w.byId[zj], 'stageUp'); return zl;
      }
      case 'cfeed': {
        if (eraAt(w, b) || saleAt(w, b) ? amt + 5e-9 < costAt(w, COSTS.feedMin, b, true) : !validFeedAmount(amt, b)) return L(r, 'rejected', 'community feed min ' + (eraAt(w, b) || saleAt(w, b) ? costAt(w, COSTS.feedMin, b, true) : b < V2_FROM_BLOCK ? COSTS.feedMinV1 : COSTS.feedMin) + ' (burn still feeds the community pet)'); /* halving: the community feed minimum halves too (owner Oct 22 2026) */
        w.community.feeds += amt; w.community.feeders[src] = (w.community.feeders[src] || 0) + amt;
        return L(r, 'cfeed', 'fed ' + COMMUNITY_PET + ' ' + amt);
      }
      case 'feed': {
        var q = pet(t.petId), why = !q ? 'no such pet' : q.released ? 'released' : q.owner !== src ? 'owner only' : q.dead ? 'dead (Pet Cemetery)' : hdHidden(q, src, b) ? 'discarded' : q.feedDays[day(b)] ? 'already fed this day' : mythicFullOn(b) && mythicNoMeal(q) ? 'Mythic (does not eat)' : mealFor(q.care, q.species, b, petThresholds(w, q, b)) === 0 ? 'fully fed' : (function (mc) { return eraAt(w, b) || saleAt(w, b) ? amt + 5e-9 < mc : amt < mc; })(mealCost(w, q, mealFor(q.care, q.species, b, petThresholds(w, q, b)), b)) ? 'below meal ' + mealCost(w, q, mealFor(q.care, q.species, b, petThresholds(w, q, b)), b) : null;
        if (why) return L(r, 'rejected', why);
        w._fireFull = mealCost(w, q, mealFor(q.care, q.species, b, petThresholds(w, q, b)), b, true); var qs = dropStage(w, q, b), qm = mealFor(q.care, q.species, b, petThresholds(w, q, b)); var hf1 = hatchMealFree(w, q, b); q.care += qm; noteOwnCare(w, q, qm); if (!hf1) q.feedDays[day(b)] = 1; q.lastFed = b; liveAt(w, q, b); streakFeed(w, src, q, b, r.tx_hash);
        var fl = L(r, 'feed', 'fed #' + q.id + ' (care ' + q.care + ')', { petId: q.id }); token(q, dropStage(w, q, b) > qs ? 'stageUp' : 'meal'); return fl;
      }
      case 'grind': { /* THE MEAT GRINDER (see ACTIVATE_GRIND_BLOCK) */
        if (below(w, amt, GRIND_COST, b)) return L(r, 'rejected', 'below grind cost ' + costAt(w, GRIND_COST, b));
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var gL = grindList(w, src, b, t.n, t.maxT); if (!gL.length) return L(r, 'rejected', 'grind: nothing in your discard pile can go in');
        var gR = grindRec(w, src), gB = gR.meat, gMeat = 0, gIds = [];
        gL.forEach(function (gp) { gMeat += grindMeatOf(gp); cemUse(w, gp, 'grind', b); gp.ground = b; gIds.push(gp.id); });
        gR.meat = gB + gMeat; gR.ground += gIds.length; gR.grinds++;
        var gSpins = Math.floor(gR.meat / GRIND_SPIN_EVERY) - Math.floor(gB / GRIND_SPIN_EVERY), gEggs = Math.floor(gR.meat / GRIND_EGG_EVERY) - Math.floor(gB / GRIND_EGG_EVERY), gNew = [];
        if (gSpins > 0 && spinsOn(b)) { earnSpin(w, src, b, r.tx_hash, 'grind', gSpins); gR.spins += gSpins; }
        for (var ge = 0; ge < gEggs; ge++) { var gx = r.tx_hash + ':' + (88000 + ge), gp2 = mk(w, src, noBornShades(sausageSpecial(bh, gx, b) ? sausageSpecialArt(bh, gx, b) : grindArt(bh, gx, b, sausageTier(bh, gx, b))), b, bornCare(b), gx); gp2.sausage = 1; gNew.push(gp2.id); }
        gR.eggs += gEggs;
        var gGold = parseInt(sha(bh + r.tx_hash + 'XCPETS:v2:golden-sausage').slice(0, 12), 16) % 1000000 < grindGoldOdds(gIds.length, b);
        if (gGold) { var gx2 = r.tx_hash + ':88999', gArt = grind2On(b) ? setArtTier(grinderSpecialArt(bh, gx2, b), 3) : grindArt(bh, gx2, b, 3); var gp3 = mk(w, src, noBornShades(gArt), b, bornCare(b), gx2); gp3.sausage = 1; gp3.golden = 1; gNew.push(gp3.id); gR.golden++; }
        gR.last = { block: b, n: gIds.length, meat: gMeat, spins: gSpins, eggs: gEggs, golden: gGold, newPets: gNew };
        var gl = L(r, 'grind', 'Meat Grinder: ground ' + gIds.length + ' pet' + (gIds.length === 1 ? '' : 's') + ' into ' + gMeat + ' meat (meter ' + gR.meat + ')' + (gSpins ? ' · +' + gSpins + ' spin' + (gSpins === 1 ? '' : 's') : '') + (gEggs ? ' · ' + gEggs + ' Sausage Egg' + (gEggs === 1 ? '' : 's') : '') + (gGold ? ' · GOLDEN SAUSAGE' : ''),
          { petIds: gIds, petId: gIds[0], meat: gMeat, spins: gSpins, newPets: gNew, golden: gGold });
        gNew.forEach(function (id) { token(w.byId[id], 'stageUp'); }); return gl; }
      case 'gearup': { /* GEAR FORGE: wear for real (see ACTIVATE_GEAR_FORGE_BLOCK) */
        if (!(amt >= FORGE_COST)) return L(r, 'rejected', 'below gear up cost 1 dander');
        var guM = gearUpMoves(w, src, t.ids, b), guDone = [], guPets = {};
        guM.forEach(function (m) { var gp = w.byId[m.petId], gg = w.items[m.gid]; if (gp && gg && wear(w, gp, gg)) { guDone.push(m); guPets[m.petId] = 1; } });
        if (!guDone.length) return L(r, 'rejected', 'gear up: every pet already wears the best spare gear');
        var guGain = guDone.reduce(function (s2, m) { return s2 + m.gain; }, 0), guIds = Object.keys(guPets).map(Number);
        return L(r, 'gearup', 'Gear up: ' + guDone.length + ' piece' + (guDone.length === 1 ? '' : 's') + ' on ' + guIds.length + ' pet' + (guIds.length === 1 ? '' : 's') + ' (+' + guGain + ' per hit)', { petIds: guIds, petId: guIds[0], n: guDone.length, gain: guGain }); }
      case 'gearoff': { /* GEAR STASH: take worn gear off to the stash (see ACTIVATE_GEAR_STASH_BLOCK) */
        if (!(amt >= FORGE_COST)) return L(r, 'rejected', 'below take-off cost 1 dander');
        var goL = gearOffList(w, src, t.ids, b), goPets = {}; if (!goL.length) return L(r, 'rejected', 'take gear off: no worn gear to take off');
        goL.forEach(function (m) { var gg = w.items[m.gid]; if (gg) gg.on = null; goPets[m.petId] = 1; }); var goIds = Object.keys(goPets).map(Number);
        return L(r, 'gearoff', 'Took off ' + goL.length + ' piece' + (goL.length === 1 ? '' : 's') + ' from ' + goIds.length + ' pet' + (goIds.length === 1 ? '' : 's') + ' (to the stash)', { petIds: goIds, petId: goIds[0], n: goL.length, gids: goL.map(function (m) { return m.gid; }) }); }
      case 'wear': { /* GEAR STASH: pet wears the stash pieces the player picked */
        if (!(amt >= FORGE_COST)) return L(r, 'rejected', 'below wear cost 1 dander');
        var wrV = wearCheck(w, src, t.petId, t.gids, b); if (!wrV.ok) return L(r, 'rejected', 'wear: ' + wrV.why);
        var wrP = w.byId[t.petId], wrDone = []; wrV.moves.forEach(function (m) { var gg = w.items[m.gid]; if (gg && wear(w, wrP, gg)) { delete gg.stashed; wrDone.push(gg); } });
        if (!wrDone.length) return L(r, 'rejected', 'wear: nothing could be worn');
        return L(r, 'wear', '#' + wrP.id + ' put on ' + wrDone.map(function (g) { return g.label; }).join(', '), { petId: wrP.id, n: wrDone.length, gids: wrDone.map(function (g) { return g.gid; }) }); }
      case 'smash': { /* GEAR FORGE: melt spare pieces into Gear Dust */
        if (!(amt >= FORGE_COST)) return L(r, 'rejected', 'below smash cost 1 dander');
        var smL = smashList(w, src, b, t.top); if (!smL.list.length) return L(r, 'rejected', 'smash: no spare copies at that rarity');
        smL.list.forEach(function (g) { forgeSpend(w, g, 'smash', b); }); w.dust = w.dust || {}; w.dust[src] = dustOf(w, src) + smL.dust;
        return L(r, 'smash', 'Smashed ' + smL.list.length + ' spare piece' + (smL.list.length === 1 ? '' : 's') + ' into ' + smL.dust + ' Gear Dust (' + w.dust[src] + ' now)', { n: smL.list.length, dust: smL.dust }); }
      case 'fuse': { /* GEAR FORGE: 3 spare copies -> 1 piece one rarity higher, same slot */
        if (!(amt >= FORGE_COST)) return L(r, 'rejected', 'below fuse cost 1 dander');
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var fuG = fuseGroups(w, src, b), fuNew = [], fuK; if (!fuG.length) return L(r, 'rejected', 'fuse: no piece with 3 spare copies');
        var fuKeep = ELIG_B; ELIG_B = b;
        try { for (fuK = 0; fuK < fuG.length; fuK++) { var fz = fuG[fuK], fit2 = fusePick(sha(bh + r.tx_hash + ':' + fuK + 'XCPETS:v2:fuse'), fz.slot, fz.tier + 1); if (!fit2) continue;
          fz.gids.forEach(function (gid) { forgeSpend(w, w.items[gid], 'fuse', b); }); var fni2 = newItem(w, fit2, src, 'fuse'); fni2.fusedFrom = fz.item; fuNew.push(fni2.gid); } } finally { ELIG_B = fuKeep; }
        if (!fuNew.length) return L(r, 'rejected', 'fuse: nothing could be fused');
        return L(r, 'fuse', 'Fused ' + (fuNew.length * FUSE_N) + ' spare pieces into ' + fuNew.length + ' better piece' + (fuNew.length === 1 ? '' : 's'), { n: fuNew.length, gids: fuNew, gid: fuNew[0] }); }
      case 'dustroll': { /* GEAR FORGE: 100 Gear Dust = one gear roll for the pet, same as pet:roll:ID */
        var dg = pet(t.petId), dwy = !(amt >= FORGE_COST) ? 'below dust roll cost 1 dander' : !dg ? 'no such pet' : dg.released ? 'released' : dg.owner !== src ? 'owner only' : dg.dead ? 'dead' : dustOf(w, src) < DUST_ROLL ? 'not enough Gear Dust (' + dustOf(w, src) + ' of ' + DUST_ROLL + ')' : !bh ? 'block hash pending' : null;
        if (dwy) return L(r, 'rejected', dwy);
        var dh = sha(bh + r.tx_hash + 'XCPETS:v2:gear-roll'), dpr = paidRoll(w, src, dg, dh, b, t.slot, rollSlotOf(dg, dh, b)), dsl = dpr.slot, dit = dpr.it;
        if (!dit) return L(r, 'rejected', 'dust roll: no piece fits #' + dg.id);
        w.dust[src] = dustOf(w, src) - DUST_ROLL; var dni = newItem(w, dit, dg.owner, 'dustroll'); dni.rolledOn = dg.id; placeRolled(w, dg, dni, b); luckAfter(w, src, dit, b); if (dpr.lucky) dni.lucky = dpr.lucky;
        return L(r, 'roll', '#' + dg.id + ' dust roll: ' + dit.label + ' (' + slotLabel(dsl) + ')' + (dpr.lucky ? ' · lucky meter ' + (dpr.lucky >= 3 ? 'Legendary' : 'Rare+') : '') + ' · ' + w.dust[src] + ' Gear Dust left', dpr.lucky ? { petId: dg.id, gid: dni.gid, dust: true, lucky: dpr.lucky } : { petId: dg.id, gid: dni.gid, dust: true }); }
      case 'loot': { /* DAILY LOOT: once per game day, prize from the block hash (see ACTIVATE_LOOT_BLOCK) */
        if (!(amt >= LOOT_COST)) return L(r, 'rejected', 'below Daily Loot cost 1 dander');
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var LD = day(b), LR = lootRec(w, src); if (LR.day === LD) return L(r, 'rejected', 'Daily Loot: today’s chest is already open (a new one unlocks next game day)');
        var lst = lootStreakAt(LR, LD), lch = lootChest(lst), lh = sha(bh + r.tx_hash + 'XCPETS:v2:loot'), lpz = lch === 'lucky' ? 'lucky' : lch === 'gold' ? 'golden' : lootRoll(lh, lst);
        var lml = lch ? 3 : LOOT_MEALS[lpz], lcr = 0, lpet = null;
        if (lml) { var lmc = costAt(w, COSTS.feedMin, b); lcr = r8(lmc * lml); var LP = pantryRec(w, src); LP.bal = r8(LP.bal + lcr); LP.won = r8((LP.won || 0) + lcr); }
        if (!LOOT_MEALS[lpz]) { var lea = lootEggArt(bh, r.tx_hash, b, lpz); lpet = mk(w, src, lea.art, b, lootBorn(b), lea.id); lpet.loot = lpz; LR.eggs.push(lpet.id); token(lpet, 'stageUp'); }
        LR.day = LD; LR.streak = lst; LR.best = Math.max(LR.best, lst); LR.n++; LR.meals += lml; if (lch === 'gold') LR.gold++; if (lch === 'lucky') { LR.lucky++; if (LR.goblin == null) LR.goblin = b; }
        LR.last = { day: LD, block: b, tx: r.tx_hash, prize: lpz, chest: lch, meals: lml, credit: lcr, petId: lpet ? lpet.id : null, tier: lpet ? lpet.tier : null, streak: lst };
        return L(r, 'loot', 'Daily Loot day ' + lst + (lch ? ' (' + (lch === 'gold' ? 'Gold' : 'Lucky') + ' Chest)' : '') + ': ' + LOOT_LABEL[lpz] + (lpet ? ' #' + lpet.id + ' (' + TIER_LABELS[lpet.tier] + ' ' + speciesLabel(lpet.species) + ')' : '') + (lml ? (lpet ? ' + ' : ' = ') + lml + ' meal' + (lml === 1 ? '' : 's') + ' (' + lcr + ' XCPETS) into the Pantry' : ''),
          { prize: lpz, chest: lch, streak: lst, meals: lml, credit: lcr, petId: lpet ? lpet.id : null }); }
      case 'welcome': { /* HOLDER WELCOME GIFT: once per listed wallet (see ACTIVATE_WELCOME_BLOCK) */
        if (!(amt >= WELCOME_COST)) return L(r, 'rejected', 'below the welcome gift cost 1 dander');
        var wwhy = welcomeWhy(w, src, b); if (wwhy) return L(r, 'rejected', 'welcome gift: ' + wwhy);
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var WE = [], wmc = costAt(w, COSTS.feedMin, b), wcr = r8(wmc * WELCOME_MEALS), WP = pantryRec(w, src); WP.bal = r8(WP.bal + wcr); WP.won = r8((WP.won || 0) + wcr);
        for (var wk = 0; wk < WELCOME_EGGS; wk++) { var wea = welcomeEggArt(bh, r.tx_hash, b, wk), wpet = mk(w, src, wea.art, b, bornCare(b), wea.id); wpet.welcome = wk === WELCOME_EGGS - 1 ? 'golden' : 'egg'; WE.push(wpet); token(wpet, 'stageUp'); }
        w.welcome = w.welcome || {}; w.welcome[src] = { block: b, tx: r.tx_hash, eggs: WE.map(function (q) { return q.id; }), meals: WELCOME_MEALS, credit: wcr };
        return L(r, 'welcome', 'Holder welcome gift: ' + WE.map(function (q) { return '#' + q.id + ' (' + TIER_LABELS[q.tier] + ' ' + speciesLabel(q.species) + ')'; }).join(', ') + ' + ' + WELCOME_MEALS + ' meals (' + wcr + ' XCPETS) into the Pantry',
          { eggs: WE.map(function (q) { return q.id; }), meals: WELCOME_MEALS, credit: wcr }); }
      case 'hd': case 'hu': { /* ON-CHAIN DISCARD / ADD BACK. 1 dander for the burn. Ineligible pets are skipped, not used to reject the rest. */
        if (!hdOn(b)) return L(r, 'plain', 'plain burn (community food)');
        if (!(amt >= HD_COST)) return L(r, 'rejected', 'below discard cost 1 dander');
        var hdRestore = t.action === 'hu', hdWant = hdIdsOf(w, src, t, b), hdDone = [], hdSkip = 0, hdI;
        for (hdI = 0; hdI < hdWant.length; hdI++) { var hdP = w.byId[hdWant[hdI]]; if (hdP) liveAt(w, hdP, b);
          if (!hdEligible(w, hdP, src, b)) { hdSkip++; continue; }
          if (hdRestore) { if (hdP.hd === src) { hdSet(hdP, null, b); hdDone.push(hdP.id); } else hdSkip++; }
          else if (hdP.hd === src) hdDone.push(hdP.id); else { hdSet(hdP, src, b); hdDone.push(hdP.id); } }
        if (!hdDone.length) return L(r, 'rejected', (hdRestore ? 'add back' : 'discard') + ': no pets could be changed' + (hdSkip ? ' (' + hdSkip + ' skipped)' : ''));
        return L(r, hdRestore ? 'unhide' : 'discard', (hdRestore ? 'Added back ' : 'Discarded ') + hdDone.length + ' pet' + (hdDone.length === 1 ? '' : 's') + (hdSkip ? ' · skipped ' + hdSkip : ''), { petIds: hdDone, petId: hdDone[0] }); }
      case 'skip': { /* feed-skip set (on-chain discard for feed-all): pet:sk adds, pet:su removes; nothing is fed */
        var kok = []; t.ids.forEach(function (id) { var z = w.byId[id]; if (z && z.owner === src && !z.released) { z.skipBy = t.un ? null : src; kok.push(id); } });
        if (!kok.length) return L(r, 'rejected', 'skip: none of the listed pets are yours');
        return L(r, 'skip', (t.un ? 'feed-all includes #' : 'feed-all skips #') + kok.join(', #'), { petIds: kok, petId: kok[0] });
      }
      case 'feeda': {
        if (b < FEED_ALL_BLOCK) return L(r, 'rejected', 'unknown pet: tag (community food)');
        var aleft = amt, afed = [], askip = 0, aup = {}; w._fireFullM = 0;
        t.ex.forEach(function (id) { var z = w.byId[id]; if (z && z.owner === src) z.skipBy = t.un ? null : src; }); /* pet:fx adds to / pet:fy removes from the owner's feed-skip set, then feeds */
        w.pets.filter(function (z) { return z.owner === src && z.skipBy !== src; }).sort(function (x, y) { return x.id - y.id; }).forEach(function (z) {
          if (feedAllLiveOn(b)) liveAt(w, z, b); /* FEED ALL LIVE CHECK: refresh death before the dead check (pet() does this for every other feed) */
          var m = mealFor(z.care, z.species, b, petThresholds(w, z, b));
          if (z.released || z.dead || isZ(z) || z.feedDays[day(b)] || m === 0 || (mythicFullOn(b) && mythicNoMeal(z)) || (questOn(b) && questAway(z, b)) || aleft + 1e-9 < mealCost(w, z, m, b)) { askip++; return; }
          var zs = dropStage(w, z, b); aleft -= mealCost(w, z, m, b); w._fireFullM = (w._fireFullM || 0) + mealCost(w, z, m, b, true); var hf2 = hatchMealFree(w, z, b); z.care += m; noteOwnCare(w, z, m); if (!hf2) z.feedDays[day(b)] = 1; z.lastFed = b; liveAt(w, z, b); streakFeed(w, src, z, b, r.tx_hash); aup[z.id] = dropStage(w, z, b) > zs; afed.push(z.id); });
        w._fireFull = w._fireFullM || null; w._fireFullM = 0; if (!afed.length) return L(r, 'rejected', 'feed-all fed nobody (' + askip + ' pets not feedable or burn too small)');
        var aml = L(r, 'feed', 'fed ' + afed.length + ' pets #' + afed.join(', #') + (askip ? ' · ' + askip + ' not fed' : ''), { petIds: afed, petId: afed[0] });
        afed.forEach(function (id) { token(w.byId[id], aup[id] ? 'stageUp' : 'meal'); }); return aml;
      }
      case 'chores': { /* DAILY CHORES: WAGMI -> feed runs -> use all spins, in this order, inside one burn (see ACTIVATE_DAILY_CHORES_BLOCK) */
        if (!choresOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        if (!(amt >= COSTS.wagmi)) return L(r, 'rejected', 'below daily chores cost 1 dander');
        var dcParts = [], dcFeed = null, dcDid = 0;
        var DL = function (e, kind, msg, extra) { return kind === 'rejected' ? L(e, 'chores-skip', 'daily chores: skipped: ' + msg, Object.assign({ chores: 1 }, extra || {})) : L(e, kind, msg, Object.assign({ chores: 1 }, extra || {})); };
        var dcRun = function (name, tt, a) { var o = handle0(w, r, tt, a, bh, DL), ok = !!o && o.kind !== 'chores-skip' && o.kind !== 'rejected'; if (ok) dcDid++; dcParts.push({ part: name, done: ok, msg: o && o.msg }); return ok ? o : null; };
        if (t.wagmi) { if (w.wagmi[src] && w.wagmi[src][day(b)]) { DL(r, 'rejected', 'already said WAGMI on chain day ' + day(b)); dcParts.push({ part: 'wagmi', done: false, msg: 'already said today' }); } else dcRun('wagmi', { action: 'wagmi' }, amt); }
        if (t.runs) dcFeed = dcRun('feed', { action: 'feedr', a: t.a, runs: t.runs }, amt);
        if (t.spins) { if (spinsLeft(w, src, b) > 0) dcRun('spins', { action: 'usespin', n: 0, all: true }, amt); else { DL(r, 'rejected', 'no saved spins left'); dcParts.push({ part: 'spins', done: false, msg: 'no saved spins left' }); } }
        if (!dcDid) return L(r, 'rejected', 'daily chores did nothing (' + dcParts.map(function (q) { return q.part; }).join(', ') + ' all skipped)', { chores: 1, parts: dcParts });
        return L(r, 'chores', 'daily chores: ' + dcParts.map(function (q) { return (q.done ? '\u2713 ' : '\u2013 ') + q.part; }).join(' · '), { chores: 1, src: r.source, parts: dcParts, petId: dcFeed ? dcFeed.petId : null, petIds: dcFeed ? dcFeed.petIds : [] });
      }
      case 'pantry': { /* PANTRY: the whole burn goes into the signer's pantry; pp/px also change the list (see ACTIVATE_PANTRY_BLOCK) */
        if (!(amt > 0)) return L(r, 'rejected', 'pantry: nothing burned');
        var PR = pantryRec(w, src); if (w.pantryDay == null) w.pantryDay = day(b); PR.bal = r8(PR.bal + amt); PR.paid = r8(PR.paid + amt);
        var pids = t.runs ? runIds(refList(w, src, frAnchor(b, t.a), b), t.runs) : [], had = new Set(PR.ids), pch = 0;
        if (t.op === 'add') pids.forEach(function (id) { if (!had.has(id)) { had.add(id); pch++; } });
        else if (t.op === 'del') pids.forEach(function (id) { if (had.delete(id)) pch++; });
        else if (t.op === 'clear') { pch = had.size; had.clear(); }
        if (t.op) PR.ids = Array.from(had).sort(function (x, y) { return x - y; });
        return L(r, 'pantry', 'pantry +' + r8(amt) + ' XCPETS (balance ' + PR.bal + ')' + (t.op === 'add' ? ' · added ' + pch + ' pet' + (pch === 1 ? '' : 's') : t.op === 'del' ? ' · took ' + pch + ' pet' + (pch === 1 ? '' : 's') + ' off' : t.op === 'clear' ? ' · emptied the list (' + pch + ' pets)' : '') + ' · ' + PR.ids.length + ' on the list',
          { src: src, pantry: { op: t.op || 'fill', n: pch, bal: PR.bal, list: PR.ids.length }, pantryIds: pids });
      }
      case 'feedr': { /* FEED RUNS: turn the runs into pet numbers from the signer's eater list at the anchor block, then feed them like pet:fl */
        if (!feedRunsOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        var rlist = refList(w, src, frAnchor(b, t.a), b), rids = [], rpos = 0;
        for (var rq = 0; rq < t.runs.length; rq++) { if (rq % 2 === 0) { rpos += t.runs[rq]; continue; } for (var rj = 0; rj < t.runs[rq] && rpos < rlist.length; rj++) rids.push(rlist[rpos++].id); }
        if (!rids.length) return L(r, 'rejected', 'feed runs: no pets at those places');
        t = { action: 'feedr', ids: rids, fr: true };
      } /* falls through */
      case 'feedl': if (b < FEED_LIST_BLOCK) return L(r, 'rejected', 'unknown pet: tag (community food)'); /* falls through: same valuation/validation as feedm */
      case 'feedm': {  /* pets in ascending id order, each takes its own meal from the burn; a pet that can't be fed (or that the rest of the burn can't pay for) is skipped */
        if (t.action === 'feedm' && b < ACTIVATE_FEEDM_BLOCK) return L(r, 'rejected', 'unknown pet: tag (community food)');
        var left = amt, fed = [], skip = [], up = {}; w._fireFullM = 0;
        t.ids.forEach(function (id) { var z = pet(id), m = z ? mealFor(z.care, z.species, b, petThresholds(w, z, b)) : 0,
            no = !z ? 'no such pet' : z.released ? 'released' : z.owner !== src ? 'owner only' : z.dead ? 'dead (Pet Cemetery)' : hdHidden(z, src, b) ? 'discarded' : isZ(z) ? 'zombie (eats pets)' : (t.fr || mythicFullOn(b)) && (z.ascended || z.mythicCare || z.stage === 5) ? 'Mythic (does not eat)' : t.fr && questOn(b) && questAway(z, b) ? 'away on a quest' : z.feedDays[day(b)] ? 'already fed this day' : m === 0 ? 'fully fed' : left + 1e-9 < mealCost(w, z, m, b) ? 'burn too small for meal ' + mealCost(w, z, m, b) : null;
          if (no) { skip.push('#' + id + ' ' + no); return; }
          var zs = dropStage(w, z, b); left -= mealCost(w, z, m, b); w._fireFullM = (w._fireFullM || 0) + mealCost(w, z, m, b, true); var hf2 = hatchMealFree(w, z, b); z.care += m; noteOwnCare(w, z, m); if (!hf2) z.feedDays[day(b)] = 1; z.lastFed = b; liveAt(w, z, b); streakFeed(w, src, z, b, r.tx_hash); up[z.id] = dropStage(w, z, b) > zs; fed.push(z.id); });
        w._fireFull = w._fireFullM || null; w._fireFullM = 0; if (!fed.length) return L(r, 'rejected', 'multi-feed fed nobody: ' + skip.join(', '));
        var ml = L(r, 'feed', 'fed ' + fed.length + ' pets #' + fed.join(', #') + (skip.length ? ' · skipped ' + skip.join(', ') : ''), { petIds: fed, petId: fed[0] });
        fed.forEach(function (id) { token(w.byId[id], up[id] ? 'stageUp' : 'meal'); }); return ml;
      }
      case 'usespin': {  /* SAVED SPINS: 1-sat burn, N (1-10) wheel spins for the signer, each seeded with tx + ':' + i (same wheel rule as pet:spin) */
        if (!spinsOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        var have = spinsLeft(w, src, b), un = t.all ? have : t.n; if (t.all && !have) return L(r, 'rejected', 'no saved spins left'); if (have < un) return L(r, 'rejected', 'saved spins left ' + have + ', asked for ' + un); if (!bh) return L(r, 'rejected', 'block hash pending');
        var got = [], unfed = [], rwOn = REWEAR_GRANTS[r.tx_hash] === src, tgt = t.targets || null, spool = tgt ? targetPool(w, src, tgt, b) : wheelPool(w, src, b, true), spT = wheelTotal(spool); /* pool once per burn (speed fix, same results) */
        if (tgt && !spool.length) return L(r, 'rejected', 'picked spins: none of the picked pets is yours and alive, nothing spent');
        for (var si = 0; si < un; si++) { var sd = r.tx_hash + ':' + si; if (WHEEL_POOL_EACH_SPIN) { spool = tgt ? targetPool(w, src, tgt, b) : wheelPool(w, src, b, true); spT = wheelTotal(spool); } var sg = wheelPickT(spool, spT, sha(bh + sd + 'XCPETS:v2:wheel-pet')); if (!sg) break;
          var sopen = (sg.openSlots || []).length > 0, shh = sha(bh + sd + 'XCPETS:v2:gear-roll'), ssl = anySlotOn(b) ? rollSlotOf(sg, shh, b) : sopen ? sg.openSlots[parseInt(shh.slice(16, 24), 16) % sg.openSlots.length] : V2_SLOTS[parseInt(shh.slice(16, 24), 16) % V2_SLOTS.length], sit = pickItem(shh, ssl, sg.species, sg.tier, dedupFor(w, b, sg.owner));
          if (!sit) break; var sni = newItem(w, sit, sg.owner, 'usespin'); sni.rolledOn = sg.id; sni.wheel = 1; sni.saved = 1; if (anySlotOn(b) || stashOn(b)) placeRolled(w, sg, sni, b); else if (sopen) wear(w, sg, sni); /* any-slot rolls: locked slot -> pet's bag */ got.push({ petId: sg.id, gid: sni.gid }); if (rwOn) unfed.push(sg.lastFed == null); }
        if (!got.length) return L(r, 'rejected', 'Pepe Wheel: no living pet'); if (rwOn) rwNote(w, r, src, got, unfed);
        spinRec(w, src).used += got.length; spinRec(w, src).log.push({ block: b, tx: r.tx_hash, src: 'use', n: -got.length });
        var sx = { petId: got[0].petId, gid: got[0].gid, spins: got, wheel: 1, saved: true }; if (t.all) sx.all = true; if (tgt) sx.picked = tgt.length;
        return L(r, 'roll', 'used ' + (t.all ? 'all ' : '') + got.length + ' saved spin' + (got.length === 1 ? '' : 's') + (tgt ? ' on ' + spool.length + ' picked pet' + (spool.length === 1 ? '' : 's') : '') + ' · ' + spinsLeft(w, src, b) + ' left', sx); }
      case 'spin': if (!wheelOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)'); /* falls through */
      case 'roll': {
        if (wheelOn(b)) { if (below(w, amt, COSTS.roll, b)) return L(r, 'rejected', 'below roll cost ' + costAt(w, COSTS.roll, b)); if (!bh) return L(r, 'rejected', 'block hash pending');
          var wpool = wheelPool(w, src, b, true), wg = wheelPick(wpool, sha(bh + r.tx_hash + 'XCPETS:v2:wheel-pet')); if (!wg) return L(r, 'rejected', 'Pepe Wheel: no living pet');
          var wopen = (wg.openSlots || []).length > 0, wh = sha(bh + r.tx_hash + 'XCPETS:v2:gear-roll'), wsl = anySlotOn(b) ? rollSlotOf(wg, wh, b) : wopen ? wg.openSlots[parseInt(wh.slice(16, 24), 16) % wg.openSlots.length] : V2_SLOTS[parseInt(wh.slice(16, 24), 16) % V2_SLOTS.length], wit, wlk = 0;
          if (dropsOn(b)) { var wpr = paidRoll(w, src, wg, wh, b, t.slot, wsl); wsl = wpr.slot; wit = wpr.it; wlk = wpr.lucky; } else wit = pickItem(wh, wsl, wg.species, wg.tier, dedupFor(w, b, wg.owner)); /* GEAR DROPS: picked slot + lucky meters (before: the old roll, unchanged) */
          if (!wlk && wsl === 'hand' && kekCardOn(w, b) && eligible(KEK_CARD_ITEM, wg.species) && parseInt(sha(bh + r.tx_hash + 'XCPETS:v2:kekcard').slice(0, 12), 16) % KEK_CARD_DROP_N === 0) wit = BY_ID[KEK_CARD_ITEM];
          var wni = newItem(w, wit, wg.owner, 'roll'); wni.rolledOn = wg.id; wni.wheel = 1; if (anySlotOn(b) || stashOn(b)) placeRolled(w, wg, wni, b); else if (wopen) wear(w, wg, wni); luckAfter(w, src, wit, b); if (wlk) wni.lucky = wlk;
          var wT = wpool.reduce(function (s2, p2) { return s2 + wheelWt(p2); }, 0);
          return L(r, 'roll', 'Pepe Wheel picked #' + wg.id + ' (weight ' + wheelWt(wg) + ' of ' + wT + '): ' + wit.label + ' (' + slotLabel(wsl) + ')' + (wni.on === wg.id ? ' worn' : wni.bag != null ? ' -> #' + wg.id + "'s bag (slot locked)" : wni.stashed ? ' -> stash' : ' -> gear bag') + (wlk ? ' · lucky meter ' + (wlk >= 3 ? 'Legendary' : 'Rare+') : ''), wlk ? { petId: wg.id, gid: wni.gid, wheel: wpool.length, wheelW: wheelWt(wg), wheelT: wT, lucky: wlk } : { petId: wg.id, gid: wni.gid, wheel: wpool.length, wheelW: wheelWt(wg), wheelT: wT }); }
        var g = pet(t.petId), wy = !g ? 'no such pet' : g.released ? 'released' : g.owner !== src ? 'owner only' : g.dead ? 'dead' : below(w, amt, COSTS.roll, b) ? 'below roll cost ' + costAt(w, COSTS.roll, b) : !bh ? 'block hash pending' : null;
        if (wy) return L(r, 'rejected', wy);
        var h = sha(bh + r.tx_hash + 'XCPETS:v2:gear-roll'), slot = rollSlotOf(g, h, b), it = pickItem(h, slot, g.species, g.tier, dedupFor(w, b, g.owner), bodyOf(g));
        if (slot === 'hand' && kekCardOn(w, b) && eligible(KEK_CARD_ITEM, g.species) && parseInt(sha(bh + r.tx_hash + 'XCPETS:v2:kekcard').slice(0, 12), 16) % KEK_CARD_DROP_N === 0) it = BY_ID[KEK_CARD_ITEM]; /* LORDKEK card drop (gated) */
        var ni = newItem(w, it, g.owner, 'roll'); ni.rolledOn = g.id; placeRolled(w, g, ni, b);
        return L(r, 'roll', '#' + g.id + ' rolled ' + it.label + ' (' + slotLabel(slot) + ')' + (ni.bag != null ? ' -> bag (slot locked)' : ni.stashed ? ' -> stash' : ''), { petId: g.id, gid: ni.gid });
      }
      case 'froll': {  /* free gear roll (founder credits): any amount (1 sat of XCPETS is enough); same roll as pet:roll; one credit per successful roll */
        if (b < ACTIVATE_FOUNDER_BLOCK || spinsOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)'); /* closed at ACTIVATE_SPINS_BLOCK: credits became saved spins */
        var fg = pet(t.petId), fw = !(w.freeRolls[src] > 0) ? 'no free rolls left' : !fg ? 'no such pet' : fg.released ? 'released' : fg.owner !== src ? 'owner only' : fg.dead ? 'dead' : !bh ? 'block hash pending' : null;
        if (fw) return L(r, 'rejected', fw);
        var fh = sha(bh + r.tx_hash + 'XCPETS:v2:gear-roll'), fsl = rollSlotOf(fg, fh, b), fit = pickItem(fh, fsl, fg.species, fg.tier, dedupFor(w, b, fg.owner), bodyOf(fg));
        w.freeRolls[src]--; var fni = newItem(w, fit, fg.owner, 'froll'); fni.rolledOn = fg.id; placeRolled(w, fg, fni, b);
        return L(r, 'roll', '#' + fg.id + ' free roll: ' + fit.label + ' (' + slotLabel(fsl) + ') · ' + w.freeRolls[src] + ' free rolls left', { petId: fg.id, gid: fni.gid, free: true });
      }
      case 'release': {
        var done = []; t.ids.forEach(function (id) { var x = w.byId[id]; if (x && isZ(x) && x.owner === src) { cemEnd(w, x, 'crumble', b, { released: true }); done.push(id); return; } if (x && !x.released && x.owner === src) { x.released = b; done.push(id); wornOf(w, id).forEach(function (gg) { gg.on = null; }); } });
        return L(r, done.length ? 'release' : 'rejected', done.length ? 'released #' + done.join(', #') : 'nothing released', { ids: done });
      }
      case 'fight': {
        var A = pet(t.a), B = pet(t.b), e = below(w, amt, COSTS.fight, b) ? 'below fight cost ' + costAt(w, COSTS.fight, b) : !A || A.owner !== src ? 'challenger must be your pet' : t.a === t.b ? 'cannot fight itself' : fightable(A, b) || (fightable(B, b) ? 'opponent: ' + fightable(B, b) : null);
        if (!e && (A.fightDays[day(b)] || B.fightDays[day(b)])) e = 'one challenge fight per pet per 144-block day';
        if (!e && w.fights.some(function (f) { return f.status === 'open' && (f.a === t.a || f.b === t.a) && span(b, f.block) <= FIGHT_WINDOW; })) e = 'pet already has an open challenge';
        if (!e && modesOn(b) && inOpenFight(w, t.a, b)) e = 'pet already has an open challenge'; /* arena modes: Tag Team partners count too */
        if (e) return L(r, 'rejected', e);
        A.fightDays[day(b)] = 1;
        var f = { id: w.fights.length + 1, a: t.a, b: t.b, block: b, tx: r.tx_hash, status: 'open', expires: b + FIGHT_WINDOW, challenger: src };
        w.fights.push(f); return L(r, 'fight', '#' + t.a + ' challenged #' + t.b + ' (fight ' + f.id + ', accept by block ' + f.expires + ')', { fightId: f.id });
      }
      case 'sd': case 'tt': case 'join': return modeBurn(w, r, t, amt, bh, L, pet);
      case 'accept': {
        if (w.fights[t.fightId - 1] && w.fights[t.fightId - 1].mode) return modeBurn(w, r, t, amt, bh, L, pet);
        var F = w.fights[t.fightId - 1], err = !F ? 'no such fight' : below(w, amt, COSTS.accept, b) ? 'below accept cost ' + costAt(w, COSTS.accept, b) : F.status !== 'open' ? 'fight is ' + F.status : span(b, F.block) > FIGHT_WINDOW ? 'challenge expired' : null;
        if (!err && w.byId[F.b].owner !== src) err = 'only the challenged pet\'s owner can accept';
        if (F && !err && span(b, F.block) > FIGHT_WINDOW) F.status = 'expired';
        var Pa = F && pet(F.a), Pb = F && pet(F.b);
        if (!err) err = fightable(Pa, b) || fightable(Pb, b); if (!err && Pb.fightDays[day(b)]) err = 'pet already fought this day';
        if (!err && day(F.block) !== day(b) && Pa.fightDays[day(b)]) err = 'challenger already fought this day'; /* 2026-10-14: a challenge from an earlier day can't give the challenger a second battle today */
        if (!err && !bh) err = 'block hash pending';
        if (err) { if (F && err === 'challenge expired') F.status = 'expired'; return L(r, 'rejected', err); }
        Pb.fightDays[day(b)] = 1; Pa.fightDays[day(b)] = 1;
        var sa = snapshot(Pa, w), sb = snapshot(Pb, w), seedStr = bh + ':' + r.tx_hash, res = simulateFight(seedStr, sa, sb);
        var win = res.winner === 'a' ? Pa : Pb, los = res.winner === 'a' ? Pb : Pa;
        var piece = giveRandomPiece(w, los, win, sha(seedStr + ':spoils'), 'fight ' + F.id);
        los.blackEyeUntil = b + BLACK_EYE_BLOCKS; mgWardEye(w, los, 'fight ' + F.id); win.wins = (win.wins || 0) + 1; los.losses = (los.losses || 0) + 1; earnFight(w, win, los, b);
        Object.assign(F, { status: 'done', acceptBlock: b, acceptTx: r.tx_hash, seed: seedStr, snapA: sa, snapB: sb, winner: win.id, loser: los.id, turns: res.turns, maxA: res.maxA, maxB: res.maxB, spoils: piece ? { gid: piece.gid, label: piece.label } : null });
        return L(r, 'fightDone', 'fight ' + F.id + ': #' + win.id + ' beat #' + los.id + (piece ? ' and took ' + piece.label : ' (no takeable gear)'), { fightId: F.id });
      }
      case 'rumble': {
        if (rumbleOff(b)) return L(r, 'rejected', 'Royal Rumble entries are off (retired): plain burn (community food)');
        var P = pet(t.petId), wk = weekOf(b), R = w.rumbles[wk] || (w.rumbles[wk] = { week: wk, seedBlock: seedBlockOfWeek(wk), entrants: [], done: false });
        var hasGear = P && wornOf(w, P.id).some(function (g) { return !g.legendary; }), need = COSTS.rumble + (hasGear ? 0 : COSTS.rumbleStake);
        var er = !P || P.owner !== src ? 'your pet only' : fightable(P, b) || (b >= R.seedBlock ? 'entries closed (seed block)' : null) || (R.entrants.some(function (x) { return x.id === P.id; }) ? 'already entered' : null) || (amt < need ? 'needs ' + need + (hasGear ? '' : ' (69 entry + 690 stake: no gear to risk)') : null);
        if (er) return L(r, 'rejected', er);
        R.entrants.push({ id: P.id, stake: hasGear ? 'gear' : 'burn' });
        return L(r, 'rumble', '#' + P.id + ' entered Royal Rumble week ' + wk + ' (seed block ' + R.seedBlock + ', stake: ' + (hasGear ? 'one gear piece' : '690 burn') + ')');
      }
      case 'breed': {
        var X = pet(t.a), Y = pet(t.b), be = below(w, amt, breedCost(b), b) ? 'below breed cost ' + costAt(w, breedCost(b), b) : !X || X.owner !== src ? 'first pet must be yours' : t.a === t.b ? 'two different pets' : breedable(X, b) || (breedable(Y, b) ? 'partner: ' + breedable(Y, b) : null);
        if (!be && breedV2On(b)) be = kinWhy(X, Y);
        if (!be) be = resPairWhy(X, Y, b);
        if (be) return L(r, 'rejected', be);
        if (Y.owner !== src) { // two owners: this is a request (or the acceptance of the partner's mirrored request)
          var req = w.breedReqs.filter(function (q) { return q.a === t.b && q.b === t.a && !q.used && span(b, q.block) <= BREED_WINDOW; })[0];
          if (!req) { w.breedReqs.push({ a: t.a, b: t.b, block: b, tx: r.tx_hash, owner: src }); return L(r, 'breedReq', '#' + t.a + ' asked #' + t.b + ' to breed (partner burns pet:breed:' + t.b + ':' + t.a + ' within ' + BREED_WINDOW + ' blocks)'); }
          req.used = true; if (!bh) return L(r, 'rejected', 'block hash pending');
          var kid = breed(w, Y, X, bh, r.tx_hash, b, req.owner); return L(r, 'breed', 'bred #' + Y.id + ' x #' + X.id + ' -> Egg #' + kid.id + (kid.twinOf ? ' + twin Egg #' + kid.twinOf : ''), { petId: kid.id });
        }
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var k2 = breed(w, X, Y, bh, r.tx_hash, b, src); return L(r, 'breed', 'bred #' + X.id + ' x #' + Y.id + ' -> Egg #' + k2.id + (k2.twinOf ? ' + twin Egg #' + k2.twinOf : ''), { petId: k2.id });
      }
      case 'croll': {  /* community roll: Nakamoto (Mythic, every slot open) gets one item; the newest roll in a slot is worn */
        if (b < ACTIVATE_CROLL_BLOCK) return L(r, 'rejected', 'unknown pet: tag (community food)');
        if (t.nameCode && b < ACTIVATE_SLOTNAME_BLOCK) return L(r, 'rejected', 'unknown pet: tag (community food)');
        if (below(w, amt, COSTS.croll, b)) return L(r, 'rejected', 'below community roll cost ' + costAt(w, COSTS.croll, b) + ' (burn still feeds the community pet)');
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var ch = sha(bh + r.tx_hash + 'XCPETS:v2:community-roll'), cs = t.slot || V2_SLOTS[parseInt(ch.slice(16, 24), 16) % V2_SLOTS.length], ci = pickItem(ch, cs, 'nakamoto', 3, b >= ACTIVATE_DEDUP_BLOCK ? communityCounts(w) : null);
        if (!ci) return L(r, 'rejected', 'no community gear for ' + slotLabel(cs));
        var cg = { item: ci.id, label: ci.label, slot: ci.slot, tier: ci.tier, legendary: isLegendary(ci), block: b, tx: r.tx_hash, by: src };
        w.community.gear[ci.slot] = cg; w.community.gearLog.push(cg);
        return L(r, 'croll', 'community roll: the community pet got ' + ci.label + ' (' + slotLabel(ci.slot) + ')', { item: ci.id, slot: ci.slot });
      }
      case 'hatchwiz': {  /* WIZARD EGG: anyone, once the Wizard is in Cold Storage (see ACTIVATE_WIZ_COLD_BLOCK) */
        if (!wizColdOn(w, b) || b >= ACTIVATE_WIZ_PRIORITY_BLOCK) return L(r, 'rejected', 'unknown pet: tag (community food)'); /* exactly the old 'invalid' outcome; CLOSED from ACTIVATE_WIZ_PRIORITY_BLOCK (owner Oct 20 2026: Wizard is roll-only, 1 in 777) */
        if (amt < WIZ_EGG_COST) return L(r, 'rejected', 'below Wizard egg cost ' + WIZ_EGG_COST);
        if (!bh) return L(r, 'rejected', 'block hash pending');
        var wa = wizardArt(bh, r.tx_hash, b), wp = mk(w, src, wa, b, bornCare(b), r.tx_hash);
        var wl = L(r, 'hatch', 'hatched #' + wp.id + ' Bitcoin Wizard', { petId: wp.id }); token(wp, 'stageUp'); return wl;
      }
      case 'wsign': {  /* JOIN US SIGN: one free claim per wallet that fed the Wizard (any amount); worn at once if pet:sign:ID names your Wizard with Grip open */
        if (!wizColdOn(w, b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        var WM = w.wizardMythic, sw = amt + 1e-12 < WIZ_SIGN_MIN ? 'below claim minimum' : !(WM.by[src] > 0) ? 'only wallets that fed the Bitcoin Wizard can claim the sign' : WM.claimed[src] ? 'sign already claimed' : !BY_ID[WIZ_SIGN_ITEM] ? 'no sign item' : null;
        if (sw) return L(r, 'rejected', sw);
        WM.claimed[src] = b; var sg = newItem(w, BY_ID[WIZ_SIGN_ITEM], src, 'sign'), sp2 = t.petId != null ? pet(t.petId) : null;
        if (sp2 && sp2.owner === src && !sp2.dead && !sp2.released && eligible(WIZ_SIGN_ITEM, sp2.species) && (sp2.openSlots || []).indexOf('hand') >= 0) wear(w, sp2, sg);
        return L(r, 'sign', 'claimed the "Join us" sign' + (sg.on != null ? ' (worn by #' + sg.on + ')' : ' (in your stash)'), { gid: sg.gid, petId: sg.on });
      }
      case 'kekcard': {
        if (!kekCardOn(w, b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        var KM = w.kekMythic; KM.claimed = KM.claimed || {}; var kw = amt + 1e-12 < KEK_CARD_MIN ? 'below claim minimum' : !(KM.by[src] > 0) ? 'only wallets that fed Lord Kek can claim the card' : KM.claimed[src] ? 'card already claimed' : null;
        if (kw) return L(r, 'rejected', kw);
        KM.claimed[src] = b; var kc = newItem(w, BY_ID[KEK_CARD_ITEM], src, 'kekcard'), kp2 = t.petId != null ? pet(t.petId) : null;
        if (kp2 && kp2.owner === src && !kp2.dead && !kp2.released && eligible(KEK_CARD_ITEM, kp2.species) && (kp2.openSlots || []).indexOf('hand') >= 0) wear(w, kp2, kc);
        return L(r, 'kekcard', 'claimed the LORDKEK Rare Pepe card' + (kc.on != null ? ' (worn by #' + kc.on + ')' : ' (in your stash)'), { gid: kc.gid, petId: kc.on });
      }
      case 'ad': case 'unad': case 'rug': { /* Rug Me (only reached at/after ACTIVATE_RUGME_BLOCK) */
        var rw = rugCheck(w, t, src, b, amt, pet); if (rw) return L(r, 'rejected', rw); var ads = w.ads || [];
        if (t.action === 'ad') { if (!w.ads) w.ads = ads; var made = t.ids.map(function (id) { var ad = { id: ads.length + 1, pet: id, owner: src, req: parseReq(t.req), block: b, tx: r.tx_hash, state: 'open' }; ads.push(ad); return ad; });
          return L(r, 'rugAd', made.map(function (a) { return '#' + a.pet; }).join(', ') + ' posted Rug Me ad' + (made.length > 1 ? 's ' + made[0].id + '-' + made[made.length - 1].id : ' ' + made[0].id) + ' (' + reqText(made[0].req) + '), open until block ' + (b + AD_WINDOW - 1), { petId: made[0].pet, adId: made[0].id }); }
        if (t.action === 'unad') { var ua = ads[t.adId - 1]; ua.state = 'cancelled'; ua.closed = b; return L(r, 'rugUnad', 'Rug Me ad ' + ua.id + ' cancelled', { petId: ua.pet, adId: ua.id }); }
        if (!bh) return L(r, 'rejected', 'block hash not yet available (retry when confirmed)');
        var ta = ads[t.adId - 1], TA = pet(ta.pet), TB = pet(t.petId); ta.state = 'taken'; ta.taken = { pet: TB.id, owner: src, block: b, tx: r.tx_hash };
        var rk = breed(w, TA, TB, bh, r.tx_hash, b, ta.owner); ta.taken.kid = rk.id;
        return L(r, 'breed', 'Rug Me match (ad ' + ta.id + '): #' + TB.id + ' rugged #' + TA.id + ' -> Egg #' + rk.id + ' (' + (rk.tier != null ? TIER_LABELS[rk.tier] + ' ' : '') + speciesLabel(rk.species) + ') to the poster', { petId: rk.id, adId: ta.id }); }
      case 'invalid': return L(r, 'rejected', t.retired ? RETIRED_ACTIONS[t.retired] + ' was retired at block ' + ACTIVATE_RETIRE_TAGS_BLOCK + ' (community food)' : 'unknown pet: tag (community food)');
      case 'hi': {
        if (!giveOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        return L(r, 'hi', src + ' said hi: player #' + playerCode(playerNo(w, src)), { player: playerNo(w, src) }); }
      case 'deed': {  /* PET TOKEN BINDING (see ACTIVATE_SALES_BLOCK) */
        if (!salesOn(b)) { if (ACTIVATE_SPAM_RULES_BLOCK != null && rulesOn(w.tip)) (w._preTies = w._preTies || []).push({ t: t, src: src, b: b, tx: r.tx_hash }); return L(r, 'rejected', 'unknown pet: tag (community food)'); }
        var dlp = pet(t.petId), dly = deedWhy(w, t, src, b, amt, SALE_DEX ? dexIndex(SALE_DEX) : null); if (dly) return L(r, 'rejected', 'shop token: ' + dly);
        bindDeed(w, dlp, t.asset, src, b, r.tx_hash, dexIndex(SALE_DEX));
        return L(r, 'deed', '#' + dlp.id + ' has a pet token: ' + t.asset, { petId: dlp.id, asset: t.asset }); }
      case 'unsell': {  /* END A SHOP LISTING EARLY (see ACTIVATE_SALES_BLOCK) */
        if (!salesOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        var uns = unsellWhy(w, t, src, b, amt); if (uns[0]) return L(r, 'rejected', 'shop: ' + uns[0]);
        uns[1].endBlock = b + SALE_UNSELL_SETTLE; uns[1].unsellTx = r.tx_hash;
        return L(r, 'unsell', 'listing ' + uns[1].n + ' (#' + uns[1].petId + ') ends at block ' + uns[1].endBlock, { petId: uns[1].petId, listing: uns[1].n }); }
      case 'give': {  /* PET GIFTING (see ACTIVATE_GIVE_BLOCK) */
        if (!giveOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        if (TOKEN_ONLY) return L(r, 'rejected', NO_BURN_GIFT);
        var gvp = pet(t.petId), gvw = giveWhy(w, t, src, b, amt); if (gvw) return L(r, 'rejected', 'gift: ' + gvw);
        var gto = playerAddr(w, t.to), mv = giftMoves(w, gvp); noteGot(w, gvp, gto); gvp.owner = gto; gvp.lastGot = b;
        mv.worn.concat(mv.bag).forEach(function (g) { g.owner = gto; });
        var grec = { block: b, tx: r.tx_hash, petId: gvp.id, from: src, to: gto, toNo: t.to, tier: gvp.tier, gear: mv.worn.length + mv.bag.length };
        (gvp.gifts = gvp.gifts || []).push(grec); w.giftLog.push(grec);
        return L(r, 'gift', '#' + gvp.id + ' was gifted to player #' + playerCode(t.to) + (grec.gear ? ' with ' + grec.gear + ' gear' : ''), { petId: gvp.id, to: gto, gift: true }); }
      case 'swap': case 'swapok': case 'swapno': {  /* PET-FOR-PET SWAPS (see SWAP_WINDOW) */
        if (!giveOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        if (TOKEN_ONLY) return L(r, 'rejected', NO_BURN_GIFT);
        if (!(amt >= COSTS.give)) return L(r, 'rejected', 'below swap cost 1 dander');
        if (t.action === 'swap') { var sA = pet(t.mine), sB = pet(t.theirs);
          var sw = !sA || !sB ? 'no such pet' : t.mine === t.theirs ? 'same pet' : sA.owner !== src ? 'offer a pet of yours' : sB.owner === src ? 'both pets are yours' :
            sA.community || sB.community ? 'community pet' : sA.released || sB.released ? 'released' : sA.dead || sB.dead ? 'dead (Pet Cemetery)' : giveLocks(w, sA, b);
          if (sw) return L(r, 'rejected', 'swap: ' + sw);
          var SX = { n: w.swaps.length + 1, mine: t.mine, theirs: t.theirs, from: src, to: sB.owner, block: b, tx: r.tx_hash, status: 'open', expires: b + SWAP_WINDOW };
          w.swaps.push(SX); return L(r, 'swapOffer', 'swap offer ' + SX.n + ': #' + t.mine + ' for #' + t.theirs + ' (accept by block ' + SX.expires + ')', { swap: SX.n, petId: t.theirs }); }
        var X = w.swaps[t.n - 1];
        if (t.action === 'swapno') { if (!swapOpen(w, X, b)) return L(r, 'rejected', 'swap: ' + (X ? 'offer is ' + (X.status === 'open' ? 'expired' : X.status) : 'no such swap offer'));
          var xo = w.byId[X.theirs]; if (src !== X.from && !(xo && xo.owner === src)) return L(r, 'rejected', 'swap: not your offer');
          X.status = src === X.from ? 'cancelled' : 'declined'; X.closeBlock = b; return L(r, 'swapClose', 'swap offer ' + X.n + ' ' + X.status, { swap: X.n }); }
        if (X) { pet(X.mine); pet(X.theirs); } var sk = swapWhy(w, X, src, b); if (sk) return L(r, 'rejected', 'swap: ' + sk);
        var PA = w.byId[X.mine], PB = w.byId[X.theirs], mA = giftMoves(w, PA), mB = giftMoves(w, PB), oA = PA.owner, oB = PB.owner;
        noteGot(w, PA, oB); noteGot(w, PB, oA); PA.owner = oB; PB.owner = oA; PA.lastGot = b; PB.lastGot = b;
        mA.worn.concat(mA.bag).forEach(function (g) { g.owner = oB; }); mB.worn.concat(mB.bag).forEach(function (g) { g.owner = oA; });
        Object.assign(X, { status: 'done', doneBlock: b, doneTx: r.tx_hash, gearA: mA.worn.length + mA.bag.length, gearB: mB.worn.length + mB.bag.length, tierA: PA.tier, tierB: PB.tier });
        [[PA, oA, oB], [PB, oB, oA]].forEach(function (z) { var gr = { block: b, tx: r.tx_hash, petId: z[0].id, from: z[1], to: z[2], toNo: playerNo(w, z[2]), tier: z[0].tier, swap: X.n }; (z[0].gifts = z[0].gifts || []).push(gr); w.giftLog.push(gr); });
        return L(r, 'swap', 'swap ' + X.n + ': #' + PA.id + ' and #' + PB.id + ' changed owners', { swap: X.n, petIds: [PA.id, PB.id], petId: PB.id }); }
      case 'gives': {  /* BATCH GIFT: every pet is checked on its own; a locked pet is skipped with a reason, the rest move */
        if (!giveOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        if (TOKEN_ONLY) return L(r, 'rejected', NO_BURN_GIFT);
        if (!(amt >= COSTS.give)) return L(r, 'rejected', 'below gift cost 1 dander');
        var bto = playerAddr(w, t.to), bdone = [], bskip = [];
        t.ids.forEach(function (id) { pet(id); var why = giveWhy(w, { petId: id, to: t.to }, src, b); if (why) { bskip.push('#' + id + ' ' + why); return; }
          var bp = w.byId[id], bm = giftMoves(w, bp); noteGot(w, bp, bto); bp.owner = bto; bp.lastGot = b; bm.worn.concat(bm.bag).forEach(function (g) { g.owner = bto; });
          var br = { block: b, tx: r.tx_hash, petId: id, from: src, to: bto, toNo: t.to, tier: bp.tier, gear: bm.worn.length + bm.bag.length, batch: true };
          (bp.gifts = bp.gifts || []).push(br); w.giftLog.push(br); bdone.push(id); });
        if (!bdone.length) return L(r, 'rejected', 'gift: nothing moved: ' + bskip.join(', '));
        return L(r, 'gift', 'gifted ' + bdone.length + ' pet' + (bdone.length > 1 ? 's' : '') + ' #' + bdone.join(', #') + ' to player #' + playerCode(t.to) + (bskip.length ? ' · skipped ' + bskip.join(', ') : ''), { petIds: bdone, petId: bdone[0], to: bto, gift: true, skipped: bskip }); }
      case 'wagmi': {
        if (b < ACTIVATE_WAGMI_BLOCK) return L(r, 'rejected', 'unknown pet: tag (community food)');
        if (!(amt >= COSTS.wagmi)) return L(r, 'rejected', 'below WAGMI cost 1 sat');
        var wd = (w.wagmi[src] = w.wagmi[src] || {}); if (wagmiDaysAt(wd, b)[day(b)]) return L(r, 'wagmi', src + ' already said WAGMI on chain day ' + day(b) + ' (counts once)');
        wd[day(b)] = 1;
        if (wagmiPrizeOn(b)) { var F5 = (w.wagmiFirst[day(b)] = w.wagmiFirst[day(b)] || []); /* top-five prize: first 5 distinct wallets of the chain day (block, then tx order) */
          if (F5.length < WAGMI_PRIZE_N) { F5.push(src); earnSpin(w, src, b, r.tx_hash, 'wagmi', 1); return L(r, 'wagmi', src + ' said WAGMI for chain day ' + day(b) + ' (#' + F5.length + ' of the day: +1 saved spin)', { first5: F5.length }); } }
        return L(r, 'wagmi', src + ' said WAGMI for chain day ' + day(b));
      }
      case 'grave': {  /* GRAVE GEAR opt-in / cancel (see ACTIVATE_GRAVE_GEAR_BLOCK): owner only, living pet only, any amount */
        if (!graveOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)');
        var gq = pet(t.petId), gw = !gq ? 'no such pet' : gq.community ? 'community pet' : gq.released ? 'released' : gq.owner !== src ? 'owner only' : gq.dead ? 'dead (Pet Cemetery): too late to change' : null;
        if (gw) return L(r, 'rejected', gw);
        if (t.on) { gq.graveGear = b; gq.graveTx = r.tx_hash; } else { delete gq.graveGear; delete gq.graveTx; }
        return L(r, 'grave', t.on ? '#' + gq.id + ': worn gear stays on the grave if it dies' : '#' + gq.id + ': grave gear cancelled (gear goes back to the stash at death)', { petId: gq.id });
      }
      case 'oroll': {  /* OVERFLOW ROLL (Mythic discount): pet:of:ID, any amount (1 sat of XCPETS is enough), signed by the owner. Spends one of the pet's overflow rolls
         * (floor((care - 21,000) / 1,000) once the owner's discount applies, minus rolls used). Same gear roll as pet:roll, seeded from block hash + tx id with its own salt. */
        if (!mythicDiscountOn(b) || spinsOn(b)) return L(r, 'rejected', 'unknown pet: tag (community food)'); /* closed at ACTIVATE_SPINS_BLOCK: overflow counts as saved spins */
        var og = pet(t.petId), ow = !og ? 'no such pet' : og.community ? 'community pet' : og.released ? 'released' : og.owner !== src ? 'owner only' : og.dead ? 'dead' : !(overflowLeft(w, og, b) > 0) ? 'no overflow rolls left' : !bh ? 'block hash pending' : null;
        if (ow) return L(r, 'rejected', ow);
        var oh = sha(bh + r.tx_hash + 'XCPETS:v2:overflow-roll'), osl = rollSlotOf(og, oh, b), oit = pickItem(oh, osl, og.species, og.tier, dedupFor(w, b, og.owner), bodyOf(og));
        w.overflowUsed[og.id] = (w.overflowUsed[og.id] || 0) + 1; var oni = newItem(w, oit, og.owner, 'oroll'); oni.rolledOn = og.id; placeRolled(w, og, oni, b);
        return L(r, 'roll', '#' + og.id + ' overflow roll: ' + oit.label + ' (' + slotLabel(osl) + ') · ' + overflowLeft(w, og, b) + ' overflow rolls left', { petId: og.id, gid: oni.gid, free: true });
      }
      default: return L(r, 'plain', 'plain burn (community food)');
    }
  }
  /* Jake 2026-10-14: black sunglasses are GEAR only ('v2-bobo-face' "Shades"), never a born trait. v2 births (hatch / pack / breed / hybrids)
   * go through noBornShades: Bobo's DNA shades trait is forced off (pet.shades = false) and the 'beady' eye trait (label "Sunglasses",
   * same tier 0 as 'classic') becomes 'classic'. pet-core.js is untouched; pre-cutoff pets come from the frozen live engine and keep theirs. */
  function noBornShades(art) { art.shades = false; if (art.eyes === 'beady') art.eyes = 'classic'; if (art.hybrid && art.hybrid.eyes === 'beady') art.hybrid.eyes = 'classic'; return art; }
  /** bornTraits(pet, stage): the birth traits the generator assigned, as drawn (v2 overrides applied: no born sunglasses after the cutoff). Read-only. */
  function bornTraits(p, stage) { if (!p || !p.art || !PetCore.describe) return [];
    var art = Object.assign({}, p.art, { species: p.hybrid ? p.hybrid.shape || p.species : p.species }), d = {}; try { d = PetCore.describe(art, stage == null ? 3 : stage) || {}; } catch (e) { d = {}; }
    var rows = [['Pattern', d.Pattern], ['Eye trait', d.Eyes], ['Cheeks', d.Cheeks], ['Background', d.Background], ['Background colour', p.art.bgColor], ['Expression', d.Expression]];
    if (d.Shades && d.Shades !== 'None') rows.splice(2, 0, ['Shades', d.Shades]);
    if (p.breedBonus) rows.push(['Bred-true bonus', p.breedBonus.label]);
    if (p.hybrid) rows.unshift(['Hybrid', speciesLabel(p.hybrid.a || p.hybrid.shape) + ' × ' + speciesLabel(p.hybrid.b || p.hybrid.color)]);
    return rows.filter(function (r) { return r[1] != null && r[1] !== ''; }); }
  function mk(w, owner, art, b, care, tx) {
    var p = { id: w.nextPet++, owner: owner, art: art, species: art.species, tier: art.tierIndex, stats: Object.assign({}, art.baseStats), name: art.defaultName, care: care, hatchBlock: b, hatchTx: tx,
      lastFed: null, feedDays: {}, fightDays: {}, breeds: 0, lastBreed: null, parents: null, children: [], wins: 0, losses: 0, trophies: [] };
    if (p.species === 'kek' && specialNamesOn(b) && !w.pets.some(function (q) { return q.species === 'kek' && !q.parents && !q.hybrid; })) p.name = 'Kek'; /* SPECIAL EGG NAMES: the very first Lord Kek egg ever hatched keeps the name 'Kek' */
    if (rareEggsOn(b) && art.rareHatch) p.rareHatch = Object.assign({}, art.rareHatch);
    w.pets.push(p); w.byId[p.id] = p; lookDirty(w, p); liveAt(w, p, b); return p;
  }
  // ---------------------------------------------------------------- HYBRIDS (v2, 2026-10-14)
  // HYBRID_NAMES: display name per ORDERED pair 'parentA:parentB' (A = the requester / first pet). 13 x 12 = 156 entries; the 24 Nakamoto pairs
  // are reachable from block 971,674 (ACTIVATE_HYBRID_RATE_BLOCK: all pets can hybrid). Names are mashups of both parents (renamed 2026-10-16);
  // display-only: keys, replay and pet records never use them. Keep names unique and never equal to a species name.
  var HYBRID_NAMES = {
    /* Lord Kek hybrids, BOTH directions like every species (owner Oct 20 ~6:12 PM CT); reachable only once player Keks exist (ACTIVATE_KEK_BLOCK) */
    'kek:pepe': 'Kekpe', 'kek:wojak': 'Kekjak', 'kek:chud': 'Kekchud', 'kek:bobo': 'Kekbo', 'kek:mumu': 'Kekmu', 'kek:snibby': 'Kekby', 'kek:dodo': 'Kekdo', 'kek:kevin': 'Kekvin', 'kek:peepo': 'Kekpo', 'kek:sarutobi': 'Kektobi', 'kek:doge': 'Kekge', 'kek:lenny': 'Kekny', 'kek:nakamoto': 'Kekmoto',
    'pepe:kek': 'Pekek', 'wojak:kek': 'Wokek', 'chud:kek': 'Chukek', 'bobo:kek': 'Bokek', 'mumu:kek': 'Mukek', 'snibby:kek': 'Snikek', 'dodo:kek': 'Dokek', 'kevin:kek': 'Kekek', 'peepo:kek': 'Peekek', 'sarutobi:kek': 'Sakek', 'doge:kek': 'Dogkek', 'lenny:kek': 'Lekek', 'nakamoto:kek': 'Nakek',
    'kek:wizard': 'Kekzard', 'wizard:kek': 'Wikek',
    'pepe:wojak': 'Pejak', 'pepe:chud': 'Pechud', 'pepe:bobo': 'Pebo', 'pepe:mumu': 'Pemu', 'pepe:snibby': 'Pebby', 'pepe:dodo': 'Pepodo', 'pepe:kevin': 'Pevin', 'pepe:peepo': 'Pepeep', 'pepe:sarutobi': 'Pebi', 'pepe:doge': 'Pege', 'pepe:lenny': 'Pelen', 'pepe:nakamoto': 'Peto',
    'wojak:pepe': 'Wope', 'wojak:chud': 'Wochud', 'wojak:bobo': 'Wobo', 'wojak:mumu': 'Womu', 'wojak:snibby': 'Wobby', 'wojak:dodo': 'Wodo', 'wojak:kevin': 'Wovin', 'wojak:peepo': 'Wopo', 'wojak:sarutobi': 'Wobi', 'wojak:doge': 'Woge', 'wojak:lenny': 'Wolen', 'wojak:nakamoto': 'Woto',
    'chud:pepe': 'Chupe', 'chud:wojak': 'Chujak', 'chud:bobo': 'Chubo', 'chud:mumu': 'Chumu', 'chud:snibby': 'Chusnib', 'chud:dodo': 'Chudo', 'chud:kevin': 'Chuvin', 'chud:peepo': 'Chupo', 'chud:sarutobi': 'Chubi', 'chud:doge': 'Chuge', 'chud:lenny': 'Chulen', 'chud:nakamoto': 'Chuto',
    'bobo:pepe': 'Bope', 'bobo:wojak': 'Bojak', 'bobo:chud': 'Bochud', 'bobo:mumu': 'Bomu', 'bobo:snibby': 'Bosnib', 'bobo:dodo': 'Bodo', 'bobo:kevin': 'Bovin', 'bobo:peepo': 'Bopo', 'bobo:sarutobi': 'Bobi', 'bobo:doge': 'Boge', 'bobo:lenny': 'Bolen', 'bobo:nakamoto': 'Bomoto',
    'mumu:pepe': 'Mupe', 'mumu:wojak': 'Mujak', 'mumu:chud': 'Muchud', 'mumu:bobo': 'Mubo', 'mumu:snibby': 'Mubby', 'mumu:dodo': 'Mudod', 'mumu:kevin': 'Muvin', 'mumu:peepo': 'Mupo', 'mumu:sarutobi': 'Mubi', 'mumu:doge': 'Muge', 'mumu:lenny': 'Mulen', 'mumu:nakamoto': 'Mumoto',
    'snibby:pepe': 'Snipe', 'snibby:wojak': 'Snijak', 'snibby:chud': 'Snichud', 'snibby:bobo': 'Snibo', 'snibby:mumu': 'Snimu', 'snibby:dodo': 'Snido', 'snibby:kevin': 'Snivin', 'snibby:peepo': 'Snipo', 'snibby:sarutobi': 'Snibi', 'snibby:doge': 'Snige', 'snibby:lenny': 'Snilen', 'snibby:nakamoto': 'Snito',
    'dodo:pepe': 'Dopep', 'dodo:wojak': 'Dojak', 'dodo:chud': 'Dochud', 'dodo:bobo': 'Dobo', 'dodo:mumu': 'Domu', 'dodo:snibby': 'Dosnib', 'dodo:kevin': 'Dovin', 'dodo:peepo': 'Dopeep', 'dodo:sarutobi': 'Dobi', 'dodo:doge': 'Dodog', 'dodo:lenny': 'Dolen', 'dodo:nakamoto': 'Doto',
    'kevin:pepe': 'Kepe', 'kevin:wojak': 'Kejak', 'kevin:chud': 'Kechud', 'kevin:bobo': 'Kebo', 'kevin:mumu': 'Kemu', 'kevin:snibby': 'Kebby', 'kevin:dodo': 'Kedo', 'kevin:peepo': 'Kepo', 'kevin:sarutobi': 'Kebi', 'kevin:doge': 'Kege', 'kevin:lenny': 'Kelen', 'kevin:nakamoto': 'Kemoto',
    'peepo:pepe': 'Peepep', 'peepo:wojak': 'Peejak', 'peepo:chud': 'Peechud', 'peepo:bobo': 'Peebo', 'peepo:mumu': 'Peemu', 'peepo:snibby': 'Peebby', 'peepo:dodo': 'Peedo', 'peepo:kevin': 'Peevin', 'peepo:sarutobi': 'Peebi', 'peepo:doge': 'Peege', 'peepo:lenny': 'Peelen', 'peepo:nakamoto': 'Peeto',
    'sarutobi:pepe': 'Sape', 'sarutobi:wojak': 'Sajak', 'sarutobi:chud': 'Sachud', 'sarutobi:bobo': 'Sabo', 'sarutobi:mumu': 'Samu', 'sarutobi:snibby': 'Sabby', 'sarutobi:dodo': 'Sadod', 'sarutobi:kevin': 'Savin', 'sarutobi:peepo': 'Sapeep', 'sarutobi:doge': 'Sadoge', 'sarutobi:lenny': 'Salen', 'sarutobi:nakamoto': 'Samoto',
    'doge:pepe': 'Dogpe', 'doge:wojak': 'Dogjak', 'doge:chud': 'Dogchud', 'doge:bobo': 'Dogbo', 'doge:mumu': 'Dogmu', 'doge:snibby': 'Dogsnib', 'doge:dodo': 'Dogdo', 'doge:kevin': 'Dogvin', 'doge:peepo': 'Dogpeep', 'doge:sarutobi': 'Dogtobi', 'doge:lenny': 'Doglen', 'doge:nakamoto': 'Dogmoto',
    'lenny:pepe': 'Lepe', 'lenny:wojak': 'Lejak', 'lenny:chud': 'Lechud', 'lenny:bobo': 'Lebo', 'lenny:mumu': 'Lemu', 'lenny:snibby': 'Lebby', 'lenny:dodo': 'Ledo', 'lenny:kevin': 'Lekev', 'lenny:peepo': 'Lepo', 'lenny:sarutobi': 'Lebi', 'lenny:doge': 'Lege', 'lenny:nakamoto': 'Leto',
    /* Wizard hybrids (branch wizard-breed-on, FINAL proposed names Oct 22 2026; owner said YES to Wizard breeding; reachable only from ACTIVATE_WIZ_BREED_BLOCK) */
    'wizard:pepe': 'Wizpe', 'wizard:wojak': 'Wizjak', 'wizard:chud': 'Wizchud', 'wizard:bobo': 'Wizbo', 'wizard:mumu': 'Wizmu', 'wizard:snibby': 'Wizsnib', 'wizard:dodo': 'Wizdo', 'wizard:kevin': 'Wizvin', 'wizard:peepo': 'Wizpo', 'wizard:sarutobi': 'Wiztobi', 'wizard:doge': 'Wizdoge', 'wizard:lenny': 'Wizlen', 'wizard:nakamoto': 'Wizmoto',
    'pepe:wizard': 'Pewiz', 'wojak:wizard': 'Wowiz', 'chud:wizard': 'Chuwiz', 'bobo:wizard': 'Bowiz', 'mumu:wizard': 'Muwiz', 'snibby:wizard': 'Sniwiz', 'dodo:wizard': 'Dowiz', 'kevin:wizard': 'Kevwiz', 'peepo:wizard': 'Peewiz', 'sarutobi:wizard': 'Sawiz', 'doge:wizard': 'Dogwiz', 'lenny:wizard': 'Lewiz', 'nakamoto:wizard': 'Nawiz',
    'nakamoto:pepe': 'Napep', 'nakamoto:wojak': 'Najak', 'nakamoto:chud': 'Nachud', 'nakamoto:bobo': 'Nabo', 'nakamoto:mumu': 'Namu', 'nakamoto:snibby': 'Nabby', 'nakamoto:dodo': 'Nadod', 'nakamoto:kevin': 'Navin', 'nakamoto:peepo': 'Napo', 'nakamoto:sarutobi': 'Nabi', 'nakamoto:doge': 'Nage', 'nakamoto:lenny': 'Nalen'
  };
  /* FUNTRUMP 2-way names (LIVE from ACTIVATE_FUNTRUMP_BLOCK = 972,880; used once a FUNTRUMP egg rolls):
   * shape species first: <species>trump (Pepetrump) / Fun<species> (Funjak). Never overrides an existing name. */
  ['pepe', 'wojak', 'chud', 'bobo', 'mumu', 'snibby', 'dodo', 'kevin', 'peepo', 'sarutobi', 'doge', 'lenny', 'nakamoto', 'kek', 'wizard'].forEach(function (sp, i) {
    var A = ['Pepe', 'Wo', 'Chud', 'Bo', 'Mu', 'Snib', 'Do', 'Kev', 'Peep', 'Saru', 'Doge', 'Len', 'Naka', 'Kek', 'Wiz'][i], B = ['pepe', 'jak', 'chud', 'bo', 'mu', 'by', 'do', 'vin', 'po', 'tobi', 'ge', 'ny', 'moto', 'kek', 'zard'][i];
    if (!HYBRID_NAMES[sp + ':funtrump']) HYBRID_NAMES[sp + ':funtrump'] = A + 'trump'; if (!HYBRID_NAMES['funtrump:' + sp]) HYBRID_NAMES['funtrump:' + sp] = 'Fun' + B; });
  /* THE WHITE RABBIT 2-way names (PREVIEW, reachable only once a White Rabbit egg rolls). Owner Nov 4 2026: ONE name per pair (either parent order), ending
   * -bbit / -abbit (a Bitcoin nod): Pepebbit, Dogebbit, Wojabbit, Homerbbit, Kekabbit, Trumpabbit ... */
  var WR_NAMES = { pepe: 'Pepebbit', wojak: 'Wojabbit', chud: 'Chudabbit', bobo: 'Bobbit', mumu: 'Mubbit', snibby: 'Snibabbit', dodo: 'Dobbit', kevin: 'Kevabbit', peepo: 'Peepobbit',
    sarutobi: 'Sarubbit', doge: 'Dogebbit', lenny: 'Lenabbit', nakamoto: 'Nakabbit', kek: 'Kekabbit', wizard: 'Wizabbit', funtrump: 'Trumpabbit', homer: 'Homerbbit', viking: 'Vikabbit' };
  Object.keys(WR_NAMES).forEach(function (sp) { HYBRID_NAMES[sp + ':rabbit'] = WR_NAMES[sp]; HYBRID_NAMES['rabbit:' + sp] = WR_NAMES[sp]; });
  /* GROYPER 2-way names (PREVIEW, reachable only once a Groyper egg rolls): ONE name per pair (either parent order, the Rabbit's rule), Groy + the partner's
   * end: Groypepe, Groyjak, Groydoge, Groymer, Groybbit ... DJ Pepe's pair is set by DJ_NAMES below (DJoyper). */
  var GP_NAMES = { pepe: 'Groypepe', wojak: 'Groyjak', chud: 'Groychud', bobo: 'Groybo', mumu: 'Groymu', snibby: 'Groybby', dodo: 'Groydo', kevin: 'Groyvin', peepo: 'Groypo',
    sarutobi: 'Groytobi', doge: 'Groydoge', lenny: 'Groyny', nakamoto: 'Groymoto', kek: 'Groykek', wizard: 'Groyzard', funtrump: 'Groytrump', homer: 'Groymer', rabbit: 'Groybbit',
    viking: 'Groyking', chad: 'Groychad', jacksonpepe: 'Groyckory', orangedragon: 'Groygon' };
  Object.keys(GP_NAMES).forEach(function (sp) { HYBRID_NAMES[sp + ':groyper'] = GP_NAMES[sp]; HYBRID_NAMES['groyper:' + sp] = GP_NAMES[sp]; });
  /* ASPIE hybrid names (gated by ACTIVATE_ASPIE_BLOCK; no aspie-root pet exists before it): Aspi + partner end, either order */
  var AS_NAMES = { pepe: 'Aspepe', wojak: 'Aspijak', chud: 'Aspichud', bobo: 'Aspibo', mumu: 'Aspimu', snibby: 'Aspibby', dodo: 'Aspido', kevin: 'Aspivin', peepo: 'Aspeepo',
    sarutobi: 'Aspitobi', doge: 'Aspidoge', lenny: 'Aspilenny', nakamoto: 'Aspimoto', kek: 'Aspikek', wizard: 'Aspizard', funtrump: 'Aspitrump', homer: 'Aspimer', rabbit: 'Aspibbit',
    groyper: 'Aspoyper', viking: 'Aspiking', chad: 'Aspichad', jacksonpepe: 'Aspickory', orangedragon: 'Aspigon', djpepe: 'DJaspie' };
  Object.keys(AS_NAMES).forEach(function (sp) { HYBRID_NAMES[sp + ':aspie'] = AS_NAMES[sp]; HYBRID_NAMES['aspie:' + sp] = AS_NAMES[sp]; });
  /* 3-way with the White Rabbit: the two other roots (in order) + -bbit after a vowel / -abbit after a consonant (Pejobbit, Kekzabbit) */
  function wr3Name(r) { var o = r.filter(function (x) { return x !== 'rabbit'; }), p1 = function (sp) { var i = H3_ORDER.indexOf(sp); return sp === 'viking' ? 'Vik' : sp === 'homer' ? 'Ho' : (H3_S1[i] || sp.charAt(0).toUpperCase() + sp.slice(1, 3)); },
    p2 = function (sp) { var i = H3_ORDER.indexOf(sp); return sp === 'viking' ? 'vi' : sp === 'homer' ? 'mer' : (H3_S2[i] || sp.slice(0, 3)); }, pre = p1(o[0]) + p2(o[1]); return pre + (/[aeiouy]$/i.test(pre) ? 'bbit' : 'abbit'); }
  var HYBRID_CHANCE_10K = 1500;      // LEGACY (blocks 971,501-971,673 only, kept so those breeds replay exactly): old 15% cross-species hybrid rate
  var HYBRID_RARITY_UP_10K = 1000;   // hybrid rarity = higher parent's tier; 10% one tier up (capped at Legendary)
  /* Hybrid rate (Jake 2026-10-16, "all pets can hybrid"): from ACTIVATE_HYBRID_RATE_BLOCK two DIFFERENT purebred species (Nakamoto included) breed a
   * hybrid with probability exactly 684773435 / 1e9 (68.4773435%), replacing HYBRID_CHANCE_10K and the Nakamoto exclusion. stream() gives 32-bit draws, and
   * 2^32 mod 1e9 would bias the result by ~3 points, so after activation TWO draws are combined into a 53-bit integer (x = d1 * 2^21 + (d2 >>> 11)),
   * then x mod 1e9: bias < 1e9 / 2^53 ~ 1.1e-7. Before the block the old single 10K draw (and no draw for Nakamoto pairs) is used, so replays are identical.
   * Same-species pairs stay purebred; hybrid-parent rules unchanged. */
  var ACTIVATE_HYBRID_RATE_BLOCK = 971674;  // Bitcoin tip 971,668 at 2026-10-16 00:14 CT + 6 (Jake approved)
  var HYBRID_RATE_1E9 = 684773435;
  function hybridRateOn(b) { return b != null && b >= ACTIVATE_HYBRID_RATE_BLOCK; }
  function draw1e9(R) { var hi = R(), lo = R() >>> 11; return (hi * 2097152 + lo) % 1e9; }
  /* Bred-true bonus (Jake 2026-10-16, PROPOSAL pool): from ACTIVATE_HYBRID_RATE_BLOCK every same-species purebred breed (incl. Nakamoto x Nakamoto)
   * gives exactly one bonus, from its own stream sha-seeded 'XCPETS:v2:breed-bonus:' + hex (no existing draw moves). Pool (weights of 100):
   *   stat 50: +BRED_TRUE_STAT to one random stat;  pattern 30: the rarest pattern allowed at the child's tier (t <= tier) it doesn't already have;
   *   eyes 20: the rarest eye trait allowed at its tier it doesn't have (never Sunglasses/'beady': no born shades after the cutoff).
   * Laser eyes / Galaxy / Rainbow only for Legendary children, Star / Checker / Two-tone from Rare, etc. (PetCore t rule). If no new trait is allowed
   * (e.g. a Common child already on Classic eyes), it falls back to the stat bonus. The game has no shiny/sparkle effect, so none is offered. */
  var BRED_TRUE_STAT = 3, BRED_TRUE_POOL = [{ k: 'stat', w: 50 }, { k: 'pattern', w: 30 }, { k: 'eyes', w: 20 }];
  /* Breed fix (Jake approved drafting 2026-10-16). From ACTIVATE_BREED_FIX_BLOCK, for EVERY breed (same species, cross-species, hybrids):
   * (1) CAP: every tier-gated born trait of the baby (pattern, eyes, band, armor, cape, weapon, crown, background from PetCore.BACKGROUNDS, and a
   *     hybrid's plan eyes) whose unlock tier t is above the baby's FINAL tier is replaced by the first-listed option at the highest t <= that tier
   *     (deterministic, no randomness). Traits already allowed are untouched. Applied before the bred-true bonus.
   * (2) BONUS: the bred-true pattern / eye bonus applies only if the chosen option is a strict upgrade (higher t) over the (capped) trait;
   *     otherwise the SAME draw x gives the +BRED_TRUE_STAT stat bonus. The bonus can never downgrade, side-grade or no-op.
   * Before the block: byte-identical to the old behaviour. Forward-only: no migration of existing babies. */
  var ACTIVATE_BREED_FIX_BLOCK = 971772; // tip 971766 + 6 at push time (Jake approved 2026-10-16)
  function breedFixOn(b) { return b != null && b >= ACTIVATE_BREED_FIX_BLOCK; }
  var CAP_POOLS = { pattern: 'PATTERNS', eyes: 'EYES', band: 'BANDS', armor: 'ARMORS', cape: 'CAPES', weapon: 'WEAPONS', crown: 'CROWNS', background: 'BACKGROUNDS' };
  function capOne(pool, id, tier) { var cur = pool.filter(function (o) { return o.id === id; })[0]; if (!cur || cur.t <= tier) return id;
    var ok = pool.filter(function (o) { return o.t <= tier; }), top = Math.max.apply(null, ok.map(function (o) { return o.t; })); return ok.filter(function (o) { return o.t === top; })[0].id; }
  /** capTraits(art, tier) -> [{trait, from, to}] (mutates art). */
  function capTraits(art, tier) { var out = [];
    Object.keys(CAP_POOLS).forEach(function (k) { var pool = PetCore[CAP_POOLS[k]]; if (!pool || art[k] == null) return; var v = capOne(pool, art[k], tier); if (v !== art[k]) { out.push({ trait: k, from: art[k], to: v }); art[k] = v; } });
    if (art.hybrid && art.hybrid.eyes != null) { var he = capOne(PetCore.EYES, art.hybrid.eyes, tier); if (he !== art.hybrid.eyes) { out.push({ trait: 'hybrid.eyes', from: art.hybrid.eyes, to: he }); art.hybrid.eyes = he; } }
    return out; }
  function tOf(pool, id) { var o = pool.filter(function (q) { return q.id === id; })[0]; return o ? o.t : -1; }
  function bredTrueBonus(hex, art, tier, stats, fix) { var R = stream('XCPETS:v2:breed-bonus:' + hex), r = R() % 100, kind = 'stat';
    for (var i = 0; i < BRED_TRUE_POOL.length; i++) { if (r < BRED_TRUE_POOL[i].w) { kind = BRED_TRUE_POOL[i].k; break; } r -= BRED_TRUE_POOL[i].w; }
    var x = R();
    function rarest(pool, cur, skip) { var ok = pool.filter(function (o) { return o.t <= tier && o.id !== cur && skip.indexOf(o.id) < 0; }); if (!ok.length) return null;
      var top = Math.max.apply(null, ok.map(function (o) { return o.t; })); ok = ok.filter(function (o) { return o.t === top; }); return ok[x % ok.length]; }
    if (kind === 'pattern') { var pt = rarest(PetCore.PATTERNS, art.pattern, []); if (pt && (!fix || pt.t > tOf(PetCore.PATTERNS, art.pattern))) { art.pattern = pt.id; return { kind: 'pattern', id: pt.id, label: pt.label }; } }
    if (kind === 'eyes') { var ey = rarest(PetCore.EYES, art.eyes, ['beady']); if (ey && (!fix || ey.t > tOf(PetCore.EYES, art.eyes))) { art.eyes = ey.id; return { kind: 'eyes', id: ey.id, label: ey.label }; } }
    var keys = PetCore.STAT_KEYS, sk = keys[x % keys.length]; stats[sk] += BRED_TRUE_STAT; return { kind: 'stat', stat: sk, value: BRED_TRUE_STAT, label: '+' + BRED_TRUE_STAT + ' ' + sk.toUpperCase() }; }
  var HYBRID_TRUE_10K = 5000;        // hybrid x a root species: 50% that hybrid again, else the purebred
  function isHybrid(sp) { return typeof sp === 'string' && (sp.indexOf('hyb:') === 0 || sp.indexOf('hyb3:') === 0); }
  function isHybrid3(sp) { return typeof sp === 'string' && sp.indexOf('hyb3:') === 0; }
  var DJ_NAMES = { pepe: 'DJepe', wojak: 'DJojak', chud: 'DJud', bobo: 'DJobo', mumu: 'DJumu', snibby: 'DJibby', dodo: 'DJodo', kevin: 'DJevin', peepo: 'DJeepo',
    sarutobi: 'DJarutobi', doge: 'DJoge', lenny: 'DJenny', nakamoto: 'DJakamoto', kek: 'DJek', wizard: 'DJizard', funtrump: 'DJrump', homer: 'DJomer', rabbit: 'DJabbit', groyper: 'DJoyper', viking: 'DJiking', chad:'DJad' };
  Object.keys(DJ_NAMES).forEach(function (sp) { HYBRID_NAMES[sp + ':djpepe'] = DJ_NAMES[sp]; HYBRID_NAMES['djpepe:' + sp] = DJ_NAMES[sp]; });
  function hybridKey(a, b) { return 'hyb:' + a + ':' + b; }
  function hybrid3Key(a, b, c) { return 'hyb3:' + a + ':' + b + ':' + c; }
  function hybridRoots(sp) { return isHybrid3(sp) ? sp.slice(5).split(':') : isHybrid(sp) ? sp.slice(4).split(':') : [sp]; }
  /* Three-way names (display-only): first part of A + middle of B + end of C, e.g. hyb3:pepe:dodo:kevin = Pe+do+vin = 'Pedovin'. */
  var H3_ORDER = ['pepe', 'wojak', 'chud', 'bobo', 'mumu', 'snibby', 'dodo', 'kevin', 'peepo', 'sarutobi', 'doge', 'lenny', 'nakamoto', 'kek', 'wizard', 'funtrump', 'homer', 'rabbit', 'chad', 'djpepe', 'groyper'];
  var H3_S1 = ['Pe', 'Wo', 'Chu', 'Bo', 'Mu', 'Sni', 'Do', 'Ke', 'Pee', 'Sa', 'Dog', 'Le', 'Na', 'Kek', 'Wi', 'Fun'], H3_S2 = ['pe', 'jo', 'chu', 'bo', 'mu', 'nib', 'do', 'ke', 'pee', 'ru', 'go', 'len', 'ka', 'kek', 'zi', 'tru'],
    H3_S3 = ['pe', 'jak', 'chud', 'bo', 'mu', 'by', 'do', 'vin', 'po', 'tobi', 'ge', 'ny', 'moto', 'kek', 'zard', 'trump'];
  function h3part(T, sp) { if(sp==='djpepe')return T===H3_S1?'DJ':T===H3_S2?'dj':'pe'; if (sp === 'chad') return T === H3_S1 ? 'Cha' : T === H3_S2 ? 'cha' : 'chad'; if (sp === 'jacksonpepe') return T === H3_S1 ? 'Hick' : T === H3_S2 ? 'hick' : 'ory'; if (sp === 'orangedragon') return T === H3_S1 ? 'Dra' : T === H3_S2 ? 'dra' : 'gon'; if (sp === 'viking') return T === H3_S1 ? 'Vik' : T === H3_S2 ? 'vi' : 'king'; if (sp === 'rabbit') return T === H3_S1 ? 'Rab' : T === H3_S2 ? 'bi' : 'bit'; /* THE WHITE RABBIT (PREVIEW) */ if (sp === 'groyper') return T === H3_S1 ? 'Groy' : T === H3_S2 ? 'oy' : 'per'; /* GROYPER (PREVIEW) */ if (sp === 'aspie') return T === H3_S1 ? 'As' : T === H3_S2 ? 'spi' : 'pie'; /* ASPIE */ var i = H3_ORDER.indexOf(sp); return i < 0 ? sp : T[i]; }
  /* VIKING hybrid names (viking-1of1): Vik + partner end ('Vikpe', 'Vikzard'), partner start + king ('Peking', 'Wiking'); inert until a viking-root pet exists */
  H3_ORDER.forEach(function (sp, i) { if (sp === 'rabbit' || sp === 'groyper') return; /* Vikabbit (WR_NAMES), Groyking (GP_NAMES) */ HYBRID_NAMES['viking:' + sp] = 'Vik' + (H3_S3[i] || 'mer'); HYBRID_NAMES[sp + ':viking'] = (H3_S1[i] || 'Ho') + 'king'; });
  H3_ORDER.concat(['viking']).forEach(function (sp, i) { if (sp === 'rabbit' || sp === 'groyper') return; var e = sp === 'viking' ? 'king' : (H3_S3[i] || 'mer'), b0 = sp === 'viking' ? 'Viki' : (H3_S1[i] || 'Ho'); HYBRID_NAMES['jacksonpepe:' + sp] = 'Hick' + e; HYBRID_NAMES[sp + ':jacksonpepe'] = b0 + 'ckory'; }); /* OLD HICKORY hybrid names: 'Hickpe', 'Peckory' */
  H3_ORDER.concat(['viking']).forEach(function (sp, i) { if (sp === 'rabbit' || sp === 'groyper') return; var e = sp === 'viking' ? 'king' : (H3_S3[i] || 'mer'), b0 = sp === 'viking' ? 'Vi' : (H3_S1[i] || 'Ho'); HYBRID_NAMES['orangedragon:' + sp] = 'Dra' + e; HYBRID_NAMES[sp + ':orangedragon'] = b0 + 'gon'; }); /* ORANGE DRAGON hybrid names: 'Drape', 'Pegon' */
  function hybridName(sp) { var r = hybridRoots(sp); if (r.length === 3 && r.indexOf('rabbit') >= 0) return wr3Name(r); if (r.length === 3) return h3part(H3_S1, r[0]) + h3part(H3_S2, r[1]) + h3part(H3_S3, r[2]);
    return HYBRID_NAMES[r[0] + ':' + r[1]] || (r[0] + '-' + r[1]); }
  /* DISPLAY-ONLY hybrid names (owner Oct 26 2026 'Should say Nakatrump', renamed Oct 26 2026 ~6:46 PM CT to 'Trukekamoto'). hybridName() is unchanged because it feeds p.hybrid.name and replay log text;
   * only labels shown to players use hybridLabel().
   * Homer's 3-way syllables are display-only too (Ho / mo / mer). h3part has no Homer row, so hybridName still glues in the word "undefined"
   * and that string stays on the pet. A 2-way with no mashup in HYBRID_NAMES still stores "homer-dodo"; the label uses the same start + end pieces. */
  var HYBRID_DISPLAY = { 'hyb3:nakamoto:kek:funtrump': 'Trukekamoto' };
  function dispSlot(T, sp) { if (sp === 'homer') return T === H3_S1 ? 'Ho' : T === H3_S2 ? 'mo' : 'mer'; return h3part(T, sp); }
  function hybridLabel(sp) { if (HYBRID_DISPLAY[sp]) return HYBRID_DISPLAY[sp]; var r = hybridRoots(sp), n = hybridName(sp);
    if (r.length === 3 && r.indexOf('rabbit') < 0 && n.indexOf('undefined') >= 0) return dispSlot(H3_S1, r[0]) + dispSlot(H3_S2, r[1]) + dispSlot(H3_S3, r[2]);
    if (r.length === 2 && r[0] !== r[1] && (n.indexOf('-') >= 0 || n.indexOf('undefined') >= 0)) return dispSlot(H3_S1, r[0]) + dispSlot(H3_S3, r[1]);
    return n; }
  function speciesLabel(sp) { if (sp === 'aspie') return 'Aspie'; if (sp === 'djpepe') return 'DJ Pepe'; if (sp === 'starlordkek') return 'Star-Lord Kek'; if (sp === 'rabbit') return 'The White Rabbit'; if (sp === 'groyper') return 'Groyper'; if (sp === 'orangedragon') return 'Orange Dragon'; if (sp === 'homer') return 'Homer Pepe'; if (sp === 'funtrump') return 'FUNTRUMP'; if (sp === 'wizard') return 'Bitcoin Wizard'; if (sp === 'kek') return 'Lord Kek'; if (sp === 'bojackson') return 'Bo Jackson'; if (sp === 'rarepigeon') return 'Rarepigeon'; if (sp === 'jacksonpepe') return JP_NAME; if (sp === 'borp') return 'Bo Pigeon'; if (sp === 'gooby') return 'Gooby'; if (sp === 'lukespam') return 'Luke Spam Junior'; if (sp === 'viking') return 'Viking'; if (isHybrid(sp)) return hybridLabel(sp) + ' (hybrid)'; var s = PetCore.SPECIES.filter(function (x) { return x.id === sp; })[0]; return s ? s.label : sp; }
  /** OPEN DECISION (placeholder): two hybrids of the SAME ordered pair breed true HYBRID_TRUE_10K of the time, otherwise a coin flip between the roots. */
  function samePairHybridRule(R, key) { var r = hybridRoots(key); return R() % 10000 < HYBRID_TRUE_10K ? key : r[R() % 2]; }
  /** hybridSpecies(R, A, B): the child's species under the hybrid rules (R = the breed hash stream; draws happen after the purebred draws). */
  /* THREE-WAY MIXES + "hybrids never go pure" (owner 2026-10-16). From ACTIVATE_HYBRID3_BLOCK, any breed with at least one hybrid parent ALWAYS
   * gives a hybrid (never a pure species). U = the union of both parents' root species (A's roots first, then B's new ones). All draws come from
   * the breed stream R after the purebred draws; one 50% draw (R() % 2), then deterministic picks:
   *   |U| = 2 (same pair either order, or a 2-way x one of its roots): 50% the hybrid parent's key (A's if both), else that pair in reverse order.
   *   two 3-ways with the SAME three species: 50% parent A's 3-way key, else a 2-way of two of the three (R-shuffle, first two, in that order).
   *   any other |U| >= 3 (2-way x 2-way of different pairs, 2-way x outside pure, 3-way x pure/2-way/other 3-way): 50% a 3-way of an R-shuffle
   *     of U (first three, in that order), else a 2-way of the first two.
   * Pure x pure is unchanged (68.4773435% hybrid). Before the block the old rules below run unchanged (no 3-way pets can exist yet). */
  var ACTIVATE_HYBRID3_BLOCK = 971789; // tip 971,783 + 6 at push time (2026-10-16)
  function hybrid3On(b) { return b != null && b >= ACTIVATE_HYBRID3_BLOCK; }
  function shuffled(R, arr) { var u = arr.slice(); for (var i = u.length - 1; i > 0; i--) { var j = R() % (i + 1), t = u[i]; u[i] = u[j]; u[j] = t; } return u; }
  function hybrid3Species(R, a, b) {
    var ra = hybridRoots(a), rb = hybridRoots(b), U = ra.slice(); rb.forEach(function (x) { if (U.indexOf(x) < 0) U.push(x); });
    var keep = R() % 2 === 0;
    if (U.length === 2) { var H = isHybrid(a) ? a : b, r = hybridRoots(H); return keep ? H : hybridKey(r[1], r[0]); }
    if (isHybrid3(a) && isHybrid3(b) && U.length === 3) { if (keep) return a; var s2 = shuffled(R, U); return hybridKey(s2[0], s2[1]); }
    var s = shuffled(R, U); return keep ? hybrid3Key(s[0], s[1], s[2]) : hybridKey(s[0], s[1]);
  }
  function hybridSpecies(R, a, b, coin, blk) {
    var ha = isHybrid(a), hb = isHybrid(b);
    if ((ha || hb) && hybrid3On(blk)) return hybrid3Species(R, a, b);
    if (!ha && !hb) { if (a === b) return coin; if (hybridRateOn(blk)) return draw1e9(R) < HYBRID_RATE_1E9 ? hybridKey(a, b) : coin;
      if (a === 'nakamoto' || b === 'nakamoto') return coin; /* LEGACY (971,501-971,673): Nakamoto exclusion + 15% rate */ return R() % 10000 < HYBRID_CHANCE_10K ? hybridKey(a, b) : coin; }
    if (ha && hb && a === b) return samePairHybridRule(R, a);
    var H = ha ? a : b, O = ha ? b : a, roots = hybridRoots(H);
    if (!isHybrid(O) && roots.indexOf(O) >= 0) return R() % 10000 < HYBRID_TRUE_10K ? H : O; // hybrid x one of its roots
    return roots[R() % 2]; // hybrid x anything else (incl. a different hybrid pair: parent A's hybrid roots if A is a hybrid): no 3-species hybrids
  }
  /** hybridPlan(hex, key): deterministic art assembly from the breed hash: body/head shape from one parent, colours + eyes + one signature feature from the other. */
  function hybridPlan(hex, key, blk) { var P0 = hybridPlan0(hex, key); if (breedV2On(blk)) { if (hybridFixOn(blk) || (vikingOn(blk) && P0.roots.indexOf('viking') >= 0)) P0.fix = 1; /* Viking hybrids: the audited art fixes from his gate on (new pets only) */ P0.parts = hybridParts(hex, P0, blk); } return P0; }
  function hybridPlan0(hex, key) { var P = hybridPlan00(hex, key); if (P.shape === 'jacksonpepe') { var t = P.shape; if (P.roots.length === 3 && P.color !== t) { P.shape = P.color; P.color = t; } else if (P.roots.length === 3) { P.shape = P.featSp; P.featSp = t; } else { P.shape = P.color; P.color = t; } } /* OLD HICKORY: never the body (only keys with a jacksonpepe root) */ if (P.shape === 'orangedragon') { var t = P.shape; if (P.roots.length === 3) { if (P.color === t) { P.shape = P.featSp; P.featSp = t; } else { P.shape = P.color; P.color = t; } } else { P.shape = P.color; P.color = t; } } /* ORANGE DRAGON: never the body, always colour/feature donor (only keys with an orangedragon root) */ return P; }
  function hybridPlan00(hex, key) { var r = hybridRoots(key), R = stream('XCPETS:v2:hybrid-art:' + hex);
    if (r.length === 3) { var o = shuffled(R, r); /* 3-way: body shape, colours and signature feature each from a different parent */
      return { key: key, a: r[0], b: r[1], c: r[2], roots: r.slice(), name: hybridName(key), shape: o[0], color: o[1], featSp: o[2], feature: ['head', 'side'][R() % 2], eyes: PetCore.EYES[R() % PetCore.EYES.length].id }; }
    var s = R() % 2, shape = r[s], color = r[1 - s]; // 2-way: unchanged
    return { key: key, a: r[0], b: r[1], roots: r.slice(), name: hybridName(key), shape: shape, color: color, feature: ['head', 'side'][R() % 2], eyes: PetCore.EYES[R() % PetCore.EYES.length].id }; }
  /* BODY-PART TRADING v2 (breeding v2, from ACTIVATE_BREEDING_V2_BLOCK; owner redo Oct 21 2026 10:05 PM CT: REPLACE, not overlay).
   * One general rule for every species, no per-pet overrides: every hybrid root that is NOT the body (shape) parent gives the child one of
   * its signature parts (a second one 50% of the time when it has two), picked from the own stream 'XCPETS:v2:hybrid-parts:' + hash.
   * The part REPLACES the matching region of the child's body: the child's own region is erased first, then the donor's part (cut from the
   * donor's sprite at the same stage, by semantic pixel keys) is scaled and anchored to the child's anatomy (found the same way), and the
   * outline is redrawn round the new silhouette. Region kinds:
   *   eyes  = eye/pupil/white/brow/frame/lens keys (+ the ink inside that box, + eye domes sticking up over it): eyes, glasses, brows
   *   mouth = the mouth key grown through the non-skin keys round it: beak, lips          (erased region refilled with the child's skin)
   *   top   = the forked top of the head (ears, horns, nemes, hat)                         (erased to background)
   *   hair  = species keys touching the top of the head (hair)                             (child's hair refilled with skin)
   *   ears  = side bumps in the head band (side ears)  arms = side bumps in the body band (claws, arms)  tail = left bump, low band */
  var HYBRID_PARTS = {
    chad: [{id:'beard',label:'blond beard',kind:'face'}],
    pepe: [{ id: 'eyes', label: 'bulging eyes', kind: 'eyes' }],
    peepo: [{ id: 'eyes', label: 'bulging eyes', kind: 'eyes' }],
    wojak: [{ id: 'eyes', label: 'sad eyes', kind: 'eyes', draw: { mode: 'pair', anchor: 'center', big: ['...nn', '.nnnn', 'nnwww', 'wwwpp', '.wwpp', 'dddd.'], small: ['..nn', 'nnww', 'wwpp', 'ddd.'] } }],
    chud: [{ id: 'glasses', label: 'eyeglasses', kind: 'eyes' }], /* black bangs removed Oct 22 (owner): fit no body; the beard was gear (chud-beard); from ACTIVATE_CHUD_BEARD_PART_BLOCK partsFor adds CHUD_BEARD_PART */
    bobo: [{ id: 'ears', label: 'ears', kind: 'top', pair: true, onTop: true, draw: { mode: 'pair', anchor: 'bottom', big: ['.BBBB.', 'BBddBB', 'BddddB', 'BddddB'], small: ['.BB.', 'BddB', 'BddB'] } }],
    mumu: [{ id: 'horns', label: 'horns', kind: 'top', pair: true, onTop: true }],
    snibby: [{ id: 'claws', label: 'claws', kind: 'arms' }],
    dodo: [{ id: 'beak', label: 'beak', kind: 'mouth', side: { huge: ['hhhhh..', 'AAAAAAd', 'AAAAAd.', 'nnnnnd.', 'AAAAd..', '.ddd...'], big: ['hhhh..', 'AAAAAd', 'nnnnd.', 'AAAd..'], small: ['hhh.', 'AAAd', 'AAd.'] }, front: { big: ['AAAAAAA', 'hAAAAAh', '.AAAAA.', '..ddd..', '...d...'], small: ['AAAAA', '.AAA.', '..d..'] } }, { id: 'tail', label: 'tail', kind: 'tail', draw: { mode: 'one', anchor: 'tail', big: ['B...B..', 'Bd..Bd.', '.Bd..Bd', '..BdBBd', '...BBdd', '....Bdd'], small: ['B.B.', 'BdBd', '.BBd', '..Bd'] } }],
    kevin: [{ id: 'hair', label: 'tired eyes', kind: 'eyes' }], /* owner Oct 25 12:23 AM: the drawn grey hair 'doesn't work anywhere'. The part keeps its id (identity/replay SAME) but now trades Kevin's real sprite eyes */
    sarutobi: [{ id: 'tail', label: 'tail', kind: 'tail' }], /* ears removed Oct 22 (owner); the tail stays */
    doge: [{ id: 'ears', label: 'ears', kind: 'top', pair: true, onTop: true }],
    lenny: [{ id: 'eyes', label: 'smug eyes', kind: 'eyes' }],
    nakamoto: [{ id: 'glasses', label: 'wire glasses', kind: 'eyes' }],
    kek: [{ id: 'nemes', label: 'nemes headdress', kind: 'top', keep: true }],
    wizard: [{ id: 'hat', label: 'hat', kind: 'top', hat: true }],
    funtrump: [{ id: 'hair', label: 'windblown hair', kind: 'top', keep: true }]
  };
  /* PART ELIGIBILITY (owner rules Oct 22): [one-eye rule for Dodo was added then REMOVED the same night; ONE_EYED is empty]; KEVIN's hair never goes on Pepe or Peepo (it covers their eye domes).
   * Fallback: the donor's list is filtered BEFORE the parts-stream draw, so the stream picks among the donor's remaining parts; if none remain, that
   * donor gives no body part (colour/shape mix only). Same rule for the LEGENDARY MIX third donor. */
  var EYE_DOME_BODIES = { pepe: 1, peepo: 1, groyper: 1 } /* groyper (PREVIEW): his eye bulges, like Pepe's domes */, ONE_EYED = {} /* one-eye rule REMOVED Oct 22 1:30 AM CT (owner): Dodo takes every eye part again, drawn as before */, PART_EXCLUDE = { 'kevin:hair': { pepe: 1, peepo: 1 } };
  /* HYBRID ART FIXES (gated, plan.fix): Homer donates his two hairs / big eyes; Mumu horns + Doge ears float on Peepo's dome; Kevin's eyes vanish on Sarutobi; the beard pastes a band on Peepo / sits on Homer's shirt */
  var HYBRID_PARTS_FIX = { djpepe: [{id:'cap',label:'flat brim',kind:'top',keep:true},{id:'shades',label:'deal-with-it shades',kind:'eyes'}], homer: [{ id: 'hair', label: 'two hairs', kind: 'top', keep: true }, { id: 'eyes', label: 'big eyes', kind: 'eyes' }], rabbit: [{ id: 'ears', label: 'long ears', kind: 'top', keep: true }, { id: 'eyes', label: 'ruby eyes', kind: 'eyes' }], groyper: [{ id: 'lips', label: 'smug lips', kind: 'mouth' }, { id: 'eyes', label: 'smug eyes', kind: 'eyes' }], aspie: [{ id: 'hair', label: 'messy hair', kind: 'top', keep: true }, { id: 'eyes', label: 'sleepy eyes', kind: 'eyes' }] }; /* rabbit = THE WHITE RABBIT (PREVIEW); groyper = GROYPER (PREVIEW) */
  var PART_EXCLUDE_FIX = { 'mumu:horns': { peepo: 1 }, 'doge:ears': { peepo: 1 }, 'kevin:hair': { sarutobi: 1 } }, BEARD_PART_EXCLUDE_FIX = { peepo: 1, homer: 1 };
  function partOk(body, sp, d, fix) { if (fix) { if ((sp === 'chud' || sp === 'chad') && d.id === 'beard' && BEARD_PART_EXCLUDE_FIX[body]) return false; var ex2 = PART_EXCLUDE_FIX[sp + ':' + d.id]; if (ex2 && ex2[body]) return false; } if (ONE_EYED[body] && d.kind === 'eyes') return false; if ((sp === 'chud' || sp === 'chad') && d.id === 'beard' && (BEARD_EXCLUDE[body] || BEARD_PART_EXCLUDE[body])) return false; var ex = PART_EXCLUDE[sp + ':' + d.id]; return !(ex && ex[body]); }
  var CHUD_BEARD_PART = { id: 'beard', label: 'beard', kind: 'face' };
  var BEARD_PART_EXCLUDE = { dodo: 1, snibby: 1, sarutobi: 1, kek: 1, wizard: 1, funtrump: 1, viking: 1 }; /* owner Oct 22 ~9:37 AM CT: the beard renders weakly there (Dodo all stages, Snibby 3-4, Sarutobi 4; Lord Kek and Bitcoin Wizard bodies use their own sprite renderers, so the beard would not draw at all) -> these bodies never get the beard PART (whole body, so no half beards). Gear rules unchanged. */
  /* VIKING parts (viking-1of1, inert until ACTIVATE_VIKING_BLOCK): his signature pieces carried to every Viking hybrid. 'horns' = the whole steel horned helmet
   * (worn like Lord Kek's nemes: it sits ON the child's head, its eye line on the child's eye line); 'beard' = the braided ginger beard drawn over the child's
   * mouth (front) or out from the face edge (profile pets), in his own beard colours. Never the beard on the Bitcoin Wizard (he has his own). */
  HYBRID_PARTS.viking = [{ id: 'horns', label: 'horned helmet', kind: 'top', keep: true }, { id: 'beard', label: 'braided beard', kind: 'mouth', colKey: 'accent',
    front: { small: ['hAAAAh', 'AAddAA', 'AAAAAA', '.AAAA.', '.d..d.'], big: ['hAAAAAAh', 'AAAddAAA', 'AAAAAAAA', '.AAAAAA.', '.AAAAAA.', '..hA.Ah.', '..d...d.'] },
    side: { small: ['AAh', 'AAA', 'AAd', 'Ad.'], big: ['AAAh', 'AAAA', 'AAAd', 'AAA.', 'Ad..', 'd...'], huge: ['AAAAh', 'AAAAA', 'AAAAd', 'AAAA.', 'AAAd.', 'Ad...', 'd....'] } }];
  PART_EXCLUDE['viking:beard'] = { wizard: 1 };
  /* OLD HICKORY part (inert until ACTIVATE_JP_BLOCK): his swept white hair, two white tufts swept back on the child's head. */
  HYBRID_PARTS.jacksonpepe = [{ id: 'hair', label: 'swept white hair', kind: 'top', pair: true, onTop: true, draw: { mode: 'pair', anchor: 'bottom', big: ['.nnnn.', 'nwwwwn', 'nwwwwn', 'nwwwn.', 'nwwn..'], small: ['.nnn', 'nwwn', 'nwn.'] } }];
  /* ORANGE DRAGON parts (inert until ACTIVATE_DRAGON_BLOCK): cream horn nubs on the child's head and a shaded bat wing on its back, drawn from small pictures. */
  HYBRID_PARTS.orangedragon = [{ id: 'horns', label: 'horns', kind: 'top', pair: true, onTop: true, draw: { mode: 'pair', anchor: 'bottom', big: ['..n.', '.nwn', '.nwn', 'nwwn', 'nBBn'], small: ['.n.', 'nwn', 'nBn'] } },
    { id: 'wings', label: 'bat wings', kind: 'tail', draw: { mode: 'one', anchor: 'tail', big: ['.....n.', '....nBn', '...nBdn', '..nBddn', '.nBdBdn', 'nBdBddn', 'nBBBBBn', '.nnnnn.'], small: ['...n.', '..nBn', '.nBdn', 'nBBBn', '.nnn.'] } }];
  function partsFor(body, sp, blk, fx0) { var fx = !!fx0 || (blk !== undefined && (hybridFixOn(blk) || (vikingOn(blk) && (body === 'viking' || sp === 'viking')))), /* VIKING line: always the audited fixes (new pets only) */ L = (HYBRID_PARTS[sp] || (fx && HYBRID_PARTS_FIX[sp]) || []).slice(); if (sp === 'chud' && beardPartOn(blk === undefined ? ELIG_B : blk)) L.push(CHUD_BEARD_PART);
    return L.filter(function (d) { return partOk(body, sp, d, fx); }); }
  function isEyePart(q) { return (partDef(q.sp, q.part) || {}).kind === 'eyes'; }
  function hybridParts(hex, plan, blk) { var R = stream('XCPETS:v2:hybrid-parts:' + hex), out = [];
    plan.roots.filter(function (sp) { return sp !== plan.shape; }).forEach(function (sp) { var L = partsFor(plan.shape, sp, blk, plan.fix); if (plan.fix && out.some(isEyePart)) L = L.filter(function (d) { return d.kind !== 'eyes'; }); /* fix: one eye-kind part per pet (a second one painted over the first) */ if (!L.length) return; if (sp === 'jacksonpepe') { L.forEach(function (d) { out.push({ sp: sp, part: d.id }); }); return; } /* OLD HICKORY: always his hair, no stream draw */ if (sp === 'orangedragon') { L.forEach(function (d) { out.push({ sp: sp, part: d.id }); }); return; } /* ORANGE DRAGON: always both horns + wings (visible on every baby), no stream draw */
      var i = R() % L.length; out.push({ sp: sp, part: L[i].id }); if (L.length > 1 && R() % 2 === 0) out.push({ sp: sp, part: L[1 - i].id }); });
    return out; }
  /* WHITE RABBIT EARS (owner Nov 4 2026, display only, never in the plan/replay): a hybrid with a White Rabbit root whose other root(s) have no ears of their own
   * gets his long bunny ears (the HYBRID_PARTS_FIX rabbit 'ears' top part); a partner with ears (WR_EARED) keeps its own; a rabbit-shaped body already has them. */
  var WR_EARED = { bobo: 1, doge: 1, mumu: 1, sarutobi: 1 };
  function wrEarsFor(h) { if (!h) return h; var roots = (h.roots && h.roots.length ? h.roots : [h.shape, h.color, h.featSp]).filter(Boolean);
    if (roots.indexOf('rabbit') < 0 || h.shape === 'rabbit' || !wrSprite()) return h; if (roots.some(function (r) { return WR_EARED[r]; })) return h;
    var parts = (h.parts || []).filter(function (q) { var d = partDef(q.sp, q.part) || {}; return !(q.sp === 'rabbit' && q.part === 'ears') && !(d.kind === 'top' && !d.hat); });
    return Object.assign({}, h, { parts: parts.concat([{ sp: 'rabbit', part: 'ears' }]), wrEars: true }); }
  function partDef(sp, id) { if (sp === 'chud' && id === 'beard') return CHUD_BEARD_PART; return (HYBRID_PARTS[sp] || HYBRID_PARTS_FIX[sp] || []).filter(function (d) { return d.id === id; })[0] || null; }
  function partLabel(q) { var d = partDef(q.sp, q.part); return speciesLabel(q.sp) + '\u2019s ' + (d ? d.label : q.part); }
  var GROUND_ROW = 29;
  function silOf(k) { var s = []; for (var j = 0; j < 1024; j++) s[j] = (j >> 5) < GROUND_ROW && !(k.data[j * 4] === 255 && k.data[j * 4 + 1] === 0 && k.data[j * 4 + 2] === 255); return s; }
  function bbOf(s) { var b = { t: 32, b: -1, l: 32, r: -1 }; for (var j = 0; j < 1024; j++) if (s[j]) { var x = j & 31, y = j >> 5; b.t = Math.min(b.t, y); b.b = Math.max(b.b, y); b.l = Math.min(b.l, x); b.r = Math.max(b.r, x); } b.h = b.b - b.t + 1; b.w = b.r - b.l + 1; return b; }
  function bbList(L) { var s = []; L.forEach(function (j) { s[j] = true; }); return bbOf(s); }
  function runsOf(s, y) { var R2 = [], a = -1; for (var x = 0; x <= 32; x++) { var on = x < 32 && s[y * 32 + x]; if (on && a < 0) a = x; if (!on && a >= 0) { R2.push([a, x - 1]); a = -1; } } return R2; }
  function medianOf(a) { var b = a.slice().sort(function (p, q) { return p - q; }); return b.length ? b[b.length >> 1] : 0; }
  function edgeAt(s, y, side) { var r = -1; for (var x = 0; x < 32; x++) if (s[y * 32 + x]) { if (side < 0) return x; r = x; } return r; }
  var EYE_KEYS = { eye: 1, pupil: 1, white: 1, brow: 1, frame: 1, lens: 1 }, SKIN_KEYS = { body: 1, belly: 1 };
  /** anatomy(keys): regions of a keyed sprite (keys = PetCore.render(..., { withKeys: true }).keys). Returns pixel lists per region kind. */
  function anatomy(keys) { var s = [], j; for (j = 0; j < 1024; j++) s[j] = !!keys[j] && (j >> 5) < GROUND_ROW; var bb = bbOf(s), A = { s: s, bb: bb, keys: keys }; if (bb.b < 0) return A;
    var mTop = 99; for (j = 0; j < 1024; j++) if (s[j] && keys[j] === 'mouth') { mTop = j >> 5; break; }
    var eyeL = []; for (j = 0; j < 1024; j++) if (s[j] && EYE_KEYS[keys[j]] && (j >> 5) < mTop - 1) eyeL.push(j); /* mouth whites/teeth are not eyes */
    var eb = eyeL.length ? bbList(eyeL) : null; A.eyeBox = eb;
    /* forked top: rows from the top while split in 2+ runs */
    var top = [], yTopMax = bb.t + Math.ceil(bb.h * 0.4); if (eb) yTopMax = Math.min(yTopMax, eb.b + 1); for (var y = bb.t; y < yTopMax; y++) { var rr = runsOf(s, y); if (rr.length < 2) break; rr.forEach(function (q) { for (var x = q[0]; x <= q[1]; x++) top.push(y * 32 + x); }); }
    /* drop forked-top pieces that carry eyes (eye stalks, eye domes): those belong to the eyes */
    (function () { var on = {}, seen = {}, keep = []; top.forEach(function (q) { on[q] = 1; });
      top.forEach(function (q0) { if (seen[q0]) return; var comp = [], st = [q0], eyeish = false; seen[q0] = 1;
        while (st.length) { var c = st.pop(); comp.push(c); if (EYE_KEYS[keys[c]] || (eb && (c >> 5) >= eb.t - 1 && (c & 31) >= eb.l && (c & 31) <= eb.r)) eyeish = true;
          [c - 1, c + 1, c - 32, c + 32, c + 64].forEach(function (n) { if (n >= 0 && n < 1024 && on[n] && !seen[n] && Math.abs((n & 31) - (c & 31)) <= 1) { seen[n] = 1; st.push(n); } }); }
        /* a piece is eye-ish if it touches the eye box from above (stalk) */
        if (eb && comp.some(function (c) { var b2 = c + 32; return b2 < 1024 && EYE_KEYS[keys[b2]]; })) eyeish = true;
        if (!eyeish) keep = keep.concat(comp); }); A.eyeTop = top.filter(function (q) { return keep.indexOf(q) < 0; }); top = keep; })();
    A.top = top; var topOn = {}; top.forEach(function (q) { topOn[q] = 1; });
    if (eb) { var E = []; for (j = 0; j < 1024; j++) { var xj = j & 31, yj = j >> 5; if (!s[j] || xj < eb.l - 1 || xj > eb.r + 1 || yj < eb.t - 2 || yj > eb.b + 1) continue; if (EYE_KEYS[keys[j]] || ((keys[j] === 'ink' || keys[j] === 'tear') && yj <= eb.b + 1)) E.push(j); }
      var domes = (A.eyeTop || []).filter(function (q) { var xq = q & 31; return xq >= eb.l && xq <= eb.r && eb.t - (q >> 5) <= 3; }); A.eyes = E.concat(domes); A.eyeDomes = domes; } else A.eyes = [];
    var mk = []; for (j = 0; j < 1024; j++) if (s[j] && keys[j] === 'mouth') mk.push(j); A.mouthKey = mk;
    if (mk.length) { var mb = bbList(mk), on = {}, q2 = mk.slice(); mk.forEach(function (q) { on[q] = 1; });
      while (q2.length) { var c = q2.pop(); [c - 1, c + 1, c - 32, c + 32].forEach(function (n) { if (n < 0 || n >= 1024 || on[n] || !s[n] || Math.abs((n & 31) - (c & 31)) > 1) return; var k = keys[n], xn = n & 31, yn = n >> 5;
          if (k === 'body' || EYE_KEYS[k] || topOn[n] || yn < mb.t - 2 || yn > mb.b + 1 || (yn > mb.b && k !== 'ink') || xn < mb.l - 8 || xn > mb.r + 8) return; on[n] = 1; q2.push(n); }); }
      A.mouth = Object.keys(on).map(Number); A.mouthBox = mb; } else A.mouth = [];
    /* hair keys: species keys (not skin/eye/mouth/accent/ink) touching the top two rows */
    var hk = {}; for (j = 0; j < 1024; j++) { var k2 = keys[j]; if (s[j] && (j >> 5) <= bb.t + 1 && /^sp\d$/.test(k2)) hk[k2] = 1; }
    A.hair = []; for (j = 0; j < 1024; j++) if (s[j] && hk[keys[j]] && (!eb || (j >> 5) < eb.b + 1 || (j & 31) < eb.l || (j & 31) > eb.r)) A.hair.push(j);
    /* side bumps: pixels outside the body core (75th/25th percentile row edges) */
    var Ls = [], Rs = []; for (var y2 = bb.t; y2 <= bb.b; y2++) { var r2 = runsOf(s, y2); if (r2.length) { Ls.push(r2[0][0]); Rs.push(r2[r2.length - 1][1]); } }
    var qt = function (a, f) { var b = a.slice().sort(function (p, q) { return p - q; }); return b[Math.min(b.length - 1, Math.floor(b.length * f))]; }, cl = qt(Ls, 0.75), cr = qt(Rs, 0.25);
    A.core = [cl, cr];
    var band = function (f0, f1, left, right) { var y0 = bb.t + Math.floor(f0 * bb.h), y1 = bb.t + Math.ceil(f1 * bb.h) - 1, out = [];
      for (var j3 = 0; j3 < 1024; j3++) { var x3 = j3 & 31, y3 = j3 >> 5; if (!s[j3] || topOn[j3] || y3 < y0 || y3 > y1) continue; if (left && x3 < cl - 1) out.push(j3); else if (right && x3 > cr + 1) out.push(j3); } return out; };
    var headB = eb ? Math.min(0.6, (eb.b + 3 - bb.t) / bb.h) : 0.5;
    var grow = function (L) { var on = {}; L.forEach(function (q) { on[q] = 1; }); var st = L.slice();
      while (st.length) { var c = st.pop(); [c - 1, c + 1, c - 32, c + 32].forEach(function (n) { if (n < 0 || n >= 1024 || on[n] || !s[n] || topOn[n] || Math.abs((n & 31) - (c & 31)) > 1 || keys[n] !== keys[c]) return; var xn = n & 31; if (xn >= cl && xn <= cr) return; on[n] = 1; st.push(n); }); }
      return Object.keys(on).map(Number); };
    A.ears = band(0.05, headB, true, true); A.arms = grow(band(headB, 0.95, true, true)); A.ears = A.ears.filter(function (q) { return A.arms.indexOf(q) < 0; }); A.tail = band(0.45, 1, true, false).filter(function (q) { return A.arms.indexOf(q) < 0 || (q & 31) < cl - 2; });
    return A; }
  /** eyeMaskOf(sp, art, o): every pixel that is part of the body's EYES = pixels that change when only the eye style changes (classic / beady /
   * tinted / star / laser) on the bare body. Catches eyes the colour keys miss (Pepe's Elder lids, Peepo's domes). Kek / Wizard: eye keys only. */
  var EYE_MASK_CACHE = {};
  function eyeMaskOf(sp, art, o) { var ck0 = sp + '|' + (o.stage == null ? 3 : o.stage) + '|' + (o.frame || 0); if (EYE_MASK_CACHE[ck0]) return EYE_MASK_CACHE[ck0]; var m = EYE_MASK_CACHE[ck0] = {}; if (sp === 'kek' || sp === 'wizard' || sp === 'funtrump' || sp === 'homer' || sp === 'rabbit' || sp === 'groyper' || sp === 'aspie' || sp === 'viking' || sp === 'jacksonpepe' || sp === 'orangedragon' || !PetCore.EYES) return m;
    var L = PetCore.EYES.map(function (e) { var a = Object.assign({}, art, { species: sp, hybrid: null, eyes: e.id, background: 'solid', bgColor: '#ff00ff', pattern: 'none', cheeks: false, band: 'none', armor: 'none', cape: 'none', weapon: 'none', crown: 'none' }); return PetCore.render(a, Object.assign({}, o, { gearCap: 0, gearOverride: null })).data; });
    for (var j = 0; j < 1024; j++) for (var i = 1; i < L.length; i++) if (L[i][j * 4] !== L[0][j * 4] || L[i][j * 4 + 1] !== L[0][j * 4 + 1] || L[i][j * 4 + 2] !== L[0][j * 4 + 2]) { m[j] = 1; break; }
    return m; }
  function keyedRender(sp, art, o) { var a = Object.assign({}, art, { species: sp, hybrid: null, eyes: PetCore.EYES[0].id, background: 'solid', bgColor: '#ff00ff', pattern: 'none', cheeks: false, band: 'none', armor: 'none', cape: 'none', weapon: 'none', crown: 'none' });
    if (sp === 'kek') { var r = renderRoot(a, o); var ks = []; for (var j = 0; j < 1024; j++) ks[j] = r.data[j * 4] === 255 && r.data[j * 4 + 1] === 0 && r.data[j * 4 + 2] === 255 ? undefined : 'body'; r.keys = ks;
      /* the nemes headdress (cap, uraeus and brow band): found by re-rendering with marker colours for the nemes inks, above the brow band, inside the head width */
      var mk = renderRoot(a, o, { B: '#fe0101', b: '#fe0202', y: '#fe0303', o: '#fe0404' }), isN = function (q) { return mk.data[q * 4] === 254 && mk.data[q * 4 + 1] === mk.data[q * 4 + 2] && mk.data[q * 4 + 1] >= 1 && mk.data[q * 4 + 1] <= 4 && Math.abs((q & 31) - 15.5) < 9.5; };
      var nem = [], started = false; for (var y = 0; y < GROUND_ROW; y++) { var row = []; for (var x = 0; x < 32; x++) if (isN(y * 32 + x)) row.push(y * 32 + x); if (row.length >= 8) started = true; else if (started) break; nem = nem.concat(row); }
      r.parts = { top: started ? nem : [], topSkin: true, headBox: started ? bbList(nem.filter(function (q) { return Math.abs((q & 31) - 15.5) < 9; })) : null }; return r; }
    if (sp === 'jacksonpepe' && csSprite()) { var st0 = o.stage == null ? 3 : o.stage, jr = csSprite().render('jacksonpepe', st0, o.frame || 0, '#ff00ff', {}), jg = csSprite().draw('jacksonpepe', st0, o.frame || 0, {}), jk = [], jTop = []; /* OLD HICKORY donor: hair from his sprite grid */
      for (var jj = 0; jj < 1024; jj++) { var kj = jg[jj >> 5] && jg[jj >> 5][jj & 31]; jk[jj] = kj ? (kj === 'e' ? 'eye' : 'body') : undefined; if ((kj === 'w' || kj === 's' || kj === 'S') && (jj >> 5) < 14) jTop.push(jj); }
      return { width: 32, height: 32, data: new Uint8ClampedArray(jr.data), keys: jk, parts: { top: jTop } }; }
    if (sp === 'orangedragon' && drSprite()) { var drr = renderRoot(a, o), dg = drSprite().draw(o.stage == null ? 3 : o.stage, o.frame || 0, {}), dk = [], dTop = [], dWing = []; /* ORANGE DRAGON donor: horns + wing from his sprite grid */
      for (var jd = 0; jd < 1024; jd++) { var kd = dg[jd >> 5][jd & 31]; dk[jd] = kd ? (kd === 'E' || kd === 'P' || kd === 'V' ? 'eye' : 'body') : undefined; if (kd === 'C' || kd === 'c') { if ((jd >> 5) < 12) dTop.push(jd); } if (kd === 'B' || kd === 'w' || kd === 'R' || kd === 'W' || kd === 'K') dWing.push(jd); }
      drr.keys = dk; drr.parts = { top: dTop, tail: dWing }; return drr; }
    if (sp === 'viking' && vikSprite()) { /* VIKING: keys from his own sprite grid. top = the steel horned helmet above the eyes (dome -> skin, horns -> background when a
      * child swaps it), the nose guard goes with it; mouth = the 'm' pixels only (a donor mouth is drawn over his beard, the beard stays); beard = 'accent' */
      var vr = renderRoot(a, o), vg = vikSprite().draw(o.stage == null ? 3 : o.stage, o.frame || 0, {}), vk = [], vey = 99, vtop = [], vnose = [], vm = [], vbd = [], jv, ch, yv;
      for (jv = 0; jv < 1024 && vey === 99; jv++) if (vg[jv >> 5][jv & 31] === 'E') vey = jv >> 5;
      for (jv = 0; jv < 1024; jv++) { ch = vg[jv >> 5][jv & 31]; yv = jv >> 5; var bgv = vr.data[jv * 4] === 255 && vr.data[jv * 4 + 1] === 0 && vr.data[jv * 4 + 2] === 255;
        vk[jv] = bgv ? undefined : ch === 'E' ? 'eye' : ch === 'P' ? 'pupil' : ch === 'm' ? 'mouth' : (ch === 'S' || ch === 's' || ch === 'k') ? 'body' : ch === 'n' ? 'ink' : (/[Bbcr]/.test(ch) && yv > vey) ? 'accent' : 'gear';
        if (bgv) continue; if (yv < vey && /[MIQUHh]/.test(ch)) vtop.push(jv); if (yv === vey && ch === 'I') vnose.push(jv); if (ch === 'm') vm.push(jv); if (vk[jv] === 'accent' || ch === 'm') vbd.push(jv); }
      var rimL = vtop.filter(function (q) { return (q >> 5) === vey - 1; }).map(function (q) { return q & 31; }), rl = Math.min.apply(null, rimL.concat([99])), rr2 = Math.max.apply(null, rimL.concat([-1]));
      var dome = vtop.filter(function (q) { var x = q & 31; return x >= rl && x <= rr2; }), horns = vtop.filter(function (q) { var x = q & 31; return x < rl || x > rr2; });
      vr.keys = vk; vr.parts = { top: vtop, topSkin: true, topBg: horns, topExtra: vnose, headBox: dome.length ? bbList(dome) : null, mouth: vm, mouthBox: vm.length ? bbList(vm) : null, beard: vbd }; return vr; }
    if (sp === 'homer' && HFX(art) && hpSprite() && hpSprite().draw) { /* fix: Homer's own keys (was falling through to Pepe's): eyes = E/P, his two hairs = the strands above the head */
      var hr = renderRoot(a, o), hg = hpSprite().draw(o.stage == null ? 3 : o.stage, o.frame || 0, {}), hk = [], htop = [], yH = 99;
      for (var yh = 0; yh < 32 && yH === 99; yh++) for (var xh = 0; xh < 32; xh++) { var c1 = hg[yh] && hg[yh][xh]; if (c1 === 'G' || c1 === 'g' || c1 === 'h') { yH = yh; break; } }
      for (var jh = 0; jh < 1024; jh++) { var kh = hg[jh >> 5] && hg[jh >> 5][jh & 31], bgh = hr.data[jh * 4] === 255 && hr.data[jh * 4 + 1] === 0 && hr.data[jh * 4 + 2] === 255;
        hk[jh] = bgh ? undefined : kh === 'E' ? 'eye' : kh === 'P' ? 'pupil' : (kh === 'L' || kh === 'l') ? 'mouth' : (kh === 'w' || kh === 'W' || kh === 'C') ? 'belly' : 'body'; if (!bgh && yH >= 2 && (jh >> 5) < yH) htop.push(jh); } /* s5: the head fills the frame top, no strands show, so no top */
      hr.keys = hk; hr.parts = { top: htop, topSkin: true }; return hr; }
    if (sp === 'aspie' && asSprite() && asSprite().draw) { /* ASPIE: own keys from AspieSprite: eyes = E, pupil = P, mouth = m, belly = her tee B/b; top = her hair above the eyelids */
      var ar = renderRoot(a, o), ast = o.stage == null ? 3 : o.stage, ag = asSprite().draw(ast, o.frame || 0, {}), ak = [], atop = [], yA = 99;
      for (var ja0 = 0; ja0 < 1024 && yA === 99; ja0++) if (ag[ja0 >> 5][ja0 & 31] === 'E' || ag[ja0 >> 5][ja0 & 31] === 'P') yA = (ja0 >> 5) - 1;
      for (var ja = 0; ja < 1024; ja++) { var ka = ag[ja >> 5] && ag[ja >> 5][ja & 31], bga = ar.data[ja * 4] === 255 && ar.data[ja * 4 + 1] === 0 && ar.data[ja * 4 + 2] === 255;
        ak[ja] = bga ? undefined : ka === 'E' ? 'eye' : ka === 'P' ? 'pupil' : ka === 'm' ? 'mouth' : (ka === 'B' || ka === 'b') ? 'belly' : 'body'; if (!bga && ast > 0 && ka && ka !== 'A' && (ja >> 5) < yA && (ka === 'H' || ka === 'h' || ka === 'O' || ka === 'n')) atop.push(ja); }
      ar.keys = ak; ar.parts = { top: atop, topSkin: true }; return ar; }
    if (sp === 'rabbit' && wrSprite() && wrSprite().draw) { /* THE WHITE RABBIT (PREVIEW): own keys from RabbitSprite: eyes = R/E, pupil = P, mouth = nose/mouth, belly = cream; top = his ears (every pixel above the head) */
      var rr = renderRoot(a, o), rst = o.stage == null ? 3 : o.stage, rg = wrSprite().draw(rst, o.frame || 0, {}), rk = [], rtop = [], yR = 99, an = wrSprite().anchors(rst, o.frame === 1 ? 1 : 0);
      if (rst > 0) yR = an.fy0 + 1;
      for (var jr = 0; jr < 1024; jr++) { var kr = rg[jr >> 5] && rg[jr >> 5][jr & 31], bgr = rr.data[jr * 4] === 255 && rr.data[jr * 4 + 1] === 0 && rr.data[jr * 4 + 2] === 255;
        rk[jr] = bgr ? undefined : (kr === 'R' || kr === 'E') ? 'eye' : kr === 'P' ? 'pupil' : (kr === 'N' || kr === 'm') ? 'mouth' : (kr === 'c' || kr === 'C') ? 'belly' : 'body'; if (!bgr && kr && kr !== 'A' && (jr >> 5) < yR) rtop.push(jr); }
      rr.keys = rk; rr.parts = { top: rtop, topSkin: true }; return rr; }
    if (sp === 'groyper' && gpSprite() && gpSprite().draw) { /* GROYPER (PREVIEW): own keys from GroyperSprite: eyes = E, pupil = P, mouth = the orange lips L/l, belly = c/C; no top part */
      var gr = renderRoot(a, o), gst = o.stage == null ? 3 : o.stage, gg = gpSprite().draw(gst, o.frame || 0, {}), gk = [];
      for (var jg = 0; jg < 1024; jg++) { var kg = gg[jg >> 5] && gg[jg >> 5][jg & 31], bgg = gr.data[jg * 4] === 255 && gr.data[jg * 4 + 1] === 0 && gr.data[jg * 4 + 2] === 255;
        gk[jg] = bgg ? undefined : kg === 'E' ? 'eye' : kg === 'P' ? 'pupil' : (kg === 'L' || kg === 'l') ? 'mouth' : (kg === 'c' || kg === 'C') ? 'belly' : 'body'; }
      gr.keys = gk; gr.parts = { top: [] }; return gr; } /* no topSkin: an empty skin top made the 'top' branch erase the whole body (capT 99); his eye bulges are domes like Pepe's (EYE_DOME_BODIES) */
    if (sp === 'djpepe' && djSprite() && djSprite().draw) { /* DJ PEPE #7: eyes from shades (K), skin G/g/h, lips L, beard B */
      var djr = renderRoot(a, o), djst = o.stage == null ? 3 : o.stage, djg = djSprite().draw(djst, o.frame || 0, {}), djk = [], djtop = [], yD = 99;
      for (var jd = 0; jd < 1024; jd++) { var yd = jd >> 5, xd = jd & 31, kd = djg[yd] && djg[yd][xd]; djk[jd] = (!kd || kd === 'n') ? undefined : (kd === 'K' || kd === 'k' ? 'eyes' : kd === 'P' ? 'pupil' : kd === 'L' || kd === 'l' ? 'mouth' : kd === 'B' || kd === 'b' ? 'mouth' : kd === 'W' || kd === 'w' ? 'top' : kd === 'G' || kd === 'g' || kd === 'h' ? 'body' : 'body'); if ((kd === 'W' || kd === 'w') && yd < yD) yD = yd; if (kd === 'W' || kd === 'w') djtop.push(jd); }
      djr.keys = djk; djr.top = djtop; djr.eyes = []; for (var je = 0; je < 1024; je++) if (djk[je] === 'eyes' || djk[je] === 'pupil') djr.eyes.push(je); return djr; }

    if (sp === 'funtrump' && ftSprite()) { /* FUNTRUMP: his hair = the hair-key pixels (2-5) found with marker colours, above the face */
      var fr = renderRoot(a, o), fk = []; for (var q2 = 0; q2 < 1024; q2++) fk[q2] = fr.data[q2 * 4] === 255 && fr.data[q2 * 4 + 1] === 0 && fr.data[q2 * 4 + 2] === 255 ? undefined : 'body'; fr.keys = fk;
      var fm = renderRoot(a, o, { '2': '#fe0101', '3': '#fe0202', '4': '#fe0303', '5': '#fe0404' }), hair = [];
      for (var q3 = 0; q3 < 1024; q3++) if ((q3 >> 5) < 22 && fm.data[q3 * 4] === 254 && fm.data[q3 * 4 + 1] === fm.data[q3 * 4 + 2] && fm.data[q3 * 4 + 1] >= 1 && fm.data[q3 * 4 + 1] <= 4) hair.push(q3);
      fr.parts = { top: hair, topSkin: true, headBox: hair.length ? bbList(hair) : null }; return fr; }
    if (sp === 'wizard' && wizSprite()) { /* the Wizard's hat: the pixels that change when he wears it */ var WS = wizSprite(), w0 = renderWizRoot(a, Object.assign({}, o, { wizGear: {} })), w1 = renderWizRoot(a, Object.assign({}, o, { wizGear: { head: WS.WIZARD_HAT } })), kw = [], hat = [];
      var bgw = function (d, q) { return d[q * 4] === 255 && d[q * 4 + 1] === 0 && d[q * 4 + 2] === 255; };
      for (var q = 0; q < 1024; q++) { kw[q] = bgw(w1.data, q) ? undefined : 'body'; if (!bgw(w1.data, q) && (q >> 5) < GROUND_ROW && (bgw(w0.data, q) || [0, 1, 2].some(function (c) { return w0.data[q * 4 + c] !== w1.data[q * 4 + c]; }))) hat.push(q); }
      w1.keys = kw; w1.parts = { top: hat }; return w1; }
    return PetCore.render(a, Object.assign({}, o, { gearCap: 0, gearOverride: null, withKeys: true })); }
  /** scaled(list, k, anchor): nearest-neighbour scale of a pixel list about its bbox anchor ([ax, ay] in 0..1). Returns [{ j: target, s: source }]. */
  function scaled(list, k, anc) { var b = bbList(list), on = {}; list.forEach(function (q) { on[q] = 1; }); if (Math.abs(k - 1) < 0.08) return list.map(function (q) { return { t: q, s: q }; });
    var W = Math.max(1, Math.round(b.w * k)), H = Math.max(1, Math.round(b.h * k)), ox = b.l + (b.w - W) * anc[0], oy = b.t + (b.h - H) * anc[1], out = [];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var sx = b.l + Math.min(b.w - 1, Math.floor(x / k)), sy = b.t + Math.min(b.h - 1, Math.floor(y / k)), sj = sy * 32 + sx; if (on[sj]) out.push({ t: Math.round(oy + y) * 32 + Math.round(ox + x), s: sj }); }
    return out; }
  var INK = [26, 16, 32];
  function shadeRgb(c, k) { return c.map(function (n) { return Math.max(0, Math.min(255, Math.round(n * k))); }); }
  function topColour(data, list) { var n = {}; list.forEach(function (q) { var c = [data[q * 4], data[q * 4 + 1], data[q * 4 + 2]].join(','); n[c] = (n[c] || 0) + 1; }); var b = Object.keys(n).sort(function (p, q) { return n[q] - n[p]; })[0]; return b ? b.split(',').map(Number) : [128, 128, 128]; }
  /** drawPart(def, kF, DA, D, small): REDRAWS a donor part from a small drawing in the donor's own palette, at the donor's own part position
   * (so the normal placement rules apply), for parts whose sprite pixels do not read on their own. Returns { kF, D }. */
  function drawPart(def, kF, DA, D, small) { var dr = def.draw, data = new Uint8ClampedArray(kF.data), out = [];
    var bodyL = []; for (var j = 0; j < 1024; j++) if (DA.s[j] && kF.keys[j] === 'body') bodyL.push(j); var B = topColour(kF.data, bodyL);
    var pal = { B: B, d: shadeRgb(B, 0.55), n: INK, w: [244, 244, 238], p: [26, 16, 32] };
    var put = function (q, c) { if (q < 0 || q >= 1024) return; data[q * 4] = c[0]; data[q * 4 + 1] = c[1]; data[q * 4 + 2] = c[2]; data[q * 4 + 3] = 255; if (out.indexOf(q) < 0) out.push(q); };
    var stamp = function (rows, x0, y0) { rows.forEach(function (r, yy) { for (var xx = 0; xx < r.length; xx++) { var ch = r[xx]; if (ch === '.') continue; var x = x0 + xx, y = y0 + yy; if (x < 0 || x > 31 || y < 0 || y >= GROUND_ROW) continue; put(y * 32 + x, pal[ch]); } }); };
    var mirror = function (rows) { return rows.map(function (r) { return r.split('').reverse().join(''); }); };
    if (dr.mode === 'fringe') { if (D.length < 2) return { kF: kF, D: D }; var hc = topColour(kF.data, D), hl = shadeRgb(hc, 1.0).map(function (n) { return Math.min(255, n + 70); }), b = bbList(D);
      var eyT = DA.eyeBox ? DA.eyeBox.t : b.b + 1, cols = {}; D.forEach(function (q) { var y = q >> 5, x = q & 31; if (y >= eyT) { cols[y] = cols[y] || [99, -1]; cols[y][0] = Math.min(cols[y][0], x); cols[y][1] = Math.max(cols[y][1], x); } });
      if (dr.sides) { /* long hair: a cap down to the eyes, a lighter fringe, then thin strands down the sides so the head shape shows */
        D.forEach(function (q) { var x = q & 31, y = q >> 5; if (y < eyT - 1) put(q, (x + y) % 4 === 0 ? hl : hc); else if (y === eyT - 1) { if (x % 3 !== 2) put(q, hl); }
          else { var c = cols[y]; if (!c) return; var side = x - c[0] <= 1 || c[1] - x <= 1; if (side && !(y === b.b && x % 2)) put(q, (y + (x - c[0] <= 1 ? 0 : 1)) % 2 ? hl : hc); } });
        return { kF: { data: data, keys: kF.keys }, D: out }; }
      D.forEach(function (q) { var x = q & 31, y = q >> 5; if (y === b.b && x % 2) return; if (y === b.b - 1 && b.h > 3 && x % 4 === 3) return; put(q, (y > b.t && y < b.b && (x + y) % 3 === 0) ? hl : hc); });
      return { kF: { data: data, keys: kF.keys }, D: out }; }
    var rows = small ? dr.small : dr.big, w = rows[0].length, hgt = rows.length, bb = DA.bb, cx = (bb.l + bb.r) / 2;
    if (dr.mode === 'pair') { var sides = [-1, 1].map(function (sd) { var L = D.filter(function (q) { return ((q & 31) < cx ? -1 : 1) === sd; }); return L.length ? bbList(L) : null; });
      sides.forEach(function (sb, i) { var sd = i ? 1 : -1, eb = DA.eyeBox;
        if (!sb) sb = dr.anchor === 'bottom' ? { l: sd < 0 ? bb.l + 1 : bb.r - w, r: sd < 0 ? bb.l + w : bb.r - 1, t: bb.t, b: bb.t } : eb ? { l: sd < 0 ? eb.l : (eb.l + eb.r) / 2 + 1, r: sd < 0 ? (eb.l + eb.r) / 2 - 1 : eb.r, t: eb.t, b: eb.b } : { l: cx + sd * 4 - 2, r: cx + sd * 4 + 2, t: bb.t + 4, b: bb.t + 6 };
        var x0 = Math.round((sb.l + sb.r) / 2 - (w - 1) / 2), y0 = dr.anchor === 'bottom' ? sb.b - hgt + 1 : Math.round((sb.t + sb.b) / 2 - (hgt - 1) / 2);
        stamp(sd < 0 ? rows : mirror(rows), x0, y0); }); }
    else { var tb = D.length ? bbList(D) : { l: bb.l, r: bb.l + 2, t: bb.t + Math.round(bb.h * 0.55), b: bb.t + Math.round(bb.h * 0.75) };
      stamp(rows, tb.r - w + 1, tb.b - hgt + 1); }
    return { kF: { data: data, keys: kF.keys }, D: out }; }
  /** applyParts(img, kS, h, o, art, feat): REPLACES the child's regions with the plan's traded parts (h.parts); returns the pixels painted. */
  /* HYBRID FIT (branch hybrid-fit, owner Oct 25 2026 12:10 AM CT: 'everything in all hybrids needs to fit, Trump's hair is backwards on Nakamoto'). Display only:
   * no plan, part pick, name, stat or replay value changes. Per-species anchor data measured on the real sprites:
   *   HEAD_FACING = which way the head looks (face side): -1 left, 0 front, 1 right. Nakamoto's hood sits behind him on the right (he looks left);
   *     FUNTRUMP's face sits right of his hair (he looks right; the windblown back of his hair hangs on the left). A one-sided head part (FUNTRUMP hair)
   *     is mirrored when donor and body look opposite ways, so the swept back of the hair always sits at the back of the child's head.
   *   spriteEyes(sp) = the eye line of the sprite-drawn bodies (Lord Kek E/P keys, FUNTRUMP anchors(), Bitcoin Wizard k keys): their keyed render has no
   *     eye keys, so glasses/eyes parts used to land on the forehead and head parts did not know where the eyes were. */
  var HEAD_FACING = { djpepe: 1, dodo: 1, doge: -1, nakamoto: -1, funtrump: 1, homer: 1, rabbit: 1, groyper: 1 };
  function headFacing(sp) { return HEAD_FACING[sp] || 0; }
  function spriteEyes(sp, o) { var st = o.stage == null ? 3 : o.stage, fr = o.frame || 0, L = [], g, y, x;
    if (sp === 'funtrump' && ftSprite() && ftSprite().anchors && ftSprite().draw) { var a = ftSprite().anchors(st, fr); if (!a || a.ey < 0) return null; g = ftSprite().draw(st, fr, {});
      for (y = a.ey; y <= (a.ey1 != null ? a.ey1 : a.ey); y++) for (x = a.ex0; x <= a.ex1; x++) { var k0 = g[y] && g[y][x]; if (k0 && k0 !== 'n' && k0 !== 't' && k0 !== 'z') L.push(y * 32 + x); } }
    else if (sp === 'viking' && vikSprite() && vikSprite().draw) { g = vikSprite().draw(st, fr, {}); for (y = 0; y < GROUND_ROW; y++) for (x = 0; x < 32; x++) { var kV = g[y] && g[y][x]; if (kV === 'E' || kV === 'P') L.push(y * 32 + x); } }
    else if (sp === 'rabbit' && wrSprite() && wrSprite().draw) { g = wrSprite().draw(st, fr, {}); for (y = 0; y < GROUND_ROW; y++) for (x = 0; x < 32; x++) { var kR = g[y] && g[y][x]; if (kR === 'R' || kR === 'P' || kR === 'E') L.push(y * 32 + x); } }
    else if (sp === 'aspie' && asSprite() && asSprite().draw) { g = asSprite().draw(st, fr, {}); for (y = 0; y < GROUND_ROW; y++) for (x = 0; x < 32; x++) { var kA = g[y] && g[y][x]; if (kA === 'P' || kA === 'E') L.push(y * 32 + x); } }
    else if (sp === 'groyper' && gpSprite() && gpSprite().draw) { g = gpSprite().draw(st, fr, {}); for (y = 0; y < GROUND_ROW; y++) for (x = 0; x < 32; x++) { var kG = g[y] && g[y][x]; if (kG === 'P' || kG === 'E') L.push(y * 32 + x); } }
    else if (sp === 'djpepe' && djSprite() && djSprite().draw) { g = djSprite().draw(st, fr, {}); for (y = 0; y < GROUND_ROW; y++) for (x = 0; x < 32; x++) { var kD = g[y] && g[y][x]; if (kD === 'K' || kD === 'k' || kD === 'P' || kD === 'E') L.push(y * 32 + x); } }
    else if (sp === 'homer' && hpSprite() && hpSprite().draw) { g = hpSprite().draw(st, fr, {}); for (y = 0; y < GROUND_ROW; y++) for (x = 0; x < 32; x++) { var kH = g[y] && g[y][x]; if (kH === 'E' || kH === 'P') L.push(y * 32 + x); } }
    else if (sp === 'kek' && kekSprite() && kekSprite().draw) { g = kekSprite().draw(st, fr, {}); var mT = 99; for (y = 0; y < 32 && mT === 99; y++) for (x = 0; x < 32; x++) if (g[y] && g[y][x] === 'm') { mT = y; break; }
      for (y = 0; y < Math.min(mT, GROUND_ROW); y++) for (x = 0; x < 32; x++) { var k1 = g[y] && g[y][x]; if (k1 === 'E' || k1 === 'P') L.push(y * 32 + x); } }
    else if (sp === 'wizard' && wizSprite() && wizSprite().draw) { g = wizSprite().draw(st, fr, {}); for (y = 0; y < GROUND_ROW; y++) for (x = 0; x < 32; x++) if (g[y] && g[y][x] === 'k') L.push(y * 32 + x); }
    if (L.length) { var rc = {}; L.forEach(function (q) { rc[q >> 5] = (rc[q >> 5] || 0) + 1; }); var my = +Object.keys(rc).sort(function (p, q) { return rc[q] - rc[p] || p - q; })[0];
      L = L.filter(function (q) { return Math.abs((q >> 5) - my) <= 3; }); } /* hybrid fit: Mythic sprites reuse the eye keys in the halo/rim; the eyes are the densest band */
    return L.length ? { list: L, box: bbList(L) } : null; }
  var SIDE_FACING = { dodo: 1, doge: -1 }, TOPDBG = null, EYECAP = null; /* bodies drawn in profile: which way the mouth points */
  /** DYNAST ANCHOR TABLE: dynastAnchor(art, {stage, frame}) -> where the Ancestor Channel lands on THIS body: the real eyes (keyed eye pixels of the body
   *  shape, or the pixels a traded eye part painted), split into eye clusters (left / right, or one in profile), which way the face points, the mouth top.
   *  DYNAST_BODY holds the per-body hand table (profile direction, eye keys a body hides from anatomy). The renderer adds the head top + silhouette per frame. */
  var DYNAST_BODY = { dodo: { face: 1 }, doge: { face: -1 } }, DYN_EYE_KEYS = { eye: 1, pupil: 1, white: 1, frame: 1, lens: 1 }, DYN_ANCHOR_CACHE = {};
  function dynastAnchor(art, o) { o = o || {}; var st = o.stage == null ? 3 : o.stage, fr = o.frame || 0, body = art && art.hybrid ? art.hybrid.shape : art && art.species;
    var ck0 = JSON.stringify([body, art.species, art.hybrid && art.hybrid.parts, art.hybrid && art.hybrid.fix, art.eyes, st, fr]); if (DYN_ANCHOR_CACHE[ck0]) return DYN_ANCHOR_CACHE[ck0];
    var ck = keyedRender(body, body === 'homer' ? Object.assign({}, art, { hybrid: Object.assign({}, art.hybrid || {}, { fix: 1 }) }) : art, { stage: st, frame: fr }), keys = ck.keys || [], mTop = 99, j, px = [];
    var styleDiff = function (e1, e2) { var mk = function (e) { return renderRoot(Object.assign({}, art, { species: body, hybrid: null, eyes: e, background: 'solid', bgColor: '#ff00ff', pattern: 'none', cheeks: false, band: 'none', armor: 'none', cape: 'none', weapon: 'none', crown: 'none' }), { stage: st, frame: fr }); };
      var a1, out = []; try { a1 = mk(e1); } catch (e) { return out; } (Array.isArray(e2) ? e2 : [e2]).forEach(function (e) { var a2; try { a2 = mk(e); } catch (x) { return; } for (var q = 0; q < 1024; q++) if ((q >> 5) < GROUND_ROW && out.indexOf(q) < 0 && (a1.data[q * 4] !== a2.data[q * 4] || a1.data[q * 4 + 1] !== a2.data[q * 4 + 1] || a1.data[q * 4 + 2] !== a2.data[q * 4 + 2])) out.push(q); }); return out; };
    for (j = 0; j < 1024; j++) if (keys[j] === 'mouth' && (j >> 5) < GROUND_ROW) { mTop = j >> 5; break; }
    for (j = 0; j < 1024; j++) if (DYN_EYE_KEYS[keys[j]] && (j >> 5) < mTop - 1) px.push(j);
    if (!px.length && PetCore.SPECIES.some(function (x) { return x.id === body; })) { /* eyes drawn in ink (Wojak s5, Mumu s3): the ink inside the eye slot (where the eye styles draw), one row of slack */
      var slot = styleDiff(PetCore.EYES[0].id, PetCore.EYES.slice(1).map(function (e) { return e.id; })); if (slot.length) { var SB = bbList(slot); for (j = 0; j < 1024; j++) { var yj = j >> 5, xj = j & 31; if (keys[j] === 'ink' && yj >= SB.t - 1 && yj <= SB.b + 1 && xj >= SB.l && xj <= SB.r && yj < mTop - 1) px.push(j); } if (!px.length) px = slot; } }
    if (!px.length) { var SE = spriteEyes(body, { stage: st, frame: fr }); if (SE && SE.list) px = SE.list.filter(function (q) { return (q >> 5) < mTop - 1; }); }
    var ev = art.hybrid ? art.hybrid.eyes : art.eyes; if (ev && ev !== PetCore.EYES[0].id && ev !== 'classic') { var sd = styleDiff(PetCore.EYES[0].id, ev); if (px.length) { var B0 = bbList(px); sd = sd.filter(function (q) { var x0 = q & 31, y0 = q >> 5; return x0 >= B0.l - 2 && x0 <= B0.r + 2 && y0 >= B0.t - 2 && y0 <= B0.b + 2; }); } if (sd.length) px = sd; } /* a pet with tinted / star / laser eyes: those pixels ARE its eyes */
    var src = 'body'; if (art.hybrid && (art.hybrid.parts || []).some(isEyePart)) { EYECAP = []; try { hybridRender(art, { stage: st, frame: fr }); } catch (e) { } var cap = EYECAP; EYECAP = null; if (cap && cap.length) { px = cap.filter(function (q, i) { return cap.indexOf(q) === i; }); src = 'part'; } }
    px = px.filter(function (q) { return keys[q] !== undefined && (q >> 5) < mTop; }); /* on the body, above the mouth */
    /* eye clusters: 8-connected pieces, close pieces merged */
    var on = {}, seen = {}, comps = []; px.forEach(function (q) { on[q] = 1; });
    px.forEach(function (q0) { if (seen[q0]) return; var L = [], stk = [q0]; seen[q0] = 1; while (stk.length) { var c = stk.pop(); L.push(c); for (var dy = -2; dy <= 2; dy++) for (var dx = -1; dx <= 1; dx++) { var n = c + dy * 32 + dx; if (n >= 0 && n < 1024 && on[n] && !seen[n] && Math.abs((n & 31) - (c & 31)) <= 1) { seen[n] = 1; stk.push(n); } } } comps.push(L); });
    comps.sort(function (a, b) { return b.length - a.length; });
    var box = function (L) { var B = bbList(L), sx = 0, sy = 0; L.forEach(function (q) { sx += q & 31; sy += q >> 5; }); return { l: B.l, r: B.r, t: B.t, b: B.b, cx: Math.round(sx / L.length), cy: Math.round(sy / L.length), n: L.length, px: L }; };
    var eyes = [], face = 0, hand = DYNAST_BODY[body] || {};
    if (comps.length >= 2) { var A = box(comps[0]), pick = null; for (var i = 1; i < comps.length && !pick; i++) { var Bx = box(comps[i]); if (Math.abs(Bx.cy - A.cy) <= 3 && Math.abs(Bx.cx - A.cx) >= 3 && Bx.n >= Math.max(1, A.n * 0.25)) pick = Bx; } eyes = pick ? [A, pick] : [A]; }
    else if (comps.length === 1) { var G = box(comps[0]); if (G.r - G.l >= 6 && !hand.face) { var mid = (G.l + G.r) / 2; eyes = [box(G.px.filter(function (q) { return (q & 31) < mid; })), box(G.px.filter(function (q) { return (q & 31) > mid; }))].filter(function (e) { return e.n; }); } else eyes = [G]; }
    eyes.sort(function (a, b) { return a.cx - b.cx; });
    if (eyes.length === 1) { var an = anatomy(keys), rr = runsOf(an.s, eyes[0].cy), hc = rr.length ? (rr[0][0] + rr[rr.length - 1][1]) / 2 : 15.5; face = hand.face || (Math.abs(eyes[0].cx - hc) < 2 ? 0 : eyes[0].cx < hc ? -1 : 1); }
    var R = { body: body, stage: st, frame: fr, eyes: eyes.map(function (e) { return { l: e.l, r: e.r, t: e.t, b: e.b, cx: e.cx, cy: e.cy, px: e.px }; }), face: face, mouthTop: mTop, src: src };
    DYN_ANCHOR_CACHE[ck0] = R; return R; }
  function applyParts(img, kS, h, o, art, feat) { var painted = []; TOPDBG = null;
    var ck = h.shape === 'kek' ? keyedRender('kek', art, o) : keyedRender(h.shape, art, o), CA = anatomy(ck.keys); if (CA.bb.b < 0) return painted; if (ck.parts) Object.assign(CA, ck.parts); if (!CA.eyeBox) { var SE = spriteEyes(h.shape, o); if (SE) { CA.eyeBox = SE.box; CA.eyes = SE.list; } } /* hybrid fit: sprite bodies know their eye line */
    var M = CA.s.slice(); (feat || []).forEach(function (q) { M[q] = true; }); var touched = {};
    var col = function (j) { return [img.data[j * 4], img.data[j * 4 + 1], img.data[j * 4 + 2]]; };
    var skinCount = {}; for (var j0 = 0; j0 < 1024; j0++) if (CA.s[j0] && ck.keys[j0] === 'body') { var c0 = col(j0).join(','); skinCount[c0] = (skinCount[c0] || 0) + 1; }
    if (!Object.keys(skinCount).length) for (var j9 = 0; j9 < 1024; j9++) if (CA.s[j9] && ck.keys[j9] !== 'ink' && !EYE_KEYS[ck.keys[j9]] && ck.keys[j9] !== 'mouth') { var c9 = col(j9).join(','); skinCount[c9] = (skinCount[c9] || 0) + 1; } /* no 'body' key (Nakamoto): the commonest face colour */
    var skin = (Object.keys(skinCount).sort(function (p, q) { return skinCount[q] - skinCount[p]; })[0] || '').split(',').map(Number);
    var isBgK = function (j) { return kS.data[j * 4] === 255 && kS.data[j * 4 + 1] === 0 && kS.data[j * 4 + 2] === 255; };
    var set = function (j, c) { img.data[j * 4] = c[0]; img.data[j * 4 + 1] = c[1]; img.data[j * 4 + 2] = c[2]; img.data[j * 4 + 3] = 255; };
    var orig = new Uint8ClampedArray(img.data);
    var bgAt = function (j) { if (isBgK(j)) return [orig[j * 4], orig[j * 4 + 1], orig[j * 4 + 2]]; for (var r = 1; r <= 5; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) { var x = (j & 31) + dx, y = (j >> 5) + dy; if (x < 0 || y < 0 || x > 31 || y > 31) continue; var n = y * 32 + x; if (isBgK(n)) return [orig[n * 4], orig[n * 4 + 1], orig[n * 4 + 2]]; } return [orig[j * 4], orig[j * 4 + 1], orig[j * 4 + 2]]; };
    var erase = function (list, toBg) { list.forEach(function (q) { touched[q] = 1; if (toBg) M[q] = false; else if (skin.length === 3) set(q, skin); }); };
    var paste = function (D, kF, pairs) { pairs.forEach(function (p) { var x = p.t & 31, y = p.t >> 5; if (p.t < 0 || p.t >= 1024 || x < 0 || y >= GROUND_ROW) return; M[p.t] = true; touched[p.t] = 1; set(p.t, [kF.data[p.s * 4], kF.data[p.s * 4 + 1], kF.data[p.s * 4 + 2]]); painted.push(p.t); }); };
    var shift = function (pairs, dx, dy) { return pairs.filter(function (p) { var x = (p.t & 31) + dx; return x >= 0 && x < 32; }).map(function (p) { return { t: p.t + dy * 32 + dx, s: p.s }; }); };
    var clampK = function (k, lo, hi) { return Math.max(lo, Math.min(hi, k)); };
    var faceOf = function () { if (!CA.mouthBox) return 0; var mb = CA.mouthBox, tx = (mb.l + mb.r) / 2, rr = runsOf(CA.s, Math.round((mb.t + mb.b) / 2)); if (!rr.length) return 0; var c0 = (rr[0][0] + rr[rr.length - 1][1]) / 2, hw = (rr[rr.length - 1][1] - rr[0][0]) / 2; return Math.abs(tx - c0) < hw * 0.35 ? 0 : tx < c0 ? -1 : 1; }, facing = SIDE_FACING[h.shape] != null ? SIDE_FACING[h.shape] : 0; void faceOf; /* where the child's own mouth is: 0 = front, -1 = left (Doge), 1 = right (Dodo) */
    var stg = o.stage == null ? 3 : o.stage, mg = stg >= 4 ? 3 : 2; /* frame margin: the part + its ink outline (+ the Elder/Mythic rim) stay inside the frame */
    /* a head-top or ear part in (nearly) the child's own colour gets contrast: a darker inside and an ink line where it meets the head */
    var contrastPart = function (L) { if (!L.length || skin.length !== 3) return; var on = {}; L.forEach(function (t) { on[t] = 1; });
      var near = L.filter(function (t) { return Math.abs(img.data[t * 4] - skin[0]) + Math.abs(img.data[t * 4 + 1] - skin[1]) + Math.abs(img.data[t * 4 + 2] - skin[2]) < 90; }); if (near.length < L.length * 0.25) return;
      near.forEach(function (t) { var inner = [t - 1, t + 1, t - 32, t + 32].every(function (n) { return n >= 0 && n < 1024 && M[n]; }) ; if (inner) set(t, shadeRgb([img.data[t * 4], img.data[t * 4 + 1], img.data[t * 4 + 2]], 0.62)); });
      L.forEach(function (t) { var n = t + 32; if (n < 1024 && !on[n] && M[n] && CA.s[n]) { set(n, INK); touched[n] = 1; } }); };
    var noRestore = {}; (h.parts || []).forEach(function (q) { var p0 = painted.length, kd0 = (partDef(q.sp, q.part) || {}).kind; placeOne(q); if (kd0 === 'eyes' || kd0 === 'mouth') painted.slice(p0).forEach(function (t) { noRestore[t] = 1; }); if (EYECAP && kd0 === 'eyes') EYECAP.push.apply(EYECAP, painted.slice(p0)); var df0 = partDef(q.sp, q.part) || {}; if ((kd0 === 'top' || kd0 === 'ears') && !df0.draw && !df0.keep) contrastPart(painted.slice(p0)); });
    /* WIZARD HAT, redrawn to fit THIS head: brim as wide as the head (+1 each side) resting on the top outline, a floppy blue cone, gold band, tip flopping over; never over the eyes */
    function drawHat(kF, D) { var hat = D.filter(function (q) { var r = kF.data[q * 4], g = kF.data[q * 4 + 1], b = kF.data[q * 4 + 2]; return b > r + 30 && b > g; }), BL = topColour(kF.data, hat.length ? hat : D), GD = [255, 210, 63];
      var Mh = bbOf(M), eyeL = CA.eyeBox ? CA.eyeBox.t : Mh.t + Math.round(Mh.h * 0.4), colTop = function (x) { for (var y = 0; y < GROUND_ROW; y++) if (M[y * 32 + x]) return y; return -1; };
      var hl = CA.headBox ? CA.headBox.l : Mh.l, hr = CA.headBox ? CA.headBox.r : Mh.r; if (CA.core) { hl = Math.max(hl, CA.core[0] - 1); hr = Math.min(hr, CA.core[1] + 1); }
      var hc = Math.round((hl + hr) / 2), tops = []; for (var x = hl; x <= hr; x++) { var t = colTop(x); if (t >= 0) tops.push(t); } tops.sort(function (a, b) { return a - b; });
      var yH = tops.length ? tops[Math.floor(tops.length * 0.3)] : Mh.t; if (eyeL <= yH + 1) eyeL = yH + Math.max(4, Math.round((Mh.b - yH) * 0.4)); /* hat fix: an eye box above the head top (Mythic Kek's halo) is not the eyes; never park the hat off the frame */
      var yb = Math.min(yH + 1, eyeL - 2), minUp = Math.min(6, Math.max(3, Math.round((hr - hl) * 0.4))); if (yb - mg < minUp) yb = Math.min(eyeL - 1, mg + minUp);
      var rw = runsOf(M, Math.min(GROUND_ROW - 1, yb + 1)), wl = rw.length ? Math.max(hl, rw[0][0]) : hl, wr = rw.length ? Math.min(hr, rw[rw.length - 1][1]) : hr;
      var bl = Math.max(mg, wl - 1), br = Math.min(31 - mg, wr + 1), W = br - bl + 1, Hc = Math.max(3, Math.min(yb - 1, Math.max(Math.round(W * 0.7), 5))), sd = facing ? -facing : 1, ON = {};
      var put = function (x, y, c) { if (x < mg || x > 31 - mg || y < 0 || y >= GROUND_ROW) return; var t = y * 32 + x; M[t] = true; touched[t] = 1; set(t, c); painted.push(t); ON[t] = 1; };
      var dk = shadeRgb(BL, 0.7), lt = shadeRgb(BL, 1.25).map(function (n) { return Math.min(255, n + 25); });
      for (var x1 = bl; x1 <= br; x1++) put(x1, yb, x1 === bl || x1 === br ? dk : BL); /* brim */
      var cw0 = Math.max(3, W - 4), tipX = hc;
      for (var i = 1; i <= Hc; i++) { var f = i / Hc, cw = Math.max(1, Math.round(cw0 * (1 - f * 0.85))), off = Math.round(sd * f * f * W * 0.3), c0 = hc + off - Math.floor(cw / 2);
        for (var x2 = c0; x2 < c0 + cw; x2++) put(x2, yb - i, i === 1 ? GD : (x2 - c0 >= cw * 0.6 ? dk : (x2 === c0 ? lt : BL))); tipX = hc + off; }
      put(tipX + sd, yb - Hc + 1, BL); put(tipX + 2 * sd, yb - Hc + 2, dk); /* the floppy tip hangs over */
      if (Hc >= 5) put(hc + Math.round(sd * 0.2 * W * 0.3) - 1, yb - Math.round(Hc * 0.55), GD); /* a star */
      TOPDBG = { eyeL: eyeL, hat: true, pieces: [{ l: bl, r: br, t: yb - Hc, b: yb }], head: [wl, wr] }; }
    function placeOne(q) { var def = partDef(q.sp, q.part); if (!def || !partOk(h.shape, q.sp, def)) return; if (q.sp === 'kevin' && q.part === 'hair' && (h.parts || []).some(function (p2) { return p2 !== q && (partDef(p2.sp, p2.part) || {}).kind === 'eyes'; })) return; /* Kevin's eyes stand in for the retired grey hair; a pet that already trades eyes keeps those */ if (def.kind === 'face') return; /* Chud beard part: drawn by V2Render.drawBeard on the finished face */
      /* young pets take the donor's ADULT part, scaled to their size, so hatchlings show a readable part too */
      var kF = keyedRender(q.sp, art, stg <= 2 || (def.kind === 'eyes' && stg >= 4) ? Object.assign({}, o, { stage: 3 }) : (h.shape === 'viking' && q.sp === 'homer' && def.kind === 'top' && stg >= 5) ? Object.assign({}, o, { stage: 4 }) : o), /* Viking body: Homer's Mythic frame has no hairs, so his two hairs come from his Elder frame */ DA = anatomy(kF.keys); if (DA.bb.b < 0) return; if (kF.parts) Object.assign(DA, kF.parts);
      var D = DA[def.kind] || [], small = CA.bb.h < 15, kAd = stg <= 2 && !def.draw ? clampK(CA.bb.h / DA.bb.h * 1.1, 0.55, 1) : 1;
      if (def.draw && def.kind === 'tail' && def.draw.big) { var lx = 32; for (var yq = CA.bb.t + Math.round(CA.bb.h * 0.45); yq <= CA.bb.b; yq++) { var eq = edgeAt(CA.s, yq, -1); if (eq >= 0) lx = Math.min(lx, eq); } }
      if (def.draw) { var dP = drawPart(def, kF, DA, D, small); kF = dP.kF; D = dP.D; } if (D.length < 2) return;
      var db = bbList(D), sb = CA.bb, kind = def.kind, pairs, dx, dy;
      if (kind === 'eyes' || kind === 'mouth' || kind === 'hair') {
        var C = CA[kind] || [], cb = C.length ? bbList(C) : null;
        if (kind === 'hair' && CA.headBox) erase(CA.top, false); /* Lord Kek: the nemes comes off, his bare head stays */
        else if (kind === 'hair') { erase(C.filter(function (q) { return !CA.top.length || CA.top.indexOf(q) < 0; }), false); if (h.shape !== 'wizard') erase(CA.top, true) /* hybrid fit: Wizard is drawn hatless, his keyed hat is not on the art */; }
        else { erase(C.filter(function (q) { return CA.eyeDomes && CA.eyeDomes.indexOf(q) >= 0; }), kind !== 'eyes'); erase(C.filter(function (q) { return !CA.eyeDomes || CA.eyeDomes.indexOf(q) < 0; }), false); }
        if (kind === 'eyes' && cb && C.length >= 2 && ((h.shape === 'wizard' && q.sp === 'pepe') || (h.shape === 'kek' && q.sp === 'nakamoto'))) { /* hybrid fit (owner Oct 25 12:46 AM CT): drawn on the child's own eye spots so they read at every stage */
          var cxm = (cb.l + cb.r) / 2, EL = [C.filter(function (t) { return (t & 31) < cxm; }), C.filter(function (t) { return (t & 31) >= cxm; })].map(function (L2) { return L2.length ? bbList(L2) : null; });
          if (EL[0] && EL[1]) { var pk = function (t, c) { if (t < 0 || t >= 1024) return; M[t] = true; touched[t] = 1; set(t, c); painted.push(t); }, P2 = function (x, y, c) { if (x >= 0 && x < 32 && y >= 0 && y < 32) pk(y * 32 + x, c); };
            var mid = D.filter(function (t) { var r = kF.data[t * 4], g = kF.data[t * 4 + 1], b = kF.data[t * 4 + 2], L3 = r + g + b; return L3 > 150 && L3 < 600 && Math.max(r, g, b) - Math.min(r, g, b) > 30; }), tint = topColour(kF.data, mid.length ? mid : D);
            if (q.sp === 'pepe') { var ey0 = Math.round((EL[0].t + EL[0].b + EL[1].t + EL[1].b) / 4); /* Pepe eyes: green lid, white eye, pupil to the inside, ink rim */
              var m0 = Math.round(cxm), Wh = [255, 255, 255]; var fr0 = runsOf(CA.s, ey0).filter(function (r) { return r[0] <= m0 && r[1] >= m0; })[0]; if (fr0) m0 += Math.min(0, fr0[1] - 1 - (m0 + 3)) || Math.max(0, fr0[0] + 1 - (m0 - 4)); /* two 2-wide eyes either side of a 2-px bridge so they never merge on a small face */
              [m0 - 4, m0 + 1].forEach(function (x0) { var y = ey0; for (var xx = 0; xx < 3; xx++) { P2(x0 + xx, y - 1, tint); P2(x0 + xx, y, Wh); P2(x0 + xx, y + 1, Wh); P2(x0 + xx, y + 2, INK); } P2(x0 + 1, y + 1, INK); P2(x0 + 2, y + 1, INK); }); }
            else { var gt = Math.min(EL[0].t, EL[1].t), gb = Math.max(EL[0].b, EL[1].b, gt + 1), lens = [92, 122, 176], rim = INK; /* Nakamoto glasses: ink frames, tinted lenses with a glint, bridge, temples */
              EL.forEach(function (e, i) { var l = e.l, r = Math.max(e.r, e.l + 1); for (var y = gt - 1; y <= gb + 1; y++) for (var x = l - 1; x <= r + 1; x++) P2(x, y, (y === gt - 1 || y === gb + 1 || x === l - 1 || x === r + 1) ? rim : lens); P2(l, gt, [235, 240, 255]); if (gb - gt >= 2 && r - l >= 2) P2(l + 1, gt, [170, 190, 230]); });
              for (var bx = Math.max(EL[0].r, EL[0].l + 1) + 2; bx < EL[1].l - 1; bx++) P2(bx, gt, rim);
              var row = runsOf(CA.s, gt); if (row.length) { for (var tx2 = row[0][0]; tx2 < EL[0].l - 1; tx2++) P2(tx2, gt, rim); for (tx2 = Math.max(EL[1].r, EL[1].l + 1) + 2; tx2 <= row[row.length - 1][1]; tx2++) P2(tx2, gt, rim); } }
            return; } }
        var headW = function (y) { var r = runsOf(CA.s, Math.max(sb.t, Math.min(sb.b, y))); return r.length ? r[r.length - 1][1] - r[0][0] + 1 : sb.w; };
        var k = kind === 'hair' ? clampK(headW(sb.t + 2) / Math.max(1, headW.call(null, sb.t + 2) && DA.bb.w), 0.7, 1.25) : 1;
        var hB = CA.headBox || sb;
        if (kind === 'hair' && !CA.headBox && CA.eyeBox) { /* hybrid fit: the head = the run through the eye line (not the whole sprite: Wizard's staff, Dodo's body) */
          var ecx = (CA.eyeBox.l + CA.eyeBox.r) / 2, hr0 = runsOf(CA.s, CA.eyeBox.t).filter(function (r) { return r[0] <= ecx && r[1] >= ecx; })[0];
          if (hr0) { var ht = 32; for (var hx0 = hr0[0]; hx0 <= hr0[1]; hx0++) for (var hy0 = 0; hy0 < CA.eyeBox.t; hy0++) if (CA.s[hy0 * 32 + hx0] && !(h.shape === 'wizard' && (CA.top || []).indexOf(hy0 * 32 + hx0) >= 0)) { ht = Math.min(ht, hy0); break; } hB = { l: hr0[0], r: hr0[1], t: Math.min(ht, CA.eyeBox.t), w: hr0[1] - hr0[0] + 1 }; } }
        if (kind === 'hair') k = clampK((hB.w) / DA.bb.w, 0.7, 1.25);
        if (kind === 'mouth' && kAd < 1) k = kAd; if (kind === 'mouth' && facing !== 0 && stg >= 3 && !def.draw) k = 1.35; /* a beak in profile needs some size to read */
        if (kind === 'eyes') { var eyY = cb ? Math.round((cb.t + cb.b) / 2) : sb.t + Math.round(sb.h * 0.35), room = headW(eyY) - 2;
          if (cb) { var eR = runsOf(CA.s, Math.max(sb.t, Math.min(sb.b, eyY))).filter(function (r) { return r[0] <= cb.r && r[1] >= cb.l; }); if (eR.length) { var eCx = (cb.l + cb.r) / 2; room = Math.min(room, Math.floor(2 * Math.min(eCx - eR[0][0], eR[eR.length - 1][1] - eCx)) + 1 - 2); } } /* hybrid fit: the room is the face run under the eyes, not the whole row (Wizard's hair, staff hand) */ k = db.w > room ? clampK(room / db.w, 0.55, 1) : (cb ? clampK(Math.min(cb.w / db.w, room / db.w), 1, 1.6) : 1); if (h.shape === 'wizard' && EYE_DOME_BODIES[q.sp]) k = Math.max(k, 0.85); /* hybrid fit: Pepe/Peepo eyes on the small Wizard face keep their whites (0.55 lost them) */ if (q.sp === 'nakamoto' && cb && db.h > 0 && cb.h > db.h * 1.4 && db.w <= room) k = Math.max(k, clampK(Math.min(room / db.w, cb.h / db.h), 1, 1.6)); /* hybrid fit: Nakamoto's 2-row glasses on a tall-eyed face (Kek) read as slits; grow them toward the eye height, within the face */ if (kAd < 1) k = Math.min(k, kAd); if (def.draw) k = Math.min(k, 1); }
        pairs = scaled(D, k, [0.5, kind === 'hair' ? 0 : 0.5]); var pb = bbList(pairs.map(function (p) { return p.t; }));
        if (kind === 'hair') { dx = Math.round((hB.l + hB.r) / 2 - (pb.l + pb.r) / 2); dy = Math.max(mg - pb.t, hB.t - pb.t); }
        else if (kind === 'mouth') { var dm = bbList(DA.mouthKey), tx = cb ? (CA.mouthBox.l + CA.mouthBox.r) / 2 : (sb.l + sb.r) / 2, ty = cb ? (CA.mouthBox.t + CA.mouthBox.b) / 2 : CA.headBox ? CA.headBox.b + 4 : sb.t + sb.h * 0.55;
          dx = Math.round(tx - (dm.l + dm.r) / 2); dy = Math.round(ty - (dm.t + dm.b) / 2);
          /* a mouth part that sticks out of the donor's head (a beak) sticks out of the child's head the same way, from the same side */
          var my = Math.round((dm.t + dm.b) / 2), hR = -1, hL = 99, Don = {}; D.forEach(function (q) { Don[q] = 1; }); for (var x5 = 0; x5 < 32; x5++) { var j5 = my * 32 + x5; if (DA.s[j5] && !Don[j5]) { hL = Math.min(hL, x5); hR = Math.max(hR, x5); } }
          var front = facing === 0; /* every body not drawn in profile is front-facing */
          /* a front-facing pet gets the part right on its own mouth; a side-facing one gets it sticking out of the face edge */
          if (!front && facing !== 0 && def.side && cb) { /* profile pet: a side-view beak, base on the face edge at its mouth, tip pointing away (Doge: left) */
            var accS = def.colKey ? (DA.beard || []) : D.filter(function (q) { return kF.keys[q] === 'accent'; }), AS = topColour(kF.data, accS.length ? accS : D), rowsS = CA.bb.h < 15 ? def.side.small : CA.bb.h >= 21 && def.side.huge ? def.side.huge : def.side.big, swd = rowsS[0].length;
            if (facing < 0) rowsS = rowsS.map(function (r) { return r.split('').reverse().join(''); });
            var spal = { A: AS, h: shadeRgb(AS, 1.3).map(function (n) { return Math.min(255, n + 40); }), d: shadeRgb(AS, 0.5), n: INK }, yS = Math.round(ty) - 1, ceS = edgeAt(M, Math.max(sb.t, Math.min(sb.b, Math.round(ty))), facing);
            var xS = facing > 0 ? ceS : ceS - swd + 1; xS = Math.max(mg, Math.min(31 - mg - swd + 1, xS));
            rowsS.forEach(function (r, yy) { for (var xx = 0; xx < swd; xx++) { var ch = r[xx]; if (ch === '.') continue; var t = (yS + yy) * 32 + xS + xx; if (t < 0 || t >= 1024) continue; M[t] = true; touched[t] = 1; set(t, spal[ch]); painted.push(t); } }); return; }
          if (front && def.front) { /* front-facing pet: the beak seen from the front (a drawing in the donor's beak colours), right on its mouth */
            var accL = def.colKey ? (DA.beard || []).filter(function (q) { return kF.keys[q] === def.colKey; }) : D.filter(function (q) { return kF.keys[q] === 'accent'; }), A3 = topColour(kF.data, accL.length ? accL : D), rowsF = CA.bb.h < 15 ? def.front.small : def.front.big, fw = rowsF[0].length, x0 = Math.round(tx - (fw - 1) / 2), y0 = Math.round(ty) - 1, fOn = {}, fL = [];
            var fpal = { A: A3, h: shadeRgb(A3, 1.3).map(function (n) { return Math.min(255, n + 40); }), d: shadeRgb(A3, 0.6) };
            rowsF.forEach(function (r, yy) { for (var xx = 0; xx < fw; xx++) { var ch = r[xx]; if (ch === '.') continue; var t = (y0 + yy) * 32 + x0 + xx; if (t < 0 || t >= 1024) continue; fOn[t] = 1; fL.push(t); M[t] = true; touched[t] = 1; set(t, fpal[ch]); painted.push(t); } });
            fL.forEach(function (t) { [t + 1, t - 1, t + 32, t - 32].forEach(function (n) { if (n >= 0 && n < 1024 && !fOn[n] && CA.s[n]) { set(n, INK); touched[n] = 1; } }); }); return; }
          if (front) { dx = Math.round(tx - (pb.l + pb.r) / 2); dy = Math.round(ty - (pb.t + pb.b) / 2); }
          else if (db.r > hR + 1 || db.l < hL - 1) { var dside = db.r - hR >= hL - db.l ? 1 : -1, side = facing || dside, L0 = Math.round((dside > 0 ? db.r - hR : hL - db.l) * k);
            /* the part points the way the CHILD faces: mirrored when the donor faces the other way (Dodo's beak on Doge points left) */
            if (side !== dside) pairs = pairs.map(function (p) { var x = p.t & 31; return { t: p.t - x + (pb.l + pb.r - x), s: p.s }; });
            var cy0 = Math.round(ty), ce = edgeAt(CA.s, Math.max(sb.t, Math.min(sb.b, cy0)), side); if (ce >= 0) { dx = side > 0 ? ce + L0 - pb.r : ce - L0 - pb.l; dy = cy0 - Math.round((pb.t + pb.b) / 2);
              var touches = function () { return pairs.some(function (p) { var t = p.t + dy * 32 + dx; return [t - 1, t + 1, t - 32, t + 32].some(function (n) { return n >= 0 && n < 1024 && M[n]; }) || M[t]; }); };
              for (var tries = 0; tries < 5 && !touches(); tries++) dx -= side; /* never float off the face */ } } dx = Math.max(mg - pb.l, Math.min(31 - mg - pb.r, dx)); }
        else { var ex = cb ? (cb.l + cb.r) / 2 : (sb.l + sb.r) / 2, ey = cb ? (cb.b) : sb.t + sb.h * 0.4, eb2 = bbList(pairs.filter(function (p) { return !DA.eyeDomes || DA.eyeDomes.indexOf(p.s) < 0; }).map(function (p) { return p.t; }).concat([pb.l + pb.b * 32]));
          dx = Math.round(ex - (pb.l + pb.r) / 2); dy = Math.round(ey - eb2.b); }
        var sh2 = shift(pairs, dx, dy); paste(D, kF, sh2);
        if (kind === 'mouth') { var on2 = {}; sh2.forEach(function (p) { on2[p.t] = 1; }); sh2.forEach(function (p) { [p.t + 1, p.t - 1, p.t + 32, p.t - 32].forEach(function (n) { if (n >= 0 && n < 1024 && !on2[n] && CA.s[n] && M[n]) { set(n, INK); touched[n] = 1; } }); }); } /* a part laid over the face gets its own ink outline */
        return; }
      /* bumps: top / ears / arms / tail */
      if (kind === 'top' && CA.topSkin) { var tw = {}, tBg = {}; (CA.topBg || []).forEach(function (q) { tBg[q] = 1; }); var cTop = (CA.top || []).filter(function (q) { return !tBg[q]; }); /* Viking: horns -> background, nose guard -> skin (others: no topBg / topExtra, unchanged) */ if (CA.topBg) { erase(CA.topBg, true); erase(CA.topExtra || [], false); }
        cTop.forEach(function (q) { tw[q >> 5] = (tw[q >> 5] || 0) + 1; }); erase(cTop.filter(function (q) { return tw[q >> 5] >= 5; }), false); erase(cTop.filter(function (q) { return tw[q >> 5] < 5; }), true);
        var capT = Math.min.apply(null, cTop.filter(function (q) { return tw[q >> 5] >= 5; }).map(function (q) { return q >> 5; }).concat([99])), stray = []; if (!(h.fix && capT === 99)) for (var js0 = 0; js0 < capT * 32; js0++) if (CA.s[js0]) stray.push(js0); erase(stray, true); } /* fix: no wide top row (bobbed-up frame) used to erase the whole pet */
      else if (kind === 'top' && EYE_DOME_BODIES[h.shape]) { /* Pepe / Peepo: the forked 'top' of the head IS the pair of eye domes; erasing it deleted the eyes (owner Oct 22 1:27 AM: 'completely missing eyes'
        * with Bobo ears / Mumu horns). Nothing is erased: the part sits on top of the domes (onTop lift keeps it off the eye pixels). */ }
      else erase(CA[kind] || [], true);
      if (kind === 'top' && def.hat) { drawHat(kF, D); return; }
      var onTopX = def.onTop && h.shape !== 'dodo'; /* Dodo bodies keep the pre-Oct-22 placement (owner revert 1:30 AM CT) */
      if (kind === 'top') { var eyeCap = CA.eyeBox ? CA.eyeBox.t - 2 : 99, Mb = bbOf(M.map(function (v, i3) { return v && (CA.s[i3] || painted.indexOf(i3) >= 0); })), wAt = function (S2, y) { var r = runsOf(S2, y); return r.length ? [r[0][0], r[r.length - 1][1]] : null; };
        var Dbody = DA.s.map(function (v, i2) { return v && D.indexOf(i2) < 0; }), dRow = wAt(Dbody, db.b + 1) || [DA.bb.l, DA.bb.r], cRow = CA.headBox ? [CA.headBox.l, CA.headBox.r] : (function () { var best = null; for (var y = Mb.t + 1; y <= Mb.t + Math.max(2, Math.round(Mb.h * 0.3)); y++) { var w2 = wAt(M, y); if (w2) (best = best || []).push(w2); } if (!best) return null; best.sort(function (a, b) { return (a[1] - a[0]) - (b[1] - b[0]); }); var md = best[best.length >> 1]; return CA.core ? [Math.max(md[0], CA.core[0] - 1), Math.min(md[1], CA.core[1] + 1)] : md; })() || [Mb.l, Mb.r];
        var kt = def.draw ? 1 : clampK((cRow[1] - cRow[0] + 1) / (dRow[1] - dRow[0] + 1), def.keep ? 1 : 0.85, def.keep && q.sp === 'funtrump' ? 1 : 1.25), pt = scaled(D, kt, [0.5, 1]), bt = bbList(pt.map(function (p) { return p.t; })); var fitT = Math.min(1, (h.shape === 'dodo' && def.keep && q.sp !== 'funtrump' && CA.eyeBox ? Math.max(Mb.t + 2 - mg, eyeCap - 1, CA.eyeBox.t + 3) : (h.shape === 'peepo' && (q.sp === 'kek' || stg <= 1) && stg <= 3) ? Math.max(6, Mb.t - mg) : (h.shape === 'peepo' || (h.shape === 'snibby' && stg >= 4)) && def.keep ? Math.max(Mb.t + 6 - mg, eyeCap - 1) : Math.max(Mb.t + 2 - mg, eyeCap - 1)) / bt.h, (32 - 2 * mg) / bt.w); /* fits between the frame top and just above the eyes */ if (fitT < 1) { kt *= Math.max(0.35, fitT); pt = scaled(D, kt, [0.5, 1]); bt = bbList(pt.map(function (p) { return p.t; })); } /* too tall or wide for this body: shrink it to fit */
        if (def.keep && q.sp === 'funtrump') { var hwF = CA.headBox ? CA.headBox.w : CA.bb.w; if (!CA.headBox && CA.eyeBox) { var ecF = (CA.eyeBox.l + CA.eyeBox.r) / 2, rF = runsOf(CA.s, CA.eyeBox.t).filter(function (r) { return r[0] <= ecF && r[1] >= ecF; })[0]; if (rF) hwF = rF[1] - rF[0] + 1; } var fitW = (hwF + (stg <= 2 ? 2 : 6)) / bt.w; if (fitW < 1) { kt *= Math.max(stg <= 2 ? 0.45 : 0.6, fitW); pt = scaled(D, kt, [0.5, 1]); bt = bbList(pt.map(function (p) { return p.t; })); } } /* hybrid fit: FunTrump hair on a narrower head (Lord Kek, every hatchling) is scaled down to the head width (+3 each side) */
        if (pt.length > 12) { var onP = {}, seenP = {}, keepP = []; pt.forEach(function (p) { onP[p.t] = p; }); pt.forEach(function (p) { if (seenP[p.t]) return; var comp = [], st = [p.t]; seenP[p.t] = 1; while (st.length) { var c = st.pop(); comp.push(onP[c]); for (var ddy = -1; ddy <= 1; ddy++) for (var ddx = -1; ddx <= 1; ddx++) { var nb = c + ddy * 32 + ddx; if (onP[nb] && !seenP[nb] && Math.abs((nb & 31) - (c & 31)) <= 1) { seenP[nb] = 1; st.push(nb); } } } if (comp.length > 2) keepP = keepP.concat(comp); }); pt = keepP; bt = bbList(pt.map(function (p) { return p.t; })); } /* scaling left a stray pixel or two: drop them */
        if (headFacing(q.sp) * headFacing(h.shape) < 0) { var mx2 = bt.l + bt.r; pt = pt.map(function (p) { var x = p.t & 31; return { t: p.t - x + (mx2 - x), s: p.s }; }); } /* hybrid fit: a one-sided head part faces the child's way */
        var dc = (dRow[0] + dRow[1]) / 2, cc = (cRow[0] + cRow[1]) / 2; dx = Math.round(cc - (dc + ((bt.l + bt.r) / 2 - (db.l + db.r) / 2))); dx = Math.round(cc - dc); dy = Mb.t + 1 - bt.b;
        dx = Math.max(mg - bt.l, Math.min(31 - mg - bt.r, dx)); dy = Math.max(-bt.t, dy);
        /* never bury the part inside the child's head (e.g. over Pepe's eye domes): lift it until most of it shows */
        var hid = function (d) { return pt.filter(function (p) { var t = p.t + d * 32 + dx; return t >= 0 && t < 1024 && M[t]; }).length; }; while (dy > -bt.t && hid(dy) > pt.length * 0.35) dy--;
        /* a two-piece top (ears, horns): each piece sits on the child's head outline right under it, overlapping it by one row */
        var ucx = (bt.l + bt.r) / 2, sideOf = function (p) { var x = p.t & 31; return x < ucx - 1.5 ? -1 : x > ucx + 1.5 ? 1 : 0; };
        var Lp = pt.filter(function (p) { return sideOf(p) < 0; }), Rp = pt.filter(function (p) { return sideOf(p) > 0; }), Cp = pt.filter(function (p) { return sideOf(p) === 0; });
        /* side pieces (ears, horns) each sit on the child's head outline right under them, overlapping it by one row; a middle piece (tuft, crown) stays on top */
        var occ = {}; pt.forEach(function (p) { occ[p.t & 31] = 1; }); var gapBetween = function (A1, A2) { if (!A1.length || !A2.length) return true; var a1 = Math.max.apply(null, A1.map(function (p) { return p.t & 31; })), a2 = Math.min.apply(null, A2.map(function (p) { return p.t & 31; })); for (var gx2 = a1 + 1; gx2 < a2; gx2++) if (!occ[gx2]) return true; return false; };
        var topOfL = function (A1) { return Math.min.apply(null, A1.map(function (p) { return p.t >> 5; })); };
        var lowBridge = Cp.length && Lp.length && Rp.length && topOfL(Cp) >= Math.min(topOfL(Lp), topOfL(Rp)) + 2; /* two ears joined by a strip of head: still two pieces */
        if (lowBridge) Cp = [];
        var nComp = (function () { var on = {}, seen = {}, n = 0; pt.forEach(function (p) { on[p.t] = 1; }); pt.forEach(function (p) { if (seen[p.t]) return; n++; var st = [p.t]; seen[p.t] = 1; while (st.length) { var c = st.pop(); for (var ddy = -1; ddy <= 1; ddy++) for (var ddx = -1; ddx <= 1; ddx++) { var nb = c + ddy * 32 + ddx; if (on[nb] && !seen[nb] && Math.abs((nb & 31) - (c & 31)) <= 1) { seen[nb] = 1; st.push(nb); } } } }); return n; })();
        var alike = nComp >= 2 && Lp.length && Rp.length && Math.min(Lp.length, Rp.length) >= 0.5 * Math.max(Lp.length, Rp.length); /* a matching pair, not a hat with a drooping tip */
        var split = alike && (lowBridge || (Cp.length ? gapBetween(Lp, Cp) && gapBetween(Cp, Rp) : gapBetween(Lp, Rp)));
        if (def.pair && Lp.length && Rp.length) { split = true; Cp = []; /* the left piece = its biggest connected blob (a tuft between horns is not part of the pair) */
          var onL = {}, seenL = {}, bigL = []; Lp.forEach(function (p) { onL[p.t] = p; }); Lp.forEach(function (p) { if (seenL[p.t]) return; var comp = [], st = [p.t]; seenL[p.t] = 1; while (st.length) { var c = st.pop(); comp.push(onL[c]); for (var ddy = -1; ddy <= 1; ddy++) for (var ddx = -1; ddx <= 1; ddx++) { var nb = c + ddy * 32 + ddx; if (onL[nb] && !seenL[nb] && Math.abs((nb & 31) - (c & 31)) <= 1) { seenL[nb] = 1; st.push(nb); } } } if (comp.length > bigL.length) bigL = comp; }); Lp = bigL; } /* a known pair is always placed as two mirrored pieces */
        if (split) { var eyeL = CA.eyeBox ? Math.round((CA.eyeBox.t + CA.eyeBox.b) / 2) : Mb.t + Math.round(Mb.h * 0.4), hc = facing && CA.eyeBox ? (CA.eyeBox.l + CA.eyeBox.r) / 2 + facing : cc, sink = 1;
          var colTop = function (x) { if (x < 0 || x > 31) return -1; for (var y4 = 0; y4 < GROUND_ROW; y4++) if (M[y4 * 32 + x]) return y4; return -1; };
          var hbL = bbList(Lp.map(function (p) { return p.t; })), hbR = bbList(Rp.map(function (p) { return p.t; })), wL = hbL.r - hbL.l + 1, cxL = (hbL.l + hbL.r) / 2;
          /* a PAIR (ears, horns): one piece mirrored to the other side about the head centre, both on the UPPER head outline, above the eyes, inside the frame */
          var e = Math.round(((hbR.l + hbR.r) / 2 - cxL) / 2 * kt / Math.max(kt, 1)), okAt = function (e1) { var xl = Math.round(hc - e1), xr = Math.round(hc + e1), a = colTop(xl), b = colTop(xr); return a >= 0 && b >= 0 && a + sink <= eyeL - 1 && b + sink <= eyeL - 1 && xl - (wL - 1) / 2 >= mg && xr + (wL - 1) / 2 <= 31 - mg; };
          var hTop = colTop(Math.round(hc)), cRowY = Math.min(GROUND_ROW - 1, hTop + Math.max(2, Math.round((eyeL - hTop) * 0.3))), hRun = hTop >= 0 ? runsOf(M, cRowY).filter(function (r) { return r[0] <= hc + 1 && r[1] >= hc - 1; })[0] : null;
          if (hRun) { e = Math.max(1, (hRun[1] - hRun[0]) / 2 - 1.5); hc = (hRun[0] + hRun[1]) / 2; } /* each piece centred just inside the head's upper corner */
          if (2 * e < wL + 1) { var fS = Math.max(0.5, (2 * e - 1) / wL), seenS = {}; Lp = Lp.map(function (p) { var x = p.t & 31, y = p.t >> 5; return { t: Math.round(hbL.b - (hbL.b - y) * fS) * 32 + Math.round(cxL + (x - cxL) * fS), s: p.s }; }).filter(function (p) { if (seenS[p.t]) return false; seenS[p.t] = 1; return true; }); hbL = bbList(Lp.map(function (p) { return p.t; })); wL = hbL.r - hbL.l + 1; cxL = (hbL.l + hbL.r) / 2; } /* narrow head: smaller ears */
          e = Math.round(Math.max(e, wL / 2 + 0.5)); var e0 = e, eMin = Math.ceil(wL / 2) - 1; while (e > eMin && !okAt(e)) e--; if (!okAt(e)) { var bestE = e0, bestY = 99; for (var e2 = e0; e2 >= eMin; e2--) { var yy2 = Math.max(colTop(Math.round(hc - e2)), colTop(Math.round(hc + e2))); if (colTop(Math.round(hc - e2)) >= 0 && colTop(Math.round(hc + e2)) >= 0 && yy2 < bestY) { bestY = yy2; bestE = e2; } } e = bestE; }
          var yT = Math.max(colTop(Math.round(hc - e)), colTop(Math.round(hc + e))); if (yT < 0) yT = Mb.t;
          if (onTopX && hRun) { /* ON the top of the head: pieces pulled in from the corners onto the crown */ var hw2 = (hRun[1] - hRun[0]) / 2; e = Math.max(eMin, Math.min(e, Math.round(hw2 * 0.55 + wL * 0.25))); var tL = colTop(Math.round(hc - e)), tR = colTop(Math.round(hc + e)); yT = Math.max(Math.min(tL, tR), 0); if (tL < 0 || tR < 0) yT = Mb.t; }
          var d2 = Math.max(mg - hbL.t, yT + sink - hbL.b), dxL = Math.round(hc - e - cxL), AX = Math.round(2 * hc), left = shift(Lp, dxL, d2);
          if (onTopX) { /* never over the eyes (Pepe/Peepo eye domes ARE the head top): lift until no piece or seam pixel touches an eye pixel */
            var EM0 = eyeMaskOf(h.shape, art, o), eyeAt = function (t) { return t >= 0 && t < 1024 && (EYE_KEYS[ck.keys[t]] || EM0[t]); }, hitsEye = function (L) { return L.some(function (p) { return eyeAt(p.t) || eyeAt(p.t + 32) || ((p.t & 31) > 0 && eyeAt(p.t + 31)) || ((p.t & 31) < 31 && eyeAt(p.t + 33)); }); };
            var mirrorL = function (L) { return L.map(function (p) { var x = p.t & 31; return { t: p.t - x + (AX - x), s: p.s }; }); };
            var d2a = d2; while (d2 > mg - hbL.t && hitsEye(left.concat(mirrorL(left)))) { d2--; left = shift(Lp, dxL, d2); }
            var hitsEye2 = function (L) { return L.some(function (p) { return eyeAt(p.t); }); }; /* then sink back into the head outline as far as no eye pixel is covered (no double ink line = no floating look) */
            for (var sk = 0; d2 < d2a && sk < 1 && !hitsEye2(shift(Lp, dxL, d2 + 1).concat(mirrorL(shift(Lp, dxL, d2 + 1)))); sk++) { d2++; left = shift(Lp, dxL, d2); }
            /* lifted pieces never float: each column grows down (its own bottom colour) until it meets the head, stopping before any eye pixel */
            var onL0 = {}, botC = {}; left.forEach(function (p) { onL0[p.t] = 1; var x = p.t & 31; if (!botC[x] || p.t > botC[x].t) botC[x] = p; });
            var stalk = []; Object.keys(botC).forEach(function (x) { var p = botC[x], t = p.t + 32, n = 0, run = []; while (t < 1024 && n < 4 && !M[t] && !onL0[t]) { run.push({ t: t, s: p.s }); t += 32; n++; } if (t < 1024 && M[t] && !EYE_KEYS[ck.keys[t]] && run.length) stalk = stalk.concat(run); });
            left = left.concat(stalk); }
          var right = left.map(function (p) { var x = p.t & 31; return { t: p.t - x + (AX - x), s: p.s }; }).filter(function (p) { var x = AX - (p.t & 31); return (p.t & 31) >= 0 && x >= 0 && x <= 31; });
          var wasHead = {}; left.concat(right).forEach(function (p) { if (M[p.t]) wasHead[p.t] = 1; });
          paste(D, kF, left); paste(D, kF, right);
          var onLR = {}; left.concat(right).forEach(function (p) { onLR[p.t] = 1; }); left.concat(right).forEach(function (p) { [p.t + 32, p.t - 1, p.t + 1].forEach(function (n) { if (n >= 0 && n < 1024 && !onLR[n] && M[n] && CA.s[n] && !(onTopX && EYE_KEYS[ck.keys[n]]) && (n >> 5) <= (p.t >> 5) + 1 && Math.abs((n & 31) - (p.t & 31)) <= 1) { set(n, INK); touched[n] = 1; } }); }); /* an ink seam where each piece meets the head, so it reads as its own ear / horn */
          TOPDBG = { eyeL: eyeL, hc: AX / 2, pieces: [left, right].map(function (L) { return bbList(L.map(function (p) { return p.t; })); }) };
          if (Cp.length) { var cb2 = bbList(Cp.map(function (p) { return p.t; })), yC = -1; for (var y5 = 0; y5 < GROUND_ROW; y5++) if (M[y5 * 32 + Math.round((cb2.l + cb2.r) / 2) + dx]) { yC = y5; break; }
            var d3 = yC < 0 ? dy : yC + 1 - cb2.b; paste(D, kF, shift(Cp, dx, Math.max(mg - cb2.t, d3))); }
          return; }
        var dEye = def.keep ? (DA.eyeBox || (spriteEyes(q.sp, stg <= 2 ? Object.assign({}, o, { stage: 3 }) : o) || {}).box) : null;
        if (dEye && CA.eyeBox && h.shape !== 'dodo' && !(h.shape === 'peepo' && (q.sp === 'kek' || stg <= 1)) && !(h.shape === 'snibby' && stg >= 4)) { /* hybrid fit: a worn head piece (FUNTRUMP hair, Lord Kek nemes) keeps its own height over the eyes, so it sits ON the head (hood/hair covered)
          * instead of floating above the head top: the donor's eye line (scaled with the part) goes on the child's eye line; never over an eye pixel */
          var eyeS = db.b - (db.b - dEye.t) * kt; dy = Math.round(CA.eyeBox.t - eyeS); var EMk = eyeMaskOf(h.shape, art, o), onEye = {}; (CA.eyes || []).forEach(function (t) { onEye[t] = 1; }); Object.keys(EMk).forEach(function (t) { onEye[t] = 1; });
          var offE = function (t) { return onEye[t] || ((t & 31) > 0 && onEye[t - 1]) || ((t & 31) < 31 && onEye[t + 1]); }; pt = pt.filter(function (p) { return !offE(p.t + dy * 32 + dx); }); /* the part never covers an eye: pixels over an eye (and the one next to it) are left out */
          dy = Math.max(Math.max(2, mg) - bt.t, dy); }
        else dy = Math.max(2 - bt.t, Math.min(dy, eyeCap - bt.b));
        var touchM = function (d) { return pt.some(function (p) { var t = p.t + d * 32 + dx; return t >= 0 && t < 1024 && (M[t] || (t + 32 < 1024 && M[t + 32])); }); };
        var dodoTop = (h.shape === 'dodo' || (h.shape === 'peepo' && (q.sp === 'kek' || stg <= 1)) || (h.shape === 'snibby' && stg >= 4)) && def.keep && CA.eyeBox; if (dodoTop) { var hTopD = 99; for (var xq = CA.eyeBox.l; xq <= CA.eyeBox.r; xq++) for (var yq = 0; yq < GROUND_ROW; yq++) if (M[yq * 32 + xq]) { hTopD = Math.min(hTopD, yq); break; }
          dy = (h.shape === 'peepo' && stg <= 3) ? hTopD + (q.sp === 'funtrump' ? 2 : 0) - bt.b : Math.min(hTopD, CA.eyeBox.t) + 1 - bt.b; /* Peepo 1-3: the headdress wraps the eye domes (eyes drawn over it) */ var EMd = eyeMaskOf(h.shape, art, o), onEyeD = {}; (CA.eyes || []).forEach(function (t) { onEyeD[t] = 1; }); Object.keys(EMd).forEach(function (t) { onEyeD[t] = 1; });
          var pq = h.shape === 'peepo' && stg <= 3, eyeOnly = {}; (CA.eyes || []).forEach(function (t) { eyeOnly[t] = 1; }); pt = pt.filter(function (p) { var t = p.t + dy * 32 + dx; return pq ? !eyeOnly[t] : !onEyeD[t] && !EYE_KEYS[ck.keys[t]]; }); } /* Dodo (owner Oct 25 12:56 AM CT): a worn head piece sits ON the head top (one row into it), never over an eye pixel */
        if (!dodoTop && !touchM(dy)) { var EMc = eyeMaskOf(h.shape, art, o), eyeC = function (d) { return pt.some(function (p) { var t = p.t + d * 32 + dx; return EMc[t] || EYE_KEYS[ck.keys[t]] || (CA.eyes || []).indexOf(t) >= 0; }); };
          for (var gq2 = 0; gq2 < 8 && !touchM(dy); gq2++) dy++; if (eyeC(dy)) pt = pt.filter(function (p) { var t = p.t + dy * 32 + dx; return ![t, t - 1, t + 1, t + 32].some(function (n) { return EMc[n] || EYE_KEYS[ck.keys[n]] || (CA.eyes || []).indexOf(n) >= 0; }); }); } /* hybrid fit (owner Oct 25 12:46 AM CT): a head piece never floats above the head (Dodo) */
        if (dodoTop) { var onPt = {}; pt.forEach(function (p) { onPt[p.t + dy * 32 + dx] = 1; }); var hb = bbList(Object.keys(onPt).map(Number)), hid = []; for (var jq = 0; jq < 1024; jq++) if (M[jq] && !onPt[jq] && (((jq >> 5) < hb.b && (jq & 31) >= hb.l - 1 && (jq & 31) <= hb.r + 1) || ((jq >> 5) < hb.t && (jq & 31) >= hb.l - 3 && (jq & 31) <= hb.r + 3))) hid.push(jq); erase(hid, true); } /* body pixels the head piece covers (crest) are hidden */
        if (def.keep && q.sp === 'funtrump' && h.shape === 'kek' && stg <= 2 && CA.eyeBox) { var ecK = (CA.eyeBox.l + CA.eyeBox.r) / 2, rK = runsOf(M, CA.eyeBox.t).filter(function (r) { return r[0] <= ecK && r[1] >= ecK; })[0];
          if (rK) pt = pt.filter(function (p) { var x = (p.t & 31) + dx; return x >= rK[0] - 1 && x <= rK[1] + 1; }); } /* owner Oct 25 12:56 AM CT: the hair never reaches past a small Kek head */ if (def.keep && q.sp === 'funtrump' && h.shape === 'kek' && stg <= 2) { var onK = {}; pt.forEach(function (p) { onK[p.t + dy * 32 + dx] = 1; }); var hbK = bbList(Object.keys(onK).map(Number)), hidK = []; for (var jk = 0; jk < 1024; jk++) if (M[jk] && !onK[jk] && (jk >> 5) <= hbK.t + 2 && (jk & 31) >= hbK.l - 3 && (jk & 31) <= hbK.r + 3 && !EYE_KEYS[ck.keys[jk]] && (CA.eyes || []).indexOf(jk) < 0) hidK.push(jk); for (var jk2 = 0; jk2 < 1024; jk2++) { var yk = jk2 >> 5, xk = jk2 & 31; if (M[jk2] && !onK[jk2] && yk >= hbK.t && yk <= hbK.b + 1 && xk >= hbK.l - 2 && xk <= hbK.r + 2 && hidK.indexOf(jk2) < 0) { var ok2 = img.data[jk2 * 4] > 200 && img.data[jk2 * 4 + 1] > 170 && img.data[jk2 * 4 + 2] < 110; if (ok2) hidK.push(jk2); } } erase(hidK, true); hidK.forEach(function (t) { noRestore[t] = 1; }); } /* owner Oct 25 1:06 AM CT: Kek's own nemes never peeks out under the hair */
        TOPDBG = { eyeL: CA.eyeBox ? CA.eyeBox.t : 99, single: true, pieces: [bbList(pt.map(function (p) { return p.t + dy * 32 + dx; }))] }; var ptS = shift(pt, dx, dy); paste(D, kF, ptS);
        if (def.keep && q.sp === 'funtrump' && h.shape === 'lenny' && stg >= 4 && ptS.length) { var onL = {}, dk = null, dkL = 999; ptS.forEach(function (p) { onL[p.t] = 1; var c = [kF.data[p.s * 4], kF.data[p.s * 4 + 1], kF.data[p.s * 4 + 2]], l = c[0] + c[1] + c[2]; if (l < dkL) { dkL = l; dk = c; } });
          ptS.forEach(function (p) { var c = [kF.data[p.s * 4], kF.data[p.s * 4 + 1], kF.data[p.s * 4 + 2]]; if (c[0] + c[1] + c[2] > 500) set(p.t, [207, 154, 98]); }); /* its lightest tone drops one step so the hair reads against Lenny's light skin like on the other bodies */
          ptS.forEach(function (p) { var x = p.t & 31; [p.t + 32, x > 0 ? p.t - 1 : -1, x < 31 ? p.t + 1 : -1].forEach(function (n) { if (n >= 0 && n < 32 * GROUND_ROW && !onL[n] && M[n] && !EYE_KEYS[ck.keys[n]] && (CA.eyes || []).indexOf(n) < 0) { set(n, dk.map(function (v) { return Math.round(v * 0.55); })); onL[n] = 2; } }); }); } /* owner Oct 25 1:06 AM CT: FunTrump hair on Lenny gets a rim in its own darkest tone so it reads */
        return; }
      [-1, 1].forEach(function (sd) { var cx = (DA.bb.l + DA.bb.r) / 2, js = D.filter(function (j) { return ((j & 31) < cx ? -1 : 1) === sd; }); if (!js.length || (kind === 'tail' && sd > 0)) return;
        var jb = bbList(js);
        var k2 = def.draw ? 1 : clampK(sb.h / DA.bb.h, kind === 'tail' && stg > 2 ? 1 : 0.55, 1.35), pad = kind === 'tail' ? 2 : 1;
        var pr = scaled(js, k2, [sd < 0 ? 1 : 0, 0.5]), b2 = bbList(pr.map(function (p) { return p.t; })), ty, se;
        { var rel = ((jb.t + jb.b) / 2 - DA.bb.t) / DA.bb.h; ty = Math.round(sb.t + (def.draw && kind === 'tail' ? 0.58 : rel) * sb.h); dy = Math.round(ty - (b2.t + b2.b) / 2);
          var rows = []; for (var yy = b2.t + dy; yy <= b2.b + dy; yy++) if (yy >= sb.t && yy <= sb.b) { var e = edgeAt(M, yy, sd); if (e >= 0) rows.push(e); }
          se = rows.length ? (sd < 0 ? Math.min.apply(null, rows) : Math.max.apply(null, rows)) : (sd < 0 ? sb.l : sb.r); dx = sd < 0 ? se - b2.r : se - b2.l; dx = Math.max(Math.max(pad, mg) - b2.l, Math.min(31 - Math.max(pad, mg) - b2.r, dx)); }
        var sp2 = shift(pr, dx, dy); if (kind === 'tail') { var tOn = {}; sp2.forEach(function (p) { tOn[p.t] = 1; }); var wasBody = sp2.filter(function (p) { return M[p.t]; }).length;
          paste(js, kF, sp2); if (wasBody) sp2.forEach(function (p) { [p.t + 1, p.t + 32, p.t - 32].forEach(function (n) { if (n >= 0 && n < 1024 && !tOn[n] && CA.s[n]) { set(n, INK); touched[n] = 1; } }); }); return; } /* a tail in front of a wide body gets its own ink outline */
        paste(js, kF, sp2); }); }
    /* outline round the new silhouette, only where something changed */
    var near = {}; Object.keys(touched).forEach(function (t) { t = +t; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var x = (t & 31) + dx, y = (t >> 5) + dy; if (x >= 0 && y >= 0 && x < 32 && y < GROUND_ROW) near[y * 32 + x] = 1; } });
    Object.keys(near).forEach(function (n) { n = +n; if (M[n]) return; var x = n & 31, adj = [n - 32, n + 32, x > 0 ? n - 1 : -1, x < 31 ? n + 1 : -1].some(function (a) { return a >= 0 && a < 1024 && M[a]; }); set(n, adj ? INK : bgAt(n)); });
    /* EYES ALWAYS SHOW (owner Oct 22 1:27 AM CT, 'completely missing eyes'): a head part (ears, horns, hat, nemes, hair, side ears...) never removes an eye
     * pixel of the child's own body: every eye pixel (eyeMaskOf) not repainted by a traded EYES/MOUTH part gets its pre-part colour back. Dodo bodies keep
     * their pre-Oct-22 look (owner revert). */
    if (h.shape !== 'dodo') { var EM = eyeMaskOf(h.shape, art, o); Object.keys(EM).forEach(function (t) { t = +t; if (noRestore[t]) return; set(t, [orig[t * 4], orig[t * 4 + 1], orig[t * 4 + 2]]); }); }
    return painted; }
  /* LORD KEK AS A HYBRID ROOT (same system as every species, both ways): pseudo species KEK_SP (canon = player palette: green body, red nemes
   * accent, gold belly/collar). Kek as SHAPE: the KekSprite body (nemes included, it is part of him) recoloured from the colour parent's canon
   * (skin <- body, nemes stripes <- accent, gold <- belly). Kek as COLOUR: his canon recolours the shape parent. Kek as FEATURE: the nemes top
   * (head) or nemes lappets (side), picked by the same connected-pixel rule as every hybrid. */
  var KEK_SP = { id: 'kek', label: 'Lord Kek', canon: { body: '#5aa83c', accent: '#c8342c', belly: '#ffd23f' } };
  function kekSprite() { return typeof KekSprite !== 'undefined' ? KekSprite : (typeof window !== 'undefined' ? window.KekSprite : null); }
  function kekPal(C, shade) { if (!C || C.id === 'kek') return null; var c = C.canon;
    return { G: c.body, g: shade(c.body, 0.7), h: shade(c.body, 1.3), B: c.accent, b: shade(c.accent, 0.7), y: c.belly, o: shade(c.belly, 0.75) }; }
  /* FUNTRUMP AS A HYBRID ROOT (branch funtrump-community, PREVIEW; owner standing rule: community pets always work for hybrids + gear). Pseudo species
   * FT_SP (canon: orange skin body, red-tie accent, blond-hair belly). As SHAPE: the FuntrumpSprite body recoloured from the colour parent (skin <- body,
   * suit/tie <- accent, hair <- belly). As COLOUR: his canon recolours the shape parent. As FEATURE: his windblown hair (head) trimmed like Kek's nemes.
   * Inert: no pet has species 'funtrump' until ACTIVATE_FUNTRUMP_BLOCK is set, so nothing in replay reaches these branches. */
  var FT_SP = { id: 'funtrump', label: 'FUNTRUMP', canon: { body: '#ff8a2a', accent: '#c8342c', belly: '#e6bd85' } };
  /* HOMER PEPE AS A HYBRID ROOT (PREVIEW, inert until ACTIVATE_HOMER_BLOCK): canon green skin body, red-orange lip accent, white-collar belly. As SHAPE: HomerSprite
   * recoloured (skin <- body, lips <- accent, shirt <- belly). As COLOUR: his canon recolours the shape parent. As FEATURE: his eyes/curls as a small accent (kekAccent). */
  var HP_SP = { id: 'homer', label: 'Homer Pepe', canon: { body: '#5aa83c', accent: '#e0582e', belly: '#f4f4ee' } };
  function hpSprite() { return typeof HomerSprite !== 'undefined' ? HomerSprite : (typeof window !== 'undefined' ? window.HomerSprite : null); }
  function hpPal(C, shade) { if (!C || C.id === 'homer') return null; var c = C.canon;
    return { G: c.body, g: shade(c.body, 0.78), h: shade(c.body, 1.3), L: c.accent, l: shade(c.accent, 0.7), w: c.belly, W: shade(c.belly, 1.1), C: shade(c.belly, 0.78) }; }
  /* THE WHITE RABBIT AS A HYBRID ROOT (PREVIEW, inert until ACTIVATE_RABBIT_BLOCK): canon white fur body, pink nose/ear/bow accent, cream belly. As SHAPE: RabbitSprite
   * recoloured (fur <- body, nose + inner ears + bow <- accent, belly <- belly; ruby eyes keep). As COLOUR: his canon recolours the shape parent. As FEATURE: his long ears / ruby eyes (HYBRID_PARTS_FIX.rabbit). */
  var WR_SP = { id: 'rabbit', label: 'The White Rabbit', canon: { body: '#f6f4fa', accent: '#ff7fae', belly: '#fff1d6' } };
  function wrSprite() { return typeof RabbitSprite !== 'undefined' ? RabbitSprite : (typeof window !== 'undefined' ? window.RabbitSprite : null); }
  function wrPal(C, shade) { if (!C || C.id === 'rabbit') return null; var c = C.canon;
    return { W: c.body, S: shade(c.body, 0.84), s: shade(c.body, 0.68), N: c.accent, u: shade(c.accent, 1.12), B: shade(c.accent, 0.85), b: shade(c.accent, 0.6), c: c.belly, m: c.belly, C: shade(c.belly, 0.84) }; }
  /* GROYPER AS A HYBRID ROOT (PREVIEW, inert until ACTIVATE_GROYPER_BLOCK): canon frog-green body, orange lip accent, light-green belly. As SHAPE: GroyperSprite
   * recoloured (skin + fingers <- body, rear leg <- a darker body, lips <- accent, belly <- belly; eye whites keep). As COLOUR: his canon recolours the shape parent.
   * As FEATURE: his smug lips (mouth) or smug half-lidded eyes (HYBRID_PARTS_FIX.groyper). */
  var GP_SP = { id: 'groyper', label: 'Groyper', canon: { body: '#6aa83a', accent: '#ff7a14', belly: '#72b040' } };
  function gpSprite() { return typeof GroyperSprite !== 'undefined' ? GroyperSprite : (typeof window !== 'undefined' ? window.GroyperSprite : null); }
  function gpPal(C, shade) { if (!C || C.id === 'groyper') return null; var c = C.canon;
    return { G: c.body, g: shade(c.body, 0.76), h: shade(c.body, 1.25), F: shade(c.body, 1.25), D: shade(c.body, 0.6), d: shade(c.body, 0.46), L: c.accent, l: shade(c.accent, 0.72), c: c.belly, C: shade(c.belly, 0.76) }; }
  /* ASPIE AS A HYBRID ROOT (gated by ACTIVATE_ASPIE_BLOCK): canon honey hair (body), blue tee (accent), peach skin (belly). As SHAPE: AspieSprite recoloured
   * (hair <- body, tee <- accent; skin, eyes, shorts and sneakers keep hers). As COLOUR: her canon recolours the shape parent. As FEATURE: her messy hair (top)
   * or sleepy eyes (HYBRID_PARTS_FIX.aspie). */
  var AS_SP = { id: 'aspie', label: 'Aspie', canon: { body: '#c98f3a', accent: '#2463e8', belly: '#fbe6cb' } };
  function asSprite() { return typeof AspieSprite !== 'undefined' ? AspieSprite : (typeof window !== 'undefined' ? window.AspieSprite : null); }
  function asPal(C, shade) { if (!C || C.id === 'aspie') return null; var c = C.canon;
    return { H: c.body, h: shade(c.body, 0.72), O: shade(c.body, 1.25), B: c.accent, b: shade(c.accent, 0.72), D: shade(c.accent, 0.45), d: shade(c.accent, 0.32) }; }
  var DJ_SP = { id: 'djpepe', label: 'DJ Pepe', canon: { body: '#4f9a34', accent: '#d82028', belly: '#6cb84a' } };
  function djSprite() { return typeof DjPepeSprite !== 'undefined' ? DjPepeSprite : (typeof window !== 'undefined' ? window.DjPepeSprite : null); }
  function djPal(C, shade) { if (!C || C.id === 'djpepe') return null; var c = C.canon;
    return { G: c.body, g: shade(c.body, 0.78), h: shade(c.body, 1.12), L: c.accent, l: shade(c.accent, 0.72), B: shade(c.accent, 0.55), b: shade(c.accent, 0.7) }; /* skin/lips/beard take colour parent; tee/chain/B stay */ }
  /* VIKING AS A HYBRID ROOT (viking-1of1, inert until ACTIVATE_VIKING_BLOCK): canon fjord-blue tunic body, ginger-beard accent, steel belly. As SHAPE: VikingSprite
   * recoloured (skin <- body, beard <- accent, tunic <- belly; helmet, horns, shield, fur keep his own colours). As COLOUR: his canon recolours the shape parent.
   * As FEATURE: the horned helmet (head) or braided beard (mouth), HYBRID_PARTS.viking. */
  var VIK_SP = { id: 'viking', label: 'Viking', canon: { body: '#3580a8', accent: '#cc5a1e', belly: '#9aa6b4' } };
  function vikSprite() { return typeof VikingSprite !== 'undefined' ? VikingSprite : (typeof window !== 'undefined' ? window.VikingSprite : null); }
  function vikPal(C, shade) { if (!C || C.id === 'viking') return null; var c = C.canon;
    return { S: c.body, s: shade(c.body, 0.78), k: shade(c.body, 1.2), B: vkBrd(c, shade), b: shade(vkBrd(c, shade), 0.68), c: shade(vkBrd(c, shade), 1.2), T: vkTun(c, shade), t: shade(vkTun(c, shade), 0.7) }; }
  /* beard takes the colour parent's accent; an accent close to his own ginger (#cc5a1e) is deepened so the blend still reads as that parent */
  function vkBrd(c, shade) { var v = [1, 3, 5].map(function (i) { return parseInt(c.accent.slice(i, i + 2), 16); }); return Math.abs(v[0] - 204) + Math.abs(v[1] - 90) + Math.abs(v[2] - 30) < 90 ? shade(c.accent, 0.62) : c.accent; }
  /* tunic takes the colour parent's belly, or a darker body tone when that belly is near-white (no near-white fills) */
  function vkTun(c, shade) { var v = [1, 3, 5].map(function (i) { return parseInt(c.belly.slice(i, i + 2), 16); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] > 200 ? shade(c.body, 0.8) : c.belly; }
  function ftSprite() { return typeof FuntrumpSprite !== 'undefined' ? FuntrumpSprite : (typeof window !== 'undefined' ? window.FuntrumpSprite : null); }
  function ftPal(C, shade) { if (!C || C.id === 'funtrump') return null; var c = C.canon;
    return { O: c.body, t: shade(c.body, 1.08), i: shade(c.body, 0.82), z: shade(c.body, 0.72), N: shade(c.accent, 0.45), v: shade(c.accent, 0.32), B: c.accent,
      '2': shade(c.belly, 0.6), '3': shade(c.belly, 0.8), '4': c.belly, '5': shade(c.belly, 1.15) }; }
  function renderRoot(art, o, pal) { if (art.species === 'orangedragon' && drSprite()) { var dr0 = drSprite().render(o.stage == null ? 3 : o.stage, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#1b2430'), {}, { pal: pal || null }); return { width: 32, height: 32, data: new Uint8ClampedArray(dr0.data) }; }
    if (art.species === 'viking' && vikSprite()) { var vst = o.stage == null ? 3 : o.stage;
      var vr0 = vikSprite().render(vst, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#1b2430'), {}, { pal: pal || null }); return { width: 32, height: 32, data: new Uint8ClampedArray(vr0.data) }; }
    if (art.species === 'rabbit' && wrSprite()) { var rst0 = o.stage == null ? 3 : o.stage; /* THE WHITE RABBIT (PREVIEW) */
      var rr0 = wrSprite().render(rst0, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#2a3a2e'), {}, { pal: pal || null }); return { width: 32, height: 32, data: new Uint8ClampedArray(rr0.data) }; }
    if (art.species === 'aspie' && asSprite()) { var ast0 = o.stage == null ? 3 : o.stage; /* ASPIE */
      var ar0 = asSprite().render(ast0, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#2a3a2e'), {}, { pal: pal || null }); return { width: 32, height: 32, data: new Uint8ClampedArray(ar0.data) }; }
    if (art.species === 'groyper' && gpSprite()) { var gst0 = o.stage == null ? 3 : o.stage; /* GROYPER (PREVIEW) */
      var gr0 = gpSprite().render(gst0, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#2a3a2e'), {}, { pal: pal || null }); return { width: 32, height: 32, data: new Uint8ClampedArray(gr0.data) }; }
    if (art.species === 'djpepe' && djSprite()) { var dst0 = o.stage == null ? 3 : o.stage;
      var drj = djSprite().render(dst0, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#2a3a2e'), {}, { pal: pal || null }); return { width: 32, height: 32, data: new Uint8ClampedArray(drj.data) }; }
    if (art.species === 'homer' && hpSprite()) { var hst = o.stage == null ? 3 : o.stage;
      var hr0 = hpSprite().render(hst, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#2a3a2e'), {}, { pal: pal || null }); return { width: 32, height: 32, data: new Uint8ClampedArray(hr0.data) }; }
    if (art.species === 'funtrump' && ftSprite()) { var fst = o.stage == null ? 3 : o.stage;
      var fr0 = ftSprite().render(fst, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#1f2a44'), {}, { pal: pal || null }); return { width: 32, height: 32, data: new Uint8ClampedArray(fr0.data) }; }
    if (art.species === 'wizard' && wizSprite()) return renderWizRoot(art, o, pal); if (art.species !== 'kek' || !kekSprite()) return PetCore.render(art, o); var st = o.stage == null ? 3 : o.stage;
    var r = kekSprite().render(st, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#2a3a2e'), {}, { pal: pal || null });
    return { width: 32, height: 32, data: new Uint8ClampedArray(r.data) }; }
  /** kekAccent(px, kS, sil): trims a Kek feature (nemes top / lappets) to a small accent: drops pixels enclosed by the body on the same row
   * (holes inside the shape), keeps only pixels within 2 px of the body edge, and at most KEK_FEAT_MAX of them (nearest to the body first). */
  var KEK_FEAT_MAX = 14;
  function kekAccent(px, kS, sil) { var inS = function (x, y) { return x >= 0 && y >= 0 && x < 32 && y < 32 && sil(kS, (y * 32 + x) * 4); };
    var d = function (j) { var x = j & 31, y = j >> 5, m = 9; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) if (inS(x + dx, y + dy)) m = Math.min(m, Math.abs(dx) + Math.abs(dy)); return m; };
    var enclosed = function (j) { var x = j & 31, y = j >> 5, L = false, R = false; for (var a = 0; a < x; a++) if (inS(a, y)) L = true; for (var c = x + 1; c < 32; c++) if (inS(c, y)) R = true; return L && R; };
    return px.filter(function (j) { return !enclosed(j) && d(j) <= 2; }).sort(function (a, b) { return d(a) - d(b) || a - b; }).slice(0, KEK_FEAT_MAX); }
  var JP_SP = { id: 'jacksonpepe', label: 'Old Hickory Pepe', canon: { body: '#4f8a3a', accent: '#eeeee6', belly: '#b8561e' } };
  function csSprite() { return typeof ContestSprite !== 'undefined' ? ContestSprite : (typeof window !== 'undefined' ? window.ContestSprite : null); }
  var DR_SP = { id: 'orangedragon', label: 'Orange Dragon', canon: { body: '#f07a1e', accent: '#8a3608', belly: '#f6e2b0' } };
  function drSprite() { return typeof DragonSprite !== 'undefined' ? DragonSprite : (typeof window !== 'undefined' ? window.DragonSprite : null); }
  function speciesObj(id) { if (id === 'aspie') return AS_SP; if(id==='djpepe')return DJ_SP; if (id === 'jacksonpepe') return JP_SP; if (id === 'orangedragon') return DR_SP; if (id === 'viking') return VIK_SP; if (id === 'rabbit') return WR_SP; if (id === 'groyper') return GP_SP; if (id === 'homer') return HP_SP; if (id === 'funtrump') return FT_SP; if (id === 'kek') return KEK_SP; if (id === 'wizard') return WIZ_SP; return PetCore.SPECIES.filter(function (x) { return x.id === id; })[0]; }
  /* WIZARD AS A HYBRID ROOT (wizard-hybrids branch). The player Wizard is drawn by WizardSprite (not a PetCore map), so hybridRender gets a
   * pseudo species WIZ_SP (canon = the blue player palette: robe body, gold-star accent, white-beard belly) and renderRoot() draws either kind.
   * Wizard as SHAPE: the WizardSprite body (hatless, grey hair; the Wizard Hat is never worn by hybrids) with robe/hat tones from the colour
   * parent's body and beard/hair from its belly. Wizard as COLOUR: its canon recolours the shape parent. Wizard as FEATURE: hair tuft (head) or
   * the staff + ₿ orb / sleeve (side), picked by the same connected-pixel rule as every hybrid. Same 32x32 frame, 4 frames, ink outline, badge. */
  var WIZ_SP = { id: 'wizard', label: 'Bitcoin Wizard', canon: { body: '#2f6fe0', accent: '#ffd23f', belly: '#e6e6ee' } };
  function wizSprite() { return typeof WizardSprite !== 'undefined' ? WizardSprite : (typeof window !== 'undefined' ? window.WizardSprite : null); }
    function wizPal(C, shade) { var c = C.canon; if (C.id === 'wizard') return {};
    return { R: c.body, B: c.body, r: shade(c.body, 0.7), b: shade(c.body, 0.7), h: shade(c.body, 1.3), c: shade(c.body, 1.3), G: c.belly, W: c.belly, g: shade(c.belly, 0.72) }; }
  /** renderRoot(art, o, pal): one root's frame. 'wizard' -> WizardSprite (solid bg = art.bgColor, or #ff00ff for key renders); others PetCore.render. */
  function renderWizRoot(art, o, pal) { var WS = wizSprite(), st = o.stage == null ? 3 : o.stage;
    var r = WS.render(st, o.frame || 0, art.background === 'solid' && art.bgColor === '#ff00ff' ? '#ff00ff' : (art.bgColor || '#2a3a2e'), o.wizGear || {}, { pal: pal || {} });
    return { width: 32, height: 32, data: new Uint8ClampedArray(r.data) }; }
  /** hybridRender(art, opts): PetCore.render for a hybrid (art.hybrid = plan). Split-colour egg at stage 0; a small hybrid badge on every frame. */
  /** hybridRender(art, opts): PetCore.render for a hybrid (art.hybrid = plan). Split-colour egg at stage 0; a small hybrid badge on every frame.
   * 3-way plans take the signature feature from plan.featSp (2-way: from the colour parent). Cleanup 2026-10-16: a Nakamoto body takes the colour
   * parent's skin/hair (no grey hood, each blend distinct); Mumu bodies take the colour parent's belly on the blaze/snout and Pepe bodies its accent
   * on the lips (so Pepe- and Mumu-bodied blends read apart); laser beams stop at the sprite edge; side features keep only pixels connected to the
   * body; the badge moves to the top-left corner when a crest fills the top-right. */
  function hybridRender(art, opts) {
    var h = art.hybrid, S = speciesObj(h.shape), C = speciesObj(h.color), F = speciesObj(h.featSp || h.color), o = Object.assign({}, opts || {}), img;
    var shapeArt = Object.assign({}, art, { species: h.shape }), colArt = Object.assign({}, art, { species: h.color }), featArt = Object.assign({}, art, { species: F.id });
    var hx = function (c3) { return [parseInt(c3.slice(1, 3), 16), parseInt(c3.slice(3, 5), 16), parseInt(c3.slice(5, 7), 16)]; };
    var shade = function (c3, k) { var v = hx(c3); return '#' + v.map(function (n) { var m = Math.max(0, Math.min(255, Math.round(n * k))); return (m < 16 ? '0' : '') + m.toString(16); }).join(''); };
    var kp = S.id === 'aspie' ? asPal(C, shade) : S.id === 'viking' ? vikPal(C, shade) : S.id === 'djpepe' ? djPal(C, shade) : S.id === 'rabbit' ? wrPal(C, shade) : S.id === 'groyper' ? gpPal(C, shade) : S.id === 'homer' ? hpPal(C, shade) : S.id === 'funtrump' ? ftPal(C, shade) : S.id === 'kek' ? kekPal(C, shade) : S.id === 'wizard' ? wizPal(C, shade) : null; /* Wizard body (wizard-hybrids): recolour by palette key */
    function withColours(fn) { if (S.id === 'wizard') return fn(); var keep = S.canon, kc = S.colors, cc = C.canon; S.canon = cc;
      if (S.id === 'nakamoto' && kc) S.colors = Object.assign({}, kc, { '3': cc.body, '4': shade(cc.body, 0.78), '1': shade(cc.accent, 0.8), '2': shade(cc.accent, 1.15), '5': cc.accent, '8': shade(cc.accent, 0.65), '9': cc.belly });
      if (S.id === 'mumu' && kc) S.colors = Object.assign({}, kc, { '2': shade(cc.belly, 1.05), '3': cc.belly, '4': shade(cc.belly, 1.15) });
      if (S.id === 'pepe' && C.id !== 'pepe') S.canon = Object.assign({}, cc, { belly: cc.accent });
      try { return fn(); } finally { S.canon = keep; S.colors = kc; } }
    if ((o.stage == null ? 3 : o.stage) === 0) { var L = renderRoot(shapeArt, o, kp), Rt = renderRoot(colArt, o); img = { width: 32, height: 32, data: new Uint8ClampedArray(L.data) };
      for (var y = 0; y < 32; y++) for (var x = 16; x < 32; x++) for (var c = 0; c < 4; c++) img.data[(y * 32 + x) * 4 + c] = Rt.data[(y * 32 + x) * 4 + c];
    } else {
      var calm = PetCore.EYES[0].id, laser = h.eyes === 'laser';
      shapeArt.eyes = h.eyes; img = withColours(function () { return renderRoot(shapeArt, o, kp); });
      /* Wizard-body gear on top (Oct 22 2026, owner rule: community pets always work with gear): the Wizard sprite draws worn gear INSIDE the body render,
       * so traded parts pasted later (Bobo ears, Snibby claws, Wojak/Peepo eyes, Nakamoto glasses) used to cover hats, held pieces, back pieces and face
       * pieces. Remember the gear pixels here and paint them back after the parts, like gear on every other hybrid body. Display only. */
      var wgPx = null; if (S.id === 'wizard' && o.wizGear && Object.keys(o.wizGear).length && h.parts && h.parts.length) { var g0 = withColours(function () { return renderRoot(shapeArt, Object.assign({}, o, { wizGear: {} }), kp); }); wgPx = [];
        for (var gq = 0; gq < 1024; gq++) { var gi = gq * 4; if (img.data[gi] !== g0.data[gi] || img.data[gi + 1] !== g0.data[gi + 1] || img.data[gi + 2] !== g0.data[gi + 2] || img.data[gi + 3] !== g0.data[gi + 3]) wgPx.push(gq, img.data[gi], img.data[gi + 1], img.data[gi + 2], img.data[gi + 3]); } }
      var key = function (a2) { return Object.assign({}, a2, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }); };
      var kS = withColours(function () { return renderRoot(key(Object.assign({}, shapeArt, { eyes: calm })), o, kp); }), kF = renderRoot(key(Object.assign({}, featArt, { eyes: calm })), Object.assign({}, o, { wizGear: {} }));
      var sil = function (k, i) { return !(k.data[i] === 255 && k.data[i + 1] === 0 && k.data[i + 2] === 255); }, top = 32, x0 = 32, x1 = -1;
      if (laser) { var base = withColours(function () { return renderRoot(Object.assign({}, shapeArt, { eyes: calm }), o, kp); }); // clip beams to the body
        for (var q0 = 0; q0 < 1024; q0++) if (!sil(kS, q0 * 4)) for (var c1 = 0; c1 < 4; c1++) img.data[q0 * 4 + c1] = base.data[q0 * 4 + c1]; }
      for (var i = 0; i < 1024; i++) if (sil(kS, i * 4)) { top = Math.min(top, i >> 5); x0 = Math.min(x0, i & 31); x1 = Math.max(x1, i & 31); }
      var pick = function (feat) { var out = []; for (var j = 0; j < 1024; j++) { var yy = j >> 5, xx = j & 31; if (!sil(kF, j * 4) || sil(kS, j * 4)) continue;
        if (feat === 'head' ? yy < top : (yy >= top + 8 && (xx < x0 || xx > x1))) out.push(j); }
        /* ear fix (2026-10-14): ears + head outline always come from the SHAPE parent; a head crest is kept only where it grows out of the shape.
         * Side fix (2026-10-16): side features likewise keep only pixels connected (4-way) to the body, so no stray/floating pixels. */
        var on = {}, keep = {}, qq = []; out.forEach(function (j) { on[j] = 1; });
        var touches = function (j) { var xx = j & 31; return (feat === 'head' ? [j + 32] : [j + 32, j - 32, xx > 0 ? j - 1 : -1, xx < 31 ? j + 1 : -1]).some(function (n) { return n >= 0 && n < 1024 && sil(kS, n * 4); }); };
        out.forEach(function (j) { if (touches(j)) { keep[j] = 1; qq.push(j); } });
        while (qq.length) { var c0 = qq.pop(); [c0 - 1, c0 + 1, c0 - 32, c0 + 32].forEach(function (n) { if (on[n] && !keep[n] && Math.abs((n & 31) - (c0 & 31)) <= 1) { keep[n] = 1; qq.push(n); } }); }
        return out.filter(function (j) { return keep[j]; }); };
      var noFeat = (h.parts && h.parts.length) || (Array.isArray(h.parts) && h.shape !== 'dodo') || (F.id === 'wizard' && S.id !== 'wizard'); /* Oct 22 (owner, gray leftover): a v2 plan whose donor gave NO part (e.g. KEVIN hair excluded on Pepe/Peepo) gets no old copied feature either (it pasted KEVIN's gray hair crest between Pepe's/Peepo's eye domes) */ /* breeding v2: traded parts replace the old copied feature; a Wizard feature parent gives a staff instead */
      var px = noFeat ? [] : pick(h.feature); if (!noFeat && px.length < 3) px = pick(h.feature === 'head' ? 'side' : 'head');
      if (F.id === 'kek' || F.id === 'funtrump' || F.id === 'homer' || F.id === 'rabbit' || F.id === 'groyper' || F.id === 'aspie' || F.id === 'viking') px = kekAccent(px, kS, sil); /* Kek feature = a small accent like other species (no stripes over the body) */
      px.forEach(function (j) { for (var c2 = 0; c2 < 3; c2++) img.data[j * 4 + c2] = kF.data[j * 4 + c2]; });
      if (F.id === 'wizard' && S.id !== 'wizard') px = wizStaff(img, kS, sil, o, x0, x1);
      /* a worn core crown/headband (drawn inside the body render) replaces a traded Wizard hat part, otherwise the hat covered it (Oct 22 2026, display only) */
      var hp = h; if (h.parts && h.parts.length && o.gearOverride && (o.gearOverride.crown || o.gearOverride.band) && h.parts.some(function (q) { return q.sp === 'wizard' && q.part === 'hat'; })) hp = Object.assign({}, h, { parts: h.parts.filter(function (q) { return !(q.sp === 'wizard' && q.part === 'hat'); }) });
      hp = wrEarsFor(hp); /* WHITE RABBIT ears for earless partners (owner Nov 4 2026, display only) */
      if (hp.parts && hp.parts.length) px = px.concat(applyParts(img, kS, hp, o, art, px)); /* breeding v2: traded body parts (only plans bred at/after the gate have parts) */
      if (wgPx) for (var gk = 0; gk < wgPx.length; gk += 5) { var gj = wgPx[gk] * 4; img.data[gj] = wgPx[gk + 1]; img.data[gj + 1] = wgPx[gk + 2]; img.data[gj + 2] = wgPx[gk + 3]; img.data[gj + 3] = wgPx[gk + 4]; }
      var fitMoved = false; (function frameFit() { /* hybrid fit (owner Oct 25 12:46 AM CT 'everything in all hybrids must fit'): a sprite touching the top edge (FunTrump hair at Elder/Mythic) moves down so it sits inside the frame. Display only. */
        var pxOn = {}; px.forEach(function (j) { pxOn[j] = 1; }); var core = function (j) { return sil(kS, j * 4) || pxOn[j]; }, mask = new Array(1024);
        for (var j = 0; j < 1024; j++) { var x = j & 31; mask[j] = core(j) || [j - 1, j + 1, j - 32, j + 32].some(function (n) { return n >= 0 && n < 1024 && Math.abs((n & 31) - x) <= 1 && core(n); }); }
        var tR = 32; for (j = 0; j < 1024; j++) if (mask[j]) { tR = j >> 5; break; } if (tR >= 1) return; fitMoved = true; var d = 1 - tR, src = new Uint8ClampedArray(img.data);
        var bgRow = function (y, x) { for (var r = 0; r < 32; r++) for (var sx = -1; sx <= 1; sx += 2) { var xx = x + sx * r; if (xx >= 0 && xx < 32 && !mask[y * 32 + xx]) return y * 32 + xx; } return y * 32 + x; };
        for (var y = 0; y < 32; y++) for (x = 0; x < 32; x++) { var t = y * 32 + x, sY = y - d, sj = sY >= 0 ? sY * 32 + x : -1, from = sj >= 0 && mask[sj] ? sj : (mask[t] ? bgRow(y, x) : t);
          for (var c = 0; c < 4; c++) img.data[t * 4 + c] = src[from * 4 + c]; } })();
      var busy = 0; for (var by = 0; by < 6; by++) for (var bx = 26; bx < 32; bx++) { var bj = by * 32 + bx; if (sil(kS, bj * 4) || px.indexOf(bj) >= 0) busy++; }
      var left = false; void busy; /* owner Oct 25 1:06 AM CT: the mark is always top-right, drawn over the art on a small dark backing, never switching sides */
    }
    var mark = [[29, 0, '#1a1020'], [28, 1, '#1a1020'], [30, 1, '#1a1020'], [27, 2, '#1a1020'], [31, 2, '#1a1020'], [28, 2, S.canon.body], [29, 1, S.canon.body], [29, 2, '#ffc93c'], [30, 2, C.canon.body], [29, 3, C.canon.body], [28, 3, '#1a1020'], [30, 3, '#1a1020'], [29, 4, '#1a1020']];
    if (h.featSp) mark.push([30, 3, F.canon.body], [28, 3, F.canon.body]);
    for (var mby = 0; mby < 5; mby++) for (var mbx = 27; mbx < 32; mbx++) { if (Math.abs(mbx - 29) + Math.abs(mby - 2) > 3) continue; var mk = (mby * 32 + mbx) * 4; img.data[mk] = 26; img.data[mk + 1] = 16; img.data[mk + 2] = 32; img.data[mk + 3] = 255; } /* dark backing behind the mark */
    mark.forEach(function (q) { var v = hx(q[2]), qx = left ? q[0] - 27 : q[0], k3 = (q[1] * 32 + qx) * 4; img.data[k3] = v[0]; img.data[k3 + 1] = v[1]; img.data[k3 + 2] = v[2]; img.data[k3 + 3] = 255; });
    return img;
  }
  /* Wizard signature feature on another body (both 'head' and 'side' plans): his staff + ₿ orb (wand for a Hatchling), lifted from the WizardSprite
   * grid (cells right of his robe in staff/orb/gold keys) and stood next to the shape's body (right side, or left if the body fills the right edge),
   * bottom on the same ground row, ink outline added, never over the body. Returns the painted pixel indexes (badge placement uses them). */
  function wizStaff(img, kS, sil, o, x0, x1) { var WS = wizSprite(); if (!WS || !WS.draw) return []; var st = o.stage == null ? 3 : o.stage, g = WS.draw(st, o.frame || 0, {}), P = WS.PAL, cells = [], mx = 32, MX = -1;
    var ok = { L: 1, l: 1, O: 1, o: 1, w: 1, y: 1 };
    for (var y = 0; y < 32; y++) for (var x = 22; x < 32; x++) { var k = g[y] && g[y][x]; if (k && ok[k] && (k !== 'y' || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { var q = g[y + d[1]] && g[y + d[1]][x + d[0]]; return q === 'O' || q === 'L' || q === 'l'; }))) { cells.push([x, y, P[k] || k]); mx = Math.min(mx, x); MX = Math.max(MX, x); } }
    if (!cells.length) return []; var wdt = MX - mx + 1, dx = x1 + 2 + wdt <= 31 || 30 - x1 >= x0 - 1 ? x1 + 2 - mx : x0 - 2 - MX; /* right side unless the left has more room */ var out = [], put = {};
    cells.forEach(function (c) { var X = c[0] + dx, Y = c[1]; if (X < 0 || X > 31) return; var j = Y * 32 + X; if (sil(kS, j * 4)) return; put[j] = c[2]; });
    var hx = function (c3) { return [parseInt(c3.slice(1, 3), 16), parseInt(c3.slice(3, 5), 16), parseInt(c3.slice(5, 7), 16)]; };
    Object.keys(put).forEach(function (j) { j = +j; var v = hx(put[j]); img.data[j * 4] = v[0]; img.data[j * 4 + 1] = v[1]; img.data[j * 4 + 2] = v[2]; out.push(j); });
    Object.keys(put).forEach(function (j) { j = +j; [j - 1, j + 1, j - 32, j + 32].forEach(function (n) { if (n < 0 || n > 1023 || put[n] || Math.abs((n & 31) - (j & 31)) > 1 || sil(kS, n * 4)) return;
      if ((n >> 5) > 28) return; img.data[n * 4] = 0x1a; img.data[n * 4 + 1] = 0x10; img.data[n * 4 + 2] = 0x20; }); });
    return out; }
  function hybridFrames(art, opts) { var fr = []; for (var f = 0; f < 4; f++) fr.push(hybridRender(art, Object.assign({}, opts, { frame: f }))); return fr; }
  /** castHybrids(w): one Cast entry per hybrid pair that exists in the state (Cast "Hybrids" tab). */
  function castHybrids(w) { var seen = {}, out = []; (w && w.pets || []).forEach(function (p) { if (!isHybrid(p.species) || seen[p.species]) return; seen[p.species] = 1;
      var r = hybridRoots(p.species), plan = hybridPlan(sha('cast:' + p.species), p.species);
      /* builds: one plan per possible body shape (each root as the body; colours/feature from the others), for the Cast tab */
      var builds = r.map(function (sh, i) { var rest = r.filter(function (x, j) { return j !== i; }); return Object.assign({}, plan, { shape: sh, color: rest[0], featSp: rest.length > 1 ? rest[1] : undefined }); });
      out.push({ key: p.species, name: hybridName(p.species), a: r[0], b: r[1], c: r[2], roots: r, plan: plan, builds: builds }); }); return out; }
  /** breedChild(hex, A, B) -> { species, tier, stats } (pure: used by replay and by the odds test). */
  function breedChild(hex, A, B, blk) {
    var R = stream('XCPETS:v2:breed:' + hex), species = R() % 2 ? B.species : A.species, lo = Math.min(A.tier, B.tier), hi = Math.max(A.tier, B.tier), roll = R() % 10000;
    var tier = roll < RARITY_UP_10K ? Math.min(3, hi + 1) : roll < RARITY_UP_10K + RARITY_HIGH_10K ? hi : lo, stats = {};
    Object.keys(A.stats).forEach(function (k) { stats[k] = Math.max(1, Math.round((A.stats[k] + B.stats[k]) / 2) + (R() % 5) - 2); });
    // hybrids: extra draws from the SAME stream, after the purebred draws (so purebred-only pairs give exactly the same results as before)
    if (isHybrid(A.species) || isHybrid(B.species) || A.species !== B.species) species = hybridSpecies(R, A.species, B.species, species, blk);
    if (isHybrid(species)) {
      var up = R() % 10000; tier = up < HYBRID_RARITY_UP_10K ? Math.min(3, hi + 1) : hi;
      var best = function (P) { return Object.keys(P.stats).reduce(function (m, k) { return P.stats[k] > P.stats[m] ? k : m; }, Object.keys(P.stats)[0]); };
      var ka = best(A), kb = best(B); stats[ka] = A.stats[ka]; stats[kb] = Math.max(kb === ka ? stats[kb] : 0, B.stats[kb]);
      return { species: species, tier: tier, stats: stats, hybrid: true, best: [ka, kb] };
    }
    return { species: species, tier: tier, stats: stats };
  }
  /* ===== BREEDING V2 extras (all from ACTIVATE_BREEDING_V2_BLOCK, each on its OWN stream keyed by the breed hash) =====================
   * TWINS        1 in 50 (2%): stream 'XCPETS:v2:twins:' + hash. One breed burn (690 per side, counts as ONE of the 6 breeds and one cooldown)
   *              yields a second egg = the next pet id, rolled exactly like a normal child from the hash of (block hash + tx + ':twin').
   * MUTATION     1 in 100 (1%): stream 'XCPETS:v2:mutation:' + hash. Half 'palette' (hue-shifted colours), half 'glitch' (scanline shift + RGB split).
   * HIDDEN TRAIT stream 'XCPETS:v2:hidden:' + hash. A child of a carrier parent inherits the trait 50% of the time; it SHOWS only if that parent
   *              did not show it (so it skips a generation); a child with no carrier parent becomes a fresh, hidden carrier 1 in 20 (5%).
   *              Traits: frosted tips / shadow socks (star freckles removed Oct 21 2026).
   * LEGENDARY MIX Legendary x Legendary hybrid child: 1 in 4 (25%) gets a third species' look (feature + one signature part) from stream
   *              'XCPETS:v2:legmix:' + hash. Looks only; species/name/stats unchanged.
   * INBREEDING GUARD parent x child and siblings (any shared parent) can't breed (kinWhy).  GENERATION (genOf) + BADGES (breederBadges) are display only. */
  var TWIN_1_IN = 50, MUTATION_1_IN = 100, HIDDEN_FRESH_1_IN = 20, LEGMIX_1_IN = 4;
  var HIDDEN_TRAITS = [{ id: 'frost', label: 'Frosted tips' }, { id: 'socks', label: 'Shadow socks' }, { id: 'oddeyes', label: 'Odd eyes' }]; /* Star freckles removed (Oct 21 2026 11:26 PM CT); Odd eyes added as the third (owner Oct 22 2026 12:29 AM CT): fresh carriers a third each */
  var ODD_EYE_COLOURS = [{ id: 'gold', rgb: [255, 200, 0] }, { id: 'ice', rgb: [90, 210, 255] }, { id: 'toxic', rgb: [80, 255, 40] }, { id: 'magenta', rgb: [255, 40, 200] }];
  /* ODD_EYE_SPOTS (owner Oct 22 2026 ~12:45 AM CT): hand-placed eyes for the Odd eyes throwback, per species and stage (1 Hatchling .. 5 Mythic).
   * Each entry is [left eye, right eye] = [x, y, 'rows'] on the bare sprite at frame 0 (32x32): 'o' = odd colour, 'p' = darker pupil, 'g' = white glint, '.' = untouched.
   * Dodo has one eye (both entries the same). Frames are matched by a vertical shift of the body; if the spot does not sit on eye pixels (e.g. a hybrid face), the automatic finder is used. */
  var ODD_EYE_SPOTS = {
    pepe: { 1: [[10, 18, 'ooop/.ooo'], [17, 18, 'oop/ooo']], 2: [[8, 15, '.ooop/oooop/.oooo'], [16, 15, 'ooopp/ooopp/.oooo']], 3: [[8, 14, 'ppppp/.oooo'], [17, 14, 'ppppp/.oooo']], 4: [[7, 13, '.oooo/o....o'], [17, 13, '.oooo/o....o']], 5: [[7, 12, 'oooopp/oooopp/.ooooo'], [17, 12, 'oooopp/oooopp/.ooooo']] },
    wojak: { 1: [[13, 18, 'oo/go'], [16, 18, 'oo/go']], 2: [[14, 16, 'go/oo/oo/oo'], [18, 16, 'go./ooo/ooo/.oo']], 3: [[13, 15, 'ooo/goo/goo'], [19, 15, 'oo/go/go']], 4: [[13, 14, 'ooo/goo/goo'], [19, 14, 'ooo/goo/goo']], 5: [[13, 12, 'ooo/pp.'], [19, 12, 'oo/pp']] },
    chud: { 1: [[12, 19, 'gpo/ooo'], [17, 19, 'gpo/ooo']], 2: [[14, 18, 'poo/poo'], [18, 18, 'opo/opo']], 3: [[13, 16, 'ooo/opo'], [19, 16, 'ooo/opo']], 4: [[13, 15, 'opo/opo'], [19, 15, 'opo/opo']], 5: [[13, 15, 'ooo/opo'], [19, 15, 'ooo/opo']] },
    bobo: { 1: [[11, 18, 'oopp/ooop'], [17, 18, 'oopp/ooop']], 2: [[9, 16, 'ooopp/ooopp/.ooo'], [17, 16, 'ooopp/ooopp/.ooo']], 3: [[9, 14, 'ooopp/ooopp/.ooo'], [18, 14, 'ooopp/ooopp/.ooo']], 4: [[8, 13, 'oooopp/oooopp/.oooo'], [18, 13, 'oooopp/oooopp/.oooo']], 5: [[8, 13, 'oooopp/oooopp/.oooo'], [18, 13, 'oooopp/oooopp/.oooo']] },
    mumu: { 1: [[11, 18, 'ooo/goo'], [17, 18, 'ooo/goo']], 2: [[10, 16, 'oooo/goo'], [17, 16, 'oooo/.goo']], 3: [[10, 14, 'gooo/ooo'], [18, 14, 'gooo/.ooo']], 4: [[9, 13, 'oooo/oopp'], [19, 13, 'oooo/oopp']], 5: [[9, 13, 'oooo/oopp'], [19, 13, 'oooo/oopp']] },
    snibby: { 1: [[12, 15, 'p/o/p'], [18, 15, 'p/o/p']], 2: [[11, 13, 'o/o/p'], [19, 13, 'o/o/p']], 3: [[10, 11, 'oo/op/op'], [20, 11, 'o/p/p']], 4: [[10, 10, 'op/op'], [20, 10, 'po/po']], 5: [[10, 9, 'oo/op/op'], [20, 9, 'oo/po/po']] },
    dodo: { 1: [[17, 15, 'opo/opo'], [17, 15, 'opo/opo']], 2: [[17, 12, '.opo/oopo/oopo'], [17, 12, '.opo/oopo/oopo']], 3: [[17, 10, 'oopo/oopo/oopo'], [17, 10, 'oopo/oopo/oopo']], 4: [[18, 9, 'oopo/oopo'], [18, 9, 'oopo/oopo']], 5: [[18, 8, 'oopo/oopo/oopo'], [18, 8, 'oopo/oopo/oopo']] },
    kevin: { 1: [[13, 18, 'oo/go'], [17, 18, 'oo/og']], 2: [[13, 15, 'oo/o.'], [16, 15, 'oo/.o']], 3: [[12, 13, 'ooo/ooo'], [17, 13, 'ooo/ooo']], 4: [[12, 13, 'ooo'], [17, 13, 'ooo']], 5: [[12, 12, 'ooo/ooo'], [17, 12, 'ooo/ooo']] },
    peepo: { 1: [[12, 17, 'ooop/ooop/.ooo'], [17, 17, 'oooo/ooop/.oooo']], 2: [[11, 15, 'ooopp/ooooo/.oooo'], [18, 15, 'ooopp/oooooo/.oooo']], 3: [[10, 13, 'oooopp/oooppp/.oooo'], [18, 13, 'oooopp/oooppp/.oooo']], 4: [[10, 11, 'oooopp/oooppp/oooooo/.oooo'], [18, 11, 'ooooopp/ooooppp/ooooooo/.ooooo']], 5: [[10, 10, 'ooooo/oooopp/oooppp/oooooo/.oooo'], [18, 10, 'oooooo/ooooopp/ooooppp/ooooooo/.ooooo']] },
    sarutobi: { 1: [[13, 17, 'go/oo/oo'], [17, 17, 'go/oo/oo']], 2: [[12, 14, '.o./.o./goo/ooo/ooo/.o.'], [17, 14, '.o./.o./goo/ooo/ooo/.o.']], 3: [[11, 13, '.oo/goo/ooo/ooo/.oo'], [17, 13, 'oo./goo/ooo/ooo/oo.']], 4: [[11, 12, '.oo/goo/ooo/ooo/.oo'], [18, 12, 'oo./goo/ooo/ooo/oo.']], 5: [[11, 12, '.oo/goo/ooo/ooo/.oo'], [18, 12, 'oo./goo/ooo/ooo/oo.']] },
    doge: { 1: [[10, 18, 'goo/goo'], [15, 18, 'oo./goo']], 2: [[9, 16, 'goo/ggo'], [14, 16, 'gooo/ggoo']], 3: [[8, 13, 'ooo/ooo/goo'], [14, 13, 'goo/goo/goo']], 4: [[7, 13, 'gooo/ggoo'], [14, 13, 'gooo/ggoo']], 5: [[7, 12, 'gooo/gooo/ggoo'], [14, 12, 'gooo/gooo/ggoo']] },
    lenny: { 1: [[13, 18, 'go/oo'], [18, 18, 'go/oo']], 2: [[11, 16, 'goo/ooo'], [18, 16, 'go./ooo']], 3: [[11, 13, 'ooo/ogo/ooo'], [19, 13, 'oo./og./.oo']], 4: [[11, 12, 'ooo/ogo/ooo'], [19, 12, 'ooo./ogo./.ooo']], 5: [[11, 12, 'ooo/ogo/ooo'], [19, 12, 'ooo./ogo./.ooo']] },
    nakamoto: { 1: [[12, 21, 'oo/po'], [17, 21, 'oo/po']], 2: [[9, 17, 'opo/.o.'], [14, 17, 'opo/.o.']], 3: [[8, 16, 'opo'], [14, 16, 'opo']], 4: [[8, 15, 'opo'], [14, 15, 'opo']], 5: [[8, 15, 'opo'], [14, 15, 'opo']] },
    kek: { 1: [[11, 21, 'oppo/.oo.'], [17, 21, 'oppo/.oo.']], 2: [[10, 19, 'ooppo/.oop'], [17, 19, 'ooppo/.oop']], 3: [[10, 17, 'ooppo/.oop'], [17, 17, 'ooppo/.oop']], 4: [[10, 16, 'ooppo/.oop'], [17, 16, 'ooppo/.oop']], 5: [[10, 16, 'ooppo/.oop'], [17, 16, 'ooppo/.oop']] },
    wizard: { 1: [[15, 17, 'o/o'], [18, 17, 'o/o']], 2: [[15, 15, 'o/o'], [18, 15, 'o/o']], 3: [[14, 12, 'o/o'], [17, 12, 'o/o']], 4: [[14, 11, 'o/o'], [17, 11, 'o/o']], 5: [[14, 11, 'o/o'], [17, 11, 'o/o']] } };
  /* PALETTE SETS (owner Oct 21 2026 11:26 PM CT: owner will choose; owner Oct 21 2026 11:40 PM CT: ALL eight used; a palette mutation picks one evenly from its own sub-stream of the parts stream): luminance mapped onto a named 4-colour ramp, dark to light */
  var PALETTE_SETS = { neon: { label: 'Neon', ramp: ['#1a0033', '#ff00cc', '#00ffea', '#fbff00'] }, pastel: { label: 'Comfy', ramp: ['#6b5b95', '#f7a8c4', '#b8e0f6', '#fff3b0'] },
    goldrush: { label: 'Bags', ramp: ['#4a2c00', '#b8860b', '#ffd700', '#fff6c2'] }, ice: { label: 'Cold Storage', ramp: ['#0b2545', '#4f9dde', '#a8e6ff', '#f4fdff'] },
    toxic: { label: 'Radioactive Kek', ramp: ['#1b3300', '#39ff14', '#b4ff00', '#f0ffb0'] }, sunset: { label: 'WAGMI Sunset', ramp: ['#3d0c45', '#e8505b', '#f9a03f', '#ffe29a'] },
    shadow: { label: 'Burn Ash', ramp: ['#0d0d12', '#2e2a3d', '#5b5470', '#9a90b5'] }, rarepepe: { label: 'Rare Pepe', ramp: ['#0f3d0f', '#3c9a2e', '#7ed957', '#d8ffb0'] } };
  function twinDraw(hex) { return stream('XCPETS:v2:twins:' + hex)() % TWIN_1_IN === 0; }
  /* TWINS ALIKE (owner Oct 31 2026 9:49 AM CT on borp-twins; Nov 1 7:36 PM CT "we should do this for all pets", branch allpets-crosses-1101, PREVIEW; null = OFF):
   * every twin pair in the game comes out nearly identical: breed twins AND jackpot / ambush twins (jackpotEgg). The twin is still rolled exactly as before
   * (twinDraw and every existing stream untouched, so twin odds and every other pet are unchanged), then takes its sibling's body: species, tier, hybrid plan +
   * parts (+ legendary mix), 1 of 1 cross body, palette / pattern / eyes, mutation, hidden trait and look fix. It keeps its own name, pet id and its own rare tier
   * roll (no extra rare tiers minted). The small differences come from ONE new stream 'XCPETS:v2:twin-alike:' + breed hash: each stat is the sibling's
   * -1 / 0 / +1, and ONE look detail differs (eyes, pattern or cheeks; never above the twin's tier, never born shades). */
  var ACTIVATE_TWIN_ALIKE_BLOCK = 974216;
  function twinAlikeOn(b) { return ACTIVATE_TWIN_ALIKE_BLOCK != null && b != null && b >= ACTIVATE_TWIN_ALIKE_BLOCK; }
  function twinAlike(kid, tw, hex) { var R = stream('XCPETS:v2:twin-alike:' + hex), cp = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }, art = cp(kid.art), own = tw.art || {};
    art.defaultName = own.defaultName; ['rareTier', 'rareSide', 'dynast'].forEach(function (k) { if (own[k] != null) art[k] = cp(own[k]); else delete art[k]; }); /* its own rare tier roll */
    tw.species = kid.species; tw.tier = kid.tier; if (kid.hybrid) tw.hybrid = art.hybrid; else delete tw.hybrid;
    var st = {}; Object.keys(kid.stats).forEach(function (k) { st[k] = Math.max(1, kid.stats[k] + (R() % 3) - 1); }); tw.stats = st; art.baseStats = Object.assign({}, st);
    ['mutation', 'hidden', 'shows', 'oddEye', 'breedBonus', 'traitCap', 'lookFix'].forEach(function (k) { if (kid[k] != null) tw[k] = cp(kid[k]); else delete tw[k]; });
    var kinds = ['eyes', 'pattern', 'cheeks'], kd = kinds[R() % kinds.length], x = R(), from, to;
    function other(pool, cur, skip) { var ok = (pool || []).filter(function (o) { return o.t <= tw.tier && o.id !== cur && (skip || []).indexOf(o.id) < 0; }); return ok.length ? ok[x % ok.length].id : null; }
    if (kd === 'eyes') { var he = art.hybrid && art.hybrid.eyes != null; from = he ? art.hybrid.eyes : art.eyes; to = other(PetCore.EYES, from, ['beady']); if (to) { if (he) art.hybrid.eyes = to; else art.eyes = to; } }
    else if (kd === 'pattern') { from = art.pattern; to = other(PetCore.PATTERNS, from); if (to) art.pattern = to; }
    else { var CK = ['blush', 'none', 'freckles', 'tears'], c0 = art.cheeks === true ? 'blush' : (!art.cheeks ? 'none' : String(art.cheeks)), oc = CK.filter(function (q) { return q !== c0; }); from = c0; to = oc[x % oc.length]; art.cheeks = to; } /* PetCore cheeks ids */
    if(rareEggsOn(tw.hatchBlock)){if(own.rareHatch)art.rareHatch=cp(own.rareHatch);else delete art.rareHatch;weirdEggCue(art,tw.species,tw.hatchBlock,sha(hex+':twin-alike-cue'));if(art.rareHatch)tw.rareHatch=cp(art.rareHatch);else delete tw.rareHatch;}
    tw.art = art; tw.twinAlike = { trait: kd, from: from, to: to == null ? from : to }; return tw; }
  function breedExtras(A, B, hex, kid, b) { var fx = hybridFixOn(b) || (vikingOn(b) && hybridRoots(kid.species).indexOf('viking') >= 0); if (fx) kid.lookFix = 1; /* fix: frost + palette also on pale bodies (lookFx) */
    var Rm = stream('XCPETS:v2:mutation:' + hex); if (Rm() % MUTATION_1_IN === 0) kid.mutation = { kind: Rm() % 2 ? 'glitch' : 'palette', hue: 60 + Rm() % 241, seed: Rm() }; if (kid.mutation && kid.mutation.kind === 'palette') { var PK = Object.keys(PALETTE_SETS); kid.mutation.set = PK[stream('XCPETS:v2:hybrid-parts:' + hex + ':palette')() % PK.length]; } /* looks only */
    var Rh = stream('XCPETS:v2:hidden:' + hex), car = [A, B].filter(function (p) { return p.hidden; });
    if (car.length) { var P = car[Rh() % car.length]; if (Rh() % 2 === 0) { kid.hidden = P.hidden; if (P.shows !== P.hidden) kid.shows = P.hidden; } }
    else if (Rh() % HIDDEN_FRESH_1_IN === 0) kid.hidden = HIDDEN_TRAITS[Rh() % HIDDEN_TRAITS.length].id;
    if (kid.hidden === 'oddeyes') { var Ro = stream('XCPETS:v2:oddeyes:' + hex); kid.oddEye = { eye: Ro() % 2, col: Ro() % ODD_EYE_COLOURS.length }; } /* which eye + its colour, fixed per pet (own stream) */
    if (kid.hybrid && A.tier === 3 && B.tier === 3) { var Rl = stream('XCPETS:v2:legmix:' + hex); if (Rl() % LEGMIX_1_IN === 0) {
      var pool = (fx ? H3_ORDER.filter(function (x) { return (x !== 'homer' || hpOn(b)) && (x !== 'rabbit' || wrOn(b)) && (x !== 'groyper' || gpLive(b)); }) : PetCore.SPECIES.map(function (x) { return x.id; })).filter(function (x) { return (x !== 'chad' || rareEggsOn(b)) && (x !== 'djpepe' || djBreedOn(b)) && kid.hybrid.roots.indexOf(x) < 0; }), third = pool[Rl() % pool.length], L = fx ? partsFor(kid.hybrid.shape, third, b) : partsFor(kid.hybrid.shape, third); /* fix: the third can be any root incl. Lenny / Kek / Wizard / FUNTRUMP */
      if (fx && (kid.hybrid.parts || []).some(isEyePart)) L = L.filter(function (d) { return d.kind !== 'eyes'; });
      kid.hybrid.legMix = third; kid.hybrid.featSp = third; kid.hybrid.parts = (kid.hybrid.parts || []).concat(L.length ? [{ sp: third, part: L[Rl() % L.length].id }] : []); } }
  }
  /** kinWhy(A, B): inbreeding guard reason (null = fine). Parent x child and siblings (any shared parent). Enforced for breeds at/after the gate. */
  function kinWhy(A, B) { if (!A || !B) return null; var pa = A.parents || [], pb = B.parents || [];
    if (pa.indexOf(B.id) >= 0) return 'That\u2019s its mom'; if (pb.indexOf(A.id) >= 0) return 'That\u2019s its kid';
    if (pa.some(function (x) { return pb.indexOf(x) >= 0; })) return 'They\u2019re siblings'; return null; }
  /** genOf(w, p): Gen 0 = hatched; bred child = max(parent gens) + 1 (display only, memoised per world). From ACTIVATE_JACKPOT_CHILD_BLOCK (by w.tip)
   *  a one-parent pet (quest jackpot egg) is its parent's gen + 1, the same as V2Render.genOf on the pages. */
  var GEN_CACHE = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function genOf(w, p) { if (!p) return 0; var m = GEN_CACHE && w ? GEN_CACHE.get(w) : null; if (GEN_CACHE && w && !m) { m = {}; GEN_CACHE.set(w, m); }
    if (jackpotChildOn(w && w.tip)) { var mm = m || {}, g1 = function (q, d) { if (!q || !q.parents || !q.parents.length || d > 400) return 0; if (mm['j' + q.id] != null) return mm['j' + q.id]; var g = 0;
        q.parents.forEach(function (id) { var r = w && w.byId && w.byId[id]; g = Math.max(g, 1 + (r ? g1(r, d + 1) : 0)); }); mm['j' + q.id] = g; return g; }; return g1(p, 0); }
    var go = function (q, d) { if (!q || !q.parents || q.parents.length < 2 || d > 200) return 0; if (m && m[q.id] != null) return m[q.id];
      var g = 1 + Math.max(go(w && w.byId[q.parents[0]], d + 1), go(w && w.byId[q.parents[1]], d + 1)); if (m) m[q.id] = g; return g; };
    return go(p, 0); }
  function mutationLabel(m) { if (!m) return ''; if (m.kind === 'glitch') return 'Glitch mutation'; var S = m.set && PALETTE_SETS[m.set]; return 'Palette mutation' + (S ? ': ' + S.label : ''); }
  function hiddenLabel(id) { var t = HIDDEN_TRAITS.filter(function (x) { return x.id === id; })[0]; return t ? t.label : id; }
  /** breederBadges(w, p): pet-scoped breeding badges (display only): FIRST LITTER, BREEDER (3+), ALL SIX USED (6/6), MAD SCIENTIST (a hybrid child),
   * SINGLE MOTHER (children with 3+ different partners), TWIN PARENT, plus the child's own MUTANT / TWIN / LEGENDARY MIX. */
  function breederBadges(w, p) { if (!p) return []; var out = [], kids = (p.children || []).map(function (id) { return w && w.byId[id]; }).filter(Boolean), mates = {};
    kids.forEach(function (c) { (c.parents || []).forEach(function (x) { if (x !== p.id) mates[x] = 1; }); });
    if (p.breeds >= 1) out.push({ id: 'first-litter', icon: '\uD83D\uDC23', name: 'FIRST LITTER', tip: 'Bred for the first time' });
    if (p.breeds >= 3) out.push({ id: 'breeder', icon: '\uD83C\uDFC5', name: 'BREEDER', tip: '3+ breeds' });
    if ((p.breedsV2 || 0) >= BREED_CAP_V2) out.push({ id: 'all-six', icon: '\uD83C\uDFC6', name: 'ALL SIX', tip: 'Used all ' + BREED_CAP_V2 + ' lifetime breeds' });
    if (kids.some(function (c) { return isHybrid(c.species); })) out.push({ id: 'mad-scientist', icon: '\uD83E\uDDEA', name: 'MAD SCIENTIST', tip: 'Made a hybrid' });
    if (Object.keys(mates).length >= 3) out.push({ id: 'single-mother', icon: '\uD83D\uDC5C', name: 'SINGLE MOTHER', tip: 'Children with 3+ different partners' });
    if (kids.some(function (c) { return c.twinOf; })) out.push({ id: 'twin-parent', icon: '\uD83D\uDC6F', name: 'TWIN PARENT', tip: 'Had twins' });
    if (p.twinOf) out.push({ id: 'twin', icon: '\u264A', name: 'TWIN', tip: 'Twin of #' + p.twinOf + (p.twinAlike ? ' (identical but for its ' + p.twinAlike.trait + ')' : '') });
    if (p.art && p.art.cross) out.push({ id: 'cross', icon: '\u2728', name: '1 OF 1 CROSS', tip: crossLabel(p.art.cross) + ' body' });
    if (p.art && p.art.rareTier && RARE_TIER_LABEL[p.art.rareTier]) out.push({ id: 'rare-' + p.art.rareTier, icon: '\u2728', name: RARE_TIER_LABEL[p.art.rareTier].toUpperCase(), tip: 'Rare hybrid tier: ' + RARE_TIER_LABEL[p.art.rareTier] }); /* RARE HYBRID TIERS (display only; nothing has it while the gate is null) */
    if (p.mutation) out.push({ id: 'mutant', icon: '\uD83E\uDDEC', name: 'MUTANT', tip: mutationLabel(p.mutation) + ' (1 in ' + MUTATION_1_IN + ')' });
    if (p.hybrid && p.hybrid.legMix) out.push({ id: 'leg-mix', icon: '\uD83D\uDC51', name: 'LEGENDARY MIX', tip: 'Three-way look with ' + speciesLabel(p.hybrid.legMix) });
    if (p.raidBadges && p.raidBadges.length) out.push({ id: 'raider', icon: '\u2694\uFE0F', name: 'RAIDER', tip: 'Fought in ' + p.raidBadges.length + ' won raid' + (p.raidBadges.length === 1 ? '' : 's') + ': ' + p.raidBadges.map(function (x) { var B = raidBossById(x.boss); return 'raid ' + x.raid + ' ' + (B ? B.name : x.boss); }).join(', ') });
    (p.raidTrophies || []).forEach(function (x) { var B = raidBossById(x.boss), nm = B ? B.name : x.boss; out.push({ id: 'raid-' + x.kind, icon: x.kind === 'kill' ? '\uD83D\uDDE1\uFE0F' : x.kind === 'top1' ? '\uD83E\uDD47' : x.kind === 'top2' ? '\uD83E\uDD48' : '\uD83E\uDD49', name: x.kind === 'kill' ? 'KILLING BLOW' : 'RAID TOP ' + x.kind.slice(3), tip: (x.kind === 'kill' ? 'Landed the killing blow on ' : 'Number ' + x.kind.slice(3) + ' in damage against ') + nm + ' (raid ' + x.raid + ')' }); });
    if (p.raidRelics && p.raidRelics.length) out.push({ id: 'boss-relic', icon: '\uD83C\uDF40', name: 'BOSS RELIC', tip: 'Lucky drop from ' + p.raidRelics.map(function (x) { var B = raidBossById(x.boss); return (B ? B.name : x.boss) + ' (raid ' + x.raid + ')'; }).join(', ') });
    if (p.contest) out.push({ id: 'contest-' + p.contest.id, icon: '\uD83C\uDFC6', name: '1 of 1', tip: p.contest.title + ': ' + CONTEST[p.contest.id].name + ', 1 of 1. Granted as an egg at block ' + p.contest.gate + '.' });
    if (p.supreme) out.push({ id: 'supreme-' + p.supreme.id, icon: '\uD83D\uDC51', name: p.supreme.title, tip: p.supreme.id === 'bo' ? 'Bo Knows. Bo Jackson 1 of 1, granted as an egg at block ' + p.supreme.gate + '.' : p.supreme.id === 'rarepigeon' ? 'The first pigeon ever considered rare. Rarepigeon 1 of 1, granted as an egg at block ' + p.supreme.gate + '.' : p.supreme.id === 'jacksonpepe' ? 'Tough as hickory. Old Hickory Pepe 1 of 1, granted as an egg at block ' + p.supreme.gate + '.' : p.supreme.id === 'viking' ? 'Horns up, shield locked. ' + VIKING_NAME + ' 1 of 1, granted as an egg at block ' + p.supreme.gate + '.' : p.supreme.title + ' 1 of 1: ' + (p.supreme.id === 'archmage' ? '#1 all-time XCPETS burner' : 'top XCPETS holder') + ' at block ' + p.supreme.gate + '. Granted as an egg; cannot breed.' });
    if (p.burnLord) out.push({ id: 'burn-lord', icon: '\uD83D\uDD25', name: 'Burn Lord', tip: 'Burn Lord edition ' + p.burnLord.n + ' of ' + p.burnLord.of + ': top ' + p.burnLord.of + ' burner reward (rank ' + p.burnLord.rank + ', ' + Math.round(p.burnLord.total).toLocaleString('en-US') + ' XCPETS burned to the end of block ' + p.burnLord.gate.toLocaleString('en-US') + ')' });
    if (p.shows) out.push({ id: 'throwback', icon: '\uD83E\uDDEC', name: 'THROWBACK', tip: hiddenLabel(p.shows) + ' (skipped a generation)' });
    return out; }
  /** oddEyeHand(p, frame, eye, data, sil): pixels [{j, r}] of the hand-placed odd eye for this pet, or null (no spot, or it does not sit on eye pixels here). */
  function oddEyeHand(p, fi, eye, d, sil) { if (!p || !p.art || p.stage == null || p.stage < 1 || (p.art.cross && p.art.cross.body)) return null; /* a 1 of 1 cross body is drawn by ContestSprite: no hand spot */
    var sp = p.art.hybrid ? p.art.hybrid.shape : (p.art.species || p.species), E = ODD_EYE_SPOTS[sp] && ODD_EYE_SPOTS[sp][Math.min(5, p.stage)]; if (!E) return null; E = E[eye ? 1 : 0];
    var dy = 0; try { var m0 = keyedRender(sp, p.art, { stage: p.stage, frame: 0 }).keys, m1 = fi ? keyedRender(sp, p.art, { stage: p.stage, frame: fi }).keys : m0, best = -1;
      if (fi) for (var s = -3; s <= 3; s++) { var sc = 0; for (var j = 0; j < 1024; j++) { var y = (j >> 5) + s; if (y < 0 || y > 31 || y >= GROUND_ROW) continue; if (!!m0[j] === !!m1[y * 32 + (j & 31)]) sc++; } if (sc > best || (sc === best && Math.abs(s) < Math.abs(dy))) { best = sc; dy = s; } } } catch (e) { dy = 0; }
    var out = [], hit = 0, tot = 0; E[2].split('/').forEach(function (row, ry) { for (var rx = 0; rx < row.length; rx++) { var r = row[rx]; if (r === '.') continue; var x = E[0] + rx, y = E[1] + ry + dy; if (x < 0 || x > 31 || y < 0 || y > 31) continue; var j = y * 32 + x; if (!sil[j]) continue; out.push({ j: j, r: r });
      if (r !== 'g') { tot++; var a = d[j * 4], b = d[j * 4 + 1], c = d[j * 4 + 2], mn = Math.min(a, b, c), mx = Math.max(a, b, c); if (a + b + c < 200 || (mn > 200 && mx - mn < 45) || mx - mn < 30) hit++; } } });
    var own = !p.art.hybrid || p.art.hybrid.color === p.art.hybrid.shape; /* the species' own face: the spot is right by construction (palette mutations recolour lids, so no colour check) */
    return out.length && (own || (tot && hit / tot >= 0.5)) ? out : null; }
  /** lookFx(frames, keyFrames, p): mutation + shown hidden-trait looks on rendered frames (keyFrames = same render on a #ff00fe key). */
  function lookFx(fr, kf, p) { if (!p || (!p.mutation && !p.shows)) return fr;
    return fr.map(function (f, fi) { var m = (kf[fi] || kf[0]).data, d = Array.isArray(f.data) ? f.data.slice() : new f.data.constructor(f.data), sil = [], bb = { t: 32, b: -1, l: 32, r: -1 };
      for (var j = 0; j < 1024; j++) { sil[j] = !(m[j * 4] === 255 && m[j * 4 + 1] === 0 && m[j * 4 + 2] === 254) && (j >> 5) < GROUND_ROW; if (sil[j]) { var x = j & 31, y = j >> 5; bb.t = Math.min(bb.t, y); bb.b = Math.max(bb.b, y); bb.l = Math.min(bb.l, x); bb.r = Math.max(bb.r, x); } }
      (function () { var seen = [], best = []; for (var j0 = 0; j0 < 1024; j0++) { if (!sil[j0] || seen[j0]) continue; var comp = [], st = [j0]; seen[j0] = 1; while (st.length) { var c0 = st.pop(); comp.push(c0); [c0 - 1, c0 + 1, c0 - 32, c0 + 32].forEach(function (n) { if (n >= 0 && n < 1024 && sil[n] && !seen[n] && Math.abs((n & 31) - (c0 & 31)) <= 1) { seen[n] = 1; st.push(n); } }); } if (comp.length > best.length) best = comp; }
        if (best.length > 50) { var on = []; best.forEach(function (q) { on[q] = 1; }); bb = { t: 32, b: -1, l: 32, r: -1 }; for (var j1 = 0; j1 < 1024; j1++) { if (sil[j1] && !on[j1]) sil[j1] = false; if (sil[j1]) { var x = j1 & 31, y = j1 >> 5; bb.t = Math.min(bb.t, y); bb.b = Math.max(bb.b, y); bb.l = Math.min(bb.l, x); bb.r = Math.max(bb.r, x); } } } })(); /* the pet only (not the tier gem / sparkles) */
      var ink = function (j) { return d[j * 4] + d[j * 4 + 1] + d[j * 4 + 2] < 110; }, set = function (j, c) { d[j * 4] = c[0]; d[j * 4 + 1] = c[1]; d[j * 4 + 2] = c[2]; };
      var paleQ = function (j) { var mn = Math.min(d[j * 4], d[j * 4 + 1], d[j * 4 + 2]); return mn > 205 && Math.max(d[j * 4], d[j * 4 + 1], d[j * 4 + 2]) - mn < 40; }, eyeW = null;
      if (p.lookFix) { eyeW = []; var seenW = []; for (var jw = 0; jw < 1024; jw++) { if (seenW[jw] || !sil[jw] || !paleQ(jw)) continue; var cw = [], sw = [jw]; seenW[jw] = 1; while (sw.length) { var c1 = sw.pop(); cw.push(c1); [c1 - 1, c1 + 1, c1 - 32, c1 + 32].forEach(function (n) { if (n >= 0 && n < 1024 && !seenW[n] && sil[n] && paleQ(n) && Math.abs((n & 31) - (c1 & 31)) <= 1) { seenW[n] = 1; sw.push(n); } }); } if (cw.length <= 14) cw.forEach(function (q) { eyeW[q] = 1; }); } }
      var keepW = function (j) { return eyeW ? !!eyeW[j] : paleQ(j); }; /* fix (lookFix): only SMALL white blobs are eye whites, so pale bodies (Wojak, Chud, Kevin) still take the palette / frost */
      var M = p.mutation; if (M && M.kind === 'palette' && M.set && PALETTE_SETS[M.set]) { var RP = PALETTE_SETS[M.set].ramp.map(function (hx) { return [1, 3, 5].map(function (i) { return parseInt(hx.slice(i, i + 2), 16); }); });
        for (var jp = 0; jp < 1024; jp++) if (sil[jp] && !ink(jp) && !keepW(jp) && d[jp * 4] + d[jp * 4 + 1] + d[jp * 4 + 2] >= 170) { /* eye whites, pupils, outline and dark mouth lines keep their colours */ var lu = (0.3 * d[jp * 4] + 0.59 * d[jp * 4 + 1] + 0.11 * d[jp * 4 + 2]) / 255, u = Math.max(0, Math.min(0.999, (lu - 0.15) / 0.8)) * 3, k0 = Math.floor(u), fz = u - k0;
          set(jp, [0, 1, 2].map(function (c) { return Math.round(RP[k0][c] + (RP[k0 + 1][c] - RP[k0][c]) * fz); })); } }
      else if (M && M.kind === 'palette') { var a = (100 + (M.hue - 60) % 160) * Math.PI / 180, /* always a big hue jump */ cs = Math.cos(a), sn = Math.sin(a);
        var H = [0.213 + cs * 0.787 - sn * 0.213, 0.715 - cs * 0.715 - sn * 0.715, 0.072 - cs * 0.072 + sn * 0.928, 0.213 - cs * 0.213 + sn * 0.143, 0.715 + cs * 0.285 + sn * 0.140, 0.072 - cs * 0.072 - sn * 0.283, 0.213 - cs * 0.213 - sn * 0.787, 0.715 - cs * 0.715 + sn * 0.715, 0.072 + cs * 0.928 + sn * 0.072];
        for (var j1 = 0; j1 < 1024; j1++) if (sil[j1] && !ink(j1)) { var r = d[j1 * 4], g = d[j1 * 4 + 1], b = d[j1 * 4 + 2], cl = function (v) { return Math.max(0, Math.min(255, Math.round(v))); };
          var nr = H[0] * r + H[1] * g + H[2] * b, ng = H[3] * r + H[4] * g + H[5] * b, nb = H[6] * r + H[7] * g + H[8] * b, gy = (nr + ng + nb) / 3; /* and a saturation boost so it reads at a glance */
          set(j1, [cl(gy + (nr - gy) * 1.8 + 8), cl(gy + (ng - gy) * 1.8 + 8), cl(gy + (nb - gy) * 1.8 + 8)]); } }
      if (M && M.kind === 'glitch') { var src = d.slice ? d.slice() : new d.constructor(d), R = stream('XCPETS:v2:glitch:' + M.seed + ':' + fi);
        for (var y1 = bb.t; y1 <= bb.b; y1++) { if ((y1 - bb.t) % 2) { var sh = sh0; } else { var sh0 = R() % 3 === 0 ? (R() % 2 ? 3 : -3) : 0, sh = sh0; } /* 2-row slices, 1 in 3, 3 px */ if (!sh) continue; for (var x1 = 0; x1 < 32; x1++) { var sx = x1 - sh; if (sx < 0 || sx > 31) continue; var t = y1 * 32 + x1, q = y1 * 32 + sx; if (!sil[q] && !sil[t]) continue; for (var c = 0; c < 3; c++) d[t * 4 + c] = src[q * 4 + c]; } }
        for (var j2 = 0; j2 < 1024; j2++) if (sil[j2] && (j2 & 31) <= bb.l + 1) set(j2, [0, 240, 255]); else if (sil[j2] && (j2 & 31) >= bb.r - 1) set(j2, [255, 40, 200]); }
      var T = p.shows, h = bb.b - bb.t + 1;
      var eyeY = 99; if (T === 'frost') { for (var ye = bb.t + 1; ye <= bb.t + Math.round(h * 0.6) && eyeY === 99; ye++) for (var xe = 1; xe < 31; xe++) { var je = ye * 32 + xe; if (!sil[je] || !sil[je - 1] || !sil[je + 1] || !sil[je - 32] || !sil[je + 32]) continue; var mn = Math.min(d[je * 4], d[je * 4 + 1], d[je * 4 + 2]), mx = Math.max(d[je * 4], d[je * 4 + 1], d[je * 4 + 2]); if (mn > 205 && mx - mn < 40 && (!eyeW || eyeW[je])) { eyeY = ye; break; } } } /* first row with an eye (pupil / eye white inside the body): frost stops above it */
      if (T === 'frost') for (var j3 = 0; j3 < 1024; j3++) { if (!sil[j3] || ink(j3) || (j3 >> 5) > Math.min(bb.t + Math.max(2, Math.round(h * 0.18)), Math.max(bb.t, eyeY - 1))) continue; set(j3, [Math.round(d[j3 * 4] * 0.4 + 150), Math.round(d[j3 * 4 + 1] * 0.4 + 160), Math.round(d[j3 * 4 + 2] * 0.4 + 170)]); } /* reverted to the subtler version (owner 11:26 PM CT) */
      if (T === 'socks') for (var j4 = 0; j4 < 1024; j4++) { if (!sil[j4] || ink(j4) || (j4 >> 5) < bb.b - Math.max(3, Math.round(h * 0.28))) continue; var cuff = (j4 >> 5) === bb.b - Math.max(3, Math.round(h * 0.28)); set(j4, cuff ? [200, 160, 255] : (j4 & 31) % 3 === 0 ? [95, 60, 140] : [Math.round(d[j4 * 4] * 0.12 + 55), Math.round(d[j4 * 4 + 1] * 0.1 + 28), Math.round(d[j4 * 4 + 2] * 0.15 + 95)]); } /* deep purple socks with ribbing and a bright cuff */
      if (T === 'oddeyes') { var OE = p.oddEye || { eye: (p.id || 0) % 2, col: (p.id || 0) % ODD_EYE_COLOURS.length }, OC = ODD_EYE_COLOURS[OE.col % ODD_EYE_COLOURS.length].rgb, yMax = bb.t + Math.round(h * 0.65);
        var inner = function (j) { return sil[j] && sil[j - 1] && sil[j + 1] && sil[j - 32] && sil[j + 32]; }, white = function (j) { var a = d[j * 4], b = d[j * 4 + 1], c = d[j * 4 + 2], mn = Math.min(a, b, c); return mn > 200 && Math.max(a, b, c) - mn < 45; };
        var comps = function (test) { var seen = [], out = []; for (var y = bb.t; y <= yMax; y++) for (var x = 1; x < 31; x++) { var j = y * 32 + x; if (seen[j] || !inner(j) || !test(j)) continue; var L = [], st = [j]; seen[j] = 1; while (st.length) { var c = st.pop(); L.push(c); [c - 1, c + 1, c - 32, c + 32].forEach(function (n) { if (n >= 0 && n < 1024 && !seen[n] && (n >> 5) <= yMax && inner(n) && test(n) && Math.abs((n & 31) - (c & 31)) <= 1) { seen[n] = 1; st.push(n); } }); } out.push(L); } return out; };
        var pairOf = function (C) { C = C.filter(function (L) { return L.length <= 40; }); var best = null; for (var a = 0; a < C.length; a++) for (var b = a + 1; b < C.length; b++) { var A = bbList(C[a]), B = bbList(C[b]), dy = Math.abs((A.t + A.b) - (B.t + B.b)) / 2, dx = Math.abs((A.l + A.r) - (B.l + B.r)) / 2; if (dy > 2 || dx < 3) continue; var sc = C[a].length + C[b].length - dy * 3 - Math.abs(C[a].length - C[b].length); if (!best || sc > best.sc) best = { sc: sc, L: A.l < B.l ? [C[a], C[b]] : [C[b], C[a]] }; } return best && best.L; };
        var HS = oddEyeHand(p, fi, OE.eye, d, sil); if (HS) { /* hand-placed spot (ODD_EYE_SPOTS) */
          var ring = [0, 0, 0, 0], inS = {}; HS.forEach(function (q) { inS[q.j] = 1; }); HS.forEach(function (q) { [q.j - 1, q.j + 1, q.j - 32, q.j + 32].forEach(function (n) { if (n < 0 || n > 1023 || inS[n] || !sil[n] || ink(n) || white(n)) return; ring[0] += d[n * 4]; ring[1] += d[n * 4 + 1]; ring[2] += d[n * 4 + 2]; ring[3]++; }); });
          var OCh = OC, dist = function (a, b) { return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2)); };
          if (ring[3]) { var av = [ring[0] / ring[3], ring[1] / ring[3], ring[2] / ring[3]]; if (dist(OC, av) < 110) { var dk = shadeRgb(OC, 0.62), lt = OC.map(function (n) { return Math.round(n + (255 - n) * 0.55); }); OCh = dist(dk, av) >= dist(lt, av) ? dk : lt; } } /* odd colour too close to the fur around the eye (gold on Snibby): darker or lighter, whichever reads */
          HS.forEach(function (q) { set(q.j, q.r === 'g' ? [255, 255, 255] : q.r === 'p' ? shadeRgb(OCh, 0.45) : OCh); });
          return Object.assign({}, f, { data: d }); }
        var EB = null, KRk = null; if (p.art && !(p.art.cross && p.art.cross.body)) try { var spK = p.art.hybrid ? p.art.hybrid.shape : (p.art.species || p.species), KR = keyedRender(spK, p.art, { stage: p.stage == null ? 3 : p.stage, frame: fi }), AK = anatomy(KR.keys); KRk = []; for (var jk = 0; jk < 1024; jk++) if (KR.keys[jk] === 'eye' || KR.keys[jk] === 'pupil' || KR.keys[jk] === 'white' || (KR.keys[jk] === 'ink' && AK.eyeBox && (jk >> 5) >= AK.eyeBox.t && (jk >> 5) <= AK.eyeBox.b + 1)) KRk.push(jk); if (AK.eyeBox && AK.eyeBox.w >= 3 && KRk.length) EB = AK.eyeBox; else if (p.stage >= 4) { var KR4 = keyedRender(spK, p.art, { stage: 3, frame: fi }), A4 = anatomy(KR4.keys); if (A4.eyeBox) { var dyE = AK.bb.t - A4.bb.t; KRk = []; for (var j4k = 0; j4k < 1024; j4k++) if (KR4.keys[j4k] === 'eye' || KR4.keys[j4k] === 'pupil' || KR4.keys[j4k] === 'white') { var tq = j4k + dyE * 32; if (tq >= 0 && tq < 1024) KRk.push(tq); } EB = { l: A4.eyeBox.l, r: A4.eyeBox.r, t: A4.eyeBox.t + dyE, b: A4.eyeBox.b + dyE, w: A4.eyeBox.w, h: A4.eyeBox.h }; } } } catch (e) { EB = null; }
        if (EB) { var mid = (EB.l + EB.r) / 2, REG = {}, KK = KRk || [], RW = [], RK = []; /* the pet's own eye pixels (keyed render), the chosen side, grown by 1 */
          KK.forEach(function (q) { var x = q & 31; if ((x > mid) !== !!OE.eye) return; for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) { var n = q + oy * 32 + ox; if (n >= 0 && n < 1024 && Math.abs(((n & 31) - x)) <= 1) REG[n] = 1; } });
          Object.keys(REG).forEach(function (k2) { var q = +k2; if (!inner(q)) return; if (white(q)) RW.push(q); else if (d[q * 4] + d[q * 4 + 1] + d[q * 4 + 2] < 200 && KK.indexOf(q) >= 0) RK.push(q); });
          var pupK = RK.filter(function (q) { return [q - 1, q + 1, q - 32, q + 32].some(function (n) { return RW.indexOf(n) >= 0; }); });
          if (RW.length && pupK.length) { pupK.forEach(function (q) { set(q, shadeRgb(OC, 0.45)); }); RW.forEach(function (q) { set(q, OC); }); }
          else if (RW.length) RW.forEach(function (q) { set(q, OC); }); else if (RK.length) { RK.forEach(function (q) { set(q, OC); }); set(RK[0], [255, 255, 255]); }
          return Object.assign({}, f, { data: d }); }
        var W = pairOf(comps(white)), eyeL;
        if (W) { var E = W[OE.eye], Eb = bbList(E), pup = []; for (var y2 = Eb.t - 1; y2 <= Eb.b + 1; y2++) for (var x2 = Eb.l - 1; x2 <= Eb.r + 1; x2++) { var j2 = y2 * 32 + x2; if (x2 < 0 || x2 > 31 || y2 < 0 || y2 > 31 || !inner(j2) || white(j2)) continue; var nW = [j2 - 1, j2 + 1, j2 - 32, j2 + 32].filter(function (n) { return E.indexOf(n) >= 0; }).length; if (nW && ink(j2) && x2 > Eb.l - 1 && x2 < Eb.r + 1) pup.push(j2); }
          if (pup.length) { pup.forEach(function (q) { set(q, shadeRgb(OC, 0.45)); }); E.forEach(function (q) { set(q, OC); }); } /* bright iris, tinted white */
          else E.forEach(function (q) { set(q, OC); }); }
        else { var K = pairOf(comps(function (j) { return ink(j) && [j - 1, j + 1].every(function (n) { return !ink(n) || true; }); }).filter(function (L) { var B = bbList(L); return L.length <= 6 && [L[0] - 2, L[0] + 2].every(function (n) { return n >= 0 && n < 1024 && sil[n] && !ink(n) && !white(n); }) && B.t > bb.t + 2; })); if (K) { var E2 = K[OE.eye], Eb2 = bbList(E2); E2.forEach(function (q) { set(q, OC); }); [Eb2.t * 32 + Eb2.l].forEach(function (q) { if (sil[q]) set(q, [255, 255, 255]); }); } } } /* no eye whites: the whole dark eye takes the colour, with a glint */
      return Object.assign({}, f, { data: d }); }); }
  function breedOne(w, A, B, bh, tx, b, owner) {
    var shOn = shardsOn(b), A0 = shOn ? shardView(A, 0) : A, B0 = shOn ? shardView(B, 0) : B; /* POWER SHARDS (gated): the normal inheritance runs on base stats; shards are added below at half strength */
    var cp = contestOn(b) ? contestParents(sha(bh + tx), A0, B0) : null; /* contest parent breeds as a normal species (gated; null before = replay SAME) */
    var c = cp ? breedChild(sha(bh + tx), cp[0], cp[1], b) : breedChild(sha(bh + tx), A0, B0, b), shIn = shOn ? shardInherit(sha(bh + tx), A, B, c, b) : null, art = PetCore.generate({ blockHash: bh, petId: tx + ':child', blockHeight: b });
    if (c.species === 'nakamoto' && naka777(b)) c.tier = 3; if (c.species === 'wizard' && !c.hybrid && wizTier2On(b)) { if (c.tier < 2) setWizTier(c, 'stats', 2); } else if (c.species === 'wizard' && !c.hybrid && wizTierOn(b)) setWizTier(c, 'stats'); if (tierSpeciesOn(b) && !c.hybrid) raiseTier(c, 'stats'); if (specialTierOn(b) && !c.hybrid && isSpecialSpecies(c.species) && c.species !== 'nakamoto' && c.tier < 2) setWizTier(c, 'stats', 2); /* COMMUNITY-SPECIES TIER: pure Kek/Wizard/FUNTRUMP child floored at Rare */ if (c.species === 'funtrump' && !c.hybrid && c.tier < 2) setWizTier(c, 'stats', 2); /* FUNTRUMP child: Rare (suit) at least; inert (no FUNTRUMP parent before ACTIVATE_FT_BREED_BLOCK) */ art.species = c.species; art.tierIndex = c.tier; art.tier = PetCore.TIERS[c.tier].id; art.baseStats = c.stats; if (c.species === 'funtrump' && !c.hybrid) { art.ftLook = ftLookOfTier(c.tier); if (!specialNamesOn(b)) art.defaultName = 'FUNTRUMP'; }
    var lin = supremeLineageOn(b) && [A, B].some(isOneOfOne); /* SUPREME LINEAGE (gated; null = replay SAME); no crown mark */
    if (lin) lineageSpecies(sha(bh + tx), A, B, c);
    if (vikingOn(b)) { vikingChild(sha(bh + tx), A, B, c); if (c.hybrid) art.species = c.species; } if (jpOn(b)) { jpChild(sha(bh + tx), A, B, c); if (c.hybrid) art.species = c.species; } /* OLD HICKORY line (gated, OFF) */ if (dragonOn(b)) { dragonChild(sha(bh + tx), A, B, c); if (c.hybrid) art.species = c.species; } /* ORANGE DRAGON line (gated, OFF) */ if (aspieOn(b)) { aspieChild(sha(bh + tx), A, B, c); if (c.hybrid) art.species = c.species; } /* ASPIE line (gated): never a second pure Aspie */ /* VIKING LINE (gated; null = replay SAME): the viking root always carries over */
    if (c.hybrid) { var plan = hybridPlan(sha(bh + tx), c.species, b); art.species = plan.shape; art.hybrid = plan; }
    if (lin) lineageLook(sha(bh + tx), A, B, art, b);
    if (rareTiersOn(b)) { var rt = rareTierOf(w, A, B, c, sha(bh + tx), b); if (rt) art.rareTier = rt; if (rt === 'dynast') art.dynast = dynastPick(w, A, B, sha(bh + tx)); } /* RARE HYBRID TIERS (gated; null = replay SAME) */
    var fix = breedFixOn(b), capped = fix ? capTraits(art, c.tier) : null;
    if (b >= ACTIVATE_BREEDCARRY_BLOCK) [A, B].forEach(function (P) { (P.carried || []).forEach(function (cr) { if (c.stats[cr.stat] != null && c.stats[cr.stat] < cr.value) c.stats[cr.stat] = cr.value; }); }); /* carried stat floor */
    var bonus = hybridRateOn(b) && !c.hybrid && !isHybrid(A.species) && A.species === B.species ? bredTrueBonus(sha(bh + tx), art, c.tier, c.stats, fix) : null;
    if (b >= ACTIVATE_BO_BLOCK && [A, B].some(function (P) { return P.species === 'bojackson' || (P.art && P.art.boMark); })) { art.boMark = 1; } if (ACTIVATE_RP_BLOCK != null && b >= ACTIVATE_RP_BLOCK && [A, B].some(function (P) { return P.species === 'rarepigeon' || (P.art && P.art.rpMark); })) { art.rpMark = 1; } /* RAREPIGEON LINE (gated): looks only, teal neck sheen on every later generation */ /* BO LINE (gated): looks only, Bo's eye black under the eyes on Bo's babies AND every later generation (a parent carrying the mark passes it on); no stats, no draws, never a 1 of 1 */
    if (oneOfOneLooksOn(b)) { if ([A, B].some(function (P) { return P.species === 'rarepigeon' || (P.art && P.art.rpLook); })) art.rpLook = 1; if ([A, B].some(function (P) { return P.species === 'bojackson' || (P.art && P.art.boLook); })) art.boLook = 1; } /* PIGEON + BO LOOKS (gated, looks only, every generation) */
    if (borpOn(b) && isBorpPair(A, B) && !c.hybrid) { c.species = 'borp'; art.species = 'borp'; } /* BO PIGEON (gated): Bo Jackson times Rarepigeon baby body, looks only */
    if (crossOn(b)) crossLook(A, B, art, sha(bh + tx), b); /* 1 OF 1 CROSS (gated): looks only */
    if (specialPairOn(b) && !art.cross) { var spx = specialPairOf(A, B); if (spx) art.cross = spx; } /* SPECIAL PAIR HYBRIDS (gated): looks only */
    inheritWeird(art,c.species,A,B,bh,tx,b);
    var kid = mk(w, owner, noBornShades(art), b, 0, tx); kid.species = c.species; if (c.hybrid) kid.hybrid = art.hybrid; if (bonus) kid.breedBonus = bonus; if (capped && capped.length) kid.traitCap = capped; kid.parents = [A.id, B.id]; // no gear or care inherited: starts as an Egg (feed 69 to hatch)
    if (shIn) shardKid(kid, shIn); /* POWER SHARDS (gated): inherited shard points, half strength, inside the child's own cap */
    return kid;
  }
  function breed(w, A, B, bh, tx, b, owner) {
    var kid = breedOne(w, A, B, bh, tx, b, owner);
    [A, B].forEach(function (p) { p.breeds++; p.lastBreed = b; p.children.push(kid.id); if (breedV2On(b)) p.breedsV2 = (p.breedsV2 || 0) + 1; });
    if (b >= ACTIVATE_BREEDCARRY_BLOCK && B.owner !== owner && A.owner === owner) { var CS = carryPickOn(b) && shardsOn(b) ? shardView(A, 1).stats : A.stats, bk = Object.keys(CS).reduce(function (m, k) { return CS[k] > CS[m] ? k : m; }, Object.keys(CS)[0]); /* CARRY PICK (gated): from ACTIVATE_CARRYPICK_BLOCK with shards on, pick the stat with the highest CARRIED value (base + half shards), tie = first key; before it, argmax of A.stats exactly as before */
      (B.carried = B.carried || []).push({ from: A.id, species: A.species, stat: bk, value: shardsOn(b) ? shardView(A, 1).stats[bk] : A.stats[bk], block: b, child: kid.id }); } /* POWER SHARDS (gated): carried value = base + half shards */ /* breed carry: parent B (accepting owner, no egg) */
    if (breedV2On(b)) { breedExtras(A, B, sha(bh + tx), kid, b); /* breeding v2 (own streams; nothing above moves) */
      if (twinDraw(sha(bh + tx))) { var tw = breedOne(w, A, B, bh, tx + ':twin', b, owner); [A, B].forEach(function (p) { p.children.push(tw.id); }); /* twins: ONE breed (counts once), second egg = next pet id */
        tw.twinOf = kid.id; kid.twinOf = tw.id; seasonInherit(A, B, tw, bh, tx + ':twin', b); breedExtras(A, B, sha(bh + tx + ':twin'), tw, b); if (twinAlikeOn(b)) { twinAlike(kid, tw, sha(bh + tx)); if (shardsOn(b)) shardTwin(kid, tw); } /* TWINS ALIKE (gated) */
        if (rareTiersOn(b) && kid.hybrid && tw.hybrid && rtRoll('gemini', sha(bh + tx))) [[kid, 'A'], [tw, 'B']].forEach(function (T) { if (T[0].art && !T[0].art.rareTier) { T[0].art.rareTier = 'gemini'; T[0].art.rareSide = T[1]; } }); } } /* GEMINI (gated): one roll for the pair */
    seasonInherit(A, B, kid, bh, tx, b); /* SEASONS (gated): season trait 1 in 7 */
    return kid;
  }
  function resolveRumble(w, R, seedHash) {
    R.done = true; R.seedHash = seedHash; var b = R.seedBlock; w._b = b;
    var ents = R.entrants.map(function (e) { var p = w.byId[e.id]; if (p) liveAt(w, p, b); return p && !fightable(p, b) ? p : null; }).filter(Boolean);
    ents.sort(function (x, y) { var hx = sha(seedHash + ':seat:' + x.id), hy = sha(seedHash + ':seat:' + y.id); return hx < hy ? -1 : 1; });
    R.bracket = [ents.map(function (p) { return p.id; })]; R.rounds = []; R.highlights = [];
    var alive = ents.slice(), round = 0;
    while (alive.length > 1) {
      round++; var next = [], matches = [];
      for (var i = 0; i < alive.length; i += 2) {
        var A = alive[i], B = alive[i + 1]; if (!B) { next.push(A); matches.push({ a: A.id, b: null, winner: A.id, bye: true }); continue; }
        var sa = snapshot(A, w), sb = snapshot(B, w), s = seedHash + ':r' + round + ':' + A.id + ':' + B.id, res = simulateFight(s, sa, sb);
        var win = res.winner === 'a' ? A : B, los = res.winner === 'a' ? B : A, pc = giveRandomPiece(w, los, win, sha(s + ':spoils'), 'rumble week ' + R.week);
        var m = { a: A.id, b: B.id, winner: win.id, loser: los.id, seed: s, turns: res.turns, maxA: res.maxA, maxB: res.maxB, snapA: sa, snapB: sb, spoils: pc ? pc.label : null };
        matches.push(m); next.push(win);
        var sum = function (p) { var t = 0; for (var k in p.stats) t += p.stats[k]; return t; };
        if (sum(win) < sum(los)) R.highlights.push('Upset in round ' + round + ': #' + win.id + ' knocked out #' + los.id);
        if (pc) R.highlights.push('#' + win.id + ' took ' + pc.label + ' from #' + los.id);
      }
      R.rounds.push(matches); alive = next; R.bracket.push(alive.map(function (p) { return p.id; }));
    }
    if (alive.length === 1) {
      var champ = alive[0]; R.champion = champ.id; champ.crownUntil = b + WEEK; champ.trophies.push('Rumble champion wk ' + R.week);
      var last = R.rounds[R.rounds.length - 1] || [], semis = R.rounds[R.rounds.length - 2] || [];
      var top = [champ.id]; last.forEach(function (m) { if (m.loser) top.push(m.loser); }); semis.forEach(function (m) { if (m.loser) top.push(m.loser); });
      R.top = top;
      top.forEach(function (id, k) { var p = w.byId[id], it = { id: 'rumble-trophy', label: (k === 0 ? 'Gold' : k === 1 ? 'Silver' : 'Bronze') + ' Rumble trophy wk ' + R.week, slot: 'hand', tier: 2 };
        var g = w.items['g' + w.nextItem] = trk(w, { gid: 'g' + (w.nextItem++), item: it.id, label: it.label, slot: 'hand', tier: 2, legendary: false, owner: p.owner, on: null, src: 'trophy' }); if (k > 0) p.trophies.push(it.label); });
      R.highlights.push('FINAL: #' + champ.id + ' is the Royal Rumble champion (crown until block ' + (b + WEEK) + ')');
    }
  }
  function applyOp(w, o) {
    if (o.kind !== 'equip') return; ELIG_B = o.block_index; monoSweep(w, o.block_index); shuffleSweep(w, o.block_index); gaSweep(w, o.block_index); var p = w.byId[o.petId]; if (!p || p.owner !== o.owner) return; liveAt(w, p, o.block_index); if (p.dead || p.released) return;
    var T = w._opT = w._opT || {}; /* GEAR STASH: pieces a local (this-device) equip moved. The page's take-off / wear checks leave them out, because the
     * chain (every other device, and the burn's real result) never saw that move: a burn planned on them could do nothing. */
    if (o.gid == null) { var cur = wornIn(w, p.id, o.slot); if (cur) { T[cur.gid] = 1; cur.on = null; } return; }
    var g = w.items[o.gid]; if (!g || g.owner !== o.owner || graveLocked(w, g, o.block_index)) return; var was = wornIn(w, p.id, g.slot); if (was) T[was.gid] = 1; T[g.gid] = 1; wear(w, p, g);
  }

  /** newWins(w, owner, seen) -> {wins, seen, first}: gear the owner gained since `seen` (a {gid:1} map; null = first look = baseline, no wins).
   *  Covers paid rolls (src 'roll', v2), live-engine rolls incl. free roll tokens before the cutoff (src 'live'), trophies/won pieces. */
  function newWins(w, owner, seen) {
    // identity must survive replays: v2 gids are sequential, so an earlier-ordered burn renumbers later items. Key = creating tx (roll log),
    // live gid for imported pieces, else src+item+slot+occurrence.
    var first = !seen, s = Object.assign({}, seen || {}), out = [], byGid = {}, occ = {};
    (w.log || []).forEach(function (l) { if (l.gid && l.tx) byGid[l.gid] = 'tx:' + l.tx + ':' + (l.wk || l.gid.replace(/^g\d+$/, '')); });
    Object.keys(w.items).forEach(function (gid) { var g = w.items[gid]; if (!g || g.owner !== owner) return;
      var k = g.liveGid != null ? 'L' + g.liveGid : byGid[gid] || (function () { var b = (g.src || '') + ':' + g.item + ':' + g.slot; occ[b] = (occ[b] || 0) + 1; return b + '#' + occ[b]; })();
      if (s[k]) return; s[k] = 1;
      if (!first) out.push({ gid: gid, item: g.item, label: g.label, slot: g.slot, slotName: slotLabel(g.slot), tier: g.tier, tierName: g.legendary ? 'Legendary' : (TIER_LABELS[g.tier] || ''), legendary: !!g.legendary, src: g.src, on: g.on, rolledOn: g.rolledOn }); });
    return { wins: out, seen: s, first: first };
  }
  /** newHatches(w, owner, seen) -> {groups:[{tx, eggs:[pet], n}], seen, first}: pets the owner hatched (single, dozen, case, breeding child)
   *  since `seen` (null = first look = silent baseline), grouped per hatch burn like the live packBox review. Key = hatch tx + position. */
  function newHatches(w, owner, seen) {
    var first = !seen, s = Object.assign({}, seen || {}), g = {}, order = [], pos = {};
    w.pets.forEach(function (p) { if (p.owner !== owner || p.community) return; var tx = String(p.hatchTx || ('id' + p.id)).replace(/:\d+$/, ''); pos[tx] = (pos[tx] || 0) + 1; var k = tx + ':' + pos[tx];
      if (s[k]) return; s[k] = 1; if (first) return;
      if (p.lastGot != null) return; /* post-buy-fixes: bought, gifted or swapped pets are not hatches (marked seen, never shown) */
      if (!g[tx]) { g[tx] = []; order.push(tx); } g[tx].push(p); });
    return { groups: order.map(function (tx) { return { tx: tx, eggs: g[tx], n: g[tx].length }; }), seen: s, first: first };
  }
  // ---------------------------------------------------------------- bulk planners (pure; UI turns plans into burns)
  function feedQueue(w, owner, ids, nextBlock) { // ids null => all hungry. A pet discarded on chain (hdHidden) is left out: the engine refuses to feed it (feedPetNo), Nov 26 2026. From ACTIVATE_FEEDM_BLOCK: always bundled, as many pets per burn as the 34-byte tag fits
    var idSet = ids ? new Set(ids) : null; /* bigfix: Set lookup (same result as ids.indexOf, O(1) instead of O(n) per pet) */
    var ps = w.pets.filter(function (p) { return p.owner === owner && p.hungry && !mythicNoMeal(p) && !hdHidden(p, owner, nextBlock != null ? nextBlock : w.tip) && burnMeal(p, (w.tip || 0) + 1) && (!idSet || idSet.has(p.id)); }); /* burnMeal: from the real next block (nextBlock may be an old block to plan old tags) */
    ps = firstMythicCut(w, owner, ps, (w.tip || 0) + 1);
    var nb = nextBlock != null ? nextBlock : (w.tip || 0);  /* bundle only once the chain TIP itself is >= ACTIVATE_FEEDM_BLOCK (no tip -> 0 -> single feeds) */
    if (nb < ACTIVATE_FEEDM_BLOCK || ps.length < 2) return ps.map(function (p) { return { tag: 'pet:feed:' + p.id, amount: p.nextMeal, petId: p.id, label: 'Feed #' + p.id }; });
    if (feedAllOn(nb)) { ps = ps.filter(function (p) { return !(questOn(nb) && questAway(p, nb)); }); if (ps.length) { var fa = feedAllPlan(w, owner, ps, nb, true), fp = ps.length > 1 ? feedPlan(ps, retireOn(nb)) : null; /* feed-burns-fix: the skip-list sync (pet:sk/su) is one-time and saves (fp-1) burns on each later feed. Use it only if it pays for itself within
       * SYNC_PAYBACK_FEEDS feeds; otherwise feed directly with fp (e.g. 18 pets: 4 burns, not 51 setup + 1). */
      if (!fp || fa.length <= fp.length) return fa; if (fp.length === 1) return fp; return (fa.length - fp.length) / (fp.length - 1) <= SYNC_PAYBACK_FEEDS ? fa : fp; } }
    return feedListOn(nb) ? feedPlan(ps, retireOn(nb)) : feedBatches(ps);
  }
  /** feedListOn(tip): the UI offers pet:fl bundles only once the chain tip has reached FEED_LIST_BLOCK. */
  var SYNC_PAYBACK_FEEDS = 3;
  function feedAllOn(tip) { return tip != null && Number(tip) >= FEED_ALL_BLOCK && !retireOn(Number(tip) + 1); } /* pet:fa / fx / fy / sk / su retired at ACTIVATE_RETIRE_TAGS_BLOCK */
  /** feedAllPlan(w, owner, ps, nb) -> plans feeding exactly ps (the chosen hungry pets) with ONE feed burn.
   * The owner's on-chain feed-skip set (p.skipBy === owner) is what pet:fa leaves out. add = hungry pets not chosen and not yet skipped,
   * del = chosen pets that are skipped. Fits one tag -> [pet:fa | pet:fx:… | pet:fy:…]. Otherwise the set change goes in pet:sk / pet:su
   * burns (one-time, ~27–135 pets each) before ONE pet:fa; once the set matches, every later feed is ONE pet:fa. */
  function skipped(p, owner) { return p.skipBy === owner; }
  function idsTag(pre, ids) { ids = ids.slice().sort(function (a, b) { return a - b; }); var l = pre + ':' + ids.map(b32).join('.'), s0 = ids[0], e = ids[ids.length - 1];
    var nch = Math.floor((e - s0) / 5) + 1, m = null; if ((pre + ':' + s0 + ':').length + nch <= MAX_TAG_BYTES) { var d = []; for (var k = 0; k < nch; k++) d.push(0); ids.forEach(function (x) { var o = x - s0; d[Math.floor(o / 5)] |= 1 << (o % 5); }); m = pre + ':' + s0 + ':' + d.map(b32).join(''); }
    var c = [l, m].filter(function (x) { return x && x.length <= MAX_TAG_BYTES; }).sort(function (a, b) { return a.length - b.length; }); return c[0] || null; }
  function setPlans(pre, ids) { if (!ids.length) return []; var out = []; feedPlan(ids.map(function (id) { return { id: id, nextMeal: 0 }; })).forEach(function (q) { var g = q.petIds || [q.petId]; out.push({ tag: idsTag(pre, g), amount: 1, petIds: g, setOnly: true, label: (pre === 'pet:sk' ? 'Skip ' : 'Unskip ') + g.length + ' pets in feed-all (one-time)' }); }); return out; }
  /** mealBurn(ps) -> the burn amount (8 dp) that pays every meal in ps, ps in the order the replay spends them. The replay takes each meal
   * off a float balance (left -= cost, refused when left + 1e-9 < cost), so over thousands of pets the float error can leave the last pet a few
   * sats short of an exact total (Nov 25 2026: 16,004 pets, 0.00000012 short, the last pet skipped). Sum in whole sats, then walk the same float
   * loop and add any shortfall (plus 1 sat) until every pet is paid. Planner only: the replay is unchanged. */
  function mealBurn(ps) { var sats = 0, i; for (i = 0; i < ps.length; i++) sats += Math.round(ps[i].nextMeal * 1e8);
    for (var tries = 0; tries < 64; tries++) { var left = Math.round(sats) / 1e8, short = 0;
      for (i = 0; i < ps.length; i++) { var c = ps[i].nextMeal; if (left + 1e-9 < c) { short = c - left; break; } left -= c; }
      if (!short) break; sats += Math.ceil(short * 1e8) + 1; }
    return Math.round(sats) / 1e8; }
  function feedAllPlan(w, owner, ps, nb, many) { var want = new Set(ps.map(function (p) { return p.id; }));
    var cand = w.pets.filter(function (p) { return p.owner === owner && p.hungry && !mythicNoMeal(p) && !p.dead && !p.released && !isZ(p) && !(questOn(nb) && questAway(p, nb)); }); /* a pet left out of ps that the rules would feed goes on the skip list (pet:fx), so pet:fa never spends ps's money on it */
    var add = cand.filter(function (p) { return !want.has(p.id) && !skipped(p, owner); }).map(function (p) { return p.id; }), del = ps.filter(function (p) { return skipped(p, owner); }).map(function (p) { return p.id; });
    var ids = ps.map(function (p) { return p.id; }).sort(function (a, b) { return a - b; }), amount = mealBurn(ps.slice().sort(function (a, b) { return a.id - b.id; })); /* feed-all spends in pet-number order */
    function feed(tag) { return { tag: tag, amount: amount, petIds: ids, label: 'Feed ' + ps.length + ' pets (one burn)' }; }
    var tag = !add.length && !del.length ? 'pet:fa' : !del.length ? idsTag('pet:fx', add) : !add.length ? idsTag('pet:fy', del) : null;
    if (tag) return [feed(tag)]; if (!many) return null;
    return setPlans('pet:sk', add).concat(setPlans('pet:su', del), [feed('pet:fa')]); }
  /** frEats(p, nb): a hungry pet that really eats (owner rule Oct 28 2026: Mythics never eat): not ascended, not stage 5, not away on a quest. */
  function frEats(p, nb) { return !!p && p.hungry && !p.ascended && !p.mythicCare && p.stage !== 5 && !(questOn(nb) && questAway(p, nb)) && burnMeal(p, nb); }
  /** burnMeal(p, nb): a hungry pet a feed burn signed now can still pay for when it lands (planner + check before signing; the replay never calls it).
   * Nov 28 2026 (play-test robot, Evan's 40,000 pets at block 977,883): "Do it all in one burn" paid for 135 never-fed hatchlings that starve at
   * the next chain-day turn two blocks later, and for a living zombie (zombies eat pets, never burns), so 10.9M XCPETS fed 135 fewer pets than it
   * said. A pet that starves before nb + FEED_LAND_BLOCKS (the blocks a burn may take to confirm) or is a zombie is left out of every feed plan. */
  var FEED_LAND_BLOCKS = 3;
  function starvesBy(p, b) { return !!p && !p.released && !p.ascended && !p.mythicCare && p.stage !== 5 && !p.mythicGod && !isZ(p) && frClockDead(p, b); }
  function burnMeal(p, nb) { return !!p && !isZ(p) && !starvesBy(p, nb + FEED_LAND_BLOCKS); }
  /** firstMythicCut(w, owner, ps, nb) -> ps, or [the one pet] when a meal in ps makes the owner's FIRST Mythic (planner + check only).
   * Nov 28 2026 (chores-discard / daily-chores tests, red on main): a first Mythic switches on the owner's Mythic discount in the middle of the
   * burn (noteMythicOwner): every pet of theirs at 21,000+ care is a Mythic from that pet on (its meal refused, its money lost), meals of the rest
   * change size (GROW FASTER), and the owner's feed list shrinks, so the next runs burns point at other places ("no pets at those places").
   * So that pet is fed alone; the page plans the rest after it confirms (those big pets are then Mythics for free). */
  function firstMythicPets(w, owner, ps, nb) { if (!mythicDiscountOn(nb) || !w || !owner || (w.mythicOwners && w.mythicOwners[owner] != null && w.mythicOwners[owner] <= nb)) return [];
    return (ps || []).filter(function (p) { if (!p || p.community || p.ascended || p.owner !== owner) return false; var th = petThresholds(w, p, nb), m = mealFor(p.care, p.species, nb, th);
      return m > 0 && p.care < th[5] && p.care + m >= th[5] && th[5] > MYTHIC_DISCOUNT_CARE && (!mythicRaisedOnlyOn(nb) || raisedBy(w, p)); }); }
  function firstMythicCut(w, owner, ps, nb) { var f = firstMythicPets(w, owner, ps, nb); return f.length && ps.length > 1 ? [f.sort(function (a, b) { return a.id - b.id; })[0]] : ps; }
  /** feedRunsPlan(w, owner, ps, nb) -> pet:fr plans (fewest burns) feeding exactly the pets ps, or null (gate off / nothing to do).
   * Each place in the owner's eater list (refList at A = tip) is 1 (feed), 0 (must not eat) or free: a pet already fed this day (when the day
   * does not end within FR_DAY_MARGIN blocks) or away on a quest for 144+ more blocks costs nothing if listed, so a free place joins the runs
   * on both sides when that saves a run. Runs are packed greedily into tags of at most 34 bytes (24 run characters). amount = the sum of that
   * burn's chosen meals (mealBurn: whole sats, never short), the same as every other feed plan. */
  var FR_DAY_MARGIN = 36, FR_BODY = MAX_TAG_BYTES - FR_PREFIX.length - 3;
  function feedRunsPlan(w, owner, ps, nb, bodyMax) { bodyMax = bodyMax || FR_BODY;
    var A = w && w.tip; if (A == null || !ps || !ps.length) return null; nb = nb != null ? nb : A + 1; if (!feedRunsOn(nb)) return null;
    var cut = firstMythicCut(w, owner, ps, nb), fm = cut !== ps && cut.length === 1 ? cut[0].id : null; ps = cut;
    var want = new Map(ps.map(function (p) { return [p.id, p]; })), ref = refList(w, owner, A, nb), keepDay = day(A + FR_DAY_MARGIN) === day(A), got = 0;
    var v = ref.map(function (p) { if (want.has(p.id)) { got++; return 1; } if (p.dead || p.released) return 2;
      if (keepDay && p.feedDays && p.feedDays[day(A)]) return 2; if (questOn(nb) && p.quest && p.quest.end > A + 144) return 2; return 0; });
    if (got !== want.size) return null; /* a chosen pet is not in the eater list: the caller uses the pet-number burns */
    for (var i = 0; i < v.length; i++) if (v[i] === 2) { var j = i; while (j < v.length && v[j] === 2) j++; var fill = i > 0 && v[i - 1] === 1 && j < v.length && v[j] === 1 ? 1 : 0; for (var k = i; k < j; k++) v[k] = fill; i = j - 1; }
    var blocks = []; for (i = 0; i < v.length; i++) if (v[i] === 1) { var s0 = i; while (i < v.length && v[i] === 1) i++; blocks.push([s0, i - s0]); }
    var code = A % FR_ANCHOR_MOD, aa = (code < 32 ? '0' : '') + code.toString(32).toUpperCase(), out = [], cur = null;
    function close() { if (!cur) return; var pids = [], eat = []; cur.bl.forEach(function (bk) { for (var q = bk[0]; q < bk[0] + bk[1]; q++) { var p = want.get(ref[q].id); if (p) { pids.push(p.id); eat.push(p); } } });
      out.push({ tag: FR_PREFIX + aa + ':' + cur.body, amount: mealBurn(eat), petIds: pids, label: 'Feed ' + pids.length + ' pets (one burn)', runs: true, anchor: A }); cur = null; }
    blocks.forEach(function (bk) { var add = cur ? frVar(bk[0] - cur.end) + frVar(bk[1]) : null;
      if (cur && cur.body.length + add.length <= bodyMax) { cur.body += add; cur.bl.push(bk); cur.end = bk[0] + bk[1]; return; }
      close(); cur = { body: frVar(bk[0]) + frVar(bk[1]), bl: [bk], end: bk[0] + bk[1] }; }); /* one run is at most 4 + 4 characters (lists under 65,536 pets) */
    close(); out.forEach(function (p, k) { if (out.length > 1) p.label = 'Feed ' + p.petIds.length + ' pets (burn ' + (k + 1) + ' of ' + out.length + ')'; });
    if (fm != null && out.length) { out[0].firstMythic = fm; out[0].label = 'Feed #' + fm + ' alone: it becomes your first Mythic (feed the rest after it confirms)'; }
    return out.length ? out : null; }
  /** feedRunsIds(w, owner, t, nb): the pet numbers a parsed pet:fr tag points at if it lands at block nb (UI: pending feeds, the guard). */
  function feedRunsIds(w, owner, t, nb) { if (!t || t.action !== 'feedr' || !t.runs) return []; var l = refList(w, owner, frAnchor(nb, t.a), nb), o = [], pos = 0;
    for (var q = 0; q < t.runs.length; q++) { if (q % 2 === 0) { pos += t.runs[q]; continue; } for (var j = 0; j < t.runs[q] && pos < l.length; j++) o.push(l[pos++].id); } return o; }
  /** feedRunsQueue(w, owner, ids, nb) -> the pet:fr plans for the hungry pets that eat among ids (null = all), or null when the gate is off. */
  function feedRunsQueue(w, owner, ids, nb) { nb = nb != null ? nb : (w && w.tip != null ? w.tip + 1 : null); if (!feedRunsOn(nb)) return null; var idSet = ids ? new Set(ids) : null;
    return feedRunsPlan(w, owner, w.pets.filter(function (p) { return p.owner === owner && frEats(p, nb) && (!idSet || idSet.has(p.id)); }), nb); }
  /** pantryPlan(w, owner, o) -> { plans, skipped } or null (gate off / nothing to do). o.amount = XCPETS to add, o.add / o.del = pet numbers to put
   * on / take off the list, o.clear = empty the list (sent alone: burns in one block may confirm in any order). Picks are pet:pp / pet:px runs over the
   * owner's eater list at A = tip (exact places, packed into 34-byte tags); a pet outside that list (Mythic, dead, discarded, not yours) can't be
   * picked and is returned in skipped. The amount rides on the first burn; any other burn carries 1 dander (it goes in the pantry too). */
  function pantryPlan(w, owner, o) { o = o || {}; var A = w && w.tip; if (A == null || !owner) return null; var nb = A + 1; if (!pantryOn(nb)) return null;
    var amt = o.amount > 0 ? r8(o.amount) : 0, out = [], skipped = [];
    if (o.clear) out.push({ tag: PANTRY_CLEAR, amount: PANTRY_DUST, petIds: [], pantry: 'clear', label: 'Empty the pantry list' });
    else { var ref = refList(w, owner, A, nb), pos = {}, code = A % FR_ANCHOR_MOD, aa = (code < 32 ? '0' : '') + code.toString(32).toUpperCase(), bodyMax = MAX_TAG_BYTES - PANTRY_PREFIX.length - 3;
      ref.forEach(function (p, i) { pos[p.id] = i; });
      var runs = function (ids, pre, op) { var at = [], seen = {}; (ids || []).forEach(function (id) { id = Number(id); if (seen[id]) return; seen[id] = 1; if (pos[id] == null) skipped.push(id); else at.push(pos[id]); });
        at.sort(function (x, y) { return x - y; }); var blocks = []; for (var i = 0; i < at.length; i++) { var s0 = at[i], n = 1; while (i + 1 < at.length && at[i + 1] === at[i] + 1) { i++; n++; } blocks.push([s0, n]); }
        var cur = null; function close() { if (!cur) return; var pids = []; cur.bl.forEach(function (bk) { for (var q = bk[0]; q < bk[0] + bk[1]; q++) pids.push(ref[q].id); });
          out.push({ tag: pre + aa + ':' + cur.body, amount: PANTRY_DUST, petIds: pids, anchor: A, runs: true, pantry: op, label: (op === 'add' ? 'Put ' : 'Take ') + pids.length + ' pet' + (pids.length === 1 ? '' : 's') + (op === 'add' ? ' on' : ' off') + ' the pantry list' }); cur = null; }
        blocks.forEach(function (bk) { var add = cur ? frVar(bk[0] - cur.end) + frVar(bk[1]) : null;
          if (cur && cur.body.length + add.length <= bodyMax) { cur.body += add; cur.bl.push(bk); cur.end = bk[0] + bk[1]; return; }
          close(); cur = { body: frVar(bk[0]) + frVar(bk[1]), bl: [bk], end: bk[0] + bk[1] }; }); close(); };
      runs(o.del, PANTRY_DEL_PREFIX, 'del'); runs(o.add, PANTRY_PREFIX, 'add'); }
    if (!out.length) { if (!amt) return skipped.length ? { plans: [], skipped: skipped } : null; out.push({ tag: PANTRY_FILL, amount: amt, petIds: [], pantry: 'fill', label: 'Fill the pantry' }); }
    else if (amt) { out[0].amount = amt; }
    if (out.length > 1) out.forEach(function (p, k) { p.label += ' (burn ' + (k + 1) + ' of ' + out.length + ')'; });
    return { plans: out, skipped: skipped }; }
  /** pantryInfo(w, owner, nb) -> the owner's pantry for the UI: balance, list, how many listed pets will eat next feed day, their meal cost
   * at today's price and roughly how many days the balance lasts (meals grow as pets grow, so it is an estimate). null when the gate is off. */
  function pantryInfo(w, owner, nb) { if (!w || !owner) return null; nb = nb != null ? nb : (w.tip || 0) + 1; if (!pantryOn(nb) && !(w.pantry && w.pantry[owner])) return null;
    var P = (w.pantry && w.pantry[owner]) || { bal: 0, paid: 0, spent: 0, meals: 0, ids: [], last: null }, eat = [], daily = 0, wait = 0;
    P.ids.forEach(function (id) { var z = w.byId && w.byId[id]; if (!z) { wait++; return; } var ok = !z.community && !z.released && z.owner === owner && !z.dead && !hdHidden(z, owner, nb) && !isZ(z) && !z.ascended && !z.mythicCare && z.stage !== 5;
      if (!ok) { wait++; return; } var m = mealFor(z.care, z.species, nb, petThresholds(w, z, nb)); if (m > 0) { eat.push(z.id); daily += mealCost(w, z, m, nb); } });
    daily = r8(daily); return { on: pantryOn(nb), gate: ACTIVATE_PANTRY_BLOCK, bal: P.bal, paid: P.paid, spent: P.spent, meals: P.meals, ids: P.ids.slice(), eat: eat, idle: wait, daily: daily,
      days: daily > 0 ? Math.floor((P.bal + 1e-9) / daily) : null, last: P.last, nextFeed: dayStart(day(nb) + 1) }; }
  /** dailyChoresPlan(w, owner, nb, o) -> { plans, parts } or null (gate off / nothing to do). o.spins (default true) = add 'use all saved spins'.
   * The first burn is pet:dc:F[:AA:RUNS] (WAGMI if not said today + feed runs that fit 22 run characters + use all spins); any pets that do not
   * fit go in normal pet:fr burns after it (same plan as Feed all, packed to 22 characters so the first burn can carry the flags). */
  var DC_BODY = MAX_TAG_BYTES - DC_PREFIX.length - 2 - 3;
  function dailyChoresPlan(w, owner, nb, o) { o = o || {}; var A = w && w.tip; if (A == null || !owner) return null; nb = nb != null ? nb : A + 1; if (!choresOn(nb)) return null;
    var wg = !(w.wagmi && wagmiDaysNow(w.wagmi[owner])[day(nb)]), sp = o.spins !== false && !spinTargetOn(nb), f = (wg ? DC_WAGMI : 0) | (sp ? DC_SPINS : 0);
    var ps0 = w.pets.filter(function (p) { return p.owner === owner && frEats(p, nb) && (!o.ids || o.ids.indexOf(p.id) >= 0); }), ps = firstMythicCut(w, owner, ps0, nb), fmId = ps !== ps0 ? ps[0].id : null, inRef = new Set(refList(w, owner, A, nb).map(function (p) { return p.id; }));
    var left = ps.filter(function (p) { return !inRef.has(p.id); }); ps = ps.filter(function (p) { return inRef.has(p.id); }); /* a pet outside the eater list goes in a pet-number feed burn after the chores (same as Feed all) */
    var fr = ps.length ? feedRunsPlan(w, owner, ps, nb, DC_BODY) : null, extra = left.length ? feedQueue(w, owner, left.map(function (p) { return p.id; }), nb) : [];
    if (!fr && !extra.length && !wg && !(sp && spinsLeft(w, owner, nb) > 0)) return null;
    var first = fr ? fr[0] : null, tag = DC_PREFIX + f + (first ? ':' + first.tag.slice(FR_PREFIX.length) : '');
    if (!first && !f) return extra.length ? { plans: extra, parts: { wagmi: false, feed: 0, spins: false }, oldBurns: extra.length } : null;
    var head = { tag: tag, amount: first ? Math.max(first.amount, COSTS.wagmi) : COSTS.wagmi, petIds: first ? first.petIds : [], anchor: first ? first.anchor : undefined, runs: !!first, chores: true,
      label: 'Daily chores' + (fr && fr.length > 1 ? ' (burn 1 of ' + fr.length + ')' : ''), parts: { wagmi: wg, feed: first ? first.petIds.length : 0, spins: sp, firstMythic: fmId, waiting: fmId != null ? ps0.length - 1 : 0 } };
    var rest = (fr || []).slice(1).concat(extra), nAll = 1 + rest.length; if (nAll > 1) head.label = 'Daily chores (burn 1 of ' + nAll + ')';
    rest.forEach(function (p, k) { var c = p.petIds ? p.petIds.length : 1; p.label = (c === 1 ? 'Feed #' + (p.petId || p.petIds[0]) : 'Feed ' + c + ' pets') + ' (burn ' + (k + 2) + ' of ' + nAll + ')'; });
    return { plans: [head].concat(rest), parts: head.parts, oldBurns: (fr ? fr.length : 0) + extra.length + (wg ? 1 : 0) + (sp && spinsLeft(w, owner, nb) > 0 ? 1 : 0) }; }
  function feedListOn(tip) { return tip != null && Number(tip) >= FEED_LIST_BLOCK; } /* pet:fm windows stay; pet:fl lists are left out from ACTIVATE_RETIRE_TAGS_BLOCK (feedPlan noFl) */
  function b32(n) { return Number(n).toString(32).toUpperCase(); }
  /** feedPlan(pets) (FEED_LIST_BLOCK on): fewest burns. Sorted by id, split into consecutive groups by DP; each group is one pet:feed (1 pet),
   * one pet:fm window (dense run) or one pet:fl list (scattered), whichever fits in 34 bytes. Ties: fewer tag bytes, then fm before fl.
   * amount = the sum of the group's meals (mealBurn: whole sats, never short), same as feedBatches. */
  function feedPlan(ps, noFl) { var job = feedPlanJob(ps, noFl); job.step(Infinity); return job.result(); }
  /** feedPlanJob(pets): the feedPlan DP, resumable (bigfix 2026-10-20) so the UI can run it in slices and show progress. Same output as before. */
  function feedPlanJob(ps, noFl) {
    ps = ps.slice().sort(function (a, b) { return a.id - b.id; }); var n = ps.length, best = [{ c: 0, by: 0 }], j = 0;
    /* bigfix 2026-10-20: the DP only compares tag lengths, so lengths are worked out in O(1) (prefix sums of the base-32 id lengths)
     * and the tag text is built only for the groups that are picked. Same choices and same tags as the old enc(). */
    var bl = [0]; for (var q = 0; q < n; q++) bl.push(bl[q] + b32(ps[q].id).length);
    function encLen(i, j) { /* -> { len, kind: 'one' | 'fm' | 'fl' } or null; ties: fm before fl (the old stable sort) */
      var s = ps[i].id, e = ps[j].id; if (i === j) return { len: ('pet:feed:' + s).length, kind: 'one' };
      var best0 = null, fmLen = ('pet:fm:' + s + ':').length + Math.floor((e - s) / 5) + 1; if (fmLen <= MAX_TAG_BYTES) best0 = { len: fmLen, kind: 'fm' };
      var flLen = 'pet:fl:'.length + (bl[j + 1] - bl[i]) + (j - i); if (!noFl && flLen <= MAX_TAG_BYTES && (!best0 || flLen < best0.len)) best0 = { len: flLen, kind: 'fl' };
      return best0; }
    function encTag(i, j, kind) { var s = ps[i].id, e = ps[j].id; if (kind === 'one') return 'pet:feed:' + s;
      if (kind === 'fl') return 'pet:fl:' + ps.slice(i, j + 1).map(function (p) { return b32(p.id); }).join('.');
      var nch = Math.floor((e - s) / 5) + 1, d = []; for (var k = 0; k < nch; k++) d.push(0); for (k = i; k <= j; k++) { var o = ps[k].id - s; d[Math.floor(o / 5)] |= 1 << (o % 5); }
      return 'pet:fm:' + s + ':' + d.map(b32).join(''); }
    function step(maxJ) { var stop = Math.min(n, j + maxJ);
      for (; j < stop; j++) { best[j + 1] = null;
        for (var i = j; i >= 0; i--) { var t = encLen(i, j); if (!t) { if (j - i > 30) break; continue; } var pr = best[i]; if (!pr) continue;
          var c = { c: pr.c + 1, by: pr.by + t.len, i: i, kind: t.kind }; if (!best[j + 1] || c.c < best[j + 1].c || (c.c === best[j + 1].c && c.by < best[j + 1].by)) best[j + 1] = c; } }
      return j >= n; }
    function result() {
    var out = [], at = n; while (at > 0) { var x = best[at]; x.tag = x.tag || encTag(x.i, at - 1, x.kind); var grp = ps.slice(x.i, at), amount = mealBurn(grp);
      out.unshift(grp.length === 1 ? { tag: x.tag, amount: amount, petId: grp[0].id, label: 'Feed #' + grp[0].id } : { tag: x.tag, amount: amount, petIds: grp.map(function (p) { return p.id; }), label: 'Feed ' + grp.length + ' pets' }); at = x.i; }
    out.forEach(function (p, k) { if (out.length > 1) p.label += ' (burn ' + (k + 1) + ' of ' + out.length + ')'; });
    return out; }
    return { step: step, result: result, total: n, done: function () { return j; } };
  }
  /** feedQueueAsync(w, owner, ids, nextBlock, onProgress(done, total)) -> Promise of the same plans as feedQueue, built in ~40 ms slices
   *  with a yield between them so the page never freezes (bigfix 2026-10-20, UI helper; rules unchanged). */
  function feedQueueAsync(w, owner, ids, nextBlock, onProgress) {
    var idSet = ids ? new Set(ids) : null, ps = w.pets.filter(function (p) { return p.owner === owner && p.hungry && !mythicNoMeal(p) && !hdHidden(p, owner, nextBlock != null ? nextBlock : w.tip) && burnMeal(p, (w.tip || 0) + 1) && (!idSet || idSet.has(p.id)); }); ps = firstMythicCut(w, owner, ps, (w.tip || 0) + 1); var nb = nextBlock != null ? nextBlock : (w.tip || 0);
    if (nb < ACTIVATE_FEEDM_BLOCK || ps.length < 2 || !feedListOn(nb) || feedAllOn(nb)) return Promise.resolve(feedQueue(w, owner, ids, nextBlock));
    var job = feedPlanJob(ps, retireOn(nb));
    return new Promise(function (res, rej) { (function go() { try { var t0 = Date.now(), fin = false, k = 50;
        while (!fin && Date.now() - t0 < 40) fin = job.step(k);
        if (onProgress) onProgress(job.done(), job.total); if (fin) return res(job.result()); setTimeout(go, 0); } catch (e) { rej(e); } })(); });
  }
  /** feedBatches(pets) -> pet:fm:START:MASK plans (<= 34 bytes), amount = the sum of those pets' meals (mealBurn: whole sats, never short). */
  function feedBatches(ps) {
    ps = ps.slice().sort(function (a, b) { return a.id - b.id; }); var out = [], i = 0;
    while (i < ps.length) {
      var start = ps[i].id, cap = MAX_TAG_BYTES - ('pet:fm:' + start + ':').length, maxId = start + 5 * cap - 1, inB = [];
      while (i < ps.length && ps[i].id <= maxId) inB.push(ps[i++]);
      var amount = mealBurn(inB);
      if (inB.length === 1) { out.push({ tag: 'pet:feed:' + start, amount: amount, petId: start, label: 'Feed #' + start }); continue; }
      var d = []; inB.forEach(function (p) { var o = p.id - start, j = Math.floor(o / 5); while (d.length <= j) d.push(0); d[j] |= 1 << (o % 5); });
      out.push({ tag: 'pet:fm:' + start + ':' + d.map(function (v) { return v.toString(32).toUpperCase(); }).join(''), amount: amount, petIds: inB.map(function (p) { return p.id; }), label: 'Feed ' + inB.length + ' pets' });
    }
    out.forEach(function (p, k) { if (out.length > 1) p.label += ' (burn ' + (k + 1) + ' of ' + out.length + ')'; });
    return out;
  }
  function rollQueue(w, owner, ids, n) { var out = [], idS = new Set(ids); w.pets.forEach(function (p) { if (p.owner !== owner || !idS.has(p.id) || p.dead || p.released) return;
    for (var i = 0; i < (n || 1); i++) out.push(wheelOn((w.tip || 0) + 1) ? { tag: 'pet:spin', amount: COSTS.roll, label: 'Pepe Wheel spin (random pet)' } : { tag: 'pet:roll:' + p.id, amount: COSTS.roll, petId: p.id, label: 'Gear roll #' + p.id }); }); return out; } /* from ACTIVATE_WHEEL_RANDOM_BLOCK a roll is a wheel spin (random pet) */
  /** crollOn(tip): the play page offers the community roll only once the chain tip has reached ACTIVATE_CROLL_BLOCK (unknown tip => off). */
  function crollOn(tip) { return tip != null && Number(tip) >= ACTIVATE_CROLL_BLOCK; }
  function communityRollPlan(slot, tip) { var code = slot ? String(slot).toUpperCase() : ''; if (code && tip != null && Number(tip) >= ACTIVATE_SLOTNAME_BLOCK) { var nm = (SLOT_LABELS[code.toLowerCase()] || '').toUpperCase(); if (SLOT_NAME_CODES[nm]) code = nm; } var tag = 'pet:c:roll' + (code ? ':' + code : ''); return { tag: tag, amount: COSTS.croll, label: 'Community gear roll' }; }
  /** communityGear(w) -> worn community item ids (newest roll per slot, slot order). */
  function communityGear(w) { var g = (w.community && w.community.gear) || {}; return V2_SLOTS.filter(function (s) { return g[s]; }).map(function (s) { return g[s].item; }); }
  function communityFeedPlan(amount) { var scaled = UI_COSTS.feedMin !== COSTS.feedMin; amount = scaled ? r8(Number(amount)) : Math.floor(Number(amount)); if (!(amount + (scaled ? 5e-9 : 0) >= UI_COSTS.feedMin)) return { ok: false, error: 'minimum community feed is ' + UI_COSTS.feedMin }; /* halving: UI_COSTS = price at the next block */ return { ok: true, tag: 'pet:feed', amount: amount }; }
  /** autoEquipOps: for each selected pet and open slot, wear the best free (inventory) eligible item of the owner. */
  function autoEquipOps(w, owner, ids, block) {
    var used = {}, ops = [];
    w.pets.forEach(function (p) { if (p.owner !== owner || ids.indexOf(p.id) < 0 || p.dead) return;
      p.openSlots.concat(p.species === 'wizard' && slotOpen(p, 'weapon') ? ['weapon'] : []).forEach(function (sl) { var cur = wornIn(w, p.id, sl), best = cur;
        w.itemList.forEach(function (g) { if (g.owner === owner && g.on == null && !used[g.gid] && g.slot === sl && uiElig(w, g.item, p) && (!best || g.tier > best.tier)) best = g; });
        if (best && best !== cur) { used[best.gid] = 1; ops.push({ kind: 'equip', owner: owner, petId: p.id, slot: sl, gid: best.gid, block_index: block }); } }); });
    return ops;
  }
  /** outfitOps: apply one outfit {slot: itemId} to ALL selected pets. Gear model = the real game's: every piece is a unique instance
   * (one roll = one item, worn by at most one pet), so each pet needs its own free copy. Equips one copy per pet while copies last and
   * reports EVERY pet that did not get a piece, with the reason (never a silent skip). Returns { ops, missing, report }. */
  function outfitOps(w, owner, ids, outfit, block) {
    var used = {}, ops = [], missing = [], got = {};
    function miss(pid, sl, why) { var p = w.byId[pid], it = BY_ID[outfit[sl]] || {}; missing.push({ petId: pid, name: p ? p.name : '?', slot: sl, item: outfit[sl], label: it.label || outfit[sl], why: why }); }
    ids.forEach(function (pid) { var p = w.byId[pid];
      Object.keys(outfit).forEach(function (sl) {
        if (!p || p.owner !== owner || p.released) return miss(pid, sl, 'not your pet');
        if (p.dead) return miss(pid, sl, 'pet is dead (Pet Cemetery)');
        if (!slotOpen(p, sl)) return miss(pid, sl, slotLabel(sl) + ' slot not unlocked yet (capacity ' + p.capacity + ')');
        if (!uiElig(w, outfit[sl], p)) return miss(pid, sl, 'species-only legendary');
        var cur = wornIn(w, pid, sl); if (cur && cur.item === outfit[sl]) { got[sl] = (got[sl] || 0) + 1; return; } // already wearing it
        var g = w.itemList.filter(function (x) { return x.owner === owner && x.on == null && !used[x.gid] && x.item === outfit[sl]; })[0];
        if (!g) return miss(pid, sl, 'no free copy left (each piece is one item; roll more or take one off another pet)');
        used[g.gid] = 1; got[sl] = (got[sl] || 0) + 1; ops.push({ kind: 'equip', owner: owner, petId: pid, slot: sl, gid: g.gid, block_index: block }); }); });
    return { ops: ops, missing: missing, report: outfitReport(ops, missing, ids.length, outfit, got) };
  }
  function outfitReport(ops, missing, n, outfit, got) {
    var lines = Object.keys(outfit).map(function (sl) { var it = BY_ID[outfit[sl]] || {}, m = missing.filter(function (x) { return x.slot === sl; });
      return (it.label || outfit[sl]) + ': ' + (got[sl] || 0) + ' of ' + n + ' pets' + (m.length ? ' — not equipped: ' + m.map(function (x) { return '#' + x.petId + ' ' + x.name + ' (' + x.why + ')'; }).join('; ') : ' ✓'); });
    return { ok: !missing.length, equipped: ops.length, text: lines.join('\n') };
  }
  /** equipCheck(w, owner, petId, itemId) -> { ok, why, gid, from, worn } — the click-to-equip picker's rule (same rules as replay's wear()).
   * Prefers a free (bagged) copy; otherwise moves a copy from another of the owner's pets. */
  /* gear-roots: picker / outfit / auto-equip checks run on a finished world, where ELIG_B is the last burn or op replayed; a new op is stamped
   * with the current tip, so check at max(ELIG_B, w.tip) and restore ELIG_B after. */
  function uiElig(w, it, p) { var keep = ELIG_B, b = Math.max(ELIG_B == null ? 0 : ELIG_B, w && w.tip != null ? w.tip : 0); ELIG_B = b || keep;
    try { return eligible(it, p.species, bodyOf(p), p.tier, p); } finally { ELIG_B = keep; } }
  function equipCheck(w, owner, petId, itemId) {
    var p = w.byId[petId], it = BY_ID[itemId];
    if (!p || p.owner !== owner || p.released) return { ok: false, why: 'not your pet' };
    if (p.dead) return { ok: false, why: 'pet is dead (Pet Cemetery)' };
    if (!it) return { ok: false, why: 'unknown piece' };
    if (!slotOpen(p, it.slot)) return { ok: false, why: slotLabel(it.slot) + ' slot not unlocked yet (capacity ' + p.capacity + '/6 grows with age + care)' };
    if (!uiElig(w, it, p)) return { ok: false, why: (it.origin ? it.origin.charAt(0).toUpperCase() + it.origin.slice(1) : 'species') + '-only legendary' };
    var cur = wornIn(w, p.id, it.slot); if (cur && cur.item === itemId) return { ok: false, worn: true, why: 'already wearing it', gid: cur.gid };
    var mineCopies = (w.itemList || []).filter(function (g) { return g.owner === owner && g.item === itemId; });
    if (!mineCopies.length) return { ok: false, why: 'you own no copy (gear-roll, win fights or the Rumble to get one)' };
    var free = mineCopies.filter(function (g) { return g.on == null; })[0];
    if (free) return { ok: true, gid: free.gid, from: null, copies: mineCopies.length, free: mineCopies.filter(function (g) { return g.on == null; }).length };
    var other = mineCopies.filter(function (g) { var q = w.byId[g.on]; return q && q.id !== p.id && !graveLocked(w, g); })[0];
    return other ? { ok: true, gid: other.gid, from: other.on, copies: mineCopies.length, free: 0 } : { ok: false, why: 'no free copy' };
  }
  /** pickerPieces(w, owner, petId, slot): every piece of the slot with its equip state (owned/free counts + why not). Owned first. */
  function pickerPieces(w, owner, petId, slot) {
    return ALL.filter(function (x) { return x.slot === slot; }).map(function (x) {
      var c = equipCheck(w, owner, petId, x.id), owned = (w.itemList || []).filter(function (g) { return g.owner === owner && g.item === x.id; });
      return { id: x.id, label: x.label, tier: x.tier, legendary: !!x.exclusive, origin: x.origin, owned: owned.length, free: owned.filter(function (g) { return g.on == null; }).length, check: c };
    }).sort(function (a, b) { return (b.check.worn ? 2 : b.check.ok ? 1 : 0) - (a.check.worn ? 2 : a.check.ok ? 1 : 0) || (b.owned > 0) - (a.owned > 0) || b.tier - a.tier || (a.label < b.label ? -1 : 1); });
  }
  /** catalogBySlot(): every gear piece, grouped by slot (V2_SLOTS order). */
  function catalogBySlot() { var o = {}; V2_SLOTS.forEach(function (sl) { o[sl] = ALL.filter(function (x) { return x.slot === sl; }).sort(function (a, b) { return a.tier - b.tier || (a.label < b.label ? -1 : 1); }); }); return o; }
  function hideAtOrBelow(pets, tierIdx) { return tierIdx == null || tierIdx < 0 ? pets : pets.filter(function (p) { return p.tier > tierIdx; }); }
  function familyTree(w, id, depth) { var p = w.byId[id]; if (!p) return null; depth = depth == null ? 3 : depth;
    return { id: p.id, name: p.name, species: p.species, tier: p.tier, parents: depth && p.parents ? p.parents.map(function (x) { return familyTree(w, x, depth - 1); }) : [], children: p.children.slice() }; }
  function buildTag(kind, o) { o = o || {}; var t = { hatch: 'pet:hatch', cfeed: 'pet:feed', feed: 'pet:feed:' + o.petId, roll: 'pet:roll:' + o.petId, spin: 'pet:spin', fight: 'pet:fight:' + o.a + ':' + o.b,
    accept: 'pet:accept:' + o.fightId, rumble: 'pet:rumble:' + o.petId, breed: 'pet:breed:' + o.a + ':' + o.b }[kind]; return t && utf8Len(t) <= MAX_TAG_BYTES ? t : null; }

  /** Ranking-page "where do my pets rank": ranked = [{rank, p}] (rank 1 = best). Returns the owner's entries with "#R of N" and a top/bottom X% note. */
  /** breedPicker(w, owner, tip, selA): cards for the breeding picker. Nakamoto + the community pet are left out silently (rule unchanged).
   * mine = owner's living pets (parent A), partners = every other living pet (parent B); each { p, why } where why = null if selectable. */
  function breedPicker(w, owner, tip, selA, pendIds) { /* pendIds (2026-10-20, display only): { id: 1 } pets in my unconfirmed breed burns -> 'breed burn waiting to confirm' */
    var bq = function (p) { return breedable(p, tip) || (pendIds && pendIds[p.id] ? 'breed burn waiting to confirm' : null); };
    var live = w.pets.filter(function (p) { return !p.dead && !p.released && (p.species !== 'nakamoto' || nakaNormal(tip)) && !p.community; });
    var PA = selA != null ? w.byId[selA] : null, why = function (p) { var r = bq(p); if (!r && selA != null && String(p.id) === String(selA)) r = 'already parent A'; if (!r && PA && breedV2On((tip || 0) + 1)) r = kinWhy(PA, p); if (!r && PA) r = resPairWhy(PA, p, (tip || 0) + 1); return r || null; };
    return { mine: live.filter(function (p) { return p.owner === owner; }).map(function (p) { return { p: p, why: bq(p) || null }; }),
      partners: live.map(function (p) { return { p: p, why: why(p) }; }) }; }
  function myRanks(ranked, owner) { var n = ranked.length;
    return ranked.filter(function (r) { return r.p.owner === owner; }).map(function (r) {
      var top = r.rank <= n - r.rank + 1, pct = Math.max(1, Math.ceil((top ? r.rank : n - r.rank + 1) / n * 100));
      return { rank: r.rank, total: n, id: r.p.id, name: r.p.name, half: top ? 'top' : 'bottom', pct: pct, label: '#' + r.rank + ' of ' + n, note: (top ? 'top ' : 'bottom ') + pct + '%' }; }); }
  return { ACTIVATE_EGG_HATCH_BLOCK: ACTIVATE_EGG_HATCH_BLOCK, eggHatchOn: eggHatchOn, bornCare: bornCare, hatchMealFree: hatchMealFree, eggHatchGate: function () { return ACTIVATE_EGG_HATCH_BLOCK; }, _setEggHatch: function (b) { ACTIVATE_EGG_HATCH_BLOCK = b == null ? null : Number(b); }, ACTIVATE_GEAR_DROPS_BLOCK: ACTIVATE_GEAR_DROPS_BLOCK, dropsOn: dropsOn, dropsGate: function () { return ACTIVATE_GEAR_DROPS_BLOCK; }, _setGearDrops: function (b) { ACTIVATE_GEAR_DROPS_BLOCK = b == null ? null : Number(b); }, LUCKY_DUST: LUCKY_DUST, LUCKY_RARE_AT: LUCKY_RARE_AT, LUCKY_LEG_AT: LUCKY_LEG_AT, PICK_SLOT_CODES: PICK_SLOT_CODES, luckInfo: luckInfo, luckFloor: luckFloor, spinTag: spinTag, PICK_SLOT_OUT: PICK_SLOT_OUT, ACTIVATE_GEAR_STASH_BLOCK: ACTIVATE_GEAR_STASH_BLOCK, GEAR_SETS: GEAR_SETS, SET_BONUS: SET_BONUS, setOfItem: setOfItem, setsIn: setsIn, setsOf: setsOf, stashGate: function () { return ACTIVATE_GEAR_STASH_BLOCK; }, _setGearStash: function (b) { ACTIVATE_GEAR_STASH_BLOCK = b == null ? null : Number(b); }, stashOn: stashOn, stashPreview: stashPreview, stashPlan: stashPlan, gearOffList: gearOffList, wearCheck: wearCheck, gidCode: gidCode, GEAROFF_MAX_IDS: GEAROFF_MAX_IDS, WEAR_MAX: WEAR_MAX, ACTIVATE_GEAR_FORGE_BLOCK: ACTIVATE_GEAR_FORGE_BLOCK, forgeGate: function () { return ACTIVATE_GEAR_FORGE_BLOCK; }, _setGearForge: function (b) { ACTIVATE_GEAR_FORGE_BLOCK = b; }, forgeOn: forgeOn, forgePreview: forgePreview, forgePlan: forgePlan, gearUpMoves: gearUpMoves, dustOf: dustOf, FORGE_COST: FORGE_COST, DUST_ROLL: DUST_ROLL, DUST_OF: DUST_OF, FUSE_N: FUSE_N, ACTIVATE_TRANSFER_GAPS_BLOCK: ACTIVATE_TRANSFER_GAPS_BLOCK, transferGapsGate: function () { return ACTIVATE_TRANSFER_GAPS_BLOCK; }, xferOn: xferOn, _setTransferGaps: function (b) { ACTIVATE_TRANSFER_GAPS_BLOCK = b == null ? null : Number(b); }, ACTIVATE_CARRYPICK_BLOCK: ACTIVATE_CARRYPICK_BLOCK, carryPickGate: function () { return ACTIVATE_CARRYPICK_BLOCK; }, carryPickOn: carryPickOn, _setCarryPick: function (b) { ACTIVATE_CARRYPICK_BLOCK = b == null ? null : Number(b); }, ACTIVATE_SPIN_TARGET_BLOCK: ACTIVATE_SPIN_TARGET_BLOCK, spinTargetGate: function () { return ACTIVATE_SPIN_TARGET_BLOCK; }, spinTargetOn: spinTargetOn, _setSpinTargetActivation: function (b) { ACTIVATE_SPIN_TARGET_BLOCK = b; }, spinList: spinList, spinTargetPlans: spinTargetPlans, REWEAR_GRANTS: REWEAR_GRANTS, rewearGrant: rewearGrant, rewearPlan: rewearPlan, rewearPlans: rewearPlans,
    ACTIVATE_BORP_BLOCK: ACTIVATE_BORP_BLOCK, borpGate: function () { return ACTIVATE_BORP_BLOCK; }, borpOn: borpOn, isBorpPair: isBorpPair, _setBorp: function (b) { ACTIVATE_BORP_BLOCK = b == null ? null : Number(b); },
    ACTIVATE_TWIN_ALIKE_BLOCK: ACTIVATE_TWIN_ALIKE_BLOCK, twinAlikeGate: function () { return ACTIVATE_TWIN_ALIKE_BLOCK; }, twinAlikeOn: twinAlikeOn, twinAlike: twinAlike, _setTwinAlike: function (b) { ACTIVATE_TWIN_ALIKE_BLOCK = b == null ? null : Number(b); },
    ACTIVATE_ONEOFONE_CROSS_BLOCK: ACTIVATE_ONEOFONE_CROSS_BLOCK, crossGate: function () { return ACTIVATE_ONEOFONE_CROSS_BLOCK; }, crossOn: crossOn, crossOf: crossOf, crossLabel: crossLabel, petSpeciesLabel: petSpeciesLabel, ACTIVATE_SPECIAL_PAIR_BLOCK: ACTIVATE_SPECIAL_PAIR_BLOCK, specialPairOn: specialPairOn, specialPairOf: specialPairOf, _setSpecialPair: function (b) { ACTIVATE_SPECIAL_PAIR_BLOCK = b; }, ACTIVATE_SPECIAL_PAIR_RETRO_BLOCK: ACTIVATE_SPECIAL_PAIR_RETRO_BLOCK, ACTIVATE_WAGMI_DAYS_FIX_BLOCK: ACTIVATE_WAGMI_DAYS_FIX_BLOCK, wagmiFixOn: wagmiFixOn, SP_PAIR_RETRO: SP_PAIR_RETRO, spPairRetro: spPairRetro, ACTIVATE_RAGNAR_GIFT_BLOCK: ACTIVATE_RAGNAR_GIFT_BLOCK, RAGNAR_GIFT: RAGNAR_GIFT, ragnarGift: ragnarGift, _setRagnarGift: function (b) { ACTIVATE_RAGNAR_GIFT_BLOCK = b; }, _setSpecialPairRetro: function (b) { ACTIVATE_SPECIAL_PAIR_RETRO_BLOCK = b; }, CROSS_PLANS: CROSS_PLANS, _jackpotEgg: jackpotEgg, _setOneOfOneCross: function (b) { ACTIVATE_ONEOFONE_CROSS_BLOCK = b == null ? null : Number(b); },
    retireGate: function () { return ACTIVATE_RETIRE_TAGS_BLOCK; }, retireOn: retireOn, retiredAt: retiredAt, retiredUI: function (w) { return retireOn(((w && w.tip) || 0) + 1); }, RETIRED_ACTIONS: RETIRED_ACTIONS, _setRetireActivation: function (b) { ACTIVATE_RETIRE_TAGS_BLOCK = b == null ? null : Number(b); },
    crumbleGoneGate: function () { return ACTIVATE_CRUMBLE_GONE_BLOCK; }, crumbleGoneOn: crumbleGoneOn, crumbleKeeps: crumbleKeeps, _setCrumbleGoneActivation: function (b) { ACTIVATE_CRUMBLE_GONE_BLOCK = b == null ? null : Number(b); }, retireDeadGate: function () { return ACTIVATE_RETIRE_DEAD_BLOCK; }, retireDeadOn: retireDeadOn, RETIRE_DEAD_DAYS: RETIRE_DEAD_DAYS, retireSpareWhy: retireSpareWhy, retireSpareFlags: retireSpareFlags, retireRareSpecies: retireRareSpecies, retireDeadDue: retireDeadDue, retireDeathClock: retireDeathClock, retireDeadBanner: retireDeadBanner, _retireDeadSweep: retireDeadSweep, _setRetireDeadActivation: function (b) { ACTIVATE_RETIRE_DEAD_BLOCK = b == null ? null : Number(b); RETIRE_RARE_SPECIES = null; },
    grindGate: function () { return ACTIVATE_GRIND_BLOCK; }, grindOn: grindOn, grindWhy: grindWhy, grindList: grindList, grindPreview: grindPreview, grindPlan: grindPlan, _setGrindActivation: function (b) { ACTIVATE_GRIND_BLOCK = b == null ? null : Number(b); }, _sausageTierTest: sausageTier, GRIND: { COST: GRIND_COST, MAX: GRIND_MAX, MEAT: GRIND_MEAT, SPIN_EVERY: GRIND_SPIN_EVERY, EGG_EVERY: GRIND_EGG_EVERY, SAUSAGE_10K: GRIND_SAUSAGE_10K, GOLD_PER_PET: GRIND_GOLD_PER_PET, GOLD_MAX: GRIND_GOLD_MAX },
    grind2Gate: function () { return ACTIVATE_GRIND2_BLOCK; }, aspieGate: function () { return ACTIVATE_ASPIE_BLOCK; }, aspieOn: aspieOn, _setAspieActivation: function (b) { ACTIVATE_ASPIE_BLOCK = b == null ? null : Number(b); }, _asArt: asArt, _aspieChild: aspieChild, _grinderSpecialArt: grinderSpecialArt, grind2On: grind2On, _setGrind2Activation: function (b) { ACTIVATE_GRIND2_BLOCK = b == null ? null : Number(b); }, grindGoldOdds: grindGoldOdds,
    GRIND2: { SAUSAGE_10K: GRIND2_SAUSAGE_10K, GOLD_PER_PET: GRIND2_GOLD_PER_PET, GOLD_MAX: GRIND2_GOLD_MAX, SPECIAL_IN: GRIND2_SPECIAL_IN, KEEP: GRIND_KEEP }, _specialEggArt: specialEggArt, _sausageSpecialTest: sausageSpecial,
    ACTIVATE_WELCOME_BLOCK: ACTIVATE_WELCOME_BLOCK, welcomeGate: function () { return ACTIVATE_WELCOME_BLOCK; }, _setWelcomeActivation: function (b) { ACTIVATE_WELCOME_BLOCK = b == null ? null : Number(b); }, welcomeOn: welcomeOn, welcomeOpen: welcomeOpen, welcomeListed: welcomeListed, welcomeInfo: welcomeInfo, welcomePlan: welcomePlan, welcomeWhy: welcomeWhy, welcomeEggArt: welcomeEggArt, WELCOME_LIST: WELCOME_LIST, WELCOME_DAYS: WELCOME_DAYS, WELCOME_EGGS: WELCOME_EGGS, WELCOME_MEALS: WELCOME_MEALS, WELCOME_SNAPSHOT_BLOCK: WELCOME_SNAPSHOT_BLOCK,
    ACTIVATE_LOOT_BLOCK: ACTIVATE_LOOT_BLOCK, lootOn: lootOn, lootInfo: lootInfo, lootPlan: lootPlan, lootRoll: lootRoll, lootChest: lootChest, lootEggArt: lootEggArt, LOOT_TABLE: LOOT_TABLE, LOOT_LABEL: LOOT_LABEL, LOOT_COST: LOOT_COST, lootGate: function () { return ACTIVATE_LOOT_BLOCK; }, _setLootActivation: function (b) { ACTIVATE_LOOT_BLOCK = b == null ? null : Number(b); },
    _setMythicFullActivation: function (b) { ACTIVATE_MYTHIC_FULL_BLOCK = b == null ? null : Number(b); },
    pantryGate: function () { return ACTIVATE_PANTRY_BLOCK; }, pantryOn: pantryOn, pantryPlan: pantryPlan, pantryInfo: pantryInfo, dayStart: dayStart, PANTRY_PREFIX: PANTRY_PREFIX, _pantrySweep: pantrySweep, _setPantryActivation: function (b) { ACTIVATE_PANTRY_BLOCK = b == null ? null : Number(b); },
    dailyChoresGate: function () { return ACTIVATE_DAILY_CHORES_BLOCK; }, choresOn: choresOn, dailyChoresPlan: dailyChoresPlan, DC_PREFIX: DC_PREFIX, DC_BODY: DC_BODY, _setDailyChoresActivation: function (b) { ACTIVATE_DAILY_CHORES_BLOCK = b == null ? null : Number(b); },
    seanceRaisesGate: function () { return ACTIVATE_SEANCE_RAISES_BLOCK; }, seanceOn: seanceOn, _setSeanceRaisesActivation: function (b) { ACTIVATE_SEANCE_RAISES_BLOCK = b; }, cemHeld: cemHeld,
    ACTIVATE_MYTHIC_HEADSTART_BLOCK: ACTIVATE_MYTHIC_HEADSTART_BLOCK, MYTHIC_HEADSTART_BLOCKS: MYTHIC_HEADSTART_BLOCKS, mythicHeadstartGate: function () { return ACTIVATE_MYTHIC_HEADSTART_BLOCK; }, mythicHeadstartOn: mythicHeadstartOn, mythicHeadStart: mythicHeadStart, mythicHeadStartWhy: mythicHeadStartWhy, _setMythicHeadstartActivation: function (b) { ACTIVATE_MYTHIC_HEADSTART_BLOCK = b == null ? null : Number(b); },
    mythicUnleashGate: function () { return ACTIVATE_MYTHIC_UNLEASH_BLOCK; }, mgOn: mgOn, _setMythicUnleashActivation: _setMythicUnleashActivation, ACTIVATE_MYTHIC_ZFEED_BLOCK: ACTIVATE_MYTHIC_ZFEED_BLOCK, mythicZfeedGate: function () { return ACTIVATE_MYTHIC_ZFEED_BLOCK; }, mythicZfeedOn: mythicZfeedOn, _setMythicZfeedActivation: _setMythicZfeedActivation, MZ_FULL_ID: MZ_FULL_ID, _setMythicZFullId: _setMythicZFullId, _setMythicZFullWallet: _setMythicZFullWallet, _grantMythicZFull: grantMythicZFull, MG: MG, MG_COSTS: MG_COSTS, MG_NEVER_EAT: MG_NEVER_EAT,
    mgEdible: mgEdible, mgEdibleWhy: mgEdibleWhy, mgFullBlocks: mgFullBlocks, seatBattleOn: seatBattleOn, seatBattleGate: function () { return ACTIVATE_SEAT_BATTLE_BLOCK; }, _setSeatBattleActivation: _setSeatBattleActivation, mgThroneWhy: mgThroneWhy, mgThroneSendWhy: mgThroneSendWhy, mgThronePlan: mgThronePlan, mgThroneOdds: mgThroneOdds, mgSeatOf: mgSeatOf, mgSafeOn: mgSafeOn, mgSafeGate: function () { return ACTIVATE_MG_SAFE_BLOCK; }, _setMgSafeActivation: _setMgSafeActivation, mgSafeMarkWhy: mgSafeMarkWhy, mgWaitWhy: mgWaitWhy, isMythicPet: isMythicPet, mgUnleashWhy: mgUnleashWhy, mgView: mgView, mgPantheon: mgPantheon, mgPlan: mgPlan, mgSendWhy: mgSendWhy, mgSeatsLeft: mgSeatsLeft, isMythicZ: isMythicZ, isMythicFed: isMythicFed, mgPending: mgPending, _mgWard: mgWard, mgBreedCool: mgBreedCool,
    resBreedOnlyGate: function () { return ACTIVATE_RES_BREED_ONLY_BLOCK; }, resBreedOn: resBreedOn, _setResBreedOnlyActivation: function (b) { ACTIVATE_RES_BREED_ONLY_BLOCK = b == null ? null : Number(b); }, RES_BREED_WHY: RES_BREED_WHY, isRes: isRes, resPairWhy: resPairWhy, GOD_LABEL: GOD_LABEL, GOD_PLURAL: GOD_PLURAL, tierLabelOf: tierLabelOf, stageLabelOf: stageLabelOf, GOD_BORN_LABEL: GOD_BORN_LABEL, godBornOf: godBornOf, resurrectRetieGate: function () { return ACTIVATE_RESURRECT_RETIE_BLOCK; }, retieOn: retieOn, _setResurrectRetieActivation: function (b) { ACTIVATE_RESURRECT_RETIE_BLOCK = b == null ? null : Number(b); }, cemeteryGate: function () { return ACTIVATE_CEMETERY_LOOP_BLOCK; }, cemOn: cemOn, _setCemeteryActivation: function (b) { ACTIVATE_CEMETERY_LOOP_BLOCK = b == null ? null : Number(b); }, cemPublicBlock: function () { return CEMETERY_PUBLIC_BLOCK; }, cemPublic: cemPublic, _setCemeteryPublic: function (b) { CEMETERY_PUBLIC_BLOCK = b == null ? null : Number(b); }, CEM: { OWNER: CEM_OWNER_ADDR, OWNER_GRAVE: CEM_OWNER_GRAVE, HW_FROM: CEM_HW_FROM, HW_TO: CEM_HW_TO, COSTS: CEM_COSTS, FERAL: CEM_FERAL_BLOCKS, CRUMBLE: CEM_CRUMBLE_BLOCKS, POOL: CEM_POOL_BLOCKS, PET_SHARE: CEM_PET_SHARE, GEAR_SHARE: CEM_GEAR_SHARE, MEAL_SHARE: CEM_MEAL_SHARE, GRAVE_FACTOR: CEM_GRAVE_FACTOR, CAP: CEM_CAP, CAP_RES: CEM_CAP_RES, STEAL: CEM_STEAL, POINTS: CEM_POINTS, RES_MIN: CEM_RES_MIN, MILESTONES: CEM_MILESTONES }, cemHw: cemHw, cemCost: cemCost, isZ: isZ, cemView: cemView, cemPreview: cemPreview, cemPlan: cemPlan, cemHuntPlan: cemHuntPlan, huntRulesOn: huntRulesOn, huntRulesGate: function () { return ACTIVATE_HUNT_RULES_BLOCK; }, _setHuntRulesActivation: function (b) { ACTIVATE_HUNT_RULES_BLOCK = b == null ? Infinity : Number(b); }, zombieClockGate: function () { return ACTIVATE_ZOMBIE_CLOCK_BLOCK; }, zombieClockOn: zombieClockOn, _setZombieClockActivation: function (b) { ACTIVATE_ZOMBIE_CLOCK_BLOCK = b == null ? null : Number(b); }, huntQuote: huntQuote, huntGrudge: huntGrudge, cemGraveWhy: cemGraveWhy, _setCemOwnerTest: function (a, g) { CEM_OWNER_ADDR = a; CEM_OWNER_GRAVE = Number(g); }, _cemGainTest: cemGain, cemGraves: cemGraves, cemSendWhy: cemSendWhy, cemHuntWhy: cemHuntWhy, cemOfferWhy: cemOfferWhy, cemGearWhy: cemGearWhy, cemResInfo: cemResInfo, cemMilestone: cemMilestone, cemExact: cemExact, _lookSweep: lookSweep, lookPickGate: function () { return ACTIVATE_LOOK_PICK_BLOCK; }, lookPickOn: lookPickOn, _setLookPickActivation: function (b) { ACTIVATE_LOOK_PICK_BLOCK = b == null ? null : Number(b); }, LOOK_CODES: LOOK_CODES, LOOK_MAX_PAIRS: LOOK_MAX_PAIRS, lookDef: lookDef, lookCode: lookCode, ownedLooks: ownedLooks, lookPlan: lookPlan, lookPlans: lookPlans, _lookPick: lookPick, raidGate: function () { return ACTIVATE_RAID_BLOCK; }, raidOn: raidOn, _setRaidActivation: function (b) { ACTIVATE_RAID_BLOCK = b == null ? null : Number(b); }, RAID: { EVERY: RAID_EVERY, LEN: RAID_LEN, CONFIRM: RAID_CONFIRM, MIN: RAID_MIN, RELIC_SPINS: RAID_RELIC_SPINS, STAGE_BONUS: RAID_STAGE_BONUS, TIER_BONUS: RAID_TIER_BONUS, CHIP_PCT: RAID_CHIP_PCT, V2_SPINS: RAID_V2_SPINS, V2_DIV: RAID_V2_DIV }, seasonsGate: function () { return ACTIVATE_SEASONS_BLOCK; }, seasonsOn: seasonsOn, seasonAt: seasonAt, seasonInfo: seasonInfo, seasonPlan: seasonPlan, seasonTier: seasonTier, SEASON: { LEN: SEASON_LEN, SUPPLY: SEASON_EGG_SUPPLY, WALLET_CAP: SEASON_WALLET_CAP, LEGEND_ODDS: SEASON_LEGEND_ODDS, TRAIT_ODDS: SEASON_TRAIT_ODDS, DAY_CAP: SEASON_DAY_CAP, TIERS: SEASON_TIERS, TIER_NAMES: SEASON_TIER_NAMES, PTS: SEASON_PTS, TABLE: SEASON_TABLE }, _setSeasonsActivation: function (b) { ACTIVATE_SEASONS_BLOCK = b == null ? null : Number(b); }, _setSeasonTable: function (t) { SEASON_TABLE = t; }, _seasonInherit: seasonInherit, raidV2Gate: function () { return ACTIVATE_RAID_V2_BLOCK; }, raidV2On: raidV2On, raidHpAt: raidHpAt, _setRaidV2Activation: function (b) { ACTIVATE_RAID_V2_BLOCK = b == null ? null : Number(b); }, raidUpgradeGate: function () { return ACTIVATE_RAID_UPGRADE_BLOCK; }, _setRaidUpgradeActivation: function (b) { ACTIVATE_RAID_UPGRADE_BLOCK = b == null ? null : Number(b); }, RAID_BOSSES: RAID_BOSSES, RAID_EVENT_BOSS: RAID_EVENT_BOSS, raidBossById: raidBossById, raidOpenOf: raidOpenOf, raidNoAt: raidNoAt, raidEventAt: raidEventAt, raidBossFor: raidBossFor, raidMult: raidMult, raidCrit: raidCrit, raidDamage: raidDamage, raidWhy: raidWhy, raidInfo: raidInfo, raidPlan: raidPlan, earnGate: function () { return ACTIVATE_EARN_BLOCK; }, earnOn: earnOn, _setEarnActivation: function (b) { ACTIVATE_EARN_BLOCK = b == null ? null : Number(b); }, EARN: EARN, EARN_LOOKS: EARN_LOOKS, earnedLooks: earnedLooks, questGate: function () { return ACTIVATE_QUEST_BLOCK; }, questOn: questOn, _setQuestActivation: function (b) { ACTIVATE_QUEST_BLOCK = b == null ? null : Number(b); }, QUESTS: QUESTS, QUEST_CODES: QUEST_CODES, QUEST_TIERS: QUEST_TIERS, FLAME_TIERS: FLAME_TIERS, POB_TIERS: POB_TIERS, questInfo: questInfo, questOdds: questOdds, ACTIVATE_QUEST_SHARDS_BLOCK: ACTIVATE_QUEST_SHARDS_BLOCK, shardsOn: shardsOn, shardsGate: function () { return ACTIVATE_QUEST_SHARDS_BLOCK; }, _setQuestShardsActivation: function (b) { ACTIVATE_QUEST_SHARDS_BLOCK = b == null ? null : Number(b); }, QUEST_SHARDS: QUEST_SHARDS, _shardGrant: shardGrant, _shardInherit: shardInherit, _shardKid: shardKid, _shardTwin: shardTwin, SHARD_CAP: SHARD_CAP, SHARD_STAT_MAX: SHARD_STAT_MAX, shardSum: shardSum, shardRoom: shardRoom, shardView: shardView, QUEST_STAT_CAP: QUEST_STAT_CAP, questWhy: questWhy, questCost: questCost, questAway: questAway, questNap: questNap, questBusyWhy: questBusyWhy, walletBurned: walletBurned, flameTierOf: flameTierOf, flameLooksOf: flameLooksOf, pobOf: pobOf, shownLooks: shownLooks, isMythic: isMythic, questPlan: function (id, code, w, b) { var p = w && w.byId[id], free = !!(p && p.freeQuest && !(p.questHist && p.questHist.length)); return { tag: 'pet:quest:' + id + ':' + code, amount: free ? QUEST_FREE_MIN : costAt(w, QUESTS[code].base, b), label: QUESTS[code].name + ' #' + id + (free ? ' (free)' : '') }; }, auraPlan: function (id, on) { return { tag: 'pet:aura:' + id + ':' + (on ? 'on' : 'off'), amount: QUEST_FREE_MIN, label: (on ? 'Lights On' : 'Lights Out') + ' #' + id }; }, oneTieOn: oneTieOn, rebindGuardOn: rebindGuardOn, rebindGate: function () { return ACTIVATE_DEED_REBIND_BLOCK; }, _setRebindActivation: function (v) { ACTIVATE_DEED_REBIND_BLOCK = v == null ? null : Number(v); }, mintTiesOn: mintTiesOn, oneTieGate: function () { return ACTIVATE_ONE_TIE_PATH_BLOCK; }, _setOneTieActivation: function (v) { ACTIVATE_ONE_TIE_PATH_BLOCK = v == null ? null : Number(v); }, holderAt: holderAt, tokenOnly: function () { return TOKEN_ONLY; }, _setTokenOnly: function (v) { TOKEN_ONLY = !!v; }, petFilter: petFilter, petFilterMatch: petFilterMatch, petFilterSort: petFilterSort, OLD_MONEY_LABEL: OLD_MONEY_LABEL, oldMoney: oldMoney, oldMoneyBefore: function () { return ACTIVATE_BREED_135_BLOCK; }, ACTIVATE_SALES_BLOCK: ACTIVATE_SALES_BLOCK, salesGate: function () { return ACTIVATE_SALES_BLOCK; }, salesOn: salesOn, _setSalesActivation: function (b) { ACTIVATE_SALES_BLOCK = b; }, SALE_EXPIRY: SALE_EXPIRY, SALE_MAX_EXPIRY: SALE_MAX_EXPIRY, SALE_ORDER_LAG: SALE_ORDER_LAG, SALE_UNSELL_SETTLE: SALE_UNSELL_SETTLE, SALE_MIN: SALE_MIN, DEED_MIN: DEED_MIN, DEED_MAX: DEED_MAX, deedOk: deedOk, deedDesc: deedDesc, deedScan: deedScan, deedDescOk: deedDescOk, DEED_URL: DEED_URL, deedTag: deedTag, decTo36: decTo36, b36ToDec: b36ToDec, randomDeed: randomDeed, deedWhy: deedWhy, deedIssueWhy: deedIssueWhy, listWhy: listWhy, unsellWhy: unsellWhy, deedOf: deedOf, sellStep: sellStep, dexIndex: dexIndex, petFree: petFree, saleState: saleState, saleListing: saleListing, openListings: openListings, saleFill: saleFill, mintPlan: mintPlan, deedPlan: deedPlan, listPlan: listPlan, buyPlan: buyPlan, cancelPlan: cancelPlan, unsellTag: unsellTag, unsellPlan: unsellPlan, buyGuard: buyGuard, saleAmountText: saleAmountText, saleExpire: saleExpire, ACTIVATE_GIVE_BLOCK: ACTIVATE_GIVE_BLOCK, GIVE_SETTLE: GIVE_SETTLE, giveOn: giveOn, _setGiveActivation: function (b) { ACTIVATE_GIVE_BLOCK = b; }, spamCityGate: function () { return ACTIVATE_SPAM_CITY_BLOCK; }, rulesGate: function () { return ACTIVATE_SPAM_RULES_BLOCK; }, rulesOn: rulesOn, _setRulesActivation: function (b) { ACTIVATE_SPAM_RULES_BLOCK = b; }, isBurnAddr: isBurnAddr, mintId: mintId, giveGate: function () { return ACTIVATE_GIVE_BLOCK; }, _setSpamCityActivation: function (b) { ACTIVATE_SPAM_CITY_BLOCK = ACTIVATE_GIVE_BLOCK = ACTIVATE_SALES_BLOCK = b; }, giveWhy: giveWhy, giveLocks: giveLocks, giftMoves: giftMoves, givePlan: givePlan, giveBatches: giveBatches, SWAP_WINDOW: SWAP_WINDOW, swapWhy: swapWhy, swapOpen: swapOpen, swapsFor: swapsFor, swapPlan: swapPlan, swapOkPlan: swapOkPlan, swapNoPlan: swapNoPlan, giftsTo: giftsTo, playerNo: playerNo, playerAddr: playerAddr, playerCode: playerCode, parsePlayer: parsePlayer, hiPlan: { tag: 'pet:hi', amount: 0.00000001 },   ACTIVATE_RUGME_BLOCK: ACTIVATE_RUGME_BLOCK, rugGate: function () { return ACTIVATE_RUGME_BLOCK; }, rugOn: rugOn, _setRugActivation: function (b) { ACTIVATE_RUGME_BLOCK = b; }, breed135Gate: function () { return ACTIVATE_BREED_135_BLOCK; }, breed135On: breed135On, breedCost: breedCost, uiBreedFee: uiBreedFee, uiBreedFeeStr: uiBreedFeeStr, rugCost: rugCost, BREED_135: BREED_135, RUG_ACCEPT_COST: RUG_ACCEPT_COST, _setBreed135Activation: function (b) { ACTIVATE_BREED_135_BLOCK = b; }, AD_WINDOW: AD_WINDOW, parseReq: parseReq, reqTag: reqTag, reqText: reqText, meetsReq: meetsReq, petPower: petPower, ownsGear: ownsGear, adState: adState, openAds: openAds, onRug: onRug, adTag: adTag, RUG_AD_COST: RUG_AD_COST, adWhy: adWhy, rugCheck: rugCheck, reqWhy: reqWhy,
    ACTIVATE_DJ_BREED_BLOCK: ACTIVATE_DJ_BREED_BLOCK, djBreedOn: djBreedOn, djBreedGate: function () { return ACTIVATE_DJ_BREED_BLOCK; }, _setDjBreedActivation: function (b) { ACTIVATE_DJ_BREED_BLOCK = b == null ? null : b; }, djRareBreedOn: djRareBreedOn, _setDjRarePoolFrom: function(b){ DJ_RARE_POOL_FROM=b; },
    WEIRD_KINDS:WEIRD_KINDS,weirdBreedRoll:weirdBreedRoll,weirdBreedPick:weirdBreedPick,
    ACTIVATE_RARE_EGGS_BLOCK: ACTIVATE_RARE_EGGS_BLOCK, rareEggsOn: rareEggsOn, rareTicket: rareTicket, rareBucket: rareBucket, rareSeed: rareSeed, RARE_D: RARE_D, RARE_BUCKETS: RARE_BUCKETS, rareOrdinaryPool: rareOrdinaryPool, electricArt: electricArt, _setRareEggsActivation: function (b) { ACTIVATE_RARE_EGGS_BLOCK = b; },
    ACTIVATE_CONTEST_EGGS_BLOCK: ACTIVATE_CONTEST_EGGS_BLOCK, ACTIVATE_JP_BLOCK: ACTIVATE_JP_BLOCK, jpOn: jpOn, jpChild: jpChild, _setJp: function (b) { ACTIVATE_JP_BLOCK = b; }, JP_TO: JP_TO, JP_POWER: JP_POWER, JP_NAME: JP_NAME, ACTIVATE_GRANT_POWER_BLOCK: ACTIVATE_GRANT_POWER_BLOCK, GRANT_POWER: GRANT_POWER, grantPowerOn: grantPowerOn, grantPowerTarget: grantPowerTarget, grantPowerScale: grantPowerScale, _setGrantPower: function (b) { ACTIVATE_GRANT_POWER_BLOCK = b; }, ACTIVATE_BO_BLOCK: ACTIVATE_BO_BLOCK, BO_TO: BO_TO, BO_POWER: BO_POWER, _setBo: function (b) { ACTIVATE_BO_BLOCK = b; }, ACTIVATE_RP_BLOCK: ACTIVATE_RP_BLOCK, RP_TO: RP_TO, RP_POWER: RP_POWER, _setRp: function (b) { ACTIVATE_RP_BLOCK = b; }, _setJp: function (b) { ACTIVATE_JP_BLOCK = b; }, jpGate: function () { return ACTIVATE_JP_BLOCK; }, ACTIVATE_DRAGON_BLOCK: ACTIVATE_DRAGON_BLOCK, DRAGON_TO: DRAGON_TO, DRAGON_NAME: DRAGON_NAME, DRAGON_TITLE: DRAGON_TITLE, dragonOn: dragonOn, _setDragon: function (b) { ACTIVATE_DRAGON_BLOCK = b; }, dragonChild: dragonChild, ACTIVATE_VIKING_BLOCK: ACTIVATE_VIKING_BLOCK, VIKING_TO: VIKING_TO, VIKING_POWER: VIKING_POWER, VIKING_NAME: VIKING_NAME, VIKING_TITLE: VIKING_TITLE, vikingOn: vikingOn, _setViking: function (b) { ACTIVATE_VIKING_BLOCK = b; }, ACTIVATE_SUPREME_LINEAGE_BLOCK: ACTIVATE_SUPREME_LINEAGE_BLOCK, ACTIVATE_ONEOFONE_LOOKS_BLOCK: ACTIVATE_ONEOFONE_LOOKS_BLOCK, oneOfOneLooksOn: oneOfOneLooksOn, _setOneOfOneLooks: function (b) { ACTIVATE_ONEOFONE_LOOKS_BLOCK = b; }, _setRareTiers: function (b) { ACTIVATE_RARE_TIERS_BLOCK = b; }, _dynastAnchor: dynastAnchor, _dynastPick: dynastPick, _dynAnc: dynAnc, _setHybridFix: function (b) { ACTIVATE_HYBRID_FIX_BLOCK = b; }, hybridFixOn: hybridFixOn, _hybridParts: hybridParts, _partsFor: partsFor, rareTierOf: rareTierOf, RARE_TIER_ORDER: RARE_TIER_ORDER, RARE_TIER_LABEL: RARE_TIER_LABEL, supremeLineageOn: supremeLineageOn, _setSupremeLineage: function (b) { ACTIVATE_SUPREME_LINEAGE_BLOCK = b; }, rpGate: function () { return ACTIVATE_RP_BLOCK; }, contestOn: contestOn, CONTEST: CONTEST, CONTEST_TO: CONTEST_TO, isContestSp: isContestSp, _setContestActivation: function (b, to, grantB) { ACTIVATE_CONTEST_EGGS_BLOCK = b; CONTEST_GRANT_BLOCK = grantB === undefined ? b : grantB; if (to) Object.assign(CONTEST_TO, to); }, grantBreedOn: grantBreedOn, pickSpecies12: pickSpecies12, contestGrantBlock: function () { return CONTEST_GRANT_BLOCK; },
    ACTIVATE_AUTO_HALVING_BLOCK: ACTIVATE_AUTO_HALVING_BLOCK, autoHalvingOn: autoHalvingOn, _setAutoHalvingActivation: function (b) { ACTIVATE_AUTO_HALVING_BLOCK = b; }, ACTIVATE_RABBIT_BLOCK: ACTIVATE_RABBIT_BLOCK, ACTIVATE_WR_BREED_BLOCK: ACTIVATE_WR_BREED_BLOCK, wrOn: wrOn, wrBreedOn: wrBreedOn, wrColdOn: wrColdOn, wrArt: wrArt, WR_SP: WR_SP, _setRabbitActivation: function (b) { ACTIVATE_RABBIT_BLOCK = b; }, _setWrBreedActivation: function (b) { ACTIVATE_WR_BREED_BLOCK = b; }, _setWrPoolFrom: function (b) { WR_POOL_FROM = b; }, ACTIVATE_GROYPER_BLOCK: ACTIVATE_GROYPER_BLOCK, ACTIVATE_GP_BREED_BLOCK: ACTIVATE_GP_BREED_BLOCK, gpOn: gpOn, gpBreedOn: gpBreedOn, gpColdOn: gpColdOn, gpArt: gpArt, GP_SP: GP_SP, _setGroyperActivation: function (b) { ACTIVATE_GROYPER_BLOCK = b; }, _setGpBreedActivation: function (b) { ACTIVATE_GP_BREED_BLOCK = b; }, _setGpPoolFrom: function (b) { GP_POOL_FROM = b; }, ACTIVATE_HOMER_BLOCK: ACTIVATE_HOMER_BLOCK, ACTIVATE_HP_BREED_BLOCK: ACTIVATE_HP_BREED_BLOCK, hpOn: hpOn, hpBreedOn: hpBreedOn, hpColdOn: hpColdOn, hpArt: hpArt, HP_SP: HP_SP, _setHomerActivation: function (b) { ACTIVATE_HOMER_BLOCK = b; }, _setHpBreedActivation: function (b) { ACTIVATE_HP_BREED_BLOCK = b; }, _setHpPoolFrom: function (b) { HP_POOL_FROM = b; }, ACTIVATE_FT_BREED_BLOCK: ACTIVATE_FT_BREED_BLOCK, ftBreedOn: ftBreedOn, _setFtBreedActivation: function (b) { ACTIVATE_FT_BREED_BLOCK = b; }, _setFtPoolFrom: function (b) { FT_POOL_FROM = b; }, breedOne: breedOne, ftOn: ftOn, ftColdOn: ftColdOn, ftArt: ftArt, ftRollTier: ftRollTier, ftLookOfTier: ftLookOfTier, FT_RARE_W: FT_RARE_W, FT_LEG_W: FT_LEG_W, _setFuntrumpActivation: function (b) { ACTIVATE_FUNTRUMP_BLOCK = b; }, ACTIVATE_FUNTRUMP_BLOCK: ACTIVATE_FUNTRUMP_BLOCK, FT_SP: FT_SP, ACTIVATE_WIZ_BREED_BLOCK: ACTIVATE_WIZ_BREED_BLOCK, wizBreedOn: wizBreedOn, _setWizBreedActivation: function (b) { ACTIVATE_WIZ_BREED_BLOCK = b; }, WIZ_SP: WIZ_SP, ACTIVATE_WIZ_TIER2_BLOCK: ACTIVATE_WIZ_TIER2_BLOCK, wizTier2On: wizTier2On, wizRollTier: wizRollTier, _setWizTier2Activation: function (b) { ACTIVATE_WIZ_TIER2_BLOCK = b; }, ACTIVATE_WIZ_TIER_BLOCK: ACTIVATE_WIZ_TIER_BLOCK, WIZ_FIXED_TIER: WIZ_FIXED_TIER, wizTierOn: wizTierOn, _setWizTierActivation: function (b) { ACTIVATE_WIZ_TIER_BLOCK = b; }, ACTIVATE_KEK_BLOCK: ACTIVATE_KEK_BLOCK, ACTIVATE_KEK_CARD_BLOCK: ACTIVATE_KEK_CARD_BLOCK, kekCardOn: kekCardOn, KEK_CARD_DROP_N: KEK_CARD_DROP_N, KEK_CARD_ITEM: KEK_CARD_ITEM, KEK_FROM_BLOCK: KEK_FROM_BLOCK, _setKekActivation: function (b) { ACTIVATE_KEK_BLOCK = b; }, kekOn: kekOn, kekColdOn: kekColdOn, kekArt: kekArt, kekActivation: function () { return ACTIVATE_KEK_BLOCK; }, ACTIVATE_WIZ_PRIORITY_BLOCK: ACTIVATE_WIZ_PRIORITY_BLOCK, WIZ_PRIORITY: WIZ_PRIORITY, _setWizPriorityActivation: function (b) { ACTIVATE_WIZ_PRIORITY_BLOCK = b; }, ACTIVATE_NO_NAKA_BLOCK: ACTIVATE_NO_NAKA_BLOCK, noNakaOn: noNakaOn, _setNoNakaActivation: function (b) { ACTIVATE_NO_NAKA_BLOCK = b; }, ACTIVATE_BREED_FIX_BLOCK: ACTIVATE_BREED_FIX_BLOCK, breedFixOn: breedFixOn, capTraits: capTraits, breed: breed, _setBreedFixActivation: function (b) { ACTIVATE_BREED_FIX_BLOCK = b; }, ACTIVATE_RUMBLE_OFF_BLOCK: ACTIVATE_RUMBLE_OFF_BLOCK, rumbleOff: rumbleOff, _setRumbleOffActivation: function (b) { ACTIVATE_RUMBLE_OFF_BLOCK = b; }, ACTIVATE_LEG_BOOST_BLOCK: ACTIVATE_LEG_BOOST_BLOCK, LEG_SCALE: LEG_SCALE, LEG_BOOST_W: LEG_BOOST_W, legBoostOn: legBoostOn, _setLegBoostActivation: function (b) { ACTIVATE_LEG_BOOST_BLOCK = b; }, ACTIVATE_GEAR_CAP_BLOCK: ACTIVATE_GEAR_CAP_BLOCK, gearCapOn: gearCapOn, repairGear: repairGear, _setGearCapActivation: function (b) { ACTIVATE_GEAR_CAP_BLOCK = b; }, ACTIVATE_HYBRID_RATE_BLOCK: ACTIVATE_HYBRID_RATE_BLOCK, HYBRID_RATE_1E9: HYBRID_RATE_1E9, hybridRateOn: hybridRateOn, draw1e9: draw1e9, bredTrueBonus: bredTrueBonus, BRED_TRUE_POOL: BRED_TRUE_POOL, BRED_TRUE_STAT: BRED_TRUE_STAT, _setHybridRateActivation: function (b) { ACTIVATE_HYBRID_RATE_BLOCK = b; }, ACTIVATE_TIER_SPECIES_BLOCK: ACTIVATE_TIER_SPECIES_BLOCK, TIER_UNLOCK: TIER_UNLOCK, tierSpeciesOn: tierSpeciesOn, tierPool: tierPool, pickTierSpecies: pickTierSpecies, minTierOf: minTierOf, relabelTiers: relabelTiers, _setTierSpeciesActivation: function (b) { ACTIVATE_TIER_SPECIES_BLOCK = b; }, CUTOFF_BLOCK: CUTOFF_BLOCK, ACTIVATE_NAKA_777_BLOCK: ACTIVATE_NAKA_777_BLOCK, naka777: naka777, hatchArt: hatchArt, SPECIES12: SPECIES12, ACTIVATE_NAKA_NORMAL_BLOCK: ACTIVATE_NAKA_NORMAL_BLOCK, nakaNormal: nakaNormal, LIVE_DEATH_FROM_BLOCK: LIVE_DEATH_FROM_BLOCK, RETIRED: RETIRED, resolveItem: resolveItem, itemOf: itemOf, readBurns: readBurns, importLive: importLive, migrateLoadout: migrateLoadout, setLiveEngine: setLiveEngine, V2_FROM_BLOCK: V2_FROM_BLOCK, BLOCKS_PER_DAY: BLOCKS_PER_DAY, WEEK: WEEK, COSTS: UI_COSTS, BASE_COSTS: COSTS, ACTIVATE_HALVING_BLOCK: ACTIVATE_HALVING_BLOCK, HALVING_DELAY: HALVING_DELAY, COMMUNITY_PET_ARRIVAL_BLOCKS: COMMUNITY_PET_ARRIVAL_BLOCKS, ACTIVATE_COMMUNITY_TRIGGER_BLOCK: ACTIVATE_COMMUNITY_TRIGGER_BLOCK, _setCommunityTriggerActivation: function (b) { ACTIVATE_COMMUNITY_TRIGGER_BLOCK = b; }, halvingOn: halvingOn, halving1Block: halving1Block, halvingBlocks: halvingBlocks, eraAt: eraAt, costAt: costAt, costsAt: costsAt, syncCosts: syncCosts, planAmount: planAmount, ACTIVATE_SPINS_BLOCK: ACTIVATE_SPINS_BLOCK, SPINS_MAX_PER_BURN: SPINS_MAX_PER_BURN, spinsOn: spinsOn, spinsLeft: spinsLeft, useSpinPlan: useSpinPlan, useAllSpinsPlan: useAllSpinsPlan, ACTIVATE_USE_ALL_SPINS_BLOCK: ACTIVATE_USE_ALL_SPINS_BLOCK, useAllOn: useAllOn, _setUseAllActivation: function (b) { ACTIVATE_USE_ALL_SPINS_BLOCK = b; }, _setWheelPoolEachSpin: function (on) { WHEEL_POOL_EACH_SPIN = !!on; }, overflowSpins: overflowSpins, _setSpinsActivation: function (b) { ACTIVATE_SPINS_BLOCK = b; }, ACTIVATE_FIRESALE_BLOCK: ACTIVATE_FIRESALE_BLOCK, FIRE: { ODDS_1K: FIRE_ODDS_1K, WARN: FIRE_WARN, LEN: FIRE_LEN, COOLDOWN: FIRE_COOLDOWN, KEK_PAUSE: FIRE_KEK_PAUSE, PAY: FIRE_PAY, FEED_PAY: FIRE_FEED_PAY }, fireOn: fireOn, fireRoll: fireRoll, fireExtend: fireExtend, fireBlackout: fireBlackout, saleAt: saleAt, fireFactor: fireFactor, fireInfo: fireInfo, fullAt: fullAt, fireSpinsOf: function (w, a) { return (w && w.fireSpins && w.fireSpins[a]) || 0; }, _setFiresaleActivation: function (b) { ACTIVATE_FIRESALE_BLOCK = b; }, _setFireHashes: function (h) { FIRE_HASHES = h || {}; }, below: below, mealCost: mealCost, halvingInfo: halvingInfo, petThresholds0: petThresholds, _setHalvingActivation: function (b) { ACTIVATE_HALVING_BLOCK = b; }, _setCommunityPetArrivals: function (a) { COMMUNITY_PET_ARRIVAL_BLOCKS.length = 0; (a || []).forEach(function (x) { COMMUNITY_PET_ARRIVAL_BLOCKS.push(x); }); }, FEED_QUICK: FEED_QUICK, FEE_SATS: FEE_SATS, MAX_RELEASE_PER_BURN: MAX_RELEASE_PER_BURN,
    oneTieOn: oneTieOn, mintTiesOn: mintTiesOn, oneTieGate: function () { return ACTIVATE_ONE_TIE_PATH_BLOCK; }, _setOneTieActivation: function (v) { ACTIVATE_ONE_TIE_PATH_BLOCK = v == null ? null : Number(v); }, holderAt: holderAt, tokenOnly: function () { return TOKEN_ONLY; }, _setTokenOnly: function (v) { TOKEN_ONLY = !!v; }, petFilter: petFilter, petFilterMatch: petFilterMatch, petFilterSort: petFilterSort, OLD_MONEY_LABEL: OLD_MONEY_LABEL, oldMoney: oldMoney, oldMoneyBefore: function () { return ACTIVATE_BREED_135_BLOCK; }, ACTIVATE_SALES_BLOCK: ACTIVATE_SALES_BLOCK, salesGate: function () { return ACTIVATE_SALES_BLOCK; }, salesOn: salesOn, _setSalesActivation: function (b) { ACTIVATE_SALES_BLOCK = b; }, SALE_EXPIRY: SALE_EXPIRY, SALE_MAX_EXPIRY: SALE_MAX_EXPIRY, SALE_ORDER_LAG: SALE_ORDER_LAG, SALE_UNSELL_SETTLE: SALE_UNSELL_SETTLE, SALE_MIN: SALE_MIN, DEED_MIN: DEED_MIN, DEED_MAX: DEED_MAX, deedOk: deedOk, deedDesc: deedDesc, deedScan: deedScan, deedDescOk: deedDescOk, DEED_URL: DEED_URL, deedTag: deedTag, decTo36: decTo36, b36ToDec: b36ToDec, randomDeed: randomDeed, deedWhy: deedWhy, deedIssueWhy: deedIssueWhy, listWhy: listWhy, unsellWhy: unsellWhy, deedOf: deedOf, sellStep: sellStep, dexIndex: dexIndex, petFree: petFree, saleState: saleState, saleListing: saleListing, openListings: openListings, saleFill: saleFill, mintPlan: mintPlan, deedPlan: deedPlan, listPlan: listPlan, buyPlan: buyPlan, cancelPlan: cancelPlan, unsellTag: unsellTag, unsellPlan: unsellPlan, buyGuard: buyGuard, saleAmountText: saleAmountText, saleExpire: saleExpire, ACTIVATE_GIVE_BLOCK: ACTIVATE_GIVE_BLOCK, GIVE_SETTLE: GIVE_SETTLE, giveOn: giveOn, _setGiveActivation: function (b) { ACTIVATE_GIVE_BLOCK = b; }, spamCityGate: function () { return ACTIVATE_SPAM_CITY_BLOCK; }, rulesGate: function () { return ACTIVATE_SPAM_RULES_BLOCK; }, rulesOn: rulesOn, _setRulesActivation: function (b) { ACTIVATE_SPAM_RULES_BLOCK = b; }, isBurnAddr: isBurnAddr, mintId: mintId, giveGate: function () { return ACTIVATE_GIVE_BLOCK; }, _setSpamCityActivation: function (b) { ACTIVATE_SPAM_CITY_BLOCK = ACTIVATE_GIVE_BLOCK = ACTIVATE_SALES_BLOCK = b; }, giveWhy: giveWhy, giveLocks: giveLocks, giftMoves: giftMoves, givePlan: givePlan, giveBatches: giveBatches, SWAP_WINDOW: SWAP_WINDOW, swapWhy: swapWhy, swapOpen: swapOpen, swapsFor: swapsFor, swapPlan: swapPlan, swapOkPlan: swapOkPlan, swapNoPlan: swapNoPlan, giftsTo: giftsTo, playerNo: playerNo, playerAddr: playerAddr, playerCode: playerCode, parsePlayer: parsePlayer, hiPlan: { tag: 'pet:hi', amount: 0.00000001 },   ACTIVATE_RUGME_BLOCK: ACTIVATE_RUGME_BLOCK, rugGate: function () { return ACTIVATE_RUGME_BLOCK; }, rugOn: rugOn, _setRugActivation: function (b) { ACTIVATE_RUGME_BLOCK = b; }, breed135Gate: function () { return ACTIVATE_BREED_135_BLOCK; }, breed135On: breed135On, breedCost: breedCost, uiBreedFee: uiBreedFee, uiBreedFeeStr: uiBreedFeeStr, rugCost: rugCost, BREED_135: BREED_135, RUG_ACCEPT_COST: RUG_ACCEPT_COST, _setBreed135Activation: function (b) { ACTIVATE_BREED_135_BLOCK = b; }, AD_WINDOW: AD_WINDOW, parseReq: parseReq, reqTag: reqTag, reqText: reqText, meetsReq: meetsReq, petPower: petPower, ownsGear: ownsGear, adState: adState, openAds: openAds, onRug: onRug, adTag: adTag, RUG_AD_COST: RUG_AD_COST, adWhy: adWhy, rugCheck: rugCheck, reqWhy: reqWhy,
    burnLordsSnapshot: function () { return BURN_LORDS_SNAPSHOT_BLOCK; }, _setBurnLordsSnapshot: function (b) { BURN_LORDS_SNAPSHOT_BLOCK = b; }, burnLordsRank: burnLordsRank, burnLordArt: burnLordArt, supremeArt: supremeArt, SUPREME: SUPREME, DON_KEKAMOTO_TO: DON_KEKAMOTO_TO, BURN_LORDS_N: BURN_LORDS_N, electricGate: function () { return ACTIVATE_ELECTRIC_BLOCK; }, electricOn: electricOn, electricTier: electricTier, electricArt: electricArt, ELECTRIC_N: ELECTRIC_N, ELECTRIC_COST: ELECTRIC_COST, ELECTRIC_TIER_10K: ELECTRIC_TIER_10K, _setElectricActivation: function (b) { ACTIVATE_ELECTRIC_BLOCK = b == null ? null : Number(b); },
    ACTIVATE_SPECIAL_TIER_BLOCK: ACTIVATE_SPECIAL_TIER_BLOCK, specialTierOn: specialTierOn, specialRollTier: specialRollTier, SPECIAL_TIER: SPECIAL_TIER, _setSpecialTierActivation: function (b) { ACTIVATE_SPECIAL_TIER_BLOCK = b; }, ACTIVATE_FT_FLAGS_BLOCK: ACTIVATE_FT_FLAGS_BLOCK, ftFlagsOn: ftFlagsOn, kekFlagHolders: kekFlagHolders, _setFtFlagsActivation: function (b) { ACTIVATE_FT_FLAGS_BLOCK = b; }, ACTIVATE_AUTO_HALVING_BLOCK: ACTIVATE_AUTO_HALVING_BLOCK, autoHalvingOn: autoHalvingOn, _setAutoHalvingActivation: function (b) { ACTIVATE_AUTO_HALVING_BLOCK = b; }, ACTIVATE_HOMER_BLOCK: ACTIVATE_HOMER_BLOCK, ACTIVATE_HP_BREED_BLOCK: ACTIVATE_HP_BREED_BLOCK, hpOn: hpOn, hpBreedOn: hpBreedOn, hpColdOn: hpColdOn, hpArt: hpArt, HP_SP: HP_SP, _setHomerActivation: function (b) { ACTIVATE_HOMER_BLOCK = b; }, _setHpBreedActivation: function (b) { ACTIVATE_HP_BREED_BLOCK = b; }, _setHpPoolFrom: function (b) { HP_POOL_FROM = b; }, ACTIVATE_FT_BREED_BLOCK: ACTIVATE_FT_BREED_BLOCK, ftBreedOn: ftBreedOn, _setFtBreedActivation: function (b) { ACTIVATE_FT_BREED_BLOCK = b; }, _setFtPoolFrom: function (b) { FT_POOL_FROM = b; }, breedOne: breedOne, ftOn: ftOn, ftColdOn: ftColdOn, ftArt: ftArt, ftRollTier: ftRollTier, ftLookOfTier: ftLookOfTier, FT_RARE_W: FT_RARE_W, FT_LEG_W: FT_LEG_W, _setFuntrumpActivation: function (b) { ACTIVATE_FUNTRUMP_BLOCK = b; }, ACTIVATE_FUNTRUMP_BLOCK: ACTIVATE_FUNTRUMP_BLOCK, FT_SP: FT_SP, ACTIVATE_WIZ_BREED_BLOCK: ACTIVATE_WIZ_BREED_BLOCK, wizBreedOn: wizBreedOn, _setWizBreedActivation: function (b) { ACTIVATE_WIZ_BREED_BLOCK = b; }, WIZ_SP: WIZ_SP, ACTIVATE_WIZ_TIER2_BLOCK: ACTIVATE_WIZ_TIER2_BLOCK, wizTier2On: wizTier2On, wizRollTier: wizRollTier, _setWizTier2Activation: function (b) { ACTIVATE_WIZ_TIER2_BLOCK = b; }, ACTIVATE_WIZ_TIER_BLOCK: ACTIVATE_WIZ_TIER_BLOCK, WIZ_FIXED_TIER: WIZ_FIXED_TIER, wizTierOn: wizTierOn, _setWizTierActivation: function (b) { ACTIVATE_WIZ_TIER_BLOCK = b; }, ACTIVATE_KEK_BLOCK: ACTIVATE_KEK_BLOCK, ACTIVATE_KEK_CARD_BLOCK: ACTIVATE_KEK_CARD_BLOCK, kekCardOn: kekCardOn, KEK_CARD_DROP_N: KEK_CARD_DROP_N, KEK_CARD_ITEM: KEK_CARD_ITEM, KEK_FROM_BLOCK: KEK_FROM_BLOCK, _setKekActivation: function (b) { ACTIVATE_KEK_BLOCK = b; }, kekOn: kekOn, kekColdOn: kekColdOn, kekArt: kekArt, kekActivation: function () { return ACTIVATE_KEK_BLOCK; }, ACTIVATE_WIZ_PRIORITY_BLOCK: ACTIVATE_WIZ_PRIORITY_BLOCK, WIZ_PRIORITY: WIZ_PRIORITY, _setWizPriorityActivation: function (b) { ACTIVATE_WIZ_PRIORITY_BLOCK = b; }, ACTIVATE_NO_NAKA_BLOCK: ACTIVATE_NO_NAKA_BLOCK, noNakaOn: noNakaOn, _setNoNakaActivation: function (b) { ACTIVATE_NO_NAKA_BLOCK = b; }, ACTIVATE_BREED_FIX_BLOCK: ACTIVATE_BREED_FIX_BLOCK, breedFixOn: breedFixOn, capTraits: capTraits, breed: breed, _setBreedFixActivation: function (b) { ACTIVATE_BREED_FIX_BLOCK = b; }, ACTIVATE_RUMBLE_OFF_BLOCK: ACTIVATE_RUMBLE_OFF_BLOCK, rumbleOff: rumbleOff, _setRumbleOffActivation: function (b) { ACTIVATE_RUMBLE_OFF_BLOCK = b; }, ACTIVATE_LEG_BOOST_BLOCK: ACTIVATE_LEG_BOOST_BLOCK, LEG_SCALE: LEG_SCALE, LEG_BOOST_W: LEG_BOOST_W, legBoostOn: legBoostOn, _setLegBoostActivation: function (b) { ACTIVATE_LEG_BOOST_BLOCK = b; }, ACTIVATE_GEAR_CAP_BLOCK: ACTIVATE_GEAR_CAP_BLOCK, gearCapOn: gearCapOn, repairGear: repairGear, _setGearCapActivation: function (b) { ACTIVATE_GEAR_CAP_BLOCK = b; }, ACTIVATE_HYBRID_RATE_BLOCK: ACTIVATE_HYBRID_RATE_BLOCK, HYBRID_RATE_1E9: HYBRID_RATE_1E9, hybridRateOn: hybridRateOn, draw1e9: draw1e9, bredTrueBonus: bredTrueBonus, BRED_TRUE_POOL: BRED_TRUE_POOL, BRED_TRUE_STAT: BRED_TRUE_STAT, _setHybridRateActivation: function (b) { ACTIVATE_HYBRID_RATE_BLOCK = b; }, ACTIVATE_TIER_SPECIES_BLOCK: ACTIVATE_TIER_SPECIES_BLOCK, TIER_UNLOCK: TIER_UNLOCK, tierSpeciesOn: tierSpeciesOn, tierPool: tierPool, pickTierSpecies: pickTierSpecies, minTierOf: minTierOf, relabelTiers: relabelTiers, _setTierSpeciesActivation: function (b) { ACTIVATE_TIER_SPECIES_BLOCK = b; }, CUTOFF_BLOCK: CUTOFF_BLOCK, ACTIVATE_NAKA_777_BLOCK: ACTIVATE_NAKA_777_BLOCK, naka777: naka777, hatchArt: hatchArt, SPECIES12: SPECIES12, ACTIVATE_NAKA_NORMAL_BLOCK: ACTIVATE_NAKA_NORMAL_BLOCK, nakaNormal: nakaNormal, LIVE_DEATH_FROM_BLOCK: LIVE_DEATH_FROM_BLOCK, RETIRED: RETIRED, resolveItem: resolveItem, itemOf: itemOf, readBurns: readBurns, importLive: importLive, migrateLoadout: migrateLoadout, setLiveEngine: setLiveEngine, V2_FROM_BLOCK: V2_FROM_BLOCK, BLOCKS_PER_DAY: BLOCKS_PER_DAY, WEEK: WEEK, COSTS: UI_COSTS, BASE_COSTS: COSTS, ACTIVATE_HALVING_BLOCK: ACTIVATE_HALVING_BLOCK, HALVING_DELAY: HALVING_DELAY, COMMUNITY_PET_ARRIVAL_BLOCKS: COMMUNITY_PET_ARRIVAL_BLOCKS, ACTIVATE_COMMUNITY_TRIGGER_BLOCK: ACTIVATE_COMMUNITY_TRIGGER_BLOCK, _setCommunityTriggerActivation: function (b) { ACTIVATE_COMMUNITY_TRIGGER_BLOCK = b; }, halvingOn: halvingOn, halving1Block: halving1Block, halvingBlocks: halvingBlocks, eraAt: eraAt, costAt: costAt, costsAt: costsAt, syncCosts: syncCosts, planAmount: planAmount, ACTIVATE_SPINS_BLOCK: ACTIVATE_SPINS_BLOCK, SPINS_MAX_PER_BURN: SPINS_MAX_PER_BURN, spinsOn: spinsOn, ACTIVATE_STREAK_SPIN_BLOCK: ACTIVATE_STREAK_SPIN_BLOCK, STREAK_SPIN_DAYS: STREAK_SPIN_DAYS, streakSpinOn: streakSpinOn, _setStreakSpinActivation: function (b) { ACTIVATE_STREAK_SPIN_BLOCK = b; }, spinsLeft: spinsLeft, useSpinPlan: useSpinPlan, useAllSpinsPlan: useAllSpinsPlan, ACTIVATE_USE_ALL_SPINS_BLOCK: ACTIVATE_USE_ALL_SPINS_BLOCK, useAllOn: useAllOn, _setUseAllActivation: function (b) { ACTIVATE_USE_ALL_SPINS_BLOCK = b; }, _setWheelPoolEachSpin: function (on) { WHEEL_POOL_EACH_SPIN = !!on; }, overflowSpins: overflowSpins, _setSpinsActivation: function (b) { ACTIVATE_SPINS_BLOCK = b; }, ACTIVATE_FIRESALE_BLOCK: ACTIVATE_FIRESALE_BLOCK, FIRE: { ODDS_1K: FIRE_ODDS_1K, WARN: FIRE_WARN, LEN: FIRE_LEN, COOLDOWN: FIRE_COOLDOWN, KEK_PAUSE: FIRE_KEK_PAUSE, PAY: FIRE_PAY, FEED_PAY: FIRE_FEED_PAY }, fireOn: fireOn, fireRoll: fireRoll, fireExtend: fireExtend, fireBlackout: fireBlackout, saleAt: saleAt, fireFactor: fireFactor, fireInfo: fireInfo, fullAt: fullAt, fireSpinsOf: function (w, a) { return (w && w.fireSpins && w.fireSpins[a]) || 0; }, _setFiresaleActivation: function (b) { ACTIVATE_FIRESALE_BLOCK = b; }, _setFireHashes: function (h) { FIRE_HASHES = h || {}; }, below: below, mealCost: mealCost, halvingInfo: halvingInfo, petThresholds0: petThresholds, _setHalvingActivation: function (b) { ACTIVATE_HALVING_BLOCK = b; }, _setCommunityPetArrivals: function (a) { COMMUNITY_PET_ARRIVAL_BLOCKS.length = 0; (a || []).forEach(function (x) { COMMUNITY_PET_ARRIVAL_BLOCKS.push(x); }); }, FEED_QUICK: FEED_QUICK, FEE_SATS: FEE_SATS, MAX_RELEASE_PER_BURN: MAX_RELEASE_PER_BURN,
    THRESHOLDS: THRESHOLDS, NAKAMOTO_THRESHOLDS: NAKAMOTO_THRESHOLDS, NAKAMOTO_MEAL_SIZES: NAKAMOTO_MEAL_SIZES, WIZARD_THRESHOLDS: WIZARD_THRESHOLDS, ACTIVATE_COMMUNITY_100X_BLOCK: ACTIVATE_COMMUNITY_100X_BLOCK, COMMUNITY_GROWTH_X: COMMUNITY_GROWTH_X, COMMUNITY_THRESHOLDS: COMMUNITY_THRESHOLDS, communityThresholds: communityThresholds, ACTIVATE_WIZ_COLD_BLOCK: ACTIVATE_WIZ_COLD_BLOCK, mythicCount: function (w) { /* every Mythic pet (alive, not released) + each community pet that reached Mythic (Bitcoin Wizard, same Mythic as everyone) */ return (w.pets || []).filter(function (p) { return p.stage === 5 && !p.dead && !p.released && !p.community; }).length + (w.wizardMythic ? 1 : 0); }, WIZ_EGG_COST: WIZ_EGG_COST, WIZ_SIGN_ITEM: WIZ_SIGN_ITEM, WIZ_SIGN_MIN: WIZ_SIGN_MIN, wizColdOn: wizColdOn, wizPoolOn: wizPoolOn, wizPoolFrom: function () { return WIZ_POOL_FROM; }, COMMUNITY_GOAL: COMMUNITY_GOAL, returnProgress: returnProgress, noBornShades: noBornShades, bornTraits: bornTraits, _breed: breed, BURN_ADDRESS: BURN_ADDRESS,
    ACTIVATE_SALE_CARRY_BLOCK: ACTIVATE_SALE_CARRY_BLOCK, carryOn: carryOn, _setSaleCarry: function (b) { ACTIVATE_SALE_CARRY_BLOCK = b; }, _setGearRoots: function (b) { ACTIVATE_GEAR_ROOTS_BLOCK = b; }, ACTIVATE_GEAR_ROOTS_BLOCK: ACTIVATE_GEAR_ROOTS_BLOCK, gearRootsOn: gearRootsOn, isOneOfOne: isOneOfOne, ACTIVATE_WIZ_STAFF_BLOCK: ACTIVATE_WIZ_STAFF_BLOCK, ACTIVATE_CHUD_BEARD_BLOCK: ACTIVATE_CHUD_BEARD_BLOCK, ACTIVATE_CHUD_BEARD_PART_BLOCK: ACTIVATE_CHUD_BEARD_PART_BLOCK, beardPartOn: beardPartOn, CHUD_BEARD_PART: CHUD_BEARD_PART, BEARD_PART_EXCLUDE: BEARD_PART_EXCLUDE, _setChudBeardPartActivation: function (b) { ACTIVATE_CHUD_BEARD_PART_BLOCK = b; }, _pool: pool, _setEligB: function (b) { ELIG_B = b; }, partDef: partDef, CHUD_BEARD_ITEM: CHUD_BEARD_ITEM, BEARD_EXCLUDE: BEARD_EXCLUDE, bodyOf: bodyOf, beardOn: beardOn, _setChudBeardActivation: function (b) { ACTIVATE_CHUD_BEARD_BLOCK = b; }, WIZ_STAFF_ITEM: WIZ_STAFF_ITEM, slotOpen: slotOpen, staffOn: staffOn, COMMUNITY_GOAL_NAME: COMMUNITY_GOAL_NAME, COMMUNITY_PET: COMMUNITY_PET, ACTIVATE_SLOTNAME_BLOCK: ACTIVATE_SLOTNAME_BLOCK, SLOT_NAME_CODES: SLOT_NAME_CODES, COMMUNITY_WIZARD_NAME: COMMUNITY_WIZARD_NAME, STAGE_NAMES: STAGE_NAMES, V2_SLOTS: V2_SLOTS, NAKAMOTO_CAST_STAGE: NAKAMOTO_CAST_STAGE, castShowsNakamoto: castShowsNakamoto, SLOT_LABELS: SLOT_LABELS, slotLabel: slotLabel, newWins: newWins, newHatches: newHatches, TIER_LABELS: TIER_LABELS, equipCheck: equipCheck, pickerPieces: pickerPieces, catalogBySlot: catalogBySlot, BLACK_EYE_BLOCKS: BLACK_EYE_BLOCKS, FIGHT_WINDOW: FIGHT_WINDOW, ACTIVATE_FIGHT_GEAR_BLOCK: ACTIVATE_FIGHT_GEAR_BLOCK, fightGearOn: fightGearOn, _setFightGearActivation: function (b) { ACTIVATE_FIGHT_GEAR_BLOCK = b; CG_CACHE = null; },
    BREED_COOLDOWN: BREED_COOLDOWN, dipOn: dipOn, dipWhy: dipWhy, dipInfo: dipInfo, dipLeft: dipLeft, DIP_COST: DIP_COST, dipGate: function () { return ACTIVATE_POOL_DIP_BLOCK; }, _setDipActivation: function (b) { ACTIVATE_POOL_DIP_BLOCK = b == null ? null : Number(b); }, ACTIVATE_BREEDCARRY_BLOCK: ACTIVATE_BREEDCARRY_BLOCK, BREED_MAX: BREED_MAX, ACTIVATE_BREEDING_V2_BLOCK: ACTIVATE_BREEDING_V2_BLOCK, BREED_CAP_V2: BREED_CAP_V2, breedV2On: breedV2On, breedsLeft: breedsLeft, _setBreedingV2Activation: function (b) { ACTIVATE_BREEDING_V2_BLOCK = b; }, _anatomy: anatomy, _topDbg: function () { return TOPDBG; }, _keyedRender: keyedRender, _spriteEyes: spriteEyes, kinWhy: kinWhy, genOf: genOf, breederBadges: breederBadges, lookFx: lookFx, hiddenLabel: hiddenLabel, HIDDEN_TRAITS: HIDDEN_TRAITS, ODD_EYE_COLOURS: ODD_EYE_COLOURS, ODD_EYE_SPOTS: ODD_EYE_SPOTS, _oddEyeHand: oddEyeHand, PALETTE_SETS: PALETTE_SETS, mutationLabel: mutationLabel, TWIN_1_IN: TWIN_1_IN, MUTATION_1_IN: MUTATION_1_IN, HIDDEN_FRESH_1_IN: HIDDEN_FRESH_1_IN, LEGMIX_1_IN: LEGMIX_1_IN, _breedExtras: breedExtras, twinDraw: twinDraw, HYBRID_PARTS: HYBRID_PARTS, hybridParts: hybridParts, partOk: partOk, partsFor: partsFor, ONE_EYED: ONE_EYED, PART_EXCLUDE: PART_EXCLUDE, partLabel: partLabel, ACTIVATE_BREED_UNCAPPED_BLOCK: ACTIVATE_BREED_UNCAPPED_BLOCK, breedCapOn: breedCapOn, BREED_WINDOW: BREED_WINDOW, TIER_LABELS: TIER_LABELS, SPECIES13: SPECIES13, ALL_GEAR: ALL, GEAR_BY_ID: BY_ID,
    sha: sha, day: day, clock: clock, span: span, spanAt: spanAt, inPause: inPause, PAUSE_FROM: PAUSE_FROM, PAUSE_UNTIL: PAUSE_UNTIL, weekOf: weekOf, seedBlockOfWeek: seedBlockOfWeek, pickSpecies: pickSpecies, thresholdsFor: thresholdsFor, mealFor: mealFor, mealsToMythic: mealsToMythic, stageFor: stageFor, wizardStage: wizardStage,
    isLegendary: isLegendary, eligible: eligible, legendaryOf: legendaryOf, pool: pool, pickItem: pickItem, capacity: capacity, parseTag: parseTag, battleBlock: battleBlock, breedBlock: breedBlock, sendBlock: sendBlock, feedSendWhy: feedSendWhy, ACTIVATE_FIRE_GRACE_BLOCK: ACTIVATE_FIRE_GRACE_BLOCK, FIRE_GRACE: FIRE_GRACE, fireGraceOn: fireGraceOn, graceSale: graceSale, _setFireGraceActivation: function (b) { ACTIVATE_FIRE_GRACE_BLOCK = b; }, fightable: fightable, acceptBlock: acceptBlock, acceptRejected: acceptRejected, releaseBatches: releaseBatches, burnSummary: burnSummary,
    ACTIVATE_JACKPOT_CHILD_BLOCK: ACTIVATE_JACKPOT_CHILD_BLOCK, jackpotChildOn: jackpotChildOn, _jackpotChildSweep: jackpotChildSweep, _setJackpotChildActivation: function (b) { ACTIVATE_JACKPOT_CHILD_BLOCK = b; }, ACTIVATE_JACKPOT_NOBREED_BLOCK: ACTIVATE_JACKPOT_NOBREED_BLOCK, jackpotNobreedOn: jackpotNobreedOn, jackpotUsedBreed: jackpotUsedBreed, _jackpotNobreedSweep: jackpotNobreedSweep, _setJackpotNobreedActivation: function (b) { ACTIVATE_JACKPOT_NOBREED_BLOCK = b; }, validFeedAmount: validFeedAmount, ACTIVATE_WAGMI_BLOCK: ACTIVATE_WAGMI_BLOCK, wagmiOn: wagmiOn, ACTIVATE_WAGMI_PRIZE_BLOCK: ACTIVATE_WAGMI_PRIZE_BLOCK, WAGMI_PRIZE_N: WAGMI_PRIZE_N, wagmiPrizeOn: wagmiPrizeOn, _setWagmiPrizeActivation: function (b) { ACTIVATE_WAGMI_PRIZE_BLOCK = b; }, wagmiFirst: function (w, d) { return (w && w.wagmiFirst && w.wagmiFirst[d]) || []; }, ACTIVATE_WHEEL_RANDOM_BLOCK: ACTIVATE_WHEEL_RANDOM_BLOCK, wheelOn: wheelOn, ACTIVATE_ANY_SLOT_BLOCK: ACTIVATE_ANY_SLOT_BLOCK, anySlotOn: anySlotOn, ACTIVATE_MYTHIC_SLOTS_BLOCK: ACTIVATE_MYTHIC_SLOTS_BLOCK, mythicSlotsOn: mythicSlotsOn, _setMythicSlotsActivation: function (b) { ACTIVATE_MYTHIC_SLOTS_BLOCK = b; }, _setAllSlotsActivation: function (b) { ACTIVATE_ALL_SLOTS_BLOCK = b; }, ACTIVATE_ALL_SLOTS_BLOCK: ACTIVATE_ALL_SLOTS_BLOCK, allSlotsOn: allSlotsOn, allSlotsNow: allSlotsNow, allSlotsText: allSlotsText, bagOf: bagOf, slotUnlock: slotUnlock, _setAnySlotActivation: function (b) { ACTIVATE_ANY_SLOT_BLOCK = b; }, _liveAt: liveAt, wheelPool: function (w, owner) { return wheelPool(w, owner, null, false); }, wheelWt: wheelWt, WHEEL_W: WHEEL_W, _setWheelRandomActivation: function (b) { ACTIVATE_WHEEL_RANDOM_BLOCK = b; }, streakOf: streakOf, _setWagmiActivation: function (b) { ACTIVATE_WAGMI_BLOCK = b; }, simulateFight: simulateFight, simulateSudden: simulateSudden, simulateTag: simulateTag, modesOn: modesOn, acceptCost: acceptCost, modeTeamCost: modeTeamCost, fightPets: fightPets, inOpenFight: inOpenFight, ACTIVATE_ARENA_MODES_BLOCK: ACTIVATE_ARENA_MODES_BLOCK, _setArenaModesActivation: function (b) { ACTIVATE_ARENA_MODES_BLOCK = b; }, replay: replay, breedChild: breedChild, breedable: breedable, feedQueue: feedQueue, feedQueueAsync: feedQueueAsync, feedBatches: feedBatches, feedPlan: feedPlan, feedListOn: feedListOn, feedAllOn: feedAllOn, feedRunsOn: feedRunsOn, feedRunsPlan: feedRunsPlan, _mealBurn: mealBurn, feedRunsQueue: feedRunsQueue, feedRunsIds: feedRunsIds, cemRunsOn: cemRunsOn, cemRunsIds: cemRunsIds, cemRunsResolve: cemRunsResolve, cemRunsPlan: cemRunsPlan, cemRunsBase: cemRunsBase, cemRunsCost: cemRunsCost, cemPetAmount: cemPetAmount, cemRunsGate: function () { return ACTIVATE_CEM_RUNS_BLOCK; }, _setCemRunsActivation: function (b) { ACTIVATE_CEM_RUNS_BLOCK = b == null ? null : Number(b); }, frEats: frEats, firstMythicPets: firstMythicPets, _starveSendWhy: starveSendWhy, burnMeal: burnMeal, starvesBy: starvesBy, FEED_LAND_BLOCKS: FEED_LAND_BLOCKS, _setFeedLandBlocks: function (n) { FEED_LAND_BLOCKS = n; }, refList: refList, frDecode: frDecode, frVar: frVar, frAnchor: frAnchor, ACTIVATE_ONCHAIN_DISCARD_BLOCK: ACTIVATE_ONCHAIN_DISCARD_BLOCK, hdOn: hdOn, hdPlan: hdPlan, ACTIVATE_HD_ANCHOR_BLOCK: ACTIVATE_HD_ANCHOR_BLOCK, hdAnchorOn: hdAnchorOn, _setHdAnchorActivation: function (b) { ACTIVATE_HD_ANCHOR_BLOCK = b; }, hdIdsOf: hdIdsOf, hdPlaceList: hdPlaceList, pickWant: pickWant, pickedIds: pickedIds, runTargets: runTargets, ACTIVATE_DEAD_PLACES_BLOCK: ACTIVATE_DEAD_PLACES_BLOCK, deadPlacesOn: deadPlacesOn, ACTIVATE_SPIN_HD_ANCHOR_BLOCK: ACTIVATE_SPIN_HD_ANCHOR_BLOCK, spinHdAnchorOn: spinHdAnchorOn, _setSpinHdAnchorActivation: function (b) { ACTIVATE_SPIN_HD_ANCHOR_BLOCK = b == null ? null : Number(b); }, _setDeadPlacesActivation: function (b) { ACTIVATE_DEAD_PLACES_BLOCK = b == null ? null : Number(b); }, HD_COST: HD_COST, wheelPets: wheelPets, _noteGot: noteGot, ACTIVATE_NEW_LIFE_BLOCK: ACTIVATE_NEW_LIFE_BLOCK, newLifeOn: newLifeOn, _setNewLifeActivation: function (b) { ACTIVATE_NEW_LIFE_BLOCK = b == null ? null : Number(b); }, _setOnchainDiscardActivation: function (b) { ACTIVATE_ONCHAIN_DISCARD_BLOCK = b == null ? null : Number(b); }, ACTIVATE_FEED_RUNS_BLOCK: ACTIVATE_FEED_RUNS_BLOCK, _setFeedRunsActivation: function (b) { ACTIVATE_FEED_RUNS_BLOCK = b; }, feedAllPlan: feedAllPlan, FEED_ALL_BLOCK: FEED_ALL_BLOCK, _setFeedAllActivation: function (b) { FEED_ALL_BLOCK = b; }, ACTIVATE_FEEDALL_LIVECHECK_BLOCK: ACTIVATE_FEEDALL_LIVECHECK_BLOCK, feedAllLiveOn: feedAllLiveOn, _setFeedAllLiveCheckActivation: function (b) { ACTIVATE_FEEDALL_LIVECHECK_BLOCK = b; }, FEED_LIST_BLOCK: FEED_LIST_BLOCK, _setFeedListActivation: function (b) { FEED_LIST_BLOCK = b; }, freeRolls: freeRolls, freeRollPlan: freeRollPlan, gravePlan: gravePlan, graveOn: graveOn, graveLocked: graveLocked, ACTIVATE_GRAVE_GEAR_BLOCK: ACTIVATE_GRAVE_GEAR_BLOCK, ACTIVATE_FOUNDER_BLOCK: ACTIVATE_FOUNDER_BLOCK, _setFounderActivation: function (b) { ACTIVATE_FOUNDER_BLOCK = b; }, _setFounderGrant: function (kit, credits) { if (kit) FOUNDER_KIT_PER_ROLL = kit; if (credits != null) FOUNDER_CREDITS_PER_ROLL = credits; }, founderGrant: function () { return { kit: FOUNDER_KIT_PER_ROLL.slice(), credits: FOUNDER_CREDITS_PER_ROLL }; }, FOUNDER_ROLLS: FOUNDER_ROLLS, ACTIVATE_RAISERS_BLOCK: ACTIVATE_RAISERS_BLOCK, raisersOn: raisersOn, raiserList: raiserList, RAISER_MIN: RAISER_MIN, RAISER_TOP: RAISER_TOP, RAISER_PRIZES: RAISER_PRIZES, _grantRaisers: grantRaisers, _setRaisersActivation: function (b) { ACTIVATE_RAISERS_BLOCK = b; }, ACTIVATE_CROLL_BLOCK: ACTIVATE_CROLL_BLOCK, _setCrollActivation: function (b) { ACTIVATE_CROLL_BLOCK = b; }, crollOn: crollOn, communityRollPlan: communityRollPlan, communityGear: communityGear, ACTIVATE_WIZ_HAT_CLEAR_BLOCK: ACTIVATE_WIZ_HAT_CLEAR_BLOCK, _setWizHatClearActivation: function (b) { ACTIVATE_WIZ_HAT_CLEAR_BLOCK = b; }, ACTIVATE_DEDUP_BLOCK: ACTIVATE_DEDUP_BLOCK, _setDedupActivation: function (b) { ACTIVATE_DEDUP_BLOCK = b; }, ownedCounts: ownedCounts, dampW: dampW, ACTIVATE_TOKENS_BLOCK: ACTIVATE_TOKENS_BLOCK, _setTokensActivation: function (b) { ACTIVATE_TOKENS_BLOCK = b; }, TOKEN_DROP_10K: TOKEN_DROP_10K, tokensOf: function (w, owner) { return (w && w.tokens && w.tokens[owner]) || 0; }, ACTIVATE_FEEDM_BLOCK: ACTIVATE_FEEDM_BLOCK, _setFeedmActivation: function (b) { ACTIVATE_FEEDM_BLOCK = b; }, rollQueue: rollQueue, communityFeedPlan: communityFeedPlan,
    autoEquipOps: autoEquipOps, outfitOps: outfitOps, outfitReport: outfitReport, hideAtOrBelow: hideAtOrBelow, familyTree: familyTree, buildTag: buildTag, wornOf: wornOf, reindex: reindex, myRanks: myRanks, breedPicker: breedPicker,
    HYBRID_NAMES: HYBRID_NAMES, HYBRID_CHANCE_10K: HYBRID_CHANCE_10K, HYBRID_RARITY_UP_10K: HYBRID_RARITY_UP_10K, HYBRID_TRUE_10K: HYBRID_TRUE_10K, isHybrid: isHybrid, hybridKey: hybridKey, hybridRoots: hybridRoots,
    hybridName: hybridName, wrEarsFor: wrEarsFor, WR_EARED: WR_EARED, hybridLabel: hybridLabel, speciesLabel: speciesLabel, samePairHybridRule: samePairHybridRule, hybridSpecies: hybridSpecies, hybridPlan: hybridPlan, hybridRender: hybridRender, hybridFrames: hybridFrames, castHybrids: castHybrids, wizHybridPairs: function () { return SPECIES12.map(function (s) { return s.id; }).concat(['nakamoto']).map(function (o) { return { other: o, a: 'hyb:wizard:' + o, b: 'hyb:' + o + ':wizard', nameA: HYBRID_NAMES['wizard:' + o], nameB: HYBRID_NAMES[o + ':wizard'] }; }); }, ACTIVATE_SIG_SHUFFLE_BLOCK: ACTIVATE_SIG_SHUFFLE_BLOCK, shuffleOn: shuffleOn, ACTIVATE_GEAR_AUDIT_BLOCK: ACTIVATE_GEAR_AUDIT_BLOCK, gaOn: gaOn, ACTIVATE_STAR_BATCH_BLOCK: ACTIVATE_STAR_BATCH_BLOCK, ACTIVATE_MYTHIC_DISCOUNT_BLOCK: ACTIVATE_MYTHIC_DISCOUNT_BLOCK, ACTIVATE_MYTHIC_RAISED_ONLY_BLOCK: ACTIVATE_MYTHIC_RAISED_ONLY_BLOCK, mythicRaisedOnlyOn: mythicRaisedOnlyOn, raisedBy: raisedBy, _setMythicRaisedOnlyActivation: function (b) { ACTIVATE_MYTHIC_RAISED_ONLY_BLOCK = b; }, ACTIVATE_MYTHIC_KEEP_BLOCK: ACTIVATE_MYTHIC_KEEP_BLOCK, mythicKeepOn: mythicKeepOn, ACTIVATE_MYTHIC_FULL_BLOCK: ACTIVATE_MYTHIC_FULL_BLOCK, mythicFullOn: mythicFullOn, mythicNoMeal: mythicNoMeal, _setMythicKeepActivation: function (b) { ACTIVATE_MYTHIC_KEEP_BLOCK = b; }, ACTIVATE_CEM_TOKEN_OFFER_BLOCK: ACTIVATE_CEM_TOKEN_OFFER_BLOCK, cemTokenOfferGate: function () { return ACTIVATE_CEM_TOKEN_OFFER_BLOCK; }, cemTokenOfferOn: cemTokenOfferOn, cemTied: cemTied, cemRunPass: cemRunPass, _setCemTokenOfferActivation: function (b) { ACTIVATE_CEM_TOKEN_OFFER_BLOCK = b == null ? null : Number(b); }, ACTIVATE_GROW_FASTER_BLOCK: ACTIVATE_GROW_FASTER_BLOCK, growFasterOn: growFasterOn, dropStage: dropStage, _setGrowFasterActivation: function (b) { ACTIVATE_GROW_FASTER_BLOCK = b; }, MYTHIC_DISCOUNT_CARE: MYTHIC_DISCOUNT_CARE, mythicDiscountOn: mythicDiscountOn, petThresholds: petThresholds, overflowRolls: overflowRolls, overflowRollPlan: overflowRollPlan, overflowEarned: overflowEarned, starBatchOn: starBatchOn, lockHint: function (id) { var L = SPECIES_LOCK[id]; return L ? '\uD83D\uDD12 ' + speciesLabel(L.sp) + '-only' : ''; }, itemView: function (id) { return view(itemOf(id)); }, ACTIVATE_LENNY_MONOCLE_BLOCK: ACTIVATE_LENNY_MONOCLE_BLOCK, monocleLennyOn: monocleLennyOn, eligBlock: function () { return ELIG_B; }, SPECIES_LOCK: SPECIES_LOCK, isHybrid3: isHybrid3, hybrid3Key: hybrid3Key, ACTIVATE_HYBRID3_BLOCK: ACTIVATE_HYBRID3_BLOCK, hybrid3On: hybrid3On, hybrid3Species: hybrid3Species, _setHybrid3Activation: function (b) { ACTIVATE_HYBRID3_BLOCK = b; } };
});
