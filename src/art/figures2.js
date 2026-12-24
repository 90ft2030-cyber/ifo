// The rest of the cast: elf, celestial, elder, master, golem, reaper on the bones of world/rig.js; fox, wolf, dragon on those of world/creatures.js.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from '../world/toon.js';
import { B, HUMAN, boneOrigins } from '../world/rig.js';
import { Q, TSEG, dragonRig, quadRig } from '../world/creatures.js';
import { SIDES, chain, done, facePatch, faceTexture, hairSkin, hand, headPrims, mixC, put, roundFace, skirtSkin, smooth } from './figures.js';
import { drape, egg, getDetail, lock, rod, sculpt, sheet } from './sculpt.js';

const { sin, cos, PI, abs, max, min, hypot } = Math;
const still = (bone) => (x, y, z, o) => { o[0] = bone; o[4] = 1; };
const lerp = (a, b, t) => a + (b - a) * t;
// round parts with fewer sides on low quality
const { Builder, blend, cone, shade } = T, lite = () => getDetail() > 2.6, few = (n, least) => (lite() ? max(least, Math.round(n * 0.62)) : n);
const ball = (r, w = 10, h = 8) => T.ball(r, few(w, 6), few(h, 4)), cyl = (a, b, h, seg = 8, open) => T.cyl(a, b, h, few(seg, 6), open), torus = (r, t, seg = 24, tube = 6, arc) => T.torus(r, t, few(seg, 7), few(tube, 3), arc), strand = (pts, radial = 5, up) => T.strand(pts, few(radial, 3), up);
/** Leave out the triangles whose three corners are all hidden (under hair, a hood, armour). */
function cull(geo, hidden) {
  const p = geo.attributes.position, I = geo.index.array, keep = [], h = (i) => hidden(p.getX(i), p.getY(i), p.getZ(i));
  for (let i = 0; i < I.length; i += 3) if (!(h(I[i]) && h(I[i + 1]) && h(I[i + 2]))) keep.push(I[i], I[i + 1], I[i + 2]);
  geo.setIndex(keep); return geo;
}
const fist = (F, s, h, color, k = 1) => put(F.b, hand(F.O[h], s, h, k), 0.0064, color, { ink: 0.55, glow: 3, most: (lite() ? 0.0145 : 0.0108) * k });
const start = (P) => { const O = boneOrigins(P), b = new Builder(O); return { P, O, b, at: (i, x = 0, y = 0, z = 0) => [O[i].x + x, O[i].y + y, O[i].z + z], H: O[B.head], C: O[B.chest].y }; };

/** Lean everything `make` adds to the weapon bone outwards, away from the face. */
function leaning(F, k, make) {
  const { b } = F, from = b.pos.length, O = F.O[B.weapon]; make();
  for (let i = from; i < b.pos.length; i += 3) b.pos[i] -= (b.pos[i + 2] - O.z) * k;
}
/** Tear the lower edge of hanging cloth. */
function tear(geo, below, depth, seed = 0) {
  const q = geo.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i); if (y > below) continue; const a = Math.atan2(q.getX(i), q.getZ(i)); q.setY(i, y + depth * abs(sin(a * 7.3 + seed) * sin(a * 3.1 + seed * 2) + 0.35 * sin(a * 17 + seed))); }
  geo.computeVertexNormals(); return geo;
}

// ---------------------------------------------------------------- parts shared by the people
/** Trunk in the hero's proportions, hung on this skeleton's own bones. */
function trunk({ O, P, C }, w = 1, d = 1) {
  const s = O[B.spine].y, h = O[B.hips].y, x = P.shX - 0.05;
  return [egg([0, C + 0.115, 0.004], [0.172 * w, 0.16, 0.112 * d], B.chest, 0.07), egg([0, s + 0.09, 0.004], [0.13 * w, 0.16, 0.092 * d], B.spine, 0.08), egg([0, h + 0.02, 0], [0.152 * w, 0.11, 0.108 * d], B.hips, 0.06),
    rod([-x, C + 0.215, -0.01], [x, C + 0.215, -0.01], 0.062, 0.062, B.chest, 0.05), rod([0, C + 0.19, -0.012], [0, C + 0.265, -0.012], 0.1, 0.058, B.chest, 0.05)];
}
/** Add a trunk and return rays against it, to lay cloth on it. front(x, y) -> z, round(angle, y) -> radius. */
function dressed({ b }, prims, step, color, top) {
  const { geo, skin } = sculpt(prims, step); b.add(geo, color, { bone: 0, skin });
  const shell = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), from = new THREE.Vector3(), into = new THREE.Vector3();
  const front = (x, y) => { ray.set(from.set(x, y, 1), into.set(0, 0, -1)); const h = ray.intersectObject(shell)[0], neck = 0.004 + Math.sqrt(max(0, 0.064 ** 2 - x * x)); return y > top ? max(h ? h.point.z : 0, neck) : h ? h.point.z : neck; };
  const round = (a, y) => { into.set(-sin(a), 0, -cos(a)); ray.set(from.set(sin(a), y, cos(a)), into); const h = ray.intersectObject(shell)[0]; return h ? 1 - h.distance : 0.08; };
  return { front, round };
}
const trunkSkin = ({ C }) => (x, y, z, o) => { const t = smooth(C - 0.08, C + 0.08, y); o[0] = B.chest; o[4] = t; o[1] = y > C - 0.18 ? B.spine : B.hips; o[5] = 1 - t; };
/** Collar bands crossing over the chest: [side, drop, width, colour, lift]. */
function collar(F, front, bands, { len = 0.35 } = {}) {
  for (const [s, dy, w, color, lift] of bands) F.b.add(sheet((u, v) => { const q = (u - 0.5) * w, x = s * (0.06 - 0.12 * v * (len / 0.35) + q * 0.95), y = F.C + 0.305 - len * v + q * 0.34 + dy; return [x, y, front(x, y) + lift + (lite() ? 0.005 : 0)]; }, 4, lite() ? 36 : 24), color, { bone: 0, skin: trunkSkin(F), ink: 0.4 });
}
const neck = (F, color, r = 0.05) => put(F.b, [rod([0, F.H.y - 0.06, F.H.z * 0.4], [0, F.H.y + 0.07, F.H.z + 0.006], r, r * 0.94, B.head, 0.02)], 0.011, color, { ink: 0.4, glow: 3, tint: (x, y) => mixC(color, blend(color, '#8a4a44', 0.5), smooth(F.H.y + 0.025, F.H.y + 0.045, y)) });
function nape(F, color, trim) { // standing collar behind the neck
  const g = (y0, h, r0, us, vs) => sheet((u, v) => { const a = 1.15 + u * (2 * PI - 2.3), r = r0 + v * h * 0.3; return [sin(a) * r * 1.05, F.C + y0 + v * h * (0.55 + 0.45 * -cos(a)), cos(a) * r]; }, us, vs);
  F.b.add(g(0.26, 0.1, 0.066, 28, 4), color, { bone: 0, skin: still(B.chest) }); if (trim) F.b.add(sheet((u, v) => { const a = 1.15 + u * (2 * PI - 2.3), r = 0.0985; return [sin(a) * r * 1.05, F.C + 0.345 + (v - 0.5) * 0.016 - 0.045 * cos(a), cos(a) * r]; }, 28, 1), trim, { bone: 0, skin: still(B.chest), ink: 0 });
}
/** Fitted arm, wide sleeve with lining and hem, hand. */
function robeArm(F, [s, a, f, h], { robe, trim, lining, line, skin, top = 0.062, bot = 0.128, len = 0.3, under = robe, glow = 0, k = 1, hem = 0.9, back = 0.09 }) {
  const { b, at } = F;
  put(b, [rod(at(a, -s * 0.03), at(a, 0, -0.1), 0.064, 0.056, a, 0.04), rod(at(a, 0, -0.1), at(f), 0.056, 0.046, a, 0.03), rod(at(f), at(h, 0, 0.05), 0.046, 0.034, f, 0.03)], 0.014, robe, { tint: (x, y) => (y < F.O[f].y - 0.05 ? under : robe) });
  const sleeve = (grow, y1, color, o = {}) => b.add(drape({ top, bot, len: y1, pleats: 5, amp: 0.012, flat: 1.35, curve: 1.25, back, y0: 0.02, us: 34, vs: 9, off: grow, ...o }), color, { bone: f, s: [0.72, 1, 1], ink: o.ink ?? 1, glow: o.glow || 0 });
  sleeve(0, len, robe, { glow }); sleeve(0.0018, len, trim, { from: hem, vs: 2 }); sleeve(-0.007, len * 0.95, lining, { from: 0.35, vs: 4, ink: 0 }); if (line) sleeve(0.0022, len, line, { from: hem - 0.05, to: hem - 0.028, vs: 1, ink: 0 });
  fist(F, s, h, skin, k);
}
function legs(F, [s, , , , t, k, ft], { cloth, boot, cuff, r = 1, top = -0.1 }) {
  const { b, at } = F;
  put(b, [rod(at(t, 0, 0.02), at(k), 0.088 * r, 0.062, t, 0.04), rod(at(k), at(ft, 0, 0.1), 0.064, 0.05, k, 0.04)], 0.023, cloth);
  put(b, [rod(at(k, 0, top), at(ft, 0, 0.08), 0.066, 0.047, k, 0.03), rod(at(ft, 0, 0.05), at(ft, 0, -0.005, -0.012), 0.046, 0.043, ft, 0.03), rod(at(ft, 0, -0.012, 0.0), at(ft, 0, -0.022, 0.135), 0.04, 0.027, ft, 0.03)], 0.015, boot);
  if (cuff) b.add(torus(0.066, 0.009, 16, 5), cuff, { bone: k, p: [0, top, 0], r: [PI / 2, 0, 0], ink: 0.3 });
}
const hang = (F, o, color, x = {}) => F.b.add(drape({ flat: 0.84, ...o }), color, { bone: B.hips, skin: skirtSkin(o.len), ...x });
/** Coat skirt open in front: cloth, lining, hem, thin line above it, and the two front edges. */
function coat(F, o, { robe, lining, trim, line, glow = 0, edge = 0.11, hem = 0.93 }) {
  hang(F, o, robe, { glow }); hang(F, { ...o, off: -0.006 }, lining, { ink: 0 }); hang(F, { ...o, off: 0.002, from: hem, vs: 2 }, trim, { ink: 0 }); if (line) hang(F, { ...o, off: 0.003, from: hem - 0.045, to: hem - 0.03, vs: 1 }, line, { ink: 0 });
  for (const s of [1, -1]) F.b.add(sheet((u, v) => { const a = s * (o.gap / 2 + (u - 0.5) * edge / (0.5 + v * 0.7)), r = o.top + (o.bot - o.top) * v ** 0.8 + 0.012 + (sin(a * o.pleats) + 0.45 * sin(a * o.pleats * 2.3 + 1.7) + 0.3 * sin(a * 3 + 0.6)) * o.amp * (0.15 + v), k = 0.5 - 0.5 * cos(a); return [sin(a) * r, o.y0 - v * (o.len + (o.back || 0) * k), cos(a) * r * 0.84]; }, 2, 16), trim, { bone: B.hips, skin: skirtSkin(o.len), ink: 0.3 });
}
/** Cloth panel hanging in front of the belt. */
const panel = (F, w, len, color, z, x = {}) => F.b.add(sheet((u, v) => { const q = (u - 0.5) * 2; return [q * w * (1 + v * 0.25), 0.02 - v * len - (1 - abs(q)) * 0.05 * v, 0.142 + v * (x.lean ?? 0.17) - q * q * 0.018 + 0.008 * sin(v * 9 + q * 2) * v + z]; }, 8, 14), color, { bone: B.hips, skin: skirtSkin(0.8), ...x });
function belt(F, color, line, r = 0.166, h = 0.115) {
  F.b.add(drape({ top: r, bot: r + 0.004, len: h, y0: h, amp: 0.002, us: 46, vs: 3 }), color, { bone: B.hips });
  if (line) for (const y of [h - 0.003, 0.006]) F.b.add(drape({ top: r + 0.004, bot: r + 0.004, len: 0.012, y0: y + 0.006, amp: 0.0015, us: 46, vs: 1 }), line, { bone: B.hips, ink: 0.3 });
}
/** Skull and jaw; returns the shape for the painted face. */
function skull(F, skin, k = 1) {
  const { x: X, y: Y, z: Z } = F.H, hp = headPrims(F.H, k), hs = sculpt(hp, 0.0072, lite() ? 0.0145 : 0.0108);
  F.b.add(roundFace(cull(hs.geo, (x, y, z) => y > Y + 0.215 || (z < Z - 0.02 && y > Y + 0.08 && abs(x - X) < 0.08)), F.H), skin, { bone: 0, skin: still(B.head), ink: 0.6, glow: 3 }); return hp;
}
function cap(F, hair, k = 1) { // hair close to the skull
  const { x, y, z } = F.H, c = sculpt([egg([x, y + 0.184, z - 0.018], [0.098 * k, 0.108 * k, 0.112 * k], B.head, 0.02), egg([x, y + 0.11, z - 0.055], [0.082 * k, 0.1, 0.07 * k], B.head, 0.05), egg([x, y + 0.1, z + 0.098], [0.078, 0.128, 0.062], B.head, 0.012, true)], 0.0085, lite() ? 0.02 : 0.0148);
  F.b.add(c.geo, hair, { bone: 0, skin: still(B.head), glow: -1 });
}
const locks = (F, hair) => (pts, w, i, o = {}, skin) => F.b.add(lock(pts, w, o), shade(hair, 0.012 + ((i * 37) % 5) * 0.012), { bone: B.head, skin, glow: -1, ink: o.ink ?? 0.6 });
/** Fringe strands: [x at the root, x at the tip, y, z, width]. */
const fringe = (put1, list) => list.forEach(([x0, x1, y1, z1, w], i) => put1([[x0, 0.288, 0.02], [x0 + (x1 - x0) * 0.35, 0.272, 0.082], [x0 + (x1 - x0) * 0.8, 0.205, 0.116 - abs(x1) * 0.32], [x1, y1 + 0.03, z1]], w, i, { out: [0, 0.3, 1], fat: 0.45 }));
/** Long hair down the back, in layers of [count, length]. */
function mane(F, put1, layers, { w = 0.03, flare = 1, seg = 18 } = {}) {
  const hk = hairSkin(F.P);
  layers.forEach(([n, length], L) => { for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1, j = ((i * 53 + L * 17) % 11) / 11, len = length - abs(u) * 0.14 + j * 0.1, z = -0.1 - (1 - abs(u)) * 0.028 - L * 0.012, sw = (j - 0.5) * 0.06;
    put1([[u * 0.05, 0.268 - L * 0.02, -0.05], [u * 0.092, 0.2, z + abs(u) * 0.05], [u * 0.118 + sw * 0.3, 0.02, z + abs(u) * 0.045 - 0.012], [u * 0.15 * flare + sw, 0.2 - len * 0.55, z - 0.035 + abs(u) * 0.03], [u * 0.17 * flare - sw, 0.2 - len, z - 0.02 + j * 0.03]], w - L * 0.003, i + L * 5, { out: [u * 0.8, 0, -1], seg, fat: 0.5, thin: 0.4 }, hk);
  } });
}
const sideLocks = (put1, list) => { for (const s of [1, -1]) list.forEach(([x, y, z, w], i) => put1([[s * 0.04, 0.27, 0.03], [s * 0.088, 0.22, 0.054], [s * 0.1, 0.11, z + 0.016], [s * (x + 0.012), (y + 0.1) / 2, z + 0.018], [s * x, y, z]], w, i + 3, { out: [s, 0.2, 0.4], seg: 14, fat: 0.5 })); };
/** Blade with a ridge. f(t) -> [y1, z1, y2, z2, half thickness]: its two edges from root to tip; ridge: where the spine lies between them. */
function edge(n, f, ridge = 0.5) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const [y1, z1, y2, z2, t] = f(i / n), y = lerp(y1, y2, ridge), z = lerp(z1, z2, ridge); pos.push(0, y1, z1, t, y, z, 0, y2, z2, -t, y, z); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const q = i * 4 + k, r = i * 4 + ((k + 1) % 4); idx.push(q, q + 4, r, r, q + 4, r + 4); }
  idx.push(0, 1, 2, 0, 2, 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const q = g.toNonIndexed(); q.computeVertexNormals(); return q;
}
const spearhead = (z0, len, w, t, waist = 0.22) => edge(12, (u) => { const h = w * (u < waist ? 0.42 + 0.58 * sin((u / waist) * PI / 2) : cos(((u - waist) / (1 - waist)) * PI / 2) ** 0.8) + 0.0005; return [h, z0 + u * len, -h, z0 + u * len, t * (1 - u * 0.75)]; });
const alongZ = [PI / 2, 0, 0];

/** Painted face, 1024 px across 0.22 m like the hero's. open: how far the eyes are open. */
function paint(x, { iris, open = 1, tilt = 0, brow = {}, lash = '#1b1016', lip = '#8a3a3e', blush = 0.22, lines = 0, shadow = 0.7, draw } = {}) {
  const sh = x.createLinearGradient(0, 180, 0, 520); sh.addColorStop(0, `rgba(176,104,104,${shadow})`); sh.addColorStop(0.72, `rgba(196,124,116,${shadow * 0.5})`); sh.addColorStop(1, 'rgba(210,140,128,0)'); x.fillStyle = sh; x.fillRect(0, 120, 1024, 400);
  for (const s of [-1, 1]) {
    const bl = x.createRadialGradient(512 + s * 250, 650, 5, 512 + s * 250, 650, 110); bl.addColorStop(0, `rgba(236,120,104,${blush})`); bl.addColorStop(1, 'rgba(236,120,104,0)'); x.fillStyle = bl; x.fillRect(0, 500, 1024, 300);
    x.save(); x.translate(512 + s * 196, 520); x.scale(s, 1); x.rotate(-tilt); x.save(); x.scale(1, open);
    x.beginPath(); x.moveTo(-98, 34); x.bezierCurveTo(-66, -34, 20, -62, 112, -26); x.bezierCurveTo(96, 26, 52, 56, -6, 56); x.bezierCurveTo(-46, 56, -78, 50, -98, 34); x.closePath(); x.fillStyle = '#fbf6f2'; x.fill(); x.save(); x.clip();
    x.fillStyle = 'rgba(110,96,130,.42)'; x.fillRect(-120, -70, 260, 58); x.scale(1, 1 / open);
    const g = x.createLinearGradient(0, -60, 0, 62); iris.forEach((c, i) => g.addColorStop([0, 0.45, 1][i], c));
    x.fillStyle = lash; x.beginPath(); x.ellipse(6, 0, 52, 62, 0, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.ellipse(6, 0, 45, 55, 0, 0, 7); x.fill();
    x.fillStyle = 'rgba(18,8,14,.92)'; x.beginPath(); x.ellipse(6, -3, 16, 23, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(6 - s * 16, -20 * open, 12, 14, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(6 + s * 18, 24 * open, 6, 6, 0, 0, 7); x.fill(); x.restore();
    x.fillStyle = lash; x.beginPath(); x.moveTo(-108, 42); x.bezierCurveTo(-72, -40, 16, -74, 118, -40); x.lineTo(150, -56); x.bezierCurveTo(138, -24, 124, -8, 108, 2); x.bezierCurveTo(98, -26, 30, -50, -20, -32); x.bezierCurveTo(-60, -18, -86, 8, -108, 42); x.fill();
    x.strokeStyle = lash; x.lineWidth = 5; x.beginPath(); x.moveTo(-40, 58); x.quadraticCurveTo(34, 68, 82, 34); x.stroke(); x.restore();
    x.strokeStyle = 'rgba(90,40,44,.6)'; x.lineWidth = 4; x.beginPath(); x.moveTo(-60, -44 * open - 4); x.quadraticCurveTo(10, -92 * open - 6, 108, -68 * open); x.stroke();
    const { c = lash, w = 20, dy = 0, arch = 1, ang = 0 } = brow; x.fillStyle = c; x.beginPath(); x.moveTo(-104, -84 + dy + ang); x.quadraticCurveTo(10, -126 - 24 * arch + dy, 146, -140 + dy - ang * 0.4); x.quadraticCurveTo(30, -126 - 24 * arch + w * 1.7 + dy, -98, -80 + w + dy + ang); x.closePath(); x.fill();
    if (lines) { // age: folds under the eye, at its corner and beside the mouth
      x.strokeStyle = `rgba(130,70,58,${lines})`; x.lineWidth = 5; for (const [x0, y0, x1, y1, x2, y2] of [[-86, 74, -10, 108, 70, 74], [126, -8, 160, -16, 186, -34], [126, 14, 164, 18, 190, 10], [120, 34, 156, 50, 178, 52], [-104, 150, -40, 200, -34, 268]]) { x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(x1, y1, x2, y2); x.stroke(); }
    }
    x.restore();
  }
  if (lines) { x.strokeStyle = `rgba(130,70,58,${lines * 0.8})`; x.lineWidth = 5; for (const y of [250, 292, 332]) { x.beginPath(); x.moveTo(350, y + 10); x.quadraticCurveTo(512, y - 14, 674, y + 10); x.stroke(); } }
  x.fillStyle = 'rgba(196,120,104,.5)'; x.beginPath(); x.moveTo(520, 662); x.lineTo(534, 704); x.lineTo(512, 708); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(110,48,50,.9)'; x.lineWidth = 4; x.beginPath(); x.moveTo(504, 711); x.quadraticCurveTo(514, 716, 524, 710); x.stroke();
  x.strokeStyle = lip; x.lineWidth = 7; x.beginPath(); x.moveTo(450, 802); x.quadraticCurveTo(486, 799, 512, 806); x.quadraticCurveTo(540, 799, 576, 802); x.stroke(); x.fillStyle = 'rgba(204,104,104,.5)'; x.beginPath(); x.ellipse(513, 830, 36, 10, 0, 0, 7); x.fill();
  if (draw) draw(x);
}
const faces = new Map(); // one painted texture per look, whatever the colour or detail
const faceOf = (F, hp, key, opts) => { if (!faces.has(key)) faces.set(key, faceTexture((x) => paint(x, opts))); return { face: facePatch(F.H, hp), texture: faces.get(key) }; };

// ---------------------------------------------------------------- elf warrior
/** Forest spear-bearer: a mantle and skirt of overlapping leaves over a green tunic, pale braided hair, long ears. */
export function elfBody(color = '#4f8f5b') {
  const F = start({ ...HUMAN, hip: 1.04, thigh: 0.48, shin: 0.48, shX: 0.185, capeLen: 0.5 }), { b, O, at, C } = F, SK = '#f9dcc0', HAIR = '#e6cf86', GOLD = '#dcb255', DEEP = shade(color, -0.45), MOSS = blend(color, '#a9b84a', 0.42), CREAM = '#efe6cd', BARK = '#6a4a30';
  const green = [color, shade(color, -0.2), MOSS, shade(color, 0.08)], { front, round } = dressed(F, trunk(F, 0.96, 0.96), 0.0155, color, C + 0.24);
  neck(F, SK);
  collar(F, front, [[1, 0, 0.05, CREAM, 0.004], [-1, 0, 0.05, CREAM, 0.012], [1, -0.04, 0.026, GOLD, 0.008], [-1, -0.04, 0.026, GOLD, 0.016]], { len: 0.3 });
  // bark-brown bodice laced in front
  const wrap = (a0, a1, y0, y1, lift, col, us, vs, o = {}) => b.add(sheet((u, v) => { const a = lerp(a0, a1, u), y = C + lerp(y0, y1, v) + (o.dip || 0) * cos(a) * (1 - v), r = round(a, y) + lift; return [sin(a) * r, y, cos(a) * r]; }, us, vs), col, { bone: 0, skin: trunkSkin(F), ink: o.ink ?? 0.8 });
  wrap(0, 2 * PI, 0.05, -0.24, 0.009, BARK, 40, 8, { dip: -0.035 }); wrap(0, 2 * PI, 0.057, 0.04, 0.013, GOLD, 40, 1, { ink: 0.3, dip: -0.035 });
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const y = C - 0.02 - i * 0.045; b.add(strand([[-0.026 * s, y, front(-0.026, y) + 0.012, 0.0042], [0, y - 0.018, front(0, y) + 0.016, 0.0042], [0.026 * s, y - 0.036, front(0.026, y) + 0.012, 0.0042]], 4), CREAM, { bone: 0, skin: trunkSkin(F), ink: 0.3 }); }
  // leaf mantle on the shoulders
  for (let r = 0; r < 2; r++) for (let i = 0, n = 13 + r * 2; i < n; i++) { const a = 0.5 + (i / (n - 1)) * (2 * PI - 1), w = r ? 1 : 0.72, x = sin(a), z = cos(a); b.add(lock([[x * 0.062, C + 0.285, z * 0.056 - 0.01], [x * (0.125 + 0.03 * w), C + 0.292 - 0.03 * r * abs(z), z * 0.105 - 0.012], [x * 0.215 * w, C + (r ? 0.205 : 0.262) - 0.03 * abs(z), z * 0.152 * (r ? 1 : 0.9) - 0.012]], 0.044, { thin: 0.13, fat: 0.55, root: 0.5, seg: 7, out: [x * 0.4, 1, z * 0.4] }), green[(i + r * 2) % 4], { bone: 0, skin: still(B.chest), ink: 0.55 }); }
  b.add(cyl(0.02, 0.02, 0.016, 12), GOLD, { bone: 0, skin: still(B.chest), p: [0, C + 0.226, front(0, C + 0.226) + 0.026], r: alongZ, ink: 0.5 }); b.add(ball(0.0125, 10, 6), '#5fe08a', { bone: 0, skin: still(B.chest), p: [0, C + 0.226, front(0, C + 0.226) + 0.034], glow: 0.7, ink: 0 });
  for (const S of SIDES) {
    const [s, a, f, h, t, k, ft] = S;
    put(b, [rod(at(a, -s * 0.03), at(a, 0, -0.1), 0.06, 0.053, a, 0.04), rod(at(a, 0, -0.1), at(f), 0.053, 0.043, a, 0.03), rod(at(f), at(h, 0, 0.04), 0.044, 0.031, f, 0.03)], 0.0135, CREAM);
    for (const [y, z, l, w, c] of [[0.05, -0.05, 0.2, 0.05, 1], [0.05, 0.05, 0.2, 0.05, 2], [0.066, 0, 0.25, 0.058, 0]]) b.add(lock([[-s * 0.05, y + 0.012, z * 0.6], [s * 0.05, y + 0.012, z], [s * 0.098, y - l * 0.45, z * 1.35], [s * 0.094, y - l, z * 1.5]], w, { thin: 0.12, fat: 0.55, root: 0.5, seg: 9, out: [s, 0.6, 0] }), green[c], { bone: a, ink: 0.7 });
    b.add(strand([[s * 0.0, 0.0915, 0, 0.005], [s * 0.066, 0.068, 0, 0.0055], [s * 0.107, -0.05, 0, 0.005], [s * 0.103, -0.165, 0, 0.002]], 4), GOLD, { bone: a, ink: 0.2 });
    // bracer
    b.add(cyl(0.051, 0.043, 0.15, 14, true), BARK, { bone: f, p: [0, -0.155, 0], ink: 0.8 }); for (const y of [-0.085, -0.225]) b.add(torus(y > -0.1 ? 0.051 : 0.043, 0.0065, 14, 5), GOLD, { bone: f, p: [0, y, 0], r: alongZ, ink: 0.3 });
    b.add(lock([[s * 0.047, -0.22, 0], [s * 0.058, -0.15, 0], [s * 0.062, -0.07, 0]], 0.03, { thin: 0.14, fat: 0.5, out: [s, 0, 0], seg: 6 }), color, { bone: f, ink: 0.4 });
    fist(F, s, h, SK, 0.96);
    legs(F, S, { cloth: '#d9cda9', boot: BARK, top: -0.06 });
    for (const [an, l] of [[0, 0.15], [0.9, 0.11], [-0.9, 0.11]]) b.add(lock([[sin(an) * 0.066, -0.12, cos(an) * 0.066], [sin(an) * 0.08, -0.07, cos(an) * 0.08], [sin(an) * 0.082, -0.12 + l, cos(an) * 0.086]], 0.036, { thin: 0.14, fat: 0.4, out: [sin(an), 0, cos(an)], seg: 6 }), an ? shade(color, -0.2) : color, { bone: k, ink: 0.6 });
    for (let i = 0; i < 3; i++) b.add(torus(0.061 - i * 0.004, 0.006, 14, 4), i % 2 ? GOLD : DEEP, { bone: k, p: [0, -0.2 - i * 0.07, 0], r: [PI / 2 + (i % 2 ? 0.25 : -0.25), 0, 0], ink: 0.2 });
  }
  // tunic skirt, then two rows of leaves
  hang(F, { top: 0.15, bot: 0.235, len: 0.5, y0: 0.05, pleats: 11, amp: 0.016, us: 66, vs: 8 }, CREAM); hang(F, { top: 0.152, bot: 0.238, len: 0.5, y0: 0.05, pleats: 11, amp: 0.016, us: 66, vs: 1, from: 0.94 }, GOLD, { ink: 0 });
  for (let r = 0; r < 2; r++) for (let i = 0, n = 9; i < n; i++) {
    const a = ((i + (r ? 0.5 : 0)) / n) * 2 * PI, L = r ? 0.4 : 0.54, w = r ? 0.075 : 0.085, R = (v) => 0.162 + r * 0.012 + v * L * (r ? 0.27 : 0.2);
    const leaf = (k, lift, us, vs, tip) => sheet((u, v0) => { const v = v0 * tip, q = (u - 0.5) * 2, h = w * k * (v < 0.55 ? 0.62 + 0.38 * sin((v / 0.55) * PI / 2) : cos(((v - 0.55) / 0.45) * PI / 2) ** 0.75), rr = R(v) + lift + 0.012 * (1 - q * q) * (k > 0.5), an = a + (q * h) / rr; return [sin(an) * rr, 0.07 - v * L, cos(an) * rr * 0.84]; }, us, vs);
    b.add(leaf(1, 0, 4, 8, 1), green[(i * 2 + r) % 4], { bone: B.hips, skin: skirtSkin(0.8), ink: 0.6 }); b.add(leaf(0.09, 0.0145, 1, 6, 0.9), r ? GOLD : MOSS, { bone: B.hips, skin: skirtSkin(0.8), ink: 0 });
  }
  belt(F, BARK, GOLD, 0.16, 0.085); b.add(cyl(0.036, 0.036, 0.02, 6), GOLD, { bone: B.hips, p: [0, 0.042, 0.152], r: alongZ, ink: 0.5 });
  put(b, [egg(at(B.hips, -0.21, -0.05, 0.05), [0.035, 0.055, 0.048], B.hips, 0.01)], 0.012, '#84603c'); // pouch
  // cloak with leaf points
  const ck = chain([B.cape1, B.cape2], [0.02, -F.P.capeLen]);
  b.add(sheet((u, v) => { const q = (u - 0.5) * 2, w = lerp(0.13, 0.25, v), L = 0.98 - 0.13 * abs(sin(q * PI * 1.5)) * 1; return [q * w, 0.03 - v * L, -0.02 - v * 0.09 + (1 - q * q) * -0.03 + sin(q * 8) * 0.018 * v]; }, 26, 12), DEEP, { bone: B.cape1, skin: ck }); for (const q of [-0.66, 0, 0.66]) b.add(strand([[q * 0.17, -0.2, -0.09, 0.003], [q * 0.21, -0.55, -0.115, 0.004], [q * 0.245, -0.86, -0.14, 0.002]], 4), MOSS, { bone: B.cape1, skin: ck, ink: 0 });
  // head
  const hp = skull(F, SK, 0.98), L = locks(F, HAIR); cap(F, HAIR);
  for (const s of [1, -1]) { b.add(lock([[s * 0.074, 0.128, 0.0], [s * 0.112, 0.146, -0.016], [s * 0.158, 0.178, -0.042], [s * 0.2, 0.222, -0.07]], 0.027, { thin: 0.32, fat: 0.25, root: 0.75, out: [0, 0.2, 1], seg: 9 }), SK, { bone: B.head, glow: 3, ink: 0.6 }); b.add(torus(0.011, 0.003, 10, 4), GOLD, { bone: B.head, p: [s * 0.165, 0.168, -0.044], r: [0, 1.2, 0], ink: 0.2 }); }
  fringe(L, [[0.012, -0.066, 0.12, 0.1, 0.019], [0.012, -0.034, 0.146, 0.114, 0.016], [0.018, 0.036, 0.142, 0.114, 0.016], [0.022, 0.066, 0.112, 0.098, 0.019], [0.026, 0.09, 0.09, 0.062, 0.02], [0.0, -0.09, 0.09, 0.062, 0.02]]);
  sideLocks(L, [[0.105, -0.08, 0.04, 0.018], [0.108, -0.2, 0.022, 0.016]]); mane(F, L, [[9, 0.86], [7, 0.62]]);
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) L([[s * (0.094 + 0.012 * (i % 2)), 0.16 - i * 0.038, 0.032 - i * 0.002], [s * (0.112 - 0.012 * (i % 2)), 0.14 - i * 0.038, 0.048], [s * (0.1 + 0.004 * (i % 2)), 0.108 - i * 0.038, 0.036]], 0.0125, i, { seg: 5, thin: 0.8, fat: 0.5 }); // braids
  for (const s of [1, -1]) b.add(cyl(0.01, 0.01, 0.018, 8), GOLD, { bone: B.head, p: [s * 0.104, -0.212, 0.036], ink: 0.3 });
  // vine circlet with leaves
  b.add(torus(0.1055, 0.0055, 30, 5), GOLD, { bone: B.head, p: [0, 0.212, -0.012], r: [PI / 2 + 0.14, 0, 0], s: [0.985, 1.12, 1], ink: 0.4 }); for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const a = s * (0.3 + i * 0.42); b.add(lock([[sin(a) * 0.105, 0.203 + i * 0.004, cos(a) * 0.119 - 0.012], [sin(a + s * 0.12) * 0.112, 0.226 + i * 0.004, cos(a + s * 0.12) * 0.125 - 0.012], [sin(a + s * 0.25) * 0.116, 0.25 + i * 0.002, cos(a + s * 0.25) * 0.125 - 0.012]], 0.012, { thin: 0.25, seg: 5, out: [sin(a), 0, cos(a)] }), i % 2 ? GOLD : MOSS, { bone: B.head, ink: 0.3 }); }
  b.add(ball(0.011, 8, 6), '#5fe08a', { bone: B.head, p: [0, 0.206, 0.107], s: [0.8, 1.3, 0.6], glow: 0.8, ink: 0.3 });
  // spear: leaf blade on an ash shaft
  leaning(F, 0.12, () => {
    const W = B.weapon; b.add(cyl(0.0135, 0.0135, 2.0, 10), '#8a6540', { bone: W, r: alongZ, p: [0, 0, 0.18], ink: 0.6 }); for (const z of [-0.09, -0.03, 0.03, 0.09, 0.62, 0.66]) b.add(torus(0.0145, 0.0045, 10, 4), abs(z) > 0.5 ? GOLD : BARK, { bone: W, p: [0, 0, z], ink: 0 });
    b.add(cyl(0.012, 0.022, 0.12, 10), GOLD, { bone: W, r: alongZ, p: [0, 0, 1.17], ink: 0.5 }); b.add(spearhead(1.2, 0.5, 0.062, 0.016, 0.3), '#e6f4ec', { bone: W, glow: 0.12 }); b.add(spearhead(1.24, 0.34, 0.013, 0.02), '#6fd890', { bone: W, glow: 0.6, ink: 0 });
    for (const s of [1, -1]) b.add(lock([[0, s * 0.012, 1.13], [0, s * 0.075, 1.2], [0, s * 0.082, 1.31]], 0.024, { thin: 0.25, seg: 7, out: [1, 0, 0] }), GOLD, { bone: W, ink: 0.4 }); b.add(cone(0.02, 0.12, 6), GOLD, { bone: W, p: [0, 0, -0.87], r: [-PI / 2, 0, 0], ink: 0.5 });
    for (let i = -1; i <= 1; i++) b.add(lock([[i * 0.008, 0, 1.1], [i * 0.022, -0.04, 1.02], [i * 0.03 + 0.01, -0.03, 0.88 - abs(i) * 0.04]], 0.014, { thin: 0.4, tip: 0.4, seg: 6 }), i ? color : MOSS, { bone: W, ink: 0.4 });
  });
  return { asset: done(b, F.P), ...faceOf(F, hp, 'elf', { iris: ['#123f26', '#2f9a5a', '#b9f2a0'], tilt: 0.1, brow: { c: '#9a7434', w: 15 }, lash: '#3a2418', draw: (x) => { x.fillStyle = 'rgba(52,130,78,.85)'; for (const s of [1, -1]) { x.save(); x.translate(512 + s * 268, 640); x.scale(s, 1); x.beginPath(); x.moveTo(-60, 10); x.quadraticCurveTo(0, -26, 70, -34); x.quadraticCurveTo(10, 6, -60, 10); x.fill(); x.beginPath(); x.moveTo(-40, 40); x.quadraticCurveTo(4, 10, 56, 2); x.quadraticCurveTo(10, 34, -40, 40); x.fill(); x.restore(); } } }) };
}

// ---------------------------------------------------------------- celestial
/** Winged envoy: white robe, gilded breastplate, layered feather wings, a halo of floating shards. */
export function celestialBody(color = '#cfc8ff') {
  const F = start({ ...HUMAN, hip: 1.14, thigh: 0.53, shin: 0.53, shX: 0.215, upper: 0.32, fore: 0.31, wing: 0.75, capeLen: 0.6, bound: 3.6 }), { b, O, at, C } = F;
  const SK = '#fbe0d2', WHITE = blend('#fbfaff', color, 0.1), DEEP = blend(color, '#3b3480', 0.62), GOLD = '#e8bd62', PALE = '#fbe7ae', HAIR = blend(color, '#6a5fc0', 0.3), TINT = blend(color, '#8f86d8', 0.25);
  const { front, round } = dressed(F, trunk(F, 1.02, 1), 0.0155, WHITE, C + 0.24); neck(F, SK);
  collar(F, front, [[1, 0, 0.055, DEEP, 0.004], [-1, 0, 0.055, DEEP, 0.01]], { len: 0.2 }); nape(F, WHITE, GOLD);
  // breastplate: two sculpted wings of gold meeting at a gem
  const plate = (lift, y0, y1, col, us, vs, o = {}) => b.add(sheet((u, v) => { const a = (u - 0.5) * 2 * (o.a ?? 2.1), k = abs(u - 0.5) * 2, top = C + y0 + (o.up ?? 0.055) * k * k - 0.02 * (1 - k), low = C + y1 + 0.16 * smooth(0, 1, k) - 0.02 * cos(k * PI * 3), y = lerp(top, low, v), r = round(a, y) + lift + 0.012 * sin(v * PI); return [sin(a) * r, y, cos(a) * r]; }, us, vs), col, { bone: 0, skin: trunkSkin(F), ink: o.ink ?? 0.8 });
  plate(0.014, 0.17, -0.13, GOLD, 36, 9); plate(0.02, 0.172, 0.15, PALE, 36, 1, { ink: 0.2 });
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const p = (t) => { const x = s * (0.018 + t * (0.13 - i * 0.012)), y = C + 0.075 - i * 0.034 + t * t * (0.075 - i * 0.012); return [x, y, front(x, y) + 0.03 + 0.004 * (1 - t)]; }; b.add(lock([p(0), p(0.35), p(0.7), p(1)], 0.0165, { thin: 0.4, seg: 8, fat: 0.3, out: [0, 0, 1] }), i % 2 ? GOLD : PALE, { bone: 0, skin: trunkSkin(F), ink: 0.35 }); }
  const gem = (r) => new THREE.OctahedronGeometry(r); b.add(gem(0.036), GOLD, { bone: 0, skin: still(B.chest), p: [0, C + 0.07, front(0, C + 0.07) + 0.03], s: [0.85, 1.35, 0.4] }); b.add(gem(0.026), color, { bone: 0, skin: still(B.chest), p: [0, C + 0.07, front(0, C + 0.07) + 0.039], s: [0.85, 1.35, 0.5], glow: 1, ink: 0 });
  for (const S of SIDES) {
    const [s, a, f, , t, k] = S;
    robeArm(F, S, { robe: WHITE, trim: GOLD, lining: TINT, line: DEEP, skin: SK, bot: 0.15, len: 0.36, back: 0.12 });
    for (let i = 0; i < 3; i++) for (const [grow, col, fr] of [[0, i === 1 ? WHITE : GOLD, 0], [0.003, i === 1 ? GOLD : PALE, 0.82]]) b.add(sheet((u, v0) => { // pauldron: a dome over two plates
      const v = fr + (1 - fr) * v0, an = (u - 0.5) * (i ? 3 : 3.6), q = i ? 0 : v * 1.45, r = (i ? 0.088 + i * 0.008 + v * 0.026 : 0.012 + 0.09 * sin(q)) + grow; return [s * (cos(an) * r * 1.05 - 0.012), i ? 0.05 - i * 0.045 - v * 0.07 - 0.02 * v * cos(an) : 0.01 + 0.088 * cos(q) - 0.02 * v * cos(an) + grow, sin(an) * r * 1.05]; }, 16, i ? 3 : 5), col, { bone: a, ink: grow ? 0 : 0.8 });
    b.add(lock([[s * 0.04, 0.08, 0], [s * 0.1, 0.105, 0], [s * 0.17, 0.175, -0.01]], 0.03, { thin: 0.5, seg: 7, out: [0, 1, 0], fat: 0.2 }), GOLD, { bone: a, ink: 0.6 });
    legs(F, S, { cloth: '#e4e0f2', boot: GOLD, top: -0.06 }); b.add(lock([[0, -0.2, 0.062], [0, -0.09, 0.086], [0, 0.03, 0.088]], 0.05, { thin: 0.3, seg: 6, fat: 0.4 }), PALE, { bone: k, ink: 0.5 });
  }
  // robe
  hang(F, { top: 0.15, bot: 0.3, len: 0.98, y0: 0.05, pleats: 13, amp: 0.022, us: 84, vs: 10 }, TINT, { tint: (x, y) => mixC(TINT, DEEP, smooth(-0.2, -1.0, y) * 0.55) });
  coat(F, { top: 0.163, bot: 0.41, len: 1.08, y0: 0.06, gap: 1.0, pleats: 9, amp: 0.03, back: 0.1, us: 84, vs: 12 }, { robe: WHITE, lining: DEEP, trim: GOLD, line: GOLD, hem: 0.95 });
  panel(F, 0.074, 0.86, GOLD, 0.006, { ink: 0.6 }); panel(F, 0.061, 0.83, DEEP, 0.011, { ink: 0 }); for (let i = 0; i < 4; i++) b.add(gem(0.022), PALE, { bone: B.hips, skin: skirtSkin(0.8), p: [0, -0.14 - i * 0.17, 0.172 + (0.14 + i * 0.17) * 0.196 + 0.006 * sin(i * 2)], s: [0.8, 1.5, 0.2], ink: 0 });
  belt(F, DEEP, GOLD, 0.166, 0.1); b.add(gem(0.05), GOLD, { bone: B.hips, p: [0, 0.05, 0.152], s: [1.1, 0.9, 0.35], ink: 0.6 }); b.add(gem(0.03), color, { bone: B.hips, p: [0, 0.05, 0.164], s: [1.1, 0.9, 0.4], ink: 0, glow: 0.9 });
  // wings
  const TIP = blend(color, '#7f78d0', 0.35), hue = (d, l) => mixC('#ffffff', TIP, smooth(l * 0.35, l, d) * 0.85);
  for (const s of [1, -1]) {
    const w1 = s > 0 ? B.wL1 : B.wR1, w2 = s > 0 ? B.wL2 : B.wR2, L = F.P.wing;
    const feather = (bone, x, y, z, len, w, ang, o = {}) => { const g = sheet((u, v) => { const q = (u - 0.5) * 2, h = w * (v < 0.6 ? 0.55 + 0.45 * sin((v / 0.6) * PI / 2) : Math.sqrt(max(0, 1 - ((v - 0.6) / 0.4) ** 2.6))); return [q * h + 0.05 * len * v * v, -v * len, (1 - q * q) * 0.012 * (o.f ?? 1) - 0.03 * v * v * len]; }, 2, lite() ? 7 : 10); b.add(g, '#ffffff', { bone, p: [s * x, y, z], r: [0, 0, s * ang], s: [s, 1, 1], ink: o.ink ?? 0.5, tint: (a, c) => (o.plain ? o.plain : hue(hypot(a - s * x, c - y), len)) }); };
    for (let i = 0; i < 9; i++) feather(w1, 0.05 + (i / 8) * L * 0.95, 0.06 + 0.1 * sin((i / 8) * PI), -0.012 - (i % 2) * 0.008, 0.6 + i * 0.055, 0.07, 0.02 + i * 0.045); // secondaries
    for (let i = 0; i < 11; i++) { const t = i / 10; feather(w2, 0.02 + t * 0.6, 0.1 + 0.05 * sin(t * PI), -0.012 - (i % 2) * 0.008, 1.04 + 0.3 * sin(t * 2.4), 0.074, 0.36 + t * 1.12); } // primaries
    for (const [z, f] of [[0.03, 1], [-0.045, -1]]) for (const [n, y, len, w, c] of [[8, 0.06, 0.36, 0.06, 0], [8, 0.085, 0.2, 0.05, 1]]) {
      if (lite() && f < 0 && c) continue; const plain = c ? '#ffffff' : blend('#ffffff', TIP, 0.16);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; feather(w1, t * L, y + 0.12 * sin(t * PI), z + f * c * 0.018, len + t * 0.08, w, 0.05 + t * 0.35, { plain, f, ink: 0.35 }); feather(w2, t * 0.6, y + 0.05 * sin(t * PI), z + f * c * 0.018, len * (1.15 - t * 0.3), w, 0.42 + t * 1.05, { plain, f, ink: 0.35 }); }
    }
    b.add(strand([[0, 0, 0, 0.05], [s * L * 0.5, 0.17, 0, 0.052], [s * L, 0.09, 0, 0.042]], 7, [0, 0, 1]), '#ffffff', { bone: w1 }); b.add(strand([[0, 0.09, 0, 0.043], [s * 0.35, 0.15, 0, 0.036], [s * 0.66, 0.1, 0, 0.012]], 7, [0, 0, 1]), '#ffffff', { bone: w2 });
    b.add(torus(0.048, 0.014, 14, 5), GOLD, { bone: w2, p: [0, 0.09, 0], r: [0, PI / 2, 0], ink: 0.4 }); b.add(gem(0.03), color, { bone: w2, p: [0, 0.1, 0.05], s: [0.8, 1.3, 0.5], glow: 0.9, ink: 0 });
  }
  // head: long parted hair, diadem, halo
  const hp = skull(F, SK, 0.98), L = locks(F, HAIR); cap(F, HAIR);
  fringe(L, [[0.004, -0.05, 0.132, 0.11, 0.018], [0.0, -0.075, 0.1, 0.09, 0.02], [0.006, 0.02, 0.16, 0.118, 0.014], [0.012, 0.055, 0.128, 0.106, 0.018], [0.016, 0.08, 0.098, 0.085, 0.02]]);
  sideLocks(L, [[0.1, -0.16, 0.05, 0.018], [0.106, -0.05, 0.036, 0.02], [0.102, -0.3, 0.03, 0.017]]); mane(F, L, [[9, 1.06], [9, 0.84]], { w: 0.033, flare: 1.15 });
  b.add(torus(0.1065, 0.005, 28, 4), GOLD, { bone: B.head, p: [0, 0.222, -0.012], r: [PI / 2 + 0.16, 0, 0], s: [0.985, 1.13, 1], ink: 0.3 }); for (let i = -2; i <= 2; i++) b.add(gem(0.02 - abs(i) * 0.003), i ? GOLD : color, { bone: B.head, p: [i * 0.027, 0.232 - abs(i) * 0.002, 0.113 - i * i * 0.0045], s: [0.5, 1.6 - abs(i) * 0.15, 0.4], glow: i ? 0 : 1, ink: 0.35 });
  b.add(torus(0.27, 0.0085, 40, 5), PALE, { bone: B.head, p: [0, 0.23, -0.17], glow: 0.9, ink: 0 }); b.add(torus(0.225, 0.004, 36, 4), PALE, { bone: B.head, p: [0, 0.23, -0.17], glow: 0.8, ink: 0 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, big = i % 3 === 0; if (sin(a) < -0.9) continue; b.add(gem(big ? 0.04 : 0.022), big ? color : PALE, { bone: B.head, p: [cos(a) * (big ? 0.345 : 0.32), 0.23 + sin(a) * (big ? 0.345 : 0.32), -0.17], r: [0, 0, a - PI / 2], s: [0.5, 1.7, 0.35], glow: 0.95, ink: 0 }); }
  // winged lance
  leaning(F, 0.12, () => {
    const W = B.weapon; b.add(cyl(0.0145, 0.0145, 2.0, 10), PALE, { bone: W, r: alongZ, p: [0, 0, 0.18], ink: 0.6 }); for (const z of [-0.1, 0.1, 0.55, 0.9]) b.add(torus(0.016, 0.006, 10, 4), DEEP, { bone: W, p: [0, 0, z], ink: 0.2 });
    b.add(spearhead(1.2, 0.68, 0.075, 0.018, 0.2), '#f2f0ff', { bone: W, glow: 0.2 }); b.add(spearhead(1.24, 0.52, 0.022, 0.0225, 0.2), color, { bone: W, glow: 1, ink: 0 }); b.add(gem(0.045), GOLD, { bone: W, p: [0, 0, 1.17], s: [0.7, 0.9, 1.5], ink: 0.6 });
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) b.add(lock([[0, s * 0.012, 1.14 - i * 0.04], [0, s * (0.1 - i * 0.012), 1.17 - i * 0.05], [0, s * (0.19 - i * 0.035), 1.32 - i * 0.09]], 0.026, { thin: 0.22, seg: 8, out: [1, 0, 0], fat: 0.4 }), i % 2 ? PALE : GOLD, { bone: W, ink: 0.4 }); b.add(gem(0.03), GOLD, { bone: W, p: [0, 0, -0.86], s: [0.7, 0.7, 2.4], ink: 0.5 });
  });
  return { asset: done(b, F.P), ...faceOf(F, hp, `cel|${color}`, { iris: [`#${blend(color, '#1c1460', 0.85).getHexString()}`, `#${blend(color, '#5a48d8', 0.5).getHexString()}`, '#ffffff'], open: 0.82, tilt: 0.03, brow: { c: `#${new THREE.Color(DEEP).getHexString()}`, w: 13, dy: -4 }, lash: '#2b2350', lip: '#a04a58', draw: (x) => { x.fillStyle = '#e2b450'; for (const s of [1, -1]) { x.beginPath(); x.moveTo(512 + s * 170, 610); x.lineTo(512 + s * 186, 640); x.lineTo(512 + s * 170, 690); x.lineTo(512 + s * 154, 640); x.fill(); } } }) };
}

// ---------------------------------------------------------------- the two teachers
/** Village elder: patched travelling robe, shawl, gourd, long white beard, a gnarled staff with a lantern. */
export function elderBody() {
  const F = start({ ...HUMAN, hip: 0.86, thigh: 0.39, shin: 0.39, capeLen: 0.4 }), { b, O, at, C } = F, SK = '#eebf9a', WHITE = '#f4f1ea', ROBE = '#8a6b48', CREAM = '#e9dcbc', GREEN = '#4d6c52', WOOD = '#6a4428', ROPE = '#cdb27c', DARK = '#4a3828';
  const { front } = dressed(F, trunk(F, 1.0, 1.04), 0.0155, ROBE, C + 0.24); neck(F, SK);
  collar(F, front, [[1, 0, 0.05, CREAM, 0.004], [1, -0.04, 0.036, GREEN, 0.008], [-1, 0, 0.05, CREAM, 0.014], [-1, -0.04, 0.036, GREEN, 0.018]]);
  // shawl over the shoulders, knotted at the side
  const shawl = (from, to, lift, col, vs, o = {}) => b.add(sheet((u, v0) => { const v = lerp(from, to, v0), a = 0.62 + u * (2 * PI - 1.24), X = lerp(0.075, 0.262, v ** 0.8), Z = lerp(0.07, 0.17, v), f = (sin(a * 9) + 0.4 * sin(a * 21)) * 0.006 * v + lift; return [sin(a) * (X + f), C + 0.292 - 0.03 * v - 0.15 * v ** 2.2 - 0.05 * v * max(0, -cos(a)), cos(a) * (Z + f) - 0.012]; }, 44, vs), col, { bone: 0, skin: still(B.chest), ink: o.ink ?? 0.8, glow: o.glow || 0 });
  shawl(0, 1, 0.004, GREEN, 7); shawl(0.86, 0.95, 0.007, CREAM, 1, { ink: 0 }); shawl(0, 0.09, 0.013, shade(GREEN, 0.1), 1, { ink: 0.5 });
  for (const S of SIDES) { robeArm(F, S, { robe: ROBE, trim: CREAM, lining: '#5a4530', line: GREEN, skin: SK, bot: 0.12, len: 0.27, k: 0.98 }); const [, , , , , k, ft] = S; legs(F, S, { cloth: '#d9ccb0', boot: '#d9ccb0', top: -0.04, r: 0.95 });
    for (let i = 0; i < 4; i++) b.add(torus(0.062 - i * 0.004, 0.006, 12, 4), DARK, { bone: k, p: [0, -0.09 - i * 0.06, 0], r: [PI / 2 + (i % 2 ? 0.3 : -0.3), 0, 0], ink: 0.2 });
    put(b, [rod(at(ft, 0, -0.045, -0.04), at(ft, 0, -0.047, 0.135), 0.036, 0.036, ft, 0.02), rod(at(ft, 0, -0.03, 0.1), at(ft, 0, -0.03, 0.13), 0.042, 0.034, ft, 0.03)], 0.015, ROPE); }
  hang(F, { top: 0.15, bot: 0.27, len: 0.72, y0: 0.05, pleats: 11, amp: 0.018, us: 76, vs: 9 }, CREAM);
  coat(F, { top: 0.163, bot: 0.34, len: 0.72, y0: 0.06, gap: 0.8, pleats: 9, amp: 0.026, back: 0.05, us: 76, vs: 11 }, { robe: ROBE, lining: '#5a4530', trim: CREAM, line: GREEN });
  for (const [a, v, w, c] of [[1.15, 0.62, 0.05, '#a5855a'], [-1.3, 0.45, 0.045, GREEN], [2.5, 0.7, 0.055, '#6f5438']]) b.add(sheet((u, q) => { const t = v + (q - 0.5) * 0.13, an = a + ((u - 0.5) * w * 2) / 0.3, r = 0.163 + 0.177 * t ** 0.8 + 0.013 + (sin(an * 9) + 0.45 * sin(an * 20.7 + 1.7) + 0.3 * sin(an * 3 + 0.6)) * 0.026 * (0.15 + t), k = 0.5 - 0.5 * cos(an); return [sin(an) * r, 0.06 - t * (0.72 + 0.05 * k), cos(an) * r * 0.84 - 0.0175 * k * t * t]; }, 5, 4), c, { bone: B.hips, skin: skirtSkin(0.72), ink: 0.15 }); // patches
  belt(F, GREEN, null, 0.18, 0.105); for (const y of [0.075, 0.05]) b.add(drape({ top: 0.189, bot: 0.189, len: 0.016, y0: y, amp: 0.002, us: 36, vs: 1 }), ROPE, { bone: B.hips, ink: 0.3 });
  for (const [x, l] of [[0.03, 0.34], [0.055, 0.27]]) b.add(lock([[x, 0.05, 0.166], [x * 1.3, -0.13, 0.182], [x * 1.5, -l, 0.21]], 0.013, { thin: 0.8, seg: 7, tip: 0.8, fat: 0.8 }), ROPE, { bone: B.hips, skin: skirtSkin(0.6), ink: 0.4 });
  put(b, [egg(at(B.hips, 0.185, -0.12, 0.06), [0.055, 0.062, 0.055], B.hips, 0.02), egg(at(B.hips, 0.183, -0.03, 0.06), [0.036, 0.04, 0.036], B.hips, 0.03)], 0.012, '#c07a34'); b.add(cyl(0.012, 0.016, 0.03, 8), DARK, { bone: B.hips, p: [0.183, 0.016, 0.06], ink: 0.3 }); b.add(torus(0.026, 0.006, 12, 4), '#b23a2c', { bone: B.hips, p: [0.184, -0.062, 0.06], r: alongZ, ink: 0.2 });
  // head: topknot, high forehead, brows, moustache, beard
  const hp = skull(F, SK, 1), L = locks(F, WHITE), { x: HX, y: HY, z: HZ } = O[B.head];
  const g = sculpt([egg([HX, HY + 0.184, HZ - 0.024], [0.097, 0.105, 0.108], B.head, 0.02), egg([HX, HY + 0.11, HZ - 0.055], [0.084, 0.08, 0.066], B.head, 0.05), egg([HX, HY + 0.13, HZ + 0.1], [0.09, 0.145, 0.085], B.head, 0.012, true)], 0.0085, lite() ? 0.02 : 0.0148); b.add(g.geo, WHITE, { bone: 0, skin: still(B.head), glow: -1 });
  for (let i = 0; i < 9; i++) { const a = -1.5 + i * 0.375; L([[sin(a) * 0.09, 0.222 + 0.05 * cos(a), 0.035 * cos(a) + 0.016], [sin(a) * 0.075, 0.288, -0.02], [sin(a) * 0.02, 0.305, -0.062]], 0.02, i, { out: [sin(a) * 0.5, 1, 0.3], seg: 7, fat: 0.4, thin: 0.3 }); }
  for (let i = 0; i < 11; i++) { const u = (i / 10) * 2 - 1, a = PI + u * 1.35; L([[sin(a) * 0.08, 0.05 + 0.03 * abs(u), cos(a) * 0.088 - 0.045], [sin(a) * 0.104, 0.13, cos(a) * 0.112 - 0.03], [sin(a) * 0.086, 0.245, cos(a) * 0.096 - 0.036], [sin(a) * 0.018, 0.303, -0.066]], 0.027, i, { out: [sin(a), 0.2, cos(a)], seg: 9, fat: 0.4, thin: 0.35, root: 0.7 }); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI; L([[0, 0.292, -0.06], [sin(a) * 0.04, 0.318, -0.062 + cos(a) * 0.036], [sin(a + 0.8) * 0.034, 0.352, -0.064 + cos(a + 0.8) * 0.03], [0, 0.368, -0.066]], 0.02, i, { out: [sin(a), 0.2, cos(a)], seg: 7, fat: 0.5 }); }
  b.add(torus(0.028, 0.008, 14, 5), GREEN, { bone: B.head, p: [0, 0.306, -0.062], r: alongZ, ink: 0.4 }); b.add(cyl(0.005, 0.007, 0.2, 6), WOOD, { bone: B.head, p: [0, 0.33, -0.062], r: [0, 0, 1.4], ink: 0.5 }); b.add(ball(0.012, 8, 6), '#c0472f', { bone: B.head, p: [0.1, 0.347, -0.062], ink: 0.4 });
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) L([[s * 0.022, 0.166 + i * 0.003, 0.1], [s * 0.055, 0.176 - i * 0.004, 0.097], [s * 0.084, 0.156 - i * 0.012, 0.079], [s * (0.098 + i * 0.004), 0.1 - i * 0.02, 0.066]], 0.0105, i, { seg: 9, thin: 0.6, fat: 0.35, out: [0, 0.3, 1], ink: 0.35 });
    for (let i = 0; i < 3; i++) L([[s * 0.006, 0.09, 0.104], [s * 0.036, 0.078 - i * 0.004, 0.1], [s * (0.056 + i * 0.006), 0.03, 0.088], [s * (0.05 + i * 0.012), -0.075 - i * 0.03, 0.1]], 0.0125, i, { seg: 9, thin: 0.6, fat: 0.35, ink: 0.4 });
    for (let i = 0; i < 3; i++) L([[s * 0.084, 0.13 - i * 0.02, 0.03], [s * 0.084, 0.07 - i * 0.02, 0.05], [s * (0.074 - i * 0.012), -0.02 - i * 0.02, 0.07], [s * (0.056 - i * 0.012), -0.13 - i * 0.03, 0.09]], 0.026, i, { seg: 9, thin: 0.5, fat: 0.45, out: [s, 0, 0.6] });
  }
  for (let r = 0; r < 2; r++) for (let i = 0; i < 7 - r * 2; i++) { const u = (i - (3 - r)) / 3; L([[u * 0.052, 0.052 + 0.02 * abs(u), 0.083 - 0.03 * u * u + r * 0.012], [u * 0.066, -0.05, 0.108 - 0.02 * abs(u) + r * 0.012], [u * 0.056, -0.2, 0.128 + r * 0.01], [u * 0.022 + 0.012 * sin(i * 2), -0.38 + abs(u) * 0.1 + r * 0.07, 0.125]], 0.027, i + r, { seg: 13, thin: 0.5, fat: 0.4 }); }
  b.add(torus(0.03, 0.008, 12, 5), GREEN, { bone: B.head, p: [0, -0.225, 0.13], r: alongZ, s: [1, 0.8, 1], ink: 0.3 });
  // staff along the grip: twisted root holding a lantern
  leaning(F, 0.16, () => {
    const W = B.weapon, st = (x0, y0, r0) => strand(Array.from({ length: 15 }, (_, i) => { const t = i / 14, z = -0.78 + t * 1.72; return [x0 + 0.01 * sin(z * 7), y0 + 0.01 * cos(z * 5.3), z, r0 * (1 + 0.12 * sin(i * 2.3)) * (0.8 + 0.3 * t)]; }), 8, [0, 1, 0]);
    b.add(st(0, 0, 0.019), WOOD, { bone: W, ink: 0.8 }); b.add(strand(Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = t * 11; return [cos(a) * 0.022, sin(a) * 0.022, 0.2 + t * 0.72, 0.0085]; }), 5, [0, 1, 0]), shade(WOOD, -0.25), { bone: W, ink: 0.3 });
    const crook = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = -0.6 + t * 4.5; return [0, 0.115 - 0.115 * cos(a), 1.03 + 0.11 * sin(a), 0.021 * (1 - t * 0.6)]; }); b.add(strand([[0, 0, 0.9, 0.022], ...crook], 8, [1, 0, 0]), WOOD, { bone: W, ink: 0.8 });
    for (const [y, z, l] of [[-0.02, 0.98, 0.1], [0.01, 0.72, 0.07]]) b.add(lock([[0, 0, z - 0.04], [0.01, y - 0.05, z], [0.0, y - 0.05 - l * 0.4, z + l]], 0.012, { thin: 0.9, seg: 6, fat: 0.1, root: 0.95 }), WOOD, { bone: W, ink: 0.5 });
    b.add(cyl(0.003, 0.003, 0.07, 5), DARK, { bone: W, p: [0, 0.13, 1.09], r: alongZ, ink: 0 }); b.add(cone(0.05, 0.035, 8), DARK, { bone: W, p: [0, 0.13, 1.045], r: alongZ, ink: 0.5 }); b.add(ball(0.04, 12, 8), '#ffd27a', { bone: W, p: [0, 0.13, 0.995], s: [1, 1, 1.1], glow: 1, ink: 0.4 }); for (let i = 0; i < 4; i++) b.add(torus(0.042, 0.003, 14, 3, PI), DARK, { bone: W, p: [0, 0.13, 0.995], r: [i * PI / 4, 0, 0], s: [1, 1, 1], ink: 0 }); b.add(cyl(0.024, 0.03, 0.014, 8), DARK, { bone: W, p: [0, 0.13, 0.948], r: alongZ, ink: 0.4 });
  });
  return { asset: done(b, F.P), ...faceOf(F, hp, 'elder', { iris: ['#2a1a10', '#6a4826', '#c79a5c'], open: 0.55, tilt: -0.08, brow: { c: 'rgba(240,236,226,.9)', w: 18, dy: 10 }, lines: 0.6, shadow: 0.25, blush: 0.34, lash: '#3a2620' }) };
}

/** Sect master: white robe under a deep blue surcoat with cloud patterns, silver hair, tall crown, a slim sword. */
export function masterBody() {
  const F = start({ ...HUMAN, capeLen: 0.5 }), { b, O, C } = F, SK = '#f3cdae', WHITE = '#eef1f8', BLUE = '#2f5a9c', NIGHT = '#22365f', GOLD = '#d9b45a', HAIR = '#a7adbf', ICE = '#a9c6ee';
  const { front } = dressed(F, trunk(F, 1.04, 1.02), 0.0155, WHITE, C + 0.24); neck(F, SK);
  collar(F, front, [[1, 0, 0.05, ICE, 0.004], [1, -0.045, 0.045, BLUE, 0.008], [-1, 0, 0.05, ICE, 0.014], [-1, -0.045, 0.045, BLUE, 0.018], [-1, -0.071, 0.008, GOLD, 0.021]]); nape(F, BLUE, GOLD);
  // sleeveless surcoat: broad shoulder wings, open front
  for (const s of [1, -1]) for (const [fr, to, lift, col, vs] of [[0, 1, 0, BLUE, 6], [0.87, 1, 0.003, GOLD, 1], [0.76, 0.8, 0.003, ICE, 1]]) b.add(sheet((u, v0) => { const v = lerp(fr, to, v0), a = (u - 0.5) * 2.7; return [s * (0.062 + v * 0.235 - 0.04 * (1 - cos(a)) * v), C + 0.292 - 0.035 * v - 0.075 * v * v + 0.02 * sin(v * PI) + lift, sin(a) * (0.07 + 0.075 * v) - 0.012]; }, 16, vs), col, { bone: 0, skin: (x, y, z, o) => { const t = smooth(0.17, 0.27, abs(x)) * 0.55; o[0] = B.chest; o[4] = 1 - t; o[1] = s > 0 ? B.armL : B.armR; o[5] = t; }, ink: lift ? 0 : 0.9 });
  for (const S of SIDES) { robeArm(F, S, { robe: WHITE, trim: BLUE, lining: ICE, line: GOLD, skin: SK, bot: 0.148, len: 0.32, back: 0.13 }); legs(F, S, { cloth: '#cfd7ea', boot: NIGHT, cuff: GOLD }); }
  hang(F, { top: 0.15, bot: 0.31, len: 0.85, y0: 0.05, pleats: 13, amp: 0.022, us: 84, vs: 9 }, WHITE); hang(F, { top: 0.152, bot: 0.312, len: 0.85, y0: 0.05, pleats: 13, amp: 0.022, us: 84, vs: 1, from: 0.955 }, ICE, { ink: 0 });
  coat(F, { top: 0.163, bot: 0.42, len: 0.86, y0: 0.06, gap: 1.2, pleats: 9, amp: 0.03, back: 0.1, us: 84, vs: 12 }, { robe: BLUE, lining: NIGHT, trim: GOLD, line: ICE, glow: 4, edge: 0.07, hem: 0.95 });
  panel(F, 0.07, 0.66, GOLD, 0.006, { ink: 0.6 }); panel(F, 0.058, 0.635, WHITE, 0.011, { ink: 0 }); for (let i = 0; i < 3; i++) b.add(torus(0.024, 0.0045, 14, 4), BLUE, { bone: B.hips, skin: skirtSkin(0.8), p: [0, -0.12 - i * 0.16, 0.176 + (0.12 + i * 0.16) * 0.25 + 0.006 * sin(i * 2)], r: [-0.26, 0, 0], ink: 0 });
  belt(F, NIGHT, GOLD, 0.166, 0.105); b.add(cyl(0.04, 0.04, 0.022, 16), GOLD, { bone: B.hips, p: [0, 0.052, 0.146], r: alongZ, ink: 0.6 }); b.add(cyl(0.027, 0.027, 0.026, 14), '#8fd0c0', { bone: B.hips, p: [0, 0.052, 0.148], r: alongZ, ink: 0, glow: 0.2 });
  b.add(torus(0.026, 0.01, 16, 6), '#dff0e6', { bone: B.hips, p: [-0.125, -0.1, 0.135], ink: 0.4, skin: skirtSkin(0.8) }); for (let i = -1; i <= 1; i++) b.add(lock([[-0.125, -0.125, 0.135], [-0.126 + i * 0.008, -0.2, 0.145], [-0.127 + i * 0.016, -0.3, 0.16]], 0.009, { thin: 0.7, tip: 0.5, seg: 6 }), BLUE, { bone: B.hips, skin: skirtSkin(0.8), ink: 0.4 });
  const ck = chain([B.cape1, B.cape2], [0.02, -F.P.capeLen]), cloak = (fr, col, lift, vs, o = {}) => b.add(sheet((u, v0) => { const v = lerp(fr, 1, v0), q = (u - 0.5) * 2; return [q * lerp(0.15, 0.27, v), 0.03 - v * 1.05 - 0.05 * v * (1 - q * q), -0.022 - v * 0.09 - (1 - q * q) * 0.03 + sin(q * 9) * 0.02 * v - lift]; }, 28, vs), col, { bone: B.cape1, skin: ck, ...o }); cloak(0, BLUE, 0, 12); cloak(0.955, GOLD, 0.003, 1, { ink: 0 });
  b.add(sheet((u, v) => { const a = u * 2 * PI, r = 0.075 + v * 0.03; return [sin(a) * r, -0.42 + cos(a) * r, -0.122]; }, 24, 1), ICE, { bone: B.cape1, skin: ck, ink: 0 }); b.add(sheet((u, v) => { const a = u * PI, r = v * 0.066; return [sin(a) * r, -0.42 + cos(a) * r, -0.123]; }, 12, 1), ICE, { bone: B.cape1, skin: ck, ink: 0 }); // moon seal
  const hp = skull(F, SK, 1), L = locks(F, HAIR); cap(F, HAIR);
  fringe(L, [[0.004, -0.06, 0.16, 0.104, 0.017], [0.0, -0.085, 0.12, 0.075, 0.02], [0.008, 0.06, 0.16, 0.104, 0.017], [0.012, 0.085, 0.12, 0.075, 0.02]]); sideLocks(L, [[0.1, -0.2, 0.045, 0.018], [0.104, -0.07, 0.034, 0.02]]); mane(F, L, [[9, 0.96], [8, 0.72]], { w: 0.032 });
  for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.35; L([[sin(a) * 0.09, 0.228 + 0.045 * cos(a), 0.05 * cos(a) + 0.012], [sin(a) * 0.07, 0.288, -0.01], [sin(a) * 0.022, 0.302, -0.05]], 0.02, i, { out: [sin(a) * 0.5, 1, 0.3], seg: 7, fat: 0.4, thin: 0.3 }); }
  b.add(cyl(0.03, 0.04, 0.05, 14), BLUE, { bone: B.head, p: [0, 0.312, -0.055], r: [-0.2, 0, 0], ink: 0.6 }); for (const y of [0.29, 0.336]) b.add(torus(y < 0.3 ? 0.04 : 0.031, 0.0055, 16, 4), GOLD, { bone: B.head, p: [0, y, -0.05 - (y - 0.29) * 0.2], r: [PI / 2 - 0.2, 0, 0], ink: 0.3 });
  for (let i = -2; i <= 2; i++) b.add(lock([[i * 0.012, 0.33, -0.035], [i * 0.021, 0.372 - abs(i) * 0.008, -0.036], [i * 0.024, 0.425 - abs(i) * 0.026, -0.05]], 0.0125, { thin: 0.3, seg: 6, fat: 0.3 }), GOLD, { bone: B.head, ink: 0.3 }); b.add(cyl(0.0035, 0.0035, 0.2, 6), GOLD, { bone: B.head, p: [0, 0.312, -0.055], r: [0, 0, PI / 2 + 0.06], ink: 0.3 }); b.add(ball(0.01, 8, 6), '#5aa8ff', { bone: B.head, p: [0, 0.316, -0.018], glow: 0.7, ink: 0 });
  for (const s of [1, -1]) L([[s * 0.005, 0.089, 0.1045], [s * 0.028, 0.082, 0.1], [s * 0.044, 0.045, 0.094], [s * 0.046, 0.0, 0.098]], 0.0062, s + 1, { seg: 9, thin: 0.6, fat: 0.3, ink: 0.3 }); for (let i = -1; i <= 1; i++) L([[i * 0.01, 0.048, 0.078], [i * 0.017, 0.01, 0.092], [i * 0.012, -0.05, 0.1], [i * 0.004, -0.13 + abs(i) * 0.04, 0.096]], 0.0135, i + 1, { seg: 10, thin: 0.55, fat: 0.35, ink: 0.4 });
  // slim straight sword, water-blue core
  const W = B.weapon; b.add(cyl(0.0125, 0.0145, 0.2, 10), NIGHT, { bone: W, r: alongZ, ink: 0.5 }); for (let i = -2; i <= 2; i++) b.add(torus(0.0145, 0.003, 10, 4), GOLD, { bone: W, p: [0, 0, i * 0.036], ink: 0 }); b.add(ball(0.022, 10, 8), GOLD, { bone: W, p: [0, 0, -0.115], s: [0.7, 1, 0.8], ink: 0.5 });
  for (const s of [1, -1]) b.add(lock([[0, 0, 0.108], [0, s * 0.04, 0.108], [0, s * 0.072, 0.145]], 0.017, { thin: 0.6, seg: 6, fat: 0.2, out: [1, 0, 0] }), GOLD, { bone: W, ink: 0.5 }); b.add(ball(0.017, 10, 6), '#5aa8ff', { bone: W, p: [0, 0, 0.114], glow: 0.7, ink: 0.3 });
  b.add(edge(5, (t) => { const h = 0.023 * (t < 0.85 ? 1 - t * 0.15 : (1 - t) / 0.15 * 0.87) + 0.0003; return [h, 0.12 + t * 0.98, -h, 0.12 + t * 0.98, 0.007 * (1 - t * 0.5)]; }), '#e6eef8', { bone: W, glow: 0.12 }); b.add(edge(3, (t) => { const h = 0.0055 * (1 - t * 0.9); return [h, 0.13 + t * 0.78, -h, 0.13 + t * 0.78, 0.0088 * (1 - t * 0.4)]; }), '#8cc4ff', { bone: W, glow: 1, ink: 0 });
  for (let i = -1; i <= 1; i++) b.add(lock([[0, 0, -0.13], [i * 0.012, -0.08, -0.165], [i * 0.02, -0.22, -0.155]], 0.0085, { thin: 0.7, tip: 0.5, seg: 6 }), BLUE, { bone: W, ink: 0.4 });
  return { asset: done(b, F.P), ...faceOf(F, hp, 'master', { iris: ['#122a55', '#3f7ac4', '#cfe8ff'], open: 0.7, tilt: 0.05, brow: { c: '#8a90a6', w: 22, ang: 6 }, lines: 0.28, shadow: 0.35, blush: 0.1, lash: '#26222e', draw: (x) => { x.fillStyle = '#4b86d8'; x.beginPath(); x.moveTo(512, 300); x.quadraticCurveTo(528, 340, 512, 384); x.quadraticCurveTo(496, 340, 512, 300); x.fill(); } }) };
}

// ---------------------------------------------------------------- ruler of ruin
/** The father: black layered robes with ember linings, a crown of horns, silver hair, and a veil where the face should be. */
export function ruinBody(color = '#ff4a2a') {
  const F = start({ ...HUMAN, hip: 1.06, thigh: 0.49, shin: 0.49, shX: 0.225, upper: 0.31, fore: 0.29, capeLen: 0.55, bound: 3 }), { b, C } = F, SK = '#b99a94', NIGHT = '#1b151f', COAL = '#2c2230', BLOOD = '#8a1622', GOLD = '#c8963c', HAIR = '#d9d3dc', skin0 = still(B.chest);
  const { front } = dressed(F, trunk(F, 1.08, 1.05), 0.0155, COAL, C + 0.24); neck(F, NIGHT);
  collar(F, front, [[1, 0, 0.055, BLOOD, 0.004], [1, -0.05, 0.05, NIGHT, 0.008], [-1, 0, 0.055, BLOOD, 0.014], [-1, -0.05, 0.05, NIGHT, 0.018], [-1, -0.078, 0.009, GOLD, 0.021]]); nape(F, NIGHT, GOLD);
  for (const s of [1, -1]) for (const [fr, to, lift, col, vs] of [[0, 1, 0, NIGHT, 6], [0.88, 1, 0.003, GOLD, 1]]) b.add(sheet((u, v0) => { const v = lerp(fr, to, v0), a = (u - 0.5) * 2.7; return [s * (0.062 + v * 0.29 - 0.04 * (1 - cos(a)) * v), C + 0.3 + 0.05 * v * v + 0.03 * sin(v * PI) + lift, sin(a) * (0.08 + 0.085 * v) - 0.012]; }, 16, vs), col, { bone: 0, skin: skin0 });
  for (const S of SIDES) {
    const [s, a] = S; robeArm(F, S, { robe: NIGHT, trim: GOLD, lining: BLOOD, line: BLOOD, skin: SK, bot: 0.19, len: 0.42, back: 0.18 }); legs(F, S, { cloth: COAL, boot: NIGHT, cuff: GOLD });
    for (const [x, z, l] of [[0.05, 0.05, 0.2], [0.07, -0.03, 0.28], [0.03, -0.1, 0.18]]) b.add(lock([[s * x, 0.09, z], [s * (x + l * 0.5), 0.12 + l * 0.3, z * 1.2], [s * (x + l * 0.62), 0.12 + l * 0.95, z * 1.3 - 0.03]], 0.032, { thin: 0.6, seg: 8, fat: 0.15, root: 0.9 }), GOLD, { bone: a, ink: 0.7, tint: (px, y) => mixC(NIGHT, GOLD, smooth(0.1, 0.32, y)) });
  }
  hang(F, { top: 0.15, bot: 0.34, len: 0.96, y0: 0.05, pleats: 13, amp: 0.024, us: 84, vs: 10 }, COAL, { tint: (x, y) => mixC(COAL, BLOOD, smooth(-0.45, -0.96, y)) });
  coat(F, { top: 0.163, bot: 0.47, len: 1.02, y0: 0.06, gap: 1.0, pleats: 9, amp: 0.034, back: 0.14, us: 84, vs: 12 }, { robe: NIGHT, lining: BLOOD, trim: GOLD, line: BLOOD, edge: 0.08, hem: 0.95 });
  panel(F, 0.076, 0.8, GOLD, 0.006, { ink: 0.6 }); panel(F, 0.064, 0.775, NIGHT, 0.011, { ink: 0 }); for (let i = 0; i < 4; i++) b.add(new THREE.OctahedronGeometry(0.022), color, { bone: B.hips, skin: skirtSkin(0.8), p: [0, -0.12 - i * 0.16, 0.174 + (0.12 + i * 0.16) * 0.2], s: [0.8, 1.6, 0.2], glow: 1, ink: 0 });
  belt(F, BLOOD, GOLD, 0.168, 0.115); b.add(new THREE.OctahedronGeometry(0.046), color, { bone: B.hips, p: [0, 0.055, 0.158], s: [1.2, 0.9, 0.4], glow: 1.2, ink: 0.4 });
  const ck = chain([B.cape1, B.cape2], [0.02, -F.P.capeLen]), cloak = (lift, col, o = {}) => b.add(sheet((u, v) => { const q = (u - 0.5) * 2, rag = 0.12 * v * v * abs(sin(q * 8) * sin(q * 3 + 1)); return [q * lerp(0.17, 0.42, v), 0.04 - v * 1.3 + rag, -0.03 - v * 0.16 - (1 - q * q) * 0.04 + sin(q * 9) * 0.024 * v - lift]; }, 28, 12), col, { bone: B.cape1, skin: ck, ...o }); cloak(0.006, NIGHT, { tint: (x, y) => mixC(NIGHT, BLOOD, smooth(-0.6, -1.25, y)) }); cloak(0, BLOOD, { ink: 0 });
  // head: hair, veil with two burning eyes, horned crown
  skull(F, NIGHT, 1); const L = locks(F, HAIR), h = B.head; cap(F, HAIR); fringe(L, [[0.02, 0.07, 0.15, 0.108, 0.017], [0.03, 0.092, 0.1, 0.085, 0.02], [-0.02, -0.07, 0.15, 0.108, 0.017], [-0.03, -0.092, 0.1, 0.085, 0.02]]); sideLocks(L, [[0.108, -0.28, 0.05, 0.02], [0.112, -0.12, 0.036, 0.022]]); mane(F, L, [[9, 1.1], [9, 0.86]], { w: 0.034, flare: 1.15 });
  b.add(sheet((u, v) => { const a = (u - 0.5) * 2.5, r = 0.108 + 0.02 * v + 0.004 * sin(a * 9) * v; return [sin(a) * r * 0.95, 0.175 - v * (0.26 - 0.06 * abs(a)), cos(a) * r + 0.004]; }, 20, 8), NIGHT, { bone: h }); b.add(sheet((u, v) => { const a = (u - 0.5) * 2.5, r = 0.112; return [sin(a) * r * 0.95, 0.182 - v * 0.013, cos(a) * r + 0.004]; }, 20, 1), GOLD, { bone: h, ink: 0.3 });
  for (const s of [1, -1]) b.add(lock([[s * 0.016, 0.118, 0.119], [s * 0.042, 0.129, 0.117], [s * 0.074, 0.15, 0.101]], 0.0125, { thin: 0.5, seg: 7, fat: 0.4 }), color, { bone: h, glow: 1.6, ink: 0 });
  b.add(torus(0.108, 0.009, 28, 5), GOLD, { bone: h, p: [0, 0.225, -0.012], r: [PI / 2 + 0.16, 0, 0], s: [0.99, 1.13, 1], ink: 0.4 });
  for (const s of [1, -1]) for (const [x, z, l, w] of [[0.07, 0.05, 0.3, 0.024], [0.1, -0.02, 0.21, 0.019], [0.03, 0.09, 0.13, 0.014]]) b.add(lock([[s * x, 0.22, z], [s * (x + l * 0.34), 0.25 + l * 0.35, z * 0.9], [s * (x + l * 0.36), 0.25 + l * 0.8, z * 0.5 - 0.02], [s * (x + l * 0.16), 0.25 + l * 1.15, z * 0.3 - 0.05]], w, { thin: 0.8, seg: 11, fat: 0.12, root: 0.95 }), NIGHT, { bone: h, ink: 0.7, tint: (px, y) => mixC(NIGHT, color, smooth(0.36, 0.56, y)) });
  return { asset: done(b, F.P) };
}

// ---------------------------------------------------------------- golem
/** Chiselled stone: a sphere cut by planes, so it has flat faces and worn edges. half: half sizes. */
function block(half, seed, { cuts = 9, box = 0.86, fine = lite() ? 1 : 3, moss = 0 } = {}) {
  const R = T.mulberry(seed * 7919 + 13), planes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((n) => [...n.map((c) => c + (R() - 0.5) * 0.22), box + R() * 0.1]);
  for (let i = 0; i < cuts; i++) { const y = R() * 2 - 1, a = R() * 2 * PI, q = Math.sqrt(1 - y * y); planes.push([sin(a) * q, y, cos(a) * q, 0.92 + R() * 0.14]); }
  const g = new THREE.IcosahedronGeometry(1, fine), p = g.attributes.position, n = g.attributes.normal, green = new Float32Array(p.count), N = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let r = 1.25; const ts = planes.map((q) => { const d = q[0] * x + q[1] * y + q[2] * z, t = d > 0.05 ? q[3] / d : 9; r = min(r, t); return t; });
    N.set(0, 0, 0); planes.forEach((q, k) => { const w = Math.exp((r - ts[k]) * 30); N.x += q[0] * w; N.y += q[1] * w; N.z += q[2] * w; }); N.set(N.x / half[0], N.y / half[1], N.z / half[2]).normalize();
    const e = r; p.setXYZ(i, x * e * half[0], y * e * half[1], z * e * half[2]); n.setXYZ(i, N.x, N.y, N.z);
    green[i] = moss ? smooth(0.35, 0.8, N.y * (0.75 + 0.35 * sin(x * 9 + seed) * cos(z * 8 + seed)) + moss - 0.5) : 0;
  }
  g.userData.green = green; return g;
}
/** Tomb guardian: stacked carved stone, a stern mask, a sealed glowing heart, paper talismans on a rope, moss and a small pine. */
export function golemBody(color = '#8a6b3a') {
  const F = start({ ...HUMAN, hip: 1.02, thigh: 0.44, shin: 0.4, foot: 0.15, shX: 0.62, shY: 0.52, chest: 0.34, spine: 0.14, upper: 0.66, fore: 0.66, head: 0.5, headZ: 0.3, legX: 0.3, bound: 4 }), { b, H } = F;
  const HOT = '#ffc857', S0 = blend(color, '#9a917f', 0.3), S1 = shade(S0, 0.14), S2 = shade(S0, -0.3), S3 = shade(S0, -0.55), MOSS = '#6f8f3c', GOLD = '#c99a3f', PAPER = '#f1e4bd', RED = '#b3332a';
  let seed = 1; const stone = (bone, half, p, r = [0, 0, 0], col = S0, o = {}) => { const g = block(half, seed++, o), m = g.userData.green, c = new THREE.Color(col); b.add(g, col, { bone, p, r, glow: 5, ink: 1.6, tint: o.moss ? (x, y, z, i) => mixC(c, MOSS, m[i]) : undefined }); };
  // trunk: pelvis, two waist rings, ribs, breast plates, back hump
  stone(B.hips, [0.42, 0.24, 0.34], [0, 0.0, 0], [0, 0, 0], S2); stone(B.spine, [0.36, 0.17, 0.31], [0, 0.1, 0.0], [0, 0.3, 0], S3); stone(B.spine, [0.45, 0.17, 0.37], [0, 0.3, 0.01], [0, -0.2, 0], S2);
  stone(B.chest, [0.68, 0.42, 0.44], [0, 0.34, -0.06], [-0.06, 0, 0], S0, { cuts: 14 }); for (const s of [1, -1]) { stone(B.chest, [0.33, 0.27, 0.16], [s * 0.4, 0.44, 0.32], [-0.16, s * 0.42, s * 0.16], S1); stone(B.chest, [0.24, 0.13, 0.13], [s * 0.24, 0.08, 0.34], [0.12, s * 0.3, s * 0.14], S0); stone(B.chest, [0.4, 0.25, 0.4], [s * 0.36, 0.68, -0.16], [0.1, 0, -s * 0.2], S1, { moss: 0.62 }); }
  stone(B.chest, [0.44, 0.36, 0.3], [0, 0.52, -0.42], [0.35, 0, 0], S2, { moss: 0.66 }); for (const [y, z, w] of [[0.82, -0.6, 0.2], [0.56, -0.74, 0.17], [0.3, -0.68, 0.14], [0.08, -0.5, 0.12]]) stone(B.chest, [w, 0.1, 0.09], [0, y, z], [0.5 - y * 0.6, 0, 0], S1, { moss: 0.7, cuts: 6, fine: 2 });
  // the heart: bronze ring with rays set in the stone
  const hz = 0.57; b.add(cyl(0.21, 0.24, 0.12, 8), S3, { bone: B.chest, p: [0, 0.24, hz - 0.17], r: alongZ, glow: 5, s: [1, 2.6, 1] }); b.add(torus(0.17, 0.026, 24, 6), GOLD, { bone: B.chest, p: [0, 0.24, hz + 0.02], ink: 0.8 }); b.add(ball(0.14, 14, 8), HOT, { bone: B.chest, p: [0, 0.24, hz + 0.0], s: [1, 1, 0.5], glow: 1.4, ink: 0 }); b.add(new THREE.OctahedronGeometry(0.075), '#fff3c4', { bone: B.chest, p: [0, 0.24, hz + 0.07], s: [0.8, 1.35, 0.5], glow: 1.6, ink: 0.3 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI; b.add(cone(0.026, 0.09, 4), GOLD, { bone: B.chest, p: [sin(a) * 0.215, 0.24 + cos(a) * 0.215, hz + 0.02], r: [0, 0, -a], s: [1, 1, 0.5], ink: 0.5 }); }
  // head: carved guardian mask under a crested helmet
  const h = B.head, q = (x, y, z) => [H.x + x, H.y + y, H.z + z], mask = [egg(q(0, 0.17, 0), [0.21, 0.23, 0.2], h, 0.03), rod(q(-0.13, 0.05, 0.08), q(0.13, 0.05, 0.08), 0.1, 0.1, h, 0.04), rod(q(0, 0.21, 0.19), q(0, 0.12, 0.25), 0.03, 0.045, h, 0.02), rod(q(-0.07, 0.03, 0.17), q(0.07, 0.03, 0.17), 0.042, 0.042, h, 0.015)];
  for (const s of [1, -1]) mask.push(rod(q(s * 0.03, 0.225, 0.2), q(s * 0.17, 0.275, 0.13), 0.036, 0.03, h, 0.015), egg(q(s * 0.13, 0.12, 0.14), [0.065, 0.05, 0.06], h, 0.02), egg(q(s * 0.085, 0.185, 0.225), [0.05, 0.026, 0.05], h, 0.01, true), rod(q(s * 0.045, 0.095, 0.24), q(s * 0.085, 0.065, 0.22), 0.012, 0.01, h, 0.01));
  mask.push(egg(q(0, 0.062, 0.24), [0.09, 0.014, 0.05], h, 0.008, true)); put(b, mask, 0.0165, S1, { glow: 5, ink: 1.3, most: 0.042, tint: (x, y, z) => mixC(S1, S3, smooth(H.z + 0.19, H.z + 0.12, z) * 0.6) });
  for (const s of [1, -1]) { b.add(ball(0.033, 10, 6), HOT, { bone: h, p: [s * 0.085, 0.183, 0.188], s: [1.35, 0.62, 0.7], r: [0, 0, s * 0.18], glow: 1.5, ink: 0 }); b.add(lock([[s * 0.06, 0.035, 0.215], [s * 0.075, 0.08, 0.24], [s * 0.078, 0.135, 0.235]], 0.017, { thin: 0.9, fat: 0.1, root: 0.95, seg: 6 }), '#d9cdb0', { bone: h, ink: 0.6 });
    stone(h, [0.07, 0.19, 0.15], [s * 0.24, 0.15, 0.0], [0, 0, s * 0.08], S0); b.add(torus(0.05, 0.014, 14, 5), GOLD, { bone: h, p: [s * 0.312, 0.13, 0.02], r: [0, PI / 2, 0], ink: 0.5 }); }
  stone(h, [0.27, 0.075, 0.24], [0, 0.33, 0.02], [-0.08, 0, 0], S0, { moss: 0.5 }); stone(h, [0.18, 0.08, 0.17], [0, 0.44, -0.01], [0, 0.2, 0], S2, { moss: 0.6 }); stone(h, [0.09, 0.09, 0.09], [0, 0.55, -0.02], [0, 0.6, 0], S1, { moss: 0.62 });
  for (let i = 0; i < 5; i++) stone(h, [0.042, 0.085 - abs(i - 2) * 0.014, 0.045], [(i - 2) * 0.072, -0.075 + abs(i - 2) * 0.02, 0.17 - abs(i - 2) * 0.012], [0.1, 0, 0], i % 2 ? S1 : S0, { cuts: 5, fine: 1 }); // carved beard
  stone(B.chest, [0.2, 0.16, 0.2], [0, 0.6, 0.16], [0.5, 0, 0], S3);
  for (const [s, a, f, hd, t, k, ft] of SIDES) {
    stone(a, [0.3, 0.28, 0.32], [s * 0.08, 0.06, 0], [0, 0, -s * 0.15], S1, { moss: 0.6, cuts: 12 }); stone(a, [0.35, 0.1, 0.36], [s * 0.1, 0.27, -0.01], [0, 0.3, -s * 0.28], S0, { moss: 0.72 }); stone(a, [0.19, 0.24, 0.2], [0, -0.32, 0], [0, 0.4, 0], S2);
    b.add(torus(0.13, 0.024, 20, 5), GOLD, { bone: a, p: [s * 0.36, 0.03, 0.02], r: [0, PI / 2, -s * 0.15], ink: 0.6 }); b.add(ball(0.055, 10, 6), HOT, { bone: a, p: [s * 0.365, 0.03, 0.02], s: [0.5, 1, 1], glow: 1.2, ink: 0 });
    stone(f, [0.2, 0.13, 0.2], [0, -0.03, 0], [0, 0.2, 0], S3); stone(f, [0.27, 0.27, 0.28], [s * 0.01, -0.29, 0.02], [0, 0.1, 0], S0, { cuts: 12 }); stone(f, [0.31, 0.085, 0.32], [s * 0.01, -0.15, 0.02], [0, 0.5, 0], S1, { moss: 0.45 }); stone(f, [0.29, 0.08, 0.3], [0, -0.5, 0.02], [0, 0.2, 0], S1);
    b.add(cyl(0.272, 0.272, 0.075, 8), GOLD, { bone: f, p: [s * 0.01, -0.36, 0.02], r: [0, 0.2, 0] }); b.add(cyl(0.276, 0.276, 0.022, 8), HOT, { bone: f, p: [s * 0.01, -0.36, 0.02], r: [0, 0.2, 0], glow: 1.1, ink: 0 });
    stone(hd, [0.23, 0.18, 0.25], [0, -0.09, 0.03], [0, 0, 0], S1); for (let i = 0; i < 4; i++) { stone(hd, [0.105, 0.11, 0.062], [s * 0.07, -0.21, 0.2 - i * 0.12], [0, 0, s * 0.1], i % 2 ? S0 : S1, { cuts: 5, fine: 1 }); stone(hd, [0.1, 0.075, 0.058], [-s * 0.08, -0.25, 0.2 - i * 0.12], [0, 0, -s * 0.2], S2, { cuts: 5, fine: 1 }); } stone(hd, [0.075, 0.13, 0.08], [-s * 0.14, -0.13, 0.26], [0.5, 0, -s * 0.3], S0, { cuts: 5, fine: 1 });
    stone(t, [0.23, 0.25, 0.25], [0, -0.17, 0], [0, 0.2, 0], S2); stone(k, [0.17, 0.13, 0.1], [0, 0.0, 0.17], [-0.1, 0, 0], S1, { cuts: 6 }); stone(k, [0.22, 0.2, 0.23], [0, -0.17, 0], [0, 0.1, 0], S0); stone(k, [0.25, 0.07, 0.26], [0, -0.33, 0], [0, 0.4, 0], S1); stone(ft, [0.22, 0.12, 0.26], [0, -0.03, 0.06], [0, 0, 0], S2);
    for (let i = -1; i <= 1; i++) stone(ft, [0.08, 0.075, 0.1], [i * 0.135, -0.07, 0.29 - abs(i) * 0.03], [0, i * 0.2, 0], S1, { cuts: 5, fine: 1 });
  }
  // burial rope with paper seals, hung from shoulder to hip
  const cord = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [0.6 - t * 1.14, 0.62 - 0.72 * t - 0.09 * sin(t * PI), 0.3 + 0.26 * sin(t * PI) ** 0.6, 0.03 + 0.006 * (i % 2)]; }); b.add(strand(cord, 7), '#d4bd86', { bone: B.chest, ink: 0.9 });
  for (const i of [4, 8, 17, 21]) { const [x, y, z] = cord[i], w = 0.052, l = i % 2 ? 0.3 : 0.25, k = (i - 12) * 0.012, page = (w0, y0, l0, col, lift) => b.add(sheet((u, v) => [x + k * v + (u - 0.5) * 2 * w0, y - y0 - v * l0, z + 0.035 + lift + 0.03 * sin(v * 2.6) - v * 0.02], 2, 5), col, { bone: B.chest, ink: lift ? 0 : 0.7 }); page(w, 0.01, l, PAPER, 0); page(w * 0.16, 0.05, l * 0.62, RED, 0.004); page(w * 0.55, 0.07, 0.022, RED, 0.004); page(w * 0.55, 0.12, 0.022, RED, 0.004); }
  // small pine on the shoulder, hanging moss
  b.add(strand([[-0.42, 0.84, -0.22, 0.05], [-0.4, 0.98, -0.24, 0.036], [-0.48, 1.09, -0.22, 0.028], [-0.4, 1.22, -0.26, 0.02], [-0.44, 1.3, -0.26, 0.008]], 7), '#5a3d28', { bone: B.chest }); b.add(strand([[-0.46, 1.06, -0.22, 0.02], [-0.58, 1.1, -0.2, 0.014], [-0.66, 1.12, -0.18, 0.006]], 5), '#5a3d28', { bone: B.chest });
  for (const [x, y, z, r] of [[-0.44, 1.33, -0.26, 0.17], [-0.65, 1.15, -0.18, 0.14], [-0.3, 1.18, -0.28, 0.12]]) { const g = new THREE.IcosahedronGeometry(1, lite() ? 1 : 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const e = 1 + 0.13 * sin(p.getX(i) * 9 + r * 40) * cos(p.getZ(i) * 8); p.setXYZ(i, p.getX(i) * e, max(p.getY(i), -0.35) * e, p.getZ(i) * e); } b.add(g, MOSS, { bone: B.chest, p: [x, y, z], s: [r, r * 0.45, r * 0.85], tint: (_, yy) => mixC('#3f6330', '#86a94a', smooth(y - r * 0.2, y + r * 0.35, yy)) }); }
  for (let i = 0; i < 10; i++) { const s = i % 2 ? -1 : 1, x = s * (0.26 + (i * 0.37 % 1) * 0.45), z = 0.1 + (i * 0.61 % 1) * 0.12, l = 0.14 + (i * 0.43 % 1) * 0.18; b.add(lock([[x, 0.86 - abs(x) * 0.12, z - 0.12], [x, 0.84 - abs(x) * 0.1, z + 0.06], [x + 0.01, 0.76 - l * 0.4, z + 0.12], [x, 0.76 - l, z + 0.13]], 0.05, { thin: 0.35, seg: 8, fat: 0.3 }), shade(MOSS, (i % 3) * -0.12), { bone: B.chest, ink: 0.6 }); }
  return { asset: done(b, F.P) };
}

// ---------------------------------------------------------------- reaper
/** Warden of the gate: empty hood with two cold eyes, a torn layered robe fading into soul-light, a moon-blade scythe. */
export function reaperBody(color = '#d8d8e8') {
  const F = start({ ...HUMAN, hip: 1.3, thigh: 0.5, shin: 0.5, shX: 0.3, shY: 0.3, chest: 0.26, upper: 0.42, fore: 0.42, head: 0.36, headZ: 0.08, capeLen: 0.75, bound: 4 }), { b, O, at, C, H } = F;
  const CLOTH = '#2b2540', DARK = '#171225', SOUL = '#a88cff', PLUM = '#5b4a94', BONE = blend(color, '#efe4cc', 0.6), SILVER = blend(color, '#8d8ca8', 0.45), hem = (len, k = 0.8) => (x, y) => mixC(CLOTH, PLUM, smooth(-len * 0.5, -len, y) * k);
  const body = [egg([0, C + 0.15, 0], [0.25, 0.22, 0.155], B.chest, 0.09), egg([0, C - 0.1, 0], [0.175, 0.2, 0.12], B.spine, 0.08), egg([0, O[B.hips].y + 0.02, 0], [0.19, 0.13, 0.135], B.hips, 0.07), rod([-0.24, C + 0.29, -0.02], [0.24, C + 0.29, -0.02], 0.09, 0.09, B.chest, 0.06), rod([0, C + 0.26, 0], [0, C + 0.36, 0.05], 0.13, 0.09, B.chest, 0.05)];
  const { front, round } = dressed(F, body, 0.0195, CLOTH, C + 0.4), sk = trunkSkin(F);
  // ribs of old silver, closed over a soul
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) { const y = C + 0.21 - i * 0.075, p = (u) => { const a = s * (0.13 + u * 1.25), yy = y - 0.05 * (1 - u) + 0.05 * u * u, r = round(a, yy) + 0.017 + 0.012 * sin(u * PI); return [sin(a) * r, yy, cos(a) * r]; }; b.add(lock([p(0), p(0.3), p(0.65), p(1)], 0.0225 - i * 0.0015, { thin: 0.7, seg: 9, fat: 0.25, root: 0.8, out: [s * 0.5, 0, 1] }), SILVER, { bone: 0, skin: sk, ink: 0.7 }); }
  b.add(strand([0.24, 0.14, 0.04, -0.06, -0.16].map((y, i) => [0, C + y, front(0, C + y) + 0.018, 0.022 + 0.005 * (i % 2)]), 6), SILVER, { bone: 0, skin: sk, ink: 0.7 }); b.add(new THREE.OctahedronGeometry(0.05), SOUL, { bone: 0, skin: still(B.chest), p: [0, C + 0.11, front(0, C + 0.11) + 0.035], s: [0.8, 1.4, 0.5], glow: 1.4, ink: 0.4 });
  // hood: deep cloth cowl, nothing inside but eyes
  const h = B.head, q = (x, y, z) => [H.x + x, H.y + y, H.z + z], cowl = [egg(q(0, 0.17, -0.02), [0.165, 0.2, 0.175], h, 0.05), rod(q(0, 0.28, -0.06), q(0, 0.4, -0.27), 0.1, 0.018, h, 0.07), rod(q(0, 0.31, 0.06), q(0, 0.255, 0.155), 0.07, 0.03, h, 0.05), egg(q(0, -0.02, -0.03), [0.2, 0.09, 0.17], h, 0.06), egg(q(0, 0.115, 0.165), [0.108, 0.155, 0.17], h, 0.012, true)];
  const inside = (x, y, z) => hypot((x - H.x) / 0.108, (y - H.y - 0.115) / 0.155, (z - H.z - 0.165) / 0.17); put(b, cowl, 0.0145, DARK, { most: 0.03, tint: (x, y, z) => mixC('#000000', DARK, smooth(1.0, 1.05, inside(x, y, z))) });
  b.add(ball(0.112, 14, 10), '#030106', { bone: h, p: [0, 0.13, 0.035], s: [0.95, 1.25, 0.6], glow: 1, ink: 0 }); for (const s of [1, -1]) { b.add(lock([[s * 0.018, 0.13, 0.108], [s * 0.044, 0.142, 0.11], [s * 0.074, 0.162, 0.1]], 0.0125, { thin: 0.5, seg: 7, fat: 0.4 }), SOUL, { bone: h, glow: 1.6, ink: 0 }); b.add(ball(0.007, 6, 5), '#ffffff', { bone: h, p: [s * 0.044, 0.143, 0.1165], glow: 1.6, ink: 0 }); }
  const rim = Array.from({ length: 29 }, (_, i) => { const a = -2.75 + (i / 28) * 5.5; return [sin(a) * 0.112, 0.118 + cos(a) * 0.163, 0.118 + 0.035 * cos(a) - 0.03 * abs(sin(a)), 0.008]; }); b.add(strand(rim, 5), SILVER, { bone: h, ink: 0.4 });
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42, l = 0.2 - abs(i - 3) * 0.03; b.add(lock([[sin(a) * 0.15, 0.27, cos(a) * 0.13 - 0.05], [sin(a) * 0.185, 0.32, cos(a) * 0.155 - 0.05], [sin(a) * 0.2, 0.32 + l * 0.6, cos(a) * 0.14 - 0.06], [sin(a) * (0.185 + 0.02 * (i % 2)), 0.32 + l, cos(a) * 0.1 - 0.07]], 0.0215, { thin: 0.75, seg: 8, fat: 0.25, root: 0.8 }), BONE, { bone: h, ink: 0.7, tint: (x, y) => mixC('#6b5f66', BONE, smooth(0.3, 0.42, y)) }); } // thorn crown
  b.add(strand(Array.from({ length: 19 }, (_, i) => { const a = -1.75 + (i / 18) * 3.5; return [sin(a) * 0.165, 0.272 - 0.012 * cos(a), cos(a) * 0.145 - 0.05, 0.012]; }), 5), SILVER, { bone: h, ink: 0.5 });
  for (const [s, a, f, hd] of SIDES) {
    put(b, [rod(at(a, -s * 0.04), at(f, 0, 0.0), 0.088, 0.062, a, 0.04), rod(at(f), at(hd, 0, 0.03), 0.055, 0.03, f, 0.03)], 0.0175, CLOTH, { tint: (x, y) => (y < O[f].y - 0.1 ? DARK : CLOTH) });
    const sl = { top: 0.085, bot: 0.25, len: 0.44, pleats: 6, amp: 0.022, flat: 1.4, curve: 1.3, back: 0.2, y0: 0.05, us: 46, vs: 12 }; b.add(tear(drape(sl), -0.3, 0.09, s), CLOTH, { bone: f, s: [0.62, 1, 1], tint: hem(0.44) }); b.add(tear(drape({ ...sl, off: -0.008, from: 0.2 }), -0.3, 0.09, s), PLUM, { bone: f, s: [0.62, 1, 1], ink: 0, tint: (x, y) => mixC('#1b1430', PLUM, smooth(-0.1, -0.5, y)) });
    fist(F, s, hd, BONE, 1.3); for (let i = 0; i < 4; i++) b.add(lock([[-s * 0.024, -0.09, 0.058 - i * 0.026], [-s * 0.05, -0.095, 0.06 - i * 0.026], [-s * 0.07, -0.066, 0.062 - i * 0.026]], 0.0095, { seg: 5, thin: 0.8, fat: 0.1, root: 0.95 }), DARK, { bone: hd, ink: 0.3 }); for (const y of [0.05, 0.075]) b.add(torus(0.04, 0.01, 12, 5), SILVER, { bone: hd, p: [0, y, 0], r: alongZ, ink: 0.4 });
    // shoulders: crow feathers under a silver plate and a bone hook
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const z = (i - 2.5) / 2.5, l = 0.34 - r * 0.1 - abs(z) * 0.07; b.add(lock([[-s * 0.06, 0.1 + r * 0.02, z * 0.07], [s * (0.08 + r * 0.02), 0.1 + r * 0.02, z * 0.12], [s * (0.15 + r * 0.015), 0.1 - l * 0.5, z * 0.17], [s * (0.165 + 0.02 * (i % 2)), 0.1 - l, z * 0.2]], 0.052, { thin: 0.14, seg: 9, fat: 0.55, root: 0.5, out: [s, 0.7, 0] }), r ? DARK : shade(CLOTH, (i % 2) * 0.05), { bone: a, ink: 0.7 }); }
    b.add(sheet((u, v) => { const an = (u - 0.5) * 3.4, t = v * 1.25, r = 0.012 + 0.118 * sin(t); return [s * (cos(an) * r + 0.01), 0.055 + 0.1 * cos(t) - 0.03 * v * cos(an * 3), sin(an) * r * 1.1]; }, 24, 6), SILVER, { bone: a }); for (const [x, z, l] of [[0.05, 0, 0.3], [0.07, 0.07, 0.17], [0.07, -0.07, 0.17]]) b.add(lock([[s * x, 0.12, z], [s * (x + l * 0.35), 0.13 + l * 0.35, z * 1.3], [s * (x + l * 0.3), 0.13 + l, z * 1.2]], 0.03 * (l / 0.3) ** 0.5, { thin: 0.9, fat: 0.08, root: 0.95, seg: 8 }), BONE, { bone: a, ink: 0.7, tint: (x0, y) => mixC('#5d5260', BONE, smooth(0.12, 0.26, y)) });
  }
  // robe: three torn layers, belt with chain, bell and soul lantern
  const layer = (o, below, depth, seed, col, x = {}) => b.add(tear(drape({ flat: 0.84, ...o }), below, depth, seed), col, { bone: B.hips, skin: skirtSkin(o.len), tint: hem(o.len), ...x });
  layer({ top: 0.19, bot: 0.42, len: 1.36, y0: 0.05, pleats: 11, amp: 0.035, us: 108, vs: 17 }, -0.95, 0.3, 1, CLOTH, { tint: (x, y) => mixC(DARK, SOUL, smooth(-0.75, -1.35, y) * 0.75) }); layer({ top: 0.205, bot: 0.56, len: 1.2, y0: 0.06, gap: 0.8, pleats: 9, amp: 0.04, back: 0.12, us: 104, vs: 17 }, -0.75, 0.3, 2.4, CLOTH); layer({ top: 0.205, bot: 0.56, len: 1.2, y0: 0.06, gap: 0.8, pleats: 9, amp: 0.04, back: 0.12, us: 104, vs: 17, off: -0.008 }, -0.75, 0.3, 2.4, DARK, { ink: 0, tint: undefined }); layer({ top: 0.215, bot: 0.4, len: 0.5, y0: 0.07, gap: 1.5, pleats: 8, amp: 0.025, us: 72, vs: 8 }, -0.25, 0.14, 4, DARK, { tint: undefined });
  const tab = (w, l, col, z, x = {}) => b.add(sheet((u, v) => { const k = (u - 0.5) * 2; return [k * w * (1 + v * 0.3), 0.03 - v * l - (1 - abs(k)) * 0.09 * v, 0.178 + v * 0.2 - k * k * 0.02 + 0.01 * sin(v * 8 + k) * v + z]; }, 6, 14), col, { bone: B.hips, skin: skirtSkin(1), ...x }); tab(0.095, 0.82, SILVER, 0.008, { ink: 0.7 }); tab(0.08, 0.79, DARK, 0.014, { ink: 0 }); for (let i = 0; i < 4; i++) b.add(torus(0.034 - i * 0.004, 0.0055, 14, 4, i % 2 ? 2 * PI : 4.4), i % 2 ? SOUL : SILVER, { bone: B.hips, skin: skirtSkin(1), p: [0, -0.16 - i * 0.16, 0.204 + (0.13 + i * 0.16) * 0.244 + 0.01 * sin(i * 1.6) * 0.5], r: [-0.22, 0, 0.9], glow: i % 2 ? 0.9 : 0, ink: 0 });
  belt(F, '#3a3056', SILVER, 0.206, 0.12); b.add(torus(0.05, 0.013, 18, 6), SILVER, { bone: B.hips, p: [0, 0.06, 0.186], ink: 0.6 }); b.add(ball(0.034, 10, 8), SOUL, { bone: B.hips, p: [0, 0.06, 0.186], s: [1, 1, 0.5], glow: 1.1, ink: 0 });
  for (let i = 0; i < 11; i++) { const t = i / 10, a = lerp(0.35, 1.35, t); b.add(torus(0.021, 0.0055, 9, 4), SILVER, { bone: B.hips, skin: skirtSkin(1), p: [sin(a) * 0.29, 0.03 - 0.15 * sin(t * PI), cos(a) * 0.252], r: [0, a + (i % 2 ? 1.3 : 0.1), t * 2 - 1], s: [1.35, 1, 1], ink: 0.2 }); }
  const lx = 0.292, lz = 0.08; b.add(cone(0.05, 0.05, 6), SILVER, { bone: B.hips, skin: skirtSkin(1), p: [lx, -0.06, lz], ink: 0.6 }); b.add(ball(0.036, 10, 8), SOUL, { bone: B.hips, skin: skirtSkin(1), p: [lx, -0.13, lz], s: [1, 1.35, 1], glow: 1.5, ink: 0.4 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI; b.add(cyl(0.0045, 0.0045, 0.1, 4), SILVER, { bone: B.hips, skin: skirtSkin(1), p: [lx + sin(a) * 0.043, -0.13, lz + cos(a) * 0.043], ink: 0.2 }); } b.add(cyl(0.05, 0.038, 0.02, 6), SILVER, { bone: B.hips, skin: skirtSkin(1), p: [lx, -0.187, lz], ink: 0.5 });
  // torn cape
  const ck = chain([B.cape1, B.cape2], [0.02, -F.P.capeLen]); for (const [x0, w, l, z, sd] of [[0, 0.3, 1.5, 0, 0.5], [0.15, 0.13, 1.66, -0.03, 2], [-0.15, 0.13, 1.6, -0.03, 3.3]]) b.add(sheet((u, v) => { const k = (u - 0.5) * 2, x = x0 * (1 + v) + k * w * (1 + v * 0.45), rag = v > 0.6 ? (v - 0.6) * 0.55 * abs(sin(k * 6 + sd) * sin(k * 2.7 + sd * 3)) : 0; return [x, 0.07 - (v - rag) * l, -0.05 - v * 0.14 - (1 - k * k) * 0.04 + sin(k * 7 + sd) * 0.026 * v + z]; }, w > 0.2 ? 32 : 16, 16), DARK, { bone: B.cape1, skin: ck, tint: (x, y) => mixC(DARK, PLUM, smooth(-0.7, -1.5, y) * 0.8) });
  // scythe
  leaning(F, 0.14, () => {
    const W = B.weapon; b.add(strand(Array.from({ length: 19 }, (_, i) => { const t = i / 18; return [0, 0.028 * sin(t * 5.6 - 1.8), -0.98 + t * 2.86, 0.022 + 0.003 * sin(i * 2)]; }), 8, [0, 1, 0]), '#4a3a5c', { bone: W, ink: 0.8 }); for (const z of [-0.92, -0.16, 0.16, 0.7, 1.2]) b.add(torus(0.027, 0.009, 12, 5), SILVER, { bone: W, p: [0, 0.028 * sin(((z + 0.98) / 2.86) * 5.6 - 1.8), z], ink: 0.4 }); b.add(cone(0.032, 0.2, 6), SILVER, { bone: W, p: [0, -0.027, -1.06], r: [-PI / 2, 0, 0], ink: 0.6 });
    const arc = (t, w = 1) => { const y = 0.1 - 1.66 * t, back = 2.03 + 0.13 * sin(min(1, t * 1.5) * PI * 0.8) - 0.82 * t ** 2.1, inner = 1.83 + 0.02 * sin(t * PI) - 0.6 * t ** 1.7; return [y, back, y - 0.03 * (1 - t), lerp(back, inner, w)]; };
    b.add(edge(22, (t) => [...arc(t), 0.024 * (1 - t * 0.7)], 0.3), color, { bone: W, glow: 0.12 }); b.add(edge(22, (t0) => { const t = 0.08 + t0 * 0.915, [y1, z1, y2, z2] = arc(t); return [lerp(y1, y2, 0.86), lerp(z1, z2, 0.86), y2, z2 - 0.004, 0.0085 * (1 - t * 0.6)]; }), SOUL, { bone: W, glow: 1.3, ink: 0 });
    for (const t of [0.12, 0.26, 0.4]) { const [y1, z1, , z2] = arc(t); b.add(torus(0.032 - t * 0.02, 0.006, 14, 4), '#6c63a0', { bone: W, p: [0, y1, lerp(z1, z2, 0.4)], r: [0, PI / 2, 0], s: [1, 1, 5], ink: 0 }); }
    for (const [y, z, l] of [[0.08, 1.96, 0.3], [0.06, 1.86, 0.2], [0.04, 2.04, 0.2]]) b.add(lock([[0, y - 0.05, z], [0, y + l * 0.5, z + 0.03], [0, y + l, z - 0.09]], 0.036, { thin: 0.5, seg: 8, fat: 0.1, root: 0.9, out: [1, 0, 0] }), BONE, { bone: W, ink: 0.7 }); put(b, [egg([O[W].x, O[W].y + 0.01, O[W].z + 1.92], [0.06, 0.08, 0.1], W, 0.02), rod([O[W].x, O[W].y - 0.03, O[W].z + 1.85], [O[W].x, O[W].y - 0.05, O[W].z + 1.8], 0.045, 0.035, W, 0.02)], 0.014, BONE); for (const s of [1, -1]) b.add(ball(0.017, 8, 6), SOUL, { bone: W, p: [s * 0.052, 0.01, 1.9], glow: 1.4, ink: 0 });
    for (let i = -1; i <= 1; i++) b.add(lock([[0, 0, 1.76], [i * 0.02, -0.12, 1.72], [i * 0.04 + 0.01, -0.3 - (i ? 0 : 0.08), 1.7]], 0.02, { thin: 0.2, tip: 0.3, seg: 7 }), PLUM, { bone: W, ink: 0.5 });
  });
  return { asset: done(b, F.P) };
}

// ---------------------------------------------------------------- four-legged beasts
/** Flat mark laid on a sculpted head: a leaf shape from `c` along `along`, seen from direction `d`. top and low bend its two edges. */
function decal(b, shell, bone, org, c, d, along, len, top, low, color, { lift = 0.003, us = 10, glow = 0, vs = 2 } = {}) {
  const D = new THREE.Vector3(...d).normalize(), A = new THREE.Vector3(...along).addScaledVector(D, -new THREE.Vector3(...along).dot(D)).normalize(), U = new THREE.Vector3().crossVectors(D, A).normalize(), ray = new THREE.Raycaster(), P = new THREE.Vector3(); if (U.y < 0) U.negate();
  const [X, Y, Z] = [org.x + c[0], org.y + c[1], org.z + c[2]], local = new THREE.BufferGeometry(); local.attributes = shell.geometry.attributes; local.index = shell.geometry.index; // only the triangles nearby, so the rays stay cheap
  const near = new THREE.Mesh(cull(local, (x, y, z) => hypot(x - X, y - Y, z - Z) > len * 1.1), shell.material);
  b.add(sheet((u, v) => { P.set(X, Y, Z).addScaledVector(A, (u - 0.5) * len).addScaledVector(U, lerp(low(u), top(u), v)); ray.set(P.clone().addScaledVector(D, 0.6), D.clone().negate()); const h = ray.intersectObject(near)[0]; if (h) P.copy(h.point); P.addScaledVector(D, lift); return [P.x - org.x, P.y - org.y, P.z - org.z]; }, us, vs), color, { bone, glow, ink: 0 });
}
const arch = (h, tilt = 0, p = 0.8) => (u) => h * max(0, sin(u * PI)) ** p + tilt * (u - 0.5);
/** Slanted almond eye with dark lids. */
function beastEye(b, shell, bone, org, s, c, { len, h, tilt, eye, d = [0.72, 0.16, 0.68], lid = '#140b10', k: up = 1 }) {
  const dir = [d[0] * s, d[1], d[2]], al = [s, 0, -1], C = [c[0] * s, c[1], c[2]], put1 = (k, h1, h2, t, col, lift, glow = 0, us = 10, cc = C) => decal(b, shell, bone, org, cc, dir, al, len * k, arch(h1, t), arch(-h2, t), col, { lift: lift * up, glow, us });
  put1(1.55, h * 1.55, h * 1.2, tilt * 1.5, lid, 0.0025); put1(1, h, h * 0.75, tilt, eye, 0.0045, 0.95); put1(0.2, h * 0.9, h * 0.72, 0, '#1a0608', 0.006, 0, 6); put1(0.17, h * 0.3, h * 0.05, 0, '#ffffff', 0.0075, 1, 6, [C[0] - s * len * 0.1, C[1] + h * 0.4, C[2] + len * 0.1]);
}
const beast = (kind) => { const R = quadRig(kind === 'fox'), b = new Builder(R.org); return { ...R, b, at: (i, x = 0, y = 0, z = 0) => [R.org[i].x + x, R.org[i].y + y, R.org[i].z + z] }; };
const beastDone = ({ b, D, off, par, fox, inverses }) => ({ asset: { geometry: mergeVertices(b.build()), inverses, D, off, par, fox } });
/** Fur tuft on a bone: base point, direction, length, width. */
const tuft = (b, bone, p, d, len, w, color, o = {}) => { const l = hypot(...d) || 1, [x, y, z] = d.map((v) => (v / l) * len), n = o.out || [p[0], 0.6, 0.1]; b.add(lock([p, [p[0] + x * 0.45 + n[0] * 0.16 * len, p[1] + y * 0.45 + n[1] * 0.1 * len, p[2] + z * 0.45], [p[0] + x, p[1] + y, p[2] + z]], w, { seg: o.seg || 7, thin: o.thin || 0.4, fat: 0.3, root: 0.7, out: n }), color, { bone, glow: o.glow ?? 6, ink: o.ink ?? 0.7, skin: o.skin }); };
const tailSkin = (base, L) => (x, y, z, o) => { const sg = L / TSEG, f = min(TSEG - 0.001, max(0, -z / sg)), k = Math.floor(f), t = f - k; o[0] = base + k; o[1] = base + max(0, k - 1); o[5] = 0.5 * (1 - t) * (k ? 1 : 0); o[4] = 1 - o[5]; };
/** Leg below the elbow or hock, with a toed paw. */
function paw(F, l, rear, r, color, claw, tint) {
  const { b, at, D } = F, h = D.leg * 0.5, y = (v) => -h * v, prims = rear ? [rod(at(l, 0, 0.01, 0.01), at(l, 0, y(0.5), -0.085), r * 1.15, r * 0.78, l, 0.02), rod(at(l, 0, y(0.5), -0.085), at(l, 0, y(0.92), -0.035), r * 0.76, r * 0.72, l, 0.02)] : [rod(at(l, 0, 0.01), at(l, 0, y(0.92), 0.005), r, r * 0.74, l, 0.02)], z = rear ? -0.03 : 0.01;
  prims.push(egg(at(l, 0, -h + 0.018, z + 0.03), [r * 1.12, 0.036, r * 1.35], l, 0.02)); for (let i = 0; i < 4; i++) prims.push(egg(at(l, (i - 1.5) * r * 0.55, -h + 0.008, z + 0.03 + r * (1.35 - abs(i - 1.5) * 0.22)), [r * 0.34, 0.027, r * 0.5], l, 0.008));
  put(b, prims, 0.0115, color, { glow: 6, tint, most: lite() ? 0.032 : 0.026 });
  for (let i = 0; i < 4; i++) { if (lite() && i === 3) continue; const x = (i - 1.5) * r * 0.55, q = z + 0.03 + r * (1.75 - abs(i - 1.5) * 0.22); b.add(lock([[x, -h + 0.008, q], [x * 1.05, -h + 0.006, q + r * 0.28], [x * 1.05, -h - 0.018, q + r * 0.5]], r * 0.15, { seg: 5, thin: 0.9, fat: 0.1, root: 0.95 }), claw, { bone: l, ink: 0.3 }); }
}

/** Nine-tailed fox: slender, cream and white, red stockings and tail tips, a red cord with gold bells. */
export function foxBody(color = '#ffd9c2') {
  const F = beast('fox'), { b, org, at, D } = F, BACK = shade(blend(color, '#f0a070', 0.3), -0.04), WHITE = '#fff8f1', RED = '#d8384f', GOLD = '#e6b04a', DARK = '#3a1a24';
  const coatOf = (x, y, z) => mixC(BACK, WHITE, max(smooth(0.8, 0.7, y) * smooth(0.13, 0.08, abs(x)), smooth(0.24, 0.42, z) * smooth(1.06, 0.94, y - (z - 0.4) * 0.55)));
  const body = [egg([0, 0.85, -0.38], [0.128, 0.15, 0.19], Q.body, 0.08), rod([0, 0.855, -0.3], [0, 0.85, 0.05], 0.112, 0.135, Q.body, 0.09), egg([0, 0.835, 0.13], [0.142, 0.2, 0.24], Q.chest, 0.09), egg([0, 0.85, 0.29], [0.105, 0.15, 0.11], Q.chest, 0.06), rod([0, 0.92, 0.2], [0, 1.0, 0.4], 0.125, 0.108, Q.chest, 0.07), rod([0, 1.0, 0.4], [0, 1.27, 0.7], 0.104, 0.07, Q.neck, 0.06)];
  for (const s of [1, -1]) { const [f, r] = s > 0 ? [Q.FL, Q.BL] : [Q.FR, Q.BR]; body.push(egg([s * 0.096, 0.79, 0.27], [0.056, 0.155, 0.095], f, 0.05), rod([s * 0.112, 0.7, 0.29], at(f + 1), 0.056, 0.036, f, 0.03), egg([s * 0.096, 0.76, -0.38], [0.072, 0.165, 0.135], r, 0.05), rod([s * 0.114, 0.67, -0.34], at(r + 1, 0, 0, 0.01), 0.076, 0.043, r, 0.04)); }
  put(b, body, 0.0155, BACK, { glow: 6, tint: coatOf });
  const stock = (y0) => (x, y) => mixC(BACK, RED, smooth(y0 + 0.02, y0 - 0.07, y + 0.012 * sin(x * 130))); for (const [l, rear] of [[Q.FL2, 0], [Q.FR2, 0], [Q.BL2, 1], [Q.BR2, 1]]) { paw(F, l, rear, 0.036, RED, '#f6ead8', stock(0.36)); for (let i = 0; i < 6; i++) { if (lite()) break; const a = (i / 6) * 2 * PI; tuft(b, l, [sin(a) * 0.03, -0.07, cos(a) * 0.03 - rear * 0.02], [sin(a) * 0.35, 1, cos(a) * 0.35 + rear * 0.3], 0.09, 0.017, RED, { seg: 5, out: [sin(a), 0, cos(a)], ink: 0.3 }); } }
  // head
  const H = org[Q.head], p = (x, y, z) => [H.x + x, H.y + y, H.z + z], h = Q.head, head = [egg(p(0, 0.04, 0.02), [0.088, 0.08, 0.1], h, 0.03), rod(p(0, 0.012, 0.1), p(0, -0.012, 0.31), 0.052, 0.0215, h, 0.03), rod(p(0, 0.06, 0.09), p(0, 0.012, 0.3), 0.034, 0.014, h, 0.03)];
  for (const s of [1, -1]) head.push(rod(p(s * 0.055, 0.005, 0.04), p(s * 0.022, -0.012, 0.19), 0.044, 0.022, h, 0.025), rod(p(s * 0.022, 0.078, 0.105), p(s * 0.066, 0.08, 0.06), 0.017, 0.016, h, 0.02)); const hs = sculpt(head, 0.0095, lite() ? 0.021 : 0.017).geo, shell = new THREE.Mesh(sculpt(head, 0.0095, 0.011).geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  b.add(hs, BACK, { bone: 0, skin: still(h), glow: 6, tint: (x, y, z) => mixC(BACK, WHITE, max(smooth(H.y + 0.02, H.y - 0.004, y - abs(x) * 0.15), smooth(0.05, 0.075, abs(x)) * smooth(H.y + 0.035, H.y + 0.005, y))) });
  b.add(ball(0.0175, 10, 7), DARK, { bone: h, p: [0, 0.004, 0.33], s: [1.15, 0.8, 0.9], ink: 0.5 }); put(b, [rod(p(0, -0.032, 0.05), p(0, -0.046, 0.25), 0.032, 0.013, Q.jaw, 0.02), rod(p(0, -0.02, 0.0), p(0, -0.035, 0.08), 0.036, 0.028, Q.jaw, 0.02)], 0.012, WHITE, { glow: 6, most: 0.022 });
  for (const s of [1, -1]) {
    beastEye(b, shell, h, H, s, [0.058, 0.04, 0.1], { len: 0.05, h: 0.0105, tilt: 0.022, eye: '#ffb03a' }); const D1 = [s * 0.72, 0.25, 0.66];
    decal(b, shell, h, H, [s * 0.09, 0.07, 0.035], D1, [s, 0.5, -1.2], 0.05, arch(0.007, 0.012), arch(-0.004, 0.012), RED, { lift: 0.004 }); decal(b, shell, h, H, [s * 0.062, 0.006, 0.1], [s * 0.8, 0, 0.6], [s, -0.1, -1], 0.07, arch(0.005, 0.008), arch(-0.004, 0.008), RED, { lift: 0.004 });
    const ear = (w, z, k, col, o = {}) => b.add(lock([[s * 0.05, 0.085, -0.005 + z], [s * 0.072, 0.17, 0.0 + z], [s * 0.088, 0.1 + 0.19 * k, -0.02 + z]], w, { thin: 0.32, seg: 9, fat: 0.28, root: 0.72, out: [s * 0.35, 0, 1] }), col, { bone: h, ...o }); ear(0.052, 0, 1, BACK, { glow: 6, tint: (x, y) => mixC(BACK, RED, smooth(0.2, 0.25, y)) }); ear(0.034, 0.0125, 0.86, '#f4a49a', { ink: 0 }); for (let i = 0; i < 3; i++) tuft(b, h, [s * (0.036 + i * 0.012), 0.09, 0.016], [s * (0.1 + i * 0.12), 1, 0.12], 0.085 - i * 0.012, 0.011, WHITE, { seg: 5, ink: 0.3, out: [0, 0, 1] });
    for (let i = 0; i < 6; i++) tuft(b, h, [s * (0.066 - i * 0.004), 0.03 - i * 0.017, 0.045 - i * 0.004], [s * (0.72 - i * 0.05), -0.18 - i * 0.16, -0.75], 0.13 - abs(i - 2) * 0.01, 0.026, i < 2 ? BACK : WHITE, { out: [s, 0, 0.5] });
    for (const z of [0.255, 0.2]) b.add(cone(0.0055, z > 0.23 ? 0.03 : 0.018, 5), '#fffaf0', { bone: h, p: [s * 0.017, -0.036, z], r: [PI, 0, 0], ink: 0 }); for (let i = 0; i < 3; i++) b.add(strand([[s * 0.02, -0.012 - i * 0.005, 0.27], [s * 0.07, -0.004 - i * 0.02, 0.27 - i * 0.01], [s * 0.125, -0.02 - i * 0.03, 0.23 - i * 0.012]].map((q, j) => [...q, 0.0016 - j * 0.0006]), 3), DARK, { bone: h, ink: 0 });
  }
  const up = [0, 0.62, 0.78]; for (const [x, w, l] of [[0, 0.007, 0.06], [0.021, 0.0042, 0.036], [-0.021, 0.0042, 0.036]]) decal(b, shell, h, H, [x, 0.1, 0.09], up, [x * 8, 1, -0.8], l, arch(w, 0, 1.3), arch(-w, 0, 1.3), '#ff4a5e', { lift: 0.004, glow: 0.7, us: 14 });
  // white ruff down the throat, short crest on the nape
  for (let r = 0; r < 4; r++) for (let i = 0, n = lite() ? 6 : 7; i < n; i++) { const u = (i / (n - 1)) * 2 - 1, a = u * 1.75, t = r / 3, y = lerp(0.2, -0.05, t), z = lerp(0.25, 0.0, t), q = lerp(0.062, 0.1, t); tuft(b, r > 2 ? Q.chest : Q.neck, r > 2 ? [sin(a) * q, 0.06 - cos(a) * 0.05, 0.27 + cos(a) * 0.05] : [sin(a) * q, y - cos(a) * q * 0.62, z + cos(a) * q * 0.62], [sin(a) * 0.55, -1, 0.35 * cos(a) - 0.5 * abs(u)], 0.2 + t * 0.06 - abs(u) * 0.05, 0.04, abs(u) > 0.7 ? shade(BACK, 0.25) : WHITE, { out: [sin(a), -0.1, cos(a)], thin: 0.45 }); }
  for (let i = 0; i < 6; i++) { const t = i / 5; tuft(b, Q.neck, [(i % 2 - 0.5) * 0.03, lerp(0.2, 0.0, t) + 0.055, lerp(0.23, 0.0, t) - 0.05], [0, -0.42, -1], 0.15, 0.036, i % 2 ? BACK : shade(BACK, -0.1), { out: [0, 1, 0.4] }); }
  for (const s of [1, -1]) { const [f, r] = s > 0 ? [Q.FL, Q.BL] : [Q.FR, Q.BR]; for (let i = 0; i < 4; i++) tuft(b, r, [0, -0.0 - i * 0.07, [-0.085, -0.075, -0.045, -0.012][i]], [0, -1, -0.32], 0.15, 0.04, i % 2 ? WHITE : BACK, { out: [s * 0.3, 0, -1] }); for (let i = 0; i < 3; i++) tuft(b, f, [-s * 0.01, -0.1 - i * 0.06, -0.045], [0, -1, -0.3], 0.12, 0.026, WHITE, { out: [0, 0, -1], seg: 5 }); }
  // cord with bells
  const dir = [-0.72, 0, 0]; b.add(torus(0.112, 0.0125, 22, 6), RED, { bone: Q.neck, p: [0, 0.135, 0.18], r: dir, ink: 0.6 }); for (const u of [-0.55, 0, 0.55]) { const x = sin(u) * 0.128, k = cos(u) * 0.128; b.add(ball(u ? 0.018 : 0.026, 10, 8), GOLD, { bone: Q.neck, p: [x, 0.13 - k * 0.76, 0.19 + k * 0.62], ink: 0.5 }); } for (const s of [1, -1]) b.add(lock([[s * 0.108, 0.15, 0.16], [s * 0.15, 0.05, 0.13], [s * 0.155, -0.09, 0.14]], 0.02, { thin: 0.2, seg: 7, tip: 0.5, out: [s, 0, 0] }), RED, { bone: Q.neck, ink: 0.5 });
  // tails
  for (let i = 0; i < D.tails; i++) {
    const base = Q.tail + i * TSEG, L = D.tailLen, sk = tailSkin(base, L), n = lite() ? 8 : 13, prof = (t) => 0.03 + 0.125 * sin(min(1, t * 1.18) * PI * 0.93) ** 1.25 * (0.7 + 0.5 * t), warm = shade(BACK, (i % 3) * 0.06);
    b.add(strand(Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return [0, 0, -t * L * 0.98, k === n ? 0.012 : prof(t)]; }), lite() ? 10 : 9), warm, { bone: base, skin: sk, glow: 6, tint: (x, y, z) => { const t = -z / L + 0.03 * sin(Math.atan2(y, x) * 4 + i); return t > 0.68 ? mixC(WHITE, RED, smooth(0.68, 0.78, t)) : mixC(warm, WHITE, smooth(0.22, 0.5, t)); } });
    for (let k = 0; k < (lite() ? 3 : 9); k++) { const a = k * 2.4 + i, t = 0.3 + (k % 5) * 0.09, q = prof(t) * 0.8, x = sin(a), y = cos(a); tuft(b, base, [x * q, y * q, -t * L], [x * 0.32, y * 0.32, -1], 0.42, 0.055, t < 0.4 ? shade(warm, 0.35) : WHITE, { skin: sk, out: [x, y, 0.2], seg: 8, ink: 0.5 }); }
    for (let k = 0, n5 = lite() ? 4 : 5; k < n5; k++) { const a = (k / n5) * 2 * PI + i, x = sin(a), y = cos(a); tuft(b, base, [x * 0.085, y * 0.085, -L * 0.76], [x * 0.05, y * 0.05, -1], L * (0.34 + 0.05 * (k % 2)), 0.05, k % 2 ? RED : '#f0566a', { skin: sk, out: [x, y, 0.2], seg: 8, glow: 0.3 }); }
  }
  return beastDone(F);
}

/** Wasteland wolf: heavy shoulders, ragged dark mane, scars, a torn ear, bone spines breaking through the back. */
export function wolfBody(color = '#7d7468') {
  const F = beast('wolf'), { b, org, at, D } = F, BACK = shade(color, -0.35), MID = shade(color, -0.08), PALE = shade(blend(color, '#d8cbb4', 0.5), 0.05), DARK = shade(blend(color, '#2a2430', 0.6), -0.5), BONE = '#e4d6bb', SCAR = '#b8736a';
  const body = [egg([0, 0.73, -0.42], [0.145, 0.16, 0.19], Q.body, 0.06), rod([0, 0.72, -0.32], [0, 0.735, 0.0], 0.122, 0.155, Q.body, 0.07), egg([0, 0.735, 0.14], [0.172, 0.225, 0.23], Q.chest, 0.07), egg([0, 0.74, 0.33], [0.12, 0.16, 0.12], Q.chest, 0.06), egg([0, 0.89, 0.12], [0.095, 0.09, 0.19], Q.chest, 0.06), rod([0, 0.85, 0.28], [0, 1.06, 0.62], 0.145, 0.1, Q.neck, 0.06)];
  for (const s of [1, -1]) { const [f, r] = s > 0 ? [Q.FL, Q.BL] : [Q.FR, Q.BR]; body.push(egg([s * 0.13, 0.7, 0.29], [0.075, 0.17, 0.115], f, 0.035), rod([s * 0.155, 0.6, 0.32], at(f + 1), 0.066, 0.046, f, 0.03), egg([s * 0.125, 0.67, -0.41], [0.082, 0.17, 0.145], r, 0.035), rod([s * 0.15, 0.58, -0.36], at(r + 1, 0, 0, 0.01), 0.082, 0.05, r, 0.03)); }
  put(b, body, 0.0185, MID, { glow: 6, tint: (x, y, z) => { const t = smooth(0.95, 0.68, y - max(0, z - 0.3) * 0.6); return t < 0.5 ? mixC(BACK, MID, t * 2) : mixC(MID, PALE, (t - 0.5) * 2 * smooth(0.17, 0.1, abs(x))); } });
  for (const [l, rear] of [[Q.FL2, 0], [Q.FR2, 0], [Q.BL2, 1], [Q.BR2, 1]]) paw(F, l, rear, 0.05, DARK, BONE, (x, y) => mixC(DARK, MID, smooth(0.14, 0.32, y)));
  // head: broad skull, heavy brow, wrinkled muzzle
  const H = org[Q.head], p = (x, y, z) => [H.x + x, H.y + y, H.z + z], h = Q.head, head = [egg(p(0, 0.035, 0.01), [0.115, 0.098, 0.125], h, 0.03), rod(p(0, 0.0, 0.12), p(0, -0.008, 0.32), 0.066, 0.042, h, 0.025), rod(p(0, 0.055, 0.09), p(0, 0.026, 0.325), 0.046, 0.026, h, 0.02)];
  for (const s of [1, -1]) { head.push(rod(p(s * 0.02, 0.092, 0.115), p(s * 0.09, 0.09, 0.05), 0.025, 0.024, h, 0.015), egg(p(s * 0.07, -0.005, 0.05), [0.052, 0.055, 0.085], h, 0.025), rod(p(s * 0.032, -0.024, 0.32), p(s * 0.052, -0.02, 0.16), 0.02, 0.022, h, 0.012)); for (let i = 0; i < 3; i++) head.push(rod(p(s * 0.018, 0.05 - i * 0.004, 0.2 + i * 0.034), p(s * 0.05, 0.01, 0.185 + i * 0.034), 0.0075, 0.006, h, 0.006)); }
  const shell = new THREE.Mesh(sculpt(head, 0.0095, 0.012).geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  b.add(sculpt(head, 0.0095, lite() ? 0.022 : 0.0148).geo, MID, { bone: 0, skin: still(h), glow: 6, tint: (x, y, z) => { const v = y - H.y, w = z - H.z; return v > 0.045 ? mixC(MID, DARK, smooth(0.045, 0.085, v) * smooth(0.36, 0.1, w + abs(x))) : mixC(MID, PALE, smooth(0.02, -0.02, v)); } });
  b.add(ball(0.0235, 10, 8), '#17110f', { bone: h, p: [0, 0.02, 0.353], s: [1.1, 0.8, 0.8], ink: 0.6 });
  put(b, [rod(p(0, -0.055, 0.04), p(0, -0.07, 0.26), 0.05, 0.028, Q.jaw, 0.025), rod(p(0, -0.03, -0.03), p(0, -0.055, 0.08), 0.06, 0.046, Q.jaw, 0.03)], 0.014, PALE, { glow: 6, most: 0.026 }); b.add(sheet((u, v) => [(u - 0.5) * 0.07 * (1 - v * 0.5), 0.004 + 0.006 * sin(u * PI), 0.03 + v * 0.17], 4, 4), '#7a2230', { bone: Q.jaw, ink: 0 });
  for (const s of [1, -1]) {
    beastEye(b, shell, h, H, s, [0.066, 0.05, 0.115], { len: 0.044, h: 0.0125, tilt: 0.022, eye: '#ffc62e' });
    b.add(lock([[s * 0.034, -0.035, 0.3], [s * 0.037, -0.062, 0.312], [s * 0.034, -0.098, 0.3]], 0.0105, { seg: 6, thin: 0.9, fat: 0.1, root: 0.95 }), BONE, { bone: h, ink: 0.4 }); b.add(lock([[s * 0.024, -0.005, 0.185], [s * 0.027, 0.02, 0.193], [s * 0.026, 0.046, 0.188]], 0.0085, { seg: 5, thin: 0.9, fat: 0.1, root: 0.95 }), BONE, { bone: Q.jaw, ink: 0.4 }); for (let i = 0; i < 3; i++) b.add(cone(0.0075, 0.022, 5), BONE, { bone: h, p: [s * (0.04 + i * 0.003), -0.046, 0.262 - i * 0.03], r: [PI, 0, 0], ink: 0 });
    const torn = s < 0 ? 0.72 : 1, ear = (w, z, k, col, o = {}) => b.add(lock([[s * 0.066, 0.095, -0.01 + z], [s * 0.088, 0.15, 0.0 + z], [s * 0.102, 0.1 + 0.15 * k * torn, -0.02 + z]], w, { thin: 0.34, seg: 8, fat: 0.28, root: 0.78, tip: torn < 1 ? 0.3 : 0.02, out: [s * 0.35, 0, 1] }), col, { bone: h, ...o }); ear(0.05, 0, 1, DARK, { glow: 6 }); ear(0.03, 0.0125, 0.8, '#8a6a62', { ink: 0 });
    for (let i = 0; i < 7; i++) tuft(b, h, [s * (0.086 - i * 0.004), 0.055 - i * 0.02, 0.0], [s * (0.6 - i * 0.04), -0.25 - i * 0.13, -0.9], 0.19 - abs(i - 3) * 0.012, 0.036, i < 2 ? DARK : i < 5 ? MID : PALE, { out: [s, 0.2, 0.4] });
  }
  for (const [x, y, z, l] of [[0.035, 0.03, 0.26, 0.09], [0.05, 0.028, 0.235, 0.075]]) decal(b, shell, h, H, [x, y, z], [0.7, 0.55, 0.4], [0.4, -1, 0.9], l, arch(0.0045), arch(-0.0045), SCAR, { lift: 0.0035, us: 6 });
  // ragged mane: rings round the neck, then along the spine
  const rings = 5; for (let r = 0; r < rings; r++) for (let i = 0, n = lite() ? 7 : 10; i < n; i++) { const u = (i / (n - 1)) * 2 - 1, a = u * (r > 3 ? 2.0 : 2.75) + (r % 2) * 0.12, t = r / (rings - 1), q = lerp(0.088, 0.15, t), y = lerp(0.19, -0.09, t), z = lerp(0.21, -0.2, t), x = sin(a), k = cos(a), j = ((i * 37 + r * 11) % 7) / 7; tuft(b, Q.neck, [x * q, y + k * q * 0.85, z - k * q * 0.5], [x * 0.42, k > 0 ? 0.12 : -0.75, -1 + 0.6 * max(0, -k)], 0.24 + 0.09 * j, 0.056, k > 0.45 ? (j > 0.5 ? DARK : BACK) : k > -0.45 ? (j > 0.4 ? BACK : MID) : j > 0.5 ? PALE : MID, { out: [x, k, 0.35] }); }
  for (let i = 0; i < 16; i++) { const t = i / 15, z = lerp(0.32, -0.52, t), ch = z > -0.12, o = org[ch ? Q.chest : Q.body], y = 0.955 - 0.09 * smooth(0.1, -0.2, z) - 0.02 * smooth(-0.3, -0.5, z), x = (i % 2 - 0.5) * 0.07; tuft(b, ch ? Q.chest : Q.body, [x, y - o.y, z - o.z], [x * 3, 0.42 - t * 0.2, -1], 0.24 - t * 0.09, 0.048, i % 3 ? DARK : BACK, { out: [x * 4, 1, 0.2] }); }
  for (let i = 0; i < 5; i++) { const z = 0.24 - i * 0.14, ch = z > -0.12, o = org[ch ? Q.chest : Q.body], y = 0.95 - 0.09 * smooth(0.1, -0.2, z); b.add(lock([[0, y - o.y - 0.03, z - o.z], [0, y - o.y + 0.09, z - o.z - 0.02], [0, y - o.y + 0.21 - i * 0.022, z - o.z - 0.12]], 0.027 - i * 0.002, { thin: 0.8, seg: 7, fat: 0.1, root: 0.95 }), BONE, { bone: ch ? Q.chest : Q.body, ink: 0.7, tint: (_, yy) => mixC('#6a5648', BONE, smooth(y - o.y + 0.02, y - o.y + 0.12, yy)) }); }
  for (const s of [1, -1]) {
    const [f, r] = s > 0 ? [Q.FL, Q.BL] : [Q.FR, Q.BR]; for (let i = 0; i < 5; i++) tuft(b, r, [s * (0.02 - i * 0.008), 0.05 - i * 0.075, [-0.085, -0.1, -0.08, -0.03, 0.0][i]], [s * 0.03, -1, -0.34], 0.19, 0.055, i % 2 ? MID : BACK, { out: [s * 0.35, 0, -1] }); for (let i = 0; i < 4; i++) tuft(b, f, [s * (0.02 - i * 0.012), -0.02 - i * 0.075, -0.075 + i * 0.01], [0, -1, -0.3], 0.17, 0.044, i % 2 ? BACK : MID, { out: [s * 0.3, 0, -1] });
    for (let i = 0; i < 5; i++) tuft(b, i < 3 ? Q.chest : Q.body, [s * 0.09, i < 3 ? -0.19 + i * 0.012 : -0.115, i < 3 ? 0.1 - i * 0.13 : 0.28 - (i - 3) * 0.14], [0, -0.42, -1], 0.17, 0.05, i % 2 ? PALE : MID, { out: [s, -0.6, 0] });
    for (const [y, z, k] of [[0.05, -0.02, 1], [0.0, -0.08, 0.8]]) if (s > 0) b.add(lock([[0.166, y + 0.05, z + 0.05], [0.187, y, z], [0.172, y - 0.07 * k, z - 0.06]], 0.0075, { thin: 0.4, seg: 7, fat: 0.5, out: [1, 0, 0] }), SCAR, { bone: Q.chest, ink: 0 });
  }
  for (let i = 0; i < 9; i++) { const u = (i / 8) * 2 - 1; tuft(b, Q.chest, [u * 0.1, -0.02 - 0.04 * abs(u), 0.31 - abs(u) * 0.06], [u * 0.3, -1, 0.05], 0.22 - abs(u) * 0.05, 0.05, i % 2 ? PALE : shade(PALE, -0.18), { out: [u * 0.6, 0, 1] }); }
  const L = D.tailLen, sk = tailSkin(Q.tail, L); b.add(strand([0.055, 0.075, 0.09, 0.092, 0.08, 0.055, 0.01].map((q, i) => [0, 0, 0.06 - (i / 6) * L * 1.02, q]), 8), BACK, { bone: Q.tail, skin: sk, glow: 6 });
  for (let i = 0; i < (lite() ? 14 : 24); i++) { const a = i * 2.4, t = 0.02 + (i / 24) * 0.8, x = sin(a), y = cos(a); tuft(b, Q.tail, [x * 0.062, y * 0.062, -t * L], [x * 0.35, y * 0.35 - 0.1, -1], 0.24, 0.044, t > 0.6 ? DARK : y > 0 ? BACK : MID, { skin: sk, out: [x, y, 0.2] }); }
  return beastDone(F);
}

// ---------------------------------------------------------------- dragon
/** Serpent dragon: scaled coils, belly plates, a burning mane the length of the back, antlers, whiskers, clawed feet. */
export function dragonBody(color = '#3a1030') {
  const R = dragonRig(), { off, par, org, inverses, N, SEG, LEN, JAW, LEGS, WHISK } = R, b = new Builder(org);
  const c = blend(color, '#6a2f86', 0.34), back = shade(c, -0.3), belly = blend(color, '#f0c890', 0.66), hot = blend(color, '#ff5ad0', 0.66), mane = blend(color, '#ff4fa0', 0.45), deep = shade(mane, -0.35), HORN = '#f0dfbd', FANG = '#fffaf0', H = 1;
  const rad = (t) => 0.4 * min(1, 0.72 + t * 2.2) * max(0, 1 - t) ** 0.55 + 0.035, sk = (x, y, z, o) => { const f = min(N - 1.001, max(0, -z / SEG)), i = Math.floor(f); o[0] = i + 1; o[1] = i + 2; o[4] = 1 - (f - i); o[5] = f - i; };
  const M = lite() ? 58 : 92; b.add(strand(Array.from({ length: M + 1 }, (_, i) => { const t = i / M; return [0, 0, 0.1 - t * (LEN + 0.1), rad(t)]; }), lite() ? 16 : 18), c, { bone: 1, skin: sk, glow: 7, ink: 1.6, tint: (x, y, z) => { const q = rad(-z / LEN), k = y / q; return k > 0.55 ? mixC(c, back, smooth(0.55, 0.85, k)) : mixC(c, blend(c, hot, 0.35), smooth(0.1, -0.5, k)); } });
  for (let i = 0, n = 52; i < n; i++) { const t0 = i / n, z0 = -t0 * LEN, dz = (LEN / n) * 1.3; b.add(sheet((u, v) => { const a = (u - 0.5) * 1.9, z = z0 - v * dz, r = rad(min(1, -z / LEN)) * (1.012 + 0.05 * v) + 0.012 * v; return [sin(a) * r, -cos(a) * r - 0.006, z]; }, 7, 1), i % 2 ? belly : shade(belly, -0.12), { bone: 1, skin: sk, ink: 0.5 }); }
  // mane along the spine
  for (let i = 0, n = lite() ? 40 : 54; i < n; i++) { const t = (i + 0.4) / n, r = rad(t), k = 1 - t * 0.5, z = -t * LEN, s = i % 2 ? 1 : -1, l = 0.5 * k * (0.8 + 0.35 * sin(i * 1.9) ** 2); b.add(lock([[s * 0.02, r * 0.86, z + 0.08], [s * 0.05 * k, r + l * 0.42, z - l * 0.22], [s * 0.02, r + l * 0.62, z - l * 0.75], [s * 0.07 * k, r + l * 0.98, z - l * 1.25]], 0.085 * k, { thin: 0.35, seg: 9, fat: 0.3, root: 0.8, out: [1, 0, 0] }), [mane, hot, deep][i % 3], { bone: 1, skin: sk, glow: i % 3 === 1 ? 0.45 : 0, ink: 0.8 }); }
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 2 * PI, x = sin(a), y = cos(a), l = 1.0 + 0.45 * (i % 2) + 0.3 * y; b.add(lock([[x * 0.03, y * 0.03, -LEN + 0.35], [x * 0.2, y * 0.2 + 0.03, -LEN - 0.1], [x * 0.33, y * 0.3 + 0.08, -LEN - l * 0.55], [x * 0.24, y * 0.24 + 0.2, -LEN - l]], 0.1, { thin: 0.35, seg: 10, fat: 0.4, out: [x, y, 0] }), [mane, hot, deep][i % 3], { bone: 1, skin: (_, __, ___, o) => { o[0] = N; o[4] = 1; }, glow: i % 3 === 1 ? 0.45 : 0 }); }
  // head
  const hp = [egg([0, 0.07, 0.08], [0.3, 0.26, 0.38], H, 0.1), rod([0, 0.07, 0.38], [0, 0.04, 1.0], 0.215, 0.15, H, 0.08), egg([0, 0.1, 1.1], [0.16, 0.11, 0.13], H, 0.05), rod([0, 0.27, 0.3], [0, 0.19, 0.98], 0.06, 0.045, H, 0.05)];
  for (const s of [1, -1]) hp.push(egg([s * 0.1, 0.165, 1.11], [0.066, 0.055, 0.075], H, 0.03), egg([s * 0.115, 0.165, 1.2], [0.032, 0.026, 0.06], H, 0.012, true), rod([s * 0.09, 0.26, 0.68], [s * 0.27, 0.36, 0.22], 0.05, 0.085, H, 0.045), rod([s * 0.27, 0.02, 0.05], [s * 0.2, -0.02, 0.52], 0.12, 0.09, H, 0.06), rod([s * 0.13, -0.04, 1.08], [s * 0.23, -0.05, 0.3], 0.048, 0.06, H, 0.03), egg([s * 0.29, 0.215, 0.5], [0.09, 0.058, 0.13], H, 0.025, true), rod([s * 0.05, 0.27, 0.75], [s * 0.12, 0.16, 0.8], 0.022, 0.02, H, 0.02), rod([s * 0.04, 0.25, 0.86], [s * 0.11, 0.15, 0.91], 0.02, 0.018, H, 0.02));
  hp.push(egg([0, -0.14, 0.75], [0.115, 0.09, 0.42], H, 0.03, true)); const shell = new THREE.Mesh(sculpt(hp, 0.03, 0.044).geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); put(b, hp, 0.024, c, { most: 0.066, ink: 1.6, tint: (x, y, z) => (hypot(x / 0.13, (y + 0.14) / 0.11, (z - 0.75) / 0.46) < 1 ? new THREE.Color('#5a1420') : y > 0.24 ? mixC(c, back, smooth(0.24, 0.34, y)) : mixC(c, belly, smooth(0.02, -0.08, y) * 0.85)) });
  const J = org[JAW], jaw = [rod([0, -0.2, 0.2], [0, -0.235, 0.92], 0.12, 0.07, JAW, 0.05), egg([0, -0.235, 1.0], [0.1, 0.065, 0.09], JAW, 0.04), egg([0, -0.1, 0.7], [0.1, 0.09, 0.36], JAW, 0.03, true)]; for (const s of [1, -1]) jaw.push(rod([s * 0.21, -0.12, 0.1], [s * 0.095, -0.2, 0.96], 0.085, 0.045, JAW, 0.04)); put(b, jaw, 0.026, belly, { most: 0.056, ink: 1.4, tint: (x, y, z) => (y > -0.17 && abs(x) < 0.13 && z > 0.25 ? new THREE.Color('#5a1420') : mixC(c, belly, smooth(0.1, 0.45, z))) });
  b.add(lock([[0, -0.02, 0.1], [0, 0.015, 0.45], [0, 0.02, 0.72], [0.02, 0.07, 0.86]], 0.07, { thin: 0.25, seg: 9, fat: 0.5, root: 0.8, out: [0, 1, 0] }), '#e0486a', { bone: JAW, ink: 0.5 });
  const curl = (pts, w, col, o = {}) => b.add(lock(pts, w, { thin: 0.36, seg: 11, fat: 0.35, root: 0.7, out: o.out || [0, 1, 0] }), col, { bone: o.bone ?? H, glow: o.glow || 0, ink: o.ink ?? 0.9 });
  for (const s of [1, -1]) {
    // eyes under heavy brows
beastEye(b, shell, H, org[H], s, [0.24, 0.2, 0.52], { len: 0.17, h: 0.045, tilt: 0.075, eye: '#ffdf4a', d: [0.86, 0.2, 0.46], k: 3 });
    for (let i = 0; i < 3; i++) curl([[s * 0.2, 0.33, 0.52 - i * 0.12], [s * (0.31 + i * 0.02), 0.43 + i * 0.02, 0.34 - i * 0.12], [s * (0.38 + i * 0.04), 0.46 + i * 0.05, 0.08 - i * 0.12], [s * (0.36 + i * 0.05), 0.6 + i * 0.05, -0.14 - i * 0.14]], 0.05, i % 2 ? mane : hot, { glow: i % 2 ? 0 : 0.35, out: [s, 0.6, 0] });
    b.add(ball(0.03, 8, 6), '#1c0612', { bone: H, p: [s * 0.088, 0.17, 1.215], s: [1, 0.8, 0.6], ink: 0 }); curl([[s * 0.03, 0.2, 1.21], [s * 0.1, 0.245, 1.18], [s * 0.165, 0.19, 1.13], [s * 0.16, 0.11, 1.1]], 0.036, blend(c, hot, 0.3), { out: [s * 0.4, 1, 0.5] }); // nostrils
    // antlers
    const ant = (pts) => b.add(strand(pts.map(([x, y, z, r]) => [s * x, y, z, r]), 8), HORN, { bone: H, ink: 1.3, tint: (x, y) => mixC('#7a5238', HORN, smooth(0.35, 0.75, y)) }); ant([[0.14, 0.27, 0.1, 0.085], [0.19, 0.42, 0.0, 0.074], [0.3, 0.68, -0.24, 0.062], [0.34, 0.94, -0.55, 0.05], [0.31, 1.18, -0.88, 0.036], [0.4, 1.46, -1.08, 0.02], [0.46, 1.62, -1.12, 0.003]]); ant([[0.27, 0.62, -0.18, 0.05], [0.44, 0.84, -0.14, 0.04], [0.56, 1.05, -0.2, 0.026], [0.6, 1.24, -0.32, 0.003]]); ant([[0.33, 0.95, -0.56, 0.042], [0.48, 1.12, -0.66, 0.03], [0.58, 1.3, -0.82, 0.003]]); ant([[0.31, 1.16, -0.85, 0.03], [0.22, 1.36, -0.92, 0.02], [0.2, 1.52, -1.04, 0.003]]);
    // ear fins and cheek mane in two layers
    curl([[s * 0.29, 0.2, 0.05], [s * 0.45, 0.3, -0.08], [s * 0.62, 0.36, -0.3], [s * 0.72, 0.5, -0.5]], 0.1, c, { out: [0, 0.4, 1] }); curl([[s * 0.3, 0.2, 0.075], [s * 0.45, 0.3, -0.045], [s * 0.6, 0.35, -0.25], [s * 0.68, 0.46, -0.42]], 0.055, hot, { out: [0, 0.4, 1], ink: 0, glow: 0.3 });
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { const a = -0.35 + i * 0.36, x = sin(a + 0.25), y = cos(a + 0.25), l = (r ? 0.85 : 1.2) * (0.85 + 0.3 * ((i * 5) % 3) / 2); curl([[s * x * 0.24, y * 0.24 + 0.05, 0.08 - r * 0.02 + r * 0.12], [s * x * (0.42 + r * 0.04), y * (0.4 + r * 0.04) + 0.05, -0.16 + r * 0.08], [s * x * 0.5, y * 0.46 + 0.02, -0.2 - l * 0.4], [s * (x * 0.62 + 0.06 * sin(i * 2)), y * 0.5 + 0.06 * cos(i * 3), -0.2 - l]], 0.088 - r * 0.012, [mane, deep, hot][(i + r) % 3], { out: [s * x, y, 0.2], glow: (i + r) % 3 === 2 ? 0.4 : 0 }); }
    // teeth
    for (let i = 0; i < 6; i++) { const z = 1.05 - i * 0.12, x = 0.125 + i * 0.014, big = i === 1; b.add(lock([[s * x, -0.05, z], [s * (x + 0.012), -0.05 - (big ? 0.1 : 0.05), z + 0.012], [s * x, -0.05 - (big ? 0.2 : 0.1), z]], big ? 0.034 : 0.023, { seg: 6, thin: 0.9, fat: 0.1, root: 0.95 }), FANG, { bone: H, ink: 0.5 }); if (i < 5) b.add(lock([[s * (x - 0.03), -0.17 - J.y, z - 0.07 - J.z], [s * (x - 0.022), -0.12 - J.y, z - 0.06 - J.z], [s * (x - 0.03), (i ? -0.08 : -0.03) - J.y, z - 0.07 - J.z]], i ? 0.019 : 0.028, { seg: 5, thin: 0.9, fat: 0.1, root: 0.95 }), FANG, { bone: JAW, ink: 0.5 }); }
    b.add(lock([[-s * 0.07, 0.03, 0.02], [s * 0.1, 0.12, 0.08], [s * 0.34, 0.17, 0.02], [s * 0.6, 0.06, -0.28], [s * 0.82, -0.16, -0.72], [s * 0.9, -0.3, -1.2], [s * 0.84, -0.24, -1.6], [s * 1.0, -0.12, -1.95]], 0.037, { thin: 0.85, seg: 30, fat: 0.12, root: 0.9 }), hot, { bone: s > 0 ? WHISK : WHISK + 1, glow: 0.6, ink: 0.9 });
    for (let i = 0; i < 3; i++) curl([[s * 0.2, -0.05, 0.1 + i * 0.16], [s * 0.24, -0.2, 0.02 + i * 0.16], [s * 0.21, -0.36, -0.16 + i * 0.14], [s * 0.25, -0.5, -0.4 + i * 0.13]], 0.055, i % 2 ? hot : mane, { bone: JAW, out: [s, 0, 0], glow: i % 2 ? 0.4 : 0 });
  }
  for (let i = 0; i < 5; i++) { const u = i / 2 - 1; curl([[u * 0.06, -0.12, 0.84 - abs(u) * 0.05], [u * 0.1, -0.3, 0.82], [u * 0.12, -0.52 + abs(u) * 0.08, 0.68], [u * 0.08, -0.78 + abs(u) * 0.16, 0.72]], 0.052, i % 2 ? hot : mane, { bone: JAW, out: [0, 0, 1], glow: i % 2 ? 0.4 : 0 }); }
  // legs
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? -1 : 1, l = LEGS + i, o = org[l], p = (x, y, z) => [o.x + s * x, o.y + y, o.z + z];
    put(b, [egg(p(-0.02, 0.06, 0.0), [0.14, 0.22, 0.2], l, 0.06), rod(p(0.04, -0.02, 0.04), p(0.22, -0.3, 0.2), 0.14, 0.1, l, 0.06), rod(p(0.22, -0.3, 0.2), p(0.26, -0.62, 0.0), 0.095, 0.07, l, 0.05), rod(p(0.26, -0.62, 0.0), p(0.26, -0.84, 0.12), 0.07, 0.066, l, 0.04), egg(p(0.26, -0.88, 0.16), [0.1, 0.06, 0.1], l, 0.04), ...[-1, 0, 1].flatMap((q) => [rod(p(0.26 + q * 0.06, -0.89, 0.2), p(0.26 + q * 0.13, -0.9, 0.33), 0.045, 0.038, l, 0.02)]), rod(p(0.26, -0.88, 0.1), p(0.25, -0.92, 0.0), 0.042, 0.034, l, 0.02)], 0.0235, c, { most: 0.064, ink: 1.5, glow: 7, tint: (x, y) => mixC(back, c, smooth(o.y - 0.95, o.y - 0.4, y)) });
    for (let q = -1; q <= 1; q++) b.add(lock([[s * (0.26 + q * 0.13), -0.9, 0.34], [s * (0.26 + q * 0.15), -0.9, 0.43], [s * (0.26 + q * 0.155), -1.03, 0.5]], 0.034, { thin: 0.8, seg: 6, fat: 0.1, root: 0.95 }), HORN, { bone: l, ink: 0.7 }); b.add(lock([[s * 0.25, -0.92, 0.0], [s * 0.25, -0.94, -0.07], [s * 0.25, -1.04, -0.1]], 0.028, { thin: 0.8, seg: 5, fat: 0.1, root: 0.95 }), HORN, { bone: l, ink: 0.7 });
    for (let q = 0; q < 4; q++) curl([[s * 0.2, -0.3 - q * 0.1, 0.1 - q * 0.04], [s * 0.27, -0.22 - q * 0.11, -0.1 - q * 0.04], [s * 0.3, -0.18 - q * 0.12, -0.3], [s * 0.32, -0.04 - q * 0.13, -0.52 + q * 0.05]], 0.06, q % 2 ? hot : mane, { bone: l, out: [s, 0, 0], glow: q % 2 ? 0.4 : 0 });
    for (let q = 0; q < 3; q++) curl([[-s * 0.04, 0.12 - q * 0.08, -0.1], [s * 0.1, 0.24 - q * 0.12, -0.26], [s * 0.18, 0.28 - q * 0.16, -0.5], [s * 0.2, 0.4 - q * 0.2, -0.72]], 0.075, q % 2 ? hot : deep, { bone: l, out: [s, 0.4, 0], glow: q % 2 ? 0.4 : 0 });
  }
  return { asset: { geometry: mergeVertices(b.build()), inverses, off, par } };
}
