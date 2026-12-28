const CACHE='rejvi-portfolio-v30';
const SHELL=['/pixel-config.js','/pixel-index.js','/editorial.js','/guide.css','/intelligence.js','/guide.js','/evidence.js','/showcase.css','/workbench.js','/device.js','/journey.js','/lab.js','/catalog.js','/academic.js','/cases.js','/tools.js','/qr.js','/engravings.js','/classic.css','/academic.css','/cases.css','/tools.css','/dm-sans.woff2','/newsreader.woff2','/newsreader-italic.woff2','/manifest.webmanifest','/','/style.css','/app.js','/shared.js','/theme.css','/favicon.png','/brand/SR_Rejvi_logo.png'];
const PUBLIC_DATA=['/api/content','/api/articles'];

self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  try{
   const cache=await caches.open(CACHE);
   // The journal can be disabled. One missing response must not cancel the whole shell.
   await Promise.allSettled([...SHELL,...PUBLIC_DATA].map(path=>cache.add(path)));
  }catch{} // Browsing should still work when local cache storage is unavailable.
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  try{
   const keys=await caches.keys();
   await Promise.all(keys.filter(k=>/^rejvi-portfolio-v\d+$/.test(k)&&k!==CACHE).map(k=>caches.delete(k)));
  }catch{}
  await self.clients.claim();
 })());
});

// Prefer the live response after an edit. Keep a public copy for offline visits
// and a slow server wake-up, but never substitute HTML for a file or API.
function publicResponse(event,path,page){
 const network=fetch(event.request).catch(()=>null);
 event.waitUntil(network.then(response=>{
  if(response?.status!==200||response.redirected)return;
  const copy=response.clone();
  return caches.open(CACHE).then(cache=>cache.put(path,copy));
 }).catch(()=>{}));
 return (async()=>{
  let timer;
  // Content and appearance are editable. Never replace a pending edit with an older copy.
  const first=PUBLIC_DATA.includes(path)||path==='/theme.css'?await network:await Promise.race([network,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2500);})]);
  clearTimeout(timer);
  if(first)return first;
  try{
   const cache=await caches.open(CACHE);
   const saved=await cache.match(path)||(page&&await cache.match('/'));
   if(saved)return saved;
  }catch{}
  return await network||new Response('Offline',{status:503,headers:{'Content-Type':'text/plain'}});
 })();
}

self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url),path=url.pathname;
 if(url.searchParams.has('studio-preview')||req.method!=='GET'||url.origin!==location.origin)return;
 // Never cache studio pages, private requests or document downloads.
 if(/^\/(?:admin(?:[/.]|$)|api(?:\/|$)|documents(?:\/|$)|uploads(?:\/|$))/.test(path)&&!PUBLIC_DATA.includes(path))return;
 const page=req.mode==='navigate'&&/^\/(?:[a-z0-9-]+|(?:articles|projects)\/[\w-]+)?$/.test(path);
 const asset=['image','font'].includes(req.destination)&&/^\/(?:brand|article-media|fonts)\//.test(path);
 if(page||asset||SHELL.includes(path)||PUBLIC_DATA.includes(path)){
  event.respondWith(publicResponse(event,path,page));
 }
});
