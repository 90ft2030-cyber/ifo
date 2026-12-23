// Geometry for every humanoid. Each function returns { geometry, inverses, P } for rig.js.
import * as THREE from 'three';
import { Builder, ball, bladeGeo, box, blend, cone, cyl, lathe, limb, rock, shade, strand, torus } from './toon.js';
import { B, HUMAN, boneOrigins } from './rig.js';

const SKIN = '#f0c3a0', PI = Math.PI;
const SIDES = [[1, B.armL, B.foreL, B.handL, B.thighL, B.shinL, B.footL], [-1, B.armR, B.foreR, B.handR, B.thighR, B.shinR, B.footR]];

function finish(b, P) {
  const inverses = boneOrigins(P).map((v) => new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z));
  return { geometry: b.build(), inverses, P };
}
// smooth weights down a chain of bones; ys are the joints' y in the first bone's space
const chain = (ids, ys) => (x, y, z, o) => {
  let i = 0;
  while (i < ids.length - 1 && y < ys[i + 1]) i++;
  const y0 = ys[i], y1 = ys[i + 1] === undefined ? y0 - 0.3 : ys[i + 1];
  const t = Math.min(1, Math.max(0, (y0 - y) / (y0 - y1)));
  if (t < 0.5 && i > 0) { o[0] = ids[i]; o[1] = ids[i - 1]; o[4] = 0.5 + t; o[5] = 0.5 - t; } else if (t >= 0.5 && i < ids.length - 1) { o[0] = ids[i]; o[1] = ids[i + 1]; o[4] = 1.5 - t; o[5] = t - 0.5; } else { o[0] = ids[i]; o[4] = 1; }
};
const hairSkin = (P) => chain([B.head, B.hair1, B.hair2, B.hair3], [P.hairY + 0.12, P.hairY, P.hairY - P.hairLen, P.hairY - 2 * P.hairLen]);
const skirtSkin = (len) => (x, y, z, o) => {
  const v = Math.min(1, Math.max(0, -y / len) * 1.7), l = Math.hypot(x, z) || 1, c = z / l, s = x / l;
  o[0] = B.hips; o[4] = 1 - v; o[1] = c > 0 ? B.skF : B.skB; o[5] = v * c * c; o[2] = s > 0 ? B.skL : B.skR; o[6] = v * s * s;
};

function torso(b, P, color, o = {}) {
  const w = o.w || 0.2, d = o.d || 0.66, top = P.chest + P.shY;
  const pts = [[0.0, -0.12], [w * 0.86, -0.1], [w * 0.8, 0.04], [w * 0.92, P.chest * 0.9], [w * 1.08, top - 0.13], [w * 0.98, top - 0.03], [w * 0.5, top + 0.05], [0, top + 0.07]];
  b.add(lathe(pts, 12), color, { bone: B.spine, s: [1, 1, d], skin: (x, y, z, q) => { const t = Math.min(1, Math.max(0, (y - P.chest * 0.3) / (P.chest * 0.9))); q[0] = B.chest; q[4] = t; q[1] = B.spine; q[5] = 1 - t; }, tint: o.tint });
  b.add(limb(0.055, 0.06, 0.12, 8), o.skin || SKIN, { bone: B.head, p: [0, 0.06, 0] });
}
// crossed murim collar in front of the chest
function collar(b, P, trim, inner, w = 0.2, z = 0.137) {
  const top = P.shY - 0.01;
  if (inner) b.add(cone(0.075, 0.17, 4), inner, { bone: B.chest, p: [0, top - 0.055, z - 0.012], r: [PI - 0.1, 0, 0], s: [1, 1, 0.22], ink: 0 });
  for (const s of [1, -1]) b.add(box(0.035, 0.36, 0.02), trim, { bone: B.chest, p: [s * 0.045 * (w / 0.2), top - 0.13, z + (s > 0 ? 0.008 : 0)], r: [-0.1, 0, -s * 0.38 * (w / 0.2)] });
}
function arms(b, P, sleeve, o = {}) {
  const r = o.r || 0.062;
  for (const [s, a, f, h] of SIDES) {
    b.add(ball(r * 1.32, 8, 6), o.shoulder || sleeve, { bone: a, s: [1.05, 0.95, 1] });
    b.add(limb(r * 1.2, r * 0.98, P.upper, 8), sleeve, { bone: a });
    b.add(ball(r, 7, 5), sleeve, { bone: f });
    if (o.wide) {
      b.add(limb(r * 1.05, o.wide, P.fore * 0.96, 9), sleeve, { bone: f, s: [0.8, 1, 1.15] });
      b.add(limb(o.wide, o.wide * 1.03, 0.035, 9), o.trim || sleeve, { bone: f, p: [0, -P.fore * 0.94, 0], s: [0.81, 1, 1.16], glow: o.trimGlow || 0 });
      b.add(limb(r * 0.7, r * 0.6, P.fore, 6), o.skin || SKIN, { bone: f });
    } else {
      b.add(limb(r * 0.98, r * 0.72, P.fore, 8), o.fore || sleeve, { bone: f });
      if (o.cuff) b.add(limb(r * 1.0, r * 0.9, P.fore * 0.55, 8), o.cuff, { bone: f, p: [0, -P.fore * 0.42, 0] });
    }
    b.add(ball(r * 0.82, 7, 5), o.skin || SKIN, { bone: h, p: [0, -0.045, 0.004], s: [0.72, 1.2, 0.95] });
  }
}
function legs(b, P, pants, boot, o = {}) {
  const r = o.r || 0.088;
  b.add(ball(r * 1.75, 10, 6), pants, { bone: B.hips, p: [0, -0.03, 0], s: [1.05, 0.72, 0.8] });
  for (const [s, , , , t, k, f] of SIDES) {
    b.add(limb(r, r * 0.74, P.thigh, 8), pants, { bone: t });
    b.add(ball(r * 0.76, 7, 5), pants, { bone: k });
    b.add(limb(r * 0.76, r * 0.56, P.shin, 8), pants, { bone: k });
    b.add(limb(r * 0.86, r * 0.66, P.shin * 0.62, 8), boot, { bone: k, p: [0, -P.shin * 0.4, 0] });
    b.add(ball(r * 0.78, 8, 5), boot, { bone: f, p: [0, -P.foot * 0.42, 0.055], s: [0.8, 0.62, 1.75] });
  }
}
function skirt(b, P, color, o = {}) {
  const len = o.len || 0.8, top = o.top || 0.165, bot = o.bot || 0.36, gap = o.gap === undefined ? 0.9 : o.gap, seg = o.seg || 18;
  const pts = (a, z) => Array.from({ length: 5 }, (_, i) => { const t = a + ((z - a) * i) / 4; return [top + (bot - top) * Math.pow(t, 0.85), 0.05 - t * len]; }).reverse();
  const q = { bone: B.hips, s: [1, 1, 0.82], skin: skirtSkin(len) };
  const jag = (g) => { if (o.jag) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.06 - len) p.setY(i, p.getY(i) + (Math.sin(Math.round(Math.atan2(p.getX(i), p.getZ(i)) * 50) * 7.7) * 0.5 + 0.5) * o.jag); } return g; };
  b.add(jag(lathe(pts(0, o.trim ? 0.94 : 1), seg, gap / 2, 2 * PI - gap)), color, q);
  if (o.trim) b.add(lathe(pts(0.94, 1), seg, gap / 2, 2 * PI - gap), o.trim, { ...q, glow: o.trimGlow || 0 });
  if (gap > 0 && o.trim) for (const s of [1, -1]) {
    const c = pts(0, 1).map(([r, y]) => [Math.sin((s * gap) / 2) * r * 1.01, y, Math.cos(gap / 2) * r * 1.02 * 0.82, 0.017, 0.5]);
    b.add(strand(c, 4), o.trim, { bone: B.hips, skin: skirtSkin(len), glow: o.trimGlow || 0 });
  }
}
function belt(b, color, r = 0.17, tails = true, glow = 0) {
  b.add(cyl(r, r * 1.03, 0.1, 14), color, { bone: B.hips, p: [0, 0.05, 0], s: [1, 1, 0.76], glow });
  if (tails) for (const s of [0.02, 0.075]) b.add(box(0.045, 0.42, 0.012), color, { bone: B.hips, p: [s, -0.18, 0.15], r: [-0.12, 0, s], glow, skin: skirtSkin(0.8) });
}
const HY = 0.155; // head centre above the neck pivot
function head(b, o = {}) {
  const skin = o.skin || SKIN;
  b.add(ball(0.122, 14, 11), skin, { bone: B.head, p: [0, HY, 0.005], s: [0.9, 1.08, 0.98] });
  b.add(cone(0.082, 0.11, 7), skin, { bone: B.head, p: [0, HY - 0.095, 0.034], r: [PI + 0.25, 0, 0], s: [0.95, 1, 0.9] });
  b.add(cone(0.014, 0.045, 4), skin, { bone: B.head, p: [0, HY - 0.018, 0.127], r: [0.25, 0, 0], ink: 0 });
  for (const s of [1, -1]) {
    b.add(ball(0.024, 7, 5), '#fff8f0', { bone: B.head, p: [s * 0.043, HY + 0.012, 0.105], s: [1.15, 0.62, 0.4], ink: 0 });
    b.add(ball(0.015, 6, 5), o.eye || '#2a1a18', { bone: B.head, p: [s * 0.042, HY + 0.012, 0.1135], s: [0.9, 1.05, 0.35], glow: o.eyeGlow || 0, ink: 0 });
    b.add(box(0.058, 0.011, 0.014), o.brow || '#1a1118', { bone: B.head, p: [s * 0.044, HY + 0.033, 0.112], r: [0, s * 0.3, s * 0.16], ink: 0 });
    if (o.ears !== 0) b.add(o.ears === 'long' ? cone(0.024, 0.17, 5) : ball(0.024, 6, 5), skin, { bone: B.head, p: [s * (o.ears === 'long' ? 0.165 : 0.11), HY + (o.ears === 'long' ? 0.045 : 0), -0.01], r: [0, 0, o.ears === 'long' ? -s * 1.15 : 0], s: [0.5, 1, 1] });
  }
  b.add(box(0.036, 0.007, 0.01), blend(skin, '#7a2a2a', 0.6), { bone: B.head, p: [0, HY - 0.068, 0.106], ink: 0 });
}
function hairCap(b, color, o = {}) {
  const k = o.k || 1;
  b.add(new THREE.SphereGeometry(0.142 * k, 14, 9, 0, PI * 2, 0, PI * 0.56), color, { bone: B.head, p: [0, HY + 0.014, -0.014], r: [-0.5, 0, 0], s: [0.93, 1.06, 1.02] });
  b.add(ball(0.13 * k, 10, 8), color, { bone: B.head, p: [0, HY - 0.01, -0.035], s: [0.92, 1.0, 0.8] });
  if (o.bangs !== false) for (const [x, l, r] of [[-0.075, 0.17, 0.35], [-0.035, 0.12, 0.2], [0.012, 0.13, -0.12], [0.055, 0.12, -0.25], [0.088, 0.18, -0.35]]) {
    b.add(strand([[x * 0.5, HY + 0.135, 0.07, 0.03, 0.5], [x * 0.95, HY + 0.085, 0.127, 0.03, 0.4], [x * 1.25 + r * 0.02, HY + 0.12 - l, 0.125 - Math.abs(x) * 0.3, 0.004, 0.5]], 4), color, { bone: B.head });
  }
}
function longHair(b, P, color, o = {}) {
  const n = o.locks || 7, len = o.len || 0.86, w = o.w || 0.125, sk = hairSkin(P);
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1, l = len * (1 - Math.abs(u) * 0.22 + ((i * 37) % 7) * 0.012);
    const pts = [[u * 0.07, HY + 0.1, -0.075, 0.035, 0.7]];
    for (let j = 1; j <= 6; j++) { const t = j / 6; pts.push([u * (w + 0.05 * Math.sin(t * 2.4)), HY + 0.08 - t * l, -0.115 - 0.05 * Math.sin(t * PI) + Math.abs(u) * 0.045, t === 1 ? 0.004 : 0.05 * (1.05 - t * 0.55), 0.55]); }
    b.add(strand(pts, 5), i % 2 ? color : shade(color, 0.012), { bone: B.head, skin: sk });
  }
  if (o.side !== false) for (const s of [1, -1]) b.add(strand([[s * 0.095, HY + 0.1, 0.045, 0.024, 0.6], [s * 0.125, HY - 0.03, 0.05, 0.024, 0.6], [s * 0.115, HY - 0.17, 0.06, 0.017, 0.6], [s * 0.12, HY - 0.33, 0.05, 0.003, 0.6]], 4), color, { bone: B.head });
}
function sword(b, bone, o = {}) {
  const k = o.k || 1, z0 = 0.13 * k, L = (o.len || 0.98) * k, q = o.p || [0, 0, 0];
  const at = (x, y, z) => [q[0] + x, q[1] + y, q[2] + z];
  b.add(cyl(0.017 * k, 0.019 * k, 0.24 * k, 7), o.grip || '#2a1a22', { bone, p: at(0, 0, 0.0), r: [PI / 2, 0, 0] });
  b.add(ball(0.03 * k, 6, 5), o.guard || '#ff9b54', { bone, p: at(0, 0, -0.13 * k) });
  b.add(box(0.045 * k, 0.17 * k, 0.035 * k), o.guard || '#ff9b54', { bone, p: at(0, 0, z0 - 0.01), glow: 0.2 });
  b.add(bladeGeo(L, (o.w || 0.034) * k, 0.011 * k, o.tip || 0.16, o.curve || 0), o.color || '#dfe9f5', { bone, p: at(0, 0, z0), glow: o.glow || 0.15 });
  if (o.core) b.add(bladeGeo(L * 0.9, 0.009 * k, 0.014 * k, 0.1), o.core, { bone, p: at(0, 0, z0), glow: 1, ink: 0 });
}
function cape(b, P, color, o = {}) { // scarf or cape hanging from the shoulders on cape1/cape2
  const L = P.capeLen || 0.45, sk = chain([B.cape1, B.cape2], [0.02, -L]);
  for (const [x, w, l] of o.strips || [[0, 0.17, 1]]) {
    const pts = [];
    for (let j = 0; j <= 6; j++) { const t = j / 6; pts.push([x * (1 + t * (o.flare || 0.3)), 0.02 - t * L * 2 * l, -0.012 * j, w * (o.taper ? 1 - t * o.taper : 1 + t * 0.35), 0.09]); }
    b.add(strand(pts, 6), color, { bone: B.cape1, skin: sk, glow: o.glow || 0 });
  }
}
export function wingBat(b, P, skin, bone1) {
  for (const s of [1, -1]) {
    const w1 = s > 0 ? B.wL1 : B.wR1, w2 = s > 0 ? B.wL2 : B.wR2, L = P.wing || 0.7;
    b.add(strand([[0, 0, 0, 0.045], [s * L * 0.5, 0.2, 0, 0.034], [s * L, 0.0, 0, 0.034]], 5, [0, 0, 1]), bone1, { bone: w1 });
    b.add(cone(0.03, 0.16, 5), '#f2e3c8', { bone: w2, p: [0, 0.1, 0] });
    b.add(strand([[0, 0, 0, 0.034], [s * 0.5, 0.12, 0, 0.022], [s * 1.05, -0.25, 0, 0.004]], 5, [0, 0, 1]), bone1, { bone: w2 });
    const tri = (pts, bone) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); b.add(g, skin, { bone, tint: (x, y) => (y < -0.3 ? shade(skin, -0.35) : skin) }); };
    tri([[0, 0, 0], [s * L * 0.5, 0.18, 0], [s * L * 0.45, -0.62, 0], [s * L * 0.5, 0.18, 0], [s * L, 0, 0], [s * L * 0.45, -0.62, 0], [s * L, 0, 0], [s * L, -0.85, 0], [s * L * 0.45, -0.62, 0], [0, 0, 0], [s * L * 0.45, -0.62, 0], [0, -0.4, 0]], w1);
    tri([[0, 0, 0], [s * 0.5, 0.11, 0], [s * 0.45, -0.62, 0], [0, 0, 0], [s * 0.45, -0.62, 0], [0, -0.85, 0], [s * 0.5, 0.11, 0], [s * 1.05, -0.25, 0], [s * 0.45, -0.62, 0]], w2);
  }
}
function wingFeather(b, P, color, tip) {
  for (const s of [1, -1]) {
    const w1 = s > 0 ? B.wL1 : B.wR1, w2 = s > 0 ? B.wL2 : B.wR2, L = P.wing;
    b.add(strand([[0, 0, 0, 0.05], [s * L * 0.5, 0.16, 0, 0.055], [s * L, 0.1, 0, 0.045]], 5, [0, 0, 1]), color, { bone: w1 });
    b.add(strand([[0, 0.1, 0, 0.045], [s * 0.35, 0.16, 0, 0.03], [s * 0.6, 0.1, 0, 0.01]], 5, [0, 0, 1]), color, { bone: w2 });
    const feather = (bone, x, y, len, ang, i) => {
      const g = strand([[0, 0, 0, 0.05, 0.12], [0, -len * 0.5, 0, 0.085, 0.1], [0, -len * 0.85, 0, 0.06, 0.1], [0, -len, 0, 0.004, 0.1]], 5);
      b.add(g, color, { bone, p: [s * x, y, -0.02 * (i % 3)], r: [0, 0, s * ang], tint: (a, c) => (Math.hypot(a - s * x, c - y) > len * 0.62 ? tip : color) });
    };
    for (let i = 0; i < 6; i++) feather(w1, 0.06 + (i / 5) * L * 0.9, 0.08, 0.55 + i * 0.07, 0.12 + i * 0.05, i);
    for (let i = 0; i < 8; i++) feather(w2, 0.02 + (i / 7) * 0.55, 0.12, 1.02 + Math.sin(i * 0.5) * 0.16, 0.36 + i * 0.14, i);
  }
}
export function horns(b, bone, color, k = 1, y = HY + 0.09, tip = '#f7d9b0') {
  for (const s of [1, -1]) b.add(strand([[s * 0.06, y, 0.03, 0.036 * k], [s * 0.15 * k, y + 0.09 * k, 0.0, 0.032 * k], [s * 0.2 * k, y + 0.22 * k, -0.02, 0.022 * k], [s * 0.15 * k, y + 0.36 * k, 0.04, 0.003]], 6), color, { bone, tint: (x, yy) => (yy > y + 0.24 * k ? tip : color) });
}

// ---------------------------------------------------------------- characters
export function hero() {
  const P = { ...HUMAN, capeLen: 0.42, wing: 0.62 }, b = new Builder(boneOrigins(P));
  const robe = '#2a2438', dark = '#1c1828', trim = '#ff8f3f', hair = '#17131f';
  legs(b, P, '#241f30', '#14111c');
  torso(b, P, robe, { w: 0.195 });
  collar(b, P, trim, '#f3e7d6');
  arms(b, P, robe, { wide: 0.115, trim, trimGlow: 0.35, shoulder: dark });
  for (const s of [1, -1]) b.add(cone(0.12, 0.13, 7), dark, { bone: s > 0 ? B.armL : B.armR, p: [s * 0.015, 0.03, 0], s: [1.1, 0.75, 1.1], r: [0, 0, -s * 0.25] });
  skirt(b, P, robe, { len: 0.84, bot: 0.4, gap: 1.0, trim, trimGlow: 0.35 });
  belt(b, trim, 0.168, true, 0.15);
  b.add(torus(0.04, 0.012, 12, 5), '#ffe2b0', { bone: B.hips, p: [0, 0.05, 0.142], glow: 0.8 });
  head(b, { eye: '#ff8a2a', eyeGlow: 1, ears: 1 });
  hairCap(b, hair); longHair(b, P, hair, { len: 0.95, locks: 8 });
  for (const [x, l] of [[0, 0.5], [0.045, 0.42], [-0.045, 0.44]]) b.add(strand([[0, HY + 0.13, -0.06, 0.03], [x * 0.6, HY + 0.2, -0.13, 0.045], [x * 1.4, HY + 0.12, -0.23, 0.04, 0.7], [x * 2, HY + 0.14 - l, -0.25, 0.004]], 5), hair, { bone: B.head, skin: hairSkin(P) });
  b.add(torus(0.034, 0.014, 10, 5), trim, { bone: B.head, p: [0, HY + 0.15, -0.075], r: [0.75, 0, 0], glow: 0.3 });
  b.add(torus(0.085, 0.034, 14, 6), trim, { bone: B.chest, p: [0, P.shY + 0.045, 0.005], r: [PI / 2 + 0.12, 0, 0], s: [1, 1, 0.9] });
  cape(b, P, trim, { strips: [[0.075, 0.06, 1.15], [-0.05, 0.05, 0.9]], taper: 0.35, flare: 1.2, glow: 0.12 });
  sword(b, B.weapon, { core: '#ffb070' });
  sword(b, B.fly, { k: 1.75, len: 1.05, w: 0.075, p: [0, 0.055, -1.15], core: '#ffb070', glow: 0.4 });
  // demon form pieces stay at scale 0 until setDemonForm(true)
  horns(b, B.form, '#3a0d18', 1.05, HY + 0.09, '#ff5a4a');
  for (const s of [1, -1]) b.add(ball(0.02, 6, 5), '#ff2a3a', { bone: B.form, p: [s * 0.043, HY + 0.012, 0.118], s: [1.3, 0.7, 0.4], glow: 1, ink: 0 });
  wingBat(b, P, '#7a1228', '#2a0b14');
  return finish(b, P);
}
export function elder() {
  const P = { ...HUMAN, hip: 0.86, thigh: 0.39, shin: 0.39, capeLen: 0.4 }, b = new Builder(boneOrigins(P));
  legs(b, P, '#6b5a48', '#3a2c22'); torso(b, P, '#8a6f4e', { w: 0.19 }); collar(b, P, '#e8d9b8', '#f5efe0');
  arms(b, P, '#8a6f4e', { wide: 0.13, trim: '#e8d9b8' }); skirt(b, P, '#8a6f4e', { len: 0.78, bot: 0.34, gap: 0.35, trim: '#e8d9b8' }); belt(b, '#4a6b52', 0.17);
  head(b, { brow: '#f4f4f0' }); hairCap(b, '#eeeae4', { bangs: false });
  b.add(ball(0.055, 8, 6), '#eeeae4', { bone: B.head, p: [0, HY + 0.17, -0.05] });
  b.add(cyl(0.008, 0.008, 0.24, 5), '#6b3a22', { bone: B.head, p: [0, HY + 0.17, -0.05], r: [0, 0, 1.4] });
  for (const [x, l, r] of [[0, 0.42, 0.05], [0.04, 0.32, 0.035], [-0.04, 0.32, 0.035]]) b.add(strand([[x, HY - 0.075, 0.1, r * 0.7, 0.7], [x * 1.5, HY - 0.17, 0.13, r, 0.6], [x, HY - 0.08 - l, 0.12, 0.004, 0.6]], 6), '#f7f4ee', { bone: B.head });
  for (const s of [1, -1]) b.add(strand([[s * 0.04, HY + 0.035, 0.115, 0.012], [s * 0.1, HY + 0.02, 0.115, 0.012], [s * 0.125, HY - 0.07, 0.11, 0.003]], 4), '#f7f4ee', { bone: B.head });
  b.add(cyl(0.022, 0.028, 1.65, 6), '#5a3a22', { bone: B.weapon, r: [0, 0, 0], p: [0, 0.18, 0] });
  b.add(torus(0.1, 0.024, 12, 5, 4.6), '#5a3a22', { bone: B.weapon, p: [0, 1.08, 0], r: [0, 0, -0.7] });
  b.add(ball(0.035, 7, 5), '#ffcf7a', { bone: B.weapon, p: [0, 1.08, 0], glow: 1 });
  return finish(b, P);
}
export function master() {
  const P = { ...HUMAN, capeLen: 0.5 }, b = new Builder(boneOrigins(P));
  const white = '#eef2fb', blue = '#3f6fb5';
  legs(b, P, '#cdd6ea', '#2c3e66'); torso(b, P, white, { w: 0.2 }); collar(b, P, blue, '#dfe8fa');
  arms(b, P, white, { wide: 0.15, trim: blue, shoulder: blue }); skirt(b, P, white, { len: 0.88, bot: 0.42, gap: 0.5, trim: blue }); belt(b, blue, 0.172);
  head(b, { eye: '#4a90ff', eyeGlow: 0.6 }); hairCap(b, '#8d93a8'); longHair(b, P, '#8d93a8', { len: 0.8 });
  b.add(cyl(0.045, 0.06, 0.12, 6), '#d9b45a', { bone: B.head, p: [0, HY + 0.18, -0.03] });
  b.add(strand([[0, HY - 0.08, 0.105, 0.025, 0.6], [0, HY - 0.2, 0.12, 0.022, 0.6], [0, HY - 0.32, 0.11, 0.003, 0.6]], 5), '#8d93a8', { bone: B.head });
  cape(b, P, blue, { strips: [[0, 0.21, 1.15]] });
  sword(b, B.weapon, { guard: '#d9b45a', core: '#9fd0ff' });
  return finish(b, P);
}
export function bandit(color) {
  const P = { ...HUMAN, shX: 0.225, capeLen: 0.3 }, b = new Builder(boneOrigins(P));
  const cloth = shade(color, 0.08), dark = shade(color, -0.45), red = '#b8432f';
  legs(b, P, dark, '#2a1d18', { r: 0.1 });
  torso(b, P, cloth, { w: 0.23, d: 0.72 });
  collar(b, P, '#d8b98a', '#e0a886', 0.23, 0.165);
  arms(b, P, cloth, { r: 0.07, fore: '#dba685', cuff: '#d9cbb0', skin: '#dba685' });
  b.add(ball(0.135, 7, 5), '#5a4030', { bone: B.armL, p: [0.02, 0.03, 0], s: [1.05, 0.8, 1.1], flat: true });
  skirt(b, P, cloth, { len: 0.46, bot: 0.3, gap: 0.8, jag: 0.12, trim: null }); belt(b, red, 0.195);
  head(b, { skin: '#dba685', eye: '#1a0f0a' });
  b.add(ball(0.132, 10, 7), '#2a1a14', { bone: B.head, p: [0, HY + 0.01, -0.03], s: [0.95, 1, 0.9] });
  b.add(cyl(0.128, 0.11, 0.11, 10), red, { bone: B.head, p: [0, HY - 0.07, 0.012], s: [0.93, 1, 1.08] });
  b.add(cone(0.42, 0.24, 14), '#d9b36a', { bone: B.head, p: [0, HY + 0.17, -0.01], r: [-0.08, 0, 0], tint: (x, y, z) => (Math.floor(Math.atan2(x, z) * 9) % 2 ? '#e3c07a' : '#c29a55') });
  cape(b, P, red, { strips: [[0.05, 0.05, 1.2], [-0.03, 0.045, 1]], taper: 0.3, flare: 1.4 });
  sword(b, B.weapon, { len: 0.8, w: 0.075, tip: 0.35, curve: 0.13, color: '#c9ccd2', guard: '#8a6a30', glow: 0 });
  return finish(b, P);
}
export function elf(color) {
  const P = { ...HUMAN, hip: 1.04, thigh: 0.48, shin: 0.48, shX: 0.18, capeLen: 0.55 }, b = new Builder(boneOrigins(P));
  const dark = shade(color, -0.4), gold = '#e9c46a', skin = '#ffe0c4', hair = '#f4dc8c';
  legs(b, P, '#e8e0c8', dark); torso(b, P, color, { w: 0.18, skin }); collar(b, P, gold, '#f7f3e4', 0.18, 0.125);
  arms(b, P, '#f2ecd8', { r: 0.054, cuff: gold, shoulder: color, skin });
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) b.add(bladeGeo(0.24 - i * 0.03, 0.06, 0.012, 0.6), i % 2 ? gold : color, { bone: s > 0 ? B.armL : B.armR, p: [s * 0.02, 0.06 - i * 0.03, 0], r: [0.1, s * PI / 2, -s * (0.1 + i * 0.35)] });
  skirt(b, P, color, { len: 0.62, bot: 0.27, gap: 0.7, trim: gold, jag: 0 }); belt(b, dark, 0.158);
  head(b, { skin, eye: '#3fd07a', eyeGlow: 0.8, brow: '#c9a04a', ears: 'long' }); hairCap(b, hair); longHair(b, P, hair, { len: 0.78, w: 0.1 });
  b.add(torus(0.128, 0.011, 16, 4), gold, { bone: B.head, p: [0, HY + 0.062, -0.002], r: [PI / 2 - 0.12, 0, 0], glow: 0.3 });
  cape(b, P, dark, { strips: [[0, 0.16, 1]] });
  b.add(cyl(0.016, 0.016, 2.1, 6), '#7a5532', { bone: B.weapon, r: [PI / 2, 0, 0], p: [0, 0, 0.2] });
  b.add(bladeGeo(0.5, 0.06, 0.016, 0.5), '#eafff0', { bone: B.weapon, p: [0, 0, 1.22], glow: 0.4 });
  b.add(cone(0.07, 0.12, 5), color, { bone: B.weapon, p: [0, 0, 1.18], r: [PI / 2, 0, 0] });
  return finish(b, P);
}
export function demon(color) {
  const P = { ...HUMAN, hip: 1.1, thigh: 0.52, shin: 0.5, shX: 0.3, shY: 0.3, chest: 0.24, upper: 0.36, fore: 0.36, head: 0.36, headZ: 0.05, wing: 0.85, legX: 0.14, bound: 3.4 };
  const b = new Builder(boneOrigins(P)), dark = shade(color, -0.6), horn = '#2b1a20', hot = '#ffb347';
  legs(b, P, dark, '#1d1016', { r: 0.12 });
  torso(b, P, color, { w: 0.285, d: 0.7, skin: color });
  for (const s of [1, -1]) {
    b.add(box(0.2, 0.15, 0.06), shade(color, 0.02), { bone: B.chest, p: [s * 0.108, P.shY - 0.07, 0.165], r: [-0.16, s * 0.28, s * 0.08], ink: 0.5 });
    b.add(cone(0.1, 0.3, 6), horn, { bone: s > 0 ? B.armL : B.armR, p: [s * 0.08, 0.13, 0], r: [0, 0, -s * 0.7] });
  }
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) b.add(ball(0.05, 6, 5), shade(color, 0.05), { bone: B.spine, p: [s * 0.055, 0.18 - i * 0.085, 0.165], s: [1, 0.75, 0.5], ink: 0 });
  b.add(strand([[-0.13, 0.34, 0.2, 0.012], [0, 0.22, 0.235, 0.018], [0.13, 0.34, 0.2, 0.012]], 4), hot, { bone: B.spine, glow: 1, ink: 0 });
  arms(b, P, color, { r: 0.088, fore: dark, skin: dark });
  for (const [s, , f, h] of SIDES) {
    b.add(torus(0.095, 0.022, 10, 5), '#c98a3a', { bone: f, p: [0, -0.2, 0], r: [PI / 2, 0, 0] });
    for (let i = -1; i <= 1; i++) b.add(cone(0.022, 0.22, 4), '#f4e2c4', { bone: h, p: [i * 0.035, -0.17, 0.03], r: [PI - 0.35, 0, 0] });
  }
  skirt(b, P, '#2a1218', { len: 0.62, top: 0.22, bot: 0.36, gap: 1.6, jag: 0.22 }); belt(b, '#c98a3a', 0.225, false);
  b.add(ball(0.06, 7, 5), '#e8dcc4', { bone: B.hips, p: [0, 0.05, 0.18], s: [1, 1.15, 0.7] });
  head(b, { skin: color, eye: hot, eyeGlow: 1, ears: 'long' }); horns(b, B.head, horn, 1.55);
  hairCap(b, '#1a0d14', { bangs: false }); longHair(b, P, '#1a0d14', { len: 0.6, side: false });
  wingBat(b, P, shade(color, -0.35), '#2b0f18');
  const T = chain([B.t1, B.t2, B.t3], [0, -0.42, -0.84]);
  b.add(strand([[0, 0, 0, 0.055], [0, 0, -0.42, 0.042], [0, 0, -0.84, 0.03], [0, 0, -1.25, 0.012]], 6), color, { bone: B.t1, skin: (x, y, z, o) => T(x, z, y, o) });
  b.add(cone(0.09, 0.22, 4), '#2b0f18', { bone: B.t3, p: [0, 0, -0.45], r: [-PI / 2, 0, 0], s: [1, 1, 0.4] });
  return finish(b, P);
}
export function celestial(color) {
  const P = { ...HUMAN, hip: 1.14, thigh: 0.53, shin: 0.53, shX: 0.215, upper: 0.32, fore: 0.31, wing: 0.75, capeLen: 0.6, bound: 3.4 };
  const b = new Builder(boneOrigins(P)), white = blend('#ffffff', color, 0.18), deep = blend(color, '#4a4390', 0.45), gold = '#ffd98a', skin = '#ffe6dc', locks = blend(color, '#5a4fb0', 0.35);
  legs(b, P, white, gold); torso(b, P, white, { w: 0.2, skin }); 
  b.add(ball(0.2, 12, 8), gold, { bone: B.chest, p: [0, 0.1, 0.01], s: [1.04, 0.86, 0.72] });
  b.add(cone(0.05, 0.1, 4), color, { bone: B.chest, p: [0, 0.12, 0.15], r: [PI, 0, 0], s: [1, 1.3, 0.5], glow: 1 });
  arms(b, P, white, { wide: 0.15, trim: gold, shoulder: gold, skin });
  for (const s of [1, -1]) b.add(ball(0.14, 8, 5), gold, { bone: s > 0 ? B.armL : B.armR, p: [s * 0.03, 0.04, 0], s: [1.15, 0.7, 1] });
  skirt(b, P, white, { len: 1.15, bot: 0.42, gap: 0.55, trim: gold, trimGlow: 0.3 }); belt(b, deep, 0.172);
  head(b, { skin, eye: '#4b34d8', eyeGlow: 0.8, brow: '#5a4a90' }); hairCap(b, locks); longHair(b, P, locks, { len: 0.95 });
  b.add(torus(0.3, 0.018, 28, 5), gold, { bone: B.head, p: [0, HY + 0.1, -0.16], glow: 1 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; b.add(cone(0.022, 0.13, 4), gold, { bone: B.head, p: [Math.cos(a) * 0.37, HY + 0.1 + Math.sin(a) * 0.37, -0.16], r: [0, 0, a - PI / 2], glow: 1 }); }
  wingFeather(b, P, '#ffffff', blend('#ffffff', color, 0.85));
  b.add(cyl(0.018, 0.018, 2.0, 6), gold, { bone: B.weapon, r: [PI / 2, 0, 0], p: [0, 0, 0.2] });
  b.add(bladeGeo(0.7, 0.09, 0.02, 0.6), color, { bone: B.weapon, p: [0, 0, 1.18], glow: 0.9 });
  for (const s of [1, -1]) b.add(bladeGeo(0.32, 0.035, 0.015, 0.7), gold, { bone: B.weapon, p: [0, s * 0.03, 1.18], r: [-s * 0.75, 0, 0] });
  return finish(b, P);
}
export function golem(color) {
  const P = { ...HUMAN, hip: 1.02, thigh: 0.44, shin: 0.4, foot: 0.15, shX: 0.62, shY: 0.52, chest: 0.34, spine: 0.14, upper: 0.66, fore: 0.66, head: 0.5, headZ: 0.3, legX: 0.3, bound: 4 };
  const b = new Builder(boneOrigins(P)), hot = '#ffc04a', c2 = shade(color, 0.12), c3 = shade(color, -0.3), moss = '#7f9a4a';
  const R = (bone, r, seed, p, s, col = color) => b.add(rock(r, seed, 1), col, { bone, p, s, flat: true });
  R(B.hips, 0.4, 1, [0, 0.02, 0], [1.05, 0.7, 0.85], c3); R(B.spine, 0.42, 2, [0, 0.16, 0.02], [1.05, 0.8, 0.9], c3);
  R(B.chest, 0.72, 3, [0, 0.3, 0.02], [1.12, 0.88, 0.82]); R(B.chest, 0.4, 4, [0.36, 0.62, -0.12], [1.1, 0.8, 1], c2); R(B.chest, 0.38, 5, [-0.38, 0.6, -0.1], [1.1, 0.85, 1], c2);
  b.add(ball(0.42, 8, 5), moss, { bone: B.chest, p: [0.1, 0.68, -0.2], s: [1.3, 0.45, 1], flat: true });
  for (let i = 0; i < 4; i++) b.add(cone(0.12, 0.5 - i * 0.05, 5), '#d9b36a', { bone: B.chest, p: [-0.4 + i * 0.27, 0.86 - Math.abs(i - 1.5) * 0.08, -0.32], r: [-0.55, 0, 0.3 - i * 0.2], flat: true });
  b.add(ball(0.17, 8, 6), hot, { bone: B.chest, p: [0, 0.3, 0.53], glow: 1 }); b.add(torus(0.22, 0.06, 8, 4), c3, { bone: B.chest, p: [0, 0.3, 0.5], flat: true });
  for (const [x0, y0, x1, y1] of [[0.12, 0.42, 0.4, 0.62], [-0.12, 0.42, -0.42, 0.55], [0.08, 0.16, 0.26, -0.08], [-0.08, 0.16, -0.22, -0.1]]) b.add(strand([[x0, y0, 0.55, 0.03], [(x0 + x1) / 2 + 0.05, (y0 + y1) / 2, 0.56, 0.026], [x1, y1, 0.44, 0.012]], 4), hot, { bone: B.chest, glow: 1, ink: 0 });
  R(B.head, 0.27, 6, [0, 0.14, 0.05], [1, 0.95, 1], c2); b.add(box(0.46, 0.12, 0.2), c3, { bone: B.head, p: [0, 0.24, 0.2], flat: true });
  R(B.head, 0.2, 7, [0, -0.02, 0.18], [1.15, 0.6, 0.9], c3);
  for (const s of [1, -1]) b.add(ball(0.05, 6, 5), hot, { bone: B.head, p: [s * 0.11, 0.14, 0.31], s: [1.3, 0.7, 0.6], glow: 1, ink: 0 });
  let n = 10;
  for (const [s, a, f, h, t, k, ft] of SIDES) {
    R(a, 0.34, n++, [s * 0.06, 0.02, 0], [1.05, 0.95, 1], c2); R(a, 0.23, n++, [0, -0.36, 0], [1, 1.45, 1], c3);
    R(f, 0.3, n++, [0, -0.28, 0.02], [1.05, 1.35, 1.05]); R(h, 0.34, n++, [0, -0.12, 0.05], [1, 0.95, 1.1], c2);
    b.add(torus(0.3, 0.035, 9, 4), hot, { bone: f, p: [0, -0.3, 0.02], r: [PI / 2, 0, 0], glow: 1, ink: 0 });
    R(t, 0.25, n++, [0, -0.2, 0], [1, 1.3, 1], c3); R(k, 0.26, n++, [0, -0.2, 0], [1, 1.2, 1]); R(ft, 0.27, n++, [0, -0.02, 0.09], [1, 0.55, 1.35], c3);
  }
  return finish(b, P);
}
export function reaper(color) {
  const P = { ...HUMAN, hip: 1.3, thigh: 0.5, shin: 0.5, shX: 0.3, shY: 0.3, chest: 0.26, upper: 0.42, fore: 0.42, head: 0.36, headZ: 0.08, capeLen: 0.75, bound: 4 };
  const b = new Builder(boneOrigins(P)), cloth = '#221c30', dark = '#120e1c', bone = blend(color, '#fff8e8', 0.5), soul = '#a58bff';
  torso(b, P, cloth, { w: 0.27, d: 0.66, skin: dark });
  for (let i = 0; i < 4; i++) b.add(torus(0.17 - i * 0.014, 0.017, 10, 4, PI), bone, { bone: B.chest, p: [0, 0.18 - i * 0.075, 0.055], r: [PI / 2, 0, 0], s: [1, 1, 1] });
  b.add(ball(0.06, 7, 5), soul, { bone: B.chest, p: [0, 0.07, 0.19], glow: 1 });
  skirt(b, P, cloth, { len: 1.32, top: 0.24, bot: 0.62, gap: 0, jag: 0.42, seg: 22 }); skirt(b, P, dark, { len: 1.05, top: 0.27, bot: 0.66, gap: 0.9, jag: 0.36, seg: 20 });
  b.add(cyl(0.245, 0.25, 0.09, 12), '#8d7bd6', { bone: B.hips, p: [0, 0.05, 0], s: [1, 1, 0.76] });
  arms(b, P, cloth, { r: 0.075, wide: 0.24, trim: '#8d7bd6', skin: bone, shoulder: dark });
  for (const [s, a, , h] of SIDES) {
    b.add(ball(0.2, 8, 5), dark, { bone: a, p: [s * 0.03, 0.05, 0], s: [1.2, 0.65, 1.05] });
    b.add(cone(0.06, 0.34, 5), bone, { bone: a, p: [s * 0.14, 0.2, 0], r: [0, 0, -s * 0.65] });
    for (let i = -1; i <= 1; i++) b.add(cone(0.016, 0.16, 4), bone, { bone: h, p: [i * 0.03, -0.12, 0.02], r: [PI, 0, 0] });
  }
  b.add(ball(0.125, 12, 9), bone, { bone: B.head, p: [0, HY + 0.02, 0.03], s: [0.95, 1.05, 1] }); b.add(box(0.12, 0.09, 0.1), bone, { bone: B.head, p: [0, HY - 0.095, 0.085] });
  for (const s of [1, -1]) { b.add(ball(0.037, 7, 5), '#0d0814', { bone: B.head, p: [s * 0.048, HY + 0.015, 0.135], s: [1, 1.05, 0.5], ink: 0 }); b.add(ball(0.017, 6, 5), soul, { bone: B.head, p: [s * 0.048, HY + 0.012, 0.153], glow: 1, ink: 0 }); }
  for (let i = -2; i <= 2; i++) b.add(box(0.006, 0.05, 0.006), '#0d0814', { bone: B.head, p: [i * 0.02, HY - 0.085, 0.137], ink: 0 });
  b.add(new THREE.SphereGeometry(0.2, 14, 10, 0.95 + PI / 2, PI * 2 - 1.9), dark, { bone: B.head, p: [0, HY + 0.02, -0.01], s: [0.95, 1.25, 1.08] });
  b.add(cone(0.12, 0.36, 7), dark, { bone: B.head, p: [0, HY + 0.2, -0.18], r: [-1.15, 0, 0] });
  for (const s of [1, -1]) b.add(strand([[s * 0.1, HY + 0.22, 0, 0.03], [s * 0.2, HY + 0.34, -0.02, 0.026], [s * 0.2, HY + 0.52, 0.02, 0.003]], 5), bone, { bone: B.head });
  cape(b, P, dark, { strips: [[0, 0.3, 1.1], [0.18, 0.12, 1.25], [-0.18, 0.12, 1.2]], flare: 0.8 });
  b.add(cyl(0.026, 0.03, 2.9, 7), '#3b2b46', { bone: B.weapon, r: [PI / 2, 0, 0], p: [0, 0, 0.45] });
  const crescent = strand([[0, 0.12, 1.86, 0.05, 0.25], [0, -0.3, 1.98, 0.17, 0.12], [0, -0.8, 1.92, 0.16, 0.1], [0, -1.25, 1.66, 0.1, 0.1], [0, -1.55, 1.25, 0.004, 0.1]], 6, [0, 0, 1]);
  b.add(crescent, color, { bone: B.weapon, glow: 0.35 });
  b.add(strand([[0, -0.1, 1.79, 0.012], [0, -0.75, 1.76, 0.02], [0, -1.2, 1.54, 0.014], [0, -1.53, 1.24, 0.004]], 4), soul, { bone: B.weapon, glow: 1, ink: 0 });
  b.add(ball(0.08, 7, 5), bone, { bone: B.weapon, p: [0, 0, 1.86] });
  return finish(b, P);
}
