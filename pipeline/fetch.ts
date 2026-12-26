// Downloads every source into data/raw/<source>/. Finished files are kept, so a re-run resumes.
// Usage: node pipeline/fetch.ts [source ...]
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const RAW = join(import.meta.dirname, '..', 'data', 'raw');
const UA = 'talysh-dictionary-builder/0.1 (offline dictionary data build)';
const WIKI_PAUSE = 2500; // ms between Wiktionary requests
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, headers: Record<string, string> = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let res: Response | undefined;
    try {
      res = await fetch(url, { headers: { 'user-agent': UA, ...headers }, signal: AbortSignal.timeout(90_000) });
      if (res.ok) return res;
      if (res.status !== 429 && res.status < 500) throw Object.assign(new Error(`HTTP ${res.status} ${url}`), { fatal: true });
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal || attempt >= 12) throw e;
    }
    if (attempt >= 12) throw new Error(`gave up on ${url}`);
    await sleep(Number(res?.headers.get('retry-after') ?? 0) * 1000 || Math.min(60_000, 2000 * 2 ** attempt));
  }
}

function save(path: string, data: Buffer | string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path + '.part', data);
  renameSync(path + '.part', path);
}

async function file(rel: string, url: string, ranges = 1) {
  const path = join(RAW, rel);
  if (existsSync(path)) return console.log('cached ', rel);
  let buf: Buffer;
  if (ranges > 1) {
    const head = await get(url, { range: 'bytes=0-0' });
    const total = Number(head.headers.get('content-range')?.split('/')[1]);
    await head.arrayBuffer();
    const step = Math.ceil(total / ranges);
    buf = Buffer.concat(await Promise.all(Array.from({ length: ranges }, async (_, i) =>
      Buffer.from(await (await get(url, { range: `bytes=${i * step}-${Math.min(total, (i + 1) * step) - 1}` })).arrayBuffer()))));
    if (buf.length !== total) throw new Error(`${rel}: got ${buf.length} of ${total} bytes`);
  } else buf = Buffer.from(await (await get(url)).arrayBuffer());
  save(path, buf);
  console.log('fetched', rel, buf.length);
}

type Page = { title: string; text: string };

/** Full wikitext of a category, one request at a time (the API rate-limits parallel use). */
async function category(rel: string, cat: string, keep: (p: Page) => string) {
  const path = join(RAW, rel);
  if (existsSync(path)) return console.log('cached ', rel);
  // Progress is kept in .partial/.state, so an interrupted run continues where it stopped.
  const partial = path + '.partial', state = path + '.state';
  mkdirSync(dirname(path), { recursive: true });
  let cont: Record<string, string> = existsSync(state) ? JSON.parse(readFileSync(state, 'utf8')) : {};
  if (!existsSync(state)) writeFileSync(partial, '');
  for (let n = 0; ; n++) {
    const q = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', generator: 'categorymembers', gcmtitle: `Category:${cat}`,
      gcmlimit: '50', prop: 'revisions', rvprop: 'content', rvslots: 'main', maxlag: '5', ...cont,
    });
    const j = await (await get('https://en.wiktionary.org/w/api.php?' + q)).json() as any;
    if (j.error) { await sleep(5000); continue; }
    let lines = '';
    for (const p of j.query?.pages ?? []) {
      const text = p.revisions?.[0]?.slots?.main?.content;
      if (text) lines += JSON.stringify({ title: p.title, text: keep({ title: p.title, text }) }) + '\n';
    }
    appendFileSync(partial, lines);
    if (!j.continue) break;
    cont = j.continue;
    writeFileSync(state, JSON.stringify(cont));
    await sleep(WIKI_PAUSE);
  }
  const pages = new Map(readFileSync(partial, 'utf8').trim().split('\n').filter(Boolean).map((l) => [JSON.parse(l).title, l]));
  save(path, [...pages.values()].join('\n'));
  rmSync(partial); rmSync(state, { force: true });
  console.log('fetched', rel, pages.size, 'pages');
}

const TRANS = /^(=+[^=].*=+\s*$|\{\{(trans-top|trans-bottom|checktrans|multitrans|trans-see))|^\*:?\s*(Azerbaijani|Turkish|Russian|Persian|Iranian Persian|Talysh|Asalemi|Masali|Northern|Southern|Central|Anbarani|Latin|Cyrillic)\b|\|(tly|az|tr|ru|fa|fa-ira)\|/;
const transLines = (p: Page) => p.text.split('\n').filter((l) => TRANS.test(l)).join('\n');
const talyshSection = (p: Page) => /(?:^|\n)==\s*Talysh\s*==\s*\n([\s\S]*?)(?=\n==[^=]|$(?![\s\S]))/.exec(p.text)?.[1] ?? '';

const HF = 'https://huggingface.co/datasets/yusifmv/talysh-dataset/resolve/main/';
const sources: Record<string, () => Promise<unknown>> = {
  dict2013: () => Promise.all([
    file('dict2013/dictionary-1.jsonl', HF + 'dictionary/dictionary-00001-of-00002.jsonl'),
    file('dict2013/dictionary-2.jsonl', HF + 'dictionary/dictionary-00002-of-00002.jsonl'),
    file('dict2013/verbs.jsonl', HF + 'verb_paradigms/verb_paradigms-00001-of-00001.jsonl'),
  ]),
  aboszoda: () => file('aboszoda/db_data.db', 'https://raw.githubusercontent.com/shahintolow/Android-Talysh-Dictonary/HEAD/app/src/main/assets/db/db_data.db', 4),
  wikdict: () => Promise.all(['en-tr', 'ru-tr'].map((p) => file(`wikdict/${p}.sqlite3`, `https://download.wikdict.com/dictionaries/sqlite/2/${p}.sqlite3`))),
  wikipedia: () => file('wikipedia/talysh_language.wiki', 'https://en.wikipedia.org/w/index.php?title=Talysh_language&action=raw'),
  tlywiki: () => file('tlywiki/pages.xml.bz2', 'https://dumps.wikimedia.org/tlywiki/latest/tlywiki-latest-pages-articles.xml.bz2'),
  dumps: () => Promise.all(['tr', 'az'].map((l) => file(`dumps/${l}wiktionary.xml.bz2`, `https://dumps.wikimedia.org/${l}wiktionary/latest/${l}wiktionary-latest-pages-articles.xml.bz2`, 2))),
  wiktionary: async () => {
    await category('wiktionary/talysh.jsonl', 'Talysh lemmas', talyshSection);
    await category('wiktionary/talysh-forms.jsonl', 'Talysh non-lemma forms', talyshSection);
    await category('wiktionary/trans-tly.jsonl', 'Terms with Talysh translations', transLines);
    await category('wiktionary/trans-az.jsonl', 'Terms with Azerbaijani translations', transLines);
  },
};

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(sources);
const results = await Promise.allSettled(wanted.map((s) => sources[s]()));
results.forEach((r, i) => r.status === 'rejected' && console.error('FAILED', wanted[i], r.reason));

const manifest: Record<string, { bytes: number; sha256: string }> = {};
const { globSync } = await import('node:fs');
for (const f of globSync('**/*', { cwd: RAW, withFileTypes: true })) {
  if (!f.isFile() || /\.(part|partial|state)$/.test(f.name) || f.name === 'manifest.json') continue;
  const p = join(f.parentPath, f.name), b = readFileSync(p);
  manifest[p.slice(RAW.length + 1).replaceAll('\\', '/')] = { bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') };
}
save(join(RAW, 'manifest.json'), JSON.stringify(manifest, null, 1));
process.exitCode = results.some((r) => r.status === 'rejected') ? 1 : 0;
