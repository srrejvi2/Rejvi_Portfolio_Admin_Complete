import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

// Each test uses its own data directory. Stub the SDK transport entirely,
// even when this suite is run in a shell with production variables set.
async function sandbox(t){
 const saved={...process.env};
 const dir=await mkdtemp(join(tmpdir(),'rejvi-metrics-'));
 for(const key of Object.keys(process.env))if(key.startsWith('SUPABASE_'))delete process.env[key];
 process.env.DATA_DIR=dir;
 process.env.NODE_ENV='test';
 process.env.TRUST_PROXY='0';
 delete process.env.TRUSTED_COUNTRY_HEADER;
 t.after(async()=>{
  for(const key of Object.keys(process.env))if(!Object.hasOwn(saved,key))delete process.env[key];
  Object.assign(process.env,saved);
  await rm(dir,{recursive:true,force:true});
 });
}

test('private SQLite settings round-trip JSON independently of editable content, sessions and legacy settings',async t=>{
 await sandbox(t);
 const first=await import('../db.mjs?sqlite');
 const content=first.getContent();
 const value={enabled:true,list:[7,null,false,'nested']};
 first.writeSetting('security.mfa',value);
 first.writeSetting('security.log',[{record:'test'}]);
 first.writeSetting('empty',null);
 first.writeSetting('counter',1);
 first.writeSetting('counter',0);
 assert.equal(first.readSetting('missing',55),55);
 assert.equal(first.readSetting('empty',55),null);
 assert.equal(first.readSetting('counter',9),0);
 first.readSetting('security.mfa').enabled=false;
 assert.deepEqual(first.readSetting('security.mfa'),value);
 assert.deepEqual(first.getContent(),content);
 assert.throws(()=>first.writeSetting('unsafe key',{}));
 assert.throws(()=>first.writeSetting('missing',undefined));
 first.db.close();
 const copy=await import('../db.mjs?sqliteAgain');
 assert.deepEqual(copy.readSetting('security.mfa'),value);
 assert.deepEqual(copy.readSetting('security.log'),[{record:'test'}]);
 assert.equal(copy.db.prepare('SELECT value FROM settings WHERE key=?').get('bundled-articles-v1').value,'done');
 copy.db.close();
});

function fakeStore(t,missing=false){
 Object.assign(process.env,{SUPABASE_URL:'https://storage.invalid',SUPABASE_SECRET_KEY:'fixture-only',
  SUPABASE_INITIALIZE:'1',NODE_ENV:'production'});
 const statePath='/storage/v1/object/rejvi-state/portfolio-state.json';
 const privatePath='/storage/v1/object/rejvi-state/';
 const historicId='b'.repeat(48);
 const data={
  version:4,content:JSON.stringify({
   profile:{name:'Test',contactVersion:'contact-v1'},projects:[{id:'test',published:true,title:'Project name'}],
   pages:[{id:'work',slug:'work',visible:true},{id:'articles',slug:'articles',visible:true}]
  }),
  articles:[{id:2,title:'Published article',slug:'published',status:'published'},{id:3,title:'Private draft',slug:'draft',status:'draft'}],
  preRepairBackup:'backups/pre-repair-legacy.json',settings:{'bundled-articles-v1':'done','reaction-secret':'fixture'},
  visitors:[{visitor:createHash('sha256').update(historicId).digest('hex'),visits:5}],
  messages:[{id:123,text:'Original'}],extra:{keep:true}
 };
 const original=JSON.stringify(data);
 const files=new Map([[privatePath+data.preRepairBackup,'OLD IMMUTABLE BACKUP']]);
 if(!missing)files.set(statePath,original);
 const store={files,historicId,statePath,original,privatePath,writes:[],denied:false};
 const reply=(status,obj)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});
 t.mock.method(globalThis,'fetch',async (target,options)=>{
  const {pathname:path}=new URL(target);
  const method=options.method||'GET';
  if(path.startsWith('/storage/v1/bucket/'))return reply(200,{public:path.endsWith('/rejvi-media')});
  if(method==='GET')return files.has(path)?new Response(files.get(path)):
   reply(404,{statusCode:'404',code:'NoSuchKey',message:'Object not found'});
  store.writes.push({method,path});
  if(store.denied||!path.startsWith(privatePath))return reply(403,{statusCode:'403',message:'Denied'});
  if(method==='PUT'&&!files.has(path))return reply(404,{statusCode:'404',message:'Object not found'});
  if(method==='POST'&&files.has(path))return reply(409,{statusCode:'409',message:'Duplicate'});
  if(!['POST','PUT'].includes(method))return reply(405,{statusCode:'405',message:'Unexpected method'});
  files.set(path,Buffer.from(options.body).toString());
  return reply(200,{Id:'test',Key:path});
 });
 return store;
}

test('web startup with an obsolete initialization flag never recreates missing state',async t=>{
 await sandbox(t);
 const store=fakeStore(t,true);
 await assert.rejects(import('../db.mjs?missing'),{code:'STORAGE_UNAVAILABLE'});
 assert.deepEqual(store.writes,[]);
});

test('a new immutable checkpoint preserves the prior release, rotates three owned slots and refuses foreign changes',async t=>{
 await sandbox(t);
 const store=fakeStore(t);
 const {files,original,privatePath,statePath}=store;
 const read=()=>JSON.parse(files.get(statePath));
 const {backupStatus,writeSetting,withStorageRequest}=await import('../db.mjs?rotate');
 assert.ok(backupStatus().verifiedAt);
 assert.equal(files.get(statePath),original);
 const initial=JSON.parse(original);
 const legacy=privatePath+initial.preRepairBackup;
 const write=n=>withStorageRequest(true,()=>writeSetting('sequence',n));
 await write(0);
 const marker=read().classicBackupV1;
 const current=privatePath+marker.path;
 assert.equal(files.get(current),original);
 assert.equal(read().preRepairBackup,initial.preRepairBackup);
 let clock=Date.now();
 t.mock.method(Date,'now',()=>clock);
 for(let i=1;i<=4;i++){
  clock+=8*86400000;
  const previous=files.get(statePath);
  await write(i);
  const path=privatePath+'backups/classic-'+marker.namespace+'/weekly-'+(i-1)%3+'.json';
  assert.equal(files.get(path),previous);
 }
 assert.equal(files.size,6); // state, old + new immutable checkpoints, three weekly slots
 const foreign=privatePath+'backups/classic-'+marker.namespace+'/weekly-1.json';
 files.set(foreign,'UNRELATED');
 clock+=8*86400000;
 await write(5);
 assert.equal(files.get(foreign),'UNRELATED');
 assert.equal(files.get(current),original);
 assert.equal(files.get(legacy),'OLD IMMUTABLE BACKUP');
 assert.deepEqual(read().extra,initial.extra);
 assert.deepEqual(read().messages,initial.messages);
 files.delete(statePath);
 await assert.rejects(write(6),{code:'STORAGE_UNAVAILABLE'});
 assert.equal(files.has(statePath),false);
 assert.ok(store.writes.every(w=>w.method!=='DELETE'));
});

test('analytics aggregate across requests, honor opt-outs, reject untrusted data and recover after a failed batch',async t=>{
 await sandbox(t);
 const store=fakeStore(t),initial=JSON.parse(store.original);
 const {db,readSetting,writeSetting,withStorageRequest}=await import('../db.mjs');
 const {handleMetrics,analyticsSummary,flushMetrics}=await import('../metrics.mjs');
 await withStorageRequest(true,()=>{
  writeSetting('security.mfa',{secret:'PRIVATE_MARKER'});
  writeSetting('security.log',[{event:'test'}]);
 });
 const read=()=>JSON.parse(store.files.get(store.statePath));
 assert.deepEqual(readSetting('security.mfa'),{secret:'PRIVATE_MARKER'});
 assert.deepEqual(read().securityLog,[{event:'test'}]);
 const before=store.writes.length;
 async function request(path,event,headers={},authorized=true){
  const req={method:event?'POST':'GET',headers};
  const result={};
  const handled=await handleMetrics({path,req,ip:'192.0.2.7',production:true,
   res:{setHeader:(key,value)=>{result.cookie=value;}},body:async()=>event,
   auth:()=>{if(!authorized)throw Error('Unauthorized');},send:(status,body)=>Object.assign(result,{status,body})});
  assert.equal(handled,true);
  return result;
 }
 const report=async()=>(await request('/api/admin/metrics')).body;
 const record=(event,headers)=>request('/api/metrics',event,headers);
 const visit=headers=>request('/api/visit',{},headers);
 await assert.rejects(request('/api/admin/metrics',null,{},false),/Unauthorized/);
 const first=await visit({});
 assert.match(first.cookie,/HttpOnly.*Secure/);
 await visit({cookie:first.cookie.split(';')[0]});
 await visit({cookie:'sitevisitor='+store.historicId});
 assert.equal((await visit({'sec-gpc':'1'})).cookie,undefined);
 assert.deepEqual(analyticsSummary(),{uniqueVisitors:2,totalVisits:8,subscribers:0});
 await record({type:'page',path:'/work?abc=private',referrer:'https://test:private@www.example.org/path?secret=1'},
  {'user-agent':'Mobile Chrome/33 privateUA','cf-ipcountry':'CA'});
 process.env.TRUST_PROXY='1';process.env.TRUSTED_COUNTRY_HEADER='cf-ipcountry';
 await record({type:'page',path:'/untrusted/private',referrer:'http://192.0.2.7/internal'},{'cf-ipcountry':'MY'});
 await record({type:'page',path:'/'},{dnt:'1'});
 await record({type:'download'});
 await record({type:'article',path:'/articles/published',title:'untrusted'});
 await record({type:'article',path:'/articles/draft'});
 await record({type:'project',path:'/projects/test'});
 await record({type:'engagement',seconds:42});
 await assert.rejects(record({type:'engagement',seconds:9000}),{status:400});
 await assert.rejects(record({type:'other'}),{status:400});
 const summary=await report();
 assert.equal(summary.timeline.length,30);
 assert.equal(summary.timeline.at(-1).pageviews,2);
 assert.equal(summary.pageviews,2);
 assert.equal(summary.downloads,1);
 assert.equal(summary.engagedSeconds,42);
 assert.equal(summary.averageSeconds,21);
 assert.deepEqual(summary.countries,[{label:'Unknown',count:1},{label:'MY',count:1}]);
 assert.equal(summary.devices[0].label,'Mobile');
 assert.equal(summary.browsers[0].label,'Chrome');
 assert.equal(summary.referrers[0].label,'example.org');
 assert.deepEqual(summary.projects,[{label:'Project name',count:1}]);
 assert.deepEqual(summary.articles,[{label:'Published article',count:1}]);
 assert.doesNotMatch(JSON.stringify(summary),/PRIVATE_MARKER|untrusted|private|192\.0\.2\.7|draft/i);
 assert.equal(before,store.writes.length);
 store.denied=true;
 await assert.rejects(flushMetrics(),{code:'STORAGE_UNAVAILABLE'});
 store.denied=false;
 assert.deepEqual(await report(),summary);
 const writes=store.writes.length;
 await Promise.all([flushMetrics(),flushMetrics()]);
 assert.equal(store.writes.length,writes+1);
 assert.deepEqual(await report(),summary);
 assert.deepEqual(read().visitors,initial.visitors);
 assert.deepEqual(read().messages,initial.messages);
 assert.deepEqual(read().extra,initial.extra);
 assert.doesNotMatch(JSON.stringify(readSetting('metrics.v1')),/PRIVATE_MARKER|untrusted|private|192\.0\.2\.7|draft/i);
 for(let i=0;i<40;i++)await record({type:'page',path:'/',referrer:'https://test'+i+'.org'});
 await flushMetrics();
 const day=Object.values(readSetting('metrics.v1').days)[0];
 assert.ok(Object.keys(day.referrers).length<=25);
 assert.ok(day.referrers.Other>0);
 const setAnalytics=value=>withStorageRequest(true,()=>{
  const c=JSON.parse(read().content);
  c.site={analyticsEnabled:value};
  db.prepare('UPDATE content SET json=? WHERE id=1').run(JSON.stringify(c));
 });
 await setAnalytics(false);
 assert.equal((await visit({})).cookie,undefined);
 await record({type:'download'});
 assert.equal((await report()).downloads,1);
 await setAnalytics(true);
 await assert.rejects(async()=>{for(let i=0;i<100;i++)await record({type:'download'});},{status:429});
 await flushMetrics();
});
