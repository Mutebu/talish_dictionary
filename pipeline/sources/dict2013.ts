import { readFileSync } from 'node:fs';
import { clean, hasCyrillic, toLatin } from '../../src/shared/translit.ts';
import type { Example, Pos, TalyshEntry } from '../types.ts';

const POS: Record<string, Pos> = {
  isim: 'noun', sifət: 'adj', feil: 'verb', zərf: 'adv', əvəzlik: 'pron', nida: 'intj', bağlayıcı: 'conj', ədat: 'part', say: 'num',
};
const CYR = 'а-яёәғһҹјөүҝ';
const LAT = 'a-zçəğıöşü';

/** Repairs Azerbaijani text in which some letters were typed as look-alike Cyrillic ("yaхşı", "tәrki"). */
export function fixAzerbaijani(s: string): string {
  s = s.normalize('NFC').replace(/\p{L}+/gu, (w) => {
    if (!/\p{Script=Cyrillic}/u.test(w)) return w;
    const rest = w.replace(/[әӘ]/g, '');
    if (rest !== w && !/\p{Script=Cyrillic}/u.test(rest) && rest) return w.replace(/ә/g, 'ə').replace(/Ә/g, 'Ə');
    if (!/\p{Script=Latin}/u.test(w.replace(/[əƏ]/g, ''))) return w;
    return [...w].map((c) => (hasCyrillic(c) ? (c === c.toLowerCase() ? toLatin(c) : toLatin(c).toUpperCase()) : c)).join('');
  });
  return s.replace(/(\p{Script=Latin}[^\p{L}]*\bvə )с\./gu, '$1s.').replace(/\s+/g, ' ').trim();
}

/** Talysh text: щ is a misread һ in this source; Latin ə is unified with Cyrillic ә. */
export const fixTalysh = (s: string) => clean(s.replace(/щ/g, 'һ').replace(/Щ/g, 'Һ')).replace(/\s+[фсизн]$/u, '');

function balance(s: string): string {
  s = s.replace(/\((\d) /g, '(');
  let depth = 0, out = '';
  for (const c of s) {
    if (c === ')' && depth === 0) continue;
    depth += c === '(' ? 1 : c === ')' ? -1 : 0;
    out += c;
  }
  return out + ')'.repeat(depth);
}
const tidy = (s: string) => balance(s.replace(/^\s*\d\s+(?=\p{L})/u, '').replace(/[,;]\s*[IVX]+\s*$/, '').replace(/^(?:[a-zəöüğışç]{2,7}\.,?\s+)+(?=\p{L}{2})/u, '')).replace(/\(\s*\)/g, '').replace(/^[\s,;:.\-–*)]+|[\s,;:\-–(]+$/g, '').replace(/\s+/g, ' ').trim();

type Glued = { cyr: string; see?: string; az?: string; pos?: Pos };
const LABEL: Record<string, Pos> = { 'и.': 'noun', 'с.': 'adj', 's.': 'adj', 'ф.': 'verb', 'з.': 'adv', 'i.': 'noun' };

/** Splits one gloss into its real meaning, cross-references, and entries that ran together with it. */
export function splitGloss(raw: string): { az: string; see: string[]; glued: Glued[] } {
  let s = fixAzerbaijani(raw);
  const see: string[] = [], glued: Glued[] = [];
  const xref = new RegExp(`(?:(?<![${CYR}-])([${CYR}][${CYR}\\-' ]*?)\\s+(?:и\\.|с\\.|ф\\.|з\\.)?\\s*)?\\bbax:?\\s*([${CYR}][${CYR}\\-']*(?:\\s[${CYR}\\-']{3,})?)\\.?`, 'giu');
  s = s.replace(xref, (_m, from: string | undefined, to: string) => {
    if (from) glued.push({ cyr: fixTalysh(from), see: fixTalysh(to) }); else see.push(fixTalysh(to));
    return ' ';
  });
  // A following entry: "avtoxizək. автохтон s. yerli, avtoxton"
  const next = new RegExp(`(?<![${CYR}-])([${CYR}][${CYR}\\-']{2,})(?:\\s*\\([^)]*\\))?\\s+(и\\.|с\\.|s\\.|ф\\.|з\\.|i\\.)\\s+([${LAT}(][^${CYR}]*)`, 'giu');
  s = s.replace(next, (_m, from: string, label: string, az: string) => {
    if (tidy(az)) glued.push({ cyr: fixTalysh(from), pos: LABEL[label.toLowerCase()], az: tidy(az) });
    return ' ';
  });
  s = s.replace(new RegExp(`(^|[\\s(,])(?:-?[${CYR}][${CYR}ə-]*\\.[,:\\s]*)+`, 'giu'), '$1')  // subject labels
    .replace(/^\s*(?:[IVX]+|\d+|s\.)\s+/, '');
  s = s.replace(/^\s*məs\.:?.*$/i, '');
  const cut = s.search(new RegExp(`(?<![${LAT}])[${CYR}]{2,}`, 'iu'));                    // leftover Talysh text
  if (cut >= 0) s = s.slice(0, cut);
  return { az: tidy(s), see, glued };
}

export function splitExample(x: { tly_cyrl: string; az: string }): Example | null {
  let tly = x.tly_cyrl, az = x.az;
  // The language boundary was sometimes set too late: move words with Latin letters to the Azerbaijani side.
  const m = /(?:^|\s)(\S*[a-zçğıöşü]\S*.*)$/iu.exec(tly.replace(/ə/g, 'ә'));
  if (m) { az = m[1].replace(/ә/g, 'ə') + ' ' + az; tly = tly.slice(0, m.index); }
  az = fixAzerbaijani(az).replace(new RegExp(`\\s[${CYR}\\-]+(?:\\s(?:I|II|III|IV|V))?(?=\\s|$).*$`, 'iu'), '');
  tly = fixTalysh(tly); az = tidy(az);
  return tly.length > 1 && az.length > 1 && !hasCyrillic(az) ? { tly, az } : null;
}

export function parse(records: any[]): TalyshEntry[] {
  const out: TalyshEntry[] = [], glued: Glued[] = [];
  for (const r of records) {
    const e: TalyshEntry = {
      cyr: fixTalysh(r.headword_cyrl).replace(/'/g, ''), homonym: r.homonym ?? undefined, plural: r.plural ?? undefined,
      pos: r.pos.map((p: string) => POS[p] ?? 'other'), domains: r.domains, senses: [], see: [],
    };
    for (const s of r.senses) {
      const az: string[] = [];
      for (const g of s.az) {
        if (/^\s*\*/.test(g)) break;                     // a proverb and its variants, not a meaning
        const p = splitGloss(g);
        if (p.az) az.push(p.az);
        e.see.push(...p.see); glued.push(...p.glued);
      }
      const examples = s.examples.map(splitExample).filter((x: Example | null) => x !== null);
      if (az.length || examples.length) {
        if (!az.length && e.senses.length) e.senses.at(-1)!.examples.push(...examples); else e.senses.push({ az, examples });
      }
    }
    out.push(e);
  }
  const have = new Set(out.map((e) => e.cyr));
  for (const g of glued) {
    if (have.has(g.cyr) || g.cyr.length < 2) continue;
    have.add(g.cyr);
    out.push({ cyr: g.cyr, pos: g.pos ? [g.pos] : [], domains: [], senses: g.az ? [{ az: [g.az], examples: [] }] : [], see: g.see ? [g.see] : [] });
  }
  return out;
}

const jsonl = (p: string) => readFileSync(p, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
export const load = (raw: string) => parse([1, 2].flatMap((n) => jsonl(`${raw}/dict2013/dictionary-${n}.jsonl`)));

/** Verb tables: headword → inflected forms with Azerbaijani translation. */
export function loadVerbs(raw: string): Map<string, Example[]> {
  const out = new Map<string, Example[]>();
  for (const v of jsonl(`${raw}/dict2013/verbs.jsonl`)) {
    const seen = new Set<string>(), forms: Example[] = [];
    for (const f of v.forms) {
      const x = splitExample(f);
      if (!x) continue;
      x.tly = x.tly.replace(/\s*(хәб|әмр|шәрт|арз|ваҹ)\.?\s*(мән\.?)?$/u, '').trim();
      if (x.tly && !seen.has(x.tly)) { seen.add(x.tly); forms.push(x); }
    }
    out.set(fixTalysh(v.headword_cyrl), forms);
  }
  return out;
}
