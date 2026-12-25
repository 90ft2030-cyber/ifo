import * as THREE from 'three';
import { createHero } from '../world/models.js';
import { STAGES, POWERS, POWER_ORDER, BOSSES } from '../data/lore.js';
import { cleanName } from './save.js';
import { REALM_COLOR } from './player.js';
import { LIGHT, trailOf } from './moves.js';
import { KINDS, RARITY } from '../data/items.js';
import { Hand } from './gear.js';
import { streak } from './arts.js';

const POSES = [LIGHT[0], LIGHT[1], LIGHT[4], LIGHT[0], LIGHT[4]].map((m) => m.dur); // how long each animation slot plays on a friend's hero
const KIND_IDS = Object.keys(KINDS), OWN = RARITY.length; // OWN: the blood weapon, in place of a rarity

const BOSS_IDS = Object.keys(BOSSES), RATE = 0.1, FAR = 260, MAX = 12;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), r2 = (n) => Math.round(n * 100) / 100;
const F = { ground: 1, fly: 2, med: 4, dead: 8, demon: 16, away: 32 };

/** Another player's state, or null while they are not in the world. Everything here is untrusted. */
export function readPeer(d) {
  const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo), int = (v, hi) => Math.floor(num(v, 0, hi)), arr = (v) => (Array.isArray(v) ? v : []);
  if (!d || !Array.isArray(d.p) || d.p.length !== 3 || !d.p.every(Number.isFinite) || Math.hypot(d.p[0], d.p[2]) > 1100 || Math.abs(d.p[1]) > 400) return null;
  const a = arr(d.a), c = arr(d.c), b = arr(d.b), r = arr(d.r);
  return {
    name: cleanName(d.n) || 'محارب', x: d.p[0], y: d.p[1], z: d.p[2], yaw: Number.isFinite(d.y) ? wrap(d.y) : 0, speed: num(d.s, 0, 60), flags: int(d.f, 63), stage: int(d.st, STAGES.length - 1), hp: num(d.h, 0, 1),
    swing: int(a[0], 1e9), combo: int(a[1], 4), kind: KIND_IDS[int(a[2], KIND_IDS.length - 1)], rarity: a.length > 3 ? int(a[3], OWN) : OWN, cast: int(c[0], 1e9), power: POWER_ORDER[int(c[1], POWER_ORDER.length - 1)],
    boss: BOSS_IDS[int(b[0], BOSS_IDS.length - 1)], dealt: num(b[1], 0, 1e6), kills: int(b[2], 1e6), rings: POWER_ORDER.map((_, i) => int(r[i], 4)),
  };
}

/** Everyone else who has the link open right now, drawn in your world. Enemies stay your own;
 *  bosses take the damage of every player who stands at the same boss. */
export class Net {
  constructor(g) {
    this.g = g; this.room = null; this.state = 'wait'; this.others = new Map(); this.pool = [];
    this.swings = 0; this.combo = 0; this.casts = 0; this.power = 0; this.bossI = 0; this.dealt = 0; this.kills = 0; this.t = 0; this.sent = ''; this.inWorld = false;
  }
  async start(claude = globalThis.claude) {
    try {
      const room = claude?.use ? await claude.use('room') : null; if (!room) throw new Error('no room');
      this.room = room; this.state = 'on';
      room.onPeers((c) => this.#peers(c.peers), () => { this.room = null; this.state = 'off'; this.#peers([]); });
    } catch { this.state = 'off'; }
    this.g.hud.friends();
  }
  get list() { return [...this.others.values()]; }

  // ---- what others see of us
  swing(combo) { this.swings++; this.combo = combo; }
  cast(id) { this.casts++; this.power = POWER_ORDER.indexOf(id); }
  hitBoss(foe, dmg) { this.bossI = BOSS_IDS.indexOf(foe.id); this.dealt += dmg / foe.maxHp; }
  leave() { this.inWorld = false; this.sent = ''; this.room?.presence({ p: null }).catch(() => {}); }
  #send() {
    const { player: p, save, mode, settings, gear } = this.g, f = (p.grounded || p.swimming ? F.ground : 0) | (p.flying ? F.fly : 0) | (p.meditating ? F.med : 0) | (p.dead ? F.dead : 0) | (p.demon > 0 ? F.demon : 0) | (mode === 'play' ? 0 : F.away);
    const me = { n: cleanName(settings.name), p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)], y: r2(p.yaw), s: mode === 'play' ? r2(p.speed) : 0, f, st: save.stage, h: r2(p.hp / p.maxHp), a: [this.swings, this.combo, KIND_IDS.indexOf(gear.held.kind), gear.held.blood ? OWN : gear.held.rarity], c: [this.casts, this.power], b: [this.bossI, Math.round(this.dealt * 1e4) / 1e4, this.kills], r: POWER_ORDER.map((id) => Math.ceil((save.rings[id] || 0) / 2.5)) };
    const s = JSON.stringify(me); if (s === this.sent) return; this.sent = s; this.room.presence(me).catch(() => {});
  }

  // ---- everyone else
  #peers(peers) {
    const seen = new Set(); let changed = false;
    for (const q of peers) {
      if (q.sameTab || q.kind !== 'viewer' || seen.size >= MAX) continue; const d = readPeer(q.presence); if (!d) continue; seen.add(q.peer);
      let o = this.others.get(q.peer);
      if (!o) { o = this.#add(q.peer, d); changed = true; if (this.g.mode === 'play') this.g.hud.toast(`${d.name} دخل العالم`, 'gold'); }
      if (o.presence !== q.presence) { o.presence = q.presence; if (o.d.name !== d.name || o.d.stage !== d.stage) changed = true; this.#take(o, d); }
    }
    for (const [id, o] of this.others) if (!seen.has(id)) { this.others.delete(id); o.pivot.removeFromParent(); this.pool.push(o.pivot, o.hero); changed = true; if (this.g.mode === 'play') this.g.hud.toast(`${o.d.name} طلع`); }
    if (changed) this.g.hud.friends();
  }
  #add(id, d) {
    let hero = this.pool.pop(), pivot = this.pool.pop();
    if (!hero) { hero = createHero(); pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; pivot.add(hero.group); }
    this.g.root.add(pivot); pivot.position.set(d.x, d.y, d.z);
    const o = { id, hero, pivot, pos: pivot.position, d, yaw: d.yaw, vx: 0, vy: 0, vz: 0, age: 0, swingT: -1, deadT: 0, demon: false, aura: null, rings: '', flying: false, presence: null };
    hero.setDemonForm(false); hero.setAura(null); hero.setRings([]); this.others.set(id, o); return o;
  }
  #take(o, d) {
    const was = o.d, { g } = this, dt = Math.max(0.05, o.age), jump = Math.hypot(d.x - o.pos.x, d.y - o.pos.y, d.z - o.pos.z) > 30;
    if (jump || o.age > 0.6) { o.vx = o.vy = o.vz = 0; } else { o.vx = (d.x - was.x) / dt; o.vy = (d.y - was.y) / dt; o.vz = (d.z - was.z) / dt; }
    if (jump) o.pos.set(d.x, d.y, d.z);
    o.d = d; o.age = 0; o.flying = !!(d.flags & F.fly); o.color = d.flags & F.demon ? POWERS.demon.color : REALM_COLOR[STAGES[d.stage].realm];
    const demon = !!(d.flags & F.demon); if (demon !== o.demon) { o.demon = demon; o.hero.setDemonForm(demon); }
    const aura = demon || d.flags & F.med || (o.flying && d.speed > 30) ? o.color : null; if (aura !== o.aura) { o.aura = aura; o.hero.setAura(aura); }
    const rings = d.rings.join(); if (rings !== o.rings) { o.rings = rings; o.hero.setRings(d.rings.flatMap((n, i) => Array(n).fill(POWERS[POWER_ORDER[i]].color))); }
    const near = g.mode === 'play' && Math.hypot(d.x - g.player.pos.x, d.z - g.player.pos.z) < 120;
    if (d.swing > was.swing) { o.swingT = 0; const how = trailOf(d.kind, d.combo); if (near && how === 'arc') g.fx.slash(o, d.combo === 3 ? 2 : Math.min(2, d.combo), o.color, POSES[d.combo] * 1.15); else if (near) streak(g.fx, o, o.color, how === 'fist' ? 1.9 : 4, how === 'fist'); }
    if (d.cast > was.cast && near) this.#show(o, POWERS[d.power].color);
    if (d.dealt > was.dealt || d.kills > was.kills) this.#help(d, d.dealt - was.dealt, d.kills > was.kills);
  }
  /** A friend's power, as light only: its damage happens in their world. */
  #show(o, color) {
    const { fx } = this.g, p = { x: o.pos.x, y: o.pos.y + 1, z: o.pos.z };
    fx.sphere(p, color, 0.4, 5, 0.45, 0.6); fx.ring(p, color, 0.5, 9, 0.5); fx.pillar(o.pos, color, 0.8, 12, 0.7); fx.burst(p, color, 26, { speed: 11, size: 0.32, life: 0.7 });
  }
  #help(d, part, killed) {
    const { g } = this, b = g.bosses.current, p = g.player; if (!b?.alive || b.id === 'ruin' || b.id !== d.boss || g.mode === 'title' || p.dead) return;
    const reach = b.lair + 45; if (Math.hypot(p.pos.x - b.spot.x, p.pos.z - b.spot.z) > reach || Math.hypot(d.x - b.spot.x, d.z - b.spot.z) > reach) return;
    const dmg = killed ? b.hp : Math.round(Math.min(part, 0.25) * b.maxHp); if (dmg <= 0) return;
    b.helped = true; b.hp -= dmg; g.hud.number(b.pos, dmg, 'dmg', b.height * 0.6); b.hurtBy(dmg, 0, 0, 0);
  }
  /** Walk up to a friend: lands a few steps beside them. */
  goTo(id) {
    const { g } = this, o = this.others.get(id); if (!o || g.player.dead || g.bosses.engaged) return false;
    g.player.flying = false; g.player.place(o.d.x + 2.5, o.d.z + 1.5); g.cam.yaw = g.player.yaw = Math.atan2(o.d.x - g.player.pos.x, o.d.z - g.player.pos.z);
    g.fx.pillar(g.player.pos, g.player.color, 1.2, 20, 1); return true;
  }

  update(dt) {
    const { g } = this, b = g.bosses.current; if (b && !b.alive && !b.told) { b.told = true; this.bossI = BOSS_IDS.indexOf(b.id); this.kills++; }
    if (this.room && this.inWorld && (this.t += dt) >= RATE) { this.t = 0; this.#send(); }
    const k = 1 - Math.exp(-12 * dt), eye = g.camera.position;
    for (const o of this.others.values()) {
      const d = o.d; o.age += dt; const l = Math.min(o.age, 0.25);
      o.pos.x += (d.x + o.vx * l - o.pos.x) * k; o.pos.y += (d.y + o.vy * l - o.pos.y) * k; o.pos.z += (d.z + o.vz * l - o.pos.z) * k; o.yaw = wrap(o.yaw + wrap(d.yaw - o.yaw) * k); o.pivot.rotation.y = o.yaw;
      if (o.swingT >= 0 && (o.swingT += dt / POSES[d.combo]) >= 1) o.swingT = -1;
      const dead = !!(d.flags & F.dead); o.deadT = dead ? Math.min(1, o.deadT + dt / 0.9) : 0;
      o.pivot.visible = o.pos.distanceTo(eye) < FAR; if (!o.pivot.visible) continue;
      o.hero.update(dt, { speed: o.age > 1 ? 0 : d.speed, grounded: !!(d.flags & F.ground), flying: o.flying, attack: o.swingT, combo: d.combo, hurt: 0, dead: o.deadT, meditating: !!(d.flags & F.med) });
      (o.hero.hand ||= new Hand(o.hero)).update(d.kind, d.rarity === OWN ? '#ff4a55' : RARITY[d.rarity].color, d.rarity === OWN);
    }
  }
}
export const isAway = (d) => !!(d.flags & F.away);
