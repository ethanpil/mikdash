// The guided tours. A tour is data (./data/<id>.js, loaded when it starts): an ordered list of stops, each with a place,
// an hour, one to three short sentences in English and Hebrew and the sources they rest on. engine.js runs them.
//   stop = { title, text: { en, he }, sources: [ref…], t: a time spec (ctx.time.resolve), event?: a schedule id (its
//            own viewpoint, and "More about this"), at?: [X, Y, Z] site amot, heading?, pitch?, look?: [X, Y, Z],
//            walk?: true (walk here from the last stop; otherwise a short fade) }
//            stay?: the least seconds to stand here (what happens takes that long: arrive just before it starts)
//   cover: the stop that is the tour's picture (tools/bake/ui-pictures.mjs; the first when missing)
export const TOURS = [
  { id: 'morning', minutes: 6, stops: 10, load: () => import('./data/morning.js'),
    title: { en: 'The morning offering', he: 'קרבן התמיד של שחר' },
    lead: { en: 'From the lottery before dawn to the song of the Levites: how every day began.', he: 'מן הפיס שלפני עלות השחר ועד שירת הלויים: כך התחיל כל יום.' } },
  { id: 'first-walk', minutes: 6, stops: 9, cover: 2, load: () => import('./data/first-walk.js'),
    title: { en: 'A first walk through the Temple', he: 'סיור ראשון במקדש' },
    lead: { en: 'From the eastern gate, court after court, to the golden Menorah.', he: 'משער המזרח, עזרה אחר עזרה, ועד מנורת הזהב.' } },
  { id: 'menorah', minutes: 4, stops: 6, cover: 4, load: () => import('./data/menorah.js'),
    title: { en: 'The Menorah and the incense', he: 'המנורה והקטורת' },
    lead: { en: 'How the incense was made and burned, and how the lamps were lit for the night.', he: 'איך הוכנה הקטורת ואיך הוקטרה, ואיך הודלקו הנרות לקראת הלילה.' } },
  { id: 'offering', minutes: 4, stops: 7, cover: 2, load: () => import('./data/offering.js'),
    title: { en: 'A person brings an offering', he: 'אדם מביא קרבן' },
    lead: { en: 'What it was like to come up with an offering of thanks or of peace.', he: 'איך היה לעלות אל המקדש עם קרבן תודה או שלמים.' } },
];
