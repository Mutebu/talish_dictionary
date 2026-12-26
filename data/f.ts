import * as ab from '../pipeline/sources/aboszoda.ts'; import * as d from '../pipeline/sources/dict2013.ts'; import {readFileSync} from 'node:fs';
const dict=d.load('data/raw'),f=ab.load('data/raw',new Set(dict.map(e=>e.cyr)));
console.log('dict2013 ı-tail',dict.flatMap(e=>e.senses.flatMap(s=>s.az)).filter(a=>/[^aıou\s]*[əeiöü][^aıou\s]*ı\b|ıı/.test(a)).length);
const h=f.filter(e=>e.lang==='az'&&/(ıı|[eəiöü][bcçdfgğhjklmnpqrsştvxyz]*ı)(\s|$|,)/.test(e.head));console.log('abos az',h.length,h.slice(0,40).map(e=>e.head).join(' | '));
const ru=f.filter(e=>e.lang==='ru');const s=ru.filter(e=>e.head.length<=4);console.log('short ru',s.length,s.map(e=>e.head).join(' '));
console.log(ru.filter(e=>['вый','шка','зно'].includes(e.head)).map(e=>JSON.stringify(e).slice(0,300)));
console.log(ru.filter(e=>/^(цветко|гря|вспы)/.test(e.head)).slice(0,12).map(e=>e.head).join(' '));
console.log(f.filter(e=>e.lang==='fa'&&['ناکی','ماهیچهشناسی','سانتر'].includes(e.head)).map(e=>JSON.stringify(e).slice(0,260)));
