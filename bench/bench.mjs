import {gzipSync} from 'zlib';import {randomBytes,createHash} from 'crypto';const U=process.env.URL,H={'X-Invite':process.env.CODE};
const sha=b=>createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
async function one(path,mb){const b=randomBytes(mb*1048576),raw=path==='/raw'||path==='/eat',js=raw?b:JSON.stringify({content:b.toString('base64'),encoding:'base64'}),body=path==='/gz'?gzipSync(js,{level:1}):js,t=Date.now();if(path==='/gz')one.r=body.length/b.length;
 const r=await fetch(U+path,{method:'POST',headers:H,body});const x=await r.text();let j={};try{j=JSON.parse(x)}catch{}
 return{ms:Date.now()-t,st:r.status,ok:path==='/eat'||j.sha===sha(b),got:j.got,gh:j.gh,err:r.status===200?j.msg:x.slice(0,80)}}
for(const[path,mb,n,c]of[['/gz',9,2,1],['/gz',9,9,3],['/gz',9,9,4],['/piece',9,9,4]]){const t=Date.now(),R=[];let i=0;await Promise.all(Array.from({length:c},async()=>{while(i<n){i++;R.push(await one(path,mb))}}));const s=(Date.now()-t)/1000;
 console.log(path,mb+'MB','x'+n,'at once '+c,'total',s.toFixed(1)+'s',(mb*n/s).toFixed(1)+'MB/s','ok',R.filter(r=>r.ok).length,JSON.stringify(R.map(r=>[r.st,r.ms,r.got,r.gh,r.err].filter(x=>x!=null))))}
console.log('gzip size / raw size',one.r)
