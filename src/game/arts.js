import * as THREE from 'three';
import { glow } from './fx.js';

const V = new THREE.Vector3();

/** What the big moves of each weapon kind send into the world after the blade itself: a crescent, cracks, falling spears, a whirlwind. */
export const ARTS = {
  /** A crescent that flies ahead and cuts every foe once. */
  wave(g, pl, s, hit) {
    const { fx, combat, audio } = g, yaw = pl.yaw, x = pl.pos.x, y = pl.pos.y + 1, z = pl.pos.z, sin = Math.sin(yaw), cos = Math.cos(yaw), range = s.range || 14, time = range / 24, color = hit.color, seen = new Set();
    const m = new THREE.Group(); for (const [k, c, o] of [[1, color, 0.75], [0.8, '#ffffff', 0.8]]) { const a = new THREE.Mesh(fx.crescent, glow(c, o)); a.scale.set(k, 1, k); a.position.z = (1 - k) * 0.6; a.userData.o = o; m.add(a); }
    m.rotation.set(0, yaw, 0.12, 'YXZ'); const w = s.width || 1.8;
    fx.add(m, time, (k) => { const q = w * (0.75 + k * 0.4); m.scale.set(q, 1, q * 0.7); m.position.set(x + sin * k * range, y + (fx.ground(x + sin * k * range, z + cos * k * range) - fx.ground(x, z)) * (pl.grounded ? 1 : 0), z + cos * k * range); for (const a of m.children) a.material.opacity = a.userData.o * Math.min(1, (1 - k) * 3); });
    for (let i = 1; i <= 7; i++) combat.after(i / 7 * time, () => hit(x + sin * i / 7 * range, z + cos * i / 7 * range, w, s.mul * s.art.mul, { seen, knock: 7, up: 2 }));
    audio.play('swing2');
  },
  /** The ground splits ahead in steps. */
  fissure(g, pl, s, hit) {
    const { fx, combat, audio, cam } = g, yaw = pl.yaw, x0 = pl.pos.x, z0 = pl.pos.z, seen = new Set();
    for (let i = 0; i < 6; i++) combat.after(0.05 + i * 0.07, () => {
      const d = 3.4 + i * 1.9, x = x0 + Math.sin(yaw) * d, z = z0 + Math.cos(yaw) * d; V.set(x, fx.ground(x, z) + 0.2, z);
      fx.burst(V, '#c9a878', 12, { speed: 5, up: 9, gravity: 20, size: 0.45, life: 0.6 }); fx.burst(V, hit.color, 8, { speed: 3, up: 11, gravity: 12, size: 0.35, life: 0.5 }); fx.pillar(V, hit.color, 0.5, 3.4, 0.4); if (i % 2 === 0) { audio.play('hit'); cam.shake(0.16); }
      hit(x, z, 1.9, s.mul * s.art.mul, { seen, knock: 3, up: 7, heavy: true });
    });
  },
  /** Spears of light come down around the target. */
  rain(g, pl, s, hit) {
    const { fx, combat, audio } = g, t = combat.nearest(pl.pos, 11, pl.yaw, 1.2), cx = t ? t.pos.x : pl.pos.x + Math.sin(pl.yaw) * 5, cz = t ? t.pos.z : pl.pos.z + Math.cos(pl.yaw) * 5;
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, r = i ? 1.7 : 0, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r, y = fx.ground(x, z);
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.13, 2.8, 6).rotateX(Math.PI), glow(i % 2 ? hit.color : '#ffffff', 0.95)); m.visible = false;
      fx.add(m, 0.62 + i * 0.07, (k) => { const time = k * (0.62 + i * 0.07) - i * 0.07, f = Math.min(1, Math.max(0, time) / 0.2); m.visible = time > 0; m.position.set(x, y + 1.2 + (1 - f) * 13, z); m.material.opacity = 0.95 * Math.min(1, (0.62 - time) * 3); });
      combat.after(0.2 + i * 0.07, () => { V.set(x, y + 0.3, z); fx.ring(V, hit.color, 0.2, 2, 0.28); fx.burst(V, hit.color, 8, { speed: 7, up: 4, size: 0.25, life: 0.4 }); audio.play('hit'); hit(x, z, 1.7, s.mul * s.art.mul, { knock: 0.5 }); });
    }
  },
  /** A small whirlwind that walks ahead, dragging foes into itself. */
  tornado(g, pl, s, hit) {
    const { fx, combat, audio } = g, yaw = pl.yaw, x0 = pl.pos.x, z0 = pl.pos.z; audio.play('swing2');
    for (let i = 0; i < 24; i++) combat.after(i * 0.05, () => {
      const d = 2.5 + i * 0.42, x = x0 + Math.sin(yaw) * d, z = z0 + Math.cos(yaw) * d; V.set(x, fx.ground(x, z), z); fx.swirl(V, i % 3 ? hit.color : '#ffffff', 2.2, 4.5, 7, { spin: 7, up: 4, inward: 0.4, life: 0.5, size: 0.3 }); if (i % 4 === 0) { V.y += 0.4 + (i % 3); fx.ring(V, hit.color, 0.8, 2.6, 0.4); }
      if (i % 5 === 2) hit(x, z, 2.6, s.mul * s.art.mul, { knock: -6, up: 4 });
    });
  },
};

/** Start a move's art. Every later hit belongs to the weapon that threw it: change or lose the weapon and the art is only light. */
export function release(g, pl, s) {
  const id = g.gear.id, color = pl.demon > 0 ? pl.color : g.gear.held.blood ? pl.color : g.gear.held.color;
  const hit = (x, z, r, mul, { seen = null, knock = 4, up = 0, heavy = false } = {}) => {
    if (g.gear.id !== id || pl.dead) return;
    for (const f of [...g.combat.foes()]) {
      if (seen?.has(f) || Math.hypot(f.pos.x - x, f.pos.z - z) > r + f.radius || Math.abs(f.pos.y + f.height / 2 - pl.pos.y - 1) > 6 + f.height / 2) continue;
      seen?.add(f); g.combat.strike(f, mul, { from: { x, z }, weapon: true, knock, up, color, heavy, light: !heavy, stop: 0.03, poise: s.poise * 0.4 }); if (g.gear.id !== id) return;
    }
  };
  hit.color = color; ARTS[s.art.id](g, pl, s, hit);
}
/** A blow drawn as a straight streak: a spear's thrust, or a fist with its ring of pressed air. */
export function streak(fx, owner, color, len, fist, side = 0) {
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.ConeGeometry(fist ? 0.2 : 0.11, 1, 8, 1, true).rotateX(Math.PI / 2), glow(color, 0.8)), core = new THREE.Mesh(new THREE.ConeGeometry(fist ? 0.09 : 0.045, 1, 6).rotateX(Math.PI / 2), glow('#ffffff', 0.95)); g.add(m, core);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 28), glow(color, 0.85)); g.add(ring); const yaw = owner.yaw, sx = Math.cos(yaw) * side, sz = -Math.sin(yaw) * side;
  fx.add(g, fist ? 0.2 : 0.24, (k) => {
    const e = 1 - (1 - k) ** 3; g.position.set(owner.pos.x + sx, owner.pos.y + (owner.flying ? 1.6 : 1.2), owner.pos.z + sz); g.rotation.y = yaw;
    for (const c of [m, core]) { c.scale.set(1 - k * 0.6, 1 - k * 0.6, len * (0.45 + 0.55 * e)); c.position.z = 0.5 + len * e * 0.5; } ring.position.z = 0.5 + len * (fist ? 0.75 : 0.95) * e; ring.scale.setScalar((fist ? 0.42 : 0.4) * (0.3 + e));
    m.material.opacity = 0.8 * (1 - k); core.material.opacity = 0.95 * (1 - k); ring.material.opacity = 0.85 * (1 - k);
  });
}
