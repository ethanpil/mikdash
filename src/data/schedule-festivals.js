// The festivals' order of service (docs/decisions/festivals.md is the contract that goes with this file: every event with
// its visible action, the disputes and what the model follows, what is reconstruction, the props each scene needs).
//
// FESTIVAL_EVENTS   events of schedule.js's form with `occasion` = one tag or a list of tags (time/zmanim.js occasionsOf);
//                   they run only on a date that carries one of them.
// DAY_CHANGES       what a day's tag changes in the ORDINARY events: { [tag]: { hide: [ids], show: [ids], set: { id: {
//                   when?, timing?, title?, summary?, description?, participants?, sources?, sounds?, offerings? } },
//                   weekday|friday|shabbat: { hide, show, set } } }. `show` brings in an event whose dayTypes leave this
//                   day out (the court in the Chel on a yom tov). Applied from the general tag to the day's own (the
//                   order of occasionsOf reversed), so the day's own name has the last word. An ordinary day never
//                   reaches this code: schedule.js returns the very same event objects.
// FESTIVAL_PLAIN    the plain names and texts of the new events (plain.js PLAIN_EVENTS form).
// musafOf(time)     the animals of the day's own musaf, for the shared staging (src/sim/choreo/g7).
//
// WHAT IS FOLLOWED (details and sources in the contract): the Mishnah's plain order with the Rambam where it is disputed.
// No minute below is in a source unless timing.confidence says 'explicit'. Figures' numbers the sources do not give are
// staging, said so in the note.

const ALL = ['weekday', 'friday', 'shabbat'];
const WEEKDAYS = ['weekday', 'friday'];
const alot = (offset = 0) => ({ at: 'alot', offset });
const sunrise = (offset = 0) => ({ at: 'sunrise', offset });
const sunset = (offset = 0) => ({ at: 'sunset', offset });
const tzeit = (offset = 0) => ({ at: 'tzeit', offset });
const dayH = (h) => ({ dayHour: h });
const clock = (s) => ({ clock: s });
const W = (start, end) => ({ start, end });

/** minutes the festival's own service waits on Shabbat, for the two lambs of Shabbat (Rambam TuM 7:1, 9:2) ⚙ */
const SAB = 44;
/** a window from sunrise, with its Shabbat form */
const SR = (a, b, extra = 0) => ({ when: W(sunrise(a), sunrise(b)), byDay: { shabbat: { when: W(sunrise(a + SAB + extra), sunrise(b + SAB + extra)) } } });

// standing spots that the ordinary day already uses, or checked by tools/validate-schedule.mjs
const V = {
  rings: [236, 360, 16], hooks: [217, 364, 16], seRamp: [229.8, 288.6, 16], eastRamp: [238.5, 290, 16], sw: [211, 302, 23.5],
  duchan: [234, 331, 16], kodesh: [142.5, 335.5, 22], ulam: [170, 333, 22], avtinas: [212.8, 261.8, 36], nikanorOut: [267.5, 325.8, 13.5],
  enWest: [290, 330.5, 6], enMid: [340, 330.5, 6], kevesh: [217, 303, 23.7], sePave: [240, 288, 16], neCourt: [240, 350, 16],
};
const K = (count, note, role = 'kohen') => (note ? { role, count, note } : { role, count });

const MUSAF_DAYS = ['pesach', 'chol-hamoed-pesach', 'pesach-last', 'shavuot', 'rosh-hashana', 'sukkot', 'chol-hamoed-sukkot', 'hoshana-rabba', 'shemini-atzeret'];
const FULL_HALLEL = ['pesach', 'shavuot', 'sukkot', 'chol-hamoed-sukkot', 'hoshana-rabba', 'shemini-atzeret'];
const SUKKOT_WATER = ['sukkot', 'chol-hamoed-sukkot', 'hoshana-rabba'];

// ============================================================================================ the events
const LIST = [
  // ------------------------------------------------------------------------------------------ every festival
  {
    id: 'fest-court-fills', occasion: ['regel', 'yom-kippur'], dayTypes: ALL,
    title: { en: 'The court fills with people before the cock crows', he: 'לא היתה קריאת הגבר מגעת עד שהיתה עזרה מלאה' },
    when: W(clock('01:33'), alot(-10)),
    timing: { confidence: 'ordering', note: 'Before the cock crowed the court was already full of Israel (Yoma 1:8). The hour the gates opened that night is not given; the minutes are reconstruction.' },
    zone: 'ezrat-yisrael', pos: [250, 360, 13.5], view: { at: V.nikanorOut, heading: 95 },
    summary: 'On the pilgrim festivals and on Yom Kippur the gates open in the night, and people stream in by the light of the altar\'s fire.',
    description: 'On an ordinary day the ashes were lifted from the altar near dawn. On the festivals the work began at the first watch, and on Yom Kippur at midnight, "and before the cock crowed the court was full of Israel" (Yoma 1:8). The Gemara explains: on the festivals there are many people and many offerings, and on Yom Kippur the High Priest is weak and must not be hurried (Yoma 20b).\n\nPeople come up the fifteen steps and through the Nikanor gate, men, women and children. The Mishnah tells of the crowding: they stood pressed together, and yet each had room to bow down (Avot 5:5; Yoma 21a).',
    participants: [K(60, 'the staged part of a crowd that filled the court', 'israelite'), K(20, 'number not given', 'woman')],
    sources: ['Yoma 1:8', 'Yoma 20b', 'Yoma 21a', 'Avot 5:5', 'Rambam TuM 2:11'], sounds: ['footsteps'],
    choreo: 'festival-common', importance: 2, layer: 'ritual',
    plain: { name: 'The court fills before dawn', en: 'On the festivals so many people came that the gates were opened in the middle of the night. Before the first cock crowed, the court was full.', he: 'ברגלים עלו לירושלים המונים, ולכן נפתחו השערים עוד בלילה. לפני קריאת הגבר הייתה העזרה מלאה.' },
  },
  {
    id: 'fest-hallel', occasion: FULL_HALLEL, dayTypes: ALL,
    title: { en: 'Hallel, with the flute before the altar', he: 'הלל, והחליל מכה לפני המזבח' },
    ...SR(106, 116),
    timing: { confidence: 'reconstruction', note: 'Hallel belongs to the morning service (Rosh Hashana 4:7). Where it stood among the offerings of the festival day is not recorded; the minutes are reconstruction.' },
    zone: 'ezrat-kohanim', pos: [243, 330.5, 15], view: { at: V.duchan, heading: 90 },
    summary: 'The Levites say Hallel, Psalms 113 to 118, and a single reed flute plays before the altar.',
    description: '"On twelve days in the year the flute plays before the altar": at the two Pesach offerings, on the first day of Pesach, on Shavuot, and on all eight days of the Festival (Arachin 2:3). These are the days on which the whole Hallel is said in the Mikdash. The pipe was of reed and not of copper, because its sound is sweeter, and the ending was played by one pipe alone (Arachin 2:3).\n\nOn Sukkot the people hold the lulav with its etrog, myrtle and willow. They wave it at "Give thanks to the Lord" and at "Please, Lord, save us" (Sukkah 3:9). What can be seen here is the choir, the flute and the people. The words of Hallel have not been recorded for the model yet.',
    participants: [K(12, 'at least twelve on the platform (Arachin 2:6)', 'levi'), K(2, 'flutes: from two to twelve (Arachin 2:3)', 'levi'), K(60, 'the people in the court', 'israelite')],
    sources: ['Arachin 2:3', 'Arachin 2:6', 'Rosh Hashana 4:7', 'Sukkah 3:9', 'Rambam KhM 3:6'], sounds: ['chalil', 'kinnor', 'nevel'],
    choreo: 'festival-common', importance: 3, layer: 'ritual',
    plain: { name: 'Hallel: psalms of praise', en: 'The Levites say Hallel, the psalms of praise, and a reed flute plays before the altar. This happened on only twelve days of the year.', he: 'הלויים אומרים את ההלל, וחליל של קנה מנגן לפני המזבח. כך היה רק בשנים־עשר ימים בשנה.' },
  },
  {
    id: 'fest-musaf-slaughter', occasion: MUSAF_DAYS, dayTypes: ALL,
    title: { en: 'The festival\'s musaf: the animals are slaughtered in the north', he: 'מוסף החג: השחיטה בצפון' },
    ...SR(118, 136),
    timing: { confidence: 'ordering', note: 'The musaf comes after the morning tamid (Rambam TuM 7:1, 7:3). The minutes are reconstruction.' },
    zone: 'slaughter-zone', pos: [219, 359.5, 16], view: { at: V.rings, heading: 268 },
    summary: 'The day\'s own offerings for all Israel: two bulls, a ram, seven lambs and a goat, slaughtered at the rings north of the altar.',
    description: 'On each of the seven days of Pesach a musaf is brought as on Rosh Chodesh: two bulls, a ram and seven lambs, all burnt offerings, and a goat as a chatat that is eaten (Bamidbar 28:19–24; Rambam TuM 7:3). On a festival all twenty-four watches of kohanim serve together and share alike (Sukkah 5:7; Rambam KhM 4:4).\n\nThe burnt offerings are done like the tamid: slaughtered in the north, the blood received in a vessel and thrown at two opposite corners of the altar (Rambam TuM 7:2; Zevachim 5:4). How many animals were slaughtered at one time is not recorded. The model shows three rings at work.',
    participants: [K(3, 'slaughtering: how many at once is not recorded'), K(3, 'receiving the blood and throwing it'), K(11, 'leading the animals and holding them')],
    sources: ['Bamidbar 28:16–25', 'Rambam TuM 7:1–3', 'Zevachim 5:4', 'Sukkah 5:7', 'Rambam KhM 4:4'], sounds: ['sheep'],
    choreo: 'festival-musaf', importance: 3, layer: 'ritual',
    plain: { name: 'The special offerings of the day', en: 'Every festival had its own offerings, added after the morning lamb. They were brought for the whole people together.', he: 'לכל חג היו קרבנות משלו, שנוספו אחרי תמיד של שחר. הם הוקרבו בשם כל ישראל.' },
  },
  {
    id: 'fest-musaf-goat', occasion: MUSAF_DAYS, dayTypes: ALL,
    title: { en: 'The festival\'s goat: its blood on the four horns', he: 'שעיר החג: ארבע מתנות על ארבע קרנות' },
    ...SR(131, 141),
    timing: { confidence: 'reconstruction', note: 'After the burnt offerings, in the order of the verses. The minutes are reconstruction.' },
    zone: 'mizbeach', pos: [231.5, 307, 22], view: { at: V.seRamp, heading: 2 },
    summary: 'A goat is brought for the people\'s sins. A kohen walks round the ledge of the altar and puts its blood on the four horns.',
    description: 'Every musaf of a festival has one goat as a chatat, a sin offering of the public. Its blood is put with the finger on the four horns: south-east, north-east, north-west, south-west. What is left is poured out on the southern base (Zevachim 5:3).\n\nIts fats are burned. Its meat is eaten that day and until midnight by the kohanim, inside the court (Zevachim 5:3; Rambam TuM 7:2).',
    participants: [K(3, 'slaughtering, putting the blood on the horns, and flaying')],
    sources: ['Zevachim 5:3', 'Rambam MK 5:7', 'Rambam TuM 7:2–3'], sounds: [],
    choreo: 'festival-musaf', importance: 2, layer: 'ritual',
    plain: { name: 'The goat of the festival' },
  },
  {
    id: 'fest-musaf-flaying', occasion: MUSAF_DAYS, dayTypes: ALL,
    title: { en: 'The festival\'s offerings are flayed and cut', he: 'הפשט וניתוח של מוסף החג' },
    ...SR(120, 162),
    timing: { confidence: 'reconstruction', note: 'Each animal after its slaughter. The minutes are reconstruction.' },
    zone: 'slaughter-zone', pos: [217, 383, 17], view: { at: V.hooks, heading: 0 },
    summary: 'The lambs and the ram hang on the hooks of the low pillars; the bulls lie on the pavement. The kohanim take off the hides and divide the limbs.',
    description: 'North of the altar stand eight low pillars with cedar blocks and three rows of iron hooks (Middot 3:5; Tamid 3:5). The small animals are hung there. A bull is too large to hang, and the model shows it flayed on the pavement (reconstruction).\n\nThe hides of the burnt offerings belong to the kohanim, and on a festival all the watches share them (Sukkah 5:7).',
    participants: [K(14, 'number not given')], sources: ['Middot 3:5', 'Tamid 3:5', 'Sukkah 5:7', 'Rambam KhM 4:4'], sounds: [],
    choreo: 'festival-musaf', importance: 1, layer: 'ritual',
    plain: { name: 'Preparing the festival’s offerings' },
  },
  {
    id: 'fest-musaf-limbs', occasion: MUSAF_DAYS, dayTypes: ALL,
    title: { en: 'The festival\'s limbs on the ramp and on the fire', he: 'אברי המוסף על הכבש ועל המזבח' },
    ...SR(130, 168),
    timing: { confidence: 'reconstruction', note: 'After the flaying of each animal. The minutes are reconstruction.' },
    zone: 'kevesh', pos: [221, 286, 19], view: { at: V.eastRamp, heading: 285 },
    summary: 'A long file of kohanim carries the limbs to the lower half of the ramp, on its east side. They are salted there and taken up to the fire.',
    description: 'The limbs of the tamid are laid on the lower half of the ramp on its west side, and those of the musaf on its east side (so the Rambam, TuM 6:3; in our text of Shekalim 8:8 the sides are the other way round). Only those of Rosh Chodesh are laid on the altar above.\n\nTwenty-four kohanim carry a bull and eleven carry a ram (Yoma 2:6–7), with the flour and the wine that belong to each. A lamb is carried like the tamid.',
    participants: [K(48, 'twenty-four to a bull (Yoma 2:7)'), K(11, 'to a ram (Yoma 2:6)'), K(56, 'eight to a lamb (Yoma 2:5)')],
    sources: ['Yoma 2:5–7', 'Shekalim 8:8', 'Rambam TuM 6:3', 'Rambam TuM 7:2'], sounds: [],
    choreo: 'festival-musaf', importance: 2, layer: 'ritual',
    plain: { name: 'The festival’s offerings go up on the altar' },
  },
  {
    id: 'fest-musaf-song', occasion: MUSAF_DAYS, dayTypes: ALL,
    title: { en: 'The song of the musaf, with nine more blasts', he: 'שיר של מוסף ותשע תקיעות' },
    ...SR(168, 180),
    timing: { confidence: 'ordering', note: 'The song is said at the pouring of the wine (Rambam TuM 6:5). The minutes are reconstruction.' },
    zone: 'ezrat-kohanim', pos: [243, 330.5, 15], view: { at: V.duchan, heading: 90 },
    summary: 'The musaf\'s wine is poured. The trumpets add nine blasts to the day\'s twenty-one, the Levites sing and the people bow.',
    description: 'Every day at least twenty-one blasts were blown in the Mikdash, and for a musaf nine more (Sukkah 5:5). At each break in the song the trumpets sound and the people bow down (Tamid 7:3).\n\nWhich psalm was sung for this festival\'s musaf is not recorded in the Mishnah or the Rambam. The model sings Psalm 81, "Blow the shofar at the new moon", as a stand-in.',
    participants: [K(12, 'at least twelve on the platform (Arachin 2:6)', 'levi'), K(4, 'boys below the platform', 'levi_boy'), K(3, 'two trumpeters and the one who pours'), K(60, 'the people in the court', 'israelite')],
    sources: ['Sukkah 5:5', 'Tamid 7:3', 'Arachin 2:6', 'Rambam TuM 6:5–9'], sounds: ['trumpet-tekiah', 'trumpet-teruah', 'cymbal', 'choir-psalm', 'kinnor', 'nevel', 'crowd-prostrate'],
    choreo: 'libation-song', importance: 3, layer: 'ritual',
    plain: { name: 'The Levites sing for the festival', en: 'As the wine is poured the Levites sing again, and two priests blow the silver trumpets nine more times.', he: 'עם ניסוך היין שרים הלויים שוב, ושני כהנים תוקעים בחצוצרות הכסף עוד תשע תקיעות.' },
  },
  {
    id: 'fest-table-shown', occasion: ['yom-tov'], dayTypes: ALL,
    title: { en: 'The golden table is shown to the pilgrims', he: 'מגביהים את השולחן ומראים בו לעולי רגלים' },
    when: W(dayH(5), dayH(5.4)),
    timing: { confidence: 'reconstruction', note: 'On the festivals (Chagigah 26b). The hour, and that it was done on the first day, are reconstruction.' },
    zone: 'ulam', pos: [170, 331, 22], view: { at: [198, 336, 16], heading: 262 },
    summary: 'Kohanim lift the golden table with its loaves and show it to the pilgrims: "See how dear you are to God."',
    description: '"They used to lift it and show the pilgrims the showbread on it, and say to them: See how beloved you are before the Holy One. It is taken away as it was set out" (Chagigah 26b). Rabbi Yehoshua ben Levi says that a great wonder was done with the showbread: when it was taken away it was as fresh as when it was set out, "hot bread on the day it was taken" (Chagigah 26b, on I Shmuel 21:7).\n\nThe people stood before the Ulam and could not come in. The Gemara asks from this whether the table could become impure, since it was moved; after the festival all the vessels were immersed (Chagigah 3:7–8). How far the table was carried is not said. It is shown here at the opening of the Ulam.',
    participants: [K(4, 'carrying it by its poles: number not given'), K(40, 'the pilgrims before the steps', 'israelite')],
    sources: ['Chagigah 26b', 'Chagigah 3:7–8', 'I Shmuel 21:7'], sounds: [],
    choreo: 'festival-common', importance: 2, layer: 'aggadah',
    plain: { name: 'The golden table is shown to the people', en: 'The priests lift the golden table and show the bread to the pilgrims: “See how dear you are to God.” The Sages say the bread stayed fresh all week.', he: 'הכהנים מגביהים את שולחן הזהב ומראים לעולי הרגל את לחם הפנים: ״ראו חיבתכם לפני המקום״. חז״ל אומרים שהלחם נשאר טרי כל השבוע.' },
  },

  // ------------------------------------------------------------------------------------------ the eve of Pesach
  {
    id: 'ep-two-loaves', occasion: 'erev-pesach', dayTypes: ALL,
    title: { en: 'Two loaves on the roof of the stoa', he: 'שתי חלות על גג האיצטבא' },
    when: W(dayH(3.95), dayH(5.1)),
    timing: { confidence: 'ordering', note: 'While both loaves lie there all the people eat chametz; when one is taken they stop eating; when both are taken they begin to burn it (Pesachim 1:5). Eating stops after four hours, and burning begins with the sixth (Pesachim 1:4, Rabbi Yehudah, as the Rambam rules).' },
    zone: 'stoa', pos: [250, 480, 0], view: { at: [250, 450, 0], heading: 0 },
    summary: 'Two loaves of an unfit thanksgiving offering lie on the roof of the stoa as a clock for the whole city: first one is taken away, then the other.',
    description: 'Rabbi Yehudah tells: "Two loaves of a thanksgiving offering that had become unfit lay on the roof of the stoa. As long as they lay there, all the people ate chametz. One was taken away: they left it hanging, neither eating nor burning. Both were taken: all the people began to burn" (Pesachim 1:5).\n\nThe first is taken at the end of the fourth hour, the second at the end of the fifth. A thanksgiving offering is not brought on this day, because its forty loaves include leavened ones that could not be eaten in time (Pesachim 13b).',
    participants: [K(1, 'who takes them down is not said', 'levi'), K(20, 'people watching from the Mount', 'israelite')],
    sources: ['Pesachim 1:4–5', 'Pesachim 13b', 'Rambam Chametz uMatzah 1:9–10'], sounds: [],
    choreo: 'pesach-eve', importance: 2, layer: 'ritual',
    plain: { name: 'Two loaves on the roof: time to stop eating bread', en: 'Two loaves lie on a roof where everyone can see them. When one is taken away, people stop eating bread. When both are gone, they burn what is left.', he: 'שני לחמים מונחים על גג האיצטבא לעיני כול. ניטל אחד, מפסיקים לאכול חמץ. ניטלו שניהם, מתחילים לשרוף.' },
  },
  ...[1, 2, 3].map((n) => {
    const T = { 1: [8.7, 9.3], 2: [9.35, 9.9], 3: [9.95, 10.35] }[n];
    const en = { 1: 'The first group comes in with its Pesach offerings', 2: 'The second group: the court fills again', 3: 'The third group, called the lazy ones' }[n];
    const he = { 1: 'נכנסה כת הראשונה', 2: 'כת שנייה', 3: 'כת שלישית: כת עצלנית' }[n];
    const summary = {
      1: 'The court fills and the gates are shut. Three blasts, and the kohanim stand in rows, one row all with silver bowls and one all with gold, passing the blood from hand to hand to the altar.',
      2: 'The first group has gone out and the second comes in. All is done again as before, while the Levites say Hallel.',
      3: 'The last group is small. In its time the Levites never reached "I love that the Lord hears", because the people were few.',
    }[n];
    const description = {
      1: '"The Pesach is slaughtered in three groups, as it says: the whole assembly of the congregation of Israel" (Pesachim 5:5, on Shemot 12:6). The first group comes in until the court is full. The gates are shut, and they blow a long blast, a broken one and a long one. The kohanim stand in rows with bowls of silver and of gold. A row of silver is all silver and a row of gold all gold, and the bowls have no base, so that no one can put them down and let the blood thicken.\n\nAn Israelite slaughters and a kohen receives. He passes the full bowl to the next man and takes the empty one back, and the kohen nearest the altar pours it in one throw at its base (Pesachim 5:6; Rambam KP 1:14: poured). The Levites say Hallel. If they finish it they say it again, and if they finish again they say it a third time, though it never came to a third time (Pesachim 5:7).\n\nEach lamb is hung on hooks in the walls and pillars and flayed. Who has no place lays a smooth stick on his own shoulder and his neighbour\'s and hangs it there (Pesachim 5:9).',
      2: '"The first group went out and the second came in; the second went out and the third came in. As the first did, so did the second and the third" (Pesachim 5:7). At every reading of Hallel they blow three blasts (Rambam KP 1:12).\n\nIt was a tight crowd. The Gemara tells of King Agrippa, who wished to know how many Israel were. He asked the High Priest to watch the Pesach offerings, and he took one kidney from each: twice as many as had gone out of Egypt, besides those who were impure or far away (Pesachim 64b).',
      3: 'The third group was called "the lazy group" (Pesachim 65a). The Gemara asks: but there had to be three groups, what should they have done? Even so they should have hurried, for the world cannot be without perfumers and without tanners, but happy is he whose craft is perfume. Rabbi Yehudah says that in the days of the third group they never reached "I love that the Lord hears" in Hallel, because its people were few (Pesachim 5:7).',
    }[n];
    const names = { 1: 'The Passover offering: the first group', 2: 'The Passover offering: the second group', 3: 'The Passover offering: the last group' };
    return {
      id: `ep-group-${n}`, occasion: 'erev-pesach', dayTypes: ALL, title: { en, he },
      when: W(dayH(T[0]), dayH(T[1])), byDay: { friday: { when: W(dayH(T[0] - 1), dayH(T[1] - 1)) } },
      timing: { confidence: 'ordering', note: 'After the afternoon tamid, its incense and the lamps (Pesachim 5:1; 58a; Rambam KP 1:4). The three groups follow one another; their length is reconstruction.' },
      zone: 'ezrat-kohanim', pos: [238, 330, 16], view: { at: V.neCourt, heading: 200 },
      summary, description,
      participants: [K({ 1: 60, 2: 60, 3: 24 }[n], 'the staged part of a full court', 'israelite'), K(24, 'two rows, one with silver bowls and one with gold'), K(12, 'saying Hallel (Rambam KP 1:11)', 'levi'), K(2, 'trumpets')],
      sources: { 1: ['Pesachim 5:5–9', 'Shemot 12:6', 'Pesachim 64a–b', 'Rambam KP 1:9–14'], 2: ['Pesachim 5:7', 'Pesachim 64b', 'Rambam KP 1:11–12'], 3: ['Pesachim 5:7', 'Pesachim 65a', 'Rambam KP 1:11'] }[n],
      sounds: ['trumpet-tekiah', 'trumpet-teruah', 'sheep', 'gate-boom'],
      choreo: 'pesach-eve', importance: 3, layer: 'ritual',
      plain: { name: names[n], ...(n === 1 ? { en: 'So many families bring a lamb that they come in three groups. The priests stand in rows, with bowls of silver and of gold, and pass them from hand to hand.', he: 'משפחות כה רבות מביאות פסח, שהן נכנסות בשלוש כיתות. הכהנים עומדים שורות שורות, ובידיהם בזיכים של כסף ושל זהב, והם מעבירים אותם מיד ליד.' } : {}) },
    };
  }),
  {
    id: 'ep-going-out', occasion: 'erev-pesach', dayTypes: ALL,
    title: { en: 'Families carry their Pesach home', he: 'כל אחד נותן פסחו בעורו ומפשיל לאחוריו' },
    when: W(dayH(9.3), sunset(-10)), byDay: { friday: { when: W(dayH(8.3), sunset(-10)) } },
    timing: { confidence: 'ordering', note: 'Each group as it leaves (Pesachim 5:10; 65b). The minutes are reconstruction.' },
    zone: 'ezrat-nashim', pos: [320, 330.5, 6], view: { at: [350, 324, 6], heading: 285 },
    summary: 'Each man wraps the offering in its hide, puts it on his back and goes out to roast it before night.',
    description: '"Each one puts his Pesach in its hide and slings it over his shoulder behind him" (Pesachim 65b). Rav Ilish says: like an Arab trader. They go out to the city and roast it on a spit of pomegranate wood (Pesachim 7:1), and that night they eat it with matzah and bitter herbs.\n\nWhen the day fell on Shabbat they could not carry the offering through the city. The first group went out and sat on the Temple Mount, the second in the Chel, and the third stayed standing in its place. After dark they went out and roasted (Pesachim 5:10). Eating it is not shown: it was eaten at home, in the companies that had registered for it.',
    participants: [K(24, 'staging', 'israelite'), K(8, 'staging', 'woman'), K(4, 'staging', 'child')],
    sources: ['Pesachim 5:10', 'Pesachim 65b', 'Pesachim 7:1', 'Rambam KP 1:17'], sounds: ['footsteps'],
    choreo: 'pesach-eve', importance: 2, layer: 'ritual',
    plain: { name: 'Families carry the offering home', en: 'Each family wraps its lamb in its own hide and carries it home on the shoulder. They will roast it and eat it tonight, as Israel did when they left Egypt.', he: 'כל משפחה עוטפת את הפסח בעורו ונושאת אותו לאחור על הכתף. הלילה יצלו אותו ויאכלו, כפי שעשו אבותינו ביציאת מצרים.' },
  },
  {
    id: 'ep-washing', occasion: 'erev-pesach', dayTypes: ALL,
    title: { en: 'The floor of the court is washed', he: 'כהנים מדיחים את העזרה' },
    when: W(dayH(10.4), dayH(10.8)), byDay: { friday: { when: W(dayH(9.4), dayH(9.8)) } },
    timing: { confidence: 'ordering', note: 'After the third group has gone (Pesachim 5:8). The minutes are reconstruction.' },
    zone: 'azarah', pos: [231, 278, 16], view: { at: [240, 288, 16], heading: 222 },
    summary: 'When all have gone the water channel is stopped up, the stone floor floods, and when it is opened again the floor is clean.',
    description: 'A channel of water ran through the court. When the floor needed washing they stopped its outlet, and the water spread over the smooth floor and gathered whatever was there. Then they opened it, and the water went out, leaving the floor "clean as milk" (Rambam KP 1:15; Pesachim 64a, 5:8). They did so even when the day was Shabbat, though the Sages did not approve (Pesachim 5:8).\n\nRabbi Yehudah says that a cup was first filled from the mixed blood and thrown on the altar (Pesachim 5:8).',
    participants: [K(6, 'number not given')], sources: ['Pesachim 5:8', 'Pesachim 64a', 'Pesachim 65b', 'Rambam KP 1:15–16'], sounds: [],
    choreo: 'pesach-eve', importance: 2, layer: 'ritual',
    plain: { name: 'Washing the court with running water', en: 'The priests close the water channel. Water covers the whole stone floor. Then they open it, and the floor is left clean.', he: 'הכהנים סותמים את אמת המים, והמים מכסים את כל הרצפה. אחר כך פותחים אותה, והרצפה נשארת נקייה.' },
  },

  // ------------------------------------------------------------------------------------------ the omer
  {
    id: 'omer-brought', occasion: 'pesach', dayTypes: ALL,
    title: { en: 'The barley of the omer is brought in, in the night', he: 'הביאוהו לעזרה: קופות העומר' },
    when: W(tzeit(75), tzeit(90)),
    timing: { confidence: 'ordering', note: 'Reaped on the night after the first day of Pesach, once it was dark (Menachot 10:3; Rambam TuM 7:6–7), then brought to the court. The minutes are reconstruction.' },
    zone: 'ezrat-kohanim', pos: [240, 326, 16], view: { at: [236, 345, 16], heading: 165 },
    summary: 'Three baskets of new barley come into the court. They were cut an hour ago in a field near the city, in front of a great crowd.',
    description: 'The field is out of sight from here. On the eve of the festival the court\'s messengers tied the standing barley in bundles. As soon as it was dark the people of the towns nearby came together, so that it would be cut "with great ceremony". The reaper asks: "Has the sun set?" They answer: "Yes!" "Has the sun set?" "Yes!" "This sickle?" "Yes!" "This basket?" "Yes!" "Shall I reap?" "Reap!" Each question three times. All this because of those who said that the omer is not reaped at the end of the festival day (Menachot 10:3).\n\nThey cut it, put it in the baskets and brought it to the court (Menachot 10:4). Three se\'ah of barley were cut by three men, in three baskets, with three sickles (Menachot 10:1; Rambam TuM 7:11). It is best brought from close by; once it came from Gaggot Tzerifin (Menachot 10:2).',
    participants: [K(3, 'with three baskets (Menachot 10:1)', 'israelite'), K(4, 'receiving it'), K(10, 'people who came along', 'israelite')],
    sources: ['Menachot 10:1–4', 'Rambam TuM 7:6–11'], sounds: ['footsteps'],
    choreo: 'omer', importance: 2, layer: 'ritual',
    plain: { name: 'The first barley arrives', en: 'After dark, new barley was cut in a field near the city, with a crowd calling “Reap!” Here the three baskets are carried into the court.', he: 'משחשכה נקצרה השעורה החדשה בשדה סמוך לעיר, והקהל קרא: ״קצור!״ כאן נכנסות שלוש הקופות לעזרה.' },
  },
  {
    id: 'omer-prepared', occasion: 'pesach', dayTypes: ALL,
    title: { en: 'Parched, ground, and sifted through thirteen sieves', he: 'מחבבין אותו באור, ומנפין בשלוש־עשרה נפה' },
    when: W(tzeit(90), tzeit(150)),
    timing: { confidence: 'ordering', note: 'After it is brought (Menachot 10:4). The minutes are reconstruction.' },
    zone: 'ezrat-kohanim', pos: [240, 326, 16], view: { at: [236, 345, 16], heading: 165 },
    summary: 'The barley is beaten with reeds, parched over fire in a pierced pipe, spread out to cool in the wind, ground coarsely and sifted again and again.',
    description: 'They beat it with reeds and stalks of cabbage, softly, so as not to crush it. They put it into a pipe with holes, so that the fire reached every grain. They spread it in the court and the wind blew over it. They put it in a mill for grits, and took out of it a tenth of an ephah that had been sifted in thirteen sieves (Menachot 10:4; the Rambam follows the Sages: Rambam TuM 7:12).\n\nWhat is left over is redeemed and may be eaten by anyone.',
    participants: [K(6, 'number not given')], sources: ['Menachot 10:4', 'Menachot 66a–b', 'Rambam TuM 7:12'], sounds: [],
    choreo: 'omer', importance: 2, layer: 'ritual',
    plain: { name: 'Making flour from the first barley', en: 'The barley is roasted over a fire, cooled in the wind, ground, and sifted through thirteen sieves, each finer than the last.', he: 'קולים את השעורה באש, פורשים אותה ברוח, טוחנים אותה ומנפים אותה בשלוש־עשרה נפה, זו דקה מזו.' },
  },
  {
    id: 'omer-waving', occasion: 'omer', dayTypes: WEEKDAYS,
    title: { en: 'The omer is waved before God', he: 'תנופת העומר' },
    when: W(sunrise(171), sunrise(178)),
    timing: { confidence: 'ordering', note: 'After the musaf of the day and the lamb that comes with the omer, before the afternoon tamid (Rambam TuM 7:3–4, 7:12). The minutes are reconstruction.' },
    zone: 'ezrat-kohanim', pos: [238, 334, 16], view: { at: [240.5, 345, 16], heading: 195 },
    summary: 'A kohen mixes the barley flour with oil, lays frankincense on it, and waves it east of the altar: out and back, up and down.',
    description: 'A log of oil and a handful of frankincense are put with the flour. The kohen waves it in the east of the court, "out and back, up and down", and brings it near at the south-west corner of the altar (Menachot 10:4; Rambam TuM 7:12). Rabbi Yochanan explains the waving: out and back, to the One to whom the four winds belong; up and down, to the One to whom heaven and earth belong (Menachot 62a).\n\nThen he takes a handful and burns it on the altar. What is left is eaten by the kohanim. With it comes a yearling lamb as a burnt offering (Vayikra 23:12).',
    participants: [K(1, 'waving'), K(3, 'helping'), K(30, 'the people looking on', 'israelite')],
    sources: ['Vayikra 23:9–14', 'Menachot 10:4', 'Menachot 62a', 'Rambam TuM 7:3–4', 'Rambam TuM 7:12'], sounds: [],
    choreo: 'omer', importance: 3, layer: 'ritual',
    plain: { name: 'Waving the first barley', en: 'A priest lifts the flour of the new barley and waves it in every direction, to thank God to whom the whole world belongs. From now on the new grain may be eaten.', he: 'הכהן מניף את קמח השעורה החדשה לכל רוח, תודה למי שהעולם כולו שלו. מעכשיו מותר לאכול מן התבואה החדשה.' },
  },
  {
    id: 'omer-handful', occasion: 'omer', dayTypes: WEEKDAYS,
    title: { en: 'The handful on the fire, and the new grain is permitted', he: 'קמץ והקטיר: הותר החדש' },
    when: W(sunrise(178), sunrise(191)),
    timing: { confidence: 'ordering', note: 'After the waving (Menachot 10:4). The minutes are reconstruction.' },
    zone: 'mizbeach', pos: [206, 309, 25], view: { at: [200, 286, 16], heading: 14 },
    summary: 'The kohen takes a handful and burns it. As soon as the omer is offered, new grain may be eaten everywhere.',
    description: 'The omer is brought near at the south-west corner, a handful is taken, salted and burned, and the rest is eaten by the kohanim (Menachot 10:4; Rambam TuM 7:12).\n\n"Once the omer was offered they went out and found the market of Jerusalem full of flour and parched grain" (Menachot 10:5). The sellers had it ready so that everyone could enjoy the new crop at once. The market is outside the Mount and is not shown.',
    participants: [K(2, 'one with the handful'), K(10, 'eating what is left')], sources: ['Menachot 10:4–5', 'Rambam TuM 7:12'], sounds: [],
    choreo: 'omer', importance: 2, layer: 'ritual',
    plain: { name: 'A handful for the altar' },
  },

  // ------------------------------------------------------------------------------------------ Shavuot
  {
    id: 'shavuot-loaves', occasion: 'shavuot', dayTypes: ALL,
    title: { en: 'The two loaves are waved with the two living lambs', he: 'תנופת שתי הלחם עם שני כבשי עצרת' },
    ...SR(182, 196),
    timing: { confidence: 'ordering', note: 'After the musaf of the day (Rambam TuM 8:1). The minutes are reconstruction.' },
    zone: 'ezrat-kohanim', pos: [238, 334, 16], view: { at: [240.5, 346, 16], heading: 195 },
    summary: 'Two large loaves of new wheat, the only leavened bread offered for the whole people, are laid beside two living lambs, and the kohen waves them together.',
    description: 'On Shavuot two loaves of the new wheat are brought, each from a tenth of an ephah, seven handbreadths long, four wide, with corners four fingers high (Menachot 11:4; Rambam TuM 8:10). They are leavened, and so they do not go up on the altar (Vayikra 2:11). They were baked the day before, because baking them does not set aside the festival (Menachot 11:9; Rambam TuM 8:8).\n\nHow does he wave them? He brings two lambs, sets the two loaves beside them, puts his two hands under them and waves them while they are alive: out and back, up and down (Menachot 5:6; Rambam TuM 8:11). Then the lambs are slaughtered as shelamim. Their breast and thigh are laid with the bread and waved once more.',
    participants: [K(1, 'waving'), K(3, 'leading the lambs and carrying the bread'), K(40, 'the people looking on', 'israelite')],
    sources: ['Vayikra 23:15–21', 'Menachot 5:6', 'Menachot 11:4', 'Menachot 11:9', 'Rambam TuM 8:1–11'], sounds: ['sheep'],
    choreo: 'shavuot', importance: 3, layer: 'ritual',
    plain: { name: 'Two loaves of the new wheat', en: 'Two large loaves, baked from the first new wheat, are waved together with two living lambs. It is the thanks of the whole people for the harvest.', he: 'שתי חלות גדולות מן החיטה החדשה מונפות יחד עם שני כבשים חיים. זו תודת העם כולו על הקציר.' },
  },
  {
    id: 'shavuot-bread-animals', occasion: 'shavuot', dayTypes: ALL,
    title: { en: 'The offerings that come with the bread', he: 'הזבחים הבאים בגלל הלחם' },
    ...SR(196, 236),
    timing: { confidence: 'ordering', note: 'With the two loaves (Rambam TuM 8:1). The minutes are reconstruction.' },
    zone: 'slaughter-zone', pos: [219, 359.5, 16], view: { at: V.rings, heading: 268 },
    summary: 'A bull, two rams, seven lambs and a goat for the bread, besides the musaf, and the two lambs of the shelamim.',
    description: 'With the bread come a bull, two rams and seven lambs as burnt offerings, a goat as a chatat, and two lambs as shelamim (Vayikra 23:18–19; Rambam TuM 8:1). So on this day, besides the two tamidim, there are three bulls, three rams, fourteen lambs, two goats and two lambs of shelamim (Rambam TuM 8:1).\n\nThe two lambs are the only shelamim that the whole public brings. They are slaughtered in the north like the holiest offerings, and eaten by the kohanim inside the court (Zevachim 5:5).',
    participants: [K(9, 'slaughtering, receiving and throwing'), K(12, 'leading the animals')],
    sources: ['Vayikra 23:18–20', 'Zevachim 5:5', 'Rambam TuM 8:1–2'], sounds: ['sheep'],
    choreo: 'shavuot', importance: 2, layer: 'ritual',
    plain: { name: 'The offerings that go with the bread' },
  },
  {
    id: 'shavuot-loaves-divided', occasion: 'shavuot', dayTypes: ALL,
    title: { en: 'The two loaves are shared out', he: 'חילוק שתי הלחם' },
    ...SR(240, 256),
    timing: { confidence: 'ordering', note: 'After the lambs\' blood and fats (Rambam TuM 8:11). The minutes are reconstruction.' },
    zone: 'ezrat-kohanim', pos: [240, 300, 16], view: { at: V.sePave, heading: 10 },
    summary: 'The High Priest takes one loaf. The other is divided among all the watches of kohanim: a small piece for each.',
    description: 'The two loaves are eaten that day and half the night. The High Priest takes one of them, and the second is shared among all the watches (Rambam TuM 8:11). On the three festivals all twenty-four watches have an equal part in what the festival brings (Sukkah 5:7).',
    participants: [K(1, null, 'kohen_gadol'), K(20, 'men of all the watches')], sources: ['Rambam TuM 8:11', 'Sukkah 5:7'], sounds: [],
    choreo: 'shavuot', importance: 1, layer: 'ritual',
    plain: { name: 'Sharing the two loaves' },
  },
  {
    id: 'shavuot-bikkurim', occasion: 'shavuot', dayTypes: WEEKDAYS,
    title: { en: 'The first fruits come up, with a flute and an ox with gilded horns', he: 'מעלין את הביכורים' },
    when: W(dayH(5.5), dayH(6.1)),
    timing: { confidence: 'reconstruction', note: 'First fruits are brought from Shavuot on (Bikkurim 1:3, 1:10; Shemot 23:16). That the first companies came on the festival day itself is reconstruction.' },
    zone: 'har-habayit', pos: [430, 330.5, 0], view: { at: [425, 312, 0], heading: 55 },
    summary: 'A company from the towns crosses the Mount. Before them walk an ox with gilded horns and an olive wreath, and a flute player.',
    description: 'All the towns of a district gather in its chief town and sleep in the open square. Early in the morning the officer calls: "Rise, let us go up to Zion, to the house of the Lord our God" (Bikkurim 3:2). "The ox goes before them, its horns overlaid with gold and a wreath of olive on its head. The flute plays before them until they come near Jerusalem." The officers of the Mikdash go out to meet them, and all the craftsmen of Jerusalem stand up for them and greet them: "Our brothers from such a place, you have come in peace" (Bikkurim 3:3).\n\nWhen they reach the Temple Mount each takes his basket on his own shoulder, even King Agrippa (Bikkurim 3:4), and they walk saying Psalm 150 (Rambam Bikkurim 4:17). The rich bring baskets of silver and gold, the poor baskets of peeled willow (Bikkurim 3:8).',
    participants: [K(18, 'a company: number not given', 'israelite'), K(6, 'staging', 'woman'), K(3, 'staging', 'child'), K(1, 'the flute', 'levi'), K(3, 'officers who go out to meet them')],
    sources: ['Bikkurim 1:3', 'Bikkurim 3:2–4', 'Bikkurim 3:8', 'Rambam Bikkurim 4:16–17', 'Shemot 23:16'], sounds: ['chalil', 'footsteps'],
    choreo: 'shavuot', importance: 3, layer: 'ritual',
    plain: { name: 'The first fruits arrive', en: 'Farmers bring the first fruits of the year in baskets on their shoulders. An ox with golden horns walks before them, and a flute plays.', he: 'החקלאים מביאים את ביכורי פרותיהם בסלים על הכתף. לפניהם הולך שור שקרניו מצופות זהב, והחליל מנגן.' },
  },
  {
    id: 'shavuot-bikkurim-court', occasion: 'shavuot', dayTypes: WEEKDAYS,
    title: { en: '"My father was a wandering Aramean": the first fruits by the altar', he: 'מקרא ביכורים: ארמי אובד אבי' },
    when: W(dayH(6.1), dayH(6.7)),
    timing: { confidence: 'ordering', note: 'After they come into the court (Bikkurim 3:4–6). The minutes are reconstruction.' },
    zone: 'azarah', pos: [202, 292, 16], view: { at: [200.2, 285, 16], heading: 20 },
    summary: 'The Levites sing "I will exalt You, Lord, for You have lifted me up." Each man says the words of thanks, the basket is waved, and he sets it beside the altar.',
    description: 'As they reach the court the Levites sing Psalm 30: "I will exalt You, Lord, for You have lifted me up" (Bikkurim 3:4). With the basket still on his shoulder he begins to read, "I declare today to the Lord your God" (Devarim 26:3). At "My father was a wandering Aramean" he takes it down and holds it by its rim, the kohen puts his hand beneath it and waves it, and he reads to the end. He sets it down beside the altar, bows and goes out (Bikkurim 3:6).\n\nAt first those who could read did so by themselves, and for those who could not, someone read it before them. People were ashamed and stopped coming, and so it was ordered that it be read before everyone (Bikkurim 3:7).',
    participants: [K(8, 'staging', 'israelite'), K(3, 'waving with them'), K(12, 'singing', 'levi')],
    sources: ['Bikkurim 3:4–7', 'Devarim 26:1–11', 'Rambam Bikkurim 3:10–12'], sounds: ['choir-psalm', 'kinnor'],
    choreo: 'shavuot', importance: 3, layer: 'ritual',
    plain: { name: 'Giving thanks for the first fruits', en: 'Each farmer tells, in the words of the Torah, how God brought Israel out of Egypt to this land. Then he sets his basket beside the altar and bows.', he: 'כל אחד מספר בלשון התורה איך הוציא ה׳ את ישראל ממצרים והביאם אל הארץ. אחר כך הוא מניח את הסל בצד המזבח ומשתחווה.' },
  },

  // ------------------------------------------------------------------------------------------ Rosh Hashana
  {
    id: 'rh-new-moon', occasion: 'rosh-hashana', dayTypes: ALL,
    title: { en: '"It is sanctified!": the court proclaims the new month', he: 'ראש בית דין אומר: מקודש' },
    when: W(sunrise(50), sunrise(100)),
    timing: { confidence: 'ordering', note: 'The musaf waits for the court to sanctify the day on the word of witnesses (Rosh Hashana 2:7, 4:4). The minutes are reconstruction.' },
    zone: 'chel', pos: [37.75, 381, 11], view: { at: [22, 379, 0], heading: 82 },
    summary: 'Witnesses who saw the new moon come before the court. The head of the court says "Sanctified!", and all the people answer "Sanctified! Sanctified!"',
    description: 'There was no fixed calendar. Whoever saw the new moon came to Jerusalem, to a large courtyard called Beit Yaazek. There the court examined them, and gave them great meals so that they would come again (Rosh Hashana 2:5). They question the pair that came first: "Tell us how you saw the moon: before the sun or behind it? North of it or south? How high was it, and which way did it lean?" (Rosh Hashana 2:6).\n\nWhen their words agree the head of the court says "Sanctified!" and all the people answer after him "Sanctified! Sanctified!" (Rosh Hashana 2:7). Once the witnesses were late, and the Levites went wrong in the song, for they did not know whether it was a festival or a weekday (Rosh Hashana 4:4). Beit Yaazek was in the city and is not shown. The court is shown here in the Chel, where it sat on festivals (Sanhedrin 88b).',
    participants: [K(71, null, 'sanhedrin'), K(2, 'the witnesses', 'israelite'), K(20, 'the people standing by', 'israelite')],
    sources: ['Rosh Hashana 2:5–7', 'Rosh Hashana 4:4', 'Sanhedrin 88b', 'Rambam Kiddush HaChodesh 2:8'], sounds: [],
    choreo: 'rosh-hashana', importance: 3, layer: 'ritual',
    plain: { name: 'The new month is proclaimed', en: 'Two people tell the judges how they saw the new moon last night. The head of the court says, “Sanctified!” and the crowd answers twice. Now the year has begun.', he: 'שני עדים מספרים לדיינים איך ראו את הלבנה החדשה. ראש בית הדין אומר: ״מקודש!״ והעם עונה אחריו: ״מקודש, מקודש!״ השנה החדשה התחילה.' },
  },
  {
    id: 'rh-shofar', occasion: 'rosh-hashana', dayTypes: ALL,
    title: { en: 'The shofar, between two silver trumpets', he: 'שופר מאריך וחצוצרות מקצרות' },
    ...SR(222, 236),
    timing: { confidence: 'reconstruction', note: 'The commandment of the day is the shofar (Rosh Hashana 3:3–4). When in the day it was blown in the Mikdash is not recorded: it is shown after the musaf and its song.' },
    zone: 'fifteen-steps', pos: [268, 330.5, 13.5], view: { at: [286, 330.5, 6], heading: 270 },
    summary: 'At the head of the fifteen steps, before the great eastern gate, stands the one who blows the shofar, its mouth covered with gold, and at his two sides two men with trumpets. The shofar sounds long, the trumpets short.',
    description: '"The shofar of Rosh Hashana was of an ibex, straight, and its mouth was covered with gold, with two trumpets at its sides. The shofar sounds long and the trumpets short, for the commandment of the day is the shofar" (Rosh Hashana 3:3). Rabbi Yehudah says that on Rosh Hashana they blow the horns of rams, which are bent (3:5), and so the Rambam rules (Rambam Shofar 1:1). The model shows the bent horn of a ram. The gold is not where the lips touch (Rosh Hashana 27a).\n\nTrumpets together with the shofar were heard only in the Mikdash: "with trumpets and the sound of the shofar, shout before the King, the Lord" (Tehillim 98:6; Rosh Hashana 27a). Rabbi Chalafta held to this practice in Tzippori, and the Sages said that it belongs only to the eastern gates and the Temple Mount (Rosh Hashana 27a). When the day fell on Shabbat they blew in the Mikdash and not in the rest of the land (Rosh Hashana 4:1).',
    participants: [K(1, 'the shofar'), K(2, 'the trumpets'), K(50, 'the people in the women\'s court', 'israelite'), K(20, 'staging', 'woman')],
    sources: ['Rosh Hashana 3:3–5', 'Rosh Hashana 4:1', 'Rosh Hashana 27a', 'Tehillim 98:6', 'Rosh Hashana 4:9', 'Rambam Shofar 1:1–2'], sounds: ['shofar-set'],
    choreo: 'rosh-hashana', importance: 3, layer: 'ritual',
    plain: { name: 'The shofar is blown', en: 'A ram’s horn, its mouth covered with gold, is blown between two silver trumpets. The horn sounds long and the trumpets short, because today belongs to the shofar.', he: 'תוקעים בשופר שפיו מצופה זהב, ושתי חצוצרות מן הצדדים. השופר מאריך והחצוצרות מקצרות, שמצוות היום בשופר.' },
  },

  // ------------------------------------------------------------------------------------------ Yom Kippur: its eve
  {
    id: 'yk-animals-pass', occasion: 'erev-yom-kippur', dayTypes: WEEKDAYS,
    title: { en: 'Bulls, rams and lambs pass before the High Priest', he: 'מעבירין לפניו פרים ואילים וכבשים' },
    when: W(dayH(2), dayH(3)),
    timing: { confidence: 'ordering', note: '"On the eve of Yom Kippur in the morning" (Yoma 1:3). The minutes are reconstruction.' },
    zone: 'har-habayit', pos: [470, 331, 0], view: { at: [455, 318, 0], heading: 50 },
    summary: 'The day before Yom Kippur, in the morning, the High Priest stands at the eastern gate, and the animals of tomorrow are led past him so that he will know them.',
    description: '"On the eve of Yom Kippur in the morning they stand him at the eastern gate and lead before him bulls, rams and lambs, so that he will know the service and be used to it" (Yoma 1:3). Goats were not led past him, so that his mind would not be troubled: they come for sin (Yoma 18a).\n\nFor seven days he had been living apart in his chamber, throwing the blood, burning the incense and trimming the lamps himself every day, while elders of the court read to him from the order of the day (Yoma 1:1–3). Which eastern gate this was is not said. The model shows it at the east gate of the Mount.',
    participants: [K(1, null, 'kohen_gadol'), K(2, 'elders of the court', 'elder'), K(6, 'leading the animals')],
    sources: ['Yoma 1:1–3', 'Yoma 18a', 'Rambam AYK 1:3–5'], sounds: ['sheep'],
    choreo: 'yom-kippur', importance: 2, layer: 'ritual',
    plain: { name: 'The High Priest learns to know the animals' },
  },
  {
    id: 'yk-oath', occasion: 'erev-yom-kippur', dayTypes: WEEKDAYS,
    title: { en: 'The oath in the upper room: he weeps and they weep', he: 'הוא פורש ובוכה והם פורשין ובוכין' },
    when: W(sunset(-75), sunset(-60)),
    timing: { confidence: 'ordering', note: 'On the eve, after the elders of the court hand him to the elders of the priesthood (Yoma 1:5). The minutes are reconstruction.' },
    zone: 'beit-avtinas', pos: [206, 260.5, 36], view: { at: V.avtinas, heading: 262 },
    summary: 'In the upper room of Avtinas they make the High Priest swear that he will change nothing of what they told him. He turns away and weeps, and they turn away and weep.',
    description: 'The elders of the court hand him over to the elders of the priesthood, who take him up to the upper room of the house of Avtinas. They say: "My lord High Priest, we are the messengers of the court, and you are our messenger and the messenger of the court. We make you swear by the One who caused His Name to rest in this house that you will change nothing of all we have told you" (Yoma 1:5).\n\nHe weeps because they suspected him. They weep because whoever suspects the innocent is struck in his own body (Yoma 19b). They had to ask because of those who prepared the incense outside the curtain and not inside, against the teaching of the Sages (Yoma 19b).',
    participants: [K(1, null, 'kohen_gadol'), K(5, 'elders of the priesthood', 'elder')],
    sources: ['Yoma 1:5', 'Yoma 19b', 'Rambam AYK 1:7'], sounds: [],
    choreo: 'yom-kippur', importance: 3, layer: 'ritual',
    plain: { name: 'The High Priest’s oath', en: 'The elders make the High Priest promise that tomorrow, alone in the holiest room, he will do everything as they taught him. He weeps, and they weep too.', he: 'הזקנים משביעים את הכהן הגדול שלא ישנה דבר מכל מה שלימדוהו, שהרי מחר יהיה לבדו בקודש הקודשים. הוא בוכה, וגם הם בוכים.' },
  },
  ...['evening', 'night'].map((half) => ({
    id: half === 'evening' ? 'yk-vigil' : 'yk-vigil-late', occasion: half === 'evening' ? 'erev-yom-kippur' : 'yom-kippur', dayTypes: ALL,
    title: half === 'evening' ? { en: 'The High Priest does not sleep this night', he: 'כל הלילה מעסיקין אותו' } : { en: 'Young kohanim snap their fingers to keep him awake', he: 'פרחי כהונה מכין לפניו באצבע צרדה' },
    when: half === 'evening' ? W(sunset(0), clock('23:59:59')) : W(clock('00:00'), alot(4)),
    timing: { confidence: 'ordering', note: 'All the night, until the time of slaughter comes (Yoma 1:7).' },
    zone: 'etz-parhedrin', pos: [80, 398, 16], view: { at: [92, 396, 16], heading: 285 },
    summary: half === 'evening' ? 'If he is a sage he teaches, and if not, sages teach before him. They read to him from Iyov, Ezra and Divrei HaYamim.' : 'If he begins to doze, young kohanim snap a finger before him and say: "My lord High Priest, stand up and cool yourself on the floor for a moment."',
    description: half === 'evening'
      ? '"If he was a sage, he expounds; if not, students of the sages expound before him. If he was used to reading, he reads; if not, they read before him. And what do they read? In Iyov, in Ezra and in Divrei HaYamim. Zecharyah ben Kevutal says: Many times I read before him in Daniel" (Yoma 1:6). In the evening they had not let him eat much, because food brings sleep (Yoma 1:4).\n\nThe place is his chamber, Lishkat Parhedrin, where he had lived for seven days (Yoma 1:1).'
      : '"If he wished to doze, the young kohanim snap the middle finger before him and say to him: My lord High Priest, stand and cool yourself once on the floor. They keep him busy until the time of slaughter comes" (Yoma 1:7). They did not play harp or lyre for him; they sang, "Unless the Lord builds the house, its builders labour in vain" (Tehillim 127:1; Yoma 19b).\n\nThe great men of Jerusalem did not sleep all that night, so that the High Priest would hear voices and not fall asleep (Yoma 19b).',
    participants: [K(1, null, 'kohen_gadol_white'), K(3, 'sages who teach or read', 'elder'), K(4, 'young kohanim')],
    sources: ['Yoma 1:1', 'Yoma 1:4', 'Yoma 1:6–7', 'Yoma 19b', 'Tehillim 127:1', 'Rambam AYK 1:8'], sounds: [],
    choreo: 'yom-kippur', importance: half === 'evening' ? 2 : 3, layer: 'ritual',
    plain: half === 'evening' ? { name: 'Staying awake with the High Priest' } : { name: 'Keeping the High Priest awake', en: 'He may not sleep this night. If his eyes close, young priests snap their fingers and ask him to stand barefoot on the cold stone floor.', he: 'בלילה הזה אסור לו לישון. אם עיניו נעצמות, הכהנים הצעירים מקישים באצבע ומבקשים ממנו לעמוד רגע יחף על הרצפה הקרה.' },
  })),
  // ------------------------------------------------------------------------------------------ Yom Kippur: the day
  ...[
    ['yk-immersion-1', 14, 26, 'alot', 'beit-avtinas', { el: 'azarah.mikveh.mayim-roof', f: [0.5, 0.5, 0.1] }, [212.8, 261.8, 36], 100,
      'The first immersion, behind a sheet of fine linen', 'פרסו סדין של בוץ: טבילה ראשונה',
      'When the day has come they bring the High Priest to the pool above the Water Gate. A linen sheet is held between him and the people.',
      'A man may not enter the court to serve, even if he is pure, until he immerses. Five immersions and ten washings of the hands and feet the High Priest makes this day, all on holy ground above the house of Parvah, except this first one (Yoma 3:3). It is on the roof beside the Water Gate, near his chamber (Yoma 31a).\n\n"They spread a sheet of fine linen between him and the people" (Yoma 3:4). He immerses, comes up and dries himself. They bring him the golden garments. He puts them on and washes his hands and feet from a golden jug (Yoma 3:4; 4:5). Only the sheet and those who hold it can be seen.',
      [K(1, 'behind the sheet', 'kohen_gadol'), K(4, 'holding the sheet and the garments')], ['Yoma 3:2–4', 'Yoma 4:5', 'Yoma 31a', 'Rambam AYK 2:2–3'], [], 2,
      { name: 'The High Priest immerses', en: 'Five times today the High Priest immerses in water and changes his garments. A linen sheet is held up, so that no one sees.', he: 'חמש פעמים היום טובל הכהן הגדול ומחליף את בגדיו. סדין של בוץ פרוס, כדי שלא יראו אותו.' }],
    ['yk-tamid', -1, 8, 'sunrise', 'slaughter-zone', [207, 347.5, 16], [209.8, 344.2, 16], 330,
      'The High Priest himself offers the morning lamb', 'הביאו לו את התמיד, קרצו, ומירק אחר שחיטה על ידו',
      'All in gold, he makes the first cut, another finishes for him, and he himself receives the blood and throws it on the altar.',
      'On every other day thirteen kohanim share the morning service by lot. On this day it is all done by one man, the High Priest (Yoma 3:4; Rambam AYK 1:2). "They brought him the tamid. He cut, and another completed the slaughter for him. He received the blood and threw it" (Yoma 3:4).\n\nHe wears the eight golden garments: tunic, breeches, mitre and belt, and the robe with bells, the ephod, the breastplate and the golden plate (Yoma 7:5).',
      [K(1, null, 'kohen_gadol'), K(1, 'the segan at his side', 'segan'), K(3, 'holding the lamb, and the one who finishes')], ['Yoma 3:4', 'Yoma 7:5', 'Rambam AYK 1:2', 'Rambam AYK 4:1'], ['bells'], 3,
      { name: 'The High Priest offers the morning lamb', en: 'On other days many priests share the work. Today one man does it all: the High Priest, dressed in gold, with small bells on the hem of his robe.', he: 'בכל יום מתחלקים בעבודה כהנים רבים. היום עושה הכול אדם אחד, הכהן הגדול, בבגדי זהב ופעמונים בשולי מעילו.' }],
    ['yk-incense-morning', 8, 20, 'sunrise', 'heichal', [133.5, 330.5, 22], [146, 337.5, 22], 245,
      'He goes in to burn the morning incense and tend the lamps', 'נכנס להקטיר קטורת של שחר ולהיטיב את הנרות',
      'The High Priest goes into the Sanctuary in his golden garments. The bells of his robe are heard as he goes.',
      '"He went in to burn the morning incense and to trim the lamps, and to offer the head and the limbs, the griddle cakes and the wine" (Yoma 3:4). "Its sound shall be heard when he comes into the holy place before the Lord" (Shemot 28:35).\n\nThis is the everyday incense on the golden altar. The incense of the day itself comes later, further in.',
      [K(1, null, 'kohen_gadol')], ['Yoma 3:4', 'Shemot 28:35', 'Rambam AYK 4:1'], ['bells'], 2, { name: 'Morning incense in golden garments' }],
    ['yk-tamid-altar', 28, 44, 'sunrise', 'kevesh', [217, 292, 20.6], [240, 284, 16], 285,
      'The limbs and the flour cakes on the altar', 'הקריב את הראש ואת האיברים ואת החביתין',
      'The High Priest walks up the middle of the ramp, slowly, with the parts of the morning offering, and lays them on the great fire.',
      'On other days the kohanim go up on the east side of the ramp and come down on the west. Today the High Priest goes up in the middle and comes down in the middle, in his honour (Yoma 4:5; Rambam AYK 2:5). On this day there are four fires on the altar and not three, to honour and crown it (Yoma 4:6; Rambam AYK 2:5).',
      [K(1, null, 'kohen_gadol'), K(1, 'at his side', 'segan'), K(4, 'handing him the parts')], ['Yoma 3:4', 'Yoma 4:5–6', 'Rambam AYK 2:5', 'Rambam AYK 4:1'], ['bells'], 2, { name: 'The High Priest goes up to the altar' }],
    ['yk-musaf', 63.5, 110, 'sunrise', 'slaughter-zone', [219, 359.5, 16], V.rings, 268,
      'The bull and the seven lambs of the day\'s musaf', 'פר העולה ושבעת כבשים',
      'Still in gold, the High Priest offers a bull and seven lambs, the first part of the musaf.',
      'The Torah gives Yom Kippur a musaf of its own: a bull, a ram, seven lambs and a goat (Bamidbar 29:7–11). The Sages dispute when in the day it was offered (Yoma 7:3). The Rambam puts the bull and the seven lambs right after the morning tamid, and the goat and the rams later in the day (Rambam AYK 4:1–2).\n\nFifteen animals are offered this day in all: two tamidim, a bull, two rams and seven lambs as burnt offerings, and three for atonement: a goat offered outside and eaten in the evening, and the bull and the goat whose blood is brought inside (Rambam AYK 1:1).',
      [K(1, null, 'kohen_gadol'), K(6, 'holding, flaying and handing him the vessels')], ['Bamidbar 29:7–11', 'Yoma 7:3', 'Rambam AYK 1:1', 'Rambam AYK 4:1–2'], ['sheep', 'bells'], 2, { name: 'The offerings of Yom Kippur' }],
    ['yk-immersion-2', 110, 120, 'sunrise', 'parvah', [130, 269, 35.4], [131, 292, 16], 180,
      'From gold to white: the second immersion', 'טבילה שנייה, ובגדי לבן',
      'On the roof of the Parvah chamber the sheet is spread again. He goes in dressed in gold and comes out in plain white linen.',
      '"They brought him to the house of Parvah, and it was on holy ground. They spread a sheet of fine linen between him and the people. He washed his hands and feet and undressed, went down and immersed, came up and dried himself. They brought him white garments, he put them on and washed his hands and feet" (Yoma 3:6). In the morning he wore linen of Pelusium worth twelve maneh, and in the afternoon linen of India worth eight hundred zuz (Yoma 3:7).\n\nFor the service inside he may not wear gold, because "an accuser cannot become a defender": the gold recalls the calf (Rosh Hashana 26a). Only the sheet on the roof can be seen from the court.',
      [K(1, 'behind the sheet', 'kohen_gadol_white'), K(4, 'holding the sheet and the garments')], ['Yoma 3:3', 'Yoma 3:6–7', 'Rosh Hashana 26a', 'Rambam AYK 2:3'], [], 2, { name: 'He changes from gold to white', en: 'He puts off the gold and puts on simple white linen. For the holiest service of the year no one should come in splendour.', he: 'הוא פושט את בגדי הזהב ולובש בגדי בד לבנים ופשוטים. לעבודה הקדושה ביותר אין נכנסים בהדר של זהב.' }],
    ['yk-confession-1', 122, 128, 'sunrise', 'bein-haulam-lamizbeach', [189, 345, 16], [197.5, 351.5, 16], 232,
      'He lays his hands on his bull and confesses', 'סומך שתי ידיו עליו ומתוודה',
      'Between the porch and the altar stands his bull. He leans both hands on it and confesses his own sins. When the people hear the Name they fall on their faces.',
      'The bull stands between the Ulam and the altar, its head to the south and its face to the west. The High Priest stands in the east with his face to the west, lays his two hands on it and confesses: "Please, HaShem, I have done wrong, I have rebelled, I have sinned before You, I and my house. Please, HaShem, forgive" (Yoma 3:8).\n\nTen times on this day he says the Name as it is written (Yoma 39b). "The kohanim and the people standing in the court, when they heard the Name come from the mouth of the High Priest, would kneel and bow and fall on their faces, and say: Blessed is the name of the glory of His kingdom for ever" (Yoma 6:2; Rambam AYK 2:6–7). The model never sounds the Name.',
      [K(1, null, 'kohen_gadol_white'), K(1, null, 'segan'), K(3, 'holding the bull'), K(50, 'the people, bowing', 'israelite')], ['Yoma 3:8', 'Yoma 6:2', 'Yoma 39b', 'Rambam AYK 2:6–7', 'Rambam AYK 4:1'], ['crowd-prostrate'], 3, { name: 'The first confession', en: 'The High Priest lays his hands on the bull and tells God his own mistakes and those of his family. Whoever asks pardon for others must begin with himself.', he: 'הכהן הגדול סומך ידיו על הפר ומתוודה על עצמו ועל ביתו. מי שמבקש כפרה על אחרים מתחיל בעצמו.' }],
    ['yk-lots', 129, 138, 'sunrise', 'ezrat-kohanim', [238.5, 345, 16], [240.5, 334, 16], 345,
      'Two lots, two goats', 'טרף בקלפי והעלה שני גורלות',
      'North of the altar stand two goats that look alike. He puts both hands into the box and draws two golden lots: one "For the Lord", one "For Azazel".',
      'He comes to the east of the court, to the north of the altar, the segan at his right and the head of the father\'s house at his left. Two goats are there, and a box with two lots. They had been of boxwood, and Ben Gamla made them of gold, and he was remembered for praise (Yoma 3:9).\n\nHe shakes the box and draws both lots at once. If the one for God comes up in his right hand, the segan says: "My lord High Priest, lift up your right hand!" He puts the lots on the two goats and says, "For the Lord, a chatat!" and they answer: "Blessed is the name of the glory of His kingdom for ever" (Yoma 4:1). He ties a strip of red wool on the head of the goat that is to be sent away and stands it facing the gate it will leave by, and another on the goat that is to be slaughtered, at its neck (Yoma 4:2). In the forty years of Shimon HaTzaddik the lot for God always came up in the right hand (Yoma 39a).',
      [K(1, null, 'kohen_gadol_white'), K(1, 'at his right', 'segan'), K(1, 'the head of the father\'s house, at his left'), K(2, 'holding the goats'), K(40, 'the people', 'israelite')], ['Vayikra 16:7–8', 'Yoma 3:9', 'Yoma 4:1–2', 'Yoma 39a', 'Rambam AYK 3:1–4'], ['sheep'], 3, { name: 'The lots of the two goats', en: 'Two goats stand side by side, alike in every way. He draws two golden lots from a box: one goat will be offered, the other sent away into the wilderness.', he: 'שני שעירים עומדים זה לצד זה, שווים בכול. הוא מעלה מן הקלפי שני גורלות של זהב: האחד יוקרב, והשני יישלח למדבר.' }],
    ['yk-confession-2', 139, 146, 'sunrise', 'bein-haulam-lamizbeach', [189, 345, 16], [197.5, 351.5, 16], 232,
      'The second confession, for all the sons of Aharon', 'וידוי שני: ובני אהרן עם קדושך',
      'He comes to his bull a second time and confesses for himself and for all the kohanim. Then he slaughters it and gives the blood to one who stirs it.',
      'He lays his hands on it again and confesses: "I and my house and the sons of Aharon, Your holy people" (Yoma 4:2). Then he slaughters it and receives its blood in a bowl. He gives it to one who stirs it on the fourth step outside the Heichal, so that it will not thicken while he is busy with the incense (Yoma 4:3; Rambam AYK 4:1).',
      [K(1, null, 'kohen_gadol_white'), K(1, null, 'segan'), K(3, 'holding the bull, and the one who stirs the blood'), K(50, 'the people, bowing', 'israelite')], ['Yoma 4:2–3', 'Rambam AYK 4:1'], ['crowd-prostrate'], 2, { name: 'The second confession' }],
    ['yk-coals', 146, 151, 'sunrise', 'mizbeach', [217, 310, 25], [217, 303, 23.7], 0,
      'A golden pan of coals from the altar', 'נטל מחתת זהב וחתה מן המעוכלות הפנימיות',
      'He takes a pan of red gold with a long handle, goes up to the altar and fills it with glowing coals from the inner fire.',
      'On other days one scoops with a silver pan and empties it into a gold one. Today he scoops with gold and goes in with the same pan, to spare him effort (Yoma 4:4). Every other day it was heavy, and today it is light. Every other day its handle was short, and today it is long, so that his arm can help. Its gold is red (Yoma 4:4).\n\nThen they bring out the ladle and the pan of incense, ground very fine: "fine of the finest" (Yoma 4:4). He fills both his hands with it and puts it in the ladle, the large by the measure of his hand and the small by the measure of his (Yoma 5:1). It is one of the hardest services in the Mikdash (Yoma 47b).',
      [K(1, null, 'kohen_gadol_white'), K(2, 'bringing out the ladle and the pan of incense')], ['Vayikra 16:12', 'Yoma 4:3–5', 'Yoma 5:1', 'Yoma 47b', 'Rambam AYK 2:5', 'Rambam AYK 4:1'], [], 2, { name: 'Coals in a golden pan' }],
    ['yk-incense-inside', 151, 160, 'sunrise', 'kodesh-hakodashim', [100, 330.5, 22], [112.5, 324, 22], 297,
      'Into the Holy of Holies with the incense', 'צבר את הקטורת על גבי גחלים, ונתמלא כל הבית כולו עשן',
      'Once a year, one man goes in. He sets the pan of coals on the Foundation Stone and heaps the incense on it, and the whole room fills with smoke.',
      'He takes the pan in his right hand and the ladle in his left, and walks through the Heichal until he comes between the two curtains that part the Holy from the Holy of Holies, an amah between them. The outer one is hooked back on the south side and the inner one on the north, and he walks between them until he reaches the north (Yoma 5:1).\n\n"From the time the ark was taken away there was a stone there from the days of the first prophets, and it was called Shetiyah, three fingers high above the ground, and on it he would set the pan. He heaped the incense on the coals, and the whole house was filled with smoke. He came out by the way he went in, and prayed a short prayer in the outer house, and did not make it long, so as not to frighten Israel" (Yoma 5:2–3). He walks out backwards, little by little, his face to the holy place (Rambam AYK 4:1; Yoma 53a). His prayer is for rain, and that the people should not need one another for bread (Yoma 53b).\n\n"No man shall be in the tent of meeting when he comes in to atone" (Vayikra 16:17). No one stood where you are standing: the view is given so that the place can be understood.',
      [K(1, null, 'kohen_gadol_white')], ['Vayikra 16:12–17', 'Yoma 5:1–3', 'Yoma 53a–b', 'Rambam AYK 4:1'], [], 3, { name: 'In the Holy of Holies', en: 'This is the holiest moment of the year, in the holiest place. One man, alone, puts incense on glowing coals, and the room fills with sweet smoke. Then he says a short prayer for all Israel.', he: 'זה הרגע הקדוש בשנה במקום הקדוש ביותר. אדם אחד לבדו נותן קטורת על הגחלים, והבית מתמלא עשן. אחר כך הוא מתפלל תפילה קצרה על כל ישראל.' }],
    ['yk-bull-blood', 160, 164, 'sunrise', 'kodesh-hakodashim', [101, 330.5, 22], [112.5, 324, 22], 297,
      '"One, one and one, one and two": the bull\'s blood', 'אחת, אחת ואחת, אחת ושתים',
      'He goes in a second time with the blood of his bull and sprinkles it before the place of the ark, once upward and seven times downward, counting aloud.',
      'He takes the blood from the one who stirs it and goes in to where he went in, and stands where he stood. He sprinkles once upward and seven times downward, not aiming at up or down but like one who swings a whip. And so he would count: "One. One and one. One and two. One and three. One and four. One and five. One and six. One and seven" (Yoma 5:3). He comes out and sets the bowl on the golden stand in the Heichal.',
      [K(1, null, 'kohen_gadol_white')], ['Vayikra 16:14', 'Yoma 5:3', 'Rambam AYK 3:5', 'Rambam AYK 4:1'], [], 2, { name: 'Counting: one, one and one' }],
    ['yk-goat-slaughter', 164, 167, 'sunrise', 'slaughter-zone', [219, 345.5, 16], [209.8, 344.2, 16], 60,
      'The goat for the Lord', 'שחט את שעיר החטאת',
      'They bring him the goat on which the lot "For the Lord" fell. He slaughters it and receives its blood.',
      '"They brought him the goat. He slaughtered it and received its blood in a bowl, went in to where he had gone in, stood where he had stood, and sprinkled from it once upward and seven times downward" (Yoma 5:4). It is the people\'s goat, whose blood atones for impurity in the Mikdash and its holy things (Shevuot 1:2).',
      [K(1, null, 'kohen_gadol_white'), K(2, 'holding it')], ['Vayikra 16:15', 'Yoma 5:4', 'Shevuot 1:2', 'Rambam AYK 4:1'], [], 1, { name: 'The goat that is offered' }],
    ['yk-blood-inside', 167, 179, 'sunrise', 'heichal', [134.5, 330.5, 22], [142.5, 335.5, 22], 240,
      'The curtain and the golden altar', 'הזיה כנגד הפרוכת ועל מזבח הזהב',
      'He sprinkles before the ark\'s place, then toward the curtain, and then puts the blood on the horns of the golden altar and walks round it.',
      'After the goat\'s blood within, he sprinkles toward the curtain from the bull and then from the goat, each once upward and seven times downward. He pours the bull\'s blood into the goat\'s and mixes them (Yoma 5:4). He goes out to the altar that is before the Lord, the golden altar, and begins at the north-east horn, then the north-west, the south-west, the south-east (Yoma 5:5). He sprinkles on its clean top seven times, and pours what is left on the western base of the outer altar (Yoma 5:6).\n\nForty-three sprinklings in all: eight and eight within, eight and eight at the curtain, four on the horns and seven on top (Rambam AYK 3:5).',
      [K(1, null, 'kohen_gadol_white')], ['Vayikra 16:16–19', 'Yoma 5:4–6', 'Rambam AYK 3:5', 'Rambam AYK 4:1'], [], 2, { name: 'Before the curtain' }],
    ['yk-scapegoat', 180, 187, 'sunrise', 'ezrat-kohanim', [238.5, 345, 16], [240.5, 334, 16], 345,
      'The confession over the goat, and all fall on their faces', 'היו כורעים ומשתחווים ונופלים על פניהם',
      'He lays his hands on the goat that will be sent away and confesses the sins of all Israel. When the Name is heard, the whole court falls on its face.',
      '"He comes to the goat that is to be sent away, lays his two hands on it and confesses. And so he would say: Please, HaShem, Your people the house of Israel have done wrong, have rebelled, have sinned before You … as it is written in the Torah of Moshe Your servant: for on this day He will atone for you, to purify you" (Yoma 6:2, on Vayikra 16:30). The court is so full that they stand pressed together, and yet when they bow there is room for each (Avot 5:5).\n\nHe hands the goat to the man who is to lead it. Everyone is fit to lead it, but the kohanim made it a custom not to let an Israelite do so (Yoma 6:3).',
      [K(1, null, 'kohen_gadol_white'), K(1, null, 'segan'), K(1, 'who will lead the goat'), K(60, 'the people, falling on their faces', 'israelite')], ['Vayikra 16:20–22', 'Yoma 6:2–3', 'Avot 5:5', 'Rambam AYK 3:7', 'Rambam AYK 4:2'], ['crowd-prostrate'], 3, { name: 'The confession for all Israel', en: 'He lays his hands on the goat and confesses for the whole people. When they hear God’s Name, everyone in the court falls to the ground and says, “Blessed is His name for ever.”', he: 'הוא סומך את ידיו על השעיר ומתוודה על כל ישראל. כשהעם שומע את השם, כולם כורעים ונופלים על פניהם ואומרים: ״ברוך שם כבוד מלכותו לעולם ועד״.' }],
    ['yk-goat-way', 187, 194, 'sunrise', 'har-habayit', [455, 331, 0], [440, 312, 0], 45,
      'The goat is led away to the wilderness', 'כבש עשו לו, ומסרו למי שמוליכו',
      'A man leads the goat out by its own ramp, over the heads of the crowd, and east toward the desert. The great men of Jerusalem walk with him as far as the first booth.',
      'They made a ramp for it, because of some who used to pull its hair and say, "Take it and go, take it and go!" (Yoma 6:4). Where this ramp stood is not recorded. The model shows it running east across the Mount.\n\nFrom Jerusalem to the cliff are ninety ris, about twelve mil, with ten booths on the way. At every booth they say to him: "Here is food and here is water", though no one ever needed it (Yoma 6:4–5; 67a). The great men of Jerusalem walk with him to the first booth. At the cliff he divides the red wool, ties half to the rock and half between its horns, and pushes it backward (Yoma 6:6). The road and the cliff are out of sight from here, and are not shown.',
      [K(1, 'leading the goat'), K(6, 'great men of Jerusalem', 'elder'), K(30, 'the crowd below', 'israelite')], ['Yoma 6:3–6', 'Yoma 66b–67a', 'Rambam AYK 3:7'], ['footsteps'], 3, { name: 'The goat goes out to the desert', en: 'A priest leads the goat away on a special raised path, so that nobody in the crowd can pull at it. It carries the people’s sins far away, into the desert.', he: 'כהן מוליך את השעיר בכבש מיוחד שנעשה לו, כדי שאיש בקהל לא יתלוש משערו. הוא נושא את עוונות העם הרחק אל המדבר.' }],
    ['yk-emurim', 191, 203, 'sunrise', 'bein-haulam-lamizbeach', [190.5, 350, 16], [199.5, 357, 16], 228,
      'The parts for the altar are set aside in a dish', 'קרען והוציא את אימוריהן, נתנן במגיס',
      'He comes to the bull and the goat whose blood was brought inside, opens them and lays the parts for the altar in a bowl.',
      '"He came to the bull and the goat that are to be burned, tore them open and took out their inner parts, put them in a dish and burned them on the altar" (Yoma 6:7). The Rambam has him set them in a vessel now, and burn them later with his own ram and the people\'s, when he is dressed in gold again (Rambam AYK 3:7, 4:2).',
      [K(1, null, 'kohen_gadol_white'), K(3, 'helping him')], ['Vayikra 16:25', 'Yoma 6:7', 'Rambam AYK 3:7', 'Rambam AYK 4:2'], [], 1, { name: 'Setting aside the parts for the altar' }],
    ['yk-bodies-out', 204, 208, 'sunrise', 'bein-haulam-lamizbeach', [183, 386, 16], [194, 391, 16], 246,
      'Four men carry the bull and the goat out on poles', 'קלען במקלעות והוציאן לבית השרפה',
      'The rest of the bull and the goat is tied across two poles and carried out of the court, to be burned outside the city.',
      '"He tied them across poles and sent them out to the place of burning" (Yoma 6:7). They are not flayed but cut up in their hides (Rambam AYK 3:7). They were carried by four men on two poles. When the first pair had gone out of the wall of the court and the second had not, the first already made their garments impure and the second did not (Zevachim 12:6; Yoma 6:7).\n\nThey were burned outside the three camps: to the north of Jerusalem, or, as Rabbi Yosei HaGelili says, at the place of the ashes (Zevachim 12:5; 106a). So the model shows them going out by the north. The burning itself is out of sight from here.',
      [K(4, 'two poles between them (Zevachim 12:6)')], ['Vayikra 16:27', 'Yoma 6:7', 'Zevachim 12:5–6', 'Zevachim 106a', 'Rambam AYK 3:7'], [], 2, { name: 'Carried out on poles' }],
    ['yk-signal', 218, 256, 'sunrise', 'har-habayit', [470, 336, 0], [462, 336, 0], 85,
      'Waiting for the signal from the desert', 'דרכיות היו עושין, ומניפין בסודרין',
      'Everyone waits. On high places along the desert road stand watchmen, and when the goat reaches the wilderness they wave cloths, one to the next, all the way to Jerusalem.',
      '"They said to the High Priest: The goat has reached the wilderness. And how did they know? They made lookouts and waved cloths, and so they knew" (Yoma 6:8). Rabbi Yehudah asks: did they not have a greater sign? From Jerusalem to the edge of the wilderness is three mil; they walk a mil, return a mil, and wait the time of a mil. Rabbi Yishmael says: a strip of red wool was tied to the door of the Heichal, and when the goat reached the wilderness it turned white, as it says, "If your sins are like scarlet, they shall be white as snow" (Yoma 6:8; Yeshayahu 1:18).\n\nIn the last forty years of the House it no longer turned white (Yoma 39b).',
      [K(2, 'watching for the cloths', 'levi'), K(24, 'the people waiting', 'israelite')], ['Yoma 6:8', 'Yoma 39b', 'Yoma 67a', 'Yeshayahu 1:18', 'Rambam AYK 3:7'], [], 2, { name: 'Waiting for news from the desert', en: 'Watchmen stand on the hills and wave cloths to one another. That is how the news comes back: the goat has reached the desert.', he: 'צופים עומדים על הגבהות ומניפים סודרים זה לזה. כך מגיעה הבשורה: הגיע השעיר למדבר.' }],
    ['yk-reading', 260, 288, 'sunrise', 'ezrat-nashim', [300, 330.5, 6], [322, 330.5, 6], 270,
      'The High Priest reads to the people', 'בא לו כהן גדול לקרות',
      'In the women\'s court the scroll passes from hand to hand up to the High Priest. He stands and reads, and says the last part by heart.',
      'The attendant of the assembly takes a Torah scroll and gives it to the head of the assembly, he to the segan, and the segan to the High Priest. He stands, receives it and reads standing: "After the death" (Vayikra 16) and "But on the tenth" (Vayikra 23:26–32). Then he rolls up the scroll, holds it to his heart and says: "More than what I have read before you is written here." "And on the tenth", in the book of Bamidbar, he says by heart. He says eight blessings: for the Torah, for the service, for thanks, for the pardon of sin, for the Mikdash, for Israel, for the kohanim, and for the rest of prayer (Yoma 7:1).\n\nHe may read in white linen or in a white robe of his own (Yoma 7:1). It is read in Ezrat Nashim (Rambam AYK 3:8, 3:10). "Whoever sees the High Priest reading does not see the bull and the goat being burned, not because he is not allowed but because the way is far, and both are done together" (Yoma 7:2).',
      [K(1, null, 'kohen_gadol_white'), K(1, null, 'segan'), K(2, 'the attendant and the head of the assembly', 'elder'), K(50, 'the people', 'israelite'), K(20, 'staging', 'woman')], ['Yoma 7:1–2', 'Yoma 68b–70a', 'Rambam AYK 3:8–11'], [], 3, { name: 'The High Priest reads from the Torah', en: 'The scroll is passed from one honoured hand to the next until it reaches the High Priest. He reads aloud to the people about this day, and blesses them.', he: 'ספר התורה עובר מיד ליד עד הכהן הגדול. הוא קורא לפני העם את פרשת היום ומברך שמונה ברכות.' }],
    ['yk-immersion-3', 290, 300, 'sunrise', 'parvah', [130, 269, 35.4], [131, 292, 16], 180,
      'Back to the golden garments', 'טבילה שלישית, ובגדי זהב',
      'The sheet is spread once more on the roof. White linen goes in, and gold comes out.',
      '"He washed his hands and feet, undressed, went down and immersed, came up and dried himself. They brought him golden garments and he put them on and washed his hands and feet" (Yoma 7:3). It is the third of the day\'s five immersions (Rambam AYK 2:2).',
      [K(1, 'behind the sheet', 'kohen_gadol'), K(4, 'holding the sheet and the garments')], ['Yoma 7:3', 'Rambam AYK 2:2–3', 'Rambam AYK 4:2'], [], 1, { name: 'He dresses in gold again' }],
    ['yk-rams', 302, 334, 'sunrise', 'slaughter-zone', [219, 359.5, 16], V.rings, 268,
      'His ram and the people\'s ram', 'אילו ואיל העם',
      'In gold again, he offers the goat of the musaf, his own ram and the ram of the people.',
      '"He went out and did his ram and the ram of the people" (Yoma 7:3). In the Rambam\'s order the goat that is done outside, part of the musaf, comes first, then the two rams, then the parts of the bull and the goat, and then the afternoon tamid (Rambam AYK 4:2). The people\'s ram of Vayikra 16:5 and the ram of the musaf are one and the same, as Rabbi says (Yoma 70b; Rambam AYK 1:1).',
      [K(1, null, 'kohen_gadol'), K(5, 'holding, flaying and handing him the vessels')], ['Vayikra 16:24', 'Yoma 7:3', 'Yoma 70b', 'Rambam AYK 1:1', 'Rambam AYK 4:2'], ['bells'], 2, { name: 'The two rams' }],
  ].map(([id, a, b, from, zone, pos, at, heading, en, he, summary, description, participants, sources, sounds, importance, plain]) => ({
    id, occasion: 'yom-kippur', dayTypes: ALL, title: { en, he },
    when: from === 'alot' ? W(alot(a), alot(b)) : W(sunrise(a), sunrise(b)),
    timing: { confidence: 'ordering', note: 'The order is the Mishnah\'s (Yoma 3–7), with the Rambam\'s for the musaf (AYK 4:1–2). The minutes are reconstruction.' },
    zone, pos, view: { at, heading }, summary, description, participants, sources, sounds, choreo: 'yom-kippur', importance, layer: 'ritual', plain,
  })),
  ...[
    ['yk-rams-altar', 'd5.8', 'd6.2', 'kevesh', [217, 292, 20.6], [240, 284, 16], 285, 'The rams and the inner parts go up to the fire', 'הקטיר את האיברים ואת אימורי פר ושעיר',
      'Again and again the High Priest goes up the middle of the ramp, with the limbs of the rams and the dish that was set aside.',
      'The limbs of the two rams go up, and then the inner parts of the bull and the goat (Rambam AYK 4:2). All of it is the work of one man, who has not eaten since yesterday and has not slept.\n\nIt is close to the hour of the afternoon offering, and that too is his.',
      [K(1, null, 'kohen_gadol'), K(1, null, 'segan'), K(6, 'handing him the parts')], ['Yoma 7:3', 'Rambam AYK 4:2'], ['bells'], 2, { name: 'The rams go up on the altar' }],
    ['yk-tamid-afternoon', 'd8.5', 'd9.05', 'slaughter-zone', [221, 347.5, 16], [217.8, 344.2, 16], 40, 'The afternoon lamb, by the High Priest', 'תמיד של בין הערביים בכהן גדול',
      'The second lamb of the day. As in the morning, it is his from beginning to end.',
      'The last of the day\'s burnt offerings is the afternoon tamid, offered in golden garments (Rambam AYK 4:2; Yoma 7:3–4). It is slaughtered on the second ring at the north-east (Tamid 4:1).',
      [K(1, null, 'kohen_gadol'), K(1, null, 'segan'), K(3, 'holding the lamb')], ['Yoma 7:3–4', 'Tamid 4:1', 'Rambam AYK 4:2'], ['bells', 'sheep'], 2, { name: 'The afternoon lamb' }],
    ['yk-immersion-4', 'd9.08', 'd9.2', 'parvah', [130, 269, 35.4], [131, 292, 16], 180, 'Into white once more', 'טבילה רביעית, ובגדי לבן',
      'A fourth time the sheet is spread. He puts on white linen, for he has left something inside.',
      '"He washed his hands and feet, undressed, went down and immersed, came up and dried himself. They brought him white garments, he put them on and washed his hands and feet, and went in to bring out the ladle and the pan" (Yoma 7:4).',
      [K(1, 'behind the sheet', 'kohen_gadol_white'), K(4, 'holding the sheet and the garments')], ['Yoma 7:4', 'Rambam AYK 2:2', 'Rambam AYK 4:2'], [], 1, { name: 'White garments again' }],
    ['yk-pan-out', 'd9.22', 'd9.32', 'kodesh-hakodashim', [100, 330.5, 22], [112.5, 324, 22], 297, 'He brings out the ladle and the pan', 'נכנס להוציא את הכף ואת המחתה',
      'For the last time this year he goes into the Holy of Holies, to bring out the pan and the ladle that he left there in the morning.',
      'He goes in to bring out the ladle and the pan (Yoma 7:4). Four times this day he enters: with the incense, with the bull\'s blood, with the goat\'s, and now (Rambam Biat HaMikdash 2:3). After this no one will go in until next year.',
      [K(1, null, 'kohen_gadol_white')], ['Yoma 7:4', 'Kelim 1:9', 'Rambam Biat HaMikdash 2:3', 'Rambam AYK 4:2'], [], 2, { name: 'The last time inside' }],
    ['yk-immersion-5', 'd9.35', 'd9.45', 'parvah', [130, 269, 35.4], [131, 292, 16], 180, 'The fifth immersion', 'טבילה חמישית, ובגדי זהב',
      'The last of the five immersions. For the end of the day he puts on gold.',
      '"He washed his hands and feet, undressed, went down and immersed, came up and dried himself. They brought him golden garments" (Yoma 7:4). The white garments he took off are put away and never worn again: "and he shall leave them there" (Vayikra 16:23; Yoma 12b).',
      [K(1, 'behind the sheet', 'kohen_gadol'), K(4, 'holding the sheet and the garments')], ['Vayikra 16:23', 'Yoma 7:4', 'Yoma 12b', 'Rambam AYK 2:2'], [], 1, { name: 'Gold for the end of the day' }],
    ['yk-incense-afternoon', 'd9.48', 'd9.68', 'heichal', [133.5, 330.5, 22], [146, 337.5, 22], 245, 'The afternoon incense and the lamps', 'קטורת של בין הערביים, והדלקת הנרות',
      'He burns the afternoon incense and lights the seven lamps of the Menorah. The day\'s service is complete.',
      '"He went in to burn the afternoon incense and to light the lamps" (Yoma 7:4). Ten times this day he has washed his hands and feet from a golden jug, and five times immersed (Yoma 3:3, 4:5).',
      [K(1, null, 'kohen_gadol')], ['Yoma 7:4', 'Rambam AYK 4:2'], ['bells'], 3, { name: 'He lights the Menorah', en: 'As the fast nears its end he burns the incense once more and lights the seven lamps. His service is done.', he: 'לקראת סוף הצום הוא מקטיר את הקטורת ומדליק את שבעת הנרות. עבודתו נשלמה.' }],
  ].map(([id, a, b, zone, pos, at, heading, en, he, summary, description, participants, sources, sounds, importance, plain]) => ({
    id, occasion: 'yom-kippur', dayTypes: ALL, title: { en, he }, when: W(dayH(+a.slice(1)), dayH(+b.slice(1))),
    timing: { confidence: 'ordering', note: 'The order is the Mishnah\'s (Yoma 7:3–4) with the Rambam\'s (AYK 4:2). The minutes are reconstruction.' },
    zone, pos, view: { at, heading }, summary, description, participants, sources, sounds, choreo: 'yom-kippur', importance, layer: 'ritual', plain,
  })),
  {
    id: 'yk-people', occasion: 'yom-kippur', dayTypes: ALL,
    title: { en: 'All day the people stand in the court', he: 'והכהנים והעם העומדים בעזרה' },
    when: W(sunrise(0), sunset(-4)),
    timing: { confidence: 'ordering', note: 'They are in the court from before cockcrow (Yoma 1:8) and at each confession (Yoma 6:2). That the same people stood there the whole day is reconstruction.' },
    zone: 'ezrat-yisrael', pos: [250, 360, 13.5], view: { at: [240, 352, 16], heading: 110 },
    summary: 'Kohanim and Israelites, fasting and barefoot, fill the court from before dawn until evening. They watch one man at work, wait for him, and pray.',
    description: 'The kohanim and the people stand in the court through the day. Ten times they hear the Name from the mouth of the High Priest, and each time they kneel and bow and fall on their faces (Yoma 6:2; 39b). "They stood pressed together and bowed with space between them" was one of the ten wonders of the House, and no one ever said to his friend: the place is too narrow for me (Avot 5:5; Yoma 21a).\n\nWhen he burns the incense in the Holy of Holies they draw back only from the Heichal (Rambam AYK 4:2), and wait for him to come out. That is why his prayer there was short: "so as not to frighten Israel" (Yoma 5:1).',
    participants: [K(60, 'the staged part of a full court', 'israelite'), K(20, 'kohanim who do not serve today')],
    sources: ['Yoma 1:8', 'Yoma 5:1', 'Yoma 6:2', 'Yoma 21a', 'Yoma 39b', 'Avot 5:5', 'Rambam AYK 4:2'], sounds: [], choreo: 'yom-kippur', importance: 1, layer: 'ritual',
    plain: { name: 'The people stand and wait' },
  },
  {
    id: 'yk-going-home', occasion: 'yom-kippur', dayTypes: ALL,
    title: { en: 'The people walk him home', he: 'ומלווין אותו עד ביתו' },
    when: W(sunset(-12), sunset(14)),
    timing: { confidence: 'ordering', note: 'After the last service he dresses in his own clothes and they walk with him to his house (Yoma 7:4). The minutes are reconstruction.' },
    zone: 'har-habayit', pos: [425, 330.5, 0], view: { at: [440, 318, 0], heading: 290 },
    summary: 'He puts on his own clothes, and the whole people walk with him to his house. He has come out of the holy place in peace.',
    description: '"They brought him his own clothes and he put them on, and they walk with him to his house. And he would make a feast for his friends when he came out of the holy place in peace" (Yoma 7:4). The feast is made after the fast, in his house, and is not shown.\n\nThe Gemara tells of a High Priest whom all the people followed home, until they saw Shemaya and Avtalyon, the two great sages, and went after them instead (Yoma 71b).',
    participants: [K(1, 'in his own white clothes', 'elder'), K(30, 'the people', 'israelite'), K(10, 'staging', 'woman')],
    sources: ['Yoma 7:4', 'Yoma 71b', 'Rambam AYK 4:2'], sounds: ['footsteps'], choreo: 'yom-kippur', importance: 3, layer: 'ritual',
    plain: { name: 'Everyone walks the High Priest home', en: 'He came out in peace. In his own clothes, with the whole city around him, the High Priest walks home. Tonight he will make a feast for his friends.', he: 'הוא יצא בשלום. בבגדיו שלו, וכל העם סביבו, הולך הכהן הגדול לביתו. הערב יעשה סעודה לאוהביו.' },
  },

  // ------------------------------------------------------------------------------------------ Sukkot
  {
    id: 'sukkot-water-gate', occasion: SUKKOT_WATER, dayTypes: WEEKDAYS,
    title: { en: 'The golden flask comes in through the Water Gate', he: 'הגיעו לשער המים: תקעו והריעו ותקעו' },
    when: W(sunrise(80), sunrise(86.5)),
    timing: { confidence: 'ordering', note: 'Filled at the Shiloach and brought for the pouring at the morning tamid (Sukkah 4:9; Rambam TuM 10:6–7). The minutes are reconstruction.' },
    zone: 'azarah', pos: [211, 268, 16], view: { at: [207.5, 274, 16], heading: 165 },
    summary: 'A golden flask with three log of water from the Shiloach spring is carried in through the Water Gate, and three blasts welcome it.',
    description: '"A golden flask that held three log he would fill from the Shiloach. When they reached the Water Gate they blew a long blast, a broken one and a long one" (Sukkah 4:9). The gate has its name from this (Shekalim 6:3; Middot 2:6). The spring lies below the city and is not shown.\n\nFor Shabbat it was filled the day before in a golden barrel that had not been sanctified, and set in a chamber. If it was spilled or uncovered they filled again from the basin (Sukkah 4:10).',
    participants: [K(1, 'with the flask'), K(2, 'trumpets'), K(10, 'the people who came up with it', 'israelite')],
    sources: ['Sukkah 4:9–10', 'Shekalim 6:3', 'Middot 2:6', 'Rambam TuM 10:7–9'], sounds: ['trumpet-tekiah', 'trumpet-teruah', 'footsteps'],
    choreo: 'sukkot', importance: 3, layer: 'ritual',
    plain: { name: 'Water from the spring arrives', en: 'On every other day only wine was poured on the altar. On Sukkot they also bring water, in a golden flask, from the spring below the city. Trumpets greet it at the gate.', he: 'כל השנה מנסכים על המזבח יין. בסוכות מביאים גם מים, בצלוחית של זהב, מן השילוח. החצוצרות מקבלות את פניהם בשער.' },
  },
  {
    id: 'sukkot-water-pouring', occasion: SUKKOT_WATER, dayTypes: ALL,
    title: { en: 'The pouring of the water: "Raise your hand!"', he: 'ניסוך המים: הגבה ידך' },
    when: W(sunrise(87), sunrise(92)),
    timing: { confidence: 'ordering', note: 'With the wine of the morning tamid, at one time (Sukkah 4:9; Rambam TuM 10:6). The minutes are reconstruction.' },
    zone: 'mizbeach', pos: [204.5, 308, 25], view: { at: [198.6, 294, 16], heading: 24 },
    summary: 'The kohen goes up the ramp and turns left to two silver bowls on the corner of the altar. Water runs from one and wine from the other. "Raise your hand!" the people call.',
    description: '"He went up the ramp and turned to his left. Two silver bowls were there", each pierced with a hole like a thin nostril, one wider and one narrower, so that both would empty at the same time. The western one was for water and the eastern for wine (Sukkah 4:9).\n\n"To the one who pours they say: Raise your hand! For once a man poured it over his feet, and all the people pelted him with their etrogim" (Sukkah 4:9). He was a Sadducee, who did not accept the pouring of the water. On that day a corner of the altar was damaged, and they filled it with a lump of salt, so that it would not be seen broken (Sukkah 48b).\n\nWhy water at this time? "Pour out water before Me on the Festival, so that the rains of the year may be blessed for you" (Rosh Hashana 16a).',
    participants: [K(2, 'one with the water and one with the wine'), K(50, 'the people, with lulav and etrog', 'israelite')],
    sources: ['Sukkah 4:9', 'Sukkah 48a–b', 'Rosh Hashana 16a', 'Rambam TuM 10:6–8'], sounds: [],
    choreo: 'sukkot', importance: 3, layer: 'ritual',
    plain: { name: 'Pouring water on the altar', en: 'Water and wine run together from two silver bowls. “Raise your hand!” the people call, so that all can see it is done. It is a prayer for rain.', he: 'מים ויין נשפכים יחד משני ספלי כסף. ״הגבה ידך!״ קורא העם, כדי שיראו כולם. זו תפילה לגשמים.' },
  },
  {
    id: 'sukkot-aravah', occasion: ['sukkot', 'chol-hamoed-sukkot'], dayTypes: WEEKDAYS,
    title: { en: 'Willow branches bend over the altar', he: 'זוקפין אותן בצדי המזבח וראשיהן כפופין' },
    when: W(sunrise(264), sunrise(276)),
    timing: { confidence: 'reconstruction', note: 'Every day of the festival (Sukkah 4:5). The hour is not recorded: it is shown after the musaf.' },
    zone: 'ezrat-kohanim', pos: [235.5, 332, 16], view: { at: [241, 349, 16], heading: 247 },
    summary: 'Tall willow branches from Motza are stood against the altar, their tops bending over it. Three blasts, and the altar is circled once.',
    description: '"There was a place below Jerusalem called Motza. They go down there and gather young willow branches, and come and stand them at the sides of the altar, with their tops bent over the altar. They blew a long blast, a broken one and a long one. Every day they circle the altar once and say: Please, Lord, save us! Please, Lord, give success!" (Sukkah 4:5). Rabbi Yehudah has them say: "I and He, save us!"\n\nThe branches were eleven amot long, so that they bent an amah over the altar (Sukkah 45a). They stood on its base, which runs along the north and the west sides (Middot 3:1), so there the model puts them. Who went round is disputed; the Rambam writes that they circle with the lulav in their hands (Rambam Lulav 7:23). The willow was a law given to Moshe at Sinai (Sukkah 44a).',
    participants: [K(22, 'setting the branches; ten more walk round'), K(2, 'trumpets'), K(40, 'the people, with their lulavim', 'israelite')],
    sources: ['Sukkah 4:5', 'Sukkah 44a', 'Sukkah 45a', 'Rambam Lulav 7:20–23'], sounds: ['trumpet-tekiah', 'trumpet-teruah'],
    choreo: 'sukkot', importance: 3, layer: 'ritual',
    plain: { name: 'Willows around the altar', en: 'Tall willow branches lean over the edge of the altar. The priests walk round it once and call, “Please, Lord, save us!”', he: 'ענפי ערבה גבוהים נזקפים בצדי המזבח וראשיהם כפופים עליו. מקיפים אותו פעם אחת וקוראים: ״אנא ה׳ הושיעה נא!״' },
  },
  {
    id: 'hoshana-circuits', occasion: 'hoshana-rabba', dayTypes: WEEKDAYS,
    title: { en: 'Seven times round the altar', he: 'ואותו היום מקיפין את המזבח שבע פעמים' },
    when: W(sunrise(238), sunrise(262)),
    timing: { confidence: 'reconstruction', note: 'On the seventh day (Sukkah 4:5). The hour is not recorded: it is shown after the musaf.' },
    zone: 'ezrat-kohanim', pos: [235.5, 332, 16], view: { at: [241, 349, 16], heading: 247 },
    summary: 'On the seventh day of Sukkot they go round the altar seven times with the willows standing over it. As they leave they say: "Beauty to you, altar!"',
    description: '"And on that day they circle the altar seven times. When they leave, what do they say? Beauty to you, altar! Beauty to you, altar! Rabbi Eliezer says: To God and to you, altar!" (Sukkah 4:5). Rabbi Acha says: a remembrance of Yericho, which was circled seven times (Yerushalmi Sukkah 4:3).\n\nAs soon as it is over the children let go of their lulavim and eat their etrogim (Sukkah 4:7).',
    participants: [K(10, 'walking round'), K(2, 'trumpets'), K(50, 'the people, with their lulavim', 'israelite'), K(6, 'with etrogim', 'child')],
    sources: ['Sukkah 4:5–7', 'Yerushalmi Sukkah 4:3', 'Rambam Lulav 7:22–23'], sounds: ['trumpet-tekiah', 'trumpet-teruah'],
    choreo: 'sukkot', importance: 3, layer: 'ritual',
    plain: { name: 'Seven times around the altar', en: 'On the last day of Sukkot they walk around the altar seven times, and take leave of it with the words, “Beauty to you, altar!” Then the children eat their etrogim.', he: 'ביום השביעי של סוכות מקיפים את המזבח שבע פעמים ונפרדים ממנו במילים: ״יופי לך, מזבח!״ אחר כך אוכלים התינוקות את אתרוגיהם.' },
  },
  {
    id: 'sbh-lighting', occasion: 'sbh-evening', dayTypes: ALL,
    title: { en: 'Four golden lampstands, tall as towers', he: 'מנורות של זהב היו שם' },
    when: W(tzeit(8), tzeit(24)),
    timing: { confidence: 'ordering', note: 'At the end of the first festival day they went down to Ezrat Nashim (Sukkah 5:2); on the other days the joy begins after the afternoon tamid (Rambam Lulav 8:12). The minutes are reconstruction.' },
    zone: 'ezrat-nashim', pos: [340, 312, 6], view: { at: [308, 330.5, 6], heading: 100 },
    summary: 'Young kohanim climb ladders with jars of oil to golden bowls high above the court. When the wicks catch, there is no courtyard in Jerusalem that is not lit.',
    description: '"There were golden lampstands there, and four golden bowls at their tops, and four ladders to each. Four boys from the young kohanim held jars of oil of a hundred and twenty log and poured into each bowl. From the worn trousers of the kohanim and their belts they tore wicks, and with them they lit. And there was no courtyard in Jerusalem that was not lit by the light of the House of the Drawing" (Sukkah 5:2–3).\n\nA lampstand was fifty amot high (Sukkah 52b). A woman could pick over wheat by its light (Sukkah 53a). How many lampstands there were is not said. The model shows four, one in each quarter of the court. For these nights balconies were set round the court, the women above and the men below, so that they would not come to light-headedness (Sukkah 51b).',
    participants: [K(16, 'young kohanim, one to a ladder'), K(4, 'rolling wicks, one with a torch'), K(40, 'staging', 'israelite'), K(20, 'on the balconies above', 'woman')],
    sources: ['Sukkah 5:2–3', 'Sukkah 51b–53a', 'Rambam Lulav 8:12', 'Rambam BhB 5:9'], sounds: [],
    choreo: 'simchat-beit-hashoeva', importance: 3, layer: 'ritual',
    plain: { name: 'Lighting the giant lamps', en: 'Young priests climb ladders to golden lamps as high as a tower. Their light fills every courtyard in Jerusalem.', he: 'פרחי כהונה עולים בסולמות אל מנורות זהב גבוהות כמגדל. לא הייתה חצר בירושלים שלא האירה מאורן.' },
  },
  ...['evening', 'night'].map((half) => ({
    id: half === 'evening' ? 'sbh-dancing' : 'sbh-dancing-late', occasion: half === 'evening' ? 'sbh-evening' : 'sbh-night', dayTypes: ALL,
    title: half === 'evening' ? { en: '"Whoever has not seen this joy has never seen joy"', he: 'מי שלא ראה שמחת בית השואבה לא ראה שמחה מימיו' } : { en: 'The dancing goes on through the night', he: 'כל הלילה מרקדין באבוקות' },
    when: half === 'evening' ? W(tzeit(24), clock('23:59:59')) : W(clock('00:00'), alot(-73)),
    timing: { confidence: 'ordering', note: 'All the night (Rambam Lulav 8:12–14; Sukkah 53a: "we did not see sleep in our eyes").' },
    zone: 'ezrat-nashim', pos: [325, 330.5, 6], view: { at: [302, 322, 6], heading: 80 },
    summary: half === 'evening' ? 'Pious men and men of good deeds dance with burning torches in their hands, singing. On the fifteen steps stand the Levites with harps, lyres, cymbals and trumpets without number.' : 'It is past midnight and no one has gone to sleep. The torches are thrown and caught, and the Levites play on the fifteen steps.',
    description: half === 'evening'
      ? '"Pious men and men of deeds would dance before them with torches of light in their hands, and say before them words of song and praise. And the Levites with lyres, harps, cymbals, trumpets and instruments without number, on the fifteen steps that go down from the court of Israel to the women\'s court, matching the fifteen songs of ascents in Tehillim" (Sukkah 5:4).\n\nIt was not the common people who danced but the great sages of Israel, the heads of the academies, the pious and the elders. All the people, men and women, came to see and to hear (Rambam Lulav 8:14). It is said of Rabban Shimon ben Gamliel that he would take eight torches of fire, throw one and catch one, and none touched the other (Sukkah 53a). Of Hillel the Elder it is said that he told the joyful: "If I am here, all is here" (Sukkah 53a).'
      : 'Some said: "Happy is our youth, that has not shamed our old age": these are the pious and the men of deeds. Others said: "Happy is our old age, that has atoned for our youth": these are the returners. And both said: "Happy is he who has not sinned, and he who has sinned, let him return and be forgiven" (Sukkah 53a).\n\nRabbi Yehoshua ben Chananya tells: "When we rejoiced at the House of the Drawing we did not see sleep in our eyes. The first hour was the morning tamid, from there to prayer, from there to the musaf, from there to the house of study, from there to eating and drinking, from there to the afternoon prayer, from there to the afternoon tamid, and from then on to the joy of the House of the Drawing" (Sukkah 53a). They dozed on one another\'s shoulders.',
    participants: [K(14, 'the pious and the elders who dance', 'elder'), K(16, 'on the fifteen steps', 'levi'), K(60, 'the men below', 'israelite'), K(24, 'on the balconies above', 'woman'), K(6, 'staging', 'child')],
    sources: ['Sukkah 5:1', 'Sukkah 5:4', 'Sukkah 51b', 'Sukkah 53a', 'Rambam Lulav 8:12–15'], sounds: ['chalil', 'kinnor', 'nevel', 'cymbal'],
    choreo: 'simchat-beit-hashoeva', importance: 3, layer: 'ritual',
    plain: half === 'evening' ? { name: 'Dancing with torches', en: 'The great sages of Israel dance and juggle burning torches. Levites play on the fifteen steps, and all Jerusalem watches. “Whoever has not seen this joy has never seen joy.”', he: 'גדולי חכמי ישראל רוקדים ומלהטים באבוקות. הלויים מנגנים על חמש־עשרה המעלות, וכל ירושלים צופה. ״מי שלא ראה שמחת בית השואבה לא ראה שמחה מימיו״.' } : { name: 'Dancing until morning', en: 'Nobody sleeps. They sing, dance and play all night, until it is time to go down for the water.', he: 'איש אינו ישן. שרים, רוקדים ומנגנים כל הלילה, עד שמגיעה שעת שאיבת המים.' },
  })),
  {
    id: 'sbh-cockcrow', occasion: 'sbh-night', dayTypes: ALL,
    title: { en: 'At cockcrow two trumpets lead the people out', he: 'קרא הגבר: תקעו והריעו ותקעו' },
    when: W(alot(-72), alot(-58)),
    timing: { confidence: 'explicit', note: '"When the cock crowed" (Sukkah 5:4). How many minutes each stage took is reconstruction.' },
    zone: 'fifteen-steps', pos: [266, 330.5, 11], view: { at: [292, 326, 6], heading: 282 },
    summary: 'Two kohanim stand at the upper gate with trumpets. The cock crows. They blow, come down ten steps and blow again, reach the court and blow, and walk on blowing to the eastern gate.',
    description: '"Two kohanim stood at the upper gate that goes down from the court of Israel to the women\'s court, with two trumpets in their hands. The cock crowed: they blew a long blast, a broken one and a long one. They reached the tenth step: they blew again. They reached the court: they blew again. They went on blowing until they reached the gate that goes out to the east.\n\nWhen they reached the gate that goes out to the east they turned their faces to the west and said: Our fathers who were in this place stood with their backs to the Temple of the Lord and their faces to the east, and bowed to the sun in the east. But we: our eyes are to God" (Sukkah 5:4, on Yechezkel 8:16).',
    participants: [K(2, 'trumpets'), K(40, 'the people following', 'israelite')], sources: ['Sukkah 5:4', 'Yechezkel 8:16', 'Rambam Lulav 8:12'], sounds: ['trumpet-tekiah', 'trumpet-teruah', 'footsteps'],
    choreo: 'simchat-beit-hashoeva', importance: 3, layer: 'ritual',
    plain: { name: 'Trumpets at cockcrow', en: 'The cock crows. Two priests blow their trumpets on the steps and lead everyone to the eastern gate. There they turn back to face the Temple and say, “Our eyes are to God.”', he: 'קרא הגבר. שני כהנים תוקעים על המעלות ומובילים את העם אל שער המזרח. שם הם הופכים פניהם אל המקדש ואומרים: ״אנו ליה עינינו״.' },
  },
];

// ============================================================================================ what a day changes
const START = { 'private-offerings': 0, 'altar-blood': 1, 'private-flaying': 4, 'bird-offerings': 4, 'meal-offerings': 9, 'altar-limbs': 14, tenufah: 19, 'nikanor-purifications': 9 };
const END = { 'private-offerings': 8.3, 'altar-blood': 8.35, 'private-flaying': 8.4, 'bird-offerings': 8.4, 'meal-offerings': 8.4, 'altar-limbs': 8.4, tenufah: 8.4, 'nikanor-purifications': 8.3 };
/** the individuals' stream from `start` minutes after sunrise (the public's offerings first: Rambam TuM 7:1 ⚙) */
const individuals = (start, end = 0) => Object.fromEntries([
  ...Object.keys(START).map((id) => [id, { when: W(sunrise(start + START[id]), dayH(END[id] + end)) }]),
  ...(end ? [] : [['notar-burning', { when: W(sunrise(start), sunrise(start + 30)) }]]),
]);
/** Shabbat's bread from `s` minutes after sunrise, once every musaf is done */
const bread = (s) => ({ shabbat: { set: {
  'showbread-swap': { when: W(sunrise(s), sunrise(s + 10)) }, 'bread-warm': { when: W(sunrise(s + 7), sunrise(s + 12)) }, bazichin: { when: W(sunrise(s + 10), sunrise(s + 16)) },
  'showbread-divided': { when: W(sunrise(s + 16), sunrise(s + 40)) }, 'showbread-eaten': { when: W(sunrise(s + 40), dayH(8.1)) }, 'shabbat-altar-day': { when: W(sunrise(s + 16), dayH(8.3)) },
} } });
const INDIVIDUALS = [...Object.keys(START), 'notar-burning', 'kayitz-hamizbeach'];

// the night's first work, begun just after midnight: the same chain as every day, moved as one (dawn-immersion … second-pile)
const NIGHT_NOTE = 'On the pilgrim festivals the ashes are lifted from the first watch, and on Yom Kippur from midnight (Yoma 1:8; Rambam TuM 2:11: on festivals from the start of the middle third of the night). The model begins just after midnight on both, which is inside the festivals\' hours. The minutes are reconstruction.';
const NIGHT_CHAIN = { 'dawn-immersion': ['00:03', '00:26'], 'memuneh-knock': ['00:28', '00:30'], 'first-lottery': ['00:30', '00:35'], 'torch-inspection': ['00:35', '00:48'], 'lamp-inspection-shabbat': ['00:35', '00:48'],
  muchni: ['00:48', '00:51'], 'terumat-hadeshen': ['00:51', '00:59'], 'clearing-altar': ['00:59', '01:04'], tapuach: ['01:04', '01:12'], 'great-pile': ['01:12', '01:19'], 'second-pile': ['01:19', '01:28'] };
const earlyNight = {
  ...Object.fromEntries(Object.entries(NIGHT_CHAIN).map(([id, [a, b]]) => [id, { when: W(clock(a), clock(b)), timing: { confidence: 'ordering', note: NIGHT_NOTE } }])),
  'moked-night': { when: W(tzeit(5), clock('00:28')) }, 'fats-burning': { when: W(sunset(0), clock('00:59')) }, 'night-turning': { when: W(clock('00:00'), clock('00:59')) },
  'gates-opened': { when: W(clock('01:30'), clock('01:33')) }, 'gates-blasts': { when: W(clock('01:30:30'), clock('01:32:30')) },
};
const YT_NOTE = 'On a festival an individual brings only what belongs to it: the burnt offering of appearing before God, the festival peace offering and the peace offerings of joy (Beitzah 2:4; Chagigah 1:3; Rambam Chagigah 1:8–10). That they waited for the musaf is reconstruction.';

const NO_WORK = ['wood-chamber', 'nazirites', 'metzora', 'parvah', 'beit-garmu', 'seals-sale', 'seals', 'nikanor-purifications', 'notar-burning', 'kayitz-hamizbeach', 'bird-offerings', 'meal-offerings', 'sanhedrin', 'night-turning', 'kanim-in'];
const LAST_FATS = {
  when: W(dayH(9.95), sunset(-2)),
  title: { en: 'The last offerings on the fire before the holy day', he: 'מקטירין את החלבים מבעוד יום' },
  timing: { confidence: 'ordering', note: 'What was offered on a weekday is not burned on the festival night or on Yom Kippur (Shabbat 24b; Rambam TuM 1:7), so it is done before sunset. The minutes are reconstruction.' },
  summary: 'Everything left from today is burned before sunset, because a weekday\'s offerings are not burned on the night of a festival.',
  description: 'The fats and limbs of an ordinary day may burn on the altar all night. When the night is holy they are put on the fire while it is still day, for a weekday\'s burnt offering is not burned on a festival (Shabbat 24b; Rambam TuM 1:7). The kohanim turn them so that they are consumed in time.',
};

/** @type {Record<string, any>} */
export const DAY_CHANGES = {
  'regel': { set: { ...earlyNight,
    tapuach: { ...{ when: W(clock('01:04'), clock('01:12')), timing: { confidence: 'ordering', note: NIGHT_NOTE } },
      summary: 'The ashes are heaped in the middle of the altar. During a festival the heap is left there and not carried out: it is the altar\'s adornment.',
      description: 'The kohanim bring the ashes up on the heap in the middle of the altar, called the tapuach, "the apple". When it was large it was taken out of the city. "On the festivals they did not clear it away, because it is an adornment of the altar" (Tamid 2:2; Rambam TuM 2:13): the great heap showed how many offerings had been brought.' } } },
  'yom-tov': {
    hide: NO_WORK, show: ['court-in-chel'],
    set: {
      'court-in-chel': { title: { en: 'On a festival the court sits in the Chel', he: 'בימים טובים יושבין בחיל' } },
      ...individuals(184),
      'private-offerings': { when: W(sunrise(184), dayH(8.3)), timing: { confidence: 'ordering', note: YT_NOTE }, title: { en: 'The pilgrims bring their festival offerings', he: 'עולות ראייה ושלמי חגיגה' },
        summary: 'Everyone who came up for the festival brings an offering of his own: "They shall not appear before Me empty-handed."',
        description: '"Three times a year all your men shall appear" (Shemot 23:17), and "they shall not appear before Me empty-handed" (Devarim 16:16). Each brings a burnt offering for coming before God, and peace offerings for the festival, which he eats with his family and with the poor, the Levite and the stranger (Chagigah 1:2–3; Rambam Chagigah 1:1, 2:14).\n\nHe leans his hands on the animal\'s head even on the festival. Hillel once brought his burnt offering to the court to lean on it, and the students of Shammai gathered against him (Beitzah 20a). The law was settled as he said (Rambam Chagigah 1:9). Vows and gifts are not offered on the festival day itself (Beitzah 19b; Rambam Chagigah 1:10). None of this overrides Shabbat.',
        offerings: ['olah', 'shelamim'] },
    },
    ...bread(226),
  },
  'chol-hamoed': { set: { ...individuals(184), 'seals-sale': { when: W(sunrise(184), dayH(8.3)) } }, ...bread(226) },
  'eve-of-holy-day': {
    weekday: { hide: ['evening-altar', 'late-turning', 'scouring'], show: ['friday-last-fats'], set: { 'friday-last-fats': LAST_FATS } },
  },
  'erev-pesach': {
    hide: ['kayitz-hamizbeach'],
    set: {
      ...Object.fromEntries(Object.keys(START).map((id) => [id, { when: W(sunrise(106 + START[id]), dayH({ 'private-offerings': 6.3, 'altar-blood': 6.35, 'nikanor-purifications': 6.3 }[id] || 6.8)) }])),
      sanhedrin: { when: W(sunrise(106), dayH(6.9)) }, 'kodashim-meal': { when: W(dayH(3), dayH(7.25)) }, 'seals-sale': { when: W(sunrise(108), dayH(6.3)) },
      'showbread-eaten': { when: W(sunrise(190), dayH(7)) }, 'shabbat-altar-day': { when: W(sunrise(166), dayH(7.3)) }, 'court-in-chel': { when: W(sunrise(110), dayH(7.3)) },
      ...afternoonAt(-1), 'kodashim-meal-night': { when: W(dayH(10.9), { at: 'midnight', offset: 0 }) }, 'shabbat-evening-altar': { when: W(dayH(10.9), { at: 'midnight', offset: 0 }) },
      'friday-last-fats': { ...LAST_FATS, when: W(dayH(10.85), sunset(-2)) }, 'altar-wiping': { when: W(dayH(10.7), dayH(10.84)) }, 'kanim-out': { when: W(dayH(10.5), dayH(10.7)) }, seals: { when: W(dayH(10.4), dayH(10.8)) },
    },
    friday: { set: {
      ...Object.fromEntries(Object.keys(START).map((id) => [id, { when: W(sunrise(106 + START[id]), dayH({ 'private-offerings': 5.3, 'altar-blood': 5.35, 'nikanor-purifications': 5.3 }[id] || 5.8)) }])),
      sanhedrin: { when: W(sunrise(106), dayH(5.9)) }, 'kodashim-meal': { when: W(dayH(3), dayH(6.25)) }, 'seals-sale': { when: W(sunrise(108), dayH(5.3)) }, 'beit-garmu': { when: W(dayH(2), dayH(5.4)) },
      ...afternoonAt(-2), 'friday-last-fats': { ...LAST_FATS, when: W(dayH(10.6), sunset(-2)) }, 'altar-wiping': { when: W(dayH(10), dayH(10.5)) }, 'kanim-out': { when: W(dayH(9.9), dayH(10.1)) }, seals: { when: W(dayH(10.2), dayH(10.6)) },
    } },
  },
  omer: { set: {
    'fest-musaf-slaughter': { summary: 'Two bulls, a ram, seven lambs and a goat for the day, and one more lamb that comes with the omer.', description: 'On each of the seven days of Pesach a musaf is brought: two bulls, a ram and seven lambs as burnt offerings and a goat as a chatat. On the second day, the day of the omer, there is one more yearling lamb, a burnt offering that comes with the omer (Vayikra 23:12; Rambam TuM 7:3).\n\nAfter the musaf comes the omer itself, the first measure of the new barley.' },
    ...individuals(189) } },
  // (no Hallel stands between the tamid's song and the musaf: it begins at once)
  'chol-hamoed-pesach': { set: { ...musafAt(-11), ...individuals(173) }, ...bread(215) },
  'pesach-last': { set: { ...musafAt(-11), ...individuals(173) }, ...bread(215) },
  shavuot: {
    set: { ...individuals(258),
      'fest-musaf-slaughter': { sources: ['Bamidbar 28:26–31', 'Rambam TuM 8:1', 'Zevachim 5:4', 'Sukkah 5:7', 'Rambam KhM 4:4'], description: 'The musaf of Shavuot is like that of Rosh Chodesh: two bulls, a ram and seven lambs, all burnt offerings, and a goat as a chatat (Bamidbar 28:26–31; Rambam TuM 8:1). It is only the first part of the day. After it come the two loaves of new bread, with offerings of their own.\n\nThe burnt offerings are done like the tamid: slaughtered in the north, the blood received in a vessel and thrown at two opposite corners of the altar (Rambam TuM 7:2; Zevachim 5:4). The model shows three rings at work.' },
      'private-offerings': { when: W(sunrise(258), dayH(8.3)) } },
    ...bread(304),
  },
  'rosh-hashana': {
    hide: [...INDIVIDUALS, 'fest-table-shown'], show: ['shabbat-altar-day', 'kodashim-meal', 'court-in-chel'],
    set: {
      'court-in-chel': { when: W(sunrise(110), dayH(8.3)) },
      'kodashim-meal': { when: W(sunrise(221), dayH(8.3)), summary: 'In the court, standing, the kohanim eat the meat of the two goats of the day.' },
      'shabbat-altar-day': { when: W(sunrise(221), dayH(8.3)), title: { en: 'The festival\'s offerings on the fire', he: 'אברי המוספים על המערכה' }, summary: 'The limbs of the two musafim burn on the great pile. Now and then a kohen turns them with a fork.', description: 'On Rosh Hashana no individual brings an offering of his own, so after the musafim the court grows quiet. The limbs of the tamid and of two musafim are burning on the great pile, and kohanim turn them with forks, as they do through the night (Tamid 2:1; Rambam TuM 1:6).\n\nWho tended the fire by day, and how often, is not recorded. The model shows one or two kohanim now and then.' },
      'fest-musaf-slaughter': { ...SR(158, 174), title: { en: 'The musaf of Rosh Hashana: a bull, a ram and seven lambs', he: 'מוסף ראש השנה' }, summary: 'After the new moon\'s offerings come the offerings of the day itself: a bull, a ram, seven lambs and a goat.',
        description: 'Rosh Hashana is also the first of a month. So there are two musafim, first that of the new moon and then that of the day: a bull, a ram and seven lambs as burnt offerings and a goat as a chatat (Bamidbar 29:1–6; Rambam TuM 9:1–2). When it falls on Shabbat there are three, Shabbat\'s first, for what is more frequent comes first (Zevachim 10:1; Rambam TuM 9:2).', sources: ['Bamidbar 29:1–6', 'Zevachim 10:1', 'Rambam TuM 9:1–2'] },
      'fest-musaf-goat': SR(170, 180), 'fest-musaf-flaying': SR(160, 200), 'fest-musaf-limbs': SR(170, 206),
      'fest-musaf-song': { ...SR(208, 220), title: { en: 'The song of Rosh Hashana: "Blow the shofar at the new moon"', he: 'שיר של ראש השנה: תקעו בחודש שופר' }, summary: 'At the musaf the Levites sing Psalm 81: "Blow the shofar at the new moon, at the covering, for our festival day."',
        description: 'On Rosh Hashana the song of the musaf is Psalm 81, "Sing for joy to God our strength … blow the shofar at the new moon". If the day is a Thursday, when that is already the psalm of the morning, they begin at the musaf from "I removed the burden from his shoulder" (Rambam TuM 6:9; Rosh Hashana 30b). In the afternoon they sing Psalm 29, "The voice of the Lord shakes the wilderness" (Rosh Hashana 30b; Rambam TuM 6:9).\n\nNine more blasts are blown for the musaf (Sukkah 5:5). Two musafim on one day bring only nine: the Gemara rejects the view that each has its own (Sukkah 55a).', sources: ['Rosh Hashana 30b', 'Sukkah 5:5', 'Sukkah 55a', 'Rambam TuM 6:9', 'Tehillim 81:4'] },
      'afternoon-song': { summary: 'With the wine of the afternoon offering the Levites sing. On Rosh Hashana it was Psalm 29; the model still sings the psalm of the day here.', description: 'On Rosh Hashana the afternoon song was "The voice of the Lord shakes the wilderness" (Tehillim 29:8; Rosh Hashana 30b; Rambam TuM 6:9). That psalm has not been recorded for the model yet, so what is heard is the psalm of the weekday, as on an ordinary afternoon.' },
    },
    shabbat: bread(280).shabbat,
  },
  'erev-yom-kippur': {
    hide: ['kodashim-meal-night'],
  },
  'yom-kippur': {
    hide: ['second-lottery', 'inner-clearing', 'tamid-slaughter', 'tamid-blood', 'flaying', 'limbs-to-ramp', 'ramp-salt', 'gazit-shema', 'outgoing-blessing', 'third-fourth-lottery', 'coal-pan', 'magrefah',
      'impure-east-gate', 'into-heichal', 'ketoret-morning', 'birkat-kohanim', 'kanim-in', 'limbs-up', 'shabbat-musaf', 'bread-warm', 'showbread-divided', 'showbread-eaten', 'shabbat-altar-day', 'court-in-chel',
      ...INDIVIDUALS, ...NO_WORK, 'private-flaying', 'altar-limbs', 'altar-blood', 'tenufah', 'kodashim-meal', 'golah-wheel', 'afternoon-call', 'afternoon-lottery', 'afternoon-lottery-shabbat', 'tamid-afternoon', 'afternoon-flaying',
      'ketoret-afternoon', 'menorah-lighting', 'afternoon-limbs', 'maamad-afternoon'],
    set: {
      ...earlyNight,
      'chavitin-bakers': { when: W(alot(-50), sunrise(26)) },
      barkai: { summary: 'On this day above all they wait for the light: "Is the whole east lit, as far as Hebron?" Only then may the High Priest begin.' },
      libation: { when: W(sunrise(44), sunrise(48)), title: { en: 'The High Priest pours the wine himself', he: 'כהן גדול מנסך את היין' }, summary: 'Even the wine of the morning offering is poured by the High Priest. The segan waves the flag, the cymbal sounds and the Levites begin.',
        description: 'On Yom Kippur the whole service of the tamid is done by the High Priest, down to the wine (Yoma 3:4; Rambam AYK 1:2, 4:1). The segan stands on the corner of the altar with a cloth in his hand, two kohanim stand with silver trumpets, and as he bends to pour the segan waves the cloth, Ben Arza strikes the cymbal and the Levites sing (Tamid 7:3).' },
      ...Object.fromEntries(['song-weekday', 'song-shabbat'].map((id) => [id, { when: W(sunrise(48), sunrise(62)) }])),
      'maamad-morning': { when: W(sunrise(-8), sunrise(62)) },
      ...Object.fromEntries(['afternoon-song', 'afternoon-song-shabbat'].map((id) => [id, { when: W(dayH(9.72), dayH(10.02)) }])),
      'showbread-swap': { when: W(sunrise(254), sunrise(264)) }, bazichin: { when: W(sunrise(264), sunrise(270)) },
      'evening-altar': { when: W(tzeit(6), { at: 'midnight', offset: 0 }) }, 'shabbat-evening-altar': { when: W(tzeit(6), { at: 'midnight', offset: 0 }) },
      'kodashim-meal-night': { when: W(tzeit(8), { at: 'midnight', offset: 0 }), summary: 'The fast is over. In the court the kohanim eat the meat of the goat that was offered on the outer altar.' },
    },
  },
  sukkot: {
    set: { ...sukkotMusaf('Thirteen bulls, two rams, fourteen lambs and a goat', 'מוסף סוכות: שלושה־עשר פרים', 'On the first day of Sukkot thirteen bulls are offered, and each day one less: twelve, eleven, down to seven on the seventh day, seventy in all.') },
    ...bread(308),
  },
  'chol-hamoed-sukkot': {
    set: { ...sukkotMusaf('The bulls of Sukkot, one fewer each day', 'פרי החג: פוחתים והולכים', 'On each day of Sukkot one bull fewer than the day before, with two rams, fourteen lambs and a goat.', 'sukkot') },
    ...bread(308),
  },
  'hoshana-rabba': {
    set: { ...sukkotMusaf('Seven bulls on the seventh day', 'שבעה פרים ביום השביעי', 'On the last day of the bulls of Sukkot there are seven, with two rams, fourteen lambs and a goat.', 'sukkot', 92), ...individuals(264) },
  },
  'shemini-atzeret': {
    set: {
      'fest-musaf-slaughter': { title: { en: 'One bull, one ram: the festival of the eighth day', he: 'שמיני עצרת: פר אחד, איל אחד' }, summary: 'After seventy bulls in seven days, today there is only one, with a ram, seven lambs and a goat.',
        description: 'The eighth day is a festival of its own, with its own offerings: a bull, a ram, seven lambs and a goat (Bamidbar 29:35–38; Rambam TuM 10:5). The seventy bulls were for the seventy nations. This one bull is for Israel alone: "like a king who told his servants to make a great feast, and on the last day said to his friend: Make me a small meal, so that I may enjoy your company" (Sukkah 55b).\n\nDuring the seven days every watch had a part. On the eighth they return to casting lots (Sukkah 5:6).', sources: ['Bamidbar 29:35–38', 'Sukkah 5:6', 'Sukkah 55b', 'Rambam TuM 10:5'] },
    },
    ...bread(226),
  },
  'sbh-evening': { hide: ['gates-shut'], set: { 'locking-up': { summary: 'The keys are put under the slab as on every night, but tonight the gates between the courts stay open: the people are rejoicing in the women\'s court.' } } },
};

/** the afternoon service moved by `d` seasonal hours: the eve of Pesach (Pesachim 5:1; 58a) */
function afternoonAt(d) {
  const w = (a, b) => ({ when: W(dayH(a + d), dayH(b + d)) });
  const timing = { confidence: 'explicit', note: d === -1
    ? '"On the eves of Pesach it is slaughtered at seven and a half and offered at eight and a half, whether on a weekday or on Shabbat" (Pesachim 5:1).'
    : '"When the eve of Pesach fell on the eve of Shabbat it was slaughtered at six and a half and offered at seven and a half, and the Pesach after it" (Pesachim 5:1).' };
  return {
    'afternoon-call': w(7.95, 8.05), 'afternoon-lottery': w(8.2, 8.4), 'afternoon-lottery-shabbat': w(8.1, 8.4),
    'tamid-afternoon': { ...w(8.5, 8.65), timing, summary: 'The afternoon lamb is offered an hour early today, to leave time for the Pesach offerings of all Israel.' },
    'afternoon-flaying': w(8.65, 9), 'ketoret-afternoon': w(9, 9.15), 'menorah-lighting': w(9.15, 9.3), 'afternoon-limbs': w(9.3, 9.42),
    'afternoon-song': w(9.42, 9.68), 'afternoon-song-shabbat': w(9.42, 9.68), 'maamad-afternoon': w(8.4, 9.68),
  };
}
/** the festival's musaf moved by d minutes */
function musafAt(d) {
  return { 'fest-musaf-slaughter': SR(118 + d, 136 + d), 'fest-musaf-goat': SR(131 + d, 141 + d), 'fest-musaf-flaying': SR(120 + d, 162 + d), 'fest-musaf-limbs': SR(130 + d, 168 + d), 'fest-musaf-song': SR(168 + d, 180 + d) };
}
/** Sukkot's longer musaf: more bulls, more rounds. `end` minutes after sunrise the animals are all offered */
function sukkotMusaf(en, he, summary, of = 'sukkot', len = 132) {
  const e = 118 + len;
  const description = `On the first day of Sukkot there were thirteen bulls, two rams and a goat, and fourteen lambs. On the first day sixteen watches of kohanim offered the bulls, the rams and the goat, one animal each, and the other eight shared the fourteen lambs (Sukkah 5:6). Every day the bulls are one fewer (Bamidbar 29:12–34). The order is bulls, rams, lambs, goat (Rambam TuM 9:7).\n\nSeventy bulls in all, for the seventy nations of the world. Rabbi Yochanan said: "Woe to the nations, who have lost and do not know what they have lost: while the Temple stood the altar atoned for them" (Sukkah 55b). The model shows ${len > 100 ? 'six' : 'four'} of the bulls from start to finish, and all the rams and lambs.`;
  return {
    'fest-musaf-slaughter': { ...SR(118, e - 28), title: { en, he }, summary, description, sources: ['Bamidbar 29:12–34', 'Sukkah 5:6', 'Sukkah 55b', 'Rambam TuM 9:7', 'Rambam TuM 10:3–5'] },
    'fest-musaf-goat': len > 100 ? SR(207.8, 218) : SR(169.5, 180),   // when the last round's goat is reached (g7/rounds.js)
    'fest-musaf-flaying': SR(120, e - 5), 'fest-musaf-limbs': SR(130, e),
    'fest-musaf-song': { ...SR(e, e + 12), sources: ['Sukkah 5:5', 'Sukkah 55a', 'Rambam TuM 6:5–9', 'Rambam TuM 10:11'],
      description: of === 'sukkot' && en.startsWith('Thirteen')
        ? 'Every day at least twenty-one blasts were blown in the Mikdash, and for a musaf nine more. On the Friday of Sukkot it came to forty-eight, the most there ever were (Sukkah 5:5).\n\nWhich psalm was sung for the musaf of the first day is not recorded. The model sings Psalm 81, "Blow the shofar at the new moon", as a stand-in.'
        : 'On the six days after the first the Levites sang, one after another, from Psalms 29, 50, 94, 94, 81 and 82 (Sukkah 55a; Rambam TuM 10:11). Not all of these have been recorded for the model. What is heard is Psalm 81 as a stand-in.\n\nFor a musaf nine blasts are added to the day\'s twenty-one, and more for the willow and the water. On the Friday of Sukkot it came to forty-eight, the most there ever were (Sukkah 5:5).' },
    ...individuals(of ? e + 28 : e),
    'fest-table-shown': { when: W(dayH(6), dayH(6.4)) },
  };
}

// ============================================================================================ exports
export const FESTIVAL_PLAIN = Object.fromEntries(LIST.map((e) => [e.id, { name: e.plain.name, ...(e.plain.en ? { text: { en: e.plain.en, he: e.plain.he } } : {}) }]));
export const FESTIVAL_EVENTS = LIST.map(({ plain, ...e }) => e);

/**
 * When the thing to see happens in each event, so that a tour can arrive just before it: [after, lasts, what], after =
 * minutes from the event's start (or a time spec of its own), lasts = minutes. This is a promise the scenes keep
 * (docs/decisions/festivals.md): a visitor who comes a few seconds before `after` sees the action begin. An event may
 * have several. actionTimes(time, ev) gives them as clock minutes.
 */
export const FESTIVAL_ACTIONS = {
  'fest-court-fills': [[0.3, 60, 'the first people come through the Nikanor gate; the stream goes on until the court is full']],
  'fest-hallel': [[0.5, 9, 'the flute begins and the choir stands to sing']],
  'fest-musaf-slaughter': [[1.6, 13, 'the first bull is slaughtered at the ring, then one animal after another'], [3, 11, 'the blood is thrown at the corners']],
  'fest-musaf-goat': [[2.8, 3, 'the kohen on the ledge puts the blood on the four horns']],
  'fest-musaf-flaying': [[4, 20, 'the hides come off, on the ground and at the hooks']],
  'fest-musaf-limbs': [[2.2, 28, 'the first file lays the limbs of a lamb on the ramp, then takes them up; the others follow, the bulls last']],
  'fest-musaf-song': [[0.5, 11, 'the first three blasts, then the song']],
  'fest-table-shown': [[1, 4, 'the table is carried out to the opening of the Ulam and lifted'], [5, 8, 'it is held up before the people, then carried back']],
  'ep-two-loaves': [[dayH(4), 1, 'the first loaf is taken down'], [dayH(5), 1, 'the second loaf is taken down']],
  'ep-group-1': [[1.5, 0.5, 'the gates swing shut'], [2.2, 0.3, 'the three blasts'], [3, 24, 'the slaughter, and the bowls passed along the rows'], [30, 5, 'the gates open and they go out']],
  'ep-group-2': [[1.5, 0.5, 'the gates swing shut'], [2.2, 0.3, 'the three blasts'], [3, 22, 'the slaughter, and the bowls passed along the rows'], [28, 5, 'the gates open and they go out']],
  'ep-group-3': [[1.5, 0.5, 'the gates swing shut'], [2.2, 0.3, 'the three blasts'], [3, 14, 'the slaughter, and the bowls passed along the rows'], [19, 5, 'the gates open and they go out']],
  'ep-going-out': [[1, 60, 'the first families come down the fifteen steps with the hide on their backs']],
  'ep-washing': [[1, 1, 'the outlet of the channel is stopped'], [2, 8, 'the water spreads over the floor'], [14, 4, 'it is opened and runs off']],
  'omer-brought': [[1, 5.5, 'three men with baskets come in through the Nikanor gate, one after another, and pour the barley out']],
  'omer-prepared': [[1, 10, 'the beating with reeds'], [12, 12, 'the parching over fire'], [25, 10, 'spread out in the wind'], [36, 22, 'grinding and sifting']],
  'omer-waving': [[2, 2.3, 'oil and frankincense are put on the flour'], [4.5, 0.6, 'the waving: out and back, up and down']],
  'omer-handful': [[0.3, 1, 'at the south-west corner he takes the handful'], [2.5, 1, 'the handful on the fire'], [5.5, 6, 'the kohanim eat what is left']],
  'shavuot-loaves': [[0.8, 2, 'the loaves and the two living lambs are brought'], [3, 0.6, 'the waving with the living lambs'], [6.6, 0.6, 'the second waving, with the breast and the thigh']],
  'shavuot-bread-animals': [[1, 30, 'the bull and the rams, then the lambs']],
  'shavuot-loaves-divided': [[1, 2, 'the High Priest takes his loaf'], [3, 10, 'the second is broken and shared']],
  'shavuot-bikkurim': [[1, 12, 'the ox and the flute come across the Mount'], [14, 2, 'the officers greet them'], [17, 10, 'the baskets are lifted to the shoulders, and they go in']],
  'shavuot-bikkurim-court': [[1, 3, 'they come in and the Levites sing'], [5, 15, 'the reading and the waving, one after another'], [22, 6, 'the baskets set beside the altar, and they bow']],
  'rh-new-moon': [[1, 20, 'the witnesses are questioned'], [40, 1, '"Sanctified!", and the people answer twice']],
  'rh-shofar': [[0.7, 0.25, 'the first blasts of the shofar between the trumpets'], [4, 0.25, 'the second'], [7.5, 0.25, 'the third']],
  'yk-animals-pass': [[1, 53, 'the bulls, the rams and the lambs are led past him']],
  'yk-oath': [[1, 6, 'the elders speak and he swears'], [8, 4, 'he turns aside and weeps, and they too']],
  'yk-vigil': [[40, 60, 'the reading before him']],
  'yk-vigil-late': [[4, 1, 'the snapping of fingers, and he stands on the cold floor (again every half hour)']],
  'yk-immersion-1': [[1, 1, 'the sheet is spread'], [1.8, 4.8, 'he goes up behind it, down into the water and comes up'], [6.6, 2, 'he comes out in the golden garments and washes his hands and feet']],
  'yk-tamid': [[3.6, 0.3, 'the first cut'], [4.5, 1.2, 'the blood thrown at the two corners']],
  'yk-incense-morning': [[0.6, 1.8, 'he goes in and clears the ashes of the golden altar'], [2.4, 1.9, 'he tends the lamps'], [5.8, 0.6, 'the coals'], [8, 2, 'the incense on the golden altar']],
  'yk-tamid-altar': [[5, 1.5, 'he goes up the middle of the ramp'], [8.6, 6, 'he throws the parts on the fire one after another']],
  'yk-people': [[1, 60, 'the people standing in the court']],
  'yk-musaf': [[1.2, 2, 'the bull'], [3.6, 15.5, 'the seven lambs, one after another'], [20, 25, 'the parts thrown on the fire, and the wine']],
  'yk-immersion-2': [[1, 1.5, 'the sheet is spread on the roof'], [7, 2, 'he comes out in white']],
  'yk-confession-1': [[1, 3, 'his hands on the bull and the confession'], [2.5, 1, 'the people fall on their faces']],
  'yk-lots': [[1, 1, 'he shakes the box and lifts both lots'], [2, 1, 'he sets them on the two goats'], [3.6, 1.2, 'the red wool is tied']],
  'yk-confession-2': [[1, 3, 'the second confession'], [2.5, 1, 'the people fall on their faces'], [5, 1, 'the bull is slaughtered']],
  'yk-coals': [[0.3, 0.4, 'he takes coals from the altar with the golden pan'], [2.5, 1, 'the two handfuls of incense, at the top of the steps']],
  'yk-incense-inside': [[0.5, 1, 'he comes in between the curtains'], [2, 0.5, 'the incense is heaped on the coals'], [2.3, 3.3, 'the room fills with smoke'], [5.6, 0.4, 'he goes out backwards']],
  'yk-bull-blood': [[0.9, 0.5, 'one, and seven']],
  'yk-goat-slaughter': [[1, 1, 'the goat is slaughtered']],
  'yk-blood-inside': [[3, 2.5, 'toward the curtain'], [6.4, 1.6, 'the four horns and the seven on the golden altar'], [9.2, 0.6, 'what is left, on the western base']],
  'yk-scapegoat': [[1, 4, 'his hands on the goat and the confession'], [3, 2, 'the whole court falls on its face'], [6.5, 0.5, 'the goat is handed over']],
  'yk-goat-way': [[0.7, 1, 'down the fifteen steps'], [2, 1.2, 'over its ramp, above the crowd, and out to the east']],
  'yk-emurim': [[1, 8, 'the parts are laid in the dish']],
  'yk-bodies-out': [[0.4, 1.6, 'they lift the poles and go out by the north']],
  'yk-signal': [[1, 34, 'they watch the east'], [36, 1, 'the cloth is waved']],
  'yk-reading': [[1, 1, 'the scroll passes from hand to hand'], [2.5, 15, 'he reads'], [18, 2, 'he holds the scroll to his heart'], [20.4, 6, 'the eight blessings']],
  'yk-immersion-3': [[1, 1.5, 'the sheet is spread on the roof'], [7, 2, 'he comes out in gold']],
  'yk-rams': [[1.4, 5, 'the goat of the musaf'], [9, 2, 'his ram'], [16, 2, 'the ram of the people']],
  'yk-rams-altar': [[2, 9, 'he throws the parts on the fire'], [10.7, 0.5, 'the inner parts of the bull and the goat']],
  'yk-tamid-afternoon': [[2.4, 0.3, 'the first cut'], [3.2, 1.2, 'the blood thrown at the two corners'], [25, 6, 'he throws the parts on the fire']],
  'yk-immersion-4': [[1, 1.5, 'the sheet is spread on the roof'], [5, 1.5, 'he comes out in white']],
  'yk-pan-out': [[0.2, 1.2, 'he goes in and takes up the ladle and the pan'], [2, 1, 'he comes out with them']],
  'yk-immersion-5': [[1, 1.5, 'the sheet is spread on the roof'], [4.5, 1, 'he comes out in gold']],
  'yk-incense-afternoon': [[1, 0.6, 'the coals'], [2.4, 0.8, 'he goes in'], [4.6, 1, 'the incense'], [5.8, 1.2, 'the seven lamps are lit']],
  'yk-going-home': [[1, 3, 'he comes out in his own clothes and all walk with him']],
  'sukkot-water-gate': [[0.5, 0.5, 'the flask is carried up the steps of the Water Gate, the people behind it'], [1.05, 0.2, 'the three blasts as it reaches the gate']],
  'sukkot-water-pouring': [[1, 0.6, 'up the ramp with the golden flask and to the left'], [3.5, 0.2, '"Raise your hand!": the water is poured with the wine of the morning tamid (its moment follows the libation)']],
  'sukkot-aravah': [[0.9, 1.6, 'the branches are stood against the altar one after another'], [5.2, 0.3, 'the three blasts'], [6, 2, 'once round the altar']],
  'hoshana-circuits': [[0.9, 1.6, 'the branches are stood against the altar one after another'], [4.2, 0.3, 'the three blasts'], [5, 14, 'seven times round the altar'], [19.3, 0.5, '"Beauty to you, altar!"'], [20, 3, 'the children lay down their lulavim and eat their etrogim']],
  'sbh-lighting': [[1, 6, 'the young kohanim climb the ladders and pour the oil'], [8, 6, 'the lamps are lit one after another']],
  'sbh-dancing': [[0.5, 120, 'the dance with the torches; the eight torches are thrown for a minute, 1 minute in and every 3 minutes after that']],
  'sbh-dancing-late': [[0.5, 120, 'the dance goes on; the eight torches 1 minute in and every 3 minutes after that']],
  'sbh-cockcrow': [[0.6, 0.3, 'the three blasts at the upper gate'], [1.4, 0.3, 'the three blasts on the tenth step'], [2.2, 0.3, 'the three blasts in the court'], [3.05, 1, 'they walk on, stopping twice to blow'], [4.85, 4, 'they turn round at the eastern gate and face west']],
};
/** the actions of an event as clock minutes on time's date: [{ t, lasts, what }] (ev: resolved, with t0) */
export const actionTimes = (time, ev) => (FESTIVAL_ACTIONS[ev?.id] || []).map(([a, lasts, what]) => ({ t: typeof a === 'number' ? ((ev.t0 + a) % 1440 + 1440) % 1440 : time.resolve(a), lasts, what }));

/**
 * The nights of the water-drawing rejoicing: these gates stay open (the people are in Ezrat Nashim, and at cockcrow they go
 * out by the eastern gate: Sukkah 5:4), from the evening of an 'sbh-evening' date to the morning of an 'sbh-night' date.
 * Which gates stayed open is not recorded ⚙. sim/choreo/gates.js and night-watch.js read it.
 */
export const OPEN_ALL_NIGHT = ['azarah.gate.nikanor', 'azarah.gate.mayim', 'mount.gate.shushan', 'mount.gate.chuldah-e', 'mount.gate.chuldah-w'];
/** the court's gates shut on each group of the Pesach (Pesachim 5:5): event → minutes after its start [shut, open again] */
export const COURT_SHUT = { 'ep-group-1': [1.5, 30], 'ep-group-2': [1.5, 28], 'ep-group-3': [1.5, 19] };

/** every tag the schedule data may be hung on (occasionsOf), 'rosh-chodesh' apart */
export const FESTIVAL_OCCASIONS = ['erev-pesach', 'erev-pesach-friday', 'pesach', 'omer', 'chol-hamoed-pesach', 'pesach-last', 'shavuot', 'rosh-hashana', 'erev-yom-kippur', 'yom-kippur', 'sukkot',
  'simchat-beit-hashoeva', 'chol-hamoed-sukkot', 'hoshana-rabba', 'shemini-atzeret', 'sbh-evening', 'sbh-night', 'yom-tov', 'chol-hamoed', 'regel', 'eve-of-holy-day'];

/**
 * The animals of the day's own musaf, as rounds in their order ([] when the day has none): { id, bulls, rams, lambs,
 * goats }. Rosh Chodesh's own musaf (also on Rosh Hashana) and Shabbat's two lambs have their own modules. h: the
 * Hebrew date (ctx.time.hebrew), occ: ctx.time.occasions. Numbers: Bamidbar 28–29; Rambam TuM 7:3, 8:1, 9:1, 10:3–5.
 */
export function musafOf(occ, h) {
  const has = (k) => occ?.includes(k);
  if (has('rosh-hashana')) return [{ id: 'day', bulls: 1, rams: 1, lambs: 7, goats: 1 }];
  if (has('shemini-atzeret')) return [{ id: 'day', bulls: 1, rams: 1, lambs: 7, goats: 1 }];
  if (has('omer')) return [{ id: 'day', bulls: 2, rams: 1, lambs: 8, goats: 1 }];
  if (has('pesach') || has('chol-hamoed-pesach') || has('pesach-last') || has('shavuot')) return [{ id: 'day', bulls: 2, rams: 1, lambs: 7, goats: 1 }];
  if (has('sukkot') || has('chol-hamoed-sukkot') || has('hoshana-rabba')) return [{ id: 'day', bulls: 13 - ((h?.day ?? 15) - 15), rams: 2, lambs: 14, goats: 1 }];
  return [];
}
