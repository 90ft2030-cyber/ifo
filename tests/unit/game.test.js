import test from 'node:test';
import assert from 'node:assert/strict';
import { freshSave, loadSave, storeSave, clearSave } from '../../src/game/save.js';
import { Quests } from '../../src/game/quests.js';
import { Progression } from '../../src/game/progression.js';
import { Solids } from '../../src/game/solids.js';
import { QUESTS } from '../../src/data/lore.js';

const KEY = 'world-of-destruction:save';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const load = (o) => { store.set(KEY, typeof o === 'string' ? o : JSON.stringify(o)); return loadSave(); };
const bad = (o) => load({ ...freshSave(), qi: 100, ...o });

test('save: round trip and clear', () => {
  const s = { ...freshSave(), qi: 500, quest: 3, powers: ['time', 'earth'], pos: [1, 2] };
  assert.equal(storeSave(s), true);
  assert.deepEqual(loadSave(), s);
  clearSave(); assert.equal(loadSave(), null);
});

test('save: unreadable data means a new game', () => {
  for (const raw of ['garbage{', 'null', '[]', '7', '"x"', '{"v":2,"qi":1}', '{"v":1}', '{"v":1,"qi":"5"}']) assert.equal(load(raw), null, raw);
});

test('save: blocked storage (sandboxed frame) does not throw', () => {
  const real = globalThis.localStorage, deny = () => { throw new Error('SecurityError'); };
  globalThis.localStorage = { getItem: deny, setItem: deny, removeItem: deny };
  try { assert.equal(loadSave(), null); assert.equal(storeSave(freshSave()), false); clearSave(); } finally { globalThis.localStorage = real; }
});

test('BUG save: ring counts from storage are whole numbers 0..10 (else the game never boots)', () => {
  for (const time of [-1, 2.5, 1e9]) {
    const n = bad({ rings: { time } })?.rings.time ?? 0;
    assert.ok(Number.isInteger(n) && n >= 0 && n <= 10, `rings.time ${time} loaded as ${n}`);
  }
});

test('BUG save: talent, mana and pos from storage are sanitised (else NaN hp / position)', () => {
  assert.ok(Number.isFinite(bad({ talent: 'x' }).talent), 'talent');
  assert.ok(Number.isFinite(Number(bad({ mana: 'x' }).mana)), 'mana');
  const pos = bad({ pos: [] }).pos; assert.ok(pos === null || pos.length === 2, `pos ${JSON.stringify(pos)}`);
});

test('BUG save: unknown visited ids are dropped (else respawn throws forever)', () => {
  assert.ok(bad({ visited: ['zzz', 'village'] }).visited.every((v) => v === 'village' || v === 'sect'));
});

const game = (save) => {
  const g = { save, hud: { toast() {} }, audio: { play() {} }, persisted: 0, finales: 0, timers: [], persist() { this.persisted++; }, finale() { this.finales++; }, combat: { after: (t, fn) => g.timers.push(fn) } };
  g.quests = new Quests(g); return g;
};

test('quests: a boss killed early counts when its quest arrives, one step at a time', () => {
  const g = game({ ...freshSave(), stage: 3, quest: 1, bosses: ['earth'] });
  g.quests.update(9); g.quests.update(0.1); assert.equal(g.save.quest, 2);
  g.quests.update(0.1); assert.equal(g.save.quest, 2, 'waits for the banner');
  g.quests.update(2); g.quests.update(0.1); assert.equal(g.save.quest, 3);
  g.quests.update(9); g.quests.update(0.1); assert.equal(g.save.quest, 3, 'the sect talk does not complete by itself');
});

test('quests: completing the last quest queues one ending; nothing after the last quest', () => {
  const g = game({ ...freshSave(), quest: QUESTS.length - 1, bosses: ['gate', 'ruin'] });
  g.finale = () => { g.finales++; g.save.ended = true; };
  g.quests.update(9); g.quests.update(0.1); assert.equal(g.save.quest, QUESTS.length); assert.equal(g.finales, 0, 'the quest is told first');
  g.quests.update(9); g.quests.update(0.1); g.quests.update(0.1); g.quests.complete(); assert.equal(g.finales, 1);
  const late = game({ ...freshSave(), quest: QUESTS.length, bosses: ['gate', 'ruin'] }); late.quests.update(9); late.quests.update(0.1); assert.equal(late.finales, 1, 'ending still comes after a reload');
});

test('quests: a save that finished the story at the gate goes on to the new chapters', () => {
  const s = bad({ quest: 9, bosses: ['gate'], ended: true }); assert.equal(s.ended, false); assert.equal(s.fate, 0);
  const g = game(s); g.quests.update(9); g.quests.update(0.1); assert.equal(QUESTS[s.quest].id, 'q_doom'); assert.equal(g.finales, 0);
  s.fate = 2; g.quests.update(0.1); assert.equal(QUESTS[s.quest].id, 'q_ruin');
  assert.equal(bad({ bosses: ['ruin'], ended: true }).ended, true); for (const [v, want] of [[-3, 0], ['x', 0], [9, 2]]) assert.equal(bad({ fate: v }).fate, want);
  const busy = game({ ...freshSave(), quest: QUESTS.length, bosses: ['ruin'] }); busy.fate = { last: {} }; busy.quests.update(9); busy.quests.update(0.1); assert.equal(busy.finales, 0, 'the last blow comes first');
});

test('rings stop at 10 per power and only go to owned powers', () => {
  const g = { save: { ...freshSave(), powers: ['time', 'earth'] }, player: { pos: { x: 0, y: 0, z: 0 }, refresh() {} }, hud: { toast() {} }, audio: { play() {} }, fx: { ring() {} }, persist() {} };
  const p = new Progression(g);
  for (let i = 0; i < 60; i++) p.addRing({ rank: 'B' });
  assert.deepEqual(g.save.rings, { time: 10, earth: 10 });
});

test('powers unlock in canon order, once, and unknown ids are ignored', () => {
  const g = { save: freshSave() }, p = new Progression(g);
  p.unlock('void', true); p.unlock('earth', true); p.unlock('earth', true); p.unlock('nope', true);
  assert.deepEqual(g.save.powers, ['time', 'earth', 'void']);
});

test('solids: push out of a cylinder, stand on its top, pass above it', () => {
  const s = new Solids({ heightAt: () => 0, colliders: [{ x: 0, z: 0, r: 2, h: 3 }] });
  const p = { x: 0.5, y: 0, z: 0 }; assert.equal(s.resolve(p, 0.5), true); assert.ok(Math.hypot(p.x, p.z) >= 2.5 - 1e-9);
  const c = { x: 0, y: 0, z: 0 }; s.resolve(c, 0.5); assert.ok(Math.hypot(c.x, c.z) >= 2.5 - 1e-9, 'dead centre');
  assert.equal(s.floor(0, 3, 0), 3); assert.equal(s.floor(0, 0, 0), 0);
  assert.equal(s.resolve({ x: 0, y: 3, z: 0 }, 0.5), false);
});
