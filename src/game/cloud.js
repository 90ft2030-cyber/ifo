import { cleanSave } from './save.js';

const GAP = 12_000, SLOW = 12_000;

/** Keeps the save in the player's private document on their Claude account, so it follows them to any device.
 *  Several devices can be open: the one that started playing last owns the document, the others stop writing.
 *  state: wait | on | local (this view has no account storage) | elsewhere (another device took over) */
export class Cloud {
  constructor({ onFound, onState, onSaved }) {
    Object.assign(this, { onFound, onState, onSaved });
    this.state = 'wait'; this.slow = false; this.sid = Math.random().toString(36).slice(2); this.t0 = 0;
    this.ref = null; this.busy = false; this.next = null; this.last = ''; this.at = -GAP; this.recheck = false; this.held = false; this.seen = '';
  }
  #set(s) { if (this.state !== s) { this.state = s; this.onState?.(s); } }

  async start(claude = globalThis.claude) {
    if (!claude?.use) return this.#set('local');
    const t = setTimeout(() => { this.slow = true; this.onState?.(this.state); }, SLOW);
    try {
      const [user, db] = await Promise.all(['user', 'db'].map((n) => claude.use(n))), id = user && await user.id();
      if (!db || !id) throw new Error('no account storage');
      this.ref = db.doc(`data/users/${id}/save`);
      this.ref.onSnapshot((snap) => { if (!snap.metadata?.fromCache && !snap.metadata?.hasPendingWrites) { clearTimeout(t); this.#heard(snap); } }, () => { clearTimeout(t); this.#set('local'); });
    } catch { clearTimeout(t); this.#set('local'); }
  }
  /** A confirmed copy of the document: the first answer, or a write by another device. */
  #heard(snap) {
    const d = snap.exists ? snap.data() : null, first = this.state === 'wait', mark = d ? `${d.sid}:${d.save?.rev}` : '';
    if (first) { this.seen = mark; this.#set('on'); this.onFound?.(cleanSave(d?.save)); this.#flush(); return; }
    if (!d || d.sid === this.sid || mark === this.seen || this.state !== 'on') return;
    this.seen = mark;
    if (!this.t0) this.onFound?.(cleanSave(d.save));          // still on the title screen: just show the newer save
    else if (Number(d.t0) > this.t0) { this.next = null; this.#set('elsewhere'); }
  }
  /** This device starts playing now. */
  claim() { this.t0 = Date.now(); }
  /** Coming back after a while in the background: look before the next write. */
  stale() { this.recheck = true; }
  hold(on) { this.held = on; if (!on) this.#flush(); }
  save(save, urgent = false) { if (this.state === 'local' || this.state === 'elsewhere') return; this.next = JSON.stringify(save); if (urgent) this.at = -GAP; this.#flush(); }

  async #flush() {
    if (this.state !== 'on' || this.busy || this.held || !this.next || this.next === this.last || performance.now() - this.at < GAP) return;
    this.busy = true; this.at = performance.now(); const body = this.next;
    try {
      if (this.recheck) { const s = await this.ref.get(); if (s.metadata?.fromCache) return; this.recheck = false; this.#heard(s); if (this.state !== 'on') return; }
      await this.ref.set({ v: 1, sid: this.sid, t0: this.t0, save: JSON.parse(body) }); this.last = body; this.onSaved?.();
    } catch (e) { if (!['unavailable', 'resource_exhausted'].includes(e?.code)) this.#set('local'); }
    finally { this.busy = false; }
  }
}
