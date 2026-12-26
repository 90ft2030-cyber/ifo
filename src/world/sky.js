// Sky dome, sun and moon, fog, and the 8-minute day that lingers on dusk.
import * as THREE from 'three';
import { SHARED, STYLES, STYLE_KEYS } from './toon.js';
import { smooth } from './terrain.js';

export const DAY_LENGTH = 480;
const START = 0.24; // a new game opens in golden late afternoon
const C = (h) => new THREE.Color(h);
// top, mid, horizon, light, light power, ambient sky, ambient ground, ambient power
const key = (t, m, h, l, lp, s, g, ap) => ({ top: C(t), mid: C(m), hor: C(h), light: C(l), lp, sky: C(s), gnd: C(g), ap });
const TIMES = {
  day: key('#2f76cf', '#8cc4ec', '#f5e6c4', '#fff0d2', 2.7, '#cfe2ff', '#a88f68', 1.55),
  dusk: key('#4a3a92', '#df6f8c', '#ffb463', '#ffb880', 2.35, '#d6a8da', '#93604f', 1.5),
  night: key('#0b0d34', '#2b2468', '#6b4f9c', '#aebcff', 1.7, '#8488d8', '#4a4470', 2.0),
  dawn: key('#5a74c8', '#f0a6b4', '#ffdca6', '#ffd2a0', 2.4, '#d6c4ee', '#93705f', 1.5),
};
const NIGHTS = ['day', 'dusk', 'night', 'dawn'];
// k: how strongly the continent overrides the hour
const LANDS = {
  none: { k: 0, far: 1350, near: 130 },
  wasteland: { k: 0.24, top: C('#3f86c4'), mid: C('#b9cfc4'), hor: C('#f3cf8a'), light: C('#ffe6b4'), far: 1000, near: 80 },
  mist: { k: 0.3, top: C('#4d86b8'), mid: C('#b6d6dc'), hor: C('#e6f1e6'), light: C('#fff6e0'), far: 430, near: 22 },
  snow: { k: 0.35, top: C('#3f6fb8'), mid: C('#a9c9ee'), hor: C('#eef5ff'), light: C('#fff4ea'), far: 820, near: 60 },
  demon: { k: 0.78, top: C('#2b0818'), mid: C('#84202c'), hor: C('#e8602f'), light: C('#ffa07a'), far: 700, near: 45 },
  heavenly: { k: 0.55, top: C('#6c70dc'), mid: C('#d6b6f2'), hor: C('#ffe2ef'), light: C('#fff0f6'), far: 1100, near: 90 },
  dark: { k: 0.9, top: C('#0a0618'), mid: C('#35104a'), hor: C('#8a1c44'), light: C('#c4a6ff'), far: 460, near: 28 },
};

const VS = `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.); gl_Position = p.xyww; }`;
const FS = `
uniform vec3 uTop, uMid, uHor, uFog, uSunCol, uCloud; uniform vec3 uSun, uMoon; uniform float uStars, uTime, uSunK, uMoonK, uAurora, uHalo; uniform sampler2D uDetail; varying vec3 vD;
float hash(vec3 p){ p = fract(p*.3183+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d = normalize(vD); float y = d.y;
  vec3 c = mix(uFog, uHor, smoothstep(-.01, .07, y));
  c = mix(c, uMid, smoothstep(.05, .32, y)); c = mix(c, uTop, smoothstep(.25, .85, y));
  float up = smoothstep(-.02, .12, y);
  // stars
  vec3 q = d*70.; vec3 id = floor(q); float h = hash(id);
  float tw = .6 + .4*sin(uTime*2.+h*90.);
  float st = step(.965, h)*smoothstep(.42, .05, length(fract(q)-.5))*tw;
  // the notebook's pink-violet spiral galaxy
  vec3 g = normalize(vec3(-.35,.62,-.7)); vec3 gx = normalize(cross(vec3(0.,1.,0.), g)); vec3 gy = cross(g, gx);
  float gz = dot(d, g); vec2 p = vec2(dot(d,gx), dot(d,gy))/max(gz,.2); p = mat2(.86,.5,-.5,.86)*p; p.y *= 1.75;
  float r = length(p); float a = atan(p.y, p.x) + uTime*.004;
  float n = texture2D(uDetail, p*.55+.2).r;
  float arm = .5+.5*cos(2.*(a - 2.9*log(r+.04)) + (n-.5)*3.2);
  float fall = smoothstep(.98, .08, r)*step(.2, gz);
  float body = pow(arm, 2.2)*fall*(.45+n*.95);
  float core = exp(-r*r*75.) + .0;
  vec3 gal = mix(vec3(.52,.2,1.), vec3(1.,.32,.72), smoothstep(.75,.1,r))*body*1.05 + (vec3(1.,.8,.9)*core + vec3(.85,.3,.75)*exp(-r*r*16.)*.55)*step(.2,gz);
  vec3 q2 = d*190.; float h2 = hash(floor(q2)); gal += vec3(1.,.85,1.)*step(.93, h2)*smoothstep(.45,.1,length(fract(q2)-.5))*(body*1.3+.25*fall);
  c += (st*vec3(.95,.92,1.) + gal*.95)*uStars*up;
  // northern lights over the snow peaks
  if (uAurora > .01 && y > .04) {
    vec3 au = vec3(0.); vec2 b = d.xz/(y+.22);
    for (int i=0;i<7;i++) {
      float k = float(i)/7.; vec2 v = b*(1.+k*.3);
      float w = texture2D(uDetail, vec2(v.x*.05 + uTime*.0016, .37)).r - .5, r = texture2D(uDetail, vec2(v.x*.32 - uTime*.004, .7)).r;
      float line = smoothstep(.17, 0., abs(v.y + 1.15 + w*3.4)) + .7*smoothstep(.13, 0., abs(v.y - 1.5 + w*2.6));
      au += line*(.25 + 1.3*r*r)*(1.-k)*mix(vec3(.12,1.,.62), vec3(.5,.3,1.), k*1.25);
    }
    c += au*.42*uAurora*smoothstep(.04,.2,y);
  }
  // rings of light over the heavenly continent
  if (uHalo > .01) {
    float ha = acos(clamp(dot(d, normalize(vec3(-.3,.42,-.85))), -1., 1.)), hr = 0.;
    for (int i=0;i<3;i++) { float R = .2 + float(i)*.13; hr += smoothstep(.0075 - float(i)*.0016, 0., abs(ha - R))*(1. - float(i)*.24); }
    float spoke = smoothstep(.93, 1., cos(atan(d.x + .3, y - .42)*12. + uTime*.03))*smoothstep(.33,.34,ha)*smoothstep(.46,.45,ha);
    c = mix(c, vec3(1.,.86,.5)*1.12, clamp(hr*.8 + spoke*.45, 0., 1.)*uHalo*up*.85);
    c += vec3(1.,.8,.55)*exp(-ha*3.2)*.16*uHalo*up;
  }
  // sun, moon
  float sd = dot(d, uSun);
  c += uSunCol*(pow(max(sd,0.), 9.)*.32 + pow(max(sd,0.), 90.)*.4)*uSunK*up;
  c = mix(c, mix(uSunCol, vec3(1.), .55)*1.15, smoothstep(.99755,.99785, sd)*uSunK*up);
  float md = dot(d, uMoon); float bite = dot(d, normalize(uMoon + vec3(.022,.012,0.)));
  c += vec3(.5,.55,1.)*pow(max(md,0.), 70.)*.3*uMoonK;
  c = mix(c, vec3(.98,.96,1.), smoothstep(.99885,.9990, md)*(1.-smoothstep(.99885,.9990, bite)*.88)*uMoonK);
  // two-tone painted clouds
  if (y > .015) {
    vec2 cp = d.xz/(y+.16)*.085; float t = uTime*.0011;
    float f = texture2D(uDetail, cp + vec2(t, t*.4)).r*.68 + texture2D(uDetail, cp*2.7 - vec2(t*1.4, 0.)).r*.32;
    float e = smoothstep(.535,.56, f)*smoothstep(.015,.14,y)*(1.-uStars*.55);
    float lit = smoothstep(.0,.045, f - (texture2D(uDetail, cp + vec2(t, t*.4) + uSun.xz*.014).r*.68 + texture2D(uDetail, cp*2.7 - vec2(t*1.4,0.)).r*.32) + .012);
    c = mix(c, mix(mix(c, uCloud, .42), uCloud*1.06, lit), e*.85);
  }
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSky(scene, high, detail) {
  const u = {
    uTop: { value: C('#000') }, uMid: { value: C('#000') }, uHor: { value: C('#000') }, uFog: { value: C('#000') }, uSunCol: { value: C('#fff') }, uCloud: { value: C('#fff') },
    uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() }, uStars: { value: 0 }, uSunK: { value: 1 }, uMoonK: { value: 0 }, uAurora: { value: 0 }, uHalo: { value: 0 }, uTime: SHARED.uTime, uDetail: { value: detail },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false }));
  dome.frustumCulled = false; dome.renderOrder = -100; dome.matrixAutoUpdate = false;
  scene.add(dome);

  const fog = new THREE.Fog(0xffffff, 90, 1050); scene.fog = fog;
  const sun = new THREE.DirectionalLight(0xffffff, 2.5), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.4);
  scene.add(sun, sun.target, hemi);
  if (high) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera; c.left = c.bottom = -62; c.right = c.top = 62; c.near = 10; c.far = 420;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.35; sun.shadow.intensity = 0.8;
    const before = scene.onBeforeRender; // shadows belong to the world's lights, so switch them on with the first frame
    scene.onBeforeRender = function (renderer, ...rest) {
      if (!renderer.shadowMap.enabled) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
      before.call(this, renderer, ...rest);
    };
  }
  const lit = { value: new THREE.Color() }; // flat light level for shaders without scene lighting
  const cur = { top: C('#000'), mid: C('#000'), hor: C('#000'), light: C('#000'), sky: C('#000'), gnd: C('#000'), lp: 0, ap: 0 };
  const land = { top: C('#000'), mid: C('#000'), hor: C('#000'), light: C('#fff'), k: 0, near: 90, far: 1050, dark: 0 };
  const COLS = ['top', 'mid', 'hor', 'light', 'sky', 'gnd'], LCOLS = ['top', 'mid', 'hor', 'light'], w = new Float32Array(4), tmp = C('#000');
  let shift = 0, first = true;

  function update(dt, elapsed, p, zone) {
    const t = ((elapsed / DAY_LENGTH + START + shift) % 1 + 1) % 1;
    w[1] = smooth(0.28, 0.38, t) * (1 - smooth(0.6, 0.7, t)); w[2] = smooth(0.6, 0.7, t) * (1 - smooth(0.9, 0.96, t));
    w[3] = smooth(0.9, 0.96, t) + (1 - smooth(0.0, 0.08, t)); w[0] = Math.max(0, 1 - w[1] - w[2] - w[3]);
    const night = w[2];
    for (let i = 0; i < 6; i++) { const c = cur[COLS[i]].setRGB(0, 0, 0); for (let k = 0; k < 4; k++) { tmp.copy(TIMES[NIGHTS[k]][COLS[i]]).multiplyScalar(w[k]); c.add(tmp); } }
    cur.lp = cur.ap = 0;
    for (let k = 0; k < 4; k++) { cur.lp += TIMES[NIGHTS[k]].lp * w[k]; cur.ap += TIMES[NIGHTS[k]].ap * w[k]; }

    const L = LANDS[zone] || LANDS.none, a = first ? 1 : 1 - Math.exp(-dt * 0.9); first = false;
    if (L.top) for (let i = 0; i < 4; i++) land[LCOLS[i]].lerp(L[LCOLS[i]], land.k < 0.02 ? 1 : a);
    land.k += (L.k - land.k) * a; land.near += (L.near - land.near) * a; land.far += (L.far - land.far) * a; land.dark += ((zone === 'dark' ? 1 : 0) - land.dark) * a;
    const dim = 1 - night * 0.62; // a continent's palette still darkens at night
    for (let i = 0; i < 3; i++) cur[LCOLS[i]].lerp(tmp.copy(land[LCOLS[i]]).multiplyScalar(dim + (1 - dim) * land.dark), land.k);
    cur.light.lerp(land.light, land.k * 0.7); cur.sky.lerp(land.mid, land.k * 0.35);
    // ambient colour keeps a floor so every hour stays playable
    const lum = cur.sky.r * 0.3 + cur.sky.g * 0.55 + cur.sky.b * 0.15; if (lum < 0.3) cur.sky.addScalar(0.3 - lum);
    cur.lp += (1.75 - cur.lp) * land.dark; cur.ap += (2.1 - cur.ap) * land.dark;

    u.uTop.value.copy(cur.top); u.uMid.value.copy(cur.mid); u.uHor.value.copy(cur.hor);
    fog.color.copy(cur.hor).lerp(cur.mid, 0.45); u.uFog.value.copy(fog.color); fog.near = land.near; fog.far = land.far;
    // the sun sinks slowly through dusk, then the moon takes over the same light
    const el = t < 0.3 ? 0.12 + Math.sin((t / 0.3) * Math.PI) * 0.75 + (t / 0.3) * 0.2 : t < 0.68 ? 0.32 - ((t - 0.3) / 0.38) * 0.4 : t > 0.94 ? -0.08 + ((t - 0.94) / 0.06) * 0.2 : -0.3;
    const az = -0.5 + t * 3.3;
    const sunV = u.uSun.value.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    const moonV = u.uMoon.value.set(0.55, 0.62 + Math.sin(t * 6) * 0.1, 0.5).normalize();
    u.uSunCol.value.copy(cur.light); u.uSunK.value = (1 - smooth(0.62, 0.69, t) + smooth(0.93, 0.98, t)) * (1 - land.dark * 0.9); u.uMoonK.value = Math.max(smooth(0.66, 0.72, t) * (1 - smooth(0.9, 0.95, t)), land.dark * 0.6);
    u.uStars.value = Math.max(smooth(0.52, 0.7, t) * (1 - smooth(0.9, 0.96, t)), land.dark * 0.85, w[1] * 0.12);
    u.uAurora.value = SHARED.uFrost.value * Math.max(0.12, night, w[1] * 0.6, w[3] * 0.5); u.uHalo.value = SHARED.uGilt.value;
    u.uCloud.value.copy(cur.hor).lerp(cur.light, 0.35).multiplyScalar(1 - night * 0.35);
    const useMoon = t > 0.665 && t < 0.945, sw = Math.min(1, Math.abs(t - 0.665) / 0.02, Math.abs(t - 0.945) / 0.015);
    const v = useMoon ? moonV : sunV, px = Math.round(p.x / 3) * 3, pz = Math.round(p.z / 3) * 3, ly = Math.max(0.3, v.y), py = Math.round(p.y / 3) * 3;
    sun.target.position.set(px, py, pz); sun.position.set(px + v.x * 190, py + ly * 190, pz + v.z * 190);
    sun.color.copy(cur.light); sun.intensity = cur.lp * (0.25 + 0.75 * sw) * 1.1;
    hemi.color.copy(cur.sky); hemi.groundColor.copy(cur.gnd); hemi.intensity = cur.ap * (1.25 - 0.25 * sw);
    lit.value.copy(cur.light).multiplyScalar(sun.intensity * 0.68).add(tmp.copy(cur.sky).multiplyScalar(hemi.intensity * 0.9)).multiplyScalar(1 / Math.PI);
    const nightish = Math.max(night, land.dark, w[1] * 0.35);
    SHARED.uNight.value = nightish; SHARED.uGlow.value = 0.45 + nightish * 0.9;
    const [style, much] = STYLES[zone] || ['', 0];
    for (const k of STYLE_KEYS) SHARED[k].value += ((k === style ? much : 0) - SHARED[k].value) * a;
    SHARED.uRim.value.copy(cur.mid).multiplyScalar(0.5).addScalar(0.05);
  }
  return { update, uniforms: u, fog, lit, sun, setTimeOfDay(v, elapsed = 0) { shift = v - START - elapsed / DAY_LENGTH; } };
}
