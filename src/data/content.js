// Original content written for this game: found weapons, gates, side quests, unsigned letters, trials and tips. Pure data.
export const WEAPONS = [
  {"id": "sw_village", "name": "سيف الحطّاب", "kind": "sword", "rarity": 0, "line": "قطع حطب أكثر مما قطع رقاب.", "perk": "none"},
  {"id": "sw_reed", "name": "سيف القصب", "kind": "sword", "rarity": 1, "line": "خفيف، ويدك ما تتعب منه.", "perk": "stamina"},
  {"id": "sw_frost", "name": "سيف الندى البارد", "kind": "sword", "rarity": 2, "line": "حتى غمده يبرّد الكف.", "perk": "chill"},
  {"id": "sw_lastoath", "name": "سيف العهد الأخير", "kind": "sword", "rarity": 4, "line": "صاحبه ما تراجع ولا خطوة.", "perk": "guardbreak", "from": "boss:light"},
  {"id": "sp_shepherd", "name": "رمح الراعي", "kind": "spear", "rarity": 0, "line": "كان يبعد الذيابة عن الغنم.", "perk": "none"},
  {"id": "sp_thorn", "name": "رمح الشوك", "kind": "spear", "rarity": 2, "line": "الجرح منه ما يسكت بسرعة.", "perk": "bleed"},
  {"id": "sp_dawn", "name": "رمح مطلع الفجر", "kind": "spear", "rarity": 3, "line": "يلمع قبل ما تطلع الشمس.", "perk": "qi"},
  {"id": "sb_butcher", "name": "ساطور السوق", "kind": "sabre", "rarity": 0, "line": "ريحته لحم، بس يقطع.", "perk": "bleed"},
  {"id": "sb_ember", "name": "بتّار الجمر", "kind": "sabre", "rarity": 2, "line": "حديده للحين حار.", "perk": "burn"},
  {"id": "sb_thirst", "name": "البتّار العطشان", "kind": "sabre", "rarity": 3, "line": "يشرب من كل ضربة ويعطيك.", "perk": "lifesteal"},
  {"id": "ga_rope", "name": "لفّة الحبال", "kind": "gauntlets", "rarity": 0, "line": "أرخص درع ليدك.", "perk": "none"},
  {"id": "ga_boulder", "name": "قبضة الصخر", "kind": "gauntlets", "rarity": 2, "line": "كم ضربة وينكسر التوازن.", "perk": "guardbreak"},
  {"id": "ga_sunfire", "name": "كف الشمس", "kind": "gauntlets", "rarity": 4, "line": "الحرارة تطلع من العظم.", "perk": "burn", "from": "gate:gt_scale"},
  {"id": "fa_palm", "name": "مهفّة الخوص", "kind": "fan", "rarity": 1, "line": "تضحك عليها لين توصلك.", "perk": "stamina"},
  {"id": "fa_moon", "name": "مروحة هلال الليل", "kind": "fan", "rarity": 3, "line": "ما تسمعها إلا بعد ما تقطع.", "perk": "crit"},
  {"id": "fa_snow", "name": "مروحة أول ثلج", "kind": "fan", "rarity": 4, "line": "إذا انفتحت سكت المكان.", "perk": "chill", "from": "boss:void"},
];
export const GATES = [
  {"id": "gt_road", "name": "بوابة درب القوافل", "rank": "G", "biome": "wasteland", "enemies": ["bandit"], "waves": 2, "timeLimit": 90, "line": "انشقت على الطريق، والتجار هجّوا."},
  {"id": "gt_howl", "name": "بوابة العواء", "rank": "E", "biome": "wasteland", "enemies": ["wolf", "bandit"], "waves": 3, "timeLimit": 120, "line": "العواء منها ما سكت من أمس."},
  {"id": "gt_grove", "name": "بوابة الأغصان", "rank": "B", "biome": "wasteland", "enemies": ["elf", "wolf"], "waves": 3, "timeLimit": 150, "line": "ورق أخضر وسط أرض ميتة، لا تنخدع."},
  {"id": "gt_ash", "name": "بوابة الرماد", "rank": "S", "biome": "demon", "enemies": ["demon"], "waves": 4, "timeLimit": 180, "line": "ريحة حريق، وأحد يضحك ورا الباب."},
  {"id": "gt_cloud", "name": "بوابة الغيم المكسور", "rank": "LLL", "biome": "heavenly", "enemies": ["celestial", "fox"], "waves": 4, "timeLimit": 210, "line": "بيضا وهادية، وهذا اللي يخوّف."},
  {"id": "gt_scale", "name": "بوابة الحراشف", "rank": "RR", "biome": "dark", "enemies": ["dragon", "fox"], "waves": 5, "timeLimit": 240, "line": "الأرض ترتج مع كل نفس يطلع منها."},
];
export const SIDE_QUESTS = [
  {"id": "sd_road", "title": "تأمين الدرب", "text": "التجار يشتكون. اقتل 5 من قطاع الطرق.", "type": "kill", "target": "bandit", "count": 5, "reward": {"coins": 40, "qi": 60}},
  {"id": "sd_wolves", "title": "ليل بلا عواء", "text": "أهل القرية ما ناموا. اقتل 6 ذيابة مقفرة.", "type": "kill", "target": "wolf", "count": 6, "reward": {"coins": 80, "qi": 240}},
  {"id": "sd_elves", "title": "سكاكين من بعيد", "text": "اقتل 4 من محاربين الألف.", "type": "kill", "target": "elf", "count": 4, "reward": {"coins": 120, "qi": 400}},
  {"id": "sd_demons", "title": "ريحة الكبريت", "text": "اقتل 4 شياطين.", "type": "kill", "target": "demon", "count": 4, "reward": {"coins": 180, "qi": 550}},
  {"id": "sd_dragon", "title": "قشرة تنين", "text": "الحداد يحلم فيها. اقتل تنين واحد.", "type": "kill", "target": "dragon", "count": 1, "reward": {"coins": 400, "qi": 900}},
  {"id": "sd_chest3", "title": "رزق مدفون", "text": "افتح 3 صناديق.", "type": "chest", "target": "chest", "count": 3, "reward": {"coins": 60, "qi": 80}},
  {"id": "sd_chest10", "title": "صاحب المفاتيح", "text": "افتح 10 صناديق.", "type": "chest", "target": "chest", "count": 10, "reward": {"coins": 220, "qi": 300}},
  {"id": "sd_gate1", "title": "أول بوابة", "text": "خلّص بوابة درب القوافل قبل ما يخلص الوقت.", "type": "gate", "target": "gt_road", "count": 1, "reward": {"coins": 100, "qi": 150}},
  {"id": "sd_gate2", "title": "اللي ورا العواء", "text": "خلّص بوابة العواء.", "type": "gate", "target": "gt_howl", "count": 1, "reward": {"coins": 160, "qi": 320}},
  {"id": "sd_sect", "title": "سلام على الطائفة", "text": "مر على طائفة السيف السماوي.", "type": "visit", "target": "sect", "count": 1, "reward": {"coins": 30, "qi": 50}},
  {"id": "sd_field", "title": "أرض الحكام", "text": "مر ساحة معركة الحكام وشف وش بقى منها.", "type": "visit", "target": "tomb_light", "count": 1, "reward": {"coins": 250, "qi": 600}},
  {"id": "sd_blue", "title": "حديد يستاهل", "text": "جب سلاح أزرق أو أعلى.", "type": "weapon", "target": 2, "count": 1, "reward": {"coins": 150, "qi": 200}},
];
// The last conversations of the story.
export const FATE = {
  father: 'حاكم الدمار', brother: 'طيف أخوك',
  meet: ['أهلًا بُني.', 'من يوم انولدت وأنا أناظرك من فوق. والرسايل اللي بدون اسم، أنا كاتبها.', 'تدوّر اللي قتل أخوك؟ واقف قدامك.', 'أنا ما أموت، ومليت من العمر. ولا أحد يقدر علي إلا واحد دمه صافي من أبناء الدمار. أنت.', 'عشان كذا خليتك تكبر، وعشان كذا خليتك تكرهني. ارفع سلاحك.'],
  again: ['رجعت؟ زين. ارفع سلاحك يا بُني.'],
  wake: ['قم. هنا طحت أنا قبلك.', 'أمي بشرية، ودمي نصه بس من أبناء الدمار. كنت أدري إني ما أقدر عليه.', 'قاتلته عشان تكبر وأنت مرتاح، وما ندمت.', 'خذ آخر قوتي. سلاحك شرب دمك وصحى. خلّصها.'],
  end: ['أخيرًا... تعبت من كثر ما عشت.', 'لا تسامحني على أخوك. ما أستاهلها.', 'قوتي كلها صارت لك. انتبه من أول ضربة.'],
};
export const LETTERS = [
  {"id": "lt_earth", "before": "earth", "text": "ثقيل وبطيء. لا تصد ضربته، ابعد عنها واضرب بعدها."},
  {"id": "lt_storm", "before": "storm", "text": "الريح صوتها أكبر منها. اصبر لين يهدا واضرب."},
  {"id": "lt_demon", "before": "demon", "text": "غضبها عمره سنين. لا ترد عليه بغضب."},
  {"id": "lt_light", "before": "light", "text": "اللي مات هنا ظن إن القوة تكفي. لا تصير مثله."},
  {"id": "lt_void", "before": "void", "text": "إذا اختفى لا تدوّره بعينك. حس بالهوا وراك."},
  {"id": "lt_gate1", "before": "gate", "text": "وصلت أبعد من ظنهم كلهم. أنا ما استغربت."},
  {"id": "lt_gate2", "before": "gate", "text": "أخوك ما تركك برضاه. تذكّر هالشي إذا ضاقت."},
  {"id": "lt_gate3", "before": "gate", "text": "بعد هالباب طريق أطول. كُل زين ونم، ثم امش."},
];
export const TRIALS = [
  {"id": "tr_thunder", "name": "محنة الصواعق", "text": "الصواعق تختبر عظمك. تحرّك قبل ما تنزل.", "kind": "lightning"},
  {"id": "tr_flood", "name": "محنة الغرق", "text": "الموجة تجي من حولك. اثبت في النص، أو نط فوقها.", "kind": "flood"},
  {"id": "tr_mirror", "name": "محنة المراية", "text": "يطلع لك ظلك ويقاتلك. اهزمه.", "kind": "mirror"},
  {"id": "tr_gale", "name": "محنة الريح القاطعة", "text": "ريح تقص مثل السكين. اطلع من خطها قبل ما تهب.", "kind": "wind"},
  {"id": "tr_fire", "name": "محنة النار الباطنية", "text": "النار تطلع من تحتك. لا توقف في مكان واحد.", "kind": "fire"},
];
export const TIPS = [
  "الثقيلة والدحرجة تاكل التحمّل، خلّ لك منه.",
  "اكسر توازنه أول، وبعدها صب غضبك.",
  "الزعيم له إيقاع. احفظه قبل ما تتهور.",
  "دحرجة بوقتها أحسن من صد عشر ضربات.",
  "تأمل اليوم، تخترق بكرة.",
  "القرية أمان. ارجع لها إذا ضاق صدرك.",
  "البوابة لها وقت، لا تتمشى فيها.",
  "الأسلحة الذهبية ما تنشرى، تنتزع.",
  "لكل سلاح طبعه. جرّب قبل ما تحكم.",
  "رسالة بدون اسم؟ لا تطنشها، كاتبها يدري.",
  "البحر طويل على اللي ما يطير.",
  "الرمح يحب المسافة، والقفازات تحب القرب.",
  "شف رتبة البوابة قبل ما تدخل.",
  "قطيع ذيابة صغير يسوّي اللي ما يسويه زعيم.",
  "بعض الاختراقات وراها محنة. خلّك جاهز.",
];
