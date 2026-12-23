import * as THREE from 'three';
import { createEnemy } from '../world/models.js';
import { ENEMIES, LANDMARKS } from '../data/lore.js';
import { enemyStats, rankLetter, MAX_STAGE } from './rules.js';

const { Vector3 } = THREE;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const F = new Vector3(), W = new Vector3();

/** Shared body: health, knockback, ground contact, animation state. */
export class Foe {
  constructor(g, id, def, stage, model, boss = false) {
    Object.assign(this, { g, id, def, stage, model, boss, name: def.name, rank: rankLetter(stage), color: def.color });
    const s = enemyStats(stage, boss); this.hp = this.maxHp = s.hp; this.damage = s.damage; this.qi = s.qi;
    this.radius = model.radius; this.height = model.height; this.pos = model.group.position; this.vel = new Vector3();
    this.yaw = Math.random() * 6.28; this.hurt = 0; this.attack = -1; this.combo = 0; this.alive = true; this.dead = 0; this.air = false; this.shown = 0; this.stun = 0; this.moving = 0;
    model.group.visible = true; g.root.add(model.group);
  }
  hurtBy(dmg, kx, ky, kz) {
    this.hurt = 1; this.shown = 6; const k = this.boss ? 0.12 : 1;
    this.vel.x += kx * k; this.vel.z += kz * k; if (ky && !this.boss) { this.vel.y = ky; this.air = true; }
    if (!this.boss) this.stun = Math.max(this.stun, ky ? 0.55 : 0.16);
    this.onHurt?.(ky);
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }
  die() { if (!this.alive) return; this.alive = false; this.g.combat.cancel(this); this.g.progression.reward(this); }
  body(dt, wishX, wishZ, k = 8) {
    const { solids, world } = this.g, p = this.pos;
    if (this.stun > 0) { this.stun -= dt; wishX = wishZ = 0; k = 3; }
    const q = 1 - Math.exp(-k * dt); this.vel.x += (wishX - this.vel.x) * q; this.vel.z += (wishZ - this.vel.z) * q;
    const ox = p.x, oz = p.z; p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    let h = world.heightAt(p.x, p.z);
    if (h < 0.4) { p.x = ox; p.z = oz; this.vel.x *= -0.2; this.vel.z *= -0.2; h = world.heightAt(ox, oz); }
    solids.resolve(p, Math.min(this.radius, 1)); h = world.heightAt(p.x, p.z);
    if (this.air) { this.vel.y -= 24 * dt; p.y += this.vel.y * dt; if (p.y <= h) { p.y = h; this.air = false; this.vel.y = 0; } } else p.y = h;
    this.moving = Math.hypot(this.vel.x, this.vel.z);
  }
  turn(to, k, dt) { this.yaw = wrap(this.yaw + wrap(to - this.yaw) * (1 - Math.exp(-k * dt))); }
  animate(dt) {
    this.hurt = Math.max(0, this.hurt - dt * 4); this.shown = Math.max(0, this.shown - dt);
    this.model.group.rotation.y = this.yaw;
    this.model.update(dt, { speed: this.stun > 0 ? 0 : this.moving, grounded: !this.air, flying: false, attack: this.attack, combo: this.combo, hurt: this.hurt, dead: this.dead, meditating: false });
  }
}

// Villages are safe: nothing spawns near, chases in or stays inside.
const HAVENS = ['village', 'sect'].map((id) => { const l = LANDMARKS.find((q) => q.id === id); return { x: l.pos[0], z: l.pos[1], r: l.radius + 10 }; });
const havenAt = (x, z, pad = 0) => HAVENS.find((h) => Math.hypot(h.x - x, h.z - z) < h.r + pad);

const STYLE = {
  humanoid: { speed: 5.4, range: 2.6, wind: 0.62, rest: 1.0 }, beast: { speed: 7.6, range: 5, wind: 0.55, rest: 1.2 }, demon: { speed: 6.4, range: 7, wind: 0.78, rest: 1.1 },
  celestial: { speed: 6, range: 14, wind: 0.7, rest: 1.4 }, fox: { speed: 8, range: 13, wind: 0.75, rest: 1.3 }, dragon: { speed: 6, range: 8, wind: 0.95, rest: 1.3 },
};

class Enemy extends Foe {
  constructor(...a) { super(...a); this.style = STYLE[this.def.model]; this.state = 'idle'; this.t = Math.random() * 2; this.home = this.pos.clone(); this.aim = this.yaw; }
  onHurt(heavy) { if (this.state === 'idle') this.wake(); if (heavy && this.state === 'wind') { this.g.combat.cancel(this); this.state = 'rest'; this.t = 0.5; this.attack = -1; } }
  wake() { this.state = 'chase'; this.t = 0; for (const e of this.g.enemies.live) if (e !== this && e.state === 'idle' && e.pos.distanceTo(this.pos) < 9) { e.state = 'chase'; e.t = 0; } }

  update(dt) {
    const { player: pl, combat, world } = this.g; dt *= combat.timeAt(this.pos);
    const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), S = this.style;
    let vx = 0, vz = 0; this.t -= dt;
    const lost = pl.dead || d > 48 || havenAt(pl.pos.x, pl.pos.z);
    if (this.state === 'idle') {
      if (this.t <= 0) { this.t = 1.5 + Math.random() * 3; this.aim = Math.random() < 0.3 ? null : d < 60 && Math.random() < 0.7 ? to : this.pos.distanceTo(this.home) > 9 ? Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z) : Math.random() * 6.28; }
      if (this.aim !== null) { this.turn(this.aim, 4, dt); vx = Math.sin(this.yaw) * 2.2; vz = Math.cos(this.yaw) * 2.2; }
      if (!lost && d < 17 && Math.abs(pl.pos.y - this.pos.y) < 14) this.wake();
    } else if (lost && this.state !== 'wind') { this.state = 'idle'; this.home.copy(this.pos); }
    else if (this.state === 'chase') {
      this.turn(to, 9, dt);
      const reach = S.range + this.radius;
      if (d > reach * 0.85) { vx = dx / d * S.speed; vz = dz / d * S.speed; } else if (S.range > 9 && d < 6) { vx = -dx / d * 3; vz = -dz / d * 3; }
      if (this.t <= 0 && d < reach && this.stun <= 0 && this.g.enemies.live.filter((e) => e.state === 'wind').length < 2 && // take turns, so a pack stays readable
         (S.range > 9 || pl.pos.y - this.pos.y < 5)) this.#windup(to, d);
      // Keep a little room between pack members.
      for (const e of this.g.enemies.live) if (e !== this) { const ex = this.pos.x - e.pos.x, ez = this.pos.z - e.pos.z, q = Math.hypot(ex, ez); if (q < 2.2 && q > 0.01) { vx += ex / q * 2.5; vz += ez / q * 2.5; } }
    } else if (this.state === 'wind') {
      this.attack = Math.min(0.45, (1 - this.t / S.wind) * 0.45);
      if (this.t <= 0) { this.state = 'swing'; this.t = 0.3; }
    } else if (this.state === 'swing') { this.attack = 0.45 + (1 - Math.max(0, this.t) / 0.3) * 0.55; if (this.t <= 0) { this.attack = -1; this.state = 'rest'; this.t = S.rest * (0.7 + Math.random() * 0.6); } }
    else if (this.state === 'rest') { this.turn(to, 3, dt); if (d < 2) { vx = -dx / (d || 1) * 1.5; vz = -dz / (d || 1) * 1.5; } if (this.t <= 0) { this.state = 'chase'; this.t = 0.1; } }
    const safe = havenAt(this.pos.x, this.pos.z, 3); if (safe) { const ox = this.pos.x - safe.x, oz = this.pos.z - safe.z, o = Math.hypot(ox, oz) || 1; vx = ox / o * S.speed; vz = oz / o * S.speed; }
    this.body(dt, vx, vz, this.state === 'swing' ? 2 : 8);
    this.animate(dt);
  }
  #windup(to, d) {
    const { combat, player: pl, fx, audio } = this.g, S = this.style, D = this.damage, p = this.pos; this.state = 'wind'; this.t = S.wind; this.yaw = to; this.combo = (this.combo + 1) % 3; audio.play('warn');
    const volley = (n, fan, speed, homing) => combat.after(S.wind, () => { if (!this.alive) return; F.set(p.x, p.y + this.height * 0.65, p.z); for (let i = 0; i < n; i++) { const a = Math.atan2(pl.pos.x - p.x, pl.pos.z - p.z) + (i - (n - 1) / 2) * fan; W.set(Math.sin(a) * speed, (pl.pos.y + 1 - F.y) / Math.max(1, d) * speed, Math.cos(a) * speed); combat.shoot(this, F, W, { damage: D * 0.8, color: this.def.color, homing, life: 3 }); } });
    switch (this.def.model) {
      case 'beast': combat.hazard(this, { shape: 'line', x: p.x, z: p.z, yaw: to, len: 6.5, hw: 0.95 }, S.wind, D, { tall: 2, land: () => { this.vel.x = Math.sin(to) * 19; this.vel.z = Math.cos(to) * 19; } }); break;
      case 'demon': { const x = pl.pos.x, z = pl.pos.z; combat.hazard(this, { shape: 'circle', x, z, r: 2.7 }, S.wind, D, { land: () => { if (this.g.world.heightAt(x, z) > 0.5) { p.x = x - Math.sin(to) * 1.2; p.z = z - Math.cos(to) * 1.2; } F.set(x, this.g.world.heightAt(x, z) + 0.3, z); fx.ring(F, '#ff5a3c', 0.5, 3, 0.35); fx.burst(F, '#ff7a4a', 14, { speed: 6, up: 4, gravity: 12 }); } }); break; }
      case 'celestial': if (d < 4) combat.hazard(this, { shape: 'circle', x: p.x, z: p.z, r: 3.6 }, S.wind, D); else volley(3, 0.2, 15, 0.5); break;
      case 'fox': volley(5, 0.32, 13, 1.4); break;
      case 'dragon': combat.hazard(this, { shape: 'cone', x: p.x, z: p.z, yaw: to, r: 10.5, half: 0.48 }, S.wind, D * 1.2, { land: () => { F.set(p.x + Math.sin(to) * 1.5, p.y + this.height * 0.5, p.z + Math.cos(to) * 1.5); for (let i = 0; i < 26; i++) { const a = to + (Math.random() - 0.5) * 0.9, v = 12 + Math.random() * 14; fx.emit(F.x, F.y, F.z, Math.sin(a) * v, -1.5, Math.cos(a) * v, i % 3 ? '#b04bff' : '#ff6a4a', 0.7, 0.6); } } }); break;
      default: combat.hazard(this, { shape: 'cone', x: p.x, z: p.z, yaw: to, r: 3.5, half: 0.85 }, S.wind, D);
    }
  }
}

export class Enemies {
  constructor(g) { this.g = g; this.live = []; this.dying = []; this.pool = new Map(); this.t = 1; }
  get cap() { return this.g.settings.quality === 'low' ? 9 : 14; }
  #model(id) { return this.pool.get(id)?.pop() || createEnemy(ENEMIES[id].model, ENEMIES[id].color, 1); }
  #store(e) { e.model.group.visible = false; e.model.group.removeFromParent(); let l = this.pool.get(e.id); if (!l) this.pool.set(e.id, l = []); l.push(e.model); }
  clear() { for (const e of [...this.live, ...this.dying]) { this.g.combat.cancel(e); this.#store(e); } this.live = []; this.dying = []; this.t = 1; }

  spawn(id, x, z, stage) {
    const model = this.#model(id); model.group.position.set(x, this.g.world.heightAt(x, z), z);
    const e = new Enemy(this.g, id, ENEMIES[id], Math.min(MAX_STAGE, stage), model); this.live.push(e);
    W.copy(e.pos).y += 1; this.g.fx.burst(W, e.color, 10, { speed: 3, life: 0.5, size: 0.35 }); return e;
  }
  #trySpawn() {
    const { player: pl, world, save, cam } = this.g, land = world.continentAt(pl.pos.x, pl.pos.z); if (!land) return;
    const pool = Object.entries(ENEMIES).filter(([, d]) => d.biomes.includes(land)); if (!pool.length) return;
    let fit = pool.filter(([, d]) => d.stage <= save.stage + 1); if (!fit.length) fit = [pool.reduce((a, b) => (a[1].stage <= b[1].stage ? a : b))];
    fit.sort((a, b) => b[1].stage - a[1].stage); fit = fit.slice(0, 2);
    const [id, def] = fit[Math.random() < 0.65 ? 0 : fit.length - 1];
    for (let i = 0; i < 6; i++) {
      const a = cam.yaw + (Math.random() - 0.5) * 4.4, d = 26 + Math.random() * 32, x = pl.pos.x + Math.sin(a) * d, z = pl.pos.z + Math.cos(a) * d;
      if (world.continentAt(x, z) !== land || world.heightAt(x, z) < 1) continue;
      if (LANDMARKS.some((l) => Math.hypot(world.landmarks[l.id].position.x - x, world.landmarks[l.id].position.z - z) < l.radius + 6) || havenAt(x, z, 14)) continue;
      const n = Math.min(1 + Math.floor(Math.random() * 3), this.cap - this.live.length);
      for (let j = 0; j < n; j++) {
        const px = x + (Math.random() - 0.5) * 7, pz = z + (Math.random() - 0.5) * 7; if (world.heightAt(px, pz) < 1) continue;
        this.spawn(id, px, pz, Math.max(def.stage, Math.min(def.stage + 4, save.stage + Math.floor(Math.random() * 3) - 1)));
      }
      return;
    }
  }
  update(dt) {
    const pl = this.g.player;
    if ((this.t -= dt) <= 0) { this.t = this.live.length < 4 ? 0.7 : 2.4; if (this.live.length < this.cap && !pl.dead && !this.g.bosses.engaged) this.#trySpawn(); }
    for (const e of [...this.live]) {
      if (e.alive) { e.update(dt); if (Math.hypot(e.pos.x - pl.pos.x, e.pos.z - pl.pos.z) > 95) { this.g.combat.cancel(e); this.live.splice(this.live.indexOf(e), 1); this.#store(e); } }
      else { this.live.splice(this.live.indexOf(e), 1); this.dying.push(e); e.attack = -1; }
    }
    for (const e of [...this.dying]) {
      e.dead = Math.min(1, e.dead + dt / 0.7); e.body(dt, 0, 0, 4); e.animate(dt); e.fade = (e.fade || 0) + dt;
      if (e.fade > 1.3) { W.copy(e.pos).y += 0.5; this.g.fx.burst(W, e.color, 14, { speed: 2.5, up: 2, life: 0.7, size: 0.35 }); this.dying.splice(this.dying.indexOf(e), 1); this.#store(e); }
    }
  }
}
