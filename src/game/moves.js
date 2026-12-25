// Combat numbers: difficulty, stamina, sword moves, enemy posture. No DOM, no three.js: runs in Node.

// tokens = how many enemies may attack at once; react = how readily they dodge and guard.
export const DIFFICULTY = {
  easy: { hp: 0.75, dmg: 0.6, wind: 1.2, tokens: 1, react: 0.5 },
  normal: { hp: 1, dmg: 1, wind: 1, tokens: 2, react: 1 },
  hard: { hp: 1.3, dmg: 1.45, wind: 0.86, tokens: 3, react: 1.6 },
};
export const difficulty = (g) => DIFFICULTY[g.settings.diff] || DIFFICULTY.normal;

export const STAMINA = { max: 100, regen: 36, delay: 0.55, dodge: 22, block: 16 };
export const ROLL = { time: 0.46, safe: 0.34, perfect: 0.2, speed: 15.5 };
export const PARRY = 0.2;
export const PILLS = { max: 3, heal: 0.45, time: 0.7, kills: 5 };
export const POISE = { humanoid: 30, beast: 24, demon: 44, celestial: 46, fox: 36, dragon: 100, golem: 90, reaper: 90 };
export const BOSS_POISE = 330;

export const ELITES = [
  { id: 'swift', name: 'خاطف', color: '#7fe3ff', hp: 1.7, dmg: 1, speed: 1.35, wind: 0.8, poise: 1.3 },
  { id: 'armored', name: 'مدرّع', color: '#d8d0b8', hp: 2.4, dmg: 1.1, speed: 0.9, wind: 1, poise: 2.6 },
  { id: 'fierce', name: 'شرس', color: '#ff5a45', hp: 1.9, dmg: 1.35, speed: 1.12, wind: 0.95, poise: 1.5 },
  { id: 'burning', name: 'ملتهب', color: '#ff9b30', hp: 1.8, dmg: 1.15, speed: 1.05, wind: 1, poise: 1.4 },
];

// pose = animation slot (0, 1 cuts, 2 finisher); hits = moments of the swing, 0..1, that land.
export const LIGHT = [
  { dur: 0.34, hits: [0.36], mul: 0.8, reach: 2.7, half: 1.35, pose: 0, poise: 8 },
  { dur: 0.34, hits: [0.36], mul: 0.8, reach: 2.7, half: 1.35, pose: 1, poise: 8 },
  { dur: 0.29, hits: [0.36], mul: 0.75, reach: 2.8, half: 1.4, pose: 0, poise: 8 },
  { dur: 0.29, hits: [0.36], mul: 0.75, reach: 2.8, half: 1.4, pose: 1, poise: 8 },
  { dur: 0.54, hits: [0.42], mul: 1.6, reach: 3.4, half: 1.15, pose: 2, poise: 24, heavy: true, knock: 9, up: 3.5 },
];
// The heavy button picks a finisher by how many light cuts came first.
export const HEAVY = [
  { id: 'thrust', name: 'طعنة البرق', dur: 0.6, hits: [0.45], mul: 1.7, reach: 4.8, half: 0.4, pose: 2, poise: 34, heavy: true, knock: 6, lunge: 19, cost: 16 },
  { id: 'launch', name: 'رفعة التنين', dur: 0.5, hits: [0.42], mul: 1.35, reach: 3.3, half: 1.2, pose: 1, poise: 34, heavy: true, knock: 1.5, up: 10, cost: 16 },
  { id: 'whirl', name: 'دوّامة السيف', dur: 0.72, hits: [0.28, 0.5, 0.72], mul: 0.8, reach: 4, half: 3.2, pose: 0, poise: 16, heavy: true, knock: 5, spin: 2, cost: 20 },
  { id: 'slam', name: 'شقّ الجبل', dur: 0.8, hits: [0.5], mul: 2.7, reach: 0, half: 0, pose: 2, poise: 75, heavy: true, knock: 11, up: 6, leap: 1.7, blast: 4.8, cost: 26 },
];
export const DASHCUT = { id: 'dash', dur: 0.4, hits: [0.34], mul: 1.25, reach: 3.7, half: 1, pose: 1, poise: 18, knock: 5, lunge: 13 };

// Every weapon kind fights its own way. Light and heavy moves keep the sword's rhythm of five and four; numbers are before the kind's own multipliers (items.js).
// pose = slot in the hero's animation set of that kind (rig.js); beat = the pose is played once per hit; art = what the move sends out (arts.js).
const light = (dur, hits, mul, reach, half, pose, o = {}) => ({ dur, hits, mul, reach, half, pose, poise: 8, ...o });
const last = (dur, hits, mul, reach, half, pose, o = {}) => light(dur, hits, mul, reach, half, pose, { poise: 24, heavy: true, knock: 9, up: 3.5, ...o });
const as = (i, o) => ({ ...HEAVY[i], ...o });
export const MOVES = {
  sword: { light: LIGHT, heavy: HEAVY, dash: DASHCUT },
  spear: {
    light: [light(0.32, [0.38], 0.78, 2.9, 0.9, 0), light(0.3, [0.38], 0.72, 2.9, 0.9, 3), light(0.4, [0.25, 0.7], 0.5, 3, 0.8, 0, { beat: true, poise: 5 }), light(0.34, [0.42], 0.8, 2.5, 2.1, 1), last(0.52, [0.42], 1.5, 3.2, 1.2, 2)],
    heavy: [as(0, { name: 'رمح الشهاب', reach: 5.4, half: 0.5, pose: 0, lunge: 26 }), as(1, { name: 'رفعة القصبة', pose: 4, reach: 3 }), as(2, { name: 'عجلة الرمح', reach: 3.3, pose: 1 }), as(3, { name: 'مطر الرماح', dur: 0.72, mul: 1.1, leap: 1.1, blast: 3, poise: 40, pose: 2, art: { id: 'rain', mul: 0.36 } })],
    dash: { ...DASHCUT, pose: 0, reach: 4.2, half: 0.7, lunge: 17 },
  },
  sabre: {
    light: [light(0.38, [0.4], 0.95, 2.7, 1.5, 0, { poise: 10 }), light(0.38, [0.4], 0.95, 2.7, 1.5, 1, { poise: 10 }), light(0.36, [0.42], 0.85, 2.7, 1.1, 3, { poise: 10 }), last(0.6, [0.44], 1.85, 3.2, 1.3, 2, { poise: 30 }), light(0.3, [0.4], 0.7, 2.7, 1.6, 0)],
    heavy: [as(0, { name: 'هجمة الثور', dur: 0.62, reach: 3.4, half: 1.2, pose: 0, lunge: 16, knock: 10 }), as(1, { name: 'قلعة الجذور', pose: 3, up: 11 }), as(2, { name: 'رحى الحديد', hits: [0.34, 0.68], mul: 1.2, pose: 0, poise: 26 }), as(3, { name: 'صدع الأرض', dur: 0.82, mul: 1.6, blast: 3.6, art: { id: 'fissure', mul: 0.62 } })],
    dash: { ...DASHCUT, pose: 3, half: 1.2, poise: 24 },
  },
  gauntlets: {
    light: [light(0.28, [0.4], 0.66, 2.6, 1, 0), light(0.28, [0.4], 0.66, 2.6, 1, 1), light(0.28, [0.4], 0.66, 2.6, 1, 0), light(0.4, [0.2, 0.7], 0.48, 2.6, 1, 1, { beat: true, poise: 6 }), last(0.48, [0.42], 1.5, 2.9, 1.1, 2, { up: 6, knock: 4 })],
    heavy: [as(0, { name: 'مية قبضة', dur: 0.9, hits: [0.07, 0.21, 0.35, 0.49, 0.63, 0.77, 0.92], mul: 0.29, reach: 3.2, half: 0.9, pose: 0, lunge: 9, poise: 8, knock: 1, beat: true }), as(1, { name: 'قبضة الصاعد', pose: 2, up: 12, leap: 0.9 }), as(2, { name: 'كفّين الريح', dur: 0.62, hits: [0.42], mul: 1.3, reach: 3, half: 1.3, spin: 0, pose: 4, poise: 40, knock: 10, range: 9, width: 1.9, art: { id: 'wave', mul: 0.8 } }), as(3, { name: 'مطرقة الجبل', pose: 3, leap: 2.4, blast: 5.4, mul: 2.6 })],
    dash: { ...DASHCUT, pose: 0, reach: 3, lunge: 18, knock: 8 },
  },
  fan: {
    light: [light(0.34, [0.38], 0.8, 2.7, 1.4, 0), light(0.34, [0.38], 0.8, 2.7, 1.4, 1), light(0.3, [0.38], 0.74, 2.7, 1.4, 0), light(0.3, [0.38], 0.74, 2.7, 1.4, 1), last(0.54, [0.42], 0.8, 3, 1.4, 2, { shot: 0, range: 15, width: 1.7, art: { id: 'wave', mul: 1 } })],
    heavy: [as(0, { name: 'هبّة الهلال', mul: 0.6, reach: 3, half: 1, lunge: 0, pose: 3, shot: 0, range: 18, width: 2.3, art: { id: 'wave', mul: 1.8 } }), as(1, { name: 'رقصة النسيم', dur: 0.56, pose: 2, reach: 3.6, lunge: -13, up: 7 }), as(2, { name: 'دوّامة الورق', pose: 0, reach: 5.2, knock: -9 }), as(3, { name: 'زوبعة الكف', dur: 0.74, hits: [0.45], mul: 0.5, reach: 3, half: 1.3, leap: 0.6, blast: 0, poise: 40, knock: 3, pose: 3, shot: 0, art: { id: 'tornado', mul: 1.02 } })],
    dash: { ...DASHCUT, pose: 1, half: 1.3 },
  },
};
// How the blow is drawn: a curved trail, or a straight streak for these poses.
const STREAK = { spear: { 0: 'jab', 3: 'jab' }, gauntlets: { 0: 'fist', 1: 'fist', 2: 'fist', 4: 'fist' } };
export const trailOf = (kind, pose) => STREAK[kind]?.[pose] || 'arc';

export const PLUNGE = { id: 'plunge', name: 'هبوط النيزك', dur: 9, hits: [], mul: 2.2, pose: 2, poise: 60, blast: 4.4, cost: 20 };
