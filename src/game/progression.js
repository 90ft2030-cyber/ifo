import * as THREE from 'three';
import { STAGES, POWERS, POWER_ORDER, BOSSES, DEFEAT_LINES, LANDMARKS, CONTINENTS, FLIGHT_STAGE } from '../data/lore.js';
import { stageForQi, rollRing, talentRank, talentQi, MAX_RINGS, MAX_TALENT } from './rules.js';
import { glow } from './fx.js';

const V = new THREE.Vector3();
const REALM = { mortal: '#e8f4ff', qi: '#58d6ff', origin: '#ffd257' };
const CRYSTALS = 12;

/** Qi, breakthroughs, talent crystals, rings and boss rewards. */
export class Progression {
  constructor(g) { this.g = g; this.crystals = []; }

  gainQi(n, quiet = false) {
    const { save, player: pl, hud } = this.g; if (!(n > 0)) return;
    save.qi += n; const s = stageForQi(save.qi);
    if (!quiet) hud.number(V.copy(pl.pos).setY(pl.pos.y + 2.2), `+${Math.round(n)} تشي`, 'qi');
    if (s > save.stage) { const from = save.stage; save.stage = s; this.#breakthrough(from, s); }
  }
  #breakthrough(from, s) {
    const g = this.g, { player: pl, fx, hud, audio, cam, combat } = g, color = REALM[STAGES[s].realm], newRealm = STAGES[from].realm !== STAGES[s].realm;
    cam.pull = 3.4; pl.refresh(true); pl.invuln = Math.max(pl.invuln, 2);
    audio.play('break'); cam.shake(0.45); fx.ring(pl.pos, color, 6, 0.4, 0.9);
    for (let i = 0; i < 3; i++) combat.after(i * 0.3, () => fx.swirl(pl.pos, color, 5, 3, 24, { life: 0.9, spin: 3, inward: 1.6, up: 1 }));
    combat.after(0.95, () => {
      V.copy(pl.pos).y += 1; fx.pillar(pl.pos, color, newRealm ? 1.9 : 1.3, 90, newRealm ? 3.2 : 2.3); fx.sphere(V, color, 0.5, 11, 0.6, 0.65);
      fx.ring(V, '#ffffff', 0.5, 15, 0.7); fx.ring(V, color, 0.5, 22, 1.1, 0.1); fx.burst(V, color, 80, { speed: 17, size: 0.42, life: 1.3 }); fx.burst(V, '#ffffff', 30, { speed: 9, up: 8, size: 0.3, life: 1.4 });
      cam.shake(0.9); combat.blast(pl.pos.x, pl.pos.z, pl.pos.y + 1, 9, 1, { color, knock: 16, up: 6, heavy: true, sound: false });
    });
    hud.banner(newRealm ? 'اختراق لعالم جديد' : 'اختراق', STAGES[s].name, color);
    if (from < FLIGHT_STAGE && s >= FLIGHT_STAGE) combat.after(3.4, () => hud.hint('fly', true));
    pl.glow = 7; g.persist();
  }

  reward(foe) {
    const g = this.g, { fx, audio, save, hud } = g;
    V.copy(foe.pos).y += foe.height / 2; audio.play('kill');
    fx.burst(V, REALM[STAGES[save.stage].realm], foe.boss ? 40 : 10, { speed: 5, size: 0.3, life: 1.8, home: true }); fx.burst(V, foe.color, 16, { speed: 7, up: 3, gravity: 12, size: 0.3 });
    if (foe.boss) this.#bossDown(foe);
    this.gainQi(foe.qi * talentQi(save.talent));
    if (!foe.boss) { const ring = rollRing(foe.stage, foe.elite ? () => Math.random() * 0.3 : undefined); if (ring) this.addRing(ring); }
    g.gear.loot(foe); if (!foe.boss) g.events.saw('kill', foe.id); foe.onDeath?.(); g.player.earnPill(foe.boss ? 99 : foe.elite ? 3 : 1); hud.did('kill');
  }
  addRing(ring) {
    const { save, hud, player: pl, audio, fx } = this.g, open = save.powers.filter((id) => (save.rings[id] || 0) < MAX_RINGS); if (!open.length) return;
    const id = open[Math.floor(Math.random() * open.length)], d = POWERS[id]; save.rings[id] = (save.rings[id] || 0) + 1; pl.refresh();
    audio.play('ring'); fx.ring(V.copy(pl.pos).setY(pl.pos.y + 1.9), d.color, 2.4, 0.4, 0.8); hud.toast(`حلقة رتبة \u2068${ring.rank}\u2069 انضمت لقوة ${d.name} (${save.rings[id]} من ${MAX_RINGS})`, 'gold', d.color); this.g.persist();
  }
  unlock(id, quiet = false) {
    const { save, hud, player: pl, fx, audio } = this.g; if (!POWERS[id] || save.powers.includes(id)) return;
    save.powers = POWER_ORDER.filter((p) => p === id || save.powers.includes(p)); if (quiet) return;
    fx.pillar(pl.pos, POWERS[id].color, 1.5, 40, 1.8); audio.play('quest'); hud.powerCard(id);
  }
  #bossDown(b) {
    const g = this.g, { save, fx, cam, audio, hud, world, combat } = g; if (save.bosses.includes(b.id)) return;
    save.bosses.push(b.id); combat.stop = 0.35; cam.shake(1); audio.play('boom'); audio.play('quest');
    fx.pillar(b.pos, b.color, 3, 70, 3); V.copy(b.pos).y += 2; fx.sphere(V, b.color, 1, 18, 0.9, 0.7); fx.burst(V, b.color, 90, { speed: 18, size: 0.5, life: 1.5 });
    hud.boss(null); hud.banner('انتصار', DEFEAT_LINES[b.id], BOSSES[b.id].color);
    if (POWERS[b.id]) { world.setTombCleared(b.id); combat.after(2.6, () => this.unlockCard(b.id)); this.unlock(b.id, true); } else if (b.id === 'gate') { world.setGateOpen(true); combat.after(4, () => hud.toast('البوابة انفتحت، بس ما أحد طلع منها. حس كأن أحد ينتظرك تكبر', 'boss')); } else g.fate.slain();
    g.persist();
  }
  unlockCard(id) { const { fx, player: pl, hud } = this.g; fx.pillar(pl.pos, POWERS[id].color, 1.5, 40, 1.8); hud.powerCard(id); }

  // ---- talent crystals: same twelve places in every game
  buildCrystals() {
    const { world, root, save } = this.g; for (const c of this.crystals) c.obj.removeFromParent();
    let seed = 90210; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const share = { wasteland: 5, demon: 2, heavenly: 3, dark: 2 }, spots = [];
    for (const c of CONTINENTS) {
      const xs = c.polygon.map((p) => p[0]), zs = c.polygon.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      for (let n = 0, i = 0; n < share[c.id] && i < 900; i++) {
        const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0); if (world.continentAt(x, z) !== c.id || world.heightAt(x, z) < 2) continue;
        if (LANDMARKS.some((l) => Math.hypot(world.landmarks[l.id].position.x - x, world.landmarks[l.id].position.z - z) < l.radius + 12) || spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 110) || this.g.solids.near(x, z).some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 1.6)) continue;
        spots.push([x, z]); n++;
      }
    }
    this.crystals = spots.slice(0, CRYSTALS).map(([x, z], i) => {
      const obj = new THREE.Group(), y = world.heightAt(x, z); obj.position.set(x, y, z);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: '#8ff5ff' })), shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), glow('#4fd8ff', 0.45, false));
      core.scale.y = shell.scale.y = 1.7; core.position.y = shell.position.y = 1.5;
      const geo = new THREE.CylinderGeometry(0.28, 0.6, 26, 12, 1, true); geo.translate(0, 13, 0); const ray = new THREE.Mesh(geo, glow('#7feaff', 0.28, false)); obj.add(core, shell, ray); obj.visible = false; root.add(obj);
      return { i, x, y, z, obj, core, shell, taken: save.crystals.includes(i) };
    });
  }
  update(dt, t) {
    const { player: pl, save, fx, audio, hud } = this.g;
    for (const c of this.crystals) {
      const d = c.taken ? 1e9 : Math.hypot(c.x - pl.pos.x, c.z - pl.pos.z); c.obj.visible = d < 260; if (d > 260) continue;
      c.core.rotation.y = t * 1.4; c.shell.rotation.y = -t; c.core.position.y = c.shell.position.y = 1.5 + Math.sin(t * 2 + c.i) * 0.2;
      if (d < 40 && Math.random() < dt * 9) fx.swirl(c.obj.position, '#8ff5ff', 1.3, 1.5, 1, { up: 1.5, inward: 0.3, life: 1.2 });
      if (d < 2 && Math.abs(pl.pos.y - c.y) < 4 && !pl.dead) {
        c.taken = true; save.crystals.push(c.i); save.talent = Math.min(MAX_TALENT, save.talent + 3); pl.refresh();
        V.set(c.x, c.y + 1.5, c.z); fx.burst(V, '#8ff5ff', 50, { speed: 9, life: 1.1, size: 0.34 }); fx.ring(V, '#ffffff', 0.4, 7, 0.6); audio.play('ring'); audio.play('pick');
        hud.toast(`بلورة موهبة! موهبتك صارت: ${talentRank(save.talent).name}`, 'gold', '#8ff5ff'); this.g.persist();
      }
    }
  }
}
