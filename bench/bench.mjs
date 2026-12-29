import {randomBytes,createHash} from 'crypto';const U=process.env.URL,H={'X-Invite':process.env.CODE};
const sha=b=>createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
async function one(path,mb){const b=randomBytes(mb*1048576),raw=path!=='/piece',t=Date.now();
 const r=await fetch(U+path,{method:'POST',headers:H,body:raw?b:JSON.stringify({content:b.toString('base64'),encoding:'base64'})});const x=await r.text();let j={};try{j=JSON.parse(x)}catch{}
 return{ms:Date.now()-t,st:r.status,ok:path==='/eat'||j.sha===sha(b),got:j.got,gh:j.gh,err:r.status===200?j.msg:x.slice(0,80)}}
for(const[path,mb,n,c]of[['/eat',9,3,1],['/piece',9,4,1],['/raw',9,4,1],['/raw',9,8,4],['/raw',4,6,3]]){const t=Date.now(),R=[];let i=0;await Promise.all(Array.from({length:c},async()=>{while(i<n){i++;R.push(await one(path,mb))}}));const s=(Date.now()-t)/1000;
 console.log(path,mb+'MB','x'+n,'at once '+c,'total',s.toFixed(1)+'s',(mb*n/s).toFixed(1)+'MB/s','ok',R.filter(r=>r.ok).length,JSON.stringify(R.map(r=>[r.st,r.ms,r.got,r.gh,r.err].filter(x=>x!=null))))}
