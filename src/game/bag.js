import { RARITY, KINDS, PERKS, SLOTS } from '../data/items.js';
import { WEAPONS, LETTERS, SIDE_QUESTS } from '../data/content.js';
import { FRUIT_STAGE, GROWTH, RIPE, fruit } from '../data/fruits.js';
import { STAGES } from '../data/lore.js';
import { el } from './hud.js';

const num = (n) => Math.round(n).toLocaleString('en-US');

/** The bag: weapons, shop, side quests and the unsigned letters, one panel with four tabs. */
export class Bag {
  constructor(g) { this.g = g; this.tab = 'arms'; }
  open(tab) { if (tab) this.tab = tab; else if (this.tab === 'shop') this.tab = 'arms'; this.draw(); }
  draw() {
    const { hud, gear } = this.g, tabs = el('div.seg.tabs', { role: 'group' }), old = hud.screen.scrollTop;
    for (const [id, name] of [['arms', 'الأسلحة'], ['shop', 'المتجر'], ['side', 'المهام'], ['fruits', 'الفاكهة'], ['notes', 'الرسايل']]) { const b = el('button', { type: 'button', 'aria-pressed': String(id === this.tab) }, name); b.addEventListener('click', () => { this.tab = id; this.g.audio.play('ui'); this.draw(); }); tabs.append(b); }
    hud.open(el('div.panel.bag', {}, el('header', {}, el('h2', {}, 'الشنطة'), el('b.gold', {}, el('bdi', { dir: 'ltr' }, num(gear.d.coins)), ' ذهب')), tabs, el('div.list', {}, ...this[this.tab]()), hud.button('رجوع للعب', () => this.g.toggleBag(), 'main')), 'pause'); hud.screen.scrollTop = old;
  }
  row(name, sub, color, act, extra = '') { const r = el(`div.item${extra}`, {}, el('div', {}, el('strong', {}, name), el('small', {}, sub)), act || ''); if (color) r.style.setProperty('--c', color); return r; }
  act(label, fn, off = false) { const b = el('button.go2', { type: 'button', disabled: off }, label); b.addEventListener('click', () => { fn(); if (this.g.mode === 'bag') this.draw(); }); return b; }
  arms() {
    const { gear } = this.g, d = gear.d, k = KINDS[d.kind || 'sword'], out = [];
    if (!d.kind) out.push(el('p', {}, 'سلاح الدم ما تحدد نوعه. اختر مرة وحدة، وما يتغير بعدها:'), el('div.kinds', {}, ...Object.entries(KINDS).map(([id, q]) => this.act(q.name, () => { d.kind = id; this.g.persist(); }))));
    out.push(this.row(`${k.name} الدم`, `${k.line}. يكبر مع كل اختراق وما يطيح منك`, '#ff4a55', gear.id ? this.act('امسكه', () => gear.equip(0)) : el('em', {}, 'في يدك'), '.blood'));
    const own = WEAPONS.filter((w) => d.own.includes(w.id)).sort((a, b) => b.rarity - a.rarity);
    for (const w of own) {
      const slot = d.slots.includes(w.id); out.push(this.row(w.name, `${KINDS[w.kind].name} · ${RARITY[w.rarity].name} · ${PERKS[w.perk]} · ${w.line}`, RARITY[w.rarity].color, el('div.pair2', {}, gear.id === w.id ? el('em', {}, 'في يدك') : this.act('امسكه', () => gear.wield(w.id)), slot ? this.act('شيله', () => gear.stow(w.id)) : '')));
    }
    out.push(el('p', {}, own.length ? `تبدّل بين سلاح الدم و${SLOTS} أسلحة وقت القتال. إذا متّ تطيح الأسلحة ونص الذهب مكانك، وترجع تاخذها.` : 'ما لقيت أسلحة للحين. دوّر الصناديق (المربعات على الخريطة الصغيرة)، والبوابات الزرقاء، والمتجر.')); return out;
  }
  shop() {
    const { gear, world, player: pl } = this.g, near = ['village', 'sect'].some((id) => { const p = world.landmarks[id].position; return Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z) < 62; });
    if (!near) return [el('p', {}, 'المتجر في قرية الموريم وطائفة السيف السماوي. روح لوحدة منهم عشان تشتري.')];
    return [...gear.offers().map((o) => this.row(o.name, o.weapon ? `${KINDS[o.weapon.kind].name} · ${RARITY[o.weapon.rarity].name} · ${PERKS[o.weapon.perk]}` : o.line, o.weapon ? RARITY[o.weapon.rarity].color : '#7dff9a', o.off ? el('em', {}, o.off) : this.act(`${num(o.price)} ذهب`, () => gear.buy(o.id), gear.d.coins < o.price))), el('p', {}, 'البنفسجي والذهبي ما ينباعون. عند الزعماء والبوابات، والبنفسجي في صناديقه بعد.')];
  }
  side() {
    const { events, gear } = this.g, d = gear.d, open = events.active;
    return [...open.map((q) => this.row(q.title, `${q.text} (${d.side[q.id] || 0} من ${q.count})`, '#ffc83d', el('em', {}, `${num(q.reward.coins)} ذهب`))), el('p', {}, open.length ? `خلّصت ${d.done.length} من ${SIDE_QUESTS.length}. المهام تنحسب لحالها، وكل ما خلصت وحدة تطلع غيرها.` : 'خلّصت كل المهام الجانبية!')];
  }
  fruits() {
    const { save, fruit: F } = this.g, x = F.eaten, d = save.gear;
    if (x) return [this.row(`فاكهة ${x.name}`, x.line, x.color, el('em', {}, 'قدرتك')), ...GROWTH[x.kind].map((t, i) => this.row(t, `تنفتح في ${STAGES[RIPE[i + 1]].name}`, x.color, el('em', {}, F.level > i + 1 ? 'مفتوحة' : 'مقفولة'))), el('p', {}, 'الفواكه الزايدة تتحول لذهب.')];
    if (save.stage < FRUIT_STAGE) return [el('p', {}, `جسمك ما يتحمل فاكهة قوة قبل ${STAGES[FRUIT_STAGE].name}.${d.fruits.length ? ` معك ${d.fruits.length} تنتظرك.` : ''}`)];
    return [el('p', {}, 'تاكل وحدة بس، وما تتغير بعدها. تبي خيارات أكثر؟ دوّر الصناديق البنفسجية والبوابات والزعماء قبل ما تختار.'), ...d.fruits.map((id) => { const y = fruit(id); return this.row(`فاكهة ${y.name}`, y.line, y.color, this.sure === id ? this.act('أكيد؟', () => { this.sure = null; F.eat(id); }) : this.act('كلها', () => { this.sure = id; })); })];
  }
  notes() { const got = LETTERS.filter((l) => this.g.gear.d.letters.includes(l.id)); return got.length ? got.map((l) => el('blockquote', {}, l.text)) : [el('p', {}, 'ما وصلك شي للحين.')]; }
}
