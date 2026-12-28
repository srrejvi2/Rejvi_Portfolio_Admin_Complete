import {esc} from './shared.js';
import {matchDescription} from './workbench.js';

// Changes here go through Studio's normal Save website / revision checks.
// The private reviews never run model inference on account or analytics records.
export const guideGroups=[
 ['Conversations',[
  'Natural conversation','Multilingual answers','Conversation memory','Personal knowledge base',
  'Project recommendations','Technical explanations','Website navigation','Voice conversation',
  'Project comparisons','Source links'
 ]],
 ['Work and education',[
  'Job matching','Candidate summaries','Skill evidence','Research assistant','Academic profile',
  'Technical interview','CV selection','Collaboration ideas','Contact drafts','Portfolio tours'
 ]],
 ['Tools and actions',[
  'Live content sync','GitHub insights','Interactive demo controls','Article summaries',
  'Search across the portfolio','Profile PDF','Follow-up suggestions','Fallback guide'
 ]],
 ['Private Studio tools',[
  'Portfolio health','Writing review','Search engine optimization','Visitor insights',
  'Skill gaps','Security monitor','Weekly report','Advanced controls'
 ]]
];
const num=n=>String(n).padStart(2,'0');
const flag=n=>'guide'+num(n);
const quantity=n=>Number(n||0).toLocaleString('en');
const words=text=>text.trim().split(/\s+/u).filter(Boolean);
const list=(rows,empty='')=>rows.length?`<ul class="ai-facts">${rows.map(r=>`<li>${esc(r)}</li>`).join('')}</ul>`:`<p>${esc(empty)}</p>`;
const button=(label,attrs,primary=false)=>`<button type="button" class="button ${primary?'primary':'secondary'}" ${attrs}>${esc(label)}</button>`;
const selector=(label,rows)=>`<label>${esc(label)}<select data-review-item>${rows.map((r,i)=>`<option value="${i}">${esc(r.label)}</option>`).join('')}</select></label>`;
const shown=(c,id)=>c.pages.some(p=>p.id===id&&p.visible);
const ownRequest={mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store'};

async function publication(path,signal){
 const response=await fetch('/api/'+path,{...ownRequest,signal});
 if(!response.ok)throw Error('Unable to read published work. Please try again.');
 return response.json();
}

export function securityReview(data,now=Date.now()){
 const recent=data.history.filter(r=>{
  const age=now-Date.parse(r.at);
  return age>=0&&age<24*60*60*1000;
 });
 const rejected=recent.filter(r=>/rejected/i.test(r.event)).length;
 const sensitive=recent.filter(r=>['Two-step verification disabled','Recovery code used','Password changed','Login email changed'].includes(r.event));
 const actions=[];
 if(rejected>=3)actions.push('Several attempts were rejected. Check the times and devices in Security.');
 if(sensitive.length)actions.push('Confirm that you recognize each recent account change. If in doubt, review active sessions in Security.');
 if(!data.mfa)actions.push('Set up two-step verification from Security.');
 if(data.mfa&&data.remaining<3)actions.push('Only a few recovery codes remain. Review recovery access in Security.');
 return {recent,rejected,actions,alert:rejected>=3||sensitive.length>0};
}

export async function watchSecurity(view,api,go){
 const summary=securityReview(await api('admin/security'));
 if(!view.isConnected||!summary.alert)return;
 const banner=document.createElement('aside');
 banner.className='notice';
 banner.setAttribute('role','status');
 banner.innerHTML=`<strong>Review recent account activity</strong><p>${esc(summary.actions[0])}</p><button type="button" class="text-link">Open Security →</button>`;
 banner.querySelector('button').onclick=()=>go('Security');
 view.prepend(banner);
}

function securityCard(data){
 const r=securityReview(data);
 const events=r.recent.slice(0,8).map(e=>`${e.at.slice(11,16)} UTC · ${e.event} · ${e.device}`);
 return `<h3>Account activity in the last 24 hours</h3>
 <p>${quantity(r.rejected)} rejected attempts in the recent log. Two-step verification is ${data.mfa?'on':'off'}.</p>
 ${list(r.actions,'No warnings in the available log.')}${list(events,'No recent events available.')}
 <p>Studio checks the 30 most recent records on Overview and when you run this review. Failed attempts have a shorter history and can reset on a server restart.</p>
 ${button('Review security','data-go="Security"')}`;
}

function totals(points){
 const sum=key=>points.reduce((n,p)=>n+Number(p[key]||0),0);
 return {views:sum('pageviews'),downloads:sum('downloads'),seconds:sum('engagedSeconds')};
}
function change(current,previous){
 const diff=current-previous;
 return (diff>0?'+':'')+quantity(diff);
}
export function weeklySummary(metrics){
 if(!Array.isArray(metrics.timeline)||metrics.timeline.length<14)throw Error('This report needs two weeks of calendar entries.');
 const rows=metrics.timeline.slice(-7),previous=metrics.timeline.slice(-14,-7);
 return {rows,previous:totals(previous),current:totals(rows)};
}
function weeklyCard(m){
 const {rows,previous,current}=weeklySummary(m);
 const rowsHtml=rows.map(({date,pageviews,downloads,engagedSeconds})=>`<tr><th scope="row">${esc(date.slice(5))}</th><td>${quantity(pageviews)}</td><td>${quantity(downloads)}</td><td>${quantity(engagedSeconds)}</td></tr>`).join('');
 const busiest=rows.reduce((a,b)=>a.pageviews>=b.pageviews?a:b);
 return `<article class="ai-report">
  <p class="eyebrow">Portfolio Studio</p><h3>Weekly portfolio report</h3>
  <p>${esc(rows[0].date)} to ${esc(rows.at(-1).date)} · UTC · Today is in progress.</p>
  <p><strong>${quantity(current.views)} page views</strong> (${change(current.views,previous.views)}) and <strong>${quantity(current.downloads)} download clicks</strong> (${change(current.downloads,previous.downloads)}) compared with the preceding seven days.</p>
  <table><thead><tr><th>MM-DD</th><th>Views</th><th>Clicks</th><th>Active sec</th></tr></thead><tbody>${rowsHtml}</tbody>
  <tfoot><tr><th>Total</th><td>${quantity(current.views)}</td><td>${quantity(current.downloads)}</td><td>${quantity(current.seconds)}</td></tr></tfoot></table>
  <p>${current.views?`Highest view count on ${esc(busiest.date)} with ${quantity(busiest.pageviews)} views. Average active time was ${quantity(Math.round(current.seconds/current.views))} seconds per page view.`:'No views were recorded this week.'}</p>
  <small>Based on recorded activity only. Hidden or opted-out visits may be missing. A click does not confirm a completed download.</small></article>
  ${button('Print or save PDF','data-print-report')}`;
}
function visitorCard(m){
 const top=(k)=>m[k]?.[0];
 const insights=[];
 if(m.pageviews){
  if(top('devices'))insights.push(`${top('devices').label} led device categories with ${quantity(top('devices').count)} views. Check the layout on that device type.`);
  if(top('pages'))insights.push(`The busiest route was “${top('pages').label}” with ${quantity(top('pages').count)} views.`);
  for(const [k,label] of [['projects','project'],['articles','article']]){
   const item=top(k);
   if(item)insights.push(`Most viewed ${label} · ${item.label} (${quantity(item.count)} views).`);
  }
  if(top('referrers'))insights.push(`Top traffic source · ${top('referrers').label} (${quantity(top('referrers').count)} views).`);
  const s=weeklySummary(m);
  insights.push(`${quantity(s.current.views)} views in the last seven days (${change(s.current.views,s.previous.views)} compared with the previous seven). Today is still in progress.`);
 }
 return `<h3>What visitors explored</h3>
 <p>Last 30 days · ${quantity(m.pageviews)} recorded views · ${quantity(m.downloads)} download clicks · ${quantity(m.averageSeconds)} seconds of active time per view.</p>
 ${list(insights,'There is no recorded traffic to compare yet. Check visitor analytics in Features.')}
 ${button('Open Analytics','data-go="Analytics"')}`;
}

// The link checker never follows redirects, accesses external hosts, or sends credentials.
export function healthPlan(c,articles){
 const issues=[],checks=new Set(),outside=new Set();
 const inspect=(value,label)=>{
  if(!value)return;
  if(/^\/(?:uploads|article-media|documents|brand)\/[a-z\d._-]+\.(?:png|jpg|webp|pdf)$/i.test(value)||value==='/favicon.png'){
   checks.add(value);return;
  }
  try{
   const u=new URL(value);
   if(u.protocol==='https:'&&!u.username&&!u.password){outside.add(u.href);return;}
  }catch{}
  issues.push(`Review the link for ${label}.`);
 };
 for(const [k,label] of [['resume','résumé'],['photo','portrait'],['email','contact email'],['intro','introduction']]){
  if(!c.profile[k])issues.push(`Add a public ${label} to the profile.`);
 }
 for(const k of ['resume','atsCV','academicCV','photo','github','linkedin','meetingUrl','updateCenterUrl'])inspect(c.profile[k],k);
 for(const k of ['logo','loaderLogo','favicon'])inspect(c.site[k],k);
 for(const item of c.site.socials||[])inspect(item.url,item.label);
 for(const page of c.pages)if(page.visible&&/^(?:[a-z0-9-]+)?$/.test(page.slug)&&!/^(?:admin|api)$/i.test(page.slug))checks.add('/'+page.slug);
 for(const p of c.projects.filter(item=>item.published)){
  for(const field of ['description','stack','outcome'])if(!p[field]?.trim())issues.push(`Add the ${field} for ${p.title}.`);
  for(const key of ['url','github','video','image'])inspect(p[key],p.title+' · '+key);
  if(/^[\w-]+$/.test(p.id))checks.add('/projects/'+p.id);
 }
 for(const a of articles){
  if(!a.excerpt?.trim())issues.push(`Add a summary for “${a.title}”.`);
  if(/^[\w-]+$/.test(a.slug))checks.add('/articles/'+a.slug);
 }
 for(const a of articles)inspect(a.cover,a.title);
 return {issues,checks:[...checks],external:outside.size};
}
async function healthCard(c,articles,signal,progress){
 const {issues,checks,external}=healthPlan(c,articles);
 const batch=checks.slice(0,64);
 let done=0,next=0,passed=0;
 const inspect=async()=>{
  while(next<batch.length&&!signal.aborted){
   const path=batch[next++];
   try{
    const r=await fetch(path,{...ownRequest,method:'HEAD',signal:AbortSignal.any([signal,AbortSignal.timeout(5500)])});
    if(!r.ok)issues.push(`${path} returned HTTP ${r.status}.`);
    else passed++;
   }catch{if(!signal.aborted)issues.push(`Could not verify ${path}. Check the link or try again later.`);}
   progress(`Checking public links · ${++done} of ${batch.length}`);
  }
 };
 await Promise.all([inspect(),inspect()]);
 return `<h3>Published site check</h3><p>${passed} of ${batch.length} internal pages and files responded successfully. ${external} external links were checked for format only.</p>
 ${checks.length>batch.length?`<p>${checks.length-batch.length} additional paths were outside the 64-link sample.</p>`:''}
 ${list(issues,'No issues found in these checks.')}`;
}

// Only include saved public copy, fetched without Studio credentials. Drafts,
// free-form job descriptions and account data never enter a model prompt.
function writingItems(c,articles){
 const items=[['Introduction',c.profile.intro],['About',c.profile.about],['Current focus',c.profile.now],['Search description',c.site.description]];
 for(const p of c.projects.filter(x=>x.published))items.push([p.title,p.description],[p.title+' · Outcome',p.outcome]);
 for(const a of articles)items.push([a.title+' · Excerpt',a.excerpt]);
 return items.filter(([,text])=>text?.trim()).map(([label,text])=>({label,text}));
}
export function writingReview(raw){
 const text=raw.trim(),notes=[];
 const normalized=text.replace(/[ \t]+/g,' ').replace(/\s+([,.!?])/g,'$1')
  .replace(/\b([A-Za-z]{2,})\s+\1\b/gi,'$1')
  .replace(/\bin order to\b/gi,'to').replace(/\bat this point in time\b/gi,'now')
  .replace(/\bdue to the fact that\b/gi,'because').replace(/\butilize\b/g,'use')
  .replace(/\bi\b/g,'I').replace(/\b(a[n]?) ([aeiouAEIOU][a-z]+)\b/g,(all,a,b)=>a==='a'&&/^app|^event|^engine|^image|^office|^opportunity/i.test(b)?'an '+b:all);
 if(normalized!==text)notes.push('Check spacing, repeated words and phrasing in the proposed edit.');
 const sentences=text.split(/[.!?।]\s+/).filter(Boolean);
 const long=sentences.find(s=>words(s).length>26);
 if(long)notes.push(`Split the ${words(long).length}-word sentence beginning “${words(long).slice(0,5).join(' ')}…” into two ideas.`);
 if(/\b(innovative|revolutionary|world[- ]class|cutting[- ]edge|seamless|passionate|highly skilled)\b/i.test(text))notes.push('Replace broad claims with an example of a problem you solved.');
 if(/\b(was|were|is|are) (built|created|designed|developed|implemented)\b/i.test(text))notes.push('Name who did the work and explain your own contribution.');
 if(!/[.!?।…'”"’)]$/u.test(text))notes.push('Check the ending punctuation if this is a complete sentence.');
 return {count:words(text).length,notes,suggestion:normalized};
}
function writingCard({text}){
 const r=writingReview(text);
 return `<h3>Current text</h3><p class="ai-copy">${esc(text)}</p>
 <p>${quantity(r.count)} words · Basic editorial checks</p>
 ${list(r.notes,'No common editing issues found. Review the text for accuracy and tone.')}
 ${r.suggestion!==text?`<h3>Proposed edit</h3><p class="ai-copy">${esc(r.suggestion)}</p>`:''}`;
}
function shortText(text,limit){
 const compact=text.replace(/\s+/g,' ').trim();
 return compact.length<=limit?compact:compact.slice(0,limit-1).replace(/\s+\S*$/,'')+'…';
}
export function seoItems(c,articles){
 const {site,profile}=c;
 const rows=[];
 function add(label,title,description,alternative){
  const heading=title?title+' — '+profile.name:site.title.includes(profile.name)?site.title:profile.name+' — '+site.title;
  const summary=description||site.description;
  const notes=[];
  if(!description&&label!=='/')notes.push('This page reuses the site description. Add a page-specific summary.');
  if(!summary?.trim())notes.push('Provide a search description.');
  if(heading.length>65)notes.push('Lead with the specific topic so the page title is clear if shortened.');
  if(summary.length>165)notes.push('Move the key result to the first sentence. Long excerpts may be shortened.');
  if(summary.length<70)notes.push('Consider adding the intended audience or a useful detail.');
  rows.push({label,title:heading,description:summary,alternative:shortText(alternative||summary,154),notes});
 }
 for(const pg of c.pages.filter(x=>x.visible)){
  const home=pg.id==='home';
  add('/'+pg.slug,pg.title,pg.subtitle,home?[profile.role,profile.intro].filter(Boolean).join('. '):pg.body||pg.subtitle);
 }
 for(const p of c.projects.filter(x=>x.published))add('/projects/'+p.id,p.title,p.description,[p.outcome,p.stack].filter(Boolean).join(' · '));
 for(const a of articles)add('/articles/'+a.slug,a.title,a.excerpt,a.excerpt);
 const seen=new Map();
 for(const r of rows){
  for(const k of ['title','description']){
   const text=k+' '+r[k].trim().toLowerCase();
   const first=seen.get(text);
   if(first)r.notes.push(`This ${k} also appears on ${first}.`);
   else seen.set(text,r.label);
  }
 }
 return rows;
}
function seoCard(row){
 return `<div class="ai-copy"><strong>${esc(row.title)}</strong><p>${esc(row.description)}</p></div>
 <p>${row.title.length} title characters · ${row.description.length} description characters</p>
 ${list(row.notes,'No missing metadata or repeated copy detected for this page.')}
 ${row.alternative!==row.description?`<h3>Description idea</h3><p>${esc(row.alternative)}</p>`:''}
 <small>This is a preview of site metadata. Search engines can choose different text.</small>`;
}

function reviewPublicText(node,c,articles,seo,site,signal){
 const rows=seo?seoItems(c,articles):writingItems(c,articles);
 if(!rows.length){node.textContent='Add public text before running this review.';return;}
 const local=site.guideLocal!==false;
 const count=seo?rows.filter(r=>r.notes.length).length:0;
 node.innerHTML=`${seo?`<p>${count} of ${rows.length} pages have suggestions.</p>`:''}
 ${selector(seo?'Published page':'Published text',rows)}
 <div data-review></div>
 ${local?`<div class="ai-writer">
 <label class="ai-agree"><input type="checkbox"> Allow the on-device model to review this published text. First use may download around 280–510 MB from a model provider. The text stays on this device.</label>
 ${button(seo?'Draft search metadata':'Suggest a rewrite','data-generate disabled')}
 <p role="status" data-progress></p><p data-answer class="ai-copy" hidden></p>
 <small>Check suggestions before using them. Nothing is automatically saved.</small>
 </div>`:'<p>On-device generation is off in Advanced controls.</p>'}`;
 const select=node.querySelector('select'),out=node.querySelector('[data-review]');
 const check=node.querySelector('input'),start=node.querySelector('[data-generate]'),progress=node.querySelector('[data-progress]'),answer=node.querySelector('[data-answer]');
 let generation;
 function reset(){
  generation?.abort();generation=null;
  out.innerHTML=(seo?seoCard:writingCard)(rows[select.selectedIndex]);
  if(local){
   check.checked=false;start.disabled=true;
   progress.textContent='';answer.textContent='';answer.hidden=true;
  }
 }
 select.onchange=reset;
 reset();
 if(!local)return;
 check.onchange=()=>{
  if(!check.checked){generation?.abort();generation=null;progress.textContent='';}
  start.disabled=!check.checked;
 };
 start.onclick=async()=>{
  if(!check.checked||generation||signal.aborted)return;
  const request=generation=new AbortController();
  const active=()=>generation===request&&!signal.aborted&&node.isConnected;
  const stop=()=>request.abort();
  signal.addEventListener('abort',stop,{once:true});
  const row=rows[select.selectedIndex];
  const context=seo?row.title+'\n'+row.description:row.text;
  const question=seo?'Suggest a clear page title and a short search description for this public page. Preserve all facts.':'Edit the supplied text for clear, concise English. Retain the original person, language, facts and qualifications. Return only the revised copy.';
  start.disabled=true;
  answer.hidden=true;answer.textContent='';
  progress.textContent='Checking on-device model availability…';
  const onToken=message=>{if(active()){answer.hidden=false;answer.textContent=message;}};
  const onStatus=message=>{if(active())progress.textContent=message;};
  try{
   const {localReply}=await import('./intelligence.js');
   if(!active())return;
   const result=await localReply({question,context:context.slice(0,3200),lang:'en',style:site.guideStyle||'balanced',signal:request.signal,onToken,onStatus});
   if(!result?.trim())throw Error('Empty result');
   onToken(result);
   onStatus('Suggested copy · Generated on this device');
  }catch{
   if(active()){
    answer.textContent='';answer.hidden=true;
    onStatus('The local model could not complete this request. Use the checks above or retry in a compatible browser.');
   }
  }finally{
   signal.removeEventListener('abort',stop);
   if(active()){generation=null;start.disabled=!check.checked;}
  }
 };
}

function skillReview(node,c){
 node.innerHTML=`<label>Job description<textarea data-role rows="4" maxlength="6000" placeholder="Paste the role description…" autocomplete="off" spellcheck="false"></textarea></label>
 <label>Required skills <span>(optional)</span><input data-required maxlength="800" autocomplete="off" placeholder="SQL, Swift, Node.js"></label>
 <small>Separate specific skills with commas. This comparison stays in the tab.</small>
 ${button('Compare with published work','data-skill-check',true)}
 <div data-review aria-live="polite"></div>`;
 const description=node.querySelector('[data-role]'),required=node.querySelector('[data-required]'),out=node.querySelector('[data-review]');
 description.oninput=required.oninput=()=>out.replaceChildren();
 node.querySelector('button').onclick=()=>{
  const names=required.value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,40);
  const source=description.value.trim();
  if(!source&&!names.length){out.textContent='Enter a role or a list of skills.';return;}
  const r=matchDescription(c,(names.join(' ')+' '+source).trim());
  const gaps=new Set(r.other.map(s=>s.toLowerCase()));
  for(const x of names)if(!matchDescription(c,x).hits.length)gaps.add(x.toLowerCase());
  const evidence=r.results.map(([project,matches])=>project.title+' · '+matches.join(', '));
  out.innerHTML=`<h3>Project evidence</h3>
  ${list(evidence,'No matching published project tools were found.')}
  ${r.skills.length?`<h3>Listed without a project</h3><p>${esc(r.skills.join(', '))}. Consider linking these skills to a case study.</p>`:''}
  <h3>No published match</h3>${list([...gaps].map(s=>s+' · Add a relevant example or plan a practice project.'),'No gaps detected among the terms checked.')}
  <small>Keyword matches use published stacks and listed skills. Missing evidence does not establish a lack of ability.</small>`;
 };
}

const toolInfo=[
 'Check public pages, documents and incomplete project details.',
 'Review wording and clarity in published copy. Draft an edit on a compatible device.',
 'Preview titles, descriptions and possible improvements for published pages.',
 'Explore aggregate traffic patterns over the last 30 days.',
 'Compare a role description with skills and project evidence.',
 'Review rejected sign-ins, recent changes and verification status.',
 'Generate a printable report from the latest seven calendar days.'
];

async function runTool(id,node,site,api,signal){
 const active=()=>node.isConnected&&!signal.aborted;
 if(id===32||id===35){
  const metrics=await api('admin/metrics');
  if(active())node.innerHTML=(site.analyticsEnabled===false?'<p>Visitor analytics is off. Only recorded activity is shown.</p>':'')+
    (id===32?visitorCard(metrics):weeklyCard(metrics));
  return;
 }
 if(id===34){
  const snapshot=await api('admin/security');
  if(active())node.innerHTML=securityCard(snapshot);
  return;
 }
 const c=await publication('content',signal);
 if(!active())return;
 if(c.site.maintenance){node.textContent='The public website is under maintenance. Resume publication before reviewing public text.';return;}
 if(id===33)return skillReview(node,c);
 const articles=shown(c,'articles')?await publication('articles',signal):[];
 if(!active())return;
 if(id===29){
  const result=await healthCard(c,articles,signal,text=>{if(active())node.textContent=text;});
  if(active())node.innerHTML=result;
 }else reviewPublicText(node,c,articles,id===31,site,signal);
}

export function mountStudio(view,{site,api,changed,go,check,panel,select}){
 if(!document.getElementById('studio-ai-styles')){
  const sheet=document.createElement('link');sheet.id='studio-ai-styles';sheet.rel='stylesheet';sheet.href='/studio-ai.css';document.head.append(sheet);
 }
 const enabled=n=>site[flag(n)]!==false;
 const master=()=>site.guideMaster!==false;
 const names=guideGroups.flatMap(([,values])=>values);
 let count=0,job,cloudReady=false,serial=0;
 const groups=guideGroups.map(([name,items],i)=>panel(name,items.map(label=>{
  const n=++count;
  return check(num(n)+' · '+label,flag(n),enabled(n));
 }).join('')+`<small data-selected="${i}"></small>`));
 const limit=(key,label,defaultValue,max)=>`<label>${label}<input type="number" inputmode="numeric" required min="1" step="1" max="${max}" data-field="${key}" value="${esc(site[key]??defaultValue)}"><small>1–${quantity(max)}</small></label>`;
 const advanced=`<details class="panel" data-ai-settings>
 <summary>Advanced controls</summary>
 <p>Choose visitor response options. Local tools and published content remain available without a cloud service.</p>
 <div class="admin-columns">
 <div>${check('On-device generation','guideLocal',site.guideLocal!==false)}
 ${check('Cloud generation with visitor consent','guideCloud',site.guideCloud===true)}
 <p data-quota role="status">Checking the server connection…</p>
 ${button('Refresh usage','data-refresh-quota')}</div>
 <div>${select('Answer style','guideStyle',site.guideStyle||'balanced',[['balanced','Balanced'],['concise','Concise'],['technical','Technical']])}
 <div class="field-grid">${limit('guideDaily','Daily cloud requests',100,1000)}
 ${limit('guideRate','Per client per minute',6,20)}</div>
 <small>Limits apply to the cloud service. Your provider may have a lower allowance.</small></div>
 </div></details>`;
 view.innerHTML=`<div class="ai-studio">
 <section class="panel ai-master">
 ${check('Enable AI features','guideMaster',master())}
 <p data-status role="status"></p>
 <p>Use Save website to publish changes. The original guide has a separate switch under Features → Visitor tools.</p>
 </section>
 <div class="ai-choice" role="group" aria-label="AI Control Center views">
 ${button('Feature switches','data-ai-view="settings" aria-pressed="true"')}
 ${button('Private tools','data-ai-view="private" aria-pressed="false"')}
 </div>
 <div data-ai-settings-page>
 ${advanced}
 <div class="admin-columns ai-switches"><div>${groups[0]}${groups[2]}</div><div>${groups[1]}${groups[3]}</div></div>
 <p class="notice">The guide follows page visibility and published status. Edit public answers in Portfolio → Assistant. Switch 36 hides advanced controls while keeping these switches accessible.</p>
 </div>
 <div data-ai-private hidden>
 <section class="panel"><header class="panel-heading"><h2>Private tools</h2>
 <p>Review saved public text or account summaries in this tab. These tools never publish edits or send reports automatically.</p></header>
 <div class="ai-action"><label>Choose a review<select data-review-tool></select></label>
 ${button('Run review','data-run-review',true)}
 ${button('Cancel','data-cancel-review hidden')}</div>
 <p data-review-hint></p><div data-output aria-live="polite"></div></section>
 </div></div>`;
 const get=s=>view.querySelector(s);
 const field=k=>get(`[data-field="${k}"]`);
 const cloud=field('guideCloud'),quota=get('[data-quota]'),refresh=get('[data-refresh-quota]');
 const advancedBox=get('[data-ai-settings]');
 const settings=get('[data-ai-settings-page]'),privatePage=get('[data-ai-private]');
 const privateTab=get('[data-ai-view="private"]');
 const review=get('[data-review-tool]'),run=get('[data-run-review]'),cancel=get('[data-cancel-review]'),output=get('[data-output]');
 function stop(){
  job?.abort();job=null;
  output.replaceChildren();run.disabled=!review.value;cancel.hidden=true;
 }
 function switchPage(privateMode){
  stop();
  settings.hidden=privateMode;privatePage.hidden=!privateMode;
  get('[data-ai-view="settings"]').setAttribute('aria-pressed',String(!privateMode));
  privateTab.setAttribute('aria-pressed',String(privateMode));
 }
 function reflect(){
  const selected=names.filter((_,i)=>enabled(i+1)).length;
  const guide=site.assistantEnabled===false?'The visitor guide is hidden in Features.':'The previous visitor guide remains available when AI is off.';
  get('[data-status]').textContent=`${master()?selected+' of 36 selected.':'AI features are paused. Your selections are kept.'} ${guide}`;
  let i=0;
  guideGroups.forEach(([,items],n)=>{
   const count=items.filter(()=>enabled(++i)).length;
   get(`[data-selected="${n}"]`).textContent=`${count} of ${items.length} selected`;
  });
  advancedBox.hidden=!enabled(36);
  cloud.disabled=!cloudReady&&!cloud.checked;
  const last=review.value;
  review.innerHTML=names.slice(28,35).map((name,i)=>enabled(i+29)?`<option value="${i+29}">${esc(name)}</option>`:'').join('');
  if(last&&enabled(Number(last)))review.value=last;
  review.disabled=!review.value;
  run.disabled=!master()||!review.value;
  privateTab.disabled=!master();
  if(!master()&&!privatePage.hidden)switchPage(false);
  get('[data-review-hint]').textContent=toolInfo[Number(review.value)-29]||'Select at least one private review using switches 29–35.';
 }
 async function refreshUsage(){
  const id=++serial;
  refresh.disabled=true;
  try{
   const info=await api('admin/guide-info');
   if(!view.isConnected||serial!==id)return;
   cloudReady=info.cloudReady===true;
   quota.textContent=cloudReady?`${quantity(info.used)} of ${quantity(info.limit)} cloud requests used on ${info.day} UTC.`:
     'Cloud generation is unavailable until the server has a configured provider. No key is stored here.';
  }catch{
   if(!view.isConnected||serial!==id)return;
   cloudReady=false;
   quota.textContent='Cloud status unavailable. Refresh to try again.';
  }finally{
   if(serial===id){cloud.disabled=!cloudReady&&!cloud.checked;refresh.disabled=false;}
  }
 }
 for(const input of view.querySelectorAll('[data-field]')){
  const key=input.dataset.field;
  input.oninput=()=>{
   if(input.type==='number'&&!input.validity.valid)return;
   site[key]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value;
   changed();
   if(input.type==='checkbox')reflect();
  };
  if(input.type==='number')input.onblur=()=>{if(!input.validity.valid)input.value=String(site[key]??(key==='guideDaily'?100:6));};
 }
 refresh.onclick=refreshUsage;
 advancedBox.ontoggle=()=>{if(advancedBox.open&&!advancedBox.hidden&&!refresh.disabled)refreshUsage();};
 view.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.dataset.go==='Security'||b.dataset.go==='Analytics')go(b.dataset.go);
  if(b.dataset.aiView)switchPage(b.dataset.aiView==='private'&&master());
  if(b.hasAttribute('data-print-report'))window.print();
 };
 review.onchange=()=>{
  stop();
  get('[data-review-hint]').textContent=toolInfo[Number(review.value)-29];
 };
 cancel.onclick=stop;
 run.onclick=async()=>{
  const id=Number(review.value);
  if(!master()||!enabled(id)||id<29||id>35||run.disabled)return;
  stop();
  const current=job=new AbortController();
  run.disabled=true;cancel.hidden=false;
  output.textContent='Preparing review…';
  try{
   await runTool(id,output,site,api,current.signal);
  }catch(e){
   if(!current.signal.aborted&&view.isConnected)output.textContent=e.message||'Review unavailable. Please try again.';
  }finally{
   if(job===current){run.disabled=false;cancel.hidden=true;}
  }
 };
 reflect();
 return ()=>{serial++;stop();view.onclick=null;};
}
