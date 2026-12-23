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
export const PLUNGE = { id: 'plunge', name: 'هبوط النيزك', dur: 9, hits: [], mul: 2.2, pose: 2, poise: 60, blast: 4.4, cost: 20 };
