import { Vector3 } from 'three';
import { createEnemy } from '../world/models.js';
import { BOSSES } from '../data/lore.js';
import { Foe } from './enemies.js';
import { difficulty } from './moves.js';

const A = new Vector3(), B = new Vector3();
const TAU = Math.PI * 2;

// Each boss: opening moves, moves added from phase two (66% health; phase three at 33%), body size and pace.
const KIT = {
  earth: { scale: 1.8, speed: 4.6, rest: 1.05, moves: ['slam', 'fangs', 'charge', 'flurry'], fury: ['quake', 'rain', 'pursuit'] },
  storm: { scale: 1.7, speed: 6.2, rest: 0.95, moves: ['orbs', 'dash', 'rain', 'flurry'], fury: ['ringout', 'crossfire', 'spiral'] },
  demon: { scale: 1.8, speed: 7, rest: 0.85, moves: ['flurry', 'leap', 'orbs', 'claw'], fury: ['rain', 'ringout', 'pursuit'] },
  light: { scale: 1.8, speed: 6.5, rest: 0.8, moves: ['beam', 'rain', 'flurry', 'dash'], fury: ['crossfire', 'orbs', 'spiral'] },
  void: { scale: 1.3, speed: 7, rest: 0.75, moves: ['breath', 'blink', 'rain', 'pursuit'], fury: ['ringout', 'spiral', 'crossfire'] },
  ruin: { scale: 1.6, speed: 8, rest: 0.62, moves: ['flurry', 'blink', 'gaze', 'collapse', 'dash'], fury: ['crossfire', 'spiral', 'pursuit', 'ringout', 'collapse'] },
  gate: { scale: 1.8, speed: 7.6, rest: 0.65, moves: ['flurry', 'dash', 'ringout', 'blink'], fury: ['rain', 'crossfire', 'spiral', 'pursuit'] },
};

class Boss extends Foe {
  constructor(g, id, spot) {
    const def = BOSSES[id], kit = KIT[id], model = createEnemy(def.model, def.color, kit.scale);
    model.group.position.copy(spot); super(g, id, def, def.stage, model, true);
    this.kit = kit; this.spot = spot.clone(); this.lair = g.world.landmarks[def.landmark].radius; this.t = 1.2; this.phase = 1; this.last = null; this.busy = 0; this.engaged = false; this.swingT = 0; this.swingMax = 1; this.yaw = Math.PI; this.spin = 0; this.side = 1; this.links = 0;
  }
  die() { if (this.id === 'ruin' && this.alive && !this.g.fate.awake) { this.hp = Math.max(this.hp, 1); if (!this.g.fate.fall()) this.reset(); return; } super.die(); } // he falls only to the awakened blood weapon
  update(dt) {
    const { player: pl, combat, world, hud, audio, fx, cam } = this.g;
    if (!this.alive) {
      this.dead = Math.min(1, this.dead + dt / 1.4); this.fade = (this.fade || 0) + dt; this.attack = -1; this.body(dt, 0, 0); this.animate(dt);
      if (Math.random() < dt * 30) { A.copy(this.pos).y += Math.random() * this.height; fx.burst(A, this.color, 3, { speed: 3, up: 4, life: 0.9, size: 0.4 }); }
      return;
    }
    dt *= combat.timeAt(this.pos) < 1 ? 0.35 : 1;                // rulers resist frozen time
    if (this.pause) { this.body(dt, 0, 0); this.animate(dt); return; }
    this.tickPoise(dt);
    const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, to = Math.atan2(dx, dz);
    const away = Math.hypot(pl.pos.x - this.spot.x, pl.pos.z - this.spot.z);
    if (!this.engaged) {
      if (!pl.dead && (away < Math.min(26, this.lair) || this.hp < this.maxHp) && Math.abs(pl.pos.y - this.pos.y) < 22) { this.engaged = true; this.t = 1.5; audio.play('roar'); cam.shake(0.5); if (this.id === 'ruin') this.g.fate.meet(this); else hud.toast(this.name, 'boss'); hud.boss(this); }
      this.turn(to, 1.5, dt); this.body(dt, 0, 0); this.animate(dt); return;
    }
    if (pl.dead || away > this.lair + 45) { this.reset(); return; }

    if (this.broken > 0) { this.attack = -1; this.swingT = 0; this.busy = 0; this.t = 0.5; this.body(dt, 0, 0); this.animate(dt); return; }
    if (this.id === 'ruin' && !this.g.fate.awake && this.hp <= this.maxHp * 0.36) { this.g.fate.fall(); return; } // the story: he strikes you down first
    const want = this.hp > this.maxHp * 0.66 ? 1 : this.hp > this.maxHp * 0.33 ? 2 : 3;
    if (want > this.phase) {
      this.phase = want; this.poise = this.poiseMax; combat.cancel(this); this.t = 1.5; this.busy = 0; this.swingT = 0; audio.play('roar'); cam.shake(0.8); A.copy(this.pos).y += this.height / 2;
      fx.sphere(A, this.color, 1, 13, 0.7, 0.6); fx.ring(A, '#ffffff', 1, 15, 0.7); fx.pillar(this.pos, this.color, 2, 30, 1.3); fx.burst(A, this.color, 50, { speed: 14, size: 0.45 }); hud.toast(want === 3 ? `هذي كل قوة ${this.name}! الضربات تتلاحق` : `ثار غضب ${this.name}! انتبه، ضربات جديدة`, 'boss');
    }
    if (this.phase >= 2 && Math.random() < dt * 22) fx.swirl(this.pos, this.color, this.radius * 1.5, this.height, 1, { up: 3, inward: 0.1, size: 0.32 });

    let vx = 0, vz = 0; this.t -= dt; this.busy = Math.max(0, this.busy - dt);
    if (this.busy <= 0) {
      this.turn(to, 6, dt);
      if (d > this.radius + 3) { const v = this.kit.speed * (this.phase >= 2 ? 1.2 : 1) * Math.min(1, (d - this.radius - 2) / 3); vx = dx / d * v; vz = dz / d * v; }
      if (d < this.radius + 9) { if (Math.random() < dt * 0.4) this.side *= -1; const v = this.kit.speed * 0.42 * this.side; vx += dz / d * v; vz -= dx / d * v; } // circle between attacks
      if (this.t <= 0) this.#act(d, to);
    }
    const ox = this.pos.x - this.spot.x, oz = this.pos.z - this.spot.z, o = Math.hypot(ox, oz), lim = this.lair + 12; if (o > lim) { vx -= ox / o * 14; vz -= oz / o * 14; }
    if (this.swingT > 0) { this.swingT -= dt; this.attack = Math.min(1, 1 - this.swingT / this.swingMax); } else this.attack = -1;
    this.body(dt, vx, vz, 6); this.animate(dt);
    if (world.heightAt(this.pos.x, this.pos.z) < 0.3) this.pos.copy(this.spot);
  }
  reset() { if (this.id === 'ruin') this.g.fate.over(); this.pause = false; this.g.combat.cancel(this); this.engaged = false; this.hp = this.maxHp; this.phase = 1; this.links = 0; this.broken = 0; this.poise = this.poiseMax; this.pos.copy(this.spot); this.vel.set(0, 0, 0); this.busy = 0; this.swingT = 0; this.attack = -1; this.g.hud.boss(null); }

  #act(d, to) {
    const list = this.phase >= 2 ? [...this.kit.moves, ...this.kit.fury, ...this.kit.fury] : this.kit.moves;
    const high = this.g.player.pos.y - this.pos.y > 4.5;        // punish hovering out of reach
    const ok = list.filter((m) => m !== this.last && (!high || m === 'orbs') && (d < 9 || !['slam', 'claw', 'ringout', 'flurry'].includes(m)));
    const m = high ? 'orbs' : (d > 20 && Math.random() < 0.5) ? 'rain' : ok[Math.floor(Math.random() * ok.length)] || 'rain'; // no safe sniping from afar
    this.last = m; this.combo = (this.combo + 1) % 3; this.yaw = to; this.g.audio.play('warn');
    const q = [1, 0.88, 0.78][this.phase - 1] * difficulty(this.g).wind, wind = this[m](d, to, q);
    this.busy = wind + 0.35; this.t = this.busy + this.kit.rest * q; this.swingMax = this.swingT = wind / 0.45;
    if (this.links < this.phase - 1 && Math.random() < (this.phase === 3 ? 0.7 : 0.5)) { this.links++; this.t = this.busy + 0.12; } else this.links = 0; // later phases chain attacks
  }
  #haz(h, wind, mul, o) { this.g.combat.hazard(this, h, wind, this.damage * mul, { ...o }); }
  #quake(x, z, r) { const { fx, cam, audio, world } = this.g; B.set(x, Math.max(0, world.heightAt(x, z)) + 0.4, z); fx.ring(B, this.color, 0.6, r * 1.1, 0.4); fx.burst(B, this.color, 18, { speed: r * 1.8, up: 6, gravity: 14, size: 0.42 }); cam.shake(0.22); audio.play('boom'); }

  slam(d, to, q) { const r = 7.2, w = 1.05 * q, { x, z } = this.pos; this.#haz({ shape: 'circle', x, z, r }, w, 1.2, { land: () => this.#quake(x, z, r) }); return w; }
  claw(d, to, q) { const w = 0.8 * q, { x, z } = this.pos, r = 6.4 + this.radius; this.#haz({ shape: 'cone', x, z, yaw: to, r, half: 1.05 }, w, 1, { land: () => { this.g.audio.play('swing2'); this.g.fx.slash({ pos: this.pos, yaw: to }, 0, this.color, 0.4, r / 3.1); } }); return w; }
  get #open() { return this.alive && this.engaged && this.broken <= 0; }
  /** Three or four stepping cuts, each re-aimed at the player. */
  flurry(d, to, q) {
    const w = 0.72 * q, gap = 0.46 * q, r = 5.4 + this.radius, n = this.phase >= 3 ? 4 : 3, { combat, player: pl, audio, fx } = this.g;
    for (let i = 0; i < n; i++) combat.after(i ? w + (i - 1) * gap : 0, () => {
      if (!this.#open) return;
      const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, yaw = Math.atan2(dx, dz), step = i && Math.hypot(dx, dz) > r * 0.6, last = i === n - 1;
      this.yaw = yaw; this.combo = i % 3; if (i) this.swingMax = this.swingT = gap / 0.45;
      if (step) { this.vel.x = Math.sin(yaw) * 14; this.vel.z = Math.cos(yaw) * 14; }
      const k = step ? 1.8 : 0; this.#haz({ shape: 'cone', x: this.pos.x + Math.sin(yaw) * k, z: this.pos.z + Math.cos(yaw) * k, yaw, r, half: last ? 1.3 : 0.8 }, i ? gap : w, last ? 1.1 : 0.75, { land: () => { audio.play('swing2'); fx.slash({ pos: this.pos, yaw }, i % 2, this.color, 0.35, r / 3.1); } });
    });
    return w + (n - 1) * gap;
  }
  /** Blasts that keep landing where the player is running. */
  pursuit(d, to, q) {
    const n = this.phase >= 3 ? 7 : 5, gap = 0.34 * q, { combat, player: pl } = this.g;
    for (let i = 0; i < n; i++) combat.after(i * gap, () => {
      if (!this.#open) return;
      const x = pl.pos.x + pl.vel.x * 0.35, z = pl.pos.z + pl.vel.z * 0.35;
      this.#haz({ shape: 'circle', x, z, r: 2.9 }, 0.78 * q, 0.85, { land: () => { A.set(x, Math.max(0, this.g.world.heightAt(x, z)), z); this.g.fx.pillar(A, this.color, 1.1, 12, 0.4); this.#quake(x, z, 2.9); } });
    });
    return n * gap + 0.4;
  }
  /** Rotating waves of orbs in every direction. */
  spiral(d, to, q) {
    const n = this.phase >= 3 ? 5 : 4, a0 = Math.random() * TAU, { combat, audio } = this.g;
    for (let i = 0; i < n; i++) combat.after(0.7 * q + i * 0.38, () => {
      if (!this.#open) return;
      audio.play('swing2'); A.set(this.pos.x, Math.max(this.pos.y, 0) + 1.2, this.pos.z);
      for (let k = 0; k < 12; k++) { const a = a0 + i * 0.26 + k * TAU / 12; B.set(Math.sin(a) * 10.5, 0, Math.cos(a) * 10.5); combat.shoot(this, A, B, { damage: this.damage * 0.65, r: 0.6, color: this.color, life: 2.6 }); }
    });
    return 0.7 * q + n * 0.38;
  }
  fangs(d, to, q) {
    const w = 0.95 * q, { x, z } = this.pos;
    for (const a of [-0.42, 0, 0.42]) this.#haz({ shape: 'line', x, z, yaw: to + a, len: 21, hw: 1.5 }, w, 1, { land: () => { for (let l = 3; l < 21; l += 3) { A.set(x + Math.sin(to + a) * l, 0, z + Math.cos(to + a) * l); A.y = this.g.world.heightAt(A.x, A.z); this.g.fx.burst(A, this.color, 7, { speed: 4, up: 10, gravity: 18, size: 0.5 }); } this.g.cam.shake(0.2); if (!a) this.g.audio.play('earth'); } });
    return w;
  }
  charge(d, to, q) { return this.dash(d, to, q * 1.15); }
  dash(d, to, q) { const w = 0.8 * q, len = Math.min(24, d + 7), { x, z } = this.pos; this.#haz({ shape: 'line', x, z, yaw: to, len, hw: 1.3 + this.radius * 0.6 }, w, 1.15, { land: () => { const k = len * 6.2; this.vel.x = Math.sin(to) * k; this.vel.z = Math.cos(to) * k; this.g.audio.play('swing2'); this.g.cam.shake(0.25); for (let l = 0; l < len; l += 1.5) { A.set(x + Math.sin(to) * l, this.pos.y + 1.2, z + Math.cos(to) * l); this.g.fx.burst(A, this.color, 4, { speed: 2.5, size: 0.4 }); } } }); return w; }
  leap(d, to, q) { const w = 1.05 * q, { x, z } = this.g.player.pos, r = 5; this.#haz({ shape: 'circle', x, z, r }, w, 1.2, { land: () => { this.pos.x = x - Math.sin(to) * 1.5; this.pos.z = z - Math.cos(to) * 1.5; this.#quake(x, z, r); } }); return w; }
  blink(d, to, q) {
    const { player: pl, fx, audio } = this.g; A.copy(this.pos).y += this.height / 2; fx.sphere(A, this.color, 3, 0.2, 0.35, 0.8); audio.play('void');
    const a = pl.yaw + Math.PI, x = pl.pos.x + Math.sin(a) * 3.5, z = pl.pos.z + Math.cos(a) * 3.5; if (this.g.world.heightAt(x, z) > 0.6) { this.pos.x = x; this.pos.z = z; this.pos.y = this.g.world.heightAt(x, z); }
    this.yaw = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z); A.copy(this.pos).y += this.height / 2; fx.sphere(A, this.color, 0.2, 3.5, 0.35, 0.8); return this.claw(d, this.yaw, q * 1.15);
  }
  rain(d, to, q) {
    const pl = this.g.player, w = 1.1 * q, n = this.phase >= 2 ? 7 : 4;
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, k = i ? 3 + Math.random() * 8 : 0, x = pl.pos.x + Math.sin(a) * k + (i ? 0 : pl.vel.x * 0.3), z = pl.pos.z + Math.cos(a) * k + (i ? 0 : pl.vel.z * 0.3), r = 3.1; this.#haz({ shape: 'circle', x, z, r }, w + i * 0.13, 1, { land: () => { A.set(x, Math.max(0, this.g.world.heightAt(x, z)), z); this.g.fx.pillar(A, this.color, 1.3, 15, 0.45); this.#quake(x, z, r); } }); }
    return w;
  }
  quake(d, to, q) { const { x, z } = this.pos, w = 1 * q; [[0, 5.5], [5.5, 11], [11, 17]].forEach(([r0, r], i) => this.#haz({ shape: 'circle', x, z, r0, r }, w + i * 0.5, 1.1, { tall: 1.1, land: () => this.#quake(x, z, r) })); return w + 0.6; }
  ringout(d, to, q) { const { x, z } = this.pos, w = 1.15 * q, r0 = this.radius + 2.6; this.#haz({ shape: 'circle', x, z, r0, r: 15 }, w, 1.25, { tall: 1.4, land: () => { this.g.fx.slash({ pos: this.pos, yaw: to }, 0, this.color, 0.45, 4.4); this.#quake(x, z, 14); } }); return w; }
  beam(d, to, q) { const w = 0.95 * q, { x, z } = this.pos, y = this.pos.y + this.height * 0.55; this.#haz({ shape: 'line', x, z, yaw: to, len: 34, hw: 1.7 }, w, 1.2, { land: () => { for (let l = 1; l < 34; l += 0.9) { A.set(x + Math.sin(to) * l, y - 0.5, z + Math.cos(to) * l); this.g.fx.burst(A, this.color, 3, { speed: 2.5, size: 0.6, life: 0.5 }); } this.g.audio.play('light'); this.g.cam.shake(0.35); } }); return w; }
  crossfire(d, to, q) { const w = 1.1 * q, { x, z } = this.g.player.pos, a = Math.random() * 3; for (let i = 0; i < 3; i++) { const yaw = a + i * Math.PI / 3, len = 26; this.#haz({ shape: 'line', x: x - Math.sin(yaw) * len / 2, z: z - Math.cos(yaw) * len / 2, yaw, len, hw: 1.2 }, w + i * 0.22, 1, { land: (h) => { for (let l = 0; l < len; l += 1.6) { A.set(h.x + Math.sin(yaw) * l, 0, h.z + Math.cos(yaw) * l); A.y = Math.max(0, this.g.world.heightAt(A.x, A.z)) + 0.8; this.g.fx.burst(A, this.color, 3, { speed: 3, up: 4, size: 0.5 }); } this.g.audio.play('light'); this.g.cam.shake(0.2); } }); } return w; }
  /** Everything far from him burns, then everything near. */
  collapse(d, to, q) { const { x, z } = this.pos, w = 1.25 * q, r = 7.5; this.#haz({ shape: 'circle', x, z, r0: r, r: 30 }, w, 1.2, { land: () => this.#quake(x, z, 26) }); this.#haz({ shape: 'circle', x, z, r }, w + 1.05 * q, 1.2, { land: () => this.#quake(x, z, r) }); return w + 1.05 * q; }
  /** Lines of light that fall across the player one after the other. */
  gaze(d, to, q) {
    const n = this.phase >= 2 ? 6 : 4, gap = 0.42 * q, { combat, player: pl } = this.g;
    for (let i = 0; i < n; i++) combat.after(i * gap, () => {
      if (!this.#open) return; const yaw = to + (i % 2 ? 1 : -1) * (0.5 + Math.random() * 0.5), len = 30, x = pl.pos.x + pl.vel.x * 0.3 - Math.sin(yaw) * len / 2, z = pl.pos.z + pl.vel.z * 0.3 - Math.cos(yaw) * len / 2;
      this.#haz({ shape: 'line', x, z, yaw, len, hw: 1.3 }, 0.85 * q, 0.9, { land: () => { for (let l = 0; l < len; l += 2) { A.set(x + Math.sin(yaw) * l, 0, z + Math.cos(yaw) * l); A.y = Math.max(0, this.g.world.heightAt(A.x, A.z)) + 0.6; this.g.fx.burst(A, this.color, 3, { speed: 3, up: 6, size: 0.45 }); } this.g.audio.play('light'); this.g.cam.shake(0.2); } });
    });
    return n * gap + 0.3;
  }
  breath(d, to, q) { const w = 1 * q, { x, z } = this.pos, r = 15; this.#haz({ shape: 'cone', x, z, yaw: to, r, half: 0.55 }, w, 1.2, { land: () => { this.g.audio.play('storm'); this.g.cam.shake(0.3); for (let i = 0; i < 50; i++) { const a = to + (Math.random() - 0.5) * 1.05, v = 14 + Math.random() * 20; this.g.fx.emit(x + Math.sin(to) * 2, this.pos.y + this.height * 0.5, z + Math.cos(to) * 2, Math.sin(a) * v, -2, Math.cos(a) * v, i % 4 ? this.color : '#ffffff', 0.8, 0.7); } } }); return w; }
  orbs(d, to, q) {
    const { combat, player: pl, audio } = this.g, w = 0.75 * q, n = this.phase >= 2 ? 9 : 6;
    combat.after(w, () => { if (!this.alive) return; audio.play('swing2'); A.copy(this.pos).y += this.height * 0.6; const v = 13, D = Math.max(1, A.distanceTo(pl.pos));
      for (let i = 0; i < n; i++) { const a = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z) + (i - (n - 1) / 2) * 0.3; B.set(Math.sin(a) * v, (pl.pos.y + 1 - A.y) / D * v, Math.cos(a) * v); combat.shoot(this, A, B, { damage: this.damage * 0.75, r: 0.7, color: this.color, homing: 0.9, life: 4.5 }); } });
    return w;
  }
}

export class Bosses {
  constructor(g) { this.g = g; this.current = null; }
  get engaged() { return !!this.current?.engaged && this.current.alive; }
  spot(id) { return this.g.world.landmarks[BOSSES[id].landmark].position; }
  clear() { if (this.current) { if (this.current.id === 'ruin') this.g.fate.over(); this.g.combat.cancel(this.current); this.current.model.group.removeFromParent(); this.current = null; } this.g.hud.boss(null); }
  summon(id) { this.clear(); this.current = new Boss(this.g, id, this.spot(id)); return this.current; }
  update(dt) {
    const { player: pl, save } = this.g, b = this.current;
    if (b) {
      b.update(dt);
      if (b.fade > 2.6 || (!b.engaged && Math.hypot(pl.pos.x - b.spot.x, pl.pos.z - b.spot.z) > 230)) this.clear();
      return;
    }
    for (const id of Object.keys(BOSSES)) { if (save.bosses.includes(id) || (id === 'ruin' && !this.g.fate.waiting)) continue; const s = this.spot(id); if (Math.hypot(pl.pos.x - s.x, pl.pos.z - s.z) < 180) { this.summon(id); return; } }
  }
}
