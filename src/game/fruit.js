import * as THREE from 'three';
import { FRUITS, FRUIT_STAGE, fruit, ripeness } from '../data/fruits.js';
import { glow } from './fx.js';

const V = new THREE.Vector3(), W = new THREE.Vector3(), COST = 0.16;

const part = (geo, color, o, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, glow(color, o, false)); m.position.set(x, y, z); return m; };
/** A hooded wisp that thins out to a tail, with two bright eyes. Faces +z. */
function ghost(color) {
  const g = new THREE.Group(), dark = new THREE.Color(color).multiplyScalar(0.35), pts = [[0.01, -0.95], [0.09, -0.6], [0.2, -0.2], [0.27, 0.15], [0.2, 0.42], [0.23, 0.6], [0.19, 0.8], [0.01, 0.98]].map((p) => new THREE.Vector2(...p));
  g.add(part(new THREE.LatheGeometry(pts, 14), color, 0.62), part(new THREE.SphereGeometry(0.15, 12, 9), dark, 0.95, 0, 0.63, 0.1));
  for (const k of [-1, 1]) { const arm = part(new THREE.ConeGeometry(0.08, 0.6, 7).rotateX(-1.2), color, 0.6, k * 0.29, 0.2, 0.2); g.add(part(new THREE.SphereGeometry(0.03, 6, 5), '#ffffff', 1, k * 0.06, 0.66, 0.24), arm); }
  return g;
}
function flyingSword(color) {
  const g = new THREE.Group(); g.add(part(new THREE.CylinderGeometry(0.012, 0.06, 1.05, 4).rotateX(Math.PI / 2).scale(1, 0.3, 1), color, 0.95, 0, 0, 0.3), part(new THREE.BoxGeometry(0.26, 0.05, 0.06), '#c99a3a', 1, 0, 0, -0.24), part(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 6).rotateX(Math.PI / 2), '#4a2f2a', 1, 0, 0, -0.38)); return g;
}

/** The power fruit: finding, eating and using the one ability it gives. */
export class Fruit {
  constructor(g) { this.g = g; this.cool = 0; this.fields = []; this.allies = []; this.luck = 0; this.ward = 0; this.offered = false; }
  get d() { return this.g.save.gear; }
  get eaten() { return fruit(this.d.fruit); }
  get level() { return ripeness(this.g.save.stage); }
  get total() { return this.eaten?.cd || 1; }

  clear() { for (const f of this.fields) this.#end(f); for (const a of this.allies) this.#gone(a); this.fields = []; this.allies = []; this.luck = this.ward = 0; }
  reset() { this.clear(); this.cool = 0; }

  /** A fruit you do not have yet goes in the bag; after eating one, the rest are only worth gold. */
  find() {
    const { gear, hud, audio } = this.g, d = this.d; if (d.fruit) { gear.coins(150 + this.g.save.stage * 30); return; }
    const left = FRUITS.filter((x) => !d.fruits.includes(x.id)); if (!left.length) return; const x = left[Math.floor(Math.random() * left.length)]; d.fruits.push(x.id);
    audio.play('ring'); hud.toast(`لقيت فاكهة ${x.name}. تلقاها في الشنطة`, 'gold', x.color);
  }
  eat(id) {
    const d = this.d, x = fruit(id), { player: pl, fx, hud, audio } = this.g; if (d.fruit || !d.fruits.includes(id) || this.g.save.stage < FRUIT_STAGE) return; d.fruit = id; d.fruits = []; this.cool = 0;
    fx.pillar(pl.pos, x.color, 1.6, 44, 2); V.copy(pl.pos).y += 1; fx.burst(V, x.color, 50, { speed: 10, up: 5, size: 0.3, life: 1.1 }); audio.play('quest'); hud.banner('فاكهة', x.name, x.color); this.g.persist(true);
  }

  use() {
    const { player: pl, hud, audio, combat } = this.g, x = this.eaten; if (!x || pl.dead || pl.meditating) return;
    if (this.cool > 0) { audio.play('deny'); return; } if (pl.mana < pl.maxMana * COST) { audio.play('deny'); hud.toast('المانا ما تكفي', 'deny'); return; }
    pl.mana -= pl.maxMana * COST; this.cool = x.cd; const foe = pl.lock || combat.nearest(pl.pos, 16, pl.yaw, 1.3); if (foe) { pl.yaw = Math.atan2(foe.pos.x - pl.pos.x, foe.pos.z - pl.pos.z); pl.face(pl.yaw, 0.45); }
    hud.move(x.name); audio.play('fly'); this.#cast(x, Math.max(1, this.level));
  }
  #cast(x, lv) {
    const pow = 1 + (lv - 1) * 0.3; if (x.kind === 'chaos') { const pool = FRUITS.filter((y) => y.kind !== 'chaos'); for (let i = 0; i < (lv > 2 ? 2 : 1); i++) { const y = pool[Math.floor(Math.random() * pool.length)]; this.g.hud.toast(`الفوضى: ${y.name}`, '', y.color); this.#cast(y, Math.min(2, lv)); } return; }
    this[`${x.kind}_`](x, lv, pow);
  }
  #hit(f, mul, x, o = {}) { this.g.combat.strike(f, mul, { color: x.color, heavy: true, poise: x.poise || 22, stop: 0.03, knock: x.knock || 3, ...o }); if (x.stun && f.alive && !f.boss) f.stun = Math.max(f.stun, x.stun); }
  #around(p, r, fn) { let n = 0; for (const f of [...this.g.combat.foes()]) if (f.alive && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < r + f.radius && Math.abs(f.pos.y - p.y) < r + 2) { fn(f); n++; } return n; }

  nova_(x, lv, pow) {
    const { player: pl, fx, cam, combat, audio } = this.g, r = x.r * (1 + (lv - 1) * 0.15);
    const go = (k) => {
      if (pl.dead) return; V.copy(pl.pos).y += 0.8; fx.ring(V, x.color, 0.5, r, 0.45, 0.3); fx.sphere(V, x.color, 0.6, r * 0.8, 0.4, 0.4); fx.burst(V, x.color, 40, { speed: 15, size: 0.3, life: 0.6, flat: true }); cam.shake(0.35); audio.play('boom');
      const n = this.#around(pl.pos, r, (f) => this.#hit(f, x.mul * pow * k, x)); if (x.drain) pl.heal(Math.min(0.25, n * x.drain) * pl.maxHp);
    };
    go(1); if (lv > 2) combat.after(0.55, () => go(0.6)); if (x.heal) pl.heal(pl.maxHp * x.heal * pow); if (x.ward) this.ward = pl.maxHp * x.ward * pow;
  }
  lance_(x, lv, pow) {
    const { player: pl, fx, cam } = this.g, len = x.len * (1 + (lv - 1) * 0.15), aims = lv > 2 ? [0, -0.35, 0.35] : [0]; cam.shake(0.25); if (x.stamina) pl.stamina = Math.min(100, pl.stamina + x.stamina); const done = new Set();
    for (const a of aims) {
      const s = Math.sin(pl.yaw + a), c = Math.cos(pl.yaw + a); for (let i = 1; i < 26; i++) { const q = i / 26, w = x.half * q; fx.emit(pl.pos.x + s * len * q + (Math.random() - 0.5) * w, pl.pos.y + 1.1 + (Math.random() - 0.5) * w * 0.5, pl.pos.z + c * len * q + (Math.random() - 0.5) * w, s * 9, 0.5, c * 9, x.color, 0.3 + 0.5 * q, 0.5); }
      for (const f of [...this.g.combat.foes()]) { const dx = f.pos.x - pl.pos.x, dz = f.pos.z - pl.pos.z, l = dx * s + dz * c, w = Math.abs(dx * c - dz * s); if (!done.has(f) && f.alive && l > -0.5 && l < len + f.radius && w < x.half + f.radius && Math.abs(f.pos.y - pl.pos.y) < 6) { done.add(f); this.#hit(f, x.mul * pow, x); } }
    }
  }
  chain_(x, lv, pow) {
    const { player: pl, fx, combat, audio } = this.g;
    const go = (k) => {
      const seen = new Set(); let from = V.copy(pl.pos).clone(); from.y += 1.2;
      for (let i = 0; i < x.n + (lv > 1 ? 1 : 0); i++) {
        let best = null, d = i ? 9 : 17; for (const f of combat.foes()) { const q = Math.hypot(f.pos.x - from.x, f.pos.z - from.z) - f.radius; if (f.alive && !seen.has(f) && q < d) { d = q; best = f; } } if (!best) break; seen.add(best);
        const to = new THREE.Vector3(best.pos.x, best.pos.y + best.height * 0.55, best.pos.z); for (let j = 0; j <= 14; j++) { W.lerpVectors(from, to, j / 14); const w = j % 14 ? 0.5 : 0; fx.emit(W.x + (Math.random() - 0.5) * w, W.y + (Math.random() - 0.5) * w, W.z + (Math.random() - 0.5) * w, 0, 0, 0, j % 2 ? '#ffffff' : x.color, 0.34, 0.28); } from = to; this.#hit(best, x.mul * pow * k * 0.9 ** i, x);
      }
      audio.play('hit');
    };
    go(1); if (lv > 2) combat.after(0.5, () => go(0.7));
  }
  dash_(x, lv, pow) {
    const { player: pl, fx, solids, combat, world, cam } = this.g, start = pl.pos.clone(), s = Math.sin(pl.yaw), c = Math.cos(pl.yaw), len = x.len * (1 + (lv - 1) * 0.15), hit = new Set(); let gone = 0;
    for (let l = 1; l <= len; l += 1) {
      const px = start.x + s * l, pz = start.z + c * l, y = Math.max(0, world.heightAt(px, pz)); if (Math.hypot(px, pz) > 990 || (!pl.flying && y > start.y + 1.6 + l * 0.6)) break; if (solids.near(px, pz).some((q) => Math.hypot(q.x - px, q.z - pz) < q.r + 0.4 && (pl.flying ? start.y : y) < q.top - 0.45)) break; gone = l;
    }
    if (this.g.events.gate) { const o = this.g.events.gate.o; while (gone > 0 && Math.hypot(start.x + s * gone - o.x, start.z + c * gone - o.z) > 25) gone--; }
    const line = (k) => { for (const f of [...combat.foes()]) { const dx = f.pos.x - start.x, dz = f.pos.z - start.z, l = dx * s + dz * c; if (f.alive && l > -1 && l < gone + 1.5 && Math.abs(dx * c - dz * s) < 1.8 + f.radius && Math.abs(f.pos.y - start.y) < 5) { hit.add(f); this.#hit(f, x.mul * pow * k, x); } } };
    for (let l = 0; l <= gone; l += 0.6) fx.emit(start.x + s * l, start.y + 1, start.z + c * l, 0, 0.4, 0, x.color, 0.5, 0.45); pl.place(start.x + s * gone, start.z + c * gone, pl.flying ? start.y : null); pl.invuln = Math.max(pl.invuln, 0.4); cam.shake(0.2); line(1);
    if (x.burst) { V.copy(start).y += 1; fx.sphere(V, x.color, 0.5, 6, 0.5, 0.5); this.#around(start, 5.5, (f) => this.#hit(f, x.burst * pow, x)); } if (lv > 2) combat.after(0.4, () => line(0.6));
  }
  field_(x, lv, pow) {
    const { player: pl, combat, fx } = this.g, at = pl.pos.clone(), foe = combat.nearest(pl.pos, 14, pl.yaw, 1.2); if (!x.follow && foe) at.copy(foe.pos); else if (x.ahead) { at.x += Math.sin(pl.yaw) * x.ahead; at.z += Math.cos(pl.yaw) * x.ahead; } at.y = Math.max(0, this.g.world.heightAt(at.x, at.z));
    const r = x.r * (1 + (lv - 1) * 0.15), t = x.time * (1 + (lv - 1) * 0.2), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.9, 40, 1, true), glow(x.color, 0.32)); m.position.copy(at).y += 0.4; this.g.root.add(m); fx.ring(at, x.color, 0.4, r, 0.5, 0.25);
    this.fields.push({ x, at, r, t, tick: 0.2, m, pow, lv }); if (x.slow) combat.slow = { x: at.x, z: at.z, r, t };
  }
  allies_(x, lv, pow) {
    const { player: pl } = this.g; for (const a of this.allies) this.#gone(a); this.allies = []; const n = x.n + lv - 1;
    for (let i = 0; i < n; i++) {
      const m = x.id === 'swords' ? flyingSword(x.color) : ghost(x.color);
      m.position.copy(pl.pos); this.g.root.add(m); this.allies.push({ x, m, i, n, t: 11, wait: 0.5 + i * 0.25, go: null, k: 0, from: new THREE.Vector3(), pow });
    }
    if (x.mana) pl.mana = Math.min(pl.maxMana, pl.mana + pl.maxMana * x.mana * 0.7); if (x.stun) this.#around(pl.pos, 9, (f) => { if (!f.boss) f.stun = Math.max(f.stun, x.stun); });
  }
  luck_(x, lv) { this.luck = x.time * (1 + (lv - 1) * 0.35); }

  #end(f) { f.m.removeFromParent(); f.m.geometry.dispose(); f.m.material.dispose(); }
  #gone(a) { a.m.removeFromParent(); a.m.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }

  /** The stone ward takes the blow first. Returns the damage that is left. */
  absorb(dmg) { if (this.ward <= 0) return dmg; const n = Math.min(this.ward, dmg); this.ward -= n; const p = this.g.player.pos; this.g.fx.sphere({ x: p.x, y: p.y + 1, z: p.z }, '#d0a54a', 1, 1.8, 0.25, 0.5); return dmg - n; }

  update(dt, time) {
    const { player: pl, fx, combat } = this.g; this.cool = Math.max(0, this.cool - dt); this.luck = Math.max(0, this.luck - dt);
    if (!this.offered && this.g.save.stage >= FRUIT_STAGE && !this.d.fruit) { this.offered = true; const n = 3 - this.d.fruits.length; if (n > 0) { const left = FRUITS.filter((x) => !this.d.fruits.includes(x.id)); for (let i = 0; i < n; i++) this.d.fruits.push(left.splice(Math.floor(Math.random() * left.length), 1)[0].id); this.g.persist(); } this.g.hud.toast('جسمك صار يتحمل فاكهة قوة. اخترها من الشنطة', 'gold'); }
    if (this.luck > 0 && Math.random() < dt * 14) fx.swirl(pl.pos, '#ffd84a', 0.8, 1.6, 1, { up: 2, size: 0.18 });
    for (const f of [...this.fields]) {
      f.t -= dt; if (f.x.follow) { f.at.copy(pl.pos); f.m.position.set(pl.pos.x, pl.pos.y + 0.4, pl.pos.z); } f.m.rotation.y += dt * 1.6; f.m.material.opacity = 0.32 * Math.min(1, f.t * 2);
      if (Math.random() < dt * 45) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * f.r; fx.emit(f.at.x + Math.sin(a) * q, f.at.y + 0.3, f.at.z + Math.cos(a) * q, 0, 1.6, 0, f.x.color, 0.32, 0.8); }
      if (f.x.pull) this.#around(f.at, f.r, (e) => { if (e.boss) return; const dx = f.at.x - e.pos.x, dz = f.at.z - e.pos.z, l = Math.hypot(dx, dz); if (l > 1) { e.pos.x += dx / l * f.x.pull * dt * 0.6; e.pos.z += dz / l * f.x.pull * dt * 0.6; } });
      if ((f.tick -= dt) <= 0) { f.tick = 0.6; this.#around(f.at, f.r, (e) => this.#hit(e, f.x.mul * f.pow, f.x, { heavy: false, poise: 5, stop: 0, knock: 0, sound: false })); }
      if (f.t <= 0) { if (f.lv > 2) { V.copy(f.at).y += 1; fx.sphere(V, f.x.color, 0.6, f.r, 0.5, 0.5); this.g.audio.play('boom'); this.#around(f.at, f.r, (e) => this.#hit(e, 1.8 * f.pow, f.x)); } this.#end(f); this.fields.splice(this.fields.indexOf(f), 1); }
    }
    for (const a of [...this.allies]) {
      a.t -= dt; const w = time * 1.6 + a.i / a.n * 6.28; W.set(pl.pos.x + Math.sin(w) * 1.9, pl.pos.y + 1.2 + Math.sin(time * 3 + a.i) * 0.15, pl.pos.z + Math.cos(w) * 1.9);
      if (a.go) {
        a.k += dt * 4; const f = a.go; V.set(f.pos.x, f.pos.y + f.height * 0.5, f.pos.z); a.m.lookAt(V); a.m.position.lerpVectors(a.from, V, Math.min(1, a.k)); if (Math.random() < 0.6) fx.emit(a.m.position.x, a.m.position.y, a.m.position.z, 0, 0, 0, a.x.color, 0.26, 0.3);
        if (a.k >= 1) { if (f.alive) this.#hit(f, a.x.mul * a.pow, { color: a.x.color }, { heavy: false, poise: 12, knock: 1 }); a.go = null; a.wait = 0.8; }
      } else { a.m.position.lerp(W, 1 - Math.exp(-dt * 7)); a.m.rotation.set(0, w, 0); if ((a.wait -= dt) <= 0) { const f = combat.nearest(pl.pos, 15); if (f) { a.go = f; a.k = 0; a.from.copy(a.m.position); } else a.wait = 0.3; } }
      if (a.t <= 0 || pl.dead) { fx.burst(a.m.position, a.x.color, 10, { speed: 4, life: 0.4 }); this.#gone(a); this.allies.splice(this.allies.indexOf(a), 1); }
    }
  }
}
