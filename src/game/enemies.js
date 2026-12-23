import * as THREE from 'three';
import { createEnemy } from '../world/models.js';
import { ENEMIES, LANDMARKS } from '../data/lore.js';
import { enemyStats, rankLetter, MAX_STAGE } from './rules.js';
import { difficulty, POISE, BOSS_POISE, ELITES } from './moves.js';

const { Vector3 } = THREE;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const F = new Vector3(), W = new Vector3();

/** Shared body: health, posture, knockback, ground contact, animation state. */
export class Foe {
  constructor(g, id, def, stage, model, boss = false) {
    Object.assign(this, { g, id, def, stage, model, boss, name: def.name, rank: rankLetter(stage), color: def.color });
    const s = enemyStats(stage, boss); this.hp = this.maxHp = Math.round(s.hp * difficulty(g).hp); this.qi = s.qi;
    this.damage = s.damage * (boss ? 1 : Math.min(1, 0.7 + 0.1 * stage)); // the first stages hit softer while the player learns to dodge
    this.broken = 0; this.evade = 0; this.guarding = false; this.poiseT = 0; this.poise = this.poiseMax = boss ? BOSS_POISE : POISE[def.model] || 30;
    this.radius = model.radius; this.height = model.height; this.pos = model.group.position; this.vel = new Vector3();
    this.yaw = Math.random() * 6.28; this.hurt = 0; this.attack = -1; this.combo = 0; this.alive = true; this.dead = 0; this.air = false; this.shown = 0; this.stun = 0; this.moving = 0;
    model.group.visible = true; g.root.add(model.group);
  }
  /** Posture: hits wear it down. At zero the foe is open for a moment and takes half again as much damage. */
  takePoise(n) {
    if (!this.alive || this.broken > 0 || !(n > 0)) return;
    this.poise -= n; this.poiseT = this.boss ? 5 : 3; if (this.poise > 0) return;
    this.poise = this.poiseMax; this.broken = this.boss ? 3.4 : 1.9; this.guarding = false; this.attack = -1;
    const { combat, fx, audio, hud, cam } = this.g, at = { x: this.pos.x, y: this.pos.y + this.height * 0.6, z: this.pos.z };
    combat.cancel(this); fx.ring(at, '#ffd257', 0.3, this.height * 1.6, 0.4, 0.2, 0.9); fx.burst(at, '#ffd257', 24, { speed: 10, size: 0.24, life: 0.5, gravity: 9 });
    audio.play('shatter'); cam.shake(0.25); hud.number(at, 'انكسر التوازن', 'perfect'); this.onBreak?.();
  }
  tickPoise(dt) {
    this.evade = Math.max(0, this.evade - dt);
    if (this.broken > 0) { this.broken -= dt; return; }
    this.poiseT = Math.max(0, this.poiseT - dt); if (this.poiseT <= 0) this.poise = Math.min(this.poiseMax, this.poise + this.poiseMax * 0.4 * dt);
  }
  hurtBy(dmg, kx, ky, kz, poise = 0) {
    this.hurt = 1; this.shown = 6; this.takePoise(poise);
    const solid = poise >= 20, k = this.boss ? 0.12 : this.broken > 0 || solid ? 1 : 0.55;
    if (!this.boss && this.broken <= 0 && this.poiseMax > 60) ky = 0;         // big bodies only leave the ground once broken
    this.vel.x += kx * k; this.vel.z += kz * k; if (ky && !this.boss) { this.vel.y = ky; this.air = true; }
    if (!this.boss) this.stun = Math.max(this.stun, ky ? 0.55 : solid ? 0.22 : 0.06);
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
    this.model.update(dt, { speed: this.stun > 0 || this.broken > 0 ? 0 : this.moving, grounded: !this.air, flying: false, attack: this.attack, combo: this.combo, hurt: this.hurt, dead: this.alive && this.broken > 0 ? 0.2 : this.dead, meditating: false });
  }
}

// Villages are safe: nothing spawns near, chases in or stays inside.
const HAVENS = ['village', 'sect'].map((id) => { const l = LANDMARKS.find((q) => q.id === id); return { x: l.pos[0], z: l.pos[1], r: l.radius + 10 }; });
const havenAt = (x, z, pad = 0) => HAVENS.find((h) => Math.hypot(h.x - x, h.z - z) < h.r + pad);

// ring = distance kept while waiting for a turn; moves = [name, min distance, max distance, weight].
const STYLE = {
  humanoid: { speed: 5.8, ring: 4.4, rest: 0.9, dodge: 0.14, guard: 0.3, moves: [['slash', 0, 3.6, 4], ['spin', 0, 2.6, 1.5], ['lunge', 3, 7.5, 2.5], ['knives', 5, 15, 1.2]] },
  beast: { speed: 8.2, ring: 6, rest: 0.9, dodge: 0.26, guard: 0, moves: [['bite', 0, 3.4, 3], ['pounce', 3, 8.5, 4], ['flank', 3, 9, 2], ['howl', 5, 16, 1]] },
  demon: { speed: 6.8, ring: 5.6, rest: 0.9, dodge: 0.1, guard: 0.18, moves: [['rake', 0, 4, 4], ['nova', 0, 4.2, 1.5], ['leap', 4, 12, 3], ['fireball', 6, 17, 2]] },
  celestial: { speed: 6.2, ring: 9, rest: 1.05, dodge: 0.18, guard: 0.22, moves: [['nova', 0, 4.4, 3], ['thrust', 2.5, 8.5, 3], ['orbs', 5, 17, 3], ['pillars', 5, 17, 2.5]] },
  fox: { speed: 8.4, ring: 9, rest: 1, dodge: 0.34, guard: 0, moves: [['halo', 0, 6, 3], ['fan', 5, 17, 3], ['ambush', 4, 15, 3], ['bite', 0, 3.6, 2]] },
  dragon: { speed: 6.2, ring: 8, rest: 1.05, dodge: 0, guard: 0, moves: [['tail', 0, 6.5, 3], ['breath', 2, 11, 4], ['pillars', 7, 18, 2], ['rush', 6, 14, 2]] },
};
const RANGED = ['knives', 'fireball', 'orbs', 'fan', 'pillars'];

class Enemy extends Foe {
  constructor(...a) {
    super(...a); this.style = STYLE[this.def.model]; this.state = 'idle'; this.t = Math.random() * 2; this.home = this.pos.clone(); this.aim = this.yaw;
    this.cool = 0.6 + Math.random() * 1.6; this.side = Math.random() < 0.5 ? -1 : 1; this.turnT = 1 + Math.random() * 2; this.windT = 0.6; this.next = null; this.last = null; this.counter = false;
    this.sawSwing = -1; this.shy = 0; this.blocks = 0; this.rage = 0; this.howled = 0; this.elite = null; this.quick = 1; this.pace = 1;
  }
  promote(kind) {
    this.elite = kind; this.name = `${this.name} · ${kind.name}`; this.hp = this.maxHp = Math.round(this.maxHp * kind.hp); this.damage *= kind.dmg; this.qi *= 3;
    this.poise = this.poiseMax *= kind.poise; this.quick = kind.wind; this.pace = kind.speed;
    this.model.group.scale.setScalar(1.25); this.height *= 1.25; this.radius *= 1.25;
  }
  onDeath() {
    if (this.elite?.id !== 'burning') return;
    const { combat, fx, audio, cam, world } = this.g, { x, z } = this.pos;
    combat.hazard(this, { shape: 'circle', x, z, r: 3.8 }, 0.95, this.damage * 1.3, { color: '#ff9b30', land: () => { F.set(x, world.heightAt(x, z) + 0.4, z); fx.ring(F, '#ff9b30', 0.5, 4.2, 0.4); fx.burst(F, '#ff7a2a', 34, { speed: 10, up: 7, gravity: 12, size: 0.42 }); audio.play('boom'); cam.shake(0.3); } });
  }
  onHurt(heavy) {
    if (this.state === 'idle') this.wake();
    if (this.state === 'guard') { this.guarding = false; this.state = 'chase'; }
    if (heavy && this.state === 'wind') { this.g.combat.cancel(this); this.next = null; this.state = 'rest'; this.t = 0.5; this.attack = -1; }
  }
  onBreak() { this.next = null; this.state = 'rest'; this.t = 0.4; this.cool = 0.9; }
  onBlock(poise) {
    this.blocks++; this.takePoise(poise * 0.5); this.hurt = 0.4;
    if (this.blocks >= 2 && this.broken <= 0) { this.guarding = false; this.state = 'chase'; this.cool = 0; this.counter = true; } // after soaking two cuts it answers back
  }
  wake() { this.state = 'chase'; this.t = 0; for (const e of this.g.enemies.live) if (e !== this && e.state === 'idle' && e.pos.distanceTo(this.pos) < 14) { e.state = 'chase'; e.t = 0; } }

  /** Answer the player's sword once per swing: slip away or raise a guard. */
  #react(d, to) {
    const pl = this.g.player;
    if (pl.swing < 0 || pl.swingId === this.sawSwing || d > 4.6 || this.shy > 0 || this.stun > 0) return;
    this.sawSwing = pl.swingId; if (Math.abs(wrap(to + Math.PI - pl.yaw)) > 1.1) return;
    const k = difficulty(this.g).react * (1 + this.stage * 0.02), roll = Math.random();
    if (roll < this.style.dodge * k) {
      const a = to + Math.PI + (Math.random() < 0.5 ? -0.9 : 0.9); this.state = 'slip'; this.t = 0.34; this.evade = 0.28; this.shy = 2.6;
      this.vel.x = Math.sin(a) * 15; this.vel.z = Math.cos(a) * 15; this.g.fx.burst(this.pos, '#e9dcc0', 7, { speed: 4, flat: true, life: 0.35, size: 0.32 });
    } else if (roll < (this.style.dodge + this.style.guard) * k) { this.state = 'guard'; this.t = 0.9 + Math.random() * 0.8; this.guarding = true; this.blocks = 0; this.shy = 3.2; }
  }

  update(dt) {
    const { player: pl, combat, fx } = this.g; dt *= combat.timeAt(this.pos); this.tickPoise(dt);
    if (this.elite && Math.random() < dt * 9) fx.swirl(this.pos, this.elite.color, this.radius * 1.4, this.height, 1, { up: 1.6, inward: 0.2, size: 0.22 });
    if (this.broken > 0) { this.attack = -1; this.body(dt, 0, 0, 5); this.animate(dt); return; }
    const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d, to = Math.atan2(dx, dz), S = this.style;
    const mad = this.rage > 0, fast = S.speed * this.pace * (mad ? 1.25 : 1);
    let vx = 0, vz = 0; this.t -= dt; this.cool -= dt * (mad ? 1.6 : 1); this.shy -= dt; this.rage -= dt; this.howled -= dt;
    if ((this.turnT -= dt) <= 0) { this.turnT = 1.2 + Math.random() * 2.4; this.side *= -1; }
    const lost = pl.dead || d > 48 || havenAt(pl.pos.x, pl.pos.z);
    if (this.state === 'idle') {
      if (this.t <= 0) { this.t = 1.5 + Math.random() * 3; this.aim = Math.random() < 0.3 ? null : d < 60 && Math.random() < 0.7 ? to : this.pos.distanceTo(this.home) > 9 ? Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z) : Math.random() * 6.28; }
      if (this.aim !== null) { this.turn(this.aim, 4, dt); vx = Math.sin(this.yaw) * 2.2; vz = Math.cos(this.yaw) * 2.2; }
      if (!lost && d < 17 && Math.abs(pl.pos.y - this.pos.y) < 14) this.wake();
    } else if (lost && this.state !== 'wind') { this.state = 'idle'; this.guarding = false; this.next = null; this.attack = -1; this.home.copy(this.pos); }
    else if (this.state === 'chase' || this.state === 'guard') {
      this.turn(to, 10, dt);
      if (this.state === 'chase') this.#react(d, to);
      if (this.state === 'guard') { vx = uz * this.side * 1.4; vz = -ux * this.side * 1.4; this.attack = 0.3; if (this.t <= 0) { this.guarding = false; this.attack = -1; this.state = 'chase'; } }
      else if (this.state === 'chase') {
        // My turn: close in and strike. Otherwise hold the ring and circle, so a pack stays readable.
        this.attack = -1; const busy = this.g.enemies.live.filter((e) => e !== this && (e.state === 'wind' || e.state === 'swing')).length;
        const mine = this.cool <= 0 && this.stun <= 0 && busy < difficulty(this.g).tokens;
        if (!(mine && this.#choose(d, to))) {
          const gap = d - (mine ? 1.4 : S.ring) - this.radius, go = gap > 5 ? fast : Math.max(-3.2, Math.min(fast, gap * 2.4)), arc = gap > 6 ? 0 : fast * (mine ? 0.15 : 0.5) * this.side;
          vx = ux * go + uz * arc; vz = uz * go - ux * arc;
        }
        for (const e of this.g.enemies.live) if (e !== this) { const ex = this.pos.x - e.pos.x, ez = this.pos.z - e.pos.z, q = Math.hypot(ex, ez); if (q < 3.4 && q > 0.01) { vx += ex / q * (3.4 - q) * 2.6; vz += ez / q * (3.4 - q) * 2.6; } }
      }
    } else if (this.state === 'slip') { if (this.t <= 0) { this.state = 'chase'; this.cool = Math.min(this.cool, 0.25); } }
    else if (this.state === 'wind') { this.attack = Math.min(0.45, (1 - this.t / this.windT) * 0.45); if (this.t <= 0) { this.state = 'swing'; this.t = 0.26; } }
    else if (this.state === 'swing') {
      this.attack = 0.45 + (1 - Math.max(0, this.t) / 0.26) * 0.55;
      if (this.t <= 0) {
        this.attack = -1; const next = this.next; this.next = null;
        if (next && d < 9 && !pl.dead) this.#begin(next, d, to, 0.72); else { this.state = 'rest'; this.t = S.rest * (0.5 + Math.random() * 0.4); this.cool = 0.9 + Math.random() * 1.7; }
      }
    } else if (this.state === 'rest') { this.turn(to, 3, dt); if (d < 3.2) { vx = -ux * 2.6; vz = -uz * 2.6; } if (this.t <= 0) this.state = 'chase'; }
    const safe = havenAt(this.pos.x, this.pos.z, 3); if (safe) { const ox = this.pos.x - safe.x, oz = this.pos.z - safe.z, o = Math.hypot(ox, oz) || 1; vx = ox / o * S.speed; vz = oz / o * S.speed; }
    this.body(dt, vx, vz, this.state === 'swing' || this.state === 'slip' ? 2.5 : 8);
    this.animate(dt);
  }

  #choose(d, to) {
    const high = this.g.player.pos.y - this.pos.y > 4.5, gap = d - this.radius;
    const list = this.style.moves.filter(([m, lo, hi]) => (!high || RANGED.includes(m)) && gap >= lo - 0.4 && gap <= hi && !(m === this.last && Math.random() < 0.6)
      && (m !== 'howl' || (this.howled <= 0 && this.g.enemies.live.filter((e) => e.state !== 'idle').length > 2)));
    if (!list.length) return false;
    if (gap > 5 && this.style.ring < 7 && list.every(([m]) => RANGED.includes(m)) && Math.random() > 0.02) return false; // brawlers throw only now and then, so they still close in
    let k = list.reduce((a, m) => a + m[3], 0) * Math.random();
    const pick = list.find((m) => (k -= m[3]) <= 0) || list[0];
    this.#begin(pick[0], d, to, this.counter ? 0.7 : 1); this.counter = false; return true;
  }
  #begin(move, d, to, q) {
    this.last = move; this.state = 'wind'; this.yaw = to; this.combo = (this.combo + 1) % 3; this.g.audio.play('warn');
    this.t = this.windT = this[move](d, to, q * difficulty(this.g).wind * this.quick);
  }
  #haz(h, wind, mul, o) { this.g.combat.hazard(this, { x: this.pos.x, z: this.pos.z, ...h }, wind, this.damage * mul, o); }
  #dash(to, v) { return () => { this.vel.x = Math.sin(to) * v; this.vel.z = Math.cos(to) * v; }; }
  #shots(wind, n, fan, v, homing, mul = 0.75, r = 0.55) {
    const { combat, player: pl } = this.g, p = this.pos;
    combat.after(wind, () => {
      if (!this.alive || this.broken > 0 || (this.state !== 'wind' && this.state !== 'swing')) return;
      F.set(p.x, p.y + this.height * 0.65, p.z); const d = Math.max(1, Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z)), color = this.def.color === '#3a1030' ? '#b04bff' : this.def.color; // the dragon's own colour is too dark to see coming
      for (let i = 0; i < n; i++) { const a = Math.atan2(pl.pos.x - p.x, pl.pos.z - p.z) + (i - (n - 1) / 2) * fan; W.set(Math.sin(a) * v, (pl.pos.y + 1 - F.y) / d * v, Math.cos(a) * v); combat.shoot(this, F, W, { damage: this.damage * mul, r, color, homing, life: 3 }); }
    });
  }
  #follow(chance, pick) { if (!this.next && Math.random() < chance) this.next = pick(); }

  // Moves: (distance, yaw to the player, pace) -> wind-up time.
  slash(d, to, q) { const w = 0.58 * q; this.#haz({ shape: 'cone', yaw: to, r: 3.6, half: 0.85 }, w, 0.9, { land: this.#dash(to, 5) }); this.#follow(this.elite?.id === 'fierce' ? 0.8 : 0.45, () => (Math.random() < 0.6 ? 'slash' : 'lunge')); return w; }
  spin(d, to, q) { const w = 0.72 * q; this.#haz({ shape: 'circle', r: 3.5 }, w, 1.05, { land: () => { for (const i of [0, 1]) this.g.fx.slash({ pos: this.pos, yaw: to + i * Math.PI }, i, this.color, 0.35, 1.2); } }); return w; }
  lunge(d, to, q) { const w = 0.62 * q; this.#haz({ shape: 'line', yaw: to, len: 7.2, hw: 0.85 }, w, 1.1, { land: this.#dash(to, 20) }); return w; }
  knives(d, to, q) { const w = 0.6 * q; this.#shots(w, this.elite ? 3 : 1 + Math.floor(Math.random() * 2), 0.16, 17, 0, 0.6, 0.32); return w; }
  bite(d, to, q) { const w = 0.42 * q; this.#haz({ shape: 'cone', yaw: to, r: 3.2 + this.radius * 0.4, half: 0.7 }, w, 0.8, { land: this.#dash(to, 7) }); this.#follow(0.4, () => 'bite'); return w; }
  pounce(d, to, q) { const w = 0.56 * q; this.#haz({ shape: 'line', yaw: to, len: 8, hw: 0.95 }, w, 1, { tall: 2, land: this.#dash(to, 22) }); return w; }
  flank(d, to, q) { this.#dash(to + this.side * 1.45, 19)(); this.evade = 0.25; this.next = 'pounce'; return 0.3 * q; } // side step, then a pounce from the new angle
  howl(d, to, q) {
    this.howled = 14;
    this.g.combat.after(0.5 * q, () => {
      if (!this.alive || this.broken > 0) return;
      this.g.audio.play('howl'); F.copy(this.pos).y += 1; this.g.fx.ring(F, '#ff5a45', 0.5, 10, 0.7); this.g.hud.toast('الذئب عوى، والقطيع هاج!');
      for (const e of this.g.enemies.live) if (e.pos.distanceTo(this.pos) < 18) { e.rage = 6; if (e.state === 'idle') e.wake(); }
    });
    return 0.8 * q;
  }
  rake(d, to, q) { const w = 0.54 * q; this.#haz({ shape: 'cone', yaw: to, r: 4.2, half: 0.95 }, w, 0.85, { land: () => { this.#dash(to, 8)(); this.g.fx.slash({ pos: this.pos, yaw: to }, this.combo % 2, this.color, 0.3, 1.3); } }); this.#follow(0.6, () => (Math.random() < 0.65 ? 'rake' : 'nova')); return w; }
  nova(d, to, q) { const w = 0.8 * q, { x, z } = this.pos; this.#haz({ shape: 'circle', r: 4.6 }, w, 1.1, { land: () => { F.set(x, this.pos.y + 0.4, z); this.g.fx.ring(F, this.color, 0.5, 5, 0.4); this.g.fx.burst(F, this.color, 20, { speed: 10, up: 3, size: 0.34 }); } }); return w; }
  leap(d, to, q) {
    const w = 0.8 * q, { x, z } = this.g.player.pos, { fx, world } = this.g;
    this.#haz({ shape: 'circle', x, z, r: 2.9 }, w, 1.1, { land: () => { if (world.heightAt(x, z) > 0.5) { this.pos.x = x - Math.sin(to) * 1.2; this.pos.z = z - Math.cos(to) * 1.2; } F.set(x, world.heightAt(x, z) + 0.3, z); fx.ring(F, '#ff5a3c', 0.5, 3.2, 0.35); fx.burst(F, '#ff7a4a', 14, { speed: 6, up: 4, gravity: 12 }); } });
    this.#follow(0.4, () => 'rake'); return w;
  }
  fireball(d, to, q) { const w = 0.75 * q; this.#shots(w, 1, 0, 12, 1.3, 1.1, 0.75); return w; }
  thrust(d, to, q) { const w = 0.6 * q; this.#haz({ shape: 'line', yaw: to, len: 8.6, hw: 0.8 }, w, 1.05, { land: this.#dash(to, 21) }); this.#follow(0.4, () => 'nova'); return w; }
  orbs(d, to, q) { const w = 0.7 * q; this.#shots(w, 3, 0.2, 15, 0.5); return w; }
  pillars(d, to, q) {
    const w = 0.85 * q, { player: pl, fx, world } = this.g;
    for (let i = 0; i < 3; i++) { const off = () => (i ? (Math.random() - 0.5) * 3 : 0), x = pl.pos.x + pl.vel.x * 0.32 * i + off(), z = pl.pos.z + pl.vel.z * 0.32 * i + off(); this.#haz({ shape: 'circle', x, z, r: 2.3 }, w + i * 0.24, 0.9, { land: () => { F.set(x, Math.max(0, world.heightAt(x, z)), z); fx.pillar(F, this.def.model === 'dragon' ? '#b04bff' : this.color, 0.9, 11, 0.4); } }); }
    return w;
  }
  fan(d, to, q) { const w = 0.72 * q; this.#shots(w, 5, 0.3, 13, 1.3); return w; }
  halo(d, to, q) { const w = 0.85 * q, { x, z } = this.pos; this.#haz({ shape: 'circle', r0: 2.6, r: 8.5 }, w, 1, { tall: 1.3, land: () => { F.set(x, this.pos.y + 0.4, z); this.g.fx.ring(F, '#ffb27a', 2.4, 9, 0.45); this.g.fx.burst(F, '#ffb27a', 26, { speed: 14, flat: true, size: 0.36 }); } }); return w; }
  /** Vanish, reappear behind the player, bite. */
  ambush(d, to, q) {
    const { player: pl, fx, world, audio } = this.g, a = pl.yaw + Math.PI, x = pl.pos.x + Math.sin(a) * 3, z = pl.pos.z + Math.cos(a) * 3;
    if (world.heightAt(x, z) > 0.6) { F.copy(this.pos).y += 0.8; fx.sphere(F, this.color, 2, 0.2, 0.3, 0.7); audio.play('dodge'); this.pos.set(x, world.heightAt(x, z), z); F.copy(this.pos).y += 0.8; fx.sphere(F, this.color, 0.2, 2, 0.3, 0.7); }
    this.yaw = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z); return this.bite(d, this.yaw, q * 1.45);
  }
  breath(d, to, q) {
    const w = 0.9 * q, p = this.pos;
    this.#haz({ shape: 'cone', yaw: to, r: 11.5, half: 0.5 }, w, 1.2, { land: () => { F.set(p.x + Math.sin(to) * 1.5, p.y + this.height * 0.5, p.z + Math.cos(to) * 1.5); for (let i = 0; i < 26; i++) { const a = to + (Math.random() - 0.5) * 0.9, v = 12 + Math.random() * 14; this.g.fx.emit(F.x, F.y, F.z, Math.sin(a) * v, -1.5, Math.cos(a) * v, i % 3 ? '#b04bff' : '#ff6a4a', 0.7, 0.6); } } });
    return w;
  }
  tail(d, to, q) { const w = 0.8 * q; this.#haz({ shape: 'circle', r: 7 }, w, 1.1, { tall: 1.6, land: () => { this.g.fx.slash({ pos: this.pos, yaw: to }, 0, '#b04bff', 0.4, 2.2); this.g.cam.shake(0.2); } }); this.#follow(0.4, () => 'breath'); return w; }
  rush(d, to, q) { const w = 0.85 * q; this.#haz({ shape: 'line', yaw: to, len: 14, hw: 1.7 }, w, 1.2, { land: this.#dash(to, 34) }); return w; }
}

export class Enemies {
  constructor(g) { this.g = g; this.live = []; this.dying = []; this.pool = new Map(); this.t = 1; }
  get cap() { return Math.min(this.g.settings.quality === 'low' ? 8 : 11, 5 + Math.floor(this.g.save.stage * 0.8)); }
  #model(id) { return this.pool.get(id)?.pop() || createEnemy(ENEMIES[id].model, ENEMIES[id].color, 1); }
  #store(e) { e.model.group.visible = false; e.model.group.scale.setScalar(1); e.model.group.removeFromParent(); let l = this.pool.get(e.id); if (!l) this.pool.set(e.id, l = []); l.push(e.model); }
  clear() { for (const e of [...this.live, ...this.dying]) { this.g.combat.cancel(e); this.#store(e); } this.live = []; this.dying = []; this.t = 1; }

  spawn(id, x, z, stage, elite = null) {
    const model = this.#model(id); model.group.position.set(x, this.g.world.heightAt(x, z), z);
    const e = new Enemy(this.g, id, ENEMIES[id], Math.min(MAX_STAGE, stage), model); if (elite) e.promote(elite); this.live.push(e);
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
      const n = Math.min(save.stage < 1 ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 3), this.cap - this.live.length);
      let lead = save.stage >= 1 && Math.random() < 0.3 ? ELITES[Math.floor(Math.random() * ELITES.length)] : null; // some packs follow an elite
      for (let j = 0; j < n; j++) {
        const px = x + (Math.random() - 0.5) * 7, pz = z + (Math.random() - 0.5) * 7; if (world.heightAt(px, pz) < 1) continue;
        const [kind, d2] = Math.random() < 0.3 ? fit[Math.floor(Math.random() * fit.length)] : [id, def];
        this.spawn(kind, px, pz, Math.max(d2.stage, Math.min(d2.stage + 4, save.stage + Math.floor(Math.random() * 3) - 1)), lead); lead = null;
      }
      return;
    }
  }
  update(dt) {
    const pl = this.g.player;
    if ((this.t -= dt) <= 0) { this.t = this.live.length < 4 ? 0.7 : 2.4; if (this.live.length < this.cap && !pl.dead && !this.g.bosses.engaged && !this.g.events.gate && !this.g.events.trial) this.#trySpawn(); }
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
