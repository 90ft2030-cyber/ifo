import { Vector3 } from 'three';
import { STAGES, POWERS, POWER_ORDER, QUESTS, ELDER_TIME, LANDMARKS, PLANET, CONTINENTS, FLIGHT_STAGE, REGIONS } from '../data/lore.js';
import { talentRank, xpProgress, ringTotal, rankLetter, stageForQi } from './rules.js';
import { ICON } from './icons.js';
import { cleanName } from './save.js';
import { isAway } from './net.js';
import { STAMINA } from './moves.js';
import { TIPS } from '../data/content.js';
import { KINDS } from '../data/items.js';
import './hud.css';

const V = new Vector3();
const num = (n) => Math.round(n).toLocaleString('en-US');
/** el('div.cls', {props}, ...children). Text always goes in as text nodes. */
export function el(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) { if (k === 'icon') e.innerHTML = ICON[v]; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.filter((k) => k !== null && k !== undefined)); return e;
}
const ltr = (t) => el('bdi.n', { dir: 'ltr' }, t);
const HINTS = {
  move: { key: 'WASD للحركة، Shift للجري، والماوس للكاميرا', touch: 'حرّك من يسار الشاشة، ولف الكاميرا من يمينها' },
  jump: { key: 'Space للقفز، ومرتين لفن الخفة', touch: 'زر القفز، ومرتين لفن الخفة' },
  interact: { key: 'اتبع العلامة، وكلّم الشيخ بزر E', touch: 'اتبع العلامة، وكلّم الشيخ بزر الكلام' },
  attack: { key: 'J أو كليك يسار: خمس ضربات ورا بعض', touch: 'زر الضرب: خمس ضربات ورا بعض' },
  dodge: { key: 'R للدحرجة. تدحرج قبل الضربة بلحظة ويبطي الوقت', touch: 'زر الدحرجة. اضغطه قبل الضربة بلحظة ويبطي الوقت' },
  block: { key: 'كليك يمين أو L للصد. صد لحظة الضربة يكسر توازن الوحش', touch: 'زر الصد. اضغطه لحظة الضربة وينكسر توازن الوحش' },
  heavy: { key: 'K أو V ضربة ثقيلة، وتتغير حسب كم ضربة قبلها', touch: 'زر الثقيلة: ضربتها تتغير حسب كم ضربة قبلها' },
  pill: { key: 'H لحبة شفاء. معك ثلاث، وترجع بقتل الوحوش', touch: 'زر الشفاء يعالجك. معك ثلاث، وترجع بقتل الوحوش' },
  lock: { key: 'Tab يثبّت الكاميرا على وحش واحد', touch: 'زر التثبيت يخلي الكاميرا على وحش واحد' },
  meditate: { key: 'اضغط Q باستمرار عشان تتأمل وتجمع تشي', touch: 'اضغط زر التأمل باستمرار وتجمع تشي' },
  power: { key: 'رقم 1 يبطّي الأعداء حولك', touch: 'زر الوقت يبطّي الأعداء حولك' },
  fly: { key: 'زر F للطيران على السيف، Space للصعود، C للنزول', touch: 'زر الطيران لسيفك. القفز يرفعك والنزول ينزّلك' },
};
const HINT_ORDER = ['move', 'jump', 'interact', 'attack', 'dodge', 'block', 'heavy', 'pill', 'lock', 'meditate', 'power'];
const cap = (c) => c.replace(/^(Key|Digit|Arrow)/, '').replace('Left', ' L').replace('Right', ' R') || '؟';
// default key names as the hints write them, so a rebound key shows its new name
const NAMED = { E: 'interact', J: 'attack', K: 'heavy', L: 'block', R: 'dodge', H: 'pill', Q: 'meditate', F: 'fly', C: 'descend', M: 'map', B: 'bag', T: 'swap', Z: 'fruit', Space: 'jump', Shift: 'run', Tab: 'lock' };
const BASIC_HINTS = ['move', 'jump', 'interact', 'attack', 'meditate', 'power']; // a save with hints: 1 has seen these; settings.fight says the combat ones were seen too

export class Hud {
  constructor(g) {
    this.g = g; this.root = document.getElementById('ui'); this.root.replaceChildren(); this.cache = new Map(); this.marks = []; this.labels = new Map(); this.tags = new Map(); this.toasts = []; this.hintId = null; this.hintT = 0; this.seen = new Set(); this.bossFoe = null; this.mapT = 0;
    this.#build();
  }
  text(node, t) { if (this.cache.get(node) !== t) { this.cache.set(node, t); node.textContent = t; } }
  style(node, k, v) { const id = node.__s ||= {}; if (id[k] !== v) { id[k] = v; k.startsWith('--') ? node.style.setProperty(k, v) : node.style[k] = v; } }
  cls(node, c, on) { const id = node.__c ||= {}; if (id[c] !== !!on) { id[c] = !!on; node.classList.toggle(c, !!on); } }

  #build() {
    const bar = (c, label) => { const fill = el('i'), val = ltr(''), e = el(`div.bar.${c}`, { role: 'meter', 'aria-label': label }, fill, el('span', {}, label), val); return { e, fill, val }; };
    this.hp = bar('hp', 'الدم'); this.mana = bar('mana', 'المانا'); this.qi = bar('qi', 'التشي'); this.stam = bar('stam', 'التحمّل');
    this.rankEl = el('b.rank', { dir: 'ltr' }); this.stageEl = el('strong'); this.talentEl = el('small'); this.ringEl = el('small');
    this.status = el('section.status', { 'aria-label': 'نافذة الحالة' }, el('header', {}, this.rankEl, el('div', {}, this.stageEl, el('p', {}, this.talentEl, this.ringEl))), this.hp.e, this.mana.e, this.stam.e, this.qi.e);

    this.mini = el('canvas.mini', { width: 176, height: 176 }); this.place = el('div.place'); this.withEl = el('div.with'); this.savedEl = el('div.savedmark', { role: 'status' });
    const btn = (icon, label, action) => { const b = el('button.tool', { type: 'button', icon, title: label, 'aria-label': label }); b.addEventListener('click', () => { this.g.audio.play('ui'); action(); }); return b; };
    this.corner = el('section.corner', {}, el('div.disc'), el('div.tools', {}, btn('pause', 'إيقاف', () => this.g.togglePause()), btn('map', 'الخريطة', () => this.g.toggleMap()), btn('bag', 'الشنطة', () => this.g.toggleBag())), this.place); this.corner.firstChild.append(this.mini);
    const badge = el('div.badges', {}, this.savedEl, this.withEl); this.corner.append(badge); this.coinEl = el('div.coins', {}, el('span.ic', { icon: 'coin' }), this.coinVal = ltr('0')); this.talentEl.parentNode.append(this.coinEl); this.eventEl = el('section.event', {}, this.evName = el('strong'), this.evTime = ltr(''));

    this.qTitle = el('strong'); this.qText = el('p'); this.qArrow = el('i.arrow', { icon: 'arrow' }); this.qDist = ltr('');
    this.quest = el('section.quest', { 'aria-label': 'المهمة' }, el('div.go', {}, this.qArrow, this.qDist), el('div', {}, this.qTitle, this.qText));

    this.bossName = el('strong'); this.bossRank = el('b', { dir: 'ltr' }); this.bossFill = el('i'); this.bossLag = el('i.lag');
    this.bossEl = el('section.boss', {}, el('div', {}, this.bossRank, this.bossName), el('div.track', {}, this.bossLag, this.bossFill, el('u')), el('div.poise', {}, this.bossPoise = el('i')));

    this.slots = POWER_ORDER.map((id, i) => {
      const d = POWERS[id], cd = el('span.cd', { dir: 'ltr' }), veil = el('em'), b = el('button.slot', { type: 'button', title: `${d.skill}: ${d.desc}`, 'aria-label': `${d.name}: ${d.skill}` }, el('span.ic', { icon: id }), veil, cd, el('kbd', { dir: 'ltr' }, String(i + 1)), el('span.nm', {}, d.name));
      b.style.setProperty('--c', d.color); return { id, b, cd, veil };
    });
    this.powerRow = el('nav.powers', { 'aria-label': 'القوى' }, ...this.slots.map((s) => s.b),
      this.pillSlot = el('button.slot.pillslot', { type: 'button', title: 'حبة شفاء', 'aria-label': 'حبة شفاء' }, el('span.ic', { icon: 'pill' }), this.pillCount = el('b.count', { dir: 'ltr' }), el('kbd', { dir: 'ltr' }, 'H'), el('span.nm', {}, 'شفاء')),
      this.swapSlot = el('button.slot.pillslot.swapslot', { type: 'button', title: 'بدّل السلاح', 'aria-label': 'بدّل السلاح' }, el('span.ic', { icon: 'attack' }), el('kbd', { dir: 'ltr' }, 'T'), this.swapName = el('span.nm')),
      this.fruitSlot = el('button.slot.pillslot.fruitslot', { type: 'button', title: 'قدرة الفاكهة', 'aria-label': 'قدرة الفاكهة' }, el('span.ic', { icon: 'fruit' }), this.fruitCd = el('span.cd', { dir: 'ltr' }), el('kbd', { dir: 'ltr' }, 'Z'), this.fruitName = el('span.nm')));

    this.stick = el('div.stick', {}, el('i')); this.btn = {};
    const tb = (id, icon, label) => (this.btn[id] = el(`button.tb.${id}`, { type: 'button', 'aria-label': label }, el('span', { icon }), el('small', {}, label)));
    this.touch = el('div.touch', {}, this.stick, tb('attack', 'attack', 'ضرب'), tb('jump', 'jump', 'قفز'), tb('fly', 'run', 'جري'), tb('med', 'meditate', 'تأمل'), tb('talk', 'talk', 'كلام'), tb('dodge', 'dodge', 'دحرجة'), tb('pill', 'pill', 'شفاء'), tb('block', 'block', 'صد'), tb('heavy', 'heavy', 'ثقيلة'), tb('lock', 'target', 'تثبيت'), tb('swap', 'swap', 'السلاح'), tb('fruit', 'fruit', 'الفاكهة'));

    this.prompt = el('div.prompt', {}, el('kbd', { dir: 'ltr' }, 'E'), this.promptText = el('span', {}, 'كلّم')); this.marker = el('div.marker', {}, el('i'), ltr('')); this.labelBox = el('div.labels'); this.nums = el('div.nums');
    this.lockEl = el('div.lockmark'); this.witchEl = el('div.witch'); this.moveEl = el('div.movename'); this.chainEl = el('div.chain', {}, el('b'), el('span', {}, 'ضربة'));
    for (let i = 0; i < 26; i++) { const n = el('span', { dir: 'rtl' }); this.nums.append(n); this.marks.push(n); } this.nextNum = 0;
    this.toastBox = el('div.toasts', { role: 'status' }); this.hintBox = el('div.hint'); this.bannerEl = el('div.banner', { role: 'status' }); this.flashEl = el('div.flash'); this.fallen = el('div.fallen', {}, el('b', {}, 'طحت'), el('p', {}, '')); this.fallen.lastChild.textContent = '';
    this.hud = el('div.hud', {}, this.witchEl, this.labelBox, this.lockEl, this.chainEl, this.moveEl, this.marker, this.nums, this.status, this.corner, this.quest, this.eventEl, this.bossEl, this.powerRow, this.touch, this.prompt, this.hintBox, this.toastBox);
    this.speaker = el('strong'); this.line = el('p'); this.dialog = el('section.dialog', { role: 'dialog' }, this.speaker, this.line, el('span.more', {}, 'اضغط وكمّل')); this.dialog.addEventListener('click', () => this.g.nextLine());
    this.screen = el('div.screen'); this.root.append(this.flashEl, this.hud, this.fallen, this.bannerEl, this.dialog, this.screen);
    this.show(false);
  }
  bind(input) {
    this.slots.forEach((s, i) => input.bindButton(s.b, `p${i}`));
    input.bindButton(this.btn.attack, 'attack'); input.bindButton(this.btn.jump, 'jump'); input.bindButton(this.btn.talk, 'interact');
    for (const a of ['dodge', 'pill', 'block', 'heavy', 'lock', 'swap', 'fruit']) input.bindButton(this.btn[a], a); input.bindButton(this.pillSlot, 'pill'); input.bindButton(this.swapSlot, 'swap'); input.bindButton(this.fruitSlot, 'fruit');
    input.bindButton(this.btn.med, () => (this.g.player.flying ? 'descend' : 'meditate'));
    input.bindButton(this.btn.fly, () => { if (this.g.save.stage >= FLIGHT_STAGE) return 'fly'; input.runLock = !input.runLock; return null; });
    const knob = this.stick.firstChild;
    input.onStick = (s) => { const on = s.id !== null; this.stick.classList.toggle('on', on); knob.style.transform = `translate(${s.x * 40}px,${s.y * 40}px)`; if (on) { this.stick.style.left = `${s.ox - 56}px`; this.stick.style.top = `${s.oy - 56}px`; this.stick.style.bottom = 'auto'; } else this.stick.removeAttribute('style'); };
  }
  setTouch(on) { document.documentElement.classList.toggle('is-touch', on); }
  show(on) { this.hud.hidden = !on; }

  // ---- floating text and messages
  number(p, value, kind, lift = 0) {
    V.set(p.x, p.y + lift, p.z).project(this.g.cam.cam); if (V.z > 1 || Math.abs(V.x) > 1.1) return;
    const n = this.marks[this.nextNum]; this.nextNum = (this.nextNum + 1) % this.marks.length;
    n.className = ''; n.textContent = typeof value === 'number' ? num(value) : value; n.style.left = `${(V.x * 0.5 + 0.5) * innerWidth + (Math.random() - 0.5) * 46}px`; n.style.top = `${(-V.y * 0.5 + 0.5) * innerHeight - Math.random() * 18}px`; void n.offsetWidth; n.className = `go ${kind}`;
  }
  flash() { this.flashEl.classList.remove('go'); void this.flashEl.offsetWidth; this.flashEl.classList.add('go'); }
  toast(msg, kind = '', color = '') {
    const last = this.toastBox.lastChild; if (last && last.textContent === msg) return;
    const t = el(`p.${kind || 'plain'}`, {}, msg); if (color) t.style.setProperty('--c', color); this.toastBox.append(t); if (kind === 'deny') this.toastBox.querySelectorAll('.deny').forEach((o) => o !== t && o.remove()); while (this.toastBox.children.length > (innerHeight < 500 ? 1 : 3)) this.toastBox.firstChild.remove(); setTimeout(() => t.remove(), 3800);
  }
  /** Banners queue so a boss victory and the breakthrough it causes are both read. */
  banner(small, big, color) { const now = performance.now(), at = Math.max(now, this.bannerFree || 0); this.bannerFree = at + 3300; if (at > now + 20) setTimeout(() => this.#banner(small, big, color), at - now); else this.#banner(small, big, color); }
  #banner(small, big, color) { const b = this.bannerEl; b.classList.remove('go'); b.style.setProperty('--c', color); b.replaceChildren(el('small', {}, small), el('strong', {}, big)); void b.offsetWidth; b.classList.add('go'); }
  powerCard(id) { const d = POWERS[id], i = POWER_ORDER.indexOf(id) + 1; this.toast(`${d.skill}: ${d.desc}${this.g.input.touchMode ? '' : ` (زر ${i})`}`, 'gold', d.color); }
  cast(id) { const s = this.slots.find((q) => q.id === id).b; s.classList.remove('cast'); void s.offsetWidth; s.classList.add('cast'); }
  boss(f) { this.bossFoe = f; this.cls(this.bossEl, 'on', !!f); if (f) { this.text(this.bossName, f.name); this.text(this.bossRank, f.rank); this.bossEl.style.setProperty('--c', f.color); } }

  // ---- onboarding
  did(id) { if (this.seen.has(id)) return; this.seen.add(id); if (this.hintId === id) { this.hintId = null; this.hintT = -1.2; this.cls(this.hintBox, 'on', false); } if (HINT_ORDER.every((h) => this.seen.has(h)) && !this.g.settings.fight) { this.g.save.hints = 1; this.g.set('fight', 1); } }
  hint(id, force) { if (!force && this.seen.has(id)) return; this.hintId = id; this.hintT = 0; const t = this.g.input.touchMode, own = this.g.settings.keys || {}; this.text(this.hintBox, t ? HINTS[id].touch : HINTS[id].key.replace(/\b[A-Z][a-z]*\b/g, (w) => (own[NAMED[w]] ? cap(own[NAMED[w]]) : w))); this.cls(this.hintBox, 'on', true); }
  /** Name of the heavy move just used. */
  move(name) { const e = this.moveEl; e.textContent = name; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
  /** Lock-on mark, hit counter, slow-time tint, boss posture. */
  #fight() {
    const { player: pl, combat, cam } = this.g, l = pl.lock, b = this.bossFoe; let on = !!l;
    if (l) { V.set(l.pos.x, l.pos.y + l.height * 0.55, l.pos.z).project(cam.cam); on = V.z <= 1; if (on) this.style(this.lockEl, 'transform', `translate(${((V.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-V.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`); }
    this.cls(this.lockEl, 'on', on); this.cls(this.btn.lock, 'lit', !!l); this.cls(this.witchEl, 'on', combat.witch > 0);
    const many = combat.chain >= 3; this.cls(this.chainEl, 'on', many); if (many) this.text(this.chainEl.firstChild, String(combat.chain));
    if (b) { this.style(this.bossPoise, 'transform', `scaleX(${(b.broken > 0 ? 0 : Math.max(0, b.poise / b.poiseMax)).toFixed(3)})`); this.cls(this.bossEl, 'broken', b.broken > 0); }
  }
  #hints(dt) {
    if (!this.oldHints) { this.oldHints = true; if (this.g.save.hints) for (const h of BASIC_HINTS) this.seen.add(h); }
    this.cls(this.hintBox, 'away', this.g.bosses.engaged || this.g.player.dead); if (this.g.bosses.engaged) return;
    this.hintT += dt; if (this.hintId) { if (this.hintT > (this.hintId === 'interact' ? 22 : 12)) this.did(this.hintId); return; }
    if ((this.g.save.hints && this.g.settings.fight) || this.hintT < 0.8) return; const next = HINT_ORDER.find((h) => !this.seen.has(h)); if (next) this.hint(next);
  }

  // ---- per frame
  update(dt) {
    const { player: pl, save, world, quests, cam, input, powers, combat, bosses } = this.g, pct = (a, b) => `scaleX(${Math.max(0, Math.min(1, a / b)).toFixed(3)})`;
    this.style(this.hp.fill, 'transform', pct(pl.hp, pl.maxHp)); this.text(this.hp.val, `${num(pl.hp)} / ${num(pl.maxHp)}`); this.cls(this.hp.e, 'low', pl.hp < pl.maxHp * 0.3);
    this.style(this.mana.fill, 'transform', pct(pl.mana, pl.maxMana)); this.text(this.mana.val, `${num(pl.mana)} / ${num(pl.maxMana)}`);
    this.style(this.stam.fill, 'transform', pct(pl.stamina, STAMINA.max)); this.cls(this.stam.e, 'low', pl.stamina < 22);
    this.text(this.pillCount, `×${pl.pills}`); this.text(this.btn.pill.lastChild, `شفاء ${pl.pills}`); this.cls(this.pillSlot, 'dry', pl.pills < 1); this.cls(this.btn.pill, 'dry', pl.pills < 1); this.#fight();
    const x = xpProgress(save.qi); this.style(this.qi.fill, 'transform', pct(x, 1)); this.text(this.qi.val, save.stage >= STAGES.length - 1 ? 'كامل' : `${num(save.qi)} / ${num(STAGES[save.stage + 1].need)}`);
    this.text(this.stageEl, STAGES[save.stage].name); this.text(this.rankEl, rankLetter(save.stage)); const tr = talentRank(save.talent); this.text(this.talentEl, `الموهبة ${tr.name}`); const rt = ringTotal(save.rings); this.text(this.ringEl, rt ? `الحلقات ${rt}` : '');

    const land = world.continentAt(pl.pos.x, pl.pos.z), near = LANDMARKS.find((l) => Math.hypot(world.landmarks[l.id].position.x - pl.pos.x, world.landmarks[l.id].position.z - pl.pos.z) < l.radius + 8);
    this.text(this.place, near ? near.name : land === 'wasteland' ? REGIONS[world.regionAt(pl.pos.x, pl.pos.z)] || CONTINENTS[0].name : land ? CONTINENTS.find((c) => c.id === land).name : 'فوق البحر');

    const q = quests.current, goal = quests.place(); this.cls(this.quest, 'off', !q); this.cls(this.quest, 'still', !goal); this.style(this.marker, 'display', goal && this.g.mode === 'play' ? '' : 'none');
    if (q) { this.text(this.qTitle, q.title); this.text(this.qText, q.text); }
    if (goal) {
      const p = goal.position, dx = p.x - pl.pos.x, dz = p.z - pl.pos.z, d = Math.hypot(dx, dz), rel = Math.atan2(dx, dz) - cam.yaw; this.text(this.qDist, `${num(d)} m`); this.style(this.qArrow, 'transform', `rotate(${(-rel * 180 / Math.PI).toFixed(0)}deg)`);
      V.set(p.x, p.y + 6, p.z).applyMatrix4(cam.cam.matrixWorldInverse); const behind = V.z > -0.5; V.applyMatrix4(cam.cam.projectionMatrix); let sx = V.x, sy = V.y; if (behind) { sx = Math.sin(rel) > 0 ? -0.92 : 0.92; sy = 0; }
      const w = innerWidth, h = innerHeight, touch = document.documentElement.classList.contains('is-touch'), mx = 34, top = h < 500 ? 70 : 130, bot = touch ? (h < 500 ? 150 : 300) : 130;
      const px = Math.max(mx, Math.min(w - mx, (sx * 0.5 + 0.5) * w)); let py = Math.max(top, Math.min(h - bot, (-sy * 0.5 + 0.5) * h)); if (w < 700) py = Math.max(py, bosses.engaged ? 285 : 215); else if (px < 200 || px > w - 310) py = Math.max(py, h < 500 ? 165 : 240); this.style(this.marker, 'transform', `translate(${px.toFixed(0)}px,${py.toFixed(0)}px)`); this.text(this.marker.lastChild, `${num(d)} m`); this.cls(this.marker, 'near', d < 14 || (bosses.engaged && d < 70));
    }

    for (const s of this.slots) {
      const own = powers.owned(s.id), cd = Math.max(0, powers.cd[s.id] || 0), d = POWERS[s.id]; this.cls(s.b, 'locked', !own); this.cls(s.b, 'dry', own && pl.mana < d.mana * pl.maxMana); this.cls(s.b, 'cooling', cd > 0);
      this.style(s.veil, 'transform', `scaleY(${(cd / d.cooldown).toFixed(2)})`); this.text(s.cd, cd > 0 ? String(Math.ceil(cd)) : '');
    }
    this.#gear(); const npc = this.g.focus(); if (npc) { this.text(this.promptText, npc.label); this.text(this.btn.talk.lastChild, npc.label === 'كلّم' ? 'كلام' : 'يلا'); } this.cls(this.prompt, 'on', npc && this.g.mode === 'play'); this.cls(this.btn.talk, 'on2', !!npc);
    if (npc) { V.set(npc.p.x, npc.p.y + 2.5, npc.p.z).project(cam.cam); this.style(this.prompt, 'transform', `translate(${((V.x * 0.5 + 0.5) * innerWidth).toFixed(0)}px,${Math.max(60, (-V.y * 0.5 + 0.5) * innerHeight).toFixed(0)}px) translate(-50%,-100%)`); }
    const canFly = save.stage >= FLIGHT_STAGE, fb = this.btn.fly; if (fb.__m !== canFly) { fb.__m = canFly; fb.firstChild.innerHTML = ICON[canFly ? 'fly' : 'run']; fb.lastChild.textContent = canFly ? 'طيران' : 'جري'; } this.cls(fb, 'lit', canFly ? pl.flying : input.runLock);
    const mb = this.btn.med; if (mb.__m !== pl.flying) { mb.__m = pl.flying; mb.firstChild.innerHTML = ICON[pl.flying ? 'down' : 'meditate']; mb.lastChild.textContent = pl.flying ? 'نزول' : 'تأمل'; }

    if (this.bossFoe) { const k = this.bossFoe.hp / this.bossFoe.maxHp; this.style(this.bossFill, 'transform', pct(k, 1)); this.style(this.bossLag, 'transform', pct(k, 1)); }
    this.#labels(combat); this.#tags(); this.#hints(dt); if (pl.dead && !this.fell) { const n = this.g.save.gear.grave; this.fallen.lastChild.textContent = `${n ? 'أغراضك طاحت منك، وتلقاها على الخريطة بالأحمر. ' : 'التشي حقك محفوظ. '}${TIPS[Math.floor(Math.random() * TIPS.length)]}`; } this.fell = pl.dead; this.cls(this.fallen, 'on', pl.dead);
    if (input.move().len > 0.3 && this.hintT > 1.5) this.did('move'); if (!pl.grounded && pl.vel.y > 3) this.did('jump');
    if ((this.mapT -= dt) <= 0) { this.mapT = 0.1; this.#minimap(); }
  }
  /** Coins, the weapon in hand, and the clock of a gate or trial. */
  #gear() {
    const { gear, events, save } = this.g, h = gear.held, G = events.gate, T = events.trial; this.text(this.coinVal, save.gear.coins < 1e5 ? num(save.gear.coins) : `${num(Math.floor(save.gear.coins / 1000))}K`); this.cls(this.hintBox, 'busy', !!(G || T)); this.text(this.swapName, KINDS[h.kind].name); this.style(this.swapSlot, '--c', h.color); this.style(this.btn.swap, '--c', h.color); this.cls(this.btn.swap, 'dry', !save.gear.slots.length);
    this.caps ||= [[this.pillSlot, 'pill'], [this.swapSlot, 'swap'], [this.fruitSlot, 'fruit'], [this.prompt, 'interact']].map(([b, a]) => [b.querySelector('kbd'), a]); for (const [k, a] of this.caps) this.text(k, cap(this.g.input.keyOf(a)));
    const x = this.g.fruit.eaten, cd = Math.ceil(this.g.fruit.cool), secs = cd ? String(cd) : ''; this.cls(this.fruitSlot, 'has', !!x); this.cls(this.btn.fruit, 'has', !!x); if (x) { this.text(this.fruitName, x.name); this.style(this.fruitSlot, '--c', x.color); this.style(this.btn.fruit, '--c', x.color); this.text(this.fruitCd, secs); this.text(this.btn.fruit.lastChild, secs || 'فاكهة'); this.cls(this.btn.fruit, 'dry', cd > 0); this.cls(this.fruitSlot, 'dry', cd > 0); }
    this.cls(this.eventEl, 'on', !!(G || T)); if (G) { this.text(this.evName, `${G.o.d.name} · موجة ${G.wave} من ${G.o.d.waves}`); const s = Math.max(0, Math.ceil(G.t)); this.text(this.evTime, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); this.cls(this.eventEl, 'late', s < 20); } else if (T) { this.text(this.evName, T.T.name); this.text(this.evTime, `${Math.max(0, Math.ceil(T.end - T.t))}`); this.cls(this.eventEl, 'late', false); }
  }
  gain(n) { this.coinEl.classList.remove('go'); void this.coinEl.offsetWidth; this.coinEl.classList.add('go'); if (n >= 60) this.toast(`+${num(n)} ذهب`, 'gold'); }
  #labels() {
    const { enemies, player: pl, cam } = this.g, shown = enemies.live.map((f) => ({ f, d: f.pos.distanceTo(pl.pos) })).filter((o) => o.d < 30).sort((a, b) => a.d - b.d).slice(0, 6), keep = new Set();
    for (const { f, d } of shown) {
      V.set(f.pos.x, f.pos.y + f.height + 0.45, f.pos.z).project(cam.cam); if (V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 0.98) continue; keep.add(f);
      let l = this.labels.get(f); if (!l) { const fill = el('i'), pz = el('i'); l = el(`div.foe${f.elite ? '.elite' : ''}`, {}, el('span', {}, el('b', { dir: 'ltr' }, f.rank), f.name), el('div', {}, fill), el('div.pz', {}, pz)); if (f.elite) l.style.setProperty('--c', f.elite.color); l.fill = fill; l.pz = pz; this.labels.set(f, l); this.labelBox.append(l); }
      this.style(l, 'transform', `translate(${((V.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-V.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`); this.style(l, 'opacity', d > 20 && !f.shown ? '0.65' : '1'); this.style(l.fill, 'transform', `scaleX(${(f.hp / f.maxHp).toFixed(3)})`); this.cls(l, 'warn', f.state === 'wind');
      this.style(l.pz, 'transform', `scaleX(${(f.broken > 0 ? 0 : Math.max(0, f.poise / f.poiseMax)).toFixed(3)})`); this.cls(l, 'broken', f.broken > 0);
    }
    for (const [f, l] of this.labels) if (!keep.has(f)) { l.remove(); this.labels.delete(f); }
  }

  #tags() {
    const { net, player: pl, cam } = this.g, keep = new Set();
    for (const o of net.list) {
      const d = o.pos.distanceTo(pl.pos); if (d > 150) continue; V.set(o.pos.x, o.pos.y + 2.5, o.pos.z).project(cam.cam); if (V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 0.98) continue; keep.add(o.id);
      let t = this.tags.get(o.id); if (!t) { const fill = el('i'), name = el('bdi'), rank = el('b', { dir: 'ltr' }); t = el('div.foe.ally', {}, el('span', {}, rank, name), el('div', {}, fill)); Object.assign(t, { fill, name, rank }); this.tags.set(o.id, t); this.labelBox.append(t); }
      this.text(t.name, o.d.name); this.text(t.rank, rankLetter(o.d.stage)); this.style(t.fill, 'transform', `scaleX(${o.d.hp.toFixed(2)})`); this.cls(t, 'idle', isAway(o.d));
      this.style(t, 'transform', `translate(${((V.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-V.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`);
    }
    for (const [id, t] of this.tags) if (!keep.has(id)) { t.remove(); this.tags.delete(id); }
  }

  // ---- saving and friends
  saved() { const e = this.savedEl; e.textContent = 'انحفظ'; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
  saveLine() {
    const { cloud, stored } = this.g;
    if (cloud.state === 'on') return 'تقدمك ينحفظ لحاله في حسابك، وتكمّله من أي جهاز';
    if (cloud.state === 'elsewhere') return 'لعبتك مفتوحة من جهاز ثاني. حدّث الصفحة عشان تكمّل من هنا';
    if (cloud.state === 'wait' && !cloud.slow) return 'ندوّر على تقدمك في حسابك…';
    return stored === false ? 'ما نقدر نحفظ هنا. ادخل بحسابك في Claude عشان ما يضيع تقدمك' : 'تقدمك ينحفظ على هالجهاز بس';
  }
  /** Something changed about who is here: refresh the counter and any open list. */
  friends() {
    const { net } = this.g, n = net.list.length; this.text(this.withEl, n ? `معك ${n === 1 ? 'لاعب' : n === 2 ? 'لاعبين' : n > 10 ? `${n} لاعب` : `${n} لاعبين`}` : '');
    const box = this.friendBox; if (!box?.isConnected) return;
    const engaged = this.g.bosses.engaged, play = this.g.mode !== 'title';
    if (net.state !== 'on') { box.replaceChildren(el('p', {}, net.state === 'wait' ? 'نتصل باللاعبين…' : 'اللعب مع أصحابك ما يشتغل هنا. لازم تدخل بحسابك في Claude، وصاحب اللعبة يدعوك باسمك أو إيميلك.')); return; }
    if (!n) { box.replaceChildren(el('p', {}, 'ما فيه أحد معك الحين. أي صاحب دعيته يفتح الرابط ويدخل اللعبة يطلع لك هنا.')); return; }
    box.replaceChildren(...net.list.map((o) => {
      const go = play ? el('button.go2', { type: 'button', disabled: engaged }, 'روح له') : ''; if (go) go.addEventListener('click', () => { if (net.goTo(o.id)) this.g.togglePause(); });
      return el('div.friend', {}, el('span', {}, el('bdi', {}, o.d.name), el('small', {}, STAGES[o.d.stage].name)), go);
    }));
    if (play && engaged) box.append(el('p', {}, 'خلّص الزعيم أول، وبعدها تقدر تروح لأصحابك.'));
  }
  nameField() {
    const i = el('input', { type: 'text', maxLength: 16, value: this.g.settings.name, placeholder: 'اكتب اسمك', autocomplete: 'off', enterKeyHint: 'done', 'aria-label': 'اسمك قدام أصحابك' });
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }); i.addEventListener('input', () => this.g.set('name', cleanName(i.value)));
    return el('label.row.name', {}, el('span', {}, 'اسمك'), i);
  }
  choice(save, done) {
    this.open(el('div.panel', {}, el('h2', {}, 'لقينا تقدمك القديم'), el('p', {}, `محفوظ في حسابك: ${STAGES[save.stage ?? stageForQi(save.qi)].name} · ${QUESTS[save.quest]?.title || 'تجوال حر'}`), this.button('كمّل من القديم', () => done(true), 'main'), this.button('خلّني على الحالي وامسح القديم', () => done(false), 'quiet')), 'pause');
  }

  // ---- maps
  bakeMap() {
    const bake = (size) => { const c = document.createElement('canvas'); c.width = c.height = size; this.g.world.drawMap(c.getContext('2d'), size); return c; };
    this.baked = bake(1024);
    // The minimap crops a small window, where place names would only show as cut letters: bake it without text.
    const P = CanvasRenderingContext2D.prototype, { fillText, strokeText } = P;
    try { P.fillText = P.strokeText = () => {}; this.plain = bake(1000); } finally { P.fillText = fillText; P.strokeText = strokeText; }
  }
  #dot(c, x, y, r, fill, line = '#120d18') { c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fillStyle = fill; c.fill(); c.lineWidth = r * 0.45; c.strokeStyle = line; c.stroke(); }
  #hero(c, x, y, s) { c.save(); c.translate(x, y); c.rotate(Math.PI - this.g.player.yaw); c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.7, s * 0.8); c.lineTo(0, s * 0.35); c.lineTo(-s * 0.7, s * 0.8); c.closePath(); c.fillStyle = '#fff'; c.strokeStyle = '#120d18'; c.lineWidth = s * 0.3; c.stroke(); c.fill(); c.restore(); }
  #minimap() {
    if (!this.baked) return; const { player: pl, enemies, quests, bosses } = this.g, c = this.mini.getContext('2d'), S = this.mini.width, view = 340, k = 0.5, z = S / view, R = S / 2; c.fillStyle = '#17324a'; c.fillRect(0, 0, S, S);
    c.imageSmoothingQuality = 'high'; c.drawImage(this.plain, (pl.pos.x - view / 2 + 1000) * k, (pl.pos.z - view / 2 + 1000) * k, view * k, view * k, 0, 0, S, S);
    for (const l of LANDMARKS) { const p = this.g.world.landmarks[l.id].position, x = R + (p.x - pl.pos.x) * z, y = R + (p.z - pl.pos.z) * z; if (Math.hypot(x - R, y - R) < R) this.#dot(c, x, y, 5.5, l.power ? POWERS[l.power].color : '#fff'); }
    for (const s of this.g.gear.dots) { const x = (s.x - pl.pos.x) * z, y = (s.z - pl.pos.z) * z; if (Math.hypot(x, y) < R) { c.fillStyle = s.rare ? '#c98bff' : '#ffd36b'; c.strokeStyle = '#120d18'; c.lineWidth = 2; c.beginPath(); c.rect(R + x - 4, R + y - 4, 8, 8); c.stroke(); c.fill(); } }
    for (const s of [...this.g.events.gates.filter((o) => o.wait <= 0), this.g.gear.bundle]) if (s) { let x = (s.x - pl.pos.x) * z, y = (s.z - pl.pos.z) * z; const l = Math.hypot(x, y), m = R - 10; if (l > m) { if (s.d) continue; x *= m / l; y *= m / l; } this.#dot(c, R + x, R + y, 6, s.d ? '#5aa8ff' : '#ff5a5a'); }
    for (const e of enemies.live) this.#dot(c, R + (e.pos.x - pl.pos.x) * z, R + (e.pos.z - pl.pos.z) * z, 3.4, '#ff4a3d'); if (bosses.current?.alive) this.#dot(c, R + (bosses.current.pos.x - pl.pos.x) * z, R + (bosses.current.pos.z - pl.pos.z) * z, 7, '#ff2a2a');
    for (const o of this.g.net.list) { let x = (o.pos.x - pl.pos.x) * z, y = (o.pos.z - pl.pos.z) * z; const l = Math.hypot(x, y), m = R - 9; if (l > m) { x *= m / l; y *= m / l; } this.#dot(c, R + x, R + y, 6, '#5ce08a'); }
    const g = quests.place(); if (g) { let x = (g.position.x - pl.pos.x) * z, y = (g.position.z - pl.pos.z) * z; const l = Math.hypot(x, y), m = R - 14; if (l > m) { x *= m / l; y *= m / l; } this.#dot(c, R + x, R + y, 8, '#ffc83d'); }
    this.#hero(c, R, R, 12);
  }
  mapScreen() {
    const size = 1024, c = el('canvas', { width: size, height: size }), x = c.getContext('2d'), k = size / 2000, { player: pl, world, quests, save } = this.g; if (this.baked) x.drawImage(this.baked, 0, 0);
    const goal = quests.place(); const fs = Math.max(20, Math.round(11.5 * size / Math.min(innerWidth - 32, innerHeight - (innerHeight < 500 ? 40 : 190)))); x.font = `600 ${fs}px system-ui, "Noto Sans Arabic", Tahoma, sans-serif`; x.textAlign = 'center'; x.direction = 'rtl';
    for (const l of LANDMARKS) { const p = world.landmarks[l.id].position, a = (p.x + 1000) * k, b = (p.z + 1000) * k, on = goal?.id === l.id; if (on) this.#dot(x, a, b, 17, '#ffc83d'); this.#dot(x, a, b, 9, l.power ? POWERS[l.power].color : '#fff'); if (!on) continue; const t = l.name.split(':').pop().trim(), half = x.measureText(t).width / 2 + 14, chord = Math.max(0, Math.sqrt(Math.max(0, 512 ** 2 - (b + fs + 16 - 512) ** 2)) - half), side = Math.max(512 - chord, Math.min(512 + chord, a)); x.lineWidth = 6; x.strokeStyle = '#120d18'; x.strokeText(t, side, b + fs + 16); x.fillStyle = '#ffd86b'; x.fillText(t, side, b + fs + 16); }
    x.lineJoin = 'round'; for (const s of this.g.events.gates) { const a = (s.x + 1000) * k, b = (s.z + 1000) * k; this.#dot(x, a, b, 11, save.gear.gates.includes(s.d.id) ? '#5ce08a' : '#5aa8ff'); x.lineWidth = 5; x.strokeStyle = '#120d18'; x.save(); x.direction = 'ltr'; x.font = `800 ${Math.round(fs * 0.8)}px system-ui, sans-serif`; x.strokeText(s.d.rank, a, b - 16); x.fillStyle = '#bfe0ff'; x.fillText(s.d.rank, a, b - 16); x.restore(); } const lost = this.g.gear.bundle; if (lost) this.#dot(x, (lost.x + 1000) * k, (lost.z + 1000) * k, 12, '#ff5a5a');
    for (const o of this.g.net.list) { const a = (o.pos.x + 1000) * k, b = (o.pos.z + 1000) * k; this.#dot(x, a, b, 12, '#5ce08a'); x.lineWidth = 6; x.strokeStyle = '#120d18'; x.strokeText(o.d.name, a, b - 20); x.fillStyle = '#5ce08a'; x.fillText(o.d.name, a, b - 20); }
    this.#hero(x, (pl.pos.x + 1000) * k, (pl.pos.z + 1000) * k, 20);
    this.open(el('div.mapbox', {}, el('h2', {}, PLANET.name), c, el('p', {}, quests.current ? `هدفك: ${quests.current.title}` : 'خلّصت القصة. تجول براحتك'), el('ul.legend', {}, ...LANDMARKS.map((l) => { const li = el('li', {}, l.name.split(':').pop().trim()); li.style.setProperty('--c', l.power ? POWERS[l.power].color : '#fff'); return li; }), ...[['بوابة وحوش', '#5aa8ff'], ['أغراضك الطايحة', '#ff5a5a']].map(([t, c]) => { const li = el('li', {}, t); li.style.setProperty('--c', c); return li; })), this.button('رجوع للعب', () => this.g.toggleMap(), 'main')), 'map');
  }

  // ---- full screens
  open(node, kind) { this.screen.className = `screen on ${kind}`; this.screen.replaceChildren(node); }
  close() { this.g.input.capture = null; this.screen.className = 'screen'; this.screen.replaceChildren(); }
  button(label, fn, cls = '') { const b = el(`button.act${cls ? `.${cls}` : ''}`, { type: 'button' }, label); b.addEventListener('click', () => { this.g.audio.start(); this.g.audio.play('ui'); fn(); }); return b; }
  title(save) {
    const typing = document.activeElement?.matches?.('.name input');
    const acts = el('div.acts'), start = (fresh) => (fresh ? this.birth() : this.g.begin(false));
    const first = () => acts.replaceChildren(...(save ? [this.button('كمّل', () => start(false), 'main'), this.button('بداية جديدة', ask)] : [this.button('بداية جديدة', () => start(true), 'main')]));
    const ask = () => acts.replaceChildren(el('p', {}, 'رحلتك القديمة بتنمسح. متأكد؟'), this.button('إيه، ابدأ من جديد', () => start(true), 'danger'), this.button('لا، ارجع', first)); first();
    this.open(el('div.titlebox', {}, el('h1', {}, 'عالم الدمار'), el('p.sub', {}, 'سيف، وتشي، وخمسة حكام خسروا الحرب'), acts, save ? el('p.saved', {}, STAGES[save.stage].name, ' · ', QUESTS[save.quest]?.title || 'تجوال حر') : null, el('p.saveline', {}, this.saveLine()), this.nameField()), 'title');
    if (typing) this.screen.querySelector('.name input').focus();
  }
  /** The one thing you inherit: which weapon your blood is tied to. */
  birth() { this.open(el('div.panel.birth', {}, el('h2', {}, 'سلاح الدم'), el('p', {}, 'هذا اللي ورثته. يكبر معك وما يطيح منك أبد. اختر نوعه، وما يتغير بعدين.'), ...Object.entries(KINDS).map(([id, k]) => { const b = this.button('', () => this.g.begin(true, id), 'kind'); b.append(el('strong', {}, k.name), el('small', {}, k.line)); return b; }), this.button('رجوع', () => this.title(this.g.has ? this.g.save : null), 'quiet')), 'pause'); }
  pause() {
    const { settings: s, input } = this.g, box = el('div.panel'), row = (l, c) => el('div.row', {}, el('span', {}, l), c), seg = (opts, val, fn) => { const w = el('div.seg', { role: 'group' }); for (const [v, l] of opts) { const b = el('button', { type: 'button', 'aria-pressed': String(v === val) }, l); b.addEventListener('click', () => { for (const c of w.children) c.setAttribute('aria-pressed', String(c === b)); fn(v); this.g.audio.play('ui'); }); w.append(b); } return w; };
    const range = (v, min, max, label, fn) => { const r = el('input', { type: 'range', min, max, step: 0.05, 'aria-label': label }); r.value = v; r.addEventListener('input', () => fn(Number(r.value))); return r; };
    const reset = el('div.reset'), idle = () => reset.replaceChildren(this.button('امسح تقدمك', () => reset.replaceChildren(el('p', {}, 'كل شي بينمسح: المرحلة والقوى والحلقات. متأكد؟'), el('div.pair', {}, this.button('امسح', () => this.g.wipe(), 'danger'), this.button('لا', idle))), 'quiet')); idle();
    const keys = [['jump', 'قفز'], ['run', 'جري'], ['attack', 'ضرب'], ['heavy', 'ضربة ثقيلة'], ['block', 'صد'], ['dodge', 'دحرجة'], ['pill', 'حبة شفاء'], ['swap', 'بدّل السلاح'], ['fruit', 'قدرة الفاكهة'], ['lock', 'تثبيت'], ['fly', 'طيران'], ['descend', 'نزول'], ['meditate', 'تأمل'], ['interact', 'كلام وفتح'], ['bag', 'الشنطة'], ['map', 'الخريطة']];
    const keyBox = el('ul.keys'), draw = () => keyBox.replaceChildren(...keys.map(([a, l]) => { const b = el('button', { type: 'button', title: 'غيّر الزر' }, el('kbd', { dir: 'ltr' }, cap(input.keyOf(a))), l); b.addEventListener('click', () => { draw(); const me = keyBox.children[keys.findIndex((k) => k[0] === a)].firstChild; me.classList.add('wait'); me.firstChild.textContent = '…'; me.blur(); input.capture = (code) => { if (code !== 'Escape' && !/^(Key[WASD]|Digit[1-6])$/.test(code)) { const own = Object.fromEntries(Object.entries({ ...s.keys }).filter(([k, v]) => v !== code && k !== a)); own[a] = code; this.g.set('keys', own); input.remap(own); } if (this.g.mode === 'pause') draw(); }; }); return el('li', {}, b); })); draw();
    this.friendBox = el('div.friends'); box.append(el('h2', {}, 'وقفة'), el('p.saveline', {}, this.saveLine()), this.button('كمّل اللعب', () => this.g.togglePause(), 'main'), el('h3', {}, 'أصحابك'), this.nameField(), this.friendBox, el('h3', {}, 'الإعدادات'), row('الصعوبة', seg([['easy', 'سهل'], ['normal', 'عادي'], ['hard', 'صعب']], s.diff, (v) => this.g.set('diff', v))), row('الجودة', seg([['low', 'خفيفة'], ['high', 'عالية']], s.quality, (v) => this.g.setQuality(v))), row('الصوت', seg([[true, 'شغّال'], [false, 'صامت']], s.sound, (v) => this.g.set('sound', v))), row('قوة الصوت', range(s.volume, 0, 1, 'قوة الصوت', (v) => this.g.set('volume', v))), row('حساسية الكاميرا', range(s.sensitivity, 0.3, 2.5, 'حساسية الكاميرا', (v) => this.g.set('sensitivity', v))),
      input.touchMode ? '' : el('div.keybox', {}, el('p', {}, 'اضغط على أي زر عشان تغيّره. الحركة WASD والقوى من 1 إلى 6 ثابتة.'), keyBox, this.button('رجّع الأزرار الأصلية', () => { input.capture = null; this.g.set('keys', {}); input.remap({}); draw(); }, 'quiet')), reset); this.open(box, 'pause'); this.friends();
  }
  ending() { this.open(el('div.endbox', {}, el('small', {}, 'انتهى الجزء الأول'), el('h1', {}, 'ضربة وحدة'), el('p', {}, 'قتلت حاكم الدمار وورثت قوته، وأول ضربة منك نسفت العالم. أبوك أخذ الموت اللي كان يبيه، وأخوك ارتاح.'), el('p', {}, 'وأنت؟ بديت لحالك من جديد.'), el('p.when', {}, ELDER_TIME), this.button('ارجع لعالمك قبل الضربة', () => this.g.closeEnding(), 'main')), 'ending'); }
  /** The story has hold of the player: only what matters stays on screen. */
  cine(on) { this.cls(this.hud, 'cine', on); }
  /** The last blow: everything goes white. */
  white(on) { if (!this.whiteEl) { if (!on) return; this.whiteEl = el('div.whiteout'); document.getElementById('ui').append(this.whiteEl); void this.whiteEl.offsetWidth; } this.cls(this.whiteEl, 'on', on); }
  dialogue(speaker, line, last) { this.dialog.classList.add('on'); this.text(this.speaker, speaker); this.text(this.line, line); this.text(this.dialog.lastChild, last ? 'تم' : 'اضغط وكمّل'); this.line.classList.remove('in'); void this.line.offsetWidth; this.line.classList.add('in'); }
  endDialogue() { this.dialog.classList.remove('on'); }
}
