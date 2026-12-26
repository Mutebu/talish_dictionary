// Runs the search in the background so that typing never waits for it.
import { Engine, type IndexRow } from './engine.ts';

export type Request = { n: number; base: string } | { n: number; search: string; limit?: number } | { n: number; lat: string };
let ready: Promise<Engine>;
const json = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    let result: unknown;
    if ('base' in data) {
      ready = Promise.all([json(data.base + 'index.json'), json(data.base + 'forms.json')]).then(([rows, forms]) => new Engine(rows as IndexRow[], forms));
      result = (await ready).rows.length;
    } else if ('search' in data) result = (await ready).search(data.search, data.limit);
    else { const e = await ready; result = e.exact(data.lat).map((id) => ({ id, row: e.rows[id], match: 'exact' })); }
    self.postMessage({ n: data.n, result });
  } catch (e) { self.postMessage({ n: data.n, error: String(e) }); }
};
