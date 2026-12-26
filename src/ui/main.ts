import '@fontsource-variable/noto-serif/wght.css';
import '@fontsource-variable/noto-sans/wght.css';
import '@fontsource-variable/vazirmatn/wght.css';
import './style.css';
import type { Result } from '../search/engine.ts';
import { toCyrillic, hasArabic, hasCyrillic, toLatin } from '../shared/translit.ts';
import { estimate, type Dialect } from '../shared/dialect.ts';
import { EXAMPLES, S } from './strings.ts';

type Tr = [text: string, source: string, via?: string[]];
type Meaning = { hom?: string; pos: string[]; domains?: string[]; plural?: string; see?: string[]; senses: { az: string[]; ex?: [string, string][] }[] };
type Word = {
  lat: string; cyr?: string; arabic?: string; pos: string[]; src: string[]; dialect: Dialect; meanings?: Meaning[]; tr: Record<string, Tr[]>;
  defs?: { t: string; s: string }[]; forms?: { lat: string; tags: Dialect['tags']; infinitive?: boolean; northern?: boolean }[]; verb?: [string, string][];
};
type Meta = { words: number; shard: number; public: boolean; built: string };

const BASE = new URL('./data/', document.baseURI).href;
type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener); else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids.filter((c): c is Node | string => !!c));
  return el;
}

// Search worker
const worker = new Worker(new URL('../search/worker.ts', import.meta.url), { type: 'module' });
let serial = 0;
const waiting = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
worker.onmessage = ({ data }) => { const w = waiting.get(data.n); waiting.delete(data.n); if (data.error) w?.no(new Error(data.error)); else w?.ok(data.result); };
const ask = <T>(msg: object): Promise<T> => new Promise((ok, no) => { waiting.set(++serial, { ok, no }); worker.postMessage({ n: serial, ...msg }); });

const shards = new Map<number, Promise<Word[]>>();
let meta: Meta;
async function wordAt(id: number): Promise<Word> {
  const s = Math.floor(id / meta.shard);
  if (!shards.has(s)) shards.set(s, fetch(`${BASE}w${s}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { shards.delete(s); throw e; }));
  return (await shards.get(s)!)[id % meta.shard];
}
const link = (lat: string) => '#/' + encodeURIComponent(lat);

// Page frame
const input = h('input', { id: 'q', type: 'search', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'list', 'aria-autocomplete': 'list', 'aria-label': S.label, placeholder: S.placeholder, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' });
const list = h('ul', { id: 'list', role: 'listbox', 'aria-label': S.label, hidden: true });
const status = h('p', { class: 'sr', role: 'status' });
const main = h('main', { id: 'main', tabindex: '-1' });
const keys = h('div', { class: 'keys', role: 'group', 'aria-label': S.keyboard });
const saved = h('span', { class: 'saved' });
document.getElementById('app')!.append(
  h('header', {}, h('a', { href: '#/', class: 'brand' }, h('span', { lang: 'tly' }, S.native), h('small', {}, S.title)),
    h('div', { class: 'search' }, input, keys, list, status)),
  main,
  h('footer', {}, saved, h('a', { href: '#/about' }, S.sources)),
);

const SETS = { latin: ['ə', 'ı', 'ğ', 'ş', 'ç'], cyrillic: ['ә', 'ғ', 'һ', 'ҹ', 'ј', 'ы'] };
let set: keyof typeof SETS = 'latin';
function drawKeys() {
  keys.replaceChildren(...SETS[set].map((c) => h('button', { type: 'button', lang: 'tly', onclick: () => {
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
    input.setRangeText(c, a, b, 'end'); input.focus(); void suggest();
  } }, c)), h('button', { type: 'button', class: 'swap', title: S.switchKeys, 'aria-label': set === 'latin' ? S.keysCyrillic : S.keysLatin, onclick: () => { set = set === 'latin' ? 'cyrillic' : 'latin'; drawKeys(); } }, set === 'latin' ? 'Кир' : 'Lat'));
}

// Suggestions
let results: Result[] = [], active = -1, asked = 0;
function close() { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
function mark(i: number) {
  active = i;
  [...list.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
  if (i >= 0) { input.setAttribute('aria-activedescendant', `o${i}`); list.children[i].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
}
const areaOf: Record<string, string> = { n: 'north', c: 'centre', s: 'south' };
const both = (lat: string, arabic: string | 0) => (arabic ? arabic : toCyrillic(lat));
function option(r: Result, i: number) {
  const [lat, arabic, pos, gloss, d] = r.row, area = areaOf[d[1]];
  const note = r.match === 'form' || r.match === 'inflected' ? `${r.via}: ${S.match[r.match]}` : S.match[r.match];
  return h('li', { id: `o${i}`, role: 'option', 'aria-selected': 'false', onpointerdown: (e: Event) => e.preventDefault(), onclick: () => open(r) },
    h('span', { class: 'w' }, note && r.match !== 'inside' ? h('i', {}, note + ' ') : null, h('b', { lang: 'tly' }, lat), h('span', { class: 'c', lang: 'tly' }, both(lat, arabic))),
    h('span', { class: 'g' }, gloss, pos && S.pos[pos] ? h('i', {}, ' ' + S.pos[pos]) : null),
    h('span', { class: `d ${d[0]}` }, area ? S.areas[area] : ''));
}
async function suggest() {
  const q = input.value.trim(), n = ++asked;
  if (/[\u0400-\u04FF]/.test(q) !== (set === 'cyrillic') && q) { set = hasCyrillic(q) ? 'cyrillic' : 'latin'; drawKeys(); }
  if (!q) { results = []; close(); status.textContent = ''; return; }
  const got = await ask<Result[]>({ search: q });
  if (n !== asked) return;
  results = got; active = -1;
  list.replaceChildren(...(got.length ? got.map(option) : [h('li', { class: 'empty', role: 'option', 'aria-disabled': 'true' }, S.none)]));
  list.hidden = false; input.setAttribute('aria-expanded', 'true'); input.removeAttribute('aria-activedescendant');
  status.textContent = got.length ? S.results(got.length) : S.none;
}
function open(r: Result) { asked++; close(); go(r.row[0]); }
function go(lat: string) { input.blur(); if (location.hash === link(lat)) void route(); else location.hash = link(lat); }
input.addEventListener('input', () => void suggest());
input.addEventListener('focus', () => { if (input.value && results.length) { list.hidden = false; input.setAttribute('aria-expanded', 'true'); } });
input.addEventListener('blur', close);
input.addEventListener('keydown', async (e) => {
  if (e.isComposing) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (list.hidden) { await suggest(); return; }
    const n = results.length; if (n) mark(e.key === 'ArrowDown' ? (active + 1) % n : (active <= 0 ? n : active) - 1);
  } else if (e.key === 'Escape') close();
  else if (e.key === 'Enter') {
    e.preventDefault();
    const q = input.value.trim(); if (!q) return;
    if (active >= 0) return open(results[active]);
    const top = (await ask<Result[]>({ search: q, limit: 1 }))[0];
    if (top && (top.match === 'exact' || top.match === 'form')) open(top); else { asked++; close(); go(toLatin(q)); }
  }
});

// Word page
const tagName = (t: Dialect['tags'][number]) => t.place ?? S.areas[t.area];
function dialectLine(d: Dialect) {
  const on = (a: string) => d.tags.some((t) => t.area === a);
  const names = [...new Set(d.tags.map(tagName))].join(', ');
  return h('section', { class: `dialect ${d.basis}`, 'aria-label': S.dialect },
    h('h3', {}, S.dialect),
    h('p', { class: 'verdict' }, d.basis === 'unknown' ? '–' : d.tags.some((t) => t.place) ? `${[...new Set(d.tags.map((t) => S.areas[t.area]))].join(', ')} (${names})` : names),
    h('ol', { class: 'line' }, ...(['north', 'centre', 'south'] as const).map((a) => h('li', { class: on(a) ? 'on' : '' },
      h('b', {}, S.areas[a]), h('small', {}, S.areaPlaces[a])))),
    h('p', { class: 'why' }, S.basis[d.basis](names), d.why ? ' ' + d.why : ''));
}
function viaText(via: string[]) {
  if (via[0][0] === '=') return S.viaNorthern(via[0].slice(1));
  const ls = [...new Set(via.map((v) => (v === 'az=tr' ? 'az' : v)))].map((v) => S.languages[v]);
  return via.length === 1 && via[0] === 'az=tr' ? S.bridged(S.sameWord) : S.bridged(ls.length > 1 ? ls.slice(0, -1).join(', ') + ' and ' + ls.at(-1) : ls[0]);
}
function translations(w: Word) {
  return h('dl', { class: 'tr' }, ...['tr', 'az', 'ru', 'fa', 'en'].flatMap((l) => {
    const ts = w.tr[l] ?? [];
    if (l === 'en' && !ts.length) return [];
    const bridged = ts.find((t) => t[2]);
    const items = ts.flatMap((t, i) => [i ? (l === 'fa' ? '، ' : ', ') : '', h('span', { class: t[2] ? 'b' : '', title: t[2] ? viaText(t[2]) : S.src[t[1]] }, t[0])]);
    return [h('dt', {}, S.languages[l]), h('dd', { class: ts.length ? '' : 'none' }, ts.length ? h('p', { lang: l, dir: l === 'fa' ? 'rtl' : 'ltr' }, ...items) : S.noMatch,
      bridged && ts.every((t) => t[2]) ? h('small', {}, viaText(bridged[2]!)) : null)];
  }));
}
function example([t, az]: [string, string]) { return h('li', {}, h('span', { lang: 'tly' }, t), h('span', { lang: 'az' }, az)); }
function wordPage(w: Word) {
  const article = h('article', {},
    h('div', { class: 'head' }, h('h1', { lang: 'tly' }, w.lat), h('p', { class: 'cyr', lang: 'tly', dir: w.arabic ? 'rtl' : 'ltr' }, w.arabic ?? w.cyr!),
      h('p', { class: 'pos' }, w.pos.map((p) => S.pos[p]).filter(Boolean).join(', '))),
    h('div', { class: 'cols' }, translations(w), dialectLine(w.dialect)));
  if (w.defs) article.append(h('section', {}, h('h2', {}, S.definition), ...w.defs.map((d) => h('p', { class: 'def', lang: 'tly' }, d.t, h('small', { lang: 'en' }, ' ' + S.src[d.s])))));
  const rich = w.meanings?.filter((m) => m.senses.length || m.see) ?? [];
  if (rich.length) article.append(h('section', { class: 'meanings' }, h('h2', {}, S.meanings), ...rich.map((m) => h('div', { class: 'meaning' },
    m.hom || m.plural || m.domains ? h('p', { class: 'note' }, [m.hom, m.pos.map((p) => S.pos[p]).join(', '), m.plural && `${S.plural} ${m.plural}`, m.domains?.join(', ')].filter(Boolean).join(' · ')) : null,
    m.senses.length ? h('ol', {}, ...m.senses.map((s) => h('li', {}, h('span', { lang: 'az' }, s.az.join('; ')), s.ex ? h('ul', { class: 'ex' }, ...s.ex.map(example)) : null))) : null,
    m.see ? h('p', {}, S.see + ' ', ...m.see.flatMap((x, i) => [i ? ', ' : '', h('a', { href: link(x), lang: 'tly' }, x)])) : null))));
  if (w.forms) article.append(h('section', {}, h('h2', {}, S.forms), h('ul', { class: 'forms' }, ...w.forms.map((f) => h('li', {}, f.infinitive ? S.infinitive + ' ' : f.northern ? S.northern + ' ' : null, h('a', { href: link(f.lat), lang: 'tly' }, f.lat), f.tags.length ? h('small', {}, ' ' + f.tags.map(tagName).join(', ')) : null)))));
  if (w.verb) article.append(h('details', {}, h('summary', {}, S.showForms(w.verb.length)), h('ul', { class: 'ex table' }, ...w.verb.map(example))));
  article.append(h('p', { class: 'from' }, `${S.from}: ${w.src.map((s) => S.src[s]).join(', ')}`));
  return article;
}

async function unknown(lat: string) {
  const near = await ask<Result[]>({ search: lat, limit: 8 });
  const show = hasArabic(lat) ? lat : `${lat} / ${toCyrillic(lat)}`;
  return h('article', {}, h('h1', { class: 'missing' }, S.unknownWord(show)), h('h2', {}, S.nearest),
    near.length ? h('ul', { class: 'near' }, ...near.map((r) => h('li', {}, h('a', { href: link(r.row[0]) }, h('b', { lang: 'tly' }, r.row[0]), h('span', { lang: 'tly' }, both(r.row[0], r.row[1])), h('span', {}, r.row[3]))))) : h('p', {}, S.noNearest),
    dialectLine(estimate(lat)));
}
function home() {
  return h('div', { class: 'home' }, h('p', { class: 'lead' }, S.hint),
    h('p', { class: 'try' }, S.try + ' ', ...EXAMPLES.map((w) => h('a', { href: link(toLatin(w)), lang: 'tly' }, w))),
    h('p', { class: 'count' }, S.size(meta.words.toLocaleString('en'))));
}
function about() {
  const row = (name: string, url: string, gives: string, licence: string) => h('li', {}, h('a', { href: url, rel: 'noreferrer', target: '_blank' }, name), h('p', {}, gives), h('small', {}, licence));
  return h('article', { class: 'about' }, h('h1', {}, S.sources), h('ul', {},
    row('Talysh–Azerbaijani dictionary (2013)', 'https://github.com/yusifmov/talysh-dataset', 'Headwords, Azerbaijani meanings, examples and verb forms.', 'Dataset by yusifmov, published as CC0. The rights to the printed book have not been checked.'),
    meta.public ? null : row('F. Aboszoda’s dictionaries (TOLYSHNOMA)', 'https://github.com/shahintolow/Android-Talysh-Dictonary', 'Russian, Persian, English and Azerbaijani matches, Asalemi, Fumani and Anbarani notes, definitions.', 'No written licence. For personal use only: ask tolyshnoma@gmail.com before sharing this build.'),
    row('Wiktionary (English, Turkish, Azerbaijani)', 'https://en.wiktionary.org/wiki/Category:Talysh_language', 'English meanings, local dialect labels, and the translation tables that link the languages.', 'CC BY-SA 4.0. Changed: extracted and combined.'),
    row('WikDict', 'https://www.wikdict.com', 'English–Turkish and Russian–Turkish word lists.', 'CC BY-SA. Changed: extracted and combined.'),
    row('Talysh Wikipedia', 'https://tly.wikipedia.org', 'Definitions in Talysh.', 'CC BY-SA 4.0. First sentences only.')),
    h('h2', {}, 'How to read the results'),
    h('p', {}, 'Plain words come straight from a Talysh dictionary. Words with a dotted underline were worked out through another language, because no Talysh–Turkish dictionary was available. Check them before relying on them.'),
    h('p', {}, `Dictionary data built ${meta.built}.`));
}

let shown = 0;
async function route() {
  const n = ++shown, path = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  let view: Node;
  try {
    if (!path) { view = home(); document.title = S.title; if (document.activeElement !== input) input.value = ''; }
    else if (path === 'about') { view = about(); document.title = `${S.sources} · ${S.title}`; }
    else {
      let ids = await ask<Result[]>({ lat: path });
      if (!ids.length) ids = (await ask<Result[]>({ search: path, limit: 1 })).filter((r) => r.match === 'exact' || r.match === 'form');
      const words = await Promise.all(ids.map((r) => wordAt(r.id)));
      view = words.length ? h('div', {}, ...words.map(wordPage)) : await unknown(path);
      input.value = path; document.title = `${path} · ${S.title}`;
    }
  } catch { view = failure(); }
  if (n !== shown) return;
  main.replaceChildren(view); scrollTo(0, 0);
}
const failure = () => h('div', { class: 'home', role: 'alert' }, h('p', {}, S.failed), h('button', { type: 'button', onclick: () => location.reload() }, S.retry));

drawKeys();
main.append(h('p', { class: 'home' }, S.loading));
try {
  [meta] = await Promise.all([fetch(BASE + 'meta.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }), ask({ base: BASE })]);
  addEventListener('hashchange', () => void route());
  await route();
  if (input.value && document.activeElement === input) void suggest();
  if (!location.hash.slice(2) && matchMedia('(hover: hover)').matches) input.focus();
} catch { main.replaceChildren(failure()); }

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const done = () => { saved.textContent = S.offline; };
  if (navigator.serviceWorker.controller) done(); else saved.textContent = S.saving;
  navigator.serviceWorker.addEventListener('controllerchange', done);
  navigator.serviceWorker.register('./sw.js').catch(() => { saved.textContent = ''; });
}
