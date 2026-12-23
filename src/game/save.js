// localStorage wrapper. Sandboxed iframes throw on access, so everything is guarded.
const KEY = 'world-of-destruction:save', SET = 'world-of-destruction:settings';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export const freshSave = () => ({
  v: 1, qi: 0, talent: 0, powers: ['time'], rings: {}, quest: 0, bosses: [], crystals: [], visited: [],
  pos: null, hp: 1, mana: 1, ended: false, hints: 0,
});

export function loadSave() {
  const s = read(KEY);
  if (!s || typeof s !== 'object' || s.v !== 1 || !Number.isFinite(s.qi)) return null;
  const out = { ...freshSave(), ...s };
  for (const k of ['powers', 'bosses', 'crystals', 'visited']) if (!Array.isArray(out[k])) out[k] = freshSave()[k];
  if (!out.rings || typeof out.rings !== 'object') out.rings = {};
  if (!Array.isArray(out.pos) || !out.pos.every(Number.isFinite)) out.pos = null;
  return out;
}
export const storeSave = (s) => write(KEY, s);
export function clearSave() { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } }

export const loadSettings = (defaults) => ({ ...defaults, ...(read(SET) || {}) });
export const storeSettings = (s) => write(SET, s);
