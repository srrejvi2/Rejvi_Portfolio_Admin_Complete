import {editions,available} from './public/catalog.js';
import {createHash,randomBytes} from 'node:crypto';
import {isIP} from 'node:net';
import {db,getContent,readSetting,writeSetting,withStorageRequest,backupStatus,knownVisitor,
 analyticsSummary as legacySummary,remoteStorage} from './db.mjs';
import {fail} from './validate.mjs';

// All dashboards and exports receive summaries only. No event journal, IP,
// full URL, query string, raw user agent or new visitor hash is persisted.
const key='metrics.v1';
const dayMs=86400000;
const dateKey=ms=>new Date(ms).toISOString().slice(0,10);
const dimensions=['devices','browsers','countries','referrers','articles','projects','pages'];
const counters=['pageviews','downloads','engagedSeconds'];
const day=()=>({pageviews:0,downloads:0,engagedSeconds:0,...Object.fromEntries(dimensions.map(d=>[d,{}]))});
function increment(bucket,label,n=1){
 if(!Object.hasOwn(bucket,label)&&Object.keys(bucket).length>=24)label='Other';
 // Titles can be JS property names. Never invoke a prototype setter.
 if(Object.hasOwn(bucket,label))bucket[label]+=n;
 else Object.defineProperty(bucket,label,{value:n,writable:true,enumerable:true,configurable:true});
}

// HyperLogLog, 4 KiB regardless of traffic. Existing visitors remain intact
// and continue to contribute exactly to the original all-time totals.
const size=4096;
function registerVisit(batch,cookie){
 const digest=createHash('sha256').update(cookie).digest();
 batch.visits++;
 if(knownVisitor(digest.toString('hex')))return;
 const index=digest.readUInt16BE(0)&(size-1);
 batch.registers[index]=Math.max(batch.registers[index],Math.clz32(digest.readUInt32BE(2))+1);
}
function estimate(registers){
 let sum=0,zeros=0;
 for(const rank of registers){sum+=2**-rank;if(rank===0)zeros++;}
 const raw=(0.7213/(1+1.079/size))*size*size/sum;
 return Math.round(raw<=2.5*size&&zeros?size*Math.log(size/zeros):raw);
}
const newBatch=()=>({id:randomBytes(16).toString('hex'),days:{},visits:0,registers:Buffer.alloc(size)});
let pending=newBatch(),saving=null,writer=null,timer=null;
const hasEvents=batch=>batch.visits>0||Object.keys(batch.days).length>0;
function merged(...batches){
 const state=readSetting(key,{days:{},visits:0});
 const registers=state.registers?Buffer.from(state.registers,'base64'):Buffer.alloc(size);
 if(registers.length!==size||!state.days||!Number.isSafeInteger(state.visits))throw Error('Invalid analytics summary.');
 const earliest=dateKey(Date.now()-29*dayMs);
 for(const batch of batches){
  if(!batch||batch.id===state.lastBatch)continue;
  state.visits+=batch.visits;
  for(let i=0;i<size;i++)registers[i]=Math.max(registers[i],batch.registers[i]);
  for(const [date,delta] of Object.entries(batch.days)){
   const target=state.days[date]??=day();
   for(const field of counters)target[field]+=delta[field];
   for(const d of dimensions){
    for(const [label,n] of Object.entries(delta[d]))increment(target[d],label,n);
   }
  }
  state.lastBatch=batch.id;
 }
 for(const date of Object.keys(state.days))if(date<earliest)delete state.days[date];
 state.registers=registers.toString('base64');
 return state;
}
export function analyticsSummary(){
 const summary=legacySummary();
 const data=merged(saving,pending);
 summary.totalVisits+=data.visits;
 summary.uniqueVisitors+=estimate(Buffer.from(data.registers,'base64'));
 return summary;
}
function dashboard(){
 const {days}=merged(saving,pending),now=Date.now();
 const out={pageviews:0,downloads:0,engagedSeconds:0,timeline:[],backup:backupStatus()};
 const groups=Object.fromEntries(dimensions.map(d=>[d,new Map()]));
 for(let i=29;i>=0;i--){
  const date=dateKey(now-i*dayMs),row=days[date]||day(),point={date};
  for(const field of counters){point[field]=row[field];out[field]+=row[field];}
  out.timeline.push(point);
  for(const d of dimensions){
   const group=groups[d];
   for(const [label,n] of Object.entries(row[d]))group.set(label,(group.get(label)||0)+n);
  }
 }
 out.averageSeconds=out.pageviews?Math.round(out.engagedSeconds/out.pageviews):0;
 for(const d of dimensions){
  out[d]=Array.from(groups[d],([label,count])=>({label,count})).sort((a,b)=>b.count-a.count).slice(0,25);
 }
 return out;
}

// At most one in-flight batch. On failure keep its ID and data separate from
// arrivals so an ambiguous acknowledgement can be retried without double counting.
function schedule(){
 if(timer)return;
 timer=setTimeout(()=>{
  timer=null;
  flushBatch(false).catch(()=>console.warn('Analytics batch deferred.'));
 },remoteStorage?10*60_000:30_000);
 timer.unref();
}
function flushBatch(verifySnapshot){
 if(writer)return writer;
 if(timer){clearTimeout(timer);timer=null;}
 if(!saving&&!hasEvents(pending))return Promise.resolve();
 if(!saving){saving=pending;pending=newBatch();}
 writer=Promise.resolve().then(()=>withStorageRequest(true,()=>{
  const data=merged(saving);
  writeSetting(key,data);
 },{verifySnapshot})).then(()=>{saving=null;}).finally(()=>{
  writer=null;
  if(saving||hasEvents(pending))schedule();
 });
 return writer;
}

// On shutdown, also drain events received during an earlier background save.
// Verify the remote generation before that final write on a rolling deploy.
export async function flushMetrics(){
 while(writer||saving||hasEvents(pending))await flushBatch(true);
}

// A single per-minute memory window with a hard ceiling. Counting visitors
// must not create storage transactions or persistent rate-limit records.
let windowStart=0,total=0;
const counts=new Map();
function permit(ip){
 const now=Date.now();
 if(now-windowStart>=60_000){windowStart=now;counts.clear();total=0;}
 if(total>=2400||(counts.get(ip)||0)>=100)fail(429,'Please try again later.');
 counts.set(ip,(counts.get(ip)||0)+1);
 total++;
}
function country(headers){
 // Enable only behind a proxy configured to strip and overwrite this header.
 const name=process.env.TRUSTED_COUNTRY_HEADER?.toLowerCase();
 if(process.env.TRUST_PROXY!=='1'||!['cf-ipcountry','x-vercel-ip-country','cloudfront-viewer-country'].includes(name))return 'Unknown';
 const code=headers[name];
 return typeof code==='string'&&/^[A-Z]{2}$/.test(code)&&code!=='XX'?code:'Unknown';
}
function referrer(raw){
 if(!raw)return 'Direct';
 if(typeof raw!=='string'||raw.length>2048)return 'Other';
 try{
  const {protocol,hostname}=new URL(raw);
  if(!['http:','https:'].includes(protocol)||isIP(hostname)||hostname.length>80||
     !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(hostname))return 'Other';
  return hostname.replace(/^www\./,'');
 }catch{return 'Other';}
}
function client(headers){
 const ua=String(headers['user-agent']||'').slice(0,512);
 const device=/bot|crawler|spider/i.test(ua)?'Bot':/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)?'Tablet':
  /Mobi|iPhone|Android/i.test(ua)?'Mobile':ua?'Desktop':'Unknown';
 const browser=/Edg(?:A|iOS)?\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/Firefox|FxiOS/.test(ua)?'Firefox':
  /Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other';
 return {device,browser};
}

let cached=null;
function publicCatalog(){
 const source=db.prepare('SELECT json FROM content WHERE id=1').get().json;
 if(cached&&cached.source===source&&cached.expires>Date.now())return cached;
 const c=getContent(),pages=new Set(['/','/privacy']),projects=new Map(),articles=new Map();
 for(const key of Object.keys(editions))if(available(c,key))pages.add('/'+key);
 for(const pg of c.pages.filter(p=>p.visible)){
  pages.add('/'+pg.slug);
  if(pg.id==='work')for(const p of c.projects.filter(p=>p.published))projects.set('/projects/'+p.id,p.title);
  if(pg.id==='articles'){
   const list=db.prepare("SELECT id,slug,title,excerpt,category,tags,cover,created,updated,published_at,comments FROM articles WHERE status='published' ORDER BY published_at DESC,id DESC").all();
   for(const a of list)articles.set('/articles/'+a.slug,a.title);
  }
 }
 cached={source,enabled:c.site.analyticsEnabled!==false,pages,projects,articles,expires:Date.now()+30_000};
 return cached;
}
function recordEvent(event,headers,{pages,articles,projects}){
 if(!event||!['page','download','engagement','article','project'].includes(event.type))fail(400,'Invalid event.');
 const date=dateKey(Date.now());
 if(event.type==='engagement'&&(!Number.isInteger(event.seconds)||event.seconds<1||event.seconds>1800))fail(400,'Invalid active time.');
 const path=typeof event.path==='string'?event.path.slice(0,256).split(/[?#]/,1)[0]:'/';
 if(!pending.days[date]&&Object.keys(pending.days).length>=30){
  const cutoff=dateKey(Date.now()-29*dayMs);
  for(const old of Object.keys(pending.days))if(old<cutoff)delete pending.days[old];
 }
 const row=pending.days[date]??=day();
 if(event.type==='engagement'){row.engagedSeconds+=event.seconds;return;}
 if(event.type==='download'){row.downloads++;return;}
 if(event.type==='page'){
  const {device,browser}=client(headers);
  row.pageviews++;
  increment(row.devices,device);
  increment(row.browsers,browser);
  increment(row.countries,country(headers));
  increment(row.referrers,referrer(event.referrer));
  increment(row.pages,pages.has(path)?path:articles.has(path)?'/articles/…':projects.has(path)?'/projects/…':'Other');
  return;
 }
 // Resolve titles against the public catalogue, never save client-supplied text.
 const collection=event.type==='article'?articles:projects;
 const title=collection.get(path);
 if(title)increment(row[event.type+'s'],String(title).slice(0,96));
}
export async function handleMetrics({path,req,res,body,send,auth,ip,production}){
 if(path==='/api/admin/metrics'&&req.method==='GET'){
  await auth();
  send(200,dashboard());
  return true;
 }
 const visit=path==='/api/visit';
 if((!visit&&path!=='/api/metrics')||req.method!=='POST')return false;
 permit(ip);
 if(req.headers.dnt==='1'||req.headers['sec-gpc']==='1'){send(201,{ok:true});return true;}
 const catalog=publicCatalog();
 if(!catalog.enabled){send(201,{ok:true});return true;}
 if(visit){
  let id=(req.headers.cookie||'').match(/(?:^|;\s*)sitevisitor=([a-f0-9]{48})(?:;|$)/)?.[1];
  if(!id){
   id=randomBytes(24).toString('hex');
   res.setHeader('Set-Cookie',`sitevisitor=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000${production?'; Secure':''}`);
  }
  registerVisit(pending,id);
 }else{
  recordEvent(await body(req),req.headers,catalog);
 }
 schedule();
 send(201,{ok:true});
 return true;
}
