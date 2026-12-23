// Village, sect, tombs, seal, battlefield, rift and gate. Each site is one merged mesh + ink hull,
// plus a few animated extras. Centres stay open: they are the boss arenas.
import * as THREE from 'three';
import { LANDMARKS, POWERS } from '../data/lore.js';
import { heightAt } from './terrain.js';
import { Builder, MAT, SHARED, ball, bladeGeo, box, cone, cyl, mulberry, ring, rock, roofGeo, shade, strand, torus } from './toon.js';

const PI = Math.PI;
let FINE = true; // low quality builds lighter roofs, lanterns and crops

export class Site {
  constructor(x, z, colliders) { this.x = x; this.z = z; this.y = heightAt(x, z); this.b = new Builder(); this.b.push(x, this.y, z); this.colliders = colliders; this.frames = [[x, z, 0]]; }
  at(x, y, z, ry, fn) { const w = this.world(x, z), f = this.frames.at(-1); this.b.push(x, y, z, ry); this.frames.push([w[0], w[1], f[2] + ry]); fn(); this.frames.pop(); this.b.pop(); }
  world(x, z) { const [X, Z, r] = this.frames.at(-1), c = Math.cos(r), s = Math.sin(r); return [X + x * c + z * s, Z - x * s + z * c]; }
  ground(x, z) { const w = this.world(x, z); return heightAt(w[0], w[1]) - this.y; }
  add(g, c, o) { this.b.add(g, c, o); }
  hit(x, z, r, h) { const w = this.world(x, z); this.colliders.push({ x: w[0], z: w[1], r, h }); }
  hitBox(x, z, w, d, h) { // several cylinders along the long side
    const s = Math.min(w, d), L = Math.max(w, d), n = Math.max(1, Math.ceil(L / (s * 0.8)));
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (L - s); this.hit(x + (w > d ? t : 0), z + (w > d ? 0 : t), s * 0.56, h); }
  }
  finish(scene, high) {
    const g = this.b.build(), m = new THREE.Mesh(g, MAT.solid), ink = new THREE.Mesh(g, MAT.inkSolid);
    m.castShadow = m.receiveShadow = high; m.matrixAutoUpdate = ink.matrixAutoUpdate = false;
    scene.add(m, ink); this.mesh = m; this.ink = ink; return m;
  }
}

// ---------------------------------------------------------------- murim architecture
function roof(S, W, D, H, y, tile, ridge = W * 0.55, lift = 0.9) {
  const c1 = new THREE.Color(tile), c2 = shade(tile, -0.28);
  S.add(roofGeo(W, D, H, ridge, lift, FINE ? 14 : 8, FINE ? 5 : 3), tile, { p: [0, y, 0], tint: (x, h, z, i) => (Math.floor(i / 6) % 2 ? c1 : c2) });
  S.add(roofGeo(W * 0.985, D * 0.985, H * 0.93, ridge, lift, FINE ? 6 : 3, FINE ? 2 : 1), '#5a2f28', { p: [0, y - 0.2, 0], ink: 0 });
  S.add(strand([[-ridge / 2 - 0.5, y + H + 0.55, 0, 0.1], [-ridge / 2, y + H + 0.08, 0, 0.2], [0, y + H, 0, 0.18], [ridge / 2, y + H + 0.08, 0, 0.2], [ridge / 2 + 0.5, y + H + 0.55, 0, 0.1]], 5), shade(tile, -0.45));
  for (const a of [1, -1]) for (const c of [1, -1]) {
    const pts = []; for (let i = 0, n = FINE ? 5 : 3; i <= n; i++) { const t = i / n; pts.push([a * (ridge / 2 + (W / 2 - ridge / 2) * t), y + H * Math.pow(1 - t, 1.55) + lift * t * t + 0.06, c * (D / 2) * t, 0.12]); }
    pts.push([a * (W / 2 + 0.35), y + lift + 0.5, c * (D / 2 + 0.35), 0.03]); S.add(strand(pts, 4), shade(tile, -0.45));
  }
}
function lantern(S, x, y, z, k = 1) {
  S.add(FINE ? ball(0.24 * k, 8, 6) : ball(0.24 * k, 5, 4), '#ff5a34', { p: [x, y, z], s: [1, 1.15, 1], glow: 0.85 });
  S.add(cyl(0.13 * k, 0.13 * k, 0.07 * k, 8), '#f0c060', { p: [x, y + 0.28 * k, z] }); S.add(cyl(0.13 * k, 0.1 * k, 0.07 * k, 8), '#f0c060', { p: [x, y - 0.28 * k, z] });
  S.add(box(0.05 * k, 0.32 * k, 0.05 * k), '#f0c060', { p: [x, y - 0.5 * k, z], ink: 0 });
}
function house(S, x, z, ry, o = {}) {
  const w = o.w || 9, d = o.d || 6.5, h = o.h || 3.1, base = o.base || 0.45, tile = o.tile || '#3f5f78', wall = o.wall || '#f1e4cc', wood = o.wood || '#8a3f2c';
  S.at(x, 0, z, ry, () => {
    S.add(box(w + 1.6, base + 0.6, d + 1.6), '#b3a893', { p: [0, base / 2 - 0.3, 0] });
    S.add(box(w - 0.5, h, d - 0.5), wall, { p: [0, base + h / 2, 0] });
    S.add(box(w - 0.4, 0.5, d - 0.4), shade(wood, -0.3), { p: [0, base + 0.25, 0] }); S.add(box(w + 0.1, 0.28, d + 0.1), wood, { p: [0, base + h - 0.1, 0] });
    const n = Math.round(w / 2.6);
    for (let i = 0; i <= n; i++) for (const s of [1, -1]) S.add(cyl(0.16, 0.18, h, 7), wood, { p: [(i / n - 0.5) * w, base + h / 2, (s * d) / 2] });
    S.add(box(1.9, 2.3, 0.12), '#6b3324', { p: [0, base + 1.15, d / 2 - 0.2] }); S.add(box(0.06, 2.2, 0.16), '#f0c060', { p: [0, base + 1.15, d / 2 - 0.18], ink: 0 });
    for (const s of [1, -1]) { // paper windows, lit at night
      const X = s * w * 0.33; S.add(box(1.5, 1.2, 0.1), '#ffd98a', { p: [X, base + 1.7, d / 2 - 0.2], glow: 0.6, ink: 0 });
      for (let i = -1; i <= 1; i++) S.add(box(0.07, 1.25, 0.14), '#6b3324', { p: [X + i * 0.5, base + 1.7, d / 2 - 0.19], ink: 0 }); S.add(box(1.62, 0.07, 0.14), '#6b3324', { p: [X, base + 1.7, d / 2 - 0.19], ink: 0 });
      S.add(box(0.1, 1.1, 1.4), '#ffd98a', { p: [s * (w / 2 - 0.22), base + 1.7, 0], glow: 0.6, ink: 0 }); S.add(box(0.14, 1.15, 0.07), '#6b3324', { p: [s * (w / 2 - 0.21), base + 1.7, 0], ink: 0 });
      lantern(S, s * 1.6, base + h - 0.55, d / 2 + 0.75, 0.9);
    }
    S.add(box(2.4, base * 0.6, 0.7), '#c9bfa9', { p: [0, base * 0.3, d / 2 + 1.1] });
    roof(S, w + 3, d + 3, o.rh || 2.5, base + h - 0.05, tile, w * 0.62);
    if (o.double) { S.add(box(w * 0.5, 1.5, d * 0.5), wall, { p: [0, base + h + 1.9, 0] }); roof(S, w * 0.5 + 2.6, d * 0.5 + 2.6, 2.2, base + h + 2.6, tile, w * 0.32); }
    S.hitBox(0, 0, w + 1.2, d + 1.2, base + h + 2);
  });
}
function paifang(S, x, z, ry, w, h, tile, wood) {
  S.at(x, S.ground(x, z), z, ry, () => {
    for (const s of [1, -1]) for (const [q, k] of [[w / 2, 1], [w / 2 + w * 0.32, 0.72]]) {
      S.add(box(1.5 * k, 1.1, 1.5 * k), '#c4baa6', { p: [s * q, 0.4, 0] }); S.add(cyl(0.42 * k, 0.48 * k, h * k, 9), wood, { p: [s * q, (h * k) / 2, 0] }); S.hit(s * q, 0, 0.8 * k, h);
    }
    S.add(box(w + 1.6, 0.6, 0.6), wood, { p: [0, h - 0.5, 0] }); S.add(box(w + 0.6, 0.45, 0.5), wood, { p: [0, h - 2.1, 0] });
    S.add(box(w * 0.42, 1.15, 0.3), '#23304a', { p: [0, h - 1.3, 0.12] }); for (let i = -1; i <= 1; i++) S.add(box(0.5, 0.55, 0.36), '#ffcf6a', { p: [i * w * 0.115, h - 1.3, 0.13], r: [0, 0, 0.78], glow: 0.5, ink: 0 });
    S.at(0, 0, 0, 0, () => roof(S, w + 4.2, 3.8, 1.7, h - 0.1, tile, w + 1, 1.0));
    for (const s of [1, -1]) { S.at(s * (w / 2 + w * 0.2), 0, 0, 0, () => roof(S, w * 0.46, 3, 1.1, h * 0.7, tile, w * 0.2, 0.7)); lantern(S, s * w * 0.3, h - 2.9, 0, 1.3); }
  });
}
function pagoda(S, x, z, tiers, w, tile) {
  S.at(x, 0, z, 0, () => {
    S.add(cyl(w * 0.85, w * 0.95, 1.2, 8), '#b3a893', { p: [0, 0.3, 0], flat: true }); let y = 0.9;
    for (let i = 0; i < tiers; i++) {
      const k = 1 - i * 0.15, W = w * k; S.add(box(W, 2.5, W), '#f3ead6', { p: [0, y + 1.25, 0] });
      for (const a of [1, -1]) for (const c of [1, -1]) S.add(cyl(0.14, 0.14, 2.5, 6), '#a03a2c', { p: [(a * W) / 2, y + 1.25, (c * W) / 2] });
      for (let q = 0; q < 4; q++) S.add(box(W * 0.3, 1.2, 0.1), '#ffd98a', { p: [Math.sin((q * PI) / 2) * W * 0.5, y + 1.3, Math.cos((q * PI) / 2) * W * 0.5], r: [0, (q * PI) / 2, 0], glow: 0.7, ink: 0 });
      roof(S, W + 2.6, W + 2.6, 1.25, y + 2.45, tile, W * 0.4, 0.75); y += 3.2;
    }
    S.add(cone(0.35, 3, 7), '#f0c060', { p: [0, y + 1.2, 0], glow: 0.3 }); S.add(torus(0.5, 0.1, 12, 5), '#f0c060', { p: [0, y + 0.6, 0], r: [PI / 2, 0, 0] });
    S.hit(0, 0, w * 0.85, y);
  });
}
const pole = (S, x, z, h = 3.2) => { const y = S.ground(x, z); S.add(cyl(0.09, 0.12, h, 6), '#6b4030', { p: [x, y + h / 2, z] }); S.add(box(0.9, 0.1, 0.1), '#6b4030', { p: [x + 0.35, y + h - 0.1, z] }); lantern(S, x + 0.7, y + h - 0.6, z); S.hit(x, z, 0.25, h); };
function banner(S, x, z, c, h = 6, ry = 0) { const y = S.ground(x, z); S.at(x, y, z, ry, () => { S.add(cyl(0.08, 0.11, h, 6), '#5a3a2c', { p: [0, h / 2, 0] }); S.add(new THREE.PlaneGeometry(1.1, h * 0.55, 2, 6), c, { p: [0.62, h * 0.68, 0], tint: (a, q) => (q < h * 0.45 ? shade(c, -0.3) : c) }); S.add(box(0.5, 0.5, 0.04), '#ffe0a0', { p: [0.62, h * 0.75, 0], r: [0, 0, 0.78], glow: 0.3, ink: 0 }); S.add(ball(0.13, 6, 5), '#f0c060', { p: [0, h, 0] }); }); S.hit(x, z, 0.2, h); }
const disc = (S, r0, r1, c, y = 0.05, glow = 0, x = 0, z = 0) => S.add(ring(r0, r1, 40), c, { p: [x, y, z], r: [-PI / 2, 0, 0], glow, ink: 0 });

function village(S) {
  const roofs = ['#3f5f78', '#4c6b58', '#7a4a3c', '#3f5f78', '#55607e', '#7a4a3c', '#4c6b58', '#3f5f78'];
  [[-24, -18, 0.8], [-9, -29, 0.25], [9, -29, -0.25], [25, -17, -0.95], [31, 3, -PI / 2], [24, 21, -2.3], [-31, 1, PI / 2], [-25, 21, 2.3]].forEach(([x, z, r], i) => house(S, x, z, r, { tile: roofs[i], w: 8 + (i % 3) * 1.2, wall: i % 3 === 1 ? '#e6d2ae' : '#f3e8d2', double: i === 1 }));
  disc(S, 0, 9, '#b8a27c', 0.045); disc(S, 9, 9.8, '#9b8b70', 0.055); disc(S, 4.4, 4.8, '#9b8b70', 0.06);
  paifang(S, 0, 40, 0, 8, 7.2, '#3f5f78', '#a8402e');
  S.at(-11, 0, 7, 0, () => { S.add(cyl(1.3, 1.4, 1.0, 10), '#a89c88', { p: [0, 0.5, 0], flat: true }); S.add(cyl(1.0, 1.0, 0.1, 10), '#3f8fa0', { p: [0, 0.96, 0], ink: 0 }); for (const s of [1, -1]) S.add(cyl(0.1, 0.1, 2.6, 5), '#6b4030', { p: [s * 1.2, 1.3, 0] }); roof(S, 3.8, 3, 0.9, 2.5, '#7a4a3c', 1.6, 0.4); S.hit(0, 0, 1.6, 3); });
  S.at(12, 0, 8, -0.7, () => { S.add(box(4, 0.9, 1.4), '#9c6a42', { p: [0, 0.45, 0] }); for (let i = 0; i < 6; i++) S.add(ball(0.24, 7, 5), i % 2 ? '#ff8a3a' : '#d8452e', { p: [-1.5 + i * 0.6, 1.0, 0.1] }); for (const s of [1, -1]) S.add(cyl(0.08, 0.08, 2.8, 5), '#6b4030', { p: [s * 1.9, 1.4, -0.6] }); S.add(box(4.6, 0.1, 2.6), '#d8553a', { p: [0, 2.8, 0.1], r: [0.18, 0, 0], tint: (x) => (Math.floor(x * 1.4 + 90) % 2 ? '#d8553a' : '#f4e6cc') }); S.hitBox(0, 0, 4, 1.4, 3); });
  for (const [x, z] of [[-5.5, 36], [5.5, 36], [-5.5, 25], [5.5, 25], [-13, -10], [13, -10], [-17, 10], [18, 6]]) pole(S, x, z);
  for (const [x, z, k] of [[-19, 31, 1.3], [-22, 33, 1], [18, 32, 1.2]]) { S.add(ball(1.4 * k, 9, 6), '#e6be5a', { p: [x, 0.7 * k, z], s: [1, 0.9, 1] }); S.add(cone(1.1 * k, 1.3 * k, 8), '#d8a944', { p: [x, 2 * k, z] }); S.hit(x, z, 1.4 * k, 2); }
  S.at(0, 0, -15, 0, () => { S.add(strand([[0, -0.3, 0, 0.9], [0.6, 2.2, 0, 0.65], [-0.3, 4.4, 0.2, 0.45], [0.4, 6.4, 0, 0.2]], 8), '#6a4638'); for (const [x, y, z, r] of [[0, 8, 0, 3], [2.8, 6.6, 0.8, 2.2], [-2.8, 6.8, -0.4, 2.3], [0.3, 6.4, 2.4, 2], [0, 6.5, -2.4, 2]]) S.add(new THREE.IcosahedronGeometry(r, 1), '#e2843c', { p: [x, y, z], s: [1, 0.62, 1], tint: (a, h) => (h > y + 0.4 ? '#ffc05c' : h < y - 0.7 ? '#b85a30' : '#e8883c') }); S.hit(0, 0, 1.3, 8); });
  banner(S, -7, 40, '#c43c2c', 7); banner(S, 7.4, 40, '#c43c2c', 7);
  // fields to the south-west, following the ground
  const rnd = mulberry(5);
  for (const [fx, fz, w, d, c] of [[-46, 48, 22, 16, '#7fb54a'], [-20, 58, 20, 14, '#d9c04a'], [22, 58, 22, 14, '#9ac24e'], [47, 44, 18, 18, '#d9c04a']]) {
    for (let r = 0; r < d; r += 2) for (let x = -w / 2; x < w / 2; x += FINE ? 1.1 : 1.9) { const X = fx + x + rnd() * 0.3, Z = fz + r - d / 2, y = S.ground(X, Z), h = 0.8 + rnd() * 0.35; S.add(cone(0.42, h, 3), c, { p: [X, y + h / 2 - 0.05, Z], r: [0, rnd() * 6, 0], ink: 0, tint: (q, yy) => (yy > y + 0.4 ? shade(c, 0.25) : shade(c, -0.35)) }); }
    for (const s of [1, -1]) for (let x = -w / 2; x <= w / 2; x += 3.6) S.add(cyl(0.07, 0.09, 1.1, 5), '#7a5238', { p: [fx + x, S.ground(fx + x, fz + s * (d / 2 + 0.6)) + 0.45, fz + s * (d / 2 + 0.6)] });
  }
}

function sect(S) {
  const tile = '#2f5fa8', wood = '#b8402f';
  paifang(S, 0, 45, 0, 12, 10.5, tile, wood);
  for (let i = 0; i < 52; i++) { const t = i / 51, z = 49 + t * 66, x = -6 * smooth01(t), y = S.ground(x, z); S.add(box(8.5, 0.5, 1.45), i % 2 ? '#d6cfc0' : '#c4bcab', { p: [x, y - 0.17, z], ink: 0.6 }); if (i % 6 === 0) for (const s of [1, -1]) { S.add(box(0.8, 1.5, 0.8), '#b3a893', { p: [x + s * 5, y + 0.6, z] }); S.add(ball(0.32, 7, 5), '#ffb84a', { p: [x + s * 5, y + 1.6, z], glow: 0.9 }); S.hit(x + s * 5, z, 0.6, 1.8); } }
  disc(S, 0, 13, '#c9c0ac', 0.045); disc(S, 12.2, 13, tile, 0.06); disc(S, 0, 4.4, tile, 0.058); disc(S, 0, 3.8, '#f4efe2', 0.07); S.add(bladeGeo(6.4, 0.5, 0.02), tile, { p: [0, 0.09, -3.2], r: [0, 0, PI / 2], ink: 0 }); S.add(box(1.9, 0.03, 0.35), tile, { p: [0, 0.09, -2.1], ink: 0 });
  // main hall on its terrace
  S.at(0, 0, -33, 0, () => {
    S.add(box(32, 3, 17), '#cfc6b4', { p: [0, 0.9, 0] }); S.add(box(33, 0.4, 18), '#e6dfcf', { p: [0, 2.35, 0] });
    for (let i = 0; i < 8; i++) S.add(box(9, 0.32, 0.8), '#ddd5c4', { p: [0, 2.2 - i * 0.3, 9.2 + i * 0.6], ink: 0.6 });
    for (const s of [1, -1]) { S.add(box(0.8, 1.2, 5.6), '#b3a893', { p: [s * 5, 1.4, 11], r: [0.45, 0, 0] }); for (let i = 0; i < 7; i++) S.add(cyl(0.14, 0.14, 1.1, 5), '#f4efe2', { p: [s * (6.4 + i * 1.6), 3, 8.5] }); S.add(box(10.6, 0.14, 0.16), '#f4efe2', { p: [s * 11, 3.5, 8.5] }); }
  });
  S.at(0, 2.4, -34, 0, () => { house(S, 0, 0, 0, { w: 24, d: 11, h: 5.2, base: 0.3, tile, wood, rh: 4.2, double: true }); });
  S.hitBox(0, -33, 34, 19, 14); S.hitBox(0, -21.5, 10, 4.5, 2);
  house(S, -33, -4, PI / 2, { w: 14, tile, wood, h: 3.6 }); house(S, 33, -4, -PI / 2, { w: 14, tile, wood, h: 3.6 }); house(S, -31, 21, PI / 2, { tile, wood }); 
  pagoda(S, -34, -30, 5, 6, tile);
  // founder's sword monument
  S.at(32, 0, -31, 0, () => { S.add(cyl(4, 4.6, 1.6, 8), '#b3a893', { p: [0, 0.5, 0], flat: true }); S.add(rock(2.6, 5, 1), '#8f8a86', { p: [0, 1.6, 0], s: [1.2, 0.7, 1], flat: true }); S.at(0, 20, 0, 0, () => { S.add(bladeGeo(19, 1.1, 0.3, 0.12), '#cfe0f4', { p: [0, 0, 0], r: [PI / 2, 0, 0], glow: 0.15 }); S.add(box(5, 0.8, 0.9), '#e8b84a', { p: [0, 0.2, 0] }); S.add(cyl(0.34, 0.38, 4.2, 8), tile, { p: [0, 2.6, 0] }); S.add(ball(0.75, 8, 6), '#e8b84a', { p: [0, 5, 0] }); }); S.hit(0, 0, 4.4, 24); });
  // training yard
  for (let i = 0; i < 6; i++) { const x = 19 + (i % 3) * 4.2, z = 16 + Math.floor(i / 3) * 6; S.add(cyl(0.2, 0.24, 2.2, 7), '#9c6a42', { p: [x, 1.1, z] }); S.add(ball(0.32, 7, 5), '#d9b878', { p: [x, 2.3, z] }); S.add(box(1.7, 0.16, 0.16), '#9c6a42', { p: [x, 1.6, z] }); S.add(cyl(0.34, 0.34, 0.8, 8), '#d9b878', { p: [x, 1.3, z] }); S.hit(x, z, 0.45, 2.4); }
  S.at(24, 0, 29, PI, () => { S.add(box(6, 0.15, 0.3), '#6b4030', { p: [0, 1.4, 0] }); for (const s of [1, -1]) S.add(box(0.2, 1.6, 0.6), '#6b4030', { p: [s * 3, 0.8, 0] }); for (let i = 0; i < 7; i++) { S.add(bladeGeo(1.5, 0.06, 0.02), '#dfe9f5', { p: [-2.5 + i * 0.83, 1.75, 0.2], r: [PI / 2 + 0.15, 0, 0] }); S.add(box(0.3, 0.07, 0.08), '#e8b84a', { p: [-2.5 + i * 0.83, 1.78, 0.2] }); } S.hitBox(0, 0, 6, 0.8, 2); });
  for (const s of [1, -1]) { banner(S, s * 9.5, 38, tile, 9); banner(S, s * 16, -18, '#c43c2c', 8); pole(S, s * 14, 10, 3.6); pole(S, s * 14, 30, 3.6); S.at(s * 8, 0, 41, 0, () => { S.add(box(2, 1.2, 2.4), '#b3a893', { p: [0, 0.6, 0] }); S.add(ball(0.85, 8, 6), '#d9d3c6', { p: [0, 1.9, 0.1], s: [0.9, 1, 1.1] }); S.add(ball(0.62, 8, 6), '#d9d3c6', { p: [0, 2.8, 0.6] }); S.add(torus(0.6, 0.24, 10, 5), '#c4bcab', { p: [0, 2.7, 0.35] }); S.hit(0, 0, 1.4, 3.4); }); }
  for (let i = 0; i < 40; i++) { if (i === 11 || i === 12 || i === 27 || i === 28) continue; const a = 0.27 + (i / 39) * (PI * 2 - 0.54); // side gaps let you walk in from east and west
    const x = Math.sin(a) * 47, z = Math.cos(a) * 47; S.at(x, S.ground(x, z), z, a, () => { S.add(box(6.6, 2.6, 0.7), '#efe6d4', { p: [0, 1, 0] }); S.at(0, 0, 0, 0, () => roof(S, 7.4, 1.9, 0.6, 2.25, tile, 6.4, 0.05)); S.hitBox(0, 0, 6.8, 1.6, 3); }); }
}
const smooth01 = (t) => t * t * (3 - 2 * t);

function ringOfStones(S, R, n, fn, gapAt = 0, gap = 0.5) { for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + PI / n; if (Math.abs(Math.atan2(Math.sin(a - gapAt), Math.cos(a - gapAt))) < gap) continue; fn(Math.sin(a) * R, Math.cos(a) * R, a, i); } }

function tombEarth(S) {
  const c = '#c98a4a', d = '#9a5f34', gold = '#ffc93a';
  disc(S, 0, 15, '#c08a4e', 0.045); disc(S, 14, 15, d, 0.06); disc(S, 8.4, 8.8, gold, 0.065, 0.5); for (let i = 0; i < 8; i++) S.add(box(0.25, 0.03, 5), gold, { p: [Math.sin(i * PI / 4) * 11.4, 0.07, Math.cos(i * PI / 4) * 11.4], r: [0, i * PI / 4, 0], glow: 0.5, ink: 0 });
  S.at(0, 0, -25, 0, () => { // stepped mausoleum
    for (let i = 0; i < 5; i++) { const w = 30 - i * 5.4; S.add(box(w, 3.4, w * 0.62), i % 2 ? d : c, { p: [0, 1.5 + i * 3.3, -1], flat: true }); S.add(box(w + 0.7, 0.55, w * 0.62 + 0.7), '#e2ae6c', { p: [0, 3.2 + i * 3.3, -1] }); }
    S.add(box(9, 9.5, 4), d, { p: [0, 4.4, 8] }); S.add(box(10.4, 1.3, 5), '#e2ae6c', { p: [0, 9.6, 8] }); S.add(box(5.2, 6.8, 0.4), '#2a1712', { p: [0, 3.4, 10], ink: 0 });
    S.add(torus(1.5, 0.2, 20, 5), gold, { p: [0, 4, 10.25], glow: 0.9, ink: 0 }); S.add(new THREE.OctahedronGeometry(0.85), gold, { p: [0, 4, 10.25], glow: 0.9, ink: 0 });
    for (const s of [1, -1]) S.add(box(1.1, 8, 1.1), '#e2ae6c', { p: [s * 3.6, 4, 10.2] });
    S.hitBox(0, 1, 31, 20, 18);
  });
  // earth fangs closing around the arena
  ringOfStones(S, 28, 11, (x, z, a, i) => { const h = 11 + (i % 3) * 4; S.add(strand([[x, -1.5, z, 2.7], [x * 1.05, h * 0.4, z * 1.05, 2.1], [x * 0.95, h * 0.78, z * 0.95, 1.2], [x * 0.72, h, z * 0.72, 0.05]], 6), i % 2 ? c : '#b87440', { flat: true, tint: (q, y) => (y > h * 0.68 ? '#efc27e' : i % 2 ? c : '#b87440') }); S.hit(x, z, 2.6, h); }, PI, 0.75);
  for (const s of [1, -1]) S.at(s * 12, 0, -10, -s * 0.5, () => { S.add(box(3, 1.4, 3), d, { p: [0, 0.6, 0] }); S.add(rock(1.3, 7, 1), c, { p: [0, 2.6, 0], s: [1.1, 1.3, 0.9], flat: true }); S.add(rock(0.8, 9, 1), '#e2ae6c', { p: [0, 4.6, 0.2], flat: true }); S.add(box(0.7, 0.14, 0.1), gold, { p: [0, 4.65, 1.0], glow: 1, ink: 0 }); S.add(box(0.5, 5.4, 0.5), '#7a4a2c', { p: [1.5, 3, 0.8] }); S.hit(0, 0, 1.9, 5); });
}
function tombStorm(S) {
  const c = '#8fa3b8', d = '#5d6f8c', t = '#6ff0e0';
  disc(S, 0, 15, '#b4c4d6', 0.045); disc(S, 14.2, 15, d, 0.06); for (let i = 0; i < 3; i++) S.add(ring(4 + i * 3, 4.45 + i * 3, 30, 1).rotateZ(i * 2), t, { p: [0, 0.07, 0], r: [-PI / 2, 0, 0], glow: 0.7, ink: 0 });
  S.at(0, 0, -23, 0, () => { // twisted broken spire
    S.add(cyl(8, 9.4, 2.4, 10), d, { p: [0, 0.8, 0], flat: true });
    for (let i = 0; i < 9; i++) { const y = 1.9 + i * 3.1, r = 5.4 - i * 0.42; S.add(new THREE.CylinderGeometry(r * 0.88, r, 3.2, 6), i % 2 ? c : '#a9bccd', { p: [Math.sin(i * 0.9) * 0.5, y + 1.6, Math.cos(i * 0.9) * 0.4], r: [0, i * 0.35, 0], flat: true }); if (i % 2) S.add(torus(r + 0.25, 0.16, 18, 4), t, { p: [Math.sin(i * 0.9) * 0.5, y, Math.cos(i * 0.9) * 0.4], r: [PI / 2, 0, 0], glow: 0.9, ink: 0 }); }
    S.add(cone(2.3, 8, 6), '#dfeaf5', { p: [0.4, 33.4, 0], r: [0, 0, -0.08], flat: true });
    for (let i = 0; i < 5; i++) { const a = i * 1.35, y = 7 + i * 4.6; S.add(strand([[Math.sin(a) * 3, y, Math.cos(a) * 3, 0.7], [Math.sin(a) * 6.5, y + 1.6, Math.cos(a) * 6.5, 0.45], [Math.sin(a + 0.3) * 8.4, y + 5, Math.cos(a + 0.3) * 8.4, 0.03]], 5), d, { flat: true }); }
    S.add(box(4.2, 5.6, 0.5), '#141a2e', { p: [0, 4.4, 5.9], r: [-0.1, 0, 0], ink: 0 }); S.add(torus(1.1, 0.16, 16, 5), t, { p: [0, 5, 6.4], glow: 1, ink: 0 }); for (const s of [1, -1]) S.add(box(1, 7.4, 1.2), '#dfeaf5', { p: [s * 2.7, 4.6, 6.2] }); S.add(box(7.4, 1, 1.5), '#dfeaf5', { p: [0, 8.4, 6.2] });
    S.hit(0, 0, 9.2, 32);
  });
  ringOfStones(S, 27, 9, (x, z, a, i) => { const h = 6 + ((i * 5) % 4) * 1.7; S.at(x, 0, z, a, () => { S.add(box(2.3, h, 1.8), c, { p: [0, h / 2 - 0.4, 0], r: [0, 0, (i % 3 - 1) * 0.06], flat: true }); S.add(box(2.7, 0.7, 2.2), '#eef5fb', { p: [0, h - 0.3, 0] }); S.add(strand([[0, h * 0.75, -1, 0.09], [0.35, h * 0.55, -1.02, 0.1], [-0.3, h * 0.42, -1.02, 0.1], [0.1, h * 0.2, -1, 0.04]], 4), t, { glow: 1, ink: 0 }); S.hit(0, 0, 1.6, h); }); }, PI, 0.7);
  for (const s of [1, -1]) { banner(S, s * 9, -11, '#3aa89c', 9, s * 0.4); banner(S, s * 17, 17, '#3aa89c', 8); }
}
function tombDemon(S) {
  const o = '#3a2030', hot = '#ff3a4a';
  disc(S, 0, 17, '#4a2230', 0.045); for (const [a, b] of [[16.2, 17], [11.4, 11.8], [6, 6.5]]) disc(S, a, b, hot, 0.065, 1); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4; S.add(box(0.24, 0.03, 21.4), hot, { p: [Math.cos(a) * 4.4, 0.07, -Math.sin(a) * 4.4], r: [0, a, 0], glow: 1, ink: 0 }); }
  S.at(0, 0, -21, 0, () => { S.add(cyl(7.5, 9.5, 2.2, 9), o, { p: [0, 0.8, 0], flat: true }); S.add(torus(7.6, 0.25, 24, 4), hot, { p: [0, 1.95, 0], r: [PI / 2, 0, 0], glow: 1, ink: 0 }); S.hit(0, 0, 8.6, 20); });
  S.chains = new Builder(); S.chains.push(S.x, S.y, S.z); // separate mesh: they fall away when the seal breaks
  const link = (a, b, n, sag) => { for (let i = 0; i <= n; i++) { const t = i / n, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * sag; S.chains.add(torus(0.62, 0.17, 7, 4), '#8a7078', { p: [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t], r: [i % 2 ? PI / 2 : 0, Math.atan2(b[0] - a[0], b[2] - a[2]) + PI / 2, 0.4], s: [1.35, 1, 1] }); } };
  [[-24, -30], [24, -30], [-29, -8], [29, -8], [-23, 15], [23, 15]].forEach(([x, z], i) => {
    const h = 17 - (i > 3 ? 5 : 0); S.add(strand([[x, -1, z, 2.6], [x, h * 0.5, z, 1.8], [x * 0.97, h, z * 0.97, 1.3], [x * 0.86, h + 5, z * 0.92, 0.04]], 5), o, { flat: true, tint: (q, y) => (y > h ? '#8a2f3c' : o) }); S.add(torus(1.75, 0.3, 10, 4), '#c98a3a', { p: [x * 0.98, h * 0.82, z * 0.98], r: [PI / 2, 0, 0] });
    for (let k = 0; k < 3; k++) S.add(new THREE.OctahedronGeometry(0.42), hot, { p: [x - Math.sign(x) * 1.9, 3 + k * 2.6, z + 0.5], glow: 1, ink: 0 }); S.hit(x, z, 2.5, h + 4);
    if (i < 4) link([x * 0.96, h * 0.82, z * 0.98], [Math.sign(x) * 3, 9.5, -21 + (z + 21) * 0.12], 14, 2.2);
  });
  for (let i = 0; i < 12; i++) { const a = i * 0.63 + 0.2, r = 33 + (i % 3) * 2, x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.abs(x) < 9 && z > 0) continue; S.add(cone(1.1, 4 + (i % 4), 5), o, { p: [x, 1.6, z], r: [Math.cos(a) * -0.35, 0, Math.sin(a) * 0.35], flat: true }); S.hit(x, z, 1.1, 4); }
}
function giantSword(S, x, z, len, tilt, ry, col, broken) {
  S.at(x, S.ground(x, z), z, ry, () => {
    const q = new THREE.Euler(PI / 2 + tilt, 0, 0), up = new THREE.Vector3(0, 0, -1).applyEuler(q), L = (d) => [up.x * d, up.y * d, up.z * d], r = [q.x, 0, 0];
    S.add(bladeGeo(len + 2, len * 0.062, len * 0.018, 0.1), '#b9bdd4', { p: L(len), r, tint: (a, y) => (y < len * 0.16 ? '#77789a' : '#c6cade') });
    if (broken) S.add(cone(len * 0.05, len * 0.12, 4), '#dfe3f2', { p: L(len * 1.04), r: [q.x - PI / 2, 0, 0], flat: true });
    else { S.add(box(len * 0.27, len * 0.035, len * 0.045), col, { p: L(len), r }); S.add(cyl(len * 0.017, len * 0.02, len * 0.2, 7), '#4a3a5a', { p: L(len * 1.11), r: [q.x + PI / 2, 0, 0] }); S.add(new THREE.OctahedronGeometry(len * 0.036), col, { p: L(len * 1.23), glow: 0.6 }); }
    S.add(rock(len * 0.085, 3, 1), '#6d5f86', { p: [0, 0.1, 0], s: [1.5, 0.6, 1.4], flat: true }); S.hit(0, 0, len * 0.09, len);
  });
}
function tombLight(S) {
  const g = '#ffdf8a';
  giantSword(S, -27, -14, 25, 0.24, 0.5, '#e8b84a'); giantSword(S, 30, -8, 19, -0.3, 0.9, '#8f7bff', true); giantSword(S, 24, 24, 15, 0.35, 2.4, '#d1345b'); giantSword(S, -24, 25, 17, -0.22, 2.0, '#7fd8d0', true); giantSword(S, -43, 6, 13, 0.45, 1.2, '#c9a227'); giantSword(S, 45, 14, 22, 0.16, -0.7, '#ff8f3f'); giantSword(S, 12, 42, 11, -0.5, 0.2, '#e8b84a', true); giantSword(S, 40, -36, 28, -0.14, -0.5, '#d1345b');
  // craters: scorched bowl painted on the flat ground, broken rim around it
  for (const [x, z, r] of [[-13, 21, 6.5], [16, 5, 5], [-36, -30, 8], [34, 38, 7], [-9, 44, 5]]) { disc(S, 0, r, '#4a3f66', 0.05, 0, x, z); disc(S, 0, r * 0.55, '#322a4c', 0.065, 0, x, z); for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2, k = r * (1.02 + (i % 3) * 0.05), y = S.ground(x + Math.sin(a) * k, z + Math.cos(a) * k); S.add(rock(0.75 + (i % 4) * 0.22, i, 0), '#8f80ac', { p: [x + Math.sin(a) * k, y + 0.1, z + Math.cos(a) * k], s: [1.2, 0.7, 1], flat: true }); } }
  S.at(0, 0, -30, 0, () => { // tomb of light
    for (let i = 0; i < 4; i++) S.add(cyl(11 - i * 1.7, 11.4 - i * 1.7, 0.7, 12), i % 2 ? '#f6f1ff' : '#dcd3f5', { p: [0, 0.2 + i * 0.62, 0], flat: true });
    S.add(box(4, 13, 2.4), '#fbf8ff', { p: [0, 8.6, 0] }); S.add(cone(2.9, 4.4, 4), '#fbf8ff', { p: [0, 17.2, 0], r: [0, PI / 4, 0], s: [1, 1, 0.62], flat: true }); S.add(box(0.7, 8, 0.2), g, { p: [0, 7.6, 1.25], glow: 1, ink: 0 }); S.add(new THREE.OctahedronGeometry(1.25), g, { p: [0, 14.6, 1.2], s: [1, 1.5, 0.4], glow: 1, ink: 0 });
    S.add(torus(6.4, 0.34, 40, 6), g, { p: [0, 14, -1.6], glow: 1 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; S.add(cone(0.36, 2.6, 4), g, { p: [Math.cos(a) * 8, 14 + Math.sin(a) * 8, -1.6], r: [0, 0, a - PI / 2], glow: 1 }); }
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const h = 9 - i * 2.4; S.add(cyl(0.7, 0.8, h, 8), '#ece6fb', { p: [s * (7 + i * 2.6), h / 2, 3 + i * 3.4] }); S.add(box(2, 0.5, 2), '#fbf8ff', { p: [s * (7 + i * 2.6), h, 3 + i * 3.4], r: [0, 0, i * 0.12] }); S.hit(s * (7 + i * 2.6), 3 + i * 3.4, 1, h); }
    S.hit(0, 0, 9, 18);
  });
  disc(S, 0, 12, '#c9bfe6', 0.045); disc(S, 11.3, 12, g, 0.06, 0.6); disc(S, 5, 5.3, g, 0.06, 0.6);
  const rnd = mulberry(12); for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = 17 + rnd() * 33, x = Math.sin(a) * r, z = Math.cos(a) * r; S.add(bladeGeo(2.4, 0.14, 0.04), '#c6cade', { p: [x, S.ground(x, z) + 1.7, z], r: [PI / 2 + (rnd() - 0.5) * 0.9, rnd() * 6, 0] }); S.add(box(0.7, 0.12, 0.12), '#8a7a5a', { p: [x, S.ground(x, z) + 1.72, z], r: [0, rnd() * 6, 0] }); }
}
function tombVoid(S) {
  const v = '#9b6bff', o = '#3a1c40';
  disc(S, 0, 14, '#35163f', 0.045); disc(S, 13.4, 14, v, 0.065, 1); disc(S, 7, 7.25, v, 0.065, 1);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2 + 0.3; S.add(strand([[Math.sin(a) * 2, 0.06, Math.cos(a) * 2, 0.1, 0.2], [Math.sin(a + 0.15) * 7, 0.06, Math.cos(a + 0.15) * 7, 0.22, 0.2], [Math.sin(a - 0.05) * 13, 0.06, Math.cos(a - 0.05) * 13, 0.32, 0.2], [Math.sin(a + 0.1) * 21, 0.06, Math.cos(a + 0.1) * 21, 0.02, 0.2]], 4), v, { glow: 1, ink: 0 }); }
  S.at(0, 0, -20, 0, () => { S.add(cyl(8, 9.5, 1.8, 7), o, { p: [0, 0.6, 0], flat: true }); for (const s of [1, -1]) for (let i = 0; i < 3; i++) S.add(strand([[s * (5 + i * 2.4), 0, -i * 1.2, 1.3 - i * 0.25], [s * (8.5 + i * 2.6), 7 - i, -i * 1.4, 0.95 - i * 0.15], [s * (7.5 + i * 2.6), 15 - i * 3, -i, 0.5], [s * (3.5 + i * 2.4), 20 - i * 4.4, 0, 0.03]], 5), i % 2 ? '#4a2652' : o, { flat: true }); S.hit(0, 0, 8.5, 14); for (const s of [1, -1]) S.hit(s * 9.5, -2, 2.4, 14); });
  ringOfStones(S, 28, 10, (x, z, a, i) => { S.at(x, 0, z, a, () => { const h = 3.4 + (i % 3) * 1.4; S.add(box(2.6, h, 0.9), '#5a3a62', { p: [0, h / 2 - 0.4, 0], r: [(i % 2 ? 0.2 : -0.14), 0, (i % 3 - 1) * 0.16], flat: true }); S.add(box(1.1, 0.16, 0.1), v, { p: [0, h * 0.62, -0.55], glow: 1, ink: 0 }); S.hit(0, 0, 1.4, h); }); }, PI, 0.7);
}
function gate(S) {
  const c = '#9aa0b8', d = '#5c6280', v = '#b9a0ff';
  disc(S, 0, 16, '#9497ac', 0.045); disc(S, 15.2, 16, d, 0.06); disc(S, 9, 9.4, v, 0.065, 0.7); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; S.add(box(0.9, 0.03, 0.9), v, { p: [Math.sin(a) * 12.4, 0.07, Math.cos(a) * 12.4], r: [0, a + PI / 4, 0], glow: 0.7, ink: 0 }); }
  S.at(0, 0, -20, 0, () => {
    S.add(box(30, 2.2, 9), d, { p: [0, 0.6, 0] }); S.add(box(27, 1, 7), c, { p: [0, 2, 0] }); for (let i = 0; i < 6; i++) S.add(box(10, 0.4, 0.9), '#c6c9d8', { p: [0, 2.2 - i * 0.4, 4 + i * 0.75], ink: 0.6 });
    S.add(new THREE.TorusGeometry(12, 1.5, 6, 40), c, { p: [0, 14.6, 0], flat: true }); S.add(torus(10.4, 0.28, 48, 5), v, { p: [0, 14.6, 0.5], glow: 0.7, ink: 0 }); S.add(torus(13.4, 0.35, 48, 5), d, { p: [0, 14.6, 0] });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; S.add(box(2, 3.6, 3.6), i % 4 ? d : '#e8b84a', { p: [Math.cos(a) * 12, 14.6 + Math.sin(a) * 12, 0], r: [0, 0, a], flat: true }); S.add(new THREE.OctahedronGeometry(0.5), v, { p: [Math.cos(a) * 12, 14.6 + Math.sin(a) * 12, 1.95], glow: 0.9, ink: 0 }); }
    for (const s of [1, -1]) { S.add(strand([[s * 14.5, 0, 0, 2.6], [s * 16.5, 9, 0, 1.9], [s * 15.6, 19, 0, 1.2], [s * 11.5, 28.5, 0, 0.05]], 6), d, { flat: true }); S.hit(s * 14, 0, 4.2, 26); }
    S.hitBox(0, 0, 28, 8, 3); 
  });
  ringOfStones(S, 30, 8, (x, z, a, i) => { S.at(x, 0, z, a, () => { S.add(cyl(1.1, 1.4, 9, 6), c, { p: [0, 4, 0], flat: true }); S.add(box(3, 0.8, 3), d, { p: [0, 8.6, 0] }); S.add(new THREE.OctahedronGeometry(0.95), v, { p: [0, 10.8, 0], s: [1, 1.6, 1], glow: 1 }); S.hit(0, 0, 1.6, 10); }); }, PI, 0.6);
}

// ---------------------------------------------------------------- lone decorations
export function wonders(scene, colliders, high) {
  const blockers = [], sites = [];
  const place = (x, z, r, fn) => { const S = new Site(x, z, colliders); fn(S); sites.push(S); blockers.push([x, z, r]); };
  const pavilion = (S, tile, wood, ry = 0) => S.at(0, 0, 0, ry, () => { S.add(cyl(5, 5.4, 1.4, 6), '#ece6fb', { p: [0, 0, 0], flat: true }); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; S.add(cyl(0.2, 0.22, 4.2, 7), wood, { p: [Math.sin(a) * 3.6, 2.7, Math.cos(a) * 3.6] }); S.hit(Math.sin(a) * 3.6, Math.cos(a) * 3.6, 0.35, 5); lantern(S, Math.sin(a) * 4.4, 4.1, Math.cos(a) * 4.4, 0.9); } roof(S, 10.4, 10.4, 3, 4.6, tile, 0.6, 1.2); S.at(0, 0, 0, 0, () => { S.add(cyl(1.4, 1.4, 1.8, 6), '#fbf6ff', { p: [0, 7.4, 0], flat: true }); roof(S, 5.6, 5.6, 2, 8, tile, 0.4, 0.8); }); S.add(ball(0.4, 7, 5), '#ffd98a', { p: [0, 10.4, 0], glow: 0.6 }); });
  for (const [x, z, r] of [[-120, 590, 0.4], [300, 560, 0], [-330, 760, 1], [420, 720, 0.6], [140, 820, 0.2], [-90, 860, 0]]) place(x, z, 8, (S) => pavilion(S, '#7f77d8', '#c75a86', r));
  place(700, -300, 8, (S) => pavilion(S, '#3f6f8a', '#a8402e')); place(560, -235, 7, (S) => pavilion(S, '#4c6b58', '#a8402e', 0.5));
  // giant ribs of a dead beast on the demon continent, and a horned skull
  place(-700, -300, 26, (S) => { for (let i = 0; i < 7; i++) for (const s of [1, -1]) { const z = i * 5 - 15, k = 1 - Math.abs(i - 3) * 0.1, y = S.ground(s * 7 * k, z); S.add(strand([[s * 7 * k, y - 1, z, 0.9], [s * 9 * k, y + 6 * k, z, 0.75], [s * 5.5 * k, y + 11.5 * k, z + 1, 0.5], [s * 0.6, y + 12.6 * k, z + 2, 0.06]], 6), '#e6cdb0', { flat: true }); S.hit(s * 7.6 * k, z, 1.1, 10); } });
  place(-470, -430, 16, (S) => { S.add(rock(6, 4, 1), '#e6cdb0', { p: [0, 3.4, 0], s: [1, 0.85, 1.2], flat: true }); S.add(box(5, 3, 5), '#d8bc9c', { p: [0, 1.4, 6] }); for (const s of [1, -1]) { S.add(ball(1.4, 8, 6), '#1c0a12', { p: [s * 2.5, 4.2, 5], ink: 0 }); S.add(ball(0.6, 7, 5), '#ff4a2e', { p: [s * 2.6, 4.2, 5.9], glow: 1, ink: 0 }); S.add(strand([[s * 4.4, 6, 0, 1.4], [s * 10, 8.5, 0, 1.1], [s * 12.5, 14, 2, 0.7], [s * 10.5, 18.5, 5, 0.04]], 6), '#4a2c30', { flat: true }); } S.hit(0, 1, 7, 8); });
  // ruined murim shrines and tally stones along the wasteland
  for (const [x, z, k] of [[395, -385, 0], [330, -330, 1], [500, -450, 2], [650, -440, 0], [180, -520, 1], [445, -210, 2]]) place(x, z, 9, (S) => { for (let i = 0; i < 5; i++) { const a = i * 1.26 + k, h = 2 + ((i * 3 + k) % 4) * 1.3, X = Math.sin(a) * 5, Z = Math.cos(a) * 5, y = S.ground(X, Z); S.add(cyl(0.6, 0.7, h, 7), '#c9b08a', { p: [X, y + h / 2 - 0.4, Z], r: [0, 0, (i - 2) * 0.05], flat: true }); S.hit(X, Z, 0.8, h); } S.add(box(3, 0.9, 3), '#b59a74', { p: [0, 0.2, 0], r: [0, k, 0] }); S.add(box(1.6, 3.4, 0.5), '#8a7358', { p: [0, 2.2, 0], r: [0.06, k, 0.05] }); S.hit(0, 0, 1.8, 3.6); });
  // dark arches
  for (const [x, z, r] of [[-215, 130, 0.4], [-90, 215, 1.8], [-260, 210, 1]]) place(x, z, 11, (S) => S.at(0, 0, 0, r, () => { S.add(strand([[-7, S.ground(-7, 0) - 1, 0, 1.6], [-6, 6, 0, 1.3], [0, 11, 0.5, 1.0], [6, 7.5, 0, 0.8], [8.5, 3.4, 0, 0.05]], 6), '#3a1c36', { flat: true }); S.add(strand([[-5.6, 6, 0.9, 0.12], [-1, 9.8, 1.1, 0.14], [4, 8.3, 0.7, 0.03]], 4), '#9b6bff', { glow: 1, ink: 0 }); S.hit(-7, 0, 1.9, 10); }));

  // merge into one mesh per continent group to keep draw calls low
  const groups = [sites.slice(0, 6), sites.slice(6, 8).concat(sites.slice(10, 16)), sites.slice(8, 10), sites.slice(16)];
  for (const G of groups) { const b = new Builder(); for (const S of G) for (const k of ['pos', 'nor', 'col', 'glow', 'sn']) { const from = S.b[k], to = b[k]; for (let i = 0; i < from.length; i++) to.push(from[i]); } const g = b.build(), m = new THREE.Mesh(g, MAT.solid); m.castShadow = m.receiveShadow = high; scene.add(m); if (high) scene.add(new THREE.Mesh(g, MAT.inkSolid)); }
  return blockers;
}

// floating islands over the heavenly continent, three bobbing clusters
export function floatingIslands(scene, high) {
  const rnd = mulberry(77), groups = [];
  const spots = [[-60, 600, 62, 20], [190, 640, 74, 24], [20, 770, 90, 28], [330, 660, 58, 17], [-230, 700, 70, 22], [-380, 790, 60, 18], [430, 800, 82, 24], [120, 540, 80, 15], [-140, 810, 52, 13], [560, 640, 66, 18], [250, 860, 60, 16], [-10, 690, 128, 34]];
  for (let c = 0; c < 3; c++) {
    const S = new Site(0, 0, []); S.b = new Builder(); S.y = 0; S.frames = [[0, 0, 0]];
    spots.forEach(([x, z, h, r], i) => { if (i % 3 !== c) return; S.at(x, h, z, rnd() * 6, () => {
      S.add(cyl(r, r * 0.82, r * 0.16, 11), '#bfaaf0', { p: [0, -r * 0.08, 0], flat: true, tint: (a, y) => (y > h - 0.05 ? '#c4b2f2' : '#9c8ed6') });
      S.add(new THREE.ConeGeometry(r * 0.84, r * 1.25, 9, 3), '#b7aed0', { p: [0, -r * 0.78, 0], r: [PI, 0, 0], flat: true, tint: (a, y) => (Math.floor(y * 0.35) % 2 ? '#a79dc6' : '#cfc7e6') });
      for (let k = 0; k < 4; k++) { const a = rnd() * 6.28, q = r * (0.3 + rnd() * 0.4); S.add(cone(r * 0.16, r * 0.8, 6), '#a79dc6', { p: [Math.sin(a) * q, -r * 0.6, Math.cos(a) * q], r: [PI, 0, 0], flat: true }); }
      for (let k = 0; k < 4; k++) { const a = k * 1.6 + rnd(), q = r * 0.62, X = Math.sin(a) * q, Z = Math.cos(a) * q, s = r * 0.1; S.add(cyl(s * 0.15, s * 0.25, s * 2, 5), '#5a3a4a', { p: [X, s, Z] }); S.add(new THREE.IcosahedronGeometry(s * 1.7, 1), '#f29ac4', { p: [X, s * 2.8, Z], s: [1, 0.7, 1], tint: (p, y) => (y > h + s * 3 ? '#ffd3e6' : '#f29ac4') }); }
      if (r > 19) { const w = r * 0.42; S.add(box(w, 4, w * 0.8), '#fbf6ff', { p: [0, 2, 0] }); roof(S, w * 1.6, w * 1.4, 3, 4, '#7f77d8', w * 0.5, 1.2); S.add(box(w * 0.5, 2.6, w * 0.4), '#fbf6ff', { p: [0, 7, 0] }); roof(S, w * 1.0, w * 0.9, 2.4, 8, '#7f77d8', w * 0.3, 0.9); }
      S.add(strand([[r * 0.86, 0.2, 0, r * 0.07, 0.4], [r * 1.0, -r * 0.3, 0, r * 0.09, 0.4], [r * 1.02, -r * 1.0, 0, r * 0.07, 0.4], [r * 1.02, -r * 1.9, 0, r * 0.01, 0.4]], 5), '#e6f3ff', { glow: 0.55, ink: 0 });
    }); });
    const g = S.b.build(), G = new THREE.Group(); G.add(new THREE.Mesh(g, MAT.solid)); if (high) G.add(new THREE.Mesh(g, MAT.inkSolid)); scene.add(G); groups.push(G);
  }
  return { update(t) { for (let i = 0; i < 3; i++) groups[i].position.y = Math.sin(t * 0.32 + i * 2.1) * 1.8; } };
}

// ---------------------------------------------------------------- energy
const FX_VS = 'varying vec2 vUv; varying float vD; varying float vN; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; vN = abs(normalize(normalMatrix*normal).z); gl_Position = projectionMatrix*mv; }';
const FX_END = '\n#include <colorspace_fragment>\n}';
function energy(geo, frag, uniforms, side = THREE.DoubleSide) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uTime: SHARED.uTime, ...uniforms }, vertexShader: FX_VS, fragmentShader: `uniform float uTime, uK; uniform vec3 uColor; varying vec2 vUv; varying float vD, vN;\nvoid main(){ ${frag}${FX_END}`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side }));
  m.renderOrder = 3; return m;
}
function pillar(scene, x, y, z, color, power) {
  const uK = { value: 1 }, uColor = { value: new THREE.Color(color) };
  const m = energy(new THREE.CylinderGeometry(4.4, 3.2, 460, 20, 1, true).translate(0, 230, 0), `
    float a = vUv.x*6.2832, h = vUv.y*460.;
    float w = sin(a*3.+h*.06-uTime*2.6)*.5+sin(a*2.-h*.11-uTime*4.1)*.35+sin(a*5.+h*.03-uTime*1.7)*.25;
    float core = smoothstep(.45,1.,vN); float band = smoothstep(.1,.75,w+.35);
    float heart = smoothstep(.86,1.,vN + w*.05);
    float al = (core*.5 + band*.35*smoothstep(0.,.6,vN) + heart*.3)*pow(1.-vUv.y,.8)*uK;
    vec3 deep = uColor*uColor*.55 + uColor*.45; // saturate so the hue survives a bright sky
    gl_FragColor = vec4(mix(deep*1.15, uColor*.6+.5, heart*.85), min(al,1.));`, { uK, uColor });
  m.material.blending = THREE.NormalBlending;
  m.position.set(x, y, z); scene.add(m);
  return { m, uK, uColor, power, k: 1, target: 1, tint: new THREE.Color(color) };
}

const BUILD = { village, sect, tomb_earth: tombEarth, tomb_storm: tombStorm, tomb_demon: tombDemon, tomb_light: tombLight, tomb_void: tombVoid, gate };
const PILLAR_AT = { tomb_earth: [0, 16, -26], tomb_storm: [0, 34, -23], tomb_demon: [0, 16.5, -21], tomb_light: [0, 17, -31.5], tomb_void: [0, 27, -20] };

export function createLandmarks(scene, colliders, high) {
  FINE = high;
  const pillars = {}, sites = {};
  for (const l of LANDMARKS) {
    const S = new Site(l.pos[0], l.pos[1], colliders); BUILD[l.id](S); S.finish(scene, high); sites[l.id] = S;
    if (l.power) { const [x, y, z] = PILLAR_AT[l.id]; pillars[l.power] = pillar(scene, S.x + x, S.y + y, S.z + z, POWERS[l.power].color, l.power); }
  }
  const mesh = (b, mat = MAT.solid, ink = true) => { const g = b.build(), G = new THREE.Group(); G.add(new THREE.Mesh(g, mat)); if (ink) G.add(new THREE.Mesh(g, MAT.inkSolid)); scene.add(G); return G; };
  const orbit = (id, x, y, z, col, edge, n, R, spread) => { const b = new Builder(), rnd = mulberry(n * 7); for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + rnd() * 0.3, r = R * (0.85 + rnd() * 0.4); b.add(rock(0.8 + rnd() * 1.5, i, 0), i % 3 ? col : edge, { p: [Math.sin(a) * r, (rnd() - 0.5) * spread, Math.cos(a) * r], r: [rnd() * 3, rnd() * 3, 0], flat: true }); } const G = mesh(b); G.position.set(sites[id].x + x, sites[id].y + y, sites[id].z + z); return G; };
  const stormRocks = orbit('tomb_storm', 0, 24, -23, '#a9bccd', '#6f82a0', 18, 11, 16), voidRocks = orbit('tomb_void', 0, 13, -20, '#4a2652', '#6d3f86', 16, 13, 14);

  // tornado wall round the storm spire
  const windK = { value: 1 };
  const wind = energy(new THREE.CylinderGeometry(19, 9, 46, 28, 1, true), `float a = vUv.x*6.2832; float s = sin(a*2.+vUv.y*34.-uTime*3.4)*.6+sin(a*3.+vUv.y*61.-uTime*5.)*.4; float l = smoothstep(.72,.8,s); gl_FragColor = vec4(uColor, l*.6*smoothstep(0.,.2,vUv.y)*smoothstep(1.,.55,vUv.y)*uK);`, { uK: windK, uColor: { value: new THREE.Color('#9ff0e6') } }); wind.material.blending = THREE.NormalBlending;
  wind.position.set(sites.tomb_storm.x, sites.tomb_storm.y + 23, sites.tomb_storm.z - 23); scene.add(wind);

  // crystal prison: dark figure inside a translucent faceted crystal
  const D = sites.tomb_demon, prison = new THREE.Group(); prison.position.set(D.x, D.y + 2, D.z - 21); scene.add(prison);
  const fig = new Builder(); fig.add(strand([[0, 1.2, 0, 1.5], [0, 4, 0, 0.75], [0, 5.6, 0, 0.85], [0, 6.6, 0, 0.3]], 8), '#2a0714'); fig.add(ball(0.62, 9, 7), '#e9b7a8', { p: [0, 7.2, 0] }); fig.add(ball(0.72, 9, 7), '#14060c', { p: [0, 7.35, -0.16] });
  for (const s of [1, -1]) { fig.add(strand([[s * 0.4, 7.6, 0, 0.17], [s * 1.0, 8.1, 0, 0.14], [s * 1.0, 9.1, 0.1, 0.02]], 5), '#5a1020'); fig.add(strand([[s * 0.8, 5.9, 0, 0.26], [s * 1.5, 7.2, 0.1, 0.2], [s * 1.1, 8.9, 0.2, 0.12]], 6), '#e9b7a8'); fig.add(strand([[s * 0.35, 7.6, -0.4, 0.4], [s * 0.9, 5.4, -0.6, 0.42], [s * 1.3, 2.4, -0.4, 0.05]], 5), '#14060c'); fig.add(ball(0.09, 5, 4), '#ff3a4a', { p: [s * 0.22, 7.2, 0.58], glow: 1, ink: 0 }); }
  prison.add(new THREE.Mesh(fig.build(), MAT.solid));
  const cry = new THREE.CylinderGeometry(3.4, 4.4, 8, 6, 1).translate(0, 5, 0).toNonIndexed(), tip = new THREE.ConeGeometry(3.4, 5.4, 6, 1).translate(0, 11.7, 0).toNonIndexed(); cry.computeVertexNormals(); tip.computeVertexNormals();
  const cryMat = new THREE.MeshToonMaterial({ color: '#ff4a6e', emissive: '#a3122f', emissiveIntensity: 0.75, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, gradientMap: MAT.solid.gradientMap });
  const shell = new THREE.Group(); for (const g of [cry, tip]) { const m = new THREE.Mesh(g, cryMat); m.renderOrder = 2; shell.add(m); } prison.add(shell);
  const edges = new Builder(); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, a2 = ((i + 1) / 6) * PI * 2, p = (q, r, y) => [Math.sin(q) * r, y, Math.cos(q) * r]; for (const [f, t] of [[p(a, 4.4, 1), p(a, 3.4, 9)], [p(a, 3.4, 9), [0, 14.4, 0]], [p(a, 3.4, 9), p(a2, 3.4, 9)]]) edges.add(strand([[...f, 0.09], [...t, 0.09]], 4), '#ffc2cc', { glow: 1, ink: 0 }); edges.add(cone(0.9, 3.6 + (i % 3), 5), '#d1345b', { p: [Math.sin(a + 0.4) * 5, 1, Math.cos(a + 0.4) * 5], r: [Math.cos(a + 0.4) * 0.5, 0, -Math.sin(a + 0.4) * 0.5], flat: true, glow: 0.4 }); }
  shell.add(new THREE.Mesh(edges.build(), MAT.solid));
  const chains = mesh(D.chains);

  // the void rift: a jagged tear seen from any side
  const V = sites.tomb_void, riftK = { value: 1 }, rift = energy(new THREE.PlaneGeometry(13, 27), `
    vec2 p = vUv*2.-1.; float e = sin(p.y*9.+uTime*.7)*.07+sin(p.y*23.-uTime*1.9)*.045+sin(p.y*47.)*.03; float w = pow(max(0.,1.-abs(p.y)),.75)*.5*uK;
    float d = abs(p.x+e*1.4)-w; float edge = smoothstep(.16,.0,abs(d)); float in1 = smoothstep(.03,-.03,d);
    float r = length(p*vec2(1.6,1.)); float a = atan(p.y,p.x*1.6); float sw = .5+.5*sin(a*3.+r*11.-uTime*2.2); float st = step(.985, fract(sin(dot(floor(p*vec2(60.,130.)),vec2(12.9,78.2)))*43758.5));
    vec3 c = in1*(vec3(.05,.01,.12)+uColor*.55*sw*sw+vec3(1.,.5,.95)*pow(sw,8.)*.5+st) + edge*(uColor*1.4+.35); float halo = smoothstep(.75,0.,d)*.28*(1.-in1)*pow(max(0.,1.-abs(p.y)),.5);
    gl_FragColor = vec4(c + uColor*halo, max(max(in1*.96, edge), halo*2.));`, { uK: riftK, uColor: { value: new THREE.Color('#8f4bff') } });
  rift.material.blending = THREE.NormalBlending; rift.position.set(V.x, V.y + 14.5, V.z - 20); scene.add(rift);

  // portal disc
  const Gt = sites.gate, gateK = { value: 0 }, portal = energy(new THREE.CircleGeometry(10.6, 48), `
    vec2 p = vUv*2.-1.; float r = length(p), a = atan(p.y,p.x); float s = .5+.5*sin(a*4.+log(r+.05)*7.+uTime*2.4), s2 = .5+.5*sin(a*2.-log(r+.05)*11.-uTime*1.3);
    vec3 live = mix(vec3(.16,.05,.5), vec3(1.,.45,.85), s*s2) + vec3(1.,.9,1.)*exp(-r*r*9.)*1.1 + vec3(.6,.75,1.)*pow(s,6.)*.7;
    vec3 off = vec3(.02,.02,.06)+vec3(.12,.13,.3)*pow(s2,3.)*.3; float open = smoothstep(uK*1.15, uK*1.15-.15, r);
    gl_FragColor = vec4(mix(off, live, open), mix(.88, .97, open)*smoothstep(1.,.97,r));`, { uK: gateK, uColor: { value: new THREE.Color('#c79bff') } });
  portal.material.blending = THREE.NormalBlending; portal.position.set(Gt.x, Gt.y + 14.6, Gt.z - 20); scene.add(portal);
  const gatePillar = pillar(scene, Gt.x, Gt.y + 26, Gt.z - 20, '#d6b0ff', 'gate'); gatePillar.k = gatePillar.target = 0;
  const P = [...Object.values(pillars), gatePillar], calm = new THREE.Color('#fff4d6');
  let open = 0;
  const cleared = {}, siteList = Object.values(sites);
  return {
    sites,
    setGateOpen(v) { open = v ? 1 : 0; gatePillar.target = open; },
    setTombCleared(id) { const p = pillars[id]; if (!p) return; cleared[id] = true; p.target = 0.3; if (id === 'demon') p.m.position.y = D.y + 2; p.tint.set(POWERS[id].color).lerp(calm, 0.6); },
    update(dt, t, pos) {
      for (let i = 0; i < siteList.length; i++) { const s = siteList[i], d = Math.hypot(pos.x - s.x, pos.z - s.z); s.ink.visible = d < (high ? 260 : 85); s.mesh.visible = d < (high ? 1250 : 560); }
      for (let i = 0; i < P.length; i++) { const p = P[i], a = 1 - Math.exp(-dt * 1.6); p.k += (p.target - p.k) * a; p.uK.value = p.k; p.uColor.value.lerp(p.tint, a); const w = p === gatePillar ? 0.8 + p.k * 0.8 : 0.35 + p.k * 0.65, far = 1 + Math.min(1.6, Math.hypot(pos.x - p.m.position.x, pos.z - p.m.position.z) / 520); p.m.scale.set(w * far, 1, w * far); p.m.visible = p.k > 0.02; }
      stormRocks.rotation.y = t * 0.35; voidRocks.rotation.y = -t * 0.16; voidRocks.position.y = V.y + 13 + Math.sin(t * 0.6) * 0.8;
      wind.rotation.y = -t * 0.8; windK.value += ((cleared.storm ? 0.0 : 1) - windK.value) * Math.min(1, dt); wind.visible = windK.value > 0.02;
      riftK.value += ((cleared.void ? 0.28 : 1) - riftK.value) * Math.min(1, dt); rift.rotation.y = Math.atan2(pos.x - rift.position.x, pos.z - rift.position.z) * 0.6;
      const s = shell.scale.x + ((cleared.demon ? 0.001 : 1) - shell.scale.x) * Math.min(1, dt * 2.5); shell.scale.setScalar(s); shell.visible = s > 0.02; prison.children[0].visible = chains.visible = !cleared.demon; prison.children[0].position.y = Math.sin(t * 0.8) * 0.15;
      gateK.value += (open - gateK.value) * Math.min(1, dt * 0.9);
    },
  };
}
