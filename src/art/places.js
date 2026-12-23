// The two places of the art scene: sect mountains (x < 0) and demon land (x > 0), on one ground.
import * as THREE from 'three';
import { Builder, ball, box, cyl, cone, inkMaterial, lathe, mulberry, rock, roofGeo, shade, strand, torus } from '../world/toon.js';
import { NOISE, U, artMaterial } from './style.js';
import { lock, sheet } from './sculpt.js';

const { sin, cos, PI, hypot, abs, max, min } = Math;
const smooth = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const s = sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = smooth(0, 1, x - i), g = smooth(0, 1, z - j), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g; };
/** Ground height: a level strip to walk on, hills behind it and a drop in front. */
export function groundAt(x, z) {
  const off = max(0, abs(z + 1) - 8), hills = (vn(x * 0.05, z * 0.05) * 7 + vn(x * 0.16, z * 0.16) * 1.6 - 2.6) * smooth(0, 24, off);
  const back = smooth(-26, -64, z) * 7, spur = smooth(8, 50, x) * smooth(4, 16, off) * abs(vn(x * 0.3, z * 0.3) - 0.5) * 3.4;
  return hills + back + spur - smooth(18, 60, z) * 5 + (vn(x * 0.4, z * 0.4) - 0.5) * 0.1;
}

export function sky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTime: U.uTime, uW: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform float uTime, uW; ${NOISE}
      float peaks(float a, float s, float seed){ // tall stone pillars, painted
        float x = a*s + seed, n = fbm(vec2(x, seed)); float p = pow(abs(sin(x*1.7 + n*3.)), .55)*.6 + fbm(vec2(x*2.6, seed+4.))*.7; return p; }
      float crags(float a, float s, float seed){ float x = a*s + seed, i = floor(x), f = fract(x), h = 0.; for(int k=-1;k<=1;k++){ float c = i + float(k), t = h21(vec2(c, seed)); h = max(h, (.35+.75*t)*(1. - abs(f - float(k) - .3 - .4*h21(vec2(seed, c)))*(1.3 + t))); } return h*(.8 + .35*vn(vec2(x*5., seed))) + .16*abs(fbm(vec2(x*7., seed+2.))-.5) + .05*vn(vec2(x*26., seed)); }
      vec3 ink(vec3 d, float a){
        vec3 col = mix(vec3(.93,.94,.92), vec3(.66,.77,.82), smoothstep(.0,.75,d.y));
        float cl = fbm(vec2(a*2.2 + uTime*.004, d.y*7.)); col = mix(col, vec3(.99,.985,.96), smoothstep(.45,.75,cl)*.85);
        vec3 sunD = normalize(vec3(-.42,.36,-.83)); float s = distance(d, sunD); col = mix(col, vec3(.96,.72,.6), smoothstep(.075,.066,s)*.75);
        for(int i=0;i<4;i++){ float k = float(i), y0 = .25 - k*.052, h = y0*(.35 + .95*peaks(a, 3.2 + k*1.5, 3.1 + k*7.7)) - .045*k*.3;
          float e = h - d.y + (fbm(vec2(a*60., d.y*40.))-.5)*.008; float in_ = smoothstep(0., .004, e);
          float depth_ = e/max(y0,.05); vec3 tone = mix(vec3(.62,.71,.76), vec3(.2,.29,.33), k/3.);
          float cun = fbm(vec2(a*(70.+k*30.), d.y*9.)); tone = mix(tone, tone*.55, smoothstep(.5,.72,cun)*.7*(.4+.2*k));
          float fade = smoothstep(.95, .1, depth_)*(.5 + .16*k); col = mix(col, tone, in_*fade);
          col = mix(col, tone*.5, smoothstep(.0,.0025,e)*smoothstep(.011,.003,e)*(.35+.15*k)); }
        return mix(col, vec3(.935,.945,.93), smoothstep(.09,-.03,d.y)); }
      vec3 manga(vec3 d, float a){
        vec3 col = mix(vec3(.9,.13,.05), vec3(.1,.004,.02), smoothstep(-.02,.5,d.y));
        vec3 sunD = normalize(vec3(.5,.3,-.82)); float s = distance(d, sunD); col += vec3(1.,.3,.08)*exp(-s*5.)*.55; col = mix(col, vec3(1.,.8,.55), smoothstep(.17,.165,s));
        float n = fbm(vec2(a*2.6 - uTime*.012, d.y*8. + 3.)), n2 = fbm(vec2(a*5.5 - uTime*.02, d.y*17.)); float cl = smoothstep(.5,.53, n + .3*(n2-.5)); // flat black clouds with a burning lip
        float lip = smoothstep(.46,.5, n + .3*(n2-.5)) - cl; col = mix(col, vec3(.03,.0,.012), cl*smoothstep(.03,.16,d.y)); col += lip*vec3(.9,.2,.04)*smoothstep(.03,.2,d.y)*.8;
        for(int i=0;i<3;i++){ float k = float(i), h = .2 - k*.045; h *= .3 + 1.15*crags(a, 4.5 + k*3., 2.3 + k*5.); float e = h - d.y; vec3 t = mix(vec3(.3,.018,.02)*(.55+.9*smoothstep(.42,.6,fbm(vec2(a*38., d.y*13.+k)))) , vec3(.02,.0,.008), k*.5 + .1); col = mix(col, t, smoothstep(0.,.002,e)); col += vec3(1.,.25,.05)*smoothstep(.0,.0015,e)*smoothstep(.005,.002,e)*.7*(1.-k*.3);
          float lava = smoothstep(.045,.0, abs(fract(a*2.3 + k*.37 + .02*sin(d.y*90.)) - .5)*.8 - .012*(h-d.y)/.1) ; if(i==1) col += vec3(1.4,.35,.05)*lava*smoothstep(.0,.03,e)*.5; }
        return mix(col, vec3(.36,.03,.03), smoothstep(.05,-.04,d.y)); }
      void main(){ vec3 d = normalize(vD); float a = atan(d.x, -d.z); float w = smoothstep(.2,.8, uW + d.x*.55*(1.-abs(uW*2.-1.)) + (fbm(d.xy*3.)-.5)*.25*(1.-abs(uW*2.-1.)));
        vec3 c = w < .001 ? ink(d,a) : w > .999 ? manga(d,a) : mix(ink(d,a), manga(d,a), w); gl_FragColor = vec4(c, 1.); }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

function ground() {
  const g = new THREE.PlaneGeometry(260, 170, 300, 196).rotateX(-PI / 2).translate(0, 0, -20), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundAt(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const body = /* glsl */`{
    vec2 q = wp.xz; float n = fbm(q*.35), n2 = fbm(q*1.7), slope = 1.-N.y, off = abs(q.y + .2*sin(q.x*.13)*3.);
    // sect: grass washes, worn stone path
    vec3 A = mix(vec3(.24,.42,.2), vec3(.55,.62,.3), smoothstep(.3,.75,n)); A = mix(A, vec3(.42,.44,.38), smoothstep(.12,.3,slope + (n2-.5)*.12));
    vec2 c = q*vec2(.62,.75); c.x += .5*step(1., mod(c.y,2.)); vec2 ce = abs(fract(c)-.5); float seam = smoothstep(.44,.485, max(ce.x,ce.y) + (n2-.5)*.05), id = h21(floor(c));
    vec3 slab = mix(vec3(.66,.64,.58), vec3(.5,.5,.48), id)*(.82+.36*n2); slab = mix(slab, vec3(.2,.22,.2), seam*.75); slab = mix(slab, vec3(.34,.46,.24), smoothstep(.62,.8,fbm(q*.8+7.))*.7);
    float path = smoothstep(2.9,2.4, off + (n2-.5)*1.3); A = mix(A, slab, path);
    // demon land: black basalt plates, lava in the cracks
    float cr = cracks(q*.42 + (n-.5)*.7), fine = cracks(q*1.5); vec3 Bc = mix(vec3(.09,.06,.075), vec3(.24,.15,.16), n2); Bc *= .55+.45*smoothstep(.0,.05,fine); Bc = mix(Bc, vec3(.2,.13,.13), path*.35)*.62;
    float hot = smoothstep(.42,.62, fbm(q*.09+5.)) * mix(1., .25, path); float lava = smoothstep(.05+.05*hot, .0, cr)*hot*w;
    base = mix(A, Bc, w); emit += lava*vec3(3.,.72,.09)*(.75+.3*sin(uTime*1.3+q.x*.6+q.y)); emit += vec3(.42,.04,.01)*smoothstep(.16,.0,cr)*hot*w*.5;
  }`;
  const m = new THREE.Mesh(g, artMaterial({ glow: false, side: THREE.FrontSide, body })); m.material.vertexColors = false; m.receiveShadow = true; return m;
}

const STONE = /* glsl */`{ float a = atan(bind.x, bind.z), st = fbm(vec2(a*7. + wp.x*.25, wp.y*.16)), st2 = fbm(vec2(a*19., wp.y*.45+9.)); base *= .72 + .5*st; base = mix(base, base*.42, smoothstep(.52,.66,st2)*(1.-w)*.75); base = mix(base, vec3(.3,.42,.22)*(.8+.4*st2), smoothstep(.5,.75,N.y+(st-.5)*.5)*(1.-w)); }`;
const mats = {};
const solid = () => (mats.solid ||= artMaterial({}));
const stone = () => (mats.stone ||= artMaterial({ body: STONE }));
const ink = (w) => (mats[`ink${w}`] ||= inkMaterial(w, 0x171218));
function show(root, b, { mat = solid(), line = 0.03, at = [0, 0, 0], ry = 0, s = 1, shadow = true } = {}) {
  const g = b.build ? b.build() : b, m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; const G = new THREE.Group(); G.add(m); if (line) G.add(new THREE.Mesh(g, ink(line))); G.position.set(...at); G.rotation.y = ry; G.scale.setScalar(s); root.add(G); return G;
}
function many(root, g, mat, list, { line = 0, shadow = false } = {}) {
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const mesh = new THREE.InstancedMesh(g, mat, list.length); list.forEach(([x, y, z, ry, s, sy = s, rx = 0], i) => mesh.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, 0)), new THREE.Vector3(s, sy, s)))); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh);
  if (line) { const k = new THREE.InstancedMesh(g, ink(line), list.length); k.instanceMatrix = mesh.instanceMatrix; k.frustumCulled = false; root.add(k); } return mesh;
}

// ------------------------------------------------------------------ sect mountains
function pavilion() {
  const b = new Builder(), RED = '#a63a28', TILE = '#2f4a5e', GOLD = '#d9a441', W = '#e9dfca';
  for (let i = 0; i < 3; i++) b.add(box(13 - i * 0.9, 0.34, 10 - i * 0.9), '#b9b4a6', { p: [0, 0.17 + i * 0.34, 0] });
  for (let i = 0; i < 4; i++) b.add(box(4, 0.26, 0.5), '#cbc5b6', { p: [0, 0.13 + (3 - i) * 0.25, 5.2 + i * 0.5] });
  for (const x of [-4.6, -1.7, 1.7, 4.6]) for (const z of [-3.2, 3.2]) { b.add(cyl(0.24, 0.27, 4, 14), RED, { p: [x, 3, z] }); b.add(cyl(0.36, 0.4, 0.3, 14), '#8f8a80', { p: [x, 1.15, z] }); b.add(box(0.9, 0.24, 0.9), GOLD, { p: [x, 4.9, z] }); b.add(box(1.5, 0.2, 0.34), '#2f6a63', { p: [x, 5.1, z] }); }
  b.add(box(9.2, 3.6, 0.2), W, { p: [0, 2.9, -3.1] }); for (const s of [1, -1]) b.add(box(0.2, 3.6, 6.2), W, { p: [s * 4.6, 2.9, 0] });
  for (const x of [-3.15, 0, 3.15]) { b.add(box(2.5, 3.1, 0.12), '#6b2a1e', { p: [x, 2.6, 1.9] }); for (let i = -2; i <= 2; i++) { b.add(box(0.07, 2.9, 0.08), '#e8c98e', { p: [x + i * 0.45, 2.6, 1.99] }); b.add(box(2.3, 0.07, 0.08), '#e8c98e', { p: [x, 2.6 + i * 0.6, 1.99] }); } }
  b.add(box(10, 0.42, 0.34), RED, { p: [0, 4.6, 3.2] }); b.add(box(10, 0.14, 0.36), GOLD, { p: [0, 4.34, 3.2] }); b.add(box(3, 0.9, 0.16), '#1f2f3a', { p: [0, 4.75, 3.5], r: [0.18, 0, 0] });
  const roof = (y, w, d, h, r) => { b.add(roofGeo(w, d, h, r, 1.3, 22, 9), TILE, { p: [0, y, 0] }); b.add(roofGeo(w * 0.965, d * 0.965, h * 0.2, r, 1.15, 22, 3), '#7a3224', { p: [0, y - 0.16, 0] }); for (let i = -Math.floor(w / 0.72 / 2) + 1; i < w / 0.72 / 2; i++) for (const s of [1, -1]) { const x = i * 0.72, pts = []; for (let k = 0; k <= 7; k++) { const t = k / 7, hw = r / 2 + (w / 2 - r / 2) * t; if (abs(x) > hw) continue; pts.push([x, y + 0.03 + h * (1 - t) ** 1.55 + 1.3 * (abs(x) / hw) ** 3.5 * t * t, s * (d / 2) * t, 0.075]); } if (pts.length > 1) b.add(strand(pts, 5), shade(TILE, 0.08), { ink: 0 }); } b.add(cyl(0.16, 0.16, r + 0.5, 8), '#22333f', { p: [0, y + h + 0.05, 0], r: [0, 0, PI / 2] }); for (const s of [1, -1]) b.add(lock([[s * (r / 2 + 0.1), y + h, 0], [s * (r / 2 + 0.5), y + h + 0.3, 0], [s * (r / 2 + 0.35), y + h + 0.95, 0]], 0.2, { thin: 0.6, seg: 8 }), GOLD); };
  roof(5.35, 14.4, 11, 2.1, 7.4); b.add(box(7.4, 1.5, 4.6), W, { p: [0, 7.7, 0] }); for (let i = -3; i <= 3; i++) for (const s of [1, -1]) b.add(box(0.2, 1.5, 0.14), RED, { p: [i * 1.15, 7.7, s * 2.35] }); roof(8.4, 10, 7.2, 2.3, 4.6);
  for (const x of [-5.6, 5.6]) lantern(b, x, 4.6, 4.7);
  return b;
}
function lantern(b, x, y, z, k = 1) { b.add(cyl(0.012, 0.012, 0.6 * k, 4), '#33211a', { p: [x, y + 0.6 * k, z], ink: 0 }); b.add(ball(0.32 * k, 14, 10), '#ff6a3a', { p: [x, y, z], s: [1, 1.15, 1], glow: 0.75 }); for (const s of [1, -1]) b.add(cyl(0.15 * k, 0.15 * k, 0.08 * k, 10), '#d9a441', { p: [x, y + s * 0.37 * k, z] }); b.add(cyl(0.02 * k, 0.05 * k, 0.4 * k, 6), '#d8452a', { p: [x, y - 0.6 * k, z] }); }
function karst(r, h, seed, seg = 40, rows = 26) {
  return sheet((u, v) => { const a = u * 2 * PI, y = v * h, ca = cos(a), sa = sin(a), n = vn(ca * 1.7 + seed, sa * 1.7 + seed + v * 0.8), n2 = vn(ca * 6 + seed * 3, sa * 6 + v * 2.4), n3 = abs(vn(ca * 11 + seed, sa * 11 + 40) - 0.5), step_ = 0.08 * sin(v * 19 + n * 6); const k = r * ((0.72 + n * 0.55 + (n2 - 0.5) * 0.3 - n3 * 0.28 + step_ * 0.6) * (1.15 - 0.42 * v ** 0.8) * (v > 0.94 ? max(0, (1 - v) / 0.06) ** 0.5 : 1)); return [sa * k, y + (v > 0.9 ? n2 * r * 0.3 : 0), ca * k]; }, seg, rows);
}
function pine(seed, k = 1) {
  const R = mulberry(seed), b = new Builder(), h = 3.4 * k, bend = (R() - 0.5) * 2.4 * k;
  b.add(strand([[0, -0.3, 0, 0.24 * k], [bend * 0.3, h * 0.35, 0.1, 0.18 * k], [bend * 0.5, h * 0.7, 0, 0.13 * k], [bend, h, 0.1, 0.06 * k]], 8), '#5b4336');
  for (let i = 0; i < 6; i++) { const t = 0.45 + i * 0.115, a = i * 2.3 + R(), L = (1.7 - i * 0.2) * k, x = bend * (t < 0.7 ? t * 0.7 : 0.5 + (t - 0.7) * 1.7), y = h * t; b.add(strand([[x, y, 0, 0.07 * k], [x + sin(a) * L * 0.6, y + 0.1, cos(a) * L * 0.6, 0.03 * k]], 5), '#5b4336'); const c = new THREE.SphereGeometry(1, 18, 9), p = c.attributes.position; for (let j = 0; j < p.count; j++) { const an = Math.atan2(p.getX(j), p.getZ(j)), q = 1 + 0.16 * sin(an * 7 + i) + 0.09 * sin(an * 15); p.setXYZ(j, p.getX(j) * q, max(-0.25, p.getY(j)) + 0.1 * sin(an * 9), p.getZ(j) * q); } c.computeVertexNormals(); for (const [dy, s, col] of [[0, 1, '#2c5140'], [0.2, 0.66, '#47705a']]) b.add(c, col, { p: [x + sin(a) * L * 0.72, y + 0.12 + dy * k, cos(a) * L * 0.72], s: [L * 0.8 * s, 0.32 * k * s, L * 0.68 * s] }); }
  return b;
}
function bamboo(seed) {
  const R = mulberry(seed), b = new Builder(), h = 9 + R() * 2, lean = 0.9, at = (t) => [lean * t * t, h * t, 0.2 * sin(t * 2)];
  for (let i = 0; i < 13; i++) { const a = at(i / 13), c = at((i + 0.965) / 13), r = 0.085 * (1 - i / 17); b.add(strand([[...a, r], [...c, r * 0.97]], 8), i % 2 ? '#7d9a58' : '#8caa62'); b.add(torus(r * 1.05, 0.014, 8, 4), '#54703c', { p: a, r: [PI / 2, 0, 0], ink: 0 }); }
  for (let i = 0; i < 58; i++) { const t = 0.42 + R() * 0.6, c = at(min(1, t)), a = R() * 2 * PI, L = 0.5 + R() * 0.7; b.add(lock([[c[0] + sin(a) * L * 0.55, c[1] + 0.12, c[2] + cos(a) * L * 0.55], [c[0] + sin(a) * (L * 0.55 + 0.32), c[1] + 0.02, c[2] + cos(a) * (L * 0.55 + 0.32)], [c[0] + sin(a) * (L * 0.55 + 0.6), c[1] - 0.34, c[2] + cos(a) * (L * 0.55 + 0.6)]], 0.062, { thin: 0.1, seg: 5, radial: 4, root: 0.2, fat: 0.4, out: [0, 1, 0] }), R() < 0.5 ? '#5f8a47' : '#86a858', { ink: 0 }); }
  return b;
}
function waterfall(root) {
  const g = sheet((u, v) => [(u - 0.5) * (4.4 + v * 2), 27 - v * 27, 0.9 * v ** 0.4 + 0.25 * cos((u - 0.5) * 6)], 12, 30);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform float uTime; ${NOISE} void main(){ float y = vP.y/27., n = fbm(vec2(vP.x*2.6, vP.y*.16 + uTime*1.7)), s = fbm(vec2(vP.x*7., vP.y*.4 + uTime*3.1)); vec3 c = mix(vec3(.62,.78,.82), vec3(1.), smoothstep(.35,.6,n*.6+s*.4)); float e = abs(vP.x)/(2.2 + (1.-y)); gl_FragColor = vec4(c, smoothstep(1.,.75,e + (n-.5)*.5)*.95); }` });
  const w = new THREE.Mesh(g, m); w.position.set(-86, 0.2, -37.5); w.rotation.y = 0.3; w.renderOrder = 3; root.add(w);
}
function puffs(root) { // mist at the waterfall foot and between the peaks
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c), out = []; for (const [px, py, pz, s, o, col] of [[-86, 2, -34, 17, 0.9], [-80, 1.2, -31, 13, 0.7], [-62, 5, -52, 34, 0.75], [-100, 7, -52, 40, 0.8], [-34, 4, -50, 30, 0.7], [-10, 2.6, -40, 26, 0.5], [-70, 1, 26, 24, 0.55], [-40, -1, 34, 28, 0.6], [20, 3, -50, 30, 0.55, '#5a0c10'], [52, 5, -58, 40, 0.6, '#7a140e'], [92, 4, -46, 34, 0.55, '#5a0c10']]) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: col || '#f3f5f2', transparent: true, opacity: o, depthWrite: false })); p.scale.set(s * 1.9, s * 0.62, 1); p.position.set(px, py, pz); p.userData.x = px; p.renderOrder = 4; root.add(p); out.push(p); } return out;
}

// ------------------------------------------------------------------ demon land
function spike(seed) { const R = mulberry(seed), b = new Builder(); for (let i = 0; i < 6; i++) { const a = R() * 6.3, d = i ? 0.5 + R() * 0.9 : 0, h = i ? 1.2 + R() * 2 : 4.6, g = cone(0.42 + h * 0.09, h, 5), p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setX(j, p.getX(j) + (p.getY(j) / h + 0.5) ** 2 * 0.5); b.add(g, i % 2 ? '#1b1319' : '#2a1c22', { flat: true, p: [sin(a) * d, h / 2 - 0.35, cos(a) * d], r: [cos(a) * d * 0.24, a, -sin(a) * d * 0.24], tint: (x, y) => (y > h * 0.72 ? '#5a1a1c' : i % 2 ? '#1b1319' : '#2a1c22') }); } return b; }
function burnt(seed) {
  const R = mulberry(seed), b = new Builder(); const grow = (p, d, r, L, n) => { const pts = [[...p, r]], q = [...p]; for (let i = 1; i <= 4; i++) { for (let k = 0; k < 3; k++) { d[k] += (R() - 0.5) * 0.55; } d[1] = max(d[1], -0.15); const l = hypot(...d); for (let k = 0; k < 3; k++) q[k] += (d[k] / l) * L / 4; pts.push([...q, max(0.008, r * (1 - i * 0.17 * (n ? 1 : 1.4)))]); if (n && i > 1) { const a = R() * 6.3; grow([...q], [d[0] / l + sin(a) * 1.1, d[1] / l * 0.6 + 0.3, d[2] / l + cos(a) * 1.1], r * (0.62 - i * 0.07), L * 0.68, n - 1); } } b.add(strand(pts, n > 1 ? 9 : 5), '#171014', { ink: n ? 0.8 : 0.3 }); };
  grow([0, -0.3, 0], [0.12, 1, 0], 0.34, 4.6, 3); for (let i = 0; i < 6; i++) { const a = i * 1.05; b.add(lock([[0, 0.55, 0], [sin(a) * 0.5, 0.14, cos(a) * 0.5], [sin(a) * 1.3, -0.12, cos(a) * 1.3]], 0.17, { thin: 0.8, seg: 7, fat: 0.05, root: 0.9 }), '#171014'); } return b;
}
const EMBER = /* glsl */`{ float e = smoothstep(.62,.7, fbm(bind.xz*2.3 + bind.y*1.9)); emit += e*w*vec3(1.9,.38,.05)*(.5+.5*sin(uTime*1.8+bind.y*2.)); }`;
function ribs() {
  const b = new Builder(), BONE = '#cdbb9c', tone = (x, y) => new THREE.Color('#5a3a34').lerp(new THREE.Color(BONE), smooth(0.2, 3.2, y));
  for (let i = 0; i < 8; i++) { const z = i * 2.5, k = 1 - abs(i - 3) * 0.085; for (const s of [1, -1]) { const p = []; for (let j = 0; j <= 14; j++) { const t = j / 14, a = t * 2.35; p.push([s * sin(a) * 4.7 * k, 8.4 * k - 4.7 * k * (1 - cos(a)) - 0.4 * t, z + sin(t * PI) * 0.8, 0.36 * (1 - t * 0.7) * k + 0.03]); } if (!(i === 5 && s === 1)) b.add(strand(p, 9), BONE, { tint: tone }); } b.add(ball(0.82 * k, 12, 9), BONE, { p: [0, 8.4 * k, z], s: [0.9, 0.8, 1.15], tint: tone }); b.add(cone(0.32, 1.7 * k, 6), BONE, { p: [0, 8.4 * k + 1.1, z - 0.3], r: [-0.45, 0, 0], tint: tone }); }
  return b;
}
function chainGate() { // broken border gate, half in each world
  const b = new Builder(), S = '#6f6a68'; for (const s of [1, -1]) { b.add(box(1.5, 7.4, 1.5), S, { p: [0, 3.5, s * 5.2] }); b.add(box(2, 0.6, 2), '#565050', { p: [0, 0.3, s * 5.2] }); b.add(box(1.9, 0.5, 1.9), '#565050', { p: [0, 7.3, s * 5.2] }); for (let i = 0; i < 3; i++) b.add(box(1.54, 0.12, 1.54), '#8a2f22', { p: [0, 1.6 + i * 2, s * 5.2], ink: 0 }); }
  b.add(box(1.1, 1, 4.6), S, { p: [0, 7.9, 4], r: [-0.05, 0, 0] }); b.add(rock(0.9, 3), S, { p: [0.2, 7.9, 1.6], flat: true }); b.add(box(1, 0.95, 2.6), S, { p: [1.2, 0.35, -2.9], r: [0.2, 0.7, 0.24] }); b.add(rock(0.7, 8), S, { p: [-1.4, 0.2, -2], flat: true }); return b;
}

export function buildPlaces(scene, { low = false } = {}) {
  const root = new THREE.Group(); scene.add(root); const R = mulberry(77), S = sky(); scene.add(S); root.add(ground());
  const on = (x, z, d = 0) => [x, groundAt(x, z) + d, z];
  // sect side
  show(root, pavilion(), { at: on(-50, -23, 0.1), ry: 0.12 });
  for (const [x, z, r, h, s] of [[-88, -46, 11, 32, 1], [-104, -28, 9, 26, 5], [-112, -70, 11, 46, 14], [-24, -74, 5, 27, 21], [-31, -88, 6, 40, 27], [-78, -90, 7, 46, 31], [-9, -84, 5, 22, 37]]) { const b = new Builder(); b.add(karst(r, h, s), '#8d9490'); show(root, b, { mat: stone(), at: [x, groundAt(x, z) - 3, z], line: 0.05 }); const P = pine(s + 2, 1.5); for (let i = 0; i < 3; i++) show(root, P, { at: [x + sin(i * 2.4 + s) * r * 0.42, groundAt(x, z) - 4.2 + h, z + cos(i * 2.4 + s) * r * 0.42], ry: i * 2, s: 0.8 + i * 0.25, line: 0.04, shadow: false }); }
  waterfall(root);
  for (const [x, z, s, k] of [[-38, -13, 4, 1.25], [-71, -14, 9, 1.1], [-26, 12, 12, 0.9]]) show(root, pine(s, 1.5), { at: on(x, z), s: k, line: 0.022 });
  const leaf = [bamboo(3), bamboo(8)].map((b) => b.build()), bm = artMaterial({ sway: 0.0022 }), bl = [[], []]; const clump = (cx, cz, n, sp) => { for (let i = 0; i < n; i++) { const x = cx + (R() - 0.5) * sp, z = cz + (R() - 0.5) * sp * 0.6; bl[i % 2].push([...on(x, z, -0.2), R() * 6.3, 0.8 + R() * 0.4]); } }; clump(-74, 11, 16, 13); clump(-33, -19, 12, 11); clump(-66, -21, 10, 8); clump(-52, 17, 12, 16); leaf.forEach((g, i) => many(root, g, bm, bl[i], { line: 0.016, shadow: !low }));
  for (const [x, z] of [[-57, -9.5], [-43, -9.5], [-33, 4.6], [-61, 4.6], [-47, 4.6]]) { const b = new Builder(); b.add(box(0.9, 0.3, 0.9), '#a5a196', { p: [0, 0.15, 0] }); b.add(cyl(0.2, 0.28, 1.1, 8), '#b9b4a6', { p: [0, 0.8, 0] }); b.add(box(0.78, 0.12, 0.78), '#a5a196', { p: [0, 1.4, 0] }); b.add(box(0.5, 0.46, 0.5), '#ffd08a', { p: [0, 1.68, 0], glow: 0.8 }); for (const i of [-1, 1]) for (const j of [-1, 1]) b.add(box(0.1, 0.48, 0.1), '#a5a196', { p: [i * 0.27, 1.68, j * 0.27] }); b.add(roofGeo(1.4, 1.4, 0.5, 0.1, 0.22, 8, 4), '#8c887e', { p: [0, 1.9, 0] }); b.add(ball(0.11, 8, 6), '#8c887e', { p: [0, 2.46, 0] }); show(root, b, { at: on(x, z), line: 0.018 }); }
  // grass, thinning towards the border
  { const pos = [], P = mulberry(5); for (let i = 0; i < 7; i++) { const a = P() * 6.3, d = P() * 0.16, h = 0.28 + P() * 0.34, w = 0.018, cx = sin(a) * d, cz = cos(a) * d, l = 0.12 + P() * 0.1, sx = cos(a) * w, sz = -sin(a) * w; pos.push(cx - sx, 0, cz - sz, cx + sx, 0, cz + sz, cx + sin(a) * l * 0.4 + sx * 0.7, h * 0.6, cz + cos(a) * l * 0.4 + sz * 0.7, cx - sx, 0, cz - sz, cx + sin(a) * l * 0.4 + sx * 0.7, h * 0.6, cz + cos(a) * l * 0.4 + sz * 0.7, cx + sin(a) * l, h, cz + cos(a) * l); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const list = [], n = low ? 7000 : 17000; for (let i = 0; list.length < n && i < n * 6; i++) { const x = -112 + R() * 140, z = -34 + R() * 58; if (abs(z) < 2.7 + vn(x, z) * 0.9 || (abs(x + 50) < 7.6 && z < -15 && z > -30) || R() > smooth(26, -14, x) * (z > 1 ? 0.45 : 1) * (0.35 + vn(x * 0.3, z * 0.3))) continue; list.push([...on(x, z, -0.03), R() * 6.3, 0.75 + R() * 0.7]); }
    const m = artMaterial({ glow: false, sway: 0.42, ink: false, body: `{ float n = fbm(wp.xz*.35); base = mix(vec3(.2,.38,.17), vec3(.62,.68,.32), smoothstep(.3,.75,n)); base = mix(base, vec3(.12,.07,.07), smoothstep(.25,.6,w)); base *= .62 + 1.1*bind.y; lit = max(lit, .55); }` }); m.vertexColors = false; many(root, g, m, list); }
  const stones = []; for (let i = 0; i < 90; i++) { const x = -110 + R() * 215, z = (R() < 0.5 ? -1 : 1) * (4 + R() * 20) - 1, k = 0.2 + R() ** 3 * 1.5; if (abs(x + 50) < 8 && z < -14) continue; stones.push([...on(x, z, 0), R() * 6.3, k, k * 0.75]); } { const b = new Builder(); b.add(rock(1, 4, 2), '#8f8f88'); many(root, b.build(), artMaterial({ body: `base = mix(base, vec3(.13,.09,.1), w); ${STONE}` }), stones, { line: 0.03, shadow: true }); }
  // border
  show(root, chainGate(), { at: on(0, 0), mat: artMaterial({ body: STONE }), line: 0.035 });
  // demon side
  const bt = artMaterial({ body: EMBER }); [[22, -9, 3, 0.9], [37, -15, 8, 1.25], [66, -11, 14, 1.2], [80, 6, 21, 1], [30, 11, 5, 0.8], [96, -14, 33, 1.3], [56, 15, 17, 0.8]].forEach(([x, z, s, k]) => show(root, burnt(s), { at: on(x, z), s: k, mat: bt, line: 0.02 }));
  const sp = [spike(2), spike(6), spike(11)].map((b) => b.build()), sl = [[], [], []]; for (let i = 0; i < 64; i++) { const x = 16 + R() * 90, z = (R() < 0.72 ? -1 : 1) * (8 + R() * 28), k = 0.4 + R() ** 2 * 1.5; if (x > 44 && x < 72 && z < -13 && z > -34) continue; sl[i % 3].push([...on(x, z, -0.2), R() * 6.3, k * smooth(8, 34, x) + 0.1]); } sp.forEach((g, i) => many(root, g, solid(), sl[i], { line: 0.03, shadow: true }));
  show(root, ribs(), { at: [58, groundAt(58, -26) - 1.6, -31], ry: 0.62, line: 0.05, s: 1.15 });
  for (const [x, z, s, k] of [[30, -86, 44, 0.8], [112, -60, 52, 1], [18, -70, 40, 0.5], [88, -92, 58, 0.75]]) { const g = karst(9 * k, 30 * k, s, 22, 12).toNonIndexed(), b = new Builder(); b.add(g, '#1c1217', { flat: true }); show(root, b, { at: [x, groundAt(x, z) - 3, z], line: 0.06 }); }
  // drifting things: petals on one side, embers on the other
  const N = low ? 160 : 380, pg = new THREE.BufferGeometry(), a = new Float32Array(N * 3), sd = new Float32Array(N); for (let i = 0; i < N; i++) { a.set([-100 + R() * 200, R() * 16, -26 + R() * 44], i * 3); sd[i] = R(); } pg.setAttribute('position', new THREE.BufferAttribute(a, 3)); pg.setAttribute('aS', new THREE.BufferAttribute(sd, 1));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uPx: U.uPx }, vertexShader: `attribute float aS; uniform float uTime, uPx; varying float vW, vS; void main(){ vS = aS; vec3 p = position; vW = smoothstep(-12.,12.,p.x); float up = mix(-.7,1.5,vW)*(.6+aS); p.y = mod(p.y + uTime*up + aS*16., 16.); p.x += sin(uTime*.6 + aS*40.)*1.6; p.z += cos(uTime*.5 + aS*70.)*1.2; vec4 m = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*m; gl_PointSize = uPx*mix(150.,95.,vW)*(.5+aS)/-m.z; }`,
    fragmentShader: `varying float vW, vS; uniform float uTime; void main(){ vec2 q = gl_PointCoord-.5; float a = uTime*(1.+vS*2.) + vS*30.; q = mat2(cos(a),-sin(a),sin(a),cos(a))*q; float d = vW < .5 ? length(q*vec2(1.,2.1+sin(a)))-.32 : length(q)-.25; if(d > 0.) discard; gl_FragColor = vec4(vW < .5 ? mix(vec3(.93,.62,.62),vec3(.98,.84,.8),vS) : vec3(3.2,1.,.2), 1.); }` });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; root.add(pts);
  const mist = puffs(root);
  return { update(t, camX) { S.material.uniforms.uW.value = smooth(-26, 26, camX); for (const p of mist) p.position.x = p.userData.x + sin(t * 0.07 + p.userData.x) * 3; } };
}
