import * as THREE from 'three';
import { createWorld } from '../world/world.js';
import { SHARED, STYLE_KEYS } from '../world/toon.js';
import { setModelQuality, warmModels } from '../world/models.js';
import { ENEMIES, QUESTS, STAGES, BOSSES, LANDMARKS, POWERS } from '../data/lore.js';
import { stageForQi } from './rules.js';
import { freshSave, loadSave, storeSave, loadSettings, storeSettings } from './save.js';
import { Input } from './input.js';
import { CameraRig } from './camera.js';
import { Solids } from './solids.js';
import { Sound } from './audio.js';
import { Fx } from './fx.js';
import { Combat } from './combat.js';
import { Player } from './player.js';
import { Powers } from './powers.js';
import { Enemies } from './enemies.js';
import { Bosses } from './bosses.js';
import { Progression } from './progression.js';
import { Quests } from './quests.js';
import { Hud } from './hud.js';
import { Cloud } from './cloud.js';
import { Net } from './net.js';
import { Gear } from './gear.js';
import { Fruit } from './fruit.js';
import { Eyes } from './eyes.js';
import { Events } from './events.js';
import { Fate } from './fate.js';
import { Bag } from './bag.js';

const coarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
const STEP = 1 / 45;

export class Game {
  constructor(canvas) {
    const touch = coarse();
    this.canvas = canvas; this.mode = 'title'; this.time = 0; this.fps = 60; this.saveT = 0; this.slowFrames = 0; this.scale = 1; this.deadT = 0;
    this.settings = loadSettings({ quality: touch ? 'low' : 'high', diff: 'normal', sound: true, volume: 0.8, sensitivity: 1, name: '' });
    const kept = loadSave(), stored = kept && !kept.blank ? kept : null; this.save = kept || freshSave(); this.written = ''; this.has = !!stored; this.settings.name ||= this.save.name; this.save.stage = stageForQi(this.save.qi);
    this.audio = new Sound(this.settings);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.settings.quality === 'high', powerPreference: 'high-performance' });
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 2600);
    this.root = new THREE.Group();
    this.input = new Input(canvas, { onAction: (a) => this.#action(a), onTouch: () => this.hud.setTouch(true), onLockLost: () => { if (this.mode === 'play') this.togglePause(); } });
    this.input.touchMode = touch; this.input.sensitivity = this.settings.sensitivity; this.input.remap(this.settings.keys); this.input.active = () => this.mode === 'play';
    this.cam = new CameraRig(this, this.camera);
    this.#buildWorld();
    this.fx = new Fx(this); this.combat = new Combat(this); this.hud = new Hud(this); this.hud.setTouch(touch); this.hud.bind(this.input);
    this.gear = new Gear(this); this.fruit = new Fruit(this); this.eyes = new Eyes(this); this.events = new Events(this); this.fate = new Fate(this); this.bag = new Bag(this);
    this.player = new Player(this); this.powers = new Powers(this); this.enemies = new Enemies(this); this.bosses = new Bosses(this); this.progression = new Progression(this); this.quests = new Quests(this); this.net = new Net(this);
    this.cloud = new Cloud({ onFound: (s) => this.#found(s), onState: () => this.#cloudState(), onSaved: () => this.hud.saved() });
    this.hud.bakeMap(); this.#enter(); this.hud.title(stored); this.cloud.start(); this.net.start();
    this.#resize(); addEventListener('resize', () => this.#resize()); addEventListener('orientationchange', () => this.#resize());
    addEventListener('blur', () => { if (this.mode === 'play' && !document.hasFocus()) this.#pauseIfPlaying(); });
    document.addEventListener('visibilitychange', () => { this.audio.suspend(document.hidden); if (document.hidden) { this.#pauseIfPlaying(); this.persist(true); } else this.cloud.stale(); });
    addEventListener('pagehide', () => this.persist(true));
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => this.audio.start());
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.#pauseIfPlaying(); });
    this.last = performance.now(); this.renderer.setAnimationLoop((t) => this.#frame(t));
  }

  #buildWorld() {
    this.scene = new THREE.Scene(); const high = this.settings.quality === 'high';
    this.renderer.shadowMap.enabled = high; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    setModelQuality(this.settings.quality); warmModels([...Object.values(ENEMIES), ...Object.values(BOSSES)].map((d) => [d.model, d.color]));
    this.world = createWorld(this.scene, { quality: this.settings.quality }); this.solids = new Solids(this.world); this.scene.add(this.root);
  }
  /** Put the saved state into the running world. */
  #enter() {
    const { save, player: pl, world } = this;
    this.fate.reset(); this.fate.met = false; this.combat.clear(); this.fx.clear(); this.enemies.clear(); this.bosses.clear(); this.powers.reset(); this.fruit.reset(); this.eyes.reset(); this.fruit.offered = false; pl.reset(); pl.demon = 0;
    pl.hp = pl.maxHp * (save.hp || 1); pl.mana = pl.maxMana * (save.mana ?? 1); pl.refresh();
    for (const id of save.bosses) if (id === 'gate') world.setGateOpen(true); else if (POWERS[id]) world.setTombCleared(id);
    if (!save.bosses.includes('gate')) world.setGateOpen(false);
    this.progression.buildCrystals(); this.events.close(false); this.events.trial = null; this.gear.build(); this.events.build();
    const s = save.pos || [world.spawnPoint.x, world.spawnPoint.z]; pl.place(s[0], s[1]);
    const g = this.quests.place(); if (g) { this.cam.yaw = pl.yaw = Math.atan2(g.position.x - pl.pos.x, g.position.z - pl.pos.z); }
    this.cam.snap();
  }

  // ---- modes: title | play | pause | map | dialogue | ending
  begin(fresh, kind = null) {
    this.cloud.claim(); this.asked = fresh && this.cloud.state === 'on'; // a new game chosen with the account save in view
    if (fresh) { this.#use({ ...freshSave(), rev: this.save.rev + 1 }); this.save.gear.kind = kind; }
    this.startRev = this.save.rev; this.hud.close(); this.hud.show(true); this.mode = 'play'; this.net.inWorld = true; this.persist(true); this.input.clear(); this.input.unlock(); if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  /** Swap in another save: from the account, or a fresh one. */
  #use(save) {
    this.events.suspend(); this.gear.asked = false; this.gear.askIn = 0.8; const undo = this.save.bosses.some((b) => !save.bosses.includes(b)); this.save = save; this.has = !save.blank; this.settings.name ||= save.name; save.stage = stageForQi(save.qi); this.hud.seen.clear();
    if (undo) this.#swapWorld(); this.#enter();
  }
  /** The account answered with its copy (or null). The further save wins; never replace a running game without asking. */
  #found(s) {
    if (this.mode === 'title') { if (s && s.rev > this.save.rev) this.#use(s); this.hud.title(this.has ? this.save : null); return; }
    if (!s || s.blank || this.asked || s.rev <= this.startRev) { if (s) this.save.rev = Math.max(this.save.rev, s.rev + 1); this.persist(true); return; }
    this.cloud.hold(true); if (this.mode === 'play') this.togglePause(); else if (this.mode === 'dialogue') { this.talk = null; this.hud.endDialogue(); } this.mode = 'choice';
    const go = (old) => { if (old) { this.#use(s); this.startRev = s.rev; } else this.save.rev = Math.max(this.save.rev, s.rev) + 1; this.#resume(); this.persist(true); this.cloud.hold(false); };
    this.hud.choice(s, go);
  }
  #cloudState() {
    if (this.mode === 'title') this.hud.title(this.has ? this.save : null);
    else if (this.cloud.state === 'elsewhere') this.hud.toast('فتحت لعبتك من جهاز ثاني، والحفظ صار هناك', 'boss');
  }
  #pauseIfPlaying() { if (this.mode === 'play') this.togglePause(); }
  togglePause() {
    if (this.mode === 'play') { this.mode = 'pause'; this.input.clear(); this.input.unlock(); this.persist(true); this.hud.pause(); }
    else if (this.mode === 'pause' || this.mode === 'bag') this.#resume(); else if (this.mode === 'map') this.toggleMap();
  }
  toggleMap() { if (this.mode === 'play') { this.mode = 'map'; this.input.clear(); this.input.unlock(); this.hud.mapScreen(); } else if (this.mode === 'map') this.#resume(); }
  toggleBag(tab) { if (this.mode === 'play') { this.mode = 'bag'; this.input.clear(); this.input.unlock(); this.bag.open(tab); } else if (this.mode === 'bag') this.#resume(); }
  /** The nearest thing the talk button would use. */
  focus() { const n = this.quests.npc(); if (n) return { p: n.p, label: 'كلّم', act: () => this.quests.talk(n.id) }; const p = this.player; return p.dead ? null : this.gear.near(p.pos) || this.events.near(p.pos); }
  #resume() { this.hud.close(); this.mode = 'play'; this.input.clear(); if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }
  openDialogue(speaker, lines, done) { this.talk = { speaker, lines, i: 0, done }; this.mode = 'dialogue'; this.input.clear(); this.audio.play('talk'); this.hud.dialogue(speaker, lines[0], lines.length === 1); }
  nextLine() {
    const t = this.talk; if (this.mode !== 'dialogue' || !t) return;
    if (++t.i < t.lines.length) { this.audio.play('talk'); this.hud.dialogue(t.speaker, t.lines[t.i], t.i === t.lines.length - 1); return; }
    this.talk = null; this.hud.endDialogue(); this.#resume(); t.done();
  }
  finale() { this.save.ended = true; this.persist(); this.mode = 'ending'; this.input.clear(); this.input.unlock(); this.audio.play('break'); this.hud.ending(); }
  closeEnding() { this.hud.white(false); this.player.glow = 0; this.player.invuln = 2; this.#resume(); }
  wipe() { this.#use({ ...freshSave(), rev: this.save.rev + 1, blank: true }); storeSave(this.save); this.cloud.save(this.save, true); this.net.leave(); this.mode = 'title'; this.hud.show(false); this.hud.title(null); }

  /** Returns true when the press was used by an interface layer. */
  #action(a) {
    if (a === 'pause') { if (this.mode === 'ending') this.closeEnding(); else if (this.mode === 'dialogue') this.nextLine(); else this.togglePause(); return true; }
    if (a === 'map') { this.toggleMap(); return true; }
    if (a === 'bag') { this.toggleBag(); return true; }
    if (this.mode === 'dialogue') { if (['interact', 'confirm', 'attack', 'jump'].includes(a)) this.nextLine(); return true; }
    if (this.mode !== 'play') return true;
    if (a === 'interact') { this.focus()?.act(); return true; }
    return false;
  }

  set(k, v) { this.settings[k] = v; storeSettings(this.settings); if (k === 'sensitivity') this.input.sensitivity = v; else if (k !== 'keys') this.audio.apply(); }
  setQuality(q) { if (q === this.settings.quality) return; this.set('quality', q); this.scale = 1; this.#swapWorld(); this.persist(); this.#resize(); }
  #swapWorld() {
    const old = this.scene, gate = this.events.suspend(); this.fate.reset(); this.combat?.clear(); this.fruit?.clear(); this.eyes?.reset(); this.fx.clear(); this.enemies.clear(); this.bosses.clear(); this.root.removeFromParent();
    old.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh || o.isLight) o.dispose?.(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) u.value.dispose(); m.dispose(); } });
    this.renderer.renderLists.dispose(); this.#buildWorld(); this.fx.points.removeFromParent(); this.fx = new Fx(this); this.progression.buildCrystals(); this.gear.build(); this.events.build(); this.events.resume(gate); this.hud.bakeMap();
    for (const id of this.save.bosses) if (id === 'gate') this.world.setGateOpen(true); else if (POWERS[id]) this.world.setTombCleared(id);
  }
  #resize() {
    const w = innerWidth, h = innerHeight, cap = this.settings.quality === 'high' ? 2 : 1.35;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap) * this.scale); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w / h < 0.8 ? 70 : 58; this.camera.updateProjectionMatrix();
    this.fx.pMat.uniforms.scale.value = this.renderer.domElement.height * 0.9;
  }

  // ---- death, saving
  onDeath() { this.combat.stop = 0.12; this.fruit.clear(); this.bosses.current?.engaged && this.bosses.current.reset(); this.persist(); }
  #respawn() {
    const { player: pl, save, world } = this; let best = world.spawnPoint, d = Infinity;
    for (const id of save.visited) { const l = world.landmarks[id], q = Math.hypot(l.position.x - pl.pos.x, l.position.z - pl.pos.z); if (q < d) { d = q; best = id === 'village' ? world.spawnPoint : { x: l.position.x + 5, z: l.position.z + 7 }; } }
    this.combat.clear(); this.enemies.clear(); this.bosses.clear(); this.powers.storms = []; pl.reset(); pl.refresh(true); pl.place(best.x, best.z); this.fx.pillar(pl.pos, pl.color, 1.6, 30, 1.4); this.persist();
  }
  persist(urgent = false) {
    const { save, player: pl } = this; if (!pl || this.mode === 'title' || this.cloud.state === 'elsewhere') return; save.hp = pl.dead ? 1 : pl.hp / pl.maxHp; save.mana = pl.mana / pl.maxMana; if (!pl.dead) save.pos = [pl.pos.x, pl.pos.z].map((n) => Math.round(n * 10) / 10); save.blank = false; save.name = this.settings.name;
    const now = JSON.stringify({ ...save, rev: 0 }); if (now !== this.written) { this.written = now; save.rev++; this.stored = storeSave(save); }
    this.cloud.save(save, urgent);
  }

  // ---- loop
  #frame(now) {
    const raw = Math.max(0, (now - this.last) / 1000), real = Math.min(0.25, raw); this.last = now; if (raw > 0) this.fps += (1 / Math.max(raw, 0.002) - this.fps) * Math.min(1, raw * 2);
    this.time += real; const { player: pl, cam } = this;
    if (this.mode === 'play') {
      let sim = real * (this.rate ?? 1); if (this.combat.stop > 0) { const s = Math.min(real, this.combat.stop); this.combat.stop -= s; sim = real - s * 0.94; }
      const n = Math.max(1, Math.ceil(sim / STEP));
      for (let i = 0; i < n && this.mode === 'play'; i++) this.#step(sim / n);
      if (this.mode === 'play') cam.update(real, this.input);
      for (const id of ['village', 'sect']) if (!this.save.visited.includes(id)) { const p = this.world.landmarks[id].position, l = LANDMARKS.find((q) => q.id === id); if (Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z) < l.radius + 5) this.save.visited.push(id); }
      if ((this.saveT += real) > 4) { this.saveT = 0; this.persist(); }
      this.#adapt(raw);
    } else if (this.mode === 'title') { cam.orbit(this.time, this.world.landmarks.village.position); pl.pivot.visible = true; }
    if (!['pause', 'map', 'bag'].includes(this.mode)) this.world.update(real, this.time, this.mode === 'title' ? this.world.landmarks.village.position : pl.pos);
    this.net.update(real); this.camera.updateMatrixWorld(); if (this.mode === 'play' || this.mode === 'dialogue') this.hud.update(real);
    this.audio.update(this.bosses.engaged && this.mode === 'play'); this.renderer.render(this.scene, this.camera);
  }
  #step(dt) {
    this.player.update(dt, this.input); if (!this.player.dead) this.powers.update(dt, this.input);
    this.enemies.update(dt); this.bosses.update(dt); this.combat.update(dt); this.progression.update(dt, this.time); this.quests.update(dt); this.gear.update(dt); this.fruit.update(dt, this.time); this.eyes.update(dt); this.fate.update(dt); this.events.update(dt, this.time); this.fx.update(dt);
    if (this.player.dead && this.player.deadT > 2.8) this.#respawn();
  }
  /** Drop internal resolution step by step when a device cannot keep up. */
  #adapt(raw) {
    if (raw > 1 / 28) this.slowFrames++; else this.slowFrames = Math.max(0, this.slowFrames - 0.5);
    if (this.slowFrames > 45 && this.scale > 0.7) { this.scale = Math.max(0.7, this.scale - 0.13); this.slowFrames = 0; this.#resize(); }
  }

  // ---- test interface
  killBoss(id) {
    if (!BOSSES[id] || this.save.bosses.includes(id)) return; if (this.bosses.current?.id !== id) this.bosses.summon(id); const b = this.bosses.current; if (id === 'ruin') this.fate.awake = true; b.hp = 0; b.die();
  }
  state() {
    const { player: p, save } = this, q = QUESTS[save.quest];
    return { x: p.pos.x, y: p.pos.y, z: p.pos.z, style: Object.fromEntries(STYLE_KEYS.map((k) => [k.slice(1).toLowerCase(), SHARED[k].value])), hp: Math.round(p.hp), maxHp: p.maxHp, mana: Math.round(p.mana), maxMana: p.maxMana, qi: save.qi, stage: save.stage, stageName: STAGES[save.stage].name, talent: save.talent, powers: [...save.powers], rings: { ...save.rings }, flying: p.flying, questId: q ? q.id : null, continent: this.world.continentAt(p.pos.x, p.pos.z), enemies: this.enemies.live.length, paused: ['title', 'pause', 'map'].includes(this.mode), ended: save.ended, fate: save.fate, doom: this.fate.doom ? this.fate.doom.step : null, awake: this.fate.awake, downed: p.downed, last: this.fate.last?.step ?? null, fps: Math.round(this.fps),
      coins: save.gear.coins, weapon: this.gear.held.id, fruit: save.gear.fruit, fruits: [...save.gear.fruits], fruitCool: this.fruit.cool, allies: this.fruit.allies.length, fields: this.fruit.fields.length, eyes: this.eyes.on, eyesSeen: save.gear.eyes, own: [...save.gear.own], gate: this.events.gate ? this.events.gate.wave : null, trial: this.events.trial?.T.kind || null, side: save.gear.done.length, grave: !!save.gear.grave, focus: this.focus()?.label || null,
      mode: this.mode, stamina: Math.round(p.stamina), roll: p.roll, swing: p.swing, struck: p.struck, swings: p.swingId, chain: this.combat.chain, kind: this.gear.held.kind, blocking: p.blocking, move: p.swing >= 0 ? p.move.id || `light${p.combo}` : null, pills: p.pills, lock: p.lock?.name || null, witch: this.combat.witch, dead: p.dead, meditating: p.meditating, grounded: p.grounded, swimming: p.swimming, bosses: [...save.bosses], boss: this.bosses.current ? { id: this.bosses.current.id, hp: this.bosses.current.hp, maxHp: this.bosses.current.maxHp, engaged: this.bosses.current.engaged, phase: this.bosses.current.phase } : null, friends: this.net.list.map((o) => ({ name: o.d.name, x: o.pos.x, y: o.pos.y, z: o.pos.z, stage: o.d.stage, kind: o.d.kind })), cloud: this.cloud.state, room: this.net.state, calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }
  debug() {
    return {
      teleport: (x, z) => { this.player.flying = false; this.player.place(x, z); }, giveQi: (n) => this.progression.gainQi(n), unlockPower: (id) => this.progression.unlock(id), killBoss: (id) => this.killBoss(id),
      setHp: (n) => { this.player.hp = Math.min(n, this.player.maxHp); if (n <= 0) this.player.die(); }, completeQuest: () => this.quests.force(),
      foe: (id, ahead, stage = 0, still = 0) => { const p = this.player, e = this.enemies.spawn(id, p.pos.x + Math.sin(p.yaw) * ahead, p.pos.z + Math.cos(p.yaw) * ahead, stage); if (still) e.stun = still; return e.name; }, clearFoes: () => this.enemies.clear(), give: (id) => this.gear.give(id), hold: (id) => { const d = this.save.gear; if (!d.slots.includes(id)) d.slots[0] = id; this.gear.equip(d.slots.indexOf(id) + 1); }, coins: (n) => this.gear.coins(n), chest: (i) => { const c = this.gear.chests[i]; return { x: c.x, z: c.z }; }, gateAt: (i) => { const c = this.events.gates[i]; return { x: c.x, z: c.z }; }, slay: () => { for (const e of [...this.enemies.live]) if (e.alive) { e.hp = 0; e.die(); } }, fruit: (id) => { this.save.gear.fruit = id; this.fruit.cool = 0; this.player.mana = this.player.maxMana; }, eyes: () => this.eyes.open(), look: (yaw, pitch) => { this.cam.yaw = yaw; this.cam.pitch = pitch; }, noTrials: () => { this.save.gear.trials = 99; this.save.fate = 2; }, doom: (n) => { this.save.fate = n; this.fate.start(); }, trialsFrom: (n) => { this.save.gear.trials = n; }, calm: () => { this.events.calm = 99; }, foes: () => Object.keys(ENEMIES),
      hour: (v) => this.world.setTimeOfDay(v, this.time), slow: (k) => { this.rate = k; }, combo: (n) => { this.player.combo = n; this.player.comboWait = 9; },
      hitMe: (n) => { const p = this.player; return p.hit(n, { x: p.pos.x + Math.sin(p.yaw) * 2, z: p.pos.z + Math.cos(p.yaw) * 2 }); },
      lair: (id) => { const p = this.bosses.spot(id); return { x: p.x, z: p.z }; }, hurtBoss: (k) => { const b = this.bosses.current; this.combat.strike(b, b.maxHp * k / this.player.power() * 1.1); },
    };
  }
}
