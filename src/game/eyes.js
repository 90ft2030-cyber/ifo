import * as THREE from 'three';

// The eyes in the sky. They open four times in the whole story: twice they close the moment you look straight at them, twice they come to save you (fate.js).
const AWAY = 620, SIZE = 210, D = new THREE.Vector3(), L = new THREE.Vector3();
const FS = `
uniform float uOpen, uTime, uK; varying vec2 vUv;
float eye(vec2 p, out vec3 col){
  float lid = (1. - p.x*p.x) * .52 * uOpen, y = abs(p.y); col = vec3(0.);
  if (abs(p.x) > 1.) return 0.;
  float inside = smoothstep(lid + .015, lid - .03, y), edge = smoothstep(.12, .0, abs(y - lid)) * smoothstep(1., .8, abs(p.x));
  float r = length(p*vec2(1., 1.02)), a = atan(p.y, p.x);
  vec3 iris = mix(vec3(1., .78, .25), vec3(.75, .05, .03), smoothstep(.1, .42, r)) * (.75 + .35*sin(a*26. + sin(r*30.)*1.5));
  vec3 white = mix(vec3(.13, .02, .04), vec3(.02, 0., .015), smoothstep(.4, 1., r));
  col = mix(iris, white, smoothstep(.40, .44, r));
  col *= 1. - smoothstep(.075, .045, abs(p.x) + y*y*.22) * smoothstep(.42, .36, y);   // slit
  col += vec3(1., .3, .12) * edge * .9;
  return max(inside, edge);
}
void main(){
  vec2 p = (vUv - .5)*vec2(5.2, 2.6), q = p; q.x = abs(q.x) - 1.42; q = mat2(.985, -.17, .17, .985)*q;
  vec3 c; float a = eye(q, c), glow = exp(-dot(q*vec2(.9, 1.5), q*vec2(.9, 1.5))*1.6)*.5*uOpen;
  c = mix(vec3(.9, .16, .08), c, a); a = max(a, glow*smoothstep(1.3, .7, abs(p.y))*smoothstep(2.6, 2.1, abs(p.x)));
  gl_FragColor = vec4(c, a*uK); if (gl_FragColor.a < .004) discard;
  #include <colorspace_fragment>
}`;

export class Eyes {
  constructor(g) { this.g = g; this.mesh = null; this.t = 0; this.k = 0; this.gaze = 0; this.closing = false; this.wait = 0; }
  get on() { return !!this.mesh; }
  reset() { this.#drop(); this.wait = 5; }
  #drop() { if (!this.mesh) return; this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; }

  close() { this.closing = true; }
  /** Where one of the two eyes is, k = -1 or 1. */
  at(k) { return this.mesh ? this.mesh.localToWorld(new THREE.Vector3(k * SIZE * 0.54, 0, 0)) : new THREE.Vector3(0, 300, 0); }
  /** stay: look on until close() is called. */
  open(stay = false) {
    this.#drop(); this.stay = stay; const { cam, root, audio, save } = this.g, m = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 2, SIZE), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: FS, uniforms: { uOpen: { value: 0 }, uTime: { value: 0 }, uK: { value: 0 } }, transparent: true, depthWrite: false, fog: false }));
    m.frustumCulled = false; m.renderOrder = -50; this.yaw = cam.yaw + 0.12; this.t = 0; this.k = 0; this.gaze = 0; this.closing = false; root.add(m); audio.play('witch'); this.g.hud.toast('سكت كل شي... أحد يناظرك من فوق', 'boss'); save.gear.eyes = Math.min(4, (save.gear.eyes || 0) + 1); this.g.persist();
  }
  /** Is it time for the next of the four? */
  #due() {
    const { save, player: pl, combat, bosses, events } = this.g, n = save.gear.eyes || 0; if (n > 1 || !pl.grounded || pl.dead || bosses.engaged || events.gate || events.trial || this.g.fate.doom || combat.chainT > 0) return false;
    if (n === 0) return save.quest > 0; return !!save.gear.fruit;
  }
  update(dt) {
    if (!this.mesh) { if ((this.wait -= dt) <= 0) { this.wait = 2; if (this.#due()) { this.open(); this.wait = 40; } } return; }
    const { cam } = this.g, c = cam.cam, u = this.mesh.material.uniforms; this.t += dt; if (!this.stay && this.t > 11) this.closing = true;
    D.set(Math.sin(this.yaw), 0.235, Math.cos(this.yaw)).normalize(); this.mesh.position.copy(c.position).addScaledVector(D, AWAY); this.mesh.lookAt(c.position); c.getWorldDirection(L);
    if (!this.stay && this.t > 1.6 && L.dot(D) > 0.965) this.gaze += dt; if (this.gaze > 0.7) this.closing = true;
    this.k = Math.max(0, Math.min(1, this.k + dt * (this.closing ? -7 : 0.7))); u.uOpen.value = this.k * this.k * (3 - 2 * this.k) * (Math.sin(this.t * 1.7) > 0.985 ? 0.3 : 1); u.uK.value = Math.min(1, this.k * 3); u.uTime.value = this.t;
    if (this.closing && this.k <= 0) this.#drop();
  }
}
