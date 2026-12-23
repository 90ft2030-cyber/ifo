// The new figures under the game's own day, night and fog (the art page has its own lighting in style.js).
import * as THREE from 'three';
import { SHARED, TOON_RAMP, inkMaterial } from '../world/toon.js';
import { setDetail } from './sculpt.js';
import { NOISE } from './style.js';

export const HERO_DETAIL = [1.5, 2.3], BANDIT_DETAIL = [1.9, 3], DEMON_DETAIL = [2, 3.6]; // [high, low] quality
/** Sculpt at a coarser detail and put it back. */
export function makeAt(d, make) { setDetail(d); try { return make(); } finally { setDetail(1); } }

// aGlow doubles as a part marker: -1 hair, 2 cracked demon skin, 3 human skin, 4 patterned cloth, 0..1.6 real glow.
function patch(face) {
  return (s) => {
    s.uniforms.uRim = SHARED.uRim; s.uniforms.uGlow = SHARED.uGlow; s.uniforms.uTime = SHARED.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${face ? '' : 'attribute float aGlow;'} varying float vG; varying vec3 vBind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvG = ${face ? '3.' : 'aGlow'}; vBind = position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vG; varying vec3 vBind; uniform vec3 uRim; uniform float uGlow, uTime;\n${NOISE.slice(0, NOISE.indexOf('float regionAt'))}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 veins = vec3(0.);
        if (vG > 3.5) { vec2 q = vec2(atan(vBind.x, vBind.z + .001)*7.5, vBind.y*14.); q.x += .5*mod(floor(q.y), 2.); float r = length(vec2(fract(q.x)-.5, fract(q.y))*vec2(1.,.62)); diffuseColor.rgb += vec3(.1,.065,.045)*smoothstep(.055,.02, abs(fract(r*4.2)-.5)*.5)*step(r,.5)*smoothstep(.95,.35, vBind.y)*smoothstep(26.,9.,vViewPosition.z); }
        else if (vG > 1.8 && vG < 2.5) { vec2 q = vec2(atan(vBind.x, vBind.z + .001)*1.6 + vBind.y*.8, vBind.y*3.6)*1.7; veins = smoothstep(.055, .012, cracks(q + fbm(q*2.)*.5))*smoothstep(.45,.62, fbm(q*.9+3.))*vec3(2.2,.5,.08)*(.75+.35*sin(uTime*2.2+vBind.y*4.)); }`)
      .replace('#include <opaque_fragment>', `
        if (vG < -.5) { vec3 nv = normalize(normal); outgoingLight += smoothstep(.07,.0, abs(nv.y - .42 - .1*sin(vBind.x*190.) - .05*sin(vBind.x*73.+2.)))*reflectedLight.directDiffuse*6.; }
        if (vG > 2.5 && vG < 3.5) outgoingLight = max(outgoingLight, mix(outgoingLight, reflectedLight.indirectDiffuse*1.9 + totalEmissiveRadiance, .7));
        else outgoingLight += uRim*smoothstep(.62,.72, 1. - abs(dot(normalize(vViewPosition), normal)))*(.25 + diffuseColor.rgb);
        outgoingLight = mix(outgoingLight, diffuseColor.rgb*(1. + .7*uGlow), vG > 1.8 ? 0. : clamp(vG, 0., 1.)) + veins;
        #include <opaque_fragment>`);
  };
}
function material(opts = {}, face = false) {
  const m = new THREE.MeshToonMaterial({ gradientMap: TOON_RAMP, vertexColors: !face, side: face ? THREE.FrontSide : THREE.DoubleSide, ...opts });
  m.onBeforeCompile = patch(face); m.customProgramCacheKey = () => `figure${face}`; return m;
}
export const FIG = {
  body: material(), flash: material({ emissive: 0xff5a4a, emissiveIntensity: 0.75 }), form: material({ emissive: 0x7a0820, emissiveIntensity: 0.4 }), ink: inkMaterial(0.0115, 0x0d070b),
};
export const faceMaterial = (map) => material({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }, true);
/** Give a rig from world/rig.js these materials. */
export function dress(h) {
  h.normalMat = h.body.material = FIG.body; h.flashMat = FIG.flash; h.inner.children.find((m) => m.isSkinnedMesh && m !== h.body).material = FIG.ink; h.body.receiveShadow = false; return h;
}
