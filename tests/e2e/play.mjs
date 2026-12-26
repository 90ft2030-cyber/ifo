// End-to-end play test: serves the built game and plays it with real keys and touch.
// Built for a slow software renderer: small viewport, low quality, waits on state.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeClaude } from './online.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(join(dirname(process.execPath), '../lib/node_modules/'))('playwright');
const SAVE = 'world-of-destruction:save', SETTINGS = 'world-of-destruction:settings';
const T = 90_000;
// `play.mjs touch online` runs only those parts, so the parts can run side by side; no names means everything.
const only = process.argv.slice(2), part = (n) => !only.length || only.includes(n);

// ---- the page under test: dist/, or a throwaway build when dist/ is older than the sources
const newest = (p) => (statSync(p).isDirectory() ? Math.max(0, ...readdirSync(p).map((f) => newest(join(p, f)))) : statSync(p).mtimeMs);
let page = join(ROOT, 'dist/index.html'), temp = null;
if (!existsSync(page) || statSync(page).mtimeMs < Math.max(newest(join(ROOT, 'src')), newest(join(ROOT, 'index.html')))) {
  temp = mkdtempSync(join(tmpdir(), 'wod-e2e-'));
  const { build } = await import('vite');
  await build({ root: ROOT, configFile: join(ROOT, 'vite.config.js'), logLevel: 'error', build: { outDir: temp, emptyOutDir: true } });
  page = join(temp, 'index.html');
  console.log('note: dist/ is missing or stale, testing a fresh build of src/ (run `npm run build` to update dist/)');
}
const html = readFileSync(page);
const frame = '<!doctype html><meta charset="utf-8"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" src="/"></iframe>';
const server = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(q.url === '/frame' ? frame : html); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const failures = []; let passed = 0;

async function open({ width = 480, height = 270, touch = false, save = null, online = false, ctx: shared = null } = {}) {
  const ctx = shared || await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  if (online && !shared) await ctx.addInitScript(fakeClaude);
  if (!shared) await ctx.addInitScript(([s, k, save]) => {
    try {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1'); localStorage.setItem(s, '{"quality":"low","sound":true}');
      if (save !== null) localStorage.setItem(k, save);
    } catch { /* sandboxed */ }
  }, [SETTINGS, SAVE, save]);
  const p = await ctx.newPage(); const errors = [], external = [];
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  p.on('request', (r) => { if (!r.url().startsWith(URL_) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url()); });
  const g = {
    ctx, p, errors, external,
    st: () => p.evaluate(() => window.__game.state()),
    debug: (f, ...a) => p.evaluate(([f, a]) => window.__game.debug[f](...a), [f, a]),
    until: (fn, arg, timeout = T) => p.waitForFunction(fn, arg, { timeout, polling: 100 }),
    frames: (n = 3) => p.evaluate((n) => new Promise((ok) => { let k = 0; const f = () => (++k >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n),
    press: async (key) => { await p.keyboard.press(key, { delay: 60 }); await g.frames(2); },
    async load() { await p.goto(URL_); await g.ready(); },
    async ready() { await g.until(() => window.__game?.ready); },
    async start(name) { await p.getByRole('button', { name, exact: true }).click(); if (name === 'بداية جديدة') await p.locator('.act.kind').first().click(); await g.until(() => window.__game.state().mode === 'play'); await g.debug('noTrials'); },
    async reload() { await p.reload(); await g.ready(); },
  };
  return g;
}

/** A named check: records the failure and carries on with the next one. */
async function check(name, fn) {
  const t = Date.now();
  try { await fn(); passed++; console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
  catch (e) { failures.push(name); console.log(`FAIL ${name}: ${e.message.split('\n')[0]}`); }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };
const heal = (g) => g.debug('setHp', 1e9);

/** Wait for a conversation and read it to its end. */
async function talk(g) { await g.until(() => window.__game.state().mode === 'dialogue'); for (let i = 0; i < 9 && (await g.st()).mode === 'dialogue'; i++) await g.press('Enter'); must((await g.st()).mode === 'play', 'still talking'); }

/** Walk the main story with the debug hook up to the given quest. */
async function questUntil(g, id) {
  for (let i = 0; i < 14; i++) {
    const q = (await g.st()).questId; if (q === id) return;
    await g.debug('completeQuest'); await g.until((q) => window.__game.state().questId !== q, q);
  }
  throw new Error(`never reached ${id}`);
}

// ---------------------------------------------------------------- desktop, keyboard
if (part('desktop')) {
const d = await open();
await check('boots, title offers a new game', async () => { await d.load(); await d.start('بداية جديدة'); });
await check('walks to the elder with W, talks with E, first quest done', async () => {
  await d.p.keyboard.down('KeyW');
  try { await d.until(() => document.querySelector('.prompt.on')); } finally { await d.p.keyboard.up('KeyW'); }
  await d.press('KeyE'); await d.until(() => window.__game.state().mode === 'dialogue');
  for (let i = 0; i < 6 && (await d.st()).mode === 'dialogue'; i++) await d.press('KeyE');
  must((await d.st()).questId === 'q_qi', `quest is ${(await d.st()).questId}`);
});
await check('J kills an enemy and gains qi', async () => {
  const v = await d.st(); await d.debug('teleport', v.x - 90, v.z); // the village itself is safe
  const qi = v.qi, end = Date.now() + 2 * T;
  while ((await d.st()).qi <= qi) { must(Date.now() < end, 'no kill'); await heal(d); await d.press('KeyJ'); }
});
await check('Escape pauses (W does nothing), Escape resumes', async () => {
  await heal(d); await d.press('Escape'); const a = await d.st(); must(a.paused, 'not paused');
  await d.p.keyboard.down('KeyW'); await d.frames(10); await d.p.keyboard.up('KeyW'); const b = await d.st();
  must(a.x === b.x && a.z === b.z, 'moved while paused');
  await d.press('Escape'); must((await d.st()).mode === 'play', 'did not resume');
});
await check('M opens and closes the map', async () => {
  await d.press('KeyM'); must((await d.st()).mode === 'map' && await d.p.locator('.mapbox').isVisible(), 'no map');
  await d.press('KeyM'); must((await d.st()).mode === 'play', 'map stuck');
});
await check('1 casts the time power and spends mana', async () => {
  const before = (await d.st()).mana; await d.press('Digit1');
  await d.until((m) => window.__game.state().mana < m, before - 5);
});
await check('holding Q meditates and gains qi', async () => {
  await heal(d); await d.debug('teleport', 791, -360); await d.frames(3); const qi = (await d.st()).qi;
  await d.p.keyboard.down('KeyQ');
  try { await d.until((q) => window.__game.state().qi > q + 1, qi); } finally { await d.p.keyboard.up('KeyQ'); }
});
await check('breakthrough banner and damage flash cover the screen width', async () => {
  await d.p.setViewportSize({ width: 480, height: 640 }); await d.frames(2); // taller than the 500 px landscape rules
  await d.debug('giveQi', 100); await d.until(() => document.querySelector('.banner.go strong'));
  const w = await d.p.evaluate(() => ({ view: innerWidth, banner: document.querySelector('.banner').offsetWidth, flash: document.querySelector('.flash').classList.add('go') || document.querySelector('.flash').offsetWidth }));
  await d.p.setViewportSize({ width: 480, height: 270 });
  must(w.banner === w.view && w.flash === w.view, `viewport ${w.view}, banner ${w.banner}, flash ${w.flash}`);
});
await check('F flies on the sword, Space climbs, F lands', async () => {
  await d.debug('giveQi', 1000); await d.debug('teleport', 0, 0); await heal(d); await d.press('KeyF');
  must((await d.st()).flying, 'not flying'); const y = (await d.st()).y;
  await d.p.keyboard.down('Space');
  try { await d.until((y) => window.__game.state().y > y + 8, y); } finally { await d.p.keyboard.up('Space'); }
  await d.press('KeyF'); must(!(await d.st()).flying, 'still flying'); await d.until(() => window.__game.state().swimming);
});
await check('death respawns at a visited place with qi kept', async () => {
  const qi = (await d.st()).qi; await d.debug('setHp', 0); must((await d.st()).dead, 'not dead');
  await d.press('Digit1'); await d.press('KeyF'); must(!(await d.st()).flying, 'flew while dead');
  await d.until(() => !window.__game.state().dead); const s = await d.st();
  must(s.hp === s.maxHp && s.qi >= qi && !s.swimming, `hp ${s.hp}/${s.maxHp} qi ${s.qi}/${qi}`);
});
await check('reload then continue keeps progress and position', async () => {
  const a = await d.st(); await d.reload(); await d.start('كمّل'); const b = await d.st();
  must(b.questId === a.questId && b.stage === a.stage && b.qi >= a.qi, 'progress lost');
  must(Math.hypot(a.x - b.x, a.z - b.z) < 30, `position ${a.x},${a.z} -> ${b.x},${b.z}`);
});
await check('clicking a settings label in the pause menu changes nothing', async () => {
  await d.press('Escape'); await d.p.getByRole('button', { name: 'صامت', exact: true }).click();
  const read = () => d.p.evaluate((k) => localStorage.getItem(k), SETTINGS); const before = await read();
  await d.p.locator('.row > span', { hasText: 'الصوت' }).first().click(); const after = await read();
  await d.press('Escape'); must(before === after, `${before} -> ${after}`);
});
await check('a boss killed early counts, the story runs through to the ending', async () => {
  await heal(d); await d.debug('killBoss', 'demon'); must((await d.st()).powers.includes('demon'), 'no power');
  await questUntil(d, 'q_gate'); await heal(d); await d.debug('killBoss', 'gate');
  await d.until(() => window.__game.state().questId === 'q_ruin'); await heal(d); await d.debug('killBoss', 'ruin'); await talk(d); await d.press('KeyJ');
  await d.until(() => document.querySelector('.screen.ending'), null, 2 * T);
});
await check('reload after the ending: continue into free roam', async () => {
  await d.p.getByRole('button', { name: 'ارجع لعالمك قبل الضربة' }).click(); await d.reload(); await d.start('كمّل');
  const s = await d.st(); must(s.ended && s.questId === null, `ended ${s.ended} quest ${s.questId}`); await d.frames(5);
});
await check('desktop: no console errors, no external requests', async () => { must(!d.errors.length, d.errors[0]); must(!d.external.length, d.external[0]); });
await d.ctx.close();

await check('reload right after the last boss still shows the ending', async () => {
  const g = await open();
  try {
    await g.load(); await g.start('بداية جديدة'); await questUntil(g, 'q_gate'); await heal(g); await g.debug('killBoss', 'gate'); await g.until(() => window.__game.state().questId === 'q_ruin'); await heal(g); await g.debug('killBoss', 'ruin'); await talk(g);
    await g.until(() => window.__game.state().questId === null); await g.reload(); await g.start('كمّل');
    await g.until(() => document.querySelector('.screen.ending'), null, 30_000);
  } finally { await g.ctx.close(); }
});

}
// ---------------------------------------------------------------- sword fight
import { LANDMARKS } from '../../src/data/lore.js';
import { FRUITS } from '../../src/data/fruits.js';
const ids = FRUITS.map((f) => f.id);
const arena = async () => { const f = await open(); await f.load(); await f.start('بداية جديدة'); await f.debug('teleport', 791, -360); await f.frames(4); return f; };
// Rolls and plunges can be over between two polls: watch every frame.
const onFrame = (g, test, act = 'null') => g.p.evaluate(`new Promise((ok, no) => { const end = performance.now() + 30000, go = () => { const s = window.__game.state(); if (${test}) ok(${act}); else if (performance.now() > end) no(new Error('never happened')); else requestAnimationFrame(go); }; go(); })`);
if (part('fight')) {
const f = await arena();
const state = (k) => f.p.evaluate((k) => window.__game.state()[k], k), calm = () => f.until(() => { const s = window.__game.state(); return s.stamina >= 99 && s.roll < 0 && !s.move && !s.dead && s.grounded; });
const down = (k) => f.p.keyboard.down(k), up = (k) => f.p.keyboard.up(k);
await check('fight: R rolls, spends stamina, and it comes back', async () => {
  await calm(); await f.p.keyboard.press('KeyR', { delay: 60 }); await f.until(() => window.__game.state().stamina < 85); await calm();
});
await check('fight: a hit at the start of a roll is a perfect dodge and slows time', async () => {
  await calm(); const seen = onFrame(f, 's.roll >= 0', "[window.__game.debug.hitMe(20), window.__game.state().hp >= s.hp, window.__game.state().witch > 0]");
  await f.p.keyboard.press('KeyR', { delay: 60 }); const got = await seen; must(String(got) === 'dodge,true,true', `dodge, unhurt, slowed: ${got}`);
});
await check('fight: L parries at the moment of impact, blocks after it, nothing without it', async () => {
  await calm(); await heal(f); await down('KeyL');
  const first = await f.p.evaluate(() => new Promise((ok) => { const go = () => (window.__game.state().blocking ? ok(window.__game.debug.hitMe(20)) : requestAnimationFrame(go)); go(); }));
  await f.frames(12); await f.p.waitForTimeout(600); const second = await f.debug('hitMe', 20); await up('KeyL'); await f.until(() => !window.__game.state().blocking); await f.p.waitForTimeout(600);
  const third = await f.debug('hitMe', 20); must(first === 'parry' && second === 'block' && third === 'hurt', `${first}, ${second}, ${third}`);
});
await check('fight: H eats a pill that heals', async () => {
  await calm(); await f.debug('setHp', 30); const pills = await state('pills'); await f.press('KeyH'); await f.until(() => window.__game.state().hp > 60); must((await state('pills')) === pills - 1, 'pill not spent');
});
await check('fight: K alone thrusts, in the air it plunges', async () => {
  await calm(); await down('KeyK'); await f.until(() => window.__game.state().move === 'thrust'); await up('KeyK'); await calm();
  // a double jump: from a single one the plunge can last one slow frame
  await f.press('Space'); await f.until(() => !window.__game.state().grounded); await f.press('Space'); const seen = onFrame(f, "s.move === 'plunge'"); await f.p.keyboard.press('KeyK', { delay: 60 }); await seen; await calm();
});
await check('fight: a second mouse button works while the first is held', async () => {
  await calm(); await f.p.mouse.move(240, 130); await f.p.mouse.down({ button: 'right' }); await f.until(() => window.__game.state().blocking);
  const seen = onFrame(f, "s.move === 'thrust'"); await f.p.mouse.down({ button: 'middle' }); await seen; await f.p.mouse.up({ button: 'middle' }); await f.p.mouse.up({ button: 'right' }); await f.until(() => !window.__game.state().blocking);
});
await check('fight: difficulty is picked in the pause menu and kept', async () => {
  await heal(f); await f.debug('teleport', 791, -360); await f.press('Escape'); await f.p.getByRole('button', { name: 'صعب', exact: true }).click(); must((await f.p.evaluate((k) => JSON.parse(localStorage.getItem(k)).diff, SETTINGS)) === 'hard', 'not saved'); await f.press('Escape');
});
await f.ctx.close();
}
if (part('arms')) {
const kinds = { sword: 'sw_lastoath', spear: 'sp_dawn', sabre: 'sb_ember', gauntlets: 'ga_sunfire', fan: 'fa_palm' };
const f = await arena(); await f.debug('giveQi', 9000); await f.debug('clearFoes'); const far = await f.debug('gateAt', 0); await f.debug('teleport', far.x + 40, far.z);
const rest = () => f.until(() => { window.__game.debug.clearFoes(); const s = window.__game.state(); return s.swing < 0 && !s.chain && s.stamina >= 99 && s.grounded && !s.dead; });
/** One move from rest at a foe `ahead` metres away: how many blows were counted. */
const blow = async (n, key, ahead) => {
  await heal(f); await rest(); await f.debug('foe', 'wolf', ahead, 18, 30); await f.debug('combo', n); const before = (await f.st()).swings; await f.p.keyboard.press(key, { delay: 60 }); await f.until((b) => window.__game.state().swings > b, before);
  return f.p.evaluate(() => new Promise((ok) => { let top = 0, t = 0; const go = () => { const g = window.__game, s = g.state(); g.debug.setHp(1e9); top = Math.max(top, s.chain); if (s.swing < 0) t++; if (t > 45) ok(top); else requestAnimationFrame(go); }; go(); }));
};
for (const [kind, id] of Object.entries(kinds)) await check(`arms: every move of the ${kind} lands, without errors`, async () => {
  await f.debug('give', id); await f.until((id) => { const g = window.__game; if (g.state().weapon === id) return true; g.debug.hold(id); }, id); must((await f.st()).kind === kind, 'wrong kind');
  for (let n = 0; n < 5; n++) must((await blow(n, 'KeyJ', 2.6)) > 0, `light ${n} hit nothing`);
  for (let n = 0; n < 4; n++) must((await blow(n, 'KeyK', 3)) > 0, `heavy ${n} hit nothing`);
  must(!f.errors.length, f.errors[0]);
});
await check('arms: a crescent and a crack in the ground reach a far foe; swapping the weapon ends them', async () => {
  await f.debug('hold', 'fa_palm'); must((await blow(0, 'KeyK', 13)) > 0, 'the crescent fell short'); await f.debug('hold', 'sb_ember'); must((await blow(3, 'KeyK', 11)) > 0, 'the crack fell short');
  await rest(); await f.debug('foe', 'wolf', 11, 18, 30); await f.debug('combo', 3); await f.until(() => !window.__game.state().chain); await f.p.keyboard.press('KeyK', { delay: 60 }); await f.p.evaluate(() => new Promise((ok) => { const go = () => { const g = window.__game; if (g.state().struck > 0 && g.state().move === 'slam') { g.debug.hold('fa_palm'); ok(); } else requestAnimationFrame(go); }; go(); }));
  await f.p.waitForTimeout(900); must((await f.st()).chain === 0, 'it went on with another weapon');
});
await f.ctx.close();
}
if (part('lands')) await check('lands: every region is drawn in its own style, day and night, without errors', async () => {
  const f = await arena(); await f.debug('giveQi', 9000); const at = { frost: [560, -560], gilt: [250, 640], earth: [330, -300], wash: null, manga: null };
  const sect = await f.debug('lair', 'demon'); at.manga = [sect.x + 50, sect.z]; at.wash = [LANDMARKS.find((l) => l.id === 'sect').pos[0], LANDMARKS.find((l) => l.id === 'sect').pos[1] + 20];
  for (const [style, [x, z]] of Object.entries(at)) {
    await f.debug('teleport', x, z); await heal(f); await f.until((k) => { const g = window.__game, s = g.state(); g.debug.clearFoes(); g.debug.setHp(1e9); return s.style[k] > 0.85; }, style);
    const { style: now } = await f.st(); for (const k in now) if (k !== style) must(now[k] < 0.15, `${k} is still on in ${style}`);
    for (const h of [0.15, 0.8]) { await f.debug('hour', h); await f.frames(3); } must(!f.errors.length, f.errors[0]);
  }
  await f.ctx.close();
});
if (part('foes')) {
const f = await arena(), state = (k) => f.p.evaluate((k) => window.__game.state()[k], k);
await check('fight: Tab locks on, every kind of enemy fights without errors', async () => {
  for (const id of await f.debug('foes')) {
    await f.debug('clearFoes'); await heal(f); await f.debug('foe', id, 6, 0); await f.press('Tab'); must(await state('lock'), `no lock on ${id}`);
    for (let i = 0; i < 9; i++) { await heal(f); await f.press(i % 3 ? 'KeyJ' : 'KeyK'); await f.p.waitForTimeout(250); }
    if (await state('lock')) await f.press('Tab');
  }
  must(!f.errors.length, f.errors[0]);
});
await f.ctx.close();
}
// Half the bosses each, so they can run side by side.
for (const [name, ids] of [['bosses1', ['earth', 'storm', 'demon']], ['bosses2', ['light', 'void', 'gate']]]) if (part(name)) {
const f = await arena();
await check(`fight: ${ids} go through its three phases without errors`, async () => {
  await f.debug('clearFoes'); await f.debug('giveQi', 1e7); // strong enough to outlive a late boss between heals
  for (const id of ids) {
    const s = await f.debug('lair', id); await f.debug('teleport', s.x + 9, s.z); await heal(f); await f.until((id) => { const b = window.__game.state().boss; return b?.id === id && b.engaged; }, id);
    for (const want of [2, 3]) {
      for (let i = 0; i < 40 && (await f.st()).boss?.phase < want; i++) { await heal(f); await f.debug('hurtBoss', 0.06); await f.frames(2); } // small bites: a critical hit must not skip a phase
      must((await f.st()).boss?.phase === want, `${id} phase ${(await f.st()).boss?.phase}`);
      for (let i = 0; i < 8; i++) { await heal(f); await f.p.waitForTimeout(400); }
    } must(!f.errors.length, `${id}: ${f.errors[0]}`);
  }
});
await f.ctx.close();
}
// ---------------------------------------------------------------- the end of the story
if (part('finale')) {
const old = { v: 1, qi: 30000, talent: 10, powers: ['time', 'earth', 'storm', 'demon', 'light', 'void'], rings: {}, quest: 9, bosses: ['earth', 'storm', 'demon', 'light', 'void', 'gate'], crystals: [], visited: ['village'], pos: [791, -360], hp: 1, mana: 1, ended: true, hints: 1, rev: 5, blank: false, name: '', gear: { kind: 'sword', own: ['sp_dawn', 'sb_ember'], slots: ['sp_dawn', 'sb_ember'], cur: 1, trials: 99, eyes: 2 } };
const F = await open({ save: JSON.stringify(old) }); await F.load(); await F.p.getByRole('button', { name: 'كمّل', exact: true }).click(); await F.until(() => window.__game.state().mode === 'play');
await check('finale: a finished old save meets both dooms by itself; each leaves one breath and is survived', async () => {
  must((await F.st()).questId === 'q_doom', (await F.st()).questId); const far = await F.debug('gateAt', 0); await F.debug('teleport', far.x + 40, far.z); await F.p.evaluate(() => { window.__low = []; window.__keep = setInterval(() => { const g = window.__game, s = g.state(); g.debug.clearFoes(); if (s.doom === null && s.fate < 2) g.debug.calm(); if (s.doom === 0) g.debug.setHp(1e9); if (s.doom >= 2 && s.hp < 5) window.__low[s.fate] = 1; }, 60); });
  for (const n of [1, 2]) await F.until((n) => window.__game.state().fate === n, n); /* the second may start at once */ await F.p.evaluate(() => clearInterval(window.__keep));
  const s = await F.st(), low = await F.p.evaluate(() => window.__low); must(low[0] && low[1], 'never brought down to one breath'); must(s.hp > s.maxHp * 0.9 && !s.downed && !s.dead, `hp ${s.hp}`); await F.until(() => window.__game.state().questId === 'q_ruin');
});
await check('finale: found weapons break on him, the first death wakes the blood weapon, the second is a real one', async () => {
  const at = await F.debug('lair', 'gate'); await F.debug('teleport', at.x + 9, at.z); await talk(F);
  for (let i = 0; i < 200 && (await F.st()).weapon; i++) { await heal(F); const s = await F.st(); if (s.stamina > 30) await F.press('KeyJ'); if (i % 20 === 19) await F.press('KeyT'); await F.debug('teleport', at.x + 2.5, at.z); }
  let s = await F.st(); must(!s.weapon, 'the found weapon is still whole'); must(s.boss.hp === s.boss.maxHp, 'a found weapon cut him');
  await F.debug('setHp', 0); await F.until(() => window.__game.state().downed); must(!(await F.st()).dead, 'died for real'); await talk(F); s = await F.st(); must(s.awake && s.hp === s.maxHp && s.boss.engaged, 'did not rise'); must(s.own.length === 2 && !s.grave, 'lost the bag');
  await F.debug('setHp', 0); await F.until(() => window.__game.state().dead); await F.until(() => !window.__game.state().dead); s = await F.st(); must(!s.awake && !s.bosses.includes('ruin'), 'the fight did not start over');
});
await check('finale: he strikes first even a player who never falls, then dies; one swing ends the world', async () => {
  const at = await F.debug('lair', 'gate'); await F.debug('teleport', at.x + 9, at.z); await talk(F);
  const bite = async (end) => { for (let i = 0; i < 200 && !(await F.p.evaluate(end)); i++) { await heal(F); await F.debug('hurtBoss', 0.06); await F.frames(2); } };
  await bite('window.__game.state().downed'); must((await F.st()).boss.hp > 0, 'he died before the awakening'); await talk(F); await bite('window.__game.state().last !== null'); await talk(F); await F.press('KeyJ');
  await F.until(() => document.querySelector('.screen.ending')); await F.p.getByRole('button', { name: 'ارجع لعالمك قبل الضربة' }).click(); await F.frames(4);
  const s = await F.st(); must(s.mode === 'play' && s.ended && s.questId === null && !s.awake, JSON.stringify(s).slice(0, 200)); must(!F.errors.length, F.errors[0]);
});
await check('finale: a quality switch in the middle of a doom lets go of the player', async () => {
  await F.debug('teleport', 791, -360); await F.debug('doom', 0); await F.frames(3); await F.until(() => { window.__game.debug.setHp(1e9); return window.__game.state().doom >= 2; }); await F.press('Escape'); await F.p.getByRole('button', { name: 'عالية', exact: true }).click(); await F.press('Escape');
  const a = await F.st(); must(a.doom === null && !a.downed, 'still held'); await F.p.keyboard.down('KeyW'); await F.p.waitForTimeout(2500); await F.p.keyboard.up('KeyW'); const b = await F.st(); must(Math.hypot(a.x - b.x, a.z - b.z) > 0.5, 'cannot move');
});
await F.ctx.close();
}
// ---------------------------------------------------------------- bad saves, sandbox
if (part('saves')) {
const base = { v: 1, qi: 100, talent: 0, powers: ['time'], rings: {}, quest: 1, bosses: [], crystals: [], visited: ['village'], pos: null, hp: 1, mana: 1, ended: false, hints: 0 };
for (const [name, save] of [['unreadable save', 'garbage{'], ['negative ring count in save', JSON.stringify({ ...base, rings: { time: -1 } })]]) {
  await check(`${name}: the game still starts`, async () => {
    const g = await open({ save });
    try { await g.p.goto(URL_); await g.until(() => window.__game?.ready || document.querySelector('.fatal')); must(await g.p.evaluate(() => !document.querySelector('.fatal')), 'fatal error screen'); }
    finally { await g.ctx.close(); }
  });
}
await check('runs inside a sandboxed iframe without storage', async () => {
  const g = await open();
  try {
    await g.p.goto(`${URL_}frame`); const f = g.p.frameLocator('iframe');
    await f.getByRole('button', { name: 'بداية جديدة' }).click({ timeout: T }); await f.locator('.act.kind').first().click(); await f.locator('.status').waitFor({ timeout: T });
    must(!g.errors.length, g.errors[0]);
  } finally { await g.ctx.close(); }
});

}
// ---------------------------------------------------------------- phone, touch
if (part('touch')) {
const m = await open({ width: 390, height: 844, touch: true });
const cdp = await m.ctx.newCDPSession(m.p);
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
await check('touch: tap new game', async () => {
  await m.load(); await m.p.getByRole('button', { name: 'بداية جديدة' }).tap(); await m.p.locator('.act.kind').first().tap(); await m.until(() => window.__game.state().mode === 'play');
});
await check('touch: joystick moves while a second finger jumps', async () => {
  const a = await m.st(), stick = { x: 70, y: 690, id: 1 }, up = { ...stick, y: 630 };
  const jb = await m.p.locator('.tb.jump').boundingBox();
  await touch('touchStart', [stick]); await touch('touchMove', [up]);
  try {
    await m.until((z) => Math.abs(window.__game.state().z - z) > 2, a.z);
    const y = (await m.st()).y;
    await touch('touchStart', [up, { x: jb.x + jb.width / 2, y: jb.y + jb.height / 2, id: 2 }]);
    await m.until((y) => window.__game.state().y > y + 0.4, y);
  } finally { await touch('touchEnd', []); }
  await m.frames(8); const b = await m.st(); await m.frames(8); const c = await m.st();
  must(Math.hypot(c.x - b.x, c.z - b.z) < 1.5, 'still walking after release');
});
await check('touch: talk button opens the dialogue, taps finish it', async () => {
  await m.debug('teleport', 619.5, -181); await m.p.locator('.tb.talk').tap(); await m.until(() => window.__game.state().mode === 'dialogue');
  for (let i = 0; i < 6 && (await m.st()).mode === 'dialogue'; i++) { await m.p.touchscreen.tap(195, 300); await m.frames(3); }
  must((await m.st()).questId === 'q_qi', 'quest not advanced');
});
await check('touch: rotate to landscape, buttons stay on screen, pause works', async () => {
  await m.p.setViewportSize({ width: 844, height: 390 }); await m.frames(5);
  for (const c of ['.tb.attack', '.tb.heavy', '.tb.dodge', '.tb.block', '.tb.lock', '.tb.pill', '.tb.jump', '.tb.fly', '.tb.med', '.slot', '.status', '.corner']) {
    const r = await m.p.locator(c).first().boundingBox();
    must(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= 845 && r.y + r.height <= 391, `${c} off screen ${JSON.stringify(r)}`);
  }
  await m.p.getByRole('button', { name: 'إيقاف' }).tap(); await m.until(() => window.__game.state().paused);
  await m.p.getByRole('button', { name: 'كمّل اللعب' }).tap(); await m.until(() => window.__game.state().mode === 'play');
});
await check('touch: no console errors', async () => { must(!m.errors.length, m.errors[0]); });

}
// ---- online: account save and friends, over a fake of the platform's API
if (part('online')) {
const A = await open({ online: true }); await A.load();
await check('account: progress comes back on a device with empty storage', async () => {
  await A.p.locator('.name input').fill('Msm فهد'); await A.start('بداية جديدة'); await A.debug('giveQi', 900); const { stage } = await A.st(); must(stage > 0, 'no stage gained');
  await A.press('Escape'); await A.until(() => JSON.parse(localStorage.getItem('fake:doc'))?.save.qi >= 900);
  await A.p.evaluate((k) => { addEventListener('pagehide', () => localStorage.removeItem(k)); }, SAVE); await A.p.reload(); await A.ready();
  await A.start('كمّل'); must((await A.st()).stage === stage, 'stage lost');
});
await check('account: a late answer asks before replacing a new game', async () => {
  const L = await open({ online: true }); await L.ctx.addInitScript(() => { const use = window.claude.use; window.claude.use = (n) => (n === 'db' ? new Promise((ok) => { window.__late = () => use(n).then(ok); }) : use(n)); });
  await L.p.goto(URL_); await L.ready(); await L.p.evaluate(() => localStorage.setItem('fake:doc', JSON.stringify({ v: 1, sid: 'z', t0: 1, save: { v: 1, qi: 900, rev: 500 } })));
  await L.start('بداية جديدة'); await L.p.evaluate(() => window.__late()); await L.p.getByRole('button', { name: 'كمّل من القديم' }).click();
  await L.until(() => window.__game.state().mode === 'play' && window.__game.state().qi >= 900); await L.ctx.close();
});
const B = await open({ online: true, ctx: A.ctx }); await B.load();
await check('friends: two players see each other move, by name', async () => {
  await B.p.locator('.name input').fill('سعد'); await B.start('كمّل'); await A.until(() => window.__game.state().friends.length === 1, null); await B.until(() => window.__game.state().friends.length === 1);
  const a = await A.st(); await A.debug('teleport', a.x + 12, a.z); await A.frames(4); const now = await A.st();
  await B.until(([x, z]) => { const f = window.__game.state().friends[0]; return f && Math.hypot(f.x - x, f.z - z) < 1.5; }, [now.x, now.z]);
  must((await B.st()).friends[0].name === 'Msm فهد', `name ${(await B.st()).friends[0].name}`);
});
await check('friends: they see the weapon in your hand and its own moves', async () => {
  await A.debug('give', 'sp_dawn'); await A.debug('hold', 'sp_dawn'); await B.until(() => window.__game.state().friends[0].kind === 'spear'); await A.debug('combo', 3); await A.press('KeyJ'); await B.frames(12);
  await A.debug('give', 'ga_sunfire'); await A.debug('hold', 'ga_sunfire'); await B.until(() => window.__game.state().friends[0].kind === 'gauntlets'); await A.press('KeyJ'); await B.frames(12); must(!B.errors.length, B.errors[0]);
});
await check('friends: the pause list walks you to a friend', async () => {
  await A.debug('teleport', 300, 120); await A.frames(6); const a = await A.st(); await B.until((x) => Math.abs(window.__game.state().friends[0].x - x) < 2, a.x);
  await B.press('Escape'); await B.p.getByRole('button', { name: 'روح له' }).click(); await B.until(() => window.__game.state().mode === 'play'); const b = await B.st(); must(Math.hypot(a.x - b.x, a.z - b.z) < 8, 'not beside the friend');
});
await check('friends: a boss beaten together falls for both', async () => {
  const s = await A.debug('lair', 'earth'); for (const g of [A, B]) { await g.debug('teleport', s.x + 10, s.z); await g.until(() => window.__game.state().boss?.engaged); await heal(g); }
  await A.debug('hurtBoss', 0.2); await B.until(() => { const b = window.__game.state().boss; return b && b.hp < b.maxHp * 0.85; }); await heal(B);
  await A.debug('hurtBoss', 1); await B.until(() => window.__game.state().bosses.includes('earth'));
});
await check('friends: leaving removes the player, and nothing logged an error', async () => {
  await B.p.goto('about:blank'); await B.p.close(); /* a page closed at once can lose the stand-in room's goodbye */ await A.until(() => window.__game.state().friends.length === 0); must(!A.errors.length && !B.errors.length, A.errors[0] || B.errors[0]);
});

}
if (part('loot')) {
// ---- weapons, chests, shop, gates, trials, death
const L = await arena();
await check('a chest gives coins once, and stays open after a reload', async () => {
  const c = await L.debug('chest', 1); await L.debug('teleport', c.x + 1.5, c.z); await L.debug('clearFoes'); await L.until(() => window.__game.state().focus === 'افتح الصندوق'); await L.press('e'); await L.until(() => window.__game.state().coins > 0);
  const { coins } = await L.st(); await L.press('Escape'); await L.reload(); await L.start('كمّل'); must((await L.st()).coins === coins, 'coins changed'); await L.frames(4); must((await L.st()).focus === null, 'the chest closed again');
});
await check('T changes weapon, and the found weapon kills', async () => {
  await L.debug('teleport', 791, -360); await L.debug('give', 'fa_moon'); while ((await L.st()).weapon !== 'fa_moon') await L.press('t'); const { qi } = await L.st();
  await L.debug('clearFoes'); await L.debug('foe', 'bandit', 9); await L.p.keyboard.down('j'); await L.until((q) => { window.__game.debug.setHp(1e9); return window.__game.state().qi > q; }, qi); await L.p.keyboard.up('j');
});
await check('the shop sells near the village only', async () => {
  await L.debug('coins', 500); const g0 = await L.debug('gateAt', 0); await L.debug('teleport', g0.x + 40, g0.z); await L.frames(3); await L.press('b'); await L.p.getByRole('button', { name: 'المتجر' }).click(); must(await L.p.locator('.item').count() === 0, 'sold far away'); await L.press('b');
  await L.debug('teleport', 618, -175); await L.frames(3); await L.press('b'); await L.p.getByRole('button', { name: 'المتجر' }).click(); const before = (await L.st()).own.length;
  await L.p.locator('.item', { hasText: 'رمح الراعي' }).getByRole('button').click(); must((await L.st()).own.length === before + 1, 'not bought'); await L.press('b');
});
await check('a gate: waves come, clearing it pays, the wall holds', async () => {
  const c = await L.debug('gateAt', 0); await L.debug('teleport', c.x + 2.5, c.z); await L.until(() => window.__game.state().focus?.startsWith('ادخل')); const { coins } = await L.st(); await L.press('e');
  await L.until(() => window.__game.state().gate >= 1); await L.debug('teleport', c.x + 60, c.z); await L.frames(3); const s = await L.st(); must(Math.hypot(s.x - c.x, s.z - c.z) < 28, 'walked out');
  await L.until(() => { window.__game.debug.setHp(1e9); window.__game.debug.slay(); return window.__game.state().gate === null; }); must((await L.st()).coins > coins + 60, 'no pay');
});
await check('death drops the found weapons; the bundle gives them back', async () => {
  const a = await L.st(); await L.debug('setHp', 0); await L.until(() => !window.__game.state().dead && window.__game.state().grave); const b = await L.st(); must(b.own.length === 0 && b.coins < a.coins && b.weapon === null, 'kept it');
  await L.debug('teleport', a.x + 1, a.z); await L.until(() => window.__game.state().focus === 'خذ أغراضك'); await L.press('e'); const e = await L.st(); must(e.own.length === a.own.length && !e.grave, 'not returned');
});
await check('a breakthrough brings a trial, and living through it is counted', async () => {
  const t = await arena(), far = await t.debug('gateAt', 0); await t.debug('teleport', far.x + 40, far.z); await t.debug('giveQi', 1000); await t.p.evaluate(() => window.__game.debug.trialsFrom(0)); await t.until(() => { const g = window.__game; g.debug.clearFoes(); g.debug.setHp(1e9); g.debug.calm(); return g.state().trial === 'lightning'; });
  const { talent } = await t.st(); await t.until(() => { const g = window.__game; g.debug.setHp(1e9); return g.state().trial === null; }); must((await t.st()).talent === talent + 1, 'no reward'); must(!t.errors.length, t.errors[0]); await t.ctx.close();
});
await check('keys can be changed', async () => {
  await L.press('Escape'); await L.p.locator('.keys button', { hasText: 'الشنطة' }).click(); await L.press('n'); await L.press('Escape'); await L.press('n'); await L.until(() => window.__game.state().mode === 'bag'); must(!L.errors.length, L.errors[0]); await L.press('Escape');
  await L.press('Escape'); await L.p.locator('.keys button', { hasText: 'حبة شفاء' }).click(); await L.press('y'); await L.press('Escape'); await L.frames(3); must((await L.p.locator('.pillslot kbd').first().textContent()) === 'Y', 'the slot still shows the old key');
});
}
if (part('fruit')) {
// ---- power fruits
await check('a fruit is chosen in the bag, and every fruit works at every stage', async () => {
  const t = await arena(); await t.debug('noTrials'); must((await t.st()).fruits.length === 0, 'too early'); await t.debug('giveQi', 1000); await t.until(() => window.__game.state().fruits.length === 3);
  await t.press('b'); await t.p.getByRole('button', { name: 'الفاكهة', exact: true }).last().click(); await t.p.getByRole('button', { name: 'كلها' }).first().click(); await t.p.getByRole('button', { name: 'أكيد؟' }).click(); must((await t.st()).fruit, 'not eaten'); await t.press('b');
  await t.debug('teleport', 700, -330);
  for (const qi of [0, 4000, 9000]) { if (qi) await t.debug('giveQi', qi); for (const id of ids) {
    await t.p.evaluate((id) => { const d = window.__game.debug; d.clearFoes(); d.setHp(1e9); d.foe('bandit', 4); d.foe('wolf', 6); d.fruit(id); }, id); await t.press('z'); must((await t.st()).fruitCool > 0, `${id} did nothing`); await t.frames(6);
  } }
  const s = await t.st(); must(Number.isFinite(s.x) && Number.isFinite(s.hp) && !t.errors.length, t.errors[0] || 'bad state'); await t.ctx.close();
});
}
await browser.close(); server.close();
if (temp) rmSync(temp, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failures.length} failed${failures.length ? `: ${failures.join(' | ')}` : ''}`);
process.exit(failures.length ? 1 : 0);
