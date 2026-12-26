// Finds translations for a Talysh word in a language no Talysh dictionary covers directly.
// A candidate counts only if independent clues agree, so that one ambiguous word cannot carry a wrong meaning across.
import { DatabaseSync } from 'node:sqlite';
import type { Lang, Pos } from './types.ts';
import type { Row } from './sources/wiktionary.ts';

type Target = Exclude<Lang, 'en'>;
export type Known = Record<Lang, string[]>;                  // what is already known about the word, best first
export type Bridged = { text: string; via: string[]; score: number };

export const norm = (s: string, lang: Lang) =>
  (lang === 'az' || lang === 'tr' ? s.toLocaleLowerCase('tr') : s.toLowerCase()).replace(/ё/g, 'е').replace(/[\u0300\u0301]/g, '')
    .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u0652\u0640]/g, '').replace(/^to /, '').replace(/^(an?|the) /, '').replace(/\u200c/g, '').replace(/\s+/g, ' ').trim();

const posFits = (a?: Pos, b?: Pos[]) => !a || !b?.length || b.includes(a) || (a === 'name' && b.includes('noun')) || (/^(adj|adv)$/.test(a) && b.some((x) => /^(adj|adv)$/.test(x)));

/** Azerbaijani and Turkish spell shared words differently: reduce both to a common skeleton. */
export function cognateKey(s: string): string {
  return norm(s, 'tr').replace(/[âəä]/g, 'e').replace(/î/g, 'i').replace(/û/g, 'u').replace(/x|q(?=[aıou])/g, (c) => (c === 'x' ? 'h' : 'k')).replace(/q/g, 'k').replace(/ğ|y/g, '')
    .replace(/m[ae]k$/, 'mk').replace(/([kgtdpbcç])/g, (c) => ({ g: 'k', d: 't', b: 'p', c: 'ç' })[c] ?? c).replace(/(.)\1/g, '$1').replace(/[aeıiuüoö]/g, (v) => (/[aeıi]/.test(v) ? 'a' : 'u'));
}
export const cognate = (az: string, tr: string) => az.length > 2 && tr.length > 2 && cognateKey(az) === cognateKey(tr);

/** Spelling an Azerbaijani word would have in Turkish, reduced to one form for both languages. */
const twinKey = (s: string) => norm(s, 'tr').replace(/ə/g, 'e').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u').replace(/x/g, 'h').replace(/q/g, 'k')
  .replace(/[bdcg](?= |$)/g, (c) => ({ b: 'p', d: 't', c: 'ç', g: 'k' })[c]!);
/** Same spelling, different meaning: never carry these across on spelling alone. */
const FALSE_FRIENDS = new Set(('ayaz bacarmaq bağlamaq bayır bekar bərk böyrək cır çarpaz çimmək çimən daban dal danışmaq dayanmaq don dolanmaq düşmək əngəlli əngəl düz düzəlmək əsgi əzmək gəlin gic ' +
  'gop gözləmək güc hörmək iş itmək izləmək kal kam karvan kök kişi kəlmə kərə kəsir koma könül köpək külək küp kürək lap maraq mat mayıs namaz oğlan oxumaq oxşamaq ötmək ov pay pərdə pis pişik ' +
  'qabaq qala qanmaq qat qayıtmaq qoca qol qonaq qovan qovmaq qurmaq qurşaq rahat sağ sal sapmaq sarı səfeh sınıq sınamaq sormaq soymaq subay sümük sürtük süst şalvar şırnaq şor tapmaq tərs tuman tutmaq ucqar ' +
  'uşaq uyğun üşümək vurmaq yaman yaşmaq yarı yavan yemiş yığmaq yol yorğan yubanmaq yumaq yuva yük zəhmət zor').split(' '));

/** Capitalised Turkish words that are not place names: peoples, languages, beliefs. */
const PEOPLE = /^(?!Erlik$).*(l[ıiuü]|l[ıi]k|izm|ist|[cç][ae])$|^(Abhaz|Alman|Azrail|Bulgar|Deccal|Esperanto|Eston|Gürcü|Hindu|Hint|İbrani|İslam|Kazah|Kumuk|Kürt|Nasrani|Sanskrit|Simurg|Şaban|Şahname|Tacik|Talış|Tatar|Türk|Türkmen|Ülker|Yahudi|Yaradan)$/;

export class Bridge {
  private twins = new Map<string, string>();
  private byWord: Record<Lang, Map<string, Row[]>> = { az: new Map(), tr: new Map(), ru: new Map(), fa: new Map(), en: new Map() };
  private toTr: Record<'en' | 'ru', Map<string, { tr: string[]; pos?: Pos }[]>> = { en: new Map(), ru: new Map() };

  constructor(rows: Row[], raw: string) {
    const add = (m: Map<string, Row[]>, k: string, r: Row) => { const l = m.get(k); if (!l) m.set(k, [r]); else if (!l.includes(r)) l.push(r); };
    for (const r of rows) {
      // "Gönüllü" for gönüllü: contributors often capitalise ordinary words
      if (r.pos !== 'name' && r.az.length && r.az.every((w) => w[0] === w[0].toLocaleLowerCase('tr'))) r.tr = r.tr.map((t) => (/^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLocaleLowerCase('tr') + t.slice(1) : t));
      if (r.en) add(this.byWord.en, norm(r.en, 'en'), r);
      for (const l of ['az', 'ru', 'fa', 'tr'] as const) for (const w of r[l]) if (w) add(this.byWord[l], norm(w, l), r);
    }
    const P: Record<string, Pos> = { Noun: 'noun', Verb: 'verb', Adjective: 'adj', Adverb: 'adv', ProperNoun: 'name', 'Proper_noun': 'name' };
    for (const l of ['en', 'ru'] as const) {
      const db = new DatabaseSync(`${raw}/wikdict/${l}-tr.sqlite3`, { readOnly: true });
      for (const r of db.prepare('select lexentry, written_rep, trans_list from translation where is_good = 1 order by score desc').all() as any[]) {
        if (!r.written_rep || !r.trans_list) continue;
        const k = norm(r.written_rep, l), e = { tr: r.trans_list.split(' | ') as string[], pos: P[/__(\w+)__\d+$/.exec(r.lexentry ?? '')?.[1] ?? ''] };
        const list = this.toTr[l].get(k); if (list) list.push(e); else this.toTr[l].set(k, [e]);
      }
      db.close();
    }
    for (const w of [...this.byWord.tr.keys(), ...[...this.toTr.en.values()].flatMap((es) => es.flatMap((e) => e.tr))]) if (w.length >= 5 && !this.twins.has(twinKey(w))) this.twins.set(twinKey(w), w);
  }

  /** The Persian source drops spaces and joiners ("بیپناه"): use the known spelling, or restore the joiner where the parts are certain. */
  persian(w: string, heads: Set<string>): string {
    w = w.split('|')[0];
    if (!this.faSpelling) {
      this.faSpelling = new Map();
      for (const k of this.byWord.fa.values()) for (const r of k) for (const f of r.fa) { const s = f.replace(/[\s\u200c]/g, ''); if (!this.faSpelling.has(s) || f === s) this.faSpelling.set(s, f); }
    }
    const known = this.faSpelling.get(w);
    if (known) return known;
    if (/^گفتوگو/.test(w)) return w.replace('گفتوگو', 'گفت\u200cوگو');
    const suffix = /^(.{2,}ه)(ای|گر|گری|جو|جویی|دار|داری|کار|کاری|ها|های|بازی|باز)$/.exec(w);   // فتنه‌گر, محاوره‌ای
    if (suffix) return suffix[1] + '\u200c' + suffix[2];
    const Z = '\u200c', ok = (s: string) => s.length >= 3 && (heads.has(s) || this.faSpelling!.has(s));
    const pre = /^(بی|نا|هم|کم|پر|می)(.+)$/.exec(w);
    if (pre && pre[1] !== 'نا' && ok(pre[2])) return pre[1] + Z + pre[2];
    for (let i = 3; i <= w.length - 3; i++) {
      const a = w.slice(0, i), b = w.slice(i);
      if ((a.endsWith('ه') || b.startsWith('آ')) && ok(a) && ok(b)) return a + Z + b;
    }
    return w;
  }
  private faSpelling?: Map<string, string>;

  /** True if some translation table puts `text` (in `lang`) in the same meaning as something already known in another language. */
  confirms(lang: Lang, text: string, known: Known, skip: Lang[] = []): boolean {
    return (this.byWord[lang].get(norm(text, lang)) ?? []).some((r) =>
      (['az', 'ru', 'fa', 'en'] as Lang[]).some((l) => l !== lang && !skip.includes(l) && known[l].some((k) => (l === 'en' ? norm(r.en, 'en') === norm(k, 'en') : r[l].some((w) => norm(w, l) === norm(k, l))))));
  }

  find(target: Target, known: Known, pos: Pos[]): Bridged[] {
    const out = new Map<string, { text: string; clues: Map<string, number> }>();
    const clue = (text: string, via: string, w: number) => {
      const k = norm(text, target);
      let c = out.get(k); if (!c) out.set(k, (c = { text, clues: new Map() }));
      c.clues.set(via, Math.max(c.clues.get(via) ?? 0, w));
    };
    // 1. Meanings in translation tables that contain words we already know.
    const hits = new Map<Row, Map<Lang, number>>();
    for (const l of ['az', 'ru', 'fa', 'en'] as Lang[]) {
      if (l === target) continue;
      known[l].slice(0, 8).forEach((w, i) => {
        const rows = (this.byWord[l].get(norm(w, l)) ?? []).filter((r) => posFits(r.pos, pos) && r[target].length);
        const top = 1 / (1 + 0.25 * i);
        for (const r of rows) {
          // How far does this word alone settle the translation?
          const agree = rows.filter((o) => o[target].some((t) => r[target].includes(t))).length / rows.length;
          let h = hits.get(r); if (!h) hits.set(r, (h = new Map()));
          h.set(l, Math.max(h.get(l) ?? 0, top * (agree >= 0.6 ? 0.9 : 0.5) * (l === 'en' ? 0.85 : 1)));
        }
      });
    }
    for (const [r, h] of hits) r[target].forEach((t, i) => { for (const [l, w] of h) clue(t, l, w / (1 + 0.2 * i)); });
    // 2. Turkish: bilingual word lists from Russian and English, and shared vocabulary with Azerbaijani.
    if (target === 'tr') {
      for (const l of ['en', 'ru'] as const) known[l].slice(0, 6).forEach((w, i) => {
        const es = (this.toTr[l].get(norm(w, l)) ?? []).filter((e) => posFits(e.pos, pos));
        const many = new Set(es.flatMap((e) => e.tr)).size;
        es.forEach((e, j) => e.tr.forEach((t, k) => clue(t, l, (many <= 2 ? 0.8 : 0.5) / (1 + 0.25 * i + 0.15 * j + 0.2 * k))));
      });
      for (const c of out.values()) {
        const i = known.az.slice(0, 8).findIndex((a) => cognate(norm(a, 'az'), norm(c.text, 'tr')));
        if (i >= 0) c.clues.set('az=tr', 0.9 / (1 + 0.15 * i));
      }
    }
    if (target === 'tr' && ![...out.values()].some((c) => c.clues.size >= 2)) {
      known.az.slice(0, 5).forEach((a, i) => {
        const az = norm(a, 'az'), twin = az.length >= 5 && !FALSE_FRIENDS.has(az) ? this.twins.get(twinKey(az)) : undefined;
        if (twin) clue(twin, 'az=tr', 0.95 - 0.02 * i);
      });
    }
    if (target === 'tr') for (const [k, c] of out) {
      // A false friend needs support from a language other than Azerbaijani
      if (known.az.some((a) => FALSE_FRIENDS.has(norm(a, 'az')) && twinKey(a) === twinKey(c.text)) && ![...c.clues.keys()].some((v) => !v.startsWith('az'))) out.delete(k);
    }
    // "Astana" for astana "threshold": a place name that looks like an ordinary word
    if (target === 'tr' && !known.az.some((a) => /^\p{Lu}/u.test(a))) for (const [k, c] of out) {
      if (/^\p{Lu}/u.test(c.text) && !PEOPLE.test(c.text) && [...c.clues.keys()].every((v) => v.startsWith('az'))) out.delete(k);
    }
    return [...out.values()].map((c) => ({ text: c.text, via: [...c.clues.keys()], score: [...c.clues.values()].reduce((a, b) => a + b, 0) }))
      // One ambiguous Azerbaijani word was wrong about one time in five when reviewed, so alone it is not enough.
      // Shared spelling is, unless it crosses word classes: the noun qazmaq "crust" is not the verb kazmak "to dig".
      .filter((c) => (c.via.length >= 2 && c.score >= 0.9) || (c.via[0] === 'az=tr' && c.score >= 0.85 && (!pos.length || pos.includes('verb') || !/m[ae]k$/.test(c.text))))
      .sort((a, b) => b.score - a.score);
  }
}
