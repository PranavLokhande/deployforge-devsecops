import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const page = readFileSync(new URL('./index.html', import.meta.url));
const buckets = [0.005,0.01,0.025,0.05,0.1,0.25,0.5,1,2.5,5];
const paths = new Set(['/','/livez','/readyz','/api/version','/api/quote','/metrics','/demo/fault']);
const noMetrics = new Set(['/livez','/readyz','/metrics']);

export function calculateQuote(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
    Object.keys(input).some(k => !['weight_grams','zone'].includes(k))) throw new Error('Invalid quote input');
  const {weight_grams,zone}=input;
  if (!Number.isInteger(weight_grams)||weight_grams<1||weight_grams>30000) throw new Error('weight_grams must be an integer between 1 and 30000');
  const rates=new Map([['local',[4000,1200,1]],['regional',[7000,2200,3]],['national',[11000,3500,5]]]);
  if(!rates.has(zone))throw new Error('zone must be local, regional or national');
  const [base,perKg,days]=rates.get(zone);
  return {zone,weight_grams,currency:'INR',amount_paise:base+Math.ceil(weight_grams/1000)*perKg,estimated_days:days};
}

class Metrics {
  constructor(){this.counts=new Map();this.hist=new Map();}
  observe(route,status,seconds){
    const key=JSON.stringify([route,String(status)]);
    this.counts.set(key,(this.counts.get(key)||0)+1);
    const h=this.hist.get(route)||{buckets:buckets.map(()=>0),count:0,sum:0};
    h.count++;h.sum+=seconds;
    buckets.forEach((b,i)=>{if(seconds<=b)h.buckets[i]++;});
    this.hist.set(route,h);
  }
  render(ready){
    const lines=['# HELP releaseguard_http_requests_total HTTP responses excluding probes and scrapes.','# TYPE releaseguard_http_requests_total counter'];
    for(const [key,n] of this.counts){const [r,s]=JSON.parse(key);lines.push('releaseguard_http_requests_total{route='+JSON.stringify(r)+',status='+JSON.stringify(s)+'} '+n);}
    lines.push('# HELP releaseguard_http_request_duration_seconds HTTP response duration.','# TYPE releaseguard_http_request_duration_seconds histogram');
    for(const [r,h] of this.hist){
      const label='route='+JSON.stringify(r);
      buckets.forEach((b,i)=>lines.push('releaseguard_http_request_duration_seconds_bucket{'+label+',le="'+b+'"} '+h.buckets[i]));
      lines.push('releaseguard_http_request_duration_seconds_bucket{'+label+',le="+Inf"} '+h.count,
        'releaseguard_http_request_duration_seconds_sum{'+label+'} '+h.sum,'releaseguard_http_request_duration_seconds_count{'+label+'} '+h.count);
    }
    lines.push('# HELP releaseguard_ready Whether the service accepts traffic.','# TYPE releaseguard_ready gauge','releaseguard_ready '+Number(ready));
    return lines.join('\n')+'\n';
  }
}

function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));}
function error(res,status,message){json(res,status,{error:message});}
async function readJSON(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw Object.assign(new Error('Content-Type must be application/json'),{status:415});
  const chunks=[];let size=0;
  if(Number(req.headers['content-length'])>8192){req.resume();throw Object.assign(new Error('Request body exceeds 8 KiB'),{status:413});}
  for await(const chunk of req.iterator({destroyOnReturn:false})){
    size+=chunk.length;
    if(size>8192){req.resume();throw Object.assign(new Error('Request body exceeds 8 KiB'),{status:413});}
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Object.assign(new Error('Invalid JSON'),{status:400});}
}

export function createService({version='dev',commit='local',instance='local',demoMode=false,logger=()=>{}}={}){
  let ready=true;
  const metrics=new Metrics();
  const server=http.createServer({requestTimeout:10000,headersTimeout:5000,maxHeaderSize:16384},async(req,res)=>{
    const start=performance.now(),requestId=randomUUID();
    let url;try{url=new URL(req.url,'http://localhost');}catch{error(res,400,'Invalid request URL');return;}
    const path=paths.has(url.pathname)?url.pathname:'unmatched';
    res.setHeader('X-Request-ID',requestId);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.on('finish',()=>{
      if(noMetrics.has(path))return;
      const ms=performance.now()-start;
      metrics.observe(path,res.statusCode,ms/1000);
      logger({event:'http_request',request_id:requestId,route:path,method:req.method,status:res.statusCode,duration_ms:Math.round(ms*100)/100});
    });
    try{
      const expected=path==='/api/quote'?'POST':'GET';
      if(path==='unmatched'){error(res,404,'Not found');return;}
      if(req.method!==expected){res.setHeader('Allow',expected);error(res,405,'Method not allowed');return;}
      if(path==='/livez'){json(res,200,{status:'alive'});return;}
      if(path==='/readyz'){json(res,ready?200:503,{status:ready?'ready':'not ready'});return;}
      if(path==='/api/version'){json(res,200,{version,commit,instance,demo_mode:demoMode});return;}
      if(path==='/metrics'){res.writeHead(200,{'Content-Type':'text/plain; version=0.0.4; charset=utf-8'});res.end(metrics.render(ready));return;}
      if(path==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page);return;}
      if(path==='/api/quote'){
        if(!ready){error(res,503,'Not ready');return;}
        const data=await readJSON(req);
        let result;try{result=calculateQuote(data);}catch(e){error(res,400,e.message);return;}
        json(res,200,result);return;
      }
      if(path==='/demo/fault'){
        if(!demoMode){error(res,404,'Not found');return;}
        const mode=url.searchParams.get('mode');
        if(mode==='error'){error(res,503,'Simulated downstream outage');return;}
        if(mode==='slow'){await new Promise(resolve=>setTimeout(resolve,700));if(!res.destroyed)json(res,200,{status:'simulated latency'});return;}
        error(res,400,'mode must be error or slow');return;
      }
    }catch(e){
      if(!res.headersSent&&!res.destroyed){error(res,e.status||500,e.status?e.message:'Internal server error');}
      logger({event:'request_error',request_id:requestId,route:path,status:e.status||500});
    }
  });
  server.keepAliveTimeout=5000;
  return {server,setReady(value){ready=Boolean(value);}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const logger=data=>console.log(JSON.stringify({timestamp:new Date().toISOString(),...data}));
  const svc=createService({version:process.env.APP_VERSION||'dev',commit:process.env.GIT_COMMIT||'local',instance:process.env.HOSTNAME||'local',demoMode:process.env.DEMO_MODE==='true',logger});
  const port=Number(process.env.PORT||8080);
  svc.server.listen(port,'0.0.0.0',()=>logger({event:'service_started',port,version:process.env.APP_VERSION||'dev'}));
  let shuttingDown=false;
  function shutdown(){
    if(shuttingDown)return;shuttingDown=true;
    svc.setReady(false);logger({event:'shutdown_started'});
    const deadline=setTimeout(()=>{svc.server.closeAllConnections();process.exit(1);},12000);deadline.unref();
    setTimeout(()=>svc.server.close(err=>{clearTimeout(deadline);logger({event:'shutdown_completed',success:!err});process.exit(err?1:0);}),2000);
  }
  process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
}
