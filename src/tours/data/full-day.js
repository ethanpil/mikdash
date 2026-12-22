// "A whole day in the Temple": one weekday from before dawn into the night. Most stops are those of the tours of the parts
// of the day, taken from them so that the two cannot drift apart; the opening, the close and the order are its own.
import morning from './morning.js';
import midday from './midday.js';
import afternoon from './afternoon.js';
import evening from './evening.js';
import night from './night.js';

const of = (stops, event) => {
  const s = stops.find((x) => x.event === event);
  if (!s) throw new Error(`[tours] full-day: no stop "${event}"`);
  return s;
};

export default [
  { t: 'alot-84', at: [428, 330.5, 0], look: [186, 330.5, 45],
    title: { en: 'Before anyone is up', he: 'לפני שהעולם מתעורר' },
    text: { en: 'It is still night over Jerusalem. The inner gates are shut, the guards are at their posts, and the only light in the court is the fire on the altar, which never goes out. In a little while one voice will wake everybody.', he: 'עדיין לילה בירושלים. שערי העזרה סגורים, השומרים על משמרותיהם, והאור היחיד בעזרה הוא אש המזבח, שאינה כבה לעולם. עוד מעט יעיר קול אחד את כולם.' },
    sources: ['Middot 1:1', 'Vayikra 6:6'] },
  of(night, 'gevini'),
  of(morning, 'first-lottery'),
  of(morning, 'terumat-hadeshen'),
  of(morning, 'barkai'),
  of(morning, 'great-gate'),
  of(morning, 'tamid-blood'),
  of(morning, 'magrefah'),
  of(morning, 'ketoret-morning'),
  of(morning, 'birkat-kohanim'),
  of(morning, 'libation'),
  of(midday, 'entry-circuit'),
  of(midday, 'women-court'),
  of(midday, 'wood-chamber'),
  of(midday, 'seals-sale'),
  of(midday, 'private-offerings'),
  of(midday, 'meal-offerings'),
  of(midday, 'sanhedrin'),
  of(afternoon, 'afternoon-call'),
  of(afternoon, 'menorah-lighting'),
  of(afternoon, 'afternoon-song'),
  of(evening, 'kodashim-meal-night'),
  of(evening, 'gates-shut'),
  of(night, 'ish-har-habayit'),
  of(evening, 'moked-night'),
  { event: 'evening-altar', t: 'n4.5', at: [243, 352, 16], look: [217, 321, 31],
    title: { en: 'Until tomorrow', he: 'עד מחר' },
    text: { en: 'The court is locked and quiet. On the altar a few priests still turn what the day has left, and the smoke goes straight up. In some hours Gevini will call again, and all of it will begin from the beginning, as it did every single day.', he: 'העזרה נעולה ושקטה. על המזבח עוד הופכים כמה כהנים את מה שהשאיר היום, והעשן עולה ישר למעלה. בעוד כמה שעות יקרא שוב גביני, והכול יתחיל מההתחלה, כמו בכל יום ויום.' },
    sources: ['Vayikra 6:2–6', 'Avot 5:5', 'Bamidbar 28:3'] },
];
