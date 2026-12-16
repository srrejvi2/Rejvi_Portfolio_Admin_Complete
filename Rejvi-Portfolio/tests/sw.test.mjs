import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
const origin='https://portfolio.example';

function worker(){
 const handlers={},files=new Map(),deleted=[];
 const network={fetch:async req=>new Response(new URL(req.url).pathname)};
 const cache={
  async add(path){const r=await network.fetch({url:origin+path});if(!r.ok)throw Error('Unavailable');files.set(path,r);},
  async match(path){return files.get(path)?.clone();},
  async put(path,r){files.set(path,r);}
 };
 const caches={
  async open(){return cache;},
  async keys(){return ['rejvi-portfolio-v11','unrelated-app'];},
  async delete(k){deleted.push(k);}
 };
 const self={addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting(){},clients:{claim(){}}};
 runInNewContext(source,{self,caches,fetch:req=>network.fetch(req),location:{origin},URL,Response,setTimeout,clearTimeout});
 async function dispatch(type,path='/',options={}){
  const work=[];
  let reply;
  handlers[type]({
   request:{url:new URL(path,origin).href,method:'GET',mode:'navigate',destination:'document',...options},
   waitUntil:p=>work.push(p),respondWith:p=>{reply=p;}
  });
  await Promise.all(work);
  return reply;
 }
 return {network,cache,deleted,dispatch,get:(path,options)=>dispatch('fetch',path,options)};
}

test('The public worker never substitutes the homepage for studio, private APIs or files',async()=>{
 const w=worker();
 await w.dispatch('install');
 await w.dispatch('activate');
 assert.deepEqual(w.deleted,['rejvi-portfolio-v11']);
 w.network.fetch=async()=>{throw Error('offline');};
 for(const path of ['/admin','/admin/','/admin?next=1','/admin.js','/admin.css','/schema.js','/api/admin/session','/api/admin/export','/api/articles/title/comments','/documents/file.pdf','/uploads/ab12.pdf','https://other.example/']){
  assert.equal(await w.get(path),undefined,path);
 }
 assert.equal(await w.get('/admin.js',{mode:'cors',destination:'script'}),undefined);
 assert.equal(await w.get('/api/login',{method:'POST'}),undefined);
 assert.equal(await w.get('/api/content',{method:'PUT'}),undefined);
});

test('Edits appear immediately online, and cached public data and pages work offline',async()=>{
 const w=worker();
 await w.dispatch('install');
 w.network.fetch=async req=>new Response('fresh '+new URL(req.url).pathname);
 for(const path of ['/about','/api/content','/api/articles','/theme.css']){
  assert.equal(await (await w.get(path)).text(),'fresh '+path);
 }
 w.network.fetch=async()=>new Response('gone',{status:404});
 assert.equal((await w.get('/removed')).status,404);
 w.network.fetch=async()=>{throw Error('offline');};
 for(const path of ['/about','/api/content','/api/articles','/theme.css']){
  assert.equal(await (await w.get(path)).text(),'fresh '+path);
 }
 assert.equal(await (await w.get('/work')).text(),'/');
 assert.equal(await (await w.get('/app.js')).text(),'/app.js');
});

test('A disabled journal or exhausted local cache cannot break the public website',async()=>{
 const w=worker();
 w.network.fetch=async req=>req.url.endsWith('/api/articles')?new Response('disabled',{status:404}):new Response('shell');
 await w.dispatch('install');
 w.network.fetch=async()=>{throw Error('offline');};
 assert.equal(await (await w.get('/')).text(),'shell');
 assert.equal((await w.get('/api/articles')).status,503);
 w.cache.put=async()=>{throw Error('quota');};
 w.network.fetch=async()=>new Response('online');
 assert.equal(await (await w.get('/api/content')).text(),'online');
});
