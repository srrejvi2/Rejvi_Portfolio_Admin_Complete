import {forReaders} from './catalog.js';
import {articleBodyForReading} from './editorial.js';
import {esc,safeURL,markdown,date,icon} from './shared.js';
import {profileFields,collections,longFields} from './schema.js';
const app=document.querySelector('#app'),dialog=document.querySelector('#dialog');
let csrf='',content,current='Overview',dirty=false,articleDirty=false,editingArticle=null,articles=[],messages=[],comments=[],media=[],history=[],busy=false,analytics={uniqueVisitors:0,totalVisits:0,subscribers:0},subscribers=[];
let messageFilter='all',commentFilter='pending',articleFilter='all';
const IDLE_MS=30*60*1000,WARN_MS=28*60*1000;let sessionActive=false,lastActivity=0,idleTimer=0,warnTimer=0,heartbeatTimer=0;
function clearSessionTimers(){clearTimeout(idleTimer);clearTimeout(warnTimer);}
function stopSessionWatch(){sessionActive=false;clearSessionTimers();if(heartbeatTimer){clearInterval(heartbeatTimer);heartbeatTimer=0;}}
function noteActivity(){if(!sessionActive)return;lastActivity=Date.now();clearSessionTimers();warnTimer=setTimeout(()=>notify('Your admin session will end in about 2 minutes if there is no activity.'),WARN_MS);idleTimer=setTimeout(async()=>{sessionActive=false;try{await api('admin/logout','POST',{});}catch{}dirty=articleDirty=false;login();notify('Session ended after 30 minutes of inactivity.',true);},IDLE_MS);}
function startSessionWatch(){sessionActive=true;noteActivity();if(!heartbeatTimer)heartbeatTimer=setInterval(()=>{if(sessionActive&&Date.now()-lastActivity<6*60*1000)api('admin/session').catch(()=>{});},5*60*1000);}
for(const ev of ['pointerdown','keydown','input','touchstart'])window.addEventListener(ev,noteActivity,{passive:true});
const groups=[
 ['Dashboard',['Overview','Drafts']],
 ['Profile & Academics',['Profile','CV & links','Education','Experience','Skills','Awards','Certifications','Volunteering','Interests']],
 ['Projects',['Projects','Software','Roadmap','Services','Testimonials']],
 ['Research & Innovation',['Research','Manuscripts']],
 ['Articles & Publishing',['Articles','Comments','Media']],
 ['Pixel AI',['AI Control Center','FAQs','Assistant']],
 ['Communication',['Inbox','Subscribers']],
 ['Analytics',['Analytics']],
 ['Appearance & Customization',['Appearance','Pages','Home layout','Features','Website text','Special events']],
 ['Settings & Security',['Maintenance','Security','Settings']]
];
// Preserve the editor keys and collection names used by saved content and drafts.
const sectionName=key=>({Assistant:'Pixel answers',Subscribers:'Saved addresses',Settings:'Account & backups'}[key]||key);
const separateActions=new Set(['Articles','Comments','Inbox','Analytics','Security','Settings','Media','Subscribers']);
function sectionMenu(count){
 return groups.map(([name,items])=>{
  const n=items.reduce((total,item)=>total+(count[item]||0),0);
  const buttons=items.map(item=>
   `<button data-tab="${esc(item)}" ${current===item?'aria-current="page" class="active"':''}><span>${esc(sectionName(item))}</span>${count[item]?`<b>${count[item]}</b>`:''}</button>`
  ).join('');
  if(items.length===1)return `<div class="nav-group nav-direct">${buttons}</div>`;
  return `<details class="nav-group" ${items.includes(current)?'open':''}>
   <summary>${esc(name)}${n?`<b>${n}</b>`:''}</summary>
   <div class="nav-items">${buttons}</div>
  </details>`;
 }).join('');
}
const labels={Overview:'Your portfolio at a glance',Profile:'Introduce yourself, in your own words',Projects:'Turn your work into clear case studies',Skills:'Organize your technical toolkit',Education:'Your academic journey',Experience:'Roles, responsibilities, and achievements',Services:'What you can help people with',Awards:'Recognition you have received',Certifications:'Courses and credentials',Research:'Research and publications',Volunteering:'Your contribution to the community',Interests:'The person beyond the work',Testimonials:'Share feedback with the author’s permission',FAQs:'Answer common questions',Articles:'Write, preview, and publish your ideas',Comments:'Moderate conversations and reply to readers',Inbox:'Messages sent through your contact page',Subscribers:'Your announcement list. Feedrabbit subscriptions are separate.',Media:'Your uploaded images and documents',Pages:'Navigation, custom pages, and visibility','Home layout':'Choose the order of your home page sections',Appearance:'Branding, themes, typography, motion, and visitor extras','Special events':'Celebrate personal or global moments with a temporary site experience','Website text':'Headings, labels, and public messages',Settings:'Account, backups, and content history'};
Object.assign(labels,{
 'AI Control Center':'Choose what the guide can do and review your published work.',
 Analytics:'Visitor activity over the last 30 days',
 Drafts:'Save a private copy of website edits on this device',
 Security:'Sign-in protection, other sessions and recent account activity',
 'CV & links':'Application documents, meeting requests and software updates',
 Software:'Publish a release to make downloads available to visitors',
 Manuscripts:'Research papers, methods and reading copies',
 Roadmap:'Next steps and plans for your projects',
 Assistant:'Extra answers for Pixel, with an optional link for each answer',
 Maintenance:'Manage the public maintenance screen',
 Features:'Choose what visitors can see and use'
});
let noticeTimer;
function notify(s,error=false){
 const n=document.querySelector('#notifications');
 clearTimeout(noticeTimer);
 n.innerHTML=`<div class="toast ${error?'error':''}">${esc(s)}</div>`;
 noticeTimer=setTimeout(()=>n.replaceChildren(),6000);
}
async function api(path,method='GET',data){
 const token=csrf;
 const r=await fetch('/api/'+path,{
  method,cache:'no-store',mode:'same-origin',redirect:'error',
  headers:{'Content-Type':'application/json','X-CSRF-Token':token},
  ...(data!==undefined?{body:JSON.stringify(data)}:{})
 });
 const j=await r.json().catch(()=>{throw Error('The server did not respond as expected. Retry shortly.');});
 if(token!==csrf)throw Error('Your session has changed. Please try again.');
 if(path==='admin/session'&&sessionActive&&r.ok&&j.csrf!==token){
  login();
  throw Error('Your session has changed. Sign in again.');
 }
 if(!r.ok){
  if(r.status===401&&path!=='login'&&sessionActive)login();
  throw Error(j.error||'Request failed.');
 }
 return j;
}
let logo='',changes=0,savedDraft=-1,liveStyle='classic';
function saveStatus(){
 if(!dirty)return 'Website saved';
 return savedDraft===changes?'Draft saved locally':'Unsaved website changes';
}
const currentBrandLogo=()=>content?.site?.logo||logo||'/brand/SR_Rejvi_logo.png';
function changed(){changes++;dirty=true;const el=document.querySelector('#save-state');if(el)el.textContent='Unsaved website changes';}
async function save(){
 if(busy||!sessionActive||!content?._revision)return;
 busy=true;
 const btn=document.querySelector('#save'),sent=changes,session=csrf,brand=content.site.logo,submittedStyle=content.site.uiStyle;
 if(btn)btn.disabled=true;
 try{
  const r=await api('admin/content','PUT',content);
  if(!sessionActive||csrf!==session)return;
  content._revision=r.revision;
  logo=brand;
  liveStyle=submittedStyle;
  updateStyleStatus();
  dirty=changes!==sent;
  const el=document.querySelector('#save-state');
  if(el)el.textContent=saveStatus();
  const theme=document.querySelector('link[href^="/theme.css"]');
  if(theme)theme.href='/theme.css?v='+Date.now();
  notify(dirty?'Saved. Your newer edits still need saving.':'Your website changes are now live.');
 }catch(e){notify(e.message,true);}
 finally{busy=false;const activeSave=app.querySelector('#save');if(activeSave)activeSave.disabled=false;}
}
function login(){
 closeAI();
 stopSessionWatch();
 closePreview();
 clearTimeout(noticeTimer);
 app.onkeydown=null;app.onclick=null;
 document.querySelector('#notifications').replaceChildren();
 dialog.oncancel=null;
 csrf='';content=null;current='Overview';editingArticle=null;savedDraft=-1;
 dirty=articleDirty=false;articles=[];messages=[];comments=[];media=[];history=[];subscribers=[];
 if(dialog.open)dialog.close();
 dialog.replaceChildren();
 dialog.removeAttribute('aria-labelledby');
 app.innerHTML=`<main class="login-wrap">
  <div class="login-intro">
   <span class="eyebrow">SR REJVI</span>
   <h1>Portfolio<br><em>Studio</em></h1>
   <a href="/" class="text-link">View portfolio →</a>
  </div>
  <form id="login" class="login-card" method="post">
   <div class="admin-login-brand"><img src="${esc(currentBrandLogo())}" alt="SR_Rejvi"><span>Portfolio Studio</span></div>
   <h2>Sign in</h2>
   <label>Email address<input name="email" type="email" autocomplete="username" required></label>
   <label>Password<input name="password" type="password" autocomplete="current-password" maxlength="200" required></label>
   <details class="login-factor"><summary>Use a two-step verification code</summary>${verificationField(false)}</details>
   <button class="button primary">Sign in to studio <span aria-hidden="true">→</span></button>
   <p id="login-error" role="alert"></p>
   <a href="/" class="text-link small-return">View portfolio →</a>
  </form>
 </main>`;
 document.querySelector('#login').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget,b=form.querySelector('button'),error=form.querySelector('#login-error');
  b.disabled=true;
  error.textContent='';
  try{
   const j=await api('login','POST',Object.fromEntries(new FormData(form)));
   csrf=j.csrf;
   form.reset();
   await load();
  }catch(err){
   error.textContent=err.message;
   if(/authenticator|recovery code/i.test(err.message)){
    form.querySelector('details').open=true;
    form.elements.code.select();
    form.elements.code.focus();
   }
  }finally{b.disabled=false;}
 };
}
async function load(){const session=csrf;const data=await Promise.all([api('admin/content'),api('admin/articles'),api('admin/messages'),api('admin/comments'),api('admin/analytics')]);if(session!==csrf)return;[content,articles,messages,comments,analytics]=data;logo=content.site.logo;liveStyle=content.site.uiStyle;dirty=false;startSessionWatch();shell();}
let navigation=0,closeAI=()=>{};
async function go(tab){
 if(articleDirty&&tab!=='Articles'&&!confirm('Discard unsaved article changes?'))return;
 const nav=++navigation;
 try{
  let fresh;
  if(tab==='Overview')fresh=await Promise.all([api('admin/articles'),api('admin/messages'),api('admin/comments'),api('admin/analytics')]);
  if(tab==='Comments')fresh=await api('admin/comments');
  if(tab==='Inbox')fresh=await api('admin/messages');
  if(tab==='Articles'&&!editingArticle)fresh=await api('admin/articles');
  if(nav!==navigation||!sessionActive)return;
  if(tab==='Overview')[articles,messages,comments,analytics]=fresh;
  if(tab==='Comments')comments=fresh;
  if(tab==='Inbox')messages=fresh;
  if(tab==='Articles'&&fresh)articles=fresh;
  if(tab!=='Articles'){editingArticle=null;articleDirty=false;}
  current=tab;
  shell();
 }catch(e){notify(e.message,true);}
}
function shell(){
 closeAI();closeAI=()=>{};
 const sidebarScroll=app.querySelector('.sidebar nav')?.scrollTop||0;
 const websiteActions=!separateActions.has(current)&&(current!=='Overview'||dirty);
 const count={Comments:comments.filter(c=>c.status==='pending').length,Inbox:messages.filter(m=>m.status==='unread').length};
 app.innerHTML=`<div class="admin-shell">
  <aside class="sidebar">
   <div class="side-head">
    <a class="studio-brand" href="/admin"><img class="studio-brand-logo" src="${esc(currentBrandLogo())}" alt="SR_Rejvi"><span>Studio</span></a>
    <button id="menu-switch" class="button secondary" aria-controls="studio-menu" aria-expanded="false">Sections ☰</button>
   </div>
   <div id="studio-menu">
    <label class="nav-search-label"><input id="nav-search" type="search" placeholder="Find a section…" aria-label="Find an admin section"></label>
    <p role="status" class="no-sections" hidden>No matching section</p>
    <nav aria-label="Studio navigation">${sectionMenu(count)}</nav>
   </div>
   <div class="sidebar-bottom"><a href="/" target="_blank" rel="noopener" class="text-link">View website →</a><button id="logout" class="plain-button">Sign out</button></div>
  </aside>
  <main class="admin-main">
   <header class="admin-top">
    <div><span class="breadcrumb">${groups.find(([,items])=>items.includes(current))?.[0]||'STUDIO'}</span><h1 tabindex="-1">${esc(sectionName(current))}</h1><p>${esc(labels[current]||'')}</p></div>
    <div class="admin-actions" ${websiteActions||dirty?'':'hidden'}>
      <span id="save-state" role="status">${saveStatus()}</span>
      <button id="preview" ${websiteActions?'':'hidden'} class="button secondary" title="Preview unsaved website changes in a new tab">Preview →</button>
      <button id="save" ${websiteActions?'':'hidden'} title="Publish all pending website changes, excluding articles" class="button primary" ${busy?'disabled':''}>Save website</button>
    </div>
   </header>
   <div id="view"><p role="status">Loading…</p></div>
  </main></div>`;
 const nav=app.querySelector('.sidebar nav');
 nav.scrollTop=sidebarScroll;
 const revealActive=()=>{
  const active=nav.querySelector('[aria-current]');
  if(!active||!nav.clientHeight||!active.getClientRects().length)return;
  const box=active.getBoundingClientRect(),area=nav.getBoundingClientRect();
  if(box.top<area.top||box.bottom>area.bottom)nav.scrollTop+=box.top-area.top-nav.clientHeight/2;
 };
 revealActive();
 const toggle=app.querySelector('#menu-switch');
 const search=app.querySelector('#nav-search');
 const setMenu=open=>{
  app.querySelector('.sidebar').classList.toggle('expanded',open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.textContent=open?'Close ×':'Sections ☰';
  if(open&&!search.value)revealActive();
 };
 toggle.onclick=()=>setMenu(toggle.getAttribute('aria-expanded')!=='true');
 app.onclick=e=>{
   if(toggle.getAttribute('aria-expanded')==='true'&&!e.target.closest('#studio-menu,#menu-switch'))setMenu(false);
 };
 app.onkeydown=e=>{if(e.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){setMenu(false);toggle.focus();}};
 nav.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>go(b.dataset.tab));
 app.querySelector('#save').onclick=save;
 app.querySelector('#preview').onclick=preview;
 app.querySelector('#logout').onclick=async()=>{
  if((dirty||articleDirty)&&!confirm(savedDraft===changes&&!articleDirty?'Sign out and keep your unpublished draft on this device?':'Discard unsaved changes and sign out?'))return;
  try{await api('admin/logout','POST',{});login();}catch(e){notify(e.message,true);}
 };
 const aliases={
  'AI Control Center':'guide agent assistant model controls report visitor intelligence security health writing content seo skills gap cloud',
  Maintenance:'maintenance mode downtime offline maintenance screen মেইনটেনেন্স মেইনটেন্যান্স',
  Appearance:'interface style neumorphism classic theme থিম ডিজাইন নিউমরফিজম logo color colour language translate visitor experience',
  'Special events':'holiday celebration occasion banner special event',
  Settings:'password export history backups rollback restore account',
  Security:'2fa mfa two step sign in device sessions',
  Subscribers:'saved addresses announcement email feedrabbit rss',
  Assistant:'pixel answers questions guide knowledge',
  FAQs:'contact frequently asked questions answers guide',
  'Website text':'copy labels wording messages',
  'CV & links':'resume résumé academic ats meeting',
  Features:'tools lab demos research motion matching'
 };
 const expandedBeforeSearch=new Set();
 let searching=false;
 search.oninput=e=>{
  const q=e.target.value.toLowerCase().trim();
  if(q&&!searching){
   expandedBeforeSearch.clear();
   nav.querySelectorAll('details[open]').forEach(d=>expandedBeforeSearch.add(d));
  }
  nav.querySelectorAll('.nav-group').forEach(g=>{
   const title=g.querySelector('summary')?.firstChild.textContent||'';
   g.querySelectorAll('[data-tab]').forEach(b=>{
    const tab=b.dataset.tab;
    b.hidden=![title,tab,sectionName(tab),aliases[tab]||''].join(' ').toLowerCase().includes(q);
   });
   g.hidden=!g.querySelector('[data-tab]:not([hidden])');
   if(g.tagName==='DETAILS'){
    if(q)g.open=!g.hidden;
    else if(searching)g.open=expandedBeforeSearch.has(g);
   }
  });
  searching=Boolean(q);
  app.querySelector('.no-sections').hidden=!!nav.querySelector('[data-tab]:not([hidden])');
  nav.scrollTop=0;
 };
 window.scrollTo({top:0,behavior:'instant'});
 app.querySelector('h1').focus({preventScroll:true});
 const view=app.querySelector('#view');
 const ready=render();
 if(current==='Overview'&&content.site.guideMaster!==false&&content.site.guide34!==false){
  // Check at Overview only. No background polling or access after sign-out.
  ready.then(async()=>{
   const {watchSecurity}=await import('./studio-ai.js?v=30');
   if(view.isConnected&&sessionActive)await watchSecurity(view,api,go);
  }).catch(()=>{ /* An optional review must not block Studio. */ });
 }
 ready.catch(e=>{
  if(!view.isConnected)return;
  view.innerHTML=`<p role="alert">${esc(e.message)}</p><button class="button secondary">Try again</button>`;
  view.querySelector('button').onclick=()=>go(current);
 });
}
const field=(label,key,value,{large=false,type='text',help=''}={})=>`<label class="${large?'wide':''}">${esc(label)}${large?`<textarea aria-label="${esc(label)}" data-field="${key}" rows="${key==='body'?15:4}">${esc(value)}</textarea>`:`<input aria-label="${esc(label)}" data-field="${key}" type="${type}" value="${esc(value)}">`}${help?`<small>${esc(help)}</small>`:''}</label>`;
const check=(label,key,value)=>`<label class="toggle-row"><span>${esc(label)}</span><input type="checkbox" data-field="${key}" ${value?'checked':''}></label>`;
const select=(label,key,value,choices)=>`<label>${esc(label)}<select aria-label="${esc(label)}" data-field="${key}">${choices.map(x=>`<option value="${esc(x[0])}" ${x[0]===value?'selected':''}>${esc(x[1])}</option>`).join('')}</select></label>`;
function bind(container,obj,cb=changed){container.querySelectorAll('[data-field]').forEach(el=>el.addEventListener('input',()=>{obj[el.dataset.field]=el.type==='checkbox'?el.checked:el.value;cb();}));}
function mediaField(label,key,value,pdf=false,sync=''){const syncAttr=sync?` data-sync="${sync}"`:'';return `<div class="media-field">${field(label,key,value,{help:'Upload a file, choose from your media, or enter an HTTPS URL.'})}${(safeURL(value)||/^\/brand\/[a-z0-9_.-]+$/i.test(value))?pdf?`<a class="text-link" href="${esc(value)}" target="_blank" rel="noopener noreferrer">Open document →</a>`:`<img class="media-thumb" src="${esc(value)}" alt="Current ${esc(label)}">`:''}<div class="media-buttons"><label class="button secondary small-button upload-button">Upload<input type="file" data-upload="${key}"${syncAttr} accept="${pdf?'application/pdf':'image/png,image/jpeg,image/webp'}"></label><button type="button" class="button secondary small-button" data-pick="${key}" data-pdf="${pdf}"${syncAttr}>Choose existing</button><button type="button" class="plain-button" data-clear="${key}"${syncAttr}>Clear</button></div></div>`;}
async function uploadFile(file){if(!file||file.size>2*1024*1024)throw Error('Choose a file of 2 MB or less.');const data=await new Promise((r,j)=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.onerror=()=>j(Error('Unable to read file.'));f.readAsDataURL(file);});return api('admin/upload','POST',{data});}
function bindMedia(container,obj,cb=changed,rerender=render){const refresh=async()=>{const opened=[...document.querySelectorAll('details.entry,details.field-group')].map(e=>e.open);await rerender();document.querySelectorAll('#view details.entry,#view details.field-group').forEach((el,i)=>{if(i<opened.length)el.open=opened[i];});};const setValue=(key,value,sync)=>{obj[key]=value;if(sync==='brand'){obj.logo=value;obj.favicon=value;}};container.querySelectorAll('[data-upload]').forEach(el=>el.onchange=async()=>{el.disabled=true;try{const j=await uploadFile(el.files[0]);setValue(el.dataset.upload,j.url,el.dataset.sync);cb();await refresh();notify(el.dataset.sync==='brand'?'Primary logo uploaded. It will be used by the public website, admin studio, and browser icon after Save website.':'File uploaded. Save to publish it.');}catch(e){notify(e.message,true);}finally{el.disabled=false;}});container.querySelectorAll('[data-clear]').forEach(el=>el.onclick=()=>{setValue(el.dataset.clear,'',el.dataset.sync);cb();refresh();});container.querySelectorAll('[data-pick]').forEach(el=>el.onclick=async()=>{try{media=await api('admin/media');const files=media.filter(x=>el.dataset.pdf==='true'?x.name.endsWith('.pdf'):!x.name.endsWith('.pdf'));dialog.innerHTML=`<div class="dialog-head"><h2>Choose media</h2><button class="plain-button" id="close-dialog">Close ×</button></div><div class="media-grid">${files.map(x=>`<button class="media-choice" data-url="${esc(x.url)}">${x.name.endsWith('.pdf')?'<span class="pdf-icon">PDF</span>':`<img src="${esc(x.url)}" alt="Uploaded image">`}<small>${esc(x.name.slice(0,12))}…</small></button>`).join('')||'<p>No matching files yet. Upload one first.</p>'}</div>`;dialog.showModal();dialog.querySelector('#close-dialog').onclick=()=>dialog.close();dialog.querySelectorAll('[data-url]').forEach(b=>b.onclick=()=>{setValue(el.dataset.pick,b.dataset.url,el.dataset.sync);cb();dialog.close();refresh();});}catch(e){notify(e.message,true);}});}
const styleName=value=>value==='neumorphism'?'Neumorphism':'Classic';
function styleStatus(){
 const live=styleName(liveStyle),pick=styleName(content.site.uiStyle);
 return pick===live?'Live · '+live:'Live · '+live+'  /  Selected · '+pick;
}
function updateStyleStatus(){
 const status=app.querySelector('#style-status');
 if(status)status.textContent=styleStatus();
}
function interfaceStylePanel(site){
 const appearance=site.uiStyle==='neumorphism'?'neumorphism':'classic';
 const choices=[['classic','Classic','Original design'],['neumorphism','Neumorphism','Soft relief']];
 return `<section class="panel style-panel">
  <div class="panel-heading"><h2>Interface style</h2>
   <p id="style-status" role="status">${styleStatus()}</p>
   <p>Choose a style, then select <strong>Save website</strong> to publish your edits. Layout and light or dark mode stay the same.</p>
  </div>
  <div class="surface-picker" role="radiogroup" aria-label="Interface style">
   ${choices.map(([value,name,caption])=>`<label>
    <input type="radio" name="interface-style" aria-label="${name}" value="${value}" data-field="uiStyle"${appearance===value?' checked':''}>
    <span class="surface-name">${name}</span>
    <span aria-hidden="true" class="surface-sample surface-${value}"><i></i><i></i><i></i></span>
    <span class="surface-note">${caption}</span>
   </label>`).join('')}
  </div></section>`;
}
function panel(title,body,subtitle=''){return `<section class="panel"><div class="panel-heading"><h2>${esc(title)}</h2>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div>${body}</section>`;}
const moveButtons=i=>`<button class="icon-button" data-move="${i}" data-direction="-1" aria-label="Move up">↑</button><button class="icon-button" data-move="${i}" data-direction="1" aria-label="Move down">↓</button>`;
function reviewNotice(key,x){
 if(key==='events'&&x.style==='birthday')return '<p class="notice" data-needs-review>Birthday entries are stored privately. Choose a different event style to display an announcement.</p>';
 if(key==='awards'&&x.title==='New award'&&!x.institution&&!x.period&&!x.detail&&!x.url)
   return '<p class="notice" data-needs-review>Unfinished award. This entry is private until you give it a name or add details. Check the institution and year.</p>';
 if(key==='events'&&x.title==='Special moment'&&x.message==='A little something special for everyone visiting today.')
   return '<p class="notice" data-needs-review>Sample event. Give it a title and message and check its dates. It will stay hidden from visitors while it uses both sample texts.</p>';
 return '';
}
const entryStatus=(schema,x)=>{if(schema===collections.events&&x.style==='birthday')return '<span class="status-badge draft">Archived</span>';if(!schema.flags)return '';const f=Object.keys(schema.flags)[0],on=x[f]===true;return `<span class="status-badge ${on?'published':'draft'}">${on?(f==='published'?'Published':'Active'):(f==='published'?'Draft':'Inactive')}</span>`;};
function wireMove(v,arr){
 const rows=[...v.querySelectorAll('details.entry,.section-row')];
 const move=(from,to,viaArrow)=>{
  if(from<0||to<0||to>=arr.length||from===to)return;
  const open=rows[from]?.open;
  arr.splice(to,0,arr.splice(from,1)[0]);
  changed();
  render().then(()=>{
   const row=v.querySelectorAll('details.entry,.section-row')[to];
   if(!row)return;
   if(open)row.open=true;
   if(viaArrow)row.querySelector(`[data-direction="${viaArrow}"]`)?.focus();
   row.scrollIntoView({block:'nearest'});
  });
 };
 v.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{
  const i=Number(b.dataset.move),direction=Number(b.dataset.direction);
  move(i,i+direction,direction);
 });
 if(!['Pages','Home layout'].includes(current))return;
 let source=-1;
 const clear=()=>{source=-1; rows.forEach(row=>row.classList.remove('drag-target','drag-source'));};
 rows.forEach((row,i)=>{
  const handle=row.querySelector('.entry-number');
  handle.classList.add('drag-handle');
  handle.draggable=true;
  handle.title='Drag to reorder, or use the arrow buttons';
  handle.ondragstart=e=>{
   source=i;
   e.dataTransfer.effectAllowed='move';
   e.dataTransfer.setData('text/plain',String(i));
   row.classList.add('drag-source');
  };
  handle.ondragend=clear;
  row.ondragover=e=>{
   if(source<0)return;
   e.preventDefault();
   e.dataTransfer.dropEffect='move';
   row.classList.add('drag-target');
  };
  row.ondragleave=e=>{if(!row.contains(e.relatedTarget))row.classList.remove('drag-target');};
  row.ondrop=e=>{
   if(source<0)return;
   e.preventDefault();
   move(source,i);
   clear();
  };
 });
}

function renderDocuments(v){
 const p=content.profile;
 v.innerHTML=`<div class="admin-columns"><div>${panel('Public documents',
  mediaField('Main résumé PDF','resume',p.resume,true)+
  mediaField('Academic CV PDF','academicCV',p.academicCV,true)+
  mediaField('ATS résumé PDF','atsCV',p.atsCV,true),
  'Upload PDFs of up to 2 MB each. Anyone with an uploaded file’s link can open it. Check for private details first.')}
 </div><div>${panel('External links',
  field('Meeting booking URL','meetingUrl',p.meetingUrl,{type:'url',help:'Use an HTTPS link for scheduling.'})+
  field('Software update URL','updateCenterUrl',p.updateCenterUrl,{type:'url',help:'Link to a public release archive or update center.'}),
  'Leave a link blank to hide it.')}
 </div></div>`;
 bind(v,p);
 bindMedia(v,p);
}

function maintenancePanel(s){
 return panel('Maintenance mode',
   check('Put the public website in maintenance mode','maintenance',s.maintenance)+
   field('Maintenance heading','maintenanceTitle',s.maintenanceTitle)+
   field('Maintenance message','maintenanceMessage',s.maintenanceMessage,{large:true})+
   field('Small note','maintenanceNote',s.maintenanceNote,{help:'Shown below the maintenance message.'}),
   'Use Save website to publish your changes. You can still sign in to Studio while the maintenance screen is visible.');
}


function renderFeatures(v){
 const s=content.site;
 const switches=items=>items.map(([key,label])=>check(label,key,s[key]===true)).join('');
 const caseOptions=[
  ['architectureEnabled','Interactive system architecture'],
  ['deviceEnabled','Interactive 3D device'],
  ['walkthroughEnabled','Code walkthrough'],
  ['evolutionEnabled','Project evolution'],
  ['decisionsEnabled','Engineering decision log']
 ];
 const otherOptions=[
  ['apiPlaygroundEnabled','API playground'],
  ['benchmarkEnabled','Performance benchmark'],
  ['jobMatcherEnabled','Job description matcher'],
  ['experimentEnabled','Research experiment simulator'],
  ['circuitEnabled','Interactive circuit logo']
 ];
 const all=[...caseOptions,...otherOptions];
 v.innerHTML=`${panel('Advanced tools',check('Show advanced tools','advancedToolsEnabled',s.advancedToolsEnabled===true)
   +'<p role="status" id="tool-summary" class="notice"></p>',
   'Turn this off and save to return to the previous interface. Your selections and project notes stay saved.')}
 <div class="admin-columns" id="tool-choices">
  <div>${panel('Project pages',switches(caseOptions),'Open a published case study in Work. Add optional stages and decisions under Projects.')}</div>
  <div>${panel('Lab, work and research',switches(otherOptions),'The playground and benchmark use the engineering lab. Matching appears in Work. The simulator needs a published study in Research.')}</div>
 </div>
 <div class="admin-columns">
 <div>${panel('Portfolio sections',switches([
  ['researchEnabled','Research and manuscripts'],['softwareEnabled','Software downloads'],
  ['skillsEnabled','Skills'],['availabilityEnabled','Availability'],
  ['githubEnabled','GitHub activity'],['demosEnabled','Project demos & engineering lab'],
 ]),'Hide a feature here to keep its entries for later.')}
 </div><div>${panel('Visitor tools',switches([
  ['comparisonEnabled','Project comparison'],
  ['motionEnabled','Motion effects'],['analyticsEnabled','Visitor analytics']
 ]))}<button type="button" id="open-pixel" class="button secondary">Manage Pixel AI →</button>
 ${panel('Search Console',field('Verification code','verification',s.verification,{help:'Paste only the content value from the Google verification tag. Never enter a password or private key.'}))}
 </div></div>`;
 const reflect=()=>{
   const n=all.filter(([key])=>s[key]).length;
   v.querySelector('#tool-summary').textContent=s.advancedToolsEnabled
    ? `${n} of 10 selected. Hidden pages and sections stay hidden. Use Preview to check changes before saving.`
    : 'The previous layout is selected. All ten additions will be hidden. Switch back on to restore your choices.';
 };
 v.querySelector('#open-pixel').onclick=()=>go('AI Control Center');
 bind(v,s,()=>{changed();reflect();});reflect();
}

const displayNumber=value=>Number(value||0).toLocaleString();
const metric=(label,value)=>`<div class="stat"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
async function renderAnalytics(v){
 const m=await api('admin/metrics');
 if(!v.isConnected)return;
 const backup=m.backup;
 const backupText=backup?.enabled
  ? backup.verifiedAt?'Last verified '+new Date(backup.verifiedAt).toLocaleString():'No verified copy recorded yet.'
  :'Automatic remote backup is off. Download an export from Account & backups.';
 const widgets=[
  ['pages','Page views'],['referrers','Referrers'],['articles','Articles'],['projects','Projects'],
  ['countries','Countries'],['devices','Device types'],['browsers','Browsers']
 ];
 function breakdown(key,title){
  const rows=m[key]||[];
  const max=Math.max(...rows.map(r=>r.count),1);
  return panel(title,rows.length?`<ol class="breakdown">${rows.map(r=>`<li>
   <span>${esc(r.label)}</span><b>${displayNumber(r.count)}</b>
   <progress aria-label="${esc(r.label)}" max="${max}" value="${Number(r.count)}"></progress>
  </li>`).join('')}</ol>`:'<p>No activity recorded in this period.</p>');
 }
 const highest=Math.max(...m.timeline.map(d=>d.pageviews),1);
 const dayLabel=d=>new Date(d+'T00:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
 v.innerHTML=`<div class="stats">
  ${metric('Page views',displayNumber(m.pageviews))}
  ${metric('Downloads',displayNumber(m.downloads))}
  ${metric('Active time',displayNumber(Math.round(m.engagedSeconds/60))+' min')}
  ${metric('Active time per page',displayNumber(Math.round(m.averageSeconds))+' s')}
 </div>${panel('Daily page views',`<div class="daily-chart" aria-hidden="true">${m.timeline.map(d=>`<div title="${esc(dayLabel(d.date))} • ${displayNumber(d.pageviews)} views"><svg viewBox="0 0 10 100" preserveAspectRatio="none"><rect x="0" y="${100-100*d.pageviews/highest}" width="10" height="${100*d.pageviews/highest}"></rect></svg></div>`).join('')}</div>
 <div class="chart-legend"><span>${m.timeline.length?dayLabel(m.timeline[0].date):''}</span><span>${m.timeline.length?dayLabel(m.timeline.at(-1).date):''}</span></div>
 <details><summary>Daily figures</summary><div class="table-wrap"><table><thead><tr><th>Date</th><th>Views</th><th>Downloads</th><th>Active time</th></tr></thead>
 <tbody>${m.timeline.slice().reverse().map(d=>`<tr><td>${esc(dayLabel(d.date))}</td><td>${displayNumber(d.pageviews)}</td><td>${displayNumber(d.downloads)}</td><td>${displayNumber(d.engagedSeconds)} s</td></tr>`).join('')}</tbody></table></div></details>`,'Dates use UTC. Counts are estimates and can include repeat visits.')}
 <div class="admin-columns metrics-grid">${widgets.map(([key,title])=>breakdown(key,title)).join('')}${panel('Private backup','<p>'+esc(backupText)+'</p>')}</div>`;
}

const verificationField=required=>`<label>Authenticator or recovery code<input name="code" type="text" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" maxlength="64" ${required?'required':''}><small>After using a code, wait for a new one before trying again.</small></label>`;
const passwordField='<label>Current password<input name="password" type="password" required autocomplete="current-password" maxlength="200"></label>';
function showRecovery(codes){
 dialog.innerHTML=`<h2 id="recovery-title">Save your recovery codes</h2>
  <p>Keep these one-time codes in a password manager or another safe place. You’ll need a code if you lose your authenticator. This is the only time you’ll see them.</p>
  <div class="recovery-codes">${codes.map(code=>`<code>${esc(code)}</code>`).join('')}</div>
  <button class="button primary">I’ve saved these codes</button>`;
 dialog.setAttribute('aria-labelledby','recovery-title');
 dialog.oncancel=e=>e.preventDefault();
 dialog.querySelector('button').onclick=()=>{
  dialog.close();
  dialog.removeAttribute('aria-labelledby');
  dialog.replaceChildren();
  dialog.oncancel=null;
 };
 dialog.showModal();
}

async function renderSecurity(v){
 const {mfa,remaining,history:activity}=await api('admin/security');
 if(!v.isConnected)return;
 const authForm=(action,label,extra='')=>`<form data-action="${action}" method="post">
  ${passwordField}${extra}
  <button class="button ${action==='enroll'?'primary':'secondary'}">${esc(label)}</button>
  <p role="alert"></p>
 </form>`;
 v.innerHTML=`<div class="admin-columns"><div>
 ${panel('Two-step verification',mfa?
  `<p>Enabled. ${displayNumber(remaining)} recovery codes left. Each code works once.</p>
   <details><summary>Turn off two-step verification</summary>${authForm('disable','Turn off verification',verificationField(true))}</details>`:
  `<p>Use a free authenticator app with your password. Verification stays off until you enter a valid six-digit code.</p>${authForm('enroll','Set up authenticator')}`)}
 </div><div>
 ${panel('Other sessions',authForm('revoke','Sign out other sessions'),'This browser stays signed in. Inactive sessions expire after 30 minutes.')}
 ${panel('Password and email','<p>Change any password you have used elsewhere. Use a password manager to create a unique password for this account.</p><button class="button secondary" id="security-settings">Account settings →</button>')}
 </div></div>
 ${panel('Recent account activity',activity.length?`<div class="table-wrap"><table><thead><tr><th>Date and time</th><th>Activity</th><th>Device</th></tr></thead><tbody>
 ${activity.map(log=>`<tr><td>${esc(new Date(log.at).toLocaleString())}</td><td>${esc(log.event.replaceAll('_',' '))}</td><td>${esc(log.device)}</td></tr>`).join('')}
 </tbody></table></div>`:'<p>No activity recorded yet.</p>','Times are shown in your local time zone.')}`;
 v.querySelector('#security-settings').onclick=()=>go('Settings');
 v.querySelectorAll('form[data-action]').forEach(form=>form.onsubmit=async e=>{
  e.preventDefault();
  const action=form.dataset.action,error=form.querySelector('[role=alert]'),button=form.querySelector('button');
  if(action==='disable'&&!confirm('Turn off two-step verification and invalidate your recovery codes?'))return;
  if(action==='revoke'&&!confirm('Sign out this account on all other sessions?'))return;
  button.disabled=true;
  error.textContent='';
  try{
   const data=await api('admin/security/'+action,'POST',Object.fromEntries(new FormData(form)));
   form.reset();
   if(action==='enroll'){
    if(!form.isConnected)return;
    let qr='';
    try{
     const {qrSvg}=await import('./qr.js');
     qr=qrSvg(data.uri);
    }catch{/* Manual entry works when QR generation is unavailable. */}
    if(!form.isConnected)return;
    form.dataset.action='confirm';
    form.innerHTML=`<p>In your authenticator, add a time-based account using ${qr?'this QR code or ':''}the setup key. Keep this key private.</p>
     <div class="auth-qr">${qr}<code>${esc(data.secret)}</code></div>
     <p>Complete setup before ${esc(new Date(data.expiresAt).toLocaleTimeString())}. Re-enter your password to confirm.</p>
     ${passwordField}
     <label>Six-digit code<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label>
     <button class="button primary">Enable verification</button>
     <button type="button" class="plain-button">Cancel</button><p role="alert"></p>`;
    form.querySelector('[type=button]').onclick=()=>go('Security');
    return;
   }
   if(action==='confirm')showRecovery(data.codes);
   else notify(action==='disable'?'Two-step verification turned off.':'Other sessions signed out.');
   if(form.isConnected)await renderSecurity(v);
  }catch(err){error.textContent=err.message;if(!form.isConnected)notify(err.message,true);}
  finally{button.disabled=false;}
 });
}

// Draft files contain website content only. No account data or passphrase is persisted.
const draftName='studio.private-draft.v1';
const encoder=new TextEncoder();
function encode64(buffer){
 const bytes=new Uint8Array(buffer);
 let s='';
 for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return btoa(s);
}
const decode64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function deriveKey(phrase,salt){
 const key=await crypto.subtle.importKey('raw',encoder.encode(phrase),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function sealDraft(text,phrase){
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await deriveKey(phrase,salt);
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(text));
 return JSON.stringify({salt:encode64(salt),iv:encode64(iv),data:encode64(data)});
}
async function openDraft(raw,phrase){
 try{
  const d=JSON.parse(raw),key=await deriveKey(phrase,decode64(d.salt));
  const payload=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode64(d.iv)},key,decode64(d.data));
  return JSON.parse(new TextDecoder().decode(payload));
 }catch{throw Error('Check the draft passphrase. A damaged draft cannot be opened.');}
}
function renderDrafts(v){
 let existing;
 try{existing=localStorage.getItem(draftName);}catch{v.innerHTML='<p>Allow site storage to use private drafts on this device.</p>';return;}
 if(!crypto.subtle){v.innerHTML='<p>Open the studio over HTTPS to use encrypted drafts.</p>';return;}
 const passField=`<label>Draft passphrase<input type="password" autocomplete="off" required minlength="12" maxlength="256"></label>`;
 v.innerHTML=`<div class="admin-columns"><div>
  ${panel('Save a website draft',`<p>Use a separate passphrase of at least 12 characters and keep it safe. A lost passphrase cannot be recovered.</p>
   <form id="draft-save" method="post" autocomplete="off">${passField}
   <label>Repeat passphrase<input type="password" autocomplete="off" minlength="12" maxlength="256" required></label>
   <button class="button primary">Save encrypted draft</button></form>`,
   'Includes profile, pages, collections and site settings. Articles have their own draft tool.')}
 </div><div>
  ${panel('Local copy',existing?
   `<form id="draft-load" method="post" autocomplete="off">${passField}<button class="button secondary">Load draft into editor</button></form>`:
   '<p>No draft saved in this browser.</p>',
   'This browser keeps one encrypted draft. Clearing site data removes the local copy.')}
  ${panel('Publishing','<p>Loading a draft leaves your public website unchanged. Review edits with Preview and choose Save website to publish.</p><p>Uploads are stored separately and can be opened by anyone with their link.</p>')}
 </div></div><div id="stale-copy"></div>`;
 v.querySelectorAll('form').forEach(form=>form.onsubmit=async e=>{
  e.preventDefault();
  const [phrase,repeat]=[...form.querySelectorAll('input')].map(el=>el.value);
  const button=form.querySelector('button'),session=csrf,version=changes;
  const writing=form.id==='draft-save';
  if(writing&&phrase!==repeat){notify('The draft passphrases do not match.',true);return;}
  if(writing&&existing&&!confirm('Replace the encrypted draft saved in this browser?'))return;
  if(busy){notify('Wait for the website to finish saving.',true);return;}
  form.reset();
  button.disabled=true;
  try{
   const result=writing?await sealDraft(JSON.stringify(content),phrase):await openDraft(existing,phrase);
   const active=await api('admin/session');
   if(!v.isConnected||!sessionActive||session!==csrf||active.csrf!==session)return;
   if(busy||changes!==version||existing!==localStorage.getItem(draftName))throw Error('The site or draft changed. Reopen Drafts and try again.');
   if(writing){
    localStorage.setItem(draftName,result);
    savedDraft=changes;
    app.querySelector('#save-state').textContent=saveStatus();
    renderDrafts(v);
    notify('Encrypted draft saved on this device. The live website is unchanged.');
    return;
   }
   if(result._revision!==content._revision){
    v.querySelector('#stale-copy').innerHTML=panel('Earlier draft',field('Previous website edits','prior',JSON.stringify(result,null,2),{large:true}),'Your website has changed since this draft. Copy any text you still need into the current version.');
    v.querySelector('#stale-copy textarea').readOnly=true;
    return;
   }
   if(!confirm('Load this local draft into the editor? This replaces any unsaved website edits.'))return;
   content=result;
   changed();
   go('Profile');
   notify('Draft loaded into the editor. Preview it before publishing.');
  }catch(err){notify(err.name==='QuotaExceededError'?'Device storage is full. The previous draft is unchanged.':err.message,true);}
  finally{button.disabled=false;}
 });
}

let previewWindow,previewTimeout;
function closePreview(){
 clearTimeout(previewTimeout);
 if(previewWindow&&!previewWindow.closed)previewWindow.close();
 previewWindow=null;
}
function preview(){
 if(!sessionActive||!content)return;
 closePreview();
 previewWindow=window.open('/?studio-preview=1','_blank');
 if(!previewWindow){notify('Allow pop-ups for this website to open a preview.',true);return;}
 previewTimeout=setTimeout(()=>{
  closePreview();
  notify('Preview took too long. Try again.',true);
 },25000);
}
window.addEventListener('message',async e=>{
 // Reloads get a new, document-bound port. Never persist the draft in the popup.
 if(!sessionActive||!previewWindow||e.origin!==location.origin||e.source!==previewWindow||e.data?.type!=='studio:ready')return;
 const port=e.ports[0];
 if(!port)return;
 clearTimeout(previewTimeout);
 try{
  const check=await api('admin/session');
  if(!sessionActive||!csrf||check.csrf!==csrf||e.source!==previewWindow||previewWindow.closed)return;
  const visible=forReaders(structuredClone(content));
  delete visible._revision;
  visible.site.translate=false;
  visible.site.analyticsEnabled=false;
  port.postMessage({type:'studio:preview',content:visible});
 }catch(err){
  if(e.source===previewWindow){port.postMessage({type:'studio:error'});notify(err.message,true);}
 }finally{port.close();}
});
const fieldGrid=html=>`<div class="field-grid">${html}</div>`;
const fieldGroup=(label,html,open=false)=>`<details class="field-group"${open?' open':''}>
 <summary>${esc(label)}</summary>${html}
</details>`;

function renderProfile(v){
 const p=content.profile;
 const contact=['email','phone','github','linkedin','preferredContact','contactHours'];
 const bio=['about','now','languages','internship','recognition','awardYears'];
 const work=['availability','opportunities','workPreference','workLocations'];
 const more=['photo','resume','academicCV','atsCV','meetingUrl','updateCenterUrl',...bio,...contact,...work];
 const intro=Object.keys(profileFields).filter(k=>!more.includes(k));
 const fields=keys=>fieldGrid(keys.map(k=>field(profileFields[k],k,p[k],{
  large:longFields.has(k),type:k==='email'?'email':'text'
 })).join(''));
 v.innerHTML=`<div class="editor-columns"><div>${panel('Your introduction',
  fields(intro)+fieldGroup('Background & recognition',fields(bio))+
  fieldGroup('Availability & working preferences',fields(work))+
  fieldGroup('Contact & social links',fields(contact))
 )}</div><aside>${panel('Profile photo',mediaField('Portrait','photo',p.photo))}
 <div class="tip-card">Update your résumé and meeting link under CV &amp; links.</div></aside></div>`;
 bind(v,p);
 bindMedia(v,p);
}

function websiteText(v){
 const sections=[
  ['Home & introduction',/^(hero|primaryCta|secondaryCta|about|cta|services|testimonials|available)/],
  ['Work & skills',/^(work|allProjects|skills|project|liveProject|sourceCode|backWork|allFilter|searchProjects|emptyProjects)/],
  ['Profile & academics',/^(education|experience|awards|certifications|research|volunteering|interests|languages|resume)/],
  ['Articles',/^(article|allArticles|searchArticles|shareArticle|linkCopied|readingUnit|emptyArticles)/],
  ['Discussion',/^(comment|authorReply)/],
  ['Archived reaction labels',/^reaction/],
  ['Contact & privacy',/^(contact|sendMessage|privacy|faq)/],
  ['Navigation & other messages',/.*/]
 ];
 const fields=sections.map(()=>[]);
 for(const [key,val] of Object.entries(content.copy)){
  const i=sections.findIndex(([,pattern])=>pattern.test(key));
  const label=key.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());
  fields[i].push(field(label,key,val,{large:val.length>110||val.includes('\n')}));
 }
 v.innerHTML=panel('Edit website text',`<label>Find text<input id="copy-search" type="search" placeholder="Search headings, buttons, labels…"></label>
 <p role="status" id="copy-empty" hidden>No matching text</p>
 <div id="copy-fields">${sections.map(([title],i)=>fields[i].length?
   fieldGroup(title,fieldGrid(fields[i].join('')),i===0):'').join('')}</div>`);
 bind(v,content.copy);
 const groups=[...v.querySelectorAll('#copy-fields details')];
 let previous;
 v.querySelector('#copy-search').oninput=e=>{
  const q=e.target.value.trim().toLowerCase();
  if(q&&!previous)previous=groups.map(d=>d.open);
  groups.forEach((d,i)=>{
   const section=d.querySelector('summary').textContent.toLowerCase();
   d.querySelectorAll('label').forEach(label=>{
    const input=label.querySelector('[data-field]');
    label.hidden=!section.includes(q)&&!input.getAttribute('aria-label').toLowerCase().includes(q)&&!input.value.toLowerCase().includes(q);
   });
   d.hidden=!d.querySelector('label:not([hidden])');
   if(q)d.open=!d.hidden;
   else if(previous)d.open=previous[i];
  });
  if(!q)previous=null;
  v.querySelector('#copy-empty').hidden=groups.some(d=>!d.hidden);
 };
}

function entryFields(key,x,schema){
 const flags=Object.entries(schema.flags||{}).map(([f,label])=>check(label,f,x[f])).join('');
 const image='image' in schema.fields?mediaField('Cover image','image',x.image):'';
 const pdf='pdf' in schema.fields?mediaField('Reading copy (PDF)','pdf',x.pdf,true):'';
 const fields=names=>names.map(f=>collectionField(key,x,f,schema.fields[f])).join('');
 const list=Object.keys(schema.fields).filter(k=>k!=='image'&&k!=='pdf');
 if(key!=='projects')return fieldGrid(fields(list)+flags)+image+pdf;
 const groups=[
  ['Challenge, approach & outcome',['challenge','approach','outcome']],
  ['Technical details',['architecture','storage','security','testing']],
  ['Evolution & decisions',['version','timeline','evolution','decisions','roadmap']],
  ['Demo & images',['demo','video','gallery']]
 ];
 const advanced=groups.flatMap(([,items])=>items);
 return fieldGrid(fields(list.filter(k=>!advanced.includes(k)))+flags)+groups.map(([name,keys])=>
  fieldGroup(name,fieldGrid(fields(keys))+(keys.includes('gallery')?image:''))).join('');
}

function collectionField(key,item,name,label){
 if(key==='events'&&name==='style')label='Style (celebration, national or minimal)';
 if(key==='software'&&name==='project'){
  const options=[['','No related project'],...content.projects.map(p=>[p.id,p.title])];
  if(item.project&&!options.some(([id])=>id===item.project))options.push([item.project,item.project]);
  return select('Related project',name,item.project,options);
 }
 const help=key==='projects'&&name==='evolution'
  ? 'One stage per line. Use Stage | Note. Leave blank to use the existing project details.'
  : key==='projects'&&name==='decisions'
  ? 'One decision per line. Use Choice | Reason | Trade-off. These notes are public when enabled.'
  : key==='projects'&&name==='demo'
  ? 'Built-in models include transfer, mesh, browser, wallet, messenger and assistant. You can also enter an HTTPS demo URL.'
  : '';
 return field(label,name,item[name],{large:longFields.has(name),type:['start','end'].includes(name)?'date':'text',help});
}

async function render(){const v=document.querySelector('#view');if(!v)return;
 if(current==='AI Control Center'){
  const {mountStudio}=await import('./studio-ai.js?v=30');
  if(v.isConnected&&sessionActive)closeAI=mountStudio(v,{site:content.site,content,articles,api,changed,go,check,panel,select});
  return;
 }
 if(current==='Security')return renderSecurity(v);
 if(current==='Analytics')return renderAnalytics(v);
 if(current==='CV & links')return renderDocuments(v);
 if(current==='Maintenance'){
   v.innerHTML=maintenancePanel(content.site);
   bind(v,content.site);
   return;
 }
 if(current==='Features')return renderFeatures(v);
 if(current==='Drafts')return renderDrafts(v);
if(current==='Overview'){
 const missing=[!content.profile.photo&&'Add a portrait in Profile',!content.profile.email&&'Add a public email in Profile',!content.profile.resume&&'Upload your résumé in CV & links',!articles.length&&'Write your first article'].filter(Boolean);
 const stats=[
  ['Published projects',content.projects.filter(x=>x.published).length,'Projects'],
  ['Published articles',articles.filter(x=>x.status==='published').length,'Articles'],
  ['Pending comments',comments.filter(x=>x.status==='pending').length,'Comments'],
  ['Unread messages',messages.filter(x=>x.status==='unread').length,'Inbox']
 ];
 v.innerHTML=`<section class="welcome-panel">
  <div><h2>Hello, ${esc(content.profile.shortName)}.</h2>
   <p id="style-status" role="status">${styleStatus()}</p></div>
  <a class="button secondary" href="/" target="_blank" rel="noopener noreferrer">View live site →</a>
 </section>
 <div class="stats analytics-stats quick-stats">${stats.map(([title,n,tab])=>`
  <button class="stat" data-go="${tab}"><span>${title}</span><strong>${displayNumber(n)}</strong></button>`).join('')}</div>
 <div class="admin-columns"><div>${panel('Quick actions',`<div class="quick-actions">
  <button data-go="Articles">Edit articles</button><button data-go="Projects">Edit projects</button>
  <button data-go="Appearance">Change theme</button><button data-go="Maintenance">Maintenance${content.site.maintenance?' · On':''}</button>
  <button data-go="AI Control Center">Pixel AI</button><button data-go="Settings">Backups & history</button>
 </div>`)}</div>
 <div>${panel('Audience',`<p>${displayNumber(analytics.uniqueVisitors)} estimated visitors · ${displayNumber(analytics.totalVisits)} visits</p>
  <button class="text-link" data-go="Analytics">View analytics →</button>
  <button class="text-link" data-go="Subscribers">${displayNumber(analytics.subscribers)} saved address${analytics.subscribers===1?'':'es'} →</button>
  <small>Feedrabbit manages article subscriptions separately.</small>`)}</div>
 </div>
 ${missing.length?panel('Profile checklist',`<ul class="checklist">${missing.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`):''}
 <details class="panel"><summary>How saving works</summary>
 <p><strong>Save website</strong> publishes all pending profile, page, appearance and collection changes together. Articles have their own <strong>Save article</strong> button. Moderation and inbox actions save immediately.</p>
 <p>Draft articles and projects stay private. New comments await approval.</p></details>`;
 v.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
 return;
}
if(current==='Profile')return renderProfile(v);
const key=Object.keys(collections).find(k=>collections[k].label===current);
if(key){const schema=collections[key],arr=content[key];const eventHelp=key==='assistant'||key==='faqs'?`
 <div class="view-toolbar qa-tabs" role="group" aria-label="Questions and answers">
 ${['FAQs','Assistant'].map(tab=>`<button data-questions="${tab}" class="chip" aria-pressed="${tab===current}">${tab==='FAQs'?'Website FAQs':'Pixel answers'}</button>`).join('')}
 </div>
 <p class="notice">${key==='faqs'?'Contact shows the first six FAQs and groups the rest under More questions. Pixel can use them all.':'Extra answers appear only through Pixel. Turn on Published and select Save website to use an answer.'}</p>`:
 schema.flags?.published?'<p class="notice">New entries start as drafts. Turn on Published and save the website to share an entry.</p>':key==='events'?`<div class="notice">Enable an event and choose its date range. Birthday effects are retired. Previous entries stay saved.<div class="event-template-tools"><button class="button secondary small-button" data-event-template="national">🎉 National day</button><button class="button secondary small-button" data-event-template="newyear">✨ New Year</button><button class="button secondary small-button" data-event-template="custom">+ Custom</button></div></div>`:'';v.innerHTML=eventHelp+'<div id="pending-review"></div>'+`<div class="view-toolbar"><span>${arr.length} ${arr.length===1?'entry':'entries'}</span><button id="add" class="button primary">+ Add entry</button></div><div id="entry-list">${arr.map((x,i)=>`<details class="entry panel" ${arr.length===1?'open':''}><summary><span class="entry-number">${String(i+1).padStart(2,'0')}</span><span><strong>${esc(x.title)}</strong><small>${esc(x.category||x.institution||'')}</small></span>${entryStatus(schema,x)}</summary><div class="entry-content" data-entry="${i}"><div class="entry-tools">${moveButtons(i)}<button class="button secondary small-button" data-duplicate="${i}">Duplicate</button><button class="danger" data-remove="${i}">Remove</button></div>${entryFields(key,x,schema)}</div></details>`).join('')||'<div class="empty-state">Nothing here yet. Add your first entry when you are ready. Empty sections stay hidden on the public website.</div>'}</div>`;
v.querySelectorAll('[data-questions]').forEach(b=>b.onclick=()=>go(b.dataset.questions));
const reminder=v.querySelector('#pending-review');
const reviewEntries=()=>{reminder.innerHTML=arr.map(x=>reviewNotice(key,x)).join('');};
reviewEntries();
v.querySelectorAll('[data-entry]').forEach(el=>{const item=arr[+el.dataset.entry];bind(el,item,()=>{changed();if(key==='awards'||key==='events')reviewEntries();});bindMedia(el,item);});wireMove(v,arr);if(key==='events'){v.querySelectorAll('[data-event-template]').forEach(b=>b.onclick=()=>{const now=new Date(),pad=n=>String(n).padStart(2,'0'),today=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;const kind=b.dataset.eventTemplate;const templates={national:{title:'Independence / National Day',message:'Celebrating the people, history, and spirit behind this special day.',emoji:'🎉',style:'national',annual:true,start:today,end:today},newyear:{title:'Happy New Year!',message:'Wishing every visitor a bright, peaceful, and successful new year.',emoji:'✨',style:'celebration',annual:true,start:`${now.getFullYear()}-01-01`,end:`${now.getFullYear()}-01-02`},custom:{title:'Special moment',message:'A little something special for everyone visiting today.',emoji:'✨',style:'celebration',annual:false,start:today,end:today}};arr.push({id:crypto.randomUUID(),enabled:false,...templates[kind]});changed();render().then(()=>{const el=document.querySelector('.entry:last-child');if(el){el.open=true;el.scrollIntoView({block:'start',behavior:'smooth'});}});});}v.querySelector('#add').onclick=()=>{const x={id:crypto.randomUUID()};for(const f of Object.keys(schema.fields))x[f]='';for(const f of Object.keys(schema.flags||{}))x[f]=false;x.title='New '+current.toLowerCase().replace(/s$/,'');arr.push(x);changed();render().then(()=>{const el=document.querySelector('.entry:last-child');el.open=true;el.scrollIntoView({block:'start',behavior:'smooth'});el.querySelector('input')?.focus();});};v.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(confirm('Remove this entry? Publish the removal with Save website.')){arr.splice(+b.dataset.remove,1);changed();render();}});v.querySelectorAll('[data-duplicate]').forEach(b=>b.onclick=()=>{const x=structuredClone(arr[+b.dataset.duplicate]);x.id=crypto.randomUUID();x.title+=' (copy)';if(schema.flags)for(const f of Object.keys(schema.flags))x[f]=false;arr.push(x);changed();render();});return;}
if(current==='Pages'){v.innerHTML=`<div class="view-toolbar"><span>Drag a number to reorder pages, or use the arrows inside each page.</span><button id="add-page" class="button primary">+ New custom page</button></div>${content.pages.map((p,i)=>`<details class="entry panel"><summary><span class="entry-number">${String(i+1).padStart(2,'0')}</span><strong>${esc(p.label)}</strong><span class="status-badge ${p.visible?'published':'draft'}">${p.visible?'Visible':'Hidden'}</span></summary><div class="entry-content" data-page="${i}"><div class="entry-tools">${moveButtons(i)}${!['home','about','work','resume','articles','contact'].includes(p.id)?`<button class="danger" data-remove-page="${i}">Remove page</button>`:''}<a href="/${encodeURIComponent(p.slug)}" class="text-link" target="_blank" rel="noopener noreferrer">Open saved page →</a></div><div class="field-grid">${field('Menu label','label',p.label)}${!['home','about','work','resume','articles','contact'].includes(p.id)?field('URL slug','slug',p.slug,{help:'Lowercase letters, numbers and hyphens. Example: my-lab'}):`<label>Page address<input value="/${esc(p.slug)}" readonly></label>`}${p.id!=='home'?field('Page heading','title',p.title):''}${p.id!=='home'?field('Page introduction','subtitle',p.subtitle,{large:true}):''}${p.id!=='home'?check('Visible on the public website','visible',p.visible):'<p>Home is always available. Edit its content in Profile and Home layout.</p>'}</div>${!['home','about','work','resume','articles','contact'].includes(p.id)?field('Page content (Markdown)','body',p.body,{large:true})+mediaField('Page cover','image',p.image):''}</div></details>`).join('')}`;v.querySelectorAll('[data-page]').forEach(el=>{bind(el,content.pages[+el.dataset.page]);bindMedia(el,content.pages[+el.dataset.page]);});wireMove(v,content.pages);v.querySelector('#add-page').onclick=()=>{const id='page-'+Date.now();content.pages.push({id,slug:id,label:'New page',title:'A new page',subtitle:'',body:'',image:'',visible:false});changed();render();};v.querySelectorAll('[data-remove-page]').forEach(b=>b.onclick=()=>{if(confirm('Remove this custom page?')){content.pages.splice(+b.dataset.removePage,1);changed();render();}});return;}
if(current==='Home layout'){v.innerHTML=panel('Arrange your home page',`<div class="section-list">${content.sections.map((s,i)=>`<div class="section-row" data-section="${i}"><span class="entry-number">${String(i+1).padStart(2,'0')}</span><div>${field('Section name (admin only)','label',s.label)}</div>${check('Visible','visible',s.visible)}<div>${moveButtons(i)}</div></div>`).join('')}</div>`,'Drag a number or use the arrows to reorder sections. Hidden sections do not appear on Home. Empty collections are omitted.');v.querySelectorAll('[data-section]').forEach(el=>bind(el,content.sections[+el.dataset.section]));wireMove(v,content.sections);return;}
if(current==='Appearance'){const s=content.site;v.innerHTML=`<div class="admin-columns"><div>${interfaceStylePanel(s)}${panel('Brand identity',`<div class="field-grid">${field('Brand name','brand',s.brand)}${field('Website title','title',s.title)}${field('Search description','description',s.description,{large:true})}${field('Footer message','footer',s.footer,{large:true})}</div>${mediaField('Primary logo — website + admin','logo',s.logo,false,'brand')}<div class="notice brand-lock-note">The public header uses your primary logo. Edit the name <strong>${esc(content.profile.name)}</strong> in Profile.</div>${mediaField('Loading-screen logo','loaderLogo',s.loaderLogo||s.logo)}<p class="helper">The primary logo is shared automatically by the public header, footer, admin login, admin sidebar, and browser icon. The loading-screen logo can be changed independently.</p>`)}${panel('Colors & typography',select('Color palette','theme',s.theme,[['cloud','Cloud — bright & minimal'],['midnight','Midnight — dark & cinematic'],['warm','Warm paper — soft & personal'],['glass','Glass — airy & modern'],['ink','Ink — monochrome & focused']])+select('Typography','font',s.font,[['sans','Modern sans serif'],['humanist','Humanist tech'],['rounded','Friendly rounded'],['editorial','Editorial serif'],['classic','Classic serif'],['mono','Developer mono']])+select('Accent color','accent',s.accent,[['blue','Graphite & silver'],['violet','Violet'],['teal','Teal'],['rose','Rose'],['orange','Burnt orange']])+select('Corners','corners',s.corners,[['soft','Soft & rounded'],['square','Clean & squared']])+check('Scroll reveal & page transitions','animations',s.animations), 'Choose a typeface, color palette and motion preference for visitors.')}</div><div>${panel('Visitor experience',check('Let visitors switch light/dark appearance','visitorTheme',s.visitorTheme)+check('Show website translation tool','translate',s.translate))}${panel('Public interaction',check('Contact form','contact',s.contact)+check('Article comments','comments',s.comments))}</div></div>${panel('Additional social links',`<div id="social-links">${s.socials.map((x,i)=>`<div class="social-editor" data-social="${i}">${field('Label','label',x.label)}${field('HTTPS URL','url',x.url)}<button class="danger" data-remove-social="${i}">Remove</button></div>`).join('')}</div><button class="button secondary" id="add-social">+ Add social link</button>`)}`;bind(v.querySelector('.admin-columns'),s);v.querySelector('.surface-picker').addEventListener('input',updateStyleStatus);v.querySelectorAll('[data-social]').forEach(el=>bind(el,s.socials[+el.dataset.social]));bindMedia(v,s);v.querySelector('#add-social').onclick=()=>{s.socials.push({label:'',url:''});changed();render();};v.querySelectorAll('[data-remove-social]').forEach(b=>b.onclick=()=>{if(!confirm('Remove this social link from your website edits?'))return;s.socials.splice(+b.dataset.removeSocial,1);changed();render();});return;}
if(current==='Website text')return websiteText(v);
if(current==='Articles'){if(editingArticle){articleEditor();return;}v.innerHTML=`<div class="view-toolbar"><div class="filter-chips">${['all','published','draft'].map(s=>`<button class="chip ${s===articleFilter?'active':''}" data-article-filter="${s}">${s[0].toUpperCase()+s.slice(1)}</button>`).join('')}</div><button id="new-article" class="button primary">+ Write article</button></div><div class="article-admin-list">${articles.filter(a=>articleFilter==='all'||a.status===articleFilter).map(a=>`<article class="article-row"><div>${a.cover?`<img src="${esc(a.cover)}" alt="">`:'<span class="article-placeholder">✎</span>'}</div><div><span class="status-badge ${a.status}">${a.status}</span><h3>${esc(a.title)}</h3><p>${esc(a.category)} · Updated ${date(a.updated)}</p></div><div class="row-actions"><button class="button secondary small-button" data-edit-article="${a.id}">Edit</button>${a.status==='published'?`<a class="text-link" target="_blank" rel="noopener noreferrer" href="/articles/${esc(a.slug)}">View →</a>`:''}<button class="danger" data-delete-article="${a.id}">Delete</button></div></article>`).join('')||'<div class="empty-state"><h3>Your next idea belongs here.</h3><p>Write your first article, save it as a draft, and publish when you are ready.</p></div>'}</div>`;v.querySelector('#new-article').onclick=()=>{editingArticle={title:'',slug:'',excerpt:'',body:'',category:'',tags:'',cover:'',status:'draft',comments:true};articleDirty=false;articleEditor();};v.querySelectorAll('[data-edit-article]').forEach(b=>b.onclick=()=>{editingArticle=structuredClone(articles.find(a=>a.id===+b.dataset.editArticle));editingArticle.comments=Boolean(editingArticle.comments);articleEditor();});v.querySelectorAll('[data-article-filter]').forEach(b=>b.onclick=()=>{articleFilter=b.dataset.articleFilter;render();});v.querySelectorAll('[data-delete-article]').forEach(b=>b.onclick=async()=>{if(!confirm('Permanently delete this article, its comments and reactions? Export a backup first if needed.'))return;try{await api('admin/articles/'+b.dataset.deleteArticle,'DELETE',{});articles=await api('admin/articles');comments=await api('admin/comments');render();notify('Article deleted.');}catch(e){notify(e.message,true);}});return;}
if(current==='Comments'){v.innerHTML=`<div class="view-toolbar"><div class="filter-chips">${['pending','approved','hidden','all'].map(s=>`<button class="chip ${s===commentFilter?'active':''}" data-comment-filter="${s}">${s[0].toUpperCase()+s.slice(1)}</button>`).join('')}</div><button class="button secondary" id="refresh-comments">Refresh</button></div><div class="notice">Email addresses are private and supplied by readers without verification. Approving a comment makes the reply public on the article. No email is sent.</div>${comments.filter(c=>commentFilter==='all'||c.status===commentFilter).map(c=>`<article class="panel comment-admin" data-comment="${c.id}"><div class="message-heading"><div><span class="status-badge ${c.status}">${c.status}</span><h3>${esc(c.name)}</h3><a href="mailto:${encodeURIComponent(c.email)}">${esc(c.email)}</a></div><span>${date(c.created)}</span></div><a class="text-link" href="/articles/${esc(c.slug)}" target="_blank" rel="noopener noreferrer">${esc(c.article_title)} →</a><p class="lines comment-body">${esc(c.body)}</p><label>Your public reply<textarea data-reply rows="3" maxlength="10000">${esc(c.reply)}</textarea></label><div class="entry-tools"><button class="button primary small-button" data-moderate="approved">Approve & save reply</button><button class="button secondary small-button" data-moderate="hidden">Hide</button><button class="button secondary small-button" data-moderate="pending">Keep pending</button><button class="danger" data-delete-comment>Delete</button></div></article>`).join('')||'<div class="empty-state">No comments in this view.</div>'}`;const refresh=async()=>{comments=await api('admin/comments');render();};v.querySelector('#refresh-comments').onclick=()=>refresh().catch(e=>notify(e.message,true));v.querySelectorAll('[data-comment-filter]').forEach(b=>b.onclick=()=>{commentFilter=b.dataset.commentFilter;render();});v.querySelectorAll('[data-comment]').forEach(el=>{el.querySelectorAll('[data-moderate]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await api('admin/comments/'+el.dataset.comment,'PATCH',{status:b.dataset.moderate,reply:el.querySelector('[data-reply]').value});await refresh();notify('Comment and reply saved.');}catch(e){notify(e.message,true);}finally{b.disabled=false;}});el.querySelector('[data-delete-comment]').onclick=async()=>{if(!confirm('Permanently delete this comment and reply?'))return;try{await api('admin/comments/'+el.dataset.comment,'DELETE',{});await refresh();}catch(e){notify(e.message,true);}};});return;}
if(current==='Inbox'){v.innerHTML=`<div class="view-toolbar"><div class="filter-chips">${['all','unread','read','archived'].map(s=>`<button class="chip ${s===messageFilter?'active':''}" data-message-filter="${s}">${s[0].toUpperCase()+s.slice(1)}</button>`).join('')}</div><button class="button secondary" id="refresh-messages">Refresh</button></div>${messages.filter(m=>messageFilter==='all'||m.status===messageFilter).map(m=>`<article class="panel" data-message="${m.id}"><div class="message-heading"><div><span class="status-badge ${m.status}">${m.status}</span><h3>${esc(m.name)}</h3><a href="mailto:${encodeURIComponent(m.email)}">${esc(m.email)}</a></div><span>${date(m.created)}</span></div><p class="lines comment-body">${esc(m.message)}</p><div class="entry-tools"><a class="button primary small-button" href="mailto:${encodeURIComponent(m.email)}">Reply via email →</a><button class="button secondary small-button" data-status="read">Mark read</button><button class="button secondary small-button" data-status="unread">Mark unread</button><button class="button secondary small-button" data-status="archived">Archive</button><button class="danger" data-delete-message>Delete</button></div></article>`).join('')||'<div class="empty-state">No messages in this view.</div>'}`;const refresh=async()=>{messages=await api('admin/messages');render();};v.querySelector('#refresh-messages').onclick=()=>refresh().catch(e=>notify(e.message,true));v.querySelectorAll('[data-message-filter]').forEach(b=>b.onclick=()=>{messageFilter=b.dataset.messageFilter;render();});v.querySelectorAll('[data-message]').forEach(el=>{el.querySelectorAll('[data-status]').forEach(b=>b.onclick=async()=>{try{await api('admin/messages/'+el.dataset.message,'PATCH',{status:b.dataset.status});await refresh();}catch(e){notify(e.message,true);}});el.querySelector('[data-delete-message]').onclick=async()=>{if(!confirm('Permanently delete this message?'))return;try{await api('admin/messages/'+el.dataset.message,'DELETE',{});await refresh();}catch(e){notify(e.message,true);}};});return;}
if(current==='Subscribers'){subscribers=await api('admin/subscribers');if(!v.isConnected)return;v.innerHTML=`<div class="view-toolbar"><span>${subscribers.length} saved address${subscribers.length===1?'':'es'}</span><button class="button secondary" id="refresh-subscribers">Refresh</button></div><div class="notice">This list is private and stores addresses for future announcements. Article emails use a separate Feedrabbit subscription. Readers sign up there directly. This list is never exported to Feedrabbit.${content.pages.some(p=>p.id==='articles'&&p.visible)&&!content.site.maintenance?`<p>New public articles appear in the free RSS feed. Copy this address into a feed reader.</p><label>RSS feed<input id="rss-location" readonly value="${esc(location.origin)}/feed.xml"></label><a class="text-link" href="/feed.xml" target="_blank" rel="noopener">View subscription options ↗</a>`:' The RSS feed is paused while articles are hidden or the site is under maintenance.'}</div><div class="article-admin-list">${subscribers.map(x=>`<article class="article-row subscriber-row"><div class="article-placeholder">✉</div><div><h3>${esc(x.email)}</h3><p>Subscribed ${date(x.created)}</p></div><div class="row-actions"><button class="danger" data-remove-subscriber="${x.id}">Remove</button></div></article>`).join('')||'<div class="empty-state"><h3>No subscribers yet.</h3><p>Readers subscribe to new articles directly on Feedrabbit.</p></div>'}</div>`;v.querySelector('#refresh-subscribers').onclick=()=>go('Subscribers');v.querySelectorAll('[data-remove-subscriber]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove this subscriber?'))return;try{await api('admin/subscribers/'+b.dataset.removeSubscriber,'DELETE',{});subscribers=await api('admin/subscribers');analytics=await api('admin/analytics');render();notify('Subscriber removed.');}catch(e){notify(e.message,true);}});return;}
 if(current==='Media'){media=await api('admin/media');if(current!=='Media'||!v.isConnected)return;const pending=dirty?JSON.stringify(content):'';const isUsed=x=>x.inUse||pending.includes(x.url);v.innerHTML=`<div class="view-toolbar"><span>Images & PDF documents · maximum 2 MB per file</span><label class="button primary upload-button">+ Upload file<input id="media-upload" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"></label></div><div class="media-grid">${media.map(x=>`<article class="media-item">${x.name.endsWith('.pdf')?'<div class="pdf-icon">PDF</div>':`<img src="${esc(x.url)}" alt="Uploaded asset" loading="lazy">`}<small>${esc(x.name.slice(0,16))}… · ${Math.ceil(x.size/1024)} KB ${isUsed(x)?'<span class="status-badge pending">In use</span>':'<span class="status-badge published">Unused</span>'}</small><div class="media-item-actions"><a class="text-link" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Open →</a><button class="plain-button" data-copy-url="${esc(x.url)}">Copy URL</button></div>${isUsed(x)?'<small>Unlink and save before deletion.</small>':`<button class="danger media-delete" data-delete-media="${esc(x.name)}">Delete permanently</button>`}</article>`).join('')||'<div class="empty-state">Your uploads will appear here.</div>'}</div><p class="helper"><strong>Permanent delete</strong> removes the actual uploaded file from server storage. Files marked “In use” are protected. Replace or unlink them and save those changes before deleting a file.</p>`;v.querySelector('#media-upload').onchange=async e=>{try{await uploadFile(e.target.files[0]);render();notify('Uploaded to your media library.');}catch(e){notify(e.message,true);}};v.querySelectorAll('[data-copy-url]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copyUrl);notify('Asset URL copied.');}catch{notify(b.dataset.copyUrl);}});v.querySelectorAll('[data-delete-media]').forEach(b=>b.onclick=async()=>{const message='Permanently delete this uploaded file? This cannot be undone.';if(!confirm(message))return;b.disabled=true;try{await api('admin/media/'+encodeURIComponent(b.dataset.deleteMedia),'DELETE',{});await render();notify('File permanently deleted from media storage.');}catch(e){notify(e.message,true);}finally{b.disabled=false;}});return;}
if(current==='Settings'){const [revisions,auth]=await Promise.all([api('admin/history'),api('admin/security')]);if(!v.isConnected)return;history=revisions;v.innerHTML=`<div class="admin-columns"><div>${panel('Change password',`<p>Use a unique password of at least 12 characters. Change it now if you have used it on another site. A password change signs out every session.</p><form id="password-form" method="post"><label>Current password<input name="current" type="password" autocomplete="current-password" required></label><label>New password<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="200" required></label>${auth.mfa?verificationField(true):''}<button class="button primary">Change password & sign out</button></form>`)}${panel('Administrator email',`<form id="account-form" method="post"><label>New login email<input name="email" type="email" required autocomplete="username"></label><label>Current password<input name="password" type="password" autocomplete="current-password" required></label>${auth.mfa?verificationField(true):''}<button class="button secondary">Update login email</button></form>`)}${panel('Session security','<p>Your studio signs out automatically after <strong>30 minutes of inactivity</strong>. Active editing keeps the session alive while you work. Manage two-step verification and other sessions in Security.</p>')}</div><div>${panel('Backup & export',`<p>Export your website content, articles, comments, reactions, and messages as JSON. Visitor emails are included, so keep the file private.</p><button class="button secondary" id="export">Download data export</button><hr><p>Keep a private copy of both your state and media buckets for Supabase, or the complete <code>data</code> folder with the server stopped for SQLite. JSON export does not contain uploaded file bytes or owner credentials.</p>`)}${panel('Restore website content',`<p>Restore a previous website revision into the editor, then choose <strong>Save website</strong>. This affects profile, layout and page content. Articles, messages and uploaded files stay unchanged.</p>${history.length?`<label>Previous revision<select id="history-choice">${history.map(h=>`<option value="${h.id}">${esc(new Date(h.created).toLocaleString())} · #${h.id}</option>`).join('')}</select></label><button class="button secondary" id="restore-content">Load revision into editor</button>`:'<p>No previous revisions yet.</p>'}`)}</div></div>`;
v.querySelector('#password-form').onsubmit=async e=>{e.preventDefault();if((dirty||articleDirty)&&!confirm('Changing your password signs you out and discards any unsaved changes. Continue?'))return;try{await api('admin/password','PUT',Object.fromEntries(new FormData(e.target)));dirty=articleDirty=false;login();notify('Password updated. Sign in again.');}catch(e){notify(e.message,true);}};v.querySelector('#account-form').onsubmit=async e=>{e.preventDefault();try{await api('admin/account','PUT',Object.fromEntries(new FormData(e.target)));e.target.reset();notify('Login email updated.');}catch(e){notify(e.message,true);}};v.querySelector('#export').onclick=async()=>{try{const j=await api('admin/export'),u=URL.createObjectURL(new Blob([JSON.stringify(j,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='portfolio-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch(e){notify(e.message,true);}};v.querySelector('#restore-content')?.addEventListener('click',async()=>{if(busy||!confirm('Replace unsaved website edits with this earlier revision? Articles and messages are unaffected.'))return;try{const version=changes;const old=await api('admin/history/'+v.querySelector('#history-choice').value);if(!v.isConnected||busy||version!==changes)throw Error('The editor changed while loading the revision. Try again.');const revision=content._revision;content={...content,...old,site:{...content.site,...old.site},copy:{...content.copy,...old.copy},_revision:revision};changed();notify('Revision loaded. Review it, then Save website.');}catch(e){notify(e.message,true);}});return;}
}
function articleEditor(){const v=document.querySelector('#view'),a=editingArticle;v.innerHTML=`<div class="view-toolbar"><button id="article-back" class="plain-button">← All articles</button><div class="article-save-tools"><span id="article-state">${articleDirty?'Unsaved article':'Article editor'}</span><button id="article-save" class="button primary">Save article</button></div></div><div class="editor-columns"><section class="panel article-editor"><label>Article title<input id="article-title" data-field="title" value="${esc(a.title)}" placeholder="Give your idea a title" maxlength="200"></label><div class="editor-tabs"><button id="write-tab" class="chip active">Write</button><button id="preview-tab" class="chip">Preview</button><span>Markdown supported · বাংলা লেখা যাবে</span></div><div id="write-surface"><div class="format-tools"><button data-insert="# Heading\n">Heading</button><button data-insert="**bold text**">Bold</button><button data-insert="- List item\n">List</button><button data-insert="&#96;&#96;&#96;\nYour code here\n&#96;&#96;&#96;">Code block</button><button data-insert="> Quote\n">Quote</button><label class="format-upload">Image<input id="article-image-upload" type="file" accept="image/png,image/jpeg,image/webp"></label><button type="button" id="article-image-existing">Media image</button></div>${field('Article content','body',a.body,{large:true})}</div><div id="article-preview" class="prose" hidden></div></section><aside>${panel('Publishing',select('Status','status',a.status,[['draft','Draft — private'],['published','Published — public']])+field('URL slug','slug',a.slug,{help:'Required: lowercase English letters, numbers, and hyphens. Works with Bengali article text.'})+field('Category','category',a.category)+field('Tags (comma separated)','tags',a.tags)+check('Allow comments on this article','comments',a.comments))}${panel('Article summary',field('Excerpt','excerpt',a.excerpt,{large:true}))}${panel('Cover image',mediaField('Article cover','cover',a.cover))}<div class="tip-card">New articles begin as drafts. Select Published and Save article when ready. Raw HTML is displayed as text for safety.</div></aside></div>`;
const changedArticle=()=>{articleDirty=true;document.querySelector('#article-state').textContent='Unsaved article';};bind(v,a,changedArticle);bindMedia(v,a,changedArticle,articleEditor);
const slugField=v.querySelector('[data-field="slug"]');
const generated=title=>title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,100).replace(/^-|-$/g,'');
let manualSlug=!!a.slug&&a.slug!==generated(a.title);
slugField.addEventListener('input',()=>{manualSlug=!!slugField.value;});
v.querySelector('#article-title').addEventListener('input',e=>{
 if(!a.id&&!manualSlug)slugField.value=a.slug=generated(e.target.value);
});
v.querySelector('#article-back').onclick=()=>{if(articleDirty&&!confirm('Discard unsaved article changes?'))return;editingArticle=null;articleDirty=false;render();};
v.querySelector('#write-tab').onclick=()=>{v.querySelector('#write-surface').hidden=false;v.querySelector('#article-preview').hidden=true;v.querySelector('#write-tab').classList.add('active');v.querySelector('#preview-tab').classList.remove('active');};v.querySelector('#preview-tab').onclick=()=>{v.querySelector('#article-preview').innerHTML=`<h1>${esc(a.title)}</h1>${markdown(articleBodyForReading(a))}`;v.querySelector('#write-surface').hidden=true;v.querySelector('#article-preview').hidden=false;v.querySelector('#preview-tab').classList.add('active');v.querySelector('#write-tab').classList.remove('active');};
v.querySelectorAll('[data-insert]').forEach(b=>b.onclick=()=>{const ta=v.querySelector('[data-field="body"]');const insert=b.dataset.insert.replace(/\\n/g,'\n');ta.setRangeText(insert,ta.selectionStart,ta.selectionEnd,'end');a.body=ta.value;ta.focus();changedArticle();});v.querySelector('#article-image-upload').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{const j=await uploadFile(file),ta=v.querySelector('[data-field="body"]'),md=`\n![Article image](${j.url})\n`;ta.setRangeText(md,ta.selectionStart,ta.selectionEnd,'end');a.body=ta.value;changedArticle();notify('Image uploaded and inserted into the article.');}catch(err){notify(err.message,true);}finally{e.target.value='';}};v.querySelector('#article-image-existing').onclick=async()=>{try{media=await api('admin/media');const files=media.filter(x=>!x.name.endsWith('.pdf'));dialog.innerHTML=`<div class="dialog-head"><h2>Insert article image</h2><button class="plain-button" id="close-dialog">Close ×</button></div><div class="media-grid">${files.map(x=>`<button class="media-choice" data-url="${esc(x.url)}"><img src="${esc(x.url)}" alt="Uploaded image"><small>${esc(x.name.slice(0,12))}…</small></button>`).join('')||'<p>No images yet. Upload one first.</p>'}</div>`;dialog.showModal();dialog.querySelector('#close-dialog').onclick=()=>dialog.close();dialog.querySelectorAll('[data-url]').forEach(b=>b.onclick=()=>{const ta=v.querySelector('[data-field="body"]'),md=`\n![Article image](${b.dataset.url})\n`;ta.setRangeText(md,ta.selectionStart,ta.selectionEnd,'end');a.body=ta.value;changedArticle();dialog.close();});}catch(err){notify(err.message,true);}};
v.querySelector('#article-save').onclick=async e=>{const b=e.currentTarget,sent=JSON.stringify(a),session=csrf;b.disabled=true;try{
 const saved=await api('admin/articles'+(a.id?'/'+a.id:''),a.id?'PUT':'POST',a);
 if(!sessionActive||csrf!==session)return;
 if(editingArticle===a){
  if(sent===JSON.stringify(a)){editingArticle={...saved,comments:Boolean(saved.comments)};articleDirty=false;articleEditor();}
  else{a.id=saved.id;a.updated=saved.updated;articleDirty=true;}
 }
 articles=articles.filter(x=>x.id!==saved.id);articles.unshift(saved);
 notify(articleDirty?'Saved. New edits are still unsaved.':saved.status==='published'?'Article published.':'Draft saved privately.');
}catch(e){notify(e.message,true);}finally{b.disabled=false;}};
}
window.addEventListener('pageshow',e=>{
 if(e.persisted&&sessionActive)api('admin/session').catch(err=>notify(err.message,true));
});
window.addEventListener('beforeunload',e=>{if((dirty&&changes!==savedDraft)||articleDirty){e.preventDefault();e.returnValue='';}});window.addEventListener('keydown',e=>{if(sessionActive&&document.querySelector('#view')&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(editingArticle)document.querySelector('#article-save')?.click();else if(!separateActions.has(current)&&dirty)save();}});
(async()=>{try{const j=await api('admin/session');csrf=j.csrf;await load();}catch(e){
 login();
 const img=app.querySelector('.admin-login-brand img');
 try{const site=(await api('content')).site;if(img?.isConnected&&site?.logo){logo=site.logo;img.src=logo;}}catch{}
}})();
