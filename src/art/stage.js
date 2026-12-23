// The art scene: hero, demon and two regions side by side. Buttons walk the hero between them.
import './art.css';
import * as THREE from 'three';
import { SHARED } from '../world/toon.js';
import { createHero, createEnemy } from '../world/models.js';
import { newDemon, newHero } from './figures.js';
import { buildPlaces, groundAt } from './places.js';
import { NOISE, U } from './style.js';

const $ = (id) => document.getElementById(id), touch = matchMedia('(pointer: coarse)').matches, V = THREE.Vector3;
const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.12, 400);
const sun = new THREE.DirectionalLight(0xffffff, Math.PI); sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035;
scene.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0x8a7f90, 1.1)); // the sky light only reaches the old models

// ---- picture finishing: ink lines from depth, bloom, paper
const QUAD = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); QUAD.frustumCulled = false; const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fs = new THREE.Scene(); fs.add(QUAD);
const pass = (uniforms, frag) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 vUv; ${frag}` });
const half = { type: THREE.HalfFloatType }, main = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }), blurA = new THREE.WebGLRenderTarget(4, 4, half), blurB = new THREE.WebGLRenderTarget(4, 4, half);
const bright = pass({ t: { value: main.texture } }, 'uniform sampler2D t; void main(){ vec3 c = texture2D(t, vUv).rgb; gl_FragColor = vec4(min(max(c - .98, 0.), vec3(3.)), 1.); }');
const blur = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t,vUv).rgb*.204; c += (texture2D(t,vUv+d*1.41).rgb + texture2D(t,vUv-d*1.41).rgb)*.304; c += (texture2D(t,vUv+d*3.3).rgb + texture2D(t,vUv-d*3.3).rgb)*.094; gl_FragColor = vec4(c,1.); }');
const finish = pass({ t: { value: main.texture }, z: { value: main.depthTexture }, g: { value: blurA.texture }, px: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, cam: { value: new V() }, uPx: U.uPx, uTime: U.uTime }, /* glsl */`
  uniform sampler2D t, z, g; uniform vec2 px; uniform mat4 inv; uniform vec3 cam; uniform float uPx, uTime; ${NOISE}
  const float N = .12, F = 400.;
  float lin(vec2 u){ return N*F/(F - texture2D(z,u).x*(F-N)); }
  void main(){
    vec4 q = inv*vec4(vUv*2.-1., texture2D(z,vUv).x*2.-1., 1.); vec3 wp = q.xyz/q.w; float d = lin(vUv), w = regionAt(wp.xz), skyK = step(380., d); if(skyK > .5) w = smoothstep(-20.,20.,cam.x);
    vec2 s = gl_FragCoord.xy/uPx; float n = fbm(s*.035); vec2 wob = (vec2(fbm(s*.05), fbm(s*.05+31.))-.5)*px*uPx*2.4*(1.-w);
    float r = uPx*mix(.35 + 1.15*n, .95, w); vec2 u = vUv + wob; float e = 0., c = lin(u);
    vec2 o = px*r; float l1 = lin(u-vec2(o.x,0.)), l2 = lin(u+vec2(o.x,0.)), l3 = lin(u-vec2(0.,o.y)), l4 = lin(u+vec2(0.,o.y));
    float near_ = min(c, min(min(l1,l2),min(l3,l4))); e = max(abs(l1+l2-2.*c), abs(l3+l4-2.*c))/near_;
    float line = smoothstep(.035, .085, e) * mix(smoothstep(105.,18.,near_)*(.5 + .5*smoothstep(.3,.55,n)), smoothstep(190.,50.,near_), w);
    vec4 px4 = texture2D(t, vUv); vec3 col = px4.rgb; line *= px4.a; col = mix(col, mix(vec3(.05,.07,.09), vec3(.004,.0,.002), w), line*mix(.8,.95,w));
    col += texture2D(g, vUv).rgb*mix(.55, .8, w);
    vec2 v = vUv-.5; float vig = dot(v,v);
    float fib = fbm(s*vec2(.35,.9))*.6 + vn(s*.9)*.4; col *= mix(1. - .085*(fib-.35), 1., w); col = mix(col, vec3(.97,.965,.94), (1.-w)*smoothstep(.22,.56,vig + (fbm(s*.012)-.5)*.22)*.6); // paper left bare at the corners
    col *= mix(1., 1. - vig*.95, w); col = mix(col, smoothstep(vec3(-.01), vec3(1.02), col), w*.35);
    gl_FragColor = vec4(col, 1.);
    #include <colorspace_fragment>
  }`);
const draw = (m, to) => { QUAD.material = m; renderer.setRenderTarget(to); renderer.render(fs, flat); };
let scale = 1;
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, touch ? 1.6 : 1.75) * scale; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); const W = Math.round(w * pr), H = Math.round(h * pr);
  main.setSize(W, H); blurA.setSize(W >> 2, H >> 2); blurB.setSize(W >> 2, H >> 2); finish.uniforms.px.value.set(1 / W, 1 / H); U.uPx.value = pr; camera.aspect = w / h; camera.fov = w < h ? 50 : 38; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---- scene
setTimeout(() => { $('hint').hidden = true; }, 9000);
await new Promise((r) => setTimeout(r, 30)); // let the loading text paint
const places = buildPlaces(scene, { low: touch }), hero = newHero(), demon = newDemon(), oldHero = createHero(), oldDemon = createEnemy('demon', '#d1345b', 1.55);
for (const m of [oldHero, oldDemon]) m.group.visible = false;
scene.add(hero.group, demon.group, oldHero.group, oldDemon.group);
const STOPS = [-49, 46], ARRIVE = [0.5, 1.15]; // where the hero stands, and which way
const S = { x: STOPS[0], yaw: ARRIVE[0], go: 0, speed: 0, attack: -1, combo: 0, old: false, near: false, hurt: 0, dAtt: -1, dT: 3 };
const VIEW = [{ yaw: 0.02, pitch: 0.06, dist: 6 }, { yaw: -0.22, pitch: 0.03, dist: 8.6 }], cam = { yaw: VIEW[0].yaw, pitch: VIEW[0].pitch, dist: VIEW[0].dist, x: S.x, fx: 0, fy: 1.25 }, want = { ...VIEW[0] };
const view = (i) => (i && !wide() ? { yaw: -0.92, pitch: 0.08, dist: 10 } : VIEW[i]);
const DEMON_X = 50.6, DEMON_Z = -2.4;

const wide = () => innerWidth > innerHeight;
const press = (b, on) => b.setAttribute('aria-pressed', on);
function go(i) { if (S.go === i) return; S.go = i; S.near = false; press($('near'), false); press($('go0'), i === 0); press($('go1'), i === 1); $('hint').hidden = true; Object.assign(want, view(i)); }
$('go0').onclick = () => go(0); $('go1').onclick = () => go(1);
const hit = () => { if (S.attack < 0 && S.speed < 1) { S.attack = 0; S.near = false; press($('near'), false); Object.assign(want, { dist: view(S.go).dist }); } }; $('hit').onclick = hit;
$('near').onclick = () => { S.near = !S.near; press($('near'), S.near); if (S.near) Object.assign(want, { dist: wide() ? 1.25 : 1.5, pitch: 0.02, yaw: ARRIVE[S.go] - 0.42 }); else Object.assign(want, view(S.go)); };
$('old').onclick = () => { S.old = !S.old; press($('old'), S.old); hero.group.visible = demon.group.visible = !S.old; oldHero.group.visible = oldDemon.group.visible = S.old; };
addEventListener('keydown', (e) => { if (e.code === 'ArrowRight') go(1); if (e.code === 'ArrowLeft') go(0); if (e.code === 'KeyJ') hit(); });
const P = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', (e) => { P.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); pinch = 0; });
canvas.addEventListener('pointermove', (e) => { const p = P.get(e.pointerId); if (!p) return; if (P.size === 1) { want.yaw -= (e.clientX - p[0]) * 0.006; want.pitch = Math.min(0.9, Math.max(-0.02, want.pitch + (e.clientY - p[1]) * 0.004)); } p[0] = e.clientX; p[1] = e.clientY; if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) want.dist = Math.min(16, Math.max(1.2, want.dist * pinch / d)); pinch = d; } });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { P.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); want.dist = Math.min(16, Math.max(1.2, want.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
let t = 0, last = 0, frames = 0, slow = 0;
function step(dt) {
  t += dt; SHARED.uTime.value = t;
  const to = STOPS[S.go], d = to - S.x, moving = Math.abs(d) > 0.05, top = Math.min(11.5, Math.abs(d) * 2.2 + 0.5); S.speed = moving ? Math.min(top, S.speed + dt * 16) : 0; if (moving) S.x += Math.sign(d) * Math.min(Math.abs(d), S.speed * dt);
  S.yaw += turn(S.yaw, moving ? Math.sign(d) * Math.PI / 2 : ARRIVE[S.go]) * (1 - Math.exp(-dt * 7));
  if (S.attack >= 0) { const was = S.attack; S.attack += dt / 0.62; if (was < 0.45 && S.attack >= 0.45 && S.go === 1 && Math.abs(S.x - DEMON_X) < 6) S.hurt = 1; if (S.attack >= 1) { S.attack = -1; S.combo = (S.combo + 1) % 3; } }
  S.hurt = Math.max(0, S.hurt - dt * 2.4); if (S.dAtt >= 0) { S.dAtt += dt / 1.5; if (S.dAtt >= 1) S.dAtt = -1; } else if (S.x > 38 && (S.dT -= dt) < 0) { S.dT = 6; S.dAtt = 0; }
  const wave = Math.sin(S.x * 0.09) * 0.4 * Number(moving), z = damp(S.z || 0, wave, 4, dt); S.z = z;
  for (const h of [hero, oldHero]) { h.group.position.set(S.x, groundAt(S.x, z), z); h.group.rotation.y = S.yaw; if (h.group.visible) h.update(dt, { speed: S.speed, grounded: true, attack: S.attack, combo: S.combo }); }
  for (const h of [demon, oldDemon]) { h.group.position.set(DEMON_X, groundAt(DEMON_X, DEMON_Z), DEMON_Z); h.group.rotation.y = -0.95; if (h.group.visible) h.update(dt, { speed: 0, grounded: true, attack: S.dAtt, combo: 2, hurt: S.hurt * 0.49 }); }
  cam.yaw += turn(cam.yaw, want.yaw + (moving && Math.abs(d) > 6 ? -Math.sign(d) * 0.55 : 0)) * (1 - Math.exp(-dt * 5)); cam.pitch = damp(cam.pitch, want.pitch, 5, dt); cam.dist = damp(cam.dist, want.dist + (moving ? 2.2 : 0), 4, dt); cam.x = damp(cam.x, S.x, 9, dt);
  cam.fy = damp(cam.fy, S.near ? 1.63 : wide() ? (S.go ? 1.5 : 1.42) : 1.15, 6, dt); cam.fx = damp(cam.fx, S.near ? 0 : S.go ? (wide() ? 1.7 : 1.5) : wide() ? -0.75 : -0.1, 3, dt);
  const gy = groundAt(cam.x, z), f = new V(cam.x + cam.fx, gy + cam.fy, z), c = Math.cos(cam.pitch); camera.position.set(f.x + Math.sin(cam.yaw) * c * cam.dist, f.y + Math.sin(cam.pitch) * cam.dist, f.z + Math.cos(cam.yaw) * c * cam.dist); camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.25); camera.lookAt(f);
  sun.target.position.set(cam.x + 1.5, gy, z - 2); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 40); places.update(t, cam.x);
  const red = cam.x > 0; if (red !== document.body.classList.contains('red')) { document.body.classList.toggle('red', red); $('place').textContent = red ? 'قارة الشياطين' : 'جبال الطائفة'; }
}
function render() {
  renderer.setRenderTarget(main); renderer.render(scene, camera); draw(bright, blurA);
  for (const k of [1, 2.2]) { blur.uniforms.t.value = blurA.texture; blur.uniforms.d.value.set(k / blurA.width, 0); draw(blur, blurB); blur.uniforms.t.value = blurB.texture; blur.uniforms.d.value.set(0, k / blurA.height); draw(blur, blurA); }
  finish.uniforms.inv.value.copy(camera.projectionMatrixInverse).premultiply(camera.matrixWorld); finish.uniforms.cam.value.copy(camera.position); draw(finish, null);
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016), raw = now - last; last = now; step(dt); render();
  if (++frames === 2) { $('load').classList.add('off'); }
  if (frames > 40 && !document.hidden && raw < 400) { slow = raw > 27 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 45 && scale > 0.6) { scale -= 0.15; slow = 0; resize(); } } // drop resolution on slow devices
  if (!window.__art.hold) requestAnimationFrame(frame);
}
window.__art = { S, cam, want, step, render, renderer, camera, hold: location.hash === '#hold' };
if (window.__art.hold) { step(0.016); render(); $('load').remove(); window.__art.ready = true; } else requestAnimationFrame(frame);
