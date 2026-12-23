// Four-legged beasts (wolf, nine-tailed fox) and the long serpent dragon.
import * as THREE from 'three';
import { Builder, MAT, ball, blend, cone, limb, shade, strand } from './toon.js';
import { makeBlob, skinned, smooth } from './rig.js';

const PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t;
const inversesOf = (org) => org.map((v) => new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z));
function originsOf(off, parent) {
  const w = [];
  off.forEach((o, i) => { const v = new THREE.Vector3(...o); if (parent[i] >= 0) v.add(w[parent[i]]); w.push(v); });
  return w;
}

// ---------------------------------------------------------------- quadruped
const Q = { root: 0, body: 1, chest: 2, neck: 3, head: 4, jaw: 5, FL: 6, FL2: 7, FR: 8, FR2: 9, BL: 10, BL2: 11, BR: 12, BR2: 13, tail: 14 };
const QLEGS = [Q.FL, Q.FR, Q.BL, Q.BR];
const TSEG = 4;
function quadLayout(D) {
  const off = [[0, 0, 0], [0, D.leg + 0.06, -D.len / 2], [0, 0.03, D.len * 0.62], [0, 0.14, D.len * 0.4], [0, D.neck * 0.62, D.neck * 0.78], [0, -0.05, 0.07],
    [D.w, -0.08, D.len * 0.28], [0, -D.leg * 0.5, 0], [-D.w, -0.08, D.len * 0.28], [0, -D.leg * 0.5, 0],
    [D.w, -0.02, 0], [0, -D.leg * 0.5, 0], [-D.w, -0.02, 0], [0, -D.leg * 0.5, 0]];
  const par = [-1, 0, 1, 2, 3, 4, 2, 6, 2, 8, 1, 10, 1, 12];
  for (let i = 0; i < D.tails; i++) for (let k = 0; k < TSEG; k++) { off.push(k ? [0, 0, -D.tailLen / TSEG] : [0, 0.09, -0.16]); par.push(k ? off.length - 2 : 1); }
  return { off, par };
}
export function quadruped(kind, color) {
  const fox = kind === 'fox';
  const D = fox ? { leg: 0.78, len: 0.8, w: 0.13, neck: 0.42, tails: 9, tailLen: 1.75, r: 0.2 } : { leg: 0.66, len: 0.86, w: 0.17, neck: 0.34, tails: 1, tailLen: 0.8, r: 0.27 };
  const { off, par } = quadLayout(D), org = originsOf(off, par), b = new Builder(org);
  const back = fox ? shade(color, -0.02) : shade(color, -0.35), belly = fox ? '#fffaf4' : shade(color, 0.35), tip = fox ? '#e0455e' : shade(color, -0.6), eye = fox ? '#ff3b6b' : '#ffd23a';
  const r = D.r, two = (x, y) => (y < -r * 0.25 ? belly : back);
  // trunk
  b.add(ball(r * 1.0, 12, 8), color, { bone: Q.body, p: [0, 0, 0.02], s: [0.88, 0.95, 1.2], tint: two });
  b.add(strand([[0, 0.0, -0.05, r * 0.85], [0, 0.0, D.len * 0.3, r * 0.82], [0, 0.03, D.len * 0.62, r * 0.98]], 10), color, { bone: Q.body, tint: two, skin: (x, y, z, o) => { const t = Math.min(1, Math.max(0, z / (D.len * 0.62))); o[0] = Q.chest; o[4] = t; o[1] = Q.body; o[5] = 1 - t; } });
  b.add(ball(r * 1.1, 12, 8), color, { bone: Q.chest, p: [0, 0, D.len * 0.2], s: [0.92, 1.08, 1.2], tint: two });
  b.add(ball(r * 0.8, 9, 7), belly, { bone: Q.chest, p: [0, -0.02, D.len * 0.4], s: [0.9, 1.15, 0.8] });
  // neck and head
  const nl = D.neck;
  b.add(strand([[0, -0.08, -0.06, r * 0.72], [0, nl * 0.32, nl * 0.42, r * 0.56], [0, nl * 0.64, nl * 0.8, r * 0.48]], 9), color, { bone: Q.neck, tint: (x, y, z) => (z > y * 1.1 + 0.1 ? belly : back) });
  b.add(ball(0.15, 11, 8), back, { bone: Q.head, p: [0, 0.03, 0.04], s: [fox ? 0.95 : 1.05, 0.92, 1.05] });
  b.add(strand([[0, 0.0, 0.1, 0.1, 0.85], [0, -0.03, 0.26, 0.058, 0.85], [0, -0.035, fox ? 0.38 : 0.36, fox ? 0.024 : 0.042, 0.85]], 8), fox ? belly : color, { bone: Q.head });
  b.add(ball(0.024, 6, 5), '#1a1014', { bone: Q.head, p: [0, -0.015, fox ? 0.39 : 0.38] });
  b.add(strand([[0, -0.01, 0.02, 0.06, 0.5], [0, -0.02, 0.16, 0.04, 0.5], [0, -0.015, 0.25, 0.014, 0.5]], 6), belly, { bone: Q.jaw });
  for (const s of [1, -1]) {
    b.add(cone(fox ? 0.07 : 0.062, fox ? 0.27 : 0.18, 4), back, { bone: Q.head, p: [s * 0.088, fox ? 0.23 : 0.18, -0.01], r: [-0.15, 0, -s * 0.22], s: [1, 1, 0.5] });
    b.add(cone(0.038, fox ? 0.19 : 0.12, 4), tip, { bone: Q.head, p: [s * 0.088, fox ? 0.22 : 0.17, 0.014], r: [-0.12, 0, -s * 0.22], s: [1, 1, 0.45], ink: 0 });
    b.add(ball(0.026, 6, 5), eye, { bone: Q.head, p: [s * 0.078, 0.045, 0.155], s: [1.1, 0.55, 0.7], r: [0, 0, s * 0.4], glow: 1, ink: 0 });
    b.add(strand([[s * 0.13, 0, 0.0, 0.045], [s * 0.17, -0.06, -0.06, 0.035], [s * 0.19, -0.12, -0.13, 0.003]], 4), belly, { bone: Q.head });
    for (const z of [0.2, 0.14]) b.add(cone(0.011, 0.05, 4), '#fffaf0', { bone: Q.jaw, p: [s * 0.024, 0.02, z], ink: 0 });
    if (fox) { b.add(strand([[s * 0.1, 0.03, 0.15, 0.012], [s * 0.15, 0.075, 0.08, 0.004]], 4), tip, { bone: Q.head, ink: 0 }); }
  }
  if (fox) b.add(ball(0.022, 6, 5), tip, { bone: Q.head, p: [0, 0.11, 0.155], s: [0.6, 1.4, 0.5], glow: 0.9, ink: 0 });
  // ruff / hackles
  for (let i = 0; i < (fox ? 7 : 11); i++) {
    const t = i / (fox ? 6 : 10), a = (t - 0.5) * 2.4;
    if (fox) b.add(cone(0.06, 0.3, 4), belly, { bone: Q.neck, p: [Math.sin(a) * 0.13, 0.02 - Math.cos(a) * 0.06, 0.12], r: [PI * 0.86, 0, a * 0.4] });
    else { const z = 0.42 - t * 0.85; b.add(cone(0.075, 0.34 - t * 0.12, 4), tip, { bone: z > 0 ? Q.chest : Q.body, p: [((i % 2) - 0.5) * 0.09, r * 0.98 + (z > 0.2 ? 0.05 : 0), z > 0 ? z : z + D.len * 0.55], r: [-0.95, 0, ((i % 2) - 0.5) * -0.5] }); }
  }
  if (!fox) for (const s of [1, -1]) for (let i = 0; i < 4; i++) b.add(strand([[s * 0.12, 0.14 - i * 0.09, 0.12 - i * 0.02, 0.07, 0.6], [s * 0.2, 0.1 - i * 0.1, -0.02, 0.06, 0.6], [s * 0.22, 0.1 - i * 0.1, -0.2, 0.004]], 4), i % 2 ? back : color, { bone: Q.neck });
  // legs
  const h = D.leg * 0.5, sock = fox ? tip : shade(color, -0.55), lr = fox ? 0.058 : 0.075;
  for (const [u, l, rear] of [[Q.FL, Q.FL2, 0], [Q.FR, Q.FR2, 0], [Q.BL, Q.BL2, 1], [Q.BR, Q.BR2, 1]]) {
    b.add(ball(lr * (rear ? 2.1 : 1.6), 8, 6), color, { bone: u, p: [0, -0.02, 0], s: [0.75, 1.2, 1.05] });
    b.add(limb(lr * 1.35, lr * 0.85, h, 7), color, { bone: u });
    b.add(limb(lr * 0.88, lr * 0.62, h * 0.96, 7), sock, { bone: l });
    b.add(ball(lr * 0.95, 7, 5), sock, { bone: l, p: [0, -h + 0.0, 0.035], s: [1, 0.62, 1.4] });
    for (let i = -1; i <= 1; i++) b.add(cone(0.014, 0.06, 4), '#f1e6d2', { bone: l, p: [i * 0.03, -h - 0.005, 0.11], r: [PI / 2 + 0.3, 0, 0], ink: 0 });
  }
  // tails
  for (let i = 0; i < D.tails; i++) {
    const base = Q.tail + i * TSEG, L = D.tailLen, sg = L / TSEG;
    const prof = fox ? [0.035, 0.075, 0.13, 0.16, 0.15, 0.095, 0.004] : [0.05, 0.085, 0.11, 0.11, 0.08, 0.045, 0.004];
    b.add(strand(prof.map((rr, k) => [0, 0, -(k / 6) * L * 1.08, rr]), 7), color, {
      bone: base, tint: (x, y, z) => (z < -L * 0.72 ? tip : z < -L * 0.4 && fox ? belly : color), glow: fox ? 0.12 : 0,
      skin: (x, y, z, o) => { const f = Math.min(TSEG - 0.001, Math.max(0, -z / sg)), k = Math.floor(f), t = f - k; o[0] = base + k; o[1] = base + Math.max(0, k - 1); o[5] = 0.5 * (1 - t) * (k ? 1 : 0); o[4] = 1 - o[5]; },
    });
  }
  return { geometry: b.build(), inverses: inversesOf(org), D, off, par, fox };
}

class Creature {
  constructor(asset, scale, blobX, blobZ, bound, center) {
    this.group = new THREE.Group(); this.inner = new THREE.Group(); this.inner.scale.setScalar(scale); this.group.add(this.inner);
    this.scale = scale; this.asset = asset;
    this.bones = asset.off.map((o) => { const n = new THREE.Bone(); n.position.set(...o); n.rotation.order = 'YXZ'; return n; });
    this.bones.forEach((n, i) => (asset.par[i] < 0 ? this.inner : this.bones[asset.par[i]]).add(n));
    const { body, ink } = skinned(asset.geometry, new THREE.Skeleton(this.bones, asset.inverses), center, bound);
    this.body = body; this.inner.add(body, ink);
    this.blob = makeBlob(1); this.blob.scale.set(blobX * scale, 1, blobZ * scale); this.group.add(this.blob);
    this.t = Math.random() * 10; this.phase = Math.random() * 6; this.lastYaw = 0; this.turn = 0;
    this.cur = new Float32Array(asset.off.length * 3); this.tgt = new Float32Array(asset.off.length * 3);
  }
  set(i, x, y, z) { const t = this.tgt; i *= 3; t[i] = x; t[i + 1] = y; t[i + 2] = z; }
  trackTurn(dt) {
    let y = this.group.rotation.y - this.lastYaw; this.lastYaw = this.group.rotation.y;
    y = Math.max(-6, Math.min(6, Math.atan2(Math.sin(y), Math.cos(y)) / Math.max(dt, 0.004)));
    this.turn += (y - this.turn) * (1 - Math.exp(-dt * 8));
  }
  finish(s) {
    this.body.material = s.hurt > 0.5 ? MAT.flash : MAT.body;
    this.inner.scale.setScalar(this.scale * Math.max(0.001, 1 - smooth(0.82, 1, s.dead || 0)));
  }
}
// envelope of an attack: x = wind-up (0..1), y = strike (0..1)
const windup = (a) => (a < 0 ? 0 : smooth(0, 0.3, a) * (1 - smooth(0.32, 0.46, a)));
const strike = (a) => (a < 0 ? 0 : smooth(0.32, 0.48, a) * (1 - smooth(0.62, 1, a)));

export class Quadruped extends Creature {
  constructor(asset, scale) { super(asset, scale, 0.55, 0.95, 3.2, 0.9); this.y = 0.7; }
  update(dt, s) {
    dt = Math.min(dt, 0.05);
    const t = (this.t += dt), D = this.asset.D, fox = this.asset.fox, speed = s.speed || 0, dead = s.dead || 0, hurt = s.hurt || 0;
    const a = s.attack === undefined || dead ? -1 : s.attack, c = s.combo | 0, w = windup(a), k = strike(a);
    const move = smooth(0.15, 1.2, speed) * (dead ? 0 : 1), run = smooth(3, 6, speed) * move;
    this.trackTurn(dt);
    this.phase += (dt * speed * PI * 2) / (lerp(1.15, 2.9, run) * this.scale);
    const p = this.phase, amp = lerp(0.5, 0.85, run) * move, bob = Math.sin(t * 1.9);
    const pitch = Math.sin(p) * 0.2 * run;
    this.set(Q.body, -pitch + w * (c === 2 ? 0.0 : 0.16) - k * 0.12 * (c === 2 ? -1 : 1) - hurt * 0.15, this.turn * 0.05, 0);
    this.set(Q.chest, pitch * 1.6 + bob * 0.015 + w * 0.12 - (c === 1 ? k * 0.15 : 0), this.turn * 0.06 + (c === 1 ? (w - k) * 0.4 : 0), 0);
    this.set(Q.neck, 0.1 + move * 0.22 + run * 0.18 + bob * 0.03 - w * 0.5 + k * 0.55 + hurt * 0.4, Math.sin(t * 0.6) * 0.25 * (1 - move) + this.turn * 0.08, 0);
    this.set(Q.head, 0.08 - pitch * 0.5 - run * 0.2 + w * 0.35 - k * 0.35, Math.sin(t * 0.6 + 0.4) * 0.15 * (1 - move), hurt * 0.3);
    this.set(Q.jaw, 0.06 + run * 0.12 + w * 0.5 + smooth(0.3, 0.38, a) * (1 - smooth(0.46, 0.5, a)) * 0.55 + dead * 0.4, 0, 0);
    let need = 0;
    for (let i = 0; i < 4; i++) {
      const rear = i > 1, o = i === 0 ? 0 : i === 1 ? lerp(PI, 0.6, run) : i === 2 ? lerp(PI * 1.5, PI + 0.3, run) : lerp(PI * 0.5, PI + 0.9, run);
      const th = p + o, sn = Math.sin(th), lift = Math.max(0, Math.cos(th));
      let up = -sn * amp + (rear ? -0.3 : 0.12), lo = (rear ? 0.55 : -0.12) + (rear ? 0.5 : 0) * lift * move;
      if (!rear) lo += lift * 1.15 * move;
      up += rear ? w * -0.25 + k * 0.55 : w * -0.35 - k * (c === 1 && i === 1 ? 1.5 : 0.75);
      if (!rear) lo += w * 0.45;
      if (dead) { const f = smooth(0.1, 0.5, dead); up = lerp(up, rear ? -0.5 : -0.35, f); lo = lerp(lo, rear ? 0.6 : 0.5, f); }
      this.set(QLEGS[i], up, 0, 0); this.set(QLEGS[i] + 1, lo, 0, 0);
      const r = D.leg * 0.5 * (Math.cos(up) + Math.cos(up + lo));
      if (r > need) need = r;
    }
    for (let i = 0; i < D.tails; i++) {
      const base = Q.tail + i * TSEG, u = D.tails > 1 ? (i / (D.tails - 1)) * 2 - 1 : 0, f = Math.sin(t * (1.7 + (i % 3) * 0.13) + i * 0.9);
      const rise = fox ? 1.18 - Math.abs(u) * 0.62 - move * 0.35 - run * 0.3 + w * 0.2 - dead * 0.9 : -0.55 + move * 0.45 + run * 0.15;
      this.set(base, rise + f * 0.06, u * (fox ? 1.05 : 0) + this.turn * -0.05 + (fox ? 0 : f * 0.15), 0);
      for (let q = 1; q < TSEG; q++) {
        const g = Math.sin(t * (1.7 + (i % 3) * 0.13) + i * 0.9 - q * 0.8);
        this.set(base + q, fox ? 0.13 * (q === 3 ? -2.6 : 1) + g * 0.1 : -0.05 + g * 0.05, u * 0.12 + g * 0.13 - this.turn * 0.05, 0);
      }
    }
    const kb = 1 - Math.exp(-dt * (a >= 0.3 && a < 0.65 ? 45 : 16)), cur = this.cur, tgt = this.tgt;
    for (let i = 1; i < this.bones.length; i++) { const j = i * 3; cur[j] += (tgt[j] - cur[j]) * kb; cur[j + 1] += (tgt[j + 1] - cur[j + 1]) * kb; cur[j + 2] += (tgt[j + 2] - cur[j + 2]) * kb; this.bones[i].rotation.set(cur[j], cur[j + 1], cur[j + 2]); }
    const root = this.bones[0], fall = smooth(0.15, 0.6, dead), hop = (c === 2 ? 0.75 : 0.18) * Math.sin(smooth(0.3, 0.62, a < 0 ? 0 : a) * PI);
    this.y += (need + 0.075 - w * 0.16 + Math.max(0, Math.sin(p + 0.8)) * 0.1 * run - this.y) * (1 - Math.exp(-dt * 25));
    const bd = this.bones[1];
    bd.position.set(0, this.y, -D.len / 2);
    root.rotation.z = fall * 1.45; root.position.set(fall * D.leg * 0.55, hop + fall * 0.16, (-w * 0.35 + k * (c === 2 ? 1.0 : 0.65)) * (1 - move * 0.6));
    this.blob.visible = s.grounded !== false;
    this.finish(s);
  }
}

// ---------------------------------------------------------------- dragon
const N = 16, JAW = N + 1, LEGS = N + 2, WHISK = N + 6;
const LEN = 11.5, SEG = LEN / (N - 1);
export function dragon(color) {
  // bones 1..N run head -> tail along -z in the bind pose, all children of the root
  const off = [[0, 0, 0]], par = [-1];
  for (let i = 0; i < N; i++) { off.push([0, 0, -i * SEG]); par.push(0); }
  off.push([0, -0.16, 0.12]); par.push(1);
  for (const [n, s] of [[5, 1], [5, -1], [10, 1], [10, -1]]) { off.push([s * 0.34, -0.18, 0]); par.push(n); }
  for (const s of [1, -1]) { off.push([s * 0.18, -0.02, 1.0]); par.push(1); }
  const org = originsOf(off, par), b = new Builder(org);
  const c = blend(color, '#5a2a78', 0.28), back = shade(c, -0.25), belly = blend(color, '#f0c890', 0.62), hot = blend(color, '#ff5ad0', 0.62), mane = blend(color, '#ff4fa0', 0.45), horn = '#f3e2c0';
  const rad = (t) => 0.4 * Math.min(1, 0.72 + t * 2.2) * Math.pow(Math.max(0, 1 - t), 0.55) + 0.035;
  const pts = [], M = 46;
  for (let i = 0; i <= M; i++) { const t = i / M; pts.push([0, 0, -t * LEN, rad(t)]); }
  const sk = (x, y, z, o) => { const f = Math.min(N - 1.001, Math.max(0, -z / SEG)), i = Math.floor(f); o[0] = i + 1; o[1] = i + 2; o[4] = 1 - (f - i); o[5] = f - i; };
  b.add(strand(pts, 10), c, { bone: 1, skin: sk, tint: (x, y, z) => { const R = rad(-z / LEN); return y < -R * 0.45 ? belly : Math.round(-z * 5) % 3 === 0 ? back : c; } });
  for (let i = 1; i < 34; i++) { const t = i / 35; b.add(cone(0.1 * (1 - t * 0.6), 0.52 * (1 - t * 0.55), 4), i % 2 ? mane : hot, { bone: 1, p: [0, rad(t) + 0.13 * (1 - t), -t * LEN], r: [-0.75, 0, 0], s: [0.45, 1, 1], skin: sk, glow: i % 2 ? 0 : 0.5 }); }
  for (const u of [-1, 0, 1]) b.add(strand([[0, 0, -LEN + 0.1, 0.06], [u * 0.28, u ? 0.05 : 0.3, -LEN - 0.55, 0.13, 0.4], [u * 0.4, u ? 0 : 0.35, -LEN - 1.25, 0.004]], 5), mane, { bone: 1, skin: (x, y, z, o) => { o[0] = N; o[4] = 1; } });
  // head
  const H = 1;
  b.add(ball(0.42, 12, 9), c, { bone: H, p: [0, 0.05, 0.12], s: [0.95, 0.85, 1.15] });
  b.add(strand([[0, 0.03, 0.3, 0.34, 0.72], [0, 0.0, 0.75, 0.24, 0.72], [0, 0.02, 1.12, 0.17, 0.75], [0, 0.0, 1.24, 0.05, 0.7]], 9), c, { bone: H, tint: (x, y) => (y < -0.06 ? belly : c) });
  b.add(strand([[0, -0.05, 0.05, 0.28, 0.45], [0, -0.06, 0.6, 0.17, 0.45], [0, -0.02, 0.98, 0.06, 0.45]], 8), belly, { bone: JAW });
  for (const s of [1, -1]) {
    b.add(ball(0.09, 7, 5), c, { bone: H, p: [s * 0.1, 0.13, 1.08] });
    b.add(ball(0.085, 8, 6), '#ffe45a', { bone: H, p: [s * 0.29, 0.2, 0.42], s: [0.6, 0.6, 1.1], r: [0.2, 0, 0], glow: 1, ink: 0 });
    b.add(strand([[s * 0.24, 0.32, 0.62, 0.05], [s * 0.36, 0.36, 0.32, 0.07], [s * 0.46, 0.5, 0.0, 0.004]], 5), hot, { bone: H, glow: 0.3 });
    b.add(strand([[s * 0.17, 0.32, 0.1, 0.085], [s * 0.34, 0.75, -0.3, 0.065], [s * 0.3, 1.1, -0.85, 0.045], [s * 0.45, 1.5, -1.15, 0.004]], 6), horn, { bone: H });
    b.add(strand([[s * 0.33, 0.78, -0.34, 0.045], [s * 0.6, 1.05, -0.3, 0.03], [s * 0.7, 1.35, -0.45, 0.003]], 5), horn, { bone: H });
    for (let i = 0; i < 5; i++) b.add(strand([[s * 0.3, 0.2 - i * 0.12, -0.05, 0.11, 0.5], [s * (0.62 + 0.05 * (i % 2)), 0.28 - i * 0.18, -0.5, 0.1, 0.5], [s * (0.72 + i * 0.03), 0.3 - i * 0.24, -1.05 + i * 0.1, 0.004]], 5), i % 2 ? hot : mane, { bone: H });
    for (let i = 0; i < 4; i++) { b.add(cone(0.032, 0.15, 4), '#fffaf0', { bone: H, p: [s * (0.2 - i * 0.03), -0.17, 0.55 + i * 0.17], r: [PI, 0, 0], ink: 0 }); b.add(cone(0.028, 0.12, 4), '#fffaf0', { bone: JAW, p: [s * (0.15 - i * 0.03), 0.08, 0.4 + i * 0.15], ink: 0 }); }
    b.add(strand([[0, 0, 0, 0.035], [s * 0.4, 0.12, -0.15, 0.03], [s * 0.8, -0.1, -0.6, 0.022], [s * 0.95, -0.35, -1.4, 0.004]], 5), hot, { bone: s > 0 ? WHISK : WHISK + 1, glow: 0.7 });
  }
  b.add(strand([[0, -0.12, 0.7, 0.07], [0, -0.45, 0.62, 0.08], [0, -0.85, 0.35, 0.004]], 5), mane, { bone: JAW });
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? -1 : 1, l = LEGS + i;
    b.add(strand([[0, 0.1, 0, 0.2], [s * 0.22, -0.2, 0.2, 0.15], [s * 0.26, -0.55, 0.0, 0.1], [s * 0.26, -0.82, 0.12, 0.09]], 6), c, { bone: l });
    for (let q = -1; q <= 1; q++) b.add(strand([[s * 0.26, -0.82, 0.12, 0.05], [s * 0.26 + q * 0.12, -0.95, 0.32, 0.045], [s * 0.26 + q * 0.15, -1.12, 0.4, 0.003]], 4), horn, { bone: l });
    b.add(strand([[s * 0.24, -0.45, -0.08, 0.08, 0.5], [s * 0.3, -0.35, -0.5, 0.004]], 4), hot, { bone: l, glow: 0.4 });
  }
  return { geometry: b.build(), inverses: inversesOf(org), off, par };
}
export class Dragon extends Creature {
  constructor(asset, scale) { super(asset, scale, 1.3, 2.6, 11, 1.5); this.x = new Float32Array(N + 1); this.yy = new Float32Array(N + 1); this.z = new Float32Array(N + 1); this.sp = 0; this.w = 0; this.k = 0; this.tilt = 0; }
  update(dt, s) {
    dt = Math.min(dt, 0.05);
    const t = (this.t += dt), dead = s.dead || 0, hurt = s.hurt || 0, a = s.attack === undefined || dead ? -1 : s.attack, c = s.combo | 0;
    this.trackTurn(dt);
    this.sp += (smooth(0.2, 6, s.speed || 0) - this.sp) * (1 - Math.exp(-dt * 4));
    this.w += (windup(a) - this.w) * (1 - Math.exp(-dt * 20)); this.k += (strike(a) - this.k) * (1 - Math.exp(-dt * 40));
    const mv = this.sp, w = this.w, k = this.k, x = this.x, y = this.yy, z = this.z, fall = smooth(0.05, 0.6, dead);
    this.phase += dt * lerp(1.7, 4.2, mv);
    const p = this.phase, headZ = 2.3 - w * 1.7 + k * (c === 1 ? 0.6 : 2.0) - hurt * 0.6;
    const headY = lerp(3.15, 2.5, mv) + w * (c === 2 ? 1.6 : 0.75) - k * (c === 1 ? 1.1 : 1.5) + hurt * 0.4 + Math.sin(t * 1.6) * 0.12;
    const headX = c === 1 ? Math.sin(smooth(0.05, 0.75, a < 0 ? 0 : a) * PI * 2) * -2.0 * (w + k) : 0;
    for (let i = 0; i <= N; i++) { // one extra point gives the tail its direction
      const f = i / (N - 1), n = Math.min(1, f * 3.4), nn = n * n * (3 - 2 * n);
      const wave = p - f * 7.5, amp = 0.16 + f * lerp(1.15, 0.8, mv);
      x[i] = headX * (1 - nn) + Math.sin(wave) * amp * nn - this.turn * f * f * 1.1;
      y[i] = lerp(headY, 1.25 + Math.sin(f * 6.5 - t * 1.2) * 0.45 + f * 0.7, nn);
      z[i] = lerp(headZ, 0.5 - w * 0.5, n) - Math.max(0, f - 0.294) * lerp(8.8, 11, mv);
      if (fall > 0) y[i] = lerp(y[i], 0.34, Math.min(1, fall * (1.25 - f * 0.25)));
    }
    for (let i = 0; i < N; i++) {
      const b = this.bones[i + 1], q = i === 0 ? 0 : i - 1, r = i === 0 ? 1 : i + 1;
      const dx = x[q] - x[r], dy = y[q] - y[r], dz = z[q] - z[r];
      b.position.set(x[i], y[i], z[i]);
      let yaw = Math.atan2(dx, dz), pit = -Math.atan2(dy, Math.hypot(dx, dz));
      if (i === 0) { yaw *= 0.35; pit = 0.1 - w * 0.3 + k * 0.3 + fall * 0.1; } else if (i === 1) pit = pit * 0.6 + 0.05;
      b.rotation.set(pit, yaw, fall * 0.9 * (i % 2 ? 1 : 0.7));
    }
    const open = 0.12 + Math.sin(t * 1.6) * 0.04 + w * 0.35 + smooth(0.3, 0.4, a) * (1 - smooth(0.52, 0.6, a)) * 0.65;
    this.bones[JAW].rotation.x = open;
    for (let i = 0; i < 4; i++) this.bones[LEGS + i].rotation.set(0.35 + mv * 0.7 + Math.sin(p + i * 1.7) * 0.25 - k * (i < 2 ? 1.2 : 0), 0, (i % 2 ? -1 : 1) * 0.2);
    for (let i = 0; i < 2; i++) this.bones[WHISK + i].rotation.set(Math.sin(t * 2 + i) * 0.16 - mv * 0.1, (i ? 1 : -1) * Math.sin(t * 1.5) * 0.18, 0);
    this.blob.visible = true;
    this.finish(s);
  }
}
