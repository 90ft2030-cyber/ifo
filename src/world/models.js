// Characters. Contract: createHero() and createEnemy(modelId, color, scale).
import * as THREE from 'three';
import { SHARED, blend } from './toon.js';
import { B, Humanoid, STANCES } from './rig.js';
import { DETAIL, FIG, dress, faceMaterial, makeAt } from '../art/gamefigure.js';
import { banditBody, demonBody, heroBody } from '../art/figures.js';
import * as N from '../art/figures2.js';
import { Dragon, Quadruped } from './creatures.js';

const cache = new Map(); // geometry is shared by every character with the same model and colour
const asset = (key, make) => { let a = cache.get(key); if (!a) cache.set(key, (a = make())); return a; };

const BODY = {
  hero: () => heroBody({ form: true }), bandit: banditBody, demon: (color) => demonBody(blend(color, '#4a2024', 0.5)),
  elf: N.elfBody, celestial: N.celestialBody, golem: N.golemBody, reaper: N.reaperBody, ruin: N.ruinBody, elder: N.elderBody, master: N.masterBody,
  fox: N.foxBody, beast: N.wolfBody, dragon: N.dragonBody,
};
let low = false;
/** Low quality gets lighter figures. Characters already standing keep theirs. */
export function setModelQuality(quality) { low = quality === 'low'; }
/** A sculpted body: { asset, face, texture }. The last two only for people. */
const body = (kind, color) => asset(`${kind}|${color}|${low}`, () => makeAt(DETAIL[kind][+low], () => BODY[kind](color)));
const isGreen = (hex) => { const c = new THREE.Color(hex); return c.g > c.r * 1.25 && c.g > c.b * 1.15; };
/** 'humanoid' covers bandits and elf warriors: green clothing gets the elf build. */
const kindOf = (id, color) => (BODY[id] ? id : isGreen(color) ? 'elf' : 'bandit');
/** Sculpting takes a moment, so the game does it while the title shows instead of when the first one appears: one by one, with pauses that keep the buttons alive. */
export function warmModels(list) {
  const todo = new Map(list.map(([id, color]) => [`${kindOf(id, color)}|${color}`, [kindOf(id, color), color]])).values();
  const next = () => { const { value, done } = todo.next(); if (done) return; body(...value); setTimeout(next, 220); };
  setTimeout(next, 900);
}

/** Put the painted face on a figure. Returns the call that flushes it when hurt. */
function addFace(h, a) {
  if (!a.face) return () => {};
  const face = new THREE.Mesh(a.face, faceMaterial(a.texture)); face.renderOrder = 2; h.bones[B.head].add(face);
  return (hurt) => face.material.emissive.setHex(hurt > 0.5 ? 0xbf4438 : 0);
}

const auraVS = `varying vec2 vUv; varying float vN; void main(){ vUv = uv; vec3 n = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vN = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix*mv; }`;
const auraFS = `uniform vec3 uColor; uniform float uTime, uK; varying vec2 vUv; varying float vN;
void main(){
  float a = vUv.x*6.2832; float y = vUv.y;
  float f = sin(a*3. + y*7. - uTime*7.)*.5 + sin(a*5. - y*11. - uTime*10.5)*.35 + sin(a*2. + uTime*3.)*.4;
  float flame = smoothstep(.05, .55, (1.-y)*1.15 + f*.42 - .28);
  float core = smoothstep(.45, 1., (1.-y)*1.1 + f*.3 - .1);
  float alpha = flame*(.16 + .5*core)*smoothstep(.0,.35,vN)*smoothstep(0.,.05,y)*uK;
  gl_FragColor = vec4(mix(uColor, vec3(1.), core*.35)*1.3, alpha);
  #include <colorspace_fragment>
}`;

export function createHero() {
  const a = body('hero');
  const h = new Humanoid(a.asset, { scale: 1, style: 'sword', stride: 1, blob: 0.55, flySword: true, wings: 0 });
  const group = h.group, flush = addFace(dress(h), a);

  const auraMat = new THREE.ShaderMaterial({
    vertexShader: auraVS, fragmentShader: auraFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color('#ff9b54') }, uTime: SHARED.uTime, uK: { value: 0 } },
  });
  const aura = new THREE.Mesh(new THREE.LatheGeometry([[0.55, -0.05], [0.78, 0.25], [0.82, 0.8], [0.66, 1.5], [0.4, 2.2], [0.06, 2.9]].map((p) => new THREE.Vector2(...p)), 24), auraMat);
  aura.visible = false; aura.renderOrder = 5; group.add(aura);
  let auraTarget = 0;

  const MAX = 60;
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.026, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false }), MAX);
  const tint = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < MAX; i++) rings.setColorAt(i, tint.set(0xffffff));
  rings.count = 0; rings.visible = false; rings.frustumCulled = false; rings.renderOrder = 6;
  h.bones[B.head].add(rings);

  let demon = false, demonK = 0, t = 0, styled = 'sword';
  return {
    group, height: 1.85, radius: 0.4,
    setAura(hex) { if (hex === null || hex === undefined) auraTarget = 0; else { auraTarget = 1; auraMat.uniforms.uColor.value.set(hex); aura.visible = true; } },
    setRings(list) {
      const n = Math.min(MAX, list ? list.length : 0);
      rings.count = n; rings.visible = n > 0;
      for (let i = 0; i < n; i++) rings.setColorAt(i, tint.set(list[i]));
      rings.instanceColor.needsUpdate = true;
    },
    setStyle(kind) { if (kind === styled) return; styled = kind; Object.assign(h.o, { foreR: 0, foreL: 0, handR: 0, armOut: 0, heavyArm: false }, STANCES[kind] || STANCES.sword); },
    setDemonForm(on) { demon = !!on; h.normalMat = demon ? FIG.form : FIG.body; },
    update(dt, state) {
      t += dt;
      h.o.wings = demonK > 0.02 ? 0.75 : 0;
      h.update(dt, state); flush(state.hurt);
      demonK += ((demon ? 1 : 0) - demonK) * (1 - Math.exp(-dt * 7));
      const k = Math.max(0.0001, demonK);
      h.bones[B.form].scale.setScalar(k); h.bones[B.wL1].scale.setScalar(k); h.bones[B.wR1].scale.setScalar(k);
      const uk = auraMat.uniforms.uK;
      uk.value += (auraTarget - uk.value) * (1 - Math.exp(-dt * 6));
      if (auraTarget === 0 && uk.value < 0.02) aura.visible = false;
      aura.scale.set(1, state.meditating ? 0.8 : 1, 1);
      // ten rings per orbit shell, tilted around the head like the sketch
      for (let i = 0; i < rings.count; i++) {
        const shell = (i / 10) | 0, j = i % 10, r = 0.25 + j * 0.03 + shell * 0.015;
        e.set(Math.PI / 2 + Math.sin(t * 0.9 + j * 0.7 + shell * 2) * (0.16 + j * 0.02), Math.cos(t * 0.7 + j * 0.9 + shell) * (0.14 + j * 0.02), 0);
        m4.compose(p.set(0, 0.2 + shell * 0.055 + Math.sin(t * 1.4 + j) * 0.008, 0), q.setFromEuler(e), sc.set(r, r, 0.6));
        rings.setMatrixAt(i, m4);
      }
      if (rings.count) rings.instanceMatrix.needsUpdate = true;
    },
  };
}

const HUMANOIDS = { // [animation, height, radius]
  bandit: [{ style: 'sword', stride: 1, vanish: true }, 1.85, 0.45],
  elf: [{ style: 'spear', stride: 1.05, vanish: true, foreR: -1.0, handR: -0.95, armOut: -0.06 }, 1.98, 0.45],
  demon: [{ style: 'claw', stride: 1.15, vanish: true, wings: 0.7, hunch: 0.16, armOut: 0.22, blob: 0.75 }, 2.35, 0.65],
  celestial: [{ style: 'spear', stride: 1.2, vanish: true, wings: 1, hover: 0.28, foreR: -1.0, handR: -0.95, armOut: -0.06, blob: 0.7 }, 2.5, 0.6],
  golem: [{ style: 'slam', stride: 0.85, vanish: true, hunch: 0.14, armOut: 0.12, heavyArm: true, blob: 1.3 }, 3.0, 1.15],
  ruin: [{ style: 'claw', stride: 1.15, vanish: true, hover: 0.1, armOut: 0.1, blob: 0.8 }, 2.05, 0.5],
  reaper: [{ style: 'scythe', stride: 1.3, vanish: true, hover: 0.18, hunch: 0.16, foreR: -1.0, handR: -0.85, armOut: 0.12, blob: 1.0 }, 2.75, 0.8],
};

export function createEnemy(modelId, color = '#888888', scale = 1) {
  const kind = kindOf(modelId, color), a = body(kind, color);
  if (kind === 'beast' || kind === 'fox') {
    const c = new Quadruped(a.asset, scale), fox = kind === 'fox';
    return { group: c.group, height: (fox ? 1.6 : 1.2) * scale, radius: (fox ? 0.7 : 0.6) * scale, update: (dt, s) => c.update(dt, s) };
  }
  if (kind === 'dragon') {
    const c = new Dragon(a.asset, scale);
    return { group: c.group, height: 4.2 * scale, radius: 1.5 * scale, update: (dt, s) => c.update(dt, s) };
  }
  const [opts, height, radius] = HUMANOIDS[kind], h = dress(new Humanoid(a.asset, { ...opts, scale })), flush = addFace(h, a);
  return { group: h.group, height: height * scale, radius: radius * scale, update: (dt, s) => { h.update(dt, s); flush(s.hurt); } };
}

export function createNpc(kind) { // 'elder' (village) or 'master' (sect)
  const elder = kind !== 'master', a = body(elder ? 'elder' : 'master');
  const h = dress(new Humanoid(a.asset, { scale: 1, style: 'sword', stride: 1, hunch: elder ? 0.1 : 0, foreR: elder ? -0.95 : 0, handR: elder ? -1.1 : 0, armOut: elder ? 0.02 : 0.04 })), flush = addFace(h, a);
  return { group: h.group, height: 1.8, radius: 0.4, update: (dt, s) => { h.update(dt, s); flush(s.hurt); } };
}
