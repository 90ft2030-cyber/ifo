// All names here come from the author's notebooks. Treat as canon; do not rename.
// Pure data: no three.js, no DOM.

export const PLANET = { name: 'الكوكب المقفر', radius: 1000 };
export const WATER_LEVEL = 0;

// Traced from the author's hand-drawn map. Units = world metres, [x, z], north = -z.
const T = (pts) => pts.map(([px, py]) => [Math.round((px - 680) * 1.93), Math.round((py - 583) * 1.93)]);

export const CONTINENTS = [
  { id: 'wasteland', name: 'الأرض المقفرة', color: '#94c994', minStage: 0,
    polygon: T([[640,265],[790,220],[1055,230],[1130,330],[1180,430],[1185,505],[1080,535],[950,545],[885,530],[830,465],[760,410],[715,330]]),
    center: T([[960,405]])[0] }, // the two crossing lines on the map meet here: N/E/S/W regions
  { id: 'demon', name: 'قارة الشياطين', color: '#d19494', minStage: 6,
    polygon: T([[215,360],[300,310],[460,275],[520,330],[550,410],[540,455],[440,490],[360,490],[245,485],[235,420]]),
    center: T([[385,395]])[0] },
  { id: 'dark', name: 'القارة المظلمة', color: '#8b0000', minStage: 12, // enlarged vs. the sketch so it is playable
    polygon: T([[495,655],[630,610],[690,650],[695,695],[560,735],[500,705]]),
    center: T([[595,675]])[0] },
  { id: 'heavenly', name: 'القارة السماوية', color: '#9b94d9', minStage: 9,
    polygon: T([[315,915],[450,870],[600,790],[800,745],[890,745],[1000,800],[1120,830],[1050,935],[930,1035],[790,1080],[680,1090],[540,1070],[420,1010]]),
    center: T([[720,920]])[0] },
];

// Regions of the wasteland, split by the cross on the map.
export const REGIONS = { north: 'المنطقة الشمالية', east: 'الشرق', south: 'المنطقة الجنوبية', west: 'الغرب' };

export const LANDMARKS = [
  { id: 'village',  kind: 'village', name: 'قرية الموريم',        pos: T([[1000,490]])[0], radius: 45 },
  { id: 'sect',     kind: 'sect',    name: 'طائفة السيف السماوي', pos: T([[1090,390]])[0], radius: 50 },
  { id: 'tomb_earth',  kind: 'tomb', power: 'earth',  name: 'قبر حاكم الأرض',      pos: T([[800,360]])[0],  radius: 35 },
  { id: 'tomb_storm',  kind: 'tomb', power: 'storm',  name: 'قبر حاكم الأعاصير',   pos: T([[950,270]])[0],  radius: 35 },
  { id: 'tomb_demon',  kind: 'seal', power: 'demon',  name: 'ختم حاكمة الشياطين',  pos: T([[370,390]])[0],  radius: 40 },
  { id: 'tomb_light',  kind: 'battlefield', power: 'light', name: 'ساحة معركة الحكام: قبر حاكم الضوء', pos: T([[720,930]])[0], radius: 55 },
  { id: 'tomb_void',   kind: 'rift', power: 'void',   name: 'صدع قبر حاكم الفراغ', pos: T([[600,672]])[0],  radius: 35 },
  { id: 'gate',        kind: 'gate', name: 'بوابة النقل',          pos: T([[205,712]])[0], radius: 40 },
];

// Cultivation stages of this planet, weakest first. need = total qi to reach the stage.
const stage = (realm, name) => ({ realm, name });
export const STAGES = [
  stage('mortal', 'الفاني المتأخر'), stage('mortal', 'الفاني المتوسط'), stage('mortal', 'الفاني المتقدم'), stage('mortal', 'ذروة العالم الفاني'),
  stage('qi', 'تدريب التشي'), stage('qi', 'تدريب التشي المتأخر'), stage('qi', 'تدريب التشي المتوسط'), stage('qi', 'تدريب التشي المتقدم'), stage('qi', 'ذروة عالم تدريب التشي'),
  ...Array.from({ length: 10 }, (_, i) => stage('origin', `أصل العودة ${i + 1}`)),
].map((s, i) => ({ ...s, index: i, need: i === 0 ? 0 : Math.round(60 * i ** 2.0), power: Math.round(100 * 1.32 ** i) / 100 }));
export const FLIGHT_STAGE = 4;  // flying sword unlocks at تدريب التشي
export const RING_STAGE = 5;    // rings cannot drop before this ("first 40 levels: no rings")

// Talent ranks 1..20, three sub-levels each.
export const TALENTS = ['الفانية','الحديدية','البرونزية','الفضية','الذهبية','البلاتينية','الألماسية','الإمبراطورية','المقدسة','الأسطورية','الكارثة','الخالدة','الفراغية','المجرية','الكونية','الفوضوية','ملك الفوضى','إمبراطور الفوضى','المحرمة','حاكم الفوضى'];

// Six powers the Time Ruler ends up holding. Each can carry up to 10 rings.
export const POWERS = {
  time:  { name: 'الوقت',    ruler: 'حاكم الوقت',      color: '#ff9b54', skill: 'تجميد الزمن',  desc: 'يبطّي كل الأعداء حولك', mana: 0.10, cooldown: 14 },
  earth: { name: 'الأرض',    ruler: 'حاكم الأرض',      color: '#c9a227', skill: 'أنياب الأرض',  desc: 'صخور تطلع من الأرض قدامك', mana: 0.10, cooldown: 7 },
  storm: { name: 'الأعاصير', ruler: 'حاكم الأعاصير',   color: '#7fd8d0', skill: 'عين الإعصار', desc: 'إعصار يسحب الأعداء ويجرحهم', mana: 0.10, cooldown: 10 },
  demon: { name: 'الشيطنة',  ruler: 'حاكمة الشياطين',  color: '#d1345b', skill: 'الجسد الشيطاني', desc: 'تحوّل يقوّي ضربك ويرجّع لك دم', mana: 0.10, cooldown: 25 },
  light: { name: 'الضوء',    ruler: 'حاكم الضوء',      color: '#fff2b0', skill: 'رمح الضوء',   desc: 'شعاع يخترق كل شي', mana: 0.10, cooldown: 6 },
  void:  { name: 'الفراغ',   ruler: 'حاكم الفراغ',     color: '#8f6bff', skill: 'خطوة الفراغ', desc: 'نقلة بلحظة، ومكانك ينفجر', mana: 0.05, cooldown: 4 },
};
export const POWER_ORDER = ['time', 'earth', 'storm', 'demon', 'light', 'void'];

export const RANK_LETTERS = ['G','F','E','D','C','B','A','S','SS','SSS','L','LL','LLL','R','RR','RRR','X','XX','XXX','EX','DX','CX','BX','AX','SX','SSX','SSSX'];

// stage = the STAGES index the enemy is balanced against.
export const ENEMIES = {
  bandit:   { name: 'قاطع طريق',        model: 'humanoid',  stage: 0,  biomes: ['wasteland'], color: '#6b4a35' },
  wolf:     { name: 'ذئب مقفر',         model: 'beast',     stage: 2,  biomes: ['wasteland'], color: '#7d7468' },
  elf:      { name: 'محارب الألف',       model: 'humanoid',  stage: 5,  biomes: ['wasteland', 'heavenly'], color: '#4f8f5b' },
  demon:    { name: 'شيطان',            model: 'demon',     stage: 7,  biomes: ['demon'], color: '#a8233f' },
  celestial:{ name: 'الجنس السماوي',    model: 'celestial', stage: 10, biomes: ['heavenly'], color: '#cfc8ff' },
  fox:      { name: 'الثعلبة ذات الذيول 9', model: 'fox',    stage: 12, biomes: ['heavenly', 'dark'], color: '#ffd9c2' },
  dragon:   { name: 'تنين',             model: 'dragon',    stage: 14, biomes: ['dark'], color: '#3a1030' },
};

export const BOSSES = {
  earth: { name: 'حارس قبر الأرض',   model: 'golem',     stage: 3,  color: '#8a6b3a', landmark: 'tomb_earth' },
  storm: { name: 'حارس قبر الأعاصير', model: 'celestial', stage: 6,  color: '#7fd8d0', landmark: 'tomb_storm' },
  demon: { name: 'حاكمة الشياطين',   model: 'demon',     stage: 9,  color: '#d1345b', landmark: 'tomb_demon' },
  light: { name: 'طيف حاكم الضوء',   model: 'celestial', stage: 12, color: '#fff2b0', landmark: 'tomb_light' },
  void:  { name: 'طيف حاكم الفراغ',  model: 'dragon',    stage: 15, color: '#8f6bff', landmark: 'tomb_void' },
  gate:  { name: 'حاكم الموت، حارس البوابة', model: 'reaper', stage: 18, color: '#d8d8e8', landmark: 'gate' },
  ruin:  { name: 'حاكم الدمار',      model: 'ruin',      stage: 18, color: '#ff4a2a', landmark: 'gate' }, // appears only after the gate is won and both dooms are survived
};

// Main story, in order. type: talk | stage | boss | fate (dooms survived)
export const QUESTS = [
  { id: 'q_start', type: 'talk',  target: 'village',   title: 'بداية الصقل',        text: 'كلّم شيخ قرية الموريم.' },
  { id: 'q_qi',    type: 'stage', target: 3,           title: 'أول الطريق',         text: 'اطلع من القرية، اقتل قطاع الطرق وتأمل لين توصل «ذروة العالم الفاني». قبلها حارس القبر أقوى منك.' },
  { id: 'q_earth', type: 'boss',  target: 'earth',     title: 'قبر حاكم الأرض',     text: 'القبر في الغرب. اهزم حارسه واصقل قوة الأرض.' },
  { id: 'q_sect',  type: 'talk',  target: 'sect',      title: 'طائفة السيف السماوي', text: 'كلّم سيد الطائفة في الشرق عن السيف الطائر.' },
  { id: 'q_storm', type: 'boss',  target: 'storm',     title: 'قبر حاكم الأعاصير',  text: 'القبر على قمم المنطقة الشمالية.' },
  { id: 'q_demon', type: 'boss',  target: 'demon',     title: 'المسجونة',           text: 'طر فوق البحر لقارة الشياطين وواجه حاكمة الشياطين.' },
  { id: 'q_light', type: 'boss',  target: 'light',     title: 'ساحة معركة الحكام',  text: 'مات حاكم الضوء في القارة السماوية. اهزم طيفه.' },
  { id: 'q_void',  type: 'boss',  target: 'void',      title: 'الصدع',              text: 'في القارة المظلمة صدع على قبر حاكم الفراغ في عالم الخالدين. اهزم طيفه.' },
  { id: 'q_gate',  type: 'boss',  target: 'gate',      title: 'بوابة النقل',        text: 'ست قوى صارت لك. اهزم حاكم الموت وافتح الطريق لعالم الملوك.' },
  { id: 'q_doom',  type: 'fate',  target: 2,           title: 'محنة الدمار',        text: 'اوصل «أصل العودة 9» ثم «أصل العودة 10». كل وحدة وراها محنة ما عدّاها أحد. اطلع من القرية والطائفة ووقّف في مكان هادي، وبتجيك.' },
  { id: 'q_ruin',  type: 'boss',  target: 'ruin',      title: 'الرجال المغطى وجهه', text: 'اللي صد عنك الموت واقف عند بوابة النقل. روح له واسأله عن أخوك.' },
];

export const DIALOGUE = {
  village: { speaker: 'شيخ القرية', lines: ['صحيت! بعيونك أثر قديم ما أعرفه، والوقت يهابه.', 'اثنعشر حاكم حاربوا خمسة، والخمسة متفرقين على هالكوكب بين قبر وختم.', 'ابدأ من الصفر: قاتل، اجمع التشي، واجلس تتأمل. بعدها دوّر قبر حاكم الأرض في الغرب.'] },
  sect:    { speaker: 'سيد الطائفة', lines: ['هزمت حارس القبر؟ ما توقعتها من فاني.', 'إذا وصلت «تدريب التشي» يطيعك السيف وتطير عليه. البحر ما عاد يوقفك.', 'قبر حاكم الأعاصير فوق قمم الشمال. لا تروح له ضعيف.'],
    before: { boss: 'earth', lines: ['رجعت يا فاني؟ من يوم خلّاك أخوك عندنا وأنت ما أثبتّ نفسك.', 'في الغرب قبر حاكم الأرض. اهزم حارسه وارجع لي، وأعلمك عن السيف الطائر.'] } },
};
export const DEFEAT_LINES = { earth: 'صقلت قوة الأرض', storm: 'صقلت قوة الأعاصير', demon: 'أخذت قوة الشيطنة', light: 'صقلت قوة الضوء', void: 'صقلت قوة الفراغ', gate: 'انفتحت البوابة', ruin: 'مات حاكم الدمار' };

// Worlds beyond the gate: shown on the ending screen.
export const NEXT_WORLDS = ['عالم الملوك','عالم الأباطرة','العالم السماوي','عالم الدمار','عالم الخالدين','عالم الآلهة','عالم الحكام'];
export const ELDER_TIME = 'اليوم 28 · الشهر 1 · السنة 600 · 31,010 مزدوجة · 600,000 ثلاثية · 146 كونية';
