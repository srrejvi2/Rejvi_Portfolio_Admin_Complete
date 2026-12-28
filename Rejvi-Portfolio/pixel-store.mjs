import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {forReaders} from './public/catalog.js';
import {publishedRows,indexRows,searchTerms} from './public/pixel-index.js';
import {fail} from './validate.mjs';

// No prompts, identities, session tokens, API responses or device addresses in metrics.
const stats={requests:0,cacheHits:0,verified:0,timeouts:0,failures:0,filtered:0,misses:0,quotaHits:0,lastStatus:'',lastAt:''};
export function countPixel(key){
 if(!Object.hasOwn(stats,key)||typeof stats[key]!=='number')return;
 stats[key]++;
 if(key==='requests')return;
 stats.lastAt=new Date().toISOString();
 stats.lastStatus=({cacheHits:'cache hit',verified:'reply verified',timeouts:'upstream timeout',failures:'service unavailable',
   filtered:'reply filtered',misses:'no matching source',quotaHits:'rate or daily limit reached'})[key];
}
export function journalFor(c,db){
 return c.pages.some(x=>x.visible&&x.id==='articles')&&!c.site.maintenance?
  db.prepare("SELECT id,slug,title,excerpt,category,tags,cover,created,updated,published_at,comments FROM articles WHERE status='published' ORDER BY published_at DESC,id DESC").all():[];
}
let latest;
export function buildIndex(c,articles,force=false){
 const semantic=c.site.pixelConcepts!==false;
 const rows=publishedRows(c,articles);
 const version=createHash('sha256').update(JSON.stringify([semantic,rows])).digest('hex').slice(0,24);
 if(!force&&latest?.version===version)return latest.index;
 const index=indexRows(rows,semantic);
 let sqlite;
 // Always build in memory, independently of the account and publication stores.
 // A restart rebuilds from the currently published snapshot on the first search.
 try{
  if(rows.length){
   sqlite=new DatabaseSync(':memory:');
   sqlite.exec("CREATE VIRTUAL TABLE passages USING fts5(title,body,tokenize='unicode61 categories ''L* N* M*''');BEGIN");
   const add=sqlite.prepare('INSERT INTO passages(rowid,title,body) VALUES(?,?,?)');
   rows.forEach((r,i)=>add.run(i+1,searchTerms(r.title+' '+r.keywords,semantic).join(' '),searchTerms(r.answer,semantic).join(' ')));
   sqlite.exec('COMMIT');
   const best=sqlite.prepare('SELECT rowid FROM passages WHERE passages MATCH ? ORDER BY bm25(passages,4,1) LIMIT 5');
   index.fts=words=>{
    const q=words.filter(w=>/^[\p{L}\p{M}\p{N}]{2,56}$/u.test(w)).slice(0,16).map(x=>'"'+x+'"').join(' OR ');
    if(!q)return new Set();
    try{return new Set(best.all(q).map(x=>Number(x.rowid)-1));}catch{return new Set();}
   };
  }
 }catch{sqlite?.close();sqlite=null;} // Pure JS ranking remains available.
 latest?.sqlite?.close();
 latest={index,version,sqlite};
 return index;
}
export function hybridStatus(current,db,force=false){
 const articles=journalFor(current,db);
 const index=buildIndex(forReaders(current,articles),articles,force);
 return {...stats,indexed:index.docs.length,localReady:index.docs.length>0,version:latest.version,fts:!!index.fts};
}

// The Studio can read only files already indexed in the configured public
// media bucket. The request can never select an arbitrary remote origin.
export async function publicMedia(asset,media,bucket){
 const file=media.find(x=>x.url===asset);
 const name=file?.name||'';
 const mime=({png:'image/png',jpg:'image/jpeg',webp:'image/webp',pdf:'application/pdf'})[name.split('.').pop()];
 if(!file||!mime||!process.env.SUPABASE_URL||!/^[a-f0-9]{16,80}\.(?:png|webp|pdf|jpg)$/.test(name))fail(404,'Choose an existing media file.');
 const origin=new URL(process.env.SUPABASE_URL);
 const url=origin.origin+'/storage/v1/object/public/'+encodeURIComponent(bucket)+'/'+name;
 if(origin.protocol!=='https:'||url!==asset||file.size>2097152)fail(400,'Choose a public media file up to 2 MB.');
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(6500)});
 if(!res.ok||res.headers.get('content-type')?.split(';')[0]!==mime||Number(res.headers.get('content-length'))>2097152)fail(502,'The selected media is unavailable.');
 const chunks=[];let length=0;
 for await(const chunk of res.body){
   length+=chunk.byteLength;if(length>2097152)fail(400,'Choose a smaller file.');
   chunks.push(chunk);
 }
 return {data:Buffer.concat(chunks).toString('base64'),mime,name};
}
