import {upgrade} from './defaults.mjs';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {bundledArticles} from './article-seed.mjs';

export const root=dirname(fileURLToPath(import.meta.url));
export const dataDir=resolve(process.env.DATA_DIR||resolve(root,'data'));
mkdirSync(dataDir,{recursive:true});

const supabaseUrl=String(process.env.SUPABASE_URL||'').trim().replace(/\/+$/,'');
const supabaseKey=String(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim();
export const remoteStorage=Boolean(supabaseUrl&&supabaseKey);
export const mediaBucket=process.env.SUPABASE_MEDIA_BUCKET||'rejvi-media';
const stateBucket=process.env.SUPABASE_STATE_BUCKET||'rejvi-state';
const stateObject='portfolio-state.json';
if(Boolean(supabaseUrl)!==Boolean(supabaseKey))throw Error('Incomplete Supabase configuration. Refusing to switch databases.');
if(remoteStorage&&stateBucket===mediaBucket)throw Error('Private state and public media must use different buckets.');
// A stale environment flag must never initialize a replacement during a deploy.
const initializing=process.env.SUPABASE_INITIALIZE==='1' &&
 resolve(process.argv[1]||'.')===resolve(root,'scripts/setup.mjs');

export let db;
let committed=null;
let supabase=null;
let dirty=false;
const writes=new AsyncLocalStorage();
let writeTail=Promise.resolve();
const current=()=>writes.getStore()?.data??committed;
const fingerprint=raw=>createHash('sha256').update(raw).digest('hex');
let pendingBackup=null, lastHash=null, lastRaw=null, recheck=false;
const productionBackup=remoteStorage&&process.env.NODE_ENV==='production';
const rotationInterval=7*24*60*60*1000;
const slots=3;
let retryRotationAfter=0;

const clone=x=>structuredClone(x);
const nextId=rows=>rows.length?Math.max(...rows.map(x=>Number(x.id)||0))+1:1;
const nowIso=()=>new Date().toISOString();

function emptyState(){
 return {
  version:4,
  content:readFileSync(resolve(root,'seed.json'),'utf8'),
  admin:null,
  sessions:[],messages:[],limits:[],articles:[],comments:[],reactions:[],content_history:[],
  settings:{},media:[],subscribers:[],visitors:[]
 };
}

// Only supply absent legacy fields. Never silently replace a malformed collection.
function ensureShape(s){
 if(!s||typeof s!=='object'||Array.isArray(s)||!s.content||Number(s.version)>4)
  throw Error('Unrecognized portfolio state. Storage left unchanged.');
 const out={...emptyState(),...s};
 for(const key of ['sessions','messages','limits','articles','comments','reactions','content_history','media','subscribers','visitors']){
  if(!Array.isArray(out[key])||out[key].some(item=>!item||typeof item!=='object'||Array.isArray(item)))
   throw Error('Invalid state collection: '+key);
 }
 if(!out.settings||typeof out.settings!=='object'||Array.isArray(out.settings))throw Error('Invalid state settings.');
 if(out.admin!==null&&(!out.admin?.email||!out.admin.salt||!out.admin.hash))throw Error('Invalid owner record.');
 if(typeof out.content!=='string')out.content=JSON.stringify(out.content);
 const c=JSON.parse(out.content);
 if(!c?.profile||typeof c.profile!=='object'||!Array.isArray(c.projects))throw Error('Invalid portfolio content.');
 out.version=4;
 return out;
}

class StorageFailure extends Error {
 constructor(operation,error){
  super('Storage temporarily unavailable. Please retry in a moment.');
  this.status=503;
  this.code='STORAGE_UNAVAILABLE';
  // Do not print keys, URLs, request bodies or account details.
  console.error('Storage operation failed:',operation,Number(error?.statusCode)||Number(error?.status)||'network');
 }
}
function statusOf(e){return Number(e?.statusCode)||Number(e?.status)||0;}
async function attempt(operation,call){
 for(let i=0;;i++){
  let result;
  try{result=await call();}catch(error){result={error};}
  if(!result.error)return result;
  const status=statusOf(result.error);
  if(i>=2||(status&&status<500&&![408,425,429].includes(status)))return result;
  console.warn('Temporary storage failure:',operation,status||'network','retry',i+1);
  await sleep(250*(2**i)+Math.floor(Math.random()*75));
 }
}
const privateFiles=()=>supabase.storage.from(stateBucket);
const readRemote=()=>attempt('read state',()=>privateFiles().download(stateObject,{cacheNonce:String(Date.now())}));
const jsonOptions={contentType:'application/json',cacheControl:'0',upsert:false};

// Keep every prior recovery copy. This release has a distinct immutable
// checkpoint, even when the original pre-repair backup already exists.
async function backupHash(path){
 const check=await attempt('check backup',()=>privateFiles().download(path,{cacheNonce:String(Date.now())}));
 if(check.error)throw new StorageFailure('check backup',check.error);
 return fingerprint(await check.data.text());
}
async function verifyBackup(path,raw,previous=null){
 const hash=fingerprint(raw);
 if(previous){
  const existing=await backupHash(path);
  if(existing===hash)return; // acknowledgement lost on a previous attempt
  if(existing!==previous)throw new StorageFailure('backup slot changed',{status:409});
 }
 const saved=await attempt('backup',()=>previous?
  privateFiles().update(path,Buffer.from(raw),jsonOptions):
  privateFiles().upload(path,Buffer.from(raw),jsonOptions));
 if(saved.error&&![400,409].includes(statusOf(saved.error)))throw new StorageFailure('backup',saved.error);
 if(await backupHash(path)!==hash)throw new StorageFailure('verify backup',{status:409});
}
async function protectOriginal(){
 if(!pendingBackup)return;
 const {raw,path}=pendingBackup;
 await verifyBackup(path,raw);
 pendingBackup=null;
 console.log('Verified private pre-update portfolio backup.');
}
export function backupStatus(){
 return {enabled:productionBackup,verifiedAt:productionBackup&&!pendingBackup?
  current()?.classicBackupV1?.verifiedAt??null:null};
}
async function rotateBackup(data){
 const marker=data.classicBackupV1;
 if(!productionBackup||!marker||Date.now()<retryRotationAfter||
    Date.now()-Date.parse(marker.verifiedAt)<rotationInterval)return;
 // Only the three slots allocated by this release can rotate. Never enumerate
 // or delete other files. Snapshot the last successful state, not the draft.
 const index=marker.next;
 const path='backups/classic-'+marker.namespace+'/weekly-'+index+'.json';
 try{
  await verifyBackup(path,lastRaw,marker.hashes[index]);
  marker.hashes[index]=lastHash;
  marker.next=(index+1)%slots;
  marker.verifiedAt=nowIso();
 }catch{
  // An optional weekly backup outage must not lock the owner out.
  retryRotationAfter=Date.now()+3600000;
  console.warn('Weekly backup postponed; retaining the previous recovery point.');
 }
}
async function loadSnapshot(raw){
 const next=ensureShape(JSON.parse(raw));
 const marker=next.classicBackupV1;
 if(productionBackup&&marker!==undefined&&(
  !/^backups\/pre-classic-[a-f0-9]{64}\.json$/.test(marker?.path)||
  !/^[a-f0-9]{32}$/.test(marker.namespace)||!Number.isFinite(Date.parse(marker.verifiedAt))||
  !Number.isInteger(marker.next)||marker.next<0||marker.next>=slots||
  !Array.isArray(marker.hashes)||marker.hashes.length!==slots||
  marker.hashes.some(h=>h!==null&&!/^[a-f0-9]{64}$/.test(h))
 ))throw Error('Invalid backup metadata. Storage left unchanged.');
 committed=next;
 lastRaw=raw;
 lastHash=fingerprint(raw);
 recheck=true;
 pendingBackup=null;
 if(productionBackup&&!marker){
  const path='backups/pre-classic-'+lastHash+'.json';
  pendingBackup={raw,path};
  committed.preRepairBackup??=path;
  committed.classicBackupV1={path,verifiedAt:nowIso(),namespace:randomBytes(16).toString('hex'),
   hashes:Array(slots).fill(null),next:0};
  try{await protectOriginal();}catch{console.warn('Backup pending. Writes require a verified backup.');}
 }
}

async function initSupabase(){
 const {createClient}=await import('@supabase/supabase-js');
 const boundedFetch=(url,options={})=>{
  const timeout=AbortSignal.timeout(8000);
  return fetch(url,{...options,signal:options.signal?AbortSignal.any([options.signal,timeout]):timeout});
 };
 supabase=createClient(supabaseUrl,supabaseKey,{global:{fetch:boundedFetch},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 async function ensureBucket(name,isPublic,opts){
  const {data,error}=await attempt('check bucket',()=>supabase.storage.getBucket(name));
  if(!error&&data){
   if(data.public!==isPublic)throw Error('Unexpected bucket privacy. No permissions were changed.');
   return;
  }
  if(!initializing||statusOf(error)!==404)throw new StorageFailure('check bucket',error);
  const created=await supabase.storage.createBucket(name,{public:isPublic,...opts});
  if(created.error)throw new StorageFailure('create bucket',created.error);
 }
 await ensureBucket(stateBucket,false,{fileSizeLimit:'5MB',allowedMimeTypes:['application/json']});
 await ensureBucket(mediaBucket,true,{fileSizeLimit:'2MB',allowedMimeTypes:['image/png','image/jpeg','image/webp','application/pdf']});
 const downloaded=await readRemote();
 if(!downloaded.error){
  const raw=await downloaded.data.text();
  await loadSnapshot(raw);
  console.log('Existing private portfolio state loaded.');
  return;
 }
 const err=downloaded.error;
 if(!initializing||statusOf(err)!==404||!(err.code==='NoSuchKey'||/^object not found[.]?$/i.test(err.message||'')))
  throw new StorageFailure('load existing state',err);
 committed=ensureShape(await migrateLegacyState());
 const raw=JSON.stringify(committed);
 const result=await privateFiles().upload(stateObject,Buffer.from(raw),jsonOptions);
 if(result.error)throw new StorageFailure('create state',result.error);
 lastHash=fingerprint(raw);lastRaw=raw;
}

function safeAll(db,sql){try{return db.prepare(sql).all();}catch(err){if(/no such table:/i.test(err.message))return [];throw err;}}
function safeGet(db,sql){return db.prepare(sql).get();}

async function migrateLegacyState(){
 const s=emptyState();
 const dbPath=resolve(dataDir,'portfolio.sqlite');
 if(existsSync(dbPath)){
  const legacy=new DatabaseSync(dbPath,{readOnly:true});
  const content=safeGet(legacy,'SELECT json FROM content WHERE id=1');
  if(!content?.json)throw Error('Legacy content is missing.');
  s.content=content.json;
  s.admin=safeGet(legacy,'SELECT * FROM admin WHERE id=1')||null;
  s.messages=safeAll(legacy,'SELECT * FROM messages');
  s.visitors=safeAll(legacy,'SELECT * FROM visitors');
  s.subscribers=safeAll(legacy,'SELECT * FROM subscribers');
  s.articles=safeAll(legacy,'SELECT * FROM articles');
  s.comments=safeAll(legacy,'SELECT * FROM comments');
  s.reactions=safeAll(legacy,'SELECT * FROM reactions');
  s.content_history=safeAll(legacy,'SELECT * FROM content_history');
  for(const row of safeAll(legacy,'SELECT * FROM settings'))s.settings[row.key]=row.value;
  legacy.close();
 }
 s.sessions=[];s.limits=[];

 const uploadDir=resolve(dataDir,'uploads'),replacements=new Map();
 if(existsSync(uploadDir)){
  for(const name of readdirSync(uploadDir)){
   if(!/^[a-f0-9]+\.(png|jpg|webp|pdf)$/.test(name))continue;
   const filePath=resolve(uploadDir,name),buf=readFileSync(filePath),mime=mimeFromName(name);
   const up=await supabase.storage.from(mediaBucket).upload(name,buf,{contentType:mime,upsert:false,cacheControl:'31536000'});
   if(up.error){
    const existing=await supabase.storage.from(mediaBucket).download(name);
    if(existing.error||!Buffer.from(await existing.data.arrayBuffer()).equals(buf))throw new StorageFailure('copy media',up.error);
   }
   const url=publicMediaUrl(name),st=statSync(filePath);
   replacements.set('/uploads/'+name,url);
   s.media.push({name,url,size:st.size,created:st.mtime.toISOString(),mime});
  }
 }
 if(replacements.size){
  let content=s.content;
  for(const [from,to] of replacements)content=content.split(from).join(to);
  s.content=content;
  s.articles=s.articles.map(a=>{let body=String(a.body||''),cover=String(a.cover||'');for(const [from,to] of replacements){body=body.split(from).join(to);cover=cover.split(from).join(to);}return {...a,body,cover};});
  s.content_history=s.content_history.map(h=>{let json=String(h.json||'');for(const [from,to] of replacements)json=json.split(from).join(to);return {...h,json};});
 }
 console.log(`Supabase initialized${existsSync(dbPath)?' from existing SQLite data':''}${s.media.length?` with ${s.media.length} media file(s)`:''}.`);
 return s;
}

function publicMediaUrl(name){return `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(mediaBucket)}/${encodeURIComponent(name)}`;}
function mimeFromName(name){return name.endsWith('.png')?'image/png':name.endsWith('.jpg')?'image/jpeg':name.endsWith('.webp')?'image/webp':'application/pdf';}

async function persist(data){
 await protectOriginal();
 // On a rolling deploy or after a lost response, do not overwrite a newer snapshot.
 if(recheck){
  const check=await readRemote();
  if(check.error)throw new StorageFailure('verify current state',check.error);
  const fresh=await check.data.text();
  if(fingerprint(fresh)!==lastHash){
   // A previous instance may have finished a write during deployment.
   // Discard this draft and revalidate both identity and revision on retry.
   await loadSnapshot(fresh);
   const conflict=new StorageFailure('state changed externally; snapshot reloaded',{status:409});
   // This specific draft never reached storage. Only a read-only guide
   // request may re-plan its response and reserve its allowance again.
   conflict.snapshotReloaded=true;
   throw conflict;
  }
  recheck=false;
 }
 await rotateBackup(data);
 const raw=JSON.stringify(data),hash=fingerprint(raw),bytes=Buffer.from(raw);
 // The serving process may only update an existing object.
 const result=await attempt('save state',()=>privateFiles().update(stateObject,bytes,jsonOptions));
 if(result.error){
  recheck=true;
  // A timeout may occur after the server has already stored the new file.
  const status=statusOf(result.error);
  if(!status||status>=500||status===408){
   const check=await readRemote();
   if(!check.error&&fingerprint(await check.data.text())===hash){
    lastHash=hash;lastRaw=raw;recheck=false;return;
   }
  }
  throw new StorageFailure('save state',result.error);
 }
 lastHash=hash;lastRaw=raw;
}

// Single Render instance. Each writer owns its draft and waits for persistence.
// Readers continue using the last successful state. A rejection only affects
// the caller, never the promise used to schedule the next operation.
export function withStorageRequest(write,handle,{verifySnapshot=false}={}){
 if(!remoteStorage||!write)return handle();
 const run=writeTail.then(async()=>{
  const base=committed;
  const draft={data:clone(base),dirty:false};
  try{
   await writes.run(draft,handle);
   if(draft.dirty){
    if(verifySnapshot)recheck=true;
    await persist(draft.data);
    const before=committed;
    committed=draft.data;
    // Explicit owner deletes only. Never remove a file if the state write failed.
    if(draft.remove){
     const r=await supabase.storage.from(mediaBucket).remove([draft.remove]);
     if(r.error){
      await persist(before);
      committed=before;
      throw new StorageFailure('media removal',r.error);
     }
    }
   }
  }finally{
   // Count failed sign-ins even when a request or save fails.
   if(committed===base)committed.limits=draft.data.limits;
  }
 });
 writeTail=run.catch(()=>{});
 return run;
}
// Startup and CLI only. HTTP changes are committed at the request boundary.
export async function flushState(){
 if(!remoteStorage||!dirty)return;
 await persist(committed);
 dirty=false;
}
function markDirty(){
 const draft=writes.getStore();
 if(draft)draft.dirty=true;
 else if(remoteStorage)dirty=true;
}

export async function listMedia(){
 const state=current();
 if(remoteStorage)return clone(state.media).sort((a,b)=>String(b.created).localeCompare(String(a.created)));
 const {readdir,stat,mkdir}=await import('node:fs/promises');
 await mkdir(resolve(dataDir,'uploads'),{recursive:true});
 const names=await readdir(resolve(dataDir,'uploads'));
 return Promise.all(names.filter(n=>/^[a-f0-9]+\.(png|jpg|webp|pdf)$/.test(n)).map(async name=>{const f=await stat(resolve(dataDir,'uploads',name));return {name,url:'/uploads/'+name,size:f.size,created:f.mtime.toISOString(),mime:mimeFromName(name)};}));
}
export async function saveMedia(name,buf){
 const state=current();
 const mime=mimeFromName(name);
 if(remoteStorage){
  const up=await supabase.storage.from(mediaBucket).upload(name,buf,{contentType:mime,upsert:false,cacheControl:'31536000'});
  if(up.error)throw new StorageFailure('media upload',up.error);
  const item={name,url:publicMediaUrl(name),size:buf.length,created:nowIso(),mime};state.media.push(item);markDirty();return clone(item);
 }
 const {mkdir,writeFile}=await import('node:fs/promises');await mkdir(resolve(dataDir,'uploads'),{recursive:true});await writeFile(resolve(dataDir,'uploads',name),buf);return {name,url:'/uploads/'+name,size:buf.length,created:nowIso(),mime};
}
export async function removeMedia(name){
 const state=current();
 if(remoteStorage){
  const draft=writes.getStore();
  if(!draft)throw Error('Media removal requires a storage transaction.');
  draft.remove=name;
  const before=state.media.length;state.media=state.media.filter(x=>x.name!==name);if(before===state.media.length)return false;markDirty();return true;
 }
 const {unlink}=await import('node:fs/promises');try{await unlink(resolve(dataDir,'uploads',name));return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}
}

function normalize(sql){return String(sql).replace(/\s+/g,' ').trim();}
function sortDesc(rows,...keys){return rows.sort((a,b)=>{for(const k of keys){const av=a[k]??'',bv=b[k]??'';if(av>bv)return -1;if(av<bv)return 1;}return 0;});}
function likeMatch(value,pattern){const needle=String(pattern||'').replace(/^%|%$/g,'');return String(value||'').includes(needle);}
function getStmt(sql){
 const state=current();
 const q=normalize(sql),low=q.toLowerCase();
 return {
  get(...p){
   if(low==='select value from settings where key=?')return state.settings[p[0]]===undefined?undefined:{value:state.settings[p[0]]};
   if(low==='select * from articles where slug=? and status=?')return clone(state.articles.find(x=>x.slug===p[0]&&x.status===p[1]));
   if(low==="select * from articles where slug=? and status='published'")return clone(state.articles.find(x=>x.slug===p[0]&&x.status==='published'));
   if(low==='select kind from reactions where article_id=? and visitor=?')return clone(state.reactions.find(x=>Number(x.article_id)===Number(p[0])&&x.visitor===p[1]));
   if(low==='select id from articles where slug=?')return state.articles.find(x=>x.slug===p[0])?{id:state.articles.find(x=>x.slug===p[0]).id}:undefined;
   if(low==='select id from articles where slug=? and id<>?'){const a=state.articles.find(x=>x.slug===p[0]&&Number(x.id)!==Number(p[1]));return a?{id:a.id}:undefined;}
   if(low==='select * from articles where id=?')return clone(state.articles.find(x=>Number(x.id)===Number(p[0])));
   if(low==='select * from comments where id=?')return clone(state.comments.find(x=>Number(x.id)===Number(p[0])));
   if(low==='select * from limits where key=?')return clone(state.limits.find(x=>x.key===p[0]));
   if(low==='select * from sessions where token=? and expires>?')return clone(state.sessions.find(x=>x.token===p[0]&&Number(x.expires)>Number(p[1])));
   if(low==='select * from admin where id=1'||low==='select * from admin')return clone(state.admin||undefined);
   if(low==='select email from admin')return state.admin?{email:state.admin.email}:undefined;
   if(low==='select json from content where id=1')return {json:state.content};
   if(low==='select * from content_history where id=?')return clone(state.content_history.find(x=>Number(x.id)===Number(p[0])));
   if(low==='select 1 from articles where cover=? or body like ? limit 1'){const a=state.articles.find(x=>x.cover===p[0]||likeMatch(x.body,p[1]));return a?{'1':1}:undefined;}
   throw new Error(`Unsupported remote DB get: ${q}`);
  },
  all(...p){
   if(low==='select kind,count(*) as count from reactions where article_id=? group by kind'){
    const m=new Map();for(const r of state.reactions.filter(x=>Number(x.article_id)===Number(p[0])))m.set(r.kind,(m.get(r.kind)||0)+1);return [...m].map(([kind,count])=>({kind,count}));
   }
   if(low.startsWith('select id,slug,title,excerpt,category,tags,cover,created,updated,published_at,comments from articles where status=')){
    return sortDesc(state.articles.filter(x=>x.status==='published').map(({id,slug,title,excerpt,category,tags,cover,created,updated,published_at,comments})=>({id,slug,title,excerpt,category,tags,cover,created,updated,published_at,comments})),'published_at','id');
   }
   if(low==="select id,name,body,reply,created,replied_at from comments where article_id=? and status='approved' order by id")return state.comments.filter(x=>Number(x.article_id)===Number(p[0])&&x.status==='approved').sort((a,b)=>a.id-b.id).map(({id,name,body,reply,created,replied_at})=>({id,name,body,reply,created,replied_at}));
   if(low==='select * from articles order by updated desc,id desc')return clone(sortDesc([...state.articles],'updated','id'));
   if(low==='select c.*,a.title as article_title,a.slug from comments c join articles a on a.id=c.article_id order by c.id desc limit 2000')return clone([...state.comments].sort((a,b)=>b.id-a.id).slice(0,2000).map(c=>{const a=state.articles.find(x=>Number(x.id)===Number(c.article_id));return {...c,article_title:a?.title||'',slug:a?.slug||''};}));
   if(low==='select id,created from content_history order by id desc')return clone([...state.content_history].sort((a,b)=>b.id-a.id).map(({id,created})=>({id,created})));
   if(low==='select * from messages order by id desc limit 1000')return clone([...state.messages].sort((a,b)=>b.id-a.id).slice(0,1000));
   if(low==='select * from messages order by id desc')return clone([...state.messages].sort((a,b)=>b.id-a.id));
   if(low==='select * from articles')return clone(state.articles);
   if(low==='select * from comments')return clone(state.comments);
   if(low==='select * from reactions')return clone(state.reactions);
   if(low==='select * from settings')return Object.entries(state.settings).map(([key,value])=>({key,value}));
   throw new Error(`Unsupported remote DB all: ${q}`);
  },
  run(...p){
   let result={changes:0,lastInsertRowid:0};
   if(low==='insert or ignore into settings values(?,?)'){if(state.settings[p[0]]===undefined){state.settings[p[0]]=p[1];result.changes=1;markDirty();}return result;}
   if(low.startsWith('insert into comments(article_id,name,email,body,created) values')){const id=nextId(state.comments);state.comments.push({id,article_id:Number(p[0]),name:p[1],email:p[2],body:p[3],status:'pending',reply:'',created:p[4],replied_at:null});markDirty();return {changes:1,lastInsertRowid:id};}
   if(low==='delete from reactions where article_id=? and visitor=?'){const n=state.reactions.length;state.reactions=state.reactions.filter(x=>!(Number(x.article_id)===Number(p[0])&&x.visitor===p[1]));markDirty();return {changes:n-state.reactions.length,lastInsertRowid:0};}
   if(low.startsWith('insert into reactions values(?,?,?) on conflict')){const old=state.reactions.find(x=>Number(x.article_id)===Number(p[0])&&x.visitor===p[1]);if(old)old.kind=p[2];else state.reactions.push({article_id:Number(p[0]),visitor:p[1],kind:p[2]});markDirty();return {changes:1,lastInsertRowid:0};}
   if(low.startsWith('insert into articles(slug,title,excerpt,body,category,tags,cover,status,comments,created,updated,published_at) values')){const id=nextId(state.articles);const [slug,title,excerpt,body,category,tags,cover,status,comments,created,updated,published_at]=p;state.articles.push({id,slug,title,excerpt,body,category,tags,cover,status,comments:Number(comments),created,updated,published_at});markDirty();return {changes:1,lastInsertRowid:id};}
   if(low.startsWith('update articles set slug=?,title=?,excerpt=?,body=?,category=?,tags=?,cover=?,status=?,comments=?,updated=?,published_at=? where id=?')){const a=state.articles.find(x=>Number(x.id)===Number(p[11]));if(!a)return result;Object.assign(a,{slug:p[0],title:p[1],excerpt:p[2],body:p[3],category:p[4],tags:p[5],cover:p[6],status:p[7],comments:Number(p[8]),updated:p[9],published_at:p[10]});markDirty();return {changes:1,lastInsertRowid:0};}
   if(low==='delete from articles where id=?'){const id=Number(p[0]),n=state.articles.length;state.articles=state.articles.filter(x=>Number(x.id)!==id);state.comments=state.comments.filter(x=>Number(x.article_id)!==id);state.reactions=state.reactions.filter(x=>Number(x.article_id)!==id);markDirty();return {changes:n-state.articles.length,lastInsertRowid:0};}
   if(low==='update comments set status=?,reply=?,replied_at=? where id=?'){const c=state.comments.find(x=>Number(x.id)===Number(p[3]));if(!c)return result;Object.assign(c,{status:p[0],reply:p[1],replied_at:p[2]});markDirty();return {changes:1,lastInsertRowid:0};}
   if(low==='delete from comments where id=?'){const n=state.comments.length;state.comments=state.comments.filter(x=>Number(x.id)!==Number(p[0]));markDirty();return {changes:n-state.comments.length,lastInsertRowid:0};}
   if(low==='insert or replace into admin values(1,?,?,?)'||low==='insert into admin values(1,?,?,?)'){state.admin={id:1,email:p[0],salt:p[1],hash:p[2]};markDirty();return {changes:1,lastInsertRowid:1};}
   if(low==='delete from limits where expires<?'){const n=state.limits.length;state.limits=state.limits.filter(x=>Number(x.expires)>=Number(p[0]));if(n!==state.limits.length)markDirty();return {changes:n-state.limits.length,lastInsertRowid:0};}
   if(low==='update limits set count=count+1 where key=?'){const r=state.limits.find(x=>x.key===p[0]);if(r){r.count++;markDirty();return {changes:1,lastInsertRowid:0};}return result;}
   if(low==='insert into limits values(?,1,?)'){state.limits.push({key:p[0],count:1,expires:Number(p[1])});markDirty();return {changes:1,lastInsertRowid:0};}
   if(low==='delete from sessions where expires<?'){const n=state.sessions.length;state.sessions=state.sessions.filter(x=>Number(x.expires)>=Number(p[0]));if(n!==state.sessions.length)markDirty();return {changes:n-state.sessions.length,lastInsertRowid:0};}
   if(low==='insert into sessions values(?,?,?)'){state.sessions=state.sessions.filter(x=>x.token!==p[0]);state.sessions.push({token:p[0],csrf:p[1],expires:Number(p[2])});markDirty();return {changes:1,lastInsertRowid:0};}
   if(low==='update sessions set expires=? where token=?'){const r=state.sessions.find(x=>x.token===p[1]);if(!r)return result;r.expires=Number(p[0]);markDirty();return {changes:1,lastInsertRowid:0};}
   if(low.startsWith('insert into messages(name,email,message,created) values')){const id=nextId(state.messages);state.messages.push({id,name:p[0],email:p[1],message:p[2],status:'unread',created:p[3]});markDirty();return {changes:1,lastInsertRowid:id};}
   if(low.startsWith('insert into messages values(')){const id=Number(p[0]);state.messages.push({id,name:p[1],email:p[2],message:p[3],status:p[4],created:p[5]});markDirty();return {changes:1,lastInsertRowid:id};}
   if(low==='insert into content_history(json,created) values(?,?)'){const id=nextId(state.content_history);state.content_history.push({id,json:p[0],created:p[1]});markDirty();return {changes:1,lastInsertRowid:id};}
   if(low==='update content set json=? where id=1'){state.content=p[0];markDirty();return {changes:1,lastInsertRowid:0};}
   if(low==='update admin set email=? where id=1'){if(!state.admin)return result;state.admin.email=p[0];markDirty();return {changes:1,lastInsertRowid:0};}
   if(low==='update messages set status=? where id=?'){const m=state.messages.find(x=>Number(x.id)===Number(p[1]));if(!m)return result;m.status=p[0];markDirty();return {changes:1,lastInsertRowid:0};}
   if(low==='delete from messages where id=?'){const n=state.messages.length;state.messages=state.messages.filter(x=>Number(x.id)!==Number(p[0]));markDirty();return {changes:n-state.messages.length,lastInsertRowid:0};}
   if(low==='delete from sessions where token=?'){const n=state.sessions.length;state.sessions=state.sessions.filter(x=>x.token!==p[0]);markDirty();return {changes:n-state.sessions.length,lastInsertRowid:0};}
   if(low==='update admin set salt=?,hash=?'){if(!state.admin)return result;state.admin.salt=p[0];state.admin.hash=p[1];markDirty();return {changes:1,lastInsertRowid:0};}
   if(low==='insert or ignore into content values(1,?)'){if(!state.content){state.content=p[0];markDirty();return {changes:1,lastInsertRowid:1};}return result;}
   if(low==='insert into content values(1,?)'){state.content=p[0];markDirty();return {changes:1,lastInsertRowid:1};}
   throw new Error(`Unsupported remote DB run: ${q}`);
  }
 };
}

function remoteExec(sql){
 const state=current();
 const q=normalize(sql),low=q.toLowerCase();
 if(low.startsWith('pragma ')||low.startsWith('create table ')||low.includes('create table if not exists')||low.startsWith('create index '))return;
 if(['begin immediate','rollback','commit'].includes(low))return; // isolated draft above
 if(low==='delete from sessions'){state.sessions=[];markDirty();return;}
 if(low.includes('delete from content_history where id not in')){state.content_history=sortDesc([...state.content_history],'id').slice(0,20);markDirty();return;}
 // Initial schema creation can arrive as a multi-statement string in compatibility paths.
 if(low.includes('create table'))return;
 throw new Error(`Unsupported remote DB exec: ${q}`);
}

if(remoteStorage){
 await initSupabase();
 db={prepare:getStmt,exec:remoteExec,flush:flushState,close(){},remote:true};
}else{
 const local=new DatabaseSync(resolve(dataDir,'portfolio.sqlite'));
 local.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS content (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admin (id INTEGER PRIMARY KEY CHECK(id=1), email TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, csrf TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'unread', created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);`);
 local.prepare('INSERT OR IGNORE INTO content VALUES(1,?)').run(readFileSync(resolve(root,'seed.json'),'utf8'));
 local.exec(`
CREATE TABLE IF NOT EXISTS articles (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, excerpt TEXT NOT NULL, body TEXT NOT NULL, category TEXT NOT NULL, tags TEXT NOT NULL, cover TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','published')), comments INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL, updated TEXT NOT NULL, published_at TEXT);
CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY, article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, name TEXT NOT NULL, email TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','hidden')), reply TEXT NOT NULL DEFAULT '', created TEXT NOT NULL, replied_at TEXT);
CREATE INDEX IF NOT EXISTS idx_comments_article_status ON comments(article_id,status);
CREATE TABLE IF NOT EXISTS reactions (article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, visitor TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('like','insightful','love')), PRIMARY KEY(article_id,visitor));
CREATE TABLE IF NOT EXISTS content_history (id INTEGER PRIMARY KEY, json TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS subscribers (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'active', created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS visitors (visitor TEXT PRIMARY KEY, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, visits INTEGER NOT NULL DEFAULT 1);
`);
 local.flush=async()=>{};local.remote=false;db=local;
}


// JSON values are private to the server and independent of editable content.
// A malformed existing value must fail closed (in particular for MFA).
function privateKey(key){
 if(typeof key!=='string'||!/^[a-zA-Z][a-zA-Z0-9._-]{0,95}$/.test(key))throw TypeError('Invalid private setting name.');
 return 'private:v1:'+key;
}
export function readSetting(key,fallback){
 const name=privateKey(key);
 if(remoteStorage&&key==='security.log'){
  const s=current();
  return Object.hasOwn(s,'securityLog')?clone(s.securityLog):fallback;
 }
 const raw=db.prepare('SELECT value FROM settings WHERE key=?').get(name)?.value;
 return raw===undefined?fallback:JSON.parse(raw);
}
export function writeSetting(key,value){
 const name=privateKey(key);
 const raw=JSON.stringify(value);
 if(raw===undefined)throw TypeError('A JSON setting value is required.');
 if(remoteStorage){
  const s=current();
  // Keep the rolling audit trail separate from fixed configuration.
  if(key==='security.log')s.securityLog=JSON.parse(raw);
  else{
   if(s.settings[name]===raw)return;
   s.settings[name]=raw;
  }
  markDirty();
 }else{
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(name,raw);
 }
}
export function knownVisitor(hash){
 return remoteStorage?current().visitors.some(v=>v.visitor===hash):
  Boolean(db.prepare('SELECT 1 FROM visitors WHERE visitor=?').get(hash));
}

export const getContent=()=>upgrade(JSON.parse(db.prepare('SELECT json FROM content WHERE id=1').get().json));


export function recordVisit(visitor){
 const state=current();
 const now=nowIso(),key=String(visitor||'').slice(0,128);if(!key)return;
 if(remoteStorage){
  const row=state.visitors.find(x=>x.visitor===key);
  if(row){row.last_seen=now;row.visits=Number(row.visits||0)+1;}else state.visitors.push({visitor:key,first_seen:now,last_seen:now,visits:1});
  markDirty();return;
 }
 const row=db.prepare('SELECT * FROM visitors WHERE visitor=?').get(key);
 if(row)db.prepare('UPDATE visitors SET last_seen=?,visits=visits+1 WHERE visitor=?').run(now,key);
 else db.prepare('INSERT INTO visitors(visitor,first_seen,last_seen,visits) VALUES(?,?,?,1)').run(key,now,now);
}
export function addSubscriber(email){
 const state=current();
 const value=String(email||'').trim().toLowerCase(),now=nowIso();if(!value)return false;
 if(remoteStorage){const old=state.subscribers.find(x=>x.email===value);if(old){if(old.status!=='active'){old.status='active';markDirty();}return false;}state.subscribers.push({id:nextId(state.subscribers),email:value,status:'active',created:now});markDirty();return true;}
 try{db.prepare("INSERT INTO subscribers(email,status,created) VALUES(?,'active',?)").run(value,now);return true;}catch{return false;}
}
export function removeSubscriber(id){
 const state=current();
 const n=Number(id);if(remoteStorage){const before=state.subscribers.length;state.subscribers=state.subscribers.filter(x=>Number(x.id)!==n);if(before!==state.subscribers.length)markDirty();return before!==state.subscribers.length;}
 return db.prepare('DELETE FROM subscribers WHERE id=?').run(n).changes>0;
}
export function listSubscribers(){
 const state=current();
 if(remoteStorage)return clone([...state.subscribers].sort((a,b)=>String(b.created).localeCompare(String(a.created))));
 return db.prepare('SELECT * FROM subscribers ORDER BY id DESC').all();
}
export function analyticsSummary(){
 const state=current();
 let visitors,subscribers;
 if(remoteStorage){visitors=state.visitors;subscribers=state.subscribers;}else{visitors=db.prepare('SELECT * FROM visitors').all();subscribers=db.prepare('SELECT * FROM subscribers').all();}
 return {uniqueVisitors:visitors.length,totalVisits:visitors.reduce((n,x)=>n+Number(x.visits||0),0),subscribers:subscribers.filter(x=>x.status!=='removed').length};
}
async function seedBundledArticles(){
 if(db.prepare('SELECT value FROM settings WHERE key=?').get('bundled-articles-v1')?.value==='done')return;
 const existing=new Set(db.prepare('SELECT * FROM articles').all().map(x=>x.slug));
 const sql='INSERT INTO articles(slug,title,excerpt,body,category,tags,cover,status,comments,created,updated,published_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)';
 for(const a of bundledArticles){if(existing.has(a.slug))continue;db.prepare(sql).run(a.slug,a.title,a.excerpt,a.body,a.category,a.tags,a.cover,'published',1,a.created,a.updated,a.published_at);}
 db.prepare('INSERT OR IGNORE INTO settings VALUES(?,?)').run('bundled-articles-v1','done');
 await flushState();
}
await seedBundledArticles();
