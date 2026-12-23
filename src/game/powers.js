import * as THREE from 'three';
import { POWERS, POWER_ORDER } from '../data/lore.js';
import { RING_BONUS } from './rules.js';
import { glow } from './fx.js';

const { Vector3 } = THREE;
const P = new Vector3();

/** The six powers of the Time Ruler. Damage numbers are multiples of a sword hit. */
export class Powers {
  constructor(g) { this.g = g; this.cd = {}; this.rockMat = null; this.storms = []; }
  reset() { this.cd = {}; this.storms = []; }
  owned(id) { return this.g.save.powers.includes(id); }
  mul(id) { return 1 + RING_BONUS * (this.g.save.rings[id] || 0); }

  use(id) {
    const g = this.g, pl = g.player, d = POWERS[id];
    if (pl.dead || pl.meditating) return false;
    if (!this.owned(id)) { g.hud.toast(`قوة ${d.name} للحين مختومة`, 'deny'); g.audio.play('deny'); return false; }
    if (this.cd[id] > 0) { g.audio.play('deny'); return false; }
    const cost = d.mana * pl.maxMana;
    if (pl.mana < cost) { g.hud.toast('المانا ما تكفي، تأمل شوي', 'deny'); g.audio.play('deny'); return false; }
    pl.mana -= cost; this.cd[id] = d.cooldown;
    g.net?.cast(id); g.audio.play(id); g.hud.did('power'); g.hud.cast(id);
    this[id](pl, d.color, this.mul(id));
    return true;
  }
  update(dt, input) {
    for (const id of POWER_ORDER) if (this.cd[id] > 0) this.cd[id] -= dt;
    POWER_ORDER.forEach((id, i) => { if (input.take(`p${i}`)) this.use(id); });
    for (const s of this.storms) this.#stormStep(s, dt);
    this.storms = this.storms.filter((s) => s.t > 0);
  }
  /** Where a directed power goes: a foe ahead, else the way the hero faces. */
  aim(range) {
    const { player: pl, combat, cam } = this.g;
    const t = combat.nearest(pl.pos, range, cam.yaw, 0.9) || combat.nearest(pl.pos, range * 0.5);
    const yaw = t ? Math.atan2(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z) : pl.speed > 1 ? pl.yaw : cam.yaw;
    pl.face(yaw, 0.45);
    return { t, yaw };
  }

  // الوقت: a clock face opens on the ground and everything hostile inside crawls.
  time(pl, color, mul) {
    const { fx, combat, root } = this.g, r = 20, life = 4.5 + mul, x = pl.pos.x, z = pl.pos.z, y = pl.pos.y;
    combat.slow = { x, z, r, t: life };
    fx.sphere(P.set(x, y + 1, z), color, 1, r, 0.7, 0.4); fx.ring(P.set(x, y + 0.4, z), '#ffffff', 1, r, 0.6, 0.06);
    const clock = new THREE.Group(); clock.position.set(x, y + 0.35, z); clock.rotation.x = -Math.PI / 2;
    const add = (geo, o, c = color) => { const m = new THREE.Mesh(geo, glow(c, o, false)); m.userData.o = o; clock.add(m); return m; };
    add(new THREE.RingGeometry(r - 0.5, r, 72), 0.9); add(new THREE.RingGeometry(r * 0.62, r * 0.63, 60), 0.6); add(new THREE.CircleGeometry(r, 60), 0.12);
    for (let i = 0; i < 12; i++) { const geo = new THREE.PlaneGeometry(i % 3 ? 0.25 : 0.6, i % 3 ? 1.6 : 2.8); geo.translate(0, r - 2.6, 0); add(geo, 0.9).rotation.z = i * Math.PI / 6; }
    const hand = (w, l) => { const geo = new THREE.PlaneGeometry(w, l - 3); geo.translate(0, 1.5 + l / 2, 0); return add(geo, 0.7, '#fff3e0'); };
    const a = hand(0.22, r * 0.8), b = hand(0.36, r * 0.5);
    for (const m of clock.children) { m.material.depthTest = false; m.renderOrder = 1; }
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 4), glow(color, 0.1, false)); dome.position.set(x, y, z); dome.material.side = THREE.BackSide;
    fx.add(dome, life, (k) => { dome.material.opacity = 0.16 * Math.min(1, (1 - k) * 6); });
    fx.add(clock, life, (k, dt) => {
      const s = Math.min(1, k * 14); clock.scale.set(s, s, 1); a.rotation.z -= dt * 1.4 * (1 - k); b.rotation.z -= dt * 0.35;
      for (const m of clock.children) m.material.opacity = m.userData.o * Math.min(1, (1 - k) * 6);
      if (Math.random() < dt * 30) { const q = Math.random() * 6.28, w = Math.random() * r; fx.emit(x + Math.cos(q) * w, y + Math.random() * 4, z + Math.sin(q) * w, 0, 0.25, 0, color, 0.24, 1.2); }
    });
    combat.blast(x, z, y + 1, r, 0.5 * mul, { color, knock: 0, sound: false });
    this.g.cam.shake(0.25);
  }

  // الأرض: a line of fangs bursts out of the ground.
  earth(pl, color, mul) {
    const { fx, combat, world, cam, audio } = this.g, { yaw } = this.aim(17), s = Math.sin(yaw), c = Math.cos(yaw), x0 = pl.pos.x, z0 = pl.pos.z;
    const struck = new Set();
    for (let i = 0; i < 8; i++) combat.after(i * 0.065, () => {
      const l = 2.6 + i * 2.05, x = x0 + s * l, z = z0 + c * l, y = world.heightAt(x, z);
      if (y < 0.2) return;
      const rock = new THREE.Group(); rock.position.set(x, y, z);
      const mats = [new THREE.MeshLambertMaterial({ color: '#7a5a33', flatShading: true, emissive: '#3a2408' }), new THREE.MeshBasicMaterial({ color })];
      for (let j = 0; j < 4; j++) {
        const h = (j ? 1.3 + Math.random() * 1.3 : 3.2 + i * 0.16), geo = new THREE.ConeGeometry(j ? 0.4 : 0.78, h, 5); geo.translate(0, h / 2 - 0.2, 0);
        const m = new THREE.Mesh(geo, mats[j === 3 ? 1 : 0]), a = j * 2.1 + i; if (j) m.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95);
        m.rotation.set(Math.sin(a) * (j ? 0.45 : 0.14) + 0.12 * c, a, -Math.cos(a) * (j ? 0.45 : 0.14)); rock.add(m);
      }
      fx.add(rock, 1.5, (k) => { rock.scale.setScalar(1); rock.scale.y = k < 0.08 ? k / 0.08 + 0.01 : 1; rock.position.y = y - Math.max(0, k - 0.7) / 0.3 * 4; });
      P.set(x, y + 0.4, z);
      fx.burst(P, '#b98f58', 12, { speed: 6, up: 6, gravity: 18, size: 0.42, life: 0.7 }); fx.burst(P, color, 7, { speed: 5, up: 7, gravity: 10, life: 0.6 }); fx.ring(P, color, 0.4, 2.8, 0.35);
      cam.shake(0.14);
      for (const f of [...combat.foes()]) if (!struck.has(f) && Math.hypot(f.pos.x - x, f.pos.z - z) < 2.3 + f.radius) { struck.add(f); combat.strike(f, 3.4 * mul, { from: { x: x0, z: z0 }, knock: 3, up: 9, color, stop: 0.05, heavy: true }); }
    });
  }

  // الأعاصير: a whirlwind that drags foes in and grinds them.
  storm(pl, color, mul) {
    const { fx } = this.g, { t, yaw } = this.aim(18), d = t ? Math.min(16, Math.hypot(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z)) : 8;
    const s = { x: pl.pos.x + Math.sin(yaw) * d, z: pl.pos.z + Math.cos(yaw) * d, t: 4.6, tick: 0.2, mul, color, y: 0 };
    s.y = Math.max(t ? t.pos.y : pl.flying ? pl.pos.y - 1 : 0, this.g.world.heightAt(s.x, s.z), 0);
    const twister = new THREE.Group(); s.obj = twister; twister.position.set(s.x, s.y, s.z);
    for (let i = 0; i < 9; i++) {
      const r = 0.7 + (i / 8) ** 1.4 * 3.6, geo = new THREE.TorusGeometry(r, 0.13 + i * 0.045, 5, 30, 4.4);
      const m = new THREE.Mesh(geo, glow(i % 3 === 0 ? '#ffffff' : color, 0.7, false)); m.rotation.x = Math.PI / 2; m.rotation.order = 'YXZ'; m.position.y = 0.3 + i * 1.05; m.userData.s = 13 - i * 0.8; twister.add(m);
    }
    const cone = new THREE.CylinderGeometry(4.2, 0.6, 9.4, 26, 6, true); cone.translate(0, 4.7, 0); const veil = new THREE.Mesh(cone, glow(color, 0.22, false)); twister.add(veil);
    fx.add(twister, s.t, (k, dt) => {
      const q = Math.min(1, k * 9) * Math.min(1, (1 - k) * 7); twister.scale.set(q + 0.01, Math.min(1, k * 7) + 0.01, q + 0.01);
      twister.position.set(s.x, s.y, s.z);
      twister.children.forEach((m, i) => { m.rotation.y -= dt * (m.userData.s || 5); if (m !== veil) { m.position.x = Math.sin(k * 26 + i * 0.6) * i * 0.07; m.position.z = Math.cos(k * 26 + i * 0.6) * i * 0.07; } });
    });
    this.storms.push(s);
  }
  #stormStep(s, dt) {
    const { fx, combat, cam } = this.g; s.t -= dt; s.tick -= dt;
    P.set(s.x, s.y, s.z);
    if (Math.random() < dt * 50) fx.swirl(P, Math.random() < 0.4 ? '#c9b48a' : s.color, 6, 1, 1, { spin: 4, inward: 1.4, up: 5, size: 0.3 });
    const near = combat.nearest(P, 14); if (near) { const d = Math.hypot(near.pos.x - s.x, near.pos.z - s.z) || 1; s.x += (near.pos.x - s.x) / d * Math.min(d, 2.5 * dt); s.z += (near.pos.z - s.z) / d * Math.min(d, 2.5 * dt); }
    for (const f of combat.foes()) {
      const dx = s.x - f.pos.x, dz = s.z - f.pos.z, d = Math.hypot(dx, dz) || 1; if (d > 13 || f.boss) continue;
      const pull = Math.min(14, d * 3.2) + 1; f.vel.x += (dx / d * pull - dz / d * 5 - f.vel.x) * Math.min(1, dt * 8); f.vel.z += (dz / d * pull + dx / d * 5 - f.vel.z) * Math.min(1, dt * 8);
      if (d < 3.2 && f.pos.y < s.y + 2.2) f.vel.y = 4;
    }
    if (s.tick <= 0) { s.tick = 0.42; cam.shake(0.08); combat.blast(s.x, s.z, s.y + 1.5, 4.3, 0.55 * s.mul, { color: s.color, knock: 0, from: P }); }
  }

  // الشيطنة: transformation, double damage and life steal (both applied in Player/Combat).
  demon(pl, color, mul) {
    const { fx, combat, cam } = this.g; pl.demon = 9 + mul; pl.hero.setDemonForm(true);
    P.copy(pl.pos).y += 1.1; fx.sphere(P, color, 0.4, 6, 0.5, 0.7); fx.sphere(P, '#2a0014', 0.2, 3, 0.35, 0.9); fx.ring(P, color, 0.5, 8, 0.5);
    fx.pillar(pl.pos, color, 1, 14, 0.9); fx.burst(P, color, 50, { speed: 12, size: 0.36, life: 0.8 }); fx.burst(P, '#1b0010', 24, { speed: 8, size: 0.5, life: 0.9 });
    cam.shake(0.7); combat.stop = 0.12; combat.blast(pl.pos.x, pl.pos.z, pl.pos.y + 1, 6, 0.9 * mul, { color, knock: 12, up: 4, heavy: true });
  }

  // الضوء: a lance through everything in a straight line.
  light(pl, color, mul) {
    const { fx, combat, cam } = this.g, { t, yaw } = this.aim(42), len = 46, from = new Vector3(pl.pos.x, pl.pos.y + 1.25, pl.pos.z);
    const dir = t ? new Vector3(t.pos.x, t.pos.y + t.height * 0.5, t.pos.z).sub(from).normalize() : new Vector3(Math.sin(yaw), pl.flying ? -Math.sin(cam.pitch) * 0.8 : 0, Math.cos(yaw)).normalize();
    const beam = new THREE.Group(); beam.position.copy(from); beam.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), dir);
    for (const [r, c, o] of [[0.85, '#ffc94a', 0.45], [0.45, color, 0.85], [0.18, '#ffffff', 1]]) { const geo = new THREE.CylinderGeometry(r, r * 0.6, len, 14, 1, true); geo.rotateX(Math.PI / 2); geo.translate(0, 0, len / 2); const m = new THREE.Mesh(geo, glow(c, o, false)); m.userData.o = o; beam.add(m); }
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.9 + i * 0.25, 1.06 + i * 0.25, 30), glow('#ffd873', 0.9, false)); m.position.z = 1.2 + i * 2.4; m.userData.o = 0.9; beam.add(m); }
    fx.add(beam, 0.5, (k) => { const w = k < 0.1 ? k * 10 : 1 - ((k - 0.1) / 0.9) ** 2; beam.scale.set(w + 0.01, w + 0.01, 1); for (const m of beam.children) m.material.opacity = m.userData.o * (1 - k * k); });
    for (let l = 1; l < len; l += 1.3) { P.copy(from).addScaledVector(dir, l); fx.burst(P, l % 2 < 1 ? '#ffd873' : color, 2, { speed: 3, size: 0.26, life: 0.7 }); }
    cam.shake(0.45); pl.vel.addScaledVector(dir, -4);
    for (const f of [...combat.foes()]) {
      P.set(f.pos.x, f.pos.y + f.height * 0.5, f.pos.z).sub(from); const l = P.dot(dir); if (l < -1 || l > len) continue;
      if (P.addScaledVector(dir, -l).length() < 1 + Math.max(f.radius, f.height * 0.45)) combat.strike(f, 3.8 * mul, { knock: 8, color: '#ffe28a', stop: 0.07, heavy: true });
    }
  }

  // الفراغ: blink; the place left behind collapses and explodes.
  void(pl, color, mul) {
    const { g } = this, { fx, combat, cam, solids, input } = g, m = input.move(), f = cam.forward();
    const yaw = m.len > 0.1 ? Math.atan2(f.x * m.y - f.z * m.x, f.z * m.y + f.x * m.x) : pl.yaw, s = Math.sin(yaw), c = Math.cos(yaw);
    const x = pl.pos.x, y = pl.pos.y, z = pl.pos.z, reach = pl.flying ? 18 : 10;
    // Step forward in small moves so walls and cliffs stop the blink.
    for (let l = 0; l < reach; l += 0.5) {
      const px = pl.pos.x, pz = pl.pos.z; pl.pos.x += s * 0.5; pl.pos.z += c * 0.5;
      const h = solids.floor(pl.pos.x, pl.pos.y + 1.3, pl.pos.z);
      if (solids.resolve(pl.pos, 0.42) || (!pl.flying && h > pl.pos.y + 1.3)) { pl.pos.x = px; pl.pos.z = pz; break; }
      if (h > pl.pos.y) pl.pos.y = h;
    }
    pl.yaw = yaw; pl.vel.set(s * 13, pl.flying ? pl.vel.y : Math.max(0, pl.vel.y), c * 13); pl.invuln = Math.max(pl.invuln, 0.45); pl.dash = 0.35; pl.swing = -1;
    P.set(x, y + 1, z); fx.sphere(P, '#12002e', 1.5, 0.2, 0.28, 0.65);
    for (let i = 0; i < 9; i++) { const k = i / 9; fx.burst(P.set(x + (pl.pos.x - x) * k, y + 1 + (pl.pos.y - y) * k, z + (pl.pos.z - z) * k), color, 4, { speed: 1.2, size: 0.45, life: 0.6 }); }
    const tear = new THREE.PlaneGeometry(1, 1.9); tear.translate(-0.5, 0.95, 0); const rift = new THREE.Mesh(tear, glow('#2a0a66', 0.9, false)), edge = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.7).translate(-0.5, 0, 0).rotateX(-Math.PI / 2), glow(color, 0.75, false)), trail = new THREE.Group(); trail.add(edge, rift);
    trail.position.set(x, y + 0.05, z); trail.rotation.y = yaw + Math.PI / 2; const span = Math.hypot(pl.pos.x - x, pl.pos.z - z);   // torn seam from the old place to the new
    fx.add(trail, 0.45, (k) => { trail.scale.set(span + 0.01, 1 - k, 1 - k); trail.position.y = y + 0.25 + k * 0.75; });
    fx.sphere(P.copy(pl.pos).setY(pl.pos.y + 1), color, 1.9, 0.2, 0.4, 0.8);
    fx.ring(P.copy(pl.pos).setY(pl.pos.y + 1), color, 2.4, 0.3, 0.3, 0.2, 0.9);
    combat.after(0.2, () => {
      P.set(x, y + 1, z); fx.sphere(P, color, 0.3, 5.4, 0.4, 0.75); fx.ring(P, '#ffffff', 0.5, 6, 0.35); fx.burst(P, color, 34, { speed: 11, size: 0.34, life: 0.6 }); fx.burst(P, '#1a0838', 14, { speed: 6, size: 0.6, life: 0.7 });
      cam.shake(0.35); g.audio.play('boom'); combat.blast(x, z, y + 1, 5, 2.4 * mul, { from: { x, z }, color, knock: 10, up: 4, stop: 0.06, heavy: true });
    });
  }
}
