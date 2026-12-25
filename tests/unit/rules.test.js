import { KINDS } from '../../src/data/items.js';
import { MOVES, LIGHT, HEAVY, STAMINA, ROLL, DIFFICULTY } from '../../src/game/moves.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../src/game/rules.js';
import { STAGES, RING_STAGE, FLIGHT_STAGE, RANK_LETTERS, BOSSES } from '../../src/data/lore.js';

const COMBO = LIGHT.map((m) => m.mul);
const hitsToKill = (hp, dmg, roll = 1) => { let n = 0; while (hp > 0) { hp -= Math.max(1, Math.round(COMBO[n % COMBO.length] * dmg * roll)); n++; } return n; };

test('stageForQi: exact thresholds and one short of them', () => {
  assert.equal(R.stageForQi(0), 0);
  for (const s of STAGES.slice(1)) {
    assert.equal(R.stageForQi(s.need), s.index, `at ${s.need}`);
    assert.equal(R.stageForQi(s.need - 1), s.index - 1, `below ${s.need}`);
    assert.ok(s.need > STAGES[s.index - 1].need);
  }
});

test('qi beyond the maximum, negative and non-numbers', () => {
  assert.equal(R.stageForQi(1e300), R.MAX_STAGE);
  assert.equal(R.stageForQi(Infinity), R.MAX_STAGE);
  assert.equal(R.xpProgress(1e300), 1);
  assert.equal(R.stageForQi(-50), 0);
  assert.equal(R.xpProgress(-50), 0);
  assert.equal(R.stageForQi(NaN), 0);
  assert.equal(R.xpProgress(0), 0);
  assert.equal(R.xpProgress(STAGES[1].need / 2), 0.5);
  assert.ok(R.stageSpan(R.MAX_STAGE) > 0, 'meditating at the last stage still has a span');
});

test('player and enemy stats rise strictly with the stage', () => {
  for (let s = 1; s <= R.MAX_STAGE; s++) {
    const a = R.playerStats({ stage: s - 1 }), b = R.playerStats({ stage: s });
    for (const k of ['maxHp', 'maxMana', 'damage']) assert.ok(b[k] > a[k], `player ${k} at ${s}`);
    for (const boss of [false, true]) for (const k of ['hp', 'damage', 'qi']) assert.ok(R.enemyStats(s, boss)[k] >= R.enemyStats(s - 1, boss)[k], `${boss ? 'boss' : 'foe'} ${k} at ${s}`);
  }
});

test('talent and rings add strength, talent is clamped, ring totals accept every shape', () => {
  const base = R.playerStats({ stage: 5 });
  assert.ok(R.playerStats({ stage: 5, talent: 3 }).damage > base.damage);
  assert.ok(R.playerStats({ stage: 5, rings: { time: 10 } }).damage > base.damage);
  assert.deepEqual(R.playerStats({ stage: 5, talent: 1e9 }), R.playerStats({ stage: 5, talent: R.MAX_TALENT }));
  assert.deepEqual(R.playerStats({ stage: 5, talent: -9 }), base);
  assert.deepEqual(R.playerStats({ stage: -3 }), R.playerStats({ stage: 0 }));
  assert.deepEqual(R.playerStats({ stage: 999 }), R.playerStats({ stage: R.MAX_STAGE }));
  assert.deepEqual([R.ringTotal(null), R.ringTotal(4), R.ringTotal([1, 2]), R.ringTotal({ time: 2, earth: 3 })], [0, 4, 2, 5]);
});

test('balance: an equal-stage enemy dies in 7-10 cuts (all damage rolls)', () => {
  for (let s = 0; s <= R.MAX_STAGE; s++) for (const roll of [0.93, 1, 1.07]) {
    const n = hitsToKill(R.enemyStats(s).hp, R.playerStats({ stage: s }).damage, roll);
    assert.ok(n >= 7 && n <= 10, `stage ${s} roll ${roll}: ${n} hits`);
  }
});

test('balance: an equal-stage enemy kills the player in about 7 hits', () => {
  for (let s = 0; s <= R.MAX_STAGE; s++) {
    const n = Math.ceil(R.playerStats({ stage: s }).maxHp / R.enemyStats(s).damage);
    assert.ok(n >= 6 && n <= 8, `stage ${s}: ${n}`);
  }
});

test('balance: first two bosses last 45-90 s at their stage (sword only, 70% uptime)', () => {
  // later bosses assume powers and rings, which this model does not cover
  for (const id of ['earth', 'storm']) {
    const s = BOSSES[id].stage, dps = R.playerStats({ stage: s }).damage * 3.29 / 1.2 * 1.072;
    const secs = R.enemyStats(s, true).hp / dps / 0.7;
    assert.ok(secs >= 45 && secs <= 90, `${id}: ${secs.toFixed(0)} s`);
  }
});

test('ring drops: never before RING_STAGE, strict chance edge', () => {
  assert.equal(R.rollRing(RING_STAGE - 1, () => 0), null);
  assert.equal(R.rollRing(0, () => 0), null);
  assert.deepEqual(R.rollRing(RING_STAGE, () => 0), { rank: R.rankLetter(RING_STAGE) });
  assert.ok(R.rollRing(RING_STAGE, () => R.RING_CHANCE - 1e-9));
  assert.equal(R.rollRing(RING_STAGE, () => R.RING_CHANCE), null);
  assert.ok(FLIGHT_STAGE < STAGES.length);
});

test('rank letters: every stage has one, out of range is clamped', () => {
  assert.equal(R.rankLetter(0), 'G');
  assert.equal(R.rankLetter(-5), 'G');
  assert.equal(R.rankLetter(2.9), RANK_LETTERS[2]);
  assert.equal(R.rankLetter(1e9), RANK_LETTERS.at(-1));
  assert.ok(RANK_LETTERS.length >= STAGES.length);
  assert.equal(new Set(RANK_LETTERS).size, RANK_LETTERS.length);
});

test('moves: every weapon kind has its own full set, close to the sword in strength', () => {
  assert.deepEqual(Object.keys(MOVES).sort(), Object.keys(KINDS).sort());
  const worth = (m) => m.mul * m.hits.length + (m.art ? m.mul * m.art.mul * { wave: 1, fissure: 1, rain: 4, tornado: 3 }[m.art.id] : 0), sum = (l, f) => l.reduce((n, m) => n + f(m), 0), names = new Set();
  for (const [kind, set] of Object.entries(MOVES)) {
    assert.equal(set.light.length, LIGHT.length); assert.equal(set.heavy.length, HEAVY.length);
    for (const m of [...set.light, ...set.heavy, set.dash]) { assert.ok(m.hits.length && m.hits.every((h, i) => h > (m.hits[i - 1] ?? 0) && h < 1), `${kind} ${m.id || 'light'}`); assert.ok(m.mul > 0 && m.dur > 0 && m.half > 0 || m.blast, kind); }
    for (const [i, m] of set.heavy.entries()) { assert.equal(m.id, HEAVY[i].id); assert.equal(m.cost, HEAVY[i].cost); assert.ok(!names.has(m.name), m.name); names.add(m.name); const k = worth(m) / worth(HEAVY[i]); assert.ok(k > 0.7 && k < 1.35, `${kind} ${m.id}: ${k}`); }
    const pace = sum(set.light, worth) / sum(set.light, (m) => m.dur) / (sum(LIGHT, worth) / sum(LIGHT, (m) => m.dur)); assert.ok(pace > 0.85 && pace < 1.2, `${kind} light: ${pace}`);
  }
});

test('moves: hits land inside the swing, costs fit the stamina bar', () => {
  for (const m of [...LIGHT, ...HEAVY]) assert.ok(m.hits.length && m.hits.every((h, i) => h > (m.hits[i - 1] ?? 0) && h < 1), m.id || 'light');
  for (const m of HEAVY) assert.ok(m.cost < STAMINA.max / 2, m.id);
  assert.ok(ROLL.perfect < ROLL.safe && ROLL.safe < ROLL.time && STAMINA.dodge * 4 < STAMINA.max);
  assert.ok(DIFFICULTY.easy.dmg < DIFFICULTY.normal.dmg && DIFFICULTY.normal.dmg < DIFFICULTY.hard.dmg);
});
