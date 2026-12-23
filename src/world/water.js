// One big toon sea: painted streaks, sun glitter and foam that breathes along every shore.
import * as THREE from 'three';
import { HALF } from './terrain.js';
import { SHARED } from './toon.js';

export function createWater(scene, ground, sky, detail) {
  const u = {
    uTime: SHARED.uTime, uShore: { value: ground.shoreTex }, uDetail: { value: detail }, uLit: sky.lit, uFog: { value: sky.fog.color }, uNF: { value: new THREE.Vector2() },
    uSky: sky.uniforms.uMid, uHor: sky.uniforms.uHor, uSun: sky.uniforms.uSun, uMoon: sky.uniforms.uMoon, uSunCol: sky.uniforms.uSunCol, uSunK: sky.uniforms.uSunK, uDeep: { value: new THREE.Color('#1f5f8f') }, uShallow: { value: new THREE.Color('#4fc4bd') },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `
      varying vec3 vW; uniform sampler2D uShore, uDetail; uniform float uTime, uSunK; uniform vec3 uLit, uFog, uSky, uHor, uSun, uMoon, uSunCol, uDeep, uShallow; uniform vec2 uNF;
      void main(){
        vec2 uv = (vW.xz + ${HALF.toFixed(1)})/${(HALF * 2).toFixed(1)};
        float inside = step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        float shore = mix(-48., (texture2D(uShore, uv).r*255.-128.)/2.6, inside); // metres, negative at sea
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        float n1 = texture2D(uDetail, vW.xz*.021 + uTime*vec2(.012,.007)).r, n2 = texture2D(uDetail, vW.xz*.034 - uTime*vec2(.009,.013)).r;
        float depth = clamp(-shore/42., 0., 1.);
        vec3 c = mix(uShallow, uDeep, smoothstep(.0,.75, depth + (n1-.5)*.12))*uLit*1.05;
        float fr = pow(1.-max(V.y,0.), 4.);
        c = mix(c, mix(uSky, uHor, .4), fr*.62);
        float ridge = 1.-smoothstep(.0,.035, abs(n1-n2));
        float calm = smoothstep(420., 60., dist);
        c += (uSky*.5+.12)*uLit*ridge*.34*calm;
        vec3 N = normalize(vec3((n1-.5)*.55, 1., (n2-.5)*.55));
        vec3 H1 = reflect(-V, N);
        float gl = dot(H1, normalize(uSun+vec3(0.,.04,0.))); float sp = texture2D(uDetail, vW.xz*vec2(.11,.17) + uTime*vec2(.03,.02)).r*texture2D(uDetail, vW.xz*.23 - uTime*.025).r; c += uSunCol*(smoothstep(.86,1.,gl)*(smoothstep(.27,.31,sp)*.65 + .2) + smoothstep(.55,1.,gl)*.1)*uSunK;
        c += vec3(.55,.6,1.)*smoothstep(.95,.99, dot(H1, uMoon))*(1.-uSunK)*.55;
        // foam: a solid lip plus two waves rolling in
        float s = -shore + (n2-.5)*7.;
        float lip = 1.-smoothstep(1.2, 2.2, s);
        float phase = fract(uTime*.085 + n1*.35), wave = phase*17.;
        float w1 = smoothstep(1.5,.0, abs(s-(17.-wave)))*sin(phase*3.1416);
        float ph2 = fract(phase+.5), w2 = smoothstep(1.3,.0, abs(s-(17.-ph2*17.)))*sin(ph2*3.1416);
        float foam = clamp(max(lip, step(.42, max(w1,w2)*(.55+n2*.8))), 0., 1.)*inside;
        c = mix(c, vec3(.97,.98,1.)*(uLit*.75+.12), foam*.92);
        float f = smoothstep(uNF.x, uNF.y, dist);
        c = mix(c, uFog, f);
        gl_FragColor = vec4(c, max(max(mix(.62,.97, smoothstep(.03,.4,depth)), foam), f));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(4200, 48).rotateX(-Math.PI / 2), mat);
  mesh.renderOrder = 1; mesh.frustumCulled = false; scene.add(mesh);
  const tint = { demon: [new THREE.Color('#4a1626'), new THREE.Color('#b0402f')], dark: [new THREE.Color('#1c0f33'), new THREE.Color('#5c2f86')], heavenly: [new THREE.Color('#5b6fc4'), new THREE.Color('#b9c8ff')], none: [new THREE.Color('#1f5f8f'), new THREE.Color('#4fc4bd')] };
  return {
    update(dt, p, zone) {
      const t = tint[zone] || tint.none, a = 1 - Math.exp(-dt * 0.8);
      u.uDeep.value.lerp(t[0], a); u.uShallow.value.lerp(t[1], a);
      u.uNF.value.set(sky.fog.near, sky.fog.far);
      mesh.position.set(Math.round(p.x / 50) * 50, 0, Math.round(p.z / 50) * 50);
    },
  };
}
