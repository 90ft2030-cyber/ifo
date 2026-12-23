// Defects found by testing and fixed since; each check failed before its fix. Run: node tests/e2e/regress.mjs
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(join(dirname(process.execPath), '../lib/node_modules/'))('playwright');
const temp = mkdtempSync(join(tmpdir(), 'wod-regress-'));
await build({ root: ROOT, configFile: join(ROOT, 'vite.config.js'), logLevel: 'error', build: { outDir: temp, emptyOutDir: true } });
const html = readFileSync(join(temp, 'index.html'));
const server = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch();
let failed = 0;

async function check(name, save, fn) {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } });
  await ctx.addInitScript((save) => { localStorage.setItem('world-of-destruction:settings', '{"quality":"low","sound":false}'); if (save) localStorage.setItem('world-of-destruction:save', save); }, save);
  const p = await ctx.newPage();
  const g = {
    p, st: () => p.evaluate(() => window.__game.state()), debug: (f, ...a) => p.evaluate(([f, a]) => window.__game.debug[f](...a), [f, a]),
    until: (fn, timeout = 90_000) => p.waitForFunction(fn, null, { timeout, polling: 100 }), wait: (ms) => p.waitForTimeout(ms),
    press: async (k) => { await p.keyboard.press(k, { delay: 60 }); await p.waitForTimeout(300); },
    async start(label) { await p.getByRole('button', { name: label, exact: true }).click(); if (label === 'بداية جديدة') await p.locator('.act.kind').first().click(); await g.until(() => window.__game.state().mode === 'play'); },
  };
  try { await p.goto(`http://127.0.0.1:${server.address().port}/`); await g.until(() => window.__game?.ready); await fn(g); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
const must = (c, m) => { if (!c) throw new Error(m); };
const fresh = async (g) => { await g.start('بداية جديدة'); await g.debug('noTrials'); };

await check('rebinding jump to the up arrow keeps W walking', null, async (g) => {
  await fresh(g); await g.press('Escape'); await g.p.locator('.keys button', { hasText: 'قفز' }).click(); await g.press('ArrowUp'); await g.press('Escape');
  const a = await g.st(); await g.p.keyboard.down('KeyW'); await g.wait(1500); await g.p.keyboard.up('KeyW'); const b = await g.st();
  must(Math.hypot(a.x - b.x, a.z - b.z) > 1, 'W no longer moves');
});
await check('changing quality inside a gate does not lose the gate', null, async (g) => {
  await fresh(g); const at = await g.debug('gateAt', 0); await g.debug('teleport', at.x + 2, at.z); await g.wait(500); await g.press('KeyE');
  await g.until(() => window.__game.state().gate !== null); await g.press('Escape'); await g.p.getByRole('button', { name: 'عالية', exact: true }).click(); await g.press('Escape');
  must((await g.st()).gate !== null, 'gate closed by the quality switch');
});
await check('a fire field ends when its owner dies', null, async (g) => {
  await fresh(g); await g.debug('fruit', 'fire'); await g.press('KeyZ'); must((await g.st()).fields === 1, 'no field');
  await g.debug('setHp', 0); await g.wait(500); must((await g.st()).fields === 0, 'field still burning after death');
});
const old = { v: 1, qi: 3000, talent: 0, powers: ['time'], rings: {}, quest: 1, bosses: [], crystals: [], visited: ['village'], pos: null, hp: 1, mana: 1, ended: false, hints: 1, rev: 5, blank: false, name: '' };
await check('continuing a save from before the update offers the blood weapon choice', JSON.stringify(old), async (g) => {
  await g.start('كمّل'); await g.wait(1500); must(await g.p.getByText('سلاح الدم').first().isVisible().catch(() => false), 'nothing on screen offers it');
});
await check('the mirror trial is not passed by waiting it out', null, async (g) => {
  await fresh(g); await g.debug('trialsFrom', 2); await g.debug('giveQi', 60 * 13 * 13); await g.debug('teleport', 560, -200);
  await g.p.evaluate(() => setInterval(() => { const s = window.__game.state(); window.__game.debug.setHp(1e9); if (!s.trial) window.__game.debug.clearFoes(); }, 300));
  await g.until(() => window.__game.state().trial === 'mirror'); const before = (await g.st()).talent;
  await g.until(() => window.__game.state().trial === null, 200_000); must((await g.st()).talent === before, 'talent granted with the shadow never beaten');
});

await browser.close(); server.close(); rmSync(temp, { recursive: true, force: true });
console.log(`${failed} open`); process.exit(failed ? 1 : 0);
