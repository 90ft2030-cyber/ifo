// Shared manhwa look: toon ramp, ink outlines, glow, and a builder that merges
// many coloured primitives into one geometry (static or rigged).
import * as THREE from 'three';

// Values every material reads; sky.js writes them once per frame.
export const SHARED = {
  uTime: { value: 0 },
  uRim: { value: new THREE.Color(0x4a4a66) },
  uGlow: { value: 1 },
  uNight: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uWash: { value: 0 }, uManga: { value: 0 }, uFrost: { value: 0 }, uGilt: { value: 0 }, uEarth: { value: 0 }, // drawing style of the region the player is in, 0..1
  uPx: { value: Math.min(globalThis.devicePixelRatio || 1, 2) },
};

/** Which style each mood of world.js is drawn in, and how strongly. */
export const STYLES = { mist: ['uWash', 1], demon: ['uManga', 1], dark: ['uManga', 1], snow: ['uFrost', 1], heavenly: ['uGilt', 1], wasteland: ['uEarth', 1] };
export const STYLE_KEYS = ['uWash', 'uManga', 'uFrost', 'uGilt', 'uEarth'];
/**
 * How a region is drawn: watercolour (sect mountains), manga ink (demon land), cold two-tone frost (snow peaks),
 * mother-of-pearl and gold (heavenly continent) or sun-baked brush strokes (wasteland). Input is lit linear colour.
 */
export const REGION_GLSL = `
uniform float uWash, uManga, uFrost, uGilt, uEarth, uPx;
vec3 drawn(vec3 c, float pigment){
  float l = dot(c, vec3(.3, .55, .15));
  if (uWash > .01) {
    vec3 w = mix(c*vec3(.8,.93,1.12) + vec3(.03,.05,.08), c*1.05 + .02, smoothstep(.1, .45, l));
    w = mix(vec3(dot(w, vec3(.3,.55,.15))), w, .8) * (.78 + .44*pigment);
    c = mix(c, w, uWash);
  }
  if (uManga > .01) {
    vec2 q = mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/(uPx*5.);
    float d = length(fract(q) - .5), tone = smoothstep(.34, .07, l);
    vec3 m = c*mix(.5, 1.18, smoothstep(.05, .1, l));
    m *= 1. - .6*smoothstep(.05, -.05, d - .6*tone);
    c = mix(c, m, uManga);
  }
  if (uFrost > .01) { // shade turns to blue ice with a crisp edge, light stays white
    float k = smoothstep(.16, .3, l + (pigment-.5)*.1);
    vec3 f = mix(c*vec3(.6,.86,1.32) + vec3(.004,.022,.07), c*vec3(.84,.92,1.02), k);
    f *= 1. - .1*smoothstep(.75, .35, pigment)*k;
    c = mix(c, f, uFrost);
  }
  if (uGilt > .01) { // violet shade, cream light, and a faint pearl sheen between them
    vec3 g = mix(c*vec3(.95,.86,1.18) + vec3(.045,.025,.085), c*vec3(1.09,1.02,.93) + vec3(.02,.014,0.), smoothstep(.14, .5, l));
    g *= 1. + .09*cos(6.283*(l*1.7 + pigment*.8 + vec3(0.,.33,.67)));
    c = mix(c, g, uGilt);
  }
  if (uEarth > .01) { // warm paper, and slanted dry-brush strokes where the sun does not reach
    vec2 q = mat2(.829,-.559,.559,.829)*gl_FragCoord.xy/(uPx*5.5);
    float row = floor(q.y), s = fract(sin(row*91.7)*437.5), len = fract(q.x*.045 + s);
    float stroke = smoothstep(.36, .2, abs(fract(q.y) - .5))*smoothstep(0., .1, len)*smoothstep(1., .72 - s*.3, len);
    vec3 e = mix(c*vec3(1.,.86,.76), c*vec3(1.1,1.02,.88), smoothstep(.08, .36, l));
    e *= (1. - .4*stroke*smoothstep(.24, .06, l))*(.93 + .14*pigment);
    c = mix(c, e, uEarth);
  }
  return c;
}`;
export const useRegion = (shader) => { for (const k of [...STYLE_KEYS, 'uPx']) shader.uniforms[k] = SHARED[k]; };

const ramp = (values, filter) => {
  const t = new THREE.DataTexture(new Uint8Array(values.flatMap((v) => [v, v, v, 255])), values.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = filter;
  t.needsUpdate = true;
  return t;
};
export const TOON_RAMP = ramp([70, 70, 150, 235, 255], THREE.NearestFilter);
export const SOFT_RAMP = ramp([80, 105, 165, 225, 255], THREE.LinearFilter);

function patchToon(shader) {
  useRegion(shader);
  shader.uniforms.uRim = SHARED.uRim;
  shader.uniforms.uGlow = SHARED.uGlow;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlowK;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlowK = aGlow;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGlowK; uniform vec3 uRim; uniform float uGlow;' + REGION_GLSL)
    .replace('#include <opaque_fragment>', `
      float rimK = 1.0 - abs(dot(normalize(vViewPosition), normal));
      outgoingLight += uRim * smoothstep(0.62, 0.72, rimK) * (0.25 + diffuseColor.rgb);
      outgoingLight = drawn(outgoingLight, 0.5);
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * (1.0 + 0.7 * uGlow), clamp(vGlowK, 0.0, 1.0));
      #include <opaque_fragment>`);
}
export function toonMaterial(opts = {}) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON_RAMP, ...opts });
  m.onBeforeCompile = patchToon;
  return m;
}
export function inkMaterial(width = 0.02, color = 0x140b16) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uInk = { value: width };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSN; uniform float uInk;')
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        #ifdef USE_SKINNING
          vec3 inkAt = modelMatrix[3].xyz;
        #elif defined(USE_INSTANCING)
          vec3 inkAt = (modelMatrix * instanceMatrix[3]).xyz;
        #else
          vec3 inkAt = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif
        transformed += aSN * uInk * clamp(distance(cameraPosition, inkAt) * 0.085, 0.45, 4.0);`);
  };
  return m;
}
export const MAT = {
  prop: toonMaterial({ side: THREE.DoubleSide }),
  solid: toonMaterial({ side: THREE.DoubleSide }),
  body: toonMaterial({ side: THREE.DoubleSide }),
  flash: toonMaterial({ side: THREE.DoubleSide, emissive: 0xff5a4a, emissiveIntensity: 0.75 }),
  demonForm: toonMaterial({ side: THREE.DoubleSide, emissive: 0x7a0820, emissiveIntensity: 0.55 }),
  inkBody: inkMaterial(0.016),
  inkSolid: inkMaterial(0.03),
  inkProp: inkMaterial(0.03),
};

// ---- colour helpers (work in linear space through THREE.Color) ----
export function shade(hex, k) { // k<0 darker, k>0 lighter
  const c = new THREE.Color(hex);
  return k < 0 ? c.multiplyScalar(1 + k) : c.lerp(new THREE.Color(0xffffff), k);
}
export const blend = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

// ---- geometry builder ----
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _nm = new THREE.Matrix3();

export class Builder {
  constructor(boneOrigins = null) {
    this.pos = []; this.nor = []; this.col = []; this.glow = []; this.sn = [];
    this.origins = boneOrigins; this.si = []; this.sw = [];
    this.stack = [new THREE.Matrix4()];
  }
  push(x, y, z, ry = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));
    this.stack.push(this.stack.at(-1).clone().multiply(m));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  // o: p position, r euler, s scale, glow, flat, bone, skin(x,y,z,out) in bone-local space, tint(x,y,z)->colour
  add(geo, color, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (o.flat) g.computeVertexNormals();
    const s = o.s === undefined ? 1 : o.s;
    _m.compose(_p.fromArray(o.p || [0, 0, 0]), _q.setFromEuler(_e.set(...(o.r || [0, 0, 0]))), Array.isArray(s) ? _s.fromArray(s) : _s.set(s, s, s));
    if (!this.origins) _m.premultiply(this.stack.at(-1));
    _nm.getNormalMatrix(_m);
    const flip = _m.determinant() < 0;
    const P = g.attributes.position, N = g.attributes.normal, count = P.count, base = this.pos.length / 3;
    const org = this.origins ? this.origins[o.bone || 0] : null;
    const merge = new Map(), out = [0, 0, 0, 0, 0, 0, 0, 0];
    if (!o.tint) _c.set(color);
    for (let k = 0; k < count; k++) {
      const i = flip ? k - (k % 3) + (2 - (k % 3)) : k;
      _v.fromBufferAttribute(P, i).applyMatrix4(_m);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      if (o.tint) _c.set(o.tint(_v.x, _v.y, _v.z, i));
      if (org) {
        if (o.skin) {
          out.fill(0); o.skin(_v.x, _v.y, _v.z, out);
          this.si.push(out[0], out[1], out[2], out[3]); this.sw.push(out[4], out[5], out[6], out[7]);
        } else { this.si.push(o.bone || 0, 0, 0, 0); this.sw.push(1, 0, 0, 0); }
        _v.add(org);
      }
      this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(_c.r, _c.g, _c.b); this.glow.push(o.glow || 0);
      const key = `${Math.round(_v.x * 500)},${Math.round(_v.y * 500)},${Math.round(_v.z * 500)}`;
      let a = merge.get(key);
      if (!a) merge.set(key, (a = [0, 0, 0, []]));
      a[0] += _n.x; a[1] += _n.y; a[2] += _n.z; a[3].push(base + k);
    }
    const ink = o.ink === undefined ? 1 : o.ink;
    for (const a of merge.values()) {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      for (const i of a[3]) { this.sn[i * 3] = (a[0] / l) * ink; this.sn[i * 3 + 1] = (a[1] / l) * ink; this.sn[i * 3 + 2] = (a[2] / l) * ink; }
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    const f = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
    f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('aGlow', this.glow, 1); f('aSN', this.sn, 3);
    if (this.origins) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4)); f('skinWeight', this.sw, 4);
    }
    g.computeBoundingSphere();
    return g;
  }
  get triangles() { return this.pos.length / 9; }
}

// ---- primitives ----
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r = 1, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
export const cyl = (rTop, rBot, h, seg = 8, open = false) => new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open);
export const cone = (r, h, seg = 6) => new THREE.ConeGeometry(r, h, seg);
export const torus = (r, t, seg = 24, tube = 6, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, tube, seg, arc);
export const ring = (a, b, seg = 32) => new THREE.RingGeometry(a, b, seg);
// Tapered limb that starts at the origin and hangs down -y.
export const limb = (r0, r1, len, seg = 8) => new THREE.CylinderGeometry(r0, r1, len, seg, 1).translate(0, -len / 2, 0);
export const lathe = (pts, seg = 14, start = 0, len = Math.PI * 2) =>
  new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg, start, len);
export function rock(r, seed = 1, detail = 0) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = Math.sin(Math.round(x * 97 / r) * 12.9 + Math.round(y * 97 / r) * 78.2 + Math.round(z * 97 / r) * 37.7 + seed * 5.3) * 43758.5;
    const k = 0.78 + (h - Math.floor(h)) * 0.42;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
// Tube through points [x,y,z,radius,(flatten)] with pointed or open ends; used for hair, horns, tails, chains of cloth.
export function strand(pts, radial = 5, up = [1, 0, 0]) {
  const pos = [], idx = [], U = new THREE.Vector3(...up), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(n - 1, i + 1)], p = pts[i];
    t.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize();
    a.copy(U).addScaledVector(t, -U.dot(t));
    if (a.lengthSq() < 1e-4) a.set(0, 0, 1).addScaledVector(t, -t.z);
    a.normalize(); b.crossVectors(t, a);
    const f = p[4] === undefined ? 1 : p[4];
    for (let k = 0; k < radial; k++) {
      const an = (k / radial) * Math.PI * 2, c = Math.cos(an) * p[3], s = Math.sin(an) * p[3] * f;
      pos.push(p[0] + a.x * c + b.x * s, p[1] + a.y * c + b.y * s, p[2] + a.z * c + b.z * s);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < radial; k++) {
    const q = i * radial + k, r = i * radial + ((k + 1) % radial);
    idx.push(q, r, q + radial, r, r + radial, q + radial);
  }
  for (const [i0, flip] of [[0, true], [(n - 1) * radial, false]]) for (let k = 1; k < radial - 1; k++) {
    if (flip) idx.push(i0, i0 + k + 1, i0 + k); else idx.push(i0, i0 + k, i0 + k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// Flat pointed blade along +z, starting at the origin.
export function bladeGeo(len, w, t, tip = 0.18, curve = 0) {
  const secs = [[0, 1], [0.5, 1], [1 - tip, 0.92], [1, 0.02]];
  const pos = [], idx = [];
  for (const [f, k] of secs) {
    const y = curve * f * f * len;
    pos.push(0, y + w * k, f * len, t * k, y, f * len, 0, y - w * k, f * len, -t * k, y, f * len);
  }
  for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
    const q = i * 4 + k, r = i * 4 + ((k + 1) % 4);
    idx.push(q, q + 4, r, r, q + 4, r + 4);
  }
  idx.push(0, 1, 2, 0, 2, 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals();
  return f;
}
// Swept hip roof with upturned corners, centred, eaves at y=0.
export function roofGeo(W, D, H, ridge, lift = 0.9, us = 10, ts = 5) {
  const pos = [], tri = [];
  const face = (fn, flip) => {
    const base = pos.length / 3;
    for (let t = 0; t <= ts; t++) for (let u = 0; u <= us; u++) pos.push(...fn((u / us) * 2 - 1, t / ts));
    for (let t = 0; t < ts; t++) for (let u = 0; u < us; u++) {
      const a = base + t * (us + 1) + u, b = a + 1, c = a + us + 1, d = c + 1;
      if (flip) tri.push(a, b, c, b, d, c); else tri.push(a, c, b, b, c, d);
    }
  };
  const y = (u, t) => H * Math.pow(1 - t, 1.55) + lift * Math.pow(Math.abs(u), 3.5) * t * t;
  const hw = (t) => ridge / 2 + (W / 2 - ridge / 2) * t;
  face((u, t) => [u * hw(t), y(u, t), (D / 2) * t], false);
  face((u, t) => [u * hw(t), y(u, t), (-D / 2) * t], true);
  face((u, t) => [hw(t), y(u, t), (u * D * t) / 2], true);
  face((u, t) => [-hw(t), y(u, t), (u * D * t) / 2], false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(tri);
  const f = g.toNonIndexed(); f.computeVertexNormals();
  return f;
}

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
