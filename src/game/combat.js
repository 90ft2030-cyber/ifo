import * as THREE from 'three';
import { glow } from './fx.js';

const { Vector3 } = THREE;
const A = new Vector3();
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Hits, telegraphed hazards, projectiles, hit stop. Works on "foes": enemies and bosses alike. */
export class Combat {
  constructor(g) { this.g = g; this.hazards = []; this.shots = []; this.queue = []; this.stop = 0; this.slow = null; }

  *foes() { yield* this.g.enemies.live; const b = this.g.bosses.current; if (b?.alive) yield b; }

  /** Time multiplier of the frozen-time field at a point. */
  timeAt(p) { const s = this.slow; return s && Math.hypot(p.x - s.x, p.z - s.z) < s.r ? 0.12 : 1; }

  nearest(from, range, yaw = null, half = Math.PI) {
    let best = null, score = Infinity;
    for (const f of this.foes()) {
      const dx = f.pos.x - from.x, dz = f.pos.z - from.z, d = Math.hypot(dx, dz) - f.radius;
      if (d > range || Math.abs(f.pos.y + f.height / 2 - from.y - 1) > range * 0.8 + f.height / 2) continue;
      const off = yaw === null ? 0 : Math.abs(angle(Math.atan2(dx, dz) - yaw));
      if (off > half && d > 1.5) continue;
      const s = d + off * 3;
      if (s < score) { score = s; best = f; }
    }
    return best;
  }

  /** Player hits a foe. */
  strike(foe, amount, { from = this.g.player.pos, knock = 4, up = 0, color = '#ffffff', stop = 0, heavy = false, sound = true } = {}) {
    if (!foe.alive) return;
    const g = this.g, pl = g.player, crit = Math.random() < 0.12;
    const dmg = Math.max(1, Math.round(amount * pl.power() * (0.93 + Math.random() * 0.14) * (crit ? 1.6 : 1)));
    if (foe.boss) g.net?.hitBoss(foe, Math.min(dmg, foe.hp));
    foe.hp -= dmg;
    if (pl.demon > 0) pl.heal(Math.min(dmg * 0.12, pl.maxHp * 0.03));
    A.set(foe.pos.x, foe.pos.y + foe.height * 0.62, foe.pos.z);
    g.fx.burst(A, color, heavy || crit ? 18 : 10, { speed: heavy ? 11 : 7, size: 0.24, life: 0.4, gravity: 9, spread: 0.3 });
    g.fx.ring(A, color, 0.2, heavy || crit ? 2.6 : 1.5, 0.22, 0.25, 0.7);
    g.hud.number(A, dmg, crit ? 'crit' : 'dmg');
    if (sound) g.audio.play(crit ? 'crit' : 'hit');
    this.stop = Math.max(this.stop, stop * (crit ? 1.4 : 1)); g.cam.shake(stop * 3.2 + (crit ? 0.1 : 0));
    const dx = foe.pos.x - from.x, dz = foe.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    foe.hurtBy(dmg, dx / l * knock, up, dz / l * knock);
  }
  blast(x, z, y, r, amount, o = {}) {
    let n = 0;
    for (const f of [...this.foes()]) if (Math.hypot(f.pos.x - x, f.pos.z - z) < r + f.radius && Math.abs(f.pos.y + f.height / 2 - y) < r + f.height / 2 + 1.5) { this.strike(f, amount, { from: { x, z }, ...o }); n++; }
    return n;
  }
  after(t, fn) { this.queue.push({ t, fn }); }

  /** Ground attack with a visible warning. shape: circle {r,r0} | cone {r,half,yaw} | line {len,hw,yaw} */
  hazard(owner, h, wind, damage, { color = '#ff3b2f', tall = 3.6, land = null } = {}) {
    this.hazards.push({ owner, ...h, wind, t: 0, damage, tall, land, color, mark: this.g.fx.telegraph(h, color) });
  }
  inside(h, p) {
    const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz), pad = 0.3;
    if (h.shape === 'line') { const s = Math.sin(h.yaw), c = Math.cos(h.yaw), l = dx * s + dz * c, w = dx * c - dz * s; return l > -pad && l < h.len + pad && Math.abs(w) < h.hw + pad; }
    if (h.shape === 'cone') return d < h.r + pad && (d < 1.2 || Math.abs(angle(Math.atan2(dx, dz) - h.yaw)) < h.half + 0.08);
    return d < h.r + pad && d > (h.r0 || 0) - pad;
  }
  shoot(owner, from, vel, { damage, r = 0.55, color = '#ff5566', life = 5, homing = 0 }) {
    const m = new THREE.Group();
    m.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.55, 1), glow('#ffffff', 1, false)), new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), glow(color, 0.75, false)));
    m.position.copy(from); this.g.root.add(m);
    this.shots.push({ owner, m, vel: vel.clone(), damage, r, color, life, homing });
  }
  #dropShot(s) { s.m.removeFromParent(); for (const c of s.m.children) { c.geometry.dispose(); c.material.dispose(); } }
  cancel(owner) {
    this.hazards = this.hazards.filter((h) => h.owner !== owner || (h.mark.end(), false));
    this.shots = this.shots.filter((s) => s.owner !== owner || (this.#dropShot(s), false));
  }
  clear() { for (const h of this.hazards) h.mark.end(); for (const s of this.shots) this.#dropShot(s); this.hazards = []; this.shots = []; this.queue = []; this.slow = null; this.stop = 0; }

  update(dt) {
    const { player: pl, fx, world } = this.g;
    if (this.slow && (this.slow.t -= dt) <= 0) this.slow = null;
    for (const q of this.queue) q.t -= dt;
    const due = this.queue.filter((q) => q.t <= 0); if (due.length) { this.queue = this.queue.filter((q) => q.t > 0); for (const q of due) q.fn(); }

    for (const h of [...this.hazards]) {
      h.t += dt * this.timeAt(h.owner.pos); h.mark.set(Math.min(1, h.t / h.wind));
      if (h.t < h.wind) continue;
      h.mark.end(); this.hazards.splice(this.hazards.indexOf(h), 1);
      h.land?.(h);
      const base = Math.max(world.heightAt(pl.pos.x, pl.pos.z), 0);
      if (this.inside(h, pl.pos) && pl.pos.y - base < h.tall) pl.hit(h.damage, h);
    }
    for (const s of [...this.shots]) {
      const k = dt * this.timeAt(s.m.position); s.life -= k;
      A.set(pl.pos.x, pl.pos.y + 1, pl.pos.z).sub(s.m.position);
      const d = A.length();
      if (s.homing) { const v = s.vel.length(); s.vel.addScaledVector(A, s.homing * k * v / Math.max(d, 0.1)).setLength(v); }
      s.m.position.addScaledVector(s.vel, k); s.m.rotation.y += k * 6;
      if (Math.random() < 0.5) fx.emit(s.m.position.x, s.m.position.y, s.m.position.z, 0, 0, 0, s.color, s.r * 0.9, 0.35);
      const hit = d < s.r + 0.75, ground = s.m.position.y < Math.max(0, world.heightAt(s.m.position.x, s.m.position.z));
      if (hit) pl.hit(s.damage, s.m.position);
      if (hit || ground || s.life <= 0) { fx.burst(s.m.position, s.color, 10, { speed: 5, life: 0.35 }); this.#dropShot(s); this.shots.splice(this.shots.indexOf(s), 1); }
    }
  }
}
