import {load as l13} from '../pipeline/sources/dict2013.ts'; import {load} from '../pipeline/sources/aboszoda.ts'; import {readFileSync} from 'node:fs';
const A=load('data/raw',new Set(l13('data/raw').map(e=>e.cyr)));for(const e of A)for(const s of e.segments)if(/^к[аә]шк[аә]ш/.test(s.cyr)||s.cyr==='кәһкәшон')console.log(e.lang,e.head,JSON.stringify(s));
const ix=JSON.parse(readFileSync('public/data/index.json','utf8'));console.log(ix.filter((r:any)=>/^k[aə][şh]k[aə]ş/.test(r[0])));
const t=A.flatMap(e=>e.segments.filter(s=>s.dialect).map(s=>s.cyr));const L=new Set(ix.map((r:any)=>r[0]));const {toLatin}=await import('../src/shared/translit.ts');console.log('tagged missing from index',t.filter(c=>!L.has(toLatin(c))));
