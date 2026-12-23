// Pure balance rules. No DOM, no three.js: runs in Node.
import { STAGES, RING_STAGE, RANK_LETTERS, TALENTS } from '../data/lore.js';

export const MAX_STAGE = STAGES.length - 1;
export const MAX_RINGS = 10;
export const MAX_TALENT = TALENTS.length * 3 - 1; // talent = sub-level 0..59, three per rank
export const RING_CHANCE = 0.14;
export const RING_BONUS = 0.12;                   // extra damage per ring on its power

const clampStage = (s) => Math.max(0, Math.min(MAX_STAGE, Math.floor(Number(s) || 0)));

export function stageForQi(qi) {
  let s = 0;
  while (s < MAX_STAGE && qi >= STAGES[s + 1].need) s++;
  return s;
}

/** Progress inside the current stage, 0..1 (1 at the last stage). */
export function xpProgress(qi) {
  const s = stageForQi(qi);
  if (s >= MAX_STAGE) return 1;
  const a = STAGES[s].need;
  return Math.max(0, Math.min(1, (qi - a) / (STAGES[s + 1].need - a)));
}

/** Qi between a stage and the next one. */
export function stageSpan(stage) {
  const s = Math.min(clampStage(stage), MAX_STAGE - 1);
  return STAGES[s + 1].need - STAGES[s].need;
}

/** rings: a total, an array, or {powerId: count}. */
export function ringTotal(rings) {
  if (!rings) return 0;
  if (typeof rings === 'number') return rings;
  if (Array.isArray(rings)) return rings.length;
  return Object.values(rings).reduce((a, v) => a + (Array.isArray(v) ? v.length : Number(v) || 0), 0);
}

export function playerStats({ stage = 0, talent = 0, rings = 0 } = {}) {
  const p = STAGES[clampStage(stage)].power;
  const gift = 1 + 0.01 * Math.max(0, Math.min(MAX_TALENT, talent));
  const n = ringTotal(rings);
  return {
    maxHp: Math.round(100 * p * gift),
    maxMana: Math.round(100 * p * gift * (1 + 0.01 * n)),
    damage: Math.round(20 * p * gift * (1 + 0.003 * n) * 10) / 10,
  };
}

/** Bosses past stage 5 carry extra health: by then the player also has several powers. */
export function enemyStats(stage, isBoss = false) {
  const s = clampStage(stage);
  const p = STAGES[s].power;
  return isBoss
    ? { hp: Math.round(2400 * p * (1 + 0.13 * Math.max(0, s - 5))), damage: Math.round(18 * p * 10) / 10, qi: 60 * (2 * s + 1) }
    : { hp: Math.round(150 * p), damage: Math.round(15 * p * 10) / 10, qi: Math.round(12 * (2 * s + 1)) };
}

export const talentRank = (talent) => ({ rank: Math.floor(talent / 3) + 1, sub: (talent % 3) + 1, name: TALENTS[Math.floor(talent / 3)] });
export const talentQi = (talent) => 1 + 0.02 * talent;

export const rankLetter = (stage) => RANK_LETTERS[Math.max(0, Math.min(RANK_LETTERS.length - 1, Math.floor(stage)))];

/** A ring drop ({rank}) or null. Never before RING_STAGE. */
export function rollRing(stage, rand = Math.random) {
  if (stage < RING_STAGE) return null;
  return rand() < RING_CHANCE ? { rank: rankLetter(stage) } : null;
}
