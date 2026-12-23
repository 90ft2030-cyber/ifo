// Sculpting tools: smooth bodies from rounded cones and ellipsoids (surface nets), pleated cloth, hair locks.
// Everything returns a BufferGeometry that toon.js Builder.add() accepts.
import * as THREE from 'three';

const { hypot, min, max, exp, abs, sin, cos, sqrt, PI } = Math;
let detail = 1;
/** Coarser meshes for the game: 1 is the art page, 2 has about a quarter of the triangles. */
export const setDetail = (d) => { detail = d; };
export const getDetail = () => detail;
const fewer = (n, least) => max(min(n, least), Math.round(n / detail));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Rounded cone from a to b. bone: who moves it. k: how softly it melts into the others. cut: carve instead. */
export const rod = (a, b, ra, rb, bone, k = 0.03, cut = false) => ({ a, b, ra, rb, bone, k, cut });
/** Ellipsoid at c with radii r. */
export const egg = (c, r, bone, k = 0.04, cut = false) => ({ c, r, bone, k, cut });

function dist(p, x, y, z) {
  if (p.c) {
    const dx = (x - p.c[0]) / p.r[0], dy = (y - p.c[1]) / p.r[1], dz = (z - p.c[2]) / p.r[2], k0 = hypot(dx, dy, dz), k1 = hypot(dx / p.r[0], dy / p.r[1], dz / p.r[2]);
    return k1 < 1e-6 ? -min(...p.r) : (k0 * (k0 - 1)) / k1;
  }
  const { a, b } = p, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l = bx * bx + by * by + bz * bz || 1e-9;
  const t = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / l, 0, 1);
  return hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (p.ra + (p.rb - p.ra) * t);
}
function field(prims, x, y, z) {
  let d = 1e9;
  for (const p of prims) {
    const e = dist(p, x, y, z), k = p.k;
    if (p.cut) { const h = max(k - abs(d + e), 0) / k; d = max(d, -e) + h * h * k * 0.25; } else { const h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k * 0.25; }
  }
  return d;
}

/** Mesh the melted shape at `step` metres. Returns { geo, skin }: skin gives bone weights by nearness. */
export function sculpt(prims, step, most = 1) { // most: coarsest step allowed, for thin parts
  step = min(step * detail, max(step, most));
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of prims) if (!p.cut) for (let i = 0; i < 3; i++) {
    const a = p.c ? p.c[i] - p.r[i] : min(p.a[i] - p.ra, p.b[i] - p.rb), b = p.c ? p.c[i] + p.r[i] : max(p.a[i] + p.ra, p.b[i] + p.rb);
    lo[i] = min(lo[i], a - step * 2); hi[i] = max(hi[i], b + step * 2);
  }
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz);
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) F[q] = field(prims, lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  const at = new Int32Array(F.length).fill(-1), pos = [], idx = [], o = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = i + j * nx + k * nx * ny; let sx = 0, sy = 0, sz = 0, c = 0;
    for (const [a, b] of E) {
      const fa = F[q + o[a]], fb = F[q + o[b]]; if (fa < 0 === fb < 0) continue;
      const t = fa / (fa - fb); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++;
    }
    if (c) { at[q] = pos.length / 3; pos.push(lo[0] + (i + sx / c) * step, lo[1] + (j + sy / c) * step, lo[2] + (k + sz / c) * step); }
  }
  const quad = (a, b, c, d, f) => { if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = i + j * nx + k * nx * ny, s = F[q] < 0;
    if (s !== F[q + 1] < 0) quad(at[q - nx - nx * ny], at[q - nx * ny], at[q], at[q - nx], s);
    if (s !== F[q + nx] < 0) quad(at[q - 1 - nx * ny], at[q - 1], at[q], at[q - nx * ny], s);
    if (s !== F[q + nx * ny] < 0) quad(at[q - 1 - nx], at[q - nx], at[q], at[q - 1], s);
  }
  const nor = [], e = step * 0.5;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const gx = field(prims, x + e, y, z) - field(prims, x - e, y, z), gy = field(prims, x, y + e, z) - field(prims, x, y - e, z), gz = field(prims, x, y, z + e) - field(prims, x, y, z - e), l = hypot(gx, gy, gz) || 1;
    nor.push(gx / l, gy / l, gz / l);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
  const solid = prims.filter((p) => !p.cut);
  const skin = (x, y, z, out) => {
    const w = new Map(); let m = 1e9; const ds = solid.map((p) => { const d = dist(p, x, y, z); m = min(m, d); return d; });
    solid.forEach((p, i) => { const v = exp((m - ds[i]) * 42); if (v > 0.02) w.set(p.bone, max(w.get(p.bone) || 0, v)); });
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0);
    top.forEach(([bone, v], i) => { out[i] = bone; out[4 + i] = v / sum; });
  };
  return { geo, skin };
}

/** Grid surface: f(u, v) -> [x, y, z], u and v 0..1. */
export function sheet(f, us, vs) {
  us = fewer(us, 6); vs = fewer(vs, 3);
  const pos = [], idx = [];
  for (let j = 0; j <= vs; j++) for (let i = 0; i <= us; i++) pos.push(...f(i / us, j / vs));
  for (let j = 0; j < vs; j++) for (let i = 0; i < us; i++) { const a = j * (us + 1) + i, b = a + 1, c = a + us + 1; idx.push(a, c, b, b, c, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Hanging cloth around the y axis: pleats grow towards the hem. gap opens the front (radians). */
export function drape({ top, bot, len, gap = 0, pleats = 9, amp = 0.02, flat = 0.82, curve = 0.8, back = 0, y0 = 0, us = 90, vs = 14, from = 0, to = 1, off = 0, wave = 0 }) {
  return sheet((u, v0) => {
    const v = from + (to - from) * v0, a = gap / 2 + u * (2 * PI - gap), k = v * v;
    const fold = (sin(a * pleats) + 0.45 * sin(a * pleats * 2.3 + 1.7) + 0.3 * sin(a * 3 + 0.6)) * amp * (0.15 + v);
    const r = top + (bot - top) * v ** curve + fold + off, b = 0.5 - 0.5 * cos(a);
    return [sin(a) * r, y0 - v * (len + back * b) + wave * k * sin(a * 5), cos(a) * r * flat - back * 0.35 * b * k];
  }, us, vs);
}

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** A lock of hair or ribbon: smooth curve through pts, widest near `fat`, pointed tip. width/thin in metres. */
export function lock(pts, width, { thin = 0.35, seg = 12, radial = 6, fat = 0.35, out = [0, 0, 1], root = 0.55, tip = 0.02 } = {}) {
  seg = fewer(seg, 5); radial = detail > 1.8 ? min(radial, 4) : radial;
  const n = pts.length, P = [], O = new THREE.Vector3(...out), T = new THREE.Vector3(), A = new THREE.Vector3(), N = new THREE.Vector3(), pos = [], idx = [];
  for (let i = 0; i <= seg; i++) { const f = (i / seg) * (n - 1), j = min(n - 2, Math.floor(f)), t = f - j, g = (q) => pts[clamp(q, 0, n - 1)]; P.push([0, 1, 2].map((c) => cr(g(j - 1)[c], g(j)[c], g(j + 1)[c], g(j + 2)[c], t))); }
  for (let i = 0; i <= seg; i++) {
    const a = P[max(0, i - 1)], b = P[min(seg, i + 1)], t = i / seg;
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); N.copy(O).addScaledVector(T, -O.dot(T)); if (N.lengthSq() < 1e-3) N.set(0, 1, 0).addScaledVector(T, -T.y); N.normalize(); A.crossVectors(T, N);
    const w = width * max(tip, t < fat ? root + (1 - root) * sin((t / fat) * PI / 2) : cos(((t - fat) / (1 - fat)) * PI / 2) ** 0.8);
    for (let k = 0; k < radial; k++) { const an = (k / radial) * PI * 2, c = cos(an) * w, s = sin(an) * w * thin; pos.push(P[i][0] + A.x * c + N.x * s, P[i][1] + A.y * c + N.y * s, P[i][2] + A.z * c + N.z * s); }
  }
  for (let i = 0; i < seg; i++) for (let k = 0; k < radial; k++) { const q = i * radial + k, r = i * radial + ((k + 1) % radial); idx.push(q, r, q + radial, r, r + radial, q + radial); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export const dist3 = (a, b) => sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
