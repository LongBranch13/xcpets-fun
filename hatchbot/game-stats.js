/* gameStats(S): whole-game counts for "how many pets have been hatched?" (ask.js statsAnswer). Pet ids count up from 1 with every
 * hatch or breed, so the newest id is the number ever made (pets.json only holds the pets still in the game). */
export function gameStats(S) {
  const tiers = {}, owners = new Set(), T = S.d.tier || [];
  let made = 0, alive = 0, dead = 0, mythic = 0, eggs = 0, newDay = 0;
  for (const r of S.rows) {
    if (r[0] > made) made = r[0];
    if (r[18] != null && r[18] > S.tip - 144) newDay++;
    if (r[10]) continue; /* the community pet is nobody's */
    if (r[8] === 1) { dead++; continue; }
    if (r[8] !== 0) continue;
    alive++; owners.add(r[11]); if (r[6] === 5) mythic++; if (r[6] === 0) eggs++;
    const t = T[r[3]] || "Common"; tiers[t] = (tiers[t] || 0) + 1;
  }
  return { tip: S.tip, made, alive, dead, mythic, eggs, newDay, players: owners.size, tiers };
}
