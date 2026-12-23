// The twenty power fruits. You eat one, once, and it is yours for good. Pure data; how a kind plays is in game/fruit.js.
export const FRUIT_STAGE = 4;              // تدريب التشي
export const RIPE = [FRUIT_STAGE, 9, 14];  // the ability grows at these stages
const f = (id, name, color, kind, line, o = {}) => ({ id, name, color, kind, line, mul: 2.4, r: 6.5, cd: 14, ...o });
export const FRUITS = [
  f('shadow', 'الظلال', '#8a6bff', 'allies', 'ظلال تطلع من الأرض وتهجم معك', { n: 3, mul: 0.56, cd: 24 }),
  f('blood', 'الدم', '#ff3b52', 'nova', 'تسحب دم اللي حولك ويرجع لك', { mul: 2.1, drain: 0.05 }),
  f('hours', 'الزمن', '#ffb067', 'field', 'دايرة تثقّل خطوة كل عدو يدخلها', { slow: true, mul: 0.25, time: 5, cd: 20 }),
  f('ray', 'الضوء', '#fff2b0', 'dash', 'تصير ضوء وتقطع كل اللي في طريقك', { mul: 3.4, len: 13, cd: 9 }),
  f('bolt', 'البرق', '#7fd4ff', 'chain', 'برق ينط من عدو لعدو', { mul: 1.7, n: 4, cd: 10 }),
  f('fire', 'النار', '#ff7a2e', 'field', 'حلقة نار تمشي معك وتحرق', { mul: 0.5, time: 6, follow: true, r: 5, cd: 17 }),
  f('ice', 'الجليد', '#9fe6ff', 'nova', 'تجمّد اللي حولك في مكانهم', { mul: 1.7, stun: 2.4 }),
  f('weight', 'الجاذبية', '#b08cff', 'field', 'تسحب الأعداء لنقطة وحدة وتطحنهم', { pull: 9, mul: 0.45, time: 4 }),
  f('venom', 'السم', '#9be04a', 'field', 'ضباب سام يبقى مكانه', { mul: 0.42, time: 8, ahead: 5, cd: 16 }),
  f('hollow', 'الفراغ', '#7a5cff', 'dash', 'تختفي وتطلع قدام، وينفجر مكانك القديم', { mul: 2.5, len: 10, burst: 1.4, cd: 11 }),
  f('stone', 'الأرض', '#d0a54a', 'nova', 'صخر يضرب حولك ويلبسك درع', { mul: 2, ward: 0.25, cd: 16 }),
  f('gale', 'الرياح', '#8ff0d8', 'lance', 'ريح تقطع قدامك وترجّع تحمّلك', { mul: 2.4, len: 20, half: 1.7, stamina: 60, cd: 8 }),
  f('tide', 'الماء', '#4fb8ff', 'nova', 'موجة تدفع الأعداء وتعالجك', { mul: 1.6, heal: 0.22, knock: 12, cd: 18 }),
  f('swords', 'السيوف', '#dfe8f5', 'allies', 'سيوف طايرة تدور حولك وتضرب لحالها', { n: 4, mul: 0.42, cd: 22 }),
  f('mirage', 'الوهم', '#ff9be6', 'allies', 'نسخ منك تضرب، والأعداء يضيعون لحظة', { n: 2, mul: 0.68, stun: 1.6, cd: 22 }),
  f('wyrm', 'التنين', '#ff5a3c', 'lance', 'نفثة تنين تحرق كل اللي قدامك', { mul: 3, len: 14, half: 3, cd: 13 }),
  f('spirit', 'الروح', '#7dffb2', 'allies', 'أرواح تساعدك وترجّع لك المانا', { n: 3, mul: 0.44, mana: 0.35, cd: 24 }),
  f('voice', 'الصوت', '#ffd1f0', 'nova', 'صرخة تكسر توازن اللي حولك', { mul: 2.3, poise: 95, r: 8.5, cd: 15 }),
  f('luck', 'الحظ', '#ffd84a', 'luck', 'ضربات حرجة أكثر وذهب أكثر لفترة', { time: 12, cd: 26 }),
  f('chaos', 'الفوضى', '#ff62c0', 'chaos', 'كل مرة تطلع قدرة فاكهة ثانية', { cd: 12 }),
];
/** What the grown ability adds, by kind: at the second and at the third ripening. */
export const GROWTH = {
  nova: ['أوسع وأقوى', 'تنفجر مرتين'], field: ['أوسع وأطول', 'تنتهي بانفجار'], dash: ['أبعد وأقوى', 'ترجع بضربة ثانية'], chain: ['تنط على عدو زيادة', 'تنزل مرتين'],
  lance: ['أطول وأقوى', 'ثلاث ضربات متفرقة'], allies: ['واحد زيادة', 'اثنين زيادة'], luck: ['يطوّل', 'يطوّل أكثر'], chaos: ['أقوى', 'قدرتين مع بعض'],
};
export const fruit = (id) => FRUITS.find((x) => x.id === id) || null;
/** 0 before the first stage, then 1..3. */
export const ripeness = (stage) => RIPE.filter((s) => stage >= s).length;
