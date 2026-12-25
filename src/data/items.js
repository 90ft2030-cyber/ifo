// Weapon kinds, rarities and prices. Pure data: no three.js, no DOM. The found weapons themselves live in content.js.
export const RARITY = [
  { name: 'أبيض', color: '#e9e4da', mul: 1.0, price: 90 }, { name: 'أخضر', color: '#6fd66b', mul: 1.08, price: 220 }, { name: 'أزرق', color: '#58a6ff', mul: 1.18, price: 520 },
  { name: 'بنفسجي', color: '#b678ff', mul: 1.3, price: 0 }, { name: 'ذهبي', color: '#ffc83d', mul: 1.45, price: 0 }, // price 0: never sold, only won
];
// Factors on every sword move: how long it takes, how hard it hits, how far and how wide it reaches.
export const KINDS = {
  sword:     { name: 'سيف',   dur: 1,    mul: 1,    reach: 1,    half: 1,    poise: 1,    line: 'متوازن، يصلح لكل قتال' },
  spear:     { name: 'رمح',   dur: 1.08, mul: 0.98, reach: 1.5,  half: 0.5,  poise: 1.1,  line: 'طعنات توصل بعيد، ومطر رماح من فوق' },
  sabre:     { name: 'بتّار', dur: 1.28, mul: 1.36, reach: 1.12, half: 1.15, poise: 1.7, line: 'ثقيل، يكسر التوازن ويشق الأرض' },
  gauntlets: { name: 'قفازات', dur: 0.74, mul: 0.72, reach: 0.82, half: 1.1,  poise: 1.05, line: 'لكمات سريعة من قريب، ومية قبضة' },
  fan:       { name: 'مروحة', dur: 1.02, mul: 0.84, reach: 0.95, half: 1.1,  poise: 0.7,  line: 'ريح تجرح من بعيد، وزوبعة تسحبهم', shot: 15 },
};
export const PERKS = {
  bleed: 'ينزّف', burn: 'يحرق', chill: 'يجمّد أحيانًا', lifesteal: 'يرجّع لك دم', qi: 'يرجّع مانا', stamina: 'يرجّع تحمّل', crit: 'ضربات حرجة أكثر', guardbreak: 'يكسر التوازن أسرع', none: 'بدون خاصية',
};
export const SLOTS = 3, ELIXIRS_PER_STAGE = 2;
export const pillPrice = (stage) => 30 + stage * 8;
export const elixirPrice = (stage) => 120 + stage * 90;
export const coinsFor = (stage, elite, boss) => (boss ? 150 + stage * 70 : (4 + stage * 3) * (elite ? 3 : 1));

export const freshGear = () => ({ kind: null, coins: 0, own: [], slots: [], cur: 0, chests: [], side: {}, done: [], gates: [], letters: [], trials: null, grave: null, elixirs: [0, 0], fruits: [], fruit: null, eyes: 0 });
/** Rebuild a stored gear record field by field; anything unknown is dropped. */
export function cleanGear(g, { weapons, sideQuests, gates, letters, fruits = [] }) {
  const o = freshGear(); if (!g || typeof g !== 'object') return o;
  const int = (v, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0), pick = (v, list) => (Array.isArray(v) ? [...new Set(v.filter((id) => typeof id === 'string' && list.some((x) => x.id === id)))] : []);
  o.kind = Object.hasOwn(KINDS, String(g.kind)) ? g.kind : null; o.coins = int(g.coins, 1e9); o.own = pick(g.own, weapons);
  o.slots = pick(g.slots, weapons).filter((id) => o.own.includes(id)).slice(0, SLOTS); o.cur = int(g.cur, o.slots.length);
  o.chests = Array.isArray(g.chests) ? [...new Set(g.chests.filter((n) => Number.isInteger(n) && n >= 0 && n < 99))] : [];
  for (const q of sideQuests) { const n = int(g.side?.[q.id], 9999); if (n) o.side[q.id] = n; }
  o.done = pick(g.done, sideQuests); o.gates = pick(g.gates, gates); o.letters = pick(g.letters, letters);
  o.trials = Number.isFinite(g.trials) ? int(g.trials, 99) : null; o.elixirs = Array.isArray(g.elixirs) ? [int(g.elixirs[0], 99), int(g.elixirs[1], 99)] : [0, 0];
  o.fruit = fruits.some((x) => x.id === g.fruit) ? g.fruit : null; o.fruits = o.fruit ? [] : pick(g.fruits, fruits);
  o.eyes = int(g.eyes, 4);
  const v = g.grave; if (v && Number.isFinite(v.x) && Number.isFinite(v.z) && Math.hypot(v.x, v.z) <= 1000) o.grave = { x: v.x, z: v.z, coins: int(v.coins, 1e9), own: pick(v.own, weapons).filter((id) => !o.own.includes(id)) };
  return o;
}
