#!/usr/bin/env node
/* HatchBot answers player questions (hatchbot/ask.js, Dec 4 2026). No network, sends nothing, no Anthropic key needed.
 *   node tools/hatchbot-ask-test.js
 * Checks: when it answers (mention, reply, private, clear game question) and when it stays out (other people's talk, price chat,
 * commands, forwards, other bots); limits (per player, per chat, unasked answers, per day, KV writes); the Guide text (amounts as they
 * cost now, links per heading); the reply guard (no price talk, no full addresses, no @mentions, no outside links); the tool loop
 * against a fake Claude (engine "claude", off); the free answerer (engine "guide", the default: Guide match + live lookups, no API); and the
 * Worker still runs commands and answers for free without any key. */
import { register, createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fails = []; const ok = (name, cond, extra) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra == null ? '' : ' (' + extra + ')')); if (!cond) fails.push(name); };

register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, next) {
  if (/(memes|tokens)\\.json$/.test(s)) return { url: 'data:text/javascript,export default []', shortCircuit: true };
  return next(s, c);
}
export async function load(u, c, next) {
  if (u.endsWith('.json')) { const fs = await import('node:fs'); return { format: 'module', source: 'export default ' + fs.readFileSync(new URL(u), 'utf8'), shortCircuit: true }; }
  return next(u, c);
}`));
const A = await import('../hatchbot/ask.js');
const CFG = Object.assign({}, A.DEFAULTS, JSON.parse(fs.readFileSync(path.join(ROOT, 'hatchbot/auto-config.json'), 'utf8')).ask || {});
ok('config: free Guide answerer (Jake declined the API, Dec 4), small caps', CFG.engine === 'guide' && CFG.per_day > 0 && CFG.per_day <= 100 && CFG.unasked_per_hour <= 4);
const CC = Object.assign({}, CFG, { engine: 'claude', model: 'claude-haiku-5-5' }); /* the AI version, kept behind the switch */

/* ---------------- when to answer */
const ME = 'XcpHatchBot';
let mid = 100;
const M = (text, o) => Object.assign({ message_id: ++mid, date: Math.floor(Date.now() / 1e3), chat: { id: -1001, type: 'supergroup' }, from: { id: 7, first_name: 'Evan' }, text }, o || {});
const bot = { id: 1, is_bot: true, username: ME }, human = { id: 8, first_name: 'Jacob' };
const W = (m) => A.why(m, ME, CFG);
ok('private chat: any text', W(M('hey', { chat: { id: 7, type: 'private' } })) === 'private');
ok('reply to HatchBot', W(M('and how much is a meal?', { reply_to_message: { from: bot, text: 'Feed with pet:feed:ID' } })) === 'reply');
ok('reply to another bot: not for me', W(M('ok', { reply_to_message: { from: { id: 2, is_bot: true, username: 'OtherBot' }, text: 'x' } })) === null);
ok('@mention', W(M('@' + ME + ' what does halving do', { entities: [{ type: 'mention', offset: 0, length: ME.length + 1 }] })) === 'mention');
ok('name "hatchbot" + a question counts as a mention', W(M('hatchbot whats a seance')) === 'mention' && W(M('yo hatchbot, how do zombies work')) === 'mention');
ok('name "hatchbot" in chatter: not a question', W(M('hatchbot is spamming lol')) === null);
ok('clear game question in the group', W(M('how do I breed two pets?')) === 'listen');
ok('question word, no "?": still a question', W(M('anyone know when the raid boss comes back')) === 'listen');
ok('not a question', W(M('just hatched 12 eggs lol')) === null);
ok('question, not about the game', W(M('anyone watching the game tonight?')) === null);
ok('reply to another player: their conversation', W(M('how do you feed it?', { reply_to_message: { from: human, text: 'my pet is hungry' } })) === null);
ok('price chat in the group: stay out', W(M('wen moon? is xcpets price going up?')) === null);
ok('commands are not questions', W(M('/pet 12')) === null);
ok('forwarded messages skipped', W(M('how do I hatch?', { forward_date: 1 })) === null);
ok('bots skipped', W(M('how do I hatch?', { from: { id: 3, is_bot: true } })) === null);
ok('listen off: only asked', A.why(M('how do I breed two pets?'), ME, Object.assign({}, CFG, { listen: false })) === null);

/* ---------------- limits */
function kvMock() { const m = new Map(), n = { read: 0, write: 0 }; return { m, n, get: async (k) => (n.read++, m.has(k) ? m.get(k) : null), put: async (k, v) => { n.write++; m.set(k, String(v)); } }; }
{
  A.resetLimits(); const env = { HB_STATE: kvMock() }; let t = Date.parse('2026-12-04T15:00:00Z');
  const q = (o) => M('hatchbot how do I hatch?', o);
  ok('first answer allowed', await A.limited(env, q(), 'mention', CFG, t) === null);
  ok('same player again within the gap: held', await A.limited(env, q(), 'mention', CFG, t + 5e3) === 'user_gap');
  ok('another player: allowed', await A.limited(env, q({ from: { id: 9 } }), 'mention', CFG, t + 5e3) === null);
  ok('unasked answer allowed', await A.limited(env, q({ from: { id: 10 } }), 'listen', CFG, t + 6e3) === null);
  ok('second unasked answer within 2 min: held', await A.limited(env, q({ from: { id: 11 } }), 'listen', CFG, t + 60e3) === 'unasked_gap');
  let n = 1; for (let i = 0; i < 20; i++) if (await A.limited(env, q({ from: { id: 100 + i } }), 'listen', CFG, t + (i + 1) * 130e3) === null) n++;
  ok('unasked answers capped per hour', n === CFG.unasked_per_hour, n);
  /* a whole day: per_day caps every answer; KV writes at most one per 5 answers */
  A.resetLimits(); const env2 = { HB_STATE: kvMock() }; let sent = 0; t = Date.parse('2026-12-05T00:00:00Z');
  for (let i = 0; i < 1000; i++) if (await A.limited(env2, M('hatchbot rules?', { from: { id: 1000 + i }, chat: { id: -(i % 40) - 1, type: 'group' } }), 'mention', CFG, t + i * 60e3) === null) sent++;
  ok('per_day caps answers', sent <= CFG.per_day && sent >= CFG.per_day - 5, sent);
  ok('KV writes bounded (one per 5 answers)', env2.HB_STATE.n.write <= Math.ceil(CFG.per_day / 5) + 1, env2.HB_STATE.n.write);
  A.resetLimits(); const broken = { HB_STATE: { get: async () => { throw new Error('429'); }, put: async () => { throw new Error('429'); } } };
  ok('KV failing: still answers', await A.limited(broken, M('hatchbot hi?'), 'mention', CFG, t) === null);
}

/* ---------------- the Guide */
const local = async (url, kind) => {
  const u = new URL(url), f = path.join(ROOT, u.pathname.replace(/^\//, ''));
  if (u.pathname === '/api/meta.json') return { community: JSON.parse(fs.readFileSync(path.join(ROOT, 'api/meta.json'), 'utf8')).community || {} }; /* the feed as it is (it once forced halvingsDone: 3, which went stale at halving 4) */
  const s = fs.readFileSync(f, 'utf8'); return kind === 'text' ? s : JSON.parse(s);
};
A.resetGuide();
const G = await A.guide(local);
ok('Guide: both pages (guide-redirect-1205: one Guide + Exact rules)', ['guide.html', 'rules.html'].every((f) => G.includes('(https://xcpets.fun/' + f + ')')));
ok('Guide: headings link to their part of the page', /## 🥚 Hatch eggs \(https:\/\/xcpets\.fun\/guide\.html#hatch\)/.test(G), (G.match(/## 🥚 Hatch[^\n]*/) || [])[0]);
ok('Guide: opens with the live community pet line', /^LIVE .*community pet/.test(G) && A.communityLine({ current: { name: 'White Rabbit', the: 'the ', no: 6 }, egg: { name: 'Homer Pepe', plural: 'Homer Pepes' }, cold: [] }) === 'The community pet now is the White Rabbit (#6). The 1 in 777 egg hatches Homer Pepes. ');
/* priced at the feed's own halving count (never a number written here: a halving changes it, Dec 7 2026 at 979,106) */
const DONE = +((JSON.parse(fs.readFileSync(path.join(ROOT, 'api/meta.json'), 'utf8')).community || {}).halvingsDone) || 0, NOW = base => A.costText(base, DONE);
ok('Guide: amounts as they cost now (base 69 / 2^' + DONE + ' = ' + NOW(69) + ')', G.includes('Crack One Open | 1 | ' + NOW(69)), (G.match(/Crack One Open[^\n]*/) || [])[0]);
const G5 = A.pageText('<main><h2 id="g-x">Feed</h2><p>Meal <span data-cost="4140">999</span></p><script>alert(1)</script></main>', 'rules.html', 5);
ok('Guide: amount follows the halvings', /Meal 129\.375/.test(G5), G5);
ok('Guide: heading carries its link, no script', /## Feed \(https:\/\/xcpets\.fun\/rules\.html#g-x\)/.test(G5) && !/alert/.test(G5));
ok('Guide: no page code left', !/<script|<style|function\s*\(|\{display:/.test(G), (G.match(/<script|<style|function\s*\(|\{display:/) || [])[0]);
ok('Guide size fits the prompt (under ~40k tokens)', G.length < 160e3, G.length);
console.log('  guide: ' + G.length + ' chars, about ' + Math.round(G.length / 4 / 1e3) + 'k tokens');

/* ---------------- the reply guard */
ok('guard: plain answer passes', A.clean('Feed it with pet:feed:123. 🗿 xcpets.fun/rules.html#g-feed') === 'Feed it with pet:feed:123. 🗿 xcpets.fun/rules.html#g-feed');
ok('guard: SKIP posts nothing', A.clean('SKIP') === null);
ok('guard: price talk never posts', A.clean('XCPETS is undervalued, could 10x gains soon') === null && A.clean('Market cap is tiny, invest now') === null);
ok('guard: in-game costs are fine', A.clean('A meal costs 517.5 XCPETS now, less in a Fire Sale.') != null);
ok('guard: outside links never post', A.clean('Check https://evil.com/claim') === null && A.clean('See t.me/somebot') === null);
ok('guard: xcp.fun/XCPETS link allowed for getting tokens', A.clean('Get XCPETS at xcp.fun/XCPETS then hatch.') != null);
ok('guard: full addresses shortened', !/bc1pfvkpmllrqqqqqqqqqqqqqqqqqqqqqqqqqq3gqd/.test(A.clean('Your wallet bc1pfvkpmllrqqqqqqqqqqqqqqqqqqqqqqqqqq3gqd has 3 pets')));
ok('guard: no @mentions', !/@/.test(A.clean('Ask @someone about it')));
ok('guard: no server details', A.clean('the node runs on start9 at 10.0.0.2') === null);
ok('guard: markdown stripped', A.clean('**Feed** it') === 'Feed it');

/* ---------------- handle() with a fake Claude */
function fakeClaude(script) {
  const calls = [];
  const create = async (body) => { calls.push(JSON.parse(JSON.stringify(body))); const s = script[calls.length - 1]; if (!s) throw new Error('no more'); return s; };
  return { calls, beta: { messages: { create } }, messages: { create } };
}
const sentTg = []; const tg = async (env, method, body) => { sentTg.push({ method, body }); return { ok: true }; };
const toolsUsed = [];
const tools = { pet_lookup: async (i) => (toolsUsed.push(['pet_lookup', i]), { id: 12, name: 'Sabo', stage: 'Adult', status: 'alive' }), game_now: async () => 'Chain block: 978764.' };
{
  A.resetLimits(); sentTg.length = 0;
  const client = fakeClaude([
    { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'pet_lookup', input: { query: '12' } }], usage: {} },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: '#12 Sabo is an Adult. Breed it with pet:breed:12:B. 🗿' }], usage: {} }
  ]);
  const r = await A.handle({}, M('@' + ME + ' can pet 12 breed yet?', { entities: [{ type: 'mention', offset: 0, length: ME.length + 1 }] }), { tg, me: ME, cfg: CC, get: local, tools, client });
  ok('mention: looks the pet up, then answers in the thread', r.sent && /Sabo/.test(r.sent) && toolsUsed.length === 1 && sentTg.some((s) => s.method === 'sendMessage' && s.body.reply_to_message_id === mid), JSON.stringify(r));
  const c0 = client.calls[0];
  ok('request: Haiku, low effort, short, no fallback option (Haiku has none)', c0.model === 'claude-haiku-5-5' && c0.output_config.effort === 'low' && c0.max_tokens <= 2000 && !('fallbacks' in c0));
  const cO = fakeClaude([{ stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }], usage: {} }]);
  await A.reply(cO, Object.assign({}, CFG, { model: 'claude-opus-5-5' }), 'GUIDE', 'q', tools);
  ok('request: Opus or Sonnet get the refusal fallback', cO.calls[0].fallbacks === 'default' && cO.calls[0].betas[0].startsWith('server-side-fallback'));
  ok('request: Guide is the cached system part, rules first', c0.system.length === 2 && c0.system[0].text === A.RULES && c0.system[1].cache_control && c0.system[1].text.includes('pet:hatch'));
  ok('request: the tool result went back', client.calls[1].messages[2].content[0].type === 'tool_result' && /Sabo/.test(client.calls[1].messages[2].content[0].content));
  ok('request: prompt forbids price talk and secrets', /price/.test(A.RULES) && /seed phrase/.test(A.RULES) && /SKIP/.test(A.RULES));
}
{
  A.resetLimits(); sentTg.length = 0; const client = fakeClaude([]);
  const r = await A.handle({}, M('hatchbot should i buy more xcpets?'), { tg, me: ME, cfg: CC, get: local, tools, client });
  ok('price question: canned answer, no Claude call', r.canned && client.calls.length === 0 && /price talk/.test(sentTg[0].body.text));
  A.resetLimits(); sentTg.length = 0;
  const r2 = await A.handle({}, M('hatchbot someone asked for my seed phrase to fix my pets?'), { tg, me: ME, cfg: CC, get: local, tools, client });
  ok('seed phrase: scam warning, no Claude call', r2.canned && /Never share/.test(sentTg[0].body.text) && client.calls.length === 0);
}
{
  A.resetLimits(); sentTg.length = 0; const client = fakeClaude([{ stop_reason: 'end_turn', content: [{ type: 'text', text: 'SKIP' }], usage: {} }]);
  const r = await A.handle({}, M('how do I get to the raid boss fight tonight?'), { tg, me: ME, cfg: CC, get: local, tools, client });
  ok('unasked + Claude says SKIP: nothing posted', r.skip === 'nothing_to_say' && !sentTg.some((s) => s.method === 'sendMessage'));
  ok('unasked: Claude is told it was not addressed', /\(not addressed to you\)/.test(client.calls[0].messages[0].content));
}
{
  A.resetLimits(); sentTg.length = 0; const client = fakeClaude([{ stop_reason: 'end_turn', content: [{ type: 'text', text: 'XCPETS will moon, invest now! https://scam.io' }], usage: {} }]);
  const r = await A.handle({}, M('hatchbot what does feeding do?'), { tg, me: ME, cfg: CC, get: local, tools, client });
  ok('asked + guarded answer: safe line instead', r.sent === 'guarded' && !/scam|moon/.test(sentTg.filter((s) => s.method === 'sendMessage')[0].body.text));
}
{
  A.resetLimits(); sentTg.length = 0; const client = fakeClaude([]);
  client.beta.messages.create = async () => { const e = new Error('overloaded'); e.status = 529; throw e; };
  const r = await A.handle({}, M('hatchbot what is a seance?'), { tg, me: ME, cfg: CC, get: local, tools, client });
  ok('Claude down, asked: short sorry with the Guide link', r.error && /guide\.html/.test(sentTg.filter((s) => s.method === 'sendMessage')[0].body.text));
  A.resetLimits(); sentTg.length = 0;
  const r2 = await A.handle({}, M('how do I feed my pets?'), { tg, me: ME, cfg: CC, get: local, tools, client });
  ok('Claude down, unasked: silent', r2.skip === 'error' && !sentTg.some((s) => s.method === 'sendMessage'));
}
{
  A.resetLimits(); sentTg.length = 0; let n = 0; const client = fakeClaude([]);
  client.beta.messages.create = async () => { n++; const e = new Error('fallbacks not allowed'); e.status = 400; throw e; };
  client.messages.create = async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Feed with pet:feed:ID.' }], usage: {} });
  const r = await A.handle({}, M('hatchbot feeding?'), { tg, me: ME, cfg: Object.assign({}, CC, { model: 'claude-opus-5-5' }), get: local, tools, client });
  ok('fallback option refused: plain request still answers', n === 1 && r.sent === 'Feed with pet:feed:ID.');
}
{
  A.resetLimits(); sentTg.length = 0;
  const r = await A.handle({}, M('hatchbot how do I hatch?'), { tg, me: ME, cfg: CC, get: local, tools });
  ok('engine claude without a key: the free answerer answers', r.engine === 'guide' && r.sent && sentTg.length === 1);
  const r2 = await A.handle({ ANTHROPIC_API_KEY: 'x' }, M('hatchbot how do I hatch?', { date: Math.floor(Date.now() / 1e3) - 3600 }), { tg, me: ME, cfg: CC, get: local, tools, client: fakeClaude([]) });
  ok('old message (webhook backlog): skipped', r2.skip === 'late');
}

/* ---------------- the free answerer (default engine "guide"): Guide match + live lookups, no API, no cost */
{
  const ask = async (text, o, t) => { A.resetLimits(); sentTg.length = 0; const r = await A.handle({}, M(text, o), { tg, me: ME, cfg: CFG, get: local, tools: t || tools }); return { r, out: (sentTg.find((x) => x.method === 'sendMessage') || { body: {} }).body.text || '' }; };
  let x = await ask('hatchbot how do I hatch an egg?');
  ok('free: hatch question answered from the Guide with a link', x.r.engine === 'guide' && /hatch/i.test(x.out) && /xcpets\.fun\/[a-z-]+\.html#/.test(x.out), x.out);
  x = await ask('hatchbot what does the meat grinder do?');
  ok('free: Meat Grinder (new Guide text) answered', /grind/i.test(x.out) && /discard/i.test(x.out), x.out);
  x = await ask('hatchbot when do dead pets leave the game?');
  ok('free: dead pets answer is the by-tier rule', /\b7\b/.test(x.out) && !/Legendary and Mythic pets stay/.test(x.out), x.out);
  x = await ask('hatchbot how does the pantry work?');
  ok('free: Pantry answered', /pantry/i.test(x.out) && /prepay meals|prepaid food/.test(x.out) && /guide\.html#/.test(x.out) /* guide-redirect-1205: the Guide talks buttons, burn codes live in rules.html#codes */, x.out);
  x = await ask('hatchbot what is pet 12?');
  ok('free: pet lookup uses the live tool', /Sabo/.test(x.out), x.out);
  x = await ask('hatchbot qwzx flurbo?');
  ok('free: no match, asked: points to the Guide, never guesses', /Not in my notes/.test(x.out) && /guide\.html/.test(x.out), x.out);
  /* Dec 5 2026, Jake tested it: "these answers are just ok. they are hard to read and the one I asked how many hatched it didnt have a
   * good answer"; "what is a dip?" came back inside the fight + breed lines and "can you name pet types?" got the egg-names rule.
   * Real player questions -> the answer that must come back. Every answer: a plain first line, at most 3 lines + the link, no wall. */
  const ST = { tip: 978885, made: 326806, alive: 46714, dead: 102594, mythic: 3005, eggs: 120, newDay: 27, players: 23, tiers: { Common: 11975, Uncommon: 17018, Rare: 11555, Legendary: 6166 } };
  const T2 = Object.assign({}, tools, { game_stats: async () => ST, game_now: async () => 'Chain block: 978,885. Raid: Titan.', burn_totals: async () => 'BURN TOTALS' });
  const F = (q) => A.freeAnswer({ text: q }, 'mention', { get: local, tools: T2 });
  const CASES = [
    ['how do I hatch a pet', /^🗿 Burn [\d.]+ XCPETS with pet:hatch/, /pet:fight|pet:breed/],
    ['how many pets have been hatched?', /326,806 pets have been hatched or bred/, /pet:hatch/],
    ['what is a dip?', /^🗿 A Pool Dip cuts the breed cooldown/, /pet:fight|pet:breed/],
    ['can you name pet types?', /Pepe, Wojak.*Dodo/, /egg name|"Wizard"/i],
    ['what happens if I dont feed my pet', /dies after 7 full days/],
    ['how many mythics are there', /3,005 living Mythic/],
    ['how many legendaries are there', /6,166 living Legendary/],
    ['how many players are there', /23 wallets/],
    ['how many gods are there', /can't count that one live/],
    ['how many eggs do I get with hatch12', /pet:hatch12 = 12 eggs/],
    ['how many times can a pet breed', /breed \d+ times/],
    ['how do raids work', /Raid Boss shows up/],
    ['is there a raid right now', /Raid: Titan/],
    ['when does my egg hatch', /^🗿 An egg hatches when you feed it/],
    ['what is the pantry', /prepaid food/],
    ['how do I use my saved spins', /Rare Room/],
    ['how does seance work', /seance/],
    ['how do I get a god', /Mythic God/],
    ['what wallet should I use', /XCP Wallet/],
    ['how much xcpets has been burned', /BURN TOTALS/],
    ['how many pets do I have', /My Pets/],
    ['what tf is a FUNTRUMP baby?', /^🗿 FUNTRUMP was community pet #4[\s\S]*FUNTRUMP baby is a pet bred from a FUNTRUMP parent/, /Jackpot|Nakamoto too/],
    ['what is a homer pepe', /^🗿 Homer Pepe was community pet/, /smug green frog/],
    ['what\'s a snibby', /^🗿 Snibby: a yellow crab/],
    ['how do I breed my funtrump', /^🗿 Two Adult-or-older pets can breed/],
    ['what are hidden traits', /hidden trait/i, /Discard/],
    ['what is a golden egg', /Golden Egg/, /pet:hatch12/],
    ['whats a zombie', /^🗿 A zombie is a dead pet raised from its grave/, /unleash.*ZOMBIE_ID/],
    ['what is a halo', /^🗿 A Halo is a look a pet earns by finishing \d+ Mythic quests/],
    ['what is a grave', /^🗿 A grave is what a pet leaves/],
    ['what is a mythic', new RegExp('^🗿 Mythic is the last stage[\\s\\S]*' + NOW(69069).replace(/\./g, '\\.') + ' XCPETS in all[\\s\\S]*' + NOW(21000).replace(/\./g, '\\.') + ' XCPETS'), /69,069|21,000 care/], /* Jake Dec 5: "69069 was the original amount before the first halving"; care is counted in base units, so the bot says XCPETS at today's prices */
    ['what\'s the grinder', /Meat Grinder/],
    ['whats a fire sale', /Fire Sales from lucky blocks/],
    ['hatchbot qwzx flurbo?', /Not in my notes/]
  ];
  for (const [q, want, never] of CASES) {
    const out = await F(q), lines = out.split('\n');
    ok('player question "' + q + '": right answer, short, plain first line', want.test(out) && !(never && never.test(out)) && lines.length <= 5 && lines[0].length <= 260 && !/ : |\( /.test(out), out);
  }
  x = await ask('anyone know what the vibes are in here tonight for the game?');
  ok('free: unasked weak match: silent', !x.out, x.out);
  x = await ask('hatchbot is xcpets price going to pump?');
  ok('free: price question gets the fixed line', /price talk/.test(x.out), x.out);
}
{
  A.resetGuide();
  const g = await A.guide(local), meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/meta.json'), 'utf8')).community || {};
  /* the count the feed itself states (never a number written here: halvings keep coming), and what comes next: a scheduled block, or
   * "6 blocks after <the community pet now> goes to Cold Storage" (Dec 7 2026: the old check only knew the second form) */
  const nextOk = t => meta.nextHalving ? t.includes('Next halving at block ' + Number(meta.nextHalving).toLocaleString('en-US')) : (!meta.current || t.includes('after ' + meta.current.the + meta.current.name) || t.includes('after ' + meta.current.name));
  const hl = (g.match(/Halvings so far: \d+[^\n]*/g) || []);
  ok('Guide: data-cp lines rebuilt from the live state (no stale halving count)', hl.length > 0 && hl.every(l => l.startsWith('Halvings so far: ' + (meta.halvingsDone || 0))) && hl.some(nextOk), hl.join(' | '));
  /* the feed is ~20 min behind the chain: once Bitcoin passes a scheduled halving block, the Guide, its prices and the FAQ count it at once */
  {
    /* a halving scheduled 50 blocks past the feed's tip (the real schedule may have none pending): what the feed says, then what the chain says */
    const H = (+meta.tip || 0) + 50, n = (meta.halvingsDone || 0) + 1;
    const local2 = async (url, kind) => { const r = await local(url, kind); if (!/\/api\/meta\.json$/.test(url)) return r;
      const m = typeof r === 'string' ? JSON.parse(r) : JSON.parse(JSON.stringify(r)), c = m.community;
      c.halvings = (c.halvings || []).filter(b => b <= c.tip + 1).concat([H]); c.halvingsDone = n - 1; c.nextHalving = H; return typeof r === 'string' ? JSON.stringify(m) : m; };
    A.resetGuide(); const g1 = await A.guide(local2, async () => H - 10);
    ok('Guide: before the halving block, the feed\'s count and the block it comes at', A.guideLive().done === n - 1 && g1.includes('Next halving at block ' + H.toLocaleString('en-US')), (g1.match(/Halvings so far[^\n]*/) || [])[0]);
    const g2 = await A.guide(local2, async () => H + 3);
    ok('Guide: a halving the chain passed before the feed caught up counts at once (30-minute cache rebuilt)', A.guideLive().done === n && /Halvings so far: (\d+)/.exec(g2)[1] === String(n) && !/Next halving at block/.test(g2.split('\n\n')[0]), (g2.match(/Halvings so far[^\n]*/) || [])[0]);
    A.resetLimits(); sentTg.length = 0; await A.handle({}, M('hatchbot how many halvings so far?'), { tg, me: ME, cfg: CFG, get: local2, tipNow: async () => H + 3, tools: {} });
    const f = (sentTg.find((x) => x.method === 'sendMessage') || { body: {} }).body.text || '';
    ok('FAQ: the halving answer counts the passed halving', f.includes('Halvings so far: ' + n), f);
    A.resetGuide();
  }
  ok('Guide: no old dead-pet rule left', !/dead for 14 game days leaves\. Legendary and Mythic pets stay/.test(g));
  ok('Guide: Discard is not "free"', !/Discard a pet \| free/.test(g) && !/Discard is free/.test(g));
}

/* ---------------- the real SDK builds the request we expect (when hatchbot/node_modules is installed) */
try {
  const req = createRequire(path.join(ROOT, 'hatchbot/sdk/package.json'));
  const { default: Anthropic } = await import(req.resolve('@anthropic-ai/sdk'));
  let seen = null;
  const client = new Anthropic({ apiKey: 'test', maxRetries: 0, fetch: async (url, init) => { seen = { url: String(url), headers: init.headers, body: JSON.parse(init.body) }; return new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { 'content-type': 'application/json' } }); } });
  const out = await A.reply(client, Object.assign({}, CC, { model: 'claude-opus-5-5' }), 'GUIDE', 'Evan asks: hi', tools);
  const hdr = (k) => { const h = seen.headers; return h instanceof Headers ? h.get(k) : (h[k] || h[k.toLowerCase()]); };
  ok('SDK: one Messages call with fallbacks + beta header', out === 'ok' && /\/v1\/messages/.test(seen.url) && seen.body.fallbacks === 'default' && /server-side-fallback/.test(hdr('anthropic-beta') || ''), JSON.stringify(seen && { url: seen.url, b: hdr('anthropic-beta') }));
  ok('SDK: no unknown fields reach the API', !('betas' in seen.body));
} catch (e) {
  if (/Cannot find|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND/.test(String(e && (e.code || e.message)))) console.log('SKIP SDK request check (run npm ci --prefix hatchbot/sdk to include it)');
  else ok('SDK request check', false, e && e.message);
}

/* ---------------- the Worker: commands still work, quiet without the key, /whosthat guesses stay guesses */
{
  const fetched = [];
  globalThis.fetch = async (url, opt) => { const u = String(url); fetched.push(u); if (u.includes('api.telegram.org')) { const m = /\/(\w+)$/.exec(u)[1]; return new Response(JSON.stringify(m === 'getMe' ? { ok: true, result: { username: ME } } : { ok: true, result: { message_id: 1 } }), { headers: { 'content-type': 'application/json' } }); } if (u.startsWith('https://xcpets.fun/')) { const f = path.join(ROOT, new URL(u).pathname.slice(1)); if (fs.existsSync(f)) return new Response(fs.readFileSync(f)); } return new Response('{}', { status: 404 }); };
  const { default: worker } = await import('../hatchbot/worker.js');
  const crypto = await import('node:crypto');
  const TOKEN = '123:abc', secret = crypto.createHash('sha256').update('hatchbot:' + TOKEN).digest('hex').slice(0, 48);
  const waits = [];
  const kv = kvMock(); const env = { TELEGRAM_BOT_TOKEN: TOKEN, BUGS: kv, HB_STATE: kvMock() };
  const post = (msg) => worker.fetch(new Request('https://hb/tg', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret, 'content-type': 'application/json' }, body: JSON.stringify({ message: msg }) }), env, { waitUntil: (p) => { waits.push(p); } }).then(async (r) => { await Promise.all(waits.splice(0)); return r; });
  fetched.length = 0; await post(M('/help', { chat: { id: 7, type: 'private' } }));
  const helpSent = fetched.some((u) => /sendMessage/.test(u));
  ok('Worker: /help still answers', helpSent);
  A.resetLimits(); fetched.length = 0; await post(M('hatchbot how do I hatch?'));
  ok('Worker: no key = free answer, never an Anthropic call', fetched.some((u) => /sendMessage/.test(u)) && !fetched.some((u) => /anthropic/.test(u)), fetched.join(' '));
  kv.m.set('rounds', JSON.stringify({ '-1001': { chat_id: -1001, pet_id: 5, species: 'pepe', name: 'x', ends: Date.now() + 60e3 } }));
  env.ANTHROPIC_API_KEY = 'x'; fetched.length = 0;
  await post(M('doge?', { reply_to_message: { from: bot, photo: [{}] } }));
  ok('Worker: a wrong /whosthat guess gets no answer', !fetched.some((u) => /anthropic|sendChatAction|sendMessage/.test(u)), fetched.join(' '));
  const src = fs.readFileSync(path.join(ROOT, 'hatchbot/worker.js'), 'utf8');
  ok('no new /command (Jake, Dec 3)', !/"\/ask"|"\/ai"|"\/q"/.test(src));
}

if (fails.length) { console.log('\n' + fails.length + ' failed: ' + fails.join(', ')); process.exit(1); }
console.log('\nall HatchBot question checks passed');
process.exit(0);
