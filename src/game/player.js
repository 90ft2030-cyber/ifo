import * as THREE from 'three';
import { createHero } from '../world/models.js';
import { FLIGHT_STAGE, STAGES, POWERS, WATER_LEVEL } from '../data/lore.js';
import { playerStats, stageSpan, talentQi } from './rules.js';

const { Vector3 } = THREE;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const EDGE = 1000, RADIUS = 0.42, SWIM = WATER_LEVEL - 1.15;
export const SWINGS = [{ dur: 0.34, hit: 0.36, mul: 0.92, reach: 2.7, half: 1.35 }, { dur: 0.34, hit: 0.36, mul: 0.92, reach: 2.7, half: 1.35 }, { dur: 0.52, hit: 0.42, mul: 1.45, reach: 3.3, half: 1.1 }];
export const REALM_COLOR = { mortal: '#e8f4ff', qi: '#58d6ff', origin: '#ffd257' };

export class Player {
  constructor(g) {
    this.g = g; this.hero = createHero();
    this.pivot = new THREE.Group(); this.pivot.rotation.order = 'YXZ'; this.pivot.add(this.hero.group); g.root.add(this.pivot);
    this.pos = this.pivot.position; this.vel = new Vector3(); this.height = this.hero.height; this.radius = RADIUS;
    this.yaw = 0; this.bank = 0; this.lean = 0;
    this.reset();
    this.hp = 1; this.maxHp = 1; this.mana = 1; this.maxMana = 1; this.damage = 1;
  }
  reset() {
    this.vel.set(0, 0, 0); this.grounded = false; this.flying = false; this.swimming = false; this.speed = 0;
    this.swing = -1; this.combo = 0; this.comboWait = 0; this.struck = false; this.sinceGround = 0; this.airJumps = 1;
    this.meditating = false; this.medLock = 0; this.hurt = 0; this.invuln = 1.5; this.dead = false; this.deadT = 0; this.demon = 0; this.dash = 0;
    this.sinceHit = 9; this.glow = 0; this.hero.setDemonForm(false); this.bank = this.lean = 0;
  }
  refresh(fill = false) {
    const s = playerStats(this.g.save), a = this.hp / this.maxHp, b = this.mana / this.maxMana;
    this.maxHp = s.maxHp; this.maxMana = s.maxMana; this.damage = s.damage;
    this.hp = fill ? s.maxHp : s.maxHp * a; this.mana = fill ? s.maxMana : s.maxMana * b;
    this.hero.setRings(Object.entries(this.g.save.rings).flatMap(([id, n]) => Array(Math.ceil(n / 2.5)).fill(POWERS[id].color))); // at most four a power, so the face stays visible
  }
  get color() { return this.demon > 0 ? POWERS.demon.color : REALM_COLOR[STAGES[this.g.save.stage].realm]; }
  power() { return this.damage * (this.demon > 0 ? 2 : 1); }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  place(x, z, y = null) {
    this.pos.set(x, y ?? Math.max(this.g.solids.floor(x, 1e4, z), SWIM), z); this.vel.set(0, 0, 0);
    this.g.solids.resolve(this.pos, RADIUS); this.g.cam.snap();
  }

  hit(dmg, from) {
    if (this.dead || this.invuln > 0 || this.g.mode !== 'play') return;
    const g = this.g; dmg = Math.max(1, Math.round(dmg * (0.9 + Math.random() * 0.2)));
    this.hp -= dmg; this.hurt = 1; this.invuln = 0.35; this.sinceHit = 0;
    if (this.meditating) { this.meditating = false; g.hud.toast('انقطع تأملك!'); }
    this.medLock = 1.2;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    this.vel.x += dx / l * 5; this.vel.z += dz / l * 5;
    g.hud.number(this.pos, dmg, 'hurt', 1.9); g.hud.flash(); g.audio.play('hurt'); g.cam.shake(0.42); g.combat.stop = Math.max(g.combat.stop, 0.05);
    if (this.hp <= 0) this.die();
  }
  die() {
    if (this.dead) return;
    this.hp = 0; this.dead = true; this.deadT = 0; this.flying = false; this.meditating = false; this.swing = -1; this.vel.x = this.vel.z = 0;
    if (this.demon > 0) { this.demon = 0; this.hero.setDemonForm(false); }
    this.g.audio.play('death'); this.g.onDeath();
  }

  update(dt, input) {
    const g = this.g, { solids, cam, fx, audio } = g;
    for (const k of ['invuln', 'medLock', 'comboWait']) this[k] = Math.max(0, this[k] - dt);
    this.hurt = Math.max(0, this.hurt - dt * 3.5); this.sinceHit += dt;
    if (this.dead) { this.deadT += dt; input.age(dt); this.#fall(dt); this.#animate(dt); return; }
    if (this.demon > 0) {
      this.demon -= dt;
      if (Math.random() < dt * 40) fx.swirl(this.pos, POWERS.demon.color, 0.9, 1.4, 1, { up: 3, inward: 0.2, size: 0.26, life: 0.6 });
      if (this.demon <= 0) { this.hero.setDemonForm(false); this.demon = 0; g.hud.toast('رجعت لشكلك الطبيعي'); }
    }
    this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.028 * dt);
    if (this.sinceHit > 6) this.heal(this.maxHp * 0.012 * dt);

    const m = input.move(), f = cam.forward();
    let wx = f.x * m.y - f.z * m.x, wz = f.z * m.y + f.x * m.x;   // right = (-cos, sin)
    if (input.take('fly')) this.toggleFly();
    this.#meditate(dt, input, m.len);
    if (this.meditating) { wx = wz = 0; }
    this.#attack(dt, input);

    const run = input.running, quick = 1 + g.save.stage * 0.012;
    if (this.dash > 0) { this.dash -= dt; }
    if (this.flying) this.#fly(dt, input, wx, wz, m.len, run);
    else {
      let max = (this.swimming ? 3.4 : run ? 10.5 : 5.6) * quick * m.len;
      if (this.swing >= 0) max *= 0.35;
      const tx = m.len ? wx / m.len * max : 0, tz = m.len ? wz / m.len * max : 0;
      const k = this.grounded ? (m.len ? 13 : 16) : this.swimming ? 5 : (m.len ? 5 : 1.2);
      this.vel.x = damp(this.vel.x, tx, k, dt); this.vel.z = damp(this.vel.z, tz, k, dt);

      this.sinceGround = this.grounded || this.swimming ? 0 : this.sinceGround + dt;
      if (this.grounded || this.swimming) this.airJumps = 1;
      if (input.peek('jump') && !this.meditating) {
        if (this.sinceGround < 0.13) {
          input.take('jump'); this.vel.y = this.swimming ? 8.5 : 10; this.grounded = this.swimming = false; this.sinceGround = 1;
          audio.play('jump'); fx.burst(this.pos, '#e9dcc0', 6, { speed: 3, flat: true, life: 0.35, size: 0.3 });
        } else if (this.airJumps > 0) {
          input.take('jump'); this.airJumps--; this.vel.y = 10.5;
          if (m.len) { const b = Math.max(8, Math.hypot(this.vel.x, this.vel.z)); this.vel.x = wx / m.len * b; this.vel.z = wz / m.len * b; }
          audio.play('jump2'); fx.ring(this.pos, this.color, 0.3, 2.2, 0.35); fx.burst(this.pos, this.color, 12, { speed: 5, flat: true, life: 0.4 });
        }
      }
      this.#fall(dt, input.held('jump'));
    }
    input.age(dt);

    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > EDGE) { this.pos.x *= EDGE / r; this.pos.z *= EDGE / r; }
    if (solids.resolve(this.pos, RADIUS) && this.flying) { this.vel.x *= 0.9; this.vel.z *= 0.9; }

    const big = g.bosses.current;                              // bosses are solid
    if (big?.alive && this.pos.y < big.pos.y + big.height) {
      const dx = this.pos.x - big.pos.x, dz = this.pos.z - big.pos.z, d = Math.hypot(dx, dz) || 1, m = big.radius * 0.85 + RADIUS;
      if (d < m) { this.pos.x += dx / d * (m - d); this.pos.z += dz / d * (m - d); }
    }

    // Facing: swings and beams lock it, otherwise follow travel.
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    const before = this.yaw;
    if (this.swing < 0 && this.faceT <= 0 && m.len > 0.05 && !this.meditating) this.#turn(Math.atan2(wx, wz), this.flying ? 5 : 14, dt);
    if (this.faceT > 0) { this.faceT -= dt; this.#turn(this.faceYaw, 26, dt); }
    const rate = wrap(this.yaw - before) / Math.max(dt, 1e-4);
    this.bank = damp(this.bank, this.flying ? Math.max(-0.75, Math.min(0.75, -rate * 0.32 * Math.min(1, this.speed / 14))) : 0, 6, dt);
    this.lean = damp(this.lean, this.flying ? Math.min(0.3, this.speed * 0.008) - Math.max(-0.4, Math.min(0.4, this.vel.y * 0.022)) : 0, 6, dt);
    this.#animate(dt);
  }
  faceT = 0; faceYaw = 0;
  face(yaw, t = 0.2) { this.faceYaw = yaw; this.faceT = t; }
  #turn(to, k, dt) { this.yaw = wrap(this.yaw + wrap(to - this.yaw) * (1 - Math.exp(-k * dt))); }

  #fall(dt, floaty = false) {
    const g = this.g, p = this.pos, was = this.grounded, wet = this.swimming;
    if (!this.swimming) this.vel.y = Math.max(-48, this.vel.y - (this.vel.y > 0 && floaty ? 22 : 29) * dt);
    p.x += this.vel.x * dt; p.z += this.vel.z * dt; p.y += this.vel.y * dt;
    const floor = g.solids.floor(p.x, p.y + 0.6, p.z);
    this.swimming = false;
    if (floor < SWIM && p.y <= SWIM + 0.02 && this.vel.y <= 0) {
      if (!wet) { g.audio.play('splash'); g.fx.burst({ x: p.x, y: 0.1, z: p.z }, '#d8f4ff', 22, { speed: 5, up: 5, gravity: 14, life: 0.7 }); }
      p.y = SWIM; this.vel.y = 0; this.swimming = true; this.grounded = false; return;
    }
    const snap = was && this.vel.y <= 0 ? 0.55 : 0;           // stay glued when running downhill
    if (p.y <= floor + snap && this.vel.y <= 0) {
      if (!was && this.vel.y < -9) { g.audio.play('land'); g.fx.burst(p, '#e9dcc0', 8, { speed: 3.5, flat: true, life: 0.4, size: 0.35 }); if (this.vel.y < -26) g.cam.shake(0.3); }
      p.y = floor; this.vel.y = 0; this.grounded = true;
    } else { this.grounded = false; if (was && this.vel.y < 0) this.vel.y = Math.max(this.vel.y, -1); }
  }

  toggleFly() {
    const g = this.g;
    if (this.flying) { this.flying = false; this.airJumps = 1; return; }
    if (g.save.stage < FLIGHT_STAGE) { g.hud.toast(`السيف الطائر يطيعك من مرحلة «${STAGES[FLIGHT_STAGE].name}»`); g.audio.play('deny'); return; }
    this.flying = true; this.meditating = false; this.grounded = this.swimming = false; this.vel.y = 9;
    g.audio.play('fly'); g.fx.ring(this.pos, this.color, 0.4, 3.4, 0.5); g.fx.burst(this.pos, this.color, 20, { speed: 7, flat: true });
    g.hud.did('fly');
  }
  #fly(dt, input, wx, wz, len, run) {
    const p = this.pos, max = (run ? 44 : 27) * (1 + this.g.save.stage * 0.01) * (this.swing >= 0 ? 0.55 : 1);
    const k = len ? 1.9 : 1.25;                                // momentum: slow to build, slow to lose
    this.vel.x = damp(this.vel.x, wx * max, k, dt); this.vel.z = damp(this.vel.z, wz * max, k, dt);
    const up = (input.held('jump') ? 1 : 0) - (input.held('descend') ? 1 : 0);
    input.take('jump');
    this.vel.y = damp(this.vel.y, up * (run ? 20 : 14), 4, dt);
    p.x += this.vel.x * dt; p.z += this.vel.z * dt; p.y += this.vel.y * dt;
    const floor = Math.max(this.g.solids.floor(p.x, p.y + 0.6, p.z), WATER_LEVEL);
    if (p.y < floor + 0.55) {
      if (input.held('descend') && floor > WATER_LEVEL) { this.flying = false; return; }
      p.y = Math.max(floor + 0.1, damp(p.y, floor + 0.55, 14, dt)); this.vel.y = Math.max(0, this.vel.y);
    }
    if (p.y > 260) { p.y = 260; this.vel.y = Math.min(0, this.vel.y); }
    if (Math.random() < dt * this.speed * 1.4) this.g.fx.emit(p.x - Math.sin(this.yaw), p.y + 0.1, p.z - Math.cos(this.yaw), 0, 0, 0, this.color, 0.34, 0.7);
    if (p.y < 2.5 && floor <= WATER_LEVEL && this.speed > 14 && Math.random() < dt * 40) this.g.fx.emit(p.x, 0.15, p.z, (Math.random() - 0.5) * 5, 3, (Math.random() - 0.5) * 5, '#d8f4ff', 0.35, 0.6, { gravity: 9 });
  }

  #meditate(dt, input, moving) {
    const g = this.g, want = input.held('meditate') && !moving && this.grounded && this.medLock <= 0 && this.swing < 0;
    if (want && !this.meditating) g.fx.ring(this.pos, this.color, 0.4, 2.8, 0.7);
    this.meditating = want;
    if (!want) return;
    g.hud.did('meditate');
    this.heal(this.maxHp * 0.07 * dt); this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.1 * dt);
    g.progression.gainQi(stageSpan(g.save.stage) / 85 * talentQi(g.save.talent) * dt, true);
    if (Math.random() < dt * 32) g.fx.swirl(this.pos, this.color, 2.6, 1.8, 1, { life: 1.1, spin: 1.6, inward: 1.2, up: 0.6 });
  }

  #attack(dt, input) {
    const g = this.g, want = input.peek('attack') || input.held('attack');
    if (this.swing >= 0) {
      const s = SWINGS[this.combo]; this.swing += dt / s.dur;
      if (!this.struck && this.swing >= s.hit) { this.struck = true; this.#land(s); }
      if (this.swing >= 1) { this.swing = -1; this.combo = (this.combo + 1) % 3; this.comboWait = 0.55; }
      if (this.swing >= 0) return;
    } else if (this.comboWait <= 0) this.combo = 0;
    if (!want || this.meditating) return;
    input.take('attack', 1);
    const s = SWINGS[this.combo]; this.swing = 0; this.struck = false;
    g.net?.swing(this.combo); g.hud.did('attack'); g.audio.play(`swing${this.combo}`);
    const t = g.combat.nearest(this.pos, this.flying ? 9 : 5.5, this.yaw, 1.7) || g.combat.nearest(this.pos, 2.6);
    if (t) {
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, gap = d - t.radius - 1.3;
      this.face(Math.atan2(dx, dz), s.dur);
      if (gap > 0) { const v = Math.min(17, gap * 10); this.vel.x = dx / d * v; this.vel.z = dz / d * v; if (this.flying) this.vel.y = Math.max(-14, Math.min(14, (t.pos.y + t.height * 0.4 - this.pos.y - 0.6) * 6)); }
    } else if (!this.flying) { const v = Math.max(this.speed, 4.5); this.vel.x = Math.sin(this.yaw) * v; this.vel.z = Math.cos(this.yaw) * v; }
    g.fx.slash(this, this.combo, this.color, s.dur * 1.15, this.demon > 0 ? 1.35 : 1);
  }
  #land(s) {
    const g = this.g, reach = s.reach * (this.demon > 0 ? 1.3 : 1);
    for (const f of [...g.combat.foes()]) {
      const dx = f.pos.x - this.pos.x, dz = f.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d - f.radius > reach || this.pos.y > f.pos.y + f.height + 2 || this.pos.y + 3 < f.pos.y) continue;
      if (d > 1.4 + f.radius && Math.abs(wrap(Math.atan2(dx, dz) - this.yaw)) > s.half) continue;
      g.combat.strike(f, s.mul, { knock: this.combo === 2 ? 9 : 3.5, up: this.combo === 2 ? 3.5 : 0, color: this.color, stop: this.combo === 2 ? 0.085 : 0.045, heavy: this.combo === 2 });
      this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.012);
    }
  }
  /** The qi aura shows while power is flowing, not all the time. */
  #aura(dt) {
    this.glow = Math.max(0, this.glow - dt);
    const c = this.demon > 0 || this.meditating || this.glow > 0 || (this.flying && this.speed > 30) ? this.color : null;
    if (c !== this.auraColor) { this.auraColor = c; this.hero.setAura(c); }
  }
  #animate(dt) {
    this.#aura(dt);
    this.pivot.rotation.set(this.lean, this.yaw, this.bank);
    this.hero.update(dt, { speed: this.speed, grounded: this.grounded || this.swimming, flying: this.flying, attack: this.swing >= 0 ? Math.min(1, this.swing) : -1, combo: this.combo, hurt: this.hurt, dead: this.dead ? Math.min(1, this.deadT / 0.9) : 0, meditating: this.meditating });
    this.pivot.visible = !(this.g.cam.clear < 1.4);
  }
}
