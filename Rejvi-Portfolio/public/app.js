import {esc,external,markdown,date,icon,safeURL} from './shared.js';
let content,articles=[],requestId=0,transitioning=false;let routeCleanup=()=>{};const bootStarted=performance.now();
const $=s=>document.querySelector(s),t=k=>content.copy[k]||'',href=id=>'/'+(content.pages.find(p=>p.id===id)?.slug||''),visible=id=>content.pages.some(p=>p.id===id),link=(id,label,cls='button')=>visible(id)?`<a class="${cls}" href="${href(id)}" data-route>${esc(label)} <span aria-hidden="true">↗</span></a>`:'',tags=s=>`<div class="tags">${(s||'').split(',').filter(Boolean).map(x=>`<span>${esc(x.trim())}</span>`).join('')}</div>`;
const toast=message=>{$('#toast').textContent=message;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),3500);};
const petEmoji={cat:'🐈',dog:'🐕',bird:'🐦',fox:'🦊',rabbit:'🐇',panda:'🐼',tiger:'🐅',monkey:'🐒',owl:'🦉',penguin:'🐧',turtle:'🐢',robot:'🤖'};
const languages=[['bn','বাংলা'],['en','English'],['ms','Bahasa Melayu'],['hi','हिन्दी'],['ur','اردو'],['ar','العربية'],['es','Español'],['fr','Français'],['de','Deutsch'],['it','Italiano'],['pt','Português'],['zh-CN','中文'],['ja','日本語'],['ko','한국어'],['ru','Русский'],['tr','Türkçe'],['id','Bahasa Indonesia'],['th','ไทย'],['vi','Tiếng Việt'],['ta','தமிழ்'],['te','తెలుగు'],['ne','नेपाली'],['si','සිංහල'],['fa','فارسی'],['nl','Nederlands'],['pl','Polski'],['uk','Українська']];
function localYmd(d=new Date()){const pad=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;}
function eventActive(e){if(!e?.enabled)return false;const now=localYmd(),mmdd=now.slice(5),start=String(e.start||''),end=String(e.end||start);if(!start)return true;if(e.annual){const a=start.slice(-5),b=(end||start).slice(-5);return a<=b?mmdd>=a&&mmdd<=b:mmdd>=a||mmdd<=b;}return now>=start&&now<=(end||start);}
function mountSpecialEvent(){document.querySelector('#special-event')?.remove();const e=(content.events||[]).find(eventActive);if(!e||sessionStorage.getItem('dismiss-event-'+e.id))return;const box=document.createElement('aside');box.id='special-event';box.className='special-event';box.dataset.style=['celebration','birthday','national','minimal'].includes(e.style)?e.style:'celebration';box.innerHTML=`${box.dataset.style!=='minimal'?Array.from({length:14},(_,i)=>`<i class="event-spark" style="left:${4+(i*7)%94}%;top:${12+(i*19)%70}%;animation-delay:${(i%7)*.35}s"></i>`).join(''):''}<button class="special-event-close" aria-label="Dismiss event">×</button><div class="special-event-inner"><span class="special-event-emoji">${esc(e.emoji||'✨')}</span><span class="special-event-copy"><strong>${esc(e.title)}</strong><span>${esc(e.message||'A special moment worth celebrating.')}</span></span></div>`;$('#header').insertAdjacentElement('afterend',box);box.querySelector('.special-event-close').onclick=()=>{sessionStorage.setItem('dismiss-event-'+e.id,'1');box.remove();};}
function applyVisitorTheme(mode=localStorage.getItem('rejvi-visitor-theme')||'auto'){const normalized=['auto','light','dark'].includes(mode)?mode:'auto';if(normalized==='auto')delete document.documentElement.dataset.visitorTheme;else document.documentElement.dataset.visitorTheme=normalized;localStorage.setItem('rejvi-visitor-theme',normalized);const b=document.querySelector('#theme-tool');if(b)b.title=`Appearance: ${normalized}`;return normalized;}
let selectedLanguage=localStorage.getItem('rejvi-language')||'en';
const translationOriginals=new WeakMap();let translating=false;
const translatableNode=node=>{const parent=node.parentElement;if(!parent)return false;const text=node.nodeValue||'';if(!text.trim()||text.trim().length<2)return false;if(parent.closest('#visitor-tools,[translate=no],.brand,.pet-shell,.pet-rush-layer,script,style,noscript,code,pre,textarea,input,select,option,[contenteditable]'))return false;return true;};
function collectTranslatableNodes(){const roots=['#header','#main','#footer','#special-event'].map(x=>document.querySelector(x)).filter(Boolean),nodes=[];for(const root of roots){const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode())if(translatableNode(n))nodes.push(n);}return nodes;}
function restoreEnglish(){for(const node of collectTranslatableNodes()){const original=translationOriginals.get(node);if(original!==undefined)node.nodeValue=original;}document.documentElement.lang='en';selectedLanguage='en';localStorage.setItem('rejvi-language','en');}
async function translatePage(lang=selectedLanguage,{quiet=false}={}){if(translating)return;lang=languages.some(x=>x[0]===lang)?lang:'en';selectedLanguage=lang;localStorage.setItem('rejvi-language',lang);const select=document.querySelector('#translation-language');if(select&&select.value!==lang)select.value=lang;if(lang==='en'){restoreEnglish();if(!quiet)toast('Language: English');return;}const nodes=collectTranslatableNodes();if(!nodes.length)return;for(const node of nodes)if(!translationOriginals.has(node))translationOriginals.set(node,node.nodeValue);const unique=[],index=new Map();for(const node of nodes){const text=translationOriginals.get(node);if(!index.has(text)){index.set(text,unique.length);unique.push(text);}}translating=true;document.documentElement.classList.add('translating');try{const result={translations:[]};
 for(let i=0;i<unique.length;i+=100){
  const part=await api('translate','POST',{lang,texts:unique.slice(i,i+100)});
  result.translations.push(...part.translations);
 }if(!Array.isArray(result.translations)||result.translations.length!==unique.length)throw Error('Translation service returned an incomplete response.');for(const node of nodes){const original=translationOriginals.get(node),i=index.get(original);if(i!==undefined)node.nodeValue=result.translations[i]||original;}document.documentElement.lang=lang;if(!quiet)toast(`Language: ${languages.find(x=>x[0]===lang)?.[1]||lang}`);}catch(e){if(!quiet)toast(e.message||'Translation failed. Please try again.');}finally{translating=false;document.documentElement.classList.remove('translating');}}
function mountVisitorTools(){document.querySelector('#visitor-tools')?.remove();if(!content.site.visitorTheme&&!content.site.translate)return;const wrap=document.createElement('div');wrap.id='visitor-tools';wrap.className='visitor-tools';let html='';if(content.site.visitorTheme)html+=`<button id="theme-tool" aria-label="Change appearance" title="Change appearance">◐</button>`;if(content.site.translate)html+=`<button id="translate-tool" aria-label="Translate this website" title="Translate">文</button><div id="translate-panel" class="visitor-panel" hidden><label for="translation-language">Translate this website</label><select id="translation-language" aria-label="Website language">${languages.map(([code,label])=>`<option value="${esc(code)}" ${selectedLanguage===code?'selected':''}>${esc(label)}</option>`).join('')}</select><div class="translation-status" aria-live="polite">Translation stays on srrejvi.com.</div></div>`;wrap.innerHTML=html;document.body.append(wrap);if(content.site.visitorTheme){let mode=applyVisitorTheme();wrap.querySelector('#theme-tool').onclick=()=>{mode=mode==='auto'?'dark':mode==='dark'?'light':'auto';applyVisitorTheme(mode);toast(`Appearance: ${mode}`);};}if(content.site.translate){const panel=wrap.querySelector('#translate-panel'),selector=wrap.querySelector('#translation-language');wrap.querySelector('#translate-tool').onclick=()=>{panel.hidden=!panel.hidden;};selector.onchange=async()=>{selector.disabled=true;const status=panel.querySelector('.translation-status');status.textContent='Translating…';await translatePage(selector.value);status.textContent=selector.value==='en'?'Showing original English.':'Translated automatically. You can switch language anytime.';selector.disabled=false;};}}
function petGreeting(){const h=new Date().getHours();return h<5?'Still awake? Thanks for the late-night visit. 🌙':h<12?'Good morning! Hope you find something inspiring. ☀️':h<17?'Good afternoon! Take a look around. 👋':h<21?'Good evening! Glad you stopped by. ✨':'Welcome tonight — explore at your own pace. 🌙';}
const petWords={openers:['Hey there','Nice click','You found me','Hello explorer','Good to see you','Tiny high-five','Curiosity detected','Adventure time','That tickles','Great timing','I was waiting','You are still here'],moods:['happy','curious','playful','bright','brave','focused','creative','energetic','friendly','clever','chill','inspired'],actions:['Keep exploring','Check another project','Try the next page','Stay curious','Build something useful','Follow the blue dots','Look around','Read a little more','Find a hidden detail','Enjoy the journey'],tails:['✨','💙','🚀','🌟','🎉','🧠','⚡','🌈','🎈','👋']};
function petMessageLibrary(custom=[]){const out=[petGreeting(),...custom];for(const a of petWords.openers)for(const b of petWords.moods)for(const c of petWords.actions)for(const d of petWords.tails)out.push(`${a} — feeling ${b}. ${c}! ${d}`);return out;}
function petSound(type){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const ctx=petSound.ctx||(petSound.ctx=new C());if(ctx.state==='suspended')ctx.resume();const now=ctx.currentTime;const tone=(freq,dur=.12,kind='sine',gain=.05,delay=0,end=freq)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type=kind;o.frequency.setValueAtTime(Math.max(40,freq),now+delay);o.frequency.exponentialRampToValueAtTime(Math.max(40,end),now+delay+dur);g.gain.setValueAtTime(.0001,now+delay);g.gain.exponentialRampToValueAtTime(gain,now+delay+.012);g.gain.exponentialRampToValueAtTime(.0001,now+delay+dur);o.connect(g).connect(ctx.destination);o.start(now+delay);o.stop(now+delay+dur+.03);};const patterns={dog:[[185,.13,'square',.05,0,110],[155,.13,'square',.045,.13,95]],bird:[[1300,.07,'sine',.035,0,1950],[1780,.08,'sine',.03,.08,1250],[2200,.06,'sine',.025,.17,1500]],fox:[[700,.11,'triangle',.035,0,980],[930,.1,'triangle',.03,.1,640]],rabbit:[[780,.07,'sine',.028,0,940],[620,.06,'sine',.02,.08,760]],panda:[[210,.16,'sine',.04,0,170],[260,.13,'sine',.025,.15,220]],tiger:[[135,.2,'sawtooth',.045,0,78],[95,.22,'sawtooth',.04,.16,62]],monkey:[[420,.08,'square',.035,0,620],[610,.08,'square',.03,.09,390],[520,.07,'square',.025,.18,720]],owl:[[520,.2,'sine',.035,0,420],[480,.2,'sine',.03,.23,360]],penguin:[[760,.08,'triangle',.03,0,980],[930,.07,'triangle',.025,.1,710]],turtle:[[260,.18,'sine',.022,0,310]],robot:[[440,.08,'square',.035,0,660],[880,.09,'square',.03,.11,520]],cat:[[520,.18,'sawtooth',.035,0,780],[690,.2,'sine',.028,.13,460]]};for(const args of(patterns[type]||patterns.cat))tone(...args);}catch{}}
function petRush(emoji){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;document.querySelector('#pet-rush-layer')?.remove();const layer=document.createElement('div');layer.id='pet-rush-layer';layer.className='pet-rush-layer';document.body.append(layer);const W=innerWidth,H=innerHeight;for(let i=0;i<12;i++){const r=document.createElement('span');r.textContent=emoji;r.className='pet-rush-runner';r.style.setProperty('--delay',`${(i%6)*.12}s`);r.style.setProperty('--size',`${2.1+(i%4)*.35}rem`);const startY=8+(i*17)%78,endY=12+(i*29)%76,flip=i%2?-1:1;layer.append(r);r.animate([{transform:`translate3d(${i%2?-90:W+90}px,${H*startY/100}px,0) scaleX(${flip}) rotate(0deg)`},{offset:.45,transform:`translate3d(${W*(i%2?.7:.3)}px,${H*endY/100}px,0) scaleX(${flip}) rotate(${i%2?-10:10}deg)`},{transform:`translate3d(${i%2?W+100:-100}px,${H*(90-startY)/100}px,0) scaleX(${flip}) rotate(0deg)`}],{duration:4300+(i%3)*300,delay:(i%6)*110,easing:'cubic-bezier(.2,.7,.2,1)',fill:'forwards'});}setTimeout(()=>layer.remove(),5200);}
function mountPet(){const old=document.querySelector('#site-pet');if(!content.site.pet||mode()!=="Explore"||localStorage.getItem("rejvi-pet")!=="on"){old?.remove();return;}if(old)return;const type=content.site.petType||'cat',emoji=petEmoji[type]||'🐈';const pet=document.createElement('div');pet.id='site-pet';pet.className='site-pet pet-alive';pet.dataset.mood='curious';pet.style.left='18px';pet.style.top=`${Math.max(120,innerHeight-110)}px`;pet.innerHTML=`<div class="pet-bubble" aria-live="polite"><span class="pet-name">${esc(content.site.petName||'Pixel')}</span><span class="pet-message"></span><small class="pet-hint">Tap me · I react to your scrolling · rapid taps = sprint</small></div><button class="pet-dismiss" aria-label="Hide website pet">×</button><button class="pet-character" aria-label="Play with ${esc(content.site.petName||'website pet')}"><span class="pet-face">${emoji}</span><span class="pet-emotion" aria-hidden="true">✨</span></button>`;document.body.append(pet);if(sessionStorage.getItem('rejvi-pet-hidden')){pet.remove();return;}const bubble=pet.querySelector('.pet-bubble'),message=pet.querySelector('.pet-message'),emotion=pet.querySelector('.pet-emotion'),custom=String(content.site.petMessages||'').split('\n').map(x=>x.trim()).filter(Boolean),all=petMessageLibrary(custom);let n=Math.floor(Math.random()*all.length),bubbleTimer=0,clickTimes=[],lastScroll=scrollY,lastScrollAt=performance.now(),roamTimer=0;const moods={happy:'😊',curious:'👀',excited:'✨',sleepy:'💤',dizzy:'💫',proud:'🌟',thinking:'…',love:'💙'};const setMood=m=>{pet.dataset.mood=m;emotion.textContent=moods[m]||'✨';};const speak=(text=null)=>{message.textContent=text||all[Math.floor(Math.random()*all.length)];bubble.classList.add('show');clearTimeout(bubbleTimer);bubbleTimer=setTimeout(()=>bubble.classList.remove('show'),5200);};const moveTo=(x,y,duration=2600)=>{const maxX=Math.max(12,innerWidth-100),maxY=Math.max(110,innerHeight-100);pet.style.setProperty('--pet-duration',duration+'ms');pet.style.left=Math.max(8,Math.min(maxX,x))+'px';pet.style.top=Math.max(100,Math.min(maxY,y))+'px';};const roam=()=>{if(document.hidden)return;const edge=Math.random();let x,y;if(edge<.25){x=12;y=120+Math.random()*Math.max(80,innerHeight-230);}else if(edge<.5){x=innerWidth-94;y=120+Math.random()*Math.max(80,innerHeight-230);}else if(edge<.75){x=20+Math.random()*Math.max(80,innerWidth-120);y=Math.max(110,innerHeight-100);}else{x=20+Math.random()*Math.max(80,innerWidth-120);y=120;}setMood(Math.random()>.55?'curious':'happy');moveTo(x,y,2200+Math.random()*2200);};roamTimer=setInterval(roam,10000);setTimeout(roam,1800);const play=()=>{petSound(type);setMood('love');pet.classList.remove('pet-play');void pet.offsetWidth;pet.classList.add('pet-play');setTimeout(()=>{pet.classList.remove('pet-play');setMood('happy');},1000);speak();const now=Date.now();clickTimes=clickTimes.filter(x=>now-x<1900);clickTimes.push(now);if(clickTimes.length>=4){clickTimes=[];setMood('excited');petRush(emoji);speak(`${content.site.petName||'Your pet'} is sprinting across the whole page for five seconds! 🏃✨`);setTimeout(()=>setMood('proud'),5000);}};pet.querySelector('.pet-character').onclick=play;const onScroll=()=>{const now=performance.now(),dy=scrollY-lastScroll,dt=Math.max(16,now-lastScrollAt),speed=Math.abs(dy)/dt;lastScroll=scrollY;lastScrollAt=now;if(speed>1.7){setMood('excited');moveTo(dy>0?innerWidth-105:12,Math.min(innerHeight-120,170+Math.random()*Math.max(80,innerHeight-300)),900);if(Math.random()>.82)speak(dy>0?'Whoa—fast scroll! I’m racing you. 🏃':'Going back up? I’m coming too! 👀');}else if(scrollY<100){setMood('happy');}else if(innerHeight+scrollY>document.documentElement.scrollHeight-140){setMood('proud');if(Math.random()>.9)speak('You made it to the end! Nice exploring. 🌟');}else if(Math.abs(dy)>20){setMood('curious');}};pet.querySelector('.pet-dismiss').onclick=e=>{e.stopPropagation();clearInterval(pet._talkTimer);clearInterval(pet._playTimer);clearInterval(roamTimer);window.removeEventListener('scroll',onScroll);pet.remove();sessionStorage.setItem('rejvi-pet-hidden','1');};window.addEventListener('scroll',onScroll,{passive:true});setTimeout(()=>speak(petGreeting()),1600);const interval=Math.max(10,Number(content.site.petInterval)||38)*1000;pet._talkTimer=setInterval(()=>{setMood(Math.random()>.5?'happy':'thinking');speak();},interval);pet._playTimer=setInterval(()=>{setMood('sleepy');setTimeout(()=>setMood('curious'),2200);},Math.max(22,Math.round(interval*.9))*1000);}
async function api(path,method='GET',data){const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const j=await r.json();if(!r.ok)throw Error(j.error||'Unable to load.');return j;}
function articleCard(a){return `<article class="article-card reveal">${a.cover?`<a href="/articles/${esc(a.slug)}" data-route><img class="article-cover" src="${esc(a.cover)}" alt="${esc(a.title)}" loading="lazy"></a>`:''}<div class="meta"><span>${esc(a.category)}</span><span>${date(a.published_at)}</span></div><h3><a href="/articles/${esc(a.slug)}" data-route>${esc(a.title)}</a></h3><p>${esc(a.excerpt)}</p><a class="text-link" href="/articles/${esc(a.slug)}" data-route>${esc(t('articleRead'))} ↗</a></article>`;}
function about(pg){const p=content.profile;return pageHead(pg)+`<section class="wrap about-layout section-top"><div class="about-bio">${p.photo?`<img class="about-photo" src="${esc(p.photo)}" alt="${esc(p.name)}">`:''}<div class="prose large">${markdown(p.about)}</div><div class="now-note"><span class="eyebrow">${esc(p.role)}</span><p>${esc(p.now)}</p>${p.tagline!=='I build for the web.\nI experiment with AI.'?`<p class="lines">${esc(p.tagline)}</p>`:''}<p>${esc(p.internship?.replace("Industrial training concludes on","Industrial training end date ·"))}</p></div></div><aside class="info-card"><h3>${esc(p.name)}</h3><p>${esc(p.location)}</p><hr><h4>${esc(t('languagesHeading'))}</h4><p class="lines">${esc(p.languages)}</p>${external(p.resume,t('resumeDownload'),'button primary')}${external(p.github,'GitHub')}${external(p.linkedin,'LinkedIn')}</aside></section>${content.interests.length?`<section class="wrap section"><h2>${esc(t('interestsHeading'))}</h2><div class="service-grid">${content.interests.map(x=>`<article class="service-card reveal"><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p></article>`).join('')}</div></section>`:''}${services()}${cta()}`;}
function journal(pg){return pageHead(pg)+`<section class="wrap section-top"><div class="filter-bar"><div id="filters"><label>Writing <select id="group"><option value="">All articles</option><option value="@saved">Bookmarks</option>${[...new Set(articles.map(a=>a.category))].filter(Boolean).map(c=>`<option>${esc(c)}</option>`).join('')}</select></label></div><input id="search" type="search" aria-label="${esc(t('searchArticles'))}" placeholder="${esc(t('searchArticles'))}"></div><div class="articles-grid" id="article-results">${articles.map(articleCard).join('')||`<div class="empty-state">${esc(t('emptyArticles'))}</div>`}</div></section>${cta()}`;}
function reactions(a){return `<div class="reaction-buttons">${['like','insightful','love'].map((k,i)=>`<button class="reaction ${a.myReaction===k?'selected':''}" data-reaction="${k}" aria-pressed="${a.myReaction===k}"><span>${['↑','✦','♥'][i]}</span> ${esc(t('reaction'+k[0].toUpperCase()+k.slice(1)))} <b>${a.reactions[k]||0}</b></button>`).join('')}</div>`;}
async function articleDetail(slug){const [a,comments]=await Promise.all([api('articles/'+slug),api('articles/'+slug+'/comments')]);return {a,html:`<section class="article-heading wrap"><a class="text-link" href="${href('articles')}" data-route>← ${esc(t('allArticles'))}</a><div class="meta detail-meta">${esc(a.category)} · ${date(a.published_at)} · ${Math.max(1,Math.ceil(a.body.split(/\s+/).length/200))} ${esc(t('readingUnit'))}</div><h1>${esc(a.title)}</h1><p class="lead">${esc(a.excerpt)}</p><div class="byline"><span class="avatar">${esc(content.profile.shortName.slice(0,1))}</span><strong>${esc(content.profile.name)}</strong></div></section>${a.cover?`<div class="wrap"><img class="article-hero" src="${esc(a.cover)}" alt="${esc(a.title)}"></div>`:''}<div class="reading-layout wrap"><aside class="article-aside"><button id="share-article" class="button primary">Share article ↗</button><button id="copy-link" class="button secondary">Copy link</button><button id="save-note" class="button secondary">Save article</button><nav id="toc" aria-label="Contents"></nav>${tags(a.tags)}</aside><article class="prose article-prose">${markdown(a.body)}</article></div><section class="article-connect wrap"><div><span class="eyebrow">KEEP THE CONVERSATION GOING</span><h2>Want the next field note?</h2><p>Subscribe for future technology essays, or start a conversation with me about an idea, project, or collaboration.</p></div><div class="article-connect-actions"><form id="subscribe-form" class="subscribe-form"><label>Email address<input name="email" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" required></label><button class="button primary">Subscribe</button><p class="form-status" role="status"></p></form>${link('contact','Talk with me','button secondary')}</div></section><section class="conversation wrap"><div class="article-end">${content.site.reactions?`<div id="reactions">${reactions(a)}</div>`:''}</div><h2>${esc(t('commentsHeading'))}</h2><div class="comment-list">${comments.map(c=>`<article class="comment"><div class="comment-meta"><strong>${esc(c.name)}</strong><time>${date(c.created)}</time></div><p class="lines">${esc(c.body)}</p>${c.reply?`<div class="author-reply"><span class="eyebrow">${esc(t('authorReply'))} · ${esc(content.profile.shortName)}</span><p class="lines">${esc(c.reply)}</p></div>`:''}</article>`).join('')||`<p>${esc(t('commentsEmpty'))}</p>`}</div>${content.site.comments&&a.comments?`<form id="comment-form"><div class="form-grid"><label>${esc(t('commentName'))}<input name="name" maxlength="100" autocomplete="name" required></label><label>${esc(t('commentEmail'))}<input name="email" type="email" autocomplete="email" maxlength="254" required></label></div><label>${esc(t('commentBody'))}<textarea name="body" minlength="3" maxlength="5000" rows="4" required></textarea></label><div class="trap" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div><p class="helper">${esc(t('commentPrivacy'))}</p><button class="button primary">${esc(t('commentSubmit'))}</button><p class="form-status" role="status"></p></form>`:`<p>${esc(t('commentsClosed'))}</p>`}</section>`};}
function maintenancePage(){const s=content.site,p=content.profile,logo=(s.logo&&safeURL(s.logo))?s.logo:'/brand/SR_Rejvi_logo.png';return `<section class="maintenance-screen"><div class="maintenance-card"><img src="${esc(logo)}" alt="SR_Rejvi" class="maintenance-logo"><span class="eyebrow">TEMPORARY MAINTENANCE</span><h1>${esc(s.maintenanceTitle||'We’re making something better.')}</h1><p>${esc(s.maintenanceMessage||'Please check back soon.')}</p><div class="maintenance-pulse"><i></i><span>Update in progress</span></div><small>${esc(s.maintenanceNote||('Thanks for your patience — '+p.name))}</small></div></section>`;}
function notFound(){return `<section class="wrap page-head"><h1>${esc(t('notFoundTitle'))}</h1><p>${esc(t('notFoundText'))}</p><a class="button primary" href="/" data-route>${esc(t('backHome'))}</a></section>`;}
import {plate,seal} from './engravings.js';
import {available,editions,forReaders} from './catalog.js';
import {mountTools,githubPage} from './tools.js';
import {mountCase,casePage,comparisonPage,skillsPage} from './cases.js';
import {mountAcademic,academicPage} from './academic.js';

const preview=new URLSearchParams(location.search).get('studio-preview')==='1';
const modes=['Explore','Recruiter','Academic'];
const mode=()=>content.site.modesEnabled&&modes.includes(localStorage.getItem('rejvi-mode'))?localStorage.getItem('rejvi-mode'):'Explore';
const SVG=(d,w=20)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const arrow=SVG('M4 12h16m-7-7 7 7-7 7',19);
const northeast=SVG('M5 19 19 5M6 5h13v13',17);
function pageLink(key,caption,cls=''){
 const pg=content.pages.find(p=>p.id===key);
 if(!pg&&!available(content,key))return '';
 const path='/'+(pg?.slug??key);
 return `<a class="${cls}" data-route href="${esc(path)}" ${path===location.pathname?'aria-current="page"':''}>${esc(caption||pg?.label||editions[key])}${cls.includes('go')?arrow:''}</a>`;
}
const quick=(attr,title,svg)=>`<button type="button" class="quick" ${attr} aria-label="${title}" title="${title}">${SVG(svg)}</button>`;
function frame(cleanup){
 const {profile:p,site:s,pages}=content;
 const doc=document.documentElement;
 for(const k of ['theme','font','accent','corners'])doc.dataset[k]=s[k];
 doc.dataset.motion=String(s.motionEnabled&&s.animations);
 const lang=s.translate&&!preview?`<label>Language <select id="translation-language" translate="no">${languages.map(([k,v])=>`<option value="${k}" ${k===selectedLanguage?'selected':''}>${v}</option>`).join('')}</select></label>`:'';
 const choice=s.modesEnabled?`<label class="view-as"><span>View as</span><select aria-label="Visitor view" id="view-style">${modes.map(k=>`<option value="${k}" ${k===mode()?'selected':''}>${k}</option>`).join('')}</select></label>`:'';
 const more=Object.keys(editions).map(k=>pageLink(k)).join('');
 const bookmarks=pages.map(x=>pageLink(x.id)).join('');
 const sections=(menu=false)=>`<div><strong>Portfolio</strong>${bookmarks}</div><div><strong>Explore</strong>${more}</div><div><strong>Tools</strong>
 <button data-command>Search portfolio</button>${s.assistantEnabled?'<button data-assistant>Ask about my work</button>':''}
 ${s.terminalEnabled?'<button data-terminal>Terminal</button>':''}<button data-qr="${esc(location.pathname)}">Share QR code</button>
 ${menu&&s.pet&&mode()==='Explore'?`<button id="pet-preference">${localStorage.getItem('rejvi-pet')==='on'?'Hide':'Show'} companion</button>`:''}
 ${menu?lang:''}</div>`;
 $('#header').innerHTML=`${preview?'<div class="proof">Studio preview · Forms and analytics are off</div>':''}
 <div class="mast wrap">
 <a href="/" class="identity" data-route aria-label="${esc(p.name)} home"><img src="${esc(s.logo||'/brand/SR_Rejvi_logo.png')}" alt="${esc(s.brand)}"></a>
 <nav aria-label="Main">${pageLink('work')}${pageLink('research')}${pageLink('articles','Writing')}${pageLink('about')}${pageLink('resume')}</nav>
 <div class="controls">${choice}
 ${quick('data-command','Search (Ctrl + K)','M16 16l5 5M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0')}
 ${s.visitorTheme?quick('id="theme-tool"','Toggle theme','M21 14A9.2 9.2 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z'):''}
 ${pageLink('contact','','mast-contact')}
 ${quick('id="directory" aria-expanded="false" aria-controls="directory-panel"','Menu','M3 7h18M3 12h18M3 17h18')}</div></div>
 <nav id="directory-panel" class="index-panel" aria-label="All pages" hidden><div class="wrap links-grid">${sections(true)}</div></nav>`;
 $('#footer').innerHTML=`<div class="wrap"><div class="colophon"><div><a href="/" data-route class="endname">${esc(p.name)}</a><p>${esc(p.location)}</p>
 ${external(p.github,'GitHub')} ${external(p.linkedin,'LinkedIn')}</div>
 <div class="links-grid">${sections()}</div></div>
 <div class="footnote"><span>© ${new Date().getFullYear()} ${esc(p.name)}</span> ${s.footer&&s.footer!=='Made with curiosity. Built with care.'?`<span>${esc(s.footer)}</span>`:''}<a href="/privacy" data-route>Privacy</a><a href="#header" id="return-top">Back to top ↑</a></div></div>`;
 const controller=new AbortController(),signal=controller.signal;
 cleanup.push(()=>controller.abort());
 const menu=$('#directory'),panel=$('#directory-panel');
 function toggle(open){menu.setAttribute('aria-expanded',String(open));panel.hidden=!open;}
 menu.onclick=()=>toggle(panel.hidden);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){toggle(false);menu.focus();}},{signal});
 document.addEventListener('click',e=>{if(!menu.contains(e.target)&&(!panel.contains(e.target)||e.target.closest('button,a')))toggle(false);},{signal});
 document.addEventListener('focusin',e=>{if(!menu.contains(e.target)&&!panel.contains(e.target))toggle(false);},{signal});
 $('#return-top').onclick=e=>{e.preventDefault();scrollTo(0,0);$('.identity').focus();};
 if(choice)$('#view-style').onchange=e=>{localStorage.setItem('rejvi-mode',e.target.value);if(location.pathname!=='/')navigate('/');else render();};
 if(lang)$('#translation-language').onchange=e=>translatePage(e.target.value);
 if($('#pet-preference'))$('#pet-preference').onclick=()=>{localStorage.setItem('rejvi-pet',localStorage.getItem('rejvi-pet')==='on'?'off':'on');render();};
 if(s.visitorTheme){
   applyVisitorTheme();
   const button=$('#theme-tool');
   function styleButton(){
     const dark=getComputedStyle(doc).colorScheme==='dark';
     button.innerHTML=dark?SVG('M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0'):SVG('M21 14A9.2 9.2 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z');
     button.title=dark?'Light mode':'Dark mode';button.setAttribute('aria-label',button.title);
   }
   styleButton();button.onclick=()=>{applyVisitorTheme(getComputedStyle(doc).colorScheme==='dark'?'light':'dark');styleButton();};
 }
 if(!preview){mountSpecialEvent();mountPet();}
}
function pageHead(pg){
 const title=({'Curiosity is my starting point.':'About me','From a first idea to a working product.':'Project archive','Notes from a curious mind.':'Writing'})[pg.title]||pg.title||pg.label;
 return `<header class="page-head wrap"><span class="eyebrow">${esc(pg.label)}</span><h1>${esc(title)}</h1><p>${esc(pg.subtitle==='A selection of full-stack projects and intelligent workflows.'?'Design decisions, working models and test plans for my software projects.':pg.subtitle==='The person, the principles, and the journey behind the code.'?content.profile.role:pg.subtitle)}</p></header>`;
}
function projectCard(p,i){
 const art=safeURL(p.image)?`<img src="${esc(p.image)}" alt="" loading="lazy">`:plate(p);
 return `<article class="print-item"><a data-route href="/projects/${esc(p.id)}"><div class="plate paper-${i%3}">${art}</div>
 <div class="folio-meta">${esc(p.category)}<span>${esc(p.date)}</span></div>
 <h3>${esc(p.title)}${northeast}</h3><p>${esc(p.description)}</p></a></article>`;
}
function head(text,key,label){
 return `<header class="section-title"><h2>${esc(text)}</h2>${key?pageLink(key,label,'go'):''}</header>`;
}
function intro(){
 const p=content.profile,s=content.site;
 const words=p.name.split(' '),last=words.pop();
 const recruit=mode()==='Recruiter',academic=mode()==='Academic';
 const customized=p.intro!=='I’m Rejvi, a Computer Science student in Kuala Lumpur. I build full-stack web applications and AI workflows that turn complex ideas into useful experiences.';
 const bio=customized?p.intro:academic?'I study computer science at Universiti Geomatika Malaysia. My research interests include peer-to-peer networks and how messages travel between devices offline.':recruit?'I build web and Android applications, from peer-to-peer file sharing to messaging over Bluetooth. Here you can explore the architecture and test each idea.':'I’m a computer science student in Kuala Lumpur. I build web and mobile tools for sharing files, sending messages and staying connected offline.';
 const details=academic?['education','Education']:recruit?['contact','Contact me']:['resume','View résumé'];
 return `<section class="wrap opening">
 <div class="lead-copy"><div class="overline">${esc(academic?'Academic profile':recruit?'Developer profile':t('heroEyebrow')==='Hello, I’m'?'Computer science · Portfolio':t('heroEyebrow'))}</div>
 <h1 translate="no">${esc(words.join(' '))} <em>${esc(last)}<span>.</span></em></h1><p>${esc(bio)}</p>${p.headline!=='Thoughtful code.\nReal-world possibilities.'?`<p class="lines">${esc(p.headline)}</p>`:''}
 <div class="lead-actions">${academic&&available(content,'research')?pageLink('research','View research','go button primary'):recruit? pageLink('resume','View résumé','go button primary'):pageLink('work',t('primaryCta')||'Explore my work','go button primary')}
 ${pageLink(...details,'go quiet-link')}</div>
 ${p.recognition?`<div class="honours">${SVG('M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3v2a5 5 0 0 0 4 5M17 5h4v2a5 5 0 0 1-4 5M12 14v6m-5 1h10',17)}
 ${esc(p.recognition)} ${esc(p.awardYears)}${s.availabilityEnabled&&p.availability?`<span title="${esc(p.availability)}">${esc(p.availability.startsWith('Open to conversations')?'Open to opportunities':p.availability)}</span>`:''}</div>`:''}</div>
 <figure class="frontispiece"><div class="print-photo">${p.photo?`<img src="${esc(p.photo)}" fetchpriority="high" alt="${esc(p.name)}">`:plate(content.projects[0]||{})}${p.name==='Samiur Rahaman Rejvi'?seal:''}</div>
 <figcaption><span>${SVG('M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',15)}${esc(p.location)}</span><time id="local-time" translate="no"></time></figcaption></figure></section>`;
}
function services(){
 return content.services.length?`<section class="wrap chapter">${head('What I do')}<div class="tript">${content.services.map(x=>`<div><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p></div>`).join('')}</div></section>`:'';
}
function cta(){
 const p=content.profile;
 return visible('contact')?`<section class="wrap close-page"><h2>Let’s get in touch.</h2>${pageLink('contact',p.email||'Contact me','go')}</section>`:'';
}
function home(){
 const p=content.profile,cs=content.projects.filter(x=>x.featured).slice(0,3);
 const blocks={
 hero:intro,
 projects:()=>cs.length?`<section class="wrap chapter">${head(t('workHeading')==='A few things I’ve built.'?'Selected work':t('workHeading'),'work',t('allProjects'))}<div class="prints">${cs.map(projectCard).join('')}</div></section>`:'',
 skills:()=>content.site.skillsEnabled?`<section class="wrap chapter split">${head('Technical skills','skills','Skills by project')}<div>${content.skills.map(x=>`<div class="pair"><strong>${esc(x.title)}</strong><p>${esc(x.items)}</p></div>`).join('')}
 ${pageLink('github','Public GitHub activity','go')}</div></section>`:'',
 about:()=>visible('about')?`<section class="wrap chapter split">${head('Background','about','About me')}<div><p class="personal">${esc(p.about)}</p><div class="related-links">${['education','experience','achievements','research'].map(k=>pageLink(k)).join('')}</div></div></section>`:'',
 services,
 articles:()=>articles.length?`<section class="wrap chapter">${head('Latest writing','articles','All articles')}${articles.slice(0,3).map(a=>`<a class="journal-line" href="/articles/${esc(a.slug)}" data-route><time>${date(a.published_at)}</time><h3>${esc(a.title)}</h3>${northeast}</a>`).join('')}</section>`:'',
 testimonials:()=>content.testimonials.length?`<section class="wrap chapter">${head(t('testimonialsHeading'))}${content.testimonials.map(x=>`<blockquote>${esc(x.description)}<cite>${esc(x.title)} · ${esc(x.institution)}</cite></blockquote>`).join('')}</section>`:'',
 cta};
 const focus=mode()==='Academic'?['education','achievements','research','roadmap']:mode()==='Recruiter'?['resume','experience','skills','compare','github']:[];
 const paths=focus.map(k=>pageLink(k,undefined,'go')).join('');
 return content.sections.filter(x=>x.visible).map(x=>(blocks[x.id]?.()||'')+(x.id==='hero'&&paths?`<nav class="wrap fast-lane">${paths}</nav>`:'')).join('');
}
function work(pg){
 return pageHead(pg)+`<section class="wrap"><nav class="related-links">${['compare','skills','github','software','roadmap'].map(k=>pageLink(k)).join('')}</nav>
 <div class="filter-bar"><div id="filters"><label>Category <select id="group"><option value="">All projects</option>${[...new Set(content.projects.map(p=>p.category))].filter(Boolean).map(c=>`<option>${esc(c)}</option>`).join('')}</select></label></div>
 <input type="search" id="search" aria-label="Search projects" placeholder="Search by name or technology"></div>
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
   }else if(path==='/privacy')html=`<section class="wrap page-head"><h1>${esc(t('privacyTitle'))}</h1><div class="prose">${markdown(t('privacyText'))}<p>Bookmarks, display preferences and recent projects are stored in your browser. The site may count visits, referrals, popular pages and reading time. It respects Do Not Track and Global Privacy Control. Translation sends visible text to a translation service when you choose a language. The portfolio guide runs locally.</p></div></section>`;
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
 document.title=path==='/'?name+' — '+content.site.title:title+' — '+name;
 if(content.site.maintenance){$('#header').replaceChildren();$('#footer').replaceChildren();return;}
 frame(cleanup);mountTools(content,articles,cleanup);
 if(project||['compare','skills'].includes(key))mountCase(main,content,cleanup);
 if(main.querySelector('[data-ac-page]'))mountAcademic(main,content,cleanup);
 track(cleanup,article,project);
 if($('#local-time')){
   try{
     const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:content.profile.timezone||'Asia/Kuala_Lumpur',timeZoneName:'short'});
     const update=()=>$('#local-time').textContent=clock.format(new Date());update();
     const timer=setInterval(update,30000);cleanup.push(()=>clearInterval(timer));
   }catch{}
 }
 if(document.documentElement.dataset.motion==='true'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   if(!pg||pg.id!=='home')main.animate([{opacity:.6,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:230});
   const figure=$('.print-photo');
   if(figure&&matchMedia('(pointer:fine)').matches){
     figure.onpointermove=e=>{const r=figure.getBoundingClientRect();figure.style.transform='perspective(1200px) rotateY('+((e.clientX-r.left)/r.width-.5)*5+'deg) rotateX('+(.5-(e.clientY-r.top)/r.height)*5+'deg)';};
     figure.onpointerleave=()=>figure.style.transform='';
   }
 }
 if(pg?.id==='work'||pg?.id==='articles'){
   let filter='';const search=$('#search'),projects=pg.id==='work',list=projects?content.projects:articles;
   const update=()=>{
     const q=search.value.toLowerCase();
     const filtered=list.filter(x=>(filter==='@saved'?bookmarks().has(x.slug):(!filter||x.category===filter))&&[x.title,x.category,x.description,x.excerpt,x.stack,x.tags].join(' ').toLowerCase().includes(q));
     $(projects?'#project-results':'#article-results').innerHTML=filtered.map(projects?projectCard:articleCard).join('')||`<div class="empty-state">${filter==='@saved'?'No matching bookmarks on this device.':esc(t('noResults'))}</div>`;
   };
   $('#group').onchange=e=>{filter=e.target.value;update();};
   search.oninput=update;
 }
 if(preview){
   main.querySelectorAll('form, #reactions').forEach(el=>{el.inert=true;});
 }

function form(selector,path,success){const f=$(selector);if(!f||preview)return;f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button'),status=f.querySelector('.form-status');b.disabled=true;status.textContent='…';try{await api(path,'POST',Object.fromEntries(new FormData(f)));f.reset();status.textContent=success;}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};}
form('#contact-form','contact',t('contactSuccess'));if(article){reading(article,cleanup);form('#comment-form','articles/'+article.slug+'/comments',t('commentSuccess'));form('#subscribe-form','subscribe','Subscribed. Thank you — your email is saved for future article updates.');const box=$('#reactions');if(box&&!preview)box.onclick=async e=>{const b=e.target.closest('[data-reaction]');if(!b)return;box.querySelectorAll('button').forEach(x=>x.disabled=true);try{Object.assign(article,await api('articles/'+article.slug+'/reactions','POST',{kind:article.myReaction===b.dataset.reaction?null:b.dataset.reaction}));box.innerHTML=reactions(article);}catch(e){toast(e.message);}finally{box.querySelectorAll('button').forEach(x=>x.disabled=false);}};const copy=async()=>{try{await navigator.clipboard.writeText(location.href);toast(t('linkCopied'));}catch{toast(location.href);}};$('#copy-link').onclick=copy;$('#share-article').onclick=async()=>{if(navigator.share){try{await navigator.share({title:article.title,text:article.excerpt,url:location.href});return;}catch(e){if(e.name==='AbortError')return;}}await copy();};}
const swipeSurface=$('#main');if(swipeSurface&&content.site.swipe){const pages=content.pages.filter(p=>p.visible!==false),idx=pages.findIndex(p=>'/'+p.slug===location.pathname);if(idx>=0){let start=null;const onStart=e=>{if(e.touches.length!==1||e.target.closest('input,textarea,select,button,[contenteditable],dialog,pre,.ac-gallery,table,[data-mode]')){start=null;return;}start=[e.touches[0].clientX,e.touches[0].clientY];};const onEnd=e=>{if(!start)return;const dx=e.changedTouches[0].clientX-start[0],dy=e.changedTouches[0].clientY-start[1];start=null;if(Math.abs(dx)>78&&Math.abs(dy)<58){const target=dx<0?pages[idx+1]:pages[idx-1];if(target)navigate('/'+target.slug,true,dx<0?1:-1);}};swipeSurface.addEventListener('touchstart',onStart,{passive:true});swipeSurface.addEventListener('touchend',onEnd,{passive:true});cleanup.push(()=>{swipeSurface.removeEventListener('touchstart',onStart);swipeSurface.removeEventListener('touchend',onEnd);});}}
 if(!preview&&content.site.translate&&selectedLanguage!=='en')setTimeout(()=>{if(id===requestId)translatePage(selectedLanguage,{quiet:true});},0);
 if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
async function navigate(path){
 const url=new URL(path,location.href);
 if(url.origin!==location.origin)return;
 if(preview)url.searchParams.set('studio-preview','1');
 if(url.href!==location.href)history.pushState({},'',url);
 await render();$('#main').focus({preventScroll:true});if(!url.hash)scrollTo({top:0,behavior:'instant'});
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[data-route]');
 if(!a||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
 e.preventDefault();navigate(a.href);
});
addEventListener('popstate',()=>render());
if(!preview&&'serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
async function draft(){
 if(!window.opener)throw Error('Open this preview from the signed-in studio.');
 await api('admin/session');
 return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{removeEventListener('message',receive);reject(Error('Return to the studio to preview again.'));},20000);
   function receive(e){
     if(e.source!==window.opener||e.origin!==location.origin||e.data?.type!=='studio:preview')return;
     clearTimeout(timer);removeEventListener('message',receive);
     resolve(forReaders(e.data.content));
   }
   addEventListener('message',receive);
   window.opener.postMessage({type:'studio:ready'},location.origin);
 });
}
(async()=>{
 try{
   const articleList=api('articles').catch(()=>[]);
   content=await (preview?draft():api('content'));
   if(visible('articles'))articles=await articleList;
   await render();
 }catch(e){
   $('#main').innerHTML=`<section class="wrap page-head"><h1>Portfolio</h1><p>${esc(e.message)}</p><a class="button" href="/">Reload</a></section>`;
 }
})();
