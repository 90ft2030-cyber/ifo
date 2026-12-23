// Characters. Contract: createHero() and createEnemy(modelId, color, scale).
import * as THREE from 'three';
import { SHARED, blend } from './toon.js';
import { B, Humanoid } from './rig.js';
import * as C from './costumes.js';
import { BANDIT_DETAIL, DEMON_DETAIL, FIG, HERO_DETAIL, dress, faceMaterial, makeAt } from '../art/gamefigure.js';
import { banditBody, demonBody, heroBody } from '../art/figures.js';
import { Dragon, Quadruped, dragon, quadruped } from './creatures.js';

const cache = new Map(); // geometry is shared by every character with the same model and colour
const asset = (key, make) => { let a = cache.get(key); if (!a) cache.set(key, (a = make())); return a; };

let low = false;
/** Low quality gets lighter figures. Characters already standing keep theirs. */
export function setModelQuality(quality) { low = quality === 'low'; }
const newDemon = (color) => asset(`demon|${color}|${low}`, () => makeAt(DEMON_DETAIL[+low], () => demonBody(blend(color, '#4a2024', 0.5))).asset);
const newBandit = (color) => asset(`bandit|${color}|${low}`, () => makeAt(BANDIT_DETAIL[+low], () => banditBody(color)));
const addFace = (h, a) => { const face = new THREE.Mesh(a.face, faceMaterial(a.texture)); face.renderOrder = 2; h.bones[B.head].add(face); return face; };
/** Sculpting takes a moment, so the game does it while the title shows instead of when the first one appears. */
export const warmModels = (list) => { let wait = 600; for (const [id, color] of list) { const make = id === 'demon' ? newDemon : id === 'humanoid' && !isGreen(color) ? newBandit : null; if (make) setTimeout(() => make(color), (wait += 400)); } };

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
  const a = asset(`hero|${low}`, () => makeAt(HERO_DETAIL[+low], () => heroBody({ form: true })));
  const h = new Humanoid(a.asset, { scale: 1, style: 'sword', stride: 1, blob: 0.55, flySword: true, wings: 0 });
  const group = h.group, face = addFace(dress(h), a);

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

  let demon = false, demonK = 0, t = 0;
  return {
    group, height: 1.85, radius: 0.4,
    setAura(hex) { if (hex === null || hex === undefined) auraTarget = 0; else { auraTarget = 1; auraMat.uniforms.uColor.value.set(hex); aura.visible = true; } },
    setRings(list) {
      const n = Math.min(MAX, list ? list.length : 0);
      rings.count = n; rings.visible = n > 0;
      for (let i = 0; i < n; i++) rings.setColorAt(i, tint.set(list[i]));
      rings.instanceColor.needsUpdate = true;
    },
    setDemonForm(on) { demon = !!on; h.normalMat = demon ? FIG.form : FIG.body; },
    update(dt, state) {
      t += dt;
      h.o.wings = demonK > 0.02 ? 0.75 : 0;
      h.update(dt, state); face.material.emissive.setHex(state.hurt > 0.5 ? 0xbf4438 : 0);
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

const isGreen = (hex) => { const c = new THREE.Color(hex); return c.g > c.r * 1.25 && c.g > c.b * 1.15; };
const HUMANOIDS = {
  bandit: [C.bandit, { style: 'sword', stride: 1, vanish: true }, 1.85, 0.45],
  elf: [C.elf, { style: 'spear', stride: 1.05, vanish: true, foreR: -1.0, handR: -0.75, armOut: 0.05 }, 1.98, 0.45],
  demon: [C.demon, { style: 'claw', stride: 1.15, vanish: true, wings: 0.7, hunch: 0.16, armOut: 0.22, blob: 0.75 }, 2.35, 0.65],
  celestial: [C.celestial, { style: 'spear', stride: 1.2, vanish: true, wings: 1, hover: 0.28, foreR: -1.0, handR: -0.75, armOut: 0.18, blob: 0.7 }, 2.5, 0.6],
  golem: [C.golem, { style: 'slam', stride: 0.85, vanish: true, hunch: 0.14, armOut: 0.12, heavyArm: true, blob: 1.3 }, 3.0, 1.15],
  reaper: [C.reaper, { style: 'scythe', stride: 1.3, vanish: true, hover: 0.18, hunch: 0.16, foreR: -1.0, handR: -0.85, armOut: 0.3, blob: 1.0 }, 2.75, 0.8],
};

export function createEnemy(modelId, color = '#888888', scale = 1) {
  const key = `${modelId}|${color}`;
  if (modelId === 'beast' || modelId === 'fox') {
    const c = new Quadruped(asset(key, () => quadruped(modelId, color)), scale);
    return { group: c.group, height: (modelId === 'fox' ? 1.6 : 1.2) * scale, radius: (modelId === 'fox' ? 0.7 : 0.6) * scale, update: (dt, s) => c.update(dt, s) };
  }
  if (modelId === 'dragon') {
    const c = new Dragon(asset(key, () => dragon(color)), scale);
    return { group: c.group, height: 4.2 * scale, radius: 1.5 * scale, update: (dt, s) => c.update(dt, s) };
  }
  // 'humanoid' covers bandits and elf warriors: green clothing gets the elf build
  const kind = modelId === 'humanoid' || !HUMANOIDS[modelId] ? (isGreen(color) ? 'elf' : 'bandit') : modelId, [make, opts, height, radius] = HUMANOIDS[kind];
  const human = kind === 'bandit' ? newBandit(color) : null, h = new Humanoid(human ? human.asset : kind === 'demon' ? newDemon(color) : asset(key, () => make(color)), { ...opts, scale });
  if (human || kind === 'demon') dress(h); const face = human && addFace(h, human);
  if (face) return { group: h.group, height: height * scale, radius: radius * scale, update: (dt, s) => { h.update(dt, s); face.material.emissive.setHex(s.hurt > 0.5 ? 0xbf4438 : 0); } };
  return { group: h.group, height: height * scale, radius: radius * scale, update: (dt, s) => h.update(dt, s) };
}

export function createNpc(kind) { // 'elder' (village) or 'master' (sect)
  const elder = kind !== 'master';
  const h = new Humanoid(asset(kind, elder ? C.elder : C.master), { scale: 1, style: 'sword', stride: 1, foreR: elder ? -0.95 : 0, handR: elder ? 0.42 : 0, armOut: elder ? 0.12 : 0 });
  return { group: h.group, height: 1.8, radius: 0.4, update: (dt, s) => h.update(dt, s) };
}
