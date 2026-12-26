// Definitions in Talysh: the opening sentence of Talysh Wikipedia articles.
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { fromWikiLatin, toCyrillic } from '../../src/shared/translit.ts';

const unbzip2 = createRequire(import.meta.url)('unbzip2-stream') as () => NodeJS.ReadWriteStream;
export type WikiDef = { title: string; cyr: string; def: string };

const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');

export function firstSentence(wikitext: string): string {
  let s = unescape(wikitext).replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<[^>]+>/g, '');
  for (let p = ''; p !== s; ) { p = s; s = s.replace(/\{\{[^{}]*\}\}/g, '').replace(/\{\|[^{}]*\|\}/g, ''); }
  for (let p = ''; p !== s; ) { p = s; s = s.replace(/\[\[(?:Fajl|Şəkil|Šikil|File|Image|Tispir|Category)[^:\]]*:(?:[^\[\]]|\[\[[^\[\]]*\]\])*\]\]/gi, ''); }
  s = s.replace(/\[\[(?:[^\[\]|]*\|)?([^\[\]]*)\]\]/g, '$1').replace(/\[https?:\S+\s?([^\]]*)\]/g, '$1').replace(/'{2,}/g, '');
  const line = s.split('\n').map((l) => l.trim()).find((l) => l && !/^[=*#:|!{]/.test(l)) ?? '';
  const m = /^.{12,}?[.!?](?=\s+\p{Lu}|\s*$)/u.exec(line);
  return (m ? m[0] : line).replace(/\(\s*[,;]?\s*\)/g, '').replace(/\s+/g, ' ').trim();
}

export async function load(raw: string): Promise<WikiDef[]> {
  const chunks: Buffer[] = [];
  await new Promise<void>((done, fail) => {
    createReadStream(`${raw}/tlywiki/pages.xml.bz2`).on('error', fail).pipe(unbzip2())
      .on('data', (c: Buffer) => chunks.push(c)).on('error', fail).on('end', done);
  });
  const out: WikiDef[] = [];
  for (const m of Buffer.concat(chunks).toString('utf8').matchAll(/<page>([\s\S]*?)<\/page>/g)) {
    if (!m[1].includes('<ns>0</ns>') || m[1].includes('<redirect')) continue;
    const title = unescape(/<title>(.*?)<\/title>/.exec(m[1])![1]);
    if (/^\d/.test(title)) continue;
    const def = firstSentence(/<text[^>]*>([\s\S]*?)<\/text>/.exec(m[1])?.[1] ?? '');
    if (def.length < 15 || def.split(' ').length < 4) continue;
    out.push({ title, cyr: toCyrillic(fromWikiLatin(title)), def });
  }
  return out;
}
