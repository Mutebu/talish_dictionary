import {readFileSync} from 'node:fs'; import {get} from './look.ts'; const N=JSON.parse(readFileSync('public/data/index.json','utf8')).length;
let s=Number(process.argv[2]);const n=Number(process.argv[3]);const f=(w:any,l:string)=>{const d=(w.tr[l]??[]).filter((t:any)=>t[1]!=='b').slice(0,3).map((t:any)=>t[0]);return d.join(', ')||'–'};
for(let c=1;c<=n;c++){s=(s*1103515245+12345)%2147483648;const w=get(s%N);console.log(`${c}. ${w.lat} [${w.pos[0]??''}] ${w.src} | ${f(w,'az')} | ${f(w,'ru')} | ${f(w,'fa')} | ${f(w,'en')}`)}
