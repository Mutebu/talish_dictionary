// Builds public/data from data/raw. `--public` leaves out sources without a clear licence; `--out=dir` writes elsewhere.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import * as aboszoda from './sources/aboszoda.ts';
import * as dict2013 from './sources/dict2013.ts';
import * as dumps from './sources/dumps.ts';
import * as tlywiki from './sources/tlywiki.ts';
import * as wiktionary from './sources/wiktionary.ts';
import { Bridge } from './bridge.ts';
import { merge, type Word } from './merge.ts';
import type { Lang } from './types.ts';

const ROOT = join(import.meta.dirname, '..'), RAW = join(ROOT, 'data', 'raw');
const isPublic = process.argv.includes('--public');
const OUT = process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? join(ROOT, 'public', 'data');
export const SHARD = 500;

export async function assemble(open: boolean): Promise<Word[]> {
  const dict = dict2013.load(RAW), wk = wiktionary.load(RAW);
  return merge({
    dict, verbs: dict2013.loadVerbs(RAW), foreign: open ? [] : aboszoda.load(RAW, new Set(dict.map((e) => e.cyr))),
    wiki: wk.entries, wikiTr: wk.tly, defs: await tlywiki.load(RAW), bridge: new Bridge([...wk.rows, ...(await dumps.load(RAW))], RAW),
  });
}

const LANGS: Lang[] = ['az', 'tr', 'ru', 'fa', 'en'];
export function report(words: Word[]) {
  const pct = (n: number) => `${n} (${((n / words.length) * 100).toFixed(1)}%)`;
  const count = (f: (w: Word) => boolean) => words.filter(f).length;
  return {
    words: words.length,
    translations: Object.fromEntries(LANGS.map((l) => [l, { any: pct(count((w) => w.tr[l].length > 0)), direct: pct(count((w) => w.tr[l].some((t) => t.s !== 'b'))), bridged: pct(count((w) => w.tr[l].some((t) => t.s === 'b'))) }])),
    definitionsInTalysh: pct(count((w) => w.defs.length > 0)),
    dialect: Object.fromEntries(['attested', 'source', 'estimated', 'unknown'].map((b) => [b, pct(count((w) => w.dialect.basis === b))])),
  };
}

if (process.argv[1] === import.meta.filename) {
  const words = await assemble(isPublic);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  let bytes = 0, zipped = 0;
  const put = (name: string, data: unknown) => { const s = JSON.stringify(data); bytes += s.length; zipped += gzipSync(s).length; writeFileSync(join(OUT, name), s); };

  // Search index: one row per word. Verb forms point back to their infinitive.
  const code = { attested: 'a', source: 's', estimated: 'e', unknown: 'u' } as const;
  put('index.json', words.map((w) => [w.lat, w.arabic ?? 0, w.pos[0] ?? '', (w.tr.az[0] ?? w.tr.ru[0] ?? w.tr.tr[0] ?? w.tr.en[0] ?? w.tr.fa[0])?.t ?? w.meanings.flatMap((m) => m.see).map((s) => '→ ' + s)[0] ?? '',
    code[w.dialect.basis] + (w.dialect.tags[0]?.area[0] ?? ''), w.sources.length + LANGS.filter((l) => w.tr[l].length).length, w.forms.filter((f) => !f.infinitive && !f.northern).map((f) => f.lat)]));
  const forms: Record<string, number> = {}, own = new Set(words.map((w) => w.cyr));
  const { toLatin } = await import('../src/shared/translit.ts');
  words.forEach((w, i) => w.verbForms.forEach((f) => { if (!f.tly.includes(' ') && !own.has(f.tly)) forms[toLatin(f.tly)] ??= i; }));
  put('forms.json', forms);
  for (let i = 0; i < words.length; i += SHARD) {
    put(`w${i / SHARD}.json`, words.slice(i, i + SHARD).map((w) => ({
      lat: w.lat, cyr: w.arabic ? undefined : w.cyr, arabic: w.arabic, pos: w.pos, src: w.sources, dialect: w.dialect,
      forms: w.forms.length ? w.forms : undefined, defs: w.defs.length ? w.defs : undefined,
      meanings: w.meanings.length ? w.meanings.map((m) => ({ ...m, domains: m.domains.length ? m.domains : undefined, see: m.see.length ? m.see : undefined, senses: m.senses.map((s) => ({ az: s.az, ex: s.ex.length ? s.ex.slice(0, 6).map((e) => [toLatin(e.tly), e.az]) : undefined })) })) : undefined,
      tr: Object.fromEntries(LANGS.filter((l) => w.tr[l].length).map((l) => [l, w.tr[l].map((t) => [t.t, t.s, ...(t.via ? [t.via] : [])])])),
      verb: w.verbForms.length ? w.verbForms.map((e) => [toLatin(e.tly), e.az]) : undefined,
    })));
  }
  const r = { built: new Date().toISOString().slice(0, 10), public: isPublic, shard: SHARD, shards: Math.ceil(words.length / SHARD), ...report(words) };
  put('meta.json', r);
  console.log(JSON.stringify(r, null, 1), `\n${(bytes / 1e6).toFixed(1)} MB, ${(zipped / 1e6).toFixed(1)} MB compressed`);
}
