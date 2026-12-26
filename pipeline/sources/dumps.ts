// Azerbaijani↔Turkish/Russian/Persian from the Turkish and Azerbaijani Wiktionary dumps. The result is cached in data/work.
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Pos } from '../types.ts';
import { plain, type Row } from './wiktionary.ts';

const unbzip2 = createRequire(import.meta.url)('unbzip2-stream') as () => NodeJS.ReadWriteStream;
const POS: [RegExp, Pos][] = [
  [/^(Ad|İsim)\b/, 'noun'], [/^(Ön ad|Sıfat|Sifət)/, 'adj'], [/^(Eylem|Fiil|Feil|Feyl)/, 'verb'], [/^(Belirteç|Zarf|Zərf)/, 'adv'], [/^(Adıl|Zamir|Əvəzlik)/, 'pron'],
  [/^(Özel ad|Xüsusi)/, 'name'], [/^(Sayı|Say)/, 'num'], [/^(Bağlaç|Bağlayıcı)/, 'conj'], [/^(Ünlem|Nida)/, 'intj'],
];
const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const empty = (en: string, pos: Pos | undefined, gloss: string): Row => ({ en, pos, gloss, az: [], tr: [], ru: [], fa: [] });
const tidy = (w: string) => plain(w).replace(/[\u0301\u0300\u064B-\u0652]/g, '').replace(/\s*\([^)]*\)/g, '').trim();

function collect(row: Row, text: string) {
  for (const m of text.matchAll(/\{\{(?:ç|çeviri|çevir|t|t\+)\|\s*(az|tr|ru|fa|en)\s*\|([^{}|]*)/g)) {
    const l = m[1] as 'az' | 'tr' | 'ru' | 'fa' | 'en', w = tidy(m[2]);
    if (!w || w.length > 40 || (l === 'fa') !== /[\u0600-\u06FF]/.test(w) || (l === 'ru') !== /[а-яё]/i.test(w)) continue;
    if (l === 'en') { row.en ||= w; continue; }
    for (const x of w.split(/\s*[,;]\s*/)) if (x && !row[l].includes(x)) row[l].push(x);
  }
}

export function parsePage(lang: 'tr' | 'az', title: string, text: string): Row[] {
  const out: Row[] = [];
  let section = '', pos: Pos | undefined, row: Row | null = null;
  const flush = () => { if (row && row.az.length + row.tr.length + row.ru.length + row.fa.length >= 2) out.push(row); row = null; };
  for (const line of text.split('\n')) {
    const h = /^(=+)\s*(.*?)\s*=+\s*$/.exec(line);
    if (h) {
      const name = h[2].replace(/\{\{(?:Dil|Söztipi|başlık)\|([^|{}]*)[^{}]*\}\}/g, '$1').trim();
      if (h[1].length === 2 && !/^(Tərcümə|Çeviri)/.test(name)) { flush(); section = name; pos = undefined; } else pos = POS.find(([re]) => re.test(name))?.[1] ?? pos;
      continue;
    }
    const home = lang === 'tr' ? /^Türkçe/.test(section) : /^Azərbaycan/.test(section);
    if (home) {
      if (/^\{\{(Üst|üst|tərcümə-blok|çeviri)/.test(line) && (lang === 'tr' || !row)) {
        flush(); row = empty('', pos, plain(line.replace(/^\{\{[^|{}]*\|?/, '').replace(/[|}].*$/, ''))); row[lang].push(title);
      }
      if (row) collect(row, line);
    } else if (lang === 'tr' && /^Azerice/.test(section) && /^#\s*[^:*#]/.test(line)) {
      // An Azerbaijani word explained in Turkish: use it when the explanation is itself just a word or two.
      const def = tidy(line.replace(/^#\s*/, '').replace(/\{\{(?:t|terim|mânâ|mana)\|[^{}]*\}\}/g, '')).replace(/[.;,]+$/, '');
      const words = def.split(/\s*[,;]\s*/).filter((w) => w && w.split(' ').length <= 2 && /^[a-zçğıöşüâîû' -]+$/i.test(w));
      if (words.length && words.length <= 5) { const r = empty('', pos, ''); r.az.push(title); r.tr.push(...words); out.push(r); }
    }
  }
  flush();
  return out;
}

async function extract(raw: string, lang: 'tr' | 'az'): Promise<Row[]> {
  const rows: Row[] = [], dec = new TextDecoder();
  let buf = '';
  await new Promise<void>((done, fail) => {
    createReadStream(`${raw}/dumps/${lang}wiktionary.xml.bz2`).on('error', fail).pipe(unbzip2()).on('data', (c: Buffer) => {
      buf += dec.decode(c, { stream: true });
      let end: number, from = 0;
      while ((end = buf.indexOf('</page>', from)) >= 0) {
        const page = buf.slice(from, end); from = end + 7;
        if (!page.includes('<ns>0</ns>') || (lang === 'tr' ? !/\|az\||==\s*Azerice/.test(page) : !/çevir\|(?:tr|ru|fa)\|/.test(page))) continue;
        const title = unescape(/<title>(.*?)<\/title>/.exec(page)?.[1] ?? '');
        rows.push(...parsePage(lang, title, unescape(/<text[^>]*>([\s\S]*?)<\/text>/.exec(page)?.[1] ?? '')));
      }
      buf = buf.slice(from);
    }).on('error', fail).on('end', done);
  });
  return rows;
}

export async function load(raw: string, only?: 'tr' | 'az'): Promise<Row[]> {
  const work = `${raw}/../work`, all: Row[] = [];
  mkdirSync(work, { recursive: true });
  await Promise.all((only ? [only] : ['tr', 'az'] as const).map(async (l) => {
    const cache = `${work}/${l}wiktionary-rows.json`;
    const rows: Row[] = existsSync(cache) ? JSON.parse(readFileSync(cache, 'utf8')) : await extract(raw, l);
    if (!existsSync(cache)) writeFileSync(cache, JSON.stringify(rows));
    all.push(...rows);
  }));
  return all;
}
if (process.argv[1] === import.meta.filename) {
  const l = process.argv[2] as 'tr' | 'az', r = await load('data/raw', l);
  console.log(l, 'rows', r.length, 'az words', new Set(r.filter((x) => x.tr.length).flatMap((x) => x.az)).size, 'with ru', r.filter((x) => x.az.length && x.ru.length).length, 'with fa', r.filter((x) => x.az.length && x.fa.length).length);
  for (let i = 0; i < r.length; i += Math.ceil(r.length / 10)) console.log(JSON.stringify(r[i]).slice(0, 220));
}
