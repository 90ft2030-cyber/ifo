import { Vector3 } from 'three';
import { QUESTS, BOSSES, DIALOGUE, STAGES } from '../data/lore.js';

/** Main story, in order; talk targets, stage goals and boss kills. */
export class Quests {
  constructor(g) { this.g = g; this.wait = 1.5; }
  get current() { return QUESTS[this.g.save.quest] || null; }
  /** World position of the current goal, or null when there is no place to go. */
  place() {
    const q = this.current; if (!q || q.type === 'stage' || q.type === 'fate') return null;
    if (q.type === 'talk') return { id: q.target, position: this.person(q.target) };
    return this.g.world.landmarks[BOSSES[q.target].landmark];
  }
  done(q) { const { save } = this.g; return q.type === 'stage' ? save.stage >= q.target : q.type === 'boss' ? save.bosses.includes(q.target) : q.type === 'fate' ? save.fate >= q.target : false; }
  update(dt) {
    if (this.wait > 0) { this.wait -= dt; return; }
    const q = this.current; if (q) { if (this.done(q)) this.complete(); }
    else if (!this.g.save.ended && !this.g.player?.dead && !this.g.fate?.last) this.g.finale(); // also after a reload or death right behind the last fight
  }
  complete() {
    const g = this.g, q = this.current; if (!q) return;
    g.save.quest++; this.wait = q.type === 'boss' ? 3.2 : 1.2; g.audio.play('quest'); g.hud.toast(`خلصت المهمة: ${q.title}`, 'gold');
    g.persist(true);
  }
  /** Where the NPC of a landmark stands (its centre when there is none). */
  person(id) { const l = this.g.world.landmarks[id]; return l.npc ? l.npc.getWorldPosition(new Vector3()) : l.position; }
  /** NPC within reach, if any: next to them, or in the heart of their square. */
  npc() {
    const { player: pl, world } = this.g; if (pl.dead) return null;
    const near = (p, r) => Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z) < r && Math.abs(p.y - pl.pos.y) < 5;
    for (const id of Object.keys(DIALOGUE)) { const p = this.person(id); if (near(p, 5) || near(world.landmarks[id].position, 7)) return { id, p }; }
    return null;
  }
  talk(id) {
    const { hud } = this.g, d = DIALOGUE[id], q = this.current;
    this.g.openDialogue(d.speaker, d.before && !this.g.save.bosses.includes(d.before.boss) ? d.before.lines : d.lines, () => { if (q && q === this.current && q.type === 'talk' && q.target === id) this.complete(); else this.g.toggleBag('shop'); });
    hud.did('interact');
  }
  /** Test hook: satisfy the current quest the honest way. */
  force() {
    const q = this.current, g = this.g; if (!q) return;
    if (q.type === 'stage') g.progression.gainQi(Math.max(1, STAGES[q.target].need - g.save.qi));
    else if (q.type === 'fate') g.save.fate = q.target;
    else if (q.type === 'boss' && !g.save.bosses.includes(q.target)) g.killBoss(q.target);
    this.wait = 0; this.complete();
  }
}
