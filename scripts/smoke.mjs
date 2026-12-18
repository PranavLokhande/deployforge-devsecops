import assert from 'node:assert/strict';
const base=(process.argv[2]||'http://localhost:8080').replace(/\/$/,'');
async function call(path,options){return fetch(base+path,{...options,signal:AbortSignal.timeout(5000)});}
const deadline=Date.now()+60000;
let ready=false;
while(Date.now()<deadline){try{if((await call('/readyz')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,1000));}
assert.ok(ready,'Service did not become ready');
assert.equal((await call('/livez')).status,200);
const version=await(await call('/api/version')).json();
assert.ok(version.version && version.commit);
if(process.env.EXPECTED_VERSION)assert.equal(version.version,process.env.EXPECTED_VERSION);
const result=await call('/api/quote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({weight_grams:1500,zone:'local'})});
assert.equal(result.status,200);assert.equal((await result.json()).amount_paise,6400);
assert.match(await(await call('/metrics')).text(),/releaseguard_ready 1/);
console.log('Smoke checks passed:',JSON.stringify(version));
