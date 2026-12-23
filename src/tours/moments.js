// "Pick a moment": the hours of the day people ask for, each a place, an hour and a way to look. day: the kind of day it
// needs ('weekday' = any day but Shabbat); the next such day is chosen when today is another. The viewpoints are the
// schedule's own (event) unless given here.
export const MOMENTS = [
  { id: 'dawn', t: 'alot-30', at: [428, 330.5, 0], look: [186, 330.5, 45],
    title: { en: 'Before dawn', he: 'לפני עלות השחר' }, text: { en: 'At the outer steps, in the dark', he: 'ליד המעלות החיצוניות, בחושך' } },
  { id: 'morning', event: 'tamid-blood', t: 'sunrise+3.05', at: [247, 346, 16], look: [234, 338, 19.5],
    title: { en: 'Morning offering', he: 'תמיד של שחר' }, text: { en: 'The first lamb of the day', he: 'הכבש הראשון של היום' } },
  { id: 'incense', event: 'ketoret-morning', t: 'sunrise+63.9', look: [134, 330, 25],
    title: { en: 'Incense', he: 'הקטורת' }, text: { en: 'Inside the Sanctuary', he: 'בתוך ההיכל' } },
  { id: 'midday', event: 'private-offerings', t: 'd5', day: 'weekday',
    title: { en: 'Midday offerings', he: 'קרבנות הצהריים' }, text: { en: 'People bring their own offerings', he: 'אנשים מביאים את קרבנותיהם' } },
  { id: 'afternoon', event: 'afternoon-song', t: 'd9.68', day: 'weekday',
    title: { en: 'Afternoon offering', he: 'תמיד של בין הערביים' }, text: { en: 'The Levites sing once more', he: 'הלויים שרים שוב' } },
  { id: 'menorah', event: 'menorah-lighting', t: 'd9.314', look: { el: 'heichal.menorah', f: [0.5, 0.5, 0.9] },
    title: { en: 'Lighting the Menorah', he: 'הדלקת המנורה' }, text: { en: 'The lamps are lit for the night', he: 'הנרות נדלקים לקראת הלילה' } },
  { id: 'night', event: 'ish-har-habayit', t: 'tzeit+90',
    title: { en: 'Night watch', he: 'משמרות הלילה' }, text: { en: 'Guards, torches and stars', he: 'שומרים, אבוקות וכוכבים' } },
  { id: 'shabbat', event: 'song-shabbat', t: 'sunrise+93', day: 'shabbat',
    title: { en: 'Shabbat', he: 'שבת' }, text: { en: 'The song of the Sabbath day', he: 'מזמור שיר ליום השבת' } },
  { id: 'rosh-chodesh', event: 'rc-musaf-limbs', t: 'sunrise+140', day: 'rosh-chodesh',
    title: { en: 'Rosh Chodesh', he: 'ראש חודש' }, text: { en: 'The new month, with more offerings', he: 'חודש חדש וקרבנות נוספים' } },
];
