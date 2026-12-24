import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../src/data/lore.js';

const marks = new Map(L.LANDMARKS.map((l) => [l.id, l]));
const lands = new Set(L.CONTINENTS.map((c) => c.id));
const MODELS = ['humanoid', 'beast', 'demon', 'celestial', 'fox', 'dragon', 'golem', 'reaper', 'ruin'];

test('ids are unique', () => {
  for (const list of [L.LANDMARKS, L.CONTINENTS, L.QUESTS]) assert.equal(new Set(list.map((o) => o.id)).size, list.length);
});

test('quest targets refer to real landmarks, stages and bosses', () => {
  for (const q of L.QUESTS) {
    if (q.type === 'talk') { assert.ok(marks.has(q.target), q.id); assert.ok(L.DIALOGUE[q.target]?.lines.length, q.id); }
    else if (q.type === 'stage') assert.ok(L.STAGES[q.target], q.id);
    else if (q.type === 'fate') assert.equal(q.target, 2, q.id);
    else { assert.equal(q.type, 'boss', q.id); assert.ok(L.BOSSES[q.target], q.id); }
    assert.ok(q.title && q.text, q.id);
  }
  assert.equal(L.QUESTS.at(-1).id, 'q_ruin');
  assert.deepEqual(L.QUESTS.filter((q) => q.type === 'boss').map((q) => q.target).sort(), Object.keys(L.BOSSES).sort(), 'each boss has exactly one quest');
});

test('bosses refer to real landmarks, models, stages, powers and defeat lines', () => {
  for (const [id, b] of Object.entries(L.BOSSES)) {
    assert.ok(marks.has(b.landmark), id); assert.ok(MODELS.includes(b.model), id); assert.ok(L.STAGES[b.stage], id); assert.ok(L.DEFEAT_LINES[id], id);
    if (id !== 'gate' && id !== 'ruin') { assert.ok(L.POWERS[id], id); assert.equal(marks.get(b.landmark).power, id); }
  }
});

test('landmarks and powers refer to each other', () => {
  for (const l of L.LANDMARKS) if (l.power) assert.ok(L.POWERS[l.power] && L.BOSSES[l.power], l.id);
  assert.deepEqual([...L.POWER_ORDER].sort(), Object.keys(L.POWERS).sort());
  for (const id of Object.keys(L.DIALOGUE)) assert.ok(marks.has(id), id);
});

test('enemies refer to real continents and models; every continent has one', () => {
  for (const [id, e] of Object.entries(L.ENEMIES)) {
    assert.ok(MODELS.includes(e.model), id); assert.ok(L.STAGES[e.stage], id);
    assert.ok(e.biomes.length && e.biomes.every((b) => lands.has(b)), id);
  }
  for (const c of lands) assert.ok(Object.values(L.ENEMIES).some((e) => e.biomes.includes(c)), c);
});
