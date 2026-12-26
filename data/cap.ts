import {readFileSync} from 'node:fs'; import {get} from './look.ts'; const N=JSON.parse(readFileSync('public/data/index.json','utf8')).length;const m=new Map<string,string>();let n=0;
for(let i=0;i<N;i++){const w=get(i);for(const t of w.tr.tr??[])if(/^\p{Lu}/u.test(t[0])&&w.tr.az&&!w.tr.az.some((a:any)=>/^\p{Lu}/u.test(a[0]))){n++;m.set(t[0],w.lat+':'+w.tr.az.slice(0,2).map((x:any)=>x[0]).join('/')+' '+w.pos+' '+(t[2]??''))}}
console.log(n,m.size);console.log([...m].map(([a,b])=>a+' ← '+b).join('\n'))
