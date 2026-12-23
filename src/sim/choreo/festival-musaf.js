// The musaf of the festivals (Bamidbar 28–29; Rambam TuM 7–10; docs/decisions/festivals.md "The musaf"). Serves
// fest-musaf-slaughter, -goat, -flaying, -limbs; the song is libation-song's (g3/song.js reads festConcert). Its figures
// are made on the first date that has a festival's musaf: an ordinary day carries none.
import musaf from './g7/festival.js';

export default { id: 'festival-musaf', lays: true, ...musaf };
