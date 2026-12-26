import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync('data/raw/aboszoda/db_data.db',{readOnly:true});
const r=db.prepare('select * from ru').all() as any[];
const J=/[А-ЯЁ\u00B4\u0300\u0301]+\s*-\s+[А-ЯЁ\u00B4\u0300\u0301]+\s+\S+/g;let c=0;const ex:string[]=[];for(const x of r)for(const m of x.translate.matchAll(J)){c++;if(c%60===1)ex.push(m[0])}console.log(c,ex.join(' | '));
const S=/(?:^|\s)([А-ЯЁ]{2}[А-ЯЁ\u00B4\u0300\u0301-]+)\s+(?:м|ж|ср|прил|сов|несов|нареч|мн)\./g;const o:string[]=[];for(const x of r)for(const m of x.translate.matchAll(S))if(m[1].length<=5)o.push(JSON.stringify(x.translate.slice(Math.max(0,m.index-25),m.index+14)));console.log(o.length);for(let i=0;i<o.length;i+=Math.ceil(o.length/20))console.log(o[i]);
const w=r.filter(x=>/^(ться|рный|вый|шка|дный|тый)\W*$/i.test(x.word));console.log(w.length,w.slice(0,5).map(x=>JSON.stringify([x.word,x.translate.slice(0,60)])));
