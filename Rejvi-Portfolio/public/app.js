import {esc,external,markdown,date,icon,safeURL} from './shared.js';
let content,articles=[],requestId=0,transitioning=false;let routeCleanup=()=>{};const bootStarted=performance.now();
const $=s=>document.querySelector(s),t=k=>content.copy[k]||'',href=id=>'/'+(content.pages.find(p=>p.id===id)?.slug||''),visible=id=>content.pages.some(p=>p.id===id),link=(id,label,cls='button')=>visible(id)?`<a class="${cls}" href="${href(id)}" data-route>${esc(label)} <span aria-hidden="true">↗</span></a>`:'',tags=s=>`<div class="tags">${(s||'').split(',').filter(Boolean).map(x=>`<span>${esc(x.trim())}</span>`).join('')}</div>`;
const toast=message=>{$('#toast').textContent=message;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),3500);};
const languages=[['bn','বাংলা'],['en','English'],['ms','Bahasa Melayu'],['hi','हिन्दी'],['ur','اردو'],['ar','العربية'],['es','Español'],['fr','Français'],['de','Deutsch'],['it','Italiano'],['pt','Português'],['zh-CN','中文'],['ja','日本語'],['ko','한국어'],['ru','Русский'],['tr','Türkçe'],['id','Bahasa Indonesia'],['th','ไทย'],['vi','Tiếng Việt'],['ta','தமிழ்'],['te','తెలుగు'],['ne','नेपाली'],['si','සිංහල'],['fa','فارسی'],['nl','Nederlands'],['pl','Polski'],['uk','Українська']];
function localYmd(d=new Date()){const pad=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;}
function eventActive(e){if(!e?.enabled||e.style==="birthday"||(e.title==='Special moment'&&e.message==='A little something special for everyone visiting today.'))return false;const now=localYmd(),mmdd=now.slice(5),start=String(e.start||''),end=String(e.end||start);if(!start)return true;if(e.annual){const a=start.slice(-5),b=(end||start).slice(-5);return a<=b?mmdd>=a&&mmdd<=b:mmdd>=a||mmdd<=b;}return now>=start&&now<=(end||start);}
function mountSpecialEvent(){document.querySelector('#special-event')?.remove();const e=(content.events||[]).find(eventActive);if(!e||sessionStorage.getItem('dismiss-event-'+e.id))return;const box=document.createElement('aside');box.id='special-event';box.className='special-event';box.dataset.style=['celebration','birthday','national','minimal'].includes(e.style)?e.style:'celebration';box.innerHTML=`${box.dataset.style!=='minimal'?'<i class="event-spark" aria-hidden="true"></i>'.repeat(14):''}<button class="special-event-close" aria-label="Dismiss event">×</button><div class="special-event-inner"><span class="special-event-emoji">${esc(e.emoji||'✨')}</span><span class="special-event-copy"><strong>${esc(e.title)}</strong><span>${esc(e.message||'A special moment worth celebrating.')}</span></span></div>`;box.querySelectorAll('.event-spark').forEach((spark,i)=>{
 spark.style.left=(4+(i*7)%94)+'%';spark.style.top=(12+(i*19)%70)+'%';spark.style.animationDelay=((i%7)*.35)+'s';
});
$('#header').insertAdjacentElement('afterend',box);box.querySelector('.special-event-close').onclick=()=>{sessionStorage.setItem('dismiss-event-'+e.id,'1');box.remove();};}
function applyVisitorTheme(mode=preview?previewTheme:localStorage.getItem('rejvi-visitor-theme')||'auto'){
 const normalized=['auto','light','dark'].includes(mode)?mode:'auto';
 if(normalized==='auto')delete document.documentElement.dataset.visitorTheme;
 else document.documentElement.dataset.visitorTheme=normalized;
 if(preview)previewTheme=normalized;
 else localStorage.setItem('rejvi-visitor-theme',normalized);
 const b=document.querySelector('#theme-tool');if(b)b.title=`Appearance: ${normalized}`;
 return normalized;
}
let selectedLanguage=localStorage.getItem('rejvi-language')||'en';
const translationOriginals=new WeakMap();
const translatableNode=node=>{const parent=node.parentElement;if(!parent)return false;const text=node.nodeValue||'';if(!text.trim()||text.trim().length<2)return false;if(parent.closest('#visitor-tools,[translate=no],.pixel-launch,.rg-guide,.brand,.pet-shell,.pet-rush-layer,script,style,noscript,code,pre,textarea,input,select,option,[contenteditable]'))return false;return true;};
function collectTranslatableNodes(){const roots=['#header','#main','#footer','#special-event'].map(x=>document.querySelector(x)).filter(Boolean),nodes=[];for(const root of roots){const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode())if(translatableNode(n))nodes.push(n);}return nodes;}
function restoreEnglish(){for(const node of collectTranslatableNodes()){const original=translationOriginals.get(node);if(original!==undefined)node.nodeValue=original;}document.documentElement.lang='en';selectedLanguage='en';localStorage.setItem('rejvi-language','en');}
// Keep the protected heading, title and accessible labels in sync with the language.
// Changing just the text nodes preserves the animated underline and the logo.
let sourceTitle='', translationRun=0;
function syncName(lang){
 if(content.profile.name!==ownerEnglish)return;
 const bn=lang==='bn', name=bn?ownerBengali:ownerEnglish;
 document.title=ownerText(sourceTitle,lang);
 const heading=$('.lead-copy h1');
 if(heading){
  const parts=name.split(' ');
  heading.querySelector('em').firstChild.nodeValue=parts.pop();
  heading.querySelector(':scope > span').textContent=parts.join(' ');
  heading.lang=bn?'bn':'en';
 }
 const image=$('.face-image'),home=$('.mast .identity'),logo=$('.mast .identity img');
 if(image)image.alt=name;
 if(home)home.setAttribute('aria-label',name+(bn?' হোম':' home'));
 if(logo&&content.site.brand===ownerEnglish)logo.alt=name;
}
function rememberText(node){
 if(!translationOriginals.has(node))translationOriginals.set(node,node.nodeValue);
 return translationOriginals.get(node);
}
function syncResumeName(doc){
 const node=doc.querySelector('.ac-cv > h2')?.firstChild;
 if(node&&node.nodeType===Node.TEXT_NODE&&selectedLanguage==='bn'&&!preview&&content.site.translate)
   node.nodeValue=ownerText(rememberText(node),'bn');
}
async function translatePage(lang=selectedLanguage,{quiet=false}={}){
 const run=++translationRun;
 lang=languages.some(x=>x[0]===lang)?lang:'en';
 selectedLanguage=lang;
 localStorage.setItem('rejvi-language',lang);
 const select=$('#translation-language'),root=document.documentElement;
 if(select&&select.value!==lang)select.value=lang;
 syncName(lang);
 if(lang==='en'){
  root.classList.remove('translating');
  restoreEnglish();
  if(!quiet)toast('Language: English');
  return;
 }
 const nodes=collectTranslatableNodes(),unique=[],index=new Map();
 for(const node of nodes){
  const text=rememberText(node),label=ownerLabel(text,lang);
  if(label!==undefined){node.nodeValue=label;continue;}
  if(!index.has(text)){index.set(text,unique.length);unique.push(text);}
 }
 root.classList.add('translating');
 try{
  const translations=[];
  for(let i=0;i<unique.length;i+=100){
   const part=await api('translate','POST',{lang,texts:unique.slice(i,i+100)});
   if(run!==translationRun)return;
   translations.push(...part.translations);
  }
  if(translations.length!==unique.length)throw Error('Translation service returned an incomplete response.');
  for(const node of nodes){
   const original=translationOriginals.get(node),i=index.get(original);
   if(i===undefined||!node.isConnected)continue;
   const translated=translations[i]||original;
   node.nodeValue=ownerText(original,lang)!==original?ownerText(translated,lang):translated;
  }
  root.lang=lang;
  if(!quiet)toast('Language: '+(languages.find(x=>x[0]===lang)?.[1]||lang));
 }catch(e){
  if(run===translationRun&&!quiet)toast(e.message||'Translation failed. Please try again.');
 }finally{
  if(run===translationRun)root.classList.remove('translating');
 }
}

function mountVisitorTools(){document.querySelector('#visitor-tools')?.remove();if(!content.site.visitorTheme&&!content.site.translate)return;const wrap=document.createElement('div');wrap.id='visitor-tools';wrap.className='visitor-tools';let html='';if(content.site.visitorTheme)html+=`<button id="theme-tool" aria-label="Change appearance" title="Change appearance">◐</button>`;if(content.site.translate)html+=`<button id="translate-tool" aria-label="Translate this website" title="Translate">文</button><div id="translate-panel" class="visitor-panel" hidden><label for="translation-language">Translate this website</label><select id="translation-language" aria-label="Website language">${languages.map(([code,label])=>`<option value="${esc(code)}" ${selectedLanguage===code?'selected':''}>${esc(label)}</option>`).join('')}</select><div class="translation-status" aria-live="polite">Translation stays on srrejvi.com.</div></div>`;wrap.innerHTML=html;document.body.append(wrap);if(content.site.visitorTheme){let mode=applyVisitorTheme();wrap.querySelector('#theme-tool').onclick=()=>{mode=mode==='auto'?'dark':mode==='dark'?'light':'auto';applyVisitorTheme(mode);toast(`Appearance: ${mode}`);};}if(content.site.translate){const panel=wrap.querySelector('#translate-panel'),selector=wrap.querySelector('#translation-language');wrap.querySelector('#translate-tool').onclick=()=>{panel.hidden=!panel.hidden;};selector.onchange=async()=>{selector.disabled=true;const status=panel.querySelector('.translation-status');status.textContent='Translating…';await translatePage(selector.value);status.textContent=selector.value==='en'?'Showing original English.':'Translated automatically. You can switch language anytime.';selector.disabled=false;};}}
async function api(path,method='GET',data){
 const read=method==='GET'?new AbortController():null;
 // A stalled journal request must not hold the draft or landing page indefinitely.
 const timer=read?setTimeout(()=>read.abort(),preview&&path==='articles'?6000:16000):null;
 try{
   const r=await fetch('/api/'+path,{method,signal:read?.signal,headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
   if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Unable to load the portfolio. Check your connection and reload.');
   const j=await r.json();
   if(!r.ok)throw Error(j.error||'Unable to load.');
   return j;
 }catch(e){
   if(read?.signal.aborted)throw Error('The request timed out. Please reload.');
   throw e;
 }finally{clearTimeout(timer);}
}
function articleCard(a){return `<article class="article-card reveal">${a.cover?`<a href="/articles/${esc(a.slug)}" data-route><img class="article-cover" src="${esc(a.cover)}" alt="${esc(a.title)}" loading="lazy"></a>`:''}<div class="meta"><span>${esc(a.category)}</span><span>${date(a.published_at)}</span></div><h3><a href="/articles/${esc(a.slug)}" data-route>${esc(a.title)}</a></h3><p>${esc(a.excerpt)}</p><a class="text-link" href="/articles/${esc(a.slug)}" data-route>${esc(t('articleRead'))} ↗</a></article>`;}
function about(pg){const p=content.profile;return pageHead(pg)+`<section class="wrap about-layout section-top"><div class="about-bio">${p.photo?`<img class="about-photo" src="${esc(p.photo)}" alt="${esc(p.name)}">`:''}<div class="prose large">${markdown(p.about)}</div><div class="now-note"><span class="eyebrow">${esc(p.role)}</span><p>${esc(p.now)}</p>${p.tagline?`<p class="lines">${esc(p.tagline)}</p>`:''}<p>${esc(p.internship)}</p></div></div><aside class="info-card"><h3>${esc(p.name)}</h3><p>${esc(p.location)}</p><hr><h4>${esc(t('languagesHeading'))}</h4><p class="lines">${esc(p.languages)}</p>${external(p.resume,t('resumeDownload'),'button primary')}${external(p.github,'GitHub')}${external(p.linkedin,'LinkedIn')}</aside></section>${content.interests.length?`<section class="wrap section"><h2>${esc(t('interestsHeading'))}</h2><div class="service-grid">${content.interests.map(x=>`<article class="service-card reveal"><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p></article>`).join('')}</div></section>`:''}${services()}${cta()}`;}
function rssPanel(article=false){
 const source=$('link[rel=canonical]')?.href||location.origin;
 const url=new URL('/feed.xml',source).href;
 // The reader chooses whether to visit the email service. Never pass an address.
 const signup='https://feedrabbit.com/subscriptions/new?url='+encodeURIComponent(url);
 return `<div class="feed-options"><details id="rss"><summary class="button ${article?'primary':'secondary'}">
  <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="19" r="1.5" fill="currentColor"/><path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/></svg>
  Follow via RSS</summary>
  <div class="rss-instructions">
   <p>Copy this feed URL. In your RSS reader, choose <strong>Add feed</strong>, paste the URL and select <strong>Follow</strong>.</p>
   <div><input readonly aria-label="RSS feed URL" translate="no" dir="ltr" value="${esc(url)}"><button type="button" class="button secondary">Copy URL</button></div>
   <small role="status"></small>
  </div></details>
  <div class="feed-email"><a href="${esc(signup)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" class="feed-signup" aria-label="Get articles by email with Feedrabbit"><span class="text-link">Get articles by email <span aria-hidden="true">↗︎</span></span>
   <small>Subscribe on Feedrabbit for free. Confirm your email there to receive new posts.</small></a></div>
 </div>`;
}
function bindRSS(panel){
 const input=panel.querySelector('input'),status=panel.querySelector('[role=status]');
 input.onclick=()=>input.select();
 panel.querySelector('button').onclick=async()=>{
  status.textContent='';
  try{await navigator.clipboard.writeText(input.value);status.textContent='Feed URL copied.';}
  catch{input.focus();input.select();input.setSelectionRange(0,input.value.length);status.textContent='URL selected. Choose Copy on your device.';}
 };
}
function journal(pg){return pageHead(pg)+`<section class="wrap section-top">${rssPanel()}<div class="filter-bar"><div id="filters"><label>Writing <select id="group"><option value="">${esc(t('allFilter'))}</option><option value="@saved">Bookmarks</option>${[...new Set(articles.map(a=>a.category))].filter(Boolean).map(c=>`<option>${esc(c)}</option>`).join('')}</select></label></div><input id="search" type="search" aria-label="${esc(t('searchArticles'))}" placeholder="${esc(t('searchArticles'))}"></div><div class="articles-grid" id="article-results">${articles.map(articleCard).join('')||`<div class="empty-state">${esc(t('emptyArticles'))}</div>`}</div></section>${cta()}`;}
async function articleDetail(slug){const [a,comments]=await Promise.all([api('articles/'+slug),api('articles/'+slug+'/comments')]);const body=articleBodyForReading(a);return {a,html:`<section class="article-heading wrap"><a class="text-link" href="${href('articles')}" data-route>← ${esc(t('allArticles'))}</a><div class="meta detail-meta">${esc(a.category)} · ${date(a.published_at)} · ${Math.max(1,Math.ceil(body.split(/\s+/).length/200))} ${esc(t('readingUnit'))}</div><h1>${esc(a.title)}</h1><p class="lead">${esc(a.excerpt)}</p><div class="byline"><span class="avatar">${esc(content.profile.shortName.slice(0,1))}</span><strong>${esc(content.profile.name)}</strong></div></section>${a.cover?`<div class="wrap"><img class="article-hero" src="${esc(a.cover)}" alt="${esc(a.title)}"></div>`:''}<div class="reading-layout wrap"><aside class="article-aside"><button id="share-article" class="button primary">Share article ↗</button><button id="copy-link" class="button secondary">Copy link</button><button id="save-note" class="button secondary">Save article</button><nav id="toc" aria-label="Contents"></nav>${tags(a.tags)}</aside><article class="prose article-prose">${markdown(body)}</article></div><section class="article-connect wrap"><div><span class="eyebrow">ARTICLE UPDATES</span><h2>Follow new writing</h2><p>Choose your RSS reader or get new articles by email.</p></div><div class="article-connect-actions">${rssPanel(true)}</div></section><section class="conversation wrap"><h2>${esc(t('commentsHeading'))}</h2><div class="comment-list">${comments.map(c=>`<article class="comment"><div class="comment-meta"><strong>${esc(c.name)}</strong><time>${date(c.created)}</time></div><p class="lines">${esc(c.body)}</p>${c.reply?`<div class="author-reply"><span class="eyebrow">${esc(t('authorReply'))} · ${esc(content.profile.shortName)}</span><p class="lines">${esc(c.reply)}</p></div>`:''}</article>`).join('')||`<p>${esc(t('commentsEmpty'))}</p>`}</div>${content.site.comments&&a.comments?`<form id="comment-form"><div class="form-grid"><label>${esc(t('commentName'))}<input name="name" maxlength="100" autocomplete="name" required></label><label>${esc(t('commentEmail'))}<input name="email" type="email" autocomplete="email" maxlength="254" required></label></div><label>${esc(t('commentBody'))}<textarea name="body" minlength="3" maxlength="5000" rows="4" required></textarea></label><div class="trap" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div><p class="helper">${esc(t('commentPrivacy'))}</p><button class="button primary">${esc(t('commentSubmit'))}</button><p class="form-status" role="status"></p></form>`:`<p>${esc(t('commentsClosed'))}</p>`}</section>`};}
function maintenancePage(){const s=content.site,p=content.profile,logo=(s.logo&&safeURL(s.logo))?s.logo:'/brand/SR_Rejvi_logo.png';return `<section class="maintenance-screen"><div class="maintenance-card"><img src="${esc(logo)}" alt="SR_Rejvi" class="maintenance-logo"><span class="eyebrow">TEMPORARY MAINTENANCE</span><h1>${esc(s.maintenanceTitle||'We’re making something better.')}</h1><p>${esc(s.maintenanceMessage||'Please check back soon.')}</p><div class="maintenance-pulse"><i></i><span>Update in progress</span></div><small>${esc(s.maintenanceNote||('Thanks for your patience — '+p.name))}</small></div></section>`;}
function notFound(){return `<section class="wrap page-head"><h1>${esc(t('notFoundTitle'))}</h1><p>${esc(t('notFoundText'))}</p><a class="button primary" href="/" data-route>${esc(t('backHome'))}</a></section>`;}
import {articleBodyForReading} from './editorial.js';
import {plate,seal} from './engravings.js';
import {available,editions,forReaders,ownerEnglish,ownerBengali,ownerText,ownerLabel} from './catalog.js';
import {mountTools,githubPage} from './tools.js?v=29';
import {mountCase,casePage,comparisonPage,skillsPage} from './cases.js';
import {mountAcademic,academicPage} from './academic.js';

const preview=new URLSearchParams(location.search).get('studio-preview')==='1';
let previewTheme='auto';

const SVG=(d,w=20)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const arrow=SVG('M4 12h16m-7-7 7 7-7 7',19);
const northeast=SVG('M5 19 19 5M6 5h13v13',17);
function pageLink(key,caption,cls=''){
 const pg=content.pages.find(p=>p.id===key);
 if(!pg&&!available(content,key))return '';
 if(key==='software'&&!content.software?.some(x=>x.published))return '';
 const path='/'+(pg?.slug??key);
 return `<a class="${cls}" data-route href="${esc(path)}" ${path===location.pathname?'aria-current="page"':''}>${esc(caption||pg?.label||editions[key])}${cls.includes('go')?arrow:''}</a>`;
}
const quick=(attr,title,svg)=>`<button type="button" class="quick" ${attr} aria-label="${title}" title="${title}">${SVG(svg)}</button>`;
function syncThemeColor(){
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.content=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
function frame(cleanup){
 const {profile:p,site:s,pages}=content;
 const doc=document.documentElement;
 doc.dataset.uiStyle=s.uiStyle==='neumorphism'?'neumorphism':'classic';
 for(const k of ['theme','font','accent','corners'])doc.dataset[k]=s[k];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function syncMotion(){
   const on=Boolean(s.motionEnabled&&s.animations&&localStorage.getItem('rejvi-motion')!=='off'&&!reduced.matches);
   doc.dataset.motion=String(on);
   const button=$('#motion-toggle');
   if(button){button.hidden=reduced.matches;button.textContent=on?'Pause motion':'Resume motion';}
   if(!on)document.dispatchEvent(new Event('rejvi-motion-stop'));
 }
 syncMotion();
 const lang=s.translate&&!preview?`<label>Language <select id="translation-language" translate="no">${languages.map(([k,v])=>`<option value="${k}" ${k===selectedLanguage?'selected':''}>${v}</option>`).join('')}</select></label>`:'';

 const secondary=pages.filter(x=>!['home','work','research','about','contact','resume','articles'].includes(x.id));
 const pagesFor=keys=>keys.map(key=>pageLink(key)).join('');
 const sections=()=>`<div><strong>Portfolio</strong>${pagesFor(['home','work'])}${labLink('Lab')}${pageLink('research')}${pageLink('articles','Writing')}${pagesFor(['about','resume','contact'])}</div>
 <div><strong>Profile</strong>${pagesFor(['education','experience','achievements','skills','github','software'])}</div>
 <div><strong>More</strong>${secondary.map(pg=>pageLink(pg.id)).join('')}
 ${s.motionEnabled&&s.animations?'<button type="button" id="motion-toggle"></button>':''}
 ${lang}<a data-route href="/privacy">Privacy</a></div>`;
 const updates=secondary.find(x=>x.slug==='email-updates');
 const footerLinks=`<div><strong>Portfolio</strong>${pagesFor(['work','about','resume'])}</div>
 <div><strong>Explore</strong>${pageLink('research')}${labLink('Lab')}${pageLink('articles','Writing')}</div>
 <div><strong>Connect</strong>${pageLink('contact')}${updates?pageLink(updates.id):''}${visible('articles')?`<a data-route href="${esc(href('articles'))}#rss">RSS feed</a>`:''}</div>`;
 $('#header').innerHTML=`${preview?'<div class="proof">Studio preview · Forms and analytics are off</div>':''}
 <div class="mast wrap">
 <a href="/" class="identity" data-route aria-label="${esc(p.name)} home"><img src="${esc(s.logo||'/brand/SR_Rejvi_logo.png')}" alt="${esc(s.brand)}"></a>
 <nav aria-label="Main">${pageLink('work')}${labLink()}${pageLink('research')}${pageLink('articles','Writing')}${pageLink('about')}${pageLink('resume')}</nav>
 <div class="controls">${labLink('Lab','lab-nav mobile-lab')}
 ${quick('data-command','Search (Ctrl + K)','M16 16l5 5M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0')}
 ${s.visitorTheme?quick('id="theme-tool"','Toggle theme','M21 14A9.2 9.2 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z'):''}
 ${pageLink('contact','','mast-contact')}
 ${quick('id="directory" aria-expanded="false" aria-controls="directory-panel"','Menu','M3 7h18M3 12h18M3 17h18')}</div></div>
 <div class="directory-shade" aria-hidden="true"></div>
 <nav id="directory-panel" class="index-panel" aria-label="All pages" hidden><div class="directory-tabs wrap" role="tablist" aria-label="Menu groups"></div><div class="wrap links-grid">${sections()}</div></nav>`;
 $('#footer').innerHTML=`<div class="wrap"><div class="colophon"><div><a href="/" data-route class="endname">${esc(p.name)}</a><p>${esc(p.location)}</p>
 ${external(p.github,'GitHub')} ${external(p.linkedin,'LinkedIn')}</div>
 <div class="links-grid">${footerLinks}</div></div>
 <div class="footnote"><span>© ${new Date().getFullYear()} ${esc(p.name)}</span> ${s.footer?`<span>${esc(s.footer)}</span>`:''}<a href="/privacy" data-route>Privacy</a><a href="#header" id="return-top">Back to top ↑</a></div></div>`;
 const controller=new AbortController(),signal=controller.signal;
 cleanup.push(()=>controller.abort());
 const menu=$('#directory'),panel=$('#directory-panel');
 const compact=matchMedia('(max-width:965px)');
 const groups=[...panel.querySelector('.links-grid').children];
 const bar=panel.querySelector('.directory-tabs');
 const tabs=groups.map((group,i)=>{
   const b=document.createElement('button');
   b.type='button';b.setAttribute('role','tab');b.id='directory-tab-'+i;
   b.textContent=group.querySelector('strong').textContent;
   group.id='directory-section-'+i;
   b.setAttribute('aria-controls',group.id);
   b.onclick=()=>chooseGroup(i);
   bar.append(b);
   return b;
 });
 function chooseGroup(index){
   groups.forEach((group,i)=>{
     const selected=index===i;
     if(compact.matches){
       group.setAttribute('role','tabpanel');
       group.setAttribute('aria-labelledby',tabs[i].id);
     }else{
       group.removeAttribute('role');
       group.removeAttribute('aria-labelledby');
     }
     group.hidden=compact.matches&&!selected;
     tabs[i].tabIndex=selected?0:-1;
     tabs[i].setAttribute('aria-selected',String(selected));
   });
   panel.scrollTop=0;
 }
 bar.onkeydown=e=>{
   const i=tabs.indexOf(e.target);
   const next={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
   if(i<0||!Number.isInteger(next))return;
   e.preventDefault();chooseGroup(next);tabs[next].focus({preventScroll:true});
 };
 menu.insertAdjacentHTML('beforeend',SVG('M5 5l14 14M19 5 5 19',22));
 function toggle(open){
   menu.setAttribute('aria-expanded',String(open));
   menu.setAttribute('aria-label',open?'Close menu':'Menu');
   menu.title=open?'Close menu':'Menu';
   panel.hidden=!open;
   doc.classList.toggle('menu-open',open&&compact.matches);
   if(open)chooseGroup(0);
 }
 menu.onclick=()=>toggle(panel.hidden);
 compact.addEventListener('change',()=>{if(!panel.hidden){toggle(false);menu.focus({preventScroll:true});}},{signal});
 cleanup.push(()=>doc.classList.remove('menu-open'));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){toggle(false);menu.focus({preventScroll:true});}},{signal});
 document.addEventListener('click',e=>{
   if(panel.hidden||menu.contains(e.target)||bar.contains(e.target))return;
   if(!panel.contains(e.target)||e.target.closest('button,a'))toggle(false);
 },{signal});
 document.addEventListener('focusin',e=>{
   if(!panel.hidden&&!menu.contains(e.target)&&!panel.contains(e.target))toggle(false);
 },{signal});

 $('#return-top').onclick=e=>{e.preventDefault();scrollTo(0,0);$('.identity').focus();};
 syncMotion();
 reduced.addEventListener('change',syncMotion,{signal});
 if($('#motion-toggle'))$('#motion-toggle').onclick=()=>{
   localStorage.setItem('rejvi-motion',allowsMotion()?'off':'on');syncMotion();menu.focus();
 };
 if(lang)$('#translation-language').onchange=e=>translatePage(e.target.value);
 if(!s.visitorTheme){delete doc.dataset.visitorTheme;syncThemeColor();}
 if(s.visitorTheme){
   applyVisitorTheme();
   const button=$('#theme-tool');
   function styleButton(){
     syncThemeColor();
     const dark=getComputedStyle(doc).colorScheme==='dark';
     button.innerHTML=dark?SVG('M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0'):SVG('M21 14A9.2 9.2 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z');
     button.title=dark?'Light mode':'Dark mode';button.setAttribute('aria-label',button.title);
   }
   styleButton();button.onclick=()=>{applyVisitorTheme(getComputedStyle(doc).colorScheme==='dark'?'light':'dark');styleButton();};
 }
 if(!preview){mountSpecialEvent();}
}
function pageHead(pg){
 return `<header class="page-head wrap"><span class="eyebrow">${esc(pg.label)}</span><h1>${esc(pg.title||pg.label)}</h1><p>${esc(pg.subtitle)}</p></header>`;
}
function projectCard(p,i){
 const art=safeURL(p.image)?`<img src="${esc(p.image)}" alt="" loading="lazy">`:plate(p);
 return `<article class="print-item"><a data-route href="/projects/${esc(p.id)}"><div class="plate paper-${i%3}">${art}</div>
 <div class="folio-meta">${esc(p.category)}<span>${esc(p.date)}</span></div>
 <h3>${esc(p.title)}${northeast}</h3><p>${esc(p.description)}</p></a></article>`;
}
function head(text,key,label,eyebrow){
 const heading=`<h2>${esc(text)}</h2>`;
 return `<header class="section-title">${eyebrow?`<div><span class="eyebrow">${esc(eyebrow)}</span>${heading}</div>`:heading}${key?pageLink(key,label,'go'):''}</header>`;
}

// Typography, orbit and the photograph share a single motion preference.
const allowsMotion=()=>document.documentElement.dataset.motion==='true'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
const labAvailable=()=>content.site.demosEnabled!==false&&content.sections.some(x=>x.visible&&x.id==='projects')&&visible('work');
const labIcon=`<svg width="21" height="20" viewBox="0 0 26 22" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M1 11h5l3-8 5 16 3-8h8"/><circle cx="22" cy="11" r="2.5" fill="currentColor" stroke="none"/></svg>`;
function labLink(what='Lab',cls='lab-nav'){
 return labAvailable()?`<a href="/#lab" data-route class="${cls}">${labIcon}${esc(what)}</a>`:'';
}
function orbitMark(){
 const ticks=Array.from({length:96},(_,i)=>`<path d="M250 25v${i%8?4:11}" transform="rotate(${i*3.75} 250 250)" opacity="${i%8?.33:.8}"/>`).join('');
 const bodies=[[86,112],[436,367],[223,35]];
 return `<svg class="ephemeris" viewBox="0 0 500 500" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true">
  <circle cx="250" cy="250" r="236" opacity=".4"/><circle cx="250" cy="250" r="208" opacity=".75"/>
  <g stroke-dasharray="2 4" opacity=".4"><path d="M250 5V495M5 250h490"/><ellipse cx="250" cy="250" rx="284" ry="144" transform="rotate(-29 250 250)"/></g>
  <g class="tick-ring">${ticks}</g>
  <path d="M250 5v18m-4-12h8M250 477v18m-4-6h8M6 250h17m454 0h17"/>
  <g class="planets">${bodies.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i?6:10}" fill="var(--bg)"/><circle cx="${x}" cy="${y}" r="${i?3:6}" stroke="none" fill="${i===1?'var(--accent)':'var(--signal)'}"/>`).join('')}</g>
 </svg>`;
}
function intro(){
 const p=content.profile,s=content.site;
 const words=p.name.trim().split(/\s+/),last=words.pop();
 return `<section class="wrap opening">
  <div class="lead-copy">
   <div class="overline">${SVG('M2 12h5l3-8 4 16 3-8h5',25)}${esc(t('heroEyebrow'))}</div>
   <h1 translate="no"><span>${esc(words.join(' '))}</span> <em>${esc(last)}<span>.</span>
    <svg class="flourish" viewBox="0 0 240 22" fill="none" aria-hidden="true"><path d="M4 19Q77 1 225 6C254 8 175 10 77 20" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" pathLength="1"/></svg></em>
   </h1>
   ${p.headline?`<p class="hero-headline">${esc(p.headline)}</p>`:''}
   ${p.intro?`<p class="hero-intro">${esc(p.intro)}</p>`:''}
   <div class="lead-actions">
    ${pageLink('work',t('primaryCta'),'go button primary')}
    ${pageLink('about',t('secondaryCta'),'go quiet-link')}

   </div>
   <div class="honours">${p.recognition&&available(content,"achievements")?`<a data-route href="/achievements">${SVG('M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3v2a5 5 0 0 0 4 5M17 5h4v2a5 5 0 0 1-4 5M12 14v6m-5 1h10',16)}
   ${esc(p.recognition)} ${esc(p.awardYears)}</a>`:''}${s.availabilityEnabled&&p.availability?`<span title="${esc(p.availability)}">${esc(p.availability)}</span>`:''}</div>
  </div>
  <figure class="atlas">
   <div class="instrument">
    ${orbitMark()}
    <div class="face-disk">
     ${p.photo?`<img fetchpriority="high" class="face-image" alt="${esc(p.name)}" src="${esc(p.photo)}">`:plate(content.projects[0]||{})}
    </div>
    <span class="atlas-axis" translate="no" aria-hidden="true">+</span>
    <span class="atlas-axis bottom" translate="no" aria-hidden="true">+</span>
   </div>
   <figcaption><span>${SVG('M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',15)}${esc(p.location)}</span></figcaption>
  </figure>
 </section>`;
}
function studyDesk(){
 const school=available(content,'education')?content.education?.[0]:null,studies=available(content,'research')?(content.manuscripts||[]).filter(x=>x.published).slice(0,2):[];
 if(!school&&!studies.length)return '';
 return `<section class="wrap notebook chapter">
  <div class="study-left"><div class="overline">${school?"Education":"Background"}</div>
  ${school?`<h2>${esc(school.title)}</h2><p>${esc(school.institution)}</p><p class="study-detail">${esc(school.detail)}</p>`:''}
  <div class="related-links">${pageLink('education','Education')}${pageLink('achievements','Awards')}${pageLink('experience','Experience')}${pageLink('resume','Résumé')}</div></div>
  <div class="study-right">${studies.length?`<div class="overline">Research notebook</div>
   ${studies.map(x=>`<a class="research-entry" data-route href="/research#study-${esc(x.id)}"><span>${esc([x.category,x.status].filter(Boolean).join(' · '))}</span><h3>${esc(x.title)}${northeast}</h3></a>`).join('')}`:
   `<div class="overline">Practice</div>${pageLink('skills','Explore skills by project','go')} ${pageLink('research','Research','go')}`}</div>
 </section>`;
}

function services(){
 return content.services.length?`<section class="wrap chapter brief-services">${head(t('servicesHeading'),null,null,t('servicesEyebrow'))}<div class="tript">${content.services.map(x=>`<div><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p></div>`).join('')}</div></section>`:'';
}
function cta(){
 return visible('contact')?`<section class="wrap close-page"><div><h2>${esc(t('ctaHeading'))}</h2><p>${esc(t('ctaText'))}</p></div>${pageLink('contact',t('ctaButton'),'go')}</section>`:'';
}
function home(){
 const p=content.profile,cs=content.projects.filter(x=>x.featured).slice(0,3);
 const blocks={
 hero:intro,
 projects:()=>cs.length?`<section class="wrap chapter">${head(t('workHeading'),'work',t('allProjects'),t('workEyebrow'))}<div class="prints">${cs.map(projectCard).join('')}</div></section>`:'',
 skills:()=>content.site.skillsEnabled?`<section class="wrap chapter split">${head(t('skillsHeading'),'skills','Skills by project',t('skillsEyebrow'))}<div>${content.skills.map(x=>`<div class="pair"><strong>${esc(x.title)}</strong><p>${esc(x.items)}</p></div>`).join('')}
 ${pageLink('github','Public GitHub activity','go')}</div></section>`:'',
 about:()=>visible('about')?`<section class="wrap chapter split brief-profile">${head(t('aboutHeading'),'about',t('aboutLink'),t('aboutEyebrow'))}<div><p class="personal">${esc(p.about)}</p></div></section>`:'',
 services,
 articles:()=>articles.length?`<section class="wrap chapter">${head(t('articlesHeading'),'articles',t('allArticles'),t('articlesEyebrow'))}${articles.slice(0,3).map(a=>`<a class="journal-line" href="/articles/${esc(a.slug)}" data-route><time>${date(a.published_at)}</time><h3>${esc(a.title)}</h3>${northeast}</a>`).join('')}</section>`:'',
 testimonials:()=>content.testimonials.length?`<section class="wrap chapter">${head(t('testimonialsHeading'))}${content.testimonials.map(x=>`<blockquote>${esc(x.description)}<cite>${esc(x.title)} · ${esc(x.institution)}</cite></blockquote>`).join('')}</section>`:'',
 cta};
 return content.sections.filter(x=>x.visible).map(x=>{
   const markup=blocks[x.id]?.()||'';
   if(x.id==='projects')return markup+(labAvailable()?engineeringLab():'')+studyDesk();
   return markup;
 }).join('');
}
// Group existing subjects for filtering, preserving custom and future category labels.
const projectGroups=new Map([
 ['Peer-to-peer web','Networks & communication'],['Offline networking','Networks & communication'],['Messaging','Networks & communication'],
 ['Cross-platform apps','Apps & utilities'],['File management','Apps & utilities'],['Developer tools','Apps & utilities'],
 ['Transaction systems','Web & data'],['Final-year project','Web & data'],['Web development','Web & data'],
 ['Automation','AI & automation'],['Conversational interfaces','AI & automation']
]);
const projectGroup=p=>projectGroups.get(p.category)||p.category;
function work(pg){
 return pageHead(pg)+`<section class="wrap"><nav class="related-links">${['compare','skills','github','software'].map(k=>pageLink(k)).join('')}</nav>
 <div class="filter-bar"><div id="filters"><label>Category <select id="group"><option value="">${esc(t('allFilter'))}</option>${[...new Set(content.projects.map(projectGroup))].filter(Boolean).map(c=>`<option>${esc(c)}</option>`).join('')}</select></label></div>
 <input type="search" id="search" aria-label="${esc(t('searchProjects'))}" placeholder="${esc(t('searchProjects'))}"></div>
 <div class="prints" id="project-results">${content.projects.map(projectCard).join('')||esc(t('emptyProjects'))}</div></section>`+cta();
}

function bookmarks(){
 try{return new Set(JSON.parse(localStorage.getItem('rejvi-articles')||'[]'));}catch{return new Set();}
}
function reading(a,cleanup){
 const toggle=$('#save-note'),list=bookmarks();
 const update=()=>{toggle.textContent=list.has(a.slug)?'Remove bookmark':'Bookmark';toggle.setAttribute('aria-pressed',String(list.has(a.slug)));};
 update();toggle.onclick=()=>{
   if(preview)return;
   list.has(a.slug)?list.delete(a.slug):list.add(a.slug);
   localStorage.setItem('rejvi-articles',JSON.stringify([...list]));update();
 };
 const prose=$('.article-prose');
 const toc=$('#toc');
 prose.querySelectorAll('h2,h3').forEach((el,i)=>{
    el.id='section-'+(i+1);
    const link=document.createElement('a');
    link.href='#'+el.id;link.textContent=el.textContent;toc.append(link);
 });
 for(const code of prose.querySelectorAll('pre code')){
   const text=code.textContent;
   code.innerHTML=esc(text).replace(/\b(const|let|function|class|import|from|var|select|where|export|return|if|else|for|while|async|await|def|try|catch|true|false|null)\b/gi,'<strong>$1</strong>');
 }
 const progress=document.createElement('progress');progress.className='read-progress';progress.max=1;progress.setAttribute('aria-label','Reading progress');
 $('#header').append(progress);
 function sync(){const rect=prose.getBoundingClientRect();progress.value=Math.min(1,Math.max(0,(innerHeight-rect.top)/rect.height));}
 sync();addEventListener('scroll',sync,{passive:true});cleanup.push(()=>removeEventListener('scroll',sync));
 const related=articles.filter(x=>x.slug!==a.slug&&x.category===a.category).slice(0,3);
 if(related.length)$('#main').insertAdjacentHTML('beforeend',`<section class="wrap chapter">${head('Related writing','articles','All articles')}<div class="articles-grid">${related.map(articleCard).join('')}</div></section>`);
}
function track(cleanup,article,project){
 if(preview||content.site.analyticsEnabled===false||navigator.doNotTrack==='1'||navigator.globalPrivacyControl)return;
 const path=location.pathname;
 const send=(type,seconds)=>fetch('/api/metrics',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
    body:JSON.stringify({path,type,seconds,referrer:document.referrer?new URL(document.referrer).origin:''})}).catch(()=>{});
 if(!sessionStorage.getItem('rejvi-visit-recorded')){
   sessionStorage.setItem('rejvi-visit-recorded','1');
   api('visit','POST',{}).catch(()=>sessionStorage.removeItem('rejvi-visit-recorded'));
 }
 send('page');if(article)send('article');if(project)send('project');
 let start=document.hidden?0:Date.now();
 function stop(){if(start){const seconds=Math.floor((Date.now()-start)/1000);start=0;if(seconds>0)send('engagement',Math.min(1800,seconds));}}
 function change(){if(document.hidden)stop();else start=Date.now();}
 function clicked(e){if(e.target.closest('[data-download],a[download],a[href$=".pdf"]'))send('download');}
 document.addEventListener('visibilitychange',change);window.addEventListener('pagehide',stop);document.addEventListener('click',clicked);
 cleanup.push(()=>{stop();document.removeEventListener('visibilitychange',change);window.removeEventListener('pagehide',stop);document.removeEventListener('click',clicked);});
}
async function render(){
 const id=++requestId;routeCleanup();routeCleanup=()=>{};
 const path=location.pathname,pg=content.pages.find(p=>'/'+p.slug===path),key=path.slice(1);
 let html='',article=null,project=null;
 const main=$('#main');
 try{
   if(content.site.maintenance)html=maintenancePage();
   else if(pg){
     const builtins={home,about,work,articles:journal,resume:()=>academicPage(path,content),contact:()=>academicPage(path,content)};
     html=Object.hasOwn(builtins,pg.id)?builtins[pg.id](pg):pageHead(pg)+`<section class="wrap custom-page section-top">${pg.image?`<img class="project-hero" src="${esc(pg.image)}" alt="${esc(pg.title)}">`:''}<div class="prose">${markdown(pg.body)}</div></section>`;
   if(pg.slug==='email-updates')html+='<section class="wrap section-top"><p>'+external('https://feedrabbit.com/subscriptions/new?url=https%3A%2F%2Fsrrejvi.com%2Ffeed.xml','Subscribe with Feedrabbit','button primary')+'</p></section>';}else if(path==='/privacy')html=`<section class="wrap page-head"><h1>${esc(t('privacyTitle'))}</h1><div class="prose">${markdown(t('privacyText'))}<p>Bookmarks, display preferences and recent projects are stored in your browser. The site may count visits, referrals, popular pages and reading time. It respects Do Not Track and Global Privacy Control. Translation sends visible text to a translation service when you choose a language. </p><h2>Article updates</h2><p>Anyone can read the public RSS feed. The email subscription link opens Feedrabbit with the public feed address. You choose whether to provide an email address there and manage your subscription with Feedrabbit. Addresses previously saved for announcements stay private. They are not transferred to Feedrabbit.</p><h2>Pixel, the portfolio assistant</h2><p>Pixel answers questions about published work and studies. The online chat is for adults (18+) exploring this portfolio professionally. Sending a question asks this site to process it. Leave out private, personal or confidential information.</p><p>This site matches your question to published material. Eligible answers use Google’s generative AI service to explain selected public excerpts. Google may use inputs and replies for product improvement and human review. The site does not forward your raw question, IP address or chat history to that service. It uses a local country lookup to check availability. When online generation is unavailable, Pixel can show information directly from the portfolio.</p><p>Conversation history stays in the current tab. Clear the chat or reload to forget it. The server uses temporary request counters and does not keep chat transcripts. Check important details against the linked pages.</p><p>Voice input starts only when requested. Your browser may process audio with its speech provider. Check the transcript before you submit it.</p></div></section>`;
   else if(available(content,key)){
     if(key==='github')html=githubPage(content);
     else if(key==='compare')html=comparisonPage(content);
     else if(key==='skills')html=skillsPage(content);
     else html=academicPage(path,content);
   }else if(path.startsWith('/projects/')&&visible('work')){
     project=content.projects.find(x=>'/projects/'+x.id===path);
     if(project)html=casePage(project,content);
   }else if(/^\/articles\/[a-z0-9-]+$/.test(path)&&visible('articles')){
     const result=await articleDetail(path.split('/')[2]);article=result.a;html=result.html;
   }
 }catch(e){html=`<section class="wrap page-head"><h1>${esc(t('notFoundTitle'))}</h1><p>${esc(e.message)}</p>${pageLink('articles')}</section>`;}
 if(id!==requestId)return;
 const cleanup=[];
 routeCleanup=()=>cleanup.forEach(fn=>fn());
 main.innerHTML=html||notFound();
 const name=content.profile.name,title=article?.title||project?.title||pg?.label||editions[key]||main.querySelector('h1')?.textContent;
 document.title=sourceTitle=path==='/'?name+' — '+content.site.title:title+' — '+name;
 if(content.site.maintenance){
   const {theme,accent,visitorTheme}=content.site;
   const root=document.documentElement;
   root.dataset.theme=theme;root.dataset.accent=accent;
   root.dataset.uiStyle=content.site.uiStyle==='neumorphism'?'neumorphism':'classic';
   if(!visitorTheme)delete root.dataset.visitorTheme;
   syncThemeColor();
   $('#header').replaceChildren();$('#footer').replaceChildren();
   if(!preview&&selectedLanguage==='bn'){
     syncName('bn');
     const note=main.querySelector('.maintenance-card small');
     if(note)note.textContent=ownerLabel(note.textContent,'bn')??ownerText(note.textContent,'bn');
   }
   return;
 }
 frame(cleanup);mountTools(content,articles,cleanup);
 const launch=()=>{
   if(id!==requestId)return;
   const opening=main.querySelector('.opening');
   if(opening){opening.classList.add('ready-motion');}
 };
 if(document.documentElement.classList.contains('introduced'))launch();else firstLaunch=launch;
 if(project&&labAvailable()){
   const experiment=experiments.find(x=>x.project===project.id);
   if(experiment)main.querySelector('.cs-lead .cs-links')?.insertAdjacentHTML('beforeend',`<a class="cs-link" data-route href="/#lab-${experiment.id}">${labIcon} Try ${esc(experiment.title.toLowerCase())}</a>`);
 }
 mountExhibits(main,project,key,cleanup);
 mountLab(main,cleanup);
 const updateMotion=observeMotion(main,cleanup);
 updateMotion();
 if(project||['compare','skills'].includes(key))mountCase(main,content,cleanup);
 if(main.querySelector('[data-ac-page]'))mountAcademic(main,content,cleanup,syncResumeName);
 track(cleanup,article,project);
 if(allowsMotion()&&pg?.id!=='home'&&main.animate)main.animate([{opacity:.6,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:230});
 if(pg?.id==='work'||pg?.id==='articles'){
   let filter='';const search=$('#search'),projects=pg.id==='work',list=projects?content.projects:articles;
   const update=()=>{
     const q=search.value.toLowerCase();
     const filtered=list.filter(x=>(filter==='@saved'?bookmarks().has(x.slug):(!filter||(projects?projectGroup(x):x.category)===filter))&&[x.title,x.category,x.description,x.excerpt,x.stack,x.tags].join(' ').toLowerCase().includes(q));
     $(projects?'#project-results':'#article-results').innerHTML=filtered.map(projects?projectCard:articleCard).join('')||`<div class="empty-state">${filter==='@saved'?'No matching bookmarks on this device.':esc(t('noResults'))}</div>`;
     updateMotion();
   };
   $('#group').onchange=e=>{filter=e.target.value;update();};
   search.oninput=update;
 }
 if(preview){
   main.querySelectorAll('form, #reactions').forEach(el=>{el.inert=true;});
 }

function form(selector,path,success){const f=$(selector);if(!f||preview)return;f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button'),status=f.querySelector('.form-status');b.disabled=true;status.textContent='…';try{await api(path,'POST',Object.fromEntries(new FormData(f)));f.reset();status.textContent=success;}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};}
if($('#rss'))bindRSS($('#rss'));
form('#contact-form','contact',t('contactSuccess'));if(article){reading(article,cleanup);form('#comment-form','articles/'+article.slug+'/comments',t('commentSuccess'));const copy=async()=>{try{await navigator.clipboard.writeText(location.href);toast(t('linkCopied'));}catch{toast(location.href);}};$('#copy-link').onclick=copy;$('#share-article').onclick=async()=>{if(navigator.share){try{await navigator.share({title:article.title,text:article.excerpt,url:location.href});return;}catch(e){if(e.name==='AbortError')return;}}await copy();};}
 if(!preview&&content.site.translate&&selectedLanguage!=='en')setTimeout(()=>{if(id===requestId)translatePage(selectedLanguage,{quiet:true});},0);
 if(location.hash)scrollToSection();
}
async function navigate(path){
 const url=new URL(path,location.href);
 if(url.origin!==location.origin)return;
 if(preview)url.searchParams.set('studio-preview','1');
 if(url.pathname===location.pathname&&url.hash==='#lab'&&$('#lab')){
   if(!location.hash.startsWith('#lab'))history.pushState({},'',url);
   $('#lab').focus({preventScroll:true});scrollToSection();return;
 }
 if(url.href!==location.href)history.pushState({},'',url);
 await render();$('#main').focus({preventScroll:true});if(!url.hash)scrollTo({top:0,behavior:'instant'});
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[data-route]');
 if(!a||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
 e.preventDefault();navigate(a.href);
});
addEventListener('popstate',()=>render());
addEventListener('hashchange',()=>{if(location.hash==='#rss')scrollToSection();});
if(!preview&&'serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
// Only the four public appearance choices go in the URL. Keep the draft in memory.
function previewStyles(site){
 const current=document.querySelector('link[rel="stylesheet"][href^="/theme.css"]');
 const link=document.createElement('link');
 link.rel='stylesheet';
 const params=new URLSearchParams({'studio-preview':'1'});
 for(const key of ['theme','accent','font','corners'])params.set(key,site[key]);
 return new Promise((resolve,reject)=>{
   link.onload=()=>{current.remove();resolve();};
   link.onerror=()=>reject(Error('Could not load the preview theme. Please reload.'));
   link.href='/theme.css?'+params;
   current.after(link);
 }).finally(()=>{link.onload=link.onerror=null;});
}
async function draft(){
 if(!window.opener||window.opener.closed)throw Error('Open this preview from the signed-in studio.');
 const {port1,port2}=new MessageChannel();
 let timer;
 try{
   const message=new Promise((resolve,reject)=>{
     port1.onmessage=({data})=>{
       if(data?.type==='studio:preview')resolve(data.content);
       else reject(Error('Return to the studio to preview again.'));
     };
     window.opener.postMessage({type:'studio:ready'},location.origin,[port2]);
   });
   const timeout=new Promise((_,reject)=>{
     timer=setTimeout(()=>reject(Error('Return to the studio to preview again.')),15000);
   });
   const [,data]=await Promise.race([Promise.all([api('admin/session'),message]),timeout]);
   const visible=forReaders(data);
   await Promise.race([previewStyles(visible.site),timeout]);
   return visible;
 }finally{clearTimeout(timer);port1.close();}
}
// An illustrative relay graph. Breadth-first search chooses a shortest route
// through the enabled relays. The hop budget is independent of the route.
function meshPane(){
 return `<div class="relay">
 <div class="relay-plot">
  <div class="relay-hd"><span><i></i> Bluetooth relay</span><span id="relay-count"></span></div>
  <div class="relay-map">
   <svg viewBox="0 0 620 294" aria-hidden="true" class="relay-lines">
    <g class="radio-waves" fill="none" stroke="currentColor" opacity=".2">${[34,54,74,94].map(r=>`<circle cx="58" cy="143" r="${r}"/><circle cx="562" cy="143" r="${r}"/>`).join('')}</g>
    <g class="relay-links"></g>
    <g id="relay-datum" fill="none" visibility="hidden">
     <circle r="15" fill="#86c1ff" opacity=".28"/><circle r="7" fill="#86c1ff" stroke="#14171d" stroke-width="2"/>
    </g>
   </svg>
   <div class="relay-points" translate="no"></div>
  </div>
  <div class="relay-key"><span>Path</span><span>Alternate</span><span>Offline</span></div>
 </div>
 <div class="relay-settings">
  <h3>Can the message get through?</h3>
  <p>Tap a relay from B to F to switch it off. Find a route from A to G within the hop limit.</p>
  <label for="relay-ttl">Hop limit <output id="relay-max" for="relay-ttl">4</output></label>
  <input id="relay-ttl" type="range" min="1" max="6" value="4" step="1">
  <div id="relay-status" role="status" aria-live="polite"></div>
  <div class="relay-actions"><button type="button" class="button primary" id="relay-run">Send packet</button><button type="button" class="relay-reset">Reset</button></div>
 </div></div>`;
}
function mountMesh(root,cleanup){
 const $=s=>root.querySelector(s);
 const points={A:[58,143],B:[215,63],C:[405,63],D:[162,224],E:[310,197],F:[458,224],G:[562,143]};
 const edges=['AB','BC','CG','AD','DE','EF','FG','BE','CE','BD','CF'];
 const off=new Set(),limit=$('#relay-ttl'),status=$('#relay-status'),packet=$('#relay-datum');
 const graph=$('.relay-points'),links=$('.relay-links');
 const entries=Object.keys(points);
 graph.innerHTML=entries.map(id=>{
    const locked=id==='A'||id==='G';
    return locked?`<span class="relay-node fixed" data-node="${id}">${id}<small>${id==='A'?'Source':'Target'}</small></span>`:
     `<button class="relay-node" type="button" data-node="${id}" aria-label="Relay ${id}" aria-pressed="true">${id}</button>`;
 }).join('');
 for(const node of graph.children){
   const [x,y]=points[node.dataset.node];
   node.style.left=(x/620*100)+'%';node.style.top=(y/294*100)+'%';
 }
 function path(){
   const q=[['A']],seen=new Set('A');
   for(let i=0;i<q.length;i++){
     const route=q[i],last=route.at(-1);
     if(last==='G')return route;
     for(const edge of edges)if(edge.includes(last)){
       const other=edge.replace(last,'');
       if(!seen.has(other)&&!off.has(other)){seen.add(other);q.push([...route,other]);}
     }
   }
   return [];
 }
 let raf=0,route=[];
 const stop=()=>{cancelAnimationFrame(raf);packet.setAttribute('visibility','hidden');};
 cleanup.push(stop);
 function update(){
   stop();
   route=path();
   $('#relay-max').value=limit.value;
   $('#relay-count').textContent=(7-off.size)+' / 7 online';
   const segments=route.slice(1).map((id,i)=>[route[i],id].sort().join(''));
   links.innerHTML=edges.map(([a,b])=>{
     const idx=segments.indexOf(a+b);
     const cl=off.has(a)||off.has(b)?'down':idx<0?'spare':idx<+limit.value?'active':'spent';
     return `<path d="M${points[a]}L${points[b]}" class="${cl}" fill="none"/>`;
   }).join('');
   for(const item of graph.children){
     const id=item.dataset.node;
     if(!item.classList.contains('fixed'))item.setAttribute('aria-pressed',String(!off.has(id)));
     item.classList.toggle('in-path',route.slice(0,+limit.value+1).includes(id));
   }
   status.textContent=!route.length?'No route. Reconnect a relay.':route.length-1>+limit.value?'Needs '+(route.length-1)+' hops. The packet will stop at '+route[+limit.value]+'.':route.join(' → ')+'  ·  '+(route.length-1)+' hops';
   $('#relay-run').disabled=!route.length;
 }
 function sendPacket(){
   stop();if(!route.length)return;
   const steps=Math.min(route.length-1,+limit.value),arrived=steps===route.length-1;
   const report=()=>{status.textContent=arrived?'Delivered to G in '+steps+' hops.':'Hop limit reached at '+route[steps]+'.';};
   if(!allowsMotion()){report();return;}
   status.textContent='Sending from A…';
   const start=performance.now();
   packet.setAttribute('visibility','visible');
   function tick(now){
     const t=Math.max(0,(now-start)/570);
     if(t>=steps||!allowsMotion()){stop();report();return;}
     const i=Math.floor(t),r=t-i;
     const a=points[route[i]],b=points[route[i+1]];
     packet.setAttribute('transform',`translate(${a[0]+(b[0]-a[0])*r} ${a[1]+(b[1]-a[1])*r})`);
     raf=requestAnimationFrame(tick);
   }
   raf=requestAnimationFrame(tick);
 }
 graph.onclick=e=>{
   const node=e.target.closest('button[data-node]');
   if(!node)return;
   const id=node.dataset.node;
   if(off.has(id))off.delete(id);else off.add(id);
   update();
 };
 limit.oninput=update;
 $('.relay-reset').onclick=()=>{off.clear();limit.value='4';update();};
 $('#relay-run').onclick=sendPacket;
 update();
}

// A store-and-forward server waits for the full file before sending it on.
function transferPane() {
  function control(key, title, unit, min, max, value) {
    return `<div class="tx-control" data-tx="${key}">
      <div class="tx-caption"><label for="tx-${key}">${title}</label>
        <div class="tx-value"><input type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${value}" aria-label="${title} in ${unit}" autocomplete="off"><span translate="no">${unit}</span></div>
      </div>
      <input id="tx-${key}" type="range" min="${min}" max="${max}" step="1" value="${value}">
    </div>`;
  }
  function lane(key,label) {
    return `<div class="tx-lane tx-${key}">
      <span>${label}</span>
      <svg viewBox="0 0 500 14" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 7H500" stroke="#d5dce5" opacity=".23" stroke-width="1"/>
        <rect class="tx-whole" x="0" y="2" height="10" fill="currentColor" opacity=".28" />
        <rect class="tx-elapsed" x="0" y="2" height="10" fill="currentColor" />
        ${key==='cloud'?'<path class="tx-split" stroke="#14171d" stroke-width="3" d="M0 0V14"/>':''}
      </svg>
      <b class="tx-time" translate="no"></b></div>`;
  }
  return `<div class="tx-experiment"><div class="tx-layout">
    <div class="tx-plot">
      <div class="tx-top"><strong translate="no">Share &amp; Drop</strong><button class="tx-play" type="button" hidden>Replay</button></div>
      <svg class="tx-route" viewBox="-17 0 560 132" fill="none" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
        <g stroke="currentColor" stroke-width="1.6">
          <path d="M13 107V55Q13 50 18 50H84Q89 50 89 55V107M4 107H98L93 113H9Z"/>
          <rect x="18" y="55" width="66" height="46" rx="1"/>
          <path d="M41 65H55L62 72V91H41ZM55 65V72H62M46 78H57M46 83H53"/>
          <rect x="475" y="38" width="46" height="81" rx="6"/>
          <rect x="479" y="43" width="38" height="71" rx="3"/>
          <path d="M494 47H502M492 109H504"/>
          <path class="tx-check" d="M488 78L495 85 508 70" stroke-width="3" stroke="#86c1ff"/>
          <g stroke="#d7dfe9">
            <rect x="254" y="8" width="52" height="16" rx="2"/><rect x="254" y="28" width="52" height="16" rx="2"/>
            <path d="M260 16H269M260 36H269M290 16H291M297 16H298M290 36H291M297 36H298"/>
            <path d="M251 26H235M309 26H325M280 44V50M271 50H289"/>
          </g>
        </g>
        <g stroke-width="1.7" stroke="#d7dfe9" stroke-dasharray="4 5">
          <path class="tx-uplink" d="M95 64C147 19 171 26 235 26"/>
          <path class="tx-downlink" d="M325 26C389 26 413 19 469 64"/>
        </g>
        <path class="tx-peer" d="M95 86H469" stroke="#86c1ff" stroke-width="1.6"/>
        <path d="M461 81L469 86 461 91" stroke="#86c1ff" stroke-width="1.6"/>
        <path d="M227 21L235 26 227 31M466 55L469 64 460 62" stroke="#d7dfe9" stroke-width="1.6"/>
        <g class="tx-packet-p" fill="#86c1ff"><circle r="13" opacity=".18"/><circle r="5" stroke="#14171d" stroke-width="1.4"/></g>
        <g class="tx-packet-s" fill="#d7dfe9"><circle r="13" opacity=".18"/><circle r="5" stroke="#14171d" stroke-width="1.4"/></g>
      </svg>
      <div class="tx-times">${lane('direct','Direct P2P')}${lane('cloud','Via server')}</div>
      <div class="tx-result" role="status" aria-atomic="true"></div>
      <div class="tx-explain"></div>
    </div>
    <div class="tx-controls" role="group" aria-label="Transfer estimates">
      <div class="tx-top"><strong>Transfer settings</strong><button class="tx-reset" type="button">Reset</button></div>
      ${control('size','File size','MB',1,5000,100)}
      ${control('up','Sender upload','Mbps',1,500,40)}
      ${control('down','Receiver download','Mbps',1,500,80)}
      ${control('rtt','Round trip per link','ms',0,500,40)}
      <div class="tx-note">Seconds per link = MB × 8 ÷ Mbps + one round trip. Assumes constant speed and no retries.</div>
    </div>
  </div></div>`;
}
function mountTransfer(root,cleanup) {
  const wrap=root.querySelector('.tx-experiment');
  if(!wrap)return;
  const find=selector=>wrap.querySelector(selector);
  const ctrl=new AbortController(),options={signal:ctrl.signal};
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const noMotion=()=>media.matches||document.documentElement.dataset.motion==='false';
  const playback=find('.tx-play'),check=find('.tx-check');
  const packetP=find('.tx-packet-p'),packetS=find('.tx-packet-s');
  const [direct,upload,download]=['peer','uplink','downlink'].map(key=>{
    const path=find('.tx-'+key),length=path.getTotalLength();
    return (dot,fraction)=>{
      const point=path.getPointAtLength(Math.min(1,fraction)*length);
      dot.setAttribute('transform','translate('+point.x+' '+point.y+')');
    };
  });
  const clock=seconds=>{
    const ms=Math.max(1,Math.round(seconds*1000));
    if(ms<1000)return ms+' ms';
    const hundredths=Math.round(ms/10);
    if(hundredths<6000)return (hundredths/100).toFixed(2)+' s';
    const whole=Math.round(ms/1000);
    return (whole>=3600?Math.floor(whole/3600)+'h ':'')+Math.floor(whole%3600/60)+'m '+whole%60+'s';
  };
  const fields=[...wrap.querySelectorAll('.tx-control')].map(el=>({
    key:el.dataset.tx, range:el.querySelector('[type=range]'),
    number:el.querySelector('[type=number]'),unit:el.querySelector('.tx-value span').textContent
  }));
  const peers=find('.tx-direct .tx-elapsed'),cloud=find('.tx-cloud .tx-elapsed');
  let frame=0,progress=0,peerFraction,split,playing=false;
  function paint(fraction) {
    const f=Math.min(fraction,1);
    progress=f;
    direct(packetP,f/peerFraction);
    if(f<=split)upload(packetS,f/split);
    else download(packetS,(f-split)/(1-split));
    peers.setAttribute('width',500*Math.min(f,peerFraction));
    cloud.setAttribute('width',500*f);
    check.setAttribute('opacity',f>=peerFraction?'1':'0');
  }
  function stop() {
    playing=false;
    cancelAnimationFrame(frame);
    playback.textContent=progress===0||progress===1?'Replay':'Resume';
  }
  function start() {
    if(noMotion())return;
    stop();
    if(progress>=1)paint(0);
    const duration=4400,epoch=performance.now()-progress*duration;
    playing=true;
    playback.textContent='Pause';
    let last=0;
    function tick(now) {
      if(now-last>=32){
        paint(Math.max(0,(now-epoch)/duration));
        last=now;
      }
      if(progress<1)frame=requestAnimationFrame(tick);
      else stop();
    }
    frame=requestAnimationFrame(tick);
  }
  function update() {
    stop();
    const values={};
    for(const field of fields){
      values[field.key]=field.range.valueAsNumber;
      field.range.setAttribute('aria-valuetext',field.range.value+' '+field.unit);
    }
    const {size,up,down,rtt}=values;
    const seconds=rate=>8*size/rate+rtt/1000;
    const peer=seconds(Math.min(up,down)),first=seconds(up),second=seconds(down),server=first+second;
    peerFraction=peer/server;
    split=first/server;
    find('.tx-direct .tx-whole').setAttribute('width',500*peerFraction);
    find('.tx-cloud .tx-whole').setAttribute('width',500);
    find('.tx-split').setAttribute('transform','translate('+(500*split)+' 0)');
    find('.tx-direct .tx-time').textContent=clock(peer);
    find('.tx-cloud .tx-time').textContent=clock(server);
    find('.tx-result').textContent=clock(server-peer)+' saved with direct sharing';
    const cap=up===down?'Both links run at '+up+' Mbps.':(up<down?'Upload':'Download')+' limits the direct link to '+Math.min(up,down)+' Mbps.';
    find('.tx-explain').textContent=cap+' The server waits for the full upload ('+clock(first)+') before download ('+clock(second)+').';
    paint(1);
    playback.hidden=noMotion();
    stop();
  }
  function syncMotion() {
    playback.hidden=noMotion();
    if(playback.hidden){paint(1);stop();}
  }
  for(const {number,range} of fields){
    range.addEventListener('input',()=>{number.value=range.value;update();},options);
    range.addEventListener('change',start,options);
    number.addEventListener('input',()=>{
      if(number.validity.valid&&number.value!==''){range.value=number.value;update();}
    },options);
    number.addEventListener('change',()=>{
      if(Number.isFinite(number.valueAsNumber))range.value=number.value;
      number.value=range.value;
      update();start();
    },options);
  }
  find('.tx-reset').addEventListener('click',()=>{
    for(const {number,range} of fields)number.value=range.value=range.defaultValue;
    update();start();
  },options);
  playback.addEventListener('click',()=>playing?stop():start(),options);
  media.addEventListener('change',syncMotion,options);
  const motionWatcher=new MutationObserver(syncMotion);
  motionWatcher.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  update();start();
  cleanup.push(()=>{stop();motionWatcher.disconnect();ctrl.abort();});
}


// Each instrument owns its listeners, animation frames and observers only while selected.
const experiments=[
 {id:'mesh',title:'Mesh routing',draw:meshPane,attach:mountMesh,project:'bluetooth-mesh',note:'mesh-hop-budget',icon:'M4 5h5v5H4zM15 14h5v5h-5zM9 7h8v7M6 10v7h9'},
 {id:'transfer',title:'File transfer',draw:transferPane,attach:mountTransfer,project:'share-and-drop',note:'p2p-session-lifetime',icon:'M2 7h19m-5-5 5 5-5 5M22 17H3m5-5-5 5 5 5'},
];

// These controls are additive. An older server or the Studio master switch keeps the original layout.
function enabledTool(key){
 return content.site.advancedToolsEnabled===true&&content.site[key+'Enabled']===true;
}
function researchDemo(){
 return enabledTool('experiment')&&available(content,'research')&&content.manuscripts.some(x=>x.published&&['mesh-hop-budget','p2p-session-lifetime'].includes(x.id));
}
// Ignore late module responses after navigation. A failed download leaves the rest of the page usable.
function loadExhibit(root,name,p,cleanup){
 const controller={active:true};
 cleanup.push(()=>{controller.active=false;});
 const start=async()=>{
   root.setAttribute('aria-busy','true');
   root.innerHTML='<span class="ex-loading" role="status">Opening tool…</span>';
   try{
     const module=await (name==='Device'?import('./device.js'):
       ['Decisions','Architecture','Evolution'].includes(name)?import('./journey.js'):
       ['Research','Api','Benchmark'].includes(name)?import('./lab.js'):import('./workbench.js'));
     if(!controller.active||!root.isConnected)return;
     root.replaceChildren();
     if(p)module['mount'+name](root,content,p,cleanup);
     else module['mount'+name](root,content,cleanup);
   }catch{
     if(!controller.active||!root.isConnected)return;
     root.innerHTML='<div class="ex-loading" role="status">This tool could not open. <button type="button">Try again</button></div>';
     root.querySelector('button').onclick=start;
   }finally{if(controller.active)root.removeAttribute('aria-busy');}
 };
 start();
}
function mountExhibits(main,project,key,cleanup){
 if(!content.site.advancedToolsEnabled)return;
 if(enabledTool('circuit')){
   const mark=document.querySelector('.mast .identity');
   const trace='M3 7H37L42 2H60L65 7H99L104 2H119M81 7L86 12H127L132 7H145';
   mark.classList.add('ex-mark');
   mark.insertAdjacentHTML('beforeend',`<svg class="ex-circuit" viewBox="0 0 148 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3">
     <path d="${trace}" opacity=".38"/>
     <path d="${trace}" pathLength="100" class="ex-pulse"/>
     <g fill="var(--bg)"><circle cx="3" cy="7" r="2"/><circle cx="119" cy="2" r="1.6"/><circle cx="145" cy="7" r="2"/></g>
   </svg>`);
 }
 if(key==='research'&&researchDemo()){
   const heading=main.querySelector('[data-ac-page="research"] .ac-head');
   if(heading){
     heading.insertAdjacentHTML('afterend','<section id="experiment" class="ex-research" aria-label="Research experiment simulator" translate="no" tabindex="-1"></section>');
     loadExhibit(main.querySelector('#experiment'),'Research',null,cleanup);
   }
 }
 if(enabledTool('jobMatcher')&&visible('work')){
   if(location.pathname===href('work')){
     const bar=main.querySelector('.filter-bar');
     if(bar){
       bar.insertAdjacentHTML('beforebegin',`<details class="ex-match" translate="no" id="role-match">
        <summary><span><strong>Match a job description</strong> <span>Find projects by skill</span></span><span aria-hidden="true"></span></summary>
        <div class="ex-match-body"></div></details>`);
       const box=main.querySelector('#role-match');
       let mounted=false;
       const reveal=()=>{if(box.open&&!mounted){mounted=true;loadExhibit(box.querySelector('.ex-match-body'),'Matcher',null,cleanup);}};
       box.ontoggle=reveal;
       if(location.hash==='#role-match'){box.open=true;reveal();}
     }
   }
 }
 if(!project)return;
 const tools=[
  ['architecture','Architecture','Architecture'],
  ['walkthrough','Code walkthrough','Code'],['evolution','Evolution','Evolution'],
  ['decisions','Decision log','Decisions'],['device','3D device','Device']
 ].filter(([id])=>enabledTool(id));
 const container=main.querySelector('.cs-page'),anchor=[...main.querySelectorAll('.cs-story')].at(-1)||container?.querySelector('.cs-facts')||container?.querySelector('.cs-lead');
 if(!tools.length||!anchor)return;
 anchor.insertAdjacentHTML('afterend',`<section class="ex-project" aria-labelledby="ex-heading" translate="no">
   <header class="ex-section-head"><h2 id="ex-heading">Inside the <em>build</em></h2>
    <div role="tablist" aria-label="Project tools">${tools.map(([id,label])=>`<button type="button" role="tab" id="tool-${id}" data-case-tool="${id}" aria-controls="ex-content">${label}</button>`).join('')}</div>
   </header>
   <div id="ex-content" role="tabpanel" tabindex="0"></div>
 </section>`);
 const section=container.querySelector('.ex-project'),target=section.querySelector('#ex-content');
 const tabs=[...section.querySelectorAll('[role="tab"]')];
 // Keep the original diagram when it is the lead image or the interactive flow is disabled.
 if(enabledTool('architecture'))container.querySelectorAll(':scope > .cs-flow').forEach(el=>{el.hidden=true;});
 let active=-1;
 const release=[];
 const reset=()=>release.splice(0).forEach(dispose=>dispose());
 cleanup.push(reset);
 function choose(i,update=false){
   if(active===i)return;
   active=i;reset();
   tabs.forEach((tab,j)=>{tab.setAttribute('aria-selected',String(i===j));tab.tabIndex=i===j?0:-1;});
   target.setAttribute('aria-labelledby',tabs[i].id);
   if(update)history.replaceState(history.state,'',location.pathname+location.search+'#'+tabs[i].id);
   loadExhibit(target,tools[i][2],project,release);
 }
 tabs.forEach((tab,i)=>{
   tab.onclick=()=>choose(i,true);
   tab.onkeydown=e=>{
     const next={ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
     if(!Number.isInteger(next))return;
     e.preventDefault();tabs[next].focus();choose(next,true);
   };
 });
 choose(Math.max(0,tabs.findIndex(el=>'#'+el.id===location.hash)));
}
function labExperiments(){
 const list=[...experiments];
 const add=(id,title,handler,icon)=>list.push({id,title,icon,draw:()=>'',attach:(root,release)=>loadExhibit(root,handler,null,release)});
 if(enabledTool('apiPlayground'))add('api','API playground','Api','M8 6l-6 6 6 6M16 6l6 6-6 6M14 3l-4 18');
 if(enabledTool('benchmark'))add('benchmark','Benchmark','Benchmark','M3 18a10 10 0 1 1 18 0M12 15l6-7M4 18h16');
 return list;
}

function engineeringLab(){
 const options=labExperiments();
 return `<section class="wrap engineering" id="lab" tabindex="-1" aria-labelledby="lab-title">
  <header class="lab-head"><h2 id="lab-title">Engineering <em>lab</em></h2>
  <div class="lab-tabs${options.length>4?' ex-wide':''}"  role="tablist" aria-label="Interactive experiments">${options.map(x=>`<button type="button" role="tab" id="lab-tab-${x.id}" aria-controls="lab-panel" data-experiment="${x.id}">${SVG(x.icon,17)}${x.title}</button>`).join('')}</div></header>
  <div id="lab-panel" role="tabpanel" tabindex="0"><div class="lab-stage"></div><div class="lab-references"></div></div>
 </section>`;
}
function mountLab(main,cleanup){
 const lab=main.querySelector('#lab');
 if(!lab)return;
 const options=labExperiments();
 const buttons=[...lab.querySelectorAll('[role=tab]')],panel=lab.querySelector('#lab-panel'),stage=lab.querySelector('.lab-stage');
 let current,release=[];
 const stop=()=>release.splice(0).forEach(fn=>fn());
 cleanup.push(stop);
 function choose(x,interacted){
   if(x===current)return;
   stop();current=x;
   for(const b of buttons){
     const active=b.dataset.experiment===x.id;
     b.tabIndex=active?0:-1;b.setAttribute('aria-selected',String(active));
     if(active)panel.setAttribute('aria-labelledby',b.id);
   }
   const project=x.project&&content.projects.find(p=>p.id===x.project&&p.published);
   const study=x.note&&available(content,'research')&&content.manuscripts?.find(n=>n.id===x.note&&n.published);
   lab.querySelector('.lab-references').innerHTML=
     (project?`<a data-route href="/projects/${x.project}">${esc(project.title)}${northeast}</a>`:'')+
     (study?`<a data-route href="/research#study-${x.note}">${esc(study.title)}${northeast}</a>`:'');
   stage.setAttribute('translate',['api','benchmark'].includes(x.id)?'no':'yes');
   stage.innerHTML=x.draw();
   x.attach(stage,release);
   if(interacted){
     history.replaceState(history.state,'',location.pathname+location.search+'#lab-'+x.id);
     if(allowsMotion()&&stage.animate)stage.animate([{opacity:.7},{opacity:1}],{duration:260});
     if(!preview&&content.site.translate&&selectedLanguage!=='en')translatePage(selectedLanguage,{quiet:true});
   }
 }
 buttons.forEach((b,i)=>{
   b.onclick=()=>choose(options[i],true);
   b.onkeydown=e=>{
     const target={ArrowLeft:(i+buttons.length-1)%buttons.length,ArrowRight:(i+1)%buttons.length,Home:0,End:buttons.length-1}[e.key];
     if(!Number.isInteger(target))return;
     e.preventDefault();buttons[target].focus();buttons[target].click();
   };
 });
 choose(options.find(x=>location.hash==='#lab-'+x.id)||options[0],false);
}
function observeMotion(root,cleanup){
 const selector='.print-item,.lab-stage,.atlas,.chapter';
 const active=el=>{
   el.classList.add('in-frame');
   if(el.matches('.chapter')&&!el.classList.contains('entered')){
     el.classList.add('entered');
     if(allowsMotion()&&el.animate&&el.getBoundingClientRect().top>0)el.animate([{opacity:.72,transform:'translateY(13px)'},{opacity:1,transform:'none'}],{duration:480,easing:'ease-out'});
   }
 };
 if(!('IntersectionObserver'in window))return ()=>root.querySelectorAll(selector).forEach(active);
 const watcher=new IntersectionObserver(rows=>{
   for(const row of rows)if(row.isIntersecting)active(row.target);else row.target.classList.remove('in-frame');
 });
 cleanup.push(()=>watcher.disconnect());
 return ()=>{watcher.disconnect();root.querySelectorAll(selector).forEach(el=>watcher.observe(el));};
}
function scrollToSection(){
 const hash=location.hash.slice(1);
 const target=hash.startsWith('tool-')?document.querySelector('.ex-project'):document.getElementById(hash.startsWith('lab-')?'lab':hash);
 if(!target)return;
 if(hash==='rss'&&target.matches('details'))target.open=true;
 if(hash.startsWith('study-'))target.querySelector('details')?.setAttribute('open','');
 target.scrollIntoView({block:'start',behavior:'instant'});
}
let firstLaunch=()=>{};



// A modal only while JS is actively managing it. No blocking overlay on a script failure.
let releaseIntro;
function beginIntro(){
 const screen=document.getElementById('site-loader');
 if(!screen || new URLSearchParams(location.search).has('studio-preview'))return;
 const button=screen.querySelector('.intro-skip');
 if(!button)return;
 const logo=screen.querySelector('.intro-logo');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 if(reduced.matches || localStorage.getItem('rejvi-motion')==='off')document.documentElement.dataset.motion='false';
 const timers=new Set();
 const after=(ms,fn)=>timers.add(setTimeout(fn,ms));
 const track=screen.querySelector('.intro-rule');
 let resolve,done=false,rendered=false,logoReady=false,progressFrame;
 const closed=new Promise(done=>{resolve=done;});
 const close=()=>{
   if(done)return;
   done=true;
   cancelAnimationFrame(progressFrame);
   for(const handle of timers)clearTimeout(handle);
   if(screen.open)screen.close?.();
   screen.remove();
   releaseIntro=null;
   resolve();
 };
 // Share one position between the line and marker. The page's Pause motion
 // switch disables decorative transitions, but the loading status still advances.
 const startProgress=()=>{
   const start=performance.now();
   let finishAt,from=0,last=-1;
   const tick=now=>{
     if(done)return;
     const elapsed=Math.max(0,now-start);
     const reading=1400;
     // Keep some space for completion while the page is still being prepared.
     let part=elapsed<reading ? .84*elapsed/reading :
       .84+.13*Math.min(1,(elapsed-reading)/7100);
     if(rendered&&elapsed>=reading){
       if(finishAt===undefined){finishAt=now;from=part;}
       part=from+(1-from)*Math.min(1,(now-finishAt)/180);
     }
     // Show separate checkpoints instead of continuous motion when requested by the OS.
     const value=reduced.matches?Math.floor(part*4)/4:part;
     if(value>last){
       track?.style.setProperty('--intro-progress',String(value));
       last=value;
     }
     if(value<1){progressFrame=requestAnimationFrame(tick);return;}
     screen.classList.add('ready');
     if(reduced.matches||document.documentElement.dataset.motion==='false')after(160,close);
     else{
       after(120,()=>screen.classList.add('leaving'));
       after(330,close);
     }
   };
   progressFrame=requestAnimationFrame(tick);
 };
 // A cached reload can finish before the first paint. Start the reading time only
 // after the logo (or its fallback) and caption have had a frame on screen.
 const showMark=success=>{
   if(done||logoReady)return;
   logoReady=true;
   if(!success&&logo){
     const mark=document.createElement('span');
     mark.className='intro-wordmark';mark.textContent=logo.alt;
     logo.replaceWith(mark);
   }
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(done)return;
     screen.classList.add('started');
     startProgress();
   }));
 };
 // Keep skip and the safety deadline independent of image and API requests.
 after(8500,close);
 screen.addEventListener('cancel',e=>{e.preventDefault();close();});
 button.addEventListener('click',close);
 if(screen.showModal)screen.showModal();else screen.setAttribute('open','');
 releaseIntro=()=>{rendered=true;return closed;};
 after(1400,()=>showMark(false));
 if(!logo||logo.complete)showMark(Boolean(logo?.naturalWidth));
 else{
   logo.addEventListener('load',()=>showMark(true),{once:true});
   logo.addEventListener('error',()=>showMark(false),{once:true});
 }
}
async function finishIntro(){await releaseIntro?.();}

// Keep the loading screen in the visitor's chosen palette while content loads.
const initialTheme=preview?'auto':localStorage.getItem('rejvi-visitor-theme');
if(initialTheme==='dark'||initialTheme==='light')document.documentElement.dataset.visitorTheme=initialTheme;
syncThemeColor();
beginIntro();
(async()=>{
 try{
   const articleList=api('articles').catch(()=>[]);
   content=await (preview?draft():api('content'));
   if(visible('articles'))articles=await articleList;
   await render();
 }catch(e){
   $('#main').innerHTML=`<section class="wrap page-head"><h1>Portfolio</h1><p>${esc(e.message)}</p><a class="button" href="${preview?'?studio-preview=1':'/'}">Reload</a></section>`;
 }
finally{
   await finishIntro();
   document.documentElement.classList.add('introduced');
   firstLaunch();firstLaunch=()=>{};
   if(location.hash&&document.fonts)document.fonts.ready.then(scrollToSection);
 }
})();
