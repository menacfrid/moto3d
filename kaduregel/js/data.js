'use strict';
/* Teams, players, fields, weather and texts. Team 0 is always the player's team. */

const TRAITS = {
  gk:     { nick: 'הידיים' },
  wall:   { nick: 'החומה', tack: 1.35 },
  fast:   { nick: 'הזריז', spd: 1.07 },
  engine: { nick: 'המתמיד', stam: 1.7 },
  sniper: { nick: 'הצלף', acc: 0.5 },
  cannon: { nick: 'התותח', shot: 1.15 }
};
// roster order matches FORM: goalkeeper, 2 defenders, wide mid, centre mid, wide mid, forward
const SLOT_TRAITS = ['gk', 'wall', 'wall', 'fast', 'engine', 'sniper', 'cannon'];

const TEAMS_DB = [
  { name: 'הבחורים', css: '#2f6fe0', color: 0x2f6fe0, gk: 0x22b07a, beard: 0, str: 2, field: 'grass',
    names: ['שלוימי', 'בערל', 'הערשי', 'יענקי', 'זלמי', 'לייבי', 'מענדי'] },
  { name: 'האברכים', css: '#d63b3b', color: 0xd63b3b, gk: 0xf08a1c, beard: 1, str: 1, field: 'grass',
    names: ['נחום', 'פייבל', 'געצל', 'זושא', 'חיים', 'איצ׳ה', 'ברוך'] },
  { name: 'נשרי הישיבה', css: '#8a45c9', color: 0x8a45c9, gk: 0xf2d21f, beard: 0, str: 2, field: 'asphalt',
    names: ['נפתלי', 'מאיר', 'שייע', 'פיני', 'קלמן', 'טוביה', 'ליפא'] },
  { name: 'אריות הכולל', css: '#f08a1c', color: 0xf08a1c, gk: 0x2f6fe0, beard: 1, str: 3, field: 'grass',
    names: ['גדליה', 'וועלוול', 'שרגא', 'אהר׳לה', 'בנצי', 'יואלי', 'מוטי'] },
  { name: 'זריזי הקריה', css: '#e8c81a', color: 0xe8c81a, gk: 0x8a45c9, beard: 0, str: 2, spdAdj: 0.35, field: 'asphalt',
    names: ['דובי', 'ציקי', 'שמעיה', 'עזריאל', 'מיילך', 'לייזר', 'אשר'] },
  { name: 'גיבורי השטיבל', css: '#16a3a3', color: 0x16a3a3, gk: 0xd63b3b, beard: 1, str: 1, field: 'sand',
    names: ['שמוליק', 'אברומי', 'נוחי', 'איציק', 'הלל', 'עקיבא', 'ראובן'] },
  { name: 'זקני בית המדרש', css: '#8d99a6', color: 0x8d99a6, gk: 0x16a3a3, beard: 2, str: 0, spdAdj: -0.55, errAdj: -1.0, field: 'grass',
    names: ['ר׳ זעליג', 'ר׳ פסח', 'ר׳ אנשיל', 'ר׳ יקותיאל', 'ר׳ מנשה', 'ר׳ שבתי', 'ר׳ גרונם'] },
  { name: 'תלמידי המשגיח', css: '#7a1f3d', color: 0x7a1f3d, gk: 0xe8c81a, beard: 1, str: 4, field: 'grass',
    names: ['אלחנן', 'שמחה', 'נתן', 'גרשון', 'עמרם', 'יחזקאל', 'אוריאל'] }
];
TEAMS_DB.forEach(t => { t.roster = t.names.map((n, i) => [n, SLOT_TRAITS[i]]); });

const BEARDS = [
  [0x5a3d25, 0x2a1d14, 0x7a4a22, 0x3b2a1c, 0x8a5a2c, 0x4a3524, 0x6b4423],   // young: short
  [0x2a1d14, 0x4d4d52, 0x1c1c1f, 0x6a6a70, 0x3b2a1c, 0x2a1d14, 0x55402c],   // married: long
  [0xf2f2f2, 0xdcdcdc, 0xffffff, 0xc9c9c9, 0xeeeeee, 0xd5d5d5, 0xf7f7f7]    // elders: white, longest
];
const BEARD_LEN = [1.0, 1.55, 1.9];

const FIELDS = {
  grass:   { name: 'חצר הישיבה',  fr: 0.9, bounce: 0.5,  spd: 1,    a: '#2f9449', b: '#2a8140', line: '#ffffff', out: 0xd8cba6 },
  asphalt: { name: 'מגרש האספלט', fr: 0.5, bounce: 0.68, spd: 1.02, a: '#6f747c', b: '#686d75', line: '#f2d21f', out: 0x9a9da3 },
  sand:    { name: 'מגרש החול',   fr: 1.9, bounce: 0.28, spd: 0.93, a: '#dcc48a', b: '#d4bb7e', line: '#ffffff', out: 0xc9b274 }
};
const CONDS = {
  clear: { name: 'יום בהיר',   sky: 0x9fd4ff, hemi: 0.85, sun: 0.75, fr: 1,    spd: 1,    grip: 1 },
  rain:  { name: 'גשם',        sky: 0x7f8e9c, hemi: 0.7,  sun: 0.35, fr: 0.62, spd: 0.98, grip: 0.45 },
  wind:  { name: 'רוח',        sky: 0xa9cfe8, hemi: 0.85, sun: 0.7,  fr: 1,    spd: 1,    grip: 1 },
  snow:  { name: 'שלג',        sky: 0xcfd8e0, hemi: 0.95, sun: 0.4,  fr: 1.5,  spd: 0.94, grip: 0.6 },
  night: { name: 'משחק לילה',  sky: 0x0b1430, hemi: 0.72, sun: 0.5, fr: 1,    spd: 1,    grip: 1 }
};

const DIFFS = {
  easy: { name: 'קל',     spd: 7.9, err: 2.6, steal: 1.6, gk: 0.58, shoot: 1.8, press: false, foul: 0.05 },
  mid:  { name: 'בינוני', spd: 8.6, err: 1.7, steal: 2.6, gk: 0.72, shoot: 3.0, press: true,  foul: 0.08 },
  hard: { name: 'קשה',    spd: 9.0, err: 1.25, steal: 3.4, gk: 0.84, shoot: 3.6, press: true,  foul: 0.1 }
};

// home positions for a team attacking +x
const FORM = [
  { role: 'gk', x: -40.4, z: 0 },
  { role: 'df', x: -27, z: -9 },
  { role: 'df', x: -27, z: 9 },
  { role: 'mf', x: -12, z: -15 },
  { role: 'cm', x: -15, z: 0 },
  { role: 'mf', x: -12, z: 15 },
  { role: 'fw', x: 3, z: 0 }
];

const TXT = {
  goalGood: ['יישר כוח!', 'מזל טוב!', 'אשריכם!', 'שכוייח!', 'איזו בעיטה!', 'זה נכנס כמו קושיה טובה'],
  goalBad: ['גם זו לטובה…', 'לא נורא, ממשיכים בשמחה', 'העיקר לא לפחד כלל'],
  save: ['הצלה!', 'איזה ידיים!', 'השוער ער כמו בליל שבועות'],
  post: ['קורה!', 'אוי, הקורה!'],
  steal: ['חטיפה יפה!', 'לקח לו בעדינות'],
  cat: 'חתול במגרש!',
  mash: 'המשגיח עובר – כולם עומדים יפה!',
  kugel: 'קוגל כוח במגרש!',
  cholent: 'מישהו שכח סיר צ׳ולנט…',
  rounds: ['רבע גמר', 'חצי גמר', 'גמר']
};
