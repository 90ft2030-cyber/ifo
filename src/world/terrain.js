// Pure terrain: no DOM, no three. Everything is baked once into a 4 m grid and
// heightAt() interpolates the exact triangles the mesh draws, so feet never float.
import { CONTINENTS, LANDMARKS } from '../data/lore.js';

export const CELL = 4;
export const GRID = 512;            // cells per side
export const SIDE = GRID + 1;       // vertices per side
export const HALF = (GRID * CELL) / 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// ---- deterministic value noise ----
const PERM = new Uint8Array(512);
const VAL = new Float32Array(256);
{
  let s = 60000;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 256; i++) { PERM[i] = i; VAL[i] = rnd(); }
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = PERM[i]; PERM[i] = PERM[j]; PERM[j] = t; }
  for (let i = 0; i < 256; i++) PERM[i + 256] = PERM[i];
}
export function noise(x, z) { // 0..1
  const xi = Math.floor(x), zi = Math.floor(z);
  const fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const X = xi & 255, Z = zi & 255;
  const a = PERM[X] + Z, b = PERM[X + 1] + Z;
  return mix(mix(VAL[PERM[a]], VAL[PERM[b]], u), mix(VAL[PERM[a + 1]], VAL[PERM[b + 1]], u), v);
}
export function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; }
  return s / n;
}
function ridged(x, z, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(noise(x, z) * 2 - 1); s += a * r * r; n += a; a *= 0.5; x = x * 2.07 + 31.3; z = z * 2.07 + 5.9; }
  return s / n;
}

// ---- shapes ----
const SHAPES = CONTINENTS.map((c) => {
  const xs = c.polygon.map((p) => p[0]), zs = c.polygon.map((p) => p[1]);
  return { id: c.id, poly: c.polygon, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
});
const segDist2 = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az;
  const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  const ex = x - ax - dx * t, ez = z - az - dz * t;
  return ex * ex + ez * ez;
};
function polyDist(poly, x, z) { // + inside, - outside
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[j];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    const d = segDist2(x, z, ax, az, bx, bz);
    if (d < best) best = d;
  }
  return inside ? Math.sqrt(best) : -Math.sqrt(best);
}

const LM = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));
const P = (id) => LM[id].pos;
const WASTE = CONTINENTS[0].center;
export const ISLET_RADIUS = LM.gate.radius + 26;
export const VOLCANO = [-735, -455, 74]; // x, z, crater-to-foot radius

// Roads link the first landmarks; they are painted on the ground and tame the mountains beside them.
export const ROADS = [
  [P('village'), WASTE], [WASTE, P('tomb_earth')], [WASTE, P('tomb_storm')],
  [P('village'), [P('sect')[0] - 6, P('sect')[1] + 118]], [[P('sect')[0] - 6, P('sect')[1] + 118], P('sect')],
];
export function roadDistance(x, z) {
  let best = Infinity;
  for (const [a, b] of ROADS) { const d = segDist2(x, z, a[0], a[1], b[0], b[1]); if (d < best) best = d; }
  return Math.abs(Math.sqrt(best) + (noise(x * 0.03, z * 0.03) - 0.5) * 9);
}

// Soft weights of the four wasteland regions, continuous everywhere.
export function regionWeights(x, z, out) {
  const dx = x - WASTE[0], dz = z - WASTE[1];
  const ew = smooth(-45, 45, Math.abs(dx) - Math.abs(dz));
  const e = smooth(-45, 45, dx), s = smooth(-45, 45, dz);
  out[0] = (1 - ew) * (1 - s); out[1] = ew * e; out[2] = (1 - ew) * s; out[3] = ew * (1 - e);
  return out;
}

const LEVEL = { village: 7, sect: 24, tomb_earth: 9, tomb_storm: 34, tomb_demon: 12, tomb_light: 14, tomb_void: 9, gate: 5 };
const RW = new Float32Array(4);

function wasteland(x, z, d) {
  const w = regionWeights(x, z, RW);
  const road = roadDistance(x, z);
  const tame = smooth(6, 60, road);
  const coast = smooth(12, 90, d);
  let h = 4 + fbm(x * 0.012, z * 0.012, 3) * 7;
  if (w[0] > 0) { // jagged snow peaks
    const r = ridged(x * 0.0105 + 4, z * 0.0105, 4);
    h += w[0] * coast * (10 + Math.pow(r, 1.7) * 92 * mix(0.18, 1, tame));
  }
  if (w[1] > 0) { // rounded karst towers rising out of mist
    const c = fbm(x * 0.017 + 40, z * 0.017 + 3, 2);
    h += w[1] * (coast * 5 + smooth(0.52, 0.72, c) * 58 * coast * mix(0.05, 1, tame));
  }
  if (w[2] > 0) h += w[2] * (fbm(x * 0.02 + 9, z * 0.02, 2) * 4 - 3);
  if (w[3] > 0) { // terraced mesas cut by dry canyons
    const c = fbm(x * 0.0085 + 70, z * 0.0085 + 21, 3) * 7.2;
    const f = Math.floor(c), step = f + smooth(0.62, 0.94, c - f);
    h += w[3] * coast * Math.max(0, step - 2) * 10.5 * mix(0.12, 1, tame);
  }
  return h;
}
function demonLand(x, z, d) {
  const coast = smooth(5, 70, d);
  let h = 4 + fbm(x * 0.015, z * 0.015, 3) * 8 + Math.pow(ridged(x * 0.012 + 3, z * 0.012 + 8, 4), 2) * 42 * coast;
  const v = Math.hypot(x - VOLCANO[0], z - VOLCANO[1]);
  if (v < 150) {
    const cone = 78 * Math.pow(clamp(1 - v / 150, 0, 1), 1.45);
    h = mix(h, 6 + (v < 26 ? 52 - (26 - v) * 0.6 : cone + 4), smooth(150, 100, v));
  }
  return h;
}
function heavenLand(x, z, d) {
  const c = fbm(x * 0.0075 + 11, z * 0.0075 + 50, 3) * 6;
  const f = Math.floor(c), step = f + smooth(0.45, 0.95, c - f);
  return 4 + smooth(8, 90, d) * (Math.max(0, step - 1) * 7) + fbm(x * 0.02, z * 0.02, 3) * 5;
}
function darkLand(x, z, d) {
  return 3.5 + fbm(x * 0.02 + 5, z * 0.02 + 5, 3) * 6 + Math.pow(ridged(x * 0.021, z * 0.021 + 60, 3), 2) * 20 * smooth(8, 60, d);
}
const LANDS = { wasteland, demon: demonLand, heavenly: heavenLand, dark: darkLand };

// ---- bake ----
export const HEIGHT = new Float32Array(SIDE * SIDE);
export const SHORE = new Float32Array(SIDE * SIDE); // signed distance to the coast, + is land
export const LAND = new Uint8Array(SIDE * SIDE);    // 1..4 continent, 5 gate islet, 0 open sea
const GATE = LM.gate.pos;

for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
  const x = i * CELL - HALF, z = j * CELL - HALF, k = j * SIDE + i;
  const wob = (fbm(x * 0.018, z * 0.018, 3) - 0.5) * 34;
  let d = -80, land = 0;
  for (let s = 0; s < SHAPES.length; s++) {
    const c = SHAPES[s];
    if (x < c.x0 - 90 || x > c.x1 + 90 || z < c.z0 - 90 || z > c.z1 + 90) continue;
    const pd = polyDist(c.poly, x, z) + wob;
    if (pd > d) { d = pd; land = s + 1; }
  }
  const gd = ISLET_RADIUS - Math.hypot(x - GATE[0], z - GATE[1]) + wob * 0.35;
  if (gd > d) { d = gd; land = 5; }
  SHORE[k] = d; LAND[k] = land;
  if (d <= 0) { HEIGHT[k] = Math.max(-14, d * 0.22); continue; }
  let h = land === 5 ? 5 : LANDS[SHAPES[land - 1].id](x, z, d);
  h = Math.max(h, 2.2);
  h = mix(Math.min(d * 0.13, h), h, smooth(6, 46, d));
  for (const l of LANDMARKS) {
    const r = Math.hypot(x - l.pos[0], z - l.pos[1]);
    const out = l.id === 'gate' ? 16 : l.id === 'sect' || l.id === 'tomb_storm' ? 66 : 42;
    if (r < l.radius + out + 6) h = mix(LEVEL[l.id], h, smooth(l.radius + 5, l.radius + out, r));
  }
  HEIGHT[k] = h;
}

// The sect's stairway: make the slope level from side to side so the steps sit flush.
{
  const [sx, sz] = P('sect'), row = new Float32Array(SIDE);
  for (let j = Math.ceil((sz + 45 + HALF) / CELL); j <= (sz + 122 + HALF) / CELL; j++) {
    const z = j * CELL - HALF, t = clamp((z - sz - 49) / 66, 0, 1), cx = sx - 6 * t * t * (3 - 2 * t);
    const g = (cx + HALF) / CELL, i0 = Math.floor(g), mid = mix(HEIGHT[j * SIDE + i0], HEIGHT[j * SIDE + i0 + 1], g - i0);
    for (let i = i0 - 5; i <= i0 + 6; i++) row[i] = mix(mid, HEIGHT[j * SIDE + i], smooth(8, 18, Math.abs(i * CELL - HALF - cx)));
    for (let i = i0 - 5; i <= i0 + 6; i++) HEIGHT[j * SIDE + i] = row[i];
  }
}

function sample(grid, x, z) {
  let gx = (x + HALF) / CELL, gz = (z + HALF) / CELL;
  if (!(gx > 0)) gx = 0; else if (gx > GRID - 0.001) gx = GRID - 0.001;
  if (!(gz > 0)) gz = 0; else if (gz > GRID - 0.001) gz = GRID - 0.001;
  const i = gx | 0, j = gz | 0, fx = gx - i, fz = gz - j, k = j * SIDE + i;
  const b = grid[k + 1], c = grid[k + SIDE];
  if (fx + fz <= 1) { const a = grid[k]; return a + fx * (b - a) + fz * (c - a); }
  const e = grid[k + SIDE + 1];
  return e + (1 - fx) * (c - e) + (1 - fz) * (b - e);
}

export function heightAt(x, z) { return sample(HEIGHT, x, z); }
export function shoreAt(x, z) { return sample(SHORE, x, z); }
export function continentAt(x, z) {
  if (sample(SHORE, x, z) <= 0) return null;
  const i = clamp(Math.round((x + HALF) / CELL), 0, GRID), j = clamp(Math.round((z + HALF) / CELL), 0, GRID);
  const l = LAND[j * SIDE + i];
  return l > 0 && l < 5 ? SHAPES[l - 1].id : null;
}
export function regionAt(x, z) {
  if (continentAt(x, z) !== 'wasteland') return null;
  const dx = x - WASTE[0], dz = z - WASTE[1];
  if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? 'east' : 'west';
  return dz > 0 ? 'south' : 'north';
}
