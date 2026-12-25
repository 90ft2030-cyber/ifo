import * as THREE from 'three';
import { KINDS, RARITY, SLOTS, ELIXIRS_PER_STAGE, coinsFor, pillPrice, elixirPrice } from '../data/items.js';
import { WEAPONS } from '../data/content.js';
import { CONTINENTS, LANDMARKS } from '../data/lore.js';
import { stageSpan } from './rules.js';
import { PILLS, MOVES } from './moves.js';
import { glow } from './fx.js';

const V = new THREE.Vector3(), WEAPON_BONE = 26, LEFT_HAND = 7;
export const weapon = (id) => WEAPONS.find((w) => w.id === id) || null;
const metal = (c, e = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: e });

/** The same dry places in every game: `share` per continent, away from landmarks and from each other. */
export function places(g, share, seed, gap) {
  const { world, solids } = g, out = []; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (const c of CONTINENTS) {
    const xs = c.polygon.map((p) => p[0]), zs = c.polygon.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    for (let n = 0, i = 0; n < (share[c.id] || 0) && i < 1200; i++) {
      const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0), y = world.heightAt(x, z); if (world.continentAt(x, z) !== c.id || y < 2) continue;
      if (Math.abs(world.heightAt(x + 2, z) - y) > 1.6 || Math.abs(world.heightAt(x, z + 2) - y) > 1.6) continue;
      if (LANDMARKS.some((l) => Math.hypot(world.landmarks[l.id].position.x - x, world.landmarks[l.id].position.z - z) < l.radius + 14) || out.some((s) => Math.hypot(s.x - x, s.z - z) < gap) || solids.near(x, z).some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 2)) continue;
      out.push({ x, y, z, land: c.id }); n++;
    }
  }
  return out;
}

/** A found weapon in the hand: simple shapes along +z, the way the sword points. */
function weaponMesh(kind, color) {
  const g = new THREE.Group(), steel = metal('#d9e2ec', 0.12), dark = metal('#3a2a26'), hue = metal(color, 0.55);
  const add = (geo, mat, z = 0, y = 0, x = 0, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m); return m; }, Q = Math.PI / 2;
  const blade = (len, w, t, z, mat = steel, curve = 0) => { const s = new THREE.Shape(); s.moveTo(0, -w); s.lineTo(len * 0.82, -w * 0.9 + curve * 0.7); s.lineTo(len, w * 0.3 + curve); s.lineTo(len * 0.8, w + curve * 0.6); s.lineTo(0, w); const b = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); b.translate(0, 0, -t / 2); b.rotateY(-Q); const m = new THREE.Mesh(b, mat); m.position.z = z; g.add(m); };
  if (kind === 'spear') { add(new THREE.CylinderGeometry(0.016, 0.016, 2.1, 7), dark, 0.25, 0, 0, Q); blade(0.46, 0.05, 0.018, 1.28); add(new THREE.ConeGeometry(0.07, 0.16, 8), hue, 1.24, 0, 0, Q); }
  else if (kind === 'sabre') { add(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 7), dark, 0, 0, 0, Q); add(new THREE.BoxGeometry(0.05, 0.2, 0.05), hue, 0.17); blade(1.12, 0.085, 0.024, 0.18, steel, 0.12); blade(0.9, 0.018, 0.03, 0.22, hue, 0.08); }
  else if (kind === 'gauntlets') { add(new THREE.BoxGeometry(0.13, 0.13, 0.17), steel, 0.02); for (const y of [-0.045, 0, 0.045]) add(new THREE.ConeGeometry(0.02, 0.15, 5), hue, 0.17, y, 0, Q); add(new THREE.TorusGeometry(0.08, 0.018, 6, 14), hue, -0.08); }
  else if (kind === 'fan') { for (let i = -4; i <= 4; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.01, 0.56).translate(0, (i % 2) * 0.006, 0.3), i % 2 ? hue : steel); p.rotation.y = i * 0.17; g.add(p); } add(new THREE.SphereGeometry(0.03, 8, 6), dark); }
  else { add(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 7), dark, 0, 0, 0, Q); add(new THREE.BoxGeometry(0.04, 0.2, 0.04), hue, 0.12); blade(0.98, 0.036, 0.014, 0.13); blade(0.8, 0.009, 0.02, 0.16, hue); }
  g.traverse((o) => { o.castShadow = !!o.isMesh; }); return g;
}

/** Puts the right weapon in a hero's hand and folds away the sword the body was made with. Also used for friends. */
export class Hand {
  constructor(hero) { this.hero = hero; this.shown = ''; this.held = []; hero.group.traverse((o) => { if (o.isSkinnedMesh) this.bones ||= o.skeleton.bones; }); }
  #drop() { for (const m of this.held) { m.removeFromParent(); m.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); } this.held = []; }
  /** After the hero moved. */
  update(kind, color, own) {
    const want = own && kind === 'sword' ? '' : `${kind}|${color}`, b = this.bones[WEAPON_BONE], fists = kind === 'gauntlets'; this.hero.setStyle(kind);
    if (want !== this.shown) { this.shown = want; this.#drop(); if (want) { this.held.push(weaponMesh(kind, color)); b.parent.add(this.held[0]); if (fists) { this.held.push(weaponMesh(kind, color)); this.bones[LEFT_HAND].add(this.held[1]); } } }
    if (!this.held.length) return;
    for (const m of this.held) { m.position.copy(b.position); m.quaternion.copy(b.quaternion); m.scale.copy(b.scale); if (fists) m.rotateX(Math.PI / 2); } b.scale.setScalar(0.0001);
  }
}

/** Weapons, coins, chests, the shop and what falls when you die. */
export class Gear {
  constructor(g) { this.g = g; this.chests = []; this.hand = null; this.land = null; this.dots = []; }
  get d() { return this.g.save.gear; }
  get id() { return this.d.cur > 0 ? this.d.slots[this.d.cur - 1] || null : null; }
  /** What is in the hand: a found weapon, or the blood weapon that grows with its owner. */
  get held() {
    const w = weapon(this.id); if (w) return { ...w, blood: false, mul: RARITY[w.rarity].mul, color: RARITY[w.rarity].color };
    return { id: null, name: `${KINDS[this.d.kind || 'sword'].name} الدم`, kind: this.d.kind || 'sword', perk: 'none', blood: true, mul: 1 + this.g.save.stage * 0.013, color: '#ff4a55', line: 'ورثته من يوم انولدت، ويكبر معك' };
  }
  /** Its moves: five light, four heavy, one out of a roll. */
  get moves() { return MOVES[this.held.kind]; }
  style(s) {
    const h = this.held, k = KINDS[h.kind]; if (s.id === 'plunge') return { ...s, mul: s.mul * k.mul * h.mul };
    return { ...s, dur: s.dur * k.dur, mul: s.mul * k.mul * h.mul, reach: s.reach * k.reach, half: Math.min(3.2, s.half > 2 ? s.half : s.half * k.half), poise: s.poise * k.poise * (h.perk === 'guardbreak' ? 1.5 : 1), shot: s.blast ? 0 : s.shot ?? k.shot ?? 0 };
  }
  rarity(id) { return weapon(id)?.rarity ?? 0; }
  get crit() { return (this.held.perk === 'crit' ? 0.14 : 0) + (this.g.fruit.luck > 0 ? 0.3 : 0); }

  /** After a weapon hit lands. */
  onHit(foe, dmg) {
    const { player: pl, combat, fx } = this.g, p = this.held.perk;
    if (p === 'lifesteal') pl.heal(Math.min(dmg * 0.04, pl.maxHp * 0.012)); else if (p === 'qi') pl.mana = Math.min(pl.maxMana, pl.mana + pl.maxMana * 0.012); else if (p === 'stamina') pl.stamina = Math.min(100, pl.stamina + 4);
    else if (p === 'chill' && !foe.boss && Math.random() < 0.22) { foe.stun = Math.max(foe.stun, 0.9); fx.sphere({ x: foe.pos.x, y: foe.pos.y + foe.height / 2, z: foe.pos.z }, '#9fdcff', 0.3, foe.height * 0.8, 0.4, 0.4); }
    else if ((p === 'bleed' || p === 'burn') && !foe.dot && foe.alive) { foe.dot = true; const n = p === 'burn' ? 3 : 4, part = dmg * (p === 'burn' ? 0.13 : 0.1); for (let i = 1; i <= n; i++) combat.after(i * 0.6, () => { if (i === n) foe.dot = false; if (foe.alive) this.#tick(foe, part, p === 'burn' ? '#ff9b30' : '#ff4a55'); }); }
  }
  #tick(foe, n, color) {
    const { fx, hud, net } = this.g, d = Math.max(1, Math.round(n)); V.set(foe.pos.x, foe.pos.y + foe.height * 0.6, foe.pos.z); fx.burst(V, color, 5, { speed: 3, size: 0.2, life: 0.4 }); hud.number(V, d, 'dmg');
    if (foe.boss) net?.hitBoss(foe, Math.min(d, foe.hp)); foe.hp -= d; if (foe.hp <= 0) { foe.hp = 0; foe.die(); }
  }

  // ---- owning
  swap() { const n = this.d.slots.length + 1; if (n < 2) { this.g.hud.toast('ما معك إلا سلاح الدم. الأسلحة الثانية في الصناديق والبوابات والمتجر', 'deny'); return; } this.equip((this.d.cur + 1) % n); }
  equip(i) { this.d.cur = i; const h = this.held; this.g.player.swing = -1; this.g.audio.play('clang'); this.g.hud.move(h.name); this.g.fx.ring({ x: this.g.player.pos.x, y: this.g.player.pos.y + 1, z: this.g.player.pos.z }, h.color, 0.3, 1.8, 0.3); this.g.persist(); }
  /** Put an owned weapon in the hand; the oldest one leaves when the three places are full. */
  wield(id) { const d = this.d; if (!d.own.includes(id)) return; if (!d.slots.includes(id)) { if (d.slots.length >= SLOTS) d.slots.shift(); d.slots.push(id); } this.equip(d.slots.indexOf(id) + 1); }
  stow(id) { const d = this.d, on = this.id; d.slots = d.slots.filter((x) => x !== id); d.cur = on && on !== id ? d.slots.indexOf(on) + 1 : 0; this.g.persist(); }
  give(id) {
    const w = weapon(id), d = this.d; if (!w) return; if (d.own.includes(id)) { this.coins(60 + w.rarity * 90); return; }
    d.own.push(id); if (d.slots.length < SLOTS) d.slots.push(id); this.g.audio.play('ring'); this.g.hud.toast(`${w.name}: ${KINDS[w.kind].name} · ${RARITY[w.rarity].name}`, 'gold', RARITY[w.rarity].color); this.g.events.saw('weapon', w.rarity); this.g.persist();
  }
  coins(n) { this.d.coins += Math.round(n); this.g.hud.gain(Math.round(n)); }
  /** A weapon of about this rarity that you do not have yet, or null. */
  roll(lo, hi) { const have = [...this.d.own, ...(this.d.grave?.own || [])], pool = WEAPONS.filter((w) => w.rarity >= lo && w.rarity <= hi && !have.includes(w.id)); return pool.length ? pool[Math.floor(Math.random() * pool.length)].id : null; }
  loot(foe) {
    this.coins(coinsFor(foe.stage, !!foe.elite, foe.boss) * (this.g.fruit.luck > 0 ? 2 : 1)); if (foe.boss) this.g.fruit.find(); const id = foe.boss ? this.roll(3, 4) : foe.elite && Math.random() < 0.14 ? this.roll(0, 2) : null; if (id) this.give(id);
  }

  // ---- shop
  offers() {
    const { save, player: pl } = this.g, d = this.d, used = d.elixirs[0] === save.stage ? d.elixirs[1] : 0;
    return [
      { id: 'pill', name: 'حبوب شفاء', line: 'تعبّي حبوبك كلها', price: pillPrice(save.stage), off: pl.pills >= PILLS.max ? 'حبوبك كاملة' : '' },
      { id: 'elixir', name: 'إكسير التشي', line: `يقربك من الاختراق. باقي لك ${Math.max(0, ELIXIRS_PER_STAGE - used)} في هالمرحلة`, price: elixirPrice(save.stage), off: used >= ELIXIRS_PER_STAGE ? 'جسمك ما يتحمل أكثر' : '' },
      ...WEAPONS.filter((w) => RARITY[w.rarity].price).map((w) => ({ id: w.id, weapon: w, name: w.name, line: w.line, price: RARITY[w.rarity].price, off: d.own.includes(w.id) ? 'عندك' : d.grave?.own.includes(w.id) ? 'طاح منك' : '' })),
    ];
  }
  buy(id) {
    const { save, player: pl, progression, audio } = this.g, d = this.d, o = this.offers().find((x) => x.id === id); if (!o || o.off || d.coins < o.price) { audio.play('deny'); return false; }
    d.coins -= o.price; audio.play('pick');
    if (id === 'pill') pl.pills = PILLS.max; else if (id === 'elixir') { d.elixirs = [save.stage, (d.elixirs[0] === save.stage ? d.elixirs[1] : 0) + 1]; progression.gainQi(stageSpan(save.stage) * 0.3); } else this.give(id);
    this.g.persist(); return true;
  }

  // ---- chests and the bundle you dropped
  build() {
    for (const c of this.chests) c.obj.removeFromParent(); this.bundle?.obj.removeFromParent(); this.bundle = null;
    this.chests = places(this.g, { wasteland: 13, demon: 5, heavenly: 6, dark: 2 }, 5150, 75).map((s, i) => {
      const obj = new THREE.Group(), rare = i % 4 === 3, wood = metal(rare ? '#4b2f6b' : '#7a4a26'), trim = metal(rare ? '#d9a5ff' : '#e0b04a', 0.25), part = (w, h, d, m, y, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(0, y, z); b.castShadow = true; return b; };
      const lid = new THREE.Group(); lid.position.set(0, 0.62, -0.42); lid.add(part(1.36, 0.3, 0.9, wood, 0.12, 0.42), part(0.16, 0.34, 0.94, trim, 0.13, 0.42), part(1.2, 0.02, 0.74, metal('#24140f'), -0.035, 0.42), part(0.2, 0.26, 0.08, trim, 0, 0.9));
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.5, 14, 10, 1, true).translate(0, 7.6, 0), glow(rare ? '#c98bff' : '#ffd36b', 0.2, false));
      obj.add(part(1.3, 0.62, 0.86, wood, 0.31), part(1.36, 0.08, 0.92, trim, 0.06), lid, ray); obj.position.set(s.x, s.y, s.z); obj.rotation.y = i * 2.4; obj.visible = false; this.g.root.add(obj);
      const open = this.d.chests.includes(i); ray.visible = !open; lid.rotation.x = open ? -1.9 : 0; return { ...s, i, obj, lid, ray, rare, open, k: open ? 1 : 0 };
    });
    this.#dropMesh();
  }
  #dropMesh() {
    this.bundle?.obj.removeFromParent(); this.bundle = null; const v = this.d.grave; if (!v) return;
    const obj = new THREE.Group(), y = Math.max(0, this.g.world.heightAt(v.x, v.z)), sack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 9), metal('#8a5a34')), tie = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 6, 14).rotateX(Math.PI / 2), metal('#ff4a55', 0.4));
    sack.scale.y = 0.85; sack.position.y = 0.34; tie.position.y = 0.7; obj.add(sack, tie, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.4, 30, 10, 1, true).translate(0, 15, 0), glow('#ff5a5a', 0.3, false))); obj.position.set(v.x, y, v.z); this.g.root.add(obj); this.bundle = { x: v.x, y, z: v.z, obj };
  }
  /** Death: coins and found weapons stay where you fell. The blood weapon never leaves you. */
  drop() {
    const d = this.d, old = d.grave, half = Math.floor(d.coins / 2), at = this.land || this.g.world.spawnPoint; if (!half && !d.own.length) return;
    d.grave = { x: at.x, z: at.z, coins: half + (old?.coins || 0), own: [...new Set([...d.own, ...(old?.own || [])])] }; d.coins -= half; d.own = []; d.slots = []; d.cur = 0; this.#dropMesh();
  }
  pickUp() {
    const d = this.d, v = d.grave; if (!v) return; d.grave = null; d.own = [...new Set([...d.own, ...v.own])]; for (const id of v.own) if (d.slots.length < SLOTS && !d.slots.includes(id)) d.slots.push(id);
    if (v.coins) this.coins(v.coins); this.#dropMesh(); this.g.audio.play('ring'); this.g.hud.toast('رجعت لك أغراضك', 'gold'); this.g.persist();
  }
  #open(c) {
    const { audio, fx, save, player: pl } = this.g; c.open = true; c.ray.visible = false; this.d.chests.push(c.i); V.set(c.x, c.y + 1, c.z); audio.play('pick'); fx.burst(V, c.rare ? '#c98bff' : '#ffd36b', 34, { speed: 7, up: 5, gravity: 9, size: 0.26, life: 0.9 }); fx.ring(V, '#fff3c0', 0.3, 3, 0.45);
    this.coins((30 + save.stage * 14) * (c.rare ? 2.5 : 1)); pl.pills = Math.min(PILLS.max, pl.pills + 1); const id = c.rare ? this.roll(1, 3) : Math.random() < 0.45 ? this.roll(0, 2) : null; if (id) this.give(id); if (c.rare) this.g.fruit.find(); this.g.events.saw('chest'); this.g.persist();
  }
  /** Something to use within reach. */
  near(p) {
    const b = this.bundle; if (b && Math.hypot(b.x - p.x, b.z - p.z) < 3 && Math.abs(b.y - p.y) < 4) return { p: b, label: 'خذ أغراضك', act: () => this.pickUp() };
    const c = this.chests.find((q) => !q.open && Math.hypot(q.x - p.x, q.z - p.z) < 2.8 && Math.abs(q.y - p.y) < 3); return c ? { p: c, label: 'افتح الصندوق', act: () => this.#open(c) } : null;
  }

  update(dt) {
    if (!this.d.kind && !this.asked && !this.g.events.gate && !this.g.bosses.engaged && !this.g.player.dead && (this.askIn = (this.askIn ?? 0.8) - dt) <= 0) { this.asked = true; this.g.toggleBag('arms'); } // a save from before the blood weapon
    const { player: pl, world } = this.g; if (pl.grounded && world.heightAt(pl.pos.x, pl.pos.z) > 0.5) this.land = { x: pl.pos.x, z: pl.pos.z };
    this.dots = this.chests.filter((c) => !c.open);
    for (const c of this.chests) { c.obj.visible = Math.hypot(c.x - pl.pos.x, c.z - pl.pos.z) < 210; if (c.open && c.k < 1) { c.k = Math.min(1, c.k + dt * 2.4); c.lid.rotation.x = -1.9 * (1 - (1 - c.k) ** 3); } }
  }
  /** After the hero moved: the weapon follows the hand. */
  pose() { const h = this.held; if (this.hand?.hero !== this.g.player.hero) this.hand = new Hand(this.g.player.hero); this.hand.update(h.kind, h.color, h.blood); }
}
