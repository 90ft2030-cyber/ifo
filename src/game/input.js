// Keyboard, mouse and multi-touch folded into one state: held(action), take(action), move, look.
export const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump', KeyF: 'fly', KeyC: 'descend', KeyJ: 'attack', KeyK: 'heavy', KeyV: 'heavy', KeyL: 'block', KeyX: 'block', KeyR: 'dodge', KeyH: 'pill', KeyG: 'pill', Tab: 'lock', KeyE: 'interact', KeyQ: 'meditate',
  KeyM: 'map', KeyB: 'bag', KeyI: 'bag', KeyT: 'swap', KeyZ: 'fruit', Escape: 'pause', Enter: 'confirm',
  Digit1: 'p0', Digit2: 'p1', Digit3: 'p2', Digit4: 'p3', Digit5: 'p4', Digit6: 'p5',
};
// Buttons come from mousedown/mouseup, one event each. The `buttons` mask of a pointermove can read 0 under
// pointer lock while a button is still down, which used to drop the guard.
const MOUSE = ['attack', 'heavy', 'block'];

export class Input {
  constructor(canvas, { onAction, onTouch, onLockLost }) {
    this.canvas = canvas; this.keys = { ...KEYS }; this.capture = null; // capture: the next key goes to a rebinding, not to the game
    this.sources = new Map();   // action -> Set of sources holding it
    this.pressed = new Map();   // action -> age of an unconsumed press
    this.lookX = 0; this.lookY = 0; this.zoom = 0;
    this.mouseOn = false;       // the click that closes a dialogue must not also swing the sword
    this.stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
    this.look = { id: null, x: 0, y: 0 };
    this.runLock = false;
    this.touchMode = false;
    this.sensitivity = 1;
    this.active = () => false;  // true while the player controls the hero
    this.lockWanted = false;
    // A sandboxed frame with an opaque origin refuses pointer lock and logs an error for asking: drag to look there.
    this.lockBroken = window !== window.top && window.origin === 'null';
    this.onAction = onAction;
    this.onTouch = onTouch;

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; }
      const a = this.keys[e.code];
      if (!a) return;
      const inField = !this.active() && e.target instanceof Element && e.target.closest('input,select,button');
      if (inField && !['pause', 'map', 'bag'].includes(a)) return;
      e.preventDefault();
      if (!e.repeat) this.press(a, e.code);
    });
    addEventListener('keyup', (e) => { const a = this.keys[e.code]; if (a) this.release(a, e.code); });
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
    addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('pointerdown', (e) => this.#down(e));
    canvas.addEventListener('mousedown', (e) => { e.preventDefault(); const a = MOUSE[e.button]; if (a && this.mouseOn && this.active()) this.press(a, `m${e.button}`); });
    addEventListener('mouseup', (e) => { const a = MOUSE[e.button]; if (a) this.release(a, `m${e.button}`); });
    addEventListener('pointermove', (e) => this.#move(e));
    addEventListener('pointerup', (e) => this.#up(e));
    addEventListener('pointercancel', (e) => this.#up(e));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom += Math.sign(e.deltaY); }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) return;
      if (this.lockWanted) { this.lockWanted = false; onLockLost(); }
    });
    document.addEventListener('pointerlockerror', () => { this.lockBroken = true; this.lockWanted = false; });
  }

  /** Apply the player's own keys on top of the defaults, oldest choice first: {action: code}. An action that lost its last key gets the freed one. */
  remap(own) {
    const keys = this.keys = { ...KEYS }, of = (a) => Object.keys(keys).filter((k) => keys[k] === a);
    for (const [a, code] of Object.entries(own || {})) {
      if (typeof code !== 'string' || !Object.values(KEYS).includes(a)) continue;
      const mine = of(a), loser = keys[code]; for (const k of mine) delete keys[k]; keys[code] = a; if (loser && loser !== a && !of(loser).length) keys[mine[0]] = loser;
    }
  }
  keyOf(a) { return Object.keys(this.keys).find((k) => this.keys[k] === a) || ''; }

  press(a, src) {
    let set = this.sources.get(a);
    if (!set) this.sources.set(a, set = new Set());
    set.add(src);
    if (this.onAction(a)) return;          // consumed by a menu or a dialogue
    this.pressed.set(a, 0);
  }
  release(a, src) { this.sources.get(a)?.delete(src); }
  held(a) { return (this.sources.get(a)?.size || 0) > 0; }
  /** Consume a press made within the last `window` seconds. */
  take(a, window = 0.25) {
    const age = this.pressed.get(a);
    if (age === undefined) return false;
    this.pressed.delete(a);
    return age <= window;
  }
  peek(a) { return this.pressed.has(a); }
  age(dt) { for (const [a, t] of this.pressed) t > 0.4 ? this.pressed.delete(a) : this.pressed.set(a, t + dt); }

  clear() {
    this.sources.clear(); this.pressed.clear();
    this.lookX = this.lookY = this.zoom = 0;
    this.stick.id = this.look.id = null; this.stick.x = this.stick.y = 0;
    this.onStick?.(this.stick);
  }

  /** Movement wish in camera space: x right, y forward, length 0..1. */
  move() {
    let x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0) + this.stick.x;
    let y = (this.held('up') ? 1 : 0) - (this.held('down') ? 1 : 0) - this.stick.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y, len: Math.min(1, l) };
  }
  get running() { return this.held('run') || this.runLock || Math.hypot(this.stick.x, this.stick.y) > 0.93; }

  lock() {
    if (this.touchMode || this.lockBroken || document.pointerLockElement === this.canvas) return;
    try {
      this.lockWanted = true;
      const p = this.canvas.requestPointerLock?.();
      p?.catch?.(() => { this.lockBroken = true; this.lockWanted = false; });
    } catch { this.lockBroken = true; this.lockWanted = false; }
  }
  unlock() { this.lockWanted = false; try { document.exitPointerLock?.(); } catch { /* not supported */ } }

  #down(e) {
    if (e.pointerType !== 'mouse') e.preventDefault(); // for a mouse this would also cancel mousedown and mouseup
    this.mouseOn = this.active();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (e.pointerType === 'touch') {
      if (!this.touchMode) { this.touchMode = true; this.onTouch(); }
      if (!this.active()) { this.onAction('confirm'); return; }
      if (e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.35 && this.stick.id === null) {
        Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
        this.onStick?.(this.stick);
      } else if (this.look.id === null) Object.assign(this.look, { id: e.pointerId, x: e.clientX, y: e.clientY });
      return;
    }
    if (!this.active()) { this.onAction('confirm'); return; }
    if (this.look.id === null) Object.assign(this.look, { id: e.pointerId, x: e.clientX, y: e.clientY });
    if (e.pointerType !== 'mouse' && e.button === 0) this.press('attack', 'pen'); // a pen
    this.lock();
  }
  #move(e) {
    if (e.pointerType !== 'touch' && document.pointerLockElement === this.canvas) {
      this.lookX += e.movementX * 0.0024 * this.sensitivity;
      this.lookY += e.movementY * 0.0024 * this.sensitivity;
      return;
    }
    if (e.pointerId === this.stick.id) {
      const R = 52, s = this.stick;
      let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      const dead = l < 6 ? 0 : 1;
      s.x = dx / R * dead; s.y = dy / R * dead;
      this.onStick?.(s);
    } else if (e.pointerId === this.look.id) {
      const k = (e.pointerType === 'touch' ? 0.0062 : 0.0046) * this.sensitivity;
      this.lookX += (e.clientX - this.look.x) * k;
      this.lookY += (e.clientY - this.look.y) * k;
      this.look.x = e.clientX; this.look.y = e.clientY;
    }
  }
  #up(e) {
    if (e.pointerId === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; this.onStick?.(this.stick); }
    if (e.pointerId === this.look.id && (e.pointerType === 'touch' || e.buttons === 0)) this.look.id = null;
    if (e.pointerType !== 'touch') this.release('attack', 'pen');
  }

  /** Wire an on-screen button to an action; each finger is tracked on its own. */
  bindButton(el, action) {
    const name = () => (typeof action === 'function' ? action() : action);
    const held = new Map();
    const end = (e) => { const a = held.get(e.pointerId); if (a) { held.delete(e.pointerId); el.classList.remove('on'); this.release(a, `b${e.pointerId}`); } };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      const a = name();
      if (!a) return;
      held.set(e.pointerId, a); el.classList.add('on'); this.press(a, `b${e.pointerId}`);
    });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }
}
