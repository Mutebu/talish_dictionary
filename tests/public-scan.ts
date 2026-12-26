// Checks a `--public` build for anything that comes from the Aboszoda dictionaries, which have no stated licence.
// Usage: node tests/public-scan.ts <public build folder> [full build folder]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const load = (dir: string) => {
  const read = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8')), meta = read('meta.json');
  return { meta, words: Array.from({ length: meta.shards }, (_, i) => read(`w${i}.json`)).flat() as any[] };
};
const [dir, fullDir = 'public/data'] = process.argv.slice(2), open = load(dir), full = load(fullDir);
if (!open.meta.public) throw new Error(`${dir} is not a public build`);
if (full.meta.public) throw new Error(`${fullDir} must be a full build, to compare with`);
// Different words can share a Latin spelling, so compare the original script too.
const id = (w: any) => `${w.lat} ${w.cyr ?? w.arabic}`;
const problems: string[] = [];
for (const w of open.words) {
  if (w.src.includes('a') || w.defs?.some((d: any) => d.s === 'a') || Object.values(w.tr as Record<string, any[]>).some((l) => l.some((t) => t[1] === 'a'))) problems.push(`${w.lat}: marked as Aboszoda`);
}
// Words, and definitions, that only Aboszoda supplies must be gone altogether.
const lats = new Set(open.words.map(id)), text = new Set(open.words.flatMap((w) => (w.defs ?? []).map((d: any) => d.t)));
const only = full.words.filter((w) => w.src.join() === 'a');
for (const w of only) if (lats.has(id(w))) problems.push(`${w.lat}: only in Aboszoda`);
const defs = full.words.flatMap((w) => (w.defs ?? []).filter((d: any) => d.s === 'a'));
for (const d of defs) if (text.has(d.t)) problems.push(`definition: ${d.t}`);
console.log(`${open.words.length} public words scanned against ${only.length} Aboszoda-only words and ${defs.length} definitions: ${problems.length} problems`);
if (problems.length) { console.log(problems.slice(0, 20).join('\n')); process.exitCode = 1; }
