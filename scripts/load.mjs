import {performance} from 'node:perf_hooks';
const base=(process.argv[2]||'http://localhost:8080').replace(/\/$/,'');
const n=Number(process.argv[3]||100);
const mode=process.argv[4]||'normal';
if(!Number.isInteger(n)||n<1||n>1000||!['normal','fault'].includes(mode)){console.error('Usage: node scripts/load.mjs [baseURL] [1-1000] [normal|fault]');process.exit(1);}
const results=[];let failed=0;let next=0;
async function worker(){
 while(next<n){const i=next++;const start=performance.now();try{
 const fault=mode==='fault'&&i%5===0;
 const r=await fetch(base+(fault?'/demo/fault?mode='+ (i%2?'slow':'error'):'/api/quote'),{...(fault?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({weight_grams:1000+(i%20)*100,zone:'regional'})}),signal:AbortSignal.timeout(3000)});
 await r.text();if(!r.ok)failed++;
 }catch{failed++;}finally{results.push(performance.now()-start);}
 await new Promise(r=>setTimeout(r,100));}
}
await Promise.all(Array.from({length:5},worker));
results.sort((a,b)=>a-b);console.log(JSON.stringify({requests:n,failures:failed,p95_ms:Math.round(results[Math.ceil(n*.95)-1]*100)/100,mode},null,2));
if(mode==='normal'&&failed)process.exitCode=1;
