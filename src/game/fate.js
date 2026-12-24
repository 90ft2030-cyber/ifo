import * as THREE from 'three';
import { FATE } from '../data/content.js';
import { MAX_TALENT } from './rules.js';
import { SLOTS } from '../data/items.js';
import { createEnemy, createHero } from '../world/models.js';
import { glow } from './fx.js';

const V = new THREE.Vector3(), W = new THREE.Vector3(), RED = '#ff4a2a', GOLD = '#ffd36b';
export const DOOM_STAGES = [17, 18];
const STORM = 9; // seconds of ordinary lightning before the blow nobody survives

/** The end of the story: two breakthroughs that cannot be won, the man at the gate, and the last blow. */
export class Fate {
  constructor(g) { this.g = g; this.doom = null; this.awake = false; this.down = null; this.last = null; this.met = false; this.lost = []; this.spirit = null; this.shade = null; }
  /** The world was rebuilt, another save was loaded, or the player woke up elsewhere. */
  reset() {
    const pl = this.g.player; if (pl) { pl.held = 0; pl.downed = false; if (this.down && !pl.dead) pl.hp = Math.max(pl.hp, 1); }
    if (this.doom) this.g.eyes.reset(); this.doom = this.down = this.last = null; this.#gone(); this.g.hud.white(false); this.g.hud.cine(false); this.over();
  }
  /** The fight ended, either way: he forgets the awakening and broken weapons are whole again. */
  over() { this.awake = false; const d = this.g.save.gear; for (const id of this.lost) if (d.own.includes(id) && !d.slots.includes(id) && d.slots.length < SLOTS) d.slots.push(id); this.lost = []; }
  #gone() { for (const k of ['spirit', 'shade']) { this[k]?.group.removeFromParent(); this[k] = null; } }

  // ---- the two breakthroughs
  get due() { const { save } = this.g; return save.fate < 2 && save.stage >= DOOM_STAGES[save.fate]; }
  start() { const { hud, audio, cam, save } = this.g; this.doom = { n: save.fate, t: 0, next: 1.6, step: 0 }; hud.banner('محنة الدمار', save.fate ? 'المحنة الأخيرة' : 'محنة ما عدّاها أحد', RED); hud.toast('الصواعق ما توقف. اهرب منها قد ما تقدر', 'boss'); audio.play('break'); cam.shake(0.6); }
  #bolt(r = 1.6, h = 60) { const { fx, player: pl, audio, cam } = this.g; fx.pillar(pl.pos, RED, r, h, 1.1); V.copy(pl.pos).y += 1; fx.burst(V, '#ffffff', 40, { speed: 14, size: 0.4, life: 0.9 }); fx.ring(V, RED, 0.5, 16, 0.7); audio.play('boom'); cam.shake(1); }
  #doom(dt) {
    const d = this.doom, { player: pl, combat, world, hud, audio, fx, eyes, events, save, cam } = this.g; d.t += dt;
    if (pl.dead) { this.doom = null; events.calm = -20; return; }
    if (d.t < STORM) {
      if ((d.next -= dt) <= 0) { d.next = 0.85; const p = pl.pos, a = Math.random() * 6.28, H = (x, z, w) => combat.hazard(events.sky, { shape: 'circle', x, z, r: 2.9 }, w, pl.maxHp * 0.13, { color: RED, tall: 30, land: () => { V.set(x, Math.max(0, world.heightAt(x, z)), z); fx.pillar(V, RED, 0.8, 44, 0.5); audio.play('crit'); cam.shake(0.2); } }); H(p.x, p.z, 1); H(p.x + Math.sin(a) * 6, p.z + Math.cos(a) * 6, 1.15); }
      return;
    }
    const at = (n, t) => d.step === n && d.t >= STORM + t && (d.step++, true);
    if (at(0, 0)) { combat.cancel(events.sky); pl.held = 20; hud.toast('جسمك ما يتحرك!', 'boss'); audio.play('time'); }
    if (d.step > 0 && d.step < 5) { pl.held = 1; if (Math.random() < dt * 30) fx.swirl(pl.pos, RED, 3, 6, 1, { up: 3, inward: 1.2, size: 0.3 }); cam.pitch += (0.16 - cam.pitch) * Math.min(1, dt * 2); }
    if (at(1, 1.6)) { this.#bolt(3, 90); pl.hp = 1; pl.hurt = 1; pl.downed = true; pl.deadT = 0; hud.flash(); audio.play('death'); hud.toast('ما بقى فيك إلا نفس واحد', 'boss'); }
    if (at(2, 3.4)) eyes.open(true);
    if (at(3, 5.6)) { audio.play('roar'); cam.shake(0.5); hud.toast('الصاعقة الأخيرة نازلة عليك!', 'boss'); if (d.n) this.#shade(); }
    if (at(4, 6.9)) {
      V.copy(pl.pos).y += d.n ? 3.6 : 7; this.#ray(new THREE.Vector3(V.x, V.y + 90, V.z), V, RED, 1.2, 0.8); fx.sphere(V, '#ffffff', 0.5, 9, 0.7, 0.8); fx.sphere(V, RED, 0.5, 15, 1, 0.5); fx.burst(V, GOLD, 90, { speed: 20, size: 0.45, life: 1.2 }); audio.play('shatter'); audio.play('light'); cam.shake(1);
      if (!d.n) for (const k of [-1, 1]) this.#ray(eyes.at(k), V, GOLD, 1.6, 1.3);
      hud.toast(d.n ? 'رجال مغطى وجهه صد الصاعقة بيده!' : 'شعاع من العين كسر الصاعقة!', 'gold');
    }
    if (at(5, 10)) {
      this.doom = null; eyes.close(); if (this.shade) { V.copy(this.shade.group.position).y += 1.4; fx.sphere(V, RED, 3, 0.2, 0.5, 0.8); } this.#gone(); pl.held = 0; pl.downed = false; save.fate = d.n + 1; save.talent = Math.min(MAX_TALENT, save.talent + 1); pl.refresh(true); pl.invuln = 2; events.calm = -12;
      fx.pillar(pl.pos, GOLD, 1.6, 60, 2); audio.play('quest'); hud.banner('ما متّ', d.n ? 'أحد وقف بينك وبين الموت' : 'أحد فوق ما يبيك تموت', GOLD); this.g.persist(true);
    }
  }
  /** He stands over you with one hand up. */
  #shade() { const { player: pl, root, cam, fx } = this.g, m = this.shade = createEnemy('ruin', RED, 1.2); m.group.position.set(pl.pos.x + Math.sin(cam.yaw) * 2.4, pl.pos.y + 0.7, pl.pos.z + Math.cos(cam.yaw) * 2.4); m.group.rotation.y = cam.yaw + Math.PI; root.add(m.group); V.copy(m.group.position).y += 1.4; fx.sphere(V, RED, 0.3, 5, 0.5, 0.7); this.g.audio.play('void'); }
  #ray(a, b, color, r, life) {
    const len = a.distanceTo(b), m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.4, r, len, 12, 1, true).rotateX(Math.PI / 2), glow(color, 0.9)); m.material.fog = false; m.frustumCulled = false; m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.renderOrder = 9;
    this.g.fx.add(m, life, (k) => { m.material.opacity = 0.9 * (1 - k); m.scale.set(1 - k * 0.7, 1 - k * 0.7, 1); });
  }

  // ---- the man at the gate
  get waiting() { const { save } = this.g; return save.fate >= 2 && save.bosses.includes('gate'); }
  meet(b) { b.name = '؟؟؟'; const lines = this.met ? FATE.again : FATE.meet; const speaker = this.met ? FATE.father : '؟؟؟'; this.met = true; const { cam, player: pl } = this.g; cam.yaw = pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z) + 0.25; cam.pitch = 0.16; b.yaw = Math.atan2(pl.pos.x - b.pos.x, pl.pos.z - b.pos.z); b.model.group.rotation.y = b.yaw; cam.snap(); cam.update(0.016, this.g.input); this.g.openDialogue(speaker, lines, () => { b.name = b.def.name; if (b.engaged) this.g.hud.boss(b); this.g.audio.play('roar'); this.g.cam.shake(0.8); }); }
  /** Only the blood weapon cuts him; every other one breaks in your hand. */
  shatter() {
    const { gear, hud, audio, fx, player: pl, save } = this.g, id = gear.id; if (!id) return; const name = gear.held.name; this.lost.push(id); save.gear.slots = save.gear.slots.filter((x) => x !== id); save.gear.cur = 0; pl.swing = -1;
    V.copy(pl.pos).y += 1.2; fx.burst(V, '#d9e2ec', 40, { speed: 9, up: 4, gravity: 12, size: 0.24, life: 0.8 }); audio.play('shatter'); hud.toast(`${name} انكسر عليه! ما يجرحه إلا سلاح الدم`, 'boss');
  }
  /** The first death in this fight is not the end. True when it was taken over. */
  fall() {
    const b = this.g.bosses.current, { player: pl, combat, audio, hud, cam, fruit } = this.g; if (b?.id !== 'ruin' || !b.alive || !b.engaged || this.awake || this.last) return false; if (this.down) return true;
    combat.clear(); fruit.clear(); this.down = { t: 0, step: 0 }; pl.hp = 1; pl.held = 20; pl.downed = true; pl.deadT = 0; pl.flying = false; pl.meditating = false; pl.swing = pl.roll = -1; pl.blocking = false; pl.lock = null; b.pause = true; b.attack = -1; b.swingT = 0; b.hp = Math.max(b.hp, b.maxHp * 0.3);
    this.#bolt(2.4, 70); audio.play('death'); hud.flash(); cam.shake(1); return true;
  }
  #down(dt) {
    const d = this.down, { player: pl, fx, hud, audio, bosses, root, cam } = this.g; d.t += dt; pl.held = 1; if (Math.random() < dt * 40) fx.emit(pl.pos.x, pl.pos.y + 0.3, pl.pos.z, Math.random() * 2 - 1, 1.5, Math.random() * 2 - 1, '#c4121f', 0.35, 0.9);
    if (d.step === 0 && d.t > 1.5) { d.step = 1; hud.toast('دمك طاح على سلاح الدم...', 'boss'); audio.play('witch'); }
    if (d.step === 1 && d.t > 2.6) {
      d.step = 2; const h = this.spirit = createHero(), mat = glow('#9fd8ff', 0.5, false); h.group.traverse((o) => { if (o.isSkinnedMesh) { if (o.renderOrder !== 2) o.material = mat; } });
      h.group.position.set(pl.pos.x + Math.sin(cam.yaw + 0.6) * 1.9, pl.pos.y + 0.15, pl.pos.z + Math.cos(cam.yaw + 0.6) * 1.9); h.group.rotation.y = Math.atan2(pl.pos.x - h.group.position.x, pl.pos.z - h.group.position.z); root.add(h.group); V.copy(h.group.position).y += 1; fx.sphere(V, '#9fd8ff', 0.3, 4, 0.7, 0.6); audio.play('ring');
    }
    if (d.step === 2 && d.t > 3.8) {
      d.step = 3; this.g.openDialogue(FATE.brother, FATE.wake, () => {
        const b = bosses.current; this.down = null; if (this.spirit) { V.copy(this.spirit.group.position).y += 1; fx.burst(V, '#9fd8ff', 60, { speed: 8, size: 0.35, life: 1.4, home: true }); } this.#gone(); this.awake = true; pl.held = 0; pl.downed = false; pl.refresh(true); pl.stamina = 100; pl.invuln = 2.5; pl.glow = 999; if (b) b.pause = false;
        fx.pillar(pl.pos, RED, 2, 80, 2.4); fx.ring(pl.pos, GOLD, 0.5, 20, 0.9); audio.play('break'); cam.shake(1); hud.banner('صحى سلاح الدم', 'قوة أخوك صارت معك', RED);
      });
    }
  }
  slain() { this.last = { t: 0, step: 0 }; this.g.player.invuln = 99; }
  /** He is dead and his strength is yours. The next swing ends the world. */
  #last(dt) {
    const l = this.last, { player: pl, fx, hud, audio, cam } = this.g; l.t += dt; if (pl.dead) { this.last = null; return; }
    if (l.step === 0 && l.t > 1.5) { l.step = 1; this.g.openDialogue(FATE.father, FATE.end, () => { l.step = 2; l.t = 0; pl.glow = 999; pl.swing = -1; fx.pillar(pl.pos, RED, 3, 120, 3); audio.play('break'); cam.shake(1); hud.banner('ورثت قوة الدمار', 'قوتك تضاعفت مية مرة', RED); hud.toast('اضرب ضربة وحدة', 'gold'); }); }
    else if (l.step === 2) { if (Math.random() < dt * 40) fx.swirl(pl.pos, RED, 2, 3, 1, { up: 4, inward: 0.3, size: 0.35 }); if ((l.t > 0.4 && pl.swing >= 0) || l.t > 14) { l.step = 3; l.t = 0; pl.held = 9; V.copy(pl.pos).y += 1; fx.sphere(V, '#ffffff', 1, 260, 2.4, 0.8); fx.ring(V, RED, 1, 300, 2.2); fx.ring(V, GOLD, 1, 200, 2.4); audio.play('break'); audio.play('boom'); audio.play('roar'); hud.white(true); } }
    else if (l.step === 3) { cam.shake(1); pl.held = 1; if (l.t > 3) { this.last = null; pl.held = 0; this.over(); this.g.finale(); } }
  }

  update(dt) {
    if (this.spirit) this.spirit.update(dt, { speed: 0, grounded: true, flying: false, attack: -1, combo: 0, hurt: 0, dead: 0, meditating: false }); if (this.shade) this.shade.update(dt, { speed: 0, grounded: false, flying: false, attack: 0.42, combo: 2, hurt: 0, dead: 0, meditating: false });
    this.g.hud.cine(this.g.player.held > 0);
    if (this.doom) this.#doom(dt); else if (this.down) this.#down(dt); else if (this.last) this.#last(dt);
  }
}
