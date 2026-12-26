import { existsSync, readFileSync } from 'node:fs';
import type { DialectTag, Lang, Pos } from '../types.ts';
import { clean, hasArabic, toCyrillic } from '../../src/shared/translit.ts';

type Page = { title: string; text: string };
const pages = (p: string): Page[] => (existsSync(p) ? readFileSync(p, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);

const PLACE: [RegExp, DialectTag][] = [
  [/\bAstara\b/i, { area: 'north', place: 'Astara' }], [/Lankaran|Lənkəran/i, { area: 'north', place: 'Lankaran' }],
  [/\bLerik\b/i, { area: 'north', place: 'Lerik' }], [/\bMasall[yı]\b/i, { area: 'north', place: 'Masally' }],
  [/Şuvi/i, { area: 'north', place: 'Şuvi' }], [/Anbaran/i, { area: 'north', place: 'Anbaran' }],
  [/Asalem/i, { area: 'centre', place: 'Asalem' }], [/Taleshdula/i, { area: 'centre', place: 'Taleshdulab' }],
  [/Tularud/i, { area: 'centre', place: 'Tularud' }], [/\bMasali?\b(?!ly)/i, { area: 'south', place: 'Masal' }],
  [/Fuman/i, { area: 'south', place: 'Fuman' }], [/Masuleh?/i, { area: 'south', place: 'Masuleh' }], [/Shanderman/i, { area: 'south', place: 'Shanderman' }],
  [/\bNorthern\b/i, { area: 'north' }], [/\bCentral\b/i, { area: 'centre' }], [/\bSouthern\b/i, { area: 'south' }],
];
export const placesIn = (s: string): DialectTag[] => PLACE.filter(([re]) => re.test(s)).map(([, t]) => t);

const args = (t: string) => t.replace(/^\{\{|\}\}$/g, '').split('|');
/** Turns the wikitext of a definition line into plain English. */
export function plain(s: string): string {
  s = s.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '');
  for (let p = ''; p !== s; ) {
    p = s;
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_m, body: string) => {
      const [name, ...a] = body.split('|');
      const pos = a.filter((x) => !/^[\w-]+=/.test(x));
      if (/^(l|m|ll|link|mention|w|lw|vern|taxlink|taxfmt|gloss|gl|non-gloss|n-g|ngd|q|qual|qualifier|i|sense)$/.test(name)) {
        const v = /^(l|m|ll|link|mention)$/.test(name) ? (pos[2] || pos[1]) : /^(w|lw)$/.test(name) ? pos.at(-1) : pos[0];
        return /^(gloss|gl|q|qual|qualifier|i|sense)$/.test(name) ? `(${v ?? ''})` : (v ?? '');
      }
      const of = /^(.*) of$/.exec(name);
      return of && pos[1] ? `${of[1]} of ${pos[1]}` : '';
    });
  }
  return s.replace(/\[\[(?:[^\[\]|]*\|)?([^\[\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').replace(/<[^>]+>/g, '').replace(/\(\s*\)/g, '').replace(/\s+([,;.])/g, '$1').replace(/\s+/g, ' ').trim();
}

const POS: Record<string, Pos> = {
  Noun: 'noun', Verb: 'verb', Adjective: 'adj', Adverb: 'adv', Pronoun: 'pron', Numeral: 'num', Number: 'num', Interjection: 'intj',
  Conjunction: 'conj', Particle: 'part', Postposition: 'post', Preposition: 'prep', 'Proper noun': 'name', Determiner: 'pron', Phrase: 'other', Suffix: 'part', Prefix: 'part',
};
export type WikiForm = { cyr: string; tags: DialectTag[] };
export type WikiEntry = { cyr: string; arabic?: string; pos: Pos; en: string[]; tags: DialectTag[]; forms: WikiForm[]; see: string[]; etym?: string };

export function parseTalysh(p: Page): WikiEntry[] {
  const out: WikiEntry[] = [];
  let etym = '', shared: WikiForm[] = [];
  const formsIn = (body: string): WikiForm[] => [...body.matchAll(/\{\{(?:alt|alter)\|tly\|([^{}]*)\}\}/g)].flatMap((m) => {
    const [forms, ...labels] = m[1].split(/\|\|/), tags = placesIn(labels.join('|'));
    return forms.split('|').filter((f) => f && !/^\w+=/.test(f)).map((f) => ({
      cyr: hasArabic(f) ? f.replace(/<.*/, '') : toCyrillic(f.replace(/<.*/, '')), tags: [...tags, ...placesIn(/<q+:([^>]*)>/.exec(f)?.[1] ?? '')],
    }));
  });
  for (const sec of ('\n' + p.text).split(/\n(?==+[^=\n]+=+)/)) {
    const h = /^=+\s*([^=\n]+?)\s*=+/.exec(sec)?.[1] ?? '', body = sec.replace(/^=+[^\n]*\n?/, '');
    if (/^Etymology/.test(h)) { etym = plain(body.split('\n').filter(Boolean)[0] ?? ''); shared = formsIn(body); continue; }
    if (/^Alternative/.test(h)) { shared.push(...formsIn(body)); if (out.length) out.at(-1)!.forms.push(...formsIn(body)); continue; }
    const pos = POS[h];
    if (!pos) continue;
    const e: WikiEntry = { cyr: hasArabic(p.title) ? p.title : toCyrillic(p.title), pos, en: [], tags: [], forms: [...shared, ...formsIn(body)], see: [] };
    if (hasArabic(p.title)) e.arabic = p.title;
    for (const line of body.split('\n')) {
      if (!/^#+ *[^:*#\s]/.test(line)) continue;
      for (const m of line.matchAll(/\{\{(?:lb|label|tlb)\|tly\|([^{}]*)\}\}/g)) e.tags.push(...placesIn(m[1]));
      const alt = /\{\{(?:alternative form of|alt form|altform|alternative spelling of|alt sp)\|tly\|([^|{}]*)([^{}]*)\}\}/.exec(line);
      if (alt) { e.see.push(toCyrillic(alt[1])); e.tags.push(...placesIn(alt[2])); continue; }
      const en = plain(line.replace(/^#+\s*/, '').replace(/\{\{(?:lb|label|tlb)\|[^{}]*\}\}/g, '')).replace(/^[,;\s]+|\.$/g, '');
      if (en) e.en.push(en);
    }
    for (const m of body.matchAll(/^\{\{tlb\|tly\|([^{}]*)\}\}/gm)) e.tags.push(...placesIn(m[1]));
    if (etym && /[a-z]/i.test(etym) && etym.length > 8) e.etym = etym;
    if (e.en.length || e.see.length) out.push(e);
  }
  return out;
}

/** One meaning in a translation table. */
export type Row = { en: string; pos?: Pos; gloss: string } & Record<Exclude<Lang, 'en'>, string[]>;
export type TalyshTranslation = { en: string; pos?: Pos; gloss: string; cyr: string; arabic?: string; translit?: string; tags: DialectTag[] };

export function parseTranslations(p: Page): { rows: Row[]; tly: TalyshTranslation[] } {
  const rows: Row[] = [], tly: TalyshTranslation[] = [];
  const en = p.title.replace(/\/translations$/, '');
  let pos: Pos | undefined, row: Row | null = null, inTly = false;
  for (const line of p.text.split('\n')) {
    const h = /^=+\s*([^=]+?)\s*=+/.exec(line);
    if (h) { if (POS[h[1]]) pos = POS[h[1]]; continue; }
    if (/^\{\{(trans-top|checktrans|multitrans)/.test(line)) {
      row = { en, pos, gloss: plain(args(line.trim()).slice(1).filter((x) => !/^\w+=/.test(x))[0] ?? ''), az: [], tr: [], ru: [], fa: [] };
      if (/^\{\{checktrans/.test(line)) row = null; else rows.push(row);
      continue;
    }
    if (/^\*[^:]/.test(line)) inTly = /^\*\s*Talysh/.test(line);
    for (const m of line.matchAll(/\{\{(tt?\+?|t-check|t\+check|t-needed)\|([\w-]+)\|([^{}|]*)([^{}]*)\}\}(?:\s*\{\{(?:q|qualifier|i|gloss)\|([^{}]*)\}\})?/g)) {
      const lang = m[2] === 'fa-ira' ? 'fa' : m[2], w = plain(m[3]).normalize('NFC').replace(/[\u0301\u0300]/g, '').replace(/[\u064B-\u0652]/g, '').trim();
      if (!w) continue;
      if (lang === 'tly') {
        const tr = /\|tr=([^|]*)/.exec(m[4])?.[1];
        tly.push({ en, pos, gloss: row?.gloss ?? '', cyr: hasArabic(w) ? w : toCyrillic(w), arabic: hasArabic(w) ? w : undefined, translit: tr, tags: placesIn((m[5] ?? '') + ' ' + (inTly && /^\*:/.test(line) ? line.split(':')[1] : '')) });
      } else if (row && (lang === 'az' || lang === 'tr' || lang === 'ru' || lang === 'fa') && !hasWrongScript(lang, w) && !m[1].includes('check')) {
        if (!row[lang].includes(w)) row[lang].push(w);
      }
    }
  }
  return { rows: rows.filter((r) => r.az.length || r.tr.length || r.ru.length || r.fa.length), tly };
}
const hasWrongScript = (lang: string, w: string) => (lang === 'fa') !== hasArabic(w) || (lang === 'ru') !== /[а-яё]/i.test(w);

export function load(raw: string) {
  const d = `${raw}/wiktionary/`;
  const entries = [...pages(d + 'talysh.jsonl'), ...pages(d + 'talysh-forms.jsonl')].flatMap(parseTalysh);
  const rows: Row[] = [], tly: TalyshTranslation[] = [], seen = new Set<string>();
  for (const p of [...pages(d + 'trans-az.jsonl'), ...pages(d + 'trans-tly.jsonl')]) {
    if (seen.has(p.title)) continue;
    seen.add(p.title);
    const t = parseTranslations(p); rows.push(...t.rows); tly.push(...t.tly);
  }
  return { entries: entries.map((e) => ({ ...e, cyr: e.arabic ? e.cyr : clean(e.cyr) })), rows, tly };
}
