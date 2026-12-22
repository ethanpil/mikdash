// The guided tours. A tour is data (./data/<id>.js, loaded when it starts): an ordered list of stops, each with a place,
// an hour, one to three short sentences in English and Hebrew and the sources they rest on. engine.js runs them.
//   stop = { title, text: { en, he }, sources: [ref…], t: a time spec (ctx.time.resolve), event?: a schedule id (its
//            own viewpoint, and "More about this"), at?: [X, Y, Z] site amot, heading?, pitch?, look?: [X, Y, Z],
//            walk?: true (walk here from the last stop; otherwise a short fade) }
//            stay?: the least seconds to stand here (what happens takes that long: arrive just before it starts)
//            act?: 'pose:throw' | 'cue:gevini' | 'door:heichal.gate.great': what the text says happens. The stop has to
//            arrive before it begins (dev/tourcheck.mjs --live proves it; dev/daylog.mjs tells when it begins)
//            find?: for an action whose minute depends on the date or the season (./find.js)
//            day?: another kind of day than the tour's (the eve: 'friday'), when?: { en, he } the hour's name on the card
//   group: 'day' (parts of a weekday) | 'special' (Shabbat, festivals) | 'topic'
//   day: the kind of day it is shown on: 'weekday' (default) | 'friday' | 'shabbat' | an occasion of the calendar
//   minutes: the time it takes to read and see (dev/tourcheck.mjs says what it should be)
//   cover: the stop that is the tour's picture (tools/bake/ui-pictures.mjs; the first when missing)
export const TOURS = [
  { id: 'full-day', group: 'day', minutes: 11, stops: 26, cover: 0, load: () => import('./data/full-day.js'),
    title: { en: 'A whole day in the Temple', he: 'יום שלם במקדש' },
    lead: { en: 'One weekday from before dawn until the fire burns low at night, with the people as well as the priests.', he: 'יום חול אחד, מלפני עלות השחר ועד עומק הלילה, עם הכהנים ועם כל העם.' } },
  { id: 'morning', group: 'day', minutes: 6, stops: 15, cover: 8, load: () => import('./data/morning.js'),
    title: { en: 'The morning offering', he: 'קרבן התמיד של שחר' },
    lead: { en: 'From the lottery before dawn to the song of the Levites: how every day began.', he: 'מן הפיס שלפני עלות השחר ועד שירת הלויים: כך התחיל כל יום.' } },
  { id: 'midday', group: 'day', minutes: 5, stops: 12, cover: 6, load: () => import('./data/midday.js'),
    title: { en: 'Midday in the courts', he: 'צהריים בעזרות' },
    lead: { en: 'Between the two daily offerings the Temple is full of people: visitors, mothers, judges, and a man with a handful of flour.', he: 'בין שני התמידים מלא המקדש באנשים: עולים, יולדות, דיינים, ועני עם קומץ סולת.' } },
  { id: 'afternoon', group: 'day', minutes: 3, stops: 9, cover: 8, load: () => import('./data/afternoon.js'),
    title: { en: 'The afternoon offering', he: 'תמיד של בין הערביים' },
    lead: { en: 'The last private offerings, a voice that calls everyone to his place, and the second lamb of the day.', he: 'אחרוני קרבנות היחידים, קול שקורא לכולם למקומם, והכבש השני של היום.' } },
  { id: 'evening', group: 'day', minutes: 4, stops: 10, cover: 5, load: () => import('./data/evening.js'),
    title: { en: 'Evening in the Temple', he: 'ערב במקדש' },
    lead: { en: 'Supper, accounts, heavy doors and hidden keys: how the Temple settled down for the night.', he: 'סעודה, חשבונות, דלתות כבדות ומפתחות נסתרים: כך נערך המקדש ללילה.' } },
  { id: 'night', group: 'day', minutes: 4, stops: 10, cover: 0, load: () => import('./data/night.js'),
    title: { en: 'Night in the Temple', he: 'לילה במקדש' },
    lead: { en: 'Guards and torches, sleeping priests, a fire that is never out, and a knock at the door before dawn.', he: 'שומרים ואבוקות, כהנים ישנים, אש שאינה כבה, ודפיקה בדלת לפני עלות השחר.' } },
  { id: 'shabbat', group: 'special', day: 'shabbat', minutes: 7, stops: 16, cover: 9, load: () => import('./data/shabbat.js'),
    title: { en: 'Shabbat in the Temple', he: 'שבת במקדש' },
    lead: { en: 'From the baking on Friday to the Song at the Sea: trumpets, fresh loaves, and a new watch of priests.', he: 'מן האפייה ביום שישי ועד שירת הים: חצוצרות, לחם טרי ומשמר כהנים חדש.' } },
  { id: 'rosh-chodesh', group: 'special', day: 'rosh-chodesh', minutes: 5, stops: 10, cover: 5, load: () => import('./data/rosh-chodesh.js'),
    title: { en: 'The new month', he: 'ראש חודש' },
    lead: { en: 'Rosh Chodesh: two bulls and forty-eight priests, trumpets over the wine, and a thin moon at the end.', he: 'שני פרים וארבעים ושמונה כהנים, חצוצרות על היין, ולבנה דקה בסוף.' } },
  { id: 'rosh-hashana', group: 'special', day: 'rosh-hashana', minutes: 5, stops: 11, cover: 7, load: () => import('./data/rosh-hashana.js'),
    title: { en: 'Rosh Hashana', he: 'ראש השנה' },
    lead: { en: 'Two witnesses, one word from the court, and a shofar with a golden mouth between two trumpets.', he: 'שני עדים, מילה אחת של בית הדין, ושופר שפיו מצופה זהב בין שתי חצוצרות.' } },
  { id: 'yom-kippur', group: 'special', day: 'yom-kippur', minutes: 6, stops: 14, cover: 5, load: () => import('./data/yom-kippur.js'),
    title: { en: 'Yom Kippur', he: 'יום הכיפורים' },
    lead: { en: 'One man, one day: a night without sleep, the lots, the incense in the Holy of Holies, and the way home.', he: 'איש אחד ויום אחד: לילה בלי שינה, הגורלות, הקטורת לפני ולפנים, והדרך הביתה.' } },
  { id: 'erev-pesach', group: 'special', day: 'erev-pesach', minutes: 5, stops: 13, cover: 4, load: () => import('./data/erev-pesach.js'),
    title: { en: 'The eve of Pesach', he: 'ערב פסח' },
    lead: { en: 'Two loaves on a roof, three crowds with their lambs, and rows of silver and gold bowls passing from hand to hand.', he: 'שתי חלות על הגג, שלוש כיתות עם כבשיהן, ושורות של כסף ושל זהב מיד ליד.' } },
  { id: 'pesach', group: 'special', day: 'pesach', minutes: 5, stops: 11, cover: 8, load: () => import('./data/pesach.js'),
    title: { en: 'Pesach in the Temple', he: 'פסח במקדש' },
    lead: { en: 'The first day of the festival: a court full before dawn, a flute at the altar, and a golden table held up for all to see.', he: 'יום טוב ראשון: עזרה מלאה לפני עלות השחר, חליל לפני המזבח, ושולחן זהב שמגביהים לעיני כולם.' } },
  { id: 'omer', group: 'special', day: 'omer', minutes: 5, stops: 12, cover: 8, load: () => import('./data/omer.js'),
    title: { en: 'The first barley', he: 'העומר' },
    lead: { en: 'A night of reeds, fire and sieves, and a handful of flour that opens the new harvest to everyone.', he: 'לילה של קנים, אש ונפות, וקומץ אחד שמתיר לכולם את התבואה החדשה.' } },
  { id: 'shavuot', group: 'special', day: 'shavuot', minutes: 6, stops: 14, cover: 8, load: () => import('./data/shavuot.js'),
    title: { en: 'Shavuot and the first fruits', he: 'שבועות והביכורים' },
    lead: { en: 'Two loaves waved with two living lambs, and farmers coming up behind an ox with golden horns.', he: 'שתי הלחם מונפות עם שני כבשים חיים, וחקלאים עולים אחרי שור שקרניו זהב.' } },
  { id: 'first-walk', group: 'topic', minutes: 3, stops: 9, cover: 2, load: () => import('./data/first-walk.js'),
    title: { en: 'A first walk through the Temple', he: 'סיור ראשון במקדש' },
    lead: { en: 'From the eastern gate, court after court, to the golden Menorah.', he: 'משער המזרח, עזרה אחר עזרה, ועד מנורת הזהב.' } },
  { id: 'menorah', group: 'topic', minutes: 2, stops: 6, cover: 4, load: () => import('./data/menorah.js'),
    title: { en: 'The Menorah and the incense', he: 'המנורה והקטורת' },
    lead: { en: 'How the incense was made and burned, and how the lamps were lit for the night.', he: 'איך הוכנה הקטורת ואיך הוקטרה, ואיך הודלקו הנרות לקראת הלילה.' } },
  { id: 'offering', group: 'topic', minutes: 3, stops: 7, cover: 2, load: () => import('./data/offering.js'),
    title: { en: 'A person brings an offering', he: 'אדם מביא קרבן' },
    lead: { en: 'What it was like to come up with an offering of thanks or of peace.', he: 'איך היה לעלות אל המקדש עם קרבן תודה או שלמים.' } },
];
