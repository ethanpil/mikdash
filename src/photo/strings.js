// Every word the photo mode shows, in both languages.
export const STRINGS = {
  en: {
    dir: 'ltr',
    title: 'Photo',
    reading: 'Reading the scene…',
    building: 'Preparing the light…',
    shaders: 'Preparing the graphics card…',
    drawing: (n, of) => `Sharpening the picture: ${n} of ${of}`,
    first: 'Following the first rays…',
    done: 'The picture is finished',
    save: 'Save picture',
    saved: 'Picture saved',
    notSaved: 'The picture could not be saved. Try again.',
    back: 'Back to the walk',
    tier: 'Photo mode follows every ray of light, which needs a strong graphics card. Choose a higher quality in Settings, then open it again.',
    device: 'This device’s graphics cannot make a photo: it lacks the precise textures that following the light needs.',
    failed: 'The photo could not be made here. The walk goes on as before.',
  },
  he: {
    dir: 'rtl',
    title: 'צילום',
    reading: 'קורא את הסצנה…',
    building: 'מכין את האור…',
    shaders: 'מכין את כרטיס המסך…',
    drawing: (n, of) => `התמונה מתחדדת: ${n} מתוך ${of}`,
    first: 'עוקב אחר הקרניים הראשונות…',
    done: 'התמונה מוכנה',
    save: 'שמירת התמונה',
    saved: 'התמונה נשמרה',
    notSaved: 'לא ניתן היה לשמור את התמונה. נסו שוב.',
    back: 'חזרה לסיור',
    tier: 'מצב הצילום עוקב אחר כל קרן אור ודורש כרטיס מסך חזק. בחרו איכות גבוהה יותר בהגדרות ופתחו אותו שוב.',
    device: 'כרטיס המסך של מכשיר זה אינו יכול ליצור צילום: חסרים בו המרקמים המדויקים הדרושים למעקב אחר האור.',
    failed: 'לא ניתן היה ליצור כאן צילום. הסיור ממשיך כרגיל.',
  },
};

/** the page's language: <html lang> (Hebrew when it starts with "he") */
export const strings = (lang = document.documentElement.lang) => (/^(he|iw)\b/i.test(lang || '') ? STRINGS.he : STRINGS.en);
