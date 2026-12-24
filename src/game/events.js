import * as THREE from 'three';
import { GATES, SIDE_QUESTS, LETTERS, TRIALS } from '../data/content.js';
import { ENEMIES, BOSSES, LANDMARKS } from '../data/lore.js';
import { MAX_STAGE, MAX_TALENT, stageSpan } from './rules.js';
import { places } from './gear.js';
import { glow } from './fx.js';
import { ELITES } from './moves.js';

const V = new THREE.Vector3(), ARENA = 27, ACTIVE = 3;
export const TRIAL_STAGES = [4, 9, 12, 15, 18];
const gateStage = (d) => Math.max(0, ...d.enemies.map((id) => ENEMIES[id].stage));

/** Side quests, monster gates, unsigned letters and the trials that follow a breakthrough. */
export class Events {
  constructor(g) { this.g = g; this.gates = []; this.gate = null; this.trial = null; this.calm = 0; this.look = 0; this.sky = { pos: new THREE.Vector3(0, 900, 0), radius: 0, boss: false, alive: true, takePoise() {} }; }
  get d() { return this.g.save.gear; }

  // ---- side quests: three at a time, counted by themselves
  get active() { return SIDE_QUESTS.filter((q) => !this.d.done.includes(q.id)).slice(0, ACTIVE); }
  saw(type, value) {
    for (const q of this.active) {
      if (q.type !== type) continue; if (type === 'weapon' ? value < q.target : q.target && value !== q.target && type !== 'chest') continue;
      this.d.side[q.id] = Math.min(q.count, (this.d.side[q.id] || 0) + 1); if (this.d.side[q.id] < q.count) continue;
      this.d.done.push(q.id); delete this.d.side[q.id]; this.g.gear.coins(q.reward.coins); this.g.progression.gainQi(stageSpan(this.g.save.stage) * Math.min(0.25, 0.08 + q.reward.qi / 4000)); this.g.audio.play('quest'); this.g.hud.toast(`خلصت مهمة جانبية: ${q.title}`, 'gold'); this.g.persist();
    }
  }

  // ---- gates
  build() {
    for (const o of this.gates) o.obj.removeFromParent(); const share = {}; for (const d of GATES) share[d.biome] = (share[d.biome] || 0) + 1;
    const spots = places(this.g, share, 777, 130); this.gates = [];
    for (const d of GATES) {
      const i = spots.findIndex((s) => s.land === d.biome); if (i < 0) continue; const s = spots.splice(i, 1)[0], obj = new THREE.Group(), color = this.d.gates.includes(d.id) ? '#5ce08a' : '#5aa8ff';
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.2, 10, 44), new THREE.MeshBasicMaterial({ color })), core = new THREE.Mesh(new THREE.CircleGeometry(2.5, 40), glow(color, 0.5, false)), ray = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.6, 60, 14, 1, true).translate(0, 30, 0), glow(color, 0.16, false));
      rim.position.y = core.position.y = 2.7; rim.scale.y = core.scale.y = 1.15; obj.add(rim, core, ray); obj.position.set(s.x, s.y, s.z); obj.visible = false; this.g.root.add(obj); this.gates.push({ ...s, d, obj, rim, core, ray, wait: 0 });
    }
  }
  near(p) {
    if (this.gate || this.trial || this.g.fate.doom) return null; const o = this.gates.find((q) => q.wait <= 0 && Math.hypot(q.x - p.x, q.z - p.z) < 5 && Math.abs(q.y - p.y) < 6);
    return o ? { p: { x: o.x, y: o.y + 1, z: o.z }, label: `ادخل ${o.d.name} (رتبة \u2068${o.d.rank}\u2069)`, act: () => this.#enter(o) } : null;
  }
  #enter(o) {
    const { enemies, combat, hud, audio, fx, player: pl } = this.g; combat.clear(); enemies.clear(); this.gate = { o, wave: 0, t: o.d.timeLimit, gap: 1.6 }; pl.flying = false;
    audio.play('roar'); fx.pillar({ x: o.x, y: o.y, z: o.z }, '#5aa8ff', 3, 60, 2.4); hud.banner(`بوابة رتبة \u2068${o.d.rank}\u2069`, o.d.name, '#5aa8ff'); hud.toast(o.d.line); this.#raise(o);
  }
  #raise(o) {
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(ARENA, ARENA, 16, 64, 1, true).translate(0, 5, 0), glow('#5aa8ff', 0.16, false)); this.wall.position.set(o.x, o.y, o.z); this.g.root.add(this.wall);
  }
  #lower() { this.wall?.removeFromParent(); this.wall?.geometry.dispose(); this.wall?.material.dispose(); this.wall = null; }
  /** The world is about to be rebuilt: take the gate down without losing it, and let a trial start over later. */
  suspend() { const G = this.gate; this.#lower(); this.gate = null; this.trial = null; return G && { id: G.o.d.id, wave: Math.max(0, G.wave - 1), t: G.t }; }
  resume(s) { const o = s && this.gates.find((q) => q.d.id === s.id); if (!o) return; this.gate = { o, wave: s.wave, t: s.t, gap: 1.2 }; this.#raise(o); }
  #wave() {
    const { enemies, world, save } = this.g, { o } = this.gate, d = o.d, last = this.gate.wave === d.waves - 1, n = Math.min(this.g.settings.quality === 'low' ? 6 : 8, 3 + this.gate.wave), a0 = Math.random() * 6.28; this.gate.wave++;
    for (let i = 0; i < n; i++) {
      const id = d.enemies[i % d.enemies.length], a = a0 + i / n * 6.28; let r = 13, x = 0, z = 0; for (; r > 3; r -= 2) { x = o.x + Math.sin(a) * r; z = o.z + Math.cos(a) * r; if (world.heightAt(x, z) > 0.8) break; }
      const e = enemies.spawn(id, x, z, Math.min(MAX_STAGE, Math.max(ENEMIES[id].stage, Math.min(ENEMIES[id].stage + 4, save.stage))), last && i === 0 ? ELITES[Math.floor(Math.random() * ELITES.length)] : null); e.wake?.();
    }
    this.g.audio.play('howl'); this.g.hud.toast(last ? 'آخر موجة، ومعها قائدهم!' : `الموجة ${this.gate.wave} من ${d.waves}`, 'boss');
  }
  /** The gate closes: won, out of time, or the player fell. */
  close(won, why = '') {
    const G = this.gate; if (!G) return; const { gear, hud, audio, fx, combat, enemies, progression, save } = this.g, { o } = G; this.gate = null; this.#lower(); o.wait = won ? 420 : 20;
    if (!won) { combat.clear(); enemies.clear(); hud.banner('ضاعت البوابة', why || 'خلص الوقت', '#ff5a5a'); audio.play('deny'); return; }
    const first = !this.d.gates.includes(o.d.id), s = gateStage(o.d); if (first) this.d.gates.push(o.d.id); V.set(o.x, o.y + 1, o.z); fx.pillar(V, '#5ce08a', 2.4, 60, 2.4); fx.burst(V, '#ffd36b', 60, { speed: 12, up: 6, gravity: 9, size: 0.34, life: 1.2 }); audio.play('quest');
    hud.banner('قفّلت البوابة', o.d.name, '#5ce08a'); gear.coins((120 + s * 45) * (first ? 1 : 0.5)); progression.gainQi(stageSpan(save.stage) * (first ? 0.3 : 0.12)); if (first) { const id = gear.roll(s > 9 ? 3 : 2, s > 9 ? 4 : 3) || gear.roll(0, 4); if (id) gear.give(id); this.g.fruit.find(); }
    this.saw('gate', o.d.id); this.g.persist(true);
  }

  // ---- trials
  #startTrial() {
    const k = this.d.trials, T = TRIALS[k % TRIALS.length], { hud, audio, cam } = this.g; this.trial = { T, t: 0, next: 1.8, end: T.kind === 'mirror' ? 75 : 13 }; hud.banner('محنة الاختراق', T.name, '#c7a6ff'); hud.toast(T.text, 'boss'); audio.play('break'); cam.shake(0.5);
  }
  #trial(dt) {
    const t = this.trial, { player: pl, combat, fx, enemies, world, save, audio } = this.g, kind = t.T.kind; t.t += dt;
    if (pl.dead) { this.trial = null; this.calm = -25; enemies.clear(); return; }
    if ((t.next -= dt) <= 0 && t.t < t.end) {
      const x = pl.pos.x, z = pl.pos.z, dmg = pl.maxHp * 0.15, H = (h, w, c, tall = 3.6) => combat.hazard(this.sky, h, w, dmg, { color: c, tall, land: () => { V.set(h.x, world.heightAt(h.x, h.z), h.z); audio.play(kind === 'lightning' ? 'crit' : 'boom'); this.g.cam.shake(0.2); if (kind === 'lightning' || kind === 'fire') fx.pillar(V, c, kind === 'fire' ? 1.6 : 0.6, 40, 0.5); else fx.burst(V, c, 20, { speed: 9, up: 4, size: 0.34 }); } });
      if (kind === 'mirror') { t.next = 1e9; const a = pl.yaw, e = enemies.spawn('bandit', x + Math.sin(a) * 7, z + Math.cos(a) * 7, save.stage, ELITES[2]); e.name = 'ظلك'; e.wake?.(); t.foe = e; }
      else if (kind === 'flood') { t.next = 2.1; H({ shape: 'circle', x, z, r0: 3.4, r: 15 }, 1.25, '#58c8ff', 1.6); }
      else if (kind === 'wind') { t.next = 1.5; const a = Math.random() * 6.28; H({ shape: 'line', x: x - Math.sin(a) * 15, z: z - Math.cos(a) * 15, yaw: a, len: 30, hw: 1.7 }, 1.05, '#9ff0df', 9); }
      else { t.next = kind === 'fire' ? 1.1 : 0.95; H({ shape: 'circle', x, z, r: kind === 'fire' ? 3.4 : 2.7 }, 1, kind === 'fire' ? '#ff7a30' : '#c7a6ff', 30); const a = Math.random() * 6.28; H({ shape: 'circle', x: x + Math.sin(a) * 5, z: z + Math.cos(a) * 5, r: 2.7 }, 1.15, '#c7a6ff', 30); }
    }
    if (t.foe?.alive && (t.t >= t.end || !enemies.live.includes(t.foe))) { this.trial = null; this.calm = -25; enemies.clear(); this.g.hud.toast('اختفى ظلك قبل ما تهزمه. بيرجع لك', 'boss'); return; }
    if (t.foe ? t.foe.alive : t.t < t.end + 1.4) return;
    this.trial = null; this.d.trials++; this.calm = -20; save.talent = Math.min(MAX_TALENT, save.talent + 1); pl.refresh(true); fx.pillar(pl.pos, '#ffd36b', 1.6, 60, 2); audio.play('quest'); this.g.hud.banner('عدّيت المحنة', 'موهبتك زادت، ورجع دمك كامل', '#ffd36b'); this.g.persist(true);
  }

  update(dt, time) {
    const { player: pl, save, bosses, enemies, hud } = this.g, p = pl.pos, d = this.d; if (d.trials === null) d.trials = TRIAL_STAGES.filter((s) => s <= save.stage).length; // an older save does not repay old breakthroughs
    for (const o of this.gates) { const far = Math.hypot(o.x - p.x, o.z - p.z); o.wait = Math.max(0, o.wait - dt); o.obj.visible = far < 420 && o.wait <= 0 && this.gate?.o !== o; if (!o.obj.visible) continue; o.obj.rotation.y = Math.atan2(p.x - o.x, p.z - o.z); o.core.rotation.z = time * 0.8; if (far < 60 && Math.random() < dt * 12) this.g.fx.swirl(o.obj.position, '#7ec0ff', 2.8, 4.5, 1, { up: 1.2, life: 1 }); }
    const G = this.gate;
    if (G) {
      G.t -= dt; const live = enemies.live.length; if (pl.dead) { this.close(false, 'طحت داخلها'); return; } if (G.t <= 0) { this.close(false); return; }
      const dx = p.x - G.o.x, dz = p.z - G.o.z, r = Math.hypot(dx, dz), m = ARENA - 0.8; if (r > m) { p.x = G.o.x + dx / r * m; p.z = G.o.z + dz / r * m; } if (p.y > G.o.y + 14) p.y = G.o.y + 14;
      if (!live && (G.gap -= dt) <= 0) { G.gap = 1.4; if (G.wave >= G.o.d.waves) this.close(true); else this.#wave(); }
    }
    if (this.trial) this.#trial(dt);
    else if (!this.g.fate.doom && ((d.trials < TRIAL_STAGES.length && save.stage >= TRIAL_STAGES[d.trials]) || this.g.fate.due)) {
      const quiet = !G && !bosses.engaged && !pl.dead && pl.grounded && !enemies.live.some((e) => e.pos.distanceTo(p) < 22) && !['village', 'sect'].some((id) => { const l = LANDMARKS.find((q) => q.id === id), c = this.g.world.landmarks[id].position; return Math.hypot(c.x - p.x, c.z - p.z) < l.radius + 12; }) && !Object.keys(BOSSES).some((id) => { const c = bosses.spot(id); return Math.hypot(c.x - p.x, c.z - p.z) < 70; });
      this.calm = quiet ? this.calm + dt : Math.min(this.calm, 0); if (this.calm > 7) { this.calm = 0; if (d.trials < TRIAL_STAGES.length && save.stage >= TRIAL_STAGES[d.trials]) this.#startTrial(); else this.g.fate.start(); }
    }
    if ((this.look -= dt) > 0) return; this.look = 0.5;
    for (const l of LANDMARKS) { const c = this.g.world.landmarks[l.id].position; if (Math.hypot(c.x - p.x, c.z - p.z) < l.radius + 5) this.saw('visit', l.id); }
    for (const w of d.own) if (this.active.some((q) => q.type === 'weapon')) this.saw('weapon', this.g.gear.rarity(w));
    for (const l of LETTERS) if (!d.letters.includes(l.id) && !save.bosses.includes(l.before)) { const c = bosses.spot(l.before); if (Math.hypot(c.x - p.x, c.z - p.z) < 130) { d.letters.push(l.id); hud.toast('لقيت رسالة بدون اسم. اقراها من الشنطة', 'gold'); this.g.audio.play('talk'); this.g.persist(); break; } }
  }
}

