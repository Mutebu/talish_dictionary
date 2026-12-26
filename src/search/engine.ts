// The search itself: no browser APIs, so tests can run it directly.
import { clean, infinitiveVariant, searchKey, toLatin } from '../shared/translit.ts';

/** [Latin spelling, Arabic-script spelling or 0, part of speech, short meaning, dialect code, richness, other spellings] */
export type IndexRow = [string, string | 0, string, string, string, number, string[]];
/** How a result matched; the interface explains everything except direct matches. */
export type Match = 'exact' | 'prefix' | 'form' | 'inflected' | 'inside' | 'similar';
export type Result = { id: number; row: IndexRow; match: Match; via?: string };

const LONGEST = 40;
/** Common noun endings: plural, oblique, locative, ablative, instrumental. */
const ENDINGS = ['onədə', 'onku', 'oni', 'ono', 'on', 'ədə', 'də', 'ku', 'yi', 'yo', 'i', 'o'].map(searchKey);

const letters = (k: string) => { let m = 0; for (let i = 0; i < k.length; i++) m |= 1 << (k.charCodeAt(i) & 31); return m; };
const bits = (n: number) => { let c = 0; for (; n; n &= n - 1) c++; return c; };

/** Edit distance with neighbouring swaps, giving up beyond `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p1 = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(p1[j] + 1, row[j - 1] + 1, p1[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, p2[j - 2] + 1);
      row.push(d); if (d < best) best = d;
    }
    if (best > max) return max + 1;
    p2 = p1; p1 = row;
  }
  return p1[b.length];
}

export class Engine {
  private keys: string[] = [];                      // sorted search keys …
  private ids: number[] = [];                       // … and the word each belongs to
  private masks: Int32Array;
  private inner = new Map<string, number[]>();      // second and later words of phrases, by first 2 letters
  private forms = new Map<string, number>();
  private byLat = new Map<string, number[]>();
  readonly rows: IndexRow[];

  constructor(rows: IndexRow[], forms: Record<string, number>) {
    this.rows = rows;
    const pairs: [string, number][] = [];
    rows.forEach((r, id) => {
      const own = searchKey(r[0]);
      pairs.push([own, id]);
      for (const f of [...r[6], ...(r[1] ? [r[1]] : [])]) { const k = searchKey(f); if (k && k !== own) pairs.push([k, id]); }
      const l = this.byLat.get(r[0]); if (l) l.push(id); else this.byLat.set(r[0], [id]);
      const parts = r[0].split(/[ -]/);
      for (let i = 1; i < parts.length; i++) {
        const k = searchKey(parts[i]).slice(0, 2);
        if (k.length === 2) { const m = this.inner.get(k); if (m) m.push(id); else this.inner.set(k, [id]); }
      }
    });
    pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : rows[b[1]][5] - rows[a[1]][5]));
    for (const [k, id] of pairs) { this.keys.push(k); this.ids.push(id); }
    this.masks = Int32Array.from(this.keys, letters);
    for (const [f, id] of Object.entries(forms)) { const k = searchKey(f); if (!this.forms.has(k)) this.forms.set(k, id); }
  }

  private from(key: string): number {
    let lo = 0, hi = this.keys.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.keys[m] < key) lo = m + 1; else hi = m; }
    return lo;
  }
  /** Words spelled exactly like this (Latin spelling). */
  exact(lat: string): number[] { return this.byLat.get(lat) ?? []; }

  search(query: string, limit = 12): Result[] {
    const strict = toLatin(clean(query)).slice(0, LONGEST), key = searchKey(strict);
    if (!key) return [];
    const found = new Map<number, { score: number; match: Match; via?: string }>();
    const add = (id: number, score: number, match: Match, via?: string) => {
      const s = score + Math.min(this.rows[id][5], 9) * 1.5, old = found.get(id);
      if (!old || old.score < s) found.set(id, { score: s, match, via });
    };
    const variant = infinitiveVariant(strict), vkey = variant && searchKey(variant);

    for (let i = this.from(key); i < this.keys.length && this.keys[i].startsWith(key); i++) {
      const id = this.ids[i], lat = this.rows[id][0];
      if (this.keys[i] === key) add(id, lat === strict ? 1000 : 850, 'exact');
      else add(id, 500 - Math.min(this.keys[i].length - key.length, 20) * 8 + (lat.startsWith(strict) ? 60 : 0), 'prefix');
    }
    if (vkey) for (let i = this.from(vkey); this.keys[i] === vkey; i++) add(this.ids[i], 800, 'exact');
    const verb = this.forms.get(key);
    if (verb !== undefined) add(verb, 780, 'form', strict);

    if (found.size < limit) {
      if (key.length >= 2) for (const id of this.inner.get(key.slice(0, 2)) ?? [])
        if (this.rows[id][0].split(/[ -]/).slice(1).some((p) => searchKey(p).startsWith(key))) add(id, 250 - this.rows[id][0].length, 'inside');
    }
    const settled = [...found.values()].some((f) => f.match === 'exact' || f.match === 'form');
    if (!settled) for (const e of ENDINGS) {
      const stem = key.endsWith(e) ? key.slice(0, -e.length) : '';
      if (stem.length < 2) continue;
      for (const k of [stem, stem + 'e']) for (let i = this.from(k); this.keys[i] === k; i++) add(this.ids[i], 420 + stem.length * 5, 'inflected', strict);
    }
    if (!settled && found.size < limit && key.length >= 3) {
      const max = key.length <= 4 ? 1 : 2, mask = letters(key);
      for (let i = 0; i < this.keys.length; i++) {
        const k = this.keys[i];
        if (Math.abs(k.length - key.length) > max || bits(this.masks[i] ^ mask) > 2 * max) continue;
        const d = distance(key, k, max);
        if (d <= max) add(this.ids[i], 200 - d * 70 + (k[0] === key[0] ? 25 : 0), 'similar');
      }
    }
    return [...found].sort((a, b) => b[1].score - a[1].score || this.rows[a[0]][0].length - this.rows[b[0]][0].length).slice(0, limit)
      .map(([id, f]) => ({ id, row: this.rows[id], match: f.match, via: f.via }));
  }
}
