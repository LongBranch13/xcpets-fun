/* The game's day, as the rules count it (js/v2-rules.js clock / day / dayStart), for code that does not load the rules (HatchBot).
 * Nov 29 2026: /burns and /chainday used floor(block / 144). The rules skip the 701 blocks of the Nov 14-19 maintenance pause
 * (PAUSE_FROM..PAUSE_UNTIL-1), so the game's day is 5 days behind that number and starts 19 blocks earlier: /burns said
 * "chain day 6,792, since block 978,048" and showed 14,902 XCPETS from 2 burners, while the game's day 6,787 began at block
 * 978,029 and had 71,820 from 5. tools/game-day-test.js checks these against the rules themselves, block by block. */
export const BLOCKS_PER_DAY = 144, PAUSE_FROM = 975817, PAUSE_UNTIL = 976518;
export function clock(b) { b = Math.floor(Number(b) || 0); if (b < PAUSE_FROM) return b; return b - (Math.min(b, PAUSE_UNTIL - 1) - PAUSE_FROM + 1); }
export function day(b) { return Math.floor(clock(b) / BLOCKS_PER_DAY); } /* game-day-ok: this is the rules' own day */
/* the first block of game day d (its clock reaches d * 144; pause blocks add no clock) */
export function dayStart(d) { const t = d * BLOCKS_PER_DAY; return t < PAUSE_FROM ? t : t + (PAUSE_UNTIL - PAUSE_FROM); }
