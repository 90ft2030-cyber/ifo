// The two drawing styles and the material that blends them by world position.
// REGIONS holds everything that differs between regions; add a region by adding an entry.
import * as THREE from 'three';
import { SHARED } from '../world/toon.js';

const c = (h) => new THREE.Color(h);
/** Region 0 lives at x < -BORDER, region 1 at x > BORDER, with a soft change in between. */
export const BORDER = 30;
export const REGIONS = [
  { name: 'جبال الطائفة', light: c('#fff6e6'), shadow: c('#7f8fb0'), rim: c('#ffffff'), fog: c('#eef1ee'), fogNear: 24, fogFar: 125, fogMax: 0.9, mist: 0.75, ink: c('#26303a'), wash: 1, manga: 0 },
  { name: 'قارة الشياطين', light: c('#ffd9c4'), shadow: c('#3a0a14'), rim: c('#ff3b1f'), fog: c('#5a0a10'), fogNear: 34, fogFar: 210, fogMax: 0.85, mist: 0.12, ink: c('#050204'), wash: 0, manga: 1 },
];
const pair = (k) => ({ value: REGIONS.map((r) => r[k]) });
export const U = {
  uTime: SHARED.uTime, uSun: { value: new THREE.Vector3(0.45, 0.72, 0.53).normalize() }, uPx: { value: 1 },
  uLight: pair('light'), uShadow: pair('shadow'), uRim: pair('rim'), uFogC: pair('fog'),
  uFogR: { value: REGIONS.map((r) => new THREE.Vector4(r.fogNear, r.fogFar, r.fogMax, r.mist)) },
};

export const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s/.9375; }
vec2 h22(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float cracks(vec2 p){ vec2 i=floor(p), f=fract(p), mg, mr; float md=8.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), r=g+h22(i+g)-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } }
  md=8.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g=mg+vec2(x,y), r=g+h22(i+g)-f; if(dot(mr-r,mr-r)>1e-5) md=min(md,dot(.5*(mr+r),normalize(r-mr))); }
  return md; }
float regionAt(vec2 p){ return smoothstep(-${BORDER}.,${BORDER}., p.x + (fbm(p*.07)-.5)*26.); }
`;
const STYLE = /* glsl */`
uniform float uTime, uPx; uniform vec3 uSun, uLight[2], uShadow[2], uRim[2], uFogC[2]; uniform vec4 uFogR[2];
vec3 fogged(vec3 col, vec3 wp, float w){
  float d = distance(cameraPosition, wp);
  vec4 r = mix(uFogR[0], uFogR[1], w);
  float f = smoothstep(r.x, r.y, d);
  float drift = fbm(wp.xz*.035 + vec2(uTime*.02, 0.));
  f = max(f, r.w * smoothstep(3.5, -2.5, wp.y - drift*4.) * smoothstep(12., 46., d));
  return mix(col, mix(uFogC[0], uFogC[1], w), min(f, r.z));
}
/* lit: 0 shadow .. 1 sun. figure: 1 for characters, which keep the same clean style everywhere. */
vec3 stylise(vec3 base, float lit, vec3 N, vec3 V, vec3 wp, float figure){
  float w = regionAt(wp.xz); vec2 px = gl_FragCoord.xy / uPx;
  // watercolour: uneven pigment, pale wash in the light, blue-grey shade
  float pig = fbm(wp.xz*.55 + wp.y*.7), grain = fbm(px*.09);
  float eA = mix(.16 + .2*pig, .3, figure), kA = smoothstep(eA, eA + mix(.22,.05,figure), lit);
  vec3 a = base * mix(uShadow[0], uLight[0], kA);
  a = mix(a, a*(.74 + .5*pig), 1.-figure);
  a = mix(a, uFogC[0], (1.-figure)*.16*smoothstep(.45,.8,grain)*kA);
  // manga: hard light, black shade, dots on the half tone
  float kB = smoothstep(.3, .34, lit);
  vec3 b = base * mix(mix(uShadow[1], vec3(.36,.2,.26), figure), uLight[1], kB);
  vec2 q = mat2(.7071,-.7071,.7071,.7071)*px/5.; float dot_ = length(fract(q)-.5);
  float half_ = smoothstep(.62,.3,lit)*kB;
  b *= 1. - .62*(1.-figure*.55)*smoothstep(.05,-.05, dot_ - .56*half_);
  vec3 col = mix(a, b, w);
  float rim = pow(1.-max(dot(N,V),0.), 3.) * smoothstep(-.2,.6, dot(N, uSun) + .35);
  return col + mix(uRim[0]*.25, uRim[1]*.9, w) * smoothstep(.3,.5,rim) * mix(.35*smoothstep(.8,.4,N.y),.8,figure);
}`;

/**
 * Cel material. opts: figure (characters), sway (metres of wind at the top), body(glsl) edits `base` and `emit`
 * (inputs: wp world position, bind model position, N world normal, w region, vG glow attribute).
 */
export function artMaterial({ figure = 0, sway = 0, body = '', side = THREE.DoubleSide, map = null, transparent = false, glow = true, ink = true } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: glow, side, map, transparent, alphaTest: map && !transparent ? 0.4 : 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${glow ? 'attribute float aGlow;' : ''} varying float vG; varying vec3 vBind, vWP; uniform float uTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vG = ${glow ? 'aGlow' : '0.'}; vBind = position;
        ${sway ? `{ vec3 o = vec3(0.);
          #ifdef USE_INSTANCING
            o = instanceMatrix[3].xyz;
          #endif
          float k = position.y*position.y*${sway.toFixed(5)}; transformed.x += k*(sin(uTime*1.5 + o.x*.35 + o.z*.2) + .4*sin(uTime*3.7 + o.z)); transformed.z += k*.5*cos(uTime*1.2 + o.x*.3); }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 awp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          awp = instanceMatrix * awp;
        #endif
        vWP = (modelMatrix * awp).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vG; varying vec3 vBind, vWP;\n${NOISE}\n${STYLE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n vec3 base = diffuseColor.rgb; diffuseColor.rgb = vec3(1.);')
      .replace('#include <opaque_fragment>', `
        vec3 wp = vWP, bind = vBind, N = inverseTransformDirection(normalize(normal), viewMatrix), V = normalize(cameraPosition - wp), emit = vec3(0.);
        float w = regionAt(wp.xz), lit = reflectedLight.directDiffuse.r;
        ${body}
        outgoingLight = stylise(base, lit, N, V, wp, ${figure.toFixed(1)});
        outgoingLight = mix(outgoingLight, base*1.5, clamp(vG, 0., 1.)) + emit;
        outgoingLight = fogged(outgoingLight, wp, w);
        #include <opaque_fragment>
        ${ink ? '' : 'gl_FragColor.a = 0.; // the ink pass skips it'}`);
  };
  m.customProgramCacheKey = () => `art${figure}|${sway}|${glow}|${ink}|${body}`;
  return m;
}
