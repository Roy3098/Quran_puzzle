import { Q, JZ, PG, AR, BSM } from '../data/quranData';
import type { AyahRef } from '../types';

export { Q, JZ, PG, AR, BSM };

// Gabungkan tanda waqaf yang berdiri sendiri ke kata sebelumnya; teks tetap utuh.
const MK = /^[\u0610-\u061A\u06D6-\u06DC\u06DE\u06E9\u06EA-\u06ED]+$/;

export function toks(t: string): string[] {
  const o: string[] = [];
  let pre = '';
  for (const w of t.split(' ')) {
    if (!w) continue;
    if (MK.test(w)) {
      if (o.length) o[o.length - 1] += ' ' + w;
      else pre += w + ' ';
    } else {
      o.push(pre + w);
      pre = '';
    }
  }
  return o;
}

export const ALL: AyahRef[] = [];
export const OFF: number[] = [0];

Q.forEach(([, ayahs], si) => {
  ayahs.forEach((t, i) => ALL.push({ s: si + 1, i: i + 1, t }));
  OFF.push(ALL.length);
});

export const ord = (s: number, a: number): number => OFF[s - 1] + a;

export const PS: number[] = PG.map(([s, a]) => ord(s, a));
export const JS: number[] = JZ.map(([s, a]) => ord(s, a));

export const juzOf = (p: number): number => {
  let j = 1;
  while (j < 30 && JS[j] <= PS[p - 1]) j++;
  return j;
};

export const JP: number[][] = Array.from({ length: 30 }, () => []);
for (let p = 1; p <= 604; p++) {
  JP[juzOf(p) - 1].push(p);
}

export const SP: [number, number][] = [];
for (let s = 1; s <= 114; s++) {
  const findPage = (o: number): number => {
    let p = 1;
    while (p < 604 && PS[p] <= o) p++;
    return p;
  };
  SP[s] = [findPage(OFF[s - 1] + 1), findPage(OFF[s])];
}

export const PSU: number[][] = Array.from({ length: 605 }, () => []);
for (let s = 1; s <= 114; s++) {
  for (let p = SP[s][0]; p <= SP[s][1]; p++) {
    PSU[p].push(s);
  }
}

export const ID_SURAH_NAMES: string[] = [
  'Al-Fatihah',
  'Al-Baqarah',
  'Ali ‘Imran',
  'An-Nisa’',
  'Al-Ma’idah',
  'Al-An’am',
  'Al-A’raf',
  'Al-Anfal',
  'At-Taubah',
  'Yunus',
  'Hud',
  'Yusuf',
  'Ar-Ra’d',
  'Ibrahim',
  'Al-Hijr',
  'An-Nahl',
  'Al-Isra’',
  'Al-Kahfi',
  'Maryam',
  'Taha',
  'Al-Anbiya’',
  'Al-Hajj',
  'Al-Mu’minun',
  'An-Nur',
  'Al-Furqan',
  'Asy-Syu’ara’',
  'An-Naml',
  'Al-Qasas',
  'Al-‘Ankabut',
  'Ar-Rum',
  'Luqman',
  'As-Sajdah',
  'Al-Ahzab',
  'Saba’',
  'Fatir',
  'Yasin',
  'As-Saffat',
  'Sad',
  'Az-Zumar',
  'Gafir',
  'Fussilat',
  'Asy-Syura',
  'Az-Zukhruf',
  'Ad-Dukhan',
  'Al-Jasiyah',
  'Al-Ahqaf',
  'Muhammad',
  'Al-Fath',
  'Al-Hujurat',
  'Qaf',
  'Az-Zariyat',
  'At-Tur',
  'An-Najm',
  'Al-Qamar',
  'Ar-Rahman',
  'Al-Waqi’ah',
  'Al-Hadid',
  'Al-Mujadalah',
  'Al-Hasyr',
  'Al-Mumtahanah',
  'As-Saff',
  'Al-Jumu’ah',
  'Al-Munafiqun',
  'At-Tagabun',
  'At-Talaq',
  'At-Tahrim',
  'Al-Mulk',
  'Al-Qalam',
  'Al-Haqqah',
  'Al-Ma’arij',
  'Nuh',
  'Al-Jinn',
  'Al-Muzzammil',
  'Al-Muddassir',
  'Al-Qiyamah',
  'Al-Insan',
  'Al-Mursalat',
  'An-Naba’',
  'An-Nazi’at',
  '‘Abasa',
  'At-Takwir',
  'Al-Infitar',
  'Al-Mutaffifin',
  'Al-Insyiqaq',
  'Al-Buruj',
  'At-Tariq',
  'Al-A’la',
  'Al-Gasyiyah',
  'Al-Fajr',
  'Al-Balad',
  'Asy-Syams',
  'Al-Lail',
  'Ad-Duha',
  'Asy-Syarh',
  'At-Tin',
  'Al-‘Alaq',
  'Al-Qadr',
  'Al-Bayyinah',
  'Az-Zalzalah',
  'Al-‘Adiyat',
  'Al-Qari’ah',
  'At-Takasur',
  'Al-‘Asr',
  'Al-Humazah',
  'Al-Fil',
  'Quraisy',
  'Al-Ma’un',
  'Al-Kausar',
  'Al-Kafirun',
  'An-Nasr',
  'Al-Masad',
  'Al-Ikhlas',
  'Al-Falaq',
  'An-Nas',
];

export const sName = (s: number): string => ID_SURAH_NAMES[s - 1] || Q[s - 1][0];

export const pageAyahs = (p: number): AyahRef[] => {
  const start = PS[p - 1] - 1;
  const end = p < 604 ? PS[p] - 1 : ALL.length;
  return ALL.slice(start, end);
};

export const pageOfAyah = (s: number, a: number): number => {
  const o = ord(s, a);
  let p = 1;
  while (p < 604 && PS[p] <= o) p++;
  return p;
};

export const snm = (p: number): string => AR[ALL[PS[p - 1] - 1].s - 1];

export const juzSur = (j: number): number[] => {
  const out: number[] = [];
  JP[j - 1].forEach((p) =>
    PSU[p].forEach((s) => {
      if (!out.includes(s)) out.push(s);
    }),
  );
  return out;
};

const pools: Record<number, string[]> = {};
export const poolOf = (j: number): string[] => {
  if (!pools[j]) {
    pools[j] = [...new Set(ALL.slice(JS[j - 1] - 1, JS[j] - 1).flatMap((a) => toks(a.t)))];
  }
  return pools[j];
};

export const rng = (a: number, b: number): number[] =>
  Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const ar = (n: number | string): string =>
  String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export const strip = (t: string): string =>
  t.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');

export const wlen = (t: string): number => strip(t).replace(/\s/g, '').length;

export const QARI: [string, string, string][] = [
  ['Alafasy_128kbps', 'Mishary Alafasy', ''],
  ['Husary_128kbps', 'Mahmoud Khalil Al-Husary', 'pelan dan jelas'],
  ['Minshawy_Murattal_128kbps', 'Muhammad Siddiq Al-Minshawi', 'pelan dan jelas'],
  ['Abdul_Basit_Murattal_192kbps', 'Abdul Basit Abdus Samad', ''],
  ['Abdurrahmaan_As-Sudais_192kbps', 'Abdurrahman As-Sudais', ''],
  ['Saood_ash-Shuraym_128kbps', 'Saud Asy-Syuraim', ''],
  ['Ghamadi_40kbps', 'Saad Al-Ghamdi', ''],
  ['Hudhaify_128kbps', 'Ali Al-Hudzaifi', ''],
  ['Muhammad_Ayyoub_128kbps', 'Muhammad Ayyub', ''],
  ['Abu_Bakr_Ash-Shaatree_128kbps', 'Abu Bakr Asy-Syatri', ''],
  ['Hani_Rifai_192kbps', 'Hani Ar-Rifai', ''],
  ['Abdullah_Basfar_192kbps', 'Abdullah Basfar', ''],
];
