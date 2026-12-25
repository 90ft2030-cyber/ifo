// Humanoid skeleton and its procedural animation. One geometry + one ink hull per character.
import * as THREE from 'three';
import { MAT } from './toon.js';

export const B = {
  root: 0, hips: 1, spine: 2, chest: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10,
  thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16, skF: 17, skB: 18, skL: 19, skR: 20,
  hair1: 21, hair2: 22, hair3: 23, cape1: 24, cape2: 25, weapon: 26, fly: 27,
  wL1: 28, wL2: 29, wR1: 30, wR2: 31, t1: 32, t2: 33, t3: 34, form: 35,
};
const COUNT = 36;
const PARENT = [-1, 0, 1, 2, 3, 3, 5, 6, 3, 8, 9, 1, 11, 12, 1, 14, 15, 1, 1, 1, 1, 4, 21, 22, 3, 24, 10, 0, 3, 28, 3, 30, 1, 32, 33, 4];
const YXZ = new Set([B.armL, B.armR, B.wL1, B.wL2, B.wR1, B.wR2]);

export const HUMAN = {
  hip: 0.98, thigh: 0.45, shin: 0.45, foot: 0.08, legX: 0.1, spine: 0.08, chest: 0.2, head: 0.3,
  shX: 0.2, shY: 0.23, upper: 0.29, fore: 0.27, hairY: 0.2, hairZ: -0.1, hairLen: 0.27,
};
export function boneOffsets(P) {
  const o = Array.from({ length: COUNT }, () => [0, 0, 0]);
  o[B.hips] = [0, P.hip, 0]; o[B.spine] = [0, P.spine, 0]; o[B.chest] = [0, P.chest, 0]; o[B.head] = [0, P.head, P.headZ || 0];
  o[B.armL] = [P.shX, P.shY, 0]; o[B.armR] = [-P.shX, P.shY, 0];
  o[B.foreL] = o[B.foreR] = [0, -P.upper, 0]; o[B.handL] = o[B.handR] = [0, -P.fore, 0];
  o[B.thighL] = [P.legX, -0.03, 0]; o[B.thighR] = [-P.legX, -0.03, 0];
  o[B.shinL] = o[B.shinR] = [0, -P.thigh, 0]; o[B.footL] = o[B.footR] = [0, -P.shin, 0];
  o[B.hair1] = [0, P.hairY, P.hairZ]; o[B.hair2] = [0, -P.hairLen, 0]; o[B.hair3] = [0, -P.hairLen, 0];
  o[B.cape1] = [0, P.shY + 0.02, -0.11]; o[B.cape2] = [0, P.capeLen ? -P.capeLen : -0.45, 0];
  o[B.weapon] = [0, -0.06, 0.02]; o[B.fly] = [0, 0, 0];
  o[B.wL1] = [0.08, P.shY - 0.06, -0.12]; o[B.wR1] = [-0.08, P.shY - 0.06, -0.12];
  o[B.wL2] = [P.wing || 0.7, 0, 0]; o[B.wR2] = [-(P.wing || 0.7), 0, 0];
  o[B.t1] = [0, 0, -0.1]; o[B.t2] = o[B.t3] = [0, 0, -0.42];
  return o;
}
export function boneOrigins(P) { // bind pose, all rotations zero
  const o = boneOffsets(P), w = [];
  for (let i = 0; i < COUNT; i++) {
    const v = new THREE.Vector3(...o[i]);
    if (PARENT[i] >= 0) v.add(w[PARENT[i]]);
    w.push(v);
  }
  return w;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// Shared soft blob under every character.
let blobGeo = null, blobMat = null;
export function makeBlob(radius) {
  if (!blobGeo) {
    blobGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
    const c = new Float32Array(blobGeo.attributes.position.count * 4);
    for (let i = 0; i < c.length / 4; i++) c[i * 4 + 3] = i === 0 ? 0.62 : 0;
    blobGeo.setAttribute('color', new THREE.BufferAttribute(c, 4));
    blobMat = new THREE.MeshBasicMaterial({ color: 0x0a0612, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  }
  const m = new THREE.Mesh(blobGeo, blobMat);
  m.scale.set(radius, 1, radius); m.position.y = 0.06; m.renderOrder = 1;
  return m;
}
export function skinned(geometry, skeleton, center, radius) {
  const body = new THREE.SkinnedMesh(geometry, MAT.body), ink = new THREE.SkinnedMesh(geometry, MAT.inkBody);
  const id = new THREE.Matrix4();
  for (const m of [body, ink]) { m.bind(skeleton, id); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, center, 0), radius); }
  body.castShadow = true;
  return { body, ink };
}

// Attack keys: spineX chestY armR(y x z) foreRx handRx armL(y x z) foreLx lunge drop hop rootY
const K = 14;
const key = (...a) => Float32Array.from(a);
const REST = key(0, 0, 0, -0.1, -0.16, -0.35, 0.95, 0, 0.05, 0.16, -0.3, 0, 0, 0);
const STYLES = {
  sword: [
    [key(-0.1, -0.85, -0.5, -2.7, -0.4, -0.9, 0.2, 0.3, -0.9, 0.3, -0.7, -0.25, 0.08, 0), key(0.28, 0.75, 0.5, -0.75, 0.2, -0.1, 1.25, -0.3, 0.7, 0.5, -0.5, 0.75, 0.16, 0), key(0.34, 1.05, 0.9, -0.35, 0.3, -0.15, 1.2, -0.3, 0.9, 0.5, -0.4, 0.8, 0.18, 0)],
    [key(0.05, 0.95, 1.25, -1.35, 0, -0.9, 0.9, 0.2, -0.3, 0.6, -0.9, -0.2, 0.14, 0), key(0.12, -0.8, -0.9, -1.5, 0, -0.05, 1.35, 0.5, 0.5, 0.9, -0.4, 0.7, 0.16, 0), key(0.1, -1.15, -1.5, -1.35, 0, -0.15, 1.3, 0.5, 0.6, 1.0, -0.4, 0.75, 0.16, 0)],
    [key(-0.4, -0.15, 0.15, -3.0, 0, -0.7, 0.1, -0.15, -2.9, 0, -0.7, -0.3, 0.0, 0.42), key(0.62, 0.1, 0.25, -0.95, 0, -0.05, 1.15, -0.25, -0.95, 0, -0.1, 0.95, 0.34, 0), key(0.7, 0.12, 0.25, -0.6, 0, -0.05, 1.05, -0.25, -0.65, 0, -0.1, 0.95, 0.38, 0)],
  ],
  claw: [
    [key(-0.15, -0.7, -0.9, -2.2, -0.5, -1.1, 0, 0, -0.4, 0.6, -1.2, -0.2, 0.12, 0), key(0.45, 0.8, 0.6, -1.1, 0, -0.1, 0.2, 0, 0.6, 0.5, -0.8, 0.9, 0.2, 0), key(0.5, 1.0, 0.9, -0.6, 0, -0.2, 0.2, 0, 0.7, 0.5, -0.7, 0.9, 0.2, 0)],
    [key(-0.1, 0.7, 0, -0.4, -0.6, -1.2, 0, 0.9, -2.2, 0.5, -1.1, -0.2, 0.12, 0), key(0.45, -0.8, 0, 0.6, -0.5, -0.8, 0, -0.6, -1.1, 0, -0.1, 0.9, 0.2, 0), key(0.5, -1.0, 0, 0.7, -0.5, -0.7, 0, -0.9, -0.6, 0, -0.2, 0.9, 0.2, 0)],
    [key(-0.45, 0, -0.5, -2.8, -0.5, -0.7, 0, 0.5, -2.8, 0.5, -0.7, -0.2, 0, 0.5), key(0.65, 0, 0.3, -0.9, 0, -0.1, 0, -0.3, -0.9, 0, -0.1, 0.8, 0.35, 0), key(0.7, 0, 0.4, -0.5, 0, -0.1, 0, -0.4, -0.5, 0, -0.1, 0.8, 0.38, 0)],
  ],
  slam: [
    [key(-0.35, -0.3, -0.2, -2.9, -0.2, -0.4, 0, 0.2, -2.9, 0.2, -0.4, -0.1, 0, 0.1), key(0.75, 0.05, 0.2, -1.0, 0, 0, 0, -0.2, -1.0, 0, 0, 0.5, 0.3, 0), key(0.8, 0.05, 0.2, -0.85, 0, 0, 0, -0.2, -0.85, 0, 0, 0.5, 0.34, 0)],
    [key(-0.05, -0.9, -1.4, -1.3, 0, -0.5, 0, 0.2, 0.3, 0.4, -0.6, -0.1, 0.1, 0), key(0.3, 0.9, 0.9, -1.3, 0, 0, 0, 0, 0.6, 0.6, -0.4, 0.6, 0.16, 0), key(0.3, 1.2, 1.3, -1.1, 0, 0, 0, 0, 0.7, 0.6, -0.4, 0.6, 0.16, 0)],
    [key(-0.4, 0, -0.4, -3.0, -0.3, -0.3, 0, 0.4, -3.0, 0.3, -0.3, -0.1, 0, 0.6), key(0.85, 0, 0.1, -1.1, 0, 0, 0, -0.1, -1.1, 0, 0, 0.4, 0.4, 0), key(0.9, 0, 0.1, -0.95, 0, 0, 0, -0.1, -0.95, 0, 0, 0.4, 0.44, 0)],
  ],
  scythe: [
    [key(-0.05, -1.2, -1.1, -1.5, 0, -0.5, 0.9, -1.0, -1.3, 0, -0.8, -0.2, 0.05, 0), key(0.3, 0.9, 0.7, -1.4, 0, -0.1, 1.35, 0.5, -1.2, 0, -0.5, 0.6, 0.1, 0), key(0.3, 1.4, 1.3, -1.2, 0, -0.2, 1.3, 0.8, -1.1, 0, -0.5, 0.6, 0.1, 0)],
    [key(-0.05, 1.1, 1.3, -1.4, 0, -0.5, 0.9, 0.9, -1.2, 0, -0.8, -0.2, 0.05, 0), key(0.3, -0.9, -0.8, -1.5, 0, -0.1, 1.35, -0.5, -1.3, 0, -0.5, 0.6, 0.1, 0), key(0.3, -1.4, -1.4, -1.3, 0, -0.2, 1.3, -0.8, -1.2, 0, -0.5, 0.6, 0.1, 0)],
    [key(-0.5, -0.2, 0.2, -3.0, 0, -0.5, 0.2, -0.2, -2.8, 0, -0.5, -0.3, 0, 0.7), key(0.7, 0.1, 0.2, -1.0, 0, -0.05, 1.2, -0.3, -1.0, 0, -0.1, 0.8, 0.2, 0), key(0.75, 0.1, 0.2, -0.7, 0, -0.05, 1.1, -0.3, -0.7, 0, -0.1, 0.8, 0.24, 0)],
  ],
};
STYLES.spear = [
  [key(-0.05, -1.0, -0.4, 0.3, -0.3, -1.7, 1.45, 0.2, -1.4, 0, -0.3, -0.4, 0.12, 0), key(0.35, 0.65, 0.1, -1.55, 0, -0.05, 1.5, 0, 0.6, 0.5, -0.4, 1.0, 0.2, 0), key(0.36, 0.7, 0.1, -1.5, 0, -0.1, 1.5, 0, 0.7, 0.5, -0.4, 1.0, 0.2, 0)],
  STYLES.sword[1], STYLES.sword[2],
];

// The hero's sets, one per weapon kind (moves.js picks the pose).
const RISE = [key(0.32, -0.9, -0.9, -0.2, -0.3, -0.3, 0.9, -0.5, -0.4, 0.2, -0.7, -0.1, 0.24, 0), key(-0.12, 0.6, 0.5, -2.2, 0.2, -0.05, 0.9, 0.2, 0.3, 0.7, -0.5, 0.55, 0, 0.2), key(-0.26, 0.85, 0.75, -2.8, 0.2, -0.15, 0.8, 0.2, 0.4, 0.8, -0.4, 0.45, 0, 0.12)];
STYLES.pole = [
  STYLES.spear[0], STYLES.scythe[0], STYLES.sword[2],
  [key(0.05, 0.8, 0.7, -0.2, -0.2, -1.5, 1.6, -0.3, -1.2, 0, -0.6, -0.3, 0.2, 0), key(0.22, -0.45, 0.25, -1.7, 0.1, -0.05, 1.65, 0.4, 0.5, 0.7, -0.5, 0.95, 0.2, 0), key(0.24, -0.5, 0.25, -1.65, 0.1, -0.1, 1.62, 0.4, 0.6, 0.7, -0.5, 0.95, 0.2, 0)],
  RISE,
];
STYLES.sabre = [STYLES.scythe[0], STYLES.scythe[1], STYLES.scythe[2], RISE];
STYLES.fists = [
  [key(-0.02, -0.75, -0.25, 0.55, -0.25, -2.1, 0, 0.25, -1.1, 0.1, -1.7, -0.2, 0.1, 0), key(0.22, 0.75, -0.55, -1.58, 0, -0.05, 0, 0, -0.5, 0.35, -2.0, 0.85, 0.15, 0), key(0.24, 0.85, -0.6, -1.55, 0, -0.1, 0, 0, -0.45, 0.35, -2.0, 0.85, 0.15, 0)],
  [key(-0.02, 0.75, 0, -0.9, -0.2, -1.9, 0, 0.9, -1.1, 0.3, -1.5, -0.1, 0.1, 0), key(0.18, -0.8, 0, -0.5, -0.35, -2.0, 0, 0.45, -1.55, 0.05, -0.35, 0.8, 0.15, 0), key(0.2, -1.05, 0, -0.45, -0.35, -2.0, 0, 0.35, -1.5, 0.05, -0.5, 0.8, 0.15, 0)],
  [key(0.4, -0.6, -0.1, 0.4, -0.2, -1.6, 0, 0, -0.9, 0.3, -1.8, 0, 0.3, 0), key(-0.2, 0.55, -0.1, -2.5, 0, -0.55, 0, 0, -0.4, 0.4, -1.6, 0.4, 0, 0.35), key(-0.28, 0.65, -0.1, -2.95, 0, -0.25, 0, 0, -0.2, 0.5, -1.4, 0.3, 0, 0.28)],
  STYLES.slam[2],
  [key(-0.15, 0, -0.15, 0.3, -0.3, -2.2, 0, 0.15, 0.3, 0.3, -2.2, -0.3, 0.22, 0), key(0.28, 0, 0.12, -1.55, 0, -0.05, -0.9, -0.12, -1.55, 0, -0.05, 0.95, 0.22, 0), key(0.3, 0, 0.12, -1.5, 0, -0.05, -0.9, -0.12, -1.5, 0, -0.05, 0.95, 0.22, 0)],
];
STYLES.fan = [
  [key(-0.02, 0.8, 1.2, -1.35, 0, -1.2, 0.6, 0, 0.4, 0.6, -0.4, -0.1, 0.06, 0), key(0.08, -0.6, -0.6, -1.5, 0, -0.05, 1.3, 0.3, 0.6, 0.85, -0.3, 0.5, 0.08, 0), key(0.05, -0.95, -1.15, -1.45, 0, -0.1, 1.2, 0.3, 0.7, 0.95, -0.2, 0.45, 0.08, 0)],
  [key(-0.02, -0.9, -1.3, -1.45, 0, -0.6, 0.8, 0.4, -0.6, 0.5, -0.6, -0.1, 0.06, 0), key(0.1, 0.8, 0.6, -1.5, 0, -0.05, 1.3, -0.2, 0.5, 0.95, -0.3, 0.5, 0.08, 0), key(0.08, 1.1, 1.05, -1.4, 0, -0.15, 1.25, -0.2, 0.6, 1.05, -0.2, 0.45, 0.08, 0)],
  [key(-0.35, -0.3, 0.1, -3.0, 0, -0.4, 0.3, 0.1, -2.4, 0.4, -0.3, -0.2, 0, 0.5), key(0.35, 0.2, 0.15, -1.3, 0, -0.05, 1.2, 0.2, 0.2, 1.2, -0.2, 0.5, 0.1, 0.12), key(0.4, 0.3, 0.2, -1.0, 0, -0.05, 1.1, 0.2, 0.4, 1.3, -0.2, 0.5, 0.14, 0)],
  [key(-0.15, -0.5, -0.6, -0.4, -0.4, -1.8, 0.6, 0.2, 0.3, 0.3, -2.0, -0.3, 0.2, 0), key(0.25, 0.2, 0.15, -1.55, 0, -0.05, 1.3, -0.12, -1.5, 0, -0.05, 0.9, 0.18, 0), key(0.28, 0.25, 0.2, -1.5, 0, -0.05, 1.25, -0.12, -1.45, 0, -0.1, 0.9, 0.18, 0)],
];
/** How the hero carries each kind between blows. */
export const STANCES = {
  sword: { style: 'sword' }, spear: { style: 'pole', foreR: -1.0, handR: -0.95, armOut: -0.06 }, sabre: { style: 'sabre', foreR: -1.55, handR: -1.2, heavyArm: true },
  gauntlets: { style: 'fists', foreR: -0.75, foreL: -0.8, handR: -0.95, armOut: 0.04 }, fan: { style: 'fan', foreR: -0.9, handR: -0.2 },
};

export class Humanoid {
  constructor(asset, opts) {
    const P = asset.P;
    this.P = P; this.o = opts;
    this.group = new THREE.Group();
    this.inner = new THREE.Group();
    this.inner.scale.setScalar(opts.scale);
    this.group.add(this.inner);
    this.bones = [];
    const off = boneOffsets(P);
    for (let i = 0; i < COUNT; i++) {
      const b = new THREE.Bone();
      b.position.set(...off[i]);
      if (YXZ.has(i)) b.rotation.order = 'YXZ';
      (PARENT[i] < 0 ? this.inner : this.bones[PARENT[i]]).add(b);
      this.bones.push(b);
    }
    const { body, ink } = skinned(asset.geometry, new THREE.Skeleton(this.bones, asset.inverses), P.hip, P.bound || 2.6);
    this.body = body;
    this.inner.add(body, ink);
    this.blob = makeBlob((opts.blob || 0.5) * opts.scale);
    this.group.add(this.blob);
    this.t = Math.random() * 10; this.phase = Math.random() * 6; this.cur = new Float32Array(COUNT * 3); this.tgt = new Float32Array(COUNT * 3);
    this.k = new Float32Array(K); this.fly = 0; this.med = 0; this.hang = 0; this.hangV = 0; this.sway = 0; this.swayV = 0;
    this.lastYaw = 0; this.lastY = 0; this.rootZ = 0; this.air = 0; this.hipY = P.hip; this.first = true;
    this.normalMat = MAT.body; this.flashMat = MAT.flash;
    this.bones[B.fly].scale.setScalar(0.0001); this.bones[B.form].scale.setScalar(0.0001);
  }
  set(i, x, y, z) { const t = this.tgt; i *= 3; t[i] = x; t[i + 1] = y; t[i + 2] = z; }
  add(i, x, y, z) { const t = this.tgt; i *= 3; t[i] += x; t[i + 1] += y; t[i + 2] += z; }

  update(dt, s) {
    dt = Math.min(dt, 0.05);
    const o = this.o, P = this.P, bones = this.bones, tgt = this.tgt, cur = this.cur, t = (this.t += dt);
    const speed = s.speed || 0, hurt = s.hurt || 0, dead = s.dead || 0, attack = s.attack === undefined ? -1 : s.attack;
    const hover = o.hover || 0, legs = 1 - (hover ? 0.85 : 0);
    const run = smooth(3.2, 6.5, speed), move = smooth(0.15, 1.4, speed) * (dead > 0 ? 0 : 1);
    const ease = 1 - Math.exp(-dt * 9);
    this.fly += ((s.flying ? 1 : 0) - this.fly) * ease;
    this.med += ((s.meditating ? 1 : 0) - this.med) * ease * 0.7;
    this.air += ((s.grounded === false && !s.flying ? 1 : 0) - this.air) * ease * 1.4;
    const fly = this.fly, med = this.med, air = this.air * (1 - fly), ground = move * (1 - fly) * (1 - air) * (1 - med);

    // stride: phase advances with distance so feet do not skate
    this.phase += (dt * speed * Math.PI * 2) / (lerp(1.5, 3.3, run) * o.stride);
    const ph = this.phase, sn = Math.sin(ph), cs = Math.cos(ph);
    const A = lerp(0.45, 0.88, run) * ground * legs;
    const kneeL = (0.12 + Math.max(0, cs) * lerp(0.75, 1.75, run)) * ground * legs, kneeR = (0.12 + Math.max(0, -cs) * lerp(0.75, 1.75, run)) * ground * legs;
    const breath = Math.sin(t * 1.8), stance = (1 - ground) * legs;
    this.set(B.hips, 0.05 * run * ground, -sn * 0.14 * ground, cs * 0.03 * ground);
    this.set(B.spine, 0.03 + run * ground * 0.24 + move * 0.05 + (o.hunch || 0) + breath * 0.012, 0, 0);
    this.set(B.chest, breath * 0.022, sn * 0.26 * ground, 0);
    this.set(B.head, -(run * ground * 0.2) - (o.hunch || 0) * 0.8 - breath * 0.015, Math.sin(t * 0.47) * 0.2 * (1 - move) - sn * 0.1 * ground, 0);
    this.set(B.thighL, -sn * A - 0.08 * ground - stance * 0.1, stance * 0.16, 0.09 * stance);
    this.set(B.thighR, sn * A - 0.08 * ground + stance * 0.07, -stance * 0.22, -0.09 * stance);
    this.set(B.shinL, kneeL + stance * 0.12, 0, 0); this.set(B.shinR, kneeR + stance * 0.05, 0, 0);
    this.set(B.footL, 0, 0, 0); this.set(B.footR, 0, 0, 0);
    // arms: relaxed guard, counter-swing while moving
    const sw = lerp(0.5, 0.95, run) * ground;
    this.set(B.armR, REST[3] - sn * sw * (o.heavyArm ? 0.35 : 0.75) + run * ground * 0.25, 0, REST[4] - run * 0.1 - (o.armOut || 0));
    this.set(B.armL, REST[8] + sn * sw, 0, REST[9] + run * 0.06 + (o.armOut || 0));
    this.set(B.foreR, REST[5] - run * ground * 0.75 + (o.foreR || 0), 0, 0); this.set(B.foreL, REST[10] - run * ground * 1.0 + (o.foreL || 0), 0, 0);
    this.set(B.handR, REST[6] + (o.handR || 0) - run * ground * 0.15, 0, 0); this.set(B.handL, 0, 0, 0);
    this.set(B.fly, 0, 0, 0);

    if (air > 0.01) {
      const v = clamp((this.group.position.y - this.lastY) / Math.max(dt, 0.001), -12, 12);
      const up = v > 0 ? 1 : 0.35;
      this.add(B.thighL, -0.95 * air * up - 0.2 * air, 0, 0); this.add(B.shinL, 1.3 * air * up + 0.2 * air, 0, 0);
      this.add(B.thighR, 0.35 * air, 0, 0); this.add(B.shinR, 0.6 * air, 0, 0);
      this.add(B.armL, -0.5 * air, 0, 0.8 * air); this.add(B.armR, 0.3 * air, 0, -0.6 * air);
      this.add(B.spine, 0.12 * air, 0, 0); this.add(B.footL, 0.5 * air, 0, 0); this.add(B.footR, 0.6 * air, 0, 0);
    }
    if (fly > 0.01) { // surf stance on the sword: side-on, knees soft, arm trailing
      const lean = smooth(2, 22, speed), bob = Math.sin(t * 2.1) * 0.04;
      this.add(B.hips, 0.0, -0.95 * fly, 0); this.add(B.chest, 0, 0.35 * fly, 0); this.add(B.head, -0.05 * fly, 0.55 * fly, 0);
      this.add(B.spine, (0.08 + lean * 0.28) * fly, 0, 0);
      this.add(B.thighL, (-0.42 - bob) * fly, 0.1 * fly, 0.36 * fly); this.add(B.shinL, (0.55 + bob) * fly, 0, 0);
      this.add(B.thighR, (-0.28 - bob) * fly, -0.1 * fly, -0.36 * fly); this.add(B.shinR, (0.62 + bob) * fly, 0, 0);
      this.add(B.armR, (0.5 + lean * 0.4) * fly, 0, (-0.35 - lean * 0.3) * fly); this.add(B.armL, (-0.35 + lean * 0.7) * fly, 0, (0.55 + bob * 2) * fly);
    }
    if (hover) {
      this.add(B.thighL, 0.25 + move * 0.35, 0, 0); this.add(B.thighR, 0.4 + move * 0.35, 0, 0);
      this.add(B.shinL, 0.35, 0, 0); this.add(B.shinR, 0.55, 0, 0); this.add(B.footL, 0.7, 0, 0); this.add(B.footR, 0.7, 0, 0);
      this.add(B.spine, move * 0.22, 0, 0);
    }
    if (med > 0.01) {
      const k = med; // lotus
      for (let i = 0; i < 17 * 3; i++) tgt[i] *= 1 - k;
      this.add(B.thighL, -1.5 * k, 0.85 * k, 0.1 * k); this.add(B.shinL, 2.2 * k, 0, -0.55 * k);
      this.add(B.thighR, -1.5 * k, -0.85 * k, -0.1 * k); this.add(B.shinR, 2.2 * k, 0, 0.55 * k);
      this.add(B.armL, -0.42 * k, 0.1 * k, 0.32 * k); this.add(B.foreL, -0.95 * k, 0, -0.25 * k);
      this.add(B.armR, -0.42 * k, -0.1 * k, -0.32 * k); this.add(B.foreR, -0.95 * k, 0, 0.25 * k);
      this.add(B.spine, breath * 0.03 * k, 0, 0); this.add(B.head, 0.12 * k, 0, 0);
    }

    // attack: anticipation -> fast swing -> follow-through -> recover
    let snap = 13, hop = 0, drop = 0, lunge = 0;
    const attacking = attack >= 0 && !dead;
    if (attacking) {
      const set = STYLES[o.style][clamp(s.combo | 0, 0, STYLES[o.style].length - 1)], k = this.k;
      let a, b, u;
      if (attack < 0.32) { a = REST; b = set[0]; u = attack / 0.32; u = 1 - (1 - u) * (1 - u); snap = 22; }
      else if (attack < 0.5) { a = set[0]; b = set[1]; u = (attack - 0.32) / 0.18; u = u * u * (3 - 2 * u); snap = 60; }
      else if (attack < 0.7) { a = set[1]; b = set[2]; u = (attack - 0.5) / 0.2; u = 1 - (1 - u) * (1 - u); snap = 30; }
      else { a = set[2]; b = REST; u = smooth(0.7, 1, attack); snap = 16; }
      for (let i = 0; i < K; i++) k[i] = a[i] + (b[i] - a[i]) * u;
      this.add(B.spine, k[0], 0, 0); this.add(B.chest, 0, k[1], 0); this.add(B.head, -k[0] * 0.7, -k[1] * 0.75, 0);
      this.set(B.armR, k[3], k[2], k[4]); this.set(B.foreR, k[5], 0, 0); this.set(B.handR, k[6], 0, 0);
      this.set(B.armL, k[8], k[7], k[9]); this.set(B.foreL, k[10], 0, 0);
      lunge = k[11]; drop = k[12] * P.hip; hop = k[13] * P.hip * (1 - fly);
      const pl = (1 - move) * legs * (1 - fly);
      this.add(B.thighL, -Math.max(0, lunge) * 0.85 * pl, 0, 0); this.add(B.shinL, Math.max(0, lunge) * 0.75 * pl, 0, 0);
      this.add(B.thighR, Math.max(0, lunge) * 0.6 * pl, 0, 0); this.add(B.shinR, 0.25 * lunge * pl, 0, 0);
      this.add(B.hips, 0, k[1] * 0.25, 0);
    }
    if (hurt > 0 && !dead) { this.add(B.spine, -0.4 * hurt, 0, 0); this.add(B.head, 0.35 * hurt, 0, 0.15 * hurt); this.add(B.armL, -0.4 * hurt, 0, 0.5 * hurt); this.add(B.armR, -0.3 * hurt, 0, -0.4 * hurt); }
    if (dead > 0) {
      const k = smooth(0, 0.4, dead), f = smooth(0.25, 0.75, dead);
      for (let i = 0; i < 17 * 3; i++) tgt[i] *= 1 - k;
      this.add(B.spine, 0.3 * k * (1 - f) - 0.1 * f, 0, 0); this.add(B.head, 0.5 * k * (1 - f) - 0.2 * f, 0.35 * f, 0);
      this.add(B.thighL, -0.6 * k * (1 - f * 0.6), 0, 0.12 * f); this.add(B.shinL, 1.0 * k * (1 - f * 0.4), 0, 0);
      this.add(B.thighR, -0.5 * k * (1 - f), 0, -0.15 * f); this.add(B.shinR, 0.9 * k * (1 - f * 0.9), 0, 0);
      this.add(B.armL, -0.3 * k, 0, 0.3 * k + 0.9 * f); this.add(B.armR, -0.3 * k, 0, -0.3 * k - 0.8 * f); this.add(B.handR, 1.45 * f, 0, 0);
    }

    // cloth and hair: two damped springs driven by motion
    let yaw = this.group.rotation.y - this.lastYaw; this.lastYaw = this.group.rotation.y;
    yaw = clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)) / Math.max(dt, 0.004), -8, 8);
    const vy = clamp((this.group.position.y - this.lastY) / Math.max(dt, 0.004), -14, 14); this.lastY = this.group.position.y;
    if (this.first) { this.first = false; yaw = 0; }
    const wind = 0.1 + Math.sin(t * 1.3) * 0.05 + Math.sin(t * 2.9 + 1) * 0.03;
    const hangT = wind + Math.min(1.15, speed * 0.13) * (1 - med) - vy * 0.05 * (vy < 0 ? 1 : 0.4) - lunge * 0.3 + (attacking ? 0.15 : 0);
    this.hangV += ((hangT - this.hang) * 95 - this.hangV * 11) * dt; this.hang += this.hangV * dt;
    const swayT = clamp(-yaw * 0.09 + cur[B.chest * 3 + 1] * -0.4, -0.8, 0.8) + Math.sin(t * 1.1) * 0.05;
    this.swayV += ((swayT - this.sway) * 80 - this.swayV * 9) * dt; this.sway += this.swayV * dt;
    const h = clamp(this.hang, -0.35, 1.5) * (1 - 0.8 * smooth(0, 0.5, dead)), sy = this.sway, f1 = Math.sin(t * 6.1) * Math.min(1, speed * 0.12) * 0.12, f2 = Math.sin(t * 6.1 - 1.3) * Math.min(1, speed * 0.12) * 0.2;
    const lean = tgt[B.spine * 3] + tgt[B.head * 3] + tgt[B.hips * 3];
    this.set(B.hair1, Math.max(0.03, h * 0.5 + lean * 0.7) + f1 * 0.4, 0, sy * 0.45); this.set(B.hair2, h * 0.3 + f1, 0, sy * 0.6); this.set(B.hair3, h * 0.15 + f2, 0, sy * 0.7);
    this.set(B.cape1, Math.max(0.1, h * 0.85 + tgt[B.spine * 3] * 0.6) + f1 * 0.6, 0, sy * 0.5); this.set(B.cape2, h * 0.3 + f2 * 1.2, 0, sy * 0.6);
    const tl = tgt[B.thighL * 3], tr = tgt[B.thighR * 3], spread = med * 0.75;
    this.set(B.skF, Math.min(tl, tr, 0) * 0.92 - med * 0.1 + Math.min(0, h * 0.2), 0, 0);
    this.set(B.skB, Math.max(tl * 0.8, tr * 0.8, h * 0.5) + med * 0.9, 0, sy * 0.3);
    this.set(B.skL, h * 0.25 + (tl + tr) * 0.25 - med * 0.5, 0, 0.05 + spread + Math.max(0, tgt[B.thighL * 3 + 2]) * 0.7 + sy * 0.2);
    this.set(B.skR, h * 0.25 + (tl + tr) * 0.25 - med * 0.5, 0, -0.05 - spread + Math.min(0, tgt[B.thighR * 3 + 2]) * 0.7 + sy * 0.2);
    if (o.wings) {
      const spd = lerp(2.4, 7, move), fl = Math.sin(t * spd), amp = lerp(0.16, 0.4, move), open = o.wings + (attacking ? Math.sin(attack * Math.PI) * 0.5 : 0) - dead * 0.7;
      this.set(B.wL1, 0, 0.55 - 0.35 * open + fl * 0.08, 0.35 * open + fl * amp); this.set(B.wR1, 0, -(0.55 - 0.35 * open + fl * 0.08), -(0.35 * open + fl * amp));
      const f = Math.sin(t * spd - 0.9);
      this.set(B.wL2, 0, 0.5 - 0.4 * open, -0.25 + f * amp * 0.8); this.set(B.wR2, 0, -(0.5 - 0.4 * open), 0.25 - f * amp * 0.8);
    }
    this.set(B.t1, -0.75 + h * 0.4, Math.sin(t * 1.6) * 0.3 + sy, 0); this.set(B.t2, 0.35, Math.sin(t * 1.6 - 0.8) * 0.4, 0); this.set(B.t3, 0.6, Math.sin(t * 1.6 - 1.6) * 0.5, 0);
    this.set(B.weapon, 0, 0, 0); this.set(B.form, 0, 0, 0);

    const kb = 1 - Math.exp(-dt * snap), kf = 1 - Math.exp(-dt * 24);
    for (let i = 1; i < COUNT; i++) {
      const j = i * 3, k = i >= B.skF && i <= B.cape2 ? kf : kb, b = bones[i].rotation;
      cur[j] += (tgt[j] - cur[j]) * k; cur[j + 1] += (tgt[j + 1] - cur[j + 1]) * k; cur[j + 2] += (tgt[j + 2] - cur[j + 2]) * k;
      b.set(cur[j], cur[j + 1], cur[j + 2]);
    }

    if (o.flySword) { const c = 1 - 0.42 * med; for (const i of [B.skF, B.skB, B.skL, B.skR]) bones[i].scale.set(1, c, 1); } // long robes gather when sitting

    // plant the lower foot on the ground
    const L = this.reach(B.thighL, B.shinL), R = this.reach(B.thighR, B.shinR);
    let hip = Math.max(L, R) + P.foot + 0.03;
    hip += Math.max(0, Math.sin(ph * 2 + 0.9)) * 0.09 * run * ground;
    hip = lerp(hip, 0.2 + Math.sin(t * 1.6) * 0.025 + 0.1, med);
    hip = lerp(hip, P.hip * 0.94 + 0.12, Math.max(fly, 0));
    if (hover) hip = P.hip + hover + Math.sin(t * 1.9) * 0.08;
    hip = lerp(hip, P.hip * 0.9, smooth(0.25, 0.5, dead));
    this.hipY += (hip - drop - this.hipY) * (1 - Math.exp(-dt * 30));
    bones[B.hips].position.set(0, this.hipY, 0);
    const root = bones[B.root], fall = smooth(0.22, 0.72, dead);
    this.rootZ += (lunge * 0.28 * (1 - move) - this.rootZ) * kb;
    root.rotation.x = -fall * 1.5 - hurt * 0.06; root.position.set(0, hop + fall * 0.16 + (dead ? 0 : fly * Math.sin(t * 2.1) * 0.04), this.rootZ * o.stride);

    // weapon in hand vs. under the feet
    const inHand = attacking ? 1 : 1 - smooth(0.2, 0.7, Math.max(o.flySword ? fly : 0, med));
    bones[B.weapon].scale.setScalar(Math.max(0.0001, inHand));
    bones[B.fly].scale.setScalar(Math.max(0.0001, o.flySword ? smooth(0.1, 0.8, fly) * (dead ? 0 : 1) : 0));
    this.body.material = hurt > 0.5 ? this.flashMat : this.normalMat;
    this.blob.visible = s.grounded !== false && !s.flying;
    if (o.vanish) this.inner.scale.setScalar(o.scale * Math.max(0.001, 1 - smooth(0.82, 1, dead)));
  }
  reach(th, sh) {
    const c = this.cur, a = c[th * 3], b = c[sh * 3];
    return (this.P.thigh * Math.cos(a) + this.P.shin * Math.cos(a + b)) * Math.cos(c[th * 3 + 2]);
  }
}
