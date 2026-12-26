// Terrain mesh: chunks with three index levels over one shared vertex buffer, plus
// the baked textures (height, ground colour) that grass, water and particles read.
import * as THREE from 'three';
import { LANDMARKS } from '../data/lore.js';
import { CELL, GRID, HALF, HEIGHT, LAND, SHORE, SIDE, VOLCANO, fbm, noise, regionWeights, roadDistance, smooth } from './terrain.js';
import { REGION_GLSL, SHARED, SOFT_RAMP, useRegion } from './toon.js';

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const PAL = {
  sand: lin('#e8cf95'), ochre: lin('#d3a052'), ochre2: lin('#b97a3c'), grass: lin('#7fae4a'), grass2: lin('#4f8f4a'), pine: lin('#3f7f5c'),
  rock: lin('#8c7768'), redrock: lin('#b8643a'), redrock2: lin('#e09a5c'), karst: lin('#7f8f8c'), snow: lin('#f1f6ff'), snowrock: lin('#6b7390'), dirt: lin('#c9a06a'), stone: lin('#c9c2b4'),
  basalt: lin('#4a2d3c'), basalt2: lin('#6e3340'), ash: lin('#78424a'), crimson: lin('#8a2436'),
  lav: lin('#b9a6e6'), lav2: lin('#8f86d8'), white: lin('#f3efff'), pink: lin('#efbfe0'), cliff: lin('#d9d2f2'),
  dred: lin('#7a1a2c'), dred2: lin('#48172c'), dviolet: lin('#4c2a6e'), bed: lin('#4a8a8f'), scorched: lin('#6d5f86'),
};
const o = [0, 0, 0];
const put = (c) => { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; };
const mx = (c, t) => { if (t <= 0) return; if (t > 1) t = 1; o[0] += (c[0] - o[0]) * t; o[1] += (c[1] - o[1]) * t; o[2] += (c[2] - o[2]) * t; };

function bake() {
  const n = SIDE * SIDE, normal = new Float32Array(n * 3), color = new Float32Array(n * 3), mask = new Float32Array(n * 4), grass = new Float32Array(n);
  const rw = new Float32Array(4);
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const k = j * SIDE + i, x = i * CELL - HALF, z = j * CELL - HALF;
    const hx = HEIGHT[j * SIDE + Math.min(GRID, i + 1)] - HEIGHT[j * SIDE + Math.max(0, i - 1)], hz = HEIGHT[Math.min(GRID, j + 1) * SIDE + i] - HEIGHT[Math.max(0, j - 1) * SIDE + i];
    const nx = -hx / (2 * CELL), nz = -hz / (2 * CELL), l = Math.hypot(nx, 1, nz);
    normal[k * 3] = nx / l; normal[k * 3 + 1] = 1 / l; normal[k * 3 + 2] = nz / l;
    const d = SHORE[k], h = HEIGHT[k], land = LAND[k];
    if (d < -24) { put(PAL.bed); color.set(o, k * 3); continue; }
    const steep = smooth(0.9, 0.7, 1 / l), n1 = fbm(x * 0.02, z * 0.02, 3), n2 = noise(x * 0.09, z * 0.09);
    let crack = 0, lava = 0, violet = 0, snow = 0, g = 0;
    if (land === 1) {
      const w = regionWeights(x, z, rw), road = smooth(6.5, 3.5, roadDistance(x, z));
      const green = Math.min(1, smooth(120, 25, d) * 0.85 + w[2] * 0.75 + w[1] * 0.75) * smooth(0.25, 0.5, n1 + (w[1] + w[2]) * 0.3 + smooth(90, 20, d) * 0.2);
      put(PAL.ochre); mx(PAL.ochre2, smooth(0.45, 0.7, n1)); mx(PAL.redrock2, w[3] * 0.55);
      mx(PAL.grass, green); mx(PAL.grass2, green * smooth(0.45, 0.7, n2) * 0.7); mx(PAL.pine, w[1] * 0.45 * green);
      mx(PAL.rock, steep * 0.8); mx(PAL.redrock, steep * w[3]); mx(Math.floor(h / 3.2 + n2 * 0.6) % 2 ? PAL.redrock2 : PAL.redrock, steep * w[3] * 0.8);
      mx(PAL.karst, steep * w[1]);
      snow = w[0] * smooth(12, 24, h + (n1 - 0.5) * 16); mx(PAL.snowrock, w[0] * steep); mx(PAL.snow, snow * (1 - steep * 0.85));
      crack = (1 - green) * (1 - snow) * (1 - steep) * (1 - w[1]); g = green * (1 - steep) * (1 - snow) * 0.95 + (1 - green) * 0.12 * (1 - snow) * (1 - steep);
      mx(PAL.dirt, road * 0.85); crack *= 1 - road; g *= 1 - road;
    } else if (land === 2) {
      put(PAL.basalt); mx(PAL.basalt2, smooth(0.4, 0.65, n1)); mx(PAL.crimson, smooth(0.55, 0.8, n2) * 0.45); mx(PAL.ash, smooth(18, 40, h) * 0.4); mx(PAL.basalt, steep * 0.7);
      const v = Math.hypot(x - VOLCANO[0], z - VOLCANO[1]);
      lava = smooth(0.48, 0.62, fbm(x * 0.011 + 7, z * 0.011, 3)) * (1 - steep * 0.5) + smooth(30, 24, v) * 3 + smooth(90, 30, v) * 0.7;
      g = 0.12 * (1 - Math.min(1, lava));
    } else if (land === 4) {
      put(PAL.lav); mx(PAL.lav2, smooth(0.4, 0.65, n1) * 0.7); mx(PAL.pink, smooth(0.55, 0.75, fbm(x * 0.012 + 90, z * 0.012, 2)) * 0.75); mx(PAL.white, smooth(0.6, 0.85, n2) * 0.35);
      mx(PAL.cliff, steep * 0.95); g = 0.85 * (1 - steep); violet = -1; // -1 marks heavenly ground: gold runs in its seams
    } else if (land === 3) {
      put(PAL.dred); mx(PAL.dred2, smooth(0.4, 0.62, n1)); mx(PAL.dviolet, steep * 0.8);
      lava = smooth(0.46, 0.6, fbm(x * 0.017 + 7, z * 0.017, 3)) * 0.9; violet = 1; crack = 0.3; g = 0.3 * (1 - steep);
    } else { put(PAL.stone); mx(PAL.snowrock, 0.35); mx(PAL.rock, steep * 0.6); g = 0.1; }
    for (const m of LANDMARKS) { // trodden courts
      const r = Math.hypot(x - m.pos[0], z - m.pos[1]) + (n2 - 0.5) * 8, t = smooth(m.radius * 0.95, m.radius * 0.55, r);
      if (t <= 0) continue;
      const c = { village: PAL.dirt, sect: PAL.stone, tomb_earth: PAL.redrock2, tomb_storm: PAL.snow, tomb_demon: PAL.basalt2, tomb_light: PAL.scorched, tomb_void: PAL.dviolet, gate: PAL.stone }[m.id];
      mx(c, t * 0.8); g *= 1 - t * (m.id === 'tomb_light' && r > 17 ? 0.6 : 1);
    }
    const beach = smooth(15, 6, d + (n2 - 0.5) * 5);
    if (land !== 2 && land !== 3) mx(land === 4 ? PAL.white : PAL.sand, beach); else mx(PAL.basalt, beach * 0.6);
    mx(PAL.bed, smooth(2, -14, d) * 0.8); g *= 1 - beach; crack *= 1 - beach; lava *= 1 - beach;
    color.set(o, k * 3); mask[k * 4] = crack; mask[k * 4 + 1] = lava; mask[k * 4 + 2] = violet; mask[k * 4 + 3] = snow; grass[k] = g;
  }
  return { normal, color, mask, grass };
}

// Tiling detail: R brush noise, G voronoi cracks, B fine speckle.
export function detailTexture() {
  const S = 256, data = new Uint8Array(S * S * 4), C = 9, px = [], pz = [];
  for (let i = 0; i < C * C; i++) { const a = Math.sin(i * 127.1 + 3) * 43758.5, b = Math.sin(i * 311.7 + 9) * 23421.6; px.push(a - Math.floor(a)); pz.push(b - Math.floor(b)); }
  const per = (x, y, p) => { // periodic value noise
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const h = (a, b) => { const q = Math.sin((((a % p) + p) % p) * 41.3 + (((b % p) + p) % p) * 289.1 + p) * 43758.5; return q - Math.floor(q); };
    return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const gx = (x / S) * C, gy = (y / S) * C, cx = Math.floor(gx), cy = Math.floor(gy);
    let d1 = 9, d2 = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const q = ((cy + b + C) % C) * C + ((cx + a + C) % C), dx = cx + a + px[q] - gx, dy = cy + b + pz[q] - gy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const u = x / S, v = y / S, f = per(u * 4, v * 4, 4) * 0.5 + per(u * 8, v * 8, 8) * 0.27 + per(u * 16, v * 16, 16) * 0.15 + per(u * 32, v * 32, 32) * 0.08;
    const k = (y * S + x) * 4;
    data[k] = f * 255; data[k + 1] = Math.min(255, (d2 - d1) * 480); data[k + 2] = per(u * 64, v * 64, 64) * 255; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function createGround(scene, high, detail) {
  const CH = high ? 32 : 64, CN = GRID / CH, V = CH + 1; // cells per chunk: bigger chunks mean fewer draw calls on phones
  const B = bake();
  // textures for shaders: exact heights, and ground colour (sqrt encoded) with grass density in alpha
  const heightTex = new THREE.DataTexture(HEIGHT, SIDE, SIDE, THREE.RedFormat, THREE.FloatType);
  heightTex.minFilter = heightTex.magFilter = THREE.NearestFilter; heightTex.needsUpdate = true;
  const rgba = new Uint8Array(SIDE * SIDE * 4), shore = new Uint8Array(SIDE * SIDE);
  for (let k = 0; k < SIDE * SIDE; k++) {
    for (let c = 0; c < 3; c++) rgba[k * 4 + c] = Math.sqrt(Math.max(0, B.color[k * 3 + c])) * 255;
    rgba[k * 4 + 3] = Math.max(0, Math.min(1, B.grass[k])) * 255;
    shore[k] = Math.max(0, Math.min(255, 128 + SHORE[k] * 2.6));
  }
  const colorTex = new THREE.DataTexture(rgba, SIDE, SIDE, THREE.RGBAFormat);
  const shoreTex = new THREE.DataTexture(shore, SIDE, SIDE, THREE.RedFormat);
  shoreTex.unpackAlignment = 1;
  for (const t of [colorTex, shoreTex]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }

  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: SOFT_RAMP });
  mat.addEventListener('dispose', () => { detail.dispose(); heightTex.dispose(); colorTex.dispose(); });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uDetail = { value: detail }; s.uniforms.uTime = SHARED.uTime; s.uniforms.uNight = SHARED.uNight; useRegion(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMask; varying vec4 vMask; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; vW = (modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMask; varying vec3 vW; uniform sampler2D uDetail; uniform float uTime, uNight; vec3 lavaGlow; float pigment;' + REGION_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 da = texture2D(uDetail, vW.xz*.047), db = texture2D(uDetail, vW.xz*.011 + .3);
        vec3 nw = abs(normalize(cross(dFdx(vW), dFdy(vW))));
        float wall = smoothstep(.75, .55, nw.y);
        float strata = texture2D(uDetail, vec2(vW.x+vW.z, vW.y*3.)*.03).r;
        pigment = smoothstep(.3, .7, da.r*.55 + db.r*.45);
        diffuseColor.rgb *= .86 + .2*smoothstep(.42,.56,da.r) + .14*smoothstep(.45,.6,db.r);
        diffuseColor.rgb *= mix(1., .72 + .5*smoothstep(.4,.55,strata), wall*.8);
        float ck = 1.-smoothstep(.06,.22, da.g + (da.b-.5)*.1);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.42,.32,.3), ck*vMask.x*.85);
        float vein = texture2D(uDetail, vW.xz*.019 + (da.r-.5)*.05).g;
        float lv = clamp(vMask.y,0.,1.);
        float hot = (1.-smoothstep(.02,.05+.22*lv, vein))*smoothstep(.05,.35,lv);
        hot = max(hot, smoothstep(1.4, 2.2, vMask.y));
        float pulse = .75 + .25*sin(uTime*1.3 + db.r*20.);
        vec3 lc = mix(mix(vec3(1.,.13,.03), vec3(1.,.62,.12), smoothstep(.45,1.,hot)*da.r*1.5), mix(vec3(.34,.08,1.), vec3(.85,.5,1.), hot*da.r), max(vMask.z, 0.));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05,.01,.02), smoothstep(0.,.3,hot)*.7);
        lavaGlow = lc*hot*pulse*1.25;
        float away = distance(cameraPosition, vW), close = smoothstep(130., 30., away);
        if (vMask.w > .02) { // wind-combed snow with blue hollows and glints that wink as you move
          float comb = texture2D(uDetail, vec2(dot(vW.xz, vec2(.8,.6))*.012, dot(vW.xz, vec2(-.6,.8))*.085)).r;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.6,.78,1.), smoothstep(.56,.4,comb)*vMask.w*(1.-wall)*.85);
          vec2 cell = floor(vW.xz*5.); float g1 = fract(sin(dot(cell, vec2(12.99,78.23)))*43758.5);
          float wink = step(.965, g1)*smoothstep(.32, .05, length(fract(vW.xz*5.) - .5))*smoothstep(.55, 1., sin(g1*900. + uTime*1.6 + dot(cameraPosition.xz, vec2(.9,.7))));
          lavaGlow += vec3(.75,.9,1.)*wink*vMask.w*smoothstep(34., 10., away)*1.1;
        }
        float heaven = clamp(-vMask.z, 0., 1.);
        if (heaven > .02) { // mended-with-gold seams, brightest close by
          float sg = texture2D(uDetail, vW.xz*.0145 + (db.r-.5)*.09).g, thin = (1.-smoothstep(.012,.05, sg))*smoothstep(.36,.52,db.r)*heaven*(1.-wall);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92,.56,.13), thin*.9*smoothstep(260., 60., away));
          lavaGlow += vec3(1.,.66,.2)*thin*close*(.2 + .5*smoothstep(.75, 1., sin(vW.x*.35 + vW.z*.28 - uTime*1.1)));
        }
        if (vMask.x > .02 && vMask.z < .1) { // wind ripples in the dry earth
          float rp = sin(dot(vW.xz, vec2(.62,.78))*3.1 + da.r*9.);
          diffuseColor.rgb *= 1. + (.13*smoothstep(.2,.9,rp) - .19*smoothstep(-.3,-.95,rp))*vMask.x*close*(1.-wall);
        }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = drawn(outgoingLight, pigment) + lavaGlow*(1. + .5*uManga);\n#include <opaque_fragment>');
  };

  const indexFor = (st) => {
    const idx = [], q = (i, j) => j * V + i;
    for (let j = 0; j < CH; j += st) for (let i = 0; i < CH; i += st) idx.push(q(i, j), q(i, j + st), q(i + st, j), q(i + st, j), q(i, j + st), q(i + st, j + st));
    const sk = V * V; // skirt vertices: 4 edges of V
    const edge = (e, at, flip) => { for (let i = 0; i < CH; i += st) { const a = at(i), b = at(i + st), c = sk + e * V + i, d = c + st; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } };
    edge(0, (i) => q(i, 0), false); edge(1, (i) => q(i, CH), true); edge(2, (i) => q(0, i), true); edge(3, (i) => q(CH, i), false);
    return new THREE.BufferAttribute(new Uint16Array(idx), 1);
  };
  const IDX = [1, 2, high ? 4 : 8].map(indexFor), chunks = [], total = V * V + 4 * V;
  for (let cj = 0; cj < CN; cj++) for (let ci = 0; ci < CN; ci++) {
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), msk = new Float32Array(total * 4);
    let top = -99, low = 99;
    const wr = (v, i, j, dy) => {
      const k = (cj * CH + j) * SIDE + ci * CH + i, h = HEIGHT[k];
      pos[v * 3] = (ci * CH + i) * CELL - HALF; pos[v * 3 + 1] = h - dy; pos[v * 3 + 2] = (cj * CH + j) * CELL - HALF;
      for (let c = 0; c < 3; c++) { nor[v * 3 + c] = B.normal[k * 3 + c]; col[v * 3 + c] = B.color[k * 3 + c]; }
      for (let c = 0; c < 4; c++) msk[v * 4 + c] = B.mask[k * 4 + c];
      if (h > top) top = h; if (h < low) low = h;
    };
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) wr(j * V + i, i, j, 0);
    for (let i = 0; i < V; i++) { const s = V * V; wr(s + i, i, 0, 5); wr(s + V + i, i, CH, 5); wr(s + 2 * V + i, 0, i, 5); wr(s + 3 * V + i, CH, i, 5); }
    if (top < -4.5) continue; // open sea: the opaque deep water covers it
    const at = [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aMask', msk, 4]].map(([n, a, s]) => [n, new THREE.BufferAttribute(a, s)]);
    const cx = (ci + 0.5) * CH * CELL - HALF, cz = (cj + 0.5) * CH * CELL - HALF, half = (CH * CELL) / 2;
    const sphere = new THREE.Sphere(new THREE.Vector3(cx, (top + low) / 2, cz), Math.hypot(half, half, (top - low) / 2 + 5));
    const geos = IDX.map((ix) => { const g = new THREE.BufferGeometry(); for (const [n, a] of at) g.setAttribute(n, a); g.setIndex(ix); g.boundingSphere = sphere; return g; });
    const mesh = new THREE.Mesh(geos[2], mat);
    mesh.receiveShadow = high; mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    chunks.push({ mesh, geos, cx, cz, half, lod: 2 });
  }
  const near = high ? 110 : 48, mid = high ? 380 : 150;
  const update = (px, pz) => {
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i], dx = Math.max(0, Math.abs(px - c.cx) - c.half), dz = Math.max(0, Math.abs(pz - c.cz) - c.half), d = Math.sqrt(dx * dx + dz * dz);
      const l = d < near ? 0 : d < mid ? 1 : 2;
      if (l !== c.lod) { c.lod = l; c.mesh.geometry = c.geos[l]; }
    }
  };
  return { update, heightTex, colorTex, shoreTex, grassDensity: B.grass };
}
