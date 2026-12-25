import * as THREE from 'three';

const { Vector3, Color } = THREE;
const V = new Vector3(), C = new Color();
const rnd = (a, b) => a + Math.random() * (b - a);

export const glow = (color, opacity = 1, additive = true) => new THREE.MeshBasicMaterial({
  color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
});

const SWEEP_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const trailMat = (color) => new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 }, fade: { value: 1 }, color: { value: new Color(color) } }, vertexShader: SWEEP_VERT,
  fragmentShader: `uniform float k, fade; uniform vec3 color; varying vec2 vUv;
    void main(){ float d = k - vUv.x; if (d < 0.0 || d > 1.05) discard;
      float a = pow(1.0 - d / 1.05, 1.3) * smoothstep(0.0, 0.45, vUv.y) * fade;
      float edge = smoothstep(0.72, 0.95, vUv.y);
      gl_FragColor = vec4(mix(color, vec3(1.0), edge * 0.85), a);
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const warnMat = (color) => new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 }, color: { value: new Color(color) } }, vertexShader: SWEEP_VERT,
  fragmentShader: `uniform float k; uniform vec3 color; varying vec2 vUv;
    void main(){ float edge = max(smoothstep(0.93, 0.98, vUv.x), smoothstep(0.93, 0.98, abs(vUv.y * 2.0 - 1.0)) * step(0.0, vUv.y));
      float fill = step(vUv.x, k), front = smoothstep(0.09, 0.0, abs(vUv.x - k));
      gl_FragColor = vec4(mix(color, vec3(1.0, 0.95, 0.85), max(front * 0.7, edge * 0.55)), max(max(0.2, fill * 0.42), max(edge * 0.95, front * 0.8)));
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
});

export class Fx {
  constructor(g) {
    this.g = g; this.list = []; this.low = g.settings.quality === 'low';
    this.#particles(this.low ? 700 : 1800);
    this.crescent = this.#arcGeo(0.62, 1, 1.25); this.arcs = [0, 1, 2].map(() => this.#arcGeo(1.0, 3.1, 2.1));
  }

  // ---- particles: one Points object, simulated on the CPU
  #particles(n) {
    this.n = n; this.head = 0;
    this.p = Array.from({ length: n }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, g: 0, drag: 0, home: null, r: 1, gr: 1, b: 1 }));
    const geo = this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.aCol = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    this.aSize = new THREE.BufferAttribute(new Float32Array(n), 1);
    geo.setAttribute('position', this.aPos); geo.setAttribute('tint', this.aCol); geo.setAttribute('size', this.aSize);
    const mat = this.pMat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 500 } },
      vertexShader: `attribute vec4 tint; attribute float size; uniform float scale; varying vec4 vT;
        void main(){ vT = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(90.0, size * scale / max(0.4, -p.z)); }`,
      fragmentShader: `varying vec4 vT; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        float core = smoothstep(0.55, 0.15, d), a = max(core, pow(1.0 - d, 2.0) * 0.55) * vT.a;
        gl_FragColor = vec4(mix(vT.rgb, vec3(1.0), core * 0.25), a);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= a; gl_FragColor.a = a * 0.55; }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    this.g.root.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, color, size, life, o) {
    const p = this.p[this.head]; this.head = (this.head + 1) % this.n;
    C.set(color);
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size * 1.55; p.life = p.max = life;
    p.r = C.r; p.gr = C.g; p.b = C.b; p.g = o?.gravity ?? 0; p.drag = o?.drag ?? 1.5; p.home = o?.home ?? null;
  }
  burst(pos, color, n, { speed = 5, size = 0.22, life = 0.6, up = 0, gravity = 0, drag = 2, spread = 0.2, flat = false, home = null } = {}) {
    if (this.low) n = Math.ceil(n * 0.6);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, c = flat ? 0 : rnd(-1, 1), s = Math.sqrt(1 - c * c), v = speed * rnd(0.35, 1);
      this.emit(pos.x + rnd(-spread, spread), pos.y + rnd(-spread, spread), pos.z + rnd(-spread, spread),
        Math.cos(a) * s * v, c * v + up * rnd(0.5, 1), Math.sin(a) * s * v, color, size * rnd(0.6, 1.2), life * rnd(0.6, 1.1), { gravity, drag, home });
    }
  }
  /** Swirl of qi closing on a point (meditation, tornado, implosion). */
  swirl(pos, color, r, h, n = 1, { life = 0.9, spin = 3, up = 1.6, inward = 1, size = 0.18 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, c = Math.cos(a), s = Math.sin(a), q = r * rnd(0.6, 1);
      this.emit(pos.x + c * q, pos.y + Math.random() * h, pos.z + s * q, (-s * spin - c * inward) * q * 0.7, up * rnd(0.6, 1), (c * spin - s * inward) * q * 0.7, color, size * rnd(0.6, 1.2), life, { drag: 0.6 });
    }
  }

  ground(x, z) { return Math.max(0, this.g.world.heightAt(x, z)); }

  // ---- transient meshes
  add(obj, life, step, end) {
    this.g.root.add(obj); const e = { obj, life, t: 0, step, end }; this.list.push(e); step?.(0, 0, obj); return e;
  }
  kill(e) { if (e) e.life = 0; }
  #drop(e) {
    e.obj.removeFromParent();
    e.obj.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material && !o.material.userData?.keep) o.material.dispose(); });
    e.end?.();
  }
  clear() { for (const e of this.list) { e.end = null; this.#drop(e); } this.list.length = 0; for (const p of this.p) p.life = 0; }

  ring(pos, color, r0, r1, life = 0.45, width = 0.18, tilt = 0) {
    const m = new THREE.Mesh(new THREE.RingGeometry(1 - width, 1, 48), glow(color, 0.9));
    m.position.copy(pos); m.rotation.x = -Math.PI / 2 + tilt;
    this.add(m, life, (k) => { const e = 1 - (1 - k) ** 3; m.scale.setScalar(r0 + (r1 - r0) * e); m.material.opacity = 0.9 * (1 - k); });
  }
  sphere(pos, color, r0, r1, life = 0.35, opacity = 0.55) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), glow(color, opacity, false)); m.position.copy(pos);
    this.add(m, life, (k) => { m.scale.setScalar(Math.max(0.01, r0 + (r1 - r0) * (1 - (1 - k) ** 2))); m.material.opacity = opacity * (1 - k); });
  }
  pillar(pos, color, r, h, life = 1.4) {
    const group = new THREE.Group(); group.position.copy(pos);
    for (const [s, o, c] of [[1, 0.2, color], [0.55, 0.32, color], [0.14, 0.7, '#ffffff']]) {
      const geo = new THREE.CylinderGeometry(r * s, r * s * 1.25, h, 28, 1, true); geo.translate(0, h / 2, 0);
      const m = new THREE.Mesh(geo, glow(c, o)); m.userData.o = o; group.add(m);
    }
    this.add(group, life, (k) => {
      const w = k < 0.12 ? k / 0.12 : 1 - ((k - 0.12) / 0.88) ** 2;
      group.scale.set(Math.max(0.01, w), Math.min(1, k * 9) + 0.01, Math.max(0.01, w));
      for (const m of group.children) m.material.opacity = m.userData.o * Math.min(1, (1 - k) * 2);
    });
  }
  #arcGeo(r0, r1, half) {
    const n = 40, pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) { const t = i / n, a = (t * 2 - 1) * half; for (const [r, v] of [[r0, 0], [r1, 1]]) { pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); uv.push(t, v); } if (i < n) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setIndex(idx);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.userData.keep = true; return geo;
  }
  /** Sword trail that sweeps with the swing and follows its owner. */
  slash(owner, combo, color, dur, scale = 1) {
    const g = new THREE.Group(), m = new THREE.Mesh(this.arcs[0], trailMat(color)); g.add(m); m.frustumCulled = false;
    m.rotation.set(0, 0, combo === 0 ? 0.42 : combo === 1 ? Math.PI - 0.36 : -Math.PI / 2 + 0.12);
    g.scale.setScalar(scale * (combo === 2 ? 1.15 : 1));
    this.add(g, dur, (k) => {
      g.position.copy(owner.pos); g.position.y += owner.flying ? 1.6 : 1.15; g.rotation.y = owner.yaw;
      m.material.uniforms.k.value = Math.min(2.05, k * 2.5); m.material.uniforms.fade.value = 1 - Math.max(0, k - 0.6) / 0.4;
    });
  }

  // ---- telegraphs: drawn on the ground, filling from the inside out
  #polar(cx, cz, r0, r1, a0, a1) {
    const rn = Math.max(4, Math.min(12, Math.round((r1 - r0) / 1.2))), an = Math.max(10, Math.round((a1 - a0) / 6.283 * 48)), full = a1 - a0 > 6.2;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= rn; i++) for (let j = 0; j <= an; j++) {
      const r = r0 + (r1 - r0) * i / rn, a = a0 + (a1 - a0) * j / an, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      pos.push(x, this.g.solids.world.heightAt(x, z) + 0.16, z); uv.push(i / rn, full ? 0.5 : j / an);
      if (i < rn && j < an) { const q = i * (an + 1) + j; idx.push(q, q + an + 1, q + 1, q + 1, q + an + 1, q + an + 2); }
    }
    return this.#geo(pos, uv, idx);
  }
  #strip(x, z, yaw, len, hw) {
    const n = Math.max(6, Math.round(len / 1.5)), pos = [], uv = [], idx = [], s = Math.sin(yaw), c = Math.cos(yaw);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= 4; j++) {
      const l = len * i / n, w = hw * (j / 2 - 1), px = x + s * l + c * w, pz = z + c * l - s * w;
      pos.push(px, this.g.solids.world.heightAt(px, pz) + 0.16, pz); uv.push(i / n, j / 4);
      if (i < n && j < 4) { const q = i * 5 + j; idx.push(q, q + 5, q + 1, q + 1, q + 5, q + 6); }
    }
    return this.#geo(pos, uv, idx);
  }
  #geo(pos, uv, idx) {
    const geo = new THREE.BufferGeometry(); geo.setIndex(idx);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return geo;
  }
  telegraph(h, color) {
    const geo = h.shape === 'line' ? this.#strip(h.x, h.z, h.yaw, h.len, h.hw)
      : h.shape === 'cone' ? this.#polar(h.x, h.z, 0.4, h.r, h.yaw - h.half, h.yaw + h.half)
        : this.#polar(h.x, h.z, h.r0 || 0, h.r, 0, Math.PI * 2);
    const m = new THREE.Mesh(geo, warnMat(color)); m.renderOrder = 2; m.frustumCulled = false; this.g.root.add(m);
    return { set: (k) => { m.material.uniforms.k.value = k; }, end: () => { m.removeFromParent(); geo.dispose(); m.material.dispose(); } };
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]; e.t += dt;
      if (e.t >= e.life) { this.list.splice(i, 1); this.#drop(e); } else e.step?.(e.t / e.life, dt, e.obj);
    }
    const P = this.aPos.array, T = this.aCol.array, S = this.aSize.array, pl = this.g.player;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      if (p.life <= 0) { S[i] = 0; T[i * 4 + 3] = 0; continue; }
      p.life -= dt;
      if (p.home) {
        const age = p.max - p.life;
        if (age > 0.35) {
          V.set(pl.pos.x - p.x, pl.pos.y + 1.1 - p.y, pl.pos.z - p.z); const d = V.length();
          if (d < 0.7) p.life = 0;
          V.multiplyScalar(Math.min(60, 16 + age * 30) / Math.max(0.1, d));
          const k = Math.min(1, dt * 9); p.vx += (V.x - p.vx) * k; p.vy += (V.y - p.vy) * k; p.vz += (V.z - p.vz) * k;
        }
      } else { const q = Math.exp(-p.drag * dt); p.vx *= q; p.vy = p.vy * q - p.g * dt; p.vz *= q; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = Math.max(0, p.life / p.max);
      P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z;
      T[i * 4] = p.r; T[i * 4 + 1] = p.gr; T[i * 4 + 2] = p.b; T[i * 4 + 3] = Math.min(1, k * 2.2); S[i] = p.size * (0.4 + 0.6 * k);
    }
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true;
  }
}
