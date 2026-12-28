import {servePixelAsset} from './pixel-assets.mjs';
import {journalFor,hybridStatus,publicMedia} from './pixel-store.mjs';
import {articleBodyForReading} from './public/editorial.js';
import {getGitHub} from './github.mjs';
import {resetAnswers,guideInfo,cloudAnswer,guideAddress} from './guide-provider.mjs';
import {throttle} from './security.mjs';
import {metadata,sitemap} from './publication.mjs';
import {forReaders,available,editions,ownerLabel,ownerText} from './public/catalog.js';
import {origins, clientAddress, reserve, getSession, verifySession, sessionCookie, SESSION_IDLE_MS, handleSecurity} from './security.mjs';
import {upgrade} from './defaults.mjs';
import {isDeepStrictEqual} from 'node:util';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {db,root,dataDir,getContent,withStorageRequest,flushState,listMedia,saveMedia,removeMedia,mediaBucket,remoteStorage,addSubscriber,removeSubscriber,listSubscribers} from './db.mjs';
import {analyticsSummary,flushMetrics,handleMetrics} from './metrics.mjs';
import {validate,fail} from './validate.mjs';
import {handleArticles} from './articles.mjs';
const port=Number(process.env.PORT||3000), production=process.env.NODE_ENV==='production';
const configuredOrigins=origins(port);
// One coarse delivery result per public route and status per process. No IP,
// query, identifier, message or other visitor data is retained here.
const domainChecks=new Set();
function confirmDomain(req,res,path){
 if(!production||req.headers.host!=='srrejvi.com'||!['/','/app.js','/api/content','/api/guide','/api/articles'].includes(path))return;
 if(req.method!==(path==='/api/guide'?'POST':'GET'))return;
 res.once('finish',()=>{
  const check=path+' '+res.statusCode;
  if(!domainChecks.has(check)&&domainChecks.size<24){
   domainChecks.add(check);console.info('Domain delivery srrejvi.com '+check);
  }
 });
}
const canonicalOrigin=configuredOrigins.has('https://srrejvi.com')?'https://srrejvi.com':[...configuredOrigins][0];
const digest=x=>createHash('sha256').update(x).digest('hex');
const validEmail=x=>typeof x==='string'&&x.length<255&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const translationLanguages=new Set(['bn','en','ms','hi','ur','ar','es','fr','de','it','pt','zh-CN','ja','ko','ru','tr','id','th','vi','ta','te','ne','si','fa','nl','pl','uk']);
const translationCache=new Map();
async function translateText(text,lang,signal){
 const label=ownerLabel(text,lang);
 if(label!==undefined)return label;
 const key=lang+'\0'+text;if(translationCache.has(key))return translationCache.get(key);
 const query=new URLSearchParams({client:'gtx',sl:'en',tl:lang,dt:'t',q:text});
 let translated='';
 try{const r=await fetch('https://translate.googleapis.com/translate_a/single?'+query,{signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),headers:{'User-Agent':'Mozilla/5.0 RejviPortfolio/1.0'}});if(r.ok){const j=await r.json();translated=(j?.[0]||[]).map(x=>x?.[0]||'').join('');}}
 catch{}
 if(!translated&&!signal.aborted){try{const q=new URLSearchParams({q:text,langpair:`en|${lang}`});const r=await fetch('https://api.mymemory.translated.net/get?'+q,{signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])});if(r.ok){const j=await r.json();translated=String(j?.responseData?.translatedText||'');}}catch{}}
 if(!translated)throw Error('Translation service is temporarily unavailable. Please try again shortly.');
 if(lang==='bn'&&ownerText(text,lang)!==text)translated=ownerText(translated,lang);
 translationCache.set(key,translated);if(translationCache.size>500)translationCache.delete(translationCache.keys().next().value);return translated;
}
async function translateMany(texts,lang){
 const controller=new AbortController(),signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
 const out=new Array(texts.length),count=Math.min(4,texts.length);
 try{
  await Promise.all(Array.from({length:count},async(_,worker)=>{
   for(let i=worker;i<texts.length;i+=count){signal.throwIfAborted();out[i]=await translateText(texts[i],lang,signal);}
  }));
  return out;
 }finally{controller.abort();}
}

function limit(key,max,ms){const now=Date.now();db.prepare('DELETE FROM limits WHERE expires<?').run(now);const r=db.prepare('SELECT * FROM limits WHERE key=?').get(key);if(r&&r.count>=max)fail(429,'Too many attempts. Please try again later.');if(r)db.prepare('UPDATE limits SET count=count+1 WHERE key=?').run(key);else db.prepare('INSERT INTO limits VALUES(?,1,?)').run(key,now+ms);}
async function body(req,path){
 const max=path==='/api/admin/pixel-draft'?12*1024:['/api/login','/api/visit','/api/metrics','/api/admin/account','/api/admin/password'].includes(path)||path.startsWith('/api/admin/security/')?4096:
  path.startsWith('/api/admin/')?4*1024*1024:path==='/api/translate'?300*1024:48*1024;
 if(Number(req.headers['content-length'])>max)fail(413,'Request too large.');
 const chunks=[];
 let n=0;
 for await(const chunk of req.iterator({destroyOnReturn:false})){
  n+=chunk.length;
  if(n>max)fail(413,'Request too large.');
  chunks.push(chunk);
 }
 let value;
 try{value=JSON.parse(Buffer.concat(chunks,n).toString());}catch{fail(400,'Invalid JSON.');}
 if(!value||Array.isArray(value)||typeof value!=='object')fail(400,'Expected a JSON object.');
 return value;
}
// Persist a newly generated reaction key before accepting requests.
await flushState();
const server=http.createServer({
 maxHeaderSize:16384,requestTimeout:20000,headersTimeout:10000,connectionsCheckingInterval:2000,
 keepAliveTimeout:5000,requireHostHeader:true
},async(req,res)=>{
 let response, release;
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
 const send=(status,data)=>{response={status,data};};
 const finish=()=>{
  if(!response||res.writableEnded)return;
  res.writeHead(response.status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(response.data));
 };
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
 try {
 if(!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))fail(400,'Invalid request URL.');
 const path=new URL(req.url,'http://localhost').pathname;
 confirmDomain(req,res,path);
 const mutation=!['GET','HEAD'].includes(req.method);
 const admin=path.startsWith('/api/admin/');
 const ip=clientAddress(req);
 if(admin||path==='/api/login'||path==='/admin'||path==='/admin/'){
  res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Referrer-Policy','no-referrer');
 }
 if(mutation){
  if(!['POST','PUT','PATCH','DELETE'].includes(req.method)||!path.startsWith('/api/'))fail(405,'Method not allowed.');
  if(!configuredOrigins.has(req.headers.origin))fail(403,'Origin rejected. Check APP_ORIGIN.');
  if(String(req.headers['content-type']).split(';',1)[0].trim().toLowerCase()!=='application/json')fail(415,'JSON required.');
 }
 const pixelLibrary=path.startsWith('/pixel-libs/');
 const token=admin||pixelLibrary?(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('session='))?.slice(8)||'':'';
 // Reject unauthorized requests before reading a potentially large body or
 // entering the storage queue. Check again inside the committed draft.
 if(admin||pixelLibrary)verifySession(getSession(token),req,mutation);
 if(pixelLibrary)return await servePixelAsset(req,res,path);
 // Old cached clients must never forward a visitor question to a provider.
 if(path==='/api/guide')fail(410,'Reload the portfolio for automatic answers.');
 release=reserve(path,mutation,ip,token);
 const parsed=mutation?await body(req,path):undefined;
 const readBody=async()=>parsed;
 const queued=Date.now();
 const route=async()=>{
 if(res.destroyed||Date.now()-queued>12000)fail(503,'The server is busy. Please retry shortly.');
 const session=admin?getSession(token):null;
 const auth=()=>{
  verifySession(session,req,mutation);
  const next=Date.now()+SESSION_IDLE_MS;
  if(remoteStorage&&next-session.expires<60000)return;
  db.prepare('UPDATE sessions SET expires=? WHERE token=?').run(next,session.token);
  session.expires=next;
  sessionCookie(res,token);
 };
 if(await handleMetrics({path,req,res,body:readBody,send,auth,ip,production}))return;
 if(path==='/api/github'&&req.method==='GET'){
   if(!getContent().site.githubEnabled)fail(404,'GitHub is disabled.');
   return send(200,await getGitHub());
 }
 if(path==='/feed.xml'&&!mutation){
   const c=getContent(),journal=c.pages.find(p=>p.id==='articles'&&p.visible);
   if(!journal||c.site.maintenance)fail(404,'The article feed is unavailable.');
   // Only a normal browser page visit should open the subscription guide.
   // A reader, fetch(), discovery request or HEAD still receives RSS.
   res.setHeader('Vary','Accept, Sec-Fetch-Dest');
   const accepts=String(req.headers.accept||'').toLowerCase().split(',').map(v=>v.split(';')[0].trim());
   if(req.method==='GET'&&req.headers['sec-fetch-dest']==='document'&&
      accepts.includes('text/html')&&!accepts.includes('application/rss+xml')){
     res.writeHead(303,{'Location':'/'+encodeURIComponent(journal.slug)+'#rss','Cache-Control':'no-store'});
     return res.end();
   }
   const xml=value=>String(value??'').replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,'')
     .replace(/[&<>]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[ch]));
   const rows=db.prepare("SELECT id,slug,title,excerpt,category,tags,cover,created,updated,published_at,comments FROM articles WHERE status='published' ORDER BY published_at DESC,id DESC").all();
   const items=rows.slice(0,50).map(row=>{
     const link=xml(canonicalOrigin+'/articles/'+encodeURIComponent(row.slug));
     const date=new Date(row.published_at);
     return `<item><title>${xml(row.title)}</title><link>${link}</link><guid isPermaLink="false">${xml(canonicalOrigin)}/articles/id/${xml(row.id)}</guid><description>${xml(row.excerpt)}</description>${Number.isFinite(date.getTime())?`<pubDate>${date.toUTCString()}</pubDate>`:''}</item>`;
   });
   const feed=`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${xml(c.profile.name)} · ${xml(journal.label)}</title>
<link>${xml(canonicalOrigin+'/'+journal.slug)}</link>
<atom:link href="${xml(canonicalOrigin)}/feed.xml" rel="self" type="application/rss+xml"/>
<description>${xml(journal.subtitle||'New articles from '+c.profile.name)}</description>
${items.join('\n')}
</channel></rss>`;
   res.writeHead(200,{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'no-cache'});
   return res.end(req.method==='HEAD'?undefined:feed);
 }
 if((path==='/sitemap.xml'||path==='/robots.txt')&&!mutation){
   const value=path==='/robots.txt'?'User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: '+canonicalOrigin+'/sitemap.xml\n':sitemap(forReaders(getContent()),db,canonicalOrigin);
   res.writeHead(200,{'Content-Type':path==='/robots.txt'?'text/plain':'application/xml; charset=utf-8'});
   return res.end(req.method==='HEAD'?undefined:value);
 }
 if(path==='/api/health'&&req.method==='GET')return send(200,{ok:true});
 if(path==='/api/admin/pixel-draft'&&req.method==='POST'){
  // Studio-only drafting. Validate the session and CSRF again after reading
  // the body. The provider separately reserves quota in a short write.
  verifySession(session,req,true);
  const cancel=new AbortController();
  res.once('close',()=>cancel.abort());
  return send(200,await cloudAnswer({content:forReaders(getContent()),body:parsed,ip,geoIp:guideAddress(req.headers,ip),throttle,db,limit,withStorageRequest,getContent,signal:cancel.signal}));
 }
 if(await handleSecurity({path,req,res,readBody,send,auth,session,token,ip,limit}))return;
 if(path==='/api/translate'&&req.method==='POST'){await withStorageRequest(true,async()=>limit('translate:'+ip,45,3600e3));const b=await readBody(req),lang=String(b.lang||'');if(!translationLanguages.has(lang)||lang==='en')fail(400,'Choose a supported translation language.');if(!Array.isArray(b.texts)||b.texts.length<1||b.texts.length>140)fail(400,'Too much text to translate at once.');const texts=b.texts.map(x=>String(x||'')).filter(x=>x.trim()).map(x=>x.slice(0,2800));const total=texts.reduce((n,x)=>n+x.length,0);if(total>45000)fail(413,'This page is too large to translate in one request.');try{return send(200,{translations:await translateMany(texts,lang)});}catch(e){fail(502,'Translation service is unavailable. Please try again shortly.');}}
 if(path==='/api/content'&&req.method==='GET'){
   const raw=getContent();
   const c=forReaders(raw,raw.pixelNotes?.length?journalFor(raw,db):[]);
   c.site.guideCloud=false; // The saved provider preference is private to Studio.
   c.site.guideLocal=false;
   // Never block portfolio views on third-party activity. The same in-flight
   // lookup services all readers and the dedicated GitHub page.
   if(production&&process.env.RENDER==='true'&&c.site.githubEnabled&&!c.site.maintenance)void getGitHub();
   return send(200,c);
 }
 if(path==='/api/subscribe'&&req.method==='POST'){limit('subscribe:'+ip,10,3600e3);const b=await readBody(req);if(!validEmail(b.email))fail(400,'Enter a valid email address.');addSubscriber(b.email);return send(201,{ok:true});}
 if((path.startsWith('/api/articles')||path.startsWith('/api/admin/'))&&await handleArticles({path,req,res,body:readBody,send,auth,limit,ip,production}))return;
 if(path==='/api/contact'&&req.method==='POST'){
 if(!getContent().site.contact)fail(403,'Contact form is disabled.');limit('contact:'+ip,5,3600e3);const b=await readBody(req);
 if(b.website)return send(200,{ok:true});
 if(typeof b.name!=='string'||!b.name.trim()||b.name.length>100||!validEmail(b.email)||typeof b.message!=='string'||b.message.trim().length<10||b.message.length>5000)fail(400,'Use a valid email, a name, and a message of 10–5,000 characters.');
 db.prepare('INSERT INTO messages(name,email,message,created) VALUES(?,?,?,?)').run(b.name.trim(),b.email.trim(),b.message.trim(),new Date().toISOString());return send(201,{ok:true});
 }
 if(path.startsWith('/api/admin/')){
 auth();
 if((path==='/api/admin/guide-info'&&req.method==='GET')||(path==='/api/admin/pixel-rebuild'&&req.method==='POST')){
  const force=path.endsWith('rebuild');
  if(force){throttle('pixel-rebuild:'+ip,10,60000);resetAnswers();}
  const current=getContent();
  return send(200,{...guideInfo(current.site,db),hybrid:hybridStatus(current,db,force)});
 }
 if(path==='/api/admin/pixel-asset'&&req.method==='POST'){
  throttle('pixel-asset:'+ip,20,60000);
  return send(200,await publicMedia(parsed?.asset,await listMedia(),mediaBucket));
 }
 if(path==='/api/admin/session'&&req.method==='GET')return send(200,{csrf:session.csrf,email:db.prepare('SELECT email FROM admin').get().email});
 if(path==='/api/admin/content'&&req.method==='GET')return send(200,{...getContent(),_revision:digest(db.prepare('SELECT json FROM content WHERE id=1').get().json)});
 if(path==='/api/admin/content'&&req.method==='PUT'){
 const b=await readBody(req),old=db.prepare('SELECT json FROM content WHERE id=1').get().json;
 if(b?._revision!==digest(old))fail(409,'Website content changed in another session. Reload the editor before saving.');
 const stored=JSON.parse(old),validated=validate(b,stored);
 // A style-only save must not rewrite optional fields in older records.
 // Compare the complete submitted editor state, retain its revision guard,
 // and persist only the validated setting against the original record.
 const expected=getContent();
 const switched=expected.site.uiStyle!==validated.site.uiStyle;
 expected.site.uiStyle=validated.site.uiStyle;
 const c=switched&&isDeepStrictEqual({...expected,_revision:b._revision},b)
   ?{...stored,site:{...stored.site,uiStyle:validated.site.uiStyle}}:validated;
 const json=JSON.stringify(c);db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO content_history(json,created) VALUES(?,?)').run(old,new Date().toISOString());db.prepare('UPDATE content SET json=? WHERE id=1').run(json);db.exec('DELETE FROM content_history WHERE id NOT IN (SELECT id FROM content_history ORDER BY id DESC LIMIT 20); COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}return send(200,{ok:true,revision:digest(json)});
 }
 if(path==='/api/admin/history'&&req.method==='GET')return send(200,db.prepare('SELECT id,created FROM content_history ORDER BY id DESC').all());
 if(path==='/api/admin/analytics'&&req.method==='GET')return send(200,analyticsSummary());
 if(path==='/api/admin/subscribers'&&req.method==='GET')return send(200,listSubscribers());
 const subm=path.match(/^\/api\/admin\/subscribers\/(\d+)$/);if(subm&&req.method==='DELETE'){if(!removeSubscriber(Number(subm[1])))fail(404,'Subscriber not found.');return send(200,{ok:true});}
 const hm=path.match(/^\/api\/admin\/history\/(\d+)$/);if(hm&&req.method==='GET'){const h=db.prepare('SELECT * FROM content_history WHERE id=?').get(+hm[1]);if(!h)fail(404,'Revision not found.');return send(200,upgrade(JSON.parse(h.json)));}
 const mediaInUse=url=>{const contentJson=db.prepare('SELECT json FROM content WHERE id=1').get()?.json||'';if(contentJson.includes(url))return true;return !!db.prepare('SELECT 1 FROM articles WHERE cover=? OR body LIKE ? LIMIT 1').get(url,'%'+url+'%');};
 if(path==='/api/admin/media'&&req.method==='GET'){const files=(await listMedia()).map(file=>({...file,inUse:mediaInUse(file.url)}));return send(200,files.sort((a,b)=>String(b.created).localeCompare(String(a.created))));}
 const mediaDelete=path.match(/^\/api\/admin\/media\/([a-f0-9]+\.(?:png|jpg|webp|pdf))$/);
 if(mediaDelete&&req.method==='DELETE'){await readBody(req);const name=mediaDelete[1],file=(await listMedia()).find(x=>x.name===name);if(!file)fail(404,'File not found.');const inUse=mediaInUse(file.url);if(inUse)fail(409,'This file is still in use. Replace or unlink it first, then save your changes.');if(!await removeMedia(name))fail(404,'File not found.');return send(200,{ok:true,url:file.url,inUse});}
 if(path==='/api/admin/messages'&&req.method==='GET')return send(200,db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 1000').all());
 const mid=path.match(/^\/api\/admin\/messages\/(\d+)$/);
 if(mid&&req.method==='PATCH'){const b=await readBody(req);if(!['unread','read','archived'].includes(b.status))fail(400,'Invalid status.');db.prepare('UPDATE messages SET status=? WHERE id=?').run(b.status,Number(mid[1]));return send(200,{ok:true});}
 if(mid&&req.method==='DELETE'){db.prepare('DELETE FROM messages WHERE id=?').run(Number(mid[1]));return send(200,{ok:true});}
 if(path==='/api/admin/upload'&&req.method==='POST'){
 const b=await readBody(req);if(typeof b.data!=='string')fail(400,'Missing file.');const buf=Buffer.from(b.data,'base64');if(buf.length>(remoteStorage?2000000:2*1024*1024)||buf.length<12)fail(400,'File must be less than 2 MB.');
 let ext='';if(buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='png';else if(buf[0]===255&&buf[1]===216&&buf[2]===255)ext='jpg';else if(buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP')ext='webp';else if(buf.toString('ascii',0,5)==='%PDF-')ext='pdf';else fail(400,'Upload a PNG, JPEG, WebP, or PDF file.');
 const name=randomBytes(16).toString('hex')+'.'+ext,item=await saveMedia(name,buf);return send(201,{url:item.url});
 }
 if(path==='/api/admin/export'&&req.method==='GET')return send(200,{version:3,articles:db.prepare('SELECT * FROM articles').all(),comments:db.prepare('SELECT * FROM comments').all(),reactions:db.prepare('SELECT * FROM reactions').all(),content:getContent(),messages:db.prepare('SELECT * FROM messages ORDER BY id DESC').all(),subscribers:listSubscribers(),analytics:analyticsSummary(),exportedAt:new Date().toISOString()});
 }
 if(path.startsWith('/api/'))fail(404,'Endpoint not found.');
 if(!['GET','HEAD'].includes(req.method))fail(405,'Method not allowed.');
 if(path==='/theme.css'){
  const c=getContent().site;
  const params=new URL(req.url,'http://localhost').searchParams;
  const preview=params.get('studio-preview')==='1';
  // Accept palette identifiers only. Never render query strings as CSS.
  const choice=(key,options,fallback)=>{
   const requested=preview&&params.get(key);
   if(requested&&Object.hasOwn(options,requested))return options[requested];
   return Object.hasOwn(options,c[key])?options[c[key]]:options[fallback];
  };
  // The classic default keeps its own graphite/silver styling. Custom accents
  // use lighter foregrounds on black in both Midnight and visitor dark mode.
  const colors={
   blue:['#315bff','#edf2ff','#172652'],
   violet:['#7244da','#f3efff','#2b1c4d','#c3a8ff'],
   teal:['#007f77','#e9f9f5','#103c3a','#6edbd1'],
   rose:['#bb3568','#fff0f5','#4a1b30','#ffa7ca'],
   orange:['#aa4c13','#fff3e9','#462817','#ffb483']
  };
  const [accent,lightTint,darkTint,darkAccent]=choice('accent',colors,'blue');
  const customDark=darkAccent?`html:root[data-visitor-theme=dark][data-accent],html[data-theme=midnight][data-accent]:not([data-visitor-theme]){--accent:${darkAccent};--tint:${darkTint}}`:'';
  const fonts={
   sans:{heading:'Inter,"Segoe UI",Arial,sans-serif',body:'Inter,"Segoe UI",Arial,sans-serif'},
   editorial:{heading:'Georgia,"Times New Roman",serif',body:'"Segoe UI",Arial,sans-serif'},
   mono:{heading:'Consolas,"SFMono-Regular",monospace',body:'"Segoe UI",Arial,sans-serif'},
   humanist:{heading:'"Trebuchet MS","Segoe UI",Arial,sans-serif',body:'"Segoe UI",Aptos,Arial,sans-serif'},
   rounded:{heading:'"Arial Rounded MT Bold","Trebuchet MS","Segoe UI",sans-serif',body:'"Trebuchet MS","Segoe UI",Arial,sans-serif'},
   classic:{heading:'Palatino,"Palatino Linotype",Georgia,serif',body:'Georgia,"Times New Roman",serif'}
  };const f=choice('font',fonts,'sans');
  const themes={
   cloud:{bg:'#ffffff',ink:'#182034',muted:'#667086',line:'#e5e9f0',soft:'#f7f9fc',surface:'#ffffff',header:'#fffffff5',shadow:'0 18px 60px #2134540b',scheme:'light'},
   midnight:{bg:'#0b1220',ink:'#f5f7fb',muted:'#aab5c7',line:'#263349',soft:'#101a2c',surface:'#142036',header:'#0b1220ee',shadow:'0 18px 60px #00000038',scheme:'dark'},
   warm:{bg:'#fffaf2',ink:'#2d251e',muted:'#78695b',line:'#eadfce',soft:'#fbf3e7',surface:'#fffdf9',header:'#fffaf2f2',shadow:'0 18px 60px #6b4b2412',scheme:'light'},
   glass:{bg:'#f3f7ff',ink:'#14203a',muted:'#65728b',line:'#dce4f3',soft:'#eaf1ff',surface:'#ffffffcc',header:'#f7faffcc',shadow:'0 22px 70px #315bff16',scheme:'light'},
   ink:{bg:'#f7f7f5',ink:'#111111',muted:'#676767',line:'#dcdcd7',soft:'#eeeeea',surface:'#ffffff',header:'#f7f7f5f2',shadow:'0 18px 50px #00000010',scheme:'light'}
  };const t=choice('theme',themes,'cloud');const radius=choice('corners',{square:'4px',soft:'20px'},'soft'),tint=t.scheme==='dark'?darkTint:lightTint,logoBackdrop=t.scheme==='dark'?'#ffffff':'transparent',logoPad=t.scheme==='dark'?'5px':'0px';
  const css=`:root{color-scheme:${t.scheme};--accent:${accent};--tint:${tint};--radius:${radius};--heading:${f.heading};--body:${f.body};--bg:${t.bg};--ink:${t.ink};--muted:${t.muted};--line:${t.line};--soft:${t.soft};--surface:${t.surface};--header-bg:${t.header};--shadow:${t.shadow};--logo-backdrop:${logoBackdrop};--logo-pad:${logoPad}}
body{background:var(--bg);color:var(--ink)}#header{background:var(--header-bg)}.button,.secondary,.developer-card,.service-card,.article-card,.contact-form,.info-card,.panel,.media-item,.media-choice,.login-card,.icon-button,.format-tools button,.stat,.article-row,.welcome-panel,.chip,.quote-card,.reading-protection-note,.visitor-panel,.visitor-panel button,.visitor-panel a{background:var(--surface);color:var(--ink)}.soft-section,#footer{background:var(--soft);border-color:var(--line)}.cta-panel,.now-card,.service-icon,.pdf-icon{background:var(--tint);color:var(--ink)}.cta-panel h1,.cta-panel h2,.cta-panel h3,.cta-panel h4{color:var(--ink)}.cta-panel p{color:var(--muted)}.tags span{color:var(--muted)}.developer-card pre,.code-top{background:color-mix(in srgb,var(--surface) 94%,var(--soft));color:var(--muted)}.portrait-caption{background:color-mix(in srgb,var(--surface) 92%,transparent)}.article-card,.service-card,.skill-card,.quote-card,.developer-card,.panel,.contact-form,.info-card{border-color:var(--line)}.admin-body,.admin-main{background:var(--soft)}.sidebar,.admin-top{background:var(--surface)}.nav-group button,.breadcrumb,.stat>span,.stat small{color:var(--muted)}.welcome-panel,.tip-card,.notice{border-color:var(--line)}input,textarea,select{background:var(--surface);color:var(--ink);border-color:var(--line)}dialog{background:var(--surface);color:var(--ink)}
html[data-visitor-theme="dark"]{color-scheme:dark;--bg:#0b1220;--ink:#f5f7fb;--muted:#b7c3d6;--line:#31405a;--soft:#101a2c;--surface:#142036;--header-bg:#0b1220f2;--shadow:0 18px 60px #00000038;--tint:${darkTint};--logo-backdrop:#ffffff;--logo-pad:5px}
html[data-visitor-theme="light"]{color-scheme:light;--bg:#ffffff;--ink:#182034;--muted:#667086;--line:#e5e9f0;--soft:#f7f9fc;--surface:#ffffff;--header-bg:#fffffff5;--shadow:0 18px 60px #2134540b;--tint:${lightTint};--logo-backdrop:transparent;--logo-pad:0px}`;
  res.writeHead(200,{'Content-Type':'text/css','Cache-Control':preview?'no-store':'no-cache'});return res.end(css+customDark);
 }
 let file;if(/^\/documents\/[a-zA-Z0-9_.-]+\.pdf$/.test(path))file=resolve(root,'public',path.slice(1));else if(/^\/article-media\/[a-z0-9-]+\.(?:png|jpg|webp)$/.test(path))file=resolve(root,'public',path.slice(1));else if(!remoteStorage&&/^\/uploads\/[a-f0-9]+\.(png|jpg|webp|pdf)$/.test(path))file=resolve(dataDir,path.slice(1));else {
 const allowed={'/':'index.html','/admin':'admin.html','/admin/':'admin.html','/style.css':'style.css','/app.js':'app.js','/admin.js':'admin.js','/favicon.png':'favicon.png','/brand/SR_Rejvi_logo.png':'brand/SR_Rejvi_logo.png','/robots.txt':'robots.txt','/schema.js':'schema.js','/shared.js':'shared.js','/admin.css':'admin.css','/sw.js':'sw.js','/fonts/bengali-400.woff2':'fonts/bengali-400.woff2','/fonts/bengali-600.woff2':'fonts/bengali-600.woff2','/fonts/bengali-700.woff2':'fonts/bengali-700.woff2'};
 for(const name of ['device.js','journey.js','lab.js','workbench.js','showcase.css','academic.js','cases.js','tools.js','qr.js','catalog.js','engravings.js','academic.css','cases.css','tools.css','classic.css','dm-sans.woff2','newsreader.woff2','newsreader-italic.woff2','manifest.webmanifest'])allowed['/'+name]=name;
 for(const name of ['pixel-config.js','pixel-index.js','pixel-studio.js','pixel-import.js','editorial.js','studio-ai.js','studio-ai.css','guide.js','guide.css','evidence.js','intelligence.js'])allowed['/'+name]=name;
 if(path==='/inference-worker.js'||path.startsWith('/local-model/'))return send(410,{error:'Resource retired.'});
 let selected=allowed[path];let pageTitle='',description='',articleBody='';
 if(!selected){const c=getContent();const pg=c.pages.find(p=>p.visible&&('/'+p.slug)===path);const pr=path.match(/^\/projects\/([\w-]+)$/);const ar=path.match(/^\/articles\/([a-z0-9-]+)$/);
 if(pg){selected='index.html';pageTitle=pg.title||pg.label;description=pg.subtitle;}
 else if(available(c,path.slice(1))){selected='index.html';pageTitle=editions[path.slice(1)];}
 else if(path==='/privacy'){selected='index.html';pageTitle=c.copy.privacyTitle;}
 else if(pr&&c.pages.find(p=>p.id==='work')?.visible){const p=c.projects.find(p=>p.id===pr[1]&&p.published);if(p){selected='index.html';pageTitle=p.title;description=p.description;}}
 else if(ar&&c.pages.find(p=>p.id==='articles')?.visible){const a=db.prepare("SELECT * FROM articles WHERE slug=? AND status='published'").get(ar[1]);if(a){selected='index.html';pageTitle=a.title;description=a.excerpt;articleBody=articleBodyForReading(a);}}
 if(!selected){res.statusCode=404;selected='index.html';pageTitle=c.copy.notFoundTitle;}
 }
 if(selected==='index.html'){
 const c=getContent(),escape=v=>String(v||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 let html=await readFile(resolve(root,'public',selected),'utf8');const brandLogo=c.site.logo||'/brand/SR_Rejvi_logo.png',loaderLogo=c.site.loaderLogo||brandLogo,siteIcon=c.site.favicon||brandLogo||'/favicon.png';
 const palette=['cloud','midnight','ink','warm','glass'].includes(c.site.theme)?c.site.theme:'cloud';
 html=html.replace('<html lang="en">','<html lang="en" data-theme="'+palette+'" data-ui-style="'+(c.site.uiStyle==='neumorphism'?'neumorphism':'classic')+'">');
 html=html.replace('<!--TITLE-->',escape(pageTitle?pageTitle+' — '+c.profile.name:c.site.title.includes(c.profile.name)?c.site.title:c.profile.name+' — '+c.site.title)).replace('<!--DESCRIPTION-->',escape(description||c.site.description)).replace('<!--LOADER_LOGO-->',escape(loaderLogo)).replace('<!--FAVICON-->',escape(siteIcon));
 const preview=new URL(req.url,'http://localhost').searchParams.has('studio-preview');
 if(!preview&&res.statusCode===200&&!c.site.maintenance&&c.site.assistantEnabled&&c.site.guideMaster&&c.site.guide08)
   res.setHeader('Permissions-Policy','camera=(), microphone=(self), geolocation=(), payment=()');
 if(!preview&&!c.site.maintenance&&c.pages.some(p=>p.id==='articles'&&p.visible)){
   html=html.replace('</head>','<link rel="alternate" type="application/rss+xml" title="Article updates" href="/feed.xml">\n</head>');
 }
 if(preview){
    res.setHeader('Referrer-Policy','no-referrer');
    // Permit uploaded images in previews only under the configured public media bucket.
    const storage=process.env.SUPABASE_URL?new URL(process.env.SUPABASE_URL):null;
    const media=storage?.protocol==='https:'?' '+storage.origin+'/storage/v1/object/public/'+encodeURIComponent(mediaBucket)+'/':'';
    res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:${media}; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`);
 }
 html=html.replace('<!--METADATA-->',()=>metadata(forReaders(c),path,pageTitle,description,canonicalOrigin,!!articleBody,preview||res.statusCode===404));
 if(articleBody)html=html.replace('<!--ARTICLE_FALLBACK-->','<noscript><article><h1>'+escape(pageTitle)+'</h1><p>'+escape(articleBody).replace(/\n/g,'<br>')+'</p></article></noscript>');
 res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control',preview?'no-store':'no-cache');return res.end(req.method==='HEAD'?undefined:html);
 }
 file=resolve(root,'public',selected);}
 const bytes=await readFile(file);const types={'.webmanifest':'application/manifest+json','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.pdf':'application/pdf','.txt':'text/plain','.woff2':'font/woff2'};
 const headers={'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':path==='/admin'||path==='/admin/'?'no-store':'no-cache'};if(extname(file)==='.pdf')headers['Content-Disposition']=(new URL(req.url,'http://localhost').searchParams.get('view')==='1'?'inline':'attachment')+'; filename="'+path.split('/').pop().replace(/[^a-zA-Z0-9_.-]/g,'_')+'"';res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:bytes);
 };
 const mutates=path.startsWith('/api/')&&!['/api/admin/pixel-draft','/api/translate','/api/visit','/api/metrics'].includes(path)&&(mutation||path.startsWith('/api/admin/'));
 await withStorageRequest(mutates,route);
 finish();
 }catch(e){
  if(res.destroyed)return;
  if(res.headersSent){res.end();return;}
  if(!req.complete){res.setHeader('Connection','close');req.resume();}
  res.removeHeader('Set-Cookie');
  const failure=e.code==='STORAGE_UNAVAILABLE';
  if(failure||e.status===503)res.setHeader('Retry-After','5');
  if(e.status===429)res.setHeader('Retry-After',String(e.retryAfter||60));
  const status=e.status||(e.code==='ENOENT'?404:500);
  const error=failure?'Storage is temporarily unavailable. Please try again shortly.':
   e.status?e.message:status===404?'File not found.':'Server error. Please try again.';
  send(status,{error,...(failure?{code:e.code}:{})});
  finish();
  if(!e.status&&e.code!=='ENOENT')console.error('Request failed',e.code||'SERVER_ERROR');
 }finally{release?.();}
});
server.maxConnections=192;
server.maxRequestsPerSocket=200;
server.setTimeout(90000);
server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log(`Rejvi Portfolio: ${canonicalOrigin}\nAdmin: ${canonicalOrigin}/admin`));

let stopping=false;
function shutdown(){
 if(stopping)return;
 stopping=true;
 server.close(async()=>{
  try{await flushMetrics();}
  catch{console.warn('Could not flush the last analytics batch.');}
  process.exit(0);
 });
}
process.once('SIGTERM',shutdown);
process.once('SIGINT',shutdown);
