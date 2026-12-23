// The new hero and demon. Same skeleton and animation as the game (world/rig.js), new sculpted bodies.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder, bladeGeo, cone, cyl, inkMaterial, shade, strand, torus, ball } from '../world/toon.js';
import { B, HUMAN, Humanoid, boneOrigins } from '../world/rig.js';
import { horns, wingBat } from '../world/costumes.js';
import { drape, egg, getDetail, lock, rod, sculpt, sheet } from './sculpt.js';
import { artMaterial } from './style.js';

const { sin, cos, PI, abs, max, min, hypot } = Math;
export const SIDES = [[1, B.armL, B.foreL, B.handL, B.thighL, B.shinL, B.footL], [-1, B.armR, B.foreR, B.handR, B.thighR, B.shinR, B.footR]];
export const smooth = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mixC = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

export const chain = (ids, ys) => (x, y, z, o) => {
  let i = 0; while (i < ids.length - 1 && y < ys[i + 1]) i++;
  const y0 = ys[i], y1 = ys[i + 1] ?? y0 - 0.3, t = min(1, max(0, (y0 - y) / (y0 - y1)));
  if (t < 0.5 && i > 0) { o[0] = ids[i]; o[1] = ids[i - 1]; o[4] = 0.5 + t; o[5] = 0.5 - t; } else if (t >= 0.5 && i < ids.length - 1) { o[0] = ids[i]; o[1] = ids[i + 1]; o[4] = 1.5 - t; o[5] = t - 0.5; } else { o[0] = ids[i]; o[4] = 1; }
};
export const hairSkin = (P) => chain([B.head, B.hair1, B.hair2, B.hair3], [P.hairY + 0.12, P.hairY, P.hairY - P.hairLen, P.hairY - 2 * P.hairLen]);
export const skirtSkin = (len) => (x, y, z, o) => {
  const v = min(1, max(0, -y / len) * 1.6), l = hypot(x, z) || 1, c = z / l, s = x / l;
  o[0] = B.hips; o[4] = 1 - v; o[1] = c > 0 ? B.skF : B.skB; o[5] = v * c * c; o[2] = s > 0 ? B.skL : B.skR; o[6] = v * s * s;
};
export function done(b, P) { return { geometry: mergeVertices(b.build()), inverses: boneOrigins(P).map((v) => new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z)), P }; }
/** Add a sculpture made in standing-pose coordinates. */
export const put = (b, prims, step, color, o = {}) => { const { geo, skin } = sculpt(prims, step, o.most); b.add(geo, color, { bone: 0, skin, ...o }); };

/** Hand closed around a grip that runs along z through (0, -0.06, 0.02) of the hand bone. */
export function hand(H, s, bone, k = 1) {
  const p = (x, y, z) => [H.x + s * x * k, H.y + y * k, H.z + z * k], out = [egg(p(0.018, -0.04, 0.014), [0.016 * k, 0.043 * k, 0.038 * k], bone, 0.014 * k), rod(p(0.006, 0.02, 0), p(0.012, -0.02, 0.008), 0.026 * k, 0.024 * k, bone, 0.02 * k)];
  for (let i = 0; i < 4; i++) { const z = 0.045 - i * 0.02, q = (getDetail() > 1.3 ? 0.0112 : 0.0092) * k; out.push(rod(p(0.024, -0.055, z), p(0.02, -0.09, z), q * 1.1, q, bone, 0.008 * k), rod(p(0.02, -0.09, z), p(-0.012, -0.093, z), q, q, bone, 0.006 * k), rod(p(-0.012, -0.093, z), p(-0.024, -0.066, z), q, q * 0.8, bone, 0.005 * k)); }
  out.push(rod(p(0.012, -0.018, 0.038), p(-0.012, -0.04, 0.056), 0.013 * k, 0.0105 * k, bone, 0.012 * k), rod(p(-0.012, -0.04, 0.056), p(-0.024, -0.064, 0.05), 0.0105 * k, 0.0085 * k, bone, 0.006 * k));
  return out;
}

export function faceTexture(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.lineCap = 'round'; x.lineJoin = 'round'; draw(x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Painted face: 1024 px across 0.22 m, centre between the eyes. */
function humanFace(x, { iris = ['#4a1508', '#c4501a', '#ffc36a'], brow = 1, mark = true, rough = false } = {}) {
  const ink = '#1b1016';
  const sh = x.createLinearGradient(0, 180, 0, 520); sh.addColorStop(0, 'rgba(176,104,104,.75)'); sh.addColorStop(0.72, 'rgba(196,124,116,.4)'); sh.addColorStop(1, 'rgba(210,140,128,0)'); x.fillStyle = sh; x.fillRect(0, 120, 1024, 400); // shade under the fringe
  for (const s of [-1, 1]) { const bl = x.createRadialGradient(512 + s * 250, 650, 5, 512 + s * 250, 650, 110); bl.addColorStop(0, 'rgba(236,120,104,.26)'); bl.addColorStop(1, 'rgba(236,120,104,0)'); x.fillStyle = bl; x.fillRect(0, 500, 1024, 300);
    x.save(); x.translate(512 + s * 196, 520); x.scale(s, 1);           // +x is the outer corner
    const lid = () => { x.beginPath(); x.moveTo(-98, 34); x.bezierCurveTo(-66, -34, 20, -62, 112, -26); x.bezierCurveTo(96, 26, 52, 56, -6, 56); x.bezierCurveTo(-46, 56, -78, 50, -98, 34); x.closePath(); };
    lid(); x.fillStyle = '#fbf6f2'; x.fill(); x.save(); x.clip();
    x.fillStyle = 'rgba(120,96,120,.45)'; x.fillRect(-120, -70, 260, 58);
    const g = x.createLinearGradient(0, -60, 0, 62); iris.forEach((c, i) => g.addColorStop([0, 0.45, 1][i], c));
    x.fillStyle = '#2a0d08'; x.beginPath(); x.ellipse(6, 0, 53, 64, 0, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.ellipse(6, 0, 45, 57, 0, 0, 7); x.fill();
    x.fillStyle = '#1a0806'; x.beginPath(); x.ellipse(6, -4, 17, 25, 0, 0, 7); x.fill(); x.restore();
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(6 - s * 17, -22, 12, 15, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(6 + s * 18, 26, 6, 7, 0, 0, 7); x.fill();
    x.fillStyle = ink; x.beginPath(); x.moveTo(-108, 42); x.bezierCurveTo(-72, -40, 16, -74, 118, -40); x.lineTo(152, -58); x.bezierCurveTo(138, -24, 124, -8, 108, 2); x.bezierCurveTo(98, -26, 30, -50, -20, -32); x.bezierCurveTo(-60, -18, -86, 8, -108, 42); x.fill();
    x.strokeStyle = ink; x.lineWidth = 5; x.beginPath(); x.moveTo(-40, 58); x.quadraticCurveTo(34, 68, 82, 34); x.stroke();
    x.lineWidth = 4; x.globalAlpha = 0.55; x.beginPath(); x.moveTo(-60, -44); x.quadraticCurveTo(10, -92, 108, -68); x.stroke(); x.globalAlpha = 1;
    x.fillStyle = ink; x.beginPath(); x.moveTo(-104, -84); x.quadraticCurveTo(10, -126 - 24 * brow, 146, -146); x.quadraticCurveTo(30, -148 + 22 * brow, -98, -80 + 22 * brow); x.closePath(); x.fill(); // brow
    x.restore();
  }
  x.fillStyle = 'rgba(196,120,104,.5)'; x.beginPath(); x.moveTo(520, 662); x.lineTo(534, 704); x.lineTo(512, 708); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(110,48,50,.9)'; x.lineWidth = 4; x.beginPath(); x.moveTo(504, 711); x.quadraticCurveTo(514, 716, 524, 710); x.stroke();
  x.strokeStyle = '#6a2a30'; x.lineWidth = 7; x.beginPath(); x.moveTo(446, 806); x.quadraticCurveTo(486, 798, 512, 805); x.quadraticCurveTo(546, 798, 590, 798); x.stroke();
  x.fillStyle = 'rgba(200,110,104,.5)'; x.beginPath(); x.ellipse(514, 832, 38, 9, 0, 0, 7); x.fill();
  if (rough) { x.strokeStyle = 'rgba(150,62,58,.85)'; x.lineWidth = 12; x.beginPath(); x.moveTo(748, 360); x.lineTo(690, 640); x.stroke(); x.lineWidth = 5; for (const t of [0.15, 0.4, 0.65, 0.9]) { x.beginPath(); x.moveTo(748 - 58 * t - 24, 360 + 280 * t - 8); x.lineTo(748 - 58 * t + 24, 360 + 280 * t + 8); x.stroke(); } }
  if (!mark) return;
  x.fillStyle = '#e8402a'; x.beginPath(); x.moveTo(512, 296); x.quadraticCurveTo(532, 338, 512, 392); x.quadraticCurveTo(492, 338, 512, 296); x.fill(); // mark on the brow
}
export const headPrims = (O, k = 1) => {
  const p = (x, y, z) => [O.x + x * k, O.y + y * k, O.z + z * k], h = B.head;
  return [egg(p(0, 0.178, -0.012), [0.086 * k, 0.098 * k, 0.102 * k], h, 0.03), rod(p(0, 0.13, 0.026), p(0, 0.07, 0.058), 0.066 * k, 0.021 * k, h, 0.05 * k), rod(p(0.05, 0.12, 0.0), p(0.018, 0.074, 0.046), 0.026 * k, 0.018 * k, h, 0.03 * k), rod(p(-0.05, 0.12, 0.0), p(-0.018, 0.074, 0.046), 0.026 * k, 0.018 * k, h, 0.03 * k),
    rod(p(0, 0.135, 0.086), p(0, 0.112, 0.102), 0.006 * k, 0.0085 * k, h, 0.016 * k), egg(p(0.084, 0.136, -0.006), [0.012 * k, 0.028 * k, 0.017 * k], h, 0.008), egg(p(-0.084, 0.136, -0.006), [0.012 * k, 0.028 * k, 0.017 * k], h, 0.008)];
};
/** Front of the head as its own patch carrying the painted face. */
export function facePatch(O, prims, { half = 0.11, cy = 0.139, lift = 0.0016 } = {}) {
  const { geo } = sculpt(prims, 0.006, 0.008), g = geo.toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, pos = [], nor = [], uv = [];
  for (let i = 0; i < p.count; i += 3) {
    if ([0, 1, 2].some((k) => n.getZ(i + k) < 0.12 || p.getZ(i + k) - O.z < 0.03)) continue;
    for (let k = 0; k < 3; k++) { const x = p.getX(i + k) - O.x, y = p.getY(i + k) - O.y, z = p.getZ(i + k) - O.z, nx = n.getX(i + k), ny = n.getY(i + k), nz = n.getZ(i + k); pos.push(x + nx * lift, y + ny * lift, z + nz * lift); const N = new THREE.Vector3(x, y - 0.14, z + 0.05).normalize(); nor.push(N.x, N.y, N.z); uv.push(x / (2 * half) + 0.5, (y - cy) / (2 * half) + 0.5); }
  }
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return f;
}
function faceMesh(f, texture) {
  const m = new THREE.Mesh(f, artMaterial({ figure: 1, map: texture, transparent: true, glow: false, side: THREE.FrontSide, body: 'lit = dot(N, uSun)*.5 + .62; base *= vec3(1.06,1.,.97);' })); m.material.depthWrite = false; m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; m.renderOrder = 2; return m;
}
/** Soft round shading for faces, so the nose and jaw never cast dirty shadows. */
export const roundFace = (geo, O, k = 0.75) => { const p = geo.attributes.position, n = geo.attributes.normal, N = new THREE.Vector3(), R = new THREE.Vector3(); for (let i = 0; i < p.count; i++) if (p.getZ(i) > O.z) { R.set(p.getX(i) - O.x, p.getY(i) - O.y - 0.14, p.getZ(i) - O.z + 0.05).normalize(); N.fromBufferAttribute(n, i).lerp(R, k).normalize(); n.setXYZ(i, N.x, N.y, N.z); } return geo; };

const SKIN = '#f7d3b8', HAIR = '#1b1622', ROBE = '#2a2440', INNER = '#efe6da', TRIM = '#ff8a35', GOLD = '#e9b44c', LEATHER = '#2b2230';

/** form: also build the demon-form horns, eyes and wings, which the game keeps at scale 0 until needed. */
export function heroBody({ form = false } = {}) {
  const P = { ...HUMAN, capeLen: 0.4, wing: 0.62 }, O = boneOrigins(P), b = new Builder(O), at = (i, x = 0, y = 0, z = 0) => [O[i].x + x, O[i].y + y, O[i].z + z];
  // body and robe top
  const torso = [egg([0, 1.375, 0.004], [0.172, 0.16, 0.112], B.chest, 0.07), egg([0, 1.15, 0.004], [0.13, 0.16, 0.092], B.spine, 0.08), egg([0, 1.0, 0], [0.152, 0.11, 0.108], B.hips, 0.06), rod([-0.15, 1.475, -0.01], [0.15, 1.475, -0.01], 0.062, 0.062, B.chest, 0.05), rod([0, 1.45, -0.012], [0, 1.525, -0.012], 0.1, 0.058, B.chest, 0.05)]; put(b, torso, 0.015, ROBE);
  put(b, [rod([0, 1.5, 0], [0, 1.63, 0.006], 0.05, 0.047, B.head, 0.02)], 0.011, SKIN, { ink: 0.4, glow: 3, tint: (x, y) => mixC(SKIN, '#c98d7c', smooth(1.585, 1.605, y)) });
  // crossed collar bands that wrap over the chest, and a standing collar behind the neck
  const shell = new THREE.Mesh(sculpt(torso, 0.015).geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), from = new THREE.Vector3(), into = new THREE.Vector3(0, 0, -1);
  const front = (x, y) => { ray.set(from.set(x, y, 1), into); const h = ray.intersectObject(shell)[0], neck = 0.004 + Math.sqrt(max(0, 0.064 ** 2 - x * x)); return y > 1.5 ? max(h ? h.point.z : 0, neck) : h ? h.point.z : neck; };
  const band = (s, dy, w, color, lift) => b.add(sheet((u, v) => { const q = (u - 0.5) * w, x = s * (0.06 - 0.12 * v + q * 0.95), y = 1.565 - 0.35 * v + q * 0.34 + dy; return [x, y, front(x, y) + lift]; }, 4, 22), color, { bone: 0, skin: (x, y, z, o) => { const t = smooth(1.18, 1.34, y); o[0] = B.chest; o[4] = t; o[1] = B.spine; o[5] = 1 - t; }, ink: 0.4 });
  band(1, 0, 0.05, INNER, 0.004); band(1, -0.04, 0.04, TRIM, 0.008); band(-1, 0, 0.05, INNER, 0.016); band(-1, -0.04, 0.04, TRIM, 0.02);
  b.add(sheet((u, v) => { const a = 1.15 + u * (2 * PI - 2.3), r = 0.066 + v * 0.03; return [sin(a) * r * 1.05, 1.52 + v * 0.1 * (0.55 + 0.45 * -cos(a)), cos(a) * r]; }, 28, 4), ROBE, { bone: 0, skin: (x, y, z, o) => { o[0] = B.chest; o[4] = 1; } });
  b.add(sheet((u, v) => { const a = 1.15 + u * (2 * PI - 2.3), r = 0.0985; return [sin(a) * r * 1.05, 1.605 + (v - 0.5) * 0.016 + 0.045 * -cos(a) * 1 - 0.0, cos(a) * r]; }, 28, 1), GOLD, { bone: 0, skin: (x, y, z, o) => { o[0] = B.chest; o[4] = 1; }, ink: 0 });

  for (const [s, a, f, h, t, k, ft] of SIDES) {
    // arms: fitted sleeve, wide outer sleeve with an orange lining, bracer, hand
    put(b, [rod(at(a, -s * 0.03), at(a, 0, -0.1), 0.064, 0.056, a, 0.04), rod(at(a, 0, -0.1), at(f), 0.056, 0.046, a, 0.03), rod(at(f), at(h, 0, 0.05), 0.046, 0.034, f, 0.03)], 0.013, ROBE);
    const sleeve = (grow, y1, color, o = {}) => b.add(drape({ top: 0.062, bot: 0.128, len: y1, pleats: 5, amp: 0.012, flat: 1.35, curve: 1.25, back: 0.09, y0: 0.02, us: 34, vs: 10, off: grow, ...o }), color, { bone: f, s: [0.72, 1, 1], ink: o.ink ?? 1, glow: o.glow || 0 });
    sleeve(0, 0.3, ROBE, { glow: 4 }); sleeve(0.0015, 0.3, TRIM, { from: 0.9, to: 1, vs: 2 }); sleeve(-0.007, 0.285, '#c9551c', { from: 0.35, vs: 5, ink: 0 }); sleeve(0.002, 0.3, GOLD, { from: 0.85, to: 0.872, vs: 1, ink: 0 });
    put(b, hand(O[h], s, h), 0.0062, SKIN, { ink: 0.55, glow: 3, most: 0.0098 });
    // shoulder guard: three lacquered plates
    for (let i = 0; i < 3; i++) for (const [grow, col, fr, to] of [[0, LEATHER, 0, 1], [0.003, GOLD, 0.84, 1]]) b.add(sheet((u, v0) => { const v = fr + (to - fr) * v0, an = (u - 0.5) * 3.1, r = 0.074 + i * 0.012 + v * 0.024 + grow; return [s * (cos(an) * r * 1.02 - 0.012), 0.066 - i * 0.047 - v * 0.066 + 0.01 * cos(an * 2), sin(an) * r * 1.05]; }, 16, 3), col, { bone: a, ink: grow ? 0 : 0.8 });
    // trousers and boots
    put(b, [rod(at(t, 0, 0.02), at(k), 0.088, 0.062, t, 0.04), rod(at(k), at(ft, 0, 0.1), 0.064, 0.05, k, 0.04)], 0.018, '#2c2638');
    put(b, [rod(at(k, 0, -0.1), at(ft, 0, 0.08), 0.066, 0.047, k, 0.03), rod(at(ft, 0, 0.05), at(ft, 0, -0.005, -0.012), 0.046, 0.043, ft, 0.03), rod(at(ft, 0, -0.012, 0.0), at(ft, 0, -0.022, 0.135), 0.04, 0.027, ft, 0.03)], 0.0135, LEATHER);
    b.add(torus(0.066, 0.009, 18, 6), GOLD, { bone: k, p: [0, -0.1, 0], r: [PI / 2, 0, 0], ink: 0.3 });
  }
  // skirts: pale under-robe, dark coat open in front, front panel
  const hang = (o, color, x = {}) => b.add(drape({ flat: 0.84, ...o }), color, { bone: B.hips, skin: skirtSkin(o.len), ...x });
  hang({ top: 0.15, bot: 0.31, len: 0.84, y0: 0.05, pleats: 13, amp: 0.022, us: 110 }, INNER, { tint: (x, y) => mixC(INNER, '#a9a0b4', smooth(0.45, 0.1, y - O[B.hips].y + 0.98 - 0.1) * 0) });
  const coat = { top: 0.163, bot: 0.43, len: 0.86, y0: 0.06, gap: 1.15, pleats: 9, amp: 0.03, back: 0.1, us: 96 };
  hang(coat, ROBE, { glow: 4 }); hang({ ...coat, off: -0.006 }, '#b8481a', { ink: 0 }); hang({ ...coat, off: 0.002, from: 0.93, vs: 2 }, TRIM, { ink: 0 }); hang({ ...coat, off: 0.003, from: 0.885, to: 0.9, vs: 1 }, GOLD, { ink: 0 });
  for (const s of [1, -1]) b.add(sheet((u, v) => { const a = s * (0.575 + (u - 0.5) * 0.11 / (0.5 + v * 0.7)), r = 0.163 + 0.267 * v ** 0.8 + 0.012 + (sin(a * 9) + 0.45 * sin(a * 20.7 + 1.7) + 0.3 * sin(a * 3 + 0.6)) * 0.03 * (0.15 + v), k = 0.5 - 0.5 * cos(a); return [sin(a) * r, 0.06 - v * (0.86 + 0.1 * k), cos(a) * r * 0.84]; }, 2, 16), TRIM, { bone: B.hips, skin: skirtSkin(0.86), ink: 0.3 });
  const panel = (w, y1, color, z, o = {}) => b.add(sheet((u, v) => { const q = (u - 0.5) * 2; return [q * w * (1 + v * 0.25), 0.02 - v * y1 - (1 - abs(q)) * 0.05 * v, 0.142 + v * 0.17 - q * q * 0.018 + 0.008 * sin(v * 9 + q * 2) * v + z]; }, 8, 16), color, { bone: B.hips, skin: skirtSkin(0.8), ...o });
  panel(0.082, 0.66, TRIM, 0.006, { ink: 0.6 }); panel(0.066, 0.63, ROBE, 0.011, { ink: 0 }); panel(0.012, 0.52, GOLD, 0.0145, { ink: 0 });
  // belt, buckle, jade
  b.add(drape({ top: 0.166, bot: 0.17, len: 0.115, y0: 0.115, amp: 0.002, us: 50, vs: 3 }), LEATHER, { bone: B.hips });
  for (const y of [0.112, 0.006]) b.add(drape({ top: 0.17, bot: 0.17, len: 0.012, y0: y + 0.006, amp: 0.0015, us: 50, vs: 1 }), GOLD, { bone: B.hips, ink: 0.3 });
  b.add(cyl(0.046, 0.046, 0.022, 24), GOLD, { bone: B.hips, p: [0, 0.058, 0.146], r: [PI / 2, 0, 0], ink: 0.6 }); b.add(cyl(0.031, 0.031, 0.026, 20), '#d8452a', { bone: B.hips, p: [0, 0.058, 0.148], r: [PI / 2, 0, 0], ink: 0, glow: 0.35 });
  b.add(torus(0.026, 0.01, 18, 8), '#6fc9a4', { bone: B.hips, p: [0.125, -0.1, 0.13], ink: 0.4, skin: skirtSkin(0.8) });
  for (let i = -1; i <= 1; i++) b.add(lock([[0.125, -0.125, 0.13], [0.126 + i * 0.008, -0.2, 0.14], [0.127 + i * 0.016, -0.3, 0.155]], 0.009, { thin: 0.7, tip: 0.5, seg: 6 }), '#d8452a', { bone: B.hips, skin: skirtSkin(0.8), ink: 0.4 });

  // head and hair
  const H = O[B.head], hp = headPrims(H), hs = sculpt(hp, 0.0072, 0.0095); b.add(roundFace(hs.geo, H), SKIN, { bone: 0, skin: (x, y, z, o) => { o[0] = B.head; o[4] = 1; }, ink: 0.6, glow: 3 });
  const cap = sculpt([egg([H.x, H.y + 0.184, H.z - 0.018], [0.098, 0.108, 0.112], B.head, 0.02), egg([H.x, H.y + 0.11, H.z - 0.055], [0.082, 0.1, 0.07], B.head, 0.05), egg([H.x, H.y + 0.1, H.z + 0.098], [0.078, 0.128, 0.062], B.head, 0.012, true)], 0.0085);
  b.add(cap.geo, HAIR, { bone: 0, skin: (x, y, z, o) => { o[0] = B.head; o[4] = 1; }, glow: -1 });
  const hk = hairSkin(P), tone = (i) => shade(HAIR, 0.012 + ((i * 37) % 5) * 0.007);
  const strandOf = (pts, w, i, o = {}, skin) => b.add(lock(pts, w, o), tone(i), { bone: B.head, skin, glow: -1, ink: o.ink ?? 0.6 });
  // fringe: parted off centre, long at the temples
  [[0.016, -0.075, 0.108, 0.03, 0.019], [0.012, -0.05, 0.088, 0.115, 0.018], [0.02, -0.03, 0.112, 0.112, 0.014], [0.026, 0.008, 0.108, 0.116, 0.013], [0.03, 0.042, 0.1, 0.11, 0.018], [0.03, 0.068, 0.085, 0.085, 0.02], [0.026, 0.092, 0.06, 0.055, 0.02]].forEach(([x0, x1, y1, z1, w], i) => strandOf([[x0, 0.288, 0.02], [x0 + (x1 - x0) * 0.35, 0.272, 0.082], [x0 + (x1 - x0) * 0.8, 0.205, 0.116 - abs(x1) * 0.32], [x1, y1 + 0.03, z1]], w, i, { out: [0, 0.3, 1], fat: 0.45 }));
  for (const s of [1, -1]) [[0.098, -0.13, 0.05, 0.017], [0.104, -0.03, 0.036, 0.02], [0.1, -0.24, 0.028, 0.016]].forEach(([x, y, z, w], i) => strandOf([[s * 0.04, 0.27, 0.03], [s * 0.088, 0.22, 0.054], [s * 0.1, 0.11, z + 0.016], [s * (x + 0.012), (y + 0.1) / 2, z + 0.018], [s * x, y, z]], w, i + 3, { out: [s, 0.2, 0.4], seg: 16, fat: 0.5 }));
  // long back hair in three layers
  for (let L = 0; L < 3; L++) for (let i = 0, n = [9, 11, 8][L]; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1, j = ((i * 53 + L * 17) % 11) / 11, len = [1.02, 0.86, 0.62][L] - abs(u) * 0.14 + j * 0.1, z = -0.1 - (1 - abs(u)) * 0.028 - (2 - L) * -0.004 - L * 0.016, sw = (j - 0.5) * 0.06;
    strandOf([[u * 0.05, 0.268 - L * 0.02, -0.05], [u * 0.092, 0.2, z + abs(u) * 0.05], [u * 0.118 + sw * 0.3, 0.02, z + abs(u) * 0.045 - 0.012], [u * 0.15 + sw, 0.2 - len * 0.55, z - 0.035 + abs(u) * 0.03], [u * 0.17 - sw, 0.2 - len, z - 0.02 + j * 0.03]], 0.03 - L * 0.003, i + L * 5, { out: [u * 0.8, 0, -1], seg: 22, fat: 0.5, thin: 0.4 }, hk);
  }
  // high knot with a gold crown and tail
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * PI, j = (i * 5 % 9) / 9; strandOf([[0, 0.272, -0.06], [sin(a) * 0.026, 0.33, -0.09 + cos(a) * 0.024], [sin(a) * 0.046, 0.33, -0.155 + cos(a) * 0.026], [sin(a) * 0.05, 0.16, -0.195 + cos(a) * 0.02], [sin(a) * 0.066, -0.08 - j * 0.1, -0.2 + cos(a) * 0.03], [sin(a) * 0.05, -0.26 - j * 0.16, -0.185]], 0.02, i, { out: [sin(a), 0, cos(a) - 0.4], seg: 20, fat: 0.45 }, hk); }
  b.add(cyl(0.031, 0.038, 0.034, 20), GOLD, { bone: B.head, p: [0, 0.296, -0.074], r: [-0.45, 0, 0], ink: 0.5 }); for (let i = -2; i <= 2; i++) b.add(cone(0.0095, 0.05 - abs(i) * 0.009, 5), GOLD, { bone: B.head, p: [i * 0.0135, 0.324 - abs(i) * 0.004, -0.054 - abs(i) * 0.005], r: [-0.1, 0, -i * 0.13], ink: 0.3 });
  b.add(ball(0.0088, 10, 8), '#ff4b2a', { bone: B.head, p: [0, 0.302, -0.038], glow: 0.7, ink: 0 }); b.add(cyl(0.0035, 0.0035, 0.18, 6), GOLD, { bone: B.head, p: [0, 0.3, -0.076], r: [0, 0, PI / 2 + 0.08], ink: 0.3 });
  const ck = chain([B.cape1, B.cape2], [0.02, -P.capeLen]);
  for (const s of [1, -1]) b.add(lock([[s * 0.015, 0.02, -0.03], [s * 0.05, -0.2, -0.06], [s * 0.035, -0.5, -0.08], [s * 0.09, -0.86, -0.07]], 0.024, { thin: 0.1, seg: 18, tip: 0.35, out: [0, 0, -1] }), TRIM, { bone: B.cape1, skin: ck });
  jian(b, B.weapon); jian(b, B.fly, 1.75, [0, 0.055, -1.15]);
  if (form) {
    horns(b, B.form, '#3a0d18', 1.05, 0.245, '#ff5a4a'); wingBat(b, P, '#7a1228', '#2a0b14');
    for (const s of [1, -1]) b.add(ball(0.017, 8, 6), '#ff2a3a', { bone: B.form, p: [s * 0.043, 0.137, 0.092], s: [1.35, 0.75, 0.5], glow: 1, ink: 0 });
  }
  return { asset: done(b, P), face: facePatch(H, hp), texture: faceTexture((x) => humanFace(x)) };
}
function jian(b, bone, k = 1, q = [0, 0, 0]) {
  const o = (z, y = 0) => [q[0], q[1] + y * k, q[2] + z * k];
  b.add(cyl(0.0135 * k, 0.0155 * k, 0.2 * k, 12), '#3a1a1a', { bone, p: o(0), r: [PI / 2, 0, 0], ink: 0.5 });
  for (let i = -3; i <= 3; i++) b.add(torus(0.0155 * k, 0.0032 * k, 12, 5), GOLD, { bone, p: o(i * 0.027), ink: 0 });
  b.add(ball(0.026 * k, 12, 8), GOLD, { bone, p: o(-0.118), s: [0.7, 1, 0.75], ink: 0.5 });
  b.add(sheet((u, v) => { const a = u * 2 * PI, w = 0.4 + 0.6 * abs(sin(a)); return [cos(a) * 0.013 * k + q[0], sin(a) * 0.066 * k + q[1], q[2] + k * (0.103 + v * 0.03 + (1 - w) * 0.0 + abs(sin(a)) ** 3 * 0.028)]; }, 24, 1), GOLD, { bone, ink: 0.5 });
  b.add(ball(0.016 * k, 10, 8), '#ff5a2a', { bone, p: o(0.12), s: [1, 1, 0.8], glow: 0.8, ink: 0 });
  b.add(bladeGeo(0.95 * k, 0.026 * k, 0.0075 * k, 0.12), '#dfe7f0', { bone, p: o(0.125), glow: 0.12 }); b.add(bladeGeo(0.72 * k, 0.0062 * k, 0.0092 * k, 0.1), '#ffa04a', { bone, p: o(0.14), glow: 1, ink: 0 });
  for (let i = -1; i <= 1; i++) b.add(lock([[q[0], q[1], q[2] - 0.13 * k], [q[0] + i * 0.012 * k, q[1] - 0.09 * k, q[2] - 0.17 * k], [q[0] + i * 0.022 * k, q[1] - 0.24 * k, q[2] - 0.16 * k]], 0.009 * k, { thin: 0.7, tip: 0.5, seg: 7 }), '#d8452a', { bone, ink: 0.4 });
}

/** Mountain bandit: masked, bare-armed, short vest in the given colour, broad curved blade. */
export function banditBody(color = '#8a5a3a') {
  const P = { ...HUMAN, capeLen: 0.32 }, O = boneOrigins(P), b = new Builder(O), at = (i, x = 0, y = 0, z = 0) => [O[i].x + x, O[i].y + y, O[i].z + z];
  const TAN = '#dca47c', VEST = shade(color, -0.12), DARK = '#2a2226', WRAP = '#cbb796', IRON = '#6d6a72', RED = '#a8322a', HAIR2 = '#241a18';
  const torso = [egg([0, 1.38, 0.004], [0.19, 0.165, 0.125], B.chest, 0.07), egg([0, 1.15, 0.006], [0.148, 0.165, 0.108], B.spine, 0.08), egg([0, 1.0, 0], [0.165, 0.115, 0.118], B.hips, 0.06), rod([-0.16, 1.48, -0.01], [0.16, 1.48, -0.01], 0.07, 0.07, B.chest, 0.05), rod([0, 1.46, -0.01], [0, 1.53, -0.008], 0.1, 0.066, B.chest, 0.05)];
  put(b, torso, 0.017, TAN, { glow: 3 }); put(b, [rod([0, 1.5, 0], [0, 1.63, 0.006], 0.058, 0.052, B.head, 0.02)], 0.012, TAN, { glow: 3, ink: 0.4 });
  // open vest, laid on the body, with a fur collar
  const shell = new THREE.Mesh(sculpt(torso, 0.017).geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), C = new THREE.Vector3(), D = new THREE.Vector3();
  const onBody = (a, y) => { D.set(sin(a), 0, cos(a)); C.set(0, y, 0).addScaledVector(D, 1); ray.set(C, D.clone().negate()); const h = ray.intersectObject(shell)[0]; return h ? 1 - h.distance : 0.1; };
  const trunk = (x, y, z, o) => { const t = smooth(1.16, 1.32, y); o[0] = B.chest; o[4] = t; o[1] = y > 1.08 ? B.spine : B.hips; o[5] = 1 - t; };
  const vest = (lift, a0, a1, y0, y1, col, us, vs, o = {}) => b.add(sheet((u, v) => { const y = y0 + (y1 - y0) * v, open = 0.2 + 0.32 * smooth(1.1, 1.5, y), a = open + a0 + (2 * PI - 2 * open - a0 + a1) * u, r = onBody(a, y) + lift + 0.012 * (1 - smooth(1.0, 1.2, y)); return [sin(a) * r, y, cos(a) * r]; }, us, vs), col, { bone: 0, skin: trunk, ...o });
  vest(0.012, 0, 0, 1.52, 1.0, VEST, 40, 14); for (const s of [0, 1]) b.add(sheet((u, v) => { const y = 1.52 - 0.52 * v, open = 0.2 + 0.32 * smooth(1.1, 1.5, y), a = (s ? -1 : 1) * (open + 0.13 * u), r = onBody(a, y) + 0.018 + 0.012 * (1 - smooth(1.0, 1.2, y)); return [sin(a) * r, y, cos(a) * r]; }, 2, 14), RED, { bone: 0, skin: trunk, ink: 0.4 });
  for (let i = 0; i < 17; i++) { const a = 0.75 + (i / 16) * (2 * PI - 1.5), q = 0.105; b.add(lock([[sin(a) * q * 0.8, 1.545, cos(a) * q * 0.7 - 0.01], [sin(a) * q * 1.35, 1.565, cos(a) * q * 1.15 - 0.01], [sin(a) * q * 1.75, 1.49 - (i % 3) * 0.012, cos(a) * q * 1.5 - 0.01]], 0.034, { seg: 6, fat: 0.4, out: [0, 1, 0], thin: 0.6 }), i % 2 ? '#6b4d3a' : '#7d5c46', { bone: B.chest, p: [0, -O[B.chest].y, 0], ink: 0.5 }); }
  for (const [s, a, f, h, t, k, ft] of SIDES) {
    put(b, [egg(at(a, s * 0.012, -0.02), [0.078, 0.088, 0.078], a, 0.03), rod(at(a, 0, -0.06), at(f, 0, 0.02), 0.058, 0.046, a, 0.03), egg(at(a, 0, -0.14, 0.022), [0.044, 0.075, 0.042], a, 0.015), egg(at(f, s * 0.008, -0.07, 0.008), [0.05, 0.095, 0.052], f, 0.03), rod(at(f), at(h), 0.044, 0.036, f, 0.03)], 0.013, TAN, { glow: 3 });
    put(b, hand(O[h], s, h, 1.08), 0.0066, TAN, { ink: 0.55, glow: 3, most: 0.0105 });
    for (let i = 0; i < 5; i++) b.add(torus(0.047 - i * 0.0022, 0.0125, 14, 5), i % 2 ? WRAP : shade(WRAP, -0.15), { bone: f, p: [0, -0.13 - i * 0.026, 0.003], r: [PI / 2 + 0.12 * (i % 2 ? 1 : -1), 0, 0], ink: 0.3 });
    if (s > 0) { for (let i = 0; i < 2; i++) b.add(sheet((u, v) => { const an = (u - 0.5) * 3, r = 0.092 + i * 0.012 + v * 0.02; return [cos(an) * r - 0.01, 0.075 - i * 0.055 - v * 0.075, sin(an) * r]; }, 14, 3), i ? IRON : shade(IRON, 0.08), { bone: a }); b.add(cone(0.02, 0.09, 6), '#cfc7ba', { bone: a, p: [0.1, 0.085, 0], r: [0, 0, -0.9], ink: 0.5 }); }
    // baggy trousers, wrapped shins, boots
    put(b, [rod(at(t, 0, 0.03), at(t, s * 0.012, -0.28, 0), 0.105, 0.1, t, 0.05), rod(at(t, s * 0.012, -0.28), at(k, 0, -0.06), 0.1, 0.072, k, 0.05)], 0.019, DARK);
    put(b, [rod(at(k, 0, -0.08), at(ft, 0, 0.08), 0.062, 0.05, k, 0.03), rod(at(ft, 0, 0.05), at(ft, 0, -0.005, -0.012), 0.048, 0.046, ft, 0.03), rod(at(ft, 0, -0.012, 0), at(ft, 0, -0.022, 0.135), 0.044, 0.032, ft, 0.03)], 0.015, '#4a3428');
    for (let i = 0; i < 4; i++) b.add(torus(0.064 - i * 0.003, 0.012, 14, 5), WRAP, { bone: k, p: [0, -0.13 - i * 0.055, 0], r: [PI / 2 + (i % 2 ? 0.2 : -0.2), 0, 0], ink: 0.3 });
  }
  // sash, loin cloth and skirts of the vest
  b.add(drape({ top: 0.178, bot: 0.182, len: 0.1, y0: 0.11, amp: 0.004, pleats: 6, us: 40, vs: 3 }), RED, { bone: B.hips });
  b.add(drape({ top: 0.182, bot: 0.27, len: 0.36, y0: 0.03, gap: 1.0, pleats: 8, amp: 0.022, us: 54, vs: 8 }), VEST, { bone: B.hips, skin: skirtSkin(0.5) });
  for (const [x, l, w] of [[-0.075, 0.44, 0.034], [-0.03, 0.33, 0.028]]) b.add(lock([[x, 0.05, 0.16], [x * 1.2, -0.15, 0.185], [x * 1.4, -l, 0.2]], w, { thin: 0.12, seg: 8, tip: 0.6 }), RED, { bone: B.hips, skin: skirtSkin(0.6) });
  b.add(ball(0.05, 10, 8), '#7a4b28', { bone: B.hips, p: [0.17, -0.05, 0.05], s: [0.85, 1.15, 0.85] }); b.add(cyl(0.016, 0.022, 0.04, 8), '#d6b98a', { bone: B.hips, p: [0.17, 0.02, 0.05], ink: 0.4 }); // gourd
  // head: cloth mask, headband, rough topknot
  const H = O[B.head], hp = headPrims(H, 1.02), one = (x, y, z, o) => { o[0] = B.head; o[4] = 1; }, hs = sculpt(hp, 0.0075, 0.0105); b.add(roundFace(hs.geo, H), TAN, { bone: 0, skin: one, ink: 0.6, glow: 3 });
  b.add(sheet((u, v) => { const a = (u - 0.5) * 3.5, c = max(0, cos(a)), y = 0.122 - 0.012 * (1 - c) - v * (0.05 + 0.055 * c), r = 0.093 - 0.022 * v; return [sin(a) * r, y, cos(a) * (r + 0.016 * c) + 0.005 * c + 0.006 * sin(v * 7 + a * 3) * v]; }, 26, 7), DARK, { bone: B.head, ink: 0.7 });
  put(b, [egg([H.x, H.y + 0.188, H.z - 0.02], [0.1, 0.104, 0.114], B.head, 0.02), egg([H.x, H.y + 0.12, H.z - 0.06], [0.084, 0.085, 0.066], B.head, 0.05), egg([H.x, H.y + 0.1, H.z + 0.098], [0.082, 0.118, 0.062], B.head, 0.012, true)], 0.0095, HAIR2, { most: 0.013 });
  b.add(sheet((u, v) => { const a = u * 2 * PI, r = 0.1055 + 0.004 * sin(v * PI); return [sin(a) * r * 0.965, 0.222 + (v - 0.5) * 0.038 - 0.012 * cos(a) * -1, cos(a) * r * 1.1 - 0.014]; }, 30, 2), RED, { bone: B.head, ink: 0.5 });
  for (const s of [1, -1]) b.add(lock([[s * 0.012, 0.22, -0.125], [s * 0.05, 0.16, -0.18], [s * 0.07, 0.02 - (s > 0 ? 0.05 : 0), -0.2]], 0.02, { thin: 0.15, seg: 8, tip: 0.5 }), RED, { bone: B.head, ink: 0.5, skin: hairSkin(P) });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, j = (i * 7 % 12) / 12; b.add(lock([[0, 0.27, -0.06], [sin(a) * 0.035, 0.33, -0.1 + cos(a) * 0.035], [sin(a) * (0.05 + j * 0.015), 0.345 - j * 0.02, -0.165 + cos(a) * 0.04], [sin(a) * (0.05 + j * 0.03), 0.22 - j * 0.06, -0.205 + cos(a) * 0.035 - j * 0.03]], 0.028, { out: [sin(a), 0.4, cos(a) - 0.5], seg: 9, fat: 0.5 }), shade(HAIR2, j * 0.03), { bone: B.head, glow: -1, ink: 0.6 }); }
  for (let i = 0; i < 6; i++) { const x = -0.07 + i * 0.028; b.add(lock([[x * 0.6, 0.285, 0.03], [x, 0.262, 0.088], [x * 1.15 + 0.006, 0.198 - (i % 2) * 0.012, 0.114 - abs(x) * 0.35]], 0.015, { seg: 7, out: [0, 0.3, 1], fat: 0.4 }), shade(HAIR2, (i % 3) * 0.015), { bone: B.head, glow: -1, ink: 0.6 }); }
  // broad curved blade
  b.add(cyl(0.015, 0.017, 0.2, 9), RED, { bone: B.weapon, r: [PI / 2, 0, 0], ink: 0.5 }); b.add(torus(0.026, 0.007, 14, 5), IRON, { bone: B.weapon, p: [0, 0, -0.125], r: [0, PI / 2, 0], ink: 0.5 }); b.add(cyl(0.05, 0.05, 0.014, 14), '#c0903f', { bone: B.weapon, p: [0, 0, 0.105], r: [PI / 2, 0, 0], ink: 0.6 });
  b.add(bladeGeo(0.84, 0.05, 0.012, 0.3, 0.16), '#ccd3da', { bone: B.weapon, p: [0, 0, 0.11], glow: 0.05 });
  return { asset: done(b, P), face: facePatch(H, hp), texture: faceTexture((x) => humanFace(x, { iris: ['#1c120c', '#5a3a20', '#a87a48'], brow: 1.9, mark: false, rough: true })) };
}

export function demonBody(skin = '#7d2230') {
  const P = { ...HUMAN, hip: 1.1, thigh: 0.52, shin: 0.5, shX: 0.33, shY: 0.3, chest: 0.24, upper: 0.38, fore: 0.38, head: 0.34, headZ: 0.09, wing: 0.95, legX: 0.15, bound: 3.6 };
  const O = boneOrigins(P), b = new Builder(O), at = (i, x = 0, y = 0, z = 0) => [O[i].x + x, O[i].y + y, O[i].z + z], C = skin, DARK = '#2a0f18', HORN = '#e6d3b4', IRON = '#2a2630', BR = '#b98235';
  const flesh = [egg([0, 1.55, -0.01], [0.26, 0.24, 0.165], B.chest, 0.09), egg([0, 1.28, 0], [0.175, 0.2, 0.125], B.spine, 0.09), egg([0, 1.1, 0], [0.19, 0.13, 0.14], B.hips, 0.07), rod([-0.2, 1.735, -0.05], [0.2, 1.735, -0.05], 0.095, 0.095, B.chest, 0.07), rod([0, 1.72, -0.02], [0, 1.86, 0.06], 0.12, 0.085, B.chest, 0.07)];
  for (const s of [1, -1]) { flesh.push(egg([s * 0.112, 1.62, 0.115], [0.128, 0.092, 0.07], B.chest, 0.018), egg([s * 0.2, 1.42, -0.02], [0.075, 0.17, 0.1], B.chest, 0.05), rod([s * 0.06, 1.8, -0.02], [s * 0.25, 1.75, -0.03], 0.075, 0.08, B.chest, 0.05)); for (let i = 0; i < 4; i++) flesh.push(egg([s * 0.05, 1.45 - i * 0.082, 0.122 - i * 0.004], [0.05, 0.037, 0.03], B.spine, 0.012)); for (let i = 0; i < 3; i++) flesh.push(egg([s * (0.135 - i * 0.006), 1.43 - i * 0.075, 0.09], [0.034, 0.03, 0.04], B.spine, 0.014)); }
  put(b, flesh, 0.018, C, { glow: 2 });
  for (const [s, a, f, h, t, k, ft] of SIDES) {
    put(b, [egg(at(a, s * 0.02, 0.0, 0), [0.135, 0.15, 0.135], a, 0.03), rod(at(a, 0, -0.08), at(f, 0, 0.04), 0.09, 0.068, a, 0.04), egg(at(a, 0, -0.2, 0.045), [0.066, 0.115, 0.062], a, 0.018), egg(at(a, 0.0, -0.21, -0.05), [0.068, 0.125, 0.056], a, 0.02), egg(at(f, s * 0.018, -0.1, 0.02), [0.082, 0.14, 0.085], f, 0.03), rod(at(f, 0, 0.02), at(h), 0.07, 0.054, f, 0.04)], 0.016, C, { glow: 2 });
    put(b, hand(O[h], s, h, 1.75), 0.0125, DARK, { most: 0.02 });
    for (let i = 0; i < 4; i++) b.add(lock([[-s * 0.035, -0.118, 0.079 - i * 0.035], [-s * 0.075, -0.125, 0.082 - i * 0.035], [-s * 0.1, -0.09, 0.084 - i * 0.035]], 0.0135, { seg: 6, thin: 0.8, fat: 0.1, root: 0.95 }), HORN, { bone: h, ink: 0.5 });
    // iron bracer with spikes, spiked shoulder
    b.add(cyl(0.098, 0.082, 0.2, 16), IRON, { bone: f, p: [s * 0.01, -0.16, 0.01], s: [0.95, 1, 1.05] }); for (const y of [-0.07, -0.25]) b.add(torus(y > -0.1 ? 0.1 : 0.083, 0.012, 20, 6), BR, { bone: f, p: [s * 0.01, y, 0.01], r: [PI / 2, 0, 0], ink: 0.4 });
    for (let i = 0; i < 3; i++) b.add(cone(0.024, 0.13 - i * 0.02, 7), HORN, { bone: f, p: [s * 0.125, -0.1 - i * 0.062, 0], r: [0, 0, -s * 1.15], ink: 0.5 });
    for (let i = 0; i < 3; i++) for (const [g, col, fr] of [[0, IRON, 0], [0.004, BR, 0.82]]) b.add(sheet((u, v0) => { const v = fr + (1 - fr) * v0, an = (u - 0.5) * 2.7, r = 0.15 + i * 0.014 + v * 0.032 + g; return [s * cos(an) * r, 0.14 - i * 0.075 - v * 0.1 + 0.03 * cos(an * 3) * v, sin(an) * r * 1.05]; }, 20, 3), col, { bone: a, ink: g ? 0 : 1 });
    for (const [x, z, l, r] of [[0.08, 0, 0.36, 0.75], [0.05, 0.1, 0.22, 0.6], [0.05, -0.1, 0.24, 0.6]]) b.add(lock([[s * x, 0.1, z], [s * (x + l * 0.55 * r), 0.1 + l * 0.5, z * 1.3], [s * (x + l * 0.6 * r), 0.1 + l, z * 1.2]], 0.045 * (l / 0.36), { thin: 0.9, fat: 0.05, root: 0.95, seg: 8, radial: 8 }), HORN, { bone: a, ink: 0.7, tint: (_, y) => mixC('#3a2024', HORN, smooth(0.12, 0.3, y)) });
    put(b, [rod(at(t, 0, 0), at(k), 0.135, 0.085, t, 0.05), egg(at(t, s * 0.02, -0.17, 0.045), [0.09, 0.18, 0.08], t, 0.03), rod(at(k), at(ft, 0, 0.06), 0.088, 0.055, k, 0.05), egg(at(k, 0, -0.13, -0.045), [0.066, 0.13, 0.06], k, 0.03), rod(at(ft, 0, 0.05), at(ft, 0, 0, 0.02), 0.06, 0.066, ft, 0.04), rod(at(ft, 0, -0.005, 0.02), at(ft, 0, -0.018, 0.16), 0.064, 0.05, ft, 0.04)], 0.019, C, { glow: 2, tint: (x, y) => mixC(C, DARK, smooth(0.75, 0.3, y)) });
    b.add(cyl(0.1, 0.075, 0.26, 16), IRON, { bone: k, p: [0, -0.3, 0], s: [1, 1, 1.1] }); b.add(torus(0.1, 0.012, 20, 6), BR, { bone: k, p: [0, -0.17, 0], r: [PI / 2, 0, 0], s: [1, 1.1, 1], ink: 0.4 });
    for (let i = -1; i <= 1; i++) b.add(lock([[i * 0.036, -0.02, 0.18], [i * 0.042, -0.005, 0.24], [i * 0.044, -0.045, 0.275]], 0.017, { seg: 5, thin: 0.9, fat: 0.1, root: 0.95 }), HORN, { bone: ft, ink: 0.5 });
  }
  // head: heavy brow, cheekbones, open fanged jaw
  const H = O[B.head], h = B.head, p = (x, y, z) => [H.x + x, H.y + y, H.z + z], hp = [egg(p(0, 0.2, -0.02), [0.105, 0.115, 0.125], h, 0.03), rod(p(-0.055, 0.195, 0.088), p(0.055, 0.195, 0.088), 0.03, 0.03, h, 0.025), rod(p(0, 0.17, 0.08), p(0, 0.125, 0.118), 0.022, 0.026, h, 0.02), rod(p(0, 0.11, 0.05), p(0, 0.088, 0.1), 0.066, 0.04, h, 0.04)];
  for (const s of [1, -1]) hp.push(rod(p(s * 0.084, 0.145, 0.03), p(s * 0.05, 0.128, 0.09), 0.034, 0.022, h, 0.022), rod(p(s * 0.082, 0.1, 0.0), p(s * 0.035, 0.03, 0.075), 0.03, 0.026, h, 0.03), egg(p(s * 0.046, 0.163, 0.118), [0.027, 0.016, 0.03], h, 0.008, true));
  hp.push(rod(p(0, 0.03, 0.05), p(0, 0.022, 0.092), 0.034, 0.028, h, 0.03), egg(p(0, 0.066, 0.115), [0.052, 0.018, 0.04], h, 0.008, true));
  put(b, hp, 0.0088, C, { most: 0.016 }); put(b, [rod([0, 1.76, 0.02], p(0, 0.08, 0), 0.1, 0.078, B.head, 0.03)], 0.02, C);
  for (const s of [1, -1]) {
    b.add(ball(0.017, 10, 8), '#ffb02e', { bone: h, p: [s * 0.045, 0.163, 0.093], s: [1.35, 0.72, 0.7], glow: 1.6, ink: 0 });
    b.add(lock([[s * 0.036, 0.045, 0.108], [s * 0.043, 0.08, 0.124], [s * 0.045, 0.125, 0.122]], 0.0115, { seg: 6, thin: 0.9, fat: 0.1, root: 0.95 }), HORN, { bone: h, ink: 0.4 }); for (const x of [0.012, 0.028]) b.add(cone(0.007, 0.026, 6), HORN, { bone: h, p: [s * x, 0.071, 0.118 - x * 0.2], r: [PI, 0, 0], ink: 0.3 });
    b.add(lock([[s * 0.09, 0.16, -0.01], [s * 0.17, 0.19, -0.03], [s * 0.25, 0.25, -0.07]], 0.03, { thin: 0.3, seg: 8, fat: 0.25 }), C, { bone: h });
    const horn = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = t * 2.5; horn.push([s * (0.075 + 0.2 * sin(a) + 0.05 * t), 0.255 + 0.34 * t + 0.05 * sin(a), 0.03 - 0.13 * sin(a) + 0.24 * t * t, (0.05 * (1 - t) ** 0.75 + 0.002) * (1 + 0.1 * sin(i * 2.1) * (1 - t))]); }
    b.add(strand(horn, 10), HORN, { bone: h, ink: 0.9, tint: (x, y) => mixC('#33191d', HORN, smooth(0.36, 0.62, y)) });
  }
  const hk = hairSkin(P); for (let i = 0; i < 26; i++) { const u = ((i % 13) / 12) * 2 - 1, L = i < 13 ? 0 : 1, j = ((i * 29) % 13) / 13; b.add(lock([[u * 0.05, 0.3 - L * 0.03, 0.02 - L * 0.05], [u * 0.13, 0.25 + (1 - abs(u)) * 0.05, -0.1], [u * 0.21, 0.06 - j * 0.06, -0.17 - j * 0.05], [u * 0.25 + (j - 0.5) * 0.1, -0.22 - j * 0.18, -0.16 - j * 0.1]], 0.036, { out: [u, 0.3, -1], seg: 12, fat: 0.4 }), shade('#17090f', j * 0.02), { bone: h, skin: hk, glow: -1 }); }
  // war skirt: torn cloth, iron belt with a skull
  const torn = drape({ top: 0.2, bot: 0.4, len: 0.62, gap: 0.5, y0: 0.05, pleats: 10, amp: 0.03, us: 100, vs: 10 }); { const q = torn.attributes.position; for (let i = 0; i < q.count; i++) if (q.getY(i) < -0.5) q.setY(i, q.getY(i) + abs(sin(i * 1.7) * sin(i * 0.53)) * 0.22); torn.computeVertexNormals(); }
  b.add(torn, '#1d0c14', { bone: B.hips, skin: skirtSkin(0.62) }); for (const s of [1, -1]) b.add(sheet((u, v) => { const a = s * (0.75 + (u - 0.5) * 0.75), r = 0.23 + v * 0.1 + 0.02 * cos((u - 0.5) * 3); return [sin(a) * r, 0.06 - v * 0.34 - 0.06 * (1 - abs(u - 0.5) * 2) * v, cos(a) * r * 0.86]; }, 8, 6), IRON, { bone: B.hips, skin: skirtSkin(0.7) });
  b.add(drape({ top: 0.215, bot: 0.22, len: 0.12, y0: 0.12, amp: 0.004, us: 50, vs: 3 }), IRON, { bone: B.hips }); for (const y of [0.12, 0.012]) b.add(drape({ top: 0.224, bot: 0.224, len: 0.016, y0: y, amp: 0.003, us: 50, vs: 1 }), BR, { bone: B.hips, ink: 0.4 });
  put(b, [egg([0, 1.17, 0.205], [0.066, 0.068, 0.055], B.hips, 0.02), rod([0, 1.12, 0.215], [0, 1.1, 0.23], 0.042, 0.036, B.hips, 0.02), egg([0.027, 1.165, 0.262], [0.019, 0.019, 0.03], B.hips, 0.004, true), egg([-0.027, 1.165, 0.262], [0.019, 0.019, 0.03], B.hips, 0.004, true)], 0.0085, '#ddcfb6');
  // wings: bony fingers with torn membrane
  for (const s of [1, -1]) {
    const w1 = s > 0 ? B.wL1 : B.wR1, w2 = s > 0 ? B.wL2 : B.wR2, L = P.wing;
    b.add(strand([[0, 0, 0, 0.06], [s * L * 0.5, 0.24, 0, 0.044], [s * L, 0, 0, 0.05]], 8, [0, 0, 1]), DARK, { bone: w1 }); b.add(lock([[0, 0, 0], [s * 0.02, 0.14, 0.02], [s * 0.1, 0.24, 0.05]], 0.032, { thin: 0.9, fat: 0.05, root: 0.95, seg: 6 }), HORN, { bone: w2 });
    const tips = [[1.25, 0.1], [1.12, -0.5], [0.78, -0.98], [0.3, -1.2]].map(([x, y]) => [s * x, y, 0]);
    for (const q of tips) b.add(strand([[0, 0, 0, 0.034], [q[0] * 0.5, q[1] * 0.5 + 0.09, 0.01, 0.02], [...q, 0.003]], 6, [0, 0, 1]), DARK, { bone: w2 });
    const skin = (A, Bq, bone, n = 8) => b.add(sheet((u, v) => { const a = [0, 1, 2].map((i) => A[i] * v + (i === 1 ? 0.09 * 4 * v * (1 - v) : 0)), c = [0, 1, 2].map((i) => Bq[i] * v + (i === 1 ? 0.09 * 4 * v * (1 - v) : 0)), sag = 1 - 0.3 * sin(u * PI) * v; return [0, 1, 2].map((i) => (a[i] + (c[i] - a[i]) * u) * sag + (i === 2 ? 0.05 * sin(u * PI) * v : 0)); }, n, 8), '#5a1220', { bone, ink: 0.4, tint: (x, y) => mixC('#8a1c28', '#22070e', smooth(0, -1, y)) });
    for (let i = 0; i < 3; i++) skin(tips[i], tips[i + 1], w2);
    b.add(sheet((u, v) => { const x = s * L * u, top = 0.24 * 4 * u * (1 - u) * 0.95; return [x, top - v * (0.75 + 0.5 * u - 0.28 * sin(u * PI * 2) ** 2), 0.04 * sin(v * PI)]; }, 12, 7), '#5a1220', { bone: w1, ink: 0.4, tint: (x, y) => mixC('#8a1c28', '#22070e', smooth(0.1, -1, y)) });
  }
  const T = chain([B.t1, B.t2, B.t3], [0, -0.42, -0.84]); const tail = []; for (let i = 0; i <= 22; i++) tail.push([0, 0, -i * 0.058, 0.07 * (1 - i / 24) * (1 + 0.1 * (i % 2))]); b.add(strand(tail, 8), C, { bone: B.t1, skin: (x, y, z, o) => T(x, z, y, o) }); b.add(cone(0.1, 0.26, 4), IRON, { bone: B.t3, p: [0, 0, -0.5], r: [-PI / 2, 0, 0], s: [1, 1, 0.35] });
  return { asset: done(b, P) };
}

// Hair band highlight (vG < 0) and lava veins under demon skin (vG = 2).
const FIGURE = /* glsl */`
  if (vG < -.5) { vec3 nv = normalize(normal); float band = smoothstep(.07, .0, abs(nv.y - .42 - .1*sin(bind.x*190.) - .05*sin(bind.x*73.+2.))) * smoothstep(.2,.5,lit); base += band*vec3(.34,.36,.5); }
  if (vG > 3.5) { vec2 q = vec2(atan(bind.x, bind.z + .001)*7.5, bind.y*14.); float row = floor(q.y); q.x += .5*mod(row,2.); vec2 c = vec2(fract(q.x)-.5, fract(q.y)); float r = length(c*vec2(1.,.62)); base += vec3(.2,.13,.09)*smoothstep(.055,.02, abs(fract(r*4.2)-.5)*.5)*step(r,.5)*smoothstep(.95,.35, bind.y)*(.45+.55*lit); }
  if (vG > 2.5 && vG < 3.5) { lit = dot(N, uSun)*.5 + .62; base *= vec3(1.06,1.,.97); }
  if (vG > 1.8 && vG < 2.5) { float v = 1.; vec2 q = vec2(atan(bind.x, bind.z + .001)*1.6 + bind.y*.8, bind.y*3.6)*1.7; v = smoothstep(.055, .012, cracks(q + fbm(q*2.)*.5)) * smoothstep(.45,.62, fbm(q*.9+3.)); emit += v*vec3(2.6,.62,.1)*(.75+.35*sin(uTime*2.2+bind.y*4.)); }
`;
const figureMat = artMaterial({ figure: 1, body: `${FIGURE}\n float vGk = vG > 1.8 ? 0. : max(vG, 0.);\n#define vG vGk` });
const inkMat = inkMaterial(0.0105, 0x0d070b);

function figure(asset, opts) {
  const h = new Humanoid(asset, opts); h.normalMat = h.body.material = figureMat; h.inner.children.find((m) => m.isSkinnedMesh && m !== h.body).material = inkMat; h.body.receiveShadow = true; h.body.frustumCulled = false; return h;
}
export function newHero() { const { asset, face, texture } = heroBody(), h = figure(asset, { scale: 1, style: 'sword', stride: 1, blob: 0.5, flySword: true, wings: 0 }); h.bones[B.head].add(faceMesh(face, texture)); return h; }
export function newDemon() { const { asset } = demonBody(); return figure(asset, { scale: 1.55, style: 'claw', stride: 1.4, blob: 0.8, wings: 1, hunch: 0.16, armOut: 0.26 }); }
