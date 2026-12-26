// Which dialect a Talysh word belongs to, and on what evidence.
import { toLatin } from './translit.ts';

export type Area = 'north' | 'centre' | 'south';
export type Tag = { area: Area; place?: string };
/** attested: a source names the dialect. source: found in a dictionary of Northern Talysh. estimated: sound pattern only. */
export type Basis = 'attested' | 'source' | 'estimated' | 'unknown';
export type Dialect = { basis: Basis; tags: Tag[]; why?: string };

type Rule = { id: string; test: RegExp; tags: Tag[]; why: string };
/**
 * Rules kept only if they separate the tagged words from Northern headwords (see tests/dialect.test.ts).
 * Counts: single-word infinitives, 38 tagged Asalemi (Aboszoda) against 1,524 Northern (2013 dictionary).
 */
export const RULES: Rule[] = [
  { id: 'iste', test: /[ıi]ste(y|m|ş|n)?$/, tags: [{ area: 'centre' }, { area: 'south' }],
    why: 'Infinitives in -ıste(y) are typical of Central and Southern Talysh: 12 of 38 tagged Asalemi verbs have it, none of 1,524 Northern ones.' },
  { id: 'iyey', test: /[^aeəiıou]iy?ey?$/, tags: [{ area: 'north' }],
    why: 'Verbs in -iye(y) are typical of Northern Talysh: 52% of Northern infinitives have it, against 1 of 38 tagged Asalemi verbs.' },
  { id: 'long-a', test: /[âā]/, tags: [{ area: 'centre' }, { area: 'south' }],
    why: 'Long â is kept in Taleshdulab where Lankaran has u (dâr / du “tree”), after Abdoli.' },
];

export function estimate(word: string): Dialect {
  const w = toLatin(word);
  const rule = RULES.find((r) => r.test.test(w));
  return rule ? { basis: 'estimated', tags: rule.tags, why: rule.why } : { basis: 'unknown', tags: [] };
}

export function uniqueTags(tags: Tag[]): Tag[] {
  const seen = new Map<string, Tag>();
  for (const t of tags) seen.set(t.area + (t.place ?? ''), t);
  const all = [...seen.values()];
  return all.filter((t) => t.place || !all.some((o) => o.place && o.area === t.area));     // "Northern" adds nothing to "Lerik"
}

export function decide(word: string, attested: Tag[], inNorthernSource: boolean): Dialect {
  if (attested.length) return { basis: 'attested', tags: uniqueTags(attested) };
  if (inNorthernSource) return { basis: 'source', tags: [{ area: 'north' }] };
  return estimate(word);
}
