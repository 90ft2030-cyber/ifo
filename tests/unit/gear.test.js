import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, RARITY, PERKS, cleanGear, freshGear, coinsFor } from '../../src/data/items.js';
import { WEAPONS, GATES, SIDE_QUESTS, LETTERS, TRIALS, TIPS } from '../../src/data/content.js';
import { ENEMIES, BOSSES, LANDMARKS, CONTINENTS } from '../../src/data/lore.js';

import { FRUITS, GROWTH, ripeness } from '../../src/data/fruits.js';
const LISTS = { weapons: WEAPONS, sideQuests: SIDE_QUESTS, gates: GATES, letters: LETTERS, fruits: FRUITS };

test('content: ids are unique and every reference exists', () => {
  for (const l of [WEAPONS, GATES, SIDE_QUESTS, LETTERS, TRIALS]) assert.equal(new Set(l.map((x) => x.id)).size, l.length);
  for (const w of WEAPONS) assert.ok(KINDS[w.kind] && RARITY[w.rarity] && PERKS[w.perk], w.id);
  for (const g of GATES) { assert.ok(CONTINENTS.some((c) => c.id === g.biome), g.id); assert.ok(g.waves > 0 && g.timeLimit >= 60); for (const e of g.enemies) assert.ok(ENEMIES[e], e); }
  for (const l of LETTERS) assert.ok(BOSSES[l.before], l.id);
  for (const q of SIDE_QUESTS) {
    assert.ok(q.count > 0 && q.reward.coins > 0, q.id);
    if (q.type === 'kill') assert.ok(ENEMIES[q.target], q.id); else if (q.type === 'gate') assert.ok(GATES.some((g) => g.id === q.target), q.id);
    else if (q.type === 'visit') assert.ok(LANDMARKS.some((l) => l.id === q.target), q.id); else if (q.type === 'weapon') assert.ok(RARITY[q.target], q.id); else assert.equal(q.type, 'chest', q.id);
  }
  assert.ok(TIPS.length > 5); assert.ok(coinsFor(5, true, false) > coinsFor(5, false, false));
});

test('no kind of weapon is far stronger than the sword over time', () => {
  for (const [id, k] of Object.entries(KINDS)) { const dps = k.mul / k.dur; assert.ok(dps > 0.7 && dps < 1.12, `${id}: ${dps}`); }
});

test('gear: a damaged record becomes a playable one', () => {
  assert.deepEqual(cleanGear(null, LISTS), freshGear());
  const g = cleanGear({ kind: '__proto__', coins: -5, own: ['fa_moon', 'nope', 'fa_moon', 3], slots: ['sw_frost', 'fa_moon'], cur: 9, chests: [1, 1, 'x', -2], side: { sd_road: 1e9, zz: 1 }, done: 'x', trials: 'a', grave: { x: 5, z: NaN }, elixirs: [2] }, LISTS);
  assert.deepEqual([g.kind, g.coins, g.own, g.slots, g.cur, g.chests, g.done, g.trials, g.grave, g.elixirs], [null, 0, ['fa_moon'], ['fa_moon'], 1, [1], [], null, null, [2, 0]]);
  assert.equal(g.side.zz, undefined); assert.ok(g.side.sd_road <= 9999);
});

test('gear: a bundle on the ground never doubles a weapon you still own', () => {
  const g = cleanGear({ ...freshGear(), own: ['fa_moon'], grave: { x: 1, z: 2, coins: 10, own: ['fa_moon', 'sw_frost'] } }, LISTS);
  assert.deepEqual(g.grave, { x: 1, z: 2, coins: 10, own: ['sw_frost'] });
});

test('fruits: twenty, each kind grows, and a save keeps only real ones', () => {
  assert.equal(new Set(FRUITS.map((f) => f.id)).size, 20); for (const f of FRUITS) assert.equal(GROWTH[f.kind]?.length, 2, f.id);
  assert.deepEqual([0, 4, 9, 14, 18].map(ripeness), [0, 1, 2, 3, 3]);
  const a = cleanGear({ ...freshGear(), fruits: ['fire', 'zz', 'fire'] }, LISTS); assert.deepEqual([a.fruit, a.fruits], [null, ['fire']]);
  const b = cleanGear({ ...freshGear(), fruit: 'ice', fruits: ['fire'] }, LISTS); assert.deepEqual([b.fruit, b.fruits], ['ice', []]);
});
