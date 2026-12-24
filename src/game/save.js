// localStorage wrapper. Sandboxed iframes throw on access, so everything is guarded.
import { POWER_ORDER, BOSSES, QUESTS, DIALOGUE, PLANET } from '../data/lore.js';
import { MAX_RINGS, MAX_TALENT } from './rules.js';
import { freshGear, cleanGear } from '../data/items.js';
import { WEAPONS, SIDE_QUESTS, GATES, LETTERS } from '../data/content.js';

import { FRUITS } from '../data/fruits.js';

const KEY = 'world-of-destruction:save', SET = 'world-of-destruction:settings';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

/** A display name: one short line, no control or invisible characters. */
export const cleanName = (s) => (typeof s === 'string' ? s.normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim().slice(0, 16).trim() : '');

export const freshSave = () => ({
  v: 1, qi: 0, talent: 0, powers: ['time'], rings: {}, quest: 0, bosses: [], crystals: [], visited: [],
  pos: null, hp: 1, mana: 1, ended: false, fate: 0, hints: 0, gear: freshGear(),
  rev: 0, blank: false, name: '', // rev counts saves, so the further of two copies wins; blank marks a wiped save
});

export const loadSave = () => cleanSave(read(KEY));
/** A safe copy of a stored save, or null when it is not one. */
export function cleanSave(s) {
  if (!s || typeof s !== 'object' || s.v !== 1 || !Number.isFinite(s.qi)) return null;
  // Rebuild field by field: a damaged save must never keep the game from starting.
  const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d), int = (v, lo, hi) => Math.floor(num(v, lo, hi, lo));
  const list = (v, ok) => (Array.isArray(v) ? [...new Set(v.filter(ok))] : []);
  const powers = POWER_ORDER.filter((id) => id === 'time' || list(s.powers, () => true).includes(id));
  const rings = {}; for (const id of powers) { const n = int(s.rings?.[id], 0, MAX_RINGS); if (n) rings[id] = n; }
  const pos = Array.isArray(s.pos) && s.pos.length === 2 && s.pos.every(Number.isFinite) && Math.hypot(...s.pos) <= PLANET.radius ? [...s.pos] : null;
  return {
    v: 1, qi: num(s.qi, 0, 1e9, 0), talent: int(s.talent, 0, MAX_TALENT), powers, rings, quest: int(s.quest, 0, QUESTS.length), pos,
    bosses: list(s.bosses, (id) => Object.hasOwn(BOSSES, id)), visited: list(s.visited, (id) => Object.hasOwn(DIALOGUE, id)), crystals: list(s.crystals, Number.isInteger),
    hp: num(s.hp, 0.05, 1, 1), mana: num(s.mana, 0, 1, 1), ended: s.ended === true && list(s.bosses, () => true).includes('ruin'), fate: int(s.fate, 0, 2), /* before the finale existed, `ended` meant the gate */ hints: num(s.hints, 0, 1e6, 0), rev: int(s.rev, 0, 1e12), blank: s.blank === true, name: cleanName(s.name),
    gear: cleanGear(s.gear, { weapons: WEAPONS, sideQuests: SIDE_QUESTS, gates: GATES, letters: LETTERS, fruits: FRUITS }),
  };
}
export const storeSave = (s) => write(KEY, s);
export function clearSave() { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } }

export const loadSettings = (defaults) => ({ ...defaults, ...(read(SET) || {}) });
export const storeSettings = (s) => write(SET, s);
