// F. Aboszoda's Russian/English/Azerbaijani/Persian → Talysh dictionaries.
import { DatabaseSync } from 'node:sqlite';
import { clean, hasArabic } from '../../src/shared/translit.ts';
import { fixAzerbaijani } from './dict2013.ts';
import type { DialectTag, ForeignEntry, Lang, Pos, Segment } from '../types.ts';

const T = 'а-яёәғһҹјөүҝ';
const POS: Record<string, Record<string, Pos>> = {
  ru: { 'м.': 'noun', 'ж.': 'noun', 'ср.': 'noun', 'прил.': 'adj', 'сов.': 'verb', 'несов.': 'verb', 'нареч.': 'adv', 'числ.': 'num', 'мест.': 'pron', 'предлог': 'prep', 'союз': 'conj', 'межд.': 'intj', 'част.': 'part' },
  en: { п: 'noun', и: 'noun', n: 'noun', v: 'verb', а: 'adj', a: 'adj', adv: 'adv', adj: 'adj', prep: 'prep', conj: 'conj', pron: 'pron', int: 'intj', num: 'num' },
  az: { 'и.': 'noun', 'с.': 'adj', 'ф.': 'verb', 'з.': 'adv', 'ә.': 'pron', 'с.-з.': 'adj', 'нид.': 'intj', 'әд.': 'part', 'бағл.': 'conj', 'м.': 'num' },
  fa: { 'и.': 'noun', 'с.': 'adj', 'ф.': 'verb', 'з.': 'adv', 'ш.': 'name', 'ә.': 'pron', 'ном.': 'name', 'бағл.': 'conj', 'нид.': 'intj' },
};
const PLACES: [RegExp, DialectTag][] = [
  [/^әсалым/, { area: 'centre', place: 'Asalem' }], [/^фумән/, { area: 'south', place: 'Fuman' }],
  [/^амбуро|^анбәро/, { area: 'north', place: 'Anbaran' }], [/^масал/, { area: 'north', place: 'Masally' }],
  [/^осторо/, { area: 'north', place: 'Astara' }], [/^ланкон/, { area: 'north', place: 'Lankaran' }], [/^лик/, { area: 'north', place: 'Lerik' }],
];

const AZ_UPPER = 'A-ZÇƏӘÖÜĞŞİI';
const azLower = (s: string) => s.replace(/İ/g, 'i').replace(/I/g, 'ı').replace(/Ә/g, 'ə').toLowerCase().replace(/ә/g, 'ə').replace(/i\u0307/g, 'i');
/** This table was lower-cased with English rules: "i" + dot is Azerbaijani i, a bare "i" is ı. */
const azHead = (s: string) => s.normalize('NFD').replace(/i\u0307/g, '\u0001').normalize('NFC').replace(/i/g, 'ı').replace(/\u0001/g, 'i').replace(/ә/g, 'ə').trim();
export const faHead = (s: string) => s.normalize('NFKC').replace(/\)[^()]*\(|\([^()]*\)|[()].*$/g, '').replace(/ھ|ہ/g, 'ه').replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u0652\u0640]|[a-zа-яә\d]+/gi, '').replace(/\s+/g, ' ').trim();

/** Persian inside entries is stored as visual glyphs, right to left: turn each word round again. */
export const unscramble = (s: string) => faHead(s.trim().split(/\s+/).map((w) => (/[\uFB50-\uFEFC]/.test(w) ? [...w].reverse().join('') : w)).join(' '));

function head(lang: Lang, raw: string): string {
  if (lang === 'az') return fixAzerbaijani(azHead(raw));
  if (lang === 'fa') return faHead(raw);
  const s = clean(raw.replace(/\u00B4/g, '')).replace(/\s+[ivx]+\s*$/i, lang === 'en' ? '' : '$&');
  return s.replace(/[\s,.:]+$/, '').replace(/(?<=[а-яё])\d+$/, '').replace(/^a, a$/, 'a');
}

type Join = (token: string) => string;
/** Usage and subject labels that are also ordinary Talysh words: "китоб." is "literary", "зывон." is "linguistics". */
const LABEL_WORDS = new Set(['китоб', 'зывон', 'канә', 'мәҹ', 'гәп', 'диал', 'тар', 'дин', 'мус', 'зоол', 'бот', 'тәб', 'анат', 'дыјо', 'кыштә', 'әдәб', 'шахм', 'астр', 'ким', 'физ', 'тех', 'һәрби', 'сијос', 'фәлс', 'идм', 'ҹәм', 'сых', 'ном', 'хыс', 'курмә', 'тәсв', 'нотәмом', 'шер', 'надир', 'мәсәл', 'есәт', 'вәрз', 'шаир', 'аш', 'тарых', 'килсә', 'теәтр', 'рабитә', 'ком', 'зәрф', 'фот', 'дәфт', 'ел']);

export function parseEntry(lang: Lang, rawHead: string, rawText: string, join: Join): ForeignEntry {
  const faSee: string[] = [];
  if (lang === 'fa') rawText = rawText.replace(/дијәкә:?\s*([^;.\[а-яәa-z]*)/gi, (_m, to: string) => {
    const words = unscramble(to.replace(/[\d()|]/g, ' ')).split(' ').filter((w) => /[\u0600-\u06FF]/.test(w));
    if (words.length) faSee.push(words.join(''), words.toReversed().join(''));         // headwords are stored without spaces
    return '';
  });
  let s = clean(rawText.normalize('NFKC'));
  s = s.replace(/и\.\s*ҹ\.\s*[ғч]\.?/g, '').replace(/мн\.\s*нет/g, '').replace(new RegExp(`([${T}])-\\s+(?=[${T}])`, 'g'), '$1-');
  s = s.replace(new RegExp(`[${T}]+(?:-[${T}]+)+`, 'g'), (w) => join(w));
  const e: ForeignEntry = { lang, head: head(lang, rawHead), segments: [], see: faSee };

  // Cross-references: "дијәкә: narındiş"
  s = s.replace(/дијәкә:?\s*([^;.)]*)/g, (_m, to: string) => {
    const t = lang === 'az' ? azLower(to) : to;
    if (t.trim()) e.see.push(t.replace(/\s*\d+$/, '').trim());
    return '';
  });

  let sense = 0, rank = 0;
  // Senses are numbered "1.", "2)", "3 "; meanings are divided by ; and ,
  const parts = s.replace(/\([^()]*$/, '').split(/(\([^()]*\))/);
  let text = '', pos: Pos | undefined; const notes: string[] = [];
  for (const p of parts) text += p.startsWith('(') && p.endsWith(')') ? `\u0002${notes.push(p.slice(1, -1)) - 1}\u0003` : p;
  text = text.replace(/(^|[\s;.,])(\d{1,2})(?:\)|\.|(?=\s))/g, '$1\u0004');
  const blocks = text.split('\u0004').map((b) => b.split(/[;,:]|\/\/|\|\|/).filter((p) => p.trim()));
  const last = blocks.findLast((b) => b.length)?.at(-1);
  for (const block of blocks) {
    let first = true;
    for (const piece of block) {
      let p = piece.trim();
      const map = POS[lang];
      for (let m; (m = /^(\S+)\s+/.exec(p + ' ')); ) {                                 // leading part-of-speech and subject labels
        const w = m[1];
        if (map[w] && (first || w.endsWith('.'))) { pos = map[w]; e.pos ??= pos; }
        else if (!new RegExp(`^[${T}-]{1,9}\\.(?:-?[${T}]+\\.)*$`).test(w) || (p.length <= w.length && first === false)) break;
        p = p.slice(m[0].length).trim();
        first = false;
        if (!p) break;
      }
      first = false;
      if (LABEL_WORDS.has(p.replace(/\.$/, '')) && p.endsWith('.') && (piece !== last || e.see.length)) continue;
      const ids = [...p.matchAll(/\u0002(\d+)\u0003/g)].map((m) => notes[Number(m[1])]), noteFirst = p.startsWith('\u0002');
      p = p.replace(/\u0002\d+\u0003/g, ' ').replace(/[.!?»«"“”*]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!p) continue;
      rank++;
      if (!new RegExp(`^[${T}][${T}' -]*$`).test(p) || p.split(' ').length > 4) continue;   // example or foreign text
      const seg: Segment = { cyr: p.replace(/^-+|-+$/g, '').trim(), rank, sense, pos };
      for (const n of ids) {
        const d = new RegExp(`([${T}-]+)\\s+(?:ләһҹә|шивә)`).exec(n.replace(/(\S)-\s*(?=\S)/g, '$1'));
        const place = d && PLACES.find(([re]) => re.test(d[1]));
        if (place) seg.dialect = place[1];
        else if (!noteFirst && !hasArabic(n) && !/[a-z\d~]/.test(n) && n.split(' ').length >= 4) seg.def ??= n.replace(/\s*,\s*$/, '').trim();
      }
      if (seg.cyr) e.segments.push(seg);
    }
    if (rank) sense++;
  }
  // "literary; plural of …": only a label, nothing translated
  if (lang === 'fa' && e.segments.length === 1 && LABEL_WORDS.has(e.segments[0].cyr) && s.includes('сых.')) e.segments = [];
  return e;
}

const FA_CONS: Record<string, string> = {
  ب: 'b', پ: 'p', ت: 't', ث: 's', ج: 'j', چ: 'č', خ: 'x', د: 'd', ذ: 'z', ر: 'r', ز: 'z', ژ: 'ž', س: 's', ش: 'š', ص: 's', ض: 'z',
  ط: 't', ظ: 'z', ف: 'f', ق: 'q', غ: 'q', ک: 'k', گ: 'g', ل: 'l', م: 'm', ن: 'n',
};
const faBones = (w: string) => [...w].map((c) => FA_CONS[c] ?? '').join('').replace(/(.)\1/g, '$1');
const latBones = (w: string) => w.toLowerCase().replace(/[^bptsjčxdzržšfqkglmn]/g, '').replace(/(.)\1/g, '$1');

/** Persian entries that ran together: "… glyphs [translit] и. …". The transliteration tells how many words belong to the headword. */
function* faRows(rs: { word: string; translate: string }[]): Generator<{ word: string; translate: string }> {
  const re = new RegExp(`((?:[\\u0600-\\u06FF\\uFB50-\\uFEFC]+\\s+){1,8})\\[([^\\]\\[]{2,40})\\]\\s*(?=(?:i{1,3}\\s+)?(?:\\d\\.\\s*)?(?:(?:[ифсзш]|бағл|нид|ном)\\.|фел))`, 'g');
  for (const r of rs) {
    let word = r.word, from = 0;
    for (const m of r.translate.matchAll(re)) {
      const glyphs = m[1].trim().split(/\s+/), bones = latBones(m[2].split('|')[0]);
      let take = 0;
      for (let k = 1; k <= Math.min(4, glyphs.length) && !take; k++) {
        const tail = glyphs.slice(-k).map(unscramble);
        for (const h of [tail, tail.toReversed()]) if (bones && faBones(h.join('')) === bones) { take = k; break; }
      }
      if (!take) continue;
      const tail = glyphs.slice(-take).map(unscramble);
      const next = faBones(tail.join('')) === bones ? tail.join('') : tail.toReversed().join('');
      const own = m.index! + m[1].length - glyphs.slice(-take).join(' ').length - 1;
      yield { word, translate: r.translate.slice(from, Math.max(from, own)) };
      word = next; from = m.index! + m[0].length;
    }
    yield { word, translate: r.translate.slice(from) };
  }
}

/** Entries that ran into the previous one: "… . ÇÖNMƏK гәп. ф. гардеј; …" */
function* rows(lang: Lang, rs: { word: string; translate: string }[]): Generator<{ word: string; translate: string }> {
  if (lang === 'fa') { yield* faRows(rs); return; }
  if (lang === 'ru') {
    const ru = /(?:^|\s)(?=[А-ЯЁ]{2}[А-ЯЁ\u00B4\u0300\u0301-]+\s+(?:м|ж|ср|прил|сов|несов|нареч|мн)\.)/;
    for (const r of rs) {
      // A stress mark set apart ("ЦВЕТКО ̀ ВЫЙ") would cut the headword in two.
      const [own, ...more] = r.translate.replace(/([А-ЯЁ])\s*[\u0300\u0301]\s*(?=[А-ЯЁ])/g, '$1').split(ru);
      // Text cut off by a page break and filed under the next word has a leading space and no label.
      if (!/^\s+[а-яәғһҹј\u0300]/.test(own) && own.trim()) yield { word: r.word, translate: own };
      for (const m of more) { const h = /^\S+/.exec(m)![0]; yield { word: h.replace(/[\u00B4\u0300\u0301]/g, ''), translate: m.slice(h.length) }; }
    }
    return;
  }
  if (lang !== 'az') { yield* rs; return; }
  const re = new RegExp(`(?:^|\\s)(?=[${AZ_UPPER}]{3,}(?:[ -][${AZ_UPPER}]{2,})?\\s+(?:[${T}]{1,5}\\.\\s*){1,3})`);
  for (const r of rs) {
    const [own, ...more] = r.translate.replace(/-\d+-/g, ' ').split(re);
    yield { word: r.word, translate: own };
    for (const m of more) {
      const h = new RegExp(`^[${AZ_UPPER} -]+(?=\\s)`).exec(m)![0].trim();
      yield { word: azLower(h).normalize('NFD').replace(/i\u0307/g, 'i').normalize('NFC').replace(/i/g, 'i\u0307').replace(/ı/g, 'i'), translate: m.slice(h.length) };
    }
  }
}

/** "ərlik I", "abırlı II": homonym numerals were glued on as ı. Remove them where a real ending is ruled out. */
export function dropNumerals(heads: Set<string>): (h: string) => string {
  return (h) => {
    if (/^ı+$/.test(h)) return '';
    const m = /^(.*?[^ı])(ı+)$/.exec(h);
    if (!m) return h;
    const [, stem, tail] = m, vowel = stem.match(/[aeəıioöuü]/g)?.at(-1);
    if (vowel && /[eəiöü]/.test(vowel) || /[aeəioöuü]$/.test(stem)) return stem;           // ı cannot follow a front vowel, or any vowel
    if (tail.length === 1) return heads.has(stem + 'ıı') && !heads.has(stem + 'ııı') ? stem : h;
    return heads.has(stem + 'ı') && !heads.has(stem + 'ııı') && tail.length === 2 ? stem : stem + 'ı';
  };
}

export function load(raw: string, known: Set<string>): ForeignEntry[] {
  const db = new DatabaseSync(`${raw}/aboszoda/db_data.db`, { readOnly: true });
  const tables = (['ru', 'en', 'az', 'fa'] as Lang[]).map((lang) => ({
    lang, rs: [...rows(lang, db.prepare(`select word, translate from ${lang}`).all() as { word: string; translate: string }[])],
  }));
  db.close();
  // Line-end hyphens ("әса-лыми") survive in the text: drop one when the joined word is known or more common.
  const count = new Map<string, number>();
  for (const t of tables) for (const r of t.rs)
    for (const w of clean(r.translate).match(new RegExp(`[${T}]+(?:-[${T}]+)*`, 'g')) ?? []) count.set(w, (count.get(w) ?? 0) + 1);
  const join: Join = (w) => {
    if (known.has(w)) return w;
    const j = w.replaceAll('-', '');
    const orphan = w.split('-').some((p) => (count.get(p) ?? 0) === 0 && !known.has(p));   // half a word
    return known.has(j) || (count.get(j) ?? 0) > (count.get(w) ?? 0) || (orphan && count.get(w) === 1) ? j : w;
  };
  const all = tables.flatMap((t) => t.rs.map((r) => parseEntry(t.lang, r.word, r.translate, join)));
  const strip = dropNumerals(new Set(all.filter((e) => e.lang === 'az').map((e) => e.head)));
  for (const e of all) if (e.lang === 'az') e.head = strip(e.head);
  return all.filter((e) => e.head);
}
