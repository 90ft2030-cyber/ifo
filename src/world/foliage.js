// Trees and rocks (instanced, two detail levels), shader grass, and drifting particles.
import * as THREE from 'three';
import { LANDMARKS } from '../data/lore.js';
import { HALF, SIDE, GRID, CELL, continentAt, fbm, heightAt, regionWeights, roadDistance, shoreAt } from './terrain.js';
import { Builder, SHARED, cone, cyl, inkMaterial, mulberry, rock, shade, strand, toonMaterial } from './toon.js';

const PI = Math.PI;
// ---- species: make(builder, near) ----
function crown(b, near, blobs, col, hi) {
  for (const [x, y, z, r, sy] of blobs) b.add(near ? new THREE.IcosahedronGeometry(r, 1) : new THREE.IcosahedronGeometry(r, 0), col, { p: [x, y, z], s: [1, sy || 0.75, 1], flat: !near, tint: (a, h) => (h > y + r * 0.18 ? hi : h < y - r * 0.35 ? shade(col, -0.3) : col) });
}
const SPECIES = {
  snowpine: { r: 0.5, h: 7, make(b, near) {
    b.add(cyl(0.16, 0.3, 2.2, near ? 7 : 4), '#5a4238', { p: [0, 1, 0] });
    for (let i = 0; i < (near ? 5 : 3); i++) { const t = i / (near ? 5 : 3), y = 1.7 + t * 5, r = 2.1 * (1 - t * 0.8); b.add(cone(r, near ? 2.1 : 3, near ? 9 : 5), '#2f6b5c', { p: [0, y + 0.7, 0], r: [0, i, 0], tint: (x, h, z) => (h > y + 0.3 && Math.sin(x * 5 + z * 3) > -0.7 ? '#f4f8ff' : '#2f6b5c') }); }
  } },
  cloudpine: { r: 0.55, h: 7, make(b, near) {
    b.add(strand([[0, -0.3, 0, 0.36], [0.35, 1.6, 0.1, 0.27], [-0.25, 3.4, 0, 0.22], [0.35, 5.0, -0.1, 0.15], [0.1, 6.3, 0, 0.07]], near ? 7 : 4), '#7a4a38');
    if (near) for (const [x, y, z] of [[1.7, 3.1, 0.4], [-1.8, 4.2, -0.3], [1.3, 5.3, -0.6]]) b.add(strand([[0, y - 0.7, 0, 0.11], [x * 0.6, y - 0.3, z * 0.6, 0.08], [x, y, z, 0.04]], 4), '#7a4a38');
    crown(b, near, [[1.8, 3.3, 0.4, 1.35, 0.42], [-1.9, 4.4, -0.3, 1.45, 0.4], [1.3, 5.6, -0.6, 1.2, 0.42], [-0.1, 6.6, 0, 1.35, 0.45], [-0.5, 3.1, 1.5, 0.95, 0.4]], '#3d7f5a', '#6fb070');
  } },
  maple: { r: 0.45, h: 5, make(b, near) {
    b.add(strand([[0, -0.3, 0, 0.32], [0.1, 1.4, 0, 0.23], [-0.1, 2.8, 0.05, 0.16], [0, 4, 0, 0.08]], near ? 7 : 4), '#6a4a3a');
    crown(b, near, [[0, 4.5, 0, 1.7], [1.3, 3.6, 0.4, 1.2], [-1.2, 3.7, -0.3, 1.25], [0.1, 3.5, -1.3, 1.1], [-0.2, 3.4, 1.3, 1.05]], '#6fa644', '#a9cf5c');
  } },
  bamboo: { r: 0.7, h: 8, make(b, near) {
    const n = near ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = 0.2 + (i % 3) * 0.32, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 6.5 + ((i * 7) % 5) * 0.55, lx = Math.cos(a) * 0.9, lz = Math.sin(a) * 0.9;
      b.add(strand([[x, -0.2, z, 0.075], [x + lx * 0.2, h * 0.5, z + lz * 0.2, 0.07], [x + lx, h, z + lz, 0.03]], near ? 6 : 3), '#8fb84c', { ink: 0.3, tint: (q, y) => (near && Math.floor(y * 1.6) % 2 ? '#a5cb5e' : '#86ad45') });
      for (let k = 0; k < (near ? 5 : 2); k++) { const t = 0.55 + (k / (near ? 5 : 2)) * 0.45, c = a + k * 1.9; b.add(cone(0.42, 1.5, 3), k % 2 ? '#79b04a' : '#9ccc5c', { p: [x + lx * t * t + Math.cos(c) * 0.45, h * t, z + lz * t * t + Math.sin(c) * 0.45], r: [Math.sin(c) * 1.9, 0, -Math.cos(c) * 1.9], s: [1, 1, 0.35], ink: 0.35 }); }
    }
  } },
  dry: { r: 0.35, h: 4, make(b, near) {
    const k = near ? 5 : 3;
    b.add(strand([[0, -0.3, 0, 0.27], [0.25, 1.1, 0, 0.18], [0, 2.3, 0.1, 0.1], [0.4, 3.3, 0, 0.02]], k), '#8a6648');
    for (const [y, x, z, l] of [[1.3, 1.4, 0.3, 1.2], [1.9, -1.3, 0.5, 1.1], [2.2, 0.6, -1.2, 0.9]]) { b.add(strand([[0.1, y, 0, 0.09], [x * 0.6, y + l * 0.5, z * 0.6, 0.06], [x, y + l, z, 0.01]], k), '#8a6648'); crown(b, false, [[x, y + l, z, 0.62, 0.45]], '#b8a24a', '#d8c266'); }
  } },
  boulder: { r: 1.1, h: 1.6, make(b, near) { b.add(rock(1.2, 3, near ? 1 : 0), '#b9a894', { p: [0, 0.45, 0], s: [1.1, 0.95, 1], flat: true }); if (near) b.add(rock(0.6, 8, 0), '#a39282', { p: [1.1, 0.2, 0.5], flat: true }); } },
  spire: { r: 1.5, h: 9, make(b, near) { // hoodoo of the western canyon
    const s = near ? 9 : 6; let y = -0.5;
    for (const [r, h, c] of [[1.7, 2.2, '#b05c34'], [1.25, 1.5, '#e0a062'], [1.45, 1.4, '#b8643a'], [0.95, 1.6, '#d98d54'], [1.6, 1.1, '#a8532f']]) { b.add(cyl(r * 0.92, r, h, s), c, { p: [Math.sin(y) * 0.12, y + h / 2, 0], flat: true }); y += h; }
  } },
  spike: { r: 1.0, h: 7, make(b, near) {
    for (const [x, z, r, h, a, c] of [[0, 0, 0.9, 7, 0.08, '#3a2230'], [0.9, 0.4, 0.55, 4.2, -0.35, '#4a2632'], [-0.8, 0.5, 0.5, 3.4, 0.45, '#3a2230'], [0.1, -0.9, 0.45, 2.8, 0.1, '#4a2632']]) b.add(cone(r, h, near ? 5 : 4), c, { p: [x, h / 2 - 0.5, z], r: [z * 0.3, x, a], flat: true, tint: (q, y) => (y > h * 0.62 ? '#8a2f3c' : c) });
    if (near) for (let i = 0; i < 3; i++) b.add(strand([[0.5 - i * 0.5, 0.0, 0.72, 0.07], [0.3 - i * 0.2, 1.1 + i * 0.3, 0.62, 0.05], [0.2 - i * 0.1, 2.2 + i * 0.4, 0.45, 0.01]], 4), '#ff5a28', { glow: 1, ink: 0 });
  } },
  ember: { r: 0.45, h: 5, make(b, near) {
    const k = near ? 5 : 3, c = '#2a1820';
    b.add(strand([[0, -0.3, 0, 0.36], [-0.3, 1.5, 0.1, 0.24], [0.2, 3, 0, 0.15], [-0.2, 4.8, 0, 0.02]], k), c);
    for (const [y, x, z, l] of [[1.6, 1.6, 0.3, 1.6], [2.3, -1.5, 0.4, 1.7], [2.8, 0.7, -1.2, 1.4], [3.2, 0.9, 0.9, 1.2]]) { b.add(strand([[0, y, 0, 0.12], [x * 0.7, y + l * 0.35, z, 0.07], [x, y + l, z, 0.01]], k), c); b.add(new THREE.OctahedronGeometry(near ? 0.24 : 0.32), '#ff7a30', { p: [x, y + l, z], glow: 1, ink: 0 }); }
  } },
  cherry: { r: 0.5, h: 6, make(b, near) {
    b.add(strand([[0, -0.3, 0, 0.38], [0.35, 1.3, 0.1, 0.28], [-0.1, 2.7, 0, 0.2], [0.3, 4, 0, 0.08]], near ? 7 : 4), '#5a3a4a');
    if (near) for (const [x, y, z] of [[1.9, 3.6, 0.3], [-1.9, 3.9, 0.2], [0.3, 3.6, 1.7]]) b.add(strand([[0, 2, 0, 0.14], [x * 0.6, y - 0.7, z * 0.6, 0.09], [x, y, z, 0.03]], 4), '#5a3a4a');
    crown(b, near, [[0.2, 5, 0, 1.75, 0.68], [2, 4.1, 0.3, 1.3, 0.62], [-2, 4.3, 0.1, 1.4, 0.62], [0.3, 4, 1.8, 1.2, 0.6], [0, 4.1, -1.7, 1.25, 0.6]], '#f29ac4', '#ffd3e6');
  } },
  silver: { r: 0.45, h: 8, make(b, near) {
    b.add(strand([[0, -0.3, 0, 0.3], [0.12, 2.6, 0, 0.2], [0, 5.2, 0, 0.12], [0.1, 7.4, 0, 0.03]], near ? 7 : 4), '#e9e6f8');
    crown(b, near, [[0, 6.8, 0, 1.15, 1.15], [0.5, 5.3, 0.4, 1.25, 0.9], [-0.6, 4.7, -0.3, 1.2, 0.9], [0.1, 4.1, 0.6, 0.95, 0.8]], '#b9b4ee', '#f3f1ff');
  } },
  dead: { r: 0.5, h: 6, make(b, near) {
    const k = near ? 6 : 3, c = '#4a2c3a';
    b.add(strand([[0, -0.4, 0, 0.45], [0.5, 1.3, 0.1, 0.3], [-0.2, 2.8, 0, 0.22], [0.6, 4.4, 0.1, 0.12], [0.2, 5.8, 0.2, 0.01]], k), c);
    for (const [y, x, z, l] of [[1.4, 2.0, 0.4, 1.3], [2.4, -2.1, 0.3, 1.2], [3.0, 0.4, -1.7, 1.5], [3.6, 1.8, 0.5, 1.0]]) { b.add(strand([[0.1, y, 0, 0.16], [x * 0.55, y + l * 0.15, z * 0.7, 0.1], [x * 0.85, y + l * 0.75, z, 0.05], [x * 1.15, y + l * 0.6, z * 1.3, 0.005]], k), c); if (near) b.add(strand([[x * 0.55, y + l * 0.15, z * 0.7, 0.07], [x * 0.7, y - 0.25, z * 1.4, 0.004]], 4), c); }
  } },
  shard: { r: 0.8, h: 4, make(b, near) {
    for (const [x, z, r, h, a] of [[0, 0, 0.5, 4, 0.1], [0.7, 0.2, 0.32, 2.4, -0.45], [-0.6, 0.4, 0.3, 2.1, 0.5]]) b.add(new THREE.CylinderGeometry(0, r, h, near ? 6 : 4, 1), '#7a4fe0', { p: [x, h / 2 - 0.4, z], r: [0, x, a], flat: true, glow: 0.55, tint: (q, y) => (y > h * 0.5 ? '#c7a6ff' : '#6a3fd0') });
    if (near) b.add(rock(0.8, 4, 0), '#3a2038', { p: [0, 0, 0], s: [1.4, 0.5, 1.2], flat: true });
  } },
};
// Landmarks of a region's style. They stand where a boulder or a dry tree would, with the same footprint.
Object.assign(SPECIES, {
  ice: { r: 1.1, h: 3.6, make(b, near) {
    for (const [x, z, r, h, a] of [[0, 0, 0.62, 4.1, 0.1], [0.75, 0.25, 0.4, 2.7, -0.42], [-0.7, 0.3, 0.42, 2.4, 0.48], ...(near ? [[0.1, -0.75, 0.34, 1.9, 0.12], [-0.2, 0.85, 0.28, 1.4, -0.1]] : [])]) {
      const up = h * 0.72, t = (q, y) => (y > h * 0.62 ? '#f2fbff' : y > h * 0.25 ? '#a5dcf6' : '#5fa6dc');
      b.add(cyl(r * 0.82, r, up, near ? 6 : 4), '#a5dcf6', { p: [x - a * up * 0.5, up / 2 - 0.4, z], r: [z * 0.25, x, a], flat: true, glow: 0.22, tint: t });
      b.add(cone(r * 0.82, h * 0.34, near ? 6 : 4), '#f2fbff', { p: [x - a * (up + h * 0.17), up + h * 0.17 - 0.4, z + z * 0.25 * h * 0.45], r: [z * 0.25, x, a], flat: true, glow: 0.3 });
    }
    b.add(rock(0.9, 5, 0), '#e8f2ff', { p: [0, 0, 0], s: [1.5, 0.45, 1.35], flat: true });
  } },
  lotus: { r: 1.1, h: 2.6, make(b, near) { // stone lotus holding a light
    b.add(cyl(0.5, 0.95, 0.7, near ? 10 : 6), '#d9d2f2', { p: [0, 0.15, 0] }); if (near) b.add(cyl(0.99, 1.02, 0.12, 10), '#e2b04a', { p: [0, 0.02, 0] });
    for (const [n, out, len, tilt, c] of [[near ? 8 : 5, 0.45, 1.5, 0.95, '#f3c4e2'], [near ? 6 : 4, 0.3, 1.65, 0.5, '#fbe3f2']]) for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + tilt; b.push(0, 0.5, 0, a); b.add(cone(0.42, len, near ? 6 : 4), c, { p: [0, Math.cos(tilt) * len * 0.5, out + Math.sin(tilt) * len * 0.5], r: [tilt, 0, 0], s: [1, 1, 0.3], tint: (q, y) => (y > 1.45 ? '#ffd98a' : c) }); b.pop();
    }
    b.add(new THREE.IcosahedronGeometry(0.34, near ? 1 : 0), '#ffe08a', { p: [0, 1.35, 0], glow: 0.9, ink: 0 });
  } },
  banner: { r: 0.35, h: 5, make(b, near) { // torn war banner left in the canyon
    b.add(cyl(0.06, 0.1, 5.4, near ? 6 : 4), '#5b3b28', { p: [0, 2.3, 0], r: [0, 0, 0.07] }); b.add(cyl(0.045, 0.045, 1.5, 4), '#5b3b28', { p: [0.42, 4.45, 0], r: [0, 0, PI / 2] });
    const g = new THREE.PlaneGeometry(1.15, 2.9, near ? 4 : 1, near ? 7 : 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), low = (1.45 - y) / 2.9; p.setXYZ(i, x, y + (low > 0.95 ? Math.abs(Math.sin(x * 9)) * 0.75 : 0), Math.sin(x * 3 + y * 2.1) * 0.16 * low); }
    g.computeVertexNormals(); b.add(g, '#a8362a', { p: [0.5, 2.98, 0.02], tint: (x, y) => (y > 4.15 || Math.hypot(x - 0.5, (y - 3.3)) < 0.3 ? '#e0a84a' : y < 2.2 ? '#7d2a24' : '#a8362a') });
    if (near) for (let i = 0; i < 3; i++) b.add(rock(0.32, i + 2, 0), '#b9a894', { p: [Math.cos(i * 2.1) * 0.35, 0, Math.sin(i * 2.1) * 0.35], flat: true });
  } },
});
const NAMES = Object.keys(SPECIES);

export function scatter(blockers, colliders) {
  const lists = Object.fromEntries(NAMES.map((n) => [n, []])), rnd = mulberry(28016), rw = new Float32Array(4), step = 12.5;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  for (let gz = -980; gz < 1000; gz += step) for (let gx = -980; gx < 980; gx += step) {
    const x = gx + rnd() * step, z = gz + rnd() * step, r1 = rnd(), r2 = rnd(), r3 = rnd(), sh = shoreAt(x, z);
    if (sh < 9) continue;
    const land = continentAt(x, z); if (!land) continue;
    const h = heightAt(x, z), sl = Math.hypot(heightAt(x + 2, z) - heightAt(x - 2, z), heightAt(x, z + 2) - heightAt(x, z - 2)) / 4;
    if (sl > 0.75) continue;
    if (land === 'wasteland' && roadDistance(x, z) < 7.5) continue;
    let ok = true;
    for (const l of LANDMARKS) if (Math.hypot(x - l.pos[0], z - l.pos[1]) < l.radius + 5) { ok = false; break; }
    if (ok) for (const b of blockers) if (Math.hypot(x - b[0], z - b[1]) < b[2]) { ok = false; break; }
    if (!ok) continue;
    const grove = fbm(x * 0.013 + 200, z * 0.013, 2); let kind = null;
    if (land === 'wasteland') {
      const w = regionWeights(x, z, rw), pick = r3 < w[0] ? 0 : r3 < w[0] + w[1] ? 1 : r3 < w[0] + w[1] + w[2] ? 2 : 3;
      if (pick === 0) kind = r1 < smoothP(grove, 0.4, 0.62) * 0.62 ? 'snowpine' : r1 > 0.955 ? 'boulder' : null;
      else if (pick === 1) kind = r1 < smoothP(grove, 0.3, 0.6) * 0.62 ? 'cloudpine' : r1 > 0.96 ? 'boulder' : null;
      else if (pick === 2) kind = r1 < smoothP(grove, 0.45, 0.62) * 0.8 ? 'bamboo' : r1 > 0.92 ? 'maple' : null;
      else kind = r1 < 0.07 ? 'spire' : r1 < 0.15 ? 'dry' : r1 > 0.93 ? 'boulder' : null;
      if (!kind && sh < 85 && r2 < 0.13) kind = pick === 0 ? 'snowpine' : 'maple';
    } else if (land === 'demon') kind = r1 < 0.12 + smoothP(grove, 0.5, 0.7) * 0.25 ? 'spike' : r1 > 0.88 ? 'ember' : null;
    else if (land === 'heavenly') kind = r1 < smoothP(grove, 0.42, 0.62) * 0.42 ? (r2 < 0.72 ? 'cherry' : 'silver') : r1 > 0.95 ? (r2 < 0.3 ? 'boulder' : 'silver') : null;
    else kind = r1 < 0.05 + smoothP(grove, 0.35, 0.6) * 0.3 ? 'dead' : r1 > 0.91 ? 'shard' : null;
    if (!kind) continue;
    if (kind === 'boulder' && land === 'heavenly') kind = 'lotus'; else if (kind === 'boulder' && land === 'wasteland' && h > 13 && regionWeights(x, z, rw)[0] > 0.55) kind = 'ice'; else if (kind === 'dry' && r2 < 0.4) kind = 'banner';
    let small = 1; if (kind === 'snowpine' && (r3 * 9) % 1 < 0.2) { kind = 'ice'; small = 0.46; } // a cluster no wider than the pine it replaces
    const S = SPECIES[kind], k = (0.75 + r2 * 0.65) * (kind === 'spike' ? 0.7 + r3 * 0.8 : small);
    m.compose(p.set(x, h - sl * S.r * k, z), q.setFromEuler(e.set((r1 - 0.5) * 0.1, r3 * 6.28, 0)), s.set(k, k * (0.9 + r3 * 0.25), k));
    c.setScalar(0.86 + r3 * 0.28); if (kind === 'maple' && r2 > 0.6) c.setRGB(1.6, 0.75, 0.55);
    lists[kind].push({ x, z, m: m.toArray(), c: [c.r, c.g, c.b] });
    colliders.push({ x, z, r: S.r * k, h: S.h * k });
  }
  return lists;
}
const smoothP = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const swayPatch = (mat) => {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    prev(s, r); s.uniforms.uTime = SHARED.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <project_vertex>', `
        #ifdef USE_INSTANCING
          float swK = max(0., position.y - 1.)*.012*uSway; float swP = uTime*1.4 + instanceMatrix[3].x*.21 + instanceMatrix[3].z*.17;
          transformed.x += sin(swP)*swK; transformed.z += cos(swP*.8)*swK*.7;
        #endif
        #include <project_vertex>`);
    s.uniforms.uSway = mat.userData.sway; s.vertexShader = s.vertexShader.replace('uniform float uTime;', 'uniform float uTime; uniform float uSway;');
  };
  return mat;
};
const RIGID = new Set(['boulder', 'spire', 'spike', 'shard', 'ice', 'lotus']);

export function createTrees(scene, lists, high) {
  const nearR = high ? 78 : 42, farR = high ? 460 : 230, sets = [];
  const mk = (sway) => { const u = { value: sway }; const a = toonMaterial({ side: THREE.DoubleSide }), b = inkMaterial(0.028); a.userData.sway = b.userData.sway = u; return [swayPatch(a), swayPatch(b)]; };
  const soft = mk(1), hard = mk(0);
  for (const n of NAMES) {
    const L = lists[n]; if (!L.length) continue;
    const geo = [true, false].map((near) => { const b = new Builder(); SPECIES[n].make(b, near); return b.build(); }), M = RIGID.has(n) ? hard : soft;
    const cap = Math.min(L.length, 400), near = new THREE.InstancedMesh(geo[0], M[0], cap), far = new THREE.InstancedMesh(geo[1], M[0], L.length), all = [near, far];
    near.castShadow = high;
    if (high) { const ink = new THREE.InstancedMesh(geo[0], M[1], cap); ink.instanceMatrix = near.instanceMatrix; all.push(ink); }
    for (const x of [near, far]) x.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(x.instanceMatrix.count * 3), 3);
    for (const x of all) { x.frustumCulled = false; x.count = 0; x.visible = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(x); }
    const data = new Float32Array(L.length * 21);
    L.forEach((t, i) => { data[i * 21] = t.x; data[i * 21 + 1] = t.z; data.set(t.m, i * 21 + 2); data.set(t.c, i * 21 + 18); });
    sets.push({ near, far, ink: all[2] || null, data, n: L.length, cap });
  }
  let lx = 1e9, lz = 1e9;
  const put = (mesh, i, D, o, k) => {
    const a = mesh.instanceMatrix.array, c = mesh.instanceColor.array, b = i * 16;
    for (let q = 0; q < 16; q++) a[b + q] = D[o + 2 + q];
    if (k < 1) for (let q = 0; q < 12; q++) a[b + q] *= k;
    c[i * 3] = D[o + 18]; c[i * 3 + 1] = D[o + 19]; c[i * 3 + 2] = D[o + 20];
  };
  return { update(px, pz) {
    if ((px - lx) * (px - lx) + (pz - lz) * (pz - lz) < 100) return;
    lx = px; lz = pz;
    for (let s = 0; s < sets.length; s++) {
      const S = sets[s], D = S.data; let a = 0, b = 0;
      for (let i = 0; i < S.n; i++) {
        const o = i * 21, dx = D[o] - px, dz = D[o + 1] - pz, d = Math.sqrt(dx * dx + dz * dz);
        if (d > farR) continue;
        if (d < nearR && a < S.cap) put(S.near, a++, D, o, 1); else put(S.far, b++, D, o, Math.min(1, (farR - d) / 50 + 0.05));
      }
      S.near.count = a; S.far.count = b; S.near.visible = a > 0; S.far.visible = b > 0;
      S.near.instanceMatrix.needsUpdate = S.far.instanceMatrix.needsUpdate = S.near.instanceColor.needsUpdate = S.far.instanceColor.needsUpdate = true;
      if (S.ink) { S.ink.count = a; S.ink.visible = a > 0; }
    }
  } };
}

// ---- grass: placed, coloured and planted entirely on the GPU ----
export function createGrass(scene, ground, sky, high) {
  const N = high ? 15000 : 4500, R = high ? 62 : 38, g = new THREE.InstancedBufferGeometry(), rnd = mulberry(7);
  const pos = [], tip = [];
  for (let i = 0; i < 4; i++) { const a = i * 1.7, w = 0.05, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, dx = Math.cos(a + 1.5) * w, dz = Math.sin(a + 1.5) * w, h = 0.75 + (i % 3) * 0.16, lx = Math.cos(a) * 0.3, lz = Math.sin(a) * 0.3; pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lx, h, z + lz); tip.push(0, 0, 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  const off = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) off[i] = rnd();
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: SHARED.uTime, uPlayer: SHARED.uPlayer, uHeight: { value: ground.heightTex }, uColor: { value: ground.colorTex }, uLit: sky.lit, uFog: { value: sky.fog.color }, uFlower: { value: new THREE.Color('#ffd84a') } },
    vertexShader: `
      precision highp sampler2D;
      attribute vec4 aOff; attribute float aTip; uniform float uTime; uniform vec3 uPlayer, uFlower; uniform sampler2D uHeight, uColor; varying vec3 vC; varying float vD;
      float H(ivec2 p){ return texelFetch(uHeight, clamp(p, ivec2(0), ivec2(${GRID})), 0).r; }
      float ground(vec2 w){ vec2 g = (w + ${HALF.toFixed(1)})/${CELL.toFixed(1)}; ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
        float b = H(i+ivec2(1,0)), c = H(i+ivec2(0,1));
        if (f.x+f.y <= 1.) { float a = H(i); return a + f.x*(b-a) + f.y*(c-a); }
        float e = H(i+ivec2(1,1)); return e + (1.-f.x)*(c-e) + (1.-f.y)*(b-e); }
      void main(){
        vec2 size = vec2(${(R * 2).toFixed(1)}), base = aOff.xy*size;
        vec2 w = base + floor((uPlayer.xz - base)/size + .5)*size;
        vec4 col = texture2D(uColor, ((w + ${HALF.toFixed(1)})/${CELL.toFixed(1)} + .5)/${SIDE.toFixed(1)});
        float d = distance(w, uPlayer.xz);
        float k = smoothstep(${R.toFixed(1)}, ${(R * 0.7).toFixed(1)}, d)*step(aOff.z*.92+.04, col.a);
        float flower = step(.93, aOff.w)*step(.5, col.a);
        float s = k*(.55 + aOff.z*.5 + aOff.w*.35); float an = aOff.w*50.; mat2 r = mat2(cos(an), sin(an), -sin(an), cos(an));
        vec3 p = position*s; p.xz = r*p.xz;
        float gust = sin(uTime*1.7 + w.x*.13 + w.y*.09) + .5*sin(uTime*3.3 + w.x*.31);
        p.x += gust*.1*aTip*s; p.z += gust*.06*aTip*s;
        vec2 away = w - uPlayer.xz; float near = smoothstep(1.1, .2, d); p.xz += normalize(away+.001)*near*.45*aTip; p.y *= 1.-near*.5;
        vec3 c = col.rgb*col.rgb; vec3 t = c*1.5 + vec3(.05,.07,.01); 
        vC = mix(c*.8, mix(t, uFlower, flower), aTip);
        vec4 mv = viewMatrix*vec4(w.x+p.x, ground(w)+p.y-.03, w.y+p.z, 1.); vD = -mv.z; gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `uniform vec3 uLit, uFog; varying vec3 vC; varying float vD; void main(){ gl_FragColor = vec4(mix(vC*uLit*1.05, uFog, smoothstep(60., 900., vD)), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
  const F = { heavenly: new THREE.Color('#ffffff'), demon: new THREE.Color('#ff5a30'), dark: new THREE.Color('#a070ff'), wasteland: new THREE.Color('#ffd84a') };
  return { update(dt, zone) { mat.uniforms.uFlower.value.lerp(F[zone] || F.wasteland, 1 - Math.exp(-dt * 2)); } };
}

// ---- drifting particles around the player: petals, embers, snow, dust, fireflies, void motes ----
export function createMotes(scene, high) {
  const N = high ? 650 : 220, g = new THREE.BufferGeometry(), rnd = mulberry(99), p = new Float32Array(N * 3), s = new Float32Array(N);
  for (let i = 0; i < N; i++) { p[i * 3] = rnd(); p[i * 3 + 1] = rnd(); p[i * 3 + 2] = rnd(); s[i] = rnd(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const D = (c, vx, vy, size, glow, k, sway) => ({ c: new THREE.Color(c), v: new THREE.Vector3(vx, vy, vx * 0.4), size, glow, k, sway });
  const Z = {
    heavenly: D('#ffb3d6', 1.1, -0.7, 0.2, 0, 1, 1.0), demon: D('#ff7a2e', 0.7, 1.5, 0.12, 1, 1, 0.7), snow: D('#ffffff', 2.6, -1.9, 0.15, 0, 1, 0.8),
    dark: D('#a274ff', 0.2, 0.5, 0.17, 1, 0.9, 1.2), wasteland: D('#f1cf8e', 3.2, 0.1, 0.09, 0, 0.6, 0.5), mist: D('#e4f3e2', 0.9, -0.35, 0.13, 0, 0.6, 1.0), none: D('#ffffff', 1.5, 0.1, 0.07, 0, 0.25, 0.5), firefly: D('#ffe27a', 0.15, 0.1, 0.13, 1, 0.8, 1.5),
  };
  const u = { uTime: SHARED.uTime, uPlayer: SHARED.uPlayer, uC: { value: new THREE.Color() }, uDrift: { value: new THREE.Vector3() }, uSize: { value: 0.1 }, uGlow: { value: 0 }, uK: { value: 0 }, uSway: { value: 1 }, uPx: { value: 500 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute float aS; uniform vec3 uPlayer, uDrift; uniform float uTime, uSize, uSway, uPx; varying float vA; varying float vS;
      void main(){ vec3 B = vec3(56.,26.,56.); vec3 q = position*B + uDrift*(.6+aS*.8);
        q += vec3(sin(uTime*.9+aS*40.), sin(uTime*.7+aS*70.)*.5, cos(uTime*.8+aS*55.))*uSway; vec3 c = uPlayer + vec3(0.,7.,0.);
        q = q + floor((c-q)/B+.5)*B; vec4 mv = viewMatrix*vec4(q,1.); vec3 e = abs(q-c)/B*2.;
        vA = smoothstep(1.,.7,max(e.x,max(e.y,e.z)))*smoothstep(1.,3.,-mv.z); vS = aS; gl_Position = projectionMatrix*mv; gl_PointSize = clamp(uSize*(.6+aS)*uPx/-mv.z*(.75+.25*sin(uTime*4.+aS*60.)), 1.5, 26.); }`,
    fragmentShader: `uniform vec3 uC; uniform float uK, uGlow, uTime; varying float vA, vS;
      void main(){ vec2 p = gl_PointCoord-.5; float a = uTime*1.5+vS*30.; p = mat2(cos(a),sin(a),-sin(a),cos(a))*p; p.y *= mix(1.7,1.,uGlow); float r = length(p)*2.;
        float s = mix(step(r,.85), exp(-r*r*4.)+step(r,.3), uGlow); gl_FragColor = vec4(uC*(1.+uGlow*.6), s*vA*uK*(.6+.4*sin(vS*90.+uTime*uGlow*3.)*uGlow));
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 4; scene.add(pts);
  const size = new THREE.Vector2();
  pts.onBeforeRender = (r, sc, cam) => { u.uPx.value = r.getDrawingBufferSize(size).y * cam.projectionMatrix.elements[5] * 0.5; };
  let shown = 'none';
  return { update(dt, zone, night) {
    if (zone === 'wasteland' && night > 0.5) zone = 'firefly';
    if (zone !== shown) { u.uK.value -= dt * 1.2; if (u.uK.value <= 0) { shown = zone; u.uK.value = 0; const z = Z[zone] || Z.none; u.uC.value.copy(z.c); u.uSize.value = z.size; u.uGlow.value = z.glow; u.uSway.value = z.sway; } } else u.uK.value = Math.min((Z[shown] || Z.none).k, u.uK.value + dt * 0.8);
    u.uDrift.value.addScaledVector((Z[shown] || Z.none).v, dt);
  } };
}
