// A citation as a reader meets it: "Yoma 22a" is "Talmud, Yoma 22a", "Tamid 1:2" is "Mishnah Tamid 1:2", "Rambam MK 3:13"
// is "Rambam, Laws of Bringing Offerings 3:13"; in Hebrew תמיד א, ב. What is not recognised stays as written (English).
import { heNum } from './format.js';
import { isHe } from './i18n/index.js';

const T = { middot: 'מידות', tamid: 'תמיד', shekalim: 'שקלים', kelim: 'כלים', parah: 'פרה', yoma: 'יומא', sukkah: 'סוכה', pesachim: 'פסחים', taanit: 'תענית', arachin: 'ערכין', bikkurim: 'ביכורים', berachot: 'ברכות', berakhot: 'ברכות', sotah: 'סוטה', menachot: 'מנחות', zevachim: 'זבחים', sanhedrin: 'סנהדרין', chagigah: 'חגיגה', megillah: 'מגילה', 'rosh hashanah': 'ראש השנה', shabbat: 'שבת', 'bava batra': 'בבא בתרא', keritot: 'כריתות', chullin: 'חולין', avot: 'אבות', kinnim: 'קינים', negaim: 'נגעים', nazir: 'נזיר', temurah: 'תמורה', eruvin: 'עירובין' };
const B = { bereshit: ['Genesis', 'בראשית'], bereishit: ['Genesis', 'בראשית'], shemot: ['Exodus', 'שמות'], vayikra: ['Leviticus', 'ויקרא'], bamidbar: ['Numbers', 'במדבר'], devarim: ['Deuteronomy', 'דברים'], tehillim: ['Psalms', 'תהלים'], psalm: ['Psalm', 'תהלים'], psalms: ['Psalms', 'תהלים'], yechezkel: ['Ezekiel', 'יחזקאל'], '1 kings': ['1 Kings', 'מלכים א'], '2 chronicles': ['2 Chronicles', 'דברי הימים ב'], 'shmuel i': ['1 Samuel', 'שמואל א'] };
const R = { mk: ['Laws of Bringing Offerings', 'מעשה הקרבנות'], tum: ['Laws of the Daily Offerings', 'תמידין ומוספין'], bhb: ['Laws of the Temple', 'בית הבחירה'], khm: ['Laws of the Temple’s Vessels and Priests', 'כלי המקדש'], 'pesulei hamukdashin': ['Laws of Disqualified Offerings', 'פסולי המוקדשין'], bikkurim: ['Laws of First Fruits', 'ביכורים'] };

const strip = (n) => heNum(+n).replace(/[׳״]/g, '');
const cv = (c, v, w, c2) => `${strip(c)}, ${strip(v)}${w ? (c2 ? `–${strip(w)}, ${strip(c2)}` : `–${strip(w)}`) : ''}`;
const VERSE = /^(.+?)\s+(\d+):(\d+)(?:[–-](\d+)(?::(\d+))?)?$/;
const DAF = /^(.+?)\s+(\d+)([ab])(?:[–-](\d+)?([ab]))?$/;
const amud = (a) => (a === 'a' ? 'ע״א' : 'ע״ב');

/** a citation in the interface's language → { text, foreign } (foreign: English words in a Hebrew page) */
export function refName(raw) {
  const s = String(raw || '').trim();
  const he = isHe();
  const put = (en, hb) => (he ? { text: hb, foreign: false } : { text: en, foreign: false });
  let m = DAF.exec(s);
  if (m) {
    const k = m[1].toLowerCase(), name = T[k];
    if (name) {
      const tail = m[5] ? `–${m[4] ? `${strip(m[4])} ` : ''}${amud(m[5])}` : '';
      return put(`Talmud, ${s}`, `${name} ${strip(m[2])} ${amud(m[3])}${tail}`);
    }
  }
  m = VERSE.exec(s);
  if (m) {
    const k = m[1].toLowerCase(), tail = s.slice(m[1].length + 1);
    if (T[k]) return put(`Mishnah ${s}`, `משנה ${T[k]} ${cv(m[2], m[3], m[4], m[5])}`);
    if (B[k]) return put(`${B[k][0]} ${tail}`, `${B[k][1]} ${cv(m[2], m[3], m[4], m[5])}`);
    const r = /^rambam (.+)$/.exec(k);
    if (r && R[r[1]]) return put(`Rambam, ${R[r[1]][0]} ${tail}`, `רמב״ם, הלכות ${R[r[1]][1]} ${cv(m[2], m[3], m[4], m[5])}`);
  }
  return { text: s, foreign: he };
}
