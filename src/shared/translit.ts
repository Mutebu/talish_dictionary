// Talysh text rules shared by the data build and the app, so index keys always agree.

const PAIRS: [string, string][] = [
  ['а', 'a'], ['б', 'b'], ['в', 'v'], ['г', 'q'], ['ғ', 'ğ'], ['д', 'd'], ['е', 'e'], ['ә', 'ə'], ['ж', 'j'],
  ['з', 'z'], ['и', 'i'], ['ы', 'ı'], ['ј', 'y'], ['к', 'k'], ['ҝ', 'g'], ['л', 'l'], ['м', 'm'], ['н', 'n'],
  ['о', 'o'], ['ө', 'ö'], ['п', 'p'], ['р', 'r'], ['с', 's'], ['т', 't'], ['у', 'u'], ['ү', 'ü'], ['ф', 'f'],
  ['х', 'x'], ['һ', 'h'], ['ч', 'ç'], ['ҹ', 'c'], ['ш', 'ş'],
];
const C2L = new Map(PAIRS);
const L2C = new Map(PAIRS.map(([c, l]) => [l, c]));
// Letters from a Russian keyboard that Talysh Cyrillic does not use.
const RU: Record<string, string> = { й: 'ј', э: 'е', ё: 'јо', ю: 'ју', я: 'јә', ц: 'тс', щ: 'ш', ъ: '', ь: '' };

export const hasCyrillic = (s: string) => /[\u0400-\u04FF]/.test(s);
export const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);

/** Lower-case and unify look-alike characters (Latin ə inside Cyrillic, dotted I, combining marks). */
export function clean(s: string): string {
  s = s.normalize('NFC').replace(/İ/g, 'i').toLowerCase()
    .replace(/i\u0307/g, 'i').replace(/[\u0300\u0301]/g, '').replace(/[’‘`´]/g, "'").replace(/[–—‑]/g, '-');
  s = hasCyrillic(s) ? s.replace(/ə/g, 'ә') : s.replace(/ә/g, 'ə');
  return s.replace(/\s+/g, ' ').trim();
}

export function toLatin(s: string): string {
  let out = '';
  for (const ch of clean(s)) out += C2L.get(ch) ?? (ch in RU ? [...RU[ch]].map((c) => C2L.get(c)).join('') : ch);
  return out;
}

export function toCyrillic(s: string): string {
  if (hasCyrillic(s)) return clean(s);
  let out = '';
  for (const ch of clean(s)) out += L2C.get(ch) ?? ch;
  return out;
}

/** Talysh Wikipedia spelling (y=ı, j=y, c=ç, g=q, š, ž, ǧ) to the Azerbaijani-style Latin used here. */
export function fromWikiLatin(s: string): string {
  const M: Record<string, string> = { y: 'ı', j: 'y', c: 'ç', ç: 'c', č: 'ç', g: 'q', š: 'ş', ž: 'j', ǧ: 'ğ', á: 'ə', ú: 'u' };
  return [...clean(s)].map((c) => M[c] ?? c).join('');
}

const FOLD: Record<string, string> = {
  ə: 'e', ı: 'i', y: 'i', ş: 's', š: 's', ç: 'c', č: 'c', ğ: 'g', q: 'g', ǧ: 'g', x: 'h', ž: 'j', ö: 'o', ü: 'u',
  â: 'a', á: 'a', ā: 'a', ē: 'e', ê: 'e', î: 'i', ī: 'i', û: 'u', ū: 'u', ú: 'u', ô: 'o', w: 'v',
};

/** Loose key: equal for every reasonable way of typing the same word on any of the usual keyboards. */
export function searchKey(s: string): string {
  let out = '';
  for (const ch of toLatin(s)) {
    if (/[\s\-'.()?!,]/.test(ch)) continue;
    out += FOLD[ch] ?? ch;
  }
  return out;
}

/** Infinitives are written both -ey (кардеј) and -e (карде); give the other spelling, if any. */
export function infinitiveVariant(lat: string): string | null {
  if (/ey$/.test(lat)) return lat.slice(0, -1);
  if (/[^aeəiıou]e$/.test(lat)) return lat + 'y';
  return null;
}
