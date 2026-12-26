// Joins all sources into one list of Talysh words.
import { fromWikiLatin, toCyrillic, toLatin } from '../src/shared/translit.ts';
import { decide, type Dialect, type Tag } from '../src/shared/dialect.ts';
import { Bridge, norm, type Known } from './bridge.ts';
import type { Example, ForeignEntry, Lang, Pos, TalyshEntry } from './types.ts';
import type { TalyshTranslation, WikiEntry } from './sources/wiktionary.ts';
import type { WikiDef } from './sources/tlywiki.ts';

/** d = 2013 dictionary, a = Aboszoda, w = Wiktionary, p = Talysh Wikipedia, b = bridged */
export type Src = 'd' | 'a' | 'w' | 'p' | 'b';
/** `via` is set only for bridged translations: the languages whose words agreed on it. */
export type Translation = { t: string; s: Src; via?: string[]; score: number };
export type Meaning = { hom?: string; pos: Pos[]; domains: string[]; plural?: string; senses: { az: string[]; ex: Example[] }[]; see: string[] };
export type Word = {
  cyr: string; lat: string; arabic?: string; meanings: Meaning[]; pos: Pos[];
  tr: Record<Lang, Translation[]>; defs: { t: string; s: Src }[]; dialect: Dialect; forms: { lat: string; tags: Tag[]; infinitive?: boolean; northern?: boolean }[];
  sources: Src[]; verbForms: Example[];
};
export type Inputs = {
  dict: TalyshEntry[]; verbs: Map<string, Example[]>; foreign: ForeignEntry[];
  wiki: WikiEntry[]; wikiTr: TalyshTranslation[]; defs: WikiDef[]; bridge: Bridge;
};

/** Same word in the spellings of different sources: ü/u, -ie/-iyey, -e/-ey. */
const looseKey = (lat: string) => lat.replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/iye/g, 'ie').replace(/ey$/, 'e').replace(/[' -]/g, '');
const isVerb = (cyr: string) => /[^аеәиоуы]?еј$/.test(cyr);
export const azWords = (s: string) => s.replace(/\([^)]*\)/g, ' ').split(/[,;/]/).map((x) => x.replace(/\s+/g, ' ').replace(/^[\s.\-]+|[\s.\-!?]+$/g, '')).filter((x) => x && x.split(' ').length <= 3);

type Hit = { lang: Lang; head: string; pos?: Pos; rank: number; sense: number; size: number; def?: string };
const MAX: Record<Lang, number> = { az: 10, tr: 6, ru: 8, fa: 8, en: 8 };

export function merge(x: Inputs): Word[] {
  // Aboszoda turned round: Talysh word → foreign headwords
  const hits = new Map<string, Hit[]>(), tagged = new Map<string, Tag[]>(), equal = new Map<string, string[]>();
  const byHead = new Map<string, ForeignEntry[]>();
  for (const e of x.foreign) { const k = e.lang + e.head; const l = byHead.get(k); if (l) l.push(e); else byHead.set(k, [e]); }
  for (const e of x.foreign) {
    let segs = e.segments;
    if (!segs.length) segs = e.see.flatMap((s) => byHead.get(e.lang + s) ?? []).flatMap((o) => o.segments).slice(0, 4).map((s) => ({ ...s, rank: s.rank + 2, def: undefined, dialect: undefined }));
    for (const s of segs) {
      const h: Hit = { lang: e.lang, head: e.head, pos: s.pos ?? e.pos, rank: s.rank, sense: s.sense, size: segs.length, def: s.def };
      const l = hits.get(s.cyr); if (l) l.push(h); else hits.set(s.cyr, [h]);
      // "шытә ро; кәшкәшон (in Asalemi)": the untagged neighbours are the Northern equivalents
      if (s.dialect) equal.set(s.cyr, [...(equal.get(s.cyr) ?? []), ...segs.filter((o) => !o.dialect && o.sense === s.sense && o.cyr !== s.cyr).slice(0, 3).map((o) => o.cyr)]);
      if (s.dialect) tagged.set(s.cyr, [...(tagged.get(s.cyr) ?? []), s.dialect]);
    }
  }

  const faHeads = new Set(x.foreign.filter((e) => e.lang === 'fa').map((e) => e.head));
  const words = new Map<string, Word>();
  const word = (cyr: string, lat = toLatin(cyr)): Word => {
    let w = words.get(cyr);
    if (!w) words.set(cyr, (w = { cyr, lat, meanings: [], pos: [], tr: { az: [], tr: [], ru: [], fa: [], en: [] }, defs: [], dialect: { basis: 'unknown', tags: [] }, forms: [], sources: [], verbForms: [] }));
    return w;
  };
  const from = (w: Word, s: Src) => { if (!w.sources.includes(s)) w.sources.push(s); };

  for (const e of x.dict) {
    const w = word(e.cyr); from(w, 'd');
    w.meanings.push({ hom: e.homonym, pos: e.pos, domains: e.domains, plural: e.plural, senses: e.senses.map((s) => ({ az: s.az, ex: s.examples })), see: e.see.map(toLatin) });
  }
  const northern = new Set(words.keys());

  // Words Aboszoda has and the 2013 dictionary lacks: tagged for dialect, or used under several headwords.
  for (const [cyr, hs] of hits) {
    if (words.has(cyr)) { from(words.get(cyr)!, 'a'); continue; }
    const n = new Set(hs.map((h) => h.lang + h.head)).size, parts = cyr.split(' ').length;
    if (cyr.length < 2 || /^[а-я]{1,2}$/.test(cyr) && n < 4) continue;
    if (tagged.has(cyr) || (parts === 1 && n >= 2) || (parts === 2 && isVerb(cyr) && n >= 3)) from(word(cyr), 'a');
  }

  for (const o of new Set([...equal.values()].flat())) if (!words.has(o)) from(word(o), 'a');

  // Wiktionary joins an existing word if the spelling matches exactly, or loosely and without ambiguity.
  const loose = new Map<string, string[]>();
  for (const w of words.values()) { const k = looseKey(w.lat); loose.set(k, [...(loose.get(k) ?? []), w.cyr]); }
  const place = (cyr: string, arabic?: string, translit?: string): Word => {
    if (arabic) { const w = word(arabic, translit ? toLatin(translit.replace(/[ââ]/g, 'â').replace(/š/g, 'ş').replace(/č/g, 'ç').replace(/ž/g, 'j')) : arabic); w.arabic = arabic; return w; }
    if (words.has(cyr)) return words.get(cyr)!;
    const c = loose.get(looseKey(toLatin(cyr))) ?? [];
    return c.length === 1 ? words.get(c[0])! : word(cyr);
  };
  const wikiTags = new Map<Word, Tag[]>();
  const tag = (w: Word, t: Tag[]) => t.length && wikiTags.set(w, [...(wikiTags.get(w) ?? []), ...t]);
  for (const e of x.wiki) {
    const w = place(e.cyr, e.arabic); from(w, 'w');
    if (!w.pos.includes(e.pos)) w.pos.push(e.pos);
    for (const en of e.en) if (!/spelling of/.test(en) && !w.tr.en.some((t) => t.t === en)) w.tr.en.push({ t: en, s: 'w', score: 2 - w.tr.en.length * 0.1 });
    tag(w, e.tags);
    const own = toLatin(e.cyr);
    if (own !== w.lat && !e.arabic) w.forms.push({ lat: own, tags: e.tags });
    for (const f of e.forms) if (toLatin(f.cyr) !== w.lat) w.forms.push({ lat: toLatin(f.cyr), tags: f.tags });
    for (const s of e.see) w.forms.push({ lat: toLatin(s), tags: [] });
  }
  for (const t of x.wikiTr) {
    // Some contributors use the Talysh Wikipedia alphabet (zyvon = zıvon).
    const wiki = toCyrillic(fromWikiLatin(toLatin(t.cyr)));
    const w = place(!t.arabic && !words.has(t.cyr) && (words.has(wiki) || /[^aeəiıou]y[^aeəiıou]/.test(toLatin(t.cyr))) ? wiki : t.cyr, t.arabic, t.translit); from(w, 'w');
    if (t.pos && !w.pos.includes(t.pos)) w.pos.push(t.pos);
    if (!w.tr.en.some((e) => norm(e.t, 'en') === norm(t.en, 'en'))) w.tr.en.push({ t: t.en, s: 'w', score: 1.5 });
    tag(w, t.tags);
  }
  const defs = new Map(x.defs.map((d) => [d.cyr, d.def]));

  for (const w of words.values()) {
    for (const m of w.meanings) for (const p of m.pos) if (!w.pos.includes(p)) w.pos.push(p);
    const hs = hits.get(w.cyr) ?? [];
    if (!w.pos.length) {
      const n = new Map<Pos, number>();
      if (isVerb(w.cyr)) w.pos.push('verb');
      else for (const h of hs) if (h.pos) n.set(h.pos, (n.get(h.pos) ?? 0) + 1 / h.rank);
      if (n.size) w.pos.push([...n].sort((a, b) => b[1] - a[1])[0][0]);
    }
    // Known meanings, best first
    const az = w.meanings.flatMap((m) => m.senses.flatMap((s) => s.az.flatMap(azWords)));
    w.tr.az = [...new Set(az)].map((t, i) => ({ t, s: 'd' as Src, score: 3 - Math.min(2, i * 0.05) }));
    const verbal = w.pos.includes('verb');
    const direct: Known = { az: [...az], tr: [], ru: [], fa: [], en: w.tr.en.map((t) => t.t.replace(/\([^)]*\)/g, '').split(/[,;]/)[0].trim()) };
    const cand = new Map<string, { h: Hit; score: number; n: number }>();
    for (const h of hs) {
      let s = 1 / (1 + 0.25 * h.sense) / (1 + 0.15 * (h.rank - 1)) + 0.25 / h.size;
      if (h.pos && w.pos.length && !w.pos.includes(h.pos)) s *= verbal !== (h.pos === 'verb') ? 0.08 : 0.7;
      const k = h.lang + norm(h.head, h.lang), c = cand.get(k);
      if (c) { c.n++; c.score = Math.max(c.score, s); } else cand.set(k, { h, score: s, n: 1 });
    }
    const list = [...cand.values()].sort((a, b) => b.score - a.score);
    for (const c of list) if (c.score >= 0.6) direct[c.h.lang].push(c.h.head);
    for (const c of list) {                                                              // agreement between languages is the best evidence
      if (c.score >= 0.15 && x.bridge.confirms(c.h.lang, c.h.head, direct)) c.score += 1;
      const l = c.h.lang;
      if (l === 'az' && az.some((a) => norm(a, 'az') === norm(c.h.head, 'az'))) continue;
      if (l === 'en' && w.tr.en.some((e) => norm(e.t, 'en') === norm(c.h.head, 'en'))) continue;
      w.tr[l].push({ t: l === 'fa' ? x.bridge.persian(c.h.head, faHeads) : c.h.head, s: 'a', score: c.score });
    }
    for (const l of ['az', 'ru', 'fa', 'en'] as Lang[]) {
      w.tr[l].sort((a, b) => b.score - a.score);
      const seenT = new Set<string>(), best = w.tr[l][0]?.score ?? 0;
      w.tr[l] = w.tr[l].filter((t) => !seenT.has(norm(t.t, l)) && seenT.add(norm(t.t, l)));
      w.tr[l] = w.tr[l].filter((t) => t.s !== 'a' || t.score >= Math.max(0.3, best * 0.22)).slice(0, MAX[l]);
    }
    const known: Known = { az: w.tr.az.map((t) => t.t), tr: [], ru: w.tr.ru.map((t) => t.t), fa: w.tr.fa.map((t) => t.t), en: [...direct.en.slice(0, 4), ...w.tr.en.filter((t) => t.s === 'a').map((t) => t.t)] };
    for (const l of ['az', 'ru', 'fa', 'tr'] as const) {
      const b = x.bridge.find(l, known, w.pos), best = b[0]?.score ?? 0;
      if (w.tr[l].length) {                                                              // direct matches stay; only near-certain additions join them
        const add = b.filter((c) => c.via.length >= 3 && c.score >= 2 && !w.tr[l].some((t) => norm(t.t, l) === norm(c.text, l))).slice(0, 2);
        w.tr[l].splice(1, 0, ...add.map((c) => ({ t: c.text, s: 'b' as Src, via: c.via, score: c.score })));
        continue;
      }
      w.tr[l] = b.filter((c) => c.score >= best * 0.6).slice(0, MAX[l]).map((c) => ({ t: c.text, s: 'b', via: c.via, score: c.score }));
    }

    const seen = new Set<string>();
    for (const d of (w.pos.includes('noun') || w.pos.includes('adj') ? hs : []).filter((h) => h.def && h.size <= 3 && h.rank === 1 && h.pos !== 'verb').map((h) => h.def!).sort((a, b) => b.length - a.length)) {
      if (w.defs.length >= 3 || seen.has(d)) break;
      seen.add(d); w.defs.push({ t: toLatin(d), s: 'a' });
    }
    if (defs.has(w.cyr)) { w.defs.unshift({ t: defs.get(w.cyr)!, s: 'p' }); from(w, 'p'); }
    w.dialect = decide(w.lat, [...(tagged.get(w.cyr) ?? []), ...(wikiTags.get(w) ?? [])], northern.has(w.cyr) || (w.sources.includes('a') && !tagged.has(w.cyr)));
    const vf = new Set<string>();
    w.forms = w.forms.filter((f) => f.lat !== w.lat && !vf.has(f.lat) && vf.add(f.lat));
    // карде "doing" is the verbal noun of кардеј
    if (/[^аеәиоуы]?е$/.test(w.cyr) && words.has(w.cyr + 'ј') && !w.forms.some((f) => f.lat === w.lat + 'y')) w.forms.push({ lat: w.lat + 'y', tags: [], infinitive: true });
    w.verbForms = x.verbs.get(w.cyr) ?? [];
  }
  for (const [cyr, others] of equal) {
    const w = words.get(cyr)!, known = [...new Set(others)].filter((o) => words.has(o) && !tagged.has(o)).slice(0, 3);
    for (const o of known) w.forms.push({ lat: words.get(o)!.lat, tags: [], northern: true });
    if (northern.has(cyr)) continue;                                                     // has its own full entry
    for (const l of ['tr', 'ru', 'fa', 'en'] as const) {
      if (w.tr[l].length) continue;
      const src = known.map((o) => words.get(o)!).find((o) => o.tr[l].length);
      if (src) w.tr[l] = src.tr[l].slice(0, 2).map((t) => ({ t: t.t, s: 'b', via: ['=' + src.lat], score: 0.5 }));
    }
  }
  return [...words.values()].filter((w) => w.meanings.some((m) => m.senses.length || m.see.length) || Object.values(w.tr).some((t) => t.length) || w.defs.length)
    .sort((a, b) => a.lat.localeCompare(b.lat, 'az'));
}
