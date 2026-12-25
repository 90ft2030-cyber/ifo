import * as THREE from 'three';
import { createHero } from '../world/models.js';
import { FLIGHT_STAGE, STAGES, POWERS, WATER_LEVEL } from '../data/lore.js';
import { playerStats, stageSpan, talentQi } from './rules.js';
import { release, streak } from './arts.js';
import { difficulty, STAMINA, ROLL, PARRY, PILLS, LIGHT, PLUNGE, trailOf } from './moves.js';

const { Vector3 } = THREE;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const EDGE = 1000, RADIUS = 0.42, SWIM = WATER_LEVEL - 1.15;
export const REALM_COLOR = { mortal: '#e8f4ff', qi: '#58d6ff', origin: '#ffd257' };

export class Player {
  constructor(g) {
    this.g = g; this.hero = createHero();
    this.pivot = new THREE.Group(); this.pivot.rotation.order = 'YXZ'; this.tumble = new THREE.Group(); this.tumble.add(this.hero.group); this.pivot.add(this.tumble); g.root.add(this.pivot);
    this.pos = this.pivot.position; this.vel = new Vector3(); this.height = this.hero.height; this.radius = RADIUS;
    this.yaw = 0; this.bank = 0; this.lean = 0;
    this.reset();
    this.hp = 1; this.maxHp = 1; this.mana = 1; this.maxMana = 1; this.damage = 1;
  }
  reset() {
    this.vel.set(0, 0, 0); this.grounded = false; this.flying = false; this.swimming = false; this.speed = 0;
    this.swing = -1; this.combo = 0; this.comboWait = 0; this.move = LIGHT[0]; this.prey = null; this.struck = 0; this.swingId = 0; this.sinceGround = 0; this.airJumps = 1;
    this.stamina = STAMINA.max; this.stamT = 0; this.roll = -1; this.rollX = this.rollZ = 0; this.rollBack = false; this.perfected = false; this.airRoll = 1; this.afterRoll = 0;
    this.blocking = false; this.blockT = 0; this.blockGap = 1; this.canParry = false; this.blockAim = null; this.lock = null;
    this.pills = PILLS.max; this.pillT = 0; this.pillKills = 0;
    this.meditating = false; this.medLock = 0; this.hurt = 0; this.invuln = 1.5; this.dead = false; this.deadT = 0; this.demon = 0; this.dash = 0;
    this.held = 0; this.downed = false; this.sinceHit = 9; this.glow = 0; this.hero.setDemonForm(false); this.bank = this.lean = 0;
  }
  refresh(fill = false) {
    const s = playerStats(this.g.save), a = this.hp / this.maxHp, b = this.mana / this.maxMana;
    this.maxHp = s.maxHp; this.maxMana = s.maxMana; this.damage = s.damage;
    this.hp = fill ? s.maxHp : s.maxHp * a; this.mana = fill ? s.maxMana : s.maxMana * b;
    this.hero.setRings(Object.entries(this.g.save.rings).flatMap(([id, n]) => Array(Math.ceil(n / 2.5)).fill(POWERS[id].color))); // at most four a power, so the face stays visible
  }
  get color() { return this.demon > 0 ? POWERS.demon.color : REALM_COLOR[STAGES[this.g.save.stage].realm]; }
  power() { return this.damage * (this.demon > 0 ? 1.6 : 1) * (this.g.fate.awake ? 1.6 : 1); }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  place(x, z, y = null) {
    this.pos.set(x, y ?? Math.max(this.g.solids.floor(x, 1e4, z), SWIM), z); this.vel.set(0, 0, 0);
    this.g.solids.resolve(this.pos, RADIUS); this.g.cam.snap();
  }

  spend(n) { this.stamina = Math.max(0, this.stamina - n); this.stamT = STAMINA.delay; }

  /** Returns 'dodge' | 'parry' | 'block' | 'hurt', or undefined when nothing connected. */
  hit(dmg, from, foe = null, shot = false) {
    if (this.dead || this.held > 0 || this.g.mode !== 'play') return;
    const g = this.g;
    if (this.roll >= 0 && this.roll < ROLL.safe) {
      if (this.roll < ROLL.perfect && !this.perfected) {
        this.perfected = true; g.combat.witch = 1.5; this.stamina = Math.min(STAMINA.max, this.stamina + 30); this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.05);
        g.audio.play('witch'); g.hud.number(this.pos, 'تفادي مثالي', 'perfect', 2.2); g.fx.sphere({ x: this.pos.x, y: this.pos.y + 1, z: this.pos.z }, '#9fdcff', 0.5, 7, 0.45, 0.35);
      }
      return 'dodge';
    }
    if (this.invuln > 0) return;
    const src = foe ? foe.pos : from;
    if (this.blocking && Math.abs(wrap(Math.atan2(src.x - this.pos.x, src.z - this.pos.z) - this.yaw)) < 1.9) {
      const at = { x: this.pos.x + Math.sin(this.yaw) * 0.7, y: this.pos.y + 1.25, z: this.pos.z + Math.cos(this.yaw) * 0.7 };
      if (this.blockT < PARRY && this.canParry) {
        g.fx.ring(at, '#fff3c0', 0.2, 3.2, 0.3, 0.2, 0.9); g.fx.burst(at, '#ffe08a', 26, { speed: 13, size: 0.2, life: 0.35, gravity: 6 });
        g.audio.play('parry'); g.cam.shake(0.3); g.combat.stop = Math.max(g.combat.stop, 0.13);
        this.stamina = Math.min(STAMINA.max, this.stamina + 25); this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.06); this.invuln = 0.3;
        g.hud.number(this.pos, 'صدّ مثالي', 'perfect', 2.2); g.hud.did('block');
        if (!shot && foe && Math.hypot(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z) < 9 + foe.radius) foe.takePoise(foe.boss ? 75 : 999);
        return 'parry';
      }
      const cost = STAMINA.block * (foe?.boss ? 1.9 : 1);
      if (this.stamina > cost) {
        this.spend(cost); this.hp -= Math.max(1, Math.round(dmg * (foe?.boss ? 0.3 : 0.18) * difficulty(g).dmg)); this.invuln = 0.2; this.sinceHit = 0;
        this.vel.x -= Math.sin(this.yaw) * 5; this.vel.z -= Math.cos(this.yaw) * 5;
        g.fx.burst(at, '#d8ecff', 10, { speed: 8, size: 0.18, life: 0.3, gravity: 8 }); g.audio.play('clang'); g.cam.shake(0.18); g.hud.did('block');
        if (this.hp <= 0) this.die();
        return 'block';
      }
      this.stamina = 0; this.stamT = 1.4; this.blocking = false; this.blockGap = -0.7; g.audio.play('shatter'); g.hud.number(this.pos, 'انكسر دفاعك', 'hurt', 2.4);
    }
    dmg = Math.max(1, Math.round(dmg * difficulty(g).dmg * (0.9 + Math.random() * 0.2)));
    dmg = Math.round(g.fruit.absorb(dmg)); if (dmg <= 0) { this.invuln = 0.35; g.audio.play('clang'); return 'block'; }
    this.hp -= dmg; this.hurt = 1; this.invuln = 0.35; this.sinceHit = 0;
    if (this.meditating) { this.meditating = false; g.hud.toast('انقطع تأملك!'); }
    this.medLock = 1.2;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    this.vel.x += dx / l * 5; this.vel.z += dz / l * 5;
    g.hud.number(this.pos, dmg, 'hurt', 1.9); g.hud.flash(); g.audio.play('hurt'); g.cam.shake(0.42); g.combat.stop = Math.max(g.combat.stop, 0.05);
    if (this.hp <= 0) this.die();
    return 'hurt';
  }
  die() {
    if (this.dead || this.g.fate.fall()) return;
    this.hp = 0; this.dead = true; this.deadT = 0; this.flying = false; this.meditating = false; this.swing = this.roll = -1; this.blocking = false; this.lock = null; this.vel.x = this.vel.z = 0;
    if (this.demon > 0) { this.demon = 0; this.hero.setDemonForm(false); }
    this.g.audio.play('death'); this.g.gear.drop(); this.g.onDeath();
  }

  update(dt, input) {
    const g = this.g, { solids, cam, fx, audio } = g;
    for (const k of ['invuln', 'medLock', 'comboWait', 'afterRoll', 'stamT']) this[k] = Math.max(0, this[k] - dt);
    this.hurt = Math.max(0, this.hurt - dt * 3.5); this.sinceHit += dt;
    if (this.dead) { this.deadT += dt; input.age(dt); this.#fall(dt); this.#animate(dt); return; }
    if (this.held > 0) { this.held -= dt; this.deadT += dt; this.flying = this.meditating = this.blocking = false; this.swing = this.roll = -1; this.vel.x = this.vel.z = 0; this.speed = 0; input.age(dt); this.#fall(dt); this.#animate(dt); return; } // the story has hold of them
    if (this.demon > 0) {
      this.demon -= dt;
      if (Math.random() < dt * 40) fx.swirl(this.pos, POWERS.demon.color, 0.9, 1.4, 1, { up: 3, inward: 0.2, size: 0.26, life: 0.6 });
      if (this.demon <= 0) { this.hero.setDemonForm(false); this.demon = 0; g.hud.toast('رجعت لشكلك الطبيعي'); }
    }
    this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.028 * dt);
    if (this.sinceHit > 6) this.heal(this.maxHp * 0.012 * dt);

    const m = input.move(), f = cam.forward();
    let wx = f.x * m.y - f.z * m.x, wz = f.z * m.y + f.x * m.x;   // right = (-cos, sin)
    if (this.stamT <= 0) this.stamina = Math.min(STAMINA.max, this.stamina + STAMINA.regen * (this.blocking ? 0.35 : 1) * dt);
    if (input.take('fly')) { if (g.events.gate) g.hud.toast('ما تقدر تطير داخل البوابة', 'deny'); else this.toggleFly(); }
    if (input.take('swap')) g.gear.swap();
    if (input.take('fruit')) g.fruit.use();
    this.#lockOn(input);
    this.#meditate(dt, input, m.len);
    if (this.meditating) { wx = wz = 0; }
    this.#pill(dt, input);
    this.#dodge(dt, input, wx, wz, m.len);
    this.#block(dt, input);
    this.#attack(dt, input);

    const run = input.running, quick = 1 + g.save.stage * 0.012;
    if (this.dash > 0) { this.dash -= dt; }
    if (this.flying) this.#fly(dt, input, wx, wz, m.len, run);
    else {
      let max = (this.swimming ? 3.4 : run ? 10.5 : 5.6) * quick * m.len;
      if (this.swing >= 0) max *= 0.35;
      if (this.blocking) max *= 0.42;
      const tx = m.len ? wx / m.len * max : 0, tz = m.len ? wz / m.len * max : 0;
      const k = this.grounded ? (m.len ? 13 : 16) : this.swimming ? 5 : (m.len ? 5 : 1.2);
      this.vel.x = damp(this.vel.x, tx, k, dt); this.vel.z = damp(this.vel.z, tz, k, dt);

      this.sinceGround = this.grounded || this.swimming ? 0 : this.sinceGround + dt;
      if (this.grounded || this.swimming) this.airJumps = 1;
      if (input.peek('jump') && !this.meditating && this.roll < 0) {
        if (this.sinceGround < 0.13) {
          input.take('jump'); this.vel.y = this.swimming ? 8.5 : 10; this.grounded = this.swimming = false; this.sinceGround = 1;
          audio.play('jump'); fx.burst(this.pos, '#e9dcc0', 6, { speed: 3, flat: true, life: 0.35, size: 0.3 });
        } else if (this.airJumps > 0) {
          input.take('jump'); this.airJumps--; this.vel.y = 10.5;
          if (m.len) { const b = Math.max(8, Math.hypot(this.vel.x, this.vel.z)); this.vel.x = wx / m.len * b; this.vel.z = wz / m.len * b; }
          audio.play('jump2'); fx.ring(this.pos, this.color, 0.3, 2.2, 0.35); fx.burst(this.pos, this.color, 12, { speed: 5, flat: true, life: 0.4 });
        }
      }
      if (this.roll >= 0) { const v = ROLL.speed * quick * (1 - 0.55 * (this.roll / ROLL.time) ** 2); this.vel.x = this.rollX * v; this.vel.z = this.rollZ * v; }
      else if (this.swing >= 0 && this.move.lunge && this.struck === 0) {
        const f = this.prey, gap = f?.alive && this.move.lunge > 0 ? Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) - f.radius - 1.1 : 99, v = Math.min(this.move.lunge, Math.max(0, gap) * 12); // a lunge ends at its target, not behind it
        this.vel.x = Math.sin(this.yaw) * v; this.vel.z = Math.cos(this.yaw) * v;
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

    // Facing: swings, rolls and beams lock it, then a locked target, otherwise follow travel.
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    const before = this.yaw;
    const free = this.roll < 0 && this.swing < 0 && this.faceT <= 0 && !this.meditating;
    if (free && this.lock && !this.flying && !(run && m.len)) this.#turn(Math.atan2(this.lock.pos.x - this.pos.x, this.lock.pos.z - this.pos.z), 14, dt);
    else if (free && !(this.blocking && this.blockAim !== null) && m.len > 0.05) this.#turn(Math.atan2(wx, wz), this.flying ? 5 : 14, dt);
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
    const g = this.g, want = input.held('meditate') && !moving && !this.blocking && this.roll < 0 && this.grounded && this.medLock <= 0 && this.swing < 0;
    if (want && !this.meditating) g.fx.ring(this.pos, this.color, 0.4, 2.8, 0.7);
    this.meditating = want;
    if (!want) return;
    g.hud.did('meditate');
    this.heal(this.maxHp * 0.07 * dt); this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.1 * dt);
    g.progression.gainQi(stageSpan(g.save.stage) / 85 * talentQi(g.save.talent) * dt, true);
    if (Math.random() < dt * 32) g.fx.swirl(this.pos, this.color, 2.6, 1.8, 1, { life: 1.1, spin: 1.6, inward: 1.2, up: 0.6 });
  }

  /** A pill heals over a moment; kills earn them back. */
  #pill(dt, input) {
    const g = this.g;
    if (this.pillT > 0) {
      this.pillT -= dt; this.heal(this.maxHp * PILLS.heal * dt / PILLS.time);
      if (Math.random() < dt * 50) g.fx.swirl(this.pos, '#7dff9a', 0.9, 1.6, 1, { up: 2.2, inward: 0.2, size: 0.24, life: 0.6 });
    }
    if (!input.take('pill') || this.pillT > 0) return;
    if (this.pills < 1 || this.hp >= this.maxHp) { g.hud.toast(this.pills < 1 ? 'خلصت حبوب الشفاء. اقتل وحوش وترجع لك' : 'دمك كامل', 'deny'); g.audio.play('deny'); return; }
    this.pills--; this.pillT = PILLS.time; g.audio.play('pick'); g.hud.did('pill');
  }
  earnPill(n) {
    if (this.pills >= PILLS.max) return;
    this.pillKills += n;
    if (this.pillKills >= PILLS.kills) { this.pillKills = 0; this.pills++; this.g.hud.toast('رجعت لك حبة شفاء', 'gold', '#7dff9a'); }
  }

  #lockOn(input) {
    const { combat, cam, hud, audio } = this.g, l = this.lock;
    if (l && (!l.alive || Math.hypot(l.pos.x - this.pos.x, l.pos.z - this.pos.z) > 34)) this.lock = l.alive ? null : combat.nearest(this.pos, 13); // a kill moves the lock to the next one
    if (!input.take('lock')) return;
    if (this.lock) { this.lock = null; return; }
    this.lock = combat.nearest(this.pos, 28, cam.yaw, 1.1) || combat.nearest(this.pos, 12);
    if (this.lock) { audio.play('ui'); hud.did('lock'); }
  }

  /** Roll with safe frames. A light cut can be cancelled any time, a heavy one only after it lands. */
  #dodge(dt, input, wx, wz, len) {
    const g = this.g;
    if (this.roll >= 0) {
      this.roll += dt; if (this.roll >= ROLL.time) { this.roll = -1; this.afterRoll = 0.3; }
      if (Math.random() < dt * 45) g.fx.emit(this.pos.x, this.pos.y + 0.2, this.pos.z, 0, 0.6, 0, this.grounded ? '#e9dcc0' : this.color, 0.4, 0.35);
      return;
    }
    if (this.grounded || this.swimming) this.airRoll = 1;
    if (!input.peek('dodge') || this.meditating || this.swimming || (this.swing >= 0 && this.move.heavy && this.struck < 1) || !input.take('dodge')) return;
    if (this.stamina < 10) { g.audio.play('deny'); return; }
    const steer = len > 0.1, to = steer ? Math.atan2(wx, wz) : this.lock || g.combat.nearest(this.pos, 7) ? this.yaw + Math.PI : this.yaw;
    if (!this.flying && !this.grounded) { if (!this.airRoll) return; this.airRoll = 0; this.vel.y = Math.max(this.vel.y, 2.5); }
    this.spend(STAMINA.dodge);
    if (this.flying) {
      this.vel.x = Math.sin(to) * 42; this.vel.z = Math.cos(to) * 42; this.invuln = Math.max(this.invuln, 0.35); this.swing = -1;
      g.fx.ring(this.pos, this.color, 0.3, 2.6, 0.3); g.audio.play('dodge'); return;
    }
    this.roll = 0; this.perfected = false; this.rollX = Math.sin(to); this.rollZ = Math.cos(to); this.rollBack = !steer && Math.abs(wrap(to - this.yaw)) > 1;
    if (!this.rollBack) this.yaw = to;
    this.faceT = 0; this.swing = -1; this.blocking = false;
    g.audio.play('dodge'); g.hud.did('dodge'); g.fx.burst(this.pos, '#e9dcc0', 8, { speed: 4, flat: true, life: 0.35, size: 0.32 });
  }

  #block(dt, input) {
    const want = input.held('block') && this.swing < 0 && this.roll < 0 && !this.meditating && !this.flying && !this.swimming && this.blockGap >= 0;
    if (!want) { if (this.blocking) { this.blocking = false; this.blockGap = 0; } this.blockGap += dt; return; }
    if (!this.blocking) { this.blocking = true; this.blockT = 0; this.canParry = this.blockGap > 0.25; this.g.audio.play('swing0'); } // no parry from mashing
    this.blockT += dt;
    const f = this.lock || this.g.combat.nearest(this.pos, 16);
    this.blockAim = f ? Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z) : null;
    if (f) this.#turn(this.blockAim, 18, dt);
  }

  #attack(dt, input) {
    const g = this.g;
    if (this.swing >= 0) {
      const s = this.move;
      if (s.id === 'plunge') {
        this.vel.y = Math.min(this.vel.y, -34); this.swing = Math.min(0.045, this.swing + dt / s.dur);
        if (this.grounded || this.swimming) { this.#blast(s, this.pos.x, this.pos.z); this.swing = -1; }
        return;
      }
      this.swing += dt / s.dur;
      while (this.struck < s.hits.length && this.swing >= s.hits[this.struck]) { this.struck++; this.#land(s); }
      const chain = this.struck >= s.hits.length && this.swing > (s.heavy ? 0.78 : 0.66) && (input.peek('attack') || input.peek('heavy'));
      if (this.swing < 1 && !chain) return;
      this.swing = -1; this.combo = s.light ? (this.combo + 1) % LIGHT.length : 0; this.comboWait = 0.6;
    } else if (this.comboWait <= 0) this.combo = 0;
    if (this.meditating || this.roll >= 0) return;

    let s = null;
    if (input.peek('heavy')) {
      input.take('heavy', 1); s = !this.grounded && !this.flying && !this.swimming && this.sinceGround > 0.16 ? PLUNGE : g.gear.moves.heavy[Math.min(this.combo, 3)];
      if (this.stamina < s.cost * 0.6) { g.audio.play('deny'); return; }
      this.spend(s.cost); g.hud.move(s.name); g.hud.did('heavy');
    } else if ((input.peek('attack') || input.held('attack')) && !this.blocking) {
      input.take('attack', 1); s = this.afterRoll > 0 && this.grounded ? g.gear.moves.dash : { ...g.gear.moves.light[this.combo], light: true };
    } else return;
    s = g.gear.style(s); this.move = s; this.swing = 0; this.struck = 0; this.swingId++; this.blocking = false; this.afterRoll = 0;
    g.net?.swing(s.pose); g.hud.did('attack'); g.audio.play(`swing${s.pose}`);
    if (s.id === 'plunge') { this.vel.x *= 0.4; this.vel.z *= 0.4; return; }

    const locked = this.lock && Math.hypot(this.lock.pos.x - this.pos.x, this.lock.pos.z - this.pos.z) < 9 ? this.lock : null;
    const t = locked || g.combat.nearest(this.pos, this.flying ? 9 : s.shot || (s.lunge ? 8 : 5.5) * Math.max(1, s.reach / 3), this.yaw, s.shot ? 0.9 : 1.7) || g.combat.nearest(this.pos, 2.6);
    this.prey = t;
    if (t) {
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, gap = s.shot ? 0 : d - t.radius - Math.max(1.3, s.reach * 0.45);
      this.face(Math.atan2(dx, dz), s.dur); if (s.lunge) this.yaw = Math.atan2(dx, dz);
      if (gap > 0) { const v = Math.min(15, gap * 9); this.vel.x = dx / d * v; this.vel.z = dz / d * v; if (this.flying) this.vel.y = Math.max(-14, Math.min(14, (t.pos.y + t.height * 0.4 - this.pos.y - 0.6) * 6)); }
    } else if (!this.flying) { const v = Math.max(this.speed, 4.5); this.vel.x = Math.sin(this.yaw) * v; this.vel.z = Math.cos(this.yaw) * v; }
    const big = this.demon > 0 ? 1.35 : 1;
    if (!s.beat) this.#trail(s, big);
    if (s.spin) g.combat.after(0.2, () => { if (this.swing >= 0 && this.move === s) { g.fx.slash({ pos: this.pos, yaw: this.yaw + Math.PI }, 1, this.color, 0.5, big * 1.35); g.audio.play('swing2'); } });
  }
  /** Drawn when the swing starts, or at every blow of a flurry. */
  #trail(s, big = this.demon > 0 ? 1.35 : 1) {
    const { fx, gear } = this.g, how = trailOf(gear.held.kind, s.pose), color = s.heavy ? '#fff0c2' : this.color;
    if (how === 'arc') fx.slash(this, s.pose === 3 ? 2 : Math.min(2, s.pose), color, s.dur * 1.15, big * Math.min(1.5, Math.max(0.8, s.reach / 3 || 1)) * (s.spin ? 1.15 : 1));
    else streak(fx, this, color, s.reach * big * (how === 'fist' ? 0.7 : 1), how === 'fist', how === 'fist' && s.pose !== 4 ? (this.struck % 2 ? 0.22 : -0.22) * (s.pose === 1 ? -1 : 1) : 0);
  }
  #blast(s, x, z) {
    const g = this.g, at = { x, y: this.pos.y + 0.3, z };
    g.combat.blast(x, z, this.pos.y + 0.5, s.blast, s.mul, { weapon: true, knock: 11, up: 6, color: this.color, stop: 0.1, heavy: true, poise: s.poise });
    g.fx.ring(at, this.color, 0.4, s.blast * 1.2, 0.4); g.fx.ring(at, '#ffffff', 0.2, s.blast * 0.8, 0.28);
    g.fx.burst(at, '#c9a878', 30, { speed: 10, up: 7, gravity: 18, size: 0.42, life: 0.7 }); g.fx.burst(at, this.color, 18, { speed: 12, size: 0.3, life: 0.5 });
    g.cam.shake(0.45); g.audio.play('boom');
  }
  #land(s) {
    if (s.beat) { this.#trail(s); if (this.struck > 1) this.g.audio.play('swing0'); }
    if (s.art) release(this.g, this, s);
    if (s.blast) { this.#blast(s, this.pos.x + Math.sin(this.yaw) * 2, this.pos.z + Math.cos(this.yaw) * 2); return; }
    const g = this.g, reach = s.reach * (this.demon > 0 ? 1.3 : 1); let hit = false;
    if (s.shot) for (let i = 1; i < 12; i++) g.combat.after(i * 0.012, () => g.fx.emit(this.pos.x + Math.sin(this.yaw) * i * s.shot / 12, this.pos.y + 1.1, this.pos.z + Math.cos(this.yaw) * i * s.shot / 12, 0, 0.3, 0, g.gear.held.color, 0.5, 0.3));
    for (const f of [...g.combat.foes()]) {
      const dx = f.pos.x - this.pos.x, dz = f.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d - f.radius > reach || this.pos.y > f.pos.y + f.height + 2 || this.pos.y + 3 < f.pos.y) continue;
      if (d > 1.4 + f.radius && Math.abs(wrap(Math.atan2(dx, dz) - this.yaw)) > s.half) continue;
      hit = true; g.combat.strike(f, s.mul, { weapon: true, knock: s.knock || 2.5, up: s.up || 0, color: this.color, stop: s.heavy ? 0.085 : 0.04, heavy: !!s.heavy, light: !s.heavy, poise: s.poise });
      this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.01);
    }
    if (s.shot && !hit) { const f = g.combat.nearest(this.pos, s.shot, this.yaw, 0.3); if (f) g.combat.strike(f, s.mul, { weapon: true, knock: 2, color: g.gear.held.color, stop: 0.03, light: true, poise: s.poise }); }
  }
  /** Whole-body motion on top of the skeleton: tumble, spin, leap. */
  #pose() {
    let tilt = 0, spin = 0, up = 0; const mid = 0.62;           // the roll turns around the waist
    if (this.roll >= 0) tilt = Math.PI * 2 * Math.min(1, this.roll / (ROLL.time * 0.92)) * (this.rollBack ? -1 : 1);
    else if (this.swing >= 0) {
      const k = Math.min(1, this.swing);
      if (this.move.spin) spin = -Math.PI * 2 * this.move.spin * k;
      if (this.move.leap) up = Math.sin(Math.min(1, k / 0.5) * Math.PI) * this.move.leap;
    }
    this.tumble.rotation.set(tilt, spin, 0); this.tumble.position.set(0, mid - mid * Math.cos(tilt) + up, -mid * Math.sin(tilt));
  }
  /** How far into its animation the swing is. A flurry plays only the strike, once per blow. */
  #beat() { const k = Math.min(1, this.swing), n = this.move.beat ? this.move.hits.length : 0; return n ? 0.24 + (k >= 1 ? 1 : (k * n) % 1) * 0.4 : k; }
  /** The qi aura shows while power is flowing, not all the time. */
  #aura(dt) {
    this.glow = Math.max(0, this.glow - dt);
    const c = this.demon > 0 || this.meditating || this.glow > 0 || (this.flying && this.speed > 30) ? this.color : null;
    if (c !== this.auraColor) { this.auraColor = c; this.hero.setAura(c); }
  }
  #animate(dt) {
    this.#aura(dt); this.#pose();
    this.pivot.rotation.set(this.lean, this.yaw, this.bank);
    this.hero.update(dt, { speed: this.speed, grounded: this.grounded || this.swimming, flying: this.flying, attack: this.swing >= 0 ? (this.move.id === 'plunge' ? 0.45 : this.#beat()) : this.blocking ? 0.3 : -1, combo: this.swing >= 0 ? this.move.beat && this.g.gear.held.kind === 'gauntlets' ? (this.move.pose + Math.floor(Math.min(0.999, this.swing) * this.move.hits.length)) % 2 : this.move.pose : 1, hurt: this.hurt, dead: this.dead || this.downed ? Math.min(1, this.deadT / 0.9) : 0, meditating: this.meditating || (this.roll >= 0 && this.roll < ROLL.time * 0.75) });
    this.g.gear.pose(); this.pivot.visible = !(this.g.cam.clear < 1.4);
  }
}
