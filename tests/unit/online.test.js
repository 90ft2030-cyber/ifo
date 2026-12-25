import test from 'node:test';
import assert from 'node:assert/strict';
import { Cloud } from '../../src/game/cloud.js';
import { cleanName, freshSave } from '../../src/game/save.js';
import { readPeer } from '../../src/game/net.js';

const tick = () => new Promise((ok) => setTimeout(ok, 5));
/** An account document shared by several "devices". */
function account(doc = null, { deny = false } = {}) {
  const a = { doc, writes: 0, subs: [] }, snap = () => ({ exists: !!a.doc, data: () => a.doc, metadata: { fromCache: false, hasPendingWrites: false } });
  a.put = (d) => { a.doc = structuredClone(d); a.writes++; for (const f of a.subs) f(snap()); };
  const ref = { get: async () => snap(), set: async (d) => { if (deny) throw { code: 'invalid_argument' }; a.put(d); }, onSnapshot: (f) => { a.subs.push(f); setTimeout(() => f(snap())); } };
  a.claude = { use: async (n) => (n === 'user' ? { id: async () => 'u1' } : n === 'db' ? { doc: (p) => { assert.equal(p, 'data/users/u1/save'); return ref; } } : null) };
  return a;
}
const device = async (a, onFound = () => {}) => { const c = new Cloud({ onFound }); await c.start(a.claude); await tick(); return c; };
const at = (rev, qi = 0) => ({ ...freshSave(), rev, qi });

test('cloud: no Claude, or no account, falls back to this device', async () => {
  const c = new Cloud({}); await c.start(undefined); assert.equal(c.state, 'local');
  const d = new Cloud({}); await d.start({ use: async () => null }); assert.equal(d.state, 'local');
});

test('cloud: hands over the stored save, writes only on change and not too often', async () => {
  const a = account({ v: 1, sid: 'x', t0: 1, save: at(7, 500) }); let found; const c = await device(a, (s) => { found = s; });
  assert.equal(found.rev, 7); assert.equal(found.qi, 500); assert.equal(a.writes, 0);
  c.claim(); c.save(at(8, 600), true); await tick(); assert.equal(a.doc.save.qi, 600);
  c.save(at(8, 600), true); await tick(); assert.equal(a.writes, 1);
  c.save(at(9, 700)); await tick(); assert.equal(a.writes, 2); c.save(at(10, 800)); await tick(); assert.equal(a.writes, 2, 'too soon');
});

test('cloud: nothing is written before the account answered, nor while a choice is open', async () => {
  const a = account(); const c = new Cloud({ onFound: () => c.hold(true) }); c.save(at(1), true); await c.start(a.claude); await tick();
  assert.equal(a.writes, 0); c.hold(false); await tick(); assert.equal(a.writes, 1);
});

test('cloud: the device that started last keeps the save, the other stops', async () => {
  const a = account(), one = await device(a), two = await device(a);
  one.t0 = 100; one.save(at(1, 1), true); await tick(); two.t0 = 200; two.save(at(2, 2), true); await tick();
  assert.equal(one.state, 'elsewhere'); assert.equal(two.state, 'on');
  one.save(at(50, 50), true); await tick(); assert.equal(a.doc.save.qi, 2);
});

test('cloud: a viewer who may not write falls back quietly', async () => {
  const c = await device(account(null, { deny: true })); c.save(at(1), true); await tick(); assert.equal(c.state, 'local');
});

test('friends: hostile or broken state never gets through', () => {
  for (const d of [null, {}, { p: 'x' }, { p: [0, 0] }, { p: [0, NaN, 0] }, { p: [1e9, 0, 0] }, { p: [0, 1e9, 0] }, { p: null }]) assert.equal(readPeer(d), null);
  const d = readPeer({ p: [1, 2, 3], n: { a: 1 }, y: 'x', s: 1e99, f: -4, st: 9999, h: 40, a: [NaN, 77], c: 'zz', b: [99, -5, 'k'], r: [1e9, 'x'] });
  assert.equal(d.name, 'محارب'); assert.equal(d.speed, 60); assert.equal(d.stage, 18); assert.equal(d.hp, 1); assert.equal(d.combo, 4); assert.equal(d.kind, 'sword'); assert.equal(d.dealt, 0); assert.equal(d.rings[0], 4); assert.ok(d.boss && d.power);
});

test('friends: the weapon in their hand arrives, and a page from before it still works', () => {
  const at = (a) => readPeer({ p: [0, 0, 0], a }); assert.equal(at([3, 1]).kind, 'sword'); assert.equal(at([3, 1]).rarity, 5); assert.equal(at([3, 3, 1, 2]).kind, 'spear'); assert.equal(at([3, 3, 1, 2]).rarity, 2);
  for (const bad of [[1, 1, -4, -4], [1, 1, 1e9, 1e9], [1, 1, 'x', null], [1, 1, {}, []]]) { const d = at(bad); assert.ok(d.kind && d.rarity >= 0 && d.rarity <= 5); }
});

test('friends: names are one short clean line', () => {
  assert.equal(cleanName('  فهد\u202e\n القوي\u200b '), 'فهد القوي'); assert.equal(cleanName('x'.repeat(99)).length, 16); assert.equal(cleanName(5), '');
});
